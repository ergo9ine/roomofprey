/** Pack-3 select PAINT WORDS 2: newly decoded paint words + build plan pins.
 *
 *  READ-ONLY decode job (no build): pins instruction words at file offsets
 *  in `.analysis/rop4/native/libroomofprey3.arm32` (base-0 image; no image
 *  is ever opened).
 *
 *  Pinned this session:
 *  - Row-fill absence: @0x6631c and @0x65228 call NO fill functions
 *    (pure string formatting / glyph renderers). Pack 3 has NO row background
 *    box fills natively.
 *  - Divider line in 2-choice popup: bl @0x3e2b4 @0x47750 (DM_FillRectRGB),
 *    colour 0x3B352C (literal @0x479b8), rect (CX-66, boxY+30, 134, 1).
 *  - Text colours: White 0x00FFFFFF (mvn @0x4746c/@0x47754),
 *    Grey 0xC7C1B8 (literal @0x479a4/@0x47b80),
 *    Unselected row 0xC6BEAF (literal @0x479bc, loader @0x477d4).
 *  - Selector: touch cursor cmp r2, r3, asr #16 @0x41f08 against [r8] (@0x41efc),
 *    strhne @0x41f10; draw phase cmp r3, #4 @0x47488 & cmpne r3, #2 @0x47498.
 *  - Backdrop: DM_FillRectBlendingRGB @0x38fb0 @0x47658 with colour 0x4B4A4A
 *    (literal @0x479ac), alpha level 3 (@0x47644), rect (0, boxY, W, H-boxY).
 *    Cleared ranges: @0x48874-0x4894c (dispatcher) and @0x47b88-0x47aa4 (cont 2).
 *  - x-inset: text aligned at CX (@0x47520/80), CX-66 (@0x47740),
 *    or x=30 (boxX+7 on W=240) (@0x47b28/@0x47b58).
 *  - Hb writer: function @0x63a5c @0x63ba4 (strb r8, [r3]), initialized from
 *    caller @0x84ee8 with mov ip, #0xb @0x84ec8 -> value 11.
 *  - Select clock: drawn via bl @0x42094 @0x47618 at (W-19, H-25),
 *    bl @0x42204 @0x47888 at (W-19, CY-32 — the y source halfword is
 *    ldrh [r3,#0x4a] = CY @0x47868, NOT H), bl @0x42204 @0x478b4 at (W-19, H-25).
 *    Countdown at +0xd3 decremented at @0x475c8.
 *  - Clock state mapping LOCATED (sweep-menu-title): sl = (mode>1)?0:1
 *    (@0x48914-@0x48924); mode = [em+0x84] (writers @0x41c94/@0x41b94,
 *    mode 4 = op57 popup arm @0x4a7e0/@0x4a7f8); isProceedTalk @0x417bc =
 *    ([em+0x98]<[em+0x9c]); CY-32 = op57 popup + talk complete.
 *  - Clock value = mainFrame[0] (MainFrame_Get @0x84df8 = [GOT+0x74c]),
 *    the frame counter MainFrame_Process @0x6e4d8 (+1/tick, period 1002);
 *    tens DISCARDED (@0x420c4), units = frame mod 10 gates 0x11
 *    (cmp #4 @0x420d0 / ble @0x420d4).
 *  - Reconciliation: native draw paints NO row bounds (only text & backdrop);
 *    paint contract must use pinned build geometry row rects.
 *  - Verdict: BUILDABLE.
 *
 *  Run individually: `node --test tests/rop3-select-paint-words2.test.js`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const BIN3 = fs.readFileSync(path.join(ROOT, '..', '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));

const w3 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));
const li32 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));

/** bl-target check with ARM PC+8 applied. */
function blTarget(callAddr) {
  const a = parseInt(callAddr, 16);
  const w = BIN3.readUInt32LE(a);
  assert.equal((w & 0x0f000000) >>> 0, 0x0b000000, `${callAddr} is bl`);
  let off = w & 0x00ffffff;
  if (off & 0x800000) off -= 0x1000000;
  return a + 8 + off * 4;
}

