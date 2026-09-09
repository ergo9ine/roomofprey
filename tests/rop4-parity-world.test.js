/** RoP4 world cursor parity: the native `Cursor::` movement / touch / d-pad
 *  routines (Unicorn, tools/rop-audit/rop4-world-cpu.py cursor) are replayed
 *  through src/game/rop4/cursormove4.js. After EVERY step the 0x110-byte
 *  cursor block, the first 0x30 camera bytes, the return value, the callee log
 *  (CheckObject / CanMoveMap / getAppTime) and the _cVar +0x28/+0x2c cells must
 *  match the original ARM code bit for bit.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4CameraFx } from '../src/game/rop4/state4.js';
import { camera4FromBlock, camera4ToBlock } from '../src/game/rop4/camera4.js';
import {
  cursor4FromHex, cursor4ToHex, moveX4, moveY4, moveTouchX4, moveTouchY4, moveTouchXY4,
  moveDirectX4, moveDirectY4, checkMapEdge4, moveCenter4, checkCursorInsideMap4,
  touchCheckInsideGameFrame4, moveAndCheck4, cursorInitValue4, createCursorBlock4,
} from '../src/game/rop4/cursormove4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-world', 'cursor-vectors.json'), 'utf8'));

function camFromHex(hex) {
  const fx = createRoP4CameraFx();
  const b = new Uint8Array(0xf8);
  for (let i = 0; i < hex.length / 2; i += 1) b[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  camera4FromBlock(fx, b);
  return fx;
}
const camHex = (fx) => cursor4ToHex(camera4ToBlock(fx), 0x30);

test('rop4 parity world: Cursor:: movement, touch mapping, edge scroll and d-pad match the ARM code', () => {
  let steps = 0;
  const seen = {};
  for (const [ci, c] of V.cases.entries()) {
    {
      // Cursor::InitValue @0x5f02c from the freshly initialised camera
      const fx0 = camFromHex(c.initValue.cam);
      const blk = createCursorBlock4();
      cursorInitValue4(blk, fx0, { checkObject: () => {}, canMoveMap: () => 0 });
      assert.equal(cursor4ToHex(blk, 0x110), c.initValue.cur, `case ${ci}: Cursor::InitValue block`);
    }
    const fx = camFromHex(c.init.cam);
    const cur = cursor4FromHex(c.init.cur);
    const map = { imgW: c.imgW, imgH: c.imgH };
    const cvar = { jump: c.init.cvar28, hold: c.init.cvar2c };
    for (const [si, s] of c.steps.entries()) {
      const log = [];
      let times = s.op === 'moveAndCheck' ? [...s.args[1]] : [0];
      const env = {
        canMoveMap: (d) => { const v = (s.canmask >> (d & 7)) & 1; log.push(['canMove', d, v]); return v; },
        appTime: () => { const v = times.length === 1 ? times[0] : times.shift(); log.push(['appTime', v]); return v; },
        checkObject: () => { log.push(['checkObject']); },
        screen: { w: 400, h: 240 },
        cvar,
      };
      let ret = 0;
      const a = s.args;
      switch (s.op) {
        case 'moveX': moveX4(cur, fx, map, env, a[0], a[1]); break;
        case 'moveY': moveY4(cur, fx, map, env, a[0], a[1]); break;
        case 'moveTouchX': ret = moveTouchX4(cur, fx, map, env, a[0]); break;
        case 'moveTouchY': ret = moveTouchY4(cur, fx, map, env, a[0]); break;
        case 'moveTouchXY': ret = moveTouchXY4(cur, fx, map, env, a[0], a[1]); break;
        case 'moveDirectX': moveDirectX4(cur, fx, map, env, a[0]); break;
        case 'moveDirectY': moveDirectY4(cur, fx, map, env, a[0]); break;
        case 'checkMapEdge': checkMapEdge4(cur, map, env); break;
        case 'moveCenter': moveCenter4(cur, fx, env, a[0]); break;
        case 'checkCursorInsideMap': ret = checkCursorInsideMap4(cur, fx); break;
        case 'touchInside': ret = touchCheckInsideGameFrame4(fx, a[0], a[1]); break;
        case 'moveAndCheck':
          cvar.jump = a[2]; cvar.hold = a[3]; // the harness seeds the _cVar key cells before the poll
          moveAndCheck4(cur, fx, map, env, a[0]);
          break;
        default: throw new Error(`unknown op ${s.op}`);
      }
      const where = `case ${ci} step ${si} ${s.op}(${JSON.stringify(a)})`;
      assert.deepEqual(log, s.log, `${where}: callee log`);
      assert.equal(cursor4ToHex(cur, 0x110), s.cur, `${where}: cursor block`);
      assert.equal(camHex(fx), s.cam, `${where}: camera block`);
      assert.equal(cvar.jump, s.cvar28, `${where}: _cVar+0x28`);
      assert.equal(cvar.hold >>> 0, s.cvar2c, `${where}: _cVar+0x2c`);
      if (['moveTouchX', 'moveTouchY', 'moveTouchXY', 'checkCursorInsideMap', 'touchInside'].includes(s.op)) {
        assert.equal(ret & 0xffffffff, s.ret, `${where}: return value`);
      }
      seen[s.op] = (seen[s.op] ?? 0) + 1;
      steps += 1;
    }
  }
  assert.ok(steps > 3000, `replayed ${steps} steps`);
  for (const op of ['moveX', 'moveY', 'moveTouchX', 'moveTouchY', 'moveTouchXY', 'moveDirectX', 'moveDirectY',
    'checkMapEdge', 'moveCenter', 'checkCursorInsideMap', 'touchInside', 'moveAndCheck']) {
    assert.ok(seen[op] > 50, `${op} exercised ${seen[op]}x`);
  }
});
