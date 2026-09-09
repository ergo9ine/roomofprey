/** Pack 2 S08-01 (round 2): the title Options overlay steps the shared M_SUB
 *  subtitle cell once per scheduled Render, never on a key press.
 *
 *  Native libroomofprey2.arm32:
 *   - GameMenu_drawSubMenuTitle @0x46e28 is the only writer of the M_SUB frame
 *     byte (@0x46e88 ldrsb [_cSprMSubTitle+0x40], @0x46ea8 SP_drawSprite,
 *     @0x46eac add #1, @0x46eb0 strb).
 *   - Its callers are Render functions only (OptMenu_Render+0x40 @0x49150, ...),
 *     and MainFrame_Render @0x5b80c has one caller, timerCB @0x68c84.
 *   - OptMenu_KeyPressed @0x47804 (Up/Down -> MenuFrame_keyUpDown, Left/Right ->
 *     OptMenu_keyLR @0x46970) makes no draw call.
 *
 *  Drives the production host (src/app.js) through its real keydown listener.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { ROP2_SUBTITLE_PHASE } from '../src/render/rop2/title.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

test('S08-01: Options key presses do not step the M_SUB cell; the scheduled Render does', { timeout: 120000 }, async () => {
  const host = await bootS08Host();
  const { dataset, key, pump } = host;
  await host.toTitleMenu();
  await host.openTitleOptions();
  await pump(6); // settle: scheduled frames only

  const settled = ROP2_SUBTITLE_PHASE.cell;
  key('ArrowDown');
  key('ArrowDown');
  assert.equal(dataset().rop2OptOverlay, 'open');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, settled,
    'two Down presses with no timer frame must leave the M_SUB cell untouched (drawSubMenuTitle @0x46eac runs only in Render)');
  key('ArrowRight');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, settled, 'a value-cycle key does not step the cell either');

  await pump(1); // one admitted timerCB frame = one OptMenu_Render
  assert.equal(ROP2_SUBTITLE_PHASE.cell, (settled + 1) % 16, 'the scheduled Render steps the cell exactly once');
});
