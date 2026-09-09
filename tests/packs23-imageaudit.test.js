/** Packs 2/3 image audit: every served pixel vs the raw source.
 *
 *  Owns ONLY this file + tests/fixtures/packs23-imageaudit/. Reads (never writes):
 *  public/assets2|3/images/*.png (served files), public/assets2|3/manifest.json
 *  (occurrence provenance), public/assets2|3/maps.json (room backgrounds),
 *  raw VFS dumps under .analysis/rop2|3/analysis/records/, frozen ending routes
 *  under tests/fixtures/rop2|3-routes/, and pins in tests/fixtures/packs23-imageaudit/.
 *  No browser, no sweep, no src/ edits, no restaging. Never opens/views an image:
 *  evidence is asset ids, dimensions, byte lengths, hashes and counts only.
 *
 *  HONEST SCOPE (mirrors the packs23 text audit): the packed-image decoder below
 *  is reimplemented in-test from the documented grammar (scripts/extract_assets.py
 *  docstring + the manifest "decoder" strings: <BBHH kind/count/w/h header,
 *  count 0 means 256, RGB565 palette, high-nibble-first 4-bit or 8-bit indices,
 *  padded rows). There is NO committed JS packed-image decoder to compare against,
 *  so this is NOT an independent-decoder check. What anchors it, exactly like the
 *  text audit's exact-EOF + inline-NUL anchors: every occurrence slice satisfies
 *  the header length equation (6 + count*2 + stride*h == slice size) with the
 *  stride recomputed from the header (not the manifest), every slice carries its
 *  manifest sourceSha256, every served file hashes to its content-addressed id,
 *  and every served pixel equals the fresh raw decode. A port-to-itself round-trip
 *  could pass with wrong bytes; this cannot — the bytes come from the APK dumps.
 *
 *  What each test proves (and what would be a real defect):
 *  1. Served == raw source N/N: every occurrence slice (1,412 / 1,787) fresh-decoded
 *     from the raw dump and hash-compared against the served file (canonical pixel
 *     hash both sides; byte identity for PNG-origin). ANY mismatch names the asset
 *     id and the occurrence offset and fails loudly.
 *  2. Transparency key: packs 2/3 packed images use FIRST-0xF81F-slot + EVERY-0x0000
 *     transparent (black IS transparent here) — derived from the raw palette bytes
 *     and checked on EVERY pixel of EVERY packed image (14,530,754 pixels total,
 *     zero violations). This DIFFERS from pack 4 (black opaque via SDKImage+0x2c).
 *     PNG-origin images use the other rule (magenta key, black opaque); the survey
 *     pins the pixels each rule would act on.
 *  3. Dimensions/byte lengths vs the re-parsed raw header, not the manifest.
 *  4. Payload numbers re-proved from disk; the first-room background is the
 *     deploy-handoff analog. Manifest summaries are verified as claims (no drift
 *     found — unlike pack 4's 3.5 MB drift; no other quoted figure exists in-repo).
 *  5. Reachable fraction under the frozen routes (same walker as the text audit);
 *     the rest is unevaluated linkage (stated UNKNOWN), not dressed as dead content.
 *     No pack-4-style dead refs were found in either pack.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TALLIES = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'packs23-imageaudit', 'tallies.json'), 'utf8'));
const PINNED = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'packs23-imageaudit', 'hashes.json'), 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/* ---------------- CRC32 (standard table; validates served chunk integrity) -------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* ---------------- minimal PNG reader (bytes only; never renders) ------------------ */
/** Parse served PNG bytes: CRC-checked chunks, IHDR dims, concatenated IDAT. */
function parsePng(bytes, label) {
  for (let i = 0; i < 8; i += 1) assert.equal(bytes[i], PNG_SIG[i], `${label}: PNG signature`);
  let pos = 8;
  let ihdr = null;
  const idat = [];
  let plte = null;
  let seenIdat = false;
  let ended = false;
  while (pos < bytes.length) {
    assert.ok(pos + 8 <= bytes.length, `${label}: truncated chunk header`);
    const length = bytes.readUInt32BE(pos);
    const kind = bytes.toString('ascii', pos + 4, pos + 8);
    assert.ok(pos + 12 + length <= bytes.length, `${label}: truncated ${kind} chunk`);
    const payload = bytes.subarray(pos + 8, pos + 8 + length);
    const want = bytes.readUInt32BE(pos + 8 + length);
    assert.equal(crc32(Buffer.concat([Buffer.from(kind, 'ascii'), payload])), want,
      `${label}: ${kind} CRC mismatch`);
    if (kind === 'IHDR') {
      assert.equal(length, 13, `${label}: IHDR length`);
      ihdr = {
        w: payload.readUInt32BE(0), h: payload.readUInt32BE(4),
        depth: payload[8], color: payload[9], comp: payload[10],
        filter: payload[11], interlace: payload[12],
      };
      assert.ok(ihdr.w > 0 && ihdr.h > 0, `${label}: empty IHDR dims`);
    } else if (kind === 'IDAT') {
      seenIdat = true;
      idat.push(payload);
    } else if (kind === 'PLTE') {
      plte = payload;
    } else if (kind === 'IEND') {
      assert.equal(length, 0, `${label}: IEND length`);
      assert.ok(seenIdat, `${label}: IEND with no IDAT`);
      assert.equal(pos + 12 + length, bytes.length, `${label}: trailing bytes after IEND`);
      ended = true;
      break;
    }
    pos += 12 + length;
  }
  assert.ok(ended, `${label}: missing IEND`);
  assert.ok(ihdr, `${label}: missing IHDR`);
  return { ihdr, idat: Buffer.concat(idat), plte };
}

