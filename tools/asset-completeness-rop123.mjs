#!/usr/bin/env node
// Asset COMPLETENESS checker for packs 1-3 (검은방 1/2/3).
//
// The layer ABOVE the manifest. scripts/verify_extracted_assets.py proves bytes (VFS reconstruction,
// every manifest image/audio file hashes to its record). This proves *coverage* - nothing the
// game can load is absent, nothing present is silently ignored:
//
//   A. TREE        every file under public/assets<N>/ is named by the manifest (no orphan PNG/OGG),
//                  every manifest image/audio file exists, runtime.files of the reference manifest
//                  equals the disk tree (names + sizes), the dist size pins quoted by
//                  tests/rop6-build.test.js and docs/EXTRACTED_ASSETS.md equal the tree.
//   B. JSON        every JSON the runtime fetches exists with its format tag; every other JSON on disk
//                  is declared reference-only and no pack module names it.
//   C. PROVENANCE  every VFS `data` record is carried (name + hash + size + sha256) by a served JSON
//                  or inline text bank, or is declared dead; the served catalogs / text banks / font
//                  tables are checked against the DECODED record bytes (reference/assets dumps).
//   D. NATIVE      the guest ELF inside the original APK (assets/guest/libroomofprey<N>.arm32) holds
//                  every resource-name stem the ORIGINAL can request. A VFS record no stem names is
//                  declared dead; a stem naming no record is declared native-absent; the guest
//                  routine that names a stem is read from the ELF (.symtab + literal pools).
//   E. REFERENCES  every id the data can request - maps, scenes, sprites, catalogs, minigame
//                  contracts, and every script chunk decoded with the pack's own decoder (cond 1/4,
//                  ops 15/17/25/26/35/36/52 ... per pack) - resolves to an existing record AND file.
//   F. PAIRING     every sprite definition with a drawable part has its paired image container and
//                  every part child index lies inside it (packs 2/3 re-parse the wire bytes).
//   G. CODE        every resource-name literal / template in src/ (comment-proof tokenizer, checked
//                  against acorn on all 544 modules) resolves in its pack; hard-coded audio tables
//                  (pack 2 audio-manifest.js, pack 3 ui/rop3/audio.js) equal the manifest.
//   H. CONSUMPTION every VFS record is classified; the ones the port never requests carry a declared
//                  decision (dead in the original / native-used but unwired / network out of scope /
//                  extract-time only), verified against the guest functions that name them.
//   I. BUILD       scripts/build.mjs runBuild into a scratch dir ships every file of each pack byte
//                  for byte; public/sw.js is cache-first for every same-origin GET (no allow-list).
//
// Usage: node tools/asset-completeness-rop123.mjs [--pack 1,2,3] [--no-build] [--json out.json]
// Exit code 1 when any check fails. Library use: import { runAll } from this file.
// Not proven (stated, not hidden): that every present record is DRAWN or that behaviour matches the
// original - this is name/id coverage over the data and the code, not pixel or route parity.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { listZipEntries, readZipEntry } from '../scripts/lib/zip-reader.mjs';
import { Findings, sha256Bytes as sha256, walkFiles } from './lib/asset-check-common.mjs';

export { Findings };
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/* ------------------------------------------------------------------ pack table ------------ */

export const PACKS = Object.freeze({
  1: Object.freeze({
    n: 1, dir: 'assets', web: '/assets/', apk: 'roomofprey1_64bit_v6.apk', ref: 'reference/assets/rop1',
    // Names the runtime requests for `kind` BGM / SFX (src/game/registry.js audio templates).
    audio: { bgm: (id) => `snd/_S_BG_${pad2(id)}.ogg`, sfx: (id) => `snd/_S_EFF_${pad2(id)}.ogg` },
  }),
  2: Object.freeze({
    n: 2, dir: 'assets2', web: '/assets2/', apk: 'roomofprey2_64bit_v6.apk', ref: 'reference/assets/rop2',
    audio: { bgm: (id) => `snd/S_BG_${pad2(id)}.ogg`, sfx: (id) => `snd/S_EFF_${pad2(id)}.ogg` },
  }),
  3: Object.freeze({
    n: 3, dir: 'assets3', web: '/assets3/', apk: 'roomofprey3_64bit_v6.apk', ref: 'reference/assets/rop3',
    audio: { bgm: (id) => `snd/S_BG_${pad2(id)}.ogg`, sfx: (id) => `snd/S_EFF_${pad2(id)}.ogg` },
  }),
});

/** Dist size pins (tests/rop6-build.test.js EXPECT + docs/EXTRACTED_ASSETS.md table). */
export const SIZE_PINS = Object.freeze({
  1: { files: 719, bytes: 7910140 },
  2: { files: 1358, bytes: 11703521 },
  3: { files: 1712, bytes: 15123785 },
});

export function pad2(id) { return String(id).padStart(2, '0'); }
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const hexBytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
const sorted = (iter) => [...iter].sort();
const s8 = (v) => ((v & 0xff) << 24) >> 24;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ------------------------------------------------------------------ zip / APK ------------- */

/** Minimal ZIP reader (central directory + stored/deflate) backed by `scripts/lib/zip-reader.mjs`. */
export function readZip(file) {
  const buf = readFileSync(file);
  const { entries: list } = listZipEntries(buf, { prefix: `zip (${file})` });
  const entries = new Map();
  for (const e of list) {
    const name = e.nameRaw.toString('utf8');
    entries.set(name, { ...e, name });
  }
  return {
    names: [...entries.keys()],
    entries,
    read(name) {
      const e = entries.get(name);
      if (!e) return null;
      return readZipEntry(buf, e, { prefix: `zip (${file})` });
    },
  };
}

/** NUL-delimited resource-path strings in the guest ELF (`dir/NAME[%02d]` shapes). The guest also
 *  embeds a bare file-name table (`RPT`, `_IMG_C_POINT`, ... no directory): that is the VFS catalog
 *  copy, not a use, so only directory-qualified strings count as requests. */
export function nativeNameStrings(guest) {
  const text = guest.toString('latin1');
  const re = /(?<=\x00)[a-z_]{1,10}\/[A-Za-z0-9_%.\-]+(?=\x00)/g;
  return sorted(new Set(text.match(re) ?? []));
}

/** Does native string `stem` request record `name`? Exact, or stem + numeric/underscore tail, or a
 *  printf template (`%02d` -> digits). Generic `%s` templates are too broad to count as evidence. */
export function stemMatches(stem, name) {
  if (stem === name) return true;
  if (stem.includes('%s')) return false;
  if (stem.includes('%')) {
    const re = new RegExp(`^${esc(stem).replace(/%0?\d*d/g, '[0-9]+')}$`);
    return re.test(name);
  }
  return name.startsWith(stem) && /^[0-9]+(?:_[0-9A-Za-z]+)*(?:\.\w+)?$/.test(name.slice(stem.length));
}

/* ------------------------------------------------------------------ JS literal scanner ---- */

/** Comment- and regex-aware scan of every string / template literal of a JS module. Validated
 *  against acorn (544 src files, identical string + template-quasi multisets). Templates keep their
 *  quasis in `parts` (placeholders between them). */
export function scanLiterals(src) {
  const out = [];
  const n = src.length;
  let i = 0;
  let prev = '';
  let prevWord = '';
  const REGEX_AFTER = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
  const idStart = (c) => /[A-Za-z_$]/.test(c);
  const idPart = (c) => /[A-Za-z0-9_$]/.test(c);
  const simpleEscape = (d) => (d === 'n' ? '\n' : d === 't' ? '\t' : d === 'r' ? '\r' : d === '0' ? '\0' : null);

  function readString(q) {
    const start = i;
    i += 1;
    let val = '';
    while (i < n) {
      const c = src[i];
      if (c === '\\') {
        const d = src[i + 1];
        const simple = simpleEscape(d);
        if (simple !== null) val += simple;
        else if (d === 'x') { val += String.fromCharCode(parseInt(src.slice(i + 2, i + 4), 16)); i += 2; } else if (d === 'u') {
          if (src[i + 2] === '{') {
            const e = src.indexOf('}', i);
            val += String.fromCodePoint(parseInt(src.slice(i + 3, e), 16));
            i = e - 1;
          } else { val += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16)); i += 4; }
        } else if (d !== '\n') val += d;
        i += 2;
        continue;
      }
      if (c === q) { i += 1; out.push({ kind: 'string', value: val, index: start }); return; }
      val += c;
      i += 1;
    }
  }

  function readTemplate() {
    const start = i;
    i += 1;
    let cooked = '';
    const parts = [];
    while (i < n) {
      const c = src[i];
      if (c === '\\') {
        const d = src[i + 1];
        const simple = simpleEscape(d);
        if (simple !== null) cooked += simple;
        else if (d === 'x') { cooked += String.fromCharCode(parseInt(src.slice(i + 2, i + 4), 16)); i += 2; } else if (d === 'u') { cooked += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16)); i += 4; } else if (d !== '\n') cooked += d;
        i += 2;
        continue;
      }
      if (c === '`') { i += 1; parts.push(cooked); out.push({ kind: 'template', parts, value: parts.join('\u0000'), index: start }); return; }
      if (c === '$' && src[i + 1] === '{') {
        parts.push(cooked);
        cooked = '';
        i += 2;
        const sp = prev;
        const sw = prevWord;
        prev = '';
        prevWord = '';
        scanCode(true);
        prev = sp;
        prevWord = sw;
        continue;
      }
      cooked += c;
      i += 1;
    }
  }

  function scanCode(inTemplate) {
    let depth = 0;
    while (i < n) {
      const c = src[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i += 1; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i += 1; continue; }
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
      if (c === '"' || c === "'") { readString(c); prev = '"'; prevWord = ''; continue; }
      if (c === '`') { readTemplate(); prev = '"'; prevWord = ''; continue; }
      if (c === '{') { depth += 1; i += 1; prev = '{'; prevWord = ''; continue; }
      if (c === '}') {
        if (inTemplate && depth === 0) { i += 1; return; }
        depth -= 1; i += 1; prev = '}'; prevWord = ''; continue;
      }
      if (c === '/') {
        const regexOk = prev === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prev) || (prev === 'w' && REGEX_AFTER.has(prevWord));
        if (regexOk) {
          i += 1;
          let inClass = false;
          while (i < n) {
            const d = src[i];
            if (d === '\\') { i += 2; continue; }
            if (d === '[') inClass = true;
            else if (d === ']') inClass = false;
            else if (d === '/' && !inClass) { i += 1; break; } else if (d === '\n') break;
            i += 1;
          }
          while (i < n && idPart(src[i])) i += 1;
          prev = ')'; prevWord = '';
          continue;
        }
        i += 1; prev = '/'; prevWord = ''; continue;
      }
      if (idStart(c)) {
        let e = i + 1;
        while (e < n && idPart(src[e])) e += 1;
        prevWord = src.slice(i, e); prev = 'w'; i = e; continue;
      }
      if (/[0-9]/.test(c)) {
        let e = i + 1;
        while (e < n && /[0-9A-Za-z_.]/.test(src[e])) e += 1;
        prev = '0'; prevWord = ''; i = e; continue;
      }
      prev = c; prevWord = ''; i += 1;
    }
  }

  scanCode(false);
  return out;
}

/* ------------------------------------------------------------------ pack loading ---------- */

export function loadPack(root, n) {
  const def = PACKS[n];
  const base = join(root, 'public', def.dir);
  const manifest = readJson(join(base, 'manifest.json'));
  const recs = new Map();
  for (const r of manifest.records) if (r.name) recs.set(r.name, r);
  const images = new Map(manifest.images.map((i) => [i.id, i]));
  const audio = new Map(manifest.audio.map((a) => [a.name, a]));
  const json = {};
  for (const f of ['sprites', 'maps', 'catalogs', 'linked-text', 'font', 'content', 'font-glyphs', 'minigames', 'particles', 'shell-records']) {
    const p = join(base, `${f}.json`);
    if (existsSync(p)) json[f] = readJson(p);
  }
  return { n, def, root, base, manifest, recs, images, audio, json };
}

