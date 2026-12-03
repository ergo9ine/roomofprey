// Consolidated unit suite (15 source files): tests/unit/rop4/rop4-domain-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { decodeFunctionChunk } from '../../../src/game/script.js';
import { setSwitchEvent } from '../../../src/game/state.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/core/cond.js';
import { equipRoP4CostumeSet, getRoP4CostumePart, getRoP4HaveCostume, makeRoP4CostumeBanks, ROP4_COSTUME_EQUIP_BYTES, ROP4_COSTUME_HAVE_BYTES, ROP4_COSTUME_MISSION_ID, roP4CostumeSetsMission6, roP4CostumeSlotOwned, roP4CostumeSlotParts, setRoP4CostumePart, setRoP4HaveCostume } from '../../../src/packs/rop4/core/costume.js';
import { condFuncRefs, CURSOR4_IMMEDIATES, cursorCell4, cursorCenter4, cursorTapAction4, doingOkKey4, dragCursor4, inPressBand4, makeCursor4, pressCursor4, pressOkKey4, releaseCursor4, resetCursorForCamera4, resetCursorForOp4, resetCursorForSceneLoad4, resolveEvtIdx, tapPlacement, unlatchCursor4 } from '../../../src/packs/rop4/core/events.js';
import { tapAction4 } from '../../../src/packs/rop4/core/input.js';
import { CHECK_PHASES_ROP4, colAniOf, CURSOR_COL_ROP4, cursorRect4, doorsOf, findOp80Targets, TRIGGER_OK_ROP4, zonesOf } from '../../../src/packs/rop4/core/map-file.js';
import { CONDITION_NAMES_ROP4, CONDITION_WIDTHS_ROP4, FUNCTION_WIDTHS_ROP4, ROP4_GEOMETRY } from '../../../src/packs/rop4/core/opcode.js';
import { ROP4_EXCLUDED_LANES } from '../../../src/packs/rop4/core/save.js';
import { decodeRoP4Condition, decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { decodeRoP4MapFile } from '../../../src/packs/rop4/core/scene.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { buildRoP4CollectionModel, setRoP4EndSwitch } from '../../../src/packs/rop4/legacy-v1/render/collection.js';
import { buildRoP4CostumePage, COSTUME_SCENE18_BLOBS, hitRoP4Costume, paintRoP4CostumePage, ROP4_COSTUME_FRAME, ROP4_COSTUME_SET06 } from '../../../src/packs/rop4/legacy-v1/render/costume.js';
import { ROP4_GALLERY_DETAIL } from '../../../src/packs/rop4/legacy-v1/render/gallery.js';
import { createRoP4CollectDetailController } from '../../../src/packs/rop4/legacy-v1/ui/collectdetail.js';
import { createRoP4CostumeController, ROP4_COSTUME_SFX } from '../../../src/packs/rop4/legacy-v1/ui/costume.js';
import { createRoP4GalleryController } from '../../../src/packs/rop4/legacy-v1/ui/gallery.js';
import { BACK_AFFORDANCE_ROP4, CHARACTER_MENU_DEST_ROP4, CONTROLS_ROP4, hitIngameControl4, KEY_ROP4, KEYWORD_PRESS_ROP4, KEYWORD_SELECT_LADDER_ROP4, LAYOUT_STRUCT_ROP4, MENU_FAIL_CLOSED_ROP4, MENUFRAME_SELECT_ROP4, menuGateOpen4, MOVIE_SKIP_ARM_ROP4, movieSkipArm4, SCENE_BUTTONS_ROP4, SCREEN_ROP4, SELECT_MENU_ROP4, SELECT_SYSTEM_MENU_ROP4, SKIP_REFUSE_WAIT4, skipDispatch4, skipRefusedWait4, SUBMENU_COMP_ROP4, touchInRegion4, UISCENE_BLOB_ROP4, UNKNOWN_RECT_ROP4 } from '../../../src/packs/rop4/render/controls.js';
import { buildRoP4CursorPaint4, cursorArtRecordName4, ROP4_CURSOR_COL, ROP4_CURSOR_PAINT_FORMAT, ROP4_UNKNOWN_CURSOR_ART } from '../../../src/packs/rop4/render/cursor.js';
import { layoutRoP4CaptionLines, layoutRoP4Dialogue, ROP4_DIALOGUE_BG_INSET, ROP4_DIALOGUE_BODY_PITCH, ROP4_DIALOGUE_MODE2_MAXLINES, ROP4_DIALOGUE_MODE2_PITCH, rop4DialogueBoxInset, rop4DialogueMode2Rows, rop4DialogueTextY, wrapRoP4TextToWidth } from '../../../src/packs/rop4/render/dialogue.js';
import { backendArm, blTarget, bTarget, drawMXFontSlot, DRAWPATH_CHAIN, DRAWPATH_LIVE_ADDR, DRAWPATH_STUB_ADDR, DRAWPATH_STUB_WORDS, DRAWPATH_VT_GRAPHICS, DRAWPATH_VT_SLOT_DRAWMXFONT, DRAWPATH_VT_TEXTRENDERER, ROP4_DRAWPATH_VERDICT } from '../../../src/packs/rop4/render/drawpath.js';
import { collectPopupCgAsset, iconThumbsCgAsset, mapSliverCgAsset, ROP4_CG_EFFECT_ASSETS, titlePlatesCgAsset } from '../../../src/packs/rop4/render/images.js';
import { parseRoP4Markup } from '../../../src/packs/rop4/render/markup.js';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop4-collectdetail-faithful.test.js ---
await __suiteDescribe("rop4-collectdetail-faithful", async () => {
/** Pack-4 CollectDetail frame (2,6) faithfulness: paint and touch audit
 *  against the NATIVE words in .analysis/rop4/native/libroomofprey4.arm32
 *  (VA == file offset) and the shipped scene-6 blob in df1882_0
 *  (.analysis/rop4/analysis/records/0980-e7806031.bin).
 *
 *  READ-ONLY job: defects in the current port are pinned GREEN (documenting
 *  the wrong/missing behaviour) with "FIX MEANS" lines.
 *
 *  ARM jump tables start at PC+8: every `addls pc,pc,rX,lsl#2` pin asserts
 *  base == addls+8 and the +4 fall-through slot is the DEFAULT (never case 0).
 *  Applied to:
 *  - CreateFrame @0x97fac (base 0x97fb4)
 *  - CreateFrame scene setup @0x98090 (base 0x98098)
 *  - CollectDetail::Init @0x54a1c (base 0x54a24)
 *  - CollectDetail::PD_SetInfo @0x535c4 (base 0x535c8)
 *  - CollectDetail::onReleasedComponent @0x54164 (base 0x5416c)
 *
 *  Classifications:
 *  - IMMEDIATE: comp bounds, color immediates (0xff000000, 0x260b00, 0xbe),
 *    geometry offsets (+24, -62, -76, -27, -5, +25, max wrap 220), ChangeFrame args
 *  - CONSTANT-RAM: jump tables, color pool (#222222, #cbc4ba, #645a4e, #948b7f),
 *    format string "%02d." @0xe4a98, scene-6 blob in df1882_0, CSVData ending catalog df1588
 *  - DEVICE-DERIVED: display halves (W/2, H/2) read live from graphics context
 *    ([graphics+0x20] >> 1, [graphics+0x24] >> 1) — never baked.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const SCENEBIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-collectdetail-faithful', 'collectdetail.json'), 'utf8'));

const u32 = (va) => P4BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16)}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* ---------------- 1. Fixture binary word parity ---------------- */

test('collectdetail fixture: every native word matches libroomofprey4.arm32 byte-for-byte', () => {
  for (const [va, word] of Object.entries(FIX.wordTable)) {
    const actual = u32(parseInt(va, 16)).toString(16).padStart(8, '0');
    assert.equal(actual, word, `word @${va}`);
  }
});

/* ---------------- 2. PC+8 on every dispatch ---------------- */

test('PC+8: all five CollectDetail dispatches use addls+8 as table base and addls+4 as DEFAULT', () => {
  for (const spec of FIX.appliedPcPlus8) {
    const addls = parseInt(spec.addls, 16);
    const base = parseInt(spec.base, 16);
    const def = parseInt(spec.def, 16);
    assert.equal(u32(addls) >>> 8, 0x908ff1, `addls pc,pc,rX,lsl#2 @${spec.addls}`);
    assert.equal(base, addls + 8, `base = addls+8 @${spec.addls} (PC+8 applied)`);
    assert.equal(branchTarget(addls + 4), def, `DEFAULT slot (+4) @${hx(addls + 4)} -> @${spec.def}`);
  }
});

/* ---------------- 3. Locate: Frame 6 ctor & scene setup ---------------- */

test('locate: CreateFrame @0x97f88 sub-index 6 builds CollectDetail with scene 6', () => {
  // Jump table at 0x97fac, base 0x97fb4. Sub-index 6 is slot 0x97fcc.
  assert.equal(branchTarget(0x97fcc), 0x98648, 'sub-index 6 arm @0x97fcc -> @0x98648');
  // At 0x98648: allocates 0xe8 (232) bytes, calls CollectDetail ctor @0x54e88
  assert.equal(u32(0x98650), 0xe3a000e8, 'mov r0, #0xe8 @0x98650 (alloc 232 bytes)');
  assert.equal(branchTarget(0x98654), 0x61514, 'bl malloc/new @0x98654');
  assert.equal(branchTarget(0x9865c), 0x54e88, 'bl CollectDetail ctor @0x9865c');

  // Scene setup table at 0x98090, base 0x98098. Sub-index 6 is slot 0x980b0.
  assert.equal(branchTarget(0x980b0), 0x98288, 'scene setup arm 6 @0x980b0 -> @0x98288');
  assert.equal(u32(0x9828c), 0xe3a01006, 'mov r1, #6 @0x9828c (UI scene 6)');
  assert.equal(branchTarget(0x98294), 0x4a2d0, 'bl UI_CreateUIScene(frame, 6, 0) @0x98294');
});

/* ---------------- 4. Locate: UI Scene 6 in df1882_0 ---------------- */

test('locate: UI scene 6 (6_COLLEC_DTAIL) in df1882_0 has 20 components at offset 5040..5611', () => {
  // Header: name (14) + groupCount (2) + sceneCount (1) = 17 bytes
  const sceneCount = SCENEBIN.readUInt8(17);
  assert.equal(sceneCount, 27, '27 UI scenes total');

  // Walk to scene 6
  let offset = 18;
  for (let i = 0; i < 6; i++) {
    const nlen = SCENEBIN.readUInt8(offset);
    offset += 1 + nlen + 1; // nlen + name + flag
    const ccount = SCENEBIN.readUInt8(offset);
    offset += 1;
    for (let c = 0; c < ccount; c++) {
      const cnamelen = SCENEBIN.readUInt8(offset);
      offset += 1 + cnamelen + 4; // namelen + name + x + y
      const fcount = SCENEBIN.readUInt8(offset + 4);
      offset += 5 + fcount * 8 + 1; // wp, hp, art, act, fc + frames + subcount
    }
  }

  assert.equal(offset, FIX.scene.startOffset, 'scene 6 starts at byte offset 5040 (0x13b0)');
  const sNamelen = SCENEBIN.readUInt8(offset);
  const sName = SCENEBIN.subarray(offset + 1, offset + 1 + sNamelen).toString('latin1').replace(/\0/g, '').trim();
  assert.equal(sName, '6_COLLEC_DTAIL');
  const compCount = SCENEBIN.readUInt8(offset + 1 + sNamelen + 1);
  assert.equal(compCount, 20, 'scene 6 has 20 components');

  // Verify all 20 component names, wire art, and frames
  let cOffset = offset + 1 + sNamelen + 2;
  for (let c = 0; c < 20; c++) {
    const expected = FIX.scene.comps[c];
    const cnlen = SCENEBIN.readUInt8(cOffset);
    const cname = SCENEBIN.subarray(cOffset + 1, cOffset + 1 + cnlen).toString('latin1').replace(/\0/g, '').trim();
    assert.equal(cname, expected.name, `comp ${c} name`);
    const art = SCENEBIN.readUInt8(cOffset + 1 + cnlen + 6);
    assert.equal(art, expected.art, `comp ${c} art`);
    const fc = SCENEBIN.readUInt8(cOffset + 1 + cnlen + 8);
    assert.equal(fc, expected.frames, `comp ${c} frame count`);
    if (fc > 0) {
      const dx = SCENEBIN.readInt16LE(cOffset + 1 + cnlen + 9);
      const dy = SCENEBIN.readInt16LE(cOffset + 1 + cnlen + 11);
      const w = SCENEBIN.readInt16LE(cOffset + 1 + cnlen + 13);
      const h = SCENEBIN.readInt16LE(cOffset + 1 + cnlen + 15);
      assert.equal(dx, expected.dx, `comp ${c} dx`);
      assert.equal(dy, expected.dy, `comp ${c} dy`);
      assert.equal(w, expected.w, `comp ${c} w`);
      assert.equal(h, expected.h, `comp ${c} h`);
    }
    cOffset += 1 + cnlen + 9 + fc * 8 + 1;
  }
  assert.equal(cOffset, FIX.scene.endOffset, 'scene 6 ends at byte offset 5611 (0x15eb)');
  assert.equal(cOffset - offset, FIX.scene.byteSize, 'scene 6 size is 571 bytes');
});

/* ---------------- 5. Locate: Init ending selector ---------------- */

test('locate: CollectDetail::Init @0x54954 picks ending via ColEnd::CE_GetAttainment @0xd2bb4', () => {
  // Jump table at 0x54a1c, base 0x54a24. ColEnd (caller frame 8) is arm 3 (8 - 5 = 3): slot 0x54a30.
  assert.equal(branchTarget(0x54a30), 0x54af0, 'arm 3 (caller frame 8 ColEnd) -> @0x54af0');
  // At 0x54af0: calls ColEnd::CE_GetAttainment @0xd2bb4 (reads [ColEnd+0x86]), stores into [this+0xe2]
  assert.equal(branchTarget(0x54b04), 0xd2bb4, 'bl ColEnd::CE_GetAttainment @0x54b04');
  assert.equal(u32(0x54b10), 0xe1c40eb2, 'strh r0, [r4, #0xe2] @0x54b10 (selected ending id stored in frame)');
  // Tails to PD_SetInfo(this, caller, -1) @0x53558
  assert.equal(branchTarget(0x54aec), 0x53558, 'b PD_SetInfo @0x54aec');
});

/* ---------------- 6. Locate: Readers (text, art, state) ---------------- */

test('locate: readers — CSVData table stride 24, art tailU16, GetSwitchEnd 2-bit bank with SetSwitchEnd 2', () => {
  // ColEnd arm in PD_SetInfo at 0x535d8 -> @0x538dc
  assert.equal(branchTarget(0x535d8), 0x538dc, 'ColEnd arm in PD_SetInfo @0x535d8 -> @0x538dc');

  // State reader: GetSwitchEnd @0x90458
  assert.equal(branchTarget(0x53928), 0x90458, 'bl GetSwitchEnd @0x53928');
  assert.equal(u32(0x53938), 0xe5c430dd, 'strb r3, [r4, #0xdd] @0x53938 (unlocked flag = 1)');
  assert.equal(u32(0x5393c), 0x05c400dd, 'strbeq r0, [r4, #0xdd] @0x5393c (locked flag = 0 if switch == 0)');

  // Seen-mark: if switch == 1, writes SetSwitchEnd(id, 2) @0x92f7c
  assert.equal(branchTarget(0x5397c), 0x92f7c, 'bl SetSwitchEnd(id, 2) @0x5397c (seen transition)');

  // Title formatting: sprintf(buf, "%02d.", id + 1)
  assert.equal(u32(0x539d4), 0xe2822001, 'add r2, r2, #1 @0x539d4 (1-indexed display id)');
  assert.equal(branchTarget(0x539d8), 0xdb988, 'bl sprintf @0x539d8');
  assert.equal(branchTarget(0x53a08), 0x363cc, 'bl strcat(buf, title) @0x53a08');

  // Locked description: stored in [this+0xcc]
  assert.equal(u32(0x53a3c), 0xe58420cc, 'str r2, [r4, #0xcc] @0x53a3c (locked description pointer)');
  // Unlocked description: stored in [this+0xd0]
  assert.equal(u32(0x53a58), 0xe58400d0, 'str r0, [r4, #0xd0] @0x53a58 (unlocked description pointer)');

  // Art: ldrh r3, [r3, #0x14] (tailU16 at offset 20 in 24-byte row)
  assert.equal(u32(0x53a68), 0xe1d331b4, 'ldrh r3, [r3, #0x14] @0x53a68 (tailU16 art id)');
  assert.equal(u32(0x53a78), 0xe1c43eb0, 'strh r3, [r4, #0xe0] @0x53a78 (stored in [this+0xe0])');
  assert.equal(branchTarget(0x53a88), 0x493c8, 'bl UI_SetComponentVisible(13, 1) @0x53a88 (art comp 13 enabled)');
});

/* ---------------- 7. Paint: PreRender & PostRender live-halves anchors ---------------- */

test('paint: PreRender @0x53390 clears opaque black; PostRender @0x5438c anchors text on live halves', () => {
  // PreRender: 0xff000000 (opaque black) FillRect
  assert.equal(u32(0x533a4), 0xe3a014ff, 'mov r1, #0xff000000 @0x533a4 (opaque black)');
  assert.equal(u32(0x533b0), 0xe5942024, 'ldr r2, [r4, #0x24] @0x533b0 (graphics height live)');
  assert.equal(u32(0x533b4), 0xe5943020, 'ldr r3, [r4, #0x20] @0x533b4 (graphics width live)');

  // PostRender:
  // Title text: W/2 + 0x18, H/2 - 0x3e
  assert.equal(u32(0x543ec), 0xe28bb018, 'add fp, fp, #0x18 @0x543ec (X = W/2 + 24)');
  assert.equal(u32(0x543f0), 0xe249903e, 'sub sb, sb, #0x3e @0x543f0 (Y = H/2 - 62)');
  assert.equal(branchTarget(0x5441c), 0x7d8ec, 'bl DrawTextOutline @0x5441c (title)');

  // Locked text: X = W/2 - 0x4c, Y = H/2 - 0x1b
  assert.equal(u32(0x54430), 0xe3a01826, 'mov r1, #0x260000 @0x54430 (color 0x260b00)');
  assert.equal(u32(0x54434), 0xe2811c0b, 'add r1, r1, #0xb00 @0x54434 (color 0x260b00)');
  assert.equal(u32(0x5446c), 0xe241104c, 'sub r1, r1, #0x4c @0x5446c (X = W/2 - 76)');
  assert.equal(u32(0x54470), 0xe242201b, 'sub r2, r2, #0x1b @0x54470 (Y = H/2 - 27)');

  // Unlocked description: X = W/2 - 0x4c, Y = H/2 - 5, max wrap width 0xdc (220)
  assert.equal(u32(0x544e0), 0xe241104c, 'sub r1, r1, #0x4c @0x544e0 (X = W/2 - 76)');
  assert.equal(u32(0x544e8), 0xe2422005, 'sub r2, r2, #5 @0x544e8 (Y = H/2 - 5)');
  assert.equal(u32(0x544ec), 0xe3a030dc, 'mov r3, #0xdc @0x544ec (max wrap width = 220)');
  assert.equal(branchTarget(0x544f4), 0x7d520, 'bl DrawWrappedText @0x544f4');

  // Picture zoom view: dim alpha 0xbe (190), picture at W/2 + 25, H/2, comp 14 on top
  assert.equal(u32(0x54508), 0xe3a000be, 'mov r0, #0xbe @0x54508 (dim alpha 190)');
  assert.equal(u32(0x54548), 0xe2822019, 'add r2, r2, #0x19 @0x54548 (X = W/2 + 25)');
  assert.equal(branchTarget(0x54558), 0x9e7a8, 'bl DrawImage @0x54558');
  assert.equal(u32(0x54564), 0xe3a0200e, 'mov r2, #0xe @0x54564 (comp 14 04_c_back)');
  assert.equal(branchTarget(0x54570), 0x49964, 'b UI_DrawSingleComponent(comp 14) @0x54570');
});

/* ---------------- 8. Touch: onReleasedComponent jump table ---------------- */

test('touch: onReleasedComponent @0x54120 12-slot jump table maps comps 4..15 with NO native SFX', () => {
  // Gate: comp 0xe (14 back) when zoomed
  assert.equal(u32(0x54140), 0xe351000e, 'cmp r1, #0xe @0x54140');
  // Jump table at 0x54164, base 0x5416c
  assert.equal(u32(0x5415c), 0xe2466004, 'sub r6, r6, #4 @0x5415c (comp - 4)');
  assert.equal(u32(0x54160), 0xe356000b, 'cmp r6, #0xb @0x54160 (12 slots: comps 4..15)');
  assert.equal(u32(0x54164), 0x908ff106, 'addls pc, pc, r6, lsl #2 @0x54164 (base 0x5416c)');

  // Verify all 12 arms
  const expectedTargets = [
    0x541d8, // comp 4: ChangeFrame(5, 4) ProfileBase
    0x541ec, // comp 5: ChangeFrame(5, 7) Keyword
    0x54290, // comp 6: ChangeFrame(5, 8) ColEnd
    0x542d0, // comp 7: ChangeFrame(5, 9) Mission
    0x54200, // comp 8: inert (04_c_titlbg)
    0x541b4, // comp 9: paging (04_c_nextp)
    0x541b4, // comp 10: paging (04_c_prep)
    0x542b8, // comp 11: prev ending (PD_SetInfo 0xb)
    0x54264, // comp 12: next ending (PD_SetInfo 0xc)
    0x54208, // comp 13: art zoom ChangeFrame(2, 2)
    0x54240, // comp 14: back -> ChangeFrame(3, caller)
    0x542a4, // comp 15: close -> ChangeFrame(4, 2) TopState
  ];

  expectedTargets.forEach((target, i) => {
    const slot = 0x5416c + i * 4;
    assert.equal(branchTarget(slot), target, `comp ${i + 4} slot @${hx(slot)} -> @${hx(target)}`);
  });

  // Verify ChangeFrame targets in arm bodies
  assert.equal(u32(0x541dc), 0xe3a01004, 'comp 4 -> ChangeFrame(5, 4) ProfileBase @0x541dc');
  assert.equal(u32(0x541f0), 0xe3a01007, 'comp 5 -> ChangeFrame(5, 7) Keyword @0x541f0');
  assert.equal(u32(0x54294), 0xe3a01008, 'comp 6 -> ChangeFrame(5, 8) ColEnd @0x54294');
  assert.equal(u32(0x542d4), 0xe3a01009, 'comp 7 -> ChangeFrame(5, 9) Mission @0x542d4');
  assert.equal(u32(0x542a8), 0xe3a01002, 'comp 15 -> ChangeFrame(4, 2) TopState @0x542a8');
  assert.equal(u32(0x54308), 0xe3a00002, 'comp 13 -> ChangeFrame(2, 2) picture view @0x54308');
  assert.equal(u32(0x542e4), 0xe3a00003, 'comp 14 -> ChangeFrame(3, caller) pop @0x542e4');
});

/* ---------------- 9. Port comparison: Disagreements pinned GREEN ---------------- */

test('port comparison FIXED: CollectDetail (2,6) is built — the gallery cell tap opens the live detail route', () => {
  // FIXED (collectDetail build, collectdetail-build.md): the port HAS the
  // renderer (src/render/rop4/collectdetail.js: title "%02d."+CSV title,
  // table2 locked copy, df(531+tailU16)_0 pictures, zoom dim) + the
  // controller (src/ui/rop4/collectdetail.js: the @0x54120 table,
  // SetSwitchEnd(id,2) iff 1, no SFX), and the gallery cell tap returns the
  // live route instead of the named fail-closed. Move BACK means: deleting
  // src/*/rop4/collectdetail.js x2 and restoring
  // ROP4_GALLERY_DETAIL_FAIL_CLOSED re-swallows the tap (the gallery
  // repaints, the detail never opens — collectdetail.md §5).
  const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  const bank = new Array(11).fill(0);
  setRoP4EndSwitch(bank, 25, 1);
  const model = buildRoP4CollectionModel({ endings: CONTENT.endings, endingBank: bank });
  const ctl = createRoP4GalleryController({ model, endingBank: bank, tab: 3 });

  // Former disagreement 1+2: the renderer exists and the locked copy resolves.
  const tap = ctl.tapCell(0); // filtered list [25] -> id 25 (gallery writes 2 @0xd4c8c)
  assert.equal(tap.action, 'collect-detail');
  assert.ok(!('paintFailClosed' in tap), 'the named fail-closed is replaced by the live route');
  const detail = createRoP4CollectDetailController({
    bank: tap.detail.bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: tap.detail.list, endingId: tap.detail.endingId, caller: 8, tab: tap.detail.tab, page: tap.detail.page,
  });
  const plan = detail.detailPlan({ w: 400, h: 240 });
  assert.equal(plan.texts.title.text, `26.${CONTENT.endings[25].title}`, 'sprintf "%02d." @0x539c0 strcat CSV title +4 @0x53a08');
  assert.equal(plan.texts.header.text, CONTENT.chars[0].job, 'locked copy = table2 [0x1c] + cat*24 + 0xc @0x53a38 (ending 25 category 0)');
  assert.equal(plan.texts.body.text, CONTENT.endings[25].dsc, 'unlocked description +12 -> [0xd0] @0x53a58');
  assert.equal(plan.image.record, 'df619_0', 'LoadGbm(531+88) @0x540d4');

  // Former disagreement 3: the tap carries the native STATE transition.
  assert.deepEqual(ROP4_GALLERY_DETAIL.changeFrame, [2, 6]);
  assert.equal(ROP4_GALLERY_DETAIL.screen, 'CollectDetail');
  assert.deepEqual(tap.changeFrame, [2, 6]);

  // Player experience now: the tap opens CollectDetail (2,6) — title, copy,
  // picture zoom, prev/next, back to the gallery; the app.js mount DIFF is
  // reported in collectdetail-build.md §5 (app.js belongs to another writer).
});

/* ---------------- 10. Classifications ---------------- */

test('classifications: IMMEDIATE, CONSTANT-RAM, and DEVICE-DERIVED correctly categorized', () => {
  assert.ok(FIX.classifications.IMMEDIATE.length >= 8);
  assert.ok(FIX.classifications['CONSTANT-RAM'].length >= 8);
  assert.ok(FIX.classifications['DEVICE-DERIVED'].length >= 1);
  for (const item of FIX.classifications['DEVICE-DERIVED']) {
    assert.ok(item.includes('live') && item.includes('halves'), 'device-derived must be live halves');
  }
});

/* ---------------- 11. Phone-case blindness ---------------- */

test('phone-case blindness: headless tests walk op111 script unlocks but never test CollectDetail (2,6)', () => {
  const headlessContent = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-cases.mjs'), 'utf8');
  // Headless cases test ending scripts in-game (op111) and assert no gameover,
  // but NEVER tap a gallery cell or enter CollectDetail (2,6).
  assert.ok(headlessContent.includes('rop4EndingWalk39'), 'headless has script ending walk');
  assert.ok(!headlessContent.includes('CollectDetail'), 'headless has NO CollectDetail test');
  assert.ok(!headlessContent.includes('collect-detail'), 'headless has NO collect-detail tap test');
});
});

// --- tests/rop4-cond8.test.js ---
await __suiteDescribe("rop4-cond8", async () => {
/** GAME-PACK 4 (RoP4) cond-8 dynamic dispatch: banks 466/467/469/470 + scene 91.
 *
 * What this proves (all native reads re-decoded for this port — case bodies,
 * never recon labels; full write-up in `.analysis/rop4/spec-scene/cond8.md`):
 *  - cond 8 (`checkParamValue @0x8bd18`, tail `b @0x909a4`): s8
 *    `mem = [g90+op0+0x2fa]`, s8 threshold op1, s8 mode op2; mode 0 ->
 *    `mem < threshold`, else `mem >= threshold`. Corpus: 141 sites, 132
 *    reachable, op0 {1,3,6,7,8,9}, op1 1..10, op2 {0:2, 1:139}.
 *  - The dispatch is first-true-wins over arms that AND several cond-8 GE
 *    tests: scene 91 reads cell 1 (C6: 9-arm ladder thresholds 6..1 + LT +
 *    else; C31: >=7 -> F66, >=1 -> F68, <1 -> F67); banks 466/467/469/470
 *    read cells 6/7/8/9 in C0 (22/22/16/17 arms, interleaved cond-3
 *    defaultSwTriple arms). The runtime chooser is the param bank itself.
 *  - Re-measured under the 101-op VM: all 132 reachable sites' own-arm
 *    func targets drain opcode-wise (11 chunks). Qualifications are pinned,
 *    not hidden: scene-91 C6/F2 carries the op35 tail-dispatch yield, and
 *    C31/F66 parks the op26 gameover hold BEFORE its op111[26] unlock.
 *  - A crafted save (fixture `crafted-save.json`, every cell inside the
 *    op116 [-10,10] clamp with an in-script producer) routes C31 -> F66
 *    live: gameover park, resolve, ending 26 unlocks. Ending 26 already
 *    arrives via the C30 derived route (replay SATISFIABLE ARRIVED), and no
 *    C0/C6/C31 arm target in any of the four banks carries op80/op26/op111,
 *    so the crafted save opens no scene or ending that is otherwise closed.
 *  - The one-shot shape IS present, on scene-91 entry, and it is observed
 *    through effects, never a state sample: entry 1 runs C0 -> F0
 *    (`paramAdd` [1,+4] 0->4 AND `eventSwitch` 782:=1 via op112[14,3,1]
 *    `SetSwitch70 @0x87d48`), which latches C0's own arm shut; entry 2
 *    re-routes to F1 with neither effect. Bank writebacks (F13+:
 *    op116[cell,+1] then op80) are the opposite shape — accumulators that
 *    re-fire, no consume.
 *
 * Reads only besides the owned files: the committed scenario fixture, the
 * cond-sites census, the sibling-owned VM (imported, never edited).
 * No image is opened anywhere (hard rule).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/rop4-scenario/scenario.json`, 'utf8')));
const sites = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/rop4-conds/cond-sites.json`, 'utf8')).sites;
const dispatchMap = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/rop4-cond8/dispatch-map.json`, 'utf8'));
const crafted = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/rop4-cond8/crafted-save.json`, 'utf8'));

// 101 implemented ops: everything except the 20 fail-closed ones (STATUS §2).
const UNIMPL = new Set([8, 13, 29, 30, 31, 32, 43, 62, 65, 70, 83, 84, 85, 86, 87, 95, 96, 98, 99, 100]);

const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const unitOf = (kind, id) => (kind === 'scene' ? scenario.byScene.get(id) : scenario.bySystem.get(id));
const armsOf = (unit, cid) => {
  const chunk = unit.conditions.chunks.find((c) => c.id === cid);
  const nodes = parseRoP4ConditionChunk(H(chunk.hex), unit.functions.chunks.length, {});
  return nodes.flatMap((n) => (n.kind === 'branch' ? n.branches : []));
};
const armText = (arm) => arm.map((n) => (n.kind === 'cond'
  ? `c${n.code}[${Array.from(n.operands)}]` : `F${n.id}`)).join(' ');
const opsOf = (unit, fid) => decodeFunctionChunk(
  H(unit.functions.chunks.find((c) => c.id === fid).hex), {}, ROP4_GEOMETRY,
).map((i) => i.opcode);
const blockersOf = (unit, fid) => [...new Set(opsOf(unit, fid).filter((o) => UNIMPL.has(o)))].sort((a, b) => a - b);

const asMap = (record, id) => ({
  id, imageId: 0, doors: [],
  functions: record.functions, conditions: record.conditions, strings: record.strings,
});
const freshSession = (records) => new RoP4GameSession({
  maps: records, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: { id: 4 }, clearCount: 0,
});
function settle(session, n = 600) {
  for (let i = 0; i < n && (session.wait !== null || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'showTitle') session.advanceShowTitle();
    else session.tick();
  }
  return session.wait;
}
const cond = (session, code, ops) => session.evaluateCondition(
  { code, operands: Uint8Array.from(ops), offset: 0 }, 0,
);

/* ------------------------- census denominator ------------------------- */

test('rop4 cond8 dispatch: census pins 141 sites / 132 reachable', () => {
  const c8 = sites.filter((s) => s.code === 8);
  assert.equal(c8.length, 141);
  assert.equal(c8.filter((s) => s.reachable).length, 132);
  assert.deepEqual([...new Set(c8.map((s) => s.ops[0]))].sort((a, b) => a - b), [1, 3, 6, 7, 8, 9]);
});

/* ------------------------- dispatch fixture drift ------------------------- */

test('rop4 cond8 dispatch: fixture matches the live parse (arm counts)', () => {
  const expect = { 'scene:91': ['C6', 'C31'], 'bank:466': ['C0'], 'bank:467': ['C0'], 'bank:469': ['C0'], 'bank:470': ['C0'] };
  for (const [key, chunks] of Object.entries(expect)) {
    const [kind, id] = key.split(':');
    const live = armsOf(unitOf(kind, Number(id)), Number(chunks[0].slice(1)));
    assert.ok(live.length > 0, `${key} parses`);
    for (const c of chunks) {
      const liveArms = armsOf(unitOf(kind, Number(id)), Number(c.slice(1)));
      const pinned = dispatchMap.chunks[key][c];
      assert.equal(liveArms.length, pinned.length, `${key} ${c} arm count`);
      assert.deepEqual(liveArms.map(armText), pinned.map((arm) => arm.map((n) => (n.func !== undefined
        ? `F${n.func}` : `c${n.cond}[${n.ops}]`)).join(' ')), `${key} ${c} arms`);
    }
  }
  assert.deepEqual(
    Object.fromEntries(Object.entries(dispatchMap.chunks).map(([k, v]) => [k,
      Object.keys(v).filter((x) => x[0] === 'C').map((c) => [c, v[c].length])])),
    {
      'scene:91': [['C6', 9], ['C31', 3]],
      'bank:466': [['C0', 22]],
      'bank:467': [['C0', 22]],
      'bank:469': [['C0', 16]],
      'bank:470': [['C0', 17]],
    },
  );
});

/* ------------------------- what the gate leads to ------------------------- */

test('rop4 cond8 dispatch: scene-91 C6 ladder thresholds 6..1 + LT + else', () => {
  const s91 = unitOf('scene', 91);
  assert.deepEqual(armsOf(s91, 6).map(armText), [
    'c2[1] F70',
    'c3[15,3,255,255,255,255] c8[1,6,1] F9',
    'c3[15,3,255,255,255,255] c8[1,5,1] F8',
    'c3[15,3,255,255,255,255] c8[1,4,1] F7',
    'c3[15,3,255,255,255,255] c8[1,3,1] F6',
    'c3[15,3,255,255,255,255] c8[1,2,1] F5',
    'c3[15,3,255,255,255,255] c8[1,1,1] F4',
    'c3[15,3,255,255,255,255] c8[1,1,0] F3',
    'F2',
  ]);
  assert.deepEqual(armsOf(s91, 31).map(armText), [
    'c8[1,7,1] F66',
    'c8[1,1,1] F68',
    'c8[1,1,0] F67',
  ]);
});

test('rop4 cond8 dispatch: bank C0 arms AND cells 6..9; writebacks carry op116 then op80', () => {
  // Spot-check the conjunction shape (every arm ANDs GE tests, first true wins).
  const b466 = unitOf('bank', 466);
  const arms = armsOf(b466, 0).map(armText);
  assert.equal(arms[1], 'c8[6,9,1] c8[7,9,1] c8[8,9,1] c8[9,9,1] F7');
  assert.equal(arms[21], 'F0');
  // Writeback funcs (C6..C9 arms): op116[cell,+1] then the op80 hop.
  // op80 operands are s16 LE: [39,1] = 295, [42,1] = 298, [38,1] = 294,
  // [40,1] = 296, [41,1] = 297, [47,1] = 303. Bank 469 is asymmetric in
  // the corpus itself (op1/op89/op116 agree inside each func, so this is
  // script shape, not a decode slip): its C8/C9 c3-arms (F22/F24) both
  // pump cell 7, leaving cells 8/9 to the else-arms (F21/F23).
  const writebacks = {
    466: { count: 4, cells: [6, 7, 8, 9], hops: [295] },
    467: { count: 4, cells: [6, 7, 8, 9], hops: [298] },
    469: { count: 8, cells: [6, 6, 7, 7, 7, 7, 8, 9], hops: [294, 296] },
    470: { count: 4, cells: [6, 7, 8, 9], hops: [297] },
  };
  for (const [bank, spec] of Object.entries(writebacks)) {
    const u = unitOf('bank', Number(bank));
    const f = dispatchMap.chunks[`bank:${bank}`].funcs;
    const hits = Object.entries(f).filter(([, v]) => v.op116 && v.op80);
    assert.equal(hits.length, spec.count, `bank-${bank} writeback func count`);
    assert.deepEqual(hits.map(([, v]) => v.op116[0][0]).sort((a, b) => a - b), spec.cells, `bank-${bank} pumped cells`);
    for (const [, v] of hits) assert.ok(spec.hops.includes(v.op80[0]), `bank-${bank} hop`);
    void u;
  }
});

/* ------------------------- chooser rule over the bank ------------------------- */

test('rop4 cond8 dispatch: GE/LT arms read live param cells (bank cells 6..9)', () => {
  const session = freshSession([{
    id: 700, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  }]);
  session.loadMap(700);
  session.game.paramBytes4 = [0, 0, 0, 0, 0, 0, 9, 6, 4, 3, 0, 0, 0, 0, 0];
  assert.equal(cond(session, 8, [6, 9, 1]), true); // bank-466 arm-1 head
  assert.equal(cond(session, 8, [7, 9, 1]), false);
  assert.equal(cond(session, 8, [8, 9, 1]), false);
  assert.equal(cond(session, 8, [9, 9, 1]), false);
  session.game.paramBytes4[7] = 9;
  session.game.paramBytes4[8] = 9;
  session.game.paramBytes4[9] = 9;
  assert.equal(cond(session, 8, [7, 9, 1]), true);
  assert.equal(cond(session, 8, [1, 1, 0]), true); // default-zero cell reads LT true
});

/* ------------------------- re-measure: 132/132 past the gate ------------------------- */

test('rop4 cond8 dispatch: re-measured 132/132 own-arm targets drain under 101 ops', () => {
  const reachable = sites.filter((s) => s.code === 8 && s.reachable);
  assert.equal(reachable.length, 132);
  const byChunk = new Map();
  for (const s of reachable) {
    const k = `${s.kind}:${s.id}:C${s.chunk}`;
    if (!byChunk.has(k)) byChunk.set(k, []);
    byChunk.get(k).push(s);
  }
  assert.equal(byChunk.size, 11);
  let drained = 0;
  const held = [];
  for (const [k, list] of byChunk) {
    const [kind, id, c] = k.split(':');
    const u = unitOf(kind, Number(id));
    const arms = armsOf(u, Number(c.slice(1)));
    for (const s of list) {
      const arm = arms.find((a) => a.some((n) => n.kind === 'cond' && n.code === 8
        && Array.from(n.operands).join(',') === s.ops.join(',')));
      assert.ok(arm, `${k} ${s.ops} sits in exactly one arm`);
      const target = arm.find((n) => n.kind === 'func').id;
      const blockers = blockersOf(u, target);
      if (blockers.length === 0) drained += 1;
      else held.push(`${k} [${s.ops}] -> F${target} halts at op${blockers}`);
    }
  }
  assert.deepEqual(held, [], 'no reachable cond-8 arm halts on an unimplemented op');
  assert.equal(drained, 132);
  // Qualifications, pinned not hidden: F2 yields through the op35
  // tail-dispatch (`mov r5,#1` HOLD released by MovieSkip @0x86968, never a
  // route block); F66 parks the op26 gameover hold BEFORE op111[26].
  const s91 = unitOf('scene', 91);
  assert.ok(opsOf(s91, 2).includes(35), 'scene-91 F2 carries the op35 yield');
  const f66 = opsOf(s91, 66);
  assert.ok(f66.includes(26) && f66.includes(111), 'scene-91 F66 parks gameover before ending unlock');
  assert.ok(f66.indexOf(26) < f66.indexOf(111), 'park precedes the unlock in F66');
});

/* ------------------------- transition observed, not sampled ------------------------- */

test('rop4 cond8 dispatch: bank-466 C6 -> F13 latches cell 6 and fires the 295 hop', () => {
  const b466 = unitOf('bank', 466);
  const session = freshSession([asMap(b466, 466)]);
  session.game.cursorType = 0; // C6 arm 0 needs cursor == 1; 0 falls to F13
  session.loadMap(466);
  assert.equal(settle(session), null, 'bank entry settles idle');
  const mark = session.effects.length;
  assert.equal(session.dispatchDynamicEvent(255, 6), true);
  // H1 `camera-effect-ops-collapse`: op89[1,2,2] no longer runs through —
  // SetEffCoverOut @0xa7e14 arms state 5 [+0xbc] := 2 and TickMovie-89
  // @0x87194 holds until SetCameraEffOff, so the latch waits for the ramp.
  assert.equal(session.snapshot().wait, 'camera', 'F13 parks at the op89 cover-out');
  assert.deepEqual(session.effects.slice(mark).filter((e) => e.type === 'paramAdd'), [],
    'op116 has not run behind the park');
  for (let i = 0; i < 8 && session.snapshot().wait === 'camera'; i += 1) session.tick();
  const ran = session.effects.slice(mark);
  // Past the release the dispatch runs synchronously through op116; the
  // op80 yield parks.
  assert.equal(session.snapshot().wait, 'yield', 'the park released into the op80 yield');
  assert.deepEqual(
    ran.filter((e) => e.type === 'paramAdd').map((e) => [e.id, e.delta, e.before, e.after]),
    [[6, 1, 0, 1]],
  );
  assert.equal(session.game.paramBytes4[6], 1);
  // One tick releases the op80 yield: the transition effect fires, then the
  // hop itself throws at the single-map harness boundary (map 295 is not a
  // shipped scene/bank). The effect — not the hop — is the assertion.
  try {
    settle(session);
  } catch (error) {
    assert.match(error.message, /unknown map 295/, 'hop targets map 295 past the harness');
  }
  const hop = session.effects.slice(mark).find((e) => e.type === 'transition');
  assert.deepEqual([hop.mapId, hop.targetMapId, hop.via], [466, 295, 'op80']);
});

test('rop4 cond8 dispatch: scene-91 entry one-shot latches its own arm shut', () => {
  const s91 = unitOf('scene', 91);
  const session = freshSession([asMap(s91, 91)]);
  session.loadMap(91);
  assert.notEqual(settle(session), undefined);
  const entry = session.effects.filter((e) => e.type === 'paramAdd' || e.type === 'eventSwitch');
  // C0 else-arm F0: op116[1,+4] (`SetParamValue @0x92ef8`) pumps cell 1 AND
  // op112[14,3,1] (`SetSwitch70 @0x87d48`) latches event 782 — the exact
  // switch C0 arm 0 tests (`c3[14,3,...]`).
  assert.deepEqual(entry.map((e) => e.type), ['paramAdd', 'eventSwitch']);
  assert.deepEqual([entry[0].id, entry[0].delta, entry[0].before, entry[0].after], [1, 4, 0, 4]);
  assert.deepEqual([entry[1].id, entry[1].value, entry[1].wrote], [782, 1, true]);
  assert.equal(session.game.paramBytes4[1], 4);
  const mark = session.effects.length;
  session.loadMap(91);
  settle(session);
  // Re-entry re-routes C0 -> F1: no pump, no latch write. Observed through
  // the effect stream (a state sample alone would show 4 either way).
  assert.deepEqual(
    session.effects.slice(mark).filter((e) => e.type === 'paramAdd' || e.type === 'eventSwitch'),
    [],
  );
  assert.equal(session.game.paramBytes4[1], 4);
});

/* ------------------------- crafted save: opens nothing new ------------------------- */

test('rop4 cond8 dispatch: crafted save round-trips byte-identical, native-shaped', () => {
  assert.equal(crafted.paramBytes4.length, 15, '15 s8 cells, save record +0x13B1 extent');
  assert.ok(crafted.paramBytes4.every((v) => Number.isInteger(v) && v >= -10 && v <= 10),
    'every cell inside the op116 clamp: a playthrough could write it');
  for (const lane of crafted.excludedLanes) assert.ok(ROP4_EXCLUDED_LANES.includes(lane), `${lane} stays excluded`);
  const synth = () => {
    const session = freshSession([{
      id: 7, imageId: 0, doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }]);
    session.enterMap(7);
    return session;
  };
  const session = synth();
  session.game.paramBytes4 = [...crafted.paramBytes4];
  const before = session.exportRoP4Checkpoint();
  const fresh2 = synth();
  fresh2.importRoP4Checkpoint(before);
  assert.deepEqual(fresh2.exportRoP4Checkpoint().paramBytes4, before.paramBytes4);
  assert.deepEqual(fresh2.game.paramBytes4, crafted.paramBytes4);
});

test('rop4 cond8 dispatch: crafted cell1=10 routes C31 -> F66, parks, resolves to ending 26', () => {
  const s91 = unitOf('scene', 91);
  const session = freshSession([asMap(s91, 91)]);
  session.loadMap(91);
  settle(session);
  session.game.paramBytes4[1] = 10; // the crafted-save arm: C31 arm 0 (1,7,1)
  assert.equal(session.dispatchDynamicEvent(255, 31), true);
  settle(session);
  assert.equal(session.wait, 'gameover', 'F66 parks the op26 hold before op111[26]');
  assert.ok(session.effects.some((e) => e.type === 'gameover' && e.via === 'op26'), 'park observed as an effect');
  assert.equal(session.pendingMapId, null, 'no scene opens on the way to the park');
  const mark = session.effects.length;
  session.resolveGameOver();
  settle(session);
  const ending = session.effects.slice(mark).find((e) => e.type === 'ending');
  assert.deepEqual([ending?.endingId, ending?.unlocked], [26, true], 'op111[26] fires past the resolved hold');
});

test('rop4 cond8 dispatch: no C0/C6/C31 arm target leaves its host (nothing new to open)', () => {
  // Every arm target in the five dispatch chunks stays intra-host: zero
  // op80 (scene transition), zero op26, zero op111 — except scene-91 F66
  // (op26 + op111[26], covered above; ending 26 already arrives via the
  // C30 derived route, replay SATISFIABLE ARRIVED). A crafted save can only
  // pick WHICH intra-host presentation runs, never a new scene or ending.
  const chunks = [['scene', 91, [6, 31]], ['bank', 466, [0]], ['bank', 467, [0]], ['bank', 469, [0]], ['bank', 470, [0]]];
  const leavers = [];
  for (const [kind, id, cids] of chunks) {
    const u = unitOf(kind, id);
    for (const cid of cids) {
      const targets = new Set(armsOf(u, cid).flatMap((a) => a.filter((n) => n.kind === 'func').map((n) => n.id)));
      for (const fid of targets) {
        const ops = opsOf(u, fid);
        const marks = [80, 26, 111].filter((o) => ops.includes(o));
        if (marks.length > 0 && !(kind === 'scene' && id === 91 && fid === 66)) {
          leavers.push(`${kind}:${id}:C${cid} -> F${fid} carries op${marks}`);
        }
      }
    }
  }
  assert.deepEqual(leavers, [], 'dispatch stays intra-host');
  // And the producers are in-script, so the satisfying values are
  // playthrough-reachable, not save-hack-only: scene-91 F0/F62-65 write
  // cell 1, banks 359-363/471-480 write cell 3, the four banks write 6..9.
  const f = dispatchMap.chunks['scene:91'].funcs;
  assert.deepEqual(f.F0.op116, [[1, 4]], 'entry pumps cell 1 without any save');
  assert.deepEqual(f.F64.op116, [[1, 1]], 'C30 re-pumps cell 1 in-script');
});
});

// --- tests/rop4-conds.test.js ---
await __suiteDescribe("rop4-conds", async () => {
/** GAME-PACK 4 (RoP4) missing-conds reversal: 7/8/12/13/16/17.
 *
 * What this proves (all native reads re-decoded from `libroomofprey4.arm32`
 * for this port — case bodies, never the shape; full write-up + VM diff in
 * `.analysis/rop4/spec-scene/conds.md`):
 *  - cond 8 (`checkParamValue @0x8bd18`, tail `b @0x909a4`): s8
 *    `mem = [g90+op0+0x2fa]`, s8 threshold op1, s8 mode op2; mode == 0 ->
 *    `mem < threshold`, mode != 0 -> `mem >= threshold`. Corpus: 141 sites
 *    (132 reachable), op0 {1,3,6..9}, op1 1..10, op2 {0:2, 1:139}.
 *    No script op writes cells 1..14 of the 15-cell save-persisted bank
 *    (loader `r2=#0xf` copies `@0x8d7d4/@0x8dad4/@0x8ea20`); op60 writes
 *    cell 0 only (zero cond-8 sites read it). The bank defaults to 0.
 *  - cond 7 (`keywordSwitchEq @0x8bcdc` -> `GetSwitchKeyword @0x90474`):
 *    gd+0x10b 2-bit MSB-first bank (`@0x8fe70` family); u8 op1 in {1,2} ->
 *    field != 0 (`@0x8be88` arm), else field == 0 (`rsbs/movlo` arm).
 *    Writer is op114 = SetSwitch number 0x72 (arm `@0x87d7c` via
 *    `SetSwitchKeyword @0x90494`, guard id <= 199); 267 corpus sites cover
 *    all 19 cond-7 test ids, hub keyword 0 latched by hub F28 `[0,0,1]`.
 *    Hub-163 C24 is a second lock (`cond7(0,1)` + func2 vs func28),
 *    independent of the C25 event lock (167..170 -> F25/F26) — but both
 *    C24 arms halt on unimplemented function ops today (F2 at op81,
 *    F28 at op114), so cond 7 alone opens no hub route.
 *  - conds 12/13/16/17 have ZERO corpus sites each (reproduced live
 *    below): native-shape-only, stay fail-closed with their case
 *    addresses (`@0x8bde0/@0x8be44/@0x8bb0c/@0x8bb54`). 16/17 are
 *    always-true map-reload effects (`@0xaab80/@0xaabf8` via `@0xaaa90`;
 *    no reader -> effect, not state).
 *  - unlock measurement: all 132 reachable cond-8 sites evaluate once the
 *    diff lands, but NO new scene or ending becomes reachable — every
 *    non-trivial target halts on unimplemented function ops first
 *    (scene-91 arms at op50/op6/op93, minigame-bank arms at op103,
 *    359-363 arms at op119; only trivial F3/F70 run end-to-end).
 *
 * GREEN (true before and after the diff): geometry pins, census tallies,
 * operand domains, hub C24 decode, op114 writer census, unlock-measurement
 * pins, 12/13/16/17 fail-closed pins.
 * RED-BY-DESIGN (throw `unsupported condition code 7/8` today; go green
 * the moment the §6 diff in `spec-scene/conds.md` lands unchanged): cond-7
 * polarity arms and cond-8 GE/LT arms over directly-seeded
 * `g.keywordBytes4` / `g.paramBytes4` plain arrays — the exact field
 * names the diff banks, so no test edit is needed on landing.
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));
const sitesFile = fileURLToPath(new URL('./fixtures/rop4-conds/cond-sites.json', __TESTS_URL));
const casesFile = fileURLToPath(new URL('./fixtures/rop4-conds/native-cases.json', __TESTS_URL));

const CASE_ADDRS = Object.freeze({
  7: '0x8bcdc', 8: '0x8bd18', 12: '0x8bde0',
  13: '0x8be44', 16: '0x8bb0c', 17: '0x8bb54',
});

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

function synthMap(id) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(id = 700) {
  const session = new RoP4GameSession({
    maps: [synthMap(id)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0,
  });
  session.loadMap(id);
  return session;
}

const cond = (session, code, ops) => session.evaluateCondition(
  { code, operands: Uint8Array.from(ops), offset: 0 }, 0,
);

const sites = JSON.parse(fs.readFileSync(sitesFile, 'utf8')).sites;
const nativeCases = JSON.parse(fs.readFileSync(casesFile, 'utf8')).cases;

// ---- Section A: green pins (stable across the diff) ----

test('rop4 conds geometry: widths + names for the six missing codes', () => {
  assert.deepEqual(Array.from(CONDITION_WIDTHS_ROP4), [1, 2, 1, 6, 0, 1, 1, 2, 3, 1, 2, 1, 2, 1, 1, 0, 6, 4, 2]);
  assert.equal(CONDITION_WIDTHS_ROP4[7], 2);
  assert.equal(CONDITION_WIDTHS_ROP4[8], 3);
  assert.equal(CONDITION_WIDTHS_ROP4[12], 2);
  assert.equal(CONDITION_WIDTHS_ROP4[13], 1);
  assert.equal(CONDITION_WIDTHS_ROP4[16], 6);
  assert.equal(CONDITION_WIDTHS_ROP4[17], 4);
  assert.deepEqual(Array.from(CONDITION_NAMES_ROP4).slice(7, 9), ['keywordSwitchEq', 'checkParamValue']);
  assert.deepEqual(Array.from(CONDITION_NAMES_ROP4).slice(12, 14), ['timerRemain', 'eventFlag']);
  assert.deepEqual(Array.from(CONDITION_NAMES_ROP4).slice(16, 18), ['setBgiType', 'setFgiRgbType']);
});

test('rop4 conds census: 141/132 cond-8, 19/1 cond-7, zero for 12/13/16/17', () => {
  assert.equal(sites.length, 160);
  const c7 = sites.filter((s) => s.code === 7);
  const c8 = sites.filter((s) => s.code === 8);
  assert.equal(c7.length, 19);
  assert.equal(c7.filter((s) => s.reachable).length, 1);
  assert.equal(c8.length, 141);
  assert.equal(c8.filter((s) => s.reachable).length, 132);
  for (const c of nativeCases) {
    const mine = sites.filter((s) => s.code === c.code);
    assert.equal(c.corpusSites, mine.length, `case ${c.code} corpusSites`);
    assert.equal(c.reachableSites, mine.filter((s) => s.reachable).length, `case ${c.code} reachableSites`);
  }
  assert.deepEqual(
    nativeCases.filter((c) => c.corpusSites === 0).map((c) => c.code).sort((a, b) => a - b),
    [12, 13, 16, 17],
  );
});

test('rop4 cond-8 operand domains: op0 {1,3,6..9}, op1 1..10, op2 {0,1}', () => {
  const c8 = sites.filter((s) => s.code === 8);
  assert.deepEqual([...new Set(c8.map((s) => s.ops[0]))].sort((a, b) => a - b), [1, 3, 6, 7, 8, 9]);
  const t = [...new Set(c8.map((s) => s.ops[1]))].sort((a, b) => a - b);
  assert.ok(t[0] >= 1 && t[t.length - 1] <= 10 && t.length >= 9, `threshold domain ${t}`);
  assert.deepEqual([...new Set(c8.map((s) => s.ops[2]))].sort(), [0, 1]);
  assert.equal(c8.filter((s) => s.ops[2] === 1).length, 139);
  assert.equal(c8.filter((s) => s.ops[2] === 0).length, 2);
});

test('rop4 cond-7 operand domains: op1 always 1, ids 0..45', () => {
  const c7 = sites.filter((s) => s.code === 7);
  assert.ok(c7.every((s) => s.ops[1] === 1), 'all 19 sites take the @0x8be88 nonzero arm');
  const ids = [...new Set(c7.map((s) => s.ops[0]))].sort((a, b) => a - b);
  assert.ok(ids[0] >= 0 && ids[ids.length - 1] <= 45, `keyword id domain ${ids}`);
  assert.ok(ids.length >= 15, `expected a spread of keyword ids, got ${ids}`);
});

test('rop4 hub-163 C24: cond7(0,1) + func2 vs func28, beside the C25 event lock', () => {
  const scenario = loadScenario();
  const hub = scenario.byScene.get(163);
  assert.ok(hub, 'hub scene 163 present');
  const c24 = hub.conditions.chunks.find((c) => c.id === 24);
  const nodes = parseRoP4ConditionChunk(
    Uint8Array.from(Buffer.from(c24.hex, 'hex')), hub.functions.chunks.length, {},
  );
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, 'branch');
  assert.equal(nodes[0].branches.length, 2);
  const [take, else_] = nodes[0].branches;
  assert.equal(take[0].kind, 'cond');
  assert.equal(take[0].code, 7);
  assert.deepEqual(Array.from(take[0].operands), [0, 1]);
  assert.equal(take[1].kind, 'func');
  assert.equal(take[1].id, 2);
  assert.equal(else_.length, 1);
  assert.equal(else_[0].kind, 'func');
  assert.equal(else_[0].id, 28);
  const reach = sites.filter((s) => s.code === 7 && s.reachable);
  assert.deepEqual(reach.map((s) => [s.kind, s.id, s.chunk, s.ops]), [['scene', 163, 24, [0, 1]]]);
});

test('rop4 cond-7 writer: op114 (SetSwitch 0x72) covers every test id; hub F28 latches keyword 0', () => {
  const scenario = loadScenario();
  const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
  const s8 = (b) => (b >= 0x80 ? b - 256 : b);
  const hits = [];
  for (const u of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const ch of (u.functions?.chunks ?? [])) {
      let ins;
      try { ins = decodeFunctionChunk(H(ch.hex), {}, ROP4_GEOMETRY); } catch { continue; }
      for (const i of ins) {
        if (i.opcode === 114) hits.push({ map: u.id ?? u.assetId, chunk: ch.id, ops: Array.from(i.operands) });
      }
    }
  }
  assert.equal(hits.length, 267);
  const testIds = [...new Set(sites.filter((s) => s.code === 7).map((s) => s.ops[0]))];
  const writtenIds = new Set(hits.map((h) => h.ops[1]));
  for (const id of testIds) assert.ok(writtenIds.has(id), `cond-7 test id ${id} has an op114 writer`);
  const hubLatch = hits.filter((h) => h.map === 163 && h.ops[1] === 0);
  assert.equal(hubLatch.length, 1);
  assert.deepEqual(hubLatch[0].ops, [0, 0, 1]);
  assert.equal(hubLatch[0].chunk, 28);
});

test('rop4 cond-8 unlock measurement: 132 evaluate, 0 new scenes/endings', () => {
  // Scene-91 trivial arms are fully implemented; the op50 arms (F4-F9) drain
  // since the objscript landing; the former writer walls (F2 at op114, F67
  // at op47/113, F68 at op15) drain since greedy2 landed all three writers.
  // F66 drains to its op26 gameover park (host-resolvable through the
  // mapped resolveGameOver verb, but the static drain still parks) BEFORE
  // its op111, so no ending unlocks through it either.
  const scenario = loadScenario();
  const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
  const IMPL = new Set([0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 17, 18, 20, 26, 27, 28, 33, 34, 35, 36, 38, 39, 41, 42, 45, 47, 48, 50, 51, 52, 53, 54, 55, 56, 57, 58, 61, 63, 64, 66, 67, 68, 69, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 88, 89, 90, 91, 92, 93, 97, 101, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 118, 119, 120]);
  const opsOf = (unit, fid) => decodeFunctionChunk(
    H(unit.functions.chunks.find((c) => c.id === fid).hex), {}, ROP4_GEOMETRY,
  ).map((i) => i.opcode);
  const blockersOf = (unit, fid) => [...new Set(opsOf(unit, fid).filter((o) => !IMPL.has(o)))].sort((a, b) => a - b);
  const s91 = scenario.byScene.get(91);
  assert.deepEqual(opsOf(s91, 3), [0, 109, 73, 16, 73]);
  assert.deepEqual(opsOf(s91, 70), [73]);
  for (const fid of [3, 4, 5, 6, 7, 8, 9, 70]) {
    assert.deepEqual(blockersOf(s91, fid), [], `scene-91 F${fid} drains under the merged set`);
  }
  assert.deepEqual(blockersOf(s91, 2), [], 'scene-91 F2 drains: op114 writer landed with greedy2');
  assert.deepEqual(blockersOf(s91, 67), [], 'scene-91 F67 drains: op47/op113 landed with greedy2');
  assert.deepEqual(blockersOf(s91, 68), [], 'scene-91 F68 drains: op15 landed with greedy2');
  const f66 = opsOf(s91, 66);
  assert.deepEqual(blockersOf(s91, 66), [], 'scene-91 F66 drains statically');
  assert.ok(f66.indexOf(26) < f66.indexOf(111), 'F66 parks the unresolvable gameover before its ending unlock');
  assert.ok(!opsOf(s91, 2).includes(80) && ![4, 5, 6, 7, 8, 9, 66, 67, 68].some((f) => opsOf(s91, f).includes(80)));
  for (const b of [359, 360, 361, 362, 363]) {
    const u = scenario.bySystem.get(b);
    assert.deepEqual(opsOf(u, 3), [112, 119]);
    assert.deepEqual(blockersOf(u, 3), [], `bank-${b} F3 drains (op112 + op119 run)`);
  }
  const u466 = scenario.bySystem.get(466);
  assert.ok(opsOf(u466, 1).includes(103), 'bank-466 F1 still carries op103 (now implemented)');
  assert.deepEqual(blockersOf(u466, 1), [], 'bank-466 F1 drains under the merged set');
  assert.deepEqual(blockersOf(u466, 0), [44], 'bank-466 F0 still halts at op44');
});

test('rop4 conds 16/17 stay fail-closed naming their native case (12/13 run since the rop4-parity-vm audit)', () => {
  // Conds 12 (timerRemain @0x8bde0) and 13 (eventTrigger @0x8be44) are implemented and replayed against the real
  // onCondition (tests/rop4-parity-vm.test.js condfuzz vectors); 16/17 are presentation-only map-reload arms
  // (Map::SetBgiType / SetFgiRbgType @0xaab80/@0xaabf8) with zero corpus sites.
  const session = freshSession();
  for (const code of [16, 17]) {
    const width = CONDITION_WIDTHS_ROP4[code];
    assert.throws(
      () => cond(session, code, new Array(width).fill(0)),
      new RegExp(`unsupported condition code ${code}.*${CASE_ADDRS[code]}`),
      `cond ${code} stays fail-closed`,
    );
  }
});

// ---- Section B: red-by-design (green the moment the conds.md §6 diff lands) ----

test('rop4 cond 7: nonzero arm (corpus op1 == 1, incl. the hub (0,1) site)', () => {
  const session = freshSession(710);
  // keywordBytes4 is the gd+0x10b 2-bit MSB bank: id0 == 1 -> byte0 0x40.
  session.game.keywordBytes4 = [0x40];
  assert.equal(cond(session, 7, [0, 1]), true);
  assert.equal(cond(session, 7, [1, 1]), false);
  assert.equal(cond(session, 7, [45, 1]), false);
});

test('rop4 cond 7: polarity byte selects the arm (op1 {1,2} nonzero, else zero-test)', () => {
  const session = freshSession(711);
  session.game.keywordBytes4 = [0x40];
  assert.equal(cond(session, 7, [0, 2]), true);
  assert.equal(cond(session, 7, [0, 0]), false);
  session.game.keywordBytes4 = [];
  assert.equal(cond(session, 7, [5, 0]), true);
  assert.equal(cond(session, 7, [5, 1]), false);
});

test('rop4 cond 8: GE arm over the param bank (scene-91 (1,6,1) ladder shape)', () => {
  const session = freshSession(712);
  // paramBytes4 is the g90+0x2fa s8 bank (15 cells, default 0).
  session.game.paramBytes4 = [0, 6, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  assert.equal(cond(session, 8, [1, 6, 1]), true);
  assert.equal(cond(session, 8, [1, 7, 1]), false);
  assert.equal(cond(session, 8, [1, 1, 1]), true);
  assert.equal(cond(session, 8, [3, 3, 1]), true);
  assert.equal(cond(session, 8, [3, 4, 1]), false);
});

test('rop4 cond 8: LT arm (mode 0) and default-zero bank falseness', () => {
  const session = freshSession(713);
  session.game.paramBytes4 = new Array(15).fill(0);
  // Default-zero bank: every mode-1 corpus threshold reads false ...
  assert.equal(cond(session, 8, [1, 1, 1]), false);
  assert.equal(cond(session, 8, [6, 9, 1]), false);
  // ... while the two mode-0 sites read true (0 < threshold).
  assert.equal(cond(session, 8, [1, 1, 0]), true);
  session.game.paramBytes4[1] = 9;
  assert.equal(cond(session, 8, [1, 9, 0]), false);
  assert.equal(cond(session, 8, [1, 10, 0]), true);
});

test('rop4 cond 8: negative index halts (native floor-maps, unmodelled)', () => {
  const session = freshSession(714);
  session.game.paramBytes4 = new Array(15).fill(0);
  assert.throws(() => cond(session, 8, [255, 1, 1]), /cond 8 param id -1/);
});
});

// --- tests/rop4-controls.test.js ---
await __suiteDescribe("rop4-controls", async () => {
/** GAME-PACK 4 (RoP4) controls parity: menu/skip buttons and the full
 * in-game control inventory, pinned to `libroomofprey4.arm32` slot words.
 *
 * Proves, without touching games 1/2/3 or the VM:
 *  - the MovieSkip dispatch pins (cmp/table words + spot slot->target words
 *    read back from the guest binary, so a wrong file-offset assumption
 *    fails loudly instead of passing silently);
 *  - the module's op->arm map covers all 118 ops exactly once and matches
 *    the fixture slot words;
 *  - the corrected SelectMenu 3/4/5 order (slot words, not the recon gloss);
 *  - Touch_IsInRegion inclusive-AABB semantics;
 *  - every concrete rect the module leaves as a named UNKNOWN (no invented
 *    pixel numbers).
 */


const BIN = fileURLToPath(new URL('../.analysis/rop4/native/libroomofprey4.arm32', __TESTS_URL));
const SLOTS = fileURLToPath(new URL('./fixtures/rop4-controls/movieskip-slots.json', __TESTS_URL));
const UISCENE = fileURLToPath(new URL('./fixtures/rop4-controls/uiscene.json', __TESTS_URL));
const UIREC = fileURLToPath(new URL('../.analysis/rop4/analysis/records/0980-e7806031.bin', __TESTS_URL));

function u32(addr) {
  const buf = fs.readFileSync(BIN);
  return buf.readUInt32LE(addr);
}

function branchTarget(slot) {
  const w = u32(slot);
  let imm = (w & 0xffffff) << 2;
  if (imm & 0x2000000) imm -= 0x4000000;
  return slot + 8 + imm;
}

test('rop4 controls: guest binary readable at identity offset (pins mean something)', () => {
  assert.equal(u32(0x8676c), 0xe3520075, 'cmp r2,#0x75 MovieSkip dispatch');
  assert.equal(u32(0x97294), 0xe3510006, 'cmp r1,#6 SelectMenu dispatch');
  assert.equal(u32(0x86310), 0xe3560701, 'cmp r6,#0x40000 skip arm');
  assert.equal(u32(0x8669c), 0xe3a01701, 'mov r1,#0x40000 skip synth');
  assert.equal(u32(0xabccc), 0xe3510702, 'cmp r1,#0x80000 IsCancelKey');
  assert.equal(u32(0xabe80), 0xe3510702, 'cmp r1,#0x80000 MenuFrame cancel');
});

test('rop4 controls: MovieSkip table base + spot slot words match fixture', () => {
  const fix = JSON.parse(fs.readFileSync(SLOTS, 'utf8'));
  assert.equal(fix.format, 'roomofprey4-movieskip-v1');
  assert.equal(fix.dispatch_at, MOVIE_SKIP_ARM_ROP4.addrs.dispatch);
  assert.equal(fix.base, MOVIE_SKIP_ARM_ROP4.addrs.table);
  assert.equal(fix.count, 118);
  for (const [op, word] of Object.entries(fix.slots)) {
    assert.equal(u32(fix.base + 4 * Number(op)), Number(word), `slot op${op}`);
  }
});

test('rop4 controls: op->arm map covers 0..117 exactly once, spot targets exact', () => {
  const seen = new Map();
  for (const [arm, ops] of Object.entries(MOVIE_SKIP_ARM_ROP4.arms)) {
    for (const op of ops) {
      assert.ok(!seen.has(op), `op${op} in two arms`);
      seen.set(op, arm);
    }
  }
  assert.equal(seen.size, 118, 'all 118 ops mapped');
  assert.equal(movieSkipArm4(35), 'release');
  assert.equal(movieSkipArm4(43), 'release');
  assert.equal(movieSkipArm4(81), 'showTitle');
  assert.equal(movieSkipArm4(97), 'gated764');
  assert.equal(movieSkipArm4(110), 'switch110');
  assert.equal(movieSkipArm4(0), 'camera');
  assert.equal(movieSkipArm4(9), 'cursor');
  assert.equal(movieSkipArm4(41), 'route41');
  assert.equal(movieSkipArm4(60), 'battle60');
  assert.equal(movieSkipArm4(-1), null);
  assert.equal(movieSkipArm4(118), null);
  const armTarget = {
    release: 0x86968, refuse: 0x8697c, camera: 0x86950, camera2: 0x86984,
    cursor: 0x869ac, countdown: 0x869d4, flag788: 0x869e4, flagf7: 0x869ec,
    gated764: 0x869f4, showTitle: 0x86a0c, popup: 0x86a18, text3340: 0x86a40,
    text58: 0x86a4c, battle60: 0x86a64, textRest: 0x86a78, title62: 0x86a84,
    route41: 0x86aa0, switch110: 0x86970,
  };
  const fix = JSON.parse(fs.readFileSync(SLOTS, 'utf8'));
  for (const [op, word] of Object.entries(fix.slots)) {
    const arm = movieSkipArm4(Number(op));
    assert.equal(branchTarget(fix.base + 4 * Number(op)), armTarget[arm], `op${op} -> ${arm}`);
  }
});

test('rop4 controls: SelectMenu order corrected (slots, not gloss)', () => {
  const at = (i) => branchTarget(0x972a0 + 4 * i);
  const want = [0x972d8, 0x97304, 0x97324, 0x973ec, 0x97364, 0x973c4, 0x972bc];
  want.forEach((t, i) => assert.equal(at(i), t, `SelectMenu case${i}`));
  assert.deepEqual(SELECT_MENU_ROP4.map((e) => e.target), want);
  assert.equal(SELECT_MENU_ROP4[3].changeFrame[1], 14);
  assert.equal(SELECT_MENU_ROP4[4].changeFrame[1], 15);
  assert.equal(SELECT_MENU_ROP4[5].changeFrame, null);
  const sys = (i) => branchTarget(0x9714c + 4 * i);
  assert.deepEqual(SELECT_SYSTEM_MENU_ROP4.map((e) => e.target), [sys(0), sys(1), sys(2), sys(3), sys(4)]);
  assert.deepEqual(MENUFRAME_SELECT_ROP4.targets, [0, 1, 2, 3, 4, 5, 6].map((i) => branchTarget(0xac0d0 + 4 * i)));
});

test('rop4 controls: scene-gated skip/menu component ids', () => {
  assert.equal(SCENE_BUTTONS_ROP4.scene1.skipComp, 0x0e);
  assert.equal(SCENE_BUTTONS_ROP4.scene1.menuComp, 0x1a);
  assert.equal(SCENE_BUTTONS_ROP4.scene2.skipComp, 0x11);
  assert.equal(SCENE_BUTTONS_ROP4.scene2.menuComp, 0x15);
  assert.equal(KEY_ROP4.skipBit, 0x40000);
  assert.equal(KEY_ROP4.cancelBit, 0x80000);
});

test('rop4 controls: Touch_IsInRegion inclusive-AABB semantics', () => {
  assert.equal(touchInRegion4(10, 10, 10, 10, 20, 20), true);
  assert.equal(touchInRegion4(30, 30, 10, 10, 20, 20), true, 'far edge inclusive');
  assert.equal(touchInRegion4(31, 10, 10, 10, 20, 20), false);
  assert.equal(touchInRegion4(9, 10, 10, 10, 20, 20), false);
  assert.equal(touchInRegion4(10, 30, 10, 10, 20, 20), true, 'bottom edge inclusive');
  assert.equal(touchInRegion4(10, 31, 10, 10, 20, 20), false);
});

test('rop4 controls: layout struct shape (strides + field offsets)', () => {
  assert.equal(LAYOUT_STRUCT_ROP4.pageTable.pageStride, 36);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.stride, 64);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.fields.baseX.offset, 0x14);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.fields.baseY.offset, 0x16);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.fields.scaleX.offset, 0x18);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.fields.scaleY.offset, 0x19);
  assert.equal(LAYOUT_STRUCT_ROP4.componentEntry.fields.stateCells.offset, 0x20);
  assert.equal(LAYOUT_STRUCT_ROP4.stateCell.stride, 8);
  assert.equal(LAYOUT_STRUCT_ROP4.stateCell.fields.w.offset, 4);
  assert.equal(LAYOUT_STRUCT_ROP4.stateCell.fields.h.offset, 6);
});

