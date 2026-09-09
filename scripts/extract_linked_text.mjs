/** Build public/assets/linked-text.json from exact native linked-text banks.
 *
 * Native bank framing (same family as t/RTGM, ARM verified):
 * - [u16LE totalSize][u16LE count][u16LE offsets[count]]
 *   [NUL-terminated CP949 strings], exact EOF, zero trailing bytes.
 * - `getLinkedTextSize` caps scans at 1000 bytes; every entry here ends
 *   in exactly one NUL.
 *
 * Banks extracted (evidence-driven, not exhaustive):
 * - t/_T_L (171B, 9 entries): load-menu flow strings — new-data write,
 *   load-data start, OK/CANCEL, no-data, overwrite warning, continue,
 *   second-cycle retry, plus six literal '?' bytes (0x3F, preserved
 *   verbatim; not a decode failure).
 * - t/_T_S (353B, 2 entries): the original credits roll — full Cast /
 *   Credit staff roll ending in "THE END". This is the GameOver kind-2
 *   happy-ending content (GameOver_StepLoad also selects BGM 7).
 *
 * Defaults read .analysis/records/*.bin plus public/assets/manifest.json
 * for provenance. Exact sizes, SHA256, counts, offsets and EOF are
 * verified before anything is written. CP949 strings are decoded with
 * TextDecoder('euc-kr', fatal) and stored verbatim with no rewriting.
 * No network, no dependencies beyond node:fs/path/crypto. Raw binaries
 * never ship; only derived JSON ships.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FORMAT = 'roomofprey-linked-text-v1';

const EXPECTED = {
  load: { file: '0470-19fd7746.bin', recordIndex: 470, name: 't/_T_L', size: 171, sha256: '4073d38d5adf497af596469700d4e85d43a666acef3311376ce8be194c568bd0', headerOffset: 3799714, payloadOffset: 3799722, count: 9 },
  credits: { file: '0476-19fd774d.bin', recordIndex: 476, name: 't/_T_S', size: 353, sha256: '677bbe226dbea6fd8afa607111687735bafccd7e8e2f64ec7ea9ee8134f237c4', headerOffset: 3802746, payloadOffset: 3802754, count: 2 },
};

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function parseArgs(argv) {
  const opts = { recordsDir: null, manifest: null, output: 'public/assets/linked-text.json' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--records-dir') opts.recordsDir = argv[++i];
    else if (a === '--manifest') opts.manifest = argv[++i];
    else if (a === '--output') opts.output = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log('usage: node scripts/extract_linked_text.mjs [--records-dir DIR] [--manifest FILE] [--output FILE]');
      process.exit(0);
    } else throw new Error(`linked-text: unknown argument ${a}`);
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  if (!opts.recordsDir) opts.recordsDir = path.resolve(here, '..', '.analysis', 'records');
  if (!opts.manifest) opts.manifest = path.resolve(here, '..', 'public', 'assets', 'manifest.json');
  return opts;
}

function loadExact(recordsDir, key) {
  const exp = EXPECTED[key];
  const filePath = path.join(recordsDir, exp.file);
  let bytes;
  try {
    bytes = readFileSync(filePath);
  } catch (err) {
    throw new Error(`linked-text: cannot read ${exp.name} at ${filePath}: ${err.message}`);
  }
  if (bytes.length !== exp.size) {
    throw new Error(`linked-text: ${exp.name} length ${bytes.length} != ${exp.size}`);
  }
  const digest = sha256(bytes);
  if (digest !== exp.sha256) throw new Error(`linked-text: ${exp.name} sha256 mismatch`);
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length);
}

function checkManifest(manifestPath) {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  } catch (err) {
    throw new Error(`linked-text: cannot read manifest at ${manifestPath}: ${err.message}`);
  }
  const byName = new Map((manifest.records || []).map((r) => [r.name, r]));
  for (const key of ['load', 'credits']) {
    const exp = EXPECTED[key];
    const rec = byName.get(exp.name);
    if (!rec) throw new Error(`linked-text: manifest missing ${exp.name}`);
    if (rec.size !== exp.size || rec.sha256 !== exp.sha256 || rec.index !== exp.recordIndex) {
      throw new Error(`linked-text: manifest mismatch for ${exp.name}`);
    }
    if (rec.headerOffset !== exp.headerOffset || rec.payloadOffset !== exp.payloadOffset) {
      throw new Error(`linked-text: manifest offset mismatch for ${exp.name}`);
    }
  }
  return manifest;
}

export function buildLinkedText({ recordsDir, manifestPath } = {}) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dir = recordsDir || path.resolve(here, '..', '.analysis', 'records');
  const manifestFile = manifestPath || path.resolve(here, '..', 'public', 'assets', 'manifest.json');
  checkManifest(manifestFile);
  const decoder = new TextDecoder('euc-kr', { fatal: true });
  const decode = (slice, what) => {
    try {
      return decoder.decode(slice);
    } catch (err) {
      throw new Error(`linked-text: CP949 decode failed for ${what}: ${err.message}`);
    }
  };

  const banks = {};
  const sources = {};
  for (const key of ['load', 'credits']) {
    const exp = EXPECTED[key];
    const bytes = loadExact(dir, key);
    const totalSize = bytes[0] | (bytes[1] << 8);
    const count = bytes[2] | (bytes[3] << 8);
    if (totalSize !== exp.size || count !== exp.count || bytes.length !== exp.size) {
      throw new Error(`linked-text: ${exp.name} header ${totalSize}/${count}/${bytes.length} mismatch`);
    }
    const offsets = [];
    for (let i = 0; i < count; i++) offsets.push(bytes[4 + i * 2] | (bytes[4 + i * 2 + 1] << 8));
    if (offsets[0] !== 4 + count * 2) throw new Error(`linked-text: ${exp.name} first offset mismatch`);
    for (let i = 1; i < count; i++) {
      if (!(offsets[i] > offsets[i - 1])) throw new Error(`linked-text: ${exp.name} entry ${i} not increasing`);
    }
    const entries = offsets.map((start, id) => {
      const end = id + 1 < count ? offsets[id + 1] : totalSize;
      if (!(start < end && end <= totalSize)) throw new Error(`linked-text: ${exp.name} entry ${id} bounds`);
      if (bytes[end - 1] !== 0) throw new Error(`linked-text: ${exp.name} entry ${id} missing NUL`);
      const text = decode(bytes.slice(start, end - 1), `${exp.name}[${id}]`);
      return { id, byteOffset: start, size: end - start, text };
    });
    banks[key] = { bank: exp.name, size: totalSize, count, offsets, entries };
    sources[key] = { ...exp };
  }

  // Native-known anchors (never rewritten, only asserted).
  const loadEntries = banks.load.entries;
  if (loadEntries[0].text !== '신규 데이터를 작성합니다') throw new Error('linked-text: t/_T_L entry 0 mismatch');
  if (loadEntries[6].text !== '이어하기') throw new Error('linked-text: t/_T_L entry 6 mismatch');
  if (loadEntries[7].text !== '2회차 재도전') throw new Error('linked-text: t/_T_L entry 7 mismatch');
  const creditsEntries = banks.credits.entries;
  if (!creditsEntries[0].text.startsWith('Cast;')) throw new Error('linked-text: t/_T_S credits roll mismatch');
  if (creditsEntries[1].text !== 'THE END') throw new Error('linked-text: t/_T_S THE END mismatch');

  return {
    linkedJson: {
      format: FORMAT,
      schemaVersion: 1,
      sources,
      banks,
      diagnostics: {
        decoder: "TextDecoder('euc-kr', fatal) (WHATWG euc-kr = windows-949/CP949)",
        framing: '[u16LE totalSize][u16LE count][u16LE offsets[count]] NUL-terminated strings, exact EOF',
        allBytesConsumed: true,
      },
    },
    provenance: { format: FORMAT, banks: { load: 9, credits: 2 } },
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { linkedJson, provenance } = buildLinkedText({ recordsDir: path.resolve(opts.recordsDir), manifestPath: path.resolve(opts.manifest) });
  const output = path.resolve(opts.output);
  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(linkedJson, null, 2) + '\n', 'utf-8');
  console.log(JSON.stringify({ output, ...provenance }, null, 2));
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  try {
    main();
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