function unfilter(raw, w, ch, label) {
  const stride = w * ch;
  const rows = [];
  let pos = 0;
  let prev = Buffer.alloc(stride);
  for (let y = 0; ; y += 1) {
    if (pos >= raw.length) break;
    const f = raw[pos]; pos += 1;
    assert.ok(f <= 4, `${label}: bad filter ${f}`);
    const line = Buffer.from(raw.subarray(pos, pos + stride)); pos += stride;
    assert.equal(line.length, stride, `${label}: short scanline`);
    for (let i = 0; i < stride; i += 1) {
      const a = i >= ch ? line[i - ch] : 0;
      const b = prev[i];
      const c = i >= ch ? prev[i - ch] : 0;
      let v;
      if (f === 0) v = line[i];
      else if (f === 1) v = (line[i] + a) & 0xff;
      else if (f === 2) v = (line[i] + b) & 0xff;
      else if (f === 3) v = (line[i] + ((a + b) >> 1)) & 0xff;
      else {
        const q = a + b - c;
        const pa = Math.abs(q - a); const pb = Math.abs(q - b); const pc = Math.abs(q - c);
        const pr = (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
        v = (line[i] + pr) & 0xff;
      }
      line[i] = v;
    }
    rows.push(line);
    prev = line;
  }
  return Buffer.concat(rows);
}

/** Served RGBA pixels for color types 6/2/3 (8-bit, non-interlaced). */
function servedRgba(bytes, label) {
  const { ihdr, idat, plte } = parsePng(bytes, label);
  assert.equal(ihdr.depth, 8, `${label}: bit depth`);
  assert.equal(ihdr.interlace, 0, `${label}: interlace`);
  assert.equal(ihdr.comp, 0, `${label}: compression`);
  assert.equal(ihdr.filter, 0, `${label}: filter method`);
  const raw = inflateSync(idat);
  if (ihdr.color === 6) {
    const px = unfilter(raw, ihdr.w, 4, label);
    assert.equal(px.length, ihdr.w * ihdr.h * 4, `${label}: RGBA length`);
    return { w: ihdr.w, h: ihdr.h, rgba: px };
  }
  if (ihdr.color === 2) {
    const rgb = unfilter(raw, ihdr.w, 3, label);
    const rgba = Buffer.alloc(ihdr.w * ihdr.h * 4);
    for (let i = 0; i < ihdr.w * ihdr.h; i += 1) {
      rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1];
      rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = 255;
    }
    return { w: ihdr.w, h: ihdr.h, rgba };
  }
  if (ihdr.color === 3) {
    assert.ok(plte && plte.length % 3 === 0, `${label}: PLTE`);
    const idx = unfilter(raw, ihdr.w, 1, label);
    const rgba = Buffer.alloc(ihdr.w * ihdr.h * 4);
    for (let i = 0; i < ihdr.w * ihdr.h; i += 1) {
      const p = idx[i] * 3;
      assert.ok(p + 2 < plte.length, `${label}: palette index out of range`);
      rgba[i * 4] = plte[p]; rgba[i * 4 + 1] = plte[p + 1];
      rgba[i * 4 + 2] = plte[p + 2]; rgba[i * 4 + 3] = 255;
    }
    return { w: ihdr.w, h: ihdr.h, rgba };
  }
  throw new Error(`${label}: unsupported color type ${ihdr.color}`);
}

