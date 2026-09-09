/** RoP4 options/sound screen + gauge strips df2186/df2187 + timer HUD — faithful pins.
 *
 * READ-ONLY job. Owns: this file + tests/fixtures/rop4-options-gauges-hud-faithful/.
 * Reads (never writes): .analysis/rop4/native/libroomofprey4.arm32, src/**,
 * tests/headless/**, public/assets4/**. No image is opened.
 * Full analysis: .analysis/rop4/spec-content/options-gauges-hud.md.
 *
 * PC+8 CONFIRMED: TitleFrame::SetState addls @0xccebc -> table base 0xccec4;
 * the addls+4 slot @0xccec0 is the OUT-OF-RANGE DEFAULT (-> shared epilogue
 * 0xccf84 `strb r6,[r4,#0x79]`), NOT case 0 (case 0 is slot 0xccec4 -> 0xcd028).
 * Same PC+8 law for Option::SetOptionFrame (base 0xbe94c) and
 * FileSystem::FS_Option_Setting (base 0x8ccdc).
 *
 * Loud pins (all GREEN today):
 *  - the level cell Option+0x90 (record +0x00, FS+0x12) wraps {0..4} and its
 *    selector-0 call falls into the FS_Option_Setting table DEFAULT (return):
 *    SM_SetBgmVolume/SM_SetEffectVolume have EXACTLY ONE caller each
 *    (binary-wide BL scan) and those read FS+0x13 / FS+0x14 — byte 0 is a
 *    painted, persisted, NEVER-HEARD cell. The port keeps it silent too.
 *  - BGM/SFX bytes double as the only gain: per-play SM_Set*Volume = byte*20
 *    -> b mdaClipSetVolume @0xd90f0. Preview SFX 1682 on 0->1 (UI bool=0 only).
 *  - gauge strips = achievement-bar tiling (Mission/Keyword/ColEnd), fill tile
 *    df2186 at component-8 anchor (+0xa/+0x1f), tail cap df2187 — STAGED and WIRED:
 *    notebook.js (keyword, port site of wrapper BL @0xa6b68) and collection.js (colend,
 *    per-tab + tep_all, port site of BL @0xd3be8) plan the bar from their own counts;
 *    Mission stays FAIL-CLOSED by name (cell +0x92 unmodelled). Moving back means:
 *    renderer orphaned again, bars empty (pins in the gauge test below).
 *  - timed chapters: NO visible clock in the native (finding, scan-proven).
 *    Timed SELECTS: DrawSTimer @0x85a3c paints digits from record 0x848 anchored
 *    on the LIVE display struct [mgr,#0x98] (device-derived — never bake). The
 *    port countdown is the choice box's own (src/game/rop4/select4.js over the
 *    clock model of src/render/rop4/select-timer.js: MM:SS.CC, paused until the
 *    first highlighted bar, which is answered when the clock runs out). df2120_0 is STAGED
 *    (CG group). Moving back means: the countdown model/digits reverted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROP4_OPTION_BYTES, ROP4_OPTION_ROWS, ROP4_MENUFRAME_ENTRIES,
  setRoP4OptionByte, toggleRoP4SoundOption,
} from '../src/game/rop4/titleflow.js';
import { ROP4_OPTION_DEFAULTS } from '../src/game/rop4/save4.js';
import { layoutRoP4Select } from '../src/render/rop4/dialogue.js';
import { stimerRead4, stimerFields4, stimerCells4 } from '../src/render/rop4/select-timer.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-options-gauges-hud-faithful', 'words.json'), 'utf8'));

const w = (hexAddr) => {
  const addr = typeof hexAddr === 'number' ? hexAddr : parseInt(hexAddr, 16);
  return BIN.readUInt32LE(addr);
};
const hex = (n) => `0x${n.toString(16)}`;
function branchTarget(at) {
  const word = w(at);
  assert.ok([0x0a, 0x0b].includes((word >> 24) & 0xf), `@${hex(at)} not a B/BL (${word.toString(16)})`);
  let imm = (word & 0x00ffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const isBL = (at) => ((w(at) >> 24) & 0xf) === 0x0b;
/** rotated-immediate operand of an immediate-form data-processing instruction. */
function dpImm(at) {
  const word = w(at);
  assert.equal((word >> 26) & 3, 0, `@${hex(at)} not bit27-26=00 (${word.toString(16)})`);
  assert.equal((word >> 25) & 1, 1, `@${hex(at)} not immediate-form I=1`);
  const rot4 = (word >> 8) & 0xf;
  const v = word & 0xff;
  return rot4 === 0 ? v : ((v >>> (2 * rot4)) | (v << (32 - 2 * rot4))) >>> 0;
}
function movImm(at) {
  assert.equal((w(at) >> 21) & 0xf, 0xd, `@${hex(at)} is not MOV (${w(at).toString(16)})`);
  return dpImm(at);
}
const addImm = (at) => {
  assert.equal((w(at) >> 21) & 0xf, 0x4, `@${hex(at)} is not ADD (${w(at).toString(16)})`);
  return w(at) & 0xfff;
};
const subWord = (at) => ((w(at) >> 21) & 0xf) === 0x2;
/** single-data-transfer offset: full imm12 (LDR/LDRB/STR/STRB, bits27-26=01)
 *  or split byte-offset (LDRSB/STRH family, bits27-26=00). */
