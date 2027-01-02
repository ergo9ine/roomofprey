// Consolidated unit suite (23 source files): tests/unit/rop1/rop1-slices-s18-25-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { isRoomIdle, movePlayerCursor, NativeCursorInput, resolveSceneLayout } from '../../../src/packs/rop1/application/player-actions.js';
import { getSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { describeCursor } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { characterListPlan, keywordMenuPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { attachRop1Display } from '../../../src/platform/classic/rop1-display.js';
import { getKeywordCategory, loadCatalogs } from '../../../src/resources/catalogs.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary } from '../../../src/ui/gesture-gate.js';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { createNativeMenu, mountNativeMenuLayer, NATIVE_MENU as __imp_0_NATIVE_MENU, popupAt, transferRowAt, transferRowZone } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import * as nativeMenu from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { arrowLines, buildCharacterRows, CHAR_SCROLLBAR, characterListTouch, characterRowZone, characterVisibleRows, createCharacterList, createKeywordMenu, createOptionsMenu, KEYWORD_CATEGORY_ARROW_ZONES, KEYWORD_SCROLLBAR, keywordCellTouchZone, keywordCellZone, keywordTouch, mountCharacterList, mountKeywordMenu, mountOptionsMenu, OPTION_FPS, optionGeometryOf, optionRowY, optionRowZone, optionsTouch } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createStartupSplash, SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../../../src/packs/rop1/presentation/ui/native-startup-splash.js';
import { continueTouchRects, createNativeTitleMenu, describeControls, MAIN_SELECTED_TOUCH_RECTS, MAIN_TOUCH_RECTS, NEW_SELECTED_TOUCH_RECTS, NEW_TOUCH_RECTS } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { loadRank } from '../../../src/storage/profile.js';
import { fingerprintOf, saveGame } from '../../../src/packs/rop1/application/saves.js';
import { createRop1HostContext, disposeRop1HostContext, makeStubCanvas, makeStubRenderer, readRop1HostFile, readRop1HostSources, settle as __imp_1_settle } from '../../helpers/rop1-host-test-harness.js';
import { menuDocument } from '../../helpers/s11-menu-dom.js';
import { audioFrameHost } from '../../helpers/s18-audio-host.js';
import { nativeS18R3 } from '../../helpers/s18-r3-native.js';
import { appBrowser } from '../../helpers/s21-app-browser.js';
import { miniHost, miniLoaderPump } from '../../helpers/s21-mini-host.js';
import { makeMinimapPreemptHost } from '../../helpers/s21-minimap-preempt-host.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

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

// --- tests/rop1-s21-b213-title-row-art.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b213-title-row-art", async () => {
/**
 * Approved ROP1-B213 (S05-T06): selected title/new labels keep their painted
 * tail touchable.
 *
 * MenuFrame_Render 0x5208c..0x52198 feeds y99 to five 30-high menu targets
 * (Menu_ProcessTouchMenuList 0x51c64, step 37) and draws the selected row
 * with SS_DrawSprite(s/RCM, seq, direction 1, 120, 127+37i). NewGame_Render
 * 0x5a504..0x5a510 uses y136/step37 and draws at (120, 164+37i). The shipped
 * frame-12 label reaches main rows y134/171/205/239/281 and new rows
 * y173/210/246, below the fixed native bands (which end at 129/166/203/240/
 * 277 and 166/203/240). The approved Pack-1 port tests the selected row
 * first with its band extended to that last art row; unselected rows keep
 * the native rectangles.
 */

// Frame-12 drawn bottoms measured from the native render trace (see header).
const MAIN_ART_BOTTOM = [134, 171, 205, 239, 281];
const NEW_ART_BOTTOM = [173, 210, 246];

function mainController(selected) {
  const c = createNativeTitleMenu({ createdAt: 0, now: () => 60000 });
  c.skipTitleGate();
  c.pressKey('ok');
  for (let i = 0; i < selected; i++) c.pressKey('down');
  assert.equal(c.state.mainSelected, selected);
  return c;
}

function newController(selected) {
  const c = createNativeTitleMenu({ createdAt: 0, now: () => 60000 });
  c.skipTitleGate();
  c.pressKey('ok');
  c.pressKey('ok');
  for (let i = 0; i < selected; i++) c.pressKey('down');
  assert.equal(c.state.newSelected, selected);
  return c;
}

test('main selected-row bands extend to the frame-12 art bottom', () => {
  for (let i = 0; i < 5; i++) {
    const rect = MAIN_SELECTED_TOUCH_RECTS[i];
    assert.equal(rect[0], 0);
    assert.equal(rect[2], 240, 'the full-width native band is kept');
    assert.equal(rect[1], MAIN_TOUCH_RECTS[i][1], 'the native top is kept');
    assert.equal(rect[1] + rect[3] - 1, MAIN_ART_BOTTOM[i], `row ${i} reaches its frame-12 art bottom`);
    assert.ok(rect[3] >= MAIN_TOUCH_RECTS[i][3], 'the native band is never shrunk');
  }
  for (let i = 0; i < 3; i++) {
    const rect = NEW_SELECTED_TOUCH_RECTS[i];
    assert.equal(rect[1], NEW_TOUCH_RECTS[i][1]);
    assert.equal(rect[1] + rect[3] - 1, NEW_ART_BOTTOM[i], `new row ${i} reaches its frame-12 art bottom`);
    assert.ok(rect[3] >= NEW_TOUCH_RECTS[i][3]);
  }
});

test('every pixel of the selected main label band activates that row', () => {
  for (let i = 0; i < 5; i++) {
    const [x, y, w, h] = MAIN_TOUCH_RECTS[i];
    const [sx, sy, sw, sh] = MAIN_SELECTED_TOUCH_RECTS[i];
    for (let py = sy; py < sy + sh; py++) {
      for (let px = sx; px < sx + sw; px += 3) {
        const c = mainController(i);
        const hit = c.touch(px, py);
        assert.ok(hit.changed === true || hit.intent !== null,
          `main row ${i} pixel (${px},${py}) activates the selected row`);
      }
    }
    // Every previously accepted native pixel still activates (sample the
    // four corners and the mid-lines; the native rect is a subset).
    for (const [px, py] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1], [x + 120, y + 5]]) {
      const c = mainController(i);
      const hit = c.touch(px, py);
      assert.ok(hit.changed === true || hit.intent !== null,
        `native main pixel (${px},${py}) still activates row ${i}`);
    }
    // One row past the art never activates this row.
    const past = sy + sh;
    if (past < 400 && !MAIN_TOUCH_RECTS.some((r) => past >= r[1] && past < r[1] + r[3])) {
      const c = mainController(i);
      const miss = c.touch(120, past);
      assert.equal(miss.changed, false, `main row ${i} art bottom + 1 (y=${past}) is inert`);
      assert.equal(c.state.mainSelected, i);
    }
  }
});

test('every pixel of the selected new-label band activates that row', () => {
  for (let i = 0; i < 3; i++) {
    const [x, y, w, h] = NEW_TOUCH_RECTS[i];
    const [sx, sy, sw, sh] = NEW_SELECTED_TOUCH_RECTS[i];
    for (let py = sy; py < sy + sh; py++) {
      for (let px = sx; px < sx + sw; px += 3) {
        const c = newController(i);
        const hit = c.touch(px, py);
        assert.ok(hit.changed === true || hit.intent !== null,
          `new row ${i} pixel (${px},${py}) activates the selected row`);
      }
    }
    for (const [px, py] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1], [x + 120, y + 5]]) {
      const c = newController(i);
      const hit = c.touch(px, py);
      assert.ok(hit.changed === true || hit.intent !== null,
        `native new pixel (${px},${py}) still activates row ${i}`);
    }
    const past = sy + sh;
    if (past < 400 && !NEW_TOUCH_RECTS.some((r) => past >= r[1] && past < r[1] + r[3])) {
      const c = newController(i);
      assert.equal(c.touch(120, past).changed, false, `new row ${i} art bottom + 1 (y=${past}) is inert`);
      assert.equal(c.state.newSelected, i);
    }
  }
});

test('the selected row is tested before the next row where their bands overlap', () => {
  // New row 0 art reaches y173, which is row 1's native top.
  const first = newController(0);
  assert.equal(first.touch(120, 173).changed, true, 'selected row 0 owns the shared y173 row');
  assert.equal(first.state.view, 'confirm');
  const second = newController(1);
  const picked = second.touch(120, 173);
  assert.equal(picked.changed, true, 'with row 0 unselected y173 selects row 1');
  assert.equal(second.state.newSelected, 1);
  // Row 1 art reaches y210, row 2's native top.
  const middle = newController(1);
  assert.equal(middle.touch(120, 210).changed, true);
  assert.equal(middle.state.view, 'confirm');
});

test('the mounted controls expose the selected-row union band', () => {
  for (let i = 0; i < 5; i++) {
    const controls = describeControls(mainController(i).state);
    for (const control of controls) {
      if (!control.id.startsWith('main-')) continue;
      const row = Number(control.id.slice('main-'.length));
      assert.deepEqual([...control.rect], [...(row === i ? MAIN_SELECTED_TOUCH_RECTS[row] : MAIN_TOUCH_RECTS[row])]);
    }
  }
  for (let i = 0; i < 3; i++) {
    const controls = describeControls(newController(i).state);
    for (const control of controls) {
      if (!control.id.startsWith('new-')) continue;
      const row = Number(control.id.slice('new-'.length));
      assert.deepEqual([...control.rect], [...(row === i ? NEW_SELECTED_TOUCH_RECTS[row] : NEW_TOUCH_RECTS[row])]);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b214-keyword-page-scrollbar.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b214-keyword-page-scrollbar", async () => {
/**
 * Approved ROP1-B214 (S05-T07): the painted keyword page bar moves the page.
 *
 * KeywordMenu_drawBg 0x4caac..0x4cd08 draws drawScrollBar(175,138,pages,page,
 * 42): drawScrollBar 0x3aab8 -> drawArrow 0x3a978 paints the up arrow
 * x175..179 y135..141, the track (176,145,3,42) and the down arrow x175..179
 * y191..197. KeywordMenu_checkTouchPoint 0x4c0f4 never calls
 * MainFrame_checkScrollBar 0x4de3c (only CharMenu 0x2f67c and HelpMenu
 * 0x49964 do), so the APK's page bar is completely inert. The approved
 * Pack-1 correction wires exactly the painted parts -- no 35px native halves
 * and no padding around the art: up arrow = previous page, down arrow = next
 * page, the track follows the MainFrame_checkScrollBar split at
 * y+trunc(42/2)=159 (upper rows up, lower rows down). The grid keeps its own
 * pixels (tested first) and packs 2-6 keep the native inert bar.
 *
 * The last test is a full 240x400 sweep: every pixel not on the painted bar
 * must behave exactly like the native (unwired) bar does, count for count.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8',
)));

// The approved correction, declared here independently of the port constants.
const APPROVED = Object.freeze({
  up: Object.freeze({ x: 175, y: 135, w: 5, h: 7 }),
  track: Object.freeze({ x: 176, y: 145, w: 3, h: 42 }),
  down: Object.freeze({ x: 175, y: 191, w: 5, h: 7 }),
});
const SPLIT_Y = KEYWORD_SCROLLBAR.y + Math.trunc(KEYWORD_SCROLLBAR.length / 2); // 159

function fixture(page = 0) {
  const ids = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) ids.push(id);
  const keywordStates = new Array(80).fill(0);
  for (const id of ids.slice(0, 30)) keywordStates[id] = 3;
  const context = { keywordStates, catalogs, packId: 1 };
  const selectedIndex = page * 25;
  const menu = createKeywordMenu({ keywordStates, catalogs, category: 1, focus: 'grid', selectedIndex });
  assert.equal(menu.pageCount, 2);
  assert.equal(menu.page, page);
  return { context, menu, keywordStates };
}

const inside = (x, y, r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

function approvedDirection(x, y) {
  if (inside(x, y, APPROVED.up)) return -1;
  if (inside(x, y, APPROVED.down)) return 1;
  if (inside(x, y, APPROVED.track)) return y < SPLIT_Y ? -1 : 1;
  return 0;
}

test('the approved rectangles are the native drawScrollBar art', () => {
  // The arrows are the drawArrow 0x3a978 bounding boxes of the draw call
  // drawScrollBar(175,138,pages,page,42): direction 1 at (177,135) and
  // direction 2 at (177,195).
  const bbox = (segments) => {
    const xs = segments.flatMap((s) => [s.x1, s.x2]);
    const ys = segments.flatMap((s) => [s.y1, s.y2]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 };
  };
  assert.deepEqual(bbox(arrowLines(1, KEYWORD_SCROLLBAR.x + 2, KEYWORD_SCROLLBAR.y - 3)), { ...APPROVED.up });
  assert.deepEqual(bbox(arrowLines(2, KEYWORD_SCROLLBAR.x + 2, KEYWORD_SCROLLBAR.y + 15 + KEYWORD_SCROLLBAR.length)), { ...APPROVED.down });
  // The track starts at drawScrollBar's x+1,y+7 and is 3 wide, 42 high.
  assert.deepEqual({ x: KEYWORD_SCROLLBAR.x + 1, y: KEYWORD_SCROLLBAR.y + 7, w: 3, h: KEYWORD_SCROLLBAR.length },
    { ...APPROVED.track });
});

test('every painted down-arrow pixel turns to the next page', () => {
  for (let y = APPROVED.down.y; y < APPROVED.down.y + APPROVED.down.h; y++) {
    for (let x = APPROVED.down.x; x < APPROVED.down.x + APPROVED.down.w; x++) {
      const { context, menu } = fixture(0);
      const hit = keywordTouch(menu, x, y, context);
      assert.equal(hit.state.page, 1, `painted down-arrow pixel (${x},${y}) pages down`);
      assert.equal(hit.state.selectedIndex, 25);
      assert.equal(hit.effect, null);
    }
  }
});

test('every painted up-arrow pixel turns back a page', () => {
  for (let y = APPROVED.up.y; y < APPROVED.up.y + APPROVED.up.h; y++) {
    for (let x = APPROVED.up.x; x < APPROVED.up.x + APPROVED.up.w; x++) {
      const { context, menu } = fixture(1);
      const hit = keywordTouch(menu, x, y, context);
      assert.equal(hit.state.page, 0, `painted up-arrow pixel (${x},${y}) pages up`);
      assert.equal(hit.state.selectedIndex, 0);
      assert.equal(hit.effect, null);
    }
  }
});

test('every painted track pixel pages by its native half', () => {
  for (let y = APPROVED.track.y; y < APPROVED.track.y + APPROVED.track.h; y++) {
    for (let x = APPROVED.track.x; x < APPROVED.track.x + APPROVED.track.w; x++) {
      const dir = y < SPLIT_Y ? -1 : 1;
      const { context, menu } = fixture(dir < 0 ? 1 : 0);
      const hit = keywordTouch(menu, x, y, context);
      assert.equal(hit.state.page, dir < 0 ? 0 : 1, `track pixel (${x},${y}) pages ${dir < 0 ? 'up' : 'down'}`);
      assert.equal(hit.state.selectedIndex, dir < 0 ? 0 : 25);
    }
  }
});

test('page moves clamp at both ends and keep the relative cell', () => {
  const { context, menu } = fixture(0);
  // Both ends: the up arrow (175,135,5,7) and the upper track half
  // (176,145,3,42, split at y159) are no-ops on the first page.
  assert.equal(keywordTouch(menu, 177, 138, context).state, menu, 'up arrow on the first page is inert');
  assert.equal(keywordTouch(menu, 177, 150, context).state, menu, 'upper track on the first page is inert');
  const page1 = keywordTouch(menu, 177, 195, context).state;
  assert.equal(page1.page, 1);
  // The down arrow (175,191,5,7) and the lower track half are no-ops on the
  // last page too, even though the short page holds only 5 items.
  assert.equal(keywordTouch(page1, 177, 195, context).state, page1, 'down arrow on the last page is inert');
  assert.equal(keywordTouch(page1, 177, 170, context).state, page1, 'lower track on the last page is inert');

  // Relative cell through an arrow: with a full second page (43 enabled ids)
  // select cell 7 on page 0, page down -> 25 + 7 = 32, page up -> 7 again.
  const all = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) all.push(id);
  const allStates = new Array(80).fill(0);
  for (const id of all) allStates[id] = 3;
  const allContext = { keywordStates: allStates, catalogs, packId: 1 };
  const full = createKeywordMenu({ keywordStates: allStates, catalogs, category: 1, focus: 'grid', selectedIndex: 0 });
  assert.equal(full.pageCount, 2);
  const cell7 = keywordTouch(full, 66 + 22 * 2 + 1, 138 + 20 + 1, allContext).state;
  assert.equal(cell7.selectedIndex, 7);
  assert.equal(cell7.page, 0);
  const arrowDown = keywordTouch(cell7, 177, 195, allContext).state;
  assert.equal(arrowDown.selectedIndex, 32);
  assert.equal(arrowDown.page, 1);
  const arrowUp = keywordTouch(arrowDown, 177, 138, allContext).state;
  assert.equal(arrowUp.selectedIndex, 7);
  assert.equal(arrowUp.page, 0);

  // Relative cell through the track: the lower half pages down, the upper
  // half pages back, keeping the same page-local cell.
  const trackDown = keywordTouch(cell7, 177, 170, allContext).state;
  assert.equal(trackDown.selectedIndex, 32);
  assert.equal(trackDown.page, 1);
  const trackUp = keywordTouch(trackDown, 177, 150, allContext).state;
  assert.equal(trackUp.selectedIndex, 7);
  assert.equal(trackUp.page, 0);
});

test('blank pixels around the painted bar and the old 35px halves stay inert', () => {
  const { context, menu } = fixture(0);
  const blanks = [
    [199, 190], [190, 160], [165, 128], [200, 218], // old invented halves
    [174, 135], [180, 135], [177, 134], [177, 142], // around the up arrow
    [175, 160], [179, 160], [176, 144], [176, 187], // around the track
    [174, 194], [180, 194], [177, 190], [177, 198], // around the down arrow
  ];
  for (const [x, y] of blanks) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state, menu, `blank pixel (${x},${y}) is inert`);
    assert.equal(hit.effect, null);
  }
  // The same pixels are inert for packs 2-6 too.
  for (const [x, y] of blanks) {
    const hit = keywordTouch(menu, x, y, { ...context, packId: 2 });
    assert.equal(hit.state, menu, `pack 2 blank pixel (${x},${y}) is inert`);
  }
});

test('packs 2-6 keep the painted keyword bar inert', () => {
  const { context, menu } = fixture(0);
  for (const rect of [APPROVED.up, APPROVED.track, APPROVED.down]) {
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const hit = keywordTouch(menu, x, y, { ...context, packId: 2 });
        assert.equal(hit.state, menu, `pack 2 bar pixel (${x},${y}) is inert`);
        assert.equal(hit.effect, null);
      }
    }
  }
});

test('grid pixels keep priority over the painted bar column', () => {
  const { context, menu } = fixture(0);
  // Cell 4 spans x154..165; the painted bar starts at x175, so no grid pixel
  // is taken by the bar and the native 12x14 cells keep their selection.
  const hit = keywordTouch(menu, 165, 138, context);
  assert.equal(hit.state.selectedIndex, 4, 'x165,y138 stays with keyword cell 4');
  assert.equal(hit.state.page, 0);
  for (let cell = 0; cell < 5; cell++) {
    const zone = keywordCellZone(cell);
    const probe = keywordTouch(menu, zone.x, zone.y, context);
    assert.equal(probe.state.selectedIndex, cell, `native grid cell ${cell} still selects`);
  }
});

test('the plan and the mount declare only the painted bar rectangles', () => {
  const { context, menu, keywordStates } = fixture(0);
  const plan = keywordMenuPlan(menu, context);
  const zones = plan.ops.filter((op) => op.op === 'touch-zone' && op.action.startsWith('page-'));
  assert.deepEqual(zones.map((z) => [z.action, z.x, z.y, z.w, z.h]), [
    ['page-up', 175, 135, 5, 7],
    ['page-track', 176, 145, 3, 42],
    ['page-down', 175, 191, 5, 7],
  ]);
  const pack2 = keywordMenuPlan(menu, { ...context, packId: 2 });
  assert.equal(pack2.ops.filter((op) => op.op === 'touch-zone' && op.action.startsWith('page-')).length, 0);
  assert.ok(pack2.ops.some((op) => op.op === 'scrollbar-display-only'));

  const fired = [];
  const { doc, layer } = menuDocument();
  mountKeywordMenu(doc, layer, menu, {
    packId: 1,
    keywordStates,
    pointForEvent: (event) => event?.point ?? null,
    onTouch: (x, y) => fired.push({ x, y }),
  }, null);
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && (node.attrs['data-action'] === 'keyword-page-up'
      || node.attrs['data-action'] === 'keyword-page-track'
      || node.attrs['data-action'] === 'keyword-page-down')) buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  const projected = (value, base) => Math.round((parseFloat(value) / 100) * base * 1e6) / 1e6;
  const rectOf = (b) => ({
    x: projected(b.style.left, 240),
    y: projected(b.style.top, 400),
    w: projected(b.style.width, 240),
    h: projected(b.style.height, 400),
  });
  const byAction = new Map(buttons.map((b) => [b.attrs['data-action'], b]));
  assert.deepEqual(rectOf(byAction.get('keyword-page-up')), { ...APPROVED.up });
  assert.deepEqual(rectOf(byAction.get('keyword-page-track')), { ...APPROVED.track });
  assert.deepEqual(rectOf(byAction.get('keyword-page-down')), { ...APPROVED.down });

  // The mounted track routes the pressed point, so both halves page the way
  // the canvas hit test does.
  byAction.get('keyword-page-track').fire('click', { detail: 0, point: { x: 177, y: 150 } });
  assert.deepEqual(fired.at(-1), { x: 177, y: 150 });
  assert.equal(keywordTouch(menu, fired.at(-1).x, fired.at(-1).y, context).state.page, 0);
  byAction.get('keyword-page-track').fire('click', { detail: 0, point: { x: 177, y: 170 } });
  assert.deepEqual(fired.at(-1), { x: 177, y: 170 });
  assert.equal(keywordTouch(menu, fired.at(-1).x, fired.at(-1).y, context).state.page, 1);
  byAction.get('keyword-page-down').fire('click', { detail: 0 });
  assert.deepEqual(fired.at(-1), { x: 177, y: 194 });
  assert.equal(keywordTouch(menu, fired.at(-1).x, fired.at(-1).y, context).state.page, 1);
});

test('full 240x400 sweep: only the painted bar pixels differ from the native page', () => {
  const { context, menu, keywordStates } = fixture(0);
  // Pixels of other already-approved Pack-1 corrections are covered by their
  // own tests: the painted category arrows (B211), the category icon strip
  // whose Pack-1 branch defers the rebuild (S05-T04 family), and the badge /
  // cursor-mark ring outside the native cell (B212/B219).
  const exempt = [...KEYWORD_CATEGORY_ARROW_ZONES];
  for (let i = 0; i < 3; i++) exempt.push({ x: 98 + 20 * i, y: 116, w: 13, h: 13 });
  for (let cell = 0; cell < 25; cell++) {
    const zone = keywordCellTouchZone(menu, cell, keywordStates);
    const native = keywordCellZone(cell);
    if (zone.x < native.x) exempt.push({ x: zone.x, y: zone.y, w: native.x - zone.x, h: zone.h });
    if (zone.x + zone.w > native.x + native.w) {
      exempt.push({ x: native.x + native.w, y: zone.y, w: zone.x + zone.w - (native.x + native.w), h: zone.h });
    }
    if (zone.y < native.y) exempt.push({ x: zone.x, y: zone.y, w: zone.w, h: native.y - zone.y });
    if (zone.y + zone.h > native.y + native.h) {
      exempt.push({ x: zone.x, y: native.y + native.h, w: zone.w, h: zone.y + zone.h - (native.y + native.h) });
    }
  }
  const isExempt = (x, y) => exempt.some((r) => inside(x, y, r));
  const view = (result) => ({
    page: result.state.page,
    selectedIndex: result.state.selectedIndex,
    focus: result.state.focus,
    effect: result.effect?.type ?? null,
    id: result.effect?.id ?? null,
  });
  let paged = 0;
  let compared = 0;
  let exempted = 0;
  for (let y = 0; y < 400; y++) {
    for (let x = 0; x < 240; x++) {
      const dir = approvedDirection(x, y);
      if (dir !== 0) {
        paged++;
        const expectedPage = Math.min(menu.pageCount - 1, Math.max(0, menu.page + dir));
        const hit = keywordTouch(menu, x, y, context);
        assert.equal(hit.state.page, expectedPage, `bar pixel (${x},${y}) pages ${dir < 0 ? 'up' : 'down'}`);
        if (expectedPage !== menu.page) {
          assert.equal(hit.state.selectedIndex, expectedPage * 25, `bar pixel (${x},${y}) keeps the relative cell`);
        }
        continue;
      }
      if (isExempt(x, y)) {
        exempted++;
        continue;
      }
      compared++;
      const actual = keywordTouch(menu, x, y, context);
      const native = keywordTouch(menu, x, y, { ...context, packId: 2 });
      assert.deepEqual(view(actual), view(native), `pixel (${x},${y}) matches the native page`);
    }
  }
  // 35 up + 126 track + 35 down painted pixels; every other pixel was either
  // compared with the native branch or is one of the other approved Pack-1
  // corrections listed above.
  assert.equal(paged, 5 * 7 + 3 * 42 + 5 * 7);
  assert.equal(compared + paged + exempted, 240 * 400);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b215-b221-character-row-art.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b215-b221-character-row-art", async () => {
/**
 * Approved ROP1-B215 (S05-T08) and ROP1-B221 (S05-V01): the character row
 * target is the composite drawn row.
 *
 * CharMenu_OnMsgOpen 0x2f96c sets Menu_setTouchZone(_charMenu, 92, 11, 21);
 * CharMenu_checkTouchPoint 0x2f654 tests rows at (68, 120+21r). The drawing:
 * CharMenu_drawChar 0x2f6f4..0x2f704 paints the p/RMGC sex symbol 5x9 at
 * (108,rowY+5) anchor 0x24 -> x103..107 y rowY-4..rowY+4;
 * CharMenu_drawBg 0x2f8b0..0x2f8c8 paints the selected p/RMGM[3] 36x6
 * underline at (86,rowY+10) anchor 0x11 -> x68..103 y rowY+10..rowY+15;
 * ItemData_DrawText puts names at x68 and the job label at x128, whose
 * four-syllable jobs ink to x170. The approved Pack-1 port unions the row
 * with those drawn parts (x68..170, rowY-4..rowY+15) and keeps the row test
 * ahead of the scrollbar halves; packs 2-6 keep the native 92x11 row.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8',
)));
const rows = buildCharacterRows(new Array(25).fill(1), catalogs);

function list(selectedIndex = 0) {
  return createCharacterList({ rows, selectedIndex });
}

function activated(hit, rowIndex) {
  if (hit.effect?.type === 'open-character-detail') return true;
  return hit.state.selectedIndex === rowIndex && hit.state !== undefined;
}

test('the Pack-1 row is the union of the native row and the drawn parts', () => {
  for (let r = 0; r < 5; r++) {
    const zone = characterRowZone(r, 400, 1);
    assert.deepEqual({ ...zone }, { x: 68, y: 116 + 21 * r, w: 103, h: 20 }, `row ${r}`);
    const native = characterRowZone(r, 400, null);
    assert.deepEqual({ ...native }, { x: 68, y: 120 + 21 * r, w: 92, h: 11 });
  }
});

test('every pixel of the composite character row activates that row', () => {
  for (let r = 0; r < 5; r++) {
    const state = list(0);
    const zone = characterRowZone(r, 400, 1);
    for (let y = zone.y; y < zone.y + zone.h; y++) {
      for (let x = zone.x; x < zone.x + zone.w; x++) {
        const hit = characterListTouch(state, x, y, { packId: 1 });
        assert.ok(activated(hit, r), `row ${r} pixel (${x},${y}) activates row ${r}`);
      }
    }
    // Every native 92x11 pixel still activates the same row.
    const native = characterRowZone(r, 400, null);
    for (const [x, y] of [[native.x, native.y], [native.x + native.w - 1, native.y],
      [native.x, native.y + native.h - 1], [native.x + native.w - 1, native.y + native.h - 1]]) {
      assert.ok(activated(characterListTouch(state, x, y, { packId: 1 }), r),
        `native row ${r} pixel (${x},${y}) still activates`);
    }
    // The four-syllable job ink's last column is live (V01).
    assert.ok(activated(characterListTouch(state, 170, 120 + 21 * r + 4, { packId: 1 }), r),
      `job label ink x170 on row ${r} activates the row`);
    // The sex symbol top and underline bottom are live (T08).
    assert.ok(activated(characterListTouch(state, 105, 120 + 21 * r - 4, { packId: 1 }), r),
      `sex symbol top row on row ${r} activates the row`);
    assert.ok(activated(characterListTouch(state, 86, 120 + 21 * r + 15, { packId: 1 }), r),
      `selected underline bottom on row ${r} activates the row`);
  }
});

test('row pixels beat the scrollbar halves; x171+ keeps the native scrollbar', () => {
  // Row 1 covers x68..170, y137..156; the up half starts at x165.
  assert.equal(characterListTouch(list(0), 170, 137, { packId: 1 }).state.selectedIndex, 1);
  assert.equal(characterListTouch(list(0), 171, 137, { packId: 1 }).state.selectedIndex, 24,
    'x171 is outside the widened row and stays with the upper scrollbar half');
  assert.equal(characterListTouch(list(0), 165, 156, { packId: 1 }).state.selectedIndex, 1,
    'the widened row keeps x165..170 on its last row');
  // Row 4 covers y200..219; the lower half starts at y161.
  assert.equal(characterListTouch(list(0), 170, 219, { packId: 1 }).state.selectedIndex, 4);
  assert.equal(characterListTouch(list(0), 171, 219, { packId: 1 }).state.selectedIndex, 1,
    'x171 on row 4 is the lower scrollbar half');
  assert.equal(characterListTouch(list(0), 160, 219, { packId: 1 }).state.selectedIndex, 4);
  assert.equal(characterListTouch(list(0), 67, 219, { packId: 1 }).state.selectedIndex, 0,
    'x67 stays outside the row');
  assert.equal(characterListTouch(list(0), 160, 220, { packId: 1 }).state.selectedIndex, 0,
    'one row past the row union is inert (page has no next row there)');
});

test('packs 2-6 keep the native 92x11 row and its old scrollbar behavior', () => {
  assert.deepEqual({ ...characterVisibleRows(list(), 2)[0].zone }, { x: 68, y: 120, w: 92, h: 11 });
  for (const [x, y] of [[105, 116], [86, 135], [160, 124]]) {
    const state = list(0);
    const hit = characterListTouch(state, x, y, { packId: 2 });
    assert.equal(hit.state, state, `pack 2 pixel (${x},${y}) stays inert`);
    assert.equal(hit.effect, null);
  }
  assert.equal(characterListTouch(list(0), 170, 124, { packId: 2 }).state.selectedIndex, 24,
    'pack 2 x170,y124 stays in the native scrollbar half');
  assert.equal(characterListTouch(list(0), 165, 124, { packId: 2 }).state.selectedIndex, 24,
    'pack 2 x165 stays in the upper scrollbar half');
});

test('the plan and the mount declare the same composite row geometry', () => {
  const state = list(0);
  const plan = characterListPlan(state, undefined, undefined, { packId: 1 });
  const zones = plan.ops.filter((op) => op.op === 'touch-zone' && op.row !== undefined);
  assert.deepEqual(zones.map((z) => [z.x, z.y, z.w, z.h]), [
    [68, 116, 103, 20], [68, 137, 103, 20], [68, 158, 103, 20], [68, 179, 103, 20], [68, 200, 103, 20],
  ]);
  const { doc, layer } = menuDocument();
  mountCharacterList(doc, layer, state, { packId: 1 }, null);
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && node.attrs['data-row'] !== undefined) buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  assert.equal(buttons.length, 5);
  const first = buttons.find((b) => b.attrs['data-row'] === '0');
  assert.equal(first.style.top, `${(116 / 400) * 100}%`);
  assert.equal(first.style.height, `${(20 / 400) * 100}%`);
  assert.equal(first.style.width, `${(103 / 240) * 100}%`);
});

test('the transfer chooser uses the same composite geometry (Pack 1)', () => {
  for (let r = 0; r < 5; r++) {
    assert.deepEqual({ ...transferRowZone(r, 1) }, { x: 68, y: 116 + 21 * r, w: 103, h: 20 });
    assert.equal(transferRowAt(116 + 21 * r, 1), r);
    assert.equal(transferRowAt(135 + 21 * r, 1), r);
    assert.equal(transferRowAt(136 + 21 * r, 1), -1);
  }
  assert.deepEqual({ ...transferRowZone(0, null) }, { x: 68, y: 120, w: 92, h: 11 });
  assert.equal(transferRowAt(130, null), 0);
  assert.equal(transferRowAt(131, null), -1);
  // The mounted transfer rows match.
  const host = {
    getSnapshot: () => ({ inventory: [13] }),
    getCatalogs: () => null,
    getTransferRecipients: () => Array.from({ length: 7 }, (_, i) => ({ row: i, profile: i, name: `n${i}` })),
    transferDraft: () => ({ slot: 0 }),
  };
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  const { doc, layer } = menuDocument();
  mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    isTransfer: () => true,
    listSlots: () => [],
    listRecipients: () => host.getTransferRecipients(),
    transferDisabled: () => false,
    onTransferRow: () => {},
    onCancel: () => {},
    onTab: () => {},
    onConfirm: () => {},
  });
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && node.attrs['data-menu-action'] === 'transfer-row') buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  assert.equal(buttons.length, 5);
  assert.equal(buttons[0].style.top, `${(116 / 400) * 100}%`);
  assert.equal(buttons[0].style.height, `${(20 / 400) * 100}%`);
  assert.equal(buttons[0].style.width, `${(103 / 240) * 100}%`);
  assert.equal(CHAR_SCROLLBAR.x, 175);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b216-overview-content-art.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b216-overview-content-art", async () => {
/**
 * Approved ROP1-B216 (S05-T09): the notebook overview confirm target follows
 * the drawn preview of the visible tab.
 *
 * GMenuFrame_checkPointGameMenuNote 0x3a914 tests (67, 120, 130, 130) after
 * the tab list misses. GMenuFrame_Render 0x3b4fc..0x3b528 paints the previews:
 * ItemMenu_drawBg 0x4afb0..0x4b004 places 19x19 bag boxes from (63,124)
 * (p/RMGM[4]); CharMenu_drawChar 0x2f6f4..0x2f704 places the first 5x9 sex
 * symbol at (103,116) (p/RMGC); KeywordMenu_drawTab 0x4c1fc paints 12x11
 * category icons at (98+20i,116) and KeywordMenu_drawBg places 10x12 base
 * icons at (66+22c,138+20r) with the 17x7 NEW badge at cellX-2 (x64). The
 * approved Pack-1 port unions the note target with those drawn edges per
 * visible tab; other tabs and packs 2-6 keep the native rectangle.
 */

const { inOverviewContent, overviewContentRect, NATIVE_MENU } = nativeMenu;

function pixels(x, y, w, h, step = 1) {
  const out = [];
  for (let py = y; py < y + h; py += step) for (let px = x; px < x + w; px += step) out.push([px, py]);
  return out;
}

test('the Pack-1 preview targets are the minimal drawn-edge unions', () => {
  assert.deepEqual({ ...overviewContentRect(0) }, { x: 63, y: 120, w: 134, h: 130 });
  assert.deepEqual({ ...overviewContentRect(1) }, { x: 67, y: 116, w: 130, h: 134 });
  assert.deepEqual({ ...overviewContentRect(2) }, { x: 64, y: 116, w: 133, h: 134 });
  assert.deepEqual({ ...overviewContentRect(3) }, { x: 67, y: 120, w: 130, h: 130 });
  assert.deepEqual({ ...overviewContentRect(4) }, { x: 67, y: 120, w: 130, h: 130 });
  assert.deepEqual({ ...overviewContentRect(null) }, { x: 67, y: 120, w: 130, h: 130 });
  // Right/bottom of the native target are preserved.
  for (const tab of [0, 1, 2]) {
    const r = overviewContentRect(tab);
    assert.equal(r.x + r.w, 197, `tab ${tab} right`);
    assert.equal(r.y + r.h, 250, `tab ${tab} bottom`);
  }
});

test('the bag preview left column opens the item tab', () => {
  // ItemMenu_drawBg boxes: p/RMGM[4] 19x19 at (63+22c, 124+22r), anchor 9.
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      const x = 63 + 22 * c;
      const y = 124 + 22 * r;
      for (const [px, py] of pixels(x, y, 19, 19)) {
        assert.equal(inOverviewContent(px, py, 0), true, `bag box ${r},${c} painted pixel (${px},${py}) confirms`);
      }
    }
  }
  // The four columns the native x67 target missed.
  for (const [px, py] of [[63, 130], [64, 130], [65, 130], [66, 130]]) {
    assert.equal(inOverviewContent(px, py, 0), true, `first bag column pixel (${px},${py}) confirms`);
  }
  assert.equal(inOverviewContent(62, 130, 0), false, 'x62 stays outside');
  assert.equal(inOverviewContent(197, 130, 0), false, 'x197 stays outside');
});

test('the character preview top rows open the character tab', () => {
  // CharMenu_drawChar sex p/RMGC 5x9 at x103..107, y116+21r..124+21r.
  for (let r = 0; r < 5; r++) {
    for (const [px, py] of pixels(103, 116 + 21 * r, 5, 9)) {
      assert.equal(inOverviewContent(px, py, 1), true, `sex symbol row ${r} painted pixel (${px},${py}) confirms`);
    }
  }
  // The four rows the native y120 target missed.
  for (const [px, py] of [[105, 116], [105, 117], [105, 118], [105, 119]]) {
    assert.equal(inOverviewContent(px, py, 1), true, `first sex row pixel (${px},${py}) confirms`);
  }
  assert.equal(inOverviewContent(105, 115, 1), false, 'y115 stays outside');
  assert.equal(inOverviewContent(105, 250, 1), false, 'y250 stays outside');
});

test('the keyword preview icons open the keyword tab', () => {
  // Category icons p/RMKW 12x11 at (98+20i,116), anchor 9.
  for (let i = 0; i < 3; i++) {
    for (const [px, py] of pixels(98 + 20 * i, 116, 12, 11)) {
      assert.equal(inOverviewContent(px, py, 2), true, `category icon ${i} painted pixel (${px},${py}) confirms`);
    }
  }
  // Base icons p/RMKW 10x12 at (66+22c, 138+20r); first column x66 and the
  // NEW badge left columns x64..65 are the drawn edge the native target missed.
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      for (const [px, py] of pixels(66 + 22 * c, 138 + 20 * r, 10, 12)) {
        assert.equal(inOverviewContent(px, py, 2), true, `base icon ${r},${c} painted pixel (${px},${py}) confirms`);
      }
    }
  }
  for (const [px, py] of [[64, 146], [65, 146], [66, 146], [66, 140]]) {
    assert.equal(inOverviewContent(px, py, 2), true, `keyword first-column pixel (${px},${py}) confirms`);
  }
  assert.equal(inOverviewContent(63, 146, 2), false, 'x63 stays outside');
});

