// S15-03: a room key pressed and released while the camera pans does nothing
// in the APK, while a key still held at the end of the pan is processed.
//
// Native (libroomofprey1.arm32):
// - GameFrame_KeyPressed 0x3dc44 stores the key only while _iKeyCode holds
//   -9999 (0x3dc70..0x3dc80 -> 0x3dc8c).
// - GameFrame_KeyProcess 0x3d784 checks the camera state at 0x3d7ac
//   (getCameraState 0x4e60c), 0x3d7b0, and returns at 0x3d7b4 while it is
//   nonzero, leaving the stored key in place. Every command arm (0x3d7cc CLR,
//   0x3d990 OK, 0x3d8f4 menu, 0x3da00 minimap, 0x3da18 quicksave, 0x3da40
//   key 1, 0x3da58 key 3) is below that gate.
// - GameFrame_KeyReleased 0x3cfe4 stores -9999 unconditionally at
//   0x3d038..0x3d048 and 0x3d054..0x3d064, so a key released during the pan
//   is gone before the first Process that could accept it.
// Approved ROP1-B90 keeps only a press whose key-up arrives before ANY Process
// has seen it; S05-01: even that latched press dies in the first camera-gated
// Process, because GameFrame_KeyReleased 0x3cfe4 already stored -9999.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { resetUseActor, cycleUseItem } from '../src/game/player-actions.js';

const EVENTS = {
  quicksave: { key: '0', code: 'Digit0' },
  cancel: { key: 'Escape', code: 'Escape' },
  confirm: { key: 'Enter', code: 'Enter' },
  chars: { key: '7', code: 'Digit7' },
  keywords: { key: '9', code: 'Digit9' },
  'cursor-reset': { key: '1', code: 'Digit1' },
  'cycle-item': { key: '3', code: 'Digit3' },
  minimap: { key: '*', code: 'NumpadMultiply' },
};

const ACTIONS = Object.keys(EVENTS);

function host() {
  const h = makeS05Host({ hud: true });
  // Real pack-1 quicksave admission (the harness default stubs it out).
  loadFunctions(h.c, ['requestQuickSave', 'pendingQuickSaveIsCurrent',
    'processQuickSaveOpen', 'quickSaveOwnsInput']);
  const effects = { resets: 0, cycles: 0, opens: 0, writes: 0 };
  const realReset = h.c.resetUseActor;
  const realCycle = h.c.cycleUseItem;
  const realOpen = h.c.processQuickSaveOpen;
  h.c.resetUseActor = (...args) => { effects.resets += 1; return realReset(...args); };
  h.c.cycleUseItem = (...args) => { effects.cycles += 1; return realCycle(...args); };
  h.c.processQuickSaveOpen = (...args) => { effects.opens += 1; return realOpen(...args); };
  h.c.saveGame = () => { effects.writes += 1; };
  return { ...h, effects };
}

/** Drive the real key-down owner the keydown switch reaches for `action`. */
function press(h, action) {
  switch (action) {
    case 'quicksave': h.c.requestQuickSave({ keyboard: true }); break;
    case 'cancel': assert.equal(h.c.openNativeMenu(0, { keyboard: true }), true); break;
    case 'confirm': h.c.advanceInput(-5); break;
    case 'chars': assert.equal(h.c.openReferenceShortcut('chars', { keyboard: true }), true); break;
    case 'keywords': assert.equal(h.c.openReferenceShortcut('keywords', { keyboard: true }), true); break;
    case 'cursor-reset': h.c.resetActorAction(); break;
    case 'cycle-item': h.c.cycleItemAction(); break;
    case 'minimap': h.c.toggleMinimap({ keyboard: true }); break;
    default: assert.fail(`no press route for ${action}`);
  }
  assert.notEqual(h.session.nativeCursorInput?.key, null, `${action} occupies the native key slot`);
}

/** True when `action` produced its native effect after the pan. */
function acted(h, action) {
  switch (action) {
    case 'quicksave': return h.c.quickSaveState !== null || h.effects.opens > 0 || h.effects.writes > 0;
    case 'cancel': case 'chars': case 'keywords': return h.menu.isOpen();
    case 'confirm': return h.session.nativeCursorInput.confirmation !== null;
    case 'cursor-reset': return h.effects.resets > 0;
    case 'cycle-item': return h.effects.cycles > 0;
    case 'minimap': return h.minimapOpen.value === true;
    default: return false;
  }
}

function finishPan(h) {
  let ticks = 0;
  while (h.session.snapshot().cursorCameraTarget !== null) {
    assert.ok(++ticks < 100, 'camera pan finishes');
    h.step();
  }
  h.step(); // first Process that can accept a still-held key
}

for (const action of ACTIONS) {
  test(`S15-03 ${action} tapped during the camera pan is dropped like the APK`, () => {
    const h = host();
    assert.notEqual(h.reserve(), null);
    const before = h.session.snapshot().cursor;
    press(h, action);
    h.step(); // GameFrame_KeyProcess returns at 0x3d7b4, having seen the key
    assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the pan is still in force');
    assert.notEqual(h.session.nativeCursorInput.key, null, 'the gated Process left the key in the slot');
    h.c.releaseNativeRoomKey(action, EVENTS[action]);
    assert.equal(h.session.nativeCursorInput.key, null,
      'KeyReleased 0x3d038..0x3d048 clears a key the gated Process has seen');
    assert.equal(h.session.nativeCursorInput.pendingRelease, false);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.equal(h.c.pendingNativeQuickSave, null);
    finishPan(h);
    assert.equal(acted(h, action), false, `the released ${action} tap does nothing after the pan`);
    if (action === 'confirm' || action === 'cancel' || action === 'chars' || action === 'keywords') {
      assert.deepEqual(h.session.snapshot().cursor, before, 'no cursor step is replayed');
    }
  });

  test(`S15-03 ${action} held through the camera pan is processed when it ends`, () => {
    const h = host();
    assert.notEqual(h.reserve(), null);
    press(h, action);
    h.step();
    assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the pan is still in force');
    assert.notEqual(h.session.nativeCursorInput.key, null, 'a held key stays in the slot');
    finishPan(h);
    assert.equal(acted(h, action), true, `the held ${action} key acts after the pan`);
  });
}

test('S05-01 a tap released before any camera-gated Process is dropped by that Process', () => {
  const h = host();
  assert.notEqual(h.reserve(), null);
  press(h, 'cancel');
  h.c.releaseNativeRoomKey('cancel', EVENTS.cancel);
  assert.equal(h.session.nativeCursorInput.pendingRelease, true,
    'no Process has seen this press, so the sub-frame tap is still latched');
  h.step(); // the first Process runs and returns at the camera gate
  assert.equal(h.session.nativeCursorInput.key, null,
    'KeyReleased 0x3cfe4 already stored -9999, so the gate Process drops the latch');
  assert.equal(h.c.pendingNativeMenuOpen, null);
  finishPan(h);
  assert.equal(h.menu.isOpen(), false);
});
