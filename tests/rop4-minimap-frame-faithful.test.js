/** GAME-PACK 4 (RoP4) MINIMAP FRAME (2,15) FAITHFUL TEST
 *
 * Byte-level native reversal and comparison of Pack 4's minimap frame:
 * - Frame locator: CreateFrame @0x97f88 sub-index 15 -> MiniMap ctor @0xb49b8,
 *   alloc 0x88 bytes, UI scene 11 (11_GITA_MINIMAP, 14 comps).
 * - Init @0xb47b8: reads curRoomId [g_pGame+4], Table 9 ([pCSVData+0x3c]) row
 *   pitch 12 to mapId; stamps visited bank gd+0x16AE via SetMiniMapSwitch @0x92dfc;
 *   loads map image df2188_0..df2194_0 (0x88c + mapId - 1) and marker df2195_0 (0x88c + 7);
 *   sets comps 0..7 single, comps 8/10 activated, comp 8 action 0xd, comp 11 action mapId;
 *   loads Table 10 via LoadCsvData(10) @0x4f8bc.
 * - Readers: Table 9 (df1591_0) read by Init (mapId) and PostRender (roomName, markerX, markerY).
 *   Table 10 (df1592_0) read by PostRender (mapTitle, mapDesc).
 *   Visited bank gd+0x16AE written on open, read ONLY by mission-19 all-complete check
 *   inside SetMiniMapSwitch; NEVER read by draw ("effect, not state").
 * - PreRender @0xb4640: clears black 0xff000000, draws comps 0..7 via UI_DrawSingleComponent,
 *   fills 320x240 rect with color 0xff6e685c via DrawFillRect @0x9c970.
 * - PostRender @0xb4368: gates on comp 8 action == 1; font color 0x00222222, outline 0x00cbc4ba;
 *   paints roomName at (W/2+5, H/2-80), mapTitle at (W/2-98, H/2+72), mapDesc at (W/2-98, H/2+89);
 *   blits map image at (W/2-59, H/2-63); blits room marker frame 4 at (W/2-59+markerX, H/2-63+markerY)
 *   guarded by markerX != -1. Zero door/route lines, zero per-room highlights.
 * - Touch @0xb4290: release checks cmp r1, #0xc (comp 12 ONLY); non-12 silently drops.
 *   Tapping a room does NOT move the player. Tapping floor does NOT switch floors.
 *   Comp 12 triggers comp 8 close motion 0xe + sound 0x652; UI_OnSpriteEndFrame @0xb4214
 *   fires ChangeFrame(3, 2) = verb 3 ReturnFrame POP @0x4a138.
 *
 * Hard rule: no image is ever opened or viewed.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROP4_FRAME_CLASSES, ROP4_VERBS } from '../src/game/rop4/titleflow.js';
import { extendRoP4State } from '../src/game/rop4/state4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const WORDS_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop4-minimap-frame-faithful', 'words.json');
const SCENE11_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop4-minimap', 'scene11.json');
const REC_DIR = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');

const bin = fs.readFileSync(BIN4);
const guestW32 = (addr) => bin.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @0x${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const guestBlTarget = (at) => {
  const word = guestW32(at);
  assert.equal((word >>> 24) & 0xf, 0xb, `word @0x${at.toString(16)} is not a BL`);
  return guestBranchTarget(at);
};

const wordsFixture = JSON.parse(fs.readFileSync(WORDS_PATH, 'utf8'));
const scene11Fixture = JSON.parse(fs.readFileSync(SCENE11_PATH, 'utf8'));

/* =========================================================================
 * 1. FRAME LOCATOR & CLASS DISPATCH
 * ========================================================================= */

