// @ts-check
/** Canonical unified Pack 1-6 build manifest v2 generator and validator.
 *
 * Emits `dist/pack-manifest.v2.json` (`schema: 'rop.pack-manifest/2'`) without
 * touching any `.gitattributes`-sealed `public/assets*\/manifest.json` files.
 * Covers every selected pack (1..6) with deterministic ASCII-sorted per-file
 * `{ bytes, sha256 }` records (hashed directly from `dist/assets*\/` for Packs
 * 1-4 and inherited from verified manifest pins for Packs 5-6), per-pack `boot`
 * projection metadata, and `delivery` metadata (`packs`, `audioMode`,
 * `withinSiteLimit`, `bundle` chunks, `buildId`).
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export const PACK_MANIFEST_V2_SCHEMA = 'rop.pack-manifest/2';
export const PACK_MANIFEST_V2_FILE = 'pack-manifest.v2.json';

/** @type {Readonly<Record<number, string>>} */
export const PACK_DIR_BY_ID = Object.freeze({
  1: 'assets',
  2: 'assets2',
  3: 'assets3',
  4: 'assets4',
  5: 'assets5',
  6: 'assets6',
});

/** @type {Readonly<Record<number, readonly string[]>>} */
export const PACK_BOOT_FILES = Object.freeze({
  1: Object.freeze(['manifest.json', 'sprites.json', 'maps.json', 'font.json', 'catalogs.json', 'linked-text.json']),
  2: Object.freeze(['manifest.json', 'sprites.json', 'maps.json', 'font.json', 'content.json', 'font-glyphs.json']),
  3: Object.freeze([
    'manifest.json', 'sprites.json', 'maps.json', 'font.json', 'content.json',
    'font-glyphs.json', 'shell-records.json', 'particles.json', 'catalogs.json', 'linked-text.json',
  ]),
  4: Object.freeze([
    'manifest.json', 'maps.json', 'scenario.json', 'content.json', 'audio.json',
    'font.json', 'font-glyphs.json', 'font-mx.json', 'textbanks.json',
  ]),
  5: Object.freeze(['manifest.json', 'image-index.json']),
  6: Object.freeze(['manifest.boot.json', 'image-index.json']),
});

const VALID_AUDIO_MODES = new Set(['all', 'reachable', 'core', 'none']);
const SHA256_RE = /^[0-9a-f]{64}$/;
const BUILD_ID_RE = /^[0-9a-f]{12}$/;
const ENTRY_FILE_RE = /^entry\.[A-Za-z0-9]+\.js$/;
const WORKER_FILE_RE = /^decode-worker\.[A-Za-z0-9]+\.js$/;

/**
 * Deterministic ASCII code-unit comparator (locale-independent).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function compareAscii(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * @param {Buffer | Uint8Array} buf
 * @returns {string}
 */
function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

/**
 * Execute `worker` over `items` with bounded async concurrency, preserving item order
 * and failing fast on the first rejection.
 * @template T, R
 * @param {readonly T[]} items
 * @param {number} concurrency
 * @param {(item: T, index: number) => Promise<R>} worker
 * @returns {Promise<R[]>}
 */
export async function runBoundedPool(items, concurrency, worker) {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(Math.trunc(concurrency) || 1, items.length));
  /** @type {R[]} */
  const results = new Array(items.length);
  let cursor = 0;
  /** @type {unknown} */
  let firstError = null;
  let failed = false;

  const runWorker = async () => {
    while (!failed) {
      const idx = cursor;
      cursor += 1;
      if (idx >= items.length) return;
      try {
        results[idx] = await worker(items[idx], idx);
      } catch (err) {
        if (!failed) {
          failed = true;
          firstError = err;
        }
        return;
      }
    }
  };

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  if (failed) throw firstError;
  return results;
}

/**
 * @param {import('node:fs').Dirent} entry
 * @param {string} fullPath
 * @returns {Promise<boolean>}
 */
