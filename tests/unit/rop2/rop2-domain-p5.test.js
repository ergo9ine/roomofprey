// Consolidated unit suite (21 source files): tests/unit/rop2/rop2-domain-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { DEFAULT_ROP2_PATCH_POLICY, setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}
import { ROP2_PACK } from '../../../src/game/registry.js';
import { ANSWER_FIELDS, ART_CHILD_SIZES, BACKDROP_ANCHOR, bgRecord, centerAnchorTopLeft, cloneState, CREATE_CTX_FIELDS, DRAW_FLAG_0x12, DRAW_OPS, exitSwitch, FAIL_SWITCH, FAMILY_ARRAY_FIELDS, FAMILY_METHODS, IMB_FRAME_SIZE, imbRecord, INPUT_EVENT_TYPES, isGateKey, KEY, MINIGAME_ORIGIN, MINIGAME_SCREEN, NOKEY, normalizeInput, OUTCOME, pointInZone, POPUP, POPUP_VALUE, RENDER_ORDER, roomBackRecord, SFX_RESULT, SLOT_ART, SLOT_BG_INDEX, STATE_CALLOC, STATE_FIELDS, STEP_RESULT_FIELDS, SUC_SWITCH, TIMED_SLOTS, TIMER_DURATION_MS, TOUCH_POPUP_KEY, validateCreateCtx, WASH_ALPHA_PCT } from '../../../src/packs/rop2/domain/minigames/contract.js';
import { createMiniGame } from '../../../src/packs/rop2/application/minigames/index.js';
import { setRoP2FrameSliceMs } from '../../../src/packs/rop2/domain/cadence.js';
import { applyOptionValue, createRoP2Options, cycleOption, decodeSob, encodeSob, ifChangeThenSave, IS_SND_VOL_ONOFF_MODE, loadRoP2Options, OPTION_DEFAULTS, OPTION_LABEL_IDS, OPTION_MAX, OPTION_SAVE_BYTES, OPTION_SPEED_FPS, OPTION_SPEED_PERIOD_MS, OPTION_WIDGET_TEXT_IDS, optionIntents, optionWidgetKind, RO_P2_OPTION_ROWS, synchOptions, toSobProfile, VIBRATE_PULSE_MS } from '../../../src/packs/rop2/domain/options.js';
import { decodeOptionSave, encodeOptionSave } from '../../../src/packs/rop2/domain/saves.js';
import { loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { rop2FrameOwnerOnce, rop2OnAppHide, rop2OnAppShow, rop2Pump, rop2ResumeInputFrameDone } from '../../../src/packs/rop2/adapters/frame-loop.js';
import { handleRop2Keydown } from '../../../src/packs/rop2/adapters/input-router.js';
import { describeRoP2AcquisitionDraw, paintRoP2Acquisition, ROP2_ACQ, ROP2_ACQ_TYPES, roP2AcquisitionText, validateRoP2AcquisitionAssets } from '../../../src/packs/rop2/presentation/render/acquisition.js';
import { createEvtSprResolver, effectBlendTableValue, effectImageRecordName, paintEffectSlots, paintMapDeleteFill, paintWidePartOp, planEffectSlots } from '../../../src/packs/rop2/presentation/render/effects.js';
import { describeRoP2MenuDraw, hfAnchorX, hfWidth, paintRoP2Menu, ROP2_LEAF_GEOMETRY, ROP2_MENU_BANKS, ROP2_MENU_BOTTOM, ROP2_MENU_GEOMETRY, ROP2_MENU_LCD, ROP2_TAB_COUNT, ROP2_TAB_KEYS, ROP2_TEXT_BANK_TGM, ROP2_TEXT_BANK_TMAINM, roP2MenuBandAudit, roP2MenuText, roP2Text, validateRoP2MenuAssets } from '../../../src/packs/rop2/presentation/render/menu.js';
import { paintRoP2QuickMenu } from '../../../src/packs/rop2/presentation/render/quick-menu.js';
import { isRoP2IdleRoomOwner, paintRoP2TimerHud, planRoomSprites, planTimerHud, ROP2_TIMER_HUD, ROP2_VIEWPORT, rop2MapView, rop2ScreenToWorld, roP2TimerReadout, rop2WorldToScreen } from '../../../src/packs/rop2/presentation/render/room.js';
import { ROP2_HELPMENU } from '../../../src/packs/rop2/presentation/render/secondary.js';
import { describeRoP2SelectDraw, paintRoP2SelectPlan, rop2SelectBackZones, rop2SelectGeometry, rop2SelectGeometryFromTexts, selectBackZoneAt, selectRowAt, selectTapOutcome, validateRoP2SelectAssets } from '../../../src/packs/rop2/presentation/render/select.js';
import { ROP2_SELECT, rop2SelectTimerValue } from '../../../src/packs/rop2/domain/select-rules.js';
import { drawSpriteCell, getMaxFrame, parseSpriteRecord } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { rope2LineCount } from '../../../src/packs/rop2/presentation/render/text.js';
import { changeRoP2TitleMot, confirmRowAt, describeRoP2CashOfflineDraw, describeRoP2ConfirmDraw, describeRoP2MainMenuDraw, describeRoP2NetPopupDraw, describeRoP2StartMenuDraw, describeRoP2TitleDraw, describeRoP2TitleHelpDraw, paintRoP2TitlePlan, pointInZoneRoP2, ROP2_CONFIRM_POPUP, ROP2_MAIN_MENU_MOTION, ROP2_MAIN_MENU_ORDER, ROP2_MAIN_MENU_ROWS, ROP2_MAIN_MENU_TARGETS, ROP2_MAIN_MENU_X, ROP2_MAIN_MENU_Y, ROP2_POPUP_BANDS, ROP2_QUIT_APP, ROP2_ROUND_LINE_RECT, ROP2_SEL_RECT_COLORS, ROP2_START_MENU, ROP2_SUBTITLE, ROP2_TITLE_ART, ROP2_TITLE_LCD, ROP2_TITLE_MOTIONS, ROP2_TITLE_OVERLAYS, ROP2_TITLE_TICK, roP2TapOutcome, roP2TitleTap, startMenuRowAt, stepRoP2Title, titleRowAt, validateRoP2TitleAssets } from '../../../src/packs/rop2/presentation/render/title.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/adapters/ui/collection-hub.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/index.js';
import { charRowAt, createRoP2NativeMenu, dscArrowAt, inCancel, inSubtitle, keywordCatAt, keywordCellAt, keywordScrollAt, menuQueueEntryValid, optRowAt, popupRowAt, profileCellAt, resolveRoP2MenuAction, slotAt, stripTabAt, topTabAt } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { createRoP2QuickMenu, rop2QuickMenuKey } from '../../../src/packs/rop2/presentation/ui/quick-menu.js';
import { alphaFraction, assertAlpha255, assertAlphaPct } from '../../../src/platform/primitives/alpha-domains.js';
import { executeRoP2MenuIntent, rop2QuickMenuArtBlocked } from '../../../src/packs/rop2/adapters/menus.js';
import { applyRoP2TitleNetManage, openRoP2TitleOptions, rop2TitleOptionsKey } from '../../../src/packs/rop2/adapters/options.js';
import { createRop2QuickMenuHost } from '../../../src/packs/rop2/adapters/quick-menu.js';
import { rop2CollectionQuikSaveOpen, rop2CollectionSaveAdvance, rop2MenuSaveCommitFrame, rop2WorldQuikSave, rop2WorldSaveAdvance } from '../../../src/packs/rop2/adapters/save-flows.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { cameraForCenter, screenToWorld, VIEWPORT, viewportGeometry, worldToScreen } from '../../../src/platform/classic/viewport.js';
import { changedBox, countAlpha, decodeStaged, fillUniform, LCD_H, LCD_W, makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import { createRealRoP2HostContext } from '../../helpers/rop2-mini-host.js';
import { timedHost } from '../../helpers/rop2-s13-r4-host.js';
import { restoreRop2SavedProfile } from '../../../src/packs/rop2/adapters/session.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { createLocalStoragePort } from '../../../src/platform/adapters/storage-local.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop2-menu.test.js ---
await __suiteDescribe("rop2-menu", async () => {
/** RoP2 NATIVE game-menu contract: geometry, anchors, hit zones, tab order,
 *  GMENU/CMENU/GM_T/SPR_GM_T child bindings and the verb plumbing — every
 *  number cited to assets/guest/libroomofprey2.arm32 (symbols
 *  .analysis/rop2/native/guest-symbols2.json; banks/manifest
 *  public/assets2). Mirrors the RoP1 native-menu test discipline. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
const content = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));
const G = ROP2_MENU_GEOMETRY;

function bank(name) {
  const record = manifest.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => manifest.images.find((img) => img.id === id));
}

test('_lcdG metrics are cited to DM_Initialize 0x37de8 (W=240 H=400, halves)', () => {
  assert.equal(ROP2_MENU_LCD.W, 240); // strh [r6,#0x4c] @0x37e68
  assert.equal(ROP2_MENU_LCD.H, 400); // strh [r6,#0x4e] @0x37e58
  assert.equal(ROP2_MENU_LCD.CX, 120); // strh [r6,#0x48] @0x37e6c (W>>1)
  assert.equal(ROP2_MENU_LCD.CY, 200); // strh [r6,#0x4a] @0x37e64 (H>>1)
});

test('top pill tab zones are (41+27i, 0, 23, 24) — GameMenu_selectUpSel 0x4716c..0x471c8', () => {
  const z = G.zones.topTabs;
  assert.deepEqual({ x0: z.x0, y: z.y, w: z.w, h: z.h, step: z.step, count: z.count }, { x0: 41, y: 0, w: 23, h: 24, step: 27, count: 6 });
  for (let i = 0; i < 6; i += 1) {
    assert.equal(topTabAt(z.x0 + z.step * i + 11, 12), i, `zone ${i} center hits tab ${i}`);
    assert.equal(topTabAt(z.x0 + z.step * i, 0), i, `zone ${i} corner (inclusive, isPointInZone 0x5ba4c)`);
    assert.equal(topTabAt(z.x0 + z.step * i + z.w, z.y + z.h), i, `zone ${i} far corner inclusive`);
    assert.equal(topTabAt(z.x0 + z.step * i - 1, 12), -1);
    assert.equal(topTabAt(z.x0 + z.step * i + 11, z.y + z.h + 1), -1);
  }
  assert.equal(topTabAt(0, 0), -1);
});

/* Move-back-means: `i === 0 ? -1 : i - 1` + one-step install re-reads the
 * select-popup FILTER (`sub r3,r5,#1` gates r5 in {1,2} while the popup is
 * up, 0x472b4) as an index shift and resurrects the dead-first-icon story
 * (sweep-menu-leaves S8: the call passes r5 to SelectTouchMenuList 0x472e8). */
test('main-strip tab zones are (39+27i, 188, 23, 24), zone i = leaf i, TWO-STEP (cursor then install) — GameMenu_checkTouchPoint 0x47208/0x472e8', () => {
  const z = G.zones.stripTabs;
  assert.deepEqual({ x0: z.x0, y: z.y, w: z.w, h: z.h, step: z.step, count: z.count }, { x0: 39, y: 188, w: 23, h: 24, step: 27, count: 6 });
  for (let i = 0; i < 6; i += 1) assert.equal(stripTabAt(z.x0 + z.step * i + 11, 200), i, `zone ${i} selects leaf ${i} (all six alive, icons at 43+27i)`);
  assert.equal(stripTabAt(39 + 27 * 3 + 11, 200), 3, 'strip tap zone 3 = leaf 3');
  assert.equal(stripTabAt(120, 300), -1);
});

test('subtitle zone (0,106,240,16) and cancel band (0,391,240,9) — selectSubTitle 0x45d88 / KeywordMenu_checkTouchPoint 0x5a5a0', () => {
  assert.deepEqual(G.zones.subtitle, { x: 0, y: 106, w: 240, h: 16 });
  assert.deepEqual(G.zones.cancel, { x: 0, y: 391, w: 240, h: 9 });
  assert.ok(inSubtitle(120, 110));
  assert.ok(!inSubtitle(120, 123));
  assert.ok(inCancel(0, 391));
  assert.ok(inCancel(239, 400));
  assert.ok(!inCancel(120, 390));
});

test('item grid: 6x2 cells, step 24, origin (53,129), 21x21 touch cells — ItemMenu_drawBg 0x58478/0x5841c + checkTouchPoint 0x57c2c..0x57c4c', () => {
  assert.deepEqual(G.grid, {
    ...G.grid,
    x0: 120 - 0x43, y0: 200 - 0x47, step: 0x18, cols: 6, rows: 2, cell: 21, radius: 2, cellRgb: '#1e2217', mergeChild: 2, frameChild: 3, cursorChild: 4,
  });
  // ProcessTouchTable(53,129,24,24) with elem[0xe]/[0x10] = 21 (ItemMenu_
  // OnMsgOpen 0x58b84 setTouchZone): the inclusive cell is 22px wide, then a
  // 2px gap — the old port hit-tested the FULL 24px pitch (invented).
  assert.equal(slotAt(53, 129), 0, 'cell (0,0) corner inclusive');
  assert.equal(slotAt(53 + 21, 129 + 21), 0, 'cell (0,0) far corner inclusive (21 extent)');
  assert.equal(slotAt(53 + 22, 129), -1, '2px inter-cell gap is dead (21 extent, 24 pitch)');
  assert.equal(slotAt(53 + 24, 129 + 24), 7, 'col 1 row 1');
  assert.equal(slotAt(53 + 24 * 5, 129 + 24 + 21), 11, 'last cell (col 5, row 1)');
  assert.equal(slotAt(52, 129), -1);
  assert.equal(slotAt(53, 129 + 48), -1);
  // The grid has NO paging: 12 fixed slots (ItemMenu_init 0x58850 mov r3,#0xc;
  // drawBg 0x5861c cmp #0xc).
  assert.equal(ROP2_LEAF_GEOMETRY.item.slots, 12);
});

/* Move-back-means: the stacked-row reading (rowH 29 as a ROW pitch,
 * popupRowAt testing y-down the dsc box) is exactly the S4 misread —
 * @0x57b34..0x57b6c loops 4 with tx = elem.x + 29i, ty = elem.y + 3. */
test('ItemPop rows are HORIZONTAL columns (63+29i, 260, 26, 16) — ItemPop_initItemPopupList 0x577e0 / checkTouchPoint 0x57b34..0x57b6c', () => {
  assert.equal(G.popup.x, ((240 - 0x75) >> 1) + 2);
  assert.equal(G.popup.y, 400 - 0x8f);
  assert.equal(G.popup.rowH, 29); // kept as the column pitch under its old name (S4 note)
  assert.equal(G.popup.colW, 29);
  assert.equal(G.popup.boxW, 26);
  assert.equal(G.popup.boxH, 16);
  for (let i = 0; i < 4; i += 1) {
    const x0 = 63 + 29 * i;
    assert.equal(popupRowAt(x0 + 10, 268), i, `column ${i} centre`);
    assert.equal(popupRowAt(x0, 260), i, `column ${i} near corner inclusive`);
    assert.equal(popupRowAt(x0 + 26, 276), i, `column ${i} far corner inclusive`);
    assert.equal(popupRowAt(x0 + 27, 268), -1, 'inter-column gap dead (zone w 26, pitch 29)');
    assert.equal(popupRowAt(x0 + 10, 259), -1, 'above the band');
    assert.equal(popupRowAt(x0 + 10, 277), -1, 'below the band');
  }
  assert.equal(popupRowAt(63 + 29 * 4, 268), -1, 'past column 3');
});

test('char rows: (43|50,150+19i,154|141,15) — CharMenu_checkTouchPoint 0x2f770..0x2f824', () => {
  assert.deepEqual(
    { y0: G.charRows.y0, step: G.charRows.step, xs: G.charRows.xSelected, xn: G.charRows.xNormal, ws: G.charRows.wSelected, wn: G.charRows.wNormal, h: G.charRows.h },
    { y0: 200 - 50, step: 0x13, xs: 120 - 0x4d, xn: 120 - 0x46, ws: 0x9a, wn: 0x8d, h: 0xf },
  );
  assert.equal(charRowAt(60, 155, 3, 0), 0, 'current row wide box');
  assert.equal(charRowAt(44, 155, 3, 0), 0);
  assert.equal(charRowAt(44, 155, 3, 1), -1, 'plain row box starts at x=50');
  assert.equal(charRowAt(50, 174, 3, 0), 1);
  assert.equal(charRowAt(50, 193, 3, 0), 2);
  assert.equal(charRowAt(50, 212, 3, 0), -1, 'beyond count');
});

test('keyword leaf: horizontal category tabs (84+20i,129,14|16,15), 8x4 cells 21x21 pitch 24/23 from (26,167), scrollbar (222,160,89) — KeywordMenu_checkTouchPoint 0x5a6dc..0x5a80c', () => {
  assert.deepEqual(G.keyword.cats, { x: 84, y0: 129, step: 20, wNormal: 0xe, wSelected: 0x10, h: 0xf, count: 4 });
  assert.deepEqual({ x0: G.keyword.cells.x0, y0: G.keyword.cells.y0, pitchX: G.keyword.cells.pitchX, pitchY: G.keyword.cells.pitchY, cellW: G.keyword.cells.cellW, cellH: G.keyword.cells.cellH }, { x0: 120 - 0x5e, y0: 200 - 0x21, pitchX: 0x18, pitchY: 0x17, cellW: 21, cellH: 21 });
  assert.deepEqual({ x: G.keyword.scrollbar.x, y: G.keyword.scrollbar.y, len: G.keyword.scrollbar.len }, { x: 120 + 0x66, y: 200 - 0x28, len: 0x59 });
  // tabs are horizontal, hit before the grid; curCat widens to 16.
  assert.equal(keywordCatAt(84 + 3, 135, 0), 0);
  assert.equal(keywordCatAt(84 + 20 + 3, 135, 0), 1);
  assert.equal(keywordCatAt(84 + 20 * 3 + 3, 135, 3), 3);
  assert.equal(keywordCellAt(26, 167, 32), 0);
  assert.equal(keywordCellAt(26 + 24 * 2 + 5, 167 + 23 + 5, 32), 10, 'col 2 row 1 = 8*1+2 (pitch 24/23)');
  assert.equal(keywordCellAt(26 + 24 * 7 + 10, 167, 32), 7, 'last col x=194');
  assert.equal(keywordCellAt(26, 167, 5), 0);
  assert.equal(keywordCellAt(26 + 24, 167, 1), -1, 'beyond onPage (page 2 tail)');
});

test('option rows: (54,170+20i,140,16) — OptMenu_Render 0x491d4 (x 120-0x42), 0x49220 rect 0x8c x 0x10, step 0x14 @0x49354, y0 200-0x1e @0x49c28', () => {
  // y0 moved 166 -> 170 when the sys-row ladder was re-read against the
  // native (sub r6,#0x1e @0x49c28; the earlier 200-0x22 was the port's own
  // guess). rop2-menu-leaves-faithful D2 pins the same word. A move back to
  // 166 means the ladder was re-guessed, not re-read.
  assert.deepEqual({ x0: G.optRows.x0, y0: G.optRows.y0, step: G.optRows.step, w: G.optRows.w, h: G.optRows.h }, { x0: 120 - 0x42, y0: 200 - 0x1e, step: 0x14, w: 0x8c, h: 0x10 });
  assert.equal(optRowAt(100, 170, 4), 0);
  assert.equal(optRowAt(100, 230, 4), 3);
  assert.equal(optRowAt(100, 250, 4), -1);
});

test('tab order binds GameMenu_select 0x47438 case-table (PC+8 = 0x4744c: -1 overview root via SetElementFunc 0x45ce4, 0 ItemMenu_OnMsgOpen 0x58b4c, 1 CharMenu 0x2fabc, 2 KeywordMenu 0x5ae68, 3 MiniMap 0x46fd0, 4 OptMenu 0x46d60, 5 SysMenu 0x46204)', () => {
  // Renumbered with the D1 fix: the old keys parked an overview tab at 0
  // (read off the +4 default slot 0x47448 instead of PC+8) and dropped the
  // sys leaf. Move back = strip taps land one leaf left (faithful D1).
  assert.deepEqual([...ROP2_TAB_KEYS], ['item', 'char', 'keyword', 'map', 'opt', 'sys']);
  assert.equal(ROP2_TAB_COUNT, 6, '_gameMenu[1]=6 written by GameMenu_OnMsgOpen 0x49ff4 in every path (mov r3,#6 @0x4a03c, strb @0x4a040); the overview is OnMsgOpen(-1), not a 7th tab');
});

test('child bindings against the pack manifest: GMENU tabs 1..12, current mark 4, arrows 18/19; CMENU covers 0/1 + cells 2/3/4 + cancel 6; IMG_I 137; GM_T 25 strips', () => {
  assert.equal(ROP2_MENU_BANKS.gmenu, 'i/IMG_GMENU');
  assert.equal(ROP2_MENU_BANKS.cmenu, 'i/IMG_CMENU');
  assert.equal(ROP2_MENU_BANKS.item, 'i/IMG_I');
  assert.equal(ROP2_MENU_BANKS.gmTitle, 'i/IMG_GM_T');
  const gmenu = bank('i/IMG_GMENU');
  assert.equal(gmenu.length, 20);
  for (let i = 1; i <= 12; i += 1) assert.deepEqual({ w: gmenu[i].width, h: gmenu[i].height }, { w: 15, h: 13 }, `GMEM[${i}] 15x13 tab icon`);
  assert.deepEqual({ w: gmenu[18].width, h: gmenu[18].height }, { w: 9, h: 11 }, 'GMEM[18] left arrow');
  assert.deepEqual({ w: gmenu[19].width, h: gmenu[19].height }, { w: 9, h: 11 }, 'GMEM[19] right arrow');
  assert.equal(ROP2_MENU_GEOMETRY.arrows.left.x, 120 - 0x48); // drawLeftRight 0x460f4
  assert.equal(ROP2_MENU_GEOMETRY.arrows.left.y, 3);
  assert.equal(ROP2_MENU_GEOMETRY.arrows.right.x, 120 + 0x42); // 0x46118..0x46124
  assert.equal(ROP2_MENU_GEOMETRY.arrows.right.y, 3);
  const cmenu = bank('i/IMG_CMENU');
  assert.deepEqual({ w: cmenu[0].width, h: cmenu[0].height }, { w: 123, h: 127 });
  assert.deepEqual({ w: cmenu[1].width, h: cmenu[1].height }, { w: 125, h: 119 });
  assert.deepEqual({ w: cmenu[2].width, h: cmenu[2].height }, { w: 19, h: 19 });
  assert.deepEqual({ w: cmenu[3].width, h: cmenu[3].height }, { w: 21, h: 21 });
  assert.deepEqual({ w: cmenu[4].width, h: cmenu[4].height }, { w: 6, h: 7 });
  assert.deepEqual({ w: cmenu[6].width, h: cmenu[6].height }, { w: 18, h: 5 });
  const gm = bank('i/IMG_GM_T');
  assert.equal(gm.length, 25);
  assert.equal(bank('i/IMG_I').length, 137, 'i/IMG_I holds one icon per catalog item (iconIdx)');
});

test('s/SPR_GM_T + s/SPR_M_SUB parse with the RoP2 sprite grammar: 6/11 actions of 15 frames, GM_T actions use the 4-band label strips', () => {
  const payloadOf = (name) => {
    const s = spritesJson.sprites.find((x) => x.name === name);
    assert.ok(s && s.payloadHex, `sprites.json payload ${name}`);
    return Uint8Array.from(s.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
  };
  const gmt = parseSpriteRecord(payloadOf('s/SPR_GM_T'), 's/SPR_GM_T');
  assert.equal(gmt.actions.length, 6, 'one animated title per tab');
  assert.deepEqual(gmt.actions.map((a, i) => getMaxFrame(gmt, i, 0)), [15, 15, 15, 15, 15, 15]);
  const msub = parseSpriteRecord(payloadOf('s/SPR_M_SUB'), 's/SPR_M_SUB');
  assert.equal(msub.actions.length, 11);
  const gmImages = bank('i/IMG_GM_T');
  const used = new Set();
  for (const action of gmt.actions) {
    for (const part of action.dirs[0].cells[0].parts) used.add(part.child);
  }
  for (const child of used) {
    const widths = new Set(gmt.actions.flatMap((a) => a.dirs[0].cells[0].parts.filter((p) => p.child === child).map((p) => gmImages[p.child].width)));
    assert.ok([...widths].every((wv) => wv > 0), `GM_T child ${child} resolves to a label strip`);
  }
});

test('text banks: bank 1 = t/T_GM (GameMenu_LoadRes 0x4a1e0 mov r0,#1), bank 4 = t/T_MAINM (MenuFrame_LoadMenuRes 0x63b64 mov r0,#4)', () => {
  assert.equal(ROP2_TEXT_BANK_TGM, 1);
  assert.equal(ROP2_TEXT_BANK_TMAINM, 4);
  // The leaves previously routed EVERYTHING through T_GM (bank 1); these are
  // the bank-4 strings the leaves now resolve via roP2Text(content, 4, id).
  assert.equal(roP2Text(content, ROP2_TEXT_BANK_TMAINM, 19), '미입수 키워드');
  assert.equal(roP2Text(content, ROP2_TEXT_BANK_TMAINM, 13), '달성도');
  assert.equal(roP2Text(content, ROP2_TEXT_BANK_TMAINM, 21), '/');
  // bank 1 (T_GM) — the empty-slot label, popup verbs, options
  assert.equal(roP2MenuText(content, G.tgm.emptySlot), '빈 슬롯');
  assert.deepEqual([1, 2, 3, 4].map((i) => roP2MenuText(content, i)), ['사용', '조합', '분해', '전달']);
  assert.deepEqual([14, 15, 16, 17].map((i) => roP2MenuText(content, i)), ['게임복귀', '저장하기', '도움말', '게임종료']);
  assert.equal(roP2MenuText(content, G.tgm.lockedKeyword), '[미입수 키워드]');
  // the bank-4 keyword label must NOT resolve through the old bank-1 route
  assert.notEqual(roP2MenuText(content, 19), '미입수 키워드');
});

function emptySnap() {
  return { inventory: [] };
}
function fakeContent() {
  // Partner rows for the S9.2 combine gate: item 7 + item 8 are listed
  // partners through recipe 50 (mix bytes single-sided, U1); item 9 is not.
  const recipes = [
    { id: 50, in0: 7, in1: 8, result0: 9 },
  ];
  return {
    items: [],
    itemById: new Map([
      [7, { id: 7, name: '가', dsc: '', iconIdx: 1, mix: [50] }],
      [8, { id: 8, name: '나', dsc: '', iconIdx: 2, mix: [50] }],
      [9, { id: 9, name: '다', dsc: '', iconIdx: 3, mix: [] }],
    ]),
    recipes,
    recipeById: new Map(recipes.map((r) => [r.id, r])),
    keywords: [],
    charById: new Map(),
    textBanks: content.textBanks,
    roomTitleByMap: new Map([[0, { name: '식당' }]]),
  };
}

test('describeRoP2MenuDraw: closed plan is null; the OVERVIEW (root element, OnMsgOpen(-1)) draws the native op order (GameMenu_Render 0x49918)', () => {
  assert.equal(describeRoP2MenuDraw({ open: false }, emptySnap(), fakeContent()), null);
  const ops = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, emptySnap(), fakeContent());
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds[0], 'backdrop-blend', 'GameMenu_drawBack 0x4807c = DM_FillRectBlendingRGB blend MODE 3 (NOT an alpha fill)');
  assert.equal(kinds[1], 'backdrop-scanlines', 'the 0x480b8..0x480dc white scanline pass follows the blend fill immediately');
  assert.deepEqual(kinds.slice(2, 5), ['backdrop-scanlines2', 'backdrop-sweep', 'backdrop-wave'],
    'then the 2px flicker pass (0x48104..0x48180), the _iSlowLineY bands (0x48184..0x4820c) and the _iWaveLineY lines (0x48210..0x48374) — all BEFORE the covers');
  assert.deepEqual(kinds.slice(5, 7), ['cover', 'cover'], 'covers close drawBack (0x482d0..0x4830c)');
  assert.equal(kinds[7], 'title-motion', 'GameMenu_drawTitleIcon 0x47ad8 draws GM_T title first');
  assert.equal(kinds[8], 'strip');
  assert.ok(!kinds.includes('sub-title'), 'overview has no sub-title (GameMenu_Render 0x49918 calls only drawBack, drawTitleIcon, drawCancel)');
  assert.ok(!kinds.includes('arrow'), 'overview has no top arrows (drawLeftRight has no caller)');
  assert.equal(kinds.filter((k) => k === 'strip-edge').length, 6, 'three edge lines above (0x47b5c) + below (0x47b8c) the strip');
  assert.deepEqual(ops.draws.filter((d) => d.kind === 'tab-icon').map((d) => [d.child, d.x, d.y]), [
    [7, 43, 193], [2, 70, 193], [3, 97, 193], [4, 124, 193], [5, 151, 193], [6, 178, 193],
  ]);
  const mark = ops.draws.find((d) => d.kind === 'tab-mark');
  assert.equal(mark.bank, 'CMENU', 'GameMenu_drawTitleIcon 0x47bd0 loads _cCMImage (CMENU) for the child 4 selection mark');
  assert.deepEqual([mark.child, mark.x, mark.y], [4, 41, 192], 'current-tab mark child 4 at (x-2, CY-8) — drawTitleIcon 0x47d90 `sub r3,r3,#8` off LCD CY (=192, ONE row above the icon at 193; the old pin floated it 8 rows above the icon)');
  assert.deepEqual(kinds.slice(-2), ['cancel-band', 'cancel-label'], 'drawCancel 0x4738c last');
  const title = ops.draws.find((d) => d.kind === 'title-motion');
  assert.deepEqual([title.sprite, title.anchor.x, title.anchor.y], ['GM_T', 120, 200 - 0x18]);
});

test('describeRoP2MenuDraw: leaf pages swap the strip for the top pill (drawUpSel 0x47de0) and route the leaf content', () => {
  for (const [tab, key] of [[0, 'item'], [1, 'char'], [2, 'keyword'], [3, 'map'], [4, 'opt'], [5, 'sys']]) {
    const ops = describeRoP2MenuDraw({ open: true, tab, sel: 0 }, emptySnap(), fakeContent(), { rosterIds: [0, 1] });
    assert.equal(ops.tabKey, key);
    const kinds = ops.draws.map((d) => d.kind);
    assert.ok(kinds.includes('up-pill'));
    assert.ok(!kinds.includes('strip'), 'leaves never repaint the main strip');
    assert.ok(!kinds.includes('up-tab-mark'), 'the leaf pill has NO current-tab mark: drawUpSel 0x47de0..0x47fb8 selects by child alone (0x47f64 moveq #7 / 0x47f68 movne #1); move back = the copied strip mark returns (it floated at y=-7, off-screen)');
    assert.deepEqual(ops.draws.filter((d) => d.kind === 'up-tab-icon').map((d) => [d.child, d.x]), [1, 2, 3, 4, 5, 6].map((c, i) => [i === tab ? c + 6 : c, 45 + 27 * i]),
      'six leaf icons (drawTitleIcon count 6): normal 1+i, selected 7+i at the cursor leaf — move back = the off-by-one icons');
    const sub = ops.draws.find((d) => d.kind === 'sub-title');
    assert.equal(sub.sprite, 'GM_T', 'leaf subtitle = GM_T with action=tab (drawSubMenuTitle 0x46ebc)');
    assert.equal(sub.action, tab);
  }
});

test('describeRoP2MenuDraw: item leaf emits 12 cell-family ops (selected=CMENU[3], rest=round rect), icons centre-anchored, ItemPop list T_GM 1..4', () => {
  const c = fakeContent();
  c.itemById.set(5, { id: 5, name: '망치', dsc: '단단하다', iconIdx: 9 });
  const snap = { inventory: [5, -1] };
  const menu = { open: true, tab: 0, sel: 0, page: 0, popupOpen: true, popupSel: 1, mergeFirst: null };
  const ops = describeRoP2MenuDraw(menu, snap, c);
  const cells = ops.draws.filter((d) => d.kind === 'cell');
  const sel = ops.draws.filter((d) => d.kind === 'cell-sel-art');
  assert.equal(cells.length + sel.length, 12, 'exactly 12 cell-family ops, ONE page (0x5861c stop at 12)');
  assert.deepEqual(sel[0], { kind: 'cell-sel-art', bank: 'CMENU', child: 3, x: 53, y: 129, anchor: 9 }, 'selected slot = CMENU child 3 INSTEAD of the rect (0x584f0 beq 0x58648)');
  assert.equal(cells.find((d) => d.x === 53 && d.y === 129), undefined, 'the selected cell does NOT also draw a round rect');
  assert.deepEqual({ ...cells.find((d) => d.x === 77) }, { kind: 'cell', x: 77, y: 129, size: 21, radius: 2, rgb: '#1e2217', alphaPct: 100 }, 'cell PERCENT 0x64=100 (0x58514), NOT 0x64/255=39%');
  const icon = ops.draws.find((d) => d.kind === 'slot-icon' && d.bank === 'I');
  assert.deepEqual([icon.child, icon.cx, icon.cy, icon.anchor], [9, 63, 139, 0x12], 'icon = IMG_I[9] centred at cell+10,+10 anchor 0x12 (0x58548)');
  assert.equal(icon.alphaPct, 100, 'selected slot icon PERCENT 0x64 (0x58668, DM_change255Alpha converts)');
  const empty = ops.draws.find((d) => d.kind === 'slot-icon' && d.bank === 'GMEM');
  assert.deepEqual([empty.child, empty.cx, empty.cy, empty.anchor], [0, 53 + 24 + 10, 139, 0x12], 'empty slot draws the GMEM[0] dot at the SAME centre (0x579c0)');
  assert.equal(empty.alphaPct, 50, 'unselected icon PERCENT 0x32 (0x58524)');
  const labels = ops.draws.filter((d) => d.kind === 'popup-label');
  assert.deepEqual(labels.map((l) => l.text), ['사용', '조합', '분해', '전달']);
  assert.deepEqual(labels.map((l) => [l.x, l.y]), [[63, 263], [92, 263], [121, 263], [150, 263]],
    'the action band is HORIZONTAL: left-anchored at elem.x + 29i, y = elem.y + 6 (0x57554/0x575b0) — the old vertical stack painted the labels down the dsc box');
  assert.deepEqual(ops.draws.filter((d) => d.kind === 'popup-cursor').map((c) => [c.x, c.y, c.w, c.h]), [[92 - 2, 260, 26, 16]],
    'selected cursor 26x16 at (elem.x-2 + 29i, elem.y+3) (0x5762c..0x57670)');
  assert.ok(labels[0].color === '#6e6e6e' && labels[1].color === '#ffffff', 'selected white, others #6e6e6e (0x5755c/0x5762c)');
  assert.equal(ops.draws.find((d) => d.kind === 'name-plate').text, '망치');
  assert.equal(ops.draws.find((d) => d.kind === 'dsc-box').y, 346);
  const disabled = describeRoP2MenuDraw({ ...menu, transferDisabled: true, popupSel: 3 }, snap, c);
  // drawItemPopup @0x5754c tests `i == 3` FIRST and, while
  // _itemPopupEnable[3] == -2 (@0x575d4 cmn #2), paints 0x2f2f2f with no
  // cursor box (@0x575e0) — the selection colour never reaches the dead
  // column (the old pin painted it white, a non-native branch order).
  assert.equal(disabled.draws.filter((d) => d.kind === 'popup-label')[3].color, '#2f2f2f');
  assert.equal(disabled.draws.filter((d) => d.kind === 'popup-cursor').length, 0);
});

test('painter records native anchors (covers anchor 0x24 → (115,281); cancel label → (212,390))', () => {
  const gmenu = bank('i/IMG_GMENU').map((img) => ({ width: img.width, height: img.height }));
  const cmenu = bank('i/IMG_CMENU').map((img) => ({ width: img.width, height: img.height }));
  const assets = {
    banks: { GMEM: gmenu, CMENU: cmenu, I: [], GM_T_IMAGES: [] },
    sprites: {},
    spriteImages: { GM_T: [], M_SUB: [] },
    font: { font: {}, layout: () => ({ pages: [{ lines: [] }] }), drawPage: () => 1 },
  };
  const ops = describeRoP2MenuDraw({ open: true, overview: true, tab: 0 }, emptySnap(), fakeContent());
  const calls = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, fill() {}, rect() {}, fillRect() {},
    drawImage(img, x, y) { calls.push([img, x, y]); },
    set fillStyle(v) { this._f = v; }, get fillStyle() { return this._f; },
    set globalAlpha(v) {}, set strokeStyle(v) {},
  };
  const audit = paintRoP2Menu(ctx, ops, assets);
  assert.deepEqual(audit.covers, [{ child: 0, x: 0, y: 0 }, { child: 1, x: 115, y: 281 }]);
  assert.deepEqual([audit.cancel.label.child, audit.cancel.label.x, audit.cancel.label.y, audit.cancel.label.w, audit.cancel.label.h], [6, 212, 390, 18, 5]);
  assert.deepEqual(audit.tabs.map((t) => [t.child, t.x, t.y]), [
    [7, 43, 193], [2, 70, 193], [3, 97, 193], [4, 124, 193], [5, 151, 193], [6, 178, 193],
  ]);
});

test('painter paints the GM_T title effect parts (sprite cells are DM_DrawEffect mode 0x10 records)', () => {
  const gmt = parseSpriteRecord(Uint8Array.from(spritesJson.sprites.find((x) => x.name === 's/SPR_GM_T').payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_GM_T');
  // .px surfaces: the wide parts run the shared canvas-free 565 rasterizer
  // (paintWidePartOp), the same convention as the title/menu-depth lanes.
  const gmImages = bank('i/IMG_GM_T').map((img) => ({ width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) }));
  const assets = {
    banks: { GMEM: [], CMENU: [{ width: 123, height: 127 }, { width: 125, height: 119 }, { width: 19, height: 19 }, { width: 21, height: 21 }, { width: 6, height: 7 }, {}, { width: 18, height: 5 }], I: [] },
    sprites: { GM_T: gmt, M_SUB: gmt },
    spriteImages: { GM_T: gmImages, M_SUB: gmImages },
    font: { font: {}, layout: () => ({ pages: [{ lines: [] }] }), drawPage: () => 1 },
    tick: 0,
  };
  const ops = describeRoP2MenuDraw({ open: true, overview: true, tab: 0 }, emptySnap(), fakeContent());
  let drawn = 0;
  let rasterized = 0;
  const ctx = {
    save() {}, restore() {}, beginPath() {}, fill() {}, rect() {}, fillRect() {}, translate() {}, scale() {},
    get canvas() { return { width: 240, height: 400 }; }, // the rasterizer clips to ctx.canvas (the live LCD)
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData(d, x, y) { rasterized += 1; assert.ok(x >= 0 && x <= 240 && y >= 0 && y <= 400, `wide part raster inside LCD: ${x},${y}`); },
    drawImage(img, x, y) {
      drawn += 1;
      assert.ok(x >= 0 && x <= 240 && y >= 0 && y <= 400, `title part inside LCD: ${x},${y}`);
    },
    set fillStyle(v) {}, set globalAlpha(v) {},
  };
  const audit = paintRoP2Menu(ctx, ops, assets);
  assert.ok(audit.title && audit.title.parts >= 4, 'GM_T main title draws its 4 label bands');
  assert.equal(audit.subTitle, null, 'GameMenu_Render 0x49918 overview has no M_SUB subtitle');
  assert.equal(audit.title.cell, 0);
  assert.ok(drawn + rasterized >= 4, `title parts paint (drawn=${drawn} rasterized=${rasterized})`);

  const leafOps = describeRoP2MenuDraw({ open: true, tab: 0, sel: 0 }, emptySnap(), fakeContent(), { rosterIds: [0, 1] });
  const leafAudit = paintRoP2Menu(ctx, leafOps, assets);
  assert.ok(leafAudit.subTitle && leafAudit.subTitle.parts >= 1, 'leaf subtitle row draws (drawSubMenuTitle 0x46e28)');
});

test('validateRoP2MenuAssets fails closed on missing banks / sizes (never a DOM fallback)', () => {
  const okAssets = {
    banks: {
      GMEM: Array.from({ length: 20 }, (_x, i) => ({ width: i === 0 ? 5 : (i >= 1 && i <= 12 ? 15 : (i >= 18 ? 9 : 25)), height: i >= 18 ? 11 : (i >= 13 && i <= 17 ? 5 : (i === 0 ? 5 : 13)) })),
      CMENU: [{ width: 123, height: 127 }, { width: 125, height: 119 }, { width: 19, height: 19 }, { width: 21, height: 21 }, { width: 6, height: 7 }, {}, { width: 18, height: 5 }],
      I: [{ width: 13, height: 17 }],
    },
    sprites: { GM_T: {}, M_SUB: {} },
    spriteImages: { GM_T: [{ width: 32, height: 3 }] },
    font: { font: {}, layout: () => ({ pages: [{}] }), drawPage: () => 0 },
  };
  const ops = describeRoP2MenuDraw({ open: true, overview: true, tab: 0 }, emptySnap(), fakeContent());
  assert.equal(validateRoP2MenuAssets(ops, okAssets), true);
  assert.throws(() => validateRoP2MenuAssets(ops, { ...okAssets, banks: { ...okAssets.banks, CMENU: [] } }), /rop2 native menu art unavailable/);
  assert.throws(() => validateRoP2MenuAssets(ops, { ...okAssets, sprites: {} }), /s\/SPR_GM_T/);
});

test('owner: opens on the overview root, root cursor wraps mod 6 without installing, OK installs, cancel chain leaf→overview→close', () => {
  const hostSnap = { inventory: [] };
  const m = createRoP2NativeMenu({ getSnapshot: () => hostSnap, getRoster: () => [0, 1, 2], getContent: () => fakeContent() });
  assert.equal(m.isOpen(), false);
  const epoch = m.open();
  assert.equal(m.isOpen(), true);
  assert.equal(m.snapshot().overview, true, 'MENU opens the root (OnMsgOpen(-1): mvn r0,#0 @0x3d45c/@0x45048)');
  assert.equal(m.snapshot().tab, 0, 'root holds elem[0]=0 (@0x4a080)');
  m.key('right');
  assert.equal(m.snapshot().tab, 1, 'root right steps the strip cursor (GameMenu_LeftRight = keyLeftRight 0x612f4)');
  assert.equal(m.snapshot().overview, true, 'the cursor move does NOT install a leaf');
  m.key('left');
  m.key('left');
  assert.equal(m.snapshot().tab, 5, 'root cursor wraps mod 6 (shiftCurSel3 0x6126c)');
  assert.deepEqual(m.confirm(), { type: 'enter-tab', tab: 5 }, 'OK on the root tails GameMenu_select(elem[0]) @0x49fbc');
  assert.equal(m.snapshot().overview, false);
  m.cancel();
  assert.equal(m.snapshot().overview, true, 'leaf CLR re-installs the root (GameMenu_SetElementFunc); elem[0] stands');
  assert.equal(m.isOpen(), true);
  m.cancel();
  assert.equal(m.isOpen(), false, 'root CLR closes (GameMenu_Close 0x49940 via KeyPressed -16 @0x49fd0)');
  assert.notEqual(m.open(), epoch, 'epoch bumps on open/close (queue staleness guard)');
});

test('owner: single taps — strip moves the cursor then the equal re-tap installs, slot re-tap opens the popup, popup COLUMN taps pick rows, band closes', () => withStrictOriginalRoP2(() => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [7, 8, -1, -1] }),
    getRoster: () => [0, 1],
    getContent: () => fakeContent(),
  });
  m.open();
  let res = m.touch(39 + 27 * 1 + 11, 200);
  assert.equal(res.verdict, 'strip-tab-move', 'SelectTouchMenuList @0x61bfc unequal branch: cursor move only');
  assert.equal(res.tab, 1, 'zone 1 = leaf 1 = char (S8 — zone i selects leaf i)');
  assert.equal(m.snapshot().overview, true, 'a cursor move never installs the leaf');
  res = m.touch(39 + 27 * 1 + 11, 200);
  assert.equal(res.verdict, 'strip-tab');
  assert.equal(res.tab, 1, 'the EQUAL second tap injects key -5 = GameMenu_select(1)');
  assert.equal(m.snapshot().overview, false);
  assert.equal(m.snapshot().installed, 1);
  // The strip only exists on the root: once a leaf is installed, tabs move
  // through the top pill (selectUpSel 0x47110) — and the LEAF installs the
  // tapped zone at once (CharMenu_checkTouchPoint @0x2f6bc-0x2f6ec `strb
  // r5,[_gameMenu]; bl GameMenu_select`; no SelectTouchMenuList two-step).
  res = m.touch(41 + 27 * 1 + 11, 12);
  assert.equal(res.verdict, 'consume', 'the leaf\'s own zone does nothing (@0x2f6d4 cmp #1)');
  res = m.touch(41 + 27 * 2 + 11, 12);
  assert.equal(res.verdict, 'tab');
  assert.equal(res.tab, 2, 'ONE tap installs leaf 2 = keyword');
  assert.equal(m.snapshot().installed, 2);
  m.selectTab(0);
  // MenuFrame_ProcessTouchTable @0x61ac0: a tap on the CURSOR cell posts OK
  // (nBASE_KeyPressed(-5) @0x61adc) — ItemMenu_init homed the cursor on
  // slot 0 (@0x58870), so the first tap on it opens the ItemPop
  // (existItem @0x57da8). A tap on another cell only moves the cursor.
  res = m.touch(65 + 24, 141);
  assert.equal(res.verdict, 'slot');
  assert.equal(m.snapshot().popupOpen, false, 'a new cell: cursor move only (@0x61ac8 strbne)');
  res = m.touch(65, 141);
  assert.equal(m.snapshot().sel, 0);
  res = m.touch(65, 141);
  assert.equal(res.verdict, 'slot');
  assert.equal(m.snapshot().popupOpen, true, 'the tap on the cursor cell = OK = ItemPop opens');
  res = m.touch(63 + 29 * 2 + 10, 268);
  assert.equal(m.snapshot().popupSel, 2, 'disassemble COLUMN picked (S4 — (63+29i, 260, 26, 16))');
  assert.equal(m.snapshot().popupOpen, true, 'a column tap only moves the cursor; select needs OK/second tap');
  res = m.touch(63 + 29 * 2 + 10, 268);
  // Item 7 has no DI_4 row: processItemDisAsm @0x57f24 → state 4, the
  // 분해가 불가능 band; the next tap anywhere closes it (@0x57b28 -5).
  assert.deepEqual(res.intent, { type: 'disassemble-refused', slot: 0, initUseData: true });
  assert.equal(m.snapshot().popupOpen, false);
  assert.equal(m.snapshot().itemState, 4);
  res = m.touch(120, 300);
  assert.equal(m.snapshot().itemState, 0, 'band closed by a tap (ItemPop_close @0x572c8)');
  res = m.touch(120, 395);
  assert.equal(res.verdict, 'cancel');
  assert.equal(res.intent.type, 'to-overview');
  assert.equal(m.snapshot().overview, true, 'leaf cancel re-installs the root (elem[0] stands)');
  m.touch(120, 395);
  assert.equal(m.isOpen(), false);
}));

