#!/usr/bin/env node

// Original bytes and reviewed ARM paths, actual app/Renderer calls, no browser.
// A bounded visibility audit, never a whole-pack parity certificate.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { loadRoomModules, extractRoomHost, makeRoomHost, makeRecordingRenderer, nativeCullDraw, nativeInitialOrder, readRoomHeader } from './rop1-room-effects-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { nativeViewport } from './rop1-cursor-fast-audit.mjs';
import { stepNpcScene } from './rop1-npc-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const signed8 = n => (n << 24) >> 24;
const plain = x => JSON.parse(JSON.stringify(x));
const SPECIAL_RESOURCES = new Set([14, 16, 17, 18, 21]);

// Independently consume the collision grammar reviewed at 0x5d604/0x5d7b8.
// Collision arrays are calloc'd and overwritten by every present direction-1
// A box in frame order. W/H are (raw+1) stored in, then read from, signed bytes.
export function parseNativeCollision(bytes) {
  let p = 0;
  const u8 = () => { assert.ok(p < bytes.length, 'Truncated collision sprite'); return bytes[p++]; };
  const take = n => { assert.ok(p + n <= bytes.length, 'Truncated collision sprite'); const b = bytes.subarray(p, p + n); p += n; return b; };
  const headerCount = signed8(u8()); assert.ok(headerCount >= 0, 'Negative header count');
  const rawSkipped = take(headerCount).toString('hex'), preamble = [];
  for (let index = 0; index < headerCount; index++) { const offset = p, a = u8(), b = u8(); take(a + b); preamble.push({ index, offset, a, b }); }
  const sequenceCount = signed8(u8()); assert.ok(sequenceCount >= 0, 'Negative sequence count');
  const sequenceStart = p, sequences = [], collisions = [];
  const box = () => {
    const offset = p, first = u8();
    if (first === 127) return { offset, present: false, hex: '7f' };
    const tail = take(3), raw = Buffer.from([first, ...tail]);
    return { offset, present: true, hex: raw.toString('hex'), x: signed8(first), y: signed8(tail[0]), width: tail[1] + 1, height: tail[2] + 1 };
  };
  for (let index = 0; index < sequenceCount; index++) {
    const offset = p - sequenceStart, frameCount = u8(), frames = [];
    let collision = { x: 0, y: 0, w: 0, h: 0, last_frame: null };
    for (let f = 0; f < frameCount; f++) {
      const directions = [];
      for (let d = 0; d < 4; d++) {
        const at = p, collisionA = box(), collisionB = box(), count = u8(), parts = [];
        for (let part = 0; part < count; part++) {
          const raw = take(4); parts.push({ index: part, flags: raw[0], image: raw[1], x: signed8(raw[2]), y: signed8(raw[3]), hex: raw.toString('hex') });
        }
        if (d === 0 && collisionA.present) collision = { x: collisionA.x, y: collisionA.y,
          w: signed8(collisionA.width), h: signed8(collisionA.height), last_frame: f };
        directions.push({ offset: at, collisionA, collisionB, parts });
      }
      frames.push({ index: f, directions });
    }
    sequences.push({ index, offset, frameCount, frames }); collisions.push(collision);
  }
  assert.equal(p, bytes.length, 'Collision exact EOF');
  return { parsed: { headerCount, rawSkipped, preamble, sequenceCount, sequenceStart, sequences, variant: 'collision', endOffset: p }, collisions };
}

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
  return (c ^ 0xffffffff) >>> 0;
}
// Original PNG color rule ignores tRNS/source alpha and keys RGB565 magenta.
// Extracted packed art instead retains its generated RGBA transparency.
export function decodeVisibilityPng(bytes, format) {
  assert.ok(['png', 'rgb565-indexed'].includes(format), 'Unreviewed image format');
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG signature');
  let pos = 8, width, height, color, palette, ended = false; const chunks = [];
  while (pos < bytes.length) {
    assert.ok(pos + 12 <= bytes.length, 'PNG chunk header');
    const n = bytes.readUInt32BE(pos), type = bytes.toString('ascii', pos + 4, pos + 8), end = pos + 8 + n;
    assert.ok(end + 4 <= bytes.length, 'PNG chunk bounds');
    assert.equal(crc32(bytes.subarray(pos + 4, end)), bytes.readUInt32BE(end), 'PNG CRC');
    const data = bytes.subarray(pos + 8, end);
    if (type === 'IHDR') {
      assert.equal(pos, 8); assert.equal(n, 13); width = data.readUInt32BE(); height = data.readUInt32BE(4); color = data[9];
      assert.ok(width > 0 && height > 0 && width * height <= 240 * 640, 'PNG size');
      assert.equal(data[8], 8); assert.ok([3, 6].includes(color), 'Reviewed palette8/RGBA8 only');
      assert.deepEqual([...data.subarray(10)], [0, 0, 0], 'Noninterlaced PNG');
    } else if (type === 'PLTE') { assert.equal(palette, undefined); palette = data; assert.ok(n > 0 && n % 3 === 0 && n <= 768); }
    else if (type === 'IDAT') chunks.push(data);
    else if (type === 'IEND') { assert.equal(n, 0); assert.equal(end + 4, bytes.length); ended = true; }
    else assert.ok(['tRNS', 'gAMA', 'sRGB', 'pHYs', 'cHRM', 'sBIT', 'bKGD', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(type), `Unreviewed PNG chunk ${type}`);
    pos = end + 4;
  }
  assert.ok(ended && width && chunks.length, 'Incomplete PNG');
  if (format === 'rgb565-indexed') assert.equal(color, 6, 'Extracted packed RGBA');
  if (color === 3) assert.ok(palette, 'Missing palette');
  const channels = color === 3 ? 1 : 4, stride = width * channels;
  const filtered = inflateSync(Buffer.concat(chunks), { maxOutputLength: (stride + 1) * height });
  assert.equal(filtered.length, (stride + 1) * height, 'PNG scanline size');
  const pixels = Buffer.alloc(stride * height); let at = 0;
  for (let y = 0; y < height; y++) {
    const filter = filtered[at++]; assert.ok(filter <= 4, 'PNG filter');
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x, a = x >= channels ? pixels[i - channels] : 0, b = y ? pixels[i - stride] : 0;
      const c = y && x >= channels ? pixels[i - stride - channels] : 0;
      let add = 0;
      if (filter === 1) add = a; else if (filter === 2) add = b; else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      pixels[i] = (filtered[at++] + add) & 255;
    }
  }
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let p = 0; p < width * height; p++) {
    if (color === 3) { const k = pixels[p] * 3; assert.ok(k + 3 <= palette.length, 'PNG palette index'); rgba.set([...palette.subarray(k, k + 3), 255], p * 4); }
    else rgba.set(pixels.subarray(p * 4, p * 4 + 4), p * 4);
    if (format === 'png') { const i = p * 4, word = ((rgba[i] >> 3) << 11) | ((rgba[i + 1] >> 2) << 5) | (rgba[i + 2] >> 3); rgba[i + 3] = word === 0xf81f ? 0 : 255; }
  }
  return { width, height, rgba };
}