test('rop4 controls: no invented rects — every rect is blob-measured, UNKNOWN, or the 32 slop pin', () => {
  const fix = JSON.parse(fs.readFileSync(UISCENE, 'utf8'));
  const blobNums = new Set();
  for (const e of fix.controls) {
    const c = e.comp;
    blobNums.add(c.x); blobNums.add(c.y); blobNums.add(c.wp); blobNums.add(c.hp);
    blobNums.add(c.id); blobNums.add(c.act);
    for (const f of c.frames) {
      blobNums.add(f.dx); blobNums.add(f.dy); blobNums.add(f.w); blobNums.add(f.h);
      blobNums.add(c.x + (400 * c.wp) / 100 + f.dx);
      blobNums.add(c.y + (240 * c.hp) / 100 + f.dy);
    }
  }
  const names = CONTROLS_ROP4.map((c) => c.control);
  for (const need of ['skip-button', 'menu-button', 'submenu-cell', 'submenu-open-13', 'system-menu-17', 'menu-lock-popup', 'select-box', 'routeselect', 'textbox-advance', 'big-popup-close', 'qte-hotspot', 'collect-popup', 'inventory', 'keyword', 'title-touch', 'option-touch', 'minigame-touch', 'menu-frame', 'staff-roll']) {
    assert.ok(names.includes(need), `inventory has ${need}`);
  }
  assert.equal(CONTROLS_ROP4.length, 19, '19-control inventory');
  const leaves = (v, out) => {
    if (typeof v === 'number') out.push(v);
    else if (v && typeof v === 'object') for (const k of Object.values(v)) leaves(k, out);
  };
  for (const c of CONTROLS_ROP4) {
    assert.ok(c.enabled && c.action, `${c.control} has enabled+action`);
    const r = c.rect;
    if (typeof r === 'string') {
      assert.ok(r.startsWith('UNKNOWN_'), `${c.control} rect named UNKNOWN`);
      assert.ok(Object.values(UNKNOWN_RECT_ROP4).includes(r), `${c.control} UNKNOWN registered`);
      assert.ok(typeof c.why === 'string' && c.why.length > 0, `${c.control} UNKNOWN carries its reason`);
    } else {
      const nums = [];
      leaves(r, nums);
      for (const n of nums) {
        // Blob-measured, the 32 slop pin, or — ONLY for a control that marks
        // itself fullscreen with a code-pinned no-comp-compare Touch_Proc —
        // the committed screen geometry (title-touch).
        const isScreen = c.fullscreen === true && (n === SCREEN_ROP4.w || n === SCREEN_ROP4.h);
        assert.ok(blobNums.has(n) || n === 32 || isScreen, `${c.control} rect number ${n} is blob-measured, the 32 slop pin, or pinned screen geometry`);
      }
      if (c.fullscreen === true) {
        assert.deepEqual({ ...r }, { x: 0, y: 0, w: SCREEN_ROP4.w, h: SCREEN_ROP4.h }, `${c.control} fullscreen rect is exactly the screen`);
      }
      if (r.w === 32 && r.h === 32) {
        assert.equal(r.w, 32, `${c.control} pinned width`);
        assert.equal(r.h, 32, `${c.control} pinned height`);
      }
    }
    const arts = [];
    leaves(c.art, arts);
    for (const n of arts) {
      assert.ok(blobNums.has(n) || n === 32, `${c.control} art number ${n} is blob-measured`);
    }
  }
});

