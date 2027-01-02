#!/usr/bin/env node
// Original font records + personally reviewed ARM composition/bit order versus
// shipped font data and the real glyph painter. Not a full text-layout audit.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { readPack1ApkMember } from './rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { readAssetVfs, nameHash } from './rop1-assets-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = x => createHash('sha256').update(x).digest('hex');
export function readFontContract(bytes) {
  const n = readReviewedNative(bytes), w = a => n.read(a, 4).readUInt32LE();
  for (const [a, value] of [[0x47594, 0xe3a02d37], [0x475a8, 0xe3a02e79], [0x475bc, 0xe3a02e9a],
    [0x48088, 0xe3a0305e], [0x480b0, 0xe3a05016], [0x480cc, 0xe1801401],
    [0x48118, 0xe3a0cf6e], [0x481b4, 0xe3a03f79], [0x48204, 0xe3a02f9a],
    [0x48268, 0xe3130080], [0x482bc, 0xe3130080], [0x48308, 0xe286600b],
    [0x47e60, 0xe2807002], [0x47e80, 0xe3130080], [0x47ec8, 0xe2866007]])
    assert.equal(w(a), value, `Reviewed ARM ${a.toString(16)}`);
  const spans = [[0x47520, 456], [0x47e30, 0xa4], [0x48080, 0x298], [0x47a58, 196]];
  return { native_sha256: n.sha256, reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(n.read(address, size)) })),
    scope: 'Source glyph masks, composition, advances and ASCII baseline; H3 icon/color parsing and whole-screen RGB565 output are separate' };
}

export function readFontRecords(vfs) {
  const all = readAssetVfs(vfs), specs = [['C', 't/RFTC', 199], ['E', 't/RFTE', 1045], ['K', 't/RFTK', 7920], ['T', 't/RFTT', 4700]];
  const data = {}, pins = [];
  for (const [key, name, size] of specs) {
    const r = all.find(x => x.hash === nameHash(name)); assert.ok(r); assert.equal(r.size, size);
    data[key] = r.bytes; pins.push({ name, index: r.index, payload_offset: r.payloadOffset, size, sha256: r.sha256 });
  }
  return { ...data, pins };
}

export function nativeKoreanGlyph({ C, K, T }, index) {
  assert.ok(Number.isInteger(index) && index >= 0 && index < 2350);
  assert.deepEqual([C.length, K.length, T.length], [199, 7920, 4700]);
  const j = T.readUInt16BE(index * 2), initial = C[(j & 0x7c00) >>> 10], vowel = C[31 + ((j & 0x3e0) >>> 5)], final = C[62 + (j & 31)];
  const slices = [22 * initial + 440 * C[93 + (final ? 22 : 0) + vowel]];
  if (vowel) slices.push(3520 + 22 * vowel + 484 * C[137 + (final ? 20 : 0) + initial]);
  if (final) slices.push(5456 + 22 * final + 616 * C[177 + vowel]);
  const out = Buffer.alloc(22);
  for (const offset of slices) {
    assert.ok(Number.isInteger(offset) && offset >= 0 && offset + 22 <= K.length);
    for (let b = 0; b < 22; b++) out[b] |= K[offset + b];
  }
  return out;
}

// A mask raster deliberately excludes native color packing, alpha and DPR.
export function glyphMask(bytes, korean, x = 3, y = 2) {
  const data = new Uint8Array(24 * 18), columns = korean ? 16 : 8;
  assert.equal(bytes.length, korean ? 22 : 11);
  for (let row = 0; row < 11; row++) for (let col = 0; col < columns; col++) {
    const bit = bytes[row * (korean ? 2 : 1) + (col >>> 3)] & (128 >>> (col & 7));
    if (bit) data[(y + row + (korean ? 0 : 2)) * 24 + x + col] = 1;
  }
  return data;
}