test('rop4 minimap frame: CreateFrame @0x97f88 sub-index 15 jump table and ctor', () => {
  // CreateFrame @0x97f88:
  // cmp r0, #0x1e @0x97fa8
  // addls pc, pc, r0, lsl #2 @0x97fac -> table base 0x97fb4 = PC+8
  assert.equal(guestW32(0x00097fa8), 0xe350001e, 'CreateFrame cmp r0, #0x1e');
  assert.equal(guestW32(0x00097fac), 0x908ff100, 'CreateFrame addls pc, pc, r0, lsl #2');

  // Sub-index 15 slot at 0x97fb4 + 15*4 = 0x97ff0
  assert.equal(guestBranchTarget(0x00097ff0), 0x00098518, 'sub-index 15 slot -> 0x98518');

  // Allocation & Ctor:
  // mov r0, #0x88 @0x98520 (136 bytes)
  // bl operator new @0x61514 @0x98524
  // bl MiniMap::MiniMap @0xb49b8 @0x9852c
  assert.equal(guestW32(0x00098520), 0xe3a00088, 'alloc size 0x88 bytes');
  assert.equal(guestBlTarget(0x00098524), 0x00061514, 'calls operator new');
  assert.equal(guestBlTarget(0x0009852c), 0x000b49b8, 'calls MiniMap::MiniMap ctor');

  // Frame class registry: frame 15 is MiniMap with scene 11_GITA_MINIMAP
  assert.equal(ROP4_FRAME_CLASSES[15].cls, 'MiniMap');
  assert.equal(ROP4_FRAME_CLASSES[15].ctor, '0xb49b8');
  assert.equal(ROP4_FRAME_CLASSES[15].uiScene, '11_GITA_MINIMAP');
});

test('rop4 minimap frame: scene 11 component layout and close button rect', () => {
  assert.equal(scene11Fixture.sceneName, '11_GITA_MINIMAP');
  assert.equal(scene11Fixture.comps.length, 14);

  // Comps 0..7: submenu chrome (wire arts 8..15)
  const expectedLabels = [
    '01_m_bg', '01_m_hand', '01_m_chang', '01_m_inven',
    '01_m_collect', '01_m_time', '01_m_map', '01_m_menu',
    '06_map_bg', '06_map_line', '06_map_chain', '06_map_floor',
    '00_c_close', '03_i_btn_back',
  ];
  assert.deepEqual(scene11Fixture.comps.map((c) => c.label), expectedLabels);

  // Comp 12 (00_c_close): wire art 2, runtime rect (310, 0, 28, 30)
  const comp12 = scene11Fixture.comps[12];
  assert.equal(comp12.art, 2);
  assert.equal(comp12.label, '00_c_close');
});

/* =========================================================================
 * 2. INIT: MAP SELECTION, MARKER POSITION & VISITED STAMP
 * ========================================================================= */

test('rop4 minimap init: reads curRoomId, Table 9 mapId, and stamps visited bank', () => {
  // MiniMap::Init @0xb47b8:
  // ldrh r1, [r5, #4] @0xb47d4 -> curRoomId (0..74)
  // ldr r0, [r5, #0xa8] @0xb47d8 -> pCSVData
  // ldr r0, [r0, #0x3c] @0xb47e4 -> Table 9 pointer
  // mul r3, ip, r3 @0xb47ec (ip = 12 bytes per row @0xb47d0)
  // ldrb r3, [r0, r3] @0xb47f4 -> mapId (floor)
  // strb r3, [r4, #0x84] @0xb47fc -> stored in [this+0x84]
  assert.equal(guestW32(0x000b47d4), 0xe1d510b4, 'read curRoomId: ldrh r1, [r5, #4]');
  assert.equal(guestW32(0x000b47d0), 0xe3a0c00c, 'Table 9 row pitch: mov ip, #0xc');
  assert.equal(guestW32(0x000b47e4), 0xe590003c, 'Table 9 pointer: ldr r0, [r0, #0x3c]');
  assert.equal(guestW32(0x000b47f4), 0xe7d03003, 'read mapId: ldrb r3, [r0, r3]');
  assert.equal(guestW32(0x000b47fc), 0xe5c43084, 'store mapId: strb r3, [r4, #0x84]');

  // Visited stamp: GameData::SetMiniMapSwitch(roomId, 1) @0x92dfc called @0xb4804
  assert.equal(guestW32(0x000b4800), 0xe5950090, 'r0 = pGameData: ldr r0, [r5, #0x90]');
  assert.equal(guestBlTarget(0x000b4804), 0x00092dfc, 'calls SetMiniMapSwitch');
});

