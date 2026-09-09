/** S08-12: the parent menu accepts the confirm touch during its closing fade.
 *
 *  Native GameMenu_checkTouchPoint 0x565d8: the gmUiState==2 test at
 *  0x56644..0x56648 guards only the tab-strip arm 0x56638 (acts 15000..15004,
 *  `sub r3,r3,#0x3a80`/`#0x18`). Act 15007 follows 0x566a0, which rejects
 *  state 1 only, and sends -5 through GameMenu_KeyPressed 0x563a8; that OK
 *  arm 0x56520..0x5653c has no closing-state test, calls GameMenu_select and
 *  clears the main-sheet flag. The keyboard -16 arm does have the 0x56514
 *  state-2 refusal.
 *
 *  The port dropped every act in state 2 before reaching 15007.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { ROP3_GM_TD_PAGES, gameMenuActOutcome } from '../src/render/rop3/menu.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

test('act 15007 reaches OK in closing state 2; tab acts stay guarded', () => {
  assert.deepEqual(gameMenuActOutcome(15007, { state: 2, currentTab: 4 }), { kind: 'key', key: -5 });
  assert.deepEqual(gameMenuActOutcome(15007, { state: 1, currentTab: 4 }), { kind: 'drop' });
  assert.deepEqual(gameMenuActOutcome(15007, { state: 3, currentTab: 4 }), { kind: 'key', key: -5 });
  assert.deepEqual(gameMenuActOutcome(15003, { state: 2, currentTab: 4 }), { kind: 'drop' });
  // 15005/15006 (0x566c0) have no state gate; the resulting -16 is refused by
  // GameMenu_KeyPressed (0x56514), which the host mirrors below.
  assert.deepEqual(gameMenuActOutcome(15005, { state: 2, currentTab: 4 }), { kind: 'key', key: -16 });
});

test('the host tap dispatcher opens the selected tab on act 15007 in state 2', () => {
  const code = slice('    function rop3GameMenuTap(', '    // [rop3-host-r4]\n    /** SysMenu_select');
  const menu = { tab: 4, box: { tab: 4 }, ui: { gmUiState: 2, changeGmUiState() {} }, uiFrom: 2 };
  let act = 15007;
  const opened = [];
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { menu },
    rop3: { session: { wait: null } },
    ROP3_GM_TD_PAGES,
    rop3BankAct: (_bank, page) => (page === 0 ? act : -1),
    gameMenuActOutcome,
    rop3SelectPopupLive: () => false,
    rop3OpenTabLeaf: (tab) => { opened.push(tab); return `leaf:${tab}`; },
    rop3FadeCloseGameMenu: () => { throw new Error('15007 must not close'); },
  });
  vm.runInContext(`${code}\nrop3GameMenuTap;`, context);
  assert.equal(context.rop3GameMenuTap(100, 350), 'leaf:4');
  assert.deepEqual(opened, [4]);
});

test('the host close refuses to start a second fade in state 2', () => {
  const code = slice('    function rop3FadeCloseGameMenu(', '    function rop3CloseGameMenu(');
  const menu = { ui: { gmUiState: 2 }, closing: null, snapshot: {} };
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { menu },
    rop3CloseGameMenu: () => 'closed',
  });
  vm.runInContext(`${code}\nrop3FadeCloseGameMenu;`, context);
  assert.equal(context.rop3FadeCloseGameMenu('key:CLR'), 'refuse:state2');
  assert.equal(menu.closing, null);
});
