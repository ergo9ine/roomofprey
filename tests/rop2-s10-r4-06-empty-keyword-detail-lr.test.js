/** S10-R4-06: Left and Right stop working in the reachable empty keyword detail.
 *
 * Native rules in libroomofprey2.arm32:
 *  - KeywordDscMenu_KeyPressed @0x5af10:
 *    Left/Right at 0x5af7c..0x5af8c branches to DscLeftRight (0x5b014..0x5b01c),
 *    irrespective of keyword count.
 *  - KeywordDscMenu_DscLeftRight @0x58fc4:
 *    0x58fe0 calls MenuFrame_keyLeftRight (@0x612f4) without a total guard.
 *    0x58fe4 reads the changed u8 cursor from _keyWordMenu.
 *    0x58fec calls selectKeyword (@0x58ebc) to re-read the entry.
 *    When total is 0, MenuFrame_keyLeftRight / shiftCurSel3 performs division by zero
 *    which leaves the numerator as remainder, storing (sel + dir) & 0xff:
 *    Right from 0 stores 1, Left from 0 stores 255.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S10-R4-06: ELF pins KeywordDscMenu_DscLeftRight calls MenuFrame_keyLeftRight and selectKeyword without total guard', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const branchTarget = (va) => {
    const insn = u32(va);
    const op = (insn >>> 24) & 0x0f;
    assert.ok(op === 0x0a || op === 0x0b, `expected B or BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // KeywordDscMenu_DscLeftRight @0x58fe0 calls MenuFrame_keyLeftRight @0x612f4
  assert.equal(branchTarget(0x58fe0), 0x612f4, '0x58fe0: bl MenuFrame_keyLeftRight');

  // KeywordDscMenu_DscLeftRight @0x58fec tail calls selectKeyword @0x58ebc
  assert.equal(branchTarget(0x58fec), 0x58ebc, '0x58fec: b selectKeyword');
});

test('S10-R4-06: Left and Right navigate u8 cursor in empty keyword detail', () => {
  const host = {
    getSnapshot: () => ({ inventory: [] }),
    getContent: () => ({ keywords: [] }),
    getKeywordAccess: () => [0, 0, 0, 2],
    getKeywordSwitch: () => 0,
  };
  const m = createRoP2NativeMenu(host);
  m.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
  m.open(2); // open keyword tab

  // Move to accessible category 3 and settle on grid focus (kwTab === 0):
  m.key('up');
  m.key('left');
  m.beginRender({ scheduled: true });
  assert.equal(m.snapshot().cat, 3);
  assert.equal(m.snapshot().kwTab, 0);

  // Enter the empty keyword detail:
  m.key('OK');
  assert.equal(m.snapshot().sub, 'keyword-dsc');
  assert.equal(m.snapshot().sel, 0, 'starts at cursor 0');

  // Press Right: native advances cursor 0 -> 1 even though total == 0
  m.key('right');
  assert.equal(m.snapshot().sel, 1, 'Right from 0 in empty detail must advance cursor to 1');

  // Press Left: moves 1 -> 0
  m.key('left');
  assert.equal(m.snapshot().sel, 0, 'Left from 1 returns cursor to 0');

  // Press Left from 0: wraps to 255 in u8 arithmetic
  m.key('left');
  assert.equal(m.snapshot().sel, 255, 'Left from 0 wraps cursor to 255');
});