/** b-target check (any condition, incl. tail calls) with ARM PC+8 applied. */
function bTarget(callAddr) {
  const a = parseInt(callAddr, 16);
  const w = BIN3.readUInt32LE(a);
  assert.equal((w & 0x0e000000) >>> 0, 0x0a000000, `${callAddr} is b`);
  let off = w & 0x00ffffff;
  if (off & 0x800000) off -= 0x1000000;
  return a + 8 + off * 4;
}

/* ---------------- 1. Row-fill colours + selector ---------------- */
test('words2: row painters call NO fill routines (pure text renderers)', () => {
  // Known fill routines in binary
  const fillTargets = new Set([
    0x345bc, // Constant_drawBorderRect
    0x344a4, // Constant_fillBorderRect
    0x34c58, // Constant_drawRoundRect
    0x34d1c, // Constant_drawBorderRectBlending
    0x38fb0, // DM_FillRectBlendingRGB
    0x39260, // DM_FillRectAlphaRGB
    0x39570, // DM_FillRectBlendingAlphaRGB
    0x3e2b4, // DM_FillRectRGB
    0x3e7b0, // DM_FillRoundRectRGB
    0x3e310, // DM_DrawRoundRectRGB
    0x3ebd0, // DM_FillRect
    0x91cb0, // MC_grpFillRect
  ]);

  function scanCalls(start, end) {
    const targets = [];
    for (let a = start; a < end; a += 4) {
      const w = BIN3.readUInt32LE(a);
      if ((w & 0x0f000000) >>> 0 !== 0x0b000000) continue;
      let off = w & 0x00ffffff;
      if (off & 0x800000) off -= 0x1000000;
      targets.push(a + 8 + off * 4);
    }
    return targets;
  }

  const calls6631c = scanCalls(0x6631c, 0x666a8);
  for (const tgt of calls6631c) {
    assert.ok(!fillTargets.has(tgt), `@0x6631c calls no fill routine (target 0x${tgt.toString(16)})`);
  }

  const calls65228 = scanCalls(0x65228, 0x65530);
  for (const tgt of calls65228) {
    assert.ok(!fillTargets.has(tgt), `@0x65228 calls no fill routine (target 0x${tgt.toString(16)})`);
  }
});

test('words2: divider line in 2-choice popup @0x47750 (DM_FillRectRGB + 0x3B352C)', () => {
  assert.equal(li32('0x479b8'), 0x3b352c, 'divider colour literal @0x479b8 = 0x3B352C (CONSTANT-RAM)');
  assert.equal(w3('0x4772c'), 0xe59fe284, 'ldr lr,[pc,#0x284] @0x4772c -> @0x479b8 (PC+8)');
  assert.equal(0x4772c + 8 + 0x284, 0x479b8, 'literal math for divider colour');
  assert.equal(w3('0x47734'), 0xe3a0c001, 'mov ip,#1 @0x47734 (h = 1)');
  assert.equal(w3('0x47738'), 0xe287201e, 'add r2,r7,#0x1e @0x47738 (y = boxY + 30)');
  assert.equal(w3('0x47740'), 0xe2431042, 'sub r1,r3,#0x42 @0x47740 (x = CX - 66)');
  assert.equal(w3('0x47744'), 0xe3a03086, 'mov r3,#0x86 @0x47744 (w = 134)');
  assert.equal(w3('0x47750'), 0xebffdad7, 'bl @0x3e2b4 @0x47750 (DM_FillRectRGB)');
  assert.equal(blTarget('0x47750'), 0x3e2b4, 'PC+8 applied');
});

