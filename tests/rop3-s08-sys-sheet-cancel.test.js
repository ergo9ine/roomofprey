/** S08-01: cancelling the settled System sheet returns to the tab strip.
 *
 *  Native SysMenu_KeyPressed 0x59600: CANCEL (-16) is the first dispatch-table
 *  entry (0x5962c) and tail-calls DetailMenu_Close 0x59224. DetailMenu_Close on
 *  a settled motion (6 or 0xd @0x5923c..0x59244, 0x11 @0x59248) runs
 *  GameMenu_OnMsgOpen(currentTab, 0) and changeGmUiState(3) at
 *  0x59258..0x59270, then GameMenu_closePaperMot 0x521f8 (0xd -> 0xc at
 *  0x5226c, 0xe -> 0xb). The sheet is NOT left open: the menu stays and the
 *  paper/strip return animation runs.
 *
 *  The port's CLR arm closed the leaf directly, leaving paper 0x0d and
 *  gmUiState 5 behind. This runs the REAL rop3CloseSysSheet + rop3CloseLeaf +
 *  session.menuKey sources extracted from app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { isMovingPaperMot } from '../src/render/rop3/menu.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

function loadHost(paperMot) {
  const menu = {
    tab: 4,
    ui: { gmUiState: 5, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot, changePaperState(next) { this.paperMot = next; return next; } },
  };
  const shell = { menu, leaf: { kind: 'sys', cursor: 1, cm: { action: 1, cell: 0 } }, titleLeaf: null, collection: null, front: null };
  const code = slice('    /** DetailMenu_Close @0x59224 for the in-game System main sheet.', '    function rop3CloseLeaf(')
    + slice('    const ROP3_CLOSE_PAPER = Object.freeze(', '    function rop3CloseSysHelp(')
    + slice('    function rop3CloseLeaf(', '    /** Open one in-game leaf');
  const menuKeySource = slice('      menuKey(key) {', '      // [rop3-host-r4]\n      // ---- collection hub seam');
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { audio: { handle() {} } },
    rop3: { session: { world3: { cur: new Uint8Array(0x30) } } },
    ROP3W: { cursorSetShow() {}, CUR: { SHOW: 0 } },
    rop3GameFrameSetElement() {},
    rop3RenderRoomWithBand: () => Promise.resolve(),
    rop3SelectPopupLive: () => false,
    isMovingPaperMot,
    rop3CloseSysHelp: () => 'help-close',
    rop3LeafLeftRight: () => 'tab',
    rop3LeafSelectTab: () => 'tab',
    rop3OpenTabLeaf: () => 'leaf',
    rop3NbKey: () => 'nb',
    rop3NotebookKeyNative: () => 'nb',
    rop3SysHelpKeyNative: () => 'help',
    rop3SysActivate: () => 'sys',
    rop3OptKeyNative: () => 'opt',
    rop3QmKeyNative: () => 'qm',
    rop3OpenKeywordDetail: () => 0,
    rop3ShellCatalog: () => null,
    rop3SafeSwitch: () => 0,
    getSwitchKeywordRop3: () => 0,
    getSwitchMissionRop3: () => 0,
    rop3ItemLeafKey: () => ({ intent: 'none', nextCursor: 0 }),
    ROP3_OPT_NATIVE_KEY: { 1: 0x31, 3: 0x33 },
    ROP3_QM_NATIVE_KEY: {},
    ROP3_NB_NATIVE_KEY: {},
    ROP3_MISSION: { total: 20 },
    rop3MenuEntryAllows: () => true,
  });
  const api = vm.runInContext(`${code}\nconst __menu = { ${menuKeySource} };\n({ key: __menu.menuKey });`, context);
  return { call: api.key, menu, shell };
}

test('settled System cancel closes the paper (0x0d -> 0x0c) and restores state 3', () => {
  const host = loadHost(0x0d);
  assert.equal(host.call('CLR'), 'closed-leaf');
  assert.equal(host.shell.leaf, null, 'the leaf is gone');
  assert.equal(host.menu.paper.paperMot, 0x0c, 'GameMenu_closePaperMot 0xd -> 0xc');
  assert.equal(host.menu.ui.gmUiState, 3, 'changeGmUiState(3)');
  assert.equal(host.menu.tab, 4, 'the tab cursor survives (GameMenu_OnMsgOpen(tab,0))');
});

test('other settled motions follow DetailMenu_Close without the state-3 arm', () => {
  const host = loadHost(0x0e);
  assert.equal(host.call('CLR'), 'closed-leaf');
  assert.equal(host.menu.paper.paperMot, 0x0b, '0xe -> 0xb');
  assert.equal(host.menu.ui.gmUiState, 5, 'only 6/0xd/0x11 restore state 3');
});
