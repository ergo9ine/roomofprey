// Consolidated unit suite (13 source files): tests/unit/rop2/rop2-domain-p6.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { normalizeGeometry, ScriptDecodeError } from '../../../src/platform/classic/script.js';
import { createRoP2Boot } from '../../../src/packs/rop2/adapters/boot.js';
import { handleRop2Keydown } from '../../../src/packs/rop2/adapters/input-router.js';
import { rop2TitleOptionsTap } from '../../../src/packs/rop2/adapters/options.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { applyRoP2FrameRateIntent, getRoP2DefaultFrameSliceMs, getRoP2FrameSliceMs, installRoP2DefaultFrameRate, installRoP2MenuFrameRate, installRoP2NetFrameRate, setRoP2FrameSliceMs, stageRoP2FrameRateIntent } from '../../../src/packs/rop2/domain/cadence.js';
import { checkMapEdgeRoP2, cursorInitRoP2, cursorMoveToRoP2, cursorStartPointRoP2, cursorStepRoP2, edgeGateOpenRoP2, hitTestRoP2, resolveWorldTapRoP2, ROP2_DP, ROP2_EDGE_BAND, ROP2_EDGE_NONE, ROP2_EDGE_PRIORITY, ROP2_EVENT_NONE, ROP2_TRIGGER_ENTRY, ROP2_TRIGGER_OK, rop2MapViewRect, screenToWorldRoP2, worldInputEnabledRoP2, worldToScreenRoP2 } from '../../../src/packs/rop2/domain/cursor.js';
import { CONDITION_WIDTHS_ROP2, FUNCTION_OPCODE_MAX_ROP2, FUNCTION_WIDTH_VARIANTS_ROP2, FUNCTION_WIDTHS_ROP2, ROP2_GEOMETRY } from '../../../src/packs/rop2/domain/opcode.js';
import { createRoP2Options, cycleOption, OPTION_SPEED_FPS, OPTION_SPEED_PERIOD_MS, optionIntents, synchOptions } from '../../../src/packs/rop2/domain/options.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}
import { applyItemLoad, applyLoad, COLL_ITEM_MAX, COLL_ITEM_MIN, decodeItemSave, decodeOptionSave, decodeRunSave, defaultOptionSave, encodeItemSave, encodeOptionSave, encodeRunSave, FIELDS_CURRENT_CHECKPOINT_OMITS, ITEM_RECORD_MAX_TYPE, ITEM_SAVE_BYTES, ITEM_SAVE_FIELDS, OPTION_SAVE_BYTES, OPTION_SAVE_FIELDS, packNpcSwitchBank, PLAYTIME_CLAMP_MS, RECORD_NAMES, RESTART_CARRYOVER_FIELDS, RUN_SAVE_BYTES, RUN_SAVE_FIELD_BY_NAME, RUN_SAVE_FIELDS, RUN_SAVE_NOT_PERSISTED } from '../../../src/packs/rop2/domain/saves.js';
import { backgroundName, decodeRoP2Function, loadRoP2Scenario, objectImageName, spriteName, walkSceneFunctions } from '../../../src/packs/rop2/domain/scenario.js';
import { getSwitchDoor, getSwitchNpcRow, getSwitchSelect, mapDoorSwitchBase, npcSwitchBank, setSwitchDoor, setSwitchNpcRow, setSwitchSelect } from '../../../src/packs/rop2/domain/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { decodeHnfHeader, decodeRoP2Font, isRoP2FontRenderable } from '../../../src/packs/rop2/presentation/render/font.js';
import { describeRoP2MenuDraw, paintRoP2Menu, rop2HelpPageLines } from '../../../src/packs/rop2/presentation/render/menu.js';
import { rop2Css565 } from '../../../src/packs/rop2/presentation/render/prim565.js';
import { planRoomSprites } from '../../../src/packs/rop2/presentation/render/room.js';
import { describeRoP2HelpMenuDraw, describeRoP2NetManageDraw, describeRoP2OptMenuDraw, describeRoP2PopupMsgDraw, describeRoP2QuikSaveDraw, describeRoP2QuitConfirmDraw, describeRoP2SysMenuDraw, ROP2_HELP_PRODUCT, ROP2_HELP_VERSION, ROP2_HELPMENU, ROP2_LEAF_TABS, ROP2_NETMANAGE, ROP2_OPT_TAB, ROP2_OPTMENU, ROP2_QUIT_CONFIRM, ROP2_SAVE_POPUP, ROP2_SECONDARY_ART_SIZES, ROP2_SECONDARY_CANCEL_ZONES, ROP2_SECONDARY_SURFACES, ROP2_SUBTITLE_ZONE, ROP2_SYS_TAB, ROP2_SYSMENU, rop2HelpMaxPage, rop2LevelSegments, rop2OptRowY, rop2OptValueText, rop2PopupMsgFrame, validateRoP2SecondaryAssets } from '../../../src/packs/rop2/presentation/render/secondary.js';
import { describeRoP2SelectDraw, paintRoP2SelectPlan, rop2SelectGeometryFromTexts } from '../../../src/packs/rop2/presentation/render/select.js';
import { ROP2_SELECT } from '../../../src/packs/rop2/domain/select-rules.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { describeRoP2TitleHelpDraw, ROP2_SEL_RECT_COLORS } from '../../../src/packs/rop2/presentation/render/title.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { loadRoP2Sprites, spritePair } from '../../../src/packs/rop2/domain/data/sprites.js';
import { createRoP2SavesAdapter, importRoP2RunRecord, projectRoP2RunRecord } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { createRoP2SelectAdapter } from '../../../src/packs/rop2/adapters/ui/select.js';
import { createRoP2NativeMenu, resolveRoP2MenuAction } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { createRoP2NetManage, netManageConnectingTick, netManageFrame, netManageKey, netManageTap, ROP2_NETMANAGE_TOUCH } from '../../../src/packs/rop2/presentation/ui/net-manage.js';
import { helpKeyOutcome, helpTabAt, helpTabOutcome, leafTabOutcome, optMenuArrowAt, optMenuKeyVerdict, optMenuRowAt, optMenuTapOutcome, quikSaveKeyOutcome, quitConfirmOkOutcome, quitConfirmTapOutcome, quitConfirmToggle, ROP2_LEAF_SURFACE_BY_TAB, ROP2_SELF_TAB, ROP2_TITLE_SECONDARY_TARGETS, saveFlowGate, saveFlowSelect, saveFlowTick, secondaryCancelZoneAt, secondaryCursorShift, secondaryLeafTabAt, secondarySubtitleAt, sysMenuRowAt, sysMenuSelectAction, sysMenuTapOutcome } from '../../../src/packs/rop2/presentation/ui/secondary.js';
import { cases } from '../../headless/cases.mjs';
import { ROP2_SELECT_TOUCH_EXPECT as EXPECT, ROP2_SELECT_TOUCH_PROFILE as PROFILE, rop2SelectTouch } from '../../headless/rop2-select-touch.mjs';
import { roP2SceneString } from '../../headless/rop2-surface-menu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Clean host context for the title OptMenu NetManage tier (states 4/6/23). */
function createTitleNetHost(netState) {
  const c = {
    state: createRop2HostState(),
    canvas: { dataset: {} },
    patchPolicy: null,
    rop2SetSmsCount() {},
    rop2ApplyNetworkCadence() {},
    persistRoP2Profile() {},
    rop2: { session: { exportProfile: () => ({}) } },
  };
  c.state.menu.optOverlay = { sel: 7, netmanage: { netState, cursor: 1 } };
  c.state.session.host = {
    audio: { noteGesture() {}, handle() {} },
    title: { mount: () => { c.titleMounted = true; } },
    saves: { saveSmsAgreeCount() {} },
  };
  return c;
}

// --- tests/rop2-resources.test.js ---
await __suiteDescribe("rop2-resources", async () => {
/** GAME-PACK 2 (RoP2) sprite resource index + HNF font-pack decoder.
 *
 * Proves the pack-scoped RoP2 resource modules without touching game 1.
 * Reads the staged served pack when present, else the analysed corpus.
 */


const spritePrimary = fileURLToPath(new URL('../public/assets2/sprites.json', __TESTS_URL));
const spriteFallback = fileURLToPath(new URL('../.analysis/rop2/assets/sprites.json', __TESTS_URL));
const spriteFile = [spritePrimary, spriteFallback].find((p) => fs.existsSync(p));

const fontPrimary = fileURLToPath(new URL('../public/assets2/font.json', __TESTS_URL));
const fontFallback = fileURLToPath(new URL('../.analysis/rop2/assets/font.json', __TESTS_URL));
const fontFile = [fontPrimary, fontFallback].find((p) => fs.existsSync(p));

function loadSprite() {
  if (!spriteFile) return null;
  return JSON.parse(fs.readFileSync(spriteFile, 'utf8'));
}

function loadFont() {
  if (!fontFile) return null;
  return JSON.parse(fs.readFileSync(fontFile, 'utf8'));
}

test('rop2 sprites: loadRoP2Sprites indexes the 460-record corpus and proves RoP1 grammar fails', (t) => {
  const json = loadSprite();
  if (!json) return t.skip('RoP2 sprites.json not staged/analysed');
  const result = loadRoP2Sprites(json);
  assert.equal(result.raw.format, 'roomofprey2-sprite-audit-v1');
  assert.equal(result.rop1GrammarExact, 0, 'RoP1 grammar matches 0/351 RoP2 definitions');
  assert.equal(result.containerCount, 109);
  assert.equal(result.definitionCount, 351);
  assert.ok(result.byName.has('sno/SPR_NO_00'));
  assert.ok(result.byName.has('iao/IMG_AO_00'));
  assert.ok(result.byName.has('ic/IMG_CU_00'));
  assert.equal(result.byName.has('ino/IMG_NO_00'), false, 'ino image containers live in the manifest, not sprites.json');
});

test('rop2 sprites: spritePair gives ino/sno naming for resource id', () => {
  assert.deepEqual(spritePair(0), { image: 'ino/IMG_NO_00', definition: 'sno/SPR_NO_00' });
  assert.deepEqual(spritePair(41), { image: 'ino/IMG_NO_41', definition: 'sno/SPR_NO_41' });
});

test('rop2 sprites: unexpected format throws', () => {
  assert.throws(() => loadRoP2Sprites({ format: 'wrong', sprites: [] }), /unexpected sprites.json/);
  assert.throws(() => loadRoP2Sprites(null), /unexpected sprites.json/);
});

test('rop2 font: decodeHnfHeader parses the HNF magic bytes and geometry', () => {
  const h = decodeHnfHeader('48 4e 46 01 08 0b');
  assert.equal(h.magic, 'HNF');
  assert.equal(h.variant, 1);
  assert.equal(h.width, 8);
  assert.equal(h.height, 11);
  assert.equal(h.extra.length, 0);
  const k = decodeHnfHeader('48 4e 46 00 10 0b 08 04 04');
  assert.equal(k.width, 16);
  assert.equal(k.height, 11);
  assert.deepEqual(k.extra, [8, 4, 4]);
  assert.throws(() => decodeHnfHeader('00 01 02'), /bad magic/);
});

test('rop2 font: decodeRoP2Font validates ASCII 8x11 and Korean 16x11 headers', (t) => {
  const json = loadFont();
  if (!json) return t.skip('RoP2 font.json not staged/analysed');
  const font = decodeRoP2Font(json);
  assert.equal(font.ascii.width, 8);
  assert.equal(font.ascii.height, 11);
  assert.equal(font.ascii.identicalToRoP1Rfte, true);
  assert.equal(font.korean.width, 16);
  assert.equal(font.korean.height, 11);
  assert.equal(font.korean.identicalToRoP1Rftk, false);
  assert.equal(font.glyphPayloadsPresent, false);
  assert.equal(font.textRenderAvailable, false);
  assert.equal(isRoP2FontRenderable(font), false, 'HNF glyph payloads are not in font.json audit');
});
});

// --- tests/rop2-room-play-faithful.test.js ---
await __suiteDescribe("rop2-room-play-faithful", async () => {
/** GAME-PACK 2 (RoP2) ROOM PLAY — full-inspection suite (sweep-room-play).
 *
 *  Proves the native room loop against RoP2's own words (evidence trail:
 *  .analysis/rop2/sweep-room-play.md):
 *   - the LIVE device DP (Map_initVar @0x5c34c/0x5c360/0x5c380: DPX=0,
 *     DPY=50, DPW=lcdW, DPH=lcdH-100 read from _lcdG) — every geometry test
 *     runs on the 240x400 device AND a 320x480 device (never baked);
 *   - per-tap zone/door evaluation: a zone whose dispatched chunk evaluates
 *     FALSE is silent exactly like `EventMgr_checkEvent @0x3f7a8` (returns
 *     0, nothing queued, nothing journaled);
 *   - map-edge bands (@0x30c7c): gate FIRST per edge, LEFT(2)->RIGHT(3)->
 *     UP(0)->DOWN(1), 15px inclusive, s8>0 gate domain (canMoveMap @0x398e8);
 *     the edge beats the latched hotspot (@0x30dd8) and dispatches 255;
 *   - the full scene-change tail (`GameFrame_changeLoadRes @0x44c2c`:
 *     Map_loadMap + Cursor_initValue + GameFrame_InitValue +
 *     GameData_initUseData @0x41fd0 + door replay @0x41ca4), the deferred
 *     op46 load with loadWhat 4, and the fresh-center cursor math;
 *   - the banner gate (`GameFrame_KeyProc @0x44d58` `tst #0x80`: an inert
 *     consume that never hurries the 26-frame ramp);
 *   - F1 regression: the screenFx finishing frame stays BUSY (tickMovie
 *     @0x3fa3c returns 1 there) — a wait===null snapshot must never carry
 *     a running funcQueue (the fake-idle the browser world-tap cases ate);
 *   - stepped key cursor (5px, @0x31c94) vs touch move, clamps x[9,mapW-8]
 *     / y[8,mapH-8], dead-band camera on the SCROLLING axis only;
 *   - the softkey band (y>=365 logical) sits OUTSIDE the live show rect on
 *     both devices — a band tap is an inert consume, the room loop never
 *     moves the cursor there.
 */


const root = new URL('..', __TESTS_URL);
const pick = (rel) => ['public/assets2', '.analysis/rop2/assets']
  .map((p) => fileURLToPath(new URL(`${p}/${rel}`, root)))
  .find((p) => fs.existsSync(p));
const mapsFile = pick('maps.json');
const manifestFile = pick('manifest.json');
const contentFile = pick('content.json');
const spritesFile = pick('sprites.json');
assert.ok(mapsFile && manifestFile, 'RoP2 corpus not staged');

/** The live 320x480 device DP — Map_initVar reads _lcdG+0x4c/+0x4e; DPH =
 *  lcdH-100 = 380, DPW = lcdW = 320. The port's default DP is the 240x400
 *  device it ships on; EVERY geometry rule below is proved on both. */
const DP_320x480 = Object.freeze({ x: 0, y: 50, w: 320, h: 380 });

function corpus() {
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const mf = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const imageById = new Map(mf.images.map((im) => [im.id, im]));
  const imageDimensions = new Map();
  for (const record of mf.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(record.name || '');
    if (!m) continue;
    const first = imageById.get((record.imageIds || [])[0]);
    if (first) imageDimensions.set(Number(m[1]), { w: first.width, h: first.height });
  }
  const maps = [];
  for (const scene of scenario.byScene.values()) maps.push({ ...scene, id: scene.sceneId });
  return { scenario, maps, imageDimensions };
}

function newSession() {
  const { scenario, maps, imageDimensions } = corpus();
  const session = new RoP2GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0 });
  return { scenario, imageDimensions, session };
}

function settle(session, { picks = [], limit = 8000 } = {}) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`settle stall: wait=${session.wait}`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') { session.respondSelect(picks.length ? picks.shift() : 0); continue; }
    if (session.wait === 'minigame') throw new Error('settle: minigame handoff');
    if (session.wait === 'gameover') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}

function viewFor(dims, dp = ROP2_DP) {
  return rop2MapViewRect(dims.w, dims.h, dp);
}

// ---- 1. live device DP (Map_initVar @0x5c34c) ----

test('RP1 Map_initVar derivation is live per device: scenes 0/1 at 240x400 AND 320x480 re-derive show/cam/limits/center (never baked)', () => withStrictOriginalRoP2(() => {
  const { imageDimensions, scenario } = corpus();
  const dims0 = imageDimensions.get(scenario.byScene.get(0).imageId);
  const dims1 = imageDimensions.get(scenario.byScene.get(1).imageId);
  assert.deepEqual(dims0, { w: 320, h: 220 });
  assert.deepEqual(dims1, { w: 250, h: 220 });
  for (const dims of [dims0, dims1]) {
    for (const dp of [ROP2_DP, DP_320x480]) {
      const v = viewFor(dims, dp);
      const fits = dp.w >= dims.w;
      assert.equal(v.scrollX, fits ? 0 : 1);
      if (fits) {
        assert.equal(v.showX, (dp.w - dims.w) >> 1);
        assert.equal(v.showW, dims.w);
        assert.equal(v.camX, 0);
      } else {
        assert.equal(v.showX, 0);
        assert.equal(v.showW, dp.w);
        assert.equal(v.camX, (dims.w >> 1) - (dp.w >> 1));
      }
      assert.equal(v.maxCamX, Math.max(0, dims.w - dp.w));
      assert.equal(v.showY, dp.y + ((dp.h - dims.h) >> 1), 'a short map band-centers inside the LIVE DPH');
      assert.equal(v.showH, dims.h);
      assert.equal(v.scrollY, 0);
      // Fresh-entry center = cam + DP + show/2 (moveCenter @0x311fc).
      assert.deepEqual(cursorStartPointRoP2(v), {
        x: v.camX + dp.x + (v.showW >> 1),
        y: v.camY + dp.y + (v.showH >> 1),
      });
      // The device shift moves the LOGICAL window of the same world center.
      const other = viewFor(dims, dp === ROP2_DP ? DP_320x480 : ROP2_DP);
      const world = cursorStartPointRoP2(v);
      const here = worldToScreenRoP2(world.x, world.y, v);
      const there = worldToScreenRoP2(world.x, world.y, other);
      assert.notDeepEqual(here, there, 'a baked screen point would break across devices');
      assert.deepEqual(screenToWorldRoP2(here.x, here.y, v), world);
      // Cursor_initValue @0x312a0 limits follow the live show box.
      const c = cursorInitRoP2(v);
      assert.equal(c.limits.maxX, v.showW - 40);
      assert.equal(c.limits.maxY, v.showH - 20);
      assert.equal(c.step, 5);
    }
  }
}));

// ---- 2. the tap window, both devices ----

test('RP2 show-rect gate: Y tested FIRST and inclusive on both edges at both devices; outside taps are inert consumes', () => {
  const { imageDimensions, scenario } = corpus();
  const dims = imageDimensions.get(scenario.byScene.get(0).imageId);
  for (const dp of [ROP2_DP, DP_320x480]) {
    const v = viewFor(dims, dp);
    assert.equal(screenToWorldRoP2(120, v.showY - 1, v), null);
    assert.equal(screenToWorldRoP2(120, v.showY + v.showH + 1, v), null);
    assert.equal(screenToWorldRoP2(120, v.showY, v).y, 0);
    assert.equal(screenToWorldRoP2(120, v.showY + v.showH, v).y, dims.h);
    assert.equal(screenToWorldRoP2(v.showX - 1, v.showY + 5, v), null);
    assert.equal(screenToWorldRoP2(v.showX + v.showW + 1, v.showY + 5, v), null);
    const g = { titleBannerStep: -1 };
    const verdict = resolveWorldTapRoP2({
      g, logicalX: v.showX + 10, logicalY: v.showY + v.showH + 40,
      cursor: cursorInitRoP2(v), camera: { x: v.camX, y: v.camY }, view: v,
      world: { doors: [], zones: [], objects: [], edgeMap: [] },
    });
    assert.equal(verdict.type, 'consume-outside-map');
    assert.ok(!('cursor' in verdict), 'an inert consume must not hand back a moved cursor');
  }
});

// ---- 3. per-tap zone evaluation: a FALSE cond is silent ----

test('RP3 false-cond zone tap latches, dispatches NOTHING and journals NOTHING (checkEvent @0x3f7a8 queue-empty path), and stays repeatable', () => {
  const { scenario, session } = newSession();
  session.loadMap(0);
  settle(session, { picks: [0] });
  // Scene 0 C17 (the op21 hand-off target): ff 02 [03 03] f7061d / f7071e =
  // branch(selectSwitchEq(6) -> F29, selectSwitchEq(7) -> F30). Unarmed: both
  // arms false, no func queued — the exact native silence.
  const c17 = scenario.byScene.get(0).conditions.chunks.find((c) => c.id === 17);
  assert.equal(c17.hex, 'ff020303f7061df7071e');
  const zones = [{ x: 100, y: 100, w: 20, h: 20, eventId: 17, enabled: true }];
  const hit = hitTestRoP2({ x: 110, y: 110 }, { zones });
  assert.equal(hit.latched, true);
  assert.equal(hit.kind, 'zone');
  assert.equal(hit.eventId, 17);
  const fx = session.effects.length;
  const dispatched = session.dispatchEvent(ROP2_TRIGGER_OK, 17);
  settle(session);
  assert.equal(dispatched, false);
  assert.equal(session.effects.length, fx, 'silent: no textbox, no move, no halt effects');
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue.length, 0);
  assert.equal(session.dispatchEvent(ROP2_TRIGGER_OK, 17), false, 'repeatable — a miss corrupts nothing');
  assert.equal(session.dispatchEvent(ROP2_TRIGGER_OK, 400), false, 'an unknown id is equally silent (@0x3fa60 beq)');
  // Armed selectSwitch(6) and the SAME chunk dispatches (reader decides).
  const s2 = newSession().session;
  s2.loadMap(0);
  settle(s2, { picks: [0] });
  const before = s2.effects.length;
  setSwitchSelect(s2.game, 6, 1);
  assert.equal(getSwitchSelect(s2.game, 6), 1);
  assert.equal(s2.dispatchEvent(ROP2_TRIGGER_OK, 17), true, 'with the switch set the same zone tap queues F29');
  settle(s2);
  assert.ok(s2.effects.slice(before).some((e) => e.type === 'acquire'), 'F29 opens with op31[2] — the box arrives in-engine');
});

// ---- 4. edge bands: gate-first, priority order, edge-wins, closed fall-through ----

test('RP4 edge gate domain + scan order: LEFT(2)->RIGHT(3)->UP(0)->DOWN(1), each gate tested BEFORE its band, 15px inclusive', () => {
  assert.deepEqual([...ROP2_EDGE_PRIORITY], [2, 3, 0, 1]);
  const dims = { w: 320, h: 220 };
  const inDownBand = { x: 160, y: dims.h - ROP2_EDGE_BAND };   // mapH-15: inside
  const outDownBand = { x: 160, y: dims.h - ROP2_EDGE_BAND - 1 }; // one px up
  // s8>0 opens; 0 and 128..255 (negative s8) close (canMoveMap @0x398e8).
  for (const closed of [0, -1, 128, 200]) {
    assert.equal(edgeGateOpenRoP2([-1, closed, -1, -1], 1), false, `raw ${closed} closes DOWN`);
    assert.equal(checkMapEdgeRoP2(inDownBand, dims.w, dims.h, [-1, closed, -1, -1]), ROP2_EDGE_NONE);
  }
  assert.equal(edgeGateOpenRoP2([-1, 21, -1, -1], 1), true);
  assert.equal(checkMapEdgeRoP2(inDownBand, dims.w, dims.h, [-1, 21, -1, -1]), 1);
  assert.equal(checkMapEdgeRoP2(outDownBand, dims.w, dims.h, [-1, 21, -1, -1]), ROP2_EDGE_NONE);
  // GATE FIRST: an ungated LEFT band must not shadow the gated DOWN band —
  // @0x30c80 tests the LEFT gate BEFORE comparing the LEFT band, so the
  // closed LEFT falls through to the open DOWN.
  const corner = { x: ROP2_EDGE_BAND, y: dims.h - ROP2_EDGE_BAND };
  assert.equal(checkMapEdgeRoP2(corner, dims.w, dims.h, [-1, 21, 0, -1]), 1);
  // Both open: LEFT wins (first in priority).
  assert.equal(checkMapEdgeRoP2(corner, dims.w, dims.h, [-1, 21, 9, -1]), 2);
});

test('RP5 an eligible edge beats the latched hotspot (@0x30dd8) and dispatches 255/raw-id; a closed gate lets the hotspot through with 2', () => {
  const dims = { w: 240, h: 220 }; // a DP-wide map: both edges reachable
  const view = viewFor(dims);
  assert.equal(view.scrollX, 0);
  const doors = [{ x: 226, y: 100, w: 6, h: 20, eventId: 4, state: 0 }];
  const mk = (edgeMap) => resolveWorldTapRoP2({
    g: { titleBannerStep: -1 },
    logicalX: 230, logicalY: view.showY + 110, // world (230, 120): RIGHT band + door rect
    cursor: cursorInitRoP2(view), camera: { x: view.camX, y: view.camY }, view,
    world: { doors, zones: [], objects: [], edgeMap },
  });
  const edge = mk([-1, -1, -1, 31]);
  assert.equal(edge.type, 'edge');
  assert.equal(edge.dir, 3);
  assert.equal(edge.edge, 4, 'moveEdge is 1-keyed: RIGHT -> 4');
  assert.equal(edge.trigger, ROP2_TRIGGER_ENTRY);
  assert.equal(edge.eventId, 31);
  assert.equal(edge.hover.latched, false, 'an edge held skips the hotspot scan (@0x30734)');
  const door = mk([-1, -1, -1, 0]);
  assert.equal(door.type, 'hotspot');
  assert.equal(door.hover.kind, 'door');
  assert.equal(door.trigger, ROP2_TRIGGER_OK);
  assert.equal(door.eventId, 4);
  // A door whose event id > 255 cannot exist: the latch is UNSIGNED BYTE
  // (@0x30be4 ldrb), so 4 + 256 wraps to 4.
  const wrapped = hitTestRoP2({ x: 229, y: 110 }, { doors: [{ x: 226, y: 100, w: 6, h: 20, eventId: 4, state: 0 }] });
  assert.equal(wrapped.eventId, 4);
});

// ---- 5. the input gates ----

test('RP6 banner + camera gate: every tap while +0x370 animates is an inert consume BEFORE any cursor math; the VM frees it at -1 after ~26 frames', () => {
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: 0 }), false);
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: 25 }), false);
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: -1 }), true);
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: -1, cameraState: 1 }), false);
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: -1, keyLatched: false }), false);
  const { session } = newSession();
  session.loadMap(1); // scene 1 entry arms the map-title banner (op48 @0x3ec18)
  let sawTitle = null;
  let guard = 0;
  while (!(session.wait === null && session.funcQueue.length === 0) && guard++ < 3000) {
    if (session.wait === 'title' && sawTitle === null) {
      sawTitle = { step: session.game.titleBannerStep };
      const view = viewFor({ w: 250, h: 220 });
      const verdict = resolveWorldTapRoP2({
        g: session.game, logicalX: 125, logicalY: 200,
        cursor: cursorInitRoP2(view, session.game.titleBannerStep),
        camera: { x: view.camX, y: view.camY }, view,
        world: { doors: session.game.doors, zones: session.game.zones, objects: [], edgeMap: session.game.edgeMap },
      });
      assert.equal(verdict.type, 'consume-gated');
      assert.equal(verdict.reason, 'banner');
      assert.ok(!('cursor' in verdict), 'a banner-swallowed tap moves NOTHING (the native KeyProc gate sits above the whole key table)');
    }
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.ok(sawTitle, 'scene-1 entry really arms the banner (wait:title, step 0..25)');
  assert.ok(sawTitle.step >= 0 && sawTitle.step <= 25);
  assert.ok(session.effects.some((e) => e.type === 'titleDone'), 'the ramp terminated on its own');
  assert.ok(session.game.titleBannerStep < 0, 'input returns (-1 / bit 0x80 set)');
});

test('RP7 (F1 regression pin) wait===null is never observable over a running script: the screenFx finishing frame parks on the one-frame yield and the room stays busy', () => {
  const { session } = newSession();
  session.loadMap(0); // the opening entry runs the ptone fade (op59) on the way
  let sawScreenFx = false;
  let finishFrame = null;
  let guard = 0;
  while (!(session.wait === null && session.funcQueue.length === 0) && guard++ < 3000) {
    const before = session.wait;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
    if (before === 'screenFx') sawScreenFx = true;
    if (before === 'screenFx' && session.wait !== 'screenFx' && finishFrame === null) {
      finishFrame = { wait: session.wait, queued: session.funcQueue.length };
    }
    if (session.error) throw new Error(`halt: ${session.error.message}`);
    // THE PIN (host publishes idle on wait===null alone):
    if (session.wait === null) {
      assert.equal(session.funcQueue.length, 0, 'fake idle: wait===null with a live queue');
      assert.equal(session.busy, false);
    }
    assert.notEqual(session.wait, 'blocked');
  }
  assert.ok(sawScreenFx, 'the scene-0 opening really parks on an effect wait');
  assert.ok(finishFrame !== null);
  assert.notEqual(finishFrame.wait, null, 'the finishing frame must NOT read null over the script');
  assert.ok(finishFrame.wait === 'yield' || finishFrame.queued > 0 || finishFrame.wait === 'dialogue'
    || finishFrame.wait === 'popup' || finishFrame.wait === 'select' || finishFrame.wait === 'title'
    || finishFrame.wait === 'screenFx', `finishing frame wait=${String(finishFrame.wait)}`);
  // Re-entry guard at the seam (native struct+0x34 refuses silently; the
  // port fail-closes with the named throw so a mis-gated host cannot slide).
  const s2 = newSession().session;
  s2.loadMap(0);
  let tries = 0;
  while (s2.wait !== 'screenFx' && tries++ < 400) {
    if (s2.wait === 'dialogue') s2.advanceDialogue();
    else if (s2.wait === 'popup') s2.dismissPopup();
    else if (s2.wait === 'select') s2.respondSelect(0);
    else s2.tick(50);
  }
  assert.equal(s2.wait, 'screenFx');
  // [vm-parity] The native refusal is SILENT: checkAndDoEvent @0x3f938 →
  // checkEvent @0x3f7d4 `ldr r2,[r4,#0x34]; cmp r2,#0; bne @0x3f800` returns
  // 0 while struct+0x34 holds a script — no throw, and the running script and
  // its queue are left exactly as they were.
  const queued2 = s2.funcQueue.length;
  assert.equal(s2.dispatchEvent(ROP2_TRIGGER_OK, 1), false, 'a busy dispatch is refused (returns false)');
  assert.equal(s2.wait, 'screenFx', 'the running park is untouched');
  assert.equal(s2.funcQueue.length, queued2, 'nothing re-queued');
});

// ---- 6. the full scene-change tail ----

test('RP8 the tap-fired door walk enters scene 1 through the whole changeLoadRes tail: deferred load at full drain (loadWhat 4), door replay, useData re-homed, cursor math for the NEW map', () => withStrictOriginalRoP2(() => {
  const { scenario, imageDimensions, session } = newSession();
  session.loadMap(0);
  settle(session, { picks: [0] });
  session.inspect(1); settle(session, { picks: [1] }); // coin (+ its select -> pick)
  session.inspect(2); settle(session);                  // small key
  session.selectUseSlot(0); settle(session);            // arm the coin
  session.inspect(13); settle(session);                 // gumball eats it
  session.inspect(14); settle(session, { picks: [1] }); // owner select -> box
  const recipes = JSON.parse(fs.readFileSync(contentFile, 'utf8')).recipes ?? [];
  const r0 = recipes.find((r) => r.id === 0);
  session.combineSlots(0, 1, r0);                        // key+box -> copper key
  assert.equal(session.game.useData[0], 3);
  assert.equal(session.game.cursorType, 1);
  assert.equal(session.inspect(4), true); settle(session); // turn the key
  assert.equal(session.inspect(4), true);                  // pass 2: F7 op46[1]
  const before = session.effects.length;
  settle(session);
  assert.equal(session.mapId, 1, 'the op46 transition entered scene 1 in-engine');
  const tail = session.effects.slice(before);
  assert.ok(tail.some((e) => e.type === 'mapLoad' && e.targetMapId === 1 && e.loadWhat === 4),
    'tickEvent @0x3fab4 setLoadWhat(4) without an op24 prefix');
  assert.ok(tail.some((e) => e.type === 'mapEnter' && e.mapId === 1));
  assert.deepEqual(session.game.useData, [-1, -1, -1], 'initUseData @0x41fd0 zeroed the armed key on the loader frame');
  assert.equal(session.game.useDataChar, session.game.heroChar, '_useData+3 re-homed on the hero (@0x42018)');
  assert.equal(session.game.cursorType, 0, 'Cursor_initValue / setItemCursor(-1,-1) dropped the armed cursor');
  // changeLoadRes runs the per-map containers fresh: the OLD map zones and
  // edge table are gone, scene 1 declares its own DOWN exit (cond 13 slot 1).
  assert.ok(session.game.zones.length > 0, 'scene-1 C0 rebuilt its zone list');
  assert.equal(session.game.edgeMap[1], 1, 'slot-direct cond 13: DOWN band = event 1');
  assert.equal(session.game.edgeMap[0], -1);
  // The fresh-entry cursor math for scene 1 on BOTH devices:
  const dims = imageDimensions.get(scenario.byScene.get(1).imageId);
  for (const dp of [ROP2_DP, DP_320x480]) {
    const v = viewFor(dims, dp);
    const fresh = cursorInitRoP2(v, session.game.titleBannerStep);
    assert.equal(fresh.x, v.camX + dp.x + (v.showW >> 1));
    assert.equal(fresh.y, v.camY + dp.y + (v.showH >> 1));
    assert.equal(fresh.eventId, ROP2_EVENT_NONE);
    assert.equal(fresh.edgeDir, ROP2_EDGE_NONE);
    assert.equal(fresh.visible, session.game.titleBannerStep < 0 ? 1 : 0);
  }
}));

test('RP9 door-state replay only: GameData_setDoorObjectIdx @0x41ca4 rebuilds door.state from _switchDoor bits (10/map) at every map entry', () => {
  const { session } = newSession();
  session.loadMap(0);
  settle(session, { picks: [0] });
  assert.equal(session.game.doors.length, 1, 'scene 0 (room 0) authors exactly one door record');
  assert.equal(session.game.doors[0].state, 0);
  setSwitchDoor(session.game, mapDoorSwitchBase(0) + 0, 1);
  session.loadMap(0);
  settle(session, { picks: [0] });
  assert.equal(session.game.doors[0].state, 1, 'the door bit for map 0 door 0 replayed into the runtime record');
  assert.equal(getSwitchDoor(session.game, mapDoorSwitchBase(0) + 0), 1, 'the bank itself survives the re-entry');
});

