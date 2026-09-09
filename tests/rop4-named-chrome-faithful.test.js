/** GAME-PACK 4 (RoP4) named-only chrome faithful test:
 *  Keyword frame (12 pages), inventory frame chrome, item popup chrome,
 *  minimap frame, and seam key symmetry.
 *
 *  Proves against libroomofprey4.arm32 guest words with PC+8 applied to
 *  every jump table, cross-checked with:
 *  - src/render/rop4/notebook.js (keyword frame)
 *  - the inventory frame is the native Inventory frame (src/ui/rop4/frames/inventory.js, tests/rop4-parity-inventory.test.js)
 *  - src/render/rop4/itempopup.js (item popup)
 *  - src/render/rop4/ (minimap absence)
 *  - src/game/rop4/save4.js vs src/game/rop4/vm-rop4.js (seam key symmetry)
 *
 *  Pins defect-green documentation for open gaps with explicit "fix means" lines.
 *  Hard rule: no image is ever opened or viewed.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildKeywordFrame,
  ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE,
  ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT,
} from '../src/render/rop4/notebook.js';
import {
  layoutRoP4ItemPopup,
  describeRoP4ItemPopupDraw,
  ROP4_ITEMPOPUP_CHROME,
} from '../src/render/rop4/itempopup.js';
import {
  ROP4_SAVED_LANES,
  ROP4_EXCLUDED_LANES,
} from '../src/game/rop4/save4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const WORDS_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop4-named-chrome-faithful', 'words.json');

const bin = fs.readFileSync(BIN4);
const guestW32 = (addr) => bin.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

const wordsFixture = JSON.parse(fs.readFileSync(WORDS_PATH, 'utf8'));

/* =========================================================================
 * 1. KEYWORD FRAME CHROME
 * ========================================================================= */

test('rop4 keyword chrome: tab dispatch PC+8 jump table at 0xa59dc', () => {
  // Keyword::KW_TabInit @0xa59c0
  // sub r3, r1, #9 @0xa59c8 (= 0xe2413009)
  // cmp r3, #3 @0xa59d8 (= 0xe3530003)
  // addls pc, pc, r3, lsl #2 @0xa59dc (= 0x908ff103) -> table base 0xa59e4 = PC+8
  // fall-through @0xa59e0 is DEFAULT -> 0xa5a08
  assert.equal(guestW32(0x000a59d8), 0xe3530003, 'KW_TabInit cmp r3, #3');
  assert.equal(guestW32(0x000a59dc), 0x908ff103, 'KW_TabInit addls pc, pc, r3, lsl #2');
  assert.equal(guestBranchTarget(0x000a59e0), 0x000a5a08, 'default fall-through @0xa59e0 -> 0xa5a08');
  assert.equal(guestBranchTarget(0x000a59e4), 0x000a5b04, 'tab 9 slot @0xa59e4 -> 0xa5b04');
  assert.equal(guestBranchTarget(0x000a59e8), 0x000a5aec, 'tab 10 slot @0xa59e8 -> 0xa5aec');
  assert.equal(guestBranchTarget(0x000a59ec), 0x000a5ad4, 'tab 11 slot @0xa59ec -> 0xa5ad4');
  assert.equal(guestBranchTarget(0x000a59f0), 0x000a59f4, 'tab 12 slot @0xa59f0 -> 0xa59f4');
});

test('rop4 keyword chrome: page navigation arrows (comps 13/14) and more (comp 16)', () => {
  // KW_PageSet @0xa53a0:
  // comp 13 (04_c_box_nex, art 46) activated when curPage < maxPage (@0xa5484)
  // comp 14 (04_c_box_pre, art 47) activated when curPage > 1 (@0xa54a8)
  assert.equal(guestW32(0x000a5484), 0xe3a02001, 'comp 13 activate: mov r2, #1 @0xa5484');
  assert.equal(guestW32(0x000a54a8), 0xe3a02001, 'comp 14 activate: mov r2, #1 @0xa54a8');
});

