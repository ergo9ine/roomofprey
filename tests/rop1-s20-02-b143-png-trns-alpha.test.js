/**
 * Approved ROP1-B143 (S20-02): Pack-1 PNG images honour PNG tRNS alpha while
 * keeping the RGB565 0xF81F magenta colour key transparent; Packs 2-6 keep
 * their existing tRNS-stripping + 0xF81F colour-key rule unchanged.
 *
 * Native evidence (libroomofprey1.arm32):
 * - _Z21_knlGrpCreateImagePNGPiiii (0x633b8): looks up "tRNS" (@0x63600..0x63604,
 *   bl _knlPngGetChunk 0x600bc) and loops _knlPngGetByte (0x5fa74 @0x63610..0x63624)
 *   without storing any byte, building pixels solely from PLTE via
 *   MC_grpGetPixelFromRGB (0x603b8).
 * - DM_Initialize (0x34bb4): sets context colour key to
 *   MC_grpGetPixelFromRGB(255, 0, 255) == 0xF81F (@0x34c44..0x34c54).
 * - internalGrpCopyFrameBuffer (0x5f10c): skips only source pixel == [ctx+0x1c]
 *   (@0x5f3f0..0x5f3f8).
 * - Callers: MiniGame_Render (0x54f70/0x5512c, i/_IMG_M_0_01[2] wall base),
 *   TitleFrame_Render (0x5df40/0x5df5c/0x5e170/0x5e194, s/RMT[3,4] and s/RPA[0]),
 *   loadCommon (0x5bffc, p/RMKW[0,1]), loadEvtObj (0x3a65c, o/_IMG_ANI_39[2]).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Renderer } from '../src/render/renderer.js';
import { groupChildren, loadManifest, rgb565Of, stripPngTrns } from '../src/resources/assets.js';
import { paintNativeAlphaRect } from '../src/render/native-alpha.js';
import { WALL_CROP } from '../src/minigames/wall.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

const ROOT = resolve(import.meta.dirname, '..');
const apkBytes = readFileSync(resolve(ROOT, 'roomofprey1_64bit_v6.apk'));
const guestElf = readPack1ApkMember(apkBytes, 'assets/guest/libroomofprey1.arm32');
const manifest1 = loadManifest(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/manifest.json'), 'utf8')));

/**
 * The 7 drawn Pack-1 PNG children whose tRNS marks non-magenta pixels transparent:
 * [recordName, childIndex, expectedNonMagentaTrnsPixels].
 */
const AFFECTED_DRAWN_PNG_CHILDREN = [
  ['i/_IMG_M_0_01', 2, 12732],
  ['s/RMT', 3, 13544],
  ['s/RMT', 4, 21300],
  ['s/RPA', 0, 32],
  ['o/_IMG_ANI_39', 2, 15],
  ['p/RMKW', 0, 2],
  ['p/RMKW', 1, 2],
];