// ---- 7. stepped cursor vs touch, clamps, dead-band ----

test('RP10 key steps are 5px each (lastDir latched) and clamp x[9,mapW-8] / y[8,mapH-8]; the dead-band camera moves only on a SCROLLING axis', () => withStrictOriginalRoP2(() => {
  const dims = { w: 320, h: 220 };
  const view = viewFor(dims);
  const cam0 = { x: view.camX, y: view.camY };
  let cursor = cursorInitRoP2(view);
  for (let i = 0; i < 100; i += 1) cursor = cursorStepRoP2(3, cursor, cam0, view, {}).cursor;
  assert.equal(cursor.x, dims.w - 8, 'RIGHT clamp mapW-8');
  cursor = cursorStepRoP2(2, cursor, cam0, view, {}).cursor;
  assert.equal(cursor.x, dims.w - 13, 'one LEFT press walks exactly step(5) back');
  assert.equal(cursor.lastDir, 2);
  let down = cursor;
  for (let i = 0; i < 20; i += 1) down = cursorStepRoP2(1, down, cam0, view, {}).cursor;
  assert.equal(down.y, dims.h - 8, 'DOWN clamp mapH-8');
  assert.equal(down.edgeDir, ROP2_EDGE_NONE, 'no edgeMap entry -> holding no edge');
  let up = cursor;
  for (let i = 0; i < 60; i += 1) up = cursorStepRoP2(0, up, cam0, view, {}).cursor;
  assert.equal(up.y, 8, 'UP clamp y=8');
  // Touch move with the dead band: when the POST-move viewport-relative x
  // passes maxX (@0x31728) the camera scrolls by the SAME dx (mode 0, clamped
  // to maxCam) while the cursor keeps walking to its clamp (@0x31778-0x317b4:
  // cursor + dx, capped mapW-8); the non-scrolling Y axis never moves the
  // camera — it clamps the cursor.
  const fresh = cursorInitRoP2(view);
  const moved = cursorMoveToRoP2(fresh, cam0, view, fresh.x + 90, fresh.y, {});
  assert.equal(moved.camera.x, view.maxCamX, 'the camera followed and clamped at maxCamX (@0x31744)');
  assert.equal(moved.cursor.x, fresh.x + 90, 'the cursor absorbs the full delta (both move together)');
  const pushed = cursorMoveToRoP2(fresh, cam0, view, fresh.x, fresh.y + 200, {});
  assert.equal(pushed.camera.y, cam0.y, 'scrollY=0: the camera must stay put');
  assert.equal(pushed.cursor.y, dims.h - 8);
}));

test('RP11 the softkey band cannot steal a map-band tap on either device: band rows sit outside the live show rect (inert consume, cursor untouched)', () => {
  const { imageDimensions, scenario } = corpus();
  const dims = imageDimensions.get(scenario.byScene.get(0).imageId);
  for (const dp of [ROP2_DP, DP_320x480]) {
    const v = viewFor(dims, dp);
    assert.ok(v.showY + v.showH < (dp === ROP2_DP ? 365 : 365 + (480 - 400)),
      'the bottom band (idle quick row from y=365 logical on the 240x400 device) starts BELOW the live show rect');
    const verdict = resolveWorldTapRoP2({
      g: { titleBannerStep: -1 },
      logicalX: 216, logicalY: dp === ROP2_DP ? 390 : 390 + 80,
      cursor: cursorInitRoP2(v), camera: { x: v.camX, y: v.camY }, view: v,
      world: { doors: [], zones: [], objects: [], edgeMap: [-1, 5, -1, -1] },
    });
    assert.equal(verdict.type, 'consume-outside-map');
  }
});

// ---- 8. live scripted motion reaches the room walk (op33/Objects_setMotion) ----

/** Genuine room deps: definition wire bytes + container child dims, no pixels. */
function roomDeps() {
  assert.ok(spritesFile, 'RoP2 sprites.json not staged');
  const spritesJson = JSON.parse(fs.readFileSync(spritesFile, 'utf8'));
  const mf = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const payloads = new Map((spritesJson.sprites || []).map((e) => [e.name, e.payloadHex]));
  const records = new Map(mf.records.map((r) => [r.name, r]));
  const images = new Map(mf.images.map((im) => [im.id, im]));
  return {
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      return hex ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
    },
    containerChildren: (name) => (records.get(name)?.imageIds || []).map((id) => {
      const im = images.get(id);
      return { width: im.width, height: im.height };
    }),
  };
}

function roomById(id) {
  const mapsJson = JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
  const room = mapsJson.maps.find((r) => r.id === id);
  assert.ok(room, `room ${id} staged`);
  return room;
}

test('RP12 op33 hold reaches the room walk: a hold-0 kind-3 script plays once and freezes (Objects_drawObject @0x6d84c-0x6d870)', () => {
  // Scene 69 sprite 0 (sno/SPR_NO_164 at 28,38): func 19 selects action 2
  // (8 cells) with hold 0. Native draws cells 0..7 then freezes on 7 with
  // hold := 0xff; the loader hold (1) would loop back to 0 instead.
  const deps = roomDeps();
  const room = roomById(28);
  const motionStates = new Map();
  const objectMotion = (kind, i) => (kind === 3 && i === 0 ? { action: 2, hold: 0, gen: 7 } : null);
  const cells = [];
  for (let frame = 0; frame < 13; frame += 1) {
    const plans = planRoomSprites(room, {
      ...deps, motionStates, advance: true, frameCount: frame,
      spriteActions: { 0: 2 }, objectMotion,
    });
    cells.push(plans.find((p) => p.key === 'sp:0:164')?.drawnCell ?? null);
  }
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 5, 6, 7, 7, 7, 7, 7, 7], 'play-once then freeze on the final cell');
  assert.equal(motionStates.get('sp:0:164').hold, 0xff, 'the end path froze the hold byte (mvn @0x6d858)');
});

test('RP13 op33 kind-1 reaches the room walk: overlay slots draw their scripted actions (Objects_setMotion kind-1 arm @0x6d32c)', () => {
  // Scene 2 entry scripts overlay slots 0/1 (room 2 top[0..1], sao/SPR_AO_00)
  // to actions 4 (42 cells) and 5 (68 cells). Action-0 cell 0 is child 4 at
  // (1,21); action-4 cell 0 is child 0 at (3,-113); action-5 cell 0 is EMPTY
  // natively (SP_drawSprite @0x720b0 returns on zero parts; cells 0..4 are blank lead-in),
  // and cell 5 emits child 4 at (1,-97) — three distinct fingerprints, no shared reading.
  const deps = roomDeps();
  const room = roomById(2);
  const objectMotion = (kind, i) => (
    kind === 1 && i === 0 ? { action: 4, hold: 1, gen: 3 }
      : kind === 1 && i === 1 ? { action: 5, hold: 1, gen: 4 } : null
  );
  const motionStates = new Map();
  const plans = planRoomSprites(room, {
    ...deps, motionStates, advance: false, spriteActions: null, objectMotion,
  });
  const slot0 = plans.find((p) => p.kind === 1 && p.index === 0);
  const slot1 = plans.find((p) => p.kind === 1 && p.index === 1);
  assert.ok(slot0 && slot1, 'both overlay slots planned');
  assert.equal(slot0.drawnCell, 0);
  assert.equal(slot1.drawnCell, 0, 'action-5 starts at cell 0 (SP_drawSprite @0x720b0 returns on 0 parts without substitution)');
  assert.equal(slot1.parts.length, 0, 'action-5 cell 0 has 0 parts (blank lead-in frame)');
  assert.deepEqual(
    [slot0.parts[0].child, slot0.parts[0].x, slot0.parts[0].y],
    [0, 98 + 3, 147 - 113],
    'slot 0 draws action-4 cell 0 (wide child 0 at 3,-113 over its 98,147 origin)',
  );

  // Advance overlay across frames: blank lead-in (cells 0..4) produces 0 parts; cell 5 draws child 4.
  let cell5Seen = null;
  let wrappedToLeadIn = false;
  for (let frame = 0; frame <= 140; frame += 1) {
    const advPlans = planRoomSprites(room, {
      ...deps, motionStates, advance: true, frameCount: frame, spriteActions: null, objectMotion,
    });
    const s1 = advPlans.find((p) => p.kind === 1 && p.index === 1);
    if (s1.drawnCell < 5) {
      assert.equal(s1.parts.length, 0, `action-5 cell ${s1.drawnCell} produces 0 parts in lead-in/loop`);
      if (cell5Seen && s1.drawnCell === 0) wrappedToLeadIn = true;
    } else if (s1.drawnCell === 5 && !cell5Seen) {
      cell5Seen = s1;
      assert.deepEqual(
        [s1.parts[0].child, s1.parts[0].x, s1.parts[0].y],
        [4, 160 + 1, 128 - 97],
        'slot 1 draws action-5 cell 5 (child 4 at 1,-97 over its 160,128 origin)',
      );
    }
  }
  assert.ok(cell5Seen, 'action-5 advanced to cell 5');
  assert.ok(wrappedToLeadIn, 'action-5 looped back to cell 0 (blank lead-in/loop)');
});
});

