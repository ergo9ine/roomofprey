/** Pack-4 native-parity pins - instruction words of the Timeline / MiniMap / ColEnd / Mission frames: the constants the ports carry
 *  (component indices, coordinates, sound ids, text ids, masks, buffer sizes) are pinned to the ARM words of the shipped binary
 *  (.analysis/rop4/native/libroomofprey4.arm32, symbol + address). The scripted-session fixtures (frames-*.json) prove the behaviour; these
 *  words document WHERE each literal comes from and fail if the binary under analysis changes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { TL_CHAR_OF_TAB, TL_TAB_X, TL_SND_CLOSE, TL_SND_PAGE } from '../src/ui/rop4/frames/timeline.js';
import { MM_SND_CLOSE, MM_IMG_BASE } from '../src/ui/rop4/frames/minimap.js';
import { MS_SND_CELL, MS_PRESSED_ACTION, MS_TEXT_TAB, MS_TEXT_GROUP, MS_TEXT_PAGE } from '../src/ui/rop4/frames/mission.js';
import { CE_TAB_OF_COMP, CE_TAB_TEXT, CE_PRESSED_ACTION } from '../src/ui/rop4/frames/colend.js';

const ELF = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
assert.ok(fs.existsSync(ELF), `the native binary ${ELF} is missing`);
const elf = fs.readFileSync(ELF);

/** VA -> file offset through the PT_LOAD program headers (ELF32 LE). */
function segments() {
  const phoff = elf.readUInt32LE(0x1c);
  const phentsize = elf.readUInt16LE(0x2a);
  const phnum = elf.readUInt16LE(0x2c);
  const out = [];
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phentsize;
    if (elf.readUInt32LE(o) === 1) out.push({ off: elf.readUInt32LE(o + 4), va: elf.readUInt32LE(o + 8), size: elf.readUInt32LE(o + 16) });
  }
  return out;
}
const SEGS = segments();
function bytesAt(va, n) {
  const s = SEGS.find((g) => va >= g.va && va + n <= g.va + g.size);
  assert.ok(s, `VA 0x${va.toString(16)} is outside the loaded segments`);
  return elf.subarray(s.off + va - s.va, s.off + va - s.va + n);
}
const word = (va) => Buffer.from(bytesAt(va, 4)).readUInt32LE(0);