const SET_CONTEXT_SITES = [
  [0x2487c, 0x24874, 1], [0x2e0c0, 0x2e0b4, 2], [0x2e0d0, 0x2e0cc, 1], [0x2e110, 0x2e104, 1],
  [0x2e1b4, 0x2e1a8, 1], [0x2e1fc, 0x2e1f0, 1], [0x2e238, 0x2e22c, 1], [0x2e274, 0x2e268, 1],
  [0x2e33c, 0x2e330, 1], [0x2e39c, 0x2e390, 1], [0x2e3d8, 0x2e3cc, 1], [0x2e418, 0x2e40c, 1],
  [0x2e458, 0x2e44c, 1], [0x2e4c4, 0x2e4b8, 1], [0x2e530, 0x2e524, 1], [0x2e5f4, 0x2e5e8, 1],
  [0x2e66c, 0x2e660, 1], [0x2e6cc, 0x2e6c0, 1], [0x2e728, 0x2e71c, 1], [0x2e768, 0x2e75c, 1],
  [0x2e818, 0x2e80c, 1], [0x2ef48, 0x2ef3c, 1], [0x2ef70, 0x2ef64, 2], [0x2f140, 0x2f138, 1],
  [0x2f150, 0x2f14c, 2], [0x34348, 0x3433c, 2], [0x3437c, 0x34370, 1], [0x34c54, 0x34c48, 3],
  [0x47c24, 0x47c1c, 1], [0x48018, 0x48010, 1], [0x48384, 0x48374, 1], [0x48678, 0x48670, 1],
  [0x48a5c, 0x48a54, 1], [0x48dc8, 0x48db8, 1],
];
export function armDirectReferences(bytes, target) {
  const found = [], phoff = bytes.readUInt32LE(28), stride = bytes.readUInt16LE(42);
  for (let i = 0; i < bytes.readUInt16LE(44); i++) {
    const p = phoff + stride * i;
    if (bytes.readUInt32LE(p) !== 1 || !(bytes.readUInt32LE(p + 24) & 1)) continue;
    const start = bytes.readUInt32LE(p + 4), va = bytes.readUInt32LE(p + 8), size = bytes.readUInt32LE(p + 16);
    for (let j = 0; j + 4 <= size; j += 4) {
      const word = bytes.readUInt32LE(start + j); if (((word >>> 25) & 7) !== 5) continue;
      const to = va + j + 8 + ((word & 0xffffff) << 8 >> 6) + (word >>> 28 === 15 ? ((word >>> 24) & 1) * 2 : 0);
      if (to === target) found.push(va + j);
    }
  }
  return found;
}
function relocationName(bytes, address) {
  const sections = [], start = bytes.readUInt32LE(32), stride = bytes.readUInt16LE(46);
  for (let i = 0; i < bytes.readUInt16LE(48); i++) {
    const p = start + stride * i;
    sections.push({ type: bytes.readUInt32LE(p + 4), offset: bytes.readUInt32LE(p + 16), size: bytes.readUInt32LE(p + 20), link: bytes.readUInt32LE(p + 24) });
  }
  const names = [];
  for (const sec of sections.filter(s => s.type === 9)) for (let p = sec.offset; p < sec.offset + sec.size; p += 8) {
    if (bytes.readUInt32LE(p) !== address) continue;
    const info = bytes.readUInt32LE(p + 4), symbols = sections[sec.link], strings = sections[symbols.link];
    assert.equal(info & 255, 22, 'ARM JUMP_SLOT');
    const nameAt = strings.offset + bytes.readUInt32LE(symbols.offset + (info >>> 8) * 16);
    names.push(bytes.toString('utf8', nameAt, bytes.indexOf(0, nameAt)));
  }
  assert.equal(names.length, 1); return names[0];
}
export function readVisibilityContract(bytes) {
  const native = readReviewedNative(bytes), word = a => native.read(a, 4).readUInt32LE();
  const branch = (a, target) => { const w = word(a); assert.equal((w >>> 25) & 7, 5); assert.equal(a + 8 + ((w & 0xffffff) << 8 >> 6), target); };
  for (const args of [[0x64ffc, 0x1c650], [0x5d918, 0x5d7b8], [0x5d930, 0x5d604],
    [0x39fcc, 0x5cb14], [0x39e4c, 0x5cb20], [0x39cd4, 0x5cb2c], [0x39b74, 0x5cb38],
    [0x4fa58, 0x39eb4], [0x4fa6c, 0x39d3c], [0x4fa7c, 0x39bdc], [0x4fa90, 0x39a80],
    [0x5d10c, 0x5264c], [0x526e8, 0x340fc], [0x34180, 0x5f4e0], [0x5f51c, 0x5f10c],
    [0x34be8, 0x60420], [0x3daf0, 0x4f71c], [0x3dafc, 0x3c4fc], [0x3db00, 0x3da8c],
    [0x38028, 0x31d1c], [0x31d3c, 0x31cf4], [0x39658, 0x3800c]]) branch(...args);
  assert.equal(word(0x64ff8), 0xe3a01001); // calloc(size, 1), not malloc
  assert.equal(relocationName(bytes, 0x766c4), 'calloc');
  assert.equal(word(0x76e70), 0x8b948, '_lcdG GOT slot');
  assert.equal(word(0x76858), 0x77ed4, '_curAlpha GOT slot'); assert.equal(word(0x77ed4), 0xffffffff, 'Initial alpha -1 selects normal image path');
  assert.equal(word(0x31d38), 0xe3a000ff, 'Reset alpha255 selects normal image path');
  assert.equal(word(0x39654), 0xe3a00001, 'Ordinary event completion requests alpha reset');
  for (const [a, w] of [[0x39fd4, 0xe0840c40], [0x39e54, 0xe0840c40], [0x4fa60, 0xe0808009],
    [0x4fa74, 0xe080a00a], [0x60420, 0xe3e03102], [0x60438, 0xe5843010], [0x60440, 0xe584300c],
    [0x60448, 0xe5845004], [0x6044c, 0xe5845008]]) assert.equal(word(a), w, `Visibility word ${a.toString(16)}`);
  assert.deepEqual(armDirectReferences(bytes, 0x5eb84), SET_CONTEXT_SITES.map(s => s[0]), 'Review changed context callers');
  for (const [a, selectorAt, selector] of SET_CONTEXT_SITES) { branch(a, 0x5eb84); assert.equal(word(selectorAt), 0xe3a01000 + selector); }
  const spans = [
    ['calloc wrapper and PLT', 0x64ff8, 8], ['sprite header', 0x5d7b8, 0x124], ['collision-array loader', 0x5d604, 0x1b4],
    ['sprite collision getters', 0x5cb14, 0x30], ['world-space collision wrappers', 0x39a80, 0x59c],
    ['sprite placement load', 0x3a6d4, 0xa0], ['default-list cull and double-position sum', 0x4f930, 0x174],
    ['normal and special sprite leaf dispatch', 0x5d060, 0x1f0], ['MI normal alpha dispatch', 0x5264c, 0xc8],
    ['DM normal image context', 0x340fc, 0x90], ['MC normal copy', 0x5f4e0, 0x48],
    ['framebuffer and context clip', 0x5f10c, 0x1f0], ['context initialization', 0x60420, 0x68],
    ['context selector semantics', 0x5eb84, 0xbc], ['LCD initialization', 0x34bb4, 0xa4],
    ['idle render owner', 0x3dad4, 0x44], ['outer HUD bands and decorations', 0x3c4fc, 0x204],
    ['alpha setter and reset', 0x31cf4, 0x54], ['event-end reset gate', 0x3800c, 0x20], ['ordinary event completion', 0x39640, 0x24],
  ];
  return { native, reviewed: spans.map(([label, address, size]) => ({ label, address, size, sha256: sha(native.read(address, size)) })),
    context_calls: SET_CONTEXT_SITES.map(([address, selector_address, selector]) => ({ address, selector_address, selector })),
    initialized_clip: { left: 0, top: 0, right: 2147483647, bottom: 2147483647 } };
}

