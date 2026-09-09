/** RoP3 function/condition VM parity lock (the pack-3 "vm" audit area).
 *
 *  Every rule is pinned to `.analysis/rop3/native/guest3.arm32` (the APK
 *  guest library, full symbols): the native words are read from the ELF and
 *  decoded with tiny ARM encoders, then the SAME rule is driven through the
 *  real `RoP3GameSession`:
 *
 *   1. the onFunctions return arms (r5 = 0 always-yield, r5 = 1 continue,
 *      `b 0x4ae44` = the skip epilogue that yields unless skipping) for the
 *      ops the port used to continue through: 14/15/16/17 (setEffectImage
 *      @0x4ab48 return -> @0x4b2dc), 21 (@0x4b244), 59 (@0x4afa0), 101/93/
 *      99/102 (setSwitch arm @0x4aecc -> @0x4aed4), 13 with n <= 0, the 0xFF
 *      escape whose SECOND byte is 0 (@0x4b51c);
 *   2. op95 stops the skip first (@0x450a0);
 *   3. Item_insertItem stores the UNSIGNED id (@0x6953c) — op38 146 is 146;
 *      removeItem / increaseItem refuse ids > 199 (@0x45a40 / @0x45a54);
 *   4. EventMgr_setCursorType @0x45d4c (ops 10/12) — slot search + hand
 *      cursor / Cursor_changeItem / useChar, never "cursorType = b0";
 *   5. op19's s8 %100 + the _switchTimeLineChar tail (@0x4c8e4), op26's
 *      _switchShowChar tail (@0x4c864), the ShowCharArrayIdx table @0x9fec4;
 *   6. the op62 title banner holds 22 frames (drawTitle `cmp r2,#0x14`
 *      @0x4f9a8, -1 at v = 21 @0x4fa34);
 *   7. op53 b1 == 1 is a close-up held until the OK key (KeyPressed
 *      @0x497dc-0x497f4); op48/54/55 with the dwell byte != 1 are COUNTED
 *      boxes that close themselves and ignore OK while [em+0x80] > 0
 *      (tickMovie @0x49f40-0x49f6c, keyPressedInTextBox @0x48c28);
 *   8. a finished script stays busy while the op3 moving camera runs
 *      (tickEvent @0x4bf78);
 *   9. the camera/cursor move ops replay the Unicorn vectors of
 *      tools/rop-audit/rop3-camera-cpu.py (independent oracle for
 *      src/game/rop3/world3.js);
 *  10. the condition dispatcher: cmp #0x12 + PC+8 table @0x4b560, default
 *      @0x4b5d8 FALSE; doInterpreteEvent's `rsb r0,r5,#-2` code mapping
 *      (@0x4bafc) and first-pushing-branch-wins rule (@0x4bbe8);
 *  11. [P3-C23] the situation banner: GameFrame_setSituDraw @0x5034c /
 *      checkSitu @0x50690 ([gf+7]/[gf+8] + _isSituOn), op105's
 *      GameData_setSwitchSitu @0x4f3cc id<=59 guard + each-map mirror over
 *      Map_getMapFileIdx @0x72620 (the ROOM, folded +0x1c), the map-load
 *      checkSituSwOn @0x771c0, the SetElementFunc re-arm @0x50488 and the
 *      KeyProc 0x2a arm @0x5106c (every expectation was produced by the
 *      native routines in Unicorn first).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession, rop3ShowCharArrayIdx, rop3MapGetMapFileIdx, ROP3_CHUNKS } from '../src/game/rop3/vm-rop3.js';
import * as W3 from '../src/game/rop3/world3.js';
import {
  getSwitchCharRop3, getSwitchMissionRop3,
  createRoP3EvtSpr, rop3LoadEvtSpr, rop3ChangeMotEvtSpr, rop3FreeAllEvtSpr, rop3DrawEffSpriteFrame, rop3EvtSprNames,
} from '../src/game/rop3/state3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const ELF = fs.existsSync(BIN) ? fs.readFileSync(BIN) : null;
const VECTORS = path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-vm', 'camera-vectors.json');

// .text/.rodata live in the first PT_LOAD (VA == file offset below 0xa57f0).
const word = (va) => ELF.readUInt32LE(va);
const B = (from, to) => (0xea000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const BL = (from, to) => (0xeb000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const MOV_R5 = (imm) => (0xe3a05000 | imm) >>> 0;
const EPILOGUE = 0x4ae44;
const FN_TABLE = 0x4ac88; // `addls pc,pc,r0,lsl #2` @0x4ac80 -> PC+8
const tableTarget = (op) => {
  const w = word(FN_TABLE + 4 * op);
  return FN_TABLE + 4 * op + 8 + (((w & 0xffffff) << 8) >> 6);
};

function session({ funcs, conds = ['00'], strings = [] }) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: strings.length, entries: strings.map((text, id) => ({ id, text })) },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}
const sounds = (g) => g.effects.filter((e) => e.type === 'sound' && e.a === 7).length; // op92 0x07 marker
const idle = (g) => g.wait === null && g.funcQueue.length === 0;
function framesToIdle(g, cap = 200) {
  let n = 0;
  while (!idle(g) && n < cap) { g.tick(); n += 1; }
  return n;
}

// ---------------------------------------------------------------- words

test('native words: the onFunctions return arms the port continued through', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(word(0x4ae48), 0xe5d35017, '@0x4ae48 ldrb r5,[r3,#0x17] — the epilogue returns the SKIP byte');
  assert.equal(word(0x4ae50), 0x13a05001, '@0x4ae50 movne r5,#1');
  for (const op of [14, 15, 16, 17]) assert.equal(tableTarget(op), 0x4b2d4, `op${op} -> setEffectImage arm`);
  assert.equal(word(0x4b2e0), 0x01a05000, '@0x4b2e0 moveq r5,r0 — a 0 return from setEffectImage yields');
  assert.equal(word(0x4b2e4), 0x1afffed6, '@0x4b2e4 bne 0x4ae44 — non-zero takes the epilogue');
  assert.equal(word(0x4ac48), 0xe3a00000, '@0x4ac48 op14 freeAllSpr -> mov r0,#0');
  assert.equal(word(0x4ac3c), 0xe3a00000, '@0x4ac3c op15 changeMotEvtSpr -> mov r0,#0');
  assert.equal(word(0x4ab80), BL(0x4ab80, 0x4187c), '@0x4ab80 op16 bl EventMgr_stopSkip');
  assert.equal(word(0x4ac0c), 0xe5c40501, '@0x4ac0c strb r0,[r4,#0x501] (ops 16 b2==0 / 17)');
  assert.equal(tableTarget(21), 0x4b238);
  assert.equal(word(0x4b244), B(0x4b244, EPILOGUE), '@0x4b244 op21 b 0x4ae44');
  assert.equal(tableTarget(59), 0x4af6c);
  assert.equal(word(0x4afa0), B(0x4afa0, EPILOGUE), '@0x4afa0 op59 b 0x4ae44');
  for (const op of [93, 99, 101, 102]) assert.equal(tableTarget(op), 0x4aecc, `op${op} -> setSwitch epilogue arm`);
  assert.equal(word(0x4aed4), B(0x4aed4, EPILOGUE), '@0x4aed4 b 0x4ae44');
  for (const op of [94, 95, 98, 100, 103, 106]) assert.equal(tableTarget(op), 0x4aebc, `op${op} -> mov r5,#0 arm`);
  assert.equal(word(0x4aec4), MOV_R5(0));
  assert.equal(tableTarget(13), 0x4b2ec);
  assert.equal(word(0x4b308), B(0x4b308, EPILOGUE), '@0x4b308 op13 b 0x4ae44 (n <= 0 still yields)');
  assert.equal(word(0x4b51c), 0xe31000ff, '@0x4b51c tst r0,#0xff — the SECOND escape byte');
  assert.equal(word(0x4ac84), B(0x4ac84, EPILOGUE), '@0x4ac84 out-of-range op -> epilogue');
});

test('native words: op95 stopSkip, the bag u8 store, the >199 guards, op19/op26 tails', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(word(0x450a0), BL(0x450a0, 0x4187c), '@0x450a0 op95 bl EventMgr_stopSkip');
  assert.equal(word(0x6953c), 0xe20440ff, '@0x6953c Item_insertItem and r4,r4,#0xff');
  assert.equal(word(0x45a40), 0xe35000c7, '@0x45a40 removeItem cmp r0,#0xc7');
  assert.equal(word(0x45a54), 0xe35000c7, '@0x45a54 increaseItem cmp r0,#0xc7');
  assert.equal(word(0x4b2a0), 0xe1d430de, '@0x4b2a0 op19 ldrsb r3,[r4,#0xe] (SIGNED %100)');
  assert.equal(word(0x4c8e4), B(0x4c8e4, 0x4c870), '@0x4c8e4 setHeroChar tail b setSwitchTimeCharOn');
  assert.equal(word(0x4c864), B(0x4c864, 0x4c7b4), '@0x4c864 setSwitchPassChar tail b setSwitchShowCharOn');
  assert.deepEqual([...ELF.subarray(0x9fec4, 0x9fece)], [0, 255, 1, 255, 2, 255, 255, 255, 255, 3], 'ShowCharArrayIdx @0x9fec4');
  assert.deepEqual([0, 1, 2, 3, 4, 9, 10, 255].map(rop3ShowCharArrayIdx), [0, -1, 1, -1, 2, 3, -1, -1]);
  assert.equal(tableTarget(26), 0x4b18c);
  assert.equal(word(0x4b1b0), 0xe3a01001, '@0x4b1b0 op26 -> setSwitchPassChar(id, 1)');
  assert.equal(tableTarget(27), 0x4b144);
  assert.equal(word(0x4b168), 0xe3a01000, '@0x4b168 op27 -> setSwitchPassChar(id, 0)');
});

test('native words: setCursorType, title, close-up, counted textbox', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(tableTarget(10), 0x4b374);
  assert.equal(tableTarget(12), 0x4b374);
  assert.equal(word(0x4b37c), MOV_R5(1), '@0x4b37c ops 10/12 continue');
  assert.equal(word(0x45e44), B(0x45e44, 0x361ac), '@0x45e44 op12 b0==0 -> b Cursor_changeHandCursor');
  assert.equal(word(0x45e78), B(0x45e78, 0x36174), '@0x45e78 op12 b0==1 -> b Cursor_changeItem');
  assert.equal(word(0x45eb4), BL(0x45eb4, 0x4cb18), '@0x45eb4 op10 bl GameData_setUseChar');
  assert.equal(word(0x4f9a8), 0xe3520014, '@0x4f9a8 drawTitle cmp r2,#0x14');
  assert.equal(word(0x4fa3c), 0xe5c6341c, '@0x4fa3c strb -1,[em,#0x41c]');
  assert.equal(word(0x497e0), 0xe3530035, '@0x497e0 KeyPressed cmp ev[8],#0x35 (op53)');
  assert.equal(word(0x497f4), 0xe5c7007c, '@0x497f4 strb r0,[r7,#0x7c] — OK clears the hold');
  assert.equal(word(0x48c28), 0xda000000, '@0x48c28 keyPressedInTextBox ble — OK only when [0x80] <= 0');
  assert.equal(word(0x4a6e0), 0xe3530001, '@0x4a6e0 op48/54 cmp b1,#1 (tap box vs counted)');
  assert.equal(word(0x49f5c), 0xa2433001, '@0x49f5c subge — the dwell drains once revealed');
  assert.equal(word(0x4bf78), BL(0x4bf78, 0x7271c), '@0x4bf78 tickEvent bl Map_isCameraMoving after the script');
});

test('native words: the condition dispatcher (19 codes, default FALSE, code = -2 - byte)', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(word(0x4b55c), 0xe3500012, '@0x4b55c cmp r0,#0x12');
  assert.equal(word(0x4b564), B(0x4b564, 0x4b5d8), '@0x4b564 out-of-range -> default');
  assert.equal(word(0x4b5d8), 0xe3a00000, '@0x4b5d8 mov r0,#0 (FALSE)');
  assert.equal(word(0x4bafc), 0xe0650000, '@0x4bafc rsb r0,r5,r0 (r0 = -2 - byte)');
  assert.equal(word(0x4bbec), 0x0affffee, '@0x4bbec beq — the next branch only while nothing was pushed');
});

// ---------------------------------------------------------------- behaviour

test('one-frame yields: op14/15/16/17/21/59/101 and the no-popup 93/99/102', () => {
  const cases = {
    op14: '0e', op15: '0f010100', op16b2zero: '1001000004', op16: '1001000104', op17: '111701000517010005',
    op21: '15', op59: '3b00', op101: '650a', op13zero: '0d00',
  };
  for (const [label, hex] of Object.entries(cases)) {
    const g = session({ funcs: [`${hex}5c07`] });
    g.enterMap(0);
    assert.equal(g.error, null, label);
    assert.equal(sounds(g), 0, `${label}: the marker after it waits a frame`);
    assert.equal(g.wait, 'yield', label);
    g.tick();
    assert.equal(sounds(g), 1, `${label}: resumes on the next frame`);
  }
  // the switch family without a popup: the second write of the same value
  for (const [label, hex] of Object.entries({ op93: '5d0302', op99: '630502', op102: '6604' })) {
    const g = session({ funcs: [`${hex}5c07${hex}5c07`] });
    g.enterMap(0);
    framesToIdle(g); // first write (popup for 99/102 is dismissed below)
    while (g.wait === 'popup') { if (g.popup !== null) { g.dismissPopup(); g.tick(); } else framesToIdle(g); }
    assert.equal(sounds(g), 2, label);
    const yields = g.effects.filter((e) => e.type === 'sound' && e.a === 7).length;
    assert.equal(yields, 2);
  }
  // while skipping the epilogue arms keep interpreting
  const s = session({ funcs: ['5c00', '155c07'], conds: ['00', '01'] });
  s.enterMap(0);
  framesToIdle(s);
  s.skipping = true;
  s.dispatchEvent(255, 1);
  assert.equal(sounds(s), 1, 'op21 continues while skipping');
});

test('the 0xFF escape: second byte 0 yields, otherwise continues', () => {
  const g = session({ funcs: ['ff07005c07'] });
  g.enterMap(0);
  assert.equal(sounds(g), 0);
  g.tick();
  assert.equal(sounds(g), 1);
  const h = session({ funcs: ['ff00015c07'] });
  h.enterMap(0);
  assert.equal(sounds(h), 1);
});

test('op95 stops the skip (@0x450a0)', () => {
  const g = session({ funcs: ['5c00', '5f05'], conds: ['00', '01'] });
  g.enterMap(0);
  framesToIdle(g);
  g.skipping = true;
  g.dispatchEvent(255, 1);
  assert.equal(g.skipping, false);
});

test('native words: setSwitchChar value-1 listUp mirror + value-2 mission-3 tails', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(word(0x4ef80), 0xe350000b, '@0x4ef80 cmp r0,#0xb — the setter guard gates both tails');
  assert.equal(word(0x4efb0), 0xe3550001, '@0x4efb0 cmp r5,#1');
  assert.equal(word(0x4efb4), 0x0a000005, '@0x4efb4 beq 0x4efd0 (the listUp arm)');
  assert.equal(word(0x4efb8), 0xe3550002, '@0x4efb8 cmp r5,#2');
  assert.equal(word(0x4efbc), 0x1afffff5, '@0x4efbc bne return — the arms are exclusive');
  assert.equal(word(0x4efc0), 0xe3a00003, '@0x4efc0 mov r0,#3');
  assert.equal(word(0x4efc4), 0xe3a01001, '@0x4efc4 mov r1,#1');
  assert.equal(word(0x4efcc), B(0x4efcc, 0x4eda4), '@0x4efcc b GameData_setMissionSwitch');
  assert.equal(word(0x4efd4), BL(0x4efd4, 0x4c95c), '@0x4efd4 bl GameData_getSwitchListUpChar');
  assert.equal(word(0x4efdc), 0xe3500401, '@0x4efdc cmp (slot<<24),#0x1000000 — the !=1 guard');
  assert.equal(word(0x4eff0), B(0x4eff0, 0x4caec), '@0x4eff0 b GameData_setSwitchListUpChar');
  assert.equal(word(0x4caf0), 0xe350000b, '@0x4caf0 setSwitchListUpChar cmp r0,#0xb');
});

test('op93/94 char-switch tails: value 1 mirrors listUp (guarded), value 2 completes mission 3', () => {
  // op94 [0,1] silent (scene-0 shape): bank + listUp mirror, no popup, no mission.
  const g = session({ funcs: ['5e0001'] });
  g.enterMap(0);
  assert.equal(getSwitchCharRop3(g.game, 0), 1);
  assert.deepEqual(g.game.listUpCharBytes, [0x40, 0, 0, 0], 'listUp row 0 mirrored (2-bit MSB-first)');
  assert.equal(g.effects.filter((e) => e.type === 'popup').length, 0);
  assert.equal(getSwitchMissionRop3(g.game, 3), 0, 'value 1 never touches mission 3');
  // op93 [7,2] (scene-63 shape): bank + mission 3, no popup (popup needs
  // value 1), no listUp change.
  const h = session({ funcs: ['5d0702'] });
  h.enterMap(0);
  assert.equal(getSwitchCharRop3(h.game, 7), 2);
  assert.equal(getSwitchMissionRop3(h.game, 3), 1, 'mission 3 awarded');
  assert.deepEqual(h.game.missionPushLog, [3], 'through GameData_setMissionSwitch');
  assert.ok(h.effects.some((e) => e.type === 'missionSwitch' && e.id === 3 && e.value === 1));
  assert.deepEqual(h.game.listUpCharBytes, [0, 0, 0, 0], 'value 2 never touches listUp');
  assert.equal(h.effects.filter((e) => e.type === 'popup').length, 0);
  // the listUp !=1 guard: a row already 1 keeps its byte.
  const k = session({ funcs: ['5e0101'] }); // op94 [1,1]
  k.game.listUpCharBytes = [0x10, 0, 0, 0]; // row 1 already 1
  k.enterMap(0);
  assert.equal(getSwitchCharRop3(k.game, 1), 1);
  assert.deepEqual(k.game.listUpCharBytes, [0x10, 0, 0, 0]);
  // the equal-skip runs NEITHER the write NOR the tails a second time.
  const s = session({ funcs: ['5e06025e0602'] }); // op94 [6,2] twice
  s.enterMap(0);
  assert.equal(s.effects.filter((e) => e.type === 'charReg').length, 1);
  assert.deepEqual(s.game.missionPushLog, [3]);
  // past the native id <= 0xb setter guard the tails stay silent.
  const m = session({ funcs: ['5e0c015e0c02'] }); // op94 [12,1] then [12,2]
  m.enterMap(0);
  assert.deepEqual(m.game.listUpCharBytes, [0, 0, 0, 0], 'no listUp mirror past row 11');
  assert.equal(getSwitchMissionRop3(m.game, 3), 0, 'no mission past row 11');
});

test('items: op38 stores the UNSIGNED id; ids > 199 are refused by op36/op37', () => {
  const g = session({ funcs: ['2692269224c8', '5c07'], conds: ['00', 'f99201'] }); // insert 146, 146; remove 200
  g.enterMap(0);
  framesToIdle(g);
  assert.deepEqual(g.game.itemSlots, [146, 146], 'bag holds 146, never -110; op36 200 removes nothing');
  assert.equal(g.dispatchEvent(255, 1), true, 'cond 5 haveItem(146) matches the stored u8');
  const h = session({ funcs: ['25c85c07'] });
  h.enterMap(0);
  assert.equal(h.game.itemSlots.length, 0);
  assert.equal(h.wait, 'yield', 'op37 > 199: no popup, skip epilogue');
  assert.equal(h.effects.filter((e) => e.type === 'popup').length, 0);
});

test('op19 / op26: the timeline-char and show-char tails', () => {
  const g = session({ funcs: ['13041a09'] });
  g.enterMap(0);
  framesToIdle(g);
  assert.equal(g.game.heroChar, 4);
  assert.equal(g.game.timelineCharBytes[2], 1, 'setSwitchTimeCharOn(4) -> idx 2');
  assert.equal(g.game.showCharBytes[3], 1, 'setSwitchShowCharOn(9) -> idx 3');
});

test('op10/op12 = EventMgr_setCursorType, not "cursorType := b0"', () => {
  // hero 2, bag [62]; op12(1,62) arms the item through Cursor_changeItem
  const g = session({ funcs: ['1302263e0c013e', '0c0000', '0c0107', '1a051a07' + '0a053e'], conds: ['00', '01', '02', '03'] });
  g.enterMap(0);
  framesToIdle(g);
  assert.equal(g.game.cursorType, 1, 'Cursor_changeItem -> type 1');
  assert.equal(g.game.useData[0], 62, 'GameData_changeUseItem strh id');
  assert.equal(g.game.useDataChar, 2, 'a 1-item bag skips the useChar mirror (@0x4f6f8 beq); never the item id');
  g.game.useDataChar = 9;
  g.dispatchEvent(255, 1);
  framesToIdle(g);
  assert.equal(g.game.cursorType, 0, 'op12(0,0): the hand cursor (setCursorMot 0)');
  assert.equal(g.game.useDataChar, 2, 'initUseChar re-homes on the hero');
  assert.equal(g.game.useData[0], 62, 'the hand cursor never touches _useData+0');
  g.dispatchEvent(255, 2);
  framesToIdle(g);
  assert.equal(g.game.cursorType, 0, 'op12(1, item not in the bag) changes nothing');
  g.dispatchEvent(255, 3); // pass chars 5 and 7, then op10(5, 62)
  framesToIdle(g);
  assert.equal(g.game.useDataChar, 5, 'op10: GameData_setUseChar(listed char)');
  assert.equal(g.game.cursorType, 1);
});

test('op62: the banner resumes the script on the 22nd frame', () => {
  const g = session({ funcs: ['3e5c07'] });
  g.enterMap(0);
  assert.equal(g.wait, 'title');
  let n = 0;
  while (sounds(g) === 0 && n < 60) { g.tick(); n += 1; }
  assert.equal(n, 22);
});

test('op53: dwell 1 holds for the OK key; other dwells hold n frames (>= 1)', () => {
  const g = session({ funcs: ['3509015c07'] });
  g.enterMap(0);
  assert.equal(g.wait, 'closeUp');
  for (let i = 0; i < 10; i += 1) g.tick();
  assert.equal(sounds(g), 0, 'no frame clock releases it');
  g.releaseCloseUp();
  assert.equal(sounds(g), 0);
  g.tick();
  assert.equal(sounds(g), 1, 'the frame after the OK frees it and resumes');
  const h = session({ funcs: ['3509005c07'] });
  h.enterMap(0);
  h.tick();
  assert.equal(sounds(h), 1, 'b1 = 0: one yield frame');
});

test('[P3-C22] loadCloseImage words', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  const eq = (va, w) => assert.equal(word(va), w, `@0x${va.toString(16)}`);
  eq(0x4a4d8, 0xebfff978); eq(0x4a4ec, 0xeb00487e); eq(0x4a500, 0xeb0040a9);
  eq(0x4a504, 0xebffc698); eq(0x4a508, 0xe3a00000); eq(0x4a50c, 0xeb00ab38);
  eq(0x4a514, 0xe3a01001); eq(0x4a520, 0xebffc7fc);
  eq(0x4a744, 0xebffff58); eq(0x4a76c, 0xeaffdd3f); eq(0x4a5e0, 0xebffffb1);
  eq(0x4a578, 0xe5d22017); eq(0x4a580, 0x1a00001e);
});

test('[P3-C22] op52/op53 load: one extra Map_drawMap(0), a fresh closeUpLoad, nothing under skip', () => {
  const g = session({ funcs: [''], strings: ['t'] });
  let draws = 0;
  g.world3Hooks = { drawLists: () => { draws += 1; return {}; } };
  g.enterMap(0);
  const d0 = draws;
  g.execute({ id: 0, pc: 0 }, { opcode: 53, operands: [9, 1], offset: 0 });
  assert.equal(draws - d0, 1, 'op53 load runs one Map_drawMap(0) (@0x4a50c)');
  assert.equal(g.wait, 'closeUp');
  assert.equal(g.closeUpLoad.image, 9);
  assert.equal(g.closeUpLoad.seq, 1);
  assert.deepEqual(g.closeUpLoad.frame[0], { op: 'fill', x: 0, y: 0, w: 240, h: 400, color: 0 });
  const L = g.closeUpLoad;
  g.tick();
  assert.equal(draws - d0, 2, "the hold frame's own EventMgr_Render draw (@0x4c294)");
  assert.equal(g.closeUpLoad, L, 'the VM keeps the load record across the hold');
  g.releaseCloseUp();
  g.tick();
  assert.equal(g.wait !== 'closeUp', true);
  assert.equal(g.closeUpLoad, L, 'the VM keeps the record; the host gate decides visibility');

  g.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [7, 255, 0], offset: 0 });
  assert.equal(draws - d0, 3, 'op52 load runs one Map_drawMap(0)');
  assert.equal(g.wait, 'dialogue');
  assert.equal(g.dialogue.opcode, 52);
  assert.equal(g.closeUpLoad.image, 7);
  assert.equal(g.closeUpLoad.seq, 2);
  assert.notEqual(g.closeUpLoad, L, 'a fresh load object per op52/op53');

  g.advanceDialogue();
  g.setSkipEvent(true);
  const d1 = draws;
  g.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [8, 255, 0], offset: 0 });
  assert.equal(g.execute({ id: 0, pc: 0 }, { opcode: 53, operands: [8, 1], offset: 0 }), 1);
  assert.equal(draws, d1, 'nothing is loaded under skip (@0x4a580)');
  assert.equal(g.closeUpLoad.image, 7, 'the previous load survives a skipped op52/op53');

  g._world3InDraw = true;
  g._loadCloseImage(3);
  assert.equal(g._world3InDraw, true, 'a nested load never clears the outer in-draw flag');
});

test('[P3-C22] closeUpLoad is transient: cleared by resetRoP3Run', () => {
  const g = session({ funcs: ['3509015c07'] });
  g.enterMap(0);
  assert.ok(g.closeUpLoad, 'op53 loaded a close-up');
  g.resetRoP3Run();
  assert.equal(g.closeUpLoad, null, 'reset clears the transient load');
});

test('counted textbox (op48/54/55, dwell != 1): ignores OK, closes itself', () => {
  const g = session({ funcs: ['3000145c07'], strings: ['text'] });
  g.enterMap(0);
  assert.equal(g.wait, 'dialogue');
  g.advanceDialogue();
  assert.equal(g.wait, 'dialogue', 'OK is ignored while [em+0x80] > 0');
  let n = 0;
  while (sounds(g) === 0 && n < 60) { g.tick(); n += 1; }
  assert.equal(n, 20, 'closes itself after the 20-frame dwell (reveal complete)');
  let probe = false;
  const h = session({ funcs: ['36001e5c07'], strings: ['text'] }); // op54 dwell 30
  h.dialogueRevealProbe = () => probe;
  h.enterMap(0);
  for (let i = 0; i < 40; i += 1) h.tick();
  assert.equal(h.wait, 'dialogue', 'the dwell only drains once the text is revealed');
  probe = true;
  n = 0;
  while (sounds(h) === 0 && n < 60) { h.tick(); n += 1; }
  assert.equal(n, 30);
  const tap = session({ funcs: ['3000015c07'], strings: ['text'] });
  tap.enterMap(0);
  tap.advanceDialogue();
  assert.equal(sounds(tap), 0, 'the OK key clears the textbox without running the next action (@0x48c84)');
  tap.tick();
  assert.equal(sounds(tap), 1, 'dwell 1 is the tap box: resumes on the next EventMgr frame (@0x4bf6c)');
});

test('a finished script stays busy while the op3 moving camera runs (tickEvent @0x4bf78)', () => {
  const g = session({ funcs: ['0313010000055c07'] }); // op3 x=275 y=0 speed 5 (continues), marker
  g.enterMap(0);
  assert.equal(g.wait, 'screenFx', 'the event is held');
  const n = framesToIdle(g);
  assert.ok(n >= 1 && n < 50, `lands within a few frames (${n})`);
  assert.equal(W3.mapIsCameraMoving(g.world3), 0);
});

// ---------------------------------------------------------------- camera vectors

test('camera/cursor move ops replay the Unicorn vectors (world3.js, 850 corpus + 400 random)', (t) => {
  if (!fs.existsSync(VECTORS)) return t.skip('camera vectors not generated');
  const d = JSON.parse(fs.readFileSync(VECTORS, 'utf8'));
  const s8 = (v) => ((v & 0xff) << 24) >> 24;
  const s16 = (v) => ((v & 0xffff) << 16) >> 16;
  const le16 = (o, i) => s16(o[i] | (o[i + 1] << 8));
  const { CAM, CUR } = W3;
  const run = (c, mode) => {
    let skip = false;
    let scr = 0;
    const w = W3.createRoP3World({ env: { skip: () => skip, curScrCheck: () => { scr += 1; } } });
    W3.mapLoad(w, c.map[0], c.map[1]);
    const r16 = (b, o) => s16(b[o] | (b[o + 1] << 8));
    const w16 = (b, o, v) => { b[o] = v & 0xff; b[o + 1] = (v >> 8) & 0xff; };
    w16(w.cur, CUR.MIN_X, 40); w16(w.cur, CUR.MAX_X, r16(w.cam, CAM.SHOW_W) - 40);
    w16(w.cur, CUR.MIN_Y, 20); w16(w.cur, CUR.MAX_Y, r16(w.cam, CAM.SHOW_H) - 20);
    if (c.init) { w16(w.cam, CAM.CAM_X, c.init.camX); w16(w.cam, CAM.CAM_Y, c.init.camY); }
    W3.cursorMoveCenter(w, 0);
    if (c.init) { w16(w.cur, CUR.X, c.init.curX); w16(w.cur, CUR.Y, c.init.curY); }
    w.cur[CUR.MSTEP] = 5;
    const C = w.cam;
    const K = w.cur;
    const tup = (flag) => [w.cameraState, r16(C, 0x14), r16(C, 0x16), r16(C, 0x18), r16(C, 0x1a), r16(C, 0x1c),
      r16(C, 0x1e), r16(C, 0x20), r16(C, 0x22), C[0x70], C[0x71], C[0x75], C[0x77], C[0x78], s8(C[0x79]), C[0x7a],
      C[0x7b], C[0x7c], r16(C, 0x7e), r16(C, 0x82), s8(C[0x84]), r16(K, 0xa), r16(K, 0xc), r16(K, 0xe), r16(K, 0x10),
      K[0x21], s8(K[0x24]), scr, flag];
    const ops = [];
    for (const o of c.ops) {
      skip = mode === 'all';
      const op = o[0];
      const a = o.slice(1);
      const epi = () => (skip ? 1 : 0);
      let ret;
      if (op === 1) { W3.mapSetEvtDirectCamera(w, le16(a, 0), le16(a, 2)); ret = epi(); }
      else if (op === 2 || op === 3) { W3.mapSetEvtSmoothCamera(w, le16(a, 0), le16(a, 2), s8(a[4]), op === 3 ? 1 : 0); ret = op === 3 ? 1 : epi(); }
      else if (op === 4) { W3.mapSetZoomIn(w, le16(a, 0), le16(a, 2), s8(a[4])); ret = epi(); }
      else if (op === 5) { W3.mapSetZoomOut(w, s8(a[0])); ret = epi(); }
      else if (op === 6) { W3.mapSetFlashLight(w, s8(a[0]) === 1 ? 1 : 0); ret = 1; }
      else if (op === 7) { W3.mapSetFlashLightZoom(w, s8(a[0]) === 1 ? 1 : 0, s8(((s8(a[1]) % 100) + 256) & 0xff)); ret = epi(); }
      else if (op === 8) { W3.cursorMoveDirectX(w, le16(a, 0)); W3.cursorMoveDirectY(w, le16(a, 2)); ret = epi(); }
      else if (op === 9) { W3.cursorSetNextMove(w, 1, le16(a, 0), le16(a, 2), s8(a[4])); ret = epi(); }
      else { W3.cursorMoveCenter(w, 0); ret = 1; }
      const rec = [ret, tup(ret), []];
      if (ret === 0) {
        for (let i = 0; i < d.source.cap; i += 1) {
          if (W3.mapIsCameraMoving(w)) W3.mapProcMovingCamera(w); // EventMgr_Render @0x4c018
          const busy = W3.rop3MapWaitPoll(w, op, skip) ? 1 : 0; // tickMovie / movieSkip
          rec[2].push(tup(busy));
          if (!busy) break;
        }
      }
      ops.push(rec);
    }
    skip = false;
    const tail = [];
    for (let i = 0; i < d.source.cap && W3.mapIsCameraMoving(w); i += 1) { W3.mapProcMovingCamera(w); tail.push(tup(1)); }
    const idleFrames = [];
    for (let i = 0; i < 2; i += 1) { W3.mapProcCamera(w); idleFrames.push(tup(0)); }
    return { ops, tail, idle: idleFrames };
  };
  let bad = 0;
  let first = null;
  for (const c of d.cases) {
    for (const mode of ['none', 'all']) {
      const got = JSON.stringify(run(c, mode));
      if (got !== JSON.stringify(c.traces[mode])) { bad += 1; first = first ?? `${c.label} ${mode}`; }
    }
  }
  assert.equal(d.corpusCount, 850);
  assert.equal(bad, 0, `first mismatch: ${first}`);
});

// ---------------------------------------------------------------- follow-ups

test('op35 wrap-time holds the native 139 frames; op29/35 clock cells walk drawEvtEffSeeTime exactly', (t) => {
  if (!fs.existsSync(VECTORS)) return t.skip('vectors not generated');
  const d = JSON.parse(fs.readFileSync(VECTORS, 'utf8'));
  assert.ok(d.seeTime.length >= 10);
  for (const v of d.seeTime) {
    const hex = v.op.toString(16).padStart(2, '0') + v.operands.map((b) => b.toString(16).padStart(2, '0')).join('') + '0d7f';
    let r = 0;
    const rng = (lo, hi) => { r += 7; return lo + (Math.abs(r) % (hi - lo + 1)); }; // the harness UM_Random 7,14,..
    const map = {
      id: 0, imageId: 0, doors: [],
      conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
      functions: { count: 2, chunks: [{ id: 0, hex: '5c00' }, { id: 1, hex }] },
      strings: { count: 0, entries: [] },
    };
    const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 280 }]]), gamePack: ROP3_PACK, clearCount: 0, rng });
    s.enterMap(0);
    while (s.wait !== null) s.tick();
    s.game.seeTime = { state: 0xff, counter: 0, hour: 0, min: 0, sec: 0, toHour: 0, toMin: 0 };
    s.dispatchEvent(255, 1);
    const cells = () => { const c = s.game.seeTime; return [c.state, c.counter, c.hour, c.min, c.sec]; };
    const frames = [cells()];
    let resume = null;
    for (let k = 1; k < 400; k += 1) {
      s.tick();
      if (resume === null && !(s.wait === 'screenFx' && s.screenFx?.seeTime)) { resume = k; if (v.op === 35) break; }
      if (frames.length < v.frames.length) frames.push(cells()); else if (v.op === 29) break;
    }
    assert.deepEqual(frames, v.frames, `op${v.op} ${JSON.stringify(v.operands)} cells`);
    if (v.op === 35) assert.equal(resume, v.resumeFrame, 'the script resumes on the native frame');
  }
});

test('opcode bytes 107..254 take the native default arm: zero operands, yield unless skipping', () => {
  const g = session({ funcs: ['6b5c07'] });
  g.enterMap(0);
  assert.equal(g.error, null);
  assert.equal(sounds(g), 0);
  g.tick();
  assert.equal(sounds(g), 1);
  const h = session({ funcs: ['5c00', 'c85c07'], conds: ['00', '01'] });
  h.enterMap(0);
  framesToIdle(h);
  h.skipping = true;
  h.dispatchEvent(255, 1);
  assert.equal(sounds(h), 1, 'while skipping the epilogue keeps interpreting');
});

test('_iCameraState survives a map load (only Map_initGlobal / setCameraState write it): native residual walk', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  // Map_loadMap @0x770c0 callocs the block (bl @0x77108) and never calls
  // Map_setCameraState; the state's only other writer is Map_initGlobal
  // @0x71598, reached solely from AndroidInit_initGlobal @0x31e84.
  assert.equal(word(0x71598), 0xe59f2054, '@0x71598 Map_initGlobal loads the GOT+0x8f8 state slot');
  const g = session({ funcs: ['5c00'] });
  g.enterMap(0);
  W3.mapSetCameraState(g.world3, 4);
  g.enterMap(0);
  assert.equal(g.world3.cameraState, 4, 'the carried state reaches the fresh block');
  if (!fs.existsSync(VECTORS)) return undefined;
  const d = JSON.parse(fs.readFileSync(VECTORS, 'utf8'));
  const s8 = (v) => ((v & 0xff) << 24) >> 24;
  const s16 = (v) => ((v & 0xffff) << 16) >> 16;
  let bad = 0;
  for (const r of d.residuals) {
    const w = W3.createRoP3World({ env: {} });
    W3.mapLoad(w, r.map[0], r.map[1]);
    const C = w.cam;
    const K = w.cur;
    const r16 = (b, o) => s16(b[o] | (b[o + 1] << 8));
    const w16 = (b, o, v) => { b[o] = v & 0xff; b[o + 1] = (v >> 8) & 0xff; };
    w16(K, 2, 40); w16(K, 4, r16(C, 0xc) - 40); w16(K, 6, 20); w16(K, 8, r16(C, 0xe) - 20);
    W3.cursorMoveCenter(w, 0);
    K[0x24] = 5;
    w.cameraState = r.state;
    const tup = () => [w.cameraState, r16(C, 0x14), r16(C, 0x16), r16(C, 0x18), r16(C, 0x1a), r16(C, 0x1c), r16(C, 0x1e),
      r16(C, 0x20), r16(C, 0x22), C[0x70], C[0x71], C[0x75], C[0x77], C[0x78], s8(C[0x79]), C[0x7a], C[0x7b], C[0x7c],
      r16(C, 0x7e), r16(C, 0x82), s8(C[0x84]), r16(K, 0xa), r16(K, 0xc), r16(K, 0xe), r16(K, 0x10), K[0x21], s8(K[0x24]),
      0, 0, ...[0x76, 0xcc, 0xe0, 0xe1, 0x6c, 0x6d, 0x72, 0x86, 0xcf].map((o) => C[o])];
    const fr = [tup()];
    let zero = 0;
    for (let i = 0; i < 40; i += 1) {
      W3.mapProcCamera(w);
      fr.push(tup());
      if (s8(w.cameraState) === 0) { zero += 1; if (zero >= 2) break; }
    }
    if (JSON.stringify(fr) !== JSON.stringify(r.frames)) bad += 1;
  }
  assert.equal(bad, 0, 'every carried state 0..22 x 3 map sizes walks the native frames');
  return undefined;
});

test('the corpus never presents an out-of-range opcode (decode stays exact-EOF)', () => {
  const mapsFile = path.join(ROOT, 'public', 'assets3', 'maps.json');
  if (!fs.existsSync(mapsFile)) return;
  const m = JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
  let oor = 0;
  let n = 0;
  for (const sc of m.scenes) {
    for (const ch of sc.functions?.chunks ?? []) {
      const g = session({ funcs: [ch.hex] });
      for (const ins of g.decodeFunction(g.mapsById.get(0), 0)) { n += 1; if (ins.outOfRange) oor += 1; }
    }
  }
  assert.ok(n > 30000, `walked ${n} instructions`);
  assert.equal(oor, 0);
});

// ------------------------------------------- [P3-C23] the situation banner

/** Scene-keyed maps carrying their ROOM (SCR header byte 3), like boot.js
 *  builds them; `funcs` default to the instant op92 0x07 marker. */
