/** S11-05 — a touch pending during the automatic carousel step is dropped.
 *
 *  Native re-derivation (guest3.arm32):
 *   - QuickMenu_Render @0x89b6c runs Quick_checkLoop @0x867e0 at @0x89bf8
 *     (inventory arm) and @0x89c78 (state 0/2 tail) BEFORE it reads the
 *     pending touch; a nonzero result returns at @0x89c04 / @0x89c80 and
 *     never reaches QuickMenu_checkTouchPoint @0x87af8.
 *   - Quick_checkLoop @0x867e0: loop > 0 -> `mvn r0,#3` = KeyPressed(-4,
 *     RIGHT) @0x86810, loop := loop-1 @0x8681c/@0x86820,
 *     MainFrame_initTouchPoint @0x86824 (clears the pending touch) and
 *     returns 1; loop < 0 mirrors it with `mvn r0,#2` = -3 (LEFT)
 *     @0x86830-@0x86844.
 *
 *  The port's touch handler runs between frames, so it used to act on the
 *  centre tap while `q.loop` was still nonzero: it equipped the intermediate
 *  carousel slot and closed the bag before the remaining automatic move.
 *  This test drives the real extracted rop3LeafTap/rop3QmExec/rop3QmKeyNative
 *  (with the real rop3QmTap/rop3QmKey and the real T_D_IG layouts) and the
 *  real QuickMenu frame plan.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { fnSource } from './helpers/host-input-source.js';
import {
  describeRoP3QuickMenu, rop3QmCount, rop3QmKey, rop3QmOpen, rop3QmSetState, rop3QmTap, ROP3_QM_TD_PAGES,
} from '../src/render/rop3/quickmenu.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const layouts = loadTouchLayouts(readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json')));

function menuCtx(nt = false) {
  return {
    lcd: { W: 240, H: 400, CX: 120, CY: 200 }, nt, maxFrame: () => 0,
    text: () => 'A', itemName: () => 'N', itemDsc: () => 'D',
    charAt: () => -1, charName: () => 'C', charJob: () => 'J',
  };
}

function harness() {
  const q = {
    bag: Array.from({ length: 16 }, (_, i) => i + 1), sel: 0, cur0: 0, held6: 0, init8: 0, state: 0, anim: 0,
    frame: 0, menuCur: 0, count4: 16, cm: [[0, 0], [0, 0]], chars: 0, mergeItem: -1, partner: -1,
    cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, cursor: 0 } };
  const used = [];
  const closed = [];
  const session = {
    wait: null, popup: null,
    game: { itemSlots: [...q.bag] },
    confirmItemUseSlot: (...args) => used.push(args),
    setItemCursor: () => {},
    initUseChar: () => {},
    setCursorMot: () => {},
    dismissPopup: () => {},
    confirmItemMerge: () => null,
    confirmItemDisassemble: () => null,
    confirmItemTransfer: () => ({ transferred: false, notice: 0 }),
  };
  const context = vm.createContext({
    canvas: { dataset: {} }, rop3Shell: shell, rop3: { session }, rop3TouchLayouts: layouts,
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
  // Open the bag exactly as GameFrame_KeyProc '3' does (@0x5111c).
  rop3QmOpen(q, 1, 1, { disasmOf: () => -1 });
  return { q, shell, used, closed, context };
}

test('S11-05 native words: Quick_checkLoop consumes the pending touch before the touch read', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x89bf8), 0xebfff2f8, 'bl Quick_checkLoop @0x89bf8 (inventory arm)');
  assert.equal(BIN.readUInt32LE(0x89c78), 0xebfff2d8, 'bl Quick_checkLoop @0x89c78 (state 0/2 tail)');
  assert.equal(BIN.readUInt32LE(0x86810), 0xe3e00003, 'loop > 0: mvn r0,#3 = KeyPressed(-4, RIGHT) @0x86810');
  assert.equal(BIN.readUInt32LE(0x86814), 0xebff9c9b, 'bl MainFrame_KeyPressed @0x86814');
  assert.equal(BIN.readUInt32LE(0x86830), 0xe3e00002, 'loop < 0: mvn r0,#2 = KeyPressed(-3, LEFT) @0x86830');
  assert.equal(BIN.readUInt32LE(0x8681c), 0xe2433001, 'loop := loop-1 @0x8681c');
  assert.equal(BIN.readUInt32LE(0x86824), 0xebff9e6b, 'MainFrame_initTouchPoint (touch cleared) @0x86824');
  assert.equal(BIN.readUInt32LE(0x86844), 0xebff9e63, 'loop < 0 mirror clears the touch @0x86844');
});

test('S11-05: a centre tap during the queued carousel move is discarded, not equipped', () => {
  const h = harness();
  const { q, shell, used, context } = h;
  assert.equal(q.state, 1, 'bag open in Inven state');
  assert.equal(q.sel, 15, 'full open selects the last slot');

  // Tap the outer-right carousel slot (act 15008, T_D_IG page 1).
  const outer = context.rop3LeafTap.call(null, 191, 20);
  assert.equal(outer, 'qm:tap:15008');
  assert.equal(q.loop, 2, 'QuickMenu_checkTouchPoint queues two one-step moves (@0x87b78+)');

  // Frame 1: Quick_checkLoop consumes one step and clears the pending touch.
  const step = describeRoP3QuickMenu(q, menuCtx());
  assert.deepEqual(step.calls, [['MainFrame_KeyPressed', -4]], 'one injected step');
  context.rop3QmExec(step.calls, 'loop');
  assert.equal(q.loop, 1, 'one step remains');
  assert.equal(q.sel, 0, 'carousel moved to the intermediate slot');

  // A centre tap arrives with loop == 1: the native render clears it and
  // returns before QuickMenu_checkTouchPoint.
  const verdict = context.rop3LeafTap.call(null, 120, 18);
  assert.equal(verdict, 'loop', 'the pending touch is dropped for this frame');
  assert.equal(shell.leaf?.kind, 'item', 'the bag stays open');
  assert.deepEqual(used, [], 'no intermediate slot is equipped');
  assert.equal(q.loop, 1, 'the queued step is untouched by the dropped touch');

  // The remaining step finishes; afterwards the same centre tap acts.
  const step2 = describeRoP3QuickMenu(q, menuCtx());
  context.rop3QmExec(step2.calls, 'loop');
  assert.equal(q.loop, 0, 'the carousel settles');
  const verdict2 = context.rop3LeafTap.call(null, 120, 18);
  assert.equal(verdict2, 'closed');
  assert.equal(shell.leaf, null, 'the settled centre tap closes the bag');
  assert.deepEqual(used, [[1]], 'the settled centre slot is equipped');
});