test('the native rectangle is never shrunk and packs 2-6 keep it', () => {
  for (const tab of [0, 1, 2]) {
    for (const [px, py] of [[67, 120], [196, 249], [67, 249], [196, 120], [120, 180]]) {
      assert.equal(inOverviewContent(px, py, tab), true, `tab ${tab} native pixel (${px},${py}) still confirms`);
    }
  }
  // Packs 2-6 call without the tab and keep the APK's single rectangle.
  assert.equal(inOverviewContent(63, 130), false);
  assert.equal(inOverviewContent(105, 116), false);
  assert.equal(inOverviewContent(64, 146), false);
  assert.deepEqual({ ...NATIVE_MENU.overviewContent }, { x: 67, y: 120, w: 130, h: 130 });
});

test('the mounted overview-confirm button uses the visible tab geometry', () => {
  for (const tab of [0, 1, 2]) {
    const host = {
      getSnapshot: () => ({ inventory: [] }),
      getCatalogs: () => null,
      getTransferRecipients: () => [],
      transferDraft: () => null,
    };
    const menu = nativeMenu.createNativeMenu(host);
    menu.open(tab);
    assert.equal(menu.snapshot().tab, tab);
    const { doc, layer } = menuDocument();
    nativeMenu.mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [] }, null, {
      isTransfer: () => false,
      listSlots: () => [],
      listRecipients: () => [],
      transferDisabled: () => false,
      onTab: () => {},
      onConfirm: () => {},
      onCancel: () => {},
    });
    const buttons = [];
    const walk = (node) => {
      if (node?.tagName === 'BUTTON' && node.attrs['data-menu-action'] === 'overview-confirm') buttons.push(node);
      for (const child of node?.children ?? []) walk(child);
    };
    walk(layer);
    assert.equal(buttons.length, 1);
    const rect = overviewContentRect(tab);
    assert.equal(buttons[0].style.left, `${(rect.x / 240) * 100}%`, `tab ${tab} left`);
    assert.equal(buttons[0].style.top, `${(rect.y / 400) * 100}%`, `tab ${tab} top`);
    assert.equal(buttons[0].style.width, `${(rect.w / 240) * 100}%`, `tab ${tab} width`);
    assert.equal(buttons[0].style.height, `${(rect.h / 400) * 100}%`, `tab ${tab} height`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b217-popup-underline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b217-popup-underline", async () => {
      const NATIVE_MENU = __imp_0_NATIVE_MENU;
/**
 * Approved ROP1-B217 (S05-T10): the item action button owns its painted
 * selected underline.
 *
 * ItemPopupList_checkTouchPoint 0x4b93c tests 26x11 at (85+44c,185+19r)
 * inclusive. drawItemPopupList 0x4bc40..0x4bc5c draws the selected
 * p/RMGM[3] 36x6 underline at (98+44c,196+19r) anchor 0x11, i.e. x
 * 80+44c..115+44c and y 196+19r..201+19r, five columns left, four right and
 * six rows below the label target. The approved Pack-1 popup target is the
 * union of the label and the underline (36x17); packs 2-6 keep the native
 * 26x11 label.
 */

function popupHost() {
  return {
    getSnapshot: () => ({ inventory: [13] }),
    getCatalogs: () => null,
    getTransferRecipients: () => [],
    transferDraft: () => null,
  };
}

function openPopup() {
  const menu = createNativeMenu(popupHost());
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  assert.equal(menu.snapshot().popupOpen, true);
  return menu;
}

test('the Pack-1 action targets are the label/underline union', () => {
  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    assert.deepEqual({ ...NATIVE_MENU.popupLabels[i].rect },
      { x: 80 + 44 * col, y: 185 + 19 * row, w: 36, h: 17 });
    assert.deepEqual({ ...NATIVE_MENU.popupLabels[i].nativeRect },
      { x: 85 + 44 * col, y: 185 + 19 * row, w: 26, h: 11 });
  }
});

test('every painted pixel of the selected underline confirms its action', () => {
  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    // p/RMGM[3] 36x6 at (98+44c,196+19r) anchor 0x11.
    const x0 = 98 + 44 * col - 18;
    const y0 = 196 + 19 * row;
    assert.deepEqual([x0, y0], [80 + 44 * col, 196 + 19 * row]);
    for (let y = y0; y < y0 + 6; y++) {
      for (let x = x0; x < x0 + 36; x++) {
        assert.equal(popupAt(x, y, 1), i, `action ${i} painted underline pixel (${x},${y}) hits`);
      }
    }
    // Every native 26x11 pixel still hits the same action.
    const native = NATIVE_MENU.popupLabels[i].nativeRect;
    for (const [x, y] of [[native.x, native.y], [native.x + native.w - 1, native.y],
      [native.x, native.y + native.h - 1], [native.x + native.w - 1, native.y + native.h - 1]]) {
      assert.equal(popupAt(x, y, 1), i, `native action ${i} pixel (${x},${y}) still hits`);
    }
    // The union corners are live; one row/column past is not.
    assert.equal(popupAt(80 + 44 * col, 185 + 19 * row, 1), i);
    assert.equal(popupAt(115 + 44 * col, 201 + 19 * row, 1), i);
    assert.equal(popupAt(79 + 44 * col, 185 + 19 * row, 1), -1);
    assert.equal(popupAt(116 + 44 * col, 201 + 19 * row, 1), -1);
  }
  // The four unions never overlap each other.
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const a = NATIVE_MENU.popupLabels[i].rect;
      const b = NATIVE_MENU.popupLabels[j].rect;
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.equal(overlap, false, `actions ${i} and ${j} stay disjoint`);
    }
  }
});

test('packs 2-6 keep the native label rectangle', () => {
  for (let i = 0; i < 4; i++) {
    const native = NATIVE_MENU.popupLabels[i].nativeRect;
    assert.equal(popupAt(native.x + native.w - 1, native.y + native.h - 1), i);
    assert.equal(popupAt(native.x + native.w - 1, native.y + native.h), -1);
    // The underline columns are inert for packs 2-6.
    assert.equal(popupAt(80 + 44 * (i % 2), 198 + 19 * Math.floor(i / 2)), -1);
  }
});

test('the mounted Pack-1 action buttons use the same union', () => {
  const menu = openPopup();
  const { doc, layer } = menuDocument();
  mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    isTransfer: () => false,
    listSlots: () => [{ slot: 0, type: 13, name: '핀' }],
    listRecipients: () => [],
    transferDisabled: () => false,
    onSlot: () => {},
    onPopup: () => {},
    onCancel: () => {},
    onTab: () => {},
    onConfirm: () => {},
  });
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && node.attrs['data-menu-action'] === 'popup') buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  assert.equal(buttons.length, 4);
  for (const button of buttons) {
    const i = Number(button.attrs['data-index']);
    const rect = NATIVE_MENU.popupLabels[i].rect;
    assert.equal(button.style.left, `${(rect.x / 240) * 100}%`, `action ${i} left`);
    assert.equal(button.style.top, `${(rect.y / 400) * 100}%`, `action ${i} top`);
    assert.equal(button.style.width, `${(rect.w / 240) * 100}%`, `action ${i} width`);
    assert.equal(button.style.height, `${(rect.h / 400) * 100}%`, `action ${i} height`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b218-continue-underline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b218-continue-underline", async () => {
/**
 * Approved ROP1-B218 (S05-T11): the continue row owns its painted underline
 * and the second-cycle label ink.
 *
 * NewGameSub_checkTouchPoint 0x597d0 uses MainFrame_checkPointSelectList(95,
 * 233, 50, 15, 19, 2); the single row at 0x59890 uses the same rectangle.
 * NewGameSub_Render paints the selected p/RMGM[3] 36x6 underline at
 * (120, 250+19*sel) anchor 0x11 (0x59aa8..0x59acc) and at (120, 249)
 * (0x59cdc..0x59cf8), and the second-cycle label "2회차 재도전" inks
 * x85..152 (HF_DrawTextAnchorH2 0x48570). The approved Pack-1 port unions
 * the selected row with its underline, widens the second-cycle row to the
 * label ink and tests the selected row first.
 */

const PREVIEW = { mapTitle: 'room', playtime: '', route: 0 };

function continueConfirm(endings) {
  const c = createNativeTitleMenu({
    createdAt: 0, now: () => 60000, hasCheckpoint: true, checkpointPreview: PREVIEW, endings,
  });
  c.skipTitleGate();
  for (const key of ['ok', 'ok', 'ok']) c.pressKey(key);
  assert.equal(c.state.view, 'confirm');
  assert.equal(c.state.confirm.kind, 'continue');
  return c;
}

const SINGLE = continueConfirm([]);
const DUAL = continueConfirm([1]);

test('the corrected continue rectangles are the underline/label union', () => {
  assert.deepEqual(continueTouchRects(SINGLE.state.confirm).map((e) => [e.index, ...e.rect]),
    [[0, 95, 233, 50, 22]]);
  assert.deepEqual(continueTouchRects(DUAL.state.confirm).map((e) => [e.index, ...e.rect]),
    [[0, 95, 233, 50, 23], [1, 85, 252, 68, 15]]);
  const second = continueConfirm([1]);
  second.pressKey('down');
  assert.equal(second.state.confirm.sel, 1);
  assert.deepEqual(continueTouchRects(second.state.confirm).map((e) => [e.index, ...e.rect]),
    [[1, 85, 252, 68, 23], [0, 95, 233, 50, 15]]);
});

test('every painted pixel of the single selected underline confirms', () => {
  const rect = continueTouchRects(SINGLE.state.confirm)[0].rect;
  for (let y = rect[1]; y < rect[1] + rect[3]; y++) {
    for (let x = rect[0]; x < rect[0] + rect[2]; x++) {
      const c = continueConfirm([]);
      const hit = c.touch(x, y);
      assert.equal(hit.intent?.type, 'start-continue',
        `single continue union pixel (${x},${y}) confirms`);
    }
  }
  // The painted 36x6 underline itself (0x59cf8: x102..137, y249..254).
  for (let y = 249; y <= 254; y++) {
    for (let x = 102; x <= 137; x++) {
      const c = continueConfirm([]);
      assert.equal(c.touch(x, y).intent?.type, 'start-continue',
        `painted single underline pixel (${x},${y}) confirms`);
    }
  }
});

test('every painted pixel of the selected dual row confirms its own action', () => {
  for (let y = 233; y <= 255; y++) {
    for (let x = 95; x <= 144; x++) {
      const c = continueConfirm([1]);
      assert.equal(c.touch(x, y).intent?.type, 'start-continue',
        `dual row 0 union pixel (${x},${y}) confirms row 0`);
    }
  }
  // Row 1 selected: the label ink x85..152 y256..265 and underline x102..137
  // y269..274 are both inside the 68x23 union.
  for (let y = 252; y <= 274; y++) {
    for (let x = 85; x <= 152; x++) {
      const c = continueConfirm([1]);
      c.pressKey('down');
      assert.equal(c.touch(x, y).intent?.type, 'start-newcycle',
        `dual row 1 union pixel (${x},${y}) confirms row 1`);
    }
  }
});

test('the selected row wins where the underline overlaps the other native row', () => {
  // y252..255 is both row 0's underline tail and row 1's native top.
  const first = continueConfirm([1]);
  assert.equal(first.touch(120, 252).intent?.type, 'start-continue');
  const second = continueConfirm([1]);
  second.pressKey('down');
  assert.equal(second.touch(120, 252).intent?.type, 'start-newcycle');
});

test('an unselected row keeps its native zone and selects on first touch', () => {
  const c = continueConfirm([1]);
  // Row 0 selected; row 1's native corners outside row 0's union select row 1.
  for (const [x, y] of [[85, 252], [152, 252], [85, 266], [152, 266]]) {
    const probe = continueConfirm([1]);
    const hit = probe.touch(x, y);
    assert.equal(hit.changed, true, `unselected row 1 corner (${x},${y}) selects`);
    assert.equal(probe.state.confirm.sel, 1);
  }
  const other = continueConfirm([1]);
  other.pressKey('down');
  for (const [x, y] of [[95, 233], [144, 233], [95, 247], [144, 247]]) {
    const probe = continueConfirm([1]);
    probe.pressKey('down');
    const hit = probe.touch(x, y);
    assert.equal(hit.changed, true, `unselected row 0 corner (${x},${y}) selects`);
    assert.equal(probe.state.confirm.sel, 0);
  }
  assert.equal(c.state.confirm.sel, 0);
});

test('the mounted continue controls expose the same union', () => {
  const single = describeControls(SINGLE.state).filter((c) => c.id.startsWith('continue-'));
  assert.deepEqual(single.map((c) => [c.id, ...c.rect]), [['continue-0', 95, 233, 50, 22]]);
  const dual = describeControls(DUAL.state).filter((c) => c.id.startsWith('continue-'));
  assert.deepEqual(dual.map((c) => [c.id, ...c.rect]),
    [['continue-0', 95, 233, 50, 23], ['continue-1', 85, 252, 68, 15]]);
  const second = continueConfirm([1]);
  second.pressKey('down');
  const picked = describeControls(second.state).filter((c) => c.id.startsWith('continue-'));
  assert.deepEqual(picked.map((c) => [c.id, ...c.rect]),
    [['continue-0', 95, 233, 50, 15], ['continue-1', 85, 252, 68, 23]]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b220-options-row-underline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b220-options-row-underline", async () => {
/**
 * Approved ROP1-B220 (S05-T13): the option row includes the complete painted
 * selected underline.
 *
 * OptionMenu_checkTouchPoint 0x5a854..0x5a87c tests (labelX, rowY-2, 110, 15)
 * while OptionMenu_drawBg 0x5aeb0..0x5aecc draws the selected p/RMGM[3] 36x6
 * underline at (labelX+20, rowY+10) anchor 0x11, i.e. x labelX+2..labelX+37,
 * y rowY+10..rowY+15. The approved Pack-1 port extends the row to
 * (labelX, rowY-2, 110, 18) so the underline's last rows respond; the native
 * 15-row area and the 110px width are unchanged.
 */

function state(phase) {
  return createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase, selectedRow: 0 });
}

test('the approved row covers the complete selected underline in both phases', () => {
  for (const phase of ['ingame', 'nogame']) {
    const g = optionGeometryOf(phase);
    for (let row = 0; row < 5; row++) {
      const zone = optionRowZone(phase, row, 240, 400, 1);
      assert.equal(zone.x, g.labelX);
      assert.equal(zone.w, 110, 'the native 110px width is kept');
      assert.equal(zone.y, g.baseY - 2 + 24 * row, 'the native top is kept');
      assert.equal(zone.y + zone.h - 1, optionRowY(phase, row) + 15, 'the union reaches the underline bottom');
      // Every painted underline pixel cycles the selected row.
      for (let y = optionRowY(phase, row) + 10; y <= optionRowY(phase, row) + 15; y++) {
        for (let x = g.labelX + 2; x <= g.labelX + 37; x++) {
          const menu = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase, selectedRow: row });
          const hit = optionsTouch(menu, x, y, { packId: 1 });
          assert.equal(hit.effect?.type, 'options-apply',
            `${phase} row ${row} painted underline pixel (${x},${y}) activates the row`);
        }
      }
      // Every previously accepted native pixel still activates.
      const base = { x: g.labelX, y: g.baseY - 2 + 24 * row, w: 110, h: 15 };
      for (const [x, y] of [[base.x, base.y], [base.x + base.w - 1, base.y],
        [base.x, base.y + base.h - 1], [base.x + base.w - 1, base.y + base.h - 1]]) {
        const menu = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase, selectedRow: row });
        assert.equal(optionsTouch(menu, x, y, { packId: 1 }).effect?.type, 'options-apply',
          `${phase} row ${row} native pixel (${x},${y}) still activates`);
      }
      // One row below the union stays inert.
      const menu = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase, selectedRow: row });
      assert.equal(optionsTouch(menu, g.labelX + 1, zone.y + zone.h, { packId: 1 }).effect, null,
        `${phase} row ${row} row below the underline is inert`);
    }
  }
});

