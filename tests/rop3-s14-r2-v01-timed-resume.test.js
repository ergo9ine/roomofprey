/** S14-V01: resuming a timed battle choice does not commit before the next frame.
 *
 * MainFrame_GameShowNotifySM @0x6e534 only tails to SM_PlayBg. Expiry is
 * EventMgr_drawSTimer @0x48e88-@0x48ea4 on the next render. EventMgr_KeyPressed
 * @0x496d0 still moves the row while closePhase is 0. The harness drives
 * production rop3OnAppShow, then the production select handleKey.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { decodeRoP3FunctionChunk } from '../src/game/rop3/opcode.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../src/game/rop3/saves3.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';
import { functionSource, hostContext } from './helpers/rop3-s18-host.js';

function bankGet2(bank, id) {
  const byte = bank[id >> 2] ?? 0;
  return (byte >>> ((3 - (id & 3)) * 2)) & 3;
}

function session() {
  const s = new RoP3GameSession({
    maps: [{
      id: 0, imageId: 0, doors: [],
      conditions: { count: 0, chunks: [] },
      functions: { count: 0, chunks: [] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
  });
  s.enterMap(0);
  const op = decodeRoP3FunctionChunk(Uint8Array.from([0x57, 0x14, 0x2c, 0x2d, 0x2e, 0x09]))[0];
  s.execute({ id: 5, pc: 0 }, op);
  return s;
}

function showHost(s) {
  const clock = createRoP3PlayClock();
  let nowMs = 10000;
  const globals = {
    gate: { isCurrent: () => true }, token: 1,
    rop3AppHidden: false, rop3GameStarted: true, rop3Mini: null,
    rop3PumpLastTs: 0, rop3PumpCarry: 0, rop3FramePeriodMs: 50,
    rop3PumpWallLastMs: 10000, rop3PumpPerfLastMs: 10000, rop3HiddenWallMs: 0,
    rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3WallNow: () => nowMs,
    rop3MonotonicNow: () => nowMs,
    rop3PlayClock: clock,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    rop3: { session: s },
    rop3Host: { audio: { suspend() {}, resume() {} }, saves: {}, front: {} },
    rop3Shell: { menu: null, leaf: null },
    canvas: { dataset: {} },
    performance: { now: () => nowMs },
  };
  const context = hostContext(vm, globals, [
    functionSource('rop3OnAppHide'),
    functionSource('rop3OnAppShow'),
  ]);
  return {
    hide() { context.rop3OnAppHide(); },
    show() { context.rop3OnAppShow(); },
    at(ms) { nowMs = ms; },
  };
}

test('[S14-V01] show leaves an expired battle choice on phase 0 so DOWN+OK can change the row', () => {
  const s = session();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, 20);
  assert.equal(s.select.switchBase, 9);
  s.moveSelectCursor(-s.select.selected);
  s.advanceGameTime(50);
  assert.equal(s.select.selected, 0, 'the player is on the first row');
  assert.equal(s.select.timerPaused, false);

  const host = showHost(s);
  host.at(10000);
  host.hide();
  host.at(31000);
  host.show();

  assert.equal(s.select.closePhase, 0, 'GameShowNotifySM @0x6e534 does not start the fade');
  assert.equal(s.select.confirmed, false, 'show does not call setSelectOkKey');
  assert.equal(bankGet2(s.game.swSelectBytes, 36), 0, 'row 0 is not committed at show');
  assert.equal(bankGet2(s.game.swSelectBytes, 37), 0);
  assert.ok(s.select.timerElapsedMs >= 20000, 'the hidden gap is still banked onto STimer');
  assert.equal(s.select.displaySeconds, 0, 'displayed seconds already read 0');

  const select = createRoP3SelectAdapter({
    publish: () => {},
    session: {
      selectState: () => s.select,
      selectShift: (delta) => s.moveSelectCursor(delta),
      selectConfirm: (row, id, via) => s.beginSelectConfirm(row, id, via),
      selectBack: () => 'back',
      selectTimerStart: () => {},
    },
    now: () => 31000,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
  });
  select.mount();
  assert.equal(select.handleKey('down'), 'shift:1', 'KeyPressed @0x496d0 still moves the row');
  assert.equal(s.select.selected, 1);
  assert.equal(select.handleKey('OK'), 'confirm');
  assert.equal(bankGet2(s.game.swSelectBytes, 37), 1, 'row 1 writes switch 37');
  assert.equal(bankGet2(s.game.swSelectBytes, 36), 0, 'switch 36 stays clear');
});
