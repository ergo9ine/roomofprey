/** RoP4 CharMenu HUB (2,4) touch — tests/rop4-charhub-touch.test.js.
 *
 *  Taps every component of `CharMenu::onReleasedComponent @0x507cc` against
 *  `src/ui/rop4/charhub.js` and asserts its target / locked popup / back.
 *  The 19 table slots (@0x507fc = addls @0x507f4 + 8, PC+8 applied; +4 slot
 *  @0x507f8 is the DEFAULT) are re-decoded FROM THE BINARY in this file —
 *  the machine's arm map must match slot-for-slot, and the DEFAULT @0x50854
 *  is proven to be a bare `ldmfd` return (word e8bd81f0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_CHARHUB_TOUCH_ROP4, ROP4_CHARHUB_LANDINGS_ROP4, ROP4_CHARHUB_LOCKED_POPUP_ROP4,
  createRoP4CharHub,
} from '../src/ui/rop4/charhub.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => P4BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16)}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const WANT_ARMS = {
  5: 0x508a0, 6: 0x508d0, 7: 0x508dc, 8: 0x50848, 9: 0x508e8, 10: 0x5094c,
  11: 0x509a8, 12: 0x508e8, 13: 0x50854, 14: 0x50854, 15: 0x50854, 16: 0x50854,
  17: 0x50854, 18: 0x50854, 19: 0x50854, 20: 0x50854, 21: 0x50854, 22: 0x50854, 23: 0x50858,
};

test('charhub touch: PC+8 table @0x507fc — every one of the 19 slot arms matches the binary', () => {
  assert.equal(u32(0x507ec), 0xe2413005, 'sub r3,r1,#5 @0x507ec');
  assert.equal(u32(0x507f0), 0xe3530012, 'cmp r3,#0x12 @0x507f0 (comps 5..23)');
  assert.equal(u32(0x507f4) >>> 8, 0x908ff1, 'addls pc,pc,r3,lsl#2 @0x507f4');
  assert.equal(ROP4_CHARHUB_TOUCH_ROP4.tableBase, 0x507f4 + 8, 'base = addls+8 (PC+8 applied)');
  assert.equal(branchTarget(0x507f8), 0x50854, '+4 fall-through slot is the DEFAULT -> @0x50854 (never case 0)');
  assert.equal(u32(0x50854), 0xe8bd81f0, 'DEFAULT body is a bare ldmfd return (no-op)');
  for (let comp = 5; comp <= 23; comp += 1) {
    const slot = 0x507fc + (comp - 5) * 4;
    assert.equal(branchTarget(slot), WANT_ARMS[comp], `comp ${comp} slot @${hx(slot)}`);
  }
  // The nine prolist slot comps (0xd prop_list .. 0x16 prolist9) are in-table
  // but every arm is the DEFAULT return — display cells, never buttons.
  for (let comp = 13; comp <= 22; comp += 1) assert.equal(WANT_ARMS[comp], 0x50854);
});

const ALL = [1, 1, 1, 1, 1, 1, 1, 1, 1];
const CODES9 = [0, 1, 2, 3, 4, 5, 6, 7, 8];

test('charhub touch: comps 5/6/7 route to the SIBLING collection frames (5,7)/(5,8)/(5,9)', () => {
  const hub = createRoP4CharHub({ bank: ALL, charCodes: CODES9, profileReader: () => 1 });
  assert.deepEqual({ verb: 5, frame: 5, sub: 7 }, (() => { const r = hub.press(5); return { verb: r.verb, frame: r.frame, sub: r.sub }; })(), 'comp 5 -> Keyword (5,7)');
  const r5 = hub.press(5);
  assert.equal(r5.action, 'nav');
  assert.match(r5.via, /mov r0,#5 \/ @508a4 mov r1,#7 -> ChangeFrame\(5,7\) @508a8/);
  const r6 = hub.press(6);
  assert.deepEqual([r6.verb, r6.frame, r6.sub], [5, 5, 8], 'comp 6 -> ColEnd gallery (5,8)');
  const r7 = hub.press(7);
  assert.deepEqual([r7.verb, r7.frame, r7.sub], [5, 5, 9], 'comp 7 -> Mission (5,9)');
});

test('charhub touch: every nav target is a NATIVE frame of the frame host (no placeholder landing any more)', () => {
  // The five hub targets (CharMenu::onReleasedComponent @0x507cc arms: ChangeFrame(5, 7..9) @0x508a0.., ClosePage ChangeFrame(2, 0x11) @0x4fd64,
  // ChangeFrame(2, 5) @0x506bc) are ported frames now - src/ui/rop4/frames/{keyword,colend,mission,costume,profilebase}.js, each replayed against
  // the shipped frame under Unicorn (tests/rop4-parity-notebook-*.test.js) and mounted by src/ui/rop4/frontmount.js - so the old
  // landing='placeholder' / absentInPort claims ("frame ABSENT in the port") pinned a state the binary does not have.
  const hub = createRoP4CharHub({ bank: ALL, charCodes: CODES9, profileReader: () => 1 });
  const cases = [[5, '5,7', 'Keyword'], [6, '5,8', 'ColEnd'], [7, '5,9', 'Mission'], [8, '2,17', 'CostumePageList'], [9, '2,5', 'ProfileBase']];
  for (const [comp, key, frame] of cases) {
    const r = hub.press(comp);
    assert.equal(r.landing, 'native-frame', `comp ${comp} lands on a native frame`);
    assert.equal(r.nativeFrame, frame);
    assert.equal(r.absentInPort, undefined, `comp ${comp}: nothing is absent in the port`);
    assert.equal(ROP4_CHARHUB_LANDINGS_ROP4[key].nativeFrame, frame);
    assert.match(ROP4_CHARHUB_LANDINGS_ROP4[key].module, /^src\/ui\/rop4\/frames\/[a-z]+\.js$/);
  }
});

test('charhub touch: comp 8 pushes (2,17) via ClosePage @0x4fd64', () => {
  const hub = createRoP4CharHub({ bank: ALL, charCodes: CODES9 });
  const r = hub.press(8);
  assert.deepEqual([r.verb, r.frame, r.sub], [2, 2, 17], 'ChangeFrame(2,17) verb 2 (push)');
  assert.match(r.via, /ClosePage @4fd64 mov r0,#2 \/ @4fd68 mov r1,#0x11/);
});

test('charhub touch: comps 9/12 are the READER gate — nonzero -> (2,5), zero -> locked popup @0x4fd80', () => {
  const pass = createRoP4CharHub({ bank: ALL, charCodes: CODES9, profileReader: () => 3 });
  for (const comp of [9, 12]) {
    const r = pass.press(comp);
    assert.deepEqual([r.action, r.verb, r.frame, r.sub], ['nav', 2, 2, 5], `comp ${comp} with profiles -> ProfileBase (2,5) @0x4fd10`);
    assert.match(r.via, /GetCountEnableProfile @908f0 = 3/);
  }
  const shut = createRoP4CharHub({ bank: ALL, charCodes: CODES9, profileReader: () => 0 });
  for (const comp of [9, 12]) {
    const r = shut.press(comp);
    assert.equal(r.action, 'locked-popup', `comp ${comp} with zero profiles -> the locked popup (state, not a dead button)`);
    assert.equal(r.popup, ROP4_CHARHUB_LOCKED_POPUP_ROP4.popup);
    assert.match(r.via, /@50904 @0x908f0 == 0 -> CM_PopupState\(1\) @0x4fd80/);
  }
  assert.equal(shut.snapshot().popup, 'charhub-profile-locked', 'popup is armed STATE');
  shut.closePopup();
  assert.equal(shut.snapshot().popup, null, 'dismissed — the reader will decide again next press');
  assert.throws(() => createRoP4CharHub({ bank: ALL, charCodes: CODES9, profileReader: () => -1 }).press(9), /non-negative int/, 'a broken reader fails closed at the press, like the native bl-site consumer');
});

test('charhub touch: arrows 10/11 page next/prev over PERMITTED slots only (UI_ChangeCharacter @0x5075c)', () => {
  const bank = [1, 0, 1, 1, 1, 1, 1, 1, 1]; // slot 1 locked (bank byte decides)
  const codes = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // 2 pages (9 + 3)
  const hub = createRoP4CharHub({ bank, charCodes: codes, profileReader: () => 1 });
  assert.deepEqual({ ...hub.snapshot() }, { page: 0, selection: 0, popup: null, enableCount: 10 },
    '10 permitted of 12 rows: bank[1] locks BOTH pages (GetCountEnableChar folds to the same count)');
  const next = hub.press(10);
  assert.deepEqual([next.action, next.direction, next.selection, next.page], ['page', 'next', 2, 0], 'skips the LOCKED slot 1');
  assert.match(next.via, /@0xab980\(8\).*UI_ChangeCharacter @5075c/, 'comp 10 -> bl @0xab980(8) @0x50954');
  for (let i = 0; i < 6; i += 1) hub.press(10);
  assert.equal(hub.snapshot().selection, 8, 'walks the rest of page 0');
  const pageJump = hub.press(10);
  assert.deepEqual([pageJump.selection, pageJump.page], [9, 1], 'past row 9 the band pages (page = floor(sel/9))');
  const skipLocked = hub.press(10);
  assert.deepEqual([skipLocked.selection, skipLocked.page], [11, 1], 'the locked slot-1 row is skipped on page 2 too');
  const edgeNext = hub.press(10);
  assert.equal(edgeNext.moved, false, 'clamped at the last permitted char (no invented wrap)');
  const prev1 = hub.press(11);
  assert.deepEqual([prev1.direction, prev1.selection, prev1.page], ['prev', 9, 1], 'comp 11 -> @0xab980(4) @0x509b0 prev, past the lock');
  const prev2 = hub.press(11);
  assert.deepEqual([prev2.selection, prev2.page], [8, 0], 'pages back below row 0');
});

test('charhub touch: comp 0x17 pops back to the title — both (3,0)/(3,2) arms are verb 3', () => {
  const hub = createRoP4CharHub({ bank: ALL, charCodes: CODES9 });
  const r = hub.press(0x17);
  assert.equal(r.action, 'back');
  assert.equal(r.verb, 3, 'ChangeFrame(3,*) is ReturnFrame (POP) @0x4a138 — back to the title');
  assert.deepEqual(r.changeFrame, [3, 0], 'cmp r1,#0 @0x4fd28 equal -> (3,0) @0x4fd30');
  const r2 = hub.press(0x17, { fromSecondState: true });
  assert.deepEqual(r2.changeFrame, [3, 2], 'not-equal -> (3,2) @0x4fd3c/@0x4fd40');
  assert.deepEqual([r.arms.eq.changeFrame, r.arms.ne.changeFrame], [[3, 0], [3, 2]], 'both binary arms recorded (tails b ChangeFrame @0x97bc8)');
  assert.match(r.via, /@50858 arm -> bl @4fbd8/);
  assert.match(r.lands, /title/);
});

test('charhub touch: slot comps 0xd..0x16 and out-of-window comps are the DEFAULT no-op @0x50854', () => {
  const hub = createRoP4CharHub({ bank: ALL, charCodes: CODES9 });
  for (let comp = 0xd; comp <= 0x16; comp += 1) {
    const r = hub.press(comp);
    assert.equal(r.action, 'inert', `prolist comp 0x${comp.toString(16)} is inert`);
    assert.match(r.via, /-> @50854/, 'table slot branches to the DEFAULT return');
  }
  for (const comp of [0, 2, 3, 4, 24, 99]) {
    const r = hub.press(comp);
    assert.equal(r.action, 'inert', `comp ${comp} is out of the 5..23 window`);
    assert.match(r.via, /DEFAULT slot @507f8 -> @50854/);
  }
  assert.equal(hub.press(null).action, 'inert', 'a non-integer comp id is the DEFAULT too');
});