function situSession(scenes) {
  const maps = scenes.map(({ id, roomId, conds = ['00'], funcs = ['5c07'] }) => ({
    id, roomId, header: { room: roomId }, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 1, entries: [{ id: 0, text: 'text' }] },
  }));
  return new RoP3GameSession({ maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
}
/** on:mode:count:(G = a GameFrame frame may draw the strip | E = EventMgr frame). */
const sv = (s) => { const v = s.situView(); return [v.on, v.mode, v.count, v.gameFrame ? 'G' : 'E'].join(':'); };
/** drawGameSituation x = s16(-([8] * W/9)), W = i/MGR_GUI[6].width 42 (IHDR) -> 4 px a frame. */
const slideX = (s) => { const v = s.situView(); return v.mode ? -((v.count & 0xff) * Math.trunc(42 / 9)) + 0 : null; };
const ticks = (s, n) => { for (let i = 0; i < n; i += 1) s.tick(); };
const timer = (elapsedMs) => ({ limitMs: 60000, elapsedMs, paused: false, loaded: true, style: 0 });

test('[P3-C23] native words: setSituDraw/checkSitu/drawGameSituation, setSwitchSitu, checkSituSwOn, the re-arms and the 0x2a arm', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  const got = (va) => ELF.readUInt32LE(va - 0x1000); // RW PT_LOAD: VA 0xa67f0 at file 0xa57f0
  // GameFrame_setSituDraw @0x5034c
  assert.equal(word(0x50354), 0xe1a05000, '@0x50354 mov r5,r0');
  assert.equal(word(0x5036c), 0xe5c35000, '@0x5036c strb r5,[r3] — _isSituOn := on on EVERY call');
  assert.equal(word(0x50374), 0xe3a03009, '@0x50374 off arm mov r3,#9');
  assert.equal(word(0x50378), 0xe5c05007, '@0x50378 strb r5(=0),[r0,#7]');
  assert.equal(word(0x5037c), 0xe5c03008, '@0x5037c strb r3(=9),[r0,#8]');
  assert.equal(word(0x50384), 0xe5d03007, '@0x50384 ldrb r3,[r0,#7]');
  assert.equal(word(0x5038c), 0x13a03009, '@0x5038c movne r3,#9 — [8]=9 only when [7] != 0');
  assert.equal(word(0x50390), 0x15c03008, '@0x50390 strbne r3,[r0,#8]');
  assert.equal(word(0x50394), 0xe3a03001, '@0x50394 mov r3,#1');
  assert.equal(word(0x50398), 0xe5c03007, '@0x50398 strb r3,[r0,#7]');
  assert.equal(word(0x503a4), 0x7a0, 'setSituDraw literal: the _isSituOn GOT slot');
  assert.equal(word(0x511f4), 0x7a0, 'KeyProc literal: the same _isSituOn slot');
  assert.equal(word(0x52098), 0x7a0, 'GameFrame_initGlobal literal: the same slot');
  assert.equal(word(0x52034), 0xe3a02000, '@0x52034 initGlobal mov r2,#0');
  assert.equal(word(0x52048), 0xe5c02000, '@0x52048 initGlobal strb r2,[r0] (process start only)');
  assert.equal(got(0xa70a0), 0xbcbbc, 'GOT+0x7a0 -> _isSituOn @0xbcbbc');
  // GameFrame_checkSitu @0x50690
  assert.equal(word(0x506a0), 0xe3530001, '@0x506a0 cmp [7],#1');
  assert.equal(word(0x506a8), 0xe3530002, '@0x506a8 cmp [7],#2');
  assert.equal(word(0x506c0), 0xe3a03002, '@0x506c0 park mov r3,#2');
  assert.equal(word(0x506d4), 0xe2433001, '@0x506d4 sub r3,r3,#1');
  assert.equal(word(0x506e4), 0x0afffff5, '@0x506e4 beq 0x506c0 — park on reaching 0');
  // GameFrame_drawGameSituation @0x50ac8 -> drawUIBack(x, y, 0)
  assert.equal(word(0x50ae4), 0xe3a01006, '@0x50ae4 mov r1,#6');
  assert.equal(word(0x50ae8), BL(0x50ae8, 0x5a3b4), '@0x50ae8 bl Gbm_getWidth (read BEFORE the gate)');
  assert.equal(word(0x50aec), 0xe5d53007, '@0x50aec ldrb r3,[r5,#7] — the mode gate');
  assert.equal(word(0x50b1c), 0xe5d52008, '@0x50b1c ldrb r2,[r5,#8] — the count');
  assert.equal(word(0x50b5c), 0x38e38e39, '@0x50b5c the /9 magic');
  assert.equal(word(0x50b14), 0xe0c12193, '@0x50b14 smull');
  assert.equal(word(0x50b20), 0xe06000c1, '@0x50b20 rsb r0,r0,r1,asr #1 — W/9 toward zero');
  assert.equal(word(0x50b28), 0xe0000092, '@0x50b28 mul r0,r2,r0');
  assert.equal(word(0x50b30), 0xe2600000, '@0x50b30 rsb r0,r0,#0 — x = -(count*step)');
  assert.equal(word(0x50b2c), 0xe1d314be, '@0x50b2c ldrh r1,[_lcdG,#0x4e] (H)');
  assert.equal(word(0x50b38), 0xe2411012, '@0x50b38 sub r1,r1,#0x12 — y = H - 18');
  assert.equal(word(0x50b48), 0xe3a02000, '@0x50b48 mov r2,#0 — drawUIBack mode 0');
  assert.equal(word(0x50b50), B(0x50b50, 0x50710), '@0x50b50 b GameFrame_drawUIBack');
  assert.equal(word(0x50744), B(0x50744, 0x507d4), 'drawUIBack table slot 0 -> @0x507d4');
  assert.equal(word(0x50ac0), 0xc8c, 'mode-0 flag GOT offset');
  assert.equal(got(0xa758c), 0xb3357, 'GOT+0xc8c -> _isTouchPhone @0xb3357 (NOT _isSndVolOnOffMode @0xb3356)');
  assert.equal(word(0x507f8), 0x13a0101d, '@0x507f8 movne r1,#0x1d (touch build)');
  assert.equal(word(0x507fc), 0x03a01006, '@0x507fc moveq r1,#6');
  assert.equal(word(0x507d8), 0xe3a0c009, '@0x507d8 mov ip,#9 — anchor TOP|LEFT');
  assert.equal(word(0x50804), BL(0x50804, 0x5a41c), '@0x50804 bl Gbm_DrawGbmImg');
  assert.equal(word(0x6da7c), 0xe3a00001, 'MainFrame_IsTouchPhone @0x6da7c mov r0,#1');
  // GameFrame_Render / GameFrame_Process order
  assert.equal(word(0x51e10), BL(0x51e10, 0x50cc8), '@0x51e10 drawGameBotUI');
  assert.equal(word(0x51e14), BL(0x51e14, 0x50ac8), '@0x51e14 drawGameSituation (its only caller)');
  assert.equal(word(0x51e24), BL(0x51e24, 0x50710), '@0x51e24 drawUIBack(0,7,3)');
  assert.equal(word(0x51e30), BL(0x51e30, 0x5129c), '@0x51e30 drawTimer');
  assert.equal(word(0x51eac), BL(0x51eac, 0x50ed8), '@0x51eac KeyProc');
  assert.equal(word(0x51eb4), BL(0x51eb4, 0x50690), '@0x51eb4 checkSitu');
  assert.equal(word(0x51edc), BL(0x51edc, 0x50690), '@0x51edc checkSitu (touch path)');
  // GameData_setSwitchSitu @0x4f3cc / setEachSituSwitch @0x4f374 / checkSituSwOn @0x4f43c
  assert.equal(word(0x4f3d0), 0xe350003b, '@0x4f3d0 cmp id,#0x3b');
  assert.equal(word(0x4f3e0), 0x9a000000, '@0x4f3e0 bls — ids > 59 return untouched');
  assert.equal(word(0x4f3fc), 0xe3540001, '@0x4f3fc cmp value,#1');
  assert.equal(word(0x4f378), 0xe3500036, '@0x4f378 cmp idx,#0x36');
  assert.equal(word(0x4f388), 0xda000000, '@0x4f388 ble — idx > 54 skips bank AND banner');
  assert.equal(word(0x4f3b4), B(0x4f3b4, 0x5034c), '@0x4f3b4 b setSituDraw(0)');
  assert.equal(word(0x4f3c0), B(0x4f3c0, 0x5034c), '@0x4f3c0 b setSituDraw(1)');
  assert.equal(word(0x4f440), BL(0x4f440, 0x72620), '@0x4f440 bl Map_getMapFileIdx');
  assert.equal(word(0x4f44c), BL(0x4f44c, 0x4cf48), '@0x4f44c bl GameData_getEachSituSwitch');
  assert.equal(word(0x4f454), B(0x4f454, 0x5034c), '@0x4f454 b setSituDraw');
  assert.equal(word(0x771c0), BL(0x771c0, 0x4f43c), '@0x771c0 Map_loadMap -> checkSituSwOn (its only caller)');
  // Map_eventSceneInfo stores the ROOM; Map_getMapFileIdx folds > 99
  assert.equal(word(0x722c8), 0xe5d01003, '@0x722c8 ldrb r1,[scr,#3] (header.room)');
  assert.equal(word(0x722e0), 0xe5c21004, '@0x722e0 strb r1,[map,#4]');
  assert.equal(word(0x72658), 0xe3530063, '@0x72658 cmp r3,#0x63');
  assert.equal(word(0x72684), 0xe280001c, '@0x72684 add r0,r0,#0x1c');
  assert.equal(word(0x726a0), 0x51eb851f, '@0x726a0 the /100 magic');
  // GameFrame_SetElementFunc @0x503a8 re-arm + its event-end / load / menu callers
  assert.equal(word(0x503f0), 0x1a000023, '@0x503f0 bne 0x50484 when _isSituOn');
  assert.equal(word(0x50488), BL(0x50488, 0x5034c), '@0x50488 bl setSituDraw(1)');
  for (const a of [0x4bf60, 0x4bfc8, 0x4bfd0, 0x49d34]) assert.equal(word(a), BL(a, 0x503a8), `@0x${a.toString(16)} bl SetElementFunc (event end)`);
  for (const a of [0x4c480, 0x56740, 0x87ee4, 0x86d28, 0x87154]) assert.equal(word(a), B(a, 0x503a8), `@0x${a.toString(16)} b SetElementFunc`);
  // GameFrame_KeyProc 0x2a arm + the touch key + op105
  assert.equal(word(0x5102c), B(0x5102c, 0x5106c), 'KeyProc table slot 0x3a (key 0x2a) -> @0x5106c');
  assert.equal(word(0x51070), BL(0x51070, 0x500dc), '@0x51070 TimerPause(1)');
  assert.equal(word(0x51078), BL(0x51078, 0x4fde4), '@0x51078 RTimerPause(1)');
  assert.equal(word(0x5108c), 0x1a000051, '@0x5108c bne 0x511d8 when _isSituOn');
  assert.equal(word(0x511d8), 0xe3a01004, '@0x511d8 mov r1,#4');
  assert.equal(word(0x511dc), 0xe3e00000, '@0x511dc mvn r0,#0');
  assert.equal(word(0x511e0), BL(0x511e0, 0x4be10), '@0x511e0 bl EventMgr_checkAndDoEvent(-1, 4)');
  assert.equal(ROP3_CHUNKS.KEY_PROC, 4);
  assert.equal(word(0x4f880), 0xe3a0002a, '@0x4f880 checkTouchPoint act 15006 -> mov r0,#0x2a');
  assert.equal(word(0x4ae7c), BL(0x4ae7c, 0x4f3cc), '@0x4ae7c op105 bl setSwitchSitu');
  assert.equal(word(0x4ae80), 0xe3a05000, '@0x4ae80 op105 mov r5,#0 — one-frame yield');
  return undefined;
});

