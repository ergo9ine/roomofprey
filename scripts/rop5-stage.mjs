#!/usr/bin/env node
/** Stage pack-5 (Gray City) images: ftt containers -> public/assets5/.
 *
 * Modelled on scripts/rop4-stage.mjs: every served byte is produced by a
 * committed decoder (../src/render/rop5/*.js, never hand-authored); the
 * stage fails fast (exit 1) on any proof mismatch and writes the manifest
 * LAST, so manifest presence means a complete stage.
 *
 * Pipeline:
 * 1. Read the offline pack with a hand-rolled STORED-entry ZIP reader
 *    (all 4,394 entries are method 0; no dependency, no zlib needed).
 * 2. Parse + decode every `ftt\0` container (tiling, codecs, checksums,
 *    LZMA framing enforced by the decoder; anything else is refused).
 * 3. Parse the image index (image.png Blob M/I) and split every set's
 *    pixel blob with exact accounting (proven: consumed+pad == blob).
 * 3b. (P5-V delivery) Stage the ftt containers BYTE-IDENTICAL under
 *    `containers/` (210 files, 222,434,852 B vs 2.25 GB pre-expanded or
 *    ~292 MB recompressed PNG — the shipped slice decodes them at runtime through
 *    the same proven `src/render/rop5/ftt.js` pipeline, so both paths agree
 *    byte-for-byte; see `.analysis/rop5/audit/V-assets.md`). Only the sets
 *    the title + chapter-1 lane MEASURED as loading (HOT_SETS below) are
 *    still pre-expanded to per-image JSON, so every existing consumer and
 *    test pin keeps its bytes and paths.
 * 4. Write hot per-image RGBA JSONs, decoded-blob .bins for non-image
 *    containers, the parsed index, and manifest.json with sha256 pins
 *    (xlsx.png stages whole/opaque: no table-loader path is proven to
 *    consume per-child decodes, and 36 children have span<worker-read).
 * 5. Stage RAW servable bytes for non-ftt consumers (P5-I, H-boot-1): the
 *    `script000.png` pack entry whole (the script decoder reads the staged
 *    bytes, never the pack), every `*.mp3` (the audio host addresses files
 *    by SOUND-sheet name), and the APK-asset TTFs (`NanumGothic.png` /
 *    `yba.png` are TrueType despite the extension). Raw staging never
 *    touches the ftt verdicts: `refused[]` keeps its round-1 meaning (the
 *    ftt-container verdict, so script000 stays listed there with its
 *    tag.type reason) while `files[]` + the `raw[]` section record every
 *    emitted byte. The manifest is deleted at start and written LAST, so
 *    manifest presence means the CURRENT code completed a full stage.
 *
 * Exit codes: 0 staged / 1 proof failed / 2 missing source.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROP5_SCRIPT_BYTES } from '../src/game/rop5/boot.js';
import {
  parseFttContainer,
  decodeFttEntry,
  parseImageMappings,
  parseImageInfos,
  setPixelSource,
  splitSetPixels,
  decodeImageRgba,
  FTT_PXFMT_RGBA,
  FTT_IMGFLAG_TRANSPARENT,
  FTT_IMGFLAG_ALPHA_PLANE,
  FTT_ATLASFLAG_FORCE_RGBA,
  FTT_NO_ATLAS,
  FttError,
} from '../src/render/rop5/ftt.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PACK = join(ROOT, '.analysis/rop5/native/assets/game/city1.offline.pack');
const OUT = join(ROOT, 'public/assets5');
const IMAGES = join(OUT, 'images');
const CONTAINERS = join(OUT, 'containers');
// Sets the shipped slice (title + chapter-1) MEASURED as loading, per
// instrumented run of the green suites (`node --import <fs-record> --test
// tests/rop5-{title,play}.test.js` -> identical 7-set reads {264,506,544,
// 1156,1157,1158,1160}; P5-V record V-assets.md). Whole sets (not per-pair)
// so hot routing is set-atomic and a later chapter reusing a hot set never
// races a missing JSON. Everything else serves through `containers/`.
const HOT_SETS = [264, 506, 544, 1156, 1157, 1158, 1160];
const BLOBS = join(OUT, 'blobs');
const AUDIO = join(OUT, 'audio');
const FONTS = join(OUT, 'fonts');
// APK-asset fonts (TrueType bytes with a `.png` extension; verified below).
const FONT_SOURCES = [
  { src: join(ROOT, '.analysis/rop5/native/assets/NanumGothic.png'), out: 'NanumGothic.ttf' },
  { src: join(ROOT, '.analysis/rop5/native/assets/yba.png'), out: 'yba.ttf' },
];

const fail = (msg) => {
  console.error(`rop5-stage: proof failed: ${msg}`);
  process.exit(1);
};
const sha256 = (u8) => createHash('sha256').update(u8).digest('hex');

// ---------------------------------------------------------------------------
// minimal STORED-only ZIP reader (central directory + local headers)
// ---------------------------------------------------------------------------

function readPackIndex(packPath) {
  const fd = packPath;
  const st = readFileSync(fd); // 406MB: one read is fine on modern hosts
  const b = Buffer.from(st.buffer, st.byteOffset, st.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 70000); i -= 1) {
    if (b.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) fail('pack EOCD not found');
  const count = b.readUInt16LE(eocd + 10);
  const cdSize = b.readUInt32LE(eocd + 12);
  const cdOff = b.readUInt32LE(eocd + 16);
  const entries = [];
  let o = cdOff;
  for (let i = 0; i < count; i += 1) {
    if (b.readUInt32LE(o) !== 0x02014b50) fail(`pack central-dir sig bad at entry ${i}`);
    const method = b.readUInt16LE(o + 10);
    const csize = b.readUInt32LE(o + 20);
    const usize = b.readUInt32LE(o + 24);
    const nlen = b.readUInt16LE(o + 28);
    const elen = b.readUInt16LE(o + 30);
    const clen = b.readUInt16LE(o + 32);
    const lho = b.readUInt32LE(o + 42);
    const name = b.subarray(o + 46, o + 46 + nlen).toString('binary');
    entries.push({ name, method, csize, usize, lho });
    o += 46 + nlen + elen + clen;
  }
  if (o !== cdOff + cdSize) fail('pack central-dir size mismatch');
  return { bytes: b, entries };
}

function readStoredEntry(pack, entry) {
  const { bytes } = pack;
  if (entry.method !== 0) fail(`pack entry ${JSON.stringify(entry.name)} method ${entry.method} (want STORED)`);
  if (entry.csize !== entry.usize) fail(`pack entry ${JSON.stringify(entry.name)} csize != usize`);
  const lh = entry.lho;
  if (bytes.readUInt32LE(lh) !== 0x04034b50) fail(`pack local header sig bad for ${JSON.stringify(entry.name)}`);
  const off = lh + 30 + bytes.readUInt16LE(lh + 26) + bytes.readUInt16LE(lh + 28);
  return new Uint8Array(bytes.buffer, bytes.byteOffset + off, entry.usize);
}

const displayName = (bin) => {
  try {
    return Buffer.from(bin, 'binary').toString('utf8');
  } catch {
    return bin;
  }
};

// Structural TrueType check (never a full font parse): sfnt magic
// `00 01 00 00`, a sane table count, and in-bounds `OS/2` + `cmap` tables.
function verifyTrueType(bytes, what) {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (b.length < 12 || b.readUInt32BE(0) !== 0x00010000) {
    fail(`${what}: not a TrueType sfnt (magic ${b.subarray(0, 4).toString('hex')})`);
  }
  const numTables = b.readUInt16BE(4);
  if (numTables < 1 || numTables > 64 || 12 + numTables * 16 > b.length) {
    fail(`${what}: bad table count ${numTables}`);
  }
  const tags = new Set();
  for (let i = 0; i < numTables; i += 1) {
    const at = 12 + i * 16;
    const tag = b.subarray(at, at + 4).toString('ascii');
    const offset = b.readUInt32BE(at + 8);
    const length = b.readUInt32BE(at + 12);
    if (offset + length > b.length) fail(`${what}: table ${tag} overruns EOF`);
    tags.add(tag);
  }
  for (const need of ['OS/2', 'cmap']) {
    if (!tags.has(need)) fail(`${what}: TrueType table '${need}' missing`);
  }
  return { tables: numTables };
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

function main() {
  if (!existsSync(PACK)) {
    console.error(`rop5-stage: missing source ${PACK}`);
    process.exit(2);
  }
  for (const f of FONT_SOURCES) {
    if (!existsSync(f.src)) {
      console.error(`rop5-stage: missing source ${f.src}`);
      process.exit(2);
    }
  }
  // Manifest presence means the CURRENT code completed: remove the stale
  // one first so a crash can never leave old pins over a partial tree.
  try {
    unlinkSync(join(OUT, 'manifest.json'));
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  // P5-V: the pre-P5-V expansion (8,227 hot JSONs) and any stale container
  // copies are fully regenerable; wipe both trees so the staged census
  // describes exactly what this run wrote.
  rmSync(IMAGES, { recursive: true, force: true });
  rmSync(CONTAINERS, { recursive: true, force: true });
  const pack = readPackIndex(PACK);
  console.error(`rop5-stage: pack entries: ${pack.entries.length}`);

  const containers = []; // per-container census (ftt only)
  const refused = []; // {name, reason} — the ftt-container verdict (round-1 meaning kept)
  const opaque = []; // structurally parsed but staged whole (no proven loader path decodes children)
  const files = {}; // relpath -> {bytes, sha256}
  const rawStaged = []; // {name, rel, bytes, sha256, kind} — byte-identical non-ftt servables
  const decoded = new Map(); // name -> {bytes, parsed, files: Map<path, {entry, decoded}>}

  // Worker read size per fnReadAndDecodeForRes @0x1c0e24: raw reads outSize
  // (@0x1c0f36-0x1c0f40), lzma reads align4(compSize) (@0x1c0e52-0x1c0e5a),
  // each +4 checksum bytes when the 0x80 bit is set.
  const workerNeed = (f) => (f.codec === 0 ? f.outSize : ((f.compSize + 3) & ~3))
    + (f.hasChecksum ? 4 : 0);

  // -- pass 1: parse + decode every ftt container ---------------------------
  const pngEntries = pack.entries.filter((e) => e.name.endsWith('.png'));
  for (const e of pngEntries) {
    const name = displayName(e.name);
    const bytes = readStoredEntry(pack, e);
    let parsed;
    try {
      parsed = parseFttContainer(bytes, { name });
    } catch (err) {
      refused.push({ name, reason: err instanceof FttError ? err.message : String(err) });
      continue;
    }
    if (e.name === 'xlsx.png') {
      // Tables container (P5-C): parses structurally (framing proven), but
      // no table-loader path is proven to consume worker-decoded children,
      // and 36 children have span < worker-read (5 raw with span=outSize-4;
      // 31 lzma with span=compSize+{0..2}, i.e. the xlsx packer omits align4
      // padding so the worker's align4 read consumes sibling bytes; child
      // /1/44's read even overruns EOF: 101611+8 > 101615, engine OOB).
      // Per-child decode would be speculative -> stage the container bytes
      // opaque. Record every span/read divergence structurally for P5-C.
      const diverged = [];
      const scan = (list) => {
        for (const entry of list) {
          if (entry.file) {
            const need = workerNeed(entry.file);
            if (entry.file.bodyBytes !== need) {
              diverged.push({
                path: entry.path,
                offset: entry.offset,
                span: entry.file.bodyBytes,
                workerRead: need,
                inFile: entry.file.payloadAt + need <= bytes.length,
              });
            }
          } else if (entry.children) {
            scan(entry.children);
          }
        }
      };
      scan(parsed.entries);
      opaque.push({ binName: e.name, name, bytes, parsed, diverged });
      containers.push({
        name,
        entryBytes: bytes.length,
        magic: `0x${parsed.header.magic.toString(16).padStart(8, '0')}`,
        variant: `0x${parsed.header.variant.toString(16).padStart(8, '0')}`,
        rootChildren: parsed.entries.length,
        fileChildren: null,
        decodedBytes: null,
        opaque: 'xlsx tables container: staged whole, per-child decode unproven (P5-C)',
        diverged,
      });
      continue;
    }
    const fileKids = new Map();
    const walk = (list) => {
      for (const entry of list) {
        if (entry.file) {
          let dec;
          try {
            dec = decodeFttEntry(bytes, entry, { name });
          } catch (err) {
            fail(`${name} child ${entry.path}: ${err instanceof Error ? err.message : err}`);
          }
          // Exact-EOF proof: every staged blob is exactly the worker's read
          // (span==readBytes), no unaccounted bytes. Holds pack-wide outside
          // xlsx (which skips per-child decode); a divergence fails the stage.
          if (dec.readBytes !== dec.spanBytes) {
            fail(`${name} child ${entry.path}: span ${dec.spanBytes} != worker read ${dec.readBytes}`);
          }
          fileKids.set(entry.path, { entry, decoded: dec });
        } else if (entry.children) {
          walk(entry.children);
        }
      }
    };
    walk(parsed.entries);
    decoded.set(e.name, { bytes, parsed, fileKids });
    let decodedBytes = 0;
    for (const { decoded: d } of fileKids.values()) decodedBytes += d.data.length;
    containers.push({
      name,
      entryBytes: bytes.length,
      magic: `0x${parsed.header.magic.toString(16).padStart(8, '0')}`,
      variant: `0x${parsed.header.variant.toString(16).padStart(8, '0')}`,
      rootChildren: parsed.entries.length,
      fileChildren: fileKids.size,
      decodedBytes,
    });
  }
  console.error(`rop5-stage: ftt containers: ${decoded.size}, opaque: ${opaque.length}, refused: ${refused.length}`);

  // -- pass 2: image index (image.png) --------------------------------------
  const indexEntry = decoded.get('image.png');
  if (!indexEntry) fail('image.png missing from decoded containers (index required)');
  const blobM = indexEntry.fileKids.get('/0');
  const blobI = indexEntry.fileKids.get('/1');
  if (!blobM || !blobI) fail('image.png lacks children /0 (mappings) or /1 (infos)');
  const mappings = parseImageMappings(blobM.decoded.data);
  const { sets } = parseImageInfos(blobI.decoded.data, mappings.count);
  console.error(`rop5-stage: index: ${mappings.count} sets, ${sets.reduce((a, s) => a + s.images.length, 0)} images`);

  // -- pass 3a: full census (splitting + exact accounting only, no pixel
  // decode, no writes): placements, RGBA totals, orphans over ALL 2,051 sets.
  mkdirSync(IMAGES, { recursive: true });
  mkdirSync(CONTAINERS, { recursive: true });
  let totalImages = 0;
  let totalImageRgbaBytes = 0;
  const orphansAll = [];
  const hotWanted = new Set(HOT_SETS);
  const hotSeen = new Set();
  const hotSrcFiles = new Set();
  for (const set of sets) {
    const src = setPixelSource(mappings, set.index);
    const holder = decoded.get(src.file);
    if (!holder) fail(`set ${set.index}: pixel file ${src.file} not decoded`);
    const child = holder.fileKids.get(`/${src.sub}`);
    if (!child) fail(`set ${set.index}: ${src.file} lacks child /${src.sub}`);
    const split = splitSetPixels(set, child.decoded.data.length);
    for (const o of split.orphans) orphansAll.push({ set: set.index, image: o });
    if (hotWanted.has(set.index)) {
      hotSeen.add(set.index);
      hotSrcFiles.add(src.file);
    }
    totalImages += split.placements.length;
    for (const p of split.placements) {
      const img = set.images[p.imageIndex];
      totalImageRgbaBytes += img.w * img.h * 4;
    }
  }
  for (const h of HOT_SETS) if (!hotSeen.has(h)) fail(`hot set ${h} not present in the image index`);
  console.error(`rop5-stage: census: ${totalImages} images (${totalImageRgbaBytes} RGBA bytes), orphans: ${orphansAll.length}`);

  // -- pass 3b: hot sets ONLY get per-image RGBA JSONs (P5-V): the measured
  // title+ch1 slice keeps its exact bytes/paths; every other set serves
  // from `containers/` through the same decoder (byte-equality pinned in
  // tests/rop5-assets.test.js).
  let stagedImages = 0;
  let stagedBytes = 0;
  for (const set of sets) {
    if (!hotWanted.has(set.index)) continue;
    const src = setPixelSource(mappings, set.index);
    const holder = decoded.get(src.file);
    const child = holder.fileKids.get(`/${src.sub}`);
    const blob = child.decoded.data;
    const split = splitSetPixels(set, blob.length);
    // atlas bit12 per placement (DecideFormat transparency input)
    const atlasBit12 = new Map();
    set.atlases.forEach((atl, ai) => {
      for (const s of atl.subs) atlasBit12.set(s.img, (atl.flags & FTT_ATLASFLAG_FORCE_RGBA) !== 0);
    });
    for (const p of split.placements) {
      const img = set.images[p.imageIndex];
      const slice = blob.subarray(p.offset, p.offset + p.byteLength);
      let rgba;
      try {
        rgba = decodeImageRgba(img, slice, { atlasBit12: atlasBit12.get(p.imageIndex) === true });
      } catch (err) {
        fail(`set ${set.index} img ${p.imageIndex}: ${err instanceof Error ? err.message : err}`);
      }
      const rel = `images/set${String(set.index).padStart(4, '0')}_img${String(p.imageIndex).padStart(2, '0')}.json`;
      const doc = {
        kind: 'rop5.image',
        set: set.index,
        index: p.imageIndex,
        w: rgba.width,
        h: rgba.height,
        pixFormat: img.format === FTT_PXFMT_RGBA ? 'rgba8888' : 'rgb565',
        flags: `0x${img.flags.toString(16)}`,
        bit11Transparent: (img.flags & FTT_IMGFLAG_TRANSPARENT) !== 0,
        bit14AlphaPlane: (img.flags & FTT_IMGFLAG_ALPHA_PLANE) !== 0,
        aux: img.aux === FTT_NO_ATLAS ? -1 : img.aux,
        placement: p.atlas >= 0 ? { atlas: p.atlas, x: p.x, y: p.y } : null,
        src: { container: src.file, child: `/${src.sub}`, blobOffset: p.offset, blobBytes: p.byteLength },
        rgba: Buffer.from(rgba.rgba).toString('base64'),
      };
      const body = JSON.stringify(doc);
      const full = join(OUT, rel);
      writeFileSync(full, body);
      files[rel] = { bytes: body.length, sha256: sha256(Buffer.from(body)) };
      stagedImages += 1;
      stagedBytes += rgba.rgba.length;
    }
  }
  console.error(`rop5-stage: hot JSON: ${stagedImages} images / ${hotSeen.size} sets (${stagedBytes} RGBA bytes)`);

  // -- pass 3c: byte-identical container copies (P5-V delivery) ------------
  // Every ftt-parsed container ships as-is (it was fully parse+decoded with
  // exact-EOF proof in pass 1 — the bytes served are the bytes proven).
  // `xlsx.png` is NOT copied: it ships whole under blobs/xlsx.png/ already
  // (opaque verdict); the refused names have no servable decoding.
  let containerFiles = 0;
  let containerBytes = 0;
  for (const [binName, holder] of decoded) {
    const rel = `containers/${binName}`;
    const full = join(OUT, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, holder.bytes);
    files[rel] = { bytes: holder.bytes.length, sha256: sha256(holder.bytes) };
    containerFiles += 1;
    containerBytes += holder.bytes.length;
  }
  console.error(`rop5-stage: containers staged byte-identical: ${containerFiles} (${containerBytes} B)`);

  // -- pass 4: decoded blobs for non-image containers -----------------------
  // (gameui/sprite/slm/xlsx pixel/table bytes: structurally verified, but
  // RGBA needs dims the port has not proven -> .bin, never guessed pixels)
  mkdirSync(BLOBS, { recursive: true });
  for (const [binName, holder] of decoded) {
    if (binName === 'image.png' || /^image\d+\.png$/.test(binName)) continue;
    const safe = displayName(binName).replace(/[^\w.\-]+/g, '_');
    for (const [path, { decoded: d }] of holder.fileKids) {
      const rel = `blobs/${safe}/${path.replace(/\//g, '_').replace(/^_/, '') || 'root'}.bin`;
      const full = join(OUT, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, d.data);
      files[rel] = { bytes: d.data.length, sha256: sha256(Buffer.from(d.data)) };
    }
  }
  for (const o of opaque) {
    const safe = o.name.replace(/[^\w.\-]+/g, '_');
    const rel = `blobs/${safe}/container.bin`;
    const full = join(OUT, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, o.bytes);
    files[rel] = { bytes: o.bytes.length, sha256: sha256(Buffer.from(o.bytes)) };
  }

  // -- pass 4b: raw servable bytes (P5-I, H-boot-1) -------------------------
  // script000 (whole entry; the script decoder's browser source), every mp3
  // (the audio host addresses SOUND-sheet filenames), and the APK TTFs.
  // Byte-identical copies with structural framing checks; the ftt verdicts
  // above are untouched (script000 keeps its `refused` tag.type entry: it
  // is a magic-0 container, not an ftt one — the refusal names the ftt
  // verdict, `raw` names the servable bytes).
  mkdirSync(AUDIO, { recursive: true });
  mkdirSync(FONTS, { recursive: true });
  const byName = new Map(pack.entries.map((e) => [displayName(e.name), e]));
  const scriptEntry = byName.get('script000.png');
  if (!scriptEntry) fail('pack entry script000.png missing');
  {
    const bytes = readStoredEntry(pack, scriptEntry);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length !== ROP5_SCRIPT_BYTES) {
      fail(`script000.png bytes ${bytes.length} (want ${ROP5_SCRIPT_BYTES})`);
    }
    if (view.getUint32(0, true) !== 0 || view.getUint32(8, true) !== bytes.length) {
      fail('script000.png framing bad (magic u32 != 0 or total != length)');
    }
    const rel = 'blobs/script000.png/container.bin';
    const full = join(OUT, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, bytes);
    files[rel] = { bytes: bytes.length, sha256: sha256(Buffer.from(bytes)) };
    rawStaged.push({ name: 'script000.png', rel, bytes: bytes.length, sha256: files[rel].sha256, kind: 'script-bytes' });
  }
  const seenAudio = new Set();
  let audioBytes = 0;
  for (const e of pack.entries) {
    if (!e.name.endsWith('.mp3')) continue;
    const name = displayName(e.name);
    if (!/^[A-Za-z0-9]+\.mp3$/.test(name)) fail(`pack mp3 name refused ${JSON.stringify(name)}`);
    if (seenAudio.has(name)) fail(`pack mp3 name collision ${JSON.stringify(name)}`);
    seenAudio.add(name);
    const bytes = readStoredEntry(pack, e);
    const rel = `audio/${name}`;
    writeFileSync(join(OUT, rel), bytes);
    files[rel] = { bytes: bytes.length, sha256: sha256(Buffer.from(bytes)) };
    audioBytes += bytes.length;
  }
  rawStaged.push({ name: '*.mp3', rel: 'audio/', bytes: audioBytes, sha256: null, kind: 'audio-files', count: seenAudio.size });
  for (const f of FONT_SOURCES) {
    const bytes = new Uint8Array(readFileSync(f.src));
    const checked = verifyTrueType(bytes, f.src);
    const rel = `fonts/${f.out}`;
    writeFileSync(join(OUT, rel), bytes);
    files[rel] = { bytes: bytes.length, sha256: sha256(Buffer.from(bytes)) };
    rawStaged.push({ name: f.out, rel, bytes: bytes.length, sha256: files[rel].sha256, kind: 'font-ttf', tables: checked.tables });
  }
  console.error(`rop5-stage: raw: script000 + ${seenAudio.size} mp3 (${audioBytes} B) + ${FONT_SOURCES.length} ttf`);

  // -- pass 5: parsed index --------------------------------------------------
  const indexDoc = {
    kind: 'rop5.imageIndex',
    setCount: mappings.count,
    array1: mappings.array1,
    array2: mappings.array2,
    sets: sets.map((s) => ({
      index: s.index,
      countA: s.countA,
      countB: s.countB,
      countC: s.countC,
      src: setPixelSource(mappings, s.index),
    })),
  };
  const indexBody = JSON.stringify(indexDoc);
  writeFileSync(join(OUT, 'image-index.json'), indexBody);
  files['image-index.json'] = { bytes: indexBody.length, sha256: sha256(Buffer.from(indexBody)) };

  // -- manifest (LAST: presence means a complete stage) ---------------------
  const nonPng = { mp3: 0, mp4: 0, bare: [] };
  for (const e of pack.entries) {
    if (e.name.endsWith('.png')) continue;
    if (e.name.endsWith('.mp3')) nonPng.mp3 += 1;
    else if (e.name.endsWith('.mp4')) nonPng.mp4 += 1;
    else nonPng.bare.push(displayName(e.name));
  }
  const manifest = {
    kind: 'rop5.manifest',
    packEntries: pack.entries.length,
    containers,
    counts: {
      fttContainers: decoded.size,
      opaqueContainers: opaque.length,
      imageSets: sets.length,
      // P5-V: stagedImages/stagedRgbaBytes keep their whole-corpus meaning
      // (pins in tests/rop5-{ftt,title} unchanged); the hot JSON slice that
      // is actually pre-expanded is counted by the new hotImages/hotRgbaBytes.
      stagedImages: totalImages,
      stagedRgbaBytes: totalImageRgbaBytes,
      hotImages: stagedImages,
      hotRgbaBytes: stagedBytes,
      refused: refused.length,
      orphans: orphansAll.length,
      nonPng,
      // P5-I raw servables (additive; round-1 keys above are untouched).
      rawFiles: rawStaged.length,
      rawAudioFiles: rawStaged.find((r) => r.kind === 'audio-files')?.count ?? 0,
    },
    delivery: {
      design: 'containers-as-is + hot-set JSON (P5-V, .analysis/rop5/audit/V-assets.md)',
      containerDir: 'containers/',
      containerFiles,
      containerBytes,
      hotSets: [...HOT_SETS].sort((a, b) => a - b),
      // Loader contract: hotSets are pre-expanded under images/; every
      // other set decodes on demand from containers/ via
      // src/render/rop5/assets.js (same ftt.js pipeline that wrote the
      // hot JSON here, so the paths are byte-identical by construction).
    },
    orphans: orphansAll,
    refused,
    opaque: opaque.map((o) => ({ name: o.name, diverged: o.diverged })),
    raw: rawStaged,
    files,
  };
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest));
  console.error(`rop5-stage: done: ${stagedImages} images, ${opaque.length} opaque, ${refused.length} refused, ${rawStaged.length} raw groups`);
}

main();