/** `public/assetsN/images/<id>.png` for an image entry (the manifest `src` is `/assetsN/...`). */
export function imageFile(pack, img) { return join(pack.root, 'public', img.src.replace(/^\//, '')); }
export function audioFile(pack, a) { return join(pack.root, 'public', a.src.replace(/^\//, '')); }

/* ------------------------------------------------------------------ A. tree --------------- */

export function checkTree(pack, F) {
  const S = `pack${pack.n}.tree`;
  const files = walkFiles(pack.base);
  let bytes = 0;
  for (const f of files) bytes += statSync(join(pack.base, f)).size;
  const fileSet = new Set(files);
  const claimed = new Set(['manifest.json']);
  const missing = [];
  for (const img of pack.manifest.images) {
    const rel = img.src.replace(new RegExp(`^${esc(pack.def.web)}`), '');
    if (!img.src.startsWith(pack.def.web) || rel !== `images/${img.id}.png`) F.fail(S, `image ${img.id} src ${img.src} is not ${pack.def.web}images/<id>.png`);
    claimed.add(rel);
    if (!fileSet.has(rel)) missing.push(rel);
  }
  for (const a of pack.manifest.audio) {
    const rel = a.src.replace(new RegExp(`^${esc(pack.def.web)}`), '');
    if (!a.src.startsWith(pack.def.web) || !/^audio\/[0-9a-f]{8}\.ogg$/.test(rel)) F.fail(S, `audio ${a.name} src ${a.src} is not ${pack.def.web}audio/<hash>.ogg`);
    claimed.add(rel);
    if (!fileSet.has(rel)) missing.push(rel);
  }
  for (const m of missing) F.fail(S, `manifest names ${m} but it is not on disk`);
  const jsonFiles = files.filter((f) => !f.includes('/') && f.endsWith('.json'));
  for (const j of jsonFiles) claimed.add(j);
  const orphans = files.filter((f) => !claimed.has(f));
  for (const o of orphans) F.fail(S, `orphan file ${o}: on disk, named by no manifest entry and not a root JSON`);
  // record <-> image cross references
  let imageChildren = 0;
  for (const r of pack.manifest.records) {
    for (const id of r.imageIds ?? []) {
      imageChildren += 1;
      if (!pack.images.has(id)) F.fail(S, `record ${r.name ?? r.hash} child ${id} has no manifest image`);
    }
    if (r.kind === 'ogg' && !pack.audio.has(r.name)) F.fail(S, `ogg record ${r.name} has no manifest audio entry`);
  }
  for (const img of pack.manifest.images) {
    for (const o of img.occurrences ?? []) {
      const r = pack.manifest.records[o.recordIndex];
      if (!r || !(r.imageIds ?? []).includes(img.id)) F.fail(S, `image ${img.id} occurrence ${o.recordName} does not list it`);
    }
  }
  // reference manifest: runtime.files == disk tree (names + sizes), cheap (no hashing).
  const refPath = join(pack.root, pack.def.ref, 'manifest.json');
  let refRuntime = null;
  if (existsSync(refPath)) {
    const ref = readJson(refPath);
    refRuntime = Object.keys(ref.runtime.files).length;
    const want = new Set(Object.keys(ref.runtime.files));
    for (const f of files) {
      if (!want.has(f)) F.fail(S, `reference manifest runtime.files lacks ${f}`);
      else if (statSync(join(pack.base, f)).size !== ref.runtime.files[f].bytes) F.fail(S, `${f}: size differs from reference manifest`);
    }
    for (const f of want) if (!fileSet.has(f)) F.fail(S, `reference manifest runtime.files names ${f}, not on disk`);
  }
  const pin = SIZE_PINS[pack.n];
  if (files.length !== pin.files || bytes !== pin.bytes) F.fail(S, `tree is ${files.length} files / ${bytes} B, pin is ${pin.files} / ${pin.bytes}`);
  return {
    files: files.length, bytes, images: pack.manifest.images.length, audio: pack.manifest.audio.length,
    records: pack.manifest.records.length, imageChildren, orphans, missing, referenceRuntimeFiles: refRuntime, pin,
  };
}

/** The pin must also read the same in the two places that quote it (test + docs). */
export function checkPinSources(root, F) {
  const S = 'pins';
  const out = {};
  const testText = readFileSync(join(root, 'tests', 'unit', 'rop6', 'rop6-build.test.js'), 'utf8');
  const docsText = readFileSync(join(root, 'docs', 'EXTRACTED_ASSETS.md'), 'utf8');
  const keyOf = { 1: 'assets', 2: 'assets2', 3: 'assets3' };
  for (const [n, pin] of Object.entries(SIZE_PINS)) {
    const t = `'${keyOf[n]}': { n: ${pin.files}, bytes: ${pin.bytes} }`;
    const inTest = testText.includes(t);
    const d = `| ${n} | \`public/${PACKS[n].dir}/\` | ${pin.files.toLocaleString('en-US')} | ${pin.bytes.toLocaleString('en-US')} |`;
    const inDocs = docsText.includes(d);
    if (!inTest) F.fail(S, `tests/rop6-build.test.js no longer pins ${t}`);
    if (!inDocs) F.fail(S, `docs/EXTRACTED_ASSETS.md no longer lists pack ${n} as ${d}`);
    out[n] = { test: inTest, docs: inDocs };
  }
  return out;
}

/* ------------------------------------------------------------------ B. json set ----------- */

/** The JSON each pack fetches at runtime and the files that exist only as extraction records.
 *  Pack 1: src/app.js (manifest, sprites, maps, font, catalogs, linked-text). Pack 2:
 *  src/game/rop2/boot.js fetchAll (manifest, maps, sprites, font, content, font-glyphs). Pack 3:
 *  src/game/rop3/boot.js fetchAll + src/app.js (shell-records, catalogs, linked-text). `format` is the
 *  tag the loader validates. Reference-only files are the extraction source of fetched ones (pack 2's
 *  catalogs.json/linked-text.json feed content.json) or bundled in code (minigame strings). */
export const JSON_SETS = Object.freeze({
  1: {
    runtime: { 'manifest.json': null, 'sprites.json': 'roomofprey-sprite-audit-v2', 'maps.json': 'roomofprey-map-audit-v1', 'font.json': null, 'catalogs.json': 'roomofprey-catalogs-v1', 'linked-text.json': 'roomofprey-linked-text-v1' },
    referenceOnly: { 'minigames.json': 'strings bundled in src/minigames/constants.js; tests/minigames.test.js pins the JSON to them' },
  },
  2: {
    runtime: { 'manifest.json': null, 'sprites.json': 'roomofprey2-sprite-audit-v1', 'maps.json': 'roomofprey2-map-audit-v1', 'font.json': null, 'content.json': null, 'font-glyphs.json': null },
    referenceOnly: {
      'catalogs.json': 'the d/DI_* extraction content.json is built from (content.json counts == catalog rows, checked here)',
      'linked-text.json': 'the t/T_* banks; content.json textBanks carries every one the pack-2 host reads',
      'minigames.json': 'popup-card strings, bundled in src/game/rop2/minigames; the JSON is the extraction record',
    },
  },
  3: {
    runtime: { 'manifest.json': null, 'sprites.json': 'roomofprey3-sprite-audit-v1', 'maps.json': 'roomofprey3-map-audit-v1', 'font.json': null, 'catalogs.json': null, 'linked-text.json': null, 'content.json': null, 'font-glyphs.json': null, 'particles.json': 'roomofprey3-particles-v1', 'shell-records.json': 'roomofprey3-shell-records-v1' },
    referenceOnly: {},
  },
});

export function checkJsonSet(pack, F, bootFiles, lits = []) {
  const S = `pack${pack.n}.json`;
  const spec = JSON_SETS[pack.n];
  const onDisk = readdirSync(pack.base).filter((f) => f.endsWith('.json'));
  const named = new Set(lits.filter((l) => l.kind === 'string' && (l.scope === pack.n || l.scope === 0)).map((l) => l.value));
  for (const f of Object.keys(spec.runtime)) {
    if (!onDisk.includes(f)) F.fail(S, `${f} is fetched by the runtime but missing from public/${pack.def.dir}/`);
    if (!bootFiles.includes(f) && !named.has(f)) F.fail(S, `${f}: neither the registry bootFiles nor a string literal in shared / rop${pack.n} src names it, so the runtime no longer fetches it`);
  }
  for (const [f, tag] of Object.entries(spec.runtime)) {
    if (!tag) continue;
    const j = pack.json[f.replace(/\.json$/, '')];
    if (!j || j.format !== tag) F.fail(S, `${f}: format ${j?.format} != ${tag}`);
  }
  for (const f of onDisk) {
    if (!(f in spec.runtime) && !(f in spec.referenceOnly)) F.fail(S, `${f} is on disk but neither fetched nor declared reference-only`);
  }
  // a reference-only file must not be named by the pack's own modules (pack 1: shared code; 2/3: rop<N>/)
  const own = lits.filter((l) => l.kind === 'string' && l.scope === (pack.n === 1 ? 0 : pack.n));
  for (const f of Object.keys(spec.referenceOnly)) {
    if (!onDisk.includes(f)) F.fail(S, `reference-only ${f} missing`);
    const hit = own.find((l) => l.value === f);
    if (hit) F.fail(S, `reference-only ${f} is named by ${hit.file}: it is fetched after all, declare it in the runtime set`);
  }
  return { runtime: Object.keys(spec.runtime), referenceOnly: Object.keys(spec.referenceOnly), onDisk };
}

/* ------------------------------------------------------------------ C. provenance --------- */

/** Original (pre-conversion) bytes of one VFS record, from the committed reference dump. */
export function refRecord(pack, rec) {
  if (!pack.refManifest) pack.refManifest = readJson(join(pack.root, pack.def.ref, 'manifest.json'));
  if (!pack.refByIndex) pack.refByIndex = new Map(pack.refManifest.entries.map((e) => [e.index, e]));
  const e = pack.refByIndex.get(rec.index);
  if (!e || e.sha256 !== rec.sha256 || e.bytes !== rec.size) throw new Error(`reference dump of record ${rec.index} (${rec.name}) disagrees with the manifest`);
  const bytes = readFileSync(join(pack.root, e.path));
  if (sha256(bytes) !== rec.sha256) throw new Error(`reference dump ${e.path} does not hash to ${rec.sha256}`);
  return bytes;
}

/** Native linked-text framing: [u16 total][u16 count][u16 offsets[count]] NUL-terminated CP949. */
export function decodeLinkedBank(bytes) {
  if (bytes.length < 4) return null;
  const count = bytes.readUInt16LE(2);
  if (4 + 2 * count > bytes.length) return null;
  const dec = new TextDecoder('euc-kr', { fatal: true });
  const out = [];
  try {
    for (let i = 0; i < count; i += 1) {
      const o = bytes.readUInt16LE(4 + 2 * i);
      const e = bytes.indexOf(0, o);
      if (e < 0) return null;
      out.push(dec.decode(bytes.subarray(o, e)));
    }
  } catch { return null; }
  return out;
}

/**
 * Who consumes each VFS data record. Every claim is checked against the VFS record itself
 * (name + index + hash + size + sha256), never against the JSON's own say-so.
 * Returns { covered: Map(index -> consumer), claims, uncovered: [rec] }.
 */
export async function checkProvenance(pack, F, inline) {
  const S = `pack${pack.n}.provenance`;
  const covered = new Map();
  const claims = {};
  const claim = (consumer, rec, why = '') => {
    if (!covered.has(rec.index)) covered.set(rec.index, consumer + why);
    claims[consumer] = (claims[consumer] ?? 0) + 1;
  };
  const recAt = (idx) => pack.manifest.records[idx];
  /** A JSON entry that pins a VFS record by index (+ optional name/hash/size/sha). */
  const pinned = (consumer, where, e, { size = e.size ?? e.byteLength, name = e.name, hash = e.hash ?? e.recordHash } = {}) => {
    const idx = e.recordIndex ?? e.index;
    const rec = recAt(idx);
    if (!rec) { F.fail(S, `${consumer} ${where}: record index ${idx} does not exist`); return; }
    if (name !== undefined && rec.name !== name) F.fail(S, `${consumer} ${where}: names ${name}, VFS record ${idx} is ${rec.name}`);
    if (hash !== undefined && rec.hash !== hash) F.fail(S, `${consumer} ${where}: hash ${hash} != VFS ${rec.hash}`);
    if (size !== undefined && rec.size !== size) F.fail(S, `${consumer} ${where}: size ${size} != VFS ${rec.size}`);
    if (e.sha256 !== undefined && rec.sha256 !== e.sha256) F.fail(S, `${consumer} ${where}: sha256 differs from VFS record ${rec.name}`);
    claim(consumer, rec);
  };

  // maps / scenes: path + byteLength + exact parse
  for (const m of pack.json.maps.maps) {
    const rec = pack.recs.get(m.path);
    if (!rec) { F.fail(S, `maps.json ${m.path}: no VFS record`); continue; }
    if (rec.size !== m.byteLength || m.consumedBytes !== m.byteLength) F.fail(S, `maps.json ${m.path}: byteLength ${m.byteLength}/consumed ${m.consumedBytes} vs VFS ${rec.size}`);
    claim('maps.json', rec);
  }
  for (const sc of pack.json.maps.scenes ?? []) {
    const rec = pack.recs.get(sc.path);
    if (!rec) { F.fail(S, `maps.json ${sc.path}: no VFS record`); continue; }
    if (rec.size !== sc.byteLength || sc.consumedBytes !== sc.byteLength || sc.exactEof !== true) F.fail(S, `maps.json ${sc.path}: byteLength ${sc.byteLength}/consumed ${sc.consumedBytes}/exactEof ${sc.exactEof} vs VFS ${rec.size}`);
    claim('maps.json', rec);
  }
  // sprites
  for (const sp of pack.json.sprites.sprites) {
    const rec = pack.recs.get(sp.name);
    if (!rec) { F.fail(S, `sprites.json ${sp.name}: no VFS record`); continue; }
    if (pack.n === 1 && sp.status !== 'parsed-exact-eof') F.fail(S, `sprites.json ${sp.name}: status ${sp.status}`);
    pinned('sprites.json', sp.name, { ...sp, recordIndex: rec.index }, { size: sp.byteLength, hash: sp.recordHash });
    if (sp.recordIndex !== rec.index) F.fail(S, `sprites.json ${sp.name}: recordIndex ${sp.recordIndex} != ${rec.index}`);
  }
  // catalogs
  if (pack.n === 1) {
    const src = pack.json.catalogs.sources;
    for (const [k, e] of Object.entries(src)) {
      pinned('catalogs.json', `sources.${k}`, e);
      if (e.alternate) pinned('catalogs.json(alternate)', `sources.${k}.alternate`, e.alternate);
    }
  } else {
    for (const [k, g] of Object.entries(pack.json.catalogs.groups)) pinned('catalogs.json', `groups.${k}`, g, { size: g.byteLength });
  }
  // linked text
  if (pack.n === 1) {
    for (const [k, e] of Object.entries(pack.json['linked-text'].sources)) pinned('linked-text.json', k, e);
  } else {
    for (const [name, b] of Object.entries(pack.json['linked-text'].banks)) pinned('linked-text.json', name, { ...b, name, recordIndex: b.recordIndex }, { size: b.size });
  }
  // font tables
  if (pack.n === 1) {
    for (const [k, e] of Object.entries(pack.json.font.source)) pinned('font.json', k, e);
  } else {
    for (const [name, e] of Object.entries(pack.json.font.tables)) pinned('font.json', name, { ...e, name }, { size: e.size });
  }
  // minigame strings (reference-only JSON, but the VFS record is carried by it)
  if (pack.json.minigames) {
    const e = pack.json.minigames.source;
    pinned('minigames.json', e.name, { ...e, recordIndex: e.recordIndex });
  }
  // pack 3 extras
  if (pack.n === 3) {
    for (const [name, e] of Object.entries(pack.json['shell-records'].records)) {
      const rec = pack.recs.get(name);
      if (!rec) { F.fail(S, `shell-records.json ${name}: no VFS record`); continue; }
      const bytes = Buffer.from(e.payloadHex, 'hex');
      if (rec.index !== e.index || rec.size !== e.size || bytes.length !== rec.size || sha256(bytes) !== rec.sha256 || e.sha256 !== rec.sha256) F.fail(S, `shell-records.json ${name}: payload is not the VFS record`);
      claim('shell-records.json', rec);
    }
    for (const [name, hex] of Object.entries(pack.json.particles.records)) {
      const rec = pack.recs.get(name);
      if (!rec) { F.fail(S, `particles.json ${name}: no VFS record`); continue; }
      const bytes = Buffer.from(hex, 'hex');
      if (bytes.length !== rec.size || sha256(bytes) !== rec.sha256) F.fail(S, `particles.json ${name}: payload is not the VFS record`);
      claim('particles.json', rec);
    }
  }
  // pack 2/3 content.json text banks: every bank string equals the decoded VFS record
  if (pack.n >= 2) {
    for (const [name, bank] of Object.entries(pack.json.content.textBanks ?? {})) {
      const rec = pack.recs.get(name);
      if (!rec) { F.fail(S, `content.json textBanks ${name}: no VFS record`); continue; }
      const strings = decodeLinkedBank(refRecord(pack, rec));
      const entries = (bank.entries ?? []).map((e) => (typeof e === 'string' ? e : e.text));
      if (!strings || strings.length !== entries.length || strings.some((s, i) => s !== entries[i])) F.fail(S, `content.json textBanks ${name}: strings differ from the decoded VFS record`);
      claim('content.json(textBanks)', rec);
    }
  }
  // pack 1 inline text modules: decode the VFS record, compare with the module's strings
  // (allowing only declared Approved ROP1-Bxx overrides whose raw VFS text and port text both match)
  if (pack.n === 1) {
    const bankOverrides = INLINE_BANK_OVERRIDES[pack.n] ?? {};
    for (const [name, strings] of Object.entries(inline)) {
      const rec = pack.recs.get(name);
      if (!rec) { F.fail(S, `inline bank ${name}: no VFS record`); continue; }
      const decoded = decodeLinkedBank(refRecord(pack, rec));
      const overrides = bankOverrides[name] ?? {};
      const overridesValid = Boolean(decoded) && Object.entries(overrides).every(([idx, o]) => decoded[Number(idx)] === o.vfs);
      const stringsMatch = Boolean(decoded) && decoded.length === strings.length
        && decoded.every((s, i) => strings[i] === (i in overrides ? overrides[i].port : s));
      if (!overridesValid || !stringsMatch) F.fail(S, `inline bank ${name}: module strings differ from the decoded VFS record`);
      claim('src/resources (inline text)', rec);
    }
  }
  const data = pack.manifest.records.filter((r) => r.kind === 'data');
  // `alternate` entries are preserved bytes, not served data: count them as not-served.
  const preservedOnly = data.filter((r) => String(covered.get(r.index)).startsWith('catalogs.json(alternate)'));
  const uncovered = data.filter((r) => !covered.has(r.index) || preservedOnly.includes(r));
  const declared = DEAD_DATA[pack.n];
  const label = (r) => r.name ?? '(vfs-name-catalog)';
  for (const r of uncovered) {
    if (!(label(r) in declared)) F.fail(S, `data record ${label(r)} (${r.size} B) is consumed by no served JSON and is not declared dead`);
  }
  for (const name of Object.keys(declared)) {
    if (!uncovered.some((r) => label(r) === name)) F.fail(S, `declared dead data ${name} is now consumed (or gone): update DEAD_DATA`);
  }
  return {
    dataRecords: data.length, claims, covered, uncovered: uncovered.map((r) => ({ name: label(r), size: r.size, reason: declared[label(r)] ?? null })),
  };
}

/** Approved pack-1 inline text improvements where the module intentionally corrects a VFS typo
 *  (loadCommon 0x5bf50 loads bank 3 't/RTH_TOUCH' 0x6e870; HelpMenu_setText 0x499c8..0x49a18).
 *  Each override pins both the original VFS entry (`vfs`), the approved module text (`port`), and
 *  the source markers checked by `checkEvidence` -- one [file, text] pair, or a list of pairs when the
 *  same replacement carries several approved corrections. All other entries must equal the VFS record. */
/** Approved pack-1 served-text improvements where a serving module intentionally corrects a shipped
 *  string (map dialogue via src/render/text.js, keyword pages via src/resources/catalogs.js,
 *  load prompts via src/resources/linked-text.js). Each override pins the shipped VFS entry
 *  (`vfs`, equal to the served JSON) and the corrected served text (`port`), plus the source
 *  markers checked by `checkEvidence`. All undeclared entries are served verbatim. */
export const SERVED_TEXT_OVERRIDES = Object.freeze({
  1: Object.freeze({
    'mf/_FILE_M_105': Object.freeze({
      15: Object.freeze({
        approvedId: 'ROP1-B292',
        vfs: '마음이 동한다.;이런 느낌은 오랫만이다.',
        port: '마음이 동한다.;이런 느낌은 오랜만이다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B292 (S19-02)'],
      }),
      19: Object.freeze({
        approvedId: 'ROP1-B292',
        vfs: '}낚시대를 꺼내어 두 손으로 잡고 무릎으로 부러뜨려 버렸다.&',
        port: '}낚싯대를 꺼내어 두 손으로 잡고 무릎으로 부러뜨려 버렸다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B292 (S19-02)'],
      }),
      21: Object.freeze({
        approvedId: 'ROP1-B292',
        vfs: '}부러진 낚시대를 던져버린 남자는 주머니에 손을 꽂고 휘파람을 불며 저택으로 향했다.&',
        port: '}부러진 낚싯대를 던져버린 남자는 주머니에 손을 꽂고 휘파람을 불며 저택으로 향했다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B292 (S19-02)'],
      }),
      10: Object.freeze({
        approvedId: 'ROP1-B292 + ROP1-B293',
        vfs: '뭣하러 저런 폭싹 무너지려는 건물에 들어가는거야.',
        port: '뭣하러 저런 폭삭 무너지려는 건물에 들어가는 거야.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B292 (S19-02)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
        ],
      }),
      3: Object.freeze({
        approvedId: 'ROP1-B293 + ROP1-B331',
        vfs: '비는 쳐오고 인적없는 길에서 차는 퍼지고.. 짜증난다. 짜증나.',
        port: '비는 쳐오고 인적 없는 길에서 차는 퍼지고.. 짜증 난다. 짜증 나.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B331 (S19-V01)'],
        ],
      }),
      6: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '..끊는다고 했었지. 이제 안하던 짓은 절대 하지 말아야겠구만. 사절이다. 사절이야.',
        port: '..끊는다고 했었지. 이제 안 하던 짓은 절대 하지 말아야겠구만. 사절이다. 사절이야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      14: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '..한 두 녀석이 들어가는 게 아니다 이거지.',
        port: '..한두 녀석이 들어가는 게 아니다 이거지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      2: Object.freeze({
        approvedId: 'ROP1-B297',
        vfs: '망할 자식들 잡아 넣는 게 재밌지 내 팔자에 무슨 낚시냐고.',
        port: '망할 자식들 잡아넣는 게 재밌지 내 팔자에 무슨 낚시냐고.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B297 (S19-V03)'],
      }),
      20: Object.freeze({
        approvedId: 'ROP1-B297',
        vfs: '개똥같은 낚시, 내 평생 다시 하나 봐라.',
        port: '개똥 같은 낚시, 내 평생 다시 하나 봐라.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B297 (S19-V03)'],
      }),
      25: Object.freeze({
        approvedId: 'ROP1-B297',
        vfs: '피차 아까운 시간낭비는 이쯤 하지.',
        port: '피차 아까운 시간 낭비는 이쯤 하지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B297 (S19-V03)'],
      }),
      30: Object.freeze({
        approvedId: 'ROP1-B297',
        vfs: '}너희는;살아있을 자격이 없다.&',
        port: '}너희는;살아 있을 자격이 없다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B297 (S19-V03)'],
      }),
      7: Object.freeze({
        approvedId: 'ROP1-B331',
        vfs: '}대신 가져온 금연껌을 몇 개 쥐고 털어넣었다.&',
        port: '}대신 가져온 금연껌을 몇 개 쥐고 털어 넣었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B331 (S19-V01)'],
      }),
    }),
    'mf/_FILE_M_106': Object.freeze({
      14: Object.freeze({
        approvedId: 'ROP1-B292',
        vfs: '게다가 초대라는 것도 영 수상하고, 오란다고 다 온 댁들도 어딘가 캥기는 게 있겠지.',
        port: '게다가 초대라는 것도 영 수상하고, 오란다고 다 온 댁들도 어딘가 켕기는 게 있겠지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B292 (S19-02)'],
      }),
      52: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '}아무래도 초대를 받은 건 나와 승아만이 아닌 듯 하다.&',
        port: '}아무래도 초대를 받은 건 나와 승아만이 아닌 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      54: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '좋지 않은 일 때문이란 걸 알텐데요.',
        port: '좋지 않은 일 때문이란 걸 알 텐데요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      62: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '{[SYSTEM : 키워드 파일(2/2)]&;;단축아이콘 b로 메뉴를 연 뒤 세번째의 [키워드 파일] 항목에서 확인할 수 있다.;단축아이콘 g;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        port: '{[SYSTEM : 키워드 파일(2/2)]&;;단축아이콘 b로 메뉴를 연 뒤 세 번째의 [키워드 파일] 항목에서 확인할 수 있다.;단축아이콘 g;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      9: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '}불안해 하는 승아를 곁눈질하며 몸을 일으켰다.&',
        port: '}불안해하는 승아를 곁눈질하며 몸을 일으켰다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      7: Object.freeze({
        approvedId: 'ROP1-B297',
        vfs: '정신 차려보니 다 죽은 듯이 자고 있더라고.',
        port: '정신 차려 보니 다 죽은 듯이 자고 있더라고.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B297 (S19-V03)'],
      }),
      8: Object.freeze({
        approvedId: 'ROP1-B297',
        vfs: '몸에 지닌 휴대폰이나 연락할 수단들도 몽땅 사라져버렸어.',
        port: '몸에 지닌 휴대폰이나 연락할 수단들도 몽땅 사라져 버렸어.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B297 (S19-V03)'],
      }),
      16: Object.freeze({
        approvedId: 'ROP1-B297',
        vfs: '}남자는 무엇이 신나는지 몸을 흔들며 소리죽여 웃었다.&',
        port: '}남자는 무엇이 신나는지 몸을 흔들며 소리 죽여 웃었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B297 (S19-V03)'],
      }),
      6: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '아무래도 우리가 정신을 잃은 건 가스 때문인 듯 해.',
        port: '아무래도 우리가 정신을 잃은 건 가스 때문인 듯해.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      17: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '}듣자하니 초대를 받은 건 나와 승아만이 아닌 듯 하다.&',
        port: '}듣자 하니 초대를 받은 건 나와 승아만이 아닌 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      21: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '그런 말 함부로 하는 사람은 짭새 뿐이었지.',
        port: '그런 말 함부로 하는 사람은 짭새뿐이었지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      26: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '서로들 도와가며 헤쳐나가는 수 밖엔 없겠군.',
        port: '서로들 도와가며 헤쳐나가는 수밖엔 없겠군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      32: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '몸쓰는 일은 그쪽이 하고, 난 머리를 쓰겠다 이거지.',
        port: '몸 쓰는 일은 그쪽이 하고, 난 머리를 쓰겠다 이거지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      34: Object.freeze({
        approvedId: 'ROP1-B293',
        vfs: '{[SYSTEM : 2회차 이후(1/2)]&;;새로운 등장인물 [하무열]이 등장함.;사건의 진상을 밝히고 이 곳에서 빠져나갈 수 있음.;바뀐 대화 내용과 새로 등장하는 키워드에 유념하며 진행.',
        port: '{[SYSTEM : 2회차 이후(1/2)]&;;새로운 등장인물 [하무열]이 등장함.;사건의 진상을 밝히고 이곳에서 빠져나갈 수 있음.;바뀐 대화 내용과 새로 등장하는 키워드에 유념하며 진행.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
      }),
      38: Object.freeze({
        approvedId: 'ROP1-B293 + ROP1-B297',
        vfs: '{[SYSTEM : 2회차 키워드(2/3)]&;;이 때는 키워드의 제목만 볼 수 있으며 내용은 [미입수 키워드]로 표시됨.; 키워드를 입수하면 내용 확인이 가능해지며 선택지나 진행에 따라 얻을 수 없는 키워드도 있음.',
        port: '{[SYSTEM : 2회차 키워드(2/3)]&;;이때는 키워드의 제목만 볼 수 있으며 내용은 [미입수 키워드]로 표시됨.;키워드를 입수하면 내용 확인이 가능해지며 선택지나 진행에 따라 얻을 수 없는 키워드도 있음.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B293 (S19-03)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B297 (S19-V03)'],
        ],
      }),
      35: Object.freeze({
        approvedId: 'ROP1-B294',
        vfs: '{[SYSTEM : 2회차 이후(2/2)]&;;메인 메뉴의 [불러오기]에 [2회차 재시작] 항목이 추가되어 2회차 처음부터 재도전이 가능해짐.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        port: '{[SYSTEM : 2회차 이후(2/2)]&;;메인 메뉴의 [불러오기]에 [2회차 재도전] 항목이 추가되어 2회차 처음부터 재도전이 가능해짐.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B294 (S19-04)'],
      }),
      63: Object.freeze({
        approvedId: 'ROP1-B295',
        vfs: '{[SYSTEM : 퀵 세이브]&;;메뉴를 따로 열지 않고 게임 화면상에서 저장할 수 있다.;단축아이콘 h;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        port: '{[SYSTEM : 퀵세이브]&;;메뉴를 따로 열지 않고 게임 화면상에서 저장할 수 있다.;단축아이콘 h;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B295 (S19-V01)'],
      }),
      36: Object.freeze({
        approvedId: 'ROP1-B164 + ROP1-B296',
        vfs: '{[SYSTEM : 선택지]&;;최대 세 가지의 선택지 중 하나를 골라 진행. 선택 대기 중에는 단축아이콘 i 이나 f,g 단축아이콘을 눌러 캐릭터와 키워드 참고 가능.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        port: '{[SYSTEM : 선택지]&;;최대 세 가지의 선택지 중 하나를 골라 진행. 선택 대기 중에는 단축아이콘 b나 f,g 단축아이콘을 눌러 캐릭터와 키워드 참고 가능.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B164 (S20-V02)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B296 (S19-V02)'],
        ],
      }),
      37: Object.freeze({
        approvedId: 'ROP1-B331',
        vfs: '{[SYSTEM : 2회차 키워드(1/3)]&;;2회차부터 적용되는 키워드 입수방법의 변경점.;방에 처음 들어가면 해당 방에서 입수할 수 있는 키워드의 리스트가 [미입수 키워드]로 등록됨.',
        port: '{[SYSTEM : 2회차 키워드(1/3)]&;;2회차부터 적용되는 키워드 입수 방법의 변경점.;방에 처음 들어가면 해당 방에서 입수할 수 있는 키워드의 리스트가 [미입수 키워드]로 등록됨.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B331 (S19-V01)'],
      }),
    }),
            'mf/_FILE_M_00': Object.freeze({
      86: Object.freeze({
        approvedId: 'ROP1-B163 + ROP1-B332',
        vfs: '{[SYSTEM : 아이템 사용(2/2)]&;;단축 아이콘 f: 아이템 사용 상태의 커서-조사 커서의 전환.;단축 아이콘 e: 인벤토리에 소지한 아이템 순서대로 커서 전환.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        port: '{[SYSTEM : 아이템 사용(2/2)]&;;단축 아이콘 d: 아이템 사용 상태의 커서-조사 커서의 전환.;단축아이콘 e: 인벤토리에 소지한 아이템 순서대로 커서 전환.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B163 (S20-V01)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B332 (S19-V02)'],
        ],
      }),
      44: Object.freeze({
        approvedId: 'ROP1-B303',
        vfs: '}군데군데 헤어진 낡은 가죽 소파다. 오랫동안 사용하지 않아 먼지가 부옇게 쌓여 있다.&',
        port: '}군데군데 해어진 낡은 가죽 소파다. 오랫동안 사용하지 않아 먼지가 부옇게 쌓여 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B303 (S20-04)'],
      }),

      70: Object.freeze({
        approvedId: 'ROP1-B304',
        vfs: '나가려면 어떻게든 수를 생각해야 하는 건 사실이예요.',
        port: '나가려면 어떻게든 수를 생각해야 하는 건 사실이에요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B304 (S20-05)'],
      }),

      36: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B332',
        vfs: '{[SYSTEM : 인물 파일]&;;등장인물의 프로필이 등록 및 갱신된다. b단축아이콘으로 메뉴를 연 뒤 두번째 [인물 파일] 항목으로 들어가서 확인할 수 있다.;단축 아이콘 f;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        port: '{[SYSTEM : 인물 파일]&;;등장인물의 프로필이 등록 및 갱신된다. b단축아이콘으로 메뉴를 연 뒤 두 번째 [인물 파일] 항목으로 들어가서 확인할 수 있다.;단축아이콘 f;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B332 (S19-V02)'],
        ],
      }),

      88: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}..상자 안이 궁금하긴 하지만, 일단 문부터 조사해 보는 게 순서일 듯 하다.&',
        port: '}..상자 안이 궁금하긴 하지만, 일단 문부터 조사해 보는 게 순서일 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      17: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}나와 승아는 그 날의 일 이후로 치유되지 않는 [폐소공포증]을 갖고 있다. 괜찮을까..&',
        port: '}나와 승아는 그날의 일 이후로 치유되지 않는 [폐소공포증]을 갖고 있다. 괜찮을까..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      72: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}저쪽에서 바라보던 은영씨가 조용히 말하자 모두 그 쪽을 보았다.&',
        port: '}저쪽에서 바라보던 은영씨가 조용히 말하자 모두 그쪽을 보았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      84: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '..처음 정신을 차렸을 때, 눈 앞에 떨어져 있었어.',
        port: '..처음 정신을 차렸을 때, 눈앞에 떨어져 있었어.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      10: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '어이, 생각해보니 우리 일행중에 흥신소 아저씨가 있잖아? 그 사람에게 맡기자고.',
        port: '어이, 생각해보니 우리 일행 중에 흥신소 아저씨가 있잖아? 그 사람에게 맡기자고.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      34: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '같은 배를 탔는데 이름 정도는 알아야 안되겠나?',
        port: '같은 배를 탔는데 이름 정도는 알아야 안 되겠나?',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      61: Object.freeze({
        approvedId: 'ROP1-B358',
        vfs: '}살기어린 저주의 말이다.;자신도 모르게 손이 떨렸다.&',
        port: '}살기 어린 저주의 말이다.;자신도 모르게 손이 떨렸다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)']],
      }),

      50: Object.freeze({
        approvedId: 'ROP1-B363',
        vfs: '}하지만 봉해진 부분에 발라진 접착제가 묻어 커터칼은 못쓰게 되어버렸다.&',
        port: '}하지만 봉해진 부분에 발라진 접착제가 묻어 커터칼은 못 쓰게 되어버렸다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B363 (S20-02)'],
      }),
      30: Object.freeze({
        approvedId: 'ROP1-B370',
        vfs: '거 진짜 사람 말 안듣네. 몸뚱아리 날리가 뽀갤거 같았으면 내가 벌써 우째 했제!',
        port: '거 진짜 사람 말 안 듣네. 몸뚱아리 날리가 뽀갤 거 같았으면 내가 벌써 우째 했제!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B370 (S20-V03)'],
      }),
      96: Object.freeze({
        approvedId: 'ROP1-B375',
        vfs: '..이거, 요즘 세상에 보기드문 정신나간 자식 아냐!',
        port: '..이거, 요즘 세상에 보기 드문 정신 나간 자식 아냐!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B375 (S10-V04)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B393',
        vfs: '{[SYSTEM : 아이템 전달]&;;아이템을 다른 사람에게 전달해 사용하게 한다.;인벤토리에서 아이템 전달할 아이템을 고른 뒤 팝업에서 전달을 선택하면 나오는 캐릭터 목록에서 사용하게 할 캐릭터를 고른다.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        port: '{[SYSTEM : 아이템 전달]&;;아이템을 다른 사람에게 전달해 사용하게 한다.;인벤토리에서 전달할 아이템을 고른 뒤 팝업에서 전달을 선택하면 나오는 캐릭터 목록에서 사용하게 할 캐릭터를 고른다.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B393 (S09-01)'],
      }),

      8: Object.freeze({
        approvedId: 'ROP1-B397',
        vfs: '해 본적 없는 일인데 잘 안되는 게 당연해.',
        port: '해 본 적 없는 일인데 잘 안되는 게 당연해.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B397 (S09-05)'],
      }),
    }),
        'mf/_FILE_M_01': Object.freeze({
      34: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '자, 이걸 밀고 캐비넷을 열어봐요. 어서!',
        port: '자, 이걸 밀고 캐비닛을 열어봐요. 어서!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      37: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}쇠뭉치를 치우자, 본래 열려있던 캐비넷 문이 스르르 벌어졌다.&',
        port: '}쇠뭉치를 치우자, 본래 열려있던 캐비닛 문이 스르르 벌어졌다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      57: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}닫힌 캐비넷 앞을 큰 쇠뭉치가 막고 있다.&',
        port: '}닫힌 캐비닛 앞을 큰 쇠뭉치가 막고 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      58: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '캐비넷 안을 보고 싶은데..',
        port: '캐비닛 안을 보고 싶은데..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      63: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}철제 캐비넷이다. 아래쪽의 쇠뭉치에 문이 막혀서 열어볼 수 없다.&',
        port: '}철제 캐비닛이다. 아래쪽의 쇠뭉치에 문이 막혀서 열어볼 수 없다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      72: Object.freeze({
        approvedId: 'ROP1-B317 + ROP1-B319',
        vfs: '군대 있을 때 다 배운건데, 내가 중대장 하던 시절에 말예요-',
        port: '군대 있을 때 다 배운 건데, 내가 중대장 하던 시절에 말이에요-',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      10: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '이건 열쇠도 없고, 어쩌지? ..전원 몸통박치기로 콜 하는거야?',
        port: '이건 열쇠도 없고, 어쩌지? ..전원 몸통박치기로 콜 하는 거야?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      46: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '근데 말이다. 내는 이정도 무게에는 장갑이 찢어질거라는 생각이 든다.',
        port: '근데 말이다. 내는 이 정도 무게에는 장갑이 찢어질 거라는 생각이 든다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      55: Object.freeze({
        approvedId: 'ROP1-B304 + ROP1-B319',
        vfs: '어느정도 들어올려야 장갑을 아래 끼우던 말던 할텐데.',
        port: '어느 정도 들어올려야 장갑을 아래 끼우든 말든 할 텐데.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      36: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '난 다리를 다쳐서 마음속으로 응원만 할테니 이해들 하시게.',
        port: '난 다리를 다쳐서 마음속으로 응원만 할 테니 이해들 하시게.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      5: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B397',
        vfs: '{[SYSTEM : 미니맵 확인]&;;단축아이콘 a을 누르면 진행중인 층의 미니맵을 확인할 수 있다.;단, 한번이라도 들어가 본 방만 표시되며 가 보지 못한 곳은 표시되지 않는다.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        port: '{[SYSTEM : 미니맵 확인]&;;단축아이콘 a을 누르면 진행 중인 층의 미니맵을 확인할 수 있다.;단, 한 번이라도 들어가 본 방만 표시되며 가 보지 못한 곳은 표시되지 않는다.;-위 내용은 키워드로 다시 확인할 수 있습니다.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B397 (S09-05)'],
        ],
      }),

      90: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '심지 부분이.. 마치 말아놓은 종이같은데요?',
        port: '심지 부분이.. 마치 말아놓은 종이 같은데요?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      104: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '심지 부분이.. 마치 말아놓은 종이같은데?',
        port: '심지 부분이.. 마치 말아놓은 종이 같은데?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      64: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '}별다른 특징없는 낡은 책꽂이다.&',
        port: '}별다른 특징 없는 낡은 책꽂이다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      6: Object.freeze({
        approvedId: 'ROP1-B335',
        vfs: '이빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.',
        port: '이 빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B335 (S11-R30-03)'],
      }),

      85: Object.freeze({
        approvedId: 'ROP1-B349',
        vfs: '}아직은 아무런 일도 일어나지 않았지만.. 계속해서 느껴지는 목 뒤의 서늘한 느낌.; 이건 분명히 살기다.&',
        port: '}아직은 아무런 일도 일어나지 않았지만.. 계속해서 느껴지는 목 뒤의 서늘한 느낌.;이건 분명히 살기다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B349 (S09-01)'],
      }),

      4: Object.freeze({
        approvedId: 'ROP1-B353',
        vfs: '아 거 시끄럽네. 힘 남아돌면 뭐 쓸만한거 있는지나 좀 살피봐라!',
        port: '아 거 시끄럽네. 힘 남아돌면 뭐 쓸만한 거 있는지나 좀 살피봐라!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B353 (S09-V01)']],
      }),


      61: Object.freeze({
        approvedId: 'ROP1-B358',
        vfs: '맞는 말이야. 어렵게 해 놓은 게 오히려 신경쓰이는 전개지.',
        port: '맞는 말이야. 어렵게 해 놓은 게 오히려 신경 쓰이는 전개지.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)']],
      }),

      33: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '아, 쪼만한게 디게 무겁네, 놓쳐서 미안타.',
        port: '아, 쪼만한 게 디게 무겁네, 놓쳐서 미안타.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      73: Object.freeze({
        approvedId: 'ROP1-B365',
        vfs: '아..! 됐어요! 중간에 나왔다면서 무슨 중대장 타령이야? 재수없게 아는 척은...',
        port: '아..! 됐어요! 중간에 나왔다면서 무슨 중대장 타령이야? 재수 없게 아는 척은...',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B365 (S20-04)'],
      }),
      81: Object.freeze({
        approvedId: 'ROP1-B365',
        vfs: '승아씨, 더 쓸모있는 건 없어?',
        port: '승아씨, 더 쓸모 있는 건 없어?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B365 (S20-04)'],
      }),

      60: Object.freeze({
        approvedId: 'ROP1-B406',
        vfs: '하지만 막혀 있는 걸 보면, 안에 도움이 될 게 있을거란 확신이 들어.',
        port: '하지만 막혀 있는 걸 보면, 안에 도움이 될 게 있을 거란 확신이 들어.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B406 (S20-04)'],
      }),
    }),
        'mf/_FILE_M_16': Object.freeze({
      51: Object.freeze({
        approvedId: 'ROP1-B304',
        vfs: '무슨 일이예요?',
        port: '무슨 일이에요?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B304 (S20-05)'],
      }),

      21: Object.freeze({
        approvedId: 'ROP1-B304',
        vfs: '...그래요. 내가 그 정은영이예요.',
        port: '...그래요. 내가 그 정은영이에요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B304 (S20-05)'],
      }),

      16: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B407',
        vfs: '사실 전 은영씨를 처음 봤을때부터, 혹시 정가건설의 둘째딸 정은영씨가 아닌가 궁금했었습니다.&',
        port: '사실 전 은영씨를 처음 봤을 때부터, 혹시 정가건설의 둘째 딸 정은영씨가 아닌가 궁금했었습니다.&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B407 (S20-05)'],
        ],
      }),

      18: Object.freeze({
        approvedId: 'ROP1-B407',
        vfs: '}정가건설은 국내 굴지의 거대 건설기업이다. 그런데 은영씨가 그 둘째딸이라고?',
        port: '}정가건설은 국내 굴지의 거대 건설기업이다. 그런데 은영씨가 그 둘째 딸이라고?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B407 (S20-05)'],
      }),

      19: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}처음 보았을때 왠지 낯익다고 느꼈던 것은 매스컴에서 자주 보아서였나..',
        port: '}처음 보았을 때 왠지 낯익다고 느꼈던 것은 매스컴에서 자주 보아서였나..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      10: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '무슨 말이 하고 싶은거죠?',
        port: '무슨 말이 하고 싶은 거죠?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      13: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}하지만 무열씨는 무슨 이야기를 하고 있는거지?',
        port: '}하지만 무열씨는 무슨 이야기를 하고 있는 거지?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      45: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..말로는 무엇이든 꾸며낼 수 있죠. 사실 당신이 가장 질나쁜 인간일 수도 있는거니까요.',
        port: '..말로는 무엇이든 꾸며낼 수 있죠. 사실 당신이 가장 질나쁜 인간일 수도 있는 거니까요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      54: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..네, 이정도는 문제없습니다.',
        port: '..네, 이 정도는 문제없습니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      35: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}어딘가 열쇠가 있을텐데...&',
        port: '}어딘가 열쇠가 있을 텐데...&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      38: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '..안쪽에서는 잠금쇠를 풀 수 있는 듯 하군.',
        port: '..안쪽에서는 잠금쇠를 풀 수 있는 듯하군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      44: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '..이건 제가 여기 오게 된 사건에 대한 이야기인 듯 합니다. ..게다가 오해이기도 하구요.',
        port: '..이건 제가 여기 오게 된 사건에 대한 이야기인 듯합니다. ..게다가 오해이기도 하구요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      56: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}얇은 자처럼 보인다. 약해 보이지만 결을 어떻게 쓰냐에 따라서는 칼에 가깝게 사용할 수 있을 듯 하다.&',
        port: '}얇은 자처럼 보인다. 약해 보이지만 결을 어떻게 쓰냐에 따라서는 칼에 가깝게 사용할 수 있을 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      24: Object.freeze({
        approvedId: 'ROP1-B354',
        vfs: '주택이고 건물이고 가리지 않고 많이도 쓰러졌었으니, 저렇게 마네킹 쌓여있는 것만 봐도 뒷골이 땡길 법 하겠군요.',
        port: '주택이고 건물이고 가리지 않고 많이도 쓰러졌었으니, 저렇게 마네킹 쌓여있는 것만 봐도 뒷골이 땡길 법하겠군요.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B354 (S09-V02)']],
      }),

      12: Object.freeze({
        approvedId: 'ROP1-B408',
        vfs: '}..그러고보면 은영씨는 신경질적이고 귀족적이랄까..그런 분위기를 풍기는 사람이다.&',
        port: '}..그러고 보면 은영씨는 신경질적이고 귀족적이랄까..그런 분위기를 풍기는 사람이다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B408 (S20-V02)'],
      }),

    }),
        'mf/_FILE_M_20': Object.freeze({
      10: Object.freeze({
        approvedId: 'ROP1-B305',
        vfs: '}스피커를 떼어낸 뒤쪽에 낯선 물건이 불어 있다.&',
        port: '}스피커를 떼어낸 뒤쪽에 낯선 물건이 붙어 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B305 (S20-V01)'],
      }),

      0: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}블럭을 다 맞추어 모양이 만들어졌지만 아무런 일도 일어나지 않았다.&',
        port: '}블록을 다 맞추어 모양이 만들어졌지만 아무런 일도 일어나지 않았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      12: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B321',
        vfs: '}떼어내보니 한 쪽에 짧은 기둥이 달린 작은 블럭이었다.&',
        port: '}떼어내보니 한쪽에 짧은 기둥이 달린 작은 블록이었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      1: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '젠장!! 사람 놀리는거야!!',
        port: '젠장!! 사람 놀리는 거야!!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      42: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B363',
        vfs: '..이건 말도 안돼... 이제 우리 셋 뿐이라는 거야?..',
        port: '..이건 말도 안 돼... 이제 우리 셋뿐이라는 거야?..',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B363 (S20-02)'],
        ]
      }),
      29: Object.freeze({
        approvedId: 'ROP1-B351',
        vfs: '}더 안쪽에는 은영씨의 얼굴이 보인다.;내려온 천정과 바닥 사이에 끼인 그녀의 표정은 고통에 일그러져 있었다.&',
        port: '}더 안쪽에는 은영씨의 얼굴이 보인다.;내려온 천장과 바닥 사이에 끼인 그녀의 표정은 고통에 일그러져 있었다.&',
        evidence: ["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"],
      }),

      47: Object.freeze({
        approvedId: 'ROP1-B351',
        vfs: '}회전해 온 방은 천정이 내려와 바닥에 닿을 듯 가까워져 있었다.&',
        port: '}회전해 온 방은 천장이 내려와 바닥에 닿을 듯 가까워져 있었다.&',
        evidence: ["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"],
      }),

      38: Object.freeze({
        approvedId: 'ROP1-B363 + ROP1-B364',
        vfs: '..이건 말도 안돼... 이제 우리들 뿐이야?..',
        port: '..이건 말도 안 돼... 이제 우리들뿐이야?..',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B363 (S20-02)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
        ],
      }),
      62: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '..아마 생각하시는대로일 겁니다.',
        port: '..아마 생각하시는 대로일 겁니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),

      30: Object.freeze({
        approvedId: 'ROP1-B404',
        vfs: '..젠장..이젠 다리가 제대로 구부려 지지도 않는군.',
        port: '..젠장..이젠 다리가 제대로 구부려지지도 않는군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B404 (S20-02)'],
      }),
    }),
            'mf/_FILE_M_29': Object.freeze({
      2: Object.freeze({
        approvedId: 'ROP1-B304',
        vfs: '..기계장치가 많은 방이예요.',
        port: '..기계장치가 많은 방이에요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B304 (S20-05)'],
      }),

      34: Object.freeze({
        approvedId: 'ROP1-B320 + ROP1-B351',
        vfs: '}천정에 둥근 구멍이 뚫려 있다. 환기구로 통하는 듯 하다.&',
        port: '}천장에 둥근 구멍이 뚫려 있다. 환기구로 통하는 듯하다.&',
        evidence: [["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B320 (S20-06)"],["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"]],
      }),

      24: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '거기가 핵심같은데 비어 있단 말이지. 끼울 만한 거 없나?',
        port: '거기가 핵심 같은데 비어 있단 말이지. 끼울 만한 거 없나?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      3: Object.freeze({
        approvedId: 'ROP1-B407',
        vfs: '아직까지 장난질 칠 여력이 남았나봐. 자넨 괜찮은가?',
        port: '아직까지 장난질 칠 여력이 남았나 봐. 자넨 괜찮은가?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B407 (S20-05)'],
      }),
    }),
    'mf/_FILE_M_30': Object.freeze({
      9: Object.freeze({
        approvedId: 'ROP1-B307',
        vfs: '}글자의 아랫쪽에 작게 [검은 물 밑으로]라고 쓰여 있다.&',
        port: '}글자의 아래쪽에 작게 [검은 물 밑으로]라고 쓰여 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B307 (S20-V03)'],
      }),
      2: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}건전지를 넣은 리모콘을 센서에 사용했다.&',
        port: '}건전지를 넣은 리모컨을 센서에 사용했다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),
      4: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..정말 이런걸로 열리는건가?',
        port: '..정말 이런걸로 열리는 건가?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      12: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '..2층을 이야기하는게 아닐까요?',
        port: '..2층을 이야기하는 게 아닐까요?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      8: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '}[지나온 어둠속으로 돌아가라]고 쓰여 있다.&',
        port: '}[지나온 어둠 속으로 돌아가라]고 쓰여 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      15: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '지나온 어둠속으로 돌아가라, 검은 물 밑으로...',
        port: '지나온 어둠 속으로 돌아가라, 검은 물 밑으로...',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B398',
        vfs: '지나온 어둠속?..',
        port: '지나온 어둠 속?..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B398 (S09-06)'],
      }),
    }),
        'mf/_FILE_M_114': Object.freeze({
      29: Object.freeze({
        approvedId: 'ROP1-B304',
        vfs: '무슨 일이예요!!',
        port: '무슨 일이에요!!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B304 (S20-05)'],
      }),

      26: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '...무,뭐가 어떻게 되는거야!',
        port: '...무,뭐가 어떻게 되는 거야!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      52: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}흐릿한 눈 앞에 하나 둘씩 쓰러지는 사람들의 그림자가 보였다.&',
        port: '}흐릿한 눈앞에 하나 둘씩 쓰러지는 사람들의 그림자가 보였다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      34: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}어디서부터 잘못된걸까...&',
        port: '}어디서부터 잘못된 걸까...&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      37: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '..이제 이것 좀 풀어주면 안됩니까?',
        port: '..이제 이것 좀 풀어주면 안 됩니까?',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      39: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '그건 안돼요.',
        port: '그건 안 돼요.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      45: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '안돼! 저 사람 잡아요!!',
        port: '안 돼! 저 사람 잡아요!!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      40: Object.freeze({
        approvedId: 'ROP1-B367',
        vfs: '}선호씨는 눈에 살기를 띄우고 모두를 노려보았다.&',
        port: '}선호씨는 눈에 살기를 띠고 모두를 노려보았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B367 (S20-06)'],
      }),
    }),
            'mf/_FILE_M_10': Object.freeze({
      13: Object.freeze({
        approvedId: 'ROP1-B300',
        vfs: '왠만하면 일행과 떨어지지 않는 게 좋지 않겠습니까.',
        port: '웬만하면 일행과 떨어지지 않는 게 좋지 않겠습니까.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B300 (S20-01)'],
      }),

      49: Object.freeze({
        approvedId: 'ROP1-B317',
        vfs: '}흰 커버의 배개가 놓여 있다.&',
        port: '}흰 커버의 베개가 놓여 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B317 (S20-03)'],
      }),

      50: Object.freeze({
        approvedId: 'ROP1-B317',
        vfs: '..배개 밑에 이런 것이..',
        port: '..베개 밑에 이런 것이..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B317 (S20-03)'],
      }),

      51: Object.freeze({
        approvedId: 'ROP1-B317',
        vfs: '}배개 아래에 가늘고 짧은 쇠막대가 숨겨져 있었다.&',
        port: '}베개 아래에 가늘고 짧은 쇠막대가 숨겨져 있었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B317 (S20-03)'],
      }),

      45: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}방과 방 사이는 서너 명의 사람들이 부르는 소리를 듣지 못할 정도의 철저한 방음이 되는 듯 하다.&',
        port: '}방과 방 사이는 서너 명의 사람들이 부르는 소리를 듣지 못할 정도의 철저한 방음이 되는 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      42: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}아무 것도 없다.&',
        port: '}아무것도 없다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),
      35: Object.freeze({
        approvedId: 'ROP1-B351 + ROP1-B358',
        vfs: '}천정에 먼지쌓인 작은 조명이 매달려 있다. 깨어진 유리가 으스스한 느낌을 주었다.&',
        port: '}천장에 먼지 쌓인 작은 조명이 매달려 있다. 깨어진 유리가 으스스한 느낌을 주었다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B351 (S09-03)'], ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)']],
      }),


      12: Object.freeze({
        approvedId: 'ROP1-B353',
        vfs: '이친구야, 그런거에 감탄하고 있을 때가 아니지.',
        port: '이친구야, 그런 거에 감탄하고 있을 때가 아니지.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B353 (S09-V01)']],
      }),
      18: Object.freeze({
        approvedId: 'ROP1-B375',
        vfs: '}밑도끝도 없이 이거라니 무엇을..?&',
        port: '}밑도 끝도 없이 이거라니 무엇을..?&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B375 (S10-V04)'],
      }),

      2: Object.freeze({
        approvedId: 'ROP1-B398 + ROP1-B401',
        vfs: '그러고보니..방금전까진 있었는데.',
        port: '그러고 보니..방금 전까진 있었는데.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B398 (S09-06)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B401 (S09-V03)'],
        ],
      }),

      0: Object.freeze({
        approvedId: 'ROP1-B400',
        vfs: '엇, 그런데 선호씨가 어디갔죠?&',
        port: '엇, 그런데 선호씨가 어디 갔죠?&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B400 (S09-08)'],
      }),

    }),
        'mf/_FILE_M_31': Object.freeze({
      106: Object.freeze({
        approvedId: 'ROP1-B300',
        vfs: '{왠만하면 돌아가시죠?..&',
        port: '{웬만하면 돌아가시죠?..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B300 (S20-01)'],
      }),

      35: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '..이제 다시 리모콘을 사용해 보면..!',
        port: '..이제 다시 리모컨을 사용해 보면..!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      73: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}센서에 리모콘을 사용해 보았다.&',
        port: '}센서에 리모컨을 사용해 보았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      90: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}이번 방의 문도 리모콘으로 작동시키는 방식일까?&',
        port: '}이번 방의 문도 리모컨으로 작동시키는 방식일까?&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      91: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}..리모콘을 사용해 보았지만 아무 일도 일어나지 않았다.&',
        port: '}..리모컨을 사용해 보았지만 아무 일도 일어나지 않았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      95: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}책상의 저쪽 면이 썩은 것에 비해 이 쪽은 상태가 좋다.&',
        port: '}책상의 저쪽 면이 썩은 것에 비해 이쪽은 상태가 좋다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      16: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}군데 군데 부서지기 직전이라 매우 불안해 보인다.&',
        port: '}군데군데 부서지기 직전이라 매우 불안해 보인다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      56: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}곧이어 가슴에서 뿜어져 나오는 새빨간 선혈이 눈 앞을 뒤덮었다.&',
        port: '}곧이어 가슴에서 뿜어져 나오는 새빨간 선혈이 눈앞을 뒤덮었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      65: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '안돼...! 이럴 수는 없어!!!!',
        port: '안 돼...! 이럴 수는 없어!!!!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      57: Object.freeze({
        approvedId: 'ROP1-B362',
        vfs: '}..그대로 한 마디 남기지도 못하고 숨이 끊어지고 말았다.&',
        port: '}..그대로 한마디 남기지도 못하고 숨이 끊어지고 말았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B362 (S20-01)'],
      }),
      112: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '이런곳일수록 더 들어가고 싶은 법이지.',
        port: '이런 곳일수록 더 들어가고 싶은 법이지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      55: Object.freeze({
        approvedId: 'ROP1-B378',
        vfs: '}놀라 달려오는 사람들의 얼굴이 수십개 수백개 수만개로 겹쳐보인다.&',
        port: '}놀라 달려오는 사람들의 얼굴이 수십 개 수백 개 수만 개로 겹쳐 보인다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B378 (S17-04)'],
      }),

      13: Object.freeze({
        approvedId: 'ROP1-B397',
        vfs: '바람 한번만 잘못 불어도 바로 박살나겠는데 이건.',
        port: '바람 한 번만 잘못 불어도 바로 박살나겠는데 이건.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B397 (S09-05)'],
      }),

      87: Object.freeze({
        approvedId: 'ROP1-B403',
        vfs: '}하지만 위에서 스파크가 튀고 있다는 건 감전당할 지도 모른다 걸 의미한다.&',
        port: '}하지만 위에서 스파크가 튀고 있다는 건 감전당할지도 모른다는 걸 의미한다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B403 (S20-01)'],
      }),

      99: Object.freeze({
        approvedId: 'ROP1-B407',
        vfs: '..음, 아무래도 틀렸나봐.',
        port: '..음, 아무래도 틀렸나 봐.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B407 (S20-05)'],
      }),
    }),
        'mf/_FILE_M_32': Object.freeze({
      68: Object.freeze({
        approvedId: 'ROP1-B300',
        vfs: '하지만 스위치가 너무 빡빡해서 왠만한 사람이 힘을 줘서는..',
        port: '하지만 스위치가 너무 빡빡해서 웬만한 사람이 힘을 줘서는..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B300 (S20-01)'],
      }),

      36: Object.freeze({
        approvedId: 'ROP1-B304',
        vfs: '무슨 일이예요!',
        port: '무슨 일이에요!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B304 (S20-05)'],
      }),

      88: Object.freeze({
        approvedId: 'ROP1-B304',
        vfs: '..이 박스, 열던가 부수던가 해야겠어.',
        port: '..이 박스, 열든가 부수든가 해야겠어.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B304 (S20-05)'],
      }),

      23: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '뭐야, 무슨 일이 벌어지는거야!',
        port: '뭐야, 무슨 일이 벌어지는 거야!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      24: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '이 자리는 이상없어요!',
        port: '이 자리는 이상 없어요!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      38: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '..여기도 이상없어요!',
        port: '..여기도 이상 없어요!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      51: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '여기도 이상없어요!',
        port: '여기도 이상 없어요!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      43: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '안돼!!!!',
        port: '안 돼!!!!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      85: Object.freeze({
        approvedId: 'ROP1-B357',
        vfs: '}부서진 박스에는 이제 별 다른 게 없다.&',
        port: '}부서진 박스에는 이제 별다른 게 없다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B357 (S09-V05)']],
      }),

      44: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '}무열씨는 황급히 스위치를 다시 올리려 했지만 쉽지 않은듯 허둥거렸다.&',
        port: '}무열씨는 황급히 스위치를 다시 올리려 했지만 쉽지 않은 듯 허둥거렸다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),

      14: Object.freeze({
        approvedId: 'ROP1-B404',
        vfs: '}배전반의 칩 중 일부 파손된 게 있어 위험할 지 모른다.&',
        port: '}배전반의 칩 중 일부 파손된 게 있어 위험할지 모른다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B404 (S20-02)'],
      }),
    }),
        'mf/_FILE_M_33': Object.freeze({
      97: Object.freeze({
        approvedId: 'ROP1-B301',
        vfs: '}무열씨와 함께 이곳을 헤쳐 오며 여러가지 힌트를 듣고 보았다.&',
        port: '}무열씨와 함께 이곳을 헤쳐 오며 여러 가지 힌트를 듣고 보았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B301 (S20-02)'],
      }),

      28: Object.freeze({
        approvedId: 'ROP1-B304',
        vfs: '무슨 일이예요!?',
        port: '무슨 일이에요!?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B304 (S20-05)'],
      }),

      52: Object.freeze({
        approvedId: 'ROP1-B308',
        vfs: '}변조된 목소리에 열띈 흥분이 묻어났다.&',
        port: '}변조된 목소리에 열띤 흥분이 묻어났다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B308 (S20-V04)'],
      }),

      46: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그래서 내가 준비한거야. 너희에게 어울리는 최후를.',
        port: '그래서 내가 준비한 거야. 너희에게 어울리는 최후를.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      32: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '갑자기 저 쪽에서 시커먼 게 빛나더군.',
        port: '갑자기 저쪽에서 시커먼 게 빛나더군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      16: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '나름 재주가 있는 것 같은데, 함께 일 해볼 생각 없나.',
        port: '나름 재주가 있는 것 같은데, 함께 일해 볼 생각 없나.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      60: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '하지만 범인의 이름을 입에 올리는 순간 지켜보던 네놈이 우리를 한번에 처리하려고 시도할 지 모른다고 생각했다.&',
        port: '하지만 범인의 이름을 입에 올리는 순간 지켜보던 네놈이 우리를 한번에 처리하려고 시도할지 모른다고 생각했다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      89: Object.freeze({
        approvedId: 'ROP1-B354',
        vfs: '나를 실망시키는군. 재미있는 전개가 될 뻔 했는데 아쉬워.',
        port: '나를 실망시키는군. 재미있는 전개가 될 뻔했는데 아쉬워.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B354 (S09-V02)']],
      }),


      72: Object.freeze({
        approvedId: 'ROP1-B354',
        vfs: '남의 죽음을 방관해놓고 인간애가 넘치는 척 하는 네 위선..',
        port: '남의 죽음을 방관해놓고 인간애가 넘치는 척하는 네 위선..',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B354 (S09-V02)']],
      }),


      68: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '}안돼, 이대로는 무열씨가 죽을지도 모른다..!&',
        port: '}안 돼, 이대로는 무열씨가 죽을지도 모른다..!&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      19: Object.freeze({
        approvedId: 'ROP1-B356',
        vfs: '}멋적게 웃으며, 한쪽 어깨로 무열씨를 부축했다.&',
        port: '}멋쩍게 웃으며, 한쪽 어깨로 무열씨를 부축했다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B356 (S09-V04)']],
      }),

      92: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '}그림자가 한 발짝 다가오며 어둠속에서 모습을 드러냈다.&',
        port: '}그림자가 한 발짝 다가오며 어둠 속에서 모습을 드러냈다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      85: Object.freeze({
        approvedId: 'ROP1-B375',
        vfs: '}분하지만 아무것도 모른다고 밖에 말할 수 없었다.&',
        port: '}분하지만 아무것도 모른다고밖에 말할 수 없었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B375 (S10-V04)'],
      }),

      74: Object.freeze({
        approvedId: 'ROP1-B406',
        vfs: '..아니야! 넌 잘못 알고 있어. 나는..우리는 방관따위 한 적이 없어!',
        port: '..아니야! 넌 잘못 알고 있어. 나는..우리는 방관 따위 한 적이 없어!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B406 (S20-04)'],
      }),

      76: Object.freeze({
        approvedId: 'ROP1-B406',
        vfs: '..변명따윌 듣겠다고 여태 살려둔 게 아니야.',
        port: '..변명 따윌 듣겠다고 여태 살려둔 게 아니야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B406 (S20-04)'],
      }),
    }),
            'mf/_FILE_M_51': Object.freeze({
      167: Object.freeze({
        approvedId: 'ROP1-B300',
        vfs: '갑자기 왠 보드지?!',
        port: '갑자기 웬 보드지?!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B300 (S20-01)'],
      }),

      121: Object.freeze({
        approvedId: 'ROP1-B301',
        vfs: '}알수 없는 말을 중얼거리며 승아(의 탈을 쓴 모그님)는 사라져갔다.&',
        port: '}알 수 없는 말을 중얼거리며 승아(의 탈을 쓴 모그님)는 사라져갔다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B301 (S20-02)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B322',
        vfs: '}이건..2층에서 모두를 떡실신시켰던 그 재수없는 커서 플래쉬 이펙트잖아!?',
        port: '}이건..2층에서 모두를 떡실신시켰던 그 재수 없는 커서 플래시 이펙트잖아!?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      129: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}[스튜어x스 컨셉 캔슬, 끄아아아앙아아아]&',
        port: '}[스튜어x스 콘셉트 캔슬, 끄아아아앙아아아]&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      9: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B322 + ROP1-B366',
        vfs: '}...쌍심지같은것까지 효과로 보여주지마...&',
        port: '}...쌍심지 같은 것까지 효과로 보여주지 마...&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
        ]
      }),

      55: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B364',
        vfs: '원하는게 이런건가!!?',
        port: '원하는 게 이런 건가!!?',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
        ]
      }),

      61: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '설마 지금 내게 명령을 내린거야?',
        port: '설마 지금 내게 명령을 내린 거야?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      68: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그런 짓을 하다간.. 5번키가 닳아 없어지고 말거예요!!',
        port: '그런 짓을 하다간.. 5번키가 닳아 없어지고 말 거예요!!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      102: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '나도! 의사라고 빈약할거라는 고정관념을 버려!',
        port: '나도! 의사라고 빈약할 거라는 고정관념을 버려!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      138: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}[첫번째 방으로부터 1-2-2-4-4-4-2-3-2]&',
        port: '}[첫 번째 방으로부터 1-2-2-4-4-4-2-3-2]&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      7: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}어쩔 수 없다. 주인공다운 환상의 조사실력을 보여주는 수 밖에..&',
        port: '}어쩔 수 없다. 주인공다운 환상의 조사실력을 보여주는 수밖에..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      71: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}다행히도 납득한 듯 하다.&',
        port: '}다행히도 납득한 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      135: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '저쪽 음료는 하루가 지난 듯 하군.',
        port: '저쪽 음료는 하루가 지난 듯하군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      84: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '혹시 여기 나가는 힌트같은 게 있을지도 몰라.',
        port: '혹시 여기 나가는 힌트 같은 게 있을지도 몰라.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      6: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '}게다가 모두 아무런 이의없이 조사를 시작하고 있어?!&',
        port: '}게다가 모두 아무런 이의 없이 조사를 시작하고 있어?!&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      107: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '너희 이미지는 모두 기획자가 시킨 대로 그린거라고!',
        port: '너희 이미지는 모두 기획자가 시킨 대로 그린 거라고!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      111: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '아니, 뭐가 어떻게 된거야?!',
        port: '아니, 뭐가 어떻게 된 거야?!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      118: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '사실 너도 이미지가 있었는데, 기획자가 주인공 얼굴은 빼자고 해서 빠진거야..',
        port: '사실 너도 이미지가 있었는데, 기획자가 주인공 얼굴은 빼자고 해서 빠진 거야..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      123: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '만세! 난 이제 내 모습 그대로를 사랑할거야!!',
        port: '만세! 난 이제 내 모습 그대로를 사랑할 거야!!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      184: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그거 비싼거야! 어디 함부로 터치를 하려고 들어?!',
        port: '그거 비싼 거야! 어디 함부로 터치를 하려고 들어?!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      206: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..대체 뭐가 지나간거야.........',
        port: '..대체 뭐가 지나간 거야.........',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      56: Object.freeze({
        approvedId: 'ROP1-B351',
        vfs: '}갑자기 격양된 은영씨의 얼굴이 나타났다.&',
        port: '}갑자기 격앙된 은영씨의 얼굴이 나타났다.&',
        evidence: ["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"],
      }),


      13: Object.freeze({
        approvedId: 'ROP1-B353',
        vfs: '헉 그럴리가요 우리는 매우 즐겁게 작업하고 있답니다 하하호호',
        port: '헉 그럴 리가요 우리는 매우 즐겁게 작업하고 있답니다 하하호호',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B353 (S09-V01)']],
      }),


      186: Object.freeze({
        approvedId: 'ROP1-B354',
        vfs: '으악!!! 심장마비 걸릴 뻔 했잖아!!!',
        port: '으악!!! 심장마비 걸릴 뻔했잖아!!!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B354 (S09-V02)']],
      }),


      178: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '안돼! 기다려어어어!',
        port: '안 돼! 기다려어어어!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      78: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '크으으흐흐으..복수할테다!!!',
        port: '크으으흐흐으..복수할 테다!!!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      195: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '}지애씨(의 모습을 한 썬님)의 주변에서 심상치않은 오오라가 피어올랐다.&',
        port: '}지애씨(의 모습을 한 썬님)의 주변에서 심상치 않은 오오라가 피어올랐다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      159: Object.freeze({
        approvedId: 'ROP1-B368',
        vfs: '어? 잠깐..그렇다면 우리가 헤멘 맵 전부?',
        port: '어? 잠깐..그렇다면 우리가 헤맨 맵 전부?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B368 (S20-V01)'],
      }),

      204: Object.freeze({
        approvedId: 'ROP1-B397',
        vfs: '후후.. 그럼 회식때 봅시다.',
        port: '후후.. 그럼 회식 때 봅시다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B397 (S09-05)'],
      }),

      181: Object.freeze({
        approvedId: 'ROP1-B403',
        vfs: '}방 한쪽에 바이올린에 세워져 있다.&',
        port: '}방 한쪽에 바이올린이 세워져 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B403 (S20-01)'],
      }),

      15: Object.freeze({
        approvedId: 'ROP1-B408',
        vfs: '역시 빡센가봐.',
        port: '역시 빡센가 봐.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B408 (S20-V02)'],
      }),
    }),
        'mf/_FILE_M_07': Object.freeze({
      20: Object.freeze({
        approvedId: 'ROP1-B302',
        vfs: '}홀은 윗층보다 공간이 넓어 보인다.&',
        port: '}홀은 위층보다 공간이 넓어 보인다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B302 (S20-03)'],
      }),

      22: Object.freeze({
        approvedId: 'ROP1-B302',
        vfs: '}윗층의 좁고 막힌 방들은 폐소공포증인 나와 승아에겐 너무 힘든 시련이었기에...',
        port: '}위층의 좁고 막힌 방들은 폐소공포증인 나와 승아에겐 너무 힘든 시련이었기에...',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B302 (S20-03)'],
      }),

      0: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '얼마나 자는거야? 누가 보면 죽은 줄 알겠어.',
        port: '얼마나 자는 거야? 누가 보면 죽은 줄 알겠어.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      28: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '괜찮은거예요?',
        port: '괜찮은 거예요?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      46: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '자, 그럼 들어올릴테니 그대로 잡고 옆으로 옮기는거예요!',
        port: '자, 그럼 들어올릴 테니 그대로 잡고 옆으로 옮기는 거예요!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      48: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}두꺼운 유리판이 조금씩 위로 올라갔다. 어느정도 올라가자 사람들이 힘을 모아 유리판을 옆으로 밀어냈다.&',
        port: '}두꺼운 유리판이 조금씩 위로 올라갔다. 어느 정도 올라가자 사람들이 힘을 모아 유리판을 옆으로 밀어냈다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      2: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '밤새 나아진 것도 나빠진 것도 없는 듯 하군.',
        port: '밤새 나아진 것도 나빠진 것도 없는 듯하군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}침대방에 쇠기둥을 꽂은 게 이 서랍을 작동시킨 듯 하다.&',
        port: '}침대방에 쇠기둥을 꽂은 게 이 서랍을 작동시킨 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      16: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}다섯개의 부서진 문이 늘어선 옆으로 철문이 있다.&',
        port: '}다섯 개의 부서진 문이 늘어선 옆으로 철문이 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      27: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '..때를 놓치면 안되지.&',
        port: '..때를 놓치면 안 되지.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      43: Object.freeze({
        approvedId: 'ROP1-B407',
        vfs: '아무래도 방탄유리인가봐. 이렇게 찍어선 끝이 없겠는데?',
        port: '아무래도 방탄유리인가 봐. 이렇게 찍어선 끝이 없겠는데?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B407 (S20-05)'],
      }),

    }),
            'mf/_FILE_M_09': Object.freeze({
      57: Object.freeze({
        approvedId: 'ROP1-B302',
        vfs: '어딘가에 감시카메라가 있다던지, 비밀통로가 있다던지 해서..',
        port: '어딘가에 감시카메라가 있다든지, 비밀통로가 있다든지 해서..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B302 (S20-03)'],
      }),

      50: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B322',
        vfs: '..맞아. 오고 가면서 열쇠같은 걸 꽂아 놓는거지.',
        port: '..맞아. 오고 가면서 열쇠 같은 걸 꽂아 놓는 거지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      0: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}홀에서 얻은 쇠기둥 중에 두번째로 길고 가는 것을 꺼냈다.&',
        port: '}홀에서 얻은 쇠기둥 중에 두 번째로 길고 가는 것을 꺼냈다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      55: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}범인이 우리 안에..? 아직은 심증 뿐, 정확히 단정지어 말할 순 없다.&',
        port: '}범인이 우리 안에..? 아직은 심증뿐, 정확히 단정지어 말할 순 없다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      12: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}아무 것도 없다.&',
        port: '}아무것도 없다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      40: Object.freeze({
        approvedId: 'ROP1-B357',
        vfs: '}낡은 소파의 시트를 들어보고, 밑도 살펴보았으나 별 다른 건 찾을 수 없었다.&',
        port: '}낡은 소파의 시트를 들어보고, 밑도 살펴보았으나 별다른 건 찾을 수 없었다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B357 (S09-V05)']],
      }),


      41: Object.freeze({
        approvedId: 'ROP1-B358',
        vfs: '}먼지쌓인 낡은 소파다.&',
        port: '}먼지 쌓인 낡은 소파다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)']],
      }),

      51: Object.freeze({
        approvedId: 'ROP1-B362',
        vfs: '우리는 여러 방을 돌아다녔어. 그 사이에 이런 짓을 할 수 있을 기회는 많지.',
        port: '우리는 여러 방을 돌아다녔어. 그사이에 이런 짓을 할 수 있을 기회는 많지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B362 (S20-01)'],
      }),

      53: Object.freeze({
        approvedId: 'ROP1-B397',
        vfs: '자네나 여자친구나 사람 잘 믿는 캐릭터인건 나도 대강 알겠어.',
        port: '자네나 여자친구나 사람 잘 믿는 캐릭터인 건 나도 대강 알겠어.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B397 (S09-05)'],
      }),

      52: Object.freeze({
        approvedId: 'ROP1-B398',
        vfs: '}무열씨는 나의 부축을 받으며 침대쪽에 걸터앉았다.&',
        port: '}무열씨는 나의 부축을 받으며 침대 쪽에 걸터앉았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B398 (S09-06)'],
      }),
    }),
            'mf/_FILE_M_24': Object.freeze({
      48: Object.freeze({
        approvedId: 'ROP1-B302',
        vfs: '}손전등을 끄고 윗층으로 올라갔다.&',
        port: '}손전등을 끄고 위층으로 올라갔다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B302 (S20-03)'],
      }),

      7: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}내려가는 계단을 타고 아래층으로 내려왔다. 불을 켤 수 있을때까지 손전등이 버텨주어야 할텐데..&',
        port: '}내려가는 계단을 타고 아래층으로 내려왔다. 불을 켤 수 있을 때까지 손전등이 버텨주어야 할 텐데..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      88: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}이럴때일수록 더욱 서로를 믿어야 한다.&',
        port: '}이럴 때일수록 더욱 서로를 믿어야 한다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B321',
        vfs: '본인이나 걱정하시죠.. 난 어떻게든 이 곳에서 나가고 말테니.',
        port: '본인이나 걱정하시죠.. 난 어떻게든 이곳에서 나가고 말 테니.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      37: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}반대쪽에서 몇 번 문을 당기는 듯 하더니, 선호씨의 목소리가 들려왔다.&',
        port: '}반대쪽에서 몇 번 문을 당기는 듯하더니, 선호씨의 목소리가 들려왔다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      40: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}..역시 묘하게 들뜬 듯 한 목소리. 무엇이 즐거운 거지?&',
        port: '}..역시 묘하게 들뜬 듯한 목소리. 무엇이 즐거운 거지?&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      28: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '좋아.. 어떻게든 이 곳에서 나가주겠어.',
        port: '좋아.. 어떻게든 이곳에서 나가주겠어.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      2: Object.freeze({
        approvedId: 'ROP1-B321 + ROP1-B398',
        vfs: '}방금전까지 아무 것도 없던 벽에 글이 적혀 있다.&',
        port: '}방금 전까지 아무것도 없던 벽에 글이 적혀 있다.&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B398 (S09-06)'],
        ],
      }),

      77: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}하긴, 우리는 모두의 시체를 확인했다. 그 중에 죽음을 가장할 만한 상황은 없었다고 생각한다.&',
        port: '}하긴, 우리는 모두의 시체를 확인했다. 그중에 죽음을 가장할 만한 상황은 없었다고 생각한다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      9: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '다들 조심하는 게 좋아. 어둠 속에서는 자신이 무서워 하는 걸 보게 되어있지.',
        port: '다들 조심하는 게 좋아. 어둠 속에서는 자신이 무서워하는 걸 보게 되어있지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      26: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '범인은 셋중에',
        port: '범인은 셋 중에',
        evidence: [
          ['src/packs/rop1/application/vm.js', 'Approved ROP1-B319 (S20-05)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
        ],
      }),

      73: Object.freeze({
        approvedId: 'ROP1-B354',
        vfs: '}어쩌면 죽은 척 하고 어딘가에 숨어서 우리를 지켜보고 있는 건 아닐까?&',
        port: '}어쩌면 죽은 척하고 어딘가에 숨어서 우리를 지켜보고 있는 건 아닐까?&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B354 (S09-V02)']],
      }),
      72: Object.freeze({
        approvedId: 'ROP1-B375',
        vfs: '}..이미 죽은 자 들 안에 범인이 있을지 모른다는 생각을 했다.&',
        port: '}..이미 죽은 자들 안에 범인이 있을지 모른다는 생각을 했다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B375 (S10-V04)'],
      }),

      18: Object.freeze({
        approvedId: 'ROP1-B407',
        vfs: '}금연껌을 몽땅 입 안에 털어넣고 우적우적 씹었다.&',
        port: '}금연껌을 몽땅 입 안에 털어 넣고 우적우적 씹었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B407 (S20-05)'],
      }),

    }),
                'mf/_FILE_M_50': Object.freeze({
      83: Object.freeze({
        approvedId: 'ROP1-B302',
        vfs: '{정리하지. 내가 내는 문제의 정답을 맞추면 내보내 주지.&',
        port: '{정리하지. 내가 내는 문제의 정답을 맞히면 내보내 주지.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B302 (S20-03)'],
      }),

      94: Object.freeze({
        approvedId: 'ROP1-B304',
        vfs: '..태현아, 총이라던가 칼이라던가 가진 거 없어..?',
        port: '..태현아, 총이라든가 칼이라든가 가진 거 없어..?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B304 (S20-05)'],
      }),

      129: Object.freeze({
        approvedId: 'ROP1-B315',
        vfs: '자, 정답을 맞췄으니 이제 우릴 내보내줘!',
        port: '자, 정답을 맞혔으니 이제 우릴 내보내줘!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B315 (S20-01)'],
      }),

      35: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B319',
        vfs: '{외모부터 시작해서 어느정도 오마쥬 해 보려 했지만..&',
        port: '{외모부터 시작해서 어느 정도 오마주 해 보려 했지만..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B319',
        vfs: '{하하하, 제작자인 저에게 그정도는 계란후라이 안 터뜨리고 뒤집는 만큼이나 쉬운 일이죠.&',
        port: '{하하하, 제작자인 저에게 그 정도는 달걀프라이 안 터뜨리고 뒤집는 만큼이나 쉬운 일이죠.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      44: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '{이럴수가.. 난 뻥뻥 터질 줄 알고 준비한건데..&',
        port: '{이럴 수가.. 난 뻥뻥 터질 줄 알고 준비한 건데..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      58: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '난 또 무슨 삼돌이나 띨박이 이런 이름이 나올줄 알았는데..',
        port: '난 또 무슨 삼돌이나 띨박이 이런 이름이 나올 줄 알았는데..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      128: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '나라도 스스로 못생겼다고 인정하기는 힘들거야.',
        port: '나라도 스스로 못생겼다고 인정하기는 힘들 거야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      43: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '무서울정도로 재미없다..!',
        port: '무서울 정도로 재미없다..!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      45: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}이정도로 붐업을 기대했다니, 정말 친구 하나 없을 것 같은 자식이다.&',
        port: '}이 정도로 붐업을 기대했다니, 정말 친구 하나 없을 것 같은 자식이다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      101: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}..아무래도 농담이 아닌 듯 하다.&',
        port: '}..아무래도 농담이 아닌 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      140: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}왠지 오덕한 끝마디를 남기는 제작자를 끝으로 눈 앞이 천천히 어두워졌다.&',
        port: '}왠지 오덕한 끝마디를 남기는 제작자를 끝으로 눈앞이 천천히 어두워졌다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      30: Object.freeze({
        approvedId: 'ROP1-B321 + ROP1-B375',
        vfs: '{이런 성격나쁜 중년에 대해 궁금해 하는 사람도 있다니 놀라울 따름이네요.&',
        port: '{이런 성격 나쁜 중년에 대해 궁금해하는 사람도 있다니 놀라울 따름이네요.&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B375 (S10-V04)'],
        ],
      }),

      122: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '}제작자는 무릎을 꿇으며 닭똥같은 눈물을 흘렸다.&',
        port: '}제작자는 무릎을 꿇으며 닭똥 같은 눈물을 흘렸다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      31: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '{하긴, 선택지가 두 개 뿐이니 이거 아니면 저걸 택할 수 밖엔 없었겠지요. 하하하.&',
        port: '{하긴, 선택지가 두 개뿐이니 이거 아니면 저걸 택할 수밖엔 없었겠지요. 하하하.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      106: Object.freeze({
        approvedId: 'ROP1-B333',
        vfs: '못생긴게 당연',
        port: '못생긴 게 당연',
        evidence: ['src/packs/rop1/application/vm.js', 'Approved ROP1-B333 (S10-01)'],
      }),

      151: Object.freeze({
        approvedId: 'ROP1-B353',
        vfs: '{[SYSTEM : 제작자]&;;제작자..정확히 기획자는 그리 잘난 얼굴은 아닙니다.;못생겨서 죄송합니다.;-위 내용은 키워드로 다시 확인할 수 있을리가 없습니다.',
        port: '{[SYSTEM : 제작자]&;;제작자..정확히 기획자는 그리 잘난 얼굴은 아닙니다.;못생겨서 죄송합니다.;-위 내용은 키워드로 다시 확인할 수 있을 리가 없습니다.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B353 (S09-V01)']],
      }),


      149: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '안돼, 이 문제 물러!',
        port: '안 돼, 이 문제 물러!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      95: Object.freeze({
        approvedId: 'ROP1-B358',
        vfs: '승아야, 정신차려!!',
        port: '승아야, 정신 차려!!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)']],
      }),

      96: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '나올 때 권총하고 실탄을 좀 챙겨서 나오는거였는데..',
        port: '나올 때 권총하고 실탄을 좀 챙겨서 나오는 거였는데..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      76: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '{거기 너! 자꾸 툴툴거리지마!!&',
        port: '{거기 너! 자꾸 툴툴거리지 마!!&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      152: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '이런 쓸데없는 걸 시스템 정보로 출력하지마!!?',
        port: '이런 쓸데없는 걸 시스템 정보로 출력하지 마!!?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      135: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '이 방에 들어온 이후로 지금껏 충분히 유치했는데 이제와서 뭔 소리야.&',
        port: '이 방에 들어온 이후로 지금껏 충분히 유치했는데 이제 와서 뭔 소리야.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),

      123: Object.freeze({
        approvedId: 'ROP1-B397',
        vfs: '너무한건 됐고 정답인지 오답인지나 이야기해 봐.',
        port: '너무한 건 됐고 정답인지 오답인지나 이야기해 봐.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B397 (S09-05)'],
      }),

      61: Object.freeze({
        approvedId: 'ROP1-B405',
        vfs: '{출시 한달 전 쯤 XXXX에서 나온 OO이라는 게임 주인공 이름이 태일이었던 겁니다-!!&',
        port: '{출시 한 달 전쯤 XXXX에서 나온 OO이라는 게임 주인공 이름이 태일이었던 겁니다-!!&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B405 (S20-03)'],
      }),
    }),
            'mf/_FILE_M_102': Object.freeze({
      77: Object.freeze({
        approvedId: 'ROP1-B302',
        vfs: '지금 우리가 서로를 믿지 못해서는 안되. 승아 너도 봤잖아. 사람들의 놀라고 힘들어하는 표정..',
        port: '지금 우리가 서로를 믿지 못해서는 안돼. 승아 너도 봤잖아. 사람들의 놀라고 힘들어하는 표정..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B302 (S20-03)'],
      }),

      31: Object.freeze({
        approvedId: 'ROP1-B317 + ROP1-B319',
        vfs: '시간감각이 없어서 그렇지 벌써 밤이긴 할거야. 계속 헤메려면 잠깐 쉬는 게 좋을지도?',
        port: '시간감각이 없어서 그렇지 벌써 밤이긴 할 거야. 계속 헤매려면 잠깐 쉬는 게 좋을지도?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      72: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그렇군요. 그럼 다음에 선호씨가 모두 깨울때까지 쉬도록 하시죠.',
        port: '그렇군요. 그럼 다음에 선호씨가 모두 깨울 때까지 쉬도록 하시죠.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      18: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..우리 중에 범인이 있을거라는 말?',
        port: '..우리 중에 범인이 있을 거라는 말?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      45: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}은영씨는 자기 할 말이 끝나자 바로 왼쪽 두번째 방으로 들어가 버렸다.&',
        port: '}은영씨는 자기 할 말이 끝나자 바로 왼쪽 두 번째 방으로 들어가 버렸다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      48: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}강민씨는 오른쪽 두번째, 승아는 가운데 방을 쓰고 무열씨는 내 방에 함께 자게 되었다.&',
        port: '}강민씨는 오른쪽 두 번째, 승아는 가운데 방을 쓰고 무열씨는 내 방에 함께 자게 되었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      74: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}강민씨와 교대하고 오른쪽 두번째 방으로 들어갔다.&',
        port: '}강민씨와 교대하고 오른쪽 두 번째 방으로 들어갔다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      76: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}강민씨는 오른쪽 두번째, 승아는 가운데 방을 쓰게 되었다.&',
        port: '}강민씨는 오른쪽 두 번째, 승아는 가운데 방을 쓰게 되었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      38: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..어째서. 여럿이 있는 게 안전할텐데요.',
        port: '..어째서. 여럿이 있는 게 안전할 텐데요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      5: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}침대방의 문이 반쯤 떨어져 방 안에서 부르는 소리가 들리는 듯 하다.&',
        port: '}침대방의 문이 반쯤 떨어져 방 안에서 부르는 소리가 들리는 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      52: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}마지막 가치를 믿고, 이 곳을 나갈 수 있도록 힘을 모아야 한다.&',
        port: '}마지막 가치를 믿고, 이곳을 나갈 수 있도록 힘을 모아야 한다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      95: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}승아의 마음이 느껴진다.;그래, 반드시 승아와 함께 살아서 이 곳을 빠져 나가자.&',
        port: '}승아의 마음이 느껴진다.;그래, 반드시 승아와 함께 살아서 이곳을 빠져 나가자.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      118: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}발버둥도 소용없이, 다시 거대한 그림자가 눈 앞을 덮쳤다.&',
        port: '}발버둥도 소용없이, 다시 거대한 그림자가 눈앞을 덮쳤다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      49: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..아니.;아닐거야.',
        port: '..아니.;아닐 거야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      75: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '쳇, 좋을대로들 하라고. 난 불만 없으니. 난 맨 왼쪽 방을 쓰지.',
        port: '쳇, 좋을 대로들 하라고. 난 불만 없으니. 난 맨 왼쪽 방을 쓰지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      58: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '..말소리때문에 시끄러워 잘 수가 없군요. 좀 조용히 해 줘요.',
        port: '..말소리 때문에 시끄러워 잘 수가 없군요. 좀 조용히 해 줘요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),

      60: Object.freeze({
        approvedId: 'ROP1-B407',
        vfs: '미안, 다른 사람들이 자는 걸 방해하나봐. 나중에 더 이야기하자.',
        port: '미안, 다른 사람들이 자는 걸 방해하나 봐. 나중에 더 이야기하자.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B407 (S20-05)'],
      }),
    }),
        'mf/_FILE_M_103': Object.freeze({
      12: Object.freeze({
        approvedId: 'ROP1-B301',
        vfs: '보이는 여러가지가 일단 의심을 갖게 하는군요.',
        port: '보이는 여러 가지가 일단 의심을 갖게 하는군요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B301 (S20-02)'],
      }),

      45: Object.freeze({
        approvedId: 'ROP1-B317 + ROP1-B319',
        vfs: '}우리는 절대 아이를 죽도록 방치하지 않았다고, 손톱이 빠지고 손가락이 뭉게질때까지 최선을 다했노라고 초대장을 보낸 이에게 말하려 했다.&',
        port: '}우리는 절대 아이를 죽도록 방치하지 않았다고, 손톱이 빠지고 손가락이 뭉개질 때까지 최선을 다했노라고 초대장을 보낸 이에게 말하려 했다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '글쎄요.. 전 어느정도는 찬성하는 입장입니다.',
        port: '글쎄요.. 전 어느 정도는 찬성하는 입장입니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      33: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '처음 이곳에 도착했을 때 받았던 불길한 느낌을 믿고 돌아갔다면 이런 상황에 빠지진 않았을텐데...',
        port: '처음 이곳에 도착했을 때 받았던 불길한 느낌을 믿고 돌아갔다면 이런 상황에 빠지진 않았을 텐데...',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      18: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '강민씨는, 어떤 일로 이 곳에 불려왔죠?',
        port: '강민씨는, 어떤 일로 이곳에 불려왔죠?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      35: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}우리는 그것을 밝히려 이 곳에 들어왔다.;...그리고 벌써 두 사람이 목숨을 잃었다.&',
        port: '}우리는 그것을 밝히려 이곳에 들어왔다.;...그리고 벌써 두 사람이 목숨을 잃었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      36: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}다시 기억을 되돌려 그 때의 일을 떠올렸다.&',
        port: '}다시 기억을 되돌려 그때의 일을 떠올렸다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      59: Object.freeze({
        approvedId: 'ROP1-B357',
        vfs: '별 일 없었지?',
        port: '별일 없었지?',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B357 (S09-V05)']],
      }),

      25: Object.freeze({
        approvedId: 'ROP1-B404',
        vfs: '}냉정한 외견 안에서 흐르는 사람의 온기, 이 사람도 나와 승아 못지 않은 무게를 지니고 있는 건 아닐까.&',
        port: '}냉정한 외견 안에서 흐르는 사람의 온기, 이 사람도 나와 승아 못지않은 무게를 지니고 있는 건 아닐까.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B404 (S20-02)'],
      }),

    }),
            'mf/_FILE_M_05': Object.freeze({
      55: Object.freeze({
        approvedId: 'ROP1-B317',
        vfs: '흠..요컨데 다희씨는 누군가를 혓바닥으로 죽음에 이르게 했다는 말이군.',
        port: '흠..요컨대 다희씨는 누군가를 혓바닥으로 죽음에 이르게 했다는 말이군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B317 (S20-03)'],
      }),

      9: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}캐비넷 뒤에서 꺼낸 열쇠를 구멍에 꽂아 돌렸다.&',
        port: '}캐비닛 뒤에서 꺼낸 열쇠를 구멍에 꽂아 돌렸다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      14: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B365',
        vfs: '}빈 캐비넷이다.;열린 틈새로 둘러보았지만 쓸모있는 걸 찾을 수 없었다.&',
        port: '}빈 캐비닛이다.;열린 틈새로 둘러보았지만 쓸모 있는 걸 찾을 수 없었다.&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B365 (S20-04)'],
        ]
      }),

      34: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}..캐비넷일까?&',
        port: '}..캐비닛일까?&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      75: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '그렇다면.. 표시된 위치는 캐비넷이 있는 쪽인데요.',
        port: '그렇다면.. 표시된 위치는 캐비닛이 있는 쪽인데요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      77: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B358',
        vfs: '아무리봐도 캐비넷이 끌린 자국이지. 분명히 여기에 뭔가 있다고!',
        port: '아무리 봐도 캐비닛이 끌린 자국이지. 분명히 여기에 뭔가 있다고!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'], ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)']],
      }),

      78: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '캐비넷 안에는 아무것도 없고, 바닥에는 끌린 자국이 있다라..',
        port: '캐비닛 안에는 아무것도 없고, 바닥에는 끌린 자국이 있다라..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      79: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '..그렇다면 이 캐비넷을 끌어내 살펴보기로 하죠.&',
        port: '..그렇다면 이 캐비닛을 끌어내 살펴보기로 하죠.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      82: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}모두 달려들어 캐비넷을 앞으로 움직였다.&',
        port: '}모두 달려들어 캐비닛을 앞으로 움직였다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      85: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}선반 위에 무언가 있을까 싶어 캐비넷을 타고 올라가 보았다.&',
        port: '}선반 위에 무언가 있을까 싶어 캐비닛을 타고 올라가 보았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      91: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}끌어낸 캐비넷과 벽 사이의 틈새를 들여다보았다.&',
        port: '}끌어낸 캐비닛과 벽 사이의 틈새를 들여다보았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      92: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}벽과 캐비넷의 좁은 틈새에 열쇠가 떨어져 있다.&',
        port: '}벽과 캐비닛의 좁은 틈새에 열쇠가 떨어져 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      95: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}모두가 달려들어 캐비넷을 더 끌어내보려 했지만 쉽지 않았다.&',
        port: '}모두가 달려들어 캐비닛을 더 끌어내보려 했지만 쉽지 않았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      97: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B322',
        vfs: '}캐비넷을 끌어내지 않고 열쇠만 건져올릴 방법은 없을까?;만약 긴 장대같은 게 있다면...&',
        port: '}캐비닛을 끌어내지 않고 열쇠만 건져올릴 방법은 없을까?;만약 긴 장대 같은 게 있다면...&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      102: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '..주환씨에게도 이런 게 있었지. 메세지인가..?',
        port: '..주환씨에게도 이런 게 있었지. 메시지인가..?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      105: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}말할 것도 없이, 두 사람에게 나온 메세지를 합치면 [죽음]이 된다...',
        port: '}말할 것도 없이, 두 사람에게 나온 메시지를 합치면 [죽음]이 된다...',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      46: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..그녀가 회사에서 첫번째 자살을 시도한 것은 지난 가을이었습니다.',
        port: '..그녀가 회사에서 첫 번째 자살을 시도한 것은 지난 가을이었습니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      109: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}긴 안테나다.;이 카세트 플레이어는 라디오 겸용인 듯 하다.&',
        port: '}긴 안테나다.;이 카세트 플레이어는 라디오 겸용인 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      28: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '}지애씨는 아무런 대꾸없이 자리를 떠났다.&',
        port: '}지애씨는 아무런 대꾸 없이 자리를 떠났다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),
      38: Object.freeze({
        approvedId: 'ROP1-B363',
        vfs: '아니..그냥 4도라면 힌트가 말이 안되잖아. 무슨 4도라는 거야.',
        port: '아니..그냥 4도라면 힌트가 말이 안 되잖아. 무슨 4도라는 거야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B363 (S20-02)'],
      }),
      21: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '}무열씨가 다시 한걸음 다가가며 말을 이었다.&',
        port: '}무열씨가 다시 한 걸음 다가가며 말을 이었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      19: Object.freeze({
        approvedId: 'ROP1-B365',
        vfs: '관심있는 거라도 있습니까.',
        port: '관심 있는 거라도 있습니까.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B365 (S20-04)'],
      }),

      100: Object.freeze({
        approvedId: 'ROP1-B398',
        vfs: '}다희씨의 시신 가슴쪽에서 작은 종이조각을 찾아냈다.&',
        port: '}다희씨의 시신 가슴 쪽에서 작은 종이조각을 찾아냈다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B398 (S09-06)'],
      }),

      65: Object.freeze({
        approvedId: 'ROP1-B404',
        vfs: '}..어쩌면 이 사람은 우리의 생사여부엔 별 관심이 없을 지도 모른다..는 생각이 들었다.&',
        port: '}..어쩌면 이 사람은 우리의 생사여부엔 별 관심이 없을지도 모른다..는 생각이 들었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B404 (S20-02)'],
      }),

      53: Object.freeze({
        approvedId: 'ROP1-B408',
        vfs: '직장으로 복귀한 지 1개월만에 김모양은 다시 자살을 시도했습니다.',
        port: '직장으로 복귀한 지 1개월 만에 김모양은 다시 자살을 시도했습니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B408 (S20-V02)'],
      }),
    }),
        'mf/_FILE_M_28': Object.freeze({
      24: Object.freeze({
        approvedId: 'ROP1-B317',
        vfs: '}안에 종이를 채운 배개다. 뒤져보았지만 별다른 건 없었다.&',
        port: '}안에 종이를 채운 베개다. 뒤져보았지만 별다른 건 없었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B317 (S20-03)'],
      }),

      23: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}낡은 관리대장이다. 안은 절반정도 찢겨진 채였다.&',
        port: '}낡은 관리대장이다. 안은 절반 정도 찢겨진 채였다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      12: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}안에 무언가 들어있는 듯 하지만 잠겨 있어 열어볼 수 없다.&',
        port: '}안에 무언가 들어있는 듯하지만 잠겨 있어 열어볼 수 없다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      2: Object.freeze({
        approvedId: 'ROP1-B353',
        vfs: '}안에는 온통 상한 음식들 뿐이다.&',
        port: '}안에는 온통 상한 음식들뿐이다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B353 (S09-V01)']],
      }),

      13: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '..아무리봐도 날 한번 열어줍쇼 하고 있는 것 같지?',
        port: '..아무리 봐도 날 한번 열어줍쇼 하고 있는 것 같지?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      17: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '}그러자 작은 물체가 서랍안에서 부딪혀 소리를 냈다.&',
        port: '}그러자 작은 물체가 서랍 안에서 부딪혀 소리를 냈다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
    }),
        'mf/_FILE_M_47': Object.freeze({
      13: Object.freeze({
        approvedId: 'ROP1-B317 + ROP1-B321',
        vfs: '}무열씨가 저 쪽 구석에 쳐박혀 기절했다.&',
        port: '}무열씨가 저쪽 구석에 처박혀 기절했다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      4: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '..이 곳을 만든 사람이 변태가 아닌가 싶어요.',
        port: '..이곳을 만든 사람이 변태가 아닌가 싶어요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      18: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '{목소리가 그것밖에 안됩니까?&',
        port: '{목소리가 그것밖에 안 됩니까?&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      23: Object.freeze({
        approvedId: 'ROP1-B355 + ROP1-B364',
        vfs: '{이런식으로 하시면 못들어 오시지 말입니다?&',
        port: '{이런 식으로 하시면 못 들어오시지 말입니다?&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
        ]
      }),

      20: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '슬슬 짜증나는데 대성박력으로 암호 복창 못하겠어?',
        port: '슬슬 짜증 나는데 대성박력으로 암호 복창 못하겠어?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
    }),
    'mf/_FILE_M_110': Object.freeze({
      35: Object.freeze({
        approvedId: 'ROP1-B317',
        vfs: '}조용히 되뇌이며 재차 잠을 청했다.&',
        port: '}조용히 되뇌며 재차 잠을 청했다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B317 (S20-03)'],
      }),
      23: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}옆에 놓인 휴대폰을 들어 문자 메세지를 확인했다.&',
        port: '}옆에 놓인 휴대폰을 들어 문자 메시지를 확인했다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      34: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..그래. 모든 게 잘 될거야..',
        port: '..그래. 모든 게 잘 될 거야..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      31: Object.freeze({
        approvedId: 'ROP1-B351',
        vfs: '}다시 자리에 누워 조용히 천정을 바라보았다.&',
        port: '}다시 자리에 누워 조용히 천장을 바라보았다.&',
        evidence: ["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"],
      }),


      11: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '혹시, 감기라도 걸린 거 아냐? 아프면 안돼!',
        port: '혹시, 감기라도 걸린 거 아냐? 아프면 안 돼!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      1: Object.freeze({
        approvedId: 'ROP1-B365',
        vfs: '}칠흑같은 어둠이 조금씩 눈에 익어갔다.&',
        port: '}칠흑 같은 어둠이 조금씩 눈에 익어갔다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B365 (S20-04)'],
      }),
    }),
                'mf/_FILE_M_111': Object.freeze({
      16: Object.freeze({
        approvedId: 'ROP1-B302',
        vfs: '..게다가 없었다가 생긴 벽의 열쇠라던지.. 생각할수록 이상해.',
        port: '..게다가 없었다가 생긴 벽의 열쇠라든지.. 생각할수록 이상해.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B302 (S20-03)'],
      }),

      44: Object.freeze({
        approvedId: 'ROP1-B304 + ROP1-B322',
        vfs: '내려가는 계단이예요. 이리로 가야 할 거 같은데.. 가진 열쇠나 도구같은 건?',
        port: '내려가는 계단이에요. 이리로 가야 할 거 같은데.. 가진 열쇠나 도구 같은 건?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      27: Object.freeze({
        approvedId: 'ROP1-B306 + ROP1-B320 + ROP1-B321',
        vfs: '}다시 작은 병을 꺼내에 입에 댔지만 아무 것도 나오지 않는 듯 했다.',
        port: '}다시 작은 병을 꺼내어 입에 댔지만 아무것도 나오지 않는 듯했다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      4: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}지애씨가 한 쪽에 창백하게 서 있다.&',
        port: '}지애씨가 한쪽에 창백하게 서 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      46: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}한 쪽에서 창백하게 서 있는 지애씨가 눈에 띄었다.&',
        port: '}한쪽에서 창백하게 서 있는 지애씨가 눈에 띄었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),
    }),
    'mf/_FILE_M_112': Object.freeze({
      2: Object.freeze({
        approvedId: 'ROP1-B302',
        vfs: '여러분 안녕! 오랫만입니다.',
        port: '여러분 안녕! 오랜만입니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B302 (S20-03)'],
      }),
      61: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '...그럴수가! 몰랐었는데...',
        port: '...그럴 수가! 몰랐었는데...',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      4: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}..대체 뭐가 어떻게 돌아가는거야??&',
        port: '}..대체 뭐가 어떻게 돌아가는 거야??&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      66: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그랬다가 선호씨가 다음 희생양이 된다면 누가 책임지는거죠?',
        port: '그랬다가 선호씨가 다음 희생양이 된다면 누가 책임지는 거죠?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      47: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..전 반대합니다. 의심스럽다고 해도 심증 뿐이지 않습니까?',
        port: '..전 반대합니다. 의심스럽다고 해도 심증뿐이지 않습니까?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      5: Object.freeze({
        approvedId: 'ROP1-B376',
        vfs: '소개하지, 이쪽은 경찰정 제일의 형사 김주환.',
        port: '소개하지, 이쪽은 경찰청 제일의 형사 김주환.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B376 (S17-01)'],
      }),

      70: Object.freeze({
        approvedId: 'ROP1-B397',
        vfs: '...뭐, 그럼 이렇게 결정된거군.',
        port: '...뭐, 그럼 이렇게 결정된 거군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B397 (S09-05)'],
      }),
    }),
            'mf/_FILE_M_117': Object.freeze({
      87: Object.freeze({
        approvedId: 'ROP1-B302',
        vfs: '마음에 안 들면 쏴 죽이시던지 네 마음대로 하세요.',
        port: '마음에 안 들면 쏴 죽이시든지 네 마음대로 하세요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B302 (S20-03)'],
      }),

      109: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '말 그대로 악인의 최후지. 된통 걸린거야.',
        port: '말 그대로 악인의 최후지. 된통 걸린 거야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      98: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B369',
        vfs: '처음에 발견했던 주환의 시체 기억나나? 그게 바로 제 3의 인물. 두번째 공범이지.',
        port: '처음에 발견했던 주환의 시체 기억나나? 그게 바로 제3의 인물. 두 번째 공범이지.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B369 (S20-V02)'],
        ]
      }),

      58: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '그 날의 사고는 나와 내 가족의 모든 것을 앗아갔다.',
        port: '그날의 사고는 나와 내 가족의 모든 것을 앗아갔다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      107: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '그 다음에도 시체를 옮겨놓고, 허강민이 불침번을 서는 동안 윤지애를 살해하고, 3층에선 가스를 세팅하느라 바빴겠지.',
        port: '그다음에도 시체를 옮겨놓고, 허강민이 불침번을 서는 동안 윤지애를 살해하고, 3층에선 가스를 세팅하느라 바빴겠지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      71: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '..이런 저런 쓰레기같은 놈들이 많다는 건 나도 알아.',
        port: '..이런 저런 쓰레기 같은 놈들이 많다는 건 나도 알아.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      69: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '임선호 역시 반성없이 껄렁대며 살아가고 있었고.',
        port: '임선호 역시 반성 없이 껄렁대며 살아가고 있었고.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      51: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '흥신소의 김주환과 남은 한명은 모르겠군.',
        port: '흥신소의 김주환과 남은 한 명은 모르겠군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      99: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '방금 죽은 시체가 그렇게 딱딱하고 차갑게 말라붙는다니 말이 안되지.',
        port: '방금 죽은 시체가 그렇게 딱딱하고 차갑게 말라붙는다니 말이 안 되지.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      9: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '자, 악당에다가 아무것도 안한 선호씨가 문 좀 열어봐.',
        port: '자, 악당에다가 아무것도 안 한 선호씨가 문 좀 열어봐.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      12: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '...안돼, 사,살려줘..!',
        port: '...안 돼, 사,살려줘..!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      16: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '안돼요!',
        port: '안 돼요!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      63: Object.freeze({
        approvedId: 'ROP1-B367',
        vfs: '복수. 복수만이 머리속을 메우고 떠나지 않았어..!',
        port: '복수. 복수만이 머릿속을 메우고 떠나지 않았어..!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B367 (S20-06)'],
      }),
      49: Object.freeze({
        approvedId: 'ROP1-B368',
        vfs: '미루어보건데 임선호가 죽음으로 몰고 간 신병이 고민했던 가정사정은 사고로 인한 것이겠지. 맞나?',
        port: '미루어 보건대 임선호가 죽음으로 몰고 간 신병이 고민했던 가정사정은 사고로 인한 것이겠지. 맞나?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B368 (S20-V01)'],
      }),
      104: Object.freeze({
        approvedId: 'ROP1-B369',
        vfs: '우린 제 3의 인물을 발견하고 김주환이 죽었다고 생각했지.',
        port: '우린 제3의 인물을 발견하고 김주환이 죽었다고 생각했지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B369 (S20-V02)'],
      }),

      46: Object.freeze({
        approvedId: 'ROP1-B397',
        vfs: '류태현과 여승아는 백화점 붕괴때 매몰되었던 적이 있어.',
        port: '류태현과 여승아는 백화점 붕괴 때 매몰되었던 적이 있어.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B397 (S09-05)'],
      }),
    }),
                'mf/_FILE_M_118': Object.freeze({
      19: Object.freeze({
        approvedId: 'ROP1-B302',
        vfs: '물론이지, 내가 내는 문제를 맞추면 나가게 해 주지.',
        port: '물론이지, 내가 내는 문제를 맞히면 나가게 해 주지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B302 (S20-03)'],
      }),

      71: Object.freeze({
        approvedId: 'ROP1-B301',
        vfs: '모종의 사정으로 제목을 바꾸게 되었고, 여러가지 후보군이 경쟁을 벌였었죠.',
        port: '모종의 사정으로 제목을 바꾸게 되었고, 여러 가지 후보군이 경쟁을 벌였었죠.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B301 (S20-02)'],
      }),

      72: Object.freeze({
        approvedId: 'ROP1-B301 + ROP1-B321',
        vfs: '그 중 몇가지를 소개해 볼까 합니다.',
        port: '그중 몇 가지를 소개해 볼까 합니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      93: Object.freeze({
        approvedId: 'ROP1-B309',
        vfs: '여러분들도 이 제목과 내용 모두에 만족하셨기를 바래요.',
        port: '여러분들도 이 제목과 내용 모두에 만족하셨기를 바라요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B309 (S20-V05)'],
      }),

      35: Object.freeze({
        approvedId: 'ROP1-B315 + ROP1-B365',
        vfs: '소 뒷걸음질치다 개구리를 밟는다더니, 눈치없는 녀석들이 용케 답을 맞췄군.',
        port: '소 뒷걸음질치다 개구리를 밟는다더니, 눈치 없는 녀석들이 용케 답을 맞혔군.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B315 (S20-01)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B365 (S20-04)'],
        ]
      }),

      32: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B319',
        vfs: '뜨헉!? 그런데 이사님이 왜 에어콘에 누워있는거예요?!',
        port: '뜨헉!? 그런데 이사님이 왜 에어컨에 누워있는 거예요?!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'], ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)']],
      }),

      90: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..이젠 더 이상 놀랄것도 없어..',
        port: '..이젠 더 이상 놀랄 것도 없어..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      10: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그건 그렇다 치고 왜 저런 장소에 누워있는거야!',
        port: '그건 그렇다 치고 왜 저런 장소에 누워있는 거야!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      34: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '눕고 싶으면 눕는거지, 뭔 말이 많아!',
        port: '눕고 싶으면 눕는 거지, 뭔 말이 많아!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      41: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..대체 왜 여기다 쓸데없이 공을 들인거야..',
        port: '..대체 왜 여기다 쓸데없이 공을 들인 거야..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      47: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '뭐야! 어디서 이야기하는거야!',
        port: '뭐야! 어디서 이야기하는 거야!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      49: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..무열씨? 왜 혼자 말하고 혼자 대답하시는거예요?',
        port: '..무열씨? 왜 혼자 말하고 혼자 대답하시는 거예요?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      51: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B351',
        vfs: '아니, 왜 갑자기 [영웅x기]같은 꺽쇠 스타일로 말씀하시는거예요?!',
        port: '아니, 왜 갑자기 [영웅x기]같은 꺾쇠 스타일로 말씀하시는 거예요?!',
        evidence: [["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B319 (S20-05)"],["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"]],
      }),

      66: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '팀원들 모두 따로 얼굴이 없기 때문에 은근슬쩍 남의 얼굴을 빌려서 이야기할테니, 이해해 주시길 바라구요.',
        port: '팀원들 모두 따로 얼굴이 없기 때문에 은근슬쩍 남의 얼굴을 빌려서 이야기할 테니, 이해해 주시길 바라구요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      61: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '이름에도 데이터가 없어서 할 수 없이 무열이 이름을 쓸 수 밖에 없더군요.',
        port: '이름에도 데이터가 없어서 할 수 없이 무열이 이름을 쓸 수밖에 없더군요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      7: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}하지만 모두 승아의 비명에 더 놀란 듯 했다..&',
        port: '}하지만 모두 승아의 비명에 더 놀란 듯했다..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      84: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '양심없는 것들.',
        port: '양심 없는 것들.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      85: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '..제목을 [양심없는 것들]로 하려고 했다고?!',
        port: '..제목을 [양심 없는 것들]로 하려고 했다고?!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      2: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}그게 중요한 게 아닌거같은데..&',
        port: '}그게 중요한 게 아닌 거 같은데..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      69: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}인사할거면 정중하게 인사만 해?!&',
        port: '}인사할 거면 정중하게 인사만 해?!&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      46: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '어허 남의 물건에 손을 대면 안되지요!',
        port: '어허 남의 물건에 손을 대면 안 되지요!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      53: Object.freeze({
        approvedId: 'ROP1-B362',
        vfs: '[하무열] 그건 저 놈에게 물어봐!!',
        port: '[하무열] 그건 저놈에게 물어봐!!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B362 (S20-01)'],
      }),
      88: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '..[난 죽지않아].',
        port: '..[난 죽지 않아].',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      80: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '하지마!',
        port: '하지 마!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      81: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '하지마?',
        port: '하지 마?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      96: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '}...무열씨 얼굴로 그런 애교 떨지마..&',
        port: '}...무열씨 얼굴로 그런 애교 떨지 마..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      68: Object.freeze({
        approvedId: 'ROP1-B370',
        vfs: '[검은 방]을 구입해 주셔서 감사합니다. ..받은 사람은 형한테 안걸리게 조심하거라.',
        port: '[검은 방]을 구입해 주셔서 감사합니다. ..받은 사람은 형한테 안 걸리게 조심하거라.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B370 (S20-V03)'],
      }),

      52: Object.freeze({
        approvedId: 'ROP1-B400',
        vfs: '캐릭터 그래픽은 어디갔어요? ..아니, 캐릭터 그래픽? 이게 무슨 말이지?..',
        port: '캐릭터 그래픽은 어디 갔어요? ..아니, 캐릭터 그래픽? 이게 무슨 말이지?..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B400 (S09-08)'],
      }),
    }),
            'mf/_FILE_M_108': Object.freeze({
      49: Object.freeze({
        approvedId: 'ROP1-B316 + ROP1-B321',
        vfs: '이젠 네 차례야. 후회속에서 영원히 고통스러워 하길 바래.',
        port: '이젠 네 차례야. 후회 속에서 영원히 고통스러워하길 바라.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      43: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}누군가 아득하게 먼 곳에서 부르는 듯 한 소리다.&',
        port: '}누군가 아득하게 먼 곳에서 부르는 듯한 소리다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      78: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '눈 앞에 쓰러진 채;신음하는 사람은;..선호씨였다.',
        port: '눈앞에 쓰러진 채;신음하는 사람은;..선호씨였다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      34: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '손전등..전등은 어디로 간거야!',
        port: '손전등..전등은 어디로 간 거야!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      31: Object.freeze({
        approvedId: 'ROP1-B351',
        vfs: '}선호씨의 격양된 목소리가 방 안을 울렸다.&',
        port: '}선호씨의 격앙된 목소리가 방 안을 울렸다.&',
        evidence: ["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"],
      }),

      82: Object.freeze({
        approvedId: 'ROP1-B362',
        vfs: '누가 등 뒤에서 습격해서..기절했다 일어나니 그림자가 있기에 그 놈이라고 생각했는데...',
        port: '누가 등 뒤에서 습격해서..기절했다 일어나니 그림자가 있기에 그놈이라고 생각했는데...',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B362 (S20-01)'],
      }),
      74: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '}그대로 상대에게 돌진했다. 팔을 들어 막는 상대를 밀치며 닥치는대로 찔러 넣었다.&',
        port: '}그대로 상대에게 돌진했다. 팔을 들어 막는 상대를 밀치며 닥치는 대로 찔러 넣었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      8: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '진정해! 놈의 수작에 말려들지마!',
        port: '진정해! 놈의 수작에 말려들지 마!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      61: Object.freeze({
        approvedId: 'ROP1-B367',
        vfs: '}어둠에 익숙치 않은 눈으로는 불리하다. 바닥을 기며 손전등을 찾았지만 어디로 갔는지 쉽게 찾을 수 없었다.&',
        port: '}어둠에 익숙지 않은 눈으로는 불리하다. 바닥을 기며 손전등을 찾았지만 어디로 갔는지 쉽게 찾을 수 없었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B367 (S20-06)'],
      }),

      26: Object.freeze({
        approvedId: 'ROP1-B400',
        vfs: '하지만, 어디있는지 모르는..으악!',
        port: '하지만, 어디 있는지 모르는..으악!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B400 (S09-08)'],
      }),

      60: Object.freeze({
        approvedId: 'ROP1-B400',
        vfs: '..어..어디지, 어디있지..어디야..!',
        port: '..어..어디지, 어디 있지..어디야..!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B400 (S09-08)'],
      }),
    }),
        'mf/_FILE_M_12': Object.freeze({
      22: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}지애씨의 몸에서 알콜 냄새가 진동하고 있다.&',
        port: '}지애씨의 몸에서 알코올 냄새가 진동하고 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      25: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '이 냄새는.. 알콜 냄새인가요?',
        port: '이 냄새는.. 알코올 냄새인가요?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      42: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}..지애씨가 온 이유는 이것이라는 범인의 메세지인가..&',
        port: '}..지애씨가 온 이유는 이것이라는 범인의 메시지인가..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      68: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..어떻게 이럴수가, 아까는 분명히 없었잖아..!',
        port: '..어떻게 이럴 수가, 아까는 분명히 없었잖아..!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      55: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '선호씨, 뭘 알고 있습니까. 아까 말했던 다섯번째 침상이라는 건 무슨 이야기죠?',
        port: '선호씨, 뭘 알고 있습니까. 아까 말했던 다섯 번째 침상이라는 건 무슨 이야기죠?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      61: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그 자식 자리가 다섯번째 침상이었어.',
        port: '그 자식 자리가 다섯 번째 침상이었어.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      21: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}아무 것도 없다.&',
        port: '}아무것도 없다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      54: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '말도 안돼...',
        port: '말도 안 돼...',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      58: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '중대에 들어온 신병이 가정사정때문에 비실비실하는 꼴을 못 보겠더군.',
        port: '중대에 들어온 신병이 가정사정 때문에 비실비실하는 꼴을 못 보겠더군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      64: Object.freeze({
        approvedId: 'ROP1-B367',
        vfs: '}말을 마치고 얼굴을 든 선호씨의 표정은 지금까지 볼 수 없던 비열한 빛을 띄우고 있었다.&',
        port: '}말을 마치고 얼굴을 든 선호씨의 표정은 지금까지 볼 수 없던 비열한 빛을 띠고 있었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B367 (S20-06)'],
      }),
    }),
            'mf/_FILE_M_19': Object.freeze({
      26: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '만약 이 거울에 숨겨진 메세지가 있다면 힌트를 얻을 수 있을지 몰라!',
        port: '만약 이 거울에 숨겨진 메시지가 있다면 힌트를 얻을 수 있을지 몰라!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      33: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '팔을 어느정도 안까지 넣은 다음에 연장선을 던져넣으면, 열쇠를 건져낼 수 있을거야!',
        port: '팔을 어느 정도 안까지 넣은 다음에 연장선을 던져넣으면, 열쇠를 건져낼 수 있을 거야!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      40: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '팔이 어느정도 들어가야 꺼낼 수 있을 것 같아!',
        port: '팔이 어느 정도 들어가야 꺼낼 수 있을 것 같아!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      55: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}선호씨는 거울 왼쪽의 벽을 이리저리 조사하며 돌더니 한 쪽에 멈췄다.&',
        port: '}선호씨는 거울 왼쪽의 벽을 이리저리 조사하며 돌더니 한쪽에 멈췄다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      14: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '}마치 우리의 제사를 지내겠다는 의미같다. 악취미적인 발상이다..&',
        port: '}마치 우리의 제사를 지내겠다는 의미 같다. 악취미적인 발상이다..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      30: Object.freeze({
        approvedId: 'ROP1-B358',
        vfs: '}이 조각만 뒷부분이 둥그렇게 다듬어져 있는 느낌이라 신경쓰인다.&',
        port: '}이 조각만 뒷부분이 둥그렇게 다듬어져 있는 느낌이라 신경 쓰인다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)']],
      }),

      41: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '급한대로 유리조각이라도 쑤셔 넣어봐!',
        port: '급한 대로 유리조각이라도 쑤셔 넣어봐!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      50: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '급한대로 이거라도!!',
        port: '급한 대로 이거라도!!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
    }),
        'mf/_FILE_M_104': Object.freeze({
      46: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B322',
        vfs: '}주변에서 진동하는 냄새는...마치 알콜 냄새같다.',
        port: '}주변에서 진동하는 냄새는...마치 알코올 냄새 같다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      24: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '태현씨와 강민씨가 불침번을 서며 이야기할때 그만 조용히 해 달라고 한 건 나였구요.',
        port: '태현씨와 강민씨가 불침번을 서며 이야기할 때 그만 조용히 해 달라고 한 건 나였구요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      53: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '불침번 모두 홀에서 지키고 있었다면 무엇이 나타나도 보았을텐데..',
        port: '불침번 모두 홀에서 지키고 있었다면 무엇이 나타나도 보았을 텐데..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      3: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '하지만 방들은 모두 조사했어요. 비밀통로같은 건 없었구요.',
        port: '하지만 방들은 모두 조사했어요. 비밀통로 같은 건 없었구요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      54: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '하지만 아까 방은 모두 조사했어요. 비밀통로같은 건 없었구요.',
        port: '하지만 아까 방은 모두 조사했어요. 비밀통로 같은 건 없었구요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      58: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}의심스러운 점이 있는 건 사실이지만, 이런 증거만으로 선호씨를 범인이나 공범으로 몰 수 있는걸까?&',
        port: '}의심스러운 점이 있는 건 사실이지만, 이런 증거만으로 선호씨를 범인이나 공범으로 몰 수 있는 걸까?&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      16: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '...아무 일도 없었어요, 개미새끼 한마리도 다가오지 않았다구요!',
        port: '...아무 일도 없었어요, 개미새끼 한 마리도 다가오지 않았다구요!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),

      50: Object.freeze({
        approvedId: 'ROP1-B395',
        vfs: '하얗게 뒤집힌 눈동자,;가는 목에 난;새파란 자욱.',
        port: '하얗게 뒤집힌 눈동자,;가는 목에 난;새파란 자국.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B395 (S09-03)'],
      }),
    }),
        'mf/_FILE_M_04': Object.freeze({
      19: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '...그야말로 전형적인 싸이코의 수작이지.',
        port: '...그야말로 전형적인 사이코의 수작이지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      26: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..그건 댁들이 정말 갈때까지 간 놈들을 보지 못해서 하는 소리지.',
        port: '..그건 댁들이 정말 갈 때까지 간 놈들을 보지 못해서 하는 소리지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      2: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}심장이 격렬하게 뛰었다.;..대체 무슨 일이 벌어지고 있는거지...!&',
        port: '}심장이 격렬하게 뛰었다.;..대체 무슨 일이 벌어지고 있는 거지...!&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      5: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}주환씨의 시체가 사라졌다..어떻게 된거지?&',
        port: '}주환씨의 시체가 사라졌다..어떻게 된 거지?&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      87: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '전공이 이런거다 보니, 게다가 이건 가장 간단한 레버형 스위치의 구조지.',
        port: '전공이 이런 거다 보니, 게다가 이건 가장 간단한 레버형 스위치의 구조지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      70: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..이정도면 가능하겠어.',
        port: '..이 정도면 가능하겠어.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      80: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '레버를 올리면 문이 열리지만 손을 놓으면 즉시 원래대로 닫혀버리는 듯 하군..',
        port: '레버를 올리면 문이 열리지만 손을 놓으면 즉시 원래대로 닫혀버리는 듯하군..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      58: Object.freeze({
        approvedId: 'ROP1-B333',
        vfs: '다음방으로 이동',
        port: '다음 방으로 이동',
        evidence: ['src/packs/rop1/application/vm.js', 'Approved ROP1-B333 (S10-01)'],
      }),

      68: Object.freeze({
        approvedId: 'ROP1-B349',
        vfs: '}문 위에 작은 장치가 있다.; 가까스로 올라가 살펴보았지만 작동되지 않았다.&',
        port: '}문 위에 작은 장치가 있다.;가까스로 올라가 살펴보았지만 작동되지 않았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B349 (S09-01)'],
      }),
      23: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '요 몇 개월이 가장 바빴다. 어서 끝내야 된다. 이런소리를 입에 붙이고 살던 양반인데 말이지.',
        port: '요 몇 개월이 가장 바빴다. 어서 끝내야 된다. 이런 소리를 입에 붙이고 살던 양반인데 말이지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      72: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '그런식으로 하다 고장나는 건 아니겠지?',
        port: '그런 식으로 하다 고장나는 건 아니겠지?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      73: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '다른 방법 있어요? 초치는 소리 하지말고 가만히 있어 봐요!',
        port: '다른 방법 있어요? 초치는 소리 하지 말고 가만히 있어 봐요!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B396',
        vfs: '}종이에는 붉은 글씨로 죽 이라고 쓰여 있었다.;편지는 마치 피로 쓴 듯 불길한 기운이 맴돌았다.&',
        port: '}종이에는 붉은 글씨로 [죽]이라고 쓰여 있었다.;편지는 마치 피로 쓴 듯 불길한 기운이 맴돌았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B396 (S09-04)'],
      }),

      6: Object.freeze({
        approvedId: 'ROP1-B398',
        vfs: '}방금전까지 이야기를 나누던 주환씨가 이제는 싸늘한 주검이 되어 누워 있다.&',
        port: '}방금 전까지 이야기를 나누던 주환씨가 이제는 싸늘한 주검이 되어 누워 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B398 (S09-06)'],
      }),
    }),
        'mf/_FILE_M_22': Object.freeze({
      48: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}세 자리 숫자를 입력하는 방식의 디지털 도어락이다.&',
        port: '}세 자리 숫자를 입력하는 방식의 디지털 도어록이다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      7: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..여기까지 와서 죽을 성 싶어? 꼭 살아 남을거라고..!',
        port: '..여기까지 와서 죽을 성 싶어? 꼭 살아 남을 거라고..!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      17: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..나쁠거야 없지. 아직 불안은 사라진 게 아니야.',
        port: '..나쁠 거야 없지. 아직 불안은 사라진 게 아니야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      26: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '한 개씩은 가지고 다니는 게 안전할거라고.',
        port: '한 개씩은 가지고 다니는 게 안전할 거라고.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      20: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}지금까지 들어본 적 없는 다정한 말투다. 나만큼이나 승아도 놀란 듯 했다.&',
        port: '}지금까지 들어본 적 없는 다정한 말투다. 나만큼이나 승아도 놀란 듯했다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      58: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '일부러 만든 형태인 듯 한데, 어딘가 쓸모가 있겠지.',
        port: '일부러 만든 형태인 듯한데, 어딘가 쓸모가 있겠지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      68: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}억지로 글자를 지운 듯 한 느낌을 주는 표지판이다.&',
        port: '}억지로 글자를 지운 듯한 느낌을 주는 표지판이다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      24: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '모든 게 끝났다고는 하지만.. 언제 필요해질 지 모르지.',
        port: '모든 게 끝났다고는 하지만.. 언제 필요해질지 모르지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      27: Object.freeze({
        approvedId: 'ROP1-B365 + ROP1-B366',
        vfs: '}전등을 켜고 칠흑같은 어둠속으로 향했다.&',
        port: '}전등을 켜고 칠흑 같은 어둠 속으로 향했다.&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B365 (S20-04)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
        ],
      }),
      34: Object.freeze({
        approvedId: 'ROP1-B365 + ROP1-B366',
        vfs: '}불을 밝힌 채 칠흑같은 어둠속으로 향했다.&',
        port: '}불을 밝힌 채 칠흑 같은 어둠 속으로 향했다.&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B365 (S20-04)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
        ],
      }),

      12: Object.freeze({
        approvedId: 'ROP1-B397',
        vfs: '}방 안쪽에 흉기가 두세개 정도 흩어져 있다.&',
        port: '}방 안쪽에 흉기가 두세 개 정도 흩어져 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B397 (S09-05)'],
      }),

      14: Object.freeze({
        approvedId: 'ROP1-B405',
        vfs: '호신용으로 하나 쯤 가지고 있는 게 좋지 않겠어?',
        port: '호신용으로 하나쯤 가지고 있는 게 좋지 않겠어?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B405 (S20-03)'],
      }),
    }),
        'mf/_FILE_M_25': Object.freeze({
      31: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}유리장 뒤 벽에는 도어락 장치가 있었다.&',
        port: '}유리장 뒤 벽에는 도어록 장치가 있었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      37: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}승아의 놀란 목소리에 고개를 들어 보니, 유리장 뒤에 도어락 장치가 있었다..!&',
        port: '}승아의 놀란 목소리에 고개를 들어 보니, 유리장 뒤에 도어록 장치가 있었다..!&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      40: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}위층에서 본 것과 유사한 디지털 도어락이다.&',
        port: '}위층에서 본 것과 유사한 디지털 도어록이다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      42: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '}도어락 장치의 아래쪽에 [돌아가라]는 글자가 있다.&',
        port: '}도어록 장치의 아래쪽에 [돌아가라]는 글자가 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),

      3: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}범인은 우리가 샤워실에 있는 동안 이 문을 통해 돌아나간 듯 하다.&',
        port: '}범인은 우리가 샤워실에 있는 동안 이 문을 통해 돌아나간 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),
      24: Object.freeze({
        approvedId: 'ROP1-B351',
        vfs: '}무열씨의 말대로 천정에서 들어온 전선이 장식장의 뒤쪽으로 들어가 있었다.&',
        port: '}무열씨의 말대로 천장에서 들어온 전선이 장식장의 뒤쪽으로 들어가 있었다.&',
        evidence: ["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"],
      }),

      39: Object.freeze({
        approvedId: 'ROP1-B365',
        vfs: '}문을 열어 안을 확인해보았지만 쓸모있는 물건은 찾을 수 없었다.&',
        port: '}문을 열어 안을 확인해보았지만 쓸모 있는 물건은 찾을 수 없었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B365 (S20-04)'],
      }),

      2: Object.freeze({
        approvedId: 'ROP1-B407',
        vfs: '안쪽에서만 열 수 있는 문이었나보군.',
        port: '안쪽에서만 열 수 있는 문이었나 보군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B407 (S20-05)'],
      }),
    }),
            'mf/_FILE_M_26': Object.freeze({
      85: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B320',
        vfs: '}도어락 장치의 일부인 듯 하다. 꺼진 전원은 무엇을 눌러도 들어오지 않았다.&',
        port: '}도어록 장치의 일부인 듯하다. 꺼진 전원은 무엇을 눌러도 들어오지 않았다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      59: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '열고 들어온거지. 주인이.',
        port: '열고 들어온 거지. 주인이.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      80: Object.freeze({
        approvedId: 'ROP1-B320 + ROP1-B391',
        vfs: '}화분 안의 작은 나무는 오래 전에 말라 죽은 듯 했다.&',
        port: '}화분 안의 작은 나무는 오래전에 말라 죽은 듯했다.&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B391 (S12-V01)'],
        ],
      }),

      54: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '이 곳에서;살아 나가야 한다.',
        port: '이곳에서;살아 나가야 한다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      36: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}유리장 뒤에는 아무 것도 없었다.;긴장이 풀려 가쁜 숨이 터져나왔다.&',
        port: '}유리장 뒤에는 아무것도 없었다.;긴장이 풀려 가쁜 숨이 터져나왔다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      29: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '}안돼.. 들키겠다..!&',
        port: '}안 돼.. 들키겠다..!&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      62: Object.freeze({
        approvedId: 'ROP1-B365',
        vfs: '}문을 열어 안을 확인해보았지만 쓸모있는 물건은 찾을 수 없었다.&',
        port: '}문을 열어 안을 확인해보았지만 쓸모 있는 물건은 찾을 수 없었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B365 (S20-04)'],
      }),
      2: Object.freeze({
        approvedId: 'ROP1-B377',
        vfs: '파리한 안색의 얼굴에;검붉은 핏자욱이;엉겨붙어 있다.',
        port: '파리한 안색의 얼굴에;검붉은 핏자국이;엉겨붙어 있다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B377 (S17-03)'],
      }),

      55: Object.freeze({
        approvedId: 'ROP1-B404',
        vfs: '..다녀 올게!',
        port: '..다녀올게!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B404 (S20-02)'],
      }),

      69: Object.freeze({
        approvedId: 'ROP1-B404',
        vfs: '..금방 다녀 올게!',
        port: '..금방 다녀올게!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B404 (S20-02)'],
      }),
    }),
        'mf/_FILE_M_109': Object.freeze({
      95: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}하지만 아까 돌아봤을때는 뒤에 아무도 없었는데...&',
        port: '}하지만 아까 돌아봤을 때는 뒤에 아무도 없었는데...&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      32: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}당신은 첫번째 도전에서 실패했습니다.&',
        port: '}당신은 첫 번째 도전에서 실패했습니다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      33: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}이제 새로운 등장인물과 선택지를 이용해 이 곳에서 빠져나가는 게 가능해집니다.&',
        port: '}이제 새로운 등장인물과 선택지를 이용해 이곳에서 빠져나가는 게 가능해집니다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      13: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}유리장 뒤에는 아무 것도 없었다.&',
        port: '}유리장 뒤에는 아무것도 없었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      6: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '이 쪽이 수상하....?!',
        port: '이쪽이 수상하....?!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      46: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}뿌리칠 새도 없이 달려든 그림자가 눈 앞을 채우는 순간, 참을 수 없는 고통이 몰려왔다.&',
        port: '}뿌리칠 새도 없이 달려든 그림자가 눈앞을 채우는 순간, 참을 수 없는 고통이 몰려왔다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      63: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '태현이를 믿었는데.. 눈 앞에서 보고 나니 아무것도 믿을 수 없어져서..',
        port: '태현이를 믿었는데.. 눈앞에서 보고 나니 아무것도 믿을 수 없어져서..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      68: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}나는 눈 앞의 불안에 빠져, 그녀 안에서 무언가가 부서질 때까지 방치했다.&',
        port: '}나는 눈앞의 불안에 빠져, 그녀 안에서 무언가가 부서질 때까지 방치했다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      76: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}승아의 뒤로 검은 그림자가 다가오는 것을 마지막으로 눈 앞이 어두워졌다.&',
        port: '}승아의 뒤로 검은 그림자가 다가오는 것을 마지막으로 눈앞이 어두워졌다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      88: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}눈 앞에 선호씨가 서 있다.&',
        port: '}눈앞에 선호씨가 서 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      102: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}눈 앞에는 무열씨가 얼굴을 감싸쥐고 앉아 있었다.&',
        port: '}눈앞에는 무열씨가 얼굴을 감싸쥐고 앉아 있었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      59: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}..지금 승아가 나를 찌른건가, 내가 준 무기로..?&',
        port: '}..지금 승아가 나를 찌른 건가, 내가 준 무기로..?&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      60: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..어..떻게 된거야?..',
        port: '..어..떻게 된 거야?..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      89: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}선호씨가.. 나를 찌른건가?..&',
        port: '}선호씨가.. 나를 찌른 건가?..&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      93: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '도대체 왜 그런거야! 왜!!',
        port: '도대체 왜 그런 거야! 왜!!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      105: Object.freeze({
        approvedId: 'ROP1-B350',
        vfs: '어떻게 된 일이지?..아까 제가 돌아봤을 때는 뒤에 아무도..]',
        port: '어떻게 된 일이지?..아까 제가 돌아봤을 때는 뒤에 아무도..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B350 (S09-02)'],
      }),
      110: Object.freeze({
        approvedId: 'ROP1-B351',
        vfs: '우리가 마신 가스에 환각 성분이 있다던가..',
        port: '우리가 마신 가스에 환각 성분이 있다든가..',
        evidence: ["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"],
      }),


      100: Object.freeze({
        approvedId: 'ROP1-B358',
        vfs: '태현아, 정신차려!!',
        port: '태현아, 정신 차려!!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)']],
      }),

      74: Object.freeze({
        approvedId: 'ROP1-B362',
        vfs: '}마지막 힘을 쥐어짜 한 마디를 내뱉었다.&',
        port: '}마지막 힘을 쥐어짜 한마디를 내뱉었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B362 (S20-01)'],
      }),
      116: Object.freeze({
        approvedId: 'ROP1-B363 + ROP1-B366',
        vfs: '그래도 칼질 안한게 어디야, 너무 신경쓰지 말게.',
        port: '그래도 칼질 안 한 게 어디야, 너무 신경 쓰지 말게.',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B363 (S20-02)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
        ],
      }),
      112: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '나는 다리의 통증때문에 증상이 약하게 나타나는지도 몰라.',
        port: '나는 다리의 통증 때문에 증상이 약하게 나타나는지도 몰라.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      66: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '}어둠속에서 뚜렷이 보이는 그녀의 공허한 눈동자.&',
        port: '}어둠 속에서 뚜렷이 보이는 그녀의 공허한 눈동자.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      82: Object.freeze({
        approvedId: 'ROP1-B374',
        vfs: '}여새를 몰아 고쳐쥔 무기를 들고 달려가려는 찰나,&',
        port: '}여세를 몰아 고쳐쥔 무기를 들고 달려가려는 찰나,&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B374 (S10-V03)'],
      }),
    }),
        'mf/_FILE_M_116': Object.freeze({
      7: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그럼 불침번을 설때 발생한 사건은 어떻게 설명할거지?',
        port: '그럼 불침번을 설 때 발생한 사건은 어떻게 설명할 거지?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      118: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}그런것까지는 생각해보지 못했다. ..아래 깔린 건 누구지?&',
        port: '}그런 것까지는 생각해보지 못했다. ..아래 깔린 건 누구지?&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      78: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '만약 죽이려고 마음을 먹었다면 더 쉽고 빠르게 치명상을 입힐 수 있는 무기를 사용했을거야.',
        port: '만약 죽이려고 마음을 먹었다면 더 쉽고 빠르게 치명상을 입힐 수 있는 무기를 사용했을 거야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      163: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그래서 생각한거야, 무언가 거짓말을 하고 있다, 누군가가 듣고서 알려준 건 아닐까..하고.',
        port: '그래서 생각한 거야, 무언가 거짓말을 하고 있다, 누군가가 듣고서 알려준 건 아닐까..하고.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      105: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그렇다면 이제 모든 걸 끝내는 수 밖에 없겠군.',
        port: '그렇다면 이제 모든 걸 끝내는 수밖에 없겠군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      33: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '기둥에 깔려서 납작해진 정은영이, 눈 앞에서 총을 겨누고 있다?',
        port: '기둥에 깔려서 납작해진 정은영이, 눈앞에서 총을 겨누고 있다?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      50: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '깔려죽은 자가 눈 앞에 서 있다고?',
        port: '깔려죽은 자가 눈앞에 서 있다고?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      180: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '..눈 앞에서 목이 부러져 죽은 여자가 다시 살아나 윤지애를 죽였다고?',
        port: '..눈앞에서 목이 부러져 죽은 여자가 다시 살아나 윤지애를 죽였다고?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      137: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그렇다면 정은영의 말을 듣고 조용해 진 건 어떻게 설명할거지?',
        port: '그렇다면 정은영의 말을 듣고 조용해 진 건 어떻게 설명할 거지?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      54: Object.freeze({
        approvedId: 'ROP1-B333',
        vfs: '사건현장에 장치가 있었다',
        port: '사건 현장에 장치가 있었다',
        evidence: ['src/packs/rop1/application/vm.js', 'Approved ROP1-B333 (S10-01)'],
      }),

      167: Object.freeze({
        approvedId: 'ROP1-B333',
        vfs: '제 3의 인물',
        port: '제3의 인물',
        evidence: ['src/packs/rop1/application/vm.js', 'Approved ROP1-B333 (S10-01)'],
      }),

      35: Object.freeze({
        approvedId: 'ROP1-B354',
        vfs: '..날 실망시키는군. 재미있는 전개가 될 뻔 했는데 아쉬워.',
        port: '..날 실망시키는군. 재미있는 전개가 될 뻔했는데 아쉬워.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B354 (S09-V02)']],
      }),


      39: Object.freeze({
        approvedId: 'ROP1-B354',
        vfs: '재미있는 전개가 될 뻔 했는데 아쉬워.',
        port: '재미있는 전개가 될 뻔했는데 아쉬워.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B354 (S09-V02)']],
      }),


      42: Object.freeze({
        approvedId: 'ROP1-B354',
        vfs: '나를 실망시키는군. 재미있는 전개가 될 뻔 했는데 아쉬워.',
        port: '나를 실망시키는군. 재미있는 전개가 될 뻔했는데 아쉬워.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B354 (S09-V02)']],
      }),

      136: Object.freeze({
        approvedId: 'ROP1-B362',
        vfs: '대화를 나누듯 녹음 테이프를 틀어놓고, 그 사이에 지애씨를 죽인 겁니다.',
        port: '대화를 나누듯 녹음 테이프를 틀어놓고, 그사이에 지애씨를 죽인 겁니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B362 (S20-01)'],
      }),
      1: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '}그림자가 한 발짝 다가오며 어둠속에서 모습을 드러냈다.&',
        port: '}그림자가 한 발짝 다가오며 어둠 속에서 모습을 드러냈다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
      83: Object.freeze({
        approvedId: 'ROP1-B367',
        vfs: '..맞췄나?',
        port: '..맞혔나?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B367 (S20-06)'],
      }),
      43: Object.freeze({
        approvedId: 'ROP1-B369',
        vfs: '}범인은 우리가 모르는 제 3자임이 분명하다.&',
        port: '}범인은 우리가 모르는 제3자임이 분명하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B369 (S20-V02)'],
      }),
      44: Object.freeze({
        approvedId: 'ROP1-B369',
        vfs: '범인은.. 제 3자다. 당신은 우리가 알지 못하는 사람이야.',
        port: '범인은.. 제3자다. 당신은 우리가 알지 못하는 사람이야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B369 (S20-V02)'],
      }),
      173: Object.freeze({
        approvedId: 'ROP1-B369',
        vfs: '공범은..우리가 모르는 제 3의 인물이다.',
        port: '공범은..우리가 모르는 제3의 인물이다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B369 (S20-V02)'],
      }),
      56: Object.freeze({
        approvedId: 'ROP1-B374',
        vfs: '시작부터 죽은 자가 너희를 위험해 빠뜨렸다?',
        port: '시작부터 죽은 자가 너희를 위험에 빠뜨렸다?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B374 (S10-V03)'],
      }),
    }),
            'mf/_FILE_M_02': Object.freeze({
      26: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}너나할것 없이 모두 땀투성이었다.&',
        port: '}너나 할 것 없이 모두 땀투성이었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      19: Object.freeze({
        approvedId: 'ROP1-B321 + ROP1-B353 + ROP1-B362',
        vfs: '}한 순간의 잘못으로 모든 게 잘못될 수 있다.;그 때의 그 일 처럼..&',
        port: '}한순간의 잘못으로 모든 게 잘못될 수 있다.;그때의 그 일처럼..&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B353 (S09-V01)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B362 (S20-01)'],
        ]
      }),

      13: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '어딘가 불을 켤 수 있는 스위치같은 게 있지 않을까?',
        port: '어딘가 불을 켤 수 있는 스위치 같은 게 있지 않을까?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      0: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '앞이 잘 안보이는걸.',
        port: '앞이 잘 안 보이는걸.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      2: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '성큼성큼들 걷자고, 안그래도 요즘 바쁜데 허비할 시간 없어.',
        port: '성큼성큼들 걷자고, 안 그래도 요즘 바쁜데 허비할 시간 없어.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      16: Object.freeze({
        approvedId: 'ROP1-B363',
        vfs: '안돼..! 이러다간 못 나갈지도 모른다구요!!..',
        port: '안 돼..! 이러다간 못 나갈지도 모른다구요!!..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B363 (S20-02)'],
      }),
    }),
            'mf/_FILE_M_03': Object.freeze({
      52: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..다른것부터 확인해 보자고!',
        port: '..다른 것부터 확인해 보자고!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      98: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '이런것만 보면 지우고 싶다니까. 제대한 지가 언젠데..',
        port: '이런 것만 보면 지우고 싶다니까. 제대한 지가 언젠데..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      26: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '다시 닫혀버린거야..?',
        port: '다시 닫혀버린 거야..?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      36: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '세면대 밑의 파이프를 고정한 볼트와 너트를 빼내면, 고인 물을 빼낼 수 있을거야!',
        port: '세면대 밑의 파이프를 고정한 볼트와 너트를 빼내면, 고인 물을 빼낼 수 있을 거야!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      15: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '이정도는 제끼고 갈 수 있다 아이가?',
        port: '이 정도는 제끼고 갈 수 있다 아이가?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      44: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}-그러나 주환씨는 그렇게 생각하지 않는 듯 하다.',
        port: '}-그러나 주환씨는 그렇게 생각하지 않는 듯하다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      66: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}세면대에 고인 더러운 물은 강한 산인 듯 하다. 빼낼 수 있는 방법이 없을까?&',
        port: '}세면대에 고인 더러운 물은 강한 산인 듯하다. 빼낼 수 있는 방법이 없을까?&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      56: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}더러운 물이 고여 있다. 어렴풋이 안이 들여다 보이지만 아무 것도 없다.&',
        port: '}더러운 물이 고여 있다. 어렴풋이 안이 들여다 보이지만 아무것도 없다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      90: Object.freeze({
        approvedId: 'ROP1-B397',
        vfs: '}선호씨가 수십번 세차게 문지르자 벽의 어지러운 낙서들이 천천히 지워졌다.&',
        port: '}선호씨가 수십 번 세차게 문지르자 벽의 어지러운 낙서들이 천천히 지워졌다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B397 (S09-05)'],
      }),

      78: Object.freeze({
        approvedId: 'ROP1-B407',
        vfs: '중대장이었을 때 얻은 지식인가보군.',
        port: '중대장이었을 때 얻은 지식인가 보군.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B407 (S20-05)'],
      }),

      84: Object.freeze({
        approvedId: 'ROP1-B407',
        vfs: '군대들 안 갔다 왔나봐? 이런 것 하나 못하고.',
        port: '군대들 안 갔다 왔나 봐? 이런 것 하나 못하고.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B407 (S20-05)'],
      }),
    }),
    'mf/_FILE_M_13': Object.freeze({
      16: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '뭐? 소원수리? 이딴 게 여기 왜 있는거야?',
        port: '뭐? 소원수리? 이딴 게 여기 왜 있는 거야?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      27: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '이젠 내 차례인거야? 내 차례냐고!!!',
        port: '이젠 내 차례인 거야? 내 차례냐고!!!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
    }),
        'mf/_FILE_M_18': Object.freeze({
      4: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '얼굴은 보이지 않았지만, 손가락에 붙인 밴드로 본인일거라고 추측하고 넘어갔을 뿐이야.',
        port: '얼굴은 보이지 않았지만, 손가락에 붙인 밴드로 본인일 거라고 추측하고 넘어갔을 뿐이야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      20: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B351',
        vfs: '}긁힌 자국은 천정에서부터 무릎 아래정도까지 심하게 나 있고, 그 아래로는 깨끗했다.&',
        port: '}긁힌 자국은 천장에서부터 무릎 아래 정도까지 심하게 나 있고, 그 아래로는 깨끗했다.&',
        evidence: [["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B319 (S20-05)"],["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"]],
      }),

      2: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '...실제로는 얼마 이하로는 내려가지 않게 되어 있었던 걸테지.',
        port: '...실제로는 얼마 이하로는 내려가지 않게 되어 있었던 걸 테지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      6: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '즉, 우리들 중 죽음을 가장할 수 있는 사람은 허강민 뿐이라는 이야기지.',
        port: '즉, 우리들 중 죽음을 가장할 수 있는 사람은 허강민뿐이라는 이야기지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '}벽을 쓰다듬으며 살펴보는데 작은 돌기같은 게 느껴졌다.&',
        port: '}벽을 쓰다듬으며 살펴보는데 작은 돌기 같은 게 느껴졌다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      15: Object.freeze({
        approvedId: 'ROP1-B333',
        vfs: '가만 두었다',
        port: '가만두었다',
        evidence: ['src/packs/rop1/application/vm.js', 'Approved ROP1-B333 (S10-01)'],
      }),
      1: Object.freeze({
        approvedId: 'ROP1-B351',
        vfs: '그건 아마도 천정이 내려오면서 난 자국이었을 거야.',
        port: '그건 아마도 천장이 내려오면서 난 자국이었을 거야.',
        evidence: ["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"],
      }),


      24: Object.freeze({
        approvedId: 'ROP1-B354',
        vfs: '}방 전체가 크게 흔들리는 바람에 중심을 잃고 넘어질 뻔 했다.&',
        port: '}방 전체가 크게 흔들리는 바람에 중심을 잃고 넘어질 뻔했다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B354 (S09-V02)']],
      }),

    }),
        'mf/_FILE_M_21': Object.freeze({
      30: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '기절한건가?',
        port: '기절한 건가?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      50: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '다른 식으로 꺼낼 수 있는 방법이 있을거예요..',
        port: '다른 식으로 꺼낼 수 있는 방법이 있을 거예요..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      0: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}눈 앞에 쓰러진 승아가 보인다.&',
        port: '}눈앞에 쓰러진 승아가 보인다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      76: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '안돼..!',
        port: '안 돼..!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),

      32: Object.freeze({
        approvedId: 'ROP1-B363',
        vfs: '}못쓰게 된 드라이어의 전원선을 뽑고 수조에서 꺼냈다.&',
        port: '}못 쓰게 된 드라이어의 전원선을 뽑고 수조에서 꺼냈다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B363 (S20-02)'],
      }),
      34: Object.freeze({
        approvedId: 'ROP1-B369',
        vfs: '}수조 안에는 작은 물고기 수 십 마리가 헤엄치고 있다.&',
        port: '}수조 안에는 작은 물고기 수십 마리가 헤엄치고 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B369 (S20-V02)'],
      }),
      45: Object.freeze({
        approvedId: 'ROP1-B369',
        vfs: '}수조 안에 물고기 수 십 마리가 헤엄치고 있다.&',
        port: '}수조 안에 물고기 수십 마리가 헤엄치고 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B369 (S20-V02)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B394',
        vfs: '자,잠깐. 혹시 이 남자가 우리를 초대한 범인이고 강민씨 일행하고 몸싸움을 벌어다 여기 나자빠진 게 아닐까?',
        port: '자,잠깐. 혹시 이 남자가 우리를 초대한 범인이고 강민씨 일행하고 몸싸움을 벌이다 여기 나자빠진 게 아닐까?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B394 (S09-02)'],
      }),

      42: Object.freeze({
        approvedId: 'ROP1-B408',
        vfs: '이 수조 안에 있는 물고기들은 식인어일지 몰라요. 섣불리 손을 넣었다가는 어떻게 될 지 모릅니다.&',
        port: '이 수조 안에 있는 물고기들은 식인어일지 몰라요. 섣불리 손을 넣었다가는 어떻게 될지 모릅니다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B408 (S20-V02)'],
      }),
    }),
        'mf/_FILE_M_23': Object.freeze({
      6: Object.freeze({
        approvedId: 'ROP1-B358 + ROP1-B362',
        vfs: '}돌연 눈 앞에 살기어린 인기척이 느껴졌다.&',
        port: '}돌연 눈앞에 살기 어린 인기척이 느껴졌다.&',
        evidence: [
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)'],
          ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B362 (S20-01)'],
        ]
      }),
      4: Object.freeze({
        approvedId: 'ROP1-B362',
        vfs: '}겨우 눈을 뜨고 한 마디 하는 찰나,&',
        port: '}겨우 눈을 뜨고 한마디 하는 찰나,&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B362 (S20-01)'],
      }),
    }),
        'mf/_FILE_M_101': Object.freeze({
      43: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '그렇지. 만약에 내가 이 덩치를 손보려고 작정했다면 더 빠르고 확실한 수를 썼을거야.',
        port: '그렇지. 만약에 내가 이 덩치를 손보려고 작정했다면 더 빠르고 확실한 수를 썼을 거야.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      14: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}다희씨의 상태가 많이 좋지 않았지만 결국 그녀도 일어설 수 밖에 없었다.&',
        port: '}다희씨의 상태가 많이 좋지 않았지만 결국 그녀도 일어설 수밖에 없었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      6: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}그건 우리들을 이 곳에 불러모아 고통스러운 죽음으로 인도하겠노라는 악마의 선언이었다..!&',
        port: '}그건 우리들을 이곳에 불러모아 고통스러운 죽음으로 인도하겠노라는 악마의 선언이었다..!&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      32: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}어떻게든, 무슨 수를 써서든 이 곳에서 살아 나간다.;그래야만 한다..!&',
        port: '}어떻게든, 무슨 수를 써서든 이곳에서 살아 나간다.;그래야만 한다..!&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      38: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '우리는, 모두 살아서 이 곳을 나가야 합니다. 그럴 수 있을 거예요.;힘을 냅시다!',
        port: '우리는, 모두 살아서 이곳을 나가야 합니다. 그럴 수 있을 거예요.;힘을 냅시다!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      54: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '정말 띨띨한 대답이군.;다른 거 말고 눈 앞의 상황부터 집중하라고!',
        port: '정말 띨띨한 대답이군.;다른 거 말고 눈앞의 상황부터 집중하라고!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      8: Object.freeze({
        approvedId: 'ROP1-B358',
        vfs: '모두 정신차려요!!',
        port: '모두 정신 차려요!!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)']],
      }),
      42: Object.freeze({
        approvedId: 'ROP1-B375',
        vfs: '}길지 않은 시간동안 덩치 큰 주환씨를 해치려면 더 빠른 방법이 있었을 것이다.&',
        port: '}길지 않은 시간 동안 덩치 큰 주환씨를 해치려면 더 빠른 방법이 있었을 것이다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B375 (S10-V04)'],
      }),
      53: Object.freeze({
        approvedId: 'ROP1-B375',
        vfs: '어딜 가긴, 어디론가 도망 갔겠지. 저 앞의 방도 있고 비밀통로도 있을지 알게 뭐야!',
        port: '어딜 가긴, 어디론가 도망갔겠지. 저 앞의 방도 있고 비밀통로도 있을지 알게 뭐야!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B375 (S10-V04)'],
      }),

      1: Object.freeze({
        approvedId: 'ROP1-B399',
        vfs: '거친 저항의 흔적인;상처 투성이의 팔이;깨끗한 옷 안에서;빠져나와 있다.',
        port: '거친 저항의 흔적인;상처투성이의 팔이;깨끗한 옷 안에서;빠져나와 있다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B399 (S09-07)'],
      }),

    }),
    'mf/_FILE_M_107': Object.freeze({
      5: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '뭔 소릴 하는거야?',
        port: '뭔 소릴 하는 거야?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),
      22: Object.freeze({
        approvedId: 'ROP1-B366',
        vfs: '}마지막으로 승아의 얼굴을 떠올리고, 끝없는 어둠속으로 빠져 들어갔다.',
        port: '}마지막으로 승아의 얼굴을 떠올리고, 끝없는 어둠 속으로 빠져 들어갔다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B366 (S20-05)'],
      }),
    }),
            'mf/_FILE_M_100': Object.freeze({
      5: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '..그녀가 회사에서 첫번째 자살을 시도한 것은 지난 가을이었습니다.',
        port: '..그녀가 회사에서 첫 번째 자살을 시도한 것은 지난 가을이었습니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      7: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}방 안에 뉴스 캐스터의 목소리가 울려퍼졌다. 늘어난 듯 한 낮은 억양, 노이즈가 잔뜩 낀 음질이 음산한 느낌이다.&',
        port: '}방 안에 뉴스 캐스터의 목소리가 울려퍼졌다. 늘어난 듯한 낮은 억양, 노이즈가 잔뜩 낀 음질이 음산한 느낌이다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      21: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}다들 멍하니 고개를 저었다. 갑자기 들어온 빛 때문에 그 쪽을 제대로 보지 못한 거겠지.&',
        port: '}다들 멍하니 고개를 저었다. 갑자기 들어온 빛 때문에 그쪽을 제대로 보지 못한 거겠지.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      19: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '분명히 중간에 문이 열렸었지. 그 때 저지른 건가..',
        port: '분명히 중간에 문이 열렸었지. 그때 저지른 건가..',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      4: Object.freeze({
        approvedId: 'ROP1-B355',
        vfs: '젠장, 안돼!!',
        port: '젠장, 안 돼!!',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B355 (S09-V03)']],
      }),


      0: Object.freeze({
        approvedId: 'ROP1-B358',
        vfs: '내가 비타민이 부족한 건지 아니면 여기가 캄캄한 건지 누가 말좀 해봐.',
        port: '내가 비타민이 부족한 건지 아니면 여기가 캄캄한 건지 누가 말 좀 해봐.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B358 (S09-V06)']],
      }),

      15: Object.freeze({
        approvedId: 'ROP1-B395',
        vfs: '기괴하게 번진;립스틱 자욱은;창백한 얼굴과;섬뜩한 대구를 이뤘다.',
        port: '기괴하게 번진;립스틱 자국은;창백한 얼굴과;섬뜩한 대구를 이뤘다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B395 (S09-03)'],
      }),

      25: Object.freeze({
        approvedId: 'ROP1-B398',
        vfs: '}방안은 칠흑처럼 어두웠다.&',
        port: '}방 안은 칠흑처럼 어두웠다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B398 (S09-06)'],
      }),

      8: Object.freeze({
        approvedId: 'ROP1-B408',
        vfs: '직장으로 복귀한 지 1개월만에 김모양은 다시 자살을 시도했습니다.',
        port: '직장으로 복귀한 지 1개월 만에 김모양은 다시 자살을 시도했습니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B408 (S20-V02)'],
      }),

    }),
            'mf/_FILE_M_15': Object.freeze({
      77: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}벽 안에 파인 부분이 있어 살펴보았지만 아무 것도 없었다.&',
        port: '}벽 안에 파인 부분이 있어 살펴보았지만 아무것도 없었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      18: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '불을 켤 스위치같은 건 없나?',
        port: '불을 켤 스위치 같은 건 없나?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),
      13: Object.freeze({
        approvedId: 'ROP1-B351',
        vfs: '}발목이 조금 아프긴 했지만, 천정은 다행히 생각보다 높지 않았다.&',
        port: '}발목이 조금 아프긴 했지만, 천장은 다행히 생각보다 높지 않았다.&',
        evidence: ["src/packs/rop1/domain/patches/dialogue-overlay.js","Approved ROP1-B351 (S09-03)"],
      }),


      41: Object.freeze({
        approvedId: 'ROP1-B353',
        vfs: '}남은 곳은 이 구멍 뿐..;구멍에 손가락을 넣어 보았다.&',
        port: '}남은 곳은 이 구멍뿐..;구멍에 손가락을 넣어 보았다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B353 (S09-V01)']],
      }),

    }),
    'mf/_FILE_M_14': Object.freeze({
      2: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}먼지 쌓인 기계장치는 전원이 꺼진 듯 하다.&',
        port: '}먼지 쌓인 기계장치는 전원이 꺼진 듯하다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),
      4: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '이 돌조각을 구멍 아래로 떨어뜨려 보죠. 그럼 대강 높이나 바닥의 상태를 알 수 있을 듯 합니다.',
        port: '이 돌조각을 구멍 아래로 떨어뜨려 보죠. 그럼 대강 높이나 바닥의 상태를 알 수 있을 듯합니다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),
      27: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}벽에서 떨어져 나온 듯 한 작은 조각이다.&',
        port: '}벽에서 떨어져 나온 듯한 작은 조각이다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),
    }),
    'mf/_FILE_M_17': Object.freeze({
      67: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '가스다. 아무래도 가스를 튼 듯 해..!',
        port: '가스다. 아무래도 가스를 튼 듯해..!',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),
      75: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}무언가 붙였다 떼어낸 듯 한 자국이 남아 있다.&',
        port: '}무언가 붙였다 떼어낸 듯한 자국이 남아 있다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),
      47: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}가스가 나오면서 문이 잠겨진 듯 하다..!&',
        port: '}가스가 나오면서 문이 잠겨진 듯하다..!&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),
    }),
            'mf/_FILE_M_113': Object.freeze({
      8: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '이쯤해서 자네들이 이 곳에 온 이유도 알고 싶은데, 괜찮겠지?',
        port: '이쯤해서 자네들이 이곳에 온 이유도 알고 싶은데, 괜찮겠지?',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      10: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}그 날 이후, 지금까지 고통을 잊고 살아가고자 오랜 시간이 걸렸다.&',
        port: '}그날 이후, 지금까지 고통을 잊고 살아가고자 오랜 시간이 걸렸다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      15: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}그 동안 많은 사람들에게 이 이야기를 했지만, 도의적인 책임을 묻는 냉담한 반응만이 돌아왔을 뿐이었다.&',
        port: '}그동안 많은 사람들에게 이 이야기를 했지만, 도의적인 책임을 묻는 냉담한 반응만이 돌아왔을 뿐이었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      22: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '됐어. 어차피 자네같은 사람의 사연이래봐야 변변찮은 것이겠지.',
        port: '됐어. 어차피 자네 같은 사람의 사연이래봐야 변변찮은 것이겠지.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),

      40: Object.freeze({
        approvedId: 'ROP1-B352',
        vfs: '고가 브랜드샵의 명함이지. 다희씨의 이름이 적힌.',
        port: '고가 브랜드숍의 명함이지. 다희씨의 이름이 적힌.',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B352 (S09-04)']],
      }),

    }),
    'mf/_FILE_M_08': Object.freeze({
      21: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}아무 것도 없다.&',
        port: '}아무것도 없다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),
    }),
    'mf/_FILE_M_11': Object.freeze({
      12: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}아무 것도 없다.&',
        port: '}아무것도 없다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      15: Object.freeze({
        approvedId: 'ROP1-B357',
        vfs: '}낡은 소파의 시트를 들어보고, 밑도 살펴보았으나 별 다른 건 찾을 수 없었다.&',
        port: '}낡은 소파의 시트를 들어보고, 밑도 살펴보았으나 별다른 건 찾을 수 없었다.&',
        evidence: [['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B357 (S09-V05)']],
      }),

    }),
        'mf/_FILE_M_27': Object.freeze({
      28: Object.freeze({
        approvedId: 'ROP1-B322',
        vfs: '비닐 뭉치같은 게 들어있는데요.',
        port: '비닐 뭉치 같은 게 들어있는데요.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B322 (S20-08)'],
      }),
    }),
        'i/RDI6_touch': Object.freeze({
      47: Object.freeze({
        approvedId: 'ROP1-B294 + ROP1-B321',
        vfs: '}2회차 이후;[기능]&;진상을 밝히고 이 곳에서 빠져나갈 수 있게 되었다.;바뀐 대화 내용과 새로 등장하는 키워드에 유념하며 진행하자.;[불러오기]에 [2회차 재시작] 항목이 추가되었다.',
        port: '}2회차 이후;[기능]&;진상을 밝히고 이곳에서 빠져나갈 수 있게 되었다.;바뀐 대화 내용과 새로 등장하는 키워드에 유념하며 진행하자.;[불러오기]에 [2회차 재도전] 항목이 추가되었다.',
        evidence: [['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B294 (S19-04)'], ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B321 (S20-07)']],
      }),

      6: Object.freeze({
        approvedId: 'ROP1-B311',
        vfs: '}아이템 사용;[기능]&;아이템을 사용한다. b로 메뉴를 연 뒤 인벤토리를 열어 아이템을 고른 뒤 사용을 선택한다.;커서를 되돌리려면 단축아이콘 d. 인벤토리의 아이템 순서대로 커서를 전환할때는 단축아이콘 e.',
        port: '}아이템 사용;[기능]&;아이템을 사용한다. b로 메뉴를 연 뒤 인벤토리를 열어 아이템을 고른 뒤 사용을 선택한다.;커서를 되돌리려면 단축아이콘 d. 인벤토리의 아이템 순서대로 커서를 전환할 때는 단축아이콘 e.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B311 (S12-02)'],
      }),

      62: Object.freeze({
        approvedId: 'ROP1-B311',
        vfs: '}불침번 증언3;[4층 침대방5]&;은영씨는 불침번을 서며 이야기하던 나와 승아. 그리고 나와 강민씨에게 조용히 해 줄것을 부탁했다고 증언했다.',
        port: '}불침번 증언3;[4층 침대방5]&;은영씨는 불침번을 서며 이야기하던 나와 승아. 그리고 나와 강민씨에게 조용히 해 줄 것을 부탁했다고 증언했다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B311 (S12-02)'],
      }),

      17: Object.freeze({
        approvedId: 'ROP1-B301 + ROP1-B320 + ROP1-B338 + ROP1-B390',
        vfs: '}주환이 온 이유;[5층 창고]&;주환씨는 흥신소에서 여러가지 질나쁜 일을 해 온 듯 하다. 갖은 증거자료들이 시신 옆의 서류뭉치에 쌓여있었다.',
        port: '}주환이 온 이유;[5층 창고]&;주환씨는 흥신소에서 여러 가지 질 나쁜 일을 해 온 듯하다. 갖은 증거자료들이 시신 옆의 서류 뭉치에 쌓여있었다.',
        evidence: [['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B301 (S20-02)'], ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B320 (S20-06)'], ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B338 (S12-02)'], ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B390 (S12-04)']],
      }),

      49: Object.freeze({
        approvedId: 'ROP1-B301',
        vfs: '}선택지;[기능]&;여러가지 행동 중 하나를 골라 진행한다. 선택 대기 중에는 b나 단축아이콘 f g를 눌러 캐릭터와 키워드를 참고할 수 있다.;신중하게 선택하자.',
        port: '}선택지;[기능]&;여러 가지 행동 중 하나를 골라 진행한다. 선택 대기 중에는 b나 단축아이콘 f g를 눌러 캐릭터와 키워드를 참고할 수 있다.;신중하게 선택하자.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B301 (S20-02)'],
      }),

      45: Object.freeze({
        approvedId: 'ROP1-B310 + ROP1-B389',
        vfs: '}열쇠 찾기;[2층 샤워장]&;2층 샤워장을 빠져 나갈 열쇠를 찾아보자.;지금까지의 전개를 보면 지나온 장소 어딘가에 숨겨져 있지 않을까 하는 생각이 든다.',
        port: '}열쇠 찾기;[2층 샤워실]&;2층 샤워실을 빠져나갈 열쇠를 찾아보자.;지금까지의 전개를 보면 지나온 장소 어딘가에 숨겨져 있지 않을까 하는 생각이 든다.',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B310 (S12-01)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B389 (S12-03)'],
        ],
      }),

      48: Object.freeze({
        approvedId: 'ROP1-B310 + ROP1-B320',
        vfs: '}불청객;[5층 시작의관]&;초대받지 않고 왔다는 남자는 자신을 경찰이라고 밝혔다. 다리를 다친 그는 나를 행동대원 겸 조수로 삼으려는 듯 하다.',
        port: '}불청객;[5층 시작의 관]&;초대받지 않고 왔다는 남자는 자신을 경찰이라고 밝혔다. 다리를 다친 그는 나를 행동대원 겸 조수로 삼으려는 듯하다.',
        evidence: [['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B310 (S12-01)'], ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B320 (S20-06)']],
      }),

      68: Object.freeze({
        approvedId: 'ROP1-B310',
        vfs: '}회전하는 방;[3층 작은방]&;원형 방에 있는 스위치를 누르자 액자의 방에서 다른 방을 지나쳐 스피커가 달린 방 쪽으로 회전했다. 다시 누르니 액자의 방 쪽으로 돌아왔다.',
        port: '}회전하는 방;[3층 회전하는방]&;원형 방에 있는 스위치를 누르자 액자의 방에서 다른 방을 지나쳐 스피커가 달린 방 쪽으로 회전했다. 다시 누르니 액자의 방 쪽으로 돌아왔다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B310 (S12-01)'],
      }),

      69: Object.freeze({
        approvedId: 'ROP1-B307 + ROP1-B310 + ROP1-B336',
        vfs: '}벽의 긁힌자국;[3층 작은방]&;작은 원형 공간의 벽에는 천정에서부터 종아리 아랫쪽 정도의 높이까지 심하게 긁힌 자국들이 있다. 그 아래로는 깨끗하다.',
        port: '}벽의 긁힌 자국;[3층 회전하는방]&;작은 원형 공간의 벽에는 천장에서부터 종아리 아래쪽 정도의 높이까지 심하게 긁힌 자국들이 있다. 그 아래로는 깨끗하다.',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B307 (S20-V03)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B310 (S12-01)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B336 (S11-V01)'],
        ],
      }),

      64: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B389 + ROP1-B391',
        vfs: '}지애의 비밀;[4층 침대방5]&;무열씨는 지애씨가 알콜중독이었을 것으로 추리했다. 의사 일도 오래 전에 그만 두었을 것이라 단언하는데..',
        port: '}지애의 비밀;[4층 침대방5]&;무열씨는 지애씨가 알코올중독이었을 것으로 추리했다. 의사 일도 오래전에 그만두었을 것이라 단언하는데..',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B318 (S20-04)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B389 (S12-03)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B391 (S12-V01)'],
        ],
      }),

      8: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B388',
        vfs: '}미니맵 확인;[기능]&;게임 화면에서 a를 누르면 진행중인 층의 미니맵을 확인할 수 있다.;단 한번이라도 가 본 방만 표시되며 가 보지 못한 곳은 표시되지 않는다.',
        port: '}미니맵 확인;[기능]&;게임 화면에서 a를 누르면 진행 중인 층의 미니맵을 확인할 수 있다.;단 한 번이라도 가 본 방만 표시되며 가 보지 못한 곳은 표시되지 않는다.',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B319 (S20-05)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B388 (S12-02)'],
        ],
      }),

      42: Object.freeze({
        approvedId: 'ROP1-B319 + ROP1-B336',
        vfs: '}두사람의 죽음;[3층 수수께끼의방]&;액자의 방에서 돌아간 작은 방에 휘말린 은영씨와 강민씨. 수수께끼의 방에서 다시 발견한 둘은 내려앉은 천정에 깔려 사망한 것으로 보인다.',
        port: '}두 사람의 죽음;[3층 수수께끼의방]&;액자의 방에서 돌아간 작은 방에 휘말린 은영씨와 강민씨. 수수께끼의 방에서 다시 발견한 둘은 내려앉은 천장에 깔려 사망한 것으로 보인다.',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B319 (S20-05)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B336 (S11-V01)'],
        ],
      }),

      14: Object.freeze({
        approvedId: 'ROP1-B336',
        vfs: '}낙서뒤 단어;[5층 병실]&;타일의 낙서를 지우자 [갈증 속에 길이 있다]는 메시지가 나타났다. 이 방에서 [갈증]과 관련된 것은 무엇일까?',
        port: '}낙서 뒤 단어;[5층 병실]&;타일의 낙서를 지우자 [갈증 속에 길이 있다]는 메시지가 나타났다. 이 방에서 [갈증]과 관련된 것은 무엇일까?',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B336 (S11-V01)'],
      }),

      9: Object.freeze({
        approvedId: 'ROP1-B337',
        vfs: '}통곡의 의미;[5층 사무실]&;메모에서 발견한 [통곡]. 한의학에서 통곡은 인체의 가장 아래부분을 뜻한다. 방바닥의 이곳저곳이나 가려진 부분을 조사해보자.',
        port: '}통곡의 의미;[5층 사무실]&;메모에서 발견한 [통곡]. 한의학에서 통곡은 인체의 가장 아랫부분을 뜻한다. 방바닥의 이곳저곳이나 가려진 부분을 조사해보자.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B337 (S12-01)'],
      }),

      1: Object.freeze({
        approvedId: 'ROP1-B338',
        vfs: '}각자의 사연;[5층 시작의 관]&;떳떳하지 못한 일들에 대해 알고있다는 협박장을 받았다. 거기서 이곳으로 [초대]를 해 찾아왔다가 원인불명의 기절을 했다.',
        port: '}각자의 사연;[5층 시작의 관]&;떳떳하지 못한 일들에 대해 알고 있다는 협박장을 받았다. 거기서 이곳으로 [초대]를 해 찾아왔다가 원인불명의 기절을 했다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B338 (S12-02)'],
      }),

      16: Object.freeze({
        approvedId: 'ROP1-B338',
        vfs: '}주환의 죽음;[5층 창고]&;병실에서 열린 문을 밀고 억지로 들어가려다 방안으로 끌려들어간 주환씨. 뒤늦게 문을 열고 들어가보니 얼굴을 알아볼 수 없게 가격당해 사망해 있었다.',
        port: '}주환의 죽음;[5층 창고]&;병실에서 열린 문을 밀고 억지로 들어가려다 방 안으로 끌려들어간 주환씨. 뒤늦게 문을 열고 들어가보니 얼굴을 알아볼 수 없게 가격당해 사망해 있었다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B338 (S12-02)'],
      }),

      22: Object.freeze({
        approvedId: 'ROP1-B338',
        vfs: '}다희의 죽음;[5층 창고안쪽]&;불꺼진 방 안에서 라디오 방송이 나오고 갑자기 문이 여닫힌 뒤 목이 부러져 즉사한 채로 발견되었다.',
        port: '}다희의 죽음;[5층 창고안쪽]&;불 꺼진 방 안에서 라디오 방송이 나오고 갑자기 문이 여닫힌 뒤 목이 부러져 즉사한 채로 발견되었다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B338 (S12-02)'],
      }),

      66: Object.freeze({
        approvedId: 'ROP1-B339',
        vfs: '}다희의 명함;[3층 쪽방]&;다희씨의 이름이 박힌 고가 브랜드샵의 명함. 나와 승아가 갇혔던 백화점의 동일 층 지점에서 근무했었다.;무열씨는 우리에게 서로가 모르는 공통점이 있을지 모른다는데..',
        port: '}다희의 명함;[3층 쪽방]&;다희씨의 이름이 박힌 고가 브랜드숍의 명함. 나와 승아가 갇혔던 백화점의 동일 층 지점에서 근무했었다.;무열씨는 우리에게 서로가 모르는 공통점이 있을지 모른다는데..',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B339 (S12-V01)'],
      }),

      5: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}문을 열 방법;[5층 시작의 관]&;상자 안에서 얻은 핀으로 잠긴 문을 열 수 있을 듯 하다. 하지만 익숙하지 않은 사람이 하기는 힘들다. 잘 할만한 사람에게 부탁해보는 게 좋겠다.',
        port: '}문을 열 방법;[5층 시작의 관]&;상자 안에서 얻은 핀으로 잠긴 문을 열 수 있을 듯하다. 하지만 익숙하지 않은 사람이 하기는 힘들다. 잘 할만한 사람에게 부탁해보는 게 좋겠다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      43: Object.freeze({
        approvedId: 'ROP1-B320',
        vfs: '}의문의 시체;[3층 어항의방]&;정체를 알 수 없는 거구의 남자가 주검이 되어 쓰러져 있다. 우리 일행은 아닌 듯 한데.. 그렇다면 범인이나 공범이 아닐까?',
        port: '}의문의 시체;[3층 어항의방]&;정체를 알 수 없는 거구의 남자가 주검이 되어 쓰러져 있다. 우리 일행은 아닌 듯한데.. 그렇다면 범인이나 공범이 아닐까?',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B320 (S20-06)'],
      }),

      74: Object.freeze({
        approvedId: 'ROP1-B320 + ROP1-B388',
        vfs: '}범인의 경로;[2층 유리장의방]&;범인은 우리가 샤워실에 머물러 있는 사이에 좁은 방의 일방통행 문을 이용해 복도쪽으로 도주한 듯 하다.',
        port: '}범인의 경로;[2층 유리장의방]&;범인은 우리가 샤워실에 머물러 있는 사이에 좁은 방의 일방통행 문을 이용해 복도 쪽으로 도주한 듯하다.',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B320 (S20-06)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B388 (S12-02)'],
        ],
      }),

      75: Object.freeze({
        approvedId: 'ROP1-B320 + ROP1-B366 + ROP1-B388',
        vfs: '}벽의 글자;[1층 자동문의방]&;벽에는 [지나온 어둠속으로 돌아가라 - 검은 물 밑으로] 라고 쓰여 있었다. [지나온 어둠]은 2층을 말하는 듯 한데 [검은 물 밑으로]는 무엇일까?',
        port: '}벽의 글자;[1층 자동문의방]&;벽에는 [지나온 어둠 속으로 돌아가라 - 검은 물 밑으로]라고 쓰여 있었다. [지나온 어둠]은 2층을 말하는 듯한데 [검은 물 밑으로]는 무엇일까?',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B320 (S20-06)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B366 (S20-05)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B388 (S12-02)'],
        ]
      }),

      39: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}큰 거울의 방;[3층 거울의방]&;다른 방보다 찬 공기가 차 있고 한 쪽 벽에 커다란 거울이 붙어 있다. 거울은 지저분하고 손자국 등이 어지럽게 찍혀 있다. ',
        port: '}큰 거울의 방;[3층 거울의방]&;다른 방보다 찬 공기가 차 있고 한쪽 벽에 커다란 거울이 붙어 있다. 거울은 지저분하고 손자국 등이 어지럽게 찍혀 있다. ',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      0: Object.freeze({
        approvedId: 'ROP1-B321',
        vfs: '}의문의 초대;[5층 시작의 관]&;나와 승아의 [그 일]에 대해 비난하며 협박하는 편지가 왔었다. 가만히 있을 수 없었던 나와 승아는 해명을 위해 이 곳에 찾아왔다.',
        port: '}의문의 초대;[5층 시작의 관]&;나와 승아의 [그 일]에 대해 비난하며 협박하는 편지가 왔었다. 가만히 있을 수 없었던 나와 승아는 해명을 위해 이곳에 찾아왔다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B321 (S20-07)'],
      }),

      27: Object.freeze({
        approvedId: 'ROP1-B263 + ROP1-B322 + ROP1-B338',
        vfs: '}벽틈의 열쇠;[5층 창고안쪽]&;끌어낸 캐비닛과 벽 사이에서 열쇠를 발견했. 손이 닿지 않아 무언가 건질 만한 장대같은 게 필요한데.. 방안에서 찾아볼 수 있지 않을까?',
        port: '}벽틈의 열쇠;[5층 창고안쪽]&;끌어낸 캐비닛과 벽 사이에서 열쇠를 발견했다. 손이 닿지 않아 무언가 건질 만한 장대 같은 게 필요한데.. 방 안에서 찾아볼 수 있지 않을까?',
        evidence: [['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B263 (S11-V01)'], ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B322 (S20-08)'], ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B338 (S12-02)']],
      }),
      50: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '}주환의 근황;[5층 복도]&;주환씨는 지난 몇달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다.',
        port: '}주환의 근황;[5층 복도]&;주환씨는 지난 몇 달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
      21: Object.freeze({
        approvedId: 'ROP1-B371',
        vfs: '}스위치 고정;[5층 창고]&;장치에 막대를 꽂아 내리는데까진 되었지만 손을 떼면 자동으로 오프되어 버린다. 가진 것 중에 스위치를 지탱할만한 무언가가 없을까?',
        port: '}스위치 고정;[5층 창고]&;장치에 막대를 꽂아 내리는 데까진 되었지만 손을 떼면 자동으로 오프되어 버린다. 가진 것 중에 스위치를 지탱할만한 무언가가 없을까?',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B371 (S20-V04)'],
      }),
      30: Object.freeze({
        approvedId: 'ROP1-B371',
        vfs: '}그날의 사건;[4층 침대방4]&;[그 일]때 승아를 구하다 한 아이를 놓치고 말았다. 직접 사인은 후송된 병원에서의 의료사고였지만 죄책감은 오래 남아 괴로운 시간을 보내야 했다.',
        port: '}그날의 사건;[4층 침대방4]&;[그 일] 때 승아를 구하다 한 아이를 놓치고 말았다. 직접 사인은 후송된 병원에서의 의료사고였지만 죄책감은 오래 남아 괴로운 시간을 보내야 했다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B371 (S20-V04)'],
      }),
      70: Object.freeze({
        approvedId: 'ROP1-B371',
        vfs: '}의문의 시체;[3층 어항의방]&;주환씨와 유사한 최후를 맞은 안면훼손의 시체가 발견되었다. 무열씨는 범인[들]중의 하나일 것으로 추측하는데..',
        port: '}의문의 시체;[3층 어항의방]&;주환씨와 유사한 최후를 맞은 안면훼손의 시체가 발견되었다. 무열씨는 범인[들] 중의 하나일 것으로 추측하는데..',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B371 (S20-V04)'],
      }),

      34: Object.freeze({
        approvedId: 'ROP1-B388',
        vfs: '}소원수리 양식;[4층 계단]&;소원수리 용지의 뒷면에 [취침전 점호를 다시 실시하라]고 쓰여 있었다.;선호씨는 무엇을 알고 있는 듯 [다섯번째 침상]이라고 말하는데..',
        port: '}소원수리 양식;[4층 계단]&;소원수리 용지의 뒷면에 [취침 전 점호를 다시 실시하라]고 쓰여 있었다.;선호씨는 무엇을 알고 있는 듯 [다섯번째 침상]이라고 말하는데..',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B388 (S12-02)'],
      }),

      51: Object.freeze({
        approvedId: 'ROP1-B388',
        vfs: '}미심쩍은 부분;[5층 창고]&;덩치 크고 힘센 주환을 둔기를 사용해 살해하는 수고를 한 이유는 무엇일까? 계획적 납치에도 어긋난데다 타격이 안면에만 집중된 점도 이상하다.',
        port: '}미심쩍은 부분;[5층 창고]&;덩치 크고 힘센 주환을 둔기를 사용해 살해하는 수고를 한 이유는 무엇일까? 계획적 납치에도 어긋난 데다 타격이 안면에만 집중된 점도 이상하다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B388 (S12-02)'],
      }),

      65: Object.freeze({
        approvedId: 'ROP1-B263 + ROP1-B389',
        vfs: '}영어 이니셜;[4층 계단]&;화이트 보드에 알파벳 SY라고 적혀 있다. 웬지 중요한 느낌이 들어 적어놓긴 했지만 [웬지 중요하다]는 게 뭔지 나조차도 아리까리한데..?',
        port: '}영어 이니셜;[4층 계단]&;화이트보드에 알파벳 SY라고 적혀 있다. 왠지 중요한 느낌이 들어 적어놓긴 했지만 [왠지 중요하다]는 게 뭔지 나조차도 아리까리한데..?',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B263 (S11-V01)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B389 (S12-03)'],
        ],
      }),

      31: Object.freeze({
        approvedId: 'ROP1-B390',
        vfs: '}지애의 죽음;[4층 침대방5]&;4층에서 하룻밤을 지낸 다음날 알코올 냄새로 가득한 방 안에서 목이 졸린 채 발견되었다.',
        port: '}지애의 죽음;[4층 침대방5]&;4층에서 하룻밤을 지낸 다음 날 알코올 냄새로 가득한 방 안에서 목이 졸린 채 발견되었다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B390 (S12-04)'],
      }),

      56: Object.freeze({
        approvedId: 'ROP1-B390',
        vfs: '}수상한 선호;[4층 침대방3]&;위험한 장소에서 단독행동을 하고 사람들이 부르는 소리도 듣지 못했다는 선호씨의 행동은 수상하기 짝이 없다.',
        port: '}수상한 선호;[4층 침대방3]&;위험한 장소에서 단독 행동을 하고 사람들이 부르는 소리도 듣지 못했다는 선호씨의 행동은 수상하기 짝이 없다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B390 (S12-04)'],
      }),

      23: Object.freeze({
        approvedId: 'ROP1-B396',
        vfs: '}품안의 쪽지2;[5층 창고안쪽]&;숨진 다희씨의 가슴께에서 음이라고 쓰인 작은 쪽지와 명함 몇 장이 나왔다.',
        port: '}품안의 쪽지2;[5층 창고안쪽]&;숨진 다희씨의 가슴께에서 [음]이라고 쓰인 작은 쪽지와 명함 몇 장이 나왔다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B396 (S09-04)'],
      }),
    }),
    'i/RDI1': Object.freeze({
      1: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '}종극&;범인의 손 안에서 농락당하고 말았다.;두번째 도전부터는 새로운 가능성이 많으니 반드시 승리하도록 하자!',
        port: '}종극&;범인의 손 안에서 농락당하고 말았다.;두 번째 도전부터는 새로운 가능성이 많으니 반드시 승리하도록 하자!',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B319 (S20-05)'],
      }),

      10: Object.freeze({
        approvedId: 'ROP1-B337 + ROP1-B338',
        vfs: '}오발탄&;격양될수록 마음을 가라앉히고 냉정하게 생각해야 한다.;지켜야 할 사람을 상처입히는 격양된 감정의 끝.',
        port: '}오발탄&;격앙될수록 마음을 가라앉히고 냉정하게 생각해야 한다.;지켜야 할 사람을 상처 입히는 격앙된 감정의 끝.',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B337 (S12-01)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B338 (S12-02)'],
        ],
      }),

      7: Object.freeze({
        approvedId: 'ROP1-B338 + ROP1-B339',
        vfs: '}불신의 끝&;가장 신뢰해야 할 상대에게 믿음을 주지 못해선 안된다.',
        port: '}불신의 끝&;가장 신뢰해야 할 상대에게 믿음을 주지 못해선 안 된다.',
        outlineVfs: '신뢰가 없는 팀웍',
        outlinePort: '신뢰가 없는 팀워크',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B338 (S12-02)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B339 (S12-V01)'],
        ],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B339',
        vfs: '깨어진 팀웍',
        port: '깨어진 팀워크',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B339 (S12-V01)'],
      }),

      12: Object.freeze({
        approvedId: 'ROP1-B345',
        vfs: '}때늦은 후회&;당신이 헛된 시간낭비를 하는 동안 조용히 죽어갔을 그녀.;최후의 순간 그녀는 무슨 생각을 했을까?',
        port: '}때늦은 후회&;당신이 헛된 시간 낭비를 하는 동안 조용히 죽어갔을 그녀.;최후의 순간 그녀는 무슨 생각을 했을까?',
        outlineVfs: '헛된 시간낭비',
        outlinePort: '헛된 시간 낭비',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B345 (S17-V02)'],
      }),
    }),
    'i/RDI0': Object.freeze({
      16: Object.freeze({
        approvedId: 'ROP1-B334 + ROP1-B335',
        vfs: '쇠막대를 분해하고 남은 상자',
        port: '쇠막대를 꺼내고 남은 상자',
        nameVfs: '빈상자',
        namePort: '빈 상자',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B334 (S11-R30-02)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B335 (S11-R30-03)'],
        ],
      }),

      6: Object.freeze({
        approvedId: 'ROP1-B335',
        vfs: '초바른 장갑',
        port: '초 바른 장갑',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B335 (S11-R30-03)'],
      }),

      7: Object.freeze({
        approvedId: 'ROP1-B335',
        vfs: '오래되어 이빠진 톱',
        port: '오래되어 이 빠진 톱',
        nameVfs: '이빠진 톱',
        namePort: '이 빠진 톱',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B335 (S11-R30-03)'],
      }),

      11: Object.freeze({
        approvedId: 'ROP1-B335',
        vfs: '치약바른 칫솔',
        port: '치약 바른 칫솔',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B335 (S11-R30-03)'],
      }),

      67: Object.freeze({
        approvedId: 'ROP1-B335',
        vfs: '약간 파손된 칩. 붉은빛깔이 돈다.',
        port: '약간 파손된 칩. 붉은 빛깔이 돈다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B335 (S11-R30-03)'],
      }),

      68: Object.freeze({
        approvedId: 'ROP1-B335',
        vfs: '약간 파손된 칩. 푸른빛깔이 돈다.',
        port: '약간 파손된 칩. 푸른 빛깔이 돈다.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B335 (S11-R30-03)'],
      }),

      48: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B372',
        vfs: '리모콘을 꺼내고 남은 비닐뭉치',
        port: '리모컨을 꺼내고 남은 비닐 뭉치',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B318 (S20-04)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B372 (S20-V05)'],
        ]
      }),
      49: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '리모콘',
        port: '리모컨',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),
      50: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '리모콘',
        port: '리모컨',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),
      47: Object.freeze({
        approvedId: 'ROP1-B372',
        vfs: '비닐뭉치',
        port: '비닐 뭉치',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B372 (S20-V05)'],
      }),
    }),
    'i/RDI5': Object.freeze({
      11: Object.freeze({
        approvedId: 'ROP1-B336',
        vfs: '건설사주의 둘째딸. 매스컴에도 자주 오르내렸음.',
        port: '건설사주의 둘째 딸. 매스컴에도 자주 오르내렸음.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B336 (S11-V01)'],
      }),

      12: Object.freeze({
        approvedId: 'ROP1-B336',
        vfs: '작은 방 안에서 내려온 천정에 깔려 사망.',
        port: '작은 방 안에서 내려온 천장에 깔려 사망.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B336 (S11-V01)'],
      }),

      22: Object.freeze({
        approvedId: 'ROP1-B336',
        vfs: '작은 방 안에서 내려온 천정에 깔려 사망.',
        port: '작은 방 안에서 내려온 천장에 깔려 사망.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B336 (S11-V01)'],
      }),

      17: Object.freeze({
        approvedId: 'ROP1-B318 + ROP1-B372',
        vfs: '알콜냄새 나는 방 안에서 목이 졸려 질식사.',
        port: '알코올 냄새 나는 방 안에서 목이 졸려 질식사.',
        evidence: [
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B318 (S20-04)'],
          ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B372 (S20-V05)'],
        ]
      }),
      18: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '질식사. 알콜 중독자였을 가능성 있음.',
        port: '질식사. 알코올 중독자였을 가능성 있음.',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B318 (S20-04)'],
      }),
    }),
    't/_T_M_TOUCH': Object.freeze({
      8: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '흩어진 블럭을 순서대로 배열하라',
        port: '흩어진 블록을 순서대로 배열하라',
        evidence: ['src/packs/rop1/domain/minigames/constants.js', 'Approved ROP1-B318 (S20-04)'],
      }),
      9: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '화면터치:블럭이동;확인:완료',
        port: '화면터치:블록이동;확인:완료',
        evidence: ['src/packs/rop1/domain/minigames/constants.js', 'Approved ROP1-B318 (S20-04)'],
      }),
      18: Object.freeze({
        approvedId: 'ROP1-B318',
        vfs: '도어락 해제',
        port: '도어록 해제',
        evidence: ['src/packs/rop1/domain/minigames/constants.js', 'Approved ROP1-B318 (S20-04)'],
      }),
      16: Object.freeze({
        approvedId: 'ROP1-B319',
        vfs: '세자리 숫자로 된 암호를 입력하라',
        port: '세 자리 숫자로 된 암호를 입력하라',
        evidence: ['src/packs/rop1/domain/minigames/constants.js', 'Approved ROP1-B319 (S20-05)'],
      }),
    }),
    't/RTGM': Object.freeze({
      5: Object.freeze({
        approvedId: 'ROP1-B335',
        vfs: '빈슬롯',
        port: '빈 슬롯',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B335 (S11-R30-03)'],
      }),
      0: Object.freeze({
        approvedId: 'ROP1-B381',
        vfs: '게임복귀',
        port: '게임 복귀',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B381 (S08-02)'],
      }),
      3: Object.freeze({
        approvedId: 'ROP1-B381',
        vfs: '게임종료',
        port: '게임 종료',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B381 (S08-02)'],
      }),
      6: Object.freeze({
        approvedId: 'ROP1-B381',
        vfs: '아이템가방',
        port: '아이템 가방',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B381 (S08-02)'],
      }),
      29: Object.freeze({
        approvedId: 'ROP1-B381',
        vfs: '저장중',
        port: '저장 중',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B381 (S08-02)'],
      }),
      30: Object.freeze({
        approvedId: 'ROP1-B381',
        vfs: '저장완료',
        port: '저장 완료',
        evidence: ['src/packs/rop1/domain/patches/catalog-overlay.js', 'Approved ROP1-B381 (S08-02)'],
      }),
    }),
    'mf/_FILE_M_34': Object.freeze({
      1: Object.freeze({
        approvedId: 'ROP1-B362',
        vfs: '}돌아가려고 했지만, 어느 새 문이 사라져 있었다.&',
        port: '}돌아가려고 했지만, 어느새 문이 사라져 있었다.&',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B362 (S20-01)'],
      }),
    }),
    'mf/_FILE_M_115': Object.freeze({
      16: Object.freeze({
        approvedId: 'ROP1-B364',
        vfs: '}승아의 비명 소리다. 저쪽 방에 무슨 일이 생기고 있는게 분명하다.',
        port: '}승아의 비명 소리다. 저쪽 방에 무슨 일이 생기고 있는 게 분명하다.',
        evidence: ['src/packs/rop1/domain/patches/dialogue-overlay.js', 'Approved ROP1-B364 (S20-03)'],
      }),
    }),
    // t/_T_L is served verbatim (no approved overrides declared).
  }),
});

