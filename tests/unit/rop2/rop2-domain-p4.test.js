// Consolidated unit suite (9 source files): tests/unit/rop2/rop2-domain-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}
async function withStrictOriginalRoP2Async(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return await fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}
import { getGamePack, getPackOrientation, ROP1_PACK, ROP2_PACK, ROP3_PACK, SERIES_PACKS, setActiveGamePack } from '../../../src/game/registry.js';
import { getSwitchEvent, getSwitchKeyword, INVENTORY_MAX_SLOTS, setSwitchKeyword } from '../../../src/platform/classic/state.js';
import { createRoP2Boot } from '../../../src/packs/rop2/adapters/boot.js';
import { executeRoP2MenuIntent, loadRop2MenuArt, renderRoP2MenuFrame, rop2MenuScheduledStep } from '../../../src/packs/rop2/adapters/menus.js';
import { applyRoP2OptionIntents } from '../../../src/packs/rop2/adapters/options.js';
import { rop2MenuSaveCommitFrame } from '../../../src/packs/rop2/adapters/save-flows.js';
import { installRop2HostStack } from '../../../src/packs/rop2/adapters/stack.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { collectionProcTick, collectionSelectTarget, grantNextCollectionReward, markKeywordReadOpen, markProfileReadOpen } from '../../../src/packs/rop2/application/collection.js';
import { FAIL_SWITCH, SUC_SWITCH } from '../../../src/packs/rop2/application/minigames/index.js';
import { loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { getSwitchProfile, ROP2_ITEM_SLOT_COUNT, setSwitchProfile } from '../../../src/packs/rop2/domain/state.js';
import { Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { collectionDetailTouch, collectionEndCellAt, collectionGalleryWindow, collectionKeywordCellAt, collectionPortraitAction, collectionProfileCellAt, collectionSubtitleTap, describeRoP2CollectionDraw, ROP2_COLLECTION_DSC, ROP2_COLLECTION_ENDMENU, ROP2_COLLECTION_GALLERY, ROP2_COLLECTION_SECTIONS, ROP2_KW_HUB_HEADER, ROP2_REWARD_POPUP, ROP2_SUBTITLE_ZONE, ROP2_TEXT_POPUP } from '../../../src/packs/rop2/presentation/render/collection.js';
import { decodeRoP2Font, HFK_CELL_BYTES, isRoP2FontRenderable, isRoP2GlyphPayload, rop2Cp949GlyphBytes, rop2NativeGlyphBytes, rop2NormalizeHfkRows } from '../../../src/packs/rop2/presentation/render/font.js';
import { createRoP2DrawBackState, describeRoP2MenuDraw, hfAnchorX, hfWidth, paintRoP2Menu, ROP2_DRAW_BACK, ROP2_LEAF_GEOMETRY, ROP2_MENU_GEOMETRY, ROP2_MENU_LCD, ROP2_TAB_COUNT, ROP2_TAB_KEYS, rop2DrawBackDraws, rop2DrawBackOpen, rop2DrawBackStep } from '../../../src/packs/rop2/presentation/render/menu.js';
import { rop2Css565 } from '../../../src/packs/rop2/presentation/render/prim565.js';
import { overlayResourceNames, planRoomSprites, spriteResourceNames } from '../../../src/packs/rop2/presentation/render/room.js';
import { computeCellExtents, drawSpriteCell, parseSpriteRecord, resolveDrawnCell, ROOM_DRAW_FLAGS } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text, rop2GlyphInk, ROPE2_COLOR, sliceRoP2PageForReveal, tokenizeRoP2 } from '../../../src/packs/rop2/presentation/render/text.js';
import { describeRoP2MainMenuDraw, describeRoP2MenuFrameBackDraw, paintRoP2TitlePlan, ROP2_CASH_OFFLINE, ROP2_MAIN_MENU_MOTION, ROP2_MAIN_MENU_ROWS, ROP2_NET_POPUP, ROP2_QUIT_APP, ROP2_TITLE_MOTIONS } from '../../../src/packs/rop2/presentation/render/title.js';
import { disassemblyOutputs, getRoP2RoomTitle, loadRoP2Content, mixCandidates } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { paintRoP2HostBackdrop, rop2HostBackdropDraws } from '../../../src/packs/rop2/adapters/ui/backdrop.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/adapters/ui/collection-hub.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { charRowAt, createRoP2NativeMenu, optRowAt, resolveRoP2MenuAction, slotAt } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { activeScreenOrientation, isOrientationLockHeld, lockActiveOrientation, lockScreenOrientation } from '../../../src/packs/rop1/adapters/chrome-frame.js';
import { installRop1InputRouterLane } from '../../../src/packs/rop1/adapters/input-router.js';
import { clampTouchToFrame, createRop1HostContextBase, isPrimaryPointerButton } from '../../../src/packs/rop1/adapters/state.js';
import { eventLogicalPoint } from '../../../src/packs/rop1/adapters/world-input.js';
import { composeKoreanGlyphBytes, createBitmapFont, KS_COUNT, KS_LEAD_MAX, KS_LEAD_MIN, KS_TRAIL_MAX, KS_TRAIL_MIN, ksIndexForPair } from '../../../src/platform/classic/font.js';
import { hitTestRoP2IdleBottom } from '../../../src/platform/classic/native-hud.js';
import { decodeStaged, makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
const HOST_MENUS = fs.readFileSync(new URL('../src/packs/rop2/adapters/menus.js', __TESTS_URL), 'utf8');
const HOST_OPTIONS = fs.readFileSync(new URL('../src/packs/rop2/adapters/options.js', __TESTS_URL), 'utf8');
const HOST_SESSION = fs.readFileSync(new URL('../src/packs/rop2/adapters/session.js', __TESTS_URL), 'utf8');
const HOST_SAVE_FLOWS = fs.readFileSync(new URL('../src/packs/rop2/adapters/save-flows.js', __TESTS_URL), 'utf8');

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop2-host-title-rows.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-host-title-rows", async () => {
/** Pack-2 title rows 1..5: every main-menu row opens its native surface.
 *
 *  Row 0 (start) already worked; rows 1..5 were silent (help/network/
 *  cash-shop/quit threw "no wired surface" into the pre-game router).
 *  Native arms (MenuFrame_selectMainMenu @0x6389c, table @0x638bc):
 *   1 options   -> OptMenu_OnMsgOpen(1,0) @0x46d60 (app-owned overlay;
 *                  the adapter forwards 'options' to the seam)
 *   2 help      -> HelpMenu_OnMsgOpen(1) @0x46148 (8 sections, T_HELP)
 *   3 network   -> NetMenu_OnMsgOpen(1,0) @0x6c818 (state-0 consent
 *                  T_MAINM[23]; 예 attempts, offline failure -> state-1
 *                  T_MAINM[26]; the port has no radio so the attempt
 *                  resolves synchronously to state 1)
 *   4 cash-shop -> NetMenu state 30 @0x6b30c: two local catalog rows;
 *                  activating one attempts billing and the unavailable web
 *                  carrier path then reaches state 35 (T_CASH[11])
 *   5 quit      -> QuitApp_OnMsgOpen @0x63350 (T_MAINM[37] + 예/아니오;
 *                  NATIVE 예 = MC_knlExit(0x1b) @0x63ce8, the process
 *                  terminates; the web port returns to the title splash)
 *  Every close returns to the menu with the row cursor where the native
 *  leaves it (MenuFrame_OnMsgOpen(0) preserves _mainMenu[0]).
 */

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/font-glyphs.json', __TESTS_URL), 'utf8'));

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    // .px: SPR_TITLE/SPR_MAIN/SPR_M_SUB carry wide (t1/t2) parts and the
    // title painter now routes them through the shared 565 rasterizer
    // (paintWidePartOp, room-paint §1.1 — DM_DrawEffect is ONE path for
    // every painter). The staged-pixel fast path keeps this node lane
    // canvas-free; all-zero px means every sample key-skips (native
    // staged-alpha-0), exactly what the browser would draw for empty art.
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const hostAssets = {
  banks: {
    CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'),
    GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I'),
  },
  sprites: { M_SUB: payloadRec('s/SPR_M_SUB'), TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), CONN: payloadRec('s/SPR_CONN') },
  spriteImages: { M_SUB: bankStubs('i/IMG_M_SUB'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), CONN: bankStubs('i/IMG_CONN') },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });
const ZONE_CENTER = (z) => ({ x: z.x + (z.w >> 1), y: z.y + (z.h >> 1) });

function makeCtxDraw() {
  return {
    calls: [],
    canvas: { width: 240, height: 400 }, // the rasterizer clips to the live LCD
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() { this.calls.push(['putImageData']); },
    fillRect(x, y, w, h) { this.calls.push(['fillRect', x, y, w, h]); },
    drawImage() { this.calls.push(['drawImage']); },
    fillText() { this.calls.push(['fillText']); },
    measureText() { return { width: 0 }; },
  };
}

function harness({ mapper = null, hasSave = false } = {}) {
  const calls = [];
  const phases = [];
  const exitCalls = [];
  const bag = [];
  let collSwitch = 0;
  let now = 100000;
  const adapter = createRoP2TitleAdapter({
    ctx: makeCtxDraw(),
    now: () => now,
    publish: () => {},
    gameTickMs: 50,
    content: () => content,
    assets: () => hostAssets,
    mapper,
    session: {
      titleActivate: (t, r) => calls.push([t, r]),
      titleHasSave: () => hasSave,
      titleOnPhase: (p) => phases.push(p),
      titleExit: (code) => exitCalls.push(code),
      saveItemState: () => ({ itemSlots: [...bag], collSwitch }),
      titleLoadItemData: () => true,
      titlePurchaseItem: (item) => {
        const type = item === 0 ? 130 : 131;
        if (!bag.includes(type)) bag.push(type);
        collSwitch |= 1 << item;
        return true;
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  const openRow = (i) => {
    const { x, y } = ROW(i);
    let verdict = null;
    for (let k = 0; k < 3; k += 1) {
      verdict = adapter.handlePointer(x, y);
      if (adapter.status().phase !== 'menu') break;
      adapter.tick(50);
    }
    return verdict;
  };
  const advance = (ms) => { now += ms; return adapter.tick(ms); };
  return { adapter, calls, phases, exitCalls, openRow, advance };
}

const textsOf = (plan) => plan.draws.filter((d) => d.kind === 'text');
const rectsOf = (plan) => plan.draws.filter((d) => d.kind === 'sel-rect');

test('row 1 options still forwards to the app-owned title OptMenu overlay', () => {
  const { adapter, calls } = harness();
  const { x, y } = ROW(1);
  assert.equal(adapter.handlePointer(x, y), 'move');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(x, y), 'activate:options');
  assert.deepEqual(calls, [['options', 1]]);
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 1);
  // The overlay unmounts/remounts the adapter around itself; the row cursor
  // survives the round trip (native: OnMsgOpen(0) keeps _mainMenu[0]).
  adapter.unmount();
  adapter.mount();
  assert.equal(adapter.status().cursor, 1);
});

test('row 0 start still opens the start menu (guard)', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(0), 'activate-start-menu');
  assert.equal(adapter.status().phase, 'start');
});

test('row 2 help opens the HelpMenu surface with T_HELP texts', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(2), 'activate-help-menu');
  assert.equal(adapter.status().phase, 'help');
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-title-help');
  assert.deepEqual(plan.notes, []);
  assert.equal(plan.draws[0].kind, 'menu-backdrop');
  const sub = plan.draws.find((d) => d.kind === 'sprite');
  assert.equal(sub.sprite, 'M_SUB');
  assert.equal(sub.action, 2); // HelpMenu_OnMsgOpen strb 2 (subtitle 'help')
  const band = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([band.x, band.y, band.w, band.h], [0, 145, 240, 180]);
  const header = textsOf(plan)[0];
  assert.equal(header.text, content.textBanks['t/T_HELP'].entries[0]);
  assert.deepEqual([header.x, header.y], [120, 156]);
  const tabs = plan.draws.filter((d) => d.kind === 'image');
  assert.equal(tabs.length, 8);
  assert.deepEqual(tabs.map((t) => t.child), [16, 17, 17, 17, 17, 17, 17, 17]);
  assert.deepEqual([tabs[0].x, tabs[0].y], [74, 180]);
  assert.deepEqual([tabs[7].x, tabs[7].y], [74 + 12 * 7, 180]);
  // Body lines come from T_HELP[section+1] (HelpMenu_setText @0x45f28).
  const raw = content.textBanks['t/T_HELP'].entries[1];
  const body = textsOf(plan).slice(1);
  assert.ok(body.length > 0 && body.length <= 6);
  assert.deepEqual([body[0].x, body[0].y], [24, 212]);
  for (const line of body) {
    assert.ok(raw.replace(/;/g, '').includes(line.text.replace(/ /g, '')) || raw.includes(line.text));
  }
});

test('row 2 help: tabs switch, body/arrows page, subtitle + CLR close to row 2', () => {
  const { adapter, openRow } = harness();
  openRow(2);
  assert.equal(adapter.handlePointer(74 + 12 + 4, 180 + 7), 'help-section');
  adapter.paint();
  assert.deepEqual([adapter.status().help.section, adapter.status().help.page], [1, 0]);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(74 + 12 + 4, 180 + 7), 'none'); // same tab: no-op
  adapter.paint();
  assert.equal(adapter.handleKey('right'), 'help-section');
  assert.equal(adapter.status().help.section, 2);
  assert.equal(adapter.handleKey('left'), 'help-section');
  assert.equal(adapter.status().help.section, 1);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(30, 220), 'help-page'); // body box -> next
  adapter.paint();
  assert.equal(adapter.handleKey('down'), 'help-page');
  assert.equal(adapter.handleKey('up'), 'help-page');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(223, 217), 'help-page'); // up arrow -> prev
  adapter.paint();
  assert.equal(adapter.handlePointer(223, 295), 'help-page'); // down arrow -> next
  adapter.paint();
  // selectClear @0x45fcc is not a sink: it posts -16 through
  // MainFrame_KeyPressed (@0x61cb4) and HelpMenu_KeyPressed's CLR arm
  // (@0x464d8) closes to the menu — the cancel band IS the CLR key.
  assert.equal(adapter.handlePointer(120, 395), 'dismiss');
  adapter.paint();
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 2);
  openRow(2);
  assert.equal(adapter.handlePointer(120, 114), 'dismiss'); // subtitle band -> menu
  adapter.paint();
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 2);
  openRow(2);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 2);
});

test('row 3 network opens the state-0 consent popup (T_MAINM[23])', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(3), 'activate-net-menu');
  assert.equal(adapter.status().phase, 'net');
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-net-popup');
  assert.equal(plan.netState, 0);
  assert.equal(plan.askConn, 0); // ChangeNetState(0) seeds cursor on 아니오
  assert.deepEqual(plan.notes, []);
  const sub = plan.draws.find((d) => d.kind === 'sprite');
  assert.equal(sub.action, 3); // selectMainMenu arm strb 3 (subtitle 'network')
  const band = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([band.x, band.y, band.w, band.h], [0, 137, 240, 84]);
  const body = textsOf(plan).slice(0, 3);
  assert.deepEqual(body.map((t) => t.text), content.textBanks['t/T_MAINM'].entries[23].split(';'));
  assert.deepEqual(body.map((t) => [t.x, t.y]), [[120, 158], [120, 174], [120, 190]]); // msgY0 + i*16 (HEIGHT_HAN+5 @0x55360, audit popup-multiline-pitch-15 — was 15)
  const rects = rectsOf(plan);
  assert.deepEqual(rects.map((r) => [r.x, r.y, r.w, r.h, r.selected]), [
    [75, 246, 66, 16, false],
    [165, 246, 66, 16, true],
  ]);
  const labels = textsOf(plan).slice(3);
  assert.deepEqual(labels.map((t) => [t.text, t.x, t.y, t.color]), [
    [content.textBanks['t/T_SYS'].entries[0], 75, 249, '#4c4c4c'],
    [content.textBanks['t/T_SYS'].entries[1], 165, 249, '#ffffff'],
  ]);
});

test('row 3 network: 아니오 closes, 예 attempts -> connecting -> state-1 retry, cursor stays 3', () => {
  const { adapter, openRow, advance } = harness();
  openRow(3);
  const no = ZONE_CENTER(ROP2_NET_POPUP.zones.no);
  assert.equal(adapter.handlePointer(no.x, no.y), 'latched'); // S23-19: park until Render
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 3);
  openRow(3);
  const yes = ZONE_CENTER(ROP2_NET_POPUP.zones.yes);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched'); // first tap moves
  adapter.tick(50);
  assert.equal(adapter.status().net.askConn, 1);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched'); // second tap = -5
  adapter.tick(50);
  // -5 with 예 runs Network_Rank_Use -> Network_Connect(3,0) (@0x6d0dc):
  // the state-2 connecting screen, not the retry popup.
  assert.deepEqual([adapter.status().phase, adapter.status().net.netState], ['net', 2]);
  assert.equal(adapter.plan().kind, 'rop2-net-connecting');
  for (let i = 0; i < 301; i += 1) advance(200); // strict 60 s wall deadline (S18-17)
  assert.equal(adapter.status().net.netState, 1);
  adapter.paint(); // the timeout invocation still paints the connecting strip
  const plan = adapter.plan();
  assert.deepEqual(textsOf(plan).slice(0, 2).map((t) => t.text), content.textBanks['t/T_MAINM'].entries[26].split(';'));
  assert.deepEqual(textsOf(plan).slice(0, 2).map((t) => [t.x, t.y]), [[120, 168], [120, 184]]); // msgY1 + i*16 (@0x55360, audit popup-multiline-pitch-15 — was 15)
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched'); // 예 again: retry loops through connecting
  adapter.tick(50);
  assert.equal(adapter.status().net.netState, 2);
  for (let i = 0; i < 301; i += 1) advance(200);
  assert.equal(adapter.status().net.netState, 1);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 3);
  openRow(3);
  assert.equal(adapter.handleKey('left'), 'move'); // L/R toggle _isAskConn
  assert.equal(adapter.status().net.askConn, 1);
  assert.equal(adapter.handleKey('OK'), 'net-attempt');
  assert.equal(adapter.handleKey('up'), 'none'); // every key ignored on state 2 (@0x6cd78)
});

test('row 4 cash-shop opens the native state-30 two-item list', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(4), 'activate-cash-shop');
  assert.equal(adapter.status().phase, 'cash');
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-cash-shop');
  assert.equal(plan.cashState, 30);
  assert.equal(plan.sel, 0);
  assert.deepEqual(plan.notes, []);
  const strip = plan.draws.find((d) => d.kind === 'sprite');
  assert.deepEqual([strip.action, strip.cell], [10, 0]);
  const rows = plan.draws.filter((d) => d.kind === 'alpha-rect');
  assert.deepEqual(rows.map((d) => [d.x, d.y, d.w, d.h, d.rgb]), [
    [49, 149, 142, 22, '#7a7d6d'],
    [49, 177, 142, 22, '#383c32'], // clear-owned unselected: literal @0x6b9dc (owned rows keep #333333 @0x6b9c8)
  ]);
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'image').map((d) => [d.bank, d.child, d.x, d.y]), [
    ['I', 130, 68, 160], ['I', 131, 68, 188],
  ]);
  assert.deepEqual(textsOf(plan).map((t) => [t.text, t.x, t.y, t.color]), [
    [content.textBanks['t/T_CASH'].entries[0], 113, 155, '#fdff9a'],
    [content.textBanks['t/T_CASH'].entries[2], 165, 155, '#ffffff'],
    [content.textBanks['t/T_CASH'].entries[1], 113, 183, '#565656'],
    [content.textBanks['t/T_CASH'].entries[2], 165, 183, '#565656'],
    [content.textBanks['t/T_CASH'].entries[4], 10, 350, '#ffffff'],
  ]);
  assert.deepEqual(plan.draws.find((d) => d.kind === 'dsc-box'), { kind: 'dsc-box', x: 0, y: 341, w: 240, h: 59 });
});

test('row 4 cash-shop: row attempt opens detail, final 예 completes the bridge purchase; 아니오/CLR return to the shop', () => {
  const { adapter, openRow } = harness();
  openRow(4);
  // S23-19: a NetMenu press only parks the point; the next render dispatches
  // it (MainFrame_setTouchPoint @0x5be18 -> NetMenu_Render @0x6bca0).
  assert.equal(adapter.handlePointer(120, 160), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'detail'); // selected shop row 0 -> state 31 (@0x6ce98)
  const yes = ZONE_CENTER(ROP2_CASH_OFFLINE.zones.yes);
  const no = ZONE_CENTER(ROP2_CASH_OFFLINE.zones.no);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'confirmA'); // cursor on 예 -> 33 (@0x6d17c)
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'confirmB'); // -> 34 (@0x6d188), _isCashBuy reset to No
  assert.equal(adapter.status().cash.cashBuy, 0);
  // 34/35 default cursor is No: the first 예 tap only moves, the second
  // submits Network_Cash_Use -> state 2 pending.
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.cashBuy, 1);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50);
  // S07-10: touch dispatched at NetMenu_Render tail queues requestMTX and
  // NativeBridge_frame (@0x1aa988..0x1aaa40) delivers MTX_Result_CB(0) @0x696f8
  // in that same host-frame tail.
  assert.equal(adapter.status().cash.screen, 'success'); // 37/38: MTX_Result_CB @0x696f8
  assert.equal(adapter.status().cash.owned[0], true);
  assert.equal(adapter.handleKey('OK'), 'cash-shop'); // state 37 OK -> shop, owned row disabled
  assert.equal(adapter.status().cash.shopSel, 1);
  assert.equal(adapter.status().cash.owned[0], true);
  assert.equal(adapter.handleKey('down'), 'none'); // owned bytes freeze the shop cursor (@0x6ce90)
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // state 30 -> main menu
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 4);
  openRow(4);
  assert.equal(adapter.status().cash.shopSel, 1, 'shop entry reloads ownership and selects the unowned row');
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.cashBuy, 1, 'ChangeNetState(32) resets _isCashBuy to Yes');
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // state 32 -> state 30 (@0x6d14c)
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // state 30 -> menu
  assert.equal(adapter.status().cursor, 4);
  openRow(4);
  // selectClear first (@0x6a778 state 30 / @0x6a574 states 31-35) posts -16:
  // the cancel band closes exactly like the CLR key (31 -> 30 -> menu).
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.handlePointer(120, 395), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.equal(adapter.handlePointer(215, 385), 'latched'); // the (W-50,H-30,50,30) corner zone @0x61c94
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 4);
});

test('row 5 quit opens the QuitApp popup (T_MAINM[37], no subtitle strip)', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(5), 'activate-quit-app');
  assert.equal(adapter.status().phase, 'quit');
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-quit-app');
  assert.equal(plan.quitV, 0); // OnMsgOpen seeds cursor on 아니오
  assert.deepEqual(plan.notes, []);
  assert.equal(plan.draws.some((d) => d.kind === 'sprite'), false); // subtitle byte -1: no strip
  const band = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([band.x, band.y, band.w, band.h], [0, 173, 240, 56]);
  const body = textsOf(plan).slice(0, 2);
  assert.deepEqual(body.map((t) => t.text), content.textBanks['t/T_MAINM'].entries[37].split(';'));
  assert.deepEqual(body.map((t) => [t.x, t.y, t.color]), [[70, 189, '#ffffff'], [70, 205, '#ffffff']]); // CY-0x0b + i*16 (@0x55360), HF_DrawTextAnchorH measures line 0 for block originX=70 (S08-07)
  const rects = rectsOf(plan);
  assert.deepEqual(rects.map((r) => [r.x, r.y, r.w, r.h, r.selected]), [
    [73, 251, 66, 16, false],
    [167, 251, 66, 16, true],
  ]);
  const labels = textsOf(plan).slice(2);
  assert.deepEqual(labels.map((t) => [t.text, t.x, t.y, t.color]), [
    [content.textBanks['t/T_SYS'].entries[0], 73, 254, '#5c6050'],
    [content.textBanks['t/T_SYS'].entries[1], 167, 254, '#ffffff'],
  ]);
});

test('row 5 quit: 아니오 + CLR back to row 5, 예 exits host session (MC_knlExit @0x63ce8)', () => {
  const { adapter, phases, exitCalls, openRow } = harness();
  openRow(5);
  const yes = ZONE_CENTER(ROP2_QUIT_APP.zones.yes);
  const no = ZONE_CENTER(ROP2_QUIT_APP.zones.no);
  assert.equal(adapter.handlePointer(no.x, no.y), 'quit-back'); // cursor on 아니오
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 5);
  openRow(5);
  assert.equal(adapter.handlePointer(120, 114), 'none'); // QuitApp has NO subtitle band
  adapter.tick(50);
  // selectClear first @0x63140: its -16 reaches QuitApp_KeyPressed's CLR arm
  // (@0x63d08) — the cancel band closes to the menu like the CLR key.
  assert.equal(adapter.handlePointer(120, 395), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 5);
  openRow(5);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 5);
  assert.equal(adapter.handleKey('right'), 'none'); // menu phase: right is unmapped here

  // Pointer-driven Quit confirmation: tap Yes moves cursor to 1, second tap confirms
  openRow(5);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'move');
  assert.equal(adapter.status().quit.quitV, 1);
  adapter.tick(50);
  // NATIVE 예 = MC_knlExit(0x1b) @0x63ce8 (process terminates); the host session terminates
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'quit-exit');
  assert.equal(adapter.status().phase, 'exited');
  assert.equal(adapter.status().mounted, false);
  assert.deepEqual(exitCalls, [0x1b]);
  assert.ok(phases.includes('exited'));
  assert.ok(!phases.slice(phases.indexOf('quit')).includes('title'), 'quit does not restart title presentation');

  // Remount and test keyboard-driven Quit confirmation:
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) {
    adapter.handlePointer(120, 200);
    adapter.tick(50);
  }
  openRow(5);
  assert.equal(adapter.handleKey('right'), 'move'); // L/R toggle _isQuitGame
  assert.equal(adapter.status().quit.quitV, 1);
  assert.equal(adapter.handleKey('OK'), 'quit-exit');
  assert.equal(adapter.status().phase, 'exited');
  assert.equal(adapter.status().mounted, false);
  assert.deepEqual(exitCalls, [0x1b, 0x1b]);
});

test('popup anchors stay live at 320x480 client pixels (mapper path)', () => {
  // Non-uniform scale: client 320x480 -> logical 240x400.
  const toClient = (lx, ly) => ({ x: Math.round((lx * 320) / 240), y: Math.round((ly * 480) / 400) });
  const mapper = { toLogical: (cx, cy) => ({ x: Math.floor((cx * 240) / 320), y: Math.floor((cy * 400) / 480) }) };
  const { adapter, advance } = harness({ mapper });
  const tap = (lx, ly) => {
    const c = toClient(lx, ly);
    return adapter.handleClientPointer(c.x, c.y);
  };
  const openRowClient = (i) => {
    const { x, y } = ROW(i);
    let verdict = null;
    for (let k = 0; k < 3; k += 1) {
      verdict = tap(x, y);
      if (adapter.status().phase !== 'menu') break;
      adapter.tick(50);
    }
    return verdict;
  };
  assert.equal(openRowClient(3), 'activate-net-menu');
  const yes = ZONE_CENTER(ROP2_NET_POPUP.zones.yes);
  const no = ZONE_CENTER(ROP2_NET_POPUP.zones.no);
  // S23-19: NetMenu parks the press and dispatches it on the owner Render.
  assert.equal(tap(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(tap(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'net');
  assert.equal(adapter.status().net.netState, 2);
  for (let i = 0; i < 301; i += 1) advance(200); // state 2 -> offline retry (CLR is dead on state 2)
  assert.equal(adapter.status().net.netState, 1);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(openRowClient(4), 'activate-cash-shop');
  assert.equal(tap(120, 160), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'detail');
  const cyes = ZONE_CENTER(ROP2_CASH_OFFLINE.zones.yes);
  adapter.tick(50);
  assert.equal(tap(cyes.x, cyes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'confirmA');
  assert.equal(tap(cyes.x, cyes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'confirmB');
  // 34 opens on No: select Yes, then the bridge success lands next frame.
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(tap(cyes.x, cyes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'success');
  assert.equal(adapter.handleKey('OK'), 'cash-shop');
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().cursor, 4);
  assert.equal(openRowClient(5), 'activate-quit-app');
  const qno = ZONE_CENTER(ROP2_QUIT_APP.zones.no);
  assert.equal(tap(qno.x, qno.y), 'quit-back');
  assert.equal(adapter.status().cursor, 5);
  assert.equal(openRowClient(2), 'activate-help-menu');
  assert.equal(tap(74 + 24 + 4, 180 + 7), 'help-section');
  adapter.paint();
  assert.equal(adapter.status().help.section, 2);
  adapter.tick(50);
  assert.equal(tap(30, 220), 'help-page');
  adapter.paint();
  assert.equal(tap(120, 114), 'dismiss');
  adapter.paint();
  assert.equal(adapter.status().cursor, 2);
});

test('help/net/cash/quit paint over the host backdrop + cancel (no ghost)', () => {
  for (const [row, kind, ownChrome] of [[2, 'rop2-title-help', 'scrollbar'], [3, 'rop2-net-popup', 'popup-frame'], [4, 'rop2-cash-shop', 'dsc-box'], [5, 'rop2-quit-app', 'popup-frame']]) {
    const { adapter, openRow } = harness();
    openRow(row);
    const composed = adapter.paint();
    assert.ok(composed, `row ${row} paints`);
    assert.equal(composed.kind, kind);
    assert.ok(composed.backdrop, `row ${row} paints the menu backdrop underneath`);
    assert.ok(composed.cancel, `row ${row} paints the cancel band on top`);
    assert.deepEqual(composed.notes, []);
    const kinds = composed.audit.map((op) => op.kind);
    assert.ok(kinds.includes(ownChrome), `row ${row} audits its own chrome`);
    assert.ok(kinds.includes('text'), `row ${row} audits its texts`);
  }
});

test('host session seam routes options/collection; help/net/cash/quit are adapter-internal', () => {
  const bridge = fs.readFileSync(new URL('../src/packs/rop2/adapters/session-bridge.js', __TESTS_URL), 'utf8');
  assert.ok(bridge.includes("if (target === 'options') { void c.openRoP2TitleOptions?.(); return; }"));
  assert.ok(bridge.includes("if (target === 'collection') { openRop2CollectionHub(c); return; }"));
  assert.ok(bridge.includes('adapter-internal title') && bridge.includes('phases and never reach this seam'));
  assert.ok(!bridge.includes('belong to the secondary-menu job'), 'the stale unwired-rows claim is gone');
});

const mainActions = (adapter) => adapter.plan().draws.filter((d) => d.sprite === 'MAIN').map((d) => d.action);

test('menu CLR is swallowed (MenuFrame_KeyPressed @0x63980 acts only on -1/-2/-5/2/5/8)', () => {
  const { adapter } = harness();
  const z4 = ROP2_MAIN_MENU_ROWS[4].zone;
  adapter.handlePointer(z4.x + 27, z4.y + 7); // move to row 4
  assert.equal(adapter.handleKey('CLR'), 'none');
  assert.equal(adapter.dismiss(), false);
  assert.deepEqual([adapter.status().phase, adapter.status().cursor], ['menu', 4]);
});

test('title CLR advances like every other title key (Title_KeyPressed ignores the code)', () => {
  const mk = () => {
    const a = createRoP2TitleAdapter({
      publish: () => {}, gameTickMs: 50,
      session: { titleActivate: () => {}, titleHasSave: () => false },
    });
    a.mount();
    return a;
  };
  const tapActs = [];
  const keyActs = [];
  const t = mk();
  tapActs.push(t.handlePointer(0, 0), t.status().mot);
  tapActs.push(t.handlePointer(0, 0), t.status().mot);
  const k = mk();
  keyActs.push(k.handleKey('CLR'), k.status().mot);
  keyActs.push(k.handleKey('CLR'), k.status().mot);
  assert.deepEqual(keyActs, tapActs); // intro -> idle -> exit, identical returns
  assert.deepEqual(keyActs, ['title-idle', 'idle', 'title-exit', 'exit']);
  assert.equal(k.dismiss(), false); // nothing to dismiss on the splash
});

test('paint mirrors motion + cursor keys (rop2TitleMot/rop2TitleSel) for headless reads', () => {
  const published = {};
  const adapter = createRoP2TitleAdapter({
    ctx: makeCtxDraw(),
    publish: (k, v) => { published[k] = String(v); },
    gameTickMs: 50,
    content: () => content,
    assets: () => hostAssets,
    session: { titleActivate: () => {}, titleHasSave: () => true, titleOnPhase: () => {} },
  });
  adapter.mount();
  adapter.paint();
  assert.equal(published.rop2TitleMot, 'intro');
  assert.equal(published.rop2TitleSel, 'title:-');
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  adapter.paint();
  assert.equal(published.rop2TitleSel, 'menu:0');
  const { x, y } = ROW(0);
  adapter.handlePointer(x, y); // row 0 is the cursor: straight to start
  adapter.paint();
  assert.equal(published.rop2TitleSel, 'start:1');
  adapter.handlePointer(120, 150); // saved default cursor 1 -> move to row 0
  adapter.tick(50);
  adapter.handlePointer(120, 150); // row 0 -> confirm (newGame cursor 1)
  adapter.paint();
  assert.equal(published.rop2TitleSel, 'confirm:1');
  adapter.handleKey('CLR'); // confirm -> start
  adapter.handleKey('CLR'); // start -> menu
  const openRow = (i) => {
    const r = ROW(i);
    for (let k = 0; k < 3; k += 1) {
      adapter.handlePointer(r.x, r.y);
      adapter.tick(50);
      if (adapter.status().phase !== 'menu') break;
    }
  };
  openRow(2); adapter.paint();
  assert.equal(published.rop2TitleSel, 'help:0,0');
  adapter.handleKey('CLR');
  openRow(3); adapter.paint();
  assert.equal(published.rop2TitleSel, 'net:0,0');
  adapter.handleKey('CLR');
  openRow(4); adapter.paint();
  assert.equal(published.rop2TitleSel, 'cash:30,0');
  adapter.handleKey('CLR');
  openRow(5); adapter.paint();
  assert.equal(published.rop2TitleSel, 'quit:0');
});

test('menu entry shows row 0 static with a fresh counter — no select-in on entry (OnMsgOpen walk @0x63be0)', () => {
  const { adapter } = harness();
  // Immediate, zero ticks run: cursor row base 1, the rest base 3.
  assert.deepEqual(mainActions(adapter), [1, 7, 11, 15, 39, 19]);
  for (let k = 0; k < 29; k += 1) adapter.tick(50);
  assert.deepEqual(mainActions(adapter), [1, 7, 11, 15, 39, 19]); // 29 frames: still static
  adapter.tick(50);
  assert.equal(mainActions(adapter)[0], ROP2_MAIN_MENU_MOTION.actionFor(0, 2)); // 30th frame: pulse (action 2)
  for (let k = 0; k < 6; k += 1) adapter.tick(50);
  assert.deepEqual(mainActions(adapter), [1, 7, 11, 15, 39, 19]); // pulse ran its 6 cells, back to static
});

test('cursor change snaps the old row to static synchronously (changeMenuMot)', () => {
  const { adapter } = harness();
  const z4 = ROP2_MAIN_MENU_ROWS[4].zone;
  assert.equal(adapter.handlePointer(z4.x + 27, z4.y + 7), 'move');
  // Row 0 is already base 3 with ZERO ticks run (the old code snapped it on
  // the next tick, painting one stale animated frame).
  assert.deepEqual(mainActions(adapter), [3, 7, 11, 15, 36, 19]);
});

test('submenu close re-walks row motions; rows freeze while a submenu owns the screen', () => {
  const { adapter, openRow } = harness();
  openRow(2); // help
  assert.equal(adapter.status().phase, 'help');
  for (let k = 0; k < 100; k += 1) adapter.tick(50); // MenuFrame_Process is replaced: rows must not advance
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  // Cursor kept at 2, re-walked static: actionFor(2,1) = 1 + 2*4 = 9.
  assert.deepEqual(mainActions(adapter), [3, 7, 9, 15, 39, 19]);
  for (let k = 0; k < 29; k += 1) adapter.tick(50);
  assert.deepEqual(mainActions(adapter), [3, 7, 9, 15, 39, 19]); // fresh counter: no early pulse
  adapter.tick(50);
  assert.equal(mainActions(adapter)[2], ROP2_MAIN_MENU_MOTION.actionFor(2, 2)); // 30th frame: row-2 pulse (10)
});

test('start-menu CLR re-walks too (StartMenu CLR -> MenuFrame_OnMsgOpen(0))', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(0), 'activate-start-menu');
  for (let k = 0; k < 40; k += 1) adapter.tick(50);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  assert.deepEqual(mainActions(adapter), [1, 7, 11, 15, 39, 19]); // cursor 0, static, fresh counter
});

test('subtitle strip cell advances per frame only in strip-drawing phases (including cash state 30)', () => {
  // A save exists: the continue popup only opens over a real save file
  // (Continue_OnMsgOpen @0x74ed8 — with no file every load row starts a new
  // game directly), and the start cursor then seeds on row 1 (@0x75194).
  const { adapter, openRow } = harness({ hasSave: true });
  const stripCell = () => adapter.plan().draws.find((d) => d.kind === 'sprite')?.cell ?? null;
  assert.equal(openRow(0), 'activate-start-menu');
  assert.equal(stripCell(), 0);
  adapter.tick(50);
  assert.deepEqual([stripCell(), adapter.status().subCell], [0, 1]);
  assert.equal(adapter.handlePointer(120, 178), 'confirm:continue'); // cursor row 1: one tap
  adapter.tick(50);
  assert.deepEqual([stripCell(), adapter.status().subCell], [1, 2]);
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // confirm -> start
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // start -> menu
  const frozen = adapter.status().subCell;
  adapter.tick(50);
  assert.equal(adapter.status().subCell, frozen); // menu draws no strip: frozen
  assert.equal(openRow(2), 'activate-help-menu');
  adapter.tick(50);
  assert.deepEqual([stripCell(), adapter.status().subCell], [frozen, (frozen + 1) % 16]);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(openRow(3), 'activate-net-menu');
  adapter.tick(50);
  assert.deepEqual([stripCell(), adapter.status().subCell], [(frozen + 1) % 16, (frozen + 2) % 16]);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(openRow(5), 'activate-quit-app');
  const q = adapter.status().subCell;
  adapter.tick(50);
  assert.equal(adapter.status().subCell, q); // quit draws no strip: frozen
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(openRow(4), 'activate-cash-shop');
  const c = adapter.status().subCell;
  adapter.tick(50);
  assert.equal(adapter.status().subCell, (c + 1) % 16); // state 30 draws subtitle 10
  assert.equal(stripCell(), c);
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  let frozenCash = adapter.status().subCell;
  adapter.tick(50);
  assert.equal(adapter.status().subCell, (frozenCash + 1) % 16); // states 31-35 draw subtitle 10 too (drawCash @0x6b164 runs before the state switch)
  assert.equal(stripCell(), frozenCash);
  for (const step of ['cash-confirm-a', 'cash-confirm-b']) {
    assert.equal(adapter.handleKey('OK'), step);
    frozenCash = adapter.status().subCell;
    adapter.tick(50);
    assert.equal(adapter.status().subCell, (frozenCash + 1) % 16);
    assert.equal(stripCell(), frozenCash);
  }
  // 34 opens on No (ChangeNetState(34) @0x6aa08 writes 0): select Yes, then
  // the request parks in NetMenu state 2, which draws NO subtitle strip.
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'cash-attempt');
  frozenCash = adapter.status().subCell;
  adapter.tick(50);
  assert.equal(adapter.status().subCell, frozenCash, 'state 2 connecting draws no strip');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'success'); // 37/38 draws subtitle 10 again
  assert.equal(adapter.status().subCell, (frozenCash + 1) % 16);
  assert.equal(stripCell(), frozenCash);
});

test('S07-10: GameMenu_drawSubMenuTitle @0x46e28 draws current cell before advance; first 17 frames paint 0..15, 0', () => {
  const { adapter, openRow } = harness({ hasSave: true });
  openRow(0); // enter start menu
  const painted = [];
  for (let i = 0; i < 17; i += 1) {
    adapter.tick(50);
    painted.push(adapter.plan().draws.find((d) => d.kind === 'sprite')?.cell);
  }
  assert.deepEqual(painted, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0]);
});

