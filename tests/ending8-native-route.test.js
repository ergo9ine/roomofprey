/** Focused pure-piece probes for the fresh ending8 timeout route (no browser).
 *
 * Covers only deterministic behavior of tests/headless/fresh-ending8-route.mjs
 * and its frozen data module: the tail-step oracle shape, the exact-title
 * sighting predicate, the source-binding self-check, the packed-bank bit
 * transition, the M21 terminal snapshot predicate, the native terminal
 * readiness gate, and the evidence builder (which must reject a wrong bit
 * and a wrong readback). Never launches a browser, never runs a game route,
 * never touches product source.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENDING8_SOURCE,
  ENDING8_STEP127,
  ENDING8_TEXT,
} from './headless/fresh-ending8-data.mjs';
import {
  buildEnding8Evidence,
  isEnding8CountdownReset,
  isEnding8NativeTerminalReady,
  isEnding8ProfileTransition,
  isEnding8TimeoutTerminalSnap,
  isEnding8WatchMap,
  noteEnding8Sighting,
  verifyEnding8SourceBinding,
} from './headless/fresh-ending8-route.mjs';

test('tail step is the single map-21 timerExpiry with gameover-0 pending', () => {
  assert.equal(ENDING8_STEP127.n, 127);
  assert.equal(ENDING8_STEP127.mapId, 21);
  assert.deepEqual({ ...ENDING8_STEP127.action }, { timerExpiry: true });
  assert.deepEqual(ENDING8_STEP127.pend, { type: 'gameover', id: 0 });
  assert.equal(ENDING8_STEP127.wait, 'gameover');
  assert.deepEqual([...ENDING8_STEP127.inv], [30, 31]);
  assert.deepEqual([...ENDING8_STEP127.expInv], [30, 31]);
  assert.equal(ENDING8_STEP127.obsEvents[110], 1);
  assert.equal(ENDING8_STEP127.obsEvents[127], 1);
  assert.equal(ENDING8_STEP127.obsEvents[128], 1);
  assert.equal(ENDING8_TEXT, '엔딩8 [백일몽]');
});

test('sighting records the exact bracketed title and rejects neighbors', () => {
  const seen = [];
  const key = noteEnding8Sighting(seen, 'xxx}엔딩8 [백일몽]&yyy');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding8Sighting(seen, 'xxx}엔딩8 [백일몽]&yyy'), null, 'duplicate suppressed');
  assert.equal(noteEnding8Sighting([], 'xxx}엔딩0 [타임 오버]&yyy'), null, 'ending0 text rejected');
  assert.equal(noteEnding8Sighting([], '엔딩8'), null, 'bare prefix without brackets rejected');
  assert.equal(noteEnding8Sighting([], '엔딩80 [백일몽]'), null, 'wrong id rejected');
});

test('source binding self-check passes and rejects a tampered operand', () => {
  const summary = verifyEnding8SourceBinding();
  assert.deepEqual(summary, {
    mapId: 21, condId: 11, funcId: 0, opcode54Byte: 23, stringId: 6, gameoverId: 0,
  });
  assert.throws(
    () => verifyEnding8SourceBinding({ ...ENDING8_SOURCE, opcode54Operand: 3 }),
    /operand is 8/,
  );
});

test('profile transition accepts only byte-1 bit 0 newly set', () => {
  assert.deepEqual(isEnding8ProfileTransition(null, [0, 1, 0]), { ok: true });
  assert.deepEqual(isEnding8ProfileTransition([0, 0, 0], [0, 1, 0]), { ok: true });
  assert.equal(isEnding8ProfileTransition([0, 1, 0], [0, 1, 0]).ok, false, 'pre-seeded bit rejected');
  assert.equal(isEnding8ProfileTransition([0, 0, 0], [2, 0, 0]).ok, false, 'wrong bit (ending1) rejected');
  assert.equal(isEnding8ProfileTransition([0, 0, 0], [0, 3, 0]).ok, false, 'extra sibling bit rejected');
  assert.equal(isEnding8ProfileTransition([5, 0, 0], [5, 1, 0]).ok, true, 'unrelated byte-0 bits preserved');
  assert.equal(isEnding8ProfileTransition([5, 0, 0], [4, 1, 0]).ok, false, 'changed byte-0 bit rejected');
  assert.equal(isEnding8ProfileTransition(null, [0, 0, 0]).ok, false, 'unset end rejected');
});

const terminalSnap = () => {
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
  };
};

test('terminal snapshot predicate binds the M21/F0 stopped-timer gameover', () => {
  assert.deepEqual(isEnding8TimeoutTerminalSnap(terminalSnap()), { ok: true });
  assert.equal(isEnding8TimeoutTerminalSnap({ ...terminalSnap(), mapId: 19 }).ok, false, 'M19 sibling rejected');
  assert.equal(isEnding8TimeoutTerminalSnap({ ...terminalSnap(), funcId: 27 }).ok, false, 'wrong function rejected');
  const running = terminalSnap();
  running.timer = { minutes: 10, running: true };
  assert.equal(isEnding8TimeoutTerminalSnap(running).ok, false, 'running timer rejected');
  const e127clear = terminalSnap();
  e127clear.switches = { events: [...terminalSnap().switches.events] };
  e127clear.switches.events[15] = 0;
  assert.equal(isEnding8TimeoutTerminalSnap(e127clear).ok, false, 'clear E127 rejected');
});

test('watch gates keep the M21 wait and reject resets', () => {
  assert.equal(isEnding8WatchMap({ mapId: 21 }), true);
  assert.equal(isEnding8WatchMap({ mapId: 19 }), false);
  assert.equal(isEnding8WatchMap({ mapId: 110 }), false);
  assert.equal(isEnding8CountdownReset(300_000, 299_000), false);
  assert.equal(isEnding8CountdownReset(299_000, 300_000), true);
});

const terminalUi = () => {
  const pending = { type: 'gameover', id: 0 };
  const base = {
    family: 'gameover', revision: 2, generation: 1, sessionToken: 7, request: 3,
    occurrence: 1, paintSerial: 4, paintedAt: 123456.0, pending: { ...pending },
    nativeState: 1, kind: 0, mapId: 21, wait: 'gameover',
  };
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: 21,
    wait: 'gameover',
    pending: { ...pending },
    identity: { ...base },
    receipt: { ...base },
  };
};

test('native terminal readiness binds the M21/GO0 paint receipt', () => {
  assert.equal(isEnding8NativeTerminalReady(terminalUi()), true);
  assert.equal(isEnding8NativeTerminalReady({ ...terminalUi(), mapId: 19 }), false, 'wrong map rejected');
  assert.equal(
    isEnding8NativeTerminalReady({ ...terminalUi(), receipt: null }), false, 'missing receipt rejected',
  );
});

const evidenceArgs = () => {
  const ui = terminalUi();
  return {
    tNewgame: 1000,
    tTimeoutObserved: 2000,
    tTerminal: 3000,
    readback: '"mapId": 16',
    beforeBank: null,
    afterBank: [0, 1, 0],
    receipt: ui.receipt,
    identity: ui.identity,
    stable: { mapId: 16, wait: null, timer: { minutes: 0, running: false } },
  };
};

test('evidence builder proves ending 8 and rejects wrong bit/wrong readback', () => {
  const entry = buildEnding8Evidence(evidenceArgs());
  assert.equal(entry.ending, 8);
  assert.deepEqual(entry.store, {
    key: 'roomofprey.profile',
    path: 'endings.1',
    encoding: 'native-ending-bank',
    bitMask: 1,
    after: 1,
  });
  assert.ok(entry.newgame.action.length >= 4);
  assert.equal(entry.newgame.trace.length, 3);
  assert.ok(entry.terminal.readback.includes('"mapId": 16'));
  assert.throws(
    () => buildEnding8Evidence({ ...evidenceArgs(), afterBank: [2, 0, 0] }),
    /ending8 bit/,
    'wrong bit (ending1 bank) rejected',
  );
  assert.throws(
    () => buildEnding8Evidence({ ...evidenceArgs(), readback: '"mapId": 19' }),
    /destination/,
    'wrong readback rejected',
  );
  assert.throws(
    () => buildEnding8Evidence({ ...evidenceArgs(), readback: 'ending8 proven' }),
    /destination/,
    'fabricated prose readback rejected',
  );
});
