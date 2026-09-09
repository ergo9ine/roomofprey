import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext, settle } from './helpers/s07-host.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';

// MainFrame_Process 0x4e408..0x4e424 compares the OLD counter to 1000;
// TitleFrame_KeyPressed 0x5e1f8..0x5e204 reads counter>9 on EVERY input.
// Approved ROP1-B21 (S07-02): the port latches titleGateOpen once frame > 9 so 1001 -> 0 wrap no longer locks input.
test('ROP1-B21 (S07-02): title input gate remains open after the 1001 -> 0 wrap', async () => {
  let wall = 1000;
  const c = hostContext(['frameLoop', 'nextTickAnchor'], {
    GAME_PACK: { id: 1 }, screen: 'title', request: 1, appHidden: false,
    Date: { now: () => wall },
    // Approved ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock.
    gameTouchClock: () => wall,
    gameFrame: 1000, lastTick: 1000, TITLE_CADENCE_MS: 50,
    titleMenu: null, titleMount: null, rankingOverlay: null,
    requestAnimationFrame() {}, processNativeTitleContinue() { return false; },
    processNativeTitleDismiss() {}, drawTitle: async () => 'painted',
  });
  const menu = createNativeTitleMenu({ getProcessFrame: () => c.gameFrame, endings: [] });
  wall = 1050; c.frameLoop(wall); await settle();
  assert.equal(c.gameFrame, 1001); assert.equal(menu.isTitleInputOpen(), true);
  wall = 1100; c.frameLoop(wall); await settle();
  assert.equal(c.gameFrame, 0); assert.equal(menu.isTitleInputOpen(), true);
  assert.notEqual(menu.pressKey('ok').intent, null);
  for (let counter = 1; counter <= 10; counter++) {
    wall = 1100 + counter * 50; c.frameLoop(wall); await settle();
    assert.equal(c.gameFrame, counter);
    assert.equal(menu.isTitleInputOpen(), true);
  }
});
