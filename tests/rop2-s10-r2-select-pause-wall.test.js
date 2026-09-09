/** Pack-2 S10-04 (round 2): opening the notebook over a timed choice keeps the countdown time
 * since the last rendered frame.
 *
 * Native ELF libroomofprey2.arm32:
 *  - EventMgr_KeyPressed @0x3d29c: CLR (0x3d44c-0x3d464) and '7'/'9'
 *    (0x3d330-0x3d348) call EventMgr_STimerPause(1) at the wall time of the delivered key,
 *    before the notebook opens.
 *  - EventMgr_STimerPause @0x3a25c: limit > 0 gate (0x3a270-0x3a278), same-flag no-op
 *    (0x3a280-0x3a288); the pause edge (0x3a2a8-0x3a2cc) stores
 *    accum := accum - anchor + MC_knlCurrentTime() (0x3a2b0), the resume edge
 *    (0x3a298-0x3a2a0) only rewrites the anchor.
 *  - EventMgr_drawSelect @0x3d8fc: the pause flag test (0x3da94-0x3daa4) branches to
 *    STimerPause(0) (0x3dc54) and then drawSTimer (0x3db2c) runs: the first resumed frame
 *    shows and expiry-tests the folded accum.
 *
 * The test drives the production host (rop2GameSlice, the app.js select seam selectBack, the
 * '7'/'9' openRoP2ShortMenu, rop2FoldSelectTimerWall) with the real select adapter and the
 * real RoP2GameSession select clock.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import { rop2SelectTimerValue } from '../src/render/rop2/select.js';
import { rop2SkyIgnoresHash } from '../src/game/rop2/sky.js';
import { APP_SRC, buildHostHarness, extractFunction } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: STimerPause gates, pause edge and resume edge', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x3a278, 0xda000015, 'limit > 0 gate: ble'],
    [0x3a284, 0xe1530000, 'same-flag test: cmp [em+0x3b0], r0'],
    [0x3a290, 0xe5c403b0, 'strb flag -> [em+0x3b0]'],
    [0x3a298, 0xeb00fe33, 'resume edge: bl MC_knlCurrentTime'],
    [0x3a2b0, 0xeb00fe2d, 'pause edge: bl MC_knlCurrentTime'],
    [0x3a2bc, 0xe0562002, 'pause edge: subs accum - anchor'],
    [0x3a2c4, 0xe0922000, 'pause edge: adds + now'],
  ];
  for (const [addr, w, why] of pins) assert.equal(BIN.readUInt32LE(addr), w, `${addr.toString(16)}: ${why}`);
});

function bareTimedSelect(timerSec) {
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 65, operands: Uint8Array.from([timerSec, 0, 1, 2, 40, 41]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, timerSec);
  return s;
}

/** The production select seam + pause fold + short-menu opener, extracted from app.js as text. */
function makeSeams(rop2, canvas, clock, sample) {
  const start = APP_SRC.indexOf('// ---- select (op64/65) seam ----');
  const end = APP_SRC.indexOf('// ---- acquisition popup seam ----', start);
  assert.ok(start >= 0 && end > start, 'select seam text found in app.js');
  const opened = [];
  const body = `
    const rop2VmFn = (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error('missing ' + name);
      return fn;
    };
    const Date = { now: () => clock.now };
    let rop2FrameLastSample = sample.at;
    const openRoP2SelectMenuOverSelect = async (...args) => { opened.push(args); };
    const openRoP2NativeMenu = async () => false;
    ${extractFunction(APP_SRC, 'rop2FoldSelectTimerWall')}
    ${extractFunction(APP_SRC, 'openRoP2ShortMenu')}
    const seam = {
      ${APP_SRC.slice(start, end)}
    };
    return { seam, openRoP2ShortMenu, setSample(v) { rop2FrameLastSample = v; } };`;
  const made = new Function('rop2', 'canvas', 'clock', 'sample', 'opened', body)(rop2, canvas, clock, sample, opened);
  return { ...made, opened };
}

