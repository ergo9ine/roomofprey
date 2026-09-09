/** Pack-4 native-parity pins - `Menu`, the cursor / paging helper under every list frame
 *  (Menu::* @0xab5ec-0xabcdc). Golden vectors: tests/fixtures/rop4-parity-ui/menu-vectors.json
 *  (tools/rop-audit/rop4-ui-menu-cpu.py: 700 random configurations x random method sequences
 *  on the shipped methods, every return value + the 22 struct bytes recorded). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { Menu } from '../src/ui/rop4/menu.js';
import { ROOT } from './helpers/rop4-ui-assets.js';

const ELF = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => ELF.readUInt32LE(va);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'menu-vectors.json'), 'utf8'));

test('native instruction words behind Menu (symbol + address)', () => {
  assert.equal(u32(0xab6d8), 0xe3a0c000, 'Menu::SetMenu @0xab6d4: mov ip,#0 -> SetSelMenu(.., 0)');
  assert.equal(u32(0xab6e4), 0xebffffdc, 'bl Menu::SetSelMenu @0xab6e4');
  assert.equal(u32(0xab6f4), 0xe1c030b0, 'Menu::CloseMenu: strh r3,[r0] (cur = 0)');
  assert.equal(u32(0xab6fc), 0xe1d030f2, 'Menu::SetCurSel: ldrsh r3,[r0,#2] (count)');
  assert.equal(u32(0xab6e8), 0xe28dd00c, 'add sp @0xab6e8');
  assert.equal(u32(0xab8e0), 0xe3530b02, 'Menu::ShiftCurSel3: cmp r3,#0x800');
  assert.equal(u32(0xab8ec), 0xe3530a02, 'cmp r3,#0x2000 @0xab8ec');
  assert.equal(u32(0xab980), 0xe3510008, 'Menu::KeyLeftRight: cmp r1,#8');
  assert.equal(u32(0xabcb8), 0xe3510a01, 'Menu::IsOkKey: cmp r1,#0x1000');
  assert.equal(u32(0xabccc), 0xe3510702, 'Menu::IsCancelKey: cmp r1,#0x80000');
});

const M = { // methods the vectors drive -> JS
  SetCurSel: (m, a) => m.setCurSel(a[0]), SetPage: (m, a) => m.setPage(a[0]), CloseMenu: (m) => m.closeMenu(),
  GetCurSel: (m) => m.getCurSel(), GetMaxSel: (m) => m.getMaxSel(), GetCurPage: (m) => m.getCurPage(), GetMaxPage: (m) => m.getMaxPage(),
  GetLinePerPage: (m, a) => m.getLinePerPage(a[0]), GetMaxLine: (m) => m.getMaxLine(), GetLinePerRow: (m, a) => m.getLinePerRow(a[0]),
  GetStartIdxPage: (m, a) => m.getStartIdxPage(a[0]), GetCountItemPerCurPage: (m) => m.getCountItemPerCurPage(),
  ShiftCurSel2: (m, a) => m.shiftCurSel2(a[0], a[1]), ShiftCurSel: (m, a) => m.shiftCurSel(a[0]),
  KeyLeftRight: (m, a) => m.keyLeftRight(a[0]), ShiftRow: (m, a) => m.shiftRow(a[0]), KeyUpDownRow: (m, a) => m.keyUpDownRow(a[0]),
  KeyUpDown: (m, a) => m.keyUpDown(a[0]), ShiftRowNoLoop: (m, a) => m.shiftRowNoLoop(a[0]), KeyUpDownRowNoLoop: (m, a) => m.keyUpDownRowNoLoop(a[0]),
  IsOkKey: (m, a) => Menu.isOkKey(a[0]), IsCancelKey: (m, a) => Menu.isCancelKey(a[0]),
};
const bytesOf = (m) => Array.from(new Uint8Array(m.c.buffer));

test('every Menu method sequence reproduces the native return values and struct bytes', () => {
  const bad = [];
  for (const [i, c] of V.cases.entries()) {
    const m = new Menu();
    if (c.init[0] === 'SetMenu') m.setMenu(c.init[1], c.init[2], c.init[3]);
    else m.setSelMenu(c.init[1], c.init[2], c.init[3], c.init[4]);
    for (const [name, args, ret, bytes] of c.seq) {
      let got;
      try { got = M[name](m, args); } catch (e) { bad.push(`${i} ${JSON.stringify(c.init)} ${name}${JSON.stringify(args)}: ${e.message}`); break; }
      const want = ret;
      const gotRet = got === undefined ? null : got;
      const wantRet = want;
      const ok = (wantRet === null || gotRet === wantRet || (typeof gotRet === 'number' && (gotRet & 0xff) === wantRet)) && JSON.stringify(bytesOf(m).slice(0, 22)) === JSON.stringify(bytes);
      if (!ok) { bad.push(`${i} ${JSON.stringify(c.init)} ${name}${JSON.stringify(args)}: ret ${got} want ${ret}; bytes ${bytesOf(m).slice(0, 22)} want ${bytes}`); break; }
    }
  }
  assert.deepEqual(bad.slice(0, 5), []);
  assert.ok(V.cases.length >= 700);
});