test('S07-02: Title_Render @0x3863c draws current cell before advance; intro 0,0,1,1 at ticks 1..4; tick 40 draws intro 19', () => {
  const adapter = createRoP2TitleAdapter({ gameTickMs: 50 });
  adapter.mount();
  const cells = [];
  for (let i = 1; i <= 4; i += 1) {
    adapter.tick(50);
    cells.push(adapter.plan().cell);
  }
  // Native draws cells 0,0,1,1 at MainFrame ticks 1,2,3,4 (Title_Render @0x38698/0x386cc draw before 0x38730 ++):
  assert.deepEqual(cells, [0, 0, 1, 1]);

  for (let i = 5; i <= 40; i += 1) {
    adapter.tick(50);
  }
  // Tick 40 still draws intro cell 19, overlays not yet present:
  const plan40 = adapter.plan();
  assert.equal(plan40.mot, 0, 'tick 40 paints intro cell 19');
  assert.equal(plan40.cell, 19);
  assert.equal(plan40.draws.some((d) => d.kind === 'text'), false, 'intro draws no prompt overlays');

  // Tick 41 paints idle cell 0 with prompt:
  adapter.tick(50);
  const plan41 = adapter.plan();
  assert.equal(plan41.mot, 1, 'tick 41 paints idle cell 0');
  assert.equal(plan41.cell, 0);
  assert.equal(plan41.draws.some((d) => d.kind === 'text'), true, 'idle draws prompt overlays');

  // Exit handoff: tap to exit; tick 19 after tap (frame 60) still paints outgoing exit frame (cell 9), then transitions to menu on tick 20:
  adapter.handlePointer(120, 200); // tap to exit
  for (let i = 1; i <= 18; i += 1) {
    adapter.tick(50);
  }
  const planExit18 = adapter.plan();
  assert.equal(planExit18.mot, 2, 'exit mot 2');

  adapter.tick(50); // tick 19 after tap (frame 60)
  const planExit19 = adapter.plan();
  assert.equal(planExit19.mot, 2, 'tick 19 paints outgoing exit cell 9');
  assert.equal(planExit19.cell, 9);
  assert.equal(adapter.status().phase, 'title');

  adapter.tick(50); // tick 20 after tap (frame 61) runs LoadFrame(5) -> MenuFrame_OnMsgOpen + MenuFrame_Render
  assert.equal(adapter.status().phase, 'menu');
  // S07-V01: timerCB @0x68c60 runs LoadFrame_Process (lw5 -> MenuFrame_OnMsgOpen @0x63bb0)
  // and MainFrame_Render (MenuFrame_Render @0x63e24) on that same callback.
  assert.equal(adapter.plan().kind, 'rop2-main-menu');
});

test('S07-05: MainFrame_setTouchPoint @0x5be18 latches one touch per frame and drops rapid zero-frame taps', () => {
  const { adapter } = harness();
  // We are at main menu phase with cursor on 0
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 0);

  // First tap on row 1 (options) moves cursor from 0 to 1
  const row1 = ROW(1);
  assert.equal(adapter.handlePointer(row1.x, row1.y), 'move');
  assert.equal(adapter.status().cursor, 1);

  // A rapid second tap in the exact same event turn (no tick(50) in between) is dropped
  assert.equal(adapter.handlePointer(row1.x, row1.y), 'dropped');
  assert.equal(adapter.status().cursor, 1);

  // After a tick(50), the pending touch is cleared, so the next tap activates
  adapter.tick(50);
  assert.equal(adapter.handlePointer(row1.x, row1.y), 'activate:options');
});

test('S07-14: paintRoP2TitlePlan centers text with rop2HfGetWidth odd advance bias (HF_GetWidth2 @0x523cc, HF_DrawTextAnchorH @0x55f00)', () => {
  const plan = {
    kind: 'test',
    draws: [
      { kind: 'text', text: '예', x: 120, y: 100, mode: 'center', color: '#ffffff' },
      { kind: 'text', text: '아니오', x: 120, y: 120, mode: 'center', color: '#ffffff' },
      { kind: 'text', text: '불러오기', x: 120, y: 140, mode: 'center', color: '#ffffff' },
    ],
  };
  const fakeCtx = { save: () => {}, restore: () => {}, fillStyle: '', textBaseline: '', fillText: () => {} };
  const { audit } = paintRoP2TitlePlan(fakeCtx, plan, {});
  const texts = audit.filter((a) => a.kind === 'text');
  // '예': native width 12, 120 - 6 = 114 (port previously 115)
  // '아니오': native width 34, 120 - 17 = 103 (port previously 104)
  // '불러오기': native width 45, 120 - 22 = 98 (port previously 98)
  assert.deepEqual(texts.map((t) => [t.text, t.x]), [
    ['예', 114],
    ['아니오', 103],
    ['불러오기', 98],
  ]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-hub-children-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-hub-children-faithful", async () => {
/** Pack-2 collection-hub CHILDREN vs NATIVE — EndMenu (S=9), Char (S=7),
 *  Keyword detail (S=8). Paint + touch, one-for-one against the guest.
 *
 *  READ-ONLY job: no src/ edits, no browser, no images. Native words read from
 *  the shipped guest binary (VA == file offset, same convention as
 *  rop2-collection-faithful.test.js):
 *    .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *  Disassembly via .analysis/rop2/tools/disasm2.py; full reasoning in
 *  .analysis/rop2/hub-children-faithful.md.
 *
 *  DEFECT pins were GREEN by design (they asserted the port's wrong values);
 *  E1-E7, C1, K1 are now FIXED (moved forward — each carries a
 *  `move back means` line stating the reverted value that must turn the pin
 *  red again). E8 moved with the sibling gameover/terminal landing
 *  (`src/game/registry.js` maxId 29 — read, not edited here); the EndMenu
 *  paint caps at 30 regardless so phantom ids could never paint.
 *
 *  NEW vs existing suites: tests/rop2-collection-faithful.test.js covers the
 *  hub SHELL only (3-row section menu, its touch/keys/open, D1-D6) — nothing
 *  about the three children. tests/keyword-collection-faithful.test.js covers
 *  the keyword LIST gate (+ the gallery HOLE pin) — never the detail paint.
 *  tests/rop2-gameover-endings-faithful.test.js covers the op70 writer + the
 *  bit/count readers — never their paint/touch consumers pinned here.
 *  tests/rop2-collection.test.js covers the grant only. CharMenu/KeywordDscMenu
 *  geometries re-cited from src/render/rop2/menu.js are marked REFERENCE (the
 *  leaves pass pinned them); the hub-routing mismatches are NEW.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const hex = (v) => `0x${v.toString(16)}`;
const callees = (lo, hi) => {
  const out = [];
  for (let a = lo; a < hi; a += 4) {
    const w = u32(a);
    if (w >>> 24 === 0xeb) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      out.push(hex((a + 8 + (off << 2)) >>> 0));
    }
  }
  return out;
};

/** Headless hub: 30 endings / 3 keywords / 2 chars / 2 profiles, empty banks.
 *  No switch banks on the stub game (degraded session: gates list-all). */
function makeHub() {
  const content = {
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `e${id}`, outline: `o${id}`, subject: `s${id}` })),
    keywords: [
      { id: 0, category: 0, roomIdx: 0, subject: 'k0', dsc: 'd0' },
      { id: 1, category: 0, roomIdx: 0, subject: 'k1', dsc: 'd1' },
      { id: 2, category: 1, roomIdx: 1, subject: 'k2', dsc: 'd2' },
    ],
    chars: [
      { id: 0, name: 'c0', job: 'j0', age: 20, sex: 0, height: 160 },
      { id: 1, name: 'c1', job: 'j1', age: 21, sex: 1, height: 161 },
    ],
    profiles: [
      { id: 0, char: 0, subject: 'p0', dsc: 'pd0' },
      { id: 1, char: 0, subject: 'p1', dsc: 'pd1' },
    ],
    textBanks: {},
  };
  content.keywordById = new Map(content.keywords.map((r) => [r.id, r]));
  content.charById = new Map(content.chars.map((r) => [r.id, r]));
  content.profileById = new Map(content.profiles.map((r) => [r.id, r]));
  content.itemById = new Map();
  content.roomTitleByMap = new Map();
  const game = { itemSlots: [], collSwitch: 0 };
  const hub = createRoP2CollectionHubAdapter({
    content: () => content,
    session: {
      saveGameState: () => game,
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    },
  });
  assert.equal(hub.mount(), true, 'hub mounts over the stub catalog');
  return hub;
}

/* ================= native entries ================= */

test('native entries: EndMenu x6 / EndDscMenu x6 / Char x5 / KeywordDsc x7 / readers', () => {
  assert.equal(hex(u32(0x73944)), '0xe92d41f0', 'push @0x73944 (EndMenu_Render)');
  assert.equal(hex(u32(0x73424)), '0xe92d4010', 'push @0x73424 (EndMenu_checkTouchPoint)');
  assert.equal(hex(u32(0x73624)), '0xe92d4ff0', 'push @0x73624 (EndMenu_drawBg)');
  assert.equal(hex(u32(0x734f4)), '0xe92d4010', 'push @0x734f4 (EndMenu_OnMsgOpen)');
  assert.equal(hex(u32(0x734b4)), '0xe59fc030', 'ldr ip @0x734b4 (EndMenu_init)');
  assert.equal(hex(u32(0x74384)), '0xe59f3098', 'ldr r3 @0x74384 (EndMenu_KeyPressed)');
  assert.equal(hex(u32(0x731f0)), '0xe92d4010', 'push @0x731f0 (EndDscMenu_OnMsgOpen)');
  assert.equal(hex(u32(0x73254)), '0xe59f312c', 'ldr r3 @0x73254 (EndDscMenu_drawText)');
  assert.equal(hex(u32(0x73394)), '0xe92d4010', 'push @0x73394 (EndDscMenu_checkTouchPoint)');
  assert.equal(hex(u32(0x733dc)), '0xe92d4010', 'push @0x733dc (EndDscMenu_Render)');
  assert.equal(hex(u32(0x73584)), '0xe92d4070', 'push @0x73584 (EndDscMenu_KeyPressed)');
  assert.equal(hex(u32(0x73144)), '0xe59f309c', 'ldr r3 @0x73144 (EndDscMenu_selectKeyword)');
  assert.equal(hex(u32(0x2fe8c)), '0xe92d4070', 'push @0x2fe8c (CharMenu_init, S=7 child)');
  assert.equal(hex(u32(0x2f664)), '0xe92d4ff0', 'push @0x2f664 (CharMenu_checkTouchPoint)');
  assert.equal(hex(u32(0x2f874)), '0xe92d4ff0', 'push @0x2f874 (CharMenu_drawBg)');
  assert.equal(hex(u32(0x2fabc)), '0xe92d4010', 'push @0x2fabc (CharMenu_OnMsgOpen)');
  assert.equal(hex(u32(0x2fd0c)), '0xe92d41f0', 'push @0x2fd0c (CharMenu_Render)');
  assert.equal(hex(u32(0x58ff8)), '0xe92d4ff0', 'push @0x58ff8 (KeywordDscMenu_drawBg)');
  assert.equal(hex(u32(0x59618)), '0xe92d4ff0', 'push @0x59618 (KeywordDscMenu_drawText)');
  assert.equal(hex(u32(0x5980c)), '0xe92d4ff0', 'push @0x5980c (KeywordDscMenu_Render)');
  assert.equal(hex(u32(0x58dd4)), '0xe59f30c8', 'ldr r3 @0x58dd4 (KeywordDscMenu_checkTouchPoint)');
  assert.equal(hex(u32(0x58ebc)), '0xe92d4070', 'push @0x58ebc (KeywordDscMenu_selectKeyword)');
  assert.equal(hex(u32(0x59410)), '0xe92d4070', 'push @0x59410 (KeywordDscMenu_OnMsgOpen)');
  assert.equal(hex(u32(0x5af10)), '0xe92d41f0', 'push @0x5af10 (KeywordDscMenu_KeyPressed)');
  assert.equal(hex(u32(0x40208)), '0xe59f301c', 'ldr r3 @0x40208 (getSwitchEnd)');
  assert.equal(hex(u32(0x40218)), '0xe2002007', 'and r2,r0,#7 @0x40218 (bit = id&7)');
  assert.equal(hex(u32(0x40234)), '0xe59f104c', 'ldr r1 @0x40234 (getOpenEndCnt)');
  assert.equal(hex(u32(0x40274)), '0xe352041e', 'cmp r2,#0x1e000000 @0x40274 (exactly 30)');
});

/* ================= PC+8: checked, absent in the children ================= */

test('PC+8 applied: no addls dispatch in any child range — routing is cmp/beq chains', () => {
  const ranges = [
    [0x73424, 0x734b4], [0x734b4, 0x73624], [0x73624, 0x73944],
    [0x73944, 0x73a68], [0x74384, 0x7442c], [0x73144, 0x731f0],
    [0x731f0, 0x73394], [0x73394, 0x73584], [0x73584, 0x73624],
  ];
  for (const [lo, hi] of ranges) {
    for (let a = lo; a < hi; a += 4) {
      assert.notEqual(u32(a) & 0xfff0ff00, 0x908ff100,
        `no addls pc @${hex(a)} (the addls+4-is-DEFAULT rule is applied on the parent tables, verified unneeded here)`);
    }
  }
});

/* ================= E1: 30 cells one page vs 8/page ================= */

test('FIXED E1: grid is setMenu(4,8,30) + setPage(32) = one page, 30 cells (was 8/page)', () => {
  assert.equal(hex(u32(0x734c8)), '0xe3a01004', 'mov r1,#4 @0x734c8 (4 rows)');
  assert.equal(hex(u32(0x734cc)), '0xe3a02008', 'mov r2,#8 @0x734cc (8 cols)');
  assert.equal(hex(u32(0x734d4)), '0xe3a0301e', 'mov r3,#0x1e @0x734d4 (30 total)');
  assert.equal(hex(u32(0x734e0)), '0xe3a01020', 'mov r1,#0x20 @0x734e0 (setPage 32 → pageCount 1)');
  // Port (fixed): move back means rowsPerPage 8 + window math paging.
  assert.equal(ROP2_COLLECTION_ENDMENU.cols, 8, 'move back means paged text rows');
  assert.equal(ROP2_COLLECTION_ENDMENU.rows, 4, 'move back means paged text rows');
  assert.equal(ROP2_COLLECTION_ENDMENU.total, 30, 'move back means 32-cell id space');
  assert.equal(ROP2_COLLECTION_ENDMENU.pageSize, 32, 'move back means 8-per-page');
  // All 30 cells hittable without paging; capacity-32 slots 30/31 are not.
  for (const id of [0, 7, 8, 29]) {
    const col = id % 8;
    const row = Math.floor(id / 8);
    assert.equal(collectionEndCellAt(26 + col * 24 + 10, 167 + row * 23 + 10), id, `cell ${id} hittable, no paging`);
  }
  assert.equal(ROP2_COLLECTION_GALLERY.rowsPerPage, 8, 'LEGACY shim (sibling HOLE pin owns it)');
  assert.deepEqual(collectionGalleryWindow(29, 30), { page: 3, pages: 4, start: 24, per: 8 },
    'LEGACY shim window math (no live flow pages)');
});

/* ================= E2: grid geometry ================= */

test('FIXED E2: icon grid (26,167) pitch 24/23 cell 21x21 (was text rows x36,w168,h18,y132+28i)', () => {
  assert.equal(hex(u32(0x73708)), '0xe245505e', 'sub r5,r5,#0x5e @0x73708 (x0 = CX-94 = 26)');
  assert.equal(hex(u32(0x736c0)), '0xe2422021', 'sub r2,r2,#0x21 @0x736c0 (y0 = CY-33 = 167)');
  assert.equal(hex(u32(0x73784)), '0xe2855018', 'add r5,r5,#0x18 @0x73784 (pitchX 24)');
  assert.equal(hex(u32(0x737c4)), '0xe2812017', 'add r2,r2,#0x17 @0x737c4 (pitchY 23)');
  assert.equal(hex(u32(0x73514)), '0xe3a01015', 'mov r1,#0x15 @0x73514 (cell 21)');
  assert.equal(hex(u32(0x73518)), '0xe1a02001', 'mov r2,r1 @0x73518 (cell 21x21)');
  assert.equal(hex(u32(0x73520)), '0xe3a0c017', 'mov ip,#0x17 @0x73520 (pitchY 23)');
  assert.equal(hex(u32(0x73524)), '0xe3a03018', 'mov r3,#0x18 @0x73524 (pitchX 24)');
  assert.equal(hex(u32(0x7352c)), '0xebffb8b5', 'bl setTouchZone @0x7352c');
  // Port (fixed): move back means the 168x18 text rect / (36,168,18) zone.
  assert.equal(ROP2_COLLECTION_ENDMENU.x0, 26, 'move back means gallery x0');
  assert.equal(ROP2_COLLECTION_ENDMENU.y0, 167, 'move back means gallery y0 132');
  assert.equal(ROP2_COLLECTION_ENDMENU.pitchX, 24, 'move back means step-28 rows');
  assert.equal(ROP2_COLLECTION_ENDMENU.pitchY, 23, 'move back means step-28 rows');
  assert.equal(ROP2_COLLECTION_ENDMENU.cell, 21, 'move back means 168x18 text cells');
  assert.deepEqual({ ...ROP2_COLLECTION_GALLERY.rect }, { centreX: 120, w: 168, h: 18, anchor: 0x11 },
    'LEGACY shim rect (native: 21x21 icon cells)');
  assert.deepEqual({ ...ROP2_COLLECTION_GALLERY.zone }, { x: 36, w: 168, h: 18 },
    'LEGACY shim zone (native touch (26,167,24,23) via ProcessTouchTable)');
});

/* ================= E3: per-cell lock reader ================= */

test('FIXED E3: per-cell getSwitchEnd → drawIcon switch 3/0 (was bare titles, no lock art)', () => {
  assert.equal(hex(u32(0x73738)), '0xebff32b2', 'bl getSwitchEnd @0x73738 (per cell)');
  assert.equal(hex(u32(0x73760)), '0x13a03000', 'movne r3,#0 @0x73760 (not selected)');
  assert.equal(hex(u32(0x73764)), '0x3a03001', 'moveq r3,#1 @0x73764 (selected)');
  assert.equal(hex(u32(0x7376c)), '0x3a00003', 'moveq r0,#3 @0x7376c (open → drawIcon switch 3)');
  assert.equal(hex(u32(0x73770)), '0x13a00000', 'movne r0,#0 @0x73770 (locked → drawIcon switch 0)');
  assert.equal(hex(u32(0x73788)), '0xebff98e2', 'bl drawIcon @0x73788 (KeywordMenu_drawIcon)');
  assert.deepEqual(callees(0x73624, 0x73944), [
    '0x6152c', '0x6155c', '0x6176c', '0x40208', '0x59b18', '0x62270', '0x40208',
    '0x41e08', '0x628cc', '0x52c50', '0x6125c', '0x62c28', '0x594e8', '0x52c50',
    '0x41df4', '0x56858', '0x75c38',
  ], 'exact drawBg callee set (any new bl = a new reader to vet)');
  // r0=3/0 is drawIcon's SWITCH VALUE, not an art child (sweep re-decode):
  // sw0 → GMEM-0 dot @cell+(4,6); sw3 → roundRect bg + CMENU 15 + cursor.
  const cells = Array.from({ length: 30 }, (_, i) => ({ title: `e${i}`, open: i < 7 }));
  const plan = describeRoP2CollectionDraw({ view: 'endmenu', heading: 'H', cells, sel: 0 });
  const icons = plan.draws.filter((d) => d.kind === 'kw-icon');
  assert.equal(icons.length, 30, 'move back means bare title rows (no per-cell art)');
  const dots = icons.filter((d) => d.bank === 'GMEM' && d.child === 0);
  assert.equal(dots.length, 23, 'move back means locked cells draw icon art instead of the dot');
  assert.deepEqual([dots[0].x, dots[0].y], [26 + 7 * 24 + 4, 167 + 6], 'move back means dot off cell+(4,6)');
  const acquired = icons.filter((d) => d.bank === 'CMENU' && d.child === 15);
  assert.equal(acquired.length, 7, 'move back means open cells draw the locked dot');
  assert.ok(plan.draws.some((d) => d.kind === 'kw-cursor' && d.cell === 0 && d.x === 26 - 4 && d.y === 167 - 1),
    'move back means no CMENU-4 cursor on the selected cell');
  assert.equal(plan.draws.filter((d) => d.kind === 'kw-rect').length, 30, 'move back means no cell bg tint');
  assert.ok(!plan.draws.some((d) => d.kind === 'kw-badge'), 'move back means endings badge (badge needs sw==2)');
});

/* ================= E4: header ================= */

test('FIXED E4: header Text(4,13)+Text(4,21)+count/30 at y142 + frame (was caller-string at y106)', () => {
  assert.equal(hex(u32(0x739b8)), '0xe3a0100d', 'mov r1,#0xd @0x739b8 (Text bank4 id 13)');
  assert.equal(hex(u32(0x739c4)), '0xe3a01015', 'mov r1,#0x15 @0x739c4 (id 21)');
  assert.equal(hex(u32(0x739d8)), '0xebff3215', 'bl getOpenEndCnt @0x739d8');
  assert.equal(hex(u32(0x739ec)), '0xe3a0c01e', 'mov ip,#0x1e @0x739ec (header total 30)');
  assert.equal(hex(u32(0x73a04)), '0xeb00249b', 'bl sprintk @0x73a04');
  assert.equal(hex(u32(0x73a1c)), '0xe247703a', 'sub r7,r7,#0x3a @0x73a1c (header y CY-58=142)');
  assert.equal(hex(u32(0x7397c)), '0xe2400052', 'sub r0,r0,#0x52 @0x7397c (frame x CX-82=38)');
  assert.equal(hex(u32(0x73984)), '0xe241103f', 'sub r1,r1,#0x3f @0x73984 (frame y CY-63=137)');
  assert.equal(hex(u32(0x7396c)), '0xe3a020a4', 'mov r2,#0xa4 @0x7396c (frame w 164)');
  assert.equal(hex(u32(0x73990)), '0xe3a03014', 'mov r3,#0x14 @0x73990 (frame h 20)');
  assert.deepEqual(callees(0x73944, 0x73a68), [
    '0x47fd4', '0x46e28', '0x627bc', '0x52c50', '0x75c38', '0x75c38', '0x40234',
    '0x7cc78', '0x75c64', '0x55f00', '0x73624', '0x4738c', '0x5bf60',
  ], 'exact Render callee set (no audio callee anywhere)');
  const cells = Array.from({ length: 30 }, (_, i) => ({ title: `e${i}`, open: i < 7 }));
  const plan = describeRoP2CollectionDraw({ view: 'endmenu', heading: 'H', cells, sel: 0 });
  const head = plan.draws.find((d) => d.kind === 'text' && d.text === 'H 7/30');
  assert.equal(head.y, 142, 'move back means caller-string header at y106 with no count');
  assert.ok(plan.draws.some((d) => d.kind === 'frame' && d.x === 38 && d.y === 137 && d.w === 164 && d.h === 20),
    'move back means no (38,137,164,20) header frame');
  assert.deepEqual([...ROP2_COLLECTION_ENDMENU.header.bankIds], [13, 21], 'move back means no bank-4 header ids');
});

/* ================= E5: footer + scrollbar ================= */

test('FIXED E5: selected-cell footer dscBox+edgeBox+title@281+subject@355, NO scrollbar on one page (was y167 text over the grid + a phantom bar)', () => {
  assert.equal(hex(u32(0x73828)), '0xebff3276', 'bl getSwitchEnd @0x73828 (selected cell)');
  assert.equal(hex(u32(0x7391c)), '0xe3a00004', 'mov r0,#4 @0x7391c (locked: bank 4)');
  assert.equal(hex(u32(0x73920)), '0xe3a01014', 'mov r1,#0x14 @0x73920 (locked: id 20)');
  assert.equal(hex(u32(0x73924)), '0xeb0008c3', 'bl Text_getText @0x73924 (→0x75c38)');
  assert.equal(hex(u32(0x73838)), '0xebff3972', 'bl getEndTitle @0x73838 (open footer)');
  assert.equal(hex(u32(0x738d4)), '0xebff9703', 'bl drawTitle @0x738d4');
  assert.equal(hex(u32(0x738e4)), '0xebff3942', 'bl getEndSubject @0x738e4');
  assert.equal(hex(u32(0x73910)), '0xebff8bd0', 'bl DrawTextAnchor @0x73910');
  assert.equal(hex(u32(0x737f4)), '0xe2830066', 'add r0,r3,#0x66 @0x737f4 (scrollbar x CX+102=222)');
  assert.equal(hex(u32(0x737f8)), '0xe24c1028', 'sub r1,ip,#0x28 @0x737f8 (scrollbar y CY-40=160)');
  assert.equal(hex(u32(0x73810)), '0xe3a0c059', 'mov ip,#0x59 @0x73810 (scrollbar len 89)');
  assert.equal(hex(u32(0x737e4)), '0xe3520001', 'cmp r2,#1 @0x737e4 (scrollbar iff pageCount > 1)');
  assert.equal(hex(u32(0x737e8)), '0xda00000c', 'ble @0x737e8 (one page skips the bar)');
  const cells = Array.from({ length: 30 }, (_, i) => ({ title: `e${i}`, subject: `s${i}`, open: i !== 3 }));
  const locked = describeRoP2CollectionDraw({ view: 'endmenu', heading: 'H', cells, sel: 3, lockedLabel: 'L' });
  const lockedTitle = locked.draws.find((d) => d.kind === 'num-title');
  assert.equal(lockedTitle.text, 'L', 'move back means no locked Text(4,20) footer on the selected locked cell');
  assert.equal(lockedTitle.y, 281, 'move back means locked footer scribbled over grid row 0');
  assert.deepEqual([locked.draws.find((d) => d.kind === 'edge-box').x, locked.draws.find((d) => d.kind === 'edge-box').y], [120, 277], 'move back means no (52,277,136,18) edge box');
  assert.equal(locked.draws.find((d) => d.kind === 'text' && d.y === 355).text, 's3', 'move back means locked cells hide the subject (native draws it @0x738e4)');
  assert.ok(locked.draws.some((d) => d.kind === 'dsc-box' && d.y === 346), 'move back means no dscBox(346)');
  const openPlan = describeRoP2CollectionDraw({ view: 'endmenu', heading: 'H', cells, sel: 0 });
  const openTitle = openPlan.draws.find((d) => d.kind === 'num-title');
  assert.equal(openTitle.text, 'e0', 'move back means no open title footer on the selected open cell');
  assert.equal(openTitle.y, 281, 'move back means open footer scribbled over grid row 0');
  assert.ok(!openPlan.draws.some((d) => d.kind === 'scrollbar'), 'move back means a phantom scrollbar on the single page');
  assert.deepEqual({ ...ROP2_COLLECTION_ENDMENU.scrollbar }, { x: 222, y: 160, len: 89 },
    'scrollbar geometry stays for the >1-page gate (unused here)');
});

/* ================= E6+E7: touch / keys / 30-vs-32 ================= */

test('FIXED E6: touch = subtitle→CLR synth + ProcessTouchTable(26,167,24,23), no close band', () => {
  assert.equal(hex(u32(0x7342c)), '0xebff4a49', 'bl selectSubTitle @0x7342c (tested FIRST)');
  assert.equal(hex(u32(0x73440)), '0xebffb9f8', 'bl selectClear @0x73440');
  assert.equal(hex(u32(0x73474)), '0xe2422021', 'sub r2,r2,#0x21 @0x73474 (y0 167)');
  assert.equal(hex(u32(0x73478)), '0xe241105e', 'sub r1,r1,#0x5e @0x73478 (x0 26)');
  assert.equal(hex(u32(0x7345c)), '0xe3a0c017', 'mov ip,#0x17 @0x7345c (pitchY 23)');
  assert.equal(hex(u32(0x73484)), '0xe3a03018', 'mov r3,#0x18 @0x73484 (pitchX 24)');
  assert.equal(hex(u32(0x73494)), '0xebffb90f', 'bl ProcessTouchTable @0x73494 (→0x618d8)');
  assert.equal(hex(u32(0x7349c)), '0xe3e0000f', 'mvn r0,#0xf @0x7349c (subtitle tap synthesises key −16)');
  assert.equal(hex(u32(0x734a0)), '0xebffa0e3', 'bl KeyPressed @0x734a0');
  assert.deepEqual(callees(0x73424, 0x734a8), ['0x45d58', '0x61c28', '0x618d8', '0x5b834'],
    'touch callees: no cancel-band test exists');
  // Port (fixed): move back means gallery-zone hits here.
  assert.equal(collectionEndCellAt(26 + 10, 167 + 10), 0, 'move back means cell 0 unreachable');
  assert.equal(collectionEndCellAt(26 + 5 * 24 + 10, 167 + 3 * 23 + 10), 29, 'move back means last cell unreachable');
  assert.equal(collectionEndCellAt(26 + 7 * 24 + 10, 167 + 3 * 23 + 10), -1, 'move back means phantom slot 31 hittable');
  assert.equal(collectionEndCellAt(26 + 7 * 24 + 22, 167 + 10), -1, 'move back means pitch gutter hits a cell');
  assert.equal(collectionEndCellAt(26 + 10, 167 + 4 * 23), -1, 'move back means phantom row 4 (ids 30/31) hittable');
});

test('FIXED E7: keys — OK ungated to EndDsc detail, CLR straight back to the hub', () => {
  assert.equal(hex(u32(0x74388)), '0xe3700001', 'cmn r0,#1 @0x74388 (UP −1)');
  assert.equal(hex(u32(0x743ec)), '0xe3700005', 'cmn r0,#5 @0x743ec (OK −5)');
  assert.equal(hex(u32(0x743e4)), '0xe3700010', 'cmn r0,#0x10 @0x743e4 (CLR −16)');
  assert.equal(hex(u32(0x743c0)), '0xebffb4b2', 'bl keyUpDownRow @0x743c0 (→0x61690)');
  assert.equal(hex(u32(0x74414)), '0xeaffb3b6', 'b keyLeftRight @0x74414 (→0x612f4)');
  assert.equal(hex(u32(0x74404)), '0xeafffb79', 'b EndDscMenu_OnMsgOpen @0x74404 (no lock gate on OK)');
  assert.equal(hex(u32(0x74420)), '0xeaffffa4', 'b Collection_OnMsgOpen @0x74420 (CLR → hub, not StartMenu)');
  // Port (fixed): move back means the gallery/detail cascade here.
  assert.deepEqual(collectionSelectTarget(0), { cursor: 0, state: 9, menu: 'endmenu' }, 'move back means cursor 0 misses EndMenu');
  assert.deepEqual(collectionSelectTarget(1), { cursor: 1, state: 7, menu: 'char' }, 'move back means cursor 1 misses CharMenu');
  assert.deepEqual(collectionSelectTarget(2), { cursor: 2, state: 8, menu: 'keyword' }, 'move back means cursor 2 misses KeywordMenu');
  const hub = makeHub();
  assert.equal(hub.status().view, 'main', 'open lands on the hub list');
  assert.equal(hub.handleKey('OK'), 'endmenu:open', 'cursor-0 OK opens EndMenu (S=9)');
  assert.equal(hub.handleKey('OK'), 'detail:open', 'EndMenu OK opens EndDsc UNGATED');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'detail CLR steps back to EndMenu');
  assert.equal(hub.status().view, 'endmenu', 'CLR lands on the hub child, not StartMenu');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'EndMenu CLR steps back to the hub');
  assert.equal(hub.status().view, 'main', 'hub list restored');
});

test('FIXED E8 (30-vs-32): every native reader stops at 30; the port id space holds 30', () => {
  assert.equal(hex(u32(0x40274)), '0xe352041e', 'getOpenEndCnt bound: exactly ids 0..29');
  assert.equal(hex(u32(0x739ec)), '0xe3a0c01e', 'header total 30 re-cited');
  assert.equal(hex(u32(0x734d4)), '0xe3a0301e', 'grid population 30 re-cited');
  // Port (was pinned wrong → GREEN; fixed with the registry): maxId 29 (ids 0..29).
  // Move-back-means line: if maxId ever reads 31 again, phantom ids 30/31
  // are back — fix src/game/registry.js, not this assertion.
  assert.equal(ROP2_PACK.endings.maxId, 29, 'FIXED: ids 0..29, no phantom 30/31');
  assert.equal(ROP2_PACK.endings.count, 30, 'count agrees; the id space does not');
});

/* ================= Char (S=7): routing + init vs hub text-gallery ================= */

test('char routing: Collection_select(1) → CharMenu_init + CharMenu_OnMsgOpen (S=7)', () => {
  assert.equal(hex(u32(0x744a0)), '0xe3a02007', 'mov r2,#7 @0x744a0 (state S=7)');
  assert.equal(hex(u32(0x744a8)), '0xebfeee77', 'bl CharMenu_init @0x744a8 (→0x2fe8c)');
  assert.equal(hex(u32(0x744b0)), '0xebfeed81', 'bl CharMenu_OnMsgOpen @0x744b0 (→0x2fabc)');
  assert.equal(hex(u32(0x2fec0)), '0xeb0042d6', 'bl getCountEnableChar @0x2fec0 (→0x40a20: enabled-only rows)');
  assert.equal(hex(u32(0x2fed4)), '0xe3a02001', 'mov r2,#1 @0x2fed4 (1 col)');
  assert.equal(hex(u32(0x2fee0)), '0xe3a01009', 'mov r1,#9 @0x2fee0 (setPage 9)');
});

test('FIXED C1: hub cursor-1 routes to the notebook CharMenu leaf (was an 8/page name gallery)', () => {
  // REFERENCE (leaves pass pinned these; re-cited, not new): the leaf the hub must route to.
  assert.equal(ROP2_LEAF_GEOMETRY.char.perPage, 9, 'REFERENCE: CharMenu 9/page');
  assert.deepEqual(
    [ROP2_MENU_GEOMETRY.charRows.y0, ROP2_MENU_GEOMETRY.charRows.step,
      ROP2_MENU_GEOMETRY.charRows.xNormal, ROP2_MENU_GEOMETRY.charRows.wNormal,
      ROP2_MENU_GEOMETRY.charRows.h],
    [150, 19, 50, 141, 15], 'REFERENCE: pill rows (150+19i, x50 w141)');
  assert.deepEqual([...ROP2_COLLECTION_SECTIONS], ['chars', 'keywords', 'endings'],
    'hub section order (row-0 label order unverified: bank-4 15/16/17 unread)');
  // Port (fixed): move back means the char text-gallery here.
  const hub = makeHub();
  hub.handleKey('down'); // cursor 0 → 1
  assert.equal(hub.handleKey('OK'), 'char:open', 'move back means cursor-1 misses the CharMenu leaf');
  assert.equal(hub.status().view, 'char', 'move back means gallery view');
  assert.equal(hub.handleKey('OK'), 'profile:open', 'move back means no OK→CharInfo profile page');
  assert.equal(hub.status().view, 'profile', 'move back means generic detail view');
});

/* ================= Keyword detail (S=8): furniture + read-mark ================= */

test('keyword detail gate + read-mark words (list gate itself already compared)', () => {
  assert.equal(hex(u32(0x5adfc)), '0xe3520002', 'cmp r2,#2 @0x5adfc (detail iff access==2)');
  assert.equal(hex(u32(0x58fa4)), '0xe5d60000', 'ldrb @0x58fa4 (read-mark: switch 2→3)');
  assert.equal(hex(u32(0x58fa8)), '0xebff9c72', 'bl setSwitchKeywordRead @0x58fa8 (→0x40178)');
  // Same grid init words as EndMenu (same 8x4 icon grid family).
  assert.equal(hex(u32(0x5a52c)), '0xe3a01004', 'mov r1,#4 @0x5a52c (KeywordMenu_init rows)');
  assert.equal(hex(u32(0x5a534)), '0xe3a02008', 'mov r2,#8 @0x5a534 (cols)');
  assert.equal(hex(u32(0x5a544)), '0xe3a01020', 'mov r1,#0x20 @0x5a544 (setPage 32)');
});