test('rop4 minimap init: image loaders (map 0x88c+b-1 and marker 0x88c+7=2195)', () => {
  // MiniMap::LoadMiniMapImg @0xb41d8:
  // add r0, r1, #0x880 @0xb41d8
  // add r0, r0, #0xc @0xb41dc -> id = r1 + 0x88c
  // b GrpMgr::LoadGbm @0x9ead8 @0xb41e0
  assert.equal(guestW32(0x000b41d8), 0xe2810d22, 'loader add r0, r1, #0x880');
  assert.equal(guestW32(0x000b41dc), 0xe280000c, 'loader add r0, r0, #0xc (base 0x88c = 2188)');
  assert.equal(guestBranchTarget(0x000b41e0), 0x0009ead8, 'loader -> LoadGbm');

  // Init calls loader with (mapId - 1) @0xb48f0, stores in [this+0x7c]
  assert.equal(guestW32(0x000b48e8), 0xe2411001, 'sub r1, r1, #1 (mapId - 1)');
  assert.equal(guestBlTarget(0x000b48f0), 0x000b41d8, 'calls LoadMiniMapImg(mapId - 1)');
  assert.equal(guestW32(0x000b48f4), 0xe584007c, 'stores map Gbm handle in [this+0x7c]');

  // Init calls loader with 7 @0xb4900 (2188 + 7 = 2195), stores in [this+0x80]
  assert.equal(guestW32(0x000b48fc), 0xe3a01007, 'mov r1, #7');
  assert.equal(guestBlTarget(0x000b4900), 0x000b41d8, 'calls LoadMiniMapImg(7)');
  assert.equal(guestW32(0x000b4904), 0xe5840080, 'stores marker Gbm handle in [this+0x80]');
});

test('rop4 minimap init: sets component states and loads Table 10', () => {
  // Comps 0..7 set to single @0xb4814..0xb4884
  assert.equal(guestBlTarget(0x000b4814), 0x00049584, 'comp 0 UI_SetComponentSingle');
  assert.equal(guestBlTarget(0x000b4884), 0x00049584, 'comp 7 UI_SetComponentSingle');

  // Comps 8 & 10 activated, comp 8 action 0xd, comp 11 action mapId
  assert.equal(guestBlTarget(0x000b4894), 0x000493c8, 'comp 8 UI_SetComponentActivated(8, 1)');
  assert.equal(guestBlTarget(0x000b48a4), 0x000493c8, 'comp 10 UI_SetComponentActivated(10, 1)');
  assert.equal(guestW32(0x000b48b0), 0xe3a0200d, 'comp 8 action 0xd (show motion)');
  assert.equal(guestBlTarget(0x000b48b8), 0x000492e4, 'comp 8 UI_SetComponentAction');
  assert.equal(guestW32(0x000b48c4), 0xe1d428d4, 'comp 11 action = [this+0x84] (mapId)');
  assert.equal(guestBlTarget(0x000b48cc), 0x000492e4, 'comp 11 UI_SetComponentAction');

  // Table 10 loaded via LoadCsvData(10) @0x4f8bc @0xb48d8
  assert.equal(guestW32(0x000b48d0), 0xe3a0100a, 'mov r1, #0xa (Table 10)');
  assert.equal(guestBlTarget(0x000b48d8), 0x0004f8bc, 'calls LoadCsvData(10)');
});

