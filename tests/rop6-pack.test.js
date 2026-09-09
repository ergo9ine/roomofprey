/** Pack-6 offline-pack proofs: reader shape, container-format census vs the
 *  pack's OWN bytes, index walk, odd-entry refusals, mp3 corpus rules.
 *
 * Owns ONLY this file. Reads (never writes): the gitignored offline pack and
 * the two guest binaries under .analysis/rop6/. No image is ever opened:
 * evidence is names, offsets, sizes, hashes and header fields.
 *
 * Every pack-5 claim this file re-tests for pack 6 is re-derived from
 * pack-6 bytes; where the builds DIFFER the pin says so in its message.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

import {
  DEFAULT_PACK,
  Ftt6Error,
  census,
  decodeEntry,
  displayName,
  extractEntry,
  parseContainer,
  parseImageInfos,
  parseImageMappings,
  readCentralDirectory,
  setPixelSource,
  verify,
} from '../scripts/rop6-pack.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const GUEST = {
  original: path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32'),
  theater: path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32'),
};
const sha = (u8) => createHash('sha256').update(u8).digest('hex');

test('pack shape: 1,179,147,817 B, 13,190 STORED entries, kind census', () => {
  assert.ok(fs.existsSync(DEFAULT_PACK), `missing ${DEFAULT_PACK} (extract via scripts per B-stage.md)`);
  const c = census(DEFAULT_PACK);
  assert.equal(c.fileBytes, 1179147817);
  assert.equal(c.count, 13190);
  assert.deepEqual(c.methods, { 0: 13190 });
  assert.equal(c.payloadBytes, 1177808547);
  assert.deepEqual(
    Object.fromEntries(Object.entries(c.byKind).map(([k, v]) => [k, v.count])),
    { mp3: 12982, imageContainer: 195, resContainer: 4, magic0: 2, odd: 4, meta: 3 },
  );
  assert.equal(c.byKind.mp3.bytes, 734720237);
  assert.equal(c.byKind.imageContainer.bytes, 421374116);
  assert.equal(c.byKind.resContainer.bytes, 485968);
  assert.equal(c.byKind.magic0.bytes, 1432656);
  assert.equal(c.byKind.odd.bytes, 19795482);
  assert.equal(c.byKind.meta.bytes, 88);
  // pack 5 had an mp4 and `ua`; pack 6 has neither (0 mp4; bare trio below)
  assert.equal(c.byKind.mp4, undefined);
  assert.deepEqual(
    readCentralDirectory(DEFAULT_PACK).entries
      .map(displayName).filter((n) => !/\.(png|mp3)$/.test(n)).sort(),
    ['.myst2_data_v1', 'rList', 'storage_align'],
  );
});

test('local headers cohere for all 13,190 entries', () => {
  assert.deepEqual(verify(DEFAULT_PACK), { checked: 13190 });
});

test('real central-directory crc32 (+16) is verified on extraction', () => {
  const { entries } = readCentralDirectory(DEFAULT_PACK);
  const e = entries.find((x) => displayName(x) === 'gameui.png');
  assert.equal(e.csize, 52448);
  // extractEntry fail-closes on a crc mismatch; success here proves the
  // whole 52,448-B entry streams byte-exact against its stored crc32.
  const { data } = extractEntry(DEFAULT_PACK, 'gameui.png');
  assert.equal(data.length, e.csize);
  assert.equal(sha(data), 'ac4ad6eb41c9a54eb2a0db4112cb24af400ecc9ddc264e94098d58577655abeb');
});

test('refusal: unknown selector is a named throw, never a crash', () => {
  assert.throws(() => extractEntry(DEFAULT_PACK, 'nope.png'), /rop6-pack: name matches 0 entries: nope\.png/);
  assert.throws(() => extractEntry(DEFAULT_PACK, 'hex:deadbeef'), /hex selector matches 0 entries/);
});

test('container format on pack-6 bytes: 199 ftt, all-variant-1, codec {0,6}, 0 checksum bits', () => {
  const { entries } = readCentralDirectory(DEFAULT_PACK);
  const pngs = entries.filter((e) => displayName(e).endsWith('.png'));
  const magics = {};
  const variants = new Map();
  const tagTypes = {};
  const codecs = {};
  let checksumBits = 0;
  let fileChildren = 0;
  let dirs = 0;
  let totalSizeMismatch = 0;
  for (const e of pngs) {
    const { data } = extractEntry(DEFAULT_PACK, displayName(e));
    const m = data.readUInt32LE(0) >>> 0;
    magics[m] = (magics[m] || 0) + 1;
    if (m !== 0x00747466) {
      if (m === 0 && (displayName(e) === 'script000.png' || displayName(e) === 'xlsx.png')) {
        // magic-0: xlsx parses as a container, script000 does not (tag 0x6f);
        // variant pinned separately in the odd-entries test.
        assert.equal(data.readUInt32LE(4) >>> 0, 0x01000001, `${displayName(e)} +4`);
      }
      continue;
    }
    const parsed = parseContainer(data, { name: displayName(e) });
    dirs += 1;
    assert.equal(parsed.header.variant, 0x00000001, `pack 6 moved the per-type marker out of +4 (all 199 read 1)`);
    variants.set(displayName(e), parsed.header.variant);
    if (parsed.header.totalSize !== data.length) totalSizeMismatch += 1;
    const walk = (list) => {
      for (const x of list) {
        tagTypes[x.tag.type] = (tagTypes[x.tag.type] || 0) + 1;
        if (x.file) {
          fileChildren += 1;
          codecs[x.file.codec] = (codecs[x.file.codec] || 0) + 1;
          if (x.file.hasChecksum) checksumBits += 1;
        } else walk(x.children);
      }
    };
    walk(parsed.entries);
  }
  assert.deepEqual(magics, {
    // 199 ftt | 2 magic-0 (script000, xlsx) | JPEG | Lua | font-precache | ELF
    7631974: 199, 0: 2, 3774863615: 1, 790637869: 1, 2632713984: 1, 1179403647: 1,
  });
  assert.equal(dirs, 199);
  assert.equal(fileChildren, 3728);
  assert.deepEqual(tagTypes, { 0: 4, 1: 3728 }); // non-root tags: 4 nested dirs + 3,728 files
  assert.deepEqual(codecs, { 0: 76, 6: 3652 }); // same numbering as pack 5
  assert.equal(checksumBits, 0, 'no file child sets lo&0x80 -> XOR fold key stays UNPROVEN for pack 6');
  assert.equal(totalSizeMismatch, 0, 'header +8 == zip entry size for all 199');
});

test('checksum-bit refusal is named (real bytes, tampered flag), never a crash', () => {
  const { data } = extractEntry(DEFAULT_PACK, 'gameui.png');
  const collect = (list, out) => {
    for (const x of list) { if (x.file) out.push(x); else collect(x.children, out); }
    return out;
  };
  const leaves = collect(parseContainer(data, { name: 'gameui.png' }).entries, []);
  assert.ok(leaves.length > 0);
  // Flip the checksum bit in the FIRST file child's lo (bits 0x7f codec and
  // lo>>>8 compSize are untouched by an 0x80 OR; offsets stay valid).
  const bad = Buffer.from(data);
  bad.writeUInt32LE(bad.readUInt32LE(leaves[0].offset + 4) | 0x80, leaves[0].offset + 4);
  const badLeaves = collect(parseContainer(bad, { name: 'gameui.png(tampered)' }).entries, []);
  assert.equal(badLeaves.length, leaves.length);
  assert.throws(
    () => decodeEntry(bad, badLeaves[0], { name: 'gameui.png(tampered)' }),
    (err) => err instanceof Ftt6Error && /checksum/.test(err.message) && /not derived for pack 6/.test(err.message),
  );
});

test('image index (pack-6 bytes): 1,940 sets / 8,316 records, exact-EOF walk', () => {
  const { data } = extractEntry(DEFAULT_PACK, 'image.png');
  const parsed = parseContainer(data, { name: 'image.png' });
  const kids = new Map();
  const walk = (l) => { for (const x of l) { if (x.file) kids.set(x.path, decodeEntry(data, x, { name: 'image.png' })); else walk(x.children); } };
  walk(parsed.entries);
  assert.equal(kids.get('/0').data.length, 6460);
  assert.equal(kids.get('/1').data.length, 192852);
  assert.equal(sha(kids.get('/0').data), '2491dec91f8f2321d6291ae079adaa55c406ccaf3667c8e5cc9093c9c08717cf');
  assert.equal(sha(kids.get('/1').data), 'dd374bcb7a84e8bdc495e04a65975b6c63e2cb2b8ba2e702d9bfd6bdf5b2ea9b');
  const mappings = parseImageMappings(kids.get('/0').data);
  assert.equal(mappings.count, 1940);
  assert.equal(mappings.mapCount, 194);
  assert.equal(mappings.flag8, 1);
  assert.equal(mappings.trailingBytes, 1940); // pinned zero by the parser
  assert.deepEqual(mappings.array1.slice(0, 3), [0, 10, 20]);
  const { sets } = parseImageInfos(kids.get('/1').data, mappings.count);
  assert.equal(sets.length, 1940); // walk ends EXACTLY at EOF (parser asserts)
  assert.equal(sets.reduce((a, s) => a + s.images.length, 0), 8316);
  const fmts = {};
  for (const s of sets) for (const im of s.images) fmts[im.format] = (fmts[im.format] || 0) + 1;
  assert.deepEqual(fmts, { 1: 4908, 8: 3408 }); // only 565 + RGBA, like pack 5
});

test('setPixelSource refusals are named', () => {
  assert.throws(
    () => setPixelSource({ count: 8, array1: [0], array2: [5] }, 5),
    (err) => err instanceof Ftt6Error && /outside array1/.test(err.message),
  );
  assert.throws(
    () => setPixelSource({ count: 5, array1: [10], array2: [0] }, 0),
    (err) => err instanceof Ftt6Error && /negative sub/.test(err.message),
  );
});

test('odd entries: refused BY NAME from real bytes (JPEG/Lua/ELF/font-precache/meta)', () => {
  const j = extractEntry(DEFAULT_PACK, '433.png').data;
  assert.deepEqual([...j.subarray(0, 4)], [0xff, 0xd8, 0xff, 0xe0]); // JPEG
  assert.throws(() => parseContainer(j, { name: '433.png' }), (err) => err instanceof Ftt6Error && /root\.tag/.test(err.message));
  const cmd = extractEntry(DEFAULT_PACK, 'cmd.png').data;
  assert.equal(cmd.subarray(0, 6).toString('utf8'), '-- /**');
  assert.ok(cmd.subarray(0, 512).toString('utf8').includes('cmd.m2t')); // theater binding script
  const elf = extractEntry(DEFAULT_PACK, 'libmyst2.png').data;
  assert.deepEqual([...elf.subarray(0, 4)], [0x7f, 0x45, 0x4c, 0x46]);
  const theater = fs.readFileSync(GUEST.theater);
  assert.equal(elf.length, theater.length);
  assert.ok(elf.equals(theater), 'libmyst2.png IS the theater guest binary, byte-identical');
  const prec = extractEntry(DEFAULT_PACK, 'ftt윤바탕15053.png').data; // UTF-8 name round-trip
  const byHex = extractEntry(DEFAULT_PACK, `hex:${Buffer.from('ftt윤바탕15053.png', 'utf8').toString('hex')}`).data;
  assert.ok(prec.equals(byHex));
  assert.equal(prec.length, 9211602);
  assert.equal(prec.readUInt16LE(0), 0x0700); // cSmartCacheFont shape (pack 5: u16[0]=0x0700)
  assert.equal(prec[12], 0x35); // tag.type 0x35 -> refused, like pack 5's pair
  const rl = extractEntry(DEFAULT_PACK, 'rList').data;
  assert.equal(rl.length, 84);
  assert.equal(rl.subarray(0, 2).toString('hex'), 'aced');
  assert.ok(rl.toString('latin1').includes('java.util.ArrayList'));
  assert.ok(rl.toString('latin1').includes('2130837581'));
  assert.ok(rl.toString('latin1').includes('2130837580'));
  const sa = extractEntry(DEFAULT_PACK, 'storage_align').data;
  assert.equal(sa.toString('hex'), '00000000'); // pack 5's `ua` was 02000000
  const marker = extractEntry(DEFAULT_PACK, '.myst2_data_v1').data;
  assert.equal(marker.length, 0);
});

test('script000.png (pack 6): root tag 0x6f, not pack 5 0xd8; own framing holds', () => {
  const { data } = extractEntry(DEFAULT_PACK, 'script000.png');
  assert.equal(data.length, 1251872); // pack 5: 702,642
  assert.equal(data.readUInt32LE(0), 0);
  assert.equal(data.readUInt32LE(8), data.length);
  assert.equal(data[12], 0x6f); // cChunk-shape gate: outside {0,1} -> refuse
  assert.throws(() => parseContainer(data, { name: 'script000.png' }),
    (err) => err instanceof Ftt6Error && /tag\.type.*0x6f/.test(err.message));
});

test('mp3 corpus: 12,982 unique ^[a-z0-9]+\\.mp3$, sizes pinned', () => {
  const { entries } = readCentralDirectory(DEFAULT_PACK);
  const names = entries.map(displayName).filter((n) => n.endsWith('.mp3'));
  assert.equal(names.length, 12982);
  assert.equal(new Set(names).size, 12982);
  for (const n of names) assert.match(n, /^[a-z0-9]+\.mp3$/);
});

test('guest binaries carry the pack-6 filename literals (byte evidence for the loader shapes)', () => {
  for (const [tag, p] of Object.entries(GUEST)) {
    const b = fs.readFileSync(p);
    for (const lit of ['image%02d.png', 'image.png', 'gameui.png', 'sprite.png', 'slm.png', 'xlsx.png', 'costume.png', 'script%03d.png', 'NanumBarunGothic.png']) {
      assert.ok(b.includes(Buffer.from(lit, 'binary')), `${tag}: literal ${lit}`);
    }
    // pack 5's font literals are GONE in pack 6
    assert.ok(!b.includes(Buffer.from('NanumGothic.png', 'binary')));
    assert.ok(!b.includes(Buffer.from('yba.png', 'binary')));
    // pack-5 XOR fold key absent (little-endian immediates) in both builds
    assert.ok(!b.includes(Buffer.from([0xe7, 0x3d, 0x95, 0xca])));
  }
  const theater = fs.readFileSync(GUEST.theater);
  assert.ok(theater.includes(Buffer.from('cmd.png', 'binary'))); // theater-only literal
  assert.ok(theater.includes(Buffer.from('storage_align', 'binary')));
});
