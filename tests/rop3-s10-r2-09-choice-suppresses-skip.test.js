/** S10-09: Question text adds a SKIP button that the native choice suppresses.
 *
 * Native ELF libroomofprey3.arm32:
 *  - EventMgr_drawTextFrame @0x47444:
 *    0x476ac calls isSelectPopup @0x41a30.
 *    0x476b0-0x476b4: if non-zero, branches to 0x4746c, skipping the footer block (0x476b8-0x4770c).
 *    0x476d4 loads r1 = 0x1b (GUI child 27, the SKIP image).
 *  - EventMgr_isSelectPopup @0x41a30:
 *    0x41a40-0x41a44 tests whether [em+0x18] == 4 (select popup) and returns 1 when active.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { rop3TextBoxDrawPlan, rop3OpenTextBox } from '../src/render/rop3/textbox.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const A3 = path.join(ROOT, 'public', 'assets3');

test('guest words: EventMgr_drawTextFrame skips GUI child 0x1b when isSelectPopup is active', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x476ac, 0xebffe8df, 'drawTextFrame: bl 0x41a30 <EventMgr_isSelectPopup>'],
    [0x476b0, 0xe250b000, 'drawTextFrame: subs fp, r0, #0'],
    [0x476b4, 0x1affff6c, 'drawTextFrame: bne 0x4746c (skip footer/SKIP block)'],
    [0x476d4, 0xe3a0101b, 'drawTextFrame: mov r1, #0x1b (GUI child 27 SKIP image)'],
    [0x41a40, 0xe1d231d8, 'isSelectPopup: ldrsb r3, [r2, #0x18] (popup kind)'],
    [0x41a44, 0xe3530004, 'isSelectPopup: cmp r3, #4 (4 = select popup)'],
  ];
  for (const [addr, w, why] of pins) {
    assert.equal(BIN.readUInt32LE(addr) >>> 0, w >>> 0, `@0x${addr.toString(16)}: ${why}`);
  }
});

test('S10-09: rop3TextBoxDrawPlan suppresses skip child 0x1b when selectPopup is true', () => {
  const tb = rop3OpenTextBox({ raw: '그렇다면 어떻게 할 것인가?', mode: 0, width: 220, maxLines: 3 });

  // Normal dialogue (selectPopup: false): mode 0 has skip art at GUI child 0x1b
  const normalPlan = rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400, selectPopup: false });
  assert.notEqual(normalPlan.skip, null, 'normal mode-0 dialogue includes skip art');
  assert.equal(normalPlan.skip.child, 0x1b, 'skip child is 0x1b (27)');

  // Choice question (selectPopup: true): skip art is suppressed
  const choicePlan = rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400, selectPopup: true });
  assert.equal(choicePlan.skip, null, 'live choice suppresses skip child 0x1b');
});

test('S10-09: paintDialogue suppresses SKIP image draw when choice is active', async () => {
  const readJson = (rel) => JSON.parse(fs.readFileSync(rel, 'utf8'));
  const drawnImages = [];
  const renderer = {
    ctx: {
      canvas: { width: 240, height: 400 },
      save() {}, restore() {}, translate() {}, scale() {},
      drawImage(img, dx, dy) { drawnImages.push({ child: img?.id ?? null, dx, dy }); },
      fillRect() {}, strokeRect() {}, clearRect() {},
      beginPath() {}, fill() {}, stroke() {},
      fillStyle: '', strokeStyle: '', globalAlpha: 1,
    },
    canvas: { width: 240, height: 400 },
    loadImage: async () => ({ width: 42, height: 18 }),
  };

  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus() {},
  });
  boot.session.gamePack = ROP3_PACK;

  // Dialogue outside choice: plan includes skip
  const view1 = boot.paintDialogue('일반 대화 텍스트', { mode: 0 });
  assert.notEqual(view1.plan.skip, null, 'dialogue without choice has plan.skip');

  // Choice prompt (session.wait = 'select'): plan suppresses skip
  boot.session.wait = 'select';
  boot.session.select = {
    id: 'select:1:1:1',
    options: [{ labelText: '선택 1' }, { labelText: '선택 2' }],
  };
  const view2 = boot.paintDialogue('선택지 질문 텍스트', { mode: 0 });
  assert.equal(view2.plan.skip, null, 'dialogue with active choice suppresses plan.skip');
});