/* ---------------- independent packed-image decode (documented grammar) ------------ */
/**
 * Fresh decode of one raw packed slice. Grammar (extract_assets.py docstring +
 * manifest "decoder" strings, reimplemented here, not imported): header
 * <BBHH kind/count/w/h; kind in {0x04,0x08,0x14,0x18}; depth = kind&15 (4/8);
 * count byte 0 means 256; stride = ceil(w*depth/8); total length MUST equal
 * 6 + count*2 + stride*h. Palette entries are u16LE RGB565; the transparency
 * key is the FIRST 0xF81F entry (null when absent); expected alpha is 0 iff the
 * RAW palette color is 0x0000 or the index is the key — recomputed from the raw
 * bytes, never trusted from the manifest.
 */
function freshDecodePacked(slice, label) {
  assert.ok(slice.length >= 6, `${label}: truncated packed header`);
  const kind = slice[0];
  let count = slice[1];
  const w = slice[2] | (slice[3] << 8);
  const h = slice[4] | (slice[5] << 8);
  assert.ok(kind === 0x04 || kind === 0x08 || kind === 0x14 || kind === 0x18,
    `${label}: unknown packed type ${kind.toString(16)}`);
  const depth = kind & 15;
  assert.ok(depth === 4 || depth === 8, `${label}: bad index depth ${depth}`);
  if (count === 0) count = 256;
  assert.ok(count <= (1 << depth), `${label}: palette exceeds index depth`);
  assert.ok(w > 0 && h > 0, `${label}: empty dims`);
  const stride = ((w * depth + 7) / 8) | 0;
  const pixelOffset = 6 + count * 2;
  assert.equal(pixelOffset + stride * h, slice.length,
    `${label}: header length equation 6+${count}*2+${stride}*${h} != slice ${slice.length}`);
  const palette = new Array(count);
  let firstMagenta = -1;
  for (let i = 0; i < count; i += 1) {
    const color = slice[6 + i * 2] | (slice[7 + i * 2] << 8);
    palette[i] = color;
    if (color === 0xf81f && firstMagenta < 0) firstMagenta = i;
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const row = pixelOffset + y * stride;
    for (let x = 0; x < w; x += 1) {
      let index;
      if (depth === 8) {
        index = slice[row + x];
      } else {
        // High nibble first; the padding nibble of odd-width rows is NEVER read
        // (a byte probe of stride bytes is not a pixel count — pack-4 trap).
        index = (x % 2 === 0) ? ((slice[row + (x >> 1)] >> 4) & 0x0f) : (slice[row + (x >> 1)] & 0x0f);
      }
      assert.ok(index < count, `${label}: index ${index} outside palette`);
      const color = palette[index];
      const r = (color >> 11) & 31; const g = (color >> 5) & 63; const b = color & 31;
      const o = (y * w + x) * 4;
      rgba[o] = (r << 3) | (r >> 2);
      rgba[o + 1] = (g << 2) | (g >> 4);
      rgba[o + 2] = (b << 3) | (b >> 2);
      rgba[o + 3] = (color === 0x0000 || index === firstMagenta) ? 0 : 255;
    }
  }
  return { kind, count, w, h, depth, stride, palette, firstMagenta, rgba };
}

/** Canonical per-image hash: dims + RGBA bytes (numbers, never image bytes). */
function canonicalHash(w, h, rgba) {
  const head = Buffer.alloc(4);
  head.writeUInt16LE(w, 0); head.writeUInt16LE(h, 2);
  return sha256(Buffer.concat([head, rgba]));
}

