/** RoP4 native Camera parity: Scene::InitVar's camera geometry, every Camera
 *  setter, Camera::ProcCamera / ProcMovingCamera / MoveGapXY, replayed against the
 *  ORIGINAL ARM routines run under Unicorn (tools/rop-audit/rop4-room-cpu.py
 *  camera -> tests/fixtures/rop4-parity-room/camera-vectors.json; host
 *  tools/rop-audit/rop4_world_env.py). The whole 0xf8-byte camera block and the
 *  platform-callee log (UM_Rand / Cursor::MoveCenter / EventMgr::CurScrCheck /
 *  SoundMgr::Vibrate / SP_FreeAll / SP_LoadSpriteRes) must match after every step.
 *
 *  Native symbols pinned (address, symbol): Scene::InitVar 0xa7a04,
 *  Camera::ProcCamera 0xa85d8, ProcMovingCamera 0xa84e0, MoveGapXY 0xa8428,
 *  MoveCameraX 0xa7200, MoveCameraY 0xa724c, SetEvtSmoothCamera 0xa8250,
 *  SetEvtDirectCamera 0xa811c, SetZoomIn 0xa8014, SetZoomOut 0xa7434,
 *  SetBlind 0xa749c, SetEffFlash 0xa7554, SetEffShakeMove 0xa75a8, SetEffShake
 *  0xa81f8, SetFadeInOut 0xa7608, SetToneAlpha 0xa76c8, SetMapDelete 0xa78d8.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { createRoP4CameraFx } from '../src/game/rop4/state4.js';
import * as C from '../src/game/rop4/camera4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'camera-vectors.json'), 'utf8'));

const hex = (b) => Buffer.from(b).toString('hex');

function makeEnv(state, log) {
  return {
    get skip() { return state.skip; },
    rand(lo, hi) {
      state.rng = (Math.imul(state.rng, 0x41c64e6d) + 0x3039) >>> 0;
      // (s >> 16) % (hi - lo + 1), the unsigned modulo of UtilMgr::UM_Rand @0xd286c
      const v = lo + (Math.floor(state.rng / 65536) % (hi - lo + 1));
      log.push(['rand', lo, hi, v]);
      return v;
    },
    moveCenter(f) { log.push(['moveCenter', f]); },
    curScrCheck() { log.push(['curScrCheck']); },
    vibrate(ms) { log.push(['vibrate', ms]); },
    freeCoverSprite() { log.push(['spFreeAll', 0x28]); },
    loadCoverSprite() { log.push(['spLoad', 0x28, 0x5f8, 0x5d4]); },
  };
}

const OPS = {
  procCamera: (fx, env) => C.procCamera4(fx, env),
  procMovingCamera: (fx, env) => C.procMovingCamera4(fx, env),
  setSmoothCamera: (fx, env, [x, y]) => C.setSmoothCamera4(fx, x, y),
  setSmoothCameraPixel: (fx, env, [x, y]) => C.setSmoothCameraPixel4(fx, x, y),
  setDirectCamera: (fx, env, [x, y]) => C.setDirectCamera4(fx, x, y),
  setDirectCameraPixel: (fx, env, [x, y]) => C.setDirectCameraPixel4(fx, x, y),
  setEvtDirectCamera: (fx, env, [x, y]) => C.setEvtDirectCamera4(fx, env, x, y),
  setEvtSmoothCamera: (fx, env, [x, y, t, b]) => C.setEvtSmoothCamera4(fx, env, x, y, t, b),
  setZoomIn: (fx, env, [x, y, id]) => C.setZoomIn4(fx, env, x, y, id),
  setZoomOut: (fx, env, [id]) => C.setZoomOut4(fx, env, id),
  setBlind: (fx, env, [on, t]) => C.setBlind4(fx, env, on, t),
  setEffFlash: (fx, env, [c, m]) => C.setEffFlash4(fx, env, c, m),
  setEffShakeMove: (fx, env, [a, n]) => C.setEffShakeMove4(fx, env, a, n),
  setEffShake: (fx, env, [n]) => C.setEffShake4(fx, env, n),
  setFadeInOut: (fx, env, [d, c, dur, stop]) => C.setFadeInOut4(fx, env, d, c, dur, stop),
  setMapDelete: (fx, env, [f, c]) => C.setMapDelete4(fx, f, c),
  setMapReverse: (fx, env, [f]) => C.setMapReverse4(fx, f),
  setToneAlpha: (fx, env, [on, color, target, blend, dur]) => C.setToneAlpha4(fx, env, on, color, target, blend, dur),
  changeToneAlpha: (fx, env, [a, b, d]) => C.changeToneAlpha4(fx, env, a, b, d),
  setCircleOnOff: (fx, env, [on]) => C.setCircleOnOff4(fx, env, on),
  setFlashLight: (fx, env, [on]) => C.setFlashLight4(fx, on),
  setFlashLightZoom: (fx, env, [f, d]) => C.setFlashLightZoom4(fx, env, f, d),
  setFireEffect: (fx, env, [on]) => C.setFireEffect4(fx, on),
  // native SetEffCoverIn/Out(count, kind): r1 = count, r2 = kind
  setEffCoverIn: (fx, env, [count, kind]) => C.setEffCover4(fx, env, false, kind, count),
  setEffCoverOut: (fx, env, [count, kind]) => C.setEffCover4(fx, env, true, kind, count),
  moveGapXY: (fx, env, [x, y]) => C.moveGapXY4(fx, x, y),
  moveCameraX: (fx, env, [d]) => C.moveCameraX4(fx, d),
  moveCameraY: (fx, env, [d]) => C.moveCameraY4(fx, d),
};

function diffBlock(want, got) {
  const out = [];
  const names = new Map(C.CAM4_CELLS.map(([n, o, k]) => [o, n]));
  for (let i = 0; i < want.length; i += 1) {
    if (want[i] !== got[i]) {
      let owner = '?';
      for (const [o, n] of names) if (i >= o && i < o + 4 && o <= i) owner = n;
      out.push(`+0x${i.toString(16)}(${owner}) native=${want[i]} port=${got[i]}`);
    }
  }
  return out.slice(0, 12).join('; ');
}

test('rop4 parity room camera: Scene::InitVar @0xa7a04 geometry for every photo size', () => {
  for (const v of V.init) {
    const fx = createRoP4CameraFx();
    C.initCameraVar4(fx, { lcdW: v.lcdW, lcdH: v.lcdH, imgW: v.imgW, imgH: v.imgH });
    const native = Buffer.from(v.block, 'hex');
    const port = C.camera4ToBlock(fx);
    assert.equal(diffBlock(native, port), '', `InitVar ${v.imgW}x${v.imgH}`);
  }
});

test('rop4 parity room camera: setters + ProcCamera + moves, block and callee log after every step', () => {
  let steps = 0;
  for (const [ci, c] of V.cases.entries()) {
    const fx = createRoP4CameraFx();
    C.initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: c.imgW, imgH: c.imgH });
    const state = { skip: 0, rng: c.seed >>> 0 };
    for (const [si, s] of c.steps.entries()) {
      const log = [];
      if (s.op === 'setSkip') state.skip = s.args[0];
      else if (s.op !== 'noop') OPS[s.op](fx, makeEnv(state, log), s.args);
      steps += 1;
      const native = Buffer.from(s.block, 'hex');
      const port = C.camera4ToBlock(fx);
      assert.equal(diffBlock(native, port), '', `case ${ci} step ${si} ${s.op}(${s.args}) skip=${s.skip} img=${c.imgW}x${c.imgH}`);
      assert.deepEqual(log, s.log, `case ${ci} step ${si} ${s.op} callee log`);
    }
  }
  assert.ok(steps > 3000, `replayed ${steps} steps`);
});