test('owner: the merge pick — a non-partner confirm is the processItemMerge FAILURE (state 3, 조합에 실패 band), the partner fires the native bag verb', () => {
  const inv = [7, 8, 9];
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: inv }),
    getRoster: () => [0],
    getContent: () => fakeContent(),
  });
  m.open(0);
  const opened = m.confirm();
  assert.equal(opened.type, 'open-popup', 'ONE OK on an occupied cursor slot opens the ItemPop (existItem @0x57da8)');
  m.state.popupSel = 1;
  const arm = m.confirm();
  assert.equal(arm.type, 'combine-arm');
  assert.equal(m.snapshot().mergeFirst, 0);
  // Slot 2 (item 9) is NOT a listed partner of item 7. ItemPop_keyPressed_
  // SelectMerger refuses only the HELD slot (@0x581b0 isSelectedMergeItem);
  // anything else runs processItemMerge @0x57f4c, whose table miss is
  // setState(3) @0x57fa4 — the failure band, never a silent caret move.
  m.touch(65 + 24 * 2, 141);
  assert.equal(m.snapshot().sel, 2, 'the caret moved to the tapped slot');
  const miss = m.confirm();
  assert.equal(miss, null, 'no bag verb');
  assert.equal(m.snapshot().itemState, 3, 'state 3 = T_GM[7] band (@0x58828)');
  assert.equal(m.snapshot().mergeFirst, null, 'the merge pick is over');
  m.confirm(); // any key closes the band (@0x58ac0 ItemPop_close): cursor back on the held slot
  assert.equal(m.snapshot().sel, 0);
  // Re-arm and pick the listed partner (recipe 50).
  m.confirm();
  m.state.popupSel = 1;
  m.confirm();
  m.touch(65 + 24, 141);
  assert.equal(m.snapshot().sel, 1);
  const hit = m.confirm();
  assert.equal(hit.type, 'combine');
  assert.deepEqual([hit.held, hit.partner, hit.results], [0, 1, [9, -1]]);
  assert.deepEqual(hit.bag.slice(0, 3), [9, 9, -1], 'Item_removeItem(1), (0) shift the spare 9 down, then Item_insertItem(9) fills the first hole (@0x5804c/@0x58064/@0x5807c)');
});

test('owner: the ItemPop merge row arms the pick; the partner tap fires (ItemPop_setMergedItem 0x57300 path)', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [7, 8] }),
    getRoster: () => [0],
    getContent: () => fakeContent(),
  });
  m.open(0);
  const opened = m.confirm();
  assert.equal(opened.type, 'open-popup', 'ItemMenu_keyPressed_SelectItem OK @0x57da8 opens at once (the old two-OK gate was port-only)');
  assert.equal(m.snapshot().popupOpen, true);
  m.state.popupSel = 1;
  const arm = m.confirm();
  assert.equal(arm.type, 'combine-arm');
  assert.equal(m.snapshot().mergeFirst, 0);
  assert.equal(m.snapshot().popupOpen, false);
  m.touch(65 + 24, 141);
  assert.equal(m.snapshot().sel, 1);
  const second = m.confirm();
  assert.equal(second.type, 'combine');
  assert.deepEqual([second.held, second.partner], [0, 1]);
});

test('owner: transfer enters the char picker and the pick carries the source slot (ItemPop_select case 3 → CharSelMenu_OnMsgOpen 0x2fef8)', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [7, 8] }),
    getRoster: () => [1, 2],
    getContent: () => fakeContent(),
  });
  m.open(0);
  m.confirm();
  m.state.popupSel = 3;
  const enter = m.confirm();
  assert.equal(enter.type, 'enter-transfer-char');
  // The picker is CharSelMenu over _charMenu: CharMenu_Render draws the list
  // (installed 1) while _gameMenu[0] — the pill cursor / subtitle action —
  // stays on the item leaf (CharSelMenu_OnMsgOpen writes no _gameMenu byte).
  assert.equal(m.snapshot().installed, 1, 'the picker shows the char list (elem 1)');
  assert.equal(m.snapshot().tab, 0);
  m.state.sel = 1;
  const pick = m.confirm();
  assert.deepEqual(pick, { type: 'transfer-char', charId: 2, slot: 0, itemType: 7 });
});

test('resolveRoP2MenuAction maps intents to the EXISTING verbs with close semantics', () => {
  assert.deepEqual(resolveRoP2MenuAction({ type: 'use', slot: 3 }), { op: 'facade', facade: 'selectUseSlot', args: [3], closeMenu: true });
  assert.deepEqual(resolveRoP2MenuAction({ type: 'combine', held: 0, partner: 1 }), { op: 'facade', facade: 'combineSlots', args: [0, 1] },
    'U9: ItemPop_setMergedItem @0x57300 emits no notify tail, so the menu layer carries no merge notice (the old noticeText is dropped); move back = an unnative merge notice');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'disassemble', slot: 2 }), { op: 'facade', facade: 'disassembleSlot', args: [2] });
  const transfer = resolveRoP2MenuAction({ type: 'transfer-char', charId: 2, slot: 0 });
  assert.equal(transfer.facade, 'transferItem');
  assert.deepEqual(transfer.args, [0, 2]);
  assert.equal(transfer.closeMenu, true);
  assert.deepEqual(resolveRoP2MenuAction({ type: 'opt-row', row: 'save' }), { op: 'facade', facade: 'saveProfile' });
  assert.equal(resolveRoP2MenuAction({ type: 'opt-row', row: 'help' }).op, 'facade');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'keyword-view', cat: 1, index: 4 }), { op: 'facade', facade: 'keywordView', args: [1, 4] });
  assert.deepEqual(resolveRoP2MenuAction({ type: 'open-char-info', charId: 2 }), { op: 'sync' });
  assert.deepEqual(resolveRoP2MenuAction({ type: 'open-keyword-dsc', kwId: 7, cat: 1 }), { op: 'sync', markKeywordRead: 7 });
  assert.equal(resolveRoP2MenuAction(null).op, 'none');
  assert.equal(resolveRoP2MenuAction({ type: 'ack-notice' }).op, 'sync');
});

test('menuQueueEntryValid keeps only the live menu owner', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => [], getContent: () => fakeContent() });
  const epoch = m.open(0);
  const session = {};
  const snap = m.snapshot();
  assert.equal(menuQueueEntryValid({ menuOwned: true, session, epoch, rev: snap.rev }, session, epoch, snap.rev), true);
  assert.equal(menuQueueEntryValid({ menuOwned: true, session, epoch, rev: snap.rev }, session, epoch + 1, snap.rev), false);
  assert.equal(menuQueueEntryValid({ menuOwned: true, session, epoch, rev: snap.rev }, session, epoch, snap.rev + 1), false);
  assert.equal(menuQueueEntryValid(null, session, 0, 0), true);
  assert.equal(menuQueueEntryValid({ menuOwned: false, session, epoch: 9, rev: 9 }, session, epoch, snap.rev), true);
});

test('hfWidth uses the real RoP2 native advance + initial 1 unit per HF_GetWidth @0x524dc / HF_GetWidth2 @0x523cc (Korean 11, ASCII 6)', () => {
  // S06-V02: HF_GetWidth2 @0x523cc starts with width 1 (@0x523fc), then adds
  // glyph advances (Korean 11, ASCII 6) for displayed glyphs, returning 0 if empty.
  assert.equal(hfWidth('아이템'), 34);
  assert.equal(hfWidth('OK'), 13);
  assert.equal(hfWidth(''), 0);
  assert.equal(hfWidth('|도움말&'), 34, 'escapes consume no width');
  assert.equal(hfAnchorX(120, '|도움말&', 1), 103, 'HelpMenu header centered at 103 per 0x55f78-0x55f88');
  assert.notEqual(hfWidth('아이템'), 48, 'the old 16px/char estimate is gone');
});

test('band ownership: while the menu owns the frame the idle MENU/CLR label and quick-row icons are ABSENT (single-owner dispatch)', () => {
  // Native proof: MainFrame_Render 0x5b80c tail-calls ONE element Render slot
  // (GOT 0x968); the band painters (drawUIBack 0x44424 quick kind1 + fill
  // kind2 + MENU 0x444c4, drawGameBotUI 0x44bb0, drawQuickIcon 0x44324) are
  // ONLY called from GameFrame_Render 0x45850 — never from any menu Render.
  // GameMenu_Close 0x49940 re-arms GameFrame at 0x4997c -> 0x432f4.
  const roomAudit = {
    owner: 'idle',
    fill: { x: 0, y: 391, w: 240, h: 9 },
    icons: [{ child: 0, x: 54, y: 374, w: 15, h: 13 }],
    menuLabel: { child: 12, x: 202, y: 392, w: 36, h: 7 },
  };
  const menu = roP2MenuBandAudit(true, roomAudit);
  assert.equal(menu.owner, 'menu');
  assert.ok(!('menuLabel' in menu), 'the idle HUD MENU/CLR label op is NOT part of the menu-open band audit');
  assert.ok(!('icons' in menu), 'the quick-row children 0..4 are NOT part of the menu-open band audit');
  assert.ok(!('skipLabel' in menu));
  assert.ok(!('fill' in menu), 'the band fill comes from GameMenu_drawCancel 0x4738c, not GameFrame_drawUIBack');
  assert.deepEqual(menu.band, { x: 0, y: 391, w: 240, h: 9 }); // drawCancel 0x473ac..0x473d4
  assert.deepEqual(menu.cancelLabel, { child: 6, x: 212, y: 390, w: 18, h: 5 }); // 0x473d8..0x473fc anchor 0x24
  assert.equal(roP2MenuBandAudit(false, roomAudit), roomAudit, 'closed menu: the GameFrame band owner is restored (GameFrame_SetElementFunc 0x432f4)');
  assert.equal(roP2MenuBandAudit(false, null), null);
});

test('every menu-owned paint has EXACTLY ONE band fill + ONE band label, and the erase covers the full idle footprint', () => {
  for (const tab of [0, 1, 2, 3, 4, 5]) {
    for (const menu of [
      { open: true, tab, sel: 0, overview: tab === 0 },
      { open: true, tab, sel: 1, popupOpen: true, popupSel: 0 },
      { open: true, tab, sel: 0, notice: { text: '테스트' } },
    ]) {
      const ops = describeRoP2MenuDraw(menu, { inventory: [5, 7] }, fakeContent2(), { rosterIds: [0, 1] });
      const kinds = ops.draws.map((d) => d.kind);
      assert.equal(kinds.filter((k) => k === 'cancel-band').length, 1, `tab ${tab}: one band fill`);
      assert.equal(kinds.filter((k) => k === 'cancel-label').length, 1, `tab ${tab}: one band label`);
      assert.ok(!kinds.some((k) => k !== 'cancel-label' && /hud|idle|quick|menu-label/i.test(k)), `tab ${tab}: no HUD band ops`);
      const tail = kinds.slice(-2);
      assert.deepEqual(tail, ['cancel-band', 'cancel-label'], `tab ${tab}: the cancel band is painted last (GameMenu_Render 0x49924)`);
    }
  }
  function fakeContent2() {
    return {
      items: [], itemById: new Map([[5, { name: 'a', dsc: 'b', iconIdx: 1 }], [7, { name: 'c', dsc: 'd', iconIdx: 2 }]]),
      keywords: [], charById: new Map(), textBanks: content.textBanks, roomTitleByMap: new Map([[0, { name: '식당' }]]),
    };
  }
  // The erase strip must cover every idle footprint: quick backings/icons from
  // y=372 (ROP2_HUD quickRow), the MENU label to y=399 (202,392,36,7), and
  // the fill 391..400 (GameFrame_drawUIBack 0x444a0/0x444c4 / drawQuickIcon
  // 0x443f4) — and must stop at the viewport floor (350) so the room stays.
  const e = ROP2_MENU_BOTTOM.eraseBottom;
  assert.deepEqual(e, { x: 0, y: 350, w: 240, h: 50 }); // ROP2_HUD_LETTERBOX_BANDS[1]
  assert.ok(e.y <= 372 && e.y + e.h >= 400, 'erase covers quick row + label + fill entirely');
  assert.ok(e.y >= 52 + 296, 'erase stays below the room viewport (boot VIEWPORT_Y+H = 348)');
});
});

// --- tests/rop2-minigame-contract.test.js ---
await __suiteDescribe("rop2-minigame-contract", async () => {
/** RoP2 minigame CONTRACT pin — `src/game/rop2/minigames/contract.js` is the
 *  frozen surface rop2-vm-core and rop2-host-integration code against. Every
 *  value pinned here is cited to a native address in libroomofprey2.arm32
 *  (spec-port: .analysis/rop2/spec-port/minigame.md). If a name or number
 *  changes, this test must change WITH the spec, never with an implementation.
 */


test('KEY — virtual key model (KeyProc @0x67f98, EventMgr _iKeyCode @0xa16b0)', () => {
  assert.deepEqual({ ...KEY }, {
    UP: -1, DOWN: -2, LEFT: -3, RIGHT: -4, OK: -5, CLR: -16,
    STAR: 0x2a, HASH: 0x23,
    D0: 0x30, D1: 0x31, D2: 0x32, D3: 0x33, D4: 0x34, D5: 0x35, D6: 0x36, D7: 0x37, D8: 0x38, D9: 0x39,
  });
  assert.equal(NOKEY, 0xFFFFD8F1 | 0); // @0x67fa4 mvn #0x2700 / sub #0xe
});

test('popup gate accepts ONLY −5 / 0x35 / −16 (0x68098+0x68118 / 0x680e8+0x68124)', () => {
  for (const k of [-5, 0x35, -16]) assert.equal(isGateKey(k), true, `gate key ${k}`);
  // the README's 'any key' / '2'-alias claims and every other key are consumed:
  for (const k of [-1, -2, -3, -4, 0x32, 0x38, 0x34, 0x36, 0x30, 0x39, 0x2a, 0x23, 0x0d, 0]) {
    assert.equal(isGateKey(k), false, `non-gate ${k}`);
  }
});

test('POPUP ↔ native ctx[+4] bytes (SetPop @0x65bbc; 0x68098 branches)', () => {
  assert.deepEqual({ ...POPUP_VALUE }, { play: -1, intro: 0, success: 1, failure: 2 });
  assert.equal(SFX_RESULT, 'snd/S_EFF_00'); // SetPop(1|2) → SM_PlayEff(0,0) @0x65c28/0x7156c
});

test('SUC/FAIL switch tables + exit semantics (0x8642c / 0x86438 / ExitMiniGame @0x67ee8)', () => {
  assert.deepEqual([...SUC_SWITCH], [51, 52, 53, 54, 55, 57, 58, 60, 61, 63]);
  assert.deepEqual([...FAIL_SWITCH], [0xFF, 0xFF, 0xFF, 0xFF, 56, 0xFF, 59, 0xFF, 62, 64]);
  // r0≠0 → SUC unconditionally
  for (let slot = 0; slot < 10; slot += 1) {
    assert.deepEqual(exitSwitch(slot, true), { bit: SUC_SWITCH[slot], set: true });
  }
  // r0==0 → FAIL unless 0xFF (skipped at 0x67f0c cmn r0,#1 / beq 0x67f24)
  assert.deepEqual(exitSwitch(4, false), { bit: 56, set: true });
  assert.deepEqual(exitSwitch(7, false), { bit: null, set: false }); // puzzle CLR is FAILURE with 0xFF — 'return' does not exist
  assert.deepEqual(exitSwitch(1, false), { bit: null, set: false });
  assert.throws(() => exitSwitch(10, true), RangeError);
  assert.deepEqual([...OUTCOME], ['success', 'failure']); // no 'return', no 'timeout'
});

test('step()/input shapes frozen (STEP_RESULT_FIELDS, normalizeInput)', () => {
  assert.deepEqual([...STEP_RESULT_FIELDS], ['state', 'done', 'success']);
  assert.deepEqual([...INPUT_EVENT_TYPES], ['key', 'tick']);
  assert.deepEqual(normalizeInput(-5), { type: 'key', key: -5 });
  assert.deepEqual(normalizeInput({ type: 'key', key: 0x31 }), { type: 'key', key: 0x31 });
  assert.deepEqual(normalizeInput({ nowMs: 16 }), { type: 'tick', nowMs: 16, frames: 1 });
  assert.deepEqual(normalizeInput({ type: 'tick', nowMs: 16, frames: 3 }), { type: 'tick', nowMs: 16, frames: 3 });
  assert.equal(normalizeInput(undefined), null); // NOKEY — consumed, no effect
  assert.equal(normalizeInput({}), null);
});

test('family interface + state envelope fields', () => {
  assert.deepEqual([...FAMILY_METHODS], ['create', 'stepPlay', 'render', 'dispose']);
  assert.deepEqual([...STATE_FIELDS], ['slot', 'family', 'popup', 'done', 'success', 'timer', 'sfx', 'exit', 'nowMs']);
  assert.deepEqual(Object.keys(CREATE_CTX_FIELDS).sort(), ['answer', 'nowMs', 'rng', 'slot', 'tiles']);
  const st = { family: 'Ana', digits: [1, 2, 3, 4], answer: [1, 2, 3, 4], popup: 'play' };
  const c = cloneState(st);
  c.digits[0] = 9;
  assert.equal(st.digits[0], 1); // clone is real
  // Timing keeps the native calloc(0x64) byte block (`mem`) plus derived snapshots
  assert.deepEqual(FAMILY_ARRAY_FIELDS.Timing, ['mem', 'command', 'flags', 'frames']);
});

test('answer store (generated ONCE at setSwitchEvent(50) @0x41c90 — never at launch)', () => {
  assert.deepEqual([...ANSWER_FIELDS.ana.staticValue], [1, 2, 3, 4]); // _iAnalogKey_1 @0x8d4c0
  assert.deepEqual([...ANSWER_FIELDS.digi.staticValue], [9, 6, 1]);   // _iDigitKey_1 @0x8d4c8
  assert.equal(ANSWER_FIELDS.ana.store, 'analogKey0');
  assert.equal(ANSWER_FIELDS.digi.store, 'digitKey0');
});

test('ctx timer model: durations cited to Initialize branches; set() leaves it PAUSED (0x64d54)', () => {
  // 0x67bd0 `cmp r2,#0x04000000` / 0x67bd4 `beq 0x67c40`: slot 4 → 0x61A8
  // (0x67c48+0x67c50), slot 8 → 0x9C40 (0x67be0+0x67be8); 6 → 0x2710 @0x67c80,
  // 9 → 0x4E20 @0x67a98 (audit P2-TIMING-VARIANT).
  assert.deepEqual({ ...TIMER_DURATION_MS }, { 4: 25000, 6: 10000, 8: 40000, 9: 20000 });
  assert.deepEqual([...TIMED_SLOTS], [4, 6, 8, 9]); // intro-close TimerPause(0) set @0x680a4
});

test('screen metrics + frame order (MiniGame_Render @0x68620)', () => {
  assert.deepEqual({ ...MINIGAME_SCREEN }, { W: 240, H: 400, DEFAULT_OX: 120, DEFAULT_OY: 200 }); // _lcdG +0x4c/+0x4e; DM_Init 0x37e6c/0x37e64
  // DM_FillRectAlphaRGB @0x33d14 is a PERCENT (x255/100, no clamp — proven
  // 0x33d64..0x33de0); the native 0x50 @0x686e0 is 80 percent → 0.80 opaque.
  assert.equal(WASH_ALPHA_PCT, 0x50); // 80, the percent value
  assert.equal(assertAlphaPct(WASH_ALPHA_PCT), 0.8); // the effective canvas fraction
  assert.notEqual(assertAlphaPct(WASH_ALPHA_PCT), 0x50 / 0xff); // catches the OLD /0xff (31%) reading
  assert.throws(() => assertAlphaPct(0xff), RangeError); // a BYTE in the percent slot is the scramble bug
  assert.equal(DRAW_FLAG_0x12, 0x12);    // 0x68678 — DrawImage flag, not alpha
  assert.deepEqual([...RENDER_ORDER], ['black-fill', 'room-backdrop', 'wash-0x50', 'hud', 'imb-backdrop', 'slot-content', 'popup-or-timer']);
});

test('LoadRes art tables (0x68810; "%s%02d"@0x85e20)', () => {
  assert.deepEqual([...SLOT_BG_INDEX], [0, 0, 2, 2, 4, 5, 6, 7, 4, 6]); // bg table 0x68854
  assert.deepEqual([...STATE_CALLOC], [76, 76, 7, 7, 100, 0, 20, 19, 100, 20]); // state table 0x68938
  assert.equal(bgRecord(4), 'i/IMG_MINI_04');
  assert.equal(bgRecord(9), 'i/IMG_MINI_06');
  assert.equal(imbRecord(-1), null);
  assert.equal(imbRecord(1), 'imb/IMG_MB_01');
  assert.equal(roomBackRecord(5), 'mt/IMG_M_05');
  // family extras — the INVERTED balance bindings settled vs spec-minigames:
  assert.equal(SLOT_ART[6].extras.timerStrip, 'i/IMG_STIMER'); // countdown = STIMER, not IMG_MINI_06_T
  assert.equal(SLOT_ART[6].extras.gbm, 'i/IMG_MINI_06_T');     // 06_T = the two 40×24 BUTTONS
  assert.equal(SLOT_ART[4].extras.timerStrip, 'i/IMG_STIMER');
  assert.equal(SLOT_ART[4].extras.gbm, 'i/IMG_MINI_04_T');     // 04_T = the 12-cell keypad
  assert.equal(SLOT_ART[5].extras.timerStrip, undefined);      // clock: no state, no timer
});

test('ART_CHILD_SIZES — numeric-only dims from manifest (NEVER open the rasters)', () => {
  const dims = (n) => ART_CHILD_SIZES[n].map(([w, h]) => `${w}x${h}`);
  assert.deepEqual(dims('i/IMG_MINI_00'), ['7x12', '100x12', '7x12']);
  assert.deepEqual(dims('i/IMG_MINI_02').slice(4), ['20x11', '25x14', '108x16']); // CLR / OK / digit strip
  assert.deepEqual(dims('i/IMG_MINI_04_T'), Array(12).fill('29x27')); // zones are 29 WIDE × 27 HIGH
  assert.deepEqual(dims('i/IMG_MINI_06'), ['7x7', '204x12']);         // cursor + track (the balance CURSOR is this)
  assert.deepEqual(dims('i/IMG_MINI_06_T'), ['40x24', '40x24']);      // the two arrow buttons
  assert.deepEqual(dims('i/IMG_MINI_07'), Array(16).fill('34x34'));
  assert.deepEqual(dims('i/IMG_STIMER'), ['77x9']);
  for (const name of ['imb/IMG_MB_00', 'imb/IMG_MB_01', 'imb/IMG_MB_03', 'imb/IMG_MB_05']) {
    assert.deepEqual(dims(name), ['174x206']); // only these four imbs exist (op20 backIdx 0/1/3/5)
  }
  assert.equal(ART_CHILD_SIZES['i/IMG_MINI_04_0'].length, 17); // sprite atlas frame count
});

test('RESOLVED geometry (spec-port/_resolved-unknowns.md §minigame-ctx-geometry) — one origin, derived imb size', () => {
  // ox/oy = _lcdG s16[+0x48]/[+0x4a] = screen centre, constant for EVERY slot —
  // DM_Initialize @0x37e6c/0x37e64 is the ONLY writer in the binary.
  assert.equal(MINIGAME_ORIGIN.ox, 120);
  assert.equal(MINIGAME_ORIGIN.oy, 200);
  assert.match(MINIGAME_ORIGIN.cite, /0x37e6c/);
  assert.match(MINIGAME_ORIGIN.cite, /0x5bec8/); // ElementPointXY is NOT a writer
  assert.match(MINIGAME_ORIGIN.cite, /dead store/); // ctx+0/+2 centring never read back
  // ctx+0x12/+0x14 ARE the imb IMAGE struct's own u16 w/h (GM_LoadImageResID
  // @0x4bfd8 copies the 6-byte header); all four imbs are 174×206.
  assert.equal(IMB_FRAME_SIZE.w, 174);
  assert.equal(IMB_FRAME_SIZE.h, 206);
  assert.match(IMB_FRAME_SIZE.cite, /0x4bfd8/);
  assert.match(IMB_FRAME_SIZE.cite, /0x688d8/); // −1 ⇒ calloc zeros stand
  // flag 0x12 = HCENTER|VCENTER (GM_CalcAnchor @0x4ad64, floor shifts) — both
  // backdrops centre at the origin; the imb top-left (33,97) FALLS OUT of it.
  assert.equal(BACKDROP_ANCHOR, 0x12);
  assert.deepEqual({ ...centerAnchorTopLeft(174, 206) }, { x: 33, y: 97 });
  assert.deepEqual({ ...centerAnchorTopLeft(240, 400) }, { x: 0, y: 0 });
  // backImgIdx changes ONLY whether the imb layer draws — never any zone offset:
  // same zone at the same absolute screen position for every slot (origin is a
  // constant). Assert the invariant directly:
  assert.equal(MINIGAME_ORIGIN.ox, MINIGAME_SCREEN.DEFAULT_OX);
  assert.equal(MINIGAME_ORIGIN.oy, MINIGAME_SCREEN.DEFAULT_OY);
});

test('create() ctx guard — named errors, never a fabricated answer (Step 2/3)', () => {
  for (const slot of [1, 3, 5]) {
    assert.throws(() => validateCreateCtx(slot, {}), (e) => e instanceof PackError && e.code === 'ROP2_ANSWER_REQUIRED', `slot ${slot} needs ctx.answer`);
    assert.doesNotThrow(() => validateCreateCtx(slot, { answer: [-1, -1, -1, -1], rng: () => 0 }));
  }
  for (const slot of [4, 6, 8, 9]) {
    assert.throws(() => validateCreateCtx(slot, { answer: [] }), (e) => e instanceof PackError && e.code === 'ROP2_RNG_REQUIRED', `slot ${slot} needs ctx.rng`);
  }
  assert.doesNotThrow(() => validateCreateCtx(0, {}));
  assert.doesNotThrow(() => validateCreateCtx(2, {}));
  assert.doesNotThrow(() => validateCreateCtx(7, {}));
});

test('touch contract: popup ≤2 shortcut key + INCLUSIVE zone test (0x6440c/0x64550, isPointInZone @0x5ba4c)', () => {
  assert.equal(TOUCH_POPUP_KEY, KEY.OK);
  const zone = { x: 10, y: 20, w: 40, h: 24 };
  assert.equal(pointInZone(10, 20, zone), true);    // top-left edge inclusive
  assert.equal(pointInZone(50, 44, zone), true);    // bottom-right edge inclusive (w,h)
  assert.equal(pointInZone(9, 20, zone), false);
  assert.equal(pointInZone(51, 44, zone), false);
});

test('DRAW_OPS allow-list is frozen (painter + modules share it)', () => {
  for (const op of ['fillRect', 'rect', 'strokeRect', 'fillBlend', 'roundRect', 'image', 'imageClip', 'effectImage', 'effectClip', 'sprite', 'cursor', 'pressFlash', 'finger', 'blackFill', 'roomBack', 'wash', 'hud', 'imb', 'roomTimer', 'popup']) {
    assert.ok(DRAW_OPS.includes(op), op);
  }
  // retired port inventions: the puzzle L-brackets / 34×3 half-alpha band
  // (Puzzle_drawCursor @0x65598 is 8 blended rects; the held cell is a 34×34
  // mode-3 fill @0x668d8) and the whole-strip countdown (three 7×9 clips).
  for (const op of ['brackets', 'tint', 'timerStrip']) assert.ok(!DRAW_OPS.includes(op), op);
});

test('ALPHA DOMAINS (spec-port/_alpha-scales.md) — *Pct percent, *255 byte, one field per op', () => {
  // percent family (DM_FillRectAlphaRGB @0x33d14 / DM_FillRoundRectRGB @0x36fb8
  // / drawPopupFrame_XYWH @0x62520 — x255/100 divide, NO clamp):
  assert.equal(assertAlphaPct(0x50), 0.8);   // the wash/card 0x50 = 80%
  assert.equal(assertAlphaPct(0x64), 1);     // a legitimate 100%
  assert.throws(() => assertAlphaPct(0x50 / 0xff), RangeError); // the OLD fraction shape
  assert.throws(() => assertAlphaPct(0xff), RangeError);        // byte-in-percent = non-monotonic wrap
  // byte family (GM_DrawEffect @0x4bee8 — opaque fast path cmpeq r3,#0xff):
  assert.equal(assertAlpha255(0xff), 1);    // effect OPAQUE is 0xff, not 100
  assert.equal(assertAlpha255(0x64), 100 / 255); // 0x64 in an effect slot = 39% — the missed-conversion smell
  assert.throws(() => assertAlpha255(256, 'x'), RangeError);          // the byte domain still bounds
  // the FIELD-NAME router every painter blit uses:
  assert.equal(alphaFraction({ alphaPct: 0x50 }), 0.8);
  assert.equal(alphaFraction({ alpha255: 0xff }), 1);
  assert.throws(() => alphaFraction({ alphaPct: 50, alpha255: 200 }), RangeError); // mixed
  assert.throws(() => alphaFraction({ alpha: 0.31 }), /no alpha field/);            // old bare-`alpha` fraction rejected
});
});

