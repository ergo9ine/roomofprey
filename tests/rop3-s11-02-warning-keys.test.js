/** S11-02 — Inventory warning screens dismiss on phone keys 7, 9, * and #.
 *
 *  Native re-derivation (guest3.arm32):
 *   - QuickMenu_KeyPressed @0x89a4c table jump at @0x89a78:
 *     - state 4 (combine fail): branches to @0x89b08 (setState(2, 0))
 *     - states 5, 6, 7 (warning screens): branch to @0x89ac8 (setState(0, 0))
 *     Neither branch checks r4 (the key value); any key dismisses the warning.
 *
 *  The port's ROP3_QM_NATIVE_KEY omitted keys 0, 7, 9, * and #, so menuKey
 *  returned 'none' and the warning screen remained stuck on screen.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { fnSource, exprSource } from './helpers/host-input-source.js';
import {
  rop3QmCount, rop3QmKey, rop3QmOpen, rop3QmSetState, rop3QmTap, ROP3_QM_TD_PAGES,
} from '../src/render/rop3/quickmenu.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S11-02 native words: QuickMenu_KeyPressed dismisses states 4-7 on any key', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // QuickMenu_KeyPressed table jump at @0x89a78:
  // state 4 @0x89a90: b @0x89b08 -> QuickMenu_setState(2, 0)
  assert.equal(BIN.readUInt32LE(0x89a90), 0xea00001c, 'state 4: b @0x89b08');
  // states 5, 6, 7 @0x89a94, @0x89a98, @0x89a9c: b @0x89ac8 -> QuickMenu_setState(0, 0)
  assert.equal(BIN.readUInt32LE(0x89a94), 0xea00000b, 'state 5: b @0x89ac8');
  assert.equal(BIN.readUInt32LE(0x89a98), 0xea00000a, 'state 6: b @0x89ac8');
  assert.equal(BIN.readUInt32LE(0x89a9c), 0xea000009, 'state 7: b @0x89ac8');
});

test('S11-02: warning screens dismiss on phone keys 7, 9, * and #', () => {
  const q = {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], sel: 0, cur0: 0, held6: 0,
    init8: 0, state: 5, anim: 0, frame: 0, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0,
    mergeItem: -1, partner: -1, cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, cursor: 0 } };
  const dataset = {};
  const context = vm.createContext({
    canvas: { dataset }, rop3Shell: shell,
    rop3: { session: { wait: null } },
    rop3ItemData: { itemById: new Map(), recipeById: new Map(), disasmById: new Map() },
    rop3QmTap, rop3QmKey, rop3QmCount, rop3QmSetState,
    rop3QmMergeDisasmSuc: () => {},
    ROP3_QM_TD_PAGES,
  });
  for (const name of ['rop3QmCtx', 'rop3QmExec', 'rop3QmKeyNative']) {
    vm.runInContext(fnSource(name), context);
  }
  context.ROP3_QM_NATIVE_KEY = vm.runInContext(exprSource('ROP3_QM_NATIVE_KEY'), context);

  // Helper simulating session.menuKey(key) for item QuickMenu leaf
  function menuKey(key) {
    const native = context.ROP3_QM_NATIVE_KEY[key];
    if (native === undefined) return 'none';
    return context.rop3QmKeyNative(native, `key:${key}`);
  }

  // Test keys 7, 9, *, # on warning state 5 (cannot combine)
  for (const testKey of ['7', '9', '*', '#']) {
    q.state = 5;
    const res = menuKey(testKey);
    assert.notEqual(res, 'none', `key '${testKey}' must be recognized by QuickMenu`);
    assert.equal(q.state, 0, `key '${testKey}' must dismiss warning state 5 back to state 0`);
  }

  // Test key 7 on state 4 (combine fail notice)
  q.state = 4;
  const res4 = menuKey('7');
  assert.notEqual(res4, 'none', "key '7' must be recognized on state 4");
  assert.equal(q.state, 2, "key '7' must dismiss combine fail state 4 back to merge state 2");
});
