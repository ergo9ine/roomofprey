/** RoP4 Map::DrawBgi @0xa97b8 and Map::DrawMapImg @0xa92f0 parity: the room-photo
 *  clip rectangle (view offset, scroll position, shake clipped against the scroll
 *  range, negative-reverse effect) replayed against the ORIGINAL ARM routines with
 *  GrpMgr::DrawEffectClip / setColor / DrawFillRect recorded
 *  (tools/rop-audit/rop4-room-cpu.py mapimg).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { createRoP4CameraFx } from '../src/game/rop4/state4.js';
import { camera4FromBlock } from '../src/game/rop4/camera4.js';
import { drawBgi4, drawMapImg4 } from '../src/render/rop4/mapdraw.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'mapimg-vectors.json'), 'utf8'));

test('rop4 parity room mapimg: DrawBgi fill and DrawMapImg clip rect for every sampled camera', () => {
  for (const [ci, c] of V.cases.entries()) {
    const fx = camera4FromBlock(createRoP4CameraFx(), Buffer.from(c.before, 'hex'));
    const map = { imgW: c.imgW, imgH: c.imgH, bgColor: c.bgColor };
    assert.deepEqual(drawBgi4(fx, map), c.bgi, `case ${ci} bgi`);
    assert.deepEqual(drawMapImg4(fx, map), c.mapImg, `case ${ci} mapImg img=${c.imgW}x${c.imgH}`);
    const mapAfter = Buffer.from(c.mapAfter, 'hex');
    assert.equal(map.lastCamX & 0xffff, mapAfter.readUInt16LE(0x7c), `case ${ci} map+0x7c`);
    assert.equal(map.lastCamY & 0xffff, mapAfter.readUInt16LE(0x7e), `case ${ci} map+0x7e`);
  }
});