// --- tests/rop2-minigame-return.test.js ---
await __suiteDescribe("rop2-minigame-return", async () => {
// [S01-03] Native MiniGame_ExitMiniGame @0x67ee8: 0x67f24-0x67f48 copies
// _curMapNum to _mapToLoad and requests load kind 4 without script acknowledgments.
// EventMgr_onMsgMapLoaded @0x3fe50 -> onMsgMapEvent checks entry condition 0
// and executes queued functions normally.
// In the port, resolveRoP2Minigame previously invoked rop2.runToIdle(800)
// which synthesized dialogue acknowledgments across the following scene script.

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const MINIGAMES_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'minigames.js'), 'utf8');

test('S01-03: resolveRoP2Minigame in host/minigames.js does not call runToIdle', () => {
  const marker = 'async function resolveRop2Minigame(c, s) {';
  const start = MINIGAMES_SRC.indexOf(marker);
  assert.ok(start >= 0, 'resolveRop2Minigame exists in host/minigames.js');
  const body = MINIGAMES_SRC.slice(start, MINIGAMES_SRC.indexOf('\n}', start));
  assert.doesNotMatch(body, /runToIdle/, 'resolveRop2Minigame must not synthesize runToIdle script acknowledgments');
});

test('S01-03: native MiniGame_ExitMiniGame @0x67ee8 requests load kind 4 without acknowledgments', () => {
  // Disassembly of MiniGame_ExitMiniGame @0x67ee8:
  // 0x67f24-0x67f48: copies _curMapNum to _mapToLoad, sets loader 4 via LoadFrame_setLoadWhat(4),
  // and tail-calls Finalize @0x67f50 without text or choice confirmation.
  const binPath = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (fs.existsSync(binPath)) {
    const buf = fs.readFileSync(binPath);
    // Read instruction at 0x67f48: LoadFrame_setLoadWhat(4) call
    const setLoadWhatCall = buf.readUInt32LE(0x67f48);
    assert.equal(setLoadWhatCall >>> 24, 0xeb, 'bl LoadFrame_setLoadWhat');
  }
});
});

// --- tests/rop2-mobile-title-touch.test.js ---
await __suiteDescribe("rop2-mobile-title-touch", async () => {
/** Pack-2 title chain by CLIENT pixels (phone-profile touch math, no browser).
 *
 * The headless drivers tap logical 240x400 points through the CURRENT canvas
 * box (`tapCanvasLogical`: cx = box.x + lx*box.w/240); the app inverts with
 * multiply-first floor (`hostCtx.toLogical` + `clampTouchToFrame` in
 * src/app.js — read-only for this job). This suite pins the CONTRACT from the
 * adapter side, which this job owns: the full title -> menu -> start ->
 * confirm chain stays live through a non-uniform 320x480 client box, and
 * every logical pixel's screen-span centre round-trips back onto itself at
 * both the 320x480 QA box and the 390x650 phone-normal box (390x844 viewport,
 * 240:400 aspect, (844-650)/2 = 97px letterbox bars top/bottom).
 */


/** The app-side inverse (src/app.js hostCtx.toLogical shape): multiply-first,
 *  floor, null on a zero rect. */
function appMapper(box) {
  return {
    box,
    toLogical(cx, cy) {
      const rect = box;
      if (!rect || !rect.width || !rect.height) return null;
      return {
        x: Math.floor(((cx - rect.x) * 240) / rect.width),
        y: Math.floor(((cy - rect.y) * 400) / rect.height),
      };
    },
  };
}

/** The headless tap math (tests/headless/mobile-touch.mjs tapCanvasLogical):
 *  project a logical point through the CURRENT box, no rounding. */
function tapMath(box, lx, ly) {
  return { x: box.x + (lx * box.width) / 240, y: box.y + (ly * box.height) / 400 };
}

const BOX_320 = Object.freeze({ x: 0, y: 0, width: 320, height: 480 });
const BOX_PHONE = Object.freeze({ x: 0, y: 97, width: 390, height: 650 });

function harness(box = BOX_320, { hasSave = false } = {}) {
  const calls = [];
  const adapter = createRoP2TitleAdapter({
    publish: () => {},
    gameTickMs: 50,
    mapper: appMapper(box),
    session: {
      titleActivate: (target, row) => calls.push([target, row]),
      titleHasSave: () => hasSave,
    },
  });
  adapter.mount();
  const tap = (lx, ly) => {
    const c = tapMath(box, lx, ly);
    return adapter.handleClientPointer(c.x, c.y);
  };
  const toMenu = () => {
    for (let k = 0; k < 6 && adapter.status().phase !== 'menu'; k += 1) tap(120, 200);
    if (adapter.status().phase !== 'menu') adapter.tick(50);
    assert.equal(adapter.status().phase, 'menu');
  };
  return { adapter, calls, tap, toMenu };
}

test('title -> menu -> no-save new game starts directly through a 320x480 client box', () => {
  const { adapter, calls, tap, toMenu } = harness();
  toMenu();
  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  assert.equal(tap(r0.x, r0.y), 'activate-start-menu'); // row 0 is the cursor: one tap
  assert.equal(adapter.status().phase, 'start');
  assert.equal(tap(120, ROP2_START_MENU.rowYs[0] + 8), 'activate:new-game'); // cursor 0, no save
  assert.deepEqual(calls.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(adapter.status().phase, 'start');
});

test('start move-tap + confirm NO resolve through a 320x480 client box', () => {
  // The restart popup exists only over a save (Restart_OnMsgOpen @0x74de0:
  // no file -> setLoadWhat(3) directly), so this chain runs with one.
  const { adapter, calls, tap, toMenu } = harness(BOX_320, { hasSave: true });
  toMenu();
  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  tap(r0.x, r0.y);
  assert.equal(tap(120, ROP2_START_MENU.rowYs[2] + 8), 'move'); // restart is not the cursor
  adapter.tick(50);
  assert.equal(tap(120, ROP2_START_MENU.rowYs[2] + 8), 'confirm:restart');
  const rows = ROP2_CONFIRM_POPUP.rows;
  assert.equal(tap(rows.entry1x + 33, rows.y + 8), 'confirm-no'); // restart cursor 1: one tap
  assert.deepEqual(calls.at(-1), ['confirm:restart:no', 1]);
});

test('title any-tap reaches the menu from every canvas corner through the mapper', () => {
  for (const [lx, ly] of [[0, 0], [239, 0], [0, 399], [239, 399], [120, 200]]) {
    const { adapter, tap } = harness();
    for (let k = 0; k < 6 && adapter.status().phase !== 'menu'; k += 1) tap(lx, ly);
    if (adapter.status().phase !== 'menu') adapter.tick(50);
    assert.equal(adapter.status().phase, 'menu', `corner (${lx},${ly}) advances the title`);
  }
});

function roundTripSweep(box, label) {
  // Every logical pixel's screen-span CENTRE must decode back onto itself:
  // floor((((lx+0.5)*W/240))*240/W) == lx. Centres, not left edges: a
  // left-edge tap on a fractional span can quantise into the neighbour cell
  // (a resolution limit, not a mapping bug — all drivers tap zone centres).
  for (let lx = 0; lx < 240; lx += 1) {
    const cx = box.x + ((lx + 0.5) * box.width) / 240;
    const back = Math.floor(((cx - box.x) * 240) / box.width);
    assert.equal(back, lx, `${label}: x centre ${lx} round-trips (client ${cx})`);
  }
  for (let ly = 0; ly < 400; ly += 1) {
    const cy = box.y + ((ly + 0.5) * box.height) / 400;
    const back = Math.floor(((cy - box.y) * 400) / box.height);
    assert.equal(back, ly, `${label}: y centre ${ly} round-trips (client ${cy})`);
  }
}

test('tap centres round-trip exactly at the 320x480 QA box (all 240+400 spans)', () => {
  roundTripSweep(BOX_320, '320x480');
});

test('tap centres round-trip exactly at the 390x650 phone-normal box (all 240+400 spans)', () => {
  roundTripSweep(BOX_PHONE, 'phone 390x650');
});

test('zone-centre taps land inside their own zones at both boxes (no neighbour graze)', () => {
  const points = [
    ...ROP2_MAIN_MENU_ROWS.map((r) => [r.origin.x, r.origin.y]),
    ...ROP2_START_MENU.rowYs.map((y) => [120, y + 8]),
    [ROP2_CONFIRM_POPUP.rows.entry0x + 33, ROP2_CONFIRM_POPUP.rows.y + 8],
    [ROP2_CONFIRM_POPUP.rows.entry1x + 33, ROP2_CONFIRM_POPUP.rows.y + 8],
    [87 + 33, 275 + 8], // delete-notice OK
  ];
  for (const box of [BOX_320, BOX_PHONE]) {
    const m = appMapper(box);
    for (const [lx, ly] of points) {
      const c = tapMath(box, lx, ly);
      const back = m.toLogical(c.x, c.y);
      assert.deepEqual(back, { x: Math.floor(lx), y: Math.floor(ly) }, `box ${box.width}x${box.height} point (${lx},${ly})`);
    }
  }
});
});

// --- tests/rop2-nav.test.js ---
await __suiteDescribe("rop2-nav", async () => {
/** GAME-PACK 2 (RoP2) in-engine door/map navigation (G1) tests.
 *
 * Proves the door/edge -> event -> scene/map transition fires THROUGH THE VM
 * over real corpus data — no loader-facade scene entries after the opening.
 * These walks are written against the CORRECTED condition/opcode model
 * (8ae626c + 559f788), verified against RoP2's own binary:
 *  - op46 `EventMgr_onFunctions @0x3f084` stores the u8 token into the
 *    native `_mapToLoad` (0xa1606) and ends the event; the base postDrain
 *    enters the target scene (mirror of `EventMgr_tickEvent @0x3faa0` ->
 *    `LoadFrame_setLoadWhat(4)` -> `GameFrame_changeLoadRes @0x44c2c` ->
 *    `Map_loadMap`).
 *  - cond code 13 (`EventMgr_onConditions @0x3f484`) writes `_idxEdgeMap`
 *    (struct+0x36c+slot), read by `canMoveMap @0x398e8` / consumed by
 *    `onMsgMoveEdge @0x3f994` — the VM `moveEdge` gate.
 *  - `cursorType` is the cursor ENUM (0 none / 1 item-use / 2 give), NOT an
 *    item type; the armed item TYPE lives in `useData[0]`, its SLOT in
 *    `useData[1]` (`Cursor_setItemCursor @0x30280`). combineSlots/the
 *    disasm tail arm `cursorType = 1` + `useData = [resultType, slot]`.
 *  - op21 is "dispatch condition chunk N" (`EventMgr_tickEvent @0x3fa04` ->
 *    `checkAndDoEvent(-1, operand)`), NOT show-text; the dialogue wait lives
 *    on the text opcodes 37/38/39/41..45. Scene 0's F21 ends in op21[17],
 *    whose chunk C17 arms (selectSwitchEq(6)->F29 / (7)->F30) both open with
 *    op31[2] — the box's second half arrives IN-ENGINE.
 *  - the coin (item type 0) must be ARMED through the native menu (ItemPop
 *    row 0 -> selectUseSlot -> Cursor_setItemCursor) so scene 0's gumball
 *    (condition chunk C13, useItemEq(0)) takes its F19 arm instead of the
 *    passive haveItem(0) arm (F18).
 * The driven prologue walk: new game (scene 0) -> coin arm -> gumball ->
 * owner select -> op21[17] box -> copper-key combine -> door 4 x2 -> scene 1
 * (transition 1) -> edge DOWN -> back to scene 0 (transition 2). RoP1
 * (vm.js/state.js) is byte-identical.
 */


const root = new URL('..', __TESTS_URL);
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const contentFile = ['public/assets2/content.json', '.analysis/rop2/assets/content.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));

function corpus() {
  const json = JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
  const scenario = loadRoP2Scenario(json);
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const recipes = contentFile
    ? JSON.parse(fs.readFileSync(contentFile, 'utf8')).recipes ?? []
    : [];
  return { scenario, maps, recipes };
}

function newSession(maps) {
  const imageDimensions = new Map();
  for (const scene of maps) if (!imageDimensions.has(scene.imageId)) imageDimensions.set(scene.imageId, { w: 275, h: 206 });
  return new RoP2GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0 });
}

function drain(session, { picks = [], limit = 20000 } = {}) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`drain stall: wait=${session.wait} map=${session.mapId}`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') {
      if (!picks.length) throw new Error('drain: unanswered select');
      session.respondSelect(picks.shift());
      continue;
    }
    if (session.wait === 'minigame') throw new Error('drain: minigame handoff');
    if (session.wait === 'gameover') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}

test('G1 new-game door walk: scene 0 coin-arm gumball -> op21[17] box hand-off -> copper-key combine -> door 4 -> op46 transition into scene 1', (t) => {
  if (!mapsFile || !contentFile) return t.skip('RoP2 corpus/content not staged');
  const { maps, recipes } = corpus();
  const s = newSession(maps);
  s.loadMap(0); // the loader frame NEW GAME enters (initForRestart: _mapToLoad = 0)
  drain(s, { picks: [0] }); // prologue quiz select (C15 -> F25/F26 roster enable)
  assert.equal(s.mapId, 0);
  // Search the restaurant: zone event 1 yields the coin (item type 0), event 2
  // the small key (item type 1). The corrected text-op dialogue wait (37/38/
  // 39/41..45) and the op21 chunk dispatch reorder the prologue relative to
  // the old show-text-at-op21 model.
  s.inspect(1); drain(s, { picks: [1] }); // C15 branch select (body 9)
  s.inspect(2); drain(s);
  assert.deepEqual(s.game.itemSlots, [0, 1], 'coin (0) + small key (1) in inventory');
  // The coin must be ARMED through the native menu (ItemPop row 0 ->
  // selectUseSlot -> Cursor_setItemCursor): the cursor TYPE byte := 1 and
  // useData := {type, slot}. Without this the gumball takes the passive
  // haveItem(0) arm (F18) and the owner select never queues.
  s.selectUseSlot(0); drain(s);
  assert.equal(s.game.cursorType, 1, 'equipping arms the cursor TYPE (enum 1), never the item type');
  assert.deepEqual(s.game.useData.slice(0, 2), [0, 0], 'useData[0]=armed TYPE, useData[1]=armed SLOT');
  // The gumball zone (event 13 -> condition chunk C13, useItemEq(0)) runs F19:
  // it consumes the coin (op30 removes the item AND clears the cursor/useData)
  // and latches event bit 1, which opens the owner select in C14.
  s.inspect(13); drain(s);
  assert.equal(((s.game.eventBytes[0] >> 1) & 1), 1, 'gumball F19 latched event bit 1 (useItemEq(0) arm, not haveItem)');
  assert.equal(s.game.cursorType, 0, 'op30 disarms the cursor');
  assert.deepEqual(s.game.itemSlots, [1], 'the used coin is removed');
  // The owner zone (event 14 -> C14 -> F21) queues its op65 select and ends in
  // op21[17]; the parked dispatch of condition chunk 17 reaches F29/F30, whose
  // op31[2] hands out the box IN-ENGINE (no loader enter, no scripted gift).
  s.inspect(14); drain(s, { picks: [1] }); // select ids [6,7] -> F30
  assert.deepEqual(s.game.itemSlots, [1, 2], 'small key + box via op21[17] -> C17 -> op31[2]');
  // Recipe 0 (RDI2): small key (1) + box (2) -> copper key (3); the merge arms
  // the item cursor with the RESULT TYPE at useData[0] (Cursor_setItemCursor).
  const recipe = recipes.find((r) => r.id === 0);
  assert.deepEqual([recipe.in0, recipe.in1, recipe.result0], [1, 2, 3]);
  s.combineSlots(0, 1, recipe);
  assert.deepEqual(s.game.itemSlots, [3]);
  assert.equal(s.game.cursorType, 1, 'merged result arms the item cursor (type byte 1)');
  assert.equal(s.game.useData[0], 3, 'the armed item TYPE is useData[0], not cursorType');
  // Door event 4, pass 1: C4 useItemEq(3) -> F6 turns the key (consumes it,
  // op30 removes the item + disarms; op71 latches event bit 3).
  const before = s.effects.length;
  assert.equal(s.inspect(4), true);
  drain(s, { picks: [] });
  assert.equal(((s.game.eventBytes[0] >> 3) & 1), 1, 'door unlocked (event bit 3)');
  assert.deepEqual(s.game.itemSlots, [], 'the copper key is consumed by the turn');
  // Door event 4, pass 2: bit 3 -> F7 -> op46[1] = the IN-ENGINE transition.
  // [p2-F5] RE-FROZEN: F7 walks `67 54[1,0,5] 46[1]` and op54 yields ONE frame
  // natively — @0x3ebdc `movne r2,#0; strbne r2,[em,#0x17]` clears the skip
  // byte BEFORE the @0x3eb4c epilogue reads it, so the return is 0 even under
  // skip (F4's carve-out kept op54 synchronous to protect this very pin; the
  // binary wins and the pin moves back to the yield). Drain that frame, THEN
  // the transition is published. MOVE-BACK-MEANS: if op54 ever returns 1 again
  // it contradicts @0x3ebdc -> @0x3eb4c; the assertion below holds either way
  // because the drain loop is a no-op on an already-advanced script.
  assert.equal(s.inspect(4), true);
  drain(s, { picks: [] });
  const transition = s.effects.slice(before).find((e) => e.type === 'transition');
  assert.ok(transition, 'op46 published the transition effect');
  assert.equal(transition.targetMapId, 1);
  drain(s, { picks: [] });
  assert.equal(s.mapId, 1, 'scene 1 entered through the VM, not the loader facade');
  assert.equal(s.rop2RoomId, 1, 'room core re-keyed (rendering only; G7: cond 6 reads the item-use actor _useData+3, not this)');
});

test('G1 edge walk: entry C0 sets _idxEdgeMap SLOT-DIRECT (cond 13 @0x3f4ac writes 0x36c+dir, dir 0=UP..3=RIGHT); moveEdge(DOWN) dispatches and op46 walks back', () => {
  const { maps } = corpus();
  const s = newSession(maps);
  s.loadMap(1); // destination-side view of the edge table (entry chunk 0 runs)
  drain(s);
  // Native cond 13 writes `_eventManager[0x36c + slot]` with the DIRECTION
  // code used directly (0=UP,1=DOWN,2=LEFT,3=RIGHT). The VM table is
  // edge-keyed (edgeMap[dir] ↔ 0x36c+dir), so the corpus's universal
  // (slot 1, event 1) declaration lives at edgeMap[1] and moveEdge reads it
  // as edge 2 = DOWN — the old off-by-one filed RoP2's only real exit under
  // the TOP band.
  assert.equal(s.game.edgeMap[1], 1, 'cond 13 [slot 1, event 1] wrote the DOWN band (dir code 1)');
  assert.equal(s.game.edgeMap[0], -1, 'UP stays gated');
  assert.equal(s.moveEdge(1), false, 'gated edge (slot -1, signed > 0 fails) does not move');
  assert.ok(s.effects.some((e) => e.type === 'edgeBlocked'));
  assert.equal(s.moveEdge(2), true, 'canMoveMap gate opens on DOWN, onMsgMoveEdge dispatches event 1');
  drain(s, { picks: [0] }); // scene 0's entry chunk re-runs its prologue select on re-entry
  assert.equal(s.mapId, 0, 'F2 op46[0] walked the edge back into scene 0');
});

test('G1 combineSlots: honest validation (occupied pair, recipe match, busy room)', () => {
  const { maps, recipes } = corpus();
  const s = newSession(maps);
  s.loadMap(0);
  drain(s, { picks: [0] }); // prologue quiz select
  assert.throws(() => s.combineSlots(0, 1, recipes.find((r) => r.id === 0)), /empty slot/);
  s.game.itemSlots = [5, 7]; // thin steel plate + insulated tape: no recipe 0
  assert.throws(() => s.combineSlots(0, 1, recipes.find((r) => r.id === 0)), /expects 1\+2/);
  assert.throws(() => s.combineSlots(1, 1, recipes.find((r) => r.id === 0)), /distinct slots/);
  assert.throws(() => s.combineSlots(0, 1, null), /recipe row/);
  assert.deepEqual(s.game.itemSlots, [5, 7], 'failed combines never mutate');
});

test('G5 combineSlots: held-mix candidate legality + second-result byte', () => {
  const { maps } = corpus();
  const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
  const items = new Map(content.items.map((it) => [it.id, it]));
  const s = newSession(maps);
  s.loadMap(0);
  drain(s, { picks: [0] }); // prologue quiz select
  // held item 1 (mix [0,-1,-1] lists recipe 0): legal merge candidate table
  // (`ItemPop_setMergedItem @0x57300` reads the HELD item's mix bytes).
  s.game.itemSlots = [1, 2];
  s.combineSlots(0, 1, { ...content.recipes.find((r) => r.id === 0), heldMix: items.get(1).mix });
  assert.deepEqual(s.game.itemSlots, [3]);
  assert.equal(s.game.cursorType, 1, 'the merge arms the cursor TYPE (enum 1)');
  assert.equal(s.game.useData[0], 3, 'the armed item TYPE is useData[0]');
  // recipe 27 (118+114 -> item 133 블랙 리더기) is native DEAD DATA: neither
  // 118.mix=[-1,-1,-1] nor 114.mix lists row 27, so the quick menu never
  // offers it — heldMix must reject the merge.
  const r27 = content.recipes.find((r) => r.id === 27);
  assert.equal(r27.reachable, false);
  s.game.itemSlots = [118, 114];
  assert.throws(
    () => s.combineSlots(0, 1, { ...r27, heldMix: items.get(118).mix }),
    /menu-dead/,
    'a row no mix byte lists is never mergeable',
  );
  assert.deepEqual(s.game.itemSlots, [118, 114], 'rejected merge never mutates');
  // Second-result byte (RDI cols 4/5): recipe 3 = 13+19 -> 25 + 13.
  // Re-decoded 2026-09-19 (sweep-menu-leaves): `processItemMerge` inserts
  // result0 FIRST (@0x5807c, the [6] column held in r8) then result1
  // (@0x5809c, the [12] column in r6/sl) — getMixedResultIdx reads col r1+4
  // with the +2 framing base (@0x56ab4). @0x580bc `cmp r7,#0 / moveq r6,r8`
  // arms the cursor with result1, falling back to result0 at its -1 sentinel.
  const r3 = content.recipes.find((r) => r.id === 3);
  assert.deepEqual([r3.in0, r3.in1, r3.result0, r3.result1], [13, 19, 25, 13]);
  s.game.itemSlots = [13, 19];
  s.combineSlots(0, 1, r3);
  assert.ok(s.game.itemSlots.includes(25) && s.game.itemSlots.includes(13), 'both results inserted');
  assert.ok(s.game.itemSlots.indexOf(25) < s.game.itemSlots.indexOf(13), 'result0 before result1 in the bag (0x5807c then 0x5809c)');
  assert.equal(s.game.cursorType, 1);
  assert.equal(s.game.useData[0], 13, 'move back means 25 arming (old swapped decode): result1 (the catalyst 13) is the armed TYPE (@0x580bc prefers [12])');
});

test('G5 disassembleSlot: DI_4 rows insert 1..3 outputs and arm the cursor', () => {
  const { maps } = corpus();
  const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
  const s = newSession(maps);
  s.loadMap(0);
  drain(s, { picks: [0] }); // prologue quiz select
  // row 0: item 10 작은 상자 (disAsm 0) -> 손잡이 막대 (item 11) — the ONLY
  // writer of the hub-door key (QuickMenu disasm @0x57e4c -> @0x57f34 ->
  // MergeDisasmSuc @0x6f6f0 -> Cursor_setItemCursor @0x30280).
s.game.itemSlots = [10, 2];
  const snap = s.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.deepEqual(s.game.itemSlots, [2, 11], 'parent removed, outputs appended in row order');
  assert.equal(s.game.cursorType, 1, 'disasm arms the cursor TYPE (enum 1)');
  assert.equal(s.game.useData[0], 11, 'the armed item TYPE is useData[0]');
  assert.ok(s.effects.some((e) => e.type === 'disassemble' && e.disasmId === 0));
  // multi-output row (13: 118 칩 -> 115+116+117 ) — the armed TYPE is the
  // LAST output (useData[0]), cursor TYPE stays the enum 1.
  s.game.itemSlots = [118];
  s.disassembleSlot(0, { id: 13, parentItem: 118, outputs: [115, 116, 117], itemDisAsm: 13 });
  assert.deepEqual(s.game.itemSlots, [115, 116, 117]);
  assert.equal(s.game.cursorType, 1);
  assert.equal(s.game.useData[0], 117, 'last output is the armed TYPE');
  // validation: parent binding, item disAsm byte, empty slot.
  s.game.itemSlots = [10];
  assert.throws(() => s.disassembleSlot(0, { id: 1, parentItem: 33, outputs: [34], itemDisAsm: 1 }), /belongs to item/);
  assert.throws(() => s.disassembleSlot(0, { id: 1, parentItem: 10, outputs: [34], itemDisAsm: 0 }), /disAsm byte/);
  assert.throws(() => s.disassembleSlot(9, { id: 0, parentItem: 10, outputs: [11] }), /empty slot/);
  void snap;
});

test('G5/G7 hub door opens IN-ENGINE: new game -> coin-arm gumball -> C17 box -> copper-key merge -> quiz roster -> act as chars 1/2 -> disasm item 11 -> F29 bit 19 -> op46 into scene 3 (zero loader enters)', (t) => {
  if (!mapsFile || !contentFile) return t.skip('RoP2 corpus/content not staged');
  const { maps, recipes } = corpus();
  const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
  const items = new Map(content.items.map((it) => [it.id, it]));
  const s = newSession(maps);
  // The corrected hub walk's select answers (new-game quiz + the box select).
  const picks = [0, 1, 1, 1, 1, 1, 1, 1];
  const pickQ = [...picks];
  const auto = () => {
    let n = 0;
    for (;;) {
      if (n++ > 4000) throw new Error(`drain stall wait=${s.wait} map=${s.mapId}`);
      if (s.error) throw new Error(`VM halt: ${s.error.message}`);
      if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
      if (s.wait === 'popup') { s.dismissPopup(); continue; }
      if (s.wait === 'select') { if (!pickQ.length) throw new Error('unanswered select'); s.respondSelect(pickQ.shift()); continue; }
      if (s.wait === 'minigame') throw new Error('unexpected minigame handoff');
      if (s.wait === 'gameover') return;
      if (s.wait === null && s.funcQueue.length === 0) return;
      s.tick();
    }
  };
  const bitEv = (id) => ((s.game.eventBytes[id >> 3] ?? 0) >> (id & 7)) & 1;
  // G7: the corrected (8ae626c + 559f788) beam-solved hub walk. Scene 0 gives
  // the coin (event 1) and small key (event 2); the coin is ARMED via the menu
  // so the gumball C13 (useItemEq(0)) runs F19 and latches event bit 1, which
  // opens the owner select (event 14 -> C14 -> F21) whose op21[17] hands out
  // the box (C17 -> F29/F30 op31[2]). The copper-key merge + door 4 walk to
  // scene 1. The prologue quiz C15 branches reach F25/F26 (op22[1] roster
  // actor 1); the pipe maze is crossed by `charMenuSelect` beats (CharSelMenu
  // OK @0x2ffdc -> setUseChar @0x400d0 re-homes the item-use actor on the
  // chosen char), and disasm row 0 (item 10 -> item 11) arms the hub key. The
  // ONLY loadMap is the NEW GAME opening below.
  const walk = [
    { door: 1 }, { door: 2 }, { use: 0 }, { dispatch: 13 }, { door: 14 },
    { mix: { slots: [0, 1], recipe: { ...recipes.find((r) => r.id === 0), heldMix: items.get(1).mix } } },
    { door: 4 }, { door: 4 }, { door: 9 }, { use: 0 }, { charMenu: 1 }, { door: 3 }, { door: 3 }, { door: 4 },
    { dispatch: 11 }, { use: 0 }, { charMenu: 1 }, { door: 4 }, { door: 4 }, { dispatch: 11 },
    { use: 0 }, { door: 2 }, { door: 6 }, { use: 0 }, { door: 5 }, { dispatch: 11 }, { charMenu: 1 },
    { dispatch: 13 }, { dispatch: 13 }, { use: 0 }, { door: 5 }, { use: 0 }, { door: 7 },
    { disasm: { slot: 0, row: { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 } } },
    { charMenu: 2 }, { door: 8 }, { door: 2 },
  ];
  s.loadMap(0); auto(); // NEW GAME loader frame — the only loadMap ever
  const effectsBefore = s.effects.length;
  let charSwitches = 0;
  for (const a of walk) {
    if (a.door !== undefined) s.inspect(a.door);
    else if (a.dispatch !== undefined) s.dispatchEvent(2, a.dispatch); // native zone tap (OK-key trigger 2)
    else if (a.use !== undefined) s.selectUseSlot(a.use);
    else if (a.charMenu !== undefined) { s.charMenuSelect(a.charMenu); charSwitches += 1; }
    else if (a.mix !== undefined) s.combineSlots(a.mix.slots[0], a.mix.slots[1], a.mix.recipe);
    else if (a.disasm !== undefined) s.disassembleSlot(a.disasm.slot, a.disasm.row);
    auto();
  }
  assert.ok(charSwitches >= 4, `the maze was crossed by ${charSwitches} legal CharSelMenu actor switches`);
  assert.equal(s.mapId, 3, 'the hub door walked INTO scene 3 in-engine (zero loader enters)');
  assert.equal(s.rop2RoomId, 3, 'room core re-keyed (rendering only; cond 6 reads _useData+3, not the room)');
  assert.equal(bitEv(19), 1, 'hub door event bit 19 latched by F29 (op71[19,0,1])');
  assert.ok(s.game.passCharBytes.length > 0, 'op22 pass-char bank written (CharSelMenu roster)');
  const eff = s.effects.slice(effectsBefore);
  assert.ok(eff.some((e) => e.type === 'disassemble' && e.outputs.includes(11) && e.consumed === 10), 'DI_4 row 0 consumed item 10 and produced item 11');
  const transitions = eff.filter((e) => e.type === 'transition');
  assert.ok(transitions.length >= 3, `multiple real op46 transitions on the walk (${transitions.length})`);
  assert.deepEqual(transitions.map((e) => e.targetMapId).slice(-3), [1, 2, 3], 'walked 0 -> 1 -> 2 -> 3 via door stores');
});

test('G1 static graph: every op46 target is a real scene id (transition domain)', async () => {
  const { maps } = corpus();
  const { decodeRoP2Function } = await import("../../../src/packs/rop2/domain/scenario.js");
  let sites = 0;
  for (const scene of maps) {
    for (const chunk of scene.functions.chunks) {
      let ins;
      try { ins = decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id }); } catch { continue; }
      for (const i of ins) {
        if (i.opcode !== 46) continue;
        sites += 1;
        assert.ok(maps.some((m) => m.sceneId === i.operands[0]), `op46 target ${i.operands[0]} from ${scene.sceneId}/F${chunk.id} is not a scene`);
      }
    }
  }
  assert.ok(sites > 300, `corpus carries the transition op (${sites} op46 sites)`);
});
});