export const INLINE_BANK_OVERRIDES = Object.freeze({
  1: Object.freeze({
    't/RTH_TOUCH': Object.freeze({
      3: Object.freeze({
        approvedId: 'ROP1-B348',
        vfs: '게임진행방식',
        port: '게임 진행 방식',
        evidence: ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B348 (S08-R32-01)'],
      }),
      9: Object.freeze({
        approvedId: 'ROP1-B22 + ROP1-B254 + ROP1-B327 + ROP1-B348 + ROP1-B382',
        vfs: '\\아이콘1번째$: 일반/아이템커서변경;\\아이콘2번째$: 인벤토리 순서대로 아이템커서 변경;\\아이콘3번째$: 인물파일파일;\\아이콘4번째$: 키워드파일;\\아이콘5번째$: 게임저장;\\맵터치$:커서 이동/선택/조사/사용;\\MAP아이콘$: 미니맵보기;\\MENU아이콘$: 메뉴열기',
        port: '\\아이콘 1번째$: 일반/아이템커서변경;\\아이콘 2번째$: 인벤토리 순서대로 아이템커서 변경;\\아이콘 3번째$: 인물 파일;\\아이콘 4번째$: 키워드 파일;\\아이콘 5번째$: 게임 저장;\\맵터치$: 커서 이동/선택/조사/사용;\\MAP 아이콘$: 미니맵 보기;\\MENU 아이콘$: 메뉴 열기',
        evidence: [
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B22 (S08-02)'],
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B254 (S08-Y03)'],
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B327 (S08-01)'],
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B348 (S08-R32-01)'],
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B382 (S08-03)'],
        ],
      }),
      12: Object.freeze({
        approvedId: 'ROP1-B24 + ROP1-B254 + ROP1-B313',
        vfs: '멀티태스킹 지원 단말기에서는 통화 중  또는 멀티태스킹 KET 구동 시 어플리케이션이 일시 정지되지 않을 수 있습니다.',
        port: '멀티태스킹 지원 단말기에서는 통화 중 또는 멀티태스킹 KEY 구동 시 애플리케이션이 일시 정지되지 않을 수 있습니다.',
        evidence: [
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B24 (S08-R3-02)'],
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B254 (S08-Y03)'],
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B313 (S08-01)'],
        ],
      }),
      13: Object.freeze({
        approvedId: 'ROP1-B241',
        vfs: '홈페이지 :;www.eamobile;.co.kr;이메일 :;surpport@eamobile.co.kr;전화 :;02-559-8787',
        port: '이메일 :;nostalgic9ine@gmail.com',
        evidence: ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B241 (S20-V01)'],
      }),
      10: Object.freeze({
        approvedId: 'ROP1-B288',
        vfs: '인벤토리에서 아이템을 선택하고 확인키를 누르면,;\\사용/조합/분해/전달$을 할 수 있습니다.;-\\사용$: 주인공 캐릭터가 아이템을 사용.;-\\조합$: 두 개의 아이템을 합쳐서 다른 아이템을 만들 수 있습니다.;-\\분해$: 하나의 아이템을 여러개의 아이템으로 분해합니다.;-\\전달$: 다른 사람이 아이템을 사용할 수 있게 합니다. 전달한 캐릭터의 이름이 화면 상단에 표시됩니다.',
        port: '인벤토리에서 아이템을 선택하고 확인키를 누르면,;\\사용/조합/분해/전달$을 할 수 있습니다.;-\\사용$: 주인공 캐릭터가 아이템을 사용.;-\\조합$: 두 개의 아이템을 합쳐서 다른 아이템을 만들 수 있습니다.;-\\분해$: 하나의 아이템을 여러 개의 아이템으로 분해합니다.;-\\전달$: 다른 사람이 아이템을 사용할 수 있게 합니다. 전달한 캐릭터의 이름이 화면 상단에 표시됩니다.',
        evidence: ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B288 (S08-02)'],
      }),
      15: Object.freeze({
        approvedId: 'ROP1-B254 + ROP1-B288 + ROP1-B348',
        vfs: '핸드폰 번호 변경 시 복제 방지 인증의 오류로 게임 실행이 불가할 수 있습니다.;게임 중 강제종료를 하시면 세이브 데이터의 손실 등 여러가지 문제가 발생 할 수 있습니다.',
        port: '핸드폰 번호 변경 시 복제 방지 인증의 오류로 게임 실행이 불가할 수 있습니다.;게임 중 강제 종료를 하시면 세이브 데이터의 손실 등 여러 가지 문제가 발생할 수 있습니다.',
        evidence: [
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B254 (S08-Y03)'],
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B288 (S08-02)'],
          ['src/packs/rop1/domain/patches/help-overlay.js', 'Approved ROP1-B348 (S08-R32-01)'],
        ],
      }),
    }),
  }),
});

