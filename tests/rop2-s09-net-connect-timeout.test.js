/** S09-35 — the connecting notice waits the native 60000 ms, at 5 FPS.
 *
 *  Native Network_Connect applies MyTimer_setFrameRateNet @0x68b58
 *  (5 FPS -> 200 ms per rendered frame). Network_CheckConnTime @0x6978c
 *  subtracts the 64-bit _iNetConTime anchor from MC_knlCurrentTime
 *  (@0x697ac-0x697bc), compares against 0xea60=60000 and keeps waiting with
 *  BLS when equal (@0x69808-0x69814): only elapsed > 60000 reaches
 *  Network_Error. The first 200 ms frame after 60000 is 60200 ms.
 *
 *  NetMenu_Render state 2 @0x6c2a4 advances the SPR_CONN cell once per
 *  200 ms frame (@0x6c31c).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { ROP2_MAIN_MENU_ROWS, ROP2_NET_CONNECTING } from '../src/render/rop2/title.js';
import { ROP2_DRAW_BACK } from '../src/render/rop2/menu.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { setRoP2NetworkCadence, getRoP2FrameSliceMs } from '../src/game/rop2/cadence.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });

function openConnecting() {
  let wall = 1000;
  setRoP2NetworkCadence(false);
  const adapter = createRoP2TitleAdapter({
    gameTickMs: 50,
    content: () => content,
    publish: () => {},
    now: () => wall, // Network_CheckConnTime @0x6978c samples MC_knlCurrentTime
    networkCadence: (on) => setRoP2NetworkCadence(on),
    session: {
      titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: () => {},
      titleCashOwned: () => ({ keywordKey: false, profileKey: false }),
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const { x, y } = ROW(3); // 'network'
  adapter.handlePointer(x, y);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(x, y), 'activate-net-menu');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'net');
  assert.equal(adapter.status().net.askConn, 0);
  assert.equal(getRoP2FrameSliceMs(), 50); // consent popup runs at 50 ms menu rate
  assert.equal(adapter.handleKey('right'), 'move'); // consent cursor -> 예
  assert.equal(adapter.status().net.askConn, 1);
  assert.equal(adapter.handleKey('OK'), 'net-attempt');
  assert.equal(adapter.status().net.netState, 2);
  assert.equal(getRoP2FrameSliceMs(), 200); // state 2 switches to 200 ms net cadence
  return {
    advance: (ms) => { wall += ms; return adapter.tick(Math.min(ms, 200)); },
    advanceWall: (ms) => { wall += ms; },
    tick: (ms) => { wall += ms; return adapter.tick(ms); },
    handleKey: (...args) => adapter.handleKey(...args),
    handlePointer: (...args) => adapter.handlePointer(...args),
    status: () => adapter.status(),
  };
}

test('connecting frames and backdrop step every 200 ms, not every 50 ms menu frame', () => {
  const a = openConnecting();
  const f0 = a.status().frames;
  const back0 = ROP2_DRAW_BACK.sweepY;
  a.advance(50 * 3);
  assert.equal(a.status().frames, f0); // 150 ms: no native frame yet
  assert.equal(a.status().net.connCell, 0); // 150 ms: no connCell step
  assert.equal(ROP2_DRAW_BACK.sweepY, back0); // backdrop didn't step
  a.advance(50);
  assert.equal(a.status().frames, f0 + 1); // 200 ms: exactly one 5 FPS frame
  assert.equal(a.status().net.connCell, 1); // one connCell advance
  assert.notEqual(ROP2_DRAW_BACK.sweepY, back0); // backdrop stepped once
  const back1 = ROP2_DRAW_BACK.sweepY;
  a.advance(50 * 4);
  assert.equal(a.status().frames, f0 + 2); // 400 ms: the second 200 ms frame
  assert.equal(a.status().net.connCell, 2);
  assert.notEqual(ROP2_DRAW_BACK.sweepY, back1); // backdrop stepped a second time
  // Cancel restores menu cadence (50 ms)
  assert.equal(a.handleKey('CLR'), 'net-cancel');
  assert.equal(a.status().net.netState, 1);
  assert.equal(getRoP2FrameSliceMs(), 50);
});

test('timeout is strictly >60000 ms (Network_CheckConnTime @0x6978c), first at 60200', () => {
  const a = openConnecting();
  // Exactly 60000 ms of 50 ms host slices: still connecting.
  for (let i = 0; i < 1200; i += 1) a.advance(50);
  assert.equal(a.status().net.netState, 2);
  assert.equal(getRoP2FrameSliceMs(), 200);
  // S23 state 24 tracks the CONN cell/accumulator (no frame-count field).
  assert.equal(a.status().net.connCell, 300 % ROP2_NET_CONNECTING.cells);
  assert.equal(a.status().net.connAccumMs, 0);
  // The next 200 ms frame (60200) crosses the deadline.
  a.advance(50 * 4);
  assert.equal(a.status().net.netState, 1);
  assert.equal(getRoP2FrameSliceMs(), 50); // timeout restored menu cadence
});

test('timeout is pure wall time: one render after a 60 s wall jump times out', () => {
  const a = openConnecting();
  a.advanceWall(60001); // wall only: no frames were rendered meanwhile
  a.advance(200); // the next admitted 5 FPS render samples MC_knlCurrentTime
  assert.equal(a.status().net.netState, 1, 'elapsed 60001 ms > 60000 times out on the next render');
});

test('timeout wall time: 500 ms deliveries reach 60 s in 120 s, not ~150 s', () => {
  const a = openConnecting();
  for (let i = 0; i < 120; i += 1) a.advance(500); // 60000 ms exactly
  assert.equal(a.status().net.netState, 2, 'elapsed == 60000 is still connecting (strict >)');
  a.advance(500);
  assert.equal(a.status().net.netState, 1, 'the next render sees 60500 ms');
});
