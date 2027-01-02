#!/usr/bin/env node

// Original packed art + reviewed opaque565 leaf vs actual selected web painter.
// Software raster on controlled backdrops, NOT original CPU/browser execution.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { decodePngRgba, makeSoftwareCanvas } from '../../tests/helpers/rop2-pixel-oracle.mjs';
import { readReviewedRop2Native } from './rop2-minigame-fast-audit.mjs';
import { nativeBlendEntry, nativeDigiClips, readPrimitiveContract } from './rop2-primitive-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set(), W = 240, H = 400;
const sha = (b) => createHash('sha256').update(b).digest('hex');
export const DIGI_ART_PINS = Object.freeze([
  { name: 'i/IMG_MINI_02', file: '0077-086d0287.bin', sha256: '90c4e880224f3e6095e74eabd55936053e3ca5662b9fcf0778a8715287c172b3', group: true },
  { name: 'imb/IMG_MB_01', file: '0205-21e45dd7.bin', sha256: '4e6556e6b9091771a4b566149c6a1fa855e84ba6995a80311efaca8c45d4e6d8', group: false },
]);
export const wordToRgba = (word) => {
  const r = word >>> 11, g = (word >>> 5) & 63, b = word & 31;
  return [(r << 3) | (r >>> 2), (g << 2) | (g >>> 4), (b << 3) | (b >>> 2), 255];
};
const rgbaWord = (px, at) => ((px[at] >>> 3) << 11) | ((px[at + 1] >>> 2) << 5) | (px[at + 2] >>> 3);

export function decodeReviewedPacked565(bytes) {
  assert.ok(bytes.length >= 6, 'Packed header');
  const kind = bytes[0], count = bytes[1], width = bytes.readUInt16LE(2), height = bytes.readUInt16LE(4);
  assert.ok([4, 8].includes(kind) && count > 0 && count <= 2 ** kind, 'Reviewed packed kind/count only');
  assert.ok(width > 0 && height > 0 && width * height <= 240 * 400, 'Reviewed image bounds');
  const stride = Math.ceil(width * kind / 8), start = 6 + 2 * count;
  assert.equal(bytes.length, start + stride * height, 'Packed exact EOF');
  const palette = Array.from({ length: count }, (_, i) => bytes.readUInt16LE(6 + 2 * i));
  const key = palette.indexOf(0xf81f), words = new Uint16Array(width * height), px = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const b = bytes[start + y * stride + (kind === 4 ? x >>> 1 : x)];
    const index = kind === 4 ? (b >>> (x % 2 ? 0 : 4)) & 15 : b;
    assert.ok(index < count, 'Packed palette index');
    const p = y * width + x, value = palette[index], transparent = value === 0 || index === key;
    words[p] = transparent ? 0 : value;
    px.set(wordToRgba(value), p * 4); px[p * 4 + 3] = transparent ? 0 : 255;
  }
  return { width, height, kind, palette, words, px };
}

export function decodePinnedArt(bytes, pin) {
  assert.equal(sha(bytes), pin.sha256, `Unreviewed original art ${pin.name}`);
  if (!pin.group) return [decodeReviewedPacked565(bytes)];
  assert.equal(bytes.readUInt32LE(), 7, 'Digi child count');
  const children = []; let pos = 4;
  for (let i = 0; i < 7; i += 1) {
    assert.ok(pos + 4 <= bytes.length); const length = bytes.readUInt32LE(pos); pos += 4;
    assert.ok(length > 0 && pos + length <= bytes.length, 'Digi child range');
    children.push(decodeReviewedPacked565(bytes.subarray(pos, pos + length))); pos += length;
  }
  assert.equal(pos, bytes.length, 'Digi group exact EOF'); return children;
}

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i += 1) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
  return (c ^ 0xffffffff) >>> 0;
}