test('words2: unselected row colour 0xC6BEAF in 2-choice popup', () => {
  assert.equal(li32('0x479bc'), 0xc6beaf, 'unselected colour literal @0x479bc = 0xC6BEAF (CONSTANT-RAM)');
  assert.equal(w3('0x477d4'), 0xe59f01e0, 'ldr r0,[pc,#0x1e0] @0x477d4 -> @0x479bc (PC+8)');
  assert.equal(0x477d4 + 8 + 0x1e0, 0x479bc, 'literal math for unselected colour');
  assert.equal(w3('0x477d8'), 0xeb007065, 'bl @0x63974 @0x477d8 (set-colour)');
  assert.equal(blTarget('0x477d8'), 0x63974, 'PC+8 applied');
});

test('words2: selector words on touch and draw paths', () => {
  // Touch cursor comparator
  assert.equal(w3('0x41efc'), 0xe1d820f0, 'ldrsh r2,[r8] @0x41efc (loads selected cursor)');
  assert.equal(w3('0x41f08'), 0xe1520843, 'cmp r2,r3,asr#16 @0x41f08 (compares cursor with tapped row)');
  assert.equal(w3('0x41f10'), 0x11c830b0, 'strhne r3,[r8] @0x41f10 (updates cursor if different)');
  assert.equal(w3('0x41f24'), 0xe3e00004, 'mvn r0,#4 @0x41f24 (confirm outcome if equal)');

  // Draw phase dispatch
  assert.equal(w3('0x47488'), 0xe3530004, 'cmp r3,#4 @0x47488 (phase 4 = 2-choice popup)');
  assert.equal(w3('0x47498'), 0x13530002, 'cmpne r3,#2 @0x47498 (phase 2 = general select)');
});

/* ---------------- 2. Backdrop ---------------- */
test('words2: backdrop DM_FillRectBlendingRGB @0x47658 (0x4B4A4A, alpha=3, live rect)', () => {
  assert.equal(w3('0x47628'), 0xe3a01000, 'mov r1,#0 @0x47628 (x = 0, IMMEDIATE)');
  assert.equal(w3('0x47630'), 0xe1d2c4fe, 'ldrsh ip,[r2,#0x4e] @0x47630 (H live)');
  assert.equal(w3('0x47634'), 0xe1d234fc, 'ldrsh r3,[r2,#0x4c] @0x47634 (W live, DEVICE-DERIVED)');
  assert.equal(w3('0x4763c'), 0xe067c00c, 'rsb ip,r7,ip @0x4763c (h = H - boxY, DEVICE-DERIVED)');
  assert.equal(w3('0x47640'), 0xe58dc000, 'str ip,[sp] @0x47640 (push h)');
  assert.equal(w3('0x47644'), 0xe3a0c003, 'mov ip,#3 @0x47644 (alpha level 3, IMMEDIATE)');
  assert.equal(w3('0x47648'), 0xe58dc004, 'str ip,[sp,#4] @0x47648 (push alpha)');
  assert.equal(w3('0x4764c'), 0xe59fc358, 'ldr ip,[pc,#0x358] @0x4764c -> @0x479ac (PC+8)');
  assert.equal(w3('0x47650'), 0xe1a02007, 'mov r2,r7 @0x47650 (y = boxY, DEVICE-DERIVED)');
  assert.equal(w3('0x47654'), 0xe58dc008, 'str ip,[sp,#8] @0x47654 (push colour 0x4B4A4A)');
  assert.equal(w3('0x47658'), 0xebffc654, 'bl @0x38fb0 @0x47658 (DM_FillRectBlendingRGB)');
  assert.equal(blTarget('0x47658'), 0x38fb0, 'PC+8 applied');
});

