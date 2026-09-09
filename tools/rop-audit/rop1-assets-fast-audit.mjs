#!/usr/bin/env node
// Independent APK/VFS census before consulting the web manifest. No extraction
// or asset rewriting; verifies source preservation, not final rendering/audio.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { readPack1ApkMember } from './rop1-opening-resource-fast-audit.mjs';
import { VFS_SHA } from './rop1-slate-touch-fast-audit.mjs';
import { decodeSlatePacked, readSlateRenderContract } from './rop1-slate-render-fast-audit.mjs';
import { crc32, decodeVisibilityPng } from './rop1-room-visibility-fast-audit.mjs';
import { countPixelDifferences } from './rop1-raster-canvas.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export function nameHash(name) { let n = 5381; for (const c of Buffer.from(name)) n = (Math.imul(n, 33) + c) >>> 0; return n; }
export function readAssetVfs(vfs) {
  assert.equal(sha(vfs), VFS_SHA, 'Pinned original APK VFS');
  const records = [], seen = new Set(); let offset = 0;
  while (offset < vfs.length) {
    assert.ok(offset + 8 <= vfs.length); const hash = vfs.readUInt32LE(offset), size = vfs.readUInt32LE(offset + 4);
    assert.ok(size > 0 && offset + 8 + size <= vfs.length && !seen.has(hash)); seen.add(hash);
    const bytes = vfs.subarray(offset + 8, offset + 8 + size);
    records.push({ index: records.length, hash, headerOffset: offset, payloadOffset: offset + 8, size, sha256: sha(bytes), bytes }); offset += 8 + size;
  }
  assert.equal(records.length, 522); assert.equal(offset, vfs.length); return records;
}
export function readPngSpan(bytes, start = 0) {
  assert.ok(bytes.subarray(start, start + 8).equals(PNG)); let offset = start + 8, first = true, idat = false;
  while (offset < bytes.length) {
    assert.ok(offset + 12 <= bytes.length); const size = bytes.readUInt32BE(offset), end = offset + 8 + size;
    assert.ok(end + 4 <= bytes.length); const type = bytes.toString('ascii', offset + 4, offset + 8);
    assert.equal(crc32(bytes.subarray(offset + 4, end)), bytes.readUInt32BE(end), 'PNG CRC');
    if (first) { assert.equal(type, 'IHDR'); assert.equal(size, 13); first = false; }
    else assert.notEqual(type, 'IHDR', 'Duplicate PNG header');
    if (type === 'IDAT') idat = true;
    if (type === 'IEND') { assert.equal(size, 0); assert.ok(idat); return end + 4 - start; }
    offset = end + 4;
  }
  throw new Error('PNG missing IEND');
}
function groupChildren(bytes, countBytes) {
  if (bytes.length < countBytes) return null;
  const count = countBytes === 4 ? bytes.readUInt32LE() : bytes.readUInt16LE();
  if (count < 1 || count > (bytes.length - countBytes) / 4) return null;
  let offset = countBytes; const children = [];
  for (let i = 0; i < count; i++) {
    if (offset + 4 > bytes.length) return null; const size = bytes.readUInt32LE(offset); offset += 4;
    if (size < 1 || offset + size > bytes.length) return null; children.push({ offset, size }); offset += size;
  }
  return offset === bytes.length ? children : null;
}
export function discoverOriginalImages(bytes, { offset = 0, path = [], depth = 0 } = {}) {
  assert.ok(depth <= 8, 'Bounded group depth');
  if (bytes.length >= 6 && [4, 8, 20, 24].includes(bytes[0])) {
    const w = bytes.readUInt16LE(2), h = bytes.readUInt16LE(4), count = bytes[1], bits = bytes[0] & 15;
    if (w > 0 && h > 0 && count > 0 && count <= 2 ** bits && bytes.length === 6 + 2 * count + Math.ceil(w * bits / 8) * h) {
      const normalized = Buffer.from(bytes); normalized[0] &= 15;
      const im = decodeSlatePacked(normalized);
      return [{ offset, path, size: bytes.length, source_sha256: sha(bytes), format: 'rgb565-indexed', width: im.width, height: im.height,
        data: im.data, source_type: bytes[0], source_bytes: bytes }];
    }
  }
  const children = groupChildren(bytes, 4) ?? groupChildren(bytes, 2);
  if (children) return children.flatMap((c, i) => discoverOriginalImages(bytes.subarray(c.offset, c.offset + c.size),
    { offset: offset + c.offset, path: [...path, i], depth: depth + 1 }));
  const images = []; let cursor = 0;
  while (true) {
    const start = bytes.indexOf(PNG, cursor); if (start < 0) break; const size = readPngSpan(bytes, start);
    const source = bytes.subarray(start, start + size), decoded = decodeVisibilityPng(source, 'png');
    images.push({ offset: offset + start, path, size, source_sha256: sha(source), format: 'png', width: decoded.width, height: decoded.height,
      source_bytes: source }); cursor = start + size;
  }
  return images;
}