test('[P3-C23] Map_getMapFileIdx folds the ROOM byte: > 99 -> (r % 100) + 0x1c (Unicorn)', () => {
  assert.deepEqual([0, 5, 27, 99, 100, 105, 121, 127].map(rop3MapGetMapFileIdx), [0, 5, 27, 99, 28, 33, 49, 55]);
});

test('[P3-C23] op105 mirrors the each-map bit and arms the banner; the slide runs only on GameFrame frames (Unicorn sequence B)', () => {
  const s = situSession([{ id: 0, roomId: 105, funcs: ['690201'] }]);
  assert.equal(sv(s), '0:0:0:G', 'fresh process: mainFrame is .bss');
  s.enterMap(0);
  assert.equal(s.wait, 'yield', 'op105 r5 = 0 @0x4ae80');
  assert.equal(sv(s), '1:1:9:E', 'the load arm hid it with count 9; op105(2,1) arms it and keeps 9');
  assert.deepEqual(s.game.swSituBytes, [4]);
  assert.deepEqual(s.game.eachMapSituBytes, [0, 0, 0, 0, 2, 0, 0], 'room 105 -> file index 33');
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(sv(s), '1:1:9:E', 'the yield frame ends the event (SetElementFunc re-arm) — still an EventMgr frame');
  const xs = [];
  for (let i = 0; i < 11; i += 1) {
    s.tick();
    xs.push(slideX(s));
    assert.equal(s.situView().gameFrame, true, `GameFrame frame ${i + 1}`);
  }
  assert.deepEqual(xs, [-32, -28, -24, -20, -16, -12, -8, -4, 0, 0, 0]);
  ticks(s, 40);
  assert.equal(sv(s), '1:2:0:G', 'idle frames never re-arm');
});