const SPRITE_DIGEST = 'b84f93a4b8bb18df21e4614dfd04de0b553e9b37ec254033e66dea9fe54e5c23';
const ART_DIGEST = 'a1921791c5dba6758dc27802b7cc9d1ded2786a300be3ee7ab027ce7a6ce2c12';
export function readImageGroup(bytes, countWidth) {
  assert.ok([2, 4].includes(countWidth)); assert.ok(bytes.length >= countWidth);
  const count = countWidth === 2 ? bytes.readUInt16LE() : bytes.readUInt32LE(), parts = []; let p = countWidth;
  assert.ok(count <= 256);
  for (let i = 0; i < count; i++) {
    assert.ok(p + 4 <= bytes.length, 'Truncated image group'); const n = bytes.readUInt32LE(p); p += 4;
    assert.ok(n > 0 && p + n <= bytes.length, 'Truncated image child'); parts.push({ offset: p, bytes: bytes.subarray(p, p + n) }); p += n;
  }
  assert.equal(p, bytes.length, 'Image group exact EOF'); return parts;
}
export function readVisibilityCorpus(root, m) {
  const defs = m.spritesJson.sprites.filter(d => /^os\/_SPR_ANI_\d+$/.test(d.name)), names = new Set(defs.flatMap(d => [d.name, d.name.replace('os/_SPR_', 'o/_IMG_')]));
  assert.equal(defs.length, 108); assert.equal(names.size, 216);
  const records = m.manifest.raw.records.filter(r => names.has(r.name)), raw = new Map(), pins = [];
  assert.equal(records.length, names.size);
  for (const r of records) {
    const path = `.analysis/rop1/analysis/room-sprites/${r.name.replace('/', '_')}.bin`, bytes = readFileSync(resolve(root, path));
    assert.equal(bytes.length, r.size); assert.equal(sha(bytes), r.sha256, `Original room resource ${r.name}`);
    raw.set(r.name, bytes); pins.push({ name: r.name, path, sha256: sha(bytes) });
  }
  const digest = prefix => sha(pins.filter(r => r.name.startsWith(prefix)).map(r => `${r.name}:${r.sha256}`).join('\n'));
  assert.equal(digest('os/'), SPRITE_DIGEST); assert.equal(digest('o/'), ART_DIGEST);
  const sprites = new Map(), art = new Map();
  for (const def of defs) {
    const rec = m.manifest.recordByName.get(def.name), bytes = raw.get(def.name), parsed = parseNativeCollision(bytes);
    assert.equal(rec.index, def.recordIndex); assert.equal(rec.hash, def.recordHash); assert.equal(rec.sha256, def.sha256);
    assert.equal(bytes.length, def.byteLength); assert.deepEqual(parsed.parsed, def.parsed);
    const id = Number(def.name.split('_').at(-1)), artName = def.name.replace('os/_SPR_', 'o/_IMG_'), artRec = m.manifest.recordByName.get(artName);
    const parts = readImageGroup(raw.get(artName), SPECIAL_RESOURCES.has(id) ? 4 : 2);
    assert.equal(parts.length, artRec.imageIds.length, `Original child order ${artName}`);
    const images = parts.map((part, index) => {
      const im = m.manifest.imageById.get(artRec.imageIds[index]); assert.ok(im);
      const occurrence = im.occurrences.filter(o => o.recordName === artName && JSON.stringify(o.groupPath) === `[${index}]`);
      assert.equal(occurrence.length, 1); assert.equal(occurrence[0].offset, part.offset);
      assert.equal(occurrence[0].size, part.bytes.length); assert.equal(occurrence[0].sourceSha256, sha(part.bytes));
      const served = readFileSync(resolve(root, 'public', im.src.slice(1))); assert.equal(sha(served), im.sha256);
      if (im.format === 'png') assert.deepEqual(served, part.bytes, 'Original PNG served verbatim');
      return { ...im, original: part.bytes, served };
    });
    sprites.set(id, { def, ...parsed }); art.set(id, images);
  }
  return { sprites, art, pins, sprite_digest: SPRITE_DIGEST, art_digest: ART_DIGEST };
}