test('rop4 keyword chrome: detail panel font colors and live-halves offsets', () => {
  // KW_DrawSelectKeyInfo @0xa6a20:
  // Text color 0x00645a4e @0xa6c50, outline color 0x00222222 @0xa6c54
  // Live halves read from graphics [r5+0x20] (W) and [r5+0x24] (H), asr #1
  // Number text: W/2 - 86 (0x56) @0xa6a74, H/2 + 91 (0x5b) @0xa6a78
  // Name text: W/2 - 69 (0x45) @0xa6a9c, H/2 + 90 (0x5a) @0xa6a94
  // Page/total text: W/2 + 114 (0x72) @0xa6ae0, H/2 + 90 (0x5a) @0xa6ae4, anchor 2 (right)
  assert.equal(guestW32(0x000a6c50), 0x00645a4e, 'keyword text color 0x00645a4e');
  assert.equal(guestW32(0x000a6c54), 0x00222222, 'keyword outline color 0x00222222');
  assert.equal(guestW32(0x000a6a74), 0xe2411056, 'number X: sub r1, r1, #0x56 (W/2 - 86)');
  assert.equal(guestW32(0x000a6a78), 0xe282205b, 'number Y: add r2, r2, #0x5b (H/2 + 91)');
  assert.equal(guestW32(0x000a6a9c), 0xe2411045, 'name X: sub r1, r1, #0x45 (W/2 - 69)');
  assert.equal(guestW32(0x000a6a94), 0xe282205a, 'name Y: add r2, r2, #0x5a (H/2 + 90)');
  assert.equal(guestW32(0x000a6ae0), 0xe2866072, 'page X: add r6, r6, #0x72 (W/2 + 114)');
  assert.equal(guestW32(0x000a6ae4), 0xe285505a, 'page Y: add r5, r5, #0x5a (H/2 + 90)');
  assert.equal(guestW32(0x000a6aec), 0xe3a0c002, 'page anchor: mov r12, #2 (right aligned)');
});

test('rop4 keyword chrome DEFECT: notebook.js models only pageControl and close', () => {
  // Port notebook.js buildKeywordFrame models only comp 16 and comp 29 in chrome.
  // It omits comps 13/14 (arrows), tabs 9..12, and the detail panel chrome.
  // fix means: notebook.js adds navigation arrows (comps 13/14) and tab buttons (comps 9..12) to chrome.
  const kf = buildKeywordFrame({
    fieldOf: () => 1,
    keywords: new Array(200).fill(null).map((_, id) => ({ id, subject: `K${id}`, dsc: `D${id}` })),
  });
  assert.deepEqual(Object.keys(kf.chrome).sort(), ['close', 'pageControl']);
  assert.equal(kf.chrome.pageControl.comp, 0x10);
  assert.equal(kf.chrome.close.comp, 0x1d);
  assert.equal(kf.chrome.arrows, undefined, 'defect: arrows omitted from port chrome');
  assert.equal(kf.chrome.tabs, undefined, 'defect: tabs omitted from port chrome');
});

/* =========================================================================
 * 2. INVENTORY FRAME CHROME
 * ========================================================================= */

test('rop4 inventory chrome: onReleasedComponent PC+8 jump table at 0xa3284', () => {
  // Inventory::onReleasedComponent @0xa31e4
  // sub r7, r7, #1 @0xa327c (= 0xe2477001)
  // cmp r7, #0x1a @0xa3280 (= 0xe357001a)
  // addls pc, pc, r7, lsl #2 @0xa3284 (= 0x908ff107) -> table base 0xa328c = PC+8
  // fall-through @0xa3288 is DEFAULT -> 0xa3220
  assert.equal(guestW32(0x000a327c), 0xe2477001, 'onReleasedComponent sub r7, r7, #1');
  assert.equal(guestW32(0x000a3280), 0xe357001a, 'onReleasedComponent cmp r7, #0x1a');
  assert.equal(guestW32(0x000a3284), 0x908ff107, 'onReleasedComponent addls pc, pc, r7, lsl #2');
  assert.equal(guestBranchTarget(0x000a3288), 0x000a3220, 'default fall-through @0xa3288 -> 0xa3220');
  // Comp 1 (3btn): slot @0xa328c -> 0xa3364
  assert.equal(guestBranchTarget(0x000a328c), 0x000a3364, 'comp 1 (3btn) slot @0xa328c -> 0xa3364');
  // Comp 2 (item cells): slot @0xa3290 -> 0xa3398
  assert.equal(guestBranchTarget(0x000a3290), 0x000a3398, 'comp 2 (cells) slot @0xa3290 -> 0xa3398');
  // Comp 14 (submenu close): slot @0xa32c0 -> 0xa3334 (calls SetCloseInvenMot @0xa1a4c)
  assert.equal(guestBranchTarget(0x000a32c0), 0x000a3334, 'comp 14 (close) slot @0xa32c0 -> 0xa3334');
  // Comp 26 (next): slot @0xa32f0 -> 0xa3354 (SelNextPrevButton 0)
  assert.equal(guestBranchTarget(0x000a32f0), 0x000a3354, 'comp 26 (next) slot @0xa32f0 -> 0xa3354');
  // Comp 27 (prev): slot @0xa32f4 -> 0xa3344 (SelNextPrevButton 1)
  assert.equal(guestBranchTarget(0x000a32f4), 0x000a3344, 'comp 27 (prev) slot @0xa32f4 -> 0xa3344');
});