test('EndDsc detail shares the KeywordDsc page-text layout, minus the read-mark, plus title/subject', () => {
  assert.equal(hex(u32(0x7316c)), '0xebff3425', 'bl getSwitchEnd @0x7316c (detail gated on the bit)');
  assert.equal(hex(u32(0x7317c)), '0xebff3b17', 'bl getEndDsc @0x7317c (paged text source)');
  assert.equal(hex(u32(0x731a8)), '0xe3a0c059', 'mov ip,#0x59 @0x731a8 (scroll len 89, same as KwDsc)');
  assert.equal(hex(u32(0x731b4)), '0xe3a04006', 'mov r4,#6 @0x731b4 (6 lines, same as KwDsc)');
  assert.equal(hex(u32(0x731c8)), '0xe3a020bc', 'mov r2,#0xbc @0x731c8 (w 188, same as KwDsc)');
  assert.equal(hex(u32(0x731cc)), '0xe3a0305e', 'mov r3,#0x5e @0x731cc (h 94, same as KwDsc)');
  assert.deepEqual(callees(0x73144, 0x731e4), ['0x40208', '0x41de0', '0x61f94'],
    'EndDsc selectKeyword: NO read-mark call (keyword detail has one @0x58fa8)');
  assert.equal(hex(u32(0x73278)), '0xe2477009', 'sub r7,r7,#9 @0x73278 (title y CY-9=191)');
  assert.equal(hex(u32(0x73294)), '0xe3a01014', 'mov r1,#0x14 @0x73294 (locked: Text id 20)');
  assert.equal(hex(u32(0x73298)), '0xe3a00004', 'mov r0,#4 @0x73298 (locked: bank 4)');
  assert.equal(hex(u32(0x7332c)), '0xebff3ab5', 'bl getEndTitle @0x7332c (open title)');
  assert.equal(hex(u32(0x732f0)), '0xe2866019', 'add r6,r6,#0x19 @0x732f0 (subject y +25)');
  assert.equal(hex(u32(0x73368)), '0xebff33a6', 'bl getSwitchEnd @0x73368 (second check before paging dsc)');
  assert.equal(hex(u32(0x73384)), '0xeaffbc2a', 'b drawPageText @0x73384 (→0x62434)');
  assert.deepEqual(callees(0x73254, 0x73388), [
    '0x40208', '0x75c38', '0x52c50', '0x594e8', '0x52c50', '0x75c38', '0x75c64',
    '0x55f00', '0x41e08', '0x52c50', '0x594e8', '0x52c50', '0x40208', '0x52c50',
  ], 'exact drawText callee set (no audio callee)');
});

test('EndDsc touch + keys: page-text first, subtitle-only key synth, cancel/OK back to EndMenu', () => {
  assert.deepEqual(callees(0x73394, 0x733d8), ['0x61c28', '0x61e60', '0x58d0c', '0x45d58', '0x5b834'],
    'touch order: selectClear → touchPageText → selectLeftRight → subtitle → synth');
  assert.equal(hex(u32(0x733ac)), '0xebffbaab', 'bl touchPageText @0x733ac (→0x61e60)');
  assert.equal(hex(u32(0x733b8)), '0xebff9653', 'bl selectLeftRight @0x733b8');
  assert.equal(hex(u32(0x733c4)), '0xebff4a63', 'bl selectSubTitle @0x733c4');
  assert.equal(hex(u32(0x733d0)), '0xe3e0000f', 'mvn r0,#0xf @0x733d0 (subtitle tap = key −16 again)');
  assert.equal(hex(u32(0x733d4)), '0xebffa116', 'bl KeyPressed @0x733d4 (→0x5b834)');
  assert.equal(hex(u32(0x7360c)), '0xebffb738', 'bl keyLeftRight @0x7360c (→0x612f4, then selectKeyword re-reads)');
});

test('FIXED K1: details page with furniture (was title + 48-char body at y340, any-tap back)', () => {
  const kw = describeRoP2CollectionDraw({
    view: 'detail', detail: { title: 'sometitle', body: 'x'.repeat(200), sw: 2 }, dscKind: 'keyword',
  });
  // Port (fixed): move back means the 48-char slice at y340 with no furniture.
  assert.ok(!kw.draws.some((d) => d.kind === 'text' && d.y === 340),
    'move back means a 48-char body slice at y340');
  assert.ok(kw.draws.some((d) => d.kind === 'popup-frame' && d.y === 137 && d.h === 196),
    'move back means no (0,137,240,196) detail frame');
  assert.ok(kw.draws.some((d) => d.kind === 'dsc-arrow' && d.child === 21 && d.x === 25 && d.y === 155),
    'move back means no dsc arrows');
  assert.ok(kw.draws.some((d) => d.kind === 'dsc-dot'),
    'move back means no page dots');
  assert.ok(kw.draws.some((d) => d.kind === 'rect' && d.x === 15 && d.y === 205 && d.w === 210),
    'move back means no (15,205,210,1) divider');
  const title = kw.draws.find((d) => d.kind === 'num-title');
  assert.equal(title.y, 191, 'move back means title anywhere but y191');
  const body = kw.draws.find((d) => d.kind === 'desc');
  assert.deepEqual([body.x, body.y, body.width, body.maxLines], [26, 225, 188, 6],
    'move back means the 60/219 body (re-decoded: initPageText arithmetic on the LCD struct = 26/225)');
  assert.equal(kw.readMark, true, 'move back means no keyword read-mark (switch 2→3 @0x58fa8)');
  assert.deepEqual({ ...ROP2_COLLECTION_DSC.scrollbar }, { x: 216, y: 224, len: 89 },
    'move back means the 180/218 scrollbar (re-decoded: CX+0x60/CY+0x18 = 216/224)');
  // EndDsc shares the layout, swaps the source, has no mark, adds subject + locked label.
  const end = describeRoP2CollectionDraw({
    view: 'detail',
    detail: { title: 'et', subject: 'es', body: 'y'.repeat(200), number: 5, sw: 1 },
    dscKind: 'end',
  });
  assert.equal(end.readMark, false, 'move back means EndDsc marks a read (it has no mark call)');
  assert.ok(!end.draws.some((d) => d.kind === 'text' && d.text === 'es'),
    'EndDsc detail has no subject at title+25 (EndDscMenu_drawText @0x73254)');
  const locked = describeRoP2CollectionDraw({
    view: 'detail', detail: { title: 'et', body: '', sw: 0 }, dscKind: 'end', lockedLabel: 'L',
  });
  const lockedTitle = locked.draws.find((d) => d.kind === 'num-title');
  assert.equal(lockedTitle.text, 'L', 'move back means no locked Text(4,20) title for EndDsc');
  assert.equal(lockedTitle.y, 191, 'move back means locked title off y191');
  assert.ok(locked.draws.some((d) => d.kind === 'text' && d.text === 'L' && d.y === 225),
    'move back means locked second line on the 216 open-subject row (native: CY+25=225)');
  assert.ok(!locked.draws.some((d) => d.kind === 'desc'), 'move back means locked EndDsc pages a body (selectKeyword skips initPageText @0x731e0)');
});

/* ================= sweep S-series: keyword list / profile / chardsc / popups / input ================= */

test('S1 hub keyword list: tab strip + hub fill/header + 32-paged countAll grid + footer (was a 30-cell endmenu slice)', () => {
  assert.equal(hex(u32(0x5a958)), '0xe3a0c014', 'mov ip,#0x14 @0x5a958 (hub fill h 20)');
  assert.equal(hex(u32(0x5a960)), '0xe3a03054', 'mov r3,#0x54 @0x5a960 (hub fill w 84)');
  assert.equal(hex(u32(0x5a974)), '0xe28cc87b', 'add ip,#0x7b0000 @0x5a974 (hub fill colour 0x7b7e6e build)');
  assert.deepEqual({ ...ROP2_KW_HUB_HEADER.fill }, { x: 80, y: 140, w: 84, h: 20, rgb: '#7b7e6e' },
    'hub fill (80,140,84,20) FillRectRGB @0x5a954 — move back means no fill');
  assert.equal(ROP2_KW_HUB_HEADER.textY, 145, 'hub count text at y145 (sub #0x37 @0x5a920)');
  const hub = makeHub();
  hub.handleKey('down'); hub.handleKey('down');
  assert.equal(hub.handleKey('OK'), 'keyword:open', 'cursor-2 OK opens the keyword list (S=8)');
  assert.equal(hub.status().view, 'keyword');
  assert.equal(hub.status().cat, 0, 'opens on tab 0');
  // Keyword detail opens UNGATED in the hub (beq @0x5ae04 skips the access gate when _bInGame==0).
  assert.equal(hub.handleKey('OK'), 'detail:open', 'move back means a gated/refused detail open');
  assert.equal(hub.status().detailKind, 'keyword');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'detail CLR steps back to the list');
  assert.equal(hub.status().view, 'keyword', 'cursor preserved (r0=0 back edge @0x5affc)');
  // Tab mode: up from the top row enters it (@0x5ae18); left/right switch tabs mod 4 + init.
  assert.equal(hub.handleKey('up'), 'move', 'top-row up enters tab mode');
  assert.equal(hub.status().gridFocus, false);
  assert.equal(hub.handleKey('right'), 'move', 'tab right wraps the type');
  assert.equal(hub.status().cat, 1, 'tab 1 selected, cursor re-inited');
  assert.equal(hub.status().sel, 0);
  assert.equal(hub.handleKey('OK'), 'move', 'tab OK returns to the grid');
  assert.equal(hub.status().gridFocus, true);
  // CLR from the list returns to the hub (KeyClear hub arm → Collection_OnMsgOpen @0x594d4).
  assert.equal(hub.handleKey('CLR'), 'dismiss');
  assert.equal(hub.status().view, 'main');
  assert.equal(hub.status().cursor, 2, 'hub cursor preserved (OnMsgOpen(0) skips setMenu via the beq @0x742e8)');
});

test('S2 keyword touch: cancel band + subtitle → hub, scrollbar up-zone pages up, tabs switch, grid two-tap', () => {
  const hub = makeHub();
  hub.handleKey('down'); hub.handleKey('down'); hub.handleKey('OK');
  assert.equal(hub.handlePointer(120, 395), 'dismiss', 'cancel band (0,391,240,9) → hub @0x5a5a0');
  assert.equal(hub.status().view, 'main');
  hub.tick(50); // MainFrame_initTouchPoint @0x5be94 clears the pending point at the next render
  hub.handleKey('OK'); // cursor 2 preserved (beq @0x742e8): straight back to the keyword list
  assert.equal(hub.handlePointer(120, 110), 'dismiss', 'subtitle (0,106,240,16) → hub @0x5a5c8');
  hub.tick(50);
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'keyword');
  // Tab 1 tap (84+20,129,14,15): switches the type, re-inits the cursor.
  assert.equal(hub.handlePointer(110, 136), 'move', 'tab tap switches the type');
  assert.equal(hub.status().cat, 1);
  assert.equal(hub.status().sel, 0);
  // Grid two-tap over the paged 8-col grid (26,167,24,23): move then ungated open.
  hub.tick(50); // one pending point per rendered frame (MainFrame_setTouchPoint @0x5be18)
  assert.equal(hub.handlePointer(36, 177), 'detail:open', 'single tap opens (cursor preset 0)');
  assert.equal(hub.status().detailKind, 'keyword');
});

test('S3 profile page: band + portrait action + labels/fields + 5x2 enabled-only grid + footer; OK → CharDsc', () => {
  assert.equal(collectionPortraitAction(3, { showHero: 1 }), 22, 'hub portraits use action 22 (@0x2eed4 hub arm)');
  assert.equal(collectionPortraitAction(0, { showHero: 0 }), 24, 'char 0 + showHero==0 → action 24 (@0x2f3fc)');
  assert.equal(collectionPortraitAction(4, { showHero: 0 }), 24, 'char 4 + showHero==0 → action 24');
  assert.equal(collectionPortraitAction(0, { showHero: 1 }), 22, 'shown hero keeps 22');
  // S02-04: GameData_getSwitchShowHero @0x40be8 - char0 is byte 0, char4 is byte 1.
  // When showHero is 0x0100 (char0=0, char4=1), char 0 is hidden (24) and char 4 is shown (22).
  assert.equal(collectionPortraitAction(0, { showHero: 0x0100 }), 24, 'char 0 with [0,1] bank uses hidden action 24');
  assert.equal(collectionPortraitAction(4, { showHero: 0x0100 }), 22, 'char 4 with [0,1] bank uses revealed action 22');
  const hub = makeHub();
  hub.handleKey('down'); hub.handleKey('OK'); // char
  assert.equal(hub.handleKey('OK'), 'profile:open', 'char OK opens the profile page (@0x2f53c)');
  assert.equal(hub.status().view, 'profile');
  assert.equal(hub.handleKey('OK'), 'detail:open', 'profile OK opens CharDsc (@0x2fb48 — was a no-op)');
  assert.equal(hub.status().detailKind, 'profile');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'CharDsc CLR steps back to the grid');
  assert.equal(hub.status().view, 'profile', 'cursor preserved (r0=0 back edge @0x2f63c)');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'profile CLR steps back to the char list');
  assert.equal(hub.status().view, 'char');
  // CharDsc is ungated (drawText has no switch branch) and marks 2→3 (selectInfo @0x2e840).
  const prof = describeRoP2CollectionDraw({
    view: 'detail', dscKind: 'profile', page: 0, pages: 1,
    detail: { title: 'subj', body: 'x'.repeat(50), sw: 1, number: 0 },
  });
  assert.equal(prof.readMark, true, 'CharDsc carries the profile read-mark');
  assert.ok(prof.draws.some((d) => d.kind === 'desc'), 'sw1 profile still pages its body (ungated)');
});

test('S4 detail input: up/down page with wrap, left/right step entries with wrap + page reset, touch zones', () => {
  // Key words (KwDsc @0x5af10 / EndDsc @0x73584 / CharDsc @0x2f5e4 share the shape).
  assert.equal(hex(u32(0x5b004)), '0xeaffff97', 'b KeywordMenu_OnMsgOpen @0x5b004 (→0x5ae68: OK/CLR → parent list)');
  assert.equal(hex(u32(0x61e0c)), '0xe3510000', 'cmp cur,#0 @0x61e0c (up at page 0 …)');
  assert.equal(hex(u32(0x61e10)), '0xd1d321b4', 'ldrhle max @0x61e10 (… wraps to last: keyPageText @0x61dd4)');
  assert.equal(hex(u32(0x61e24)), '0xe3700002', 'cmn r0,#2 @0x61e24 (down-key test)');
  // Touch zones (selectLeftRight @0x58d0c / touchPageText @0x61e60 / selectSubTitle @0x45d58).
  assert.deepEqual({ ...ROP2_SUBTITLE_ZONE }, { x: 0, y: 106, w: 240, h: 16 }, 'subtitle zone (0,106,240,16)');
  assert.equal(collectionSubtitleTap(120, 110), true, 'subtitle hit');
  assert.equal(collectionSubtitleTap(120, 130), false, 'subtitle miss');
  assert.equal(collectionDetailTouch(100, 250, { pages: 3 }), 'page-down', 'body → page+1');
  assert.equal(collectionDetailTouch(215, 220, { pages: 3 }), 'page-up', 'scroll-up zone → page-1');
  assert.equal(collectionDetailTouch(215, 305, { pages: 3 }), 'page-down', 'scroll-down zone → page+1');
  assert.equal(collectionDetailTouch(100, 250, { pages: 1 }), 'none', 'body dead on one page (maxPage<=0 @0x61e70)');
  assert.equal(collectionDetailTouch(25, 160, { pages: 1 }), 'prev-entry', 'left arrow steps entries even on one page');
  assert.equal(collectionDetailTouch(215, 160, { pages: 1 }), 'next-entry', 'right arrow → next entry');
  assert.equal(collectionDetailTouch(120, 110, { pages: 3 }), 'back', 'subtitle → back');
  // Adapter: paging wraps, entry steps wrap + reset the page.
  const hub = makeHub();
  hub.handleKey('OK'); // endmenu
  hub.handleKey('OK'); // end detail (locked: 1 page)
  assert.equal(hub.status().detailPage, 0);
  assert.equal(hub.handleKey('right'), 'move', 'entry step wraps the 30 endings');
  assert.equal(hub.status().sel, 1, 'list cursor follows the step (DscLeftRight shifts the list element)');
  assert.equal(hub.status().detailPage, 0, 'page reset by the re-read');
  assert.equal(hub.handleKey('left'), 'move');
  assert.equal(hub.status().sel, 0);
  assert.equal(hub.handleKey('left'), 'move', 'wraps to the last entry');
  assert.equal(hub.status().sel, 29);
  assert.equal(hub.handleKey('OK'), 'back', 'OK → parent list (native isOkKey arm)');
  assert.equal(hub.status().view, 'endmenu');
  assert.equal(hub.status().sel, 29, 'stepped cursor preserved on back');
});

test('S5 read marks: keyword/profile 2→3 on open (key AND tap) and on entry step; EndDsc never; sw≠2 untouched', () => {
  assert.equal(hex(u32(0x58ef0)), '0xe3500402', 'cmp r0,#0x2000000 @0x58ef0 (switch==2 test)');
  assert.equal(hex(u32(0x58ef4)), '0xa00002a', 'beq @0x58ef4 (mark iff 2, →0x58fa4)');
  assert.equal(hex(u32(0x4018c)), '0xe3a02003', 'mov r2,#3 @0x4018c (setSwitchKeywordRead writes 3)');
  assert.equal(hex(u32(0x40418)), '0xe3a02003', 'mov r2,#3 @0x40418 (setSwitchProfileRead writes 3)');
  const game = { itemSlots: [], collSwitch: 0, keywordBytes: new Uint8Array(64), profileSwitchBytes: new Uint8Array(64) };
  setSwitchKeyword(game, 5, 2);
  setSwitchKeyword(game, 6, 1);
  setSwitchProfile(game, 3, 2);
  assert.equal(markKeywordReadOpen(game, 5), true, 'keyword 2→3 writes');
  assert.equal(getSwitchKeyword(game, 5), 3);
  assert.equal(markKeywordReadOpen(game, 6), false, 'keyword sw1 untouched');
  assert.equal(markKeywordReadOpen(game, 7), false, 'keyword sw0 untouched');
  assert.equal(markKeywordReadOpen(game, 5), false, 'second open is a no-op (already 3)');
  assert.equal(markProfileReadOpen(game, 3), true, 'profile 2→3 writes');
  assert.equal(getSwitchProfile(game, 3), 3);
  assert.equal(markKeywordReadOpen(null, 5), false, 'degraded game never throws');
  assert.equal(markKeywordReadOpen({}, 5), false, 'missing bank never throws');
  // Adapter: tap-open marks too (the old code only marked the tap path — and never wrote).
  const content = {
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `e${id}`, outline: '', dsc: '' })),
    keywords: [{ id: 0, category: 0, roomIdx: 0, subject: 'k0', dsc: 'd0' }],
    chars: [{ id: 0, name: 'c0', job: 'j0', age: 1, sex: 0, height: 1 }],
    profiles: [],
    textBanks: {},
  };
  content.keywordById = new Map([[0, content.keywords[0]]]);
  content.charById = new Map([[0, content.chars[0]]]);
  content.profileById = new Map();
  content.itemById = new Map();
  content.roomTitleByMap = new Map();
  const g2 = { itemSlots: [], collSwitch: 0, keywordBytes: new Uint8Array(64), profileSwitchBytes: new Uint8Array(64) };
  setSwitchKeyword(g2, 0, 2);
  const hub = createRoP2CollectionHubAdapter({
    content: () => content,
    session: { saveGameState: () => g2, saveProfileState: () => ({ endings: [0, 0, 0, 0] }) },
  });
  assert.equal(hub.mount(), true);
  hub.handleKey('down'); hub.handleKey('down'); hub.handleKey('OK'); // keyword list
  hub.handleKey('OK'); // key-open (the old code never marked this path)
  assert.equal(getSwitchKeyword(g2, 0), 3, 'key-open writes the mark');
});

test('S6 Proc delivery: ONE grant per tick in ending→profile→keyword order; S=4 → save + S=5', () => {
  assert.equal(hex(u32(0x74990)), '0xe3540004', 'cmp r4,#4 @0x74990 (S=4 arm)');
  assert.equal(hex(u32(0x74998)), '0xebff336c', 'bl SaveGame @0x74998 (→0x41750: S=4 → S=5 edge)');
  assert.equal(hex(u32(0x7499c)), '0xe3a03005', 'mov r3,#5 @0x7499c (advance to S=5)');
  assert.equal(hex(u32(0x749ac)), '0xe3a00084', 'mov r0,#0x84 @0x749ac (ending insert item 132)');
  assert.equal(hex(u32(0x749dc)), '0xe3a00083', 'mov r0,#0x83 @0x749dc (profile insert item 131)');
  assert.equal(hex(u32(0x74a00)), '0xe3a00082', 'mov r0,#0x82 @0x74a00 (keyword insert item 130)');
  assert.deepEqual(collectionProcTick(4), { state: 5, saved: true }, 'Proc tick advances 4→5 with a save request');
  assert.deepEqual(collectionProcTick(1), { state: 1, saved: false }, 'other states untouched');
  const full = [0xff, 0xff, 0xff, 0x3f];
  const game = { itemSlots: [], collSwitch: 0, keywordBytes: new Uint8Array(64), profileSwitchBytes: new Uint8Array(64) };
  const first = grantNextCollectionReward(game, { endings: full });
  assert.equal(first.state, 1, 'ending grant first (Proc checks the ending flag @0x7494c)');
  assert.equal(first.granted.type, 132);
  assert.equal(game.itemSlots.length, 1, 'ONE insert per Proc cycle (was all-at-once)');
  assert.equal(grantNextCollectionReward(game, { endings: full }).granted, null, 'bit set: no repeat grant');
  // Reward popup paint (frame/icon/name/Text(4,31)/arrow over the rows).
  assert.deepEqual([ROP2_REWARD_POPUP.frame.x, ROP2_REWARD_POPUP.frame.y, ROP2_REWARD_POPUP.frame.w, ROP2_REWARD_POPUP.frame.h], [0, 150, 240, 50], 'reward frame @0x74700');
  assert.deepEqual([ROP2_REWARD_POPUP.icon.x, ROP2_REWARD_POPUP.icon.y], [77, 169], 'reward icon @0x74758/98');
  assert.deepEqual([ROP2_TEXT_POPUP.frame.y, ROP2_TEXT_POPUP.frame.h, ROP2_TEXT_POPUP.text.x, ROP2_TEXT_POPUP.text.y], [177, 40, 120, 192], 'text popup @0x74848/c0');
  const plan = describeRoP2CollectionDraw({
    view: 'main', heading: 'H', rows: ['a', 'b', 'c'], sel: 0, percent: 0, popup: 'm1;m2',
    popupState: 2, reward: { iconIdx: 131, name: 'n', line: 'l' },
  });
  assert.ok(plan.draws.some((d) => d.kind === 'popup-frame' && d.y === 150 && d.h === 50), 'S=2 paints the reward frame');
  assert.ok(plan.draws.some((d) => d.kind === 'slot-icon' && d.child === 131), 'reward item icon blits');
  assert.ok(plan.draws.some((d) => d.kind === 'sel-rect'), 'rows paint under the popup (S-dispatch after the list loop)');
  assert.equal(plan.draws.filter((d) => d.kind === 'text' && (d.y === 184 || d.y === 200)).length, 2, 'Text(4,14) splits into two msg lines at y184 and y200 (step 16 @0x62ebc/0x745e4)');
});

test('S7 back/close cursors: children → hub cursor preserved; detail/profile → parent cursor; main CLR closes', () => {
  const hub = makeHub();
  hub.handleKey('down'); // cursor 1
  hub.handleKey('OK'); // char
  hub.handleKey('down'); // sel 1
  hub.handleKey('OK'); // profile
  assert.equal(hub.status().charSel, 1, 'profile remembers its roster row');
  hub.handleKey('CLR');
  assert.equal(hub.status().view, 'char');
  assert.equal(hub.status().sel, 1, 'profile CLR restores the roster cursor');
  hub.handleKey('CLR');
  assert.equal(hub.status().view, 'main');
  assert.equal(hub.status().cursor, 1, 'child CLR preserves the hub cursor (OnMsgOpen(0) skips setMenu @0x742e8)');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'main CLR closes (→ StartMenu)');
  assert.equal(hub.status().view, 'closed');
});

test('S8 grid nav parity: endmenu/char/keyword/profile move through the shared MenuFrame shifters', () => {
  const hub = makeHub();
  hub.handleKey('OK'); // endmenu (30, 8 cols)
  hub.handleKey('up'); // 0 → (maxLine-1)*8+0 = 24 (ceil(30/8)=4 lines)
  assert.equal(hub.status().sel, 24, 'endmenu up wraps the column (shiftRow @0x615d0)');
  hub.handleKey('down');
  assert.equal(hub.status().sel, 0, 'endmenu down returns');
  hub.handleKey('left');
  assert.equal(hub.status().sel, 29, 'endmenu left wraps (shiftCurSel @0x6126c)');
  hub.handleKey('CLR');
  hub.handleKey('down'); hub.handleKey('OK'); // char (2 rows, 1 col)
  hub.handleKey('up');
  assert.equal(hub.status().sel, 1, 'char up wraps ±1 (keyUpDown @0x616e0)');
  hub.handleKey('CLR'); hub.handleKey('down'); hub.handleKey('OK'); // keyword tab 0 (2 ids; cursor 1 preserved)
  hub.handleKey('right');
  assert.equal(hub.status().sel, 1, 'keyword right steps +1');
  hub.handleKey('right');
  assert.equal(hub.status().sel, 0, 'keyword right wraps the type total');
});

/* ================= blindness ================= */

test('blindness CLOSED for the phone case; the grant suite still cites none of the child addresses', () => {
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  const grantSrc = fs.readFileSync(path.join(ROOT, 'tests', "unit/rop2/rop2-collection.test.js"), 'utf8');
  // Same day: the pack-2 headless job rewrote rop2-collection-hub onto the
  // native flow (main -> endmenu -> detail -> endmenu -> main -> closed over
  // rows 236/261/286 and the (26,167) grid) and it now cites the child words.
  // Move-back-means: if the case stops citing getSwitchEnd / the select, it
  // was reverted to the invented gallery, not "simplified".
  assert.ok(casesSrc.includes('rop2-collection-hub'), 'hub case exists');
  assert.ok(casesSrc.includes('0x40208') || casesSrc.includes('0x7442c'),
    'the hub case cites a child address (getSwitchEnd @0x40208 / Collection_select @0x7442c)');
  for (const a of ['0x73624', '0x73944', '0x73424', '0x74384', '0x73254', '0x73144',
    '0x40208', '0x40234', '0x2fe8c', '0x58ebc', '0x58fa8']) {
    assert.ok(!grantSrc.includes(a), `rop2-collection.test.js never cites ${a} (grant only)`);
  }
});

test('S02-04: describeRoP2CollectionDraw with showHero 0x0100 renders hidden portrait 24 for char 0 and 22 for char 4', () => {
  // GameData_getSwitchShowHero @0x40be8: char0 is byte 0, char4 is byte 1
  // CharInfoMenu_drawBg @0x2ee84: uses action 24 when char's own byte is 0, else 22
  const showHero = 0x0100;
  const content = {
    charById: new Map([
      [0, { id: 0, name: 'c0', job: 'j0', sex: 0 }],
      [4, { id: 4, name: 'c4', job: 'j4', sex: 1 }],
    ]),
  };
  const draw0 = describeRoP2CollectionDraw({
    view: 'profile',
    charId: 0,
    content,
    profileSwitch: () => 0,
    charAction: collectionPortraitAction(0, { showHero }),
  });
  const p0 = draw0.draws.find((d) => d.kind === 'ci-portrait');
  assert.equal(p0.action, 24, 'char 0 with showHero=0x0100 has hidden portrait action 24');

  const draw4 = describeRoP2CollectionDraw({
    view: 'profile',
    charId: 4,
    content,
    profileSwitch: () => 0,
    charAction: collectionPortraitAction(4, { showHero }),
  });
  const p4 = draw4.draws.find((d) => d.kind === 'ci-portrait');
  assert.equal(p4.action, 22, 'char 4 with showHero=0x0100 has normal portrait action 22');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-integration.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-integration", async () => {
/** GAME-PACK 2 (RoP2) in-game integration tests — pure node (no browser).
 *
 * Covers the seams this phase wired into the VM-driven pack-2 game:
 *   1. the HNF font payload reconstruction (byte-identity to RoP1 for the
 *      shared tables, genuine RoP2 for HFK) feeding `createBitmapFont`;
 *   2. the `HF_*` text drawer (markup, wrap, reveal, no a..i icon collapse);
 *   3. the room sprite planner (mf placed-sprite/overlay tables -> frames);
 *   4. the op20 -> minigame launch -> RoP2 resolveMinigame (SUC/FAIL switch);
 *   5. the content.json catalog reader (items/keywords/recipes/disasm/rooms).
 *
 * Reads the read-only extraction records + the staged pack artifacts; skips
 * cleanly if a source is absent (both trees are gitignored build inputs).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R2REC = path.join(ROOT, '.analysis', 'rop2', 'analysis', 'records');
const R1REC = path.join(ROOT, '.analysis', 'records');
const A2 = path.join(ROOT, 'public', 'assets2');

const readRec = (dir, idx) => {
  const pfx = String(idx).padStart(4, '0');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${pfx}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
};
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const have = exists(R2REC) && exists(R1REC);
const havePack = exists(path.join(A2, 'content.json')) && exists(path.join(A2, 'sprites.json')) && exists(path.join(A2, 'maps.json')) && exists(path.join(A2, 'manifest.json'));

const stripHnf = (bytes) => bytes.subarray(bytes[3] === 0x00 ? 9 : 6);
const bytesEq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

test('rop2 font: HNF payloads reconstruct a real RoP2 bitmap font (identity + HFK differs)', { skip: !have }, () => {
  const hfe = readRec(R2REC, 1099); const rfte = readRec(R1REC, 462);
  const hit = readRec(R2REC, 1101); const rftt = readRec(R1REC, 464);
  const hct = readRec(R2REC, 1098); const t844 = readRec(R2REC, 1102);
  const rftc = readRec(R1REC, 461); const hfk = readRec(R2REC, 1100); const rftk = readRec(R1REC, 463);
  assert.ok(hfe && rfte && hit && rftt && hct && t844 && rftc && hfk && rftk, 'records present');
  assert.ok(bytesEq(stripHnf(hfe), rfte), 't/HFE payload == RoP1 t/RFTE (ASCII)');
  assert.ok(bytesEq(hit, rftt), 't/HIT == RoP1 t/RFTT (Johab index)');
  assert.ok(bytesEq(hct, rftc.subarray(0, 93)), 't/HCT == RoP1 t/RFTC[0..92]');
  assert.ok(bytesEq(t844, rftc.subarray(93, 199)), 't/T844 == RoP1 t/RFTC[93..198]');
  const C = new Uint8Array([...hct, ...t844]);
  const K2 = stripHnf(hfk);
  const glyph2raw = composeKoreanGlyphBytes(C, K2, hit, ksIndexForPair(0xb0, 0xa1)); // 가, raw (right,left) rows
  const glyph2 = composeKoreanGlyphBytes(C, rop2NormalizeHfkRows(K2), hit, ksIndexForPair(0xb0, 0xa1));
  const glyph1 = composeKoreanGlyphBytes(rftc, rftk, rftt, ksIndexForPair(0xb0, 0xa1));
  assert.ok(K2.length === 7920, 'HFK payload is 360x22');
  assert.ok(glyph2raw.some((v, i) => v !== glyph1[i]), 'raw t/HFK differs from RoP1 (rows are stored (right,left), not (left,right))');
  assert.ok(glyph2.every((v, i) => v === glyph1[i]), 'after row normalization 가 composes to the RoP1 shape (the difference IS the row byte order)');
  // build the served-shape font and confirm it blits
  const dec = new TextDecoder('euc-kr', { fatal: true });
  const keys = new Array(KS_COUNT); const kb = new Uint8Array(KS_COUNT * 22);
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
    const idx = ksIndexForPair(lead, trail); keys[idx] = dec.decode(Uint8Array.of(lead, trail)); kb.set(composeKoreanGlyphBytes(C, rop2NormalizeHfkRows(K2), hit, idx), idx * 22);
  }
  const font = createBitmapFont({ schemaVersion: 1, asciiBytes: [...stripHnf(hfe)], koreanBytes: [...kb], unicodeKeys: keys });
  assert.equal(font.glyphForChar('가').kind, 'korean');
  assert.equal(font.glyphForChar('A').kind, 'ascii');
});

test('rop2 HF drawer: markup tokens, wrap, reveal, and a..i stay plain glyphs', { skip: !have }, () => {
  const hfe = readRec(R2REC, 1099); const hit = readRec(R2REC, 1101);
  const hct = readRec(R2REC, 1098); const t844 = readRec(R2REC, 1102); const hfk = readRec(R2REC, 1100);
  const C = new Uint8Array([...hct, ...t844]); const K2 = rop2NormalizeHfkRows(stripHnf(hfk));
  const dec = new TextDecoder('euc-kr', { fatal: true });
  const keys = new Array(KS_COUNT); const kb = new Uint8Array(KS_COUNT * 22);
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
    const idx = ksIndexForPair(lead, trail); keys[idx] = dec.decode(Uint8Array.of(lead, trail)); kb.set(composeKoreanGlyphBytes(C, K2, hit, idx), idx * 22);
  }
  const font = createBitmapFont({ schemaVersion: 1, asciiBytes: [...stripHnf(hfe)], koreanBytes: [...kb], unicodeKeys: keys });

  const raw = '}동전을 살피고 있는 수혁씨에게 짧은 머리의 여자가 말을 걸었다.&';
  const toks = tokenizeRoP2(raw);
  assert.equal(toks[0].type, 'color', 'leading } is an emphasis color token');
  assert.ok(toks.some((t) => t.type === 'color' && t.raw === '&'), 'trailing & is a color token');
  assert.ok(!toks.some((t) => t.type === 'icon'), 'RoP2 drawer never treats letters as icons');
  const layout = layoutRoP2Text(raw, { font });
  assert.equal(layout.pages.length, 1);
  assert.ok(layout.pages[0].lines.length >= 2, 'a long line wraps inside the 218px box');
  for (const line of layout.pages[0].lines) {
    assert.ok(line.items.reduce((m, it) => Math.max(m, it.x + it.advance), 0) <= layout.width + 11, 'no line overflows the wrap width');
  }
  let rects = 0; const ctx = { fillStyle: '', fillRect() { rects += 1; } };
  const drawn = drawRoP2Page(ctx, font, layout.pages[0], 11, 337);
  assert.ok(drawn >= 10 && rects > 100, `glyph pixels blit (${drawn} glyphs, ${rects} px)`);
  const half = sliceRoP2PageForReveal(layout.pages[0], 5);
  assert.equal(half.lines[0].items.length, 5, 'reveal slices to the typed prefix');
});

test('rop2 room planner: first-room sprites + overlays resolve to in-range frames', { skip: !havePack }, () => {
  const maps = JSON.parse(fs.readFileSync(path.join(A2, 'maps.json'), 'utf8'));
  const sp = JSON.parse(fs.readFileSync(path.join(A2, 'sprites.json'), 'utf8'));
  const man = JSON.parse(fs.readFileSync(path.join(A2, 'manifest.json'), 'utf8'));
  const defs = new Map();
  for (const s of sp.sprites) if (s.kind === 'definition' && typeof s.payloadHex === 'string') defs.set(s.name, s.payloadHex);
  const rec = new Map(man.records.map((r) => [r.name, r]));
  const img = new Map(man.images.map((i) => [i.id, i]));
  const scenario = loadRoP2Scenario(maps);
  const room = scenario.byRoom.get(0);
  const hexToBytes = (hex) => { const o = new Uint8Array(hex.length / 2); for (let i = 0; i < o.length; i++) o[i] = Number.parseInt(hex.substr(i * 2, 2), 16); return o; };
  const plans = planRoomSprites(room, {
    parseDefinition: (n) => (defs.has(n) ? hexToBytes(defs.get(n)) : null),
    containerChildren: (n) => ((rec.get(n)?.imageIds) || []).map((id) => img.get(id)).filter(Boolean).map((m) => ({ width: m.width, height: m.height })),
    ox: 0, oy: 0,
  });
  assert.ok(plans.length >= 1, `room 0 plans placed sprites/overlays (${plans.length})`);
  for (const p of plans) {
    const childCount = ((rec.get(p.container)?.imageIds) || []).length;
    for (const part of p.parts) {
      assert.ok(part.child >= 0 && part.child < childCount, `${p.definition} child ${part.child} in container ${childCount}`);
      assert.ok(Number.isFinite(part.x) && Number.isFinite(part.y), 'part coords finite');
    }
  }
  assert.ok(plans.some((p) => p.parts.length >= 1), 'at least one frame emits drawable parts');
  // name resolution contract
  assert.deepEqual(spriteResourceNames(3), { definition: 'sno/SPR_NO_03', container: 'ino/IMG_NO_03' });
  assert.equal(overlayResourceNames({ resourceIndex: 1 }, [0, 1, 2]).definition, 'sao/SPR_AO_00');
});

test('rop2 op20: scene 92 launches Timing slot 8 and resolveMinigame sets the SUC switch + reloads', { skip: !havePack }, () => {
  const maps = JSON.parse(fs.readFileSync(path.join(A2, 'maps.json'), 'utf8'));
  const scenario = loadRoP2Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings }));
  const imgDim = new Map(); for (let i = 0; i < 47; i++) imgDim.set(i, { w: 300, h: 400 });
  const session = new Rop2GameSession({ maps: vmMaps, sprites: [], imageDimensions: imgDim, gamePack: ROP2_PACK, clearCount: 0 });
  session.loadMap(92);
  let guard = 0;
  while (guard < 600 && session.busy && session.wait !== 'minigame') {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  assert.equal(session.wait, 'minigame', 'op20 parked the VM on a minigame wait');
  assert.equal(session.pendingRequest.slot, 8, 'the launched slot is 8');
  assert.equal(session.mapId, 92, 'origin room is 92');
  const snap = session.resolveMinigame({ id: 8, outcome: 'success' });
  assert.equal(getSwitchEvent(session.game, SUC_SWITCH[8]), 1, 'success set SUC_SWITCH[8] (61)');
  assert.equal(getSwitchEvent(session.game, FAIL_SWITCH[8]), 0, 'failure bit stays clear on success');
  assert.equal(snap.mapId, 92, 'the origin room reloaded');
  const res = session.effects.filter((e) => e.type === 'minigameResult').pop();
  assert.equal(res.flagSet, 61, 'the result effect records flag 61');
});

test('rop2 content reader: catalogs, mix/disasm lookups and room titles', { skip: !havePack }, () => {
  const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(A2, 'content.json'), 'utf8')));
  assert.equal(content.items.length, 137);
  assert.equal(content.keywords.length, 165);
  assert.equal(content.chars.length, 10);
  assert.equal(content.roomTitles.length, 47);
  assert.equal(getRoP2RoomTitle(content, 0), '오래된 식당', 'map 0 room title from content.json');
  const coin = content.itemById.get(0);
  assert.equal(coin.name, '동전');
  const reader = content.itemById.get(133);
  assert.ok(reader.disAsm >= 0, 'item 133 has a disasm row');
  const dis = disassemblyOutputs(content, 133);
  assert.ok(dis && Array.isArray(dis.outputs) && dis.outputs.length >= 1, 'disasm outputs resolve');
  // a combinable item yields recipe candidates with a partner + results
  const combo = content.items.find((it) => (it.mix || []).some((m) => Number.isInteger(m) && m >= 0));
  const cands = mixCandidates(content, combo.id);
  assert.ok(cands.length >= 1 && Number.isInteger(cands[0].partner), 'mix slots resolve to recipes');
});

/* ---- native glyph-mapping oracles ----------------------------------------
 * These prove what the earlier tests never did: that a given CP949 code
 * lands on its NATIVE RoP2 glyph. The oracle recomputes the expected bitmap
 * straight from the raw HFK/HCT/T844/HIT records with the
 * HF_DrawTextAnchorH2 @0x55844..0x55a0c fetch (rop2NativeGlyphBytes), then
 * compares byte-exactly against what the drawer pipeline blits from the
 * served payload table. The negative half re-runs the PREVIOUS mapping —
 * RoP1's t/RFTK bank at the same index (same length, different content) —
 * the stale-bank failure that renders well-formed but WRONG syllables.
 * ------------------------------------------------------------------------ */
const GLYPH_PAYLOAD = path.join(A2, 'font-glyphs.json');
const OPENING_LINE = '}테이블 위에 &{동전&}이 놓여 있다.` 변색되어 얼마인지는 잘 보이지 않았다.&';
/* HONESTY pass (item 7a): the glyph oracles compare the SERVED pack atlas.
 * When this environment declares the pack should exist (the .analysis/rop2
 * source corpus stage-rop2-pack.mjs consumes is present), a missing
 * public/assets2/font-glyphs.json is a FAILURE, never a silent skip CI can
 * pass over; only a genuinely unstaged dev checkout (no corpus) may skip. */
const PACK_EXPECTED = exists(path.join(ROOT, '.analysis', 'rop2', 'assets'));
const GLYPH_DEV_SKIP = !have || (!PACK_EXPECTED && !exists(GLYPH_PAYLOAD));
function assertGlyphPackStaged() {
  assert.ok(exists(GLYPH_PAYLOAD) && exists(path.join(A2, 'font.json')),
    'the served RoP2 glyph pack (public/assets2/font-glyphs.json + font.json) is missing although this '
    + 'environment declares the pack should exist (.analysis/rop2/assets source corpus present). '
    + 'Silently skipping the glyph oracles is forbidden: run scripts/stage-rop2-pack.mjs and re-run.');
}

const cp949Map = () => {
  const dec = new TextDecoder('euc-kr', { fatal: true });
  const m = new Map();
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead += 1) {
    for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail += 1) {
      m.set(dec.decode(Uint8Array.of(lead, trail)), [lead, trail]);
    }
  }
  return m;
};