/* =========================================================================
 * 3. CSV TABLES: TABLE 9 (ROOM MARKERS) & TABLE 10 (MISSION TEXT)
 * ========================================================================= */

test('rop4 minimap csv: LoadCsvData @0x4f8bc jump table dispatches Table 9 and 10', () => {
  // LoadCsvData @0x4f8bc:
  // cmp r4, #0xc @0x4f8f8
  // addls pc, pc, r4, lsl #2 @0x4f8fc -> table base 0x4f904 = PC+8
  assert.equal(guestW32(0x0004f8f8), 0xe354000c, 'LoadCsvData cmp r4, #0xc');
  assert.equal(guestW32(0x0004f8fc), 0x908ff104, 'LoadCsvData addls pc, pc, r4, lsl #2');

  // Slot 9 (Table 9 parser): 0x4f904 + 9*4 = 0x4f928 -> 0x4f970 -> bl 0x4e794
  assert.equal(guestBranchTarget(0x0004f928), 0x0004f970, 'Table 9 slot -> 0x4f970');
  assert.equal(guestBlTarget(0x0004f978), 0x0004e794, 'Table 9 arm calls parser @0x4e794');
  // Slot 10 (Table 10 parser): 0x4f904 + 10*4 = 0x4f92c -> 0x4f960 -> bl 0x4e6bc
  assert.equal(guestBranchTarget(0x0004f92c), 0x0004f960, 'Table 10 slot -> 0x4f960');
  assert.equal(guestBlTarget(0x0004f968), 0x0004e6bc, 'Table 10 arm calls parser @0x4e6bc');

  // Table 9 parser: 12 bytes per row @0x4e7b0, stored at [pCSVData+0x3c] @0x4e7c8
  assert.equal(guestW32(0x0004e7b0), 0xe3a0300c, 'Table 9 row pitch 12 bytes');
  assert.equal(guestW32(0x0004e7c8), 0xe584003c, 'Table 9 stored at [pCSVData+0x3c]');

  // Table 10 parser: 8 bytes per row @0x4e6e0 (lsl #3), stored at [pCSVData+0x38] @0x4e6f0
  assert.equal(guestW32(0x0004e6e0), 0xe1a00180, 'Table 10 row pitch 8 bytes (lsl #3)');
  assert.equal(guestW32(0x0004e6f0), 0xe5840038, 'Table 10 stored at [pCSVData+0x38]');
});

test('rop4 minimap csv: df1591_0 (Table 9) matches 75 rooms with marker coords', () => {
  // df1591_0 record (0657-e74a9ece.bin): 75 rooms
  const b9 = fs.readFileSync(path.join(REC_DIR, '0657-e74a9ece.bin'));
  assert.equal(b9.readUInt16LE(0), 75, 'df1591_0 has exactly 75 rooms (ids 0..74)');

  // Decode row 0: map=7, marker=(112, 26)
  let off = 2;
  const map0 = b9[off++];
  const slen0 = b9[off++];
  const name0 = b9.subarray(off, off + slen0);
  off += slen0;
  const mx0 = b9.readInt16LE(off);
  const my0 = b9.readInt16LE(off + 2);
  assert.equal(map0, 7, 'room 0 mapId is 7');
  assert.equal(mx0, 112, 'room 0 markerX is 112');
  assert.equal(my0, 26, 'room 0 markerY is 26');
});

test('rop4 minimap csv: df1592_0 (Table 10) matches 94 mission objective texts', () => {
  // df1592_0 record (0658-e74aa30f.bin): 94 mission texts indexed by saveByte4
  const b10 = fs.readFileSync(path.join(REC_DIR, '0658-e74aa30f.bin'));
  assert.equal(b10.readUInt16LE(0), 94, 'df1592_0 has exactly 94 mission entries');
});

/* =========================================================================
 * 4. PAINT: PRERENDER & POSTRENDER
 * ========================================================================= */