/** Provenance for the *non*-data records the JSON also pins (image containers in sprites.json) is
 *  folded into `claims`; this is the declared set of data records that no served JSON carries. */
export const DEAD_DATA = Object.freeze({
  1: {
    '(vfs-name-catalog)': 'bc909d54: the original filename catalog; consumed at extract time to name the other 521 records (scripts/lib/vfs.js parseCatalog), never at runtime',
    't/RTH': 'non-touch help bank; the native loads t/RTH_TOUCH (guest strings) and the port serves that one (src/resources/native-help-text.js)',
    't/_T_M': 'legacy key-pad minigame strings; the native loads t/_T_M_TOUCH (guest strings), carried by minigames.json',
    't/_T_MD': 'in-game patch-note text (수정사항); no guest string names it',
    't/_T_R': 'paid full-version registration prompts (정보료/통화료); no guest string names it, network purchase flow is out of scope',
    'i/RDI6': 'non-touch character catalog; preserved as catalogs.json sources.6.alternate, the native serves i/RDI6_touch (ItemData_loadItemData)',
  },
  2: {
    '(vfs-name-catalog)': 'bc909d54: the original filename catalog (extract-time naming of the other 1110 records), never read at runtime',
  },
  3: {
    '(vfs-name-catalog)': 'bc909d54: the original filename catalog (extract-time naming of the other 1410 records), never read at runtime',
  },
});