function makeHost(session, clock) {
  const canvas = { dataset: {}, width: 240, height: 400 };
  const rop2 = { session, advanceRoomTick: () => false };
  const rop2Host = {
    title: { tick() {} },
    acquisition: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
  };
  const rop2Hud = { eventZones: {
    left: { x0: 0, x1: 40, y0: 383, y1: 398 },
    right: { x0: 198, x1: 238, y0: 383, y1: 398 },
  } };
  const host = buildHostHarness()(
    rop2, canvas, createRoP2KeyLatch(), rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent,
  );
  const sample = { at: 0 };
  const seams = makeSeams(rop2, canvas, clock, sample);
  const adapter = createRoP2SelectAdapter({ canvas, publish: () => {}, session: seams.seam });
  adapter.mount();
  rop2Host.select = adapter;
  return { host, adapter, ...seams };
}

/** One admitted frame at wall time `at` that charges `ms` (rop2FrameOwnerOnce: sample = frame start). */
function frame(h, clock, at, ms) {
  clock.now = at;
  h.setSample(at);
  h.host.rop2GameSlice(ms);
}

test('S10-04: CLR keeps the 13 ms between the last frame (988 ms) and the key (1001 ms): 13 s shown', () => {
  const clock = { now: 0 };
  const s = bareTimedSelect(15);
  const h = makeHost(s, clock);
  frame(h, clock, 1000, 988);
  assert.equal(s.select.timerElapsedMs, 988, 'the last admitted frame charged 988 ms');
  clock.now = 1013; // CLR arrives 13 ms after that frame
  assert.equal(h.adapter.handleKey('CLR'), 'back');
  assert.equal(h.opened.length, 1, 'the notebook opens over the choice (production selectBack seam)');
  assert.equal(s.select.timerPaused, true);
  assert.equal(s.select.timerElapsedMs, 1001, 'STimerPause pause edge: accum includes the 13 ms before the key');
  // 60 s notebook dwell: no frame reaches the select; first resumed frame reanchors.
  frame(h, clock, 61013 + 16, 16);
  assert.equal(s.select.timerPaused, false, 'resumed');
  assert.equal(s.select.timerElapsedMs, 1001, 'the resumed frame and the dwell charge nothing');
  assert.equal(rop2SelectTimerValue(15, s.select.timerElapsedMs).displaySeconds, 13, 'the first resumed draw shows 13');
});

test('S10-04: a second pause while paused does not charge again (same-flag no-op @0x3a284)', () => {
  const clock = { now: 0 };
  const s = bareTimedSelect(15);
  const h = makeHost(s, clock);
  frame(h, clock, 1000, 988);
  clock.now = 1013;
  h.adapter.handleKey('CLR');
  clock.now = 1500;
  h.adapter.handleKey('CLR');
  assert.equal(s.select.timerElapsedMs, 1001);
});

test('S10-04: the 7 / 9 shortcuts charge the same partial interval (@0x3d330-0x3d348)', async () => {
  for (const key of ['7', '9']) {
    const clock = { now: 0 };
    const s = bareTimedSelect(15);
    const h = makeHost(s, clock);
    frame(h, clock, 1000, 988);
    clock.now = 1013;
    assert.equal(await h.openRoP2ShortMenu(key), `short-menu-${key === '7' ? 1 : 2}`);
    assert.equal(s.select.timerElapsedMs, 1001, `key ${key}`);
    assert.equal(s.select.timerPaused, true);
  }
});

test('S10-04: a pause that folds the countdown past its end commits on the first resumed frame (drawSTimer @0x3db2c)', () => {
  const clock = { now: 0 };
  const s = bareTimedSelect(15);
  const h = makeHost(s, clock);
  frame(h, clock, 1000, 13990);
  assert.equal(s.select.closePhase, 0, 'still open at 13990 ms (display 1 s)');
  clock.now = 1012;
  h.adapter.handleKey('CLR');
  assert.equal(s.select.timerElapsedMs, 14002);
  frame(h, clock, 9000, 50);
  assert.ok(s.select.closePhase >= 1, 'the resumed frame draws the timer and takes the expiry commit');
  assert.equal(s.select.confirmedIndex, 0);
});

test('S10-04: an untimed choice charges nothing at the pause edge (limit gate @0x3a278)', () => {
  const clock = { now: 0 };
  const s = bareTimedSelect(0);
  s.select.timerTotalSec = 0;
  const h = makeHost(s, clock);
  frame(h, clock, 1000, 50);
  clock.now = 1013;
  h.adapter.handleKey('CLR');
  assert.equal(s.select.timerElapsedMs ?? 0, 0, 'untimed: STimerPause limit gate @0x3a278');
});