// --- tests/rop2-save-faithful.test.js ---
await __suiteDescribe("rop2-save-faithful", async () => {
/** RoP2 SAVE-SEAM faithfulness — the caller-to-codec wiring (NOT the codec tables).
 *
 * Pack 3's live defect was invisible to every codec test because the codec was
 * byte-exact and the CALLER fed it the wrong object (202 zero bytes). Pack 2
 * had the same architecture — codec `src/game/rop2/saves.js` plus the seam
 * `saveGameState() { return rop2.session.game; }` (the host session lane) feeding
 * `encodeRunSave` (`src/ui/rop2/host/saves.js`) — and the FIRST version of this
 * suite pinned that defect: the live `session.game` missed 15 of the 27 codec
 * fields, all silent-zero, and the restore landed on dead keys.
 *
 * Verdict (FIXED — these tests now assert the CORRECT behaviour, one
 * "a move back would mean" line per pin so the defect cannot be reintroduced
 * quietly): the encode shape is `projectRoP2RunRecord(session)`
 * (`src/ui/rop2/host/saves.js`, pure, shared by the modular host lanes and these tests) —
 * ALL 27 fields sourced (the 8 once-absent fields landed as real lanes on
 * 2026-09-19, .analysis/rop2/sweep-gameover-saves.md; writers the VM still
 * does not model stay fail closed BY NAME, never invented zeros-over). The
 * restore lands on the keys the VM actually reads via `importRoP2RunRecord`
 * (full mode only); the map still travels via the landing's
 * `enterScene(decoded.run.mapId)`.
 *
 * No browser, no storage sweep: pure codec + session objects, plus a
 * read-only peek at the native binary for the record-name anchor.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop2-save-faithful', 'native-at-spot.json'), 'utf8'));
const NATIVE_LIB = path.join(HERE, '..', '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');

/** The 8 codec fields that WERE zeros ("absent lanes"); since the seam-audit
 *  sweep they are LANED — live container / live bank / live scalars / catalog
 *  derivation — with every still-unported writer fail closed BY NAME. */
const SEAM_LANED_8 = Object.freeze([
  'mapTitleIdx', 'miniMapIdx',
  'npcBytes', 'eachMapSituBytes', 'keywordAccessStatus', 'showHero',
  'playTimeMs', 'rankTimeMs',
]);

/** The 19 codec fields the projection has always sourced from live VM state. */
const SEAM_SOURCED_19 = Object.freeze([
  'digitKey0', 'analogKey0', 'mapId', 'heroChar', 'teamIdx', 'clearCount', 'compPercent',
  'charBytes', 'keywordBytes', 'profileSwitchBytes', 'selectBytes', 'eventBytes',
  'doorBytes', 'passCharBytes', 'situBytes', 'listUpCharBytes',
  'timerRemainingMs', 'timerTickTime', 'timerTickEvtNum',
]);

function freshRoP2() {
  return new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
}

/** A played session: map, team, doors, chapter timer + alarms all live. */
function playedRoP2() {
  const session = freshRoP2();
  session.mapId = 89;
  session.game.heroChar = 2;
  session.game.teamIdx = 4; // op27 GameData_setTeamIdx @0x3ef44 (vm-rop2.js:769)
  session.game.doorSwitchBytes = [0xab, 0xcd];
  session.game.timer2.limitMs = 600000;
  session.game.timer2.elapsedMs = 12500;
  session.game.timer2.paused = false;
  session.game.timer2.loaded = true;
  session.game.timer2.tickAlarmMinutes = 9;
  session.game.timer2.tickAlarmEventId = 44;
  return session;
}

/* ------------------------------------------------- seam field coverage --- */

test('SEAM: saveRunRecord projection carries all 27 codec fields from live state', () => {
  // The seam under test is the host saveRunRecord() lane → projectRoP2RunRecord.
  // A move back (handing session.game raw to encodeRunSave) would mean 15 of
  // these 27 keys missing and every one silent-zero.
  const session = playedRoP2();
  const rec = projectRoP2RunRecord(session);
  assert.deepEqual(
    Object.keys(rec).sort(),
    RUN_SAVE_FIELDS.map((f) => f.name).sort(),
    'projection must speak every codec field, no more, no fewer',
  );
  assert.equal(RUN_SAVE_FIELDS.length, SEAM_SOURCED_19.length + SEAM_LANED_8.length);
  assert.equal(rec.mapId, 89, 'mapId comes from session.mapId, never game.mapId');
  assert.equal(rec.teamIdx, 4);
  assert.deepEqual(rec.doorBytes.slice(0, 2), [0xab, 0xcd], 'doorBytes is doorSwitchBytes renamed');
  assert.equal(rec.timerRemainingMs, 587500, 'remaining = limitMs - elapsedMs');
  assert.equal(rec.timerTickTime, 9);
  assert.equal(rec.timerTickEvtNum, 44);
});

test('SEAM: door bits project from doorSwitchBytes; the codec reads doorBytes (name mismatch fixed at the seam)', () => {
  const session = freshRoP2();
  assert.ok('doorSwitchBytes' in session.game, 'live door bank is doorSwitchBytes (state2.js)');
  assert.ok(!('doorBytes' in session.game), 'nothing ever creates game.doorBytes');
  assert.ok(RUN_SAVE_FIELDS.some((f) => f.name === 'doorBytes' && f.offset === 0x18b && f.width === 63));
  session.game.doorSwitchBytes = [0xab, 0xcd];
  const rec = projectRoP2RunRecord(session);
  assert.deepEqual(rec.doorBytes.slice(0, 2), [0xab, 0xcd]);
  // A move back (dropping the rename) would mean 63 zero bytes at 0x18B here.
  const bytes = encodeRunSave(rec);
  assert.equal(bytes[0x18b], 0xab);
  assert.equal(bytes[0x18c], 0xcd);
});

test('SEAM: the 8 former zero fields project LIVE (lanes landed; unported writers fail closed BY NAME)', () => {
  const session = playedRoP2();
  const rec = projectRoP2RunRecord(session);
  for (const name of SEAM_LANED_8) {
    assert.ok(name in rec, `projection must still speak ${name}`);
  }
  // No catalogued map under mapId 89 (maps: []) -> the title/mini stamps fall
  // through to the live absent value 0; the byte-exact derivations are pinned
  // in rop2-save-seam-faithful.test.js (LANE D1/D6).
  assert.equal(rec.mapTitleIdx, 0, 'unknown scene header, unknown rop2RoomId -> 0');
  assert.equal(rec.miniMapIdx, 0);
  assert.deepEqual(rec.npcBytes, new Array(251).fill(0), 'empty live container packs to the memset-zero bank (native @0x4176c base)');
  assert.deepEqual(rec.eachMapSituBytes, new Array(7).fill(0), 'native-init zeros while the op77 mirror is unported (BY NAME)');
  // The seed question is SETTLED: _iKeywordAccessStatus @0xa2c90 starts at
  // {0,0,0,2} (GameData_initSwitch @0x4094c-0x40964, BEFORE the LoadGame
  // auto-save @0x42698/@0x426b4), so the honest record byte for a port run is
  // the seed — the old all-zero projection wrote bytes NO phone run ever had.
  assert.deepEqual(rec.keywordAccessStatus, [0, 0, 0, 2], 'native init seed, not an invention (@0x4094c)');
  assert.equal(rec.showHero, 0, 'native init 0 (@0x408f4) while the op22 tail is unported (BY NAME)');
  assert.equal(rec.playTimeMs, 0, 'gameTimeMs is the select-wait clock, REFUSED for _lPlayTime (BY NAME: no world fold ported)');
  assert.equal(rec.rankTimeMs, 0, 'no _lRankTime store exists yet — restored values survive via applyLoad');
  // A move back (writing [0,0,0,0] again, or substituting the select clock,
  // or bag-length counters) would mean bytes no phone record ever carried.
  session.game.playTimeMs = 1000;
  assert.equal(projectRoP2RunRecord(session).playTimeMs, 1000, 'a live accumulator (once ported) projects through the lane unchanged');
});

/* ------------------------------------------- sourced => native bytes ----- */

test('SEAM: a played projection encodes at native offsets — ticks disarmed as 0xFF', () => {
  const session = freshRoP2(); // disarmed alarms (-1/-1) + no timer + no map
  const bytes = encodeRunSave(projectRoP2RunRecord(session));
  assert.equal(bytes.length, RUN_SAVE_BYTES);
  assert.equal(bytes[0x1fa], 0xff, 'timerTickTime: disarmed -1, NOT the old silent 0');
  assert.equal(bytes[0x1fb], 0xff, 'timerTickEvtNum: disarmed -1, NOT 0');
  // A move back (raw session.game) would mean 0x00/0x00 here — an ARMED-looking
  // alarm the native never wrote.
  assert.deepEqual([...bytes.slice(0x1e2, 0x1ea)], new Array(8).fill(0), 'no timer => remaining 0');
  assert.deepEqual([...bytes.slice(0x1ea, 0x1fa)], new Array(16).fill(0), 'play/rank times: honest zeros');
  // The lock sentinels are still the only other nonzero content of a fresh save:
  assert.deepEqual([...bytes.slice(0, 7)], [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
});

test('SEAM: compPercent is recomputed pure (native @0x740ec), never stored, never side-effecting', () => {
  const session = freshRoP2();
  assert.equal(projectRoP2RunRecord(session).compPercent, 0, 'empty collections => 0%');
  session.profile.endings = [0xff, 0xff, 0xff, 0xff]; // all 30 ending bits open
  assert.equal(projectRoP2RunRecord(session).compPercent, 10, 'floor(100*30/285) = 10');
  // A move back (storing game.compPercent raw, or calling applyCollectionRewards
  // here) would mean a stale percent — or ITEMS GRANTED as a side effect of saving.
  const bagBefore = [...session.game.itemSlots];
  projectRoP2RunRecord(session);
  assert.deepEqual(session.game.itemSlots, bagBefore, 'projection never inserts (Proc fold-in refused)');
  assert.equal(encodeRunSave(projectRoP2RunRecord(session))[0x00d], 10);
});

/* ------------------------------------------- restore lands on live keys - */

const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (p) => Number.parseInt(p, 16));

test('RESTORE: importRoP2RunRecord installs the VM-read keys; dead game.* writes stay harmless', () => {
  const session = playedRoP2();
  const record = fromHex(FIXTURE.atHex); // native-positioned bytes, NOT an encoder product
  const decoded = decodeRunSave(record);
  applyLoad(session.game, record, { full: true });
  importRoP2RunRecord(session, { run: decoded }, { full: true });
  // Live installs (effect decided by the READER):
  assert.deepEqual(session.game.doorSwitchBytes.slice(0, 2), decoded.doorBytes.slice(0, 2),
    'doorSwitchBytes (what getSwitchDoor reads) carries the record bank');
  assert.equal(session.game.timer2.limitMs, decoded.timerRemainingMs, 'timer2 re-armed with remaining');
  assert.equal(session.game.timer2.elapsedMs, 0, 'fresh limit, nothing accrued');
  assert.equal(session.game.timer2.paused, true, 'GameFrame_loadTimer @0x431cc arrives PAUSED');
  assert.equal(session.game.timer2.loaded, true);
  assert.equal(session.game.timer2.tickAlarmMinutes, decoded.timerTickTime);
  assert.equal(session.game.timer2.tickAlarmEventId, decoded.timerTickEvtNum);
  assert.equal(session.game.heroChar, decoded.heroChar, 'applyLoad still owns the 12 carried banks');
  // The map travels ONLY via the landing handoff (applyRoP2RunLanding →
  // enterScene), which this pins as a contract, not a VM call:
  assert.equal(decoded.mapId, 89, 'decoded.run.mapId feeds enterScene (the modular landing lane)');
  assert.equal(session.game.timerRemainingMs, decoded.timerRemainingMs,
    'applyLoad dead write coexists harmlessly — nothing reads game.timerRemainingMs');
  // A move back (dropping the import call) would mean timer2/doorSwitchBytes/
  // alarms untouched here while the save LOOKED successful.
});

test('RESTORE: restart mode installs nothing (native @0x42798 carries over, no timer/ticks/banks)', () => {
  const session = playedRoP2();
  const beforeTimer = { ...session.game.timer2 };
  const beforeDoors = [...session.game.doorSwitchBytes];
  const record = fromHex(FIXTURE.atHex);
  applyLoad(session.game, record, { full: false });
  importRoP2RunRecord(session, { run: decodeRunSave(record) }, { full: false });
  assert.deepEqual(session.game.timer2, beforeTimer, 'chapter timer untouched on restart');
  assert.deepEqual(session.game.doorSwitchBytes, beforeDoors, 'door bank untouched on restart');
  // A move back (importing unconditionally) would mean a restart resurrecting
  // the saved chapter timer and doors — a run that cannot be restarted.
});

/* ------------------------------------------- round trip, populated banks - */

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('ROUND TRIP: save → wipe → reload returns the populated banks through the storage seam', () => {
  const storage = fakeStorage();
  const published = {};
  const live = playedRoP2();
  live.game.keywordBytes = [0xab, 0xcd];
  live.game.itemSlots = [104, 26];
  live.game.collSwitch = 3;
  const ctx = {
    storage,
    publish: (k, v) => { published[k] = String(v); },
    session: {
      saveRunRecord: () => projectRoP2RunRecord(live),
      saveGameState: () => live.game,
      saveItemState: () => ({ itemSlots: live.game.itemSlots, collSwitch: live.game.collSwitch }),
      installRunSave: (decoded, opts) => {
        importRoP2RunRecord(live, decoded, { full: opts?.full !== false });
        live.mapId = decoded.run.mapId; // the landing's enterScene, mirrored headlessly
      },
    },
  };
  const saves = createRoP2SavesAdapter(ctx);
  assert.equal(saves.saveRun(), true);
  // Wipe: fresh boot state (nothing survives except what the record carries).
  const wiped = freshRoP2();
  ctx.session.saveRunRecord = () => projectRoP2RunRecord(wiped);
  ctx.session.saveGameState = () => wiped.game;
  ctx.session.saveItemState = () => ({ itemSlots: wiped.game.itemSlots, collSwitch: wiped.game.collSwitch });
  ctx.session.installRunSave = (decoded, opts) => {
    importRoP2RunRecord(wiped, decoded, { full: opts?.full !== false });
    wiped.mapId = decoded.run.mapId;
  };
  const back = saves.loadRun({ full: true });
  assert.ok(back, 'loadRun round-trips');
  assert.equal(wiped.mapId, 89, 'map returns via the landing contract');
  assert.deepEqual(wiped.game.doorSwitchBytes.slice(0, 2), [0xab, 0xcd], 'door bank returns');
  assert.equal(wiped.game.timer2.limitMs, 587500, 'chapter remaining returns, paused');
  assert.equal(wiped.game.timer2.paused, true);
  assert.equal(wiped.game.timer2.tickAlarmMinutes, 9, 'tick alarm returns');
  assert.equal(wiped.game.timer2.tickAlarmEventId, 44);
  assert.equal(wiped.game.teamIdx, 4);
  assert.equal(wiped.game.heroChar, 2);
  assert.deepEqual(wiped.game.keywordBytes.slice(0, 2), [0xab, 0xcd], 'carried bank returns');
  assert.deepEqual(wiped.game.itemSlots, [104, 26], 'bag returns via applyItemLoad');
  // A move back (raw session.game through the adapter) would mean map 0,
  // doors zeroed, timer off, alarms -1-lost-to-0 here — the 508 B / 7-sentinel
  // save this suite originally pinned.
});

test('ROUND TRIP (native-anchored): projection writes native positions — fixture bytes, never encoder product', () => {
  // The fixture was poked at raw numeric offsets from spec-port/saveload.md
  // Step 2 — never through encodeRunSave — so matching its bytes anchors the
  // PROJECTION against the NATIVE layout, not against itself. (A port that
  // writes and reads its own wrong layout round-trips perfectly; this is the
  // assertion that would catch it.)
  const session = freshRoP2();
  const native = decodeRunSave(fromHex(FIXTURE.atHex));
  session.mapId = native.mapId; // 89
  session.game.teamIdx = native.teamIdx; // 4
  session.game.doorSwitchBytes = [...native.doorBytes];
  session.game.timer2.limitMs = native.timerRemainingMs; // 0x11223344
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.tickAlarmMinutes = native.timerTickTime; // -1
  session.game.timer2.tickAlarmEventId = native.timerTickEvtNum; // 44
  const bytes = encodeRunSave(projectRoP2RunRecord(session));
  const want = fromHex(FIXTURE.atHex);
  assert.equal(bytes[0x007], want[0x007], 'mapId @0x07 (GameData_SaveGame record+0x07)');
  assert.equal(bytes[0x00b], want[0x00b], 'teamIdx @0x0B');
  assert.deepEqual([...bytes.slice(0x18b, 0x18b + 63)], [...want.slice(0x18b, 0x18b + 63)],
    'door bank @0x18B (memcpy record+0x18b,0x3f)');
  assert.deepEqual([...bytes.slice(0x1e2, 0x1ea)], [...want.slice(0x1e2, 0x1ea)],
    'timerRemainingMs i64 LE @0x1E2 (UM_Int64ToByte @0x75d5c)');
  assert.equal(bytes[0x1fa], 0xff, 'tick s8 -1 @0x41a04');
  assert.equal(bytes[0x1fb], want[0x1fb], 'tickEvtNum @0x41a0c');
  // Independent LE check (no codec involved): 0x11223344 little-endian.
  assert.deepEqual([...bytes.slice(0x1e2, 0x1e6)], [0x44, 0x33, 0x22, 0x11]);
  // A move back here would mean ANY of these slices diverging from the fixture
  // while the pure-codec round trip still passed — the exact survival mode of
  // this defect through three suites.
});

/* ------------------------------------------- native-anchored assertions -- */

test('NATIVE ANCHOR: hand-poked record (spec offsets, GameData_SaveGame @0x41750) decodes exact', () => {
  // The fixture was poked at raw numeric offsets from spec-port/saveload.md
  // Step 2 — never through encodeRunSave — so this asserts the CODEC against
  // the NATIVE layout, not against itself.
  const record = fromHex(FIXTURE.atHex);
  assert.equal(record.length, 508);
  const d = decodeRunSave(record);
  for (const [k, v] of Object.entries(FIXTURE.expect)) assert.deepEqual(d[k], v, k);
  assert.deepEqual([...record.slice(0x1e0, 0x1e2)], [0x81, 0x02], 'showHero u16 LE @0x41970');
  assert.equal(record[0x1fa], 0xff, 'tick s8 -1 @0x41a04');
  // Full-width banks re-encode byte-identically through the trusted layout:
  assert.deepEqual([...encodeRunSave({ ...d, clearCount: 0 })].slice(0x090, 0x090 + 251), [...record.slice(0x090, 0x090 + 251)]);
});

test('NATIVE ANCHOR: record names live at spec file offsets in libroomofprey2.arm32', () => {
  const lib = fs.readFileSync(NATIVE_LIB);
  const ascii = (off, len) => [...lib.subarray(off, off + len)].map((v) => String.fromCharCode(v)).join('');
  assert.equal(ascii(0x859b8, 2), 'at', 'SD record "at" @0x859b8');
  assert.equal(ascii(0x86080, 2), 'ia', 'SD record "ia" @0x86080');
  assert.equal(ascii(0x86088, 3), 'sob', 'SD record "sob" @0x86088');
});

/* ------------------------------------------- seams that are NOT broken --- */

test('SEAM (control): item seam carries both codec fields; profile seam degrades to sms 0', () => {
  // The host saveItemState seam -> { itemSlots, collSwitch }: complete.
  const session = freshRoP2();
  session.game.itemSlots = [104, 26];
  session.game.collSwitch = 3;
  const item = { itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 };
  assert.equal(encodeItemSave(item).length, 25);
  // The host saveProfileState seam -> exportProfile() = { version, endings[4],
  // options[7] } (vm-rop2.js:2042): no smsAgreeCount key, but the adapter calls
  // encodeOptionSave({ smsAgreeCount: 0, ...p }) (host/saves.js), and the
  // codec defaults a missing sms byte to 0 = native _iDidAgreeSmsCnt EXCLUDED.
  // sms 0 is consent-correct, not a defect.
  const exported = session.exportProfile();
  assert.equal(exported.options.length, 7);
  assert.equal(exported.endings.length, 4);
  assert.equal(encodeOptionSave(exported).length, 12, 'missing smsAgreeCount defaults to 0, no throw');
  assert.equal(encodeOptionSave(exported)[11], 0);
});
});

// --- tests/rop2-save-inventory.test.js ---
await __suiteDescribe("rop2-save-inventory", async () => {
/** RoP2 SAVE→RESTORE inventory path — the end-to-end wire for the "ia" record.
 *
 * Regression pin for the dropped-decode defect: loadRun decoded "ia" and
 * handed it to installRunSave, but applyRoP2RunLanding read only
 * decoded.run.mapId, so 이어하기/재시작 restored the room and the story flags
 * with an EMPTY bag (switches claiming already-collected items — a soft-lock).
 * The fix lives in the codec (applyItemLoad) + the host adapter (loadRun
 * calls it beside applyLoad); these tests prove the bag actually lands on the
 * live game state through the storage seam, in BOTH native load branches, and
 * that a malformed "ia" fails closed with the live state untouched.
 *
 * No browser, no real localStorage: the adapter takes an injected storage.
 */


function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const bank = (width, salt) => Array.from({ length: width }, (_, i) => (i * 37 + salt * 11 + i * i) & 0xff);

function runState(mapId) {
  return {
    digitKey0: [-1, -1, -1], analogKey0: [-1, -1, -1, -1],
    mapId, mapTitleIdx: 3, miniMapIdx: 1, heroChar: 2, teamIdx: 0,
    clearCount: 0, compPercent: 12,
    charBytes: bank(3, 1), keywordBytes: bank(42, 2), profileSwitchBytes: bank(23, 3),
    selectBytes: bank(11, 4), eventBytes: bank(51, 5), npcBytes: bank(251, 6), doorBytes: bank(63, 7),
    passCharBytes: bank(3, 8), situBytes: bank(5, 9), eachMapSituBytes: bank(7, 10),
    keywordAccessStatus: [0, 0, 0, 2], listUpCharBytes: bank(3, 12),
    showHero: 0x281, timerRemainingMs: 12345, playTimeMs: 60000, rankTimeMs: 60000,
    timerTickTime: -1, timerTickEvtNum: -1,
  };
}

function harness(bag) {
  const storage = fakeStorage();
  const published = {};
  const live = runState(89); // the session game object: live bag lives ON it
  live.itemSlots = [...bag.itemSlots];
  live.collSwitch = bag.collSwitch;
  const ctx = {
    storage,
    publish: (k, v) => { published[k] = String(v); },
    session: {
      saveGameState: () => live,
      saveItemState: () => ({ itemSlots: live.itemSlots, collSwitch: live.collSwitch }),
    },
  };
  const adapter = createRoP2SavesAdapter(ctx);
  adapter.mount();
  return { adapter, storage, published, live, ctx };
}

test('full save → loadRun(full) restores the EXACT dense bag + collSwitch on the live state', () => {
  // A realistic late bag: ordinary ids plus the three collection rewards held
  // as the native u8 types (round-2 item 8: Item_insertItem @0x56ee0
  // `and r4,r4,#0xff` — the live bag holds 130/131/132, not s8 -126..-124).
  const bag = { itemSlots: [104, 26, 27, 44, 49, 128, 199, 130, 131, 132], collSwitch: 0b111 };
  const h = harness(bag);
  assert.equal(h.adapter.saveRun(), true);
  const env = JSON.parse(h.storage.map.get('roomofprey2.save.at'));
  assert.equal(env.ia.length, ITEM_SAVE_BYTES * 2);

  // The player "walks away": the live bag is wiped (a fresh session would be
  // empty — exactly the state the browser reload leaves the port in).
  h.live.itemSlots = [];
  h.live.collSwitch = 0;

  const decoded = h.adapter.loadRun({ full: true });
  assert.ok(decoded, 'loadRun must succeed');
  assert.deepEqual(decoded.item, bag); // the record decodes exact
  assert.deepEqual(h.live.itemSlots, bag.itemSlots, 'THE FIX: the saved dense bag is installed on the live game state, item-for-item, in order');
  assert.equal(h.live.collSwitch, 0b111, 'collSwitch lands beside it');
  assert.equal(h.published.rop2SaveLoaded, 'full:508B'); // unchanged published string

  // The stored hex speaks NATIVE: collection 130 is 0x0082, never the s8
  // sign-extension 0xFF82 the old encoder wrote (a native reader would drop
  // it via the (u16)(type-0x82)<=2 restart test; the port itself could not
  // even re-encode one it did not write).
  const iaBytes = Uint8Array.from(env.ia.match(/../g), (p) => Number.parseInt(p, 16));
  assert.deepEqual([...iaBytes.slice(14, 20)], [0x82, 0x00, 0x83, 0x00, 0x84, 0x00], 'types >= 128 serialise zero-extended'); // slots 7..9
  assert.deepEqual([...iaBytes.slice(20, 24)], [0xff, 0xff, 0xff, 0xff], 'empty tail stays 0xFFFF');
  // Re-saving the restored state is byte-stable.
  assert.equal(h.adapter.saveRun(), true);
  assert.equal(JSON.parse(h.storage.map.get('roomofprey2.save.at')).ia, env.ia);
});

test('loadRun(full=false) restart: live bag filtered to EXACTLY {130,131,132}, saved bag NOT imported', () => {
  const saved = { itemSlots: [104, 26, 130], collSwitch: 2 }; // saved bag holds one reward
  const h = harness(saved);
  assert.equal(h.adapter.saveRun(), true);
  // "Restart": initForRestart already ran; the live bag is what survives.
  // Native @0x57074 keep-test (u16 domain): 7,129 drop; 131,130 keep; 133 drop; 132 keep.
  h.live.itemSlots = [7, 131, 130, 129, 133, 132];
  h.live.collSwitch = 0;
  const decoded = h.adapter.loadRun({ full: false });
  assert.ok(decoded);
  assert.deepEqual(decoded.item, saved); // the record is still surfaced to the seam…
  assert.deepEqual(h.live.itemSlots, [131, 130, 132], '…but only the LIVE keyword/profile/ending keys survive the @0x57074 keep-test');
  assert.equal(h.live.collSwitch, 2, '_switchColl carries over from the record');
  assert.ok(!h.live.itemSlots.includes(104) && !h.live.itemSlots.includes(26), 'the saved bag is NOT restored on restart (native: the record is filtered-RAM, not re-loaded)');
  assert.equal(h.published.rop2SaveLoaded, 'restart:508B');
});

test('adapter-level fail closed: corrupt or missing "ia" REFUSES the load and touches nothing', () => {
  const bag = { itemSlots: [104, 3], collSwitch: 1 };
  const h = harness(bag);
  assert.equal(h.adapter.saveRun(), true);
  const key = 'roomofprey2.save.at';
  const good = JSON.parse(h.storage.map.get(key));

  // (a) a slot byte pair no native write can produce (0xFF82 s8 sign-extension).
  h.adapter.saveRun(); // re-normal write, then corrupt slot 1
  h.live.itemSlots = [55, 66]; h.live.collSwitch = 4; h.live.mapId = 7;
  const bad = JSON.parse(h.storage.map.get(key));
  bad.ia = bad.ia.slice(0, 4) + 'ff82' + bad.ia.slice(8); // slot 1 := 0xFF82, a form native cannot write
  h.storage.map.set(key, JSON.stringify(bad));
  assert.equal(h.adapter.loadRun({ full: true }), null);
  assert.ok(h.published.rop2SaveError, 'the error is published, never silent');
  assert.deepEqual(h.live.itemSlots, [55, 66], 'live bag untouched');
  assert.equal(h.live.collSwitch, 4);
  assert.equal(h.live.mapId, 7, 'NOT even the run half is applied — a torn install is worse than a refused load');

  // (b) a truncated "ia" hex.
  const short = JSON.parse(h.storage.map.get(key));
  short.ia = short.ia.slice(0, 8);
  h.storage.map.set(key, JSON.stringify(short));
  assert.equal(h.adapter.loadRun({ full: true }), null);
  assert.equal(h.adapter.hasRunSave(), false, 'the title probe refuses a bag-less envelope: continue is never offered for a run that cannot restore its inventory');

  // (c) an envelope with NO "ia" field at all (hand-seeded legacy blob).
  h.storage.map.set(key, JSON.stringify({ format: 'roomofprey2-native-save-v1', at: good.at }));
  assert.equal(h.adapter.hasRunSave(), false);
  assert.equal(h.adapter.loadRun({ full: true }), null);
  assert.ok(String(h.published.rop2SaveError).includes('"ia"'), String(h.published.rop2SaveError));
});

test('applyItemLoad round-trips a hand-built native-convention record (slots >= 128) into the u8 live bag', () => {
  const native = new Uint8Array(ITEM_SAVE_BYTES);
  const types = [130, 131, 132, 136, 0, 5]; // native u8 on disk
  types.forEach((t, i) => { native[i * 2] = t; native[i * 2 + 1] = 0x00; });
  for (let i = types.length; i < 12; i += 1) { native[i * 2] = 0xff; native[i * 2 + 1] = 0xff; }
  native[0x18] = 0b111;
  const live = { itemSlots: [1, 2], collSwitch: 0 };
  applyItemLoad(live, native, { full: true });
  assert.deepEqual(live.itemSlots, [130, 131, 132, 136, 0, 5], 'native record → the same u8 dense bag (round-2 item 8)');
  assert.equal(live.collSwitch, 0b111);
  // And the port writes such a bag back in the native convention (old code
  // threw "must be an s8 item id" on a native-written save; the live-space
  // round-trip proves the conversion is symmetric at the codec edge).
  assert.deepEqual([...encodeItemSave({ itemSlots: live.itemSlots, collSwitch: live.collSwitch })], [...native]);
  assert.deepEqual(decodeItemSave(native), { itemSlots: live.itemSlots, collSwitch: 0b111 });
});

test('regression: applyRoP2RunLanding alone cannot restore the bag — loadRun must (map-only digest passes without it)', () => {
  // Mirror of the landing function's proof surface (the landing lane reads
  // ONLY decoded.run.mapId): a run whose bag was dropped still "passes" a
  // map-digest check. This pins that the adapter — not the landing — owns
  // the inventory install: with NO saveItemState and NO installRunSave seam
  // at all, the bag still lands on the live state.
  const bag = { itemSlots: [44, 130], collSwitch: 5 };
  const h = harness(bag);
  assert.equal(h.adapter.saveRun(), true);
  h.live.itemSlots = [];
  h.live.collSwitch = 0;
  h.ctx.session = { saveGameState: () => h.live }; // no saveItemState, no installRunSave
  const decoded = h.adapter.loadRun({ full: true });
  assert.ok(decoded);
  assert.equal(decoded.run.mapId, 89); // the map the landing would use
  assert.deepEqual(h.live.itemSlots, bag.itemSlots, 'inventory lands through applyItemLoad ALONE — independent of the landing handoff');
  assert.equal(h.live.collSwitch, 5);
});
});

// --- tests/rop2-save-seam-faithful.test.js ---
await __suiteDescribe("rop2-save-seam-faithful", async () => {
/** Pack-2 save seam faithfulness: native record vs port save lanes.
 *
 * Audit of 2026-09-19; THE LANES WERE BUILT the same day (sweep-gameover-saves):
 * D1-D6 flipped from fix-means to proven round-trips, D7/D8 landed in the VM
 * checkpoint, the modal flush (SaveEndSwitch @0x414d4) is an adapter leg.
 * Native binary `.analysis/rop2/native/assets/guest/libroomofprey2.arm32`.
 *
 * Pinned:
 *  - QuikSave BL sites: exactly 2 (gameover tail @0x43c48 + KeyProc key-0 @0x44f7c)
 *  - Save modal text split: run (0x0e/0x0f) vs collection (0x12/0x13), width 80
 *  - Three records: "at" 508 B @0x859b8, "ia" 25 B @0x86080, "sob" 12 B @0x86088
 *  - 27 fields of "at" @0x41750 (contiguous, gap-free, no header/version/checksum)
 *  - ARM jump tables with PC+8: KeyProc @0x44d3c (0x44d9c) and LoadFrame @0x5b6f8 (0x5b728)
 *  - LoadGame @0x42298: r0!=0 full restore vs r0==0 restart carry-over (6 fields)
 *  - Port mapping: ALL 27 lanes sourced (D1-D6 flipped from fix-means to
 *    PROVEN lanes 2026-09-19; unported WRITERS stay fail closed BY NAME —
 *    KeywordMenu legs, op77 eachMapSitu mirror,
 *    op22 showHero tail, _lPlayTime world fold; see
 *    .analysis/rop2/sweep-gameover-saves.md)
 *  - vm-rop2.js checkpoints: D7 (banks install BEFORE enterMap) & D8 (no
 *    transient containers; npc crosses as the raw 251 B bank) — PROVEN
 *  - round 2 item 3: the op33 kind-3 writer is ported; the raw bank IS the
 *    live store (no per-scene container)
 *  - gameover-modal collection flush (SaveEndSwitch @0x414d4 at-patch half)
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));

const u32text = (va) => P2BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32text(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const hex = (v) => `0x${(v >>> 0).toString(16)}`;

/* ---------------- 1. QuikSave BL sites: exactly 2 ------------------------ */

test('native QuikSave has exactly 2 BL sites: gameover tail + KeyProc key-0', () => {
  // GameFrame_drawGameOver tail @0x43c48
  assert.equal(u32text(0x43c44), 0xe3a00001, 'mov r0,#1 @0x43c44 (QuikSave state 1 = collection save)');
  assert.equal(branchTarget(0x43c48), 0x45b08, 'bl #0x45b08 QuikSave_OnMsgOpen @0x43c48');

  // GameFrame_KeyProc key-0 @0x44f7c
  assert.equal(u32text(0x44f78), 0xe3a00000, 'mov r0,#0 @0x44f78 (QuikSave state 0 = run save)');
  assert.equal(branchTarget(0x44f7c), 0x45b08, 'bl #0x45b08 QuikSave_OnMsgOpen @0x44f7c');

  // op70 leaf @0x3a964-0x3a978 never BLs QuikSave
  const op70CallsQuiksave = [0x3a964, 0x3a970].some((va) => branchTarget(va) === 0x45b08);
  assert.equal(op70CallsQuiksave, false, 'op70 leaf never calls QuikSave directly');
});

/* ---------------- 2. QuikSave modal split: run vs collection -------------- */

test('save modal split: run msgs 0x0e/0x0f vs collection msgs 0x12/0x13', () => {
  // QuikSave_OnMsgOpen @0x45b08
  assert.equal(u32text(0x45b38), 0xe3a0100e, 'mov r1,#0x0e @0x45b38 (run saving: 14 저장중)');
  assert.equal(u32text(0x45ba4), 0xe3a01012, 'mov r1,#0x12 @0x45ba4 (collection saving: 18 콜렉션 저장중)');
  assert.equal(u32text(0x45b3c), 0xe3a02050, 'mov r2,#0x50 @0x45b3c (width 80)');

  // SysMenu_ProcessSave @0x46514
  assert.equal(u32text(0x4657c), 0xe3a0100f, 'mov r1,#0x0f @0x4657c (run saved: 15 저장완료)');
  assert.equal(u32text(0x465c0), 0xe3a01013, 'mov r1,#0x13 @0x465c0 (collection saved: 19 콜렉션 저장완료)');
});

/* ---------------- 3. Three native records: at, ia, sob ------------------- */

test('three native records: at (508B), ia (25B), sob (12B) with string names', () => {
  const ascii = (off, len) => [...P2BIN.subarray(off, off + len)].map((v) => String.fromCharCode(v)).join('');
  assert.equal(ascii(0x859b8, 2), 'at', 'record "at" @0x859b8');
  assert.equal(ascii(0x86080, 2), 'ia', 'record "ia" @0x86080');
  assert.equal(ascii(0x86088, 3), 'sob', 'record "sob" @0x86088');

  // Sizes in code
  assert.equal(u32text(0x41760), 0xe3a02f7f, 'mov r2,#0x1fc @0x41760 (508 bytes for "at")');
  assert.equal(u32text(0x40d28), 0xe3a01019, 'mov r1,#0x19 @0x40d28 (25 bytes for "ia")');
  assert.equal(u32text(0x414f4), 0xe3a0200c, 'mov r2,#0x0c @0x414f4 (12 bytes for "sob")');

  assert.equal(RUN_SAVE_BYTES, 508);
  assert.equal(ITEM_SAVE_BYTES, 25);
  assert.equal(OPTION_SAVE_BYTES, 12);
  assert.equal(RECORD_NAMES.at, 'at');
  assert.equal(RECORD_NAMES.ia, 'ia');
  assert.equal(RECORD_NAMES.sob, 'sob');
});

/* ---------------- 4. Native SaveGame @0x41750 record layout --------------- */

test('GameData_SaveGame @0x41750 serialises 27 fields into 508 bytes, gap-free', () => {
  // Stack frame: sub sp, sp, #0x20c @0x41754; add r5, sp, #0xc @0x41758 (r5 is record base)
  assert.equal(u32text(0x41754), 0xe24ddf83, 'sub sp,sp,#0x20c @0x41754');
  assert.equal(u32text(0x41758), 0xe28d500c, 'add r5,sp,#0xc @0x41758');
  assert.equal(branchTarget(0x4176c), 0x1d764, 'bl memset @0x4176c (memset r5, 0, 0x1fc)');

  // Verify total fields and contiguous byte coverage
  let expectedOffset = 0;
  for (const field of RUN_SAVE_FIELDS) {
    assert.equal(field.offset, expectedOffset, `field ${field.name} at expected offset 0x${expectedOffset.toString(16)}`);
    expectedOffset += field.width;
  }
  assert.equal(expectedOffset, 508, 'total width must equal 508 bytes');
  assert.equal(RUN_SAVE_FIELDS.length, 27, 'exactly 27 fields in "at" record');

  // Key native write instructions:
  // compPercent recomputed pure @0x41830: bl #0x740ec Collection_checkCompPercent
  assert.equal(branchTarget(0x41830), 0x740ec, 'compPercent recomputed via Collection_checkCompPercent @0x41830');
  // timerRemainingMs @0x41980: bl #0x43020 GameFrame_getTimerLimit
  assert.equal(branchTarget(0x41980), 0x43020, 'timerRemainingMs from GameFrame_getTimerLimit @0x41980');
  // playTimeMs clamped @0x419a0: bl #0x42ad0 GameFrame_PlaytimeForRank
  assert.equal(branchTarget(0x419a0), 0x42ad0, 'playTimeMs clamped via GameFrame_PlaytimeForRank @0x419a0');
  assert.equal(PLAYTIME_CLAMP_MS, 0x15752618, 'playtime clamp is 359,999,000 ms (99:59:59)');
  // DES encryption in-place before write: bl #0x248e0 MX_desEncrypt
  assert.equal(branchTarget(0x41a10), 0x248e0, 'bl MX_desEncrypt @0x41a10');
  // sdSaveData "at": bl #0x2baf4 MX_sdSaveData
  assert.equal(branchTarget(0x41a24), 0x2baf4, 'bl MX_sdSaveData @0x41a24');
  // Followed by SaveItemData: bl #0x40cfc
  assert.equal(branchTarget(0x41a28), 0x40cfc, 'bl GameData_SaveItemData @0x41a28');
});

/* ---------------- 5. ARM jump tables PC+8 confirmations ------------------- */

test('ARM jump tables: KeyProc and LoadFrame table bases are PC+8', () => {
  // GameFrame_KeyProc @0x44d3c: addls pc, pc, r3, lsl #2 @0x44d94
  // Table base = 0x44d94 + 8 = 0x44d9c
  assert.equal(u32text(0x44d94), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x44d94');
  assert.equal(branchTarget(0x44d98), 0x44ef8, 'default @0x44d98 -> 0x44ef8');
  // Key '0' = 0x30; index = 0x30 + 0x10 = 0x40; table[0x40] @0x44e9c
  assert.equal(branchTarget(0x44e9c), 0x44f68, 'table[0x40] @0x44e9c -> 0x44f68 (QuikSave arm)');

  // LoadFrame_Process @0x5b6f8: addls pc, pc, r3, lsl #2 @0x5b720
  // Table base = 0x5b720 + 8 = 0x5b728
  assert.equal(u32text(0x5b720), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x5b720');
  assert.equal(branchTarget(0x5b724), 0x5b748, 'default @0x5b724 -> 0x5b748');
  // Case 3 (Enter Game): table[2] @0x5b730 -> 0x5b77c
  assert.equal(branchTarget(0x5b730), 0x5b77c, 'case 3 @0x5b730 -> 0x5b77c (Enter Game)');
  // Case 3 calls GameData_LoadGame @0x5b798
  assert.equal(u32text(0x5b794), 0xe3a00001, 'mov r0,#1 @0x5b794');
  assert.equal(branchTarget(0x5b798), 0x42298, 'bl GameData_LoadGame(1) @0x5b798');
});

/* ---------------- 6. LoadGame @0x42298: full vs restart carryover -------- */

test('GameData_LoadGame @0x42298: r0!=0 full restore vs r0==0 restart carry-over', () => {
  // r0 branch @0x4239c
  assert.equal(u32text(0x4239c), 0xe3570000, 'cmp r7,#0 @0x4239c (r7 holds arg r0)');
  assert.equal(branchTarget(0x423a0), 0x42798, 'beq #0x42798 (Restart carry-over path)');

  // Restart path @0x42798 calls GameData_initForRestart @0x42098 first
  assert.equal(branchTarget(0x42798), 0x42098, 'bl GameData_initForRestart @0x42798');
  // Restores exactly 6 fields: clearCnt, compPercent, keyword, profile, listUpChar, showHero
  assert.deepEqual([...RESTART_CARRYOVER_FIELDS].sort(), [
    'clearCount', 'compPercent', 'keywordBytes', 'listUpCharBytes', 'profileSwitchBytes', 'showHero',
  ].sort(), 'restart carry-over matches the 6 native fields');

  // Full restore path loads timer remaining and arms PAUSED @0x425f8
  assert.equal(branchTarget(0x425f8), 0x431cc, 'bl GameFrame_loadTimer @0x425f8');
  // Tail sets _isFileExist=1, _isMustRead=0, and auto-saves on new/restart (state 0 or 2)
  assert.equal(u32text(0x42664), 0xe3a01001, 'mov r1,#1 @0x42664 (_isFileExist=1)');
  assert.equal(u32text(0x4267c), 0xe3a01000, 'mov r1,#0 @0x4267c (_isMustRead=0)');
  assert.equal(branchTarget(0x42698), 0x41750, 'bl GameData_SaveGame @0x42698 (auto-save)');
});

/* ---------------- 7. Value classifications ------------------------------- */

test('value classifications: IMMEDIATE, CONSTANT-RAM, DEVICE-DERIVED', () => {
  // IMMEDIATE: baked constants in code
  assert.equal(RUN_SAVE_BYTES, 508);
  assert.equal(ITEM_SAVE_BYTES, 25);
  assert.equal(OPTION_SAVE_BYTES, 12);
  assert.equal(PLAYTIME_CLAMP_MS, 359999000);

  // CONSTANT-RAM: string literals in .rodata
  assert.equal(RECORD_NAMES.at, 'at');
  assert.equal(RECORD_NAMES.ia, 'ia');
  assert.equal(RECORD_NAMES.sob, 'sob');

  // DEVICE-DERIVED: screen coordinates / dimensions are NOT persisted in the record
  for (const field of RUN_SAVE_FIELDS) {
    assert.ok(!field.name.includes('Coord'), `field ${field.name} is not a screen coordinate`);
    assert.ok(!field.name.includes('Screen'), `field ${field.name} is not screen dimensions`);
    assert.ok(!field.name.includes('Pixel'), `field ${field.name} is not pixel values`);
  }
});

/* ---------------- 8. Port mapping & THE SIX LANES (BUILT) ------------------ */

function freshRoP2() {
  return new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
}

/** mapsById entries this file injects only need the fields the save lanes
 *  read: imageId (the native bank fold) and header.scene/header.b7 (the
 *  Map_eventSceneInfo stamps). Keying = the port scene id (= session.mapId). */
function withMaps(session, entries) {
  session.mapsById = new Map(Object.entries(entries).map(([k, v]) => [Number(k), v]));
  return session;
}

function fromHexFixture(hexString) {
  const out = new Uint8Array(hexString.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hexString.slice(i * 2, i * 2 + 2), 16);
  return out;
}

test('port mapping: sourced lanes agree with live VM state', () => {
  const session = freshRoP2();
  session.mapId = 42;
  session.game.heroChar = 1;
  session.game.teamIdx = 3;
  session.game.clearCount = 1;
  session.game.doorSwitchBytes = [0x12, 0x34];
  session.game.timer2.limitMs = 300000;
  session.game.timer2.elapsedMs = 50000;
  session.game.timer2.tickAlarmMinutes = 4;
  session.game.timer2.tickAlarmEventId = 22;

  const rec = projectRoP2RunRecord(session);
  assert.equal(rec.mapId, 42);
  assert.equal(rec.heroChar, 1);
  assert.equal(rec.teamIdx, 3);
  assert.equal(rec.clearCount, 1);
  assert.deepEqual(rec.doorBytes.slice(0, 2), [0x12, 0x34]);
  assert.equal(rec.timerRemainingMs, 250000);
  assert.equal(rec.timerTickTime, 4);
  assert.equal(rec.timerTickEvtNum, 22);
});

// The D1-D8 pins below flipped from "DEFECT (green, fix means ...)" to PROVEN
// lanes on 2026-09-19 (.analysis/rop2/sweep-gameover-saves.md sections 1/2).
// Every flip carries its move-back-means line; every still-unmodelled WRITER
// stays fail closed BY NAME — named in the test, never papered over.

test('LANE D1 (proven): the live _switchNPC store IS the raw 251 B bank at the native row geometry', () => {
  // Native: memcpy(record+0x90, _switchNPC, 0xfb) @0x418b4; rows 2-bit MSB-first
  // (GameData_setSwitch @0x3ff58), row = getMapSwitchNpc @0x40448
  // ((m>0x31?m-0x32:m)*20 @0x40454) + npcId, m = s8(Map_getMapBackImgIdx @0x5d2a0)
  // passed by the op33 kind-3 motion site @0x3ae74/@0x3afa4-0x3afc8.
  // [round-2 item 3] The port's live store is now that raw bank
  // (`game.npcBytes`, written by op33 kind 3 through setSwitchNpcRow) — the
  // per-SCENE `npcSwitches` container (and its "first scene with that image"
  // re-derivation on load) is gone: natively two scenes on one backdrop
  // share rows, and rows past a slot's 20 alias the next slot.
  // MOVE-BACK-MEANS: a per-scene container comes back iff projectRoP2RunRecord
  // stops returning `npcSwitchBank(game)` verbatim.
  const session = freshRoP2();
  withMaps(session, {
    10: { imageId: 5, roomId: 5, header: { scene: 5, b7: 0 } },
    12: { imageId: 9, roomId: 9, header: { scene: 9, b7: 1 } },
  });
  session.mapId = 12;
  setSwitchNpcRow(session.game, 100, 1); // slot 5, npc 0
  setSwitchNpcRow(session.game, 103, 2); // slot 5, npc 3
  setSwitchNpcRow(session.game, 199, 3); // slot 9, npc 19
  const rec = projectRoP2RunRecord(session);
  assert.equal(rec.npcBytes.length, 251);
  assert.equal(rec.npcBytes.length, 0xfb, 'bank width == mov r2,#0xfb @0x418b0');
  // row 100: byte 25, shift 6-2*(100&3)=6 -> value 1 at bits [7:6]
  assert.equal((rec.npcBytes[100 >> 2] >>> 6) & 3, 1);
  // row 103: byte 25, shift 6-2*3=0 -> value 2 at bits [1:0]
  assert.equal((rec.npcBytes[103 >> 2] >>> 0) & 3, 2);
  // row 199: byte 49, shift 6-2*3=0 -> value 3
  assert.equal((rec.npcBytes[199 >> 2] >>> 0) & 3, 3);
  const at = encodeRunSave(rec);
  assert.equal(at[0x90], rec.npcBytes[0], 'offset 0x090 in the record');
  const decoded = decodeRunSave(at);
  assert.deepEqual(decoded.npcBytes, rec.npcBytes, 'codec round-trips the raw bank');
  // LAND: LoadGame's memcpy back (@0x42298 full) installs the bytes verbatim.
  const target = freshRoP2();
  withMaps(target, { 10: { imageId: 5, roomId: 5 }, 12: { imageId: 9, roomId: 9 } });
  importRoP2RunRecord(target, { run: decoded, item: null }, { full: true });
  assert.deepEqual(npcSwitchBank(target.game), rec.npcBytes, 'the raw bank lands byte-exact');
  assert.equal(getSwitchNpcRow(target.game, 103), 2);
  target.mapId = 12;
  assert.deepEqual(projectRoP2RunRecord(target).npcBytes, rec.npcBytes, 'idempotent lane');
});

test('LANE D2 (proven): keywordAccessStatus = the native {0,0,0,2} seed, live bank wins', () => {
  // Native: memcpy(record+0x1d9, _iKeywordAccessStatus, 4) @0x41938. The bank is
  // 4 STATUS BYTES (KeywordMenu_changeListStaus @0x58ce8 `strb r1,[bank,r0]` —
  // ZERO callers in the binary), cleared per-tab by KeywordMenu_KeyPressedInTab
  // @0x5ac04 `strb 0`, read by KeywordMenu_drawBg @0x59e00+ indexed by
  // Map_getMapIndex. Its run-start value is PROVEN {0,0,0,2}:
  // GameData_initSwitch @0x4094c-0x40964 ([3]:=2, [1]:=[2]:=[0]:=0) and
  // initForRestart @0x4222c-0x42238 write the SAME pattern, and LoadGame @0x426b4
  // runs initSwitch BEFORE the new/restart auto-save @0x42698 — every phone
  // record carries [3]=2 until the (port-unmodelled) menu clears a byte.
  // MOVE-BACK-MEANS: the old pin "[0,0,0,0]" (and the earlier audit's "{0,0,0,2}
  // is the RESTART default, not the init value" refusal) holds again iff @0x4094c
  // inside GameData_initSwitch is re-read as something else.
  const session = freshRoP2();
  const rec = projectRoP2RunRecord(session);
  assert.deepEqual(rec.keywordAccessStatus, [0, 0, 0, 2], 'native-init seed while the menu leg is unmodelled');
  const at = encodeRunSave({ ...rec });
  assert.equal(at[0x1d9], 0);
  assert.equal(at[0x1dc], 2, 'byte 3 of the field lands at record+0x1dc');
  const decoded = decodeRunSave(at);
  assert.deepEqual(decoded.keywordAccessStatus, [0, 0, 0, 2]);
  // A restored bank beats the seed (applyLoad installs `game.keywordAccessStatus`).
  session.game.keywordAccessStatus = [...decoded.keywordAccessStatus];
  session.game.keywordAccessStatus[3] = 0; // the @0x5ac04 clear shape
  assert.deepEqual(projectRoP2RunRecord(session).keywordAccessStatus, [0, 0, 0, 0]);
  // FAIL CLOSED BY NAME: no pack-2 port state writes this bank (KeywordMenu legs
  // unmodelled); a save->continue->save cycle now PRESERVES the restored bytes
  // instead of rewriting the seed over them.
});

test('LANE D3 (proven bytes, writer fail closed BY NAME): eachMapSituBytes round-trips', () => {
  // Native: memcpy(record+0x1d2, _switchEachMapSitu, 7) @0x41920. WRITER: the
  // tails INSIDE GameData_setSwitchSitu @0x41b8c — bl Map_getMapIndex @0x41bc4/
  // @0x41bf0 then `b GameData_setEachSituSwitch @0x41bdc/@0x41c08` (bit = last
  // situ write value for the CURRENT map index, LSB-first bank @0x41adc).
  // READER: GameData_getEachSituSwitch @0x409a8 via checkSituSwOn @0x41b70.
  // Native init = zeros (GameData_extern_init @0x41388 memset), so a zero port
  // bank is FAITHFUL while the mirror is unported.
  // MOVE-BACK-MEANS: the old pin "writes zeros(7) — ABSENT" holds again only if
  // the projection stops reading `game.eachMapSituBytes` (a restored bank would
  // then again be erased by the next save).
  const session = freshRoP2();
  assert.deepEqual(projectRoP2RunRecord(session).eachMapSituBytes, new Array(7).fill(0));
  session.game.eachMapSituBytes = [0b00000010, 0, 0, 0, 0, 0, 0b10000000];
  const rec = projectRoP2RunRecord(session);
  const at = encodeRunSave({ ...rec });
  assert.equal(at[0x1d2], 0b00000010);
  assert.equal(at[0x1d8], 0b10000000);
  const target = freshRoP2();
  applyLoad(target.game, at, { full: true });
  assert.deepEqual(target.game.eachMapSituBytes, session.game.eachMapSituBytes, 'applyLoad installs the raw bank (LoadGame @0x42578)');
  assert.deepEqual(projectRoP2RunRecord(target).eachMapSituBytes, session.game.eachMapSituBytes, 'save->continue->save preserves');
  // FAIL CLOSED BY NAME: the op77 arm (vm-rop2.js case 77) writes the GLOBAL
  // situ bank only; the per-map mirror (index = s8(scene.header.scene) =
  // _iMapTitleIdx) is the switch-setter job's DIFF.
});

test('LANE D4 (proven bytes, writer fail closed BY NAME): showHero u16 at +0x1E0', () => {
  // Native: strh [r5+0x1e0] @0x41970 from _switchShowHero @0xa1350. WRITER:
  // GameData_setSwitchPassChar @0x40b90 — for id in {0,4} AND value==1 the tail
  // @0x40bb8-0x40bdc `b GameData_setSwitchShowHeroOn @0x40b54` sets byte
  // (id==4?1:0) to 1 (never clears). READER: CharInfoMenu_drawBg @0x2f3fc via
  // GameData_getSwitchShowHero @0x40be8. Restart carries it (@0x427e4 ldrh/strh).
  // Native init 0 (@0x408f4 strb 0,0) = the faithful port default while op22's
  // tail is unported.
  // MOVE-BACK-MEANS: the old pin "showHero === 0 (ABSENT: no writer/reader
  // anywhere in src/)" holds again iff the projection stops reading
  // `game.showHero` — and the reader claim is now REFUTED (@0x2f3fc).
  const session = freshRoP2();
  assert.equal(projectRoP2RunRecord(session).showHero, 0);
  session.game.showHero = 0x0100; // byte1 (char 4) shown, byte0 (char 0) not
  const at = encodeRunSave({ ...projectRoP2RunRecord(session) });
  assert.equal(at[0x1e0], 0x00);
  assert.equal(at[0x1e1], 0x01, 'strh LE at record+0x1e0');
  assert.equal(decodeRunSave(at).showHero, 0x0100);
  applyLoad(session.game, at, { full: true });
  assert.equal(session.game.showHero, 0x0100, 'LoadGame restore lands the live key (@0x425c4)');
  // FAIL CLOSED BY NAME: the op22 side effect (vm-rop2.js case 22 /
  // state2.js setSwitchPassChar) is the switch-setter job's DIFF —
  // state2.js:162-168 still documents it as "render-only, stays out", which the
  // record + CharInfoMenu reader refute.
});

test('LANE D5 record control: projected playTimeMs/rankTimeMs survive a codec cycle', () => {
  // Native: UM_Int64ToByte record+0x1ea/@0x1f2 (@0x419a4/@0x419d8); _lPlayTime
  // @0x97fa8 folds EVERY world frame (GameFrame_Process @0x45940 ->
  // PlaytimePause @0x42f98; pause edges EventMgr_Render @0x3fcd0, Show/HideNotify
  // @0x43148/@0x43164, KeyProc @0x44ed0/@0x44f74, QuikSave @0x45b48); clamp
  // 0x15752618 @0x42ad0 written BACK into RAM (@0x419b0/@0x41600); rank :=
  // playTime when clearCnt==1 (@0x419b8/@0x41a50); _lRankTime also
  // Network_setMyData @0x69724. This test supplies counters and checks record
  // bytes only. The current VM DOES accrue game.playTimeMs in tick; neither
  // that ownership nor live save-time writeback is certified by this test.
  // MOVE-BACK-MEANS: the old pin "playTimeMs/rankTimeMs === 0 (ABSENT)" holds
  // again iff the projection stops reading `game.playTimeMs/g.rankTimeMs` —
  // which would re-introduce the erasure bug (a continue would re-save 0).
  const session = freshRoP2();
  session.game.playTimeMs = 123456789;
  session.game.rankTimeMs = 777;
  let at = encodeRunSave({ ...projectRoP2RunRecord(session) });
  assert.equal(at[0x1ea], 123456789 & 0xff, 'i64 LE at record+0x1ea');
  assert.deepEqual(decodeRunSave(at).playTimeMs, 123456789);
  // clamp @0x42ad0: the codec stores 0x15752618, never more.
  session.game.playTimeMs = PLAYTIME_CLAMP_MS + 1000;
  at = encodeRunSave({ ...projectRoP2RunRecord(session) });
  assert.equal(decodeRunSave(at).playTimeMs, PLAYTIME_CLAMP_MS, 'clamped to 359,999,000 ms');
  // clearCount==1 rank copy (@0x419b8/@0x41a50) rides the codec.
  session.game.clearCount = 1;
  at = encodeRunSave({ ...projectRoP2RunRecord(session) });
  assert.equal(decodeRunSave(at).rankTimeMs, PLAYTIME_CLAMP_MS, 'rankTimeMs := clamped playTime on cleared runs');
  // save -> continue -> save PRESERVES (applyLoad installs game.playTimeMs).
  const target = freshRoP2();
  target.game.playTimeMs = 424242;
  const rec2 = projectRoP2RunRecord(target);
  applyLoad(target.game, encodeRunSave({ ...rec2 }), { full: true });
  assert.equal(target.game.playTimeMs, 424242);
  assert.equal(projectRoP2RunRecord(target).playTimeMs, 424242, 'byte-exact across a cycle');
  // No gameTimeMs-as-playtime substitution. See the independent collection-save
  // audit for real tick -> gameover save and native RAM-writeback comparisons.
});

test('LANE D6 (proven): mapTitleIdx/miniMapIdx derive from the scene the map-load stamped', () => {
  // Native: strb record+0x08 @0x417fc (from _iMapTitleIdx @0xa2d20) and
  // strb record+0x09 @0x41804 (from _iMiniMapIdx @0xa2d16). BOTH globals are
  // scene-info stamps, re-written EVERY entry by Map_eventSceneInfo @0x5de70
  // (left Map_loadMap @0x60fe4): title := byte 3 (@0x5de94 ldrb [r0,#3] /
  // @0x5de9c strb — the SAME byte Map_getMapIndex @0x5d204 serves as the situ
  // mirror index), mini := byte 7 (@0x5deec ldrb [r5,#7] / @0x5def0 strb).
  // (byte 4 goes to 0xa2d15 + EventMgr_setPlayBg — the BGM byte, maps2.py
  // header [w0][w1][x][scene][music][fgi lo][b6][b7] proves it — NOT +0x09.)
  // Readers: MiniMap_Render @0x496b4, Map_drawMapTitle @0x5e5ec, NewGame_Render
  // @0x756cc/@0x7571c (title Continue slot row). The port models BOTH bytes:
  // scene.header.scene / scene.header.b7, re-stamped by enterMap
  // (vm-rop2.js "Track the room (scene.header.scene)").
  // MOVE-BACK-MEANS: the old pin "both 0 — no writer anywhere in src/" holds
  // again iff the projection stops consulting `mapsById.get(mapId).header`.
  const session = freshRoP2();
  withMaps(session, {
    30: { imageId: 3, roomId: 42, header: { scene: 42, b7: 7 } },
    31: { imageId: 4, roomId: 42, header: { scene: 42, b7: 0 } },
  });
  session.mapId = 30;
  session.rop2RoomId = 42;
  const rec = projectRoP2RunRecord(session);
  assert.equal(rec.mapTitleIdx, 42, 'u8(sceneInfo byte 3) — the live stamp of the CURRENT map');
  assert.equal(rec.miniMapIdx, 7, 'u8(sceneInfo byte 7)');
  const at = encodeRunSave({ ...rec });
  assert.equal(at[0x08], 42);
  assert.equal(at[0x09], 7);
  // Landing does NOT install them (effect decided by the READER: the load's own
  // enterMap re-stamps — native LoadGame @0x423b4/@0x423c4 restores RAM and the
  // following loadRes overwrites both anyway):
  const target = freshRoP2();
  withMaps(target, { 30: { imageId: 3, roomId: 42, header: { scene: 42, b7: 7 } } });
  importRoP2RunRecord(target, { run: decodeRunSave(at), item: null }, { full: true });
  assert.equal(target.game.mapTitleIdx, undefined, 'not landed — the entry re-stamps');
  assert.equal(target.game.miniMapIdx, undefined);
  target.mapId = 30;
  assert.equal(projectRoP2RunRecord(target).mapTitleIdx, 42, 'next save re-derives from the catalog');
  void session;
});

test('LANE (proven): a full save->load->save cycle is BYTE-IDENTICAL for all 27 fields', () => {
  const session = freshRoP2();
  withMaps(session, { 7: { imageId: 6, roomId: 9, header: { scene: 9, b7: 2 } } });
  session.mapId = 7;
  Object.assign(session.game, {
    heroChar: 2, teamIdx: 1, clearCount: 0, compPercent: 44,
    situBytes: [1, 2, 3, 4, 5],
    eachMapSituBytes: [0, 0, 1, 0, 0, 0, 0],
    keywordAccessStatus: [0, 0, 0, 2],
    showHero: 1, playTimeMs: 60000, rankTimeMs: 60000,
    npcSwitches: { 7: { 2: 1 } },
  });
  session.game.eventBytes = [0xff, 0x0f];
  const first = encodeRunSave({ ...projectRoP2RunRecord(session) });
  const decoded = decodeRunSave(first);
  const target = freshRoP2();
  withMaps(target, { 7: { imageId: 6, roomId: 9, header: { scene: 9, b7: 2 } } });
  target.mapId = 7;
  applyLoad(target.game, first, { full: true });
  importRoP2RunRecord(target, { run: decoded, item: null }, { full: true });
  const second = encodeRunSave({ ...projectRoP2RunRecord(target) });
  assert.deepEqual([...second], [...first], 'the record round-trips through the live state');
});

test('D7 (proven): importCheckpoint installs the banks BEFORE enterMap', () => {
  // Native: LoadFrame_Process case 3 @0x5b77c: bl GameData_LoadGame(1) @0x5b798
  // FIRST (all banks + loadTimer), GameFrame_loadRes @0x5b7d4 second — the
  // entry chunk rebuilds doors/objShow/spriteMotions FROM the restored banks.
  // MOVE-BACK-MEANS: the old pin (assign after enterMap) holds again iff
  // `this.game = state;` moves below `this.enterMap(mapId);` in importCheckpoint.
  const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'application', 'vm.js'), 'utf8');
  const region = vmSrc.slice(vmSrc.indexOf('importCheckpoint(data'));
  const assignIdx = region.indexOf('this.game = state;');
  const enterIdx = region.indexOf('this.enterMap(mapId);');
  assert.ok(assignIdx !== -1 && enterIdx !== -1 && assignIdx < enterIdx,
    'importCheckpoint installs the restored state before re-entering the saved room');
  assert.ok(region.indexOf('const state = this._importRunState(saved);') < assignIdx,
    'validation/cloning runs before any live mutation (a rejecting envelope leaves the session untouched)');
  // Behavior half: _importRunState restores the banks (the raw npc bank
  // verbatim — round-2 item 3) BEFORE any enter, and ignores legacy transients.
  const session = freshRoP2();
  withMaps(session, { 3: { imageId: 2, roomId: 2 } });
  const state = session._importRunState({
    clearCount: 0, eventBytes: [0x81], itemSlots: [5, 130],
    npcBytes: packNpcSwitchBank([{ row: 2 * 20 + 1, value: 3 }]), // slot 2 (room 2), npc idx 1
    doors: [{ stale: true }], shake: { stale: true }, npcSwitches: { 99: { 0: 1 } },
    liveCursorType: 1,
    objMotion: { '3:1': { action: 99, hold: 99, gen: 9999 } },
  });
  assert.deepEqual(state.eventBytes, [0x81]);
  assert.deepEqual(state.doors, [], 'transient doors come FRESH (entry rebuild owns them)');
  assert.equal(state.shake, null, 'transient shake comes FRESH');
  assert.equal(state.liveCursorType, null, 'transient liveCursorType comes FRESH (null, ignores 1)');
  assert.equal(Object.keys(state.objMotion).length, 0, 'poisoned legacy objMotion is ignored on load (transient op33 RAM, state.js:94)');
  assert.equal(state.objMotion['3:1'], undefined, 'the poisoned motion never lands in the imported state');
  assert.equal(state.npcBytes.length, 251, 'the raw bank, not the legacy container, wins');
  assert.equal(getSwitchNpcRow(state, 2 * 20 + 1), 3);
  assert.equal(getSwitchNpcRow(state, 99 * 20), 0, 'the legacy container is ignored when a raw bank is present');
});

test('D8 (proven): exportCheckpoint stops persisting the 32 transient containers', () => {
  // Native GameData_SaveGame @0x41750 persists NONE of them (RUN_SAVE_NOT_PERSISTED,
  // all cited) — a save taken mid-shake/mid-flash must resume WITHOUT it, and the
  // npc container crosses as the raw bank the device would have written.
  // MOVE-BACK-MEANS: the old pin (vmSrc.includes('state: JSON.parse(JSON.stringify(this.game))'))
  // holds again iff exportCheckpoint reverts to the full clone.
  const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'application', 'vm.js'), 'utf8');
  assert.ok(!vmSrc.includes('state: JSON.parse(JSON.stringify(this.game))'),
    'no whole-game JSON clone in the envelope anymore');
  const session = freshRoP2();
  withMaps(session, { 3: { imageId: 2, roomId: 2 } });
  Object.assign(session.game, {
    shake: { count: 2, callsLeft: 1, seed: 3 }, flash: { param: 1 },
    doors: [1, 2], zones: [3], liveCursorType: 1,
  });
  setSwitchNpcRow(session.game, 2 * 20 + 4, 2); // the op33 kind-3 write for room 2, npc 4
  session._objSetMotion2(3, 4, 2, 7); // the live op33 motion record for the same write
  const exported = session._exportRunState();
  assert.equal(exported.objMotion, undefined, 'transient objMotion is dropped on export (no gen leaks into the checkpoint)');
  assert.equal(session._objMotionGen, 1, 'export does not reset the session-monotonic _objMotionGen');
  assert.equal(session.game.objMotion['3:4'].gen, 1, 'the live motion itself survives export for real rendering');
  assert.equal(exported.shake, undefined, 'RUN_SAVE_NOT_PERSISTED fields are dropped');
  assert.equal(exported.doors, undefined);
  assert.equal(exported.liveCursorType, undefined, 'transient liveCursorType is dropped on export');
  assert.equal(exported.npcSwitches, undefined, 'the container itself never persists');
  assert.ok(Array.isArray(exported.npcBytes) && exported.npcBytes.length === 251);
  assert.equal((exported.npcBytes[(2 * 20 + 4) >> 2] >>> (6 - 2 * ((2 * 20 + 4) & 3))) & 3, 2,
    'motion survives as the raw _switchNPC row');
  // The full envelope keeps the base RoP1 block untouched (other job's surface).
  // F4 p2a-checkpoint-leaks + p2a-op18 added THREE containers to the omit list
  // (covered, useCursorIdx — the pack-1 fields the 508-byte @0x41750 record has
  // no slot for — and mapDrawEffect, the [em+0x3b1] interpreter struct), and
  // S05-15 added liveCursorType (the transient live cursor type mirror), so the
  // native-omitted set was 32 -> 36. objMotion adds one more (36 -> 37): the
  // transient op33 motion RAM (state.js:94) has no lane in the 508-byte
  // GameData_SaveGame @0x41750 record, enterMap clears/replays it (vm.js:819),
  // and the session _objMotionGen must never reset. MOVE-BACK-MEANS (36): drop
  // objMotion from RUN_SAVE_NOT_PERSISTED.
  assert.equal(RUN_SAVE_NOT_PERSISTED.length, 37, 'native omits exactly 37 transient containers');
});

test('objMotion transient: export drops it, poisoned legacy import is ignored, and a used session replays entry motions without resetting _objMotionGen', () => {
  // Native GameData_SaveGame @0x41750 writes a fixed 508-byte record with no
  // objMotion lane; state.js:94 marks it TRANSIENT interpreter RAM, enterMap
  // clears it on room entry (vm.js:819) and the entry/loader replay rewrites
  // the motions (loader hold 1). The session _objMotionGen (vm.js:624) is
  // monotonic for real rendering and must NEVER reset — a persisted gen
  // would drift by the replay count on an existing-session re-import.
  const session = freshRoP2();
  withMaps(session, { 3: { imageId: 2, roomId: 2 } });
  // A USED session: real op33 writes have already advanced the counter.
  session._objSetMotion2(3, 4, 2, 7);
  session._objSetMotion2(1, 0, 1, 1);
  const genBefore = session._objMotionGen;
  assert.ok(genBefore >= 2, 'the session is used: _objMotionGen has advanced');
  assert.equal(session.game.objMotion['3:4'].gen, genBefore - 1);
  // Export drops objMotion wholesale and leaves the live session untouched.
  const exported = session._exportRunState();
  assert.equal(exported.objMotion, undefined, 'objMotion (and its gen) never enter the checkpoint');
  assert.equal(session._objMotionGen, genBefore, 'export must not reset _objMotionGen');
  assert.equal(session.game.objMotion['3:4'].action, 2, 'live motions survive export for rendering');
  // A poisoned pre-fix envelope carrying objMotion is ignored on load.
  const state = session._importRunState({
    clearCount: 0, eventBytes: [0x81], itemSlots: [5],
    npcBytes: packNpcSwitchBank([{ row: 2 * 20 + 1, value: 3 }]), // slot 2 (room 2), npc idx 1
    objMotion: { '3:1': { action: 99, hold: 99, gen: 9999 }, '1:0': { action: 98, hold: 98, gen: 9998 } },
  });
  assert.equal(session._objMotionGen, genBefore, 'import must not reset or adopt the poisoned gen');
  assert.equal(Object.keys(state.objMotion).length, 0, 'poisoned legacy objMotion is ignored on load');
  assert.equal(state.objMotion['3:1'], undefined);
  // Real entry replay on the used session: install the imported state (the
  // importCheckpoint order — banks first, then the entry) and replay the
  // kind-3 motion from the restored bank through the real op33 writer with
  // the loader hold 1, exactly as the room-entry replay does after vm.js:819
  // clears the live records. (A full corpus enterMap is not feasible with
  // this suite's stub maps; _objSetMotion2 is the real op33 writer the
  // entry-chunk replay path takes.)
  session.game = state;
  session._objSetMotion2(3, 1, getSwitchNpcRow(state, 2 * 20 + 1), 1);
  assert.equal(session.game.objMotion['3:1'].action, 3, 'the replayed motion comes from the restored bank, not the poison');
  assert.equal(session.game.objMotion['3:1'].hold, 1, 'the replay passes the loader hold 1');
  assert.ok(session.game.objMotion['3:1'].gen > genBefore, 'replay gen continues the session counter — never reset, never poisoned');
  assert.equal(session._objMotionGen, session.game.objMotion['3:1'].gen);
  assert.equal(session._exportRunState().objMotion, undefined, 're-export after replay still carries no objMotion (fixed point)');
});

test('MODAL metadata control: collection flush patches "at" and preserves stored "ia" at zero elapsed time', () => {
  // Native modal frame-1 write (SysMenu_ProcessSave step 2, state 1): sob +
  // a PATCHED at (clearCount @0x41578, recomputed compPercent @0x4159c,
  // keyword 0x2a @0x415a0, profile 0x17 @0x415b4, listUpChar 3 @0x415c0-0x415ec,
  // play/rank @0x415f0-0x41630) + ia re-saved verbatim (@0x41654 after
  // LoadItemData @0x41650). mapId/timer/RUN BANKS are never touched.
  // MOVE-BACK-MEANS: gameover-endings-faithful section 3's "profile only (matches
  // state-1 SaveEndSwitch semantics)" holds again iff flushCollectionSave
  // shrinks back to saveProfile().
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const session = freshRoP2();
  withMaps(session, { 7: { imageId: 6, roomId: 9, header: { scene: 9, b7: 2 } } });
  session.mapId = 7;
  Object.assign(session.game, {
    clearCount: 0, heroChar: 1, teamIdx: 0,
    eventBytes: [0x03], doorSwitchBytes: [0x01],
    keywordBytes: [2, 0, 1], profileSwitchBytes: [], listUpCharBytes: [0b01000000],
    situBytes: [], selectBytes: [], passCharBytes: [],
    itemSlots: [12],
    timer2: { limitMs: 0, elapsedMs: 0, paused: false, loaded: false, tickAlarmMinutes: -1, tickAlarmEventId: -1 },
  });
  const adapter = createRoP2SavesAdapter({
    storage,
    storageKeys: { savePrefix: 'test.', profileKey: 'test.profile', profileFormat: 'test-v1' },
    session: {
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveGameState: () => session.game,
      saveItemState: () => ({ itemSlots: session.game.itemSlots, collSwitch: 0 }),
      saveProfileState: () => ({ options: [3, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0], smsAgreeCount: 0 }),
    },
  });
  assert.equal(adapter.saveRun(), true);
  const envBefore = JSON.parse(store.get(adapter.envelopeKeys.runKey));
  // Die: the run clears while the presentation map moves — the flush must
  // patch the CLEARED MARKS into the stored record, never the map or banks.
  session.game.clearCount = 1;
  session.game.keywordBytes = [3, 0, 1];
  session.game.eventBytes = [0x03, 0x80]; // a bank the patch must NOT rewrite
  session.mapId = 15;
  assert.equal(adapter.flushCollectionSave(), true, 'sob + at patch + ia re-save');
  const envAfter = JSON.parse(store.get(adapter.envelopeKeys.runKey));
  const before = decodeRunSave(fromHexFixture(envBefore.at));
  const after = decodeRunSave(fromHexFixture(envAfter.at));
  assert.equal(after.clearCount, 1, 'clearCount patched from live RAM (@0x41578)');
  assert.deepEqual(after.keywordBytes.slice(0, 3), [3, 0, 1], 'keyword bank patched (@0x415a0)');
  assert.deepEqual(after.listUpCharBytes.slice(0, 1), [0b01000000], 'listUpChar patched (@0x415dc)');
  assert.equal(after.mapId, before.mapId, 'mapId NEVER patched');
  assert.equal(after.timerRemainingMs, before.timerRemainingMs, 'timer NEVER patched');
  assert.deepEqual(after.eventBytes.slice(0, 2), before.eventBytes.slice(0, 2), 'run banks NEVER patched');
  assert.equal(before.playTimeMs, session.game.playTimeMs, 'fixture has no elapsed time; cannot detect stale-clock writes');
  assert.equal(after.playTimeMs, session.game.playTimeMs, 'zero-delta clock control only');
  assert.equal(after.rankTimeMs, after.playTimeMs, 'clearCount==1 rank copy rides the codec (@0x41a50/@0x41680)');
  assert.equal(envAfter.ia, envBefore.ia, 'ia re-saved verbatim (@0x41654)');
  assert.equal(JSON.parse(store.get(adapter.envelopeKeys.sobKey)).format, 'roomofprey2-native-sob-v1', 'sob written');
  // Profile-only API control, NOT the native absent-at branch: @0x41558
  // branches to memset508 @0x41694 and BACK to patch/write @0x416a4.
  // The independent audit reports the web flush mismatch with a real session.
  const bareStore = new Map();
  const bare = createRoP2SavesAdapter({
    storage: {
      getItem: (k) => (bareStore.has(k) ? bareStore.get(k) : null),
      setItem: (k, v) => bareStore.set(k, String(v)),
      removeItem: (k) => bareStore.delete(k),
    },
    storageKeys: { savePrefix: 'test2.', profileKey: 'test2.profile', profileFormat: 'p' },
    session: {},
  });
  assert.equal(bare.saveProfile({ options: [3, 1, 1, 4, 0, 1, 0], endings: [1, 0, 0, 0] }), true,
    'explicit profile-only save writes sob independently of the run record');
  assert.equal(JSON.parse(bareStore.get(bare.envelopeKeys.sobKey)).sob.length, 24, '12-byte sob hex');
});
});

