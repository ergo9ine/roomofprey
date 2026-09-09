/** S12-R4-01: An empty character profile list gains a numbered unknown title.
 *
 * Native rules in libroomofprey2.arm32:
 *  - CharInfoMenu_drawBg @0x2ee84:
 *    0x2f38c bl #0x62c28 draws the footer edge-box.
 *    0x2f3a0 ldrsb r3, [r6, #1] loads signed _charInfoMenu[1] (enabled profile count).
 *    0x2f3a4 cmp r3, #0
 *    0x2f3a8 ble #0x2f3f4 branches to epilogue when count <= 0.
 *    0x2f3f0 bl #0x594e8 (KeywordMenu_drawTitle) is therefore never called when count <= 0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describeRoP2CollectionDraw } from '../src/render/rop2/collection.js';
import { describeRoP2MenuDraw } from '../src/render/rop2/menu.js';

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

test('S12-R4-01: ELF pins CharInfoMenu_drawBg count <= 0 branch skipping KeywordMenu_drawTitle', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // 0x2f3a0: ldrsb r3, [r6, #1] (loads count of enabled profiles from _charInfoMenu[1])
  assert.equal(u32(0x2f3a0), 0xe1d630d1, '0x2f3a0: ldrsb r3, [r6, #1]');

  // 0x2f3a4: cmp r3, #0
  assert.equal(u32(0x2f3a4), 0xe3530000, '0x2f3a4: cmp r3, #0');

  // 0x2f3a8: ble #0x2f3f4 (branch to epilogue if count <= 0)
  const bInsn = u32(0x2f3a8);
  assert.equal((bInsn >>> 28) & 0x0f, 0x0d, '0x2f3a8 must be BLE condition');
  const bImm24 = (bInsn & 0x00ffffff) << 8 >> 6;
  const bTarget = (0x2f3a8 + 8 + bImm24) >>> 0;
  assert.equal(bTarget, 0x2f3f4, '0x2f3a8: ble #0x2f3f4');

  // 0x2f3f0: bl KeywordMenu_drawTitle (@0x594e8)
  assert.equal(blTarget(0x2f3f0), 0x594e8, '0x2f3f0: bl KeywordMenu_drawTitle');
});

test('S12-R4-01: describeRoP2CollectionDraw profile view emits no footer title when profile count is 0', () => {
  const content = {
    profiles: [
      { id: 0, char: 0, subject: '신분' },
      { id: 1, char: 0, subject: '행동' },
    ],
    profileById: new Map([
      [0, { id: 0, char: 0, subject: '신분' }],
      [1, { id: 1, char: 0, subject: '행동' }],
    ]),
    charById: new Map([
      [0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
    ]),
    textBanks: {
      't/T_GM': {
        entries: {
          30: '세',
          31: 'cm',
          33: '? ? ?',
        },
      },
    },
  };

  // When profileSwitch returns 0 for all profiles, enabled profile count is 0
  const planEmpty = describeRoP2CollectionDraw({
    view: 'profile',
    charId: 0,
    sel: 0,
    content,
    profileSwitch: () => 0,
  });

  const edgeBox = planEmpty.draws.find((d) => d.kind === 'edge-box');
  assert.ok(edgeBox, 'footer edge box is still drawn when empty');

  const titleOpEmpty = planEmpty.draws.find((d) => d.kind === 'num-title');
  assert.equal(titleOpEmpty, undefined, 'empty profile list must NOT emit num-title');

  // When profile count > 0, num-title IS emitted
  const planNonEmpty = describeRoP2CollectionDraw({
    view: 'profile',
    charId: 0,
    sel: 0,
    content,
    profileSwitch: () => 1,
  });
  const titleOpNonEmpty = planNonEmpty.draws.find((d) => d.kind === 'num-title');
  assert.ok(titleOpNonEmpty, 'non-empty profile list must emit num-title');
});

test('S12-R4-01: describeRoP2MenuDraw in-game profile view emits no footer title when enabled profile count is 0', () => {
  const content = {
    profiles: [
      { id: 0, char: 0, subject: '신분' },
    ],
    profileById: new Map([
      [0, { id: 0, char: 0, subject: '신분' }],
    ]),
    charById: new Map([
      [0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
    ]),
  };

  // When profileEnabled returns false, enabled profile count is 0
  const planEmpty = describeRoP2MenuDraw(
    { open: true, tab: 1, sel: 0, sub: 'char-info', charId: 0, subSel: 0 },
    {},
    content,
    { profileEnabled: () => false },
  );

  const edgeBox = planEmpty.draws.find((d) => d.kind === 'edge-box');
  assert.ok(edgeBox, 'footer edge box is still drawn when empty');

  const titleOpEmpty = planEmpty.draws.find((d) => d.kind === 'num-title');
  assert.equal(titleOpEmpty, undefined, 'empty in-game profile list must NOT emit num-title');

  // When enabled profile count > 0, num-title IS emitted
  const planNonEmpty = describeRoP2MenuDraw(
    { open: true, tab: 1, sel: 0, sub: 'char-info', charId: 0, subSel: 0 },
    {},
    content,
    { profileEnabled: () => true },
  );
  const titleOpNonEmpty = planNonEmpty.draws.find((d) => d.kind === 'num-title');
  assert.ok(titleOpNonEmpty, 'non-empty in-game profile list must emit num-title');
});