test('rop4 minimap paint: PreRender background clear, comps 0..7, and 320x240 fill', () => {
  // MiniMap::PreRender @0xb4640:
  // Black clear 0xff000000 @0xb4658
  assert.equal(guestW32(0x000b4658), 0xe3a014ff, 'mov r1, #0xff000000 (black clear)');

  // Comps 0..7 drawn via UI_DrawSingleComponent @0x49964
  assert.equal(guestBlTarget(0x000b4694), 0x00049964, 'draw comp 0');
  assert.equal(guestBlTarget(0x000b4704), 0x00049964, 'draw comp 7');

  // Full-screen fill rect: DrawFillRect(graphics, 0, 0, 320, 240, 3, 0xff6e685c) @0xb4730
  // h = 240 (0xf0) @0xb4708, w = 320 (0x140) @0xb4728, color 0xff6e685c @0xb473c
  assert.equal(guestW32(0x000b4708), 0xe3a0c0f0, 'fill rect h = 240 (0xf0)');
  assert.equal(guestW32(0x000b4728), 0xe3a03d05, 'fill rect w = 320 (0x140)');
  assert.equal(guestBlTarget(0x000b4730), 0x0009c970, 'calls DrawFillRect @0x9c970');
  assert.equal(guestW32(0x000b473c), 0xff6e685c, 'background color 0xff6e685c');
});

test('rop4 minimap paint: PostRender font colors and 3 text layouts', () => {
  // MiniMap::PostRender @0xb4368:
  // Checks comp 8 action == 1 @0xb4374..0xb438c
  assert.equal(guestW32(0x000b4374), 0xe3a01008, 'comp 8 action check: mov r1, #8');
  assert.equal(guestBlTarget(0x000b437c), 0x000492b0, 'calls UI_GetComponentAction');
  assert.equal(guestW32(0x000b438c), 0xe3580001, 'cmp r8, #1');

  // Font colors: text 0x00222222 @0xb4634, outline 0x00cbc4ba @0xb4638
  assert.equal(guestW32(0x000b4634), 0x00222222, 'font color 0x00222222');
  assert.equal(guestW32(0x000b4638), 0x00cbc4ba, 'font outcolor 0x00cbc4ba');

  // Text 1 (Room Name): from Table 9 roomId offset +4
  // X = W/2 + 5 @0xb43fc, Y = H/2 - 80 @0xb441c -> (205, 40) at 400x240
  assert.equal(guestW32(0x000b43fc), 0xe2833005, 'roomName X: add r3, r3, #5 (W/2 + 5)');
  assert.equal(guestW32(0x000b441c), 0xe24bb050, 'roomName Y: sub fp, fp, #0x50 (H/2 - 80)');

  // Text 2 (Map Title): from Table 10 saveByte4 offset +0
  // X = W/2 - 98 @0xb4480, Y = H/2 + 72 @0xb44a0 -> (102, 192) at 400x240
  assert.equal(guestW32(0x000b4480), 0xe2433062, 'title X: sub r3, r3, #0x62 (W/2 - 98)');
  assert.equal(guestW32(0x000b44a0), 0xe28bb048, 'title Y: add fp, fp, #0x48 (H/2 + 72)');

  // Text 3 (Map Desc): from Table 10 saveByte4 offset +4
  // X = W/2 - 98 @0xb4518, Y = H/2 + 89 @0xb451c -> (102, 209) at 400x240
  assert.equal(guestW32(0x000b4518), 0xe24bb062, 'desc X: sub fp, fp, #0x62 (W/2 - 98)');
  assert.equal(guestW32(0x000b451c), 0xe2899059, 'desc Y: add sb, sb, #0x59 (H/2 + 89)');
});

