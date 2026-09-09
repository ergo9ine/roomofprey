/** Pack-1 content audit: every served string, pixel and sound vs the raw source.
 *
 *  Owns ONLY this file + tests/fixtures/rop1-contentaudit/. Reads (never writes):
 *  public/assets/{maps,linked-text,minigames,catalogs,manifest}.json,
 *  public/assets/images/*.png, public/assets/audio/*.ogg, raw VFS dumps under
 *  .analysis/records/ via public/assets/manifest.json, the committed extractor
 *  scripts/extract_{assets,catalogs}.mjs (grammar source only), and the
 *  committed runtime rules src/resources/assets.js (applyPngColorkey),
 *  src/game/script.js (FUNCTION_WIDTHS), src/game/vm.js (op52/cond1) and
 *  src/app.js (native audio addresses). No browser, no sweep, no src/ edits,
 *  no restaging. Never opens/views/attaches any media: evidence is asset ids,
 *  dimensions, byte lengths, hashes, counts and addresses only.
 *
 *  HONEST SCOPE (same standard as the three earlier audits):
 *  - Scene strings: the walk below reimplements the inspect_scripts.py grammar
 *    in-test (mf/ header, u8-count/u8-len cond script, u8-count/u16-len func
 *    script, u8 count + u8 body-lengths with the NUL OUTSIDE the declared
 *    length). There is NO committed JS scene-string decoder, so this is NOT
 *    an independent-decoder check. What anchors it: every map walks to exact
 *    EOF (consumedBytes == byteLength == raw record size), every body carries
 *    its trailing NUL, served offset/byteLength == walked position, and served
 *    counts match walked counts. A port-to-itself round-trip could pass with
 *    wrong bytes; this cannot - the bytes come from the APK dumps.
 *  - Catalogs: compared via a FRESH buildCatalogs() run over the raw dumps
 *    (rebuild-identical), PLUS a field-by-field fatal-decode walk. LIMIT: the
 *    rebuild shares the extractor grammar, so the catalog leg proves served
 *    == current raw dumps, not an independent framing.
 *  - Pixels: the packed decoder is reimplemented in-test from the documented
 *    grammar (extract_assets.py docstring + manifest decoder strings); the
 *    PNG leg is byte-identity served == raw slice. Same anchors as packs 2/3:
 *    header length equation recomputed from the header, slice sha256 pins,
 *    content-addressed served ids.
 *  - Audio: byte-identity served == raw dumps (OggS tripwire only).
 *    Decodability (page/CRC walk) rests on the extractor and is NOT re-proved
 *    here - same limit the packs-2/3 legs of audio-audit carry.
 *
 *  What each test proves (a real defect fails loudly, by bank + offset):
 *  1. Text 4439/4439 CP949-fatal, N/N, no rewording; the 4 minigame
 *     source-empty slots are pinned source-carried padding, not defects.
 *  2. Pixels 707/707 served occurrences hash-identical to fresh raw decode.
 *  3. Transparency DERIVED for pack 1: packed rule is first-0xF81F slot plus
 *     EVERY 0x0000 transparent (matches packs 2-3, refutes pack 4's
 *     black-opaque rule with 6,891 black non-key pixels transparent in the
 *     served bytes); PNG-origin rule is magenta key / black opaque at
 *     runtime (applyPngColorkey), surveyed not baked. Alpha checked on every
 *     pixel: 3,204,947, zero violations.
 *  4. Dimensions/payloads re-proved from disk; repo figures agree (no
 *     pack-4-style drift).
 *  5. Audio 20/20 byte-identical to raw; BGM namespace snd/_S_BG_%02d
 *     (LoadBGMSound @0x5c8f4, GOT @0x6e918) 9 tracks 00-08, SFX namespace
 *     snd/_S_EFF_%02d (LoadEffectSound @0x5c790, PlayLoadedEffect @0x5c64c,
 *     StopEffectSound @0x5c5a0, menu preview SM_PlayMenu @0x5c6b4 id 4) 11
 *     tracks 00-10; every referenced id resolves, none dangling.
 *  6. Reachability: UNKNOWN denominator (no frozen step routes for pack 1) -
 *     stated, not guessed. Reference coverage (every served track referenced,
 *     menu/catalog text reachable via native callers) is reported as-is.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

import { buildCatalogs } from '../scripts/extract_catalogs.mjs';
import { FUNCTION_WIDTHS, parseConditionChunk } from '../src/game/script.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop1-contentaudit');
const PIN = JSON.parse(fs.readFileSync(path.join(FIX, 'tallies.json'), 'utf8'));
const HASHES = JSON.parse(fs.readFileSync(path.join(FIX, 'hashes.json'), 'utf8'));
const FATAL = new TextDecoder('euc-kr', { fatal: true });
const LOOSE = new TextDecoder('euc-kr');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const MAN = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'manifest.json'), 'utf8'));
const MAPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8'));
const LINKED = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'linked-text.json'), 'utf8'));
const MINIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'minigames.json'), 'utf8'));
const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'catalogs.json'), 'utf8'));
const byName = new Map(MAN.records.filter((r) => r.name).map((r) => [r.name, r]));

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from manifest although the corpus declares it`);
  const p = path.join(ROOT, '.analysis', 'records', `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name}: raw dump absent although the corpus declares it`);
  const bytes = fs.readFileSync(p);
  assert.equal(bytes.length, rec.size, `${name}: dump size != manifest size`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 != manifest sha256`);
  return bytes;
}

/* ---------------- text: fresh walk of one mf/ record (inspect_scripts grammar) --- */
/** Exact reimplementation of scripts/inspect_scripts.py::read_map. */
function walkMap(raw, label) {
  let pos = 0;
  const take = (n) => { const s = pos; pos += n; assert.ok(pos <= raw.length, `${label}: read past EOF`); return s; };
  const u8 = () => raw[take(1)];
  const u16 = () => raw[take(1)] | (raw[take(1)] << 8);
  const t8 = () => { const n = u8(); take(n); };
  u8(); u8(); t8(); t8();
  take(u8()); // imageResources
  for (let k = 0; k < 3; k += 1) { const n = u8(); take(n * 5); } // objects
  take(u8() * 6); // doors (size 6: index,x,y,eventId)
  take(u8()); // spriteResources
  { // sprites: 5 bytes + 1 eventId byte iff raw_x & 0x8000
    const n = u8();
    for (let i = 0; i < n; i += 1) {
      const s = pos; take(5);
      const rawX = raw[s + 1] | (raw[s + 2] << 8);
      if (rawX & 0x8000) take(1);
    }
  }
  const cond = (() => { const start = pos; const count = u8(); const lens = []; for (let i = 0; i < count; i += 1) lens.push(u8()); const data = pos; for (const l of lens) take(l); return { start, count }; })();
  void cond;
  const func = (() => { const start = pos; const count = u8(); const lens = []; for (let i = 0; i < count; i += 1) lens.push(u16()); const data = pos; for (const l of lens) take(l); return { start, count }; })();
  void func;
  const textStart = pos;
  const count = u8();
  const lens = Array.from(raw.subarray(pos, pos + count)); pos += count;
  const strings = [];
  for (const len of lens) {
    const start = pos; take(len);
    assert.equal(raw[pos], 0x00, `${label}: missing NUL terminator at ${pos}`);
    pos += 1;
    strings.push({ start, len });
  }
  return { textStart, strings, consumed: pos, size: raw.length };
}

