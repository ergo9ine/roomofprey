/** Pack-1 never-started timer gate probe (headless engine only, no browser).
 *
 * The E0 freeze job reported as an aside that "a non-running timer expires
 * without complaint" and called it a potential facade. This file pins the
 * probe the way the E0 job did: fresh session, no timer start, drive to
 * expiry, observe.
 *
 * Verdict pinned here: REAL DEFECT at the VM seam `GameSession.fireTimerExpiry`
 * (`src/game/vm.js:1087-1096`, read-only). It sets event bit 110 and dispatches
 * trigger 255 / chunk 11 unconditionally. The native reader
 * `GameFrame_drawTimer @0x3d240` returns without firing when the timer was
 * never armed: `[G+0x34]==0 -> return @0x3d27c-0x3d298` (HUD/loaded flag) and
 * `limit [G+0x8]+[G+0xc]==0 -> return @0x3d288-0x3d298`. A never-started timer
 * has both zero, so the native never reaches the expiry tail `@0x3d620`
 * (`setSwitchEvent(110,1)` + `TimerOff @0x3d1e8` + room branch
 * `checkAndDoEvent(-1,11) @0x3d63c-0x3d64c` / minigame branch
 * `GameOver_OnMsgOpen(0) @0x3d6a8`). Full disassembly notes live in
 * `.analysis/rop1/timer-gate.md`.
 *
 * Scope note: the HOST clock path (`src/app.js:7059 tickTimer`, read-only) IS
 * gated on `timerRun.running`, so the certified browser chains — which wait
 * naturally from a `{minutes:10,running:true}` prefix receipt with E110 clear
 * and falling countdown samples — still prove a timer ran. The hole is the VM
 * seam itself, which RoP2 (`src/game/rop2/vm-rop2.js:1347`) and RoP3
 * (`src/game/rop3/vm-rop3.js:1654`) both gate with a `has not reached zero`
 * throw, while RoP4 refuses outright (`halt ... unmapped`). RoP2 is the model
 * for the fix (diff in `.analysis/rop1/timer-gate.md`, NOT applied).
 *
 * Tests:
 * - `probe ...` (GREEN): demonstrate the defect; passes on today's code and
 *   must be re-pinned once the gate lands.
 * - `RED-BY-DESIGN ...` (RED): the desired gate; fails today, goes green with
 *   the fix. Run greens alone with
 *   `node --test --test-name-pattern="probe|sibling|terminal" tests/rop1-timer-gate.test.js`.
 * - `sibling ...` (GREEN): packs 2/3/4 do not have this hole.
 * - `terminal ...` (GREEN): endings 0/8's certified terminal predicates pin
 *   "timer stopped", which a never-started timer also satisfies — the smallest
 *   closing assertion is quoted in the analysis file, not applied.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession, TIMER_EVENT_CHUNK, TIMER_EVENT_BIT } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { ROP2_PACK, ROP3_PACK } from '../src/game/registry.js';
import { isTimeoutTerminalSnap } from './headless/fresh-ending0-route.mjs';
import { isEnding8TimeoutTerminalSnap } from './headless/fresh-ending8-route.mjs';

/** Minimal synthetic pack-1 map: chunk 11 enqueues F1, which sets bit 39. */
function synthMap({ id = 900, conds = null, funcs = null } = {}) {
  const c = conds ?? Object.assign(Array.from({ length: 12 }, () => ''), { 11: '02' });
  return {
    id,
    imageId: 0,
    doors: [],
    conditions: { chunks: c.map((hex, i) => ({ id: i, hex })) },
    functions: { chunks: (funcs ?? ['', '1605', '372701']).map((hex, i) => ({ id: i, hex })) },
  };
}
const synthSession = (map) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
});