function sdtImm(at) {
  const word = w(at);
  assert.equal(word >>> 28, 0xe, `@${hex(at)} not ALU-SDT top (${word.toString(16)})`);
  const fam = (word >> 26) & 3;
  assert.ok(fam === 1 || fam === 0, `@${hex(at)} not a single-data-transfer (${word.toString(16)})`);
  assert.equal((word >> 23) & 1, 1, `@${hex(at)} not U=+`);
  if (fam === 1) {
    assert.equal((word >> 24) & 1, 1, `@${hex(at)} not P=1`);
    assert.equal((word >> 25) & 1, 0, `@${hex(at)} not immediate-offset (I=1)`);
    return word & 0xfff;
  }
  assert.equal((word >> 24) & 1, 1, `@${hex(at)} not P=1 (h-family)`);
  return ((word >>> 4) & 0xf0) | (word & 0xf);
}
/** every BL site in the blob whose target is `target`. */
function blSitesTo(target) {
  const sites = [];
  for (let off = 0; off + 4 <= BIN.length; off += 4) {
    const word = BIN.readUInt32LE(off);
    if ((word & 0x0f000000) !== 0x0b000000) continue;
    let imm = (word & 0x00ffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    if (((off + 8 + imm) >>> 0) === target) sites.push(off);
  }
  return sites;
}

for (const [group, words] of Object.entries(FIX)) {
  test(`fixture intact: ${group}`, () => {
    for (const [addr, expected] of Object.entries(words)) {
      assert.equal(w(addr), parseInt(expected, 16), `word @${addr} drifted vs fixture`);
    }
  });
}

test('TitleFrame::SetState @0xcce84: PC+8 table, addls+4 is the DEFAULT not case 0', () => {
  assert.equal(w('0xcceb4'), 0xe2463001, 'sub r3,r6,#1 @0xcceb4 (states 1..23)');
  assert.equal(w('0xcceb8'), 0xe3530016, 'cmp r3,#0x16 @0xcceb8 -> 23 cases');
  assert.equal(w('0xccebc') & 0x0fbff000, 0x008ff000, 'addls pc,pc,r3,lsl #2 @0xccebc');
  assert.equal(branchTarget(0xccebc + 4), 0xccf84, 'slot addls+4 @0xccec0 = OUT-OF-RANGE DEFAULT -> 0xccf84');
  assert.equal(branchTarget(0xccebc + 8), 0xcd028, 'PC+8 base 0xccec4 = case 0 -> 0xcd028 (NOT the default)');
  assert.equal(w('0xccf84'), 0xe5c46079, 'epilogue strb r6,[r4,#0x79] @0xccf84 stores the RAW state (the default stores it too)');
});

test('options screen is MenuFrame entry 2 -> frame (2,27) 15_OPTION (not a TitleFrame state)', () => {
  const entry = ROP4_MENUFRAME_ENTRIES.find((e) => e.role === 'options');
  assert.equal(entry.frame, 2, 'port maps options to frame 2 (native MenuFrame arm @0xac150)');
  assert.equal(entry.sub, 27, 'sub 27 = Option class (ctor @0xbff30)');
  assert.equal(ROP4_OPTION_ROWS[0].comp, 'opt_01_sound');
});

test('SetOptionFrame sub-page table is PC+8: base 0xbe94c, default slot @0xbe948 != case 0', () => {
  assert.equal(w('0xbe940'), 0xe3560007, 'cmp r6,#7 @0xbe940 (8 sub-pages)');
  assert.equal(w('0xbe944') & 0x0fbff000, 0x008ff000, 'addls pc,pc,r6,lsl #2 @0xbe944');
  assert.equal(branchTarget(0xbe944 + 4), 0xbea18, 'DEFAULT slot (addls+4) @0xbe948 -> 0xbea18');
  assert.equal(branchTarget(0xbe944 + 8), 0xbea78, 'PC+8 base 0xbe94c = case 0 -> 0xbea78');
  assert.equal(movImm(0xbea00), 0x9f, 'footer text-id 0x9f @0xbea00 (sound page strings)');
  assert.equal(sdtImm(0xbea04), 0x8c, 'strh -> Option+0x8c @0xbea04');
  assert.equal(movImm(0xbea08), 0xaa, 'footer text-id 0xaa @0xbea08');
  assert.equal(sdtImm(0xbea0c), 0x8e, 'strh -> Option+0x8e @0xbea0c');
});

test('FS_Option_Setting @0x8cc94: 8-case PC+8 table; selector 0 (level byte) hits the DEFAULT (silent)', () => {
  assert.equal(w('0x8ccc0'), 0xe2422001, 'sub r2,r2,#1 @0x8ccc0 (selector = option idx)');
  assert.equal(w('0x8ccd0'), 0xe3520007, 'cmp r2,#7 @0x8ccd0 (8 cases)');
  assert.equal(w('0x8ccd4') & 0x0fbff000, 0x008ff000, 'addls @0x8ccd4 -> PC+8 base 0x8ccdc');
  assert.equal(branchTarget(0x8ccd4 + 4), 0x8cd0c, 'default slot @0x8ccd8 -> 0x8cd0c (return) — selector 0 (volume) lands HERE');
  assert.equal(branchTarget(0x8ccd4 + 8), 0x8ccfc, 'case 0 (selector 1 = BGM) -> 0x8ccfc');
  assert.equal(branchTarget(0x8ccf4), 0x8cd18, 'selector 7 (LCD) arm @0x8cd18');
  assert.equal(branchTarget(0x8ccf8), 0x8cd5c, 'selector 8 (speed_point) arm @0x8cd5c');
  assert.equal(branchTarget(0x8cd2c), 0x8cc7c, 'LCD arm tail b FS_Option_Lcd_Setting @0x8cd2c');
  assert.equal(branchTarget(0x8cd58), 0xc969c, 'vibrate arm tail b SoundMgr::Vibrate @0x8cd58');
  assert.equal(movImm(0x8cd44), 500, 'mov r1,#0x1f4 @0x8cd44 = 500 ms vibration preview');
  assert.equal(w('0x8cd60'), 0xe3520004, 'cmp r2,#4 @0x8cd60 (speed_point gate 0..4)');
  assert.equal(branchTarget(0x8cd74), 0x6215c, 'speed_point >4 fallback b SDKConfig::setMaxFPS @0x8cd74');
  assert.equal(branchTarget(0x8cd8c), 0x6215c, 'speed_point <=4 halfword-table b setMaxFPS @0x8cd8c');
  assert.equal(movImm(0x8cd94), 0x690, 'mov r1,#0x690 @0x8cd94');
  assert.equal(addImm(0x8cd98), 2, 'add r1,r1,#2 @0x8cd98');
  assert.equal(0x690 + 2, 1682, '=> preview SFX id 0x692 = 1682');
  assert.equal(branchTarget(0x8cdb4), 0xc9574, 'b SoundMgr::PlaySound @0x8cdb4');
});

test('level cell Option+0x90 / FS+0x12: wraps {0..4}; selector-0 call -> table DEFAULT; NO audio reader exists', () => {
  assert.equal(sdtImm(0xbf0ac), 0x90, 'ldrsb [r5,#0x90] @0xbf0ac (increment site)');
  assert.equal(dpImm(0xbf0b4), 0x3000000, 'cmp r2,#0x3000000 (=3<<24, signed-byte view of the level) @0xbf0b4 — wrap at 4');
  assert.equal(dpImm(0xbf400), 0, 'cmp r2,#0 @0xbf400 (decrement wrap at 0)');
  assert.equal(movImm(0xbf408), 4, 'movle r2,#4 @0xbf408');
  assert.equal(w('0xbf0e8'), 0xe3a01000, 'mov r1,#0 @0xbf0e8 (bool = 0 on the level path)');
  assert.equal(w('0xbf0ec'), 0xe1a02001, 'mov r2,r1 (=0) @0xbf0ec — SELECTOR 0 -> table DEFAULT');
  assert.equal(branchTarget(0xbf0f8), 0x8cc94, 'bl FS_Option_Setting @0xbf0f8 (level call)');
  assert.equal(sdtImm(0xbf0f4), 0x90, 'ldrsb r3,[r5,#0x90] @0xbf0f4 carries the new level');
  assert.equal(w('0xbf3e8'), 0xe1a02008, 'BGM selector = r8 @0xbf3e8 — sound sub-page cell gated ==1 (@0xbf080-84 cmp r8,#1)');
  assert.equal(sdtImm(0xbf3e0), 0x91, 'BGM mirror write Option+0x91 @0xbf3e0');
  assert.equal(branchTarget(0xbf3ec), 0x8cc94, 'BGM toggle -> bl FS_Option_Setting @0xbf3ec');
  assert.equal(w('0xbf458'), 0xe3a01000, 'SFX bool literal r1=0 @0xbf458 (UI live path)');
  assert.equal(sdtImm(0xbf468), 0x92, 'SFX mirror write Option+0x92 @0xbf468');
  assert.equal(w('0xbf470'), 0xe3a02002, 'SFX selector literal #2 @0xbf470');
  assert.equal(branchTarget(0xbf474), 0x8cc94, 'SFX toggle -> bl FS_Option_Setting @0xbf474');
  assert.equal(w('0xbefc8'), 0xe3a02003, 'vibration selector literal #3 @0xbefc8');
  assert.equal(sdtImm(0xbefac), 0x93, 'vibration mirror Option+0x93 @0xbefac');
  // Binary-wide BL scan: SM_SetBgmVolume / SM_SetEffectVolume have EXACTLY ONE
  // caller each, and both read FS+0x13 / FS+0x14 — never the level byte FS+0x12.
  assert.deepEqual(blSitesTo(0xc9368), [0xc94f0], 'SM_SetBgmVolume sole caller = bl @0xc94f0 (SM_PlayBgmSound)');
  assert.deepEqual(blSitesTo(0xc9350), [0xc9478], 'SM_SetEffectVolume sole caller = bl @0xc9478 (SM_PlayEffSound)');
  assert.equal(sdtImm(0xc94c8), 0x13, 'SM_PlayBgmSound gate reads FS+0x13 (BGM byte) @0xc94c8 — not +0x12');
  assert.equal(sdtImm(0xc9464), 0x14, 'SM_PlayEffSound reads FS+0x14 (SFX byte) @0xc9464 — not +0x12');
  assert.equal(movImm(0xc9374), 20, 'SM_SetBgmVolume mov r3,#0x14 @0xc9374');
  assert.equal(w('0xc9378'), 0xe0010193, 'mul r1,r3,r1 @0xc9378 — byte*20');
  assert.equal(branchTarget(0xc937c), 0xd90f0, 'b mdaClipSetVolume @0xc937c (JNI-terminating scale)');
  assert.equal(movImm(0xc935c), 20, 'SM_SetEffectVolume #20 @0xc935c');
  assert.equal(branchTarget(0xc9364), 0xd90f0, 'b mdaClipSetVolume @0xc9364');
});

test('persistence: mirror +0x90+i -> FS+0x12+i (11 B) -> record via OptionDataSave/SaveOptionData; defaults pinned', () => {
  assert.equal(sdtImm(0xbe734), 0x90, 'OptionDataSave ldrsb mirror +0x90 @0xbe734');
  assert.equal(sdtImm(0xbe738), 0xcc, 'FileSystem = [r6,#0xcc] @0xbe738');
  assert.equal(branchTarget(0xbe744), 0x8ce1c, 'bl FS_OptSetValue @0xbe744');
  assert.equal(branchTarget(0xbe760), 0x8e398, 'b FS_SaveOptionData @0xbe760');
  assert.equal(w('0x8e3f0'), 0xe2851012, 'add r1,r5,#0x12 @0x8e3f0 (11-byte run from FS+0x12)');
  assert.equal(movImm(0x8e3f4), 11, 'mov r2,#0xb @0x8e3f4 (record width 11)');
  assert.equal(movImm(0x8e468), 2, 'FS_OptSetFirstValue default #2 @0x8e468');
  assert.equal(sdtImm(0x8e48c), 0x12, 'default level -> FS+0x12 @0x8e48c');
  assert.equal(movImm(0x8e460), 1, 'default #1 @0x8e460');
  assert.equal(sdtImm(0x8e470), 0x13, 'default -> FS+0x13 @0x8e470');
  assert.equal(sdtImm(0x8e490), 0x19, 'LCD byte -> FS+0x19 @0x8e490 (default 0)');
  assert.equal(sdtImm(0x8e494), 0x1a, 'speed_point -> FS+0x1a @0x8e494 (default 2)');
  assert.equal(branchTarget(0x8e4e8), 0x8e398, 'defaults save tail @0x8e4e8');
  assert.equal(sdtImm(0x8cdec), 0x12, 'All_Setting ldrsb [r5,#0x12] @0x8cdec');
  assert.equal(branchTarget(0x8cdfc), 0x8cc94, 'bl FS_Option_Setting @0x8cdfc');
  assert.equal(w('0x8ce04'), 0xe352040b, 'cmp bound #0xb000000 (=11) @0x8ce04 — 11 bytes, and bool=1 makes ONLY selector 8 (setMaxFPS) live at boot');
  assert.deepEqual(ROP4_OPTION_DEFAULTS, [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], 'port defaults == native default immediates');
  assert.deepEqual(ROP4_OPTION_BYTES[0].range, [0, 4], 'port level gate {0..4} == native wrap constants');
  assert.equal(ROP4_OPTION_BYTES[0].live, null, 'port: no live path == native selector-0 default-return arm');
});

test('Option::PostRender popup anchor is DEVICE-DERIVED from the live halves (never bake)', () => {
  assert.equal(sdtImm(0xbf8a0), 0x20, 'ldr r1,[graphics,#0x20] @0xbf8a0 (live W)');
  assert.equal(w('0xbf8ac'), 0xe1a010c1, 'asr #1 @0xbf8ac -> W/2');
  assert.equal(w('0xbf8b0') & 0xfff, 0x65, 'sub #0x65 @0xbf8b0 -> x = W/2 - 101 (FORMULA, not 199)');
  assert.equal(sdtImm(0xbf8bc), 0x24, 'ldr sb,[graphics,#0x24] @0xbf8bc (live H)');
  assert.equal(w('0xbf8dc') & 0xfff, 0x34, 'add #0x34 @0xbf8dc -> y = H/2 + 52 (FORMULA, not 172)');
  assert.equal(branchTarget(0xbf914), 0x7c6d8, 'bl EFont::DrawSDKString @0xbf914');
});

test('gauge strips df2186/df2187: achievement-bar TILING at the component-8 anchor (CONSTANT-RAM); STAGED + WIRED (Mission fail-closed by name)', () => {
  assert.equal(movImm(0x52d28), 0x880, 'CM_LoadGageImg mov r5,#0x880 @0x52d28');
  assert.equal(w('0x52d30') & 0xfff, 9, 'add #9 -> 0x889 df2185 TRACK @0x52d30');
  assert.equal(w('0x52d3c') & 0xfff, 10, 'add #0xa -> 0x88a df2186 FILL @0x52d3c');
  assert.equal(w('0x52d48') & 0xfff, 11, 'add #0xb -> 0x88b df2187 TAIL @0x52d48');
  for (const at of [0x52d34, 0x52d40, 0x52d4c]) assert.equal(branchTarget(at), 0x9ead8, `bl LoadGbm @${hex(at)}`);
  assert.equal(sdtImm(0x52d38), 0x84, 'track image -> cell +0x84 @0x52d38');
  assert.equal(sdtImm(0x52d44), 0x88, 'fill image -> cell +0x88 @0x52d44');
  assert.equal(sdtImm(0x52d50), 0x8c, 'tail image -> cell +0x8c @0x52d50');
  assert.equal(sdtImm(0x52660), 0x92, 'ldrsb [r0,#0x92] @0x52660 — achievement scalar (source cell)');
  assert.equal(movImm(0x52664), 100, 'scale #0x64 @0x52664');
  assert.equal(movImm(0x52688), 216, 'scale #0xd8 @0x52688 (0..216 px budget)');
  assert.equal(w('0x5267c'), 0xe0c30392, 'smull magic-divide #1 @0x5267c');
  assert.equal(w('0x52694'), 0xe0cbcb93, 'smull magic-divide #2 @0x52694');
  assert.equal(w(0x52b0c), 0x0009f478, 'magic pool slot @0x52b0c');
  assert.equal(w(0x52b10), 0xffff5838, 'magic pool slot @0x52b10');
  assert.equal(movImm(0x52700), 10, 'strip base r6=#0xa @0x52700');
  assert.equal(w('0x5276c'), 0xe2866001, 'add r6,r6,#1 @0x5276c — ONE PIXEL PER SEGMENT (tiling, not proportional width)');
  assert.equal(sdtImm(0x5271c), 0x88, 'blit r1 = fill tile [r4,#0x88] @0x5271c');
  assert.equal(sdtImm(0x527d4), 0x8c, 'tail cap [r4,#0x8c] @0x527d4');
  assert.equal(sdtImm(0x5278c), 0x84, 'track [r4,#0x84] @0x5278c');
  assert.equal(w('0x52750') & 0xfff, 0x1f, 'segment y = compY + 0x1f @0x52750');
  assert.equal(movImm(0x52754), 9, 'blit flag word 9 @0x52754');
  assert.equal(branchTarget(0x52764), 0x9e7a8, 'bl image blit @0x52764');
  assert.equal(w('0x52714'), 0xe1550009, 'cmp r5,sb (budget reached -> tail) @0x52714');
  assert.equal(w('0x49274'), 0xe92d4070, 'anchor = BaseFrame::UI_GetComponentPositionX @0x49274 (CONSTANT-RAM component pos — NOT the device halves)');
  assert.equal(w('0x49238'), 0xe92d4070, 'anchor = BaseFrame::UI_GetComponentPositionY @0x49238');
  for (const at of [0xa6418, 0xa64d0]) assert.ok([0xb8, 0xbc].includes(w(at) & 0xfff), `Keyword image cell @${hex(at)}`);
  for (const at of [0xd36c8, 0xd3780]) assert.ok([0x90, 0x94].includes(w(at) & 0xfff), `ColEnd image cell @${hex(at)}`);
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2185_0.json')), true, 'neighbour track df2185 IS staged');
  // STAGED: df2186_0 and df2187_0 staged byte-exact via scripts/rop4-stage.mjs.
  // Moving back means: unstaged defect (df2186_0 / df2187_0 absent) restored, leaving achievement bars empty.
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2186_0.json')), true, 'df2186_0 (fill tile, 32 B raw, 1x12/4) STAGED');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2187_0.json')), true, 'df2187_0 (tail cap, 44 B raw, 1x12/4) STAGED');
  // WIRED (was: "renderer built, no frame calls it"): the frame renderers now plan the bar
  // at the native wrapper BL sites — notebook.js keyword frame @0xa6b68 (its own summary
  // sweep / 200), collection.js colend frame @0xd3be8 (per-tab CE_GetAttainmentCnt pairs +
  // tep_all view). Mission stays fail-closed by name (no 9_COLLEC_MISS renderer, cell +0x92
  // open-count unmodelled). Moving back means: the renderer is orphaned again and the bars
  // are empty again; these three asserts fail first.
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'notebook.js'), 'utf8'),
    /planAchievementBarForFrame\('keyword'/, 'keyword frame wired to the achievement renderer (move back = orphaned renderer)');
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'collection.js'), 'utf8'),
    /planAchievementBarForFrame\('colend'/, 'colend frame wired to the achievement renderer (move back = orphaned renderer)');
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'achievement.js'), 'utf8'),
    /Mission frame state source \(cell \+0x92 @0x52660\) is unmodelled in the port \(fail closed\)/, 'mission still fails closed by name (move back = guessed scalar)');
  // Paint proof lives in tests/rop4-gauges-wired.test.js (tiled columns ==
  // calculateAchievementBudget at (compX+0xa, compY+0x1f), tail cap last, blank frames score 0).
});

