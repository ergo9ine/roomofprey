/** S11-01 (round-2 review) — a notice tap latched with act -1 still reaches
 *  QuickMenu_checkTouchPoint at the render tail.
 *
 *  Native re-derivation (guest3.arm32):
 *   - MainFrame_PointPress @0x6e464 calls stuOnEvent @0x6e498, which writes the
 *     matched act to stu_info+0x10 (@0x8fda4) or -1 on a miss (@0x8fd74), and
 *     latches the point via MainFrame_setTouchPoint @0x6e0f4 while signed X <= 0.
 *   - QuickMenu_Render @0x89c84 calls stuExistActCode @0x8fdd8 (`adds
 *     r0,r0,#1` -> nonzero when the act is not -1). When it is zero, @0x89d08
 *     calls MainFrame_isTouchState @0x6e198, which is touchmode && stored signed
 *     X >= 0 (@0x6e1bc-@0x6e1c4). BOTH arms tail-branch to
 *     QuickMenu_checkTouchPoint @0x89c94 (pop {r4,r5,r6,lr}; b @0x87af8).
 *   - QuickMenu_checkTouchPoint @0x87af8 tests EventMgr_isNtPopup @0x41a04
 *     before the act switch (state 0 @0x87c04-@0x87c0c, states 1/2
 *     @0x87b48-@0x87b50) and dispatches MainFrame_KeyPressed(-5) @0x87ba0 for a
 *     result notice regardless of the latched act.
 *   - StuGetActCode @0x8fdb8 returns the act stuOnEvent stored; a latched -1 is
 *     a miss, so the switch must not re-derive an act from the older latched
 *     coordinates.
 *
 *  The port's src/app.js rop3QuickMenuSlice used to clear the latches and then
 *  require `act !== -1`, dropping every notice touch and every latched miss.
 *  This test drives the real host path: session menuTap -> rop3DeferQmTap ->
 *  rop3QuickMenuSlice -> rop3LeafTap -> rop3QmExec/rop3QmKeyNative with the real
 *  rop3QmTap/rop3QmKey and the real T_D_IG layouts.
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

function harness({ notice }) {
  const q = {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], sel: 0, cur0: 0, held6: 0,
    init8: 0, state: 1, anim: 0, frame: 0, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0,
    mergeItem: -1, partner: -1, cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const leaf = { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 };
  const shell = { leaf };
  const keys = [];
  const used = [];
  const closed = [];
  const session = {
    wait: notice ? 'popup' : null,
    popup: notice ? { type: 0, itemId: 6 } : null,
    game: { itemSlots: [...q.bag] },
    mainFrameProcess: () => 1,
    confirmItemUseSlot: (...args) => used.push(args),
    setItemCursor: () => {},
    initUseChar: () => {},
    setCursorMot: () => {},
    dismissPopup: () => { session.popup = null; session.wait = null; },
    confirmItemMerge: () => null,
    confirmItemDisassemble: () => null,
    confirmItemTransfer: () => ({ transferred: false, notice: 0 }),
    menuTap(lx, ly) { return context.rop3DeferQmTap(lx, ly); },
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
  for (const name of ['rop3QmCtx', 'rop3QmExec', 'rop3QmKeyNative', 'rop3BankAct', 'rop3LeafTap',
    'rop3DeferQmTap', 'rop3QuickMenuSlice']) {
    vm.runInContext(fnSource(name), context);
  }
  const nativeKey = context.rop3QmKeyNative;
  context.rop3QmKeyNative = (key, via) => { keys.push(key); return nativeKey(key, via); };
  rop3QmOpen(q, 1, 1, { disasmOf: () => -1 });
  // State 2 (merge/disasm page) holds the result notice on pages 4/6; on the
  // shipped T_D_IG layout (120,18) hits OK and (120,160) has no zone.
  rop3QmSetState(q, 2, 0, { disasmOf: () => -1 });
  return { q, leaf, shell, session, dataset, keys, used, closed, context };
}

const settle = () => new Promise((done) => setTimeout(done, 50));

test('S11-01 native words: the render tail dispatches on an act OR a pending point', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x89c8c), 0x0a00001d, 'no act code -> beq MainFrame_isTouchState @0x89d08');
  assert.equal(BIN.readUInt32LE(0x89d08), 0xebff9122, 'bl MainFrame_isTouchState @0x89d08');
  assert.equal(BIN.readUInt32LE(0x89d10), 0x1affffde, 'pending point -> b QuickMenu_checkTouchPoint @0x89c90');
  assert.equal(BIN.readUInt32LE(0x8fe00), 0xe2900001, 'stuExistActCode: adds r0,r0,#1 @0x8fe00');
  assert.equal(BIN.readUInt32LE(0x6e1bc), 0xe1d300f0, 'MainFrame_isTouchState reads signed X @0x6e1bc');
  assert.equal(BIN.readUInt32LE(0x6e1c4), 0xe1a00fa0, 'lsr r0,r0,#31 -> 1 when X >= 0 @0x6e1c4');
  assert.equal(BIN.readUInt32LE(0x89c94), 0xeafff797, 'b QuickMenu_checkTouchPoint @0x89c94');
});

test('S11-01: a notice touch queued with act -1 consumes OK at the inventory render tail', async () => {
  const h = harness({ notice: true });
  assert.equal(h.session.menuTap(120, 160), 'queued', 'pointer-down defers to the next render');
  assert.equal(h.leaf.touchAct, -1, 'the notice press latches no T_D_IG act');
  assert.deepEqual(h.keys, [], 'nothing dispatched before the render');
  h.context.rop3QuickMenuSlice();
  await settle();
  assert.deepEqual(h.keys, [-5], 'QuickMenu_checkTouchPoint dispatches OK for the notice');
  assert.equal(h.session.popup, null, 'the final result notice is dismissed');
  assert.equal(h.shell.leaf, null, 'GameFrame_SetElementFunc closes the bag');
  assert.equal(h.dataset.rop3MenuError, undefined);
});

test('S11-01: a latched -1 miss dispatches but is not re-derived from the older coordinates', async () => {
  const h = harness({ notice: false });
  // (120,18) hits OK (15006) and latches the point; (120,160) misses and
  // overwrites the act with -1 while MainFrame_setTouchPoint keeps the point.
  h.session.menuTap(120, 18);
  h.session.menuTap(120, 160);
  assert.equal(h.leaf.touchCoords?.x, 120, 'positive X coordinates stay latched');
  assert.equal(h.leaf.touchCoords?.y, 18, 'positive Y coordinates stay latched');
  assert.equal(h.leaf.touchAct, -1, 'the second press latched a miss');
  h.context.rop3QuickMenuSlice();
  await settle();
  assert.deepEqual(h.keys, [], 'a latched -1 is a miss, no key is injected');
  assert.deepEqual(h.used, [], 'the older coordinate hit is not replayed');
  assert.notEqual(h.shell.leaf, null, 'the bag stays open');
  assert.equal(h.dataset.rop3SoftkeyTap, '120,18:shell:miss', 'the pending touch still ran checkTouchPoint');
});
