// WEB-02 / QA-04: Pack 1 PC Shift+Arrow fast step.
//
// A short physical Shift+Arrow tap takes the 9px fast step while an
// unmodified short tap keeps the native 6px step (5px timestamp-zero
// pulse, 9px after a >500ms hold, B71 at exactly 500ms). The legacy
// `fast` flag carried by existing native callers is not reinterpreted:
// only the PC Shift intent (`pcShiftFast`, derived from the real key
// event for non-numeric arrows and refreshed from live Shift key state
// and arrow repeats while the arrow stays held) upgrades the short
// step, and it never latches into the next press.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeDirectionKeyState } from '../../../src/packs/rop1/domain/native-direction-key.js';
import { NativeCursorInput } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK } from '../../../src/game/registry.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createPatchPolicy } from '../../../src/packs/rop1/domain/patches/index.js';
import { createRop1HostContext, disposeRop1HostContext } from '../../helpers/rop1-host-test-harness.js';

// --- NativeDirectionKeyState: native timing is unchanged ---------------

test('unmodified timing keeps 6px through 500ms and 9px only after it', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-4, 1000);
  assert.equal(state.directionMove(1050).step, 6);
  assert.equal(state.directionMove(1500).step, 6, 'B71 boundary: exactly 500ms is still 6px');
  const fast = state.directionMove(1501);
  assert.equal(fast.step, 9);
  assert.equal(fast.beforeMotion, 2, 'held fast installs motion 2 once');
  assert.equal(state.directionMove(1600).beforeMotion, null, 'motion 2 is not reinstalled every frame');
  state.release(-4);
  assert.equal(state.fastMotionSet, false, 'release clears the fast-motion latch');
});

test('timestamp-zero pulse keeps the native 5px step with and without Shift intent', () => {
  const plain = new NativeDirectionKeyState();
  plain.accept(-4, 0);
  const plainMove = plain.directionMove(501);
  assert.equal(plainMove.step, 5);
  assert.equal(plainMove.keepHeld, false);
  const shifted = new NativeDirectionKeyState();
  shifted.accept(-4, 0);
  const shiftedMove = shifted.directionMove(501, { pcShiftFast: true });
  assert.equal(shiftedMove.step, 5, 'the empty-slot 5px pulse is not upgraded');
  assert.equal(shiftedMove.beforeMotion, null);
});

test('PC Shift intent takes 9px on a short tap and does not latch past release', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-4, 1000);
  const shifted = state.directionMove(1050, { pcShiftFast: true });
  assert.equal(shifted.step, 9);
  assert.equal(shifted.beforeMotion, 2);
  assert.equal(state.fastMotionSet, true);
  assert.equal(state.directionMove(1100, { pcShiftFast: true }).beforeMotion, null);
  state.release(-4);
  assert.equal(state.fastMotionSet, false);
  state.accept(-4, 2000);
  const plain = state.directionMove(2050);
  assert.equal(plain.step, 6, 'next unmodified tap is back to the native 6px step');
  assert.equal(plain.beforeMotion, null);
});

test('PC Shift intent does not fire B71 or consume the strict-original second sample', () => {
  const patchedEvents = [];
  const patched = createPatchPolicy({ mode: 'patched', onPatchFired: (e) => patchedEvents.push(e) });
  const plainState = new NativeDirectionKeyState(patched);
  plainState.accept(-4, 1000);
  assert.equal(plainState.directionMove(1400).step, 6);
  assert.equal(patchedEvents.filter((e) => e.id === 'ROP1-B71').length, 1);
  const shiftedState = new NativeDirectionKeyState(patched);
  shiftedState.accept(-4, 1000);
  assert.equal(shiftedState.directionMove(1050, { pcShiftFast: true }).step, 9);
  assert.equal(patchedEvents.filter((e) => e.id === 'ROP1-B71').length, 1, 'Shift step is not a B71 6px step');

  const strict = createPatchPolicy({ mode: 'strict-original' });
  const strictPlain = new NativeDirectionKeyState(strict);
  strictPlain.accept(-4, 1000);
  const plainSamples = [1400, 1600];
  assert.equal(strictPlain.directionMove(() => plainSamples.shift()).step, 0, 'unmodified strict boundary frame still drops');
  const strictShifted = new NativeDirectionKeyState(strict);
  strictShifted.accept(-4, 1000);
  const shiftedSamples = [1400, 1600];
  assert.equal(strictShifted.directionMove(() => shiftedSamples.shift(), { pcShiftFast: true }).step, 9);
  assert.equal(shiftedSamples.length, 2, 'Shift step does not read the native boundary clock');
});

