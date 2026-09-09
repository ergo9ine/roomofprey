/** S11-02 — the held-item merge highlight must use the APK's RGB565 effect
 *  blend, not Canvas source-over at 200/255.
 *
 *  Native: `ItemMenu_drawBg @0x583e8` selects CMENU image 2 at 0x5857c-0x58584
 *  and calls `GM_DrawEffect` @0x585fc with flip 0x10 (@0x58590), raw alpha
 *  0xc8 (@0x585a4), anchor 9 and blend/mode 0. `GM_DrawEffect @0x4bee8` tails
 *  `GM_DrawEffectClip @0x4bcc0` (0x4bf84), whose mode-0 / alpha-200 branch
 *  dispatches the guest 565 blending leaf: per channel a table lookup on the
 *  5-bit quantised source/destination then a 5-bit alpha lerp.
 *
 *  The port already plans the right op (bank CMENU child 2, cell origin,
 *  alpha255 0xc8); only the compositor was wrong. This test paints one
 *  glow over a known 565 destination and compares the exact pixel.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { paintRoP2Menu } from '../src/render/rop2/menu.js';
import { effectBlendTableValue } from '../src/render/rop2/effects.js';
import { makeSoftwareCanvas } from './rop2-pixel-oracle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const expand5 = (v) => (v << 3) | (v >> 2);
const expand6 = (v) => (v << 2) | (v >> 4);

/** Native GM_DrawImageBlendingClip565 mode-0 / alpha-byte pixel (the 5-bit
 *  table lookup + the 5-bit lerp; destination green keeps only its top 5
 *  bits). Returns the stored RGB565 word. */
function nativeBlend565(mode, alpha255, src, dst) {
  const sR = src[0] >> 3;
  const sG = (src[1] >> 2) >> 1;
  const sB = src[2] >> 3;
  const dR = dst[0] >> 3;
  const dG = (dst[1] >> 2) >> 1;
  const dB = dst[2] >> 3;
  const tR = effectBlendTableValue(mode, sR, dR);
  const tG = effectBlendTableValue(mode, sG, dG);
  const tB = effectBlendTableValue(mode, sB, dB);
  const a5 = alpha255 >> 3;
  const a5inv = 31 - a5;
  const a6 = (alpha255 & 0xf8) >> 2;
  const a6inv = 62 - a6;
  const oR = (tR * a5 + dR * a5inv) >> 5;
  const oB = (tB * a5 + dB * a5inv) >> 5;
  const oG6 = (((tG << 1) * a6 + ((dG << 1) * a6inv)) >> 6) << 5;
  return ((oR << 11) | (oG6 & 0x7e0) | (oB & 0x1f)) & 0xffff;
}

test('guest words: ItemMenu_drawBg runs GM_DrawEffect(CMENU[2], anchor 9, alpha 0xc8)', () => {
  assert.equal(u32(0x5857c), 0xe3a01002, 'mov r1,#2 — CMENU image 2');
  assert.equal(u32(0x58590), 0xe3a010c8, 'mov r1,#0xc8 — raw alpha byte 200');
  assert.equal(u32(0x585a8), 0xe3a01009, 'mov r1,#9 — anchor 9');
  assert.equal(branchTarget(0x585fc), 0x4bee8, 'bl GM_DrawEffect');
  assert.equal(branchTarget(0x4bf84), 0x4bcc0, 'GM_DrawEffect tails GM_DrawEffectClip');
});

test('S11-02: merge-glow composites through the native 565 blend (not canvas alpha)', () => {
  const canvas = makeSoftwareCanvas(240, 400);
  const ctx = canvas.ctx;
  // Distinct 565 planes so source-over and the native table differ.
  ctx.fillStyle = 'rgb(0,0,255)';
  ctx.globalAlpha = 1;
  ctx.fillRect(0, 0, 240, 400);
  const src = [255, 0, 0, 255];
  const image = { width: 1, height: 1, px: new Uint8ClampedArray(src) };
  let blits = 0;
  let puts = 0;
  const drawImage = ctx.drawImage;
  ctx.drawImage = function drawImageProbe(...args) { blits += 1; return drawImage.apply(this, args); };
  const putImageData = ctx.putImageData;
  ctx.putImageData = function putImageDataProbe(...args) { puts += 1; return putImageData.apply(this, args); };
  const audit = paintRoP2Menu(ctx, {
    tab: 0, tabKey: 'item', leafMeta: {},
    draws: [{ kind: 'merge-glow', bank: 'CMENU', child: 2, x: 0, y: 0, anchor: 9, alpha255: 0xc8 }],
  }, { banks: { CMENU: [null, null, image] } });
  const word = nativeBlend565(0, 0xc8, [255, 0, 0], [0, 0, 255]);
  const expected = [expand5((word >> 11) & 0x1f), expand6((word >> 5) & 0x3f), expand5(word & 0x1f), 255];
  assert.deepEqual([...canvas.px.slice(0, 4)], expected, 'pixel 0,0 is the native GM_DrawEffect 565 blend');
  assert.notDeepEqual(expected, [Math.round((255 * 200) / 255), 0, Math.round((255 * 55) / 255), 255], 'the source-over result differs');
  assert.equal(puts, 1, 'the effect path writes the blended pixels (565 rasterizer)');
  assert.equal(blits, 0, 'no canvas drawImage/globalAlpha for the glow');
  assert.deepEqual(audit.art.map((d) => d.kind), ['merge-glow'], 'the audit still records the glow');
});
