/** Build public/assets/font.json from exact native font records.
 *
 * Defaults read the extracted records:
 *   .analysis/records/0461-19f61957.bin (t/RFTC 199B)
 *   .analysis/records/0462-19f61959.bin (t/RFTE 1045B)
 *   .analysis/records/0463-19f6195f.bin (t/RFTK 7920B)
 *   .analysis/records/0464-19f61968.bin (t/RFTT 4700B)
 * Explicit --rftc/--rfte/--rftk/--rftt paths override individual inputs;
 * --records-dir and --output override the defaults. Exact byte lengths
 * are verified before anything is written. No network, no dependencies
 * beyond node:fs/path/crypto. Raw binaries never ship; only the derived
 * JSON is written.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RFTC_LENGTH, RFTE_LENGTH, RFTK_LENGTH, RFTT_LENGTH, KS_COUNT,
  ksIndexForPair, composeKoreanGlyphBytes, rowUnionOfAll,
  KS_LEAD_MIN, KS_LEAD_MAX, KS_TRAIL_MIN, KS_TRAIL_MAX,
} from '../src/render/font.js';

const DEFAULT_FILES = {
  rftc: '.analysis/records/0461-19f61957.bin',
  rfte: '.analysis/records/0462-19f61959.bin',
  rftk: '.analysis/records/0463-19f6195f.bin',
  rftt: '.analysis/records/0464-19f61968.bin',
};

const EXPECTED = {
  rftc: { recordIndex: 461, name: 't/RFTC', size: RFTC_LENGTH },
  rfte: { recordIndex: 462, name: 't/RFTE', size: RFTE_LENGTH },
  rftk: { recordIndex: 463, name: 't/RFTK', size: RFTK_LENGTH },
  rftt: { recordIndex: 464, name: 't/RFTT', size: RFTT_LENGTH },
};

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function parseArgs(argv) {
  const opts = { recordsDir: null, output: 'public/assets/font.json', explicit: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--records-dir') opts.recordsDir = argv[++i];
    else if (a === '--output') opts.output = argv[++i];
    else if (a === '--rftc') opts.explicit.rftc = argv[++i];
    else if (a === '--rfte') opts.explicit.rfte = argv[++i];
    else if (a === '--rftk') opts.explicit.rftk = argv[++i];
    else if (a === '--rftt') opts.explicit.rftt = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log('usage: node scripts/extract_font.mjs [--records-dir DIR] [--output FILE] [--rftc P --rfte P --rftk P --rftt P]');
      process.exit(0);
    } else {
      throw new Error(`font: unknown argument ${a}`);
    }
  }
  if (!opts.recordsDir) {
    const here = path.dirname(fileURLToPath(import.meta.url));
    opts.recordsDir = path.resolve(here, '..', '.analysis', 'records');
  }
  return opts;
}

function resolveInput(kind, opts) {
  if (opts.explicit[kind]) return path.resolve(opts.explicit[kind]);
  return path.resolve(path.join(opts.recordsDir, path.basename(DEFAULT_FILES[kind])));
}

function loadExact(filePath, expectedLength, what) {
  let bytes;
  try {
    bytes = readFileSync(filePath);
  } catch (err) {
    throw new Error(`font: cannot read ${what} at ${filePath}: ${err.message}`);
  }
  if (bytes.length !== expectedLength) {
    throw new Error(`font: ${what} length ${bytes.length} != ${expectedLength} at ${filePath}`);
  }
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length);
}

export function buildFont({ rftcPath, rftePath, rftkPath, rfttPath } = {}) {
  const C = loadExact(rftcPath, RFTC_LENGTH, 't/RFTC');
  const E = loadExact(rftePath, RFTE_LENGTH, 't/RFTE');
  const K = loadExact(rftkPath, RFTK_LENGTH, 't/RFTK');
  const T = loadExact(rfttPath, RFTT_LENGTH, 't/RFTT');

  const decoder = new TextDecoder('euc-kr', { fatal: true });
  const unicodeKeys = new Array(KS_COUNT);
  const koreanBytes = new Uint8Array(KS_COUNT * 22);
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) {
    for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
      const idx = ksIndexForPair(lead, trail);
      let key;
      try {
        key = decoder.decode(Uint8Array.of(lead, trail));
      } catch (err) {
        throw new Error(`font: euc-kr decode failed at idx ${idx}: ${err.message}`);
      }
      if ([...key].length !== 1) throw new Error(`font: idx ${idx} decoded to non-single char`);
      unicodeKeys[idx] = key;
      const glyph = composeKoreanGlyphBytes(C, K, T, idx);
      koreanBytes.set(glyph, idx * 22);
    }
  }
  const seen = new Set(unicodeKeys);
  if (seen.size !== KS_COUNT) throw new Error('font: duplicate unicode keys across 2350 pairs');

  const union = rowUnionOfAll(koreanBytes);
  if (union !== 0xffc0) {
    throw new Error(`font: row union 0x${union.toString(16)} != 0xffc0 (native composition drift)`);
  }

  return {
    fontJson: {
      schemaVersion: 1,
      source: {
        rftc: { ...EXPECTED.rftc, sha256: sha256(C) },
        rfte: { ...EXPECTED.rfte, sha256: sha256(E) },
        rftk: { ...EXPECTED.rftk, sha256: sha256(K) },
        rftt: { ...EXPECTED.rftt, sha256: sha256(T) },
      },
      metrics: {
        koreanAdvance: 11, koreanRows: 11, koreanCols: 16,
        asciiAdvance: 7, asciiRows: 11, asciiCols: 8, asciiBaselineShift: 2,
        lineHeight: 15, dialogueWidth: 218, dialogueMaxLines: 3,
        rowUnion: '0xffc0', glyphCount: KS_COUNT, asciiCount: 95,
      },
      asciiBytes: [...E],
      koreanBytes: [...koreanBytes],
      unicodeKeys,
    },
    provenance: {
      rftc: sha256(C), rfte: sha256(E), rftk: sha256(K), rftt: sha256(T), rowUnion: `0x${union.toString(16)}`,
    },
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const rftcPath = resolveInput('rftc', opts);
  const rftePath = resolveInput('rfte', opts);
  const rftkPath = resolveInput('rftk', opts);
  const rfttPath = resolveInput('rftt', opts);
  const { fontJson, provenance } = buildFont({ rftcPath, rftePath, rftkPath, rfttPath });
  const output = path.resolve(opts.output);
  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(fontJson, null, 2) + '\n', 'utf-8');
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
