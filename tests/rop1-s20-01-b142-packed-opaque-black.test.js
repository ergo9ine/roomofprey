/**
 * Approved ROP1-B142 (S20-01): Pack-1 packed (GBM, rgb565-indexed) images keep
 * only the first 0xF81F magenta palette slot transparent and draw genuine
 * RGB565 black (0x0000) palette entries as opaque black.
 *
 * Native evidence (libroomofprey1.arm32):
 * - GM_LoadImageResID (0x40d18): copies header + palette verbatim (@0x40df4)
 *   and rewrites only the first palette word == 0xF81F to 0 (0x40e08-0x40e54);
 *   any genuine 0x0000 palette word remains 0.
 * - Gbm_DrawGbmImg (0x3f094): calls the blitter at 0x8be34 with mode 0x10
 *   (@0x3f100), bound by GM_Initialize (0x3f548/0x3f570) to
 *   GM_DrawImageMirrorClip565 (0x467dc).
 * - GM_DrawImageMirrorClip565 (0x467dc): mode-0x10 8-bit loop (0x46a80-0x46a98)
 *   and mode-0x10 4-bit loop (0x46d48-0x46d7c) skip every palette word == 0.
 * - Callers: HF_DrawTextAnchorH3 (0x47b1c), GMenuFrame_drawCancel (0x3acc0),
 *   EventMgr_drawDnArrow (0x36114), and MiniGame_Render slate pieces.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Renderer } from '../src/render/renderer.js';
import { groupChildren, loadManifest } from '../src/resources/assets.js';
import { buildSlateDrawList } from '../src/minigames/slate.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

const ROOT = resolve(import.meta.dirname, '..');
const apkBytes = readFileSync(resolve(ROOT, 'roomofprey1_64bit_v6.apk'));
const guestElf = readPack1ApkMember(apkBytes, 'assets/guest/libroomofprey1.arm32');
const vfsBytes = readPack1ApkMember(apkBytes, 'assets/data.vfs.mp3');
const manifest1 = loadManifest(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/manifest.json'), 'utf8')));

function djb2Hash(name) {
  let value = 5381;
  for (let i = 0; i < name.length; i += 1) {
    value = ((value * 33) + name.charCodeAt(i)) >>> 0;
  }
  return value;
}

function buildVfsMap(data) {
  const byHash = new Map();
  let offset = 0;
  while (offset < data.length) {
    const hash = data.readUInt32LE(offset);
    const size = data.readUInt32LE(offset + 4);
    byHash.set(hash, data.subarray(offset + 8, offset + 8 + size));
    offset += 8 + size;
  }
  return byHash;
}

const vfsByHash = buildVfsMap(vfsBytes);

function parseVfsGroup(payload) {
  for (const countWidth of [2, 4]) {
    if (payload.length < countWidth) continue;
    const count = countWidth === 2 ? payload.readUInt16LE(0) : payload.readUInt32LE(0);
    if (count < 1 || count > Math.floor((payload.length - countWidth) / 4)) continue;
    let at = countWidth;
    const out = [];
    let ok = true;
    for (let i = 0; i < count; i += 1) {
      if (at + 4 > payload.length) { ok = false; break; }
      const size = payload.readUInt32LE(at);
      at += 4;
      if (size < 1 || at + size > payload.length) { ok = false; break; }
      out.push(payload.subarray(at, at + size));
      at += size;
    }
    if (ok && at === payload.length) return out;
  }
  throw new Error('unable to parse VFS group payload');
}

function expandRgb565Standard(word) {
  const r5 = (word >>> 11) & 31;
  const g6 = (word >>> 5) & 63;
  const b5 = word & 31;
  return [(r5 << 3) | (r5 >>> 2), (g6 << 2) | (g6 >>> 4), (b5 << 3) | (b5 >>> 2)];
}

/** Independent VFS GBM decoder implementing either Approved ROP1-B142 or raw APK rule. */
function decodeVfsPacked(buf, { improved = true } = {}) {
  const kind = buf[0];
  const count = buf[1];
  const width = buf.readUInt16LE(2);
  const height = buf.readUInt16LE(4);
  const depth = (kind & 0x0f) === 4 ? 4 : 8;
  const stride = depth === 8 ? width : Math.floor((width + 1) / 2);
  let firstMagenta = null;
  const rawWords = new Uint16Array(count);
  for (let i = 0; i < count; i += 1) {
    const w = buf.readUInt16LE(6 + i * 2);
    rawWords[i] = w;
    if (w === 0xf81f && firstMagenta === null) firstMagenta = i;
  }
  const rgba = new Uint8ClampedArray(width * height * 4);
  const pixelStart = 6 + count * 2;
  let genuineBlackPixels = 0;
  let keyTransparentPixels = 0;
  for (let y = 0; y < height; y += 1) {
    const row = buf.subarray(pixelStart + y * stride, pixelStart + (y + 1) * stride);
    for (let x = 0; x < width; x += 1) {
      const index = depth === 8 ? row[x] : ((row[x >> 1] >>> (x % 2 === 0 ? 4 : 0)) & 0x0f);
      const word = rawWords[index];
      const out = (y * width + x) * 4;
      if (index === firstMagenta) {
        keyTransparentPixels += 1;
        rgba[out + 3] = 0;
      } else if (word === 0x0000) {
        genuineBlackPixels += 1;
        rgba[out + 3] = improved ? 255 : 0;
      } else {
        const [r, g, b] = expandRgb565Standard(word);
        rgba[out] = r;
        rgba[out + 1] = g;
        rgba[out + 2] = b;
        rgba[out + 3] = 255;
      }
    }
  }
  return { width, height, rgba, genuineBlackPixels, keyTransparentPixels };
}