/** Fresh walk of a [u16 total][u16 count][u16 offsets] NUL-terminated bank. */
function walkBank(raw, label) {
  const total = raw[0] | (raw[1] << 8);
  const count = raw[2] | (raw[3] << 8);
  assert.equal(total, raw.length, `${label}: total u16 == record size`);
  const offs = [];
  for (let i = 0; i < count; i += 1) offs.push(raw[4 + 2 * i] | (raw[5 + 2 * i] << 8));
  assert.equal(offs[0], 4 + 2 * count, `${label}: first string at offset-table end`);
  return offs.map((start, i) => ({ start, end: i + 1 < count ? offs[i + 1] : total }));
}

/* ---------- 1. text: 4439/4439 served strings vs the raw source ---------- */

test('rop1 contentaudit text: 3960/3960 scene strings decode CP949-fatal, N/N, no rewording', () => {
  assert.equal(MAPS.maps.length, PIN.text.maps, 'map census 71');
  const failures = [];
  let n = 0;
  for (const mp of MAPS.maps) {
    const raw = readRaw(mp.path);
    assert.equal(raw.length, mp.byteLength, `${mp.path}: served byteLength == raw record size`);
    const w = walkMap(raw, mp.path);
    assert.equal(w.consumed, w.size, `${mp.path}: exact EOF (consumed == size)`);
    assert.equal(w.textStart, mp.strings.offset, `${mp.path}: string table offset`);
    assert.equal(w.strings.length, mp.strings.count, `${mp.path}: string count`);
    assert.equal(w.strings.length, mp.strings.entries.length, `${mp.path}: served entry census`);
    w.strings.forEach((ws, i) => {
      const e = mp.strings.entries[i];
      const label = `${mp.path} e${e.id}`;
      n += 1;
      if (ws.start !== e.offset || ws.len !== e.byteLength) {
        failures.push(`${label}: served off/len ${e.offset}/${e.byteLength} != raw ${ws.start}/${ws.len}`);
        return;
      }
      const body = raw.subarray(ws.start, ws.start + ws.len);
      for (let k = 0; k < body.length; k += 1) {
        if (body[k] === 0x00) { failures.push(`${label}@${ws.start}: interior NUL`); return; }
      }
      let dec;
      try {
        dec = FATAL.decode(body);
      } catch (err) {
        failures.push(`${label}@${ws.start}: CP949-fatal threw (${err.message})`);
        return;
      }
      if (dec.length === 0) { failures.push(`${label}@${ws.start}: decodes empty`); return; }
      if (LOOSE.decode(body).includes('�')) { failures.push(`${label}@${ws.start}: replacement char`); return; }
      if (dec !== e.text) failures.push(`${label}@${ws.start}: served text != raw decode (rewording)`);
    });
  }
  assert.equal(n, PIN.text.sceneStrings, 'scene string census 3960/3960');
  assert.deepEqual(PIN.text.cp949Exceptions, [], 'no CP949-extension exception needed (Node euc-kr covered all 3960)');
  assert.deepEqual(failures, [], 'no decode failure (bank + offset named above)');
});

