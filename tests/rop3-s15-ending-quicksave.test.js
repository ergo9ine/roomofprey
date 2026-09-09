/** S15-10 / S15-11 — a scripted ending's collection save keeps its notice and
 *  never blocks the return to the title.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - EventMgr_setSwitch opcode95 @0x44ee0 unlocks the ending and calls
 *     QuickSave_OnMsgOpen(1) at 0x450a0-0x450b8; QuickSave_Render @0x532c8
 *     renders the background EventMgr @0x53398 and then falls through to the
 *     band/unconditional @0x53300/@0x53338/@0x53364, even while the tail's
 *     opcode13 delay keeps tickMovie busy.
 *   - EventMgr_tickEvent @0x4bfa8 reads the op28 leave byte [em+0x502] and
 *     calls LoadFrame_setLoadWhat(5) @0x4bfb8 without testing saveStep or
 *     quickState, so the completed notice never requires an extra key.
 *  The port's rop3QuickSaveBandSlice returned for every non-null wait and
 *  rop3ConsumeMainMenuHandoff held the handoff while a popup existed. These
 *  tests execute those exact functions (espree-extracted production source)
 *  with the real control-flow shape.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function extract(name) {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const stack = [ast];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) { for (const child of node) stack.push(child); continue; }
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) return SOURCE.slice(...node.range);
    for (const value of Object.values(node)) if (value && typeof value === 'object') stack.push(value);
  }
  throw new assert.AssertionError({ message: `${name} not found in app.js` });
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('S15-10 the quick-save band paints over a scripted yield/delay frame', async () => {
  const bands = [];
  let renders = 0;
  const sandbox = vm.createContext({
    rop3Host: { saves: { quickSavePopup: { text: '컬렉션 저장완료' }, saveStep: 1 } },
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3: {
      session: { snapshot: () => ({ wait: 'yield' }) },
      paintQuickSaveBand: async (text) => { bands.push(text); },
      paintQuickSaveBandUnderTest: true,
    },
    rop3RenderRoomWithBand: async () => { renders += 1; },
    canvas: { dataset: {} },
  });
  vm.runInContext(`${extract('rop3QuickSaveBandSlice')}\nglobalThis.__slice = rop3QuickSaveBandSlice;`, sandbox);
  const slice = sandbox.__slice;
  slice();
  await tick();
  assert.deepEqual(bands, ['컬렉션 저장완료'], 'QuickSave_Render @0x53300 draws the band over the yielding ending frame');
  assert.equal(renders, 1, 'the EventMgr background frame is rendered first (@0x53398)');
  // delay (opcode13) is the same background-owner arm
  sandbox.rop3.session.snapshot = () => ({ wait: 'delay' });
  slice();
  await tick();
  assert.deepEqual(bands, ['컬렉션 저장완료', '컬렉션 저장완료'], 'a delaying ending tail keeps the notice');
});

test('S15-10 a dialogue/select owner still owns its own frame', async () => {
  const bands = [];
  const sandbox = vm.createContext({
    rop3Host: { saves: { quickSavePopup: { text: 'x' } } },
    rop3GameStarted: true, rop3Mini: null, rop3Shell: { menu: null },
    rop3QuickSaveBusy: false, rop3QuickSaveShown: false,
    rop3: { session: { snapshot: () => ({ wait: 'dialogue' }) }, paintQuickSaveBand: async () => { bands.push(1); } },
    rop3RenderRoomWithBand: async () => {},
    canvas: { dataset: {} },
  });
  vm.runInContext(`${extract('rop3QuickSaveBandSlice')}\nglobalThis.__slice = rop3QuickSaveBandSlice;`, sandbox);
  sandbox.__slice();
  await tick();
  assert.deepEqual(bands, [], 'the dialogue frame paints its own EventMgr_Render; the overlay tail owns the band there');
});

test('S15-11 the completed collection notice never holds the lw5 title hand-off', () => {
  let dismissed = 0;
  let returned = null;
  const sandbox = vm.createContext({
    rop3GameStarted: true,
    rop3LeaveFxSeen: 0,
    rop3Host: { saves: { quickSavePopup: { text: '컬렉션 저장완료' }, dismiss: () => { dismissed += 1; } } },
    rop3: { session: { effects: [{ type: 'quicksavePrompt' }, { type: 'sceneResources', loadWhat: 5 }] } },
    rop3ReturnToMainMenu: (via) => { returned = via; },
  });
  vm.runInContext(`${extract('rop3ConsumeMainMenuHandoff')}\nglobalThis.__handoff = rop3ConsumeMainMenuHandoff;`, sandbox);
  // S17-05: Requesting frame stages lw5; next Process phase executes cleanup and main-menu entry
  assert.equal(sandbox.__handoff(), true, 'EventMgr_tickEvent @0x4bfb8 always calls LoadFrame_setLoadWhat(5)');
  assert.equal(returned, null, 'requesting frame completes without opening main menu');
  assert.equal(dismissed, 0, 'requesting frame preserves the notice');
  assert.equal(sandbox.__handoff(), true, 'LoadFrame_Process @0x6d8cc executes hand-off in next Process phase');
  assert.equal(returned, 'lw5:op28');
  assert.equal(dismissed, 1, 'the frame switch drops the QuickSave element (no key write)');
});

test('S15-11 a loadWhat 4 map change is not a main-menu hand-off', () => {
  let returned = null;
  const sandbox = vm.createContext({
    rop3GameStarted: true,
    rop3LeaveFxSeen: 0,
    rop3Host: { saves: { quickSavePopup: null, dismiss: () => {} } },
    rop3: { session: { effects: [{ type: 'sceneResources', loadWhat: 4 }] } },
    rop3ReturnToMainMenu: (via) => { returned = via; },
  });
  vm.runInContext(`${extract('rop3ConsumeMainMenuHandoff')}\nglobalThis.__handoff = rop3ConsumeMainMenuHandoff;`, sandbox);
  assert.equal(sandbox.__handoff(), false);
  assert.equal(returned, null);
});