export function inspectOgg(bytes) {
  let offset = 0, pages = 0; const streams = new Map(); let identification;
  while (offset < bytes.length) {
    assert.ok(offset + 27 <= bytes.length && bytes.toString('ascii', offset, offset + 4) === 'OggS' && bytes[offset + 4] === 0, 'Ogg header');
    const count = bytes[offset + 26], headerEnd = offset + 27 + count; assert.ok(headerEnd <= bytes.length);
    const end = headerEnd + bytes.subarray(offset + 27, headerEnd).reduce((a, b) => a + b, 0); assert.ok(end <= bytes.length);
    let crc = 0;
    for (let i = offset; i < end; i++) {
      crc ^= (i >= offset + 22 && i < offset + 26 ? 0 : bytes[i]) << 24;
      for (let k = 0; k < 8; k++) crc = ((crc << 1) ^ ((crc >>> 31) ? 0x04c11db7 : 0)) >>> 0;
    }
    assert.equal(crc, bytes.readUInt32LE(offset + 22), 'Ogg CRC');
    const serial = bytes.readUInt32LE(offset + 14), sequence = bytes.readUInt32LE(offset + 18), granule = bytes.readBigUInt64LE(offset + 6);
    const prior = streams.get(serial); if (prior) assert.equal(sequence, (prior.sequence + 1) >>> 0, 'Ogg page sequence');
    const unknown = 0xffffffffffffffffn;
    if (prior && prior.granule !== unknown && granule !== unknown) assert.ok(granule >= prior.granule, 'Ogg sample position order');
    streams.set(serial, { sequence, granule });
    if (pages === 0) {
      assert.ok((bytes[offset + 5] & 2) !== 0, 'Ogg begins with BOS'); const body = bytes.subarray(headerEnd, end);
      assert.ok(body.length >= 30 && body[0] === 1 && body.toString('ascii', 1, 7) === 'vorbis');
      identification = { version: body.readUInt32LE(7), channels: body[11], sample_rate: body.readUInt32LE(12) };
      assert.equal(identification.version, 0); assert.ok(identification.channels > 0 && identification.sample_rate > 0);
    }
    pages++; offset = end;
  }
  assert.ok(pages > 0); assert.equal(streams.size, 1, 'Reviewed single Vorbis stream');
  const samples = [...streams.values()][0].granule;
  assert.ok(samples !== 0xffffffffffffffffn && samples <= BigInt(Number.MAX_SAFE_INTEGER));
  return { pages, ...identification, samples: Number(samples), duration_seconds: Number(samples) / identification.sample_rate };
}