test('rop1 contentaudit text: linked 11/11 + minigames 20/20 vs raw banks; 4 source-empty slots pinned', () => {
  let n = 0;
  const failures = [];
  for (const [bank, v] of Object.entries(LINKED.banks)) {
    const src = LINKED.sources[bank];
    const raw = readRaw(src.name);
    const entries = walkBank(raw, bank);
    assert.equal(entries.length, v.count, `${bank}: count`);
    assert.equal(entries.length, v.entries.length, `${bank}: served census`);
    entries.forEach((we, i) => {
      const e = v.entries[i];
      n += 1;
      if (we.start !== e.byteOffset || we.end - we.start !== e.size) {
        failures.push(`${bank}[${e.id}]: served off/size != raw`);
        return;
      }
      const body = raw.subarray(we.start, we.end - 1);
      assert.equal(raw[we.end - 1], 0x00, `${bank}[${e.id}]: missing NUL`);
      const dec = FATAL.decode(body);
      if (dec !== e.text) failures.push(`${bank}[${e.id}]: rewording`);
      if (dec === '') failures.push(`${bank}[${e.id}]: empty (linked banks carry no padding)`);
    });
  }
  assert.equal(n, PIN.text.linkedStrings, 'linked census 11/11');
  // Minigames bank t/_T_M_TOUCH: same framing; 4 size-1 source-empty slots.
  const src = MINIG.source;
  const raw = readRaw(src.name);
  const entries = walkBank(raw, 't/_T_M_TOUCH');
  assert.equal(entries.length, MINIG.entries.length, 'minigame census 20/20');
  const empty = [];
  entries.forEach((we, i) => {
    const e = MINIG.entries[i];
    n += 1;
    assert.equal(we.start, e.byteOffset, `mini[${e.id}]: offset`);
    assert.equal(we.end - we.start, e.size, `mini[${e.id}]: size`);
    assert.equal(raw[we.end - 1], 0x00, `mini[${e.id}]: missing NUL`);
    const body = raw.subarray(we.start, we.end - 1);
    if (body.length === 0) {
      empty.push(e.id);
      if (e.text !== '') failures.push(`mini[${e.id}]: source-empty slot served non-empty`);
      return;
    }
    const dec = FATAL.decode(body);
    if (dec !== e.text) failures.push(`mini[${e.id}]: rewording`);
  });
  assert.deepEqual(empty, PIN.text.minigameEmptySlots, 'the 4 source-empty slots are exactly the pinned padding (dead, faithful)');
  assert.equal(MINIG.entries.length, PIN.text.minigameEntries, 'minigame census');
  assert.deepEqual(failures, [], 'no linked/minigame failure');
});

test('rop1 contentaudit text: catalogs rebuild-identical from raw + 448 strings CP949-fatal', () => {
  const { catalogJson } = buildCatalogs({});
  assert.deepEqual(catalogJson, CAT, 'served catalogs.json == fresh extraction from the raw dumps');
  const FIELD_KEYS = ['name', 'dsc', 'title', 'outline', 'subject', 'job', 'skill'];
  let n = 0;
  const failures = [];
  for (const [gid, g] of Object.entries(CAT.groups)) {
    for (const row of g.rows) {
      for (const k of FIELD_KEYS) {
        if (typeof row[k] !== 'string') continue;
        n += 1;
        if (row[k].includes('�')) failures.push(`group ${gid} row ${row.id}.${k}: replacement char`);
      }
    }
  }
  for (const e of CAT.rtgm.entries) {
    n += 1;
    if (e.text.includes('�')) failures.push(`rtgm[${e.id}]: replacement char`);
  }
  assert.equal(n, PIN.text.catalogFields + PIN.text.rtgmEntries, 'catalog string census 448/448');
  // The fatal-decode proof for catalogs lives in the rebuild above:
  // buildCatalogs decodes every field with TextDecoder(euc-kr, fatal) and
  // throws on the first failure, over exact-EOF row walks of the raw dumps.
  assert.equal(CAT.groups['6'].rows[0].subject, '의문의 초대', 'anchor row survives verbatim');
  assert.equal(CAT.rtgm.entries[28].text, '키워드 입수', 'anchor entry survives verbatim');
  assert.deepEqual(failures, [], 'no catalog failure');
  assert.equal(
    PIN.text.sceneStrings + PIN.text.linkedStrings + PIN.text.minigameEntries
    + PIN.text.catalogFields + PIN.text.rtgmEntries,
    PIN.text.totalStrings,
    'grand total 4439/4439',
  );
});

