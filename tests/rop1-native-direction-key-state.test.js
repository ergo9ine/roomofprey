// ARM-derived state-boundary tests, not original-game/pixel verification.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeDirectionKeyState } from '../src/game/native-direction-key.js';

const movement = (step, direction, extra = {}) => ({
  step, beforeMotion: null, afterMotion: null, direction, keepHeld: true, ...extra,
});

test('original raw direction codes retain handset2/8 semantics', () => {
  for (const [raw, direction] of [[-1, 1], [50, 1], [-2, 2], [56, 2], [-3, 3], [52, 3], [-4, 4], [54, 4]]) {
    const state = new NativeDirectionKeyState();
    assert.equal(state.accept(raw, 1000), true);
    assert.deepEqual(state.directionMove(1055), movement(6, direction));
  }
});

test('6917 saved55ms key interval selects6, not the script bank default5', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 313125);
  assert.deepEqual(state.directionMove(313180), movement(6, 2));
  assert.equal(state.currentRawKey, -2);
  assert.equal(state.currentDownTime, 313125);
});

test('500ms is slow and501ms installs the fast motion before moving exactly once', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-4, 1000);
  assert.deepEqual(state.directionMove(1499), movement(6, 4));
  assert.deepEqual(state.directionMove(1500), movement(6, 4));
  assert.deepEqual(state.directionMove(1501), movement(9, 4, { beforeMotion: 2 }));
  assert.deepEqual(state.directionMove(1600), movement(9, 4));
  assert.equal(state.fastMotionSet, true);
});

test('occupied same-key repeat keeps history; a different key replaces the slot', () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70 drops the later key; the port replaces it.
  const state = new NativeDirectionKeyState();
  state.accept(-1, 1000);
  const before = { ...state };
  assert.equal(state.accept(-1, 1200), false);
  assert.deepEqual({ ...state }, before);
  assert.equal(state.accept(-2, 1400), true);
  assert.equal(state.currentRawKey, -2);
  assert.equal(state.currentDownTime, 1400);
  assert.equal(state.previousRawKey, -2);
  assert.equal(state.previousDownTime, 1400);
  assert.equal(state.pendingDouble, false);
  assert.equal(state.fastMotionSet, false);
  assert.deepEqual(state.directionMove(1501), movement(6, 2));
});

test('double threshold uses accepted-down gap198/199/200, not keyup time', () => {
  for (const gap of [198, 199, 200]) {
    for (const releaseDelay of [1, 197]) {
      const state = new NativeDirectionKeyState();
      state.accept(-2, 1000);
      state.directionMove(1000 + releaseDelay);
      state.release();
      state.accept(-2, 1000 + gap);
      const expected = gap <= 199
        ? movement(40, 2, { afterMotion: 3 }) : movement(6, 2);
      assert.deepEqual(state.directionMove(1000 + gap + 55), expected, `${gap}/${releaseDelay}`);
    }
  }
});

test('double is consumed once; following held frame uses6 without resetting motion3', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-3, 1000); state.release(); state.accept(-3, 1100);
  assert.deepEqual(state.directionMove(1155), movement(40, 3, { afterMotion: 3 }));
  assert.equal(state.pendingDouble, false);
  assert.deepEqual(state.directionMove(1210), movement(6, 3));
});

test('blocked Process preserves double latch and continues aging the held clock', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-1, 1000); state.release(); state.accept(-1, 1100);
  const before = { ...state };
  assert.equal(state.directionMove(1700, { blocked: true }), null);
  assert.deepEqual({ ...state }, before);
  assert.deepEqual(state.directionMove(1750), movement(40, 1, { afterMotion: 3 }));
  assert.deepEqual(state.directionMove(1805), movement(9, 1, { beforeMotion: 2 }));
});

test('blocked normal held Process does not reset the acceleration origin', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-4, 1000);
  assert.equal(state.directionMove(1450, { blocked: true }), null);
  assert.deepEqual(state.directionMove(1501), movement(9, 4, { beforeMotion: 2 }));
});