async function isDirectoryEntry(entry, fullPath) {
  if (!entry.isSymbolicLink()) return entry.isDirectory();
  try {
    return (await stat(fullPath)).isDirectory();
  } catch {
    /* expected: broken symlink is treated as non-directory leaf */
    return false;
  }
}

/**
 * Walk a directory recursively in parallel, returning sorted POSIX relative paths.
 * @param {string} dir
 * @param {string} [base]
 * @returns {Promise<Array<{ full: string, rel: string }>>}
 */
export async function walkFilesSorted(dir, base = '') {
  const entries = await readdir(dir, { withFileTypes: true });
  /** @type {Array<{ full: string, rel: string }>} */
  const leaves = [];
  /** @type {Array<{ full: string, rel: string }>} */
  const subdirs = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (await isDirectoryEntry(entry, full)) subdirs.push({ full, rel });
    else leaves.push({ full, rel });
  }
  const nested = await Promise.all(subdirs.map((sub) => walkFilesSorted(sub.full, sub.rel)));
  for (const list of nested) {
    for (const item of list) leaves.push(item);
  }
  if (!base) leaves.sort((a, b) => compareAscii(a.rel, b.rel));
  return leaves;
}

/**
 * @param {string} fullPath
 * @returns {Promise<{ bytes: number, sha256: string }>}
 */
export async function hashFileRecord(fullPath) {
  const buf = await readFile(fullPath);
  return { bytes: buf.length, sha256: sha256Hex(buf) };
}

/**
 * @typedef {{ bytes: number, sha256: string }} FilePin
 * @typedef {{ file: string, bytes: number, sha256: string }} BundleFileRecord
 * @typedef {{
 *   dir: string,
 *   entryFile: string,
 *   workerFile: string | null,
 *   bytes: number,
 *   files: BundleFileRecord[],
 * }} BundleDeliveryMeta
 * @typedef {{
 *   manifest: string | null,
 *   files: string[],
 *   slimManifest?: string | null,
 *   fullManifest?: string,
 *   slimBytes?: number | null,
 *   fullBytes?: number | null,
 * }} PackBootProjection
 * @typedef {{
 *   id: number,
 *   dir: string,
 *   present: boolean,
 *   fileCount: number,
 *   totalBytes: number,
 *   boot: PackBootProjection,
 *   files: Record<string, FilePin>,
 * }} PackV2Record
 * @typedef {{
 *   schema: 'rop.pack-manifest/2',
 *   delivery: {
 *     packs: number[],
 *     audioMode: string,
 *     withinSiteLimit: boolean,
 *     siteLimitBytes: number,
 *     buildId: string,
 *     bundle: BundleDeliveryMeta,
 *   },
 *   summary: {
 *     packCount: number,
 *     presentPacks: number,
 *     totalFiles: number,
 *     totalBytes: number,
 *   },
 *   packs: Record<string, PackV2Record>,
 * }} PackManifestV2Doc
 */

/**
 * @param {number} packId
 * @param {string} dir
 * @param {Record<string, FilePin>} files
 * @param {{ file: string, bytes: number, sha256: string, fullBytes: number } | null} slimInfo
 * @returns {PackBootProjection}
 */
function buildBootProjection(packId, dir, files, slimInfo) {
  const candidates = packId === 6 && !slimInfo
    ? ['manifest.json', 'image-index.json']
    : (PACK_BOOT_FILES[packId] || ['manifest.json']);
  const bootFiles = candidates
    .filter((rel) => Object.hasOwn(files, rel))
    .map((rel) => `${dir}/${rel}`);
  if (packId === 6 && slimInfo) {
    return {
      manifest: `${dir}/${slimInfo.file}`,
      slimManifest: `${dir}/${slimInfo.file}`,
      fullManifest: `${dir}/manifest.json`,
      slimBytes: slimInfo.bytes,
      fullBytes: slimInfo.fullBytes,
      files: bootFiles,
    };
  }
  return {
    manifest: Object.hasOwn(files, 'manifest.json') ? `${dir}/manifest.json` : null,
    files: bootFiles,
  };
}