/* ---------------- pixels: served-vs-raw-source N/N ---------------- */

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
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
function parsePng(bytes, label) {
  for (let i = 0; i < 8; i += 1) assert.equal(bytes[i], PNG_SIG[i], `${label}: PNG signature`);
  let pos = 8;
  let ihdr = null;
  const idat = [];
  let plte = null;
  let ended = false;
  while (pos < bytes.length) {
    const length = bytes.readUInt32BE(pos);
    const kind = bytes.toString('ascii', pos + 4, pos + 8);
    const payload = bytes.subarray(pos + 8, pos + 8 + length);
    assert.equal(crc32(Buffer.concat([Buffer.from(kind, 'ascii'), payload])), bytes.readUInt32BE(pos + 8 + length), `${label}: ${kind} CRC`);
    if (kind === 'IHDR') {
      ihdr = { w: payload.readUInt32BE(0), h: payload.readUInt32BE(4), depth: payload[8], color: payload[9] };
    } else if (kind === 'IDAT') idat.push(payload);
    else if (kind === 'PLTE') plte = payload;
    else if (kind === 'IEND') { ended = true; break; }
    pos += 12 + length;
  }
  assert.ok(ended && ihdr, `${label}: truncated PNG`);
  const ch = { 6: 4, 2: 3, 3: 1 }[ihdr.color];
  assert.ok(ch, `${label}: unsupported color type ${ihdr.color}`);
  const raw = inflateSync(Buffer.concat(idat));
  let p = 0;
  const rows = [];
  let prev = Buffer.alloc(ihdr.w * ch);
  for (let y = 0; y < ihdr.h; y += 1) {
    const f = raw[p]; p += 1;
    const line = Buffer.from(raw.subarray(p, p + ihdr.w * ch)); p += ihdr.w * ch;
    for (let i = 0; i < ihdr.w * ch; i += 1) {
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
        v = (line[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      line[i] = v;
    }
    rows.push(line); prev = line;
  }
  const px = Buffer.concat(rows);
  if (ihdr.color === 3) {
    const rgba = Buffer.alloc(ihdr.w * ihdr.h * 4);
    for (let i = 0; i < ihdr.w * ihdr.h; i += 1) {
      rgba[i * 4] = plte[px[i] * 3]; rgba[i * 4 + 1] = plte[px[i] * 3 + 1];
      rgba[i * 4 + 2] = plte[px[i] * 3 + 2]; rgba[i * 4 + 3] = 255;
    }
    return { w: ihdr.w, h: ihdr.h, rgba };
  }
  if (ihdr.color === 2) {
    const rgba = Buffer.alloc(ihdr.w * ihdr.h * 4);
    for (let i = 0; i < ihdr.w * ihdr.h; i += 1) {
      rgba[i * 4] = px[i * 3]; rgba[i * 4 + 1] = px[i * 3 + 1];
      rgba[i * 4 + 2] = px[i * 3 + 2]; rgba[i * 4 + 3] = 255;
    }
    return { w: ihdr.w, h: ihdr.h, rgba };
  }
  return { w: ihdr.w, h: ihdr.h, rgba: px };
}

/** Fresh in-test decode of one packed slice (documented grammar, not imported). */
function freshDecodePacked(slice, label) {
  const kind = slice[0];
  let count = slice[1];
  const w = slice[2] | (slice[3] << 8);
  const h = slice[4] | (slice[5] << 8);
  assert.ok(kind === 0x04 || kind === 0x08 || kind === 0x14 || kind === 0x18, `${label}: packed type ${kind}`);
  const depth = kind & 15;
  assert.ok(depth === 4 || depth === 8, `${label}: depth ${depth}`);
  if (count === 0) count = 256;
  const stride = ((w * depth + 7) / 8) | 0;
  assert.equal(6 + count * 2 + stride * h, slice.length, `${label}: header length equation`);
  const palette = [];
  let firstMagenta = -1;
  for (let i = 0; i < count; i += 1) {
    const color = slice[6 + i * 2] | (slice[7 + i * 2] << 8);
    palette.push(color);
    if (color === 0xf81f && firstMagenta < 0) firstMagenta = i;
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const row = 6 + count * 2 + y * stride;
    for (let x = 0; x < w; x += 1) {
      const ix = depth === 8 ? slice[row + x] : ((slice[row + (x >> 1)] >> (x % 2 === 0 ? 4 : 0)) & 0x0f);
      const color = palette[ix];
      const r = (color >> 11) & 31; const g = (color >> 5) & 63; const b = color & 31;
      const o = (y * w + x) * 4;
      rgba[o] = (r << 3) | (r >> 2);
      rgba[o + 1] = (g << 2) | (g >> 4);
      rgba[o + 2] = (b << 3) | (b >> 2);
      rgba[o + 3] = (color === 0x0000 || ix === firstMagenta) ? 0 : 255;
    }
  }
  return { w, h, rgba, palette, firstMagenta, depth, stride, count, kind };
}
function canonicalHash(w, h, rgba) {
  const head = Buffer.alloc(4);
  head.writeUInt16LE(w, 0); head.writeUInt16LE(h, 2);
  return sha256(Buffer.concat([head, rgba]));
}
function rawByIndex(index) {
  const rec = MAN.records[index];
  const p = path.join(ROOT, '.analysis', 'records', `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `record ${index}: raw dump absent`);
  const bytes = fs.readFileSync(p);
  assert.equal(bytes.length, rec.size, `record ${index}: dump size != manifest size`);
  assert.equal(sha256(bytes), rec.sha256, `record ${index}: dump sha256 != manifest`);
  return bytes;
}

test('rop1 contentaudit pixels: 707/707 served occurrences hash-identical to fresh raw decode', () => {
  assert.equal(MAN.images.length, PIN.images.servedFiles, 'served file census 692/692');
  assert.equal(Object.keys(HASHES).length, PIN.images.servedFiles, 'hash fixture covers every file');
  const mism = [];
  let occ = 0;
  let packedOcc = 0;
  let pngOcc = 0;
  for (const im of MAN.images) {
    const servedPath = path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`);
    const served = fs.readFileSync(servedPath);
    if (sha256(served) !== im.id) mism.push(`${im.id}: served sha != content id`);
    if (HASHES[im.id]?.file !== sha256(served).slice(0, 16)) {
      mism.push(`${im.id}: served bytes moved vs pinned fixture`);
    }
    if (im.format === 'png') {
      const { w, h, rgba } = parsePng(served, im.id);
      if (w !== im.width || h !== im.height) mism.push(`${im.id}: served IHDR != manifest`);
      if (HASHES[im.id]?.pixels !== canonicalHash(w, h, rgba).slice(0, 16)) {
        mism.push(`${im.id}: served pixel aggregate != pinned fixture`);
      }
      for (const o of im.occurrences) {
        occ += 1; pngOcc += 1;
        const raw = rawByIndex(o.recordIndex);
        const slice = raw.subarray(o.offset, o.offset + o.size);
        if (sha256(slice) !== o.sourceSha256) mism.push(`${im.id}@${o.recordIndex}:${o.offset}: slice sha != occurrence claim`);
      }
      continue;
    }
    const { w: sw, h: sh, rgba: srgba } = parsePng(served, im.id);
    const servedHash = canonicalHash(sw, sh, srgba);
    if (HASHES[im.id]?.pixels !== servedHash.slice(0, 16)) {
      mism.push(`${im.id}: served pixel aggregate != pinned fixture`);
    }
    for (const o of im.occurrences) {
      occ += 1; packedOcc += 1;
      const raw = rawByIndex(o.recordIndex);
      const slice = raw.subarray(o.offset, o.offset + o.size);
      if (sha256(slice) !== o.sourceSha256) mism.push(`${im.id}@${o.recordIndex}:${o.offset}: slice sha != occurrence claim`);
    }
  }
  // Slice-anchored pixel comparison (kept as its own pass so the census
  // asserts above run even if a slice pin drifts).
  for (const im of MAN.images) {
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`));
    for (const o of im.occurrences) {
      const raw = rawByIndex(o.recordIndex);
      const slice = raw.subarray(o.offset, o.offset + o.size);
      const label = `${im.id}@${o.recordIndex}:${o.offset}`;
      if (sha256(slice) !== o.sourceSha256) { mism.push(`${label}: slice sha != occurrence claim`); continue; }
      if (o.sourceFormat === 'png') {
        if (!slice.equals(served)) mism.push(`${label}: raw slice bytes != served file`);
      } else {
        const f = freshDecodePacked(slice, label);
        const { w: sw2, h: sh2, rgba: srgba2 } = parsePng(served, im.id);
        if (canonicalHash(f.w, f.h, f.rgba) !== canonicalHash(sw2, sh2, srgba2)) {
          mism.push(`${label}: served pixel hash != raw-source pixel hash`);
        }
      }
    }
  }
  assert.equal(occ, PIN.images.occurrences, 'occurrence census 707/707');
  assert.equal(packedOcc, PIN.images.packedOccurrences, 'packed occurrences 142');
  assert.equal(pngOcc, PIN.images.pngOccurrences, 'png occurrences 565');
  assert.deepEqual(mism, [], 'every served occurrence is the raw source bytes (id named above)');
});

test('rop1 contentaudit transparency: packed key is first-0xF81F + every-0x0000 (packs 2-3 rule, NOT pack 4)', () => {
  let keyedUnique = 0;
  let keyedOcc = 0;
  let blackPal = 0;
  let blackPx = 0;
  let pixels = 0;
  let blackNonKeyTransparent = 0;
  const bad = [];
  for (const im of MAN.images) {
    if (im.format !== 'rgb565-indexed') continue;
    const o = im.occurrences[0];
    const raw = rawByIndex(o.recordIndex);
    const slice = raw.subarray(o.offset, o.offset + o.size);
    const f = freshDecodePacked(slice, `${im.id}@${o.recordIndex}:${o.offset}`);
    const claimed = o.packed?.firstMagentaIndex ?? null;
    if ((claimed ?? -1) !== f.firstMagenta) bad.push(`${im.id}: manifest firstMagenta != raw first-0xF81F`);
    if (f.firstMagenta >= 0) {
      keyedUnique += 1;
      if (f.palette[f.firstMagenta] !== 0xf81f) bad.push(`${im.id}: key slot is not 0xF81F`);
    }
    for (const o2 of im.occurrences) {
      if ((o2.packed?.firstMagentaIndex ?? null) !== null) keyedOcc += 1;
    }
    if (f.palette.includes(0x0000)) blackPal += 1;
    pixels += f.w * f.h;
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`));
    const { rgba } = parsePng(served, im.id);
    let hasBlack = false;
    for (let y = 0; y < f.h; y += 1) {
      const row = 6 + f.count * 2 + y * f.stride;
      for (let x = 0; x < f.w; x += 1) {
        const ix = f.depth === 8 ? slice[row + x] : ((slice[row + (x >> 1)] >> (x % 2 === 0 ? 4 : 0)) & 0x0f);
        const color = f.palette[ix];
        const expectA = (color === 0x0000 || ix === f.firstMagenta) ? 0 : 255;
        if (rgba[(y * f.w + x) * 4 + 3] !== expectA) {
          bad.push(`${im.id} (${x},${y}): served alpha != key rule`);
          if (bad.length > 10) break;
        }
        if (color === 0x0000) {
          hasBlack = true;
          if (ix !== f.firstMagenta) blackNonKeyTransparent += 1;
        }
        if (bad.length > 10) break;
      }
      if (bad.length > 10) break;
    }
    if (hasBlack) blackPx += 1;
    if (bad.length > 10) break;
  }
  assert.equal(keyedUnique, PIN.images.keyedUnique, 'unique packed images carrying the 0xF81F sentinel: 117');
  assert.equal(keyedOcc, PIN.images.keyedOccurrences, 'occurrences carrying the sentinel: 121');
  assert.equal(blackPal, PIN.images.blackPaletteUnique, 'packed images with 0x0000 in palette: 130');
  assert.equal(blackPx, PIN.images.blackPixelUnique, 'packed images rendering a black pixel: 15');
  assert.equal(pixels, PIN.images.packedPixels, 'served packed pixels checked: 190,621');
  assert.deepEqual(bad.slice(0, 10), [], 'served alpha matches the source key on every checked pixel');
  // The pack-4 rule (black opaque) is REFUTED for pack 1 packed images:
  // thousands of black non-key pixels are transparent in the served bytes.
  assert.equal(blackNonKeyTransparent, PIN.images.blackNonKeyTransparentPx, '6,891 black non-key pixels transparent (pack-4 rule fails here)');
  assert.ok(blackNonKeyTransparent > 0, 'pack 1 packed rule matches packs 2-3, not pack 4');
});

