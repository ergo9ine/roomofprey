/** S21-28 — the notebook root ignores the vertical phone directions.
 *
 * NATIVE: GameMenu_KeyPressed @0x49e50 indexes a PC+8 jump table with
 * key+16 (0x49e58..0x49e68). The UP (-1) and DOWN (-2) slots at
 * 0x49eac/0x49ea8 branch straight to the return at 0x49f8c; only
 * LEFT/RIGHT (-3/-4, slots 0x49ea4/0x49ea0) and the '4'/'6' digits reach
 * the horizontal arm at 0x49f90 (GameMenu_LeftRight -> MenuFrame_keyLeftRight
 * @0x612f4). GameMenu_OnMsgOpen(-1) @0x49ff4 installs the six-tab root with
 * elem[0]=0 (0x4a074-0x4a080) and count 6 (0x4a040).
 *
 * The test drives the production owner (createRoP2NativeMenu) opened exactly
 * as the MENU softkey does (open(-1) = the overview).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));

function rootMenu() {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getContent: () => content,
    getRoster: () => [],
  });
  m.open(-1);
  return m;
}

test('S21-28 notebook root consumes UP/DOWN without moving the tab', () => {
  const m = rootMenu();
  assert.equal(m.snapshot().overview, true);
  assert.equal(m.snapshot().tab, 0, 'GameMenu_OnMsgOpen(-1) seeds elem[0]=0 @0x4a080');
  assert.deepEqual(m.key('up'), { verdict: 'consume' }, 'key -1 slot 0x49eac -> return 0x49f8c (no callee)');
  assert.equal(m.snapshot().tab, 0, 'UP leaves the root tab unchanged');
  assert.deepEqual(m.key('down'), { verdict: 'consume' }, 'key -2 slot 0x49ea8 -> return 0x49f8c');
  assert.equal(m.snapshot().tab, 0, 'DOWN leaves the root tab unchanged');
});

test('S21-28 notebook root still wraps on LEFT/RIGHT only', () => {
  const m = rootMenu();
  assert.deepEqual(m.key('right'), { verdict: 'tab-wrap' }, 'key -4 slot 0x49ea0 -> 0x49f90 horizontal arm');
  assert.equal(m.snapshot().tab, 1);
  assert.deepEqual(m.key('left'), { verdict: 'tab-wrap' }, 'key -3 slot 0x49ea4 -> 0x49f90');
  assert.equal(m.snapshot().tab, 0);
  assert.deepEqual(m.key('left'), { verdict: 'tab-wrap' });
  assert.equal(m.snapshot().tab, 5, 'MenuFrame_keyLeftRight @0x612f4 wraps mod 6');
});