// --- tests/rop2-no-patch-artifacts.test.js ---
await __suiteDescribe("rop2-no-patch-artifacts", async () => {
/** P2L3-UNREL — the pack-2 landing must not ship patch reject artifacts.
 *
 *  src/render/rop2/secondary.js.rej and src/render/rop2/title.js.rej were
 *  left behind by an interrupted `git apply` (they are not imported by any
 *  module and the hunks they contain are already present in the live
 *  sources). They are landing noise, not APK behaviour: no native rule is
 *  involved, so the check simply keeps the source tree importable/clean.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

test('P2L3-UNREL: no .rej/.orig patch artifacts under src/', () => {
  const artifacts = walk(path.join(ROOT, 'src'))
    .filter((file) => /\.(rej|orig)$/i.test(file))
    .map((file) => path.relative(ROOT, file).replaceAll('\\', '/'));
  assert.deepEqual(artifacts, [], `patch artifacts must not land: ${artifacts.join(', ')}`);
});

test('P2L3d1-UNREL: no orphan rop2StepMainFrameWord JSDoc in any rop2 host module', () => {
  const rop2Dir = path.join(ROOT, 'src', 'packs', 'rop2');
  const hostDir = path.join(rop2Dir, 'host');
  const indexFile = path.join(rop2Dir, 'index.js');
  const hostFiles = fs.readdirSync(hostDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => path.join(hostDir, entry.name));
  assert.ok(fs.existsSync(indexFile), 'the rop2 root index module exists');
  assert.ok(hostFiles.length > 0, 'src/packs/rop2/host has at least one .js module');
  const files = [indexFile, ...hostFiles, ...walk(rop2Dir).filter((file) => file.endsWith('.js')
    && file !== indexFile && !hostFiles.includes(file))];
  for (const file of files) {
    assert.equal(
      fs.readFileSync(file, 'utf8').includes('the process frame word steps at the head of'),
      false,
      `orphan rop2StepMainFrameWord JSDoc comment block must be removed from ${path.relative(ROOT, file)}`
    );
  }
});

test('P2L3d1-UNREL: collection-hub tick() retains GameMenu_drawBack modulo-3 native comment', () => {
  const hubSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'ui', 'collection-hub.js'), 'utf8');
  assert.ok(
    hubSrc.includes('GameMenu_drawBack @0x47fd4 sources:') &&
    hubSrc.includes('0x48104-0x48144 takes') &&
    hubSrc.includes('modulo 3'),
    'collection-hub.js tick() must retain the 8-line GameMenu_drawBack modulo-3 native citation comment'
  );
  assert.equal(
    hubSrc.includes('// S07-01: one frame per admitted slice when custom gameplay speed persists'),
    false,
    'S07-01 replacement comment must not overwrite native citation in collection-hub.js'
  );
});

test('P2L3d1-UNREL: title tick() retains S18-17 200 ms connecting clock comment', () => {
  const titleSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'ui', 'title.js'), 'utf8');
  assert.ok(
    titleSrc.includes('// S18-17: Network_Connect @0x6a000 selects the 5 FPS (200 ms) net') &&
    titleSrc.includes('@0x693dc restores the 50 ms menu cadence'),
    'title.js tick() must retain the S18-17 comment explaining the 200 ms connecting clock'
  );
  assert.equal(
    titleSrc.includes('// S07-01: each timerCB callback (@0x68c60) runs exactly one Process'),
    false,
    'S07-01 replacement text must not overwrite S18-17 connecting clock comment in title.js'
  );
});
});

// --- tests/rop2-opening-still.test.js ---
await __suiteDescribe("rop2-opening-still", async () => {
// Pack-2 opening still at the "???? / ???? ????" line (dialogue 88):
// the EVT_00 mot-0 flower composite. Native truth (audit
// .analysis/rop2/audit/opening-flower.md): the cell's 24 narrow parts + the
// TOP-ROW multiply quads paint; the two 180-degree bottom-row quads NEVER
// draw (fx rotate skip: wild flip read @0x4b320 -> leaf return @0x500b8).

function loadPack2() {
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const records = new Map(manifest.records.map((record) => [record.name, record]));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  const resolver = createEvtSprResolver({
    containerNames: new Set(records.keys()),
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      if (!hex) return null;
      return parseSpriteRecord(Uint8Array.from(Buffer.from(hex, 'hex')), name);
    },
  });
  return { images, records, resolver };
}

function realMetaFor(images, records) {
  return (id) => {
    const record = records.get(effectImageRecordName(id));
    return (record?.imageIds || []).map((child) => {
      const img = images.get(child);
      return { width: img.width, height: img.height, src: img.src };
    });
  };
}

function makeResolveDecoded(realMeta) {
  const cache = new Map();
  return (plan, child) => {
    const key = `${plan.id}:${child}`;
    if (!cache.has(key)) cache.set(key, decodeStaged(realMeta(plan.id)[child].src));
    return cache.get(key);
  };
}

function tileInk(px, w, x0, y0) {
  let n = 0;
  for (let y = y0; y < y0 + 63; y += 1) {
    for (let x = x0; x < x0 + 63; x += 1) {
      const o = (y * w + x) * 4;
      if (px[o] + px[o + 1] + px[o + 2] > 60) n += 1;
    }
  }
  return n;
}

function flowerPlans(resolver, realMeta, frame) {
  return planEffectSlots(
    [{ id: 0, mot: 0, mode: 1, pos: 4, frame, loaded: true }, null],
    {
      definition: (id) => resolver.definition(id),
      childMeta: realMeta,
      lcdW: LCD_W,
      lcdH: LCD_H,
      maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    },
  );
}

test('rop2 opening still: all four quads mirror whole over a uniform base (S04-03)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  const plans = flowerPlans(resolver, realMeta, 0);
  const wideParts = plans[0].parts.filter((part) => part.op === 'drawEffect');
  assert.equal(wideParts.length, 4);
  plans[0].parts = wideParts;
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before = Uint8ClampedArray.from(lcd.px);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  // The audit names all four tile ops (source child, flip word, blend, alpha,
  // destination) and flags the two native skips.
  assert.deepEqual(audit.wide.map((entry) => [
    entry.child, entry.flip, entry.angle, entry.blend, entry.blendName, entry.alpha255,
    entry.mirrorX, entry.mirrorY, entry.box, entry.fallback,
  ]), [
    [0, 0x10, 0, 3, 'multiply', 255, false, false, [85, 212, 63, 63], null],
    [0, 8, 0, 3, 'multiply', 255, true, false, [148, 212, 63, 63], null],
    [0, 8, 180, 3, 'multiply', 255, false, true, [85, 275, 63, 63], null],
    [0, 0x10, 180, 3, 'multiply', 255, true, true, [148, 275, 63, 63], null],
  ]);
  // S04-03: angle 180 parts now draw (GM_DrawImageBlendingRotateClip @0x4b30c
  // folds the flip through table @0x862a4 and proceeds with transpose=0).
  assert.deepEqual(audit.skipped, ['1:empty']);
  assert.deepEqual(audit.fallback, []);
  // The mirrored pair carries equal ink over the uniform base (a mirror
  // permutes samples; multiply over a flat backdrop preserves the count).
  const tl = tileInk(lcd.px, LCD_W, 85, 212);
  const tr = tileInk(lcd.px, LCD_W, 148, 212);
  assert.equal(tl, tr);
  assert.ok(tl > 3900, `top-row tiles must be whole over grey (got ${tl})`);
  const bl = tileInk(lcd.px, LCD_W, 85, 275);
  const br = tileInk(lcd.px, LCD_W, 148, 275);
  assert.equal(bl, br);
  assert.ok(bl > 3900, `bottom-row tiles must be whole over grey (got ${bl})`);
  // S04-03: all four tiles draw (2x2 grid, 126x126 bounding box).
  assert.deepEqual(changedBox(before, lcd.px, LCD_W, LCD_H), [85, 212, 126, 126]);
});

test('rop2 opening still: live frame-26 composite pins the native flower-layer tuple', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  // Live slot state at the dialogue-88 park (VM-driven): EVT_00 mot 0 loop
  // at frame 26; slot 1 (EVT_01 mot 0) is the empty cell.
  const plans = flowerPlans(resolver, realMeta, 26);
  assert.equal(plans[0].parts.length, 28);
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  paintMapDeleteFill(lcd.ctx, 0x000000, LCD_W, LCD_H);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  assert.equal(audit.wide.length, 4);
  // S04-03: angle 180 parts now draw (but multiply over black is a no-op).
  assert.deepEqual(audit.skipped, ['1:empty']);
  // Native flower-layer tuple (probe case `probe-opening-flower` must report
  // the same after the fix; was tl/tr/bl/br = 3341/1046/469/33 before it —
  // the +58 in BL is the removed bottom-row darkening). Re-pin only when
  // staged art regenerates (same rule as the sprite-fidelity pins).
  const tiles = {
    tl: tileInk(lcd.px, LCD_W, 116, 243),
    tr: tileInk(lcd.px, LCD_W, 179, 243),
    bl: tileInk(lcd.px, LCD_W, 116, 306),
    br: tileInk(lcd.px, LCD_W, 179, 306),
  };
  assert.deepEqual(tiles, { tl: 3623, tr: 1006, bl: 440, br: 15 });
  let ink = 0;
  let minX = LCD_W;
  let minY = LCD_H;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < LCD_H; y += 1) {
    for (let x = 0; x < LCD_W; x += 1) {
      const o = (y * LCD_W + x) * 4;
      if (lcd.px[o] + lcd.px[o + 1] + lcd.px[o + 2] > 60) {
        ink += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  // S04-03: ink is 6308 with 180-degree multiply parts darkening border pixels
  assert.equal(ink, 6308);
  assert.deepEqual([minX, minY, maxX, maxY], [89, 231, 207, 320]);
});

test('rop2 opening still: non-fx 180-degree wides keep the historical fold (other chains unknowable)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  const plans = flowerPlans(resolver, realMeta, 0);
  const bl = plans[0].parts.find((part) => part.op === 'drawEffect' && part.angle === 180);
  assert.ok(bl, 'expected a 180-degree quad in the cell');
  const tile = decodeStaged(realMeta(0)[0].src);
  // Same part through the shared rasterizer under a NON-fx caller label
  // (room/menu/title chains read their own stack garbage at @0x4b320, so the
  // port keeps painting them folded — status quo, see the audit).
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before = Uint8ClampedArray.from(lcd.px);
  const result = paintWidePartOp(lcd.ctx, bl, tile, undefined, 'room');
  assert.equal(result.skipped, undefined);
  assert.equal(result.audit.mirrorX, false);
  assert.equal(result.audit.mirrorY, true);
  assert.deepEqual(changedBox(before, lcd.px, LCD_W, LCD_H), [85, 275, 63, 63]);
  assert.ok(countAlpha(lcd.px, (a) => a === 255) > 0);
});
});

// --- tests/rop2-options.test.js ---
await __suiteDescribe("rop2-options", async () => {
/** RoP2 OPTIONS state policy contract (src/game/rop2/options.js): the exact
 *  engine option fields, domains, defaults, apply-intents, keyLR cycling and
 *  feedback — pinned to cited native addresses — PLUS the persistence
 *  round-trip through the COMMITTED saves.js "sob" codec (encodeOptionSave /
 *  decodeOptionSave are reused, never re-laid out). Spec:
 *  .analysis/rop2/spec-port/options-secondary.md. Pure node:test. */

/* ------------------------------------------------------------- the table -- */

test('engine fields: 8 rows sOUND..gameDataManage, _iOptionMaxSel @0x8d324 deepEqual [6,2,2,5,2,2,2,0]', () => {
  assert.deepEqual([...RO_P2_OPTION_ROWS], ['sound', 'bgm', 'sfx', 'speed', 'mapEffect', 'vibration', 'textMode', 'gameDataManage']);
  assert.deepEqual([...OPTION_MAX], [6, 2, 2, 5, 2, 2, 2, 0]); // .data 06 00 00 00 02.. 02.. 05.. 02.. 02.. 02.. 00
  assert.deepEqual([...OPTION_LABEL_IDS], [2, 3, 4, 5, 6, 7, 8, 9]);            // t/T_SYS via OptMenu_Render 0x49110
  assert.deepEqual({ ...OPTION_WIDGET_TEXT_IDS }, { on: 10, off: 11, basic: 12, word: 13 }); // 0x4949c/0x494a0/0x492e8/0x492ec
  assert.equal(IS_SND_VOL_ONOFF_MODE, 1); // MainFrame_Initialize 0x5c114 mov r5,#1 / 0x5c12c strb — UNCONDITIONAL
});

test('speed -> fps: LIVE table _iOptionSpeed_Set1 @0x8d488 = {7,10,13,16,19}; frame periods {142,100,76,62,52}; Set2 @0x8d490 is DEAD', () => {
  assert.deepEqual([...OPTION_SPEED_FPS], [7, 10, 13, 16, 19]);
  assert.deepEqual([...OPTION_SPEED_PERIOD_MS], [142, 100, 76, 62, 52]);
  assert.equal(OPTION_SPEED_FPS.length, 5); // OPTION_MAX[3] = 5 values
});

test('first-run defaults (OptMenu_setFirst @0x4681c under on/off mode): [1,1,1,4,0,1,0] for rows 0..6, row 7 RAM-only 0', () => {
  const s = createRoP2Options();
  assert.deepEqual([...s.values], [1, 1, 1, 4, 0, 1, 0, 0]);
  assert.deepEqual([...OPTION_DEFAULTS], [1, 1, 1, 4, 0, 1, 0, 0]);
  assert.equal(s.before, null); // _iOptBefSel is only armed by OptMenu_synch @0x45a38
  assert.throws(() => createRoP2Options([1, 1, 1, 9, 0, 1, 0, 0]), /row 3 value 9 outside 0\.\.4/); // domain enforced
});

/* ---------------------------------------------------------- apply policy -- */

test('applyOptionValue emits EXACTLY the OptMenu_setValue @0x46788 jump-table effects, one intent shape per row', () => {
  const s = createRoP2Options();
  assert.deepEqual(applyOptionValue(s, 0, 0).intents, [{ type: 'masterVolume', level: 0, audible: false }]);     // SM_SetVolume(v*20) 0x467cc/0x467dc
  assert.deepEqual(applyOptionValue(s, 0, 1).intents, [{ type: 'masterVolume', level: 20, audible: true }]);
  assert.deepEqual(applyOptionValue(s, 1, 0).intents, [{ type: 'bgmEnabled', enabled: false }]);                 // SM_SetPlayBGM 0x467e0->0x71144
  assert.deepEqual(applyOptionValue(s, 2, 1).intents, [{ type: 'sfxEnabled', enabled: true }]);                  // SM_SetPlayEff 0x467ec->0x71164
  assert.deepEqual(applyOptionValue(s, 3, 4).intents, [{ type: 'frameRate', fps: 19, periodMs: 52 }]);           // MyTimer_changeDefaultFps 0x467f8->0x68b0c
  assert.deepEqual(applyOptionValue(s, 4, 1).intents, [{ type: 'mapEffectsEnabled', enabled: true }]);           // nothing in setValue — flag read by the map painter
  assert.deepEqual(applyOptionValue(s, 5, 0).intents, [{ type: 'vibrationEnabled', enabled: false }]);           // SM_SetVibrator 0x467c0->0x71124
  assert.deepEqual(applyOptionValue(s, 6, 1).intents, [{ type: 'textMode', mode: 'word' }]);                     // 기본/단어, renderer policy
  assert.deepEqual(applyOptionValue(s, 7, 0).intents, []);                                                      // past the table @0x467a4 — EXCLUDED row, NO effect
});

test('domains are enforced fail-closed (OPTION_MAX @0x8d324), and row 7 never changes', () => {
  const s = createRoP2Options();
  assert.throws(() => applyOptionValue(s, 1, 2), /row 1 value 2 outside 0\.\.1/);
  assert.throws(() => applyOptionValue(s, 3, 5), /row 3 value 5 outside 0\.\.4/);
  assert.throws(() => applyOptionValue(s, 8, 0), RangeError);
  assert.throws(() => optionIntents(3, 9), /speed index/);
  assert.equal(optionWidgetKind(0), 'onoff'); // the ONLY reachable mode (IS_SND_VOL_ONOFF_MODE)
  assert.equal(optionWidgetKind(3), 'level');
  assert.equal(optionWidgetKind(6), 'textmode');
  assert.equal(optionWidgetKind(7), 'none');
});

/* ------------------------------------------------------------- cycling ---- */

test('keyLR cycling @0x46970: RIGHT (v+1)%max and LEFT (v+max-1)%max wrap for rows 1..6; row 0 is max(0,1-v) BOTH ways', () => {
  const s = createRoP2Options();
  for (const row of [1, 2, 4, 5, 6]) {
    const max = OPTION_MAX[row];
    for (let v = 0; v < max; v += 1) {
      const start = applyOptionValue(s, row, v).state;
      assert.equal(cycleOption(start, row, 'right').state.values[row], (v + 1) % max, `row ${row} v ${v} right`);
      assert.equal(cycleOption(start, row, 'left').state.values[row], (v + max - 1) % max, `row ${row} v ${v} left`);
    }
  }
  const speed3 = applyOptionValue(s, 3, 0).state;
  assert.equal(cycleOption(speed3, 3, 'right').state.values[3], 1);
  assert.equal(cycleOption(speed3, 3, 'left').state.values[3], 4); // (0+5-1)%5
  // Row 0 SOUND: 0<->1 toggle in BOTH directions (0x469c0-0x469c8), never reaches 2..5:
  let v0 = applyOptionValue(s, 0, 0).state;
  v0 = cycleOption(v0, 0, 'right').state; assert.equal(v0.values[0], 1);
  v0 = cycleOption(v0, 0, 'right').state; assert.equal(v0.values[0], 0);
  v0 = cycleOption(v0, 0, 'left').state; assert.equal(v0.values[0], 1);
  assert.throws(() => cycleOption(s, 7, 'right'), /row 7 never cycles/); // _iOptionMaxSel[7]=0 — EXCLUDED network row
  assert.throws(() => cycleOption(s, 2, 'up'), /direction/);
});

test('keyLR feedback on the NEW value: row 0 always SM_PlayMenu; rows 1/2 only when new == 1; row 5 vibrates 500 ms (0x469e4/0x46a58/0x46b3c mov r0,#0x1f4)', () => {
  const s = createRoP2Options();
  assert.deepEqual(cycleOption(s, 0, 'right').feedback, [{ type: 'menuSfx' }]);
  assert.deepEqual(cycleOption(s, 0, 'left').feedback, [{ type: 'menuSfx' }]); // even landing on 0
  const bgm0 = applyOptionValue(s, 1, 0).state;
  assert.deepEqual(cycleOption(bgm0, 1, 'right').feedback, [{ type: 'menuSfx' }]);   // lands on 1
  assert.deepEqual(cycleOption(s, 1, 'right').feedback, []);                          // 1 -> 0: silent
  const sfx0 = applyOptionValue(s, 2, 0).state;
  assert.deepEqual(cycleOption(sfx0, 2, 'left').feedback, [{ type: 'menuSfx' }]);     // LEFT also lands on 1 via wrap
  const on0 = applyOptionValue(s, 5, 0).state;
  assert.deepEqual(cycleOption(on0, 5, 'right').feedback, [{ type: 'vibrate', ms: VIBRATE_PULSE_MS }]);
  assert.equal(VIBRATE_PULSE_MS, 500);
  assert.deepEqual(cycleOption(s, 3, 'right').feedback, []);   // speed: no menu SFX, no pulse
  assert.deepEqual(cycleOption(s, 4, 'right').feedback, []);
  assert.deepEqual(cycleOption(s, 6, 'right').feedback, []);
});

/* ---------------------------------------------------------- persistence -- */

test('THE 12-byte "sob" record reuses the COMMITTED saves.js codec — options[0..6] bytes 0..6, _switchEnd LE bytes 7..10, consent byte 11 = 0', () => {
  assert.equal(OPTION_SAVE_BYTES, 12); // MX_sdSaveData("sob",buf,0xc) @0x46704
  const s = createRoP2Options([1, 0, 1, 3, 0, 1, 1, 0]);
  const bytes = encodeSob(s, [0x11, 0x22, 0x33, 0x44]);
  assert.equal(bytes.length, 12);
  assert.deepEqual(Array.from(bytes.slice(0, 7)), [1, 0, 1, 3, 0, 1, 1]); // OptMenu_saveFile @0x466b0 loop cmp r3,#7
  assert.deepEqual(Array.from(bytes.slice(7, 11)), [0x11, 0x22, 0x33, 0x44]); // @0x466cc memcpy _switchEnd,4
  assert.equal(bytes[11], 0); // _iDidAgreeSmsCnt @0x466ec — EXCLUDED consent: ALWAYS 0
  // The codec is the SINGLE layout source — options.js must round-trip through it unchanged:
  assert.deepEqual(decodeOptionSave(encodeOptionSave(toSobProfile(s, [1, 2, 3, 4]))).options, [1, 0, 1, 3, 0, 1, 1]);
  const back = decodeSob(bytes);
  assert.deepEqual(back.options, [1, 0, 1, 3, 0, 1, 1]);
  assert.deepEqual(back.endings, [0x11, 0x22, 0x33, 0x44]);
  assert.equal(back.smsAgreeCount, 0);
});

test('loadRoP2Options applies rows 0..6 through setValue on every path (OptMenu_ReadFile @0x4691c loop cmp r6,#7) and round-trips the state', () => {
  const s = createRoP2Options([0, 1, 0, 2, 1, 0, 1, 0]);
  const bytes = encodeSob(s, [9, 8, 7, 6]);
  const loaded = loadRoP2Options(bytes);
  assert.equal(loaded.defaulted, false);
  assert.deepEqual([...loaded.state.values], [0, 1, 0, 2, 1, 0, 1, 0]); // row 7 NEVER read from the file
  assert.deepEqual(loaded.endings, [9, 8, 7, 6]);
  const types = loaded.intents.map((i) => i.type);
  assert.deepEqual(types, ['masterVolume', 'bgmEnabled', 'sfxEnabled', 'frameRate', 'mapEffectsEnabled', 'vibrationEnabled', 'textMode']);
  assert.equal(loaded.intents.length, 7); // indices 0..6, one apply each — byte 7 of the array is RAM-only
  assert.deepEqual(loaded.intents[3], { type: 'frameRate', fps: 13, periodMs: 76 }); // speed index 2
});

test('absent / corrupt / out-of-domain records fall back to the FIRST-RUN defaults + reset ending bits (0x468f0 blt -> setFirst @0x4681c), and STILL emit the 7 apply intents', () => {
  for (const bad of [null, undefined, Uint8Array.from([1, 2, 3]), Uint8Array.from([1, 1, 1, 9, 0, 1, 0, 0, 0, 0, 0, 0]), 'sob']) {
    const loaded = loadRoP2Options(bad);
    assert.equal(loaded.defaulted, true, `fallback for ${String(bad)}`);
    assert.deepEqual([...loaded.state.values], [...OPTION_DEFAULTS]);
    assert.deepEqual(loaded.endings, [0, 0, 0, 0]); // GameData_InitEndSwitch half of setFirst
    assert.equal(loaded.intents.length, 7);
  }
});

test('ifChangeThenSave @0x46724: writes NOTHING while the 8 RAM bytes equal the synch @0x45a38 copy, writes ONE record on any diff', () => {
  const s0 = createRoP2Options();
  const opened = synchOptions(s0); // OptMenu_synch runs at menu OPEN
  assert.deepEqual(ifChangeThenSave(opened, [0, 0, 0, 0]), { changed: false, bytes: null }); // clean close writes nothing
  const dirty = applyOptionValue(opened, 3, 0).state; // change DURING the session (before stays armed — applyOptionValue carries it)
  const r = ifChangeThenSave(dirty, [0, 0, 0, 0]);
  assert.equal(r.changed, true);
  assert.equal(r.bytes.length, 12);
  assert.equal(r.bytes[3], 0);
  // re-synch = the record landed; the same state is clean again:
  assert.deepEqual(ifChangeThenSave(synchOptions(dirty), [0, 0, 0, 0]), { changed: false, bytes: null });
  assert.throws(() => ifChangeThenSave(s0, [0, 0, 0, 0]), /synchOptions/); // _iOptBefSel must be armed first
});

test('POLICY: the options module is pure and never reaches the EXCLUDED network/SMS/cash surfaces outside comments', () => {
  const s = createRoP2Options();
  assert.deepEqual(optionIntents(7, 0), []); // 게임데이터관리 -> NetMenu path NOT ported
  assert.equal(toSobProfile(s, [1, 1, 1, 1]).smsAgreeCount, 0); // consent persisted as literal 0
  const src = fs2read('src/packs/rop2/domain/options.js');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.equal(/NetMenu|dsp|cash|rank/i.test(code), false);
  // smsAgreeCount is the saves.js codec FIELD NAME (required by OPTION_SAVE_FIELDS), not a consent feature:
  assert.equal(/MX_sdSaveData|localStorage|document\./.test(code), false); // pure — the host owns transport
  assert.throws(() => applyOptionValue(s, 7, 1), /row 7 value 1 outside/); // row 7 cannot even be set
});

function fs2read(rel) {
  return fs.readFileSync(new URL(`../${rel}`, __TESTS_URL), 'utf8');
}
});

// --- tests/rop2-own-b03-options-persist.test.js ---
await __suiteDescribe("rop2-own-b03-options-persist", async () => {
/** Pack-2 OWN options persistence across game-data management
 *  (Approved ROP2-B03).
 *
 *  Native rule: NetMenu_clearKey @0x6c8e4 (state 4 CLR) reopens
 *  OptMenu_OnMsgOpen(1,7), which always runs OptMenu_synch @0x45a38
 *  (0x46da8). OptMenu_synch copies the eight current bytes over
 *  _iOptBefSel (0x45a54-0x45a64), so the later OptMenu_ifChangeThenSave
 *  @0x46724 compares equal and skips saveFile — the APK loses the edit on
 *  restart. Owner-approved deviation ROP2-B03: the port keeps the original
 *  dirty snapshot, so the ordinary Options close persists the change.
 *
 *  The tests execute the real host/options.js and host/menus.js branches and
 *  then the real ifChangeThenSave reducer the close path uses.
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));

test('ROP2-B03 title Options: the data-management CLR return keeps the dirty snapshot', () => {
  const dirty = cycleOption(synchOptions(createRoP2Options()), 0, 'right').state; // sound ON -> OFF
  assert.equal(ifChangeThenSave(dirty).changed, true, 'the edit is dirty before the detour');
  const overlay = { sel: 0, state: dirty, netmanage: { netState: 4, cursor: 1 } };
  const paints = [];
  const c = {
    state: createRop2HostState({ patchPolicy: null }),
    patchPolicy: null,
    canvas: { dataset: {} },
    paintRoP2TitleOptions: () => { paints.push('paint'); },
    closeRoP2TitleOptions: () => { paints.push('close'); },
  };
  c.state.menu.optOverlay = overlay;
  c.state.input.keyLatch = null;

  assert.equal(applyRoP2TitleNetManage(c, { effect: 'options' }), 'options:netmanage-back');
  assert.equal(c.state.menu.optOverlay.netmanage, null, 'the net-manage leaf closed');
  assert.equal(c.state.menu.optOverlay.sel, 7, 'NetMenu_clearKey @0x6c8e0 -> OptMenu_OnMsgOpen(1,7) @0x46d60 selects row 7');
  assert.equal(paints.length, 0,
    'NetMenu_clearKey @0x6c880 -> OptMenu_OnMsgOpen(1,7) @0x46d60 defers painting to scheduled OptMenu_Render @0x49110');
  // Approved ROP2-B03: the before-bytes are NOT re-synchronised, so the
  // ordinary close (closeRoP2TitleOptions -> ifChangeThenSave) saves it.
  assert.equal(ifChangeThenSave(c.state.menu.optOverlay.state).changed, true,
    'closing Options after the data-management detour persists the edit');
  assert.equal(c.state.menu.optOverlay.state.values[0], 0, 'the native RAM value is kept');
});

test('ROP2-B03 in-game Options: the net-manage-options intent keeps the dirty snapshot', async () => {
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(4); // Options leaf
  for (let i = 0; i < 7; i += 1) menu.key('down');
  assert.equal(menu.snapshot().sel, 7);
  menu.key('OK');
  assert.equal(menu.snapshot().netmanage.netState, 4);
  const clr = menu.key('CLR');
  assert.deepEqual(clr.intent, { type: 'netmanage-options' });

  const dirty = cycleOption(synchOptions(createRoP2Options()), 0, 'right').state;
  const holder = { state: dirty };
  const c = {
    state: createRop2HostState({ patchPolicy: null }),
    patchPolicy: null,
    canvas: { dataset: {} },
  };
  c.state.menu.optLeaf = holder;

  await executeRoP2MenuIntent(c, clr.intent);
  assert.equal(ifChangeThenSave(c.state.menu.optLeaf.state).changed, true,
    'the host return keeps the edit visible to the leaf-exit ifChangeThenSave');
  assert.equal(c.state.menu.optLeaf.state.values[0], 0);
});
});

// --- tests/rop2-own-save-write-failure.test.js ---
await __suiteDescribe("rop2-own-save-write-failure", async () => {
/** Pack-2 OWN save write-failure notice (Approved ROP2-B02).
 *
 *  Native rule: SysMenu_ProcessSave @0x46514 runs GameData_SaveGame @0x41750
 *  (or GameData_SaveEndSwitch @0x414d4 for the collection kind) and then
 *  INSTALLS the done word + _saveStep 1 unconditionally (0x46574-0x46598 /
 *  0x465b8-0x465d0), even when MX_sdSaveData @0x2baf4 returns -1106
 *  (0x2bb94-0x2bb98). Owner-approved deviation ROP2-B02: the same native
 *  frame/popup/ack flow shows a failure word instead when the real write
 *  returns false; the completed word appears only after a successful write.
 *
 *  Every test drives the REAL host/save-flows.js functions and the real menu
 *  renderer.
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));

function makeWorldSaveHost({ saveOk }) {
  const canvas = { dataset: {} };
  const calls = { save: 0, status: [] };
  const c = {
    canvas,
    state: createRop2HostState({ patchPolicy: null }),
    patchPolicy: null,
    rop2: { content, playtimePaused: true, gameplayResumeAt: 0, chapterClockSampleAt: 0, lastClockSampleAt: 0 },
    rop2VmFn: () => () => {},
    runDigest: () => ({ mapId: 7 }),
    rop2Status: (text) => { calls.status.push(text); },
  };
  c.state.session.host = { saves: { saveRun: () => { calls.save += 1; return saveOk; } } };
  return {
    canvas,
    calls,
    quikSave: () => rop2WorldQuikSave(c),
    advance: () => rop2WorldSaveAdvance(c),
    step: () => c.state.save.worldSaveStep,
  };
}

test('ROP2-B02 native words: ProcessSave installs the done word regardless of the write result', () => {
  const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL));
  const u32 = (va) => BIN.readUInt32LE(va);
  assert.equal(u32(0x46560), 0xebffebdb, 'bl GameData_SaveEndSwitch @0x46560 (collection kind)');
  assert.equal(u32(0x4659c), 0xebffec6b, 'bl GameData_SaveGame @0x4659c (run kind)');
  assert.equal(u32(0x46578), 0xe3a00000, 'mov r0,#0 (popup bank) @0x46578');
  assert.equal(u32(0x4657c), 0xe3a0100f, 'mov r1,#0x0f 저장완료 @0x4657c');
  assert.equal(u32(0x46594), 0xe5c32000, 'strb #1 (_saveStep done) @0x46594');
  assert.equal(u32(0x2bb94), 0x03e05e45, 'mvneq r5,#0x450 @0x2bb94');
  assert.equal(u32(0x2bb98), 0x02455001, 'subeq r5,r5,#1 (-1106) @0x2bb98');
});

test('ROP2-B02 world quicksave: a rejected write shows 저장 실패 instead of 저장완료', () => {
  const h = makeWorldSaveHost({ saveOk: false });
  assert.equal(h.quikSave(), 'quicksave:saving');
  let popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 14, '저장중 stands before the write');
  assert.equal(popup.text, '저장중');
  h.advance(); // 3 -> 2: still no write
  assert.equal(h.calls.save, 0);
  assert.equal(h.step(), 2);
  h.advance(); // 2 -> 1 + the real write returns false
  assert.equal(h.calls.save, 1);
  assert.equal(h.step(), 1);
  popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 15, 'the native done popup slot is kept');
  assert.equal(popup.text, '저장 실패', 'Approved ROP2-B02 failure notice');
  assert.notEqual(popup.text, '저장완료', 'never claims success after a rejected write');
  assert.equal(h.canvas.dataset.rop2Quicksave, 'refused');
});

test('ROP2-B02 world quicksave: 저장완료 appears only after a successful write', () => {
  const h = makeWorldSaveHost({ saveOk: true });
  h.quikSave();
  h.advance();
  assert.notEqual(JSON.parse(h.canvas.dataset.rop2WorldSave).text, '저장완료');
  h.advance();
  assert.equal(h.calls.save, 1);
  const popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 15);
  assert.equal(popup.text, '저장완료');
  assert.equal(h.canvas.dataset.rop2Quicksave, 'saved');
});

function makeCollectionSaveHost({ saveOk }) {
  const canvas = { dataset: {} };
  const calls = { save: 0, profile: 0 };
  const c = {
    canvas,
    state: createRop2HostState({ patchPolicy: null }),
    patchPolicy: null,
    rop2: {
      content,
      collSaveBusy: false,
      collSavePopup: null,
      session: { exportProfile: () => ({ endings: [] }) },
    },
    rop2VmFn: () => () => {},
  };
  c.state.session.host = {
    saves: {
      flushCollectionSave: () => { calls.save += 1; return saveOk; },
      saveProfile: () => { calls.profile += 1; },
    },
  };
  return {
    canvas,
    calls,
    open: () => rop2CollectionQuikSaveOpen(c),
    advance: () => rop2CollectionSaveAdvance(c),
    step: () => c.state.save.collSaveStep,
  };
}

test('ROP2-B02 collection quicksave: a rejected SaveEndSwitch shows 콜렉션 저장 실패', () => {
  const h = makeCollectionSaveHost({ saveOk: false });
  assert.equal(h.open(), true);
  // S17-R3-03: QuikSave_OnMsgOpen @0x45b08 only installs the popup state inside
  // the op70 EventMgr_Render; QuikSave_Render @0x465e4 first paints on the next
  // frame after ProcessSave 3->2.
  assert.equal(h.canvas.dataset.rop2WorldSave, 'idle', 'op70 frame paints the EventMgr background');
  h.advance();
  assert.equal(h.calls.save, 0);
  let popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 18, '콜렉션 저장중 before the write');
  assert.equal(popup.text, '콜렉션 저장중');
  h.advance();
  assert.equal(h.calls.save, 1);
  assert.equal(h.calls.profile, 1, 'the profile-only fallback still runs');
  popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 19);
  assert.equal(popup.text, '콜렉션 저장 실패');
  assert.equal(h.canvas.dataset.rop2CollectionSave, 'refused');
});

test('ROP2-B02 collection quicksave: 콜렉션 저장완료 only after a successful write', () => {
  const h = makeCollectionSaveHost({ saveOk: true });
  h.open();
  h.advance();
  h.advance();
  assert.equal(h.calls.save, 1);
  assert.equal(h.calls.profile, 0);
  const popup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(popup.id, 19);
  assert.equal(popup.text, '콜렉션 저장완료');
  assert.equal(h.canvas.dataset.rop2CollectionSave, 'saved');
});

function makeMenuSaveHost({ saveOk }) {
  const menu = createRoP2NativeMenu({ getContent: () => content });
  const calls = { save: 0, status: [] };
  const c = {
    canvas: { dataset: {} },
    state: createRop2HostState({ patchPolicy: null }),
    patchPolicy: null,
    runDigest: () => ({}),
    rop2Status: (text) => { calls.status.push(text); },
  };
  c.state.menu.active = menu;
  c.state.session.host = { saves: { saveRun: () => { calls.save += 1; return saveOk; } } };
  return { menu, calls, commit: () => rop2MenuSaveCommitFrame(c) };
}

test('ROP2-B02 system/notebook save: a rejected run write renders 저장 실패 in the native popup', () => {
  const h = makeMenuSaveHost({ saveOk: false });
  const { menu } = h;
  menu.open(5); // System leaf
  menu.key('down'); // row 1: 저장하기
  assert.equal(menu.snapshot().sel, 1);
  menu.key('OK');
  assert.equal(menu.snapshot().saveStep, 3);

  h.commit(); // 3 -> 2: 저장중, nothing written
  assert.equal(h.calls.save, 0);
  assert.equal(menu.snapshot().saveStep, 2);
  h.commit(); // 2 -> 1: real write returns false
  assert.equal(h.calls.save, 1);
  const snap = menu.snapshot();
  assert.equal(snap.saveStep, 1, 'native done step / ack flow is kept');
  assert.equal(snap.saveFailed, true, 'Approved ROP2-B02 marks the rejected write');

  const plan = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const labels = plan.draws.filter((d) => d.kind === 'opt-label').map((d) => d.text);
  assert.ok(labels.includes('저장 실패'), 'the native popup shows the failure word');
  assert.ok(!labels.includes('저장완료'), 'no success acknowledgement after a rejected write');
});

test('ROP2-B02 system/notebook save: success keeps the native 저장완료 popup', () => {
  const h = makeMenuSaveHost({ saveOk: true });
  const { menu } = h;
  menu.open(5);
  menu.key('down');
  menu.key('OK');
  h.commit();
  h.commit();
  const snap = menu.snapshot();
  assert.equal(snap.saveStep, 1);
  assert.equal(snap.saveFailed, false);
  const labels = describeRoP2MenuDraw(snap, { inventory: [] }, content)
    .draws.filter((d) => d.kind === 'opt-label').map((d) => d.text);
  assert.ok(labels.includes('저장완료'));
  assert.ok(!labels.includes('저장 실패'));
});
});

// --- tests/rop2-p2l9-r4-02-show-boundary.test.js ---
await __suiteDescribe("rop2-p2l9-r4-02-show-boundary", async () => {
/**
 * P2L9-NAT-01 — resumed-frame clock boundaries.
 *
 * GameFrame_ShowNotify @0x43138 calls PlaytimePause(0) @0x43148 (currentTime
 * @0x42fc8) then TimerPause(0) @0x43154 (currentTime @0x430f4).
 * MainFrame_ShowNotify @0x5c078 then calls MyTimer_setTimer. MC_knlSetTimer
 * @0x79bb4 reads currentTime again and stores sample+10 at @0x79bd8.
 * MIDASKernelManager::timerLoop @0x80a6c reads currentTime after that arm;
 * now+10 > deadline at @0x80a98 is strict (gate == arm rejects, gate == arm+1 admits).
 *
 * During minigame loading, resumeGuestForActivity (classes.dex @0x3d224) only
 * requestRender. resumeGuestOnGlThreadIfNeeded runs on the next onDrawFrame
 * @0x3cfac, before NativeBridge.frame @0x3cfb2.
 */


function harness(idle = true) {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = idle ? null : 'dialogue';
  session.game.playTimeMs = 1000;
  session.playTimePaused = idle;
  session.game.timer2 = { loaded: true, limitMs: 600000, elapsedMs: 1000, paused: idle };
  let values = [];
  let fallback = 0;
  const reads = [];
  const events = [];
  const ctx = {
    state: createRop2HostState({ patchPolicy: null }),
    nowMs() { const sample = values.length ? values.shift() : fallback; reads.push(sample); return sample; },
    gate: { isCurrent: () => true },
    token: 1,
    document: { hidden: false },
    rop2: {
      session, playtimePaused: idle, gameplayResumeAt: 0, chapterClockSampleAt: 0,
      lastClockSampleAt: 0, selectClockSampleAt: 0, menuLoading: null, visibilityGen: 0,
      appHidden: true, resumeShowPending: false,
    },
    rop2VmFn: (name) => session[name],
    rop2GameSlice: () => { events.push('guest'); return true; },
    rop2PaintFrame: () => {},
    rop2FlushDeferredInputs: () => {},
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
    hostCtx: {},
    canvas: { dataset: {} },
    renderer: { present: () => events.push('present'), presentation: { invalidate() {} } },
  };
  ctx.state.session.gameStarted = true;
  ctx.state.frame.appHidden = true;
  ctx.state.session.host = {
    audio: { resume: () => events.push('audio'), suspend: () => {}, handle: () => {} },
    title: {
      showNotify: () => {}, hideNotify: () => {}, networkHide: () => {}, flushHostFrameTail: () => {},
    },
  };
  ctx.state.menu.active = { isOpen: () => false, networkHide: () => {} };
  return {
    ctx, reads, events,
    setSamples(samples, last = samples.at(-1)) { values = [...samples]; fallback = last; },
  };
}

test('P2L9-NAT-01 idle resume keeps four clock reads and admits gate == arm+1', async () => {
  const h = harness(true);
  rop2OnAppShow(h.ctx);
  h.setSamples([20000, 20003, 20007, 20008]);
  // rop2Pump's argument is the pre-show sample. timerLoop must not use it.
  const admitted = await rop2FrameOwnerOnce(h.ctx, 19999);
  // The admitted frame's after-paint re-arm (@0x68b6c/@0x79bb4) reads the clock again.
  assert.deepEqual(h.reads.slice(0, 4), [20000, 20003, 20007, 20008]);
  assert.equal(h.ctx.rop2.gameplayResumeAt, 20000, 'PlaytimePause(0) @0x42fc8');
  assert.equal(h.ctx.rop2.chapterClockSampleAt, 20003, 'TimerPause(0) @0x430f4');
  assert.equal(admitted, true, 'fresh gate 20008 admits (20018 > 20017)');
  assert.equal(h.ctx.state.frame.lastSample, 20008, 'the admitted frame starts at the fresh gate sample');
  assert.deepEqual(h.events, ['audio', 'guest', 'present']);
  rop2ResumeInputFrameDone(h.ctx);
  assert.equal(h.ctx.state.frame.resumeInputHeld, false, 'S23-R4-02 post-frame owner clears the resume input hold');
});

test('P2L9-NAT-01 idle arm millisecond rejects, including a later call at that same time', async () => {
  const h = harness(true);
  rop2OnAppShow(h.ctx);
  h.setSamples([20000, 20003, 20007, 20007]);
  const first = await rop2FrameOwnerOnce(h.ctx, 19999);
  assert.equal(h.ctx.state.frame.due, 20017);
  assert.equal(first, false, 'gate == arm does not pass now+10 > deadline');
  h.setSamples([20007], 20007);
  const next = await rop2FrameOwnerOnce(h.ctx, 20007);
  assert.equal(next, false, 'a second host call at the arm millisecond is still early');
  assert.deepEqual(h.events, ['audio']);
});

test('P2L9-NAT-01 event resume samples the gate after the arm', async () => {
  const h = harness(false);
  rop2OnAppShow(h.ctx);
  h.setSamples([20000, 20007, 20008]);
  const admitted = await rop2FrameOwnerOnce(h.ctx, 19999);
  assert.deepEqual(h.reads.slice(0, 3), [20000, 20007, 20008]);
  assert.equal(admitted, true, 'fresh gate 20008 admits; the pre-show 19999 argument does not');
  assert.equal(h.ctx.state.frame.lastSample, 20008, 'the admitted frame starts at the fresh gate sample');
  assert.deepEqual(h.events, ['audio', 'guest', 'present']);
});

test('P2L9-NAT-01 minigame-loading show waits for the next host frame', async () => {
  const h = harness(false);
  const ctx = h.ctx;
  ctx.state.frame.appHidden = false;
  ctx.rop2.appHidden = false;
  ctx.rop2.miniMounting = true;
  ctx.rop2.session.wait = 'minigame';
  ctx.state.frame.busy = true;
  h.setSamples([], 1000);
  rop2OnAppHide(ctx);
  rop2OnAppShow(ctx);
  assert.deepEqual(Array.from(ctx.rop2.miniLoadInputs, (item) => item.kind), ['hide', 'show']);
  ctx.state.mini.active = { state: createMiniGame(6, { nowMs: 1000, rng: () => 0 }), clockMs: 1000, slices: 0 };
  ctx.rop2.miniMounting = false;
  h.setSamples([], 1050);
  h.events.length = 0;
  for (const input of ctx.rop2.miniLoadInputs) input.exec();
  assert.equal(ctx.state.frame.due, 0, 'loading-frame tail does not arm MyTimer');
  assert.equal(ctx.state.frame.resumeShowPending, true, 'show stays parked');
  assert.deepEqual(h.events, [], 'audio stays stopped on the loading frame');
  ctx.state.frame.busy = false;
  h.setSamples([], 1060);
  const admitted = await rop2FrameOwnerOnce(ctx, 1060);
  assert.equal(admitted, false, 'show-frame gate equals the arm and rejects');
  assert.equal(ctx.state.frame.due, 1070, 'deadline is the next frame arm plus 10 ms');
  assert.deepEqual(h.events, ['audio']);
});
});

