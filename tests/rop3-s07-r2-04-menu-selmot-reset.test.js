/**
 * S07-R2-04: Returning to the same main-menu row between paints loses the selection animation reset.
 *
 * Native reference:
 * - MainMenu_KeyPressed @0x70fb4:
 *   0x71104 calls MenuFrame_keyUpDownRow; when it moves, 0x71130..0x71140 passes signed curSel*2
 *   to MainMenu_setSelMot for EACH key event.
 * - MainMenu_setSelMot @0x6e728:
 *   0x6e73c stores the motion argument (_iMMSprMot) and 0x6e748 unconditionally zeroes _cSprMM+0x40.
 * - MainMenu_checkTouchPoint @0x70b6c:
 *   Calls MainMenu_setSelMot(curSel*2) immediately upon touch move.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { bootPack3 } from './helpers/rop3-boot-fixture.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';

test('S07-R2-04: DOWN then UP between paints resets MainMenu selection animation to action 0 cell 0', async () => {
  const { boot } = await bootPack3();

  const titleNative = {
    paint: () => boot.paintTitle(),
    key: (code) => boot.titleKey(code),
    paintMenu: (curSel) => boot.paintMainMenu(curSel),
    resetMenu: (full) => boot.resetMainMenu(full),
    menuMoved: (curSel) => boot.mainMenuMoved(curSel),
    paintStart: (curSel, mainSel, labels) => boot.paintStartMenu(curSel, mainSel, labels),
    openStart: (fresh) => boot.openStartMenu(fresh),
    startMoved: () => boot.startMenuMoved(),
    startReady: () => boot.startMenuReady(),
  };

  const adapter = createRoP3TitleAdapter({
    container: { appendChild: () => {}, querySelector: () => null, remove: () => {} },
    content: () => null,
    session: {
      titleActivate: () => {},
      titleOnPhase: () => {},
      titleHasSave: () => false,
      titleTouchSfx: () => {},
    },
    titleNative,
  });

  adapter.mount();
  adapter.openMainMenu();
  assert.equal(adapter.status().phase, 'menu', 'Must be in menu phase');

  // Paint 7 menu frames at row 0 so row 0 finishes entry action 0 (maxFrame=2) and enters idle action 1
  let lastAudit = null;
  for (let i = 0; i < 7; i += 1) {
    boot.stepMainFrame();
    lastAudit = await boot.paintMainMenu(adapter.status().menuSel);
  }

  const mmSprAudit7 = lastAudit.audit.find((a) => a.sprite === 'MMSPR');
  assert.ok(mmSprAudit7, 'MMSPR op must be present in menu paint audit');
  assert.equal(mmSprAudit7.action, 1, 'Row 0 must be in idle loop action 1 after 7 frames');

  // Now press DOWN then UP within the same paint interval (before next paint)
  const downRes = adapter.handleKey('down');
  assert.equal(downRes, 'move', 'DOWN must report move');
  assert.equal(adapter.status().menuSel, 1, 'Cursor must move to row 1');

  const upRes = adapter.handleKey('up');
  assert.equal(upRes, 'move', 'UP must report move');
  assert.equal(adapter.status().menuSel, 0, 'Cursor must return to row 0');

  // Paint the next frame at row 0
  boot.stepMainFrame();
  const nextAudit = await boot.paintMainMenu(adapter.status().menuSel);
  const mmSprNext = nextAudit.audit.find((a) => a.sprite === 'MMSPR');

  assert.ok(mmSprNext, 'MMSPR op must be present in menu paint audit');
  // Native rule: MainMenu_KeyPressed -> MainMenu_setSelMot(0*2) reset motion to 0, cell to 0
  assert.equal(mmSprNext.action, 0, 'Selection animation must reset to action 0 after DOWN then UP');
  assert.equal(mmSprNext.cell, 0, 'Selection animation cell must reset to cell 0 after DOWN then UP');
});
