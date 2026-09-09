import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { crc32 } from '../tools/rop-audit/rop1-room-visibility-fast-audit.mjs';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { nameHash, readAssetVfs, readPngSpan, discoverOriginalImages, inspectOgg, auditManifestAssets, runAssetsAudit } from '../tools/rop-audit/rop1-assets-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..'); let records, manifest, result;
before(async () => {
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3');
  records = readAssetVfs(vfs); manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8'));
  result = await runAssetsAudit(root, { measureSource: false });
});
const copy = () => structuredClone(manifest);
test('all522 records have original header/size/digest coverage before manifest use', () => {
  assert.equal(records.length, 522); assert.equal(records[0].headerOffset, 0);
  assert.equal(records.at(-1).payloadOffset + records.at(-1).size, 3871981);
  assert.equal(nameHash('i/_IMG_M_3'), 0x997ce7b7); assert.equal(nameHash('mt/_IMG_M_22'), 0xc8ed6760);
});
test('rejects modified VFS even if a web manifest could be made to agree', () => {
  const bytes = Buffer.alloc(3871981); assert.throws(() => readAssetVfs(bytes), /Pinned/);
});
test('whole image/audio census is exact and does not imply full parity', () => {
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.deepEqual(result.summary, { records: 522, named_records: 521, image_records: 267, image_occurrences: 707, unique_images: 692,
    packed_occurrences: 142, packed_pixels: 191297, packed_differing_pixels: 0, plain_png_byte_identical_occurrences: 565,
    audio_streams: 20, audio_pages: 20518, nonimage_nonaudio_records: 235 });
});
test('discovers all four packed type variants including24 from original bytes', () => {
  const images = records.flatMap(r => discoverOriginalImages(r.bytes));
  assert.deepEqual([...new Set(images.filter(i => i.format === 'rgb565-indexed').map(i => i.source_type))].sort((a, b) => a - b), [4, 8, 20, 24]);
  assert.equal(images.length, 707);
});
test('discovers u32 and u16 nested image groups at exact offsets', () => {
  const im = discoverOriginalImages(records[27].bytes)[0], b = im.source_bytes;
  const group = n => { const header = Buffer.alloc(n + 4); if (n === 4) header.writeUInt32LE(1); else header.writeUInt16LE(1); header.writeUInt32LE(b.length, n); return Buffer.concat([header, b]); };
  for (const n of [2, 4]) { const found = discoverOriginalImages(group(n)); assert.equal(found.length, 1); assert.equal(found[0].offset, n + 4); assert.deepEqual(found[0].path, [0]); }
});
test('scans embedded PNG with prefix/trailer and keeps exact span', () => {
  const b = records[124].bytes, combined = Buffer.concat([Buffer.from('prefix'), b, Buffer.from('trailer')]);
  assert.equal(readPngSpan(combined, 6), b.length); const found = discoverOriginalImages(combined);
  assert.equal(found.length, 1); assert.equal(found[0].offset, 6); assert.equal(found[0].size, b.length);
});
test('PNG CRC and missing tail are not silently accepted', () => {
  const b = Buffer.from(records[124].bytes); b[40] ^= 1; assert.throws(() => readPngSpan(b), /CRC/);
  assert.throws(() => readPngSpan(records[124].bytes.subarray(0, -1)));
});
test('duplicate PNG IHDR is rejected even with a valid CRC', () => {
  const b = records[124].bytes, header = b.subarray(8, 33), doubled = Buffer.concat([b.subarray(0, 33), header, b.subarray(33)]);
  assert.throws(() => readPngSpan(doubled), /Duplicate/); assert.equal(crc32(header.subarray(4, -4)), header.readUInt32BE(header.length - 4));
});
test('original Ogg pages have sound identification, real sample positions and exact bytes', () => {
  assert.equal(result.audio.length, 20); assert.ok(result.audio.every(x => x.bytes_equal && x.duration_seconds > 0 && x.samples > 0 && x.channels > 0));
});
test('Ogg corruption and truncation fail CRC/bounds checks', () => {
  const b = Buffer.from(records.find(r => r.bytes.toString('ascii', 0, 4) === 'OggS').bytes);
  assert.throws(() => inspectOgg(b.subarray(0, -1))); b[40] ^= 1; assert.throws(() => inspectOgg(b), /CRC/);
});
test('manifest source/record metadata cannot substitute for original values', () => {
  const m = copy(); m.source.vfsSha256 = '0'.repeat(64); assert.throws(() => auditManifestAssets(root, records, m));
  const n = copy(); n.records[0].size++; assert.throws(() => auditManifestAssets(root, records, n));
});
test('wrong record name and falsely classified data are rejected', () => {
  const m = copy(); m.records[0].name = 'invented'; assert.throws(() => auditManifestAssets(root, records, m), /Name hash/);
  const n = copy(); n.records[0].kind = 'data'; assert.throws(() => auditManifestAssets(root, records, n));
});
test('missing child cannot make the image count look complete', () => {
  const m = copy(); m.records[0].imageIds.pop(); assert.throws(() => auditManifestAssets(root, records, m), /Original image count/);
});
test('original occurrence offsets and hashes are checked', () => {
  const m = copy(); const im = m.images.find(x => x.id === m.records[0].imageIds[0]); im.occurrences[0].offset++;
  assert.throws(() => auditManifestAssets(root, records, m), /occurrence/);
});
test('unreferenced extra images and duplicate occurrence records are rejected', () => {
  const m = copy(); m.images.push(structuredClone(m.images[0])); assert.throws(() => auditManifestAssets(root, records, m), /Unique manifest/);
  const n = copy(); const im = n.images.find(x => x.id === n.records[0].imageIds[0]); im.occurrences.push(structuredClone(im.occurrences[0]));
  assert.throws(() => auditManifestAssets(root, records, n), /occurrence/);
});
test('asset path must be content-addressed under the local image directory', () => {
  const m = copy(); m.images.find(x => x.id === m.records[0].imageIds[0]).src = '/elsewhere.png';
  assert.throws(() => auditManifestAssets(root, records, m));
});
test('nonimage records and media decoding keep explicit semantic limitations', () => {
  assert.equal(result.data_records.length, 235);
  assert.ok(result.data_records.every(r => r.scope.includes('not certified')));
  assert.ok(result.not_checked.some(s => s.includes('no native/media decoder')));
});
test('CLI refuses overwriting and duplicate/unknown options before an audit', () => {
  const script = resolve(root, 'tools/rop-audit/rop1-assets-fast-audit.mjs');
  for (const args of [['--output', 'package.json'], ['--root', '.', '--root', '.'], ['--unknown', 'x']])
    assert.throws(() => execFileSync(process.execPath, [script, ...args], { cwd: root, stdio: 'pipe', windowsHide: true }));
});