export function validateServedPng(bytes, width, height) {
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG signature');
  let pos = 8, header = false, ended = false; const idat = [];
  while (pos < bytes.length) {
    assert.ok(pos + 12 <= bytes.length, 'PNG chunk header');
    const length = bytes.readUInt32BE(pos), type = bytes.toString('ascii', pos + 4, pos + 8), end = pos + 8 + length;
    assert.ok(end + 4 <= bytes.length, 'PNG chunk bounds');
    assert.equal(crc32(bytes.subarray(pos + 4, end)), bytes.readUInt32BE(end), 'PNG CRC');
    if (type === 'IHDR') {
      assert.equal(pos, 8); assert.equal(length, 13); assert.equal(header, false); header = true;
      assert.equal(bytes.readUInt32BE(pos + 8), width); assert.equal(bytes.readUInt32BE(pos + 12), height);
      assert.deepEqual([...bytes.subarray(pos + 16, end)], [8, 6, 0, 0, 0], 'Reviewed RGBA8 noninterlaced PNG');
    } else if (type === 'IDAT') { assert.ok(header); idat.push(bytes.subarray(pos + 8, end)); }
    else if (type === 'IEND') { assert.ok(header && idat.length); assert.equal(length, 0); assert.equal(end + 4, bytes.length, 'PNG exact EOF'); ended = true; }
    else throw new Error(`Unreviewed PNG chunk ${type}`);
    pos = end + 4;
  }
  assert.ok(ended, 'PNG IEND');
  const raw = inflateSync(Buffer.concat(idat), { maxOutputLength: (4 * width + 1) * height }); assert.equal(raw.length, (4 * width + 1) * height, 'PNG scanline length');
  for (let y = 0; y < height; y += 1) assert.ok(raw[y * (4 * width + 1)] <= 4, 'PNG filter');
}

export function screen565(source, destination, table) {
  if (source === 0) return destination; // packed transparent pixels skip the entire leaf write
  return (table[(source >>> 11) * 32 + (destination >>> 11)] << 11)
    | (table[((source >>> 6) & 31) * 32 + ((destination >>> 6) & 31)] << 6)
    | table[(source & 31) * 32 + (destination & 31)];
}

export function nativePressRect(native, images, digit) {
  if (digit === 100) return { child: 5, x: 130, y: 254, w: images[5].width, h: images[5].height };
  if (digit === 101) return { child: 4, x: 107, y: 256, w: images[4].width, h: images[4].height };
  if (!Number.isInteger(digit) || digit < 1 || digit > 9) throw new RangeError('Reviewed press digit');
  const x = native.read(0x8d4cc + 2 * ((digit - 1) % 3), 2).readInt16LE();
  const y = native.read(0x8d4d4 + 2 * Math.floor((digit - 1) / 3), 2).readInt16LE();
  return { child: 3, x: 119 + x - Math.floor(images[3].width / 2), y: 201 + y - Math.floor(images[3].height / 2), w: images[3].width, h: images[3].height };
}

export function guardedCanvas() {
  const canvas = makeSoftwareCanvas(W, H);
  Object.defineProperty(canvas.ctx, 'globalCompositeOperation', {
    get: () => 'source-over', set: (value) => assert.equal(value, 'source-over', 'Software recorder needs review for new composite mode'),
  });
  const draw = canvas.ctx.drawImage;
  canvas.ctx.drawImage = function (...args) {
    assert.equal(this.globalAlpha, 1, 'Reviewed opaque painter only');
    const pixels = args[0].px;
    for (let i = 3; i < pixels.length; i += 4) assert.ok(pixels[i] === 0 || pixels[i] === 255, 'Binary source alpha');
    if (args.length === 9) assert.deepEqual(args.slice(7), args.slice(3, 5), 'Unscaled clip only');
    return draw.apply(this, args);
  };
  return canvas;
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '2'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}