const rop2Tables = () => {
  const hct = readRec(R2REC, 1098);
  const t844 = readRec(R2REC, 1102);
  return {
    C: new Uint8Array([...hct, ...t844]),
    K2: stripHnf(readRec(R2REC, 1100)),
    HIT: readRec(R2REC, 1101),
  };
};

test('rop2 HF glyph oracle: the opening line blits NATIVE HFK glyphs (per-CP949 bitmap byte-exact vs @0x55844 fetch)', { skip: GLYPH_DEV_SKIP }, () => {
  assertGlyphPackStaged();
  const { C, K2, HIT } = rop2Tables();
  const payload = JSON.parse(fs.readFileSync(GLYPH_PAYLOAD, 'utf8'));
  assert.ok(isRoP2GlyphPayload(payload), 'served font-glyphs.json is a payload-bearing glyph table');
  assert.equal(isRoP2FontRenderable(payload), true, 'the payload table is renderable');
  const audit = decodeRoP2Font(JSON.parse(fs.readFileSync(path.join(A2, 'font.json'), 'utf8')));
  assert.equal(isRoP2FontRenderable(audit), false, 'the font.json audit alone is never renderable');
  const font = createBitmapFont(payload);
  const pairs = cp949Map();
  const layout = layoutRoP2Text(OPENING_LINE, { font });
  const items = layout.pages.flatMap((p) => p.lines.flatMap((l) => l.items.map((it) => ({ ...it, lineIndex: l.lineIndex, pageY: p.pageIndex }))));
  assert.ok(!items.some((it) => it.char === '`'), 'backtick is consumed as the native pause char, never drawn');
  assert.ok(items.filter((it) => pairs.has(it.char)).length >= 20, 'the line carries >= 20 Korean glyphs');

  // Blit through the drawer into a pixel surface (16px cells overlap at
  // advance 11 natively, so each item is also isolated onto a clean page).
  const px = new Map();
  const ctx = {
    fillStyle: '',
    fillRect(x, y, w = 1, h = 1) {
      for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) px.set(`${x + dx},${y + dy}`, this.fillStyle);
    },
  };
  const drawn = drawRoP2Page(ctx, font, layout.pages[0], 20, 100, { lineHeight: layout.lineHeight });
  assert.equal(drawn, layout.pages[0].lines.flatMap((l) => l.items).length);
  const K2raw = stripHnf(readRec(R2REC, 1100));
  let nativeChecks = 0;
  let prevDiffers = 0;
  for (const line of layout.pages[0].lines) {
    for (const it of line.items) {
      const pair = pairs.get(it.char);
      if (!pair) continue;
      const [lead, trail] = pair;
      const idx = ksIndexForPair(lead, trail);
      const native = rop2NativeGlyphBytes({ c: C, hfk: K2, hit: HIT }, lead, trail);
      const gx = new Map();
      const gctx = {
        fillStyle: '',
        fillRect(x, y, w = 1, h = 1) {
          for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) gx.set(`${x + dx},${y + dy}`, this.fillStyle);
        },
      };
      drawRoP2Page(gctx, font, { lines: [{ items: [{ ...it, drawX: 0 }], lineIndex: 0 }] }, 0, 0, { lineHeight: 1 });
      const windowed = new Uint8Array(HFK_CELL_BYTES);
      for (let row = 0; row < 11; row += 1) {
        for (let col = 0; col < 16; col += 1) {
          // HF_DrawPixel stores the pen's 565 word (HF_SetColor @0x52c88 —
          // tests/rop2-parity-primitives.test.js), so a lit pixel carries the
          // quantised ink of the item colour.
          if (gx.get(`${col},${row}`) === rop2GlyphInk(it.color)) windowed[row * 2 + (col >> 3)] |= 0x80 >> (col % 8);
        }
      }
      assert.deepEqual([...windowed], [...native], `drawer blits the native HFK glyph for ${it.char} (idx ${idx})`);
      nativeChecks += 1;
      // Negative: the PREVIOUS (buggy) mapping — composing the RAW, un-
      // normalized t/HFK payload (each 16-bit row stored (right,left), which
      // the native blit @0x55d4c/@0x55d9c compensates for but drawGlyph does
      // not) — must yield a DIFFERENT glyph: the per-row rotation is exactly
      // the well-formed-but-wrong-syllable failure seen in the browser.
      const stale = composeKoreanGlyphBytes(C, K2raw, HIT, idx);
      if (stale.some((v, i) => v !== native[i])) prevDiffers += 1;
    }
  }
  assert.ok(nativeChecks >= 20, `per-glyph native comparisons ran (${nativeChecks})`);
  assert.ok(prevDiffers >= 1, 'the previous (unnormalized HFK) mapping differs from native for at least one syllable');
  assert.equal(prevDiffers, nativeChecks, 'the previous mapping differs from native for EVERY syllable of the line');

  // Markup/color parity (t/CTT): narration '}' gold, '&{' keyword, '&}' back.
  const colorOf = (ch, from = 0) => items.find((it) => it.char === ch && it.rawIndex >= from);
  assert.equal(colorOf('테').color, ROPE2_COLOR['}'], 'narration after } uses the native CTT gold');
  assert.equal(ROPE2_COLOR['}'], '#c69f59', '} is native #c69f59 (t/CTT)');
  assert.equal(ROPE2_COLOR['{'], '#d78330', '{ is native #d78330 (t/CTT)');
  assert.equal(ROPE2_COLOR['&'], '#ffffff', '& is native white (t/CTT)');
  assert.equal(colorOf('동').color, ROPE2_COLOR['{'], '&{ opens the keyword color');
  assert.equal(colorOf('전').color, ROPE2_COLOR['{'], 'keyword span keeps { color');
  const afterKeyword = items.find((it) => it.char === '이');
  assert.equal(afterKeyword.color, ROPE2_COLOR['}'], '&} closes the keyword back to } gold');
});