test('timer HUD: CHAPTERS have no visible clock (native, scan-proven); SELECTS paint via DrawSTimer; port countdown BUILT (green)', () => {
  assert(isBL(0x875c8), 'SetSelect site is a bl');
  assert.equal(branchTarget(0x875c8), 0x80488, 'SetSelect bl STimerOn @0x875c8');
  assert.equal(w('0x8048c'), 0xe5801734, 'limit -> [evm,#0x734] @0x8048c');
  assert.equal(branchTarget(0x80498), 0x97f68, 'clock thunk bl @0x80498 (the op29 row\'s @0x97f68 — currentTime)');
  assert.equal(w('0x804a0'), 0xe5840738, 'now -> [evm,#0x738] @0x804a0');
  assert.equal(w('0x804a4'), 0xe5c45741, 'pause flag -> [evm,#0x741] @0x804a4');
  assert.equal(w('0x804a8'), 0xe584173c, 'base 0 -> [evm,#0x73c] @0x804a8');
  assert.equal(movImm(0x804c8), 0x840, 'digit strip id #0x840 @0x804c8');
  assert.equal(addImm(0x804d0), 8, 'add #8 -> 0x848 = df2120 @0x804d0 (the digits image)');
  assert.equal(branchTarget(0x804d8), 0x9ea64, 'b merger LoadGbm @0x804d8 -> [evm,#0x744]');
  assert.equal(sdtImm(0x85a54), 0x740, 'enable byte [evm,#0x740] @0x85a54');
  assert.equal(sdtImm(0x85a6c), 0x734, 'remaining uses [734] @0x85a6c (+[738]-[73c]-now, @0x85b44-0x85b68)');
  assert.equal(branchTarget(0x85b44), 0x97f68, 'clock read #1 bl @0x85b44');
  assert.equal(branchTarget(0x85b58), 0x97f68, 'clock read #2 bl @0x85b58');
  assert.equal(sdtImm(0x85b7c), 0x98, 'DISPLAY struct [mgr,#0x98] @0x85b7c — DEVICE-DERIVED halves, never bake');
  assert.equal(w('0x85b80'), 0xe5941744, 'digit image [evm,#0x744] @0x85b80');
  assert.equal(w('0x85b90') & 0xfff, 0x1c, 'anchor x = disp.h0 - 0x1c + disp.h1/2 @0x85b90 (FORMULA)');
  assert.equal(w('0x85b98') & 0xfff, 0x13, 'anchor y = disp.h2 + 0x13 @0x85b98 (FORMULA)');
  assert.equal(branchTarget(0x85bc4), 0x9ad80, 'bl getGbm @0x85bc4 (digits from the df2120 strip)');
  assert.deepEqual(blSitesTo(0x85a3c), [0x85fc0], 'DrawSTimer sole caller = bl @0x85fc0 inside EventMgr::DrawSelect — once per frame while a select is open');
  assert.deepEqual(blSitesTo(0x80488), [0x875c8, 0x876f0], 'STimerOn armed ONLY from SetSelect (select popups) — timed CHAPTERS (op29/InsTimer) keep NO visible clock: that is the finding');
  // PORT side: the countdown is the choice box's own (src/game/rop4/select4.js drawSTimer over the clock model of
  // src/render/rop4/select-timer.js; DrawSTimer's only caller is DrawSelect, bl @0x85fc0). The page-side select layout carries no
  // countdown (P4-C31), only the seconds.
  const staticLayout = layoutRoP4Select({ opcode: 105, options: ['a', 'b'], timerSec: 7 }, 'select');
  assert.deepEqual({ ...staticLayout.timer }, { sec: 7, timed: true, expiry: 'answers-highlighted' }, 'the page-side layout carries the seconds and the expiry rule only');
  assert.equal(Object.keys(staticLayout.timer).join(','), 'sec,timed,expiry', 'no countdown on the page-side layout');
  // a 10 s clock 3 s after the first highlight reads 00:07.00 at d2-0x1c+(d6>>1) / d4+0x13 of the live view struct (never baked)
  const cells = stimerCells4(stimerFields4(stimerRead4({ limit: 10000, base: 1000, acc: 0, paused: 0 }, 4000), 10000), { s2: 0, s4: 0, s6: 400 });
  assert.deepEqual(cells.map((c) => c.col), [0, 0, 10, 0, 7, 11, 0, 0], 'MM:SS.CC = 00:07.00');
  assert.equal(cells[0].x, (400 >> 1) - 0x1c, 'anchor x = d2-0x1c+(d6>>1) on the live half');
  assert.equal(cells[0].y, 0x13, 'anchor y = d4+0x13');
  // A timed CHAPTER (op29/InsTimer) is NOT this path: STimerOn has no clock
  // thunk there, so no countdown exists for it — the finding, scan-proven.
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'boot.js'), 'utf8');
  assert.match(bootSrc, /timerSec: session\.select\.timerSec/, 'the boot host passes timerSec through to the select layout (arm input for the countdown)');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8').split('\n').slice(17796).join('\n');
  // [tick-fix] WIRED (was: "startRoP4 has no countdown paint yet"): audit H2
  // (timer-hud) hooked the per-frame seam - paintRoP4TimerHud (the stopwatch
  // HUD) rides every rop4 frame from startRoP4; the select countdown is drawn
  // by the choice box (select4.js). Moving back means: the stopwatch is
  // orphaned again (built, never painted) - this assert fails first.
  assert.match(appSrc, /paintRoP4TimerHud\(/, 'startRoP4 paints the timer HUD per frame (audit H2 timer-hud hook; move back = orphaned countdown model)');
});

