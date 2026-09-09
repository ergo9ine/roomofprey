import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeTitleMenu, mountNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { createNativeNetworkMenu, mountNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { createHelpMenu, mountHelpMenu } from '../src/ui/native-secondary-menu.js';
import { menuDocument, button, pointer } from './helpers/s07-dom.js';

// GameSurface.onTouchEvent DEX 0x3c8f8/0x3c920 queues DOWN as19;
// onHandleEvent 0x56994 -> MainFrame_PointPress. ElementPointXY 0x4df7c
// installs setTouchPoint for press and NullPoint for release. MenuFrame_Render
// 0x520bc/0x52198 consumes the press even before a release has arrived.
test('S07-10: a held main-row press is consumed once; lift/cancel/click are inert', () => {
  const doc = menuDocument(), c = createNativeTitleMenu({ deferMainMenuTouch: true });
  c.skipTitleGate(); c.pressKey('ok');
  let unlocks = 0;
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c, {
    nativePointerCoordinates: true, nativePointerPress: true,
    onNativePointerPress() { unlocks++; },
  });
  const target = button(m.element, 'main-1');
  target.fire('pointerdown', pointer(120, 150));
  assert.equal(c.state.mainSelected, 0);
  c.commitPaint({ ...c.paintIdentity(), view: 'main' });
  assert.equal(c.state.mainSelected, 1, 'selection happens while the pointer is held');
  assert.equal(unlocks, 1);
  for (const type of ['pointermove', 'pointercancel', 'pointerup']) target.fire(type, pointer(120, 150));
  target.fire('click', { ...pointer(120, 150), detail: 1 });
  c.commitPaint({ ...c.paintIdentity(), view: 'main' });
  assert.equal(c.consumePaintIntent(), null, 'no second activation from the compatibility click');
  m.element.fire('click', { ...pointer(120, 150), detail: 1 });
  c.commitPaint({ ...c.paintIdentity(), view: 'main' });
  assert.equal(c.consumePaintIntent(), null);
  button(m.element, 'main-1').fire('click', { detail: 0 });
  c.commitPaint({ ...c.paintIdentity(), view: 'main' });
  assert.equal(c.consumePaintIntent()?.type, 'open-options', 'assistive activation keeps the Render queue');
  m.unmount();
});

test('S07-10: title AnyPointOK acts on press and the release cannot dismiss main again', () => {
  const doc = menuDocument(), c = createNativeTitleMenu({ deferMainMenuTouch: true }); c.skipTitleGate();
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c, { nativePointerCoordinates: true, nativePointerPress: true });
  m.element.fire('pointerdown', pointer(120, 110));
  assert.equal(c.state.view, 'main');
  button(m.element, 'main-0').fire('click', { ...pointer(120, 110), detail: 1 });
  c.commitPaint({ ...c.paintIdentity(), view: 'main' });
  assert.equal(c.state.view, 'main');
  m.unmount();
});

test('S07-10: ranking and no-game help accept actual press coordinates once', () => {
  const doc = menuDocument(), c = createNativeNetworkMenu({ packId: 1, deferTouch: true });
  const m = mountNativeNetworkMenu(doc, doc.createElement('div'), c);
  m.element.fire('pointerdown', pointer(10, 10));
  c.commitPaint({ ...c.paintIdentity(), netState: c.paintState.netState });
  assert.equal(c.state.netState, 1);
  const beforeClick = c.state;
  m.element.fire('click', { ...pointer(10, 10), detail: 1 });
  assert.equal(c.state, beforeClick);
  m.unmount();
  const points = [], parent = doc.createElement('div');
  const help = mountHelpMenu(doc, parent, createHelpMenu({ phase: 'nogame', renderCached: true }), {
    nativePointerPress: true, onTouch: (x, y) => points.push([x, y]),
  });
  const stage = parent.children[0], close = button(stage, 'help-close');
  close.fire('pointerdown', pointer(188, 368));
  assert.deepEqual(points, [[188, 368]]);
  close.fire('click', { ...pointer(188, 368), detail: 1 });
  assert.equal(points.length, 1);
  help.unmount();
});

test('S07-10: default title and pack2 ranking keep their click activation', () => {
  const doc = menuDocument(), c = createNativeTitleMenu(); c.skipTitleGate();
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c);
  const target = button(m.element, 'title-any');
  target.fire('pointerdown', pointer(120, 200)); assert.equal(c.state.view, 'title');
  target.fire('click', { detail: 1 }); assert.equal(c.state.view, 'main'); m.unmount();
  const n = createNativeNetworkMenu({ packId: 2 });
  const mount = mountNativeNetworkMenu(doc, doc.createElement('div'), n);
  const row = mount.element.children[0];
  row.fire('pointerdown', pointer(120, 200)); assert.equal(n.state.netState, 0);
  row.fire('click', { detail: 1 }); assert.equal(n.state.netState, 1); mount.unmount();
});
