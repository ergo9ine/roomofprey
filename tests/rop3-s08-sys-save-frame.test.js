/** S08-04: the system save popup shows 저장완료 on the frame that writes.
 *
 *  Native SysMenu_Render 0x5700c on the settled sheet (paper 0x0d @0x5702c):
 *  SysMenu_ProcessSave @0x5703c runs BEFORE the step is read (@0x57048) and
 *  the popup text is drawn (@0x5718c). SysMenu_ProcessSave @0x531e8:
 *  step 3 -> 2 (0x5327c); step 2 -> GameData_saveType(state) + T_SYS17 +
 *  step 1 (0x53240..0x53274). So frames (step,text) are (2,저장중),
 *  (1,저장완료), (1,저장완료) and the write lands on frame 2.
 *
 *  The port captured the popup text before its pump ticked the save machine,
 *  leaving the done text one render late. This test runs the REAL
 *  rop3GameMenuSlice plus the REAL pump tick block extracted from app.js and
 *  the production QuickSave machine (src/ui/rop3/quicksave3.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { createRoP3QuickSaveMachine } from '../src/ui/rop3/quicksave3.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

const SLICE = slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8');
const PUMP_FRAME = slice('          const sysPaperMoving =', '          rop3QuickMenuSlice(');

const T_SYS = { 16: '저장중', 17: '저장완료', 18: '저장중', 19: '저장완료', 20: '저장할 수 없습니다' };
const writes = [];
const machine = createRoP3QuickSaveMachine({
  session: { pauseRoP3Timers() {}, manualSaveBlockedBy: () => null, isNoSave: () => false },
  saves: {
    saveRun: () => { writes.push('run'); return true; },
    flushCollectionSave: () => { writes.push('kg'); return true; },
  },
  textFor: (id) => T_SYS[id] ?? '',
  doneWidth: 240,
});

const menu = { tab: 4, box: { tab: 4 }, ui: { gmUiState: 5, changeGmUiState() {} }, paper: { paperMot: 0x0d }, snapshot: {} };
const leaf = { kind: 'sys', cursor: 1, cm: { action: 1, cell: 0 } };
const captured = [];

const context = vm.createContext({
  canvas: { dataset: {} },
  rop3Shell: { menu, leaf },
  rop3LeafTap: () => 'none',
  rop3GameMenuTap: () => 'none',
  rop3Host: {
    saves: {
      get quickSavePopup() { return machine.popup; },
      advanceSave: () => machine.advanceSave(),
      consumePendingTouch: () => machine.consumePendingTouch(),
      tick: (ms) => machine.tick(ms),
    },
  },
  rop3FramePeriodMs: 50,
  rop3ShellText: (bank, id) => (bank === 't/T_SYS' ? (T_SYS[id] ?? '') : ''),
  rop3: {
    async paintGameMenuFrame({ leaf: plan }) {
      captured.push(plan?.saving?.text ?? null);
      return { events: [], state: 5, paperMot: menu.paper.paperMot, cm: plan?.cm };
    },
  },
  rop3CloseGameMenu() {},
  rop3NbHoldStep() {},
  rop3NbLeafPlan: () => null,
  rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
  rop3HelpLines: () => 1,
  rop3HelpPageScroll: () => 0,
  rop3WallNow: () => 0,
  performance: { now: () => 0 },
});
// Both the slice and the pump's save-step block run from their REAL extracted
// source; the wrapper only names them for the frame loop.
const api = vm.createContext ? vm.runInContext(
  `${SLICE}\nconst __frameBlock = () => {\n${PUMP_FRAME}\n};\n({ frame: __frameBlock });`,
  context,
) : null;

test('the write frame already paints 저장완료 (native ProcessSave before draw)', async () => {
  machine.requestQuickSave({ mode: 0 });
  assert.equal(machine.saveStep, 3, 'manual save request parks at step 3');
  assert.equal(machine.popup.text, '저장중');

  // While the SysMenu sheet is still opening (paper != 0x0d, @0x5702c), ProcessSave does not step.
  menu.paper.paperMot = 9;
  api.frame();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(machine.saveStep, 3, 'moving paper skips SysMenu_ProcessSave (@0x5702c)');
  captured.length = 0;

  menu.paper.paperMot = 0x0d;
  const steps = [];
  for (let frame = 0; frame < 3; frame += 1) {
    api.frame();
    await new Promise((resolve) => setImmediate(resolve));
    steps.push([machine.saveStep, captured[frame]]);
  }

  assert.deepEqual(captured, ['저장중', '저장완료', '저장완료']);
  assert.deepEqual(steps.map(([step]) => step), [2, 1, 1]);
  assert.equal(writes.length, 1, 'one write, on the second render');
  assert.equal(machine.writeCount, 1);
});