test('rop4 inventory chrome: 3 verb buttons wired in SelectButton @0xa30f8', () => {
  // Button 0 (Disassemble): beq @0xa3144 -> BL SetDisassemble @0xa1178
  // Button 1 (Merge): beq @0xa3190 -> SetInvenState(7/2, 0, 0) @0xa26d4
  // Button 2 (Pass): beq @0xa317c -> SetInvenState(3, 0, 1) @0xa26d4
  // All sound 0x66a via SoundMgr::PlaySound @0xc9574
  assert.equal(guestBranchTarget(0x000a311c), 0x000a3144, 'btn 0 -> Disassemble arm @0xa3144');
  assert.equal(guestBranchTarget(0x000a310c), 0x000a3190, 'btn 1 -> Merge arm @0xa3190');
  assert.equal(guestBranchTarget(0x000a3114), 0x000a317c, 'btn 2 -> Pass arm @0xa317c');
});

test('rop4 popup chrome: kind dispatch PC+8 jump table at 0x95594', () => {
  // GameFrame::DrawCollectPopup @0x9544c
  // cmp r1, #3 @0x95590 (= 0xe3510003)
  // addls pc, pc, r1, lsl #2 @0x95594 (= 0x908ff101) -> table base 0x9559c = PC+8
  // fall-through @0x95598 is DEFAULT -> 0x95618
  assert.equal(guestW32(0x00095590), 0xe3510003, 'DrawCollectPopup cmp r1, #3');
  assert.equal(guestW32(0x00095594), 0x908ff101, 'DrawCollectPopup addls pc, pc, r1, lsl #2');
  assert.equal(guestBranchTarget(0x00095598), 0x00095618, 'default fall-through @0x95598 -> 0x95618');
  assert.equal(guestBranchTarget(0x0009559c), 0x000958f0, 'kind 0 (item) slot @0x9559c -> 0x958f0');
  assert.equal(guestBranchTarget(0x000955a0), 0x00095968, 'kind 1 (keyword) slot @0x955a0 -> 0x95968');
  assert.equal(guestBranchTarget(0x000955a4), 0x00095a3c, 'kind 2 (profile) slot @0x955a4 -> 0x95a3c');
  assert.equal(guestBranchTarget(0x000955a8), 0x000955ac, 'kind 3 (device) slot @0x955a8 -> 0x955ac');
  // Device box @0x95b14
  assert.equal(guestW32(0x00095b18), 0xe3a01004, 'device box loads image 4 @0x95b18');
});

test('rop4 popup chrome: icon position at (20, 55) and text at (90, 40/58)', () => {
  // Icon offset: +0x14 (20) @0x955fc, +0x37 (55) @0x955f8
  // Text 1: +0x5a (90) @0x956c4, +0x28 (40) @0x956c0
  // Text 2: +0x5a (90) @0x95774, +0x3a (58) @0x95760
  assert.equal(guestW32(0x000955fc), 0xe2811014, 'icon X: add r1, r1, #0x14 (20)');
  assert.equal(guestW32(0x000955f8), 0xe2833037, 'icon Y: add r3, r3, #0x37 (55)');
  assert.equal(guestW32(0x000956c4), 0xe281105a, 'text 1 X: add r1, r1, #0x5a (90)');
  assert.equal(guestW32(0x000956c0), 0xe2822028, 'text 1 Y: add r2, r2, #0x28 (40)');
  assert.equal(guestW32(0x00095774), 0xe285505a, 'text 2 X: add r5, r5, #0x5a (90)');
  assert.equal(guestW32(0x00095760), 0xe282203a, 'text 2 Y: add r2, r2, #0x3a (58)');
});

test('rop4 popup chrome DEFECT: itempopup.js uses invented host chrome bar', () => {
  // Port itempopup.js uses invented stroke-only host chrome rectangle (60, 196, 280, 24).
  // fix means: itempopup.js models native popup box art per kind k0..k3 @0x9559c and text at (90, 40/58).
  const laid = layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 1 });
  assert.deepEqual({ ...laid.dismiss.rect }, { ...ROP4_ITEMPOPUP_CHROME });
  assert.deepEqual({ ...ROP4_ITEMPOPUP_CHROME }, { x: 60, y: 196, w: 280, h: 24 });
  const desc = describeRoP4ItemPopupDraw(laid);
  assert.match(desc.geometry, /UNKNOWN/);
});

/* =========================================================================
 * 4. MINIMAP FRAME CHROME
 * ========================================================================= */

