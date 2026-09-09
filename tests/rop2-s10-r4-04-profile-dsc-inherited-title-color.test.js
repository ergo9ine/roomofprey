/** S10-R4-04: Fast entry to a profile description loses the inherited title colour.
 *
 * Native rules in libroomofprey2.arm32:
 *  - CharMenu_drawBg @0x2f874:
 *    0x2f990..0x2f9a8 sets selected row white and ordinary rows to the 0x888888 literal at 0x2fab0.
 *    CharMenu_Render 0x2fd58..0x2fd5c then draws the cancel art without changing the HF pen.
 *    With the first row selected, the last ordinary row leaves RGB565 0x8c51 (#888888).
 *  - CharDscMenu_drawText @0x2e90c:
 *    0x2e960 calls KeywordMenu_drawTitle (@0x594e8) BEFORE HF_SetColor(0xffffff) at 0x2e968 (callee @0x52c50).
 *    The title helper never changes the pen, so its prefix and subject inherit the old pen (#888888).
 *    The body text then sets and uses white (#ffffff).
 *  - CharDscMenu_Render @0x2ebd8:
 *    None of background, subtitle, or furniture calls HF_SetColor; the first detail frame
 *    inherits 0x8c51 (#888888) and the following frame inherits 0xffff (#ffffff).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describeRoP2MenuDraw, paintRoP2Menu } from '../src/render/rop2/menu.js';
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

test('S10-R4-04: ELF pins CharMenu_drawBg ordinary row #888888 and CharDscMenu_drawText title before HF_SetColor(white)', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // CharMenu_drawBg ordinary row color literal @0x2fab0 is 0x888888
  assert.equal(u32(0x2fab0), 0x888888, '0x2fab0: literal 0x888888 (normal character row pen)');

  // CharDscMenu_drawText @0x2e960 calls KeywordMenu_drawTitle @0x594e8
  assert.equal(blTarget(0x2e960), 0x594e8, '0x2e960: bl KeywordMenu_drawTitle');

  // CharDscMenu_drawText @0x2e964 is mvn r0, #0xff000000 (0x00ffffff = white)
  assert.equal(u32(0x2e964), 0xe3e004ff, '0x2e964: mvn r0, #0xff000000 (white)');

  // CharDscMenu_drawText @0x2e968 calls HF_SetColor @0x52c50
  assert.equal(blTarget(0x2e968), 0x52c50, '0x2e968: bl HF_SetColor (after KeywordMenu_drawTitle)');
});

test('S10-R4-04: fast entry to profile description inherits #888888 title colour on first frame', () => {
  const hfPen = { color: '#ffffff' };
  const content = {
    profiles: [{ id: 0, char: 0, subject: '신분', dsc: '경찰관이다.' }],
    charById: new Map([
      [0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
      [1, { id: 1, name: '서재호', job: '신문기자', age: 29, height: 175, sex: 0 }],
      [2, { id: 2, name: '박수정', job: '대학생', age: 22, height: 165, sex: 1 }],
      [3, { id: 3, name: '허강민', job: '회사원', age: 27, height: 180, sex: 0 }],
    ]),
    profileById: new Map([
      [0, { id: 0, char: 0, subject: '신분', dsc: '경찰관이다.' }],
    ]),
  };
  const host = {
    hfPen,
    getActivePen: () => hfPen.color,
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0, 1, 2, 3],
    getContent: () => content,
  };
  const ctl = createRoP2NativeMenu(host);
  ctl.open(1); // open character tab
  const extra = {
    rosterIds: [0, 1, 2, 3],
    inGame: true,
    profileEnabled: () => true,
    profileSwitch: () => 1,
  };

  const canvas = { width: 240, height: 400 };
  const ctx = {
    canvas,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
  };
  const art = { banks: { GMEM: {}, CMENU: {} } };

  // Frame 1: render character list with row 0 selected.
  // Rows 1, 2, 3 draw with #888888. Frame leaves pen #888888.
  let menuSnap = ctl.snapshot();
  let ops = describeRoP2MenuDraw(menuSnap, {}, content, extra);
  let audit = paintRoP2Menu(ctx, ops, art);
  assert.equal(audit.pen, '#888888', 'character list frame leaves pen #888888');
  hfPen.color = audit.pen;

  // Fast entry: two OK inputs without intervening render:
  // 1st OK: selects char 0 -> opens profile grid (sub = 'char-info')
  // 2nd OK: selects profile 0 -> opens profile description (sub = 'char-dsc')
  ctl.key('OK');
  ctl.key('OK');

  menuSnap = ctl.snapshot();
  assert.equal(menuSnap.sub, 'char-dsc', 'in profile description');
  assert.equal(menuSnap.pen, '#888888', 'snapshot pen is #888888');

  // First detail frame render:
  ops = describeRoP2MenuDraw(menuSnap, {}, content, { ...extra, activePen: hfPen.color });
  const titleOp = ops.draws.find((d) => d.kind === 'num-title');
  assert.ok(titleOp, 'must have num-title draw');
  assert.equal(titleOp.color, '#888888', 'first detail frame title must inherit #888888 from character list');

  // Paint the first detail frame: title draws #888888, body sets and draws #ffffff, leaving #ffffff
  audit = paintRoP2Menu(ctx, ops, art);
  assert.equal(audit.pen, '#ffffff', 'first detail frame leaves #ffffff after body text');
  hfPen.color = audit.pen;

  // Second detail frame render:
  menuSnap = ctl.snapshot();
  ops = describeRoP2MenuDraw(menuSnap, {}, content, { ...extra, activePen: hfPen.color });
  const titleOp2 = ops.draws.find((d) => d.kind === 'num-title');
  assert.equal(titleOp2.color, '#ffffff', 'second detail frame title is now white');
});
