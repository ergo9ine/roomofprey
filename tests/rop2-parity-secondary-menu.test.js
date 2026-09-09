/** Pack-2 (검은방 2) in-game menu chrome parity: MenuFrame_selectClear
 *  @0x61c28 cancel zones. The native helper tests TWO inclusive zones —
 *  (0, H-9, W, 9) @0x61c64 and the (W-0x32, H-0x1e, 50, 30) corner under the
 *  drawCancel label @0x61c94 — and posts -16 through MainFrame_KeyPressed
 *  (@0x61cb4/@0x61cb8). Every in-game element's checkTouchPoint calls it
 *  FIRST, except the keyword LIST, which tests its own band only
 *  (KeywordMenu_checkTouchPoint @0x5a5a0..0x5a5cc, no selectClear call). The
 *  port's owner (src/ui/rop2/menu.js touch) tested the band alone, so a tap
 *  on the drawn cancel label's corner did nothing on every leaf.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { ROP2_SECONDARY_CANCEL_ZONES } from '../src/render/rop2/secondary.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));

const CORNER = { x: 215, y: 380 }; // inside (190,370,50,30), above the (0,391,240,9) band

test('guest words: selectClear corner zone and its in-game callers', () => {
  assert.equal(u32(0x61c94), 0xe2422032, 'sub r2,r2,#0x32 (x = W-50)');
  assert.equal(u32(0x61c9c), 0xe243301e, 'sub r3,r3,#0x1e (y = H-30)');
  assert.equal(u32(0x61c88), 0xe3a0c032, 'w 0x32');
  assert.equal(u32(0x61ca0), 0xe3a0c01e, 'h 0x1e');
  assert.equal(u32(0x61cb4), 0xe3e0000f, 'mvn r0,#0xf (-16)');
  for (const [site, label] of [[0x47210, 'GameMenu'], [0x57a80, 'ItemMenu'], [0x2f66c, 'CharMenu'], [0x2ec28, 'CharInfoMenu'],
    [0x58e50, 'KeywordDscMenu'], [0x47708, 'MiniMap'], [0x474d4, 'OptMenu'], [0x49a90, 'SysMenu'], [0x45fcc, 'HelpMenu'], [0x45dd8, 'QuitGame']]) {
    assert.equal(branchTarget(site), 0x61c28, `${label} checkTouchPoint calls selectClear first`);
  }
  // KeywordMenu_checkTouchPoint: its own (0, H-9, W, 9) test, no selectClear.
  assert.equal(u32(0x5a5b8), 0xe2433009, 'sub r3,r3,#9');
  assert.equal(branchTarget(0x5a5cc), 0x5ba4c, 'bl MainFrame_isPointInZone (band only)');
  assert.deepEqual({ ...ROP2_SECONDARY_CANCEL_ZONES[1] }, { x: 190, y: 370, w: 50, h: 30 });
});

test('the cancel corner is CLR on the root and on the leaves (both zones)', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open();
  assert.equal(m.snapshot().overview, true);
  const rootCorner = m.touch(CORNER.x, CORNER.y);
  assert.equal(rootCorner.verdict, 'cancel');
  assert.deepEqual(rootCorner.intent, { type: 'closed' }, 'root CLR -> GameMenu_Close @0x49940');
  for (const leaf of [0, 1, 4, 5]) {
    m.open(leaf);
    assert.equal(m.snapshot().overview, false, `leaf ${leaf} installed`);
    const hit = m.touch(CORNER.x, CORNER.y);
    assert.equal(hit.verdict, 'cancel', `leaf ${leaf}: corner is selectClear -16`);
    assert.deepEqual(hit.intent, { type: 'to-overview' }, `leaf ${leaf}: CLR re-installs the root`);
  }
  m.open(5);
  assert.equal(m.touch(120, 395).verdict, 'cancel', 'the band still cancels');
});

test('the keyword LIST keeps the band only: the corner is not its cancel', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(2);
  assert.equal(m.snapshot().installed, 2);
  assert.notEqual(m.touch(CORNER.x, CORNER.y).verdict, 'cancel', 'KeywordMenu_checkTouchPoint has no corner zone');
  assert.equal(m.touch(120, 395).verdict, 'cancel', 'its own (0,391,240,9) band cancels');
});