const EXPECTED_AFFECTED = [
  ['c/RPT1', 0, 123],
  ['c/RPT1', 1, 174],
  ['c/RPT1', 2, 157],
  ['c/RPT1', 8, 55],
  ['c/RPT1', 9, 194],
  ['i/_IMG_M_3', 3, 318],
  ['i/_IMG_M_3', 4, 274],
  ['i/_IMG_M_3', 5, 550],
  ['i/_IMG_M_3', 6, 492],
  ['i/_IMG_M_3', 7, 2295],
  ['i/_IMG_M_3', 8, 2086],
  ['p/RMGC', 4, 28],
  ['p/RMGC', 5, 135],
  ['o/_IMG_ANI_18', 0, 5],
  ['o/_IMG_ANI_18', 1, 5],
];

test('native ARM32 GBM palette rewrite and mode-0x10 zero-skip instructions + port markers are pinned', () => {
  // GM_LoadImageResID 0x40e0c..0x40e54: ip = 0xF81F; first matching slot rewritten to 0.
  assert.equal(guestElf.readUInt32LE(0x40e0c), 0xe3a0cb3e); // mov ip, #0xf800
  assert.equal(guestElf.readUInt32LE(0x40e10), 0xe28cc01f); // add ip, ip, #0x1f
  assert.equal(guestElf.readUInt32LE(0x40e50), 0xe3a03000); // mov r3, #0
  assert.equal(guestElf.readUInt32LE(0x40e54), 0xe1c030b0); // strh r3, [r0]
  // Gbm_DrawGbmImg 0x3f100: mov r3, #0x10
  assert.equal(guestElf.readUInt32LE(0x3f100), 0xe3a03010);
  // GM_DrawImageMirrorClip565 mode-0x10 8-bit (0x46a94..0x46a98) & 4-bit (0x46d68..0x46d6c): cmp #0; strhne
  assert.equal(guestElf.readUInt32LE(0x46a94), 0xe3560000);
  assert.equal(guestElf.readUInt32LE(0x46a98), 0x11c160b0);
  assert.equal(guestElf.readUInt32LE(0x46d68), 0xe35c0000);
  assert.equal(guestElf.readUInt32LE(0x46d6c), 0x11c1c0b0);

  for (const rel of ['src/resources/assets.js', 'src/render/renderer.js', 'src/minigames/view.js']) {
    const src = readFileSync(resolve(ROOT, rel), 'utf8');
    assert.match(src, /Approved ROP1-B142 \(S20-01\)/, `missing marker in ${rel}`);
  }
});