test('rop1 contentaudit transparency: PNG-origin survey - magenta key, black opaque, tRNS stripped at runtime', () => {
  const pngs = MAN.images.filter((im) => im.format === 'png');
  assert.equal(pngs.length, PIN.images.pngUnique, 'PNG-origin census 554/554');
  const q565 = (r, g, b) => (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3));
  let magentaPx = 0;
  let magentaImgs = 0;
  let blackPx = 0;
  let blackImgs = 0;
  let total = 0;
  let nonOpaque = 0;
  for (const im of pngs) {
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`));
    const { w, h, rgba } = parsePng(served, im.id);
    total += w * h;
    let hm = false;
    let hb = false;
    for (let i = 0; i < w * h; i += 1) {
      if (rgba[i * 4 + 3] !== 255) nonOpaque += 1;
      if (q565(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) === 0xf81f) { magentaPx += 1; hm = true; }
      if (q565(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) === 0x0000) { blackPx += 1; hb = true; }
    }
    if (hm) magentaImgs += 1;
    if (hb) blackImgs += 1;
  }
  // Runtime rule (src/resources/assets.js applyPngColorkey + manifest png
  // decoder note, native _knlGrpCreateImagePNG/MC_grpInitContext): served
  // files stay fully opaque; magenta goes transparent at draw, black stays
  // opaque. Pin what the rule acts on.
  assert.equal(nonOpaque, 0, 'served PNG-origin alpha is all-opaque (key applied at runtime, never baked)');
  assert.deepEqual(
    [magentaPx, magentaImgs, blackPx, blackImgs, total],
    [PIN.images.pngMagentaPx, PIN.images.pngMagentaImgs, PIN.images.pngBlackPx, PIN.images.pngBlackImgs, PIN.images.pngPixels],
    'PNG-origin survey: 266,391 magenta-quant px in 334 imgs; 277,553 black-quant px in 165 imgs; 3,014,326 px',
  );
  assert.equal(
    PIN.images.packedPixels + PIN.images.pngPixels,
    PIN.images.totalPixels,
    '3,204,947 pixels alpha-checked in total',
  );
});

/* ---------- 4. dimensions + payloads ---------- */

test('rop1 contentaudit payloads: dims agree with decoded headers; totals re-proved; repo figures agree', () => {
  const mism = [];
  for (const im of MAN.images) {
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`));
    const { w, h } = parsePng(served, im.id);
    if (w !== im.width || h !== im.height) mism.push(`${im.id}: served IHDR != manifest`);
    for (const o of im.occurrences) {
      if (o.sourceFormat !== 'png') {
        const raw = rawByIndex(o.recordIndex);
        const f = freshDecodePacked(raw.subarray(o.offset, o.offset + o.size), `${im.id}@${o.recordIndex}:${o.offset}`);
        if (f.w !== im.width || f.h !== im.height || f.w !== w || f.h !== h) {
          mism.push(`${im.id}@${o.recordIndex}:${o.offset}: raw header != served`);
        }
      }
    }
  }
  assert.deepEqual(mism, [], 'no asset disagrees with its decoded header');
  let disk = 0;
  for (const im of MAN.images) disk += fs.statSync(path.join(ROOT, 'public', 'assets', 'images', `${im.id}.png`)).size;
  assert.equal(disk, PIN.images.servedBytes, 'served images re-measured from disk: 556,161 B');
  let audioDisk = 0;
  for (const a of MAN.audio) audioDisk += fs.statSync(path.join(ROOT, 'public', 'assets', 'audio', `${a.id}.ogg`)).size;
  assert.equal(audioDisk, PIN.audio.totalBytes, 'served audio re-measured from disk: 2,914,234 B');
  // Repo figures: VFS 3,871,981 B quoted in docs/PORTING_PLAN.md == manifest vfsSize.
  assert.equal(MAN.source.vfsSize, PIN.payload.vfsSize, 'VFS size pin 3,871,981');
  assert.deepEqual(PIN.repoFigures.disagree, [], 'no repo figure disagrees (unlike pack 4 3.5 MB drift)');
});

