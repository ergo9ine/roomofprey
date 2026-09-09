/** RoP3 (pack 3) native-parity pins — the EventMgr screen tone / mosaic lane
 *  (map-effects area): EventMgr_setPTone @0x40ed4, changePTone @0x40f94,
 *  setSTone @0x41008, changeSTone @0x410cc, setMosaic @0x418a0 and the
 *  per-frame EventMgr_procEvt @0x41140, plus the EventMgr_Render draws.
 *
 *  Golden vectors: tests/fixtures/rop3-parity-room-evtfx/native-vectors.json
 *  from tools/rop-audit/rop3-evtfx-cpu.py (Unicorn, 500 seeded sequences,
 *  nothing stubbed). After EVERY call the `_eventManager` cells
 *  +0x5a0..+0x5cf must equal src/game/rop3/evtfx3.js.
 *
 *  Differences this file pins as FIXED (the old port had):
 *   1. one invented alpha ramp ((to-from)*steps/100 per frame, 100/steps
 *      frames) for all four tone ops — native: a/b (or (to-from)/steps) per
 *      frame over b (or steps) frames counted on +0x5b9, a > 100 forcing 2
 *      frames, the overshoot clamp and the sTone change arm's +0x5bb quirk;
 *   2. the mosaic (op77) never drawn and never waited on;
 *   3. pTone and sTone painted as one overlay — native draws sTone right
 *      after Map_drawMap and pTone over the text/UI (EventMgr_Render
 *      @0x4c098 / @0x4c1b8), mosaic last (@0x4c244), event frames only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import * as E from '../src/game/rop3/evtfx3.js';
import { RoP3GameSession, rop3OffscreenStep } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { replayEvtFxCase } from './rop3-evtfx-replay.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-evtfx', 'native-vectors.json'), 'utf8'));

test('native words: the tone / mosaic routines and their draw sites', () => {
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VEC.source.sha256);
  assert.equal(u32(0x4a018), 0xebffdc48, 'tickMovie: bl EventMgr_procEvt while +0x5b8');
  assert.equal(u32(0x4c098), 0xe5d635bd, 'EventMgr_Render: ldrb r3,[r6,#0x5bd] (sTone after the map)');
  assert.equal(u32(0x4c1b8), 0xe5d635af, 'EventMgr_Render: ldrb r3,[r6,#0x5af] (pTone over the UI)');
  assert.equal(u32(0x4c244), 0xebffcbb3, 'EventMgr_Render: bl DM_ProdLcdMosaic');
  assert.equal(u32(0x41274), 0xe5d0c5bb, 'procEvt sTone change: ldrb ip,[r0,#0x5bb] (the pTone step — native quirk)');
});

test('evtfx3 replays every native tone / mosaic vector exactly', () => {
  assert.ok(VEC.cases.length >= 500);
  let steps = 0;
  for (const c of VEC.cases) {
    const trace = replayEvtFxCase(c);
    const dig = crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);
    if (dig !== c.digest) assert.fail(`${c.label}: trace differs from the guest`);
    steps += trace.length;
  }
  assert.ok(steps > 10000, `exercised ${steps} native calls`);
});

test('the corpus sTone change (70 -> 100 in 5) walks +6 per frame; the terminal overshoots to 106 (no pTone step -> no clamp)', () => {
  const fx = E.createEvtFx();
  E.evtChangeSTone(fx, false, 70, 100, 5);
  const walk = [];
  while (fx.r8(E.EVTFX.LATCH) !== 0 && walk.length < 20) { E.evtProcEvt(fx, false); walk.push(fx.r8(E.EVTFX.S_ALPHA)); }
  // the terminal frame restarts from the target and adds the step again; the
  // clamp @0x41290 is gated on the PTONE step +0x5bb (0 here), so it stays 106.
  assert.deepEqual(walk, [76, 82, 88, 94, 100, 106]);
  assert.deepEqual(E.evtSToneOps(fx, 240, 400).map((o) => o.op), ['fillAlpha']);
});

test('mosaic UM_Rand timing: two samples per VM frame inside EventMgr_Render (@0x3f1b4/@0x3f1cc), none when the event ends or skips', async () => {
  // native words: EventMgr_Render ticks the event first (@0x4c024), returns
  // on tickEvent == 0 (@0x4c02c) / the skip byte (@0x4c034), and the mosaic
  // is its last call (@0x4c244); DM_ProdLcdMosaic draws sx then sy.
  assert.equal(u32(0x4c024), 0xebffffaa, 'bl EventMgr_tickEvent');
  assert.equal(u32(0x4c244), 0xebffcbb3, 'bl DM_ProdLcdMosaic');
  assert.equal(u32(0x3f1b4), 0xeb014137, 'bl UM_Rand @0x8f698 (sx)');
  assert.equal(u32(0x3f1cc), 0xeb014131, 'bl UM_Rand @0x8f698 (sy)');
  const { RoP3GameSession } = await import('../src/game/rop3/vm-rop3.js');
  const { ROP3_PACK } = await import('../src/game/registry.js');
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const g = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0, endSections: null });
  g.enterMap(0);
  const calls = [];
  const rng = g.rng.bind(g);
  g.rng = (lo, hi) => { calls.push([lo, hi]); return rng(lo, hi); };
  g.evtFx.w8(E.EVTFX.M_LEVEL, 7);
  // room idle: GameFrame_Render never draws the mosaic
  g.wait = null; g.funcQueue = [];
  calls.length = 0;
  g.tick();
  assert.deepEqual(calls, [], 'room idle frame: no mosaic samples');
  assert.equal(g.world3Mosaic, null);
  // an event frame (a held delay): exactly the two mosaic samples, LCD 240x400 / block 7 -> rem 2, 1
  g.wait = 'delay'; g.delayTicks = 1000;
  calls.length = 0;
  g.tick();
  assert.deepEqual(calls.slice(-2), [[0, 240 % 7 - 1], [0, 400 % 7 - 1]]);
  assert.equal(g.world3Mosaic.length, 1);
  assert.deepEqual(g.world3Mosaic[0].rands.length, 2);
  // a divisible size samples 0..block>>2
  g.evtFx.w8(E.EVTFX.M_LEVEL, 8);
  calls.length = 0;
  g.tick();
  assert.deepEqual(calls.slice(-2), [[0, 2], [0, 2]]);
  // skipping: EventMgr_Render returns before any draw
  g.skipping = true;
  calls.length = 0;
  g._mosaicFrameEnd();
  assert.deepEqual(calls, []);
  assert.equal(g.world3Mosaic, null);
});

// ---------------------------------------------------------------- [P3-C06] offscreen mode byte

const mkOff = (hex, extra = []) => new RoP3GameSession({
  maps: [
    { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
      functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] }, strings: { count: 0, entries: [] } },
    ...extra,
  ],
  sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0,
});

test('[P3-C06] native words: op64/op76 arms, setBlur/setGrayScale guards, freeOffscreen, drawOffScreen, releaseRes', () => {
  for (const [va, w, why] of [
    [0x45688, 0xe1d300de, 'op64 ldrsb b0'], [0x45690, 0x13a00001, 'movne r0,#1'], [0x4569c, 0xeafff459, 'b EventMgr_setBlur'],
    [0x4547c, 0xe1d300de, 'op76 ldrsb b0'], [0x45490, 0xeafff4ac, 'b EventMgr_setGrayScale'],
    [0x42824, 0xe5d305f8, 'setBlur ldrb [em+0x5f8]'], [0x4282c, 0xe1b06c40, 'asrs (s8)'], [0x42830, 0x0a000007, 'on only from 0'],
    [0x42844, 0xe3530001, 'off: cmp #1'], [0x42848, 0x1afffff9, 'bne return'], [0x42850, 0xeaffffb3, 'b freeOffscreen'],
    [0x42858, 0xe5c355f8, 'mode := 1'], [0x4285c, 0xebffe5c2, 'bl DM_makeOffScreenBuffer'], [0x42860, 0xe1a00006, 'r0 = 0'],
    [0x42864, 0xeb00ca62, 'bl Map_drawMap(0)'], [0x4286c, 0xe1a01005, 'n = 1'], [0x4287c, 0xeaffe725, 'b DM_BoxBlurLCD'],
    [0x42768, 0xe5d345f8, 'setGrayScale ldrb'], [0x42770, 0xe1b04c44, 'asrs'], [0x42774, 0x0a000009, 'on only from 0'],
    [0x4278c, 0xe3530002, 'off: cmp #2'], [0x42790, 0x1afffff8, 'bne return'], [0x4279c, 0xeaffffe0, 'b freeOffscreen'],
    [0x427a4, 0xe5c325f8, 'mode := 2'], [0x427a8, 0xebffe5ef, 'bl DM_makeOffScreenBuffer'], [0x427b0, 0xeb00ca8f, 'bl Map_drawMap(0)'],
    [0x427c0, 0xebffde97, 'bl DM_GrayLcd'], [0x427f4, 0xeb013932, 'bl MC_grpCopyFrameBuffer (offscreen <- lcd)'],
    [0x42738, 0xe5c235f8, 'freeOffscreen: mode := 0'], [0x4273c, 0xeaffe5f8, 'b DM_releaseOffScreenBuffer'],
    [0x426c8, 0xe5d225f8, 'drawOffScreen ldrb'], [0x426d0, 0x0a00000e, 'mode 0 -> nothing'], [0x4270c, 0xeb01396c, 'bl MC_grpCopyFrameBuffer (lcd <- offscreen)'],
    [0x4a8f4, 0xebffdf8a, 'releaseRes bl freeOffscreen'], [0x4a988, 0xebffffd8, 'initValue bl releaseRes'], [0x77240, 0xebff4daa, 'Map_releaseMap bl releaseRes'],
  ]) assert.equal(u32(va), w >>> 0, `@0x${va.toString(16)}: ${why}`);
});

test('[P3-C06] rop3OffscreenStep: on only from mode 0, off only on an exact match (Unicorn lifecycle)', () => {
  const row = (m, w, on) => { const r = rop3OffscreenStep(m, w, on); return [r.mode, r.capture, r.free]; };
  assert.deepEqual([row(0, 1, true), row(0, 2, true)], [[1, true, false], [2, true, false]]);
  assert.deepEqual([row(1, 1, true), row(1, 2, true), row(2, 1, true), row(2, 2, true)], [[1, false, false], [1, false, false], [2, false, false], [2, false, false]]);
  assert.deepEqual([row(1, 1, false), row(2, 2, false)], [[0, false, true], [0, false, true]]);
  assert.deepEqual([row(0, 1, false), row(0, 2, false), row(2, 1, false), row(1, 2, false)], [[0, false, false], [0, false, false], [2, false, false], [1, false, false]]);
});

test('[P3-C06] ops 76/64 drive [em+0x5f8]: one capture Map_drawMap(0), no live map while set, resumes on the off frame; skip, map load and run reset clear it', () => {
  // op76[1] op13[3] op64[1] op64[0] op76[0] op13[3] op76[0]
  const g = mkOff('4c010d03400140004c000d034c00');
  let draws = 0;
  const inner = g._world3DrawMapInner.bind(g);
  g._world3DrawMapInner = (c) => { draws += 1; return inner(c); };
  g.enterMap(0); // the entry event's first frame runs op76[1]
  assert.deepEqual([g.offscreenMode, g.offscreenLoad.seq, g.offscreenLoad.kind, draws], [2, 1, 2, 1], 'mode 2 + ONE Map_drawMap(0) @0x427b0');
  assert.equal(g.offscreenLoad.frame, g.world3Frame, 'the capture is that draw\'s op list');
  const trace = [];
  while (!(g.wait === null && g.funcQueue.length === 0) && trace.length < 20) { draws = 0; g.tick(); trace.push([g.game.latchedOpcode, g.offscreenMode, draws]); }
  assert.deepEqual(trace, [
    [13, 2, 0], [13, 2, 0], [13, 2, 0], // no Map_drawMap @0x4c294 while set (drawOffScreen @0x4c090)
    [64, 2, 0], [64, 2, 0],             // blur on/off while grey: untouched, no draw (@0x42830 / @0x42848)
    [76, 0, 1],                         // grey off: Render reads the byte after tickEvent -> live map this frame
    [13, 0, 1], [13, 0, 1], [13, 0, 1], [76, 0, 1], [76, 0, 0],
  ]);
  assert.deepEqual(g.effects.filter((e) => e.type === 'grayScale').map((e) => e.on), [true, false, false]);
  assert.deepEqual(g.effects.filter((e) => e.type === 'blur').map((e) => e.on), [true, false]);
  assert.deepEqual(g.snapshot().offscreen, { mode: 0, seq: null });
  const k = mkOff('4c010d03400140004c000d034c00');
  k.enterMap(0);
  k.setSkipEvent(true);
  k.tick();
  assert.deepEqual([k.wait, k.offscreenMode, k.offscreenLoad], [null, 0, null], 'under skip the pair runs in one drain');
  const m = mkOff('40010d0a', [{ id: 1, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } }]);
  m.enterMap(0);
  assert.deepEqual([m.offscreenMode, m.offscreenLoad.kind], [1, 1], 'op64[1]: blur');
  m.wait = null; m.funcQueue = [];
  m.enterMap(1);
  assert.deepEqual([m.offscreenMode, m.offscreenLoad], [0, null], 'every map load: releaseRes -> freeOffscreen @0x4a8f4');
  const r = mkOff('4c010d0a');
  r.enterMap(0);
  r.wait = null; r.funcQueue = [];
  r.resetRoP3Run();
  assert.deepEqual([r.offscreenMode, r.offscreenLoad], [0, null]);
});