/**
 * @param {string} packRoot
 * @param {Record<string, FilePin>} inheritedPins
 * @param {{ file: string, bytes: number, sha256: string, fullBytes: number } | null} slimInfo
 * @returns {Promise<Record<string, FilePin>>}
 */
async function collectInheritedPackFiles(packRoot, inheritedPins, slimInfo) {
  /** @type {Map<string, FilePin>} */
  const map = new Map();
  for (const [rel, pin] of Object.entries(inheritedPins)) {
    map.set(rel, { bytes: pin.bytes, sha256: pin.sha256 });
  }
  map.set('manifest.json', await hashFileRecord(join(packRoot, 'manifest.json')));
  if (slimInfo) {
    map.set(slimInfo.file, { bytes: slimInfo.bytes, sha256: slimInfo.sha256 });
  }
  /** @type {Record<string, FilePin>} */
  const sorted = {};
  for (const rel of [...map.keys()].sort(compareAscii)) {
    sorted[rel] = /** @type {FilePin} */ (map.get(rel));
  }
  return sorted;
}

/**
 * @param {string} packRoot
 * @param {number} concurrency
 * @returns {Promise<Record<string, FilePin>>}
 */
async function collectHashedPackFiles(packRoot, concurrency) {
  const walked = await walkFilesSorted(packRoot);
  const hashed = await runBoundedPool(walked, concurrency, async (item) => ({
    rel: item.rel,
    pin: await hashFileRecord(item.full),
  }));
  /** @type {Record<string, FilePin>} */
  const files = {};
  for (const entry of hashed) {
    files[entry.rel] = entry.pin;
  }
  return files;
}

/**
 * @param {string} packRoot
 * @returns {Promise<boolean>}
 */
async function dirExists(packRoot) {
  try {
    return (await stat(packRoot)).isDirectory();
  } catch {
    /* expected: synthetic test roots may omit optional pack trees */
    return false;
  }
}

/**
 * @param {{
 *   distDir: string,
 *   packId: number,
 *   verifiedPackPins: Record<string, Record<string, FilePin>> | undefined,
 *   slimInfo: { file: string, bytes: number, sha256: string, fullBytes: number } | null,
 *   concurrency: number,
 * }} opts
 * @returns {Promise<PackV2Record>}
 */
async function buildSinglePackEntry({ distDir, packId, verifiedPackPins, slimInfo, concurrency }) {
  const dir = PACK_DIR_BY_ID[packId];
  const packRoot = join(distDir, dir);
  if (!(await dirExists(packRoot))) {
    return {
      id: packId,
      dir,
      present: false,
      fileCount: 0,
      totalBytes: 0,
      boot: { manifest: null, files: [] },
      files: {},
    };
  }
  const inherited = verifiedPackPins && Object.hasOwn(verifiedPackPins, dir) ? verifiedPackPins[dir] : null;
  const packSlim = packId === 6 ? slimInfo : null;
  const files = inherited
    ? await collectInheritedPackFiles(packRoot, inherited, packSlim)
    : await collectHashedPackFiles(packRoot, concurrency);
  const keys = Object.keys(files);
  let totalBytes = 0;
  for (const rel of keys) totalBytes += files[rel].bytes;
  return {
    id: packId,
    dir,
    present: true,
    fileCount: keys.length,
    totalBytes,
    boot: buildBootProjection(packId, dir, files, packSlim),
    files,
  };
}

/**
 * Build a canonical, deterministic `pack-manifest.v2.json` document from verified `dist/` outputs.
 * Contains no wall-clock timestamps so identical builds emit byte-identical output.
 * @param {{
 *   distDir: string,
 *   selectedPacks: readonly number[],
 *   audioMode: string,
 *   siteLimitBytes: number,
 *   otherDistBytes: number,
 *   buildId: string,
 *   bundle: BundleDeliveryMeta,
 *   verifiedPackPins?: Record<string, Record<string, FilePin>>,
 *   slimInfo?: { file: string, bytes: number, sha256: string, fullBytes: number } | null,
 *   concurrency?: number,
 * }} opts
 * @returns {Promise<{ doc: PackManifestV2Doc, text: string, bytes: number, sha256: string }>}
 */