export function nativeSpriteCullBox(position, collision) {
  assert.ok([position.x, position.y].every(n => Number.isInteger(n) && n >= -32768 && n <= 32767), 'Signed16 placement');
  assert.ok(['x', 'y', 'w', 'h'].every(k => Number.isInteger(collision[k]) && collision[k] >= -128 && collision[k] <= 127), 'Signed8 collision');
  // List nodes ARE the object structs: getEvtObjColX/Y already add their x/y,
  // then drawMap adds those same node x/y again. Preserve the original bug.
  const left = 2 * position.x + collision.x, top = 2 * position.y + collision.y;
  return { left, top, right: left + collision.w, bottom: top + collision.h };
}
export function signedByteCullAlwaysDraws({ w, h }) {
  assert.ok([w, h].every(n => Number.isInteger(n) && n > 0), 'Positive integer show dimensions');
  // If left<camX then right=left+W<camX+showW for W<=127<=showW.
  // If top<camY as well then bottom=top+H<camY+showH. Every branch draws.
  return w >= 127 && h >= 127;
}
export function censusCulling(m, host, corpus, vmCorpus) {
  const { ctx } = makeRoomHost(host, m), rows = [], empty = [], movement = vmCorpus.sites.filter(s => s.opcode === 31);
  let combinations = 0, predicates = 0, skipped = 0, counterDifferences = 0, minimumW = Infinity, minimumH = Infinity;
  for (const map of m.mapsJson.maps) {
    const dims = m.originalContext.imageDimensions[map.imageId], view = nativeViewport(dims.w, dims.h);
    minimumW = Math.min(minimumW, view.displayed.w); minimumH = Math.min(minimumH, view.displayed.h);
    for (const [index, item] of map.sprites.entries()) {
      const native = corpus.sprites.get(item.resourceId); assert.ok(native); assert.ok(map.spriteResources.includes(item.resourceId));
      for (const seq of native.parsed.sequences) {
        combinations++; const box = nativeSpriteCullBox(item, native.collisions[seq.index]);
        const layout = { sprites: [{ ...item, index, seq: seq.index, visible: true }] }, advance = [];
        const draws = ctx.mapSpriteDraws(layout, [], { storedFor: () => 0 }, advance);
        if (seq.frameCount === 0) { empty.push({ map: map.id, index, resource: item.resourceId, sequence: seq.index }); continue; }
        assert.equal(draws.length, 1); assert.deepEqual(plain(advance), [{ resourceId: item.resourceId, rendered: 0 }]);
        // All legal INTEGER camera coordinates, not just hand-picked corners.
        for (let x = 0; x <= view.maxscroll.x; x++) for (let y = 0; y <= view.maxscroll.y; y++) {
          predicates++; const paints = nativeCullDraw(box, { x, y, w: view.displayed.w, h: view.displayed.h });
          if (!paints) { skipped++; counterDifferences++; if (rows.length < 8) rows.push({ map: map.id, index, sequence: seq.index, box, camera: { x, y } }); }
        }
      }
    }
  }
  return { placement_sequence_combinations: combinations, camera_predicates: predicates, native_skips: skipped,
    request_and_advance_differences: counterDifferences, examples: rows, empty_sequences_not_compared: empty,
    minimum_show: { w: minimumW, h: minimumH }, signed8_bound_always_draws: signedByteCullAlwaysDraws({ w: minimumW, h: minimumH }),
    original_position_write_sites: movement, sprite_position_write_sites: movement.filter(s => s.operands[0] === 5).length };
}
export function clipAdmits(clip, x, y) { return x >= clip.left && y >= clip.top && x < clip.right && y < clip.bottom; }
function intersection(a, b) { return { left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) }; }
export async function recordVisibilityPaint(m, scene) {
  const rec = makeRecordingRenderer(m), c = rec.renderer.ctx, stack = [];
  // This is a coordinate/clip recorder, not a raster oracle. Its existing
  // source images are dimension-only doubles. Supply the same explicitly
  // synthetic opaque readback surface as the destination recorder, so the
  // actual native-alpha/screen helpers can run without replacing their
  // production crop/writeback logic or hiding their later draw bounds.
  const load = rec.renderer.loadImage;
  rec.renderer.loadImage = async (...args) => {
    const source = await load(...args);
    return { ...source, getContext(kind) {
      assert.equal(kind, '2d');
      return { getImageData(x, y, w, h) {
        assert.ok([x, y, w, h].every(Number.isInteger) && x >= 0 && y >= 0 && w > 0 && h > 0
          && x + w <= source.width && y + h <= source.height, 'Synthetic source read stays inside the observed image');
        return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) };
      } };
    } };
  };
  c.putImageData = (image, x, y) => {
    assert.ok(Number.isInteger(image.width) && Number.isInteger(image.height));
    assert.equal(image.data.length, image.width * image.height * 4);
    // Canvas putImageData ignores the current map clip. Recording the map
    // clip here would falsely exclude a real later full-framebuffer write.
    rec.ops.push({ op: 'pixelWrite', args: [x, y, image.width, image.height],
      clip: { left: 0, top: 0, right: 240, bottom: 400 }, raster: 'synthetic-opaque-readback' });
  };
  let clip = { left: 0, top: 0, right: 240, bottom: 400 }, pending = null;
  const save = c.save, restore = c.restore, begin = c.beginPath, rect = c.rect, apply = c.clip;
  c.save = () => { stack.push({ ...clip }); save(); };
  c.restore = () => { assert.ok(stack.length); clip = stack.pop(); restore(); };
  c.beginPath = (...args) => { pending = null; begin(...args); };
  c.rect = (x, y, w, h) => { assert.equal(pending, null, 'Only one rectangle in reviewed clipping path'); pending = { left: x, top: y, right: x + w, bottom: y + h }; rect(x, y, w, h); };
  c.clip = (...args) => { assert.ok(pending, 'Unsupported nonrectangular clip'); clip = intersection(clip, pending); apply(...args); };
  for (const key of ['drawImage', 'fillRect', 'strokeRect']) {
    const original = c[key]; c[key] = (...args) => { original(...args); rec.ops.at(-1).clip = { ...clip }; };
  }
  const result = await rec.renderer.render(scene); assert.equal(result.status, 'painted'); assert.equal(stack.length, 0); assert.equal(rec.stack.length, 0);
  return { ops: rec.ops, geometry: result.geometry, raster_scope: 'Geometry only; source/destination readback is synthetic opaque, not decoded color evidence' };
}
function marginPixels(image, origin, view, camera, clip) {
  const points = [], stats = { overhang_pixels: 0, opaque_pixels: 0, colored_pixels: 0, unmasked_inner_margin_pixels: 0 };
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    const wx = origin.x + x, wy = origin.y + y;
    if (wx >= 0 && wy >= 0 && wx < view.dims.w && wy < view.dims.h) continue;
    stats.overhang_pixels++; const i = (y * image.width + x) * 4;
    if (!image.rgba[i + 3]) continue; stats.opaque_pixels++;
    const rgb = [...image.rgba.subarray(i, i + 3)], word = ((rgb[0] >> 3) << 11) | ((rgb[1] >> 2) << 5) | (rgb[2] >> 3);
    if (word === 0) continue; stats.colored_pixels++;
    const sx = wx + view.origin.x - camera.x, sy = wy + view.origin.y - camera.y;
    // Native outer HUD can cover y<52/y>=348; only count interior letterbox.
    if (sx < 0 || sx >= 240 || sy < 52 || sy >= 348 || !clipAdmits(clip, sx, sy)) continue;
    stats.unmasked_inner_margin_pixels++; points.push({ x: sx, y: sy, rgb565: word });
  }
  return { ...stats, points };
}
export function censusClipMargins(m, corpus, proof) {
  let frames = 0, parts = 0; const rows = [], decoded = new Map();
  for (const map of m.mapsJson.maps) {
    const dims = m.originalContext.imageDimensions[map.imageId], view = nativeViewport(dims.w, dims.h);
    for (const [index, item] of map.sprites.entries()) {
      const native = corpus.sprites.get(item.resourceId), images = corpus.art.get(item.resourceId);
      for (const seq of native.parsed.sequences) for (const frame of seq.frames) {
        frames++;
        for (const part of frame.directions[0].parts) {
          parts++; const im = images[part.image]; assert.ok(im, 'Part child index');
          const origin = { x: item.x + part.x, y: item.y + part.y };
          if (origin.x >= 0 && origin.y >= 0 && origin.x + im.width <= dims.w && origin.y + im.height <= dims.h) continue;
          if (!decoded.has(im.id)) decoded.set(im.id, decodeVisibilityPng(im.served, im.format));
          const pixels = decoded.get(im.id); assert.equal(pixels.width, im.width); assert.equal(pixels.height, im.height);
          const margin = marginPixels(pixels, origin, view, view.camera, proof.initialized_clip);
          rows.push({ map: map.id, index, resource: item.resourceId, sequence: seq.index, frame: frame.index, part: part.index,
            image_id: im.id, format: im.format, origin, dims, view, special_GM_path: SPECIAL_RESOURCES.has(item.resourceId),
            collision_draws: nativeCullDraw(nativeSpriteCullBox(item, native.collisions[seq.index]), { ...view.camera, ...view.displayed }), ...margin });
        }
      }
    }
  }
  return { direction1_frames: frames, direction1_parts: parts, decoded_overhang_images: decoded.size, rows };
}

