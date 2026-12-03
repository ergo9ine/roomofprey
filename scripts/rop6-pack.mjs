#!/usr/bin/env node
/** Pack-6 offline-pack reader (회색도시 2 / Gray City 2) + `ftt\0` container model.
 *
 * Sources of truth (EVERY claim below re-derived from pack-6 bytes — no
 * pack-5 address is trusted):
 * - APK: `회색도시2_64bit_v5.apk` (1,213,607,070 B, 47 zip entries; the pack
 *   is `assets/game/city2.offline.pack`, STORED, 1,179,147,817 B).
 * - Pack: `.analysis/rop6/native/assets/game/city2.offline.pack` — plain ZIP,
 *   13,190 entries, ALL method 0/STORED, EOCD at 1,179,147,795.
 * - Guest binaries (pack-6, ARM32 LE):
 *   `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32`
 *   (9,792,160 B) and `libmyst2.theater.5579f076.arm32` (10,525,440 B).
 *   Literal evidence: `image%02d.png` @0x7b4774 (original) / @0x8613dc
 *   (theater); `script%03d.png` @0x7b436c / @0x860fd4; `sprite.png`
 *   @0x7b4360 / @0x860fc8; `gameui.png` @0x7b3810 / @0x860478; `slm.png`
 *   @0x7b36dc / @0x85c68c; `xlsx.png` @0x7b3728 / @0x860390; NEW in pack 6:
 *   `costume.png` @0x7b073c / @0x859328, `NanumBarunGothic.png` @0x7b0550 /
 *   @0x85913c (pack-5's `yba.png`/`NanumGothic.png` literals are ABSENT),
 *   `cmd.png` @0x85daec and `storage_align` @0x85f000 (theater ONLY).
 *
 * FORMAT VERDICT vs pack 5 (re-verified on pack-6 bytes + `src/render/rop6/ftt.js`):
 * - `ftt\0` magic (199/199 containers), 12-byte header, 4-byte root tag at +12.
 * - Checksum bit `lo&0x80` XOR fold key `0xca953de7` is settled by ARM32
 *   `movw #0x3de7 / movt #0xca95` pairs at 7+7 sites in original + theater
 *   (`src/render/rop6/ftt.js:18-47, 283-321`): `decodeEntry` verifies the
 *   XOR fold instead of refusing `0x80`.
 *
 * CLI (run from the repo root):
 *   node scripts/rop6-pack.mjs --list [--pack <path>]
 *   node scripts/rop6-pack.mjs --extract <name|hex:...> <out> [--pack <path>]
 *   node scripts/rop6-pack.mjs --census [--pack <path>]
 *   node scripts/rop6-pack.mjs --verify [--pack <path>]
 *
 * Exit: 0 ok / 1 usage or I/O error / 2 corrupt pack (fail closed).
 */
import { closeSync, existsSync, mkdirSync, openSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeFttEntry } from '../src/platform/primitives/ftt-container.js';
import { PackError } from '../src/platform/primitives/errors.js';
import {
  displayZipName,
  findEocd as findZipEocd,
  isUtf8CleanZipName,
  listZipEntries,
  localDataOffset as zipLocalDataOffset,
  readZipEntry,
  resolveZipSelector,
} from './lib/zip-reader.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_PACK = join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'game', 'city2.offline.pack');

const ZIP_OPTS = Object.freeze({
  prefix: 'rop6-pack: corrupt pack',
  code: 'ROP6_CORRUPT',
  label: 'rop6-pack',
  allowDeflate: false,
  deflateMessage: 'deflate entries not supported in pack (none present: census methods {"0":13190})',
});

function failCorrupt(message) {
  const error = new Error(`rop6-pack: corrupt pack: ${message}`);
  error.code = 'ROP6_CORRUPT';
  throw error;
}

/** Locate the end-of-central-directory record; returns its file offset. */
export function findEocd(fd, size) {
  return findZipEocd(fd, size, ZIP_OPTS);
}

/** Parse the central directory. Names stay raw Buffers (`nameRaw`).
 *  Reads the real central-directory CRC-32 at offset +16 via `zip-reader.mjs`. */
export function readCentralDirectory(packPath = DEFAULT_PACK) {
  return listZipEntries(packPath, ZIP_OPTS);
}

/** Best-effort display name: UTF-8 text plus a hex fallback marker. */
export function displayName(entry) {
  return displayZipName(entry);
}

export function isUtf8Clean(entry) {
  return isUtf8CleanZipName(entry);
}

export function localDataOffset(fd, entry) {
  return zipLocalDataOffset(fd, entry, ZIP_OPTS);
}

/** Extract one entry's bytes (STORED). The real central-directory crc32
 *  (offset +16) is verified over the bytes. */
export function extractEntry(packPath, selector) {
  const { entries } = readCentralDirectory(packPath);
  const entry = resolveZipSelector(entries, selector, 'rop6-pack');
  const fd = openSync(packPath, 'r');
  try {
    const out = readZipEntry(fd, entry, { ...ZIP_OPTS, verifyCrc: true });
    return { entry, data: out };
  } finally {
    closeSync(fd);
  }
}

