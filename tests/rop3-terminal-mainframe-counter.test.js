/** Shared MainFrame counter progression across terminal frames and menu-return cadence (S17-V03).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 *  - MainFrame_Process @0x6e4d8:
 *      0x6e4e0: ldr r3, [r0] (mainFrame[0])
 *      0x6e4e8: cmp r3, #0x3e8 (1000)
 *      0x6e4ec: add r3, r3, #1
 *      0x6e4f0: str r3, [r0]
 *      0x6e4f8: ble #0x6e508
 *      0x6e500: mov r3, #0
 *      0x6e504: str r3, [r0]
 *    Old value > 1000 resets to 0 (1001 -> 0 wrap rule).
 *    Process callback increments mainFrame[0] once per scheduler frame (50ms) across
 *    all owners (room, menu, gameover, credits). 85 terminal calls from counter 33
 *    advances it to 118.
 *  - GameMenu_drawBg @0x55adc:
 *    Out-of-game action 6 draws current cell of _cSprMTitle, then 0x55bf4-0x55c08
 *    advances it only when (mainFrame[0] & 1) === 0 (even count).
 *    After 85 terminal frames (counter 118) and a full resource reload (cell 0),
 *    the first two returned menu frames (counters 119, 120) draw cell 0, cell 0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'espree';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { makeSoftwareCanvas } from './rop2-pixel-oracle.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const readAsset = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3', rel), 'utf8'));

function extractSliceFromApp(appSource) {
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  let fnSlice = null;

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3GameSlice') {
      fnSlice = appSource.slice(...node.range);
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  }

  walk(ast);
  assert.ok(fnSlice, 'rop3GameSlice must be declared in src/app.js');
  return fnSlice;
}

test('S17-V03: MainFrame_Process 1001->0 wrap rule and export on boot', async () => {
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

  assert.equal(typeof boot.stepMainFrame, 'function', 'boot must export stepMainFrame');
  assert.equal(boot.mainFrameNo(), 0, 'initial mainFrameNo is 0');

  // Advance counter to 1000
  for (let i = 0; i < 1000; i += 1) {
    boot.stepMainFrame();
  }
  assert.equal(boot.mainFrameNo(), 1000, 'counter reaches 1000');

  // 1000 -> 1001 (cmp r3, #0x3e8 <= 1000 -> add 1 -> 1001)
  boot.stepMainFrame();
  assert.equal(boot.mainFrameNo(), 1001, 'MainFrame_Process @0x6e4ec advances 1000 -> 1001');

  // 1001 -> 0 (cmp r3, #0x3e8 > 1000 -> mov r3, #0)
  boot.stepMainFrame();
  assert.equal(boot.mainFrameNo(), 0, 'MainFrame_Process @0x6e500 wraps 1001 -> 0');

  boot.stepMainFrame();
  assert.equal(boot.mainFrameNo(), 1, 'wraps back to 1');
});

test('S17-V03: Terminal frames advance shared MainFrame counter and preserve return cadence', async () => {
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

  // Player waits on menu for 33 scheduler frames
  for (let i = 0; i < 33; i += 1) {
    boot.stepMainFrame();
  }
  assert.equal(boot.mainFrameNo(), 33, 'boot counter starts at 33 before gameover');

  // 85 lawful terminal (gameover/credits) host slices execute
  for (let i = 0; i < 85; i += 1) {
    boot.stepMainFrame();
  }
  assert.equal(
    boot.mainFrameNo(),
    118,
    'MainFrame_Process @0x6e4e0-0x6e504 advances shared counter from 33 to 118 across 85 terminal frames',
  );

  // Full ending return reloads resources, resetting TITLE cell to 0
  boot.resetMainMenu(true);

  // First returned menu host frame: slice advances counter 118 -> 119 (odd)
  boot.stepMainFrame();
  assert.equal(boot.mainFrameNo(), 119, 'host game slice advances counter to 119');

  const paint1 = await boot.paintMainMenu(0);
  const cell1 = paint1.audit.find((d) => d.sprite === 'TITLE').cell;

  // Second returned menu host frame: slice advances counter 119 -> 120 (even)
  boot.stepMainFrame();
  assert.equal(boot.mainFrameNo(), 120, 'host game slice advances counter to 120');

  const paint2 = await boot.paintMainMenu(0);
  const cell2 = paint2.audit.find((d) => d.sprite === 'TITLE').cell;

  // Native GameMenu_drawBg @0x55adc: (frame 119 & 1) !== 0 does NOT advance cell.
  // Both paint1 and paint2 draw cell 0!
  assert.equal(cell1, 0, 'first returned frame draws cell 0 at counter 119');
  assert.equal(cell2, 0, 'second returned frame draws cell 0 at counter 120 (native cadence [0, 0])');

  // Painters must not independently advance mainFrameNo
  assert.equal(
    boot.mainFrameNo(),
    120,
    'painters consume mainFrameNo snapshot without independently stepping it',
  );
});

test('S17-V03: rop3GameSlice steps rop3.stepMainFrame across game slices', () => {
  const appSource = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const fnSlice = extractSliceFromApp(appSource);

  assert.match(
    fnSlice,
    /rop3\.stepMainFrame\?\.?\(\)/,
    'rop3GameSlice in src/app.js must step rop3.stepMainFrame() on every host game slice',
  );
});