test('rop4 controls: uiscene blob walks exact-EOF 27/27 685/685 472/472', () => {
  assert.equal(UISCENE_BLOB_ROP4.record, 'df1882_0');
  assert.equal(UISCENE_BLOB_ROP4.recordIndex, 980);
  assert.equal(UISCENE_BLOB_ROP4.recordSize, 19718);
  assert.equal(UISCENE_BLOB_ROP4.loader, 0xcee3c);
  const raw = new Uint8Array(fs.readFileSync(UIREC));
  assert.equal(raw.length, 19718);
  assert.equal(createHash('sha256').update(raw).digest('hex'), UISCENE_BLOB_ROP4.recordSha256);
  let off = 0;
  const u8 = () => raw[off++];
  const s16 = () => { const v = raw[off] | (raw[off + 1] << 8); off += 2; return v & 0x8000 ? v - 0x10000 : v; };
  const nl = u8();
  assert.equal(nl, 14);
  assert.equal(Buffer.from(raw.slice(off, off + 13)).toString(), 'panicroom.xml');
  off += nl;
  assert.equal(raw[off] | (raw[off + 1] << 8), 0, 'groupCount');
  off += 2;
  assert.equal(off, 0x11, 'sceneCount lives at file+0x11');
  const scenes = u8();
  assert.equal(scenes, 27);
  let comps = 0;
  let frames = 0;
  let subs = 0;
  const perScene = [];
  for (let s = 0; s < scenes; s += 1) {
    const sl = u8();
    off += sl;
    u8();
    const cc = u8();
    perScene.push(cc);
    comps += cc;
    for (let c = 0; c < cc; c += 1) {
      const cl = u8();
      off += cl;
      off += 4 + 2 + 2;
      const nf = u8();
      frames += nf;
      off += nf * 8;
      const ns = u8();
      subs += ns;
      off += ns * 0x56;
    }
  }
  assert.deepEqual(perScene, [21, 27, 24, 45, 35, 26, 20, 32, 32, 32, 106, 14, 7, 10, 12, 30, 28, 35, 41, 20, 26, 17, 16, 11, 4, 1, 13]);
  assert.equal(comps, 685);
  assert.equal(frames, 472);
  assert.equal(subs, 0);
  assert.equal(off, raw.length, 'exact EOF, residue 0');
  assert.deepEqual(UISCENE_BLOB_ROP4.walk, { scenes: 27, components: 685, frames: 472, subs: 0 });
});

test('rop4 controls: submenu release map + back-affordance verdict', () => {
  const rel = Object.fromEntries(SUBMENU_COMP_ROP4.release.map((e) => [e.comp, e.selectMenu]));
  assert.deepEqual(rel, { 4: 5, 5: null, 6: 0, 7: 0, 8: 1, 9: 2, 10: 3, 11: 4, 12: 6 });
  assert.equal(BACK_AFFORDANCE_ROP4.hasGlobalBackKey, false);
  assert.ok(BACK_AFFORDANCE_ROP4.honoredAt.some((h) => h.addr === 0xabccc));
  assert.ok(BACK_AFFORDANCE_ROP4.honoredAt.some((h) => h.addr === 0xabe80));
});

test('rop4 controls: fixture parity — every fixture comp re-decodes from raw bytes at its wire offset', () => {
  const fix = JSON.parse(fs.readFileSync(UISCENE, 'utf8'));
  assert.equal(fix.format, 'roomofprey4-uiscene-v1');
  assert.equal(fix.recordSize, 19718);
  const raw = Buffer.from(fs.readFileSync(UIREC));
  const byKey = new Map(fix.controls.map((e) => [`${e.scene}:${e.comp.i}`, e]));
  assert.equal(byKey.size, fix.controls.length);
  for (const e of fix.controls) {
    const c = e.comp;
    const slice = raw.slice(c.at, c.at + c.raw.length / 2);
    assert.equal(slice.toString('hex'), c.raw, `scene${e.scene} comp${c.i} raw bytes at +${c.at.toString(16)}`);
    let o = c.at;
    const nl = raw[o++];
    assert.equal(raw.slice(o, o + nl).toString().replace(/\0$/, ''), c.label.replace(/\0$/, ''), `scene${e.scene} comp${c.i} label`);
    o += nl;
    const x = raw.readInt16LE(o); o += 2;
    const y = raw.readInt16LE(o); o += 2;
    assert.equal(x, c.x);
    assert.equal(y, c.y);
    assert.equal(raw[o++], c.wp);
    assert.equal(raw[o++], c.hp);
    assert.equal(raw[o++], c.id, `scene${e.scene} comp${c.i} art id`);
    assert.equal(raw[o++], c.act);
    const nf = raw[o++];
    assert.equal(nf, c.frames.length);
    for (const f of c.frames) {
      assert.deepEqual([raw.readInt16LE(o), raw.readInt16LE(o + 2), raw.readInt16LE(o + 4), raw.readInt16LE(o + 6)], [f.dx, f.dy, f.w, f.h]);
      o += 8;
    }
  }
});

test('rop4 controls: resolved rects equal blob box math (x + 400*wp/100 + dx, ...)', () => {
  const fix = JSON.parse(fs.readFileSync(UISCENE, 'utf8'));
  const box = (scene, comp, frame = 0) => {
    const e = fix.controls.find((k) => k.scene === scene && k.comp.i === comp);
    assert.ok(e, `fixture has scene${scene} comp${comp}`);
    const c = e.comp;
    const f = c.frames[frame];
    assert.ok(f, `scene${scene} comp${comp} frame${frame} exists`);
    return { box: { x: c.x + (400 * c.wp) / 100 + f.dx, y: c.y + (240 * c.hp) / 100 + f.dy, w: f.w, h: f.h }, art: c.id, label: c.label.replace(/\0$/, '') };
  };
  const byName = Object.fromEntries(CONTROLS_ROP4.map((c) => [c.control, c]));
  assert.deepEqual({ ...byName['skip-button'].rect.scene1 }, box(1, 14).box);
  assert.deepEqual({ ...byName['skip-button'].rect.scene2 }, box(2, 17).box);
  assert.equal(byName['skip-button'].art, 19);
  assert.equal(box(1, 14).label, '02_t_skip');
  assert.equal(box(2, 17).label, '02_t_skip');
  assert.deepEqual({ ...byName['menu-button'].rect.scene1 }, box(1, 26).box);
  assert.deepEqual({ ...byName['menu-button'].rect.scene2 }, box(2, 21).box);
  assert.equal(byName['menu-button'].art, 152);
  assert.equal(box(1, 26).label, 'info');
  assert.equal(box(2, 21).label, 'info');
  const sub = byName['submenu-cell'].rect;
  [4, 5, 6, 7, 8, 9, 10, 11, 12].forEach((comp, k) => {
    assert.deepEqual({ ...sub[`comp${comp}`] }, box(0, comp).box, `submenu comp${comp}`);
  });
  assert.deepEqual({ ...byName['submenu-open-13'].rect.state0 }, box(0, 13, 0).box);
  assert.deepEqual({ ...byName['submenu-open-13'].rect.state3 }, box(0, 13, 3).box);
  assert.deepEqual({ ...byName['system-menu-17'].rect }, box(0, 17).box);
  assert.deepEqual({ ...byName['menu-lock-popup'].rect.scene1close }, box(1, 25).box);
  assert.deepEqual({ ...byName['menu-lock-popup'].rect.scene0close }, box(0, 1).box);
  assert.deepEqual({ ...byName['select-box'].rect.scene1row15 }, box(1, 15).box);
  assert.deepEqual({ ...byName['select-box'].rect.scene1confirm22 }, box(1, 22).box);
  assert.deepEqual({ ...byName['select-box'].rect.scene2row16 }, box(2, 16).box);
  assert.deepEqual({ ...byName['routeselect'].rect.comp20 }, box(1, 20).box);
  assert.deepEqual({ ...byName['routeselect'].rect.comp22 }, box(1, 22).box);
  const kw = byName['keyword'].rect;
  for (let comp = 16; comp <= 29; comp += 1) {
    assert.deepEqual({ ...kw[`comp${comp}`] }, box(7, comp).box, `keyword comp${comp}`);
  }
  assert.equal(byName['keyword'].art.comp16, 49);
  for (let comp = 17; comp <= 28; comp += 1) {
    assert.equal(byName['keyword'].art[`comp${comp}`], 51, `keyword comp${comp} art`);
  }
  assert.equal(byName['keyword'].art.comp29, 2);
  assert.equal(box(7, 17).label, '04_c_key01');
  assert.equal(box(7, 29).label, '00_c_close');
  const titleFix = fix.controls.find((k) => k.scene === 25 && k.comp.i === 0);
  assert.ok(titleFix, 'fixture has scene25 comp0');
  assert.deepEqual(titleFix.comp.frames, [], 'title bank comp is frameless: no sub-rect exists');
  assert.equal(titleFix.comp.id, 169);
  assert.deepEqual({ ...byName['title-touch'].rect }, { x: 0, y: 0, w: 400, h: 240 });
  // Inventory: 8 comp-2 cells + chrome, same box math (scene 3 blob at 0x80b).
  const inv = byName['inventory'];
  assert.deepEqual([...inv.comps], [2, 1, 3, 5, 6, 24, 25, 26, 27, 28]);
  for (let cell = 0; cell < 8; cell += 1) {
    assert.deepEqual({ ...inv.rect[`cell${cell}`] }, box(3, 2, cell).box, `inventory cell${cell}`);
  }
  assert.equal(inv.art.cell, 24);
  assert.equal(box(3, 2, 0).label, '03_i_item_all');
  assert.deepEqual({ ...inv.rect.cellChrome24 }, box(3, 24).box);
  assert.deepEqual({ ...inv.rect.cellChrome25 }, box(3, 25).box);
  assert.deepEqual({ ...inv.rect.cellChrome28 }, box(3, 28).box);
  assert.equal(box(3, 24).label, '00_c_popclos');
  assert.equal(box(3, 28).label, '03_i_btn_back');
});

test('rop4 controls: select-box comp correction pinned by parked-op words', () => {
  assert.equal(u32(0x86558), 0xe1d43cb8, 'ldrh r3,[r4,#0xc8] parked op');
  assert.equal(u32(0x86574), 0xe353006a, 'cmp parked,#0x6a');
  assert.equal(u32(0x8657c), 0xe353006b, 'cmp parked,#0x6b');
  assert.equal(u32(0x86584), 0xe3530069, 'cmp parked,#0x69');
  assert.equal(u32(0x8658c), 0xe3a03010, 'comp 0x10 arm');
  assert.equal(u32(0x866c4), 0xe3a0300f, 'op69 -> comp 0x0f');
  assert.equal(u32(0x86614), 0xe3580016, 'scene-1 confirm comp 0x16');
  const sel = CONTROLS_ROP4.find((c) => c.control === 'select-box');
  assert.deepEqual([...sel.comps], [0x0f, 0x10, 0x11, 0x12, 0x16]);
  assert.ok(!sel.comps.includes(0x69) && !sel.comps.includes(0x6a) && !sel.comps.includes(0x6b), 'op ids are not comps');
});

test('rop4 controls: submenu/menu-lock comp ids pinned by words', () => {
  assert.equal(u32(0x97504), 0xe351000d, 'cmp comp,#0x0d open');
  assert.equal(u32(0x9750c), 0xe3510011, 'cmp comp,#0x11 system');
  assert.equal(u32(0x952bc), 0xe3550001, 'menu-lock scene==1 gate');
  assert.equal(u32(0x952cc), 0xe3a01018, 'menu-lock comp 0x18');
  assert.equal(u32(0x952dc), 0xe3a01019, 'menu-lock comp 0x19');
  assert.equal(u32(0x86644), 0xe3530029, 'RouteSelect op 0x29 gate');
  assert.equal(u32(0x8664c), 0xe3580014, 'route comp 0x14');
  assert.equal(u32(0x8665c), 0xe3580015, 'route comp 0x15');
  assert.equal(u32(0x86664), 0xe3580016, 'route comp 0x16');
});

test('rop4 controls: keyword press dispatch pinned by slot words (14 comps, not 12)', () => {
  assert.equal(u32(0xa4850), 0xe2413010, 'sub r3,r1,#0x10 press dispatch');
  assert.equal(u32(0xa4860), 0xe353000d, 'cmp r3,#0xd range');
  assert.equal(u32(0xa4864), 0x908ff103, 'addls pc,pc,r3,lsl#2 table jump');
  // Table base is the executed-pc slot (addr+8): slots live at 0xa486c..0xa48a0.
  assert.equal(KEYWORD_PRESS_ROP4.addrs.table, 0xa486c);
  assert.deepEqual([KEYWORD_PRESS_ROP4.range.first, KEYWORD_PRESS_ROP4.range.last], [0x10, 0x1d]);
  const want = new Map();
  want.set(0x10, 0xa48a4);
  for (let c = 0x11; c <= 0x1c; c += 1) want.set(c, 0xa48c0);
  want.set(0x1d, 0xa48a4);
  // NOTE: both ends (boxmore 0x10 AND close 0x1d) take the Action arm; a first
  // read put 0x10 on the default arm (off-by-one on the addls pc base) — the
  // slot words below are the negative control for that misread.
  for (const [comp, target] of want) {
    assert.equal(branchTarget(0xa486c + 4 * (comp - 0x10)), target, `keyword comp${comp.toString(16)}`);
  }
  assert.deepEqual([...KEYWORD_PRESS_ROP4.arms.action], [0x10, 0x1d]);
  assert.deepEqual([...KEYWORD_PRESS_ROP4.arms.single], [0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c]);
  assert.equal(u32(0xa48a4), 0xe3a02001, 'action arm mov r2,#1');
  assert.equal(u32(0xa48ac), 0xebfe928c, 'action arm bl SetComponentAction @0x492e4');
  const kw = CONTROLS_ROP4.find((c) => c.control === 'keyword');
  assert.deepEqual([...kw.comps], [0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d]);
  // Select ladder @0xa48c0 (reader-decided): Single low byte -> Action value.
  assert.equal(KEYWORD_SELECT_LADDER_ROP4.addrs.singleArm, 0xa48c0);
  assert.equal(KEYWORD_SELECT_LADDER_ROP4.addrs.getSingle, 0x492b0);
  assert.equal(KEYWORD_SELECT_LADDER_ROP4.addrs.setAction, 0x492e4);
  assert.deepEqual(KEYWORD_SELECT_LADDER_ROP4.arms.map((a) => [a.single, a.action]),
    [[0, 2], [1, 3], [4, 6], [5, 7], [8, 9]]);
  assert.equal(u32(0xa48c0), 0xebfe927a, 'select arm bl GetComponentSingle @0x492b0');
  assert.equal(u32(0xa48c4), 0xe21030ff, 'ands r3,r0,#0xff low-byte mask');
  const ladderTargets = new Map([[0, 0xa494c], [1, 0xa4960], [4, 0xa4978], [5, 0xa4990], [8, 0xa4934]]);
  for (const arm of KEYWORD_SELECT_LADDER_ROP4.arms) {
    assert.equal(arm.addr, ladderTargets.get(arm.single), `single ${arm.single} arm addr`);
  }
  assert.equal(u32(0xa494c), 0xe3a02002, 'single 0 -> Action 2');
  assert.equal(u32(0xa4960), 0xe3a02003, 'single 1 -> Action 3');
  assert.equal(u32(0xa4978), 0xe3a02006, 'single 4 -> Action 6');
  assert.equal(u32(0xa4990), 0xe3a02007, 'single 5 -> Action 7');
  assert.equal(u32(0xa4934), 0xe3a02009, 'single 8 -> Action 9');
});

test('rop4 controls: title Touch_Proc carries no comp compare (fullscreen verdict)', () => {
  assert.equal(u32(0xcdb34), 0xe92d4070, 'TitleFrame::Touch_Proc push entry');
  assert.equal(u32(0xcdb38), 0xe5d03079, 'ldrb r3,[r0,#0x79] state gate, not a comp id');
  assert.equal(u32(0xcdb78), 0xebfdf41b, 'BigPopup arm bl @0x4abec (word)');
  // The whole body 0xcdb34..0xcdc40 holds no `cmp r1,#imm` comp compare and no
  // UI-collision veneer call: any tap advances (tails @0x97d98/@0x97dac).
  const body = [];
  for (let a = 0xcdb34; a < 0xcdc40; a += 4) body.push(u32(a));
  const isCmpR1Imm = (w) => (w & 0xfffff000) === 0xe3510000 || (w & 0xffffff00) === 0xe3510000;
  for (const w of body) {
    assert.ok(!isCmpR1Imm(w), `no cmp r1,#imm in title Touch_Proc (word ${w.toString(16)})`);
  }
  const title = CONTROLS_ROP4.find((c) => c.control === 'title-touch');
  assert.equal(title.fullscreen, true);
  assert.equal(title.art, 169);
});

test('rop4 controls: playfield findings — exact HUD overhang values', () => {
  const byName = Object.fromEntries(CONTROLS_ROP4.map((c) => [c.control, c]));
  const x1 = (r) => r.x + r.w;
  const y1 = (r) => r.y + r.h;
  assert.equal(x1(byName['skip-button'].rect.scene1), 400);
  assert.equal(y1(byName['skip-button'].rect.scene1), 233, 'skip bottom below every zone (223)');
  assert.equal(x1(byName['menu-button'].rect.scene1), 401, 'menu s1 one column past 400');
  assert.equal(x1(byName['menu-button'].rect.scene2), 402, 'menu s2 two columns past 400');
  assert.equal(y1(byName['menu-button'].rect.scene2), 241, 'menu s2 one row past the 240 screen edge');
  assert.equal(x1(byName['system-menu-17'].rect), 402);
  assert.equal(y1(byName['system-menu-17'].rect), 237);
  assert.equal(x1(byName['select-box'].rect.scene1confirm22), 401);
  const kw = byName['keyword'].rect;
  assert.equal(x1(kw.comp29), 361, 'keyword close inside the playfield');
  assert.equal(y1(kw.comp28), 200, 'keyword key12 bottom inside every zone band');
  assert.equal(y1(kw.comp16), 230, 'keyword boxmore bottom below every zone (223), HUD-class like skip/menu');
  for (let comp = 16; comp <= 29; comp += 1) {
    assert.ok(x1(kw[`comp${comp}`]) <= 400, `keyword comp${comp} x1 inside 400`);
  }
  assert.deepEqual({ ...byName['title-touch'].rect }, { x: 0, y: 0, w: 400, h: 240 });
  assert.equal(y1(byName['title-touch'].rect), 240, 'title fullscreen bottom past every zone by design');
});

test('rop4 controls: module imports no VM', () => {
  const src = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop4/render/controls.js', __TESTS_URL)), 'utf8');
  assert.ok(!/^import /m.test(src), 'zero import statements');
  assert.ok(!src.includes('vm-rop4') && !src.includes('state4') && !src.includes('input4'), 'no VM/state/input refs');
});

/** In-game menu/skip host adjudication + the four wait contracts.
 *
 * Native ground (all `libroomofprey4.arm32`): menu comps 0x1a/0x15 ->
 * GotoCharacterMenu @0x80428 (gated [evmgr+0x7c4] > 0 @0x86528); skip comps
 * 0x0e/0x11 -> KeyReleased(0x40000) synth @0x8669c -> [evmgr+0x7c5] := 1
 * @0x86338. The host pulse below is the exact verdict-§4 shape wired into
 * `onRoP4CanvasTap` in src/app.js (setSkipEvent(true); tick();
 * setSkipEvent(false)): op97 tone (gated764 @0x869f4) and op81 showTitle
 * (@0x86a0c + FreeShowTitle @0x80a28) RELEASE; op41 route (StopSkip at entry
 * @0x8b6bc; TickMovie-41 @0x86d7c holds until +0x1D8 == 0xFF) and op26
 * gameover (refuse @0x8697c) REFUSE. The refusal assertions are written to
 * fail loudly on over-release (a skip that releases the route park would let
 * a player walk through a choice they never made).
 */

function controlSession(mapId, funcHex) {
  const session = new RoP4GameSession({
    maps: [{
      id: mapId,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  return session;
}

/** The exact host pulse from `onRoP4CanvasTap` (src/app.js in-game branch). */
function hostSkipPulse(session) {
  session.setSkipEvent(true);
  session.tick();
  session.setSkipEvent(false);
  return session.snapshot();
}

test('rop4 controls host: hit-test, gate, refuse set and dispatch words', () => {
  // Derived from the blob rects (CONTROLS_ROP4): menu-only (382,204) sits in
  // both menu rects above the skip band (y < 206); skip-only (361,220) sits
  // on the skip scene-1 left edge outside both menu rects (x < 362/363).
  assert.equal(hitIngameControl4(382, 204), 'menu', 'menu-only point hits menu');
  assert.equal(hitIngameControl4(382, 205), 'menu', 'menu band above skip holds');
  assert.equal(hitIngameControl4(361, 220), 'skip', 'skip-only sliver hits skip');
  assert.equal(hitIngameControl4(381, 220), 'skip', 'overlap resolves to skip');
  assert.equal(hitIngameControl4(390, 230), 'skip', 'overlap corner resolves to skip');
  assert.equal(hitIngameControl4(80, 137), null, 'room point hits no control');
  assert.equal(hitIngameControl4(0, 0), null, 'origin hits no control');
  assert.equal(hitIngameControl4(200, 100), null, 'mid-screen hits no control');
  // Gate: open only at room idle ([evmgr+0x7c4] writer unaudited — the
  // conservative host equivalent; never open under a wait).
  assert.equal(menuGateOpen4(null), true, 'gate open at room idle');
  assert.equal(menuGateOpen4(undefined), true, 'gate open when wait unset');
  for (const w of ['tone', 'showTitle', 'route', 'gameover', 'credits', 'dialogue', 'select']) {
    assert.equal(menuGateOpen4(w), false, `gate closed under ${w}`);
  }
  // Refuse set: the waits the host never pulses (pins in controls.js).
  for (const w of ['route', 'gameover', 'dialogue', 'select', 'qte', 'minigame', 'itemPopup']) {
    assert.equal(skipRefusedWait4(w), true, `skip refuses ${w} without pulsing`);
  }
  assert.deepEqual([...SKIP_REFUSE_WAIT4], ['route', 'gameover', 'dialogue', 'select', 'qte', 'minigame', 'itemPopup']);
  for (const w of ['tone', 'showTitle', 'screen', 'hold', 'credits', 'battle', null, undefined]) {
    assert.equal(skipRefusedWait4(w), false, `skip pulses ${String(w)} (VM arms decide)`);
  }
  // Dispatch words (`skip:43` precedent).
  assert.equal(skipDispatch4('idle'), 'skip:idle');
  assert.equal(skipDispatch4('released', 'tone'), 'skip:released-tone');
  assert.equal(skipDispatch4('released', 'showTitle'), 'skip:released-showTitle');
  assert.equal(skipDispatch4('refused', 'route'), 'skip:refused-route');
  assert.equal(skipDispatch4('refused', 'gameover'), 'skip:refused-gameover');
  // Menu destination: GotoCharacterMenu leads to the live GameHud + CharMenu
  // SelectMenu surface (frames 4..9, 14..19).
  assert.equal(MENU_FAIL_CLOSED_ROP4, null);
  assert.equal(CHARACTER_MENU_DEST_ROP4.gotoCharacterMenu, 0x80428);
  assert.equal(CHARACTER_MENU_DEST_ROP4.portHasIt, true);
  assert.equal(CHARACTER_MENU_DEST_ROP4.failClosed, MENU_FAIL_CLOSED_ROP4);
});

test('rop4 controls contract: skip RELEASES op97 tone (gated764 @0x869f4)', () => {
  const session = controlSession(700, '61000000000064000a11');
  assert.equal(session.loadMap(700).wait, 'tone', 'op97 parks tone (pre-pulse guard)');
  assert.equal(session.game.toneBusy4, 1, 'tone busy held (pre-pulse guard)');
  assert.equal(session.snapshot().skipping, false, 'no skip held (pre-pulse guard)');
  const idle = hostSkipPulse(session);
  assert.equal(idle.wait, null, 'the pulse releases the tone wait');
  assert.equal(session.game.toneBusy4, 0, 'tone busy cleared by the release');
  assert.equal(session.game.toneLeft4, 0, 'tone countdown cleared by the release');
  assert.equal(idle.skipping, false, 'the flag does not survive the pulse');
  assert.equal(idle.status, 'done', 'the chunk drains to idle past the release');
});

test('rop4 controls contract: skip RELEASES op81 showTitle (@0x86a0c + FreeShowTitle @0x80a28)', () => {
  const session = controlSession(701, '5111');
  assert.equal(session.loadMap(701).wait, 'showTitle', 'op81 parks showTitle (pre-pulse guard)');
  assert.equal(session.game.showTitleBusy4, 0, 'title busy held (pre-pulse guard)');
  const idle = hostSkipPulse(session);
  assert.equal(idle.wait, null, 'the pulse releases the showTitle wait');
  assert.equal(session.game.showTitleBusy4, 0xff, 'FreeShowTitle cleared the busy byte');
  assert.equal(idle.skipping, false, 'the flag does not survive the pulse');
  assert.equal(idle.status, 'done', 'the chunk drains to idle past the release');
});

test('rop4 controls contract: skip REFUSES op41 route park (StopSkip @0x8b6bc; TickMovie-41 @0x86d7c)', () => {
  const session = controlSession(702, '2909');
  assert.equal(session.loadMap(702).wait, 'route', 'op41 parks route (pre-pulse guard)');
  assert.deepEqual(
    { routeId: session.route.routeId, count: session.route.count, dsts: [...session.route.dsts] },
    { routeId: 9, count: 1, dsts: [1] },
    'route menu intact (pre-pulse guard)',
  );
  const refused = hostSkipPulse(session);
  // LOUD refusal: any over-release (wait null, route cleared, verdict
  // committed) fails here — a released route park walks a choice unmade.
  assert.equal(refused.wait, 'route', 'the pulse MUST NOT release the route park');
  assert.deepEqual(
    { routeId: session.route.routeId, count: session.route.count, dsts: [...session.route.dsts] },
    { routeId: 9, count: 1, dsts: [1] },
    'the route menu survives the pulse untouched',
  );
  assert.equal(refused.skipping, false, 'the flag does not survive the pulse');
  assert.ok(!session.effects.some((e) => e?.type === 'routeResult'), 'no route verdict committed by the pulse');
  assert.ok(session.effects.some((e) => e?.type === 'routeMenu'), 'the route menu effect still owns the frame');
});

test('rop4 controls contract: skip REFUSES op26 gameover hold (refuse @0x8697c)', () => {
  const session = controlSession(703, '1a11');
  assert.equal(session.loadMap(703).wait, 'gameover', 'op26 parks gameover (pre-pulse guard)');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null }, 'gameover request held (pre-pulse guard)');
  const refused = hostSkipPulse(session);
  // LOUD refusal: any over-release (wait null, request consumed, resolve
  // effect) fails here — only resolveGameOver (FreeGameOver @0x809a0) ends it.
  assert.equal(refused.wait, 'gameover', 'the pulse MUST NOT release the gameover hold');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null }, 'the gameover request survives the pulse');
  assert.equal(refused.skipping, false, 'the flag does not survive the pulse');
  assert.ok(!session.effects.some((e) => e?.type === 'gameoverResolve'), 'no gameover resolve committed by the pulse');
  assert.ok(session.effects.some((e) => e?.type === 'gameover' && e?.via === 'op26'), 'the gameover hold still owns the frame');
});
});