test('ROP1-B143 (S20-02): ELF pins _knlGrpCreateImagePNG tRNS discard + 0xF81F key and port marks Approved ROP1-B143', () => {
  // _Z21_knlGrpCreateImagePNGPiiii (0x633b8): _knlPngGetChunk("tRNS") + discard loop 0x63600..0x63624
  assert.equal(guestElf.readUInt32LE(0x63600), 0xe59f1668); // ldr r1, [pc, #0x668] -> "tRNS"
  assert.equal(guestElf.subarray(0x63c70, 0x63c74).reverse().toString('ascii'), 'tRNS');
  assert.equal(guestElf.readUInt32LE(0x63604), 0xebfff2ac); // bl #0x600bc (_knlPngGetChunk)
  assert.equal(guestElf.readUInt32LE(0x63608), 0xe2508000); // subs r8, r0, #0
  assert.equal(guestElf.readUInt32LE(0x6360c), 0xda000005); // ble #0x63628
  assert.equal(guestElf.readUInt32LE(0x63610), 0xe3a05000); // mov r5, #0
  assert.equal(guestElf.readUInt32LE(0x63614), 0xe2855001); // add r5, r5, #1
  assert.equal(guestElf.readUInt32LE(0x6361c), 0xebfff114); // bl #0x5fa74 (_knlPngGetByte, result discarded)
  assert.equal(guestElf.readUInt32LE(0x63620), 0xe1580005); // cmp r8, r5
  assert.equal(guestElf.readUInt32LE(0x63624), 0xcafffffa); // bgt #0x63614

  // internalGrpCopyFrameBuffer (0x5f10c): skips only source pixel == [ctx+0x1c]
  assert.equal(guestElf.readUInt32LE(0x5f3f0), 0xe590301c); // ldr r3, [r0, #0x1c]
  assert.equal(guestElf.readUInt32LE(0x5f3f4), 0xe1520003); // cmp r2, r3
  assert.equal(guestElf.readUInt32LE(0x5f3f8), 0x0affffae); // beq #0x5f2b8

  // DM_Initialize (0x34bb4): sets 0xF81F colour key via MC_grpGetPixelFromRGB + MC_grpSetContext
  assert.equal(guestElf.readUInt32LE(0x34c44), 0xeb00addb); // bl #0x603b8 (MC_grpGetPixelFromRGB)
  assert.equal(guestElf.readUInt32LE(0x34c54), 0xeb00a7ca); // bl #0x5eb84 (MC_grpSetContext)

  for (const rel of ['src/resources/assets.js', 'src/render/renderer.js', 'src/minigames/view.js']) {
    const src = readFileSync(resolve(ROOT, rel), 'utf8');
    assert.match(src, /Approved ROP1-B143 \(S20-02\)/, `${rel} must carry the Approved ROP1-B143 (S20-02) marker`);
  }
});

test('ROP1-B143 (S20-02): Renderer.loadImage honours tRNS on all 7 drawn Pack-1 PNG children, keeps 0xF81F transparent, and reveals 12,387 wall-hole pixels', async () => {
  const env = createSoftwareCanvas(ROOT);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));

    for (const [recordName, childIndex, expectedNonMagentaTrns] of AFFECTED_DRAWN_PNG_CHILDREN) {
      const entry = groupChildren(manifest1, recordName)[childIndex];
      assert.equal(entry.format, 'png');
      const rawBytes = readFileSync(resolve(ROOT, 'public', entry.src.slice(1)));

      // Decode stripped PNG directly to classify which pixels are 0xF81F magenta vs non-magenta.
      const strippedBytes = stripPngTrns(rawBytes).bytes;
      const strippedBmp = await globalThis.createImageBitmap(new Blob([strippedBytes], { type: 'image/png' }));
      const rawCanvas = env.createCanvas(entry.width, entry.height);
      const rawCtx = rawCanvas.getContext('2d');
      rawCtx.drawImage(strippedBmp, 0, 0);
      const rgbOnly = rawCtx.getImageData(0, 0, entry.width, entry.height).data;

      // Production Pack-1 decode via Renderer.loadImage:
      const decoded = await renderer.loadImage(entry.src, entry.format);
      const rgba = decoded.getContext('2d').getImageData(0, 0, decoded.width, decoded.height).data;

      let nonMagentaTransparent = 0;
      let magentaOpaque = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        const isMagenta = rgb565Of(rgbOnly[i], rgbOnly[i + 1], rgbOnly[i + 2]) === 0xf81f;
        if (isMagenta) {
          if (rgba[i + 3] !== 0) magentaOpaque += 1;
        } else if (rgba[i + 3] === 0) {
          nonMagentaTransparent += 1;
        } else {
          assert.equal(rgba[i + 3], 255);
        }
      }
      assert.equal(magentaOpaque, 0, `${recordName}[${childIndex}] must still key every 0xF81F magenta pixel`);
      assert.equal(
        nonMagentaTransparent,
        expectedNonMagentaTrns,
        `${recordName}[${childIndex}] non-magenta tRNS transparent pixel count`,
      );
    }

    // Title PNG path ({ discardGamma: true }) must also preserve tRNS alpha on s/RMT[3,4] and s/RPA[0].
    for (const [recordName, childIndex, expectedNonMagentaTrns] of [
      ['s/RMT', 3, 13544],
      ['s/RMT', 4, 21300],
      ['s/RPA', 0, 32],
    ]) {
      const entry = groupChildren(manifest1, recordName)[childIndex];
      const rawBytes = readFileSync(resolve(ROOT, 'public', entry.src.slice(1)));
      const strippedBmp = await globalThis.createImageBitmap(new Blob([stripPngTrns(rawBytes).bytes], { type: 'image/png' }));
      const rawCanvas = env.createCanvas(entry.width, entry.height);
      rawCanvas.getContext('2d').drawImage(strippedBmp, 0, 0);
      const rgbOnly = rawCanvas.getContext('2d').getImageData(0, 0, entry.width, entry.height).data;

      const titleDecoded = await renderer.loadImage(entry.src, entry.format, { discardGamma: true });
      const rgba = titleDecoded.getContext('2d').getImageData(0, 0, titleDecoded.width, titleDecoded.height).data;
      let nonMagentaTransparent = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        const isMagenta = rgb565Of(rgbOnly[i], rgbOnly[i + 1], rgbOnly[i + 2]) === 0xf81f;
        if (!isMagenta && rgba[i + 3] === 0) nonMagentaTransparent += 1;
      }
      assert.equal(nonMagentaTransparent, expectedNonMagentaTrns, `${recordName}[${childIndex}] discardGamma tRNS count`);
    }

    // Broken-wall composite: dimmed mt/_IMG_M_19 crop + i/_IMG_M_0_01[2] reveals 12,387 non-black room pixels.
    const bgEntry = groupChildren(manifest1, 'mt/_IMG_M_19')[0];
    const wallBaseEntry = groupChildren(manifest1, 'i/_IMG_M_0_01')[2];
    const bgImg = await renderer.loadImage(bgEntry.src, bgEntry.format);
    const wallBaseImg = await renderer.loadImage(wallBaseEntry.src, wallBaseEntry.format);
    const stage = env.createCanvas(120, 146);
    const sctx = stage.getContext('2d');
    sctx.drawImage(bgImg, WALL_CROP.sx, WALL_CROP.sy, WALL_CROP.w, WALL_CROP.h, 0, 0, 120, 146);
    paintNativeAlphaRect(sctx, { x: 0, y: 0, w: 120, h: 146 }, 150);
    sctx.drawImage(wallBaseImg, 0, 0);
    const compositeData = sctx.getImageData(0, 0, 120, 146).data;
    const baseData = wallBaseImg.getContext('2d').getImageData(0, 0, 120, 146).data;
    let holeVisiblePixels = 0;
    for (let i = 0; i < compositeData.length; i += 4) {
      if (baseData[i + 3] === 0 && (compositeData[i] > 0 || compositeData[i + 1] > 0 || compositeData[i + 2] > 0)) {
        holeVisiblePixels += 1;
      }
    }
    assert.equal(holeVisiblePixels, 12387, 'wall composite must reveal 12,387 non-black dimmed map-19 pixels through i/_IMG_M_0_01[2]');
  } finally {
    env.restore();
  }
});

