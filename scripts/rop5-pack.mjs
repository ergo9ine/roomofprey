#!/usr/bin/env node
/** Pack-5 offline-pack reader (회색도시 / Gray City).
 *
 * The offline pack is a PLAIN ZIP (PK\x03\x04) with STORED entries; some
 * entries may still use deflate, which is inflated with node's own `zlib`
 * (no npm dependency). Entry names are handled as RAW BYTES throughout: two
 * entries carry Korean UTF-8 names (`ftt윤바탕NNNNN.png`) whose bytes must
 * survive list/extract round-trips. Lookups accept the exact UTF-8 name or a
 * `hex:<lowercase-hex>` selector for byte-exact addressing.
 *
 * CLI (run from the repo root):
 *   node scripts/rop5-pack.mjs --list [--pack <path>]
 *   node scripts/rop5-pack.mjs --extract <name|hex:...> <out> [--pack <path>]
 *   node scripts/rop5-pack.mjs --census [--pack <path>]
 *   node scripts/rop5-pack.mjs --verify [--pack <path>]
 *   node scripts/rop5-pack.mjs --audio-census <out.json> [--pack <path>]
 *
 * Exit: 0 ok / 1 usage or I/O error / 2 corrupt pack (fail closed).
 */
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInflateRaw } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_PACK = join(ROOT, '.analysis', 'rop5', 'native', 'assets', 'game', 'city1.offline.pack');

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LH_SIG = 0x04034b50;

function failCorrupt(message) {
  const error = new Error(`rop5-pack: corrupt pack: ${message}`);
  error.code = 'ROP5_CORRUPT';
  throw error;
}

/** Read exactly `length` bytes at `position` (fail closed on short reads). */
function readAt(fd, position, length, what) {
  const buffer = Buffer.alloc(length);
  let done = 0;
  while (done < length) {
    const n = readSync(fd, buffer, done, length - done, position + done);
    if (n <= 0) failCorrupt(`short read in ${what} at ${position + done}`);
    done += n;
  }
  return buffer;
}

/** Locate the end-of-central-directory record; returns its file offset. */
export function findEocd(fd, size) {
  const tailLength = Math.min(size, 66000);
  const tail = readAt(fd, size - tailLength, tailLength, 'eocd scan');
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (tail.readUInt32LE(i) === EOCD_SIG) {
      const commentLength = tail.readUInt16LE(i + 20);
      if (i + 22 + commentLength === tail.length) return size - tailLength + i;
    }
  }
  failCorrupt('end-of-central-directory not found');
}

function inflateRawSync(cdata) {
  return new Promise((res, rej) => {
    const chunks = [];
    const inf = createInflateRaw();
    inf.on('data', (c) => chunks.push(c));
    inf.on('end', () => res(Buffer.concat(chunks)));
    inf.on('error', rej);
    inf.end(cdata);
  });
}

/** Parse the central directory. Names stay raw Buffers (`nameRaw`). */
export function readCentralDirectory(packPath = DEFAULT_PACK) {
  const fd = openSync(packPath, 'r');
  try {
    const size = fstatSync(fd).size;
    const eocd = findEocd(fd, size);
    const header = readAt(fd, eocd, 22, 'eocd');
    const count = header.readUInt16LE(10);
    const cdSize = header.readUInt32LE(12);
    const cdOff = header.readUInt32LE(16);
    const cd = readAt(fd, cdOff, cdSize, 'central directory');
    const entries = [];
    let o = 0;
    for (let i = 0; i < count; i += 1) {
      if (cd.readUInt32LE(o) !== CD_SIG) failCorrupt(`bad central sig at entry ${i}`);
      const method = cd.readUInt16LE(o + 10);
      const crc = cd.readUInt32LE(o + 14);
      const csize = cd.readUInt32LE(o + 20);
      const usize = cd.readUInt32LE(o + 24);
      const nl = cd.readUInt16LE(o + 28);
      const el = cd.readUInt16LE(o + 30);
      const cl = cd.readUInt16LE(o + 32);
      const lho = cd.readUInt32LE(o + 42);
      const nameRaw = Buffer.from(cd.subarray(o + 46, o + 46 + nl));
      entries.push({ index: i, nameRaw, method, crc, csize, usize, lho });
      o += 46 + nl + el + cl;
    }
    return { packPath, size, count, entries };
  } finally {
    closeSync(fd);
  }
}