test('release clears current/time/fast flag and pending double, but preserves previous key history', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 1000); state.release(); state.accept(-2, 1100);
  state.fastMotionSet = true;
  state.release();
  assert.deepEqual({ ...state }, {
    currentRawKey: null, currentDownTime: 0,
    previousRawKey: -2, previousDownTime: 1100,
    pendingDouble: false, fastMotionSet: false,
  });
  assert.equal(state.directionMove(1155), null);
});

test('Approved ROP1-B16 (S05-03): unconsumed double does not survive release', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 1000); state.release(); state.accept(-2, 1100);
  state.release(); state.accept(-4, 2000);
  assert.deepEqual(state.directionMove(2055), movement(6, 4));
});

// Approved ROP1-B16 (S05-03): GameFrame_KeyPressed 0x3dd2c/0x3dd38 arms at <=199ms;
// APK retains that byte across keyup. Port clears pendingDouble on release.
test('Approved ROP1-B16 (S05-03): released double tap clears pendingDouble and does not dash later', () => {
  for (const gap of [199, 200]) {
    const state = new NativeDirectionKeyState();
    state.accept(-4, 1000);
    state.release();
    state.accept(-4, 1000 + gap);
    state.release();
    assert.equal(state.pendingDouble, false);
    state.accept(-1, 9000);
    assert.deepEqual(state.directionMove(9055), movement(6, 1));
    assert.deepEqual(state.directionMove(9110), movement(6, 1));
  }
});

test('every accepted nondirectional command breaks matching previous-key history', () => {
  for (const raw of [-5, -16, 49, 53, 35]) {
    const state = new NativeDirectionKeyState();
    state.accept(-2, 1000); state.release(); state.accept(raw, 1050);
    assert.equal(state.directionMove(1055), null);
    assert.equal(state.consumeKey(), raw);
    assert.equal(state.currentDownTime, 1050, 'command consumption is not KeyReleased');
    assert.equal(state.previousRawKey, raw);
    assert.equal(state.previousDownTime, 1050);
    state.accept(-2, 1100);
    assert.deepEqual(state.directionMove(1155), movement(6, 2));
  }
});

test('same direction with a different native raw key is not a double tap', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 1000); state.release(); state.accept(56, 1100);
  assert.deepEqual(state.directionMove(1155), movement(6, 2));
});

test('consumeKey never steals a held direction or clears its timestamp', () => {
  const state = new NativeDirectionKeyState();
  assert.equal(state.consumeKey(), null);
  state.accept(-4, 1000);
  assert.equal(state.consumeKey(), null);
  assert.equal(state.currentRawKey, -4);
  assert.equal(state.currentDownTime, 1000);
});

test('timestamp0 is one5px pulse even if the later Process is beyond500ms', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 0);
  assert.deepEqual(state.directionMove(1000), movement(5, 2, { keepHeld: false }));
  assert.equal(state.currentRawKey, null);
  assert.equal(state.directionMove(1055), null);
});

test('cursor-local blocked Process consumes nonpositive direction without consuming latches', () => {
  for (const raw of [-1, 50, -2, 56, -3, 52, -4, 54]) {
    for (const now of [0, -1]) {
      const state = new NativeDirectionKeyState();
      state.accept(raw, now);
      state.pendingDouble = true;
      state.fastMotionSet = true;
      const before = { ...state };
      assert.equal(state.directionMove(55, { blocked: true }), null);
      assert.equal(state.finishDirectionProcess(), false);
      assert.deepEqual({ ...state }, { ...before, currentRawKey: null });
      assert.equal(state.directionMove(110), null, 'unblocking cannot replay the consumed pulse');
    }
  }
});

test('camera-blocked zero timestamp preserves the pulse because it skips the Process epilogue', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 0);
  const before = { ...state };
  assert.equal(state.directionMove(55, { blocked: true }), null);
  assert.deepEqual({ ...state }, before);
  assert.deepEqual(state.directionMove(110), movement(5, 2, { keepHeld: false }));
  assert.equal(state.currentRawKey, null);
});

