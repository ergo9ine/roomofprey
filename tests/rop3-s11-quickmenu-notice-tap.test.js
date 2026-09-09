/** S11-V01 — a touch with no inventory act still dismisses an item notice.
 *
 *  Native re-derivation (guest3.arm32):
 *   - QuickMenu_Render @0x89b6c reaches the touch handler at @0x89c84 via
 *     stuExistActCode; when no act code exists it tests MainFrame_isTouchState
 *     @0x89d08 and tail-branches to QuickMenu_checkTouchPoint @0x87af8
 *     (@0x89c94).
 *   - QuickMenu_checkTouchPoint @0x87af8 calls EventMgr_isNtPopup before its
 *     act-code switch: state 0 at @0x87c04-@0x87c0c, states 1/2 at
 *     @0x87b48-@0x87b50. A nonzero result branches to @0x87ba0
 *     MainFrame_KeyPressed(-5) regardless of the act code.
 *   - MainFrame_isTouchState @0x6e198 = touch-phone flag && pending point >= 0
 *     (@0x6e1a8-@0x6e1c8), so any valid screen touch qualifies.
 *
 *  The port returned `miss` as soon as no T_D_IG zone matched and never
 *  reached rop3QmTap's ctx.nt shortcut. The test drives the real extracted
 *  rop3LeafTap/rop3QmExec/rop3QmKeyNative with the real rop3QmTap/rop3QmKey
 *  over the real T_D_IG layouts: (120,160) has no zone on the item pages
 *  (0/2 use 3/5 and 4/6) yet must advance/dismiss the notice.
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
    init8: 0, state: 0, anim: 0, frame: 0, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0,
    mergeItem: -1, partner: -1, cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, cursor: 0 } };
  const session = {
    wait: notice ? 'popup' : null,
    popup: notice ? { type: 0, itemId: 3 } : null,
    game: { itemSlots: [...q.bag] },
    confirmItemUseSlot: () => {},
    setItemCursor: () => {},
    initUseChar: () => {},
    setCursorMot: () => {},
    dismissPopup: () => { session.popup = null; session.wait = null; },
    confirmItemMerge: () => null,
    confirmItemDisassemble: () => null,
    confirmItemTransfer: () => ({ transferred: false, notice: 0 }),
  };
  const dataset = {};
  const context = vm.createContext({
    canvas: { dataset }, rop3Shell: shell, rop3: { session }, rop3TouchLayouts: layouts,
    rop3QmTap, rop3QmKey, rop3QmCount, rop3QmSetState,
    rop3QmClose: () => { shell.leaf = null; return 'closed'; },
    rop3QmMergeDisasmSuc: () => {},
    rop3ChangeHandCursor: () => {},
    rop3ItemData: { itemById: new Map(), recipeById: new Map(), disasmById: new Map() },
    rop3ItemEventOccur: false, rop3GameStarted: true,
    ROP3_QM_TD_PAGES,
  });
  for (const name of ['rop3QmCtx', 'rop3QmExec', 'rop3QmKeyNative', 'rop3BankAct', 'rop3LeafTap']) {
    vm.runInContext(fnSource(name), context);
  }
  rop3QmOpen(q, 1, 1, { disasmOf: () => -1 });
  rop3QmSetState(q, 2, 0, { disasmOf: () => -1 }); // merge state holding the result notice
  return { q, shell, session, dataset, context };
}

test('S11-V01 native words: checkTouchPoint tests the notice before the act switch', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x87c04), 0xebfee77e, 'state 0: bl EventMgr_isNtPopup @0x87c04');
  assert.equal(BIN.readUInt32LE(0x87c0c), 0x1affffe3, 'state 0: nonzero -> @0x87ba0');
  assert.equal(BIN.readUInt32LE(0x87b48), 0xebfee7ad, 'states 1/2: bl EventMgr_isNtPopup @0x87b48');
  assert.equal(BIN.readUInt32LE(0x87b50), 0x1a000012, 'states 1/2: nonzero -> @0x87ba0');
  assert.equal(BIN.readUInt32LE(0x87ba0), 0xe3e00004, 'mvn r0,#4 = OK(-5) @0x87ba0');
  assert.equal(BIN.readUInt32LE(0x89d08), 0xebff9122, 'bl MainFrame_isTouchState @0x89d08');
});

test('S11-V01: a no-act touch dismisses the result notice; a bare zone miss stays inert', () => {
  const hit = harness({ notice: true });
  const verdict = hit.context.rop3LeafTap.call(null, 120, 160);
  assert.equal(verdict, 'closed', 'the notice consumes the OK and closes the bag');
  assert.equal(hit.shell.leaf, null, 'GameFrame_SetElementFunc ran');
  assert.equal(hit.session.wait, null, 'the notice popup was dismissed');

  const miss = harness({ notice: false });
  assert.equal(miss.context.rop3LeafTap.call(null, 120, 160), 'miss', 'no notice: a zone miss stays inert');
  assert.equal(miss.shell.leaf?.kind, 'item', 'the bag is untouched');
  assert.equal(miss.dataset.rop3MenuKey, 'leaf:item:miss');
});