/** Best-effort display name: UTF-8 text plus a hex fallback marker. */
export function displayName(entry) {
  const text = entry.nameRaw.toString('utf8');
  if (text.includes(String.fromCharCode(0xfffd))) return `hex:${entry.nameRaw.toString('hex')}`;
  return text;
}

export function isUtf8Clean(entry) {
  return !entry.nameRaw.toString('utf8').includes(String.fromCharCode(0xfffd));
}

function resolveSelector(entries, selector) {
  if (selector.startsWith('hex:')) {
    const want = selector.slice(4).toLowerCase();
    const found = entries.filter((e) => e.nameRaw.toString('hex') === want);
    if (found.length !== 1) throw new Error(`rop5-pack: hex selector matches ${found.length} entries`);
    return found[0];
  }
  const want = Buffer.from(selector, 'utf8');
  const found = entries.filter((e) => e.nameRaw.equals(want));
  if (found.length !== 1) throw new Error(`rop5-pack: name matches ${found.length} entries: ${selector}`);
  return found[0];
}

function localDataOffset(fd, entry) {
  const lh = readAt(fd, entry.lho, 30, `local header ${displayName(entry)}`);
  if (lh.readUInt32LE(0) !== LH_SIG) failCorrupt(`bad local sig for ${displayName(entry)}`);
  if (lh.readUInt16LE(8) !== entry.method) failCorrupt(`method mismatch for ${displayName(entry)}`);
  const nl = lh.readUInt16LE(26);
  const el = lh.readUInt16LE(28);
  const lname = readAt(fd, entry.lho + 30, nl, `local name ${displayName(entry)}`);
  if (!lname.equals(entry.nameRaw)) failCorrupt(`name mismatch for entry ${entry.index}`);
  return entry.lho + 30 + nl + el;
}

const REFERENCE_MANIFEST = join(ROOT, 'reference', 'assets', 'rop5', 'manifest.json');

/** Committed-bytes stand-in for a missing LOCAL pack. `.analysis/` is gitignored, so a clean checkout has no
 *  `city1.offline.pack`; the reviewed reference manifest pins every pack entry (4,394) by size + sha256 and
 *  `scripts/verify_extracted_assets.py --game 5` ties those pins to the pack's ZIP payloads, so the bytes are
 *  served from where the repo keeps them (`public/assets5/**` or `reference/assets/rop5/files/**`) and checked
 *  against the pin. Same `{ entry, data }` shape as the ZIP path; ZIP-level metadata (CRC, local-header offset,
 *  central directory) is NOT retained by the reference, so `entry.lho` is -1 and `entry.crc` is null. */
function extractFromReference(selector) {
  const ref = JSON.parse(readFileSync(REFERENCE_MANIFEST, 'utf8'));
  const hex = selector.startsWith('hex:');
  const want = hex ? selector.slice(4).toLowerCase() : Buffer.from(selector, 'utf8').toString('hex');
  // the 2 APK fonts that follow the 4,394 pack entries are not pack entries
  const found = ref.entries.filter((e, i) => i < 4394 && e.nameHex === want);
  if (found.length !== 1) throw new Error(`rop5-pack: ${hex ? 'hex selector' : 'name'} matches ${found.length} reference entries: ${selector}`);
  const e = found[0];
  const data = readFileSync(join(ROOT, e.path));
  if (data.length !== e.bytes) failCorrupt(`reference entry ${e.name}: ${e.path} is ${data.length} B, pin ${e.bytes} B`);
  if (createHash('sha256').update(data).digest('hex') !== e.sha256) failCorrupt(`reference entry ${e.name}: ${e.path} sha256 differs from the pin`);
  const entry = { index: e.index, nameRaw: Buffer.from(e.nameHex, 'hex'), method: 0, crc: null, csize: e.bytes, usize: e.bytes, lho: -1, source: 'reference-manifest' };
  return { entry, data };
}

/** Extract one entry's bytes (STORED; deflate via node zlib). Verifies sizes.
 *  With the default pack path absent (clean checkout), serves the entry from the committed reference bytes. */