test('double-tap 40px keeps precedence over PC Shift intent', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-4, 1000);
  state.release(-4);
  state.accept(-4, 1100);
  assert.equal(state.pendingDouble, true);
  const move = state.directionMove(1150, { pcShiftFast: true });
  assert.equal(move.step, 40);
  assert.equal(move.afterMotion, 3);
  assert.equal(move.beforeMotion, null);
  assert.equal(state.pendingDouble, false);
});

test('opposite direction replacement clears the fast-motion latch for the new direction', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-4, 1000);
  state.directionMove(1050, { pcShiftFast: true });
  assert.equal(state.fastMotionSet, true);
  state.accept(-3, 1100);
  assert.equal(state.fastMotionSet, false, 'replacing the held key clears the latch');
  const opposite = state.directionMove(1150, { pcShiftFast: true });
  assert.equal(opposite.direction, 3);
  assert.equal(opposite.step, 9);
  assert.equal(opposite.beforeMotion, 2, 'new direction installs motion 2 for its own hold');
  state.footEntered();
  assert.equal(state.fastMotionSet, false, 'foot entry clears the latch so the next fast step reinstalls motion 2');
});

// --- NativeCursorInput: stored intent vs the legacy fast flag ----------

test('legacy fast flag on a queued direction key keeps the native timestamp step', () => {
  const policy = createPatchPolicy({ mode: 'patched' });
  const input = new NativeCursorInput(policy);
  assert.equal(input.queueKey({ kind: 'direction', dx: 1, dy: 0, fast: true, clock: () => 1000 }), true);
  assert.equal(input.key.fast, true);
  assert.equal(input.key.pcShiftFast, undefined);
  assert.equal(input.directionMove(1050).step, 6);
  assert.equal(input.directionMove(1500).step, 6);
  assert.equal(input.directionMove(1501).step, 9);
});

test('stored PC Shift intent upgrades the short step and clears with the key', () => {
  const policy = createPatchPolicy({ mode: 'patched' });
  const input = new NativeCursorInput(policy);
  assert.equal(input.queueKey({ kind: 'direction', dx: 1, dy: 0, fast: true, pcShiftFast: true, clock: () => 1000 }), true);
  const shifted = input.directionMove(1050);
  assert.equal(shifted.step, 9);
  assert.equal(shifted.beforeMotion, 2);
  input.releaseKey();
  assert.equal(input.directionKeys.fastMotionSet, false);
  assert.equal(input.queueKey({ kind: 'direction', dx: 1, dy: 0, fast: false, clock: () => 2000 }), true);
  const plain = input.directionMove(2050);
  assert.equal(plain.step, 6, 'no speed latching into the next press');
  assert.equal(plain.beforeMotion, null);
});

test('caller-supplied PC Shift intent applies to a plain queued key', () => {
  const policy = createPatchPolicy({ mode: 'patched' });
  const input = new NativeCursorInput(policy);
  assert.equal(input.queueKey({ kind: 'direction', dx: 1, dy: 0, fast: false, clock: () => 1000 }), true);
  assert.equal(input.directionMove(1050, { pcShiftFast: true }).step, 9);
});

// --- Host integration: router -> minimap queue -> world input ----------

function makeSession() {
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 200, h: 180 } }, gamePack: ROP1_PACK });
  session.loadMap(900);
  session.camera = { x: 0, y: 0 };
  session.setCursorPos(62, 64);
  session.drainEffects();
  return session;
}