// --- tests/rop2-p2l9b-original-bug-markers.test.js ---
await __suiteDescribe("rop2-p2l9b-original-bug-markers", async () => {
/** P2L9-MRK-01 / P2L9-MRK-02: restore ORIGINAL-BUG markers dropped by integration:
 *   - P2-S07-R4-02: Collection_Render @0x7467c leaves unselected row 2 grey (0x4c4c4c) in HF pen.
 *   - P2-S18-09: MiniGame_SetElementFunc @0x67d40 installs GameFrame notify pair.
 *   - P2-S02-R2-V01: op48 map-title banner (case 0x30 @0x3ec18 -> GameFrame_loadTitleImg @0x442fc)
 *     is an active EventMgr owner with sound-only notify pair @0x5c01c/@0x5bfe8.
 *
 *  Native libroomofprey2.arm32:
 *   - Collection_Render @0x7467c / ResReQ_Render @0x74cf8
 *   - MiniGame_SetElementFunc @0x67d40 -> MainFrame_ElementAt @0x5b980
 *   - EventMgr_onFunctions @0x3ec18 / EventMgr_OnMsgEvent @0x39b9c
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('P2L9-MRK-01 / P2L9-MRK-02 native ELF words: Collection_Render leaves 0x4c4c4c, MiniGame_SetElementFunc installs GameFrame notify pair, and EventMgr_OnMsgEvent installs SM pair', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // Collection_Render @0x7467c HF_SetColor and literal 0x4c4c4c @0x7490c
  assert.equal(bin.readUInt32LE(0x7490c), 0x004c4c4c, 'Collection_Render literal @0x7490c == 0x4c4c4c');
  assert.equal(branchTarget(bin, 0x7467c), 0x52c50, 'bl HF_SetColor @0x7467c');
  assert.equal(branchTarget(bin, 0x74cf8), 0x55188, 'bl HF_DrawTextAnchorH2 @0x74cf8 (Saved body before pen reset)');
  assert.equal(branchTarget(bin, 0x74d2c), 0x52c50, 'bl HF_SetColor @0x74d2c (white reset after body)');

  // MiniGame_SetElementFunc @0x67d40 -> bl MainFrame_ElementAt @0x5b980
  assert.equal(branchTarget(bin, 0x67d88), 0x5b980, 'MiniGame_SetElementFunc @0x67d88 bl MainFrame_ElementAt');
  // GameFrame_HideNotify @0x43158 -> SM_StopSound @0x714f4, PlaytimePause @0x42f98, TimerPause @0x430c0
  assert.equal(branchTarget(bin, 0x4315c), 0x714f4, 'GameFrame_HideNotify bl SM_StopSound');
  assert.equal(branchTarget(bin, 0x43164), 0x42f98, 'GameFrame_HideNotify bl PlaytimePause');
  assert.equal(branchTarget(bin, 0x43170), 0x430c0, 'GameFrame_HideNotify b TimerPause');

  // EventMgr_onFunctions case 0x30 @0x3ec18 -> bl GameFrame_loadTitleImg @0x442fc
  assert.equal(branchTarget(bin, 0x3ec24), 0x442fc, 'EventMgr_onFunctions @0x3ec24 bl GameFrame_loadTitleImg');
  // EventMgr_OnMsgEvent @0x39b9c -> bl MainFrame_ElementAt @0x5b980
  assert.equal(branchTarget(bin, 0x39bec), 0x5b980, 'EventMgr_OnMsgEvent @0x39bec bl MainFrame_ElementAt');
});

test('P2L9-MRK-01 / P2L9-MRK-02 markers: collection-hub.js and frame-loop.js contain restored ORIGINAL-BUG markers', () => {
  const hubSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'ui', 'collection-hub.js'), 'utf8');
  assert.match(
    hubSrc,
    /\/\/\s*ORIGINAL-BUG\s+P2-S07-R4-02:\s*Collection_Render\s+@0x7467c\s+leaves\s+unselected\s+row\s+2\s+grey\s+\(0x4c4c4c\)\s+in\s+process\s+HF\s+pen\s+for\s+unrendered\s+ResReQ\s+Saved\s+body/,
    'collection-hub.js must carry ORIGINAL-BUG P2-S07-R4-02 marker',
  );

  const frameSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');
  assert.match(
    frameSrc,
    /\/\/\s*ORIGINAL-BUG\s+P2-S18-09\s*\/\s*P2-S18-R4-V01:\s*the\s+ctx\s+deadline\s+keeps\s+running/,
    'frame-loop.js must carry ORIGINAL-BUG P2-S18-09 marker',
  );

  // P2-S02-R2-V01: the op48 title wait is an ACTIVE EventMgr owner in the
  // modular frame loop (the same hidden-gap charge as screenFx), so the
  // marker lives with that owner rather than the retired index.js body.
  assert.match(
    frameSrc,
    /the\s+op48\s+title\s+wait\s+joins\s+them[\s\S]{0,200}?snap\.wait\s*===\s*'title'/,
    'frame-loop.js must carry ORIGINAL-BUG P2-S02-R2-V01 op48 active-owner behavior',
  );
  assert.match(
    frameSrc,
    /function\s+accrueRop2HiddenEventClockAtShow\(c,\s*showAt,\s*snapForShow\)/,
    'frame-loop.js must charge the op48 banner hidden interval through the EventMgr clock owner',
  );
});

test('P2L9-MRK-01 production path: Collection hub paint publishes grey #4c4c4c to shared hfPen', () => withStrictOriginalRoP2(() => {
  const hfPen = { color: '#ffffff' };
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, fillRect() {}, fillText() {}, drawImage() {},
    measureText: () => ({ width: 0 }),
    set fillStyle(v) {}, set globalAlpha(v) {}, set strokeStyle(v) {}, set font(v) {},
  };
  const content = {
    chars: [{ id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
    charById: new Map([[0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }]]),
    profiles: [{ id: 0, char: 0, subject: '신분', body: '경찰관이다.' }],
    profileById: new Map([[0, { id: 0, char: 0, subject: '신분', body: '경찰관이다.' }]]),
    keywords: [{ id: 0, category: 0, subject: '강성중', dsc: '강성중' }],
    keywordById: new Map([[0, { id: 0, category: 0, subject: '강성중', dsc: '강성중' }]]),
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `엔딩 ${id + 1}`, outline: `엔딩 ${id + 1}`, dsc: `설명 ${id + 1}` })),
    textBanks: {
      't/T_MAINM': {
        entries: {
          0: '처음부터', 1: '이어하기', 2: '옵션', 3: '컬렉션',
          13: '컬렉션', 16: '등장인물', 17: '키워드', 18: '엔딩', 36: '저장했습니다.',
        },
      },
    },
  };
  const hostCtx = {
    ctx,
    canvas,
    hfPen,
    content: () => content,
    session: { game: { charListUp: [] }, snapshot: () => ({}) },
    assets: () => ({ banks: {}, sprites: {} }),
    publish() {},
  };
  const hub = createRoP2CollectionHubAdapter(hostCtx);
  hub.mount();
  hub.paint();
  assert.equal(hfPen.color, '#4c4c4c', 'Collection paint must leave #4c4c4c in hfPen.color');
}));

test('P2L9-MRK-01 production path: timed minigame keeps accruing clockMs across hide/show', async () => {
  const e = timedHost({ start: 5000, head: 10000 });
  e.frame();
  assert.equal(e.state.timer.startMs, 5000);
  e.h.onHide();
  e.now = 9000;
  e.h.onShow();
  await e.h.sandbox.rop2FrameOwnerOnce(9000);
  assert.equal(e.h.getMini().clockMs, 9000, 'hidden interval must accrue onto minigame clockMs');
  assert.equal(e.state.timer.paused, false, 'ctx timer is not paused by GameFrame_HideNotify');
});
});

// --- tests/rop2-pump-one-frame.test.js ---
await __suiteDescribe("rop2-pump-one-frame", async () => {
/** S21-06 — one browser frame delivery runs at most one native game frame.
 *
 * NATIVE MIDASKernelManager_timerLoop @0x80a48: a due one-shot timer is
 * unset at 0x80ab0 and enqueued once at 0x80ac4; the queue-tail snapshot at
 * 0x80ad0 bounds that delivery, so a re-armed timer cannot replay.
 * timerCB @0x68c60/0x68c80/0x68c84 calls MainFrame_Process once and
 * MainFrame_Render once, then MyTimer_setTimerAfterPaint @0x68b64 computes
 * the next delay as the period minus this callback's execution time
 * (0x68b80-0x68b94) and clamps it to at least 10 ms (0x68bc8-0x68bd8).
 * A 208 ms late delivery therefore advances one frame, not four.
 *
 * The test drives the production rAF pump and its one-shot frame owner from
 * host/frame-loop.js (the same seam the S18 pump tests drive).
 */

const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };

function makePump() {
  const rec = { slices: [], paints: 0 };
  let clock = 0;
  setRoP2FrameSliceMs(52);
  const c = {
    state: createRop2HostState({ patchPolicy: null }),
    gate: { isCurrent: () => true },
    token: 's21',
    nowMs: () => clock,
    rop2: {},
    rop2GameSlice: (ms) => { rec.slices.push(ms); return true; },
    rop2PaintFrame: () => { rec.paints += 1; },
    canvas: { dataset: {} },
    renderer: { present: () => {}, presentation: { invalidate() {} } },
  };
  return { rec, c, pump: () => rop2Pump(c), setClock: (v) => { clock = v; } };
}

test('S21-06 a 208 ms late rAF delivery advances exactly one game slice', async () => {
  const { rec, c, pump, setClock } = makePump();
  setClock(1000);
  pump(); // anchor
  await flush();
  assert.equal(rec.slices.length, 0, 'the first callback only anchors the clock');
  setClock(1208);
  pump(); // one 208 ms delivery (four 52 ms periods)
  await flush();
  assert.equal(rec.slices.length, 1, 'timerCB @0x68c80/0x68c84 processes and renders once');
  assert.equal(rec.paints, 1, 'one admitted frame paints once');
  assert.equal(rec.slices[0], 208, 'the wall clocks bank the real interval, not four replayed frames');
  assert.ok(c.state.frame.due > 1208, 'the next timer is re-armed from the completed frame');
  // A second callback in the same wall millisecond cannot replay the frame.
  pump();
  await flush();
  assert.equal(rec.slices.length, 1, 'the re-armed one-shot timer is not due yet');
  assert.equal(rec.paints, 1);
});

test('S21-06 a 520 ms stall neither replays frames nor loses wall time', async () => {
  const { rec, pump, setClock } = makePump();
  setClock(1000);
  pump();
  await flush();
  setClock(1520);
  pump(); // raw 520 ms
  await flush();
  assert.equal(rec.slices.length, 1, 'still one process/render pair');
  assert.equal(rec.slices[0], 520, 'the whole stall interval is banked once');
  assert.equal(rec.paints, 1);
});

test('S21-06 normal high-refresh cadence still keeps the 52 ms slice pitch', async () => {
  const { rec, pump, setClock } = makePump();
  for (let t = 0; t <= 1040; t += 16) {
    setClock(t);
    pump();
    await flush();
  }
  // First unset timer at t=0 uses MyTimer_setTimer +10 ms (@0x68c04 -> fires at
  // t=16 with initial nominal period 52 while lastSample===0), then
  // MyTimer_setTimerAfterPaint @0x68b64 arms +52 ms; timerLoop @0x80a98 admits
  // up to 9 ms early (3 * 16 = 48 ms pitch -> 21 more slices over 1024 ms).
  assert.equal(rec.slices[0], 52, 'first callback admitted at t=16 under +10 ms initial timer');
  assert.deepEqual([...new Set(rec.slices.slice(1))], [48], 'every subsequent callback keeps the 52 ms pitch (48 ms rAF admission)');
  assert.equal(rec.slices.length, 22, `normal cadence slices=${rec.slices.length}`);
});
});

// --- tests/rop2-quickmenu-art-gate.test.js ---
await __suiteDescribe("rop2-quickmenu-art-gate", async () => {
/** S21-21 / S22-V02 — the quick menu's art gate holds only the panel PAINT.
 *
 * NATIVE GameFrame_loadRes @0x44cc8 calls GameMenu_LoadRes @0x4a17c
 * synchronously before Map_loadMap @0x44d14 and the loader finalizes the
 * GameFrame owner. GameMenu_LoadRes loads the common/GUI banks and
 * SPR_GM_T/IMG_GM_T at 0x4a198-0x4a1dc. QuickMenu_OnMsgOpen @0x7090c then
 * installs the element with those resources resident and calls no loader;
 * QuickMenu_KeyPressed @0x70a84 acts on the first key after the open.
 *
 * The port preloads the same art at run start, so the first open normally
 * has it resident. If a browser fetch is still in flight, only the panel
 * paint is withheld (paintRoP2QuickMenuPanel); the element's keys, taps and
 * ticks are delivered immediately and never dropped. The test drives the
 * production gate in host/menus.js and the document keydown router in
 * host/input-router.js.
 */

function makeScope(menuArt) {
  const rec = { qmKey: 0, prevented: 0, tapped: [], deferred: [] };
  const c = {
    state: createRop2HostState({ patchPolicy: null }),
    canvas: { dataset: new Proxy({}, { set(obj, key, value) { rec.tapped.push([key, value]); obj[key] = value; return true; } }) },
    gate: { isCurrent: () => true },
    token: 's21',
    rop2InputLive: () => true,
    rop2: { dialogueInputBlocked: () => false, isScenePaintPending: () => false, menuLoading: null },
    rop2QmNativeKeyForEvent: () => -4,
    rop2QmKey: () => { rec.qmKey += 1; return Promise.resolve('quickmenu:key'); },
    rop2DeferInput: (entry) => { rec.deferred.push(entry); },
    rop2WorldSaveModalInput: () => false,
  };
  c.state.session.gameStarted = true;
  c.state.session.host = { audio: { noteGesture() {} } };
  c.state.menu.active = { isOpen: () => false };
  c.state.menu.keyConsumed = false;
  c.state.qm.active = { open: true };
  c.state.art.menuArt = menuArt;
  return {
    ctx: c,
    rec,
    handler: (event) => handleRop2Keydown(c, event),
    gate: () => rop2QuickMenuArtBlocked(c),
  };
}

test('S21-21 the quick-menu art gate still marks a pending panel paint', () => {
  const pending = makeScope(null);
  const ready = makeScope({ banks: {} });
  assert.equal(pending.gate(), true);
  assert.equal(ready.gate(), false);
});

test('S22-V02 ArrowRight reaches QuickMenu_KeyPressed while the art is still loading', () => {
  const { ctx, rec, handler } = makeScope(null);
  handler({ key: 'ArrowRight', target: null, preventDefault: () => { rec.prevented += 1; }, stopPropagation: () => {} });
  assert.equal(rec.qmKey, 1, 'QuickMenu_KeyPressed receives the first key after the open');
  assert.equal(rec.prevented, 1);
  assert.equal(rec.deferred.length, 0, 'the element key is delivered immediately, not deferred');
  assert.ok(!rec.tapped.some(([key, value]) => key === 'rop2SoftkeyTap'
    && String(value).includes('consume-art-loading')), 'the element key is never discarded by the art gate');
  assert.deepEqual(rec.tapped.at(-1), ['rop2SoftkeyTap', 'key:ArrowRight:quickmenu:pending']);
  void ctx;
});
});

// --- tests/rop2-quickmenu-host.test.js ---
await __suiteDescribe("rop2-quickmenu-host", async () => {
/** Pack-2 (검은방 2) QuickMenu host parity — QM-02: the first QuickMenu paint
 *  must carry its art and text, exactly like the original's first
 *  QuickMenu_Render @0x70bfc (which calls Map_drawMap, the inventory painter,
 *  the command/text painters and the command-cell painter in the same
 *  render). The port's menu banks/font load asynchronously; the host must
 *  hold the panel until they land and repaint immediately when ready — never
 *  a fills-only first frame.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const QUICK_MENU_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'quick-menu.js'), 'utf8');
function quickMenuBody(name) {
  const start = QUICK_MENU_SRC.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} present in host/quick-menu.js`);
  return QUICK_MENU_SRC.slice(start, QUICK_MENU_SRC.indexOf('\n}', start));
}
const panelBody = () => quickMenuBody('paintRop2QuickMenuPanel');
const ensurePanelArtBody = () => quickMenuBody('ensureRop2QuickMenuPanelArt');

test('QM-02 guest words: one QuickMenu_Render paints the map, icons and text together', () => {
  const pins = [
    [0x70c50, 0xebffb914, 0x5f0a8, 'bl Map_drawMap'],
    [0x70c68, 0xea000057, 0x70dcc, 'the state-0 branch (drawMainBack/drawInven/drawCommandLine/drawMain follow)'],
    [0x70e30, 0xebfff975, 0x6f40c, 'bl QuickMenu_drawInven'],
    [0x70e68, 0xebfffda9, 0x70514, 'bl QuickMenu_drawCommandLine'],
    [0x70e70, 0xebfffc06, 0x6fe90, 'bl QuickMenu_drawMain'],
    [0x6f5c8, 0xebffa0f0, 0x57990, 'drawInven: bl Item_DrawItemIcon2'],
    [0x70708, 0xebff95fc, 0x55f00, 'drawCommandLine: bl HF_DrawTextAnchorH'],
  ];
  for (const [addr, w, target, why] of pins) {
    assert.equal(u32(addr), w, `${addr.toString(16)}: ${why}`);
    assert.equal(branchTarget(addr), target, `${addr.toString(16)} lands on ${target.toString(16)}`);
  }
});

test('QM-02 host: the panel holds its first paint until the menu art lands, then repaints at once', async () => {
  const body = panelBody();
  assert.ok(body.length > 0, 'paintRop2QuickMenuPanel present');
  assert.ok(body.indexOf('if (!art)') >= 0 && body.indexOf('if (!art)') < body.indexOf('paintRoP2QuickMenu('),
    'the !art gate runs before any paintRoP2QuickMenu call');
  assert.match(body, /if \(!art\) \{[\s\S]*?ensureRop2QuickMenuPanelArt\(c\);[\s\S]*?return;/,
    'starved: kick the loader, repaint when it lands, paint nothing yet');
  const ensureBody = ensurePanelArtBody();
  assert.match(ensureBody, /ensureRoP2MenuArt\(\)[\s\S]{0,300}?if \(c\.state\.qm\.active\?\.open\)[\s\S]{0,200}?rop2RepaintAfterTap/,
    'the loader completion repaints only while the element still owns the frame');
  assert.doesNotMatch(body, /art\?\.banks \?\? null/, 'never paints with null banks');
  assert.doesNotMatch(body, /art\?\.font \?\? null/, 'never paints with a null font');

  const c = {
    state: createRop2HostState({ patchPolicy: null }),
    patchPolicy: null,
    canvas: { dataset: {} },
    rop2: { content: {} },
    renderer: { ctx: { globalAlpha: 1, save() {}, restore() {}, drawImage() {} } },
  };
  c.state.qm.active = createRoP2QuickMenu({ policy: null });
  c.state.qm.active.open = true;
  c.state.qm.draws = [['color', 0xffffff]];
  let loader = 0;
  let repaints = 0;
  c.ensureRoP2MenuArt = () => { loader += 1; return Promise.resolve(null); };
  c.rop2RepaintAfterTap = () => { repaints += 1; return Promise.resolve(); };
  const qmHost = createRop2QuickMenuHost(c);
  qmHost.paintRop2QuickMenuPanel();
  assert.equal(loader, 1, 'the starved paint kicks the menu-art loader');
  assert.equal(c.canvas.dataset.rop2QuickMenuPaint, undefined, 'no fills-only first frame is published');
  for (let i = 0; i < 4; i += 1) await Promise.resolve();
  assert.equal(repaints, 1, 'the loader completion repaints at once while the element is open');
  c.state.art.menuArt = { banks: {}, font: null };
  qmHost.paintRop2QuickMenuPanel();
  assert.ok(c.canvas.dataset.rop2QuickMenuPaint, 'the ready panel paints with the landed art');
});

/** First-frame draws of a native state-1 vector with a filled bag. */
function firstFrameDraws() {
  const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-items-menus', 'quickmenu-vectors.json'), 'utf8'));
  const qi = V.fields.indexOf('q');
  const di = V.fields.indexOf('draws');
  const c = V.cases.find((x) => x.steps[1][qi][5] === 1 && x.steps[1][di].some((d) => d[0] === 'icon2'));
  assert.ok(c, 'a state-1 first frame exists in the vectors');
  return c.steps[1][di];
}

test('QM-02 renderer: the native first-frame draws rasterise icons+text with art, fills-only without', () => {
  const draws = firstFrameDraws();
  const kinds = (k) => draws.filter((d) => d[0] === k).length;
  assert.deepEqual([kinds('icon2'), kinds('text'), kinds('dtext')], [9, 2, 1], 'frame 1 draws 9 icons + 3 text leaves');
  const starved = makeSoftwareCanvas(LCD_W, LCD_H);
  let starvedBlits = 0;
  let starvedPuts = 0;
  const starvedDraw = starved.ctx.drawImage;
  starved.ctx.drawImage = function drawImage(...args) { starvedBlits += 1; return starvedDraw.apply(this, args); };
  const starvedPut = starved.ctx.putImageData;
  starved.ctx.putImageData = function putImageData(...args) { starvedPuts += 1; return starvedPut.apply(this, args); };
  const audit0 = paintRoP2QuickMenu(starved.ctx, draws, {});
  assert.deepEqual([audit0.icons, audit0.images, audit0.text, starvedBlits], [0, 0, 0, 0], 'without art every image/text leaf is skipped');
  assert.ok(audit0.fills > 20 && audit0.cancel, 'the fills and the drawCancel band still land');
  const fed = makeSoftwareCanvas(LCD_W, LCD_H);
  let blits = 0;
  let puts = 0;
  const fedDraw = fed.ctx.drawImage;
  fed.ctx.drawImage = function drawImage(...args) { blits += 1; return fedDraw.apply(this, args); };
  const fedPut = fed.ctx.putImageData;
  fed.ctx.putImageData = function putImageData(...args) { puts += 1; return fedPut.apply(this, args); };
  const dot = () => ({ width: 20, height: 20, px: new Uint8ClampedArray(20 * 20 * 4).fill(255) });
  const art = {
    banks: {
      GUI: Array.from({ length: 16 }, dot),
      GMEM: Array.from({ length: 2 }, dot),
      CMENU: Array.from({ length: 8 }, dot),
      I: [dot()],
    },
    font: { font: {}, layout: () => ({ pages: [{}] }), drawPage: () => 1 },
    text: () => 'x',
    iconOf: () => 0,
  };
  const audit1 = paintRoP2QuickMenu(fed.ctx, draws, art);
  assert.equal(audit1.icons, 9, 'all 9 item icons blit');
  assert.equal(audit1.images, kinds('img') + kinds('effect'), 'every img/effect leaf blits');
  assert.equal(audit1.text, 3, 'all 3 text leaves draw');
  // Native QuickMenu_drawInven 0x6f40c composites icons via Item_DrawItemIcon2 / GM_DrawImageBlendingClip565
  assert.equal(puts - starvedPuts, audit1.icons, '9 icon leaves rasterized through the 565 image compositor');
  assert.equal(blits, audit1.images + 1, 'one drawImage per img leaf plus the cancel label');
  assert.equal(audit1.fills, audit0.fills, 'the fills are art-independent');
  assert.equal(audit1.cancel, true);
});

test('S06-V01: QuickMenu frame resets reach shared MainFrame counter per QuickMenu_initFrame @0x6ee78 -> MainFrame_InitFrame @0x5bf88 and GameFrame_checkSitu @0x4356c', () => {
  // QuickMenu_initFrame @0x6ee78 calls MainFrame_InitFrame @0x5bf88:
  assert.equal(u32(0x6ee80), 0xebffb440, 'bl MainFrame_InitFrame @0x6ee80');
  assert.equal(branchTarget(0x6ee80), 0x5bf88, 'targets 0x5bf88');

  // MainFrame_InitFrame @0x5bf88 resets _mainFrame[0] to 0:
  assert.equal(u32(0x5bf90), 0xe3a03000, 'mov r3, #0 @0x5bf90');
  assert.equal(u32(0x5bf94), 0xe5803000, 'str r3, [r0] @0x5bf94');

  // GameFrame_checkSitu @0x4356c reads _mainFrame[0] and tests & 7:
  assert.equal(u32(0x435d4), 0xe5903000, 'ldr r3, [r0] (_mainFrame[0]) @0x435d4');
  assert.equal(u32(0x435d8), 0xe3130007, 'tst r3, #7 @0x435d8');

  // App host asserts:
  assert.ok(QUICK_MENU_SRC.includes('c.rop2.session.gameFrameCount = 0'), 'rop2OpenQuickMenu resets shared gameFrameCount');
  assert.ok(QUICK_MENU_SRC.includes('c.rop2.session.gameFrameCount = qm.frame'), 'rop2QmTick updates shared gameFrameCount');

  // Boot tickGameFrameSitu reads session.gameFrameCount:
  const boot = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'boot.js'), 'utf8');
  assert.ok(boot.includes("Number.isInteger(session?.gameFrameCount)"), 'tickGameFrameSitu reads session.gameFrameCount');
});
});

// --- tests/rop2-quickmenu-mainframe-reset.test.js ---
await __suiteDescribe("rop2-quickmenu-mainframe-reset", async () => {
/** S21-22 — opening/initializing the quick menu resets the shared MainFrame
 *  counter that room animations read.
 *
 * NATIVE QuickMenu_initFrame @0x6ee78 calls MainFrame_InitFrame @0x5bf88,
 * whose 0x5bf94 `str r3,[r0]` stores zero in the shared MainFrame[0].
 * QuickMenu_setState @0x6eea4 calls it whenever mode != 0 (0x6eed4), and
 * QuickMenu_OnMsgOpen @0x709e0 opens with setState(mode,1).
 * Objects_drawObject @0x6d97c-0x6d9a8 reads that same word through
 * MainFrame_Get and tests bit 0 to advance kind-1 room overlay cells; the
 * native QuickMenu_Render @0x70c50 draws Map_drawMap before its panels.
 *
 * The test drives the production quick-menu element (openRoP2QuickMenu /
 * rop2QuickMenuKey) and the host functions rop2OpenQuickMenu / rop2QmAfter
 * from host/quick-menu.js.
 */

function makeEnv(frameCount, bag = new Array(12).fill(-1)) {
  const qm = createRoP2QuickMenu({ policy: null });
  const c = {
    state: createRop2HostState({ patchPolicy: null }),
    patchPolicy: null,
    canvas: { dataset: {} },
    rop2: {
      session: {
        gameFrameCount: frameCount,
        game: {
          itemSlots: bag, useData: [-1, -1, 0], cursorType: 0, useDataChar: 0, heroChar: 0,
        },
        effects: [],
        mapId: 0,
      },
      content: { items: [], mixes: [], disasm: [], countAll: () => 0 },
      routeCharRoster: () => [],
      bankView: () => ({}),
      setRoomCursorType: () => {},
    },
    rop2RepaintAfterTap: () => Promise.resolve(),
  };
  c.state.qm.active = qm;
  c.state.art.menuArt = { banks: {} };
  c.state.session.host = { audio: { handle() {} } };
  const qmHost = createRop2QuickMenuHost(c);
  return { c, qm, qmHost };
}

test('S21-22 quick-menu open resets the shared MainFrame word', () => {
  const env = makeEnv(3);
  assert.equal(env.qmHost.rop2OpenQuickMenu(), 'quickmenu:open');
  assert.equal(env.qm.open, true);
  assert.equal(env.c.rop2.session.gameFrameCount, 0, 'QuickMenu_initFrame -> MainFrame_InitFrame @0x5bf94 stores 0');
});

test('S21-22 a quick-menu re-init (MainKey OK) resets the shared MainFrame word too', () => {
  const bag = new Array(12).fill(-1);
  bag[0] = 5; // one item so the inventory row can return to the command row
  const env = makeEnv(9, bag);
  assert.equal(env.qmHost.rop2OpenQuickMenu(), 'quickmenu:open');
  assert.equal(env.qm.q[5], 1, 'QuickMenu_OnMsgOpen(1) opens the bag row');
  assert.equal(rop2QuickMenuKey(env.qm, -1).mainFrameInit, false, 'UP only changes state (setState mode 0 resets nothing)');
  assert.equal(env.qm.q[5], 0, 'the command row owns the screen');
  env.c.rop2.session.gameFrameCount = 7; // other owners advanced the shared word
  const out = rop2QuickMenuKey(env.qm, -5); // OK @0x708e0 -> initFrame
  assert.equal(out.mainFrameInit, true, 'QuickMenu_MainKey isOkKey calls initFrame @0x708e0');
  env.qmHost.rop2QmAfter(out, 'key');
  assert.equal(env.c.rop2.session.gameFrameCount, 0);
});
});

// --- tests/rop2-render-acquisition-geometry.test.js ---
await __suiteDescribe("rop2-render-acquisition-geometry", async () => {
/** RoP2 render-pack ACQUISITION popup geometry contract (types 0..3): frame
 *  bands, per-type icon bindings + THE anchor decision (9 = top-left,
 *  0x12 = centre — cross-checked against the proven RoP1 anchor table),
 *  subject/message text, the %10<=4 arrow blink, draw order, and a
 *  fail-closed validator. Cited to assets/guest/libroomofprey2.arm32
 *  (spec .analysis/rop2/spec-port/popups.md). */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const content = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));

function bank(name) {
  const record = manifest.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => manifest.images.find((i) => i.id === id));
}

test('four popup types, native order (EventMgr_drawEvtPopup table 0x39fb4 + t/T_GM 18..21)', () => {
  assert.deepEqual({ ...ROP2_ACQ_TYPES }, { 0: 'item', 1: 'character', 2: 'keyword', 3: 'profile' });
  const gm = content.textBanks['t/T_GM'].entries ?? content.textBanks['t/T_GM'];
  assert.deepEqual(gm.slice(18, 22), ['아이템입수', '캐릭터 갱신', '키워드 입수', '프로필 입수']);
  assert.deepEqual({ ...ROP2_ACQ.messageIds }, { item: 18, character: 19, keyword: 20, profile: 21 });
  assert.equal(ROP2_ACQ.message.idBase, 0x12); // add r1,r1,#0x12 @0x3a0a8
});

test('frame: (0,150,240,50) alpha 0x50 style 1 — seven bands at the cited colours (0x39e08/0x39f98/0x3fd04/0x62618)', () => {
  assert.deepEqual(
    { x: ROP2_ACQ.frame.x, y: ROP2_ACQ.frame.y, w: ROP2_ACQ.frame.w, h: ROP2_ACQ.frame.h, a: ROP2_ACQ.frame.alphaPct },
    { x: 0, y: 200 - 0x32, w: 240, h: 0x32, a: 0x50 },
  );
  assert.deepEqual(Array.from(ROP2_ACQ.frame.bands), ROP2_POPUP_BANDS.map(String));
});

test('ANCHOR DECISION: flag 9 = top-left, 0x12 = centre — the PROVEN RoP1 anchors.js mask applied to RoP2 icons', () => {
  // src/render/anchors.js:19 only reads bits 0x10/0x20 (horizontal) and
  // 0x02/0x04 (vertical); bits 0x01/0x08 are draw-mode flags, not anchors.
  assert.deepEqual(applyAnchor(72, 165, 11, 15, 9), [72, 165], 'char icon: anchor 9 keeps (72,165) as the TOP-LEFT');
  assert.deepEqual(applyAnchor(77, 169, 19, 16, 0x12), [68, 161], 'item icon: anchor 0x12 CENTRES on (77,169)');
  // A wrong interpretation would shift by the full icon size — assert the two
  // readings differ, so a regression cannot pass silently:
  assert.notDeepEqual(applyAnchor(77, 169, 19, 16, 0x12), applyAnchor(77, 169, 19, 16, 9));
  // Same decision RoP1 already ships proven: src/render/native-acquisition.js
  // uses 0x12 for its type-0 icon and 9 for its frame art.
});

test('icon bindings per type (0x3a134/0x3a16c/0x3a0e0) + manifest NUMERIC sizes', () => {
  assert.deepEqual(
    { ...ROP2_ACQ.icons.item },
    { bank: 'I', frame: 'param(itemId)', x: 120 - 0x2b, y: 169, anchor: 0x12 },
  );
  assert.deepEqual({ ...ROP2_ACQ.icons.character }, { bank: 'GUI', frame: 0x0b, x: 120 - 0x30, y: 165, anchor: 9 });
  assert.deepEqual({ ...ROP2_ACQ.icons.keyword }, { bank: 'CMENU', frame: 0x0f, x: 72, y: 165, anchor: 9 });
  const gui = bank('i/IMG_GUI');
  assert.deepEqual([gui[11].width, gui[11].height], [11, 15]);
  assert.deepEqual([gui[13].width, gui[13].height], [13, 7]); // arrow base (0x0d)
  assert.deepEqual([gui[14].width, gui[14].height], [5, 3]); // arrow glow (0x0e)
  const cmenu = bank('i/IMG_CMENU');
  assert.deepEqual([cmenu[15].width, cmenu[15].height], [13, 17]);
  const icons = bank('i/IMG_I');
  assert.equal(icons.length, 137);
  assert.ok(icons.every((i) => i.width === 19 && i.height === 16), 'item icons 19x16 (manifest numeric)');
});

test('text layout: gold subject (100,161) LEFT, white message (100,177) LEFT (0x3a028-0x3a0c0, HF_DrawText3 align 0 @0x55eec)', () => {
  assert.deepEqual({ ...ROP2_ACQ.subject }, { x: 100, y: 161, color: '#e8ad4a', mode: 'left' });
  assert.equal(ROP2_ACQ.subject.x, 120 - 0x14);
  assert.equal(ROP2_ACQ.subject.y, 150 + 0x0b);
  assert.deepEqual({ ...ROP2_ACQ.message }, { x: 100, y: 177, color: '#ffffff', mode: 'left', bank: 't/T_GM', idBase: 0x12 });
  assert.equal(ROP2_ACQ.message.y, 150 + 0x1b);
});

test('type 3 profile: THREE gold pieces on one line — char@100, ":"@134, subject@140, charRow = profileId/10 (0x39fc4/0x3a1b8)', () => {
  assert.deepEqual(
    { ...ROP2_ACQ.profileStrings },
    { charNameX: 100, colonX: 134, subjectX: 140, y: 161, divider: ':', charDivisor: 10 },
  );
  assert.equal(134, 120 + 0x0e);
  assert.equal(140, 120 + 0x14);
  const texts = roP2AcquisitionText({ type: 3, profileId: 25 }, content);
  assert.equal(texts.charRow, 2, '25/10 (smull 0x66666667 asr #2)');
  assert.equal(texts.subject, content.chars[2].name);
  assert.equal(texts.subject2, ':');
  assert.equal(texts.subject3, content.profiles[25].subject);
});