export async function extractEntry(packPath, selector) {
  if (packPath === DEFAULT_PACK && !existsSync(packPath)) return extractFromReference(selector);
  const { entries } = readCentralDirectory(packPath);
  const entry = resolveSelector(entries, selector);
  const fd = openSync(packPath, 'r');
  try {
    const dataOff = localDataOffset(fd, entry);
    const cdata = readAt(fd, dataOff, entry.csize, `data ${displayName(entry)}`);
    let out;
    if (entry.method === 0) {
      out = cdata;
    } else if (entry.method === 8) {
      out = await inflateRawSync(cdata);
    } else {
      failCorrupt(`unsupported method ${entry.method} for ${displayName(entry)}`);
    }
    if (out.length !== entry.usize) failCorrupt(`size mismatch for ${displayName(entry)}`);
    return { entry, data: out };
  } finally {
    closeSync(fd);
  }
}

export function kindOf(entry) {
  const name = entry.nameRaw.toString('utf8');
  if (name.endsWith('.mp3')) return 'mp3';
  if (name.endsWith('.mp4')) return 'mp4';
  if (/^image\d*\.png$/.test(name)) return 'imageNN';
  if (/^ftt/.test(name)) return 'font';
  if (name === 'gameui.png' || name === 'script000.png' || name === 'sprite.png'
    || name === 'xlsx.png' || name === 'slm.png') return 'container';
  if (name === 'rList' || name === 'ua') return 'meta';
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

// ---- MP3 header inventory (headers only; never transcodes) ----

const MPEG_BITRATE = {
  // [version][layer] -> table[bitrateIndex] in kbps (0 = free/bad)
  3: { // MPEG1
    3: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 0],
    2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0],
    1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0],
  },
  2: { // MPEG2/2.5 share the L2/L3 tables; L1 differs
    3: [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256, 0],
    2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
    1: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
  },
};
const MPEG_SAMPLERATE = {
  3: [44100, 48000, 32000, 0], // MPEG1
  2: [22050, 24000, 16000, 0], // MPEG2
  0: [11025, 12000, 8000, 0], // MPEG2.5
};

/** Parse one MP3 frame header at `at`. Returns null when invalid. */
export function parseMp3Header(data, at) {
  if (at + 4 > data.length) return null;
  const b0 = data[at];
  const b1 = data[at + 1];
  if (b0 !== 0xff || (b1 & 0xe0) !== 0xe0) return null;
  const version = (b1 >> 3) & 3;
  const layerRaw = (b1 >> 1) & 3;
  // raw layer bits: 1 = Layer III, 2 = Layer II, 3 = Layer I
  if (version === 1 || layerRaw === 0) return null;
  const layer = 4 - layerRaw;
  const b2 = data[at + 2];
  const bitrateIdx = (b2 >> 4) & 15;
  const rateIdx = (b2 >> 2) & 3;
  const padding = (b2 >> 1) & 1;
  const channelMode = (data[at + 3] >> 6) & 3;
  if (bitrateIdx === 0 || bitrateIdx === 15 || rateIdx === 3) return null;
  const vkey = version === 3 ? 3 : 2;
  const bitrate = (MPEG_BITRATE[vkey][layerRaw] || [])[bitrateIdx] || 0;
  const rate = (MPEG_SAMPLERATE[version] || [])[rateIdx] || 0;
  if (!bitrate || !rate) return null;
  const coeff = layer === 3 ? (version === 3 ? 144 : 72) : (layer === 2 ? 144 : 12);
  const slot = layer === 1 ? 4 : 1;
  const frameLen = Math.floor((coeff * 1000 * bitrate) / rate + (padding ? slot : 0));
  const samples = layer === 3 ? (version === 3 ? 1152 : 576) : (layer === 2 ? 1152 : 384);
  return {
    version, layer, bitrateKbps: bitrate, sampleRate: rate, padding: !!padding,
    channels: channelMode === 3 ? 1 : 2, channelMode, frameLength: frameLen, samples,
  };
}

function id3v2Skip(data) {
  if (data.length < 10 || data[0] !== 0x49 || data[1] !== 0x44 || data[2] !== 0x33) return 0;
  const size = ((data[6] & 0x7f) << 21) | ((data[7] & 0x7f) << 14)
    | ((data[8] & 0x7f) << 7) | (data[9] & 0x7f);
  return 10 + size;
}