export async function buildPackManifestV2({
  distDir,
  selectedPacks,
  audioMode,
  siteLimitBytes,
  otherDistBytes,
  buildId,
  bundle,
  verifiedPackPins,
  slimInfo = null,
  concurrency = 24,
}) {
  const sortedPacks = [...new Set(selectedPacks)].sort((a, b) => a - b);
  const packEntries = await Promise.all(sortedPacks.map((packId) => buildSinglePackEntry({
    distDir, packId, verifiedPackPins, slimInfo, concurrency,
  })));

  /** @type {Record<string, PackV2Record>} */
  const packs = {};
  let presentPacks = 0;
  let totalFiles = 0;
  let totalBytes = 0;
  for (const entry of packEntries) {
    packs[String(entry.id)] = entry;
    if (entry.present) presentPacks += 1;
    totalFiles += entry.fileCount;
    totalBytes += entry.totalBytes;
  }

  const sortedBundleFiles = [...bundle.files]
    .sort((a, b) => compareAscii(a.file, b.file))
    .map((f) => ({ file: f.file, bytes: f.bytes, sha256: f.sha256 }));

  /** @type {PackManifestV2Doc} */
  const doc = {
    schema: PACK_MANIFEST_V2_SCHEMA,
    delivery: {
      packs: sortedPacks,
      audioMode,
      withinSiteLimit: true,
      siteLimitBytes,
      buildId,
      bundle: {
        dir: bundle.dir,
        entryFile: bundle.entryFile,
        workerFile: bundle.workerFile ?? null,
        bytes: bundle.bytes,
        files: sortedBundleFiles,
      },
    },
    summary: {
      packCount: sortedPacks.length,
      presentPacks,
      totalFiles,
      totalBytes,
    },
    packs,
  };

  let text = `${JSON.stringify(doc)}\n`;
  let bytes = Buffer.byteLength(text, 'utf8');
  const fits = (otherDistBytes + bytes) <= siteLimitBytes;
  if (!fits) {
    doc.delivery.withinSiteLimit = false;
    text = `${JSON.stringify(doc)}\n`;
    bytes = Buffer.byteLength(text, 'utf8');
  }
  return { doc, text, bytes, sha256: sha256Hex(Buffer.from(text, 'utf8')) };
}

/**
 * @param {unknown} v
 * @returns {v is Record<string, unknown>}
 */
function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

/**
 * @param {unknown} v
 * @returns {v is number}
 */