test('rop2 CP949 glyph helper: rop2Cp949GlyphBytes agrees with the native fetch and a desynced atlas throws', { skip: GLYPH_DEV_SKIP }, () => {
  assertGlyphPackStaged();
  const { C, K2, HIT } = rop2Tables();
  const payload = JSON.parse(fs.readFileSync(GLYPH_PAYLOAD, 'utf8'));
  const samples = ['테', '이', '블', '위', '에', '동', '전', '놓', '여', '있', '다', '가', '힝'];
  const dec = new TextDecoder('euc-kr');
  for (const ch of samples) {
    let found = null;
    for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX && !found; lead += 1) {
      for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail += 1) {
        if (dec.decode(Uint8Array.of(lead, trail)) === ch) { found = [lead, trail]; break; }
      }
    }
    assert.ok(found, `${ch} is a KS syllable`);
    const got = rop2Cp949GlyphBytes(payload, found[0], found[1]);
    const native = rop2NativeGlyphBytes({ c: C, hfk: K2, hit: HIT }, found[0], found[1]);
    assert.equal(got.index, ksIndexForPair(found[0], found[1]), 'helper uses the native (lead-0xb0)*94+trail-0xa1 index');
    assert.equal(got.char, ch, 'helper decodes the CP949 pair');
    assert.deepEqual([...got.bytes], [...native], `served atlas glyph for ${ch} equals the native HFK fetch`);
  }
  // A stale / desynced payload must fail loudly instead of blitting a wrong
  // syllable: swap two unicode keys and expect the RangeError.
  const broken = { ...payload, unicodeKeys: [...payload.unicodeKeys] };
  [broken.unicodeKeys[0], broken.unicodeKeys[2]] = [broken.unicodeKeys[2], broken.unicodeKeys[0]];
  assert.throws(() => rop2Cp949GlyphBytes(broken, 0xb0, 0xa1), /glyph desync/);
  assert.throws(() => rop2Cp949GlyphBytes(payload, 0xa0, 0xa1), /KS lead/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-itemuse-mapnav-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-itemuse-mapnav-faithful", async () => {
/** Pack-2 ITEM USE/COMBINE (@0x5888c) + MAP NAVIGATION (@0x44c2c): native fingerprint vs port.
 *
 * READ-ONLY job: guest ARM words are read from the analysis binary with
 * addresses (never an image); the port is imported / read as text; phone
 * cases are read as text. No src/ write, no browser run, green today.
 *
 * Method: PC+8 is APPLIED (the addls+4 slot is the DEFAULT, never case 0).
 * Branch targets are computed as addr+8+(signExtend24(word)*4).
 * Pack-1's use/combine is NOT ported here: pack 1 is table-less and
 * single-sided by its own derivation; every word below is pack 2's own.
 *
 * VERDICTS (disagreements first, both values, player impact): see
 * tests/fixtures/rop2-itemuse-mapnav-faithful/findings.json (U1-U9, N1-N4)
 * and .analysis/rop2/itemuse-mapnav-faithful.md (DIFFs; src/ is closed).
 * Defect pins below were GREEN (each asserted the CURRENT wrong port
 * behaviour with a "fix means" line). PINS MOVED (product fixed, pin now
 * asserts the native behaviour with a "move-back-means" line): U1, U2, U3,
 * U4, U6, U7, U8, U9, N1, N2, N3. LEFT: U5 (throw vs menu states 3/4/5 —
 * returning states would break sibling-owned tests/rop2-nav.test.js honest-
 * validation throws; still a defect, pin unchanged) and N4 (already MATCH).
 *
 * NEW vs models (tests/inventory-faithful.test.js pins caps incl. 0x56e44;
 * tests/worldtap-boot-faithful.test.js pins tap geometry incl. checkObject
 * @0x306fc / edge bands / canMoveMap @0x398e8; tests/rop2-surface-census.test.js
 * pins the LoadFrame PC+8 pattern; walks are covered by
 * tests/rop2-route-gates.test.js + tests/rop2-g5-routes.test.js over
 * tests/fixtures/rop2-routes/ — note: tests/rop2-routes.test.js named in the
 * brief does not exist): NEW here are the ItemPop_select dispatch words, the
 * setUseItemMode/Cursor/initUseData/changeUseItem words, the merge
 * insert-order/arm words, the onFunctions op30/op31/op46 slot branch words,
 * the changeLoadRes words + _mapToLoad triple-address + initUseData tail, and
 * every U/N defect pin.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop2-itemuse-mapnav-faithful', 'words.json'), 'utf8'));
const FINDINGS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop2-itemuse-mapnav-faithful', 'findings.json'), 'utf8'));
const VM_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'application', 'vm.js'), 'utf8');
const CASES_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');

const bin = fs.readFileSync(P2BIN);
const u32 = (addr) => bin.readUInt32LE(addr);
const hex = (v) => `0x${v.toString(16)}`;
// ARM branch (b/bl): target = addr + 8 + (signed imm24 * 4). addls tables are
// data, not branches — their base is asserted as addls-addr + 8 directly.
const branchTarget = (addr) => {
  const w = u32(addr);
  let off = w & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (addr + 8 + off * 4) >>> 0;
};

// ---- 1. onFunctions dispatch: PC+8 applied, +4 slot is DEFAULT ----

test('usecombine/nav dispatch: onFunctions cmp/addls/DEFAULT (PC+8 applied)', () => {
  assert.equal(hex(u32(0x3e9e4)), WORDS.words['0x3e9e4'], 'cmp r0,#0x4d @0x3e9e4 (77 cases: 0x00..0x4c)');
  assert.equal(hex(u32(0x3e9e8)), WORDS.words['0x3e9e8'], 'addls pc,pc,r0,lsl#2 @0x3e9e8');
  assert.equal(hex(0x3e9e8 + 8), WORDS.targets['0x3e9e8_pc_plus_8'], 'table base 0x3e9f0 = PC+8');
  assert.equal(hex(branchTarget(0x3e9e8 + 4)), WORDS.targets['0x3e9ec_default'], 'DEFAULT: addls+4 slot @0x3e9ec -> @0x3eb4c (never case 0)');
});

test('usecombine/nav dispatch: op30/op31/op46 slot branches', () => {
  assert.equal(hex(branchTarget(0x3eaa8)), WORDS.targets['0x3eaa8_op46'], 'op46 slot @0x3eaa8 -> @0x3f084 (_mapToLoad store)');
  assert.equal(hex(branchTarget(0x3ea68)), WORDS.targets['0x3ea68_op30'], 'op30 slot @0x3ea68 -> @0x3eef8 (NOT 0x3f01c: that is op33-36 setObjScript)');
  assert.equal(hex(branchTarget(0x3ea6c)), WORDS.targets['0x3ea6c_op31'], 'op31 slot @0x3ea6c -> @0x3eeec (give item + unconditional popup)');
});

// ---- 2. ItemPop_select dispatch + setUseItemMode entry ----

test('usecombine: ItemPop_select dispatch (PC+8 applied) + use-case arms', () => {
  assert.equal(hex(u32(0x588f4)), WORDS.words['0x588f4'], 'cmp r3,#3 @0x588f4 (4 menu cases)');
  assert.equal(hex(u32(0x588f8)), WORDS.words['0x588f8'], 'addls pc,pc,r3,lsl#2 @0x588f8');
  assert.equal(hex(0x588f8 + 8), WORDS.targets['0x588f8_pc_plus_8'], 'table base 0x58900 = PC+8');
  assert.equal(hex(branchTarget(0x58900)), WORDS.targets['0x58900_idx0_use'], 'idx0 use -> @0x5896c');
  assert.equal(hex(branchTarget(0x58904)), WORDS.targets['0x58904_idx1_merge'], 'idx1 merge -> @0x58944 (setMergedItem)');
  assert.equal(hex(branchTarget(0x58908)), WORDS.targets['0x58908_idx2_disasm'], 'idx2 disasm -> @0x58928 (ItemMenu mode r2=0)');
  assert.equal(hex(branchTarget(0x5890c)), WORDS.targets['0x5890c_idx3_transfer'], 'idx3 transfer -> @0x58910');
  // Entry pre-clears BEFORE the dispatch: every confirm runs initUseData first.
  assert.ok(VM_SRC.includes('useData') && VM_SRC.includes('selectUseSlot'), 'port has the equip path (pre-clear defect U6 pinned below)');
});

test('usecombine: ItemPop_setUseItemMode @0x5888c words + callees', () => {
  assert.equal(hex(u32(0x5888c)), WORDS.words['0x5888c'], 'ldr r2,[pc,#0x34] @0x5888c');
  assert.equal(hex(branchTarget(0x588a8)), WORDS.targets['0x5888c_bl'], 'bl -> Cursor_setItemCursor @0x30280');
  assert.equal(hex(u32(0x588b0)), '0xe3a00001', 'mov r0,#1 @0x588b0 (Cursor_setShow: show the item cursor)');
  assert.equal(hex(u32(0x588b8)), '0xe3a00000', 'mov r0,#0 @0x588b8 (ItemPop_close)');
  assert.equal(hex(branchTarget(0x588c4)), WORDS.targets['0x588c4_tail'], 'tail b -> ItemMenu_init @0x58850');
  assert.equal(ROP2_ITEM_SLOT_COUNT, 12, 'port 12-slot cap (state2.js) agrees with native ItemMenu_init setMenu(2,6,12)');
});

// ---- 3. Cursor / use-data / cap words ----

test('usecombine: cursor + use-data + cap words', () => {
  assert.equal(hex(u32(0x56e44)), WORDS.words['0x56e44'], 'cmp r0,#0xb @0x56e44 => 12 slots (findBlank)');
  assert.equal(hex(u32(0x30288)), WORDS.words['0x30288'], 'cmn r0,#1 @0x30288 (Cursor_setItemCursor: r0=-1 is the disarm path)');
  assert.equal(hex(u32(0x41ff0)), WORDS.words['0x41ff0'], 'mvn r0,#0 @0x41ff0 (initUseData clears with -1)');
  assert.equal(hex(branchTarget(0x44c54)), WORDS.targets['0x44c54_tail'], 'changeLoadRes tail b -> GameData_initUseData @0x41fd0');
});

// ---- 4. Merge insert-order + arm words ----

test('usecombine: merge insert order + result0/result1 column semantics (re-decoded: CSV framing base +2)', () => {
  // getMixedResultIdx adds #4, getMixedItemIdx adds #2 (0x56ab4/0x56ae8); the
  // CSV getters' column base is +2 over the record bytes (getMixIdx i+2 ->
  // item bytes 0..2), so resultIdx(0) = recipe byte 2 = content result0 and
  // resultIdx(1) = byte 3 = result1. processItemMerge keeps the [6]-column
  // (result0) in r8 (0x57fe0 ldrh r8,[r3,r1]) and the [12]-column (result1)
  // in sl/r6 (0x57fe4) -> result0 inserts FIRST @0x5807c, result1 second
  // @0x5809c, and the QuickMenu arm (@0x580bc moveq r6,r8) prefers result1.
  assert.equal(hex(branchTarget(0x5807c)), WORDS.targets['0x5807c_bl'], 'insert #1 @0x5807c -> Item_insertItem @0x56eb4 (result0 first)');
  assert.equal(hex(branchTarget(0x5809c)), WORDS.targets['0x5809c_bl'], 'insert #2 @0x5809c -> @0x56eb4 (result1 second)');
  assert.equal(hex(u32(0x580bc)), WORDS.words['0x580bc'], 'cmp r7,#0 @0x580bc (moveq r6,r8: result1 else result0 arms)');
  assert.equal(hex(u32(0x56ab4)), WORDS.words['0x56ab4'], 'getMixedResultIdx `add r2,r1,#4` @0x56ab4 (result column = byte r1+2)');
  assert.equal(hex(u32(0x56ae8)), WORDS.words['0x56ae8'], 'getMixedItemIdx `add r2,r1,#2` @0x56ae8 (input column = byte r1+0)');
  assert.equal(hex(u32(0x57fe0)), WORDS.words['0x57fe0'], 'ldrh r8,[r3,r1] @0x57fe0 -> [6/8/10] = result0 column');
  assert.equal(hex(u32(0x57fe4)), WORDS.words['0x57fe4'], 'lsl r6,sl,#16 @0x57fe4 -> r6 = [12/14/16] = result1 column');
  assert.equal(hex(u32(0x57fe8)), WORDS.words['0x57fe8'], 'lsl r8,r8,#16 @0x57fe8');
  const s = newRop2Session();
  s.game.itemSlots = [13, 19];
  s.combineSlots(0, 1, { id: 3, in0: 13, in1: 19, result0: 25, result1: 13 });
  assert.deepEqual(s.game.itemSlots, [25, 13],
    'two-output merge lands result0 in the first free slot (0x5807c) and result1 after it (0x5809c); move-back-means = the reversed pair [13,25] the old decode banked');
  assert.equal(s.game.useData[0], 13, 'the arm is result1 (0x580bc prefers [12]) — move-back-means = arming result0 25');
});

// ---- 5. Map nav: changeLoadRes + _mapToLoad triple-address + op46 arm ----

test('mapnav: GameFrame_changeLoadRes @0x44c2c words + Map_loadMap call', () => {
  assert.equal(hex(u32(0x44c2c)), WORDS.words['0x44c2c'], 'ldr r3,[pc,#0x24] @0x44c2c');
  assert.equal(hex(branchTarget(0x44c44)), WORDS.targets['0x44c44_bl'], 'bl -> Map_loadMap @0x60f60 (takes ONLY the map id)');
  assert.equal(hex(u32(0x44c58)), WORDS.words['0x44c58'], 'literal @0x44c58 -> _mapToLoad holder base');
  assert.equal(hex(u32(0x44c5c)), WORDS.words['0x44c5c'], 'literal @0x44c5c -> 0x834 (_mapToLoad GOT offset)');
});

test('mapnav: op46 arm @0x3f084 stores _mapToLoad and stops the pump with 0', () => {
  assert.equal(hex(u32(0x3f084)), '0xe7945005', 'op46 arm head @0x3f084 (Token_get(1) frame)');
  assert.equal(hex(u32(0x3f0a0)), '0xe3a00000', 'mov r0,#0 in op46 arm (stop pump; tail runs on later busy frames)');
  assert.equal(hex(u32(0x3f09c)), '0xe5d5200e', 'ldrb result byte in op46 arm (u8 operand, zero-extended store)');
  // The SAME 0x834 offset is read three ways: op46 store, tickEvent drain, changeLoadRes load.
  assert.ok(VM_SRC.includes('pendingMapId'), 'port defers via pendingMapId (tail-discard defect N1 pinned below)');
});

// ---- 6. DEFECT PINS (green: current wrong behaviour + fix-means) ----

function newRop2Session() {
  return new Rop2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}

// Minimal two-room rig for the N1/N2 drain proofs (empty entry chunks decode
// to zero nodes, so both rooms idle immediately; image 1 is stub-dimensioned).
function newNavSession(startMap) {
  const mk = (id) => ({
    id, imageId: 1, doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] },
    strings: { entries: [] },
  });
  const s = new Rop2GameSession({
    maps: [mk(5), mk(6)], sprites: [],
    imageDimensions: new Map([[1, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.loadMap(startMap);
  drainNavSession(s);
  return s;
}

function drainNavSession(s, limit = 9000) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`nav drain stall: wait=${s.wait} map=${s.mapId}`);
    if (s.error) throw new Error(`nav VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'minigame' || s.wait === 'gameover' || s.wait === 'credits') return;
    if (s.wait === null && s.funcQueue.length === 0) return;
    s.tick();
  }
}

test('U1 (FIXED): combine gates on the HELD mix bytes; off-menu facades fail closed on order — fix means the single-sided table lookup', () => {
  const s = newRop2Session();
  // Reverse-order with NO held table (off-menu facade): rejected. The native
  // candidate table is read single-sided from the held mix bytes
  // (ItemPop_setMergedItem @0x57300); with no table the facade requires the
  // forward (in0-held) order.
  s.game.itemSlots = [2, 1];
  assert.throws(
    () => s.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 }),
    /expects 1\+2/,
    'move-back-means: if a reverse no-table combine succeeds again, the held-single-sided gate regressed (sequence skip / softlock class)',
  );
  assert.deepEqual(s.game.itemSlots, [2, 1], 'rejected merge never mutates');
  // Forward with no table (the prologue shape) still works.
  s.game.itemSlots = [1, 2];
  s.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 });
  assert.deepEqual(s.game.itemSlots, [3], 'forward off-menu merge unaffected');
  // With the held table: set-match in either order when listed (recipe 4 is
  // listed by BOTH items 27 and 28 — 27 frozen route steps merge held-28).
  s.game.itemSlots = [28, 27];
  s.combineSlots(0, 1, { id: 4, in0: 27, in1: 28, result0: 29, heldMix: [4, -1, -1] });
  assert.deepEqual(s.game.itemSlots, [29], 'listed reverse merge with the table succeeds (getMixedOtherIdx @0x56b1c is order-free)');
  // Menu-dead row (recipe 27: neither 118.mix nor 114.mix lists it) rejected.
  s.game.itemSlots = [118, 114];
  assert.throws(
    () => s.combineSlots(0, 1, { id: 27, in0: 118, in1: 114, result0: 133, heldMix: [-1, -1, -1] }),
    /menu-dead/,
    'move-back-means: if a menu-dead row merges, the heldMix listing gate regressed',
  );
  assert.deepEqual(s.game.itemSlots, [118, 114], 'rejected merge never mutates');
});

test('U2/U7 (FIXED): merge/disasm re-home the actor on the hero EXCEPT when the post-op bag holds exactly one item (changeUseItem @0x4202c skips the actor store on count==1); snapshot[2] mirrors it', () => {
  assert.equal(hex(branchTarget(0x42038)), '0x56f7c', 'bl @0x42038 -> Item_getCountAll @0x56f7c');
  assert.equal(hex(u32(0x42050)), '0xe3500401', 'cmp r0,#0x1000000 @0x42050 (post-insert count == 1?)');
  assert.equal(hex(u32(0x42054)), '0xe1c240b0', 'strh r4,[r2] @0x42054 (the type store ALWAYS runs)');
  assert.equal(hex(branchTarget(0x42058)), '0x4206c', 'beq @0x42058 skips the actor store @0x42060-0x42068 when count == 1');
  assert.equal(hex(u32(0x42068)), '0xe5c23003', 'strb r3,[r2,#3] @0x42068 (the hero re-home)');
  // One-item merge: the actor is PRESERVED (the old port re-homed to the
  // hero here, so shipped scene-2 C8 queued F28 instead of F29).
  const s = newRop2Session();
  s.game.itemSlots = [1, 2];
  s.game.useData = [-1, -1, -1];
  s.game.useDataChar = 2; // simulated post-charMenuSelect divert
  s.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 });
  assert.deepEqual(s.game.itemSlots, [3]);
  assert.equal(s.game.useDataChar, 2, 'move-back-means: if the actor re-homes on a one-item merge, the @0x42058 count-one skip regressed (cond-6 reads the hero; shipped 2/C8 takes F28 instead of F29)');
  assert.equal(s.snapshot().useData[2], 2, 'move-back-means: snapshot[2] must equal the live actor (single native +3 store)');
  assert.equal(s.game.cursorType, 1, 'the cursor still arms (the setItemCursor tail @0x42080 runs regardless of count)');
  assert.equal(s.game.useData[0], 3, 'the type store @0x42054 still runs on count == 1');
  // Multi-item merge: the re-home DOES run.
  const m = newRop2Session();
  m.game.itemSlots = [1, 2, 9];
  m.game.useDataChar = 2;
  m.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 });
  assert.deepEqual(m.game.itemSlots, [9, 3]);
  assert.equal(m.game.useDataChar, 0, 'count != 1: the hero re-home runs (@0x42060-0x42068)');
  // One-item disassembly: the actor is PRESERVED too.
  const t = newRop2Session();
  t.game.itemSlots = [10];
  t.game.useDataChar = 2; // simulated divert
  t.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.deepEqual(t.game.itemSlots, [11]);
  assert.equal(t.game.useDataChar, 2, 'move-back-means: if the actor re-homes on a one-item disassembly, the @0x42058 skip regressed (shipped DI_4 row 0 feeds 2/C8)');
  assert.equal(t.snapshot().useData[2], 2, 'snapshot mirrors the preserved actor');
  // Multi-item disassembly: the re-home runs.
  const d = newRop2Session();
  d.game.itemSlots = [10, 2];
  d.game.useDataChar = 2;
  d.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.deepEqual(d.game.itemSlots, [2, 11]);
  assert.equal(d.game.useDataChar, 0, 'count != 1: the disasm arm re-homes too');
});

test('U3 (FIXED): disasm accepts u8 and s8-negative outputs 133..136 — fix means the Item_insertItem u8 mask', () => {
  const s = newRop2Session();
  s.game.itemSlots = [10];
  s.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [133], itemDisAsm: 0 });
  // [round-2 item 8] Item_insertItem stores `and r4,r4,#0xff` (@0x56ee0) via
  // strh: the bag holds the u8 133, not the s8 -123.
  assert.deepEqual(s.game.itemSlots, [133], 'bag stores the u8 byte (133 & 0xff, Item_insertItem @0x56ee0)');
  assert.equal(s.game.useData[0], 133, 'the armed TYPE keeps the u8 id cond-11 compares');
  // The s8-negative spelling of the same byte is the same item (CSV_getByte ldrsb).
  const t = newRop2Session();
  t.game.itemSlots = [10];
  t.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [-123], itemDisAsm: 0 });
  assert.deepEqual(t.game.itemSlots, [133], 'move-back-means: if s8-negative outputs throw again, high-item disassembly regressed (latent DI_4 class)');
  assert.equal(t.game.useData[0], 133);
});

test('U4 (FIXED): inputs consumed by TYPE scan (Item_removeItem @0x56fd4 x2), not slot index — fix means first-instance removal per input', () => {
  assert.ok(!VM_SRC.includes('i !== first && i !== second'), 'move-back-means: the slot-exact filter must never return (native frees by type scan @0x5804c/@0x58064)');
  const s = newRop2Session();
  s.game.itemSlots = [1, 2, 1]; // a spare copy of input 1 sits in the bag
  s.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 });
  assert.deepEqual(s.game.itemSlots, [1, 3], 'one copy of each input consumed by type scan; the spare survives exactly once (single-spend)');
});

test('U5 (DEFECT): failure throws, native parks menu state 3/4/5 — fix means in-menu error states', () => {
  const s = newRop2Session();
  s.game.itemSlots = [5, 7];
  assert.throws(
    () => s.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 }),
    /expects 1\+2/,
    'PINNED WRONG: native sets ItemMenu/QuickMenu error state (3/4/5) with drawError art, never throws',
  );
});

test('U6 (FIXED): equip pre-clears at entry (initUseData @0x588e8) — a failed equip keeps no stale arm', () => {
  const s = newRop2Session();
  s.game.itemSlots = [5, 7];
  s.selectUseSlot(0);
  assert.deepEqual([s.game.cursorType, s.game.useData[0]], [1, 5]);
  assert.throws(() => s.selectUseSlot(9), /out of range/, 'empty-slot equip throws');
  assert.deepEqual(s.game.useData, [-1, -1, -1], 'move-back-means: if the old arm survives a failed equip, the @0x588e8 pre-clear regressed');
  assert.equal(s.game.cursorType, 0, 'pre-clear disarms with the tuple');
  assert.equal(s.game.useDataChar, 0, 'actor re-homed on the hero with the clear');
  assert.equal(s.snapshot().useData[2], 0, 'snapshot mirrors the cleared actor');
});

test('U8 (FIXED): pack-2 validators enforce 12 (ROP2_ITEM_SLOT_COUNT); the shared 15 stays pack-1 — fix means pack-gating', () => {
  assert.equal(INVENTORY_MAX_SLOTS, 15, 'shared cap untouched (pack-1 native cmp #0xe @0x4a34c)');
  assert.equal(ROP2_ITEM_SLOT_COUNT, 12, 'pack-2 native cmp r0,#0xb @0x56e44');
  const s = newRop2Session();
  s.game.itemSlots = Array.from({ length: 13 }, (_, i) => i);
  assert.throws(() => s.validateRunBanks(), /at most 12/,
    'move-back-means: if 13+ slots validate for pack 2, the pack gate regressed (a 13th pickup banks live yet vanishes on save->continue)');
  s.game.itemSlots = Array.from({ length: 12 }, (_, i) => i);
  s.validateRunBanks();
});

test('U9 (FIXED): disasm runs the @0x57ec8 notify tail (popup + sfx) — fix means ItemMenu_setNotifyItem + setEvtPopup + SM_PlayEff', () => {
  const s = newRop2Session();
  s.game.itemSlots = [10, 2];
  const n = s.effects.length;
  s.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  const tail = s.effects.slice(n);
  assert.ok(tail.some((e) => e.type === 'popup' && e.popupType === 0 && e.itemId === 11),
    'move-back-means: if the disasm notify popup disappears, the @0x57ec8 tail regressed');
  assert.ok(tail.some((e) => e.type === 'sound'), 'SM_PlayEff journalled with the notify');
  // (The menu-layer merge notice (src/ui/rop2/menu.js `noticeText`) was
  // dropped to complete this half: the VM merge path emits no notify,
  // matching native ItemPop_setMergedItem @0x57300.)
});

test('N1 (FIXED): post-op46 tails execute before _mapToLoad is consumed — fix means the busy-frames drain honours them', () => {
  // Corpus scan (checked in .analysis): 399/399 op46 sites are chunk-last, so
  // the live tail is the queued remainder; op46 parks stop-pump-only
  // (wait='yield', return 0) and postDrain consumes pendingMapId at FULL drain.
  assert.ok(VM_SRC.includes("this.wait = 'yield'"), 'op46 parks yield (stop pump only, never a tail discard)');
  const s = newNavSession(5);
  s.funcQueue.push({
    id: 991, pc: 0,
    instructions: [
      { opcode: 46, operands: Uint8Array.from([6]), offset: 0 },
      { opcode: 47, operands: Uint8Array.from([3]), offset: 2 }, // synthetic tail op
    ],
  });
  s.pump();
  assert.equal(s.wait, 'yield', 'op46 stops the pump with the tail still queued');
  drainNavSession(s);
  assert.equal(s.mapId, 6, 'drain consumed _mapToLoad into the target room');
  const tail = s.effects.filter((e) => e.type === 'mapImage');
  assert.ok(tail.length > 0 && tail[tail.length - 1].imageId === 3,
    'move-back-means: if a post-op46 tail no longer executes before the map load, the busy-frames drain regressed');
  const loads = s.effects.filter((e) => e.type === 'mapLoad');
  assert.equal(loads[loads.length - 1].targetMapId, 6, 'the consumed load is the op46 target');
});

test('N2 (FIXED): op24 banks [ev+0x45a]; a following op46 drains with setLoadWhat(5), so the menu handoff wins over the target room', () => {
  const code = VM_SRC.replace(/\/\/.*$/gm, '');
  assert.ok(code.includes('ev45a'), 'the [0x45a] latch is banked (writer: op24 SM_ReleaseBgSnd)');
  // Control: bare op46 drains with setLoadWhat(4).
  const s = newNavSession(5);
  s.funcQueue.push({ id: 992, pc: 0, instructions: [{ opcode: 46, operands: Uint8Array.from([6]), offset: 0 }] });
  drainNavSession(s);
  assert.equal(s.mapId, 6);
  assert.equal(s.effects.filter((e) => e.type === 'mapLoad').at(-1).loadWhat, 4);
  // op24-then-op46: EventMgr_tickEvent @0x3fab4 first sets loadWhat(4), then
  // @0x3fabc reads [ev+0x45a] and @0x3fad0 overwrites it with loadWhat(5).
  // LoadFrame_Process @0x5b740 (loadWhat 5) runs GameFrame_ReleaseRes +
  // GameFrame_changeFreeRes and never calls GameFrame_changeLoadRes @0x44c2c
  // (that is only the loadWhat-4 arm @0x5b7dc), so the pending op46 target
  // room is NOT loaded: the menu handoff wins.
  const t = newNavSession(5);
  t.funcQueue.push({
    id: 993, pc: 0,
    instructions: [
      { opcode: 24, operands: Uint8Array.from([]), offset: 0 },
      { opcode: 46, operands: Uint8Array.from([6]), offset: 1 },
    ],
  });
  drainNavSession(t);
  assert.equal(t.mapId, 5, 'loadWhat 5 is the MainFrame handoff; LoadFrame_Process never loads the op46 target');
  assert.equal(t.pendingMapId, null, 'the pending target is consumed by the drain');
  const loaded = t.effects.filter((e) => e.type === 'mapLoad').at(-1);
  assert.equal(loaded.loadWhat, 5,
    'move-back-means: if op24-then-op46 drains with loadWhat 4, the [0x45a] override regressed');
  assert.equal(loaded.targetMapId, null, 'the loadWhat-5 handoff carries no map target');
});

test('N3 (FIXED): op46 operand masked to u8 (ldrb zero-extend) — fix means masking like the op21 path', () => {
  const s = newRop2Session();
  s.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 46, operands: [511], offset: 0 });
  assert.equal(s.pendingMapId, 255, 'move-back-means: if the op46 store is unmasked again, the ldrb mirror regressed');
  assert.equal(s.effects.filter((e) => e.type === 'transition').at(-1).targetMapId, 255);
  assert.ok(VM_SRC.includes('operands[0] & 0xff'), 'op21 path masks (contrast kept for the N3 fix)');
});

test('N4 (MATCH): arrival is single-mapId deterministic — same door + same point, same room + same arrival', () => {
  assert.ok(/enterMap\(mapId\)/.test(VM_SRC), 'enterMap takes only the map id (native Map_loadMap @0x60f60 takes only the id)');
});

// ---- 7. Phone-case blindness (read-only text pins) ----

test('blindness: phone cases exist but never probe the defects', () => {
  for (const id of ['rop2-world-tap-object-event', 'rop2-world-tap-door-transition', 'rop2-world-tap-edge-cross', 'rop2-native-combine-menu', 'rop2-native-disassemble-menu', 'rop2-acquisition-popup']) {
    assert.ok(CASES_SRC.includes(`id: '${id}'`), `phone case present: ${id}`);
  }
  assert.ok(!CASES_SRC.includes('heldMix'), 'no phone case passes heldMix (U1 invisible)');
  assert.ok(!CASES_SRC.includes('menu-dead'), 'no phone case attempts a menu-dead row (U1 invisible)');
  assert.ok(!CASES_SRC.includes('useDataChar'), 'no phone case asserts the item-use actor (U2/U7 invisible)');
  assert.ok(!CASES_SRC.includes('reverse'), 'no phone case attempts a reverse-order combine (U1 invisible)');
});

test('fixture cross-check: every pinned word matches the binary', () => {
  for (const [addr, word] of Object.entries(WORDS.words)) {
    assert.equal(u32(Number(addr)), Number(word), `fixture word @${addr}`);
  }
  assert.equal(FINDINGS.defects.length, 13, 'findings carry U1-U9 + N1-N4 (13 rows)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-letterbox-clamp.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-letterbox-clamp", async () => {
/** APK-parity input audit fixes: the RoP2 letterbox (bezel) touch clamp
 * (FACT 3), the primary-button filter (FACT 4), the zero-rect guard seam
 * (FACT 5) and the reliable pack-aware orientation lock (FACT 1/2).
 *
 * Native basis: MainActivity$GameSurface.onTouchEvent folds every
 * out-of-frame touch onto the play-area edge (x→0..239 const/16 #239
 * 0x03c576, y→0..399 0x03c5a0) instead of dropping it, and android:
 * screenOrientation on the single MainActivity is 1 (portrait) for games
 * 1..3 and 0 (landscape) for game 4 with v6 configChanges=0x1db0.
 * The touch instruction sites above are v4 evidence; v6 derivation awaits W3/W5. The port
 * previously REJECTED out-of-range points in the RoP2 canvas handler
 * (screen is stuck at 'loading' there, so RoP1's margin clamp never
 * armed), leaving the 16-row 수첩/CLR and 상황 '*' softkeys silent from
 * the black bars public/styles.css renders. Tests drive the REAL modular
 * Pack-1 input-router lane and its exported seams — no source-string checks. */

let currentRect = { left: 0, top: 97, width: 390, height: 650 }; // 390x844 phone, ~97px bars

/** Minimal document/canvas pair plus the real modular Pack-1 input-router lane.
 *  The lane owns the bezel clamp, the canonical `setMarginTapHandler` seam and
 *  the key/pointer guards; no browser boot is needed. */
const createDocHost = () => {
  const docListeners = {};
  const doc = {
    hidden: false,
    addEventListener: (type, fn) => { (docListeners[type] ??= []).push(fn); },
    removeEventListener: (type, fn) => { docListeners[type] = (docListeners[type] ?? []).filter((item) => item !== fn); },
    getElementById: () => null,
    querySelector: () => null,
  };
  const canvas = {
    width: 240,
    height: 400,
    dataset: {},
    ownerDocument: doc,
    addEventListener: () => {},
    getBoundingClientRect: () => ({ ...currentRect }),
  };
  const c = createRop1HostContextBase({ dom: { canvas } });
  c.state.screen.screen = 'loading'; // the RoP2 canvas lane is still loading
  c.state.session.gamePackId = 1; // detached harness default
  installRop1InputRouterLane(c);
  return { c, canvas, doc, docListeners };
};

/** Fire every document-level pointerdown handler (the margin clamp runs
 * first; the ghost-click filter registered on the document fallback owner
 * is inert for non-touch events). */
const fireDocPointerdown = (host, event) => {
  for (const fn of host.docListeners.pointerdown ?? []) fn(event);
};
const bodyTarget = () => ({ tagName: 'BODY', closest: () => null });

// ---------------------------------------------------------------- clamp

test('RoP2 fold: out-of-frame points land on the native edge values, identical to RoP1 (0..239 / 0..399)', () => {
  // The clamp is pack-shared: the RoP2 canvas mapper and margin path both
  // run their raw point through clampTouchToFrame (GameSurface.onTouchEvent
  // 0x03c576/0x03c5a0), exactly the RoP1 fold.
  assert.deepEqual(clampTouchToFrame(-30, 700), { x: 0, y: 399 });
  assert.deepEqual(clampTouchToFrame(400, -5), { x: 239, y: 0 });
  assert.deepEqual(clampTouchToFrame(239.9, 399.9), { x: 239, y: 399 });
  assert.deepEqual(clampTouchToFrame(-0.5, -0.5), { x: 0, y: 0 });
  // RoP2 multiply-before-divide mapping of a bar tap == RoP1 fold result.
  const rect = currentRect;
  const clientX = 350; const clientY = 800; // bottom black bar of a 390x844 phone
  const rop2 = clampTouchToFrame(
    ((clientX - rect.left) * 240) / rect.width,
    ((clientY - rect.top) * 400) / rect.height,
  );
  const rop1 = clampTouchToFrame(
    ((clientX - rect.left) / rect.width) * 240,
    ((clientY - rect.top) / rect.height) * 400,
  );
  assert.deepEqual(rop2, rop1);
  assert.deepEqual(rop2, { x: 215, y: 399 });
  // A NaN coordinate is unprojectable: null, never a false tap.
  assert.equal(clampTouchToFrame(NaN, 200), null);
});

test('RoP2 fold: a black-bar point over the CLR zone resolves to the notebook softkey', () => {
  // Folded edge point (215,399) sits inside the native idle zone
  // x200..240 / y384..400 (수첩/CLR) — the tap the old REJECT dropped.
  assert.deepEqual(hitTestRoP2IdleBottom(215, 399), { key: 'CLR', action: 'notebook' });
  // The exact fold of a real bar tap lands there:
  const rect = currentRect;
  const clamped = clampTouchToFrame(
    ((350 - rect.left) * 240) / rect.width,
    ((820 - rect.top) * 400) / rect.height,
  );
  const hit = hitTestRoP2IdleBottom(clamped.x, clamped.y);
  assert.equal(hit?.action, 'notebook');
});

test('pack-aware margin routing: the installed RoP2 handler gets the folded point while screen stays "loading"', () => {
  const host = createDocHost();
  const routed = [];
  host.c.api.setMarginTapHandler((clamped, event) => { routed.push({ clamped, event }); });
  try {
    const event = { target: bodyTarget(), clientX: -40, clientY: 900, button: 0 };
    fireDocPointerdown(host, event);
    assert.equal(routed.length, 1, 'letterbox tap routed to the RoP2 handler (no screen gate)');
    assert.deepEqual(routed[0].clamped, { x: 0, y: 399 });
    assert.equal(routed[0].event, event, 'the pointerdown itself is handed to the shared wrapper');
    // DOM-control exclusion list still wins: real controls keep their gestures.
    fireDocPointerdown(host, { target: { tagName: 'BUTTON' }, clientX: 10, clientY: 10, button: 0 });
    fireDocPointerdown(host, { target: { tagName: 'A' }, clientX: 10, clientY: 10, button: 0 });
    fireDocPointerdown(host, { target: { tagName: 'DIV', isContentEditable: true, closest: () => null }, clientX: 10, clientY: 10, button: 0 });
    fireDocPointerdown(host, { target: { tagName: 'DIV', closest: () => ({ matched: true }) }, clientX: 10, clientY: 10, button: 0 });
    fireDocPointerdown(host, { target: host.canvas, clientX: 10, clientY: 10, button: 0 });
    assert.equal(routed.length, 1, 'DOM controls (and the canvas) never route through the clamp');
  } finally {
    host.c.api.setMarginTapHandler(null);
  }
  assert.equal(routed.length, 1, 'clearing the seam restores the RoP1-only gate');
});

test('RoP1 clamp pin: pack-1 routing stays screen-gated (loading-screen touches drop) and folds identically', () => {
  // No multi-pack handler installed: the margin listener keeps the
  // `screen === 'title' || 'game'` routing condition, so with screen still
  // 'loading' nothing routes — and the fold it WOULD route is the same
  // native edge value.
  const host = createDocHost();
  currentRect = { left: 0, top: 0, width: 360, height: 600 };
  fireDocPointerdown(host, { target: bodyTarget(), clientX: 180, clientY: 700, button: 0 });
  const fold = clampTouchToFrame(((180 - 0) / 360) * 240, ((700 - 0) / 600) * 400);
  assert.deepEqual(fold, { x: 120, y: 399 });
  // In-frame Pack-1 logic is untouched (integer touch space, R37 pins).
  const p = eventLogicalPoint({ clientX: 195.9, clientY: 585 }, host.c);
  assert.deepEqual(p, { x: 130, y: 390 });
  currentRect = { left: 0, top: 97, width: 390, height: 650 };
});

test('FACT 4 button filter: right/middle pointerdowns are dropped, primary (and touch) kept', () => {
  assert.equal(isPrimaryPointerButton({ button: 0 }), true);
  assert.equal(isPrimaryPointerButton({ button: 1 }), false);
  assert.equal(isPrimaryPointerButton({ button: 2 }), false);
  assert.equal(isPrimaryPointerButton({}), false);
  assert.equal(isPrimaryPointerButton(null), false);
});

// ------------------------------------------------------- orientation

test('FACT 1 orientation lives on the pack descriptor: 1..3 portrait, 4 landscape', () => {
  assert.equal(ROP1_PACK.orientation, 'portrait');
  assert.equal(ROP2_PACK.orientation, 'portrait');
  assert.equal(ROP3_PACK.orientation, 'portrait');
  assert.equal(getPackOrientation(getGamePack(4)), 'landscape');
  assert.equal(SERIES_PACKS[3].id, 4);
  assert.equal(SERIES_PACKS[3].orientation, 'landscape');
  // Unknown/garbage values normalize to the series default.
  assert.equal(getPackOrientation(undefined), 'portrait');
  assert.equal(getPackOrientation({ orientation: 'sensor' }), 'portrait');
});

test('FACT 2 lock: rejection never latches (retry armed), acceptance latches, and the pack orientation is what gets locked', async () => {
  const calls = [];
  const host = createRop1HostContextBase();
  globalThis.window = {
    screen: {
      orientation: {
        lock: (mode) => { calls.push(mode); return Promise.reject(new Error('orientation lock unsupported')); },
      },
    },
  };
  try {
    assert.equal(await lockActiveOrientation(host), false, 'rejection resolves unheld');
    assert.equal(isOrientationLockHeld(host), false, 'a rejection must NOT burn the attempt (FACT 2 latch-on-success)');
    assert.deepEqual(calls, ['portrait'], 'pack 1 locks the portrait manifest orientation (screenOrientation=1)');
    // Re-armed: the next attempt (event re-assert or gesture) really retries.
    globalThis.window.screen.orientation.lock = (mode) => { calls.push(mode); return Promise.resolve(); };
    assert.equal(await lockActiveOrientation(host), true, 'retry lands after the rejection');
    assert.equal(isOrientationLockHeld(host), true);
    assert.deepEqual(calls, ['portrait', 'portrait']);
    // The locked type comes from the ACTIVE PACK, not a constant: game 4's
    // descriptor (landscape, screenOrientation=0) locks landscape.
    setActiveGamePack(getGamePack(4));
    assert.equal(activeScreenOrientation(), 'landscape');
    assert.equal(await lockScreenOrientation(activeScreenOrientation(), host), true);
    assert.equal(calls[calls.length - 1], 'landscape');
  } finally {
    setActiveGamePack(ROP1_PACK);
    delete globalThis.window;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-loader-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-loader-boundary", async () => {
// [S01-07] Native EventMgr_tickEvent @0x3fa04:
// When an event script ends with _mapToLoad >= 0 (set by op46 @0x3f084) or
// [em+0x45a] != 0 (set by op24 @0x3efc8), tickEvent @0x3faa8-0x3fad0 requests
// LoadFrame kind 4 or 5 via LoadFrame_setLoadWhat @0x5b598 and returns 0.
// EventMgr_Render exits without painting the destination.
// Frame 1: wait is 'loader', destination map is not loaded yet (prior display retained).
// Frame 2: LoadFrame_Process @0x5b6f8 loads the destination map (changeLoadRes @0x44c2c)
// or opens the main menu (MenuFrame_OnMsgOpen).

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

test('S01-07: native EventMgr_tickEvent sets LoadFrame 4 or 5 on event completion', () => {
  const binPath = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (fs.existsSync(binPath)) {
    const buf = fs.readFileSync(binPath);
    // 0x3fab4: mov r0, #4 (kind 4: map load)
    assert.equal(buf.readUInt32LE(0x3fab4), 0xe3a00004, 'mov r0, #4');
    // 0x3fab8: bl LoadFrame_setLoadWhat
    assert.equal(buf.readUInt32LE(0x3fab8) >>> 24, 0xeb, 'bl LoadFrame_setLoadWhat (4)');
    // 0x3facc: mov r0, #5 (kind 5: main menu)
    assert.equal(buf.readUInt32LE(0x3facc), 0xe3a00005, 'mov r0, #5');
    // 0x3fad0: bl LoadFrame_setLoadWhat
    assert.equal(buf.readUInt32LE(0x3fad0) >>> 24, 0xeb, 'bl LoadFrame_setLoadWhat (5)');
  }
});

function createSession() {
  const maps = [
    {
      id: 0,
      imageId: 0,
      functions: {
        count: 2,
        chunks: [
          { id: 0, instructions: [] },
          { id: 1, instructions: [{ opcode: 46, operands: Uint8Array.from([1]), offset: 0 }] },
        ],
      },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    },
    {
      id: 1,
      imageId: 1,
      functions: {
        count: 1,
        chunks: [{ id: 0, instructions: [{ opcode: 39, operands: Uint8Array.from([10]), offset: 0 }] }],
      },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    },
    {
      id: 5,
      imageId: 5,
      functions: {
        count: 2,
        chunks: [
          { id: 0, instructions: [] },
          { id: 1, instructions: [{ opcode: 24, operands: Uint8Array.from([]), offset: 0 }] },
        ],
      },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    },
  ];
  const dims = new Map([[0, { w: 275, h: 206 }], [1, { w: 275, h: 206 }], [5, { w: 275, h: 206 }]]);
  return new Rop2GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP2_PACK, clearCount: 0 });
}

test('S01-07: op46 scene transition installs loader frame on frame 1, enters destination on frame 2', () => {
  const session = createSession();
  session.loadMap(0);
  assert.equal(session.mapId, 0);

  // Queue function 1 containing op46[1]
  session.funcQueue = [{ id: 1, pc: 0, instructions: [{ opcode: 46, operands: Uint8Array.from([1]), offset: 0 }] }];
  session.pump();

  // Frame 0: op46 yields, target map 1 is pending
  assert.equal(session.wait, 'yield');
  assert.equal(session.pendingMapId, 1);
  assert.equal(session.mapId, 0, 'scene 0 is still current at frame 0');

  // Frame 1: tick completes the old event script and installs LoadFrame 4
  session.effects = [];
  session.tick(50);
  assert.equal(session.wait, 'loader', 'frame 1 parks on wait: "loader"');
  assert.equal(session.pendingLoader?.kind, 4, 'pending loader kind is 4 (map load)');
  assert.equal(session.pendingLoader?.targetMapId, 1, 'target map is 1');
  assert.equal(session.mapId, 0, 'scene 0 display is retained on frame 1');
  assert.ok(
    session.effects.some((e) => e.type === 'frameBoundary' && e.owner === 'loader' && e.phase === 'retired'),
    'frame 1 emits loader frameBoundary retired'
  );
  assert.ok(!session.effects.some((e) => e.type === 'mapLoad'), 'mapLoad effect is NOT emitted on frame 1');

  // Frame 2: tick executes LoadFrame_Process -> loads scene 1 and runs its entry event
  session.effects = [];
  session.tick(50);
  assert.equal(session.mapId, 1, 'scene 1 is loaded on frame 2');
  assert.ok(
    session.effects.some((e) => e.type === 'mapLoad' && e.targetMapId === 1 && e.loadWhat === 4),
    'frame 2 emits mapLoad with targetMapId: 1 and loadWhat: 4'
  );
  assert.ok(
    session.effects.some((e) => e.type === 'mapEnter' && e.mapId === 1),
    'frame 2 emits mapEnter for scene 1'
  );
});

test('S01-07: op24 menu return installs loader frame on frame 1, emits main menu handoff on frame 2', () => {
  const session = createSession();
  session.loadMap(5);
  assert.equal(session.mapId, 5);

  // Queue function 1 containing op24
  session.funcQueue = [{ id: 1, pc: 0, instructions: [{ opcode: 24, operands: Uint8Array.from([]), offset: 0 }] }];
  session.pump();

  // Frame 0: op24 yields, ev45a is 1
  assert.equal(session.wait, 'yield');
  assert.equal(session.ev45a, 1);

  // Frame 1: tick completes the old event script and installs LoadFrame 5
  session.effects = [];
  session.tick(50);
  assert.equal(session.wait, 'loader', 'frame 1 parks on wait: "loader"');
  assert.equal(session.pendingLoader?.kind, 5, 'pending loader kind is 5 (main menu)');
  assert.ok(
    session.effects.some((e) => e.type === 'frameBoundary' && e.owner === 'loader' && e.phase === 'retired'),
    'frame 1 emits loader frameBoundary retired'
  );
  assert.ok(!session.effects.some((e) => e.type === 'mapLoad' && e.loadWhat === 5), 'menu handoff NOT emitted on frame 1');

  // Frame 2: tick executes LoadFrame_Process -> emits main menu loadWhat 5 handoff
  session.effects = [];
  session.tick(50);
  assert.equal(session.wait, null, 'wait is cleared on frame 2');
  assert.ok(
    session.effects.some((e) => e.type === 'mapLoad' && e.targetMapId === null && e.loadWhat === 5),
    'frame 2 emits mapLoad with loadWhat: 5'
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-map-effect-redraw-cell.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-map-effect-redraw-cell", async () => {
/** S04-V01 — op18 Map_EffdrawMap redraws the room objects with the counter the
 *  normal Map_drawMap walk already advanced (the original's ghost-image bug).
 *
 * NATIVE, EventMgr_Render @0x3fb08:
 *   @0x3fbb8 `bl Map_drawMap` — the normal object walk draws and THEN advances
 *     each counter: kind 3 stores SP_drawSprite's return at [rec+0x44]
 *     (@0x6da14) and increments it (@0x6d820-0x6d830); kind 1 stores at
 *     [desc+0x1a] (@0x6da64) and increments on even MainFrame words
 *     (@0x6d97c-0x6d9a8);
 *   @0x3fbbc `ldrb r3,[ev+0x3b1]` (the op18 latch), @0x3fbc4 `bne 0x3fd6c`;
 *   @0x3fd84 `bl Map_EffdrawMap` @0x5e64c; its object pass @0x5e8d8-0x5e8e4
 *     calls Objects_drawObject with effect = [ev+0x3b4], alpha = [ev+0x3b2]
 *     and the final flag 1.
 *   Objects_drawObject's effect arm reads the ALREADY-ADVANCED counter —
 *   kind 3 @0x6d7cc `ldrsb ip,[r7,#0x44]`, kind 1 @0x6d948 `ldrsb ip,[r7,#2]`
 *   — draws that cell through SP_drawSpriteEff (@0x6d7f0/@0x6d96c), stores the
 *   return (@0x6d7f4/@0x6d970) and the flag-1 arm returns BEFORE another
 *   increment (@0x6d7f8-0x6d7fc / @0x6d974-0x6d978). SP_drawSpriteEff clamps
 *   the cell to 0 when it is past maxFrame (@0x71a94-0x71ad0).
 * The observable result is the original's own bug: the inverted pass can draw
 * a DIFFERENT cell than the normal pass, leaving parts of the previous cell
 * visible. The port used to redraw the base pass's cached cell; S04-V01 makes
 * it reproduce the APK (marker at src/game/rop2/boot.js op18 wiring).
 *
 * Native evidence is read from the tracked pack-2 APK guest ELF
 * (assets/guest/libroomofprey2.arm32), the same binary the game ships.
 */


const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const W = 240;
const H = 400;

function readApkMember(apk, name) {
  let end = -1;
  for (let p = apk.length - 22; p >= Math.max(0, apk.length - 65557); p -= 1) {
    if (apk.readUInt32LE(p) === 0x06054b50) { end = p; break; }
  }
  assert.ok(end >= 0, 'zip end record');
  const count = apk.readUInt16LE(end + 10);
  let p = apk.readUInt32LE(end + 16);
  for (let i = 0; i < count; i += 1) {
    assert.equal(apk.readUInt32LE(p), 0x02014b50, 'zip central header');
    const n = apk.readUInt16LE(p + 28); const extra = apk.readUInt16LE(p + 30); const comment = apk.readUInt16LE(p + 32);
    if (apk.subarray(p + 46, p + 46 + n).toString('utf8') === name) {
      const method = apk.readUInt16LE(p + 10); const size = apk.readUInt32LE(p + 20); const local = apk.readUInt32LE(p + 42);
      const begin = local + 30 + apk.readUInt16LE(local + 26) + apk.readUInt16LE(local + 28);
      const packed = apk.subarray(begin, begin + size);
      return method === 8 ? zlib.inflateRawSync(packed) : Buffer.from(packed);
    }
    p += 46 + n + extra + comment;
  }
  throw new Error(`${name} not in the APK`);
}

const P2BIN = readApkMember(fs.readFileSync(path.join(ROOT, 'roomofprey2_64bit_v6.apk')), 'assets/guest/libroomofprey2.arm32');
const u32 = (va) => P2BIN.readUInt32LE(va);

function loadPack2() {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'maps.json'), 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'sprites.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
  const payloads = new Map((spritesJson.sprites || []).map((e) => [e.name, e.payloadHex]));
  const records = new Map(manifest.records.filter((r) => typeof r.name === 'string').map((r) => [r.name, r]));
  const imagesById = new Map(manifest.images.map((i) => [i.id, i]));
  const parseDefinition = (name) => (payloads.get(name) ? Uint8Array.from(Buffer.from(payloads.get(name), 'hex')) : null);
  const containerChildren = (name) => (records.get(name)?.imageIds ?? []).map((id) => {
    const im = imagesById.get(id);
    return { width: im?.width ?? 0, height: im?.height ?? 0 };
  });
  return { scenario: loadRoP2Scenario(mapsJson), spritesJson, manifest, payloads, records, imagesById, parseDefinition, containerChildren };
}

const up5 = (v) => (v << 3) | (v >> 2);
const up6 = (v) => (v << 2) | (v >> 4);
/** DM_SetBlendingTable565 mode 17 (invert) @ table 0x862a4; opaque 565 store
 *  tail of the *Clip565 leaf (opaque iff alpha >= 248). */
const invert565 = (px, i) => [
  up5(31 - (px[i] >> 3)),
  up6((31 - ((px[i + 1] >> 2) >> 1)) << 1),
  up5(31 - (px[i + 2] >> 3)),
  255,
];

test('native words: Map_EffdrawMap is the second Objects_drawObject call and reads the advanced counter', () => {
  // EventMgr_Render: Map_drawMap, the ev+0x3b1 latch, then Map_EffdrawMap.
  assert.equal(u32(0x3fbb8), 0xeb007d3a, 'bl Map_drawMap (normal walk advances the counters)');
  assert.equal(u32(0x3fbbc), 0xe5d633b1, 'ldrb r3,[r6,#0x3b1] (op18 latch)');
  assert.equal(u32(0x3fbc0), 0xe3530000, 'cmp r3,#0');
  assert.equal(u32(0x3fbc4), 0x1a000068, 'bne 0x3fd6c');
  assert.equal(u32(0x3fd84), 0xeb007a30, 'bl Map_EffdrawMap @0x5e64c');
  // EventMgr_onFunctions: op19 clears [ev+0x3b1] to 0; op18 sets it to 1.
  assert.equal(u32(0x3ecb4), 0xe3a02000, 'mov r2,#0');
  assert.equal(u32(0x3ecb8), 0xe5c323b1, 'strb r2,[r3,#0x3b1] (op19 clears latch)');
  assert.equal(u32(0x3ecd4), 0xe5c453b1, 'strb r5,[r4,#0x3b1] (op18 sets latch)');
  // Map_EffdrawMap: effect kind/alpha and final flag 1 into Objects_drawObject.
  assert.equal(u32(0x5e8d8), 0xe3a0c001, 'mov ip,#1 (final flag)');
  assert.equal(u32(0x5e8e0), 0xe58dc008, 'str ip,[sp,#8]');
  assert.equal(u32(0x5e8e4), 0xeb003b72, 'bl Objects_drawObject @0x6d6b4');
  // Normal kind-3 draw: read counter, draw, store return, then increment.
  assert.equal(u32(0x6d9f4), 0xe1d7c4d4, 'ldrsb ip,[r7,#0x44]');
  assert.equal(u32(0x6da14), 0xe5c70044, 'strb r0,[r7,#0x44] (SP return)');
  assert.equal(u32(0x6d820), 0xe5d76044, 'ldrb r6,[r7,#0x44]');
  assert.equal(u32(0x6d828), 0xe2866001, 'add r6,r6,#1');
  assert.equal(u32(0x6d830), 0xe5c76044, 'strb r6,[r7,#0x44]');
  // Effect kind-3 draw: read the SAME word (now advanced), draw, store return,
  // flag 1 returns before another increment.
  assert.equal(u32(0x6d7cc), 0xe1d7c4d4, 'ldrsb ip,[r7,#0x44] (post-walk counter)');
  assert.equal(u32(0x6d7f0), 0xeb00108a, 'bl SP_drawSpriteEff @0x71a20');
  assert.equal(u32(0x6d7f4), 0xe5c70044, 'strb r0,[r7,#0x44] (SP return)');
  assert.equal(u32(0x6d7f8), 0xe3580000, 'cmp r8,#0 (final flag)');
  assert.equal(u32(0x6d7fc), 0x1affffba, 'bne return (no second increment)');
  // Kind-1 overlay twins: desc+0x1a / [r7,#2].
  assert.equal(u32(0x6d948), 0xe1d7c0d2, 'ldrsb ip,[r7,#2] (post-walk cell)');
  assert.equal(u32(0x6d96c), 0xeb00102b, 'bl SP_drawSpriteEff @0x71a20');
  assert.equal(u32(0x6d970), 0xe5c70002, 'strb r0,[r7,#2] (SP return)');
  assert.equal(u32(0x6d974), 0xe3580000, 'cmp r8,#0');
  assert.equal(u32(0x6d978), 0x1affff5b, 'bne return');
  // SP_drawSpriteEff normalises a past-the-end cell to 0 before drawing.
  assert.equal(u32(0x71a94), 0xe59d3038, 'ldr r3,[sp,#0x38] (requested cell)');
  assert.equal(u32(0x71abc), 0x13a02000, 'movne r2,#0');
  assert.equal(u32(0x71ad0), 0x158d2038, 'strne r2,[sp,#0x38] (return 0)');
});

test('planRoomSprites: only the op18 pass reads the post-walk counter (S04-V01, scene 84)', () => withStrictOriginalRoP2(() => {
  const { scenario, parseDefinition, containerChildren } = loadPack2();
  const room = scenario.byScene.get(84);
  assert.ok(room, 'scene 84 is shipped');
  // The only animated placement in scene 84: overlay sao/SPR_AO_34 (kind 1),
  // three 28x64 cells, advanced on even MainFrame words.
  const motionStates = new Map();
  const deps = { parseDefinition, containerChildren, motionStates };
  const base = planRoomSprites(room, { ...deps, advance: true, frameCount: 0 });
  const overlay = base.find((p) => p.kind === 1);
  assert.ok(overlay, 'scene 84 has a kind-1 overlay');
  assert.equal(overlay.drawnCell, 0, 'first frame draws cell 0');
  const afterBase = new Map([...motionStates].map(([key, state]) => [key, { ...state }]));
  assert.equal(afterBase.get(overlay.key).cell, 1, 'the normal walk left the counter at 1');
  // Ordinary repaint (advance:false, no op18) keeps the cached base cell.
  const ordinary = planRoomSprites(room, { ...deps, advance: false });
  for (const plan of ordinary) {
    assert.equal(plan.drawnCell, base.find((p) => p.key === plan.key).drawnCell,
      `ordinary repaint keeps the drawn cell (${plan.key})`);
  }
  // The op18 pass reads state.cell (the counter the walk left) and stores
  // SP_drawSpriteEff's return back WITHOUT a second increment.
  const effect = planRoomSprites(room, { ...deps, advance: false, effectRedraw: true, effect: { blend: 17, alpha255: 255 } });
  const effectOverlay = effect.find((p) => p.kind === 1);
  assert.equal(effectOverlay.drawnCell, 1, 'op18 draws the counter cell 1, not the cached 0');
  // A repeat paint cannot advance again (native flag 1): same cells, same state.
  const again = planRoomSprites(room, { ...deps, advance: false, effectRedraw: true, effect: { blend: 17, alpha255: 255 } });
  assert.deepEqual(again.map((p) => [p.key, p.drawnCell]), effect.map((p) => [p.key, p.drawnCell]),
    'no second increment on a repeated effect paint');
  assert.equal(motionStates.get(overlay.key).cell, 1, 'store-back keeps the in-range counter');
  // One-cell kind-3 sprites: counter 1 is past maxFrame 0, so SP_drawSpriteEff
  // draws cell 0 and writes 0 back (the loop restarts at 0).
  const oneCell = effect.find((p) => p.kind === 3 && p.key === 'sp:0:232');
  assert.ok(oneCell);
  assert.equal(oneCell.drawnCell, 0, 'past-the-end counter clamps to cell 0');
  assert.equal(motionStates.get('sp:0:232').cell, 0, 'the clamp is stored back without increment');

  // Walk to the overlay's last cell: frames 0..4 leave cell = 3 (maxFrame 2),
  // so the op18 pass must clamp to cell 0 and store it back.
  const wrapStates = new Map();
  let plans = null;
  for (let frame = 0; frame < 5; frame += 1) {
    plans = planRoomSprites(room, { parseDefinition, containerChildren, motionStates: wrapStates, advance: true, frameCount: frame });
  }
  const wrapBase = plans.find((p) => p.kind === 1);
  assert.equal(wrapBase.drawnCell, 2, 'scene 84 overlay reached its last cell (frame 4)');
  assert.equal(wrapStates.get(wrapBase.key).cell, 3, 'counter is past maxFrame 2 (hold=1 loop)');
  const wrapEffect = planRoomSprites(room, {
    parseDefinition, containerChildren, motionStates: wrapStates, advance: false,
    effectRedraw: true, effect: { blend: 17, alpha255: 255 },
  });
  assert.equal(wrapEffect.find((p) => p.kind === 1).drawnCell, 0,
    'SP_drawSpriteEff clamps the past-the-end cell to 0 (native wrap frame)');
  assert.equal(wrapStates.get(wrapBase.key).cell, 0, 'the clamped return is stored back');
}));

/** Real staged images for the boot renderer. */
function loadBootAssets() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
  const bySrc = new Map(manifest.images.map((i) => [i.src, i]));
  const byId = new Map(manifest.images.map((i) => [i.id, i]));
  return { manifest, bySrc, byId };
}

function makeBootCanvas() {
  const lcd = makeSoftwareCanvas(W, H);
  for (const key of ['beginPath', 'rect', 'fill', 'roundRect', 'fillText', 'strokeRect', 'arc', 'moveTo', 'lineTo', 'stroke', 'drawFocusIfNeeded']) {
    if (!lcd.ctx[key]) lcd.ctx[key] = () => {};
  }
  const rawFill = lcd.ctx.fillRect.bind(lcd.ctx);
  lcd.ctx.fillRect = (...args) => {
    const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(lcd.ctx.fillStyle);
    if (m) lcd.ctx.fillStyle = `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
    if (!/^#[0-9a-f]{6}$|^rgb\(/i.test(lcd.ctx.fillStyle)) return;
    rawFill(...args);
  };
  return lcd;
}

test('boot renderRoom: the op18 pass draws the advanced cell and stores its return (S04-V01, scene 84 route)', () => withStrictOriginalRoP2Async(async () => {
  const { scenario, parseDefinition, containerChildren } = loadPack2();
  const { manifest, bySrc, byId } = loadBootAssets();
  const lcd = makeBootCanvas();
  const renderer = {
    ctx: lcd.ctx,
    loadImage: async (src) => (bySrc.has(src) ? decodeStaged(src) : { width: 0, height: 0, px: new Uint8ClampedArray(0) }),
  };
  const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ASSETS, name), 'utf8'));
  const boot = await createRoP2Boot({
    renderer, fetchJson: async (name) => readJson(name), href: 'http://localhost/?game=2', setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(84);

  // Drive the shipped scene-84 entry (condition C0 -> function 0: the pinlight,
  // camera and udada sequence, then op18[17] at byte 12) until the latch arms.
  let guard = 0;
  while (!s.game.mapDrawEffect?.on && guard < 400) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
    boot.advanceRoomTick();
    guard += 1;
  }
  assert.equal(guard < 400, true, 'scene 84 reaches op18 in normal play');
  assert.deepEqual({ ...s.game.mapDrawEffect }, { on: true, kind: 17, param: 255 }, 'op18[17] invert latch');

  // The overlay art (sao/SPR_AO_34 over iao/IMG_AO_34): three 28x64 cells.
  const record = parseSpriteRecord(
    Uint8Array.from(Buffer.from(JSON.parse(fs.readFileSync(path.join(ASSETS, 'sprites.json'), 'utf8')).sprites
      .find((e) => e.name === 'sao/SPR_AO_34').payloadHex, 'hex')),
    'sao/SPR_AO_34',
  );
  const container = manifest.records.find((r) => r.name === 'iao/IMG_AO_34');
  const metas = container.imageIds.map((id) => ({ width: byId.get(id).width, height: byId.get(id).height }));
  const cellImages = container.imageIds.map((id) => decodeStaged(byId.get(id).src));
  const maxFrame = cellImages.length - 1;

  const frames = [];
  const latch = { ...s.game.mapDrawEffect };
  for (let f = 0; f < 6 && latch.on; f += 1) {
    if (f > 0) {
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'select') s.respondSelect(0);
      else if (s.wait === 'popup') s.dismissPopup();
      else s.tick(50);
      boot.advanceRoomTick();
      // op19 drops the latch when the shipped delay5 expires.
      if (!s.game.mapDrawEffect?.on) break;
    }
    // The same ledger frame painted twice: code 17 off = Map_drawMap's base
    // pass, op18 on = Map_EffdrawMap's object pass. Toggling the VM latch only
    // selects the branch; neither paint advances the cell ledger.
    s.game.mapDrawEffect = { ...latch, on: false };
    const roomOff = await boot.renderRoom();
    assert.equal(roomOff.mapDrawEffect.overlay, 'none');
    const basePx = Uint8ClampedArray.from(lcd.px);
    s.game.mapDrawEffect = latch;
    const roomOn = await boot.renderRoom();
    assert.equal(roomOn.mapDrawEffect.overlay, 'mapEffDraw');
    assert.ok(roomOn.mapDrawEffect.parts >= 1, 'the op18 pass redrew objects');
    const effPx = Uint8ClampedArray.from(lcd.px);
    // Geometry from the sprite model (anchor 0x12, centred): the overlay's
    // world (235,127) + part (0,-32) in the live show origin.
    const ox = roomOn.showBox[0] - roomOn.camera.x;
    const oy = roomOn.showBox[1] - roomOn.camera.y;
    const frame0 = drawSpriteCell(record, [{ children: metas }], {
      action: 0, dir: 0, cell: 0, x: ox + 235, y: oy + 127, flags: ROOM_DRAW_FLAGS, firstFrame: false,
    });
    assert.equal(frame0.parts.length, 1);
    const part = frame0.parts[0];
    assert.ok(Number.isInteger(part.left) && Number.isInteger(part.top));
    // Classify the base pass and the op18 pass against the three cells. Only
    // opaque, non-zero-565 samples are compared: plain blits copy those
    // pixels; the 565 effect leaf paints the opaque invert and zero-skips the
    // rest (native key marker).
    const matches = (buffer, cell, mirror) => {
      const px = cellImages[cell].px;
      let total = 0;
      for (let v = 0; v < part.height; v += 1) {
        for (let u = 0; u < part.width; u += 1) {
          const x = part.left + u;
          const y = part.top + v;
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const i = (v * part.width + u) * 4;
          if (px[i + 3] !== 255) continue;
          if ((((px[i] >> 3) << 11) | ((px[i + 1] >> 2) << 5) | (px[i + 2] >> 3)) === 0) continue;
          const want = mirror ? invert565(px, i) : [px[i], px[i + 1], px[i + 2], 255];
          const got = pixelAt(buffer, W, x, y);
          total += 1;
          if (got[0] !== want[0] || got[1] !== want[1] || got[2] !== want[2] || got[3] !== want[3]) return -1;
        }
      }
      return total;
    };
    const baseHits = cellImages.map((_, k) => matches(basePx, k, false));
    const effHits = cellImages.map((_, k) => matches(effPx, k, true));
    const baseCell = baseHits.indexOf(Math.max(...baseHits));
    const effectCell = effHits.indexOf(Math.max(...effHits));
    assert.ok(baseHits[baseCell] > 100, `base pass identified (frame ${f}): ${baseHits}`);
    assert.equal(baseHits.filter((n) => n === baseHits[baseCell]).length, 1, `base cell is unique: ${baseHits}`);
    assert.ok(effHits[effectCell] > 100, `op18 pass identified (frame ${f}): ${effHits}`);
    assert.equal(effHits.filter((n) => n === effHits[effectCell]).length, 1, `effect cell is unique: ${effHits}`);
    frames.push({ base: baseCell, effect: effectCell });
  }
  assert.ok(frames.length >= 4, `op18 redraw window has enough frames (${frames.length})`);
  // Native counter continuity: SP_drawSpriteEff's return is stored into the
  // counter (@0x6d7f4/@0x6d970), so the NEXT frame's normal pass draws
  // exactly the cell this frame's op18 pass drew.
  for (let f = 0; f + 1 < frames.length; f += 1) {
    assert.equal(frames[f].effect, frames[f + 1].base,
      `frame ${f}: op18 cell ${frames[f].effect} becomes the next base cell ${frames[f + 1].base}`);
  }
  // And at least one frame must show the original's advanced-cell redraw: the
  // op18 pass draws a different cell than the normal pass (the ghost image).
  const advanced = frames.filter((frame) => frame.effect !== frame.base);
  assert.ok(advanced.length > 0, `op18 must redraw the advanced cell, not the cached base cell: ${JSON.stringify(frames)}`);
  // The end-of-loop wrap is exercised by the shipped sequence (cell maxFrame ->
  // counter maxFrame+1 -> op18 clamps to 0).
  assert.ok(frames.some((frame) => frame.base === maxFrame && frame.effect === 0),
    `the past-the-end wrap frame is covered: ${JSON.stringify(frames)}`);
}));

/** S04-V01 (round 2) — the HOST gate, not just the painter.
 *
 * The phone renders every 50 ms tick: timerCB @0x68c80 `bl MainFrame_Process`
 * and @0x68c84 `bl MainFrame_Render`, both unconditional; MainFrame_Render
 * @0x5b80c dispatches the live element's render pointer (@0x5b824 `ldr pc,[r3]`)
 * — EventMgr_Render @0x3fb08 while the event manager owns the frame. With the
 * op18 latch set ([ev+0x3b1], @0x3fbbc) that call chain reaches
 * Map_EffdrawMap @0x3fd84 on EVERY such frame; its second Objects_drawObject
 * pass reads the counter the base walk just advanced (@0x6d7cc/@0x6d948), so
 * the drawn ghost cell changes even on a frame whose BASE cell does not.
 * The host only repaints when advanceRoomTick() says so (the modular
 * frame-loop lane's runRop2GameSlice), so this test replays the real boot functions with the host
 * rule: tick → advanceRoomTick() → renderRoom() iff the rule says a repaint is
 * owed (or, while a screenFx/title wait owns the screen, the every-slice
 * repaint of syncRoP2SurfaceTransitions) — then compares the picture on screen
 * with the every-frame render the native does.
 *
 * The op18 latch is cleared by op19 (EventMgr_onFunctions @0x3ecb8 `strb 0,
 * [ev+0x3b1]`); that frame paints the un-inverted room and owes a repaint on
 * its own, which the boot-side latch signature covers.
 */
function pixelDiffCount(a, b) {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n += 1;
  }
  return n;
}

test('host gate: every op18 slice reaches the canvas and op19 clears it (S04-V01, scenes 84 and 87)', async () => {
  const { manifest, bySrc } = loadBootAssets();
  const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ASSETS, name), 'utf8'));
  for (const sceneId of [84, 87]) {
    const lcd = makeBootCanvas();
    const renderer = {
      ctx: lcd.ctx,
      loadImage: async (src) => (bySrc.has(src) ? decodeStaged(src) : { width: 0, height: 0, px: new Uint8ClampedArray(0) }),
    };
    const boot = await createRoP2Boot({
      renderer, fetchJson: async (name) => readJson(name), href: 'http://localhost/?game=2', setStatus: () => {},
    });
    const s = boot.session;
    boot.enterScene(sceneId);
    const stepWait = () => {
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'select') s.respondSelect(0);
      else if (s.wait === 'popup') s.dismissPopup();
      else s.tick(50);
    };
    // Drive the shipped entry sequence until op18[17] arms the latch.
    let guard = 0;
    while (!s.game.mapDrawEffect?.on && guard < 400) {
      stepWait();
      boot.advanceRoomTick();
      guard += 1;
    }
    assert.equal(s.game.mapDrawEffect?.on, true, `scene ${sceneId}: the shipped entry reaches op18[17]`);
    assert.equal(s.game.mapDrawEffect.kind & 0xff, 17, `scene ${sceneId}: invert kind`);
    // The host repaints the latch-on frame (the tick that ran op18 owed it).
    await boot.renderRoom({ gameFrame: true, ptone: false });

    const seen = [];
    let clearSlice = null;
    let lastShown = null;
    let slices = 0;
    while (slices < 60) {
      const wasOn = s.game.mapDrawEffect?.on === true;
      stepWait();
      const nowOn = s.game.mapDrawEffect?.on === true;
      const wait = s.wait;
      const word = s.gameFrameCount;
      const advanced = boot.advanceRoomTick();
      // The modular frame loop's rop2GameSlice + syncRoP2SurfaceTransitions: repaint on an
      // advance for a normal wait; screenFx/title waits repaint every slice.
      const owed = (advanced && wait !== 'screenFx' && wait !== 'title') || wait === 'screenFx' || wait === 'title';
      if (owed) await boot.renderRoom({ gameFrame: true, ptone: false });
      const shown = Uint8ClampedArray.from(lcd.px);
      // EventMgr_Render paints EVERY frame (timerCB @0x68c84): one render of
      // the state this slice left behind is what the phone has on screen.
      const native = await boot.renderRoom({ gameFrame: true, ptone: false });
      const stale = pixelDiffCount(shown, lcd.px);
      const where = `scene ${sceneId} slice ${slices} (word ${word}, wait ${wait}, latch ${nowOn})`;
      assert.equal(stale, 0,
        `${where}: the picture on screen is ${stale} px away from the every-frame native render`
        + ' — the op18 ghost/clear frame was never repainted');
      if (wasOn) {
        // While the latch stands the native runs Map_EffdrawMap on every
        // render frame; the host gate must report that frame as owed even
        // when the base walk left every drawn cell in place, and the tick
        // that clears the latch must repaint the un-inverted room.
        assert.equal(advanced, true, `${where}: the op18 latch owes a repaint on every render frame`);
        assert.equal(native.mapDrawEffect.overlay, nowOn ? 'mapEffDraw' : 'none',
          `${where}: the op18 pass ${nowOn ? 'paints' : 'is gone'}`);
        seen.push({ word, advanced });
      }
      if (wasOn && !nowOn) {
        // The clear slice must replace the last inverted picture on screen.
        assert.ok(lastShown, `scene ${sceneId}: the clear slice follows a painted latch frame`);
        const cleared = pixelDiffCount(shown, lastShown);
        assert.ok(cleared > 10000,
          `scene ${sceneId} word ${word}: the op19 clear repainted the room (${cleared} px changed)`);
        clearSlice = { word, advanced, stale, cleared };
      }
      lastShown = shown;
      slices += 1;
      if (clearSlice) break;
      if (!wasOn && !nowOn) break; // the latch was never armed in this window
    }
    assert.ok(seen.length >= 8, `scene ${sceneId}: the shipped op18 window has enough slices (${seen.length})`);
    assert.ok(clearSlice, `scene ${sceneId}: op19 clears the latch inside the window`);
    assert.equal(clearSlice.advanced, true, `scene ${sceneId}: the op19 clear frame repaints the room`);

    // Post-window host gate (EventMgr_onFunctions @0x3ecb8 clears [ev+0x3b1];
    // EventMgr_Render @0x3fbbc-@0x3fbc4 skips Map_EffdrawMap while 0): once the
    // cleared latch { on: false, kind: 0, param: -1 } has repainted, it must
    // NOT keep advanceRoomTick() latched true for the rest of the session.
    let drainSlices = 0;
    while ((s.wait !== null || (s.funcQueue?.length ?? 0) > 0) && drainSlices < 2000) {
      if (boot.isScenePaintPending()) await boot.renderRoom({ gameFrame: true, ptone: false });
      const prevWait = s.wait;
      stepWait();
      const wait = s.wait;
      const advanced = boot.advanceRoomTick();
      const owed = (advanced && wait !== 'screenFx' && wait !== 'title')
        || wait !== prevWait
        || wait === 'screenFx'
        || wait === 'title'
        || boot.isScenePaintPending();
      if (owed) await boot.renderRoom({ gameFrame: true, ptone: false });
      drainSlices += 1;
    }
    assert.equal(s.wait, null, `scene ${sceneId}: post-window event drained to idle`);
    assert.equal(s.funcQueue?.length ?? 0, 0, `scene ${sceneId}: post-window funcQueue empty`);
    assert.deepEqual({ ...s.game.mapDrawEffect }, { on: false, kind: 0, param: -1 },
      `scene ${sceneId}: cleared op19 latch object persists on session.game`);

    let idleRepaints = 0;
    for (let i = 0; i < 40; i += 1) {
      s.tick(50);
      const advanced = boot.advanceRoomTick();
      if (advanced) {
        idleRepaints += 1;
        await boot.renderRoom({ gameFrame: true, ptone: false });
      }
      if (i === 0 || i === 1 || i === 39) {
        const shown = Uint8ClampedArray.from(lcd.px);
        await boot.renderRoom({ gameFrame: true, ptone: false });
        assert.equal(pixelDiffCount(shown, lcd.px), 0,
          `scene ${sceneId} post-window idle slice ${i}: screen matches native render without extra repaints`);
      }
    }
    if (sceneId === 87) {
      // Scene 87's cutscene settles in static room 117: 0 idle repaints owed.
      assert.equal(idleRepaints, 0,
        'scene 87 post-window static room: advanceRoomTick() is false on every idle slice');
    } else {
      // Scene 84's cutscene settles in half-rate overlay room 71: only even
      // MainFrame words advance (20/40), never every slice (40/40).
      assert.equal(idleRepaints, 20,
        'scene 84 post-window half-rate room: advanceRoomTick() is false on odd slices');
    }

    // Entering a static room on the same session must also stay quiet at idle.
    boot.enterScene(30);
    await boot.renderRoom({ gameFrame: true, ptone: false });
    while (s.wait !== null || (s.funcQueue?.length ?? 0) > 0) {
      stepWait();
      if (boot.advanceRoomTick()) await boot.renderRoom({ gameFrame: true, ptone: false });
    }
    s.tick(50);
    if (boot.advanceRoomTick()) await boot.renderRoom({ gameFrame: true, ptone: false });
    let staticRoomRepaints = 0;
    for (let i = 0; i < 40; i += 1) {
      s.tick(50);
      if (boot.advanceRoomTick()) staticRoomRepaints += 1;
    }
    assert.equal(staticRoomRepaints, 0,
      `scene ${sceneId} -> static scene 30: advanceRoomTick() stays false after op19 cleared the latch`);
  }
});

test('host gate: scene 43 post-window idle slices report advanceRoomTick() === false (S04-V01 @0x3ecb8/@0x3fbbc)', async () => {
  // EventMgr_onFunctions op19 @0x3ecb8 (`strb r2,[r3,#0x3b1]`, r2=0) clears the
  // latch that EventMgr_Render @0x3fbbc-@0x3fbc4 tests before Map_EffdrawMap
  // @0x3fd84. In the port op19 writes `{ on: false, kind: 0, param: -1 }`, so a
  // boolean-vs-0 check `(on ?? 0) !== 0` would keep effectOn true on every
  // later slice. Scene 43 has no animated room cells: every slice of the op18
  // window must return true, and after op19 and event drain every idle slice
  // must return false (0/120).
  const { bySrc } = loadBootAssets();
  const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ASSETS, name), 'utf8'));
  const lcd = makeBootCanvas();
  const renderer = {
    ctx: lcd.ctx,
    loadImage: async (src) => (bySrc.has(src) ? decodeStaged(src) : { width: 0, height: 0, px: new Uint8ClampedArray(0) }),
  };
  const boot = await createRoP2Boot({
    renderer, fetchJson: async (name) => readJson(name), href: 'http://localhost/?game=2', setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(43);
  const stepWait = () => {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  };

  let guard = 0;
  while (!s.game.mapDrawEffect?.on && guard < 400) {
    stepWait();
    boot.advanceRoomTick();
    guard += 1;
  }
  assert.equal(s.game.mapDrawEffect?.on, true, 'scene 43 reaches op18[17]');

  let windowSlices = 0;
  while (s.game.mapDrawEffect?.on === true && windowSlices < 100) {
    stepWait();
    const advanced = boot.advanceRoomTick();
    if (s.game.mapDrawEffect?.on === true) {
      assert.equal(advanced, true, `scene 43 window slice ${windowSlices}: latch true owes repaint`);
      windowSlices += 1;
    }
  }
  assert.ok(windowSlices >= 40, `scene 43 op18 window covered (${windowSlices} slices)`);
  assert.deepEqual({ ...s.game.mapDrawEffect }, { on: false, kind: 0, param: -1 },
    'op19 cleared the latch to { on: false, kind: 0, param: -1 }');

  let drain = 0;
  while ((s.wait !== null || (s.funcQueue?.length ?? 0) > 0) && drain < 2000) {
    stepWait();
    boot.advanceRoomTick();
    drain += 1;
  }
  assert.equal(s.wait, null, 'scene 43 drained to idle wait === null');
  assert.equal(s.funcQueue?.length ?? 0, 0, 'scene 43 drained to empty funcQueue');

  for (let i = 0; i < 120; i += 1) {
    s.tick(50);
    assert.equal(boot.advanceRoomTick(), false,
      `scene 43 idle slice ${i}: static room must not repaint after op19 cleared the latch`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-menu-drawback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-menu-drawback", async () => {
/** GameMenu_drawBack @0x47fd4 — the ANIMATED layers and their process globals.
 *
 *  Native word (libroomofprey2.arm32, read 2026-09-21):
 *  - entry 0x47fe8..0x48018: `_iSlowLineY` (@0xa1788, s16) — if it is below
 *    -0x6d (`cmn r2,#0x6d0000; bge`) it is reset to _lcdG.H, else decremented
 *    by one (`sub r2,r3,#1` @0x483b0); GameMenu_OnMsgOpen @0x4a020 seeds it to
 *    _lcdG.H (callers @0x3d464 / @0x4504c / @0x4a0e0 — all in-game);
 *    GameMenu_extern_init zeroes it (@0x4a2c4 slot).
 *  - 0x48020..0x48028 + 0x48384..0x483ac: `_iLineFrm` (@0xa1844, u8) steps
 *    on frames whose MainFrame word has bit 0 clear: `frm <= 0x62 ? frm+1 : 0`
 *    (the else arm stores r3 = 0).
 *  - 0x48034..0x48048: base = _bInGame ? Map_drawMap : MenuFrame_drawBack.
 *  - 0x48050..0x4807c: DM_FillRectBlendingRGB(0,0,W,H, mode 3, 0x3b5e41).
 *  - 0x480a0..0x480ec: pass A — floor(H/3) white PERCENT-10 rows at 3px pitch.
 *  - 0x480f0..0x48180: pass B — floor(H/2) white PERCENT-10 rows at 2px pitch,
 *    first row (MainFrame word % 3 != 0) ? 1 : 0.
 *  - 0x48184..0x4820c: three black PERCENT-0x14 bands at (0,y,W,2),
 *    (0,y+0x37,W,0x10), (0,y+0x65,W,9), y = _iSlowLineY.
 *  - 0x48210..0x48374: three PERCENT-0x64 0x324130 rows at CY +
 *    _iWaveLineY{1,2,3}[_iLineFrm % 10] (tables @0x8d2e8/@0x8d2fc/@0x8d310).
 *  - 0x482d0..0x4830c: covers CMENU[0] (0,0,anchor 9), CMENU[1] (W,H,0x24).
 */

const g = ROP2_MENU_GEOMETRY;

test('geometry: the three new layers carry the native literals (pitch 2 / 200 rows; bands 2,16,9 at +0,+55,+101 PERCENT 20; wave 0x324130 PERCENT 100 at CY + tables)', () => {
  assert.deepEqual({ ...g.scanlines2 }, { x: 0, y: 0, w: 240, h: 1, step: 2, count: 200, rgb: '#ffffff', alphaPct: 10 });
  assert.equal(g.sweep.alphaPct, 0x14);
  assert.equal(g.sweep.rgb, '#000000');
  assert.deepEqual(g.sweep.bands.map((b) => [b.dy, b.h]), [[0, 2], [0x37, 0x10], [0x65, 9]]);
  assert.deepEqual({ initY: g.sweep.initY, openY: g.sweep.openY, resetBelow: g.sweep.resetBelow, step: g.sweep.step }, { initY: 0, openY: 400, resetBelow: -0x6d, step: -1 });
  assert.deepEqual({ rgb: g.waveLines.rgb, alphaPct: g.waveLines.alphaPct, cy: g.waveLines.cy, period: g.waveLines.period, wrapAt: g.waveLines.wrapAt },
    { rgb: '#324130', alphaPct: 100, cy: 200, period: 10, wrapAt: 0x62 });
  // s16 tables decoded from the binary (bc ff bb ff ... / bf ff 55 00 ... / 37 00 57 00 ...)
  assert.deepEqual(g.waveLines.tables.map((t) => [...t]), [
    [-68, -69, -67, -70, -89, -91, -89, -27, -31, -29],
    [-65, 85, -65, -68, 85, 83, 85, -25, -29, -27],
    [55, 87, 55, 52, 87, 85, 87, -17, -21, -19],
  ]);
});

test('state: extern_init zeros; OnMsgOpen seeds the sweep to H; a step moves the sweep by -1 every frame and wraps below -109 to H; _iLineFrm steps on even frames only and wraps 99 -> 0', () => {
  const s = createRoP2DrawBackState();
  assert.deepEqual(s, { sweepY: 0, lineFrm: 0, frame: 0 });
  rop2DrawBackStep(s);
  assert.deepEqual(s, { sweepY: -1, lineFrm: 0, frame: 1 }, 'frame 1 (odd word): sweep -1, lineFrm untouched');
  rop2DrawBackStep(s);
  assert.deepEqual(s, { sweepY: -2, lineFrm: 1, frame: 2 }, 'frame 2 (even word): lineFrm +1');
  // 0 -> -109 is 109 steps; the step that SEES -110 resets to H.
  const w = createRoP2DrawBackState();
  for (let i = 0; i < 110; i += 1) rop2DrawBackStep(w);
  assert.equal(w.sweepY, -110);
  rop2DrawBackStep(w);
  assert.equal(w.sweepY, 400, 'cmn #0x6d0000 / bge: -110 < -109 -> _lcdG.H');
  rop2DrawBackStep(w);
  assert.equal(w.sweepY, 399);
  // the full cycle from H back to H is 510 frames (399 .. -110 then reset)
  const c = rop2DrawBackOpen(createRoP2DrawBackState());
  assert.equal(c.sweepY, 400);
  let n = 0;
  do { rop2DrawBackStep(c); n += 1; } while (c.sweepY !== 400);
  assert.equal(n, 511, '400 -> -110 (510 steps) + the reset step');
  // lineFrm: 0..99 then 0 (cmp #0x62; addle +1; else store 0)
  const l = createRoP2DrawBackState();
  for (let i = 0; i < 2 * 99; i += 1) rop2DrawBackStep(l);
  assert.equal(l.lineFrm, 99);
  rop2DrawBackStep(l); rop2DrawBackStep(l);
  assert.equal(l.lineFrm, 0, '99 wraps to 0 on the next even frame');
  // the shared open helper only touches the sweep
  const o = { sweepY: -50, lineFrm: 7, frame: 13 };
  rop2DrawBackOpen(o);
  assert.deepEqual(o, { sweepY: 400, lineFrm: 7, frame: 13 });
});

test('draws: native op order and per-frame values (pass B phase by frame % 3, bands ride sweepY, wave ys = CY + table[lineFrm % 10])', () => {
  const s0 = createRoP2DrawBackState();
  const d0 = rop2DrawBackDraws(s0);
  assert.deepEqual(d0.map((d) => d.kind), ['backdrop-blend', 'backdrop-scanlines', 'backdrop-scanlines2', 'backdrop-sweep', 'backdrop-wave', 'cover', 'cover']);
  assert.equal(d0[2].offset, 0, 'frame 0: 0 % 3 == 0 -> pass B starts at row 0');
  assert.equal(d0[3].y, 0);
  assert.deepEqual(d0[4].ys, [200 - 68, 200 - 65, 200 + 55]);
  const s1 = rop2DrawBackStep(createRoP2DrawBackState());
  const d1 = rop2DrawBackDraws(s1);
  assert.equal(d1[2].offset, 1, 'frame 1: 1 % 3 != 0 -> row 1');
  assert.equal(d1[3].y, -1);
  const s3 = createRoP2DrawBackState();
  for (let i = 0; i < 3; i += 1) rop2DrawBackStep(s3);
  assert.equal(rop2DrawBackDraws(s3)[2].offset, 0, 'frame 3: 3 % 3 == 0 -> row 0 again');
  // the in-game menu plan and the host composer in-game mode emit the SAME set (0x3b5e41 @0x483dc)
  const plan = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, { error: null }, { textBanks: {} }, { back: s1 });
  assert.deepEqual(plan.draws.slice(0, 7), d1);
  assert.deepEqual(rop2HostBackdropDraws(s1, true), d1);
  // Title host backdrop (GameMenu_drawBack @0x48034 false -> 0x48378..0x48380) uses 0x555f57 @0x483f8
  const dTitle = rop2HostBackdropDraws(s1);
  assert.equal(dTitle[0].rgb, '#555f57');
  assert.equal(d1[0].rgb, '#3b5e41');
});

function recorder() {
  const seen = [];
  let alpha = 1; let fill = '';
  const ctx = {
    get globalAlpha() { return alpha; }, set globalAlpha(v) { alpha = v; },
    set fillStyle(v) { fill = v; }, get fillStyle() { return fill; },
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, stroke() {}, clip() {}, translate() {}, scale() {}, rotate() {},
    drawImage() { return true; }, measureText: () => ({ width: 0 }),
    fillRect(x, y, w, h) { seen.push([x, y, w, h, fill, alpha]); },
  };
  return { ctx, seen };
}

test('paint: the layers rasterize as the native DM_FillRectAlphaRGB calls (200 pass-B rows, three 20 % black bands, three 100 % 0x324130 rows) and the audit names them', () => {
  const s = createRoP2DrawBackState();
  for (let i = 0; i < 25; i += 1) rop2DrawBackStep(s); // sweepY -25, frame 25 (25 % 3 = 1 -> offset 1), lineFrm 12 -> k 2
  const { ctx, seen } = recorder();
  const audit = paintRoP2Menu(ctx, { kind: 'rop2-host-backdrop', draws: rop2DrawBackDraws(s) }, { banks: { CMENU: [] }, sprites: {}, spriteImages: {} });
  const white = seen.filter((c) => c[4] === '#ffffff');
  assert.equal(white.length, 133 + 200);
  assert.ok(white.slice(133).every((c, i) => c[1] === 1 + 2 * i && c[3] === 1 && c[5] === 0.1), 'pass B rows 1,3,...,399 at 10 %');
  const black = seen.filter((c) => c[4] === '#000000');
  assert.deepEqual(black.map((c) => [c[1], c[3], c[5]]), [[-25, 2, 0.2], [-25 + 55, 16, 0.2], [-25 + 101, 9, 0.2]]);
  // the fill pen is the packed 565 word (MC_grpGetPixelFromRGB), so the wave
  // rows paint 0x324130's quantised ink (tests/rop2-parity-primitives.test.js)
  const wave = seen.filter((c) => c[4] === rop2Css565('#324130'));
  assert.deepEqual(wave.map((c) => [c[1], c[3], c[5]]), [[200 - 67, 1, 1], [200 - 65, 1, 1], [200 + 55, 1, 1]], 'k = 12 % 10 = 2');
  assert.deepEqual(audit.scanlines2, { count: 200, step: 2, offset: 1, rgb: '#ffffff', alphaPct: 10 });
  assert.deepEqual(audit.sweep, { y: -25, bands: [[-25, 2], [30, 16], [76, 9]], alphaPct: 20 });
  assert.deepEqual(audit.wave, { lineFrm: 12, ys: [133, 135, 255], rgb: '#324130' });
  const host = paintRoP2HostBackdrop(recorder().ctx, { banks: { CMENU: [] } }, s);
  assert.equal(host.sweepY, -25); assert.equal(host.lineFrm, 12);
});

test('MenuFrame_drawBack alone = the black clear + the s/SPR_TITLE action-3 backdrop; the main-menu plan starts with exactly those two ops', () => {
  const back = describeRoP2MenuFrameBackDraw();
  assert.deepEqual(back.draws, [
    { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' },
    { kind: 'sprite', sprite: 'TITLE', action: ROP2_TITLE_MOTIONS.staticBackdrop, dir: 0, cell: 0, x: 120, y: 200, flags: 0x12 },
  ]);
  const menu = describeRoP2MainMenuDraw({ backdropCell: 0, rowMots: [0, 0, 0, 0, 0, 0], rowCells: [0, 0, 0, 0, 0, 0] });
  assert.deepEqual(menu.draws.slice(0, 2), back.draws);
  assert.equal(menu.draws.length, 8, 'clear + backdrop + six rows');
  const wide = describeRoP2MenuFrameBackDraw({ backdropCell: 0 }, { lcdW: 576, lcdH: 960 });
  assert.deepEqual([wide.draws[0].w, wide.draws[0].h, wide.draws[1].x, wide.draws[1].y], [576, 960, 288, 480], 'live lcd words thread through like the menu plan');
});

test('S06-06: GameMenu_drawBack @0x47fd4 animation is driven by continuous MainFrame counter', () => {
  // Opening drawn on global frame 2 with lineFrm=0:
  const state = createRoP2DrawBackState();
  rop2DrawBackStep(state, 400, 2);
  assert.equal(state.frame, 2);
  assert.equal(state.lineFrm, 1, 'even global frame (2 & 1 == 0) advances _iLineFrm from 0 to 1');
  const draws2 = rop2DrawBackDraws(state);
  assert.deepEqual(draws2[4].ys, [131, 285, 287], 'wave Ys at lineFrm 1: [131, 285, 287]');
  assert.equal(draws2[2].offset, 1, 'frame 2: 2 % 3 != 0 -> scanlines2 offset 1');

  // Next frame: global frame 3:
  rop2DrawBackStep(state, 400, 3);
  assert.equal(state.frame, 3);
  assert.equal(state.lineFrm, 1, 'odd global frame (3 & 1 != 0) leaves _iLineFrm at 1');
  const draws3 = rop2DrawBackDraws(state);
  assert.equal(draws3[2].offset, 0, 'frame 3: 3 % 3 == 0 -> scanline 2 pass starts at Y=0');

  // Re-opening menu reseeds sweep without resetting _iLineFrm or MainFrame counter:
  rop2DrawBackOpen(state, 400);
  assert.equal(state.sweepY, 400, 'GameMenu_OnMsgOpen @0x49ff4 reseeds sweep to H');
  assert.equal(state.lineFrm, 1, '_iLineFrm persists across menu reopen');

  // MainFrame_Process @0x5bfa4-0x5bfc8 wraps counter > 1000 -> 0:
  const wrapState = createRoP2DrawBackState();
  wrapState.frame = 1001;
  rop2DrawBackStep(wrapState);
  assert.equal(wrapState.frame, 0, 'frame counter wraps past 1000 to 0');
});

test('S06-06: title Options owner advances continuous MainFrame counter across rop2GameSlice calls', () => {
  const session = new Rop2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  const canvas = { width: 240, height: 400, dataset: {} };
  const c = {
    GAME_PACK: { id: 2 }, INSPECT: false, canvas, doc: null, win: null, ports: null,
    eventLogicalPoint: () => null, fetchJson: async () => null,
    gate: { isCurrent: () => true }, token: 1, isPrimaryPointerButton: () => true,
    locationHref: () => 'http://localhost/?game=2', locationSearch: () => '',
    mkButton: () => null, notify: () => {}, patchPolicy: null,
    renderer: { ctx: {}, presentation: null }, reportError: () => {}, restoreActivePolicy: () => {},
    rop2Hud: { eventZones: {} },
    rop2Status: () => {}, sessionAbort: new AbortController(), setMarginTapHandler: () => {},
    startBtn: null, newcycleBtn: null, state: createRop2HostState({ patchPolicy: null }),
    rop2: {
      session,
      content: { profiles: [], chars: [], textBanks: { 't/T_GM': { entries: [] } } },
      pack2: { manifest: { recordByName: new Map(), imageById: new Map() }, scenario: null, sprites: { raw: { sprites: [] } } },
    },
  };
  c.sessionSignal = c.sessionAbort.signal;
  c.state.session.gameStarted = false; // title/Options owner
  installRop2HostStack(c);
  c.state.menu.optOverlay = { sel: 0, activationFramePending: false };
  ROP2_DRAW_BACK.frame = 0;
  ROP2_DRAW_BACK.lineFrm = 0;
  ROP2_DRAW_BACK.sweepY = 0;

  const history = [];
  for (let i = 0; i < 4; i += 1) {
    c.rop2GameSlice();
    history.push({
      frame: ROP2_DRAW_BACK.frame,
      lineFrm: ROP2_DRAW_BACK.lineFrm,
      scanOffset: rop2DrawBackDraws(ROP2_DRAW_BACK)[2].offset,
    });
  }

  // Native MainFrame_Process @0x5bf9c advances mainFrame[0] on each slice.
  // GameMenu_drawBack @0x48384 steps lineFrm on even frames only.
  // GameMenu_drawBack @0x48104 computes scanlines2 offset modulo 3.
  assert.deepEqual(history.map((h) => h.frame), [1, 2, 3, 4], 'MainFrame counter advances 1..4 across 4 slices');
  assert.deepEqual(history.map((h) => h.lineFrm), [0, 1, 1, 2], 'lineFrm steps on even frames only (0, 1, 1, 2)');
  assert.deepEqual(history.map((h) => h.scanOffset), [1, 1, 0, 1], 'scanlines2 offset alternates (1, 1, 0, 1)');
});
test('S12-18: Notebook background flicker uses continuous MainFrame counter (GameMenu_drawBack @0x47fd4, 0x4801c, 0x48104)', () => {
  const state = createRoP2DrawBackState();
  // Global frame 120 (even): lineFrm becomes 1, scanlines2 offset becomes 0 (120 % 3 === 0)
  rop2DrawBackStep(state, 400, 120);
  assert.equal(state.frame, 120);
  assert.equal(state.lineFrm, 1, 'frame 120 is even: lineFrm advances to 1');
  const draws = rop2DrawBackDraws(state, 120);
  assert.equal(draws[2].offset, 0, 'frame 120: 120 % 3 == 0 -> scanlines2 offset 0');
});

test('S07-11: Title adapter submenus step ROP2_DRAW_BACK with continuous MainFrame counter (GameMenu_drawBack @0x47fd4)', () => {
  const adapter = createRoP2TitleAdapter({ gameTickMs: 50 });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  adapter.tick(50); // Frame 1: LoadFrame(5) -> MenuFrame_OnMsgOpen + 1st MenuFrame_Render
  assert.equal(adapter.status().phase, 'menu');
  // Tick 2 more frames in main menu (3 main-menu frames total):
  adapter.tick(50);
  adapter.tick(50);
  // Open start menu:
  assert.equal(adapter.handleKey('OK'), 'activate-start-menu');
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50); // Frame 4
  assert.equal(ROP2_DRAW_BACK.frame, 4, 'ROP2_DRAW_BACK.frame inherits continuous MainFrame counter 4');
  const draws = rop2DrawBackDraws(ROP2_DRAW_BACK);
  assert.equal(draws[2].offset, 1, 'frame 4: 4 % 3 !== 0 -> scanlines2 offset 1');
  adapter.tick(50); // Frame 5
  assert.equal(ROP2_DRAW_BACK.frame, 5);
  adapter.tick(50); // Frame 6
  assert.equal(ROP2_DRAW_BACK.frame, 6);
  const draws6 = rop2DrawBackDraws(ROP2_DRAW_BACK);
  assert.equal(draws6[2].offset, 0, 'frame 6: 6 % 3 === 0 -> scanlines2 offset 0');
});

test('S07-11: Collection hub preserves continuous MainFrame counter and dwell phase without resetting to 1', async () => {
  const { createRoP2CollectionHubAdapter } = await import("../../../src/packs/rop2/adapters/ui/collection-hub.js");
  const { makeFrameClock } = await import("../../../src/platform/primitives/frame-clock.js");
  const { loadRoP2Content } = await import("../../../src/packs/rop2/domain/data/catalogs.js");
  const fs = await import('node:fs');
  const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));

  // Set ROP2_DRAW_BACK to frame 10 (simulating title dwell of 10 frames):
  ROP2_DRAW_BACK.frame = 10;
  assert.equal(ROP2_DRAW_BACK.frame, 10);

  // Mount collection hub without shared frameClock: incremental stepping preserves frame 11:
  const hub = createRoP2CollectionHubAdapter({ gameTickMs: 50, content: () => content });
  assert.equal(hub.mount(), true);
  hub.tick(50);

  assert.equal(ROP2_DRAW_BACK.frame, 11, 'first hub frame must advance to 11, NOT reset to 1');
  const draws11 = rop2DrawBackDraws(ROP2_DRAW_BACK);
  assert.equal(draws11[2].offset, 1, 'frame 11: 11 % 3 !== 0 -> offset 1');

  hub.tick(50);
  assert.equal(ROP2_DRAW_BACK.frame, 12, 'second hub frame advances to 12');
  const draws12 = rop2DrawBackDraws(ROP2_DRAW_BACK);
  assert.equal(draws12[2].offset, 0, 'frame 12: 12 % 3 === 0 -> offset 0');

  // Test with shared frameClock (as wired in the host boot):
  const sharedClock = makeFrameClock({ gameTickMs: 50 });
  sharedClock.frames = 10; // title dwell reached 10

  const hubWithClock = createRoP2CollectionHubAdapter({ gameTickMs: 50, content: () => content, frameClock: sharedClock });
  assert.equal(hubWithClock.mount(), true);
  hubWithClock.tick(50);

  assert.equal(ROP2_DRAW_BACK.frame, 11, 'shared frameClock advances to 11');
  assert.equal(sharedClock.frames, 11);

  // S11-08: the adapter-private clock is unbounded; MainFrame_Process's
  // 1002-frame wrap lives in the VM counter (vm-rop2 advanceGameFrame @0x5bf9c)
  // and reaches the hub through ctx.globalFrame/session.gameFrameCount.
  sharedClock.frames = 1001;
  hubWithClock.tick(50);
  assert.equal(ROP2_DRAW_BACK.frame, 1002, 'generic clock keeps counting past 1001');
  assert.equal(sharedClock.frames, 1002);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-menu-leaves-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-menu-leaves-faithful", async () => {
      const G = ROP2_MENU_GEOMETRY;
/** Pack-2 in-game menu leaves, options and quit rows vs the guest binary.
 *
 * READ-ONLY job: no src/ edits, no browser. Every native value carries its
 * address; every ARM jump table is decoded with PC+8 applied (the addls+4
 * fall-through slot is the DEFAULT, never case 0).
 *
 * Value classes: IMMEDIATE = ARM immediate baked in code (safe to pin);
 * CONSTANT-RAM = .data table (safe to pin, read via the data-segment map);
 * DEVICE-DERIVED = LCD/runtime values (classified, never baked beyond labels).
 *
 * Address map subtlety (new finding): TEXT lives in ELF seg1 (VA == file
 * offset) but .data/.bss live in seg2 (file off 0x8ac48 = VA 0x8bc48), so a
 * .data VA reads at file offset VA-0x1000. The census "VA == file offset"
 * note holds for TEXT only.
 *
 * What is NEW here vs the sibling suites (which are read as models, not
 * edited): tests/rop2-menu-leaves.test.js pins leaf geometry against
 * spec-port cites but never reads one guest word; tests/rop2-options.test.js
 * and tests/rop2-secondary-geometry.test.js pin the options/sys/quit policy
 * the same way. THIS file reads the guest words (render + both leaf
 * dispatches + grid/row immediates + .data tables + quit entries) and
 *  compares the LIVE in-game path (src/ui/rop2/menu.js tab model +
 *  the modular host intent handling). FIXED assertions pin the port's CORRECTED
 *  values GREEN with a "move back means" line (D1 membership landed with
 *  the leaf renumber; D2/D3/D4/D5 landed earlier); fixes are diffs in
 *  .analysis/rop2/menu-leaves-faithful.md, never src/ edits.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32text = (va) => P2BIN.readUInt32LE(va); // TEXT: VA == file offset
const u32data = (va) => P2BIN.readUInt32LE(va - 0x1000); // .data: seg2 delta
const s16data = (va) => P2BIN.readInt16LE(va - 0x1000);
const hex = (v) => `0x${(v >>> 0).toString(16)}`;
const branchTarget = (va) => {
  let off = u32text(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const menuManifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const menuSpritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));

/** Real modular menu-render host, with the production art loader over stub images. */
async function makeMenuRenderHost(menu, { gameFrameCount = 100, patchPolicy = null } = {}) {
  const glyphsJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/font-glyphs.json', __TESTS_URL), 'utf8'));
  const recordByName = new Map(menuManifestJson.records.map((record) => [record.name, record]));
  const imageById = new Map(menuManifestJson.images.map((image) => [image.id, image]));
  const imageBySrc = new Map(menuManifestJson.images.map((image) => [image.src, image]));
  let frameCount = gameFrameCount;
  const canvas = { width: 240, height: 400, dataset: {} };
  const c = {
    GAME_PACK: { id: 2 }, INSPECT: false, canvas, doc: null, win: null, ports: null,
    eventLogicalPoint: () => null,
    fetchJson: async (name) => (name === 'font-glyphs.json' ? glyphsJson : null),
    gate: { isCurrent: () => true }, token: 1, isPrimaryPointerButton: () => true,
    locationHref: () => 'http://localhost/?game=2', locationSearch: () => '',
    mkButton: () => null, notify: () => {}, patchPolicy,
    reportError: () => {}, restoreActivePolicy: () => {},
    rop2Hud: { eventZones: {} },
    rop2Status: () => {}, sessionAbort: new AbortController(), setMarginTapHandler: () => {},
    startBtn: null, newcycleBtn: null, state: createRop2HostState({ patchPolicy }),
    renderer: {
      ctx: {
        canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000',
        font: '', textBaseline: '', textAlign: '',
        save() {}, restore() {}, translate() {}, scale() {}, setTransform() {}, rotate() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, rect() {}, roundRect() {}, clip() {},
        fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, clearRect() {}, drawImage() {},
        fillText() {}, measureText: () => ({ width: 8 }), putImageData() {},
        getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
      },
      presentation: null,
      loadImage: async (src) => {
        const image = imageBySrc.get(src);
        const width = image?.width ?? 1;
        const height = image?.height ?? 1;
        return { width, height, src, px: new Uint8ClampedArray(width * height * 4) };
      },
    },
  };
  c.rop2 = {
    content,
    pack2: {
      manifest: { recordByName, imageById },
      sprites: { raw: menuSpritesJson },
      scenario: null,
    },
    routeGameMenuCharRoster: () => [0, 1, 2, 3],
    renderRoom: async () => ({}),
    bankView: () => ({}),
    session: {
      get gameFrameCount() { return frameCount; },
      snapshot: () => ({ wait: null, queue: [], inventory: [], mapId: 0 }),
      mapId: 0, rop2RoomId: 0, wait: null, funcQueue: [],
      game: {
        keywordAccessStatus: [0, 0, 0, 2], itemSlots: [], spriteMotions: {},
        profileSwitchBytes: [], eachMapSituBytes: [], gameFrameCount: frameCount,
      },
    },
  };
  c.state.session.gameStarted = true;
  c.state.session.host = {
    audio: { handle: () => {} },
    saves: { saveRun: () => true },
    title: { status: () => ({ mounted: false }) },
    gameover: { status: () => ({ mounted: false }) },
    credits: { status: () => ({ mounted: false }) },
  };
  c.state.menu.active = menu;
  c.executeRoP2MenuIntent = (intent) => executeRoP2MenuIntent(c, intent);
  c.state.art.menuArt = await loadRop2MenuArt(c);
  return { c, canvas, setFrameCount: (value) => { frameCount = value; }, getFrameCount: () => frameCount };
}

/* ================= menu render + leaf dispatch (IMMEDIATE) ================= */

test('render: GameMenu_Render @0x49918 draws back+titleIcon+cancel then the leaf element (IMMEDIATE bl targets)', () => {
  assert.equal(hex(u32text(0x49918)), '0xe92d4010', 'push entry @0x49918');
  assert.equal(hex(branchTarget(0x4991c)), '0x47fd4', 'bl -> GameMenu_drawBack @0x47fd4');
  assert.equal(hex(branchTarget(0x49920)), '0x47a9c', 'bl -> GameMenu_drawTitleIcon @0x47a9c');
  assert.equal(hex(branchTarget(0x49924)), '0x4738c', 'bl -> GameMenu_drawCancel @0x4738c');
  assert.equal(hex(branchTarget(0x49928)), '0x5bf60', 'bl -> MenuFrame element dispatch @0x5bf60');
});

test('dispatch: GameMenu_select @0x47438 (PC+8 applied; +4 slot is DEFAULT)', () => {
  assert.equal(hex(u32text(0x47438)), '0xe2800001', 'add r0,r0,#1 @0x47438 (index = elem[0]+1)');
  assert.equal(hex(u32text(0x47440)), '0xe3500006', 'cmp r0,#6 @0x47440 (elem -1..5)');
  assert.equal(hex(u32text(0x47444)), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x47444 (base 0x4744c = PC+8)');
  assert.equal(hex(u32text(0x47448)), '0xea000009', 'fall-through @0x47448 (+4 slot is DEFAULT)');
  assert.equal(hex(branchTarget(0x47448)), '0x47474', 'DEFAULT -> @0x47474 (pop {r4,pc}: return, no leaf)');
  assert.equal(hex(u32text(0x47474)), '0xe8bd8010', 'pop {r4,pc} @0x47474 (out-of-range returns)');
  assert.equal(hex(branchTarget(0x4744c)), '0x47478', 'case elem -1 -> @0x47478 (pop; b SetElementFunc = overview)');
  assert.equal(hex(branchTarget(0x4747c)), '0x45ce4', 'b -> GameMenu_SetElementFunc @0x45ce4');
});

test('dispatch: GameMenu_select 7 arms resolve to the six leaves + overview (IMMEDIATE)', () => {
  // Table entries branch; each case body falls through to a tail call.
  assert.equal(hex(branchTarget(0x4744c)), '0x47478', 'case elem -1 -> overview (SetElementFunc)');
  assert.equal(hex(branchTarget(0x47488)), '0x58b4c', 'elem 0 tail -> ItemMenu_OnMsgOpen @0x58b4c');
  assert.equal(hex(branchTarget(0x47494)), '0x2fe8c', 'elem 1 bl -> CharMenu_init @0x2fe8c');
  assert.equal(hex(branchTarget(0x474a0)), '0x2fabc', 'elem 1 tail -> CharMenu_OnMsgOpen @0x2fabc');
  assert.equal(hex(branchTarget(0x474ac)), '0x5ae68', 'elem 2 tail -> KeywordMenu_OnMsgOpen @0x5ae68');
  assert.equal(hex(branchTarget(0x474b8)), '0x46fd0', 'elem 3 tail -> MiniMap_OnMsgOpen @0x46fd0');
  assert.equal(hex(branchTarget(0x474c8)), '0x46d60', 'elem 4 tail -> OptMenu_OnMsgOpen @0x46d60 (mov r0,#1; mov r1,#0 = in-game)');
  assert.equal(hex(branchTarget(0x47470)), '0x46204', 'elem 5 tail -> SysMenu_OnMsgOpen @0x46204');
  // Case bodies set the (1)/(1,0) args the port cites:
  assert.equal(hex(u32text(0x47480)), '0xe3a00001', 'elem 0 body mov r0,#1 @0x47480');
  assert.equal(hex(u32text(0x474bc)), '0xe3a00001', 'elem 4 body mov r0,#1 @0x474bc');
  assert.equal(hex(u32text(0x474c0)), '0xe3a01000', 'elem 4 body mov r1,#0 @0x474c0');
});

test('dispatch: SysMenu_select @0x49990 is a 4-arm PC+8 table (resume/save/help/quit)', () => {
  assert.equal(hex(u32text(0x4999c)), '0xe3500003', 'cmp r0,#3 @0x4999c (rows 0..3)');
  assert.equal(hex(u32text(0x499a0)), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x499a0 (base 0x499a8 = PC+8)');
  assert.equal(hex(u32text(0x499a4)), '0xea00000a', 'fall-through @0x499a4 (+4 slot is DEFAULT/return)');
  for (const a of [0x499a8, 0x499ac, 0x499b0, 0x499b4]) {
    const t = branchTarget(a);
    assert.ok(t >= 0x499b8 && t <= 0x499ec, `${hex(a)} arm lands inside SysMenu_select (got ${hex(t)})`);
  }
});

/* ================= leaf geometry words (IMMEDIATE) ================= */

test('item leaf words: setMenu(2,6,12) + grid origin/pitch/cell (IMMEDIATE)', () => {
  assert.equal(hex(u32text(0x58864)), '0xe3a01002', 'mov r1,#2 @0x58864 (rows 2, ItemMenu_init @0x58850)');
  assert.equal(hex(u32text(0x58868)), '0xe3a02006', 'mov r2,#6 @0x58868 (cols 6)');
  assert.equal(hex(u32text(0x5886c)), '0xe3a0300c', 'mov r3,#0xc @0x5886c (total 12, one fixed page)');
  assert.equal(hex(u32text(0x58478)), '0xe2436043', 'sub r6,r3,#0x43 @0x58478 (x0 = 120-67 = 53)');
  assert.equal(hex(u32text(0x5841c)), '0xe2422047', 'sub r2,r2,#0x47 @0x5841c (y0 = 200-71 = 129)');
  assert.equal(hex(u32text(0x584c4)), '0xe2866018', 'add r6,r6,#0x18 @0x584c4 (pitch 24)');
  assert.equal(hex(u32text(0x584ec)), '0xe3a03015', 'mov r3,#0x15 @0x584ec (cell 21)');
});

test('char leaf words: y0/step/widths + 9-per-page (IMMEDIATE)', () => {
  assert.equal(hex(u32text(0x2f89c)), '0xe2433032', 'sub r3,r3,#0x32 @0x2f89c (y0 = 200-50 = 150)');
  assert.equal(hex(u32text(0x2f9ec)), '0xe2888013', 'add r8,r8,#0x13 @0x2f9ec (step 19)');
  assert.equal(hex(u32text(0x2f938)), '0xe3a0208d', 'mov r2,#0x8d @0x2f938 (unselected w 141)');
  assert.equal(hex(u32text(0x2fa18)), '0xe3a0209a', 'mov r2,#0x9a @0x2fa18 (selected w 154)');
  assert.equal(hex(u32text(0x2fee0)), '0xe3a01009', 'mov r1,#9 @0x2fee0 (CharMenu_init setPage 9)');
});

test('sys rows words: y0 + selected/unselected touch widths (IMMEDIATE)', () => {
  assert.equal(hex(u32text(0x49c28)), '0xe246601e', 'sub r6,r6,#0x1e @0x49c28 (y0 = 200-30 = 170)');
  assert.equal(hex(u32text(0x49b4c)), '0x3a0304d', 'moveq r3,#0x4d @0x49b4c (selected x = 120-77 = 43)');
  assert.equal(hex(u32text(0x49b50)), '0x13a03046', 'movne r3,#0x46 @0x49b50 (unselected x = 120-70 = 50)');
  assert.equal(hex(u32text(0x49b60)), '0x3a0c09a', 'moveq ip,#0x9a @0x49b60 (selected w 154)');
  assert.equal(hex(u32text(0x49b64)), '0x13a0c08c', 'movne ip,#0x8c @0x49b64 (unselected w 140)');
});

test('opt rows words: y0 + 8 rows (IMMEDIATE)', () => {
  assert.equal(hex(u32text(0x491d4)), '0xe2466042', 'sub r6,r6,#0x42 @0x491d4 (y0 = 200-66 = 134)');
  assert.equal(hex(u32text(0x46d90)), '0xe3a01008', 'mov r1,#8 @0x46d90 (OptMenu_OnMsgOpen rows 8)');
});

test('quit entries: QuitGame_OnMsgOpen @0x45bd8 + checkTouchPoint @0x45dd0 (IMMEDIATE entries)', () => {
  assert.equal(hex(u32text(0x45bd8)), '0xe59fc05c', 'ldr entry @0x45bd8 (QuitGame_OnMsgOpen)');
  assert.equal(hex(u32text(0x45dd0)), '0xe92d4ff0', 'push entry @0x45dd0 (QuitGame_checkTouchPoint)');
});

/* ================= .data tables (CONSTANT-RAM, seg2-mapped) ================= */

test('.data map: TEXT reads at VA, .data reads at VA-0x1000 (CONSTANT-RAM guard)', () => {
  // _iOptionMaxSel @0x8d324: the raw VA read is NOT the table (pins the seg2 map).
  assert.notEqual(P2BIN.readUInt32LE(0x8d324), 6, 'raw VA read is code bytes, not the table');
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => u32data(0x8d324 + i * 4)),
    [6, 2, 2, 5, 2, 2, 2, 0],
    '_iOptionMaxSel @0x8d324 (file off 0x8c324) = [6,2,2,5,2,2,2,0]',
  );
});

test('options tables: maxSel + speed fps (CONSTANT-RAM)', () => {
  assert.deepEqual(
    Array.from(P2BIN.subarray(0x8d488 - 0x1000, 0x8d488 - 0x1000 + 5)),
    [7, 10, 13, 16, 19],
    '_iOptionSpeed_Set1 @0x8d488',
  );
});

test('minimap tables: floor bounds (CONSTANT-RAM)', () => {
  assert.deepEqual(
    Array.from(P2BIN.subarray(0x8d474 - 0x1000, 0x8d474 - 0x1000 + 5)),
    [6, 13, 20, 29, 36],
    '_iMapIdx bounds @0x8d474',
  );
  assert.equal(s16data(0x8d344), 11, 'rectX[0] @0x8d344');
});

/* ================= LCD metrics (DEVICE-DERIVED: classify only) ================= */

test('LCD metrics are DEVICE-DERIVED (240x400 centres, DM_Initialize @0x37de8)', () => {
  assert.deepEqual({ ...ROP2_MENU_LCD }, { W: 240, H: 400, CX: 120, CY: 200 });
});

/* ================= DEFECTS (port pinned GREEN-wrong; fix means ...) ================= */

test('FIXED D1: the live in-game tab set is the six native leaves; the overview rides outside (elem4 = 8-row OptMenu)', () => {
  // NATIVE (above): GameMenu_select cases elem -1 (overview root via
  // SetElementFunc @0x45ce4) + elem 0..5 (item/char/keyword/map/OPT-8/
  // SYS-4), and GameMenu_OnMsgOpen @0x49ff4 writes elem[1]=6 (mov r3,#6
  // @0x4a03c, strb r3,[r4,#1] @0x4a040) in EVERY path — 6 leaves, never 7
  // tabs. The port used to read the table off the +4 default slot and park
  // an overview tab at 0, landing every strip tap one leaf left.
  assert.deepEqual([...ROP2_TAB_KEYS], ['item', 'char', 'keyword', 'map', 'opt', 'sys'],
    'FIXED: leaf tabs are the native elem 0..5 (secondary.js ROP2_LEAF_TABS agrees); the overview is menu.overview (OnMsgOpen(-1)), not an entry; move back to the overview-at-0 keys = strip taps land one leaf left');
  assert.equal(ROP2_TAB_COUNT, 6, 'FIXED: 6 LEAVES (elem[1]=6 @0x4a040 in every OnMsgOpen path); move back = the count pin lies about the native word');
  const tab4 = describeRoP2MenuDraw({ open: true, tab: 4, sel: 0 }, { inventory: [] }, content, {});
  assert.equal(tab4.tabKey, 'opt', 'FIXED: native elem 4 is OptMenu_OnMsgOpen(1,0) @0x46d60 (mov r0,#1; mov r1,#0 = in-game)');
  const labels = tab4.draws.filter((d) => d.kind === 'opt-label');
  assert.equal(labels.length, 14, 'FIXED: 8 T_SYS row labels + 6 value widgets (row 3 is the level bar, row 7 widget-less); move back = the leaf is not the 8-row OptMenu');
  assert.deepEqual(labels.slice(0, 2).map((r) => [r.x, r.y]), [[86, 138], [149, 138]], 'FIXED: label x 86 (sub r8,#0x22 @0x49140), value x 149 (add #0x1d @0x4915c), rowY+4 on the y 134+20r ladder (sub #0x42 @0x491d4 / add #0x14 @0x49354)');
  assert.ok(tab4.draws.some((d) => d.kind === 'opt-row' && d.y === 134 && d.w === 154), 'FIXED: selected pill 154 wide at y0 134 (mov #0x9a @0x4939c)');
  assert.ok(tab4.draws.filter((d) => d.kind === 'rect').length >= 7, 'FIXED: row-3 5-segment level bar (OptMenu_drawLevel @0x46b5c)');
  assert.ok(tab4.draws.some((d) => d.kind === 'opt-arrow' && d.child === 23), 'FIXED: CMENU 23/24 arrows on the selected row (never row 7)');
  const tab5 = describeRoP2MenuDraw({ open: true, tab: 5, sel: 0 }, { inventory: [] }, content, {});
  assert.equal(tab5.tabKey, 'sys', 'FIXED: native elem 5 is SysMenu_OnMsgOpen @0x46204');
  assert.deepEqual(tab5.draws.filter((d) => d.kind === 'opt-label').map((r) => r.text),
    ['게임복귀', '저장하기', '도움말', '게임종료'],
    'FIXED: sys rows carry T_GM[14..17] (mov r8,#0xe @0x49c3c); move back = sys content under the opt key');
  const ov = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, { inventory: [] }, content, {});
  assert.equal(ov.tabKey, 'main', 'FIXED: the root paints the strip (OnMsgOpen(-1) -> SetElementFunc @0x45ce4; elem[0]=0 @0x4a080); move back to overview-as-tab-0 = the item leaf never paints');
  assert.ok(ov.draws.some((d) => d.kind === 'strip'), 'root strip paints on the overview only');
  // Owner behaviour: MENU opens the root, OK installs the cursor leaf,
  // cursor-row taps on the opt leaf cycle through keyLR.
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open();
  assert.equal(m.snapshot().overview, true, 'MENU key opens the root (both native callers pass -1: mvn r0,#0 @0x3d45c/@0x45048)');
  assert.deepEqual(m.confirm(), { type: 'enter-tab', tab: 0 }, 'OK on the root tails GameMenu_select(elem[0]) @0x49fbc (fresh opens hold 0 -> item)');
  m.open(4);
  m.state.sel = 1;
  assert.deepEqual(m.touch(100, 158).intent, { type: 'opt-cycle', row: 1, direction: 'right' }, 'cursor-row tap fires key -4 (OptMenu_checkTouchPoint @0x474cc -> @0x47638 mvn r0,#3)');
  m.state.sel = 0;
  assert.equal(m.touch(100, 158).verdict, 'opt-move', 'non-cursor-row tap only moves (@0x4761c strbne)');
});

test('FIXED D2: live sys rows sit at native y0 170 (was 166)', () => {
  assert.equal(G.optRows.y0, 170, 'FIXED: sub r6,r6,#0x1e @0x49c28 (200-30); move back to 166 = 4px-high rows, bottom-edge taps hit the row below');
  assert.equal(G.optRows.step, 20, 'step 20 matches');
  assert.equal(G.optRows.h, 16, 'h 16 matches');
});

test('FIXED D3: live sys touch uses the selected/unselected width switch', () => {
  // NATIVE: selected row x 43 w 154; unselected x 50 w 140 (0x49b4c..0x49b64).
  assert.equal(optRowAt(43, 170, 4), 0, 'FIXED: selected-row0 left edge (moveq #0x4d @0x49b4c)');
  assert.equal(optRowAt(50, 190, 4), 1, 'FIXED: unselected-row1 left edge (movne #0x46 @0x49b50)');
  assert.equal(optRowAt(54, 170, 4), 0, 'x=54 hits either way');
  assert.equal(optRowAt(43, 190, 4), -1, 'the wide pill is per-row: x43 misses unselected row1');
  assert.equal(optRowAt(197, 170, 4, 0), 0, 'selected right edge inclusive (43+154)');
  assert.equal(optRowAt(198, 170, 4, 0), -1, 'past the selected edge');
  // The live owner passes its cursor (sysMenuRowAt parity):
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(5);
  m.state.sel = 1;
  assert.equal(m.touch(43, 210).verdict, 'consume', 'row 2 is unselected under cursor 1: native x43 misses it');
  m.state.sel = 2;
  const hit = m.touch(43, 210);
  assert.equal(hit.verdict, 'opt-row', 'selected row2 hits at native x43');
  assert.equal(hit.row, 2, 'row index follows the cursor-switched box');
});

test('FIXED D4: help opens the HelpMenu surface, quit asks 예/아니오 then loadWhat 5, save runs the two-phase popup', async () => {
  assert.deepEqual(resolveRoP2MenuAction({ type: 'opt-row', row: 'help' }),
    { op: 'facade', facade: 'help' },
    'FIXED: SysMenu row2 opens the HelpMenu surface (menu-owned state.help); move back to resume = help silently closes');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'opt-row', row: 'quit' }),
    { op: 'facade', facade: 'quit' },
    'FIXED: SysMenu row3 opens the QuitGame confirm (default 아니오, menu-owned quitV); move back to quit+close = the dead-end toast');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'quit-answer', answer: 'yes' }),
    { op: 'facade', facade: 'quitToMenu', loadWhat: 5 },
    'FIXED: 예 raises loadWhat 5 @0x46354 through the title handoff');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'quit-answer', answer: 'no' }),
    { op: 'sync' },
    '아니오 returns to sys');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'opt-row', row: 'save' }),
    { op: 'facade', facade: 'saveProfile' },
    'save keeps its facade; the host runs the 저장중 popup first (advanceSave frames)');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'save-ack' }),
    { op: 'sync' },
    'the 저장완료 popup acknowledges shut');
  // Owner behaviour: quit opens default-아니오, toggles, answers.
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(5);
  m.state.sel = 3;
  assert.deepEqual(m.confirm(), { type: 'opt-row', row: 'quit' });
  assert.deepEqual(m.snapshot().quitConfirm, { v: 0 }, 'QuitGame_OnMsgOpen @0x45bd8 clears _isQuitGame (default 아니오)');
  m.move('right');
  assert.equal(m.snapshot().quitConfirm.v, 1, 'toggle -4/-3 is max(0,1-v) @0x462bc');
  assert.deepEqual(m.confirm(), { type: 'quit-answer', answer: 'yes' });
  // Save runs the two-phase 저장중 popup through the owner driver.
  const s = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  s.open(5);
  s.state.sel = 1;
  assert.deepEqual(s.confirm(), { type: 'opt-row', row: 'save' });
  assert.equal(s.snapshot().saveStep, 3, 'select opens 저장중 (step 3, save NOT yet run)');
  assert.deepEqual(s.advanceSave(), { step: 2, effect: null, popup: null }, 'one frame stands with the popup, nothing written');
  const done = s.advanceSave();
  assert.equal(done.step, 1, 'then the done popup stands');
  assert.equal(done.effect, 'save', 'the codec runs on the second tick (ProcessSave @0x46514)');
  assert.equal(done.popup.id, 15, '저장완료 = T_SYS[15]');
  // Help opens on row 2 and switches sections on tap.
  const h = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  h.open(5);
  h.state.sel = 2;
  assert.deepEqual(h.confirm(), { type: 'opt-row', row: 'help' });
  assert.deepEqual(h.snapshot().help, { section: 0, page: 0 }, 'HelpMenu_OnMsgOpen(1) @0x46168');
  assert.equal(h.touch(74 + 12 * 3 + 4, 187).verdict, 'help-tab', 'section tabs switch immediately (no confirm tap @0x45fc4)');
  assert.equal(h.snapshot().help.section, 3, 'tab zone (74+12i,180,9,14) selects section 3');
  // The live modular quit path:
  const c = {
    canvas: { dataset: {} },
    state: createRop2HostState(),
    patchPolicy: null,
    rop2: { session: { wait: null, game: {}, pausePlayTime: () => {} } },
    rop2VmFn: () => () => {},
  };
  c.state.menu.active = { close: () => {} };
  c.state.session.gameStarted = true;
  c.state.session.host = {
    saves: { markMustRead: () => { c.marked = true; } },
    audio: { handle: () => {} },
    pendingLoadWhat3: null,
    pendingLoadWhat5: false,
  };
  await executeRoP2MenuIntent(c, { type: 'quit-answer', answer: 'yes' });
  assert.equal(c.marked, true, 'QuitGame 예 re-arms _isMustRead');
  assert.equal(c.canvas.dataset.rop2MenuLoadWhat, '5', '예 raises loadWhat 5 (LoadFrame_setLoadWhat(5) @0x46354)');
  assert.equal(c.state.session.host.pendingLoadWhat5, true, 'the pending loadWhat-5 owner is installed');
  assert.equal(c.state.session.gameStarted, false, 'the run left for the main menu');
  assert.ok(!HOST_MENUS.includes('메인메뉴로 돌아가지 않습니다'), 'the dead-end quit toast is gone');
  assert.match(HOST_MENUS, /menu\.advanceSave\(\)/, 'save runs the two-phase popup first (ProcessSave frames)');
});