// --- tests/rop4-costume-wired.test.js ---
await __suiteDescribe("rop4-costume-wired", async () => {
/** Pack-4 COSTUME page (2,17) CostumePageList — paint + touch wired to the native.
 *
 *  Ground: tests/rop4-profile-costume-faithful.test.js (18) +
 *  .analysis/rop4/spec-content/profile-costume.md; all addresses
 *  libroomofprey4.arm32 (VA == file offset). The have bank is gd+0x1802
 *  (1-bit LSB-first, charIdx*30+setIdx*6+partIdx, 35 B record); the equip
 *  bank is gd+0x2c (36 plain u8 bytes, 9x4). Every synthetic bank is built
 *  through the costume4.js writers, never hand-baked. Rows ride the served
 *  content.json costumes[] (CSV 12, 54 = 9x6); all art fails closed by
 *  name. No image opened. READ-ONLY audit of the native side; no git commit.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const TABLES = { costumes: CONTENT.costumes };

/** A putImageData-backed 2D context over a real RGBA buffer (no DOM). */
function fakeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return {
    width: w, height: h, data,
    createImageData(cw, ch) { return { width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }; },
    putImageData(img, x, y) {
      for (let r = 0; r < img.height; r += 1) {
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c; const dy = y + r;
          if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
          const si = (r * img.width + c) * 4; const di = (dy * w + dx) * 4;
          data[di] = img.data[si]; data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
        }
      }
    },
  };
}

/** Synthetic banks through the port writers (char 0 owns all of set 0 + part of set 1). */
function syntheticBanks() {
  const { equip, have } = makeRoP4CostumeBanks();
  for (let p = 0; p < 6; p += 1) setRoP4HaveCostume(have, 0, 0, p, 1);
  setRoP4HaveCostume(have, 0, 1, 0, 1);
  setRoP4HaveCostume(have, 0, 1, 1, 1);
  return { equip, have };
}

function planOf(over = {}) {
  const { equip, have } = syntheticBanks();
  return buildRoP4CostumePage({ w: 400, h: 240, charIndex: 0, haveBank: have, equipBank: equip, tables: TABLES, ...over });
}

function controllerOf(over = {}) {
  const { equip, have } = syntheticBanks();
  return createRoP4CostumeController({ haveBank: have, equipBank: equip, charIndex: 0, tables: TABLES, ...over });
}

/* ---------------- 1. model: have-bit order + equip offsets ---------------- */

test('costume model: have bits LSB-first at charIdx*30+setIdx*6+partIdx; guards throw', () => {
  const { have } = makeRoP4CostumeBanks();
  assert.equal(ROP4_COSTUME_HAVE_BYTES, 35, 'native record width (mov r2,#0x23 @0x8d014/@0x8e77c)');
  setRoP4HaveCostume(have, 0, 0, 0, 1);
  assert.equal(have[0], 0x01, 'bit 0 -> byte 0 bit 0 (LSB-first @0x8fefc)');
  setRoP4HaveCostume(have, 0, 1, 2, 1);
  assert.equal(have[1], 0x01, 'bit 8 (0*30+1*6+2) -> byte 1 bit 0');
  setRoP4HaveCostume(have, 1, 0, 0, 1);
  assert.equal(have[3], 0x40, 'bit 30 (1*30) -> byte 3 bit 6');
  assert.equal(getRoP4HaveCostume(have, 0, 0, 0), 1);
  assert.equal(getRoP4HaveCostume(have, 0, 0, 1), 0);
  setRoP4HaveCostume(have, 0, 0, 0, 0);
  assert.equal(have[0], 0x00, 'clear path masks the bit out');
  assert.throws(() => getRoP4HaveCostume(have, 0, 5, 0), /have-tracked sets/);
  assert.throws(() => getRoP4HaveCostume(have, 0, 0, 6), /6 part slots/);
  assert.throws(() => getRoP4HaveCostume(have, 9, 0, 0), /charIdx/);
  assert.throws(() => setRoP4HaveCostume(have, 0, 0, 0, 2), /1-bit/);
  assert.throws(() => getRoP4HaveCostume(new Array(34).fill(0), 0, 0, 0), /35-byte/);
});

test('costume model: equip u8 at gd+0x2c+charIdx*4+part; 36 B exact', () => {
  const { equip } = makeRoP4CostumeBanks();
  assert.equal(ROP4_COSTUME_EQUIP_BYTES, 36);
  assert.equal(equip.length, 36);
  assert.ok(equip.every((v) => v === 0), 'fresh banks are the FS_InitCostumeData @0x8ce88 zero shape');
  setRoP4CostumePart(equip, 2, 3, 7);
  assert.equal(equip[2 * 4 + 3], 7, 'charIdx*4+part (@0x91020: add r1,r0,r1,lsl#2; add r2,r1,r2)');
  assert.equal(getRoP4CostumePart(equip, 2, 3), 7);
  assert.throws(() => setRoP4CostumePart(equip, 0, 4, 1), /0..3/);
  assert.throws(() => setRoP4CostumePart(equip, 0, 0, 256), /u8/);
  assert.throws(() => getRoP4CostumePart(new Array(35).fill(0), 0, 0), /36-byte/);
});

test('costume model: mission-6 iff any written part != 0 (the @0x5d1a8/@0x5d1b4 predicate)', () => {
  assert.equal(ROP4_COSTUME_MISSION_ID, 6);
  assert.equal(roP4CostumeSetsMission6([0, 0, 0, 0]), false, 'all-default main path @0x5d260-@0x5d2a8 skips mission 6');
  assert.equal(roP4CostumeSetsMission6([1, 0, 0, 0]), true);
  assert.equal(roP4CostumeSetsMission6([0, 0, 0, 5]), true);
  assert.deepEqual(roP4CostumeSlotParts(0), [0, 0, 0, 0], 'slot 0 zeros DECODED (default arm @0x5d814-@0x5d81c)');
  assert.deepEqual(roP4CostumeSlotParts(3), [3, 3, 3, 3], 'uniform-slot FOLD (value protocol undecoded)');
  const { equip } = makeRoP4CostumeBanks();
  const r1 = equipRoP4CostumeSet(equip, 1, [2, 2, 2, 2]);
  assert.equal(r1.mission6, true);
  assert.deepEqual(equip.slice(4, 8), [2, 2, 2, 2], 'char 1 writes at offset 4..7');
  const r2 = equipRoP4CostumeSet(equip, 1, [0, 0, 0, 0]);
  assert.equal(r2.mission6, false, 'no bank comparison (native performs none) — pure function of the written parts');
});

/* ---------------- 2. paint: rows follow the have bank ---------------- */

test('costume paint: rows show part-bits/owned/equipped from the banks + served set names', () => {
  const plan = planOf({ selected: 1 });
  assert.equal(plan.cls, 'CostumePageList');
  assert.equal(plan.uiScene, '18_COSTUME02');
  assert.deepEqual(plan.primary, [2, 17]);
  assert.equal(plan.frame, 17);
  assert.equal(plan.rows.length, 6);
  const [d, s1, s2] = [plan.rows[0], plan.rows[1], plan.rows[2]];
  assert.equal(d.slot, 0); assert.equal(d.comp, 13); assert.equal(d.partBits, null);
  assert.equal(d.owned, true, 'slot 0 owns no bits (definitionally owned)');
  assert.equal(d.setName, CONTENT.costumes.find((r) => r.char === 0 && r.slot === 0).setName);
  assert.equal(s1.slot, 1); assert.equal(s1.comp, 7); assert.equal(s1.setIdx, 0);
  assert.deepEqual(s1.partBits, [1, 1, 1, 1, 1, 1], 'exact have-bits from the bank (READER)');
  assert.equal(s1.owned, true, 'all-6 rollup fold');
  assert.equal(s1.selected, true);
  assert.equal(s2.partBits.slice(0, 2).join(','), '1,1');
  assert.equal(s2.owned, false, 'partial bits -> not owned (all-6 fold)');
  assert.deepEqual(s1.parts, [1, 1, 1, 1]);
  assert.equal(s1.equipped, false, 'fresh equip bank is all-default');
  assert.equal(d.equipped, true, 'slot 0 [0,0,0,0] matches the fresh bank');
  assert.match(s1.artFailClosed, /set01.*owned/);
  assert.match(s2.artFailClosed, /set02.*locked/);
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.rows[1]), 'plans are frozen values');
});

test('costume paint: badges follow the bank in slot-major part-bit pairs; slot-0 badges lit', () => {
  const plan = planOf();
  assert.equal(plan.badges.length, 18);
  // slot 1 (setIdx 0): all bits set -> its 3 badges (idx 3,4,5) lit
  assert.deepEqual(plan.badges.slice(3, 6).map((b) => b.lit), [true, true, true]);
  // slot 2 (setIdx 1): bits 0,1 set -> pair 0 lit, pairs 1,2 dark
  assert.deepEqual(plan.badges.slice(6, 9).map((b) => b.lit), [true, false, false]);
  // slot 0: always lit (default definitionally owned)
  assert.deepEqual(plan.badges.slice(0, 3).map((b) => b.lit), [true, true, true]);
  assert.equal(plan.badges[0].slot, 0); assert.equal(plan.badges[3].slot, 1);
  assert.match(plan.badges[0].litFold, /layout fold/);
  assert.deepEqual([plan.badges[0].x, plan.badges[0].y], [-45 + 200, -68 + 120], 'badge anchor live');
});

/* ---------------- 3. geometry: live halves +200/+120 ---------------- */

test('costume geometry: 400x240 -> 800x480 shifts every 50/50 comp by (+200,+120); 0/0 comps stay', () => {
  const a = planOf();
  const b = planOf({ w: 800, h: 480 });
  for (const ca of a.comps) {
    const cb = b.comps.find((c) => c.comp === ca.comp);
    const anchored = ca.anchored;
    assert.equal(cb.x - ca.x, anchored ? 200 : 0, `comp ${ca.comp} x shift`);
    assert.equal(cb.y - ca.y, anchored ? 120 : 0, `comp ${ca.comp} y shift`);
    if (ca.rect) {
      assert.equal(cb.rect.x - ca.rect.x, anchored ? 200 : 0, `comp ${ca.comp} rect x shift`);
      assert.equal(cb.rect.y - ca.rect.y, anchored ? 120 : 0, `comp ${ca.comp} rect y shift`);
      assert.equal(cb.rect.w, ca.rect.w, `comp ${ca.comp} w stable`);
      assert.equal(cb.rect.h, ca.rect.h, `comp ${ca.comp} h stable`);
    }
  }
  assert.deepEqual([a.equip.rect.x, a.equip.rect.y], [96 - 8 + 200, 51 - 6 + 120], 'equip comp-32 rect live');
  assert.throws(() => buildRoP4CostumePage({ charIndex: 0, haveBank: [], equipBank: [], tables: TABLES }), /live display/);
});

/* ---------------- 4. touch: select, equip write, mission-6 ---------------- */

test('costume touch: set select (SFX 1622) then equip writes the 36-B bank at the native offset + mission 6', () => {
  const sfx = []; const frames = []; const missions = [];
  const { equip, have } = syntheticBanks();
  const ctl = createRoP4CostumeController({
    haveBank: have, equipBank: equip, charIndex: 0, tables: TABLES,
    sfx: (id) => sfx.push(id), changeFrame: (v, s) => frames.push([v, s]),
    missionSwitch: (id, v) => missions.push([id, v]),
  });
  const sel = ctl.tapSet(9);
  assert.equal(sel.action, 'costume-set');
  assert.equal(sel.setIdx, 2); assert.equal(sel.slot, 3);
  assert.equal(sel.sfx, 1622);
  assert.throws(() => ctl.tapSet(12), /not a select/, 'comp 12 is the (2,18) nav, never a select');
  const eq = ctl.tapEquip();
  assert.equal(eq.action, 'equip');
  assert.deepEqual(eq.parts, [3, 3, 3, 3]);
  assert.equal(eq.bankOffset, 0, 'gd+0x2c+charIdx*4+part (@0x91020)');
  assert.deepEqual(equip.slice(0, 4), [3, 3, 3, 3], 'the 36-B bank written in place');
  assert.deepEqual(eq.before, [0, 0, 0, 0]);
  assert.deepEqual(eq.after, [3, 3, 3, 3]);
  assert.equal(eq.mission6, true, 'non-default parts -> the @0x5d1a8/@0x5d1b4 gate paths set mission 6');
  assert.deepEqual(eq.missionEffect, { type: 'missionSwitch', id: 6, value: 1, via: 'CPL_ChangeCostume' });
  assert.deepEqual(missions, [[6, 1]], 'missionSwitch seam fires once');
  assert.deepEqual(eq.quicksaveArmed.changeFrame, [2, 13], '(2,13) ARMED as data (@0x5d290-@0x5d2a8 stores, no bl)');
  assert.deepEqual(frames, [], 'equip performs NO synchronous ChangeFrame');
  assert.equal(eq.sfx, 1618);
  assert.deepEqual(sfx, [1622, 1618]);
  // repaint follows the READER: the equipped markers flip
  const repaint = ctl.plan({ w: 400, h: 240 });
  assert.equal(repaint.rows[3].equipped, true);
  assert.equal(repaint.rows[0].equipped, false);
  assert.deepEqual(repaint.equippedParts, [3, 3, 3, 3]);
});

test('costume touch: default equip writes zeros and SKIPS mission 6; no selection refuses', () => {
  const missions = [];
  const { equip, have } = syntheticBanks();
  equip[0] = 2; equip[1] = 2; equip[2] = 2; equip[3] = 2;
  const ctl = createRoP4CostumeController({
    haveBank: have, equipBank: equip, charIndex: 0, tables: TABLES,
    missionSwitch: (id, v) => missions.push([id, v]),
  });
  const def = ctl.tapDefault();
  assert.equal(def.slot, 0); assert.equal(def.sfx, 1618);
  const eq = ctl.tapEquip();
  assert.deepEqual(eq.parts, [0, 0, 0, 0]);
  assert.deepEqual(equip.slice(0, 4), [0, 0, 0, 0]);
  assert.equal(eq.mission6, false, 'all-default main path @0x5d260-@0x5d2a8 never sets mission 6');
  assert.equal(eq.missionEffect, null);
  assert.deepEqual(missions, [], 'missionSwitch seam silent');
  const fresh = controllerOf();
  const refused = fresh.tapEquip();
  assert.equal(refused.action, 'equip-refused');
  assert.match(refused.note, /never writes unasked/);
  assert.equal(refused.sfx, null);
});

/* ---------------- 5. nav: set06/back/close pairs + SFX ---------------- */

test('costume touch: set06 -> (2,18) fail-closed, back (3,16), close (4,2) — SFX pinned per arm', () => {
  const sfx = []; const frames = [];
  const ctl = controllerOf({ sfx: (id) => sfx.push(id), changeFrame: (v, s) => frames.push([v, s]) });
  const s06 = ctl.tapSet06();
  assert.equal(s06.action, 'costume-set06');
  assert.deepEqual(s06.changeFrame, [2, 18]);
  assert.equal(s06.landing, 'placeholder');
  assert.match(s06.absentInPort, /frame \(2,18\) — no port module/);
  assert.equal(s06.sfx, 1622);
  assert.match(s06.via, /ChangeFrame\(2,18\) @0x5d7c8/);
  const back = ctl.tapBack();
  assert.deepEqual([back.verb, back.sub], [3, 16]);
  assert.equal(back.screen, 'CostumePageBase');
  assert.equal(back.sfx, 1618);
  const close = ctl.tapClose();
  assert.deepEqual([close.verb, close.sub], [4, 2]);
  assert.equal(close.screen, 'TopState');
  assert.equal(close.sfx, 1618);
  assert.deepEqual(frames, [[2, 18], [3, 16], [4, 2]]);
  assert.deepEqual(sfx, [1622, 1618, 1618]);
  assert.deepEqual(ROP4_COSTUME_SFX, { set: 1622, set06: 1622, default: 1618, equip: 1618, back: 1618, close: 1618 });
  assert.equal(ROP4_COSTUME_SET06.sub, 18);
});

test('costume touch: hit-test routes every kind through the live plan; armless comps noop', () => {
  const ctl = controllerOf();
  const plan = ctl.plan({ w: 400, h: 240 });
  const center = (r) => [r.x + Math.trunc(r.w / 2), r.y + Math.trunc(r.h / 2)];
  const [sx, sy] = center(plan.sets[0].rect);
  assert.equal(ctl.tap(sx, sy, { w: 400, h: 240 }).action, 'costume-set');
  const [gx, gy] = center(plan.set06.rect);
  assert.equal(ctl.tap(gx, gy, { w: 400, h: 240 }).action, 'costume-set06');
  const [dx, dy] = center(plan.defaultSel.rect);
  assert.equal(ctl.tap(dx, dy, { w: 400, h: 240 }).action, 'costume-default');
  const [ex, ey] = center(plan.equip.rect);
  assert.equal(ctl.tap(ex, ey, { w: 400, h: 240 }).action, 'equip', 'default selected -> equip writes zeros');
  const [bx, by] = center(plan.back.rect);
  const back = ctl.tap(bx, by, { w: 400, h: 240 });
  assert.deepEqual([back.verb, back.sub], [3, 16]);
  const [cx, cy] = center(plan.close.rect);
  const close = ctl.tap(cx, cy, { w: 400, h: 240 });
  assert.deepEqual([close.verb, close.sub], [4, 2]);
  const tab = plan.comps.find((c) => c.comp === 4);
  const [ox, oy] = center(tab.rect);
  const noop = ctl.tap(ox, oy, { w: 400, h: 240 });
  assert.equal(noop.action, 'noop');
  assert.match(noop.via, /DEFAULT @0x5d5f0/);
  assert.equal(ctl.tap(-50, -50, { w: 400, h: 240 }).action, 'none');
});

/* ---------------- 6. paint: zero staged pixels; blank banks paint 0 ---------------- */

test('costume paint: zero pixels, every surface named; blank banks lock rows and light slot-0 badges only', () => {
  const ctx = fakeCtx(400, 240);
  const plan = planOf({ selected: 2 });
  const receipt = paintRoP4CostumePage(ctx, plan);
  assert.equal(receipt.paintedPixels, 0, 'all scene-18 art UI-auto: nothing staged');
  assert.equal(receipt.failClosedByCount, plan.comps.length + plan.chromeFailClosed.length);
  assert.equal(receipt.failClosedByCount, 41 + 8);
  assert.equal(ctx.data.every((v) => v === 0), true, 'canvas untouched (blank canvas 0)');
  assert.throws(() => paintRoP4CostumePage(null, plan), /2D context/);
  assert.throws(() => paintRoP4CostumePage(ctx, { kind: 'nope' }), /buildRoP4CostumePage plan/);

  const { equip, have } = makeRoP4CostumeBanks();
  const blank = buildRoP4CostumePage({ w: 400, h: 240, charIndex: 0, haveBank: have, equipBank: equip, tables: TABLES });
  assert.ok(blank.rows.slice(1).every((r) => r.owned === false && r.partBits.every((b) => b === 0)));
  assert.equal(blank.rows[0].owned, true);
  assert.deepEqual(blank.badges.slice(0, 3).map((b) => b.lit), [true, true, true]);
  assert.ok(blank.badges.slice(3).every((b) => b.lit === false));
  const ctx2 = fakeCtx(400, 240);
  assert.equal(paintRoP4CostumePage(ctx2, blank).paintedPixels, 0);
  assert.equal(ctx2.data.every((v) => v === 0), true);
});

/* ---------------- 7. geometry provenance: re-walk the staged blob ---------------- */

test('scene-18 blob cells re-walked from record df1882_0 match the table the paint embeds (41 comps, exact EOF)', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = new Map(COSTUME_SCENE18_BLOBS.comps.map((c) => [c.comp, c]));
  assert.equal(want.size, 41);
  assert.deepEqual(COSTUME_SCENE18_BLOBS.range, [15937, 16915]);
  const seen = new Map();
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1;
    const sceneName = blob.toString('latin1', p, p + sl); p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    const hit = sceneName.includes('18_COSTUME02');
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1;
      const frames = [];
      for (let f = 0; f < nf; f += 1) {
        frames.push({ dx: blob.readInt16LE(p + f * 8), dy: blob.readInt16LE(p + 2 + f * 8), w: blob.readInt16LE(p + 4 + f * 8), h: blob.readInt16LE(p + 6 + f * 8) });
      }
      p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (hit) seen.set(c, { at, label, x, y, wp, hp, art, frames });
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk (19718/19718)');
  assert.equal(seen.size, 41, 'all 41 scene-18 comps found');
  for (const [comp, cell] of want) {
    const got = seen.get(comp);
    assert.equal(got.at, cell.at, `comp ${comp} blob offset (15937..16915)`);
    assert.equal(got.label, cell.label, `comp ${comp} label`);
    assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
      { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art },
      `comp ${comp} cell values`);
    if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `comp ${comp} state cell`);
    else assert.equal(got.frames.length, 0, `comp ${comp} frameless`);
  }
});

/* ---------------- 8. plan shape ---------------- */

test('plan carries native comp indices 0..40, art records, live positions, and the reader fields', () => {
  const plan = planOf({ charIndex: 3, selected: 4 });
  assert.deepEqual([...new Set(plan.comps.map((c) => c.comp))], [...Array(41).keys()], 'every native comp index');
  assert.equal(plan.charIndex, 3);
  assert.equal(plan.selected, 4);
  assert.equal(plan.sets.length, 5, 'set buttons 7..11 only (comp 12 is the (2,18) nav)');
  assert.equal(plan.set06.comp, 12);
  assert.equal(plan.prerender.fill, 0xff000000, 'opaque black');
  assert.equal(plan.chromeFailClosed.length, 8);
  assert.throws(() => buildRoP4CostumePage({ w: 400, h: 240, charIndex: 0, haveBank: [], equipBank: [], tables: TABLES }), /35-byte/);
  assert.throws(() => buildRoP4CostumePage({ w: 400, h: 240, charIndex: 0, haveBank: new Array(35).fill(0), equipBank: new Array(36).fill(0), tables: { costumes: [] } }), /54-row costumes catalog/);
});
});

// --- tests/rop4-cursor-build.test.js ---
await __suiteDescribe("rop4-cursor-build", async () => {
/** Pack-4 cursor model BUILD proofs (D2), node-only, no browser.
 *
 * Proves the built model against the D1 fixture (spec:
 * `.analysis/rop4/spec-content/cursor-model.md`, words:
 * `tests/fixtures/rop4-cursor-model/native-words.json`, reference model:
 * `tests/rop4-cursor-model.test.js`):
 *   (a) cursor at the disp centre, a clean tap at (110,110) far away -> MISS
 *   (b) drag from the centre to (110,110) then tap -> D1 colAni (evtIdx 9, condId 9)
 *   (c) the [8, bg-9] clamps on the walk (floor and ceiling)
 *   (d) op14 resets the cursor, op25 does not (camera recenters, transitions do not)
 *   (e) the paint plan at two display sizes places the sprite at the cursor
 *       cell and the canvas stays blank 0 (art unstaged -> fail closed by name)
 *
 * NEVER open images. No browser. Single-file run only.
 */


/* D1 fixture (worldtap-boot-faithful): zone 100,100 40x30 E7 + colAni
 * anchor (110,110) E9; the bank carries both conds so the winner
 * discriminates. Frame/bg 400x240 are RUNTIME inputs (live disp halves /
 * map data), not baked natives. */
const DECODED = {
  sections: [{ x: 0, entries: [{ f: [100, 100, 40, 30], extra: 7 }] }],
  keyedA: [{ f: [3, 110, 110], extra: 9 }],
};
const SCENE = {
  id: 115,
  conditions: { count: 10, chunks: [{ id: 7, hex: 'ff' }, { id: 9, hex: 'ff' }] },
  functions: { chunks: [] },
};
const FRAME = { x0: 0, y0: 0, w: 400, h: 240 };
const BG = { w: 400, h: 240 };

function centreSession() {
  return makeCursor4({ frame: FRAME, bg: BG });
}

test('init: cursor at the disp centre from LIVE halves (MoveCenter @0x5efb4); no device number baked', () => {
  const s = centreSession();
  assert.deepEqual(s.cursor, { x: 200, y: 120 }, 'X = disp-origin + anchor + (disp-w >> 1)');
  assert.deepEqual(cursorCenter4(s), { x: 200, y: 120 });
  const odd = makeCursor4({ frame: { x0: 10, y0: 4, w: 321, h: 201 }, bg: BG });
  assert.deepEqual(odd.cursor, { x: 10 + (321 >> 1), y: 4 + (201 >> 1) }, '>>1 halving, live origin');
  assert.equal(odd.scanGate, 100, 'InitValue gate open @0x5f0a4');
  assert.equal(odd.latched, false, '[+0x25]=0');
  assert.equal(odd.evtState, -1, '[+0x20]=-1');
  assert.deepEqual(odd.box, { step: 5, band: 9, insetX: 0x28, insetY: 0x14, right: 321 - 0x28, bottom: 201 - 0x14 },
    'InitValue 9/5/0x28/0x14 + frameW-0x28/frameH-0x14 re-derived from the LIVE size');
  assert.throws(() => makeCursor4({ frame: { x0: 0, y0: 0, w: 400.5, h: 240 }, bg: BG }), /device-derived/,
    'a non-integer frame is refused (never a baked/scaled guess)');
  assert.throws(() => makeCursor4({ frame: FRAME }), /CONSTANT-RAM/, 'bg is map data the caller reads');
});

test('(a) clean far tap: press re-bases (no warp @0x6040c), zero-delta release (MoveTouchXY @0x6030c), confirm at the stale cursor -> MISS', () => {
  const s = centreSession();
  const before = { ...s.cursor };
  assert.deepEqual(pressCursor4(s, { x: 110, y: 110 }), { kind: 'tracked' });
  assert.deepEqual(s.cursor, before, 'the press NEVER warps the cursor to the finger');
  assert.deepEqual(s.anchor, { x: 90, y: 10 }, 'anchor := cursor + frameOrigin - press (press delta is identically 0)');
  const res = cursorTapAction4(s, DECODED, SCENE, { x: 110, y: 110 });
  assert.equal(res.kind, 'confirm');
  assert.deepEqual(res.cursor, before, 'the release applied zero delta — the cursor stayed at the centre');
  assert.equal(res.tap.kind, 'miss', 'PressOkKey reads the CURSOR cells: the far finger hits nothing');
  assert.equal(res.resolution, null);
  // Latch @0x5f190: a second confirm early-returns (the port would double-fire).
  pressCursor4(s, { x: 110, y: 110 });
  const again = cursorTapAction4(s, DECODED, SCENE, { x: 110, y: 110 });
  assert.equal(again.repeat, true, 'the +0x25 latch was set: no re-scan, no park, no dispatch');
  assert.equal(again.tap, null);
  unlatchCursor4(s);
  // The only tap-point that confirms: the one already sitting on the cursor.
  const on = centreSession();
  pressCursor4(on, { x: 200, y: 120 });
  dragCursor4(on, { x: 110, y: 110 });
  dragCursor4(on, { x: 200, y: 120 });
  unlatchCursor4(on);
  const back = cursorTapAction4(on, DECODED, SCENE, { x: 200, y: 120 });
  assert.deepEqual(back.cursor, { x: 200, y: 120 }, 'dragged back: confirm at the walked endpoint, not the finger-warp');
  assert.equal(back.tap.kind, 'miss');
});

test('(b) drag-to-tap: centre -> (110,110) -> tap confirms the D1 colAni hit (evtIdx 9 -> condId 9) as before', () => {
  const s = centreSession();
  assert.deepEqual(pressCursor4(s, { x: 200, y: 120 }), { kind: 'tracked' }, 'press AT the cursor rest: anchor stays 0');
  const walked = dragCursor4(s, { x: 110, y: 110 });
  assert.equal(walked.kind, 'tracked');
  assert.deepEqual(walked.delta, { x: -90, y: -10 }, '1:1 summed finger delta, no scale, no dead zone');
  assert.deepEqual(s.cursor, { x: 110, y: 110 });
  const res = cursorTapAction4(s, DECODED, SCENE, { x: 110, y: 110 });
  assert.equal(res.tap.kind, 'hit');
  assert.equal(res.tap.hit.kind, 'colAni', 'D1 order intact at the cursor cell: doors -> colAni -> zones');
  assert.equal(res.tap.hit.evtIdx, 9);
  assert.deepEqual(res.resolution, { status: 'chunk', condId: 9 });
  assert.deepEqual(s.parked, { style: 0, x: 110, y: 110 }, 'hit parks +0x106/+0x108 (style bit from +0x26)');
  assert.equal(s.evtState, 9, '[+0x20] latched evt state for DoingOkKey');
  assert.equal(s.latched, true);
  // DoingOkKey @0x5f38c: edge-first — a held edge unlatches and fires NOTHING.
  s.edgeHeld = true;
  const edge = doingOkKey4(s, {});
  assert.equal(edge.kind, 'edge');
  assert.equal(edge.dispatched, false);
  assert.equal(s.latched, false, '@0x5f358 unlatch, no event');
  // Without the edge it dispatches trigger 2 (mov r1,#2 @0x8a42c).
  s.edgeHeld = false;
  pressCursor4(s, { x: 110, y: 110 });
  const confirm = pressOkKey4(s, tapPlacement(DECODED, s.cursor.x, s.cursor.y), 9);
  assert.equal(confirm.kind, 'confirm');
  const seen = [];
  assert.deepEqual({ ...doingOkKey4(s, { dispatch: (t, e) => seen.push(`${t}:${e}`) }) }, {
    kind: 'dispatched', dispatched: true, evtIdx: 9, trigger: 2,
  });
  assert.deepEqual(seen, ['2:9'], 'trigger 2 into OnEventMsgOkKey @0x8a428');
});

test('(c) clamps: the walk stops at 8 and bg-9 while the finger keeps going (MoveX @0x5fa0c/@0x5f8e0 family)', () => {
  const s = centreSession();
  s.cursor = { x: 30, y: 30 };
  pressCursor4(s, { x: 30, y: 30 });
  assert.deepEqual(dragCursor4(s, { x: 390, y: 230 }).delta, { x: 360, y: 200 });
  assert.deepEqual(s.cursor, { x: 390, y: 230 }, 'a finger inside the -9 gutter walks free (band < w-9)');
  cursorTapAction4(s, DECODED, SCENE, { x: 399, y: 239 });
  assert.deepEqual(s.cursor, { x: 391, y: 231 }, 'release clamps at bg-9: 390+9 -> 399 -> 391, 230+9 -> 239 -> 231');
  const f = centreSession();
  f.cursor = { x: 30, y: 30 };
  pressCursor4(f, { x: 30, y: 30 });
  dragCursor4(f, { x: 5, y: 5 });
  assert.deepEqual(f.cursor, { x: 8, y: 8 }, 'floor 8 on both axes (movlt r5,#8 @0x5fa0c)');
  // Small bg inside the frame: the confirm lands SHORT of the finger.
  const t = makeCursor4({ frame: FRAME, bg: { w: 200, h: 200 } });
  t.cursor = { x: 30, y: 30 };
  pressCursor4(t, { x: 30, y: 30 });
  const res = cursorTapAction4(t, DECODED, SCENE, { x: 199, y: 199 });
  assert.deepEqual(t.cursor, { x: 191, y: 191 }, 'clamped walk: bg-9 = 191, the release delta was absorbed by the clamp');
  assert.equal(res.cursor.x, 191);
  // Gutter band: the -9 shave only lives on press/drag (the release band is FULL).
  assert.equal(pressCursor4(centreSession(), { x: 395, y: 100 }).kind, 'dropped');
  assert.equal(inPressBand4({ x: 395, y: 100 }, FRAME), false);
  const g = centreSession();
  pressCursor4(g, { x: 200, y: 120 });
  assert.equal(dragCursor4(g, { x: 395, y: 100 }).kind, 'dropped', 'drag past the gutter returns 0 (@0x6045c/@0x5f82c)');
  assert.deepEqual(g.cursor, { x: 200, y: 120 }, 'the dropped sample moved nothing');
});

test('gates/drops: out-of-frame release drops, no gesture drops, sentinel cells (-1 @0x97d18/@0x97d40/@0x97d68)', () => {
  const s = centreSession();
  assert.equal(pressCursor4(s, { x: 500, y: 100 }).kind, 'dropped');
  assert.equal(s.touch.pressX, -1, 'a dropped press arms nothing — the cells keep the sentinel');
  s.touch.pressX = 500; // stale RAM press from before a live frame change (@0x94eec re-tests it)
  s.touch.pressY = 100;
  assert.equal(releaseCursor4(s, { x: 110, y: 110 }).why, 'outside-frame', '@0x94eec: press point fails the frame test');
  pressCursor4(s, { x: 100, y: 100 });
  assert.equal(releaseCursor4(s, { x: 110, y: 300 }).why, 'outside-frame', '@0x95020: release point outside');
  const bare = centreSession();
  assert.equal(bare.touch.pressX, -1, 'empty touch cells are -1 sentinels');
  assert.equal(releaseCursor4(bare, { x: 110, y: 110 }).why, 'no-press-gesture');
  const done = centreSession();
  pressCursor4(done, { x: 100, y: 100 });
  releaseCursor4(done, { x: 100, y: 100 });
  assert.equal(done.touch.pressX, -1, 'the committed gesture clears its cells');
  assert.equal(done.touch.releaseX, 100, 'release cells +0x44/+0x48 hold the commit');
});

test('(d) resets: op14 (@0x8b524) and the camera procs recenter; op25/46/61 transitions do NOT', () => {
  const s = centreSession();
  pressCursor4(s, { x: 200, y: 120 });
  dragCursor4(s, { x: 110, y: 110 });
  assert.deepEqual(s.cursor, { x: 110, y: 110 });
  assert.equal(resetCursorForOp4(s, 14), true);
  assert.deepEqual(s.cursor, { x: 200, y: 120 }, 'MoveCenter tail of the op14 arm');

  const t = centreSession();
  pressCursor4(t, { x: 200, y: 120 });
  dragCursor4(t, { x: 110, y: 110 });
  for (const op of [25, 46, 61]) {
    assert.equal(resetCursorForOp4(t, op), false, `op${op} arm (@0x8b214/@0x8b0e0/@0x8b04c) does not touch the cursor`);
  }
  assert.deepEqual(t.cursor, { x: 110, y: 110 }, 'the cursor persists across transitions');
  assert.equal(resetCursorForCamera4(t, 'ProcMovingCamera'), true, 'Camera::ProcMovingCamera recenters');
  assert.equal(resetCursorForCamera4(centreSession(), 'SomeOtherProc'), false);
  const u = centreSession();
  u.cursor = { x: 42, y: 43 };
  resetCursorForSceneLoad4(u);
  assert.deepEqual(u.cursor, { x: 200, y: 120 }, 'ChangeLoadRes @0x9696c / LoadGameRes @0x96c08 recenters');
  assert.equal(u.latched, false, 'InitValue clears the +0x25 latch');
  assert.equal(u.evtState, -1);
});

test('(e) paint plan: two display sizes place the sprite cell at the cursor; unstaged art fails closed — blank canvas 0', () => {
  assert.deepEqual({ ...ROP4_CURSOR_COL }, { ...CURSOR_COL_ROP4 }, 'paint cell == the pinned hit slop');
  const name = cursorArtRecordName4({ s14: 2, s15: 0, s16: 1 });
  assert.equal(name, 'rop4-cursor-mot2-sub0-frame1', 'art is keyed BY NAME from the state cells');

  const big = centreSession();
  const p1 = buildRoP4CursorPaint4({ cursor: big.cursor, displayW: 400, displayH: 240 });
  assert.equal(p1.format, ROP4_CURSOR_PAINT_FORMAT);
  assert.deepEqual(p1.rect, cursorRect4(200, 120), 'sprite slot at the cursor cell: 200-8, 120-12, 18x22');
  assert.deepEqual(p1.rect, cursorCell4(big));
  assert.equal(p1.art.status, 'unstaged');
  assert.equal(p1.art.failClosed, ROP4_UNKNOWN_CURSOR_ART, 'fails closed BY NAME while no record is staged');
  assert.deepEqual([...p1.pixelCalls], [], 'no pixels invented — never a baked image id');
  assert.equal(p1.canvasBlank, true, 'the canvas stays blank 0 (0x0000 is opaque black)');

  const smallFrame = { x0: 0, y0: 0, w: 320, h: 200 };
  const small = makeCursor4({ frame: smallFrame, bg: smallFrame });
  const p2 = buildRoP4CursorPaint4({ cursor: small.cursor, displayW: 320, displayH: 200 });
  assert.deepEqual(p2.cursor, { x: 160, y: 100 }, 'initial centre follows the LIVE disp size (device-derived)');
  assert.deepEqual(p2.rect, cursorRect4(160, 100), 'the slot tracks the cursor, not a baked position');
  assert.equal(p2.canvasBlank, true);
  assert.throws(() => buildRoP4CursorPaint4({ cursor: big.cursor }), /live view size/,
    'no live size, no plan (read the display halves, never bake)');

  // Gate +0x24 == 0: DrawCursor skips @0x5e7f4 — nothing painted, even staged.
  const staged = { [name]: { width: 18, height: 22 } };
  const gated = buildRoP4CursorPaint4({ cursor: big.cursor, displayW: 400, displayH: 240, drawGate: 0, art: { s14: 2 }, stagedArt: staged });
  assert.equal(gated.gate.open, false);
  assert.deepEqual([...gated.pixelCalls], []);
  // Staged record: exactly one sprite call AT the cursor cell (the gap closes
  // when the art job stages `rop4-cursor-mot2-sub0-frame1`, nothing invented).
  const drawn = buildRoP4CursorPaint4({ cursor: big.cursor, displayW: 400, displayH: 240, art: { s14: 2, s16: 1 }, stagedArt: { [name]: staged[name] } });
  assert.equal(drawn.art.status, 'staged');
  assert.equal(drawn.pixelCalls.length, 1);
  assert.deepEqual(drawn.pixelCalls[0].rect, cursorRect4(200, 120));
  assert.equal(CURSOR4_IMMEDIATES.gutter, 9);
});
});