test('rop4 minimap paint: PostRender map image and room marker placement', () => {
  // Map Image: drawn at (W/2 - 59, H/2 - 63) -> (141, 57) at 400x240
  assert.equal(guestW32(0x000b456c), 0xe242203b, 'map X: sub r2, r2, #0x3b (W/2 - 59)');
  assert.equal(guestW32(0x000b4574), 0xe243303f, 'map Y: sub r3, r3, #0x3f (H/2 - 63)');
  assert.equal(guestBlTarget(0x000b4594), 0x0009e6d4, 'calls DrawEffect for map image');

  // Room Marker:
  // Guard: if markerX == -1 (cmn r3, #1 @0xb45c8), skips draw
  assert.equal(guestW32(0x000b45c8), 0xe3730001, 'marker guard: cmn r3, #1');

  // Position: (W/2 - 59 + markerX, H/2 - 63 + markerY) -> (141 + markerX, 57 + markerY)
  assert.equal(guestW32(0x000b4608), 0xe242203b, 'marker X: sub r2, r2, #0x3b');
  assert.equal(guestW32(0x000b460c), 0xe243303f, 'marker Y: sub r3, r3, #0x3f');

  // Sprite Frame: frame 4 @0xb45f0
  assert.equal(guestW32(0x000b45f0), 0xe3a04004, 'marker frame 4: mov r4, #4');
  assert.equal(guestBlTarget(0x000b4624), 0x0009e6d4, 'calls DrawEffect for marker');
});

/* =========================================================================
 * 5. TOUCH DISPATCH & CLOSE FLOW
 * ========================================================================= */

test('rop4 minimap touch: release dispatches ONLY on comp 12 (00_c_close)', () => {
  // MiniMap::onReleasedComponent @0xb4290:
  // cmp r1, #0xc @0xb4298 -> only comp 12 fires
  // beq @0xb42b0 @0xb42a8
  // pop {r4, r5, r6, pc} @0xb42ac -> non-12 silently ignored
  assert.equal(guestW32(0x000b4298), 0xe351000c, 'cmp r1, #0xc');
  assert.equal(guestBranchTarget(0x000b42a8), 0x000b42b0, 'beq to comp-12 arm');
  assert.equal(guestW32(0x000b42ac), 0xe8bd8070, 'pop return for all other comps');

  // Comp 12 arm: hides comps 9, 11, 12, sets comp 8 action 0xe (close motion)
  assert.equal(guestW32(0x000b42e0), 0xe3a01008, 'comp 8 action');
  assert.equal(guestW32(0x000b42e4), 0xe3a0200e, 'motion 0xe (close motion)');
  assert.equal(guestBlTarget(0x000b42ec), 0x000492e4, 'calls UI_SetComponentAction');

  // Sound 0x652 @0xb42f4..0xb430c
  assert.equal(guestW32(0x000b42f4), 0xe3a01e65, 'mov r1, #0x650');
  assert.equal(guestW32(0x000b42f8), 0xe2811002, 'add r1, r1, #2 (sound 0x652)');
  assert.equal(guestBlTarget(0x000b430c), 0x000c9574, 'calls SoundMgr::PlaySound');

  // Tails to touch reset @0x97d98 with NO direct ChangeFrame
  assert.equal(guestBranchTarget(0x000b4314), 0x00097d98, 'tails to touch reset tail');
});

test('rop4 minimap touch: sprite-end (8, 0xe) triggers ChangeFrame(3, 2) = verb 3 POP', () => {
  // MiniMap::UI_OnSpriteEndFrame @0xb4214:
  // cmp r1, #8 @0xb4214
  // cmp r2, #0xe @0xb4234 (close motion)
  // mov r0, #3 @0xb423c
  // mov r1, #2 @0xb4240
  // b ChangeFrame @0x97bc8 @0xb4248
  assert.equal(guestW32(0x000b4214), 0xe3510008, 'cmp r1, #8');
  assert.equal(guestW32(0x000b4234), 0xe352000e, 'cmp r2, #0xe');
  assert.equal(guestW32(0x000b423c), 0xe3a00003, 'mov r0, #3');
  assert.equal(guestW32(0x000b4240), 0xe3a01002, 'mov r1, #2');
  assert.equal(guestBranchTarget(0x000b4248), 0x00097bc8, 'calls ChangeFrame(3, 2)');

  // ChangeFrame(3, 2) corresponds to verb 3 ReturnFrame POP @0x4a138
  assert.equal(ROP4_VERBS[3].method, 'BaseFrame::ReturnFrame');
  assert.equal(ROP4_VERBS[3].addr, '0x4a138');
  assert.equal(ROP4_VERBS[3].semantics, 'pop');
});