/* ---------- 5. audio: 20/20 vs raw + namespace resolution ---------- */

test('rop1 contentaudit audio: 20/20 served tracks byte-identical to the raw VFS dumps', () => {
  assert.equal(MAN.audio.length, PIN.audio.tracks, 'audio census 20/20');
  const bgm = MAN.audio.filter((a) => a.name.startsWith('snd/_S_BG_'));
  const sfx = MAN.audio.filter((a) => a.name.startsWith('snd/_S_EFF_'));
  assert.equal(bgm.length, PIN.audio.bgm, 'BGM 9 (00-08)');
  assert.equal(sfx.length, PIN.audio.sfx, 'SFX 11 (00-10)');
  assert.deepEqual(bgm.map((a) => a.name), Array.from({ length: 9 }, (_, i) => `snd/_S_BG_${String(i).padStart(2, '0')}.ogg`));
  assert.deepEqual(sfx.map((a) => a.name), Array.from({ length: 11 }, (_, i) => `snd/_S_EFF_${String(i).padStart(2, '0')}.ogg`));
  bgm.forEach((a, i) => assert.equal(a.recordIndex, PIN.audio.firstRecord + i, `${a.name} recordIndex`));
  sfx.forEach((a, i) => assert.equal(a.recordIndex, PIN.audio.firstRecord + 9 + i, `${a.name} recordIndex`));
  const mism = [];
  const OGGS = Buffer.from([0x4f, 0x67, 0x67, 0x53]);
  for (const a of MAN.audio) {
    const rec = MAN.records[a.recordIndex];
    const raw = readRaw(rec.name);
    if (raw.length !== a.size || sha256(raw) !== a.sha256) { mism.push(`${a.name}: raw dump != manifest pin`); continue; }
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets', 'audio', `${a.id}.ogg`));
    if (!raw.equals(served)) mism.push(`${a.name}: served bytes != raw source bytes`);
    if (!served.slice(0, 4).equals(OGGS)) mism.push(`${a.name}: served head is not OggS`);
  }
  assert.deepEqual(mism, [], 'every served track is the raw source bytes (name above)');
});