/** [address, ARM word, symbol, what the word pins] */
const PINS = [
  [0xb4298, 0xe351000c, 'MiniMap::onReleasedComponent', 'cmp r1,#0xc: only the close button answers'],
  [0xb42e4, 0xe3a0200e, 'MiniMap::onReleasedComponent', 'mov r2,#0xe: close motion of the sheet'],
  [0xb42f4, 0xe3a01e65, 'MiniMap::onReleasedComponent', 'mov r1,#0x650 (+2 = sound 0x652)'],
  [0xb423c, 0xe3a00003, 'MiniMap::UI_OnSpriteEndFrame', 'mov r0,#3 (ReturnFrame)'],
  [0xb4240, 0xe3a01002, 'MiniMap::UI_OnSpriteEndFrame', 'mov r1,#2'],
  [0xb48b0, 0xe3a0200d, 'MiniMap::Init', 'mov r2,#0xd: open motion of the sheet'],
  [0xb4658, 0xe3a014ff, 'MiniMap::PreRender', 'mov r1,#0xff000000'],
  [0xb4708, 0xe3a0c0f0, 'MiniMap::PreRender', 'mov ip,#0xf0'],
  [0xb4728, 0xe3a03d05, 'MiniMap::PreRender', 'mov r3,#0x140'],
  [0xb43fc, 0xe2833005, 'MiniMap::PostRender', 'add r3,r3,#5: room name x = w/2 + 5'],
  [0xb441c, 0xe24bb050, 'MiniMap::PostRender', 'sub fp,fp,#0x50: room name y'],
  [0xb4480, 0xe2433062, 'MiniMap::PostRender', 'sub r3,r3,#0x62: goal title x'],
  [0xb44a0, 0xe28bb048, 'MiniMap::PostRender', 'add fp,fp,#0x48: goal title y'],
  [0xb451c, 0xe2899059, 'MiniMap::PostRender', 'add sb,sb,#0x59: goal text y'],
  [0xb45c8, 0xe3730001, 'MiniMap::PostRender', 'cmn r3,#1: marker (-1, -1) is not drawn'],
  [0xb45f0, 0xe3a04004, 'MiniMap::PostRender', 'mov r4,#4: marker blend mode'],
  [0xcc914, 0xe3a00005, 'Timeline::Init', 'mov r0,#5: five tab bytes'],
  [0xcc9b4, 0xe3a01021, 'Timeline::Init', 'mov r1,#0x21: Menu rows'],
  [0xcc9ac, 0xe3a02005, 'Timeline::Init', 'mov r2,#5: Menu columns'],
  [0xcc9a8, 0xe3a030a5, 'Timeline::Init', 'mov r3,#0xa5: Menu entries'],
  [0xcc9c0, 0xe3a0101e, 'Timeline::Init', 'mov r1,#0x1e: Menu page'],
  [0xccab8, 0xe240200d, 'Timeline::Init', 'sub r2,r0,#0xd: page-down arrow moves up 13'],
  [0xcb824, 0xe2433006, 'Timeline::onReleasedComponent', 'sub r3,r3,#6: page up'],
  [0xcb968, 0xe2833006, 'Timeline::onReleasedComponent', 'add r3,r3,#6: page down'],
  [0xcb97c, 0xc3a0301b, 'Timeline::onReleasedComponent', 'movgt r3,#0x1b: last first-row'],
  [0xcb624, 0xe3560090, 'Timeline::UI_OnSpriteEndFrame', 'cmp r6,#0x90'],
  [0xcb49c, 0xe356000e, 'Timeline::UI_OnSpriteEndFrame', 'cmp r6,#0xe'],
  [0xcb4c0, 0xe3a0704a, 'Timeline::UI_OnSpriteEndFrame', 'mov r7,#0x4a: empty-cell component base'],
  [0xcc660, 0xe282204d, 'Timeline::PostRender', 'add r2,r2,#0x4d: room name y'],
  [0xcc66c, 0xe2411064, 'Timeline::PostRender', 'sub r1,r1,#0x64: room name x'],
  [0xcc6b4, 0xe282205d, 'Timeline::PostRender', 'add r2,r2,#0x5d: description y'],
  [0x512cc, 0xe2866cbe, 'Mission::onPressedComponent', 'add r6,r6,#0xbe00 (mask 0x9000be00: tabs, arrows, detail, back)'],
  [0x520b4, 0xe3530017, 'Mission::onReleasedComponent', 'cmp r3,#0x17: next page wraps past two pages'],
  [0x52b40, 0xe3500403, 'Mission::PostRender', 'cmp r0,#0x3000000: paper action 3'],
  [0x52bb4, 0xe2488056, 'Mission::PostRender', 'sub r8,r8,#0x56: tab label x'],
  [0x52bc0, 0xe286605a, 'Mission::PostRender', 'add r6,r6,#0x5a: tab label y'],
  [0x52688, 0xe3a030d8, 'Mission::CM_DrawAchievement', 'mov r3,#0xd8: gauge width 216'],
  [0x52664, 0xe3a02064, 'Mission::CM_DrawAchievement', 'mov r2,#0x64'],
  [0x52b80, 0xe28000cb, 'Mission::PostRender', 'add r0,r0,#0xcb: tab label text base'],
  [0x515ac, 0xe28000cc, 'Mission::CM_SetMissionInfo', 'add r0,r0,#0xcc: group label text base'],
  [0x52950, 0xe3a000c0, 'Mission::CM_DrawAchievement', 'mov r0,#0xc0: "Page" label'],
  [0x52350, 0xe3a01e66, 'Mission::onReleasedComponent', 'mov r1,#0x660 (+0xa = sound 0x66a)'],
  [0xd3bcc, 0xe3500402, 'ColEnd::PostRender', 'cmp r0,#0x2000000: paper action 2'],
  [0xd4250, 0xe3a01002, 'ColEnd::CE_TabInit', 'mov r1,#2: tab index of button 0xc'],
  [0xd4258, 0xe3a000c9, 'ColEnd::CE_TabInit', 'mov r0,#0xc9'],
  [0xd42fc, 0xe3a01000, 'ColEnd::CE_TabInit', 'mov r1,#0: tab index of button 0xa'],
  [0xd4308, 0xe3a000c7, 'ColEnd::CE_TabInit', 'mov r0,#0xc7'],
  [0xd42e4, 0xe3a01001, 'ColEnd::CE_TabInit', 'mov r1,#1: tab index of button 0xb'],
  [0xd42f0, 0xe3a000c8, 'ColEnd::CE_TabInit', 'mov r0,#0xc8'],
  [0xd4314, 0xe3a01003, 'ColEnd::CE_TabInit', 'mov r1,#3: tab index of button 9'],
  [0xd4320, 0xe3a000c6, 'ColEnd::CE_TabInit', 'mov r0,#0xc6'],
  [0xd3d00, 0xe3a0201e, 'ColEnd::CE_SetMissionInfo', 'mov r2,#0x1e: title buffer'],
  [0xd4768, 0xe3a0e008, 'ColEnd::onReleasedComponent', 'mov lr,#8: detail page id'],
];