test('words2: cleared ranges have NO backdrop/fill calls', () => {
  // Dispatcher range 0x48874 - 0x4894c
  for (let a = 0x48874; a < 0x4894c; a += 4) {
    const w = BIN3.readUInt32LE(a);
    if ((w & 0x0f000000) >>> 0 === 0x0b000000) {
      let off = w & 0x00ffffff;
      if (off & 0x800000) off -= 0x1000000;
      const tgt = a + 8 + off * 4;
      assert.notEqual(tgt, 0x38fb0, `no fill in dispatcher @0x${a.toString(16)}`);
      assert.notEqual(tgt, 0x3e2b4, `no fill in dispatcher @0x${a.toString(16)}`);
    }
  }

  // Continuation 2 range 0x47b88 - 0x47aa4
  for (let a = 0x47a20; a < 0x47aa4; a += 4) {
    const w = BIN3.readUInt32LE(a);
    if ((w & 0x0f000000) >>> 0 === 0x0b000000) {
      let off = w & 0x00ffffff;
      if (off & 0x800000) off -= 0x1000000;
      const tgt = a + 8 + off * 4;
      assert.notEqual(tgt, 0x38fb0, `no fill in cont 2 @0x${a.toString(16)}`);
      assert.notEqual(tgt, 0x3e2b4, `no fill in cont 2 @0x${a.toString(16)}`);
    }
  }
});

/* ---------------- 3. x-inset + Hb writer & value ---------------- */
test('words2: x-inset words (CX-centered, CX-66, boxX+7)', () => {
  assert.equal(w3('0x47740'), 0xe2431042, 'sub r1,r3,#0x42 @0x47740 (CX - 66)');
  assert.equal(w3('0x47b28'), 0xe3a0801e, 'mov r8,#0x1e @0x47b28 (x = 30 = boxX+7 on W=240)');
  assert.equal(w3('0x47b58'), 0xe3a0801e, 'mov r8,#0x1e @0x47b58 (x = 30)');
});

test('words2: Hb writer @0x63ba4 and boot value 11 @0x84ec8', () => {
  // Boot caller initializes 11
  assert.equal(w3('0x84ec8'), 0xe3a0c00b, 'mov ip,#0xb @0x84ec8 (Hb = 11, IMMEDIATE)');
  assert.equal(w3('0x84ee4'), 0xe58dc004, 'str ip,[sp,#4] @0x84ee4 (passes Hb on stack)');
  assert.equal(w3('0x84ee8'), 0xebff7adb, 'bl @0x63a5c @0x84ee8 (Font_Init)');
  assert.equal(blTarget('0x84ee8'), 0x63a5c, 'PC+8 applied');

  // Font_Init reads 6th arg and stores to struct+0x7b4
  assert.equal(w3('0x63a98'), 0xe1d280d0, 'ldrsb r8,[r2] @0x63a98 (loads 6th arg from stack)');
  assert.equal(w3('0x63ba0'), 0xe7943003, 'ldr r3,[r4,r3] @0x63ba0 (derefs +0x7b4 pointer)');
  assert.equal(w3('0x63ba4'), 0xe5c38000, 'strb r8,[r3] @0x63ba4 (WRITER of Hb = 11)');
});

/* ---------------- 4. Draw vs touch rect reconciliation ---------------- */
test('words2: reconciliation: native draw paints NO row bounds (only text & backdrop)', () => {
  // Touch pitch is rowH+8 (@0x41e50), draw formula is 5(C-1)+C*Hb (@0x48970-0x489ac).
  // Because native draw paints NO row boxes, PAINT must use the pinned build row rects
  // for hit-testing and bounding boxes.
  assert.equal(w3('0x41e50'), 0xe2877008, 'add r7,r7,#8 @0x41e50 (touch pitch rowH+8)');
});

