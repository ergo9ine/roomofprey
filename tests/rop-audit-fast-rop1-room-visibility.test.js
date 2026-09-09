import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { deflateSync } from 'node:zlib';
import {
  parseNativeCollision, decodeVisibilityPng, crc32, readVisibilityContract, readImageGroup, readVisibilityCorpus,
  nativeSpriteCullBox, signedByteCullAlwaysDraws, censusCulling, clipAdmits, recordVisibilityPaint, replayClipRows, replayOriginalMap20,
  classifyVisibility, runVisibilityAudit,
} from '../tools/rop-audit/rop1-room-visibility-fast-audit.mjs';
import { loadRoomModules, extractRoomHost, nativeCullDraw } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';

import { leftBackingRows, centerBackingRows, rightBackingRows } from '../src/render/native-hud.js';
import { VIEWPORT, viewportGeometry } from '../src/render/viewport.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { Renderer } from '../src/render/renderer.js';
import { groupChildren, loadManifest, singleImage } from '../src/resources/assets.js';
// Approved ROP1-B380 (S03-01): single declaration of the exact outside-room
// pixel delta. Native drawMap 0x4f71c paints placed sprites with only the
// LCD clip (MC_grpInitContext 0x60420 leaves clip at (0,0)-(0x7fffffff)),
// so the 11 rest rows below overhang the show rect (17,97,206,206); pack 1
// clips exactly these native margin pixels to the room rect. Every
// clip assertion below is bound to this declaration, including the rendered-
// pixel test, which renders the complete shipped frame and compares the
// port framebuffer with the independent native composite for each
// placement/sequence/frame listed here.
// Native background bound: drawMap 0x4f870 bl to DM_DrawTileMirror 0x3309c;
// sprite call: drawMap 0x4f9e4..0x4fa0c to drawAniObj 0x3a21c with no clip.
// Native part loop: SS_DrawSpriteColl 0x5cf40, count at 0x5d098, per-part
// bl at 0x5d10c, loop at 0x5d120.
// Digests below come from executing the original ELF (SS_DrawSpriteColl to
// MI_DrawImage to DM_DrawImageClip, 0x5264c/0x5d110) against the APK VFS:
// frameSha256 is the SHA-256 of the 240x400 RGB565 room-layer framebuffer
// with only the declared outside pixels masked to zero (B380), and
// outsideSha256 is the SHA-256 of JSON.stringify of the native outside
// [x,y,rgb565] list in row-major order. Both are pinned per row.
const B380_ROWS = [
  { map: 17, index: 3, sequence: 1, frame: 0, origin: { x: -2, y: 2 }, pixels: 91, frameSha256: '110f4a7903fdef9bee19a27fbe1511b955cfd9fca3af2597cead49c1e6bfec41', outsideSha256: 'ff3f395c9fc5d5be8d100435f26ef62e65ec672f20d2a5df4cbb8448bf5933c0', extraInside: 0 },
  { map: 17, index: 3, sequence: 2, frame: 0, origin: { x: -2, y: 2 }, pixels: 91, frameSha256: '5895e9ffa278a99f1532e4d6a30dd4dcfa03ddc93bf871ad83db508147df8235', outsideSha256: 'aea0121213c47d062853e78aa717d57df183eb4815bc391f849944d3e1f3a4c0', extraInside: 0 },
  { map: 20, index: 1, sequence: 1, frame: 0, origin: { x: -1, y: 134 }, pixels: 24, frameSha256: '6a3b9b5193763a8b269d57779f0df006cbbf089db89272766fe6c76726ec6afa', outsideSha256: '482267c77848e7f18638ecda5b34d5bcbaa5742e419cd89ba71e6aed64d8e2f0', extraInside: 0 },
  { map: 20, index: 1, sequence: 2, frame: 0, origin: { x: -1, y: 134 }, pixels: 24, frameSha256: 'd50cb7094bfd265fc5723448e760399d5228813f302eeaac75e75058787f9c61', outsideSha256: 'cbff937357b1d0b55a2e874ba0331f9e739b5490181c8092b2ddb66d31e2bb80', extraInside: 0 },
  { map: 20, index: 4, sequence: 1, frame: 0, origin: { x: 126, y: 139 }, pixels: 32, frameSha256: '6de5be612d16fdc9be12e0a5570926ee03537d2b68b3eff11989388e5fbde650', outsideSha256: 'b5dd05cb6b93debc6e294d091590efe709249e60f097827ac7eecd2855cba9fe', extraInside: 0 },
  { map: 20, index: 6, sequence: 0, frame: 0, origin: { x: 36, y: 148 }, pixels: 45, frameSha256: '5dfaed87ec0b0e23476c3e288b367351da015ad2cc0443dd2f45870cdba87fd0', outsideSha256: '76b2d7e3356d421e1671807944f6e58cfb34e52d08c8cea5d4e9982d977b173f', extraInside: 0 },
  { map: 21, index: 1, sequence: 1, frame: 0, origin: { x: -1, y: 52 }, pixels: 124, frameSha256: 'c3e8d539f6ed5baf0a6a19840f74dc4bceae25602110eb44a75d3fd69dd60905', outsideSha256: '752aa66a5c96cca967f3972d738881010ef28832018b944b7292939388a44972', extraInside: 26 },
  { map: 21, index: 1, sequence: 2, frame: 0, origin: { x: -1, y: 52 }, pixels: 124, frameSha256: 'aea9b723036ae1822277d2c23e97595081bfe58247ce780e6d2b2e142a9330b1', outsideSha256: '752aa66a5c96cca967f3972d738881010ef28832018b944b7292939388a44972', extraInside: 0 },
  { map: 114, index: 1, sequence: 1, frame: 0, origin: { x: -1, y: 139 }, pixels: 15, frameSha256: '1be184c2afe6db3774938352cf2165fe6fc625b013e26438c85e98a977331ffb', outsideSha256: '2ba175a17a979de9f70637adf5a19b20880af73816aea9516ae7d19b6157e11e', extraInside: 0 },
  { map: 114, index: 1, sequence: 2, frame: 0, origin: { x: -1, y: 139 }, pixels: 15, frameSha256: 'a7cf2cf35dc7b2374b83d3635d58eb286115cc01250fad154a4bf0172fbfe078', outsideSha256: '2ba175a17a979de9f70637adf5a19b20880af73816aea9516ae7d19b6157e11e', extraInside: 803 },
  { map: 115, index: 0, sequence: 0, frame: 0, origin: { x: 43, y: 148 }, pixels: 45, frameSha256: 'f442f61e132dc0afb27fbd8e2be8ce59a1285225bf26892ea58475bf6845b987', outsideSha256: '6364baddb95b203384b0c5b1a3883815f840c4afa39484072cb4b17a0e1efd8d', extraInside: 0 },
];
const B380_APPROVED_MARGIN_PIXELS = B380_ROWS.map(r => r.pixels);
const B380_SHOW_RECT = { left: 17, top: 97, right: 223, bottom: 303 };
const root = resolve(import.meta.dirname, '..'), result = await runVisibilityAudit(root, { measureSource: false });
const m = await loadRoomModules(root), corpus = readVisibilityCorpus(root, m), vmCorpus = readVmCorpus(root, m);
const host = extractRoomHost(readFileSync(resolve(root, 'src/app.js'), 'utf8'));
// Rendered-pixel B380 checker: loads the complete shipped frame for each
// declared row through the production asset/part path (loadManifest,
// singleImage/groupChildren, sprites.directionParts, Renderer.loadImage,
// Renderer.paintMap with the world placement), hashes the RGB565
// room-layer framebuffer against the independent native composite in
// B380_ROWS, and derives the native outside list with an unclipped manual
// blit of the same loaded canvases (independent paint, no paintMap clip).
// The same render runs against the controls below and must reject them.
const manifestJson = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8'));
const b380Manifest = loadManifest(manifestJson, { base: '/' });
const mapsById = new Map(m.mapsJson.maps.map(mp => [mp.id, mp]));
const b380Sprites = m.spriteModule.loadSprites(m.spritesJson);
function rgb565Buffer(lcd) {
  const { data } = lcd.getContext('2d').getImageData(0, 0, 240, 400);
  const pixels = Buffer.alloc(240 * 400 * 2);
  for (let n = 0; n < data.length; n += 4) {
    const r = data[n] >> 3, g = data[n + 1] >> 2, b = data[n + 2] >> 3;
    pixels.writeUInt16LE((r << 11) | (g << 5) | b, n / 2);
  }
  return pixels;
}
function rgb565Diff(actual, expected) {
  let inside = 0, outside = 0, firstInside = null;
  for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
    const off = (y * 240 + x) * 2;
    if (actual.readUInt16LE(off) === expected.readUInt16LE(off)) continue;
    if (x >= 17 && x < 223 && y >= 97 && y < 303) {
      inside++;
      if (!firstInside) firstInside = { x, y, actual: actual.readUInt16LE(off), expected: expected.readUInt16LE(off) };
    } else outside++;
  }
  return { inside, outside, firstInside };
}
function outsideLitCount(buffer) {
  let lit = 0;
  for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
    if (x >= 17 && x < 223 && y >= 97 && y < 303) continue;
    if (buffer.readUInt16LE((y * 240 + x) * 2)) lit++;
  }
  return lit;
}
async function b380Assets(env) {
  const staging = new Renderer(env.createCanvas(240, 400));
  const assets = [];
  for (const declared of B380_ROWS) {
    const map = mapsById.get(declared.map);
    assert.ok(map, `map ${declared.map}`);
    const spot = map.sprites[declared.index];
    assert.ok(spot, `sprite ${declared.map}/${declared.index}`);
    assert.ok(Number.isInteger(spot.resourceId), 'resource id');
    const id = String(spot.resourceId).padStart(2, '0');
    const entry = b380Sprites.get(`os/_SPR_ANI_${id}`);
    assert.ok(entry, `sprite definition ${id}`);
    const parts = m.spriteModule.directionParts(entry, declared.sequence, declared.frame, 1);
    const bgRef = singleImage(b380Manifest, `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
    const background = await staging.loadImage(bgRef.src, bgRef.format);
    assert.deepEqual([background.width, background.height], [206, 206], `background size for map ${declared.map}`);
    const images = await Promise.all(groupChildren(b380Manifest, `o/_IMG_ANI_${id}`)
      .map(ref => staging.loadImage(ref.src, ref.format, { discardGamma: true })));
    assets.push({ declared, x: spot.x, y: spot.y, parts, background, images });
  }
  return assets;
}
function b380RenderAll(env, RendererClass, assets) {
  const rows = [];
  for (const asset of assets) {
    const lcd = env.createCanvas(240, 400);
    const renderer = new RendererClass(lcd);
    renderer.clear();
    renderer.paintMap(viewportGeometry(206, 206), asset.background, [asset.images],
      [{ x: asset.x, y: asset.y, parts: asset.parts }], []);
    const buffer = rgb565Buffer(lcd);
    rows.push({ declared: asset.declared, asset, buffer,
      sha256: createHash('sha256').update(buffer).digest('hex'), outsideLit: outsideLitCount(buffer) });
  }
  return rows;
}
function b380ManualOutside(env, assets) {
  const rows = [];
  for (const asset of assets) {
    const lcd = env.createCanvas(240, 400);
    const ctx = lcd.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 240, 400);
    ctx.drawImage(asset.background, 17, 97);
    for (const part of asset.parts) ctx.drawImage(asset.images[part.image], 17 + asset.x + part.x, 97 + asset.y + part.y);
    const { data } = ctx.getImageData(0, 0, 240, 400);
    const list = [];
    for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
      const n = (y * 240 + x) * 4;
      const word = ((data[n] >> 3) << 11) | ((data[n + 1] >> 2) << 5) | (data[n + 2] >> 3);
      if (word === 0) continue;
      if (x >= 17 && x < 223 && y >= 97 && y < 303) continue;
      list.push([x, y, word]);
    }
    rows.push({ declared: asset.declared, list,
      sha256: createHash('sha256').update(JSON.stringify(list)).digest('hex') });
  }
  return rows;
}

test('unsealed visibility audit is incomplete and never a complete pack certificate', () => {
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true); assert.equal(result.raw_inputs_unchanged, true);
  assert.equal(result.reviewed_native.length, 20);
  assert.ok(result.not_checked.some(s => /indirect\/external/.test(s)));
  assert.ok(result.not_checked.some(s => /Special GM/.test(s)));
});
test('same root cannot reuse cached modules for another audit', async () => {
  await assert.rejects(runVisibilityAudit(root), /fresh process.*ESM/);
});
test('context proof binds ELF, calloc relocation, all 34 direct callers and the initialized clip', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  const proof = readVisibilityContract(bytes); assert.equal(proof.context_calls.length, 34);
  assert.deepEqual([...new Set(proof.context_calls.map(c => c.selector))].sort(), [1, 2, 3]);
  assert.deepEqual(proof.initialized_clip, { left: 0, top: 0, right: 2147483647, bottom: 2147483647 });
  bytes[500] ^= 1; assert.throws(() => readVisibilityContract(bytes), /Unreviewed native binary/);
});

const direction = (a = [127], b = [127], parts = []) => [...a, ...b, parts.length, ...parts.flat()];
const frame = a => [...direction(a, [99, 88, 77, 66]), ...direction([111, 112, 113, 114]), ...direction(), ...direction()];
test('collision loader is last PRESENT direction-1 A box, not first/current/B/other direction', () => {
  const raw = Buffer.from([0, 2, 3, ...frame([1, 2, 126, 127]), ...frame([248, 247, 129, 127]), ...frame(), 0]);
  const got = parseNativeCollision(raw);
  assert.deepEqual(got.collisions, [{ x: -8, y: -9, w: -126, h: -128, last_frame: 1 }, { x: 0, y: 0, w: 0, h: 0, last_frame: null }]);
  assert.equal(got.parsed.sequences[0].frames.length, 3); assert.equal(got.parsed.sequences[1].frameCount, 0);
});
test('width/height increment is truncated to a signed byte and absent-only sequences remain calloc zero', () => {
  const wrap = parseNativeCollision(Buffer.from([0, 1, 1, ...frame([255, 254, 127, 255])]));
  assert.deepEqual(wrap.collisions[0], { x: -1, y: -2, w: -128, h: 0, last_frame: 0 });
  assert.deepEqual(parseNativeCollision(Buffer.from([0, 1, 1, ...frame()])).collisions[0], { x: 0, y: 0, w: 0, h: 0, last_frame: null });
});
test('collision parser rejects truncated and trailing bytes and negative signed header fields', () => {
  for (const raw of [[], [0], [128], [0, 128], [0, 1], [0, 1, 1, 127]]) assert.throws(() => parseNativeCollision(Buffer.from(raw)));
  assert.throws(() => parseNativeCollision(Buffer.from([0, 0, 0])), /exact EOF/);
});
test('108 original definitions and paired image groups are independently bound to pinned raw digests', () => {
  assert.equal(corpus.sprites.size, 108); assert.equal(corpus.art.size, 108); assert.equal(corpus.pins.length, 216);
  assert.equal(result.summary.maps, 71); assert.equal(result.summary.placement_sequence_combinations, 374);
  assert.equal(corpus.sprites.get(0).collisions[0].x, -7);
  assert.equal(corpus.sprites.get(0).collisions[0].w, 12);
  const changed = { ...m, spritesJson: structuredClone(m.spritesJson) };
  changed.spritesJson.sprites.find(d => d.name === 'os/_SPR_ANI_00').parsed.sequences[0].frames[0].directions[0].collisionA.width++;
  assert.throws(() => readVisibilityCorpus(root, changed));
});
test('normal u16 and GM u32 image-group headers keep exact child order and reject truncation', () => {
  assert.equal(readImageGroup(Buffer.from([1, 0, 1, 0, 0, 0, 42]), 2)[0].bytes[0], 42);
  assert.equal(readImageGroup(Buffer.from([1, 0, 0, 0, 1, 0, 0, 0, 43]), 4)[0].bytes[0], 43);
  assert.throws(() => readImageGroup(Buffer.from([1, 0, 9, 0, 0, 0, 42]), 2), /Truncated/);
  assert.throws(() => readImageGroup(Buffer.from([0, 0, 0]), 2), /exact EOF/);
});
test('culling preserves native double-position sums rather than substituting normal AABB geometry', () => {
  assert.deepEqual(nativeSpriteCullBox({ x: 5, y: 6 }, { x: -8, y: -9, w: 127, h: 0 }), { left: 2, top: 3, right: 129, bottom: 3 });
  assert.throws(() => nativeSpriteCullBox({ x: 32768, y: 0 }, { x: 0, y: 0, w: 0, h: 0 }), /Signed16/);
  assert.throws(() => nativeSpriteCullBox({ x: 0, y: 0 }, { x: 0, y: 0, w: 128, h: 0 }), /Signed8/);
});
test('signed-byte size bound proves every valid box draws for shipped show dimensions', () => {
  assert.deepEqual(result.culling.minimum_show, { w: 174, h: 176 }); assert.equal(result.culling.signed8_bound_always_draws, true);
  assert.equal(signedByteCullAlwaysDraws({ w: 127, h: 127 }), true);
  assert.equal(signedByteCullAlwaysDraws({ w: 126, h: 127 }), false);
  assert.throws(() => signedByteCullAlwaysDraws({ w: 0, h: 127 }));
  const v = { x: 50, y: 60, w: 127, h: 127 };
  for (let w = -128; w <= 127; w++) for (let h = -128; h <= 127; h++)
    for (const [left, top] of [[49, 59], [49, 60], [50, 59], [-100000, 100000]])
      assert.equal(nativeCullDraw({ left, top, right: left + w, bottom: top + h }, v), true);
});
test('culling census covers all 4141 legal camera predicates and exposes empty-sequence exclusions', () => {
  assert.equal(result.culling.camera_predicates, 4141); assert.equal(result.culling.native_skips, 0);
  assert.equal(result.culling.request_and_advance_differences, 0); assert.equal(result.culling.empty_sequences_not_compared.length, 6);
  assert.equal(result.culling.sprite_position_write_sites, 0);
  assert.equal(result.culling.original_position_write_sites.length, 5);
  assert.ok(result.culling.original_position_write_sites.every(s => s.operands[0] === 4));
});
test('a non-shipped small-view/collision control detects missing culling instead of always passing', () => {
  const sample = structuredClone(m.mapsJson.maps.find(map => map.sprites.some(s => s.resourceId === 0)));
  sample.sprites = [{ resourceId: 0, x: 0, y: 0, eventId: null }]; sample.spriteResources = [0];
  const changed = { ...m, mapsJson: { ...m.mapsJson, maps: [sample] }, originalContext: { ...m.originalContext,
    imageDimensions: { ...m.originalContext.imageDimensions, [sample.imageId]: { w: 40, h: 40 } } } };
  const sprites = new Map(corpus.sprites), def = structuredClone(sprites.get(0));
  def.collisions = def.collisions.map(() => ({ x: -8, y: -9, w: 100, h: 100, last_frame: 0 })); sprites.set(0, def);
  const bad = censusCulling(changed, host, { ...corpus, sprites }, vmCorpus);
  assert.ok(bad.request_and_advance_differences > 0); assert.equal(bad.signed8_bound_always_draws, false);
});

function pngChunk(type, bytes) {
  const head = Buffer.alloc(8), tail = Buffer.alloc(4); head.writeUInt32BE(bytes.length); head.write(type, 4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), bytes]))); return Buffer.concat([head, bytes, tail]);
}
function png(width, height, color, raw, palette = null, extra = []) {
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = color;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), pngChunk('IHDR', header),
    ...(palette ? [pngChunk('PLTE', Buffer.from(palette))] : []), ...extra, pngChunk('IDAT', deflateSync(Buffer.from(raw))), pngChunk('IEND', Buffer.alloc(0))]);
}
test('palette PNG ignores tRNS, keeps black opaque and keys RGB565-quantized magenta', () => {
  const bytes = png(3, 1, 3, [0, 0, 1, 2], [0, 0, 0, 255, 0, 255, 248, 3, 248], [pngChunk('tRNS', Buffer.from([0, 255, 255]))]);
  const { rgba } = decodeVisibilityPng(bytes, 'png'); assert.deepEqual([rgba[3], rgba[7], rgba[11]], [255, 0, 0]);
});
test('all five PNG filters decode to the same native RGBA source values', () => {
  const row = [10, 20, 30, 40, 50, 60, 70, 80];
  for (let filter = 0; filter <= 4; filter++) {
    const encoded = row.map((v, i) => { const a = i >= 4 ? row[i - 4] : 0; return (v - (filter === 1 || filter === 4 ? a : filter === 3 ? a >> 1 : 0) + 256) & 255; });
    const decoded = decodeVisibilityPng(png(2, 1, 6, [filter, ...encoded]), 'rgb565-indexed');
    assert.deepEqual([...decoded.rgba], row);
  }
});
test('PNG previous-row Up/Average/Paeth predictors reconstruct known two-row palette indices', () => {
  const palette = Array.from({ length: 32 }, (_, i) => [i * 3, i * 2, i]).flat();
  // Known encoded rows include Paeth choosing above, left and upper-left.
  for (const [filter, encoded, indices] of [[2, [5, 254, 255], [15, 18, 29]], [3, [10, 1, 5], [15, 18, 29]],
    [4, [5, 254, 255], [15, 18, 29]], [4, [5, 245, 9], [15, 9, 29]], [4, [15, 4, 255], [25, 29, 29]]]) {
    const got = decodeVisibilityPng(png(3, 2, 3, [0, 10, 20, 30, filter, ...encoded], palette), 'png');
    assert.deepEqual([...got.rgba.slice(12)], indices.flatMap(i => [i * 3, i * 2, i, 255]));
  }
});
test('PNG bounds, CRC, palette index, filter, EOF and format corruption fail closed', () => {
  const good = png(1, 1, 3, [0, 0], [10, 20, 30]);
  assert.throws(() => decodeVisibilityPng(good.subarray(0, good.length - 1), 'png'));
  const crcBad = Buffer.from(good); crcBad[20] ^= 1; assert.throws(() => decodeVisibilityPng(crcBad, 'png'), /CRC/);
  assert.throws(() => decodeVisibilityPng(png(1, 1, 3, [0, 1], [10, 20, 30]), 'png'), /palette index/);
  assert.throws(() => decodeVisibilityPng(png(1, 1, 3, [5, 0], [10, 20, 30]), 'png'), /filter/);
  assert.throws(() => decodeVisibilityPng(Buffer.concat([good, Buffer.from([0])]), 'png'));
  assert.throws(() => decodeVisibilityPng(good, 'made-up'), /format/);
});
test('overhang census distinguishes LCD rejection, black margin, special path and normal source pixels', () => {
  assert.equal(result.margins.direction1_frames, 414); assert.equal(result.margins.direction1_parts, 233);
  assert.equal(result.margins.rows.length, 15);
  const black = result.margins.rows.find(r => r.map === 27); assert.equal(black.opaque_pixels, 11); assert.equal(black.colored_pixels, 0);
  assert.ok(result.margins.rows.filter(r => r.map === 32).every(r => r.unmasked_inner_margin_pixels === 0));
  assert.equal(result.margins.rows.filter(r => r.special_GM_path).length, 1);
  assert.equal(result.clip_controls.length, B380_APPROVED_MARGIN_PIXELS.length);
  assert.deepEqual(result.clip_controls.map(r => r.native_inner_margin_pixels), B380_APPROVED_MARGIN_PIXELS);
  assert.ok(result.clip_controls.every(r => r.web_clipped_pixels === r.native_inner_margin_pixels));
  assert.ok(result.clip_controls.every(r => JSON.stringify(r.recorded_clip) === JSON.stringify(B380_SHOW_RECT)),
    'production records the exact room-rect clip (B380 declaration)');
  // Tool-internal legacy rows only flip nativeLcdClip, which the B380 sprite
  // path no longer reads; they are reported for completeness, not used as
  // the negative control (the 1px-inside control below is).
  assert.ok(result.legacy_negative_control.rows.every(r => r.web_clipped_pixels === r.native_inner_margin_pixels));
});
test('clip boundary is inclusive at left/top and exclusive at right/bottom', () => {
  const c = { left: 17, top: 97, right: 223, bottom: 303 };
  assert.equal(clipAdmits(c, 17, 97), true); assert.equal(clipAdmits(c, 222, 302), true);
  for (const [x, y] of [[16, 99], [223, 100], [53, 303]]) assert.equal(clipAdmits(c, x, y), false);
});

test('geometry recorder executes actual native HUD writes and does not pretend synthetic readback is pixel parity', async () => {
  const ref = image => ({ url: image.src, format: image.format });
  const scene = { screen: 'scene', map: null, hud: { outer: false, bottom: 'full', textRight: null,
    ui: m.assets.groupChildren(m.manifest, 'p/_IMG_G_UI').map(ref),
    touch: ref(m.assets.singleImage(m.manifest, 'c/RPT_Touch')) } };
  const labels = [[73, 386, 9, 12], [94, 386, 10, 12], [115, 386, 10, 12], [137, 386, 8, 12], [157, 386, 10, 12]];
  // Pack1 LBack/center/RBack are DM_FillRectAlphaRGB black150 (2134a845): each rounded backing row is one actual
  // putImageData write (left, center, right panels, in drawing order) before the five center-strip label clips.
  const backing = [...leftBackingRows(), ...centerBackingRows(), ...rightBackingRows()].map(r => [r.x, r.y, r.w, r.h]);
  const expected = [...backing, ...labels];
  class ClippedHud extends m.renderer.Renderer {
    paintHudFullBottom(...args) {
      this.ctx.save(); this.ctx.beginPath(); this.ctx.rect(0, 0, 1, 1); this.ctx.clip();
      try { return super.paintHudFullBottom(...args); } finally { this.ctx.restore(); }
    }
  }
  const paint = await recordVisibilityPaint({ ...m, renderer: { ...m.renderer, Renderer: ClippedHud } }, scene);
  const writes = paint.ops.filter(o => o.op === 'pixelWrite');
  assert.deepEqual(writes.map(o => o.args), expected);
  assert.ok(writes.every(o => o.raster === 'synthetic-opaque-readback'));
  assert.ok(writes.every(o => JSON.stringify(o.clip) === JSON.stringify({ left: 0, top: 0, right: 240, bottom: 400 })),
    'actual putImageData writes ignore even an explicitly active narrow Canvas clip');
  assert.match(paint.raster_scope, /Geometry only.*synthetic/);
  class DroppedHud extends m.renderer.Renderer { drawNativeScreenImageClip() {} }
  const dropped = await recordVisibilityPaint({ ...m, renderer: { ...m.renderer, Renderer: DroppedHud } }, scene);
  assert.deepEqual(dropped.ops.filter(o => o.op === 'pixelWrite').map(o => o.args), backing,
    'a missing production helper cannot be supplied by the recorder: only the native backing writes remain, no label clips');
  assert.notDeepEqual(dropped.ops.filter(o => o.op === 'pixelWrite').map(o => o.args), expected);
});
test('Approved B380 delta is exact; a 1px-inside clip is detected beyond it', async () => {
  // The old LegacyClip only set nativeLcdClip:false, which the B380 sprite
  // path no longer reads (renderer.js clips every placed sprite to the show
  // rect), so it produced identical pixels and could not prove the audit
  // detects a non-approved clip. This control really narrows the clip 1px
  // inside the show rect via an extra Canvas clip around paintMap.
  class InsideClip extends m.renderer.Renderer {
    paintMap(geometry, background, images, sprites, markers, options) {
      const showX = geometry.mapW >= VIEWPORT.w ? VIEWPORT.x : VIEWPORT.x + ((VIEWPORT.w - geometry.displayedW) >> 1);
      const showY = geometry.mapH >= VIEWPORT.h ? VIEWPORT.y : VIEWPORT.y + ((VIEWPORT.h - geometry.displayedH) >> 1);
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.rect(showX + 1, showY + 1, geometry.displayedW - 2, geometry.displayedH - 2);
      this.ctx.clip();
      try { return super.paintMap(geometry, background, images, sprites, markers, options); }
      finally { this.ctx.restore(); }
    }
  }
  const inside = { ...m, renderer: { ...m.renderer, Renderer: InsideClip } };
  const rows = await replayClipRows(root, inside, host, result.margins);
  assert.equal(rows.length, B380_APPROVED_MARGIN_PIXELS.length);
  assert.deepEqual(rows.map(r => r.native_inner_margin_pixels), B380_APPROVED_MARGIN_PIXELS);
  // Narrowing does not change the outside-room margin count...
  assert.ok(rows.every(r => r.web_clipped_pixels === r.native_inner_margin_pixels));
  // ...but the recorded geometry moves 1px inside on every side, which the
  // audit records exactly. The next test measures the actual rendered
  // in-room loss this causes; rectangle-area arithmetic is not used.
  const narrowed = { left: 18, top: 98, right: 222, bottom: 302 };
  assert.ok(rows.every(r => JSON.stringify(r.recorded_clip) === JSON.stringify(narrowed)),
    '1px-inside control is recorded as a different clip');
  assert.ok(rows.every(r => JSON.stringify(r.recorded_clip) !== JSON.stringify(B380_SHOW_RECT)),
    'control differs from the approved production clip');
  const entry = await replayOriginalMap20(root, inside, host, result.margins, corpus);
  assert.equal(entry.web_clipped_pixels, B380_APPROVED_MARGIN_PIXELS[5]);
  assert.equal(entry.native_inner_margin_pixels, B380_APPROVED_MARGIN_PIXELS[5]);
});
test('Approved B380 delta matches actual rendered pixels inside and outside the room', async () => {
  // Native rule: drawMap 0x4f870 bounds the background to the 206x206 show
  // rect, while placed sprites use only the LCD clip (MC_grpInitContext
  // 0x60420 leaves clip (0,0)-(0x7fffffff)). SS_DrawSpriteColl 0x5cf40 loops
  // over every part of the frame (count at 0x5d098, bl at 0x5d10c, loop at
  // 0x5d120), so the port renders the complete shipped frame: every part in
  // order through the production asset/part path. Pack 1 clips exactly the
  // 11 declared outside-room pixels; inside the room every pixel must equal
  // the independent native composite (frameSha256 above), and the
  // unclipped manual blit must reproduce the declared outside list
  // (outsideSha256). Geometry counts alone accept a dropped part, so the
  // check below renders real pixels and a dropped-part control must fail.
  class InsideClipPixels extends Renderer {
    paintMap(geometry, background, images, sprites, markers, options) {
      const showX = geometry.mapW >= VIEWPORT.w ? VIEWPORT.x : VIEWPORT.x + ((VIEWPORT.w - geometry.displayedW) >> 1);
      const showY = geometry.mapH >= VIEWPORT.h ? VIEWPORT.y : VIEWPORT.y + ((VIEWPORT.h - geometry.displayedH) >> 1);
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.rect(showX + 1, showY + 1, geometry.displayedW - 2, geometry.displayedH - 2);
      this.ctx.clip();
      try { return super.paintMap(geometry, background, images, sprites, markers, options); }
      finally { this.ctx.restore(); }
    }
  }
  class BackgroundInsideClip extends Renderer {
    paintMap(geometry, background, images, sprites, markers, options) {
      const drawImage = this.ctx.drawImage;
      this.ctx.drawImage = (source, ...args) => {
        if (source !== background) return drawImage.call(this.ctx, source, ...args);
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.rect(18, 98, 204, 204);
        this.ctx.clip();
        try { return drawImage.call(this.ctx, source, ...args); }
        finally { this.ctx.restore(); }
      };
      try { return super.paintMap(geometry, background, images, sprites, markers, options); }
      finally { this.ctx.drawImage = drawImage; }
    }
  }
  class InvisibleSprites extends Renderer {
    drawSpriteParts(images, parts, x, y, _alpha, ...flags) {
      return super.drawSpriteParts(images, parts, x, y, 0, ...flags);
    }
  }
  class TruncatedPlacedParts extends Renderer {
    drawSpriteParts(images, parts, x, y, alpha, ...flags) {
      return super.drawSpriteParts(images, parts.slice(0, 1), x, y, alpha, ...flags);
    }
  }
  const env = createSoftwareCanvas(root);
  try {
    const assets = await b380Assets(env);
    assert.equal(assets.length, B380_ROWS.length);
    const production = b380RenderAll(env, Renderer, assets);
    const outside = b380ManualOutside(env, assets);
    const wordAt = (buffer, x, y) => buffer.readUInt16LE((y * 240 + x) * 2);
    for (let i = 0; i < production.length; i++) {
      const row = production[i], manual = outside[i], declared = row.declared;
      const label = `map ${declared.map}/${declared.index}/${declared.sequence}`;
      const margin = result.margins.rows.find(r => r.map === declared.map && r.index === declared.index
        && r.sequence === declared.sequence && r.frame === declared.frame);
      assert.ok(margin, `margin row for ${label}`);
      assert.deepEqual(margin.origin, declared.origin, `origin for ${declared.map}/${declared.index} matches B380 declaration`);
      assert.equal(margin.unmasked_inner_margin_pixels, declared.pixels, `audit margin for ${label}`);
      assert.equal(manual.list.length, declared.pixels, `native outside-room pixels for ${label} match declaration`);
      assert.equal(manual.sha256, declared.outsideSha256, `native outside digest for ${label} matches B380_ROWS`);
      assert.equal(row.sha256, declared.frameSha256, `approved framebuffer ${declared.map}/${declared.index}/${declared.sequence} must match`);
      assert.equal(row.outsideLit, 0, `port outside-room pixels are exactly the declared delta for ${label}`);
    }
    // The dropped-part control must lose these exact in-room pixels while
    // the outside delta stays identical.
    const truncated = b380RenderAll(env, TruncatedPlacedParts, assets);
    const map21 = production.find(row => row.declared.map === 21 && row.declared.sequence === 1);
    const map21Cut = truncated.find(row => row.declared.map === 21 && row.declared.sequence === 1);
    assert.equal(wordAt(map21.buffer, 35, 217), 27501, 'map 21 second-part pixel (35,217) keeps native RGB565 0x6b6d');
    assert.equal(wordAt(map21Cut.buffer, 35, 217), 8875, 'truncated map 21 loses the second part at (35,217)');
    const map114 = production.find(row => row.declared.map === 114 && row.declared.sequence === 2);
    const map114Cut = truncated.find(row => row.declared.map === 114 && row.declared.sequence === 2);
    assert.equal(wordAt(map114.buffer, 44, 219), 8454, 'map 114 second-part pixel (44,219) keeps native RGB565');
    assert.equal(wordAt(map114Cut.buffer, 44, 219), 0, 'truncated map 114 loses the second part at (44,219)');
    // The same checker must reject each control: all differ inside the room
    // while the outside-room delta stays unchanged. The dropped-part control
    // differs only on multi-part frames.
    for (const [name, mutant] of [['1px-inside clip', b380RenderAll(env, InsideClipPixels, assets)],
      ['background-only clip', b380RenderAll(env, BackgroundInsideClip, assets)],
      ['invisible sprite', b380RenderAll(env, InvisibleSprites, assets)],
      ['dropped parts', truncated]]) {
      for (let i = 0; i < production.length; i++) {
        const diff = rgb565Diff(mutant[i].buffer, production[i].buffer);
        const label = `map ${production[i].declared.map}/${production[i].declared.index}/${production[i].declared.sequence}`;
        if (name === 'dropped parts') {
          assert.equal(diff.inside, production[i].declared.extraInside, `${name} in-room loss for ${label}`);
        } else {
          assert.ok(diff.inside > 0, `${name} changes in-room pixels for ${label}`);
        }
        assert.equal(diff.outside, 0, `${name} keeps the outside delta for ${label}`);
      }
    }
  } finally { env.restore(); }
});
test('actual map20 entry reaches the original seq0 part with real HUD and no supplied motion change', () => {
  const e = result.original_entry; assert.equal(e.map, 20); assert.equal(e.entry_steps, 32); assert.equal(e.sequence, 0);
  // B380 declaration: map20 seq0 margin is B380_APPROVED_MARGIN_PIXELS[5].
  assert.equal(e.native_inner_margin_pixels, B380_APPROVED_MARGIN_PIXELS[5]);
  assert.equal(e.web_clipped_pixels, B380_APPROVED_MARGIN_PIXELS[5]);
  assert.equal(e.later_web_draw_bounds_cover_pixels, 0); assert.equal(e.native_later_placed_any_frame_bounds_cover_pixels, 0);
  assert.deepEqual(e.hud, { outer: true, bottom: 'full' }); assert.deepEqual(e.draw_xy, [53, 245]);
  assert.ok(e.examples.every(p => p.y === 303)); assert.match(e.scope, /not new-game/);
});
test('classification does not call absent culling a shipped bug or eleven clipping rows eleven causes', () => {
  assert.equal(result.candidates[0].classification, 'SHIPPED_SPRITE_CULL_ALWAYS_ADMITS_VALID_BOXES');
  assert.equal(result.candidates[0].cause, null); assert.equal(result.candidates[1].cause, 'P1-SHOW-RECT-CLIP');
  assert.throws(() => classifyVisibility({}), /Missing evidence/);
  assert.equal(classifyVisibility({ ...result.summary, cull_differences: 1 })[0].classification, 'REVIEW_REQUIRED');
  assert.equal(classifyVisibility({ ...result.summary, minimum_show_width: 100 })[0].classification, 'REVIEW_REQUIRED');
  // B380 declaration: the rest clip differs from native by exactly the
  // declared outside-room delta (B380_APPROVED_MARGIN_PIXELS).
  assert.equal(result.candidates[1].classification, 'DIFFERENCE_IN_INITIALIZED_NORMAL_IMAGE_PATH');
  assert.equal(classifyVisibility({ ...result.summary, legacy_clip_differences: 0, clip_control_differences: 0, original_entry_clipped_pixels: 0, legacy_entry_clipped_pixels: 0 })[1].classification, 'REVIEW_REQUIRED'); // zeroing both clip counters restores the no-difference branch.
});
test('CLI preserves existing evidence and rejects duplicate unknown and missing arguments', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-room-visibility-fast-audit.mjs'), path = resolve(root, 'package.json'), before = readFileSync(path);
  for (const args of [['--output', path], ['--root'], ['--unknown', '.'], ['--root', '.', '--root', '.']]) {
    const run = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(run.status, 2); assert.match(run.stderr, /Refusing to overwrite|Usage/);
  }
  assert.deepEqual(readFileSync(path), before);
});