/* ---- content layers: the served JSON carries the whole VFS record, not just its hash ---- */

/** catalogs.json: pack 1 rows tile the record exactly ([u16 size][bytes] x rowCount, every byte
 *  consumed); packs 2/3 hold the raw row bytes, whose concatenation IS the record. */
export function checkCatalogBytes(pack, F) {
  const S = `pack${pack.n}.catalogs`;
  const cat = pack.json.catalogs;
  let groups = 0;
  let rows = 0;
  for (const [k, g] of Object.entries(cat.groups)) {
    const src = pack.n === 1 ? cat.sources[k] : { recordIndex: g.recordIndex };
    const rec = pack.manifest.records[src.recordIndex];
    if (!rec) { F.fail(S, `group ${k}: no VFS record ${src.recordIndex}`); continue; }
    groups += 1;
    if (pack.n === 1) {
      let at = 0;
      for (const row of g.rows) {
        if (row.byteOffset !== at) F.fail(S, `group ${k} row ${row.id}: offset ${row.byteOffset} != ${at}`);
        at += 2 + row.size;
        rows += 1;
      }
      if (at !== rec.size || g.rowCount !== g.rows.length) F.fail(S, `group ${k} (${rec.name}): rows tile ${at} of ${rec.size} B, rowCount ${g.rowCount}/${g.rows.length}`);
    } else {
      const parts = [];
      for (const row of g.rows) { const h = Buffer.from(row.hex, 'hex'); const len = Buffer.alloc(2); len.writeUInt16LE(h.length); parts.push(len, h); rows += 1; }
      const bytes = Buffer.concat(parts);
      if (sha256(bytes) !== rec.sha256) F.fail(S, `group ${k} (${rec.name}): row bytes do not reassemble the VFS record`);
    }
  }
  return { groups, rows };
}