test('[P3-C23] the each-map bit follows the ROOM (no scene aliasing) through checkSituSwOn at every map load', () => {
  const s = situSession([{ id: 0, roomId: 105, funcs: ['690201'] }, { id: 1, roomId: 105 }, { id: 2, roomId: 5 }, { id: 3, roomId: 33 }]);
  s.enterMap(0);
  ticks(s, 13);
  assert.equal(sv(s), '1:2:0:G');
  s.enterMap(1);
  assert.equal(sv(s), '1:1:9:G', 'scene 1 is room 105 too: armed, and a load completes in a GameFrame frame (x = -36 drawable)');
  s.tick();
  assert.equal(sv(s), '1:1:8:G');
  s.enterMap(2);
  assert.equal(sv(s), '0:0:9:G', 'room 5 is not aliased onto room 105 (105 % 100)');
  s.enterMap(3);
  assert.equal(sv(s), '1:1:9:G', 'room 33 shares file index 33 with room 105 (the native +0x1c fold)');
});

test('[P3-C23] an in-tick map load (op61) shows the strip at count 9 on the load frame', () => {
  const s = situSession([{ id: 0, roomId: 105, conds: ['00', '01'], funcs: ['690201', '3d01'] }, { id: 1, roomId: 105 }]);
  s.enterMap(0);
  ticks(s, 13);
  assert.equal(sv(s), '1:2:0:G');
  assert.equal(s.dispatchEvent(255, 1), true);
  assert.equal(sv(s), '1:2:0:E');
  assert.equal(s.wait, 'yield');
  assert.equal(s.pendingMapId, 1);
  assert.equal(s.mapId, 0);
  s.tick(); // EventMgr_tickEvent @0x4bfa0 -> LoadFrame_setLoadWhat(4): request only
  assert.equal(s.mapId, 0, 'the request frame keeps the old room');
  assert.equal(s.wait, 'loader', 'the loader owns the next Process');
  s.tick(); // LoadFrame_Process @0x6d8cc -> Finalize @0x6d894 -> SetElementFunc
  assert.equal(s.mapId, 1);
  assert.equal(sv(s), '1:1:9:G', 'LoadFrame_Finalize -> SetElementFunc in the Process phase: the same frame renders GameFrame');
  s.tick();
  assert.equal(sv(s), '1:1:8:G');
});

