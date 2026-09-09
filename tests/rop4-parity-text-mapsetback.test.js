/** Pack-4 GameFrame::DrawMapSetBack @0x94a64 (df2123_0 map sliver): the port's ops equal the shipped game's drawRegion calls
 *  frame by frame (tools/rop-audit/rop4-mapsetback-cpu.py -> tests/fixtures/rop4-parity-text/mapsetback-vectors.json), the gate
 *  matches the camera / background cells, and the native instruction words are pinned. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMapSetBack, mapSetBackShown } from '../src/ui/rop4/mapsetback.js';
import { nodeAssets } from './helpers/rop4-ui-assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-text', 'mapsetback-vectors.json'), 'utf8'));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('MS1: DrawMapSetBack native words (gate, call arguments, counter increment, flag writer)', { skip: BIN === null }, () => {
  const w = (a) => BIN.readUInt32LE(a);
  for (const [a, v, why] of [
    [0x94a88, 0xe1d321f8, 'ldrsh r2,[r3,#0x18]: camera curY'],
    [0x94a8c, 0xe1dc50f8, 'ldrsh r5,[ip,#8]: background height'],
    [0x94a90, 0xe1d3c1f0, 'ldrsh ip,[r3,#0x10]: camera viewH'],
    [0x94a94, 0xe245300f, 'sub r3,r5,#0xf'],
    [0x94a9c, 0xe1520003, 'cmp r2,r3'],
    [0x94aa0, 0xba000015, 'blt @0x94afc: gate closed'],
    [0x94aec, 0xeb00d644, 'bl SP_DrawSprite_Res @0xca404'],
    [0x94af0, 0xe5d43178, 'ldrb r3,[r4,#0x178]'],
    [0x94af4, 0xe2833001, 'add r3,r3,#1'],
    [0x94af8, 0xe5c43178, 'strb r3,[r4,#0x178]'],
    [0x94b44, 0xe3a02e85, 'mov r2,#0x850'],
    [0x94b50, 0xe2822007, 'add r2,r2,#7: def 0x857'],
    [0x94b54, 0xe283300b, 'add r3,r3,#0xb: image 0x84b = 2123'],
  ]) {
    assert.equal(w(a), v >>> 0, `@0x${a.toString(16)} ${why}`);
  }
});

test('MS2: the port steps equal the guest frame by frame (flag on / gate edges / event state)', () => {
  let compared = 0;
  for (const c of V.cases) {
    if (c.flag === 0) continue;
    const gate = c.curY === null ? null : { curY: c.curY, viewH: c.viewH, imgH: c.imgH };
    const m = createMapSetBack({ assets: nodeAssets() });
    for (const [i, f] of c.frames.entries()) {
      if (c.state === 2 && i === 0) continue; // the SetGFState frame itself draws nothing
      assert.equal(m.counter, f.ctr, `${c.name} f${i} counter before`);
      const ops = m.step(gate ?? { curY: 0, viewH: 240, imgH: 240 });
      assert.deepEqual(ops ?? [], f.ops, `${c.name} f${i} ops`);
      assert.equal(m.counter, f.ctrAfter, `${c.name} f${i} counter after`);
      compared += 1;
    }
  }
  assert.ok(compared >= 30, `${compared} frames`);
});

test('MS3: the gate (curY + viewH >= imgH - 15) equals the guest cases; flag off draws nothing', () => {
  for (const c of V.cases) {
    if (c.curY === null) continue;
    assert.equal(mapSetBackShown({ curY: c.curY, viewH: c.viewH, imgH: c.imgH }), c.frames[0].ops.length === 1, c.name);
  }
  assert.ok(V.cases.find((c) => c.name === 'flag-off').frames.every((f) => f.ops.length === 0));
});

test('MS4: the host paints the sliver from the cond-18 flag under the event layer and the cursor', () => {
  const APP = read('src/app.js');
  assert.match(APP, /mapSetBack4/, 'app reads game.mapSetBack4');
  assert.match(APP, /rop4PaintMapSetBackTail\(ctx\)[\s\S]{0,200}rop4EventPaint\(ctx\)|rop4EventPaint\(ctx\);[\s\S]{0,400}rop4PaintMapSetBackTail/, 'tail wired into the overlay pass');
});