/** Every served text bank (linked-text, minigame strings, RTGM) equals the decoded VFS record. */
export function checkTextLayers(pack, F) {
  const S = `pack${pack.n}.text`;
  const banks = []; // [recordName, [strings]]
  const lt = pack.json['linked-text'];
  if (pack.n === 1) {
    banks.push(['t/_T_L', lt.banks.load.entries.map((e) => e.text)], ['t/_T_S', lt.banks.credits.entries.map((e) => e.text)]);
    banks.push(['t/RTGM', pack.json.catalogs.rtgm.entries.map((e) => e.text)]);
  } else {
    for (const [name, b] of Object.entries(lt.banks)) banks.push([name, b.entries.map((e) => e.text)]);
  }
  if (pack.json.minigames) banks.push([pack.json.minigames.source.name, pack.json.minigames.entries.map((e) => e.text)]);
  let strings = 0;
  for (const [name, texts] of banks) {
    const rec = pack.recs.get(name);
    if (!rec) { F.fail(S, `${name}: no VFS record`); continue; }
    const decoded = decodeLinkedBank(refRecord(pack, rec));
    if (!decoded || decoded.length !== texts.length || decoded.some((t, i) => t !== texts[i])) F.fail(S, `${name}: served strings differ from the decoded VFS record`);
    strings += texts.length;
  }
  return { banks: banks.length, strings };
}

/** font.json (pack 1) / font-glyphs.json (packs 2, 3): the glyph payload tables carry the VFS font
 *  records' own bytes (ASCII table verbatim; HNF header-stripped payload hashes equal). */
export function checkFonts(pack, F) {
  const S = `pack${pack.n}.font`;
  const f = pack.n === 1 ? pack.json.font : pack.json['font-glyphs'];
  if (f.unicodeKeys.length !== 2350 || f.koreanBytes.length !== 51700 || f.asciiBytes.length !== 1045) F.fail(S, `glyph table shape ${f.unicodeKeys.length}/${f.koreanBytes.length}/${f.asciiBytes.length} != 2350/51700/1045`);
  const asciiName = { 1: 't/RFTE', 2: 't/HFE', 3: 't/HFE' }[pack.n];
  const rec = pack.recs.get(asciiName);
  const raw = refRecord(pack, rec);
  const payload = pack.n === 1 ? raw : raw.subarray(6);
  if (payload.length !== f.asciiBytes.length || payload.some((b, i) => b !== f.asciiBytes[i])) F.fail(S, `asciiBytes differ from ${asciiName}`);
  if (pack.n > 1) {
    const src = pack.json['font-glyphs'].source;
    for (const [k, name] of [['hfe', 't/HFE'], ['hfk', 't/HFK'], ['hit', 't/HIT'], ['hct', 't/HCT']]) {
      const r = pack.recs.get(name);
      const t = pack.json.font.tables[name];
      const bytes = refRecord(pack, r);
      const body = t.payloadLen !== undefined ? bytes.subarray(bytes.length - t.payloadLen) : bytes;
      if (sha256(body) !== src[k].sha256) F.fail(S, `font-glyphs.json source.${k} sha256 is not the payload of ${name}`);
    }
  }
  return { ascii: f.asciiBytes.length, hangul: f.unicodeKeys.length };
}

/* ------------------------------------------------------------------ D. native names -------- */

/** Source-path noise from the build (`das/androidService.cpp`, `i/include`...): never resources. */
const NATIVE_NOISE = /\.(cpp|c|S|asm|h)$|^(__rating\/%s|i\/(include|includeMTX|libgcc|midas)|s\/(audio|graphics|io))$/;

export function checkNative(pack, F, zipCache) {
  const S = `pack${pack.n}.native`;
  const apkPath = join(pack.root, pack.def.apk);
  if (!existsSync(apkPath)) return { skipped: `${pack.def.apk} not present` };
  const zip = zipCache.get(apkPath) ?? readZip(apkPath);
  zipCache.set(apkPath, zip);
  const guest = zip.read(`assets/guest/libroomofprey${pack.n}.arm32`);
  if (!guest) { F.fail(S, 'APK has no assets/guest/libroomofprey<N>.arm32'); return { skipped: 'no guest ELF' }; }
  const elf = parseElf(guest);
  const names = [...pack.recs.keys()];
  const strings = nativeNameStrings(guest).filter((s) => !NATIVE_NOISE.test(s));
  const referenced = new Map(); // record name -> first matching stem
  const stemHits = new Map(strings.map((s) => [s, 0]));
  for (const nm of names) {
    for (const st of strings) {
      if (stemMatches(st, nm)) {
        stemHits.set(st, stemHits.get(st) + 1);
        if (!referenced.has(nm)) referenced.set(nm, st);
      }
    }
  }
  const unreferencedRecords = names.filter((nm) => !referenced.has(nm));
  const absentStems = strings.filter((s) => stemHits.get(s) === 0 && !s.includes('%s'));
  const declaredRec = NATIVE_UNREFERENCED[pack.n];
  const declaredAbs = NATIVE_ABSENT[pack.n];
  for (const nm of unreferencedRecords) if (!(nm in declaredRec)) F.fail(S, `VFS record ${nm} is referenced by no native string and is not declared dead`);
  for (const nm of Object.keys(declaredRec)) if (!unreferencedRecords.includes(nm)) F.fail(S, `declared native-unreferenced ${nm} is now referenced (or gone): update NATIVE_UNREFERENCED`);
  for (const st of absentStems) if (!(st in declaredAbs)) F.fail(S, `native string ${st} names no VFS record and is not declared native-absent`);
  for (const [st, d] of Object.entries(declaredAbs)) {
    if (!absentStems.includes(st)) { F.fail(S, `declared native-absent ${st} now matches a record (or is gone): update NATIVE_ABSENT`); continue; }
    const users = nativeStringUsers(elf, st);
    if (users.join() !== [...d.functions].sort().join()) F.fail(S, `native-absent ${st}: guest functions ${users.join(',')} != declared ${d.functions.join(',')}`);
  }
  return {
    guestBytes: guest.length, stems: strings.length, vfsNames: names.length, referenced: referenced.size,
    unreferencedRecords, absentStems, referencedBy: referenced, elf, zip,
  };
}

/** VFS records no directory-qualified guest string names. The guest also carries a bare file-name
 *  table (the VFS catalog copy), so a bare name proves nothing; a record with no `dir/NAME[...]`
 *  string cannot be built by the loader (no bare `s/`, `c/`, `p/`, `t/` prefix strings exist). */