test('instruction words of the four frames match the shipped binary', () => {
  for (const [va, w, sym, note] of PINS) assert.equal(word(va), w, `${sym} @0x${va.toString(16)} (${note})`);
});

test('the ports carry the constants those words encode', () => {
  assert.equal(MM_SND_CLOSE, 0x650 + 2); // MiniMap::onReleasedComponent @0xb42f4 / @0xb42f8
  assert.equal(MM_IMG_BASE, 0x88c); // MiniMap::LoadMiniMapImg @0xb41d8 (add r0,r1,#0x880 / add r0,r0,#0xc)
  assert.equal(TL_SND_CLOSE, 0x650 + 2); // Timeline::onReleasedComponent @0xcb928
  assert.equal(TL_SND_PAGE, 0x650 + 6); // @0xcb9b0
  assert.equal(MS_SND_CELL, 0x660 + 0xa); // Mission::onReleasedComponent @0x52350
  assert.equal(MS_TEXT_TAB, 0xcb); assert.equal(MS_TEXT_GROUP, 0xcc); assert.equal(MS_TEXT_PAGE, 0xc0);
  assert.deepEqual(CE_TAB_OF_COMP, { 9: 3, 0xa: 0, 0xb: 1, 0xc: 2 });
  assert.deepEqual(CE_TAB_TEXT, { 9: 0xc6, 0xa: 0xc7, 0xb: 0xc8, 0xc: 0xc9 });
});

test('the byte tables behind GOT-relative literals are the ports\' tables', () => {
  // Timeline: the five tab x offsets (GOT+0x4c0 -> 0xf2f44, s8) and the tab -> character bytes written by Init @0xcc91c-0xcc968
  assert.deepEqual([...bytesAt(0xf2f44, 5)].map((b) => (b > 127 ? b - 256 : b)), [...TL_TAB_X]);
  assert.deepEqual([1, 2, 0, 4, 6], [...TL_CHAR_OF_TAB]);
  // Mission / ColEnd: the action tables of the selected cell (@0xe4a90 / @0xe7d5c, indexed by the cell's action 0..5)
  assert.deepEqual([...bytesAt(0xe4a90, 6)], [...MS_PRESSED_ACTION]);
  assert.deepEqual([...bytesAt(0xe7d5c, 6)], [...CE_PRESSED_ACTION]);
});

/** Every B / BL target of the ARM code and every 32-bit data word that equals a function address (vtables, jump tables, function pointers). */
function referencedAddresses() {
  const targets = new Set();
  const text = SEGS[0];
  const code = elf.subarray(text.off, text.off + text.size);
  for (let i = 0; i + 4 <= code.length; i += 4) {
    const w = code.readUInt32LE(i);
    if (((w >>> 25) & 7) === 5) { // B / BL, any condition
      let imm = w & 0xffffff;
      if (imm & 0x800000) imm -= 0x1000000;
      targets.add(text.va + i + 8 + imm * 4);
    }
  }
  // the writable segment (.data.rel.ro vtables, .init_array, function pointers); the first segment holds .dynsym / exception tables, which list every function
  const words = new Set();
  const data = SEGS[1];
  for (let i = 0; i + 4 <= data.size; i += 4) words.add(elf.readUInt32LE(data.off + i) & ~1);
  return { targets, words };
}

test('the routines the ports do not carry have no caller in the binary (no B / BL, not in a vtable or data word)', () => {
  const { targets, words } = referencedAddresses();
  const DEAD = [
    [0xcba50, 'Timeline::TL_ReplaceComponent'], [0x519f4, 'Mission::CM_MoveCompotnent'], [0x52618, 'Mission::CM_MoveTab'],
    [0xd2dc8, 'ColEnd::CE_MovePage'], [0xd3ecc, 'ColEnd::CE_MoveCur'], [0xd2b88, 'ColEnd::CE_GetEnableEnding'],
  ];
  for (const [va, name] of DEAD) {
    assert.equal(targets.has(va), false, `${name} @0x${va.toString(16)} is a branch target`);
    assert.equal(words.has(va), false, `${name} @0x${va.toString(16)} is stored as a data word (vtable / table)`);
  }
  // control: routines that ARE called must show up (the scan finds BL targets and vtable slots)
  assert.equal(targets.has(0xcb2bc), true); // Timeline::TL_TimeSetPage
  assert.equal(words.has(0xcb658), true); // Timeline::onReleasedComponent (vtable slot +0x14)
});