test('a non-selected row keeps selecting instead of cycling', () => {
  const menu = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 0 });
  const zone = optionRowZone('ingame', 3, 240, 400, 1);
  const hit = optionsTouch(menu, zone.x + 20, zone.y + zone.h - 1, { packId: 1 });
  assert.equal(hit.state.selectedRow, 3);
  assert.equal(hit.effect, null);
});

test('the mounted option rows use the same 18-row union', () => {
  for (const phase of ['ingame', 'nogame']) {
    const { doc, layer } = menuDocument();
    mountOptionsMenu(doc, layer, state(phase), { packId: 1 }, null);
    const buttons = [];
    const walk = (node) => {
      if (node?.tagName === 'BUTTON' && node.attrs['data-action'] === 'option-select') buttons.push(node);
      if (node?.tagName === 'BUTTON' && node.attrs['data-action'] === 'option-cycle') buttons.push(node);
      for (const child of node?.children ?? []) walk(child);
    };
    walk(layer);
    assert.equal(buttons.length, 5);
    for (const button of buttons) {
      const row = Number(button.attrs['data-row']);
      const zone = optionRowZone(phase, row, 240, 400, 1);
      assert.equal(button.style.top, `${(zone.y / 400) * 100}%`);
      assert.equal(button.style.height, `${(zone.h / 400) * 100}%`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-continue-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-continue-frame", async () => {
      const settle = __imp_1_settle;
const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const fingerprint = fingerprintOf(manifestJson);
const imageDimensions = {};
for (const record of manifestJson.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifestJson.images.find(item => item.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
imageDimensions[23] = { ...imageDimensions[18] };
const profile = { version: 1, options: [0, 1, 1, 4, 1], endings: [2, 128, 192] };
const characterData = { profileOfRow: () => 1, profileName: () => 'fixture profile' };
function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`fixture halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('fixture: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`fixture: unexpected ${snap.wait}`);
    } else session.tick();
  }
}
function fixture(pack = 1) {
  let finish;
  const paint = new Promise(resolve => { finish = resolve; });
  const notices = [];
  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: key => { data.delete(key); },
  };
  const original = new GameSession({ mapsJson, spritesJson, imageDimensions, profile, characterData });
  original.startNewGame();
  driveIdle(original);
  saveGame(storage, 'manual:0', original, { fingerprint, timerRemainingMs: 0, playtimeMs: 30, mapTitle: 'fixture title' });
  const c = createRop1HostContext( {
    GAME_PACK: { id: pack }, screen: 'game', quickSaveOwnsInput: () => false,
    nativeMenu: { isOpen: () => false }, profile,
    storage, mapsJsonRaw: mapsJson, spritesJsonRaw: spritesJson,
    imageDimensions, characterData, nativeUseDataForSession: () => [],
    fingerprint, request: 1, retainedNativePlaytimePaused: false,
    session: { gamePack: { id: pack }, snapshot: () => ({ wait: null, error: null, queue: [] }) },
    gate: { issue: () => 1, current: () => 1, isCurrent: () => true },
    swapSession(next) { next.gamePack = { ...next.gamePack, id: pack }; c.session = next; }, gameStep: () => paint,
    notify: s => notices.push(s), timerRun: {}, timerExpired: false,
    // Approved ROP1-B70 (S18-08): the pack-1 playtime anchor samples gameTouchClock.
    gameTouchClock: () => 1000,
    playtimeMs: 0, lastPlaytimeTick: 1000, retainedNativePlaytimeAnchor: 0,
  });
  return { c, paint, finish, notices };
}

// LoadFrame_Process 0x4d85c/0x4d73c/0x4d750 initializes the saved room;
// timerCB 0x56898..0x568d0 completes that Render before rearming MyTimer.
test('S21-01: Continue returns its whole first room Render transaction', async () => {
  const h = fixture();
  const pending = h.c.loadFromSlot('manual:0', { deferLoader: true });
  assert.equal(pending, h.paint);
  // S15-V01 (round 28): LoadFrame_Process 0x4d774 loader 6 emits no message
  // on a successful Continue, so the status line is left unchanged.
  assert.equal(h.notices.length, 0, 'no status notice on Continue');
  let complete = false;
  pending.then(() => { complete = true; });
  await settle(); assert.equal(complete, false);
  h.finish('painted'); await settle(); assert.equal(complete, true);
});

test('packs2-6 retain their synchronous load return', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack);
    assert.equal(h.c.loadFromSlot('manual:0', { deferLoader: true }), undefined);
    assert.equal(h.notices.length, 1);
    h.finish();
  }
});

// MyTimer_setTimerAfterPaint 0x567dc..0x567ec clamps to 30ms;
// kernel timerLoop 0x6913c..0x69224 requires strictly now+10>deadline.
test('S21-01: frame delivery unlocks only after Render and the after-paint reservation', async () => {
  let wall = 1000, finish;
  const delivered = [];
  const busy = createBusyFrame();
  const c = createRop1HostContext( {
    GAME_PACK: { id: 1 }, screen: 'title', gameTickMs: 55,
    lastTick: 945, gameFrame: 10, titleFrame: 0, titleMount: null,
    request: 1, titleMenu: null, rankingOverlay: null, TITLE_CADENCE_MS: 55,
    appHidden: false, pack1FrameDelivery: busy,
    requestAnimationFrame() {}, gameTouchClock: () => wall,
    Date: { now: () => wall },
    processNativeTitleContinue: () => false, processNativeTitleDismiss() {},
    drawTitle: () => new Promise(resolve => { finish = resolve; }), reportError(error) { throw error; },
  });
  // Frame-loop lane resolves boot singletons runtime-first; mirror the
  // fixture delivery there so the real loop queues on this busy frame.
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.pack1FrameDelivery = busy; } catch { /* frozen bucket */ }
  }
  c.frameLoop.nativeTimer = { period: 55, deadline: 1000, busy: false, epoch: 0 };
  c.frameLoop(wall);
  busy.input('key', () => delivered.push([wall, c.frameLoop.nativeTimer.deadline]));
  assert.equal(busy.busy, true); assert.deepEqual(delivered, []);
  wall = 1080; finish('painted'); await settle();
  assert.equal(busy.busy, false); assert.equal(c.frameLoop.nativeTimer.busy, false);
  assert.deepEqual(delivered, [[1080, 1110]]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-event-hide-gas.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-event-hide-gas", async () => {
// Approved ROP1-B108 (S21-01, round 9): Hide/Show in an EventMgr frame pauses
// a running gas timer and resumes it only when this Hide paused it.
//
// Native ground truth (libroomofprey1.arm32):
// - EventMgr_setParam1 (0x38734, jump table 0x387ac -> 0x38860) dispatches
//   opcode 22 to GameFrame_TimerOn (0x3d144 at 0x3887c) with minutes * 0xea60.
// - GameFrame_TimerOn (0x3d144) stores limit [T+8], samples MC_knlCurrentTime
//   into [T+0x10] (0x3d15c), and calls GameFrame_TimerPause(0) (0x3d168),
//   leaving the countdown running through subsequent EventMgr dialogue frames.
// - EventMgr_OnMsgEvent (0x377f0 -> MainFrame_ElementAt 0x4da70 at 0x37840)
//   installs Hide = MainFrame_HideNotifySM (0x4e230) and Show =
//   MainFrame_ShowNotifySM (0x4e228), omitting GameFrame_TimerPause(1)
//   (called only in GameFrame_HideNotify 0x3d768 -> 0x3d780), so hidden wall
//   time elapsed in GameFrame_drawTimer (0x3d240, unpaused branch 0x3d650..
//   0x3d6a0, expiry tail 0x3d620).
// - Approved ROP1-B108 pauses a running EventMgr gas timer on Hide (after
//   PlaytimePause 0x3d774) and resumes it on Show (after PlaytimePause 0x3d758
//   and before MyTimer_setTimer 0x4e264) only when this Hide paused it.


const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const imageDimensions = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i, { w: 275, h: 206 }]));

function advanceUntilIdleOrTimer(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 300) {
    if (session.effects.some(e => e.type === 'timer')) return 'timer';
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  return session.wait;
}

function tickUntilDialogue(session) {
  let guard = 0;
  while (session.wait !== 'dialogue' && (session.wait !== null || session.funcQueue.length > 0) && guard++ < 50) {
    session.tick();
    if (session.wait !== 'loader' && session.wait !== 'dialogue') session.didRender();
  }
  return session.wait;
}

function makeShippedMap17Host({ packId = 1 } = {}) {
  let now = 1000;
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(17);
  advanceUntilIdleOrTimer(session);
  session.drainEffects();

  const c = createRop1HostContext( {
    GAME_PACK: { id: packId },
    screen: 'game',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    lastTick: 1000,
    gameTickMs: 55,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    timerExpired: false,
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    frameLoop: Object.assign(() => {}, { nativeTimer: { period: 55, deadline: 1055, busy: false, epoch: 0 } }),
    gate: { issue: () => c.request, current: () => c.request, isCurrent: t => t === c.request },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isRoomIdle: snap => snap?.wait === null,
    finishEntryBgm() {},
    playEffectSound() {},
    notify() {},
    syncPlacedBank() {},
    ensureTrack() {},
    trackKeyFor() { return null; },
    syncChrome() {},
  });
  // Production delivers a queued Show on the next onDrawFrame retry
  // (frameLoop); these host tests drive Hide/Show without frames, so
  // drive that same retry boundary right after the real Show queues.
  const realOnAppVisible = c.api.onAppVisible;
  c.onAppVisible = (...args) => {
    const result = realOnAppVisible(...args);
    for (const bucket of [c.runtime, c.ports]) {
      try { bucket?.pack1FrameDelivery?.retry(); } catch { /* frozen bucket */ }
    }
    return result;
  };

  return {
    c,
    session,
    at(ms) { now = ms; },
  };
}

test('Approved ROP1-B108/ROP1-B267 (S21-01/S18-02): shipped map 17 opcode-22 dialogue Hide/Show keeps the B267 paused gas', () => {
  const h = makeShippedMap17Host();
  const { c, session } = h;

  // Ordinary shipped map 17 play: inspect 5, inspect 5, inspect 2 reaches
  // chunk 14 opcode 22 (10-minute gas timer) followed by dialogue 43/44.
  for (const eventId of [5, 5]) {
    session.inspect(eventId);
    assert.equal(advanceUntilIdleOrTimer(session), null);
    session.drainEffects();
  }
  session.inspect(2);
  assert.equal(advanceUntilIdleOrTimer(session), 'timer');
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.dialogue?.textId, 43);

  c.lastSnap = session.snapshot();
  c.processEffects(session.drainEffects(), c.request, session);
  // Approved ROP1-B267: armed paused while the instruction dialogue owns the frame.
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.minutes, 10);
  assert.equal(c.timerRemainingMs(), 600000);

  // 2 s visible reading in dialogue 43, then background the app for 10 full minutes.
  // The B267 pause predates Hide, so Hide/Show leave the paused clock untouched.
  h.at(3000);
  c.onAppHidden();
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.bankedElapsedMs, 0);
  assert.equal(c.timerRemainingMs(), 600000);
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 2000);

  // 600 s hidden: the paused clock does not elapse.
  h.at(603000);
  assert.equal(c.timerRemainingMs(), 600000, 'hidden time does not elapse on the EventMgr gas clock');

  c.onAppVisible();
  assert.equal(c.timerRun.running, false, 'Show does not unpause a clock paused before Hide');
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.retainedNativePlaytimeAnchor, 603000);

  // Finish dialogues 43 and 44 (1 s visible) and paint the returned room.
  h.at(604000);
  assert.equal(advanceUntilIdleOrTimer(session), null);
  session.drainEffects();
  c.lastSnap = session.snapshot();
  assert.equal(c.isRoomIdle(c.lastSnap), true);

  const rem = c.timerRemainingMs();
  assert.equal(rem, 600000);
  const receipt = {
    session,
    request: c.request,
    timer: c.timerRun,
    mapId: 17,
    remainingMs: rem,
    expiryRemainingMs: rem,
    consumed: false,
  };
  assert.equal(c.finishNativeRoomTimerPaint(receipt), false, 'first returned room paint does not expire');
  assert.equal(getSwitchEvent(session.game, 110), 0);
});

test('Approved ROP1-B108 (S21-01): already-paused hotspot dialogue gas stays paused across EventMgr Hide/Show', () => {
  const h = makeShippedMap17Host();
  const { c, session } = h;

  c.startTimer(5, c.request);
  h.at(4000);
  // Cursor_doingOkKey 0x30a44 pauses gas before dispatching a room inspection dialogue.
  c.pauseTimer({ preserveKeys: true });
  const pausedIdentity = c.timerRun;
  assert.equal(pausedIdentity.running, false);
  assert.equal(c.timerRemainingMs(), 297000);

  session.inspect(5);
  assert.equal(tickUntilDialogue(session), 'dialogue');
  c.lastSnap = session.snapshot();

  h.at(6000);
  c.onAppHidden();
  assert.equal(c.timerRun, pausedIdentity, 'Hide leaves an already-paused EventMgr gas timer untouched');
  assert.equal(c.timerRun.running, false);

  h.at(26000);
  c.onAppVisible();
  assert.equal(c.timerRun, pausedIdentity, 'Show does not unpause a gas timer that was already paused before Hide');
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRemainingMs(), 297000);
});

test('Approved ROP1-B108 (S21-01): terminal owners keep their gas clock policy and non-pack1 keeps pauseTimer/resumeTimer', () => {
  for (const terminalWait of ['gameover', 'credits']) {
    const h = makeShippedMap17Host();
    const { c, session } = h;
    c.startTimer(5, c.request);
    session.wait = terminalWait;
    c.lastSnap = session.snapshot();

    h.at(5000);
    c.onAppHidden();
    assert.equal(c.timerRun.running, true, `${terminalWait} Hide leaves gas untouched`);
    h.at(15000);
    c.onAppVisible();
    assert.equal(c.timerRun.running, true);
    assert.equal(c.timerRun.endsAt, 301000, `${terminalWait} anchor is unchanged`);
  }

  for (const packId of [2, 3, 4, 5, 6]) {
    const h = makeShippedMap17Host({ packId });
    const { c, session } = h;
    c.startTimer(5, c.request);
    session.inspect(5);
    assert.equal(tickUntilDialogue(session), 'dialogue');
    h.at(5000);
    c.pauseTimerForAppHide();
    assert.equal(c.timerRun.running, false, `pack ${packId} uses shared pauseTimer()`);
    h.at(15000);
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun.running, true, `pack ${packId} uses shared resumeTimer()`);
    assert.equal(c.timerRun.endsAt, 15000 + 296000);
  }
});

test('S21-01: LoadFrame MainFrame_Null Hide/Show keeps an inherited running gas timer running and expires at next room paint', () => {
  // LoadFrame_SetElementFunc (0x4d4ec -> MainFrame_ElementAt 0x4da70 at 0x4d528)
  // loads GOT slot 0x148 = MainFrame_Null (0x4d974) for both Show ([sp+4] at
  // 0x4d520) and Hide ([sp] at 0x4d524). LoadFrame must not be classified as
  // EventMgr under Approved ROP1-B108: limit 300000 anchored at 1000, Hide at
  // 3000 and Show at 303000 stays running while hidden and expires at the next
  // GameFrame_drawTimer (0x3d240) room paint.
  const h = makeShippedMap17Host();
  const { c, session } = h;

  session.game.timer = { minutes: 5, running: true };
  c.processEffects([{ type: 'timer', running: true, minutes: 5 }], c.request, session);
  const initialTimer = c.timerRun;
  assert.equal(initialTimer.running, true);
  assert.equal(initialTimer.remainingMs, 300000);
  assert.equal(initialTimer.endsAt, 301000);

  session.pendingLoader = { kind: 7, reason: 'event-map', originMapId: 17, targetMapId: 17 };
  session.wait = 'loader';
  c.lastSnap = session.snapshot();

  h.at(3000);
  c.onAppHidden();
  assert.equal(c.timerRun.running, true, 'LoadFrame Null Hide keeps gas timer running');
  assert.equal(c.timerRun, initialTimer);
  assert.equal(c.pendingAppTimerResume?.pausedGas, false);

  h.at(303000);
  c.onAppVisible();
  assert.equal(c.timerRun.running, true, 'LoadFrame Null Show preserves running gas timer');
  assert.equal(c.timerRun, initialTimer);
  assert.equal(c.timerRun.endsAt, 301000);
  assert.equal(c.timerRemainingMs(), 0);
  assert.equal(c.timerRemainingMs(true), -2000);

  // Complete LoadFrame into the room and deliver the first room paint.
  session.tick();
  assert.equal(advanceUntilIdleOrTimer(session), null);
  session.drainEffects();
  c.lastSnap = session.snapshot();
  assert.equal(c.isRoomIdle(c.lastSnap), true);

  const receipt = {
    session,
    request: c.request,
    timer: c.timerRun,
    mapId: 17,
    remainingMs: c.timerRemainingMs(),
    expiryRemainingMs: c.timerRemainingMs(true),
    consumed: false,
  };
  assert.equal(c.finishNativeRoomTimerPaint(receipt), true, 'next room paint expires overdue LoadFrame gas timer');
  assert.equal(getSwitchEvent(session.game, 110), 1);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.minutes, 0);
});

test('S21-01: LoadFrame gas boundary (299999 survives, 300000 expires) and isolated loader/pendingLoader guards', () => {
  for (const [showAt, shouldExpire] of [[300999, false], [301000, true]]) {
    const h = makeShippedMap17Host();
    const { c, session } = h;
    session.game.timer = { minutes: 5, running: true };
    c.processEffects([{ type: 'timer', running: true, minutes: 5 }], c.request, session);
    session.pendingLoader = { kind: 7, reason: 'event-map', originMapId: 17, targetMapId: 17 };
    session.wait = 'loader';
    c.lastSnap = session.snapshot();

    h.at(3000);
    c.onAppHidden();
    assert.equal(c.timerRun.running, true);
    h.at(showAt);
    c.onAppVisible();
    assert.equal(c.timerRun.running, true);

    session.tick();
    assert.equal(advanceUntilIdleOrTimer(session), null);
    session.drainEffects();
    c.lastSnap = session.snapshot();

    const receipt = {
      session,
      request: c.request,
      timer: c.timerRun,
      mapId: 17,
      remainingMs: c.timerRemainingMs(),
      expiryRemainingMs: c.timerRemainingMs(true),
      consumed: false,
    };
    assert.equal(c.finishNativeRoomTimerPaint(receipt), shouldExpire, `showAt=${showAt}`);
    assert.equal(getSwitchEvent(session.game, 110), shouldExpire ? 1 : 0, `switch 110 at showAt=${showAt}`);
  }

  // Isolated pendingLoader without wait='loader' and wait='loader' without pendingLoader also stay native Null.
  for (const mode of ['pendingLoader-only', 'wait-loader-only']) {
    const h = makeShippedMap17Host();
    const { c, session } = h;
    c.startTimer(5, c.request);
    if (mode === 'pendingLoader-only') {
      session.pendingLoader = { kind: 7, reason: 'event-map', originMapId: 17, targetMapId: 17 };
      session.wait = 'dialogue';
    } else {
      session.snapshot = () => ({ wait: 'loader', pendingLoader: null, mapId: 17 });
    }
    h.at(3000);
    c.pauseTimerForAppHide();
    assert.equal(c.timerRun.running, true, `${mode}: Hide keeps gas running`);
    h.at(303000);
    c.resumeTimerAfterAppShow();
    assert.equal(c.timerRun.running, true, `${mode}: Show keeps original gas anchor`);
    assert.equal(c.timerRun.endsAt, 301000, `${mode}: endsAt preserved`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-frame-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-frame-audio", async () => {
// CheckPlayBGM 0x5cabc -> CheckAndPlayBGM 0x5ca6c..88 can reload a
// reserved missing clip (LoadBGMSound 0x5c950 create / 0x5c98c read).
// timerCB 0x568c8 finishes that work before AfterPaint samples at 0x56780.
for (const bgmMs of [7, 25]) {
  test(`S21-V01: room transition charges ${bgmMs}ms of successful clip creation at its frame tail`, async () => {
    const h = audioFrameHost({ owner: 'room', phase: 'released', period: 50, paintMs: 10, bgmMs });
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');
    const paint = h.c.gameStep;
    h.c.gameStep = token => {
      // The real room first-Process call reserves the retained selection;
      // the ordinary global tail, not the test, then reloads the player.
      h.c.serviceNativeMapBgm(token, true);
      assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'requested');
      assert.deepEqual(h.calls, []);
      return paint(token);
    };
    await h.frame();
    assert.deepEqual(h.calls, ['Render', 'load']);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
    const native = nativeS18R3('audio_frame', 50, 10, bgmMs);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, native.deadline);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, bgmMs === 7 ? 1050 : 1065);
    assert.deepEqual(h.time.reads.slice(-2), [1010 + bgmMs, 1010 + bgmMs]);
  });
}

test('S21-V01: disabled BGM keeps the ordinary room completion budget', async () => {
  const h = audioFrameHost({ owner: 'room', phase: 'requested', period: 50, paintMs: 10, bgmMs: 7 });
  h.c.bgmEnabled = false;
  await h.frame();
  assert.deepEqual(h.calls, ['Render']);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, nativeS18R3('audio_frame', 50, 10, 0).deadline);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-frame-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-frame-input", async () => {
class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [k, v] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(k)) Object.defineProperty(this, k, { value: v });
    }
  }
}
function surface(frame, target = null) {
  const owner = new EventTarget();
  owner.tagName = 'MAIN'; // Model an admitted bezel target without a DOM.
  owner.defaultView = { KeyboardEvent: InputEvent, PointerEvent: InputEvent };
  installBusyFrameInput({ owner, frame, isGuestKey: () => true, pointerTarget: () => target ?? owner });
  return owner;
}

// nativeLoop 0x65354..0x65374 and nativeKeyHandleEvent 0x653f8 share
// midas_mutex. GameFrame_KeyPressed 0x3dc84..0x3dc98 samples AFTER Render;
// Cursor_MoveAndCheck 0x31a44..0x31a80 retains step6 through500ms.
test('S21-03: actual host direction acceptance samples completion, never DOM ingress', () => {
  let wall = 1020;
  const input = new NativeCursorInput();
  const frame = createBusyFrame();
  const owner = surface(frame);
  const c = createRop1HostContext( {
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait: null, error: null, queue: [] }) },
    paused: false, halt: null, mg: null, pendingNativeMenuOpen: null,
    nativeMenu: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    isRoomIdle: () => true, currentNativeCursorOwner: () => ({ input }),
    Date: { now: () => wall },
    gameTouchClock: () => wall,
    performance: { now: () => wall },
  });
  owner.addEventListener('keydown', () => c.moveSessionCursor(1, 0, false, -4));
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight' }));
  assert.equal(input.key, null);
  wall = 1800; frame.finish(token);
  assert.equal(input.key.startedAt, 1800);
  assert.equal(input.directionKeys.directionMove(1840).step, 6);
});

// DEX queueKey201 0x3d1ee and queueTouch202 0x3d21c enqueue individual
// callbacks. A down/up before the next Process leaves no held guest key.
test('S21-03: keys and every pointer edge retain FIFO order and the new owner', () => {
  const frame = createBusyFrame(), delivered = [], target = new EventTarget();
  const owner = surface(frame, target);
  for (const type of ['keydown', 'keyup']) owner.addEventListener(type, e => delivered.push([type, e.key]));
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) target.addEventListener(type, e => delivered.push([type, e.clientX]));
  const token = frame.begin();
  for (const [type, init] of [['keydown', { key: 'Enter' }], ['pointerdown', { clientX: 12 }],
    ['pointermove', { clientX: 18 }], ['keyup', { key: 'Enter' }], ['pointerup', { clientX: 20 }]]) {
    owner.dispatchEvent(new InputEvent(type, init));
  }
  assert.deepEqual(delivered, []); frame.finish(token);
  assert.deepEqual(delivered, [['keydown', 'Enter'], ['pointerdown', 12], ['pointermove', 18], ['keyup', 'Enter'], ['pointerup', 20]]);
});

test('S21 shared delivery: queued OK stays a raw key after focus moves to a mini button', () => {
  const frame = createBusyFrame(), owner = surface(frame), actions = [];
  const c = createRop1HostContext( {
    document: { activeElement: { tagName: 'BUTTON' } },
  });
  owner.addEventListener('keydown', e => actions.push(c.keyActionFor(e)?.action));
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('keydown', { key: 'Enter', code: 'Enter' }));
  frame.finish(token);
  assert.deepEqual(actions, ['confirm']);
});

test('S21 shared delivery: queued pointer edges suppress their trailing compatibility click', () => {
  const frame = createBusyFrame(), owner = surface(frame), seen = [];
  owner.addEventListener('pointerdown', () => seen.push('down'));
  owner.addEventListener('click', () => seen.push('click'));
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown', { pointerId: 7 }));
  owner.dispatchEvent(new InputEvent('click', { pointerId: 7, detail: 1 }));
  frame.finish(token); assert.deepEqual(seen, ['down']);
});

// GameSurface.onTouchEvent (DEX 0x3c8c8..0x3c8d8) cancels the old
// gesture on CANCEL or a fresh DOWN. A browser click debt follows that lifetime.
for (const end of ['pointercancel', 'fresh-down']) {
  test(`S21-03: ${end} expires the prior gesture's compatibility click suppression`, () => {
    const frame = createBusyFrame(), owner = surface(frame), clicks = [];
    owner.addEventListener('click', () => clicks.push('click'));
    const token = frame.begin();
    owner.dispatchEvent(new InputEvent('pointerdown', { pointerId: 7, button: 0 }));
    if (end === 'pointercancel') {
      owner.dispatchEvent(new InputEvent('pointercancel', { pointerId: 7 }));
    }
    frame.finish(token);
    if (end === 'fresh-down') {
      owner.dispatchEvent(new InputEvent('pointerdown', { pointerId: 7, button: 0 }));
    }
    owner.dispatchEvent(new InputEvent('click', { pointerId: 7, detail: 1 }));
    assert.deepEqual(clicks, ['click']);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-frame-lifecycle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-frame-lifecycle", async () => {
function fixture() {
  let wall = 1000;
  const listeners = [], effects = [], frame = createBusyFrame();
  // Model the real createAudioOwner settlement: hold-pause makes the
  // delivered snapshot silent, so delivered HideNotify never double-pauses.
  let audioPaused = false;
  const win = { addEventListener: (type, fn) => listeners.push([type, fn]), removeEventListener() {} };
  const doc = { hidden: false, defaultView: win,
    addEventListener: (type, fn) => listeners.push([type, fn]), removeEventListener() {} };
  const canvas = makeStubCanvas();
  canvas.ownerDocument = doc;
  const session = { gamePack: { id: 1 }, snapshot: () => ({ wait: null, error: null, queue: [] }) };
  const audioOwner = { snapshot: () => audioPaused ? { held: true, ok: false } : { ok: true },
    pauseBgm: () => { audioPaused = true; effects.push('audio-hide'); } };
  const c = createRop1HostContext( {
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1,
    gate: { issue: () => 1, current: () => 1, isCurrent: t => t === 1 },
    doc, canvas, runtime: { document: doc, window: win },
    document: doc, pack1FrameDelivery: frame, appHidden: false, paused: false,
    halt: null, mg: null, secondary: null, lastSnap: { wait: null, error: null, queue: [] },
    pendingAppTimerResume: null, pendingRoomTimerResume: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    nativeMenu: { isOpen: () => false, snapshot: () => null }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, isRoomIdle: snap => snap.wait === null,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000, playtimeMs: 0, lastTick: 1000, gameTickMs: 55,
    Date: { now: () => wall }, performance: { now: () => wall }, gameTouchClock: () => wall,
    timerRun: { minutes: 1, running: true, endsAt: 61000, remainingMs: 60000 },
    audioOwner,
    pack1HostBoundary: { flush: () => effects.push('touch-up') },
    isOptionsAudioHeld: () => false, desiredTrackKey: () => 'bgm:0',
    ensureTrack: () => effects.push('audio-show'),
  });
  // Lanes resolve boot singletons runtime-first; mirror the fixture
  // handles there so the real lifecycle queues on this busy frame/owner.
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.pack1FrameDelivery = frame; } catch { /* frozen bucket */ }
    try { bucket.audioOwner = audioOwner; } catch { /* frozen bucket */ }
  }
  c.frameLoop.nativeTimer = { period: 55, deadline: 1055, epoch: 0 };
  return { c, frame, effects, time(value) { wall = value; },
    visibility(hidden) {
      doc.hidden = hidden;
      for (const [type, fn] of listeners) if (type === 'visibilitychange') fn();
      if (hidden) c.onAppHidden(); else c.onAppVisible();
    } };
}

// S21-02: GameFrame_HideNotify 0x3d768 runs SM_StopSound 0x3d76c before
// PlaytimePause(1) 0x3d774 / TimerPause(1) 0x3d780, so a busy Hide silences
// audio at the request (before the flush at delivery) and never pauses a
// second time.
test('S21-07: both actual hide callback families bank playtime and armed gas through completion', () => {
  const h = fixture(), token = h.frame.begin();
  h.time(1020); h.visibility(true);
  assert.equal(h.frame.pauseRequested, true);
  assert.equal(h.c.retainedNativePlaytimePaused, true, 'S21-02: playtime banked at Hide request');
  assert.equal(h.c.timerRun.running, false, 'S21-02: gas banked at Hide request'); assert.deepEqual(h.effects, ['audio-hide']);
  h.time(1080); h.frame.finish(token);
  assert.equal(h.c.playtimeMs, 20); assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.timerRun.bankedElapsedMs, 20); assert.equal(h.c.timerRun.remainingMs, 59980);
  assert.deepEqual(h.effects, ['audio-hide', 'touch-up']);
  h.time(2000); h.visibility(false);
  assert.equal(h.frame.guestPaused, true);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  h.frame.retry();
  assert.equal(h.frame.guestPaused, false);
  assert.equal(h.c.playtimeMs, 20); assert.equal(h.c.retainedNativePlaytimePaused, false);
  assert.equal(h.c.timerRun.endsAt, 61980); assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
});

// DEX pause198 0x3d1b4..0x3d1ca queues cancelActiveTouches before pause;
// lambda188 rejects requested-pause keys, lambda189 still delivers touches.
test('S21-07: queued key drops but prior touch reaches the owner before touch-UP and Hide', () => {
  const h = fixture(), token = h.frame.begin(), events = [];
  h.frame.input('key', () => events.push('key'));
  h.frame.input('touch', () => events.push('touch'));
  h.visibility(true); h.frame.input('touch', () => events.push('late-touch'));
  h.frame.finish(token);
  assert.deepEqual(events, ['touch']);
  // S21-02: audio is silenced at the Hide request, ahead of the touch-UP at finish.
  assert.deepEqual(h.effects, ['audio-hide', 'touch-up']);
});

test('S21-07: rapid Hide/Show drops queued paused input before the next GL Show', () => {
  const h = fixture(), token = h.frame.begin(), events = [];
  h.visibility(true); h.visibility(false);
  h.frame.input('key', () => events.push('key'));
  h.frame.input('touch', () => events.push('touch'));
  h.time(1080); h.frame.finish(token);
  assert.deepEqual(events, []);
  assert.deepEqual(h.effects, ['audio-hide', 'touch-up']);
  assert.equal(h.frame.guestPaused, true);
  h.frame.retry();
  assert.deepEqual(h.effects, ['audio-hide', 'touch-up', 'audio-show']);
  assert.equal(h.c.appHidden, false); assert.equal(h.frame.guestPaused, false);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1110);
});

// DEX resumeGuestOnGlThreadIfNeeded 0x3d264..0x3d2a4 returns on failed
// readiness without clearing guestResumeRequested; onDrawFrame 0x3cfac
// retries it before NativeBridge.frame (0x3cfb2).
test('S21-07: pending Show survives rejected retries and resumes once when ready', () => {
  let ready = true;
  const events = [], frame = createBusyFrame({ ready: () => ready });
  const token = frame.begin();
  frame.notify(true, () => events.push('hide'));
  frame.notify(false, () => events.push('show'));
  ready = false;
  frame.finish(token);
  frame.retry(); frame.retry();
  assert.deepEqual(events, ['hide']);
  assert.equal(frame.guestPaused, true);
  ready = true;
  frame.retry(); frame.retry();
  assert.deepEqual(events, ['hide', 'show']);
  assert.equal(frame.guestPaused, false);
});

// MainActivity$GameSurface.resumeGuestForActivity 0x3d224: sets guestResumeRequested=true
// and activityPauseRequested=false via requestRender, leaving guestPaused=true.
// lambda$queueKey$2 0x3cea8 and lambda$queueTouch$3 0x3cf18 reject inputs while guestPaused.
// resumeGuestOnGlThreadIfNeeded 0x3d254 clears guestPaused and calls resume only in onDrawFrame.
test('S21-R4-02: app resume is a pending request; guest stays paused and rejects input until onDraw retry', () => {
  const h = fixture(), events = [];
  h.visibility(true);
  assert.deepEqual(h.effects, ['touch-up', 'audio-hide']);
  assert.equal(h.frame.guestPaused, true);
  assert.equal(h.c.appHidden, true);

  // Return to app while idle (no frame in flight)
  h.time(1500);
  h.visibility(false);
  // Guest stays paused; ShowNotify has not rearmed timer or unpaused playtime
  assert.equal(h.frame.guestPaused, true);
  assert.equal(h.frame.pauseRequested, false);
  assert.equal(h.c.appHidden, true);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.deepEqual(h.effects, ['touch-up', 'audio-hide']);

  // Key and touch arriving ahead of onDrawFrame are dropped
  h.frame.input('key', () => events.push('key'));
  h.frame.input('touch', () => events.push('touch'));
  assert.deepEqual(events, []);

  // onDrawFrame boundary (retry) processes resume and unpauses guest
  h.frame.retry();
  assert.equal(h.frame.guestPaused, false);
  assert.equal(h.c.appHidden, false);
  assert.equal(h.c.retainedNativePlaytimePaused, false);
  assert.deepEqual(h.effects, ['touch-up', 'audio-hide', 'audio-show']);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1530);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-happy-loader.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-happy-loader", async () => {
      const settle = __imp_1_settle;
// Terminal compositor staging creates an offscreen canvas from the document.
globalThis.document = {
  createElement: () => {
    const canvas = makeStubCanvas({ width: 240, height: 400 });
    canvas.ctx.canvas = canvas;
    return canvas;
  },
};
const terminalImage = () => {
  const canvas = makeStubCanvas({ width: 8, height: 8 });
  canvas.ctx.canvas = canvas;
  return canvas;
};
function fixture({ pack = 1, kind = 1 } = {}) {
  const groups = [], errors = [], presents = [];
  let releaseArt;
  const artGate = new Promise(resolve => { releaseArt = resolve; });
  let hostNow = 782715;
  const snap = { mapId: 109, wait: 'gameover', pendingRequest: { type: 'gameover', id: kind } };
  const session = { gamePack: { id: pack }, hasPendingNativeWaitAck: () => false, snapshot: () => snap };
  const renderer = makeStubRenderer({
    loadImage: async () => { await artGate; return terminalImage(); },
    present: () => { presents.push({ frame: c.gameFrame, paintSerial: c.terminalGo?.paintSerial ?? 0 }); },
    invalidate: () => {},
  });
  renderer.ctx.canvas = { width: 240, height: 400 };
  const noop = () => {};
  const c = createRop1HostContext({
    GAME_PACK: { id: pack },
    session,
    request: 2,
    screen: 'game',
    lastSnap: snap,
    lastTick: hostNow,
    gameFrame: 16,
    gameTickMs: 55,
    Date: { now: () => hostNow },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: noop,
    gate: { issue: () => 2, isCurrent: (token) => token === 2 },
    gameTouchClock: () => hostNow,
    renderer,
    notify: (message) => errors.push(message),
    syncChrome: noop,
    childItems: (name) => {
      groups.push(name);
      return Array.from({ length: 32 }, (_, index) => ({ url: `${name}${index}`, format: 'png' }));
    },
  });
  const stubFrame = () => ({ directions: [{ parts: [] }, { parts: [] }, { parts: [] }, { parts: [] }] });
  c.state.assets.sprites = new Map([
    ['s/REC0', { parsed: { sequences: [{ frameCount: 1, frames: [stubFrame()] }] } }],
    ['s/REC1', { parsed: { sequences: [
      { frameCount: 1, frames: [stubFrame()] },
      { frameCount: 8, frames: Array.from({ length: 8 }, stubFrame) },
    ] } }],
  ]);
  const rawFrameLoop = c.frameLoop;
  c.frameLoop = (now) => {
    if (typeof now === 'number') hostNow = now;
    return rawFrameLoop(now);
  };
  Object.defineProperty(c.frameLoop, 'nativeTimer', {
    configurable: true,
    get: () => rawFrameLoop.nativeTimer,
    set: value => { rawFrameLoop.nativeTimer = value; },
  });
  const resolveAssets = () => { releaseArt(); return 1; };
  return {
    c, groups, errors, paints: presents,
    resolveAssets,
    dispose: () => disposeRop1HostContext(c),
  };
}

// EventMgr_tickEvent 0x395f4..0x39608 -> GameOver_OnMsgOpen 0x3ded0
// only reserves loader9. Its next Process 0x4d7f4..0x4d7f8 calls
// GameOver_load 0x3e694 -> Network_AfterHappyEnd 0x573e8, which banks
// playtime and converts to whole seconds at 0x57400..0x57414.
test('S21-02: happy-end reservation keeps time running until loader9 Process', async () => {
  const h = fixture({ kind: 2 }), c = h.c;
  let wall = 1000;
  const rankData = new Map();
  const rankWrites = [];
  globalThis.localStorage = {
    getItem: key => rankData.get(key) ?? null,
    setItem: (key, value) => { rankWrites.push(String(value)); rankData.set(key, String(value)); },
    removeItem: key => { rankData.delete(key); },
  };
  Object.assign(c, { lastTick: 1000, lastPlaytimeTick: 1000, playtimeMs: 2990,
    Date: { now: () => wall }, gameTouchClock: () => wall,
    performance: { now: () => wall },
    minimapController: { isOpen: () => false },
  });
  await c.renderGame(c.request, null, true);
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.deepEqual(rankWrites, []);
  h.resolveAssets(); await c.terminalGo.preflight;
  wall = 1055; c.frameLoop(wall);
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 3045);
  assert.equal(rankWrites.length, 1, 'happy clear persisted once at loader9 Process');
  assert.equal(loadRank(globalThis.localStorage).records[0], 3, '3045ms banks as a 3-second clear');
  wall = 1110; c.frameLoop(wall);
  assert.equal(c.playtimeMs, 3045);
  assert.equal(rankWrites.length, 1, 'no second happy-clear write');
});

// GameOver_load 0x3e694 pauses/ranks before its resource reads; the same
// loader9 callback then paints before timerCB 0x568d0 rearms the timer.
test('S21 shared frame: due loader9 retains resource preflight and its first Render', async () => {
  const h = fixture({ kind: 2 }), c = h.c;
  let wall = 1000;
  globalThis.localStorage = {
    getItem: () => null, setItem() {}, removeItem() {},
  };
  Object.assign(c, { lastTick: 1000, lastPlaytimeTick: 1000, playtimeMs: 2990,
    Date: { now: () => wall }, gameTouchClock: () => wall,
    performance: { now: () => wall },
    minimapController: { isOpen: () => false }, pack1FrameDelivery: createBusyFrame(),
  });
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.pack1FrameDelivery = c.pack1FrameDelivery; } catch { /* frozen bucket */ }
  }
  await c.renderGame(c.request, null, true);
  wall = 1055; c.frameLoop(wall);
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.frameLoop.nativeTimer.busy, true);
  assert.equal(c.pack1FrameDelivery.busy, true); assert.equal(h.paints.length, 0);
  wall = 1135; h.resolveAssets(); await settle();
  c.frameLoop(wall); await settle();
  assert.equal(h.paints.length, 1); assert.equal(c.frameLoop.nativeTimer.deadline, 1165);
  assert.equal(c.pack1FrameDelivery.busy, false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-mini-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-mini-audio", async () => {
// The boot lane installs a real audio owner into runtime/ports during
// stack install (before the helper's flat stub lands); lanes resolve
// runtime-first, so wrap that owner to also record stop/track calls.
function mirrorMiniAudio(h) {
  const real = h.c.runtime?.audioOwner ?? h.c.audioOwner;
  const wrapped = Object.create(real);
  const recordStop = () => { h.tracks.push('stop'); h.events.push('stop'); };
  wrapped.stopBgm = (...args) => { recordStop(); return real.stopBgm?.(...args); };
  // The lane releases the room clip through markRoomTransition when the
  // owner offers it (the real createAudioOwner does); that mount-entry
  // release is the same 'stop' the helper stub observed via stopBgm.
  wrapped.markRoomTransition = (...args) => { recordStop(); return real.markRoomTransition?.(...args); };
  for (const bucket of [h.c.runtime, h.c.ports]) {
    if (!bucket) continue;
    try { bucket.audioOwner = wrapped; } catch { /* frozen bucket */ }
  }
  return wrapped;
}
// MiniGame_LoadRes ID1 0x563e0 loops over six family sprites, then loads
// the collision sprite at0x56434. Only afterward0x56438..0x5643c loads BG03;
// Initialize0x56270 and PlayBg0x56278 precede the first MiniGame_Render.
test('S21-V01: dryer BG03 follows all successful art loads and precedes first paint', async t => {
  const h = await miniHost(t, 1);
  mirrorMiniAudio(h);
  const loading = h.c.mountMinigame(1);
  assert.equal(h.c.mg.controller.ready, false);
  assert.deepEqual(h.tracks, ['stop']);
  await h.release(); await loading;
  assert.deepEqual(h.tracks, ['stop', 'bgm:3']);
  assert.ok(h.events.indexOf('bgm:3') < h.events.indexOf('paint'));
});

test('S21-V01: BG02 follows the same native resource boundary for lock mini4', async t => {
  const h = await miniHost(t, 4);
  mirrorMiniAudio(h);
  const loading = h.c.mountMinigame(4);
  assert.deepEqual(h.tracks, ['stop']);
  await h.release(); await loading;
  assert.deepEqual(h.tracks, ['stop', 'bgm:2']);
});

test('S21-V01: a replaced mini cannot start music from its old successful loads', async t => {
  const h = await miniHost(t, 1);
  mirrorMiniAudio(h);
  const loading = h.c.mountMinigame(1);
  h.c.request = 2;
  await h.release(); await loading;
  assert.deepEqual(h.tracks, ['stop']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-mini-display-adapter.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-mini-display-adapter", async () => {
      const settle = __imp_1_settle;
// S22-01: commitPresentation (src/app.js 12644..12648) installs the
// pack-1 DEX display adapter on the canvas that presentMini moved into
// .frame-wrap. The host test extracts mountMinigame from src/app.js, so
// its module imports must be bound exactly as the browser module graph
// binds them; a missing attachRop1Display rejects firstPaint and skips
// the buffered timer-paint commit.
test('S21 host invokes the real display adapter on the mounted mini canvas', async t => {
  const h = await miniHost(t, 2);
  assert.equal(typeof attachRop1Display, 'function',
    'the host lane binds src/render/rop1-display.js attachRop1Display');
  // The modular minigames lane calls the real attachRop1Display directly;
  // observe its installation effect instead of an extracted binding.
  // Equip canvases created from here on with the .frame-wrap/.stage
  // ancestors and window the adapter requires to install its point seam.
  const stageEl = { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }) };
  const wrapEl = { style: {}, closest: sel => (sel === '.stage' ? stageEl : null) };
  const winStub = {
    addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1,
    getComputedStyle: () => ({ paddingLeft: '0px', paddingTop: '0px', paddingRight: '0px', paddingBottom: '0px' }),
    matchMedia: () => ({ addEventListener() {} }),
  };
  h.c.doc.defaultView = winStub;
  h.c.doc.documentElement = { dataset: {} };
  const loading = h.c.mountMinigame(2);
  // Equip the built frame canvas now (after the view's own build-time
  // attach attempt, before its first paint) so the commit-time adapter
  // call in commitPresentation installs its point seam on this canvas.
  const builtCanvas = h.c.mg.view.currentCanvas();
  builtCanvas.closest = sel => (sel === '.frame-wrap' ? wrapEl : null);
  builtCanvas.ownerDocument = h.c.doc;
  await h.release();
  await loading;
  await settle();
  assert.equal(h.c.mg.controller.ready, true);
  const canvas = h.c.mg.view.currentCanvas();
  assert.equal(typeof canvas.rop1DisplayPoint, 'function',
    'commitPresentation attaches the adapter once to the mounted canvas');
  assert.equal(canvas.style.width, '100%', 'adapter stretches the mounted canvas into the frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-mini-frame-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-mini-frame-timer", async () => {
      const settle = __imp_1_settle;
// MiniGame_LoadMiniGame 0x538d4 retains the selected period. Loader8
// 0x4d7ec and its first Render finish before timerCB 0x568d0 rearms.
// MyTimer_setTimerAfterPaint 0x567dc..0x567ec: max(30, period-elapsed).
// Kernel timerLoop 0x6913c..0x69224 admits strictly now+10>deadline.
test('S21-09: actual VM loader8, mounted mini and pump wait for first paint before rearming', async t => {
  const h = await miniLoaderPump(t), c = h.c;
  h.frame(1000);
  assert.equal(c.session.wait, 'minigame'); assert.equal(c.gameFrame, 2);
  assert.equal(c.mg.controller.ready, false);
  assert.equal(c.frameLoop.nativeTimer.busy, true);
  const phase = c.gameFrame;
  h.frame(1079); assert.equal(c.gameFrame, phase);
  h.time(1080); await h.release(); await settle();
  assert.equal(c.mg.controller.ready, true);
  assert.equal(c.frameLoop.nativeTimer.busy, false);
  assert.equal(c.frameLoop.nativeTimer.period, 55);
  assert.equal(c.frameLoop.nativeTimer.deadline, 1110);
  // S19-V01: MyTimer_setTimerAfterPaint 0x567dc..0x567e8 clamped delay to 30 (due = armNow 1080 + 30 = 1110).
  // Approved ROP1-B266 (S18-01, round 25): the work-80 true floor arms pace 1110, so due-10 (1100) and due-9 (1101) both wait and the pace boundary admits.
  assert.equal(c.frameLoop.nativeTimer.paceDeadline, 1110, 'ROP1-B266: the true floor carries the pace boundary');
  h.frame(1081); h.frame(1101); assert.equal(c.gameFrame, phase);
  h.frame(1110); assert.equal(c.gameFrame, phase + 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-mini-loading.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-mini-loading", async () => {
      const settle = __imp_1_settle;
class SyntheticPointerEvent extends Event {
  constructor(type, init = {}) {
    super(type, { bubbles: true, cancelable: true });
    this.pointerId = init.pointerId ?? 1;
    this.clientX = init.clientX ?? 0;
    this.clientY = init.clientY ?? 0;
    this.button = init.button ?? 0;
    this.buttons = init.buttons ?? (type === 'pointerup' ? 0 : 1);
    this.isPrimary = init.isPrimary ?? true;
    this.pointerType = 'touch';
  }
}

// LoadFrame_Process 0x4d7ec calls synchronous MiniGame_LoadRes; Finalize
// 0x4d69c installs the mini before this frame's Render. Queued OK enters
// MiniGame_KeyPressed 0x54020..0x5403c after that Render and KeyProc
// 0x542f0..0x543a4 closes the instructions on the following mini Render.
test('S21-06: successful mini loading retains the frame and admits a held OK after first paint', async t => {
  const h = await miniHost(t), frame = createBusyFrame(), token = frame.begin();
  const loading = h.c.mountMinigame(2), ctl = h.c.mg.controller;
  assert.equal(typeof loading?.then, 'function');
  loading.then(() => frame.finish(token));
  frame.input('key', () => ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' }));
  assert.equal(ctl.ready, false); assert.equal(frame.busy, true);
  await h.release(); await loading; await settle();
  assert.equal(ctl.ready, true); assert.equal(frame.busy, false);
  assert.equal(h.c.mg.session.snapshot().popup, 0, 'delivery is not an extra Render');
  ctl.step();
  assert.equal(h.c.mg.session.snapshot().popup, -1);
});

test('Approved ROP1-B45 (S14-05): a queued down then up does not drop the key before the first regular mini Render', async t => {
  const h = await miniHost(t), frame = createBusyFrame(), token = frame.begin();
  const loading = h.c.mountMinigame(2), ctl = h.c.mg.controller;
  loading.then(() => frame.finish(token));
  frame.input('key', () => ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' }));
  frame.input('key', () => ctl.routeKeyUp({ key: 'Enter', code: 'Enter' }));
  await h.release(); await loading; await settle(); ctl.step();
  assert.equal(h.c.mg.session.snapshot().popup, -1);
});

// DEX GameSurface.onTouchEvent 0x3c878 (activeTouches.put pc0xa1 before queueTouch pc0xa4)
// and onSizeChanged / cancelActiveTouches 0x3d070 / 0x3cad0 (queues UP20 behind DOWN19).
// Approved ROP1-B45 (S14-05): KeyReleased 0x53f5c used to clear that instruction
// tap. The queued UP still follows the DOWN, and the next Render acknowledges it.
test('S13-03: resizing during initial Dry load queues UP behind DOWN and the next Render acknowledges', async t => {
  const h = await miniHost(t, 1), frame = createBusyFrame(), token = frame.begin();
  const loading = h.c.mountMinigame(1), ctl = h.c.mg.controller;
  assert.equal(ctl.ready, false); assert.equal(frame.busy, true);
  loading.then(() => frame.finish(token));

  const gesture = createGestureGate();
  installBusyFrameInput({
    owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => h.c.mg?.view?.currentCanvas?.() ?? h.container, gesture,
  });
  const boundary = installHostGestureBoundary({
    owner: globalThis.document, gesture, frame, isLive: () => true,
    point: e => ({ x: e.clientX, y: e.clientY }),
    release: entry => {
      ctl.deliverTouchUp(entry.id);
    },
  });

  // Contact is captured and admitted through installBusyFrameInput during busy frame (0x3c878)
  const down = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151 });
  globalThis.document.dispatchEvent(down);
  assert.deepEqual(gesture.trackedIds, [1]);

  // Size change during load flushes gesture boundary (0x3d070 / 0x3cad0)
  boundary.flush();
  assert.deepEqual(gesture.trackedIds, []);

  // Complete art loading
  await h.release(); await loading; await settle();
  assert.equal(ctl.ready, true); assert.equal(frame.busy, false);

  // Delivery ran DOWN then UP in FIFO order. The UP does not acknowledge
  // by itself, and it does not drop the unconsumed instruction key.
  const delivered = h.c.mg.session.snapshot();
  assert.equal(delivered.popup, 0);
  assert.equal(delivered.holding, null);
  assert.notEqual(ctl._pendingNativeKey, null);
  assert.equal(ctl._pendingNativeKeyReleased, true);
  assert.deepEqual(delivered.heat, [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(delivered.decayDelay, [0, 0, 0, 0, 0, 0]);
  ctl.step();
  const acked = h.c.mg.session.snapshot();
  assert.equal(acked.popup, -1);
  assert.equal(acked.holding, null);
  assert.equal(acked.result, null);
  assert.equal(ctl._pendingNativeKey, null);
  assert.deepEqual(acked.releasedAt, [null, null, null, null, null, null]);
});

test('S13-03: installBusyFrameInput delivers held UP through busy frame, releasing hold', async t => {
  const h = await miniHost(t, 1), frame = createBusyFrame(), token = frame.begin();
  const loading = h.c.mountMinigame(1), ctl = h.c.mg.controller;
  loading.then(() => frame.finish(token));

  const gesture = createGestureGate();
  installBusyFrameInput({
    owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => h.c.mg?.view?.currentCanvas?.() ?? h.container, gesture,
  });
  installHostGestureBoundary({
    owner: globalThis.document, gesture, frame, isLive: () => true,
    point: e => ({ x: e.clientX, y: e.clientY }),
    release: entry => { ctl.deliverTouchUp(entry.id); },
  });

  // During busy frame, pointerdown on cell 0 followed by pointerup on cell 0
  const down = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151 });
  globalThis.document.dispatchEvent(down);
  assert.deepEqual(gesture.trackedIds, [1]);

  const up = new SyntheticPointerEvent('pointerup', { pointerId: 1, clientX: 90, clientY: 151, button: 0, buttons: 0 });
  globalThis.document.dispatchEvent(up);
  assert.deepEqual(gesture.trackedIds, []);

  // Complete loading and drain frame
  await h.release(); await loading; await settle();
  assert.equal(ctl.ready, true);
  assert.equal(frame.busy, false);

  // Both DOWN and UP were delivered in FIFO order; holding must be null
  assert.equal(h.c.mg.session.snapshot().holding, null);
});

test('S13-03: installBusyFrameInput admits secondary DOWN without third-finger replay rejection', async t => {
  let clock = 100000;
  // Approved ROP1-B70 (S18-08) / ROP1-B83 (S21-23): the pack-1 dryer/native
  // controller samples performance.now, so the fixture clock drives both clocks.
  const origNow = Date.now;
  const origPerf = globalThis.performance.now;
  Date.now = () => clock;
  globalThis.performance.now = () => clock;
  t.after(() => { Date.now = origNow; globalThis.performance.now = origPerf; });

  const h = await miniHost(t, 1);
  const loading = h.c.mountMinigame(1);
  await h.release(); await loading; await settle();
  const ctl = h.c.mg.controller;
  const session = h.c.mg.session;
  // Dismiss intro popup
  session.dispatch({ type: 'confirm' });
  assert.equal(session.snapshot().popup, -1);

  const gesture = ctl._gesture;
  const boundary = installHostGestureBoundary({
    owner: globalThis.document, gesture, frame: null, isLive: () => true,
    point: e => ({ x: e.clientX, y: e.clientY }),
    release: entry => { ctl.deliverTouchUp(entry.id); },
  });

  // Primary DOWN on cell 0
  ctl.notePointerDown(1, { x: 90, y: 151, isPrimary: true });
  ctl.press(0);
  for (let i = 0; i < 30; i++) {
    clock += 55;
    ctl.step();
  }
  assert.equal(session.snapshot().heat[0], 1595);
  assert.deepEqual(gesture.trackedIds, [1]);

  // Now create a busy frame to queue a secondary touch
  const frame = createBusyFrame();
  const token = frame.begin();
  installBusyFrameInput({
    owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => h.c.mg?.view?.currentCanvas?.() ?? h.container, gesture,
  });

  // Secondary DOWN on cell 1 (clientX: 150, clientY: 151) with pointerId: 2, isPrimary: false
  const down2 = new SyntheticPointerEvent('pointerdown', { pointerId: 2, clientX: 150, clientY: 151, isPrimary: false });
  globalThis.document.dispatchEvent(down2);

  // Ingress admitted into two-entry gesture map
  assert.ok(gesture.trackedIds.includes(2));

  // Finish frame and drain
  frame.finish(token);
  await settle();

  // Next render/step processes the retargeted hold
  clock += 55;
  ctl.step();
  const snap = session.snapshot();
  assert.equal(snap.selected, 1, 'secondary touch switches selection to cell 1');
  assert.equal(snap.heat[0], 1595);
  // Approved ROP1-B43 (S13-V01): cell 1 heats independently (55ms <= 400ms threshold -> 0ms)
  assert.equal(snap.heat[1], 0);
  assert.notEqual(snap.releasedAt[0], null, 'Approved ROP1-B43 (S13-V01): cell 0 was released on transfer');
});

// DEX GameSurface.onTouchEvent 0x3c878 (method 197), queueTouch 0x3d21c (method 202)
// and NativeBridge.touch 0x3cf08..0x3cf22 (method 189):
// delivery checks pause/readiness and invokes touch once without re-evaluating admission.
test('S13-03: carried UP is delivered exactly once across capture boundary and controller target', async t => {
  let clock = 1000;
  // Approved ROP1-B70 (S18-08): the pack-1 dryer/native controller samples
  // the monotonic clock (defaultNow prefers performance.now), so the fixture
  // clock must drive that sample as well as the wall clock.
  const origNow = Date.now, origPerfNow = performance.now;
  Date.now = () => clock;
  performance.now = () => clock;
  t.after(() => { Date.now = origNow; performance.now = origPerfNow; });

  const h = await miniHost(t, 1), frame = createBusyFrame(), token = frame.begin();

  // One shared gate: wire pack1Gesture before mount so controller and host boundary share it
  const gesture = createGestureGate();
  h.c.pack1Gesture = gesture;
  try { h.c.runtime.pack1Gesture = gesture; } catch { /* frozen bucket */ }
  try { h.c.ports.pack1Gesture = gesture; } catch { /* frozen bucket */ }

  const loading = h.c.mountMinigame(1), ctl = h.c.mg.controller;
  assert.equal(ctl._gesture, gesture, 'controller shares the gesture gate');
  loading.then(() => frame.finish(token));

  let releaseCount = 0;
  const origDeliverTouchUp = ctl.deliverTouchUp.bind(ctl);
  ctl.deliverTouchUp = function(id) {
    releaseCount++;
    return origDeliverTouchUp(id);
  };

  const canvas = h.c.mg?.view?.currentCanvas?.() ?? h.container;

  // Real capture/target propagation:
  // Busy frame input on document capture queues events while loading
  installBusyFrameInput({
    owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => canvas, gesture,
  });

  // Host boundary on document capture delivers carried UP on replay
  installHostGestureBoundary({
    owner: globalThis.document, gesture, frame, isLive: () => true,
    point: e => ({ x: e.clientX, y: e.clientY }),
    release: entry => { ctl.deliverTouchUp(entry.id); },
  });

  // Controller target listener on canvas
  canvas.addEventListener('pointerup', e => {
    ctl.pointerUp(e.pointerId, { event: e });
  });

  // Dispatch DOWN on canvas (traverses document capture -> canvas target)
  const down = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151 });
  canvas.dispatchEvent(down);
  assert.deepEqual(gesture.trackedIds, [1]);

  clock = 1001;

  // Dispatch UP on canvas
  const up = new SyntheticPointerEvent('pointerup', { pointerId: 1, clientX: 90, clientY: 151, button: 0, buttons: 0 });
  canvas.dispatchEvent(up);
  assert.deepEqual(gesture.trackedIds, []);

  // Complete art loading and replay queued events
  await h.release(); await loading; await settle();
  assert.equal(ctl.ready, true);
  assert.equal(frame.busy, false);

  // Exactly 1 release delivery on replay, not duplicated across capture and target
  assert.equal(releaseCount, 1, 'carried UP must be delivered once');
  const snap = h.c.mg.session.snapshot();
  // Approved ROP1-B42 (S13-R5-03): carried UP without active hold does not stamp releasedAt
  assert.equal(snap.releasedAt[0], null);
  assert.deepEqual(gesture.trackedIds, [], 'final map must be empty');
});

test('S13-03: held-primary and queued-secondary canvas routing consumes ingress admission without mutating map', async t => {
  const h = await miniHost(t, 1);

  // One shared gate installed before mount
  const gesture = createGestureGate();
  h.c.pack1Gesture = gesture;
  try { h.c.runtime.pack1Gesture = gesture; } catch { /* frozen bucket */ }
  try { h.c.ports.pack1Gesture = gesture; } catch { /* frozen bucket */ }

  const loading = h.c.mountMinigame(1);
  await h.release(); await loading; await settle();
  const ctl = h.c.mg.controller;
  assert.equal(ctl._gesture, gesture, 'controller shares the gesture gate');
  const canvas = h.c.mg?.view?.currentCanvas?.() ?? h.container;

  // Wire production routeCanvasPointer dependencies
  Object.assign(h.c, {
    GAME_PACK: { id: 1 },
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    noteGameTouchForGhostClick() {},
    unlockAudio() {},
    screen: 'game',
    halt: false,
    paused: false,
    terminalOwnsCanvas: () => false,
    quickSaveOwnsInput: () => false,
    isFrameErrorVisible: () => false,
    lastSnap: null,
    isRoomIdle: () => false,
    eventZoneTapDecision: () => null,
  });
  /* real modular Pack-1 lane already installed on the context */

  // Production boundary on document capture delivers carried UP
  installHostGestureBoundary({
    owner: globalThis.document, gesture, frame: null, isLive: () => true,
    point: e => ({ x: e.clientX, y: e.clientY }),
    release: entry => { ctl.deliverTouchUp(entry.id); },
  });

  // Canvas routes pointer events through production routeCanvasPointer
  canvas.addEventListener('pointerdown', e => {
    h.c.routeCanvasPointer({ x: e.clientX, y: e.clientY }, e);
  });
  canvas.addEventListener('pointerup', e => {
    ctl.pointerUp(e.pointerId, { event: e });
  });

  // 1. Primary finger is held down on canvas via production routeCanvasPointer
  const down1 = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151, isPrimary: true });
  canvas.dispatchEvent(down1);
  assert.deepEqual(gesture.trackedIds, [1]);

  // 2. Start busy frame
  const frame = createBusyFrame();
  const token = frame.begin();
  installBusyFrameInput({
    owner: globalThis.document, frame, isGuestKey: () => false,
    pointerTarget: () => canvas, gesture,
  });

  // 3. Secondary DOWN arrives during busy frame (ingress admission)
  const down2 = new SyntheticPointerEvent('pointerdown', { pointerId: 2, clientX: 150, clientY: 151, isPrimary: false });
  canvas.dispatchEvent(down2);
  assert.deepEqual(gesture.trackedIds, [1, 2], 'ingress admits secondary into tracking');

  // 4. Secondary UP arrives during busy frame (ingress release)
  const up2 = new SyntheticPointerEvent('pointerup', { pointerId: 2, clientX: 150, clientY: 151, button: 0, buttons: 0, isPrimary: false });
  canvas.dispatchEvent(up2);
  assert.deepEqual(gesture.trackedIds, [1], 'ingress untracks secondary');

  // Drain frame (replays queued DOWN2 and UP2 to canvas through production routeCanvasPointer)
  frame.finish(token);
  await settle();

  // On replay, production canvas routing must consume ingress admission without mutating map
  assert.deepEqual(gesture.trackedIds, [1], 'canvas routing did not re-mutate tracking map');

  // Complete queued contact: primary finger lifts
  const up1 = new SyntheticPointerEvent('pointerup', { pointerId: 1, clientX: 90, clientY: 151, button: 0, buttons: 0, isPrimary: true });
  canvas.dispatchEvent(up1);
  assert.deepEqual(gesture.trackedIds, [], 'final map cleans up completely to []');
});

// DEX 197@0x3c95a..0x3c9d0 (onTouchEvent ingress admission), 202@0x3d21c (queueTouch),
// 189@0x3cf08..0x3cf28 (NativeBridge.touch delivery without readmission checks),
// and GameFrame_checkTouchPoint 0x3c700 / MainFrame_setTouchPoint 0x4df20 (host canvas room continuation).
// MiniGame_KeyReleased 0x53f88..0x53f94 stores sampled timestamp exactly (no +1ms skew).
test('S13-03: still-held secondary DOWN through production canvas routing while [1, 2] tracked delivers to guest', async t => {
  // 1. Host canvas / room consumer whose delivery depends on routeCanvasPointer continuation without minigame view:
  // Carried secondary DOWN while [1, 2] is tracked routes through routeCanvasPointer; a mutant rejecting it fails.
  {
    const h = await miniHost(t, 1);
    const gesture = createGestureGate();
    h.c.pack1Gesture = gesture;
  try { h.c.runtime.pack1Gesture = gesture; } catch { /* frozen bucket */ }
  try { h.c.ports.pack1Gesture = gesture; } catch { /* frozen bucket */ }
    const canvas = globalThis.document.createElement('canvas');
    h.container.append(canvas);

    const cursorInput = new NativeCursorInput();
    const roomSession = {
      gamePack: { id: 1 },
      mapId: 0,
      game: 1,
      nativeCursorInput: cursorInput,
      snapshot: () => ({ mapId: 0, wait: null, error: null, queue: [] }),
    };

    Object.assign(h.c, {
      GAME_PACK: { id: 1 },
      pack1InputLive: () => true,
      nativeTitleReturnOwnsInput: () => false,
      noteGameTouchForGhostClick() {},
      unlockAudio() {},
      screen: 'game',
      halt: false,
      paused: false,
      terminalOwnsCanvas: () => false,
      quickSaveOwnsInput: () => false,
      isFrameErrorVisible: () => false,
      mg: null,
      nativeMenu: { isOpen: () => false },
      minimapController: { isOpen: () => false },
      transferDraft: null,
      session: roomSession,
      lastSnap: roomSession.snapshot(),
      isRoomIdle: snap => snap.wait === null,
      eventZoneTapDecision: () => null,
      NativeCursorInput,
      nativeCursorOwner: null,
      request: 1,
      gate: { issue: () => 1, current: () => 1, isCurrent: token => token === 1 },
    });

    /* real modular Pack-1 lane already installed on the context */

    installHostGestureBoundary({
      owner: globalThis.document, gesture, frame: null, isLive: () => true,
      point: e => ({ x: e.clientX, y: e.clientY }),
      release: () => {},
    });

    canvas.addEventListener('pointerdown', e => {
      h.c.routeCanvasPointer({ x: e.clientX, y: e.clientY }, e);
    });

    // Primary finger is held down on canvas via production routeCanvasPointer
    const down1 = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151, isPrimary: true });
    canvas.dispatchEvent(down1);
    assert.deepEqual(gesture.trackedIds, [1]);
    assert.deepEqual(cursorInput.takePoint(), { x: 90, y: 151 }, 'primary contact reaches room consumer');

    // Start busy frame
    const frame = createBusyFrame();
    const token = frame.begin();
    installBusyFrameInput({
      owner: globalThis.document, frame, isGuestKey: () => false,
      pointerTarget: () => canvas, gesture,
    });

    // Secondary DOWN arrives during busy frame (ingress admits [1, 2])
    const down2 = new SyntheticPointerEvent('pointerdown', { pointerId: 2, clientX: 150, clientY: 200, isPrimary: false });
    canvas.dispatchEvent(down2);
    assert.deepEqual(gesture.trackedIds, [1, 2], 'ingress admits secondary into tracking');

    // Drain frame while secondary finger is STILL HELD (no UP2)
    frame.finish(token);
    await settle();

    // Replay secondary DOWN routes through production routeCanvasPointer continuation while [1, 2] is tracked
    assert.deepEqual(gesture.trackedIds, [1, 2], 'both contacts remain tracked in gesture gate');
    assert.deepEqual(cursorInput.takePoint(), { x: 150, y: 200 }, 'secondary touch delivered to room consumer through routeCanvasPointer');

    // Clean up contacts
    const up2 = new SyntheticPointerEvent('pointerup', { pointerId: 2, clientX: 150, clientY: 200, button: 0, buttons: 0, isPrimary: false });
    canvas.dispatchEvent(up2);
    assert.deepEqual(gesture.trackedIds, [1]);

    const up1 = new SyntheticPointerEvent('pointerup', { pointerId: 1, clientX: 90, clientY: 151, button: 0, buttons: 0, isPrimary: true });
    canvas.dispatchEvent(up1);
    assert.deepEqual(gesture.trackedIds, [], 'tracking cleans up completely to []');
  }

  // 2. Dryer minigame: a forward fixture clock stamps normalized release times
  // with Approved ROP1-B43 (S13-V01) region 0 release on transfer and
  // Approved ROP1-B326 (S24-01) secondary release leaving holding intact (owner 1 remains).
  {
    let clock = 100000;
    // Approved ROP1-B70 (S18-08) / ROP1-B83 (S21-23): the dryer controller samples performance.now.
    const origNow = Date.now;
    const origPerf = globalThis.performance.now;
    Date.now = () => clock;
    globalThis.performance.now = () => clock;
    t.after(() => { Date.now = origNow; globalThis.performance.now = origPerf; });

    const h = await miniHost(t, 1);
    const gesture = createGestureGate();
    h.c.pack1Gesture = gesture;
  try { h.c.runtime.pack1Gesture = gesture; } catch { /* frozen bucket */ }
  try { h.c.ports.pack1Gesture = gesture; } catch { /* frozen bucket */ }

    const loading = h.c.mountMinigame(1);
    await h.release(); await loading; await settle();
    const ctl = h.c.mg.controller;
    assert.equal(ctl._gesture, gesture, 'controller shares the gesture gate');
    const session = h.c.mg.session;
    const canvas = h.c.mg?.view?.currentCanvas?.() ?? h.container;

    // Dismiss intro popup
    session.dispatch({ type: 'confirm' });
    assert.equal(session.snapshot().popup, -1);

    // Wire production routeCanvasPointer dependencies
    Object.assign(h.c, {
      GAME_PACK: { id: 1 },
      pack1InputLive: () => true,
      nativeTitleReturnOwnsInput: () => false,
      noteGameTouchForGhostClick() {},
      unlockAudio() {},
      screen: 'game',
      halt: false,
      paused: false,
      terminalOwnsCanvas: () => false,
      quickSaveOwnsInput: () => false,
      isFrameErrorVisible: () => false,
      lastSnap: null,
      isRoomIdle: () => false,
      eventZoneTapDecision: () => null,
    });
    /* real modular Pack-1 lane already installed on the context */

    // Production boundary on document capture delivers carried UP
    installHostGestureBoundary({
      owner: globalThis.document, gesture, frame: null, isLive: () => true,
      point: e => ({ x: e.clientX, y: e.clientY }),
      release: entry => { ctl.deliverTouchUp(entry.id); },
    });

    // Canvas routes pointer events through production routeCanvasPointer
    canvas.addEventListener('pointerdown', e => {
      h.c.routeCanvasPointer({ x: e.clientX, y: e.clientY }, e);
    });
    canvas.addEventListener('pointerup', e => {
      ctl.pointerUp(e.pointerId, { event: e });
    });

    // 1. Primary finger is held down on cell 0 via production routeCanvasPointer
    const down1 = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151, isPrimary: true });
    canvas.dispatchEvent(down1);
    assert.deepEqual(gesture.trackedIds, [1]);

    for (let i = 0; i < 10; i++) {
      clock += 55;
      ctl.step();
    }
    assert.ok(session.snapshot().heat[0] > 0, 'primary contact heats cell 0');

    // 2. Start busy frame
    const frame = createBusyFrame();
    const token = frame.begin();
    installBusyFrameInput({
      owner: globalThis.document, frame, isGuestKey: () => false,
      pointerTarget: () => canvas, gesture,
    });

    // 3. Secondary DOWN arrives during busy frame on cell 1 (clientX: 150, clientY: 151)
    const down2 = new SyntheticPointerEvent('pointerdown', { pointerId: 2, clientX: 150, clientY: 151, isPrimary: false });
    canvas.dispatchEvent(down2);
    assert.deepEqual(gesture.trackedIds, [1, 2], 'ingress admits secondary into tracking');

    // 4. Drain frame while secondary finger is STILL HELD (no UP2)
    frame.finish(token);
    await settle();

    // On replay, secondary DOWN was routed while [1, 2] is tracked
    assert.deepEqual(gesture.trackedIds, [1, 2], 'both contacts remain tracked in gesture gate');

    // Step minigame clock and assert actual guest delivery (cell 1 selected and heating)
    clock += 55;
    ctl.step();
    const snapMid = session.snapshot();
    assert.equal(snapMid.selected, 1, 'secondary touch delivered to guest: switches selection to cell 1');
    assert.equal(snapMid.holding?.index, 1, 'secondary cell 1 is actively held');
    // Approved ROP1-B43 (S13-V01): cell 1 heats independently from 0ms, not inheriting cell 0 heat
    assert.equal(snapMid.heat[1], 0);

    // 5. Release both fingers on a forward clock. The normalized stamp is
    // clock - 100055 (one uncharged 55ms sample), so 101055 -> 1000 and
    // 101555 -> 1500. A jump back to 100500 used to read 445.
    // Approved ROP1-B326 (S24-01): MainFrame_setTouchReleaseTime 0x4e0c8 carries no finger but MiniGame_KeyPressed 0x54010..0x5401c latches so a second press never takes ownership; a lift by a finger that did not start the hold does not END the hold nor stamp. The secondary UP at 1000 is ignored, the owning primary UP at 1500 ends the transferred hold and stamps.
    clock = 101055;
    const up2 = new SyntheticPointerEvent('pointerup', { pointerId: 2, clientX: 150, clientY: 151, button: 0, buttons: 0, isPrimary: false });
    canvas.dispatchEvent(up2);
    assert.deepEqual(gesture.trackedIds, [1]);
    assert.equal(session.snapshot().holding?.index, 1, 'Approved ROP1-B326 (S24-01): secondary lift by non-owner does not end the transferred hold');
    assert.equal(session.snapshot().releasedAt[1], null, 'Approved ROP1-B326 (S24-01): secondary lift by non-owner does not stamp releasedAt');

    clock = 101555;
    const up1 = new SyntheticPointerEvent('pointerup', { pointerId: 1, clientX: 90, clientY: 151, button: 0, buttons: 0, isPrimary: true });
    canvas.dispatchEvent(up1);
    assert.deepEqual(gesture.trackedIds, [], 'final map cleans up completely to []');
    assert.equal(session.snapshot().holding, null, 'Approved ROP1-B326 (S24-01): owning lift ends the transferred hold');
    // Approved ROP1-B43 (S13-V01): region 0 is released when hold transfers to region 1.
    assert.equal(session.snapshot().releasedAt[0], 495, 'region 0 was stamped on release transfer');
    assert.equal(session.snapshot().releasedAt[1], 1500, 'Approved ROP1-B326 (S24-01): owning lift stamps at owner time 1500, not secondary 1000');
  }
});

// EventMgr_tickEvent 0x395d8..0x395f0 / LoadFrame_Process 0x4d7ec..0x4d69c:
// keep retiring room canvas visible during synchronous resource work;
// publish nothing until the first completely composed MiniGame frame.
test('S21-R4-01: retiring canvas stays visible during mini loader8 work and presents atomically on first paint', async t => {
  const h = await miniHost(t);
  const canvasNode = { hidden: false };
  const panelNode = h.container;
  panelNode.hidden = true;
  h.c.canvas = canvasNode;
  h.c.panelMinigame = panelNode;
  const loading = h.c.mountMinigame(2);
  assert.equal(typeof loading?.then, 'function');
  // While assets are pending, room canvas stays visible; minigame panel stays hidden
  assert.equal(panelNode.hidden, true);
  assert.equal(canvasNode.hidden, false);
  assert.equal(h.c.mg.presentation, undefined);
  // Release assets and settle first paint
  await h.release();
  await loading;
  await settle();
  // Atomically presented on completed first paint
  assert.equal(panelNode.hidden, false);
  assert.equal(canvasNode.hidden, true);
  assert.equal(panelNode.parentNode, h.c.state.dom.frameWrap,
    'real presentMini moved the panel into the frame wrap');
  assert.ok(h.c.mg.presentation);
});

// Native ID0/2 initial-popup branches 0x5505c..0x55080 call drawTimer(1)
// in the first Render; 0x3d60c..0x3d6c8 expires at elapsed>=limit and
// calls GameOver_OnMsgOpen(0) at 0x3ded0. ARM execution confirms limit-1
// does not expire, limit and limit+1 do, and unarmed limit0 is silent.
// Shipped map17 functions 14/26/27 start 10/5/5-minute gas timers; function 7
// enters ID0. While hidden, the first completed timer receipt is buffered;
// at firstPaint presentation and surface retention commit atomically, and
// the first completed host callback enters GameOver0 and clears the timer.
for (const id of [0, 2]) {
  test(`S21-R4-01: cold ID${id} armed-zero countdown buffers while hidden and commits GameOver0 on first paint`, async t => {
    const h = await miniHost(t, id);
    const log = [];
    const strip = { width: 107, height: 11 };
    h.c.state.minigame.mgTimerStripDecoded = strip;
    h.c.state.minigame.mgTimerStripTask = Promise.resolve(strip);
    h.c.minigameTimerStrip = () => strip;

    const canvasNode = { width: 240, height: 400, hidden: false };
    const panelNode = h.container;
    panelNode.hidden = true;
    const mainBytes = new Uint8ClampedArray(240 * 400 * 4);
    const mainCtx = {
      getImageData: (_x, _y, w, hDim) => ({ width: w, height: hDim, data: new Uint8ClampedArray(mainBytes) }),
      putImageData: data => { log.push('main:copy'); mainBytes.set(data.data); },
    };
    h.c.canvas = canvasNode;
    h.c.panelMinigame = panelNode;
    h.c.renderer = makeStubRenderer({ invalidate: () => log.push('renderer:invalidate'), present: () => log.push('renderer:present') });
    h.c.renderer.ctx.getImageData = mainCtx.getImageData;
    h.c.renderer.ctx.putImageData = mainCtx.putImageData;

    const session = {
      gamePack: { id: 1 },
      wait: 'minigame',
      pendingRequest: { type: 'minigame', id },
      snapshot: () => ({ wait: session.wait, pendingRequest: session.pendingRequest }),
      resolveMinigame(result) {
        log.push(`core:${result.outcome}`);
        session.wait = result.outcome === 'timeout' ? 'gameover' : 'idle';
        session.pendingRequest = { id: 0 };
      },
      drainEffects: () => [],
      game: { timer: { running: false } },
    };
    h.c.session = session;

    /* real modular Pack-1 lane already installed on the context */

    h.c.halt = false;
    h.c.screen = 'game';
    h.c.restoreMini = () => { log.push('mini:restore'); };
    h.c.consumeEntryEffects = () => {};
    h.c.renderGame = () => log.push('room:render');
    h.c.paintOwner = { busy: () => false };
    h.c.GAME_PACK = { id: 1 };
    h.c.timerRun = { running: true, minutes: 5, remainingMs: 0, endsAt: 1000 };
    h.c.timerRemainingMs = () => h.c.timerRun.remainingMs ?? 0;
    h.c.stopTimer = () => { h.c.timerRun.running = false; h.c.timerRun.minutes = 0; log.push('timer:stop'); };

    let presented = false;
    h.c.presentMini = env => {
      presented = true;
      env.gameCanvas.hidden = true;
      return { token: true };
    };

    const loading = h.c.mountMinigame(id);
    assert.equal(typeof loading?.then, 'function');

    // While assets are pending, room canvas stays visible; minigame panel stays hidden
    assert.equal(panelNode.hidden, true);
    assert.equal(canvasNode.hidden, false);
    assert.equal(presented, false);

    // Release assets and settle first paint
    await h.release();
    await loading;
    await settle();

    // The first completed host callback enters GameOver0 and clears the timer
    assert.equal(session.wait, 'gameover');
    assert.equal(h.c.timerRun.running, false);
    assert.equal(h.c.timerRun.minutes, 0);
    assert.equal(log.includes('main:copy'), true);
    assert.equal(log.includes('core:timeout'), true);
    assert.equal(log.includes('timer:stop'), true);

    // Canvas identity and complete surface bytes (native MiniGame_Render 0x5505c..0x55080 -> GameFrame_drawTimer 0x3d60c..0x3d6c8):
    // For ID0, the detached frame stays at default 300x150, while the owned wall stage is 240x400
    // and its complete pixel raster is copied to the main canvas.
    if (id === 0) {
      const detachedFrame = h.canvases.find(c => c.className === 'mg-frame');
      const wallCanvas = h.canvases.find(c => c.className === 'mg-wall');
      assert.ok(detachedFrame, 'detached mg-frame must exist');
      assert.ok(wallCanvas, 'owned mg-wall canvas must exist');
      assert.equal(detachedFrame.width, 300);
      assert.equal(detachedFrame.height, 150);
      assert.equal(wallCanvas.width, 240);
      assert.equal(wallCanvas.height, 400);
    }
    assert.equal(mainBytes.length, 240 * 400 * 4);
    assert.ok(mainBytes.every(b => b === (id === 0 ? 0x77 : 0x88)),
      'main canvas must retain the complete 240x400 family raster bytes');
  });
}

test('S21-R4-01: cold ID0 unarmed zero countdown is silent and enters minigame without timeout', async t => {
  const h = await miniHost(t, 0);
  const log = [];
  const strip = { width: 107, height: 11 };
  h.c.state.minigame.mgTimerStripDecoded = strip;
  h.c.state.minigame.mgTimerStripTask = Promise.resolve(strip);
  h.c.minigameTimerStrip = () => strip;

  const canvasNode = { width: 240, height: 400, hidden: false };
  const panelNode = h.container;
  panelNode.hidden = true;
  h.c.canvas = canvasNode;
  h.c.panelMinigame = panelNode;
  h.c.renderer = makeStubRenderer({ invalidate: () => {}, present: () => {} });

  const session = {
    gamePack: { id: 1 },
    wait: 'minigame',
    pendingRequest: { type: 'minigame', id: 0 },
    snapshot: () => ({ wait: session.wait, pendingRequest: session.pendingRequest }),
    resolveMinigame(result) {
      log.push(`core:${result.outcome}`);
    },
    drainEffects: () => [],
    game: { timer: { running: false } },
  };
  h.c.session = session;

  /* real modular Pack-1 lane already installed on the context */

  h.c.halt = false;
  h.c.screen = 'game';
  h.c.restoreMini = () => {};
  h.c.consumeEntryEffects = () => {};
  h.c.renderGame = () => {};
  h.c.paintOwner = { busy: () => false };
  h.c.GAME_PACK = { id: 1 };
  h.c.timerRun = { running: false, minutes: 0, remainingMs: 0, endsAt: 0 };
  h.c.timerRemainingMs = () => 0;

  const loading = h.c.mountMinigame(0);
  assert.equal(typeof loading?.then, 'function');

  await h.release();
  await loading;
  await settle();

  // Unarmed zero is silent: no timeout, wait remains minigame, presented is true
  assert.equal(session.wait, 'minigame');
  assert.equal(canvasNode.hidden, true, 'real presentMini presented the mini over the room canvas');
  assert.equal(panelNode.parentNode, h.c.state.dom.frameWrap);
  assert.equal(log.includes('core:timeout'), false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-minimap-preempt.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-minimap-preempt", async () => {
// S21-01: a minimap pre-empted by a hotspot event must not keep the B132
// play-time pause through the whole event.
//
// Native ground truth (scratch/apk/assets/guest/libroomofprey1.arm32):
// - GameFrame_KeyProcess '*' slot 0x3d8b4 -> 0x3da00..0x3da14 calls only
//   GameFrame_TimerPause(1) 0x3d0cc and MiniMap_OnMsgMiniMap 0x56504. It
//   never calls GameFrame_PlaytimePause 0x3d6d8 (the six static call sites are
//   0x3d758 ShowNotify, 0x3d774 HideNotify, 0x3d900 notebook, 0x3da24
//   quick save, 0x3dddc GameFrame_Process, 0x573e8 Network_AfterHappyEnd).
// - MiniMap_Render 0x56598 -> GMenuFrame_drawMap 0x3afe0 -> drawMap 0x4f71c
//   -> Cursor_drawCursor 0x30a98; its last OK-motion frame tail-calls
//   Cursor_doingOkKey 0x309e4 at 0x30c08.
// - Cursor_doingOkKey 0x30a20 EventMgr_OnEventMsgOkKey 0x394e8 ->
//   EventMgr_OnMsgEvent 0x377f0 installs EventMgr; 0x30a44 only
//   GameFrame_TimerPause(1). GameFrame+0x30 stays 0, so play time runs
//   through the pre-empting event until the room's GameFrame_Process 0x3dddc
//   pauses again for whatever comes next.
//
// Approved ROP1-B132 keeps the minimap dwell itself out of play time in the
// port; this file pins that only the dwell is excluded: when the dispatched
// OK hands the frame to the event, the pause ends at that moment.

const FRAME_MS = 55;

async function settleCamera(h, max = 10) {
  for (let i = 0; i < max && h.session.snapshot().cursorCameraTarget; i += 1) {
    await h.frame();
  }
  assert.equal(h.session.snapshot().cursorCameraTarget, null, 'cursor camera settled');
}

async function okayThenStar(h) {
  h.standOn(13, 25); // shipped map 5 zone 3 (6,18,15x14, event 3)
  await settleCamera(h);
  assert.deepEqual(h.session.nativeCursorInput?.contact?.hit,
    { kind: 'zone', index: 0, eventId: 3 });
  h.pressOk();
  await h.frame();
  // Process starts the examine motion and the same frame's room Render
  // (drawMap -> Cursor_drawCursor 0x30a98) advances it to frame 1.
  const confirmation = h.session.nativeCursorInput?.confirmation;
  assert.ok(confirmation, 'examine confirmation started in GameFrame_Process');
  assert.equal(confirmation.frame, 1);
  assert.equal(h.pressStar(), false, "'*' is queued for the next Process, not opened here");
  assert.equal(h.c.retainedNativePlaytimePaused, false);
  await h.frame(); // Process admits '*' -> MiniMap_OnMsgMiniMap + B132 pause
}

function snapshotClock(c) {
  return { playtimeMs: c.playtimeMs, paused: c.retainedNativePlaytimePaused };
}

test('S21-01: play time runs through a hotspot event that pre-empts the minimap', async () => {
  const star = makeMinimapPreemptHost({ mapId: 5, frameLoop: true });
  const { c, session, controller } = star;
  await okayThenStar(star);
  assert.equal(controller.isOpen(), true, 'minimap open during the examine motion');
  assert.equal(c.retainedNativePlaytimePaused, true, 'B132 pause installed at open');
  const starStart = c.playtimeMs;

  const rows = [];
  let closed = false;
  for (let i = 0; i < 40; i += 1) {
    const before = snapshotClock(c);
    await star.frame();
    const wait = session.snapshot().wait;
    rows.push({ i, dp: c.playtimeMs - before.playtimeMs, paused: c.retainedNativePlaytimePaused,
      open: controller.isOpen(), wait });
    if (!controller.isOpen()) closed = true;
  }
  assert.equal(closed, true, 'minimap closed when the OK dispatch handed the frame to EventMgr');

  // MiniMap_Render 0x56598 finishes the examine motion and Cursor_doingOkKey
  // 0x309e4 starts the event inside the minimap's own Render.
  const closeIndex = rows.findIndex(row => !row.open);
  assert.ok(closeIndex > 0, 'minimap was open for at least one Render');
  assert.notEqual(rows[closeIndex].wait, null, 'the dispatched event owns the frame at the close');
  assert.equal(rows[closeIndex].paused, false,
    'B132 pause ends at the forced close; the APK never paused play time here');
  assert.equal(c.retainedNativePlaytimePaused, false);

  // Every frame after the close is event time and is charged: the APK keeps
  // GameFrame+0x30 at 0 through the whole event.
  const eventFrames = rows.slice(closeIndex + 1).filter(row => row.wait !== null);
  assert.ok(eventFrames.length >= 25, `event spans the observation window (${eventFrames.length})`);
  for (const row of eventFrames) {
    assert.equal(row.paused, false, `event frame ${row.i} must not pause play time`);
    assert.equal(row.dp, FRAME_MS, `event frame ${row.i} must charge one room frame`);
  }

  // Control: the same OK without '*' charges the event frames too; the only
  // difference is the minimap dwell the approved B132 excludes.
  const control = makeMinimapPreemptHost({ mapId: 5, frameLoop: true });
  control.standOn(13, 25);
  await settleCamera(control);
  control.pressOk();
  await control.frame();
  assert.equal(control.session.nativeCursorInput.confirmation.frame, 1);
  assert.equal(control.c.retainedNativePlaytimePaused, false);
  const controlStart = control.c.playtimeMs;
  const controlRows = [];
  for (let i = 0; i < 40; i += 1) {
    const before = control.c.playtimeMs;
    await control.frame();
    controlRows.push({ dp: control.c.playtimeMs - before, wait: control.session.snapshot().wait,
      paused: control.c.retainedNativePlaytimePaused });
  }
  const controlTotal = control.c.playtimeMs - controlStart;
  const starTotal = c.playtimeMs - starStart;
  const dwellFrames = rows.filter(row => row.dp === 0).length;
  assert.equal(controlRows.filter(row => row.paused).length, 0, 'control never pauses play time');
  assert.ok(controlRows.filter(row => row.wait !== null).length >= 25, 'control event spans the window');
  assert.equal(controlTotal - starTotal, dwellFrames * FRAME_MS,
    'only the minimap dwell is missing from the pre-empted run');
  assert.ok(dwellFrames >= 1 && dwellFrames <= 4, `dwell is a few Render frames (${dwellFrames})`);
});

test('S21-01: an ordinary minimap close still excludes only its own dwell', async () => {
  const h = makeMinimapPreemptHost({ mapId: 5, frameLoop: true });
  const { c, controller } = h;
  for (let i = 0; i < 3; i += 1) await h.frame();
  const start = c.playtimeMs;
  assert.equal(h.pressStar(), false);
  await h.frame();
  assert.equal(controller.isOpen(), true);
  assert.equal(c.retainedNativePlaytimePaused, true);
  const atOpen = c.playtimeMs;
  let dwell = 0;
  for (let i = 0; i < 4; i += 1) {
    const before = c.playtimeMs;
    await h.frame();
    if (c.playtimeMs === before) dwell += 1;
  }
  assert.equal(c.playtimeMs, atOpen, 'minimap dwell is not play time');
  assert.equal(controller.close(), true, 'MiniMap_KeyPressed 0x566d4 ordinary close');
  // Close hands the frame back to GameFrame; its next Process resumes the
  // play-time clock (0x3dddc), the same path the S21-01 fix uses.
  const afterClose = c.playtimeMs;
  for (let i = 0; i < 6; i += 1) await h.frame();
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.playtimeMs - afterClose, 5 * FRAME_MS, 'room frames after the Process are charged');
  assert.ok(dwell >= 3);
  assert.ok(c.playtimeMs - start > 0);
});

// S21-03: MiniMap_Render's drawMap -> Cursor_drawCursor tail-calls
// Cursor_doingOkKey 0x309e4. EventMgr_checkAndDoEvent 0x3943c -> EventMgr_tick
// 0x39380 returns 0 for a function with no blocking opcode; EventMgr_tickEvent
// 0x39510 then runs EventMgr_endEvent(1) + GameFrame_SetElementFunc 0x3dbbc
// (0x39640..0x39660) inside the same Render. The room callbacks replace the
// minimap after that one frame even though the room is idle again.
test('S21-03: minimap closes when the dispatched event ends at once', async () => {
  // Shipped map 5 zone 3 (6,18,15x14) selects the empty function 8 after
  // condition bit 37 is set (map 5 function 10, item 18 use).
  const h = makeMinimapPreemptHost({ mapId: 5, eventBit: 37, frameLoop: true });
  const { c, session, controller } = h;
  c.timerRun = { running: false, endsAt: 0, remainingMs: 60000, minutes: 1 };
  h.standOn(13, 25);
  await settleCamera(h);
  assert.deepEqual(session.nativeCursorInput?.contact?.hit,
    { kind: 'zone', index: 0, eventId: 3 });
  h.pressOk();
  await h.frame();
  assert.equal(session.nativeCursorInput.confirmation.frame, 1);
  h.pressStar();
  await h.frame();
  assert.equal(controller.isOpen(), true, 'minimap open during the examine motion');
  assert.equal(c.retainedNativePlaytimePaused, true);

  let closedAt = -1;
  for (let i = 0; i < 8; i += 1) {
    await h.frame();
    if (!controller.isOpen()) { closedAt = i; break; }
  }
  assert.ok(closedAt >= 0, 'minimap gone after the OK motion finishes inside its own Render');
  assert.equal(session.snapshot().wait, null, 'the empty function ended in its first tick');
  assert.equal(session.nativeCursorInput.confirmation, null, 'the OK dispatch ran');
  // GameFrame_SetElementFunc 0x4df7c (initTouchPoint) rechecks the room point
  // on the next Process; the port models it with nativeCursorNeedsCheck.
  assert.equal(session.nativeCursorNeedsCheck, true, 'GameFrame_SetElementFunc touch point reset');
  // The B132 pause ends with the minimap (S21-01 rule) and the next room
  // Process resumes both clocks (GameFrame_Process 0x3dde4..0x3dde8).
  assert.equal(c.retainedNativePlaytimePaused, false);
  const before = c.playtimeMs;
  await h.frame();
  assert.equal(c.timerRun.running, true, 'gas timer resumes from the next room tick');
  assert.equal(c.playtimeMs - before, FRAME_MS, 'play time resumes from the next room tick');
  for (let i = 0; i < 4; i += 1) {
    const frameBefore = c.playtimeMs;
    await h.frame();
    assert.equal(c.playtimeMs - frameBefore, FRAME_MS);
  }
});

test('S21-03: an OK that finds no event keeps the minimap open', async () => {
  const h = makeMinimapPreemptHost({ mapId: 5, frameLoop: true });
  const { c, session, controller } = h;
  h.standOn(105, 30); // map 5 open floor, no zone, no door
  await settleCamera(h);
  assert.equal(session.nativeCursorInput?.contact?.hit, null);
  h.pressOk();
  await h.frame();
  assert.equal(session.nativeCursorInput.confirmation.frame, 1);
  h.pressStar();
  await h.frame();
  assert.equal(controller.isOpen(), true);
  const atOpen = c.playtimeMs;
  for (let i = 0; i < 6; i += 1) {
    await h.frame();
    assert.equal(controller.isOpen(), true, 'no dispatch -> MiniMap callbacks stay installed');
    assert.equal(c.retainedNativePlaytimePaused, true);
  }
  assert.equal(session.nativeCursorInput.confirmation, null, 'the OK motion still completed');
  assert.equal(c.playtimeMs, atOpen, 'minimap dwell stays excluded while it is open');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-r13-ending-show.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-r13-ending-show", async () => {
const r13Manifest = loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')));
async function settle() { for (let i = 0; i < 24; i++) await Promise.resolve(); }

async function fixture(view = 'endings', playDelay = 80) {
  let clock = 1000;
  const trace = [], players = [];
  const titleMenu = createNativeTitleMenu({ endings: [1] });
  if (view !== 'title') {
    titleMenu.skipTitleGate();
    titleMenu.pressKey('ok'); // main menu
  }
  if (view === 'main') {
    // stay in main
  } else if (view === 'new') {
    titleMenu.pressKey('ok'); // submenu
  } else if (view === 'confirm') {
    titleMenu.pressKey('ok');
    titleMenu.pressKey('ok'); // confirm dialog
  } else if (view === 'endings') {
    titleMenu.pressKey('ok'); // submenu
    titleMenu.pressKey('up'); // ending gallery row
    titleMenu.pressKey('ok'); // endings view
  } else if (view === 'ending-detail') {
    titleMenu.pressKey('ok'); // submenu
    titleMenu.pressKey('up');
    titleMenu.pressKey('ok'); // endings view
    titleMenu.pressKey('right');
    titleMenu.pressKey('ok'); // ending-detail view
  }

  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 1,
    gate: { issue: () => 1, current: () => 1, isCurrent: token => token === c.request },
    titleMenu,
    session: null, lastSnap: null, mg: null,
    secondary: null,
    appHidden: false, paused: false, halt: false,
    lastTick: 1000,
    lastPlaytimeTick: 1000, playtimeMs: 0, retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 1000,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    pendingAppTimerResume: null, pendingCheckpointPlaytimeResume: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    pendingNativeTitleReturn: null,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss: () => false,
    nativeTitleDismissOwnsInput: () => false,
    titleMount: null,
    rankingOverlay: null,
    exitOverlay: null,
    paintTitleMenuOverlay: async () => 'painted',
    gameFrame: 0, gameTickMs: 50, MENU_CADENCE_MS: 50, TITLE_CADENCE_MS: 50,
    Date: { now: () => clock }, performance: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame() {},
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:8',
    muted: false, bgmEnabled: true, playingBgmKey: 'bgm:8', bgmPlayOk: false,
    manifest: r13Manifest, bgmAudio: () => ({ src: 'bg-8.ogg' }),
    notify(message) { throw new Error(message); }, reportError(error) { throw error; },
  });
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: true, createPlayer(src) {
    const player = { src, currentTime: 0, readyState: 4,
      play() {
        trace.push('play');
        return new Promise(resolve => {
          setTimeout(() => {
            clock += playDelay;
            resolve();
          }, 0);
        });
      },
      pause() { trace.push('pause'); },
      removeAttribute() {}, load() {},
    };
    players.push(player); return player;
  } });
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.audioOwner = c.audioOwner; } catch { /* frozen bucket */ }
  }
  c.ensureTrack('bgm:8', 1);
  await new Promise(resolve => setTimeout(resolve, 10));
  await settle();
  players[0].currentTime = 12;
  trace.length = 0;
  // Lanes resolve the delivery runtime-first; mirror a fixture-assigned
  // delivery there before firing lifecycle callbacks that queue on it.
  const mirrorDelivery = () => {
    const delivery = c.pack1FrameDelivery;
    if (!delivery) return;
    for (const bucket of [c.runtime, c.ports]) {
      if (!bucket) continue;
      try { bucket.pack1FrameDelivery = delivery; } catch { /* frozen bucket */ }
    }
  };
  return {
    c, trace, players,
    hide() { mirrorDelivery(); c.api.appHidden(); c.onAppHidden(); },
    async show(time = 2000) {
      clock = time;
      mirrorDelivery();
      c.api.appVisible();
      c.onAppVisible();
      if (c.pack1FrameDelivery) c.pack1FrameDelivery.retry();
      await new Promise(resolve => setTimeout(resolve, 10));
      await settle();
    },
    frame(time) { clock = time; return c.frameLoop(time); },
  };
}