test('rop4 minimap chrome: PreRender background 0xff6e685c and PostRender layout', () => {
  // MiniMap::PreRender @0xb4640:
  // draws full-screen rect with color 0xff6e685c @0xb473c
  assert.equal(guestW32(0x000b473c), 0xff6e685c, 'minimap background color 0xff6e685c');
  // MiniMap::PostRender @0xb4368:
  // checks comp 8 action == 1 @0xb4374
  assert.equal(guestW32(0x000b4374), 0xe3a01008, 'comp 8 action check @0xb4374');
  // Font colors: 0x00222222 @0xb4634, 0x00cbc4ba @0xb4638
  assert.equal(guestW32(0x000b4634), 0x00222222, 'minimap font color 0x00222222');
  assert.equal(guestW32(0x000b4638), 0x00cbc4ba, 'minimap font outcolor 0x00cbc4ba');
  // Map title text: W/2 - 98 (0x62) @0xb4480, H/2 + 72 (0x48) @0xb44a0 -> (102, 192) at 400x240
  assert.equal(guestW32(0x000b4480), 0xe2433062, 'title X: sub r3, r3, #0x62 (W/2 - 98)');
  assert.equal(guestW32(0x000b44a0), 0xe28bb048, 'title Y: add r11, r11, #0x48 (H/2 + 72)');
  // Map desc text: W/2 - 98 (0x62) @0xb4518, H/2 + 89 (0x59) @0xb451c -> (102, 209) at 400x240
  assert.equal(guestW32(0x000b4518), 0xe24bb062, 'desc X: sub r11, r11, #0x62 (W/2 - 98)');
  assert.equal(guestW32(0x000b451c), 0xe2899059, 'desc Y: add r9, r9, #0x59 (H/2 + 89)');
  // Current room marker: frame 4 @0xb45f0, offset W/2 - 59 (0x3b), H/2 - 63 (0x3f) -> (141, 57)
  assert.equal(guestW32(0x000b45f0), 0xe3a04004, 'marker frame 4: mov r4, #4 @0xb45f0');
  assert.equal(guestW32(0x000b4608), 0xe242203b, 'marker X: sub r2, r2, #0x3b (W/2 - 59)');
  assert.equal(guestW32(0x000b460c), 0xe243303f, 'marker Y: sub r3, r3, #0x3f (H/2 - 63)');
});

// Pin MOVED FORWARD by the minimap build job (2,15): the pack-4 minimap
// renderer is now BUILT at src/render/rop4/minimap.js (400x240: clear
// 0xff000000, 0xff6e685c fill, map picture df2188_0..df2194_0 by Table 9,
// marker df2195_0 frame 4, three real-string text lines), proven by
// tests/rop4-minimap-wired.test.js. Move BACK means: deleting
// src/render/rop4/minimap.js re-creates the renderer-ABSENT state this test
// pinned at decode time; the app.js mount stays a reported DIFF.
test('rop4 minimap chrome MOVED (was DEFECT): pack 4 minimap renderer built in src/render/rop4/', () => {
  const files = fs.readdirSync(path.join(ROOT, 'src', 'render', 'rop4'));
  const minimapFiles = files.filter((f) => f.includes('minimap'));
  assert.deepEqual(minimapFiles, ['minimap.js'], 'minimap renderer built at src/render/rop4/minimap.js');
});

/* =========================================================================
 * 5. SEAM KEY SYMMETRY
 * ========================================================================= */

function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

test('rop4 seam key symmetry: save4.js and vm-rop4.js agree on all 28 saved lanes', () => {
  // ROP4_SAVED_LANES (save4.js) holds exactly the 25 persistent run lanes.
  // exportRoP4Checkpoint emits exactly those 25 lanes (+ version and kind
  // metadata). importRoP4Checkpoint validates and restores every one of them.
  // 20 pre-H1 + the four native-persisted lanes H1 closed (itemSlots,
  // heroChar, passCharBytes4, insTimerB4 — see .analysis/rop4/audit/H1-vm.md)
  // + the [p4-H10] kgame4 record (V2-D1, FS_SaveSGameData @0x8ef00).
  const session = new RoP4GameSession({
    maps: [synthMap(1)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.enterMap(1);
  const cp = session.exportRoP4Checkpoint();
  const cpKeys = Object.keys(cp).filter((k) => k !== 'version' && k !== 'kind');
  assert.deepEqual([...ROP4_SAVED_LANES].sort(), [...cpKeys].sort(), 'save4 and vm-rop4 keys MATCH');
  // [rop4-parity-saves] +timeSwitches4 / +timelineSel4 (the FS_LoadDGameData survival map, tests/rop4-parity-saves-lanes.test.js)
  // [rop4-parity-ui] +eventCostume4: FS_SaveDGameData @0x8eb30 writes gd+8..0x2b at record +0x1559 and FS_LoadDGameData @0x8d90c
  // restores it (Unicorn: tests/rop4-parity-notebook-costume-save.test.js) - the 28th native-persisted lane.
  assert.equal(ROP4_SAVED_LANES.length, 28, 'exactly 28 persistent lanes');
  // Ensure excluded lanes are not present
  for (const excluded of ROP4_EXCLUDED_LANES) {
    assert.ok(!Object.hasOwn(cp, excluded), `${excluded} must be excluded from checkpoint`);
  }
});