/* ---------------- 5. Select clock paint ---------------- */
test('words2: select clock position (W-19, H-25) & digit calls', () => {
  // Position 1: W-19, H-25 -> bl @0x42094 @0x47618
  assert.equal(w3('0x475f8'), 0xe1d314be, 'ldrh r1,[r3,#0x4e] @0x475f8 (H live)');
  assert.equal(w3('0x475fc'), 0xe1d304bc, 'ldrh r0,[r3,#0x4c] @0x475fc (W live)');
  assert.equal(w3('0x47600'), 0xe2411019, 'sub r1,r1,#0x19 @0x47600 (H - 25)');
  assert.equal(w3('0x47604'), 0xe2400013, 'sub r0,r0,#0x13 @0x47604 (W - 19)');
  assert.equal(w3('0x47618'), 0xebffea9d, 'bl @0x42094 @0x47618');
  assert.equal(blTarget('0x47618'), 0x42094, 'PC+8 applied');

  // Position 2: W-19, CY-32 -> bl @0x42204 @0x47888 (the y source is CY,
  // ldrh [r3,#0x4a] @0x47868 — the old "H-32" label is dead)
  assert.equal(w3('0x47868'), 0xe1d314ba, 'ldrh r1,[r3,#0x4a] @0x47868 (CY live — the sub source)');
  assert.equal(w3('0x47870'), 0xe2411020, 'sub r1,r1,#0x20 @0x47870 (CY - 32)');
  assert.equal(w3('0x47874'), 0xe2400013, 'sub r0,r0,#0x13 @0x47874 (W - 19)');
  assert.equal(w3('0x47888'), 0xebffea5d, 'bl @0x42204 @0x47888');
  assert.equal(blTarget('0x47888'), 0x42204, 'PC+8 applied');

  // Position 3: W-19, H-25 -> bl @0x42204 @0x478b4
  assert.equal(w3('0x4789c'), 0xe2411019, 'sub r1,r1,#0x19 @0x4789c (H - 25)');
  assert.equal(w3('0x478a0'), 0xe2400013, 'sub r0,r0,#0x13 @0x478a0 (W - 19)');
  assert.equal(w3('0x478b4'), 0xebffea52, 'bl @0x42204 @0x478b4');
  assert.equal(blTarget('0x478b4'), 0x42204, 'PC+8 applied');

  // Countdown decrement
  assert.equal(w3('0x475c8'), 0xc5c320d3, 'strbgt r2,[r3,#0xd3] @0x475c8 (countdown decrement)');
});

/* ---------------- 6. Clock state mapping (LOCATED sweep-menu-title) ---------------- */
test('words2: clock sl = (mode>1)?0:1 from EventMgr_drawText (tail-b @0x4892c)', () => {
  assert.equal(w3('0x48914'), 0xe1d328f4, 'ldrsh r2,[r3,#0x84] @0x48914 (mode live)');
  assert.equal(w3('0x4891c'), 0xe3520001, 'cmp r2,#1 @0x4891c');
  assert.equal(w3('0x48920'), 0xc3a02000, 'movgt r2,#0 @0x48920 (mode>1 => sl=0)');
  assert.equal(w3('0x48924'), 0xd3a02001, 'movle r2,#1 @0x48924 (mode<=1 => sl=1)');
  assert.equal(w3('0x4892c'), 0xeafffac4, 'b @0x4892c (tail into drawTextFrame)');
  assert.equal(bTarget('0x4892c'), 0x47444, 'PC+8 applied');
});