// --- tests/rop4-cursor-model.test.js ---
await __suiteDescribe("rop4-cursor-model", async () => {
/** Pack-4 cursor model pins (D2 build plan), node-only, no browser.
 *
 * Native source: `libroomofprey4.arm32`. Every claim carries its address;
 * the derivation lives in `.analysis/rop4/spec-content/cursor-model.md`
 * and the word table in
 * `tests/fixtures/rop4-cursor-model/native-words.json` is cross-checked
 * below (doc drift fails). PC+8 applied: onFunction dispatch
 * `addls pc,pc,r6,lsl#2 @0x8ae0c`, base 0x8ae14, DEFAULT @0x8ae10.
 *
 * NEVER open images. No browser. No src/ edits. Single-file run only.
 */


const words = JSON.parse(fs.readFileSync(
  path.join(path.dirname(fileURLToPath(__TESTS_URL)), 'fixtures', 'rop4-cursor-model', 'native-words.json'),
  'utf8',
));
const word = (symbol) => {
  const found = words.words.find((w) => w.symbol === symbol);
  assert.ok(found, `fixture pins ${symbol}`);
  return found;
};

/* Pure reference model of the native rules (ADDRESSES are the spec).
 * Cursor walks by 1:1 finger deltas from wherever it was; release never
 * assigns cursor := tap; confirm reads the cursor. Frame geometry and the
 * anchor are RUNTIME inputs (device-derived, never baked). */
const CLAMP_MIN = 8; // movlt r5,#8 @0x5fa0c (IMMEDIATE)
const PRESS_GUTTER = 9; // sub ip,ip,#9 @0x6045c/@0x5f82c (IMMEDIATE)
const GATE_OPEN = 100; // cmp r3,#0x64 @0x5ea64 (IMMEDIATE)

function inFullFrame(p, frame) {
  return p.x >= frame.x0 && p.x <= frame.x0 + frame.w
    && p.y >= frame.y0 && p.y <= frame.y0 + frame.h; // TouchCheckInsideGameFrame @0x5e284
}
function inPressBand(p, frame) {
  return p.x >= frame.x0 && p.x < frame.x0 + frame.w - PRESS_GUTTER
    && p.y >= frame.y0 && p.y < frame.y0 + frame.h - PRESS_GUTTER; // MoveTouchX/Y gates
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// One delta step through the MoveX/MoveY clamp window (touch flag path;
// X in [8,bgW-9] @0x5f8d8-0x5f9a0, Y mirror). Edge re-anchor omitted:
// the window + no-warp facts are what the build needs.
function stepAxis(cursor, delta, bg) {
  return clamp(cursor + delta, CLAMP_MIN, bg - 9);
}

function makeSession(frame, bg) {
  return {
    frame,
    bg,
    cursor: {
      // MoveCenter @0x5efb4 r1==0 arm: disp-derived centre (runtime values).
      x: frame.x0 + frame.w / 2,
      y: frame.y0 + frame.h / 2,
    },
    latched: false, // [cursor+0x25]; PressOkKey early-return @0x5f190
    anchor: { x: 0, y: 0 }, // [disp+0x16]/[disp+0x18]: live touch state
  };
}

// Press arm (Touch_Proc @0x94f90 -> MoveTouchX @0x6040c / MoveTouchY @0x5f7dc).
// The press sample re-bases the anchor (anchor := cursor + frame - touch),
// so the press-arm delta is identically 0: the press NEVER warps the cursor
// to the tap point (the no-warp fact); it only re-scans via the MoveX/MoveY
// tail (CheckMapEdge + CheckObject).
function press(session, p) {
  if (!inPressBand(p, session.frame)) return { kind: 'dropped', why: 'outside-press-band' };
  session.anchor.x = session.cursor.x + session.frame.x0 - p.x;
  session.anchor.y = session.cursor.y + session.frame.y0 - p.y;
  return { kind: 'tracked' };
}

// Drag sample: delta follows from the press point (pure 1:1 follow).
function drag(session, p) {
  if (!inPressBand(p, session.frame)) return { kind: 'dropped', why: 'outside-press-band' };
  const dx = p.x + session.anchor.x - session.frame.x0 - session.cursor.x;
  const dy = p.y + session.anchor.y - session.frame.y0 - session.cursor.y;
  session.cursor.x = stepAxis(session.cursor.x, dx, session.bg.w);
  session.cursor.y = stepAxis(session.cursor.y, dy, session.bg.h);
  return { kind: 'tracked' };
}

// Release arm (MoveTouchXY @0x6030c full-frame gates, then PressOkKey @0x5f178).
function release(session, pressPt, relPt, hitAt) {
  if (!inFullFrame(pressPt, session.frame) || !inFullFrame(relPt, session.frame)) {
    return { kind: 'dropped', why: 'outside-frame' }; // @0x94eec/@0x95020
  }
  const dx = relPt.x + session.anchor.x - session.frame.x0 - session.cursor.x;
  const dy = relPt.y + session.anchor.y - session.frame.y0 - session.cursor.y;
  session.cursor.x = stepAxis(session.cursor.x, dx, session.bg.w);
  session.cursor.y = stepAxis(session.cursor.y, dy, session.bg.h);
  if (session.latched) return { kind: 'confirm', hit: hitAt(session.cursor), latched: true };
  session.latched = true; // [cursor+0x25] := 1 @0x5f1e8
  return { kind: 'confirm', hit: hitAt(session.cursor), latched: false };
}

const DECODED = {
  sections: [{ x: 0, entries: [{ f: [100, 100, 40, 30], extra: 7 }] }],
  keyedA: [{ f: [3, 110, 110], extra: 9 }],
};
const SCENE = { id: 115, conditions: { count: 10, chunks: [{ id: 7, hex: 'ff' }, { id: 9, hex: 'ff' }] }, functions: { chunks: [] } };
const hitAt = (c) => {
  const at = tapAction4(DECODED, SCENE, c.x, c.y);
  return at.tap.kind === 'hit' ? at.tap.hit : null;
};

test('words: Touch_Proc arms, sentinels, gates (all addresses ride)', () => {
  assert.match(word('GameFrame::Touch_Proc arms').addr, /^0x94ca8$/);
  assert.equal(word('Touch_InitPressed sentinel').value, -1);
  assert.equal(word('Touch_InitReleased sentinel').value, -1);
  assert.equal(word('Touch_InitDragged sentinel').value, -1);
  assert.equal(word('MoveTouchXY release semantics').value, 1);
  assert.deepEqual(word('CheckObject phase order').value, [4, 1, 3]);
  // Slop rect immediates cross-checked against the committed port geometry.
  assert.equal(word('GetCursorColX').value, 'cursorX - 8 (sub #8 @0x5e64c)');
  assert.deepEqual({ ...CURSOR_COL_ROP4 }, { dx: -8, dy: -12, w: 18, h: 22 });
  assert.deepEqual(cursorRect4(110, 110), { x: 102, y: 98, w: 18, h: 22 });
  assert.deepEqual(CHECK_PHASES_ROP4.map((p) => p.kind), [4, 1, 3]);
  assert.equal(TRIGGER_OK_ROP4, 2);
});

test('tap-vs-drag distinction: clean far tap confirms at the stale cursor (miss), drag confirms at the walked endpoint', () => {
  const frame = { x0: 0, y0: 0, w: 400, h: 240 };
  const bg = { w: 400, h: 240 };
  // Cursor rests far from the hotspot (scene-entry centre area).
  const s = makeSession(frame, bg);
  s.cursor = { x: 30, y: 30 };
  s.latched = false;
  // Clean tap ON the hotspot (110,110): press re-bases the anchor, the
  // press-arm delta is identically 0 (no warp), and the release carries
  // zero delta — the cursor never leaves (30,30).
  press(s, { x: 110, y: 110 });
  assert.deepEqual(s.cursor, { x: 30, y: 30 }, 'press never warps (MoveTouchX @0x6040c delta identically 0)');
  const tap = release(s, { x: 110, y: 110 }, { x: 110, y: 110 }, hitAt);
  assert.equal(tap.kind, 'confirm');
  assert.deepEqual(s.cursor, { x: 30, y: 30 }, 'zero-delta release moves nothing (MoveTouchXY @0x6030c never assigns cursor := tap)');
  assert.equal(tap.hit, null, 'far tap misses natively at the stale cursor — the port answers the finger (D2)');
  // Tap already sitting on the cursor: native and port agree (the only case).
  const sOn = makeSession(frame, bg);
  sOn.cursor = { x: 110, y: 110 };
  press(sOn, { x: 110, y: 110 });
  const onTap = release(sOn, { x: 110, y: 110 }, { x: 110, y: 110 }, hitAt);
  assert.equal(onTap.hit?.kind, 'colAni', 'cursor-on-tap confirms (D1 order: colAni beats zone)');
  // Drag: press@30 re-bases, samples walk the cursor 1:1 to the endpoint.
  const s3 = makeSession(frame, bg);
  s3.cursor = { x: 30, y: 30 };
  press(s3, { x: 30, y: 30 });
  drag(s3, { x: 70, y: 70 });
  const dragRes = release(s3, { x: 30, y: 30 }, { x: 110, y: 110 }, hitAt);
  assert.deepEqual(s3.cursor, { x: 110, y: 110 }, 'cursor = pre-tap pos + summed finger deltas');
  assert.equal(dragRes.hit?.kind, 'colAni', 'walked endpoint confirms, not the release point by warp');
  // Clamped walk: bg smaller than the frame — the cursor stops at bg-9
  // while the finger keeps going, so confirm lands short of the finger.
  const s4 = makeSession(frame, { w: 200, h: 200 });
  s4.cursor = { x: 30, y: 30 };
  press(s4, { x: 30, y: 30 });
  const clip = release(s4, { x: 30, y: 30 }, { x: 390, y: 200 }, hitAt);
  assert.deepEqual(s4.cursor, { x: 191, y: 191 }, 'walk clamps at [8,bg-9] (MoveX @0x5f8d8-0x5f9a0)');
  assert.equal(clip.kind, 'confirm');
});

test('gates: press-band gutter, full-frame release, out-of-frame drop, latch', () => {
  const frame = { x0: 0, y0: 0, w: 400, h: 240 };
  const bg = { w: 400, h: 240 };
  const s = makeSession(frame, bg);
  // 9px gutter: press band shaved (MoveTouchX/Y @0x6045c/@0x5f82c), release full.
  assert.equal(press(s, { x: 395, y: 100 }).kind, 'dropped');
  assert.equal(inFullFrame({ x: 395, y: 100 }, frame), true);
  // Out-of-frame press or release drops the whole tap (@0x94eec/@0x95020).
  assert.equal(release(s, { x: 500, y: 100 }, { x: 110, y: 110 }, hitAt).why, 'outside-frame');
  assert.equal(release(s, { x: 110, y: 110 }, { x: 110, y: 300 }, hitAt).why, 'outside-frame');
  // Clamp window [8,bg-9] (MoveX @0x5f8d8-0x5f9a0): the walk cannot leave it.
  assert.equal(stepAxis(30, 1000, 400), 391);
  assert.equal(stepAxis(30, -1000, 400), 8);
  // Latch: second PressOkKey without consume is a no-op (@0x5f190).
  const s2 = makeSession(frame, bg);
  s2.cursor = { x: 110, y: 110 };
  const first = release(s2, { x: 110, y: 110 }, { x: 110, y: 110 }, hitAt);
  assert.equal(first.latched, false);
  const second = release(s2, { x: 110, y: 110 }, { x: 110, y: 110 }, hitAt);
  assert.equal(second.latched, true, 'port has no +0x25 latch and would double-fire');
});

test('init/resets/draw/PC+8 words ride with addresses', () => {
  const init = word('Cursor::InitValue');
  assert.equal(init.addr, '0x5f02c');
  assert.ok(init.immediates.some((i) => i.addr === '0x5f0a4' && i.value === 100 && i.class === 'IMMEDIATE'));
  const center = word('MoveCenter initial cursor');
  assert.equal(center.addr, '0x5efb4');
  assert.ok(center.resets.some((r) => r.includes('@0x9696c')), 'scene/resource load recenters');
  assert.ok(center.value.includes('op25/46/61'), 'non-reset arms named');
  const draw = word('DrawCursor');
  assert.equal(draw.addr, '0x5e7d8');
  assert.ok(draw.cells.some((c) => /no image-id immediate/.test(c)));
  assert.match(draw.value, /Map::DrawMap @0xaa70c/);
  assert.match(word('onFunction PC+8 dispatch').value, /base 0x8ae14/);
  assert.equal(GATE_OPEN, 100);
});

test('phone-case blindness: hit-only, cursor-free taps', () => {
  const src = fs.readFileSync(
    path.join(path.dirname(fileURLToPath(__TESTS_URL)), 'headless', 'rop4-mobile.mjs'), 'utf8');
  const tap = src.slice(src.indexOf("id: 'rop4-mobile-canvas-tap'"));
  const body = tap.slice(0, tap.indexOf('return {'));
  assert.match(body, /80,137:hit/, 'case asserts a hit at the tapped point');
  // [p4-H7] superseded: post-H3 the world lane WALKS the stepped cursor to
  // the target cell (`MoveTouchXY @0x6030c` release step + `PressOkKey
  // @0x5f178` confirms AT THE CURSOR CELL), so a mobile case that reads or
  // lands the cursor is on-model, not blind-breaking. The hit-at-the-tapped-
  // point assertion above is the load-bearing blindness proof that remains.
  const first = fs.readFileSync(
    path.join(path.dirname(fileURLToPath(__TESTS_URL)), 'headless', 'cases.mjs'), 'utf8');
  assert.match(first, /id: 'mobile-touch-first-room'/);
  assert.match(first, /mapId: 0/, 'pack-1 map-0 case: wrong pack for a pack-4 cursor, blind by construction');
});
});

// --- tests/rop4-darkthree.test.js ---
await __suiteDescribe("rop4-darkthree", async () => {
/** GAME-PACK 4 (RoP4) dark-three: endings scenes 88/157/161 reachability verdict.
 *
 * Re-derives, on the CURRENT tree, that the three unreachable ending scenes
 * are a fact about the game rather than a hole in the port's edge model:
 * - scene 86 still produces no event 10 after op60 landed (op60/op59 dispatch
 *   no cond event; op35 set unchanged; zero op38/op34/op41/op45 sites; map68
 *   has zero placements, so no tap can supply evt 10 either);
 * - bank b376 (F6 -> s88) has zero op80 sources corpus-wide (v-target 204 and
 *   raw 376 both empty over scenes AND system banks) and its only native
 *   writers are the zeroing reset (see rop4-entry-edges/writers.json sweep);
 * - the 156..162 cluster's parent map is closed under darkness: every static
 *   parent of 88/157/161 (and of their parents) is dark except s86 -> s156,
 *   which needs the unproducible event 10;
 * - the QTE-verdict fixpoint (s8->19, s43->44, s150->151 plus op80-superset
 *   closure) reaches 153 scenes / 32 ending scenes; the missed set is exactly
 *   {88, 157, 161};
 * - endings 20/21 keep live sites in reached scene 86 (F2/F1); endings
 *   22/23/24/25 are scene-only in 161/88 with zero system-bank sites, and
 *   chapter-select bank 349 arms never target the dark three, so no
 *   out-of-script in-script unlock exists (save-restore/debug: no script path).
 *
 * Static only (scenario bytes + committed parsers). Never views images.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const scenarioFile = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const fixtureFile = path.join(ROOT, 'tests', 'fixtures', 'rop4-darkthree', 'darkthree.json');
const manifestFile = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const recordsDir = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

/** Corpus-wide op80 parent map: target -> ['s12/F3', 'b376/F6', ...]. */
function buildParents(sc) {
  const parents = new Map();
  const add = (t, src) => {
    if (!parents.has(t)) parents.set(t, []);
    parents.get(t).push(src);
  };
  for (const [sid, s] of sc.byScene) {
    for (const c of s.functions.chunks) {
      for (const t of findOp80Targets(c.hex)) add(t.target, `s${sid}/F${c.id}`);
    }
  }
  for (const [bid, b] of sc.bySystem) {
    for (const c of b.functions.chunks) {
      for (const t of findOp80Targets(c.hex)) add(t.target, `b${bid}/F${c.id}`);
    }
  }
  return parents;
}

test('rop4 darkthree: scene 86 produces no event 10 (op60 changes nothing)', () => {
  const sc = loadScenario();
  const s86 = sc.byScene.get(86);
  const evts = new Set();
  let n38 = 0; let n34 = 0; let n41 = 0; let n45 = 0;
  const op60 = []; const op59 = [];
  for (const c of s86.functions.chunks) {
    for (const d of decodeRoP4Function(c.hex, { mapId: 86, chunkId: c.id })) {
      if (d.opcode === 35) evts.add(d.operands[0]);
      if (d.opcode === 38) n38 += 1;
      if (d.opcode === 34) n34 += 1;
      if (d.opcode === 41) n41 += 1;
      if (d.opcode === 45) n45 += 1;
      if (d.opcode === 60) op60.push(`F${c.id}`);
      if (d.opcode === 59) op59.push(`F${c.id}`);
    }
  }
  // Highest-value question: event 10 is still unproduced. op60 (battleStart,
  // F0 only) parks and releases into the op105 select -> op35(1); op59
  // (battleEnd) stores engine-internally and dispatches no cond event.
  assert.deepEqual([...evts].sort((a, b) => a - b), [1, 2, 3, 4, 6, 7, 8, 9]);
  assert.equal(n38, 0, 'no QTE verdict can mint evt 10 in scene 86');
  assert.equal(n34, 0, 'no minigame verdict can mint evt 10 in scene 86');
  assert.equal(n41, 0, 'no route answer can mint evt 10 in scene 86');
  assert.equal(n45, 0, 'no timer can mint evt 10 in scene 86');
  assert.deepEqual(op60, ['F0']);
  // C10 is the bare func ref '03' -> F3 (op80 -> 156): unfirable without evt 10.
  const c10 = s86.conditions.chunks.find((c) => c.id === 10);
  assert.equal(c10.hex, '03');
  const f3 = s86.functions.chunks.find((c) => c.id === 3);
  assert.deepEqual(findOp80Targets(f3.hex).map((t) => t.target), [156]);
  // Map68 (shared by 86/88/157/160/161/162) carries zero placements: no tap
  // can supply evt 10 either.
  const man = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const byName = new Map(man.records.map((r) => [r.name, r]));
  const rec = (n) => new Uint8Array(fs.readFileSync(
    path.join(recordsDir, `${String(byName.get(n).index).padStart(4, '0')}-${byName.get(n).hash}.bin`)));
  const mp68 = decodeRoP4MapFile(rec('df68_0'), { name: 'df68_0' });
  assert.equal(doorsOf(mp68).length, 0);
  assert.equal(zonesOf(mp68).length, 0);
  assert.equal(colAniOf(mp68).length, 0);
  // Pinned fixture agrees with the live rebuild.
  const pinned = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  assert.deepEqual(pinned.scene86.op35Events, [1, 2, 3, 4, 6, 7, 8, 9]);
});

test('rop4 darkthree: bank b376 has zero sources (dead bank, not a missing edge)', () => {
  const sc = loadScenario();
  const parents = buildParents(sc);
  // v-target for asset 376 is 376-172 = 204; raw 376 would be out of space.
  assert.deepEqual(parents.get(204) ?? [], [], 'no op80 site targets bank 376');
  assert.deepEqual(parents.get(376) ?? [], [], 'raw target 376 never appears');
  const b376 = sc.bySystem.get(376);
  const f6 = b376.functions.chunks.find((c) => c.id === 6);
  assert.deepEqual(findOp80Targets(f6.hex).map((t) => t.target), [88]);
  // Committed full-extent audit: 241 STRH-imm2 sites, only op80 writes the
  // transition cell; native writers are the zeroing reset (which cannot aim
  // at 376). b376 is genuinely dead, and system-bank chaining (bankToBank)
  // holds no edge into asset 376 per rop4-entry-edges/cbanks.json.
  const cbanks = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'cbanks.json'), 'utf8'));
  assert.deepEqual(cbanks.bankToScene['376'], [{ chunk: 6, target: 88 }]);
  const into376 = Object.values(cbanks.bankToBank)
    .flat().filter((e) => e.targetAsset === 376);
  assert.deepEqual(into376, []);
  const sceneInto376 = Object.values(cbanks.sceneToBank)
    .flat().filter((e) => e.targetAsset === 376);
  assert.deepEqual(sceneInto376, []);
});

test('rop4 darkthree: cluster parent map is closed under darkness', () => {
  const sc = loadScenario();
  const parents = buildParents(sc);
  const at = (t) => [...(parents.get(t) ?? [])].sort();
  assert.deepEqual(at(88), ['b376/F6', 's162/F1', 's87/F6']);
  assert.deepEqual(at(87), ['s162/F0']);
  assert.deepEqual(at(162), ['s159/F2']);
  assert.deepEqual(at(159), ['s157/F22', 's160/F0', 's161/F2']);
  assert.deepEqual(at(161), ['s159/F24', 's159/F26', 's159/F3']);
  assert.deepEqual(at(160), ['s158/F1']);
  assert.deepEqual(at(158), ['s157/F7', 's159/F0']);
  assert.deepEqual(at(157), ['s156/F2', 's156/F26', 's156/F4', 's158/F0']);
  assert.deepEqual(at(155), ['s156/F1']);
  // The sole outside edge needs event 10 from scene 86: unproducible (above).
  assert.deepEqual(at(156), ['s155/F0', 's157/F4', 's86/F3']);
  const pinned = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  for (const [k, v] of Object.entries(pinned.parents)) {
    assert.deepEqual(at(Number(k)), [...v].sort(), `pinned parents of s${k}`);
  }
});

test('rop4 darkthree: verdict fixpoint leaves exactly {88,157,161} dark', () => {
  const sc = loadScenario();
  const r2 = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
  // Committed fixpoint (placement+entry+C-chain+dispatch+system-bank, 134
  // scenes / 95 banks / 29 ending scenes) plus the three QTE-verdict edges
  // (s8 win ev8 -> 19; s43 win ev21 -> 44; s150 win ev28 -> 151), closed over
  // the op80 superset (any dispatch class can only select among these sites;
  // no new bank is reached, so no new bank chain opens).
  const seen = new Set(r2.restated.scenes);
  assert.equal(r2.restated.sceneCount, 134);
  const queue = [19, 44, 151];
  for (const s of queue) seen.add(s);
  while (queue.length > 0) {
    const u = queue.shift();
    const rec = sc.byScene.get(u);
    if (!rec) continue;
    for (const c of rec.functions.chunks) {
      for (const t of findOp80Targets(c.hex)) {
        if (t.target >= 0 && t.target <= 171 && !seen.has(t.target)) {
          seen.add(t.target);
          queue.push(t.target);
        }
      }
    }
  }
  const endings = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-endings', 'endings.json'), 'utf8'));
  const endScenes = new Set();
  for (const e of Object.values(endings.endings)) {
    for (const st of e.sites) if (st.bank === 'scene') endScenes.add(st.scene);
  }
  assert.equal(endScenes.size, 35);
  const hit = [...endScenes].filter((s) => seen.has(s)).sort((a, b) => a - b);
  const missed = [...endScenes].filter((s) => !seen.has(s)).sort((a, b) => a - b);
  // Verdict cascades open 23 (via 19), 60 (via 44->45), 154 (via 151->152->
  // 153); the s23->29->164..171 tail joins under the guards-ignored bar.
  for (const s of [19, 23, 44, 60, 151, 154]) {
    assert.ok(seen.has(s), `verdict cascade reaches scene ${s}`);
  }
  assert.deepEqual(missed, [88, 157, 161]);
  assert.equal(hit.length, 32);
  const pinned = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  assert.equal(pinned.fixpoint.sceneCount, seen.size);
  assert.deepEqual(pinned.fixpoint.endingScenesMissed, [88, 157, 161]);
});

test('rop4 darkthree: no out-of-script in-script unlock for the stranded endings', () => {
  const sc = loadScenario();
  const endings = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-endings', 'endings.json'), 'utf8'));
  assert.equal(Object.keys(endings.endings).length, 40);
  const sysSites = (eid) => endings.endings[String(eid)].sites.filter((s) => s.bank === 'system');
  // Endings 20/21 keep live sites in REACHED scene 86: only 22 (161-only)
  // and 23/24/25 (88-only) are stranded with the dark scenes.
  assert.deepEqual(
    endings.endings['20'].sites.filter((s) => s.bank === 'scene').map((s) => s.scene).sort((a, b) => a - b),
    [86, 157, 157, 161]);
  assert.deepEqual(
    endings.endings['21'].sites.filter((s) => s.bank === 'scene').map((s) => s.scene).sort((a, b) => a - b),
    [86, 157]);
  for (const eid of [22, 23, 24, 25]) {
    assert.deepEqual(sysSites(eid), [], `ending ${eid} has no system-bank site`);
  }
  // Chapter-select bank 349 (13-arm C0 over unlock-flag switches) arms only
  // scenes {90,98,103,127,138,113,150} + bank 380: never the dark three.
  const cbanks = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'cbanks.json'), 'utf8'));
  const chapTargets = (cbanks.bankToScene['349'] ?? []).map((e) => e.target);
  for (const s of [88, 157, 161]) {
    assert.ok(!chapTargets.includes(s), `chapter select never targets scene ${s}`);
  }
  assert.deepEqual([...new Set(chapTargets)].sort((a, b) => a - b), [90, 98, 103, 113, 127, 138, 150]);
  // Gallery tails (rop4-addressing) are an ending-catalog namespace, not an
  // op80 route: numerals coincide and prove nothing (committed). Cond 5
  // (endBit, the unlock-bank reader) has readers only, no writers beyond
  // op111: unlocking still requires entering the scene. No debug/script path
  // targets the dark three (parent map above is exhaustive corpus-wide).
  void sc;
});
});