function driveToIdle(session, limit = 300000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return v;
    if (n++ > limit) throw new Error(`drive stall wait=${v.wait} func=${v.funcId} pc=${v.pc}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else session.tick();
  }
}

test('probe: pack-1 constants are pack 1\'s own (chunk 11 / bit 110)', () => {
  assert.equal(TIMER_EVENT_CHUNK, 11);
  assert.equal(TIMER_EVENT_BIT, 110);
});

test('FIXED (was the defect probe): a never-started pack-1 timer no longer expires', () => {
  // This test used to assert the DEFECT: it drove a fresh session with the
  // timer never started, called fireTimerExpiry(), and pinned that the seam
  // accepted it -- setting event bit 110, running chunk 11 and publishing a
  // timerExpiry effect out of nothing. That was real: the port fired where
  // GameFrame_drawTimer @0x3d240 returns early twice ([G+0x34] == 0 @0x3d27c,
  // limit [G+0x8]+[G+0xc] == 0 @0x3d288) and never reaches its expiry tail.
  //
  // The gate is now in src/game/vm.js, so the defect assertions are inverted
  // into fix assertions: NOTHING may move.
  const s = synthSession(synthMap());
  s.loadMap(900);
  driveToIdle(s);
  assert.deepEqual(s.snapshot().timer, { minutes: 0, running: false });
  assert.equal(getSwitchEvent(s.game, TIMER_EVENT_BIT), 0, 'E110 clear before the probe');
  assert.throws(
    () => s.fireTimerExpiry(),
    /never started/,
    'the seam refuses a timer that was never started',
  );
  const end = driveToIdle(s);
  assert.equal(getSwitchEvent(s.game, TIMER_EVENT_BIT), 0, 'event bit 110 still clear -- nothing fired');
  assert.equal(((end.switches.events[4] ?? 0) & 0b10000000), 0, 'chunk 11 did NOT run');
  assert.ok(
    !s.effects.some((e) => e.type === 'timerExpiry'),
    'no timerExpiry effect published',
  );
  // A move back -- this test failing because the call SUCCEEDS -- means the
  // gate was removed and pack 1 can again fire a clock that never ran.
});

test('fireTimerExpiry refuses a never-started timer (RoP2/RoP3 model) -- was red-by-design, now GREEN', () => {
  const s = synthSession(synthMap());
  s.loadMap(900);
  driveToIdle(s);
  assert.deepEqual(s.snapshot().timer, { minutes: 0, running: false });
  assert.throws(
    () => s.fireTimerExpiry(),
    /has not reached zero|not running|never started/i,
    'the seam must gate on a genuinely running-and-expired clock',
  );
});

test('sibling pack 2 gates this correctly (model for the fix)', () => {
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  assert.throws(() => s.fireTimerExpiry(), /has not reached zero/);
});

test('sibling pack 3 gates this correctly', () => {
  const map = {
    id: 0,
    imageId: 0,
    doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f3c0000' }] },
    strings: { count: 0, entries: [] },
  };
  const g = new RoP3GameSession({
    maps: [map],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: null,
  });
  g.enterMap(0);
  assert.throws(() => g.fireTimerExpiry(), /has not reached zero/);
});

test('sibling pack 4 has no silent hole (refuses outright)', () => {
  const s = new RoP4GameSession({
    maps: [{
      id: 990,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  s.mapId = 990;
  assert.throws(() => s.fireTimerExpiry(), /unmapped/i);
});

function e0Snap(overrides = {}) {
  const events = new Array(14).fill(0);
  events[13] = 64; // E110 set
  return {
    mapId: 19,
    funcId: 29,
    wait: 'gameover',
    pendingRequest: { type: 'gameover', id: 0 },
    timer: { minutes: 0, running: false },
    clearCount: 0,
    switches: { events },
    ...overrides,
  };
}

function e8Snap(overrides = {}) {
  const events = new Array(17).fill(0);
  events[13] = 64; // E110
  events[15] = 128; // E127
  events[16] = 1; // E128
  return {
    mapId: 21,
    funcId: 0,
    wait: 'gameover',
    pendingRequest: { type: 'gameover', id: 0 },
    switches: { events },
    timer: { minutes: 0, running: false },
    clearCount: 0,
    ...overrides,
  };
}

test('terminal: ending0 predicate passes on never-started timer values (stopped != ran)', () => {
  // Quote of the assertion under test
  // (`tests/headless/fresh-ending0-route.mjs:274`):
  //   if (snap.timer?.minutes !== 0 || snap.timer?.running !== false) {
  //     return { ok:false, reason: `timer not stopped (...)` };
  //   }
  // {minutes:0,running:false} is both "stopped after a run" AND "never started":
  // the predicate cannot tell them apart.
  assert.deepEqual(isTimeoutTerminalSnap(e0Snap()), { ok: true });
  assert.deepEqual(
    isTimeoutTerminalSnap(e0Snap({ timer: { minutes: 10, running: true } })).ok,
    false,
    'only a still-running timer is rejected',
  );
});

test('terminal: ending8 predicate passes on never-started timer values (stopped != ran)', () => {
  // Quote of the assertion under test
  // (`tests/headless/fresh-ending8-route.mjs:219`):
  //   if (snap.timer?.minutes !== 0 || snap.timer?.running !== false) {
  //     return { ok:false, reason: `timer not stopped (...)` };
  //   }
  assert.deepEqual(isEnding8TimeoutTerminalSnap(e8Snap()), { ok: true });
  const running = e8Snap();
  running.timer = { minutes: 10, running: true };
  assert.equal(isEnding8TimeoutTerminalSnap(running).ok, false, 'only a still-running timer is rejected');
});
