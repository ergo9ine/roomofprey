/** RoP4 room frame parity: for every scene 0..171 the native `Scene::LoadScene` +
 *  `Map::DrawMap @0xa9dfc` (Unicorn, zeroed GameData, no object shown, no cursor)
 *  must produce the same camera block and the same 400x240 RGB565 surface as
 *  `initCameraVar4` + `drawMap4` + `runMapOps4` over the STAGED room photo
 *  (tools/rop-audit/rop4-room-cpu.py frames -> tests/fixtures/rop4-parity-room/
 *  frames-vectors.json). Also re-derives src/resources/rop4/bgdims.js from the
 *  native camera geometry and the staged images.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { createRoP4CameraFx } from '../src/game/rop4/state4.js';
import { initCameraVar4, camera4ToBlock } from '../src/game/rop4/camera4.js';
import { drawMap4, runMapOps4, stagedChildToBlitImage4 } from '../src/render/rop4/mapdraw.js';
import { createSurface4 } from '../src/render/rop4/prim565.js';
import { ROP4_BG_DIMS } from '../src/resources/rop4/bgdims.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'frames-vectors.json'), 'utf8'));
const scenario = JSON.parse(fs.readFileSync(path.join(A4, 'scenario.json'), 'utf8'));

const headerOf = (sid) => (sid < 172 ? scenario.scenes[sid] : scenario.systemBanks.find((b) => b.assetId === sid + 172)).header;

const stagedBg = (bg) => {
  const asset = 0x1e4 + (bg < 128 ? bg : bg - 256);
  const doc = JSON.parse(fs.readFileSync(path.join(A4, 'images', `df${asset}_0.json`), 'utf8'));
  return doc.children[0];
};

test('rop4 parity room frames: bgdims table = staged photo size = native camera geometry', () => {
  for (const [bg, [w, h]] of ROP4_BG_DIMS) {
    const c = stagedBg(bg);
    assert.deepEqual([c.w, c.h], [w, h], `bg ${bg}`);
  }
  for (const [sid, v] of Object.entries(V.scenes)) {
    if (v.error) continue;
    const bg = headerOf(Number(sid)).bg;
    const [w, h] = ROP4_BG_DIMS.get(bg & 0xff);
    const fx = createRoP4CameraFx();
    initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: w, imgH: h });
    const native = Buffer.from(v.cam, 'hex');
    const port = Buffer.from(camera4ToBlock(fx));
    // geometry cells only (the effect cells are later per-frame state)
    for (const off of [0x06, 0x08, 0x0a, 0x0c, 0x0e, 0x10, 0x12, 0x14, 0x16, 0x18, 0x26, 0x27]) {
      assert.equal(port.readUInt16LE(off), native.readUInt16LE(off), `scene ${sid} cam+0x${off.toString(16)}`);
    }
  }
});

test('rop4 parity room frames: every scene with no object shown paints the native surface byte for byte', () => {
  let compared = 0; let withSprites = 0;
  for (const [sid, v] of Object.entries(V.scenes)) {
    if (v.error) continue;
    if (v.sprites > 0) { withSprites += 1; continue; }
    const bg = headerOf(Number(sid)).bg;
    const [w, h] = ROP4_BG_DIMS.get(bg & 0xff);
    const fx = createRoP4CameraFx();
    initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: w, imgH: h });
    const map = { imgW: w, imgH: h, bgColor: 0 };
    const ops = drawMap4(fx, {
      lcdW: 400, lcdH: 240, frame: { x: 0, y: 0, w: 360, h: 240, cx: 180, cy: 120 },
      imageReady: true, drawCursor: false, cursor: { x: 0, y: 0 }, coverWidth: 0,
    });
    const fb = createSurface4(400, 240);
    fb.px.fill(0x1234);
    runMapOps4(fb, ops, fx, map, { bgImage: stagedChildToBlitImage4(stagedBg(bg)) });
    const sha = crypto.createHash('sha256').update(Buffer.from(fb.px.buffer, fb.px.byteOffset, fb.px.byteLength)).digest('hex');
    assert.equal(sha, v.sha256, `scene ${sid} frame`);
    compared += 1;
  }
  assert.ok(compared > 100, `compared ${compared} scenes (${withSprites} draw sprites natively)`);
});