export function kindOf(entry) {
  const name = entry.nameRaw.toString('utf8');
  if (name.endsWith('.mp3')) return 'mp3';
  if (name === 'image.png' || /^image\d{2,}\.png$/.test(name)) return 'imageContainer';
  if (name === 'gameui.png' || name === 'sprite.png' || name === 'slm.png'
    || name === 'costume.png') return 'resContainer';
  if (name === 'xlsx.png' || name === 'script000.png') return 'magic0';
  if (name === 'cmd.png' || name === '433.png' || name === 'libmyst2.png'
    || /^ftt/.test(name)) return 'odd';
  if (name === 'rList' || name === 'storage_align' || name === '.myst2_data_v1') return 'meta';
  return 'other';
}

/** Counts and byte totals by kind, plus method histogram. */
export function census(packPath = DEFAULT_PACK) {
  const { size, count, entries } = readCentralDirectory(packPath);
  const byKind = {};
  const methods = {};
  let payload = 0;
  for (const e of entries) {
    const kind = kindOf(e);
    byKind[kind] = byKind[kind] || { count: 0, bytes: 0 };
    byKind[kind].count += 1;
    byKind[kind].bytes += e.usize;
    methods[e.method] = (methods[e.method] || 0) + 1;
    payload += e.usize;
  }
  return { packPath, fileBytes: size, count, payloadBytes: payload, byKind, methods };
}

/** Local-vs-central coherence for every entry (names, methods, data ranges). */
export function verify(packPath = DEFAULT_PACK) {
  const { size, entries } = readCentralDirectory(packPath);
  const fd = openSync(packPath, 'r');
  try {
    for (const entry of entries) {
      const dataOff = localDataOffset(fd, entry);
      if (dataOff + entry.csize > size) failCorrupt(`data overruns EOF: ${displayName(entry)}`);
    }
  } finally {
    closeSync(fd);
  }
  return { checked: entries.length };
}

// ===========================================================================
// `ftt\0` whole-container walk helper (parsing/decoding lives in
// `src/platform/primitives/ftt-container.js`)
// ===========================================================================

/** Walk a parsed container, decoding every file leaf; returns a
 *  path -> {entry, decoded} map. Any refusal throws (fail closed). */
export function decodeAllChildren(bytes, parsed, name) {
  const kids = new Map();
  const walk = (list) => {
    for (const entry of list) {
      if (entry.file) {
        const dec = decodeFttEntry(bytes, entry, { name });
        if (dec.readBytes !== dec.spanBytes) {
          throw new PackError(
            'FTT_ERROR',
            `ftt: ${name}@+${entry.offset} bad span.read: span ${dec.spanBytes} != worker read ${dec.readBytes} at ${entry.path} (proven equal for 3,728/3,728 ftt children; divergence = unknown framing)`,
            { info: { container: name, offset: entry.offset, field: 'span.read' } },
          );
        }
        kids.set(entry.path, { entry, decoded: dec });
      } else if (entry.children) {
        walk(entry.children);
      }
    }
  };
  walk(parsed.entries);
  return kids;
}

async function main() {
  const argv = process.argv.slice(2);
  let packPath = DEFAULT_PACK;
  const packFlag = argv.indexOf('--pack');
  if (packFlag >= 0) {
    packPath = resolve(argv[packFlag + 1] || '');
    argv.splice(packFlag, 2);
  }
  if (!existsSync(packPath)) {
    console.error(`rop6-pack: pack not found: ${packPath}`);
    process.exit(1);
  }
  const [cmd, ...rest] = argv;
  try {
    if (cmd === '--list') {
      const { entries } = readCentralDirectory(packPath);
      for (const e of entries) {
        const disp = displayName(e);
        const hex = isUtf8Clean(e) ? '' : ` hex:${e.nameRaw.toString('hex')}`;
        console.log(`${e.method} ${e.usize} ${disp}${hex}`);
      }
    } else if (cmd === '--extract') {
      const [selector, out] = rest;
      if (!selector || !out) {
        console.error('usage: rop6-pack.mjs --extract <name|hex:...> <out> [--pack <path>]');
        process.exit(1);
      }
      const { data } = extractEntry(packPath, selector);
      mkdirSync(dirname(resolve(out)), { recursive: true });
      writeFileSync(resolve(out), data);
      console.log(`extracted ${data.length} bytes -> ${out}`);
    } else if (cmd === '--census') {
      console.log(JSON.stringify(census(packPath), null, 2));
    } else if (cmd === '--verify') {
      const { checked } = verify(packPath);
      console.log(`verify ok: ${checked} entries, local headers coherent`);
    } else {
      console.error('usage: rop6-pack.mjs <--list|--extract|--census|--verify> [...]');
      process.exit(1);
    }
  } catch (error) {
    if (error && error.code === 'ROP6_CORRUPT') {
      console.error(String((error && error.message) || error));
      process.exit(2);
    }
    throw error;
  }
}

const invoked = process.argv[1] ? resolve(process.argv[1]) : '';
if (invoked === fileURLToPath(import.meta.url)) await main();