/* ---------------- pack plumbing ---------------- */
function packPaths(pack) {
  return {
    manifest: path.join(ROOT, 'public', `assets${pack}`, 'manifest.json'),
    images: path.join(ROOT, 'public', `assets${pack}`, 'images'),
    records: path.join(ROOT, '.analysis', `rop${pack}`, 'analysis', 'records'),
  };
}
function loadManifest(pack) {
  return JSON.parse(fs.readFileSync(packPaths(pack).manifest, 'utf8'));
}
function readRaw(pack, rec) {
  const p = path.join(packPaths(pack).records, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `p${pack} record ${rec.index} (${rec.name}) dump present`);
  const bytes = fs.readFileSync(p);
  assert.equal(bytes.length, rec.size, `p${pack} ${rec.name}: dump size == manifest size`);
  assert.equal(sha256(bytes), rec.sha256, `p${pack} ${rec.name}: dump sha256 == manifest`);
  return bytes;
}
function routeVisitedScenes(pack) {
  const dir = path.join(ROOT, 'tests', 'fixtures', `rop${pack}-routes`);
  const files = fs.readdirSync(dir).filter((f) => /^ending-\d+\.json$/.test(f));
  const visited = new Set();
  let withSteps = 0;
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!j.steps?.length) continue;
    withSteps += 1;
    for (const st of j.steps) {
      const m = st?.bank?.mapId ?? st?.beforeMap ?? null;
      if (Number.isInteger(m)) visited.add(m);
    }
  }
  return { files: files.length, withSteps, visited };
}
const rgb565Of = (r, g, b) => (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3));

