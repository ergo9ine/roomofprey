/** S10-R4-05: An empty keyword detail prints 256 instead of the native 00 at cursor 255.
 *
 * Native rules in libroomofprey2.arm32:
 *  - KeywordMenu_drawTitle @0x594e8:
 *    0x59504: add r2, r2, #1 (0xe2822001)
 *    0x59508: and r2, r2, #0xff (0xe20220ff)
 *    0x59520: calls sprintf with '%02d.' (@0x862e0).
 *    When list cursor is 255 (wrapped in an empty list via shiftCurSel3),
 *    (255 + 1) & 0xff = 0, which formats as '00.' (occupying two digits).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { paintRoP2Menu } from '../src/render/rop2/menu.js';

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

test('S10-R4-05: ELF pins KeywordMenu_drawTitle add #1 then and #0xff before sprintf %02d.', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // 0x59504: add r2, r2, #1
  assert.equal(u32(0x59504), 0xe2822001, '0x59504: add r2, r2, #1');

  // 0x59508: and r2, r2, #0xff
  assert.equal(u32(0x59508), 0xe20220ff, '0x59508: and r2, r2, #0xff');
});

test('S10-R4-05: num-title formats cursor 255 as 00. (masked to u8)', () => {
  const rendered = [];
  const font = {
    font: {},
    layout: (text) => ({ pages: [{ lines: [{ items: [{ char: text }] }] }] }),
    drawPage: (_ctx, _f, page) => {
      rendered.push(page.lines[0].items[0].char);
      return 1;
    },
  };
  const ctx = {
    save() {},
    restore() {},
  };

  paintRoP2Menu(
    ctx,
    { tab: 2, tabKey: 'keyword-dsc', draws: [{ kind: 'num-title', number: 255, text: '테스트', cx: 120, y: 191, color: '#ffffff' }] },
    { banks: {}, font },
  );

  assert.equal(rendered[0], '00.', 'cursor 255 must format as "00." (not "256.")');
  assert.equal(rendered[1], '테스트');

  // Also verify normal cursor numbers:
  rendered.length = 0;
  paintRoP2Menu(
    ctx,
    { tab: 2, tabKey: 'keyword-dsc', draws: [{ kind: 'num-title', number: 0, text: '첫번째', cx: 120, y: 191, color: '#ffffff' }] },
    { banks: {}, font },
  );
  assert.equal(rendered[0], '01.');
});
