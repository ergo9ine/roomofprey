/** S07-10: Repeated left or right toggles the start confirmation answer.
 *
 * Native evidence:
 * - MainMenu_KeyYesNoLR @ 0x6f4a0:
 *   Keys -4, -3, 0x34, 0x36 all branch to 0x6f4d0;
 *   ldrb r2, [r3] / cmp r2, #0 / movne r2, #0 / moveq r2, #1 / strb r2, [r3]
 *   unconditionally toggles _isYesNoLSel on every accepted key, then calls
 *   MenuFrame_changeCMCursorEff(0, 0) at 0x6f4ec to restart the CMEFF cursor animation.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createYesNo, keyYesNo } from '../src/ui/rop3/popup.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';

test('S07-10: keyYesNo toggles selection on repeated same-direction key', () => {
  const yn1 = createYesNo({ isYesNoLSel: 1 }); // initial 1 (Yes)

  // First LEFT (-4): flips 1 -> 0 (No)
  const r1 = keyYesNo(yn1, -4);
  assert.equal(r1.state.isYesNoLSel, 0, 'first Left key must toggle 1 -> 0');

  // Second LEFT (-4): flips 0 -> 1 (Yes)
  const r2 = keyYesNo(r1.state, -4);
  assert.equal(r2.state.isYesNoLSel, 1, 'second consecutive Left key must toggle 0 -> 1');

  // Consecutive RIGHT keys also toggle
  const r3 = keyYesNo(r2.state, 0x36);
  assert.equal(r3.state.isYesNoLSel, 0, 'first Right key must toggle 1 -> 0');
  const r4 = keyYesNo(r3.state, 0x36);
  assert.equal(r4.state.isYesNoLSel, 1, 'second consecutive Right key must toggle 0 -> 1');
});

test('S07-10: Title adapter handles repeated left/right key with toggle and cursor reset', () => {
  let movedCount = 0;
  const titleNative = {
    paint: () => 'title',
    key: () => 'menu',
    openStart: () => {},
    startMoved: () => { movedCount += 1; },
    paintStart: () => ({ audit: [] }),
    paintMenu: () => ({ audit: [] }),
    paintConfirm: () => ({ audit: [] }),
  };

  const title = createRoP3TitleAdapter({
    canvas: { dataset: {} },
    session: {
      titleOnPhase: () => {},
      titleHasSave: () => true,
      titleActivate: () => true,
    },
    titleNative,
    touch: () => ({}),
    content: () => ({ textBanks: {} }),
    assets: () => null,
  });

  title.mount();
  title.openMainMenu();
  title.handleKey('OK'); // start menu
  title.handleKey('OK'); // continue confirm (initial isYesNoLSel = 1)

  assert.equal(title.status().phase, 'confirm', 'phase must be confirm');

  // Press Left once: must toggle selection and call startMoved
  const m1 = title.handleKey('left');
  assert.equal(m1, 'move', 'left key must report move');
  assert.equal(movedCount, 1, 'startMoved must be called on first left key');

  // Press Left a second time: must toggle again
  const m2 = title.handleKey('left');
  assert.equal(m2, 'move', 'second left key must report move');
  assert.equal(movedCount, 2, 'startMoved must be called on second left key');

  // Confirm OK: after 2 left presses from initial 1 (Yes), selection is 1 (Yes -> 0 -> 1)
  const verdict = title.handleKey('OK');
  assert.match(verdict, /yes$/, 'after two left presses, answer must be Yes (1)');
});
