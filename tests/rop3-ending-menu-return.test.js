/** Main-menu background animation cell reset on ending return (S17-10).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 *  - LoadFrame_Initialize @0x6d54c: lw5 arm @0x6d5e8-0x6d5f4 stores finalizer type 3.
 *  - LoadFrame_Finalize @0x6d858-0x6d864: calls MainMenu_OnMsgOpen(1), then SM_PlayBg(1).
 *  - MainMenu_OnMsgOpen @0x712e0: r0!=0 arm @0x712f8 calls MainMenu_loadRes,
 *    releasing the sprite holder via UM_knlFree @0x8f720-0x8f724 so reload
 *    via SP_loadSprite @0x8ba48-0x8ba4c zeroes the loaded cell for _cSprMTitle.
 *  - Light returns (MainMenu_OnMsgOpen(0) @0x8eebc from start menu) preserve the cell.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { makeSoftwareCanvas } from './rop2-pixel-oracle.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const readAsset = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3', rel), 'utf8'));

test('S17-10: full ending return resets main-menu background cell to 0; light return preserves it', async () => {
  const sw = makeSoftwareCanvas(240, 400);
  const boot = await createRoP3Boot({
    renderer: {
      ctx: sw.ctx,
      canvas: sw.canvas,
      loadImage: async () => ({ width: 10, height: 10, px: new Uint8ClampedArray(400) }),
    },
    canvas: sw.canvas,
    fetchJson: async (p) => readAsset(p),
    href: 'http://localhost/?game=3',
  });

  // Advance 34 main-menu frames: action 6 advances every even MainFrame frame (34 frames -> cell 17)
  for (let i = 0; i < 34; i += 1) {
    boot.stepMainFrame();
    await boot.paintMainMenu(0);
  }

  // Light return (MainMenu_OnMsgOpen(0)): retains background cell (17)
  boot.resetMainMenu(false);
  boot.stepMainFrame();
  const lightRes = await boot.paintMainMenu(0);
  const lightTitle = lightRes.audit.find((d) => d.sprite === 'TITLE');
  assert.equal(
    lightTitle.cell,
    17,
    'light MainMenu_OnMsgOpen(0) retains previous background cell',
  );

  // Full ending return (MainMenu_OnMsgOpen(1)): resets background cell to 0
  boot.resetMainMenu(true);
  boot.stepMainFrame();
  const fullRes = await boot.paintMainMenu(0);
  const fullTitle = fullRes.audit.find((d) => d.sprite === 'TITLE');
  assert.equal(
    fullTitle.cell,
    0,
    'native MainMenu_OnMsgOpen(1) @0x712f8 resets background action 6 cell to 0',
  );

  // Re-advance to cell 17 and verify adapter wiring
  for (let i = 0; i < 34; i += 1) {
    boot.stepMainFrame();
    await boot.paintMainMenu(0);
  }

  const titleAdapter = createRoP3TitleAdapter({
    ctx: sw.ctx,
    canvas: sw.canvas,
    titleNative: {
      paint: () => boot.paintTitle(),
      key: (code) => boot.titleKey(code),
      paintMenu: (curSel) => boot.paintMainMenu(curSel),
      resetMenu: (full) => boot.resetMainMenu(full),
      paintStart: () => {},
      openStart: () => {},
      startMoved: () => false,
      startReady: () => true,
    },
  });

  titleAdapter.openMainMenu({ full: true });
  boot.stepMainFrame();
  const adapterRes = await boot.paintMainMenu(0);
  const adapterTitle = adapterRes.audit.find((d) => d.sprite === 'TITLE');
  assert.equal(
    adapterTitle.cell,
    0,
    'title adapter openMainMenu({ full: true }) resets background action 6 cell to 0',
  );
});
