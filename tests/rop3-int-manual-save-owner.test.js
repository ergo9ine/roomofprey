/** P3R2K-INT-01 — a parked System manual-save notice is not the touch owner
 *  of another GameMenu tab.
 *
 *  Native (libroomofprey3.arm32, ARM/THUMB):
 *   - SysMenu_KeyPressed @0x59738 routes digit 3 to GameMenu_LeftRight
 *     @0x56318 without reading _iSaveStep; GameMenu_select @0x55c68 opens
 *     CharMenu_OnMsgOpen and leaves the parked save step untouched.
 *   - CharMenu_Render @0x33f34 (settled paper 6) draws, scans the stored act
 *     @0x33fc0 and tails to CharMenu_checkTouchPoint @0x33c0c.
 *   - CharMenu_checkTouchPoint @0x33ce4 -> @0x33e00 injects -16 for shipped
 *     Back act 15004 (0x3a80+0x1c) through MainFrame_KeyPressed @0x6da88 and
 *     clears the touch at @0x6e1d8; it never calls SysMenu_ProcessSave or
 *     SysMenu_checkTouchPoint and never rewrites _iSaveStep.
 *   - CharMenu_KeyPressed @0x33ef4-@0x33f18 tail-calls DetailMenu_Close.
 *  The port used to route every canvas tap into saves.tap while the manual
 *  popup stood, so the Character Back press became the parked System OK.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootRoP3 } from './helpers/rop3-s12-boot.js';
import { walkRoP3WaitsByInput } from './helpers/rop3-wait-walk.js';

test('a parked System manual-save notice must not consume the Character back button', async () => {
  const app = await bootRoP3();
  const { ds, tap, fireTap, flushFrames, key, keyUp, press, zoneOf } = app;

  for (let i = 0; i < 40 && ds().rop3TitlePhase !== 'menu'; i++) {
    await tap(120, 200);
    await flushFrames(14);
  }
  assert.equal(ds().rop3TitlePhase, 'menu');

  await tap(120, 153);
  const start = zoneOf('td/T_D_MM', 4, 15001);
  await tap(start.x, start.y);
  await walkRoP3WaitsByInput({ ds, key, press, flushFrames, tap: fireTap, choose: 0, maxFrames: 8000 });
  keyUp('Enter');
  assert.equal(ds().rop3Map, '1');
  assert.equal(ds().rop3State, 'idle');

  // GameMenu -> System (tab 4) -> Save row.
  key('Escape'); await flushFrames(3); keyUp('Escape'); await flushFrames(20);
  for (let n = 0; n < 6 && ds().rop3MenuTab !== '4'; n++) { press('ArrowRight'); await flushFrames(20); }
  assert.equal(ds().rop3MenuTab, '4');
  press('Enter'); await flushFrames(30);
  assert.equal(ds().rop3Leaf, 'sys');
  press('ArrowDown'); await flushFrames(8);
  press('Enter'); await flushFrames(10);
  assert.equal(ds().rop3Quicksave, 'saved');
  assert.equal(ds().rop3MenuPopup, 'open');

  // SysMenu_KeyPressed 0x59738: digit 3 changes tab with the notice parked.
  press('3'); await flushFrames(25);
  assert.equal(ds().rop3Leaf, 'char');
  assert.equal(ds().rop3MenuPopup, 'open');

  // CharMenu back: act 15004 must dispatch CLR in this frame. The old route
  // answered quicksave:ok-defer and closed the parked System notice instead.
  const back = zoneOf('td/T_D_GM', 4, 15004);
  assert.deepEqual({ x: back.x, y: back.y }, { x: 214, y: 124 });
  await tap(back.x, back.y, 20);
  assert.equal(ds().rop3Leaf, 'closed', 'CharMenu act 15004 must dispatch CLR on this first tap');
  assert.doesNotMatch(String(ds().rop3SoftkeyTap), /quicksave:/, 'the parked System touch consumer must not answer the Character tap');
  assert.equal(ds().rop3MenuPopup, 'open', 'the parked manual notice keeps save step 1');
  assert.equal(ds().rop3Quicksave, 'saved');
});