test('rop1 contentaudit audio: BGM + SFX namespaces resolve; no referenced-but-unresolved id', () => {
  // BGM namespace: snd/_S_BG_%02d.ogg via LoadBGMSound @0x5c8f4 over the GOT
  // literal @0x6e918; SFX namespace: snd/_S_EFF_%02d.ogg via LoadEffectSound
  // @0x5c790 (11 handles = NATIVE_EFFECT_HANDLES), PlayLoadedEffect @0x5c64c,
  // StopEffectSound @0x5c5a0, menu preview SM_PlayMenu @0x5c6b4 (id 4).
  // Committed width: FUNCTION_WIDTHS[52] == 1 (effect sound, src/game/vm.js
  // case 52); BGM selection is cond 1 [bgmId, enabled] (src/game/vm.js +
  // src/game/opening.js), headers carry musicId per map.
  assert.equal(FUNCTION_WIDTHS[52], 1, 'op52 width pinned (drift fails loudly)');
  const servedBgm = new Set(MAN.audio.filter((a) => a.name.startsWith('snd/_S_BG_')).map((a) => a.name));
  const servedSfx = new Set(MAN.audio.filter((a) => a.name.startsWith('snd/_S_EFF_')).map((a) => a.name));
  const bgmName = (id) => `snd/_S_BG_${String(id).padStart(2, '0')}.ogg`;
  const sfxName = (id) => `snd/_S_EFF_${String(id).padStart(2, '0')}.ogg`;
  // SFX: every op52 operand in the 1017-chunk corpus resolves to a served file.
  let op52 = 0;
  const sfxSeen = new Set();
  const unresolved = [];
  for (const mp of MAPS.maps) {
    for (const ch of mp.functions.chunks) {
      const bytes = Buffer.from(ch.hex, 'hex');
      let p = 0;
      while (p < bytes.length) {
        const op = bytes[p]; p += 1;
        const w = FUNCTION_WIDTHS[op];
        const ops = bytes.slice(p, p + w); p += w;
        if (op === 52) {
          op52 += 1;
          sfxSeen.add(ops[0]);
          if (!servedSfx.has(sfxName(ops[0]))) unresolved.push(`map ${mp.id}#${ch.id}: op52 SFX ${ops[0]} resolves to nothing`);
        }
      }
    }
  }
  assert.equal(op52, PIN.audio.op52Operands, 'op52 corpus census 328');
  assert.deepEqual(unresolved, [], 'no referenced SFX id is unresolved (silence where the app has sound)');
  assert.deepEqual([...sfxSeen].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'all 11 SFX ids referenced; none unreferenced');
  // BGM: cond-1 operands (38 sites) + map header musicId all resolve 0..8.
  // Cond-1 walk uses the committed decoder (src/game/script.js), read-only;
  // the closed-form encoding (id <= functionCount = function ref, 0xff =
  // branch marker, else code = 254 - id) is guarded by the sibling
  // tests/rop1-crossaudit.test.js exact-EOF corpus proof.
  const hexToBytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));
  let cond1 = 0;
  const bgmSeen = new Set();
  for (const mp of MAPS.maps) {
    const functionCount = mp.functions.chunks.length;
    for (const ch of mp.conditions.chunks) {
      if (ch.length === 0) continue;
      const walk = (list) => {
        for (const node of list) {
          if (node.kind === 'cond') {
            if (node.code === 1) {
              cond1 += 1;
              const v = node.operands[0];
              bgmSeen.add(v);
              if (!servedBgm.has(bgmName(v))) unresolved.push(`map ${mp.id}#${ch.id}: cond1 BGM ${v} resolves to nothing`);
            }
          } else if (node.kind === 'branch') {
            for (const b of node.branches) walk(b);
          }
        }
      };
      walk(parseConditionChunk(hexToBytes(ch.hex), functionCount, { mapId: mp.id, chunkId: ch.id }));
    }
  }
  assert.equal(cond1, PIN.audio.cond1Operands, 'cond-1 BGM corpus census 38');
  assert.deepEqual([...bgmSeen].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8], 'cond-1 references every served BGM id');
  for (const mp of MAPS.maps) {
    if (!servedBgm.has(bgmName(mp.musicId))) unresolved.push(`map ${mp.id}: header musicId ${mp.musicId} resolves to nothing`);
  }
  assert.deepEqual(unresolved, [], 'no referenced BGM id is unresolved');
});