// --- tests/rop4-dialogue-faithful.test.js ---
await __suiteDescribe("rop4-dialogue-faithful", async () => {
/** Pack-4 dialogue faithfulness vs the NATIVE (libroomofprey4.arm32).
 *
 *  Every native word below was READ from the shipped guest binary
 *  `.analysis/rop4/native/libroomofprey4.arm32` (ELF; first LOAD off==vaddr==0,
 *  so VA == file offset for every address below, same convention as
 *  tests/packs23-dialogue-faithful.test.js).
 *
 *  WHAT IS NEW HERE vs the committed suites (read, never edited):
 *  - tests/rop4-dialogue.test.js pins markup/measure/paging COUNTS and names
 *    lineHeight/boxRect/barRects UNKNOWN. It never reads DrawTextFrame,
 *    DrawText, DrawSDKString or the tap-advance immediates. Every placement /
 *    wrap / paging word below is NEW.
 *  - tests/rop4-mobiledialogue.test.js proves parks/captions by touch. It
 *    never compares a placement or wrap value to the native. Those are NEW.
 *  - .analysis/rop4/spec-content/portraits.md proves DrawTextFrame issues
 *    zero image loads. The zero-load BL-target closure is re-pinned here
 *    (NEW as executable assertions); the placement/wrap/paging words are NEW.
 *  - tests/rop1-dialogue-faithful.test.js / packs23-dialogue-faithful are
 *    models only (pack-1 verdict: faithful; packs 2/3: five defects).
 *
 *  VERDICT (disagreements first; DIFF-1/2/3 FIXED, pins rewritten forward):
 *  - DIFF-1 WRAP FIXED: native wraps at a width parameter; the display-W path feeds
 *    raw display W (400 at 400x240, NO margin subtraction @0x7d90c) while the
 *    one-shot path feeds a struct pointer (effectively never wraps). The port
 *    now breaks `;`-lines at a LIVE width (wrap check @0x7ca2c shape, single
 *    path, NO ladder) read per paint/tap — the 28 corpus lines that exceed
 *    400px grounded (max 840px) wrap instead of overflowing. No width is
 *    baked: callers without a live size keep the legacy no-wrap shape.
 *  - DIFF-2 PLACEMENT FIXED (arms pure, paint multi-line; absolute y still
 *    host fallback): the per-mode y arms live as separate pure functions
 *    (default D+4+D+8-0x27 @0x843b4; mode-1 D+12+5 @0x843dc;
 *    modes-3/5/6/7 D+16+D+12-0x39 @0x84324; mode-8 mvn-16 scaled @0x84374 +
 *    -0x13 @0x84388; mode-9 D+4+(D+8>>1) @0x844b4; mode-4 same -0x1d
 *    @0x844e0; mode-2 count-clamped-5 @0x84450/54 pitch-11 @0x84460), and the
 *    paint cites those addresses, paints every wrapped line at body pitch 21
 *    (@0x84108) with the 60-char slice gone. The op->mode mapping is still
 *    unsourced, so paint selects no arm and stays bottom-anchored (failed
 *    closed, not guessed).
 *  - DIFF-3 BOX FIXED: the port fills the DrawTextBackGround @0x8450c box at
 *    live size with the pinned 0x2a insets (@0x84664/74). Verticals hug the
 *    text block and the fill is opaque black (pack-4 black 0x0000 is OPAQUE);
 *    both are labelled host fallbacks — only the insets are native words.
 *  - PAGING MATCHES beyond page 0 (unlike pack 3's dismiss-all): native one
 *    tap consumes one pause-delimited stage (two-phase complete @0x85914-1c
 *    then advance @0x85920-50 via SetCurLineLength @0x848c4, bl @0x85940);
 *    the port turns one pause-page per tap and advances only on the last
 *    (app.js L17697-17728). Mechanism note (not a defect): the port is
 *    single-phase — it paints full text instantly, so the native
 *    complete-phase is vacuous.
 *  - IMAGES MATCH in both directions: DrawTextFrame issues zero image loads
 *    (12-target BL closure pinned below; image path SP_LoadSpriteImg
 *    @0xcaa10 -> LoadGbmMerger @0x9ea64 never called) and the port draws no
 *    portrait/frame art in dialogue (declared fallback-system-font paint).
 *
 *  REFUSED (would be guessing): which DrawText mode (1..9) each dialogue op
 *  selects (op->mode mapping unaudited); absolute box/text pixels (display
 *  struct at [D+#0x98] layout undecoded); line pitch of the dialogue body
 *  (0x15 @0x84108 and 0xb @0x84460 read, role by address only); which of the
 *  two width paths a given corpus string takes.
 *
 *  Owns: this file + tests/fixtures/rop4-dialogue-faithful/. No image is
 *  ever opened: instruction words, addresses, counts only.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const BOOT_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'boot.js'), 'utf8');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');
const DIALOGUE_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'dialogue.js'), 'utf8');

function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  assert.ok(((word >>> 25) & 0x7) === 0x5, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/* ============ DrawTextFrame @0x83e40: entry, signature, sole caller ============ */

test('p4 native text frame: DrawTextFrame @0x83e40 entry + stack-byte signature', () => {
  assert.equal(u32(0x83e40), 0xe92d4ff0, 'push {r4-r11,lr} @0x83e40');
  assert.equal(u32(0x83e48), 0xe5ddc058, 'ldrb ip,[sp,#0x58] @0x83e48 (5th arg byte)');
  assert.equal(u32(0x83e4c), 0xe59f5444, 'ldr r5,[pc,#0x444] @0x83e4c (global struct base)');
  assert.equal(u32(0x83e58), 0xe08f5005, 'add r5,pc,r5 @0x83e58');
});

test('p4 native text frame: sole caller is DrawText @0x8435c', () => {
  assert.equal(u32(0x8435c), 0xebfffeb7, 'bl DrawTextFrame @0x8435c');
  assert.equal(branchTarget(0x8435c), 0x83e40, 'bl @0x8435c -> DrawTextFrame');
  assert.equal(u32(0x84354), 0xe3a02000, 'mov r2,#0 @0x84354 (DrawText always passes r2=0)');
});

/* ============ zero image loads across @0x83e40..@0x84360 ============ */

test('p4 native text frame: external BL closure has no image loader', () => {
  // Pin the draw-call words (read, not inferred).
  assert.equal(u32(0x83fb0), 0xebffe513, 'bl @0x83fb0 -> text path A');
  assert.equal(branchTarget(0x83fb0), 0x7d404, 'bl @0x83fb0 -> 0x7d404');
  assert.equal(u32(0x840cc), 0xebffe606, 'bl @0x840cc -> text path B (line 1)');
  assert.equal(branchTarget(0x840cc), 0x7d8ec, 'bl @0x840cc -> 0x7d8ec');
  assert.equal(u32(0x84138), 0xebffe5eb, 'bl @0x84138 -> text path B (line 2)');
  assert.equal(branchTarget(0x84138), 0x7d8ec, 'bl @0x84138 -> 0x7d8ec');
  // Full external-target closure over the frame path (B and BL decoded;
  // intra-function branch targets excluded by range): no image loader.
  const tgts = new Set();
  for (let off = 0x83e40; off < 0x84360; off += 4) {
    const w = u32(off);
    if ((w >>> 28) !== 0xe) continue;
    if (((w >>> 25) & 0x7) !== 0x5) continue;
    let imm = (w & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    const t = (off + 8 + imm) >>> 0;
    if (t < 0x83e40 || t >= 0x84360) tgts.add(t);
  }
  const IMAGE_LOADERS = [0x9ea64, 0xcaa10, 0xcaa2c, 0xcb014, 0x9e63c];
  for (const loader of IMAGE_LOADERS) {
    assert.ok(!tgts.has(loader), `image loader @${loader.toString(16)} not called from the frame path`);
  }
  for (const callee of [0x49274, 0x492b0, 0x7bd94, 0x7bffc, 0x7c068, 0x7d404, 0x7d8ec, 0x7e6c4, 0x7ee5c, 0x83c10, 0x97c1c, 0xa00c8]) {
    assert.ok(tgts.has(callee), `frame path calls @${callee.toString(16)}`);
  }
});

test('p4 dialogue images: port draws no portrait/frame art (matches native)', () => {
  // [p4-H2 move-back] the old pin demanded the report carry the exact
  // `text: 'fallback-system-font ...'` literal. The paint now walks the
  // native metrics grid (per-glyph advance @0x7bd2c/@0x7bf9c, markup ink
  // @0x7bd34, pitch @0x84108) through `nativefont.js`, so the report
  // declares `ROP4_NATIVE_FONT_STATUS` instead — which still states the
  // load-bearing truth this test protects: the MXFont FACE is unresolved
  // and the paint composites NO portrait/frame art (the assertions below
  // on the paint body are untouched).
  assert.ok(BOOT_SRC.includes('ROP4_NATIVE_FONT_STATUS'),
    'port paint report declares the native-metrics host-face text status (no native art)');
  assert.ok(BOOT_SRC.includes("from '../render/nativefont.js'"),
    'the native-metrics walker is the wired text path');
  const paintStart = BOOT_SRC.indexOf('async function paintSceneFrame');
  const paintEnd = BOOT_SRC.indexOf('paintSceneFrame,', paintStart);
  const paintBody = BOOT_SRC.slice(paintStart, paintEnd);
  assert.ok(!/portrait|frame art|drawImage/.test(paintBody), 'dialogue paint draws no portrait/frame art');
});

/* ============ DrawText @0x842a0: mode jump table (PC+8 rule) ============ */

test('p4 native DrawText @0x842a0: mode dispatch sub#1/cmp#8/addls', () => {
  assert.equal(u32(0x842a0), 0xe92d40f0, 'push {r4-r6,lr} @0x842a0');
  assert.equal(u32(0x842d8), 0xe2433001, 'sub r3,r3,#1 @0x842d8 (mode-1 index)');
  assert.equal(u32(0x842dc), 0xe3530008, 'cmp r3,#8 @0x842dc');
  assert.equal(u32(0x842e0), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x842e0');
  // addls+4 slot is the out-of-range DEFAULT, not case 0 (ARM trap note).
  assert.equal(branchTarget(0x842e4), 0x8439c, 'DEFAULT -> @0x8439c (mode 0 / >9)');
  assert.equal(branchTarget(0x842e8), 0x843c4, 'case 0 (mode 1) -> @0x843c4');
  assert.equal(branchTarget(0x842ec), 0x84408, 'case 1 (mode 2) -> @0x84408');
  assert.equal(branchTarget(0x842f0), 0x8430c, 'case 2 (mode 3) -> @0x8430c');
  assert.equal(branchTarget(0x842f8), 0x8430c, 'case 4 (mode 5) -> @0x8430c');
  assert.equal(branchTarget(0x842fc), 0x8430c, 'case 5 (mode 6) -> @0x8430c');
  assert.equal(branchTarget(0x84300), 0x8430c, 'case 6 (mode 7) -> @0x8430c');
  assert.equal(branchTarget(0x84304), 0x84368, 'case 7 (mode 8) -> @0x84368');
  assert.equal(branchTarget(0x84308), 0x844a0, 'case 8 (mode 9) -> @0x844a0');
  // So: modes 3/5/6/7 share @0x8430c; 1->@0x843c4; 2->@0x84408; 4->@0x844c4; 8->@0x84368; 9->@0x844a0.
});

/* ============ per-arm y formulas (IMMEDIATE vs CONSTANT-RAM vs DEVICE) ============ */

test('p4 native DrawText arms: y immediates with addresses', () => {
  assert.equal(u32(0x84324), 0xe2444039, 'sub r4,r4,#0x27 @0x84324 (modes 3/5/6/7: D+16+D+12-39)');
  assert.equal(u32(0x84374), 0xe3e0400f, 'mvn r4,#0xf @0x84374 (mode 8: factor -16)');
  assert.equal(u32(0x84388), 0xe2433013, 'sub r3,r3,#0x13 @0x84388 (mode 8: D+12+D+16-19)');
  assert.equal(u32(0x843b4), 0xe2444027, 'sub r4,r4,#0x27 @0x843b4 (default: D+4+D+8-39)');
  assert.equal(u32(0x843d0), 0xe352004e, 'cmp r2,#0x4e @0x843d0 (mode-1 selector)');
  assert.equal(u32(0x843dc), 0xe2844005, 'add r4,r4,#5 @0x843dc (mode 1: D+12+5)');
  assert.equal(u32(0x84450), 0xe3530005, 'cmp r3,#5 @0x84450 (mode-2 count clamp)');
  assert.equal(u32(0x84454), 0xa3a03005, 'movge r3,#5 @0x84454 (clamp to 5)');
  assert.equal(u32(0x84460), 0xe3a0400b, 'mov r4,#0xb @0x84460 (mode-2 pitch 11)');
  assert.equal(u32(0x844e0), 0xe244401d, 'sub r4,r4,#0x1d @0x844e0 (mode 4: D+4+(D+8>>1)-29)');
  assert.equal(u32(0x8422c), 0xe247705a, 'sub r7,r7,#0x5a @0x8422c (mode-9 pre: -90)');
  assert.equal(u32(0x84020), 0xe2477016, 'sub r7,r7,#0x16 @0x84020 (mode-2/6 fast path: -22)');
  assert.equal(u32(0x84208), 0xe287785a, 'add r7,r7,#0x5a0000 @0x84208 (mode-4 pre: +0x5a halfword)');
  // Display-size inputs are DEVICE-DERIVED (getGraphics @0x97c1c), never immediates.
  assert.equal(branchTarget(0x83fe4), 0x97c1c, 'bl @0x83fe4 -> getGraphics');
  assert.equal(branchTarget(0x84240), 0x97c1c, 'bl @0x84240 -> getGraphics');
  assert.equal(branchTarget(0x84414), 0x97c1c, 'bl @0x84414 -> getGraphics');
});

test('p4 native frame: body line pitch 21 @0x84108', () => {
  assert.equal(u32(0x84108), 0xe2899015, 'add sb,sb,#0x15 @0x84108 (second body line = y+21)');
});

test('p4 native text background: DrawTextBackGround @0x8450c with 0x2a insets', () => {
  assert.equal(u32(0x8450c), 0xe92d47f0, 'push @0x8450c (DrawTextBackGround entry)');
  assert.equal(u32(0x84664), 0xe28e202a, 'add r2,lr,#0x2a @0x84664 (bg +42)');
  assert.equal(u32(0x84674), 0xe24cc02a, 'sub ip,ip,#0x2a @0x84674 (bg -42)');
  assert.equal(u32(0x84548), 0xe243303f, 'sub r3,r3,#0x3f @0x84548 (op dispatch base 63)');
  assert.equal(u32(0x8454c), 0xe353002c, 'cmp r3,#0x2c @0x8454c (ops 63..107 range)');
  assert.equal(u32(0x84550), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x84550 (bg jump table)');
});

/* ============ wrap: single value per path, NO ladder ============ */

test('p4 native wrap check: single width-vs-x site @0x7ca20-30', () => {
  assert.equal(u32(0x7ca20), 0xe59dc034, 'ldr ip,[sp,#0x34] @0x7ca20 (width param)');
  assert.equal(u32(0x7ca2c), 0xe15c0003, 'cmp ip,r3 @0x7ca2c (width vs x+advance)');
  assert.equal(u32(0x7ca30), 0xaa00005e, 'bge @0x7ca30 -> @0x7cbb0 (fits: stay on line)');
  assert.equal(0x7ca30 + 8 + 0x5e * 4, 0x7cbb0, 'bge target resolves to @0x7cbb0');
});

test('p4 native wrap width: display-W path feeds RAW display W (no subtraction, no ladder)', () => {
  assert.equal(u32(0x7d904), 0xeb0068c4, 'bl getGraphics @0x7d904 (inside 0x7d8ec)');
  assert.equal(branchTarget(0x7d904), 0x97c1c, 'bl @0x7d904 -> getGraphics');
  assert.equal(u32(0x7d90c), 0xe5903020, 'ldr r3,[r0,#0x20] @0x7d90c (width = display W, NO sub)');
  assert.equal(u32(0x7d910), 0xe594e008, 'ldr lr,[r4,#8] @0x7d910 (r3 untouched: no margin arm)');
  // The one-shot path passes a struct pointer as width (never wraps):
  assert.equal(u32(0x83f48), 0xe795500a, 'ldr r5,[r5,sl] @0x83f48 (pointer, not pixels)');
  assert.equal(u32(0x83f84), 0xe1a03005, 'mov r3,r5 @0x83f84 (pointer -> width slot of 0x7d404)');
  // So: single value per path (400 device-derived, or effectively infinite),
  // selected by path — NOT a mode-selected ladder like pack 3's
  // (lcdW-0x14/-0x28/-0x3c/-0x32); no such sub-ladder exists in the frame path.
});

/* ============ tap advance: two-phase, one tap = one stage ============ */

test('p4 native tap advance: KeyPressedInTextBox two-phase via SetCurLineLength', () => {
  assert.equal(u32(0x858b4), 0x1a000016, 'bne @0x858b4 -> @0x85914 (reveal running: complete it)');
  assert.equal(u32(0x85914), 0xe5953350, 'ldr r3,[r5,#0x350] @0x85914 (total)');
  assert.equal(u32(0x85918), 0xe585334c, 'str r3,[r5,#0x34c] @0x85918 (phase 1: complete stage)');
  assert.equal(u32(0x85920), 0xe5d52324, 'ldrb r2,[r5,#0x324] @0x85920 (phase 2 gate)');
  assert.equal(u32(0x8592c), 0xe5d52344, 'ldrb r2,[r5,#0x344] @0x8592c (stage counter)');
  assert.equal(u32(0x85930), 0xe5853334, 'str r3,[r5,#0x334] @0x85930');
  assert.equal(u32(0x85938), 0xe2823001, 'add r3,r2,#1 @0x85938 (counter +1: ONE stage per tap)');
  assert.equal(u32(0x8593c), 0xe5c53344, 'strb r3,[r5,#0x344] @0x8593c');
  assert.equal(u32(0x85940), 0xebfffbdf, 'bl SetCurLineLength @0x85940');
  assert.equal(branchTarget(0x85940), 0x848c4, 'bl @0x85940 -> SetCurLineLength @0x848c4');
  assert.equal(u32(0x85944), 0xe1a00005, 'mov r0,r5 @0x85944');
  assert.equal(u32(0x85948), 0xe585734c, 'str r7,[r5,#0x34c] @0x85948 (new reveal length)');
  assert.equal(u32(0x84954), 0xe3530047, "cmp r3,#0x47 @0x84954 (SetCurLineLength: op 71 'G'?)");
  assert.equal(u32(0x84958), 0x1353004e, "cmpne r3,#0x4e @0x84958 (op 78 'N'?)");
});

/* ============ port paging: turns beyond page 0, advances only last ============ */

test('p4 port paging: one tap turns one pause-page; advance only on the last', () => {
  assert.ok(APP_SRC.includes('rop4DialoguePaging.pageIndex += 1'), 'tap turns the page while pages remain');
  assert.ok(APP_SRC.includes("if (rop4DialoguePaging.pageIndex < laid.stats.pageCount - 1)"), 'turn gated on pages remaining');
  assert.ok(APP_SRC.includes('dialogue:page-'), 'page-turn published per tap');
  assert.ok(APP_SRC.includes('rop4Boot.session.advanceDialogue()'), 'last page advances the string');
  assert.ok(APP_SRC.includes('KeyPressedInTextBox @0x85874'), 'tap path cites the native advance');
  assert.ok(APP_SRC.includes('SetCurLineLength'), 'tap path cites SetCurLineLength');
});

/* ============ DIFFs (live defects; inequalities pin them green) ============ */

test('DIFF-1 p4 wrap: port breaks `;`-lines at live display W, no text lost', () => {
  // A move back to never-wrap would mean: the 28 overwide corpus lines run
  // as single overflowing lines again (native breaks them mid-line at the
  // wrap check @0x7ca2c) — text visually lost past the frame edge.
  const fix = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-dialogue-faithful', 'overwidth.json'), 'utf8'));
  assert.equal(fix.length, 28, '28 `;`-lines exceed 400px grounded (han x10/space x3/other x7)');
  assert.equal(fix[0].widthPx, 840, 'longest grounded line is 840px');
  assert.ok(fix.every((r) => r.widthPx > 400), 'every pinned line would wrap at native width 400');
  // W below is the OBSERVED device value at 400x240 (getGraphics @0x97c1c):
  // the literal lives in this test only — the product reads W live per
  // paint/tap and fail-closes without it (liveWidth), never baking a value.
  const W = 400;
  assert.ok(!/\b400\b/.test(DIALOGUE_SRC), 'no baked width literal lives in the dialogue module');
  const long = fix[0].text;
  const laid = layoutRoP4Dialogue([{ t: 'text', s: long }], 'overwidth', { widthPx: W });
  assert.equal(laid.wrapWidthPx, W, 'layout records the live width it wrapped at');
  assert.ok(laid.lines.length > 1, 'the 840px line breaks at live display W');
  assert.ok(laid.lines.every((l) => l.widthPx <= W), 'every wrapped line fits the native width');
  assert.equal(laid.lines.map((l) => l.text).join(''), long, 'rejoining the pieces loses no text');
  assert.equal(laid.stats.pageCount, 1, 'wrap adds lines, never pages (pages stay pause-delimited)');
  assert.deepEqual(
    wrapRoP4TextToWidth(long, W, 'overwidth'),
    laid.lines.map((l) => l.text),
    'layout wrap and caption wrap agree glyph-for-glyph',
  );
  assert.deepEqual(
    layoutRoP4CaptionLines(laid.lines.map((l) => l.text).join('\n'), W, 'overwidth'),
    laid.lines.map((l) => l.text),
    'caption wrap is idempotent over layout-wrapped pages',
  );
  // Callers with no live size keep the legacy shape (no auto-wrap, no guess).
  const legacy = layoutRoP4Dialogue([{ t: 'text', s: long }], 'overwidth');
  assert.equal(legacy.lines.length, 1, 'no width, no wrap (legacy shape preserved)');
  assert.equal(legacy.wrapWidthPx, null, 'unwrapped layout records a null wrap width');
  assert.throws(() => layoutRoP4Dialogue([{ t: 'text', s: long }], 'overwidth', { widthPx: 0 }), RangeError,
    'a non-live width fail-closes instead of baking');
});

test('DIFF-2 p4 placement: per-mode y arms pinned pure; paint multi-line at pitch 21', () => {
  // A move back to caption.slice(0,60) at (8, H-12) would mean: multi-line
  // pages collapse to one truncated line again and no native y word is
  // cited anywhere in the paint path.
  // The arms stay separate pure functions (never one formula) over
  // caller-supplied live halfwords; sample D exercises every arm:
  const D = { d4: 100, d8: 200, d12: 50, d16: 60 };
  assert.equal(rop4DialogueTextY(0, D), 100 + 200 - 0x27, 'default D+4+D+8-0x27 @0x843b4');
  assert.equal(rop4DialogueTextY(10, D), 100 + 200 - 0x27, 'mode >9 falls to DEFAULT @0x8439c');
  assert.equal(rop4DialogueTextY(1, D), 50 + 5, 'mode-1 D+12+5 @0x843dc');
  for (const m of [3, 5, 6, 7]) {
    assert.equal(rop4DialogueTextY(m, D), 60 + 50 - 0x39, `mode-${m} D+16+D+12-0x39 @0x84324`);
  }
  assert.equal(rop4DialogueTextY(4, D), 100 + (200 >> 1) - 0x1d, 'mode-4 D+4+(D+8>>1)-0x1d @0x844e0');
  assert.equal(rop4DialogueTextY(8, D, { count: 2 }), (50 + 60 - 0x13) - 16 * 2, 'mode-8 scaled -0x13 @0x84388');
  assert.equal(rop4DialogueTextY(9, D), 100 + (200 >> 1), 'mode-9 D+4+(D+8>>1) (pre -90 @0x8422c on r7)');
  assert.equal(ROP4_DIALOGUE_BODY_PITCH, 21, 'body pitch 21 (add sb,#0x15 @0x84108)');
  assert.equal(ROP4_DIALOGUE_MODE2_PITCH, 11, 'mode-2 pitch 11 (mov r4,#0xb @0x84460)');
  assert.equal(ROP4_DIALOGUE_MODE2_MAXLINES, 5, 'mode-2 clamp 5 (cmp#5 @0x84450 + movge#5 @0x84454)');
  assert.deepEqual([...rop4DialogueMode2Rows(10, 7)], [10, 21, 32, 43, 54], 'mode-2 rows clamp 7->5 at pitch 11');
  // Fail-closed where the audit refused: mode-2 anchor (centering
  // unaudited), mode-1 [ev+#0xc8]==0x4e selector, mode-8 without a count.
  assert.throws(() => rop4DialogueTextY(2, D), RangeError, 'mode-2 anchor fail-closes (no op->mode map sourced)');
  assert.throws(() => rop4DialogueTextY(1, D, { evC8: 0x4e }), RangeError, 'mode-1 0x4e selector fail-closes @0x843d0');
  assert.throws(() => rop4DialogueTextY(8, D), RangeError, 'mode-8 without a count fail-closes @0x84374');
  assert.throws(() => rop4DialogueTextY('1', D), RangeError, 'non-integer mode fail-closes');
  // The paint cites the native words, paints every wrapped line at pitch
  // 21, and truncates nothing. The absolute y stays a labelled host
  // fallback: the op->mode mapping is still unsourced, so no arm is
  // selected in paint (failed closed, not guessed).
  assert.ok(!BOOT_SRC.includes('caption.slice(0, 60)'), '60-char truncation is gone from the paint');
  assert.ok(!BOOT_SRC.includes('fillText(caption.slice(0, 60), 8, logical.height - 12)'),
    'invented single-line (8, H-12) paint is gone');
  assert.ok(BOOT_SRC.includes('ROP4_DIALOGUE_BODY_PITCH'), 'paint steps lines by body pitch 21 @0x84108');
  assert.ok(BOOT_SRC.includes('layoutRoP4CaptionLines(caption, liveW'), 'paint wraps at live W, paints all lines');
  for (const addr of ['@0x843b4', '@0x843dc', '@0x84324', '@0x84388', '@0x844e0', '@0x84460']) {
    assert.ok(BOOT_SRC.includes(addr), `paint cites the native y word ${addr} (origin inherited)`);
  }
});

test('DIFF-3 p4 box: background box painted at live size with 0x2a insets', () => {
  // A move back to no box would mean: bare caption text with no dialogue
  // frame again (native paints DrawTextBackGround @0x8450c next to DrawText
  // in the same UI flow, pinned below).
  assert.equal(branchTarget(0x8a688), 0x842a0, 'bl @0x8a688 -> DrawText');
  assert.equal(branchTarget(0x8a6c4), 0x8450c, 'bl @0x8a6c4 -> DrawTextBackGround');
  assert.equal(ROP4_DIALOGUE_BG_INSET, 0x2a, 'insets 0x2a (add @0x84664 / sub @0x84674)');
  assert.deepEqual(rop4DialogueBoxInset({ x: 0, y: 0, w: 400, h: 240 }, 'probe'),
    { x: 42, y: 42, w: 316, h: 156 }, 'inset helper cuts 42 per edge (native rect display-derived; host supplies its rect live)');
  assert.throws(() => rop4DialogueBoxInset({ x: 0, y: 0, w: 0, h: 10 }), RangeError, 'empty rect fail-closes');
  const paintStart = BOOT_SRC.indexOf('async function paintSceneFrame');
  const paintEnd = BOOT_SRC.indexOf('paintSceneFrame,', paintStart);
  const paintBody = BOOT_SRC.slice(paintStart, paintEnd);
  assert.ok(paintBody.includes('ROP4_DIALOGUE_BG_INSET'), 'dialogue paint cuts the pinned 0x2a insets');
  assert.ok(paintBody.includes('@0x8450c'), 'dialogue paint cites DrawTextBackGround @0x8450c');
  assert.ok(/fillRect\(inset/.test(paintBody), 'dialogue paint fills the inset box (opaque black: pack-4 black 0x0000 is OPAQUE)');
  assert.ok(!/drawImage|portrait/.test(paintBody), 'box+text paint still loads no images (DrawTextFrame zero-load rule kept)');
});
});

// --- tests/rop4-drawarms.test.js ---
await __suiteDescribe("rop4-drawarms", async () => {
/** RoP4 draw arms: df2124 (collect-popup, op117) + df2196 (event-icon, op75).
 *
 * VERDICT: BOTH WERE LIVE GAPS, NOW STAGED. A Draw reaches each record on a
 * reachable path while the port painted nothing; the 2026-09-18 staging job
 * landed df2124_0 (5 kids) + df2196_0 (20 kids, 88,103 B raw) into the shared
 * opcode-effect group WITH loader bindings (ROP4_CG_EFFECT_ASSETS +
 * resolvers + cg.json op75/op117 rows), served via the existing
 * `loadScenePixels`/`loadCgImageGroup` mechanism. The former RED-BY-DESIGN
 * test below is retired green by those pixels — a move back (files missing)
 * reopens the gap and fails loudly. The effect renderer that paints them on
 * screen is still open (staging binds pixels, it does not paint them).
 *
 * Why this is a gap and not a repeat of the portraits (bucket B):
 * portraits had a LOADER (CharMenu::LoadCharSpr @0x502a0) but their reader,
 * DrawTextFrame @0x83e40, issues ZERO image draws. Here BOTH readers draw:
 * - 2196: @0x8000c (via @0x7ffcc fallthrough) loops the SAME evmgr+0x7a0
 *   table / +0x7b2 count SetIconImg @0x8024c writes, and per entry calls
 *   @0x9ad80 (child-descriptor fetch) + @0x9e6d4 (blit). A loader is not a
 *   draw — this is the draw.
 * - 2124: popup draw @0x9544c kind-1 arm @0x95968 (op117 writes kind 1)
 *   reaches @0x95620 -> @0x9ad80(&gf+0x130, child 1) + @0x9e63c (blit),
 *   where +0x130 is the LoadGbmMerger output for img 0x84c=2124 written by
 *   SetCollectPopup's first-popup arm @0x95e48-0x95e54 (taken in BOTH +0xfc
 *   branches: the +0xfc==0 loader rejoins at @0x95d90 before the check).
 *
 * Jump-table discipline: `addls pc,pc,rN,lsl#2` tables start at PC+8, so the
 * branch in the addls+4 slot is the out-of-range DEFAULT, not case 0
 * (@0x95594 table: base @0x9559c, DEFAULT @0x95618; @0x95838 table likewise).
 *
 * Owns: this file + tests/fixtures/rop4-drawarms/. Reads (never writes):
 * .analysis/rop4/native/libroomofprey4.arm32, scenario/coverage/reach
 * fixtures, census/buckets fixtures, public/assets4 manifest files.
 * No image is ever opened: ids, dims, counts, words, hashes only.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-drawarms', 'drawarms.json'), 'utf8'));
const cov = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));
const censusFix = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-unreferenced', 'census.json'), 'utf8'));
const reach2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/* ---------------- df2196: EventMgr::SetIconImg -> icon draw @0x8000c ---------------- */

test('rop4 drawarms: 2196 loader SetIconImg @0x8024c cites img 0x894 (= 2196)', () => {
  assert.equal(guestW32(0x8025c), 0xe3a01e89, '@0x8025c mov r1,#0x890');
  assert.equal(guestW32(0x80260), 0xe2811004, '@0x80260 add r1,#4 (-> 0x894 = 2196)');
  assert.equal(guestBranchTarget(0x80270), 0x9ea64, '@0x80270 -> LoadGbmMerger (2196 into evmgr+0x798)');
  // op75 slot tail-calls the loader: two UM_ByteToInt16 decodes then `b @0x8024c`.
  assert.equal(guestBranchTarget(0x8a0ec), 0x8024c, 'op75 slot @0x8a0ec -> SetIconImg @0x8024c');
});

test('rop4 drawarms: 2196 DRAW @0x8000c blits every tabled icon (not zero-draw)', () => {
  // Entry preset + loop over the SAME cells the loader writes.
  assert.equal(guestW32(0x80008), 0xe3a03e7b, 'fallthrough preset @0x80008 mov r3,#0x7b0 (count cell +0x7b2)');
  assert.equal(guestW32(0x80038), 0xe2809e79, '@0x80038 add sb,r0,#0x790 (group base arm)');
  assert.equal(guestW32(0x8003c), 0xe2804e7a, '@0x8003c add r4,r0,#0x7a0 (entry table arm)');
  assert.equal(guestW32(0x80048), 0xe2899008, '@0x80048 add sb,#8 (-> evmgr+0x798 = 2196 group)');
  assert.equal(guestW32(0x8004c), 0xe284400c, '@0x8004c add r4,#0xc (entry cursor)');
  // Per entry: child-descriptor fetch + blit — the portraits' DrawTextFrame
  // has no such pair; this reader DOES draw.
  assert.equal(guestBranchTarget(0x80060), 0x9ad80, '@0x80060 -> child fetch @0x9ad80 (0x48-stride sprite records)');
  assert.equal(guestBranchTarget(0x800b8), 0x9e6d4, '@0x800b8 -> image blit @0x9e6d4 (0x9e63c family)');
  // Draw host: @0x88f1c calls the @0x7ffcc prologue that falls into @0x8000c.
  assert.equal(guestBranchTarget(0x88f40), 0x7ffcc, '@0x88f40 -> icon draw prologue @0x7ffcc (falls into @0x8000c)');
});

test('rop4 drawarms: op75 sites re-measured 35/35 reachable (all banks in fixpoint)', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const W = [...FUNCTION_WIDTHS_ROP4];
  let total = 0;
  const banks = new Set();
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        if (op === 75) { total += 1; banks.add(rec.id); }
        i += W[op];
      }
    }
  }
  assert.equal(total, 35, 'op75 total sites 35 (independent byte-scan)');
  assert.deepEqual([...banks].sort((a, b) => a - b), [0, 1, 2, 3, 4, 7, 9, 22, 26, 163], 'op75 banks');
  const fix = new Set(reach2.restated.scenes);
  for (const bank of banks) assert.ok(fix.has(bank), `op75 bank ${bank} inside the 134-scene fixpoint`);
  const byOp = new Map(cov.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(75).reachSites, 35, 'fixture reachSites 35/35 agrees');
});

/* ---------------- df2124: SetCollectPopup -> popup draw kind-1 arm ---------------- */

test('rop4 drawarms: 2124 loader first-popup arm cites img 0x84c (= 2124)', () => {
  assert.equal(guestW32(0x95e48), 0xe3a01d21, '@0x95e48 mov r1,#0x840');
  assert.equal(guestW32(0x95e4c), 0xe281100c, '@0x95e4c add r1,#0xc (-> 0x84c = 2124)');
  assert.equal(guestW32(0x95e50), 0xe2840e13, '@0x95e50 add r0,r4,#0x130 (group slot)');
  assert.equal(guestBranchTarget(0x95e54), 0x9ea64, '@0x95e54 -> LoadGbmMerger (2124 into obj+0x130)');
  // The +0xfc==0 loader rejoins at @0x95d90 BEFORE the +0x130 check, so the
  // merger path is taken on first popup in BOTH branches — no +0xfc gate.
});

test('rop4 drawarms: 2124 DRAW kind-1 arm @0x95968 reaches @0x9ad80+@0x9e63c', () => {
  // Jump table with DEFAULT in the addls+4 slot (not case 0).
  assert.equal(guestW32(0x95594), 0x908ff101, '@0x95594 addls pc,pc,r1,lsl#2 (kind dispatch)');
  assert.equal(guestBranchTarget(0x95598), 0x95618, 'DEFAULT @0x95618 (out-of-range kinds)');
  // Popup draw stages &obj+0x130 for the image fetch.
  assert.equal(guestW32(0x95554), 0xe285ce13, '@0x95554 add ip,r5,#0x130');
  assert.equal(guestW32(0x9555c), 0xe58dc05c, '@0x9555c str ip,[sp,#0x5c] (fetch base)');
  // Kind-1 (op117's kind) arm draws child 1, then unconditionally blits:
  // re-read kind, `bne @0x95620` (kind 1 != 0: always taken), @0x95618's
  // `beq done` only skips kind 0.
  assert.equal(guestW32(0x95968), 0xe59d1044, 'kind-1 arm @0x95968 (op117 collect path)');
  assert.equal(guestW32(0x959dc), 0xe58d2058, 'kind-1 sets child slot [sp,#0x58] = 1');
  assert.equal(guestW32(0x95a2c), 0xe7d32102, 'kind-1 re-reads list kind byte');
  assert.equal(guestW32(0x95a30), 0xe3520000, 'kind-1 cmp kind,#0');
  assert.equal(guestBranchTarget(0x95a34), 0x95620, 'kind-1 bne -> image path @0x95620');
  assert.equal(guestW32(0x95618), 0xe3520000, '@0x95620 gate cmp kind,#0');
  assert.equal(guestBranchTarget(0x9561c), 0x957e4, 'kind 0 skips (kind-1 falls into the draw)');
  assert.equal(guestW32(0x95624), 0xe59d005c, '@0x95624 r0 = &obj+0x130 (2124 group)');
  assert.equal(guestBranchTarget(0x95630), 0x9ad80, '@0x95630 -> child fetch @0x9ad80');
  assert.equal(guestBranchTarget(0x95694), 0x9e63c, '@0x95694 -> image blit @0x9e63c');
  // Draw host: popup draw @0x9544c is called unconditionally from @0x96294
  // (vtable slot: data ref @0xdfb8).
  assert.equal(guestBranchTarget(0x962f4), 0x9544c, '@0x962f4 -> popup draw @0x9544c (unconditional)');
});

test('rop4 drawarms: op117 sites re-measured 80 total, 69 reachable, 11 dead-scene', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const W = [...FUNCTION_WIDTHS_ROP4];
  let total = 0;
  const perBank = new Map();
  let t0Always1 = true;
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        if (op === 117) {
          total += 1;
          perBank.set(rec.id, (perBank.get(rec.id) || 0) + 1);
          if (b[i] !== 1) t0Always1 = false;
        }
        i += W[op];
      }
    }
  }
  assert.equal(total, 80, 'op117 total sites 80 (independent byte-scan)');
  assert.equal(perBank.size, 45, 'op117 spans 45 banks');
  assert.ok(t0Always1, 'op117 t0 always 1 (popup arm, never the t0==0 yield)');
  // The 11 non-reachable sites: 6 banks, ALL outside the 134-scene fixpoint
  // (dead, not gated, not unbuilt-frame): 7 in missed endings 23/60/88/154.
  const dead = { 23: 2, 60: 1, 88: 2, 151: 3, 154: 2, 162: 1 };
  assert.deepEqual(Object.entries(dead).reduce((n, [, v]) => n + v, 0), 11, 'dead sites sum to 11');
  const fix = new Set(reach2.restated.scenes);
  for (const [bank, n] of Object.entries(dead)) {
    assert.equal(perBank.get(Number(bank)), n, `dead bank ${bank} holds ${n} op117 sites`);
    assert.ok(!fix.has(Number(bank)), `dead bank ${bank} outside the fixpoint`);
  }
  assert.deepEqual(reach2.restated.endingMissed.sort((a, b) => a - b), [23, 60, 88, 154, 157, 161], 'missed endings incl. 23/60/88/154');
  const byOp = new Map(cov.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(117).reachSites, 69, 'fixture reachSites 69/80 agrees');
  assert.deepEqual(FIX.sites.op117.deadBanks, dead, 'fixture dead-bank map agrees');
});