function makeHost(session = makeSession()) {
  let now = 1000;
  let menuOpen = false;
  const c = createRop1HostContext({ session, request: 7, screen: 'game',
    paused: false, halt: null, mg: null,
    pendingNativeMenuOpen: null, lastSnap: session.snapshot(),
    Date: { now: () => now }, performance: { now: () => now }, gameTouchClock: () => now,
    nativeMenu: { isOpen: () => menuOpen }, quickSaveOwnsInput: () => false });
  c.gate = { isCurrent: (token) => token === c.request, issue: () => 7, current: () => 7 };
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => now;
    c.runtime.dateNow = () => now;
    c.runtime.nativeMenu = c.nativeMenu;
  }
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = c.nativeMenu;
  if (c.api && typeof c.api === 'object') {
    c.api.nativeMenuIsOpen = () => menuOpen;
    c.api.nativeMenuSnapshot = () => ({ open: menuOpen });
  }
  const keyEvent = (type, key, code, extra = {}) => ({
    type, key, code, repeat: false, shiftKey: false,
    target: { tagName: 'BODY' }, activeElement: null, cancelable: true,
    preventDefault() { this.defaultPrevented = true; }, ...extra,
  });
  return {
    c, session,
    get input() { return session.nativeCursorInput; },
    setNow(at) { now = at; },
    menu(open) { menuOpen = open === true; },
    process(at) { now = at; c.processNativeCursorInput(); },
    down(at, key, code, extra) { now = at; c.handleDocumentKeyDown(keyEvent('keydown', key, code, extra)); },
    up(at, key, code, extra) { now = at; c.handleDocumentKeyUp(keyEvent('keyup', key, code, extra)); },
    dispose() { disposeRop1HostContext(c); },
  };
}

test('host: short Shift+ArrowRight steps 9px through the real keyboard queue', () => {
  const h = makeHost();
  try {
    h.down(1000, 'ArrowRight', 'ArrowRight');
    assert.deepEqual(
      [h.input.key.fast, h.input.key.pcShiftFast], [false, undefined],
      'unmodified arrow queues no PC Shift intent',
    );
    h.process(1050);
    assert.equal(h.session.game.cursor.x, 68, 'unmodified short tap: 62 + 6');
    h.up(1060, 'ArrowRight', 'ArrowRight');
    assert.equal(h.input.key, null);

    h.down(1400, 'ArrowRight', 'ArrowRight', { shiftKey: true });
    assert.equal(h.input.key.pcShiftFast, true, 'physical Shift+Arrow queues the PC Shift intent');
    assert.equal(h.input.key.fast, true, 'legacy fast flag is retained');
    assert.equal(h.input.key.nativeKey, undefined, 'arrow keeps its non-numeric identity');
    h.process(1450);
    assert.equal(h.session.game.cursor.x, 77, 'Shift+ArrowRight short tap: 68 + 9');
    h.up(1460, 'ArrowRight', 'ArrowRight', { shiftKey: true });
    assert.equal(h.input.key, null);
    assert.equal(h.input.directionKeys.fastMotionSet, false, 'release clears the fast latch');
    assert.notEqual(h.input.movement?.motion, 2, 'release clears the fast movement');

    h.down(1900, 'ArrowRight', 'ArrowRight');
    h.process(1950);
    assert.equal(h.session.game.cursor.x, 83, 'plain tap after Shift tap: 77 + 6, no latching');
    h.up(1960, 'ArrowRight', 'ArrowRight');

    h.down(2400, 'ArrowLeft', 'ArrowLeft', { shiftKey: true });
    h.process(2450);
    assert.equal(h.session.game.cursor.x, 74, 'Shift+ArrowLeft short tap: 83 - 9');
    h.up(2460, 'ArrowLeft', 'ArrowLeft', { shiftKey: true });

    h.down(2900, '6', 'Numpad6', { shiftKey: true });
    assert.equal(h.input.key.pcShiftFast, undefined, 'Shift does not upgrade numpad directions');
    assert.equal(h.input.key.nativeKey, 54);
    h.process(2950);
    assert.equal(h.session.game.cursor.x, 80, 'Shift+Numpad6 keeps native timing: 74 + 6');
    h.up(2960, '6', 'Numpad6', { shiftKey: true });
  } finally {
    h.dispose();
  }
});