/* ---------- 6. reachability: UNKNOWN denominator, reference coverage stated --- */

test('rop1 contentaudit reachability: UNKNOWN scene denominator; audio fully referenced; menu text reachable', () => {
  // Pack 1 has no frozen step routes (tests/fixtures/rop{2,3}-routes have
  // per-step scene ids; pack 1 has browser-run certifications without step
  // maps). Which scenes the 18 ending lanes visit is therefore UNKNOWN -
  // stated, not guessed. Unreachable content would be dead content, but no
  // denominator exists to prove any fraction.
  //
  // This used to assert that tests/fixtures/rop1-routes does not EXIST. That
  // directory now does exist, and UNKNOWN is still honest - so the old
  // assertion was testing the wrong thing. What it holds is a static
  // reachability deriver (chain-paths/lib/guards/derive .mjs), which answers
  // "is this ending's first gate satisfiable" and produces no per-step scene
  // ids at all. The denominator comes from FROZEN ROUTES - packs 2 and 3 have
  // derived.json plus ending-<N>.json; pack 1 has neither. Assert that.
  const rop1Routes = path.join(ROOT, 'tests', 'fixtures', 'rop1-routes');
  const frozen = fs.existsSync(rop1Routes)
    ? fs.readdirSync(rop1Routes).filter((f) => f.endsWith('.json')).sort()
    : [];
  assert.deepEqual(frozen, ['ending-2.json', 'ending-3.json'], 'exactly two rop1 frozen routes (endings 2, 3); UNKNOWN stands for the other 16');
  // Two routes are not a denominator. Endings 2 and 3 now cold-replay through
  // their real gates in ~0.2s, but 16 lanes still have no step map, so which
  // scenes the 18 ending lanes visit is still UNKNOWN - stated, not guessed.
  // A move here means another ending was frozen and the denominator is closer;
  // a move back toward [] would mean frozen routes were lost.
  // What IS settled without a denominator:
  // - every served audio track is referenced by the corpus (op52 covers all
  //   11 SFX; cond-1 + headers cover all 9 BGM): 20/20 referenced, 0 dead.
  // - linked banks (t/_T_L load flow, t/_T_S credits) and catalog/RTGM text
  //   are reachable via menus (native callers pinned in
  //   scripts/extract_catalogs.mjs diagnostics + extract_linked_text.mjs).
  assert.equal(Object.keys(LINKED.banks).length, 2, 'linked-bank census (menu/shell text)');
  assert.equal(MAN.audio.length, 20, 'audio reference coverage is total (proven in test 5)');
});