test('FIXED D5 (part): options load/apply at boot + title-side 8-row OptMenu paint/cycle (in-game elem4 slot named, not built)', async () => {
  assert.equal(HOST_OPTIONS.includes('describeRoP2OptMenuDraw'), true, 'FIXED: the title-side OptMenu paints the 8-row plan (y 134+20r, T_SYS labels, level bar, arrows 23/24)');
  assert.equal(HOST_OPTIONS.includes('openRoP2TitleOptions'), true, 'FIXED: title row 1 opens OptMenu(1,0) (ROP2_TITLE_SECONDARY_TARGETS[1]); the in-game elem4 leaf is built too (D1)');
  assert.equal(/cycleOption\s*\(/.test(HOST_OPTIONS), true, 'FIXED: keyLR outcomes wire through cycleOption into options RAM + readers');
  assert.ok(HOST_OPTIONS.includes('applyRoP2OptionIntents'), 'FIXED: sob->setValue replays rows 0..6 on every boot (ReadFile @0x4691c loop)');
  assert.ok(HOST_SESSION.includes('c.applyRoP2OptionIntents(installed.options)')
    && HOST_SESSION.includes('c.applyRoP2OptionIntents(null)'),
    'FIXED: boot replays the imported sob options and writes defaults when no profile exists');
  // Effect vs. state is decided by the READER: only row 1 (bgm) has a port
  // reader; rows 0/2/3/4/5/6 persist but their effects are named-unsourced.
  assert.ok(HOST_OPTIONS.includes("intent.type === 'bgmEnabled'"), 'row 1 dispatches to its sourced reader (audio.setBgmEnabled)');
  // Real apply round: row 1 = BGM on/off reaches the sourced reader; row 0
  // slider 2 reaches the audio reducer as value 2 (40/20).
  const seen = [];
  const c = {
    canvas: { dataset: {} },
    state: createRop2HostState(),
    patchPolicy: null,
    rop2: { session: { getRoP2Options: () => [2, 1, 1, 0, 0, 0, 0] } },
  };
  c.state.session.host = {
    audio: {
      setBgmEnabled: (enabled) => seen.push(['bgmEnabled', enabled]),
      handle: (event) => seen.push(['handle', event]),
    },
  };
  applyRoP2OptionIntents(c, [2, 1, 1, 0, 0, 0, 0]);
  assert.deepEqual(seen.filter((entry) => entry[0] === 'bgmEnabled'), [['bgmEnabled', true]],
    'row 1 applies to the sourced audio reader');
  assert.deepEqual(seen.filter((entry) => entry[0] === 'handle' && entry[1].row === 0),
    [['handle', { type: 'options', row: 0, value: 2 }]],
    'row 0 slider 2 dispatches 40/20 as the reducer value 2');
});

test('touch resolution: arithmetic cells with inclusive gaps; cancel beats the grid (native order)', () => {
  // Item grid ProcessTouchTable(53,129,24,24,21x21): x=76 is 1px past cell0 (53+21=74) in the gap.
  assert.equal(slotAt(53 + 10, 129 + 10), 0, 'cell 0 centre hits');
  assert.equal(slotAt(76, 139), -1, 'inter-cell gap is dead (inclusive 21px extents, not the 24 pitch)');
  assert.equal(slotAt(53 + 24 * 5 + 10, 129 + 24 + 10), 11, 'last cell centre hits slot 11 (no paging)');
  // Char rows: selected row uses the wide pill (43/154), others (50/141).
  assert.equal(charRowAt(43, 150, 9, 0), 0, 'selected row wide left edge');
  assert.equal(charRowAt(43, 169, 9, 0), -1, 'unselected row starts at x=50');
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(1);
  assert.equal(m.touch(120, 395).verdict, 'cancel', 'cancel band (0,391,240,9) wins over any leaf zone');
});

/* ============ 2026-09-19 full-inspection re-decode (sweep-menu-leaves) ===== */

test('strip words (IMMEDIATE): icons 43+27i child 1+i/7+i, current mark ONE row above the icon at CY-8; the leaf pill has NO mark (drawUpSel selects by child)', () => {
  assert.equal(hex(u32text(0x47bc8)), '0xe24b704d', 'sub r7,fp,#0x4d @0x47bc8: overview icon x0 = CX-0x4d = 43 (step +0x1b @0x47ce0)');
  assert.equal(hex(u32text(0x47d0c)), '0x3a08007', 'moveq r8,#7 @0x47d0c: SELECTED icon child 7+i (1+i unselected @0x47d10)');
  assert.equal(hex(u32text(0x47d80)), '0xe2422002', 'sub r2,r2,#2 @0x47d80: mark x = iconX-2');
  assert.equal(hex(u32text(0x47d90)), '0xe2433008', 'sub r3,r3,#8 @0x47d90: mark y = CY-8 = 192 — ONE row above the icon (CY-7 = 193), NOT iconY-8');
  assert.equal(hex(u32text(0x47e58)), '0xe246604b', 'sub r6,r6,#0x4b @0x47e58: leaf icon x0 = CX-0x4b = 45');
  assert.equal(hex(u32text(0x47f64)), '0x3a07007', 'moveq r7,#7 @0x47f64: leaf pill selects by CHILD alone — drawUpSel 0x47de0..0x47fb8 never blits the child-4 mark');
  assert.equal(hex(u32text(0x47e2c)), '0xe3e02002', 'mvn r2,#2 @0x47e2c: pill y = -3 (partly off-screen)');
  const ov = describeRoP2MenuDraw({ open: true, overview: true, tab: 2, sel: 0 }, { inventory: [] }, content);
  const mark = ov.draws.find((d) => d.kind === 'tab-mark');
  assert.equal(mark.bank, 'CMENU', 'current-tab mark uses CMENU bank — GameMenu_drawTitleIcon 0x47bd0 loads _cCMImage');
  assert.deepEqual([mark.x, mark.y], [97 - 2, ROP2_MENU_LCD.CY - 8], 'port: mark at (iconX-2, CY-8) = 95/192 — move back = the old 185 (iconY-8) float');
  for (let tab = 0; tab < 6; tab += 1) {
    const leaf = describeRoP2MenuDraw({ open: true, tab, sel: 0 }, { inventory: [] }, content, { rosterIds: [0, 1] });
    assert.ok(!leaf.draws.some((d) => d.kind === 'up-tab-mark'), `leaf ${tab}: no pill mark op (the copied strip mark was invented at y=-7)`);
    assert.ok(leaf.draws.some((d) => d.kind === 'up-pill' && d.x === 40 && d.y === -3 && d.w === 160 && d.h === 24 && d.rgb === '#000000'), 'leaf pill rect (40,-3,160,24) is black (#000000) per GameMenu_drawUpSel 0x47e28/0x47e4c');
  }
});

test('quit band words (IMMEDIATE): pill centres CX-0x2f / CX+0x2f (=73/167, NOT 91/149), label y CY+0x36, and DRAWN rects == touch zones', () => {
  assert.equal(hex(u32text(0x4849c)), '0xe240002f', 'sub r0,r0,#0x2f @0x4849c: YES centre CX-47 = 73');
  assert.equal(hex(u32text(0x484d8)), '0xe280002f', 'add r0,r0,#0x2f @0x484d8: NO centre CX+47 = 167');
  assert.equal(hex(u32text(0x484a0)), '0xe2811033', 'add r1,r1,#0x33 @0x484a0: pill y = CY+51 = 251');
  assert.equal(hex(u32text(0x48540)), '0xe2899036', 'add sb,sb,#0x36 @0x48540: label y = CY+54 = 254');
  assert.equal(hex(u32text(0x45e30)), '0xe2452050', 'sub r2,r5,#0x50 @0x45e30: YES touch tx = CX-80 = 40');
  assert.equal(hex(u32text(0x45e8c)), '0xe285500e', 'add r5,r5,#0xe @0x45e8c: NO touch tx = 134');
  assert.equal(hex(u32text(0x484bc)), '0xe3a02042', 'mov r2,#0x42 @0x484bc: w 66 — 40+66 = 106 = 73+33 and 134+66 = 200 = 167+33: the zones ARE the drawn rects (anchor 0x11 centres x, keeps y)');
  assert.equal(hex(u32text(0x485d4)), '0x5c6050', 'unselected label colour 0x5c6050 @0x485d4 (selected mvn white @0x4851c)');
});

test('sys label words (IMMEDIATE): centred T_GM 14..17 at rowY+4 (not +2) in 0x4c4c4c / white', () => {
  assert.equal(hex(u32text(0x49c3c)), '0xe3a0800e', 'mov r8,#0xe @0x49c3c: first label id T_GM[14]');
  assert.equal(hex(u32text(0x49ca8)), '0xe2822004', 'add r2,r2,#4 @0x49ca8: label y = rowY+4 — the same dy the OptMenu rows use (0x49264), NOT the char leaf +2');
  assert.equal(hex(u32text(0x49dc0)), '0x4c4c4c', 'unselected label colour literal @0x49dc0 (ldr fp @0x49c50) — not the ItemPop 0x6e6e6e');
  assert.equal(hex(u32text(0x49c28)), '0xe246601e', 'sub r6,r6,#0x1e @0x49c28: y0 = CY-30 = 170');
  const ops = describeRoP2MenuDraw({ open: true, tab: 5, sel: 1 }, { inventory: [] }, content);
  const labels = ops.draws.filter((d) => d.kind === 'opt-label');
  assert.equal(labels.length, 4);
  assert.deepEqual(labels.map((d) => [d.x, d.y]), [[120, 174], [120, 194], [120, 214], [120, 234]], 'labels at (CX, rowY+4) on the 170+20r ladder');
  assert.equal(labels[1].color, '#ffffff', 'selected white');
  assert.equal(labels[0].color, '#4c4c4c', 'move back = #6e6e6e (the ItemPop colour) returns on unselected sys rows');
});

test('ItemPop action band words: frame (0, 257, 240, 22) style 2, ONE row of four 29px COLUMNS at x = elem.x + 29i (the old port stacked them vertically down the dsc box)', () => {
  assert.equal(hex(u32text(0x574ec)), '0xe3a03016', 'mov r3,#0x16 @0x574ec: frame height 22');
  assert.equal(hex(u32text(0x577f0)), '0xe2411075', 'sub r1,r1,#0x75 @0x577f0: frame inner width 117 = 4x29-1... the band, not a tall popup');
  assert.equal(hex(u32text(0x577fc)), '0xe242208f', 'sub r2,r2,#0x8f @0x577fc: frame y = H-0x8f = 257');
  assert.equal(hex(u32text(0x57664)), '0xe3a0301a', 'mov r3,#0x1a @0x57664: cursor 26 wide (h 16 @0x57634)');
  assert.equal(hex(u32text(0x5768c)), '0x6e6e6e', 'unselected label colour literal @0x5768c');
  assert.equal(hex(u32text(0x57690)), '0x2f2f2f', 'disabled-transfer colour literal @0x57690');
  const c2 = { itemById: new Map([[5, { id: 5, name: '망치', dsc: 'x', iconIdx: 9 }]]), textBanks: content.textBanks };
  const ops = describeRoP2MenuDraw({ open: true, tab: 0, sel: 0, popupOpen: true, popupSel: 1 }, { inventory: [5] }, c2);
  const labels = ops.draws.filter((d) => d.kind === 'popup-label');
  assert.deepEqual(labels.map((d) => [d.x, d.y]), [[63, 263], [92, 263], [121, 263], [150, 263]],
    'four columns, constant y — x moves by the 117/4 = 29 pitch (0x57554 add r8,r6,sb; HF x @0x575a0)');
  const cur = ops.draws.find((d) => d.kind === 'popup-cursor');
  assert.deepEqual([cur.x, cur.y, cur.w, cur.h], [92 - 2, 260, 26, 16], 'cursor (elem.x-2 + 29i, elem.y+3) @0x5762c..0x57670');
});

test('help tab zone words (IMMEDIATE): (CX-0x2e)+12i, CY-0x14, 9x14; glyphs CMENU 16 (selected) / 17 (plain) — the LIVE plan now blits them', () => {
  assert.equal(hex(u32text(0x4602c)), '0xe246602e', 'sub r6,r6,#0x2e @0x4602c: x0 = CX-46 = 74');
  assert.equal(hex(u32text(0x46028)), '0xe24aa014', 'sub sl,sl,#0x14 @0x46028: y = CY-20 = 180');
  assert.equal(hex(u32text(0x46050)), '0xe286600c', 'add r6,r6,#0xc @0x46050: 12px ladder, 8 tabs (@0x460ac)');
  assert.equal(hex(u32text(0x46044)), '0xe3a09009', 'mov sb,#9 @0x46044: zone w 9');
  assert.equal(hex(u32text(0x46048)), '0xe3a0b00e', 'mov fp,#0xe @0x46048: zone h 14');
  assert.equal(hex(u32text(0x48708)), '0xe3a01011', 'mov r1,#0x11 @0x48708: plain glyph child 17');
  const ops = describeRoP2MenuDraw({ open: true, tab: 5, sel: 2, help: { section: 5, page: 0 } }, { inventory: [] }, content);
  const tabs = ops.draws.filter((d) => d.kind === 'help-tab');
  assert.equal(tabs.length, 8, 'eight glyph ops (the "section n/8" text stand-in is gone)');
  assert.equal(tabs[5].child, 0x10, 'selected section blits child 16');
  assert.equal(tabs[0].child, 0x11, 'plain sections blit child 17');
});

test('P2-PC-01 words (IMMEDIATE): CharMenu_init(mode) stores the mode and calls getCountEnableChar; GameMenu passes 1, CharSel 0', () => {
  // CharMenu_init @0x2fe8c (r1 == 0 leg): strb mode, then bl getCountEnableChar.
  assert.equal(hex(u32text(0x2febc)), '0xe5c20000', 'strb r0,[r2] @0x2febc (mode stored)');
  assert.equal(hex(branchTarget(0x2fec0)), '0x40a20', 'bl @0x2fec0 -> GameData_getCountEnableChar @0x40a20');
  assert.equal(hex(u32text(0x2fec8)), '0xe20010ff', 'and r1,r0,#0xff @0x2fec8 (element total = the stored count incl. ==2)');
  // GameMenu_select elem 1 @0x4748c: CharMenu_init(1, 0) — mode 1.
  assert.equal(hex(u32text(0x4748c)), '0xe3a00001', 'mov r0,#1 @0x4748c (mode 1)');
  assert.equal(hex(u32text(0x47490)), '0xe3a01000', 'mov r1,#0 @0x47490');
  assert.equal(hex(branchTarget(0x47494)), '0x2fe8c', 'bl @0x47494 -> CharMenu_init @0x2fe8c');
  // CharSelMenu_OnMsgOpen @0x2fef8: CharMenu_init(0, 0) — mode 0.
  assert.equal(hex(u32text(0x2ff04)), '0xe3a00000', 'mov r0,#0 @0x2ff04 (mode 0)');
  assert.equal(hex(u32text(0x2ff08)), '0xe1a01000', 'mov r1,r0 @0x2ff08');
  assert.equal(hex(branchTarget(0x2ff10)), '0x2fe8c', 'bl @0x2ff10 -> CharMenu_init @0x2fe8c');
});

test('P2-PC-01 words (IMMEDIATE): getCountEnableChar @0x40a20 mode dispatch — mode 0 pass-only, mode 1 SwitchChar/ListUp with ==2 stored uncounted', () => {
  // Mode dispatch @0x40aa0: r7 == 0 -> the pass-counting block @0x40b18.
  assert.equal(hex(u32text(0x40aa0)), '0xe3570000', 'cmp r7,#0 @0x40aa0');
  assert.equal(hex(branchTarget(0x40aa4)), '0x40b18', 'beq @0x40aa4 -> mode-0 pass block @0x40b18');
  // Mode-0 block calls ONLY getSwitchPassChar (tst + skip when zero).
  assert.equal(hex(branchTarget(0x40b20)), '0x409f0', 'bl @0x40b20 -> GameData_getSwitchPassChar @0x409f0');
  assert.equal(hex(u32text(0x40b24)), '0xe31000ff', 'tst r0,#0xff @0x40b24');
  // Mode!=0 in-game arm reads getSwitchChar: ==1 counted+stored @0x40ad8,
  // else bne to the shared ==2 tail @0x40a74.
  assert.equal(hex(u32text(0x40ab0)), '0xe3530000', 'cmp r3,#0 @0x40ab0 (_bInGame byte)');
  assert.equal(hex(branchTarget(0x40ab4)), '0x40a54', 'beq @0x40ab4 -> ListUp block @0x40a54 (out of game only)');
  assert.equal(hex(branchTarget(0x40ac0)), '0x3ff28', 'bl @0x40ac0 -> GameData_getSwitchChar @0x3ff28');
  assert.equal(hex(u32text(0x40ad0)), '0xe3500001', 'cmp r0,#1 @0x40ad0');
  assert.equal(hex(branchTarget(0x40ad4)), '0x40a74', 'bne @0x40ad4 -> shared ==2 tail @0x40a74');
  // Shared tail: cmp#2, skip unless ==2, store uncounted (no _countOnChar bump).
  assert.equal(hex(u32text(0x40a74)), '0xe3500002', 'cmp r0,#2 @0x40a74');
  assert.equal(hex(branchTarget(0x40a78)), '0x40a90', 'bne @0x40a78 -> loop (skip)');
  assert.equal(hex(u32text(0x40a88)), '0xe7c24c45', 'strb r4,[r2,r5] @0x40a88 (id stored, count byte untouched)');
  // ListUp block head: bl getSwitchListUpChar, cmp#1/beq to the counted store.
  assert.equal(hex(branchTarget(0x40a5c)), '0x3fef8', 'bl @0x40a5c -> GameData_getSwitchListUpChar @0x3fef8');
  assert.equal(hex(u32text(0x40a6c)), '0xe3500001', 'cmp r0,#1 @0x40a6c');
  assert.equal(hex(branchTarget(0x40a70)), '0x40ad8', 'beq @0x40a70 -> counted store @0x40ad8');
  // The OK key guards on the element total (stored count, ==2 included) and
  // opens CharInfoMenu with the caret id.
  assert.equal(hex(u32text(0x2fc60)), '0xe3520000', 'cmp r2,#0 @0x2fc60 (total > 0)');
  assert.equal(hex(branchTarget(0x2fc74)), '0x2f53c', 'b @0x2fc74 -> CharInfoMenu_OnMsgOpen @0x2f53c');
});

test('P2-PC-01: the live Character leaf totals and maps the mode-1 roster (getCharRoster), not the pass roster', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [1, 2, 3], // mode 0 (CharSel/QuickMenu/item picker)
    getCharRoster: () => [0, 1, 2, 3], // mode 1 (GameMenu Character leaf)
    getContent: () => content,
  });
  m.open(1);
  m.syncExternal({ inGame: true });
  const opened = m.key('OK');
  assert.deepEqual(opened.intent, { type: 'open-char-info', charId: 0 },
    'sel 0 opens the mode-1 id 0 (the pass roster would open 1)');
  // Total comes from the same bank: sel clamps at 3 over 4 rows, not 2.
  const t = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [1, 2, 3],
    getCharRoster: () => [0, 1, 2, 3],
    getContent: () => content,
  });
  t.open(1);
  t.syncExternal({ inGame: true });
  for (let i = 0; i < 3; i += 1) t.move('down');
  assert.equal(t.snapshot().sel, 3, 'the leaf element totals 4 mode-1 rows (pass-only would wrap 2->0)');
});

