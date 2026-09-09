/** S18 round 2: directional double-click uses the native second clock sample.
 *
 * Native GameFrame_KeyPressed @0x50554:
 *  - 0x50594 samples MC_knlCurrentTime and stores it as _lMouseCTime and as
 *    the previous-click stamp (@0x505d4-@0x505e8),
 *  - 0x505ac samples again, and the 199 ms compare uses THIS second sample
 *    (`diff = sample2 - _lBeforClickTime`, `cmp sl,#0xc7` @0x50648).
 * A 1 ms system tick between the two calls therefore changes 199 into 200,
 * which is outside the inclusive 199 ms window.
 *
 * Tests drive the real VM world3 verb and the real host `rop3RoomIdleKeySync`
 * slice from src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { functionSource, hostContext } from './helpers/rop3-s18-host.js';

const noop = () => {};

function minimalMap() {
  return {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f000000' }] },
    strings: { count: 0, entries: [] },
  };
}

function realSession() {
  const s = new RoP3GameSession({
    maps: [minimalMap()], sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('S18-10: world3KeyDown compares the independent second sample, keeping sample 1 as the next previous stamp', () => {
  const s = realSession();
  s.world3KeyDown(-3, 801); // previous same-direction press
  s.world3KeyUp();
  s.world3KeyDown(-3, 1000, 1001); // hold stamp 1000, compare sample 1001
  assert.equal(s.world3.isDoubleClick, 0, '1001 - 801 = 200 > 199: no acceleration');
  assert.equal(s.world3.mouseCTime, 1000, '_lMouseCTime keeps the FIRST sample');
  assert.equal(s._world3BeforeClick, 1000, 'the saved previous-click stamp is sample 1');
});

test('S18-10: the host takes both wall samples at the key event', () => {
  const real = realSession();
  const samples = [801, 801, 1000, 1001];
  const context = hostContext(vm, {
    rop3: { session: {
      wait: null, mapId: 0, game: { titleBannerStep: -1 },
      world3KeyDown: (code, now, compare) => real.world3KeyDown(code, now, compare),
    } },
    rop3WorldNav: { mapId: 0, cursor: {} }, rop3ResetWorldNav: noop,
    rop3RoomKeyGateOpen: () => true, rop3PublishIdleNav: noop,
    rop3WallNow: () => (samples.length ? samples.shift() : 1001),
    performance: { now: () => 1001.6 },
    ROP3W: { rop3WorldView: () => ({ cursor: { edgeDir: 0, eventId: -999 } }) },
    ROP3_EDGE_NONE: 0, canvas: { dataset: {} },
  }, [functionSource('rop3RoomIdleKeySync')]);
  context.rop3RoomIdleKeySync('left');
  real.world3KeyUp();
  context.rop3RoomIdleKeySync('left');
  assert.equal(samples.length, 0, 'the second press consumed two wall samples');
  assert.equal(real.world3.isDoubleClick, 0,
    'the host compare uses the later sample (200 ms), not the hold stamp (199 ms)');
});