/** Inventory one mp3's bytes: first header, Xing/LAME tag, duration estimate. */
export function inventoryMp3(data, fileBytes) {
  const afterId3 = id3v2Skip(data);
  // bounded sync scan: some tracks carry a zero pad before the first frame
  let start = -1;
  const scanEnd = Math.min(data.length, afterId3 + 4096);
  for (let i = afterId3; i + 4 <= scanEnd; i += 1) {
    if (parseMp3Header(data, i)) {
      start = i;
      break;
    }
  }
  if (start < 0) return { ok: false, id3v2: afterId3 > 0 };
  const header = parseMp3Header(data, start);
  let padZero = true;
  for (let i = afterId3; i < start; i += 1) {
    if (data[i] !== 0) {
      padZero = false;
      break;
    }
  }
  const rec = {
    ok: true, id3v2: afterId3 > 0, firstFrameAt: start,
    leadingPad: start - afterId3, leadingPadZero: padZero,
    version: header.version, layer: header.layer,
    bitrateKbps: header.bitrateKbps, sampleRate: header.sampleRate,
    channels: header.channels,
  };
  // second-frame sync check at the computed stride
  const next = parseMp3Header(data, start + header.frameLength);
  rec.secondFrameSync = !!next;
  // Xing/Info/LAME tag after the side info
  const side = header.version === 3 ? (header.channels === 1 ? 17 : 32) : (header.channels === 1 ? 9 : 17);
  const tagAt = start + 4 + side;
  const tag = tagAt + 8 <= data.length ? data.subarray(tagAt, tagAt + 4).toString('ascii') : '';
  if (tag === 'Xing' || tag === 'Info') {
    rec.xing = tag;
    const flags = data.readUInt32BE(tagAt + 4);
    let o = tagAt + 8;
    if (flags & 1) {
      rec.xingFrames = data.readUInt32BE(o);
      o += 4;
    }
    if (flags & 2) {
      rec.xingBytes = data.readUInt32BE(o);
      o += 4;
    }
    const lameAt = tagAt + 120;
    if (lameAt + 4 <= data.length) {
      const lame = data.subarray(lameAt, lameAt + 4).toString('ascii');
      if (/^LAME/i.test(lame)) rec.lame = data.subarray(lameAt, lameAt + 9).toString('ascii');
    }
  }
  if (Number.isInteger(rec.xingFrames) && rec.xingFrames > 0) {
    rec.durationSec = (rec.xingFrames * header.samples) / header.sampleRate;
    rec.durationSource = 'xing';
  } else if (header.bitrateKbps > 0) {
    rec.durationSec = (fileBytes * 8) / (header.bitrateKbps * 1000);
    rec.durationSource = 'size-estimate';
  }
  return rec;
}