test('P2-PC-01: the host paints the Character leaf from the mode-1 roster', () => {
  assert.match(HOST_MENUS, /getCharRoster: \(inGame = true\) => c\.rop2\.routeGameMenuCharRoster\(inGame\),/,
    'the menu host serves the mode-1 roster beside the mode-0 getRoster');
  assert.equal((HOST_MENUS.match(/rosterIds: c\.rop2\.routeGameMenuCharRoster\(true\)/g) || []).length, 1,
    'the shared painter extras source the char leaf from the mode-1 roster (the pass roster stays on CharSel/QuickMenu)');
  assert.equal((HOST_MENUS.match(/\.\.\.common/g) || []).length, 2,
    'both keyword/extras branches spread the same common roster into every leaf');
});

test('S06-05: GameMenu_drawTitleIcon and GameMenu_drawSubMenuTitle pass flags 0x11 with cell extents', () => {
  // GameMenu_drawTitleIcon @0x47a9c: 0x47b04 mov ip, #0x11; 0x47b08 str ip, [sp, #0xc]; 0x47b0c bl SP_drawSprite
  assert.equal(hex(u32text(0x47b04)), '0xe3a0c011', 'mov ip, #0x11 @0x47b04: caller flags 0x11');
  assert.equal(hex(branchTarget(0x47b0c)), '0x71fc4', 'bl SP_drawSprite @0x47b0c');

  // GameMenu_drawSubMenuTitle @0x46e28: 0x46ea0 mov ip, #0x11; 0x46ea4 str ip, [sp, #0xc]; 0x46ea8 bl SP_drawSprite
  assert.equal(hex(u32text(0x46ea0)), '0xe3a0c011', 'mov ip, #0x11 @0x46ea0: caller flags 0x11');
  assert.equal(hex(branchTarget(0x46ea8)), '0x71fc4', 'bl SP_drawSprite @0x46ea8');

  // SP_loadSprite @0x72440 extent formula gives extents { extentX: 28, extentY: 32 } for GM_T action 0 cell 0
  const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
  const gmtEntry = spritesJson.sprites.find((x) => x.name === 's/SPR_GM_T');
  const gmt = parseSpriteRecord(Uint8Array.from(gmtEntry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_GM_T');
  const imgRec = manifest.records.find((r) => r.name === 'i/IMG_GM_T');
  const gmImages = imgRec.imageIds.map((id) => manifest.images.find((img) => img.id === id));
  const containers = [{ children: gmImages }];

  const extents = computeCellExtents(gmt, containers, 0, 0, 0);
  assert.deepEqual(extents, { extentX: 28, extentY: 32 });

  // At (120, 176) with flags 0x11, Y is shifted by extentY >> 1 = 16:
  const frame = drawSpriteCell(gmt, containers, {
    action: 0,
    dir: 0,
    cell: 0,
    x: 120,
    y: 176,
    flags: 0x11,
    extents,
  });
  const anchors = frame.parts.map((p) => [p.x, p.y]);
  assert.deepEqual(anchors, [
    [116, 163],
    [116, 167],
    [116, 171],
    [116, 174],
    [138, 175],
  ]);
});

test('S06-08: overview strip-edge gradient colours match iGraCol table @0x860ec', () => {
  // GameMenu_drawTitleIcon @0x47a9c: 0x47b54 loads iGraCol table at 0x860ec
  // Three little-endian 32-bit RGB words: 0x000e0e0e, 0x0035372c, 0x00585b49
  assert.equal(hex(u32text(0x860ec)), '0xe0e0e', 'iGraCol[0] = #0e0e0e');
  assert.equal(hex(u32text(0x860f0)), '0x35372c', 'iGraCol[1] = #35372c (not #2c3735)');
  assert.equal(hex(u32text(0x860f4)), '0x585b49', 'iGraCol[2] = #585b49 (not #495b58)');

  assert.deepEqual(G.stripEdges.colors, ['#0e0e0e', '#35372c', '#585b49']);

  const ov = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, { inventory: [] }, content);
  const edges = ov.draws.filter((d) => d.kind === 'strip-edge');
  assert.equal(edges.length, 6);
  assert.deepEqual(edges.map((e) => [e.y, e.color]), [
    [189, '#0e0e0e'],
    [210, '#0e0e0e'],
    [188, '#35372c'],
    [211, '#35372c'],
    [187, '#585b49'],
    [212, '#585b49'],
  ]);
});

test('S06-11: UP, DOWN, 2, 8 are ignored in notebook overview per GameMenu_KeyPressed @0x49e50', () => {
  // Jump table at 0x49e70: code -1 (UP, slot 15 at 0x49eac) and -2 (DOWN, slot 14 at 0x49ea8)
  // branch to 0x49f8c (return / pop pc). Digit 2 (0x32, slot 66 at 0x49f78) branches to 0x49f8c.
  // Digit 8 (0x38, code 56+16 > 70 at 0x49e64) falls through to 0x49e6c (branch 0x49f8c).
  // Only LEFT (slot 13 at 0x49ea4) and RIGHT (slot 12 at 0x49ea0) branch to 0x49f90.
  assert.equal(hex(branchTarget(0x49eac)), '0x49f8c', 'code -1 (UP) branches to return @0x49f8c');
  assert.equal(hex(branchTarget(0x49ea8)), '0x49f8c', 'code -2 (DOWN) branches to return @0x49f8c');
  assert.equal(hex(branchTarget(0x49f78)), '0x49f8c', "code 0x32 ('2') branches to return @0x49f8c");
  assert.equal(hex(branchTarget(0x49ea4)), '0x49f90', 'code -3 (LEFT) branches to handler @0x49f90');
  assert.equal(hex(branchTarget(0x49ea0)), '0x49f90', 'code -4 (RIGHT) branches to handler @0x49f90');

  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  assert.equal(m.snapshot().tab, 0);

  // UP and DOWN must be consumed without changing tab:
  assert.equal(m.key('up').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0);
  assert.equal(m.key('down').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0);
  assert.equal(m.key('2').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0);
  assert.equal(m.key('8').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0);

  // LEFT and RIGHT navigate:
  assert.equal(m.key('right').verdict, 'tab-wrap');
  assert.equal(m.snapshot().tab, 1);
  assert.equal(m.key('left').verdict, 'tab-wrap');
  assert.equal(m.snapshot().tab, 0);
});

test('S06-13: LEFT and RIGHT are ignored in System menu per SysMenu_KeyPressed @0x49dc8 and MenuFrame_keyUpDown @0x616e0', () => {
  // SysMenu_KeyPressed @0x49dc8 branches non-1/3 non-OK keys to MenuFrame_keyUpDown:
  // 0x49e24: b #0x616e0
  assert.equal(hex(branchTarget(0x49e24)), '0x616e0', 'SysMenu_KeyPressed non-tab key routes to MenuFrame_keyUpDown @0x616e0');

  // MenuFrame_keyUpDown @0x616e0:
  // 0x616f8: bxne lr (non-2/8 non-down key returns without moving)
  // 0x61710: bxne lr (non-2 key returns without moving)
  // Only -1 (UP), -2 (DOWN), 0x32 ('2'), 0x38 ('8') reach shiftRow.

  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  m.selectTab(5); // Enter System leaf
  assert.equal(m.snapshot().installed, 5);
  assert.equal(m.snapshot().sel, 0);

  // LEFT and RIGHT must be consumed without changing row:
  assert.equal(m.key('left').verdict, 'consume');
  assert.equal(m.snapshot().sel, 0);
  assert.equal(m.key('right').verdict, 'consume');
  assert.equal(m.snapshot().sel, 0);

  // Direct move('left') / move('right') must also not shift row:
  assert.equal(m.move('left'), 0);
  assert.equal(m.snapshot().sel, 0);
  assert.equal(m.move('right'), 0);
  assert.equal(m.snapshot().sel, 0);

  // Vertical navigation works:
  assert.equal(m.key('down').verdict, 'move');
  assert.equal(m.snapshot().sel, 1);
  assert.equal(m.key('up').verdict, 'move');
  assert.equal(m.snapshot().sel, 0);

  // Tab navigation via '1'/'3' still works:
  assert.equal(m.key('1').verdict, 'tab-key');
  assert.equal(m.snapshot().tab, 4);
});

test('S06-17: notebook title frame counter advances on each render per GameMenu_drawTitleIcon @0x47b18 and GameMenu_drawSubMenuTitle @0x46eac, not on touch', () => {
  // GameMenu_drawTitleIcon @0x47a9c:
  // 0x47b18: add r0, r0, #1
  // 0x47b20: strb r0, [r6, #0x40]
  assert.equal(u32text(0x47b18), 0xe2800001, 'add r0, r0, #1 in GameMenu_drawTitleIcon');
  assert.equal(u32text(0x47b20), 0xe5c60040, 'strb r0, [r6, #0x40] in GameMenu_drawTitleIcon');

  // GameMenu_drawSubMenuTitle @0x46e28:
  // 0x46eac: add r0, r0, #1
  // 0x46eb0: strb r0, [r4, #0x40]
  assert.equal(u32text(0x46eac), 0xe2800001, 'add r0, r0, #1 in GameMenu_drawSubMenuTitle');
  assert.equal(u32text(0x46eb0), 0xe5c40040, 'strb r0, [r4, #0x40] in GameMenu_drawSubMenuTitle');

  // SP_drawSprite @0x7200c returns resolved cell (mov r0, sl), clamping cell > maxFrame to 0:
  // 0x7200c: mov r0, sl (return resolved cell)
  // 0x7202c: cmp sl, r0, asr #24 (compare cell with maxFrame)
  // 0x72040: movne r2, #0 (clamp out-of-bounds to 0)
  // 0x72058: movne sl, r2 (sl = 0)
  assert.equal(u32text(0x7200c), 0xe1a0000a, 'mov r0, sl in SP_drawSprite returns resolved cell');
  assert.equal(u32text(0x7202c), 0xe15a0c40, 'cmp sl, r0, asr #24 in SP_drawSprite');
  assert.equal(u32text(0x72040), 0x13a02000, 'movne r2, #0 in SP_drawSprite');
  assert.equal(u32text(0x72058), 0x11a0a002, 'movne sl, r2 in SP_drawSprite');

  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  assert.equal(m.snapshot().anim, 0);

  // Touching the menu does NOT advance the animation clock:
  m.touch(120, 200);
  assert.equal(m.snapshot().anim, 0, 'touch must not increment animation cell');
  m.touch(50, 50);
  assert.equal(m.snapshot().anim, 0, 'touch must not increment animation cell');

  // Load the real SPR_GM_T sprite record:
  const sprites = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
  const gmtEntry = sprites.sprites.find((s) => s.name === 's/SPR_GM_T');
  const gmtRec = parseSpriteRecord(Buffer.from(gmtEntry.payloadHex, 'hex'), 's/SPR_GM_T');

  const dummyCtx = {
    save() {}, restore() {}, fillRect() {}, drawImage() {}, beginPath() {}, fill() {},
    roundRect() {}, putImageData() {}, getImageData: () => ({ data: [] }),
  };
  const assets = { banks: { GMEM: [], CMENU: [] }, sprites: { GM_T: gmtRec }, spriteImages: { GM_T: [] } };

  // Reset tab to 0 before the render cycle:
  m.selectTab(0);

  // Render over two full cycles (32 frames) with an action change at frame 20:
  const renderedCells = [];
  const actions = [];
  for (let i = 0; i < 35; i += 1) {
    if (i === 20) m.selectTab(1); // change action mid-cycle
    const snap = m.snapshot();
    const ops = describeRoP2MenuDraw(snap, { inventory: [] }, content, { rosterIds: [0] });
    const audit = paintRoP2Menu(dummyCtx, ops, assets);
    const resolvedCell = audit.title?.cell ?? audit.subTitle?.cell;
    renderedCells.push(resolvedCell);
    actions.push(audit.title?.action ?? audit.subTitle?.action);
    m.stepAnim(resolvedCell);
  }

  // Exactly two full 0..15 repeating cycles:
  const cycle0 = Array.from({ length: 16 }, (_, i) => i);
  const expected = [...cycle0, ...cycle0, 0, 1, 2];
  assert.deepEqual(renderedCells, expected, 'GM_T plays repeating 0..15 cycles across full cycle boundaries');
  assert.equal(actions[19], 0, 'tab 0 before switch');
  assert.equal(actions[20], 1, 'tab 1 after switch at frame 20 continues seamlessly');
  assert.equal(renderedCells[20], 4, 'cell 4 continues across action boundary');

  // When subtitle is suppressed (e.g. NetMenu active), counter does NOT advance:
  const frozenAnim = m.snapshot().anim;
  const netSnap = { ...m.snapshot(), installed: 4, tab: 4, netmanage: { netState: 4 } };
  const netOps = describeRoP2MenuDraw(netSnap, { inventory: [] }, content, { rosterIds: [0] });
  const netAudit = paintRoP2Menu(dummyCtx, netOps, assets);
  const netResolved = netAudit.title?.cell ?? netAudit.subTitle?.cell;
  assert.equal(netResolved, undefined, 'subtitle suppressed in NetMenu modal');
  if (netResolved !== undefined) m.stepAnim(netResolved);
  assert.equal(m.snapshot().anim, frozenAnim, 'counter does not advance when sprite is not drawn');
});

test('S06-17: menu input repaints between scheduled timer slices reuse cached displayed cell per timerCB @0x68c80 and MainFrame_KeyPressed @0x5b834', async () => {
  // timerCB @0x68c80:
  // 0x68c80: bl MainFrame_Process @0x5bf9c
  // 0x68c84: bl MainFrame_Render @0x5b80c
  assert.equal(u32text(0x68c80), 0xebffccc5, 'bl MainFrame_Process in timerCB');
  assert.equal(u32text(0x68c84), 0xebffcae0, 'bl MainFrame_Render in timerCB');

  // MainFrame_KeyPressed @0x5b834: calls frame keyproc, does NOT call Render:
  assert.equal(u32text(0x5b84c), 0xe593f000, 'ldr pc, [r3] in MainFrame_KeyPressed');

  const hm = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  hm.open();
  const { c, setFrameCount } = await makeMenuRenderHost(hm, { gameFrameCount: 100 });
  const drawnCells = [];
  const recordCell = () => drawnCells.push(c.state.menu.lastResolvedCell);

  // Initial scheduled render at frame 100:
  await renderRoP2MenuFrame(c, { scheduled: true });
  recordCell();

  // Key UP input repaint at frame 100:
  hm.key('up');
  await renderRoP2MenuFrame(c);
  recordCell();

  // Key DOWN input repaint at frame 100:
  hm.key('down');
  await renderRoP2MenuFrame(c);
  recordCell();

  // At the same gameFrameCount = 100, intermediate input repaints must reuse the frame:
  assert.deepEqual(drawnCells, [0, 0, 0], 'intermediate input repaints between timer slices must reuse displayed cell 0');

  // Scheduled slice arrives at frame 101:
  setFrameCount(101);
  rop2MenuScheduledStep(c);
  await renderRoP2MenuFrame(c, { scheduled: true });
  recordCell();

  // Key UP input repaint at frame 101:
  hm.key('up');
  await renderRoP2MenuFrame(c);
  recordCell();

  assert.deepEqual(drawnCells, [0, 0, 0, 1, 1], 'anim cell advances to 1 on scheduled frame boundary and reuses 1 on input');
});

test('S06-21: System Save advances through busy frame on successive game frames per SysMenu_ProcessSave @0x46514 and SysMenu_Render @0x49c04', async () => {
  // SysMenu_ProcessSave @0x46514:
  // 0x4652c: cmp r3, #3 (checks step 3 -> branches to 0x465ac to store 2)
  // 0x46534: cmp r3, #2 (checks step 2 -> branches to 0x46540 to call SaveGame @0x4659c and store 1)
  assert.equal(u32text(0x4652c), 0xe3530003, 'cmp r3, #3 in SysMenu_ProcessSave');
  assert.equal(u32text(0x46534), 0xe3530002, 'cmp r3, #2 in SysMenu_ProcessSave');

  // SysMenu_Render @0x49be0:
  // 0x49c04: bl #0x46514 <SysMenu_ProcessSave>
  assert.equal(u32text(0x49c04), 0xebfff242, 'bl SysMenu_ProcessSave at top of SysMenu_Render');

  // System menu save progression:
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getContent: () => content,
  });
  m.open(5);
  m.state.sel = 1;
  const res = m.confirm();
  assert.deepEqual(res, { type: 'opt-row', row: 'save' });
  assert.equal(m.snapshot().saveStep, 3, 'initial confirm sets step 3 (pending)');

  // Frame 1 render: step 3 advances to 2 (busy notice, no write)
  const step2 = m.advanceSave();
  assert.equal(step2.step, 2);
  assert.equal(step2.effect, null, 'first render frame has no disk write effect');

  // Frame 2 render: step 2 advances to 1 (done notice, writes run save)
  const step1 = m.advanceSave();
  assert.equal(step1.step, 1);
  assert.equal(step1.effect, 'save', 'second render frame triggers save');

  // Modular source: saveProfile must not run synchronous consecutive renders.
  assert.ok(HOST_MENUS.includes("case 'saveProfile': applyRop2MenuSaveProfile(c);"),
    'saveProfile arms the two-phase popup runner (SysMenu row 1)');
  const start = HOST_MENUS.indexOf("case 'saveProfile':");
  assert.ok(start >= 0);
  const block = HOST_MENUS.slice(start, HOST_MENUS.indexOf("case '", start + 1));
  assert.ok(!block.includes('await renderRoP2MenuFrame()'), 'saveProfile must not run synchronous consecutive renders');
  // Retired (Full Black-Box Strangler — Decision 3): the
  // `SysMenu_Render @0x49c04 calls SysMenu_ProcessSave` comment-text pin.
  // The host test below proves scheduled-frame driving behaviorally
  // (steps 3 -> 2 -> 1, exactly one write, input repaints read-only).
  assert.ok(HOST_MENUS.includes('c.rop2MenuSaveCommitFrame()'),
    'scheduled slices commit through the save-flows owner');
  assert.ok(HOST_SAVE_FLOWS.includes('function rop2MenuSaveCommitFrame(c)')
    && HOST_SAVE_FLOWS.includes('c.state.menu.active.advanceSave()'),
    'the save-flow owner runs SysMenu_ProcessSave @0x46514');

  // Host test: Enter key repaint is read-only at step 3; two scheduled slices advance [(3,0),(2,0),(1,1)]
  const hm = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => [0], getContent: () => content });
  hm.open(5);
  hm.state.sel = 1; // Save row
  const { c, setFrameCount } = await makeMenuRenderHost(hm, { gameFrameCount: 100 });
  let writes = 0;
  c.state.session.host.saves.saveRun = () => { writes += 1; return true; };
  c.runDigest = () => ({ ok: true });
  c.rop2MenuSaveCommitFrame = () => rop2MenuSaveCommitFrame(c);

  // 1. Enter key pressed on Save row (input callback):
  const resEnter = hm.key('OK');
  assert.equal(resEnter.intent?.type, 'opt-row');
  assert.equal(resEnter.intent?.row, 'save');
  assert.equal(hm.snapshot().saveStep, 3, 'initial Enter sets step 3');
  // executeRoP2MenuIntent('saveProfile') arms the save runner through the host:
  await executeRoP2MenuIntent(c, resEnter.intent);
  assert.equal(typeof c.state.menu.saveRunner, 'function', 'saveProfile installs the real commit runner');

  // Input repaint from Enter keydown: must remain read-only at step 3 with 0 writes:
  await renderRoP2MenuFrame(c);
  assert.equal(hm.snapshot().saveStep, 3, 'initial Save key repaint must remain read-only at step 3');
  assert.equal(writes, 0, 'initial Save key repaint must not write save');

  // Ignored input (DOWN key swallowed by save modal): repaint stays read-only at step 3:
  hm.key('down');
  await renderRoP2MenuFrame(c);
  assert.equal(hm.snapshot().saveStep, 3, 'input repaint in same frame must NOT advance saveStep');
  assert.equal(writes, 0, 'input repaint in same frame must NOT write save');

  // 2. First scheduled slice arrives: frameCount advances 100 -> 101
  setFrameCount(101);
  rop2MenuScheduledStep(c);
  await renderRoP2MenuFrame(c);
  assert.equal(hm.snapshot().saveStep, 2, 'first scheduled slice advances step 3 -> 2 (saving notice)');
  assert.equal(writes, 0, 'first scheduled slice does not write save yet');

  // Ignored input in slice 1: repaint stays at step 2 with 0 writes:
  hm.key('up');
  await renderRoP2MenuFrame(c);
  assert.equal(hm.snapshot().saveStep, 2, 'input repaint in slice 1 remains read-only at step 2');
  assert.equal(writes, 0, 'input repaint in slice 1 must not write save');

  // 3. Second scheduled slice arrives: frameCount advances 101 -> 102
  setFrameCount(102);
  rop2MenuScheduledStep(c);
  await renderRoP2MenuFrame(c);
  assert.equal(hm.snapshot().saveStep, 1, 'second scheduled slice advances step 2 -> 1 (done notice)');
  assert.equal(writes, 1, 'second scheduled slice executes save exactly once');
});