test('options screen BUILT (was: NO options/sound screen — defect pinned green) — 15_OPTION paint + tap state over the byte adapter', () => {
  // MOVE FORWARD (options job): the screen exists. Moving BACK means: the two
  // files orphan again / the title row 2 placeholder returns, and this pin plus
  // the paint/tap proofs in tests/rop4-options-screen-built.test.js all fail.
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'render', 'rop4', 'options.js')), true, 'the Option frame (2,27) paint plan exists (ctor @0xbff30, uiScene 15_OPTION, rows at the blob scene-15 cells, popup anchor live)');
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'ui', 'rop4', 'options.js')), true, 'tap -> byte -> FS_Option_Setting arm state exists (toggle comps 8/11/12/14/19/20/0x16/0x1b)');
  const renderFiles = fs.readdirSync(path.join(ROOT, 'src', 'render', 'rop4')).map((f) => fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', f), 'utf8')).join('\n')
    + fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.equal(/15_OPTION|opt_0\d/.test(renderFiles), true, 'the 15_OPTION scene lives in the render/app layer (was the ABSENT defect; the mount paints row 2 as the options screen, no longer a placeholder)');
  const boot = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'boot.js'), 'utf8');
  assert.match(boot, /toggleSoundOption/, 'the byte adapter survives UNDERNEATH the screen (persistence lane unchanged — the screen taps through it)');
  assert.equal(/setVolume|setSoundLevel/.test(boot), false, 'still NO volume API on the rop4 host — selector 0 is dead natively (sole-caller scan @0xc94f0/@0xc9478): the screen paints + persists the level byte and applies nothing');
  const audioHost = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'audio-host.js'), 'utf8');
  // [rop4-parity-audio] The earlier claim ("native byte*20 terminates in JNI; no guest curve to port") is refuted: the APK's
  // AudioBridge.volume clamps 0..100 and outputGain returns AUDIO_ON_GAIN_PERCENT (manifest = 100) / 100f for any non-zero
  // level, 0 for zero (tests/rop4-parity-audio.test.js pins the dex words + the manifest value). The player therefore sets
  // `.volume` from the descriptor's `gain` (rop4OptionGain: 1.0 for an on-byte, 0 for a zero / negative signed byte) — exactly
  // two assignments (BGM + SFX), never the packs 1-3 level grammar.
  assert.equal((audioHost.match(/\.volume\s*=/g) ?? []).length, 2, 'the player assigns .volume only from descriptor.gain (BGM + SFX)');
  assert.match(audioHost, /Number\.isFinite\(descriptor\.gain\) \? descriptor\.gain : 1/, '.volume is the descriptor gain');
  assert.match(audioHost, /gain kept full/, 'documented call: every on-byte plays at full gain (AUDIO_ON_GAIN_PERCENT = 100)');
});