export async function replayClipRows(root, m, host, margins) {
  const hud = await import(pathToFileURL(resolve(root, 'src/platform/classic/native-hud.js')).href), rows = [];
  for (const input of margins.rows.filter(r => !r.special_GM_path && r.unmasked_inner_margin_pixels > 0)) {
    const map = m.mapsJson.maps.find(x => x.id === input.map), s = new m.core.GameSession(m.originalContext);
    // Static original placement/frame, isolated from unrelated script effects.
    const original = s.mapsById.get(map.id); s.mapsById.set(map.id, { ...original, conditions: { chunks: [{ id: 0, hex: '' }] } }); s.enterMap(map.id);
    s.game.spriteMotions[input.index] = input.sequence;
    const { ctx } = makeRoomHost(host, m); Object.assign(ctx, hud, { session: s, maps: s.mapsById, imageDimensions: m.originalContext.imageDimensions });
    // The modular room lane owns the placed-frame bank on `runtime`, not as a
    // flat `c.placedSprites` cell: supply the reviewed static frame there.
    ctx.runtime.placedSprites = { storedFor: () => input.frame };
    const scene = ctx.buildSceneState(s.snapshot()), paint = await recordVisibilityPaint(m, scene);
    const url = m.manifest.imageById.get(input.image_id).src;
    const x = input.origin.x + input.view.origin.x - input.view.camera.x, y = input.origin.y + input.view.origin.y - input.view.camera.y;
    const ops = paint.ops.filter(o => o.op === 'image' && o.url === url && o.args[0] === x && o.args[1] === y);
    assert.equal(ops.length, 1, 'Actual host/renderer part request');
    const clip = ops[0].clip, denied = input.points.filter(p => !clipAdmits(clip, p.x, p.y));
    rows.push({ map: input.map, index: input.index, sequence: input.sequence, frame: input.frame, native_inner_margin_pixels: input.points.length,
      web_clipped_pixels: denied.length, recorded_clip: clip, examples: denied.slice(0, 3), hud: { outer: scene.hud.outer, bottom: scene.hud.bottom },
      scope: 'Original part and original position, supplied sequence/frame, blank-C0 control; not a complete new-game route' });
  }
  return rows;
}