export async function runDigiBlendAudit(root, { originalRoot = root, measureSource = true } = {}) {
  root = resolve(root); originalRoot = resolve(originalRoot);
  if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM modules are cached');
  ROOTS.add(root);
  const start = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), resolve(HERE, 'rop2-primitive-fast-audit.mjs'), resolve(HERE, 'rop2-minigame-fast-audit.mjs'), resolve(HERE, 'source-fingerprint.mjs'), resolve(HERE, '../../tests/helpers/rop2-pixel-oracle.mjs')];
  const toolHashes = files.map((f) => sha(readFileSync(f)));
  const originalPaths = DIGI_ART_PINS.map((p) => resolve(originalRoot, '.analysis/rop2/analysis/records', p.file));
  const originalHashes = originalPaths.map((p) => sha(readFileSync(p)));
  const originals = Object.fromEntries(DIGI_ART_PINS.map((pin, i) => [pin.name, decodePinnedArt(readFileSync(originalPaths[i]), pin)]));
  const native = readReviewedRop2Native(readFileSync(resolve(root, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'))), c = readPrimitiveContract(native);
  const table = Uint8Array.from({ length: 1024 }, (_, i) => nativeBlendEntry(c, 4, i >>> 5, i & 31));
  // Pin the native565 dispatch store, palette-key zeroing, opaque branch and green write.
  for (const [va, word] of [[0x4a878, 0xe5845000], [0x4c114, 0xe1c030b0], [0x507b4, 0xe353001e], [0x507f4, 0x8a00000e], [0x50848, 0xe1c090b0],
    [0x651cc, 0xe3a01004], [0x65268, 0xe3a01004], [0x652cc, 0xe3a02004], [0x651d4, 0xe3a010ff], [0x65270, 0xe3a010ff], [0x652d4, 0xe3a020ff]]) {
    assert.equal(native.read(va, 4).readUInt32LE(), word, `Reviewed native pixel leaf @${va.toString(16)}`);
  }
  const load = (p) => import(pathToFileURL(resolve(root, p)).href);
  const [rules, painter] = await Promise.all([load('src/packs/rop2/application/minigames/index.js'), load('src/packs/rop2/presentation/render/minigame.js')]);
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets2/manifest.json'), 'utf8'));
  const byId = new Map(manifest.images.map((im) => [im.id, im])), art = { images: {} }, checks = [], samples = [];
  const row = (id, scope) => { const r = { id, scope, cases: 0, mismatches: 0, differing_pixels: 0, by_backdrop: {} }; checks.push(r); return r; };
  const assetCheck = row('original-packed-vs-served-rgba', 'Seven Digi children plus MB01; fresh original packed decode vs CRC/EOF-checked served PNG pixels');
  for (const pin of DIGI_ART_PINS) {
    const record = manifest.records.find((r) => r.name === pin.name); assert.ok(record);
    assert.equal(record.imageIds.length, originals[pin.name].length);
    art.images[pin.name] = record.imageIds.map((id, child) => {
      assert.match(id, /^[0-9a-f]{64}$/); const im = byId.get(id); assert.ok(im);
      const file = resolve(root, 'public/assets2/images', `${id}.png`), bytes = readFileSync(file), original = originals[pin.name][child];
      assert.equal(sha(bytes), id, 'Served content-addressed image'); validateServedPng(bytes, original.width, original.height);
      const image = decodePngRgba(file); assetCheck.cases += 1;
      assert.equal(sha(image.px), sha(original.px), 'Original/served art differs: review asset before attributing pixel errors to blending');
      return { ...image, name: pin.name, child };
    });
  }
  const originalImages = originals[DIGI_ART_PINS[0].name], board = originals[DIGI_ART_PINS[1].name][0];
  assert.deepEqual([board.width, board.height], [174, 206]);
  const backdrops = [0, 0x630c, 0xffff, null].map((color) => {
    const words = new Uint16Array(W * H).fill(color ?? 0), px = new Uint8ClampedArray(W * H * 4);
    if (color === null) for (let y = 0; y < board.height; y += 1) for (let x = 0; x < board.width; x += 1) words[(y + 97) * W + x + 33] = board.words[y * board.width + x];
    for (let i = 0; i < words.length; i += 1) px.set(wordToRgba(words[i]), i * 4);
    return { name: color === null ? 'original-MB01-over-black' : `uniform-0x${color.toString(16)}`, words, px };
  });
  const canvas = guardedCanvas();
  const compare = (bucket, input, state, predicate, draws, box, backdrop) => {
    bucket.cases += 1; canvas.px.set(backdrop.px);
    const tally = bucket.by_backdrop[backdrop.name] ??= { cases: 0, mismatches: 0, differing_pixels: 0, differences_over_opaque_original_board: 0 }; tally.cases += 1;
    const plan = painter.describeRoP2MinigameDraw(state), chosen = { ...plan, draws: plan.draws.filter(predicate) };
    painter.paintRoP2Minigame(canvas.ctx, chosen, art);
    const [x0, y0, width, height] = box, expected = new Uint16Array(width * height);
    for (let y = 0; y < height; y += 1) expected.set(backdrop.words.subarray((y0 + y) * W + x0, (y0 + y) * W + x0 + width), y * width);
    for (const d of draws) {
      const image = originalImages[d.child];
      for (let y = 0; y < d.h; y += 1) for (let x = 0; x < d.w; x += 1) {
        const at = (d.y + y - y0) * width + d.x + x - x0, s = image.words[(y + (d.sy ?? 0)) * image.width + x + (d.sx ?? 0)];
        assert.ok(at >= 0 && at < expected.length, 'Native draw stays in compared box'); expected[at] = screen565(s, expected[at], table);
      }
    }
    let differences = 0, first = null, opaqueBoard = 0;
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
      const p = (y0 + y) * W + x0 + x, want = expected[y * width + x], actual = rgbaWord(canvas.px, p * 4);
      assert.equal(canvas.px[p * 4 + 3], 255, 'Opaque destination stays opaque');
      if (want !== actual) {
        differences += 1; if (backdrop.name.startsWith('original') && backdrop.words[p] !== 0) opaqueBoard += 1;
        first ??= { x: x0 + x, y: y0 + y, background565: backdrop.words[p], expected565: want, actual565: actual, expectedRGBA: wordToRgba(want), actualRGBA: [...canvas.px.slice(p * 4, p * 4 + 4)] };
      }
    }
    if (differences) { bucket.mismatches += 1; bucket.differing_pixels += differences;
      tally.mismatches += 1; tally.differing_pixels += differences; tally.differences_over_opaque_original_board += opaqueBoard;
      if (samples.filter((s) => s.check === bucket.id && s.backdrop === backdrop.name).length < 2) samples.push({ check: bucket.id, backdrop: backdrop.name, input, differences, differences_over_opaque_original_board: opaqueBoard, first }); }
  };
  const digits = row('digi-entered-screen4', '820 prefixes x2 slots x4 backdrops; compared39x16 crop, actual imageClip painter, finger/press absent');
  const press = row('digi-press-screen4', 'Digits1..9/OK/CLR x2 slots x4 backdrops; seeded draw token; no timing/popup-lifetime claim');
  for (const slot of [2, 3]) {
    const initial = rules.stepMiniGame(rules.createMiniGame(slot, { answer: [9, 6, 1] }), -5).state;
    for (let count = 0; count <= 3; count += 1) for (let value = 0; value < 9 ** count; value += 1) {
      let rest = value; const entered = [];
      for (let i = 0; i < count; i += 1) { entered.push(rest % 9 + 1); rest = Math.floor(rest / 9); }
      const state = { ...initial, count, digits: [...entered, ...Array(3 - count).fill(-1)] };
      const draws = nativeDigiClips(c, entered).map(({ child, args: [sx, sy, w, h, x, y] }) => ({ child, sx, sy, w, h, x, y }));
      for (const bg of backdrops) compare(digits, { slot, entered }, state, (d) => d.op === 'imageClip', draws, [120, 152, 39, 16], bg);
    }
    for (const digit of [1, 2, 3, 4, 5, 6, 7, 8, 9, 100, 101]) {
      const state = { ...initial, last: digit <= 9 ? digit : -1, okFlag: +(digit === 100), clrFlag: +(digit === 101) };
      const d = nativePressRect(native, originalImages, digit);
      for (const bg of backdrops) compare(press, { slot, digit }, state, (op) => op.op === 'pressFlash', [d], [d.x, d.y, d.w, d.h], bg);
    }
  }
  const after = measureSource ? fingerprint(root) : null;
  const toolsUnchanged = JSON.stringify(toolHashes) === JSON.stringify(files.map((f) => sha(readFileSync(f))));
  const originalsUnchanged = JSON.stringify(originalHashes) === JSON.stringify(originalPaths.map((f) => sha(readFileSync(f))));
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && toolsUnchanged && originalsUnchanged);
  return { schema_version: 1, pack: 2, audit_kind: 'original-art-digi-screen-blend-software-pixels',
    status: !sealed ? 'INCOMPLETE' : checks.some((r) => r.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_minigame_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, native_sha256: native.sha256, tools_unchanged: toolsUnchanged, original_art_unchanged: originalsUnchanged,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, toolHashes[i]])), original_art_sha256: Object.fromEntries(originalPaths.map((f, i) => [f, originalHashes[i]])),
    cases: checks.reduce((n, r) => n + r.cases, 0), mismatches: checks.reduce((n, r) => n + r.mismatches, 0), checks, samples,
    duration_ms: Math.round(performance.now() - start), not_checked: [
      'Native CPU/device or browser screenshots; original565 reference is manually reviewed, web uses a guarded existing software Canvas',
      'Only selected imageClip/pressFlash ops and their crops, not whole scene/host/input/tick cadence or full playable routes',
      'MB01 over black plus three uniform controls; translucent holes do not certify every underlying room background',
      'Finger mode11, rotated/mirrored overlays, fractional transforms/scaling, other families and other native alpha bytes',
      'Packed decoder rejects unreviewed count0/flags; source/PNG hashes, exact lengths and all eight served pixel arrays are checked',
    ] };
}

async function main() {
  let root = process.cwd(), originalRoot, output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    if (!['--root', '--original-root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop2-digi-blend-fast-audit.mjs [--root path] [--original-root path] [--output new-file.json]');
    const opt = args[i++], value = resolve(args[i]); if (opt === '--root') root = value; else if (opt === '--original-root') originalRoot = value; else output = value;
  }
  const result = await runDigiBlendAudit(root, { originalRoot: originalRoot ?? root }), json = `${JSON.stringify(result, null, 2)}\n`;
  if (output) writeFileSync(output, json, { flag: 'wx' }); process.stdout.write(json); process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch((error) => { console.error(error.stack); process.exitCode = 2; });