/* ---------------- port serves both (staged + loader-bound, gap closed) ---------------- */

test('rop4 drawarms: both suspects staged and loader-bound (gap closed)', () => {
  const cg = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  const kids = { df2124_0: 5, df2196_0: 20 };
  for (const [a, n] of Object.entries(kids)) {
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} staged pixel file present`);
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${a}.json`), 'utf8'));
    assert.equal(doc.childCount, n, `${a} child count ${n}/${n} (fresh-decode proved by the image audit)`);
    assert.ok(cg.assets.includes(a), `${a} listed in the shared cg.json group`);
    assert.ok(ROP4_CG_EFFECT_ASSETS.includes(a), `${a} bound in ROP4_CG_EFFECT_ASSETS (staged file + loader change, never one without the other)`);
    const row = censusFix.rows.find((r) => r.asset === a);
    assert.ok(row && row.kids === n, `${a} census row still cites ${n} kids`);
  }
  assert.equal(collectPopupCgAsset(), 'df2124_0', 'op117 collect-popup resolver');
  assert.equal(iconThumbsCgAsset(), 'df2196_0', 'op75 event-icon resolver');
  const byOp = new Map(cg.bindings.filter((b) => typeof b.op === 'number').map((b) => [b.op, b]));
  assert.deepEqual(byOp.get(75).images, ['df2196_0'], 'cg op75 binding serves the icon thumbs');
  assert.equal(byOp.get(75).reach, '35/35', 'cg op75 reach 35/35');
  assert.deepEqual(byOp.get(117).images, ['df2124_0'], 'cg op117 binding serves the popup icon');
  assert.equal(byOp.get(117).reach, '69/80', 'cg op117 reach 69/80');
  // Raw cost of the pair (raw-source fact, unchanged by staging).
  const rows = new Map(censusFix.rows.map((r) => [r.asset, r]));
  assert.equal(rows.get('df2124_0').size + rows.get('df2196_0').size, 88103, 'suspect raw bytes 88,103');
  // The buckets fixture still files these as U live-gap-suspects: it moves
  // under the unreferenced job (B 122 / A 247 / C 0 / U 43 -> U 39 with the
  // drawarms2 pair), not here.
});

/* ---------------- RETIRED RED-BY-DESIGN: green since the staging landed ---------------- */

test('rop4 drawarms: df2124_0 + df2196_0 staged with paint (LIVE GAP, staged)', () => {
  // WAS RED-BY-DESIGN AND FAILED UNTIL 2026-09-18. Both records are drawn by
  // reachable native code (arms pinned above); the staging job landed
  // df2124_0 (5 kids) + df2196_0 (20 kids) into the opcode-effect group WITH
  // loader bindings (ROP4_CG_EFFECT_ASSETS + resolvers + cg.json op75/op117
  // rows — staging alone renders nothing, the CG precedent). Retired by
  // landing the pixels, never by deleting the test: if the files go missing
  // again this fails and the gap is open.
  // (Bucket movement on landing: unreferenced test moves 122/247/0/43 ->
  // 122/247/0/39 together with the drawarms2 pair; first-room payload stays
  // 130,492 B; staged total 13,129,416 -> 13,287,732 measured.)
  for (const a of ['df2124_0', 'df2196_0']) {
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `STAGED: ${a} staged pixels present — a move back reopens the live gap`);
  }
});
});

// --- tests/rop4-drawarms2.test.js ---
await __suiteDescribe("rop4-drawarms2", async () => {
/** RoP4 draw arms 2: df2123 (map sliver) + df2128 (title plates).
 *
 * VERDICT: BOTH WERE LIVE GAPS, NOW STAGED. A Draw reaches each record on a
 * reachable path while the port painted nothing; the 2026-09-18 staging job
 * landed df2123_0 (1 kid) + df2128_0 (2 kids, 12,788 B raw) into the shared
 * opcode-effect group WITH loader bindings (ROP4_CG_EFFECT_ASSETS +
 * resolvers + cg.json frame-init/title-boot rows), served via the existing
 * `loadScenePixels`/`loadCgImageGroup` mechanism. The former RED-BY-DESIGN
 * test below is retired green by those pixels — a move back (files missing)
 * reopens the gap and fails loudly. Neither record has a carrying scenario
 * opcode (frame-init / state-machine loads); the paint bindings that draw
 * them ride the GameFrame map paint and the title paint, both still open
 * (staging binds pixels, it does not paint them).
 *
 * Why these are gaps and not repeats of the portraits (bucket B):
 * portraits had a LOADER (CharMenu::LoadCharSpr @0x502a0) but their reader,
 * DrawTextFrame @0x83e40, issues ZERO image draws. Here BOTH readers draw:
 * - 2123: GameFrame +0x138 sprite slot (def 2135 / img 2123 via
 *   SP_LoadSpriteRes @0xcb094 @0x94b58) is drawn two ways: the @0x94b0c
 *   thunk (-> @0xca93c -> @0xca8d4 -> @0x9e838 per-child blit, called
 *   UNCONDITIONALLY from vtable-reachable @0x9698c @0x96a6c) and the
 *   @0x94a64 draw (-> @0xca404 -> @0xc9f2c backend, mode-3 path @0x96740).
 * - 2128: TitleFrame::SetState state-20 arm @0xcd224 loads 2128
 *   (mov r1,#0x850 @0xcd228 + bl LoadGbmMerger @0x9ea64 @0xcd22c into
 *   obj+0xc4) on the UNCONDITIONAL boot chain state1 -> 20 -> 6; state-20
 *   draw @0xce01c and state-6 draw @0xcdcd4 both re-read +0xc4 via
 *   @0x9ad80 + @0x9e7a8 blits.
 *
 * Jump-table discipline (applied, not assumed): `addls pc,pc,rN,lsl#2`
 * tables start at PC+8, so the branch in the addls+4 slot is the
 * out-of-range DEFAULT, not case 0. SetState @0xccebc: base @0xccec4,
 * DEFAULT @0xccf84 (@0xccec0); the 2128 arm @0xcd224 sits at slot @0xccf10
 * = r3 19 = state 20 (NOT case 0, NOT state 12). Title dispatch @0xcd6b8:
 * base @0xcd6c0, DEFAULT @0xcd71c (@0xcd6bc); state1 -> 20 via slot @0xcd6c0.
 * Draw dispatch @0xcdc70: base @0xcdc78; state6 -> @0xcdcd4 (@0xcdc8c),
 * state20 -> @0xce01c (@0xcdcc4).
 *
 * Neither record has a carrying scenario opcode (frame-init / state-machine
 * loads, not opcode effects like op75/op117): site counts are given as the
 * SetState caller census (12 sites) and the single-caller loader pins, with
 * DEAD-SCENE (none — built surfaces, not scene banks) kept separate from
 * GATED (map-data presence, mode checks, frame counters — satisfied in play).
 *
 * Owns: this file + tests/fixtures/rop4-drawarms2/. Reads (never writes):
 * .analysis/rop4/native/libroomofprey4.arm32, buckets/census fixtures,
 * public/assets4 manifest files. No image is ever opened: ids, dims,
 * counts, words, hashes only.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-drawarms2', 'drawarms2.json'), 'utf8'));
const censusFix = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-unreferenced', 'census.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/* ---------------- df2123 loader: LoadMapSetBack @0x94b30 ---------------- */

test('rop4 drawarms2: 2123 loader cites def 2135 / img 2123 via SP @0xcb094', () => {
  assert.equal(guestW32(0x94b44), 0xe3a02e85, '@0x94b44 mov r2,#0x850 (def base)');
  assert.equal(guestW32(0x94b48), 0xe3a03d21, '@0x94b48 mov r3,#0x840 (img base)');
  assert.equal(guestW32(0x94b4c), 0xe59000b4, '@0x94b4c ldr r0,[r0,#0xb4] (sprite mgr)');
  assert.equal(guestW32(0x94b50), 0xe2822007, '@0x94b50 add r2,#7 (-> def 0x857 = 2135)');
  assert.equal(guestW32(0x94b54), 0xe283300b, '@0x94b54 add r3,#0xb (-> img 0x84b = 2123)');
  assert.equal(guestBranchTarget(0x94b58), 0xcb094, '@0x94b58 -> SP_LoadSpriteRes (2123 into gameframe+0x138)');
  // Single BL caller: LoadGameRes @0x96b54 @0x96c18. Straight-line loader
  // (no branch before the tail-B): every LoadGameRes that passes the
  // map-data gates loads 2123.
  assert.equal(guestBranchTarget(0x96c18), 0x94b30, '@0x96c18 -> LoadMapSetBack @0x94b30 (sole caller)');
});

test('rop4 drawarms2: 2123 DRAW-A (unconditional thunk @0x94b0c -> @0xca93c -> @0x9e838)', () => {
  // Thunk reads the SAME +0x138 slot the loader writes, then draws it.
  assert.equal(guestW32(0x94b14), 0xe2801f4e, '@0x94b14 add r1,r0,#0x138 (2123 sprite slot)');
  assert.equal(guestBranchTarget(0x94b24), 0xca93c, '@0x94b24 -> sprite draw @0xca93c');
  // @0xca93c always falls into @0xca8d4 (the beq only skips the @0xca5ac
  // pre-pass); @0xca8d4 blits every child via @0x9e838 (0x48-stride loop,
  // same family as @0x9e63c/@0x9e6d4). The portraits reader has no such pair.
  assert.equal(guestW32(0xca93c), 0xe5913014, '@0xca93c ldr r3,[r1,#0x14]');
  assert.equal(guestBranchTarget(0xca960), 0xca8d4, '@0xca960 -> per-child draw @0xca8d4');
  assert.equal(guestW32(0xca8d4), 0xe5913044, '@0xca8d4 ldr r3,[r1,#0x44] (child list)');
  assert.equal(guestBranchTarget(0xca90c), 0x9e838, '@0xca90c -> image blit @0x9e838');
  assert.equal(guestW32(0x9e838), 0xe2503000, '@0x9e838 subs guard (draw-loop entry)');
  // Host: @0x96a6c calls the thunk unconditionally inside vtable-reachable
  // @0x9698c (the 0x96a48 beq rejoins at @0x96a64 above the call).
  assert.equal(guestBranchTarget(0x96a6c), 0x94b0c, '@0x96a6c -> MapSetBack draw thunk (unconditional in @0x9698c)');
});

test('rop4 drawarms2: 2123 DRAW-B (@0x94a64 -> @0xca404 backend, mode-3 path)', () => {
  assert.equal(guestW32(0x94adc), 0xe2842f4e, '@0x94adc add r2,r4,#0x138 (same 2123 slot)');
  assert.equal(guestBranchTarget(0x94aec), 0xca404, '@0x94aec -> draw backend @0xca404 (-> @0xc9f2c)');
  // Host: mode==3 arm calls @0x94a64 (@0x96600 cmp #3 beq @0x966f0 block).
  assert.equal(guestBranchTarget(0x96740), 0x94a64, '@0x96740 -> MapSetBack draw @0x94a64 (mode-3 block)');
});

/* ---------------- df2128: SetState table (PC+8) + state-20 loader ---------------- */

test('rop4 drawarms2: SetState table starts at PC+8; 2128 arm is state 20, not case 0', () => {
  // addls pc,pc,r3,lsl#2 @0xccebc (r3 = state-1): target base = PC+8 =
  // @0xccec4. The branch in the addls+4 slot (@0xccec0 -> @0xccf84) is the
  // out-of-range DEFAULT, not case 0.
  assert.equal(guestW32(0xccebc), 0x908ff103, '@0xccebc addls pc,pc,r3,lsl#2 (state dispatch)');
  assert.equal(guestBranchTarget(0xccec0), 0xccf84, 'DEFAULT @0xccf84 (out-of-range states store + return)');
  // Case r3=0 lands at @0xccec4 (b @0xcd028) — proving the table starts at
  // PC+8: @0xccec0 is NOT case 0.
  assert.equal(guestBranchTarget(0xccec4), 0xcd028, 'case r3=0 (state 1) -> @0xcd028 (table base @0xccec4 = PC+8)');
  // The 2128 loader arm @0xcd224 hangs off slot @0xccf10:
  // (@0xccf10 - @0xccec4)/4 = 0x4c/4 = 19 -> r3 19 -> state 20.
  assert.equal(guestBranchTarget(0xccf10), 0xcd224, 'slot @0xccf10 (r3 19 = state 20) -> 2128 arm @0xcd224');
  // Loader words: mov r1,#0x850 (= 2128) + BL merger into obj+0xc4.
  assert.equal(guestW32(0xcd224), 0xe28400c4, '@0xcd224 add r0,r4,#0xc4 (2128 group slot)');
  assert.equal(guestW32(0xcd228), 0xe3a01e85, '@0xcd228 mov r1,#0x850 (= 2128)');
  assert.equal(guestBranchTarget(0xcd22c), 0x9ea64, '@0xcd22c -> LoadGbmMerger (2128 into obj+0xc4)');
});

test('rop4 drawarms2: title boot chain state1 -> 20 (loads 2128) -> 6, all unconditional', () => {
  // Title dispatch @0xcd6b8 (r3 = [r0,#0x79]-1): base @0xcd6c0, DEFAULT
  // @0xcd71c (@0xcd6bc) — same PC+8 discipline.
  assert.equal(guestW32(0xcd6b8), 0x908ff103, '@0xcd6b8 addls pc,pc,r3,lsl#2 (title tick dispatch)');
  assert.equal(guestBranchTarget(0xcd6bc), 0xcd71c, 'title DEFAULT @0xcd71c (no state change)');
  // State 1 -> SetState(20): slot @0xcd6c0 (r3 0) -> @0xcd85c block
  // (mov r1,#0x14, pop, tail-B SetState). No gate between.
  assert.equal(guestBranchTarget(0xcd6c0), 0xcd85c, 'state 1 -> @0xcd85c (SetState 20)');
  assert.equal(guestW32(0xcd85c), 0xe3a01014, '@0xcd85c mov r1,#0x14 (= state 20)');
  assert.equal(guestBranchTarget(0xcd868), 0xcce84, '@0xcd868 -> SetState @0xcce84 (state 20 call site)');
  // State 20 -> SetState(6): slot @0xcd70c (r3 19) -> @0xcd750 block ends in
  // SetState(6) (@0xcd774 mov r1,#6, straight fallthrough, no taken branch).
  assert.equal(guestBranchTarget(0xcd70c), 0xcd750, 'state 20 -> @0xcd750 (SetState 6 block)');
  assert.equal(guestW32(0xcd774), 0xe3a01006, '@0xcd774 mov r1,#6 (state 6 after 2128 load)');
  // Boot enters at state 1: init tail-B SetState(1) @0xce32c (mov r1,#1).
  assert.equal(guestW32(0xce320), 0xe3a01001, '@0xce320 mov r1,#1 (title init state)');
  assert.equal(guestBranchTarget(0xce32c), 0xcce84, '@0xce32c -> SetState @0xcce84 (boot SetState(1))');
  // Caller census: 12 tail-B sites; state-20 site reachable via the chain above.
  assert.deepEqual(FIX.sites.setStateCalls.states.slice().sort((a, b) => a - b), [1, 1, 2, 4, 5, 6, 6, 7, 12, 20, 22, 23], 'SetState caller states');
  assert.equal(FIX.sites.setStateCalls.count, 12, 'SetState tail-B sites 12/12');
});

test('rop4 drawarms2: 2128 DRAWs re-read +0xc4 (state-20 arm @0xce01c, state-6 arm @0xcdcd4)', () => {
  // Draw dispatch @0xcdc70 (r3 = state-1, base @0xcdc78): state6 -> @0xcdcd4
  // (@0xcdc8c), state20 -> @0xce01c (@0xcdcc4).
  assert.equal(guestW32(0xcdc70), 0x908ff103, '@0xcdc70 addls pc,pc,r3,lsl#2 (title draw dispatch)');
  assert.equal(guestBranchTarget(0xcdc8c), 0xcdcd4, 'state 6 draw -> @0xcdcd4');
  assert.equal(guestBranchTarget(0xcdcc4), 0xce01c, 'state 20 draw -> @0xce01c');
  // State-6 arm reads the 2128 slot and blits child 1: the loader wrote +0xc4
  // in state 20 and no other state overwrites it, so this IS the 2128 group.
  assert.equal(guestW32(0xcdcd4), 0xe59030c4, '@0xcdcd4 ldr r3,[r0,#0xc4] (slot check)');
  assert.equal(guestW32(0xcdd80), 0xe28400c4, '@0xcdd80 add r0,r4,#0xc4 (2128 group)');
  assert.equal(guestBranchTarget(0xcdd84), 0x9ad80, '@0xcdd84 -> child fetch @0x9ad80');
  assert.equal(guestBranchTarget(0xcdda4), 0x9e7a8, '@0xcdda4 -> image blit @0x9e7a8 (0x9e63c family)');
  // State-20 arm draws the slot in the SAME state that loads it.
  assert.equal(guestW32(0xce020), 0xe59430c4, '@0xce020 ldr r3,[r4,#0xc4] (slot check)');
  assert.equal(guestW32(0xce034), 0xe28480c4, '@0xce034 add r8,r4,#0xc4 (2128 group)');
  assert.equal(guestBranchTarget(0xce040), 0x9ad80, '@0xce040 -> child fetch @0x9ad80');
});

/* ---------------- port serves both (staged + loader-bound, gap closed) ---------------- */

test('rop4 drawarms2: both records staged and loader-bound (gap closed)', () => {
  const cg = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  const kids = { df2123_0: 1, df2128_0: 2 };
  for (const [a, n] of Object.entries(kids)) {
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} staged pixel file present`);
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${a}.json`), 'utf8'));
    assert.equal(doc.childCount, n, `${a} child count ${n}/${n} (fresh-decode proved by the image audit)`);
    assert.ok(cg.assets.includes(a), `${a} listed in the shared cg.json group`);
    assert.ok(ROP4_CG_EFFECT_ASSETS.includes(a), `${a} bound in ROP4_CG_EFFECT_ASSETS (staged file + loader change, never one without the other)`);
    const row = censusFix.rows.find((r) => r.asset === a);
    assert.ok(row && row.kids === n, `${a} census row still cites ${n} kids`);
  }
  assert.equal(mapSliverCgAsset(), 'df2123_0', 'frame-init map-sliver resolver');
  assert.equal(titlePlatesCgAsset(), 'df2128_0', 'title-boot plates resolver');
  const rows = cg.bindings.filter((b) => !b.op);
  assert.deepEqual(rows.find((b) => b.images.includes('df2123_0')).reach, 'frame-init/unconditional-draw', 'cg 2123 binding (no carrying opcode)');
  assert.deepEqual(rows.find((b) => b.images.includes('df2128_0')).reach, 'title-boot/state1-20-6', 'cg 2128 binding (no carrying opcode)');
  // Raw cost of the pair (raw-source fact, unchanged by staging).
  const byAsset = new Map(censusFix.rows.map((r) => [r.asset, r]));
  assert.equal(byAsset.get('df2123_0').size + byAsset.get('df2128_0').size, 12788, 'pair raw bytes 12,788 (120 + 12,668)');
  // The buckets fixture still files these as U mapsetback/titlestate-tbd: it
  // moves under the unreferenced job (U 43 -> 39 with the drawarms pair), not
  // here. df2186/df2187 stay unstaged: four LoadGbm sites each but no draw
  // was found (REACHABLE-UNPROVEN, writer-present is not gate-satisfiable).
});

/* ---------------- bonus: df2186/2187 overturned, df2199 confirmed ---------------- */

test('rop4 drawarms2 bonus: df2186/2187 HAVE LoadGbm loaders (4 sites each); df2199 has none', () => {
  // mov r5,#0x880 + add r0,r5,#0xa/#0xb -> 0x88a/0x88b = 2186/2187 via
  // GrpMgr::LoadGbm @0x9ead8 — the same 0x880-base triplets that load staged
  // 2185 (0x889) alongside. Four sites each: @0x52d40/@0xa69a8/@0xd4104/
  // @0xd4210 (2186) and @0x52d4c/@0xa69b4/@0xd4110/@0xd421c (2187).
  assert.equal(guestW32(0x52d28), 0xe3a05d22, '@0x52d28 mov r5,#0x880');
  assert.equal(guestW32(0x52d3c), 0xe285000a, '@0x52d3c add r0,r5,#0xa (-> 0x88a = 2186)');
  assert.equal(guestBranchTarget(0x52d40), 0x9ead8, '@0x52d40 -> LoadGbm (2186)');
  assert.equal(guestW32(0x52d48), 0xe285000b, '@0x52d48 add r0,r5,#0xb (-> 0x88b = 2187)');
  assert.equal(guestBranchTarget(0x52d4c), 0x9ead8, '@0x52d4c -> LoadGbm (2187)');
  // Same pattern at the other three triplets (spot-check the BL targets).
  for (const bl of [0xa69a8, 0xd4104, 0xd4210]) {
    assert.equal(guestBranchTarget(bl), 0x9ead8, `@${bl.toString(16)} -> LoadGbm (2186 pattern)`);
  }
  // df2199 (0x897): no loader window computes it binary-wide (fixture scan).
  assert.deepEqual(FIX.bonus.df2199_0.loaders, [], 'df2199 zero loader sites (confirmed)');
  assert.deepEqual(FIX.bonus.df2186_0.loaders.length, 4, 'df2186 four loader sites (overturned)');
  assert.deepEqual(FIX.bonus.df2187_0.loaders.length, 4, 'df2187 four loader sites (overturned)');
});

/* ---------------- RETIRED RED-BY-DESIGN: green since the staging landed ---------------- */

test('rop4 drawarms2: df2123_0 + df2128_0 staged with paint (LIVE GAP, staged)', () => {
  // WAS RED-BY-DESIGN AND FAILED UNTIL 2026-09-18. Both records are drawn by
  // reachable native code (arms pinned above); the staging job landed
  // df2123_0 (1 kid) + df2128_0 (2 kids) into the shared opcode-effect group
  // WITH loader bindings (ROP4_CG_EFFECT_ASSETS + resolvers + cg.json
  // frame-init/title-boot rows — staging alone renders nothing, the CG
  // precedent). Retired by landing the pixels, never by deleting the test:
  // if the files go missing again this fails and the gap is open.
  // (Bucket movement on landing: unreferenced test moves 122/247/0/43 ->
  // 122/247/0/39 together with the drawarms pair; first-room payload stays
  // 130,492 B; staged total 13,129,416 -> 13,287,732 measured.)
  for (const a of ['df2123_0', 'df2128_0']) {
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `STAGED: ${a} staged pixels present — a move back reopens the live gap`);
  }
});
});

// --- tests/rop4-drawpath.test.js ---
await __suiteDescribe("rop4-drawpath", async () => {
/** RoP4 live-draw-path proof (node only — no browser, no images).
 *
 *  Reads the GUEST binary itself (`.analysis/rop4/native/libroomofprey4.arm32`;
 *  code vaddr == file offset, data fileoff = vaddr - 0x1000) and re-checks
 *  every load-bearing word behind the verdict in
 *  `src/packs/rop4/render/drawpath.js`: the stub bytes, each BL/B edge of the
 *  chain, both vtable slots, and the exact caller sets (a new caller, or a
 *  missing one, fails here instead of silently changing the verdict).
 *  Owns NOTHING outside `src/packs/rop4/render/drawpath.js` + this file.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
assert.ok(fs.existsSync(BIN), 'RoP4 guest binary is absent although the verdict cites it');
const bytes = new Uint8Array(fs.readFileSync(BIN));
const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Code addresses are file offsets; data (vtable/GOT) is shifted by 0x1000. */
const w32code = (addr) => view.getUint32(addr, true);
const w32data = (vaddr) => view.getUint32(vaddr - 0x1000, true);

/* ------------------------- pure helper checks --------------------------- */

test('rop4 drawpath: BL/B decoders + slot/arm helpers are fail-closed', () => {
  assert.equal(ROP4_DRAWPATH_VERDICT, 'live-path-reaches-GetEIMFEx');
  // BL @0x67f68 must decode to MX::fntDrawString; a non-BL word throws.
  assert.equal(blTarget(w32code(0x67f68), 0x67f68), 0x449dc);
  assert.throws(() => blTarget(0xe12fff1e, 0x62378), /not a BL\/B/);
  // Tail branches must be link-free B; a BL word throws.
  assert.equal(bTarget(w32code(0x44b24), 0x44b24), 0x3f54c);
  assert.throws(() => bTarget(w32code(0x67f68), 0x67f68), /not a link-free B/);
  assert.equal(drawMXFontSlot(DRAWPATH_VT_GRAPHICS), 0xf0fe8);
  assert.equal(drawMXFontSlot(DRAWPATH_VT_TEXTRENDERER), 0xf0fc0);
  assert.equal(backendArm(1), 'rowmodule-geteimfex');
  assert.equal(backendArm(0), 'legacy-fntdrawstring');
  assert.throws(() => backendArm(2), RangeError);
});

/* ------------------- stub bytes + every chain edge ---------------------- */

test('rop4 drawpath: TextRenderer::drawMXFont is the mvn-r0,#0 stub', () => {
  assert.deepEqual([w32code(DRAWPATH_STUB_ADDR), w32code(DRAWPATH_STUB_ADDR + 4)], [...DRAWPATH_STUB_WORDS]);
});

test('rop4 drawpath: DrawSDKString -> drawSubString -> drawMXFont -> fntDrawString edges', () => {
  assert.equal(blTarget(w32code(DRAWPATH_CHAIN.drawSubStringBl), DRAWPATH_CHAIN.drawSubStringBl), DRAWPATH_CHAIN.drawSubString);
  assert.equal(blTarget(w32code(DRAWPATH_CHAIN.drawMXFontBl), DRAWPATH_CHAIN.drawMXFontBl), DRAWPATH_CHAIN.fntDrawString);
});

test('rop4 drawpath: fntDrawString tail-B arms (RowModule vs legacy)', () => {
  assert.equal(bTarget(w32code(DRAWPATH_CHAIN.rowModuleTailB), DRAWPATH_CHAIN.rowModuleTailB), DRAWPATH_CHAIN.rowModule);
  assert.equal(bTarget(w32code(DRAWPATH_CHAIN.legacyTailB), DRAWPATH_CHAIN.legacyTailB), DRAWPATH_CHAIN.legacyFntDrawString);
});

test('rop4 drawpath: RowModule -> GetEIMF -> GetEIMFEx edges', () => {
  assert.equal(blTarget(w32code(DRAWPATH_CHAIN.getEIMFBl), DRAWPATH_CHAIN.getEIMFBl), DRAWPATH_CHAIN.getEIMF);
  assert.equal(blTarget(w32code(DRAWPATH_CHAIN.getEIMFExBl), DRAWPATH_CHAIN.getEIMFExBl), DRAWPATH_CHAIN.getEIMFEx);
});

/* ------------------------- vtable slot contents ------------------------- */

test('rop4 drawpath: SDKGraphics slot holds live, SDKTextRenderer slot holds stub', () => {
  assert.equal(w32data(drawMXFontSlot(DRAWPATH_VT_GRAPHICS)), DRAWPATH_LIVE_ADDR);
  assert.equal(w32data(drawMXFontSlot(DRAWPATH_VT_TEXTRENDERER)), DRAWPATH_STUB_ADDR);
  // Full slot rows (header 0,0 then drawRegion/fillRect/getColor/setColor/drawMXFont).
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6].map((i) => w32data(DRAWPATH_VT_GRAPHICS + 8 + i * 4)),
    [0x682a4, 0x68224, 0x626dc, 0x62a8c, DRAWPATH_LIVE_ADDR, 0x6ec20, 0x6ed08],
  );
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => w32data(DRAWPATH_VT_TEXTRENDERER + 8 + i * 4)),
    [0x62360, 0x62364, 0x62368, 0x62370, DRAWPATH_STUB_ADDR],
  );
  assert.equal(DRAWPATH_VT_SLOT_DRAWMXFONT, 0x10, 'drawMXFont is slot +0x10 (the blx target in drawSubString)');
});

/* -------------------- whole-code caller-set census ---------------------- */

function branchCallers(target) {
  const bl = [];
  const b = [];
  for (let off = 0; off + 4 <= 0xef9a4; off += 4) {
    const w = view.getUint32(off, true);
    const op = (w >>> 24) & 0xf;
    if (op !== 0xa && op !== 0xb) continue;
    let imm = (w & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    if ((((off + 8 + imm) >>> 0) === target)) (op === 0xb ? bl : b).push(off);
  }
  return { bl: bl.sort((x, y) => x - y), b: b.sort((x, y) => x - y) };
}

test('rop4 drawpath: exact caller sets — no hidden feeder, no hidden invocaur', () => {
  // fntDrawString: IME pair + the live virtual body. Nothing else BL-calls it.
  assert.deepEqual(branchCallers(0x449dc).bl, [0x44bc0, 0x44d10, 0x67f68]);
  // Legacy renderer: zero BL callers; exactly one link-free B (fntDrawString arm).
  assert.deepEqual(branchCallers(0x3ff18).bl, []);
  assert.deepEqual(branchCallers(0x3ff18).b, [0x44ad8]);
  // RowModule: measurers via BL + the fntDrawString tail-B. Nothing else.
  assert.deepEqual(branchCallers(0x3f54c).bl, [0x3fd44, 0x3fee8]);
  assert.deepEqual(branchCallers(0x3f54c).b, [0x44b24]);
  // GetEIMF(Ex): linear chain, one caller each, no B entry.
  assert.deepEqual(branchCallers(0x379c0).bl, [0x3f7fc]);
  assert.deepEqual(branchCallers(0x379c0).b, []);
  assert.deepEqual(branchCallers(0x375d0).bl, [0x379d8]);
  assert.deepEqual(branchCallers(0x375d0).b, []);
  // Neither drawMXFont body is BL/B-called (both reached virtually).
  assert.deepEqual(branchCallers(0x67ed8).bl, []);
  assert.deepEqual(branchCallers(0x67ed8).b, []);
  assert.deepEqual(branchCallers(0x62374).bl, []);
  assert.deepEqual(branchCallers(0x62374).b, []);
  // Legacy font loader fires only inside fntOpen's gft2 arms — never for MX faces.
  const load = branchCallers(0x42674);
  assert.deepEqual(load.bl, [0x42b34, 0x42b44]);
  assert.deepEqual(load.b, []);
  for (const c of load.bl) {
    assert.ok(c > DRAWPATH_CHAIN.fntOpen && c < DRAWPATH_CHAIN.fntOpen + 620, `FntGroup_Load caller ${c.toString(16)} is inside fntOpen`);
  }
});
});