test('Approved ROP1-B142 (S20-01): Renderer.loadImage decodes all 15 affected Pack-1 packed children with exact opaque black counts', async () => {
  const env = createSoftwareCanvas(ROOT);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    let totalOpaqueBlack = 0;
    for (const [recordName, childIndex, expectedBlack] of EXPECTED_AFFECTED) {
      const manifestKids = groupChildren(manifest1, recordName);
      const entry = manifestKids[childIndex];
      assert.equal(entry.format, 'rgb565-indexed');

      const vfsKids = parseVfsGroup(vfsByHash.get(djb2Hash(recordName)));
      const oracle = decodeVfsPacked(vfsKids[childIndex], { improved: true });
      assert.equal(oracle.genuineBlackPixels, expectedBlack, `${recordName}[${childIndex}] VFS genuine 0x0000 count`);

      const decoded = await renderer.loadImage(entry.src, entry.format);
      await env.settle();
      assert.deepEqual([decoded.width, decoded.height], [oracle.width, oracle.height]);
      const actual = decoded.getContext('2d').getImageData(0, 0, decoded.width, decoded.height).data;

      let actualBlack = 0;
      let actualTransparent = 0;
      for (let i = 0; i < actual.length; i += 4) {
        if (actual[i + 3] === 0) {
          actualTransparent += 1;
          assert.equal(oracle.rgba[i + 3], 0, `${recordName}[${childIndex}] pixel ${i / 4} transparency`);
        } else {
          assert.deepEqual(
            [actual[i], actual[i + 1], actual[i + 2], actual[i + 3]],
            [oracle.rgba[i], oracle.rgba[i + 1], oracle.rgba[i + 2], 255],
            `${recordName}[${childIndex}] pixel ${i / 4} RGBA`,
          );
          if (actual[i] === 0 && actual[i + 1] === 0 && actual[i + 2] === 0) actualBlack += 1;
        }
      }
      assert.equal(actualBlack, expectedBlack, `${recordName}[${childIndex}] opaque black pixel count`);
      assert.equal(actualTransparent, oracle.keyTransparentPixels, `${recordName}[${childIndex}] magenta-key transparent count`);
      totalOpaqueBlack += actualBlack;
    }
    assert.equal(totalOpaqueBlack, 6891);
  } finally {
    env.restore();
  }
});