// --- tests/rop2-saves.test.js ---
await __suiteDescribe("rop2-saves", async () => {
/** RoP2 save CODEC tests — src/game/rop2/saves.js (pure; no session, no storage).
 *
 * Pins the three native record layouts field-by-field against the second
 * source `.analysis/rop2/spec-port/saveload.md` (GameData_SaveGame @0x41750 /
 * GameData_LoadGame @0x42298 / GameData_LoadForMainMenu @0x40df4), proves
 * byte-exact encode/decode round-trips, BOTH native load modes of applyLoad
 * (r0!=0 full restore vs the Restart carry-over-only body @0x42798), the
 * explicit do-not-persist list, and a regression that names every field the
 * current vm-rop2.js:1082 JSON-clone checkpoint omits so it can never be
 * dropped again.
 */


/* ------------------------------------------------------------------ tables -- */

/** Second source: the spec Step-2 table (offset, width) — cited anchors below. */
const EXPECTED_RUN_LAYOUT = Object.freeze([
  ['digitKey0', 0x000, 3],        // _iDigitKey_0 @0x8d4c4; body 0x417a8-0x41868
  ['analogKey0', 0x003, 4],       // _iAnalogKey_0 @0x8d4bc
  ['mapId', 0x007, 1],            // (u8)_curMapNum; read -> _mapToLoad @0x423a4
  ['mapTitleIdx', 0x008, 1],
  ['miniMapIdx', 0x009, 1],
  ['heroChar', 0x00A, 1],         // _iCurPlayerIdx @0x97fa4
  ['teamIdx', 0x00B, 1],          // _iCurTeamIdx
  ['clearCount', 0x00C, 1],       // _iClearCnt; restart-restore @0x427a4
  ['compPercent', 0x00D, 1],      // recomputed @0x740ec then stored @0x41858
  ['charBytes', 0x00E, 3],        // strh @0x41868 + strb @0x41864
  ['keywordBytes', 0x011, 42],    // memcpy @0x4183c (#0x2a)
  ['profileSwitchBytes', 0x03B, 23], // memcpy @0x41878 (#0x17)
  ['selectBytes', 0x052, 11],     // memcpy @0x4188c (#0xb)
  ['eventBytes', 0x05D, 51],      // memcpy @0x418a0 (#0x33)
  ['npcBytes', 0x090, 251],       // memcpy @0x418b4 (#0xfb)
  ['doorBytes', 0x18B, 63],       // memcpy @0x418c4-0x418d0 (#0x3f)
  ['passCharBytes', 0x1CA, 3],    // strh @0x418dc + strb @0x41908
  ['situBytes', 0x1CD, 5],        // memcpy @0x418fc (5)
  ['eachMapSituBytes', 0x1D2, 7], // memcpy @0x41920 (7)
  ['keywordAccessStatus', 0x1D9, 4], // memcpy @0x41938 (4)
  ['listUpCharBytes', 0x1DD, 3],  // @0x4197c strb
  ['showHero', 0x1E0, 2],         // strh @0x41970 (u16)
  ['timerRemainingMs', 0x1E2, 8], // GameFrame_getTimerLimit @0x41980 + UM_Int64ToByte
  ['playTimeMs', 0x1EA, 8],       // @0x4199c-0x419b0, clamped @0x42ad0
  ['rankTimeMs', 0x1F2, 8],       // @0x419b8/@0x41a50/@0x419d8
  ['timerTickTime', 0x1FA, 1],    // strb @0x41a04 (s8)
  ['timerTickEvtNum', 0x1FB, 1],  // strb @0x41a0c (s8)
]);

test('run-save table: 27 fields, every offset+width cited, exactly the spec layout', () => {
  assert.equal(RUN_SAVE_FIELDS.length, EXPECTED_RUN_LAYOUT.length);
  const actual = RUN_SAVE_FIELDS.map((f) => [f.name, f.offset, f.width]);
  assert.deepEqual(actual, EXPECTED_RUN_LAYOUT.map(([n, o, w]) => [n, o, w]));
  let off = 0;
  for (const f of RUN_SAVE_FIELDS) {
    assert.equal(f.offset, off, `${f.name} must sit contiguous at 0x${off.toString(16)}`);
    assert.match(f.cite, /@0x[0-9a-f]{4,6}/, `${f.name} must cite a native address`);
    assert.ok(typeof f.session === 'string' && f.session.length > 0, `${f.name} must name the session field`);
    off += f.width;
  }
  assert.equal(off, RUN_SAVE_BYTES); // gap-free, ends at 0x1FB+1 = 0x1FC
  assert.equal(RUN_SAVE_BYTES, 508);
  assert.equal(RUN_SAVE_FIELD_BY_NAME.doorBytes.offset, 0x18B);
});

test('record identities: names "at"/"ia"/"sob" @0x859b8/@0x86080/@0x86088 with native sizes', () => {
  assert.deepEqual({ ...RECORD_NAMES }, { at: 'at', ia: 'ia', sob: 'sob' });
  assert.equal(ITEM_SAVE_BYTES, 0x19);
  assert.equal(OPTION_SAVE_BYTES, 0x0c);
  assert.equal(PLAYTIME_CLAMP_MS, 0x15752618);
  assert.deepEqual(ITEM_SAVE_FIELDS.map((f) => [f.name, f.offset, f.width]), [['itemSlots', 0x00, 24], ['collSwitch', 0x18, 1]]);
  assert.deepEqual(OPTION_SAVE_FIELDS.map((f) => [f.name, f.offset, f.width]), [['options', 0x00, 7], ['endings', 0x07, 4], ['smsAgreeCount', 0x0B, 1]]);
  for (const f of [...ITEM_SAVE_FIELDS, ...OPTION_SAVE_FIELDS]) assert.match(f.cite, /@0x/);
});

/* ------------------------------------------------------------ round-trip ---- */

const bank = (width, salt) => Array.from({ length: width }, (_, i) => (i * 37 + salt * 11 + i * i) & 0xff);

function realisticState() {
  return {
    digitKey0: [3, 7, 1],
    analogKey0: [0, 9, 4, -1], // 0xff unset tail (contract.js answer store)
    mapId: 89,
    mapTitleIdx: 12,
    miniMapIdx: 5,
    heroChar: 2,
    teamIdx: 4,
    clearCount: 1,
    compPercent: 37,
    charBytes: bank(3, 1),
    keywordBytes: bank(42, 2),
    profileSwitchBytes: bank(23, 3),
    selectBytes: bank(11, 4),
    eventBytes: bank(51, 5),
    npcBytes: bank(251, 6),
    doorBytes: bank(63, 7),
    passCharBytes: bank(3, 8),
    situBytes: bank(5, 9),
    eachMapSituBytes: bank(7, 10),
    keywordAccessStatus: [0, 0, 0, 2],
    listUpCharBytes: bank(3, 12),
    showHero: 0x0281,
    timerRemainingMs: 0x11223344, // ~287 ms-mins of remaining chapter time
    playTimeMs: 345_678_900,
    rankTimeMs: 123_456_789,
    timerTickTime: -1,
    timerTickEvtNum: 44,
  };
}

test('encodeRunSave/decodeRunSave: byte-exact against the table + clean round-trip', () => {
  const s = realisticState();
  const b = encodeRunSave(s);
  assert.ok(b instanceof Uint8Array);
  assert.equal(b.length, RUN_SAVE_BYTES);
  // raw spot checks at the cited offsets
  assert.deepEqual([...b.slice(0x000, 0x003)], [3, 7, 1]);
  assert.deepEqual([...b.slice(0x003, 0x007)], [0, 9, 4, 0xff]); // -1 normalized to the native 0xff sentinel
  assert.equal(b[0x007], 89);
  assert.equal(b[0x008], 12);
  assert.equal(b[0x009], 5);
  assert.equal(b[0x00A], 2);
  assert.equal(b[0x00B], 4);
  assert.equal(b[0x00C], 1);
  assert.equal(b[0x00D], 37);
  assert.deepEqual([...b.slice(0x011, 0x011 + 42)], s.keywordBytes);
  assert.deepEqual([...b.slice(0x090, 0x090 + 251)], s.npcBytes);
  assert.deepEqual([...b.slice(0x18B, 0x18B + 63)], s.doorBytes);
  assert.deepEqual([...b.slice(0x1CA, 0x1CD)], s.passCharBytes);
  assert.deepEqual([...b.slice(0x1DD, 0x1E0)], s.listUpCharBytes);
  assert.deepEqual([...b.slice(0x1E0, 0x1E2)], [0x81, 0x02]); // u16 LE @0x41970
  assert.deepEqual([...b.slice(0x1E2, 0x1EA)], [0x44, 0x33, 0x22, 0x11, 0, 0, 0, 0]); // int64 LE @0x41980
  assert.equal(b[0x1FA], 0xff); // s8 -1 (strb @0x41a04)
  assert.equal(b[0x1FB], 44);   // strb @0x41a0c
  assert.equal(b[0x1FC], undefined);
  // round trip is a fixed point on bytes
  const d = decodeRunSave(b);
  assert.equal(d.timerTickTime, -1);
  assert.equal(d.showHero, 0x0281);
  assert.deepEqual(d.keywordAccessStatus, [0, 0, 0, 2]);
  assert.deepEqual(encodeRunSave(d), b);
  // banks come back full-width, so re-decoding the re-encode is stable
  assert.deepEqual(decodeRunSave(encodeRunSave(d)), d);
});

test('native write-side semantics: playtime clamp + clearCount===1 rank-time copy', () => {
  const s = { ...realisticState(), playTimeMs: 400_000_000, rankTimeMs: 7, clearCount: 1 };
  const b = encodeRunSave(s);
  const le = (off) => Number(b[off] | (b[off + 1] << 8) | (b[off + 2] << 16) | (b[off + 3] << 24));
  assert.equal(le(0x1EA), PLAYTIME_CLAMP_MS);          // @0x42ad0 clamp 359,999,000
  assert.equal(le(0x1F2), PLAYTIME_CLAMP_MS);           // @0x41a50 playTime copied into _lRankTime
  const d = decodeRunSave(b);
  assert.equal(d.playTimeMs, PLAYTIME_CLAMP_MS);
  assert.equal(d.rankTimeMs, PLAYTIME_CLAMP_MS);
  // clearCount !== 1 keeps the stored rank time
  const s2 = { ...s, clearCount: 0 };
  assert.equal(decodeRunSave(encodeRunSave(s2)).rankTimeMs, 7);
});

/* --------------------------------------------------------- applyLoad modes -- */

test('applyLoad(full=true) restores the ENTIRE record; full=false ONLY the 6 carry-over fields', () => {
  const record = encodeRunSave(realisticState());
  const live = {};
  for (const f of RUN_SAVE_FIELDS) {
    live[f.name] = f.kind === 'bytes' ? new Array(f.width).fill(0xa5) : f.kind === 'u8' ? 0x5a : 0x5a5a5a;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const untouched = applyLoad(clone(live), record, { full: false });
  const expected = decodeRunSave(record);
  for (const f of RUN_SAVE_FIELDS) {
    const changed = RESTART_CARRYOVER_FIELDS.includes(f.name);
    if (changed) {
      assert.deepEqual(untouched[f.name], expected[f.name], `restart must restore ${f.name} (@0x42798 body)`);
    } else {
      assert.deepEqual(untouched[f.name], live[f.name], `restart must NOT touch ${f.name}`);
    }
  }
  assert.deepEqual(
    [...RESTART_CARRYOVER_FIELDS],
    ['clearCount', 'compPercent', 'keywordBytes', 'profileSwitchBytes', 'listUpCharBytes', 'showHero'],
  );
  const restored = applyLoad(clone(live), record, { full: true });
  assert.deepEqual(Object.keys(restored).sort(), RUN_SAVE_FIELDS.map((f) => f.name).sort());
  // [round-2 item 7] The answer stores land in the LIVE convention: the
  // native .bss cell is the s8 0xFF "unset" (_iAnalogKey_0 @0x8d4bc
  // ff ff ff ff), which the port's live state (state2.js defaults,
  // minigames/contract.js "Unset = −1", LoadForMainMenu's install) spells -1
  // — a Continue used to install the raw byte 255 instead.
  const live8 = (f, v) => (f.allowMinusOne ? v.map((b) => (b === 0xff ? -1 : b)) : v);
  for (const f of RUN_SAVE_FIELDS) assert.deepEqual(restored[f.name], live8(f, expected[f.name]), `full restore must install ${f.name}`);
  assert.deepEqual(restored.analogKey0, [0, 9, 4, -1], 'the unset tail cell comes back as the live -1, never 255');
  // applyLoad into an empty state: full=false creates exactly the carry-over keys
  assert.deepEqual(Object.keys(applyLoad({}, record, { full: false })).sort(), [...RESTART_CARRYOVER_FIELDS].sort());
  assert.throws(() => applyLoad({}, record, {}), TypeError);
  assert.throws(() => applyLoad({}, record), TypeError);
});

/* ----------------------------------------------- checkpoint regression ----- */

test('regression: the eight fields the current JSON-clone checkpoint omits are table-pinned and survive the codec', () => {
  // The task groups them as eight: digit+analog lock arrays (2 names), timer
  // remaining (1), tick-alarm bytes (2), playtime (1), rank time (1),
  // compPercent (1), mapTitleIdx+miniMapIdx (2 names).
  assert.deepEqual(
    [...FIELDS_CURRENT_CHECKPOINT_OMITS],
    ['digitKey0', 'analogKey0', 'mapTitleIdx', 'miniMapIdx', 'compPercent',
      'timerRemainingMs', 'playTimeMs', 'rankTimeMs', 'timerTickTime', 'timerTickEvtNum'],
  );
  for (const name of FIELDS_CURRENT_CHECKPOINT_OMITS) {
    const f = RUN_SAVE_FIELD_BY_NAME[name];
    assert.ok(f, `${name} must stay in the 508-byte table — native persists it`);
    assert.match(f.cite, /@0x/);
    // distinctive per-field value survives encode -> decode -> applyLoad(full)
    const s = realisticState();
    if (name === 'digitKey0') s.digitKey0 = [9, 6, 1];
    if (name === 'analogKey0') s.analogKey0 = [1, 2, 3, 4];
    if (name === 'mapTitleIdx') s.mapTitleIdx = 0x77;
    if (name === 'miniMapIdx') s.miniMapIdx = 0x66;
    if (name === 'compPercent') s.compPercent = 0x55;
    if (name === 'timerRemainingMs') s.timerRemainingMs = 123_456_789;
    if (name === 'playTimeMs') s.playTimeMs = 234_567_890;
    if (name === 'rankTimeMs') s.rankTimeMs = 345_678_901;
    if (name === 'timerTickTime') s.timerTickTime = 12;
    if (name === 'timerTickEvtNum') s.timerTickEvtNum = 63;
    s.clearCount = 0; // keep rankTimeMs as-stored (clearCount===1 would copy playtime)
    const d = decodeRunSave(encodeRunSave(s));
    assert.deepEqual(d[name], s[name], `${name} must round-trip (offset 0x${f.offset.toString(16)})`);
    const state = applyLoad({}, encodeRunSave(s), { full: true });
    assert.deepEqual(state[name], s[name], `${name} must survive applyLoad(full)`);
  }
});

/* ---------------------------------------------------- "ia" / "sob" codecs --- */

test('item file "ia": 12 s16 slots + collSwitch, -1 empty tail, dense round-trip, 12-cap', () => {
  // [round-2 item 8] Live bag space IS native's zero-extended-u8 convention
  // (Item_insertItem @0x56eb4 `and r4,r4,#0xff` before the strh — vm-rop2
  // insertItemRoP2 stores the same u8): slot = type, high byte 0x00.
  const s = { itemSlots: [104, 3, 136, 44], collSwitch: 1 };
  const b = encodeItemSave(s);
  assert.equal(b.length, ITEM_SAVE_BYTES);
  assert.deepEqual([...b.slice(0, 2)], [104, 0]);
  assert.deepEqual([...b.slice(2, 4)], [3, 0]);
  assert.deepEqual([...b.slice(4, 6)], [0x88, 0x00]); // u8 136: 0x0088, NEVER 0xFF88
  assert.equal(b[5], 0x00, 'record high byte is 0x00 for EVERY item slot (native zero-extension)');
  for (let i = 8; i < 24; i += 2) assert.deepEqual([...b.slice(i, i + 2)], [0xff, 0xff]); // -1 marker
  assert.equal(b[0x18], 1);
  assert.deepEqual(decodeItemSave(b), s); // dense round-trip, u8 live space == record
  // Collection reward 130 SERIALISES as native 0x0082, and a native-written
  // 0x0082 DECODES as 130 (Item_setSaveData @0x57828 copies the record s16
  // verbatim into the u8-valued bag). A legacy (pre-round-2) s8 -126 still
  // folds to the same 0x0082 on the way out.
  const coll = encodeItemSave({ itemSlots: [130, 131, 132], collSwitch: 2 });
  assert.deepEqual([...coll.slice(0, 6)], [0x82, 0x00, 0x83, 0x00, 0x84, 0x00]);
  assert.deepEqual(decodeItemSave(coll), { itemSlots: [130, 131, 132], collSwitch: 2 });
  assert.deepEqual([...encodeItemSave({ itemSlots: [-126, -125, -124], collSwitch: 2 })], [...coll], 'legacy s8 folds & 0xff');
  // An EMPTY native bag is twelve 0xFFFF markers, NOT zero bytes (id 0 is a
  // legal item type), so the emptiness test goes through the encoder.
  assert.deepEqual(decodeItemSave(encodeItemSave({ itemSlots: [], collSwitch: 0 })), { itemSlots: [], collSwitch: 0 });
  assert.deepEqual([...encodeItemSave({ itemSlots: [] })].slice(0, 24), new Array(24).fill(0xff));
  assert.throws(() => encodeItemSave({ itemSlots: new Array(13).fill(1) }), RangeError);
  assert.throws(() => encodeItemSave({ itemSlots: [1, -1, 2] }), RangeError); // marker inside the dense list
  assert.throws(() => encodeItemSave({ itemSlots: [200] }), RangeError); // outside the 0..199 item domain (cmp #0xc7)
  assert.throws(() => encodeItemSave({ itemSlots: [-56] }), RangeError); // legacy s8 folding to 200
});

test('item "ia" 12-slot boundary: a FULL native bag serialises dense and comes back exact', () => {
  const full = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 136]; // last = native u8 136 (the live value since round 2)
  const b = encodeItemSave({ itemSlots: full, collSwitch: 0b111 });
  assert.equal(b.length, ITEM_SAVE_BYTES);
  for (let i = 0; i < 12; i += 1) assert.equal(b[i * 2 + 1], 0x00, `slot ${i} high byte (zero extension)`);
  assert.deepEqual([...b.slice(22, 24)], [136, 0]);
  assert.deepEqual(decodeItemSave(b), {
    itemSlots: full, collSwitch: 0b111,
  });
  assert.deepEqual(encodeItemSave(decodeItemSave(b)), b); // byte-exact both ways
  assert.throws(() => encodeItemSave({ itemSlots: new Array(13).fill(7) }), RangeError, '13th slot — Item_findBlankSlot @0x56e40 rejects index > 0xB');
});

test('item "ia" native-convention record with slots >= 128 decodes (the old s8-encoder rejected it)', () => {
  // A save written by native holding types 128..136 (the cond-11 operand span
  // goes to 136): each slot is 0x00TT. The old encoder REQUIRED s8 (|v| <= 127)
  // and threw on these; the codec must take them and re-emit them byte-exact.
  const native = new Uint8Array(ITEM_SAVE_BYTES);
  const types = [128, 130, 131, 132, 136, 199]; // ITEM_RECORD_MAX_TYPE boundary
  for (let i = 0; i < types.length; i += 1) {
    native[i * 2] = types[i];
    native[i * 2 + 1] = 0x00;
  }
  for (let i = types.length; i < 12; i += 1) { native[i * 2] = 0xff; native[i * 2 + 1] = 0xff; }
  native[0x18] = 7;
  assert.equal(ITEM_RECORD_MAX_TYPE, 199);
  const d = decodeItemSave(native);
  assert.deepEqual(d.itemSlots, [128, 130, 131, 132, 136, 199]); // live u8 space == the record (round-2 item 8)
  assert.deepEqual(d.collSwitch, 7);
  assert.deepEqual(encodeItemSave(d), native); // the record survives a full port round-trip
});

test('item "ia" FAILS CLOSED: non-native slot forms throw instead of yielding a quiet bag', () => {
  const mk = (words, coll = 0) => {
    const b = new Uint8Array(ITEM_SAVE_BYTES);
    words.forEach(([lo, hi], i) => { b[i * 2] = lo; b[i * 2 + 1] = hi; });
    b[0x18] = coll;
    return b;
  };
  assert.throws(() => decodeItemSave(mk([[0x82, 0xff]])), RangeError); // 0xFF82: the buggy s8-sign-extension form (and the only form native can never write)
  assert.throws(() => decodeItemSave(mk([[0x00, 0x80]])), RangeError); // 0x8000 — negative s16, not a type
  assert.throws(() => decodeItemSave(mk([[0xC8, 0x00]])), RangeError); // 200 > Item_insertItem-catalogue domain (guard cmp #0xc7)
  assert.throws(() => decodeItemSave(mk([[0xFF, 0x00]])), RangeError); // 255 > the 0..199 item domain
  assert.throws(() => decodeItemSave(mk([[0x00, 0x01]])), RangeError); // 0x0100 — an s16 no u8-masked insert can store
  assert.throws(() => decodeItemSave(new Uint8Array(ITEM_SAVE_BYTES - 1)), RangeError);
  assert.throws(() => decodeItemSave('nope'), TypeError);
  // applyItemLoad validates BEFORE touching the live state (fail closed).
  const live = { itemSlots: [1, 2], collSwitch: 0 };
  assert.throws(() => applyItemLoad(live, mk([[0x82, 0xff]]), { full: true }), RangeError);
  assert.deepEqual(live, { itemSlots: [1, 2], collSwitch: 0 }, 'a rejected record must leave the live bag untouched');
});

test('applyItemLoad(full=true): Continue = Item_setSaveData @0x57828 wholesale replace + collSwitch', () => {
  const saved = encodeItemSave({ itemSlots: [104, 26, 136], collSwitch: 3 }); // native 104,26,136
  const live = { itemSlots: [9, 9, 9], collSwitch: 0 };
  applyItemLoad(live, saved, { full: true });
  assert.deepEqual(live.itemSlots, [104, 26, 136]); // saved bag REPLACES the live bag (u8, round-2 item 8)
  assert.equal(live.collSwitch, 3); // _switchColl restored from byte 0x18
  // An empty saved bag continues EMPTY, not "whatever was live" (native strh loop covers all 12 slots).
  const empty = { itemSlots: [5], collSwitch: 9 };
  applyItemLoad(empty, encodeItemSave({ itemSlots: [], collSwitch: 0 }), { full: true });
  assert.deepEqual(empty.itemSlots, []);
  assert.equal(empty.collSwitch, 0);
  assert.throws(() => applyItemLoad({}, saved, {}), TypeError);
  assert.throws(() => applyItemLoad({}, saved), TypeError);
  assert.throws(() => applyItemLoad(null, saved, { full: true }), TypeError);
});

test('applyItemLoad(full=false): Restart = Item_removeAllExceptCollItem @0x57074 keeps EXACTLY {130,131,132}', () => {
  // The native keep-test is `(u16)(type - 0x82) <= 2` on the RAW slot short —
  // it keeps exactly types 130/131/132 (키워드/프로필/엔딩 열쇠) and drops
  // everything else. Restart does NOT restore the saved bag; it filters the
  // LIVE bag (GameData_initForRestart @0x4220c / LoadGame @0x42358) and still
  // carries _switchColl from byte 0x18 (@0x4236c).
  assert.deepEqual([COLL_ITEM_MIN, COLL_ITEM_MAX], [130, 132]);
  const savedRecord = encodeItemSave({ itemSlots: [104], collSwitch: 0b101 });
  const live = { itemSlots: [104, -126, 3, -125, 0, -124, 129, -123], collSwitch: 0 };
  //                             kept?  130✓      131✓       132✓  129✗  133✗ (u16 domain: 0xFF00-2 wraps)
  applyItemLoad(live, savedRecord, { full: false });
  assert.deepEqual(live.itemSlots, [-126, -125, -124], 'restart keeps EXACTLY keyword/profile/ending keys in native ORDER, drops the rest');
  assert.equal(live.collSwitch, 0b101, '_switchColl carries over');
  assert.ok(!live.itemSlots.includes(104) && !live.itemSlots.includes(3), 'ordinary items are dropped — the saved bag is NOT restored');
  // [round-2 item 8] The live bag's own u8 values (what native RAM holds).
  const liveU8 = { itemSlots: [104, 130, 3, 131, 0, 132, 129, 133], collSwitch: 0 };
  applyItemLoad(liveU8, savedRecord, { full: false });
  assert.deepEqual(liveU8.itemSlots, [130, 131, 132], 'u8 bag: the same exact keep set');
  // The full bag never leaks into a restart even when the saved record is rich.
  const bare = { itemSlots: [7], collSwitch: 0 };
  applyItemLoad(bare, encodeItemSave({ itemSlots: [104, 26], collSwitch: 0 }), { full: false });
  assert.deepEqual(bare.itemSlots, []);
  // A bag with nothing collectible empties out; a missing/!array live bag is safe.
  const none = { itemSlots: [1, 2, 3], collSwitch: 4 };
  applyItemLoad(none, encodeItemSave({ itemSlots: [], collSwitch: 4 }), { full: false });
  assert.deepEqual(none.itemSlots, []);
  const fresh = { collSwitch: 0 };
  applyItemLoad(fresh, encodeItemSave({ itemSlots: [-126], collSwitch: 1 }), { full: false });
  assert.deepEqual(fresh.itemSlots, [], 'no live bag => still no live bag (nothing is imported from the record)');
});

test('option file "sob": 7 options + 4-byte endings + sms byte; RoP1-shaped profile rejected', () => {
  const p = { options: [3, 1, 1, 4, 0, 1, 0], endings: [0b11111111, 0b11111111, 0b11111111, 0b0011], smsAgreeCount: 2 };
  const b = encodeOptionSave(p);
  assert.equal(b.length, OPTION_SAVE_BYTES);
  assert.deepEqual([...b.slice(0, 7)], p.options);
  assert.deepEqual([...b.slice(7, 11)], p.endings);
  assert.equal(b[11], 2);
  assert.deepEqual(decodeOptionSave(b), { options: p.options, endings: p.endings, smsAgreeCount: 2 });
  assert.throws(() => encodeOptionSave({ options: [1, 2, 3, 4, 5], endings: [0, 0, 0, 0] }), RangeError); // today's 5-option profile.js shape
  assert.throws(() => encodeOptionSave({ options: p.options, endings: [0, 0, 0] }), RangeError); // RoP1 3-byte bank
  const d = defaultOptionSave();
  assert.deepEqual(d.options, [3, 1, 1, 4, 0, 1, 0]);
  assert.deepEqual(defaultOptionSave(true).options, [1, 1, 1, 4, 0, 1, 0]);
  assert.deepEqual(decodeOptionSave(encodeOptionSave(d)), d);
});

/* ------------------------------------------------- do-not-persist list ----- */

test('RUN_SAVE_NOT_PERSISTED: names every over-covered container, disjoint from the record, each cited', () => {
  const listed = RUN_SAVE_NOT_PERSISTED.map((e) => e.field);
  assert.equal(new Set(listed).size, listed.length);
  const persisted = new Set(RUN_SAVE_FIELDS.map((f) => f.name));
  for (const e of RUN_SAVE_NOT_PERSISTED) {
    assert.ok(!persisted.has(e.field), `${e.field} is persisted — it must not appear in the rebuild list`);
    assert.match(e.cite, /@0x|not in|record/, `${e.field} needs the evidence cite`);
    assert.ok(['entry-chunk', 'loader', 'host', 'transient', 'not-in-format'].includes(e.rebuild), e.field);
  }
  for (const f of ['doors', 'zones', 'edgeMap', 'cursor', 'objShow', 'objPos', 'spriteMotions', 'objMotion',
    'blind', 'cover', 'flash', 'shake', 'screenAlpha', 'focus', 'titleCounter', 'flashlight',
    'mapInverted', 'bgInvertCount', 'bgImageId', 'npcSwitches']) {
    assert.ok(listed.includes(f), `${f} must be listed as rebuilt-from-entry-chunk, never restored`);
  }
  const objMotion = RUN_SAVE_NOT_PERSISTED.find((e) => e.field === 'objMotion');
  assert.equal(objMotion.rebuild, 'transient', 'objMotion is listed as transient (state.js:94)');
  assert.match(objMotion.cite, /GameData_SaveGame @0x41750/, 'objMotion cite anchors the native 508-byte record');
  assert.match(objMotion.cite, /_objMotionGen/, 'objMotion cite records that the session gen is never reset');
});

/* ------------------------------------------------------- fail-closed I/O --- */

test('decode rejects malformed records; banks are range-checked on encode', () => {
  assert.throws(() => decodeRunSave(new Uint8Array(507)), RangeError);
  assert.throws(() => decodeRunSave(new Uint8Array(509)), RangeError);
  assert.throws(() => decodeRunSave('nope'), TypeError);
  assert.throws(() => decodeRunSave([256, ...new Array(507).fill(0)]), RangeError);
  assert.throws(() => encodeRunSave({ eventBytes: new Array(52).fill(0) }), RangeError); // wider than record+0x5d
  assert.throws(() => encodeRunSave({ heroChar: 300 }), RangeError);
  assert.throws(() => encodeRunSave({ timerRemainingMs: 1.5 }), TypeError);
  // omitted scalars/banks memset to 0 exactly like the native memset(r5,0,0x1fc)
  assert.deepEqual(encodeRunSave({}), new Uint8Array(RUN_SAVE_BYTES));
});
});

