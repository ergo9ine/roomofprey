/** RoP4 cursor frame parity: `Cursor::DrawCursor @0x5e7d8`, `DrawEffect @0x5e6a0`, `ProcCursor @0x5f418` (-> `DoingOkKey
 *  @0x5f38c`), `PressOkKey @0x5f178` replayed against the ORIGINAL ARM routines under Unicorn on a real cursor object
 *  (tools/rop-audit/rop4-cursor-cpu.py -> tests/fixtures/rop4-parity-room/cursor-frame-vectors.json): after every step the
 *  cursor cells, the callee log (OnEventMsgOkKey / OnMsgMoveEdge / SetMissionSwitch / CheckObject), the SP_DrawSprite
 *  calls and - for draws - the sha256 of the 400x240 RGB565 surface must match src/game/rop4/cursorframe4.js.
 *
 *  Native symbols pinned (address, symbol): Cursor::DrawCursor 0x5e7d8, Cursor::DrawEffect 0x5e6a0,
 *  Cursor::ProcCursor 0x5f418, Cursor::PressOkKey 0x5f178, Cursor::DoingOkKey 0x5f38c, Cursor::SetCursorMot 0x5e250,
 *  Cursor::LoadRes 0x60508 (def 0x757 / 0x758 / 0x759 = df1879 / df1880 / df1881, images 0x754.. = df1876 / 1877 / 1878).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { createRoP4CameraFx } from '../src/game/rop4/state4.js';
import { CUR4, createCursorBlock4, cu8, cw8, cw16 } from '../src/game/rop4/cursormove4.js';
import { setCursorMot4 } from '../src/game/rop4/cursormove4.js';
import {
  drawCursor4, drawEffect4, procCursor4, pressOkKey4, cursorFrameCell4,
} from '../src/game/rop4/cursorframe4.js';
import { parseRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { spDrawEff, spMaxFrame, spriteResource } from '../src/render/rop4/uisprite.js';
import { Fb565 } from '../src/render/rop4/ui565.js';
import { makeObjectEnv4 } from '../src/render/rop4/objectrt.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'cursor-frame-vectors.json'), 'utf8'));

const SLOTS = [{ def: 1879, img: 1876 }, { def: 1880, img: 1877 }, { def: 1881, img: 1878 }];
const defs = SLOTS.map((s) => parseRoP4SpriteDef(new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(path.join(A4, 'defs', `df${s.def}_0.json`), 'utf8')).payloadB64, 'base64'))));
const sprites = SLOTS.map((s, i) => spriteResource(defs[i], s.img));
const imgCache = new Map();

function noise565(seed, px) {
  let st = (seed >>> 0) || 1;
  for (let i = 0; i < px.length; i += 1) {
    st ^= st << 13; st >>>= 0; st ^= st >>> 17; st ^= st << 5; st >>>= 0;
    px[i] = st >>> 16;
  }
}

const cellsHex = (c) => Buffer.concat([Buffer.from(c.subarray(0, 0x2c)), Buffer.from([c[0x6c], c[0xb4], c[0xfc]]), Buffer.from(c.subarray(0x104, 0x10c))]).toString('hex');

test('native words: the cursor routines and their sprite draw sites', () => {
  assert.equal(u32(0x5e7d8), 0xe92d4ff0, 'DrawCursor: push {r4-fp, lr}');
  assert.equal(u32(0x5e7f4) >>> 24, 0x0a, 'DrawCursor: beq (skip) on [+0x24] == 0');
  assert.equal(u32(0x5e870), 0xe1d401b4, 'DrawCursor: ldrh r0,[r4,#0x14] (type | sub << 8)');
  assert.equal(u32(0x5e874), 0xe3a03c01, 'DrawCursor: mov r3,#0x100');
  assert.equal(u32(0x5e878), 0xe2833002, 'DrawCursor: add r3,r3,#2 -> 0x102 = type 2, sub 1 (the foot cursor press animation)');
  assert.equal(u32(0x5e9f8) >>> 24, 0xeb, 'DrawCursor (foot cursor press path): bl SpriteMgr::SP_DrawSprite');
  assert.equal(u32(0x5e788) >>> 24, 0xeb, 'DrawEffect: bl SpriteMgr::SP_DrawSprite');
  assert.equal(u32(0x5f418), 0xe92d4070, 'ProcCursor: push {r4-r6, lr}');
  assert.equal(u32(0x5f4b8), 0xe1530c40, 'ProcCursor: cmp r3,r0,asr #24 (item cursor frame vs its last frame)');
  assert.equal(u32(0x5f178), 0xe5d02025, 'PressOkKey: ldrb r2,[r0,#0x25]');
  assert.equal(u32(0x5f38c), 0xe92d4070, 'DoingOkKey: push {r4-r6, lr}');
});

test('rop4 parity room cursor: DrawCursor / DrawEffect / ProcCursor / PressOkKey match the ARM code step by step', () => {
  let steps = 0; let draws = 0; let drawnParts = 0; let doKeys = 0;
  for (const [ci, cs] of V.cases.entries()) {
    const c = createCursorBlock4();
    const fx = createRoP4CameraFx();
    fx.shakeX = cs.cam.b8; fx.shakeY = cs.cam.b9; fx.viewX = cs.cam.vx; fx.viewY = cs.cam.vy; fx.curX = cs.cam.cx; fx.curY = cs.cam.cy;
    const mapCur = { x: cs.map[0], y: cs.map[1] };
    const i = cs.init;
    cw16(c, 0xc, i.x); cw16(c, 0xe, i.y);
    cw8(c, 0x14, i.type); cw8(c, 0x15, i.sub); cw8(c, 0x16, i.dir); cw8(c, 0x26, i.style); cw8(c, 0x28, i.c28); cw8(c, 0x24, i.draw);
    cw8(c, 0x22, i.gate); cw16(c, 0x20, i.evt); cw8(c, 0x25, i.latch); cw8(c, 0x6c, i.f6c); cw8(c, 0xb4, i.fb4); cw8(c, 0xfc, i.ffc);
    cw8(c, 0x104, i.pstyle); cw16(c, 0x106, i.px); cw16(c, 0x108, i.py); cw8(c, 0x1c, i.foot); cw8(c, 0x1d, i.bmot); cw8(c, 0x23, i.cx0x23);
    const counter = { v: i.gd192d };
    const sane = () => { // the vector generator's own constraint (valid sprite sub tables), mirrored
      if ((cu8(c, 0x14) === 2 && cu8(c, 0x15) === 1) || cs.eff) cw8(c, 0x16, 0);
    };
    sane();
    cs.steps.forEach((st, si) => {
      const log = [];
      const calls = [];
      const px = new Uint16Array(400 * 240);
      const fb = new Fb565(400, 240, px);
      const oenv = makeObjectEnv4({
        fb, defOf: () => null, imageCache: imgCache,
        docOf: (name) => JSON.parse(fs.readFileSync(path.join(A4, 'images', `${name}.json`), 'utf8')),
      });
      const env = {
        maxFrame: (slot, action, sub) => spMaxFrame(defs[slot], action, sub),
        drawSprite: ({ slot, action, dir, frame, x, y }) => {
          calls.push([0x2c + 0x48 * slot, -1, action, dir, cursorFrameCell4(slot), frame, x, y, 0x12]);
          const frameRef = { value: frame };
          const spr = sprites[slot];
          spDrawEff(oenv.gfx, defs[slot], (child, subIdx) => oenv.images.handle(spr.containers[child], subIdx), action, dir, frameRef, x, y, -1, -1, false);
          drawnParts += 1;
          return frameRef.value & 0xff;
        },
        onOkKey: (id) => { log.push(['okKey', id]); doKeys += 1; },
        onMoveEdge: (d) => { log.push(['moveEdge', d]); },
        checkObject: () => { log.push(['checkObject']); },
        okCounter: { get: () => counter.v, set: (v) => { counter.v = v; } },
        mission: (id, v) => { log.push(['mission', id, v]); },
      };
      sane();
      if (st.op === 'draw' || st.op === 'effect') {
        noise565(st.seed, px);
        oenv.gfx.reset();
        if (st.op === 'draw') drawCursor4(c, fx, env); else drawEffect4(c, fx, mapCur, env, true);
        const sha = crypto.createHash('sha256').update(Buffer.from(px.buffer, px.byteOffset, px.byteLength)).digest('hex');
        assert.equal(sha, st.sha, `case ${ci} step ${si} ${st.op} surface`);
        draws += 1;
      } else if (st.op === 'proc') procCursor4(c, env);
      else if (st.op === 'press') {
        pressOkKey4(c, env);
        assert.equal(counter.v, st.gd192d, `case ${ci} step ${si} press gd+0x192d`);
      } else if (st.op === 'setmot') setCursorMot4(c, ...st.args);
      else if (st.op === 'poke') for (const [off, v] of st.poke) cw8(c, off, v);
      sane();
      assert.equal(cellsHex(c), st.cells, `case ${ci} step ${si} ${st.op} cells`);
      assert.deepEqual(log, st.log, `case ${ci} step ${si} ${st.op} callee log`);
      assert.deepEqual(calls, st.calls.map((k) => [k[0], -1, k[2], k[3], k[4], k[5], k[6], k[7], k[8]]), `case ${ci} step ${si} ${st.op} SP_DrawSprite calls`);
      steps += 1;
    });
  }
  assert.ok(steps > 1500, `${steps} steps`);
  assert.ok(draws > 400 && drawnParts > 50 && doKeys > 5, `draws ${draws}, sprite draws ${drawnParts}, dispatches ${doKeys}`);
  void CUR4;
});