export async function replayOriginalMap20(root, m, host, margins, corpus) {
  const s = new m.core.GameSession(m.originalContext); s.enterMap(20); let steps = 0;
  while (s.wait && steps < 2000) { stepNpcScene(s); steps++; }
  assert.ok(steps < 2000); assert.equal(s.mapId, 20); assert.equal(s.wait, null); assert.equal(s.error, null);
  const snap = s.snapshot(), hud = await import(pathToFileURL(resolve(root, 'src/platform/classic/native-hud.js')).href);
  const { ctx } = makeRoomHost(host, m); Object.assign(ctx, hud, { session: s, maps: s.mapsById, imageDimensions: m.originalContext.imageDimensions });
  const scene = ctx.buildSceneState(snap), paint = await recordVisibilityPaint(m, scene), witness = margins.rows.find(r => r.map === 20 && r.index === 6 && r.sequence === 0);
  assert.ok(witness); assert.equal(snap.spriteMotions[6] ?? 0, 0); assert.equal(snap.objShow['5:6'] ?? true, true);
  assert.equal(scene.map.covered, false); assert.equal(scene.map.mapEffect, null); assert.equal(scene.map.flashlight, null);
  assert.equal(scene.map.focusSpot, null); assert.equal(scene.overlay, null); assert.equal(scene.face, null); assert.equal(scene.text, null);
  const url = m.manifest.imageById.get(witness.image_id).src, index = paint.ops.findIndex(o => o.op === 'image' && o.url === url);
  assert.ok(index >= 0); const op = paint.ops[index];
  const laterBounds = paint.ops.slice(index + 1).flatMap(o => {
    if (o.op === 'fillRect' || o.op === 'strokeRect' || o.op === 'pixelWrite') return [{ box: o.args, clip: o.clip, kind: o.op }];
    if (o.op !== 'image') return [];
    const im = [...m.manifest.imageById.values()].find(im => im.src === o.url); assert.ok(im);
    return [{ box: o.args.length === 2 ? [o.args[0], o.args[1], im.width, im.height] : o.args.slice(4, 8), clip: o.clip, kind: 'image' }];
  });
  const intersects = (p, row) => p.x >= row.box[0] && p.y >= row.box[1] && p.x < row.box[0] + row.box[2] && p.y < row.box[1] + row.box[3] && clipAdmits(row.clip, p.x, p.y);
  const map = s.mapsById.get(20), order = nativeInitialOrder(map.sprites), nativeLater = order.slice(order.indexOf(6) + 1);
  const nativeLaterBounds = nativeLater.flatMap(index => {
    if (snap.objShow[`5:${index}`] === false) return [];
    const item = map.sprites[index], seq = corpus.sprites.get(item.resourceId).parsed.sequences[snap.spriteMotions[index] ?? 0]; assert.ok(seq);
    return seq.frames.flatMap(f => f.directions[0].parts.map(part => {
      const im = corpus.art.get(item.resourceId)[part.image];
      return { box: [item.x + part.x + witness.view.origin.x, item.y + part.y + witness.view.origin.y, im.width, im.height],
        clip: { left: 0, top: 0, right: 240, bottom: 400 } };
    }));
  });
  return { map: 20, entry_steps: steps, index: 6, resource: 107, sequence: 0, draw_xy: op.args.slice(0, 2),
    native_inner_margin_pixels: witness.points.length, web_clipped_pixels: witness.points.filter(p => !clipAdmits(op.clip, p.x, p.y)).length,
    later_web_draw_bounds_cover_pixels: witness.points.filter(p => laterBounds.some(row => intersects(p, row))).length,
    native_initial_y_order: order, native_later_placed_indices: nativeLater,
    native_later_placed_any_frame_bounds_cover_pixels: witness.points.filter(p => nativeLaterBounds.some(row => intersects(p, row))).length,
    hud: { outer: scene.hud.outer, bottom: scene.hud.bottom }, examples: witness.points.slice(0, 3),
    scope: 'Original map20 entry with supplied render/ack steps, not new-game physical reachability or APK CPU execution' };
}