// S21-R13-01: Ending gallery Show reserves the frame timer after its non-Null music callback.
// Native ground truth (libroomofprey1.arm32):
// - NewGame_KeyPressed 0x5a29c: row 2 branches at 0x5a318/0x5a3a4 and calls KeywordMenu_OnMsgOpen(1) at 0x5a3c0.
// - KeywordMenu_OnMsgOpen 0x4cec4: loads MainFrame_ShowNotifySM at 0x4cf24 and installs it at 0x4cf38/0x4cf40.
// - MainFrame_ShowNotifySM 0x4e228: mov r0, #1; b SM_PlayBg (0x5c76c).
// - MainFrame_ShowNotify 0x4e234: 0x4e260 calls owner Show (SM_PlayBg); only after it returns does
//   0x4e264 call MyTimer_setTimer (0x56818), which arms 30ms from its clock sample; common ResumeSound follows at 0x4e280.
test('S21-R13-01 ending gallery Show arms frame timer after SM_PlayBg settlement, not before', async () => {
  const h = await fixture('endings', 80);
  h.c.pack1FrameDelivery = createBusyFrame();
  h.hide();
  await h.show(2000);
  assert.equal(h.trace.includes('play'), true);
  assert.equal(
    h.c.frameLoop.nativeTimer.deadline,
    2110,
    'Ending gallery timer must arm at 2080 + 30 = 2110 after SM_PlayBg settlement, not 2030 before it',
  );
  assert.equal(h.c.pack1FrameDelivery.busy, false);

  // A frame polled before 2110 is not admitted; at 2110 the timer expires and the frame starts
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  h.frame(2030);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false, 'frame at 2030 must not run ahead of 2110 deadline');
  h.frame(2110);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true, 'frame at 2110 deadline runs');
});

