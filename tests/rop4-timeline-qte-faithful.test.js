/** Pack 4 TIMELINE frame and QTE presentation faithful comparison tests.
 *
 * READ-ONLY job. Pack 4 is a C++ rebuild on integer asset ids, renders 400x240,
 * black 0x0000 is OPAQUE, reads its display halves LIVE (disp = [glob+0x98],
 * +0xa/+0xe at nativeInitDisplay @0xdbf34) — never bake a device-derived value.
 * Native binary: .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset).
 *
 * Surfaces covered:
 * 1. Timeline frame (id: 'timeline-frame')
 *    - Frame 14 reached via CreateFrame @0x97f88 (table @0x97fb4 = PC+8, case 14 @0x97fec -> @0x98538)
 *    - Ctor Timeline::Timeline @0xccba4 (156 bytes = 0x9c), Init @0xcc90c
 *    - 5-character tabs [1, 2, 0, 4, 6] unlocked via GameData::GetSwitchTimeCharOn @0x901fc ([gd+0x58+tab])
 *    - 33 rows per character in GameData + 0x16b8 + (row*5 + col)*2 (total 165 entries, 330 bytes = 0x14a)
 *    - ResetTimeLineData @0x90fc0 fills 165 words with 0xffff (-1, locked)
 *    - PostRender @0xcc59c -> TL_DrawTime @0xcbddc + TL_DrawName @0xcc1f0
 *    - Row layout: 5 visible rows per page at (display_W/2 - 92, 58/66), pitch 23px (0x17)
 *    - Selected event detail box at (display_W/2 - 100, display_H/2 + 77/93)
 *    - Touch: comp 11 (Up: -6 rows), comp 105 (Down: +6 rows, clamp 27), comp 41 (Back: hide + state 0xe), SFX 1622 / 1618
 *    - Port comparison: BUILT (model src/game/rop4/timeline4.js, paint
 *      src/render/rop4/timeline.js, touch src/ui/rop4/timeline.js, pins
 *      tests/rop4-timeline-wired.test.js; comp 10 live 'menu:timeline-open';
 *      app/vm/save mounts = DIFFs in .analysis/rop4/spec-content/timeline-build.md)
 *
 * 2. QTE presentation (id: 'qte-presentation')
 *    - op38 @0x8b6e4 fetches live display metrics [glob+0x98]+0xa/+0xc/+0xe/+0x10 -> QTE::QTE ctor @0xc5788
 *    - QTE::init @0xc55cc derives live screen anchor: (x * disp_scaleX)/32 + disp_origX, (y * disp_scaleY)/32 + disp_origY
 *    - Sprites: def 2180 (df2180_0), container 2174 (df2174_0, 33 children) via SP_LoadSpriteRes @0xcb094
 *    - Cards: 0x55 (WIN) / 0x56 (LOSE) in df2172_0
 *    - QTE::draw @0xc4a7c: 4 sprite layers via SP_DrawSprite_Res @0xca404, shake jitter via Random::getInt @0xd286c
 *    - Input window: QTE::keyPressed @0xc5068 (jump table @0xc5088 = PC+8, 8 mechanics -> 4 arms)
 *    - Keys: Touch 0x10 via Touch_Proc @0xc5154, directional (UP=8, DOWN=2, LEFT=4, RIGHT=1), numerals 0..9
 *    - Verdict selection: getProcEvtNum @0xc49d0: [+0x6e]!=0 -> da (+0x5b), [+0x6e]==0 -> db (+0x5c)
 *    - FreeQTE @0x8482c: latch [+0xba]:=0 and [+0xbc]:=0 cleared before CheckAndDoEvent @0x8ad98 dispatch
 *    - Port comparison: ABSENT-PAINT (vm-rop4.js models verdict in resolveQte, but paints zero QTE elements)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CHARMENU_FAIL_CLOSED_ROP4 } from '../src/render/rop4/charactermenu.js';
import { ROP4_FRAME_CLASSES } from '../src/game/rop4/titleflow.js';
import { SELECT_MENU_ROP4 } from '../src/render/rop4/controls.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { ROP4_FUNCTION_ROUTES } from '../src/game/rop4/vm-rop4.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => P4BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* -------------------------------------------------------------------------
 * 1. Timeline Frame (id: 'timeline-frame')
 * ------------------------------------------------------------------------- */

