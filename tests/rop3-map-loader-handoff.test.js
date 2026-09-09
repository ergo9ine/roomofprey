/** Pack-3 map transitions: the retiring event tick only REQUESTS the loader.
 *
 *  Native EventMgr_tickEvent @0x4bed4 ends a finished script by calling
 *  EventMgr_initTemp and then testing the pending _mapToLoad: a value >= 0
 *  only calls LoadFrame_setLoadWhat(4) (@0x4bf90-@0x4bfa0, callee @0x6d750).
 *  The map swap happens in LoadFrame_Process @0x6d8cc on a later frame
 *  (GameFrame_changeFreeRes @0x50d7c / changeLoadRes @0x50d48 at
 *  0x6d974-0x6d978), and LoadFrame_Finalize @0x6d894 dispatches
 *  EventMgr_onMsgMapLoaded @0x4c468, which runs the destination condition
 *  chunk 0. EventMgr_curScrCheck @0x49cd4 takes the same request-only tail
 *  when a moving-camera script tail finishes (@0x49cfc-@0x49d14).
 *
 *  Port defect: postDrain emitted mapLoad and called enterMap in the same
 *  tick, so the destination entry ran inside the retiring event frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: request-only in tickEvent, load + entry in the loader frame', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x4bf90, 0xe1d330f0, 'tickEvent: ldrsh r3,[_mapToLoad]'],
    [0x4bf94, 0xe3530000, 'tickEvent: cmp r3,#0 (pending?)'],
    [0x4bf9c, 0xe3a00004, 'tickEvent: mov r0,#4'],
    [0x4bfa0, 0xeb0085ea, 'tickEvent: bl LoadFrame_setLoadWhat'],
    [0x6d764, 0xe5820000, 'setLoadWhat: str r0,[r2] (_loadWhat := 4)'],
    [0x6d8cc, 0xe92d4070, 'LoadFrame_Process entry'],
    [0x6d974, 0xebff8d00, 'Process case 4: bl GameFrame_changeFreeRes'],
    [0x6d978, 0xebff8cf2, 'Process case 4: bl GameFrame_changeLoadRes'],
    [0x6d894, 0xebff7af3, 'Finalize loadWhat 4: bl EventMgr_onMsgMapLoaded'],
    [0x4c468, 0xe92d4010, 'EventMgr_onMsgMapLoaded entry'],
    [0x7d58c, 0xe3a00004, 'MiniGame_ExitMiniGame: mov r0,#4 (loadWhat)'],
    [0x7d5a0, 0xebffc06a, 'MiniGame_ExitMiniGame: bl LoadFrame_setLoadWhat'],
    [0x7ea68, 0xebffbe9a, 'timerCB: bl MainFrame_Process (same frame)'],
    [0x7ea6c, 0xebffbef8, 'timerCB: bl MainFrame_Render (same frame)'],
    [0x51e2c, 0xe3a00000, 'GameFrame_Render: mov r0, #0 (drawTimer arg 0)'],
    [0x51e30, 0xebfffd19, 'GameFrame_Render: bl GameFrame_drawTimer'],
    [0x4fa24, 0xe28cc001, 'GameFrame_drawTitle: add ip, ip, #1 (increments AFTER draw)'],
    [0x4fa28, 0xe5c3c41c, 'GameFrame_drawTitle: strb ip, [r3, #0x41c]'],
    [0x41f64, 0xe3a00001, 'EventMgr_OnMsgEvent: mov r0, #1 (pause clocks)'],
    [0x41f68, 0xeb00385b, 'EventMgr_OnMsgEvent: bl GameFrame_TimerPause'],
    [0x4c480, 0xea000fc8, 'EventMgr_onMsgMapLoaded: b GameFrame_SetElementFunc'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/** Scene 0 exits through op61(1); scene 1's entry chunk queues function 0 =
 *  op87 [0][1][2][3][group 0], so the destination entry is observable as a
 *  live choice on the new map. */