// --- tests/rop2-scenario.test.js ---
await __suiteDescribe("rop2-scenario", async () => {
/** GAME-PACK 2 (RoP2) scenario + 78-opcode geometry parity.
 *
 * Proves the pack-scoped RoP2 layer WITHOUT touching game 1:
 *  - the 78-opcode width table walks RoP2's OWN function corpus to exact EOF
 *    on the ONE global table: 2595/2595, SCR_M_90 func#53 included ([vm-parity]
 *    op33 is always `mov r2,#4` @0x3ae48 — the old per-chunk 1-byte op33
 *    exemption mis-decoded that chunk and is gone), through the native
 *    doInterpreteScript byte model (`decodeRoP2FunctionBytes`);
 *  - the scenario join maps the 47 `mf` room cores and 156 `ms` scene banks,
 *    wiring each scene to its `header.scene` room.
 * Reads the staged served pack when present, else the analysed corpus; skips
 * when neither is available (same convention as tests/corpus.test.js).
 */


const primary = fileURLToPath(new URL('../public/assets2/maps.json', __TESTS_URL));
const fallback = fileURLToPath(new URL('../.analysis/rop2/assets/maps.json', __TESTS_URL));
const corpusFile = [primary, fallback].find((path) => fs.existsSync(path));

function loadCorpus() {
  if (!corpusFile) return null;
  return JSON.parse(fs.readFileSync(corpusFile, 'utf8'));
}

test('rop2 opcode geometry: 78-opcode function table + reindexed condition widths', () => {
  assert.equal(FUNCTION_OPCODE_MAX_ROP2, 77);
  assert.equal(FUNCTION_WIDTHS_ROP2.length, 78);
  assert.ok(FUNCTION_WIDTHS_ROP2.every((w) => Number.isInteger(w) && w >= 0));
  assert.equal(CONDITION_WIDTHS_ROP2.length, 16);
  const g = normalizeGeometry(ROP2_GEOMETRY);
  assert.equal(g.functionOpcodeMax, 77);
  assert.equal(g.conditionCodeMax, 15);
});

test('rop2 scenario: joins the 47 rooms and 156 scenes through header.scene', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(json);
  assert.equal(scenario.byRoom.size, 47);
  assert.equal(scenario.byScene.size, 156);
  assert.equal(scenario.firstSceneId, 0);
  // First room: mf/FILE_M_00, the restaurant.
  const first = scenario.byScene.get(0);
  assert.equal(first.roomId, 0);
  assert.equal(first.sceneId, 0);
  assert.equal(first.header.scene, 0);
  assert.equal(first.name, '오래된식당');
  assert.ok(Number.isInteger(first.imageId));
  // Every scene links an existing room and carries its own script banks.
  for (const [id, sc] of scenario.byScene) {
    assert.ok(scenario.byRoom.has(sc.roomId), `scene ${id} room ${sc.roomId} exists`);
    assert.ok(Array.isArray(sc.functions?.chunks), `scene ${id} has function chunks`);
    assert.ok(Array.isArray(sc.conditions?.chunks), `scene ${id} has condition chunks`);
  }
});

test('rop2 scenario: the 78-opcode walk reaches exact EOF on 2595/2595 chunks on the ONE table (no exemption)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(json);
  let total = 0;
  let exact = 0;
  const failures = [];
  for (const id of scenario.byScene.keys()) {
    const walk = walkSceneFunctions(scenario, id);
    total += walk.total;
    exact += walk.exact;
    for (const f of walk.failures) failures.push({ sceneId: id, ...f });
  }
  assert.equal(total, 2595, 'corpus function chunk count');
  // [vm-parity] The old "opcode-135 death at byte 75" of SCR_M_90 func#53 was
  // the width-3 op55 mis-alignment; with op55 = 2 the GLOBAL table walks it
  // to exact EOF (op33[3,14,1,0] @34, op43[4,134] @41, op15[19] @118, op24
  // @120) — the per-chunk op33 exemption is empty now.
  assert.deepEqual(FUNCTION_WIDTH_VARIANTS_ROP2, {}, 'no per-chunk width exemption (native has none)');
  assert.equal(exact, 2595, 'full-corpus exact-EOF walk on the one global table');
  assert.equal(failures.length, 0, 'no walk failures remain');
  // The native byte model never fails on an out-of-table opcode (they are the
  // zero-width default arm), so "exact" must also mean: every corpus opcode
  // is a real 0..77 case — no default-arm byte and no `ff` marker anywhere.
  let outOfTable = 0;
  for (const sc of scenario.byScene.values()) {
    for (const c of sc.functions.chunks) {
      for (const ins of decodeRoP2Function(c.hex, { mapId: sc.sceneId, chunkId: c.id })) {
        if (ins.opcode > FUNCTION_OPCODE_MAX_ROP2) outOfTable += 1;
      }
    }
  }
  assert.equal(outOfTable, 0, 'every corpus opcode is one of the 78 native cases');
  const c53 = scenario.byScene.get(90).functions.chunks.find((c) => c.id === 53);
  const ins53 = decodeRoP2Function(c53.hex, { mapId: 90, chunkId: 53 });
  const at = (off) => ins53.find((i) => i.offset === off);
  assert.deepEqual([at(34).opcode, [...at(34).operands]], [33, [3, 14, 1, 0]], '90:53 op33 reads its 4 native bytes');
  assert.deepEqual([at(41).opcode, [...at(41).operands]], [43, [4, 134]], '90:53 keeps dialogue 134');
  assert.equal(ins53.some((i) => i.opcode === 14 || i.opcode === 6 || i.opcode === 1), false,
    '90:53 invents no op14/op6/op1 from operand bytes');
});

test('rop2 scenario: record-name helpers and the native out-of-table opcode byte model', () => {
  assert.equal(backgroundName(3), 'mt/IMG_M_03');
  assert.equal(objectImageName(11), 'ino/IMG_NO_11');
  assert.equal(spriteName(0), 'sno/SPR_NO_00');
  // [vm-parity] EventMgr_onFunctions @0x3e9e4 `cmp r0,#0x4d; addls pc` sends
  // every opcode above 77 to the default arm @0x3e9ec (`b #0x3eb4c`), which
  // reads NO operand: op135 decodes as a zero-width instruction and the next
  // byte is the next opcode (the VM executes the arm; it is never skipped
  // silently and never a decode stop).
  const unknown = decodeRoP2Function('870a05', { mapId: 1, chunkId: 1 });
  assert.deepEqual(unknown.map((i) => [i.opcode, [...i.operands]]), [[135, []], [10, [5]]]);
  // doInterpreteScript @0x3f15c-0x3f18c: 0xff reads TWO more bytes — one
  // 3-byte `ff xx yy` instruction whatever follows.
  const marker = decodeRoP2Function('ff01000a02', { mapId: 1, chunkId: 1 });
  assert.deepEqual(marker.map((i) => [i.opcode, [...i.operands]]), [[0xff, [1, 0]], [10, [2]]]);
  // Truncation still fails closed (the port never over-reads).
  assert.throws(() => decodeRoP2Function('ff01', { mapId: 1, chunkId: 1 }), (e) => e instanceof ScriptDecodeError);
  assert.throws(() => decodeRoP2Function('0a', { mapId: 1, chunkId: 1 }), (e) => e instanceof ScriptDecodeError);
});

test('rop2 scenario: malformed join fails loud, never silently boots another room', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const bad = structuredClone(json);
  bad.scenes[0].header.scene = 999;
  assert.throws(() => loadRoP2Scenario(bad), /unknown room/);
  assert.throws(() => loadRoP2Scenario({ format: 'nope' }), /unexpected maps.json/);
});
});

// --- tests/rop2-scene-loading-key-gate.test.js ---
await __suiteDescribe("rop2-scene-loading-key-gate", async () => {
/** S21-25 — keyboard input is dropped while the loaded scene has no paint.
 *
 * NATIVE LoadFrame_SetElementFunc @0x5b53c installs the loader's process and
 * render callbacks plus MainFrame_NullKey @0x5b888 for BOTH key press and
 * release (MainFrame_ElementAt @0x5b578). GameFrame_changeLoadRes @0x44c2c
 * calls Map_loadMap @0x60f60 synchronously — Map_loadMapImage @0x5dcf4 /
 * GM_LoadImage complete before the entry event can receive a key. The touch
 * path and VM ticks already honour the port's P2HL-1 loading gate; the
 * keyboard handler lacked it, so '#' executed the queued entry event while
 * the first room paint was still pending.
 *
 * The test drives the production host keydown router (input-router.js) with
 * the loading gate live.
 */

function runKey(eventKey, pending) {
  const rec = { prevented: 0, stopped: 0, skipArmed: 0, tapped: [], deferred: [] };
  const c = {
    gate: { isCurrent: () => true },
    token: 's21',
    rop2InputLive: () => true,
    state: createRop2HostState(),
    canvas: { dataset: new Proxy({}, { set(obj, key, value) { rec.tapped.push([key, value]); obj[key] = value; return true; } }) },
    rop2: {
      isScenePaintPending: () => pending,
      session: { wait: 'screenFx', snapshot: () => ({ error: null, wait: 'screenFx', queue: [], skipping: false }) },
    },
    rop2DeferInput: (entry) => { rec.deferred.push(entry); },
    rop2MovieSkipArm: () => { rec.skipArmed += 1; return Promise.resolve('start-skip'); },
    rop2GameFrameOwnsKeys: () => false,
    rop2DialogueInputBlocked: () => false,
  };
  c.state.session.gameStarted = true;
  c.state.session.host = { audio: { noteGesture() {}, handle() {} } };
  c.state.menu.active = { isOpen: () => false };
  const event = {
    key: eventKey,
    target: null,
    preventDefault: () => { rec.prevented += 1; },
    stopPropagation: () => { rec.stopped += 1; },
  };
  handleRop2Keydown(c, event);
  return rec;
}

test('S21-25/S05-09 # is deferred while the scene paint is pending', () => {
  const rec = runKey('#', true);
  assert.equal(rec.skipArmed, 0, 'EventMgr_KeyPressed never runs under the loader owner');
  assert.equal(rec.prevented, 1);
  assert.equal(rec.stopped, 1);
  assert.equal(rec.deferred.length, 1, 'the press waits in the GL-style queue');
  assert.equal(rec.deferred[0].kind, 'key');
  assert.deepEqual(rec.tapped.at(-1), ['rop2SoftkeyTap', 'key:#:defer-loading']);
});

test('S21-25 # still reaches the event skip once the paint completed', () => {
  const rec = runKey('#', false);
  assert.equal(rec.skipArmed, 1, 'the normal event skip path is unchanged');
});
});

