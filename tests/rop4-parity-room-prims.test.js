/** RoP4 room primitives parity: GrpMgr::MaskShape @0x9ddf0 (the zoom / flash-light
 *  spotlight) and GrpMgr::ProcPixelBlending @0x9bd18 replayed against the ORIGINAL
 *  ARM code on a real 400x240 RGB565 surface (tools/rop-audit/rop4-room-cpu.py
 *  prims). The fill primitives themselves (SDKGraphics::fillRect @0x68080 / @0x68224,
 *  DrawFillRectBlendingAlphaRGB @0x9c970) are pinned by
 *  tests/rop4-parity-primitives.test.js against the same module.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { createSurface4, maskShape4, procPixelBlending4 } from '../src/render/rop4/prim565.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'prims-vectors.json'), 'utf8'));

function noise(seed, fb) {
  let s = (seed >>> 0) || 1;
  for (let i = 0; i < fb.px.length; i += 1) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    fb.px[i] = s >>> 16;
  }
}

test('rop4 parity room prims: ProcPixelBlending over the 18-mode table', () => {
  for (const [s, d, mode, alpha, want] of V.blend) {
    assert.equal(procPixelBlending4(s, d, mode, alpha), want, `blend src=${s.toString(16)} dst=${d.toString(16)} mode=${mode} alpha=${alpha}`);
  }
});

test('rop4 parity room prims: MaskShape spotlight reproduces the native framebuffer byte for byte', () => {
  for (const c of V.mask) {
    const fb = createSurface4(400, 240);
    noise(c.seed, fb);
    const ret = maskShape4(fb, c.cx, c.cy, 0, c.radius);
    assert.equal(ret ? 1 : 0, c.ret, `ret cx=${c.cx} cy=${c.cy} r=${c.radius}`);
    const sha = crypto.createHash('sha256').update(Buffer.from(fb.px.buffer, fb.px.byteOffset, fb.px.byteLength)).digest('hex');
    assert.equal(sha, c.sha256, `MaskShape cx=${c.cx} cy=${c.cy} r=${c.radius}`);
  }
});