test('draw order per type: frame -> icon -> subject(s) -> message -> arrow (0x39f58 + tail 0x3a024)', () => {
  const item = describeRoP2AcquisitionDraw({ type: 0, itemId: 7 }, content, 3);
  assert.deepEqual(item.draws.map((d) => d.kind), ['popup-frame', 'icon', 'text', 'text', 'arrow', 'arrow']);
  assert.deepEqual([item.draws[1].bank, item.draws[1].child, item.draws[1].anchor], ['I', 7, 0x12]);
  assert.equal(item.draws[2].color, '#e8ad4a'); // subject before message
  assert.equal(item.draws[3].text, '아이템입수');
  const profile = describeRoP2AcquisitionDraw({ type: 3, profileId: 25 }, content, 3);
  assert.deepEqual(profile.draws.map((d) => d.kind), ['popup-frame', 'icon', 'text', 'text', 'text', 'text', 'arrow', 'arrow']);
  const goldXs = profile.draws.slice(2, 5).map((d) => [d.x, d.y, d.color]);
  assert.deepEqual(goldXs, [[100, 161, '#e8ad4a'], [134, 161, '#e8ad4a'], [140, 161, '#e8ad4a']]);
});

test('arrow blink: drawn while frameCounter%10 <= 4, hidden 5..9 — NO RoP1 y-jitter (0x39efc)', () => {
  const popup = { type: 1, characterRow: 0 };
  assert.equal(describeRoP2AcquisitionDraw(popup, content, 4).arrowVisible, true);
  assert.equal(describeRoP2AcquisitionDraw(popup, content, 5).arrowVisible, false);
  assert.equal(describeRoP2AcquisitionDraw(popup, content, 9).arrowVisible, false);
  assert.equal(describeRoP2AcquisitionDraw(popup, content, 10).arrowVisible, true, '10 % 10 = 0 redraws');
  const withArrows = describeRoP2AcquisitionDraw(popup, content, 2).draws.filter((d) => d.kind === 'arrow');
  assert.deepEqual(withArrows.map((a) => [a.child, a.x, a.y, a.anchor]), [[14, 191, 186, 9], [13, 187, 186, 9]]); // glow x+4 FIRST, then base
  assert.equal(187, 240 - 0x35);
  assert.equal(186, 150 + 0x24);
});

test('catalog resolution is strict — a missing name THROWS instead of drawing a blank popup', () => {
  assert.equal(roP2AcquisitionText({ type: 1, characterRow: 1 }, content).subject, content.chars[1].name);
  assert.equal(roP2AcquisitionText({ type: 2, keywordId: 5 }, content).subject, content.keywords[5].subject);
  assert.throws(() => roP2AcquisitionText({ type: 1, characterRow: 99 }, content), /has no name/);
  assert.throws(() => describeRoP2AcquisitionDraw({ type: 4 }, content, 0), /bad popup/);
  assert.throws(() => describeRoP2AcquisitionDraw({ type: 0 }, content, 0), /item undefined has no name/);
});

test('validate fail-closed on every malformed art binding; paint refuses before touching the context', () => {
  const assets = {
    banks: {
      I: bank('i/IMG_I').map((i) => ({ width: i.width, height: i.height })),
      GUI: bank('i/IMG_GUI').map((i) => ({ width: i.width, height: i.height })),
      CMENU: bank('i/IMG_CMENU').map((i) => ({ width: i.width, height: i.height })),
    },
  };
  const item = describeRoP2AcquisitionDraw({ type: 0, itemId: 3 }, content, 2);
  assert.equal(validateRoP2AcquisitionAssets(item, assets), true);
  assert.throws(() => validateRoP2AcquisitionAssets(item, {}), /rop2 acquisition art unavailable/);
  assert.throws(() => validateRoP2AcquisitionAssets(item, { banks: { ...assets.banks, I: [] } }), /I\[3\]/);
  const charPlan = describeRoP2AcquisitionDraw({ type: 1, characterRow: 2 }, content, 2);
  const wrongSize = { banks: { ...assets.banks, GUI: assets.banks.GUI.map((g, i) => (i === 11 ? { width: 12, height: 15 } : g)) } };
  assert.throws(() => validateRoP2AcquisitionAssets(charPlan, wrongSize), /GUI\[11\] 12x15 != 11x15/);
  // catalog refuses a bogus item long before art validation:
  assert.throws(() => describeRoP2AcquisitionDraw({ type: 0, itemId: 150 }, content, 2), /item 150 has no name/);
  const calls = [];
  const ctx = { globalAlpha: 1, save() {}, restore() {}, drawImage() { calls.push(1); }, fillRect() { calls.push(1); } };
  assert.throws(() => paintRoP2Acquisition(ctx, item, {}), /art unavailable/);
  assert.equal(calls.length, 0, 'nothing painted when the binding is broken');
});

test('paint blits anchored boxes at the cited rectangles', () => {
  const mk = (w, h, tag) => ({ width: w, height: h, tag });
  const assets = {
    banks: {
      I: { 9: mk(19, 16, 'I9') }, // sparse: only the referenced child exists
      GUI: { 11: mk(11, 15, 'G11'), 13: mk(13, 7, 'G13'), 14: mk(5, 3, 'G14') },
    },
  };
  const plan = describeRoP2AcquisitionDraw({ type: 0, itemId: 9 }, content, 3);
  const calls = [];
  const ctx = {
    globalAlpha: 1,
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', ...a, this.globalAlpha]); },
    drawImage(img, ...rest) { calls.push(['drawImage', img.tag, ...rest]); },
    fillText(t, x, y) { calls.push(['fillText', t, x, y]); },
  };
  paintRoP2Acquisition(ctx, plan, assets);
  const icon = calls.find((c) => c[0] === 'drawImage' && c[1] === 'I9');
  assert.deepEqual(icon, ['drawImage', 'I9', 68, 161], 'anchor 0x12 CENTRE: (77,169) -> box (68,161)');
  const glow = calls.find((c) => c[0] === 'drawImage' && c[1] === 'G14');
  assert.deepEqual(glow, ['drawImage', 'G14', 191, 186], 'arrow glow 5x3 at x+4');
  const base = calls.find((c) => c[0] === 'drawImage' && c[1] === 'G13');
  assert.deepEqual(base, ['drawImage', 'G13', 187, 186], 'arrow base 13x7 at x');
  // 7 style-1 bands over y 150..199
  const bands = calls.filter((c) => c[0] === 'fillRect' && c[1] === 0 && c[3] === 240);
  assert.equal(bands.length, 7);
  assert.deepEqual(bands.map((c) => c[2]), [150, 151, 152, 153, 197, 198, 199]);
  assert.equal(bands[3][4], 44, 'black body h-6');
  assert.ok(bands.every((c) => c[5] === 0x50 / 100), 'ALL seven bands at 0x50 PERCENT = 0.8 (paintRoP2PopupFrameStyle1 — the old /0xff painted them at 0.314)');
});

test('domain guard on the shared popup painter: frame alphaPct 0x50 resolves to 0.5 via the FIELD NAME; a byte or the old fraction shape THROWS (drawPopupFrame_XYWH @0x62520 slot is PERCENT 0..100)', () => {
  assert.equal(alphaFraction(ROP2_ACQ.frame, 'acq frame'), 0.8); // EventMgr_Render 0x3fd04 mov ip,#0x50 — 80 percent
  assert.throws(() => alphaFraction({ ...ROP2_ACQ.frame, alphaPct: 0xff }), /not an integer PERCENT 0\.\.100/);
  assert.throws(() => alphaFraction({ ...ROP2_ACQ.frame, alphaPct: 0x50 / 0xff }), /not an integer PERCENT/);
  assert.equal(assertAlphaPct(ROP2_SEL_RECT_COLORS.alphaPct), 1); // the same shared table title.js documents at 0x62e94
});
});

