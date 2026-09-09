import test from 'node:test';
import assert from 'node:assert/strict';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';

// MainFrame_setTouchPoint 0x4df20..0x4df34: positive stored X wins.
// GameFrame_Render 0x3daec consumes once; checkTouchPoint 0x3c908..0x3c918
// stores -16 for the FOLLOWING KeyProcess (0x3d8f4), never at PointPress.
test('S05-V02 a room point wins over a later notebook tap before Render', () => {
  const h = makeS05TouchHost();
  h.tap(120, 200); h.tap(200, 390);
  assert.ok(h.c.pendingNativeMenuOpen === null, 'no menu key before Render');
  h.frame();
  assert.equal(h.menu.isOpen(), false);
  assert.deepEqual(h.session.game.cursor, { x: 137, y: 103 });
  assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  h.frame();
  assert.ok(h.session.nativeCursorInput.confirmation);
  assert.equal(h.menu.isOpen(), false);
});

test('S05-V02 lone notebook tap runs on the second Process', () => {
  const h = makeS05TouchHost(); h.tap(200, 390);
  assert.ok(h.c.pendingNativeMenuOpen === null, 'no menu key before Render');
  assert.equal(h.session.nativeCursorInput.key, null);
  h.frame();
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.session.nativeCursorInput.key.kind, 'menu');
  h.frame();
  assert.equal(h.menu.isOpen(), true);
});

test('S05-V02 a first HUD point wins over a later world point', () => {
  const h = makeS05TouchHost(); const before = { ...h.session.game.cursor };
  h.tap(200, 390); h.tap(120, 200); h.frame();
  assert.deepEqual(h.session.game.cursor, before);
  assert.equal(h.session.nativeCursorInput.key.kind, 'menu');
  h.frame(); assert.equal(h.menu.isOpen(), true);
});

// Approved ROP1-B20 (S06-07): a room point at X=0 is kept, so the later
// notebook tap cannot open the menu.
test('Approved ROP1-B20 (S06-07): X zero is not replaced by a later notebook tap', () => {
  const h = makeS05TouchHost(); h.tap(0, 200); h.tap(200, 390);
  assert.equal(h.session.nativeCursorInput.point.x, 0);
  assert.equal(h.session.nativeCursorInput.point.y, 200);
  h.frame(); h.frame(); assert.equal(h.menu.isOpen(), false);
});

test('S05-V02 every HUD key shares the earlier world point slot', () => {
  for (const x of [20, 78, 98, 120, 141, 162, 220]) {
    const h = makeS05TouchHost(); let hudCalls = 0;
    h.c.dispatchHudAction = () => { hudCalls++; };
    h.tap(120, 200); h.tap(x, 390); h.renderPoint();
    assert.equal(hudCalls, 0, `HUD x=${x} cannot overtake the world point`);
    assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  }
});

test('S05-V02 notebook touch during scrolling stays reserved until the camera finishes', () => {
  const h = makeS05TouchHost(); h.reserve(); h.tap(200, 390); h.frame();
  assert.equal(h.session.nativeCursorInput.key.kind, 'menu');
  for (let i = 0; i < 10 && !h.menu.isOpen(); i++) h.frame();
  assert.equal(h.menu.isOpen(), true);
});

// EventMgr_checkTouchPoint 0x357f8..0x35828 tests the softkey on the
// single latched point before testing rows; it cannot overtake an older row.
test('S05-V02 a selected choice row wins over a later reference softkey', () => {
  const h = makeS05TouchHost({ choice: true });
  const row = h.c.choiceOwner.controller.snapshot().rows[0];
  h.tap(row.x + 5, row.y + 5); h.tap(200, 390);
  assert.equal(h.menu.isOpen(), false);
  h.renderPoint();
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.session.select.confirmedIndex, 0);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 8);
});

test('S05-V02 a first choice softkey installs the reference at Render, before a later row', () => {
  const h = makeS05TouchHost({ choice: true });
  const row = h.c.choiceOwner.controller.snapshot().rows[0];
  h.tap(200, 390);
  assert.equal(h.menu.isOpen(), false);
  h.tap(row.x + 5, row.y + 5);
  assert.equal(h.menu.isOpen(), false);
  h.renderPoint();
  // S10-01: consume records the Render-owned GMenuFrame install; gameStep
  // commits it after this tick's retiring choice paint and the notebook
  // composes on the next 50 ms tick.
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.choiceOwner.pendingMenuOpen?.tab, 1);
  assert.equal(h.c.choiceOwner.pendingMenuOpen?.refMode, true);
  assert.equal(h.session.select.confirmed, false);
});

test('other packs keep immediate room HUD and choice softkey routing', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    for (const choice of [false, true]) {
      const h = makeS05TouchHost({ choice, pack }); h.tap(200, 390);
      assert.equal(h.menu.isOpen(), true, `pack ${pack}, choice ${choice}`);
    }
  }
});