/* =========================================================================
 * 6. DEFECT COMPARISON (DEFECT-GREEN WITH "FIX MEANS" LINES)
 * ========================================================================= */

test('rop4 minimap DEFECT 1 MOVED (was ABSENT): pack 4 minimap renderer built at src/render/rop4/minimap.js', () => {
  // The renderer is now BUILT (this job): src/render/rop4/minimap.js paints
  // the 400x240 minimap (clear 0xff000000, 0xff6e685c fill, map picture,
  // marker, three text lines) and src/ui/rop4/minimap.js wires the close.
  // The app.js MOUNT stays a reported DIFF (spec-content/minimap-build.md).
  // fix means / MOVE BACK means: deleting src/render/rop4/minimap.js
  // re-creates the renderer-ABSENT state this test pinned at decode time.
  const files = fs.readdirSync(path.join(ROOT, 'src', 'render', 'rop4'));
  const minimapRenderers = files.filter((f) => /minimap/i.test(f));
  assert.deepEqual(minimapRenderers, ['minimap.js'], 'minimap renderer built at src/render/rop4/minimap.js');
});

test('rop4 minimap DEFECT 2 FIXED: extendRoP4State models the gd+0x16AE visited bank (miniMapBytes4)', () => {
  // Native stamps gd+0x16AE (10 bytes, 1-bit LSB-first) on room entry in Init @0xb4804.
  // [rop4-parity-saves] The "fix means" of this pin landed: state4.js models the 10-byte visited bank
  // (`miniMapBytes4`, the Common record's +0x5d lane — `memcpy rec+0x5d <- gd+0x16ae len 0xa @0x8e338`,
  // `FS_LoadCommonDGameData @0x8d5a8-@0x8d5b0` — written by `SetMiniMapSwitch @0x92dfc`, which awards
  // mission 19; src/game/rop4/common4.js, Unicorn vectors tests/fixtures/rop4-parity-saves/common-vectors.json).
  const s = extendRoP4State({});
  assert.equal(s.saveByte4, 0, 'saveByte4 exists in port state');
  const minimapLanes = Object.keys(s).filter((k) => /minimap/i.test(k));
  assert.deepEqual(minimapLanes, ['miniMapBytes4'], 'the visited bank gd+0x16AE is modelled in state');
  assert.deepEqual(s.miniMapBytes4, new Array(10).fill(0));
});

test('rop4 minimap DEFECT 3 MOVED (was unserved): map images df2188_0..df2194_0 and marker df2195_0 staged', () => {
  // STAGED as loose-id UI rows by the minimap staging (MiniMap::LoadMiniMapImg
  // @0xb41d8, 0x88c base). A move BACK to unserved means the staging was
  // reverted and the (2,15) frame has no map/marker bytes to blit (the wired
  // paint throws "map picture record df2194_0 not handed in").
  const stagedManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'images', 'manifest.json'), 'utf8'));
  const unref = new Set(stagedManifest.coverage.unreferenced);
  for (const img of ['df2188_0', 'df2189_0', 'df2194_0', 'df2195_0']) {
    assert.ok(!unref.has(img), `${img} no longer sits in the unreferenced list (staged)`);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', `${img}.json`)), `${img} staged file on disk`);
  }
});
