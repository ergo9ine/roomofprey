/** S15-R2-05 — a System sheet opened from the title keeps the inherited
 *  MainMenu_loadRes td/T_D_MM touch bank (ORIGINAL-BUG P3-S15-R2-05).
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - MainMenu_loadRes @0x71280-@0x71298 loads td/T_D_MM.
 *   - OptMainMenu_KeyPressed -> GameMenu_LeftRight @0x56318 -> GameMenu_select
 *     @0x55c68 opens SysMenu through its branch at @0x55cac-@0x55cb4 without
 *     reloading a touch bank; SysMenu_OnMsgOpen @0x5565c-@0x55670 sets page
 *     0x14 and attaches 0x15 in the currently loaded bank.
 *   - The shipped T_D_MM page 0x14 has act 15001 across (10,202)-(209,252); a
 *     tap at (120,223) over the visible Save row therefore reads 15001 and
 *     SysMenu_checkTouchPoint @0x55d38-@0x55d4c runs GameMenu_select(1)
 *     (Keyword), not T_D_GM act 15006 (Save).
 *  This test runs the real rop3BankAct / rop3LeafBankAct / rop3PreGameSysTap
 *  sources with the shipped shell-records touch layouts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';

const SOURCE = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const SHELL = JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', import.meta.url), 'utf8'));

function slice(startText, endText) {
  const start = SOURCE.indexOf(startText);
  const end = SOURCE.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText.slice(0, 40)} slice`);
  return SOURCE.slice(start, end);
}

function harness() {
  const calls = [];
  const leaf = { kind: 'sys', cursor: 0, cm: { action: 1, cell: 0 }, paper: { paperMot: 0x0d } };
  const shell = { menu: null, leaf, titleLeaf: null };
  const ctx = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3GameStarted: true,
    rop3Host: { saves: { quickSavePopup: null } },
    rop3TouchLayouts: loadTouchLayouts(SHELL),
    isMovingPaperMot: () => false,
    rop3SysSubLeafTap: () => 'subl',
    rop3DetailMenuClose: (via) => { calls.push(['close', via]); shell.leaf = null; return 'closed'; },
    rop3PreGameSelectTab: (tab, via) => { calls.push(['tab', tab, via]); return `title-tab:${tab}`; },
    rop3SysActivate: (row) => { calls.push(['row', row]); return `sys:${row}`; },
  });
  const code = `${slice('    function rop3BankAct(', '    function rop3CountMissionSwitches(')}\n${slice('    function rop3PreGameSysTap(', '    /* ---------------- [SB-19]')}\n({ rop3BankAct, rop3LeafBankAct, rop3PreGameSysTap });`;
  const api = vm.runInContext(code, ctx);
  return { calls, leaf, shell, ctx, api };
}

test('a title-side System tap reads the inherited T_D_MM page 0x14 act, not T_D_GM', () => {
  const h = harness();
  // Sanity: the in-game bank maps the same point to the Save row (act 15006).
  assert.equal(h.api.rop3LeafBankAct('sys', 120, 223).act, 15006);
  assert.equal(h.api.rop3LeafBankAct('sys', 120, 223, 'td/T_D_MM').act, 15001);
  // Production route: (120,223) over the visible Save row switches to Keyword.
  assert.equal(h.api.rop3PreGameSysTap(120, 223), 'title-tab:1');
  assert.deepEqual(h.calls, [['tab', 1, 'tap:15001']]);
  assert.equal(h.leaf.cursor, 0, 'the tap never reaches SysMenu_select row 1');
});
