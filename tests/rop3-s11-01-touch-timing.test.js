/** S11-01 — Inventory touch actions run on pointer-down instead of after the next inventory render.
 *
 *  Native re-derivation (guest3.arm32):
 *   - MainFrame_PointPress @0x6e464 invokes stuOnEvent @0x6e498 to resolve the
 *     touch coordinate into an action ID and stores the touch point via
 *     MainFrame_setTouchPoint @0x6e0f4 (which latches the first positive touch).
 *   - QuickMenu_Render @0x89b6c:
 *     1. Draws carousel, bag, labels.
 *     2. Quick_checkLoop @0x867e0: if loop is nonzero, consumes a step and
 *        clears the pending touch via MainFrame_initTouchPoint @0x86824.
 *     3. At render tail (@0x89c84 and @0x89d08), QuickMenu_checkTouchPoint @0x87af8
 *        runs if loop == 0, executing the latched action.
 *
 *  The port previously ran touch actions synchronously at pointer-down
 *  (session.menuTap -> rop3LeafTap immediately), so items equipped/closed before
 *  the next inventory render.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { fnSource } from './helpers/host-input-source.js';
import {
  rop3QmCount, rop3QmKey, rop3QmOpen, rop3QmSetState, rop3QmTap, ROP3_QM_TD_PAGES,
} from '../src/render/rop3/quickmenu.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const layouts = loadTouchLayouts(readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json')));

test('S11-01 native words: PointPress latches touch; QuickMenu_Render consumes at tail', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // MainFrame_PointPress @0x6e464 calls stuOnEvent @0x6e498
  assert.equal(BIN.readUInt32LE(0x6e498), 0xeb0085ef, 'bl stuOnEvent @0x6e498');
  // QuickMenu_Render @0x89b6c runs Quick_checkLoop @0x89bf8 and @0x89c78
  assert.equal(BIN.readUInt32LE(0x89bf8), 0xebfff2f8, 'bl Quick_checkLoop @0x89bf8');
  assert.equal(BIN.readUInt32LE(0x89c78), 0xebfff2d8, 'bl Quick_checkLoop @0x89c78');
  // QuickMenu_Render tail branches to QuickMenu_checkTouchPoint @0x87af8
  assert.equal(BIN.readUInt32LE(0x89c94), 0xeafff797, 'b QuickMenu_checkTouchPoint @0x89c94');
});

test('S11-01: menuTap defers action until QuickMenu_Render slice tail', async () => {
  const q = {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], sel: 0, cur0: 0, held6: 0,
    init8: 0, state: 1, anim: 0, frame: 0, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0,
    mergeItem: -1, partner: -1, cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 } };
  const used = [];
  const closed = [];
  let painted = 0;
  const session = {
    wait: null, popup: null,
    game: { itemSlots: [...q.bag] },
    mainFrameProcess: () => 1,
    confirmItemUseSlot: (...args) => used.push(args),
    setItemCursor: () => {},
    initUseChar: () => {},
    setCursorMot: () => {},
    dismissPopup: () => {},
    confirmItemMerge: () => null,
    confirmItemDisassemble: () => null,
    confirmItemTransfer: () => ({ transferred: false, notice: 0 }),
    menuTap(lx, ly) {
      if (context.rop3DeferQmTap) return context.rop3DeferQmTap(lx, ly);
      return context.rop3LeafTap(lx, ly);
    },
  };
  const dataset = {};
  const rop3 = {
    session,
    paintQuickMenu: async () => {
      painted += 1;
      return { calls: [] };
    },
  };
  const context = vm.createContext({
    canvas: { dataset }, rop3Shell: shell, rop3, rop3TouchLayouts: layouts,
    rop3QmBusy: false, rop3SelectFrameNo: 0,
    rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
    rop3ShellText: () => 'A',
    rop3ShellCatalog: (fn, id) => fn(id),
    getRoP3ItemName: (id) => `Item ${id}`, getRoP3ItemDsc: () => 'D', getCharName: () => 'C', getCharJob: () => 'J',
    getKeywordSubect: () => 'K', getProfileSubect: () => 'P',
    rop3QmTap, rop3QmKey, rop3QmCount, rop3QmSetState,
    rop3QmClose: (via) => { closed.push(via); shell.leaf = null; return 'closed'; },
    rop3QmMergeDisasmSuc: () => {},
    rop3ChangeHandCursor: () => {},
    rop3ItemData: { itemById: new Map(), recipeById: new Map(), disasmById: new Map() },
    rop3ItemEventOccur: false, rop3GameStarted: true,
    ROP3_QM_TD_PAGES,
  });
  for (const name of ['rop3QmCtx', 'rop3QmExec', 'rop3QmKeyNative', 'rop3BankAct', 'rop3LeafTap']) {
    vm.runInContext(fnSource(name), context);
  }
  try {
    vm.runInContext(fnSource('rop3DeferQmTap'), context);
  } catch {
    // at base rop3DeferQmTap does not exist
  }
  vm.runInContext(fnSource('rop3QuickMenuSlice'), context);

  // Open the bag
  rop3QmOpen(q, 1, 1, { disasmOf: () => -1 });

  // Center tap on item in Inven state (120, 18) - equipping the item
  const tapResult = session.menuTap(120, 18);
  assert.equal(tapResult, 'queued', 'touch action is deferred on pointer-down');
  assert.notEqual(shell.leaf, null, 'bag remains open before render');
  assert.deepEqual(used, [], 'item is not yet equipped before render');

  // Next render slice executes the queued touch at render tail
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));
  assert.equal(painted, 1, 'QuickMenu rendered');
  assert.equal(shell.leaf, null, 'bag closed at render tail');
  assert.deepEqual(used, [[2]], 'item slot 2 was equipped at render tail');
});

test('S11-01: multiple taps before render retain positive X coordinates but overwrite stu action; X=0 replaced', async () => {
  // Native rule (MainFrame_PointPress @0x6e464, stuOnEvent @0x8fc5c, MainFrame_setTouchPoint @0x6e0f4, QuickMenu_Render @0x89b6c):
  // 1. stuOnEvent overwrites stu_info+0x10 on every press.
  // 2. MainFrame_setTouchPoint latches only if signed X <= 0; positive X rejects subsequent coordinates.
  const q = {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], sel: 0, cur0: 0, held6: 0,
    init8: 0, state: 1, anim: 0, frame: 0, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0,
    mergeItem: -1, partner: -1, cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 } };
  const used = [];
  const closed = [];
  const session = {
    wait: null, popup: null,
    game: { itemSlots: [...q.bag] },
    mainFrameProcess: () => 1,
    confirmItemUseSlot: (...args) => used.push(args),
    setItemCursor: () => {},
    initUseChar: () => {},
    setCursorMot: () => {},
    dismissPopup: () => {},
    confirmItemMerge: () => null,
    confirmItemDisassemble: () => null,
    confirmItemTransfer: () => ({ transferred: false, notice: 0 }),
    menuTap(lx, ly) {
      if (context.rop3DeferQmTap) return context.rop3DeferQmTap(lx, ly);
      return context.rop3LeafTap(lx, ly);
    },
  };
  const dataset = {};
  const rop3 = {
    session,
    paintQuickMenu: async () => ({ calls: [] }),
  };
  const context = vm.createContext({
    canvas: { dataset }, rop3Shell: shell, rop3, rop3TouchLayouts: layouts,
    rop3QmBusy: false, rop3SelectFrameNo: 0,
    rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
    rop3ShellText: () => 'A',
    rop3ShellCatalog: (fn, id) => fn(id),
    getRoP3ItemName: (id) => `Item ${id}`, getRoP3ItemDsc: () => 'D', getCharName: () => 'C', getCharJob: () => 'J',
    getKeywordSubect: () => 'K', getProfileSubect: () => 'P',
    rop3QmTap, rop3QmKey, rop3QmCount, rop3QmSetState,
    rop3QmClose: (via) => { closed.push(via); shell.leaf = null; return 'closed'; },
    rop3QmMergeDisasmSuc: () => {},
    rop3ChangeHandCursor: () => {},
    rop3ItemData: { itemById: new Map(), recipeById: new Map(), disasmById: new Map() },
    rop3ItemEventOccur: false, rop3GameStarted: true,
    ROP3_QM_TD_PAGES,
  });
  for (const name of ['rop3QmCtx', 'rop3QmExec', 'rop3QmKeyNative', 'rop3BankAct', 'rop3LeafTap', 'rop3DeferQmTap', 'rop3QuickMenuSlice']) {
    vm.runInContext(fnSource(name), context);
  }

  rop3QmOpen(q, 1, 1, { disasmOf: () => -1 });

  // Case 1: Taps (10,18) [act 15000 / LEFT] then (120,18) [act 15006 / OK] before render.
  // Native: coordinates stay (10,18), action overwritten to 15006 (OK).
  session.menuTap(10, 18);
  session.menuTap(120, 18);
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual(used, [[2]], 'action 15006 (OK) executed, equipping item slot 2');
  assert.equal(dataset.rop3SoftkeyTap?.startsWith('10,18:shell:'), true, 'coordinates retained from first tap (10, 18)');

  // Reset for Case 2: Taps (120,18) [act 15006 / OK] then (120,300) [act 15010 / CLR].
  used.length = 0;
  closed.length = 0;
  shell.leaf = { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 };
  session.menuTap(120, 18);
  session.menuTap(120, 300);
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual(used, [], 'item is NOT equipped; action was overwritten with CLR');
  assert.deepEqual(closed, ['qm:tap:15010>key:-16'], 'bag was closed via CLR action 15010');
  assert.equal(dataset.rop3SoftkeyTap?.startsWith('120,18:shell:'), true, 'coordinates retained from first tap (120, 18)');

  // Reset for Case 3: Initial X=0 is replaced by subsequent tap (0,18) then (120,18).
  used.length = 0;
  closed.length = 0;
  shell.leaf = { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 };
  session.menuTap(0, 18);
  session.menuTap(120, 18);
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual(used, [[2]], 'action 15006 (OK) executed');
  assert.equal(dataset.rop3SoftkeyTap?.startsWith('120,18:shell:'), true, 'coordinates replaced with (120, 18) because initial X was 0');

  // Case 4: Interleaved key that changes state clears pending touch (stuSetPage @0x90154)
  used.length = 0;
  closed.length = 0;
  shell.leaf = { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 };
  session.menuTap(120, 18); // latches (120,18) and act 15006
  // Press key that triggers state change / close (e.g. CLR / -16)
  context.rop3QmKeyNative(-16, 'interleaved:key:-16');
  assert.deepEqual(closed, ['qm:interleaved:key:-16'], 'bag closed immediately by key');
  assert.equal(shell.leaf, null, 'leaf cleared by close');
});
