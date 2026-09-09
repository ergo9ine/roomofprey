import test from 'node:test';
import assert from 'node:assert/strict';
import { isChoiceSoftkeyPoint } from '../src/game/native-choice-host.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadExpressions, loadFunctions, pointer } from './helpers/host-input-source.js';

function host(pack = 1) {
  const h = makeS05Host({ pack, script: '25ff070e02', strings: [{ id: 7, text: 'Line' }] });
  const tickSkip = [], acks = [];
  const tick = h.session.tick.bind(h.session);
  h.session.tick = (...args) => { tickSkip.push(h.session.skipping); return tick(...args); };
  Object.assign(h.c, {
    nativeTitleReturnOwnsInput: () => false, noteGameTouchForGhostClick() {},
    backGestureInstalled: false, isFrameErrorVisible: () => false,
    isChoiceSoftkeyPoint, choiceOwnerLive: () => false, INSPECT: false,
    lastGeometry: null, dismissPopupOfType: type => acks.push(type),
    runAction: (_label, run) => run(h.c.request),
    audioOwner: { markNativeRoomReturn() {} },
    tickDialogueReveal() {},
  });
  loadExpressions(h.c, ['LEFT_SOFTKEY_ZONE']);
  loadFunctions(h.c, ['routeCanvasPointer', 'eventZoneTapDecision', 'isLeftSoftkeyPoint']);
  return { ...h, tickSkip, acks, tap(x, y = 390) {
    const event = pointer(7, x, y, true);
    h.c.routeCanvasPointer({ x, y }, event);
    h.c.pack1Gesture?.pointerUp(event);
  } };
}

// EventMgr_OnMsgEvent 0x3784c installs the shared XY slot. Touch ingress
// only stores it (MainFrame_setTouchPoint 0x4df0c). EventMgr_Render
// 0x39694..0x39748 consumes it BEFORE tickEvent 0x396a8. Non-select
// checkTouchPoint 0x357bc..0x357dc sends softkeys through 0x4dc1c:
// left '*' is inert; right '#' reaches EventMgr_KeyPressed 0x379ac.
test('S06-V02 SKIP starts at the scheduled EventMgr Render before its tick', () => {
  const h = host(); h.tap(215);
  assert.equal(h.session.skipping, false, 'pointer ingress only reserves XY');
  h.c.renderGame(h.c.request); // an incidental paint cannot dispatch input
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.tickSkip[0], true, 'scheduled Render consumes before text/event service');
});

test('S06-V02 inert left touch blocks right SKIP until the next Render', () => {
  const h = host(); h.tap(20); h.tap(215);
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.tickSkip[0], false);
  h.tap(215);
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.tickSkip[1], true);
});

// Approved ROP1-B20 (S06-07): routeCanvasPointer keeps EventMgr pending X>=0,
// so the later SKIP zone cannot replace the first point.
test('Approved ROP1-B20 (S06-07): X=0 is kept and does not start SKIP', () => {
  const h = host(); h.tap(0); h.tap(215);
  assert.equal(h.session.nativeEventPoint.x, 0);
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.tickSkip[0], false, 'the first X=0 point is kept and is not SKIP');
});

test('S06-V02 an ordinary positive-X event touch also blocks a later SKIP', () => {
  const h = host(); h.tap(100, 200); h.tap(215);
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.tickSkip[0], false, 'the first point becomes OK, not SKIP');
});

test('S06-V02 a busy compositor retains the first event point', () => {
  const h = host(); h.tap(20);
  h.c.paintOwner.busy = () => true;
  h.step();
  h.tap(215);
  assert.equal(h.session.nativeEventPoint.x, 20);
  h.c.paintOwner.busy = () => false;
  h.step();
  assert.equal(h.tickSkip[0], false);
  assert.equal(h.session.nativeEventPoint, null);
});

test('S06-V02 stale event point cannot act in a replacement request', () => {
  const h = host(); h.tap(215);
  assert.equal(h.session.skipping, false);
  h.c.request++;
  h.step();
  assert.equal(h.tickSkip[0], false);
});

test('S06-V02 other packs retain immediate event softkeys', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = host(pack); h.tap(215);
    assert.equal(h.session.skipping, true);
  }
});