test('host: pressing Shift while ArrowRight stays held upgrades the live short step to 9px', () => {
  const h = makeHost();
  try {
    h.down(1000, 'ArrowRight', 'ArrowRight');
    const held = h.input.key;
    assert.equal(held.pcShiftFast, undefined);
    h.process(1050);
    assert.equal(h.session.game.cursor.x, 68, 'plain held arrow starts at 6px: 62 + 6');

    // Physical Shift key-down while ArrowRight remains held.
    h.down(1100, 'Shift', 'ShiftLeft', { shiftKey: true });
    assert.equal(h.input.key, held, 'Shift does not replace the held arrow key');
    assert.equal(h.input.key.pcShiftFast, true, 'live Shift upgrades the held arrow');
    assert.equal(h.input.directionKeys.currentDownTime, 1000, 'Shift does not restart the direction timer');
    h.process(1110);
    assert.equal(h.session.game.cursor.x, 77, 'held arrow takes the 9px step before 500ms: 68 + 9');
    assert.equal(h.input.key.startedAt, 1000);

    // Auto-repeat ArrowRight while Shift stays held keeps 9px and the same slot.
    h.down(1150, 'ArrowRight', 'ArrowRight', { repeat: true, shiftKey: true });
    assert.equal(h.input.key, held, 'repeat keeps the same held key object');
    assert.equal(h.input.directionKeys.currentDownTime, 1000, 'repeat does not resample key history');
    assert.equal(h.input.directionKeys.pendingDouble, false, 'repeat is not a double-tap');
    h.process(1165);
    assert.equal(h.session.game.cursor.x, 86, 'repeat keeps 9px while Shift is held: 77 + 9');

    // Negative transition: releasing Shift while ArrowRight stays held returns to 6px.
    h.up(1200, 'Shift', 'ShiftLeft', { shiftKey: false });
    assert.equal(h.input.key, held, 'Shift key-up does not release the unrelated arrow');
    assert.equal(h.input.key.pcShiftFast, undefined, 'live Shift release clears the held intent');
    h.process(1210);
    assert.equal(h.session.game.cursor.x, 92, 'held arrow returns to native 6px before 500ms: 86 + 6');
    assert.equal(h.input.directionKeys.pendingDouble, false, 'Shift transitions never arm a double-tap');
    h.up(1260, 'ArrowRight', 'ArrowRight', { shiftKey: false });
    assert.equal(h.input.key, null);
  } finally {
    h.dispose();
  }
});

test('host: both Shift keys share held state; releasing one keeps 9px until both are up', () => {
  const h = makeHost();
  try {
    h.down(1000, 'Shift', 'ShiftLeft', { shiftKey: true });
    h.down(1000, 'ArrowRight', 'ArrowRight', { shiftKey: true });
    h.process(1050);
    assert.equal(h.session.game.cursor.x, 71, 'ShiftLeft+ArrowRight short step: 62 + 9');
    h.down(1080, 'Shift', 'ShiftRight', { shiftKey: true });
    assert.equal(h.input.key.pcShiftFast, true);
    h.up(1100, 'Shift', 'ShiftLeft', { shiftKey: true });
    assert.equal(h.input.key.pcShiftFast, true, 'ShiftRight still held keeps the fast intent');
    h.process(1110);
    assert.equal(h.session.game.cursor.x, 80, 'still 9px with ShiftRight held: 71 + 9');
    h.up(1150, 'Shift', 'ShiftRight', { shiftKey: false });
    assert.equal(h.input.key.pcShiftFast, undefined, 'both Shift keys up clears the fast intent');
    h.process(1160);
    assert.equal(h.session.game.cursor.x, 86, 'back to 6px once both Shift keys are up: 80 + 6');
    h.up(1200, 'ArrowRight', 'ArrowRight', { shiftKey: false });
  } finally {
    h.dispose();
  }
});