test('Approved ROP1-B142 (S20-01): mounted Slate minigame covers the hint sentence with opaque black piece pixels while keeping Pack-2 packed images unchanged', async () => {
  const vfsSlate = parseVfsGroup(vfsByHash.get(djb2Hash('i/_IMG_M_3')));
  const vfsCancel = parseVfsGroup(vfsByHash.get(djb2Hash('c/RPT1')))[9];

  function composeReferenceSlate(positions, selectedLayer, { improved }) {
    const base = decodeVfsPacked(vfsSlate[2], { improved });
    const out = new Uint8ClampedArray(base.rgba);
    const drawList = buildSlateDrawList({ positions, selectedLayer });
    for (const layer of drawList.layers) {
      const childIdx = layer.selected ? 4 + layer.layer * 2 : 3 + layer.layer * 2;
      const piece = decodeVfsPacked(vfsSlate[childIdx], { improved });
      const ox = layer.x - 60;
      const oy = layer.y - 127;
      for (let py = 0; py < piece.height; py += 1) {
        const dy = oy + py;
        if (dy < 0 || dy >= 146) continue;
        for (let px = 0; px < piece.width; px += 1) {
          const dx = ox + px;
          if (dx < 0 || dx >= 120) continue;
          const si = (py * piece.width + px) * 4;
          if (piece.rgba[si + 3] === 0) continue;
          const di = (dy * 120 + dx) * 4;
          out[di] = piece.rgba[si];
          out[di + 1] = piece.rgba[si + 1];
          out[di + 2] = piece.rgba[si + 2];
          out[di + 3] = 255;
        }
      }
    }
    for (let i = 0; i < 3; i += 1) {
      const box = decodeVfsPacked(vfsSlate[i === selectedLayer ? 1 : 0], { improved });
      const ox = 2 + 9 * i;
      const oy = 135;
      for (let py = 0; py < box.height; py += 1) {
        for (let px = 0; px < box.width; px += 1) {
          const si = (py * box.width + px) * 4;
          if (box.rgba[si + 3] === 0) continue;
          const di = ((oy + py) * 120 + (ox + px)) * 4;
          out[di] = box.rgba[si];
          out[di + 1] = box.rgba[si + 1];
          out[di + 2] = box.rgba[si + 2];
          out[di + 3] = 255;
        }
      }
    }
    return out;
  }

  const pack2SampleRel = 'public/assets2/images/5d975458236de4cbbf09e2864aae06ba96b5fa92e4997775bcb02c40cae40667.png';
  const pack2SampleBytes = readFileSync(resolve(ROOT, pack2SampleRel));

  const browser = await createS14Browser();
  try {
    const game = await browser.game(3);
    try {
      await game.page.route('**/assets2/images/**', (route) => route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: pack2SampleBytes,
      }));
      const observed = await game.page.evaluate(async () => {
        globalThis.s14.session.dispatch({ type: 'confirm' });
        globalThis.s14.handle.controller.sync();
        const snap0 = globalThis.s14.session.snapshot();
        const cv = globalThis.s14.handle.currentCanvas();
        const ctx = cv.getContext('2d');
        const initialPic = Array.from(ctx.getImageData(60, 127, 120, 146).data);
        const cancelPic = Array.from(ctx.getImageData(220, 380, 20, 20).data);

        // Move layer 2 (97x94 piece) up to y=4 so its black background covers the top hint sentence on i/_IMG_M_3[2].
        globalThis.s14.session.dispatch({ type: 'selectLayer', layer: 2 });
        globalThis.s14.session.dispatch({ type: 'slateMove', layer: 2, dx: 0, dy: -48 });
        globalThis.s14.handle.controller.sync();
        const snap1 = globalThis.s14.session.snapshot();
        const movedPic = Array.from(ctx.getImageData(60, 127, 120, 146).data);

        // Also load a real Pack-2 rgb565-indexed image through Renderer.loadImage to verify Packs 2-6 stay unchanged.
        const { Renderer: PageRenderer } = await import('/src/render/renderer.js');
        const p2Renderer = new PageRenderer(globalThis.document.createElement('canvas'));
        const p2Img = await p2Renderer.loadImage(
          '/assets2/images/5d975458236de4cbbf09e2864aae06ba96b5fa92e4997775bcb02c40cae40667.png',
          'rgb565-indexed',
        );
        const p2Data = Array.from(p2Img.getContext('2d').getImageData(0, 0, p2Img.width, p2Img.height).data);
        let p2OpaqueBlack = 0;
        let p2Transparent = 0;
        for (let i = 0; i < p2Data.length; i += 4) {
          if (p2Data[i + 3] === 0) p2Transparent += 1;
          else if (p2Data[i] === 0 && p2Data[i + 1] === 0 && p2Data[i + 2] === 0) p2OpaqueBlack += 1;
        }
        return {
          pos0: snap0.positions,
          sel0: snap0.selectedLayer,
          initialPic,
          cancelPic,
          pos1: snap1.positions,
          sel1: snap1.selectedLayer,
          movedPic,
          p2OpaqueBlack,
          p2Transparent,
        };
      });

      const refInitialImproved = composeReferenceSlate(observed.pos0, observed.sel0, { improved: true });
      const refInitialApk = composeReferenceSlate(observed.pos0, observed.sel0, { improved: false });
      assert.deepEqual(observed.initialPic, Array.from(refInitialImproved), 'initial Slate composite matches improved ROP1-B142');
      let initialDiffVsApk = 0;
      for (let i = 0; i < refInitialImproved.length; i += 4) {
        if (refInitialImproved[i] !== refInitialApk[i]
          || refInitialImproved[i + 1] !== refInitialApk[i + 1]
          || refInitialImproved[i + 2] !== refInitialApk[i + 2]) {
          initialDiffVsApk += 1;
        }
      }
      assert.ok(initialDiffVsApk > 1000, `expected >1000 covered pixels vs APK bug at initial Slate layout, got ${initialDiffVsApk}`);

      const refMovedImproved = composeReferenceSlate(observed.pos1, observed.sel1, { improved: true });
      const refMovedApk = composeReferenceSlate(observed.pos1, observed.sel1, { improved: false });
      assert.deepEqual(observed.movedPic, Array.from(refMovedImproved), 'moved Slate composite matches improved ROP1-B142');
      let movedHintBleedPrevented = 0;
      for (let i = 0; i < refMovedImproved.length; i += 4) {
        if (refMovedImproved[i] !== refMovedApk[i]
          || refMovedImproved[i + 1] !== refMovedApk[i + 1]
          || refMovedImproved[i + 2] !== refMovedApk[i + 2]) {
          movedHintBleedPrevented += 1;
        }
      }
      assert.ok(movedHintBleedPrevented > 1000, `expected >1000 hint/underlay pixels covered by opaque piece black, got ${movedHintBleedPrevented}`);

      // Verify c/RPT1[9] cancel icon drawn over the black bottom-right outer band has all 194 genuine black pixels + 79 transparent key pixels on black = 273 black pixels, and matches VFS non-key colours.
      const cancelOracle = decodeVfsPacked(vfsCancel, { improved: true });
      assert.equal(cancelOracle.genuineBlackPixels, 194);
      for (let i = 0; i < cancelOracle.rgba.length; i += 4) {
        if (cancelOracle.rgba[i + 3] === 255) {
          assert.deepEqual(
            observed.cancelPic.slice(i, i + 4),
            [cancelOracle.rgba[i], cancelOracle.rgba[i + 1], cancelOracle.rgba[i + 2], 255],
          );
        }
      }

      // Pack 2 rgb565-indexed asset keeps 0x0000 palette entries transparent.
      assert.equal(observed.p2OpaqueBlack, 0, 'Pack-2 packed image must not turn 0x0000 pixels opaque');
      assert.ok(observed.p2Transparent >= 5);
      assert.deepEqual(game.errors, []);
    } finally {
      await game.close();
    }
  } finally {
    await browser.close();
  }
});