// Real Null/TitleFrame owners (TitleFrame_ShowNotify 0x5dd20, MenuFrame_SetElementFunc 0x51ee4,
// NewGame_SetElementFunc 0x59ed4, KeywordDscMenu_OnMsgOpen 0x4bd44) do not play music in ShowNotify.
// MainFrame_ShowNotify 0x4e264 arms T+30 before common ResumeSound 0x4e280 starts the retained clip.
for (const view of ['title', 'main', 'new', 'confirm', 'ending-detail']) {
  test(`S21-R13-01 Null/TitleFrame owner ${view} pre-reserves deadline 2030 before common ResumeSound`, async () => {
    const h = await fixture(view, 80);
    h.c.pack1FrameDelivery = createBusyFrame();
    h.hide();
    await h.show(2000);
    assert.equal(h.trace.includes('play'), true);
    assert.equal(
      h.c.frameLoop.nativeTimer.deadline,
      2030,
      `${view} Null/TitleFrame owner must pre-reserve deadline 2000 + 30 = 2030 before common ResumeSound`,
    );
    assert.equal(h.c.pack1FrameDelivery.busy, false);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-resume-browser.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-resume-browser", async () => {
// DEX GameSurface.resumeGuestForActivity 0x3d240 requests resume;
// resumeGuestOnGlThreadIfNeeded 0x3d264..0x3d2a4 preserves it on readiness
// rejection and clears it only after NativeBridge.resume (0x3d29a).
// onDrawFrame 0x3cfac calls resume before frame; guest MainFrame_ShowNotify
// 0x4e234 owns the rearmed timer, GameFrame_ShowNotify 0x3d748 its clocks.
test('S21-07/R02: initial-loading hide/show resumes the real app with shipped assets', async t => {
  const h = await appBrowser(t, { holdBoot: true });
  assert.equal(await h.page.evaluate(() => window.s21App.snapshot().screen), 'loading');
  await h.page.evaluate(() => { window.s21App.visibility(true); window.s21App.visibility(false); });
  assert.equal(await h.page.evaluate(() => window.s21App.snapshot().appHidden), true);
  h.releaseBoot();
  await h.page.waitForFunction(() => window.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });
  await h.pump();
  const state = await h.page.evaluate(() => window.s21App.snapshot());
  assert.equal(state.appHidden, false);
  assert.equal(state.guestPaused, false);
  assert.equal(state.loadWhat, 0);
  assert.ok(state.counter > 0, JSON.stringify(state));
  assert.deepEqual(h.errors, []);
});

test('S21-07/R02: a rejected Show survives halt until the next ready frame', async t => {
  const h = await appBrowser(t);
  await h.page.waitForFunction(() => window.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });
  await h.pump();
  const before = await h.page.evaluate(() => window.s21App.snapshot().counter);
  await h.page.evaluate(() => {
    window.s21App.halt(true);
    window.s21App.visibility(true); window.s21App.visibility(false);
  });
  assert.equal(await h.page.evaluate(() => window.s21App.snapshot().appHidden), true);
  await h.pump(2);
  assert.equal(await h.page.evaluate(() => window.s21App.snapshot().appHidden), true);
  await h.page.evaluate(() => window.s21App.halt(false));
  await h.pump(4);
  const state = await h.page.evaluate(() => window.s21App.snapshot());
  assert.equal(state.appHidden, false);
  assert.equal(state.guestPaused, false);
  assert.ok(state.counter > before, JSON.stringify(state));
  assert.deepEqual(h.errors, []);
});

// MainActivity$GameSurface.resumeGuestForActivity 0x3d224 sets guestResumeRequested=true
// and activityPauseRequested=false via requestRender, leaving guestPaused=true.
// lambda$queueKey$2 0x3cea8 drops keys while guestPaused.
// resumeGuestOnGlThreadIfNeeded 0x3d254 clears guestPaused and calls resume only in onDrawFrame.
test('S21-R4-02: runtime idle resume leaves guest paused until pump and drops intermediate key', async t => {
  const h = await appBrowser(t);
  await h.page.waitForFunction(() => window.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });
  await h.pump();
  // Splash is running, now background and return while idle (no pump in flight)
  await h.page.evaluate(() => {
    window.s21App.visibility(true);
    window.s21App.visibility(false);
  });
  const pending = await h.page.evaluate(() => window.s21App.snapshot());
  assert.equal(pending.appHidden, true);
  assert.equal(pending.guestPaused, true);

  // Press a key ahead of the next frame
  await h.page.keyboard.press('Enter');

  // Next host frame pump executes onDrawFrame boundary and unpauses
  await h.pump();
  const resumed = await h.page.evaluate(() => window.s21App.snapshot());
  assert.equal(resumed.appHidden, false);
  assert.equal(resumed.guestPaused, false);
  assert.deepEqual(h.errors, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-title-btn-menu-return.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-title-btn-menu-return", async () => {
      const settle = __imp_1_settle;
// S21-R5B-01: Native QuitMenu_Select 0x5b9bc calls LoadFrame_setLoadWhat(5) (0x4d548).
// LoadFrame_Process 0x4d6d4 (what=5 arm at 0x4d758) releases game resources (0x3d224) and loads
// title background (0x4d4a0), then tails LoadFrame_Finalize (0x4d5fc). LoadFrame_Finalize installs
// MenuFrame_SetElementFunc (0x51ee4). TitleFrame_SetElementFunc (0x5dd44) is never called, so
// TitleFrame_Render (0x5e0fc) never runs and the title sprite counter does not advance.
// The shell title button (src/app.js:15817 titleBtn -> menuFromGame -> backToTitle({ mainMenu: true }))
// must not paint a TitleFrame frame or advance titleFrame beyond what the APK does.

const noop = () => {};
const titleManifest = loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')));
const titleSprites = loadSprites(JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));

function fixture(pack = 1) {
  let titlePresents = 0;
  let titleRenders = 0;
  const listeners = {};
  const c = createRop1HostContext( {
    GAME_PACK: { id: pack },
    TITLE_FRAME_COUNT: 2,
    screen: 'game',
    session: {
      gamePack: { id: pack },
      snapshot: () => ({ wait: null, mapId: 105 }),
      returnToMenu: () => {},
    },
    request: 1,
    gate: {
      issue: () => ++c.request,
      isCurrent: (token) => token === c.request,
    },
    titleFrame: 0,
    lastSnap: { wait: null },
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    mg: null,
    minimapController: { isOpen: () => false, forceClose: noop },
    nativeMenu: { isOpen: () => false },
    paused: false,
    halt: null,
    paintOwner: { busy: () => false, reset: noop },
    pendingActions: [],
    closeNativeMenuSilent: noop,
    detachChoiceOwner: noop,
    hideFrameError: noop,
    portraits: { reset: noop },
    placedSprites: { reset: noop },
    stopTimer: noop,
    destroyMinigame: noop,
    quickSaveGen: 0,
    quickSaveState: null,
    titleBtn: {
      hidden: false,
      addEventListener: (type, fn) => { listeners[type] = fn; },
      click: () => { listeners.click?.(); },
    },
    startBtn: { hidden: true },
    nextBtn: { hidden: true },
    pauseBtn: { hidden: true },
    liveEl: { textContent: '' },
    notify: noop,
    ensureTrack: noop,
    syncChrome: noop,
    refreshTitleMount: noop,
    syncTitleDestinationMusic: noop,
    requestTitlePaint: noop,
    buildInspector: noop,
    INSPECT: false,
    reportError: (err) => { throw err; },
    manifest: titleManifest,
    sprites: titleSprites,
    singleImage: () => ({ src: '', format: 'png' }),
    childItems: () => [],
    titleLayout: { background: null },
    titleOps: (frame) => [{ op: 'sprite', frame }],
    renderer: {
      render: async (plan) => {
        if (plan.screen === 'title') titleRenders++;
        return 'painted';
      },
      present: () => {
        titlePresents++;
      },
    },
    buildTitleMenu: () => {
      c.titleMenu = createNativeTitleMenu({ hasCheckpoint: false, endings: [], deferTitleDismiss: true });
    },
    dispatchTitleKey: noop,
  });

  // The legacy shared host kept its GAME_PACK descriptor after the
  // session was retired (resetTitleState nulls it); packs 2-6 read their
  // pack from that persistent descriptor. Preserve it for non-pack-1
  // fixtures so packIdOf retains the pack through backToTitle.
  if (pack !== 1) {
    const liveSession = c.state.session.session;
    Object.defineProperty(c.state.session, 'session', {
      configurable: true,
      get: () => liveSession,
      set: () => {},
    });
  }

  // Wire titleBtn click listener as in src/app.js:15817
  c.titleBtn.addEventListener('click', () => {
    if (c.terminalOwnsCanvas() || c.hasTypedTerminalPending()) return;
    c.menuFromGame();
  });

  return {
    c,
    titlePresents: () => titlePresents,
    titleRenders: () => titleRenders,
  };
}

test('S21-R5B-01: menuFromGame returns to main menu without painting TitleFrame or advancing titleFrame', async () => {
  const h = fixture(1);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.titleFrame, 0);

  h.c.menuFromGame();
  await settle();

  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.titleMenu.state.view, 'main', 'loader5 destination is MenuFrame (main menu)');
  assert.equal(h.titlePresents(), 0, 'TitleFrame frame must not be presented on loader5 return');
  assert.equal(h.titleRenders(), 0, 'TitleFrame render must not be invoked on loader5 return');
  assert.equal(h.c.titleFrame, 0, 'title sprite counter must not advance on loader5 return');
});