const SCENE1_ENTRY = '570001020300';
function twoSceneSession() {
  const mk = (id, conds, funcs) => ({
    id, sceneId: id, imageId: 0, doors: [], sprites: [],
    conditions: { count: conds.length, chunks: conds.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  });
  const maps = [
    mk(0, ['00'], ['3d01']), // function 0 = op61(1)
    mk(1, ['00'], [SCENE1_ENTRY]),
  ];
  const s = new RoP3GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('the retiring event tick requests the loader; the destination entry waits one frame', () => {
  const s = twoSceneSession();
  assert.equal(s.mapId, 0);
  // Scene 0's entry script ran op61 during enterMap and parked on the yield.
  assert.equal(s.wait, 'yield');
  assert.equal(s.pendingMapId, 1);

  // Frame F+1: EventMgr_tickEvent drains the script, initTemp, setLoadWhat(4).
  s.tick(50);
  assert.equal(s.wait, 'loader', 'the loader owns the frame, the event is gone');
  assert.equal(s.mapId, 0, 'the old map and its state are still live');
  assert.equal(s.select, null, 'the destination entry has NOT run');
  const load = s.effects.find((e) => e.type === 'mapLoad');
  assert.deepEqual([load.mapId, load.targetMapId, load.loadWhat], [0, 1, 4], 'setLoadWhat(4) @0x4bfa0');
  assert.ok(!s.effects.some((e) => e.type === 'mapEnter' && e.mapId === 1), 'no destination map-enter on the request frame');

  // Frame F+2: LoadFrame_Process + Finalize -> onMsgMapLoaded (entry chunk 0).
  s.tick(50);
  assert.equal(s.mapId, 1, 'the loader frame swaps the map');
  assert.ok(s.effects.some((e) => e.type === 'mapEnter' && e.mapId === 1), 'arrival tails ran');
  assert.equal(s.wait, 'select', 'the destination entry chunk ran and parked on its choice');
  assert.equal(s.select.opcode, 87);
});

test('the loader frame services exactly one VM frame and never re-requests itself', () => {
  const s = twoSceneSession();
  s.tick(50); // request
  assert.equal(s.mapId, 0, 'request frame only');
  s.tick(50); // load
  assert.equal(s.wait, 'select');
  s.tick(50);
  s.tick(50);
  assert.equal(s.mapId, 1);
  assert.equal(s.effects.filter((e) => e.type === 'mapLoad').length, 1, 'one request per transition');
});

/** map 0: op61(1). map 1: entry op62 (title) or an empty function, with its
 *  own image size so the destination's Map_drawMap op list is identifiable. */
function renderHandoffSession({ entry = '3e', imageId = 1, dims = { w: 200, h: 300 } } = {}) {
  const mk = (id, img, condHex, funcs) => ({
    id, sceneId: id, imageId: img, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: condHex }] },
    functions: { count: funcs.length, chunks: funcs.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  });
  const maps = [mk(0, 0, '00', ['3d01']), mk(1, imageId, '00', [entry])];
  const s = new RoP3GameSession({
    maps, sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }], [imageId, dims]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('the loader frame renders the destination in the same frame (timerCB Process then Render)', () => {
  const s = renderHandoffSession();
  s.tick(50); // F+1: request only
  assert.equal(s.wait, 'loader');
  const imgsBefore = (s.world3Frame ?? []).filter((o) => o.op === 'mapImg');
  assert.ok(!imgsBefore.some((o) => o.w === 200 && o.h === 300), 'the retiring frame cannot hold the destination map');

  s.tick(50); // F+2: LoadFrame_Process -> Finalize -> the same frame's Render
  assert.equal(s.mapId, 1, 'the loader frame swapped the map');
  assert.equal(s.wait, 'title', 'op62 parked the destination entry');
  const imgs = (s.world3Frame ?? []).filter((o) => o.op === 'mapImg');
  assert.equal(imgs.length, 1, 'the destination Render drew Map_drawMap once');
  assert.deepEqual([imgs[0].w, imgs[0].h], [200, 280], 'the cached world3Frame holds the FRESH map, not the retiring fill');
  assert.equal(s.game.titleBannerStep, 0, 'the destination Render leaves drawTitle at v=0 (GameFrame_drawTitle 0x4f978 increments AFTER draw; next frame advances to 1)');
  s.tick(50); // next frame advances drawTitle
  assert.equal(s.game.titleBannerStep, 1, 'the next frame advances drawTitle v=0 -> 1');
});

test('the loader frame runs no GameFrame_Process/input pass', () => {
  const s = renderHandoffSession({ entry: '' }); // idle destination
  s.game.timer2.limitMs = 60000;
  s.game.timer2.elapsedMs = 1000;
  s.game.timer2.paused = true;
  s.game.timer2.loaded = true;

  s.tick(50); // request
  assert.equal(s.wait, 'loader');
  assert.equal(s.game.timer2.elapsedMs, 1000);
  assert.equal(s.game.timer2.paused, true);

  let processCalls = 0;
  const real = s._world3KeyProc.bind(s);
  s._world3KeyProc = () => { processCalls += 1; return real(); };
  s.tick(50); // load: Render only
  assert.equal(s.mapId, 1);
  assert.equal(s.wait, null, 'the empty entry leaves the room idle');
  assert.equal(processCalls, 0, 'LoadFrame_Process is not a GameFrame_Process pass');
  assert.equal(s.game.timer2.paused, true, 'stays paused on the load frame (no TimerPause(0) in LoadFrame)');
  assert.equal(s.game.timer2.elapsedMs, 1000, 'stays unbanked on the load frame');
  s.tick(50); // the NEXT frame is the first GameFrame_Process
  assert.equal(processCalls, 1);
  assert.equal(s.game.timer2.paused, false, 'resumes on the next frame (GameFrame_Process @0x50074 unpauses)');
  assert.equal(s.game.timer2.elapsedMs, 1000, 'the resume frame re-anchors');

  // An already-due expiry converts on the load frame via GameFrame_Render @0x51e30 drawTimer(0)
  const s2 = renderHandoffSession({ entry: '' });
  s2.game.timer2.limitMs = 60000;
  s2.game.timer2.elapsedMs = 60000; // already due
  s2.game.timer2.paused = true;
  s2.game.timer2.loaded = true;
  s2.tick(50); // request
  assert.equal(s2.wait, 'loader');
  s2.tick(50); // load: GameFrame_Render polls drawTimer(0)
  assert.ok(s2.effects.some((e) => e.type === 'timerExpiry' && e.eventBit === 44),
    'an already-due expiry converts on the load frame via GameFrame_Render @0x51e30 drawTimer(0)');
  assert.equal(s2.game.timer2.limitMs, 0, 'TimerOff ran on the load frame');
});

/** Shipped scene 9 function 12 (minor-game launch: op23 slot 0 at offset 16). */
const SCENE9_F12 = '02db00be000538026138ff6260610001170000';

test('MiniGame_ExitMiniGame only requests loader4; the origin entry runs on the loader frame', () => {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: SCENE9_F12.length / 2, hex: SCENE9_F12 }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  assert.equal(s.wait, 'screenFx', 'F12 opens with its screen effect before op23@16');
  for (let i = 0; i < 400 && s.wait !== 'minigame'; i += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else s.tick(50);
  }
  assert.equal(s.wait, 'minigame');
  assert.equal(s.pendingRequest.slot, 0);

  s.resolveMinigame({ id: 0, outcome: 'success' });
  assert.equal(s.wait, 'loader', 'ExitMiniGame @0x7d5a0 sets loadWhat 4; it does not enter the map');
  assert.equal(s.mapId, 0, 'the origin map is still live until the loader frame');
  assert.deepEqual(s._rop3Loader, { kind: 4, reason: 'minigame-return', targetMapId: 0 }, 'loadWhat 4 request');
  assert.equal(s.effects.filter((e) => e.type === 'mapEnter').length, 1, 'only the initial entry so far');

  s.tick(50); // the loader frame: Process (map + entry chunk) then Render
  assert.equal(s.mapId, 0, 'origin re-entered');
  assert.equal(s.effects.filter((e) => e.type === 'mapEnter').length, 2, 'the origin entry chunk re-ran');
  assert.equal(s.wait, 'screenFx', 'the re-entered entry parks on its own effect (never a bare yield at exit)');
});