function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export function classifyVisibility(summary) {
  for (const key of ['cull_differences', 'sprite_position_write_sites', 'minimum_show_width', 'minimum_show_height', 'clip_control_rows', 'clip_control_differences', 'original_entry_clipped_pixels'])
    assert.ok(Number.isInteger(summary[key]) && summary[key] >= 0, `Missing evidence: ${key}`);
  return [
    { id: 'default-list-cull-rule-unmodelled', classification: summary.cull_differences || !signedByteCullAlwaysDraws({ w: summary.minimum_show_width, h: summary.minimum_show_height })
      ? 'REVIEW_REQUIRED' : 'SHIPPED_SPRITE_CULL_ALWAYS_ADMITS_VALID_BOXES', cause: null,
      scope: 'Signed8 collision W/H cannot cover either shipped show axis; raw-placement census confirms the algebra. Empty sequence drawing and invalid memory are separate' },
    { id: 'sprites-clipped-to-show-rect-only-in-port', classification: summary.clip_control_rows > 0 && summary.clip_control_differences > 0 && summary.original_entry_clipped_pixels > 0
      ? 'DIFFERENCE_IN_INITIALIZED_NORMAL_IMAGE_PATH'
      : summary.clip_control_rows > 0 && summary.clip_control_differences === 0 && summary.original_entry_clipped_pixels === 0
        && summary.legacy_clip_differences === summary.clip_control_rows && summary.legacy_entry_clipped_pixels > 0
        ? 'INITIALIZED_NORMAL_IMAGE_CLIP_MATCHES' : 'REVIEW_REQUIRED', cause: 'P1-SHOW-RECT-CLIP',
      scope: 'Normal MI path with initialized _lcdG context; original PNG pixels plus actual host/Renderer clips, not complete native framebuffer execution' },
  ];
}
export async function runVisibilityAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), names = ['rop1-room-visibility-fast-audit.mjs', 'rop1-room-effects-fast-audit.mjs', 'rop1-minigame-fast-audit.mjs',
    'rop1-vm-boundaries-fast-audit.mjs', 'rop1-cursor-fast-audit.mjs', 'rop1-dialogue-choice-fast-audit.mjs', 'rop1-audio-fast-audit.mjs',
    'rop1-npc-fast-audit.mjs', 'rop1-checkpoint-fast-audit.mjs', 'source-fingerprint.mjs'];
  const hashes = names.map(n => sha(readFileSync(resolve(HERE, n)))), before = measureSource ? fingerprint(root) : null;
  const proof = readVisibilityContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))), m = await loadRoomModules(root);
  const host = extractRoomHost(readRop1HostSources(root)), vmCorpus = readVmCorpus(root, m), corpus = readVisibilityCorpus(root, m);
  const headers = m.mapsJson.maps.map(map => readRoomHeader(readFileSync(resolve(root, '.analysis/rop1/analysis/records', map.path.replace('/', '_') + '.bin')), map));
  assert.ok(headers.every(h => Object.values(h.objects).flat().length === 0 && h.doors.every(d => d.resourceIndex === 0)));
  const culling = censusCulling(m, host, corpus, vmCorpus), margins = censusClipMargins(m, corpus, proof);
  const clipControls = await replayClipRows(root, m, host, margins), originalEntry = await replayOriginalMap20(root, m, host, margins, corpus);
  // Negative control changes only the production clip opt-in. Do not remove
  // every Canvas clip, which could hide unrelated background/mask errors.
  class LegacySpriteClip extends m.renderer.Renderer {
    paintMap(geometry, background, images, sprites, markers, options) {
      return super.paintMap(geometry, background, images,
        sprites.map(sprite => ({ ...sprite, nativeLcdClip: false })), markers, options);
    }
  }
  const legacyModules = { ...m, renderer: { ...m.renderer, Renderer: LegacySpriteClip } };
  const legacyRows = await replayClipRows(root, legacyModules, host, margins);
  const legacyEntry = await replayOriginalMap20(root, legacyModules, host, margins, corpus);
  const summary = { maps: vmCorpus.maps, original_sprite_records: corpus.sprites.size, original_art_records: corpus.art.size,
    raw_map_digest: vmCorpus.raw_map_digest, raw_sprite_digest: corpus.sprite_digest, raw_art_digest: corpus.art_digest,
    placement_sequence_combinations: culling.placement_sequence_combinations, camera_predicates: culling.camera_predicates,
    empty_sequences_not_compared: culling.empty_sequences_not_compared.length, cull_differences: culling.request_and_advance_differences,
    minimum_show_width: culling.minimum_show.w, minimum_show_height: culling.minimum_show.h,
    sprite_position_write_sites: culling.sprite_position_write_sites, position_write_sites: culling.original_position_write_sites.length,
    context_direct_callers: proof.context_calls.length, direct_clip_setter_callers: proof.context_calls.filter(s => s.selector === 0).length,
    direction1_frames: margins.direction1_frames, direction1_parts: margins.direction1_parts, overhang_parts: margins.rows.length,
    special_path_overhang_parts: margins.rows.filter(r => r.special_GM_path).length, clip_control_rows: clipControls.length,
    clip_control_differences: clipControls.filter(r => r.web_clipped_pixels > 0).length, original_entry_clipped_pixels: originalEntry.web_clipped_pixels,
    legacy_clip_differences: legacyRows.filter(r => r.web_clipped_pixels > 0).length, legacy_entry_clipped_pixels: legacyEntry.web_clipped_pixels };
  const after = measureSource ? fingerprint(root) : null, toolsUnchanged = names.every((n, i) => sha(readFileSync(resolve(HERE, n))) === hashes[i]);
  const inputsUnchanged = corpus.pins.every(pin => sha(readFileSync(resolve(root, pin.path))) === pin.sha256);
  const hasDifference = summary.cull_differences > 0 || summary.clip_control_differences > 0 || summary.original_entry_clipped_pixels > 0;
  return { schema_version: 1, pack: 1, audit_kind: 'room-culling-and-normal-image-clipping',
    status: before && after && before.fingerprint === after.fingerprint && toolsUnchanged && inputsUnchanged ? hasDifference ? 'DIFFERENCES_FOUND'
      : classifyVisibility(summary)[1].classification === 'INITIALIZED_NORMAL_IMAGE_CLIP_MATCHES' ? 'CHECKED_DOMAINS_MATCH' : 'REVIEW_REQUIRED' : 'INCOMPLETE',
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: toolsUnchanged, raw_inputs_unchanged: inputsUnchanged,
    tool_sha256: Object.fromEntries(names.map((n, i) => [n, hashes[i]])), native_sha256: proof.native.sha256, reviewed_native: proof.reviewed,
    initialized_context_clip: proof.initialized_clip, context_direct_calls: proof.context_calls, raw_inputs: corpus.pins,
    host_function_lf_sha256: host.hashes_lf, summary, candidates: classifyVisibility(summary), culling, margins, clip_controls: clipControls, original_entry: originalEntry,
    legacy_negative_control: { rows: legacyRows, original_entry: legacyEntry },
    not_checked: ['No original CPU/APK execution or full new-game routes', 'MC context indirect/external writes and arbitrary memory corruption not proven absent by direct ARM call census',
      'Special GM resource paths 14/16/17/18/21, alpha leaf and complete composited framebuffer are not certified by normal MI-path clipping',
      'Empty sequence99 draw behavior, invalid sequence memory, all cursor/icon clipping and joint effects/menus/lifecycle remain separate',
      'Source PNG transparency and clip eligibility are decoded; general canvas raster/composition and color fidelity are not certified',
      'Native alpha/screen helper bounds execute against synthetic opaque source/destination readback; pixelWrite records full LCD clipping, not a color or transparency proof',
      'Full Pack1/2/3/4 audit remains incomplete'], duration_ms: Math.round(performance.now() - started) };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const key = args[i]; if (!['--root', '--output'].includes(key) || seen.has(key) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output NEW.json');
    seen.add(key); if (key === '--root') root = args[++i]; else output = args[++i];
  }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite existing evidence');
  const result = await runVisibilityAudit(root);
  if (output) writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`, { flag: 'wx' });
  console.log(JSON.stringify(output ? { output, status: result.status, summary: result.summary, duration_ms: result.duration_ms } : result, null, 2));
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : result.status === 'DIFFERENCES_FOUND' ? 1 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