// --- tests/rop2-secondary-geometry.test.js ---
await __suiteDescribe("rop2-secondary-geometry", async () => {
/** RoP2 render-pack SECONDARY geometry contract (options / system / save /
 *  help / quit surfaces): every row, anchor, hit zone, default and art
 *  binding pinned to a cited native address in
 *  assets/guest/libroomofprey2.arm32 (spec .analysis/rop2/spec-port/
 *  options-secondary.md). Art sizes are checked against NUMERIC manifest
 *  dimensions only (public/assets2/manifest.json) — rasters are NEVER
 *  opened. Includes ABSENCE assertions for the policy-excluded network row
 *  (row 7 draws no widget, no arrows, navigates nowhere) and the two
 *  EXCLUDED title rows, plus the alpha-PERCENT regression guard (step 23a).
 *  Pure node:test — no browser, no canvas. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const content = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));

function bank(name) {
  const record = manifest.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => manifest.images.find((i) => i.id === id));
}
function texts(bankName) {
  const b = content.textBanks[bankName];
  return b.entries ?? b;
}

// 8 row labels t/T_SYS[2..9] + the ON/OFF/기본/단어 widget strings, straight
// from the shipped catalog (bank 0 = t/T_SYS, OptMenu_Render 0x49110 label
// loop Text_getText(0, 2+row)).
const OPT_LABELS = texts('t/T_SYS').slice(2, 10);
const VALUE_STRINGS = {
  on: texts('t/T_SYS')[10], off: texts('t/T_SYS')[11],
  basic: texts('t/T_SYS')[12], word: texts('t/T_SYS')[13],
};
const CMENU_BANK = { CMENU: Array.from({ length: 25 }, (_, i) => {
  const size = ROP2_SECONDARY_ART_SIZES.CMENU[i];
  return size ? { width: size[0], height: size[1] } : { width: 1, height: 1 };
}) };

/* ------------------------------------------------------------ leaf table -- */

test('GameMenu_select 0x47438 leaf table: six LEAF ids, opt=4 sys=5 (jump table at PC+8 = 0x4744c, NOT 0x47448)', () => {
  assert.deepEqual([...ROP2_LEAF_TABS], ['item', 'char', 'keyword', 'map', 'opt', 'sys']);
  assert.equal(ROP2_OPT_TAB, 4); // 0x47460 -> 0x474bc OptMenu_OnMsgOpen(1,0)
  assert.equal(ROP2_SYS_TAB, 5); // 0x47464 -> 0x47468 SysMenu_OnMsgOpen(1)
  assert.deepEqual({ ...ROP2_LEAF_SURFACE_BY_TAB }, {
    0: 'item-menu', 1: 'char-menu', 2: 'keyword-menu', 3: 'minimap', 4: 'opt-menu', 5: 'sys-menu',
  });
  // Two INDEPENDENT native proofs of the numbering (not just the jump table):
  // each leaf ignores a tap on its OWN tab — OptMenu cmp r6,#4 @0x47520,
  // SysMenu cmp r0,#5 @0x49ae0.
  assert.deepEqual({ ...ROP2_SELF_TAB }, { 'opt-menu': 4, 'sys-menu': 5 });
  assert.deepEqual(leafTabOutcome(4, 4), { action: 'consume-self' });
  assert.deepEqual(leafTabOutcome(5, 4), { action: 'switch-tab', tab: 5 });
  assert.deepEqual(leafTabOutcome(-1, 4), { action: 'none' });
});

test('leaf tab hit zones (41+27i, 0, 23, 24) — selectUpSel 0x47110, inclusive edges', () => {
  assert.equal(secondaryLeafTabAt(41, 0), 0);      // left/top corner inclusive
  assert.equal(secondaryLeafTabAt(64, 24), 0);     // right/bottom corner inclusive (41+23, 0+24)
  assert.equal(secondaryLeafTabAt(68, 0), 1);      // 41+27
  assert.equal(secondaryLeafTabAt(41 + 27 * 5 + 23, 24), 5); // last tab far corner
  assert.equal(secondaryLeafTabAt(65, 0), -1);     // inter-zone gap
  assert.equal(secondaryLeafTabAt(41, 25), -1);    // below the strip
});

/* ------------------------------------------------------------- OptMenu --- */

test('OptMenu rows: 8 rows at y = 134 + 20r (CY-0x42 @0x491d4, step 0x14 @0x49354)', () => {
  assert.equal(ROP2_OPTMENU.rows, 8); // _optMenu[1] = 8
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(rop2OptRowY), [134, 154, 174, 194, 214, 234, 254, 274]);
  assert.throws(() => rop2OptRowY(8), RangeError);
  assert.throws(() => rop2OptRowY(-1), RangeError);
});

test('OptMenu sel-rect + label + value anchors (0x49140 CX-0x22 = 86 is an X; 0x491d4 CY-0x42 = 134 is the Y)', () => {
  assert.equal(ROP2_OPTMENU.y0, 200 - 0x42);
  assert.deepEqual({ ...ROP2_OPTMENU.rect }, {
    x: 120, wSelected: 0x9a, wUnselected: 0x8c, h: 0x10, anchor: 0x11, colors: ROP2_SEL_RECT_COLORS,
  });
  assert.equal(ROP2_OPTMENU.label.x, 120 - 0x22); // 86 — the spec prose "=98" is a hex/arithmetic slip; 0x49140 literal is #0x22
  assert.equal(ROP2_OPTMENU.label.xRow7, 120);    // row 7 label centres at CX
  assert.equal(ROP2_OPTMENU.value.x, 120 + 0x1d); // 149 — 0x4915c
  assert.equal(ROP2_OPTMENU.arrows.left.child, 0x17); // 23 — 0x493e0
  assert.equal(ROP2_OPTMENU.arrows.right.child, 0x18); // 24 — 0x49408
  assert.deepEqual({ ...ROP2_OPTMENU.arrows.left }, { child: 0x17, x: 122, dy: 5, w: 5, h: 7, anchor: 0x11 }); // (CX+2, rowY+5) 0x49160
  assert.deepEqual({ ...ROP2_OPTMENU.arrows.right }, { child: 0x18, x: 173, dy: 5, w: 5, h: 7, anchor: 0x11 }); // (CX+0x35, rowY+5) 0x49138
});

test('OptMenu labels/widget bindings per row (t/T_SYS 2..9; ON 10 / OFF 11 @0x4949c-0x494a0; 기본 12 / 단어 13 @0x492e8-0x492ec)', () => {
  assert.deepEqual(OPT_LABELS, ['사운드', '배경음', '효과음', '속도', '맵효과', '진동', '텍스트', '게임데이터관리']);
  assert.deepEqual([...ROP2_OPTMENU.label.ids], [2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual({ ...ROP2_OPTMENU.widgetIds }, { on: 10, off: 11, basic: 12, word: 13 });
  assert.equal(rop2OptValueText(0, 0, VALUE_STRINGS), 'OFF');
  assert.equal(rop2OptValueText(0, 1, VALUE_STRINGS), 'ON'); // non-zero renders ON
  assert.equal(rop2OptValueText(4, 0, VALUE_STRINGS), 'OFF');
  assert.equal(rop2OptValueText(6, 0, VALUE_STRINGS), '기본');
  assert.equal(rop2OptValueText(6, 1, VALUE_STRINGS), '단어');
  assert.equal(rop2OptValueText(3, 4, VALUE_STRINGS), null);  // row 3 is the level bar
  assert.equal(rop2OptValueText(7, 0, VALUE_STRINGS), null);  // row 7 has NO widget
  assert.throws(() => rop2OptValueText(1, 1, {}), /t\/T_SYS\[10\]/); // malformed binding THROWS
});

test('OptMenu plan: draw order, row-7 label at CX with NO widget, arrows ONLY on the selected non-7 row', () => {
  const ops = describeRoP2OptMenuDraw({ sel: 3, values: [1, 1, 1, 4, 0, 1, 0, 0], labels: OPT_LABELS, valueStrings: VALUE_STRINGS });
  assert.equal(ops.draws[0].kind, 'menu-backdrop');            // GameMenu_drawBack @0x47fd4
  assert.equal(ops.draws[1].kind, 'leaf-head');                // drawSubMenuTitle @0x46e28
  assert.equal(ops.draws[2].kind, 'leaf-strip');               // in-game drawUpSel @0x47de0
  assert.equal(ops.draws[ops.draws.length - 1].kind, 'cancel-band'); // GameMenu_drawCancel @0x4738c
  // exactly two arrows (23 + 24) and they ride row 3 (y 194): 0x49160 -> 122, 0x49138 -> 173, 0x493e0/0x49408 anchor 0x11, y rowY+5
  const images = ops.draws.filter((d) => d.kind === 'image');
  assert.equal(images.length, 2);
  assert.deepEqual(images.map((d) => [d.child, d.x, d.y, d.anchor]), [[0x17, 122, 199, 0x11], [0x18, 173, 199, 0x11]]);
  // row 0 label centred at 86, row 7 at 120; the bar row 3 has rect segments, not text, at 149
  const row0 = ops.draws.find((d) => d.kind === 'text' && d.y === 138);
  assert.equal(row0.x, 86);
  const row7 = ops.draws.filter((d) => d.kind === 'text' && d.y === 278);
  assert.equal(row7.length, 1);
  assert.equal(row7[0].x, 120);
  assert.equal(row7[0].text, '게임데이터관리');
  // EXCLUDED row 7 must NOT be drawn with a widget or arrows, and no op may route to the network surface:
  assert.equal(ops.draws.filter((d) => d.kind === 'image').some((d) => d.y === 279), false);
  assert.equal(JSON.stringify(ops).toLowerCase().includes('net'), false);
  assert.equal(ops.draws.filter((d) => d.kind === 'sel-rect').length, 8);
});

test('OptMenu plan with the cursor on row 7 draws NO arrows anywhere (0x493e0 gate skips row 7)', () => {
  const ops = describeRoP2OptMenuDraw({ sel: 7, values: [1, 1, 1, 4, 0, 1, 0, 0], labels: OPT_LABELS, valueStrings: VALUE_STRINGS });
  assert.equal(ops.draws.filter((d) => d.kind === 'image').length, 0);
});

test('OptMenu hit zones with the selected/unselected width switch (0x475cc/0x475d0: x 43|50, w 154|140, h 16, inclusive)', () => {
  assert.deepEqual([optMenuRowAt(43, 134, 0), optMenuRowAt(196, 150, 0)], [0, 0]); // selected row 0 corners (43..197, 134..150)
  assert.deepEqual([optMenuRowAt(50, 154, 0), optMenuRowAt(189, 170, 0)], [1, 1]); // unselected row 1 (50..190, 154..170)
  assert.equal(optMenuRowAt(42, 134, 0), -1);   // just outside the selected left edge
  assert.equal(optMenuRowAt(49, 154, 0), -1);   // just outside the unselected left edge
});

test('OptMenu tap verdicts (0x4761c strbne / 0x47624 rows 0&3 arrows / 0x47638 mvn r0,#3 / 0x4768c row 7 inert)', () => {
  assert.deepEqual(optMenuTapOutcome(50, 154, 0), { row: 1, action: 'move-cursor' }); // non-cursor row: cursor only
  assert.deepEqual(optMenuTapOutcome(109, 134, 0), { row: 0, action: 'cycle-left' });  // LEFT zone (109,134,25,16)
  assert.deepEqual(optMenuTapOutcome(155, 134, 0), { row: 0, action: 'cycle-right' }); // RIGHT zone (155,134,25,16)
  // The cited zones (EXACT VALUES of the spec, verified against the raw words
  // at 0x47650-0x4767c: sub r2,r2,#0xb / mov ip,#0x19 / h 0x10) are inclusive,
  // so the zone edges are: LEFT [109,134], RIGHT [155,180], gap [135,154].
  assert.deepEqual(optMenuTapOutcome(134, 134, 0), { row: 0, action: 'cycle-left' });
  assert.deepEqual(optMenuTapOutcome(135, 134, 0), { row: 0, action: 'none-on-arrow-gap' });
  assert.deepEqual(optMenuTapOutcome(180, 194, 3), { row: 3, action: 'cycle-right' }); // row 3 right zone far edge (155..180)
  assert.deepEqual(optMenuTapOutcome(60, 154, 1), { row: 1, action: 'cycle-right' }); // any in-row tap on cursor row -> -4
  assert.deepEqual(optMenuTapOutcome(120, 274, 7), { row: 7, action: 'net-manage' }); // row 7 opens NetMenu state 4 (@0x47690/@0x476a8/@0x476ac)
  assert.deepEqual(optMenuTapOutcome(120, 300, 0), { row: -1, action: 'none' });      // below the last row
  assert.equal(optMenuArrowAt(130, 134, 6), 'none'); // rows outside {0,3} never test arrows
});

test('OptMenu keys (OptMenu_KeyPressed 0x47804 table @0x47824)', () => {
  assert.deepEqual(optMenuKeyVerdict(-16, 0), { action: 'clr' });
  assert.deepEqual(optMenuKeyVerdict(-5, 0), { action: 'noop' });
  assert.deepEqual(optMenuKeyVerdict(0x35, 7), { action: 'net-manage' }); // OK on row 7 opens NetMenu state 4 (@0x47a28..0x47a4c)
  assert.deepEqual(optMenuKeyVerdict(-3, 3), { action: 'cycle', direction: 'left' });
  assert.deepEqual(optMenuKeyVerdict(0x34, 3), { action: 'cycle', direction: 'left' });   // '4' is LEFT @0x4697c
  assert.deepEqual(optMenuKeyVerdict(-4, 7), { action: 'noop' });                          // @0x47a28 return on row 7
  assert.deepEqual(optMenuKeyVerdict(-1, 2), { action: 'cursor', stopSound: true });       // UP — SM_StopSound + keyUpDown
  assert.deepEqual(optMenuKeyVerdict(-4, 2), { action: 'cycle', direction: 'right' });     // RIGHT @0x47638 mvn r0,#3
  assert.deepEqual(optMenuKeyVerdict(0x31, 2, true), { action: 'tab', key: 0x31 });        // '1' in game
  assert.deepEqual(optMenuKeyVerdict(0x31, 2, false), { action: 'ignore' });               // title-side: no GameMenu to cycle
  assert.deepEqual(optMenuKeyVerdict(999, 2), { action: 'ignore' });
});

test('OptMenu cursor wrap over 8 rows (MenuFrame_keyUpDown 0x616e0 -> shiftRow 0x615d0, cols=1)', () => {
  assert.equal(secondaryCursorShift(0, -1, 8), 7); // UP from 0 wraps to the last row
  assert.equal(secondaryCursorShift(7, -2, 8), 0); // DOWN from 7 wraps to 0
  assert.equal(secondaryCursorShift(3, 0x32, 8), 2);
  assert.equal(secondaryCursorShift(3, 0x38, 8), 4);
});

/* ------------------------------------------------------------- level bar -- */

test('속도 bar segments at x=149: 7 rects [[132,y+1,1,5],[133,y,5,7],[139..],[146..],[153..],[160,5,7],[165,y+1,1,5]], filled = value+1 (mode 0, OptMenu_drawLevel 0x46b5c)', () => {
  const y = 199; // row 3 (194) + 5
  const segs = rop2LevelSegments({ x: 149, y, value: 4, hilite: true });
  assert.deepEqual(segs.map((s) => [s.x, s.y, s.w, s.h]), [
    [132, y + 1, 1, 5], [133, y, 5, 7], [139, y, 6, 7], [146, y, 6, 7], [153, y, 6, 7], [160, y, 5, 7], [165, y + 1, 1, 5],
  ]);
  const SEG_OF = [0, 0, 1, 2, 3, 4, 4]; // rect -> segment (caps share seg 0 / seg 4)
  const filledSegments = (list) => new Set(list.map((s) => s.filled).map((f, i) => (f ? SEG_OF[i] : -1)).filter((i) => i >= 0)).size;
  assert.equal(segs.filter((s) => s.filled).length, 7);          // value 4 -> every rect white
  assert.equal(filledSegments(segs), 5);                          // filled SEGMENTS = value + 1
  assert.equal(segs.filter((s) => s.color === '#ffffff').length, 7);
  const v2 = rop2LevelSegments({ x: 149, y, value: 2, hilite: true });
  assert.equal(filledSegments(v2), 3);                            // 2+1 segments
  assert.equal(v2.filter((s) => s.filled).length, 4);             // seg0 caps(2) + seg1 + seg2
  assert.deepEqual(v2.filter((s) => !s.filled).map((s) => s.color), ['#646464', '#646464', '#646464']); // hilite empty 0x646464 @0x46bfc (seg3 + both seg4 rects)
  const plain = rop2LevelSegments({ x: 149, y, value: 0, hilite: false });
  assert.deepEqual([...new Set(plain.filter((s) => s.filled).map((s) => s.color))], ['#9c9c9c']); // 0x46cec
  assert.deepEqual([...new Set(plain.filter((s) => !s.filled).map((s) => s.color))], ['#464646']); // 0x46c8c
  assert.throws(() => rop2LevelSegments({ x: 149, y, value: 5 }), RangeError); // _iOptionSpeed has 5 entries
});

/* -------------------------------------------------------------- SysMenu -- */

test('SysMenu: 4 rows at 170+20r, labels T_GM 14..17, select table 0x49990 -> resume/save/help/quit', () => {
  assert.deepEqual([0, 1, 2, 3].map((r) => ROP2_SYSMENU.y0 + ROP2_SYSMENU.step * r), [170, 190, 210, 230]); // 200-0x1e=170 — the spec prose =182 is a hex slip; 0x49c00 ldrh CY + 0x49c28 sub #0x1e are the evidence
  assert.equal(ROP2_SYSMENU.y0, 200 - 0x1e); // 0x49c28
  assert.equal(ROP2_SYSMENU.label.bank, 't/T_GM');
  assert.equal(ROP2_SYSMENU.label.idBase, 0xe); // 0x49c3c mov r8,#0xe
  const labels = [14, 15, 16, 17].map((id) => texts('t/T_GM')[id]);
  assert.deepEqual(labels, ['게임복귀', '저장하기', '도움말', '게임종료']);
  assert.equal(ROP2_SYSMENU.label.idBase, 0xe); // 0x49c3c
  assert.deepEqual([...ROP2_SYSMENU.select], ['resume', 'save', 'help', 'quit']);
  assert.equal(sysMenuSelectAction(4), null); // default 0x499a4 returns
  assert.deepEqual([sysMenuRowAt(43, 170, 0), sysMenuRowAt(50, 190, 0)], [0, 1]); // same 0x4d/0x46 rule
  assert.deepEqual(sysMenuTapOutcome(120, 170, 1), { row: 0, action: 'move-cursor' });
  assert.deepEqual(sysMenuTapOutcome(120, 190, 1), { row: 1, action: 'activate' }); // SelectTouchMenuList 0x61bfc same row -> -5
  const ops = describeRoP2SysMenuDraw({ sel: 2, labels });
  assert.equal(ops.draws.filter((d) => d.kind === 'sel-rect').length, 4);
  assert.equal(ops.draws[ops.draws.length - 1].kind, 'cancel-band');
});

test('two-phase save (select 0x46148-family / ProcessSave 0x46514 / gate 0x49a28): 저장중 shows one frame BEFORE the save runs', () => {
  const open = saveFlowSelect(0);
  assert.equal(open.step, 3);
  assert.equal(open.popup.id, 14); // T_SYS[14] 저장중
  assert.equal(open.popup.width, 0x50);
  assert.equal(texts('t/T_SYS')[14], '저장중');
  assert.deepEqual(saveFlowTick(3), { step: 2, effect: null, popup: null }); // pending -> saving: NO save this tick
  const done = saveFlowTick(2);
  assert.equal(done.effect, 'save');
  assert.equal(done.popup.id, 15); // 저장완료
  assert.equal(texts('t/T_SYS')[15], '저장완료');
  const col = saveFlowSelect(0, true);
  assert.equal(col.popup.id, 18); // 콜렉션 저장중
  assert.equal(texts('t/T_SYS')[18], '콜렉션 저장중');
  assert.equal(saveFlowTick(2, true).popup.id, 19); // 콜렉션 저장완료
  assert.equal(texts('t/T_SYS')[19], '콜렉션 저장완료');
  // while step > 1 EVERY key/tap is swallowed; step 1 swallows and acks; step 0 passes:
  assert.deepEqual(saveFlowGate(3), { swallow: true, ack: false });
  assert.deepEqual(saveFlowGate(2), { swallow: true, ack: false });
  assert.deepEqual(saveFlowGate(1), { swallow: true, ack: true });
  assert.deepEqual(saveFlowGate(0), { swallow: false, ack: false });
  assert.equal(saveFlowSelect(3).ignored, true);
  assert.deepEqual(saveFlowSelect(1), { step: 0, closePopup: true }); // 완료 popup tap closes + returns to idle
});

test('save popup overlay geometry (0,177,240,40) style 1 alpha 80%, text (120,194) #ffffff; QuikSave reuses it and taps = OK', () => {
  assert.deepEqual({ ...ROP2_SAVE_POPUP.frame }, { x: 0, y: 177, w: 240, h: 40, style: 1, alphaPct: 80 });
  assert.deepEqual({ ...ROP2_SAVE_POPUP.text }, { x: 120, y: 194, color: '#ffffff', mode: 'center' });
  const sys = describeRoP2SysMenuDraw({ sel: 1, labels: ['게임복귀', '저장하기', '도움말', '게임종료'], saveStep: 3, saveText: '저장중' });
  const frame = sys.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual({ x: frame.x, y: frame.y, w: frame.w, h: frame.h }, { x: 0, y: 177, w: 240, h: 40 });
  assert.ok(sys.draws.some((d) => d.kind === 'text' && d.text === '저장중' && d.x === 120 && d.y === 194));
  const q0 = describeRoP2QuikSaveDraw({ text: '저장완료', quickSaveState: 0 });
  assert.equal(q0.draws[0].layer, 'game');   // 0x465e4: GameFrame_Render underlay
  assert.equal(describeRoP2QuikSaveDraw({ text: 'x', quickSaveState: 1 }).draws[0].layer, 'event');
  assert.deepEqual(quikSaveKeyOutcome(1, 0), { closePopup: true, resume: 'game' });
  assert.deepEqual(quikSaveKeyOutcome(1, 1), { closePopup: true, resume: 'event' }); // _eventManager[0x45c] = 4
  assert.equal(quikSaveKeyOutcome(3, 0), null); // nothing acts before the 완료 popup
});

test('generic 1-line OK popup: setFramePopupList 0x613ac — h = 11+4+4 = 19, y = 190, x = (240-w)/2', () => {
  assert.deepEqual({ ...rop2PopupMsgFrame(80) }, { x: 80, y: 190, w: 80, h: 19, style: 1, alphaPct: 80 });
  assert.equal(rop2PopupMsgFrame(240).x, 0);
  const ops = describeRoP2PopupMsgDraw({ text: '정말 삭제하시겠습니까?', width: 0x50 });
  assert.equal(ops.draws[0].kind, 'popup-frame');
  assert.deepEqual({ x: ops.draws[1].x, y: ops.draws[1].y, strWidth: ops.draws[1].strWidth }, { x: 120, y: 194, strWidth: 0x3e8 });
  assert.throws(() => rop2PopupMsgFrame(0), RangeError);
});

/* ---------------------------------------------------------- quit confirm -- */

/* Move-back-means: 73/167 back to 91/149 re-reads `sub/add r0,r0,#0x2f`
 * (0x2f = 47) as 29 — the exact misdecode sweep-menu-leaves S0/S1 corrected
 * against QuitGame_Render @0x4849c/@0x484d8 and QuitApp @0x63760/@0x6379c. */
test('QuitGame/QuitApp confirm geometry: frame (0,173,240,56), buttons 66x16 at CENTRES 73/167 y251, labels 예/아니오 dy+3', () => {
  assert.deepEqual({ ...ROP2_QUIT_CONFIRM.frame }, { x: 0, y: 173, w: 240, h: 56, style: 1, alphaPct: 80 });
  const b = ROP2_QUIT_CONFIRM.buttons;
  assert.deepEqual([b.yesX, b.noX, b.y, b.w, b.h, b.anchor, b.labelDy], [73, 167, 251, 66, 16, 0x11, 3]);
  assert.deepEqual({ ...ROP2_QUIT_CONFIRM.questions['quit-game'] }, {
    bank: 't/T_GM', id: 40, text: texts('t/T_GM')[40],
  });
  assert.equal(texts('t/T_GM')[40], '현재 진행중인 게임을 중단하고;메인메뉴로 돌아갑니다.');
  assert.deepEqual({ ...ROP2_QUIT_CONFIRM.questions['quit-app'] }, {
    bank: 't/T_MAINM', id: 37, text: texts('t/T_MAINM')[37],
  }); // 0x6371c bank 4 / 0x63720 id 0x25
  assert.equal(texts('t/T_MAINM')[37], '게임을 종료합니다.;종료하시겠습니까?');
  const ops = describeRoP2QuitConfirmDraw({ variant: 'quit-game', sel: 0 });
  const rects = ops.draws.filter((d) => d.kind === 'sel-rect');
  assert.equal(rects.length, 2);
  assert.deepEqual(rects.map((d) => [d.x, d.y, d.w, d.h, d.anchor]), [[73, 251, 66, 16, 0x11], [167, 251, 66, 16, 0x11]]);
  assert.deepEqual(rects.map((d) => d.selected), [false, true]); // DEFAULT cursor = 아니오 (_isQuitGame = 0 OnMsgOpen 0x45bd8)
  const labels = ops.draws.filter((d) => d.kind === 'text' && d.y === 254);
  assert.deepEqual(labels.map((d) => [d.x, d.text]), [[73, '예'], [167, '아니오']]);
  assert.deepEqual(labels.map((d) => d.color), ['#5c6050', '#ffffff']);
});

/* Move-back-means: re-asserting "different" re-lives the 0x2f-read-as-29
 * shadow — anchor 0x11 centres the 66x16 body on 73/167, so the drawn rects
 * ARE the touch zones (QuitGame_checkTouchPoint @0x45dd0 == QuitGame_Render
 * @0x4849c/0x484d8; sweep-menu-leaves S0). */
test('quit TOUCH zones are the native (40,251,66,16)/(134,251,66,16) — the drawn bodies EXACTLY (0x45dd0 == 0x4849c/0x484d8)', () => {
  const q = ROP2_QUIT_CONFIRM.zones;
  assert.deepEqual({ ...q.yes }, { x: 40, y: 251, w: 66, h: 16 });
  assert.deepEqual({ ...q.no }, { x: 134, y: 251, w: 66, h: 16 });
  assert.equal(q.yes.x, ROP2_QUIT_CONFIRM.buttons.yesX - 33); // 40 == 73-33 — the anchored draw body
  assert.equal(q.no.x, ROP2_QUIT_CONFIRM.buttons.noX - 33);   // 134 == 167-33
  assert.deepEqual(quitConfirmTapOutcome(40, 251, 0), { action: 'select', v: 1 });   // first tap on 예 selects
  assert.deepEqual(quitConfirmTapOutcome(40, 251, 1), { action: 'confirm' });        // second tap confirms
  assert.deepEqual(quitConfirmTapOutcome(134, 251, 1), { action: 'select', v: 0 });  // tap 아니오 to back out
  assert.deepEqual(quitConfirmTapOutcome(134, 251, 0), { action: 'confirm' });       // tap 아니오 again = confirm-no
  assert.deepEqual(quitConfirmTapOutcome(120, 240, 1), { action: 'none' });          // between/above the zones
  assert.equal(quitConfirmToggle(0), 1);
  assert.equal(quitConfirmToggle(1), 0);
  assert.deepEqual(quitConfirmOkOutcome('quit-game', 1), { action: 'main-menu' });   // LoadFrame_setLoadWhat(5) @0x46354
  assert.deepEqual(quitConfirmOkOutcome('quit-game', 0), { action: 'sys-menu' });    // SysMenu_OnMsgOpen(0) @0x46314
  assert.deepEqual(quitConfirmOkOutcome('quit-app', 1), { action: 'app-exit-policy' }); // MC_knlExit(0x1b) @0x63ce8 substituted
  assert.deepEqual(quitConfirmOkOutcome('quit-app', 0), { action: 'title-menu' });   // MenuFrame_OnMsgOpen(0) @0x63bb0
  assert.equal(ROP2_QUIT_CONFIRM.targets['quit-game'].hasBackBand, true);  // QuitGame has the subTitle band…
  assert.equal(ROP2_QUIT_CONFIRM.targets['quit-app'].hasBackBand, false);  // …QuitApp does NOT (0x63138)
});

/* ------------------------------------------------------------- HelpMenu -- */

test('HelpMenu: 8 sections, frame (0,145,240,180), header T_HELP[0] at (120,156), tabs CMENU 16|17 at (74+12i,180) anchor 9', () => {
  assert.equal(ROP2_HELPMENU.sections, 8); // setMenu(_helpMenu, 8, 1, 8) @0x46178
  assert.deepEqual({ ...ROP2_HELPMENU.frame }, { x: 0, y: 145, w: 240, h: 180, style: 1, alphaPct: 80 }); // 0x48618/0x48604
  assert.deepEqual({ ...ROP2_HELPMENU.header }, { x: 120, y: 156, color: '#ffffff', mode: 'center', bank: 't/T_HELP', id: 0 }); // 0x48650 ldrh CY + 0x48658 sub r8,r8,#0x2c (prose 172 is a hex slip)
  assert.deepEqual({ ...ROP2_HELPMENU.tabs }, {
    x0: 120 - 0x2e, y: 200 - 0x14, step: 0xc, count: 8, bank: 'CMENU',
    selectedChild: 0x10, plainChild: 0x11, w: 9, h: 14, anchor: 9, zone: { w: 9, h: 14 },
  });
  assert.equal(texts('t/T_HELP')[0], '|도움말&');
  assert.equal(ROP2_HELPMENU.subTitle, 2); // HelpMenu_OnMsgOpen @0x46168
  const ops = describeRoP2HelpMenuDraw({ tab: 2, header: texts('t/T_HELP')[0], lines: ['x'], page: 0, maxPage: 1 });
  const glyph = ops.draws.filter((d) => d.kind === 'image');
  assert.equal(glyph.length, 8);
  assert.deepEqual(glyph.map((d) => [d.child, d.x]), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i === 2 ? 0x10 : 0x11, 74 + 12 * i]));
});

test('HelpMenu manifest art (NUMERIC dimensions only): CMENU 16/17 = 9x14, 23/24 = 5x7, 4 = 6x7', () => {
  const cmenu = bank('i/IMG_CMENU');
  for (const child of [16, 17]) {
    assert.deepEqual([cmenu[child].width, cmenu[child].height], [9, 14], `CMENU[${child}]`);
  }
  for (const child of [23, 24]) {
    assert.deepEqual([cmenu[child].width, cmenu[child].height], [5, 7], `CMENU[${child}]`);
  }
  assert.deepEqual([cmenu[4].width, cmenu[4].height], [6, 7], 'CMENU[4] (selected-tab marker)');
  assert.deepEqual({ ...ROP2_SECONDARY_ART_SIZES.CMENU }, { 4: [6, 7], 16: [9, 14], 17: [9, 14], 23: [5, 7], 24: [5, 7] });
});

test('HelpMenu paging + tabs: body box (24,212,190,62) @0x45f64-0x45fa0, 6 lines/page, maxPage = floor((lines-1)/6); tab zones switch WITHOUT a confirm tap', () => {
  assert.deepEqual({
    x: ROP2_HELPMENU.body.x, y: ROP2_HELPMENU.body.y, w: ROP2_HELPMENU.body.w, h: ROP2_HELPMENU.body.h, linesPerPage: ROP2_HELPMENU.body.linesPerPage,
  }, { x: 24, y: 212, w: 190, h: 62, linesPerPage: 6 });
  assert.deepEqual({ ...ROP2_HELPMENU.scrollbar }, { x: 222, y: 222, len: 80 }); // 0x45f7c (which 222 is X/Y UNDECODED — they coincide)
  assert.equal(rop2HelpMaxPage(6), 0);
  assert.equal(rop2HelpMaxPage(7), 1);
  assert.equal(rop2HelpMaxPage(12), 1);
  assert.equal(rop2HelpMaxPage(13), 2);
  assert.throws(() => rop2HelpMaxPage(0), RangeError);
  assert.deepEqual(helpTabAt(74, 180), 0);
  assert.deepEqual(helpTabAt(74 + 12 * 7, 180 + 14), 7); // inclusive far corner
  assert.equal(helpTabAt(84, 180), -1);                  // 9-px glyph, next tab at 86 — gap
  assert.deepEqual(helpTabOutcome(3, 2), { action: 'switch', tab: 3 });
  assert.deepEqual(helpTabOutcome(2, 2), { action: 'none' });
  assert.deepEqual(helpKeyOutcome(-4, 0, 1, 4), { action: 'section', section: 1, page: 0 });
  assert.deepEqual(helpKeyOutcome(-3, 0, 1, 4), { action: 'section', section: 7, page: 0 });
  assert.deepEqual(helpKeyOutcome(0x32, 2, 3, 4), { action: 'page', page: 2 });
  assert.deepEqual(helpKeyOutcome(0x38, 2, 4, 4), { action: 'page', page: 0 }); // WRAPS: DOWN at end stores 0 (movle r2,#0 @0x61e48)
  assert.deepEqual(helpKeyOutcome(-16, 2, 0, 4), { action: 'cancel', freeRes: true }); // Text_unloadText(3) then leave
  // All eight shipped sections exist (T_HELP[1..8]); section 5 stays IN the list
  // as inert help TEXT even though the network surface itself is EXCLUDED.
  const help = texts('t/T_HELP');
  assert.equal(help.length, 9);
  assert.ok(help[5].startsWith('|[5.네트워크]&'));
});

/* ----------------------------------------------------- shared + policy ---- */

test('both cancel zones fire on every surface; inclusive edges; the (189,369) miss / (190,370) hit boundary (selectClear 0x61c28)', () => {
  assert.deepEqual({ ...ROP2_SECONDARY_CANCEL_ZONES[0] }, { x: 0, y: 391, w: 240, h: 9 });   // (0, H-9, W, 9) @0x61c64
  assert.deepEqual({ ...ROP2_SECONDARY_CANCEL_ZONES[1] }, { x: 190, y: 370, w: 50, h: 30 }); // (W-0x32, H-0x1e, 50, 30) @0x61c94
  for (const [x, y] of [[0, 391], [240, 400], [190, 370], [120, 391]]) {
    assert.notEqual(secondaryCancelZoneAt(x, y), -1, `(${x},${y}) must hit a cancel zone`);
  }
  assert.equal(secondaryCancelZoneAt(189, 369), -1);
  assert.equal(secondaryCancelZoneAt(120, 200), -1);
  assert.deepEqual({ ...ROP2_SUBTITLE_ZONE }, { x: 0, y: 106, w: 240, h: 16 }); // 0x45d88 sub #0x5e = 200-94 (menu.js:93 agrees; prose 142 is a hex slip)
  assert.ok(secondarySubtitleAt(120, 106) && secondarySubtitleAt(120, 122));
  assert.ok(!secondarySubtitleAt(120, 105) && !secondarySubtitleAt(120, 123));
});

test('presentation contract: every popup frame alpha is a PERCENT 80 (0x50 = 80%, DM_FillRectAlphaRGB 0x33d14 magic 0x51eb851f) and sel-rects 100 (0x62e94 PERCENT 0x64) — never /0xff', () => {
  for (const f of [ROP2_SAVE_POPUP.frame, ROP2_QUIT_CONFIRM.frame, ROP2_HELPMENU.frame, rop2PopupMsgFrame(80)]) {
    assert.equal(f.alphaPct, 80, `${JSON.stringify(f)} alpha must be 80 %`);
    assert.equal(f.style, 1);
  }
  const ops = describeRoP2OptMenuDraw({ sel: 0, values: [1, 1, 1, 4, 0, 1, 0, 0], labels: OPT_LABELS, valueStrings: VALUE_STRINGS });
  for (const d of ops.draws.filter((x) => x.kind === 'sel-rect')) assert.equal(d.alphaPct, 100);
  assert.equal(ROP2_SEL_RECT_COLORS.alphaPct, 0x64); // raw native arg — PERCENT, documented in title.js:160
});

test('validator FAILS CLOSED on malformed art/text bindings and never paints nothing silently', () => {
  const good = describeRoP2OptMenuDraw({ sel: 3, values: [1, 1, 1, 4, 0, 1, 0, 0], labels: OPT_LABELS, valueStrings: VALUE_STRINGS });
  assert.equal(validateRoP2SecondaryAssets(good, { banks: CMENU_BANK }), true);
  assert.throws(() => validateRoP2SecondaryAssets(good, { banks: {} }), /rop2 secondary art unavailable/); // CMENU missing
  const shortBank = { CMENU: CMENU_BANK.CMENU.slice(0, 24) }; // child 24 gone
  assert.throws(() => validateRoP2SecondaryAssets(good, { banks: shortBank }), /CMENU\[24\]/);
  const wrongSize = {
    CMENU: CMENU_BANK.CMENU.map((c, i) => (i === 23 ? { width: 7, height: 5 } : c)), // byte-reversed child
  };
  assert.throws(() => validateRoP2SecondaryAssets(good, { banks: wrongSize }), /CMENU\[23\] 7x5 != 5x7/);
  const badText = { kind: 'x', draws: [{ kind: 'text', x: 0, y: 0, text: '' }] };
  assert.throws(() => validateRoP2SecondaryAssets(badText, {}), /empty text op/);
  const badAlpha = { kind: 'x', draws: [{ kind: 'popup-frame', x: 0, y: 177, w: 240, h: 40, alphaPct: 0x50 / 0xff }] };
  assert.throws(() => validateRoP2SecondaryAssets(badAlpha, {}), /not an integer PERCENT/); // the 31%-class regression (0x50/0xff = 0.313) CANNOT pass
  const unknown = { kind: 'x', draws: [{ kind: 'mystery' }] };
  assert.throws(() => validateRoP2SecondaryAssets(unknown, {}), /unknown op mystery/);
});

test('POLICY: network/cash/ranking surfaces are EXCLUDED — the model keeps no route to them', () => {
  // Title main-menu rows 3/4 are the network + cash-shop entries @0x6389c:
  // they must resolve to nothing.
  assert.equal(ROP2_TITLE_SECONDARY_TARGETS[3], null);
  assert.equal(ROP2_TITLE_SECONDARY_TARGETS[4], null);
  assert.deepEqual([...ROP2_TITLE_SECONDARY_TARGETS], [null, 'opt-menu', 'help-menu', null, null, 'quit-app']);
  assert.deepEqual({ ...ROP2_SECONDARY_SURFACES }, {
    optMenu: 'opt-menu', sysMenu: 'sys-menu', savePopup: 'save-popup', quikSave: 'quik-save',
    helpMenu: 'help-menu', quitGame: 'quit-game', quitApp: 'quit-app', popupMsg: 'popup-msg',
  });
  // No module in my area references the excluded surfaces outside comments
  // (ignoring canonical ROP2-B20/B21 telemetry site labels in applyRoP2Patch):
  for (const f of ['src/packs/rop2/presentation/render/secondary.js', 'src/packs/rop2/presentation/ui/secondary.js', 'src/packs/rop2/domain/options.js']) {
    const src = fs.readFileSync(new URL(`../${f}`, __TESTS_URL), 'utf8');
    const code = src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
      .replace(/applyRoP2Patch\([^,]+,\s*'ROP2-B\d+',\s*'(?:NetMenu_draw:explicit-white-body-pen|NetMenu_drawOkCancel:full-line-center-width)'/g, 'applyRoP2Patch(');
    assert.equal(/NetMenu|Community_|ResReQ|DSP_|MX_dsp|cash/i.test(code), false, `${f} must not reach the excluded surfaces`);
  }
  // OptMenu stays EIGHT rows for native geometry; row 7 renders (label at CX,
  // cited above) but yields NO intent, NO arrow and NO navigation.
  assert.equal(ROP2_OPTMENU.rows, 8);
  assert.equal(ROP2_OPTMENU.zones.inertRow, 7);
});
});

// --- tests/rop2-secondary-options.test.js ---
await __suiteDescribe("rop2-secondary-options", async () => {
/** Pack-2 secondary-menu surface fixes, group 3 (options):
 *  F-01 row 7 opens the NetManage leaf, F-02 speed drives frame cadence,
 *  F-03 vibration pulses only when enabling. Each behavior test FAILS on
 *  the pre-fix port.
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
const connEntry = spritesJson.sprites.find((s) => s.name === 's/SPR_CONN');
const connRec = parseSpriteRecord(Uint8Array.from(connEntry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), connEntry.name);
const connBank = (() => {
  const rec = manifest.records.find((r) => r.name === 'i/IMG_CONN');
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
})();
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL));
const u32 = (va) => BIN.readUInt32LE(va);
const texts = (bank) => content.textBanks[bank].entries;

/* ---------------- F-03: vibrate only when enabling ---------------- */

test('F-03 guest words: SM_Vibrator early-outs when the gate is 0', () => {
  assert.equal(u32(0x46b3c), 0xe3a00f7d, 'mov r0,#500 @0x46b3c');
  assert.equal(u32(0x7197c), 0xe5d23000, 'ldrb gate @0x7197c');
  assert.equal(u32(0x71980), 0xe3530000, 'cmp r3,#0 @0x71980');
  assert.equal(u32(0x71984), 0x012fff1e, 'bxeq lr @0x71984');
});

test('F-03 row-5 change vibrates 500ms only when the NEW value is on', () => {
  const on = createRoP2Options([1, 1, 1, 2, 0, 0, 0, 0]);
  const enable = cycleOption(on, 5, 'right');
  assert.equal(enable.state.values[5], 1);
  assert.deepEqual(enable.feedback.filter((f) => f.type === 'vibrate'), [{ type: 'vibrate', ms: 500 }]);
  const off = cycleOption(enable.state, 5, 'right');
  assert.equal(off.state.values[5], 0);
  assert.deepEqual(off.feedback.filter((f) => f.type === 'vibrate'), [], 'disabling pulses nothing');
  const wrap = cycleOption(createRoP2Options([1, 1, 1, 2, 0, 1, 0, 0]), 5, 'left');
  assert.equal(wrap.state.values[5], 0);
  assert.deepEqual(wrap.feedback.filter((f) => f.type === 'vibrate'), [], 'LEFT off pulses nothing');
});

/* ---------------- F-02: speed drives the frame slice ---------------- */

test('F-02 guest words: speed table + tail-branch into changeDefaultFps', () => {
  // VA 0x8d488 lives in .data (VA 0x8c848 -> file 0x8b848), so file offset 0x8c488.
  assert.deepEqual([...BIN.subarray(0x8c488, 0x8c48d)], [7, 10, 13, 16, 19]);
  assert.equal(u32(0x46808), 0xea0088bf, 'b MyTimer_changeDefaultFps @0x46808');
  assert.deepEqual([...OPTION_SPEED_FPS], [7, 10, 13, 16, 19]);
  assert.deepEqual([...OPTION_SPEED_PERIOD_MS], [142, 100, 76, 62, 52]);
});

test('F-02 row-3 intents carry fps + periodMs for every index', () => {
  const cases = [[0, 7, 142], [1, 10, 100], [2, 13, 76], [3, 16, 62], [4, 19, 52]];
  for (const [v, fps, periodMs] of cases) {
    assert.deepEqual(optionIntents(3, v), [{ type: 'frameRate', fps, periodMs }]);
  }
});

test('F-02 cadence store: 50ms default, frameRate intents apply, junk ignored', () => {
  assert.equal(getRoP2FrameSliceMs(), 50);
  try {
    assert.equal(applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 }), 142);
    assert.equal(getRoP2FrameSliceMs(), 50, 'active menu rate remains 50ms (MyTimer_setFrameRateMenu @0x68b4c)');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'default rate staged at 142ms (MyTimer_changeDefaultFps @0x68b0c)');
    assert.equal(applyRoP2FrameRateIntent({ type: 'bgmEnabled', enabled: true }), null);
    assert.equal(applyRoP2FrameRateIntent({ type: 'frameRate', periodMs: 0 }), null);
    assert.equal(applyRoP2FrameRateIntent({ type: 'frameRate', periodMs: -5 }), null);
    assert.equal(applyRoP2FrameRateIntent(null), null);
    assert.equal(getRoP2FrameSliceMs(), 50, 'junk never moves the quantum');
    assert.equal(setRoP2FrameSliceMs(52), 52);
    assert.throws(() => setRoP2FrameSliceMs(0), /period/);
  } finally {
    setRoP2FrameSliceMs(50);
  }
});