export function compareFont(records, json, fontModule) {
  const font = fontModule.createBitmapFont(json), decoder = new TextDecoder('euc-kr', { fatal: true });
  const rows = [], digest = createHash('sha256'); let pixels = 0;
  for (let i = 0; i < 2445; i++) {
    const korean = i < 2350, index = korean ? i : i - 2350;
    const key = korean ? decoder.decode(Uint8Array.of(0xb0 + Math.floor(index / 94), 0xa1 + index % 94)) : String.fromCharCode(32 + index);
    const bytes = korean ? nativeKoreanGlyph(records, index) : records.E.subarray(11 * index, 11 * (index + 1));
    const served = Buffer.from(korean ? json.koreanBytes.slice(index * 22, index * 22 + 22) : json.asciiBytes.slice(index * 11, index * 11 + 11));
    const actual = new Uint8Array(24 * 18), expected = glyphMask(bytes, korean); let fills = 0;
    const ctx = { fillStyle: '#fff', fillRect(x, y, w, h) {
      assert.ok([x, y, w, h].every(Number.isInteger));
      assert.ok(w >= 1 && h >= 1 && x >= 0 && y >= 0 && x + w <= 24 && y + h <= 18);
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
        actual[(y + dy) * 24 + x + dx] = 1; fills++;
      }
    } };
    const advance = font.drawGlyph(ctx, key, 3, 2, '#fff');
    const dataDifference = !bytes.equals(served) || (korean && json.unicodeKeys[index] !== key);
    const differingPixels = expected.reduce((n, v, p) => n + Number(v !== actual[p]), 0);
    const row = { kind: korean ? 'korean' : 'ascii', index, key, data_difference: dataDifference,
      pixel_differences: differingPixels, advance_difference: advance !== (korean ? 11 : 7), fills };
    rows.push(row); digest.update(bytes); digest.update(actual); pixels += expected.length;
  }
  return { summary: { korean_glyphs: 2350, ascii_glyphs: 95, mask_pixels_compared: pixels,
    data_differences: rows.filter(r => r.data_difference).length, glyphs_with_pixel_differences: rows.filter(r => r.pixel_differences).length,
    pixel_differences: rows.reduce((s, r) => s + r.pixel_differences, 0), advance_differences: rows.filter(r => r.advance_difference).length },
  trace_sha256: digest.digest('hex'), differences: rows.filter(r => r.data_difference || r.pixel_differences || r.advance_difference) };
}

function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runFontAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), names = ['rop1-font-fast-audit.mjs', 'rop1-assets-fast-audit.mjs', 'rop1-opening-resource-fast-audit.mjs',
    'rop1-minigame-fast-audit.mjs', 'source-fingerprint.mjs'];
  const hashes = names.map(n => sha(readFileSync(resolve(HERE, n)))), before = measureSource ? fingerprint(root) : null;
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), guest = readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32');
  const native = readFontContract(guest), records = readFontRecords(readPack1ApkMember(apk, 'assets/data.vfs.mp3'));
  const jsonBytes = readFileSync(resolve(root, 'public/assets/font.json')), json = JSON.parse(jsonBytes);
  for (const pin of records.pins) {
    const actual = json.source[pin.name.slice(2).toLowerCase()]; assert.ok(actual);
    assert.equal(actual.sha256, pin.sha256); assert.equal(actual.size, pin.size); assert.equal(actual.recordIndex, pin.index);
  }
  const fontModule = await import(pathToFileURL(resolve(root, 'src/platform/classic/font.js')).href), compared = compareFont(records, json, fontModule);
  const after = measureSource ? fingerprint(root) : null;
  const unchanged = names.every((n, i) => sha(readFileSync(resolve(HERE, n))) === hashes[i])
    && sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))) === sha(apk)
    && sha(readFileSync(resolve(root, 'public/assets/font.json'))) === sha(jsonBytes);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 1, audit_kind: 'original-font-composition-and-all-glyph-mask-readback',
    status: sealed ? (compared.differences.length ? 'REVIEW_REQUIRED' : 'CHECKED_DOMAINS_MATCH') : 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: unchanged, tool_sha256: Object.fromEntries(names.map((n, i) => [n, hashes[i]])),
    apk_sha256: sha(apk), native, records: records.pins, served_font_sha256: sha(jsonBytes), ...compared,
    not_checked: ['All2350 Korean and95 ASCII source masks/advances/baselines only; glyph masks are compared on a supplied24x18 canvas',
      'No native CPU/Android/browser/GPU execution; native RGB565 font colors, clipping, scaling, raster alpha and final screens are NOT proven',
      'Unicode transport uses TextDecoder euc-kr for the original KS pairs; no arbitrary unsupported character/fallback parity claim',
      'No complete dialogue/title/help/credits layout, icons, control-byte/page lifecycle, whole normal story or device-input claim',
      'No game source fixes; font glyph readback does not close other remaining Pack1 surfaces'], duration_ms: Math.round(performance.now() - started) };
}

async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const k = args[i]; if (!['--root', '--output'].includes(k) || seen.has(k) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output NEW.json');
    seen.add(k); if (k === '--root') root = args[++i]; else output = args[++i];
  }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite existing evidence');
  const r = await runFontAudit(root); if (output) writeFileSync(output, JSON.stringify(r, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(output ? { output, status: r.status, summary: r.summary, duration_ms: r.duration_ms } : r, null, 2));
  process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