test('S06-27: multiline notebook item descriptions use 16px line pitch per HF_DrawItemTextAnchorH2 @0x544b8 (0x54a64-0x54a78)', () => {
  // HF_DrawItemTextAnchorH2 @0x544b8:
  // 0x54a64: ldrsb r3, [r3] (loads HEIGHT_HAN = 11)
  // 0x54a70: add r3, r3, #5 (line advance = HEIGHT_HAN + 5 = 16)
  // 0x54a78: add r2, r2, r3 (advances line Y by 16)
  assert.equal(hex(u32text(0x54a64)), '0xe1d330d0', 'ldrsb r3, [r3] @0x54a64 (HEIGHT_HAN 11)');
  assert.equal(hex(u32text(0x54a70)), '0xe2833005', 'add r3, r3, #5 @0x54a70 (11 + 5 = 16 line pitch)');
  assert.equal(hex(u32text(0x54a78)), '0xe0822003', 'add r2, r2, r3 @0x54a78 (advance line Y by 16)');

  // Verify paintRoP2Menu passes lineHeight 16 to font layout & drawPage
  let layoutLineHeight = null;
  let drawPageLineHeight = null;
  const fakeFont = {
    font: {},
    layout: (_text, opts) => {
      layoutLineHeight = opts.lineHeight;
      return { pages: [{ lines: [{ text: 'line1' }, { text: 'line2' }] }] };
    },
    drawPage: (_ctx, _font, _page, _x, _y, opts) => {
      drawPageLineHeight = opts.lineHeight;
      return 1;
    },
  };
  const ctx = {
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {},
    fillRect() {}, drawImage() {}, measureText: () => ({ width: 10 }),
  };
  paintRoP2Menu(ctx, {
    open: true,
    tab: 0,
    tabKey: 'item',
    leafMeta: {},
    draws: [{ kind: 'desc', x: 10, y: 355, width: 220, maxLines: 4, text: 'Item description line 1\nItem description line 2' }],
  }, {
    banks: { CMENU: [], GMEM: [], I: [] },
    sprites: {},
    spriteImages: {},
    font: fakeFont,
  });
  assert.equal(layoutLineHeight, 16, 'font layout lineHeight is 16px');
  assert.equal(drawPageLineHeight, 16, 'drawPage lineHeight is 16px');
});

test('S06-V02: HUD and menu text anchors include native extra unit per HF_GetWidth2 @0x523cc and HF_DrawTextAnchorH @0x55f00', () => {
  // HF_GetWidth2 @0x523cc:
  // 0x523fc: mov sl, #1 (width begins at 1)
  // 0x52468: add r3, r3, #1 (glyph metric + 1)
  // 0x52408: cmp r8, #0x3b; 0x5240c: cmpne r8, #0; 0x52410: beq #0x524a0 (stops at semicolon or NUL)
  // 0x524a4: cmp sl, #0x10000; 0x524a8: beq #0x524c8 (returns 0 if no displayed glyphs)
  assert.equal(hex(u32text(0x523fc)), '0xe3a0a001', 'mov sl, #1 @0x523fc (initial width 1)');
  assert.equal(hex(u32text(0x52468)), '0xe2833001', 'add r3, r3, #1 @0x52468 (metric + 1 per glyph)');
  assert.equal(hex(u32text(0x52408)), '0xe358003b', 'cmp r8, #0x3b @0x52408 (semicolon stops line)');
  assert.equal(hex(u32text(0x524c8)), '0xe3a00000', 'mov r0, #0 @0x524c8 (empty returns 0)');

  // HF_DrawTextAnchorH @0x55f00:
  // 0x55f80: bl HF_GetWidth @0x524dc
  // 0x55f88: asr r1, r1, #0x11 (shift result by 1 for center anchor)
  assert.equal(hex(u32text(0x55f88)), '0xe1a018c1', 'asr r1, r1, #0x11 @0x55f88 (width >> 1)');

  // Test anchor behavior on HelpMenu header '|도움말&':
  assert.equal(hfWidth('|도움말&'), 34, 'HelpMenu header width is 34 (1 + 11*3)');
  assert.equal(hfAnchorX(120, '|도움말&', 1), 103, 'centered header starts at x=103 (120 - 17)');
});

test('S12-11: Character names centred at 87 and jobs at 153 (CharMenu_drawChar @0x2ee44/0x2ee64 CX∓0x21)', () => {
  assert.equal(G.charRows.nameX, 87, 'nameX = 120 - 0x21 = 87');
  assert.equal(G.charRows.jobX, 153, 'jobX = 120 + 0x21 = 153');
});

test('S12-12: Dead in-game characters draw name and job in #ff0000 (CharMenu_drawChar @0x2ede4, 0x2ee08-0x2ee18)', () => {
  const content = {
    chars: [
      { id: 0, name: '강수혁', job: '대학생' },
      { id: 1, name: '하무열', job: '형사' },
    ],
    charById: new Map([
      [0, { id: 0, name: '강수혁', job: '대학생' }],
      [1, { id: 1, name: '하무열', job: '형사' }],
    ]),
  };
  const roster = [0, 1];
  // Dead character (switchChar == 2) in-game -> both name and job pure red (#ff0000) whether selected or not
  const plan = describeRoP2MenuDraw({ open: true, tab: 1, sel: 0 }, { inventory: [] }, content, {
    rosterIds: roster,
    inGame: true,
    charSwitch: (id) => (id === 0 ? 2 : 1),
  });
  const names = plan.draws.filter((d) => d.kind === 'char-name');
  const jobs = plan.draws.filter((d) => d.kind === 'char-job');
  assert.equal(names[0].color, '#ff0000', 'dead char 0 name is #ff0000 when selected');
  assert.equal(jobs[0].color, '#ff0000', 'dead char 0 job is #ff0000 when selected');
  assert.equal(names[1].color, '#888888', 'alive char 1 name is unselected #888888');
  assert.equal(jobs[1].color, '#888888', 'alive char 1 job is unselected #888888');
});

test('S12-21: Overview has no M_SUB subtitle or GMEM 18/19 arrows (GameMenu_Render @0x49918, GameMenu_drawTitleIcon @0x47a9c)', () => {
  // GameMenu_Render @0x49918: 0x4991c bl drawBack, 0x49920 bl drawTitleIcon, 0x49924 bl drawCancel.
  // GameMenu_drawTitleIcon @0x47a9c draws GM_T, center strip, and icons; no M_SUB or top arrows.
  const plan = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, { inventory: [] }, content);
  assert.ok(!plan.draws.some((d) => d.kind === 'sub-title'), 'overview has no sub-title (covered by S06-04)');
  assert.ok(!plan.draws.some((d) => d.kind === 'arrow'), 'overview has no top arrows (covered by S06-04)');
});

test('S12-22: Overview selection marker uses CMENU bank child 4 (GameMenu_drawTitleIcon @0x47a9c, 0x47d6c-0x47d94)', () => {
  // GameMenu_drawTitleIcon @0x47a9c: 0x47d6c-0x47d94 resolves _cCMImage (CMENU) for marker child 4 at iconX-2, 192.
  const plan = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, { inventory: [] }, content);
  const mark = plan.draws.find((d) => d.kind === 'tab-mark');
  assert.ok(mark, 'tab-mark present in overview');
  assert.equal(mark.bank, 'CMENU', 'tab-mark uses CMENU bank');
  assert.equal(mark.child, 4, 'tab-mark uses child 4');
});

test('S12-23: Notebook title animation advances on render, not touch (GameMenu_drawTitleIcon @0x47b18, GameMenu_drawSubMenuTitle @0x46eac)', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  assert.equal(m.snapshot().anim, 0);
  m.touch(100, 100);
  assert.equal(m.snapshot().anim, 0, 'touch does not advance title animation (covered by S06-17)');
  m.stepAnim();
  assert.equal(m.snapshot().anim, 1, 'stepAnim advances title animation on render (covered by S06-17)');
});

test('S12-24: Up and Down are ignored in overview (GameMenu_KeyPressed @0x49e50 jump table @0x49e70)', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  assert.equal(m.snapshot().tab, 0);
  assert.equal(m.key('up').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0, 'up does not change tab in overview (covered by S06-11)');
  assert.equal(m.key('down').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0, 'down does not change tab in overview (covered by S06-11)');
});

test('S10-19: Notebook page slicing preserves leading colour tag in incident summaries (MenuFrame_drawPageText @0x62434, HF_DrawItemTextAnchorH2 @0x544b8)', () => {
  // Incident summaries 117 (사건정리(1)) and 118 (사건정리(2))
  for (const kwId of [117, 118]) {
    const plan = describeRoP2MenuDraw(
      { open: true, tab: 2, installed: 2, overview: false, sel: 0, sub: 'keyword-dsc', dscIdx: kwId, dscSel: 0 },
      { inventory: [] },
      content,
      { kwSwitch: new Map([[kwId, 2]]), seen: new Set([kwId]), inGame: true, kwList: [kwId] },
    );
    const desc = plan.draws.find((d) => d.kind === 'desc');
    assert.ok(desc, `desc op found for keyword ${kwId}`);
    assert.ok(desc.text.startsWith('|['), `retains leading pipe colour tag in page 0: ${desc.text.slice(0, 10)}`);
  }
});

test('S10-15: notebook title animation loops 0..15 without freezing and starts at 0 (GameMenu_drawSubMenuTitle @0x46ea8, GameMenu_drawTitleIcon @0x47b0c)', () => {
  // GameMenu_drawSubMenuTitle @0x46ea8-0x46eb0 and GameMenu_drawTitleIcon @0x47b0c-0x47b20 store
  // SP_drawSprite returned drawnCell+1 (clamped 0 on overrun), looping 0..15.
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  assert.equal(m.snapshot().anim, 0, 'initial anim starts at 0');

  // beginRender does NOT increment anim counter
  m.beginRender();
  assert.equal(m.snapshot().anim, 0, 'beginRender does not advance anim');

  // Step anim advances through 1..16 then wraps to 1
  for (let i = 1; i <= 16; i++) {
    m.stepAnim();
    assert.equal(m.snapshot().anim, i);
  }
  m.stepAnim();
  assert.equal(m.snapshot().anim, 1, 'stepAnim wraps from 16 to 1');

  // Drawn cell sequence over 20 successive frames
  const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
  const gmtEntry = spritesJson.sprites.find((x) => x.name === 's/SPR_GM_T');
  const gmt = parseSpriteRecord(Uint8Array.from(gmtEntry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_GM_T');
  const menu2 = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  menu2.open();
  const drawnCells = [];
  for (let f = 0; f < 20; f++) {
    const curAnim = menu2.snapshot().anim;
    const drawn = resolveDrawnCell(gmt, 0, 0, curAnim);
    drawnCells.push(drawn.drawnCell);
    menu2.stepAnim(drawn.drawnCell);
  }
  assert.deepEqual(drawnCells, [
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    0, 1, 2, 3,
  ], 'heading animation loops 0..15 and never freezes');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
