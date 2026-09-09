/** S11-V01 — Opening the inventory skips the frame-zero slide-in pose.
 *
 *  Native re-derivation (guest3.arm32):
 *   - GameFrame_KeyProc '3' @0x51104 calls QuickMenu_OnMsgOpen @0x89dbc during GameFrame_Process.
 *   - QuickMenu_initFrame @0x87e64 calls MainFrame_InitFrame @0x6e4c4, resetting the MainFrame
 *     counter to 0 (0x6e4cc: mov r3, #0; 0x6e4d0: str r3, [r0]).
 *   - MainFrame_Render @0x6e654 dispatches QuickMenu_Render @0x89b6c on that SAME frame without
 *     another Process step.
 *   - QuickMenu_Render uses y = 5 * frame - 103 for frame <= 2:
 *       frame 0: y = -103 (paper pose, no inventory icons)
 *       frame 1: y = -98
 *       frame 2: y = -93 (inventory icons appear)
 *
 *  Port defect:
 *   - rop3OpenLeaf sets q.firstPaint = true and resets MainFrame counter, but rop3QuickMenuSlice
 *     unconditionally called session.mainFrameProcess() before the first paint, advancing frame
 *     from 0 to 1 and skipping the frame-zero pose (y = -103).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { fnSource } from './helpers/host-input-source.js';
import { describeRoP3QuickMenu } from '../src/render/rop3/quickmenu.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S11-V01 native words: QuickMenu_initFrame zeroes MainFrame counter via MainFrame_InitFrame', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // QuickMenu_initFrame @0x87e64: 0x87e6c bl MainFrame_InitFrame @0x6e4c4
  assert.equal(BIN.readUInt32LE(0x87e6c), 0xebff9994, 'bl MainFrame_InitFrame @0x87e6c');
  // MainFrame_InitFrame @0x6e4c4:
  // 0x6e4c8 bl MainFrame_Get @0x84df8
  assert.equal(BIN.readUInt32LE(0x6e4c8), 0xeb005a4a, 'bl MainFrame_Get @0x6e4c8');
  // 0x6e4cc mov r3, #0
  assert.equal(BIN.readUInt32LE(0x6e4cc), 0xe3a03000, 'mov r3, #0 @0x6e4cc');
  // 0x6e4d0 str r3, [r0]
  assert.equal(BIN.readUInt32LE(0x6e4d0), 0xe5803000, 'str r3, [r0] @0x6e4d0');
});

test('S11-V01: opening inventory renders frame 0 first, preserving y=-103 entry pose', async () => {
  let mainFrameCount = 0;
  const q = {
    bag: [1, 2, 3], sel: 0, cur0: 0, state: 1, anim: 0, frame: 0,
    init8: 1, roster: [], firstPaint: true,
  };
  const shell = { leaf: { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 } };
  const dataset = {};

  const session = {
    wait: null,
    popup: null,
    frameCount: () => mainFrameCount,
    mainFrameProcess: () => {
      mainFrameCount += 1;
      return mainFrameCount;
    },
    resetMainFrameCount: () => {
      mainFrameCount = 0;
    },
    menuTap: () => {},
  };

  const context = vm.createContext({
    canvas: { dataset },
    rop3Shell: shell,
    rop3: {
      session,
      paintQuickMenu: async () => ({ calls: [] }),
    },
    rop3TouchLayouts: { bagPages: { 1: {} } },
    rop3QmPendingTap: null,
    rop3QmBusy: false,
    rop3SelectFrameNo: 0,
    rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
    rop3ShellText: () => '',
    rop3ShellCatalog: (fn, id) => fn(id),
    getRoP3ItemName: (id) => `Item ${id}`,
    getRoP3ItemDsc: () => '',
    getCharName: () => '',
    getCharJob: () => '',
    getKeywordSubect: () => '',
    getProfileSubect: () => '',
    rop3QmExec: () => {},
    rop3BankAct: () => null,
    rop3LeafTap: () => 'none',
  });

  vm.runInContext(fnSource('rop3QuickMenuSlice'), context);

  // Bag just opened: mainFrameCount is 0, q.firstPaint is true
  assert.equal(q.firstPaint, true, 'firstPaint flag is set on bag open');

  // First render slice
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));

  assert.equal(
    dataset.rop3QmFrame,
    '0',
    `first render slice must paint frame 0 (at base it was ${dataset.rop3QmFrame})`,
  );
  assert.equal(q.frame, 0, 'q.frame must be 0 on first slice');

  // Verify describeRoP3QuickMenu pose at frame 0 vs frame 1
  const ctx = {
    lcd: { W: 240, H: 400, CX: 120, CY: 200 },
    nt: false, maxFrame: () => 0, text: () => '', itemName: () => '',
    itemDsc: () => '', charAt: () => -1, charName: () => '', charJob: () => '',
  };
  const d0 = describeRoP3QuickMenu({ ...q, frame: 0 }, ctx);
  // At frame 0, y is 5*0 - 103 = -103, so no inven icons are drawn
  const back0 = d0.draws.find((d) => d.kind === 'sprite' && d.sprite === 'GMP');
  assert.ok(back0, 'background sprite drawn');
  assert.equal(back0.y, -103, 'frame 0 background y is -103');
  assert.ok(!d0.draws.some((d) => d.kind === 'fillBlendAlpha' && d.y === 5), 'frame 0 has no inven icons');

  // Second render slice: advances to frame 1
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));
  assert.equal(dataset.rop3QmFrame, '1', 'second slice advances to frame 1');
  assert.equal(q.frame, 1, 'q.frame is 1 on second slice');
});