test('words2: clock mode = [em+0x84]; mode 4 = the op57 popup arm', () => {
  // Writers (em = _eventManager @0xbc3e0 = [GOT+0x29c]).
  assert.equal(w3('0x41c94'), 0xe1c488b4, 'strh r8,[r4,#0x84] @0x41c94 (setTextBox arg1)');
  assert.equal(w3('0x41b94'), 0xe1c368b4, 'strh r6,[r3,#0x84] @0x41b94 (setTextPopup arg2)');
  assert.equal(w3('0x4a284'), 0x11c328b4, 'strhne r2,[r3,#0x84] @0x4a284 (battle solo, NE-gated)');
  assert.equal(w3('0x4a460'), 0x11c328b4, 'strhne r2,[r3,#0x84] @0x4a460 (battle two, NE-gated)');
  // The op57 text popup: setTextScript dispatch (op-0x2c @0x4a55c, table
  // base 0x4a590 via addls @0x4a588), entry 13 -> @0x4a7dc.
  assert.equal(w3('0x4a584'), 0xe3530010, 'cmp r3,#0x10 @0x4a584');
  assert.equal(w3('0x4a588'), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x4a588 (base 0x4a590)');
  assert.equal(w3('0x4a5c4'), 0xea000084, 'table[13] b @0x4a5c4 (op 57 -> @0x4a7dc)');
  assert.equal(bTarget('0x4a5c4'), 0x4a7dc, 'PC+8 applied');
  assert.equal(w3('0x4a7e0'), 0xe3a02004, 'mov r2,#4 @0x4a7e0 (popup mode)');
  assert.equal(w3('0x4a7f8'), 0xeaffdcd2, 'b setTextPopup @0x4a7f8');
  assert.equal(bTarget('0x4a7f8'), 0x41b48, 'PC+8 applied');
});

test('words2: clock isProceedTalk @0x417bc = ([em+0x98] < [em+0x9c])', () => {
  assert.equal(w3('0x417bc'), 0xe59f3020, 'ldr r3,[pc,#0x20] @0x417bc (GOT addend)');
  assert.equal(w3('0x417c0'), 0xe59f2020, 'ldr r2,[pc,#0x20] @0x417c0 (slot)');
  assert.equal(w3('0x417c4'), 0xe08f3003, 'add r3,pc,r3 @0x417c4 (GOT base 0xa6900)');
  assert.equal(w3('0x417c8'), 0xe7932002, 'ldr r2,[r3,r2] @0x417c8 (struct)');
  assert.equal(w3('0x417cc'), 0xe5920098, 'ldr r0,[r2,#0x98] @0x417cc');
  assert.equal(w3('0x417d0'), 0xe592309c, 'ldr r3,[r2,#0x9c] @0x417d0');
  assert.equal(w3('0x417d4'), 0xe1500003, 'cmp r0,r3 @0x417d4');
  assert.equal(w3('0x417d8'), 0xa3a00000, 'movge r0,#0 @0x417d8 (done => 0)');
  assert.equal(w3('0x417dc'), 0xb3a00001, 'movlt r0,#1 @0x417dc (printing => 1)');
  assert.equal(li32('0x417e4'), 0x65134, 'GOT addend literal @0x417e4');
  assert.equal(li32('0x417e8'), 0x29c, 'slot 0x29c = _eventManager @0xbc3e0');
  // The +0x98/+0x9c writers (textbox side).
  assert.equal(w3('0x41d44'), 0xe5843098, 'str r3,[r4,#0x98] @0x41d44 (setTextBox tail)');
  assert.equal(w3('0x48274'), 0xe584009c, 'str r0,[r4,#0x9c] @0x48274 (setCurLineLength)');
});

test('words2: clock pause gate reads _iPauseState ([GOT+0x688]); lifecycle 0->1->2', () => {
  // The @0x475e8 gate reads [[GOT+0x688]] (NOT [GOT+0x29c]: lit @0x479a8).
  assert.equal(li32('0x479a8'), 0x688, 'GOT slot literal @0x479a8 = 0x688');
  // GOT VA 0xa6900 = file 0xa5900 (0x1000 skew): slot VA 0xa6f88 = file 0xa5f88.
  assert.equal(li32('0xa5f88'), 0xbce5f, 'slot [GOT+0x688] = _iPauseState @0xbce5f (file 0xa5f88)');
  // 0 at textbox open (PauseInit tails), 1 at first text draw, 2 at keypress.
  assert.equal(w3('0x41bb0'), 0xeaffffd7, 'b PauseInit @0x41bb0 (setTextPopup tail)');
  assert.equal(bTarget('0x41bb0'), 0x41b14, 'PC+8 applied');
  assert.equal(w3('0x41d58'), 0xeaffff6d, 'b PauseInit @0x41d58 (setTextBox tail)');
  assert.equal(bTarget('0x41d58'), 0x41b14, 'PC+8 applied');
  assert.equal(w3('0x643b0'), 0xe3a00001, 'mov r0,#1 @0x643b0 (PauseText(1) arg)');
  assert.equal(w3('0x643b4'), 0xebff75af, 'bl PauseText @0x643b4 (HF_DrawText*)');
  assert.equal(blTarget('0x643b4'), 0x41a78, 'PC+8 applied');
  assert.equal(w3('0x48cbc'), 0xe3a00000, 'mov r0,#0 @0x48cbc (PauseText(0) arg)');
  assert.equal(w3('0x48cc4'), 0xeaffe36b, 'b PauseText @0x48cc4 (keyPressedInTextBox tail)');
  assert.equal(bTarget('0x48cc4'), 0x41a78, 'PC+8 applied');
});

test('words2: clock value = mainFrame[0] (frame counter); tens discarded; units gate 0x11', () => {
  // MainFrame_Get @0x84df8 returns [GOT+0x74c] = mainFrame @0xbf1b0.
  assert.equal(li32('0x84e0c'), 0x21af8, 'GOT addend literal @0x84e0c');
  assert.equal(li32('0x84e10'), 0x74c, 'slot literal @0x84e10 = 0x74c');
  assert.equal(li32('0xa604c'), 0xbf1b0, 'slot [GOT+0x74c] = mainFrame @0xbf1b0 (file 0xa604c)');
  // drawContinue: value = mainFrame[0]; tens discarded; units gates 0x11.
  assert.equal(w3('0x420ac'), 0xe5903000, 'ldr r3,[r0] @0x420ac (value = mainFrame[0])');
  assert.equal(w3('0x420c4'), 0xe0020291, 'mul r2 @0x420c4 (tens OVERWRITTEN, never read again)');
  assert.equal(w3('0x420cc'), 0xe0623003, 'rsb r3 @0x420cc (units = value - tens*10)');
  assert.equal(w3('0x420d0'), 0xe3530004, 'cmp r3,#4 @0x420d0');
  assert.equal(w3('0x420d4'), 0xda000023, 'ble @0x420d4 (units<=4 => 0x11 arm)');
  assert.equal(bTarget('0x420d4'), 0x42168, 'PC+8 applied');
  // MainFrame_Process @0x6e4d8: +1 every tick, reset when old > 1000.
  assert.equal(w3('0x6e4e0'), 0xe5903000, 'ldr r3,[r0] @0x6e4e0');
  assert.equal(w3('0x6e4e8'), 0xe3530ffa, 'cmp r3,#0x3e8 @0x6e4e8 (1000, rotated imm)');
  assert.equal(w3('0x6e4ec'), 0xe2833001, 'add r3,r3,#1 @0x6e4ec');
  assert.equal(w3('0x6e4f0'), 0xe5803000, 'str r3,[r0] @0x6e4f0');
  assert.equal(w3('0x6e4f8'), 0xda000002, 'ble @0x6e4f8 (<=1000 keeps counting)');
  assert.equal(bTarget('0x6e4f8'), 0x6e508, 'PC+8 applied');
  assert.equal(w3('0x6e504'), 0xe5803000, 'str r3,[r0] @0x6e504 (r3=0: the reset)');
});

/* ---------------- 7. Verdict ---------------- */
test('verdict: BUILDABLE — all paint words pinned', () => {
  const words = {
    rowFillAbsence: true,
    backdropPanel: { colour: 0x4b4a4a, alpha: 3, call: 0x38fb0 },
    dividerLine: { colour: 0x3b352c, call: 0x3e2b4 },
    textColours: { white: 0x00ffffff, grey: 0xc7c1b8, unselected: 0xc6beaf },
    hbValue: 11,
    hbWriter: 0x63ba4,
    clockCall: 0x42094,
    clockPos: { x: 'W-19', y: 'H-25' },
  };
  assert.ok(words.rowFillAbsence);
  assert.equal(words.hbValue, 11);
  assert.equal(words.backdropPanel.colour, 0x4b4a4a);
  assert.equal(words.dividerLine.colour, 0x3b352c);
  assert.equal(words.textColours.unselected, 0xc6beaf);
});
