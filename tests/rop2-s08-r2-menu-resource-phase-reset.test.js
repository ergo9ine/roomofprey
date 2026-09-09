/** Pack 2 S08-06 (round 2): the menu sprite animation phases restart at the
 *  native resource rebuild boundaries.
 *
 *  Native libroomofprey2.arm32:
 *   - MenuFrame_ReleaseRes @0x63a94 (its only caller LoadFrame_Process lw3
 *     @0x5b79c, i.e. entering a run) releases MAIN/M_SUB at 0x63ab8/0x63ac4;
 *     Gbm_ReleaseImage -> UM_knlFree @0x75f80..0x75f84 NULLs the image.
 *     MenuFrame_LoadMenuRes @0x63b38 reloads it (only a NULL image) through
 *     SP_loadSpResS @0x72a34 -> SP_loadSprite @0x72440, whose
 *     0x72a18-0x72a20 stores 0 to the frame byte (struct+0x40) that
 *     GameMenu_drawSubMenuTitle @0x46e88/@0x46eb0 uses.
 *   - GameMenu_ReleaseRes @0x4a0e4 (called from GameFrame_ReleaseRes
 *     @0x44c80) / GameMenu_LoadRes @0x4a17c (GameFrame_loadRes @0x44cfc ->
 *     SP_loadSpResS @0x4a1dc) do the same for the GM_T byte.
 *  Ordinary menu open/close and tab changes within one resource lifetime do
 *  NOT touch the loaded sprite, so the phase survives them.
 *
 *  Drives the real host (?game=2 src/app.js): title Options frames, then the
 *  production Start -> New Game -> 예 path, and the real menu element module.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { ROP2_SUBTITLE_PHASE } from '../src/render/rop2/title.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

test('S08-06: resetResourcePhase zeroes the GM_T frame byte (SP_loadSprite @0x72a18-0x72a20)', () => {
  const menu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => null });
  for (let i = 0; i < 9; i += 1) menu.stepAnim();
  assert.equal(menu.snapshot().anim, 9, 'nine drawn frames leave the GM_T cell at 9');
  menu.resetResourcePhase();
  assert.equal(menu.snapshot().anim, 0, 'GameMenu_LoadRes @0x4a17c reloads the sprite at cell 0');
});

test('S08-06: starting a run resets the shared M_SUB cell that title Options advanced', { timeout: 180000 }, async () => {
  const host = await bootS08Host();
  const { dataset, key, pump } = host;
  await host.toTitleMenu();
  await host.openTitleOptions();
  await pump(8); // OptMenu_Render steps the shared byte once per frame (@0x46eac)
  assert.ok(ROP2_SUBTITLE_PHASE.cell > 0, 'title Options advanced the shared M_SUB cell');

  key('Escape'); // OptMenu CLR -> close, same resource lifetime: the phase is kept
  await pump(2);
  assert.equal(dataset().rop2OptOverlay, 'closed');
  assert.ok(ROP2_SUBTITLE_PHASE.cell > 0, 'closing Options within the title keeps the shared cell');

  // Start -> New Game (no stored run: the load arm skips its confirm and
  // goes straight to setLoadWhat(3) -> startRoP2Run('new')).
  await host.openStartMenu();
  await host.subMenuTo('start', 0);
  key('Enter');
  await host.waitFor((d) => d.rop2Map === '0' && String(d.rop2State ?? '').startsWith('wait:'), 'run entry');

  assert.equal(ROP2_SUBTITLE_PHASE.cell, 0,
    'LoadFrame lw3 @0x5b79c -> MenuFrame_ReleaseRes @0x63a94 reload restarts the M_SUB byte at 0');
});