for (const pack of [2, 3]) {
  const T = TALLIES[`pack${pack}`];
  const P = packPaths(pack);

  /* ---------- 1. served-vs-raw-source N/N hash comparison ---------- */
  test(`packs23 imageaudit p${pack}: ${T.occurrences}/${T.occurrences} served occurrences hash-identical to fresh raw-source decode`, () => {
    const manifest = loadManifest(pack);
    assert.equal(manifest.images.length, T.servedFiles, `p${pack} unique served files`);
    assert.equal(Object.keys(PINNED[`pack${pack}`]).length, T.servedFiles, `p${pack} hash fixture covers every file`);
    const mism = [];
    let occurrences = 0;
    for (const im of manifest.images) {
      const servedPath = path.join(P.images, `${im.id}.png`);
      assert.ok(fs.existsSync(servedPath), `p${pack} ${im.id}: served file present`);
      const served = fs.readFileSync(servedPath);
      if (sha256(served) !== im.id) mism.push(`${im.id}: served sha != content id`);
      if (im.format === 'png') {
        // PNG-origin: extraction serves the original record bytes verbatim.
        const { ihdr } = parsePng(served, im.id);
        if (ihdr.w !== im.width || ihdr.h !== im.height) {
          mism.push(`${im.id}: served IHDR ${ihdr.w}x${ihdr.h} != manifest ${im.width}x${im.height}`);
        }
        for (const o of im.occurrences) {
          occurrences += 1;
          const rec = manifest.records[o.recordIndex];
          const raw = readRaw(pack, rec);
          const slice = raw.subarray(o.offset, o.offset + o.size);
          if (sha256(slice) !== o.sourceSha256) mism.push(`${im.id}@${o.recordIndex}:${o.offset}: slice sha != occurrence claim`);
          if (!slice.equals(served)) mism.push(`${im.id}@${o.recordIndex}:${o.offset}: raw slice bytes != served file`);
        }
        if (PINNED[`pack${pack}`][im.id] !== sha256(served).slice(0, 16)) {
          mism.push(`${im.id}: served aggregate != pinned fixture (staged bytes moved?)`);
        }
        continue;
      }
      // rgb565-indexed: canonical pixel hash, both sides, from independent decodes.
      const { w: sw, h: sh, rgba: servedRgbaPixels } = servedRgba(served, im.id);
      const servedHash = canonicalHash(sw, sh, servedRgbaPixels);
      if (sw !== im.width || sh !== im.height) {
        mism.push(`${im.id}: served IHDR ${sw}x${sh} != manifest ${im.width}x${im.height}`);
      }
      for (const o of im.occurrences) {
        occurrences += 1;
        const rec = manifest.records[o.recordIndex];
        const raw = readRaw(pack, rec);
        const slice = raw.subarray(o.offset, o.offset + o.size);
        const label = `${im.id}@${o.recordIndex}:${o.offset}`;
        if (sha256(slice) !== o.sourceSha256) {
          mism.push(`${label}: slice sha != occurrence claim`);
          continue;
        }
        const f = freshDecodePacked(slice, label);
        if (f.w !== im.width || f.h !== im.height) {
          mism.push(`${label}: raw header ${f.w}x${f.h} != manifest ${im.width}x${im.height}`);
        }
        const rawHash = canonicalHash(f.w, f.h, f.rgba);
        if (rawHash !== servedHash) mism.push(`${label}: served pixel hash != raw-source pixel hash`);
      }
      if (PINNED[`pack${pack}`][im.id] !== servedHash.slice(0, 16)) {
        mism.push(`${im.id}: served aggregate != pinned fixture (staged bytes moved?)`);
      }
    }
    assert.equal(occurrences, T.occurrences, `p${pack} occurrence census`);
    assert.deepEqual(mism, [], `p${pack}: every served occurrence is the raw source bytes (id named above)`);
  });

  /* ---------- 2. transparency key audit ---------- */
  test(`packs23 imageaudit p${pack}: packed key is first-0xF81F + every-0x0000 (NOT pack 4's black-opaque rule)`, () => {
    const manifest = loadManifest(pack);
    let keyedUnique = 0;
    let keyedOcc = 0;
    let blackPal = 0;
    let blackPx = 0;
    let pixels = 0;
    const bad = [];
    for (const im of manifest.images) {
      if (im.format !== 'rgb565-indexed') continue;
      const o = im.occurrences[0];
      const rec = manifest.records[o.recordIndex];
      const raw = readRaw(pack, rec);
      const slice = raw.subarray(o.offset, o.offset + o.size);
      const f = freshDecodePacked(slice, `${im.id}@${o.recordIndex}:${o.offset}`);
      // Manifest cross-check: the claimed sentinel must BE the recomputed first key.
      const claimed = o.packed?.firstMagentaIndex ?? null;
      if ((claimed ?? -1) !== f.firstMagenta) {
        bad.push(`${im.id}: manifest firstMagenta ${claimed} != raw first-0xF81F ${f.firstMagenta}`);
      }
      if (f.firstMagenta >= 0) {
        keyedUnique += 1;
        // Inverted-key tripwire: the key slot must hold 0xF81F, never black.
        if (f.palette[f.firstMagenta] !== 0xf81f) {
          bad.push(`${im.id}: key slot holds ${f.palette[f.firstMagenta].toString(16)}, not 0xF81F`);
        }
      }
      for (const o2 of im.occurrences) {
        if ((o2.packed?.firstMagentaIndex ?? null) !== null) keyedOcc += 1;
      }
      if (f.palette.includes(0x0000)) blackPal += 1;
      pixels += f.w * f.h;
      // EVERY pixel: served alpha must equal the raw-palette rule. The served file
      // below was decoded with the type-6 path; alpha comes from the served bytes,
      // expectation from the RAW palette — a baked wrong alpha cannot hide.
      const served = fs.readFileSync(path.join(P.images, `${im.id}.png`));
      const { w: sw, h: sh, rgba } = servedRgba(served, im.id);
      assert.equal(sw, f.w, `${im.id}: served width == raw header`);
      assert.equal(sh, f.h, `${im.id}: served height == raw header`);
      let hasBlack = false;
      for (let y = 0; y < f.h; y += 1) {
        const row = 6 + f.count * 2 + y * f.stride;
        for (let x = 0; x < f.w; x += 1) {
          let index;
          if (f.depth === 8) index = slice[row + x];
          else index = (x % 2 === 0) ? ((slice[row + (x >> 1)] >> 4) & 0x0f) : (slice[row + (x >> 1)] & 0x0f);
          const color = f.palette[index];
          const expectA = (color === 0x0000 || index === f.firstMagenta) ? 0 : 255;
          const gotA = rgba[(y * f.w + x) * 4 + 3];
          if (gotA !== expectA) {
            bad.push(`${im.id} (${x},${y}): served alpha ${gotA} != key rule ${expectA}`);
            if (bad.length > 10) break;
          }
          if (color === 0x0000) {
            hasBlack = true;
            // PACK-2/3 RULE (differs from pack 4): black decodes TRANSPARENT here.
            if (gotA !== 0) bad.push(`${im.id} (${x},${y}): black pixel opaque under a black-transparent key`);
          }
          if (index === f.firstMagenta && gotA !== 0) {
            bad.push(`${im.id} (${x},${y}): key pixel not transparent`);
          }
          if (bad.length > 10) break;
        }
        if (bad.length > 10) break;
      }
      if (hasBlack) blackPx += 1;
      if (bad.length > 10) break;
    }
    assert.equal(keyedUnique, T.keyedUnique, `p${pack} unique images carrying the 0xF81F sentinel`);
    assert.equal(keyedOcc, T.keyedOccurrences, `p${pack} occurrences carrying the sentinel`);
    assert.equal(blackPal, T.blackPaletteUnique, `p${pack} images with black 0x0000 in palette`);
    assert.equal(blackPx, T.blackPixelUnique, `p${pack} images rendering a black pixel`);
    assert.equal(pixels, T.totalPixels, `p${pack} served packed pixels checked`);
    assert.deepEqual(bad.slice(0, 10), [], `p${pack}: served alpha matches the source key on every checked pixel`);
  });

  /* ---------- 2b. PNG-origin transparency survey (the OTHER rule) ---------- */
  test(`packs23 imageaudit p${pack}: PNG-origin rule surveyed — magenta key, black opaque`, () => {
    const manifest = loadManifest(pack);
    const pngs = manifest.images.filter((im) => im.format === 'png');
    assert.equal(pngs.length, T.pngOriginUnique, `p${pack} PNG-origin census`);
    // Runtime rule for PNG-origin (src/resources/assets.js applyPngColorkey +
    // manifest "png" decoder note): RGB565-quantized magenta transparent, black
    // opaque — the pack-4 rule, NOT the packed rule above. Pin what it acts on.
    let magentaPx = 0;
    let blackPx = 0;
    let magentaImgs = 0;
    let blackImgs = 0;
    let total = 0;
    for (const im of pngs) {
      const served = fs.readFileSync(path.join(P.images, `${im.id}.png`));
      const { w, h, rgba } = servedRgba(served, im.id);
      total += w * h;
      let hm = false;
      let hb = false;
      for (let i = 0; i < w * h; i += 1) {
        const q = rgb565Of(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
        if (q === 0xf81f) { magentaPx += 1; hm = true; }
        if (q === 0x0000) { blackPx += 1; hb = true; }
      }
      if (hm) magentaImgs += 1;
      if (hb) blackImgs += 1;
    }
    // Pinned survey (see .analysis/packs23/imageaudit.md): pack 2's two PNGs carry
    // neither key nor black; pack 3's eight carry black (opaque at runtime) but no key.
    if (pack === 2) {
      assert.deepEqual([magentaPx, magentaImgs, blackPx, blackImgs, total], [0, 0, 0, 0, 77010],
        'p2 PNG-origin: no magenta-quant and no black-quant pixels in 77,010');
    } else {
      assert.deepEqual([magentaPx, magentaImgs, blackPx, blackImgs, total], [0, 0, 7524, 8, 86536],
        'p3 PNG-origin: no magenta-quant pixels; 7,524 black-quant pixels (opaque at runtime) in 8/8 over 86,536');
    }
  });

  /* ---------- 3. dimensions and byte lengths vs the decoded header ---------- */
  test(`packs23 imageaudit p${pack}: served dimensions/byte lengths agree with the decoded header`, () => {
    const manifest = loadManifest(pack);
    const mism = [];
    for (const im of manifest.images) {
      const served = fs.readFileSync(path.join(P.images, `${im.id}.png`));
      const { ihdr } = parsePng(served, im.id);
      if (ihdr.w !== im.width || ihdr.h !== im.height) {
        mism.push(`${im.id}: served IHDR ${ihdr.w}x${ihdr.h} != manifest ${im.width}x${im.height}`);
      }
      for (const o of im.occurrences) {
        const rec = manifest.records[o.recordIndex];
        const raw = readRaw(pack, rec);
        const slice = raw.subarray(o.offset, o.offset + o.size);
        if (im.format === 'png') {
          if (o.size !== served.length) mism.push(`${im.id}@${o.recordIndex}:${o.offset}: occurrence size ${o.size} != served ${served.length}`);
          continue;
        }
        const f = freshDecodePacked(slice, `${im.id}@${o.recordIndex}:${o.offset}`);
        const label = `${im.id}@${o.recordIndex}:${o.offset}`;
        if (f.w !== im.width || f.h !== im.height) mism.push(`${label}: dims raw ${f.w}x${f.h} != manifest`);
        if (f.w !== ihdr.w || f.h !== ihdr.h) mism.push(`${label}: dims raw != served IHDR`);
        const depth = o.packed?.indexDepth;
        if (depth !== f.depth) mism.push(`${label}: depth manifest ${depth} != raw ${f.depth}`);
        if ((o.packed?.rowStride ?? -1) !== f.stride) mism.push(`${label}: stride manifest != raw ${f.stride}`);
        if ((o.packed?.paletteCount ?? -1) !== f.count) mism.push(`${label}: paletteCount manifest != raw ${f.count}`);
        if ((o.packed?.type ?? -1) !== f.kind) mism.push(`${label}: type manifest != raw ${f.kind}`);
        if (o.size !== slice.length) mism.push(`${label}: occurrence size != raw slice`);
      }
    }
    assert.deepEqual(mism, [], `p${pack}: no asset disagrees with its decoded header (id named above)`);
  });

  /* ---------- 4. payload numbers re-proved ---------- */
  test(`packs23 imageaudit p${pack}: payload re-proved from disk; manifest claims agree (no pack-4-style drift)`, () => {
    const manifest = loadManifest(pack);
    // Manifest summary is a claim: re-measure every count from the parsed manifest.
    assert.equal(manifest.records.length, T.summary.recordCount, `p${pack} record census`);
    assert.equal(manifest.records.filter((r) => r.name).length, T.summary.namedRecordCount, `p${pack} named records`);
    assert.equal(manifest.images.length, T.summary.uniqueImages, `p${pack} unique images`);
    const occ = manifest.images.reduce((n, im) => n + im.occurrences.length, 0);
    assert.equal(occ, T.summary.imageOccurrences, `p${pack} image occurrences`);
    assert.equal((manifest.audio || []).length, T.summary.audioCount, `p${pack} audio census`);
    const byFormat = {};
    for (const im of manifest.images) {
      for (const o of im.occurrences) byFormat[o.sourceFormat] = (byFormat[o.sourceFormat] ?? 0) + 1;
    }
    assert.deepEqual(byFormat, T.summary.imagesBySourceFormat, `p${pack} occurrence formats`);
    // Served total re-measured from disk (content-addressed names double as the check).
    let total = 0;
    for (const im of manifest.images) {
      const st = fs.statSync(path.join(P.images, `${im.id}.png`));
      total += st.size;
    }
    assert.equal(total, T.servedBytes, `p${pack} served images total re-measured from disk`);
    // Per-room background payloads: mt/IMG_M_XX single-image records (committed
    // backgroundName resolutions in src/game/rop2 + src/game/rop3/scenario.js).
    const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', `assets${pack}`, 'maps.json'), 'utf8'));
    const byName = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));
    const payloads = [];
    for (const room of maps.maps) {
      const rec = byName.get(`mt/IMG_M_${String(room.imageId).padStart(2, '0')}`);
      assert.ok(rec && rec.imageIds.length === 1, `p${pack} room ${room.id}: single background image`);
      const bytes = fs.statSync(path.join(P.images, `${rec.imageIds[0]}.png`)).size;
      payloads.push({ room: room.id, bytes });
    }
    payloads.sort((a, b) => a.bytes - b.bytes);
    const median = payloads[Math.floor(payloads.length / 2)];
    const firstRoom = payloads.find((p) => p.room === 0);
    assert.deepEqual([median.room, median.bytes], T.bgMedian, `p${pack} per-room background median`);
    assert.deepEqual([payloads[0].room, payloads[0].bytes], T.bgMin, `p${pack} per-room background min`);
    assert.deepEqual([payloads[payloads.length - 1].room, payloads[payloads.length - 1].bytes], T.bgMax, `p${pack} per-room background max`);
    // First room = map 0. Route evidence for the opening step: pack 2's frozen
    // ending-0 route opens at scene/map 0 (beforeMap 0 / bank.mapId 0 with
    // action opening:true); pack 3's opens at scene 15 (all pack-3 rooms share
    // the one background, so the first-room payload is identical either way).
    const opening = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'tests', 'fixtures', `rop${pack}-routes`, 'ending-0.json'), 'utf8'));
    assert.equal(opening.steps?.[0]?.bank?.mapId ?? opening.steps?.[0]?.beforeMap,
      pack === 2 ? 0 : 15, `p${pack} frozen route opening scene`);
    assert.deepEqual([firstRoom.room, firstRoom.bytes], T.bgMap0, `p${pack} first-room background`);
  });

  /* ---------- 5. reachable fraction of served pixels ---------- */
  test(`packs23 imageaudit p${pack}: reachable fraction under the frozen routes; rest is unevaluated, not dead`, () => {
    const { files, withSteps, visited } = routeVisitedScenes(pack);
    if (pack === 2) {
      // Same walker + same pins as the text audit (49/156 scenes over 30 routes).
      assert.equal(files, 30, 'p2 frozen route file census');
      assert.equal(withSteps, 30, 'p2 routes with steps');
      assert.equal(visited.size, 49, 'p2 visited-scene union 49/156');
      // Pack-2 scene headers carry no room field and no committed scene->room
      // mapping exists, so WHICH backgrounds the 49 visited scenes load is
      // UNKNOWN (stated, not hidden) — same honesty standard as the text audit's
      // branch-coverage UNKNOWN. What is settled: the scene proxy fraction
      // 49/156 (31.4%), and that no dead content was proven (below).
    } else {
      assert.equal(files, 20, 'p3 frozen route file census');
      assert.equal(withSteps, 20, 'p3 routes with steps');
      assert.equal(visited.size, 21, 'p3 visited-scene union 21/221');
      // Pack-3 scenes DO carry header.room: visited scenes -> visited rooms.
      const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', `assets${pack}`, 'maps.json'), 'utf8'));
      const sceneRoom = new Map(maps.scenes.map((s) => [s.id, s.header.room]));
      const visitedRooms = new Set([...visited].map((s) => sceneRoom.get(s)).filter((r) => Number.isInteger(r)));
      assert.equal(visitedRooms.size, 15, 'p3 visited rooms 15/50');
      // Every room shares the single background mt/IMG_M_00, so the room
      // background image is reachable (1/1); the bgi/ bank is global
      // (Map_loadBgi; src/resources/rop3/sprites.js) — reachable-shared, the
      // pack-4 shared-UI category. The stray bare bgi/IMG_BGI_ record shares its
      // image id with bgi/IMG_BGI_02 (deduplicated at extraction), so it is not
      // a second served asset.
      const manifest = loadManifest(pack);
      const byName = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));
      const bgIds = new Set(maps.maps.map((room) => byName.get(`mt/IMG_M_${String(room.imageId).padStart(2, '0')}`).imageIds[0]));
      assert.equal(bgIds.size, 1, 'p3 all rooms share one background image');
      assert.ok(byName.get('bgi/IMG_BGI_').imageIds[0] === byName.get('bgi/IMG_BGI_02').imageIds[0],
        'p3 stray bgi/IMG_BGI_ shares its image with BGI_02 (not dead content)');
    }
    // Per-image pool reachability (which sprite/overlay container each visited
    // room binds) is runtime state with no committed per-room mapping, so it is
    // UNKNOWN for both packs — stated, not dressed as a gap. Deliberately NOT
    // claimed: pack 4 earned its 1,208/1,210 from settled scene/bank groups;
    // packs 2/3 have no such grouping, and an unproved fraction would be the
    // byte-probe-vs-pixel-count trap at a higher level.
  });
}