export function auditManifestAssets(root, records, manifest) {
  assert.equal(manifest.records.length, records.length); assert.equal(manifest.source.vfsSha256, VFS_SHA);
  const images = new Map(manifest.images.map(im => [im.id, im])), checks = [], audio = [], raw = [], files = new Map(), seenImages = new Set();
  assert.equal(images.size, manifest.images.length, 'Unique manifest image ids');
  const staged = im => {
    assert.match(im.id, /^[0-9a-f]{64}$/); assert.equal(im.src, `/assets/images/${im.id}.png`);
    const path = resolve(root, 'public', im.src.slice(1)), bytes = readFileSync(path); assert.equal(sha(bytes), im.id); files.set(path, sha(bytes));
    return bytes;
  };
  for (const record of records) {
    const m = manifest.records[record.index]; assert.equal(m.index, record.index); assert.equal(m.hash, record.hash.toString(16).padStart(8, '0'));
    for (const k of ['headerOffset', 'payloadOffset', 'size', 'sha256']) assert.equal(m[k], record[k], `Record ${record.index} ${k}`);
    if (m.name !== null) assert.equal(nameHash(m.name), record.hash, `Name hash ${m.name}`);
    if (record.bytes.toString('ascii', 0, 4) === 'OggS') {
      assert.equal(m.kind, 'ogg'); const candidates = manifest.audio.filter(x => x.recordIndex === record.index); assert.equal(candidates.length, 1);
      const a = candidates[0], ogg = inspectOgg(record.bytes); assert.equal(a.sha256, record.sha256); assert.equal(a.size, record.size); assert.equal(a.pages, ogg.pages);
      assert.equal(a.src, `/assets/audio/${m.hash}.ogg`); const path = resolve(root, 'public', a.src.slice(1)), bytes = readFileSync(path);
      assert.deepEqual(bytes, record.bytes, `Original audio bytes ${m.name}`); files.set(path, sha(bytes));
      audio.push({ record: record.index, name: m.name, sha256: record.sha256, bytes_equal: true, ...ogg }); continue;
    }
    const original = discoverOriginalImages(record.bytes); assert.equal(m.kind, original.length ? 'images' : 'data');
    assert.equal(m.imageIds.length, original.length, `Original image count ${m.name}`);
    for (let i = 0; i < original.length; i++) {
      const o = original[i], image = images.get(m.imageIds[i]); assert.ok(image); seenImages.add(image.id);
      assert.equal(image.format, o.format); assert.deepEqual([image.width, image.height], [o.width, o.height]);
      const occurrences = image.occurrences.filter(x => x.recordIndex === record.index && x.offset === o.offset && JSON.stringify(x.groupPath) === JSON.stringify(o.path));
      assert.equal(occurrences.length, 1, 'Unique original image occurrence'); const occ = occurrences[0];
      assert.equal(occ.sourceSha256, o.source_sha256); assert.equal(occ.size, o.size); assert.equal(occ.vfsOffset, record.payloadOffset + o.offset);
      const bytes = staged(image); let comparison;
      if (o.format === 'png') {
        assert.deepEqual(bytes, o.source_bytes, `Original plain PNG bytes ${m.name}/${i}`); comparison = { byte_identical: true, differences: 0 };
      } else {
        const decoded = decodeVisibilityPng(bytes, 'rgb565-indexed'); comparison = countPixelDifferences(o.data, decoded.rgba);
      }
      checks.push({ record: record.index, name: m.name, child: i, path: o.path, offset: o.offset, size: o.size, format: o.format,
        width: o.width, height: o.height, original_sha256: o.source_sha256, served_sha256: image.id, ...comparison });
    }
    if (!original.length) raw.push({ record: record.index, name: m.name, size: record.size, sha256: record.sha256,
      scope: 'VFS/manifest provenance only; semantic conversion of this non-image record is not certified here' });
  }
  assert.equal(seenImages.size, images.size, 'No unreferenced extra manifest image');
  assert.equal(manifest.images.reduce((s, im) => s + im.occurrences.length, 0), checks.length, 'No unmatched occurrences');
  assert.equal(manifest.audio.length, audio.length, 'No extra audio entries');
  return { checks, audio, raw, files };
}
function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
export async function runAssetsAudit(root, { measureSource = true } = {}) {
  root = resolve(root); const start = performance.now();
  const names = ['rop1-assets-fast-audit.mjs', 'rop1-slate-render-fast-audit.mjs', 'rop1-raster-canvas.mjs', 'rop1-slate-touch-fast-audit.mjs',
    'rop1-opening-resource-fast-audit.mjs', 'rop1-minigame-fast-audit.mjs', 'rop1-room-visibility-fast-audit.mjs', 'source-fingerprint.mjs'];
  const hashes = names.map(n => sha(readFileSync(resolve(HERE, n)))), before = measureSource ? fingerprint(root) : null;
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3');
  const proof = readSlateRenderContract(readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32'));
  const records = readAssetVfs(vfs), manifestFile = resolve(root, 'public/assets/manifest.json'), manifestBytes = readFileSync(manifestFile);
  const manifest = JSON.parse(manifestBytes), observed = auditManifestAssets(root, records, manifest);
  const after = measureSource ? fingerprint(root) : null;
  const toolsUnchanged = names.every((n, i) => sha(readFileSync(resolve(HERE, n))) === hashes[i]);
  const inputsUnchanged = sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))) === sha(apk) && sha(readFileSync(manifestFile)) === sha(manifestBytes)
    && [...observed.files].every(([path, hash]) => sha(readFileSync(path)) === hash);
  const packed = observed.checks.filter(x => x.format === 'rgb565-indexed'), differences = packed.reduce((s, c) => s + c.differences, 0);
  const summary = { records: records.length, named_records: manifest.records.filter(r => r.name !== null).length, image_records: manifest.records.filter(r => r.kind === 'images').length,
    image_occurrences: observed.checks.length, unique_images: observed.files.size - observed.audio.length, packed_occurrences: packed.length,
    packed_pixels: packed.reduce((s, c) => s + c.width * c.height, 0), packed_differing_pixels: differences,
    plain_png_byte_identical_occurrences: observed.checks.filter(x => x.format === 'png' && x.byte_identical).length,
    audio_streams: observed.audio.length, audio_pages: observed.audio.reduce((s, a) => s + a.pages, 0),
    nonimage_nonaudio_records: observed.raw.length };
  const sealed = before && after && before.fingerprint === after.fingerprint && toolsUnchanged && inputsUnchanged;
  return { schema_version: 1, pack: 1, audit_kind: 'whole-vfs-image-and-audio-source-preservation',
    status: !sealed ? 'INCOMPLETE' : differences ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_pack_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: toolsUnchanged, inputs_unchanged: inputsUnchanged,
    tool_sha256: Object.fromEntries(names.map((n, i) => [n, hashes[i]])), apk_sha256: sha(apk), vfs_sha256: sha(vfs), manifest_sha256: sha(manifestBytes),
    native_pixel_contract: proof, summary, images: observed.checks, audio: observed.audio, data_records: observed.raw,
    not_checked: ['Byte/pixel preservation is not final rendering, selected asset correctness, fonts/text layout or visible/audible parity',
      'Vorbis container CRC, sequence and granule positions are checked; no native/media decoder execution or listening is performed',
      'Non-image/audio records are checked for VFS/manifest identity only; converted maps, fonts, scripts and sprite semantics need separate audits',
      'No original CPU/Android/browser execution or whole new-game story routes; overall audit remains NOT_PROVEN'], duration_ms: Math.round(performance.now() - start) };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const key = args[i]; if (!['--root', '--output'].includes(key) || seen.has(key) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output NEW.json');
    seen.add(key); const value = args[++i]; if (key === '--root') root = value; else output = value;
  }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite existing evidence'); const r = await runAssetsAudit(root);
  if (output) writeFileSync(output, JSON.stringify(r, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(output ? { output, status: r.status, summary: r.summary, duration_ms: r.duration_ms } : r, null, 2));
  process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : r.status === 'DIFFERENCES_FOUND' ? 1 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