const list = (names, reason) => Object.fromEntries(names.map((n) => [n, reason]));
const seq = (prefix, from, to, width = 2, suffix = '') => Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${String(from + i).padStart(width, '0')}${suffix}`);
export const NATIVE_UNREFERENCED = Object.freeze({
  1: {
    ...list(['c/RPT', 'c/_IMG_C_POINT', 'p/SKL', 'p/_C'], 'image record no guest string names; nothing in the port names it either'),
    ...list(seq('s/', 0, 18), '19 small icons (s/00 27x19, s/01..18 22x22) no guest string names; nothing in the port names them'),
    ...list(['t/RTH', 't/_T_M', 't/_T_MD', 't/_T_R'], 'non-touch / legacy / patch-note / paid-registration text; the guest names only the _TOUCH and linked banks'),
  },
  2: list(['i/IMG_BIG_GRADE_12', 'i/IMG_MARK', 'i/IMG_SKL', 'p/SKL'], 'image record no guest string names (age-rating variant / operator-skin leftovers)'),
  3: {
    ...list(['i/IMG_BIG_GRADE_12', 'i/IMG_EC', 'i/IMG_SKTLOGO', 's/SPR_EC_0'], 'legacy image/sprite no guest string names (rating variant, operator logo, EC splash)'),
    ...list(['icon/36.png', 'icon/48.png', 'icon/72.png', 'icon/icon.png', 'icon_full/128.png', 'icon_full/144.png', 'icon_full/184.png', 'icon_full/32.png', 'icon_full/36.png', 'icon_full/48.png', 'icon_full/64.png', 'icon_full/72.png'], 'Android launcher icons carried inside the VFS; the guest never loads them'),
    't/T_HELP': 'desktop help bank; the guest loads t/T_HELP_Android (HelpMenu_loadRes)',
  },
});

/** Guest strings that name nothing in the VFS: the ORIGINAL cannot load them either. `functions` are
 *  the guest routines whose literal pools hold the string (verified from the ELF on every run). */
export const NATIVE_ABSENT = Object.freeze({
  1: {},
  2: {
    'ic/IMG_EFF_': { functions: ['EventMgr_loadImage'], reason: 'op38 loadImage effect branch: the VFS has no ic/IMG_EFF_NN record, the original loads nothing there' },
    's/SPR_FGI_': { functions: ['Map_setFgi'], reason: 'foreground-layer sprite: the VFS has fgi/IMG_FGI_00 but no s/SPR_FGI_NN definition' },
  },
  3: {
    'fgi/IMG_FGI_': { functions: ['Map_loadFgi'], reason: 'pack 3 has no fgi/ directory in its VFS: Map_loadFgi loads nothing (src/game/rop3/boot.js: "an unstaged record loads nothing")' },
    's/SPR_FGI_': { functions: ['Map_loadFgi'], reason: 'no s/SPR_FGI_NN definition in the VFS' },
  },
});

/** Records the port serves although no guest string names them (declared so a new one is noticed). */
export const PORT_ONLY = Object.freeze({
  1: {},
  2: {},
  3: {
    'i/IMG_EC': 'src/resources/rop3/sprites.js imageOfDefinition maps the legacy SPR_EC name to it; no data or guest string requests it',
    's/SPR_EC_0': 'paired with i/IMG_EC by the same helper; not requested by any script, map or guest string',
    't/T_HELP': 'served in linked-text.json (all 12 banks are); the guest loads t/T_HELP_Android',
  },
});

/** Decisions for every VFS record the port never requests (no code literal/template, no pairing,
 *  no served JSON that needs it). `native`: 'unreferenced' (guest has no string) or the sorted
 *  guest functions that name the stem (checked against the ELF). */
export const UNCONSUMED_DECISIONS = Object.freeze({
  1: [
    { re: /^(c\/RPT|c\/_IMG_C_POINT|p\/SKL|p\/_C|s\/\d\d)$/, count: 23, cls: 'dead-in-original', native: 'unreferenced', why: 'image records the guest never names and the port never names' },
    { re: /^t\/(RTH|_T_M|_T_MD|_T_R)$/, count: 4, cls: 'dead-in-original', native: 'unreferenced', why: 'non-touch help, legacy key-pad minigame text, patch notes, paid-registration prompts: the guest loads the _TOUCH / linked variants only' },
    { re: /^i\/RDI6$/, count: 1, cls: 'dead-in-original', native: ['ItemData_loadItemData'], why: 'non-touch character catalog; ItemData_loadItemData serves i/RDI6_touch (catalogs.json diagnostics.group6Selection); preserved as sources.6.alternate' },
    { re: /^\(vfs-name-catalog\)$/, count: 1, cls: 'extract-time-only', native: 'unreferenced', why: 'bc909d54: the filename catalog the extractor reads to name the other records' },
  ],
  2: [
    { re: /^(i\/IMG_BIG_GRADE_12|i\/IMG_MARK|i\/IMG_SKL|p\/SKL)$/, count: 4, cls: 'dead-in-original', native: 'unreferenced', why: 'image records the guest never names and the port never names' },
    { re: /^\(vfs-name-catalog\)$/, count: 1, cls: 'extract-time-only', native: 'unreferenced', why: 'bc909d54: the filename catalog the extractor reads to name the other records' },
  ],
  3: [
    { re: /^(i\/IMG_BIG_GRADE_12|i\/IMG_SKTLOGO|icon\/.+\.png|icon_full\/.+\.png)$/, count: 14, cls: 'dead-in-original', native: 'unreferenced', why: 'rating variant, operator logo and Android launcher icons: the guest never names them' },
    { re: /^bgi\/IMG_BGI_$/, count: 1, cls: 'dead-in-original', native: ['Map_loadBgi'], why: 'the bare prefix-named record: Map_loadBgi appends %02d, so only bgi/IMG_BGI_00..02 are ever built' },
    // (was: i/MGR_EVT_NN + s/SPR_EVT_NN native-used-port-unwired x49 — P3-C05 (SB-15)
    // models EventMgr_loadEvtSpr: rop3EvtSprNames in src/game/rop3/state3.js builds both
    // names from a template, so the records are consumed at the template tier.)
    // (was: i/IMG_GAME_GRADE native-used-port-unwired x1 — S07-04 GameInfo splash:
    // GameInfo_Initialize @0x8fd60 wires i/IMG_GAME_GRADE in src/game/rop3/boot.js.)
    // (was: i/IMG_GRA native-used-port-unwired x1 — P3L1 op-75 gradation: EventMgr_loadGradation
    // @0x43988 wires i/IMG_GRA in src/game/rop3/boot.js.)
    // (was: i/IMG_SEETIME_NUM native-used-port-unwired x1 - P3-C07 (SB-16) paints the drawEvtEffSeeTime clock:
    // ROP3_SEETIME_IMAGE in src/render/rop3/effects.js names it.)
    // (was: i/IMG_TITLEBACK + i/MGR_TITLESPR + s/SPR_TITLESPR native-used-port-unwired x3 —
    // P3L1 op-62 room-title banner: GameFrame_loadTitleImg @0x4fbe0 wires them in src/app.js / src/render/rop3/hud.js.)
    // (was: i/MGR_CCTR + s/SPR_CCTR native-used-port-unwired x2 — P3L1 op-74 focus line:
    // EventMgr_loadFocusLine @0x43a48 wires them in src/game/rop3/boot.js.)
    // (was: i/IMG_WON + t/T_NET out-of-scope-network — PB-N2 consumes both:
    // src/render/rop3/netmenu.js names them per NetMenu_init @0x82574; the
    // staged linked-text.json/content.json carry T_NET at the next re-stage.)
    { re: /^(i\/MGR_SV_OK|s\/SPR_SV_OK)$/, count: 2, cls: 'out-of-scope-network', native: ['SurveyQ_loadRes'], why: 'survey questionnaire (network): out of scope for the browser-local port' },
    { re: /^\(vfs-name-catalog\)$/, count: 1, cls: 'extract-time-only', native: 'unreferenced', why: 'bc909d54: the filename catalog the extractor reads to name the other records' },
  ],
});

/* ------------------------------------------------------------------ G. code names --------- */

/** Every string/template literal of src/, with the pack its directory belongs to (0 = shared). */
export function scanSources(root) {
  const base = join(root, 'src');
  const lits = [];
  for (const f of walkFiles(base)) {
    if (!f.endsWith('.js')) continue;
    const m = /(?:^|\/)rop(\d)\//.exec(f);
    const scope = m ? Number(m[1]) : 0;
    for (const l of scanLiterals(readFileSync(join(base, f), 'utf8'))) lits.push({ file: `src/${f}`, scope, ...l });
  }
  return lits;
}

const NAME_PREFIX = /^([a-z_]{1,10})\/[A-Za-z0-9_.\-]*$/;
const NAME_FULL = /^([a-z_]{1,10})\/[A-Za-z0-9_.\-]+$/;
/** Directories of the VFS names of packs 1..3 plus the ones only a native string / code names. */
const KNOWN_DIRS = new Set(['bgi', 'c', 'd', 'fgi', 'i', 'iao', 'ic', 'icon', 'icon_full', 'imb', 'ino', 'mf', 'ms', 'mt', 'o', 'os', 'p', 'po', 's', 'sao', 'snd', 'sno', 't', 'td', 'u']);

/** Literals that look like resource names but are error text / labels / other-pack data. */
const NOT_RESOURCES = /^(?:t\/T_GM\[|s\/SPR_GA_OV (?:action|cell)|td\/T_D_MM page)/;

export function checkCode(pack, lits, allRecs) {
  const names = [...pack.recs.keys()];
  const evidence = new Map(); // record -> { tier, files:Set }
  const mark = (name, tier, file) => {
    const e = evidence.get(name);
    if (!e) evidence.set(name, { tier, files: new Set([file]) });
    else { e.files.add(file); if (tier === 'literal') e.tier = 'literal'; else if (tier === 'template' && e.tier === 'stem') e.tier = 'template'; }
  };
  const unresolved = new Map(); // text -> Set(files)
  const keyed = new Map();
  const templateFamilies = new Map(); // `${stem}…${suffix}` -> { matched:number, files:Set }
  const inScope = (l) => l.scope === 0 || l.scope === pack.n;
  const elsewhere = (value) => [1, 2, 3].some((p) => p !== pack.n && allRecs[p].has(value));
  for (const l of lits) {
    if (!inScope(l)) continue;
    if (l.kind === 'string') {
      if (NOT_RESOURCES.test(l.value) || !NAME_FULL.test(l.value) || !KNOWN_DIRS.has(l.value.split('/')[0])) continue;
      if (l.value.endsWith('.json') || l.value.endsWith('.js') || l.value.endsWith('.png')) { if (!pack.recs.has(l.value)) continue; }
      if (pack.recs.has(l.value)) { mark(l.value, 'literal', l.file); continue; }
      const stemHits = names.filter((nm) => nm.startsWith(l.value) && /^[0-9]+(?:_[0-9A-Za-z]+)*(?:\.\w+)?$/.test(nm.slice(l.value.length)));
      if (stemHits.length) { for (const nm of stemHits) mark(nm, 'stem', l.file); continue; }
      // a bare prefix of the pack's names (e.g. 'snd/S_BG_' ...) or a name that belongs to another pack
      if (names.some((nm) => nm.startsWith(l.value)) || elsewhere(l.value)) continue;
      if (l.scope === 0 && [1, 2, 3].some((p) => allRecs[p].has(l.value) || [...allRecs[p].keys()].some((nm) => nm.startsWith(l.value)))) continue;
      if (!unresolved.has(l.value)) unresolved.set(l.value, new Set());
      unresolved.get(l.value).add(l.file);
    } else {
      if (l.parts.length < 2 || !NAME_PREFIX.test(l.parts[0]) || !KNOWN_DIRS.has(l.parts[0].split('/')[0]) || l.parts[0].endsWith('/') && l.parts[0].length < 3) continue;
      if (NOT_RESOURCES.test(l.parts[0])) continue;
      const fam = `${l.parts[0]}…${l.parts[l.parts.length - 1]}`;
      const numeric = new RegExp(`^${l.parts.map(esc).join('[0-9]+')}$`);
      const hits = names.filter((nm) => numeric.test(nm));
      if (hits.length) {
        for (const nm of hits) mark(nm, 'template', l.file);
        const e = templateFamilies.get(fam) ?? { matched: 0, files: new Set() };
        e.matched = Math.max(e.matched, hits.length); e.files.add(l.file); templateFamilies.set(fam, e);
        continue;
      }
      const alpha = new RegExp(`^${l.parts.map(esc).join('[A-Za-z0-9_]+')}$`);
      const ahits = names.filter((nm) => alpha.test(nm));
      if (ahits.length) { if (!keyed.has(fam)) keyed.set(fam, { matched: ahits.length, files: new Set() }); keyed.get(fam).files.add(l.file); continue; }
      const otherPack = [1, 2, 3].some((p) => p !== pack.n && [...allRecs[p].keys()].some((nm) => alpha.test(nm)));
      if (l.scope === 0 && otherPack) continue;
      if (!unresolved.has(fam)) unresolved.set(fam, new Set());
      unresolved.get(fam).add(l.file);
    }
  }
  return { evidence, unresolved, keyed, templateFamilies };
}

/* ------------------------------------------------------------------ E. references --------- */

/** Requested resources: `kind` decides how a key resolves (see resolveRefs). */
export class Refs {
  constructor() { this.map = new Map(); this.stats = {}; }
  add(kind, name, source) {
    const key = `${kind}|${name}`;
    let e = this.map.get(key);
    if (!e) { e = { kind, name, sources: new Set() }; this.map.set(key, e); }
    if (e.sources.size < 4) e.sources.add(source);
    return e;
  }
  /** image record (all children must resolve to files) */ img(name, source) { return this.add('images', name, source); }
  /** sprite definition (sprites.json entry) */ def(name, source) { return this.add('def', name, source); }
  /** one child of an image record */ child(name, index, source) { return this.add('child', `${name}#${index}`, source); }
  audio(name, source) { return this.add('audio', name, source); }
  place(kind, id, source) { return this.add(kind, String(id), source); }
  stat(key, n = 1) { this.stats[key] = (this.stats[key] ?? 0) + n; }
}

/** Requests the ORIGINAL makes for names its own VFS lacks (so nothing the port could add):
 *  `key` is `${kind}|${name}`; each is pinned with the script site that makes the request. */
export const NATIVE_ABSENT_REQUESTS = Object.freeze({
  // Pack 2 once listed scene 90 chunk 53 (an `i/IMG_EVT_43` request): with the corrected op33 width
  // table that chunk decodes cleanly and no request names a missing record any more.
  1: {},
  2: {},
  3: {},
});

function resolveRefs(pack, refs, mapIds) {
  const problems = [];
  const sprites = new Set(pack.json.sprites.sprites.map((s) => s.name));
  const fileOk = new Map();
  const exists = (file) => { if (!fileOk.has(file)) fileOk.set(file, existsSync(file)); return fileOk.get(file); };
  const imageOk = (id) => { const im = pack.images.get(id); return !!im && exists(imageFile(pack, im)); };
  let resolved = 0;
  for (const [key, e] of refs.map) {
    let why = null;
    if (e.kind === 'images') {
      const rec = pack.recs.get(e.name);
      if (!rec) why = 'no such VFS record';
      else if (rec.kind !== 'images') why = `record is kind ${rec.kind}, not images`;
      else if (!(rec.imageIds ?? []).length) why = 'image record without children';
      else { const bad = rec.imageIds.find((id) => !imageOk(id)); if (bad) why = `child ${bad} has no file`; }
    } else if (e.kind === 'child') {
      const [name, idx] = e.name.split('#');
      const rec = pack.recs.get(name);
      const id = rec?.imageIds?.[Number(idx)];
      if (!rec) why = 'no such VFS record';
      else if (!id) why = `record has only ${(rec.imageIds ?? []).length} children`;
      else if (!imageOk(id)) why = 'child has no file';
    } else if (e.kind === 'record') {
      if (!pack.recs.has(e.name)) why = 'no such VFS record';
    } else if (e.kind === 'def') {
      if (!pack.recs.has(e.name)) why = 'no such VFS record';
      else if (!sprites.has(e.name)) why = 'record exists but sprites.json does not serve it';
    } else if (e.kind === 'audio') {
      const a = pack.audio.get(e.name);
      if (!a) why = 'no manifest audio entry';
      else if (!exists(audioFile(pack, a))) why = 'audio file missing';
    } else if (e.kind === 'map' || e.kind === 'scene' || e.kind === 'room') {
      if (!mapIds[e.kind].has(Number(e.name))) why = `no such ${e.kind}`;
    } else if (e.kind === 'range') {
      const [lo, hi, n] = e.name.split(':').map(Number);
      if (!(n >= lo && n <= hi)) why = `value ${n} outside ${lo}..${hi}`;
    } else why = `unknown kind ${e.kind}`;
    if (why) problems.push({ key, why, sources: [...e.sources] });
    else resolved += 1;
  }
  return { problems, resolved };
}

/** Walk every node of a parsed condition chunk (branches included). */
function walkCond(nodes, fn) {
  for (const node of nodes) {
    if (node.kind === 'branch') for (const b of node.branches) walkCond(b, fn);
    else fn(node);
  }
}

/* ---- pack 1 ---- */
async function collectPack1(pack, R, mods) {
  const { decodeFunctionChunk, parseConditionChunk } = mods.script;
  const { resolveInitialBg } = mods.maps1;
  const { minimapAddress } = mods.minimap;
  const maps = pack.json.maps.maps;
  const mapIds = new Set(maps.map((m) => m.id));
  const bg = (id, src) => R.img(`mt/_IMG_M_${pad2(id)}`, src);
  const bgm = (id, src) => R.audio(PACKS[1].audio.bgm(id), src);
  const sfx = (id, src) => R.audio(PACKS[1].audio.sfx(id), src);
  for (const m of maps) {
    const where = `maps.json map ${m.id} (${m.path})`;
    bgm(m.musicId, `${where} musicId`);
    bg(resolveInitialBg(m.imageId).raw, `${where} imageId ${m.imageId}`);
    for (const s of m.sprites) { R.def(`os/_SPR_ANI_${pad2(s.resourceId)}`, `${where} sprite`); R.img(`o/_IMG_ANI_${pad2(s.resourceId)}`, `${where} sprite`); }
    for (const id of m.spriteResources) { R.def(`os/_SPR_ANI_${pad2(id)}`, `${where} spriteResources`); R.img(`o/_IMG_ANI_${pad2(id)}`, `${where} spriteResources`); }
    for (const id of m.imageResources) R.img(`o/_IMG_ANI_${pad2(id)}`, `${where} imageResources`);
    for (const group of Object.values(m.objects)) for (const o of group) R.add('range', `0:${Math.max(0, m.imageResources.length - 1)}:${o.resourceIndex}`, `${where} object resourceIndex`);
    for (const d of m.doors) R.add('range', `0:${Math.max(0, m.imageResources.length - 1)}:${d.resourceIndex}`, `${where} door resourceIndex`);
    const addr = minimapAddress(m.id);
    if (addr) { for (const nm of [`s/RCF${addr.floor}`]) R.def(nm, `minimap floor of map ${m.id}`); for (const nm of [`s/RMF${addr.floor}`, `p/RMFL${addr.floor}`]) R.img(nm, `minimap floor of map ${m.id}`); }
  }
  R.def('s/RCNO', 'minimap'); R.img('s/RMNO', 'minimap');
  const fcount = (m) => m.functions.chunks.length;
  for (const m of maps) {
    for (const ch of m.functions.chunks) {
      R.stat('func chunks');
      for (const ins of decodeFunctionChunk(hexBytes(ch.hex), { mapId: m.id, chunkId: ch.id })) {
        const o = ins.operands;
        const at = `map ${m.id} F${ch.id}@${ins.byteOffset}`;
        R.stat('func ops');
        switch (ins.opcode) {
          case 15: R.stat('op15 effect sprite'); R.def(`s/RCES${o[0]}`, at); if (o[0] === 0) R.img('s/RMES0', at); break;
          case 17: R.stat('op17 u/RPE'); R.img(`u/RPE${o[0]}`, at); break;
          case 26: R.stat('op26 map image'); bg(o[0], at); break;
          case 35: { R.stat('op35 portrait'); const face = o[0] % 10; if (face !== 0) { R.def(`s/RCC${face}`, at); R.img(`s/RMC${face}`, at); } break; }
          case 36: R.stat('op36 u/RPU closeup'); R.img(`u/RPU${o[0]}`, at); break;
          case 52: R.stat('op52 SFX'); sfx(o[0], at); break;
          case 25: R.stat('op25 map transition'); R.place('map', o[0], at); break;
          case 19: R.stat('op19 minigame'); R.add('range', `0:6:${s8(o[0])}`, at); break;
          case 18: R.stat('op18 gameover'); R.add('range', `0:17:${s8(o[0])}`, at); break;
          case 54: R.stat('op54 ending unlock'); R.add('range', `0:17:${o[0]}`, at); break;
          default: break;
        }
      }
    }
    for (const ch of m.conditions.chunks) {
      if (ch.length === 0) continue;
      R.stat('cond chunks');
      walkCond(parseConditionChunk(hexBytes(ch.hex), fcount(m), { mapId: m.id, chunkId: ch.id }), (node) => {
        const at = `map ${m.id} C${ch.id}@${node.byteOffset}`;
        if (node.code === 1) { R.stat('cond1 BGM'); bgm(node.operands[0], at); } else if (node.code === 4) { R.stat('cond4 map image'); bg(node.operands[1], at); }
      });
    }
  }
  return { mapIds: { map: mapIds, scene: new Set(), room: new Set() } };
}

/* ---- sprite definitions: paired image container + part child range (F) ---- */

/** Pairing exceptions the port's own call sites prove (file:literal evidence is asserted below). */
export const PAIR_OVERRIDES = Object.freeze({
  3: {
    's/SPR_P_CUR_1': { images: ['i/MGR_P_CUR_0'], evidence: ["src/packs/rop3/adapters/boot.js", "'i/MGR_P_CUR_0'"] },
    's/SPR_CH_09': { images: ['i/MGR_CH_03'], evidence: ['src/packs/rop3/presentation/render/faces.js', 'face === 9 ? 3'] },
    's/SPR_CH_10': { images: ['i/MGR_CH_04'], evidence: ['src/packs/rop3/presentation/render/faces.js', 'face === 10 ? 4'] },
  },
});
/** Definitions the port can never request: the loader remaps the id first. */
export const NEVER_REQUESTED_DEFS = Object.freeze({
  3: {},
});

/** Pair rule per pack: definition record name -> candidate image record names. */
function pairOf(pack, name, mods) {
  const ov = PAIR_OVERRIDES[pack.n]?.[name];
  if (ov) return ov.images;
  if (pack.n === 1) {
    if (name.startsWith('os/_SPR_ANI_')) return [`o/_IMG_ANI_${name.slice('os/_SPR_ANI_'.length)}`];
    if (name.startsWith('c/_SPR_C_')) return [`c/_IMG_C_${name.slice('c/_SPR_C_'.length)}`];
    if (name.startsWith('s/_SPR_M_')) return [`i/_IMG_M_${name.slice('s/_SPR_M_'.length)}`];
    if (name === 's/REC0') return ['s/REM0'];
    if (name === 's/REC1') return ['s/REM1', 's/REM2'];
    const m = /^s\/RC(\w+)$/.exec(name);
    if (m) return [`s/RM${m[1]}`];
    return [];
  }
  const fn = pack.n === 2 ? mods.sprites2.imageOfDefinition : mods.sprites3.imageOfDefinition;
  const img = fn(name);
  return img ? [img] : [];
}

/** Parse every sprite definition (pack grammar) -> { drawable parts, max child } ; check pairing. */
export function checkSpritePairing(pack, F, mods) {
  const S = `pack${pack.n}.pairing`;
  const analysis = new Map(); // def name -> { maxChild, parts, images:[...], exactEof }
  const problems = [];
  for (const sp of pack.json.sprites.sprites) {
    let maxChild = -1;
    let parts = 0;
    let exact = true;
    if (pack.n === 1) {
      for (const sq of sp.parsed.sequences) for (const fr of sq.frames) for (const d of fr.directions) for (const p of d.parts) { parts += 1; maxChild = Math.max(maxChild, p.image); }
    } else {
      if (sp.kind !== 'definition') continue;
      const parse = pack.n === 2 ? mods.sprite2.parseSpriteRecord : mods.sprites3.parseSpriteRecord3;
      const rec = parse(hexBytes(sp.payloadHex), sp.name);
      exact = rec.exactEof;
      for (const a of rec.actions) for (const d of a.dirs) for (const c of d.cells) for (const p of c.parts) if (!p.skip) { parts += 1; maxChild = Math.max(maxChild, p.child); }
    }
    analysis.set(sp.name, { maxChild, parts, images: pairOf(pack, sp.name, mods), exact });
  }
  let paired = 0;
  let noDrawable = 0;
  let childChecked = 0;
  const never = NEVER_REQUESTED_DEFS[pack.n] ?? {};
  for (const [name, a] of analysis) {
    if (!a.exact) problems.push(`${name}: definition does not parse to exact EOF`);
    if (a.maxChild < 0) { noDrawable += 1; continue; }
    if (name in never) continue;
    const kids = a.images.map((nm) => pack.recs.get(nm)).filter(Boolean).map((r) => r.imageIds?.length ?? 0);
    if (!a.images.length) { problems.push(`${name}: no paired image rule (max child ${a.maxChild})`); continue; }
    if (!kids.length) { problems.push(`${name}: paired image ${a.images.join(' / ')} is not a VFS record (max child ${a.maxChild})`); continue; }
    paired += 1;
    childChecked += 1;
    if (a.maxChild >= Math.max(...kids)) problems.push(`${name}: part child ${a.maxChild} but ${a.images.join(' / ')} holds ${Math.max(...kids)} children`);
  }
  for (const p of problems) F.fail(S, p);
  return { definitions: analysis.size, paired, noDrawable, childChecked, problems, analysis };
}

/* ---- pack 2 ---- */
async function collectPack2(pack, R, mods, sprites) {
  const { decodeRoP2Function } = mods.scenario2;
  const { parseRoP2ConditionChunk } = mods.cond2;
  const { ROP2_GEOMETRY } = mods.opcode2;
  const { spritePair } = mods.sprites2;
  const { overlayResourceNames } = mods.room2;
  const { SLOT_ART } = mods.contract2;
  const rooms = pack.json.maps.maps;
  const scenes = pack.json.maps.scenes;
  const ids = { map: new Set(), room: new Set(rooms.map((r) => r.id)), scene: new Set(scenes.map((s) => s.id)) };
  const bgm = (id, src) => R.audio(PACKS[2].audio.bgm(id), src);
  const sfx = (id, src) => R.audio(PACKS[2].audio.sfx(id), src);
  const bg = (id, src) => R.img(`mt/IMG_M_${pad2(id)}`, src);
  const spriteRefs = (id, src) => {
    const pair = spritePair(id);
    R.def(pair.definition, src);
    if ((sprites.get(pair.definition)?.maxChild ?? 0) >= 0) R.img(pair.image, src);
  };
  for (const room of rooms) {
    const where = `maps.json room ${room.id} (${room.path})`;
    bgm(room.musicId, `${where} musicId`);
    bg(room.imageId, `${where} imageId`);
    for (const sp of room.sprites) spriteRefs(sp.resourceId, `${where} sprite`);
    for (const id of room.spriteResources) spriteRefs(id, `${where} spriteResources`);
    for (const group of Object.values(room.objects)) {
      for (const o of group) {
        const names = overlayResourceNames(o, room.imageResources);
        if (names) { R.def(names.definition, `${where} overlay`); R.img(names.container, `${where} overlay`); } else R.stat('overlay placements skipped (id 0 / not in pool)');
      }
    }
  }
  for (let slot = 0; slot < SLOT_ART.length; slot += 1) {
    const a = SLOT_ART[slot];
    const src = `minigame slot ${slot} (src/game/rop2/minigames/contract.js SLOT_ART)`;
    R.img(a.bg, src);
    for (const nm of [a.extras.timerStrip, a.extras.spriteAtlas, a.extras.gbm]) if (nm) R.img(nm, src);
    if (a.extras.sprite) R.def(a.extras.sprite, src);
  }
  for (const sc of scenes) {
    const where = `scene ${sc.id} (${sc.path})`;
    R.place('room', sc.header.scene, `${where} header.scene`);
    bg(sc.header.scene & 0xff, `${where} backdrop = header.scene`);
    if (sc.header.music !== 255) bgm(sc.header.music, `${where} header.music`); else R.stat('scene music 255 (silent)');
    const fcount = sc.functions.chunks.length;
    for (const ch of sc.functions.chunks) {
      R.stat('func chunks');
      for (const ins of decodeRoP2Function(ch.hex, { mapId: sc.id, chunkId: ch.id })) {
        const o = ins.operands;
        const at = `scene ${sc.id} F${ch.id}@${ins.byteOffset}`;
        R.stat('func ops');
        const evt = (id) => { R.img(`i/IMG_EVT_${pad2(id)}`, at); R.def(`s/SPR_EVT_${pad2(id)}`, at); };
        switch (ins.opcode) {
          case 13: R.stat('op13 loadEvtSpr'); evt(s8(o[0])); break;
          case 14: R.stat('op14 loadEvtSpr x2'); evt(s8(o[0])); evt(s8(o[4])); break;
          case 15: R.stat('op15 gameover'); R.add('range', `0:29:${(s8(o[0]) % 100) & 0xff}`, at); break;
          case 20: {
            R.stat('op20 minigame');
            R.add('range', `0:9:${s8(o[0])}`, at);
            if (s8(o[1]) !== -1) R.img(`imb/IMG_MB_${pad2(s8(o[1]))}`, at);
            break;
          }
          case 25: if (o[0] !== 0) { R.stat('op25 sky'); R.img('i/IMG_SKY_0', at); R.img('i/IMG_SKY_1', at); } break;
          case 38: R.stat('op38 loadImage'); if (o[0] !== 0) R.img(`ic/IMG_CU_${pad2(o[0])}`, at); break; // EventMgr_loadImage names ic/IMG_CU_%02d (guest literal pool)
          case 39: { R.stat('op39 face'); const f = s8(o[0]) % 10; if (f >= 0) { R.def(`s/SPR_CH_${pad2(f)}`, at); R.img(`i/IMG_CH_${pad2(f)}`, at); } break; }
          case 46: R.stat('op46 scene transition'); R.place('scene', o[0], at); break;
          case 47: R.stat('op47 map image'); bg(s8(o[0]), at); break;
          case 66: { R.stat('op66 BGM'); const id = s8(o[0]); if (id >= 0 && id !== 100) bgm(id, at); break; }
          case 67: { R.stat('op67 SFX'); const id = s8(o[0]); if (id >= 0) sfx(id, at); break; }
          default: break;
        }
      }
    }
    for (const ch of sc.conditions.chunks) {
      if (ch.length === 0) continue;
      R.stat('cond chunks');
      parseRoP2ConditionChunk(hexBytes(ch.hex), fcount, { mapId: sc.id, chunkId: ch.id }, ROP2_GEOMETRY);
    }
  }
  return { ids };
}

/* ---- pack 3 ---- */
async function collectPack3(pack, R, mods, sprites) {
  const { decodeRoP3FunctionChunk, ROP3_GEOMETRY } = mods.opcode3;
  const { parseRoP3ConditionChunk, flattenCondNodes } = mods.cond3;
  const { spritePair, particleTriple, bgiRecordName, rop3IsSecondSetRoom } = mods.sprites3;
  const { overlayResourceNames3 } = mods.room3;
  const { rop3FaceResourceNames, rop3RealCharImgIdx } = mods.faces3;
  const rooms = pack.json.maps.maps;
  const scenes = pack.json.maps.scenes;
  const ids = { map: new Set(), room: new Set(rooms.map((r) => r.id)), scene: new Set(scenes.map((s) => s.id)) };
  const bgm = (id, src) => R.audio(PACKS[3].audio.bgm(id), src);
  const sfx = (id, src) => R.audio(PACKS[3].audio.sfx(id), src);
  const bg = (id, src) => R.img(`mt/IMG_M_${pad2(id)}`, src);
  const spriteRefs = (id, src, secondSet = false) => {
    const pair = spritePair(id, { secondSet });
    R.def(pair.definition, src);
    if ((sprites.get(pair.definition)?.maxChild ?? 0) >= 0) R.img(pair.image, src);
  };
  for (const room of rooms) {
    const where = `maps.json room ${room.id} (${room.path})`;
    bg(room.imageId, `${where} imageId`);
    // [P3-C09] Objects_loadObject @0x847a4 / @0x848b8: +230 once in a second-set room (Map_isSecondSetFile @0x726a4)
    const second = rop3IsSecondSetRoom(room.id);
    for (const sp of room.sprites) spriteRefs(sp.resourceId, `${where} sprite`, second);
    for (const id of room.spriteResources) spriteRefs(id, `${where} spriteResources`, second);
    for (const group of Object.values(room.objects)) {
      for (const o of group) {
        const names = overlayResourceNames3(o, room.imageResources);
        if (names) { R.def(names.definition, `${where} overlay`); R.img(names.container, `${where} overlay`); } else R.stat('overlay placements skipped (id 0 / not in pool)');
      }
    }
  }
  const { artRecord, popArtRecord, MGR_TIMER_RECORD, PRESS_SPRITE_RECORD, BATTLE_RECORD, imbRecord } = mods.contract3;
  for (let slot = 0; slot <= 15; slot += 1) {
    const src = `minigame slot ${slot} (src/game/rop3/minigames/contract.js)`;
    R.img(artRecord(slot), src);
    if ([2, 3, 6, 7, 8, 9].includes(slot)) R.img(MGR_TIMER_RECORD, src);
    if (slot >= 6 && slot <= 9) R.def(PRESS_SPRITE_RECORD, src);
  }
  R.img(popArtRecord(), 'minigame popup art'); R.img(BATTLE_RECORD, 'battle art (op46/47)');
  for (const sc of scenes) {
    const where = `scene ${sc.id} (${sc.path})`;
    R.place('room', sc.header.room, `${where} header.room`);
    bg(s8(sc.header.b6), `${where} backdrop = s8(header.b6)`);
    if (sc.header.music !== 255) bgm(sc.header.music, `${where} header.music`); else R.stat('scene music 255 (silent)');
    const fcount = sc.functions.chunks.length;
    for (const ch of sc.functions.chunks) {
      R.stat('func chunks');
      for (const ins of decodeRoP3FunctionChunk(ch.hex, { mapId: sc.id, chunkId: ch.id })) {
        const o = ins.operands;
        const at = `scene ${sc.id} F${ch.id}@${ins.byteOffset}`;
        R.stat('func ops');
        const evt = (id) => { R.img(`i/MGR_EVT_${pad2(id)}`, at); R.def(`s/SPR_EVT_${pad2(id)}`, at); };
        switch (ins.opcode) {
          case 16: R.stat('op16 loadEvtSpr'); evt(s8(o[0])); break;
          case 17: R.stat('op17 loadEvtSpr x2'); evt(s8(o[0])); evt(s8(o[4])); break;
          case 18: R.stat('op18 gameover'); R.add('range', `0:29:${o[0] % 100}`, at); break;
          case 23: {
            R.stat('op23 minigame');
            R.add('range', `0:15:${s8(o[0])}`, at);
            const imb = imbRecord(s8(o[1]));
            if (imb) R.img(imb, at);
            break;
          }
          case 49: case 50: {
            R.stat(`op${ins.opcode} face`);
            const face = rop3RealCharImgIdx(o[0]);
            if (face >= 0 && face <= 11) { const nm = rop3FaceResourceNames(face); R.def(nm.sprite, at); R.img(nm.images, at); }
            break;
          }
          case 52: case 53: R.stat('op52/53 loadCloseImage'); R.img(`ic/IMG_CU_${pad2(o[0])}`, at); break; // EventMgr_loadCloseImage names ic/IMG_CU_%02d
          case 61: R.stat('op61 scene transition'); R.place('scene', o[0], at); break;
          case 91: { R.stat('op91 BGM'); const id = s8(o[0]); if (id >= 0 && id !== 100) bgm(id, at); break; }
          case 92: { R.stat('op92 SFX'); const id = s8(o[0]); if (id >= 0) sfx(id, at); break; }
          default: break;
        }
      }
    }
    for (const ch of sc.conditions.chunks) {
      if (ch.length === 0) continue;
      R.stat('cond chunks');
      for (const node of flattenCondNodes(parseRoP3ConditionChunk(hexBytes(ch.hex), fcount, { mapId: sc.id, chunkId: ch.id }, ROP3_GEOMETRY))) {
        if (node.kind !== 'cond') continue;
        const at = `scene ${sc.id} C${ch.id}@${node.byteOffset}`;
        if (node.code === 13) { R.stat('cond13 setBgiType'); R.img(bgiRecordName((s8(node.operands[0]) + 256) % 256), at); } else if (node.code === 18) {
          R.stat('cond18 makeParObj');
          const t = particleTriple(s8(node.operands[1]));
          R.def(t.definition, at); R.img(t.container, at);
          R.add('record', particleTriple(s8(node.operands[0])).config, at);
        }
      }
    }
  }
  return { ids };
}