test('host: ArrowRight repeat updates Shift state without resampling key history', () => {
  const h = makeHost();
  try {
    h.down(1000, 'ArrowRight', 'ArrowRight');
    const held = h.input.key;
    h.down(1100, 'ArrowRight', 'ArrowRight', { repeat: true, shiftKey: true });
    assert.equal(h.input.key, held, 'same held key object, not re-queued');
    assert.equal(h.input.key.pcShiftFast, true, 'repeat with Shift accelerates the held arrow');
    assert.equal(h.input.directionKeys.currentDownTime, 1000, 'repeat does not resample key history');
    assert.equal(h.input.directionKeys.previousDownTime, 1000);
    assert.equal(h.input.directionKeys.pendingDouble, false);
    h.process(1110);
    assert.equal(h.session.game.cursor.x, 71, 'repeat-shift short step: 62 + 9');
    h.down(1150, 'ArrowRight', 'ArrowRight', { repeat: true, shiftKey: false });
    assert.equal(h.input.key, held);
    assert.equal(h.input.key.pcShiftFast, undefined, 'repeat without Shift drops the fast intent');
    assert.equal(h.input.directionKeys.currentDownTime, 1000);
    assert.equal(h.input.directionKeys.pendingDouble, false);
    h.process(1160);
    assert.equal(h.session.game.cursor.x, 77, 'repeat without Shift returns to 6px: 71 + 6');
    h.up(1200, 'ArrowRight', 'ArrowRight');
  } finally {
    h.dispose();
  }
});

test('host: Shift transitions and repeats never upgrade numeric phone directions', () => {
  const h = makeHost();
  try {
    h.down(1000, '6', 'Numpad6', { shiftKey: true });
    const held = h.input.key;
    assert.equal(held.nativeKey, 54);
    assert.equal(held.pcShiftFast, undefined);
    h.down(1050, 'Shift', 'ShiftLeft', { shiftKey: true });
    assert.equal(h.input.key.pcShiftFast, undefined, 'Shift key-down does not upgrade Numpad6');
    h.up(1070, 'Shift', 'ShiftLeft', { shiftKey: false });
    h.down(1100, '6', 'Numpad6', { repeat: true, shiftKey: true });
    assert.equal(h.input.key, held);
    assert.equal(h.input.key.pcShiftFast, undefined, 'repeat does not upgrade Numpad6');
    h.process(1110);
    assert.equal(h.session.game.cursor.x, 68, 'Shift+Numpad6 keeps native 6px: 62 + 6');
    assert.equal(h.input.directionKeys.pendingDouble, false);
    h.up(1150, '6', 'Numpad6', { shiftKey: true });
  } finally {
    h.dispose();
  }
});

test('host: physical release during a latched key-up preserves the held Shift state', () => {
  const h = makeHost();
  try {
    h.down(1000, 'Shift', 'ShiftLeft', { shiftKey: true });
    h.down(1005, 'ArrowRight', 'ArrowRight', { shiftKey: true });
    h.up(1010, 'ArrowRight', 'ArrowRight', { shiftKey: true });
    assert.equal(h.input.pendingRelease, true, 'unprocessed Arrow key-up is latched');
    assert.equal(h.input.key.pcShiftFast, true);
    h.up(1015, 'Shift', 'ShiftLeft', { shiftKey: false });
    assert.equal(h.input.key.pcShiftFast, true, 'latched arrow keeps the state sampled while held');
    h.process(1100);
    assert.equal(h.session.game.cursor.x, 71, 'Shift+Arrow short tap stays 9px: 62 + 9');
    assert.equal(h.input.key, null, 'latched key ends in this Process');
    assert.equal(h.input.directionKeys.currentRawKey, null);
    h.process(1155);
    assert.equal(h.session.game.cursor.x, 71, 'no second movement after immediate physical release');
  } finally {
    h.dispose();
  }
});