// --- tests/rop4-eff-enable-decode.test.js ---
await __suiteDescribe("rop4-eff-enable-decode", async () => {
/** RoP4 Eff enable decode — [sp+0xa8] debunked as bFlipX, cmp r3 gate pinned.
 *
 *  VERDICT: BLOCKED on the action byte @0xca00c / resource extents @0xca02c.
 *  The supposed "enable cut" at @0xc9f60/@0xc9f64 was a misread of ARM instruction
 *  scheduling:
 *  - @0xc9f44: `cmp r3, #0` sets CPSR flags.
 *  - @0xc9f60: `ldrb r7, [sp, #0xa8]` is a load; in ARMv7-A, LDRB NEVER updates flags!
 *  - @0xc9f64: `beq @0xca1b0` branches on Z=1 from `cmp r3, #0`, NOT [sp+0xa8]!
 *  - `r3` is `[slot+0x44]`, the pointer to the loaded sprite child table allocated
 *    by `SP_LoadSpriteRes @0xcb094` (@0xcb0c8).
 *  - `r7 = [sp+0xa8]` is `bFlipX` (horizontal mirror flag), used only at
 *    @0xca044 (`rsbne r8, r8, #0` negates width extent) and @0xca0c8.
 *  - Res passes 0 at [sp+0x20] because normal sprites are NOT flipped (flip=0).
 *  - Wrapper @0xca464 passes 1 (flip=1); wrapper @0xca4bc passes 0 (flip=0).
 *  - In normal rooms, s8[evm+0x320] is 0xFF (set by InitValue @0x873b0 / ReleaseBattle @0x80ca0);
 *    PostRender @0x8a6b8 permits 0xFF and calls EvtSpr @0x811ac.
 *  - In EvtSpr, the room gate is `s16[evm+0x3b0] != -1` (@0x81258-0x81268). In boot scene 163,
 *    battleId4 is -1, branching to @0x813f0 (exit without drawing).
 *  - Once battleId4 != -1 and the sprite resource is loaded, the next blocking words are
 *    the action byte @0xca00c and extent words @0xca02c/@0xca03c (parsed from def files).
 *
 *  HARD RULE honored: no image is ever opened/viewed. Instruction words,
 *  branch targets, ids and counts only.
 *
 *  Owns: this file + tests/fixtures/rop4-eff-enable-decode/. Reads (never writes):
 *  the native binary and fixtures. Builds nothing.
 */

const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-eff-enable-decode', 'enable-map.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);

function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

function blCallers(target) {
  const out = [];
  for (let at = 0; at + 4 <= BIN.length; at += 4) {
    const w = BIN.readUInt32LE(at);
    if (((w >>> 24) & 0xf) !== 0xb) continue;
    let imm = (w & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    if ((((at + 8 + imm) >>> 0) === target)) out.push(at);
  }
  return out;
}

/* ---------------- 1. fixture tag ---------------- */

test('rop4 eff-enable-decode: fixture tag + structure', () => {
  assert.equal(MAP.format, 'roomofprey4-eff-enable-v1', 'fixture format tag');
  assert.equal(MAP.gate.tested_reg, 'r3', 'gate tests r3 (resource ptr), not r7');
  assert.equal(MAP.gate.r7_meaning, 'bFlipX horizontal mirror flag', 'r7 is mirror flag');
});

/* ---------------- 2. cmp r3 vs ldrb r7: CPSR flags and beq target ---------------- */

test('rop4 eff-enable-decode: @0xc9f44 cmp r3, #0 sets flags, ldrb @0xc9f60 does NOT', () => {
  // @0xc9f44: cmp r3, #0 (0xe3530000)
  assert.equal(guestW32(0xc9f44), 0xe3530000, '@0xc9f44 cmp r3, #0');

  // Intermediate instructions do NOT modify flags:
  // 0xc9f48: str r3, [sp, #0x54] (0xe58d3054)
  assert.equal(guestW32(0xc9f48), 0xe58d3054, '@0xc9f48 str r3, [sp, #0x54]');
  // 0xc9f4c: ldr r8, [sp, #0x90] (0xe59d8090)
  assert.equal(guestW32(0xc9f4c), 0xe59d8090, '@0xc9f4c ldr r8, [sp, #0x90]');
  // 0xc9f50: ldrsb r6, [sp, #0x88] (0xe1dd68d8)
  assert.equal(guestW32(0xc9f50), 0xe1dd68d8, '@0xc9f50 ldrsb r6, [sp, #0x88]');
  // 0xc9f54: ldrsb r4, [sp, #0x8c] (0xe1dd48dc)
  assert.equal(guestW32(0xc9f54), 0xe1dd48dc, '@0xc9f54 ldrsb r4, [sp, #0x8c]');
  // 0xc9f58: str r1, [sp, #0x48] (0xe58d1048)
  assert.equal(guestW32(0xc9f58), 0xe58d1048, '@0xc9f58 str r1, [sp, #0x48]');
  // 0xc9f5c: str r2, [sp, #0x44] (0xe58d2044)
  assert.equal(guestW32(0xc9f5c), 0xe58d2044, '@0xc9f5c str r2, [sp, #0x44]');

  // 0xc9f60: ldrb r7, [sp, #0xa8] (0xe5dd70a8)
  const ldrbWord = guestW32(0xc9f60);
  assert.equal(ldrbWord, 0xe5dd70a8, '@0xc9f60 ldrb r7, [sp, #0xa8]');
  // In ARMv7-A: LDRB immediate has bits [27:20] = 01011101 (0x5d). Bit 20 is L (1=load), no S bit.
  assert.equal((ldrbWord >>> 20) & 0xff, 0x5d, 'LDRB opcode has no S-bit (cannot modify flags)');

  // 0xc9f64: beq @0xca1b0 (0x0a000091)
  assert.equal(guestW32(0xc9f64), 0x0a000091, '@0xc9f64 beq @0xca1b0');
  assert.equal(guestBranchTarget(0xc9f64), 0xca1b0, '@0xc9f64 branches to epilogue @0xca1b0 on Z=1 (r3 == 0)');
});

/* ---------------- 3. r3 is [slot+0x44] loaded sprite table pointer ---------------- */

test('rop4 eff-enable-decode: r3 is [slot+0x44] loaded sprite resource table', () => {
  // In SP_DrawSprite_Res @0xca404:
  // 0xca410: ldr r5, [r2, #0x44]
  assert.equal(guestW32(0xca410), 0xe5925044, '@0xca410 ldr r5, [r2, #0x44]');
  // 0xca434: mov r3, r5
  assert.equal(guestW32(0xca434), 0xe1a03005, '@0xca434 mov r3, r5 (passes [slot+0x44] as r3 to Eff)');
  // 0xca458: bl @0xc9f2c
  assert.equal(guestBranchTarget(0xca458), 0xc9f2c, '@0xca458 bl SP_DrawSpriteEff');

  // In SP_LoadSpriteRes @0xcb094:
  // 0xcb098: ldr r5, [r1, #0x44] (checks if already loaded)
  assert.equal(guestW32(0xcb098), 0xe5915044, '@0xcb098 ldr r5, [r1, #0x44]');
  // 0xcb0c0: bl @0x74b74 (malloc)
  assert.equal(guestBranchTarget(0xcb0c0), 0x74b74, '@0xcb0c0 bl malloc');
  // 0xcb0c8: str r0, [r4, #0x44] (stores allocated buffer to [slot+0x44])
  assert.equal(guestW32(0xcb0c8), 0xe5840044, '@0xcb0c8 str r0, [r4, #0x44]');
});

/* ---------------- 4. r7 = [sp+0xa8] is bFlipX (mirror flag) ---------------- */

test('rop4 eff-enable-decode: r7 is bFlipX, used only for extent negation @0xca048', () => {
  // @0xca044: cmp r7, #0
  assert.equal(guestW32(0xca044), 0xe3570000, '@0xca044 cmp r7, #0');
  // @0xca048: rsbne r8, r8, #0 (negates width extent when r7 != 0)
  assert.equal(guestW32(0xca048), 0x12688000, '@0xca048 rsbne r8, r8, #0 (width negation iff flipped)');
  // @0xca0c8: cmp r7, #0
  assert.equal(guestW32(0xca0c8), 0xe3570000, '@0xca0c8 cmp r7, #0');

  // Zero stores to [sp+0xa8] inside SP_DrawSpriteEff (@0xc9f2c..0xca1b4)
  for (let at = 0xc9f2c; at < 0xca1b4; at += 4) {
    const w = guestW32(at);
    // STR/STRB/STRH to [sp, #0xa8]: Rn=13 (1101), offset=0xa8
    if (((w >>> 26) & 0x3f) === 0x19 && ((w >>> 16) & 0xf) === 13 && (w & 0xfff) === 0xa8) {
      assert.fail(`unexpected store to [sp+0xa8] at @0x${at.toString(16)}`);
    }
  }
});

/* ---------------- 5. Callers of SP_DrawSpriteEff @0xc9f2c ---------------- */

test('rop4 eff-enable-decode: all 6 callers pass flip=0 (normal) or flip=1 (dead wrapper)', () => {
  const callers = blCallers(0xc9f2c).sort((a, b) => a - b);
  assert.deepEqual(callers, [0x81aa8, 0xbbcd4, 0xbbe2c, 0xca458, 0xca4b0, 0xca508]);

  // @0xca458: SP_DrawSprite_Res passes flip = 0
  assert.equal(guestW32(0xca440), 0xe3a0c000, '@0xca440 mov ip, #0');
  assert.equal(guestW32(0xca450), 0xe58dc020, '@0xca450 str ip, [sp, #0x20] (flip = 0)');

  // @0xca4b0: wrapper @0xca464 passes flip = 1 (dead: 0 callers)
  assert.equal(guestW32(0xca4a8), 0xe3a0e001, '@0xca4a8 mov lr, #1');
  assert.equal(guestW32(0xca4ac), 0xe58de020, '@0xca4ac str lr, [sp, #0x20] (flip = 1)');
  assert.deepEqual(blCallers(0xca464), [], '@0xca464 has zero callers');

  // @0xca508: wrapper @0xca4bc passes flip = 0 (live: 10 callers)
  assert.equal(guestW32(0xca500), 0xe3a0e000, '@0xca500 mov lr, #0');
  assert.equal(guestW32(0xca504), 0xe58de020, '@0xca504 str lr, [sp, #0x20] (flip = 0)');
  assert.equal(blCallers(0xca4bc).length, 10, '@0xca4bc has 10 callers');

  // @0x81aa8: DrawEyePlay path has lr == 0 from @0x81a08/@0x81a10
  assert.equal(guestW32(0x81a08), 0xe5d0e140, '@0x81a08 ldrb lr, [r0, #0x140]');
  assert.equal(guestBranchTarget(0x81a10), 0x81b0c, '@0x81a10 bne @0x81b0c (if lr != 0, skips @0x81aa8)');
  assert.equal(guestW32(0x81a90), 0xe58de020, '@0x81a90 str lr, [sp, #0x20] (lr is 0 on this path)');
});

/* ---------------- 6. Room state, PostRender gate, and EvtSpr room gate ---------------- */

test('rop4 eff-enable-decode: normal room sits in battleBusy4=0xFF, gated in EvtSpr by battleId4', () => {
  // InitValue @0x873b0 sets battleBusy4 := 0xFF
  assert.equal(guestW32(0x87364), 0xe3e0c000, '@0x87364 mvn ip, #0 (0xffffffff)');
  assert.equal(guestW32(0x873b0), 0xe5c4c320, '@0x873b0 strb ip, [r4, #0x320]');

  // ReleaseBattle @0x80ca0 sets battleBusy4 := 0xFF
  assert.equal(guestW32(0x80c9c), 0xe3e03000, '@0x80c9c mvn r3, #0');
  assert.equal(guestW32(0x80ca0), 0xe5c43320, '@0x80ca0 strb r3, [r4, #0x320]');

  // PostRender gate @0x8a69c-0x8a6ac: s8[0x320] not in {0, 1, 4, 5} passes 0xFF
  assert.equal(guestW32(0x8a690), 0xe5d43320, '@0x8a690 ldrb r3, [r4, #0x320]');
  assert.equal(guestBranchTarget(0x8a6b8), 0x811ac, '@0x8a6b8 bl EvtSpr @0x811ac');

  // EvtSpr room gate @0x81258-0x81268: s16[0x3b0] == -1 exits to @0x813f0
  assert.equal(guestW32(0x81258), 0xe3a03e3b, '@0x81258 mov r3, #0x3b0');
  assert.equal(guestW32(0x8125c), 0xe194a0b3, '@0x8125c ldrh sl, [r4, r3]');
  assert.equal(guestW32(0x81264), 0xe37a0801, '@0x81264 cmn sl, #0x10000 (tests == -1)');
  assert.equal(guestBranchTarget(0x81268), 0x813f0, '@0x81268 beq @0x813f0 (exit path when battleId4 == -1)');
});

/* ---------------- 7. Downstream chain and next blocking words ---------------- */

test('rop4 eff-enable-decode: next blocking words are action byte @0xca00c and extents @0xca02c', () => {
  // @0xc9fc0: frame count
  assert.equal(guestW32(0xc9fc0), 0xe19530d4, '@0xc9fc0 ldrsb r3, [r5, r4] (frame count)');

  // @0xca00c: action byte & 0x1f
  assert.equal(guestW32(0xca00c), 0xe200001f, '@0xca00c and r0, r0, #0x1f (child index from action byte)');
  // @0xca018: child fetch
  assert.equal(guestBranchTarget(0xca018), 0x9ad80, '@0xca018 bl @0x9ad80');

  // @0xca02c / @0xca03c: extent leaf @0xd2818
  assert.equal(guestBranchTarget(0xca02c), 0xd2818, '@0xca02c bl @0xd2818 (extent width)');
  assert.equal(guestBranchTarget(0xca03c), 0xd2818, '@0xca03c bl @0xd2818 (extent height)');

  // @0xca144 / @0xca158: caller X/Y
  assert.equal(guestW32(0xca144), 0xe59da094, '@0xca144 ldr sl, [sp, #0x94] (caller X0)');
  assert.equal(guestW32(0xca158), 0xe59d0098, '@0xca158 ldr r0, [sp, #0x98] (caller Y0)');

  // @0xca194: blit
  assert.equal(guestBranchTarget(0xca194), 0x9e6d4, '@0xca194 bl @0x9e6d4 (blit)');
});
});

// --- tests/rop4-evtidx.test.js ---
await __suiteDescribe("rop4-evtidx", async () => {
/** GAME-PACK 4 (RoP4) evtIdx-27 gate verdict: dead content, not a decode gap.
 *
 * The playthrough walk mapped scene 1 (map file 0) completely on foot and
 * parked: C11's only exiting arm (event 39 -> F30 -> op80[22,0]) needs an
 * event whose sole writer (scene-1 F45) is reachable only through cond 27,
 * and no scene-1 placement carries evtIdx 27. This test locks the verdict
 * from the committed decoders plus the raw bytes behind them:
 *
 * - df0_0 is walked byte-by-byte (record 1, hash 0f4959ce): every entry is
 *   flag-set so every extra byte is present, offsets pin the committed
 *   decode, EOF lands exact at 209. There is no room for a dropped field;
 *   27 is genuinely absent from map 0, not lost by the decoder.
 * - the evtIdx domain is swept corpus-wide (172 unique maps): 27 exists
 *   (17 placements on 11 maps), so the decoder handles 27 fine elsewhere.
 * - event 39 has exactly one writer corpus-wide (scenes + system banks):
 *   scene-1 F45 @66; F45's sole referrer is cond 27; the tap + op35-goto
 *   closure over scene 1 never reaches F45 (no op35[27] site exists).
 * - the F51 arm cannot open the gate either: op13's sole corpus site is
 *   scene-3 F4, and F51 is a bare text token with no transition.
 * - the graph's static-candidate entry edge 1 -> 163 (C0 default arm F0)
 *   can never fire: arm 1 is a bare func ref, so first-true-wins always
 *   skips arm 2 (live appends: fresh [1], ev22=1 [2], never [0]).
 *
 * SUPERSEDED, and this file's headline claim with it. That non-claim used to
 * read: scene-1 QTE funcs carry verdict pairs (22,23)/(27,28)/(29,30), but the
 * verdict -> cond-index mapping is PROBABLE only, so a verdict of 27 is not a
 * committed dispatch of cond 27.
 *
 * The sink leg has since been audited end to end (see tests/rop4-qtecond.test.js):
 * a QTE verdict id IS a cond-bank row, forwarded by CheckAndDoEvent @0x88eb8 into
 * DoEvent @0xa0010, which indexes the COND bank at +0x18 @0xa003c with getToken
 * @0x9fa74 bounding it. F44 is reachable, and a WIN dispatches cond 27 -> F45 ->
 * op112[39], which gives event 39 a PLAYER-REACHABLE producer. The gate is alive.
 *
 * So what survives below is narrower than it once was, and deliberately so: the
 * assertions here cover only the VERDICT-FREE fragment of scene 1 -- the tap +
 * entry + op35-goto closure. `!reach.has(45)` says F45 is unreachable WITHOUT a
 * QTE verdict; it does not say F45 is unreachable. Do not read it as the latter
 * again.
 *
 * Reads only: RAW A-band dumps + the committed scenario fixture + the one
 * owned fixture. Imports (never edits) the sibling-owned VM/state for the
 * live arm-table drive, same standing as rop4-events.test.js.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const OWN = path.join(ROOT, 'tests', 'fixtures', 'rop4-evtidx', 'evtidx.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO, 'utf8')));
const own = JSON.parse(fs.readFileSync(OWN, 'utf8'));

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} missing from manifest`);
  return {
    rec,
    raw: new Uint8Array(fs.readFileSync(
      path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`))),
  };
}

const s16at = (raw, off) => {
  const w = raw[off] | (raw[off + 1] << 8);
  return w >= 0x8000 ? w - 0x10000 : w;
};

const sceneMap = (record) => ({
  id: record.id, imageId: 0, doors: [],
  functions: record.functions, conditions: record.conditions, strings: record.strings,
});
const freshSession = (records) => new RoP4GameSession({
  maps: records, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: { id: 4 }, clearCount: 0,
});

/* ------------------------- 1. map-0 raw bytes ------------------------- */

test('rop4 evtidx: df0_0 raw bytes pin the committed decode with exact EOF', () => {
  const { rec, raw } = readRecord('df0_0');
  assert.equal(rec.index, own.map0.record);
  assert.equal(rec.hash, own.map0.hash);
  assert.equal(raw.length, own.map0.byteLength);
  assert.equal(s16at(raw, 0), own.map0.header.n0);
  assert.equal(s16at(raw, own.map0.header.n1At), own.map0.header.n1);
  assert.equal(s16at(raw, own.map0.header.n2At), own.map0.header.n2);
  assert.equal(raw[own.map0.header.nSecAt], own.map0.header.nSec);
  // Zones: 12 entries of 9 B (8 B fields + 1 B extra, v0 < 0 every time).
  assert.deepEqual([raw[own.map0.zones.sectionAt], raw[own.map0.zones.sectionAt + 1]], [0, 12]);
  own.map0.zones.entries.forEach((want, i) => {
    const v0 = s16at(raw, want.off);
    assert.ok(v0 < 0, `zone#${i} v0 must be flag-set (got ${v0})`);
    assert.equal(raw[want.off + 8], want.extra, `zone#${i} extra`);
  });
  // Door: 1 entry of 9 B at 137.
  assert.deepEqual([raw[own.map0.door.sectionAt], raw[own.map0.door.sectionAt + 1]], [1, 1]);
  assert.ok(s16at(raw, 137) < 0, 'door v0 flag-set');
  assert.equal(raw[137 + 8], own.map0.door.entries[0].extra);
  // Col-Ani: 6 entries of 7 B (6 B fields + 1 B extra, v1 < 0 every time).
  assert.equal(raw[own.map0.colAni.c1At], own.map0.colAni.c1);
  own.map0.colAni.entries.forEach((want, i) => {
    const v1 = s16at(raw, want.off + 2);
    assert.ok(v1 < 0, `keyedA#${i} v1 must be flag-set (got ${v1})`);
    assert.equal(raw[want.off + 6], want.extra, `keyedA#${i} extra`);
  });
  assert.equal(raw[own.map0.c2At], own.map0.c2);
  assert.equal(raw[own.map0.c3At], own.map0.c3);
  // Exact EOF: C2 body (2 x 6 B) + C3 body (1 x 6 B) ends at 209.
  assert.equal(own.map0.c3At + 1 + 6, own.map0.byteLength);
  const dec = decodeRoP4MapFile(raw, { name: 'df0_0' });
  assert.equal(dec.exactEof, true);
  assert.deepEqual(zonesOf(dec).map((p) => p.evtIdx), own.map0.zones.entries.map((e) => e.extra));
  assert.deepEqual(doorsOf(dec).map((p) => p.evtIdx), [own.map0.door.entries[0].extra]);
  assert.deepEqual(colAniOf(dec).map((p) => p.evtIdx), own.map0.colAni.entries.map((e) => e.extra));
});

test('rop4 evtidx: map 0 carries 6..17 and no 27', () => {
  const { raw } = readRecord('df0_0');
  const dec = decodeRoP4MapFile(raw, { name: 'df0_0' });
  const got = [...doorsOf(dec), ...zonesOf(dec), ...colAniOf(dec)]
    .map((p) => p.evtIdx).sort((a, b) => a - b);
  assert.deepEqual([...new Set(got)], own.map0.domain);
  assert.equal(own.map0.has27, false);
  assert.ok(!got.includes(27), 'no map-0 placement carries evtIdx 27');
  // Scene 1 (the only map-0 user) owns cond 27 but cannot tap it.
  const sc1 = scenario.byScene.get(1);
  assert.equal(sc1.header.mapFile, 0);
  assert.ok(sc1.conditions.chunks.some((c) => c.id === 27), 'scene-1 cond 27 exists');
  for (const e of new Set(got)) {
    assert.notEqual(e, 27);
    assert.equal(resolveEvtIdx(sc1, 27).status, 'chunk');
  }
});

/* ------------------------- 2. corpus domain ------------------------- */

test('rop4 evtidx: corpus domain pins 27 present elsewhere, decoder drops nothing', () => {
  const hist = new Map();
  let tot = 0;
  let nulls = 0;
  const with27 = [];
  for (let aid = 0; aid <= 171; aid += 1) {
    const { raw } = readRecord(`df${aid}_0`);
    const dec = decodeRoP4MapFile(raw, { name: `df${aid}_0` });
    let local27 = 0;
    for (const p of [...doorsOf(dec), ...zonesOf(dec), ...colAniOf(dec)]) {
      tot += 1;
      if (p.evtIdx === null || p.evtIdx === undefined) { nulls += 1; continue; }
      hist.set(p.evtIdx, (hist.get(p.evtIdx) ?? 0) + 1);
      if (p.evtIdx === 27) local27 += 1;
    }
    if (local27 > 0) with27.push(aid);
  }
  assert.equal(tot, own.corpusEvtIdxDomain.placements);
  assert.equal(nulls, own.corpusEvtIdxDomain.nullExtra);
  assert.deepEqual([...hist.entries()].sort((a, b) => a[0] - b[0]), own.corpusEvtIdxDomain.histogram);
  assert.deepEqual(with27, own.corpusEvtIdxDomain.mapsWith27);
  assert.equal(hist.get(27), own.corpusEvtIdxDomain.count27);
});

/* ------------------------- 3. the gate ------------------------- */

test('rop4 evtidx: scene-1 C11 is the pinned four-arm gate', () => {
  const sc1 = scenario.byScene.get(1);
  const c11 = sc1.conditions.chunks.find((c) => c.id === 11);
  assert.equal(c11.hex, own.gate.c11Hex);
  const refs = condFuncRefs(sc1, 11).map((r) => r.func);
  assert.deepEqual(refs, own.gate.c11Arms.map((a) => a.func));
});

test('rop4 evtidx: F30 is the only live tap exit; F0 never queues', () => {
  const sc1 = scenario.byScene.get(1);
  const carriers = [];
  for (const ch of sc1.functions.chunks) {
    if (findOp80Targets(ch.hex).length > 0) carriers.push(ch.id);
  }
  assert.deepEqual(carriers, own.gate.scene1Op80Funcs);
  const f30 = sc1.functions.chunks.find((c) => c.id === 30);
  assert.deepEqual(
    findOp80Targets(f30.hex).map((t) => [t.offset, t.target]),
    own.gate.f30Op80.map((t) => [t.offset, t.target]),
  );
  // Live arm table on sibling-owned VM sessions (read-only drive):
  // C0 fresh -> [1], ev22=1 -> [2], never [0]: the graph's static-candidate
  // entry edge 1 -> 163 via F0 can never fire (arm 1 is a bare func ref,
  // first-true-wins always skips arm 2).
  const map = sceneMap(sc1);
  const c0 = sc1.conditions.chunks.find((c) => c.id === 0);
  assert.equal(c0.hex, own.gate.c0Shadow.c0Hex);
  let s = freshSession([map]);
  assert.deepEqual(s.evaluateAndQueue(map, c0, 0).map((a) => a.id), [1]);
  s = freshSession([map]);
  setSwitchEvent(s.game, 22, 1);
  assert.deepEqual(s.evaluateAndQueue(map, c0, 0).map((a) => a.id), [2]);
  // C11 live arms match the static decode exactly.
  const c11 = sc1.conditions.chunks.find((c) => c.id === 11);
  s = freshSession([map]);
  assert.deepEqual(s.evaluateAndQueue(map, c11, 11).map((a) => a.id), [28]);
  s = freshSession([map]);
  setSwitchEvent(s.game, 25, 1);
  assert.deepEqual(s.evaluateAndQueue(map, c11, 11).map((a) => a.id), [29]);
  s = freshSession([map]);
  setSwitchEvent(s.game, 39, 1);
  assert.deepEqual(s.evaluateAndQueue(map, c11, 11).map((a) => a.id), [30]);
  s = freshSession([map]);
  s.game.cursorType = 1;
  assert.deepEqual(s.evaluateAndQueue(map, c11, 11).map((a) => a.id), [51]);
});

test('rop4 evtidx: event 39 has one writer and its only path is undispatchable', () => {
  // Sole writer corpus-wide (scenes + system banks): scene-1 F45 @66.
  const writers = [];
  const all = [...scenario.byScene.values(), ...scenario.bySystem.values()];
  for (const rec of all) {
    for (const ch of rec.functions.chunks) {
      let nodes;
      try {
        nodes = decodeRoP4Function(ch.hex, { mapId: rec.id, chunkId: ch.id });
      } catch { continue; }
      for (const n of nodes) {
        if (n.opcode === 112 && (n.operands[0] | (n.operands[1] << 8)) === 39) {
          writers.push([scenario.byScene.has(rec.id) ? 'sc' : 'sys', rec.id, ch.id, n.offset]);
        }
      }
    }
  }
  const w = own.gate.event39Writer;
  assert.deepEqual(writers, [['sc', w.scene, w.func, w.offset]]);
  // Sole referrer of F45 is cond 27.
  const sc1 = scenario.byScene.get(1);
  const referrers = sc1.conditions.chunks
    .filter((c) => { try { return condFuncRefs(sc1, c.id).some((r) => r.func === 45); } catch { return false; } })
    .map((c) => c.id);
  assert.deepEqual(referrers, own.gate.f45Referrers);
  // Tap + entry + op35-goto closure over scene 1 never reaches F45
  // (no op35[27]). Seeds: tap-reachable funcs plus entry C0's live outcomes
  // {F1, F2} (C0 fresh appends [1], ev22=1 appends [2] — pinned above).
  const { raw } = readRecord('df0_0');
  const dec = decodeRoP4MapFile(raw, { name: 'df0_0' });
  const reach = new Set([1, 2]);
  for (const p of [...doorsOf(dec), ...zonesOf(dec), ...colAniOf(dec)]) {
    if (p.evtIdx === null || p.evtIdx === undefined) continue;
    if (resolveEvtIdx(sc1, p.evtIdx).status !== 'chunk') continue;
    for (const r of condFuncRefs(sc1, p.evtIdx)) reach.add(r.func);
  }
  const gotos = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const fid of [...reach]) {
      const ch = sc1.functions.chunks.find((c) => c.id === fid);
      if (!ch) continue;
      const nodes = decodeRoP4Function(ch.hex, { mapId: 1, chunkId: fid });
      for (const n of nodes) {
        if (n.opcode === 35) {
          gotos.add(n.operands[0]);
          try {
            for (const r of condFuncRefs(sc1, n.operands[0])) {
              if (!reach.has(r.func)) { reach.add(r.func); changed = true; }
            }
          } catch { /* dangle target: not a path */ }
        }
      }
    }
  }
  assert.deepEqual([...gotos].sort((a, b) => a - b), own.gate.scene1Op35GotoTargets);
  // Verdict-free fragment only: a QTE WIN at F44 DOES reach F45 (qtecond audit).
  assert.ok(!reach.has(45), 'F45 unreachable by tap + op35 goto ALONE, without a QTE verdict');
  assert.ok(!gotos.has(27), 'no op35[27] site in scene 1');
  assert.ok(!sc1.functions.chunks.some((c) => {
    try {
      return decodeRoP4Function(c.hex, { mapId: 1, chunkId: c.id })
        .some((n) => n.opcode === 41 || n.opcode === 34);
    } catch { return false; }
  }), 'no route/minigame dispatch in scene 1 either');
});

test('rop4 evtidx: the F51 arm cannot open the gate', () => {
  // op13's sole corpus site is scene-3 F4 (not scene 1), and F51 is a bare
  // text token with no transition either way.
  const hits = [];
  const all = [...scenario.byScene.values(), ...scenario.bySystem.values()];
  for (const rec of all) {
    for (const ch of rec.functions.chunks) {
      let nodes;
      try {
        nodes = decodeRoP4Function(ch.hex, { mapId: rec.id, chunkId: ch.id });
      } catch { continue; }
      for (const n of nodes) {
        if (n.opcode === 13) hits.push([rec.id, ch.id, n.offset, ...Array.from(n.operands)]);
      }
    }
  }
  const o = own.gate.op13.site;
  assert.deepEqual(hits, [[o.scene, o.func, o.offset, ...o.operands]]);
  const sc1 = scenario.byScene.get(1);
  const f51 = sc1.functions.chunks.find((c) => c.id === 51);
  assert.equal(f51.hex, own.gate.op13.f51Hex);
  assert.deepEqual(
    decodeRoP4Function(f51.hex, { mapId: 1, chunkId: 51 })
      .map((n) => [n.opcode, Array.from(n.operands)]),
    own.gate.op13.f51Decode,
  );
  assert.equal(findOp80Targets(f51.hex).length, 0, 'F51 carries no transition');
});

/* ------------------------- 4. counts move none ------------------------- */

test('rop4 evtidx: committed counts are unchanged (C band 139)', () => {
  assert.equal(scenario.systemBankCount, 139, 'C band still 139 banks');
  assert.equal(scenario.sceneCount, 172, 'still 172 scenes');
});
});

// --- tests/rop4-failclosed.test.js ---
await __suiteDescribe("rop4-failclosed", async () => {
/** RoP4 fail-closed breakdown pin: the "15" with ids behind it.
 *
 * Pack 4 publishes "106 of 121 run, 15 fail-closed" everywhere while packs 2
 * and 3 publish zero with explicit zero-site lists. This test pins pack 4's
 * equivalent: the 15 fail-closed opcodes BY NUMBER (derived from
 * ROP4_FUNCTION_ROUTES, never quoted from headlines.json), each with its
 * native case address, width, staged-corpus site count (0/0 for all 15) and
 * classification. A future corpus that stages a site for any listed op turns
 * this red by design: the correct response is a live-gap hunt, not a silent
 * fixture edit.
 *
 * Verdict (see .analysis/rop4/spec-content/failclosed.md): count IS 15; all
 * 15 FAITHFUL ABSENCE (zero-site); zero LIVE GAP; zero REACHABLE-UNPROVEN.
 *
 * Owns: this file + tests/fixtures/rop4-failclosed/. Reads (never writes):
 * src/game/rop4/*, tests/fixtures/rop4-scenario/scenario.json,
 * public/assets4/images/manifest.json. No browser, no sweeps, no images
 * (dims/byte-lengths/counts only, never pixels).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-failclosed', 'failclosed.json'), 'utf8'));
const FAIL15 = FIX.failClosed.map((r) => r.op);
const byOp = new Map(FIX.failClosed.map((r) => [r.op, r]));

/** Synthetic single-chunk map for isolated op units. */
function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession() {
  const s = new RoP4GameSession({
    maps: [synthMap(990)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  s.mapId = 990;
  return s;
}

test('rop4 failclosed: route table yields exactly the pinned 15 (106 run / 121 defined)', () => {
  assert.equal(ROP4_FUNCTION_ROUTES.length, 121);
  assert.equal(FIX.opcodes.defined, 121);
  const run = ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run');
  const closed = ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'fail-closed');
  assert.equal(run.length, 106);
  assert.equal(closed.length, 15);
  assert.deepEqual(closed.map((r) => r.op), FAIL15, 'fail-closed ids in op order');
  assert.deepEqual(FAIL15, FIX.opcodes.failClosedIds);
  for (const r of FIX.failClosed) {
    const route = ROP4_FUNCTION_ROUTES[r.op];
    assert.equal(route.route, 'fail-closed', `op${r.op} routed fail-closed`);
    assert.equal(`0x${route.addr.toString(16)}`, r.addr, `op${r.op} native case`);
    assert.equal(FUNCTION_WIDTHS_ROP4[r.op], r.width, `op${r.op} width`);
  }
});

test('rop4 failclosed: live byte-scan gives every one of the 15 exactly zero sites', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  assert.equal(scenario.byScene.size, 172);
  assert.equal(scenario.bySystem.size, 139);
  const W = [...FUNCTION_WIDTHS_ROP4];
  const live = new Array(121).fill(0);
  let chunks = 0;
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      chunks += 1;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        assert.ok(op <= 120, `op byte ${op} in bank ${rec.id} F${c.id}`);
        live[op] += 1;
        i += W[op];
      }
      assert.equal(i, b.length, `bank ${rec.id} F${c.id} exact EOF`);
    }
  }
  assert.equal(chunks, FIX.corpus.chunks, 'corpus chunk count');
  assert.equal(live.reduce((a, b) => a + b, 0), FIX.corpus.funcSites, 'corpus site total');
  for (const r of FIX.failClosed) {
    assert.equal(live[r.op], 0, `op${r.op} sites`);
    assert.equal(r.sites, 0, `op${r.op} fixture sites`);
  }
  const zeros = live.map((n, op) => (n === 0 ? op : null)).filter((x) => x !== null);
  assert.deepEqual(zeros, FIX.zeroSites, 'pack-4 zeroSites list (packs 2/3 style)');
  assert.deepEqual(
    zeros.filter((op) => ROP4_FUNCTION_ROUTES[op].route === 'run'),
    FIX.implementedZeroSites,
    'implemented-but-zero-site ops stay {9,11,14,53}',
  );
});

test('rop4 failclosed: each of the 15 halts naming opcode + case; no reachable op is unimplemented', () => {
  for (const r of FIX.failClosed) {
    const s = freshSession();
    assert.throws(
      () => s.execute(
        { id: 0, pc: 0, instructions: [] },
        { opcode: r.op, operands: Uint8Array.from(new Array(r.width).fill(0)), offset: 0 },
      ),
      new RegExp(`unsupported function opcode ${r.op}.*${r.addr.replace('0x', '')}`),
      `op${r.op} fails closed with its case address`,
    );
    assert.match(s.error.message, /unsupported function opcode/, `op${r.op} latched halt`);
  }
  // Reachable-but-not-implemented is empty (packs 2/3 third-test shape): the
  // previous test proves every corpus site decodes inside 0..120 with zero
  // failures, and every non-zero-site op below has a run arm — so no staged
  // site can hit the fail-closed halt. Re-derived here from the live scan so
  // this verdict never silently depends on another test.
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const W = [...FUNCTION_WIDTHS_ROP4];
  const seen = new Set();
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        assert.ok(op >= 0 && op <= 120, `op byte ${op} inside the defined space`);
        seen.add(op);
        i += W[op];
      }
      assert.equal(i, b.length, `bank ${rec.id} F${c.id} exact EOF`);
    }
  }
  const unimplSeen = [...seen].filter((op) => ROP4_FUNCTION_ROUTES[op].route !== 'run');
  assert.deepEqual(unimplSeen, [], 'no staged site routes to the fail-closed halt');
});

test('rop4 failclosed: classification pin — 15 faithful absences, 0 live gaps, 0 reachable-unproven', () => {
  assert.deepEqual(FIX.verdict.liveGap, [], 'no LIVE GAP: nothing to shout, no red test, no diff');
  assert.deepEqual(FIX.verdict.reachableUnproven, [], 'no REACHABLE-UNPROVEN among the 15');
  assert.equal(FIX.failClosed.length, 15);
  for (const r of FIX.failClosed) {
    assert.equal(r.class, 'faithful-absence', `op${r.op} class`);
    assert.ok(r.why.length > 0, `op${r.op} carries its reason`);
  }
});

test('rop4 failclosed (secondary): staged census serves 1407 children — headlines agrees', () => {
  // The CG staging added 8 records / 32 children on top of 490/1210, the
  // draw arms 4/28 on top of that, the argrole-23 staging 23/106 on top
  // of that, gauges 2/2, df2120 1/1, minimap 8/8 (reaching 536/1387).
  // Then H2/system-menu added +1 help illustration df2131_0 (+1 child: 537/1388),
  // and H6 added +3 cursor images df1876..df1878 (+19 children: 540/1407).
  // Move BACK to 537 means the H6 cursor staging was reverted; move back to
  // 536 means the H2 help illustration staging was reverted.
  const m = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'public', 'assets4', 'images', 'manifest.json'), 'utf8'));
  assert.equal(m.coverage.servedRecords, 540, 'served records 540 = 536 baseline + 1 H2/help df2131_0 + 3 H6 cursor images');
  assert.equal(m.coverage.servedChildren, 1407, 'served children 1407 = 1387 baseline + 1 H2/help child + 19 H6 cursor children');
  assert.equal(m.coverage.unreferenced.length, 370, 'unreferenced 370 = 374 baseline - 1 H2/help - 3 H6 cursor');
  assert.equal(m.coverage.unreferencedChildren, 1474, 'unreferenced children 1474 = 1494 baseline - 1 H2/help child - 19 H6 cursor children');
  assert.equal(m.coverage.total, '2881/2881');
});
});