test('direction Process epilogue preserves positive held timestamps and all other state', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-3, 1000); state.release(); state.accept(-3, 1100);
  state.fastMotionSet = true;
  const before = { ...state };
  assert.equal(state.directionMove(1155, { blocked: true }), null);
  assert.equal(state.finishDirectionProcess(), true);
  assert.deepEqual({ ...state }, before);
});

test('direction Process epilogue leaves nondirectional slots and empty state untouched', () => {
  const empty = new NativeDirectionKeyState();
  const beforeEmpty = { ...empty };
  assert.equal(empty.finishDirectionProcess(), false);
  assert.deepEqual({ ...empty }, beforeEmpty);
  for (const raw of [-5, 53, -16, 48, 49, 51, 55, 57]) {
    const state = new NativeDirectionKeyState();
    state.accept(raw, 0);
    const before = { ...state };
    assert.equal(state.finishDirectionProcess(), true);
    assert.deepEqual({ ...state }, before);
  }
});

test('negative nonzero timestamp retains original movement branch but is not held', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-1, -1);
  assert.deepEqual(state.directionMove(54), movement(6, 1, { keepHeld: false }));
  assert.equal(state.currentRawKey, null);
});

test('map reset clears both times/latches/current but preserves previous raw code', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-4, 1000); state.directionMove(1501);
  assert.equal(state.fastMotionSet, true);
  state.resetForMap();
  assert.equal(state.fastMotionSet, false);
  state.accept(-4, 1600); state.release(); state.accept(-4, 1700);
  assert.equal(state.pendingDouble, true);
  state.resetForMap();
  assert.deepEqual({ ...state }, {
    currentRawKey: null, currentDownTime: 0,
    previousRawKey: -4, previousDownTime: 0,
    pendingDouble: false, fastMotionSet: false,
  });
  state.accept(-4, 2000);
  assert.deepEqual(state.directionMove(2055), movement(6, 4));
});

test('map reset has no invented previous-time-present guard for a low clock', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 10); state.resetForMap(); state.accept(-2, 199);
  assert.deepEqual(state.directionMove(200), movement(40, 2, { afterMotion: 3 }));
});

test('entering foot cursor allows held fast motion to be installed again only once', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-3, 1000);
  assert.deepEqual(state.directionMove(1501), movement(9, 3, { beforeMotion: 2 }));
  const before = { ...state };
  state.footEntered();
  assert.deepEqual({ ...state }, { ...before, fastMotionSet: false });
  assert.deepEqual(state.directionMove(1556), movement(9, 3, { beforeMotion: 2 }));
  assert.deepEqual(state.directionMove(1611), movement(9, 3));
});

test('Approved ROP1-B16 (S05-03): released double latch is cleared before nondirectional key', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-1, 1000); state.release(); state.accept(-1, 1100); state.release();
  state.accept(-5, 2000); state.consumeKey(); state.accept(-3, 2100);
  assert.deepEqual(state.directionMove(2155), movement(6, 3));
});

test('native empty sentinel remains an empty slot while recording accepted history', () => {
  const state = new NativeDirectionKeyState();
  assert.equal(state.accept(-9999, 1000), true);
  assert.equal(state.currentRawKey, null);
  assert.equal(state.previousRawKey, -9999);
  assert.equal(state.accept(-2, 1001), true);
});

test('rejects imprecise raw keys/clocks without changing accepted state', () => {
  const state = new NativeDirectionKeyState();
  for (const raw of [NaN, 1.5, 0x80000000, 'ArrowDown']) assert.throws(() => state.accept(raw, 1000), TypeError);
  for (const now of [NaN, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => state.accept(-2, now), TypeError);
  assert.equal(state.currentRawKey, null);
  state.accept(-2, 1000);
  assert.throws(() => state.directionMove(NaN), TypeError);
  assert.equal(state.currentDownTime, 1000);
});