test('[P3-C23] op105 guards: id > 59 touches nothing, value != 1 clears and hides (Unicorn at room 5)', () => {
  const s = situSession([{ id: 0, roomId: 5, conds: ['00', '01', '02', '03', '04'], funcs: ['5c07', '693c01', '693b01', '690302', '690301690400'] }]);
  s.enterMap(0);
  s.tick();
  assert.equal(sv(s), '0:0:9:G');
  s.dispatchEvent(255, 1); // op105(60,1)
  s.tick();
  assert.deepEqual(s.game.swSituBytes, []);
  assert.deepEqual(s.game.eachMapSituBytes, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(sv(s), '0:0:9:E');
  s.dispatchEvent(255, 2); // op105(59,1)
  s.tick();
  assert.deepEqual(s.game.swSituBytes, [0, 0, 0, 0, 0, 0, 0, 8]);
  assert.deepEqual(s.game.eachMapSituBytes, [32, 0, 0, 0, 0, 0, 0]);
  assert.equal(sv(s), '1:1:9:E');
  s.dispatchEvent(255, 3); // op105(3,2)
  s.tick();
  assert.deepEqual(s.game.swSituBytes, [0, 0, 0, 0, 0, 0, 0, 8]);
  assert.deepEqual(s.game.eachMapSituBytes, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(sv(s), '0:0:9:E');
  s.dispatchEvent(255, 4); // op105(3,1) op105(4,0)
  ticks(s, 2);
  assert.deepEqual(s.game.swSituBytes, [8, 0, 0, 0, 0, 0, 0, 8]);
  assert.deepEqual(s.game.eachMapSituBytes, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(sv(s), '0:0:9:E');
});

test('[P3-C23] event end re-arms the slide (tickEvent @0x4bfd0 -> SetElementFunc @0x50488), instant and parked', () => {
  const s = situSession([{ id: 0, roomId: 1, conds: ['00', '01', '02', '', '03'], funcs: ['690001', '68000001', '38ff005c07', '5c07'] }]);
  s.enterMap(0);
  ticks(s, 13);
  assert.equal(sv(s), '1:2:0:G');
  assert.equal(s.dispatchEvent(255, 1), true, 'op104 is instant');
  assert.equal(sv(s), '1:1:9:G');
  s.tick();
  assert.equal(sv(s), '1:1:8:G');
  ticks(s, 12);
  s.dispatchEvent(255, 2); // op56 dialogue then op92
  assert.equal(s.wait, 'dialogue');
  assert.equal(sv(s), '1:2:0:E');
  ticks(s, 5);
  assert.equal(sv(s), '1:2:0:E', 'no checkSitu step under an event');
  s.advanceDialogue();
  assert.equal(s.wait, null);
  assert.equal(sv(s), '1:2:0:E', 'the event stays active until the next EventMgr frame');
  s.tick();
  assert.equal(sv(s), '1:1:8:G');
});

test('[P3-C23] situKey = GameFrame_KeyProc 0x2a: TimerPause/RTimerPause, then chunk 4 only while _isSituOn', () => {
  // situ off: the pause still happens; checkAndDoEvent is not reached
  const off = situSession([{ id: 0, roomId: 1 }]);
  off.enterMap(0);
  off.game.timer2 = timer(1000);
  assert.deepEqual(off.situKey(), { verdict: 'off', fired: false });
  assert.equal(off.game.eventKind, 0, 'no checkAndDoEvent: the trigger byte is untouched');
  assert.equal(off.game.timer2.paused, true);
  assert.equal(off.game.timer2.elapsedMs, 1000);
  off.tick(50);
  assert.equal(off.game.timer2.paused, false);
  assert.equal(off.game.timer2.elapsedMs, 1000, 'the resume edge restamps (@0x51f3c)');
  off.tick(50);
  assert.equal(off.game.timer2.elapsedMs, 1050);
  // KeyProc entry gate: the title banner (bit 7 of [em+0x41c] clear)
  off.game.titleBannerStep = 3;
  assert.equal(off.situKey().verdict, 'gated:banner');
  assert.equal(off.game.timer2.paused, false, 'a gated key does nothing');
  // situ on with a chunk 4 (the T7 room after it parks)
  const on = situSession([{ id: 0, roomId: 1, conds: ['00', '01', '02', '', '03'], funcs: ['690001', '68000001', '38ff005c07', '5c07'] }]);
  on.enterMap(0);
  ticks(on, 13);
  on.game.timer2 = timer(1000);
  assert.deepEqual(on.situKey(), { verdict: 'chunk4', fired: true });
  assert.equal(on.game.eventKind, 255, 'checkAndDoEvent(-1, 4)');
  assert.equal(on.game.timer2.paused, true);
  assert.equal(sv(on), '1:1:9:G', 'the instant chunk-4 event ends through SetElementFunc');
  // situ on, empty chunk 4: the trigger byte is stored BEFORE the lookup (@0x4be24)
  const nofire = situSession([{ id: 0, roomId: 1, conds: ['00', '', '', '', ''], funcs: ['690101'] }]);
  nofire.enterMap(0);
  nofire.tick();
  assert.equal(nofire.situKey().verdict, 'nofire');
  assert.equal(nofire.game.eventKind, 255);
  // a parked event owns the frame
  on.dispatchEvent(255, 2);
  assert.equal(on.wait, 'dialogue');
  assert.equal(on.situKey().verdict, 'busy');
});

test('[P3-C23] a fresh-process arm parks without a slide (setSituDraw(1) keeps count 0; Unicorn sequence A)', () => {
  const s = situSession([{ id: 0, roomId: 1 }]);
  s._situSetDraw(1);
  assert.deepEqual(s.gameFrameSitu, { on: 1, mode: 1, count: 0 });
  s._situCheck();
  assert.deepEqual(s.gameFrameSitu, { on: 1, mode: 2, count: 0 });
});

test('[P3-C23/A-01] a cursor OK animation that dispatches a busy event inside GameFrame_Render Map_drawMap(1) keeps gameFrame=true for that frame, then suppresses on the next EventMgr frame', () => {
  const s = situSession([{ id: 0, roomId: 1, conds: ['00', '', '', '', '01'], funcs: ['690101', '38ff00'] }]);
  s.enterMap(0);
  ticks(s, 15);
  assert.equal(sv(s), '1:2:0:G');
  // Checkpoint right before the cursor OK animation finishes inside Map_drawMap(1) (@0x51e0c -> @0x35e10 -> @0x35d5c -> @0x4beb8 -> @0x4be10)
  W3.cursorSetCursorMot(s.world3, 0x64, 1, 0);
  new DataView(s.world3.cur.buffer, s.world3.cur.byteOffset, s.world3.cur.byteLength).setInt16(W3.CUR.EVENT, 4, true);
  s.world3.cur[W3.CUR.ARMED] = 1;
  s.tick();
  assert.equal(s.world3LastDispatch?.dispatched, true);
  assert.equal(s.world3LastDispatch?.eventId, 4);
  assert.equal(s.wait, 'dialogue', 'the dispatched event parked in dialogue on its first tickEvent (@0x4be3c)');
  assert.equal(s._frameWasEvent, false, 'this frame started in GameFrame_Render');
  assert.equal(sv(s), '1:2:0:G', 'GameFrame_Render @0x51e0c->@0x51e14 still finishes drawing the strip on the transition frame');
  // Next frame is owned by EventMgr_Render: the strip is suppressed
  s.tick();
  assert.equal(s.wait, 'dialogue');
  assert.equal(sv(s), '1:2:0:E', 'subsequent EventMgr frames suppress the strip');
});

// ---------------------------------------------------------------- [P3-C05] effect sprites

const cstr = (va) => { let s = ''; for (let a = va; ELF[a] !== 0; a += 1) s += String.fromCharCode(ELF[a]); return s; };

test('[P3-C05] native words: setEffectImage arms, loadEvtSpr/changeMot/freeAll, the drawEffSprite walk and its two Render sites', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  for (const [va, w, why] of [
    [0x4ab5c, 0xe3530003, 'setEffectImage cmp r3,#3 (op - 14)'], [0x4ab60, 0x908ff103, 'addls pc,pc,r3,lsl #2'],
    [0x4ab68, 0xea000035, 'op14 -> 0x4ac44'], [0x4ab6c, 0xea000028, 'op15 -> 0x4ac14'], [0x4ab70, 0xea000000, 'op16 -> 0x4ab78'], [0x4ab74, 0xea000013, 'op17 -> 0x4abc8'],
    [0x4ab80, 0xebffdb3d, 'op16 bl EventMgr_stopSkip'], [0x4abac, 0xebffff97, 'op16 bl loadEvtSpr'], [0x4abb8, 0x0a000012, 'op16 b2 == 0 -> [0x501] = 1'], [0x4abbc, 0xe3a00000, 'op16 b2 != 0 -> 0'],
    [0x4abf0, 0xebffff86, 'op17 loadEvtSpr(b0..b3)'], [0x4ac04, 0xebffff81, 'op17 loadEvtSpr(b4..b7)'], [0x4ac08, 0xe3a00001, 'mov r0,#1'], [0x4ac0c, 0xe5c40501, 'strb r0,[em+0x501]'],
    [0x4ac38, 0xebffd88d, 'op15 bl changeMotEvtSpr'], [0x4ac3c, 0xe3a00000, 'op15 -> 0'], [0x4ac44, 0xebffff18, 'op14 bl freeAllSpr'], [0x4ac48, 0xe3a00000, 'op14 -> 0'],
    [0x4aa30, 0xe5d06500, 'ldrb count [em+0x500]'], [0x4aa40, 0xe3560401, 'cmp s8 count,#1'], [0x4aa44, 0xda000001, 'ble: load, else refuse'],
    [0x4aa84, 0xe3530e19, 'cmp lcdH,#0x190'], [0x4aa88, 0xa3570009, 'cmpge id,#9 (_400 sprite)'], [0x4aab8, 0xe3a03048, 'slot stride 0x48'],
    [0x4aad8, 0xeb003f10, 'bl Gbm_CreateImage (container)'], [0x4aae8, 0xe5860474, 'str image,[slot+0x474]'],
    [0x4aaec, 0xe2851004, 'add r1,r5,#4 (slot+0xc)'], [0x4aaf8, 0xeb010236, 'bl SP_loadSprite'],
    [0x8b3e0, 0xe58d1038, 'SP_loadSprite str r1,[sp,#0x38]'], [0x8ba34, 0xe59db038, 'SP_loadSprite ldr fp,[sp,#0x38]'],
    [0x8ba48, 0xe3a03000, 'SP_loadSprite mov r3,#0'], [0x8ba4c, 0xe5cb3038, 'SP_loadSprite strb r3,[fp,#0x38] (zeroes slot+0x44)'],
    [0x4aafc, 0xe5c68472, 'b3 -> +0x472 pos'], [0x4ab00, 0xe5c67473, 'b0 -> +0x473 id'], [0x4ab04, 0xe5c6a470, 'b1 -> +0x470 motion'], [0x4ab08, 0xe5c69471, 'b2 -> +0x471 play'], [0x4ab14, 0xe5c43500, 'count + 1'],
    [0x40e9c, 0xe1500c45, 'cmp id, s8 [+0x473]'], [0x40ea4, 0x05c41470, 'motion'], [0x40ea8, 0x05c454b4, 'cell := 0'], [0x40eac, 0x05c42471, 'play'],
    [0x40eb0, 0xe1500c4c, 'cmp id, s8 [+0x4bb]'], [0x40eb4, 0x05c314b8, 'slot 1 motion'], [0x40ebc, 0x05c314fc, 'slot 1 cell := 0'], [0x40ec0, 0x05c324b9, 'slot 1 play'],
    [0x4a8c8, 0x0a000005, 'freeAllSpr: count 0 -> return'], [0x4a8d0, 0xebffffd7, 'freeEvtSpr(0)'], [0x4a8d8, 0xebffffd5, 'freeEvtSpr(1)'], [0x4a8e0, 0xe5c43500, 'count := 0'],
    [0x4a854, 0xe5932474, 'freeEvtSpr: live image only'], [0x4a87c, 0xeb003ed0, 'bl Gbm_ReleaseImage'], [0x8f724, 0xe5843000, 'UM_knlFree nulls the image'],
    [0x4a904, 0xebffffe8, 'releaseRes bl freeAllSpr'], [0x77240, 0xebff4daa, 'Map_releaseMap bl releaseRes'], [0x6d974, 0xebff8d00, 'LoadFrame map change bl changeFreeRes'],
    [0x4a97c, 0xe5c32500, 'initValue count := 0'], [0x4a988, 0xebffffd8, 'initValue bl releaseRes (count already 0)'],
    [0x43eb4, 0xe1a09005, 'y := 0'], [0x43eb8, 0xe1a0b005, 'x := 0'], [0x43ec0, 0xe5943474, 'ldr image'], [0x43ec8, 0x0a00004f, 'free slot -> next'],
    [0x43ed4, 0xe35304ff, 'play == -1'], [0x43ed8, 0x0a00004b, '-> next'], [0x43ee8, 0xe3520005, 'cmp pos,#5'], [0x43eec, 0x908ff102, 'six position arms'], [0x43ef0, 0xea000009, 'other pos: keep x/y'],
    [0x43f2c, 0xe3530402, 'play == 2'], [0x43f30, 0x0a000046, '-> draw SP_getMaxFrame cell'], [0x43f7c, 0xe3a0c012, 'flags 0x12'], [0x43f94, 0xeb011bef, 'bl SP_drawSprite'], [0x43f98, 0xe5c404b4, 'store the drawn cell'],
    [0x43fa8, 0xe3570002, 'play 2: no advance'], [0x43fac, 0x0a000016, '-> next'], [0x43fb8, 0xe28aa001, 'cell + 1'], [0x43fc0, 0xe5c4a4b4, 'store'], [0x43fc4, 0x1a000010, 'play != 0 -> next'],
    [0x43ff0, 0xeb011a4e, 'bl SP_getMaxFrame'], [0x43ffc, 0xe15a0c00, 's8 cell vs s8 max'], [0x44000, 0xc3a01002, 'movgt r1,#2'], [0x44004, 0xc5c41471, 'play := 2'], [0x44008, 0xc5c37501, '[em+0x501] := 0'],
    [0x44010, 0xe3550002, 'two slots'], [0x44014, 0xe2844048, 'stride'], [0x44088, 0xeb011a28, 'play 2: SP_getMaxFrame'], [0x440d8, 0xeb011b9e, 'play 2: SP_drawSprite'], [0x440dc, 0xe5c404b4, 'play 2: store'],
    [0x440e4, 0xe3a09000, 'pos 0 y'], [0x440e8, 0xe1a0b009, 'pos 0 x'], [0x440fc, 0xe1d2b4bc, 'pos 1 x = W'], [0x44110, 0xe1d294be, 'pos 2 y = H'], [0x44120, 0xe1d294be, 'pos 3 y = H'], [0x44124, 0xe1d2b4bc, 'pos 3 x = W'],
    [0x44134, 0xe1d294ba, 'pos 4 y = CY'], [0x44138, 0xe1d2b4b8, 'pos 4 x = CX'], [0x43f18, 0xe1d2b4b8, 'pos 5 x = CX'],
    [0x3f644, 0xe1a0e8ce, 'DM_Initialize CY = H>>1'], [0x3f648, 0xe1a050cc, 'CX = W>>1'], [0x3f650, 0xe1c634be, 'H +0x4e'], [0x3f65c, 0xe1c6e4ba, 'CY +0x4a'], [0x3f660, 0xe1c6c4bc, 'W +0x4c'], [0x3f664, 0xe1c654b8, 'CX +0x48'],
    [0x8a940, 0xe7d30002, 'SP_getMaxFrame count byte'], [0x8a944, 0xe2400001, '- 1'], [0x8afc4, 0xe1590c40, 'SP_drawSprite cmp cell,max'], [0x8afcc, 0xc3a02001, 'overrun -> cell 0'],
    [0x44ed4, 0xebfffbed, 'drawScreenEffect bl drawEffSprite'], [0x44edc, 0xeafffdb1, 'then drawEvtEffSeeTime'], [0x4c034, 0xe5d63017, 'Render reads the skip byte'], [0x4c03c, 0x1a000081, 'no draw while skipping'],
    [0x4c0f0, 0xe5d33074, '[em+0x74]'], [0x4c0f8, 0x0a00008d, '== 0 -> @0x4c334'], [0x4c334, 0xebffd516, 'bl isTalkState'], [0x4c33c, 0x1affff6e, 'talk: skip A'], [0x4c340, 0xebffe2e2, 'A: drawScreenEffect before drawCloseUp'],
    [0x4c124, 0xe5d33074, '[em+0x74]'], [0x4c12c, 0x1a000056, '!= 0 -> B'], [0x4c130, 0xebffd597, 'bl isTalkState'], [0x4c138, 0x1a000053, 'talk -> B'], [0x4c28c, 0xebffe30f, 'B: drawScreenEffect after drawCloseUp'], [0x4c408, 0xebffe90f, 'bl drawCloseUp'],
    [0x49db4, 0xea00006d, 'tickMovie op14 class none'], [0x49db8, 0xea00006c, 'op15'], [0x49dbc, 0xea00006b, 'op16'], [0x49dc0, 0xea00006a, 'op17'],
    [0x499c0, 0xea00005e, 'movieSkip op14 -> 0'], [0x499c4, 0xea00005d, 'op15 -> 0'], [0x499c8, 0xea000081, 'op16 -> [0x501] test'], [0x499cc, 0xea000080, 'op17 -> [0x501] test'], [0x49bd8, 0xe5d30501, 'ldrb [em+0x501]'],
  ]) assert.equal(word(va), w >>> 0, `@0x${va.toString(16)}: ${why}`);
  assert.deepEqual([cstr(0x9fe50), cstr(0x9fe40), cstr(0x9fb68), cstr(0x9feb8)], ['i/MGR_EVT_', 's/SPR_EVT_', '%s%02d', '%s%02d_400']);
  return undefined;
});

test('[P3-C05] the drawEffSprite walk: one-shot end, loop, hidden, load cell reset, clamp, positions, x/y carry, third load', () => {
  const es = createRoP3EvtSpr();
  const max = { 's/SPR_EVT_01': 2, 's/SPR_EVT_05': 5 }; // anything else: unstaged (-1)
  const walk = () => rop3DrawEffSpriteFrame(es, { lcdW: 240, lcdH: 400, maxFrame: (name) => max[name] ?? -1 });
  assert.equal(rop3LoadEvtSpr(es, [1, 0, 0, 4]), 0);
  es.flag = 1; // op16 b2 == 0
  const cells = []; const plays = []; const flags = [];
  for (let k = 0; k < 5; k += 1) { cells.push(walk()[0].cell); plays.push(es.slots[0].play); flags.push(es.flag); }
  assert.deepEqual(cells, [0, 1, 2, 2, 2], 'play 0: +1 per frame, then SP_getMaxFrame\'s cell (@0x44050)');
  assert.deepEqual(plays, [0, 0, 2, 2, 2], 's8(cell+1) > max -> play 2 (@0x44004)');
  assert.deepEqual(flags, [1, 1, 0, 0, 0], '[em+0x501] := 0 on that frame (@0x44008)');
  assert.deepEqual(walk()[0], { slot: 0, id: 1, name: 's/SPR_EVT_01', container: 'i/MGR_EVT_01', motion: 0, cell: 2, x: 120, y: 200 });
  rop3ChangeMotEvtSpr(es, 1, 0, 1);
  const loop = []; for (let k = 0; k < 7; k += 1) loop.push(walk()[0].cell);
  assert.deepEqual(loop, [0, 1, 2, 0, 1, 2, 0], 'play 1 loops: the overrun cell draws/stores 0 (@0x8afc4)');
  rop3ChangeMotEvtSpr(es, 1, 0, 0xff);
  assert.deepEqual(walk(), [], 'play -1 is skipped (@0x43ed4)');
  assert.equal(rop3FreeAllEvtSpr(es), true);
  assert.deepEqual([es.count, es.slots[0].loaded, es.slots[0].id, es.slots[0].frame], [0, false, 1, 0], 'free keeps the bytes');
  assert.equal(rop3FreeAllEvtSpr(es), false, 'count 0: nothing (@0x4a8c8)');
  es.slots[0].frame = 3; rop3LoadEvtSpr(es, [5, 0, 0, 4]);
  assert.equal(es.slots[0].frame, 0, 'SP_loadSprite zeroes slot+0x44 (@0x8ba48/@0x8ba4c)');
  assert.equal(walk()[0].cell, 0, 'a reused slot restarts at cell 0 on load');
  assert.equal(es.slots[0].frame, 1, 'then advances to 1 after the first draw');
  es.slots[0].frame = 200; assert.equal(walk()[0].cell, 0, 's8 -56 is out of range: cell 0');
  rop3FreeAllEvtSpr(es); rop3LoadEvtSpr(es, [7, 0, 0, 4]); es.flag = 1;
  assert.deepEqual([walk()[0].cell, es.slots[0].play, es.flag], [0, 2, 0], 'an unstaged record (max -1) ends on its first frame');
  const pos = [];
  for (let p = 0; p < 6; p += 1) { rop3FreeAllEvtSpr(es); rop3LoadEvtSpr(es, [1, 0, 1, p]); const d = walk()[0]; pos.push([d.x, d.y]); }
  assert.deepEqual(pos, [[0, 0], [240, 0], [0, 400], [240, 400], [120, 200], [120, 0]], '@0x440e4/@0x440f0/@0x44104/@0x44118/@0x4412c/@0x43f0c');
  rop3FreeAllEvtSpr(es); rop3LoadEvtSpr(es, [1, 0, 1, 4]); rop3LoadEvtSpr(es, [5, 0, 1, 6]);
  assert.deepEqual(walk().map((d) => [d.slot, d.x, d.y]), [[0, 120, 200], [1, 120, 200]], 'pos 6 keeps slot 0\'s x/y (@0x43ef0)');
  es.slots[0].loaded = false; es.slots[1].pos = 0xff;
  assert.deepEqual(walk().map((d) => [d.slot, d.x, d.y]), [[1, 0, 0]], 'a free slot 0 leaves the initial 0/0');
  assert.equal(rop3LoadEvtSpr(es, [9, 0, 0, 4]), -1, 'a third load is refused (@0x4aa44)');
  assert.equal(es.count, 2);
});

test('[P3-C05] loadEvtSpr names: i/MGR_EVT_%02d, s/SPR_EVT_%02d, _400 for id 9 on a >= 400 px LCD', () => {
  assert.deepEqual(rop3EvtSprNames(9, 400), { container: 'i/MGR_EVT_09', sprite: 's/SPR_EVT_09_400' });
  assert.deepEqual(rop3EvtSprNames(9, 320), { container: 'i/MGR_EVT_09', sprite: 's/SPR_EVT_09' });
  assert.deepEqual(rop3EvtSprNames(23, 400), { container: 'i/MGR_EVT_23', sprite: 's/SPR_EVT_23' });
  assert.deepEqual(rop3EvtSprNames(0xff, 400), { container: 'i/MGR_EVT_-1', sprite: 's/SPR_EVT_-1' });
});

test('[P3-C07] native words: drawEvtEffSeeTime geometry, the eight GM_DrawEffectClip draws, the warp fill', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  for (const [va, w, why] of [
    [0x44edc, 0xeafffdb1, 'drawScreenEffect: b drawEvtEffSeeTime'], [0x445dc, 0xe5d325d4, 'ldrb state'], [0x445e8, 0xe3710001, 'cmn #1'],
    [0x445ec, 0x0a000194, 'state -1 draws nothing'], [0x445f8, 0xe193e0b0, 'ldrh image w'], [0x44ec4, 0xba2e8ba3, '/11 magic'],
    [0x4460c, 0xe1a0e1ae, 'lsr #3'], [0x44610, 0xe19360b1, 'ldrh image h'], [0x44618, 0xca00018b, 'state > 9 -> CY - h/2'],
    [0x44c58, 0xe04558c6, 'y = CY - (h >> 1)'], [0x44624, 0xe1d354ba, 'ldrh CY'], [0x44628, 0xe2855045, 'CY + 0x45'],
    [0x44638, 0xe353000c, 'cmp state,#12'], [0x4463c, 0x908ff103, 'addls pc'], [0x446d4, 0xe2488026, 'x0 = CX - 38'],
    [0x446f0, 0xe3530009, 'hour > 9'], [0x44730, 0xd3a02000, 'else tens 0'], [0x447f0, 0xe2811004, 'dW + 4'],
    [0x44e20, 0xe3a03001, 'state 0: S ones 1'], [0x44e14, 0xe3a03002, 'state 1: 2'], [0x44dec, 0xe3a03003, 'state 2: 3'],
    [0x44e0c, 0xe2855001, 'state 1 y+1'], [0x44de4, 0xe2855002, 'state 2 y+2'], [0x44dcc, 0xe0855c42, 'state 10 y += sec'], [0x446a0, 0xe0825005, 'state 12 y += sec'],
    [0x44d20, 0xe88d5000, 'fill colour 0'], [0x44d24, 0xebffe562, 'bl DM_FillRectRGB (whole LCD)'],
    [0x44768, 0xe3a06064, 'scale 100'], [0x44774, 0xe3a0b010, 'flags 0x10'], [0x44778, 0xe3a0e0ff, 'alpha 0xff'], [0x4478c, 0xe3a0c005, 'mode 5'], [0x447a8, 0xe3a0e009, 'anchor 9'],
    [0x447b4, 0xeb005d69, 'H tens'], [0x44878, 0xeb005d38, 'H ones'], [0x4490c, 0xeb005d13, 'colon'], [0x449b0, 0xeb005cea, 'M tens'],
    [0x44a60, 0xeb005cbe, 'M ones'], [0x44aec, 0xeb005c9b, 'colon'], [0x44b78, 0xeb005c78, 'S tens'], [0x44c00, 0xeb005c56, 'S ones'],
    [0x5bddc, 0xe3570000, 'GM blend 0'], [0x5bde0, 0x035200ff, 'alpha 0xff'], [0x5be3c, 0xeafffc62, '-> GM_DrawImageRotateClip plain'],
    [0x42b2c, 0xea0066ee, 'setEvtEffSeeTime b GM_LoadImage'], [0x42ad4, 0xea006704, 'setEvtEffWrapTime b GM_LoadImage'],
  ]) assert.equal(word(va), w >>> 0, `@0x${va.toString(16)}: ${why}`);
});

test('[P3-C07] seeTimeFrame records the bytes drawEvtEffSeeTime reads: op29 face 0/1/2, op35 warp 10 (sec 3..0) / 11 / 12 (sec 0..3)', () => {
  const runs = (hex) => {
    const g = session({ funcs: [hex] });
    g.enterMap(0);
    const seq = [];
    for (let i = 0; i < 400 && !idle(g); i += 1) {
      g.tick();
      const f = g.seeTimeFrame;
      if (f) seq.push(f.state === 11 ? '11' : `${f.state}:${f.hour}:${f.min}:${f.sec}`);
    }
    const out = [];
    for (const s of seq) { if (out.length && out.at(-1)[0] === s) out.at(-1)[1] += 1; else out.push([s, 1]); }
    return out;
  };
  const face = runs('1d0118000d281d001800'); // op29[1,24,0] op13[40] op29[0,24,0]
  assert.deepEqual(face.slice(0, 2), [['0:24:0:0', 13], ['1:24:0:0', 13]], 'states 0/1: 13 frames each (@0x44c30)');
  assert.equal(face[2][0], '2:24:0:0');
  assert.ok(face[2][1] >= 14, 'state 2 holds until op29(0)');
  assert.deepEqual(runs('231800091e5c07'), [ // op35[24,0,9,30] op92[7]
    ['10:24:0:3', 12], ['10:24:0:2', 12], ['10:24:0:1', 12], ['10:24:0:0', 13], ['11', 41],
    ['12:9:30:0', 12], ['12:9:30:1', 12], ['12:9:30:2', 12], ['12:9:30:3', 13],
  ], 'the 139-frame warp (Unicorn: identical cell sequence)');
});

test('[P3-C08] ops 20/21 own the [em+0x452] latch; tick() redraws only on live-map event frames (H-2)', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  assert.equal(tableTarget(20), 0x4b248); assert.equal(tableTarget(21), 0x4b238);
  assert.equal(word(0x4b24c), 0xe3a05001, 'op20 returns 1 (never yields)');
  assert.equal(word(0x4b25c), 0xe5c45452); assert.equal(word(0x4b26c), 0xe3520411); assert.equal(word(0x4b270), 0xca000074);
  assert.equal(word(0x4b280), 0xe18410b2); assert.equal(word(0x4b284), 0xe5c43456);
  assert.equal(word(0x4b454), 0xe3520064); assert.equal(word(0x4b458), 0xa3a02064); assert.equal(word(0x4b45c), 0xe18420b3); assert.equal(word(0x4b464), 0xe5c43456);
  assert.equal(word(0x4b240), 0xe5c32452); assert.equal(word(0x4b244), B(0x4b244, EPILOGUE));
  assert.equal(word(0x4c4f8), 0xebff52c4, 'EventMgr_initGlobal memset: the only other writer');
  const fx = (g) => (g.world3EffFrame ? g.world3EffFrame.map((o) => (o.op === 'effMapImg' ? `img/${o.blend}/${o.alpha}` : o.op)) : null);
  const g = session({ funcs: ['14110d0215'] }); // 20(17) 13(2) 21
  g.enterMap(0);
  assert.deepEqual(g.snapshot().effDraw, { on: 1, effect: 17, alpha: 255 });
  g.tick(); assert.deepEqual(fx(g), ['img/17/255'], 'the delay frame redraws');
  g.tick(); assert.deepEqual([g.snapshot().effDraw.on, fx(g), g.wait], [0, null, 'yield'], 'op21 clears before Render reads the byte');
  g.tick(); assert.equal(fx(g), null);
  const h = session({ funcs: ['4c0114110d01154c00'] }); // 76(1) 20(17) 13(1) 21 76(0)
  h.enterMap(0);
  h.tick(); assert.deepEqual([h.offscreenMode, h.snapshot().effDraw.on, fx(h)], [2, 1, null], 'drawOffScreen replaces the live map: no redraw (H-2)');
  for (const [b0, exp] of [[50, { on: 1, effect: 0, alpha: 50 }], [0x7f, { on: 1, effect: 0, alpha: 100 }], [0x12, { on: 1, effect: 0, alpha: 18 }], [0x80, { on: 1, effect: -128, alpha: 255 }], [0, { on: 1, effect: 0, alpha: 255 }]]) {
    const k = session({ funcs: ['0d01'] }); // the entry function is a 1-frame delay: it never touches the latch
    k.enterMap(0);
    assert.equal(k.execute({ id: 0, pc: 0 }, { opcode: 20, operands: [b0], offset: 0 }), 1);
    assert.deepEqual(k.snapshot().effDraw, exp, `op20(${b0})`);
    k.execute({ id: 0, pc: 0 }, { opcode: 21, operands: [], offset: 0 });
    assert.deepEqual(k.snapshot().effDraw, { ...exp, on: 0 }, 'op21 keeps +0x454/+0x456');
    k.execute({ id: 0, pc: 0 }, { opcode: 20, operands: [b0], offset: 0 });
    k.enterMap(0); k.resetRoP3Run(); k.endEventToIdle();
    assert.deepEqual(k.snapshot().effDraw, exp, 'no map load, run reset or event end clears the latch (process RAM)');
  }
});