// --- tests/rop2-render-room-paint.test.js ---
await __suiteDescribe("rop2-render-room-paint", async () => {
/** RoP2 room paint fidelity: pixel-hash proof that room wide parts land at the
 * native box with the native blend (room-paint sweep).
 *
 * Same NEW plans (order/hold/kinds fixed) under two painters:
 * - legacy: the pre-fix boot loop replicated inline (centred + unscaled +
 *   unmirrored + staged-alpha-only drawImage for every part);
 * - native: narrow parts via mirrored drawImage (mode 8/4), wide parts via
 *   the shared exact 565 rasterizer (paintWidePartOp) at the native box.
 * A narrow-only room is byte-identical under both; wide rooms differ, and
 * every wide part is proven to land inside its native footprint with an
 * independently recomputed blend value. Plan order / motion wiring is pinned
 * at the plan level (no pixels needed).
 */

function loadPack2() {
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
  const mapsJson = JSON.parse(fs.readFileSync('public/assets2/maps.json', 'utf8'));
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const records = new Map(manifest.records.map((record) => [record.name, record]));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  return { images, records, payloads, maps: mapsJson.maps };
}

function makeRoomDeps(pack) {
  const decoded = new Map();
  return {
    rawBytes: (name) => {
      const hex = pack.payloads.get(name);
      return hex ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
    },
    parseDefinition: (name) => {
      const hex = pack.payloads.get(name);
      return hex ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
    },
    containerChildren: (name) => {
      const rec = pack.records.get(name);
      return (rec?.imageIds || []).map((id) => {
        const img = pack.images.get(id);
        return { width: img.width, height: img.height, src: img.src, id };
      });
    },
    resolveChild: (container, child) => {
      const key = `${container}:${child}`;
      if (!decoded.has(key)) {
        const rec = pack.records.get(container);
        const img = pack.images.get(rec.imageIds[child]);
        decoded.set(key, decodeStaged(img.src));
      }
      return decoded.get(key);
    },
  };
}

const sha256 = (px) => crypto.createHash('sha256').update(px).digest('hex');

function plansFor(pack, roomId, extra = {}) {
  const room = pack.maps.find((r) => r.id === roomId);
  const deps = makeRoomDeps(pack);
  const plans = planRoomSprites(room, {
    parseDefinition: deps.parseDefinition,
    containerChildren: deps.containerChildren,
    motionStates: new Map(),
    advance: false,
    ox: 0,
    oy: 0,
    ...extra,
  });
  return { room, plans, resolveChild: deps.resolveChild };
}

/** Pre-fix boot loop replicated inline (boot.js renderRoom before the DIFF). */
function paintRoomLegacy(ctx, plans, resolveChild) {
  for (const plan of plans) {
    for (const part of plan.parts) {
      const left = Number.isFinite(part.left) ? part.left : part.x;
      const top = Number.isFinite(part.top) ? part.top : part.y;
      ctx.drawImage(resolveChild(plan.container, part.child), Math.round(left), Math.round(top));
    }
  }
}

/** Native room painter (what the boot DIFF implements). */
function paintRoomNative(ctx, plans, resolveChild) {
  for (const plan of plans) {
    for (const part of plan.parts) {
      if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
      const image = resolveChild(plan.container, part.child);
      if (part.op === 'drawEffect') {
        paintWidePartOp(ctx, part, image);
      } else if (part.op === 'drawImageMirror') {
        ctx.save();
        if (part.mode === 4) {
          ctx.translate(part.left, part.top + image.height);
          ctx.scale(1, -1);
        } else {
          ctx.translate(part.left + image.width, part.top);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(image, 0, 0);
        ctx.restore();
      } else {
        ctx.drawImage(image, part.left, part.top);
      }
    }
  }
}

const upscale5 = (v) => (v << 3) | (v >> 2);
const upscale6 = (v) => (v << 2) | (v >> 4);

/** Independent per-pixel recompute of one native wide part (duplicated rules). */
function recomputeWidePixel(src, part, box, dx, dy, backdrop) {
  const sw = src.width;
  const sh = src.height;
  const transpose = part.angle === 90 || part.angle === 270;
  const du = transpose ? box.h : box.w;
  const dv = transpose ? box.w : box.h;
  const stepU = Math.trunc((sw * 1024) / du) + 1;
  const stepV = Math.trunc((sh * 1024) / dv) + 1;
  const iu = transpose ? dy : dx;
  const iv = transpose ? dx : dy;
  let u = (iu * stepU) >> 10;
  let v = (iv * stepV) >> 10;
  const fold = part.angle === 180 || part.angle === 270;
  let mu = part.mode !== 0x10 && part.mode !== 4;
  let mv = part.mode !== 0x10 && part.mode !== 8;
  if (transpose) {
    // Inverted arms: sb mirror iff flip in {0x10,8}, ip mirror iff {8,0x0c}.
    mu = part.mode === 8 || part.mode === 0x0c;
    mv = part.mode === 0x10 || part.mode === 8;
    if (part.angle === 270) {
      const t = mu;
      mu = !mv;
      mv = !t;
    }
  } else if (fold) {
    mu = !mu;
    mv = !mv;
  }
  if (mu) u = sw - 1 - u;
  if (mv) v = sh - 1 - v;
  const si = (v * sw + u) * 4;
  if (src.px[si + 3] === 0) return { skip: true };
  const sr = src.px[si];
  const sg = src.px[si + 1];
  const sb = src.px[si + 2];
  if ((((sr >> 3) << 11) | ((sg >> 2) << 5) | (sb >> 3)) === 0) return { skip: true };
  if (part.scale === 16) {
    const sum = 3 * ((sr >> 3) << 3) + 16 * (sg >> 2) + ((sb >> 3) << 3);
    const gray8 = sum >> 3;
    if (gray8 & 0x300) return { rgba: [255, 255, 255, 255] };
    return {
      rgba: [upscale5(gray8 >> 3), upscale6(gray8 >> 2), upscale5(sum >> 6), 255],
    };
  }
  const a5 = part.alpha255 >> 3;
  const a5inv = 31 - a5;
  const a6 = (part.alpha255 & 0xf8) >> 2;
  const a6inv = 62 - a6;
  const tR = effectBlendTableValue(part.scale, sr >> 3, backdrop[0] >> 3);
  const tB = effectBlendTableValue(part.scale, sb >> 3, backdrop[2] >> 3);
  const tG = effectBlendTableValue(part.scale, (sg >> 2) >> 1, (backdrop[1] >> 2) >> 1);
  let word;
  if (a5 === 31) {
    word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
  } else {
    const oR = (tR * a5 + (backdrop[0] >> 3) * a5inv) >> 5;
    const oB = (tB * a5 + (backdrop[2] >> 3) * a5inv) >> 5;
    const dG5 = (backdrop[1] >> 2) >> 1;
    const oG6 = (((tG << 1) * a6 + ((dG5 << 1) * a6inv)) >> 6) << 5;
    word = ((oR << 11) | (oG6 & 0x7e0) | (oB & 0x1f)) & 0xffff;
  }
  return { rgba: [upscale5((word >> 11) & 0x1f), upscale6((word >> 5) & 0x3f), upscale5(word & 0x1f), 255] };
}

test('rop2 room paint: every narrow-only room is byte-identical before/after', () => {
  const pack = loadPack2();
  // Rooms with no drawEffect part across cell 0 + 8 advanced frames (pack scan;
  // 24/28 excluded: they carry narrow H-mirror parts, which the fix changes).
  const narrowOnly = [15, 17, 20, 23, 25, 26, 27, 29, 30, 31, 32, 36, 40, 41, 42, 43, 44, 45, 46];
  let covered = 0;
  for (const roomId of narrowOnly) {
    const { plans, resolveChild } = plansFor(pack, roomId);
    assert.ok(plans.every((p) => p.parts.every((part) => part.op !== 'drawEffect')),
      `room ${roomId} is narrow-only (precondition)`);
    assert.ok(plans.every((p) => p.parts.every((part) => part.op !== 'drawImageMirror')),
      `room ${roomId} has no mirror parts (precondition)`);
    if (plans.every((p) => p.parts.length === 0)) continue; // empty cell 0: nothing to prove
    covered += 1;
    const legacy = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(legacy.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomLegacy(legacy.ctx, plans, resolveChild);
    const native = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(native.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomNative(native.ctx, plans, resolveChild);
    assert.equal(sha256(native.px), sha256(legacy.px), `room ${roomId} is pixel-identical`);
  }
  assert.ok(covered >= 5, `covered ${covered} non-empty narrow-only rooms`);
});

for (const roomId of [2, 9, 18, 35]) {
  test(`rop2 room paint: room ${roomId} wide parts land at the native box with the native blend`, () => {
    const pack = loadPack2();
    const { plans, resolveChild } = plansFor(pack, roomId);
    const widePlans = plans.filter((p) => p.parts.some((part) => part.op === 'drawEffect'));
    assert.ok(widePlans.length > 0, `room ${roomId} has wide parts (precondition)`);
    const legacy = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(legacy.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomLegacy(legacy.ctx, plans, resolveChild);
    const native = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(native.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomNative(native.ctx, plans, resolveChild);
    assert.notEqual(sha256(native.px), sha256(legacy.px), `room ${roomId} paint changes (wide fix lands)`);
    // Every wide part: solo-painted changes stay inside its native footprint,
    // and the full in-box content independently recomputes.
    const backdrop = [96, 96, 96, 255];
    let recomputed = 0;
    for (const plan of widePlans) {
      for (const part of plan.parts) {
        if (part.op !== 'drawEffect') continue;
        const box = { left: part.left, top: part.top, w: part.boxW, h: part.boxH };
        assert.ok(Number.isInteger(box.left) && Number.isInteger(box.top)
          && Number.isInteger(box.w) && Number.isInteger(box.h), 'native box resolved');
        const solo = makeSoftwareCanvas(LCD_W, LCD_H);
        fillUniform(solo.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
        const soloBefore = Uint8ClampedArray.from(solo.px);
        paintWidePartOp(solo.ctx, part, resolveChild(plan.container, part.child));
        const changed = changedBox(soloBefore, solo.px, LCD_W, LCD_H);
        if (changed === null) continue; // fully clipped or fully key: nothing to prove
        assert.ok(changed[0] >= box.left && changed[1] >= box.top
          && changed[0] + changed[2] <= box.left + box.w
          && changed[1] + changed[3] <= box.top + box.h,
        `room ${roomId}: wide part paints inside its native box`);
        const src = resolveChild(plan.container, part.child);
        for (let dy = 0; dy < box.h; dy += 1) {
          for (let dx = 0; dx < box.w; dx += 1) {
            const x = box.left + dx;
            const y = box.top + dy;
            if (x < 0 || y < 0 || x >= LCD_W || y >= LCD_H) continue;
            const want = recomputeWidePixel(src, part, box, dx, dy, backdrop);
            const got = pixelAt(solo.px, LCD_W, x, y);
            if (want.skip) {
              assert.deepEqual(got, backdrop, `room ${roomId}: key sample keeps backdrop (${dx},${dy})`);
            } else {
              assert.deepEqual(got, want.rgba, `room ${roomId}: blend mismatch (${dx},${dy})`);
            }
            recomputed += 1;
          }
        }
      }
    }
    assert.ok(recomputed > 0, `room ${roomId}: recomputed pixels cover the boxes`);
  });
}

test('rop2 room paint: narrow H-mirror + wide flips planned (rooms 24/18)', () => {
  const pack = loadPack2();
  // Pack scan: the only narrow mirror parts are NO_143 (room 24) and NO_174
  // (room 28), both mode 8 (H-mirror). NO_14's cell 0 draws nothing.
  const { plans } = plansFor(pack, 24);
  const mirrorParts = plans.flatMap((p) => p.parts.map((part) => ({ def: p.definition, part })))
    .filter(({ part }) => part.op === 'drawImageMirror');
  assert.ok(mirrorParts.length > 0, 'room 24 has a narrow mirror part (precondition)');
  assert.ok(mirrorParts.every(({ part }) => part.mode === 8), 'narrow mirror is H (mode 8)');
  assert.ok(mirrorParts.some(({ def }) => def === 'sno/SPR_NO_143'), 'NO_143 carries the H-mirror part');
  // Wide flips: SPR_AO_27 (room 18) mode 4 at cell 0, mode 8 at cell 4.
  const cell0 = plansFor(pack, 18).plans.flatMap((p) => p.parts);
  assert.ok(cell0.some((part) => part.op === 'drawEffect' && part.mode === 4),
    'room 18 cell 0 has a wide V-flip part');
  const states = new Map();
  let wideModes = [];
  for (let f = 0; f < 8; f += 1) { // overlays advance on even frames only (half-rate gate)
    const frame = plansFor(pack, 18, { advance: true, frameCount: f, motionStates: states });
    wideModes = frame.plans.flatMap((p) => p.parts
      .filter((part) => part.op === 'drawEffect').map((part) => part.mode));
    if (wideModes.includes(8)) break;
  }
  assert.ok(wideModes.includes(8), 'room 18 reaches a wide H-flip part (cell 4)');
});

test('rop2 room paint: plan order is Y-sorted sprites before Y-sorted overlays', () => {
  const pack = loadPack2();
  const s16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const sorted = (arr) => arr.every((v, i) => i === 0 || arr[i - 1] <= v);
  // Room 0: both blocks non-empty (5 sprites, 4 overlays). Room 31: sprite Y-tie.
  for (const roomId of [0, 31]) {
    const { room, plans } = plansFor(pack, roomId);
    const spriteKeys = plans.filter((p) => p.key.startsWith('sp:')).map((p) => p.key);
    const overlayKeys = plans.filter((p) => p.key.startsWith('ov:')).map((p) => p.key);
    assert.deepEqual(plans.map((p) => p.key), [...spriteKeys, ...overlayKeys],
      `room ${roomId}: all sprites before all overlays (def @0x5f1f0 before top @0x5f4b8)`);
    const spriteY = spriteKeys.map((k) => s16(room.sprites[Number(k.split(':')[1])].y));
    const overlayY = overlayKeys.map((k) => s16(Number(k.split(':')[3])));
    assert.ok(sorted(spriteY), `room ${roomId}: sprites Y-ascending (${spriteY.join(',')})`);
    assert.ok(sorted(overlayY), `room ${roomId}: overlays Y-ascending (${overlayY.join(',')})`);
  }
  // Equal-Y ties keep wire order (stable: addNodes appends at equal keys).
  const { room, plans } = plansFor(pack, 31);
  const sprites = room.sprites || [];
  const tieY = sprites.map((s) => s.y).find((y, i, a) => a.indexOf(y) !== i);
  assert.ok(Number.isInteger(tieY), 'room 31 has an equal-Y sprite pair (precondition)');
  const spriteKeys = plans.filter((p) => p.key.startsWith('sp:')).map((p) => p.key);
  const tied = spriteKeys.filter((k) => sprites[Number(k.split(':')[1])].y === tieY);
  const wire = sprites.map((s, i) => i).filter((i) => sprites[i].y === tieY)
    .map((i) => `sp:${i}:${sprites[i].resourceId}`);
  assert.deepEqual(tied, wire, 'equal-Y ties keep wire order');
});

test('rop2 room paint: motion hold=1 loops; overlays gate on frameCount parity', () => {
  const pack = loadPack2();
  const byName = new Map();
  // Find any multi-cell sprite placement and any multi-cell overlay placement.
  let spriteCase = null;
  let overlayCase = null;
  for (const room of pack.maps) {
    const deps = makeRoomDeps(pack);
    const recOf = (name) => {
      if (!byName.has(name)) {
        const bytes = deps.rawBytes(name);
        byName.set(name, bytes ? parseSpriteRecord(bytes, name) : null);
      }
      return byName.get(name);
    };
    for (const s of room.sprites || []) {
      const name = `sno/SPR_NO_${String(s.resourceId).padStart(2, '0')}`;
      const rec = recOf(name);
      if (rec && getMaxFrame(rec, 0, 0) > 0 && !spriteCase) {
        spriteCase = { roomId: room.id, name };
      }
    }
    for (const group of ['default', 'top', 'bottom']) {
      for (const o of room.objects?.[group] || []) {
        if (!room.imageResources.includes(o.resourceIndex) || o.resourceIndex === 0) continue;
        const name = `sao/SPR_AO_${String(o.resourceIndex - 1).padStart(2, '0')}`;
        const rec = recOf(name);
        if (rec && getMaxFrame(rec, 0, 0) > 0 && !overlayCase) {
          overlayCase = { roomId: room.id, name };
        }
      }
    }
  }
  assert.ok(spriteCase, 'a multi-cell sprite placement exists');
  assert.ok(overlayCase, 'a multi-cell overlay placement exists');
  // Sprites (kind 3) advance every frame; overlays (kind 1) only when
  // (frameCount&1)===0. Loader hold=1 => both loop instead of freezing.
  const step = (roomId, frameCount, states) => plansFor(pack, roomId, {
    advance: true, frameCount, motionStates: states,
  }).plans;
  const sStates = new Map();
  const oStates = new Map();
  const sCells = [];
  const oCells = [];
  for (const frameCount of [0, 1, 2, 3]) {
    const sp = step(spriteCase.roomId, frameCount, sStates);
    const ov = step(overlayCase.roomId, frameCount, oStates);
    sCells.push(sp.find((p) => p.definition === spriteCase.name)?.drawnCell);
    oCells.push(ov.find((p) => p.definition === overlayCase.name)?.drawnCell);
  }
  for (const st of [...sStates.values(), ...oStates.values()]) {
    assert.equal(st.hold, 1, 'loader seeds hold=1 (endless loop)');
  }
  assert.ok(sCells.every((c) => Number.isInteger(c)), 'sprite cells read back');
  assert.ok(oCells.every((c) => Number.isInteger(c)), 'overlay cells read back');
  assert.notEqual(sCells[1], sCells[0], 'sprite advances on frame 1 too (kind 3, no gate)');
  assert.equal(oCells[2], oCells[1], 'overlay HOLDS across frame 1 (MainFrame&1 gate)');
  assert.notEqual(oCells[3], oCells[2], 'overlay advances on frame 3 (gate stands)');
});

test('rop2 room paint: [S03-01] blank lead-in frames preserved (SP_drawSprite @0x72024 / Objects_drawObject @0x6d6b4)', () => {
  const pack = loadPack2();
  // sao/SPR_AO_00 action 2 starts with an empty cell 0 (0 parts), cell 1 has 1 part.
  const states = new Map();
  const f0 = plansFor(pack, 0, {
    advance: true,
    frameCount: 0,
    motionStates: states,
    objectMotion: (kind) => (kind === 1 ? { action: 2, hold: 1, gen: 1 } : null),
  });
  const ao00Plan = f0.plans.find((p) => p.definition === 'sao/SPR_AO_00');
  assert.ok(ao00Plan, 'AO_00 overlay found in room 0');
  assert.equal(ao00Plan.drawnCell, 0, 'initial frame is authored empty cell 0');
  assert.equal(ao00Plan.parts.length, 0, 'cell 0 emits zero parts natively (no substitute to first non-empty)');
});

test('rop2 room paint: [S03-11] restarting room object motion paints cell 0 on first frame (Objects_setMotion @0x6d2b4 / Objects_drawObject @0x6d6b4)', () => {
  const pack = loadPack2();
  const states = new Map();
  // Objects_setMotion @0x6d2b4 resets cell to 0; Objects_drawObject @0x6d6b4 draws
  // before advancing (0x6d820-0x6d830).
  const f0 = plansFor(pack, 2, {
    advance: true,
    frameCount: 0,
    motionStates: states,
    objectMotion: (kind, index) => (kind === 3 && index === 2 ? { action: 1, hold: 0, gen: 1 } : null),
  });
  const no13Step = f0.plans.find((p) => p.definition === 'sno/SPR_NO_13');
  assert.ok(no13Step, 'NO_13 sprite found in room 2');
  assert.equal(no13Step.drawnCell, 0, 'advancing step draws cell 0');

  // Live renderRoom calls planRoomSprites with advance: false.
  // It must paint the drawn cell (cell 0), not post-step cell 1.
  const f0Live = plansFor(pack, 2, {
    advance: false,
    frameCount: 0,
    motionStates: states,
    objectMotion: (kind, index) => (kind === 3 && index === 2 ? { action: 1, hold: 0, gen: 1 } : null),
  });
  const no13Live = f0Live.plans.find((p) => p.definition === 'sno/SPR_NO_13');
  assert.equal(no13Live.drawnCell, 0, 'live repaint uses pre-step drawnCell 0, not skipped cell 1');

  // Next advancing frame moves to cell 1 and renders cell 1.
  const f1 = plansFor(pack, 2, {
    advance: true,
    frameCount: 1,
    motionStates: states,
    objectMotion: (kind, index) => (kind === 3 && index === 2 ? { action: 1, hold: 0, gen: 1 } : null),
  });
  const no13Step1 = f1.plans.find((p) => p.definition === 'sno/SPR_NO_13');
  assert.equal(no13Step1.drawnCell, 1, 'second tick steps to cell 1');

  const f1Live = plansFor(pack, 2, {
    advance: false,
    frameCount: 1,
    motionStates: states,
    objectMotion: (kind, index) => (kind === 3 && index === 2 ? { action: 1, hold: 0, gen: 1 } : null),
  });
  const no13Live1 = f1Live.plans.find((p) => p.definition === 'sno/SPR_NO_13');
  assert.equal(no13Live1.drawnCell, 1, 'live repaint on second frame uses drawnCell 1');
});
});

// --- tests/rop2-render-room-timer.test.js ---
await __suiteDescribe("rop2-render-room-timer", async () => {
/** RoP2 render-pack room/HUD additions: the chapter-timer readout
 *  (GameFrame_drawTimer @0x45108, spec timer.md) and the pack-2 map viewport
 *  (Map_initVar @0x5c334, spec input.md) — plus the guarantee that the
 *  SHARED src/render/viewport.js keeps RoP1 behaviour byte-identical. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const FRAME_LOOP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');
const MINIGAMES_HOST_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'minigames.js'), 'utf8');
function frameLoopBody(name) {
  const start = FRAME_LOOP_SRC.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} present in host/frame-loop.js`);
  return FRAME_LOOP_SRC.slice(start, FRAME_LOOP_SRC.indexOf('\n}', start));
}
function minigamesBody(name) {
  const start = MINIGAMES_HOST_SRC.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} present in host/minigames.js`);
  return MINIGAMES_HOST_SRC.slice(start, MINIGAMES_HOST_SRC.indexOf('\n}', start));
}

/* ------------------------------------------------------------- timer HUD */

test('i/IMG_TIMER strip: 99x13, 11 cells of 9x13, ":" is cell 10 (numeric manifest + 0x4518c magic-div)', () => {
  const rec = manifest.records.find((r) => r.name === 'i/IMG_TIMER');
  const img = manifest.images.find((i) => i.id === rec.imageIds[0]);
  assert.deepEqual([img.width, img.height], [99, 13]);
  assert.equal(img.width % 11, 0);
  assert.equal(img.width / 11, ROP2_TIMER_HUD.frameWidth);
  assert.equal(ROP2_TIMER_HUD.record, 'i/IMG_TIMER'); // TimerOn 0x431c0 GM_LoadImage, literal 0x86090 (resolved from the binary)
  assert.equal(ROP2_TIMER_HUD.colonCell, 10); // srcX 10*fw @0x453e8-0x45420
});

test('readout is MM:SS:CC — the /3600000 hours term is discarded (0x45198-0x451ac), minutes 0..59', () => {
  // 10-minute chapter timer (scene 24 op28 = 10 min) at 4250 ms burned:
  const digits = roP2TimerReadout(600000 - 4250);
  assert.deepEqual(
    [digits.minutes, digits.minutesTens, digits.minutesOnes, digits.seconds, digits.secondsTens, digits.secondsOnes, digits.centis, digits.centisTens, digits.centisOnes],
    [9, 0, 9, 55, 5, 5, 75, 7, 5],
  );
  // exactly full: 09:59 -> minutes floor at 59 max, hours never shown
  const full = roP2TimerReadout(600000);
  assert.deepEqual([full.minutes, full.seconds, full.centis], [10, 0, 0]);
  // >= 1 h: native divides hours out and shows only the <60-min tail (quirk pinned)
  assert.equal(roP2TimerReadout(3600000 + 15000).minutes, 0, '65 min reads as 00:15');
  assert.equal(roP2TimerReadout(3600000 + 15000).seconds, 15);
  // remain <= 0 draws 00:00:00 for the one expiry frame (forced-zero 0x45254 path)
  const zero = roP2TimerReadout(-5);
  assert.deepEqual([zero.minutes, zero.seconds, zero.centis], [0, 0, 0]);
  assert.throws(() => roP2TimerReadout(Number.NaN), RangeError);
});

test('timer HUD plan: 8 cells at x 90,98,106,110,118,126,130,138, y = showY-19 (0x45174/0x45188/0x4523c + the 8 GM_DrawEffectClip sites)', () => {
  const digits = roP2TimerReadout(595750); // 09:55:75
  const ops = planTimerHud({ readout: digits, showY: 50 });
  assert.equal(ops.length, 8);
  assert.deepEqual(ops.map((o) => o.x), [90, 98, 106, 110, 118, 126, 130, 138]);
  assert.ok(ops.every((o) => o.y === 50 - 19), 'y = showY - 0x13 (0x4523c)');
  assert.ok(ops.every((o) => o.y === 31));
  assert.deepEqual(ops.map((o) => o.srcX), [0 * 9, 9 * 9, 10 * 9, 5 * 9, 5 * 9, 10 * 9, 7 * 9, 5 * 9]);
  // MOVE (room-paint sweep): byte-domain alpha fields are *255 per
  // alpha-domains.js (value still the mov lr,#0xff byte).
  assert.ok(ops.every((o) => o.w === 9 && o.h === 13 && o.alpha255 === 255 && o.record === 'i/IMG_TIMER'));
  assert.deepEqual(ROP2_TIMER_HUD.layout.map(String), ['MM/10', 'MM%10', ':', 'SS/10', 'SS%10', ':', 'CS/10', 'CS%10']);
});

test('timer HUD guards: invisible/off timer draws NOTHING (0x45140 G+0x44 null / 0x4515c limit==0)', () => {
  const digits = roP2TimerReadout(60000);
  assert.deepEqual(planTimerHud({ readout: digits, showY: 50, visible: false }), []);
});

test('ME-1: the room-timer HUD gate opens ONLY on the idle GameFrame owner (no wait, empty queue)', () => {
  // GameFrame_drawTimer @0x45108 has exactly 2 direct callers (native xref):
  // GameFrame_Render+0x30 @0x45880 (arg 0) and the MiniGame PLAY tail
  // @0x687a8 (arg 1, its own feed — not this gate). EventMgr_Render
  // @0x3fb08..@0x3fe14 contains no drawTimer call, so dialogue/select/
  // popup/script frames paint no chapter digits. Same idle test as the
  // drawUI/situation gating (boot.js renderRoom idleOwner).
  assert.equal(isRoP2IdleRoomOwner({ wait: null, funcQueue: [] }), true, 'idle room: paints');
  assert.equal(isRoP2IdleRoomOwner({ wait: null, funcQueue: undefined }), true, 'missing queue reads empty');
  for (const wait of ['dialogue', 'select', 'popup', 'screenFx', 'delay', 'title', 'minigame', 'gameover', 'credits', 'yield']) {
    assert.equal(isRoP2IdleRoomOwner({ wait, funcQueue: [] }), false, `${wait} frames: no chapter digits`);
  }
  assert.equal(isRoP2IdleRoomOwner({ wait: null, funcQueue: [{ id: 18 }] }), false, 'busy queue: the event still owns the frame');
  assert.equal(isRoP2IdleRoomOwner(null), false, 'no session: fail closed');
  assert.equal(isRoP2IdleRoomOwner(undefined), false, 'no session: fail closed');
});

test('ME-1: paintRoP2RoomTimerHud is gated on the idle owner; the idle room still paints 8 cells', () => {
  // Production caller: host/frame-loop.js paintRoP2RoomTimerHud (the
  // GameFrame_Render @0x45880 drawTimer(0) mirror). Both overlay passes (the
  // rAF paintRoP2Overlays and rop2RepaintNow's tail) funnel through it, so
  // the gate inside covers every event frame at once.
  // S11-05 lets the confirming GameFrame render keep its drawTimer tail even
  // though the dispatch already installed the next EventMgr wait; the normal
  // owner gate is unchanged when the override is not set.
  // S15-01-RF2: QuikSave_Render @0x465e4 keeps its own GameFrame_Render
  // @0x46674 on the trigger frame — drawTimer(0) @0x45880 paints the digits
  // before the alarm/expiry dispatch @0x457b0/@0x457f4 installs the NEXT
  // frame's EventMgr owner, so the held trigger frame must paint them too.
  assert.match(FRAME_LOOP_SRC, /function paintRop2RoomTimerHud\(c, gameFrameOwnerOverride = false\) \{[\s\S]{0,800}?readRop2TimerHudGate\(c, session, gameFrameOwnerOverride, quikSaveFrameHold\)/,
    'the room HUD delegates to the owner gate (S11-05 override / S15-01-RF2 held QuikSave frame)');
  assert.match(FRAME_LOOP_SRC, /quikSaveFrameHold = c\.state\.save\.worldSavePopupFrame === true/,
    'the held QuikSave trigger frame is read from c.state.save.worldSavePopupFrame');
  const gateBody = frameLoopBody('readRop2TimerHudGate');
  assert.match(gateBody, /if \(!gameFrameOwnerOverride && !quikSaveFrameHold && !isRoP2IdleRoomOwner\(session\)\) return null;/,
    'the room HUD returns unless the GameFrame owns the frame (S11-05 override / S15-01-RF2 held QuikSave frame)');
  assert.ok(FRAME_LOOP_SRC.includes('timer.loaded === true'), 'the G+0x44 loaded guard stays (@0x45140)');
  assert.ok(FRAME_LOOP_SRC.includes('timer.limitMs > 0'), 'the limit!=0 guard stays (@0x4514c)');
  // The gate opens on idle AND the planner still yields the 8 digit cells.
  assert.equal(isRoP2IdleRoomOwner({ wait: null, funcQueue: [] }), true);
  const ops = planTimerHud({ readout: roP2TimerReadout(595750), showY: 50 });
  assert.equal(ops.length, 8, 'idle room with an armed timer: 8 cells');
});

test('ME-3: the expiry one-shot paints one 00:00:00 frame through both production feeds', () => {
  // The expiring poll's entry-sampled remain (<= 0) bypasses the
  // loaded/limit AND idle gates exactly once (native draws BEFORE the
  // @0x457c0 tail in the same call): the room feed
  // (paintRoP2RoomTimerHud) and the minigame PLAY feed
  // (paintRoP2MiniFrame miniRoomTimer) each consume it; rop2PaintFrame
  // paints mini XOR overlays, so exactly one live canvas wins it.
  assert.match(FRAME_LOOP_SRC, /function paintRop2RoomTimerHud\([\s\S]{0,800}?readRop2TimerHudGate\(/,
    'the room HUD reads the expiry-capable gate');
  const gateBody = frameLoopBody('readRop2TimerHudGate');
  assert.ok(gateBody.indexOf('readRop2TimerExpiryPaint(') >= 0
    && gateBody.indexOf('readRop2TimerExpiryPaint(') < gateBody.indexOf('isRop2Timer2Running('),
  'the room HUD consumes the one-shot before the loaded/limit/idle guards');
  assert.match(frameLoopBody('readRop2TimerExpiryPaint'), /takeTimerExpiryPaint/,
    'the room HUD gate consumes session.takeTimerExpiryPaint');
  assert.match(minigamesBody('readRop2MiniRoomTimer'), /takeTimerExpiryPaint/,
    'the minigame PLAY feed consumes the one-shot for drawTimer(1)');
  assert.match(minigamesBody('paintRop2MiniFrame'), /readRop2MiniRoomTimer\(c\)/,
    'paintRop2MiniFrame reaches the expiry-consuming mini timer read');
  assert.ok(MINIGAMES_HOST_SRC.includes('c.state.world.nav?.view?.showY'),
    'the minigame timer feed reads the live c.state.world.nav showY');
  for (const remain of [0, -100]) {
    const ops = planTimerHud({ readout: roP2TimerReadout(remain), showY: 50 });
    assert.equal(ops.length, 8, `remain ${remain}: 8 zero cells planned`);
    assert.deepEqual(ops.map((o) => o.srcX), [0, 0, 90, 0, 0, 90, 0, 0], '00:00:00 cells');
  }
});

/* -------------------------------------------------------- pack-2 viewport */

test('RoP2 DP rect is (0,50,240,300) — Map_initVar, NOT RoP1 (0,52,240,296) (0x5c34c/0x5c35c/0x5c36c/0x5c374/0x5c38c)', () => {
  assert.deepEqual({ ...ROP2_VIEWPORT }, { x: 0, y: 50, w: 240, h: 300 });
  assert.notDeepEqual({ ...ROP2_VIEWPORT }, { ...VIEWPORT }); // the correction input.md demands (2 px higher, 4 px taller)
});

test('Map_initVar derivation: 300x400 and 200x200 reference vectors (0x5c39c-0x5c494)', () => {
  const tall = rop2MapView(300, 400);
  assert.deepEqual(
    { showX: tall.showX, showW: tall.showW, camX: tall.camX, scrollX: tall.scrollX, maxCamX: tall.maxCamX, showY: tall.showY, showH: tall.showH, camY: tall.camY, scrollY: tall.scrollY, maxCamY: tall.maxCamY },
    { showX: 0, showW: 240, camX: 30, scrollX: 1, maxCamX: 60, showY: 50, showH: 300, camY: 50, scrollY: 1, maxCamY: 100 },
  );
  const small = rop2MapView(200, 200);
  assert.deepEqual(
    { showX: small.showX, showW: small.showW, camX: small.camX, scrollX: small.scrollX, showY: small.showY, showH: small.showH, camY: small.camY, scrollY: small.scrollY },
    { showX: 20, showW: 200, camX: 0, scrollX: 0, showY: 100, showH: 200, camY: 0, scrollY: 0 },
  );
  // camera clamps into [0,maxCam]
  assert.equal(rop2MapView(300, 400, { camX: 999 }).camX, 60);
  assert.equal(rop2MapView(300, 400, { camX: -5 }).camX, 0);
});

test('one transform shared by renderer + hit test: screen = world + show - cam, round-trips inside the show rect (Cursor_drawCursor 0x30f58)', () => {
  const view = rop2MapView(300, 400, { camX: 12, camY: 40 });
  assert.deepEqual(rop2WorldToScreen(100, 200, view), { x: 100 + (0 - 12), y: 200 + (50 - 40) });
  const p = { x: 155, y: 260 };
  assert.deepEqual(rop2ScreenToWorld(...Object.values(rop2WorldToScreen(p.x, p.y, view)), view), p);
});

/* ------------------------------------ RoP1 byte-identical (shared file!) */

test('RoP1 exports in src/render/viewport.js are UNCHANGED golden vectors (additive-only proof)', () => {
  assert.deepEqual({ ...VIEWPORT }, { x: 0, y: 52, w: 240, h: 296 }); // loadResource 0x507a4..0x507d8
  const large = viewportGeometry(300, 400);
  assert.deepEqual(large, {
    mapW: 300, mapH: 400, camX: 30, camY: 52, originX: -30, originY: 0, displayedW: 240, displayedH: 296,
  });
  const small = viewportGeometry(200, 200);
  assert.deepEqual(small, {
    mapW: 200, mapH: 200, camX: 0, camY: 0, originX: 20, originY: 100, displayedW: 200, displayedH: 200,
  });
  assert.deepEqual(worldToScreen(100, 100, large), { x: 70, y: 100 });
  assert.deepEqual(screenToWorld(70, 100, large), { x: 100, y: 100 });
  assert.deepEqual(cameraForCenter(100, 100, 200, 200), { x: 0, y: 0 });
  assert.deepEqual(cameraForCenter(150, 200, 300, 400), { x: 30, y: 52 });
  // the RoP1 path must not have learned about the pack-2 rect:
  assert.equal(ROP2_VIEWPORT.y, 50);
  assert.notEqual(VIEWPORT.y, ROP2_VIEWPORT.y);
});

test('S18-V02: an overdue draw keeps the signed seconds digit and plots srcX -9 (native garbled frame)', () => withStrictOriginalRoP2(() => {
  // GameFrame_drawTimer 0x451b0/0x451e8/0x45218 divide SIGNED (helper
  // 0x82f50); only the millisecond remainder is clamped at 0x45254. With
  // -1000 ms the seconds quotient is -1 and the seconds-ones cell is -1,
  // so the last countdown frame selects sheet column -9.
  const d = roP2TimerReadout(-1000);
  assert.equal(d.minutes, 0);
  assert.equal(d.seconds, -1, 'signed seconds quotient (idiv, not a <=0 blanket clamp)');
  assert.equal(d.secondsTens, 0);
  assert.equal(d.secondsOnes, -1, 'signed remainder keeps the -1 digit');
  assert.equal(d.centis, 0, 'the millisecond remainder alone is clamped to 0');
  assert.deepEqual([roP2TimerReadout(-999).seconds, roP2TimerReadout(-999).secondsOnes], [0, 0],
    'down to -999 still reads seconds 0 (all zeros)');
  assert.equal(roP2TimerReadout(-2000).seconds, -2, 'each further second keeps its signed quotient');

  const ops = planTimerHud({ readout: d, showY: 50 });
  assert.equal(ops.length, 8);
  assert.equal(ops[4].srcX, -9, 'seconds-ones cell is sheet column -9 (not repaired to 0)');
  assert.deepEqual(ops.slice(0, 4).map((o) => o.srcX), [0, 0, 90, 0]);
}));

test('S18-R4-03 / S18-V02: the HUD painter reproduces the negative source column row-wrap into previous strip row', () => withStrictOriginalRoP2(() => {
  // GM_DrawImageMirrorClip565 @0x51c58..0x5231c: packed 4-bit row addressing reads
  // previous row's end (stride 50 bytes = 100 nibbles). For srcX = -9, rows 1..12 read
  // columns 91..98 of previous rows (strip rows 0..11), painting deterministic 0xd000 colon pixels.
  const calls = [];
  const ctx = { drawImage: (...args) => calls.push(args) };
  const strip = { width: 99, height: 13 };
  const ops = planTimerHud({ readout: roP2TimerReadout(-1000), showY: 50 });
  const audit = paintRoP2TimerHud(ctx, ops, strip);
  assert.equal(audit.painted, 8, '8 cells painted including wrapped overdue cell');
  assert.ok(calls.every(([, sx]) => sx >= 0), 'no negative source x is passed to drawImage');
  const wrappedCall = calls.find(([, sx]) => sx === 91);
  assert.ok(wrappedCall, 'draws wrapped colon pixels from strip srcX 91');
  assert.deepEqual(wrappedCall.slice(1), [91, 0, 8, 12, 118, 32, 8, 12], 'wrapped colon draw parameters');
}));
});

// --- tests/rop2-render-select-geometry.test.js ---
await __suiteDescribe("rop2-render-select-geometry", async () => {
/** RoP2 render-pack op64/65 SELECT BOX geometry contract: THE one frozen row
 *  table (box x/width, row height/pitch, per-row rects, inclusive hit zones,
 *  two-tap rule, close-fade tables, countdown presentation) — every number
 *  cited to assets/guest/libroomofprey2.arm32 (spec .analysis/rop2/spec-port/
 *  select.md). Consumers (ui/rop2/select, host) must import, never re-type. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));

test('the frozen box table: x=(lcdW-161)>>1 (39 @240), w 161, wrap 147, gap 5, HEIGHT_HAN 11, rowH 16/line (0x3c714-0x3c7c8, 0x3a554-0x3a5a0, 0x2e6e4)', () => {
  const b = ROP2_SELECT.box;
  assert.equal(b.x(240), (240 - 161) >> 1); // 0x3c7c0
  assert.equal(b.x(240), 39);
  assert.equal(b.x(320), (320 - 161) >> 1, 'live lcdW: 79 on a 320-wide phone — the old bake froze 39');
  assert.equal(b.boxY(0, 34, 400), 146); // (400-74-34)>>1
  assert.equal(b.boxY(0, 34, 480), (480 - 74 - 34) >> 1, 'live lcdH in the boxY arm');
  assert.equal(b.w, 161);
  assert.equal(b.wrapWidth, 161 - 14); // 0x3a554 sub r7,sl,#0xe
  assert.equal(b.rowGap, 5); // 0x3dbd8
  assert.equal(b.heightHan, 11); // HF_Initialize via onStartApp 0x2e6e4
  assert.equal(b.lineHeight, 11 + 5);
  assert.equal(b.textInsetX, 7); // 0x3a610
  assert.equal(b.textInsetY, 3); // 0x3a614
  assert.equal(b.backdropColor, '#191817'); // literal 0x3dc90
  assert.equal(b.backdropAlphaPct, 80); // 0x3da60 mov ip,#0x50 (PERCENT, 0x33d14)
  assert.ok(Object.isFrozen(ROP2_SELECT) && Object.isFrozen(b));
});

test('op token/row counts + two-tap + back zones + row colours pinned (0x3c6ac/0x39ab8/0x61c64/0x3a6c8)', () => {
  assert.deepEqual({ ...ROP2_SELECT.ops[64] }, { tokens: 8, rows: 3 });
  assert.deepEqual({ ...ROP2_SELECT.ops[65] }, { tokens: 6, rows: 2 });
  assert.equal(ROP2_SELECT.twoTap.confirm, 'confirm');
  assert.equal(ROP2_SELECT.twoTap.move, 'move');
  assert.deepEqual(rop2SelectBackZones(240, 400).map((z) => [z.x, z.y, z.w, z.h]), [[0, 391, 240, 9], [190, 370, 50, 30]]);
  assert.deepEqual(rop2SelectBackZones(320, 480).map((z) => [z.x, z.y, z.w, z.h]), [[0, 471, 320, 9], [270, 450, 50, 30]], 'H-9 / W-50, H-30 against the LIVE device (0x61c64/0x61c94)');
  assert.deepEqual(
    { ...ROP2_SELECT.rowColors },
    {
      selectedBody: '#6d7867', selectedAltBody: '#202020', selectedEdges: '#deead3', unselectedBody: '#303125',
      textSelected: '#ffffff', textUnselected: '#5c5c5c', selectedAlphaPct: 100, unselectedAlphaPct: 80,
    },
  );
});

test('close-animation fade tables are byte-pinned (@0x85fcc, 0x3d918-0x3dc20)', () => {
  assert.deepEqual(Array.from(ROP2_SELECT.close.altFlags), [1, 0, 1, 0, 0, 0, 0]);
  assert.deepEqual(Array.from(ROP2_SELECT.close.selectedAlpha), [100, 100, 100, 100, 100, 50, 0]);
  assert.deepEqual(Array.from(ROP2_SELECT.close.unselectedAlpha), [80, 80, 80, 50, 0, 0, 0]);
  assert.equal(ROP2_SELECT.close.closeAt, 8); // cmp r2,#8 -> closeEvtPopup 0x39780
  assert.equal(ROP2_SELECT.close.timeoutStartsAt, 2); // expiry lands mid-draw: 1 -> 2 same frame
  assert.equal(ROP2_SELECT.close.everyOtherFrame, true); // 0x3dc00 tst r3,#1
});

test('2-row x 1-line geometry at showY 0: box (39,146), rows 146/167 h16, boxHDraw 47, backdrop (0,141,240,47), yBase 188 (0x3c7d4/0x3da0c)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  assert.equal(g.boxX, 39);
  assert.equal(g.contentH, 16 * 2 + 11 * 2 - 20, 'contentH formula 0x3c750');
  assert.equal(g.contentH, 34);
  assert.equal(g.boxY, 146); // (326-34)>>1
  assert.deepEqual(g.rows.map((r) => [r.x, r.y, r.w, r.h]), [[39, 146, 161, 16], [39, 167, 161, 16]]);
  assert.equal(g.boxHDraw, 47); // 16*2+5*2+5 — painted backdrop height
  assert.equal(g.yBase, 188); // boxY-5+boxHDraw — timer strip top
});

test('3-row mixed-line geometry + op-count validation (rows are the op64 shape)', () => {
  const g = rop2SelectGeometry({ lineCounts: [2, 1, 3], showY: 0 });
  assert.equal(g.rowCount, 3);
  assert.equal(g.totalLines, 6);
  assert.deepEqual(g.rows.map((r) => r.h), [32, 16, 48]);
  assert.deepEqual(g.rows.map((r) => r.y), [g.boxY, g.boxY + 37, g.boxY + 58]);
  assert.throws(() => rop2SelectGeometry({ lineCounts: [1], showY: 0 }), RangeError); // only op64/op65 exist
  assert.throws(() => rop2SelectGeometry({ lineCounts: [1, 1], showY: 0.5 }), RangeError);
});

test('row hit zones are inclusive on BOTH far edges and the 5 px gap hits nothing (0x39aa8 + 0x5ba4c)', () => withStrictOriginalRoP2(() => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  assert.equal(selectRowAt(39, 146, g), 0);
  assert.equal(selectRowAt(200, 162, g), 0, 'row 0 far corner (39+161, 146+16) inclusive');
  assert.equal(selectRowAt(39, 163, g), -1, 'gap rows y 163..166 belong to NO row');
  assert.equal(selectRowAt(39, 166, g), -1);
  assert.equal(selectRowAt(39, 167, g), 1);
  assert.equal(selectRowAt(201, 167, g), -1);
  assert.equal(selectBackZoneAt(120, 395), 0, 'MENU band strip 0,391,240,9 routes before rows');
  assert.equal(selectBackZoneAt(215, 385), 1, 'corner box 190,370,50,30');
  assert.equal(selectBackZoneAt(120, 300), -1);
  assert.equal(selectBackZoneAt(120, 475, { lcdW: 320, lcdH: 480 }), 0, 'the same strip lives at H-9 on every device');
  assert.equal(selectBackZoneAt(300, 470, { lcdW: 320, lcdH: 480 }), 1, 'corner box follows W-50/H-30 live');
}));

test('two-tap: first tap MOVES, second tap CONFIRMS; closePhase!=0 swallows all (0x39ac0/0x39b24)', () => {
  assert.equal(selectTapOutcome(1, 0), 'move');
  assert.equal(selectTapOutcome(1, 1), 'confirm');
  assert.equal(selectTapOutcome(-1, 0), 'none');
});

test('countdown presentation values: 15 s ticks 15..1 and commits at elapsed > 14000 (0x3d728 bgt gate, 0x3d7f4 ldivmods)', () => {
  assert.deepEqual(rop2SelectTimerValue(15, 0), { remaining: 15000, displaySeconds: 15, expired: false });
  assert.equal(rop2SelectTimerValue(15, 14000).displaySeconds, 1);
  assert.equal(rop2SelectTimerValue(15, 14000).expired, false, 'NO commit at exactly 14000 (bgt, not bge)');
  assert.equal(rop2SelectTimerValue(15, 14001).expired, true, 'commit the moment it would show 0');
  assert.equal(rop2SelectTimerValue(15, 999999).displaySeconds, 0);
  // native quirk: the %60000 modulo also expires at whole-minute boundaries
  assert.equal(rop2SelectTimerValue(90, 30000).remaining, 60000);
  assert.equal(rop2SelectTimerValue(90, 30000).displaySeconds, 0);
  assert.equal(rop2SelectTimerValue(90, 30000).expired, true, 'sec = 0 at 60 s remaining (0x3d7f4 modulo chain)');
  assert.throws(() => rop2SelectTimerValue(0, 5), RangeError, 'timerTotalSec > 0 gate (0x3da88)');
});

test('timer strip art is i/IMG_STIMER 77x9 with 11 cells of 7 (0x3a4d4 literal 0x85ff8, magic-div 0x3d504)', () => {
  const rec = manifest.records.find((r) => r.name === 'i/IMG_STIMER');
  const img = manifest.images.find((i) => i.id === rec.imageIds[0]);
  assert.deepEqual([img.width, img.height], [77, 9]);
  assert.equal(img.width % 11, 0);
  assert.equal(img.width / 11, ROP2_SELECT.timer.frameWidth);
});

test('timed select plan paints pill/underline/3 digit cells/bar at the cited rects (0x3dacc-0x3db2c, 0x3d5d4-0x3d724)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['예', '아니오'], sel: 0, timer: { totalSec: 15, elapsedMs: 0 } });
  const d = plan.draws;
  assert.deepEqual(d[0], { kind: 'rect', x: 0, y: 141, w: 240, h: 47, color: '#191817', alphaPct: 80 });
  assert.deepEqual(d[1], { kind: 'rect', x: 69, y: 188, w: 102, h: 12, color: '#191817', alphaPct: 80 }); // pill
  assert.deepEqual(d[2], { kind: 'rect', x: 70, y: 200, w: 100, h: 1, color: '#191817', alphaPct: 80 }); // underline
  assert.deepEqual(d.slice(3, 6).map((c) => [c.kind, c.srcX, c.x, c.y, c.w, c.h]), [
    ['strip-cell', 1 * 7, 77, 189, 7, 9], // tens of 15
    ['strip-cell', 5 * 7, 83, 189, 7, 9], // ones (x + fw - 1)
    ['strip-cell', 10 * 7, 90, 189, 7, 9], // unit glyph (cell 10, x + 2fw - 1)
  ]);
  assert.equal(d[6].w, 65); assert.equal(d[6].color, '#6d7867'); // bar bg 0x3d6e0 #0x41
  assert.equal(d[7].w, Math.floor((15 * 65) / 15), 'full bar at sec 15'); assert.equal(d[7].color, '#deead3');
  const late = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, timer: { totalSec: 15, elapsedMs: 14000 } });
  assert.equal(late.draws[7].w, Math.floor((1 * 65) / 15), '4 px at sec 1');
  const expired = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, timer: { totalSec: 15, elapsedMs: 15000 } });
  assert.deepEqual(expired.draws.slice(3, 5).map((c) => c.srcX), [0, 0], 'expired frame draws "00" (0x3d520-0x3d534)');
  assert.equal(expired.draws.filter((op) => op.color === '#deead3').length, 0, 'bar fill gone (sec 0 -> width 0 not emitted)');
  const untimed = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, timer: null });
  assert.ok(!untimed.draws.some((op) => op.kind === 'strip-cell'), 'untimed selects never draw a timer (0x3da90)');
});

test('row painting: selected = drawSelRectColor frame + white text; unselected = #303125 rect + #5c5c5c text (0x3a5bc-0x3a6b8)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['첫 번째', '두 번째'], sel: 1 });
  const frame = plan.draws.find((op) => op.kind === 'select-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h], [39, 167, 161, 16]);
  const unselected = plan.draws.filter((op) => op.kind === 'rect' && op.y === 146 && op.x === 43);
  assert.deepEqual([unselected[0].w, unselected[0].h, unselected[0].color, unselected[0].alphaPct], [153, 16, '#303125', 80]);
  const texts = plan.draws.filter((op) => op.kind === 'text');
  assert.deepEqual(texts.map((t) => [t.x, t.y, t.color]), [[46, 149, '#5c5c5c'], [46, 170, '#ffffff']]); // x+7, y+3
});

test('close-phase fade applies the table alphas; timeout path starts at phase 2 (0x3d92c-0x3d95c)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const p1 = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 1 });
  const p1frame = p1.draws.find((op) => op.kind === 'select-frame');
  assert.equal(p1frame.alphaPct, 100, 'altFlag[0]=1 keeps the SAME selAlpha (@0x3a65c str fp — the old 80 was the unselected alpha)');
  assert.equal(p1frame.body, '#202020', 'altFlag[0]=1 swaps the body to the literal @0x3a6d4');
  assert.deepEqual(p1.draws.filter((op) => op.kind === 'text').map((op) => op.text), ['b'], 'altFlag[0]=1 omits the selected label (@0x3a66c skips @0x3a620)');
  const p2 = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 2 });
  assert.equal(p2.draws.find((op) => op.kind === 'select-frame').alphaPct, 100, 'altFlag[1]=0 -> selected frame full alpha');
  assert.equal(p1.draws.filter((op) => op.kind === 'rect' && op.color === '#303125')[0].alphaPct, 80);
  const p6 = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 6 });
  assert.equal(p6.draws.find((op) => op.kind === 'select-frame').alphaPct, 50, 'selectedAlpha[5]=50');
  const p7 = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 7 });
  assert.equal(p7.draws.find((op) => op.kind === 'select-frame').alphaPct, 0, 'last frame fully faded');
  assert.throws(() => describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 9 }), RangeError);
});

test('line-count helper feeds HF parity (rowH = 16*lines with the pack-2 extent wrap at 147)', () => {
  assert.equal(rope2LineCount('짧은 선택지', 147), 1);
  assert.equal(rope2LineCount('가'.repeat(20), 147), 2, '20 Korean chars = 20*11 extent > 147 once');
  assert.equal(rope2LineCount('둘;줄', 147), 2, 'native ; hard break');
  const g = rop2SelectGeometryFromTexts(['가'.repeat(20), '나'], { showY: 0 });
  assert.deepEqual(g.rows.map((r) => r.h), [32, 16]);
});

test('live device: the 320x480 phone re-centres EVERY _lcdG-derived rect (box 79/186, rows 186/207, backdrop w 320, timer on CX=160, yBase 228)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0, lcdW: 320, lcdH: 480 });
  assert.equal(g.boxX, 79);
  assert.equal(g.boxY, 186, 'showY + ((480-74-showY)-34)>>1 — the frozen 146/400 bake lands the box 40 px too high on this phone');
  assert.deepEqual(g.rows.map((r) => [r.x, r.y, r.w, r.h]), [[79, 186, 161, 16], [79, 207, 161, 16]]);
  assert.equal(g.yBase, 228); // 186-5+47
  assert.equal(g.lcdW, 320);
  assert.equal(g.cx, 160);
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['예', '아니오'], sel: 0, timer: { totalSec: 15, elapsedMs: 0 } });
  const d = plan.draws;
  assert.deepEqual([d[0].x, d[0].w, d[0].h], [0, 320, 47], 'backdrop spans the LIVE width');
  assert.equal(d[1].x, 160 - 51, 'pill = CX-0x33 (0x3dacc)');
  assert.equal(d[2].x, 160 - 50, 'underline = CX-0x32 (0x3daf8)');
  assert.equal(d[3].x, 160 - 43, 'digits = CX-0x2b (0x3db1c)');
  assert.equal(d[6].x, 160 - 26, 'bar = CX-26 (0x3d6cc + unit cell + 4)');
  assert.throws(() => describeRoP2SelectDraw({ geometry: { ...g, lcdW: undefined }, texts: ['a', 'b'], sel: 0 }), /lcdW must be the live device width/, 'a baked/missing width fails closed, never re-bakes 240');
});

test('validate fail-closed on a broken STIMER binding; paint throws before touching ctx', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, timer: { totalSec: 15, elapsedMs: 100 } });
  assert.equal(validateRoP2SelectAssets(plan, { banks: { STIMER: [{ width: 77, height: 9 }] } }), true);
  assert.throws(() => validateRoP2SelectAssets(plan, {}), /rop2 select art unavailable: bank STIMER/);
  assert.throws(() => validateRoP2SelectAssets(plan, { banks: { STIMER: [{ width: 70, height: 9 }] } }), /70x9 != 77x9/);
  assert.throws(() => validateRoP2SelectAssets(plan, { banks: { STIMER: [{ width: 88, height: 9 }] } }), /frameWidth 8 != 7/);
  const calls = [];
  const ctx = { calls, globalAlpha: 1, save() {}, restore() {}, drawImage() { calls.push(1); }, fillRect() { calls.push(1); }, fillText() { calls.push(1); } };
  assert.throws(() => paintRoP2SelectPlan(ctx, plan, {}), /art unavailable/);
  assert.equal(calls.length, 0);
});

test('paint replays backdrop + cells via drawImage clip args', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 1, timer: { totalSec: 15, elapsedMs: 0 } });
  const calls = [];
  const img = { width: 77, height: 9 };
  const ctx = {
    globalAlpha: 1,
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', ...a, this.globalAlpha]); },
    drawImage(...a) { calls.push(['drawImage', ...a]); },
    fillText(t, x, y) { calls.push(['fillText', t, x, y]); },
  };
  const audit = paintRoP2SelectPlan(ctx, plan, { banks: { STIMER: [img] } });
  const cells = audit.audit.filter((a) => a.kind === 'strip-cell');
  assert.deepEqual(cells.map((c) => c.srcX), [7, 35, 70]);
  const clip = calls.find((c) => c[0] === 'drawImage' && c[2] === 7);
  assert.deepEqual(clip, ['drawImage', img, 7, 0, 7, 9, 77, 189, 7, 9]);
});

test('paint alpha DOMAINS: backdrop + unselected rows at 80 PERCENT (0.8), selected frame at 100 PERCENT (1.0), bar fills at 1.0 — the old /0xff scrambled them to 0.314/0.392 (EventMgr_drawSelect @0x3da60 mov ip,#0x50; MenuFrame_drawSelRectColor @0x62d48 -> DM_FillRectAlphaRGB @0x33d14)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 1, timer: { totalSec: 15, elapsedMs: 0 } });
  const calls = [];
  const ctx = {
    globalAlpha: 1,
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', ...a, this.globalAlpha]); },
    drawImage() {}, fillText() {},
  };
  paintRoP2SelectPlan(ctx, plan, { banks: { STIMER: [{ width: 77, height: 9 }] } });
  const alphaOf = (y, h) => calls.find((c) => c[0] === 'fillRect' && c[2] === y && c[4] === h)[5];
  assert.equal(alphaOf(141, 47), 0.8, 'backdrop (0,141,240,47) — old /0xff: 0.314');
  assert.equal(alphaOf(146, 16), 0.8, 'unselected row 0 body (43,146,153,16) at unselAlpha 80 PERCENT');
  assert.equal(alphaOf(167, 16), 1, 'selected row 1 frame body (42,167,155,16) at selAlpha 100 PERCENT — old /0xff: 0.392');
  assert.equal(alphaOf(188, 12), 0.8, 'timer pill 80 PERCENT (0x3dac0-0x3db08)');
  assert.equal(calls.filter((c) => c[0] === 'fillRect' && c[5] === 1 && c[2] === 193).length, 2, 'bar bg + fill at alphaPct 100');
  // guard rule at the shared painter: the divisor comes from the field NAME
  assert.equal(alphaFraction(plan.draws[0], 'backdrop'), 0.8);
  assert.throws(() => alphaFraction({ ...plan.draws[0], alphaPct: 0x50 / 0xff }, 'scrambled'), /not an integer PERCENT/);
});

test('domain guard pins every select alpha table entry as a valid PERCENT (close fade 100..0 never byte-domain)', () => {
  assert.deepEqual(Array.from(ROP2_SELECT.close.selectedAlpha).map((v) => assertAlphaPct(v)), [1, 1, 1, 1, 1, 0.5, 0]);
  assert.deepEqual(Array.from(ROP2_SELECT.close.unselectedAlpha).map((v) => assertAlphaPct(v)), [0.8, 0.8, 0.8, 0.5, 0, 0, 0]);
  assert.equal(assertAlphaPct(ROP2_SELECT.rowColors.selectedAlphaPct), 1);
  assert.equal(assertAlphaPct(ROP2_SELECT.box.backdropAlphaPct), 0.8);
  assert.throws(() => assertAlphaPct(0xff), /not an integer PERCENT 0\.\.100/);
});

test('S10-06: choice plan appends unconditional bottom MENU band (GameMenu_drawClrMenu 0x47304 called by EventMgr_Render 0x3fc08)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0, lcdW: 240, lcdH: 400 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0 });
  const rect = plan.draws.find((d) => d.kind === 'rect' && d.y === 400 - 9 && d.h === 9);
  assert.ok(rect, 'bottom band rect op exists');
  assert.equal(rect.x, 0);
  assert.equal(rect.w, 240);
  assert.equal(rect.color, '#0e110c');
  assert.equal(rect.alphaPct, 80);

  const img = plan.draws.find((d) => d.kind === 'image' && d.bank === 'GUI' && d.child === 12);
  assert.ok(img, 'bottom MENU label image op exists');
  assert.equal(img.x, 240 - 2);
  assert.equal(img.y, 400 - 1);
  assert.equal(img.anchor, 0x24);

  // Paint execution blits both the rect and the image anchor
  const calls = [];
  const fakeGui = [null, null, null, null, null, null, null, null, null, null, null, null, { width: 36, height: 7 }];
  const ctx = {
    globalAlpha: 1,
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', ...a, this.globalAlpha]); },
    drawImage(...a) { calls.push(['drawImage', ...a]); },
    fillText() {},
  };
  paintRoP2SelectPlan(ctx, plan, { banks: { GUI: fakeGui } });
  const fill = calls.find((c) => c[0] === 'fillRect' && c[2] === 391 && c[4] === 9);
  assert.ok(fill, 'DM_FillRectAlphaRGB 0x4734c executed');
  assert.equal(fill[5], 0.8, 'alpha 80%');
  const draw = calls.find((c) => c[0] === 'drawImage' && c[1] === fakeGui[12]);
  assert.ok(draw, 'IMG_GUI child 12 blitted');
  // applyAnchor(238, 399, 36, 7, 0x24) -> [202, 392]
  assert.deepEqual(draw.slice(2), [202, 392], 'anchored at (202, 392)');
});
});

// --- tests/rop2-render-title-geometry.test.js ---
await __suiteDescribe("rop2-render-title-geometry", async () => {
/** RoP2 render-pack TITLE + MAIN-MENU geometry contract: frozen tables, row
 *  origins, inclusive hit zones, sprite-motion timing, tap state machine,
 *  draw-plan order, and a fail-closed validator — every number cited to
 *  assets/guest/libroomofprey2.arm32 (.analysis/rop2/spec-port/title.md). */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));

function payload(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  assert.ok(entry && entry.payloadHex, `sprites.json payload ${name}`);
  assert.equal(entry.byteLength, entry.payloadHex.length / 2, `${name} byteLength`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}

function childSizes(name) {
  const record = manifest.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const titleRec = parseSpriteRecord(payload('s/SPR_TITLE'), 's/SPR_TITLE');
const mainRec = parseSpriteRecord(payload('s/SPR_MAIN'), 's/SPR_MAIN');
const subRec = parseSpriteRecord(payload('s/SPR_M_SUB'), 's/SPR_M_SUB');

test('s/SPR_TITLE parses exactly: 4 actions, cells 20/40/10/1 (manifest 759, 3927 B)', () => {
  assert.equal(titleRec.exactEof, true);
  assert.equal(titleRec.header.actionCount, 4);
  assert.deepEqual([0, 1, 2, 3].map((a) => getMaxFrame(titleRec, a, 0)), [19, 39, 9, 0]);
  assert.deepEqual(Array.from(ROP2_TITLE_MOTIONS.maxFrames), [19, 39, 9, 0]);
});

test('s/SPR_MAIN parses exactly: 40 actions with the 21/1/6/1 base cycle (manifest 750)', () => {
  assert.equal(mainRec.exactEof, true);
  assert.equal(mainRec.header.actionCount, 40);
  for (let a = 0; a < 40; a += 1) {
    const expect = a % 4 === 0 ? 20 : a % 4 === 1 ? 0 : a % 4 === 2 ? 5 : 0;
    assert.equal(getMaxFrame(mainRec, a, 0), expect, `SPR_MAIN action ${a} maxFrame`);
  }
});

test('s/SPR_M_SUB parses exactly: 11 actions x 16 cells (manifest 758)', () => {
  assert.equal(subRec.exactEof, true);
  assert.equal(subRec.header.actionCount, ROP2_SUBTITLE.actions);
  for (let a = 0; a < 11; a += 1) assert.equal(getMaxFrame(subRec, a, 0), ROP2_SUBTITLE.cells - 1);
});

test('_lcdG + art bindings are cited (DM_Initialize 0x37de8, Title_Initialize 0x38a98)', () => {
  assert.deepEqual({ ...ROP2_TITLE_LCD }, { W: 240, H: 400, CX: 120, CY: 200 });
  assert.equal(ROP2_TITLE_ART.titleSprite.definition, 's/SPR_TITLE'); // 0x85f20
  assert.equal(ROP2_TITLE_ART.titleSprite.container, 'i/IMG_TITLE'); // 0x85f30
  assert.equal(ROP2_TITLE_ART.mainSprite.definition, 's/SPR_MAIN'); // 0x863d0
  assert.equal(ROP2_TITLE_ART.subTitleSprite.container, 'i/IMG_M_SUB'); // 0x86400
  assert.equal(ROP2_TITLE_ART.press, 'i/IMG_PRESS'); // 0x85f10
  const press = childSizes('i/IMG_PRESS');
  assert.deepEqual(press[0], { width: 134, height: 5 }); // Title_Render child 0
  assert.deepEqual(childSizes('i/IMG_GRADE_12')[0], { width: 70, height: 82 });
});

test('main-menu .data tables pinned: ORDER {0,1,2,3,9,4} @0x8d49c, X @0x8d4a4, Y @0x8d4b0', () => {
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_ORDER), [0, 1, 2, 3, 9, 4]);
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_X), [1, -15, 1, 2, -18, -2]);
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_Y), [-57, -36, -16, 4, 25, 46]);
});

test('row origins are (CX+X, CY+Y): (121,143)…(118,246) — MenuFrame_Render 0x63ec4/0x63ed8', () => {
  const origins = ROP2_MAIN_MENU_ROWS.map((r) => [r.origin.x, r.origin.y]);
  assert.deepEqual(origins, [[121, 143], [105, 164], [121, 184], [122, 204], [102, 225], [118, 246]]);
});

test('row hit zones are origin+(-27,-7) 54x14 (0x632a8..0x632cc) and INCLUSIVE both edges (isPointInZone 0x5ba4c)', () => {
  const zones = ROP2_MAIN_MENU_ROWS.map((r) => r.zone);
  assert.deepEqual(zones.map((z) => [z.x, z.y, z.x + z.w, z.y + z.h]), [
    [94, 136, 148, 150], [78, 157, 132, 171], [94, 177, 148, 191],
    [95, 197, 149, 211], [75, 218, 129, 232], [91, 239, 145, 253],
  ]);
  assert.equal(titleRowAt(94, 136), 0, 'row 0 near corner inclusive');
  assert.equal(titleRowAt(148, 150), 0, 'row 0 far corner inclusive');
  assert.equal(titleRowAt(93, 136), -1, 'one px left misses');
  assert.equal(titleRowAt(149, 150), -1, 'one px right misses');
  assert.equal(titleRowAt(102 + 8, 225 - 7), 4, 'row 4 zone');
  assert.equal(titleRowAt(120, 300), -1);
  assert.equal(ROP2_MAIN_MENU_ROWS[4].target, 'cash-shop'); // selectMainMenu 0x6389c row 4
  assert.deepEqual(Array.from(ROP2_MAIN_MENU_TARGETS), ['start', 'options', 'help', 'network', 'cash-shop', 'quit']);
});

test('setMainSprMotion action = base + ORDER[row]*4 (0x610fc-0x61104)', () => {
  assert.equal(ROP2_MAIN_MENU_MOTION.actionFor(0, 1), 1, 'row0 group0 static');
  assert.equal(ROP2_MAIN_MENU_MOTION.actionFor(5, 2), 2 + 4 * 4, 'row5 group4 pulse');
  assert.equal(ROP2_MAIN_MENU_MOTION.actionFor(4, 0), 36, 'row4 group9 select-in');
  assert.equal(ROP2_MAIN_MENU_MOTION.pulsePeriodFrames, 30, 'MenuFrame_Process 0x611c0 cmp #0x1e');
  assert.throws(() => ROP2_MAIN_MENU_MOTION.actionFor(6, 0), RangeError);
  assert.throws(() => ROP2_MAIN_MENU_MOTION.actionFor(0, 4), RangeError);
});

test('title timing: 50 ms period, EVEN-tick-only advance, frm wrap at >21 (0x68b4c/0x38718/0x38784)', () => {
  assert.equal(ROP2_TITLE_TICK.periodMs, 50); // MyTimer_setFrameRateMenu mov r0,#0x14
  assert.equal(ROP2_TITLE_TICK.advanceGate, 1);
  assert.equal(ROP2_TITLE_TICK.frmWrap, 21);
  // odd ticks are inert
  const st0 = { mot: 0, frm: 0, cell: 0 };
  assert.deepEqual(stepRoP2Title(st0, 1).state, st0, 'odd tick does not advance');
  assert.deepEqual(stepRoP2Title(st0, 2).state, { mot: 0, frm: 1, cell: 1 });
  // intro runs its 20 cells then flips to idle (0x38768 Title_changeSprMot(1))
  let s = { ...st0 };
  let tick = 0;
  let flips = 0;
  while (tick < 400 && s.mot === 0) { tick += 1; const r = stepRoP2Title(s, tick); s = r.state; flips += r.event === 'to-menu' ? 1 : 0; }
  assert.equal(s.mot, 1, 'intro finished -> idle');
  assert.equal(s.cell, 0, 'changeSprMot resets cell (0x38070)');
  assert.equal(s.frm, 0, 'changeSprMot resets frm (0x3806c)');
  // idle loops forever, never leaves mot 1, cell wraps 0..39; frm cycles 0..21
  let min = 99;
  let max = -99;
  for (let i = 0; i < 2000; i += 1) {
    tick += 1;
    s = stepRoP2Title(s, tick).state;
    assert.equal(s.mot, 1, 'idle loops without input');
    min = Math.min(min, s.cell);
    max = Math.max(max, s.cell);
    assert.ok(s.frm <= 21, `frm wrapped (<=21) at ${s.frm}`);
  }
  assert.equal(min, 0);
  assert.equal(max, 39);
});

test('tap state machine verbatim Title_KeyPressed 0x385e4 — no gate, key ignored (no RoP1 TITLE_INPUT_GATE!)', () => {
  assert.equal(roP2TitleTap({ mot: 0, frm: 3, cell: 5 }).state.mot, 1, 'intro tap -> idle (0x3861c)');
  assert.deepEqual(roP2TitleTap({ mot: 0, frm: 3, cell: 5 }).state, { mot: 1, frm: 0, cell: 0 });
  assert.equal(roP2TitleTap({ mot: 1, frm: 0, cell: 0 }).state.mot, 2, 'idle tap -> exit (0x38628)');
  assert.equal(roP2TitleTap({ mot: 1, frm: 0, cell: 0 }).event, null);
  assert.equal(roP2TitleTap({ mot: 2, frm: 0, cell: 3 }).event, 'to-menu', 'exit tap -> menu now (0x3860c)');
  assert.equal(roP2TitleTap({ mot: 3, frm: 0, cell: 0 }).event, 'to-menu');
  // exit overrun raises the handoff EXACTLY ONCE
  let s = { mot: 2, frm: 0, cell: 8 };
  let events = 0;
  for (let tick = 1; tick <= 40; tick += 1) {
    const r = stepRoP2Title(s, tick);
    s = r.state;
    events += r.event === 'to-menu' ? 1 : 0;
  }
  assert.equal(events, 1);
});

test('title draw order: clear -> sprite -> (idle only) prompt/press/version/grade (0x3863c)', () => withStrictOriginalRoP2(() => {
  const intro = describeRoP2TitleDraw({ mot: 0, cell: 0 });
  assert.deepEqual(intro.draws.map((d) => d.kind), ['clear', 'sprite']);
  const idle = describeRoP2TitleDraw({ mot: 1, cell: 2 });
  assert.deepEqual(idle.draws.map((d) => d.kind), ['clear', 'sprite', 'text', 'image', 'text', 'image']);
  assert.equal(idle.draws[1].flags, 0x12, 'SP_drawSprite caller flags (0x386c4 mov ip,#0x12)');
  assert.deepEqual([idle.draws[1].x, idle.draws[1].y], [120, 200]);
  const prompt = idle.draws[2];
  assert.equal(prompt.text, 'touch the screen');
  assert.equal(prompt.color, '#ff0000'); // 0x38800
  assert.deepEqual([prompt.x, prompt.y], [120, 332]); // y = 400-0x44 @0x38820
  assert.equal(prompt.mode, 'center'); // HF_DrawTextAnchorH mode 1
  const press = idle.draws[3];
  assert.deepEqual([press.x, press.y, press.anchor, press.alpha], [120, 348, 0x11, 0xff]); // 0x38874/0x3888c/0x388a8
  assert.equal(press.bank, 'PRESS');
  const version = idle.draws[4];
  assert.deepEqual([version.x, version.y, version.color], [120, 80, '#333333']); // 0x38940/0x3890c
  const grade = idle.draws[5];
  assert.deepEqual([grade.x, grade.y, grade.anchor], [240, 0, 0x21]); // 0x38968/0x38980
  assert.deepEqual(applyAnchor(grade.x, grade.y, 70, 82, grade.anchor), [170, 0]); // badge box 170..239 / 0..81
  assert.equal(ROP2_TITLE_OVERLAYS.gradeBox.x, 170);
  assert.throws(() => describeRoP2TitleDraw({ mot: 9 }), /bad title motion/);
}));

test('main-menu plan: clear -> s/SPR_TITLE action 3 backdrop -> 6 rows at cited origins (0x639f8/0x63e24)', () => {
  const plan = describeRoP2MainMenuDraw({
    backdropCell: 0,
    rowMots: [0, 1, 2, 3, 4, 5].map((i) => ROP2_MAIN_MENU_MOTION.actionFor(i, i === 0 ? 1 : 3)),
    rowCells: [7, 0, 0, 0, 0, 0],
  });
  assert.equal(plan.draws.length, 8);
  assert.deepEqual(plan.draws.map((d) => d.kind), ['clear', 'sprite', 'sprite', 'sprite', 'sprite', 'sprite', 'sprite', 'sprite']);
  assert.equal(plan.draws[1].action, 3, 'drawBack uses SPR_TITLE action 3 (0x63a6c mov r2,#3)');
  assert.deepEqual([plan.draws[1].x, plan.draws[1].y], [120, 200]);
  for (let i = 0; i < 6; i += 1) {
    const row = plan.draws[2 + i];
    assert.equal(row.sprite, 'MAIN');
    assert.equal(row.flags, 0x12);
    assert.deepEqual([row.x, row.y], [ROP2_MAIN_MENU_ROWS[i].origin.x, ROP2_MAIN_MENU_ROWS[i].origin.y]);
  }
});

test('start-menu rows y 142/170/198/226, rect 144|132 x 16 anchor 0x11, label y+3 centred (0x73f68)', () => {
  assert.deepEqual(Array.from(ROP2_START_MENU.rowYs), [142, 170, 198, 226]);
  assert.deepEqual(
    { w: ROP2_START_MENU.rect.wSelected, u: ROP2_START_MENU.rect.wUnselected, h: ROP2_START_MENU.rect.h, a: ROP2_START_MENU.rect.anchor },
    { w: 144, u: 132, h: 16, a: 0x11 },
  );
  assert.deepEqual(Array.from(ROP2_START_MENU.targets), ['new-game', 'continue', 'restart', 'collection']); // 0x75070
  assert.equal(ROP2_START_MENU.labelsBank, 't/T_MAINM');
  const plan = describeRoP2StartMenuDraw({ sel: 1, texts: ['처음부터', '불러오기', '다시하기', '컬렉션 리스트'], subTitle: 0 });
  assert.equal(plan.draws[1].kind, 'sprite'); // sub-title strip (SPR_M_SUB action 0)
  assert.deepEqual([plan.draws[1].x, plan.draws[1].y, plan.draws[1].flags], [120, 122, 0x11]); // 0x46e4c/0x46ea0
  const rects = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.deepEqual(rects.map((r) => [r.w, r.y, r.selected]), [[132, 142, false], [144, 170, true], [132, 198, false], [132, 226, false]]);
  const texts = plan.draws.filter((d) => d.kind === 'text');
  assert.deepEqual(texts.map((t) => t.y), [145, 173, 201, 229]); // y+3 @0x74030
  assert.equal(texts[1].color, '#ffffff');
  assert.equal(texts[0].color, '#6e6e6e');
});

test('start-menu + main-menu two-tap semantics: first tap MOVES, second ACTIVATES (0x632f8-0x63328)', () => {
  assert.equal(roP2TapOutcome(2, 0), 'move');
  assert.equal(roP2TapOutcome(2, 2), 'activate');
  assert.equal(roP2TapOutcome(-1, 0), 'none');
  assert.equal(startMenuRowAt(48, 142, 0), 0, 'selected row zone starts at 48');
  assert.equal(startMenuRowAt(54, 142, 1), 0, 'unselected row zone starts at 54');
  assert.equal(startMenuRowAt(47, 142, 1), -1);
  assert.equal(startMenuRowAt(54 + 132, 142 + 14, 1), 0, 'inclusive far corner');
});

test('confirm popup: NewGame_Render layers — info frame (38,137,164,44), band (0,201,240,53), 0xb2c899 msg at 214, labels at 278, rows y 275 w 66 at x 45/129 (0x75650)', () => {
  // move-back-means: band (0,201,240,53) -> the old _popMsg-stash rect (80,190,80,19)
  assert.deepEqual(
    { ...ROP2_CONFIRM_POPUP.band },
    { x: 0, y: 201, w: 240, h: 53, style: 1, alphaPct: 0x50 },
  );
  // move-back-means: info frame (38,137,164,44) -> no info frame at all
  assert.deepEqual({ ...ROP2_CONFIRM_POPUP.info }, { x: 38, y: 137, w: 164, h: 44 });
  // move-back-means: info lines at 147/161 #fdff9a -> no info lines
  assert.deepEqual({ ...ROP2_CONFIRM_POPUP.infoLines }, { x: 120, y0: 147, y1: 161, color: '#fdff9a', mode: 'center' });
  // move-back-means: msg pitch 16 -> 15 re-asserts RoP1's row advance against RoP2's
  // single-HF-call body (HF_DrawTextAnchorH2 step `add r2,r2,#5` @0x55360 =
  // HEIGHT_HAN+5 = 16; drawPopupOnlyMsgY makes ONE call @0x62f40). audit popup-multiline-pitch-15.
  assert.deepEqual({ ...ROP2_CONFIRM_POPUP.msg }, { x: 120, y: 214, color: '#b2c899', mode: 'center', lineHeight: 16 });
  assert.equal(ROP2_CONFIRM_POPUP.noticeMsgY, 222, 'move back means the notice line leaves y222');
  assert.deepEqual(ROP2_CONFIRM_POPUP.rows.y, 275);
  assert.deepEqual(ROP2_CONFIRM_POPUP.rows, { y: 275, h: 16, w: 66, entry0x: 45, entry1x: 129, deleteNotice: { x: 87, y: 275, w: 66, h: 16 } });
  const plan = describeRoP2ConfirmDraw({ sel: 1, bodyText: '저장한 데이터를 불러옵니다.;이대로 진행하시겠습니까?', subTitle: null, rowLabels: ['예', '아니오'] });
  const kinds = plan.draws.map((d) => d.kind);
  // move-back-means: kinds lose round-frame + row labels and regain the 1-line frame
  assert.deepEqual(kinds, ['menu-backdrop', 'round-frame', 'popup-frame', 'text', 'text', 'sel-rect', 'sel-rect', 'text', 'text']);
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'text').slice(0, 2).map((t) => [t.x, t.y, t.color]), [[120, 214, '#b2c899'], [120, 230, '#b2c899']]); // msgY, +16 (HEIGHT_HAN+5 @0x55360)
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'text').slice(2).map((t) => [t.x, t.y, t.color]), [[78, 278, '#4c4c4c'], [162, 278, '#ffffff']]); // unselected grey / selected white
  assert.deepEqual(plan.notes, ['save-info-unavailable:floor/room/time (pre-game save readers)']);
  const planInfo = describeRoP2ConfirmDraw({ sel: 1, bodyText: 'a;b', subTitle: null, rowLabels: ['예', '아니오'], infoLines: ['1층 현관', '양수연 00:00:00'] });
  assert.deepEqual(planInfo.draws.filter((d) => d.kind === 'text').slice(0, 2).map((t) => [t.x, t.y, t.color]), [[120, 147, '#fdff9a'], [120, 161, '#fdff9a']]);
  assert.deepEqual(planInfo.notes, []);
  const rows = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.deepEqual(rows.map((r) => r.selected), [false, true]);
  assert.equal(confirmRowAt(45, 275), 0, 'entry 0 inclusive corner');
  assert.equal(confirmRowAt(129 + 66, 275 + 16), 1, 'entry 1 inclusive far corner');
  assert.equal(confirmRowAt(120, 275), -1, 'gap between rows (111|129 inclusive edges)', );
  assert.equal(confirmRowAt(87, 275, { deleteNotice: true }), 'delete-ok', 'notice swallows all but the OK zone');
  assert.equal(confirmRowAt(45, 275, { deleteNotice: true }), -1);
});

test('popup frame style-1 band table is shared and pinned (drawPopupFrame_XYWH 0x62618)', () => {
  assert.deepEqual(Array.from(ROP2_POPUP_BANDS), ['#898989', '#575757', '#292929', '#000000', '#292929', '#575757', '#898989']);
  assert.deepEqual(
    { sel: ROP2_SEL_RECT_COLORS.selected, unsel: ROP2_SEL_RECT_COLORS.unselected, a: ROP2_SEL_RECT_COLORS.alphaPct },
    { sel: { body: '#444738', edges: '#e1bd76' }, unsel: { body: '#1e2217', edges: '#505342' }, a: 0x64 },
  );
});

test('pointInZoneRoP2 is inclusive on all four edges (0x5ba4c bgt/blt fail branches)', () => {
  const z = { x: 10, y: 20, w: 5, h: 5 };
  assert.ok(pointInZoneRoP2(10, 20, z));
  assert.ok(pointInZoneRoP2(15, 25, z));
  assert.ok(!pointInZoneRoP2(9, 20, z));
  assert.ok(!pointInZoneRoP2(16, 25, z));
  assert.ok(!pointInZoneRoP2(15, 26, z));
});

/* ------------------------------------------------------------------ paint */

function fakeCtx() {
  const calls = [];
  return {
    calls,
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    fillRect(...a) { calls.push(['fillRect', ...a.map((v) => Math.round(v)), this.globalAlpha]); },
    drawImage(...a) { calls.push(['drawImage', a[0]?.tag ?? 'img', ...a.slice(1).map((v) => Math.round(v))]); },
    fillText(t, x, y) { calls.push(['fillText', t, x, y]); },
    translate(x, y) { calls.push(['translate', Math.round(x), Math.round(y)]); },
    scale(x, y) { calls.push(['scale', x, y]); },
    canvas: { width: 240, height: 400 }, // the rasterizer clips to ctx.canvas (the live LCD)
    // a white LCD read-back, so the 565 alpha lerps are measurable; a put
    // records its rect and first pixel (the RMW write-back of a primitive)
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) }; },
    putImageData(d, x, y) { calls.push(['putImageData', Math.round(x), Math.round(y), d.width, d.height, `${d.data[0]},${d.data[1]},${d.data[2]}`, d]); },
  };
}