test('host: deferred release reflects Shift state when the arrow physically ended', () => {
  const releasedShiftFirst = makeHost();
  try {
    releasedShiftFirst.down(1000, 'Shift', 'ShiftLeft', { shiftKey: true });
    releasedShiftFirst.down(1005, 'ArrowRight', 'ArrowRight', { shiftKey: true });
    releasedShiftFirst.up(1010, 'Shift', 'ShiftLeft', { shiftKey: false });
    assert.equal(releasedShiftFirst.input.key.pcShiftFast, undefined, 'Shift up while Arrow held clears intent');
    releasedShiftFirst.up(1020, 'ArrowRight', 'ArrowRight', { shiftKey: false });
    assert.equal(releasedShiftFirst.input.pendingRelease, true);
    releasedShiftFirst.process(1100);
    assert.equal(releasedShiftFirst.session.game.cursor.x, 68, 'shift released before Arrow key-up steps 6px');
    assert.equal(releasedShiftFirst.input.key, null);
  } finally {
    releasedShiftFirst.dispose();
  }
  const shiftPressedAfterUp = makeHost();
  try {
    shiftPressedAfterUp.down(1000, 'ArrowRight', 'ArrowRight');
    shiftPressedAfterUp.up(1010, 'ArrowRight', 'ArrowRight');
    assert.equal(shiftPressedAfterUp.input.pendingRelease, true);
    shiftPressedAfterUp.down(1015, 'Shift', 'ShiftLeft', { shiftKey: true });
    assert.equal(shiftPressedAfterUp.input.key.pcShiftFast, undefined, 'Shift after Arrow key-up cannot accelerate the latch');
    shiftPressedAfterUp.process(1100);
    assert.equal(shiftPressedAfterUp.session.game.cursor.x, 68, 'latched unmodified tap stays 6px');
    assert.equal(shiftPressedAfterUp.input.key, null);
  } finally {
    shiftPressedAfterUp.dispose();
  }
});

test('host: stale ShiftLeft lost while menu owns keyboard cannot keep 9px after ShiftRight release', () => {
  const h = makeHost();
  try {
    h.down(1000, 'Shift', 'ShiftLeft', { shiftKey: true });
    h.menu(true);
    h.up(1010, 'Shift', 'ShiftLeft', { shiftKey: false }); // menu owns keyboard: release not observed
    h.menu(false);
    h.down(1030, 'Shift', 'ShiftRight', { shiftKey: true });
    h.down(1040, 'ArrowRight', 'ArrowRight', { shiftKey: true });
    assert.equal(h.input.key.pcShiftFast, true);
    h.process(1050);
    assert.equal(h.session.game.cursor.x, 71, 'Shift+ArrowRight short step 9px: 62 + 9');
    h.up(1060, 'Shift', 'ShiftRight', { shiftKey: false });
    assert.equal(h.input.key.pcShiftFast, undefined, 'authoritative false release clears the held intent');
    h.process(1070);
    assert.equal(h.session.game.cursor.x, 77, 'all Shift keys physically up: 6px before 500ms: 71 + 6');
    h.up(1100, 'ArrowRight', 'ArrowRight', { shiftKey: false });
    assert.equal(h.input.key, null);
  } finally {
    h.dispose();
  }
});

test('host: unobserved ShiftLeft outside room leaves ShiftRight release with shiftKey=true fast until Left is up', () => {
  const h = makeHost();
  try {
    h.menu(true);
    h.down(900, 'Shift', 'ShiftLeft', { shiftKey: true }); // unobserved outside live room input
    h.menu(false);
    h.down(1000, 'Shift', 'ShiftRight', { shiftKey: true });
    h.down(1010, 'ArrowRight', 'ArrowRight', { shiftKey: true });
    h.process(1020);
    assert.equal(h.session.game.cursor.x, 71, 'Shift+ArrowRight short step 9px: 62 + 9');
    h.up(1030, 'Shift', 'ShiftRight', { shiftKey: true }); // ShiftLeft still down
    assert.equal(h.input.key.pcShiftFast, true, 'boolean true release keeps fast while Left stays held');
    h.process(1040);
    assert.equal(h.session.game.cursor.x, 80, 'still 9px while ShiftLeft remains down: 71 + 9');
    h.up(1050, 'Shift', 'ShiftLeft', { shiftKey: false });
    assert.equal(h.input.key.pcShiftFast, undefined, 'final false release clears fast');
    h.process(1060);
    assert.equal(h.session.game.cursor.x, 86, 'all Shift up: 6px before 500ms: 80 + 6');
    h.up(1100, 'ArrowRight', 'ArrowRight', { shiftKey: false });
  } finally {
    h.dispose();
  }
});

