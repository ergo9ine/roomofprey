/** RoP4 room objects: play-once (stop = 0) latch of Objects::DrawObject @0xbbb34.
 *  kind 1 (colAni, arm @0xbbd68) holds the last frame (stop = -1, frame = max);
 *  kind 2 (ncolAni, arm @0xbbc18) latches stop = -1 only and keeps looping.
 *  Pinned from the original ARM DrawObjects under Unicorn (scene 1, colAni[4], ncolAni[0]).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4CameraFx } from '../src/game/rop4/state4.js';
import { initCameraVar4 } from '../src/game/rop4/camera4.js';
import { colAniOf, ncolAniOf } from '../src/game/rop4/mapfile4.js';
import { parseRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { Fb565 } from '../src/render/rop4/ui565.js';
import { createObjects4, drawObjects4, makeObjectEnv4 } from '../src/render/rop4/objectrt.js';
import { ROP4_BG_DIMS } from '../src/resources/rop4/bgdims.js';

const A4 = path.join(fileURLToPath(new URL('../', import.meta.url)), 'public', 'assets4');
const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
// native [stop, frame] per DrawObjects call (tools/rop-audit World, scene 1)
const NAT_COL4 = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5], [-1, 5]];
const NAT_NC0 = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [-1, 6], [-1, 1], [-1, 2], [-1, 3], [-1, 4], [-1, 5], [-1, 6], [-1, 1], [-1, 2]];

function run(colAniGate) {
  const scenario = JSON.parse(fs.readFileSync(path.join(A4, 'scenario.json'), 'utf8'));
  const maps = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
  const mapByFile = new Map(maps.maps.map((e) => [Number(/^df(\d+)_0$/.exec(e.name)[1]), e.map]));
  const rec = scenario.scenes[1];
  const mapFile = mapByFile.get(rec.header.mapFile);
  const [bw, bh] = ROP4_BG_DIMS.get(rec.header.bg & 0xff);
  const fx = createRoP4CameraFx();
  initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: bw, imgH: bh });
  const loadDef = (id) => {
    for (const d of ['defs', path.join('rest', 'defs')]) {
      const f = path.join(A4, d, `df${id}_0.json`);
      if (fs.existsSync(f)) return parseRoP4SpriteDef(new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(f, 'utf8')).payloadB64, 'base64')));
    }
    return null;
  };
  const rt = createObjects4({
    colAni: colAniOf(mapFile), ncolAni: ncolAniOf(mapFile), counts: [6, 2, 12, 1, 1],
    bits: { showCol: () => 1, motCol: () => 0, showNc: () => 1, motNc: () => 0 },
  });
  rt.col[4].stop = 0; rt.col[4].frame = 0;
  rt.ncol[0].stop = 0; rt.ncol[0].frame = 0;
  const fb = new Fb565(400, 240, new Uint16Array(400 * 240));
  const env = makeObjectEnv4({
    fb, cvar: { colAni: colAniGate, par: 1, flags: 0 },
    defOf: (k, i) => loadDef((k === 1 ? 938 : 1361) + i),
    docOf: (n) => JSON.parse(fs.readFileSync(path.join(A4, 'images', `${n}.json`), 'utf8')),
    imageCache: new Map(),
  });
  const col = []; const nc = [];
  for (let f = 0; f < 14; f += 1) {
    env.gfx.reset();
    drawObjects4(rt, fx, { offX: fx.viewX - fx.curX, offY: fx.viewY - fx.curY, right: fx.curX + fx.viewW, bottom: fx.curY + fx.viewH, kindArg: -1, alpha: 0xff }, env);
    col.push([s8(rt.col[4].stop), rt.col[4].frame & 0xff]);
    nc.push([s8(rt.ncol[0].stop), rt.ncol[0].frame & 0xff]);
  }
  return { col, nc };
}

test('rop4 room objects: play-once colAni holds its last frame, ncolAni keeps looping (native pin)', () => {
  const r = run(1);
  assert.deepEqual(r.col, NAT_COL4);
  assert.deepEqual(r.nc, NAT_NC0);
});

test('rop4 room objects: the [g+0x18] gate applies to ncolAni only', () => {
  const r = run(0);
  assert.deepEqual(r.col, NAT_COL4, 'colAni ignores the gate');
  assert.deepEqual(r.nc, Array(14).fill([0, 0]), 'ncolAni frozen and undrawn when the gate is 0');
});