test('S06-16: OptMenu_setValue @0x46788 row 3 tail-calls MyTimer_changeDefaultFps @0x68b0c which stages default without changing live period until GameFrame_SetElementFunc @0x43304', () => {
  // MyTimer_changeDefaultFps @0x68b0c stores only to _mTimer+0x10 (0x68b1c: strd r0, r1, [r2, #0x10]):
  assert.equal(u32(0x68b1c), 0xe1c201f0, 'strd r0, r1, [r2, #0x10] in MyTimer_changeDefaultFps');
  // GameFrame_SetElementFunc @0x432f4 calls MyTimer_setFrameRateDefault @0x43304:
  assert.equal(u32(0x43304), 0xeb009608, 'bl MyTimer_setFrameRateDefault in GameFrame_SetElementFunc');

  // Verify staging vs install:
  setRoP2FrameSliceMs(52); // e.g. 19fps currently running
  try {
    assert.equal(stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 }), 142);
    assert.equal(getRoP2FrameSliceMs(), 52, 'live quantum must stay at previous 52ms while menu is open');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'default quantum staged at 142ms');

    // Menu exit (GameFrame_SetElementFunc) installs the default:
    assert.equal(installRoP2DefaultFrameRate(), 142);
    assert.equal(getRoP2FrameSliceMs(), 142, 'live quantum becomes staged default on GameFrame install');
  } finally {
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('S06-18: MainFrame_ShowNotify @0x5c048 forces 20fps (50ms) on resume via MyTimer_setTimer @0x68c04 while retaining selected default', () => {
  // MainFrame_ShowNotify @0x5c048 calls MyTimer_setTimer @0x5c078:
  assert.equal(u32(0x5c078), 0xeb0032e1, 'bl MyTimer_setTimer in MainFrame_ShowNotify');
  // MyTimer_setTimer @0x68c04 tail calls MyTimer_setFrameRateMenu @0x68b4c:
  assert.equal(u32(0x68c50), 0xeaffffbd, 'b MyTimer_setFrameRateMenu in MyTimer_setTimer');

  // Verify: selected 7fps (142ms) is staged in default, but resume forces 50ms:
  setRoP2FrameSliceMs(142);
  stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 });
  try {
    assert.equal(getRoP2FrameSliceMs(), 142);
    assert.equal(getRoP2DefaultFrameSliceMs(), 142);

    // On resume (MainFrame_ShowNotify): live period is forced to 50ms
    setRoP2FrameSliceMs(50);
    assert.equal(getRoP2FrameSliceMs(), 50, 'live period forced to 50ms (20fps) on resume');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'staged default preserved at 142ms');

    // Subsequent GameFrame install restores the staged default:
    assert.equal(installRoP2DefaultFrameRate(), 142);
    assert.equal(getRoP2FrameSliceMs(), 142, 're-entry to GameFrame restores selected 142ms');
  } finally {
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('S07-01: MyTimer_setTimer @0x68c04 tail-calls MyTimer_setFrameRateMenu @0x68b4c (50ms); net sets 200ms @0x68b58', () => {
  // MyTimer_setFrameRateMenu @0x68b4c sets r0=0x14 (20fps = 50ms):
  assert.equal(u32(0x68b4c), 0xe3a00014, 'mov r0, #0x14 in MyTimer_setFrameRateMenu');
  // MyTimer_setFrameRateNet @0x68b58 sets r0=5 (5fps = 200ms):
  assert.equal(u32(0x68b58), 0xe3a00005, 'mov r0, #5 in MyTimer_setFrameRateNet');

  try {
    // Menu frame rate installs 50ms:
    assert.equal(installRoP2MenuFrameRate(), 50);
    assert.equal(getRoP2FrameSliceMs(), 50);

    // Net frame rate installs 200ms:
    assert.equal(installRoP2NetFrameRate(), 200);
    assert.equal(getRoP2FrameSliceMs(), 200);

    // Staging / applying frameRate option while in menu only stages default, leaving menu at 50ms:
    installRoP2MenuFrameRate();
    assert.equal(applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 }), 142);
    assert.equal(getRoP2FrameSliceMs(), 50, 'active menu slice remains 50ms');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'default slice is staged at 142ms');
  } finally {
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

/* ---------------- F-01: row 7 opens NetManage ---------------- */

test('F-01 guest words: row-7 touch opens NetMenu state 4', () => {
  assert.equal(u32(0x47690), 0xe3a05001, 'mov r5,#1 (_iFromDsp) @0x47690');
  assert.equal(u32(0x476a8), 0xe3a01004, 'mov r1,#4 (state) @0x476a8');
  assert.equal(u32(0x476ac), 0xeb0094a0, 'bl NetMenu_OnStateMsgOpen @0x476ac');
});

test('F-01 guest words: state-4 select without KGData lands on state 6', () => {
  assert.equal(u32(0x6ca90), 0xe3500000, 'cmp r0,#0 (isExistKGData) @0x6ca90');
  assert.equal(u32(0x6ca94), 0x0a000056, 'beq state-6 arm @0x6ca94');
});

test('F-01 guest words: NetManage box/rows geometry', () => {
  assert.equal(u32(0x6abec), 0xe35700c8, 'cmp W,#200 (frame-w clamp) @0x6abec');
  assert.equal(u32(0x6abe0), 0xe2421028, 'frame y = y-0x28 @0x6abe0');
  assert.equal(u32(0x6ad9c), 0xe241103f, 'frame y = msgY-0x3f @0x6ad9c');
  assert.equal(u32(0x6ad00), 0xe2811059, 'rows y = CY+0x59 @0x6ad00');
  assert.equal(u32(0x6ad08), 0xe3a02042, 'rows w = 0x42 @0x6ad08');
  assert.equal(u32(0x6ad10), 0xe3a03010, 'rows h = 0x10 @0x6ad10');
  assert.equal(u32(0x6af38), 0x004c4c4c, 'unselected label #4c4c4c @0x6af38');
  assert.equal(u32(0x6cc80), 0xea000035, 'state-6 keys share the state-4 arm @0x6cc80');
});

test('F-01 row-7 activation reports net-manage on both surfaces', () => {
  assert.deepEqual(optMenuTapOutcome(120, 274, 7), { row: 7, action: 'net-manage' });
  assert.deepEqual(optMenuKeyVerdict(-5, 7), { action: 'net-manage' });
  assert.deepEqual(optMenuKeyVerdict(0x35, 7), { action: 'net-manage' });
  assert.deepEqual(optMenuKeyVerdict(-5, 0), { action: 'noop' });
  assert.deepEqual(optMenuTapOutcome(120, 274, 3), { row: 7, action: 'move-cursor' });
});

test('F-01 shared table carries the decoded NetManage geometry', () => {
  assert.deepEqual({ ...ROP2_NETMANAGE.box.frame }, { x: 0, y: 160, w: 240, h: 80, style: 1, alphaPct: 0x50 });
  assert.deepEqual({ ...ROP2_NETMANAGE.box.text }, { x: 120, y: 195, strWidth: 200, mode: 'center' });
  assert.deepEqual({ ...ROP2_NETMANAGE.ok.frame }, { x: 0, y: 137, w: 240, h: 126, style: 1, alphaPct: 0x50 });
  assert.deepEqual({ ...ROP2_NETMANAGE.okcancel }, {
    frame: { x: 0, y: 137, w: 240, h: 126, style: 1, alphaPct: 0x50 },
    frameY: 137, msgY: 170,
  });
  assert.deepEqual({ ...ROP2_NETMANAGE.rows }, {
    x0: 75, x1: 165, y: 289, w: 66, h: 16, anchor: 0x11, labelDy: 3,
    colorSelected: '#ffffff', colorUnselected: '#4c4c4c',
  });
});

test('F-01 NetManage machine: 4 -> 6 -> 20 -> 23 -> root', () => {
  let s = createRoP2NetManage();
  assert.deepEqual({ ...s }, { netState: 4, cursor: 1, connCell: 0, connStartedMs: null, paintConn: null });
  // State 4: OK -> 6 (browser has no KGData), CLR -> Options.
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 6);
  assert.equal(netManageKey(createRoP2NetManage(), 'CLR').effect, 'options');
  assert.equal(netManageKey(s, 'left').state.netState, 6, 'L/R ignored on boxes');
  // State 6: OK -> 20, CLR -> exit-to-root (MenuFrame_OnMsgOpen(1)).
  assert.equal(netManageKey(s, 'OK').state.netState, 20);
  assert.equal(netManageKey(s, 'CLR').effect, 'exit-root');
  // State 20: L/R toggle, CLR ignored, OK (both answers) -> state 24
  // (Network_SMS_Con_Agree @0x6a18c -> Network_Connect(0,0) @0x69fcc).
  // NetMenu_ChangeNetState @0x6a8f0 (0x6aaa8-0x6aab4) stores 0 to _isAskConn,
  // defaulting to No (cursor 0).
  let s20 = netManageKey(s, 'OK').state;
  assert.equal(s20.cursor, 0, 'SMS consent defaults to No (cursor 0)');
  assert.equal(netManageKey(s20, 'CLR').effect, 'none', 'no CLR arm on state 20');
  let s24 = netManageKey(s20, 'OK').state;
  assert.equal(s24.netState, 24, 'OK on default No submits the refusal request and enters the connecting state 24');
  // Network_CheckConnTime @0x6978c: elapsed > 60000 ms -> Network_Error -> 23.
  for (let i = 0; i < 1200; i += 1) s24 = netManageFrame(s24, 50).state;
  assert.equal(s24.netState, 24, 'still connecting at 60000 ms (strict > 60000)');
  s24 = netManageFrame(s24, 50).state;
  assert.equal(s24.netState, 23, 'offline failure lands on state 23 after 60000 ms');
  s20 = netManageKey(s20, 'left').state;
  assert.equal(s20.cursor, 1, 'left toggles to Yes (cursor 1)');
  s20 = netManageKey(s20, 'right').state;
  assert.equal(s20.cursor, 0, 'right toggles back to No (cursor 0)');
  s20 = netManageKey(s20, 'left').state;
  assert.equal(netManageKey(s20, 'OK').state.netState, 24, 'agree also connects through state 24');
  // State 23: OK -> exit-to-root (and increments the SMS counter), CLR ignored.
  const s23 = netManageKey(s20, 'OK').state;
  assert.equal(s23.netState, 24);
  const ack = netManageKey({ netState: 23, cursor: 1, smsAgreeCount: 2 }, 'OK');
  assert.equal(ack.effect, 'exit-root');
  assert.equal(ack.ack, true);
  assert.equal(ack.state.smsAgreeCount, 3);
  assert.equal(netManageKey({ netState: 23, cursor: 1 }, 'CLR').effect, 'none');
});

test('F-01 NetManage taps: rows two-tap, states 4/6/23 accept any tap point per NetMenu_checkTouchPoint @0x6a368', () => {
  const s20 = { netState: 20, cursor: 1 };
  assert.deepEqual(ROP2_NETMANAGE_TOUCH.okcancel.map((z) => ({ ...z })), [
    { x: 42, y: 289, w: 66, h: 16 }, { x: 132, y: 289, w: 66, h: 16 },
  ]);
  // Tap the unselected row -> selects; tap the selected row -> confirms.
  let r = netManageTap({ netState: 20, cursor: 0 }, 50, 295);
  assert.equal(r.state.cursor, 1);
  assert.equal(r.effect, 'none');
  r = netManageTap({ netState: 20, cursor: 1 }, 50, 295);
  assert.equal(r.state.netState, 24);
  assert.deepEqual({ ...ROP2_NETMANAGE_TOUCH.ok }, { x: 87, y: 289, w: 66, h: 16 });
  assert.equal(netManageTap({ netState: 23, cursor: 1 }, 120, 295).effect, 'exit-root');
  assert.equal(netManageTap(s20, 10, 10).effect, 'none', 'no cancel corner on state 20');

  // S06-24: NetMenu_checkTouchPoint @0x6a368 unconditionally routes states 4, 6, 23
  // to 0x6a654 (MainFrame_KeyPressed(-5)) for ANY point on screen.
  const strict = { policy: STRICT_ORIGINAL_ROP2_POLICY };
  for (const pt of [[120, 200], [239, 399], [0, 0]]) {
    const tap4 = netManageTap({ netState: 4 }, pt[0], pt[1], strict);
    assert.equal(tap4.state.netState, 6, `state 4 tap at (${pt[0]},${pt[1]}) posts OK`);
    const tap6 = netManageTap({ netState: 6 }, pt[0], pt[1], strict);
    assert.equal(tap6.state.netState, 20, `state 6 tap at (${pt[0]},${pt[1]}) posts OK`);
    const tap23 = netManageTap({ netState: 23, cursor: 1 }, pt[0], pt[1], strict);
    assert.equal(tap23.effect, 'exit-root', `state 23 tap at (${pt[0]},${pt[1]}) posts OK`);
  }
});

test('S07-25: NetMenu_checkTouchPoint @0x6a368 states 4/6/23 advance on taps in subtitle band (0,106,240,16) without early-return', () => {
  // NetMenu_checkTouchPoint jump entries:
  // state 4 @0x6a3a0 branches to 0x6a654:
  assert.equal(u32(0x6a3a0), 0xea0000ab, 'state 4 branches to 0x6a654');
  // state 6 @0x6a3a8 branches to 0x6a654:
  assert.equal(u32(0x6a3a8), 0xea0000a9, 'state 6 branches to 0x6a654');
  // state 23 @0x6a3ec branches to 0x6a654:
  assert.equal(u32(0x6a3ec), 0xea000098, 'state 23 branches to 0x6a654');
  // 0x6a654: mvn r0,#4 (OK key -5) + bl KeyPressed
  assert.equal(u32(0x6a654), 0xe3e00004, 'mvn r0,#4 @0x6a654');
  assert.equal(u32(0x6a658), 0xebffc475, 'bl KeyPressed @0x6a658');

  // Verify (120, 114) is inside the secondary subtitle band:
  const subPt = [120, 114];
  assert.equal(secondarySubtitleAt(subPt[0], subPt[1]), true, 'point (120, 114) is in subtitle band');

  // netManageTap directly advances:
  const tap4 = netManageTap({ netState: 4 }, subPt[0], subPt[1]);
  assert.equal(tap4.state.netState, 6, 'state 4 tap in subtitle band advances to 6');
  const tap6 = netManageTap({ netState: 6 }, subPt[0], subPt[1]);
  assert.equal(tap6.state.netState, 20, 'state 6 tap in subtitle band advances to 20');
  const tap23 = netManageTap({ netState: 23, cursor: 1 }, subPt[0], subPt[1]);
  assert.equal(tap23.effect, 'exit-root', 'state 23 tap in subtitle band exits to root');

  // The modular title tap must not early-return options:netmanage-ignore for
  // NetManage subtitle touches: states 4/6/23 post OK for ANY point.
  for (const netState of [4, 6, 23]) {
    const c = createTitleNetHost(netState);
    const result = rop2TitleOptionsTap(c, subPt[0], subPt[1]);
    assert.notEqual(result, 'options:netmanage-ignore',
      `state ${netState} subtitle touch posts OK, not an ignore`);
  }
});

test('F-01 title-dialect NetManage plan: box/okcancel/ok screens, no subtitle', () => {
  const bank = texts('t/T_SKT');
  const mainm = texts('t/T_MAINM');
  const labels = ['예', '아니오'];
  const box = describeRoP2NetManageDraw({ netState: 4, cursor: 1, bodyText: bank[0], labels });
  assert.equal(box.draws.filter((d) => d.kind === 'popup-frame').length, 1);
  assert.deepEqual([box.draws[0].x, box.draws[0].y, box.draws[0].w, box.draws[0].h], [0, 160, 240, 80]);
  assert.ok(box.draws.some((d) => d.kind === 'text' && d.text === bank[0] && d.x === 120 && d.y === 195));
  assert.equal(box.hasCancel, true);
  const s6 = describeRoP2NetManageDraw({ netState: 6, cursor: 1, bodyText: bank[2], labels: ['OK'] });
  assert.deepEqual([s6.draws[0].x, s6.draws[0].y, s6.draws[0].w, s6.draws[0].h], [0, 137, 240, 126]);
  assert.ok(s6.draws.some((d) => d.kind === 'text' && d.text === bank[2]));
  assert.equal(s6.draws.filter((d) => d.kind === 'sel-rect').length, 1);
  assert.equal(s6.hasCancel, true, 'state 6 draws cancel');
  const s20 = describeRoP2NetManageDraw({ netState: 20, cursor: 1, bodyText: mainm[32], labels });
  assert.deepEqual([s20.draws[0].x, s20.draws[0].y, s20.draws[0].w, s20.draws[0].h], [0, 137, 240, 126]);
  assert.equal(s20.draws.filter((d) => d.kind === 'sel-rect').length, 2);
  assert.equal(s20.hasCancel, false, 'drawOkCancel draws no cancel');
  const s23 = describeRoP2NetManageDraw({ netState: 23, cursor: 1, bodyText: mainm[35], labels: ['OK'] });
  assert.deepEqual([s23.draws[0].x, s23.draws[0].y, s23.draws[0].w, s23.draws[0].h], [0, 137, 240, 126]);
  assert.equal(s23.draws.filter((d) => d.kind === 'sel-rect').length, 1);
  assert.equal(s23.hasCancel, false);
  const s24 = describeRoP2NetManageDraw({ netState: 24, connCell: 2 });
  assert.deepEqual([s24.draws[0].x, s24.draws[0].y, s24.draws[0].w, s24.draws[0].h], [0, 137, 240, 106], 'SMS connecting band (0x6bcc0: CY-0x3f)');
  assert.deepEqual(s24.draws[1], { kind: 'sprite', sprite: 'CONN', action: 0, dir: 0, cell: 2, x: 120, y: 190, flags: 0x12 });
  for (const plan of [box, s6, s20, s23]) {
    assert.equal(plan.draws.some((d) => d.kind === 'sprite'), false, 'NetManage box states draw no subtitle');
  }
});

test('F-01 in-game: opt row 7 OK opens NetManage, leaf chrome suppressed', () => {
  const host = { onChange() {} };
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content, ...host });
  m.open(4);
  for (let i = 0; i < 7; i += 1) m.key('down');
  assert.equal(m.snapshot().sel, 7);
  m.beginRender();
  m.key('OK');
  const snap = m.snapshot();
  assert.equal(snap.netmanage.netState, 4);
  assert.equal(snap.netmanage.cursor, 1);
  const ops = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds.filter((k) => k === 'up-pill').length, 0, 'NetMenu replaces the OptMenu element');
  assert.equal(kinds.filter((k) => k === 'up-tab-icon').length, 0);
  assert.equal(kinds.filter((k) => k === 'opt-row').length, 0, 'opt rows suppressed under NetManage');
  assert.equal(kinds.filter((k) => k === 'sub-title').length, 0, 'states 4/6/20/23 draw no subtitle');
  assert.ok(kinds.includes('popup-frame'));
  // CLR on state 4 returns to the Options leaf (row 7 kept).
  m.key('CLR');
  assert.equal(m.snapshot().netmanage, null);
  assert.equal(m.snapshot().sel, 7);
});

test('S18-17 in-game: state 6 OK hands off to title state 20; both SMS rows enter state 24, the strip advances per paint, >60 s errors, hide cancels', () => {
  const cadence = [];
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content, networkCadence: (on) => cadence.push(on) });
  m.open(4);
  for (let i = 0; i < 7; i += 1) m.key('down');
  m.key('OK'); // 4
  m.key('OK'); // 6
  const handoff = m.key('OK'); // S23-R6-01: in-game state 6 -> handoff to title state 20
  assert.deepEqual(handoff.intent, { type: 'netmanage-handoff', targetState: 20 });
  assert.equal(m.isOpen(), false);
  assert.deepEqual(resolveRoP2MenuAction(handoff.intent), { op: 'facade', facade: 'netmanageHandoff', targetNetState: 20 });

  // Handed-off out-of-game title NetManage: starts at state 20, No (cursor 0).
  const mOut = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content, networkCadence: (on) => cadence.push(on) });
  mOut.open(4);
  mOut.syncExternal({ inGame: false });
  for (let i = 0; i < 7; i += 1) mOut.key('down');
  mOut.key('OK'); // 4
  mOut.key('OK'); // 6
  mOut.key('OK'); // 20 (out-of-game keeps state 20 in place on No, cursor 0)
  assert.equal(mOut.snapshot().netmanage.cursor, 0);
  mOut.key('OK');
  const connecting = mOut.snapshot().netmanage;
  assert.equal(connecting.netState, 24, 'decline also enters the SMS connecting state (0x6a240)');
  assert.equal(cadence.at(-1), true, 'state 24 selects the 5 FPS net cadence');
  // NetMenu_Render state 24 draws the SPR_CONN cell then increments (@0x6bd48).
  const plan24 = describeRoP2MenuDraw(mOut.snapshot(), { inventory: [] }, content);
  const sprite = plan24.draws.find((d) => d.kind === 'sprite');
  assert.equal(sprite.sprite, 'CONN');
  assert.equal(sprite.cell, 0);
  assert.ok(plan24.draws.some((d) => d.kind === 'popup-frame' && d.y === 137 && d.w === 240 && d.h === 106), 'SMS connecting band');
  const painted = [];
  const ctx2 = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {},
    fillRect() {}, fillText() {}, drawImage: (...args) => painted.push(args),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    putImageData() {},
  };
  const stub = () => ({ width: 1, height: 1, px: new Uint8ClampedArray(4) });
  const banks = { CMENU: [stub(), stub(), null, null, null, null, stub()] };
  const audit = paintRoP2Menu(ctx2, plan24, { sprites: { CONN: connRec }, spriteImages: { CONN: connBank }, banks });
  assert.equal(audit.sprites[0].sprite, 'CONN');
  assert.ok(painted.length > 0, 'the SPR_CONN cell paints');
  mOut.consumeNetManagePaint();
  assert.equal(mOut.snapshot().netmanage.connCell, 1, 'the painted cell advances');
  assert.equal(describeRoP2MenuDraw(mOut.snapshot(), { inventory: [] }, content).draws.find((d) => d.kind === 'sprite').cell, 1);
  // Network_CheckConnTime @0x6978c: strict > 60000 ms; the timeout render
  // still paints the pre-change cell, the next render paints state 23.
  const started = mOut.snapshot().netmanage.connStartedMs;
  assert.equal(mOut.advanceNetManage(started + 60000), 'none');
  assert.equal(mOut.snapshot().netmanage.netState, 24, 'exactly 60 s is still connecting');
  assert.equal(mOut.advanceNetManage(started + 60001), 'net-timeout');
  assert.equal(mOut.snapshot().netmanage.netState, 23);
  assert.equal(cadence.at(-1), false, 'Network_Error restores the menu cadence');
  const timeoutPlan = describeRoP2MenuDraw(mOut.snapshot(), { inventory: [] }, content);
  assert.ok(timeoutPlan.draws.some((d) => d.kind === 'sprite'), 'the timeout render still paints the strip');
  mOut.consumeNetManagePaint();
  assert.equal(mOut.snapshot().netmanage.netState, 23, 'the next render paints the failure');
  const nextPlan = describeRoP2MenuDraw(mOut.snapshot(), { inventory: [] }, content);
  assert.equal(nextPlan.draws.some((d) => d.kind === 'sprite'), false);
  // NetMenu_HideNotify @0x6aae8: an outstanding attempt errors immediately.
  const m2 = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content, networkCadence: (on) => cadence.push(on) });
  m2.open(4);
  m2.syncExternal({ inGame: false });
  for (let i = 0; i < 7; i += 1) m2.key('down');
  m2.key('OK'); m2.key('OK'); m2.key('OK'); m2.key('OK');
  assert.equal(m2.snapshot().netmanage.netState, 24);
  assert.equal(m2.networkHide(), true);
  assert.equal(m2.snapshot().netmanage.netState, 23);
  assert.equal(cadence.at(-1), false);
});

test('F-01 in-game NetManage keys route through the cross-menu handoff', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(4);
  for (let i = 0; i < 7; i += 1) m.key('down');
  m.key('OK');
  m.key('OK');
  assert.equal(m.snapshot().netmanage.netState, 6);
  const ok6 = m.key('OK');
  assert.deepEqual(ok6.intent, { type: 'netmanage-handoff', targetState: 20 });
  assert.equal(m.isOpen(), false);
  assert.equal(m.snapshot().netmanage, null);
  assert.deepEqual(resolveRoP2MenuAction(ok6.intent), { op: 'facade', facade: 'netmanageHandoff', targetNetState: 20 });
  const handed = createRoP2NetManage({ netState: ok6.intent.targetState, cursor: 0 });
  assert.equal(handed.cursor, 0, 'S06-25: SMS consent defaults to No (cursor 0)');
  const submitted = netManageKey(handed, 'OK');
  assert.equal(submitted.state.netState, 24, 'OK on default No submits the refusal request and enters state 24');
});

test('S06-23: Game-data management popup frames have native full width 240, correct Y coords, state 6 OK button, and cancel on 4/6 only per NetMenu_drawBox @0x6abb8 and NetMenu_drawOk @0x6ac60', () => {
  // State 4: NetMenu_drawBox @0x6abb8:
  // frame: (0, CY-40=160, W=240, 80)
  // cancel chrome is drawn
  const snap4 = { open: true, installed: 4, tab: 4, netmanage: { netState: 4, cursor: 1 } };
  const ops4 = describeRoP2MenuDraw(snap4, { inventory: [] }, content);
  const frame4 = ops4.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame4.x, frame4.y, frame4.w, frame4.h], [0, 160, 240, 80], 'state 4 frame is (0, 160, 240, 80)');
  assert.ok(ops4.draws.some((d) => d.kind === 'cancel-band'), 'state 4 draws cancel');

  // State 6: NetMenu_drawOk @0x6ac60:
  // frame: (0, CY-63=137, W=240, 126)
  // OK row at (120, 289, 66, 16) and label at (120, 292)
  // cancel chrome is drawn
  const snap6 = { open: true, installed: 4, tab: 4, netmanage: { netState: 6, cursor: 1 } };
  const ops6 = describeRoP2MenuDraw(snap6, { inventory: [] }, content);
  const frame6 = ops6.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame6.x, frame6.y, frame6.w, frame6.h], [0, 137, 240, 126], 'state 6 frame is (0, 137, 240, 126)');
  assert.ok(ops6.draws.some((d) => d.kind === 'opt-row' && d.x === 87 && d.y === 289), 'state 6 has selected OK button');
  assert.ok(ops6.draws.some((d) => d.kind === 'opt-label' && d.x === 120 && d.y === 292 && d.text === 'OK'), 'state 6 has OK label');
  assert.ok(ops6.draws.some((d) => d.kind === 'cancel-band'), 'state 6 draws cancel');

  // State 20: NetMenu_drawOkCancel @0x6ad74:
  // frame: (0, CY-63=137, W=240, 126)
  // cancel chrome is omitted
  const snap20 = { open: true, installed: 4, tab: 4, netmanage: { netState: 20, cursor: 1 } };
  const ops20 = describeRoP2MenuDraw(snap20, { inventory: [] }, content);
  const frame20 = ops20.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame20.x, frame20.y, frame20.w, frame20.h], [0, 137, 240, 126], 'state 20 frame is (0, 137, 240, 126)');
  assert.ok(!ops20.draws.some((d) => d.kind === 'cancel-band'), 'state 20 omits cancel');

  // State 23: NetMenu_drawOk @0x6ac60:
  // frame: (0, CY-63=137, W=240, 126)
  // cancel chrome is omitted
  const snap23 = { open: true, installed: 4, tab: 4, netmanage: { netState: 23, cursor: 1 } };
  const ops23 = describeRoP2MenuDraw(snap23, { inventory: [] }, content);
  const frame23 = ops23.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame23.x, frame23.y, frame23.w, frame23.h], [0, 137, 240, 126], 'state 23 frame is (0, 137, 240, 126)');
  assert.ok(!ops23.draws.some((d) => d.kind === 'cancel-band'), 'state 23 omits cancel');
});

test('S23-01/S23-10: NetMenu state 6 OK hands off in-game menu to title consent 20 and both answers enter state 24 (NetMenu_select @0x6cac4)', () => {
  // 1. Guest binary words:
  assert.equal(u32(0x6cae0), 0xe3530002, 'cmp r3, #2 @0x6cae0');
  assert.equal(u32(0x6cae4), 0xda00003c, 'ble #0x6cbdc @0x6cae4');
  assert.equal(u32(0x6cbe0), 0xebffdc4e, 'bl MenuFrame_Initialize @0x6cbe0');
  assert.equal(u32(0x6cbf0), 0xeaffff4f, 'b NetMenu_OnStateMsgOpen @0x6cbf0');
  assert.equal(u32(0x63b2c), 0xe5c21000, 'strb r1, [r2] (MenuFrame_LoadMenuRes clears _bInGame) @0x63b2c');

  // 2. In-game menu: CLR on state 6 still leaves the menu root.
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(4);
  for (let i = 0; i < 7; i += 1) m.key('down');
  m.key('OK'); // state 4
  m.key('OK'); // state 6
  assert.equal(m.snapshot().netmanage.netState, 6);
  const clrRes = m.key('CLR');
  assert.deepEqual(clrRes.intent, { type: 'exit-root' });
  assert.deepEqual(resolveRoP2MenuAction(clrRes.intent), { op: 'facade', facade: 'netmanageHandoff' });

  // 3. S23-R6-01: in-game state 6 OK with a fresh SMS count closes the in-game
  // menu and hands off to MenuFrame (targetState 20); both answers enter state 24.
  const m20 = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m20.open(4);
  for (let i = 0; i < 7; i += 1) m20.key('down');
  m20.key('OK');
  m20.key('OK');
  assert.equal(m20.snapshot().netmanage.netState, 6);
  const ok20 = m20.key('OK');
  assert.deepEqual(ok20.intent, { type: 'netmanage-handoff', targetState: 20 });
  assert.equal(m20.isOpen(), false, 'in-game menu closes on cross-menu handoff');
  assert.equal(m20.snapshot().netmanage, null);
  assert.deepEqual(resolveRoP2MenuAction(ok20.intent), { op: 'facade', facade: 'netmanageHandoff', targetNetState: 20 });

  const handed20 = createRoP2NetManage({ netState: ok20.intent.targetState, cursor: 0 });
  assert.equal(handed20.netState, 20);
  assert.equal(handed20.cursor, 0, 'consent opens on No (_isAskConn=0)');
  const next24 = netManageKey(handed20, 'OK').state;
  assert.equal(next24.netState, 24, 'No submits the refusal request -> state 24');

  // 4. State 6 OK with SMS count > 2 exits directly to the root.
  const m3 = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getContent: () => content,
    smsAgreeCount: () => 3,
  });
  m3.open(4);
  for (let i = 0; i < 7; i += 1) m3.key('down');
  m3.key('OK');
  m3.key('OK');
  assert.equal(m3.snapshot().netmanage.netState, 6);
  const ok3Res = m3.key('OK');
  assert.deepEqual(ok3Res.intent, { type: 'exit-root' });
  assert.deepEqual(resolveRoP2MenuAction(ok3Res.intent), { op: 'facade', facade: 'netmanageHandoff' });
});

test('S06-26: SMS count increments on state 23 OK and 4th attempt takes >2 root branch per NetMenu_KeyPressed @0x6d124, OptMenu_saveFile @0x6ce44, and NetMenu_select @0x6cae0', () => {
  // Guest binary words:
  // 0x6d124: add r2, r2, #1 (increment SMS count)
  // 0x6d128: strb r2, [r3] (store incremented SMS count)
  // 0x6ce44: bl #0x46690 (OptMenu_saveFile to persist sob)
  assert.equal(u32(0x6d124), 0xe2822001, 'add r2, r2, #1 @0x6d124');
  assert.equal(u32(0x6d128), 0xe5c32000, 'strb r2, [r3] @0x6d128');
  assert.equal(u32(0x6ce44), 0xebff6611, 'bl OptMenu_saveFile @0x6ce44');

  // Set up real storage and saves adapter:
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const profileState = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0], didAgreeSmsCnt: 0 };
  const saves = createRoP2SavesAdapter({
    storage: mockStorage,
    session: {
      saveProfileState: () => ({ ...profileState, smsAgreeCount: profileState.didAgreeSmsCnt }),
    },
  });

  const getSms = () => {
    const p = saves.loadProfile();
    return p.smsAgreeCount ?? p.didAgreeSmsCnt ?? 0;
  };
  const setSms = (count) => {
    profileState.didAgreeSmsCnt = count;
    saves.saveProfile({ ...profileState, smsAgreeCount: count });
  };

  // Fresh state: SMS count starts at 0
  assert.equal(getSms(), 0);

  const smsHost = () => ({ getSnapshot: () => ({ inventory: [] }), getContent: () => content, smsAgreeCount: getSms, onSmsAck: setSms });

  // Cycles 1..3: state 6 OK hands off to title state 20 -> 24 -> 23 -> ack persists count.
  for (const expectedCount of [1, 2, 3]) {
    const m = createRoP2NativeMenu(smsHost());
    m.open(4);
    for (let i = 0; i < 7; i += 1) m.key('down');
    m.key('OK'); // state 4
    m.key('OK'); // state 6
    const handoff = m.key('OK'); // <= 2: netmanage-handoff to state 20
    assert.deepEqual(handoff.intent, { type: 'netmanage-handoff', targetState: 20 });
    assert.equal(m.isOpen(), false);
    assert.deepEqual(resolveRoP2MenuAction(handoff.intent), { op: 'facade', facade: 'netmanageHandoff', targetNetState: 20 });

    let ns = createRoP2NetManage({ netState: handoff.intent.targetState, cursor: 0, smsAgreeCount: getSms() });
    assert.equal(ns.netState, 20);
    ns = netManageKey(ns, 'OK').state;
    assert.equal(ns.netState, 24);
    const timedOut = netManageFrame(ns, 60001);
    assert.equal(timedOut.state.netState, 23, 'Network_CheckConnTime > 60000 -> state 23');
    const ack = netManageKey(timedOut.state, 'OK');
    assert.equal(ack.effect, 'exit-root', 'state 23 OK exits to the root');
    assert.equal(ack.ack, true);
    setSms(ack.nextSmsCount);
    assert.equal(getSms(), expectedCount, `persisted SMS count is ${expectedCount} after cycle ${expectedCount}`);
  }

  // Cycle 4: count 3 (> 2) -> state 6 OK takes the root exit branch directly,
  // does NOT open state 20.
  {
    const m = createRoP2NativeMenu(smsHost());
    m.open(4);
    for (let i = 0; i < 7; i += 1) m.key('down');
    m.key('OK'); // state 4
    m.key('OK'); // state 6
    const r6 = m.key('OK'); // 3 > 2: exit-root directly!
    assert.deepEqual(r6.intent, { type: 'exit-root' }, 'state 6 OK with SMS count > 2 exits directly to root');
    const act = resolveRoP2MenuAction(r6.intent);
    assert.deepEqual(act, { op: 'facade', facade: 'netmanageHandoff' }, 'does NOT open state 20');
  }
});

test('S06-28: SMS consent paragraph renders as 4 centered lines with 200px wrapping and 16px pitch per NetMenu_drawOkCancel @0x6ad74 and HF_DrawTextAnchorH2 @0x55188', () => {
  // NetMenu_drawOkCancel @0x6ad74:
  // 0x6adc8: movgt r6, #0xc8 (wrap width = 200)
  // 0x6ade0: ldr sb, [r4] (T_MAINM[32])
  // 0x6ae14: bl HF_DrawTextAnchorH2 @0x55188
  assert.equal(u32(0x6adc8) >>> 0, 0xc3a060c8, 'movgt r6, #0xc8 (200px wrap width) @0x6adc8');
  assert.equal((u32(0x6ae14) & 0xff000000) >>> 0, 0xeb000000, 'bl HF_DrawTextAnchorH2 @0x6ae14');

  const mainm = texts('t/T_MAINM');
  const labels = ['예', '아니오'];

  // Test secondary draw plan (title-side options):
  const plan = describeRoP2NetManageDraw({ netState: 20, cursor: 0, bodyText: mainm[32], labels });
  const textDraws = plan.draws.filter((d) => d.kind === 'text' && d.y < 230);
  assert.equal(textDraws.length, 4, 'body wraps to exactly 4 lines');
  assert.deepEqual(textDraws.map((d) => d.y), [170, 186, 202, 218], '16px line pitch starting at y=170');
  for (const d of textDraws) {
    assert.equal(d.mode, 'center');
    assert.equal(d.x, 120);
  }

  // Test menu draw plan (in-game notebook):
  const snap = { open: true, installed: 4, tab: 4, netmanage: { netState: 20, cursor: 0 } };
  const menuPlan = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const menuLabels = menuPlan.draws.filter((d) => d.kind === 'opt-label' && d.y < 230);
  assert.equal(menuLabels.length, 4, 'in-game menu wraps to exactly 4 lines');
  assert.deepEqual(menuLabels.map((d) => d.y), [170, 186, 202, 218], '16px line pitch starting at y=170');
  assert.ok(menuLabels[0].text.startsWith('SMS 수신동의를'));
  assert.ok(menuLabels[1].text.startsWith('용한 정보를'));
  assert.equal(menuLabels[2].text, '를 받으시겠습니까?');
  assert.equal(menuLabels[3].text, '(선택시 약간의 통화료가 부과됩니다)');
});