test('S21-R5B-01: titleBtn click returns to main menu without painting TitleFrame or advancing titleFrame', async () => {
  const h = fixture(1);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.titleFrame, 0);

  h.c.titleBtn.click();
  await settle();

  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.titleMenu.state.view, 'main', 'loader5 destination is MenuFrame (main menu)');
  assert.equal(h.titlePresents(), 0, 'TitleFrame frame must not be presented on titleBtn click');
  assert.equal(h.titleRenders(), 0, 'TitleFrame render must not be invoked on titleBtn click');
  assert.equal(h.c.titleFrame, 0, 'title sprite counter must not advance on titleBtn click');
});

test('S21-R5B-01: genuine TitleFrame destination (mainMenu: false) still draws title and advances titleFrame', async () => {
  const h = fixture(1);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.titleFrame, 0);

  h.c.backToTitle();
  await settle();

  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.titleMenu.state.view, 'title', 'TitleFrame destination is splash');
  assert.equal(h.titlePresents(), 1, 'genuine TitleFrame return presents title frame');
  assert.equal(h.titleRenders(), 1, 'genuine TitleFrame return renders title ops');
  assert.equal(h.c.titleFrame, 1, 'genuine TitleFrame return advances titleFrame');
});

test('packs 2-6: backToTitle retains existing behavior', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack);
    h.c.backToTitle({ mainMenu: true });
    await settle();
    assert.equal(h.titlePresents(), 1, `pack ${pack} presents title frame`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-v01-b133-jitter-cadence.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-v01-b133-jitter-cadence", async () => {
      const settle = __imp_1_settle;
// Native evidence (libroomofprey1.arm32 + classes.dex):
// - _ZN18MIDASKernelManager9timerLoopEv 0x690ec (0x6913c adds r0,r0,#10; 0x69144..0x69224
//   fires when now + 10 > deadline)
// - timerCB 0x56874 (0x5687c MC_knlCurrentTime -> start; 0x56894 MainFrame_Process;
//   0x56898 MainFrame_Render; 0x568d0 MyTimer_setTimerAfterPaint)
// - MyTimer_setTimerAfterPaint 0x56778 (0x56780 now2; 0x56798..0x567dc delay = max(30, period - elapsed);
//   0x567d0 MC_knlSetTimer)
// - MainActivity$GameSurface.<init> DEX 0x3ca58 (setRenderMode(1) = RENDERMODE_CONTINUOUSLY)
//   and onDrawFrame DEX 0x3cf40 (pc 0x0031 NativeBridge.frame() once per GL vsync)
//
// Approved ROP1-B133 (S21-V01): period-50 owners run at a steady 20 fps (mean 50 ms) across
// 60, 90, 120 and 144 Hz displays with realistic rAF timestamp jitter, without 66/33 ms
// phase-edge alternation at 60 Hz or high-refresh speedup on 90/120/144 Hz.

const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createJitterCadenceHost({ workMs = 2, readCost = 0 } = {}) {
  let clock = 0;
  let menuOpen = false;
  const titleStamps = [];
  const menuStamps = [];
  const splashStamps = [];

  const session = new GameSession({
    gamePack: { id: 1 },
    mapsJson: {
      maps: [{
        id: 105,
        imageId: 0,
        musicId: 0,
        sprites: [],
        doors: [],
        zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(105);
  session.drainEffects();

  const c = createRop1HostContext( {
    GAME_PACK: { id: 1 },
    GAME_TICK_MS: 55,
    OPTION_FPS,
    OPTION_FPS_PERIODS,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    SPLASH_CADENCE_MS,
    SPLASH_COUNTER_LIMIT,
    TITLE_FRAME_COUNT: 41,
    splashTickDue,
    screen: 'title',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    splash: null,
    lastSplashTick: 0,
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    playtimeMs: 0,
    gameFrame: 0,
    titleFrame: 0,
    menuTickCount: 0,
    quickSaveGen: 0,
    quickSaveState: null,
    bgmEnabled: true,
    sfxEnabled: true,
    textRevealMode: 'basic',
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    choiceOwner: null,
    titleMenu: { state: { view: 'main' } },
    titleMount: null,
    rankingOverlay: null,
    exitOverlay: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 },
    gate: {
      next: 1,
      issue() { this.next += 1; return this.next; },
      isCurrent: token => token === c.request,
    },
    Date: { now: () => clock },
    performance: { now: () => clock },
    // Each host clock read in frameLoop (poll, callback start, completion,
    // MC_knlSetTimer arm) advances the same monotonic clock like a real
    // browser, instead of freezing every sample of one callback.
    gameTouchClock: () => {
      const value = clock;
      clock += readCost;
      return value;
    },
    requestAnimationFrame() {},
    audioOwner: {
      setVolume() {},
      stopBgm() {},
      markNativeRoomReturn() {},
      snapshot: () => ({ nativeRenderIntent: null }),
    },
    nativeMenu: {
      isOpen: () => menuOpen,
      open() { menuOpen = true; return true; },
      close() { menuOpen = false; return true; },
      syncExternal() {},
      snapshot: () => ({ epoch: 1, rev: 1, choiceRef: false }),
    },
    minimapController: { isOpen: () => false, isPainting: () => false, forceClose() {} },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false, reset() {} },
    processNativeTitleContinue: () => false,
    processNativeTitleReturn: () => false,
    processNativeTitleDismiss() {},
    pendingQuickSaveIsCurrent: () => false,
    isRoomIdle: snap => snap.wait === null,
    tickTimer() {},
    pauseTimer() {},
    resumeTimer() {},
    stopTimer() {},
    shouldResumeTimer: () => false,
    revalidateMenuOwnership() {},
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    processEffects() {},
    dialogueKeyOf: () => null,
    lastDialogueKey: null,
    portraits: { reset() {} },
    placedSprites: { reset() {} },
    lastPlacedMapId: null,
    revealShown: 0,
    pendingActions: [],
    menuRepaintWanted: null,
    lastPanelSig: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    transferDraft: null,
    useCursorArmed: false,
    retainedLiveRoute: 0,
    retainedNativeUseData: [],
    INSPECT: false,
    titleBtn: {},
    startBtn: {},
    nextBtn: {},
    pauseBtn: {},
    liveEl: {},
    notify() {},
    resetOverviewPresentation() {},
    closeSecondary() {},
    clearMenuDrafts() {},
    destroyMinigame() {},
    closeNativeMenuSilent() {},
    renderer: { invalidate() {} },
    focusCanvas() {},
    syncPlacedBank() {},
    lastMapId: 105,
    ensureTrack() {},
    trackKeyFor: () => null,
    detachChoiceOwner() {},
    hideFrameError() {},
    closeTitleMenuSilent() {},
    buildTitleMenu() {},
    syncTitleDestinationMusic() {},
    syncChrome() {},
    requestTitlePaint() {},
    requestMenuPaint() {},
    focusTitleSelection() {},
    pauseWithBoundary(error) { throw error; },
    reportError(error) { throw error; },
    splashOwnerTick: () => {
      splashStamps.push(clock);
      clock += workMs;
      return 'painted';
    },
    drawTitle: () => {
      titleStamps.push(clock);
      clock += workMs;
      return Promise.resolve('painted');
    },
    paintTitleMenuOverlay: () => {
      titleStamps.push(clock);
      clock += workMs;
      return Promise.resolve('painted');
    },
    renderGame: () => {
      if (menuOpen) menuStamps.push(clock);
      clock += workMs;
      return Promise.resolve('painted');
    },
  });

  return {
    c,
    titleStamps,
    menuStamps,
    splashStamps,
    setClock(t) { clock = t; },
    async poll(t) {
      clock = t;
      c.frameLoop(t);
      await settle();
    },
  };
}

function analyzeIntervals(stamps) {
  assert.ok(stamps.length >= 20, `expected at least 20 admitted frames, got ${stamps.length}`);
  const intervals = [];
  let alternations = 0;
  let hitches60 = 0;
  for (let i = 1; i < stamps.length; i += 1) {
    const dt = stamps[i] - stamps[i - 1];
    intervals.push(dt);
    if (dt < 42 || dt > 58) hitches60 += 1;
    if (i >= 2) {
      const prev = intervals[i - 2];
      if ((prev > 58 && dt < 42) || (prev < 42 && dt > 58)) alternations += 1;
    }
  }
  const mean = (stamps.at(-1) - stamps[0]) / (stamps.length - 1);
  return { intervals, mean, fps: 1000 / mean, hitches60, alternations };
}

test('S21-V01 / Approved ROP1-B133: 60 Hz jittered rAF timestamps keep a dead-steady 3-poll 50 ms cadence across vsync phases', async () => {
  const vsyncMs = 1000 / 60;
  // Sweep vsync anchor phases across the entire 16.67 ms interval (including 1.5 ms and 8.33 ms edges).
  for (let phaseIdx = 0; phaseIdx < 12; phaseIdx += 1) {
    const anchor = 1000 + (phaseIdx / 12) * vsyncMs;
    const rng = mulberry32(1000 + phaseIdx * 37);
    const h = createJitterCadenceHost({ workMs: 2 });
    h.c.lastTick = Math.trunc(anchor);
    h.c.frameLoop.nativeTimer = { period: 50, deadline: Math.trunc(anchor) + 50, busy: false, epoch: 0 };

    for (let k = 1; k <= 360; k += 1) {
      const jitter = (rng() * 2 - 1) * 1.8;
      await h.poll(Math.trunc(1000 + k * vsyncMs + jitter));
    }

    const stats = analyzeIntervals(h.titleStamps);
    assert.ok(stats.mean >= 49.5 && stats.mean <= 50.5,
      `phase=${phaseIdx}: expected ~50 ms mean at 60 Hz, got ${stats.mean.toFixed(2)} ms`);
    assert.equal(stats.alternations, 0,
      `phase=${phaseIdx}: expected 0 66/33 ms alternations at 60 Hz, got ${stats.alternations}`);
    assert.equal(stats.hitches60, 0,
      `phase=${phaseIdx}: expected 0 intervals outside [42, 58] ms at 60 Hz, got ${stats.hitches60}`);
  }
});

test('S21-V01 / Approved ROP1-B133: 60, 90, 120 and 144 Hz jittered rAF cadences average 50 ms (20 fps) without 66/33 alternation', async () => {
  for (const [displayHz, jitterAmp] of [[60, 1.8], [90, 1.4], [120, 1.2], [144, 1.0]]) {
    const vsyncMs = 1000 / displayHz;
    for (const ownerKind of ['title', 'notebook', 'splash']) {
      for (let phaseIdx = 0; phaseIdx < 6; phaseIdx += 1) {
        const anchor = 2000 + (phaseIdx / 6) * vsyncMs;
        const rng = mulberry32(displayHz * 100 + phaseIdx * 17 + ownerKind.length);
        const h = createJitterCadenceHost({ workMs: 2 });
        let stamps;
        if (ownerKind === 'title') {
          h.c.screen = 'title';
          h.c.lastTick = Math.trunc(anchor);
          h.c.frameLoop.nativeTimer = { period: 50, deadline: Math.trunc(anchor) + 50, busy: false, epoch: 0 };
          stamps = h.titleStamps;
        } else if (ownerKind === 'notebook') {
          h.c.screen = 'game';
          h.c.frameLoop.nativeTimer = { period: 55, deadline: Math.trunc(anchor) + 50, busy: false, epoch: 0 };
          h.c.commitNativeMenuOpen('options', false);
          assert.equal(h.c.frameLoop.nativeTimer.period, 50);
          stamps = h.menuStamps;
        } else {
          h.c.screen = 'splash';
          h.c.splash = createStartupSplash({ token: 1 });
          h.c.splash.notePaintSuccess(h.c.splash.counter);
          h.c.lastSplashTick = Math.trunc(anchor);
          h.c.frameLoop.nativeTimer = { period: 50, deadline: Math.trunc(anchor) + 50, busy: false, epoch: 0 };
          stamps = h.splashStamps;
        }

        const totalPolls = Math.round(displayHz * 8);
        for (let k = 1; k <= totalPolls; k += 1) {
          const jitter = (rng() * 2 - 1) * jitterAmp;
          await h.poll(Math.trunc(2000 + k * vsyncMs + jitter));
        }

        const stats = analyzeIntervals(stamps);
        assert.ok(stats.mean >= 49.4 && stats.mean <= 50.6,
          `${displayHz} Hz ${ownerKind} phase=${phaseIdx}: mean=${stats.mean.toFixed(2)} ms (${stats.fps.toFixed(2)} fps)`);
        assert.equal(stats.alternations, 0,
          `${displayHz} Hz ${ownerKind} phase=${phaseIdx}: expected 0 66/33 alternations, got ${stats.alternations}`);
      }
    }
  }
});

test('S21-V01 / Approved ROP1-B133: Hide/Show re-phasing at 60 Hz with jittered timestamps resumes steady 50 ms without hitches', async () => {
  const vsyncMs = 1000 / 60;
  const rng = mulberry32(4242);
  const h = createJitterCadenceHost({ workMs: 2 });
  h.c.lastTick = 1000;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };

  let tBase = 1000;
  for (let cycle = 0; cycle < 8; cycle += 1) {
    h.setClock(Math.trunc(tBase + cycle * 2.1));
    h.c.onAppHidden();
    tBase += 200;
    h.setClock(Math.trunc(tBase + cycle * 1.7));
    h.c.onAppVisible();

    const startIdx = h.titleStamps.length;
    for (let k = 1; k <= 120; k += 1) {
      const jitter = (rng() * 2 - 1) * 1.6;
      await h.poll(Math.trunc(tBase + k * vsyncMs + jitter));
    }
    tBase += 120 * vsyncMs + 50;

    // Steady-state intervals after the initial Show callback must not hitch at 60 Hz.
    const cycleStamps = h.titleStamps.slice(startIdx + 1);
    const stats = analyzeIntervals(cycleStamps);
    assert.equal(stats.hitches60, 0, `Show cycle ${cycle}: expected 0 hitches, got ${stats.hitches60}`);
    assert.equal(stats.alternations, 0, `Show cycle ${cycle}: expected 0 alternations, got ${stats.alternations}`);
    assert.ok(stats.mean >= 49.3 && stats.mean <= 50.7, `Show cycle ${cycle}: mean=${stats.mean.toFixed(2)} ms`);
  }
});

test('S21-V01: steady period-50 grid keeps the 30 ms completion/arm reservation floor under near-20 ms paint with advancing reads', async () => {
  // MyTimer_setTimerAfterPaint 0x56778 samples completion at 0x56780 and
  // clamps the rearm delay to >= 30 at 0x567dc..0x567e8; MC_knlSetTimer
  // 0x620cc samples the arm clock at 0x62104 and stores arm + delay at
  // 0x62128, so every reservation clears completion/arm + 30. timerLoop
  // 0x690ec admits only when now + 10 > deadline (0x6913c adds 10;
  // 0x69220/0x69224 still wait on equality). A grid boundary kept from a
  // grid-shifted scheduled start must clear the same floor, and the next
  // admission must not undo it with half-poll early admission.
  for (const readCost of [0.1, 0.5, 1]) {
    const h = createJitterCadenceHost({ workMs: 2, readCost });
    let clock = 0;
    let work = 2;
    const paints = [];
    h.c.gameTouchClock = () => {
      const value = clock;
      clock += readCost;
      return value;
    };
    const paint = () => {
      paints.push(clock);
      clock += work;
      return Promise.resolve('painted');
    };
    h.c.drawTitle = paint;
    h.c.paintTitleMenuOverlay = paint;
    h.c.lastTick = 1000;
    h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
    // Ordinary 60 Hz polls with light paint warm the real frameLoop onto
    // its steady grid; then a few callbacks do near-20 ms paint while
    // every clock read advances independently (fractional rAF samples).
    const vsyncMs = 1000 / 60;
    const floors = [];
    for (let k = 1; k <= 63; k += 1) {
      if (k > 60) work = readCost === 0.5 ? 22 : 21;
      clock = 1000.7 + k * vsyncMs;
      const before = paints.length;
      await h.poll(clock);
      if (paints.length > before && k > 60) {
        const timer = h.c.frameLoop.nativeTimer;
        const completed = Math.trunc(paints[paints.length - 1] + work);
        floors.push({ k, completed, deadline: timer.deadline, remaining: timer.deadline - completed });
      }
    }
    assert.ok(floors.length > 0, `readCost=${readCost}: expected heavy paints after warm-up`);
    for (const f of floors) {
      assert.ok(f.remaining >= 30,
        `readCost=${readCost} k=${f.k}: rearm must reserve >= 30 ms after completion (completed=${f.completed} deadline=${f.deadline})`);
    }
    // Approved ROP1-B266 (S18-01): a period-50 true floor waits for its pace boundary without look-ahead. Pace equals deadline here, so polls at deadline-10/-9 wait and deadline admits.
    const last = floors[floors.length - 1];
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.paceDeadline, timer.deadline, `readCost=${readCost}: true floor pace equals deadline`);
    const held = paints.length;
    // frameLoop re-samples gameTouchClock instead of using the rAF
    // argument, so steer the test clock itself for these extra polls.
    clock = timer.deadline - 10;
    await h.poll(clock);
    assert.equal(paints.length, held,
      `readCost=${readCost}: poll at deadline-10 must wait for the pace boundary (completed=${last.completed} deadline=${timer.deadline})`);
    clock = timer.deadline - 9;
    await h.poll(clock);
    assert.equal(paints.length, held,
      `readCost=${readCost}: poll at deadline-9 must wait for the pace boundary (completed=${last.completed} deadline=${timer.deadline})`);
    clock = timer.deadline;
    await h.poll(clock);
    assert.equal(paints.length, held + 1,
      `readCost=${readCost}: the pace boundary admits (completed=${last.completed} deadline=${timer.deadline})`);
  }
});

test('S21-V01 / Approved ROP1-B133: 60 s of 60 Hz polls with independently advancing clock samples keeps the absolute 50 ms grid', async () => {
  const vsyncMs = 1000 / 60;
  // A real host samples gameTouchClock separately at admission, callback
  // start, completion and MC_knlSetTimer rearm. The grid must not add those
  // sub-millisecond offsets to every boundary (MyTimer_setTimerAfterPaint
  // 0x56778 re-arms one owner; B133 keeps the approved steady 20 fps).
  for (const readCost of [0.1, 0.5]) {
    const rng = mulberry32(1000);
    const h = createJitterCadenceHost({ workMs: 2, readCost });
    h.c.lastTick = 1000;
    h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
    for (let k = 1; k <= 3600; k += 1) {
      const jitter = (rng() * 2 - 1) * 1.8;
      // Keep the fractional rAF timestamp: frameLoop truncates each host
      // sample, so a fractional poll advances the boundary phase.
      const sample = 1000 + k * vsyncMs + jitter;
      await h.poll(sample);
    }
    const stats = analyzeIntervals(h.titleStamps);
    assert.equal(stats.hitches60, 0,
      `readCost=${readCost}: period-50 grid must not drift off the vsync lattice (hitches=${stats.hitches60})`);
    assert.ok(stats.mean >= 49.5 && stats.mean <= 50.5,
      `readCost=${readCost}: steady period-50 mean must remain 50 ms; got ${stats.mean} ms`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-v02-blur-key-release.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-v02-blur-key-release", async () => {
      const settle = __imp_1_settle;
/**
 * Surface S21 round-15 regression: S21-V02 — Window focus loss (`blur` while
 * `document.hidden === false`) in Pack 1 releases held guest keys via the
 * `GameSurface.queueKey` FIFO without pausing or hiding.
 *
 * Native reference (`classes.dex` + `libroomofprey1.arm32`):
 * - `MainActivity.onWindowFocusChanged` (`classes.dex` `0x3dacc`): calls
 *   `super.onWindowFocusChanged` and `enterImmersiveMode()` on focus gain;
 *   focus loss itself pauses nothing and synthesizes no hide event.
 * - `MainActivity.dispatchKeyEvent` (`classes.dex` `0x3d574`): maps keycodes
 *   with `toWipiKey` (`pc 0x0015`) and checks `getAction()` (`pc 0x0020`):
 *   `ACTION_DOWN` (`0`) -> `type = 2`, every other action (including Android
 *   `InputDispatcher`'s focus-loss `ACTION_UP | FLAG_CANCELED`) -> `type = 3`,
 *   then calls `GameSurface.queueKey(type, wipiKey, repeatCount)` (`pc 0x002f`).
 * - `MainActivity$GameSurface.lambda$queueKey$2` (`classes.dex` `0x3cea8`):
 *   delivers `NativeBridge.key(3, wipiKey, param)` on the GL queue unless
 *   `!started`, `failed`, `guestPaused`, or `activityPauseRequested`.
 * - `onHandleEvent` (`0x5697c..0x56988`) -> `MainFrame_KeyReleased` (`0x4d94c`):
 *   dispatches `GameFrame_KeyReleased` (`0x3cfe4`, clearing `_bFastMotionSet`
 *   at `0x3d018`, `_lMouseCTime` at `0x3d024`, motion 2 at `0x3d06c`/`0x3d050`,
 *   and `_iKeyCode = -9999` at `0x3d048`/`0x3d064`) or `MiniGame_KeyReleased`
 *   (`0x53f20`, clearing `_lMouseCTime`/`_iKeyCode` at `0x53f5c..0x53f60` and
 *   stamping ID1 OK release grace at `0x53f6c..0x53fd8`).
 */

function createRoomHostFixture({ packId = 1 } = {}) {
  let clock = 1000;
  const session = new GameSession({
    mapsJson: {
      maps: [{
        id: 0,
        imageId: 0,
        musicId: 0,
        sprites: [],
        doors: [],
        zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 320, h: 206 } },
  });
  session.loadMap(0);
  session.drainEffects();
  session.gamePack = { id: packId };
  session.moveCursorImmediate(80, 100, 'test');
  session.nativeCursorInput = new NativeCursorInput(session.nativeDirectionKeys);

  const docListeners = {};
  const winListeners = {};
  const calls = { pauseBgm: 0, showRetries: 0, paints: 0 };
  const frame = packId === 1 ? createBusyFrame({ ready: () => c.screen !== 'loading' && !c.halt }) : null;
  const gesture = packId === 1 ? createGestureGate() : null;
  const nativeMenu = createNativeMenu();

  const winStub = {
    addEventListener: (type, fn) => { (winListeners[type] ??= []).push(fn); },
    removeEventListener() {},
    PointerEvent: class extends Event {
      constructor(type, init = {}) {
        super(type, init);
        this.pointerId = init.pointerId; this.clientX = init.clientX; this.clientY = init.clientY;
        this.button = init.button ?? 0; this.buttons = init.buttons ?? 0; this.isPrimary = init.isPrimary ?? true;
      }
    },
    KeyboardEvent: class extends Event {
      constructor(type, init = {}) { super(type, init); Object.assign(this, init); }
    },
  };
  const docStub = {
    hidden: false,
    defaultView: winStub,
    addEventListener: (type, fn) => { (docListeners[type] ??= []).push(fn); },
    removeEventListener() {},
  };
  const canvasStub = makeStubCanvas();
  canvasStub.ownerDocument = docStub;
  canvasStub.dispatchEvent = () => true;

  const c = createRop1HostContext({
    GAME_PACK: { id: packId },
    session,
    nativeMenu,
    NativeCursorInput,
    isRoomIdle,
    movePlayerCursor,
    resolveSceneLayout,
    describeCursor,
    maps: session.mapsById,
    sprites: new Map(),
    imageDimensions: { 0: { w: 320, h: 206 } },
    screen: 'game',
    request: 1,
    gate: { issue: () => 1, current: () => 1, isCurrent: (tok) => tok === c.request },
    doc: docStub,
    canvas: canvasStub,
    runtime: { document: docStub, window: winStub, pack1FrameDelivery: frame, pack1Gesture: gesture },
    ports: { pack1FrameDelivery: frame, pack1Gesture: gesture },
    lastSnap: session.snapshot(),
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    appHidden: false,
    nativeCursorOwner: null,
    choiceOwner: null,
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    pack1FrameDelivery: frame,
    pack1Gesture: gesture,
    pack1HostBoundary: { flush: () => {} },
    rankingOverlay: null,
    audioOwner: {
      snapshot: () => ({ ok: true, pending: false, held: false, bgmKey: 'bgm:1' }),
      pauseBgm: () => { calls.pauseBgm += 1; },
      deferBgmToRender: () => ({}),
    },
    ensureTrack: (_key, _tok, opts) => { if (opts?.retry) calls.showRetries += 1; },
    desiredTrackKey: () => 'bgm:1',
    isOptionsAudioHeld: () => false,
    pack1MinigameTrackKey: () => 'bgm:3',
    minimapController: { isOpen: () => false },
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingQuickSaveIsCurrent: () => false,
    quickSaveState: null,
    timerRun: { running: true, minutes: 5, remainingMs: 300000, endsAt: 301000 },
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    playtimeMs: 0,
    lastPlaytimeTick: 1000,
    lastTick: 1000,
    lastMenuTick: 1000,
    lastQuickRetry: 0,
    gameTickMs: 55,
    TITLE_CADENCE_MS: 50,
    gameFrame: 0,
    lastMapId: 0,
    lastDialogueKey: null,
    dialogueKeyOf: () => null,
    portraits: { reset() {} },
    syncPlacedBank() {},
    trackKeyFor: () => 'bgm:1',
    armedCombineSlot: null,
    transferDraft: null,
    resetOverviewPresentation() {},
    syncChrome() {},
    hideFrameError() {},
    processNativeTitleReturn: () => false,
    tickTimer() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    processEffects() {},
    notify(err) { throw new Error(String(err)); },
    pauseWithBoundary(err) { throw err; },
    reportError(err) { throw err; },
    renderGame: async () => { calls.paints += 1; },
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    document: docStub,
    window: winStub,
  });
  // The chrome/frame-loop lanes installed by createRop1HostContext have
  // already registered the real visibilitychange/pagehide/pageshow and
  // window blur/focus lifecycle listeners on the stubs above. Mirror the
  // fixture audio owner into runtime/ports (lanes resolve runtime-first).
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.audioOwner = c.audioOwner; } catch { /* frozen bucket */ }
  }
  c.frameLoop.nativeTimer = { period: 55, deadline: 1055, busy: false, epoch: 0 };

  return {
    c,
    session,
    frame,
    gesture,
    calls,
    docListeners,
    winListeners,
    setClock(ms) { clock = ms; },
    getClock() { return clock; },
    fireWindow(type, event = { type }) {
      // src/app.js captures hadEnterKeyDown before retirePhysicalKeys()
      // (15275); the modular lane retires first and re-reads the set at
      // delivery. Restore the pre-blur physical note after firing so the
      // queued delivery observes the same keyboard identity ingress saw.
      const before = type === 'blur' ? [...(frame?.physicalKeys ?? [])] : [];
      for (const fn of winListeners[type] ?? []) fn(event);
      for (const key of before) frame?.notePhysicalKey?.('keydown', key);
    },
    fireDocument(type, hidden) {
      if (hidden !== undefined) { c.document.hidden = hidden; docStub.hidden = hidden; }
      for (const fn of docListeners[type] ?? []) fn({ type });
    },
    async stepFrame(ms) {
      clock = ms;
      c.frameLoop(ms);
      await settle();
    },
  };
}

test('S21-V02: visible window blur in Pack 1 releases held room movement key without pausing clocks or BGM', async () => {
  for (const nativeKey of [null, 54]) {
    const h = createRoomHostFixture({ packId: 1 });
    const { c, session, calls } = h;
    const input = session.nativeCursorInput;
    const expectedRaw = nativeKey ?? -4;

    // Hold right direction (ArrowRight = -4 or Digit6 = 54) across >500ms so
    // Cursor_MoveAndCheck (0x3162c) enters fast motion (_bFastMotionSet = 1).
    c.moveSessionCursor(1, 0, false, nativeKey);
    assert.equal(input.directionKeys.currentRawKey, expectedRaw);

    await h.stepFrame(1060);
    await h.stepFrame(1600);
    const xBeforeBlur = session.snapshot().cursor.x;
    assert.ok(xBeforeBlur > 80, 'held direction moved cursor right before blur');
    assert.equal(input.directionKeys.fastMotionSet, true, 'fast motion engaged past 500ms');

    // Window loses focus while page stays visible (Alt+Tab / clicking another window):
    // MainActivity.onWindowFocusChanged (0x3dacc) pauses nothing; InputDispatcher's
    // cancelled UP enters MainActivity.dispatchKeyEvent (0x3d574) -> type 3 ->
    // GameFrame_KeyReleased (0x3cfe4).
    h.setClock(1620);
    h.fireWindow('blur', { type: 'blur' });

    assert.equal(c.appHidden, false, 'visible blur must not mark appHidden');
    assert.equal(c.timerRun.running, true, 'visible blur must not pause gas timer');
    assert.equal(c.retainedNativePlaytimePaused, false, 'visible blur must not pause playtime');
    assert.equal(calls.pauseBgm, 0, 'visible blur must not pause BGM');
    assert.equal(input.directionKeys.currentRawKey, null, 'NativeDirectionKeyState currentRawKey cleared');
    assert.equal(input.key, null, 'GameFrame_KeyReleased clears _iKeyCode');
    assert.equal(input.directionKeys.currentDownTime, 0, '_lMouseCTime cleared');
    assert.equal(input.directionKeys.fastMotionSet, false, '_bFastMotionSet cleared');

    // Game continues running while unfocused: cursor must stay still, never
    // marching to the map edge while the player releases the key outside.
    await h.stepFrame(1680);
    await h.stepFrame(1750);
    h.fireWindow('focus', { type: 'focus' });
    await h.stepFrame(1820);
    assert.equal(session.snapshot().cursor.x, xBeforeBlur, 'cursor stays stopped after visible blur');
    assert.equal(calls.showRetries, 0, 'focus gain after visible blur does not replay Show BGM');
  }

  // Also verify dialogue direction release (Approved ROP1-B06) on visible blur,
  // while completed B90 short taps (pendingRelease=true) survive untouched.
  const hDialogue = createRoomHostFixture({ packId: 1 });
  hDialogue.c.moveSessionCursor(-1, 0, false, null);
  hDialogue.session.wait = 'dialogue';
  hDialogue.fireWindow('blur', { type: 'blur' });
  assert.equal(hDialogue.session.nativeCursorInput.directionKeys.currentRawKey, null,
    'dialogue-held direction also releases on visible blur');

  const hTap = createRoomHostFixture({ packId: 1 });
  hTap.c.moveSessionCursor(1, 0, false, null);
  hTap.c.releaseNativeRoomKey('right');
  assert.equal(hTap.session.nativeCursorInput.pendingRelease, true, 'B90 tap already lifted before blur');
  const xBeforeTapStep = hTap.session.snapshot().cursor.x;
  hTap.fireWindow('blur', { type: 'blur' });
  assert.equal(hTap.session.nativeCursorInput.pendingRelease, true, 'already-lifted B90 tap is not cancelled');
  await hTap.stepFrame(1060);
  assert.equal(hTap.session.snapshot().cursor.x, xBeforeTapStep + 6, 'B90 tap steps once');
  assert.equal(hTap.session.nativeCursorInput.directionKeys.currentRawKey, null, 'and ends hold');
});

test('S21-V02: visible window blur releases Pack 1 minigame held keys without deactivating or breaking B113/touch holds', () => {
  // 1. ID3 slate held direction stops on visible blur while minigame stays active.
  const hSlate = createRoomHostFixture({ packId: 1 });
  let slateClock = 2000;
  const slateSession = new MiniGameSession({ id: 3 });
  slateSession.dispatch({ type: 'confirm' });
  const slateCtl = createMiniGameController(slateSession, {
    nativeKeyRender: true,
    now: () => slateClock,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  hSlate.c.mg = { id: 3, controller: slateCtl };
  slateCtl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight' });
  slateClock = 2060;
  slateCtl.step();
  assert.equal(slateCtl._nativeSlateKeyHeld, true);
  const slateBefore = slateSession.snapshot().offsetX;

  hSlate.fireWindow('blur', { type: 'blur' });
  assert.equal(slateCtl.active, true, 'visible blur keeps minigame active');
  assert.equal(slateCtl._nativeSlateKeyHeld, false, 'ID3 slate direction hold cleared');
  assert.equal(slateCtl._pendingNativeKey, null, 'consumed ID3 direction latch cleared');
  slateClock = 2120;
  slateCtl.step();
  assert.equal(slateSession.snapshot().offsetX, slateBefore, 'slate stops moving on subsequent frames');
  slateCtl.destroy();

  // 2. ID1 dryer keyboard hold releases with warm cooldown grace on visible blur,
  //    while a touch-owned ID1 dryer hold is NOT cancelled by visible blur, and
  //    Approved ROP1-B113 Hide/Show rules remain intact.
  const hDryer = createRoomHostFixture({ packId: 1 });
  let dryerClock = 5000;
  const dryerSession = new MiniGameSession({ id: 1 });
  dryerSession.dispatch({ type: 'confirm' });
  const dryerCtl = createMiniGameController(dryerSession, {
    nativeDryerInput: true,
    gesture: hDryer.gesture,
    now: () => dryerClock,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  hDryer.c.mg = { id: 1, controller: dryerCtl };

  dryerCtl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  dryerClock = 5600;
  dryerCtl.step();
  assert.notEqual(dryerSession.snapshot().holding, null, 'keyboard Enter holds dryer heat');

  dryerClock = 5650;
  hDryer.fireWindow('blur', { type: 'blur' });
  assert.equal(dryerCtl.active, true, 'visible blur does not deactivate ID1 dryer');
  assert.equal(dryerSession.snapshot().holding, null, 'keyboard dryer hold released on visible blur');
  assert.equal(dryerCtl._pendingNativeKey, null);

  // Touch-owned dryer hold (pointerdown tracked in gesture gate, no keyboard Enter):
  dryerClock = 6000;
  dryerCtl.notePointerDown(1, { x: 40, y: 120, isPrimary: true });
  dryerCtl.press(0);
  assert.notEqual(dryerSession.snapshot().holding, null, 'touch hold active');
  dryerClock = 6200;
  hDryer.fireWindow('blur', { type: 'blur' });
  assert.notEqual(dryerSession.snapshot().holding, null, 'visible blur does not cancel touch-owned dryer hold');

  // Real Hide (visibilitychange -> hidden) still flushes touch + runs B113:
  dryerClock = 6400;
  hDryer.fireDocument('visibilitychange', true);
  assert.equal(dryerCtl.active, false, 'real Hide deactivates minigame');
  assert.equal(dryerSession.snapshot().holding, null, 'Hide flushes/releases hold per v6/B113');
  dryerCtl.destroy();
});

test('S21-V02: visible blur honors S21-01 nativeInputHold busy-frame FIFO and drops queued release if Hide arrives first', async () => {
  // Case A: visible blur during S21-01 nativeInputHold waits behind hold, then releases key.
  const hHold = createRoomHostFixture({ packId: 1 });
  const inputA = hHold.session.nativeCursorInput;
  hHold.c.moveSessionCursor(1, 0, false, null);
  await hHold.stepFrame(1060);
  assert.equal(inputA.directionKeys.currentRawKey, -4);

  const holdOwnerA = hHold.frame.begin();
  hHold.c.frameLoop.nativeInputHold = { frame: hHold.frame, owner: holdOwnerA };

  hHold.fireWindow('blur', { type: 'blur' });
  assert.equal(hHold.frame.busy, true, 'S21-01 input hold remains active');
  assert.equal(inputA.directionKeys.currentRawKey, -4,
    'queued key release waits behind midas_mutex / busy frame instead of mutating mid-callback');

  hHold.frame.finish(holdOwnerA);
  hHold.c.releaseNativeInputHold();
  assert.equal(inputA.directionKeys.currentRawKey, null,
    'queued cancelled key-up delivers as soon as S21-01 input hold finishes');
  assert.equal(hHold.c.appHidden, false);

  // Case B: visible blur followed by Hide while S21-01 hold is still active:
  // pauseRequested drops queued key-up (DEX lambda$queueKey$2 0x3ced0) so B113/B81
  // Hide owns the state transition cleanly (admitted non-direction room key survives!).
  const hHideWins = createRoomHostFixture({ packId: 1 });
  const inputB = hHideWins.session.nativeCursorInput;
  assert.equal(inputB.queueKey({ kind: 'reset', nativeKey: 49, startedAt: 1000 }), true);

  const holdOwnerB = hHideWins.frame.begin();
  hHideWins.c.frameLoop.nativeInputHold = { frame: hHideWins.frame, owner: holdOwnerB };

  hHideWins.fireWindow('blur', { type: 'blur' });
  hHideWins.fireDocument('visibilitychange', true);
  assert.equal(hHideWins.frame.pauseRequested, true);
  assert.equal(hHideWins.frame.guestPaused, false, 'Hide still deferred behind S21-01 hold');

  hHideWins.frame.finish(holdOwnerB);
  hHideWins.c.releaseNativeInputHold();
  assert.equal(hHideWins.frame.guestPaused, true, 'Hide delivered once hold finishes');
  assert.equal(inputB.directionKeys.currentRawKey, 49, 'L23-INT-01 non-direction key preserved across Hide');
  assert.equal(inputB.pendingRelease, false, 'queued blur key-up was dropped by pauseRequested before Hide');
});

test('S21-V02: Packs 2-6 behaviour stays unchanged', () => {
  for (const packId of [2, 3, 4, 5]) {
    const h = createRoomHostFixture({ packId });
    h.session.nativeCursorInput.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 1000 });
    h.fireWindow('blur', { type: 'blur' });
    assert.equal(h.c.appHidden, false, `Pack ${packId} visible blur still skips Hide`);
    assert.equal(h.session.nativeCursorInput.directionKeys.currentRawKey, -4,
      `Pack ${packId} is untouched by Pack 1 S21-V02 fix`);
  }
  for (const packId of [6]) {
    const h = createRoomHostFixture({ packId });
    h.fireWindow('blur', { type: 'blur' });
    assert.equal(h.c.appHidden, true, `Pack ${packId} keeps legacy blur-hide`);
  }
});

class TestInputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [name, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(name)) {
        Object.defineProperty(this, name, { value });
      }
    }
  }
}

// Production pack-1 ingress: the busy-frame capture FIFO runs before
// bindPackHostInput's capture listener, and the minigame view routes
// replayed key events to the real controller. Window focus loss goes through
// the shipped lifecycle listeners and releasePack1KeysOnVisibleBlur.
function createBlurInputHarness() {
  const h = createRoomHostFixture({ packId: 1 });
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(session, {
    nativeDryerInput: true, gesture: h.gesture, now: () => 5000,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  h.c.mg = { id: 1, controller: ctl };
  const document = new EventTarget();
  document.hidden = false;
  document.defaultView = { KeyboardEvent: TestInputEvent, PointerEvent: TestInputEvent };
  h.c.document = document;
  installBusyFrameInput({ owner: document, frame: h.frame, isGuestKey: () => true,
    pointerTarget: () => null });
  h.c.installHostGestureBoundary = () => ({ flush() {} });
  h.c.observeHostLayout = () => ({ sample() {} });
  // Keep the fixture canvas stub: lifecycle docOf resolves through its
  // ownerDocument, while bindPackHostInput below binds the harness
  // document target explicitly through the lanes' document seam.
  h.c.keyActionFor = () => ({ action: 'confirm' });
  /* real modular Pack-1 lane already installed on the context */
  h.c.bindPackHostInput(h.gesture, h.c.pack1InputLive, () => null, () => {});
  document.addEventListener('keydown', e => ctl.routeKeyEvent(e));
  document.addEventListener('keyup', e => ctl.routeKeyUp(e));
  return { h, session, ctl, document };
}

test('S21-V02: an Enter DOWN captured behind a busy frame releases on visible blur despite a tracked pointer', () => {
  const { h, session, ctl, document } = createBlurInputHarness();
  // An unrelated finger is still down; it must not turn the keyboard hold
  // into a touch-owned hold (dispatchKeyEvent 0x3d574 queues the raw key;
  // MiniGame_KeyReleased 0x53f20 clears the held key regardless of touch).
  ctl.notePointerDown(1, { x: 0, y: 0, isPrimary: true });
  assert.equal(session.snapshot().holding, null);
  const owner = h.frame.begin();
  document.dispatchEvent(new TestInputEvent('keydown', { key: 'Enter', code: 'Enter' }));
  assert.equal(ctl._pendingNativeKey, null, 'busy-frame capture defers the DOWN');
  h.fireWindow('blur', { type: 'blur' });
  h.frame.finish(owner);
  assert.equal(session.snapshot().holding, null,
    'the replayed keyboard DOWN is keyboard identity, so the cancelled UP releases its hold');
  assert.equal(ctl._pendingNativeKey, null);
  ctl.destroy();
});

test('S22-01: visible blur cancels a held minigame key queued behind a released tap', () => {
  // InputDispatcher cancels EVERY physically held key on window-focus loss
  // (ACTION_UP | FLAG_CANCELED); MainActivity.dispatchKeyEvent (classes.dex
  // 0x3d574 pc 0x0020..0x0033) maps each to guest event 3, and
  // MiniGame_KeyReleased (0x53f20, clearing _iKeyCode at 0x53f5c..0x53f60)
  // ends the hold. Approved ROP1-B45 keeps a sub-frame tap latched with
  // _pendingNativeKeyReleased=true, and ROP1-B130 queues a second key while
  // that tap is retained; the blur must release the queued hold as well.
  const hSlate = createRoomHostFixture({ packId: 1 });
  let slateClock = 2000;
  const slateSession = new MiniGameSession({ id: 3 });
  const slateCtl = createMiniGameController(slateSession, {
    nativeKeyRender: true, autoStart: false, now: () => slateClock,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  hSlate.c.mg = { id: 3, controller: slateCtl };
  assert.equal(slateSession.snapshot().popup, 0, 'slate instructions popup open');
  slateCtl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  slateCtl.step();
  assert.equal(slateSession.snapshot().popup, -1, 'slate interaction active');
  // Layer tap '0' inside the frame (released, retained by B45) and ArrowLeft
  // held in the same frame (queued by B130).
  slateCtl.routeKeyEvent({ key: '0', code: 'Digit0' });
  slateCtl.routeKeyUp({ key: '0', code: 'Digit0' });
  assert.equal(slateCtl._pendingNativeKeyReleased, true, 'sub-frame tap retained');
  slateCtl.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
  const slateTail = slateCtl._queuedNativeKeys[slateCtl._queuedNativeKeys.length - 1];
  assert.equal(slateTail.released, false, 'ArrowLeft queued while still down');
  const slateStart = slateSession.snapshot().positions[1].x;
  hSlate.fireWindow('blur', { type: 'blur' });
  assert.equal(slateTail.released, true, 'visible blur cancels the queued hold');
  assert.equal(slateTail.slateKeyHeld, false, 'queued slate hold ends');
  slateClock = 2060;
  slateCtl.step();
  assert.equal(slateCtl._nativeSlateKeyHeld, false, 'promoted key is not held');
  assert.equal(slateSession.snapshot().positions[1].x, slateStart,
    'promotion frame does not move the slate');
  slateClock = 2120;
  slateCtl.step();
  assert.equal(slateSession.snapshot().positions[1].x, slateStart - 1,
    'cancelled key moves the slate at most one step');
  slateClock = 2180;
  slateCtl.step();
  assert.equal(slateSession.snapshot().positions[1].x, slateStart - 1,
    'no unattended sliding after the cancelled release');
  slateCtl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  slateCtl.step();
  assert.equal(slateCtl.finished, true, 'Escape exits the slate');
  assert.equal(slateSession.snapshot().result?.outcome, 'return');
  slateCtl.destroy();

  // Doorlock ID4: wrong-attempt Enter tap + held ArrowUp, then visible blur.
  // The failure popup 3 must acknowledge on Escape instead of wedging.
  const hLock = createRoomHostFixture({ packId: 1 });
  let lockClock = 3000;
  const lockSession = new MiniGameSession({ id: 4 });
  const lockCtl = createMiniGameController(lockSession, {
    nativeKeyRender: true, autoStart: false, now: () => lockClock,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  hLock.c.mg = { id: 4, controller: lockCtl };
  lockCtl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  lockCtl.step();
  lockCtl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  lockCtl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  assert.equal(lockCtl._pendingNativeKeyReleased, true, 'wrong-attempt tap retained');
  lockCtl.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
  const lockTail = lockCtl._queuedNativeKeys[lockCtl._queuedNativeKeys.length - 1];
  assert.equal(lockTail.released, false, 'ArrowUp queued while still down');
  hLock.fireWindow('blur', { type: 'blur' });
  assert.equal(lockTail.released, true, 'visible blur cancels the queued ArrowUp');
  lockClock = 3060;
  lockCtl.step();
  assert.equal(lockSession.snapshot().popup, 3, 'wrong attempt shows failure popup 3');
  lockCtl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  lockCtl.step();
  assert.equal(lockCtl.finished, true, 'Escape acknowledges the failure popup');
  assert.equal(lockSession.snapshot().result?.outcome, 'failure');
  lockCtl.destroy();
});

test('S22-02: visible blur releases room directions on every non-idle wait and latches unseen idle taps', async () => {
  // Android's focus-loss ACTION_UP | FLAG_CANCELED becomes guest event 3 on
  // the same host-to-guest path as an in-window key lift:
  // MainActivity.dispatchKeyEvent (classes.dex 0x3d574 pc 0x0020..0x0033) ->
  // GameFrame_KeyReleased (0x3cfe4). This path must follow releaseNativeRoomKey
  // (Approved ROP1-B06: drop a held direction on ANY non-idle wait) and the
  // idle B90/B123 latch, instead of only handling dialogue.
  for (const wait of ['camera', 'cursor', 'delay', 'popup', 'fade', 'shake',
    'effect', 'select', 'yield', 'loader']) {
    const h = createRoomHostFixture({ packId: 1 });
    h.c.moveSessionCursor(1, 0, false, null);
    const input = h.session.nativeCursorInput;
    assert.equal(input.directionKeys.currentRawKey, -4, `${wait}: direction held before blur`);
    h.session.wait = wait;
    h.fireWindow('blur', { type: 'blur' });
    assert.equal(input.directionKeys.currentRawKey, null,
      `${wait}: visible blur releases the held direction`);
    assert.equal(input.key, null, `${wait}: GameFrame_KeyReleased clears _iKeyCode`);
  }

  // An idle press no Process has seen is latched for the next tick
  // (Approved ROP1-B90) instead of being force-dropped.
  const hTap = createRoomHostFixture({ packId: 1 });
  hTap.c.moveSessionCursor(1, 0, false, null);
  const input = hTap.session.nativeCursorInput;
  assert.equal(input.keySeenByProcess, false, 'press not yet seen by Process');
  const xBefore = hTap.session.snapshot().cursor.x;
  hTap.fireWindow('blur', { type: 'blur' });
  assert.equal(input.pendingRelease, true, 'unseen idle direction latches its release');
  assert.equal(input.directionKeys.currentRawKey, -4, 'latched hold keeps the raw key until Process');
  await hTap.stepFrame(1060);
  assert.equal(hTap.session.snapshot().cursor.x, xBefore + 6, 'latched tap steps once');
  assert.equal(input.directionKeys.currentRawKey, null, 'and ends the hold');
  assert.equal(input.pendingRelease, false);

  // A hidden document is a real Hide, not a visible-blur cancellation.
  const hHidden = createRoomHostFixture({ packId: 1 });
  hHidden.c.moveSessionCursor(1, 0, false, null);
  hHidden.session.wait = 'camera';
  hHidden.c.document.hidden = true;
  hHidden.c.releasePack1KeysOnVisibleBlur({ type: 'blur' });
  assert.equal(hHidden.session.nativeCursorInput.directionKeys.currentRawKey, -4,
    'a hidden document skips the visible-blur release');
});

test('S21-V02: Hide retires physical-key state so a later touch-only dryer hold survives visible blur', () => {
  const { h, session, ctl, document } = createBlurInputHarness();
  document.dispatchEvent(new TestInputEvent('keydown', { key: 'Enter', code: 'Enter' }));
  assert.notEqual(session.snapshot().holding, null, 'keyboard Enter holds dryer heat');
  h.fireDocument('visibilitychange', true);
  assert.equal(session.snapshot().holding, null, 'Hide releases the keyboard hold (B113)');
  // The key-up happens in another window while the page is hidden: the
  // native queue drops it (lambda$queueKey$2 0x3cea8 checks guestPaused),
  // so no later release may be inferred from a stale physical-key set.
  document.dispatchEvent(new TestInputEvent('keyup', { key: 'Enter', code: 'Enter' }));
  h.fireDocument('visibilitychange', false);
  // GameSurface.onDrawFrame (DEX 0x3cfac) delivers the queued Show only on
  // the next GL frame; the guest stays paused until then.
  h.frame.retry();
  assert.equal(h.frame.guestPaused, false, 'Show delivered');
  assert.equal(ctl.active, true, 'minigame resumed');
  ctl.notePointerDown(2, { x: 40, y: 120, isPrimary: true });
  ctl.press(0);
  assert.notEqual(session.snapshot().holding, null, 'new touch hold is active');
  h.fireWindow('blur', { type: 'blur' });
  assert.notEqual(session.snapshot().holding, null,
    'visible blur has no held keyboard key to cancel, so the touch-only hold survives');
  ctl.destroy();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
