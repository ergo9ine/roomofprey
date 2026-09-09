import test from 'node:test';
import assert from 'node:assert/strict';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { loadFunctions } from './helpers/host-input-source.js';

// MainFrame_setTouchPoint 0x4df1c..0x4df34 retains pendingX>0.
// EventMgr_Render 0x39694/0x39744 consumes that point before tickEvent;
// checkTouchPoint 0x357a8..0x35828 opens the right softkey only at phase9.
test('S10-02 row then softkey retains the row until scheduled Render', () => {
  const h = makeS05TouchHost({ choice: true });
  h.tap(40, 180); h.tap(210, 390);
  assert.deepEqual({ ...h.c.choiceOwner.pendingPoint }, { x: 40, y: 180 });
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.session.select.selected, 0, 'pointerdown only stores a point');
  h.renderPoint();
  assert.equal(h.session.select.selected, 1);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.choiceOwner.pendingPoint, null);
});

test('S10-02 lone softkey and softkey then row install the reference menu only at Render', () => {
  for (const secondPoint of [false, true]) {
    const h = makeS05TouchHost({ choice: true });
    h.tap(210, 390);
    if (secondPoint) h.tap(40, 180);
    assert.deepEqual({ ...h.c.choiceOwner.pendingPoint }, { x: 210, y: 390 });
    assert.equal(h.menu.isOpen(), false);
    h.renderPoint();
    // S10-01: GMenuFrame_OnMsgGameMenu is installed inside EventMgr_Render
    // 0x39688 and this tick still paints the retiring choice frame; the
    // notebook composes from the next 50 ms tick. consumeNativeChoicePoint
    // records the single-tick install (gameStep commits it after the paint).
    assert.equal(h.menu.isOpen(), false);
    assert.deepEqual(h.c.choiceOwner.pendingMenuOpen && {
      tab: h.c.choiceOwner.pendingMenuOpen.tab,
      refMode: h.c.choiceOwner.pendingMenuOpen.refMode,
    }, { tab: 1, refMode: true });
    assert.equal(h.session.select.selected, 0);
    assert.equal(h.session.select.confirmed, false);
  }
});

test('S10-02 key confirmation before Render consumes the softkey without opening', () => {
  const h = makeS05TouchHost({ choice: true });
  loadFunctions(h.c, ['handleChoiceKey']);
  h.tap(210, 390);
  assert.equal(h.c.handleChoiceKey('confirm'), true);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 8);
  h.renderPoint();
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.session.select.confirmed, true);
  assert.equal(h.c.choiceOwner.pendingPoint, null);
});

for (const phase of [8, 1, 0]) {
  test(`S10-02 phase${phase} consumes a softkey point without a menu`, () => {
    const h = makeS05TouchHost({ choice: true });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > phase) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(210, 390);
    h.renderPoint();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.c.choiceOwner.pendingPoint, null);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase);
    // S10-01: checkTouchPoint 0x357bc -> checkPointSoftKey 0x4dc70
    // dispatches '#' only after isSelectPopup becomes false at phase0;
    // EventMgr_KeyPressed 0x379c0 then sets skip before the event tick.
    assert.equal(h.session.skipping, phase === 0);
  });
}

// Approved ROP1-B20 (S06-07): queueNativeChoicePoint keeps pending X>=0.
test('Approved ROP1-B20 (S06-07): pending X=0 is not replaced by a softkey point', () => {
  const h = makeS05TouchHost({ choice: true });
  h.tap(0, 180); h.tap(210, 390);
  assert.deepEqual({ ...h.c.choiceOwner.pendingPoint }, { x: 0, y: 180 });
  assert.equal(h.menu.isOpen(), false);
  h.renderPoint();
  assert.equal(h.menu.isOpen(), false, 'the locked X=0 point is not the notebook softkey');
});