test('port gates match the native wraps; preview 1682 has NO port counterpart (defect, green)', () => {
  const row = [...ROP4_OPTION_DEFAULTS];
  assert.equal(setRoP4OptionByte(row, 0, 4)[0], 4, 'level max 4 accepted');
  assert.throws(() => setRoP4OptionByte(row, 0, 5), /outside native range 0\.\.4/, 'level 5 rejected — matches native cmp #3<<24 / movle #4 wraps');
  assert.equal(toggleRoP4SoundOption(row, 'bgm')[1], 0, 'BGM invert-over-{0,1} matches rsbs/movlo @0xbf3d8');
  assert.equal(toggleRoP4SoundOption(toggleRoP4SoundOption(row, 'sfx'), 'sfx')[2], row[2], 'SFX double-flip identity');
  assert.equal(/1682|preview/.test(fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'boot.js'), 'utf8')), false, 'defect: native flips to 1 play preview SFX 1682 (arm @0x8cd90); toggleRoP4SoundOption is silent — fix means: fire 1682 through the audio host on 0->1');
});

test('phone-case blindness: named, not fixed (READ-ONLY)', () => {
  const opts = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-audio-options.mjs'), 'utf8');
  assert.equal(/0x8cc94|FS_Option_Setting|1682|0x692/.test(opts), false, 'rop4-audio-options names no native routine and never exercises the level cell — blind to the selector-0 silence + the missing preview');
  assert.match(opts, /setOptions\(\[2, 0, 0, /, 'it writes bytes through the host — no screen, no taps');
  const cases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-cases.mjs'), 'utf8');
  assert.match(cases, /rop4-select-timer-no-auto-answer/, 'the select-timer case exists');
  // The chapter-countdown case now reads the canvas where the HUD frame paints the stopwatch digits (GameData::DrawTimer @0x92214, the df2120
  // clips): lit pixels + a pixel hash that must change as the live clock runs. That closes the old blindness to the PAINT of the chapter
  // timer; the select-timer countdown (DrawSTimer, df2120 strip on a parked select) still has no painted-pixel assertion in the cases.
  assert.ok(/df2120/.test(cases) && /REGION = \{ x: 150, y: 0, w: 70, h: 22 \}/.test(cases) && /lit > 20/.test(cases), 'the chapter-countdown case asserts the PAINTED digits (lit pixels in the digit strip region)');
  assert.match(cases, /r\.hash !== firstHud\.hash && r\.remain < firstHud\.remain/, 'the painted digits must change as the clock runs');
  assert.equal(/getGbm|DrawSTimer[^\n]*lit >/i.test(cases), false, 'still no painted-pixel assertion on the select countdown (DrawSTimer)');
  assert.equal(/2186|2187|achievement gauge|CE_DrawAchievement/i.test(cases), false, 'cases are blind to the achievement gauges entirely');
});