function isNonNegInt(v) {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

/**
 * @param {unknown} bundle
 * @param {string[]} errors
 */
function validateBundleMeta(bundle, errors) {
  if (!isPlainObject(bundle)) {
    errors.push('delivery.bundle must be an object');
    return;
  }
  if (bundle.dir !== 'b') errors.push('delivery.bundle.dir must be "b"');
  if (typeof bundle.entryFile !== 'string' || !ENTRY_FILE_RE.test(bundle.entryFile)) {
    errors.push('delivery.bundle.entryFile must match entry.<hash>.js');
  }
  if (bundle.workerFile !== null && (typeof bundle.workerFile !== 'string' || !WORKER_FILE_RE.test(bundle.workerFile))) {
    errors.push('delivery.bundle.workerFile must be null or decode-worker.<hash>.js');
  }
  if (!isNonNegInt(bundle.bytes)) errors.push('delivery.bundle.bytes must be a non-negative integer');
  if (!Array.isArray(bundle.files) || bundle.files.length === 0) {
    errors.push('delivery.bundle.files must be a non-empty array');
    return;
  }
  let sum = 0;
  let prev = '';
  for (const item of bundle.files) {
    if (!isPlainObject(item) || typeof item.file !== 'string' || !isNonNegInt(item.bytes)
      || typeof item.sha256 !== 'string' || !SHA256_RE.test(item.sha256)) {
      errors.push('delivery.bundle.files contains a malformed file record');
      continue;
    }
    if (prev && compareAscii(prev, item.file) >= 0) {
      errors.push(`delivery.bundle.files is not strictly sorted at '${item.file}'`);
    }
    prev = item.file;
    sum += item.bytes;
  }
  if (isNonNegInt(bundle.bytes) && sum !== bundle.bytes) {
    errors.push(`delivery.bundle.bytes (${bundle.bytes}) != sum of bundle file bytes (${sum})`);
  }
}

/**
 * @param {unknown} delivery
 * @param {string[]} errors
 * @returns {number[]}
 */
function validateDelivery(delivery, errors) {
  if (!isPlainObject(delivery)) {
    errors.push('delivery must be an object');
    return [];
  }
  if (!Array.isArray(delivery.packs) || delivery.packs.length === 0) {
    errors.push('delivery.packs must be a non-empty array');
    return [];
  }
  /** @type {number[]} */
  const packs = [];
  let prevId = 0;
  for (const id of delivery.packs) {
    if (typeof id !== 'number' || !Number.isInteger(id) || !Object.hasOwn(PACK_DIR_BY_ID, id)) {
      errors.push(`delivery.packs contains invalid pack id '${String(id)}'`);
      continue;
    }
    if (id <= prevId) errors.push(`delivery.packs must be strictly sorted unique ids (saw ${id} after ${prevId})`);
    prevId = id;
    packs.push(id);
  }
  if (typeof delivery.audioMode !== 'string' || !VALID_AUDIO_MODES.has(delivery.audioMode)) {
    errors.push(`delivery.audioMode '${String(delivery.audioMode)}' is unsupported`);
  }
  if (typeof delivery.withinSiteLimit !== 'boolean') errors.push('delivery.withinSiteLimit must be boolean');
  if (!isNonNegInt(delivery.siteLimitBytes) || delivery.siteLimitBytes === 0) {
    errors.push('delivery.siteLimitBytes must be a positive integer');
  }
  if (typeof delivery.buildId !== 'string' || !BUILD_ID_RE.test(delivery.buildId)) {
    errors.push('delivery.buildId must be a 12-hex string');
  }
  validateBundleMeta(delivery.bundle, errors);
  return packs;
}

/**
 * @param {string} label
 * @param {unknown} files
 * @param {string[]} errors
 * @returns {{ count: number, bytes: number }}
 */
function validatePackFiles(label, files, errors) {
  if (!isPlainObject(files)) {
    errors.push(`${label}.files must be an object`);
    return { count: 0, bytes: 0 };
  }
  const keys = Object.keys(files);
  let bytes = 0;
  let prev = '';
  for (const rel of keys) {
    if (prev && compareAscii(prev, rel) >= 0) {
      errors.push(`${label}.files keys must be strictly ASCII-sorted at '${rel}'`);
    }
    prev = rel;
    const pin = files[rel];
    if (!isPlainObject(pin) || !isNonNegInt(pin.bytes)
      || typeof pin.sha256 !== 'string' || !SHA256_RE.test(pin.sha256)) {
      errors.push(`${label}.files['${rel}'] must carry integer bytes and 64-hex sha256`);
      continue;
    }
    bytes += pin.bytes;
  }
  return { count: keys.length, bytes };
}

/**
 * @param {string} label
 * @param {string} dir
 * @param {boolean} present
 * @param {unknown} boot
 * @param {Record<string, unknown>} files
 * @param {string[]} errors
 */
function validatePackBoot(label, dir, present, boot, files, errors) {
  if (!isPlainObject(boot)) {
    errors.push(`${label}.boot must be an object`);
    return;
  }
  if (boot.manifest !== null && typeof boot.manifest !== 'string') {
    errors.push(`${label}.boot.manifest must be string or null`);
  }
  if (!Array.isArray(boot.files) || boot.files.some((f) => typeof f !== 'string')) {
    errors.push(`${label}.boot.files must be an array of strings`);
    return;
  }
  if (!present) return;
  const prefix = `${dir}/`;
  for (const entry of boot.files) {
    if (!entry.startsWith(prefix) || !Object.hasOwn(files, entry.slice(prefix.length))) {
      errors.push(`${label}.boot.files entry '${entry}' is not backed by ${label}.files`);
    }
  }
  if (typeof boot.manifest === 'string') {
    if (!boot.manifest.startsWith(prefix) || !Object.hasOwn(files, boot.manifest.slice(prefix.length))) {
      errors.push(`${label}.boot.manifest '${boot.manifest}' is not backed by ${label}.files`);
    }
  }
}

/**
 * @param {number} packId
 * @param {unknown} entry
 * @param {string[]} errors
 * @returns {{ present: boolean, files: number, bytes: number }}
 */
function validatePackEntry(packId, entry, errors) {
  const label = `packs['${packId}']`;
  if (!isPlainObject(entry)) {
    errors.push(`${label} must be an object`);
    return { present: false, files: 0, bytes: 0 };
  }
  const expectedDir = PACK_DIR_BY_ID[packId];
  if (entry.id !== packId) errors.push(`${label}.id must equal ${packId}`);
  if (entry.dir !== expectedDir) errors.push(`${label}.dir must equal '${expectedDir}'`);
  if (typeof entry.present !== 'boolean') errors.push(`${label}.present must be boolean`);
  const measured = validatePackFiles(label, entry.files, errors);
  if (entry.fileCount !== measured.count) {
    errors.push(`${label}.fileCount (${String(entry.fileCount)}) != files length (${measured.count})`);
  }
  if (entry.totalBytes !== measured.bytes) {
    errors.push(`${label}.totalBytes (${String(entry.totalBytes)}) != sum of file bytes (${measured.bytes})`);
  }
  if (isPlainObject(entry.files)) {
    validatePackBoot(label, expectedDir, entry.present === true, entry.boot, entry.files, errors);
  }
  return { present: entry.present === true, files: measured.count, bytes: measured.bytes };
}

/**
 * Pure validator for `pack-manifest.v2.json`.
 * @param {unknown} doc
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validatePackManifestV2(doc) {
  /** @type {string[]} */
  const errors = [];
  if (!isPlainObject(doc)) {
    return { ok: false, errors: ['manifest v2 document must be a plain object'] };
  }
  if (doc.schema !== PACK_MANIFEST_V2_SCHEMA) {
    errors.push(`schema must be '${PACK_MANIFEST_V2_SCHEMA}' (got '${String(doc.schema)}')`);
  }
  const deliveryPacks = validateDelivery(doc.delivery, errors);
  if (!isPlainObject(doc.packs)) {
    errors.push('packs must be an object');
    return { ok: false, errors };
  }
  const expectedKeys = deliveryPacks.map(String);
  const actualKeys = Object.keys(doc.packs).sort(compareAscii);
  if (expectedKeys.join(',') !== actualKeys.join(',')) {
    errors.push(`packs keys [${actualKeys.join(',')}] != delivery.packs [${expectedKeys.join(',')}]`);
  }
  let presentPacks = 0;
  let totalFiles = 0;
  let totalBytes = 0;
  for (const id of deliveryPacks) {
    const res = validatePackEntry(id, doc.packs[String(id)], errors);
    if (res.present) presentPacks += 1;
    totalFiles += res.files;
    totalBytes += res.bytes;
  }
  if (!isPlainObject(doc.summary)) {
    errors.push('summary must be an object');
  } else {
    if (doc.summary.packCount !== deliveryPacks.length) errors.push('summary.packCount mismatch');
    if (doc.summary.presentPacks !== presentPacks) errors.push('summary.presentPacks mismatch');
    if (doc.summary.totalFiles !== totalFiles) errors.push('summary.totalFiles mismatch');
    if (doc.summary.totalBytes !== totalBytes) errors.push('summary.totalBytes mismatch');
  }
  return { ok: errors.length === 0, errors };
}
