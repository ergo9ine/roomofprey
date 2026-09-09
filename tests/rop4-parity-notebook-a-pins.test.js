/** Pack-4 native pins of the Keyword / ProfileBase / CollectDetail frames: the instruction words, byte tables and strings of
 *  libroomofprey4.arm32 (text file offset == address) the port's constants and branches are derived from. The frames themselves are
 *  replayed frame by frame against the ARM code (tests/rop4-parity-notebook-{keyword,profile,detail}.test.js); this file pins WHICH words
 *  those replays and the module constants rest on, so a re-derivation from a different binary fails loudly. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { KW_SND_BACK, KW_SND_TAP, KW_SND_CELL, KW_GAUGE_IMG } from '../src/ui/rop4/frames/keyword.js';
import { PF_PORTRAIT_A, PF_PORTRAIT_B } from '../src/ui/rop4/frames/profilebase.js';
import { CD_PICTURE_BASE } from '../src/ui/rop4/frames/collectdetail.js';

const ELF = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const bin = fs.readFileSync(ELF);
const word = (a) => bin.readUInt32LE(a);
const cstr = (a) => { let e = a; while (bin[e] !== 0) e += 1; return bin.toString('latin1', a, e); };

const WORDS = [
  // Keyword
  [0xa5b3c, 0xe3530019, 'Keyword::onReleasedComponent cmp r3,#0x19: components 4..29 take the jump table'],
  [0xa5314, 0xe2860001, 'Keyword::KW_SetKeyInfo (found arm) add r0,r6,#1: the number of the selected keyword is idx + 1'],
  [0xa5164, 0xe3a03001, 'Keyword::KW_SetKeyInfo (not-found arm) mov r3,#1: the keyword counts as known'],
  [0xa5168, 0xe5c430c2, 'Keyword::KW_SetKeyInfo strb r3,[r4,#0xc2]'],
  [0xa5170, 0xe1a00006, 'Keyword::KW_SetKeyInfo (not-found arm) mov r0,r6: the number is idx, NOT idx + 1'],
  [0xa5a3c, 0xe3a02006, 'Keyword::KW_TabInit mov r2,#6: six cells per row (Menu::SetMenu(2, 6, n))'],
  [0xa63c4, 0xe3a03064, 'Keyword::KW_DrawAchievement mov r3,#0x64: percent of the gauge'],
  [0xa63d4, 0xe3a030d8, 'Keyword::KW_DrawAchievement mov r3,#0xd8: the bar is 216 columns wide'],
  [0xa6a74, 0xe2411056, 'Keyword::KW_DrawSelectKeyInfo sub r1,r1,#0x56: the number at W/2 - 0x56'],
  [0xa6a78, 0xe282205b, 'Keyword::KW_DrawSelectKeyInfo add r2,r2,#0x5b: ... at H/2 + 0x5b'],
  [0xa6a9c, 0xe2411045, 'Keyword::KW_DrawSelectKeyInfo sub r1,r1,#0x45: the subject at W/2 - 0x45'],
  [0xa6ae0, 0xe2866072, 'Keyword::KW_DrawSelectKeyInfo add r6,r6,#0x72: the room line right-aligned at W/2 + 0x72'],
  // CollectDetail
  [0x5415c, 0xe2466004, 'CollectDetail::onReleasedComponent sub r6,r6,#4: components 4..15'],
  [0x54160, 0xe356000b, 'CollectDetail::onReleasedComponent cmp r6,#0xb'],
  [0x543ec, 0xe28bb018, 'CollectDetail::PostRender add fp,fp,#0x18: the title line at W/2 + 0x18'],
  [0x543f0, 0xe249903e, 'CollectDetail::PostRender sub sb,sb,#0x3e: ... at H/2 - 0x3e'],
  [0x5446c, 0xe241104c, 'CollectDetail::PostRender sub r1,r1,#0x4c: the room line at W/2 - 0x4c'],
  [0x54470, 0xe242201b, 'CollectDetail::PostRender sub r2,r2,#0x1b: ... at H/2 - 0x1b'],
  [0x54508, 0xe3a000be, 'CollectDetail::PostRender mov r0,#0xbe: UM_changeHexColorAlpha(0xbe, 0), the dim of a zoomed picture'],
  [0x54548, 0xe2822019, 'CollectDetail::PostRender add r2,r2,#0x19: the zoomed picture at W/2 + 0x19'],
  [0x540cc, 0xe2850e21, 'CollectDetail::PD_LoadPicture add r0,r5,#0x210'],
  [0x540d0, 0xe2800003, 'CollectDetail::PD_LoadPicture add r0,r0,#3: GrpMgr::LoadGbm(idx + 0x213)'],
  // ProfileBase
  [0xc3bbc, 0xe3530012, 'ProfileBase::onReleasedComponent cmp r3,#0x12: components 5..23'],
  [0xc4740, 0xe3a02005, 'ProfileBase::Init mov r2,#5: five cells per row (Menu::SetMenu(2, 5, n))'],
  [0xc43a0, 0xe2811037, 'ProfileBase::PostRender add r1,r1,#0x37: the lines at W/2 + 0x37'],
  [0xc4364, 0xe2822014, 'ProfileBase::PostRender add r2,r2,#0x14: the title at H/2 + 0x14'],
  [0xc43a4, 0xe2822028, 'ProfileBase::PostRender add r2,r2,#0x28: the room at H/2 + 0x28'],
];

test('the instruction words the frames derive from', () => {
  for (const [addr, want, what] of WORDS) assert.equal(word(addr), want, `0x${addr.toString(16)}: ${what}`);
});

test('the cell highlight table of KW_PageComponentSet @0xe6c54 (action -> pressed / selected action)', () => {
  assert.deepEqual([...bin.subarray(0xe6c54, 0xe6c54 + 9)], [2, 3, 0, 0, 6, 7, 0, 0, 9]);
});

test('the format strings of the number lines', () => {
  assert.equal(cstr(0xe4a98), '%02d.');
  assert.equal(cstr(0xe4aa0), '%03d.');
  assert.equal(cstr(0xe7390), '%d');
  assert.equal(cstr(0xe6c60), '  %d');
});

test('the sound / image ids the modules carry', () => {
  // PlaySound(short 0x652 / 0x656 / 0x66a): `mov r1,#0x650 ; add r1,r1,#2 / #6 / #0x660 add #0xa`
  assert.equal(word(0xa5bf8), 0xe3a01e65); // mov r1,#0x650 @0xa5bf8
  assert.equal(word(0xa5c00), 0xe2811002); // add r1,r1,#2 -> 0x652 (close)
  assert.equal(word(0xa5c38), 0xe2811006); // add r1,r1,#6 -> 0x656 (tap)
  assert.equal(word(0xa60f8), 0xe281100a); // add r1,r1,#0xa after mov r1,#0x660 -> 0x66a (cell)
  assert.deepEqual([KW_SND_BACK, KW_SND_TAP, KW_SND_CELL], [0x652, 0x656, 0x66a]);
  // KW_LoadGageImg: GrpMgr::LoadGbm(0x880 + 9 / 0xa / 0xb)
  assert.equal(word(0xa6998), 0xe2850009);
  assert.equal(word(0xa69a4), 0xe285000a);
  assert.equal(word(0xa69b0), 0xe285000b);
  assert.deepEqual(KW_GAUGE_IMG, [0x889, 0x88a, 0x88b]);
  // PF_LoadCharProfileImg: LoadGbm(c + 0x850 + 0xa) and LoadGbm(c + 0x860 + 3)
  assert.equal(word(0xc40d0), 0xe2800e85); // add r0,r0,#0x850
  assert.equal(word(0xc40d4), 0xe280000a);
  assert.equal(word(0xc40f0), 0xe2800e86); // add r0,r0,#0x860
  assert.equal(word(0xc40f4), 0xe2800003);
  assert.equal(PF_PORTRAIT_A, 0x85a);
  assert.equal(PF_PORTRAIT_B, 0x863);
  assert.equal(CD_PICTURE_BASE, 0x213);
});