test('S06-24: NetMenu states 4, 6, 23 post OK on screen corners and subtitles in both in-game and title hosts per NetMenu_checkTouchPoint @0x6a368', () => {
  // 1. In-game menu owner:
  const m = createRoP2NativeMenu({ policy: STRICT_ORIGINAL_ROP2_POLICY, getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(4);
  m.state.sel = 7;
  m.key('OK'); // opens NetManage state 4
  assert.equal(m.snapshot().netmanage.netState, 4);

  // State 4: tap bottom-right corner (secondaryCancelZone 1: 239, 399) posts OK -> advances to state 6
  m.touch(239, 399);
  assert.equal(m.snapshot().netmanage.netState, 6, 'in-game state 4 corner tap posts OK to advance to state 6');

  // S23-R6-01: in-game state 6: tap subtitle zone (120, 110) posts OK -> cross-menu handoff to state 20.
  const tap6 = m.touch(120, 110);
  assert.deepEqual(tap6.intent, { type: 'netmanage-handoff', targetState: 20 }, 'state 6 subtitle tap emits cross-menu handoff to state 20');
  assert.equal(m.snapshot().netmanage, null);
  assert.equal(m.isOpen(), false);
  assert.deepEqual(resolveRoP2MenuAction(tap6.intent), { op: 'facade', facade: 'netmanageHandoff', targetNetState: 20 });

  // 2. Title Options host:
  // NetMenu_checkTouchPoint @0x6a368 branches directly to 0x6a654 (MainFrame_KeyPressed(-5))
  // for states 4, 6, 23 without coordinate or _bInGame checks.
  // State 4: corner tap (239, 399) must advance to state 6 (at base, it returned 'options:netmanage-back' and cleared netmanage)
  const c4 = createTitleNetHost(4);
  const titleRes4 = rop2TitleOptionsTap(c4, 239, 399);
  assert.equal(titleRes4, 'options:netmanage');
  assert.equal(c4.state.menu.optOverlay?.netmanage?.netState, 6, 'title state 4 corner tap advances to state 6');

  // State 6: subtitle tap (120, 110) must advance to state 20 (at base, it returned 'options:netmanage-ignore')
  const c6 = createTitleNetHost(6);
  const titleRes6 = rop2TitleOptionsTap(c6, 120, 110);
  assert.equal(titleRes6, 'options:netmanage');
  assert.equal(c6.state.menu.optOverlay?.netmanage?.netState, 20, 'title state 6 subtitle tap advances to state 20');

  // State 23: corner tap (239, 399) must return 'options:netmanage-root' and close overlay
  const c23 = createTitleNetHost(23);
  const titleRes23 = rop2TitleOptionsTap(c23, 239, 399);
  assert.equal(titleRes23, 'options:netmanage-root');
  assert.equal(c23.state.menu.optOverlay, null, 'title state 23 corner tap closes title options overlay');
  assert.equal(c23.canvas.dataset.rop2OptOverlay, 'closed', 'the close marks the overlay dataset closed');
  assert.equal(c23.titleMounted, true, 'the close restores the title menu');
});
});

// --- tests/rop2-secondary-overlays.test.js ---
await __suiteDescribe("rop2-secondary-overlays", async () => {
/** Pack-2 secondary-menu surface fixes, group 2:
 *  SM-01 quit/help replace the sys leaf element; F-05 help sections 6/7
 *  special layouts. Each behavior test FAILS on the pre-fix port.
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL));
const u32 = (va) => BIN.readUInt32LE(va);
const cstr = (va) => {
  let end = va;
  while (BIN[end] !== 0) end += 1;
  return BIN.subarray(va, end);
};

/* ---------------- SM-01: modal replaces the sys element ---------------- */

test('SM-01 guest words: quit/help render + element install, no leaf draws', () => {
  assert.equal(u32(0x48408), 0xebfffef1, 'bl drawBack @0x48408');
  assert.equal(u32(0x4840c), 0xebfffa85, 'bl drawSubMenuTitle @0x4840c');
  assert.equal(u32(0x485a4), 0xebfffb78, 'bl drawCancel @0x485a4');
  assert.equal(u32(0x45c2c), 0xeb005753, 'bl MainFrame_ElementAt @0x45c2c (quit install)');
  assert.equal(u32(0x461d0), 0xeb0055ea, 'bl MainFrame_ElementAt @0x461d0 (help install)');
});

function sysMenu(extra = {}) {
  return { open: true, tab: 5, installed: 5, sel: 3, ...extra };
}

test('SM-01 quit plan: back + subtitle + overlay + cancel, no leaf chrome or rows', () => {
  const ops = describeRoP2MenuDraw(sysMenu({ quitConfirm: { v: 0 } }), { inventory: [] }, content);
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds.filter((k) => k === 'up-pill').length, 0, 'no leaf up-pill');
  assert.equal(kinds.filter((k) => k === 'up-tab-icon').length, 0, 'no leaf tab icons');
  // The two popup buttons are the ONLY opt-rows (the 4 sys leaf rows are gone).
  assert.equal(kinds.filter((k) => k === 'opt-row').length, 2);
  assert.ok(kinds.includes('popup-frame'), 'quit frame kept');
  assert.ok(kinds.includes('sub-title'), 'subtitle kept');
  assert.ok(kinds.includes('cancel-band'), 'cancel kept');
  assert.ok(kinds.includes('backdrop-blend'), 'drawBack kept');
});

test('SM-01 help plan: no leaf chrome or rows, modal tabs kept', () => {
  const ops = describeRoP2MenuDraw(sysMenu({ sel: 2, help: { section: 0, page: 0 } }), { inventory: [] }, content);
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds.filter((k) => k === 'up-pill').length, 0);
  assert.equal(kinds.filter((k) => k === 'up-tab-icon').length, 0);
  assert.equal(kinds.filter((k) => k === 'opt-row').length, 0);
  assert.equal(kinds.filter((k) => k === 'help-tab').length, 8, 'modal keeps its own tabs');
  assert.ok(kinds.includes('sub-title'));
  assert.ok(kinds.includes('cancel-band'));
});

test('SM-01 sys leaf without a modal still draws chrome + 4 rows', () => {
  const ops = describeRoP2MenuDraw(sysMenu(), { inventory: [] }, content);
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds.filter((k) => k === 'up-pill').length, 1);
  assert.equal(kinds.filter((k) => k === 'up-tab-icon').length, 6);
  assert.equal(kinds.filter((k) => k === 'opt-row').length, 4);
});

test('SM-01 owner path: sys row 3 OK -> quit plan without leaf rows', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(5);
  m.key('down'); m.key('down'); m.key('down');
  m.key('OK');
  const ops = describeRoP2MenuDraw(m.snapshot(), { inventory: [] }, content);
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds.filter((k) => k === 'up-pill').length, 0);
  assert.equal(kinds.filter((k) => k === 'opt-row').length, 2);
});

/* ---------------- F-05: section 6/7 special layouts ---------------- */

test('F-05 guest words: section branches, black fg, fill color, rect, label', () => {
  assert.equal(u32(0x48754), 0x0a00000c, 'beq section-7 skip @0x48754');
  assert.equal(u32(0x48764), 0x0a00014c, 'beq section-6 label @0x48764');
  assert.equal(u32(0x487d0), 0xe3a00000, 'mov r0,#0 @0x487d0');
  assert.equal(u32(0x487d4), 0xebffb3de, 'bl DM_SetFgColor @0x487d4 (rect+grid black)');
  assert.equal(u32(0x490b8), 0x002c5bad, 'FillRectRGB color @0x490b8');
  assert.equal(u32(0x48814), 0xe3a030c5, 'rect w 197 @0x48814');
  assert.equal(u32(0x48804), 0xe3a0c05c, 'rect h 92 @0x48804');
  assert.equal(u32(0x48cd8), 0xe281100a, 'label x 14+10=24 @0x48cd8');
  assert.equal(u32(0x48cdc), 0xe282205d, 'label y 204+93=297 @0x48cdc');
  assert.deepEqual([...cstr(0x85ef8)].map((b) => String.fromCharCode(b)).join(''), 'v.1.0.1');
  assert.deepEqual([...cstr(0x86140)], [0xb0, 0xcb, 0xc0, 0xba, 0xb9, 0xe6, 0x32], 'cp949 검은방2 @0x86140');
  assert.deepEqual([...cstr(0x86128)], [0x5b, 0x38, 0x2e, 0x20, 0xc1, 0xa6, 0xc7, 0xb0, 0xc1, 0xa4, 0xba, 0xb8, 0x5d], 'cp949 [8. 제품정보] @0x86128');
});

test('F-05 shared tables carry the decoded section-7/6 geometry', () => {
  assert.deepEqual({ ...ROP2_HELP_PRODUCT.fill }, { x: 14, y: 204, w: 212, h: 111, color: '#2c5bad' });
  assert.deepEqual({ ...ROP2_HELP_PRODUCT.page0.rect }, { x: 19, y: 224, w: 197, h: 92 });
  assert.equal(ROP2_HELP_PRODUCT.page0.lines.length, 6);
  assert.equal(ROP2_HELP_PRODUCT.page0.items.length, 11);
  assert.deepEqual({ ...ROP2_HELP_PRODUCT.page1.rect }, { x: 19, y: 203, w: 197, h: 55 });
  assert.equal(ROP2_HELP_PRODUCT.page1.lines.length, 1);
  assert.equal(ROP2_HELP_PRODUCT.page1.items.length, 3);
  assert.deepEqual({ ...ROP2_HELP_VERSION }, { x: 24, y: 297, text: 'v.1.0.1', color: '#ffffff' });
});

const P0_ITEMS = [
  [24, 211, '#78a448', '[8. 제품정보]'],
  [24, 228, '#ffffff', '제명'],
  [64, 228, '#ffffff', '검은방2'],
  [24, 244, '#ffffff', '상호'],
  [64, 244, '#ffffff', '일렉트로닉아츠코리아(유)'],
  [24, 260, '#ffffff', '이용등급'],
  [99, 260, '#ffffff', '12세이용가'],
  [24, 276, '#ffffff', '등급분류일자'],
  [99, 276, '#ffffff', '2009.06.03'],
  [24, 297, '#ffffff', '등급분류번호'],
  [99, 297, '#ffffff', 'MO-090603-001호'],
];
const P0_GRID = [
  [54, 224, 54, 256], [94, 257, 94, 315],
  [19, 240, 214, 240], [19, 256, 214, 256], [19, 272, 214, 272], [19, 289, 214, 289],
];
const P1_ITEMS = [
  [24, 214, '#ffffff', '제작,배급업'],
  [99, 214, '#ffffff', '제1999-000001호'],
  [24, 229, '#ffffff', '신고번호'],
];

function lineSet(ops) {
  return ops.draws.filter((d) => d.kind === 'line').map((d) => [d.x1, d.y1, d.x2, d.y2, d.color]);
}

test('F-05 in-game section 7 page 0: fill + border + grid + 11 fixed items', () => {
  const ops = describeRoP2MenuDraw(sysMenu({ sel: 2, help: { section: 7, page: 0 } }), { inventory: [] }, content);
  const fills = ops.draws.filter((d) => d.kind === 'rect');
  assert.equal(fills.length, 1);
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].rgb ?? fills[0].color], [14, 204, 212, 111, '#2c5bad']);
  const lines = lineSet(ops);
  // Border (19,224,197,92) as 4 edges + the 6 grid lines, all black.
  for (const e of [[19, 224, 215, 224], [19, 315, 215, 315], [19, 224, 19, 315], [215, 224, 215, 315], ...P0_GRID]) {
    assert.ok(lines.some((l) => l[0] === e[0] && l[1] === e[1] && l[2] === e[2] && l[3] === e[3] && l[4] === '#000000'), `line ${e}`);
  }
  const texts = ops.draws.filter((d) => d.kind === 'desc').map((d) => [d.x, d.y, d.color, d.text]);
  assert.deepEqual(texts, P0_ITEMS, 'fixed 2-col items replace the generic body');
  const titles = ops.draws.filter((d) => d.kind === 'opt-label');
  assert.equal(titles.length, 1, 'modal title (120,156) still drawn for every section');
  assert.deepEqual([titles[0].x, titles[0].y], [120, 156]);
  assert.equal(ops.draws.filter((d) => d.kind === 'scrollbar').length, 1, 'drawScroll iff maxPage>0');
});

test('F-05 in-game section 7 page 1: border + vline + 3 items, with blue fill', () => {
  const { maxPage } = rop2HelpPageLines(content, 7, 0);
  assert.equal(maxPage, 1, 'T_HELP[8] paginates to 2 pages (pager only — never drawn)');
  const ops = describeRoP2MenuDraw(sysMenu({ sel: 2, help: { section: 7, page: 1 } }), { inventory: [] }, content);
  const fills = ops.draws.filter((d) => d.kind === 'rect');
  assert.equal(fills.length, 1, 'HelpMenu_Render 0x487a4 emits fill before PageText_CurPage test at 0x487ec');
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].rgb ?? fills[0].color], [14, 204, 212, 111, '#2c5bad']);
  const lines = lineSet(ops);
  assert.equal(lines.length, 5);
  for (const e of [[19, 203, 215, 203], [19, 257, 215, 257], [19, 203, 19, 257], [215, 203, 215, 257], [94, 204, 94, 257]]) {
    assert.ok(lines.some((l) => l[0] === e[0] && l[1] === e[1] && l[2] === e[2] && l[3] === e[3]), `line ${e}`);
  }
  const texts = ops.draws.filter((d) => d.kind === 'desc').map((d) => [d.x, d.y, d.color, d.text]);
  assert.deepEqual(texts, P1_ITEMS);
});

test('F-05 in-game section 6: generic body plus the white version label', () => {
  const ops = describeRoP2MenuDraw(sysMenu({ sel: 2, help: { section: 6, page: 0 } }), { inventory: [] }, content);
  const texts = ops.draws.filter((d) => d.kind === 'desc');
  assert.ok(texts.length >= 5, 'generic body kept');
  const last = texts[texts.length - 1];
  assert.deepEqual([last.x, last.y, last.color, last.text], [24, 297, '#ffffff', 'v.1.0.1']);
  assert.ok(ops.draws.indexOf(last) > ops.draws.indexOf(texts[0]), 'label paints after the body');
});

const TITLE_SPECIAL = { product: ROP2_HELP_PRODUCT, version: ROP2_HELP_VERSION };

test('F-05 title section 7 page 0: fill + border + grid + 11 fixed items', () => {
  const ops = describeRoP2TitleHelpDraw({
    section: 7, page: 0, maxPage: 1, header: 'h', lines: ['generic'],
    geom: ROP2_HELPMENU, special: TITLE_SPECIAL,
  });
  const fills = ops.draws.filter((d) => d.kind === 'clear');
  assert.equal(fills.length, 1);
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].color], [14, 204, 212, 111, '#2c5bad']);
  const lines = lineSet(ops);
  assert.equal(lines.length, 10);
  const fixed = ops.draws.filter((d) => d.kind === 'text' && d.text !== 'h').map((d) => [d.x, d.y, d.color, d.text]);
  assert.deepEqual(fixed, P0_ITEMS);
});

test('F-05 title section 7 page 1 and section 6 version label', () => {
  const base = {
    section: 7, page: 1, maxPage: 1, header: 'h', lines: ['x'],
    geom: ROP2_HELPMENU, special: TITLE_SPECIAL,
  };
  const p1 = describeRoP2TitleHelpDraw(base);
  const clears = p1.draws.filter((d) => d.kind === 'clear');
  assert.equal(clears.length, 1, 'HelpMenu_Render 0x487a4 emits fill before PageText_CurPage test');
  assert.deepEqual([clears[0].x, clears[0].y, clears[0].w, clears[0].h, clears[0].color], [14, 204, 212, 111, '#2c5bad']);
  assert.equal(lineSet(p1).length, 5);
  assert.deepEqual(p1.draws.filter((d) => d.kind === 'text' && d.text !== 'h').map((d) => [d.x, d.y, d.color, d.text]), P1_ITEMS);
  const s6 = describeRoP2TitleHelpDraw({ ...base, section: 6, page: 0, lines: ['a', 'b'] });
  const fixed = s6.draws.filter((d) => d.kind === 'text');
  assert.deepEqual([fixed[fixed.length - 1].x, fixed[fixed.length - 1].y, fixed[fixed.length - 1].color, fixed[fixed.length - 1].text], [24, 297, '#ffffff', 'v.1.0.1']);
});
});

// --- tests/rop2-select-touch.test.js ---
await __suiteDescribe("rop2-select-touch", async () => {
/** Pack-2 select answered BY TOUCH: registry + corpus pins (no browser).
 *
 * Owns: this file. Reads: tests/headless/cases.mjs (registry shape),
 * tests/headless/rop2-select-touch.mjs (the case + its corpus oracle), the
 * analysed RoP2 corpus (live decode — never a re-typed operand).
 *
 * The browser-live proof itself runs under scripts/qa-headless.mjs by filter
 * (`--filter rop2-select-touch`); this file pins everything that can be
 * pinned without a browser so a stale registration or a drifted oracle fails
 * fast:
 *  - the `rop2-select-touch` case is registered with the FULL phone profile
 *    (viewport, dsf, isMobile, hasTouch, UA, mobile tag — the same shape
 *    tests/mobile-parity asserts), layer browser-live, and a function run;
 *  - the case's corpus oracle matches a LIVE decode of the scene-driven
 *    site (85/F1 op65 operands), including the trailing select-switch ids,
 *    so the answered row names the switch the native commit writes;
 *  - the staged labels resolve through the real scene-string catalog.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
function loadCorpus() {
  for (const p of ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']) {
    const abs = `${ROOT}/${p}`;
    if (fs.existsSync(abs)) return JSON.parse(fs.readFileSync(abs, 'utf8'));
  }
  return null;
}

test('rop2-select-touch is registered on the FULL phone profile (browser-live, touch)', () => {
  const live = cases.find((c) => c.id === 'rop2-select-touch');
  assert.ok(live, 'rop2-select-touch present in the registry');
  assert.equal(live, rop2SelectTouch, 'registry entry is the owned case object');
  assert.equal(live.layer, 'browser-live', 'browser-live layer');
  assert.equal(typeof live.run, 'function', 'run is a function');
  assert.deepEqual(live.contextOptions.viewport, { width: 390, height: 844 }, 'phone viewport');
  assert.equal(live.contextOptions.deviceScaleFactor, 3, 'dsf');
  assert.equal(live.contextOptions.isMobile, true, 'isMobile flag');
  assert.equal(live.contextOptions.hasTouch, true, 'hasTouch');
  const ua = String(live.contextOptions.userAgent ?? '');
  assert.ok(ua.includes('Android') && ua.includes('Mobile'), 'phone UA');
  for (const tag of ['mobile', 'touch', 'rop2', 'select']) {
    assert.ok(live.tags.includes(tag), `${tag} tag`);
  }
  assert.deepEqual(live.contextOptions, {
    ...PROFILE,
    viewport: { ...PROFILE.viewport },
  }, 'case profile equals the owned profile constant');
});

test('rop2-select-touch oracle matches the live corpus decode of the 85/F1 op65 site', () => {
  const json = loadCorpus();
  assert.ok(json, 'RoP2 corpus staged');
  const scenario = loadRoP2Scenario(json);
  const scene = scenario.byScene.get(EXPECT.scene);
  assert.ok(scene, `scene ${EXPECT.scene} present`);
  const f1 = scene.functions.chunks.find((c) => c.id === 1);
  assert.ok(f1, 'func 1 present');
  const ops = decodeRoP2Function(f1.hex, { mapId: EXPECT.scene, chunkId: 1 })
    .filter((i) => i.opcode === EXPECT.op);
  assert.equal(ops.length, 1, 'exactly one op65 in 85/F1');
  assert.deepEqual([...ops[0].operands], [...EXPECT.operands], 'site operands (timer, body, labels, switch ids)');
  const choiceCount = EXPECT.op === 64 ? 3 : 2;
  assert.equal(EXPECT.operands[0], EXPECT.timerSec, 'timer operand is the untimed 0 (no countdown race)');
  assert.equal(EXPECT.operands[1], EXPECT.bodyTextId, 'body text operand');
  assert.deepEqual([...EXPECT.operands.slice(2, 2 + choiceCount)], [...EXPECT.labelTextIds], 'label operands');
  assert.deepEqual([...EXPECT.operands.slice(2 + choiceCount)], [...EXPECT.selectIds], 'trailing select-switch ids');
  assert.equal(EXPECT.selectIds[EXPECT.answerRow], EXPECT.answerSwitchId,
    'the answered row names the committed switch');
});

test('rop2-select-touch staged labels resolve through the scene-string catalog', () => {
  const [l0, l1] = EXPECT.labelTextIds.map((id) => roP2SceneString(EXPECT.scene, id));
  assert.ok(l0 && l0.length > 0, 'option 0 label non-empty');
  assert.ok(l1 && l1.length > 0, 'option 1 label non-empty');
  assert.notEqual(l0, l1, 'two distinct staged options');
  assert.ok(EXPECT.answerRow === 0 || EXPECT.answerRow === 1, 'answer row is a real op65 row');
  assert.notEqual(EXPECT.answerRow, 0, 'the answered row is non-default (cursor must move)');
});
});

// --- tests/rop2-select-wrap-showy-fade.test.js ---
await __suiteDescribe("rop2-select-wrap-showy-fade", async () => {
/** Pack-2 script-choice select: cursor wrap (CS-01), live map showY (CS-03),
 *  close-fade blink frames (P2-SEL-03) and zero-alpha ghost labels (P2-SEL-04).
 *  Every expectation is pinned to guest words in
 *  .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (text VA == file
 *  offset); the first test pins the words, the rest pin the port behavior.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'manifest.json'));

test('guest words: the select key route, the showY box arm, the fade table and the row-text gates', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    // CS-01: EventMgr_KeyPressed -> MenuFrame_keyUpDown -> MenuFrame_shiftRow.
    [0x3d434, 0xea0090a9, 'KeyPressed: b MenuFrame_keyUpDown @0x616e0'],
    [0x616e4, 0x0a000006, 'keyUpDown: UP(-1) beq -> the mvn r1,#2 arm'],
    [0x61704, 0xe3e01002, 'keyUpDown: mvn r1,#2 (UP)'],
    [0x61708, 0xeaffffb0, 'keyUpDown: b MenuFrame_shiftRow @0x615d0'],
    [0x6170c, 0xe3710002, 'keyUpDown: DOWN(-2) cmn arm'],
    [0x61620, 0xe2405001, 'shiftRow UP path: sub r5,r0,#1 (row-1)'],
    [0x61628, 0xe0251593, 'shiftRow UP path: mla (first row -> last row: WRAP)'],
    [0x61638, 0xa2425001, 'shiftRow: ragged-row clamp subge r5,r2,#1'],
    [0x3c6bc, 0x03a06003, 'setSelect: op64 (EQ arm) builds 3 rows — moveq r6,#3'],
    // CS-03: the box hangs off Map_getShowY, not the DP rect.
    [0x5d024, 0xe1d300fa, 'Map_getShowY: ldrsh r0,[map,#0xa]'],
    [0x5c47c, 0xe0600004, 'Map_initVar: rsb r0,r0,r4'],
    [0x5c480, 0xe08c00c0, 'Map_initVar: add r0,ip,r0,asr#1'],
    [0x5c484, 0xe1c300ba, 'Map_initVar: strh r0,[map,#0xa] (showY)'],
    [0x3c7dc, 0xeb00820b, 'setSelect: bl Map_getShowY @0x5d010'],
    [0x3c7e4, 0xe247704a, 'setSelect boxY: sub #0x4a (H-74)'],
    [0x3c7e8, 0xe0477840, 'setSelect boxY: sub showY'],
    [0x3c7ec, 0xe0476846, 'setSelect boxY: sub contentH'],
    [0x3c7f0, 0xe08440c6, 'setSelect boxY: add showY + half'],
    [0x3c7f4, 0xe1c540bc, 'setSelect boxY: strh boxY'],
    // P2-SEL-03: the altFlag arm (selected row only) uses body literal
    // @0x3a6d4 at the same selAlpha and skips HF_DrawText2.
    [0x3a6d4, 0x00202020, 'alt arm selected-body literal #202020'],
    [0x3a5b8, 0x1a00001c, 'drawSelectBar: altFlag bne -> the alt arm @0x3a630'],
    [0x3a65c, 0xe58db00c, 'alt arm: str fp,[sp,#0xc] (the SAME selAlpha)'],
    [0x3a66c, 0xeaffffec, 'alt arm: b past the HF_DrawText2 call @0x3a620'],
    // P2-SEL-04: each row gates its own text on its own alpha.
    [0x3a5f8, 0xe35b0000, 'selected text gate: cmp fp,#0 (selAlpha)'],
    [0x3a5fc, 0x0a000008, 'selected text gate: beq skips the label'],
    [0x3a6b4, 0xe35a0000, 'unselected text gate: cmp sl,#0 (unselAlpha)'],
    [0x3a6b8, 0x1affffd1, 'unselected text gate: bne draws the label'],
    [0x3a6bc, 0xeaffffd8, 'unselected text gate: fall-through skips it'],
  ];
  for (const [addr, w, why] of pins) assert.equal(BIN.readUInt32LE(addr), w, `${addr.toString(16)}: ${why}`);
  assert.deepEqual(Array.from(BIN.subarray(0x85fcc + 0x10, 0x85fcc + 0x18)), [1, 0, 1, 0, 0, 0, 0, 0], 'altFlags @0x85fcc+0x10');
  assert.deepEqual(Array.from(BIN.subarray(0x85fcc + 0x18, 0x85fcc + 0x20)), [100, 100, 100, 100, 100, 50, 0, 0], 'selAlpha @0x85fcc+0x18');
  assert.deepEqual(Array.from(BIN.subarray(0x85fcc + 0x20, 0x85fcc + 0x28)), [80, 80, 80, 50, 0, 0, 0, 0], 'unselAlpha @0x85fcc+0x20');
});

function bare() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
}
function openSelect64(s, timer = 0) {
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 64, operands: Uint8Array.from([timer, 0, 1, 2, 3, 40, 41, 42]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.options.length, 3);
}
function openSelect65(s, timer = 0) {
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 65, operands: Uint8Array.from([timer, 0, 1, 2, 40, 41]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.options.length, 2);
}

test('CS-01: script-choice arrows WRAP at the ends (MenuFrame_shiftRow @0x615d0), never clamp', () => {
  const s = bare();
  openSelect64(s);
  assert.equal(s.select.selected, 0);
  assert.deepEqual(s.moveSelectCursor(-1), { moved: true, selected: 2 });
  assert.equal(s.select.selected, 2, 'UP at row 0 wraps to row 2 (@0x6161c-0x61640)');
  assert.deepEqual(s.moveSelectCursor(1), { moved: true, selected: 0 });
  assert.equal(s.select.selected, 0, 'DOWN at the last row wraps to row 0 (@0x61644-0x6168c)');
  s.moveSelectCursor(1);
  assert.equal(s.select.selected, 1, 'middle moves are unchanged');
  s.moveSelectCursor(1);
  assert.equal(s.select.selected, 2);
  s.moveSelectCursor(-1);
  assert.equal(s.select.selected, 1);
  assert.deepEqual(s.moveSelectCursor(0), { moved: false, selected: 1 }, 'delta 0 still rests');
  const cursors = s.effects.filter((e) => e.type === 'selectCursor').map((e) => e.selected);
  assert.deepEqual(cursors, [2, 0, 1, 2, 1], 'every wrap pushes its selectCursor effect');

  const two = bare();
  openSelect65(two);
  two.moveSelectCursor(-1);
  assert.equal(two.select.selected, 1, '2-row UP at row 0 wraps to row 1');
  two.moveSelectCursor(1);
  assert.equal(two.select.selected, 0, '2-row DOWN at row 1 wraps to row 0');

  const answered = bare();
  openSelect64(answered);
  answered.beginSelectConfirm(0, answered.select.id);
  assert.deepEqual(
    answered.moveSelectCursor(-1),
    { moved: false, answered: true, selected: 0 },
    'the answered guard (@0x3d428) still refuses during the fade',
  );
});

test('CS-01: the host arrow keys ride the same wrap through selectShift', () => {
  const s = bare();
  openSelect64(s);
  const adapter = createRoP2SelectAdapter({
    canvas: { width: 240, height: 400 },
    publish: () => {},
    session: {
      selectState: () => (s.wait === 'select' ? s.select : null),
      selectShift: (d) => s.moveSelectCursor(d),
    },
  });
  adapter.mount();
  assert.equal(adapter.handleKey('up'), 'shift:-1');
  assert.equal(s.select.selected, 2, 'ArrowUp at row 0 highlights row 2');
  assert.equal(adapter.handleKey('down'), 'shift:1');
  assert.equal(s.select.selected, 0, 'ArrowDown at row 2 highlights row 0');
});

function makeBootRenderer() {
  const base = new URL('../public/assets2/', __TESTS_URL);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {}, fillRect() {}, drawImage() {}, fillText() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() {},
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson };
}
async function bootAtOpeningSelect() {
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select', 'the opening tutorial select');
  return boot;
}
function selectSeamFor(s, { showY = null } = {}) {
  return {
    selectState: () => (s.wait === 'select' && s.select ? {
      options: s.select.options.map((o) => ({ labelText: String(o.labelText ?? '') })),
      selected: s.select.selected,
      closePhase: s.select.closePhase,
      timerTotalSec: s.select.timerTotalSec,
      timerElapsedMs: s.select.timerElapsedMs,
      id: s.select.id,
      opcode: s.select.opcode,
    } : null),
    ...(showY === null ? {} : { selectShowY: () => showY }),
    selectMove: (row) => s.pickSelectRow(row),
    selectShift: (d) => s.moveSelectCursor(d),
    selectConfirm: (row, id) => s.beginSelectConfirm(row, id),
    selectBack: () => s.setSelectTimerPaused(true),
  };
}

test('CS-03: the shipped map-0 select sits on the live showY=90, 45 px below the showY-0 box', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const boot = await bootAtOpeningSelect();
  const s = boot.session;
  assert.equal(s.mapId, 0, 'the opening scene SCR_M_00 runs on map 0');
  assert.deepEqual([s.camFx.view.mapW, s.camFx.view.mapH], [320, 220], 'mt/IMG_M_00 is 320x220');
  assert.equal(s.camFx.view.showY, 90, 'Map_initVar @0x5c47c: 50 + ((300-220)>>1)');
  assert.equal(s.select.opcode, 65);
  assert.equal(s.select.options.length, 2);
  assert.equal(s.select.selected, 0);

  const live = createRoP2SelectAdapter({
    canvas: { width: 240, height: 400 }, publish: () => {},
    session: selectSeamFor(s, { showY: s.camFx.view.showY }),
  });
  live.mount();
  const g = live.geometry();
  assert.deepEqual(g.rows.map((r) => [r.x, r.y, r.w, r.h]), [[39, 191, 161, 16], [39, 212, 161, 16]], 'native row tops at showY=90 (@0x3c7d4-0x3c7f4)');
  assert.equal(live.plan().boxY, 191, 'the painted box sits on the same origin');
  assert.equal(live.handlePointer(119, 220), 'move', 'the original center of row 1 moves the highlight there');
  assert.equal(s.select.selected, 1);

  const legacy = createRoP2SelectAdapter({
    canvas: { width: 240, height: 400 }, publish: () => {},
    session: selectSeamFor(s),
  });
  legacy.mount();
  assert.deepEqual(legacy.geometry().rows.map((r) => r.y), [146, 167], 'a session without the seam keeps the showY-0 default');
});

test('P2-SEL-03: closePhase 1 and 3 paint the selected frame #202020 at selAlpha with NO selected label', () => {
  assert.equal(ROP2_SELECT.rowColors.selectedAltBody, '#202020', 'the alt-arm body literal @0x3a6d4');
  const g = rop2SelectGeometryFromTexts(['a', 'b']);
  for (const closePhase of [1, 3]) {
    const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase });
    const frame = plan.draws.find((op) => op.kind === 'select-frame');
    assert.equal(frame.alphaPct, 100, `phase ${closePhase}: the SAME selAlpha (@0x3a65c), not unselAlpha`);
    assert.equal(frame.body, '#202020', `phase ${closePhase}: the alt body (@0x3a638/@0x3a6d4)`);
    const texts = plan.draws.filter((op) => op.kind === 'text');
    assert.deepEqual(texts.map((op) => op.text), ['b'], `phase ${closePhase}: no selected label (@0x3a66c skips @0x3a620)`);
  }
  for (const closePhase of [2, 4]) {
    const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase });
    const frame = plan.draws.find((op) => op.kind === 'select-frame');
    assert.equal(frame.alphaPct, 100);
    assert.equal(frame.body, undefined, `phase ${closePhase}: altFlag=0 keeps the green body`);
    assert.deepEqual(plan.draws.filter((op) => op.kind === 'text').map((op) => op.text), ['a', 'b']);
  }
});

test('P2-SEL-04: a row whose fade alpha hits 0 paints no label (phases 5/6 unselected, phase 7 both)', () => {
  const g = rop2SelectGeometryFromTexts(['a', 'b']);
  const labelsOf = (closePhase, sel) => describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel, closePhase })
    .draws.filter((op) => op.kind === 'text').map((op) => op.text);
  assert.deepEqual(labelsOf(4, 0), ['a', 'b'], 'unselAlpha 50 still draws');
  assert.deepEqual(labelsOf(5, 0), ['a'], 'unselAlpha 0 (@0x3a6b4) drops the unselected label only');
  assert.deepEqual(labelsOf(5, 1), ['b'], 'the surviving label follows sel');
  assert.deepEqual(labelsOf(6, 0), ['a']);
  assert.deepEqual(labelsOf(7, 0), [], 'selAlpha 0 (@0x3a5f8) drops the selected label too');
  assert.deepEqual(labelsOf(7, 1), []);
  for (const closePhase of [5, 6, 7]) {
    const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase });
    assert.equal(plan.draws.filter((op) => op.kind === 'select-frame').length, 1, `phase ${closePhase}: the frame op stays (alpha-0 paints nothing @0x33d28)`);
    assert.equal(plan.draws.filter((op) => op.kind === 'rect' && op.color === '#303125').length, 1, `phase ${closePhase}: the unselected rect op stays`);
  }
});

test('P2-SEL-03 paint: the blink frame body lands #202020 at full alpha and only the unselected label draws', () => {
  const g = rop2SelectGeometryFromTexts(['a', 'b']);
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 1 });
  const fills = [];
  const texts = [];
  let style = '';
  const ctx = {
    globalAlpha: 1,
    save() {}, restore() {}, drawImage() {},
    set fillStyle(v) { style = v; },
    get fillStyle() { return style; },
    fillRect(...a) { fills.push([style, ...a, this.globalAlpha]); },
    fillText(t, x, y) { texts.push([t, x, y]); },
  };
  const audit = paintRoP2SelectPlan(ctx, plan, {});
  assert.deepEqual(audit.audit.filter((e) => e.kind === 'text').map((e) => e.text), ['b']);
  const body = fills.find((f) => f[1] === 42 && f[2] === 146 && f[3] === 155 && f[4] === 16);
  assert.ok(body, 'the selected body rect (x+3, y, w-6, h) is painted');
  assert.equal(body[0], rop2Css565('#202020'), 'the blink body colour after the 565 round trip');
  assert.equal(body[5], 1, 'at selAlpha 100 (full opacity)');
  assert.deepEqual(texts.map((e) => e[0]), ['b'], 'only the unselected label reaches fillText');
});
});
