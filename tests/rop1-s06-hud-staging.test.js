import test from 'node:test';
import assert from 'node:assert/strict';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions, pointer } from './helpers/host-input-source.js';

function host() {
  const h = makeS05Host();
  const actions = [];
  Object.assign(h.c, {
    hitTestHudBottom, nativeTitleReturnOwnsInput: () => false,
    noteGameTouchForGhostClick() {}, backGestureInstalled: false,
    isFrameErrorVisible: () => false, choiceOwnerLive: () => false,
    dispatchHudAction: action => actions.push(action),
  });
  loadFunctions(h.c, ['queueNativeWorldPoint', 'consumeNativeWorldPoint',
    'eventZoneTapDecision', 'routeCanvasPointer']);
  return { ...h, actions, tap(x, y = 390) {
    const event = pointer(7, x, y, true);
    h.c.routeCanvasPointer({ x, y }, event);
    h.c.pack1Gesture.pointerUp(event);
  } };
}

// MainFrame_setTouchPoint 0x4df0c only stores XY. GameFrame_Render
// 0x3dad8..0x3daec consumes it; GameFrame_checkTouchPoint 0x3c8c0..0x3c960
// emits the key for the following GameFrame_KeyProcess 0x3d784.
for (const [x, action] of [[20, 'minimap'], [78, 'cursor-reset'], [99, 'cycle-item'],
  [120, 'chars'], [141, 'keywords'], [162, 'quicksave'], [215, 'notebook']]) {
  test(`S06-02 ${action} touch waits for Render`, () => {
    const h = host();
    h.tap(x);
    assert.deepEqual(h.actions, []);
    assert.equal(h.session.nativeCursorInput.key, null);
    assert.deepEqual({ ...h.session.nativeCursorInput.point }, { x, y: 390 });
    h.c.processNativeCursorInput();
    assert.deepEqual(h.actions, []);
    h.c.consumeNativeWorldPoint();
    assert.deepEqual(h.actions, [action]);
    assert.equal(h.session.nativeCursorInput.point, null);
    h.c.consumeNativeWorldPoint();
    assert.deepEqual(h.actions, [action]);
  });
}

// MainFrame_setTouchPoint 0x4df20/0x4df24 rejects the second point when
// the first X is positive, including a gap with no GameFrame HUD key.
test('S06-02 an inert gap owns the touch slot ahead of MENU', () => {
  const h = host();
  h.tap(50); h.tap(215);
  assert.deepEqual({ ...h.session.nativeCursorInput.point }, { x: 50, y: 390 });
  h.c.consumeNativeWorldPoint();
  assert.deepEqual(h.actions, []);
  assert.equal(h.menu.isOpen(), false);
});