/** Requests driven by the catalogs (not by scripts): item icons, character faces, keyword pictures. */
function collectCatalogRefs(pack, R, mods) {
  if (pack.n === 1) return;
  const content = pack.json.content;
  const kw = content.keywords.filter((k) => Number.isInteger(k.imgIdx) && k.imgIdx >= 0);
  for (const k of kw) R.img(`ic/IMG_CU_${pad2(k.imgIdx)}`, `content.json keyword ${k.id} imgIdx`);
  R.stat('keyword pictures', kw.length);
  for (let id = 0; id < content.chars.length; id += 1) {
    if (pack.n === 2) { R.def(`s/SPR_CH_${pad2(id)}`, `content.json char ${id}`); R.img(`i/IMG_CH_${pad2(id)}`, `content.json char ${id}`); } else {
      const nm = mods.faces3.rop3FaceResourceNames(id);
      R.def(nm.sprite, `content.json char ${id}`); R.img(nm.images, `content.json char ${id}`);
    }
  }
  R.stat('catalog chars', content.chars.length);
}

/** content.json is derived from the d/DI_* catalogs: array lengths == counts == catalog row counts. */
export function checkContentCounts(pack, F) {
  const S = `pack${pack.n}.content`;
  if (pack.n === 1) return { checked: 0 };
  const map = pack.n === 2
    ? { chars: '0', profiles: '1', items: '2', recipes: '3', disassembly: '4', endings: '5', keywords: '6', roomTitles: '7' }
    : { chars: '00', profiles: '01', items: '02', recipes: '03', disassembly: '04', endings: '05', keywords: '06', goals: '07', roomTitles: '08', missions: '09', timeline: '10' };
  const c = pack.json.content;
  let checked = 0;
  for (const [key, g] of Object.entries(map)) {
    const rows = pack.json.catalogs.groups[g].rows.length;
    if (c[key].length !== rows || c.counts[key] !== rows) F.fail(S, `content.${key}: ${c[key].length} entries / counts ${c.counts[key]} vs ${rows} catalog rows of d/DI group ${g}`);
    checked += 1;
  }
  return { checked };
}

/** The hard-coded audio tables in src/ (pack 2 audio-manifest.js, pack 3 ui/rop3/audio.js) name files
 *  by hash: each must equal the manifest entry of the same track, and the table must cover every
 *  audio file of the pack (pack 1 resolves through the manifest at run time). */
export function checkHardcodedAudio(pack, F, mods) {
  const S = `pack${pack.n}.audio`;
  if (pack.n === 1) return { tracks: 0, note: 'resolved through manifest.audio at run time' };
  const want = new Map(); // record name -> src the table serves
  if (pack.n === 2) {
    for (const [name, r] of Object.entries(mods.audio2.AUDIO_BY_RECORD_NAME_ROP2)) {
      want.set(name, r.src);
      const a = pack.audio.get(name);
      if (a && (a.size !== r.size || a.sha256 !== r.sha256 || a.recordIndex !== r.recordIndex)) F.fail(S, `${name}: audio-manifest.js size/sha/recordIndex differ from the manifest entry`);
    }
  } else {
    for (let i = 0; i <= mods.audio3.BGM_ID_MAX; i += 1) want.set(mods.audio3.BGM_RECORD_NAMES[i], mods.audio3.bgmSrc(i));
    for (let i = 0; i <= mods.audio3.SFX_ID_MAX; i += 1) want.set(mods.audio3.SFX_RECORD_NAMES[i], mods.audio3.sfxSrc(i));
  }
  for (const [name, src] of want) {
    const a = pack.audio.get(name);
    if (!a) F.fail(S, `${name}: the src/ table names a track the manifest does not carry`);
    else if (a.src !== src) F.fail(S, `${name}: src/ serves ${src}, the manifest says ${a.src}`);
    else if (!existsSync(audioFile(pack, a))) F.fail(S, `${name}: ${src} is not on disk`);
  }
  for (const name of pack.audio.keys()) if (!want.has(name)) F.fail(S, `${name} is in the manifest but the src/ audio table cannot play it`);
  return { tracks: want.size };
}

/** The port modules the checker reuses so request NAMES are never re-typed here. */
export async function loadModules(root) {
  const u = (rel) => import(pathToFileURL(join(root, rel)).href);
  return {
    script: await u('src/platform/classic/script.js'),
    maps1: await u('src/resources/maps.js'),
    minimap: await u('src/platform/classic/minimap.js'),
    scenario2: await u('src/packs/rop2/domain/scenario.js'),
    cond2: await u('src/packs/rop2/domain/cond.js'),
    opcode2: await u('src/packs/rop2/domain/opcode.js'),
    sprites2: await u('src/packs/rop2/domain/data/sprites.js'),
    sprite2: await u('src/packs/rop2/presentation/render/sprite.js'),
    room2: await u('src/packs/rop2/presentation/render/room.js'),
    contract2: await u('src/packs/rop2/domain/minigames/contract.js'),
    opcode3: await u('src/packs/rop3/domain/opcode.js'),
    cond3: await u('src/packs/rop3/domain/cond.js'),
    sprites3: await u('src/packs/rop3/domain/data/sprites.js'),
    room3: await u('src/packs/rop3/presentation/render/room.js'),
    faces3: await u('src/packs/rop3/presentation/render/faces.js'),
    contract3: await u('src/packs/rop3/domain/minigames/contract.js'),
    linked1: await u('src/resources/linked-text.js'),
    help1: await u('src/resources/native-help-text.js'),
    menu1: await u('src/resources/native-menu-text.js'),
    net1: await u('src/resources/native-network-text.js'),
    registry: await u('src/game/registry.js'),
    audio2: await u('src/packs/rop2/adapters/audio-manifest.js'),
    audio3: await u('src/packs/rop3/application/audio-policy.js'),
  };
}

/** Strings of the four pack-1 text banks the port carries inline (decoded back out of the modules). */
export function inlineBanks1(mods) {
  return {
    't/RTI': [...mods.linked1.TRTI_BANK],
    't/RTH_TOUCH': mods.help1.getHelpBank().map((e) => e.text),
    't/RTCM': Array.from({ length: mods.menu1.rtcmCount() }, (_, i) => mods.menu1.getRtcm(i)),
    't/_T_N': mods.net1.getNetworkBank().map((e) => e.text),
  };
}

export async function checkReferences(pack, F, mods, sprites) {
  const S = `pack${pack.n}.refs`;
  const R = new Refs();
  const collect = { 1: collectPack1, 2: collectPack2, 3: collectPack3 }[pack.n];
  const { mapIds } = pack.n === 1 ? await collect(pack, R, mods) : { mapIds: (await collect(pack, R, mods, sprites)).ids };
  collectCatalogRefs(pack, R, mods);
  // catalog-sized domains: item icon sheets must cover the catalogs' item counts
  const itemSheet = { 1: 'p/RMI', 2: 'i/IMG_I', 3: 'i/MGR_I' }[pack.n];
  const itemCount = pack.n === 1 ? pack.json.catalogs.sources['0'].rows : pack.json.content.items.length;
  const sheet = pack.recs.get(itemSheet);
  R.stat('catalog items', itemCount);
  if (!sheet || sheet.imageIds.length < itemCount) F.fail(S, `${itemSheet} holds ${sheet?.imageIds?.length} icons for ${itemCount} catalog items`);
  const { problems, resolved } = resolveRefs(pack, R, mapIds);
  const declared = NATIVE_ABSENT_REQUESTS[pack.n];
  const dangling = [];
  const nativeAbsent = [];
  const hit = new Set();
  for (const p of problems) {
    if (p.key in declared) { nativeAbsent.push({ ...p, reason: declared[p.key] }); hit.add(p.key); } else dangling.push(p);
  }
  for (const d of dangling) F.fail(S, `DANGLING ${d.key}: ${d.why} <- ${d.sources.join('; ')}`);
  for (const k of Object.keys(declared)) if (!hit.has(k)) F.fail(S, `declared native-absent request ${k} no longer occurs (or now resolves): update NATIVE_ABSENT_REQUESTS`);
  const byKind = {};
  for (const e of R.map.values()) byKind[e.kind] = (byKind[e.kind] ?? 0) + 1;
  return { requested: R.map.size, resolved, dangling, nativeAbsent, byKind, stats: R.stats, refs: R.map };
}

/* ------------------------------------------------------------------ H. consumption -------- */

/**
 * Classify every VFS record: who requests / serves it on the port side, and whether the guest's
 * own strings name it. Port-side evidence tiers, strongest first:
 *   data      a script op / map / scene / catalog / minigame contract requests the exact id
 *   literal   an exact record name is a string literal in the pack's (or shared) src
 *   template  a `${n}` template in src instantiates the name
 *   stem      a bare prefix literal ('snd/S_BG_') is followed by a numeric tail that names it
 *   paired    the record is the paired image (or definition) of one that has evidence above
 *   json      a served JSON carries the data record (maps, catalogs, text banks, font, ...)
 */
export function classifyConsumption(pack, { prov, refs, code, pairing, native }) {
  const dataKinds = new Set(['images', 'def', 'child', 'record', 'audio']);
  const demanded = new Set(); // names that scripts / maps / contracts ask for
  for (const e of refs.refs.values()) if (dataKinds.has(e.kind)) demanded.add(e.kind === 'child' ? e.name.split('#')[0] : e.name);
  const portTier = new Map(); // record name -> tier of PORT-side evidence
  const setTier = (name, tier) => { if (!portTier.has(name)) portTier.set(name, tier); };
  for (const [name, ev] of code.evidence) setTier(name, ev.tier);
  // pairing propagation: a loaded definition loads its image, and vice versa
  const defs = new Map(pairing.analysis);
  const imageToDefs = new Map();
  for (const [def, a] of defs) for (const im of a.images) { if (!imageToDefs.has(im)) imageToDefs.set(im, []); imageToDefs.get(im).push(def); }
  for (const [def, a] of defs) {
    if (!portTier.has(def)) continue;
    for (const im of a.images) setTier(im, 'paired');
  }
  for (const [im, ds] of imageToDefs) if (portTier.has(im)) for (const d of ds) setTier(d, 'paired');
  // served JSON data (everything except sprite definitions, which need a request)
  const spriteNames = new Set(pack.json.sprites.sprites.map((s) => s.name));
  const rows = [];
  for (const r of pack.manifest.records) {
    const name = r.name ?? '(vfs-name-catalog)';
    let tier = portTier.get(name) ?? null;
    if (!tier && r.kind === 'data' && !spriteNames.has(name)) {
      const consumer = prov.covered.get(r.index);
      if (consumer && !String(consumer).startsWith('catalogs.json(alternate)')) tier = 'json';
    }
    rows.push({ name, kind: r.kind, size: r.size, tier, demanded: demanded.has(name), native: r.name ? native.referencedBy?.has(name) ?? null : false });
  }
  const unconsumed = rows.filter((r) => !r.tier);
  return { rows, unconsumed };
}

/* ------------------------------------------------------------------ guest ELF xrefs -------- */

/** Minimal 32-bit LE ELF reader: PT_LOAD segments, .rodata/.got, .symtab functions. */
export function parseElf(buf) {
  if (buf.readUInt32BE(0) !== 0x7f454c46 || buf[4] !== 1 || buf[5] !== 1) throw new Error('not a 32-bit little-endian ELF');
  const shoff = buf.readUInt32LE(0x20);
  const shentsize = buf.readUInt16LE(0x2e);
  const shnum = buf.readUInt16LE(0x30);
  const shstrndx = buf.readUInt16LE(0x32);
  const sh = [];
  for (let i = 0; i < shnum; i += 1) {
    const o = shoff + i * shentsize;
    sh.push({ nameOff: buf.readUInt32LE(o), type: buf.readUInt32LE(o + 4), addr: buf.readUInt32LE(o + 12), off: buf.readUInt32LE(o + 16), size: buf.readUInt32LE(o + 20), link: buf.readUInt32LE(o + 24), entsize: buf.readUInt32LE(o + 36) });
  }
  const cstr = (off) => { let e = off; while (buf[e] !== 0) e += 1; return buf.toString('latin1', off, e); };
  const names = sh[shstrndx];
  const sections = new Map();
  for (const s of sh) { s.name = cstr(names.off + s.nameOff); sections.set(s.name, s); }
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phentsize;
    if (buf.readUInt32LE(o) === 1) segs.push({ off: buf.readUInt32LE(o + 4), vaddr: buf.readUInt32LE(o + 8), filesz: buf.readUInt32LE(o + 16) });
  }
  const sym = sections.get('.symtab');
  const strtab = sym ? sh[sym.link] : null;
  const funcs = [];
  if (sym) {
    for (let o = sym.off; o < sym.off + sym.size; o += 16) {
      const info = buf[o + 12];
      const size = buf.readUInt32LE(o + 8);
      if ((info & 0xf) === 2 && size > 0) funcs.push({ addr: buf.readUInt32LE(o + 4) & ~1, size, name: cstr(strtab.off + buf.readUInt32LE(o)) });
    }
    funcs.sort((a, b) => a.addr - b.addr);
  }
  return { buf, sections, segs, funcs, words: null };
}

function elfWords(elf) {
  if (elf.words) return elf.words;
  const words = new Map();
  for (const sg of elf.segs) {
    for (let k = 0; k + 4 <= sg.filesz; k += 4) {
      const w = elf.buf.readUInt32LE(sg.off + k);
      const list = words.get(w);
      if (list) list.push(sg.vaddr + k); else words.set(w, [sg.vaddr + k]);
    }
  }
  elf.words = words;
  return words;
}

/** Native functions whose literal pool names the NUL-terminated string `str` (absolute word or
 *  GOT-relative word, the two forms the guest's -fPIC code uses). */
export function nativeStringUsers(elf, str) {
  const ro = elf.sections.get('.rodata');
  const got = elf.sections.get('.got');
  if (!ro || !got) return [];
  const blob = elf.buf.subarray(ro.off, ro.off + ro.size);
  const needle = Buffer.from(`\0${str}\0`, 'latin1');
  const out = new Set();
  let from = 0;
  for (;;) {
    const j = blob.indexOf(needle, from);
    if (j < 0) break;
    from = j + 1;
    const va = ro.addr + j + 1;
    const hits = [...(elfWords(elf).get(va) ?? []), ...(elfWords(elf).get((va - got.addr) >>> 0) ?? [])];
    for (const h of hits) {
      let lo = 0;
      let hi = elf.funcs.length - 1;
      let best = null;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (elf.funcs[mid].addr <= h) { best = elf.funcs[mid]; lo = mid + 1; } else hi = mid - 1;
      }
      out.add(best && h < best.addr + best.size ? best.name : '(data)');
    }
  }
  return sorted(out);
}

/* ------------------------------------------------------------------ evidence + decisions --- */

/** A declared exception must cite a literal that is really in the cited source file. */
const evidenceCache = new Map(); // [root,file] -> text, reset per checkEvidence call (one build reads the same file once per entry otherwise)
export function assertEvidence(root, evidence, F, S, label) {
  // One [file, text] pair, or a list of pairs when an override carries several approved corrections.
  const pairs = Array.isArray(evidence[0]) ? evidence : [evidence];
  for (const [file, text] of pairs) {
    const p = join(root, file);
    if (!existsSync(p)) { F.fail(S, `${label}: evidence '${text}' not found in ${file}`); continue; }
    const key = `${root}\0${file}`;
    let body = evidenceCache.get(key);
    if (body === undefined) { body = readFileSync(p, 'utf8'); evidenceCache.set(key, body); }
    if (!body.includes(text)) F.fail(S, `${label}: evidence '${text}' not found in ${file}`);
  }
}

export function checkEvidence(root, pack, F) {
  evidenceCache.clear();
  const S = `pack${pack.n}.evidence`;
  for (const [name, o] of Object.entries(PAIR_OVERRIDES[pack.n] ?? {})) assertEvidence(root, o.evidence, F, S, `pair override ${name}`);
  for (const [name, o] of Object.entries(NEVER_REQUESTED_DEFS[pack.n] ?? {})) assertEvidence(root, o.evidence, F, S, `never-requested ${name}`);
  for (const [bank, entries] of Object.entries(INLINE_BANK_OVERRIDES[pack.n] ?? {})) {
    for (const [idx, o] of Object.entries(entries)) {
      assertEvidence(root, o.evidence, F, S, `inline override ${bank}#${idx} (${o.approvedId})`);
    }
  }
  for (const [bank, entries] of Object.entries(SERVED_TEXT_OVERRIDES[pack.n] ?? {})) {
    for (const [idx, o] of Object.entries(entries)) {
      assertEvidence(root, o.evidence, F, S, `served-text override ${bank}#${idx} (${o.approvedId})`);
    }
  }
  if (pack.n === 1) {
    const g6 = pack.json.catalogs.diagnostics?.group6Selection ?? '';
    if (!g6.includes('i/RDI6_touch')) F.fail(S, 'catalogs.json diagnostics.group6Selection no longer says the native serves i/RDI6_touch');
  }
}

/** Classify the port-unconsumed records by the declared decisions (exact set, both directions). */
export function checkDecisions(pack, F, cons, native) {
  const S = `pack${pack.n}.consumption`;
  const decisions = UNCONSUMED_DECISIONS[pack.n];
  const matched = decisions.map(() => []);
  for (const r of cons.unconsumed) {
    const hits = decisions.map((d, i) => (d.re.test(r.name) ? i : -1)).filter((i) => i >= 0);
    if (hits.length !== 1) { F.fail(S, `${r.name} (${r.kind}, ${r.size} B) is requested by nothing in the port and ${hits.length ? 'matches several decisions' : 'has no declared decision'}`); continue; }
    matched[hits[0]].push(r);
  }
  const out = [];
  decisions.forEach((d, i) => {
    const rows = matched[i];
    if (rows.length !== d.count) F.fail(S, `decision ${d.re} (${d.cls}) expects ${d.count} records, found ${rows.length}`);
    for (const r of rows) {
      if (d.native === 'unreferenced') {
        if (r.native) F.fail(S, `${r.name}: declared native-unreferenced but the guest names it`);
      } else {
        if (!r.native) { F.fail(S, `${r.name}: declared used by ${d.native.join(',')} but the guest names no stem for it`); continue; }
        const stem = native.referencedBy.get(r.name);
        const users = nativeStringUsers(native.elf, stem);
        if (users.join() !== [...d.native].sort().join()) F.fail(S, `${r.name}: guest functions for '${stem}' are ${users.join(',')}, declared ${d.native.join(',')}`);
      }
    }
    out.push({ cls: d.cls, count: rows.length, bytes: rows.reduce((t, r) => t + r.size, 0), native: d.native, why: d.why, names: rows.map((r) => r.name) });
  });
  // the port serves records the guest never names: declared only
  const portOnly = cons.rows.filter((r) => r.tier && r.native === false && r.name !== '(vfs-name-catalog)').map((r) => r.name);
  const declared = PORT_ONLY[pack.n];
  for (const nm of portOnly) if (!(nm in declared)) F.fail(S, `${nm} is served by the port but no guest string names it and it is not declared in PORT_ONLY`);
  for (const nm of Object.keys(declared)) if (!portOnly.includes(nm)) F.fail(S, `declared port-only ${nm} is no longer served-without-native-evidence: update PORT_ONLY`);
  return { decisions: out, portOnly };
}

/** Code literals/templates that resolve in no record must be the guest's own absent stems. */
export function checkCodeFindings(pack, F, code) {
  const S = `pack${pack.n}.code`;
  const absent = Object.keys(NATIVE_ABSENT[pack.n]);
  const seen = new Set();
  for (const [text, files] of code.unresolved) {
    const stem = absent.find((a) => text.startsWith(a));
    if (!stem) F.fail(S, `unresolved resource name ${text} in ${[...files].join(', ')}: no VFS record and not a declared native-absent stem`);
    else seen.add(stem);
  }
  for (const a of absent) {
    if (a === 'ic/IMG_EFF_') continue; // named by the guest only; the port never requests it
    if (!seen.has(a)) F.fail(S, `declared native-absent stem ${a} is no longer requested by the port: update NATIVE_ABSENT`);
  }
  return {
    unresolved: [...code.unresolved]
      .map(([k, v]) => ({ name: k, files: [...v].sort() }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
  };
}

/** Family members of the data-driven families that no enumerated data source requests (informational:
 *  present on disk, reachable by the port's template loaders, but no map / scene / script / catalog
 *  id selects them - second-set twins, unvisited rooms' leftovers). */
const REACH_FAMILIES = Object.freeze({
  1: /^(mt\/_IMG_M_|os\/_SPR_ANI_|o\/_IMG_ANI_|u\/RPE|u\/RPU|s\/RC[CES]|s\/RM[CES]|snd\/)/,
  2: /^(mt\/IMG_M_|sno\/|ino\/|sao\/|iao\/|i\/IMG_EVT_|s\/SPR_EVT_|snd\/|imb\/|i\/IMG_CH_|s\/SPR_CH_|ic\/IMG_CU_)/,
  3: /^(mt\/IMG_M_|sno\/|ino\/|sao\/|iao\/|i\/MGR_EVT_|s\/SPR_EVT_|snd\/|bgi\/|po\/|i\/MGR_CH_|s\/SPR_CH_|ic\/IMG_CU_|i\/IMG_MINI_B_)/,
});

export function checkReach(pack, cons) {
  const re = REACH_FAMILIES[pack.n];
  const fam = cons.rows.filter((r) => re.test(r.name));
  const undemanded = fam.filter((r) => r.tier && !r.demanded).map((r) => r.name);
  const groups = {};
  for (const nm of undemanded) (groups[nm.replace(/\d+/g, '#')] ??= []).push(nm);
  return { familyRecords: fam.length, demanded: fam.filter((r) => r.demanded).length, undemanded, groups };
}

/* ---- observations: demand the data makes that the port does not act on (assets are present) ---- */

/** Findings that go beyond "is the file there": each cites a literal that must stay in the source,
 *  so the note fails loudly the day the port starts consuming the records. `text` sees live counts. */
export const OBSERVATIONS = Object.freeze({
  1: [],
  2: [
    {
      id: 'closeup-images', evidence: ['src/packs/rop2/application/vm.js', '38: { idSlot: 2, boxMode: 0, nameSlot: 1, closeupSlot: 0 }'],
      text: ({ stats }) => `op38 (EventMgr_loadImage, ${stats['op38 loadImage']} script sites) carries an image operand the VM never reads (its text-prep row has no image slot); ic/IMG_CU_NN is drawn only by the keyword-description menu`,
    },
  ],
  3: [
    {
      id: 'evt-sprites', evidence: ['src/packs/rop3/domain/state.js', 'export function rop3EvtSprNames(idByte, lcdH) {'],
      text: ({ stats }) => `ops 16/17 (loadEvtSpr) request i/MGR_EVT_NN + s/SPR_EVT_NN from ${stats['op16 loadEvtSpr'] + stats['op17 loadEvtSpr x2']} script sites; the VM models EventMgr_loadEvtSpr (rop3LoadEvtSpr) and names them through rop3EvtSprNames, so the 49 records are consumed (template tier)`,
    },
    {
      id: 'closeup-images', evidence: ['src/packs/rop3/application/vm.js', 'g.closeImage = u8(operands[0]);'],
      text: ({ stats }) => `ops 52/53 (loadCloseImage, ${stats['op52/53 loadCloseImage']} script sites) latch the image id; ic/IMG_CU_NN is drawn only by the keyword-description menu, not for in-script close-ups`,
    },
  ],
});

export function checkObservations(root, pack, F, ctx) {
  const S = `pack${pack.n}.observations`;
  for (const o of OBSERVATIONS[pack.n]) assertEvidence(root, o.evidence, F, S, o.id);
  return OBSERVATIONS[pack.n].map((o) => ({ id: o.id, text: o.text({ pack, ...ctx }) }));
}

/* ------------------------------------------------------------------ I. build / sw / apk ----- */

/** Runs scripts/build.mjs `runBuild` over a scratch repo root holding packs 1-3 (+ stub 5/6 trees)
 *  and proves dist carries every file of each pack byte for byte; checks the worker never filters. */
export async function checkBuild(root, F) {
  const S = 'build';
  const tmp = mkdtempSync(join(tmpdir(), 'rop123-build-'));
  try {
    const pub = join(tmp, 'public');
    mkdirSync(pub, { recursive: true });
    for (const f of ['index.html', 'styles.css', 'sw.js', 'manifest.webmanifest']) cpSync(join(root, 'public', f), join(pub, f));
    cpSync(join(root, 'public', 'icons'), join(pub, 'icons'), { recursive: true });
    for (const n of [1, 2, 3]) {
      const from = join(root, 'public', PACKS[n].dir);
      try { symlinkSync(from, join(pub, PACKS[n].dir), 'dir'); } catch { cpSync(from, join(pub, PACKS[n].dir), { recursive: true }); }
    }
    for (const t of ['assets5', 'assets6']) {
      mkdirSync(join(pub, t), { recursive: true });
      writeFileSync(join(pub, t, 'manifest.json'), JSON.stringify({ kind: `${t}-stub`, files: {} }));
    }
    cpSync(join(root, 'src'), join(tmp, 'src'), { recursive: true });
    const { runBuild } = await import(pathToFileURL(join(root, 'scripts', 'build.mjs')).href);
    const dist = join(tmp, 'dist');
    const report = await runBuild({ rootDir: tmp, distDir: dist, quiet: true });
    const out = {};
    for (const n of [1, 2, 3]) {
      const d = PACKS[n].dir;
      const src = walkFiles(join(root, 'public', d));
      const got = new Set(walkFiles(join(dist, d)));
      let bytes = 0;
      const lost = [];
      const changed = [];
      for (const f of src) {
        if (!got.has(f)) { lost.push(f); continue; }
        const a = readFileSync(join(root, 'public', d, f));
        const b = readFileSync(join(dist, d, f));
        bytes += b.length;
        if (a.length !== b.length || sha256(a) !== sha256(b)) changed.push(f);
      }
      const extra = [...got].filter((f) => !src.includes(f));
      for (const f of lost) F.fail(S, `dist/${d} lost ${f}`);
      for (const f of changed) F.fail(S, `dist/${d}/${f} differs from public/${d}/${f}`);
      for (const f of extra) F.fail(S, `dist/${d} carries ${f} that public/${d} does not`);
      const pin = SIZE_PINS[n];
      if (src.length !== pin.files || bytes !== pin.bytes) F.fail(S, `dist/${d} is ${src.length - lost.length} files / ${bytes} B, pin ${pin.files} / ${pin.bytes}`);
      const rep = report.byPack[d];
      if (!rep || rep.n !== pin.files || rep.bytes !== pin.bytes) F.fail(S, `runBuild report byPack.${d} = ${JSON.stringify(rep)}, pin ${JSON.stringify(pin)}`);
      out[n] = { files: src.length, bytes, lost: lost.length, changed: changed.length, extra: extra.length };
    }
    // the worker: cache-first for every same-origin GET, no path allow/deny list
    const sw = readFileSync(join(root, 'public', 'sw.js'), 'utf8');
    const swFacts = {
      sameOriginOnly: sw.includes('if (url.origin !== self.location.origin) return;'),
      cacheFirstEverything: sw.includes('event.respondWith(cacheFirst(req));'),
      noPackPaths: !/assets[0-9]?\//.test(sw.replace(/\/\*[\s\S]*?\*\//g, '')),
    };
    for (const [k, v] of Object.entries(swFacts)) if (!v) F.fail(S, `public/sw.js: ${k} no longer holds`);
    return { dist: out, sw: swFacts, total: report.total };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Non-VFS APK members: classify (none carries game data the port could be missing). */
export const APK_MEMBERS = Object.freeze({
  'assets/data.vfs.mp3': 'the VFS (every record accounted above)',
  'res/9T.png': 'launcher icon (72x72 RGBA); not game data',
  'assets/mtouchdevice.txt': 'Java-launcher touch-device model whitelist (SHW-M110S / SHW-M180S); no guest string names it',
});
export function checkApkMembers(pack, F, native) {
  const S = `pack${pack.n}.apk`;
  if (!native.zip) return { skipped: true };
  const data = native.zip.names.filter((n) => /^assets\//.test(n) || /^res\//.test(n)).filter((n) => !/^assets\/(guest\/|licenses\/)/.test(n));
  const unknown = [];
  for (const n of data) if (!(n in APK_MEMBERS)) unknown.push(n);
  for (const n of unknown) F.fail(S, `APK member ${n} is neither the VFS nor a declared non-game member`);
  return { members: data };
}

/* ------------------------------------------------------------------ driver ----------------- */

export async function runAll({ root = REPO_ROOT, packs = [1, 2, 3], build = true } = {}) {
  const F = new Findings();
  const mods = await loadModules(root);
  const inline = inlineBanks1(mods);
  const lits = scanSources(root);
  const all = {};
  for (const n of [1, 2, 3]) all[n] = loadPack(root, n);
  const allRecs = { 1: all[1].recs, 2: all[2].recs, 3: all[3].recs };
  const zipCache = new Map();
  const report = { packs: {}, pins: null, build: null, failures: F.failures, notes: F.notes };
  report.pins = checkPinSources(root, F);
  for (const n of packs) {
    const pack = all[n];
    const r = { pack: n, dir: pack.def.dir };
    r.tree = checkTree(pack, F);
    r.json = checkJsonSet(pack, F, [...mods.registry[`ROP${n}_PACK`].bootFiles], lits);
    r.provenance = await checkProvenance(pack, F, inline);
    r.pairing = checkSpritePairing(pack, F, mods);
    r.hardcodedAudio = checkHardcodedAudio(pack, F, mods);
    r.content = { catalogs: checkCatalogBytes(pack, F), text: checkTextLayers(pack, F), font: checkFonts(pack, F), counts: checkContentCounts(pack, F) };
    r.refs = await checkReferences(pack, F, mods, r.pairing.analysis);
    r.code = checkCode(pack, lits, allRecs);
    r.codeFindings = checkCodeFindings(pack, F, r.code);
    r.native = checkNative(pack, F, zipCache);
    checkEvidence(root, pack, F);
    r.observations = checkObservations(root, pack, F, { stats: r.refs.stats });
    if (r.native.skipped) {
      F.note(`pack${n}`, `native evidence skipped: ${r.native.skipped}`);
    } else {
      r.consumption = classifyConsumption(pack, { prov: r.provenance, refs: r.refs, code: r.code, pairing: r.pairing, native: r.native });
      r.decisions = checkDecisions(pack, F, r.consumption, r.native);
      r.reach = checkReach(pack, r.consumption);
      r.apk = checkApkMembers(pack, F, r.native);
    }
    report.packs[n] = r;
  }
  if (build) report.build = await checkBuild(root, F);
  return report;
}

const nf = (n) => n.toLocaleString('en-US');

export function formatReport(report) {
  const out = [];
  for (const [n, r] of Object.entries(report.packs)) {
    out.push(`== pack ${n} (public/${r.dir}/) ==`);
    out.push(`  tree        ${nf(r.tree.files)} files / ${nf(r.tree.bytes)} B = ${r.tree.images} images + ${r.tree.audio} audio + manifest + root JSON; orphans ${r.tree.orphans.length}, missing ${r.tree.missing.length}; pin ${nf(r.tree.pin.files)} / ${nf(r.tree.pin.bytes)} B`);
    out.push(`  json        fetched ${r.json.runtime.length} (all present), reference-only ${r.json.referenceOnly.length}`);
    out.push(`  provenance  ${r.provenance.dataRecords} VFS data records: ${r.provenance.dataRecords - r.provenance.uncovered.length} carried by a served JSON / inline bank, ${r.provenance.uncovered.length} declared not served (${r.provenance.uncovered.map((u) => u.name).join(', ')})`);
    out.push(`  content     catalogs: ${r.content.catalogs.groups} groups / ${r.content.catalogs.rows} rows rebuild their VFS records; text: ${r.content.text.banks} banks / ${r.content.text.strings} strings equal the decoded records; font: ${r.content.font.ascii} ASCII bytes + ${r.content.font.hangul} Hangul keys carry the font records`);
    out.push(`  audio       ${r.tree.audio} files; ${r.hardcodedAudio.tracks ? `the src/ audio table serves ${r.hardcodedAudio.tracks} tracks, each equal to its manifest entry and on disk` : r.hardcodedAudio.note}`);
    out.push(`  references  ${r.refs.requested} distinct requests (${Object.entries(r.refs.byKind).map(([k, v]) => `${v} ${k}`).join(', ')}) -> ${r.refs.resolved} resolve to an existing record + file; dangling ${r.refs.dangling.length}; native-absent ${r.refs.nativeAbsent.length}`);
    out.push(`              decoded ${Object.entries(r.refs.stats).map(([k, v]) => `${v} ${k}`).join(', ')}`);
    out.push(`  pairing     ${r.pairing.definitions} sprite definitions: ${r.pairing.paired} paired to an image container with every part child in range, ${r.pairing.noDrawable} have no drawable part`);
    out.push(`  code        ${r.code.evidence.size} of ${r.tree.records - 1} named VFS records are named by src/ literals, templates or stems; names resolving to no record: ${r.codeFindings.unresolved.length}${r.codeFindings.unresolved.length ? ` (${r.codeFindings.unresolved.map((u) => u.name).join(', ')}; the guest's own absent stems, declared)` : ''}`);
    if (r.native.skipped) {
      out.push(`  native      skipped (${r.native.skipped})`);
    } else {
      out.push(`  native      guest ELF ${nf(r.native.guestBytes)} B: ${r.native.stems} resource stems name ${r.native.referenced}/${r.native.vfsNames} VFS records; ${r.native.unreferencedRecords.length} unreferenced, ${r.native.absentStems.length} stems name nothing (${r.native.absentStems.join(', ') || 'none'})`);
      const tiers = {};
      for (const row of r.consumption.rows) tiers[row.tier ?? 'unconsumed'] = (tiers[row.tier ?? 'unconsumed'] ?? 0) + 1;
      out.push(`  consumption ${r.consumption.rows.length} VFS records: ${Object.entries(tiers).map(([k, v]) => `${v} ${k}`).join(', ')}`);
      out.push(`  reach       ${r.reach.familyRecords} records in the data-driven families (maps, sprites, events, closeups, audio, faces): ${r.reach.demanded} requested by data, ${r.reach.undemanded.length} present but requested by no enumerated id (${Object.entries(r.reach.groups).map(([k, v]) => `${k} x${v.length}`).join(', ') || 'none'})`);
      for (const o of r.observations) out.push(`      note [${o.id}] ${o.text}`);
      for (const d of r.decisions.decisions) out.push(`      unconsumed ${String(d.count).padStart(3)} ${d.cls.padEnd(24)} ${d.names.slice(0, 4).join(' ')}${d.names.length > 4 ? ' ...' : ''}  (${d.why})`);
    }
  }
  if (report.build) {
    out.push('== build (scripts/build.mjs into a scratch dir) ==');
    for (const [n, d] of Object.entries(report.build.dist)) out.push(`  dist/assets${n === '1' ? '' : n}: ${nf(d.files)} files / ${nf(d.bytes)} B, lost ${d.lost}, changed ${d.changed}, extra ${d.extra}`);
    out.push(`  public/sw.js: ${Object.entries(report.build.sw).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  }
  out.push(report.failures.length ? `FAILURES (${report.failures.length})` : 'ALL CHECKS PASSED');
  for (const f of report.failures) out.push(`  ${f}`);
  return out.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const packs = (opt('--pack') ?? '1,2,3').split(',').map(Number);
  const report = await runAll({ packs, build: !args.includes('--no-build') });
  console.log(formatReport(report));
  const jsonOut = opt('--json');
  if (jsonOut) {
    const plain = JSON.stringify(report, (k, v) => (v instanceof Map ? undefined : v instanceof Set ? [...v] : (v && v.buf && v.sections) ? undefined : v), 1);
    writeFileSync(jsonOut, plain);
  }
  process.exitCode = report.failures.length ? 1 : 0;
}

const invoked = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (invoked === import.meta.url) await main();
