/** RoP4 native-parity pins - the EventMgr screen tone / mosaic lane (map-effects area):
 *  EventMgr::SetPTone @0x7de60, ChangePTone @0x7df30, SetSTone @0x7df98, ChangeSTone @0x7e06c,
 *  SetMosaic @0x7e738 and the per-frame EventMgr::ProcEvt @0x7e0e0, plus the PostRender / PreRender draw
 *  sites (@0x8a55c pTone, @0x8a5e4 mosaic, @0x8a9fc sTone).
 *
 *  Golden vectors: tests/fixtures/rop4-parity-room/evtfx-vectors.json from
 *  tools/rop-audit/rop4-evtfx-cpu.py (Unicorn, 500 seeded sequences, nothing stubbed). After EVERY call the
 *  EventMgr cells +0x750..+0x77f must equal src/game/rop4/evtfx4.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import * as E from '../src/game/rop4/evtfx4.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'evtfx-vectors.json'), 'utf8'));
const hex = (b) => Buffer.from(b).toString('hex');

export function replayEvtFxCase(c) {
  const fx = E.createEvtFx4();
  let skip = 0;
  const trace = [];
  for (const [name, ...a] of c.ops) {
    switch (name) {
      case 'skip': skip = a[0]; break;
      case 'poke': fx.w8(a[0], a[1]); break;
      case 'loop': for (let i = 0; i < a[0]; i += 1) E.evtProcEvt4(fx, skip !== 0); break;
      case 'EventMgr::SetPTone': E.evtSetPTone4(fx, skip !== 0, a[0], a[1] >>> 0, a[2], a[3], a[4]); break;
      case 'EventMgr::SetSTone': E.evtSetSTone4(fx, skip !== 0, a[0], a[1] >>> 0, a[2], a[3], a[4]); break;
      case 'EventMgr::ChangePTone': E.evtChangePTone4(fx, skip !== 0, a[0], a[1], a[2]); break;
      case 'EventMgr::ChangeSTone': E.evtChangeSTone4(fx, skip !== 0, a[0], a[1], a[2]); break;
      case 'EventMgr::SetMosaic': E.evtSetMosaic4(fx, skip !== 0, a[0], a[1]); break;
      default: throw new Error(`no JS twin for ${name}`);
    }
    trace.push([name, hex(fx.bytes)]);
  }
  return trace;
}

test('native words: the tone / mosaic routines and their draw sites', () => {
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VEC.source.sha256);
  assert.equal(u32(0x7e0e0), 0xe5d03768, 'ProcEvt: ldrb r3,[r0,#0x768] (the state byte)');
  assert.equal(u32(0x7e738), 0xe5d037c5, 'SetMosaic: ldrb r3,[r0,#0x7c5] (the skip byte)');
  assert.equal(u32(0x86e68), 0xe5d437c5, 'TickMovie hold tail: ldrb r3,[r4,#0x7c5] (eats the skip byte BEFORE ProcEvt)');
  assert.equal(u32(0x86e7c), 0xebffdc97, 'TickMovie hold tail: bl EventMgr::ProcEvt');
  assert.equal(u32(0x86e58), 0xe5d43776, 'TickMovie case 95: ldrb r3,[r4,#0x776] (the frame gate)');
  assert.equal(u32(0x7e1a8), 0xe5d037c5, 'ProcEvt mosaic arm: ldrb r3,[r0,#0x7c5] (zeroes the gate ONLY when skipping)');
  assert.equal(u32(0x7e1b4), 0x15c03776, 'ProcEvt mosaic arm: strbne r3,[r0,#0x776]');
  assert.equal(u32(0x7e270), 0xe5d02767, 'ProcEvt sTone change: ldrb r2,[r0,#0x767] (the pTone step - native quirk)');
  assert.equal(u32(0x8a55c), 0xe5d4375c, 'PostRender: ldrb r3,[r4,#0x75c] (pTone over the UI)');
  assert.equal(u32(0x8a5e4), 0xe5d4c774, 'PostRender: ldrb ip,[r4,#0x774] (mosaic last)');
  assert.equal(u32(0x8a61c), 0xeb004c19, 'PostRender: bl GrpMgr::ProdLcdMosaic');
  assert.equal(u32(0x8a9fc), 0xe5d43769, 'PreRender: ldrb r3,[r4,#0x769] (sTone straight after Map::DrawMap)');
});

test('evtfx4 replays every native tone / mosaic vector exactly', () => {
  assert.ok(VEC.cases.length >= 500);
  let steps = 0;
  for (const c of VEC.cases) {
    const trace = replayEvtFxCase(c);
    const dig = crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);
    if (dig !== c.digest) assert.fail(`${c.label}: trace differs from the ARM code (digest ${c.digest} vs ${dig})`);
    steps += trace.length;
  }
  assert.ok(steps > 10000, `exercised ${steps} native calls`);
});

// ---- GrpMgr::ProdLcdMosaic @0x9d688 (PostRender @0x8a61c) on a real 400x240 565 surface ----
import { createSurface4 } from '../src/render/rop4/prim565.js';
import { mosaic4 } from '../src/render/rop4/roomfx.js';

const MOSAIC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'mosaic-vectors.json'), 'utf8'));

function noise(seed, fb) {
  let s = (seed >>> 0) || 1;
  for (let i = 0; i < fb.px.length; i += 1) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    fb.px[i] = s >>> 16;
  }
}

test('native words: ProdLcdMosaic (UM_Rand sx then sy; idivmod w % block; the rect clip)', () => {
  assert.equal(u32(0x9d688), 0xe92d4ff0, 'push {r4-fp, lr}');
  assert.equal(u32(0x9d6dc), 0xeb010cf5, 'bl __aeabi_idivmod (w % block)');
  assert.equal(u32(0x9d6ec), 0xeb010cf1, 'bl __aeabi_idivmod (h % block)');
  assert.equal(u32(0x9d704), 0xeb00d458, 'bl UtilMgr::UM_Rand (sx, 0..w%block-1)');
  assert.equal(u32(0x9d71c), 0xeb00d452, 'bl UtilMgr::UM_Rand (sy, 0..h%block-1)');
  assert.equal(u32(0x9da58), 0xe3a00000, 'remainder-free arm: UM_Rand(0, block >> 2) (@0x9da5c asr r1,r5,#2)');
  assert.equal(u32(0x9d904), 0xe5940008, 'ldr r0,[r4,#8]: the clip context, set only when a remainder exists');
});

test('mosaic4 replays GrpMgr::ProdLcdMosaic bit for bit (surface sha256 + the UM_Rand sequence)', () => {
  assert.ok(MOSAIC.cases.length >= 160);
  for (const [ci, c] of MOSAIC.cases.entries()) {
    const fb = createSurface4(400, 240);
    noise(c.seed, fb);
    let rng = c.rng >>> 0;
    const log = [];
    const rand = (lo, hi) => {
      rng = (Math.imul(rng, 0x41c64e6d) + 0x3039) >>> 0;
      const v = lo + ((rng >>> 16) % (hi - lo + 1));
      log.push([lo, hi, v]);
      return v;
    };
    const [x, y, w, h] = c.rect;
    mosaic4(fb, x, y, w, h, c.block, rand);
    assert.deepEqual(log, c.rands, `case ${ci} rand sequence`);
    const sha = crypto.createHash('sha256').update(Buffer.from(fb.px.buffer, fb.px.byteOffset, fb.px.byteLength)).digest('hex');
    assert.equal(sha, c.sha256, `case ${ci} rect ${c.rect} block ${c.block}`);
  }
});

// ---- EventMgr::PostRender @0x8a464 / PreRender @0x8a924: the planned tone / mosaic draw calls ----
import { hexColorAlpha4, change255Alpha4 } from '../src/render/rop4/mapdraw.js';

const DRAW = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'evtfx-draw-vectors.json'), 'utf8'));

function planToCalls(ops) {
  return ops.map((o) => {
    if (o.op === 'fillAlpha') return ['fillA', o.x, o.y, o.w, o.h, hexColorAlpha4(change255Alpha4(o.alphaPct), o.color)];
    if (o.op === 'fillBlend') return ['fillB', o.x, o.y, o.w, o.h, o.mode, hexColorAlpha4(0xff, o.color)];
    if (o.op === 'fillBlendAlpha') return ['fillB', o.x, o.y, o.w, o.h, o.mode, hexColorAlpha4(change255Alpha4(o.alphaPct), o.color)];
    return ['mosaic', o.x, o.y, o.w, o.h, o.block];
  });
}

test('the tone / mosaic draw plans equal the calls the ARM PostRender / PreRender make (cells + camera view rect randomised)', () => {
  assert.ok(DRAW.cases.length >= 400);
  let calls = 0;
  for (const [ci, c] of DRAW.cases.entries()) {
    const fx = E.createEvtFx4();
    Buffer.from(c.cells, 'hex').forEach((v, i) => { fx.bytes[i] = v; });
    const view = { x: c.view[0], y: c.view[1], w: c.view[2], h: c.view[3] };
    // PostRender: pTone over the UI @0x8a55c, the mosaic last @0x8a5e4
    const post = planToCalls([...E.evtPToneOps4(fx, view), ...E.evtMosaicOps4(fx, view)]);
    assert.deepEqual(post, c.post, `case ${ci} PostRender`);
    // PreRender: the full-LCD black clear @0x8a9a8, then the sTone straight after Map::DrawMap @0x8a9fc
    const pre = [['fillA', 0, 0, 400, 240, 0xff000000], ...planToCalls(E.evtSToneOps4(fx, view))];
    assert.deepEqual(pre, c.pre, `case ${ci} PreRender`);
    calls += post.length + pre.length;
  }
  assert.ok(calls > 800);
});