/** Header-only inventory of every mp3 in the pack. */
export async function audioCensus(packPath = DEFAULT_PACK) {
  const { count, entries } = readCentralDirectory(packPath);
  const fd = openSync(packPath, 'r');
  const files = [];
  try {
    for (const entry of entries) {
      if (kindOf(entry) !== 'mp3') continue;
      const dataOff = localDataOffset(fd, entry);
      const head = readAt(fd, dataOff, Math.min(entry.csize, 8192), `mp3 head ${displayName(entry)}`);
      const inv = inventoryMp3(head, entry.csize);
      files.push({ name: displayName(entry), bytes: entry.csize, ...inv });
    }
  } finally {
    closeSync(fd);
  }
  const ok = files.filter((f) => f.ok);
  const rates = {};
  const bitrates = {};
  const channels = {};
  const versions = {};
  const xing = { Xing: 0, Info: 0, none: 0 };
  const lame = {};
  let lameCount = 0;
  let totalSec = 0;
  let totalBytes = 0;
  let unsyncSecond = 0;
  const leadingPads = {};
  let leadingPadNonzero = 0;
  for (const f of ok) {
    rates[f.sampleRate] = (rates[f.sampleRate] || 0) + 1;
    bitrates[f.bitrateKbps] = (bitrates[f.bitrateKbps] || 0) + 1;
    channels[f.channels] = (channels[f.channels] || 0) + 1;
    versions[`mpeg${f.version}-layer${f.layer}`] = (versions[`mpeg${f.version}-layer${f.layer}`] || 0) + 1;
    xing[f.xing || 'none'] += 1;
    if (f.lame) {
      lameCount += 1;
      const v = f.lame.replace(/[^0-9A-Za-z.+]/g, '');
      lame[v] = (lame[v] || 0) + 1;
    }
    if (Number.isFinite(f.durationSec)) totalSec += f.durationSec;
    totalBytes += f.bytes;
    if (!f.secondFrameSync) unsyncSecond += 1;
    if (f.leadingPad > 0) {
      leadingPadNonzero += 1;
      const key = `${f.leadingPad}${f.leadingPadZero ? 'z' : 'n'}`;
      leadingPads[key] = (leadingPads[key] || 0) + 1;
    }
  }
  const durations = ok.map((f) => f.durationSec).filter(Number.isFinite).sort((a, b) => a - b);
  const q = (p) => (durations.length ? durations[Math.min(durations.length - 1, Math.floor(p * durations.length))] : 0);
  // name-shape histogram over stems (a=lower, 0=digit, A=upper, ?=other)
  const shapes = {};
  const stemLens = {};
  for (const f of files) {
    const stem = f.name.replace(/\.mp3$/, '');
    stemLens[stem.length] = (stemLens[stem.length] || 0) + 1;
    const shape = stem.replace(/[a-z]/g, 'a').replace(/[A-Z]/g, 'A').replace(/[0-9]/g, '0').replace(/[^aA0]/g, '?');
    shapes[shape] = (shapes[shape] || 0) + 1;
  }
  return {
    packEntries: count,
    mp3Count: files.length,
    mp3Bytes: totalBytes,
    okCount: ok.length,
    badCount: files.length - ok.length,
    badNames: files.filter((f) => !f.ok).map((f) => f.name),
    secondFrameUnsync: unsyncSecond,
    leadingPadFiles: leadingPadNonzero,
    leadingPadHistogram: leadingPads,
    sampleRates: rates,
    bitratesKbps: bitrates,
    channels,
    versions,
    xing,
    lameCount,
    lameVersions: lame,
    totalDurationSec: totalSec,
    durationQuantilesSec: { min: q(0), p50: q(0.5), p90: q(0.9), max: q(1) },
    stemLengths: stemLens,
    nameShapes: shapes,
  };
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
    console.error(`rop5-pack: pack not found: ${packPath}`);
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
        console.error('usage: rop5-pack.mjs --extract <name|hex:...> <out> [--pack <path>]');
        process.exit(1);
      }
      const { data } = await extractEntry(packPath, selector);
      mkdirSync(dirname(resolve(out)), { recursive: true });
      writeFileSync(resolve(out), data);
      console.log(`extracted ${data.length} bytes -> ${out}`);
    } else if (cmd === '--census') {
      console.log(JSON.stringify(census(packPath), null, 2));
    } else if (cmd === '--verify') {
      const { checked } = verify(packPath);
      console.log(`verify ok: ${checked} entries, local headers coherent`);
    } else if (cmd === '--audio-census') {
      const [out] = rest;
      if (!out) {
        console.error('usage: rop5-pack.mjs --audio-census <out.json> [--pack <path>]');
        process.exit(1);
      }
      const result = await audioCensus(packPath);
      mkdirSync(dirname(resolve(out)), { recursive: true });
      writeFileSync(resolve(out), `${JSON.stringify(result, null, 2)}\n`, 'utf8');
      console.log(`audio census: ${result.okCount}/${result.mp3Count} ok -> ${out}`);
    } else {
      console.error('usage: rop5-pack.mjs <--list|--extract|--census|--verify|--audio-census> [...]');
      process.exit(1);
    }
  } catch (error) {
    if (error && error.code === 'ROP5_CORRUPT') {
      console.error(String(error && error.message || error));
      process.exit(2);
    }
    throw error;
  }
}

const invoked = process.argv[1] ? resolve(process.argv[1]) : '';
if (invoked === fileURLToPath(import.meta.url)) await main();