/** [P3-S21-V03] A closed minimap/mission notice cannot repaint when its first
 *  art load completes.
 *
 *  Native: MainFrame_Render @0x6e654 dispatches the CURRENT nBASE_Render
 *  (@0x6e664-@0x6e66c). MiniMap_KeyPressed @0x86ccc with _isMipimapOn == 0
 *  skips the paper-motion guard (@0x86cfc-@0x86d04), frees the minimap
 *  resources at @0x86d20 and tail-calls GameFrame_SetElementFunc @0x503a8,
 *  which loads GameFrame_Render @0x5040c and installs it through
 *  MainFrame_ElementAt @0x5042c. A closed notice is no longer the owner, so
 *  its resource work can never draw; native rendering is synchronous inside
 *  the Render. The browser's image promises are the only window: the painter
 *  must re-check the owner after every await.
 *
 *  The test runs the production paintNotebookHud of src/game/rop3/boot.js over
 *  the shipped art and closes the leaf while the first image decode is held.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootPack3 } from './helpers/rop3-boot-fixture.js';
import { createPaperMachine } from '../src/render/rop3/menu.js';
import { nbMissionOpen, describeRoP3MissionNative } from '../src/render/rop3/notebook.js';

test('S21-V03: a retired notebook notice paints nothing when its art load lands', async () => {
  const { boot, renderer } = await bootPack3();
  const originalLoad = renderer.loadImage.bind(renderer);
  let release = null;
  let armed = true;
  const gate = new Promise((resolve) => { release = resolve; });
  renderer.loadImage = async (...args) => { if (armed) { armed = false; await gate; } return originalLoad(...args); };
  let current = true;
  const paper = createPaperMachine({});
  const state = nbMissionOpen({ getSwitch: () => 0, inGame: true });
  const operations = renderer.ops.length;
  const paint = boot.paintNotebookHud({
    describe: ({ onPaper, paperMot, maxFrame, lcd }) => describeRoP3MissionNative({
      st: state, inGame: true, paperMot, onPaper, maxFrame, lcd, getSwitch: () => 0,
    }),
    paper,
    text: () => '',
    isCurrent: () => current,
  });
  // The first image decode is still pending; the player closes the notice
  // (CloseLeaf: GameFrame_SetElementFunc installs GameFrame_Render).
  current = false;
  release();
  const result = await paint;
  assert.equal(result?.retired, true, 'paintNotebookHud returns retired after the owner changed');
  assert.equal(renderer.ops.length, operations, 'no draw op ran for the closed notice');
});
