/** RoP3 (pack 3) native-parity pins — the map CAMERA, the world CURSOR and
 *  Map_drawMap (room-draw / camera / map-effects / world-input area).
 *
 *  Native: .analysis/rop3/native/guest3.arm32 (text VA == file offset).
 *  Golden vectors: tests/fixtures/rop3-parity-room-camera/native-vectors.json
 *  from tools/rop-audit/rop3-world-cpu.py — Unicorn runs the guest's own
 *  Map_* setters, Map_procCamera @0x766f0, Map_procMovingCamera @0x76604,
 *  Map_initVar @0x71600, Map_drawMap @0x751f4 and the Cursor_* routines over
 *  800 seeded random sequences; after EVERY call the whole 0x104-byte camera
 *  block, the 0x26-byte cursor block, _iCameraState, the cursor globals and
 *  the ordered callee/draw log must equal src/game/rop3/world3.js's replay.
 *
 *  Differences this file pins as FIXED (the old port had):
 *   1. ops 1-5/7-9 never moved the camera or cursor (op1-4 wrote the TARGET
 *      into a draw offset; no Map_procCamera state machine at all) and never
 *      waited — native parks on the tickMovie class (@0x4ae44 epilogue);
 *   2. every map screen effect was an approximation (fade length = b frames,
 *      cover/blind/flash alpha ramps, no zoom/circle/scroll/tone states, the
 *      fade stop byte +0xe2, tone terminals) — now the guest's own cells;
 *   3. the room camera was pinned to the Map_initVar seed (no live scroll);
 *   4. the smooth-camera speed table is {2:20,5:10,10:5,20:2} (@0x74880).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { replayWorldCase } from './rop3-world-replay.mjs';
import * as W from '../src/game/rop3/world3.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-camera', 'native-vectors.json'), 'utf8'));

test('native words: the routines the vectors were taken from', () => {
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VEC.source.sha256, 'vectors match this binary');
  assert.equal(u32(0x76728), 0xe3510015, 'Map_procCamera: cmp r1,#0x15 (22 camera states)');
  assert.equal(u32(0x76c00), 0xdafffee1, 'fade: level <= 99 -> the +0xe2 stop test @0x7678c');
  assert.equal(u32(0x7678c), 0xe1d42ed2, 'ldrsb r2,[r4,#0xe2] (fade stop byte)');
  assert.equal(u32(0x76c84), 0xe060300c, 'smooth camera: dx = next - cam (Map_MoveGapXY)');
  assert.equal(u32(0x4ae4c), 0xe2555000, 'onFunctions epilogue: r5 = skip byte (0 = the op WAITS)');
  assert.equal(u32(0x4b410), 0xe3a05001, 'op3 (moving camera) continues: mov r5,#1');
  assert.equal(u32(0x4afe0), 0xe3a05001, 'ops 69/71 continue: mov r5,#1');
  assert.equal(u32(0x49fd4), 0xe3a00001, 'tickMovie map class: BUSY after Map_procCamera');
  assert.equal(u32(0x748b0), 0xea000043, 'smooth speed table idx 8 (speed 10) -> +0x79 = 5');
  assert.equal(u32(0x51e04), 0xeb009239, 'GameFrame_Render: bl Map_procCamera every idle frame');
  assert.equal(u32(0x7633c), 0xebfefeb3, 'Map_drawMap: bl Cursor_drawCursor (arg != 0)');
});

test('world3 replays every native camera / cursor / drawMap vector exactly', () => {
  assert.ok(VEC.cases.length >= 800);
  let steps = 0;
  let itemIcons = 0;
  let itemBullets = 0;
  for (const c of VEC.cases) {
    const trace = replayWorldCase(c);
    const dig = crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);
    assert.equal(dig, c.digest, `${c.label}: trace differs from the guest`);
    steps += trace.length;
    for (const t of trace) {
      for (const e of t[t.length - 1]) {
        if (e[0] === 'effect' && e[3] === 1000 + 0xab) itemBullets += 1;
        else if (e[0] === 'effect' && e[3] >= 1000 && e[3] < 1000 + 0x36) itemIcons += 1;
      }
    }
  }
  assert.ok(steps > 40000, `exercised ${steps} native calls`);
  assert.ok(itemIcons > 50 && itemBullets > 20, `item cursor draws compared (icons ${itemIcons}, bullet items ${itemBullets})`);
});

test('Map_initVar: DP rect / show box / centred camera from the live LCD', () => {
  const w = W.createRoP3World({ lcdW: 240, lcdH: 400 });
  W.mapLoad(w, 480, 560);
  const v = W.rop3WorldView(w);
  assert.deepEqual([v.dpX, v.dpY, v.dpW, v.dpH], [0, 45, 240, 280]);
  assert.deepEqual([v.showX, v.showY, v.showW, v.showH], [0, 45, 240, 280]);
  assert.deepEqual([v.camX, v.camY, v.maxCamX, v.maxCamY], [120, 140, 240, 280]);
});

test('smooth camera walks at the +0x79 speed and releases on arrival', () => {
  const w = W.createRoP3World();
  W.mapLoad(w, 480, 280);
  W.mapSetEvtSmoothCamera(w, 0, 0, 10, 0); // speed 10 -> 5 px/frame
  assert.equal(w.cameraState, 1);
  const xs = [];
  while (w.cameraState !== 0 && xs.length < 100) { W.mapProcCamera(w); xs.push(W.rop3WorldView(w).camX); }
  assert.equal(xs[0], 115, 'first frame moves 5 px');
  assert.equal(xs.at(-1), 0, 'lands on the revised target (x - showW/2 clamped to 0)');
  assert.equal(W.mapIsEffOn(w), 0);
});

test('room-idle OK press: the event runs INSIDE the frame\'s Map_drawMap (checkAndDoEvent @0x4be10 ticks it at @0x4be3c), not on a later frame', async () => {
  assert.equal(u32(0x4bec4), 0xebffffd1, 'EventMgr_OnEventMsgOkKey: bl EventMgr_checkAndDoEvent');
  assert.equal(u32(0x4be3c), 0xeb000024, 'EventMgr_checkAndDoEvent: bl EventMgr_tickEvent (first tick, same frame)');
  assert.equal(u32(0x4be50), 0xebffd83f, 'EventMgr_checkAndDoEvent: bl EventMgr_OnMsgEvent only while it keeps running');
  assert.equal(u32(0x51e0c), 0xeb008cf8, 'GameFrame_Render: bl Map_drawMap');
  const { RoP3GameSession } = await import('../src/game/rop3/vm-rop3.js');
  const { ROP3_PACK } = await import('../src/game/registry.js');
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const g = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 280 }]]), gamePack: ROP3_PACK, clearCount: 0, endSections: null });
  g.enterMap(0);
  g.game.titleBannerStep = -1;
  g.tick(); // GameFrame_SetElementFunc shows the cursor
  const v = W.rop3WorldView(g.world3);
  g.game.zones = [{ x: v.cursor.x - 10, y: v.cursor.y - 10, w: 20, h: 20, eventId: 7, enabled: true }];
  const order = [];
  g.dispatchEvent = (t, id) => { order.push(['dispatch', t, id, g._world3InDraw === true, g._mainFrameCount]); return true; };
  W.cursorPressOkKey(g.world3);
  let frames = 0;
  while (!order.some((e) => e[0] === 'dispatch') && frames < 40) { g.tick(); frames += 1; }
  const d = order.find((e) => e[0] === 'dispatch');
  assert.ok(d, 'the press animation dispatched');
  assert.deepEqual(d.slice(0, 4), ['dispatch', 2, 7, true], 'dispatched from inside the draw (no next-frame latch)');
  assert.equal(g.world3LastDispatch.verb, 'dispatchEvent(2,7)');
});

test('[P3-C08] Map_EffdrawMap replays the guest on all 800 camera states (Unicorn: GM_DrawEffectClip + Objects_drawObject logs)', () => {
  const words = [
    [0x4c294, 0xeb00a3d6, 'Render: bl Map_drawMap'], [0x4c298, 0xe5d63452, 'ldrb [em+0x452]'], [0x4c2a0, 0x0affff7b, 'latch 0 -> skip'],
    [0x4c2a4, 0xe5d60456, 'ldrb [em+0x456] (s8 effect)'], [0x4c2b4, 0xe19610f3, 'ldrsh [em+0x454] (alpha)'], [0x4c2bc, 0xeb00a23b, 'bl Map_EffdrawMap'],
    [0x4c08c, 0x0a000080, 'offscreen byte 0 -> the live-map branch'],
    [0x74c44, 0xe5d32076, 'covered +0x76'], [0x74c50, 0xe5d3b0cc, 'deleted +0xcc'], [0x74cd8, 0xe3a0e010, 'mode 0x10'],
    [0x74d38, 0xebff9c08, 'bl GM_DrawEffectClip'], [0x74e20, 0xe3a07001, 'def hold 1'], [0x74e34, 0xeb003b20, 'def bl Objects_drawObject'],
    [0x75120, 0xe3a08001, 'top hold 1'], [0x75134, 0xeb003a60, 'top bl Objects_drawObject'], [0x7517c, 0xe3a09001, 'par hold 1'],
    [0x751a4, 0xe3a00005, 'par kind 5'], [0x751c0, 0xeb003a3d, 'par bl Objects_drawObject'],
  ];
  for (const [va, w, why] of words) assert.equal(u32(va), w, `@0x${va.toString(16)} ${why}`);
  const E = [17, 0, -1, 5, -128]; const A = [255, 50, 100, 18];
  const all = []; let hidden = 0; let objects = 0;
  VEC.cases.forEach((c, i) => {
    const t = replayWorldCase(c);
    const w = W.createRoP3World({ lcdW: c.lcd[0], lcdH: c.lcd[1] });
    w.cam.set(Buffer.from(t[t.length - 1][1], 'hex')); // the camera block after the case's last native step
    const lists = { def: c.lists.def, top: c.lists.top, par: c.lists.par, col: (k, j) => c.cols[`${k}:${j}`] ?? [0, 0, 0, 0] };
    const L = W.mapEffdrawMap(w, E[i % 5], A[i % 4], lists).map((o) => (o.op === 'effMapImg'
      ? ['clip', o.x, o.y, o.w, o.h, o.sx, o.sy, 16, 0, 100, 100, o.blend, o.alpha, 5, 9]
      : ['object', o.kind, o.idx, o.x, o.y, o.effect, o.alpha, 1]));
    all.push(L);
    if (L.length === 0) hidden += 1;
    objects += L.filter((l) => l[0] === 'object').length;
  });
  assert.deepEqual([all.length, hidden, objects], [800, 331, 2826]);
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(all)).digest('hex').slice(0, 16), '9f36b74d3ce1d086');
});