test('timeline frame: CreateFrame @0x97f88 table dispatches frame 14 to Timeline ctor (PC+8)', () => {
  // CreateFrame jump table
  assert.equal(u32(0x97fa8), 0xe350001e, 'cmp r0,#0x1e @0x97fa8 (frames 0..30)');
  assert.equal(u32(0x97fac), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x97fac (table base 0x97fb4 = PC+8)');
  assert.equal(u32(0x97fb0), 0xea0001ee, 'fall-through slot @0x97fb0 (+4 is DEFAULT)');
  assert.equal(branchTarget(0x97fb0), 0x98770, 'DEFAULT -> @0x98770 (never case 0)');

  // Case 14 slot @0x97fec (0x97fb4 + 14*4) -> @0x98538
  assert.equal(branchTarget(0x97fec), 0x98538, 'case 14 slot @0x97fec -> @0x98538');
  assert.equal(u32(0x98540), 0xe3a0009c, 'mov r0,#0x9c @0x98540 (allocate 156 bytes for Timeline)');
  assert.equal(branchTarget(0x9854c), 0xccba4, 'bl #0xccba4 @0x9854c -> Timeline::Timeline (ctor)');
});

test('timeline frame: Timeline::Init @0xcc90c sets 5 character tabs and 33-row page model', () => {
  // 5-character array allocated at [r4+0x84]
  assert.equal(u32(0xcc914), 0xe3a00005, 'mov r0,#5 @0xcc914 (5 tabs)');
  assert.equal(u32(0xcc924), 0xe5c05000, 'strb r5,[r0] @0xcc924 (tab 0 = char 1)');
  assert.equal(u32(0xcc934), 0xe5c37001, 'strb r7,[r3,#1] @0xcc934 (tab 1 = char 2)');
  assert.equal(u32(0xcc944), 0xe5c36002, 'strb r6,[r3,#2] @0xcc944 (tab 2 = char 0)');
  assert.equal(u32(0xcc954), 0xe5c38003, 'strb r8,[r3,#3] @0xcc954 (tab 3 = char 4)');
  assert.equal(u32(0xcc968), 0xe5c2a004, 'strb sl,[r2,#4] @0xcc968 (tab 4 = char 6)');

  // List model initialization @0xab6d4: 33 rows (0x21), 5 visible (0x5), 165 total (0xa5)
  assert.equal(u32(0xcc9a8), 0xe3a030a5, 'mov r3,#0xa5 @0xcc9a8 (165 total entries = 33 * 5)');
  assert.equal(u32(0xcc9ac), 0xe3a02005, 'mov r2,#5 @0xcc9ac (5 visible rows per page)');
  assert.equal(u32(0xcc9b4), 0xe3a01021, 'mov r1,#0x21 @0xcc9b4 (33 rows per character)');

  // Direct merger load of df2127_0 (timeline art)
  assert.equal(u32(0xccae4), 0xe3a01d21, 'mov r1,#0x840 @0xccae4 (2112)');
  assert.equal(u32(0xccaec), 0xe281100f, 'add r1,r1,#0xf @0xccaec (2127 = df2127_0)');
  assert.equal(branchTarget(0xccaf4), 0x9ea64, 'b #0x9ea64 @0xccaf4 -> LoadGbmMerger');
});

test('timeline frame: GameData tab and row readers (gd+0x58 tabs, gd+0x16b8 165-word bank)', () => {
  // GameData::GetTimeLineCharIdx @0x9011c: tab 0..4 -> char [1, 2, 0, 4, 6]
  assert.equal(u32(0x9011c), 0xe3510000, 'cmp r1,#0 @0x9011c (tab 0)');
  assert.equal(u32(0x90120), 0x03a00001, 'moveq r0,#1 @0x90120 (-> char 1)');
  assert.equal(u32(0x90128), 0xe3510001, 'cmp r1,#1 @0x90128 (tab 1)');
  assert.equal(u32(0x9012c), 0x03a00002, 'moveq r0,#2 @0x9012c (-> char 2)');
  assert.equal(u32(0x90134), 0xe3510002, 'cmp r1,#2 @0x90134 (tab 2)');
  assert.equal(u32(0x90138), 0x03a00000, 'moveq r0,#0 @0x90138 (-> char 0)');
  assert.equal(u32(0x90140), 0xe3510003, 'cmp r1,#3 @0x90140 (tab 3)');
  assert.equal(u32(0x90144), 0x03a00004, 'moveq r0,#4 @0x90144 (-> char 4)');
  assert.equal(u32(0x90148), 0x13a00006, 'movne r0,#6 @0x90148 (tab 4 -> char 6)');

  // GameData::GetSwitchTimeCharOn @0x901fc: reads [gd+0x58+tabIdx]
  assert.equal(u32(0x901fc), 0xe20130ff, 'and r3,r1,#0xff @0x901fc');
  assert.equal(u32(0x90200), 0xe3530004, 'cmp r3,#4 @0x90200 (tab 0..4)');
  assert.equal(u32(0x9020c), 0x95d10058, 'ldrbls r0,[r1,#0x58] @0x9020c (read gd+0x58+tab)');

  // GameData::GetTimeLineData @0x90f70: reads [gd+0x16b8 + (row*5 + col)*2]
  assert.equal(u32(0x90f70), 0xe0822102, 'add r2,r2,r2,lsl#2 @0x90f70 (row * 5)');
  assert.equal(u32(0x90f74), 0xe0822001, 'add r2,r2,r1 @0x90f74 (row * 5 + col)');
  assert.equal(u32(0x90f78), 0xe2822eb5, 'add r2,r2,#0xb50 @0x90f78');
  assert.equal(u32(0x90f7c), 0xe282200c, 'add r2,r2,#0xc @0x90f7c (index offset 0xb5c = 2908; 2908*2 = 0x16b8)');
  assert.equal(u32(0x90f84), 0xe19000f2, 'ldrsh r0,[r0,r2] @0x90f84 (16-bit signed entry value)');

  // GameData::ResetTimeLineData @0x90fc0: memsets 165 words (330 B = 0x14a) to 0xffff (-1)
  assert.equal(u32(0x90fc0), 0xe3a03f52, 'mov r3,#0x148 @0x90fc0');
  assert.equal(u32(0x90fc4), 0xe2833002, 'add r3,r3,#2 @0x90fc4 (0x14a = 330 bytes)');
  assert.equal(u32(0x90fd0), 0xe2811d5a, 'add r1,r1,#0x1680 @0x90fd0');
  assert.equal(u32(0x90fd8), 0xe2811038, 'add r1,r1,#0x38 @0x90fd8 (base 0x16b8)');
  assert.equal(u32(0x90fdc), 0xe3e0c000, 'mvn ip,#0 @0x90fdc (fill -1 = 0xffff)');
  assert.equal(u32(0x90fe4), 0xe1c1c0b0, 'strh ip,[r1] @0x90fe4');
});

test('timeline frame: layout and paging derived from live display halves (never baked)', () => {
  // TL_DrawTime @0xcbddc: live width read from [r8+0x20], x-anchor = (display_W / 2) - 92
  assert.equal(u32(0xcbf10), 0xe598b020, 'ldr fp,[r8,#0x20] @0xcbf10 (display_W live)');
  assert.equal(u32(0xcbf1c), 0xe1a0b0cb, 'asr fp,fp,#1 @0xcbf1c (half width)');
  assert.equal(u32(0xcbf20), 0xe24bb05c, 'sub fp,fp,#0x5c @0xcbf20 (half width - 92)');
  assert.equal(u32(0xcbf68), 0xe2866017, 'add r6,r6,#0x17 @0xcbf68 (row pitch 23 px)');
  assert.equal(u32(0xcbf6c), 0xe28aa017, 'add sl,sl,#0x17 @0xcbf6c (row pitch 23 px)');

  // PostRender @0xcc59c: detail box at (display_W/2 - 100, display_H/2 + 77/93)
  assert.equal(u32(0xcc648), 0xe5941020, 'ldr r1,[r4,#0x20] @0xcc648 (display_W live)');
  assert.equal(u32(0xcc650), 0xe5940024, 'ldr r0,[r4,#0x24] @0xcc650 (display_H live)');
  assert.equal(u32(0xcc654), 0xe1a010c1, 'asr r1,r1,#1 @0xcc654 (half width)');
  assert.equal(u32(0xcc65c), 0xe1a020c0, 'asr r2,r0,#1 @0xcc65c (half height)');
  assert.equal(u32(0xcc660), 0xe282204d, 'add r2,r2,#0x4d @0xcc660 (half height + 77 = line 1)');
  assert.equal(u32(0xcc66c), 0xe2411064, 'sub r1,r1,#0x64 @0xcc66c (half width - 100)');
  assert.equal(u32(0xcc6b4), 0xe282205d, 'add r2,r2,#0x5d @0xcc6b4 (half height + 93 = line 2)');

  // onReleasedComponent @0xcb658: Up (comp 11: -6 rows) / Down (comp 105: +6 rows, max 27)
  assert.equal(u32(0xcb660), 0xe3510069, 'cmp r1,#0x69 @0xcb660 (comp 105 / Down)');
  assert.equal(u32(0xcb664), 0x1351000b, 'cmpne r1,#0xb @0xcb664 (comp 11 / Up)');
  assert.equal(u32(0xcb824), 0xe2433006, 'sub r3,r3,#6 @0xcb824 (Up step 6)');
  assert.equal(u32(0xcb968), 0xe2833006, 'add r3,r3,#6 @0xcb968 (Down step 6)');
  assert.equal(u32(0xcb97c), 0xc3a0301b, 'movgt r3,#0x1b @0xcb97c (clamp page offset <= 27)');
  assert.equal(u32(0xcb7f0), 0xe3570029, 'cmp r7,#0x29 @0xcb7f0 (comp 41 Close/Back)');
});

test('timeline frame port comparison: BUILT (frame 14 renderer + touch; app mount = reported DIFF)', () => {
  // Port has frame 14 defined in titleflow and BUILT in src/render/rop4/timeline.js
  assert.equal(ROP4_FRAME_CLASSES[14].cls, 'Timeline');
  assert.equal(ROP4_FRAME_CLASSES[14].uiScene, '10_GITA_TIMELINE');
  assert.equal(SELECT_MENU_ROP4.find((r) => r.index === 3)?.changeFrame[1], 14);

  // FIXED (timeline build): comp 10 no longer fails closed — 'menu:unbuilt-
  // timeline' left CHARMENU_FAIL_CLOSED_ROP4 for the live alias 'menu:
  // timeline-open' (CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4, the SelectMenu(3)
  // @0x973ec arm; gates [gd+0x1879]/@0x97404 + [gd+0x192b]/@0x97420 applied
  // by the host — app mount is the DIFF in timeline-build.md §3). Move BACK
  // means: restoring the map row re-breaks the live route in
  // layoutCharacterMenu4/selectCharacterMenuAt and §1.4 goes ABSENT again.
  assert.equal(CHARMENU_FAIL_CLOSED_ROP4[10], undefined);

  // The renderer exists now; the paint/touch/model trio is pinned by its own
  // wired suite (FIXED — was "assert.ok(!fs.existsSync(...timeline.js))"
  // pinning the ABSENT state; move BACK means: delete src/render/rop4/
  // timeline.js and the modules orphan).
  assert.ok(fs.existsSync(path.join(ROOT, 'src', 'render', 'rop4', 'timeline.js')),
    'port timeline renderer is BUILT: src/render/rop4/timeline.js');

  // Defect documentation (LANDED 2026-09-19):
  // fix means: implement Timeline frame (2,14) with 5-character tabs [1,2,0,4,6] unlocked via
  // gd+0x58..0x5c, 33 rows per char in gd+0x16b8, 5 visible rows per page at live (display_W/2 - 92, 58)
  // with 23px pitch, paging +/-6 via comps 11/105 with SFX 1622, and selected event description at
  // (display_W/2 - 100, display_H/2 + 77). -> src/game/rop4/timeline4.js (model),
  // src/render/rop4/timeline.js (paint), src/ui/rop4/timeline.js (touch),
  // tests/rop4-timeline-wired.test.js; app/vm/save mounts reported as DIFFs in
  // .analysis/rop4/spec-content/timeline-build.md.
});

/* -------------------------------------------------------------------------
 * 2. QTE Presentation (id: 'qte-presentation')
 * ------------------------------------------------------------------------- */

test('qte presentation: op38 fetches live display halves and launches QTE (never baked)', () => {
  // op38 route and width
  assert.equal(ROP4_FUNCTION_ROUTES[38].addr, 0x8b6e4);
  assert.equal(FUNCTION_WIDTHS_ROP4[38], 6);

  // op38 @0x8b6e4 reads camera halves live from [glob+0x98]
  assert.equal(u32(0x8b708), 0xe593c098, 'ldr ip,[r3,#0x98] @0x8b708 (disp = [glob+0x98])');
  assert.equal(u32(0x8b710), 0xe1dc10fa, 'ldrsh r1,[ip,#0xa] @0x8b710 (+0xa origin X)');
  assert.equal(u32(0x8b714), 0xe1dc20fc, 'ldrsh r2,[ip,#0xc] @0x8b714 (+0xc origin Y)');
  assert.equal(u32(0x8b70c), 0xe1dc30fe, 'ldrsh r3,[ip,#0xe] @0x8b70c (+0xe scale X)');
  assert.equal(u32(0x8b718), 0xe1dcc1f0, 'ldrsh ip,[ip,#0x10] @0x8b718 (+0x10 scale Y)');
  assert.equal(branchTarget(0x8b720), 0xc5788, 'bl #0xc5788 @0x8b720 -> QTE::QTE (ctor)');
  assert.equal(branchTarget(0x8b75c), 0xc55cc, 'bl #0xc55cc @0x8b75c -> QTE::init');
  assert.equal(u32(0x8b764), 0xe5c430ba, 'strb r3,[r4,#0xba] @0x8b764 ([evmgr+0xba] := 1 active flag)');
});

test('qte presentation: QTE::init derives live screen anchor and loads sprite res 2180/2174', () => {
  // QTE::init @0xc55cc derives live screen anchor from (x * scaleX)/32 + origX
  assert.equal(u32(0xc5620), 0xe5c43054, 'strb r3,[r4,#0x54] @0xc5620 (kind)');
  assert.equal(u32(0xc5624), 0xe1c4e5b0, 'strh lr,[r4,#0x50] @0xc5624 (derived anchor X)');
  assert.equal(u32(0xc5628), 0xe1c4c5b2, 'strh ip,[r4,#0x52] @0xc5628 (derived anchor Y)');

  // Stack args da (win) -> [+0x5b], db (lose) -> [+0x5c]
  assert.equal(u32(0xc5690), 0xe5c4005b, 'strb r0,[r4,#0x5b] @0xc5690 (win event da)');
  assert.equal(u32(0xc5694), 0xe5c4105c, 'strb r1,[r4,#0x5c] @0xc5694 (lose event db)');
  assert.equal(u32(0xc56a8), 0xe1c456bc, 'strh r5,[r4,#0x6c] @0xc56a8 (clear timer)');
  assert.equal(u32(0xc56ac), 0xe5c4506e, 'strb r5,[r4,#0x6e] @0xc56ac (clear verdict flag)');

  // Merger sprite load: anim 2180 (df2180_0), container 2174 (df2174_0)
  assert.equal(u32(0xc56d0), 0xe3a02d22, 'mov r2,#0x880 @0xc56d0');
  assert.equal(u32(0xc56dc), 0xe2822004, 'add r2,r2,#4 @0xc56dc (2180 = df2180_0)');
  assert.equal(u32(0xc56e4), 0xe283300e, 'add r3,r3,#0xe @0xc56e4 (2174 = df2174_0)');
  assert.equal(branchTarget(0xc56ec), 0xcb094, 'bl #0xcb094 @0xc56ec -> SP_LoadSpriteRes');
});

test('qte presentation: QTE::draw @0xc4a7c paints 4 sprite layers with shake feedback', () => {
  // 4 sprite layers drawn via SP_DrawSprite_Res @0xca404
  assert.equal(branchTarget(0xc4b30), 0xca404, 'Layer 1: bl #0xca404 @0xc4b30 ([+0x5e] base anim)');
  assert.equal(branchTarget(0xc4b90), 0xca404, 'Layer 2: bl #0xca404 @0xc4b90 ([+0x5f] prompt/card)');
  assert.equal(branchTarget(0xc4bf0), 0xca404, 'Layer 3: bl #0xca404 @0xc4bf0 ([+0x60] key/gauge)');
  assert.equal(branchTarget(0xc4c58), 0xca404, 'Layer 4: bl #0xca404 @0xc4c58 ([+0x62] feedback effect)');

  // Random shake jitter via Random::getInt @0xd286c
  assert.equal(branchTarget(0xc4cf0), 0xd286c, 'bl #0xd286c @0xc4cf0 (shake X offset)');
  assert.equal(branchTarget(0xc4d00), 0xd286c, 'bl #0xd286c @0xc4d00 (shake Y offset)');
});

test('qte presentation: QTE::keyPressed @0xc5068 input jump table (PC+8) and key acceptance', () => {
  // keyPressed jump table
  assert.equal(u32(0xc507c), 0xe3530007, 'cmp r3,#7 @0xc507c (8 mechanics 0..7)');
  assert.equal(u32(0xc5080), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0xc5080 (table base 0xc5088 = PC+8)');
  assert.equal(u32(0xc5084), 0xea00000a, 'fall-through slot @0xc5084 (+4 is DEFAULT)');
  assert.equal(branchTarget(0xc5084), 0xc50b4, 'DEFAULT -> @0xc50b4 (exit)');

  // Sampled table arms:
  // mechanic 0, 4 (tap): @0xc5088 -> @0xc50a8
  // mechanic 1, 5 (mash): @0xc508c -> @0xc50f8
  // mechanic 2, 6 (hold): @0xc5090 -> @0xc5120
  // mechanic 3, 7 (synchro): @0xc5094 -> @0xc50b8
  assert.equal(branchTarget(0xc5088), 0xc50a8, 'mechanic 0 (tap) -> @0xc50a8');
  assert.equal(branchTarget(0xc508c), 0xc50f8, 'mechanic 1 (mash) -> @0xc50f8');
  assert.equal(branchTarget(0xc5090), 0xc5120, 'mechanic 2 (hold) -> @0xc5120');
  assert.equal(branchTarget(0xc5094), 0xc50b8, 'mechanic 3 (synchro) -> @0xc50b8');

  // Key acceptance: isPressRightKey @0xc49ec
  assert.equal(u32(0xc49ec), 0xe5d03072, 'ldrb r3,[r0,#0x72] @0xc49ec (check touch mode)');
  assert.equal(u32(0xc4a00), 0xe3510010, 'cmp r1,#0x10 @0xc4a00 (touch key = 0x10)');
  assert.equal(u32(0xc4a14), 0xe3510008, 'cmp r1,#8 @0xc4a14 (UP key = 8)');
  assert.equal(u32(0xc4a28), 0xe3510002, 'cmp r1,#2 @0xc4a28 (DOWN key = 2)');
  assert.equal(u32(0xc4a34), 0xe3510004, 'cmp r1,#4 @0xc4a34 (LEFT key = 4)');
  assert.equal(u32(0xc4a40), 0xe3510001, 'cmp r1,#1 @0xc4a40 (RIGHT key = 1)');
});

test('qte presentation: verdict selection @0xc49d0 and FreeQTE drain @0x8482c before dispatch', () => {
  // getProcEvtNum @0xc49d0: [+0x6e]!=0 -> da (+0x5b), [+0x6e]==0 -> db (+0x5c)
  assert.equal(u32(0xc49d0), 0xe5d0306e, 'ldrb r3,[r0,#0x6e] @0xc49d0 (read verdict flag)');
  assert.equal(u32(0xc49d8), 0x15d0005b, 'ldrbne r0,[r0,#0x5b] @0xc49d8 (WIN -> da)');
  assert.equal(u32(0xc49dc), 0x05d0005c, 'ldrbeq r0,[r0,#0x5c] @0xc49dc (LOSE -> db)');

  // FreeQTE @0x8482c clears latch
  assert.equal(u32(0x84858), 0xe5c430ba, 'strb r3,[r4,#0xba] @0x84858 ([evmgr+0xba] := 0)');
  assert.equal(u32(0x8485c), 0xe58430bc, 'str r3,[r4,#0xbc] @0x8485c ([evmgr+0xbc] := 0)');
});

test('qte presentation port comparison: ABSENT-PAINT (headless vm-rop4 verdict-only, no canvas paint)', () => {
  // vm-rop4.js models verdict in resolveQte, but paints zero QTE elements
  assert.equal(ROP4_FUNCTION_ROUTES[38].route, 'run');

  // Defect documentation:
  // fix means: implement QTE PostRender pass calling QTE::draw @0xc4a7c with live display
  // metrics [glob+0x98]+0xa/+0xc/+0xe/+0x10, drawing sprite layers 2180/2174 with countdown/gauge
  // and shake feedback.
});
