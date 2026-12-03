/** Build public/assets/linked-text.json from exact native linked-text banks.
 *
 * Native bank framing (same family as t/RTGM, ARM verified):
 * - [u16LE totalSize][u16LE count][u16LE offsets[count]]
 *   [NUL-terminated CP949 strings], exact EOF, zero trailing bytes.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkManifestRecords,
  decodeLinkedTextBank,
  loadExactFile,
  parseExtractorArgs,
} from './lib/extract-common.mjs';

const FORMAT = 'roomofprey-linked-text-v1';

const EXPECTED = {
  load: { file: '0470-19fd7746.bin', recordIndex: 470, name: 't/_T_L', size: 171, sha256: '4073d38d5adf497af596469700d4e85d43a666acef3311376ce8be194c568bd0', headerOffset: 3799714, payloadOffset: 3799722, count: 9 },
  credits: { file: '0476-19fd774d.bin', recordIndex: 476, name: 't/_T_S', size: 353, sha256: '677bbe226dbea6fd8afa607111687735bafccd7e8e2f64ec7ea9ee8134f237c4', headerOffset: 3802746, payloadOffset: 3802754, count: 2 },
};

const BANK_KEYS = ['load', 'credits'];

function parseArgs(argv) {
  return parseExtractorArgs(argv, {
    label: 'linked-text',
    defaultOutput: 'public/assets/linked-text.json',
    usage: 'usage: node scripts/extract_linked_text.mjs [--records-dir DIR] [--manifest FILE] [--output FILE]',
  });
}

export function buildLinkedText({ recordsDir, manifestPath } = {}) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dir = recordsDir || path.resolve(here, '..', '.analysis', 'records');
  const manifestFile = manifestPath || path.resolve(here, '..', 'public', 'assets', 'manifest.json');
  checkManifestRecords(manifestFile, EXPECTED, BANK_KEYS, 'linked-text');

  const banks = {};
  const sources = {};
  for (const key of BANK_KEYS) {
    const exp = EXPECTED[key];
    const bytes = loadExactFile(path.join(dir, exp.file), {
      size: exp.size,
      sha256: exp.sha256,
      label: 'linked-text',
      name: exp.name,
    });
    const decoded = decodeLinkedTextBank(bytes, {
      expectedSize: exp.size,
      expectedCount: exp.count,
      label: 'linked-text',
      bankName: exp.name,
      requireIncreasing: true,
    });
    banks[key] = { bank: exp.name, ...decoded };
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
