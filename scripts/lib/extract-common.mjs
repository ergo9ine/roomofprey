// @ts-check
/** Shared deterministic Node.js extractor helpers for Pack 1/2/3 catalogs,
 *  linked-text banks, minigames, and HNF/RFT bitmap fonts. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const CP949_DECODER = new TextDecoder('euc-kr', { fatal: true });
const HNF_MAGIC = [0x48, 0x4e, 0x46]; // "HNF"

export function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function toSigned8(b) {
  return b > 127 ? b - 256 : b;
}

export function decodeCp949(slice, label, what) {
  try {
    return CP949_DECODER.decode(slice);
  } catch (err) {
    throw new Error(`${label}: CP949 decode failed for ${what}: ${err.message}`, { cause: err });
  }
}

/**
 * Parse standard extractor CLI args (`--records-dir`, `--manifest`, `--output`, plus optional flags).
 * @param {readonly string[]} argv
 * @param {{
 *   label?: string,
 *   defaultOutput?: string | null,
 *   defaultRecordsDir?: string,
 *   defaultManifest?: string,
 *   includeManifest?: boolean,
 *   extraFlags?: Record<string, string>,
 *   usage?: string,
 * }} [options]
 */
export function parseExtractorArgs(argv, {
  label,
  defaultOutput,
  defaultRecordsDir = path.join(REPO_ROOT, '.analysis', 'records'),
  defaultManifest = path.join(REPO_ROOT, 'public', 'assets', 'manifest.json'),
  includeManifest = true,
  extraFlags = {},
  usage = '',
} = {}) {
  const opts = {
    recordsDir: null,
    output: defaultOutput,
    explicit: {},
  };
  if (includeManifest) opts.manifest = null;

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--records-dir') opts.recordsDir = argv[++i];
    else if (includeManifest && a === '--manifest') opts.manifest = argv[++i];
    else if (a === '--output') opts.output = argv[++i];
    else if (Object.hasOwn(extraFlags, a)) {
      const target = extraFlags[a];
      opts.explicit[target] = argv[++i];
    } else if (a === '--help' || a === '-h') {
      if (usage) console.log(usage);
      process.exit(0);
    } else {
      throw new Error(`${label}: unknown argument ${a}`);
    }
  }
  if (!opts.recordsDir && defaultRecordsDir) opts.recordsDir = defaultRecordsDir;
  if (includeManifest && !opts.manifest && defaultManifest) opts.manifest = defaultManifest;
  return opts;
}

/** Read a binary file and verify exact byte length and optional SHA-256 digest. */
export function loadExactFile(filePath, { size = null, sha256 = null, label = 'extract', name = filePath } = {}) {
  let bytes;
  try {
    bytes = readFileSync(filePath);
  } catch (err) {
    throw new Error(`${label}: cannot read ${name} at ${filePath}: ${err.message}`, { cause: err });
  }
  if (size !== null && bytes.length !== size) {
    throw new Error(`${label}: ${name} length ${bytes.length} != ${size}`);
  }
  if (sha256 !== null) {
    const digest = sha256Hex(bytes);
    if (digest !== sha256) throw new Error(`${label}: ${name} sha256 mismatch`);
  }
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length);
}

/** Verify expected record metadata (index, size, sha256, optional offsets) against `manifest.json`. */
export function checkManifestRecords(manifestPath, expectedMap, keys, label) {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  } catch (err) {
    throw new Error(`${label}: cannot read manifest at ${manifestPath}: ${err.message}`, { cause: err });
  }
  const byName = new Map((manifest.records || []).map((r) => [r.name, r]));
  for (const key of keys) {
    const exp = expectedMap[key];
    const rec = byName.get(exp.name);
    if (!rec) throw new Error(`${label}: manifest missing ${exp.name}`);
    if (rec.size !== exp.size || rec.sha256 !== exp.sha256 || rec.index !== exp.recordIndex) {
      throw new Error(`${label}: manifest mismatch for ${exp.name}`);
    }
    if (exp.headerOffset !== undefined && (rec.headerOffset !== exp.headerOffset || rec.payloadOffset !== exp.payloadOffset)) {
      throw new Error(`${label}: manifest offset mismatch for ${exp.name}`);
    }
  }
  return manifest;
}

/** Decode `[u16 totalSize][u16 count][u16 offsets[count]][NUL-terminated CP949 strings]`. */
export function decodeLinkedTextBank(bytes, {
  expectedSize = bytes.length,
  expectedCount = null,
  label = 'linked-text',
  bankName = 'bank',
  requireIncreasing = false,
} = {}) {
  const totalSize = bytes[0] | (bytes[1] << 8);
  const count = bytes[2] | (bytes[3] << 8);
  if (totalSize !== expectedSize || bytes.length !== expectedSize || (expectedCount !== null && count !== expectedCount)) {
    throw new Error(`${label}: ${bankName} header ${totalSize}/${count}/${bytes.length} mismatch`);
  }
  const offsets = [];
  for (let i = 0; i < count; i += 1) {
    offsets.push(bytes[4 + i * 2] | (bytes[4 + i * 2 + 1] << 8));
  }
  if (offsets[0] !== 4 + count * 2) {
    throw new Error(`${label}: ${bankName} first offset mismatch`);
  }
  if (requireIncreasing) {
    for (let i = 1; i < count; i += 1) {
      if (!(offsets[i] > offsets[i - 1])) {
        throw new Error(`${label}: ${bankName} entry ${i} not increasing`);
      }
    }
  }
  const entries = offsets.map((start, id) => {
    const end = id + 1 < count ? offsets[id + 1] : totalSize;
    if (!(start < end && end <= totalSize)) {
      throw new Error(`${label}: ${bankName} entry ${id} bounds`);
    }
    if (bytes[end - 1] !== 0) {
      throw new Error(`${label}: ${bankName} entry ${id} missing NUL`);
    }
    const text = decodeCp949(bytes.slice(start, end - 1), label, `${bankName}[${id}]`);
    return { id, byteOffset: start, size: end - start, text };
  });
  return { size: totalSize, count, offsets, entries };
}

/** Validate and strip an HNF bitmap-font header (`"HNF"`, 6-byte or 9-byte header). */
export function stripHnfContainer(bytes, cols, rows, { label = 'font', what = 'HNF', checkNineByteSpan = false } = {}) {
  if (bytes.length < 6 || HNF_MAGIC.some((m, i) => bytes[i] !== m)) {
    throw new Error(`${label}: ${what} is not HNF-magic`);
  }
  const headerLen = bytes[3] === 0x00 && (!checkNineByteSpan || bytes.length - (cols * 2) * rows >= 9) ? 9 : 6;
  if (bytes.length < headerLen) throw new Error(`${label}: ${what} shorter than its header`);
  const w = bytes[4];
  const h = bytes[5];
  if (w !== cols || h !== rows) {
    throw new Error(`${label}: ${what} geometry ${w}x${h} != ${cols}x${rows}`);
  }
  return bytes.subarray(headerLen);
}