test('ROP1-B143 (S20-02): live Wall minigame (mountMiniGame ID 0) shows darkened mt/_IMG_M_19 through broken wall hole while Pack 2 strips tRNS', async () => {
  const wallBaseEntry = groupChildren(manifest1, 'i/_IMG_M_0_01')[2];
  const wallBaseBytes = readFileSync(resolve(ROOT, 'public', wallBaseEntry.src.slice(1)));

  const browser = await createS14Browser();
  try {
    const game = await browser.game(0);
    try {
      await game.page.route('**/assets2/images/**', (route) => route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: wallBaseBytes,
      }));
      const observed = await game.page.evaluate(async () => {
        // Dismiss intro popup, break 5 of the 6 wall segments (0..4 -> 15 hits each)
        // so popup stays -1 and the broken wall hole is exposed without popup overlay.
        globalThis.s14.session.dispatch({ type: 'confirm' });
        globalThis.s14.handle.controller.sync();
        for (let cell = 0; cell < 5; cell += 1) {
          for (let hit = 0; hit < 15; hit += 1) {
            globalThis.s14.session.dispatch({ type: 'hit', index: cell });
            globalThis.s14.handle.controller.sync();
          }
        }
        // Step frames so shakeRemaining (5 passes), debris (3 frames), and hammer settle to idle.
        for (let f = 0; f < 8; f += 1) {
          globalThis.s14.frame(2100 + f * 50);
        }
        const snap = globalThis.s14.session.snapshot();
        const cv = globalThis.s14.handle.currentCanvas();
        const ctx = cv.getContext('2d');
        const wallPic = Array.from(ctx.getImageData(60, 127, 120, 146).data);

        // Compute the dimmed mt/_IMG_M_19 underlay directly inside the page for exact hole comparison,
        // and verify Pack 1 vs Pack 2 URL routing in Renderer.loadImage.
        const { Renderer: PageRenderer } = await import('/src/render/renderer.js');
        const { paintNativeAlphaRect: pageDim } = await import('/src/render/native-alpha.js');
        const { WALL_CROP: crop } = await import('/src/minigames/wall.js');
        const { groupChildren: gc, loadManifest: lm } = await import('/src/resources/assets.js');
        const m1 = lm(await (await globalThis.fetch('/assets/manifest.json')).json());
        const pageRenderer = new PageRenderer(globalThis.document.createElement('canvas'));

        const bg = await pageRenderer.loadImage(gc(m1, 'mt/_IMG_M_19')[0].src, 'png');
        const p1Base = await pageRenderer.loadImage(gc(m1, 'i/_IMG_M_0_01')[2].src, 'png');
        const p2Probe = await pageRenderer.loadImage('/assets2/images/wall-trns-probe.png', 'png');

        const underlay = globalThis.document.createElement('canvas');
        underlay.width = 120;
        underlay.height = 146;
        const uctx = underlay.getContext('2d');
        uctx.drawImage(bg, crop.sx, crop.sy, crop.w, crop.h, 0, 0, 120, 146);
        pageDim(uctx, { x: 0, y: 0, w: 120, h: 146 }, 150);
        const underlayData = Array.from(uctx.getImageData(0, 0, 120, 146).data);
        const p1BaseData = Array.from(p1Base.getContext('2d').getImageData(0, 0, 120, 146).data);
        const p2ProbeData = Array.from(p2Probe.getContext('2d').getImageData(0, 0, 120, 146).data);

        // Check upper two broken rows (y = 0..85 within the 120x146 wall rect, well above remaining segment 5 & idle hammer)
        let upperHolePixels = 0;
        let upperNonBlackMatchesUnderlay = 0;
        for (let y = 0; y < 85; y += 1) {
          for (let x = 0; x < 120; x += 1) {
            const idx = (y * 120 + x) * 4;
            if (p1BaseData[idx + 3] === 0) {
              upperHolePixels += 1;
              if (wallPic[idx] === underlayData[idx]
                && wallPic[idx + 1] === underlayData[idx + 1]
                && wallPic[idx + 2] === underlayData[idx + 2]
                && (wallPic[idx] > 0 || wallPic[idx + 1] > 0 || wallPic[idx + 2] > 0)) {
                upperNonBlackMatchesUnderlay += 1;
              }
            }
          }
        }

        let p1Transparent = 0;
        let p2Transparent = 0;
        for (let i = 3; i < p1BaseData.length; i += 4) {
          if (p1BaseData[i] === 0) p1Transparent += 1;
          if (p2ProbeData[i] === 0) p2Transparent += 1;
        }

        return {
          popup: snap.popup,
          counters: snap.counters,
          upperHolePixels,
          upperNonBlackMatchesUnderlay,
          p1Transparent,
          p2Transparent,
        };
      });

      assert.equal(observed.popup, -1);
      assert.deepEqual(observed.counters, [15, 15, 15, 15, 15, 0]);
      assert.ok(observed.upperHolePixels > 6000, `expected >6000 upper hole pixels, got ${observed.upperHolePixels}`);
      assert.ok(
        observed.upperNonBlackMatchesUnderlay > 5500,
        `expected >5500 live Wall canvas pixels matching darkened mt/_IMG_M_19 underlay (0 at base), got ${observed.upperNonBlackMatchesUnderlay}`,
      );
      assert.equal(observed.p1Transparent, 12732, 'Pack-1 /assets/images/ PNG honours 12,732 tRNS-transparent pixels');
      assert.equal(observed.p2Transparent, 0, 'Pack-2 /assets2/images/ PNG strips tRNS and keeps non-magenta pixels opaque');
      assert.deepEqual(game.errors, []);
    } finally {
      await game.close();
    }
  } finally {
    await browser.close();
  }
});