test('host: modifier release without a shiftKey flag clears fast instead of sticking', () => {
  const h = makeHost();
  try {
    h.down(1000, 'ArrowRight', 'ArrowRight', { shiftKey: true });
    h.c.handleDocumentKeyUp({
      type: 'keyup', key: 'Shift', code: 'ShiftLeft', repeat: false,
      target: { tagName: 'BODY' }, preventDefault() {},
    });
    assert.equal(h.input.key.pcShiftFast, undefined, 'missing release flag has no stale held state');
    h.process(1050);
    assert.equal(h.session.game.cursor.x, 68, 'released modifier falls back to 6px: 62 + 6');
    h.up(1100, 'ArrowRight', 'ArrowRight', { shiftKey: false });
  } finally {
    h.dispose();
  }
});

test('router: unrelated key-up queries no menu/minimap/quicksave owners and writes no state', () => {
  const h = makeHost();
  try {
    h.down(1000, 'Shift', 'ShiftLeft', { shiftKey: true });
    h.down(1000, 'ArrowRight', 'ArrowRight', { shiftKey: true });
    const inputState = h.c.state.input;
    const beforeKeys = Object.keys(inputState).sort();
    const queries = { menu: 0, minimap: 0, quickSave: 0 };
    const menuSpy = { isOpen: () => { queries.menu += 1; return false; } };
    const minimapSpy = { isOpen: () => { queries.minimap += 1; return false; } };
    const quickSaveSpy = () => { queries.quickSave += 1; return false; };
    h.c.nativeMenu = menuSpy;
    if (h.c.runtime) h.c.runtime.nativeMenu = menuSpy;
    if (h.c.ports) h.c.ports.nativeMenu = menuSpy;
    if (h.c.api) {
      h.c.api.nativeMenu = menuSpy;
      h.c.api.minimapController = minimapSpy;
      h.c.api.quickSaveOwnsInput = quickSaveSpy;
    }
    if (h.c.ports) h.c.ports.minimapController = minimapSpy;
    h.c.quickSaveOwnsInput = quickSaveSpy;
    h.up(1050, 'm', 'KeyM'); // sound key-up exits before room release
    assert.deepEqual(queries, { menu: 0, minimap: 0, quickSave: 0 }, 'non-Shift key-up queries no owners');
    assert.deepEqual(Object.keys(inputState).sort(), beforeKeys, 'non-Shift key-up writes no host input state');
    assert.equal('pcShiftCodes' in inputState, false, 'no stored modifier set is allocated');
    assert.equal(h.input.key.pcShiftFast, true);
  } finally {
    h.dispose();
  }
});

test('host: legacy moveSessionCursor fast flag alone keeps native timing', () => {
  const h = makeHost();
  try {
    h.setNow(1000);
    h.c.moveSessionCursor(1, 0, true);
    assert.equal(h.input.key.fast, true);
    assert.equal(h.input.key.pcShiftFast, undefined);
    h.process(1050);
    assert.equal(h.session.game.cursor.x, 68);
    h.process(1500);
    assert.equal(h.session.game.cursor.x, 74);
    h.process(1501);
    assert.equal(h.session.game.cursor.x, 83, 'held past 500ms still reaches 9px by native timing');
  } finally {
    h.dispose();
  }
});

test('host: moveSessionCursor derives PC Shift intent from a shift-held arrow event', () => {
  const h = makeHost();
  try {
    h.setNow(1000);
    h.c.moveSessionCursor(1, 0, false, null, { key: 'ArrowRight', code: 'ArrowRight', shiftKey: true });
    assert.equal(h.input.key.pcShiftFast, true);
    assert.equal(h.input.key.fast, false);
    h.process(1050);
    assert.equal(h.session.game.cursor.x, 71, '62 + 9');
  } finally {
    h.dispose();
  }
});