/** DM_FillRectAlphaRGB @0x33d14 over the white read-back (src/render/rop2/
 *  prim565.js, byte-exact per tests/rop2-parity-primitives.test.js):
 *  a = pct*255/100, (inv*0xf8|0xfc + a*S) >> 11|10, replicated. */
function lerpInk(css, pct) {
  const v = Number.parseInt(css.slice(1), 16);
  const a = Math.trunc((pct * 255) / 100) & 0xff; const inv = 255 - a;
  const r5 = (inv * 0xf8 + a * (v >> 16)) >> 11; const g6 = (inv * 0xfc + a * ((v >> 8) & 0xff)) >> 10;
  const b5 = (inv * 0xf8 + a * (v & 0xff)) >> 11;
  return `${(r5 << 3) | (r5 >> 2)},${(g6 << 2) | (g6 >> 4)},${(b5 << 3) | (b5 >> 2)}`;
}

function titleAssets() {
  const press = childSizes('i/IMG_PRESS');
  const grade = childSizes('i/IMG_GRADE_12');
  const titleKids = childSizes('i/IMG_TITLE');
  const mainKids = childSizes('i/IMG_MAIN');
  const subKids = childSizes('i/IMG_M_SUB');
  const surf = (w, h, tag) => ({ width: w, height: h, tag, px: new Uint8ClampedArray(w * h * 4) }); // .px: the wide parts run the shared 565 rasterizer (paintWidePartOp), canvas-free
  return {
    banks: {
      PRESS: press.map((c, i) => surf(c.width, c.height, `PRESS${i}`)),
      GRADE: grade.map((c, i) => surf(c.width, c.height, `GRADE${i}`)),
    },
    sprites: { TITLE: titleRec, MAIN: mainRec, M_SUB: subRec },
    spriteImages: {
      TITLE: titleKids.map((c, i) => surf(c.width, c.height, `T${i}`)),
      MAIN: mainKids.map((c, i) => surf(c.width, c.height, `M${i}`)),
      M_SUB: subKids.map((c, i) => surf(c.width, c.height, `S${i}`)),
    },
  };
}

test('validate fail-closed: a malformed art binding THROWS, never paints silently', () => {
  const plan = describeRoP2TitleDraw({ mot: 1, cell: 0 });
  const good = titleAssets();
  assert.equal(validateRoP2TitleAssets(plan, good), true);
  const noPress = { ...good, banks: { GRADE: good.banks.GRADE } };
  assert.throws(() => validateRoP2TitleAssets(plan, noPress), /rop2 title art unavailable/);
  const badAction = { ...plan, draws: [{ ...plan.draws[1], action: 9 }] };
  assert.throws(() => validateRoP2TitleAssets(badAction, good), /action 9 out of range/);
  const zeroImage = { ...good, banks: { ...good.banks, GRADE: [{ width: 0, height: 82 }] } };
  assert.throws(() => validateRoP2TitleAssets(plan, zeroImage), /zero-size/);
  // paint() itself refuses: ctx is never touched
  const ctx = fakeCtx();
  assert.throws(() => paintRoP2TitlePlan(ctx, plan, { ...good, sprites: {} }), /art unavailable/);
  assert.equal(ctx.calls.length, 0, 'no partial painting before validation passes');
});

test('paint executes the plan: clear + real s/SPR_TITLE cells + overlays at anchored boxes', () => {
  const assets = titleAssets();
  const ctx = fakeCtx();
  const audit = paintRoP2TitlePlan(ctx, describeRoP2TitleDraw({ mot: 1, cell: 5 }), assets);
  const clear = ctx.calls.find((c) => c[0] === 'fillRect' && c[4] === 400);
  assert.ok(clear, 'full-stage black clear');
  const sprites = audit.audit.filter((a) => a.kind === 'sprite');
  assert.equal(sprites.length, 1);
  assert.ok(sprites[0].parts > 0, 'SPR_TITLE idle cell put real parts on screen');
  assert.ok(ctx.calls.some((c) => c[0] === 'drawImage' && c[1] === 'PRESS0'), 'press image blitted');
  const gradeCall = ctx.calls.find((c) => c[0] === 'drawImage' && c[1] === 'GRADE0');
  assert.deepEqual(gradeCall.slice(2), [170, 0], 'badge anchor 0x21 -> box (170,0)');
  const unknown = { kind: 'x', draws: [{ kind: 'bogus' }] };
  assert.throws(() => paintRoP2TitlePlan(fakeCtx(), unknown, assets), /unknown op/);
});

test('main-menu rows animate UNGATED every frame, the title sprite is even-tick gated (0x63ef0 vs 0x38718)', () => {
  // documented asymmetry: MAIN cell = drawn+1 every rendered frame; TITLE only every 2nd tick
  assert.equal(ROP2_MAIN_MENU_MOTION.cellAdvance.startsWith('drawn+1 every frame'), true);
  const s1 = stepRoP2Title({ mot: 1, frm: 0, cell: 0 }, 3).state;
  const s2 = stepRoP2Title(s1, 4).state;
  assert.equal(s1.cell, 0);
  assert.equal(s2.cell, 1);
});

test('paint alpha DOMAINS: sel-rect at 0x64 PERCENT -> globalAlpha 1.0, popup bands at 0x50 PERCENT -> 0.8 (drawMenuSelRect @0x62e94 / drawPopupFrame @0x627a8) — the old /0xff gave 0.392 / 0.314', () => {
  // Every fill is a DM_FillRectAlphaRGB 565 read-modify-write: the put's
  // first pixel is the PERCENT lerp over the read-back (the old /0xff domain
  // — 100/255, 0x50/255 — lerps to different words).
  const pxAt = (call, dx, dy) => {
    const d = call[6];
    const i = (dy * d.width + dx) * 4;
    return `${d.data[i]},${d.data[i + 1]},${d.data[i + 2]}`;
  };
  const ctx = fakeCtx();
  paintRoP2TitlePlan(ctx, describeRoP2StartMenuDraw({ sel: 0, texts: ['a', 'b', 'c', 'd'], subTitle: null }), {});
  const selRects = ctx.calls.filter((c) => c[0] === 'putImageData');
  assert.equal(selRects.length, 4, '4 rows (each batched into 1 putImageData: body + 4 edge bands)');
  const C = ROP2_SEL_RECT_COLORS;
  const at100 = new Set([C.selected.body, C.selected.edges, C.unselected.body, C.unselected.edges].map((c) => lerpInk(c, 100)));
  for (const c of selRects) {
    for (const sample of [pxAt(c, 3, 0), pxAt(c, 0, 1), pxAt(c, 1, 0), pxAt(c, c[3] - 2, 0), pxAt(c, c[3] - 1, 1)]) {
      assert.ok(at100.has(sample), 'alphaPct 0x64 = 100 PERCENT (a = 255: background-independent; old /0xff: 100/255 = 0.392)');
    }
  }
  const pop = fakeCtx();
  paintRoP2TitlePlan(pop, describeRoP2ConfirmDraw({ sel: 1, bodyText: 'x', subTitle: null }), {});
  const rects = pop.calls.filter((c) => c[0] === 'putImageData');
  // move-back-means: fill order is [round-frame][popup style-1 bands][2 confirm rows],
  // each composite primitive committed in one batched putImageData.
  assert.equal(rects.length, 4, 'round-frame + popup band + 2 confirm rows');
  const frame = rects[0];
  assert.deepEqual(
    [pxAt(frame, 1, 0), pxAt(frame, 0, 1), pxAt(frame, frame[3] - 1, 1), pxAt(frame, 1, frame[4] - 1), pxAt(frame, 1, 1)],
    [0, 0, 0, 0, 1].map((k) => lerpInk(k ? ROP2_ROUND_LINE_RECT.fill : ROP2_ROUND_LINE_RECT.edge, 0x32)),
    'round-frame alphaPct 0x32 = 50 PERCENT',
  );
  const band = rects[1]; // the seven full-width style-1 bands composited at (0, 201, 240, 53)
  assert.ok(band[1] === 0 && band[2] === 201 && band[3] === 240 && band[4] === 53, 'style-1 band covers (0,201,240,53) with black body at y=204..250');
  assert.deepEqual(
    [0, 1, 2, 3, 50, 51, 52].map((dy) => pxAt(band, 0, dy)),
    ['#898989', '#575757', '#292929', '#000000', '#292929', '#575757', '#898989'].map((c) => lerpInk(c, 0x50)),
    'alphaPct 0x50 = 80 PERCENT (old /0xff: 0.314)',
  );
  for (const c of rects.slice(2)) {
    for (const sample of [pxAt(c, 3, 0), pxAt(c, 0, 1), pxAt(c, 1, 0), pxAt(c, c[3] - 2, 0), pxAt(c, c[3] - 1, 1)]) {
      assert.ok(at100.has(sample), 'the two confirm rows keep the 100% sel-rect alpha');
    }
  }
});

test('quit buttons pinned from the BINARY words: sub/add #0x2f @0x4849c/0x484d8 + @0x63760/0x6379c -> centres 73/167, zones == drawn bodies', () => {
  // The 0x2f-read-as-29 misdecode (91/149) lives in the sibling-owned
  // ROP2_QUIT_CONFIRM table; THIS pin derives the true words straight from
  // the vendored image and asserts the title-owned ROP2_QUIT_APP matches.
  const img = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL));
  const word = (va) => img.readUInt32LE(va);
  assert.equal(word(0x4849c), 0xe240002f, 'QuitGame_Render: sub r0,r0,#0x2f');
  assert.equal(word(0x484d8), 0xe280002f, 'QuitGame_Render: add r0,r0,#0x2f');
  assert.equal(word(0x63760), 0xe240002f, 'QuitApp_Render: sub r0,r0,#0x2f');
  assert.equal(word(0x6379c), 0xe280002f, 'QuitApp_Render: add r0,r0,#0x2f');
  const half = word(0x4849c) & 0xff;
  assert.equal(half, 0x2f, 'the immediate is 47, not 29');
  assert.equal(ROP2_TITLE_LCD.CX - half, 73);
  assert.equal(ROP2_TITLE_LCD.CX + half, 167);
  assert.deepEqual([ROP2_QUIT_APP.rows.x0, ROP2_QUIT_APP.rows.x1], [73, 167]);
  // Anchor 0x11 centres the 66-wide body: drawn rects == touch zones exactly.
  assert.deepEqual({ ...ROP2_QUIT_APP.zones.yes }, { x: 73 - 33, y: 251, w: 66, h: 16 });
  assert.deepEqual({ ...ROP2_QUIT_APP.zones.no }, { x: 167 - 33, y: 251, w: 66, h: 16 });
});

test('subtitle strip cell threads through every strip-drawing plan (0..15); cash states 30+35 draw strip 10', () => {
  const texts = ['a', 'b', 'c', 'd'];
  const start = describeRoP2StartMenuDraw({ sel: 0, texts, subTitle: 0, subCell: 5 });
  assert.deepEqual([start.draws[1].sprite, start.draws[1].action, start.draws[1].cell], ['M_SUB', 0, 5]);
  const confirm = describeRoP2ConfirmDraw({ sel: 1, bodyText: 'x', subTitle: 4, subCell: 9 });
  assert.equal(confirm.draws.find((d) => d.kind === 'sprite').cell, 9);
  const net = describeRoP2NetPopupDraw({ netState: 0, askConn: 0, subCell: 3 });
  assert.deepEqual([net.draws[1].action, net.draws[1].cell], [3, 3]);
  const help = describeRoP2TitleHelpDraw({ section: 0, page: 0, header: 'h', lines: ['l'], geom: ROP2_HELPMENU, subCell: 7 });
  assert.equal(help.draws.find((d) => d.kind === 'sprite').cell, 7);
  assert.throws(() => describeRoP2StartMenuDraw({ sel: 0, texts, subTitle: 0, subCell: 16 }), /bad sub-title cell/);
  assert.throws(() => describeRoP2StartMenuDraw({ sel: 0, texts, subTitle: 0, subCell: -1 }), /bad sub-title cell/);
  // State 35 draws the M_SUB action-10 strip: drawCash calls
  // drawSubMenuTitle BEFORE its state switch (@0x6b164), and the state-35
  // slot (@0x6ba98) lands in drawCash (@0x6bcb8).
  const cash = describeRoP2CashOfflineDraw({ cashBuy: 1, bodyText: 'x', labels: ['예', '아니오'], subCell: 11 });
  assert.deepEqual([cash.draws[1].sprite, cash.draws[1].action, cash.draws[1].cell], ['M_SUB', 10, 11]);
});

test('served s/SPR_M_SUB: cells vary within every action (the strip shimmers, static-0 was wrong)', () => {
  const kids = childSizes('i/IMG_M_SUB');
  const cont = [{ children: kids }];
  for (let action = 0; action < ROP2_SUBTITLE.actions; action += 1) {
    const sigs = new Set();
    for (let cell = 0; cell < ROP2_SUBTITLE.cells; cell += 1) {
      const frame = drawSpriteCell(subRec, cont, { action, dir: 0, cell, x: 120, y: 122, flags: 0x11 });
      sigs.add(frame.parts.map((p) => `${p.child}@${p.left},${p.top}`).join('|'));
    }
    assert.ok(sigs.size >= 2, `M_SUB action ${action} animates across its 16 cells (got ${sigs.size} signatures)`);
  }
});

test('domain guard pins: *Pct is integer 0..100 (/100), *255 is integer 0..255 (/255); a byte in a percent slot THROWS instead of wrapping (0x33d14 has no clamp)', () => {
  assert.equal(assertAlphaPct(0x64), 1);
  assert.equal(assertAlphaPct(0x50), 0.8); // 0x50 = 80 PERCENT
  assert.equal(assertAlpha255(0xff), 1);
  assert.equal(assertAlpha255(100), 100 / 255); // the trap: 100 as a BYTE is 39%, not opaque
  assert.equal(alphaFraction({ alphaPct: 80 }), 0.8);
  assert.equal(alphaFraction({ backdropAlphaPct: 80 }), 0.8); // divisor from the FIELD NAME, not a literal
  assert.throws(() => assertAlphaPct(0xff), /not an integer PERCENT 0\.\.100/); // natively 0xff -> 138: SCRAMBLED, not dimmed
  assert.throws(() => alphaFraction({ alphaPct: 0x50 / 0xff }), /not an integer PERCENT/); // the old mis-scaled fraction shape cannot pass
  assert.throws(() => alphaFraction({ alpha255: 256 }), /not an integer BYTE 0\.\.255/);
  assert.throws(() => alphaFraction({}), /no alpha field/);
  assert.throws(() => alphaFraction({ alphaPct: 80, alpha255: 204 }), /exactly one/);
});
});

// --- tests/rop2-p2-10-boot-profile-read.test.js ---
await __suiteDescribe("rop2-p2-10-boot-profile-read", async () => {
const SEED = { options: [0, 0, 0, 2, 1, 0, 1], endings: [31, 7, 7, 0], smsAgreeCount: 3, didAgreeSmsCnt: 3 };
const pick = (p) => ({ options: p.options, endings: p.endings, smsAgreeCount: p.smsAgreeCount });
const decodeSobHex = (raw) => decodeOptionSave(Uint8Array.from(JSON.parse(raw).sob.match(/../g), (x) => Number.parseInt(x, 16)));

function makeHost(backingMap, throwCounts = {}) {
  const port = createLocalStoragePort({
    storage: {
      getItem(k) {
        if ((throwCounts[k] ?? 0) > 0) { throwCounts[k] -= 1; throw Object.assign(new Error('storage read refused'), { name: 'SecurityError' }); }
        return backingMap.has(k) ? backingMap.get(k) : null;
      },
      setItem: (k, v) => backingMap.set(String(k), String(v)),
      removeItem: (k) => backingMap.delete(String(k)),
    },
  });
  const session = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  const { c } = createRealRoP2HostContext({ session });
  c.patchPolicy = DEFAULT_ROP2_PATCH_POLICY;
  c.ports = { storage: port };
  c.state.art.menuArt = {};
  const saves = createRoP2SavesAdapter({
    storage: port,
    session: c.state.session.sessionObj,
    policy: DEFAULT_ROP2_PATCH_POLICY,
    publish: (k, v) => { c.canvas.dataset[k] = String(v); },
  });
  c.state.session.host.saves = saves;
  saves.mount();
  return { c, session, saves, keys: saves.envelopeKeys };
}

function seedShape(shape) {
  const backingMap = new Map();
  const h = makeHost(backingMap);
  assert.equal(h.saves.saveProfile(SEED), true);
  if (shape === 'sob-only') backingMap.delete(h.keys.profileKey);
  if (shape === 'profile-only') backingMap.delete(h.keys.sobKey);
  return { backingMap, keys: h.keys };
}

for (const shape of ['sob-only', 'profile-only', 'both']) {
  test(`P2-10 boot read refusal (${shape}): no zero-init overwrite; next load retains values and edits one option`, async () => {
    const { backingMap, keys } = seedShape(shape);
    const snapshot = Object.fromEntries(backingMap);
    const throwCounts = shape === 'sob-only' ? { [keys.sobKey]: 1 }
      : shape === 'profile-only' ? { [keys.profileKey]: 1 }
      : { [keys.profileKey]: 1, [keys.sobKey]: 1 };

    restoreRop2SavedProfile(makeHost(backingMap, throwCounts).c);
    assert.deepEqual(Object.fromEntries(backingMap), snapshot, `${shape}: refused boot read leaves disk untouched`);

    const boot2 = makeHost(backingMap);
    restoreRop2SavedProfile(boot2.c);
    const expected = { options: SEED.options, endings: SEED.endings, smsAgreeCount: 3 };
    assert.deepEqual(pick(boot2.saves.loadProfile()), expected);
    assert.deepEqual(pick(boot2.session.exportProfile()), expected);
    assert.equal(boot2.c.canvas.dataset.rop2OptionsApplied, SEED.options.join(','));

    await openRoP2TitleOptions(boot2.c);
    rop2TitleOptionsKey(boot2.c, 'down');
    rop2TitleOptionsKey(boot2.c, 'right'); // edit row 1 (bgm 0 -> 1) only
    assert.equal(rop2TitleOptionsKey(boot2.c, 'CLR'), 'options:cancel');
    const edited = { options: [0, 1, 0, 2, 1, 0, 1], endings: SEED.endings, smsAgreeCount: 3 };
    assert.deepEqual(pick(boot2.saves.loadProfile()), edited);
    assert.deepEqual(decodeSobHex(backingMap.get(keys.sobKey)), edited);
  });
}

test('P2-10 patched gameover flush on profile-only good storage retains prior sound OFF/sms and adds new ending', () => {
  const { backingMap, keys } = seedShape('profile-only');
  const h = makeHost(backingMap);
  h.session.profile.endings = [...SEED.endings];
  h.session.execute({ id: 0, pc: 0 }, { opcode: 15, offset: 0, operands: [28] }); // ending 28 -> [31,7,7,16]
  assert.equal(h.c.state.session.sessionObj.gameoverFlushEndings(), true);
  const expected = { options: SEED.options, endings: [31, 7, 7, 16], smsAgreeCount: 3 };
  assert.deepEqual(pick(h.saves.loadProfile()), expected);
  assert.equal(h.saves.loadProfile().options[0], 0);
  assert.deepEqual(decodeSobHex(backingMap.get(keys.sobKey)), expected);
});

test('P2-10 boot repeated throw + same-session recovery before options preserves options/endings/sms', async () => {
  const { backingMap, keys } = seedShape('both');
  const snapshot = Object.fromEntries(backingMap);
  const throwCounts = { [keys.profileKey]: Infinity, [keys.sobKey]: Infinity };
  const h = makeHost(backingMap, throwCounts);
  restoreRop2SavedProfile(h.c);
  assert.equal(typeof h.c.recoverRop2PendingProfile, 'function');
  assert.equal(h.c.rop2.pendingProfileSave ?? null, null);
  assert.deepEqual(Object.fromEntries(backingMap), snapshot);

  await openRoP2TitleOptions(h.c);
  assert.equal(h.c.state.menu.optOverlay.saveRefused, true);
  assert.equal(rop2TitleOptionsKey(h.c, 'CLR'), 'options:cancel');
  assert.deepEqual(Object.fromEntries(backingMap), snapshot);

  h.session.execute({ id: 0, pc: 0 }, { opcode: 15, offset: 0, operands: [28] });
  throwCounts[keys.profileKey] = 0;
  throwCounts[keys.sobKey] = 0;
  await openRoP2TitleOptions(h.c);
  assert.equal(h.c.recoverRop2PendingProfile, undefined);
  assert.deepEqual(pick(h.session.exportProfile()), { options: SEED.options, endings: [31, 7, 7, 16], smsAgreeCount: 3 });
  assert.equal(h.c.canvas.dataset.rop2OptionsApplied, SEED.options.join(','));
  assert.equal(rop2TitleOptionsKey(h.c, 'CLR'), 'options:cancel');
  assert.deepEqual(Object.fromEntries(backingMap), snapshot);

  await openRoP2TitleOptions(h.c);
  rop2TitleOptionsKey(h.c, 'down');
  rop2TitleOptionsKey(h.c, 'right'); // edit row 1 (bgm 0 -> 1) only
  assert.equal(rop2TitleOptionsKey(h.c, 'CLR'), 'options:cancel');
  const edited = { options: [0, 1, 0, 2, 1, 0, 1], endings: [31, 7, 7, 16], smsAgreeCount: 3 };
  assert.deepEqual(pick(h.saves.loadProfile()), edited);
  assert.deepEqual(decodeSobHex(backingMap.get(keys.sobKey)), edited);
});
});
