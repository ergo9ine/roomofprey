// Consolidated unit suite (6 source files): tests/unit/rop2/rop2-native-p1.test.js
import { setActiveRoP2PatchPolicy as __p2StrictSet, STRICT_ORIGINAL_ROP2_POLICY as __p2StrictPol } from '../../../src/packs/rop2/domain/patches/policy.js';
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { createRoP2Boot, rop2SceneBackdropId } from '../../../src/packs/rop2/adapters/boot.js';
import { createRop2FrameLoopHost } from '../../../src/packs/rop2/adapters/frame-loop.js';
import { createRop2InputRouterHost } from '../../../src/packs/rop2/adapters/input-router.js';
import { createRop2MinigamesHost, mountRop2Minigame } from '../../../src/packs/rop2/adapters/minigames.js';
import { createRop2RunLifecycleHost } from '../../../src/packs/rop2/adapters/run-lifecycle.js';
import { createRop2SaveFlowsHost } from '../../../src/packs/rop2/adapters/save-flows.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { createRop2WorldInputHost } from '../../../src/packs/rop2/adapters/world-input.js';
import { restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/domain/cadence.js';
import { createCursorBlock, cursorProcCursor, cursorSetNextMove, mapSetEvtSmoothCamera, procCameraMove } from '../../../src/packs/rop2/domain/camera.js';
import { cursorInitRoP2, cursorOkMotionBusyRoP2, cursorSetMotRoP2, cursorVisualAfterRefreshRoP2, cursorVisualInitRoP2, cursorVisualMoveRoP2, cursorVisualPressRoP2, cursorVisualReleaseRoP2, hitTestRoP2, resolveWorldTapRoP2, ROP2_EDGE_NONE, ROP2_EVENT_NONE, rop2DpRect, rop2MapViewRect } from '../../../src/packs/rop2/domain/cursor.js';
import { POPUP_VALUE, TIMED_SLOTS } from '../../../src/packs/rop2/domain/minigames/contract.js';
import { createMiniGame, KEY, stepMiniGame } from '../../../src/packs/rop2/application/minigames/index.js';
import * as rules from '../../../src/packs/rop2/application/minigames/index.js';
import { createRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
import { decodeRunSave, encodeRunSave } from '../../../src/packs/rop2/domain/saves.js';
import { decodeRoP2Function, decodeRoP2FunctionBytes, loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { hexToBytes } from '../../../src/platform/classic/opening.js';
import * as rop2Sky from '../../../src/packs/rop2/domain/sky.js';
import { createRoP2CameraFx } from '../../../src/packs/rop2/domain/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { describeRoP2CollectionDraw, paintRoP2CollectionPlan, ROP2_COLLECTION_CHAR_HEADER, ROP2_COLLECTION_DSC, ROP2_COLLECTION_ENDMENU, ROP2_COLLECTION_HEADER, ROP2_COLLECTION_MAIN, ROP2_COLLECTION_POPUP } from '../../../src/packs/rop2/presentation/render/collection.js';
import { cameraFxHidesRoom, paintCameraFxOverlay, paintMapDrawEffect, planCameraFxOverlays, planPinLight } from '../../../src/packs/rop2/presentation/render/effects.js';
import { createMenuElement, describeRoP2MenuDraw, hfWidth, menuCurPage, menuEntriesOnPage, menuLinePerPage, menuMaxLine, menuShiftCurSel, menuShiftRow, menuStartIdx, paintRoP2Menu, ROP2_LEAF_GEOMETRY, ROP2_MENU_GEOMETRY, roP2Text, setMenuPage, validateRoP2MenuAssets } from '../../../src/packs/rop2/presentation/render/menu.js';
import { describeRoP2MinigameDraw } from '../../../src/packs/rop2/presentation/render/minigame.js';
import { rop2Css565 } from '../../../src/packs/rop2/presentation/render/prim565.js';
import { paintRoP2QuickMenu } from '../../../src/packs/rop2/presentation/render/quick-menu.js';
import { planTimerHud, roP2TimerReadout } from '../../../src/packs/rop2/presentation/render/room.js';
import { describeRoP2OptMenuDraw, paintRoP2SecondaryPlan } from '../../../src/packs/rop2/presentation/render/secondary.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text, rop2HfGetWidth, rope2TextWidth } from '../../../src/packs/rop2/presentation/render/text.js';
import { rop2DrawWalk, rop2NativeLineCount, rop2NextLen, rop2NextWord, rop2OpenTextBox, rop2TextBoxDrawPlan, rop2TextBoxKey, rop2TextBoxPageCount, rop2TextBoxTick } from '../../../src/packs/rop2/presentation/render/textbox.js';
import { describeRoP2ConfirmDraw, describeRoP2StartMenuDraw, paintRoP2TitlePlan, ROP2_CONFIRM_POPUP, ROP2_START_MENU, ROP2_TITLE_LCD } from '../../../src/packs/rop2/presentation/render/title.js';
import { describeRoP2WorldSavePopupDraw, paintRoP2WorldSavePopup, ROP2_WORLD_SAVE_POPUP, rop2WorldSavePopupGeom } from '../../../src/packs/rop2/presentation/render/world-save.js';
import { keywordSwitchEnabled, loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2AcquisitionAdapter } from '../../../src/packs/rop2/adapters/ui/acquisition.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel, paintRoP2HostSubTitle } from '../../../src/packs/rop2/adapters/ui/backdrop.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/adapters/ui/collection-hub.js';
import { createRoP2SelectAdapter } from '../../../src/packs/rop2/adapters/ui/select.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { createRoP2KeyLatch, ROP2_GF_DEFERRED_KEYS, rop2CursorMoveStep, rop2GameFrameKeyGate, rop2GameFrameKeyPressed, rop2GameFrameKeyProcTail, rop2GameFrameKeyReleased, rop2MiniGameKeyPressed, rop2MiniGameKeyReleased, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/presentation/ui/key-latch.js';
import { ROP2_ANDROID_TO_WIPI, ROP2_KEY, ROP2_NOKEY, rop2BrowserKeyIntent, rop2IsDirectionKey, rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/presentation/ui/keys.js';
import { charRowAt, createRoP2NativeMenu, inCancel, keywordCatAt, keywordCellAt, profileCellAt, slotAt, stripTabAt, topTabAt } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { createRoP2QuickMenu, openRoP2QuickMenu, ROP2_QM_STATE, ROP2_QUICKMENU_TOTAL, rop2QuickMenuFrame, rop2QuickMenuKey, rop2QuickMenuTap } from '../../../src/packs/rop2/presentation/ui/quick-menu.js';
import { alphaFraction, assertAlpha255, assertAlphaPct } from '../../../src/platform/primitives/alpha-domains.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { hitTestRoP2IdleBottom, ROP2_HUD_DESCRIPTOR } from '../../../src/platform/classic/native-hud.js';
import { LCD_H, LCD_W, makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalPolicy(fn) {
  __p2StrictSet(__p2StrictPol);
  try {
    return fn();
  } finally {
    __p2StrictSet(null);
  }
}

async function withStrictOriginalPolicyAsync(fn) {
  __p2StrictSet(__p2StrictPol);
  try {
    return await fn();
  } finally {
    __p2StrictSet(null);
  }
}

const HOST_SOURCE_BASE = new URL('src/packs/rop2/adapters/', new URL('../', __TESTS_URL));
const hostSourceCache = new Map();

function readHostSource(name) {
  if (!hostSourceCache.has(name)) {
    hostSourceCache.set(name, fs.readFileSync(new URL(name, HOST_SOURCE_BASE), 'utf8'));
  }
  return hostSourceCache.get(name);
}

// --- tests/rop2-audit-F5-host-followup.test.js ---
await __suiteDescribe("rop2-audit-F5-host-followup", async () => {
/** JOB P2-F5 proof — the pack-2 host follow-up: the hunks the four audit
 *  fix batches could not apply because they did not own the files.
 *  Proves each landed hunk by STATE, PIXELS (software canvas / recorded ops)
 *  or SOURCE PIN of the app.js seam (the pack-2 host cannot execute under
 *  node, so its wiring is pinned to the freshly re-read text — the F1 lane's
 *  own convention — and every runnable half is proven for real).
 *
 *  ids (finding → hunk):
 *   F3 HUNK A    paintRoP2MiniFrame live-word + roomTimer feed; i/IMG_SPACE art
 *   F2 deferred  rop2AdvanceDialogueTap OK-to-complete (EventMgr_keyPressedInTextBox @0x3d230)
 *   F1 deferred1 QuickMenu_OnMsgOpen @0x7090c — the idle '3' quick item-bag surface
 *   F1 deferred2 world-quicksave setPopupMsg RASTER popup (@0x45b40)
 *   F4 hunk      boot.js renderRoom camera-effect wiring (covered / reverse / shake / op18 / overlays)
 *   F4 carveouts op10 @0x3ee08 and op54 @0x3ebdc YIELD, nav re-frozen, stamps regenerated
 *   P2HL-1       cold map loads hold the VM + input until the room paints
 *   P2HL-2       the minigame mount slice counts its MainFrame tick
 */


const ROOT = new URL('../', __TESTS_URL);
const minigamesSrc = readHostSource('minigames.js');
const inputRouterSrc = readHostSource('input-router.js');
const worldInputSrc = readHostSource('world-input.js');
const frameLoopSrc = readHostSource('frame-loop.js');
const quickMenuSrc = readHostSource('quick-menu.js');
const bootSrc = fs.readFileSync(new URL('src/packs/rop2/adapters/boot.js', ROOT), 'utf8');
const vmSrc = fs.readFileSync(new URL('src/packs/rop2/application/vm.js', ROOT), 'utf8');
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => new URL(p, ROOT))
  .map((u) => fs.existsSync(u) ? fs.realpathSync(u) : null)
  .find(Boolean);

const startPlay = (slot, ctx) => stepMiniGame(createMiniGame(slot, ctx), KEY.OK).state;

/* ============================================================ F3 HUNK A === */
test('F5 hunk F3-A — the mini plan rides the LIVE display words and the guarded roomTimer feed', () => {
  const st = startPlay(2, { answer: [1, 2, 3] }); // Digi, straight to PLAY
  assert.equal(st.popup, 'play', 'play tail');
  const fed = describeRoP2MinigameDraw(st, {
    backImgIdx: -1, mapBackImgIdx: -1,
    lcdW: 300, lcdH: 500,
    roomTimer: { remainMs: 65_000, showY: 50 },
  });
  const fill = fed.draws.find((d) => d.op === 'blackFill');
  assert.deepEqual([fill.w, fill.h], [300, 500], 'fills size off the LIVE words, never the baked 240x400');
  const rt = fed.draws.find((d) => d.op === 'roomTimer');
  assert.ok(rt && rt.cells.length > 0, 'the play tail carries the drawTimer(1) cells once the host feeds env.roomTimer');
  assert.deepEqual(rt.cells, planTimerHud({ readout: roP2TimerReadout(65_000), showY: 50, lcdW: 300 }), 'cells = planTimerHud on the fed device');
  const starved = describeRoP2MinigameDraw(st, { backImgIdx: -1, mapBackImgIdx: -1 });
  assert.deepEqual(starved.draws.find((d) => d.op === 'roomTimer').cells, [], 'no env feed → cells [] (painter degrades, never fails)');
  assert.deepEqual([starved.draws.find((d) => d.op === 'blackFill').w, starved.draws.find((d) => d.op === 'blackFill').h], [240, 400], 'no live words → documented reference fallback');
  // minigames.js seam pins: the F3 guard set is the readRop2MiniRoomTimer one.
  assert.match(minigamesSrc, /const miniRoomTimer = readRop2MiniRoomTimer\(c\);/, 'HUNK A applied in paintRop2MiniFrame');
  assert.match(minigamesSrc, /t\.loaded === true && t\.limitMs > 0 && Number\.isFinite\(showY\)/, 'the @0x45124/@0x45140/@0x4514c guard trio');
  assert.match(minigamesSrc, /lcdW: c\.canvas\.width,\s*\n\s*lcdH: c\.canvas\.height,\s*\n\s*roomTimer: miniRoomTimer,/, 'live words + feed into describeRoP2MinigameDraw');
  assert.match(minigamesSrc, /recordNames\.add\('i\/IMG_SPACE'\);/, 'the drawUI softkey pair art rides ensureRoP2MiniArt');
  assert.match(minigamesSrc, /recordNames\.add\('i\/IMG_TIMER'\);/, 'the roomTimer countdown strip rides ensureRop2MiniArt (S13-04 @0x45140)');
});

/* ========================================================= F2 OK-to-complete === */
test('F5 hunk F2 — OK-to-complete: the tap returns reveal BEFORE paging, the caller maps it', () => {
  const fn = inputRouterSrc.slice(inputRouterSrc.indexOf('function rop2AdvanceDialogueTap(c)'));
  const body = fn.slice(0, fn.indexOf('\n}'));
  const skippingAt = body.indexOf("return 'skipping'");
  const revealAt = body.indexOf("rop2.completeDialogueReveal() === 'reveal'");
  const pageAt = body.indexOf('syncRoP2DialoguePaging(c, live)');
  assert.ok(skippingAt >= 0 && revealAt > skippingAt && pageAt > revealAt,
    'order: skipping guard → OK-to-complete swallow (@0x3d230/@0x3d270) → page/close rule');
  assert.match(body, /canvas\.dataset\.rop2DialogueReveal = 'completed';\s*\n\s*return 'reveal';/, 'reveal verdict published');
  assert.match(inputRouterSrc, /if \(tap === 'page'\) return 'advance-page';\s*\n\s*if \(tap === 'reveal'\) return 'advance-reveal';\s*\n\s*return 'advance';/, 'the single caller maps the verdict');
  // boot owns the cursor jump arm and exports it (record claim verified):
  assert.match(bootSrc, /function completeDialogueReveal\(\)/, 'boot-side arm');
  assert.match(bootSrc, /\n\s+completeDialogueReveal,\r?\n/, 'boot.js exports completeDialogueReveal');
  // The 50 ms pump still repaints the per-glyph reveal (advanceRoomTick returns
  // revealMoved — the pump's `advanced &&` chain repaints on a landed glyph).
  // S04-V01 (round 2) joined the same final return with the op18 latch flag
  // (the second Map_EffdrawMap pass paints on every render frame):
  assert.match(bootSrc, /return advanceObserved\(plans\) \|\| effectOn \|\| revealMoved;/,
    'the glyph tick feeds the repaint rule');
});

/* ==================================================== F1 deferred-1 QuickMenu === */
// Round-2 parity rewrite: these pins now follow the native element (the full
// Unicorn replay lives in tests/rop2-parity-items-menus.test.js). The old
// pins asserted port inventions — a cursor seeded from the armed slot (native
// keeps the stale _quick[1] @0x7097c), command sel 0 (setSelMenu [sp]=1
// @0x709c8), commands firing on the key (native: [7]=1 @0x708e8, run by the
// next Render @0x70e74) and a tapped cell jumping the cursor (native: it sets
// _iQuickLoopCnt @0x6eac0, Quick_checkLoop @0x6e8f4 steps once per frame).
const qmContent = { items: [{ id: 7, mix: [-1, -1, -1], disAsm: 0 }, { id: 11, mix: [-1, -1, -1], disAsm: -1 }, { id: 25, mix: [-1, -1, -1], disAsm: -1 }], recipes: [], disassembly: [{ id: 0, slots: [11, -1, -1] }] };
const qmWorld = (over = {}) => ({
  bag: [7, 11, 25, -1, -1, -1, -1, -1, -1, -1, -1, -1], roster: [3], content: qmContent,
  cursor: { type: 0, mot: 0, itemType: -1, slot: -1, shown: 1 }, useData: [-1, -1, 0], hero: 0, ...over,
});
const qmOpen = (over) => { const st = createRoP2QuickMenu(); assert.equal(openRoP2QuickMenu(st, qmWorld(over), 1), true); return st; };

test('F5 hunk F1-1 — Open: OnMsgOpen(1) @0x7090c enters the bag, command sel 1, total 2|3', () => {
  __p2StrictSet(__p2StrictPol);
  try {
    const st = qmOpen();
    assert.equal(st.q[5], ROP2_QM_STATE.inven, 'QuickMenu_setState(1,1) @0x709e0: bag first');
    assert.equal(st.q[1], 0, 'no armed item (-1 @0x7097c) → setItemCursor(bag[0], 0) + [1]=0 @0x70a50');
    assert.deepEqual(st.menu, { sel: 1, total: 3 }, 'enableChars>0 → 3 commands, sel 1 (@0x709b8/@0x709c8)');
    const st2 = createRoP2QuickMenu();
    st2.q[1] = 5;
    openRoP2QuickMenu(st2, qmWorld({ roster: [], cursor: { type: 1, mot: 0, itemType: 25, slot: 2, shown: 1 } }));
    assert.equal(st2.menu.total, 2, 'no passable char → 2 commands (@0x709b4)');
    assert.equal(st2.q[1], 5, 'an armed cursor keeps the stale _quick[1] (@0x7097c skips the reset)');
    assert.equal(openRoP2QuickMenu(createRoP2QuickMenu(), qmWorld({ cursor: { type: 2, mot: 0, itemType: -1, slot: -1, shown: 1 } })), false, 'the foot cursor refuses (@0x7093c)');
  } finally {
    __p2StrictSet(null);
  }
});

test('F5 hunk F1-1 — InvenKey @0x6fb94: L/R over 12, UP→MAIN only from a filled slot, OK/CLR arm+close', () => {
  const st = qmOpen();
  rop2QuickMenuKey(st, -4);
  assert.equal(st.q[1], 1, 'RIGHT +1');
  rop2QuickMenuKey(st, -3); rop2QuickMenuKey(st, -3);
  assert.equal(st.q[1], ROP2_QUICKMENU_TOTAL - 1, 'LEFT wraps 0 → 11 (shiftCurSel3)');
  rop2QuickMenuKey(st, -1);
  assert.equal(st.q[5], ROP2_QM_STATE.inven, 'UP from an EMPTY slot is eaten @0x6fce8');
  st.q[1] = 0;
  const out = rop2QuickMenuKey(st, -5);
  assert.equal(out.left, true, 'OK = changeItem + Close (@0x6fd24 → @0x6f958)');
  assert.deepEqual([st.cursor.type, st.cursor.itemType, st.useData[0]], [1, 7, 7], 'the world cursor arms bag[0]');
  const st3 = qmOpen();
  rop2QuickMenuKey(st3, -1);
  assert.equal(st3.q[5], ROP2_QM_STATE.main, 'UP from a filled slot → setState(0,0) @0x6fd60');
});

test('F5 hunk F1-1 — MainKey @0x70778: OK only latches [7]; the next Render runs the command', () => {
  const st = qmOpen();
  rop2QuickMenuKey(st, -1);
  rop2QuickMenuKey(st, -5);
  assert.deepEqual([st.q[5], st.q[7]], [ROP2_QM_STATE.main, 1], 'OK: initFrame + [7]=1 @0x708e0');
  rop2QuickMenuFrame(st);
  assert.equal(st.q[5], ROP2_QM_STATE.merge, 'sel 1 (조합) → setState(2,0) inside Render @0x71090');
  rop2QuickMenuKey(st, -2);
  assert.equal(st.q[5], ROP2_QM_STATE.main, 'MergeKey DOWN → setState(0,0) @0x6f9f0');
  rop2QuickMenuKey(st, -3);
  assert.equal(st.menu.sel, 0, 'keyLeftRight over the command total');
  rop2QuickMenuKey(st, -5); rop2QuickMenuFrame(st);
  assert.deepEqual(st.bag.slice(0, 3), [11, 25, 11], '분해: processItemDisAsm(mode 1) removes the slot and inserts the outputs');
  assert.equal(st.notifyItem, 11, 'the notify shows output 0 (@0x57ee0)');
  assert.equal(rop2QuickMenuKey(st, -5).left, true, 'OK on the finished notify closes (@0x70bec)');
});

test('F5 hunk F1-1 — PassKey @0x6f750: -3 steps the item FORWARD (only 4 steps back), OK gives to the char', (t) => {
  __p2StrictSet(__p2StrictPol);
  t.after(() => __p2StrictSet(null));
  const st = qmOpen({ roster: [3, 6] });
  rop2QuickMenuKey(st, -1); rop2QuickMenuKey(st, -4); rop2QuickMenuKey(st, -5); rop2QuickMenuFrame(st);
  assert.equal(st.q[5], ROP2_QM_STATE.pass, 'sel 2 (전달) → setState(3,0) @0x71080');
  rop2QuickMenuKey(st, -2);
  assert.equal(st.q[0], 1, 'DOWN walks the char row');
  rop2QuickMenuKey(st, -3);
  assert.equal(st.q[1], 1, '@0x6f8cc cmp r0,#0x34: the -3 arrow maps to -4 (+1)');
  const out = rop2QuickMenuKey(st, -5);
  assert.equal(out.left, true);
  assert.deepEqual([st.useData[0], st.useData[2]], [11, 6], 'changeItem(bag[1]) + GameData_setUseChar(_enAbledCharIdx[1])');
});

test('F5 hunk F1-1 — touch @0x6e96c: the tap waits for the Render; side cells scroll one slot per frame', () => {
  const st = qmOpen();
  assert.equal(rop2QuickMenuTap(st, 26 + 21 * 2 + 10, 202), true, 'MainFrame_setTouchPoint parks the point');
  assert.equal(st.q[1], 0, 'nothing moves before the Render');
  rop2QuickMenuFrame(st);
  assert.deepEqual([st.loop, st.q[1]], [-2, 0], 'cell k=3 → _iQuickLoopCnt = k-5 @0x6eac0');
  rop2QuickMenuFrame(st); rop2QuickMenuFrame(st);
  assert.deepEqual([st.loop, st.q[1]], [0, 10], 'two Quick_checkLoop steps (-3 each)');
  rop2QuickMenuTap(st, 26 + 21 * 4 + 10, 202); rop2QuickMenuFrame(st);
  assert.equal(st.open, false, 'the centre cell posts OK (@0x6ed2c) → select + Close');
});

test('F5 hunk F1-1 — the QuickMenu leaves derive from _lcdG and the painter rasterises them', () => {
  const st = qmOpen({ lcd: { cx: 160, cy: 240, w: 320, h: 480 } });
  const { draws } = rop2QuickMenuFrame(st);
  const firstCell = draws.find((d) => d[0] === 'rrect');
  assert.deepEqual(firstCell.slice(1, 3), [160 - 0x5e, 240 - 0x10 + 6 + 2], 'x0 = CX−0x5e, row y = CY−0x10+6+2 (@0x70d7c)');
  const canvasSw = makeSoftwareCanvas(LCD_W, LCD_H);
  const st2 = qmOpen();
  const audit = paintRoP2QuickMenu(canvasSw.ctx ?? canvasSw.getContext('2d'), rop2QuickMenuFrame(st2).draws, {});
  assert.ok(audit.fills > 20 && audit.cancel, 'fills + the drawCancel band land without art');
});

function recordingCtx() {
  const log = [];
  const state = { fillStyle: '#000', globalAlpha: 1, strokeStyle: '', lineWidth: 1 };
  const ctx = {
    save: () => log.push(['save']), restore: () => log.push(['restore']),
    beginPath: () => {}, fill: () => {}, stroke: () => {}, roundRect: () => {}, rect: () => {},
    fillRect: (x, y, w, h) => log.push(['fillRect', x, y, w, h, state.fillStyle, state.globalAlpha]),
    strokeRect: (x, y, w, h) => log.push(['strokeRect', x, y, w, h, state.strokeStyle]),
    drawImage: (img, x, y) => log.push(['drawImage', img?.__child ?? 'surface', x, y]),
    fillText: (t, x, y) => log.push(['fillText', t, x, y]),
  };
  Object.defineProperty(ctx, 'fillStyle', { get: () => state.fillStyle, set: (v) => { state.fillStyle = v; } });
  Object.defineProperty(ctx, 'strokeStyle', { get: () => state.strokeStyle, set: (v) => { state.strokeStyle = v; } });
  Object.defineProperty(ctx, 'globalAlpha', { get: () => state.globalAlpha, set: (v) => { state.globalAlpha = v; } });
  Object.defineProperty(ctx, 'lineWidth', { get: () => state.lineWidth, set: (v) => { state.lineWidth = v; } });
  Object.defineProperty(ctx, 'textBaseline', { get: () => '', set: () => {} });
  return { ctx, log };
}

test('F5 hunk F1-1 — the host seams: key, cell, modal ownership, pump gate and paint (source pins)', () => {
  assert.match(inputRouterSrc, /if \(key === '1' \|\| key === '3' \|\| key === '\*'\) return handleRop2IdleCommandKey\(c, event, key, mapped\);/, "the idle '3' routes through the idle command arm");
  assert.match(inputRouterSrc, /if \(key === '1'\) return c\.rop2IdleCursorReset\(\);\s*\n\s*return c\.rop2OpenQuickMenu\(\);/, "the idle '3' opens the bag (no more consume-key:3)");
  assert.doesNotMatch(inputRouterSrc, /return 'consume-key:3'/, 'no consume-into-nothing left for 3');
  assert.match(worldInputSrc, /function openRop2QuickMenuWithArm\(c, wasChapterRunning\)\s*\{\s*\n\s*const verdict = c\.rop2OpenQuickMenu\(\);/, 'openRop2QuickMenuWithArm delegates to rop2OpenQuickMenu');
  assert.match(worldInputSrc, /case 0x33: return openRop2QuickMenuWithArm\(c, wasChapterRunning\);/, 'the quick-row cell 3 opens it via KeyProc');
  const qmKeyStart = inputRouterSrc.indexOf('function handleRop2QuickMenuKey(c, event) {');
  const qmKeyBody = inputRouterSrc.slice(qmKeyStart, inputRouterSrc.indexOf('\n}', qmKeyStart));
  assert.ok(qmKeyStart > 0, 'handleRop2QuickMenuKey present');
  assert.match(qmKeyBody, /if \(!c\.state\.qm\.active\?\.open\) return false;/, 'the keydown hands the frame to QuickMenu_KeyPressed');
  assert.match(qmKeyBody, /const nativeKey = c\.rop2QmNativeKeyForEvent\(event\);/, 'the keydown resolves the native QuickMenu key');
  // Retired broken pin ('the tap parks for checkTouchPoint'): behaviour covered by rop2-host-input.test.js (quickmenu:parked/touch-parked).
  assert.match(frameLoopSrc, /if \(c\.state\.qm\.active\?\.open\) \{ runRop2QuickMenuSlice\(c, frameHeadAt\); return \{ done: false \}; \}/, 'pump: no GameSlice under the element');
  const qmSliceStart = frameLoopSrc.indexOf('function runRop2QuickMenuSlice(c, frameHeadAt) {');
  const qmSliceBody = frameLoopSrc.slice(qmSliceStart, frameLoopSrc.indexOf('\n}', qmSliceStart));
  assert.match(qmSliceBody, /rop2\.advanceRoomTick\(\);/, 'the drawMap cell walk stays');
  assert.match(frameLoopSrc, /if \(!c\.state\.qm\.active\?\.open\) paintRop2RoomTimerHud\(c\);/, 'drawTimer never runs under the replacing element');
  assert.match(frameLoopSrc, /c\.paintRop2QuickMenuPanel\(\);/, 'the panel paints every frame while open');
});

/* ============================================== F1 deferred-2 world save === */
test('F5 hunk F1-2 — the setPopupMsg raster: @0x613ac frame on LIVE words, fail closed, 7-band frame + centred text', () => {
  const f = rop2WorldSavePopupGeom(240, 400);
  assert.deepEqual({ x: f.x, y: f.y, w: f.w, h: f.h }, { x: 80, y: 190, w: 0x50, h: 19 }, '(lcdW−0x50)>>1, (lcdH−19)>>1 — @0x61404/@0x6140c, 15·rows+4 @0x613dc');
  const f2 = rop2WorldSavePopupGeom(320, 480);
  assert.deepEqual([f2.x, f2.y], [120, 230], 'derives, never bakes');
  assert.throws(() => rop2WorldSavePopupGeom(2.5, 400), /live lcd words/);
  assert.throws(() => describeRoP2WorldSavePopupDraw({ text: '', lcdW: 240, lcdH: 400 }), /text required/);
  const { ctx, log } = recordingCtx();
  const painted = paintRoP2WorldSavePopup(ctx, { text: '저장중', id: ROP2_WORLD_SAVE_POPUP.busyId }, {}, 240, 400);
  assert.equal(painted.geom.w, 240, 'QuikSave_Render 0x46618-0x46648 draws full-width banner w=lcdW (240)');
  assert.equal(painted.geom.h, 40, 'QuikSave_Render 0x4661c draws 40px banner (h=40)');
  assert.equal(painted.geom.x, 0, 'QuikSave_Render 0x46624 draws banner at x=0');
  assert.equal(painted.geom.y, 177, 'QuikSave_Render 0x46634 draws banner at CY-23 (177)');
  const bands = log.filter((e) => e[0] === 'fillRect');
  assert.equal(bands.length, 7, 'the popup frame is the 7-row band (drawFrame @0x62784)');
  assert.ok(log.some((e) => e[0] === 'fillText' && e[1] === '저장중'), 'T_SYS[14] centered text at y+4');
  assert.match(frameLoopSrc, /function paintRop2WorldSavePopupHud\(c\)[\s\S]*?dataset\.rop2WorldSave[\s\S]*?paintRoP2WorldSavePopup\(c\.renderer\.ctx/, 'the raster hangs off dataset.rop2WorldSave while the modal stands');
  assert.match(frameLoopSrc, /function paintRop2Overlays\(c\) \{[\s\S]{0,400}?paintRop2WorldSavePopupHud\(c\);/, 'wired into rop2PaintFrame');
});

test('S06-19: QuikSave_Render @0x465e4 draws full-width 40px banner at (0, 177, 240, 40) rather than internal 80x19 message element', () => {
  // QuikSave_Render @0x465e4:
  // 0x4661c: mov r3, #0x28 (h = 40)
  // 0x46624: mov r0, #0 (x = 0)
  // 0x46634: sub r1, r1, #0x17 (y = CY - 23 = 177)
  // 0x4663c: mov ip, #0x50 (alpha = 80%)
  // 0x46648: bl #0x62520 MenuFrame_drawPopupFrame_XYWH
  // 0x46650: bl #0x62f58 MenuFrame_drawPopupOnlyMsg (text at 120, 194)
  const plan = describeRoP2WorldSavePopupDraw({ text: '저장중', lcdW: 240, lcdH: 400 });
  assert.deepEqual(plan.frame, { x: 0, y: 177, w: 240, h: 40, style: 1, alphaPct: 80 });
  const frameOp = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual(frameOp, { kind: 'popup-frame', x: 0, y: 177, w: 240, h: 40, style: 1, alphaPct: 80 });
  const textOp = plan.draws.find((d) => d.kind === 'text');
  assert.deepEqual(textOp, { kind: 'text', x: 120, y: 194, color: '#ffffff', mode: 'center', strWidth: 1000, text: '저장중' });
});

/* ================================================== F4 renderRoom wiring === */
test('F5 hunk F4-wiring — covered hides the room: the WHOLE LCD is black (native clear @0x5f188 + early return @0x5f144)', () => {
  const camFx = createRoP2CameraFx();
  camFx.covered = 1;
  assert.equal(cameraFxHidesRoom(camFx), true, 'Map_drawMap @0x5f13c early-return mirror');
  const ops = planCameraFxOverlays(camFx, { lcdW: LCD_W, lcdH: LCD_H, showBox: [0, 90, LCD_W, 220] });
  // [parity-room-camera] Map_drawMap clears the FULL LCD black
  // (DM_FillRectRGB(0,0,_lcdG+0x4c,_lcdG+0x4e,0) @0x5f15c-0x5f188) and then
  // returns under [camera+0x2d] (@0x5f13c-0x5f144): no show-box/DP-box fill.
  assert.deepEqual(ops.map((o) => [o.kind, o.box]), [['covered', [0, 0, LCD_W, LCD_H]]], 'covered = the full live LCD, nothing else');
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  lcd.ctx.fillStyle = '#ffffff'; lcd.ctx.fillRect(0, 0, LCD_W, LCD_H);
  for (const op of ops) paintCameraFxOverlay(lcd.ctx, op);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 5, 60), [0, 0, 0, 255], 'inside the map band: black');
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 5, 10), [0, 0, 0, 255], 'above showY: black too (the full-LCD clear)');
  // Cover-in (state 6) mid-ramp @0x5fe18: ONE black region from the edge the
  // [camera+0x2b] byte names (0 = top @0x600e8), extent = [+0x27] * step,
  // step = idiv(showH, arm count) @0x5ca10 (dir <= 1).
  const mid = createRoP2CameraFx();
  mid.state = 6; mid.count = 3; mid.progress = 0; mid.coverSpeed = 0; mid.coverArmCount = 10;
  const midOps = planCameraFxOverlays(mid, { lcdW: LCD_W, lcdH: LCD_H, showBox: [0, 90, LCD_W, 220] });
  assert.equal(midOps.length, 1);
  assert.deepEqual([midOps[0].kind, midOps[0].exact, midOps[0].box], ['cover', true, [0, 90, LCD_W, 66]], 'extent 3 * (220/10 = 22) from the top of the show rect');
  const lcd2 = makeSoftwareCanvas(LCD_W, LCD_H);
  lcd2.ctx.fillStyle = '#ffffff'; lcd2.ctx.fillRect(0, 0, LCD_W, LCD_H);
  for (const op of midOps) paintCameraFxOverlay(lcd2.ctx, op);
  assert.deepEqual(pixelAt(lcd2.px, LCD_W, 120, 100), [0, 0, 0, 255], 'inside the covered band: solid black (DM_FillRectRGB)');
  assert.deepEqual(pixelAt(lcd2.px, LCD_W, 120, 200), [255, 255, 255, 255], 'below the band: untouched');
});

test('F5 hunk F4-wiring — flash parity, tone over the live box, op18 invert flips map pixels', () => {
  const flash = createRoP2CameraFx();
  flash.state = 3; flash.count = 4; flash.flashMode = 1; // even frame @0x5ff34 tst #1
  const ops = planCameraFxOverlays(flash, { lcdW: LCD_W, lcdH: LCD_H, showBox: rop2DpRect(LCD_W, LCD_H) });
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  for (const op of ops) paintCameraFxOverlay(lcd.ctx, op);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 3, 51), [255, 255, 255, 255], 'white flash, even count');
  flash.count = 5;
  assert.equal(planCameraFxOverlays(flash, { lcdW: LCD_W, lcdH: LCD_H }).length, 0, 'odd frames paint NOTHING (the exact tst #1 parity)');
  const tone = createRoP2CameraFx();
  tone.state = 18; tone.tone = { on: 1, alpha: 0x80, color: 0x00102040 };
  const toneOps = planCameraFxOverlays(tone, { lcdW: LCD_W, lcdH: LCD_H });
  assert.equal(toneOps[0].kind, 'tone');
  assert.equal(toneOps[0].exact, true, 'tone @0x6045c: DM_FillRectAlphaRGB with the PERCENT [camera+0x3e] (byte-decoded)');
  assert.equal(toneOps[0].alphaPct, 0x80, 'the percent slot carries [camera+0x3e] verbatim');
  const lcd3 = makeSoftwareCanvas(8, 8);
  lcd3.ctx.fillStyle = '#ffffff'; lcd3.ctx.fillRect(0, 0, 8, 8);
  paintCameraFxOverlay(lcd3.ctx, toneOps[0]);
  const [r2, g2, b2] = pixelAt(lcd3.px, 8, 2, 2);
  assert.ok(r2 < 255 && g2 < 255, `tint dims (got ${r2},${g2},${b2})`);
  const lcd4 = makeSoftwareCanvas(4, 4);
  for (let i = 0; i < 16; i += 1) lcd4.ctx.fillStyle = '#123456', lcd4.ctx.fillRect(i % 4, (i / 4) | 0, 1, 1);
  const audit = paintMapDrawEffect(lcd4.ctx, { on: true, kind: 17, param: 0x00ff }, 4, 4);
  assert.equal(audit.overlay, 'mapDrawEffect-invert');
  assert.deepEqual(pixelAt(lcd4.px, 4, 0, 0), [0xed, 0xcb, 0xa9, 255], 'opaque 565-domain invert of the map (armed param 0x00ff)');
});

test('F5 hunk F4-wiring — boot.js renderRoom calls the wiring in Map_drawMap order', () => {
  assert.match(bootSrc, /const camFx = session\.camFx;/, 'the session-side camera block is read directly (like mapDelete/mapFade)');
  assert.match(bootSrc, /const roomHidden = mapDeleted \|\| cameraFxHidesRoom\(camFx\);/, '(a) covered hides the room body like mapDeleted');
  assert.match(bootSrc, /reverse: camFx\?\.reverse \?\? 0,\s*\n\s*shakeX: camFx\?\.shakeX \?\? 0,\s*\n\s*shakeY: camFx\?\.shakeY \?\? 0,/, '(b) planRoomSprites takes the camera transform');
  // [parity-room-camera] op18 Map_EffdrawMap re-blits the map image (blend =
  // kind, alpha = param, show-rect clipped @0x5e7dc) and redraws the objects
  // with that effect (@0x5e8e4) — AFTER Map_drawMap (EventMgr_Render
  // @0x3fbb8 → @0x3fbbc), behind its own covered/deleted guards.
  assert.match(bootSrc, /if \(!roomHidden && mapDrawEffect\?\.on && bgCanvas\) \{/, '(c) op18 behind the native guards');
  assert.match(bootSrc, /effect: \{ blend: kind, alpha255 \},/, '(c) op18 redraws the objects with effect = kind');
  // The overlays run INSIDE Map_drawMap on the MAP SHOW RECT [camera+8..0xe]
  // (flash @0x5ff5c-0x5ff70), skipped by the @0x5f144 early return.
  assert.match(bootSrc, /if \(!roomHidden\) \{\s*\n\s*(?:const activePolicy = [^;]+;\s*\n\s*)?const overlayOps = planCameraFxOverlays\(camFx, \{\s*\n\s*lcdW, lcdH, showBox, camera: cameraWords,/, '(d) overlays on the live show rect + camera words');
  const overlayAt = bootSrc.indexOf('planCameraFxOverlays(camFx');
  const fadeAt = bootSrc.indexOf('mapFade: { level: session.mapFade.level');
  const op18At = bootSrc.indexOf('mapDrawEffect?.on && bgCanvas');
  const evtAt = bootSrc.indexOf('const fxPlans = planEffectSlots');
  assert.ok(overlayAt < fadeAt && fadeAt < op18At && op18At < evtAt, 'order: Map_drawMap overlays (incl. the state-16 fade @0x5fc0c) → op18 → EvtSpr');
  assert.match(bootSrc, /if \(cameraFxHidesRoom\(session\.camFx\)\) return revealMoved;/, 'advanceRoomTick: covered early-returns before the object walk too (@0x5f13c precedes @0x5fc0c, reveal ledger independent)');
});

/* ================================================ F4 carve-outs removed === */
function quickSession() {
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const maps = [...scenario.byScene.values()].map((scene) => ({ ...scene, id: scene.sceneId }));
  const imageDimensions = new Map();
  for (const scene of maps) if (!imageDimensions.has(scene.imageId)) imageDimensions.set(scene.imageId, { w: 275, h: 206 });
  const s = new RoP2GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0, rng: () => () => 0 });
  s.loadMap(0);
  let guard = 0;
  while (!s.error && guard++ < 800) {
    if (s.wait === 'yield' || s.wait === 'screenFx' || s.wait === 'delay') s.tick(); // [vm-parity] op10 = native delay
    else if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else break;
  }
  return s;
}
const runOp = (session, opcode, operands) => {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
};

test('F5 hunk F4-carve — op10 yields one frame and op54 blocks on its native ramp even under skip', (t) => {
  if (!mapsFile) return t.skip('RoP2 corpus not staged');
  const s = quickSession();
  s.skipping = false;
  assert.equal(runOp(s, 10, [5]), 0, 'op10 @0x3ee24 → @0x3eb4c → return 0');
  // [vm-parity] The park is the tickMovie case-10 DELAY (@0x3df9c-0x3dfb4:
  // [ev+4]-- per event frame, busy while > 0): op10[5] resumes on frame 5.
  assert.equal(s.wait, 'delay', 'the park is the [ev+4] delay counter');
  assert.equal(s.game.pendingMap, 5, 'the storeInterp4 latch still lands');
  for (let f = 1; f <= 4; f += 1) {
    s.tick();
    assert.equal(s.wait, 'delay', `frame ${f}: [ev+4] = ${5 - f} > 0 keeps the script parked`);
  }
  s.tick();
  assert.notEqual(s.wait, 'delay', 'frame 5: [ev+4] reaches 0 → not busy → the script resumes (no hang)');
  s.skipping = true;
  assert.equal(runOp(s, 54, [1, 0, 5]), 0, 'op54 clears [em+0x17] (@0x3ebe8) BEFORE the epilogue → 0 even while skipping');
  assert.equal(s.skipping, false, 'op54 cancels the skip flag');
  assert.equal(s.wait, 'screenFx', 'tickMovie case 54 parks on Map_isEffOn');
  assert.deepEqual(s.mapFade, { level: 100, step: 236, busy: true, dir: 1, param: 5 });
  let fadeFrames = 0;
  while (s.mapFadeWait) {
    assert.ok(fadeFrames++ < 10, 'op54[1,0,5] ramp terminates');
    s.tick();
  }
  // [vm-parity] 80,60,40,20,0,-20→finish = six procCamera steps, and the
  // step that clears [camera+0x2c] still returns busy (tickMovie @0x3dff0
  // `bl Map_procCamera; mov r0,#1`): the script resumes on frame SEVEN.
  assert.equal(fadeFrames, 7, 'six native ramp frames + the Map_isEffOn==0 resume frame');
  // The carve-out comments must be GONE (the documented move-back arms restored):
  assert.doesNotMatch(vmSrc, /DELIBERATE CARVE-OUT from p2a-effect-ops-return-1/);
  // The frozen door-walk contract re-froze around the yield (drain before op46):
  const navSrc = fs.readFileSync(new URL("tests/unit/rop2/rop2-domain-p5.test.js", ROOT), 'utf8');
  assert.match(navSrc, /assert\.equal\(s\.inspect\(4\), true\);\s*\n\s*drain\(s, \{ picks: \[\] \}\);\s*\n\s*const transition/, 'rop2-nav G1: drain the op54 frame, THEN assert op46');
});

/* ============================================ P2-HOST-LIFECYCLE (P2HL-1/2) === */
// P2HL-1: a cold map load must not advance the VM (or take input) before
// the room paints. Natively the handoff is one synchronous loader frame
// (LoadFrame_Process @0x5b7dc → GameFrame_changeLoadRes @0x44c2c →
// Map_loadMap @0x60f60 → Map_loadMapImage @0x5dcf4 → GM_LoadImage @0x4c18c,
// all inside the counted MainFrame frame @0x5bf9c) and the entry wait first
// resumes on a later GameFrame frame — which also renders.
// P2HL-2: the minigame mount slice counts its MainFrame tick. The frame
// after the opcode-0x14 tick is the loadWhat-6 loader frame
// (LoadFrame_Process @0x5b760 → MiniGame_LoadRes @0x68810), counted at the
// MainFrame head (@0x5bfa4-0x5bfb4) like every frame.
const p2hlAssets = new URL('public/assets2/', ROOT);
const p2hlHaveBoot = ['manifest.json', 'maps.json', 'sprites.json', 'font.json']
  .every((name) => fs.existsSync(new URL(name, p2hlAssets)));

/** Boot renderer with a COLD room-image cache: every mt/IMG_M_* loadImage
 *  stays pending until release() (the browser cache miss / throttle), while
 *  UI banks resolve at once. The 2D stub is the apk-regression one. */
function makeP2hlColdRenderer() {
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', p2hlAssets), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const roomSrcs = new Set();
  for (const record of manifest.records) {
    if (typeof record.name === 'string' && record.name.startsWith('mt/IMG_M_')) {
      for (const id of (record.imageIds ?? [])) {
        const image = manifest.images.find((entry) => entry.id === id);
        if (image) roomSrcs.add(image.src);
      }
    }
  }
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(image, x, y) { ops.push(['drawImage', image?.__id ?? '', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y]); },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData(image, x, y) { ops.push(['putImageData', x, y, image.width, image.height]); },
  };
  let released = false;
  const waiters = [];
  const renderer = {
    ctx,
    loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      const img = {
        __id: src, width: dim.width, height: dim.height,
        px: new Uint8ClampedArray(dim.width * dim.height * 4),
      };
      if (released || !roomSrcs.has(src)) return Promise.resolve(img);
      return new Promise((resolve) => waiters.push(() => resolve(img)));
    },
  };
  const release = () => { released = true; for (const wake of waiters.splice(0)) wake(); };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, p2hlAssets), 'utf8'));
  return { renderer, fetchJson, release, ops };
}

test('P2HL-1 — a cold map load holds the VM and input until the room paints', async (t) => {
  if (!p2hlHaveBoot) return t.skip('RoP2 boot assets not staged');
  const { renderer, fetchJson, release } = makeP2hlColdRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  // Title → New Game: the loader handoff parks the entry synchronously...
  boot.enterScene(boot.pack2.scenario.firstSceneId);
  assert.equal(boot.session.mapId, 0);
  assert.equal(boot.session.wait, 'yield');
  // ...and the paint gate starts CLOSED (the room cannot paint yet).
  assert.equal(boot.isScenePaintPending(), true, 'enterScene holds ticks until the first paint');
  // Scene 0 paints through the map-delete arm (no room image awaited): the
  // completed paint opens the gate — the next 50 ms frame may tick.
  await boot.renderRoom();
  assert.equal(boot.isScenePaintPending(), false, 'the settled room ticks');
  // The op46 arm: the session moved in-engine (boot not yet synced).
  boot.session.enterMap(1);
  assert.equal(boot.session.mapId, 1);
  assert.equal(boot.isScenePaintPending(), true, 'an in-engine map change holds ticks before its paint');
  // The cold paint pends on mt/IMG_M_01: the entry wait must not advance
  // while it is unresolved (natively the loader frame owns this window).
  const held = { wait: boot.session.wait, frames: boot.session.gameFrameCount, play: boot.session.game.playTimeMs };
  let settled = false;
  const paint = boot.renderRoom().then((room) => { settled = true; return room; }, (error) => { settled = true; throw error; });
  await new Promise((resolve) => { setTimeout(resolve, 30); });
  assert.equal(settled, false, 'the room paint is still blocked on the cold image');
  assert.equal(boot.isScenePaintPending(), true, 'the gate stays closed while the image is unresolved');
  assert.deepEqual(
    { wait: boot.session.wait, frames: boot.session.gameFrameCount, play: boot.session.game.playTimeMs },
    held,
    'no VM frame ran during the load window',
  );
  release();
  await paint;
  assert.equal(boot.session.mapId, 1);
  assert.equal(boot.isScenePaintPending(), false, 'the painted room resumes on the next frame');
  // The host honors the gate: the pump's GameFrame branch holds ticks while
  // pending (and queues the one guarded paint); taps consume inertly.
  const dispatchStart = frameLoopSrc.indexOf('function dispatchRop2SliceOwner(c, ctx) {');
  const dispatchBody = frameLoopSrc.slice(dispatchStart, frameLoopSrc.indexOf('\n}', dispatchStart));
  const gateAt = dispatchBody.indexOf('rop2.isScenePaintPending?.() === true');
  const idleAt = dispatchBody.indexOf('runRop2IdleOwnerSlice(c, {');
  assert.ok(dispatchStart > 0 && gateAt >= 0 && gateAt < idleAt, 'rop2GameSlice: the paint gate guards the VM tick');
  assert.match(frameLoopSrc, /function runRop2IdleOwnerSlice\(c, ctx\) \{[\s\S]{0,900}?runRop2IdleClockTick\(c, \{ frameHeadAt, sliceMs, pumpWallAnchored \}\);/, 'the idle owner tick runs behind the gate');
  assert.match(frameLoopSrc, /function runRop2IdleClockTick\(c, clocks\) \{[\s\S]{0,1400}?c\.rop2VmFn\('tick'\)\.call\(session, clocks\.sliceMs,/, 'the tick is the guarded VM advance');
  assert.match(frameLoopSrc, /c\.state\.frame\.scenePaintInFlight/, 'one guarded repaint queued while loading');
  const routeFn = inputRouterSrc.slice(inputRouterSrc.indexOf('async function routeRoP2LogicalTap(c, lx, ly)'));
  const routeBody = routeFn.slice(0, routeFn.indexOf('function routeRop2SavedInputTap'));
  const terminalAt = routeBody.indexOf('routeRop2TerminalTap(c, snap, lx, ly)');
  const worldAt = routeBody.indexOf('routeRop2WorldTap(c, snap, lx, ly)');
  assert.ok(terminalAt >= 0 && terminalAt < worldAt, 'the loading gate sits after the terminal owners, before world routing');
  const terminalFn = inputRouterSrc.slice(inputRouterSrc.indexOf('function routeRop2TerminalTap(c, snap, lx, ly)'));
  assert.match(terminalFn.slice(0, terminalFn.indexOf('\n}')), /snap\.wait === 'minigame'/, 'the minigame loader wait is a terminal owner');
  const worldFn = inputRouterSrc.slice(inputRouterSrc.indexOf('function routeRop2WorldTap(c, snap, lx, ly)'));
  const worldBody = worldFn.slice(0, worldFn.indexOf('\n}'));
  const loadAt = worldBody.indexOf('defer-loading');
  assert.ok(loadAt >= 0, 'taps wait for the room paint instead of executing under the loader');
  assert.ok(loadAt < worldBody.indexOf('rop2EventOwnsTouch(c, snap)'), 'the loading gate precedes event/world routing');
  assert.match(bootSrc, /function isScenePaintPending\(\)/, 'boot owns the predicate');
  assert.match(bootSrc, /\n    isScenePaintPending,\r?\n/, 'boot.js exports isScenePaintPending');
});

test('P2HL-2 — the minigame mount slice counts its MainFrame tick', (t) => {
  if (!mapsFile) return t.skip('RoP2 corpus not staged');
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const vmMaps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings }));
  const imgDim = new Map(); for (let i = 0; i < 47; i++) imgDim.set(i, { w: 300, h: 400 });
  const session = new RoP2GameSession({ maps: vmMaps, sprites: [], imageDimensions: imgDim, gamePack: ROP2_PACK, clearCount: 0 });
  // The corrected trigger (scene 43 never launches): scene 92 (좌측복도)
  // entry runs op20(8,-1) Timing slot 8.
  session.loadMap(92);
  let guard = 0;
  let before = -1; let after = -1;
  while (guard < 600 && session.busy && session.wait !== 'minigame') {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else { before = session.gameFrameCount; session.tick(); after = session.gameFrameCount; }
  }
  assert.equal(session.wait, 'minigame', 'scene 92 entry parked on the minigame wait');
  assert.equal(session.pendingRequest.slot, 8, 'the launched slot is 8');
  assert.ok(before > 0, 'MainFrame[0] accumulated frames before the opcode-0x14 tick');
  assert.equal(after, 0, 'the opcode-0x14 tick zeroes MainFrame[0] via EventMgr_initTemp @0x3fa78 -> EventMgr_initTextBox @0x3a410');
  // The host counts the FOLLOWING handoff slice once (the loadWhat-6 loader
  // frame @0x5b760): the slice-head guard skips it (rop2Mini still null) so
  // the mount branch steps the counter itself, before mounting.
  const handoffStart = frameLoopSrc.indexOf('function runRop2MinigameHandoffSlice(c, sliceMs) {');
  const mountBranch = frameLoopSrc.slice(handoffStart, frameLoopSrc.indexOf('\n}', handoffStart));
  const countAt = mountBranch.indexOf("c.rop2VmFn('stepMainFrame').call(c.rop2.session)");
  const mountAt = mountBranch.indexOf('c.mountRop2Minigame()');
  assert.ok(countAt >= 0 && countAt < mountAt, 'the mount branch counts its MainFrame frame before mounting');
  assert.match(frameLoopSrc, /if \(!c\.state\.session\.gameStarted \|\| menuOpen \|\| qmOpen \|\| c\.state\.save\.worldSaveStep !== 0\s*\n\s*\|\| \(mini && !mini\.loaderCounted\)\s*\n\s*\|\| snap\.wait === 'gameover' \|\| snap\.wait === 'credits'\) \{/,
    'the slice-head guard still owns mounted-minigame slices (except the one frame the loader callback already counted, S14-03) and the terminal owners');
});

/* ================================================= shape guards (all files) */
test('F5 edited sources parse clean and carry no U+FFFD', () => {
  const packRoot = path.join(fileURLToPath(ROOT), 'src', 'packs', 'rop2');
  const packFiles = fs.readdirSync(packRoot, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => path.join(packRoot, entry.name));
  const hostFiles = fs.readdirSync(path.join(packRoot, 'host'), { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => path.join(packRoot, 'host', entry.name));
  assert.ok(packFiles.some((file) => path.basename(file) === 'index.js'), 'the pack entrypoint is enumerated');
  assert.ok(hostFiles.length > 1, 'every host lane is enumerated');
  for (const p of ['src/packs/rop2/adapters/boot.js', 'src/packs/rop2/application/vm.js', 'src/packs/rop2/presentation/render/world-save.js', 'src/packs/rop2/presentation/render/quick-menu.js', 'src/packs/rop2/presentation/ui/quick-menu.js', "tests/unit/rop2/rop2-domain-p5.test.js", "tests/unit/rop2/rop2-domain-p1.test.js", "tests/unit/rop2/rop2-core-fast-p2.test.js"]) {
    packFiles.push(fileURLToPath(new URL(p, ROOT)));
  }
  for (const file of [...packFiles, ...hostFiles]) {
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(!src.includes('\uFFFD'), `no U+FFFD in ${file}`);
    parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  }
});
});

// --- tests/rop2-menu-depth.test.js ---
await __suiteDescribe("rop2-menu-depth", async () => {
/** Pack-2 menu depth: every depth of both chains paints its full native layer
 *  set over a NON-black synthetic room — panel pixels match the decoded
 *  colours (<5% equal the underlay), every text/icon op sits at its pinned
 *  coordinate, sibling text runs are disjoint. Shot-A/shot-B regression:
 *  no depth ghosts the previous surface.
 *
 *  Test double honesty: fills/blends/transforms are source-over exact; image
 *  surfaces are solid-colour stubs at manifest sizes (geometry-exact part
 *  boxes via the real sprite records); bitmap-font text renders REAL glyph
 *  pixels from font-glyphs.json; the collection painter's fillText calls draw
 *  a native-advance x 11 footprint honouring align/baseline, and the test
 *  ALSO asserts the call args (centre/baseline) exactly.
 */

const W = 240; const H = 400;
const ROOM = [0x20, 0x30, 0x40]; // synthetic non-black room (show-through is measurable)
const css = (r, g, b) => `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
const hex2rgb = (s) => { const v = Number.parseInt(s.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
// Panel fills are DM_FillRectAlphaRGB @0x33d14 painted 565-exact by
// src/render/rop2/prim565.js (byte-exact to the Unicorn vectors in
// tests/rop2-parity-primitives.test.js): a = pct*255/100, per channel
// (inv*(dst & mask) + a*src) >> 11 (R/B) | >> 10 (G), replicated back to 8 bits.
// NOT canvas source-over — pct 100 re-quantises ('#444738' paints '#424531').
const alpha565 = (fg, bg, pct) => {
  const a = Math.trunc((pct * 255) / 100) & 0xff; const inv = 255 - a;
  const r5 = (inv * ((bg[0] >> 3) << 3) + a * fg[0]) >> 11;
  const g6 = (inv * ((bg[1] >> 2) << 2) + a * fg[1]) >> 10;
  const b5 = (inv * ((bg[2] >> 3) << 3) + a * fg[2]) >> 11;
  return [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (b5 << 3) | (b5 >> 2)];
};
const mix = (fg, bg, a) => alpha565(fg, bg, Math.round(a * 100));
const mixCss = (fgCss, bg, a) => css(...mix(hex2rgb(fgCss), bg, a));
// Under a SCALING transform putImageData cannot address logical pixels, so
// the primitives take their canvas fallback (quantised ink, percent opacity,
// source-over) — the scaled checks below model that path.
const canvasMix = (fg, bg, a) => fg.map((c, i) => Math.round(c * a + bg[i] * (1 - a)));
const PILL_SEL = css(...alpha565(hex2rgb('#444738'), [0, 0, 0], 100)); // drawMenuSelRect selected body at PERCENT 100
const PILL_NORM = css(...alpha565(hex2rgb('#1e2217'), [0, 0, 0], 100)); // unselected body
const PILL_SEL_SCALED = rop2Css565('#444738'); // canvas fallback: the quantised ink at opacity 1
const PILL_NORM_SCALED = rop2Css565('#1e2217');

function parseCss(s) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(s).trim());
  if (!m) throw new Error(`depth test: unparsable color ${s}`);
  return hex2rgb(m[0].toLowerCase());
}

/** Minimal source-over canvas double (see module honesty note). */
class TestCtx {
  constructor(fb, w, h) {
    this.fb = fb; this.w = w; this.h = h; this.calls = [];
    this._fillCss = '#000000'; this._fill = [0, 0, 0]; this._alpha = 1;
    this.textBaseline = 'alphabetic'; this.textAlign = 'start';
    this._ctm = [1, 0, 0, 1, 0, 0]; this._stack = []; this._path = null;
  }
  set fillStyle(v) { this._fillCss = String(v); this._fill = parseCss(v); }
  get fillStyle() { return this._fillCss; }
  set globalAlpha(v) { this._alpha = v; }
  get globalAlpha() { return this._alpha; }
  save() { this._stack.push([this._fillCss, this._alpha, this.textBaseline, this.textAlign, [...this._ctm]]); }
  restore() {
    const s = this._stack.pop(); if (!s) return;
    this._fillCss = s[0]; this._fill = parseCss(s[0]); this._alpha = s[1];
    this.textBaseline = s[2]; this.textAlign = s[3]; this._ctm = s[4];
  }
  translate(x, y) { const [a, b, c, d, e, f] = this._ctm; this._ctm = [a, b, c, d, e + a * x + c * y, f + b * x + d * y]; }
  scale(sx, sy) { const [a, b, c, d, e, f] = this._ctm; this._ctm = [a * sx, b * sx, c * sy, d * sy, e, f]; }
  setTransform(a, b, c, d, e, f) { this._ctm = [a, b, c, d, e, f]; }
  getTransform() { return { a: this._ctm[0], b: this._ctm[1], c: this._ctm[2], d: this._ctm[3], e: this._ctm[4], f: this._ctm[5] }; }
  beginPath() { this._path = []; }
  rect(x, y, w, h) { this._path.push([x, y, w, h]); }
  roundRect(x, y, w, h) { this._path.push([x, y, w, h]); } // bbox approx (r<=6 « cell)
  fill() { for (const p of this._path ?? []) this.fillRect(p[0], p[1], p[2], p[3]); this._path = null; }
  _map(x, y) { const [a, b, c, d, e, f] = this._ctm; return [a * x + c * y + e, b * x + d * y + f]; }
  fillRect(x, y, w, h) {
    const [r, g, b] = this._fill; const a = this._alpha;
    this.calls.push({ op: 'fillRect', x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), style: this._fillCss, alpha: a });
    const ps = [this._map(x, y), this._map(x + w, y), this._map(x, y + h), this._map(x + w, y + h)];
    const xs = ps.map((p) => p[0]); const ys = ps.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))); const x1 = Math.min(this.w, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))); const y1 = Math.min(this.h, Math.ceil(Math.max(...ys)));
    for (let yy = y0; yy < y1; yy += 1) {
      for (let xx = x0; xx < x1; xx += 1) {
        const i = (yy * this.w + xx) * 4; const fb = this.fb;
        fb[i] = Math.round(r * a + fb[i] * (1 - a));
        fb[i + 1] = Math.round(g * a + fb[i + 1] * (1 - a));
        fb[i + 2] = Math.round(b * a + fb[i + 2] * (1 - a));
        fb[i + 3] = 255;
      }
    }
  }
  drawImage(img, ...args) {
    let dx = 0; let dy = 0;
    if (args.length === 2) [dx, dy] = args;
    else if (args.length === 4) [dx, dy] = [args[0], args[1]];
    else if (args.length >= 8) [dx, dy] = [args[4], args[5]];
    this.calls.push({ op: 'drawImage', tag: img.tag, x: Math.round(dx), y: Math.round(dy), w: img.width, h: img.height });
    const keep = [this._fillCss, this._alpha];
    this._fillCss = img.css; this._fill = parseCss(img.css);
    this.fillRect(dx, dy, img.width, img.height);
    this._fillCss = keep[0]; this._fill = parseCss(keep[0]); this._alpha = keep[1];
  }
  // The wide-part 565 rasterizer (paintWidePartOp) clips to ctx.canvas and
  // read-modify-writes through getImageData/putImageData (effects.js
  // nativeStoreBlit565): dst pixels it does not touch must survive verbatim.
  get canvas() { return { width: this.w, height: this.h }; }
  getImageData(x, y, w, h) {
    const data = new Uint8ClampedArray(Math.max(1, w * h) * 4);
    for (let yy = 0; yy < h; yy += 1) {
      const sy = Math.floor(y) + yy; if (sy < 0 || sy >= this.h) continue;
      for (let xx = 0; xx < w; xx += 1) {
        const sx = Math.floor(x) + xx; if (sx < 0 || sx >= this.w) continue;
        const si = (sy * this.w + sx) * 4; const di = (yy * w + xx) * 4;
        data[di] = this.fb[si]; data[di + 1] = this.fb[si + 1]; data[di + 2] = this.fb[si + 2]; data[di + 3] = this.fb[si + 3];
      }
    }
    return { width: w, height: h, data };
  }
  putImageData(imageData, x, y) {
    const { data, width: w, height: h } = imageData;
    this.calls.push({ op: 'putImageData', x: Math.round(x), y: Math.round(y), w, h });
    for (let yy = 0; yy < h; yy += 1) {
      const ty = Math.floor(y) + yy; if (ty < 0 || ty >= this.h) continue;
      for (let xx = 0; xx < w; xx += 1) {
        const tx = Math.floor(x) + xx; if (tx < 0 || tx >= this.w) continue;
        const si = (yy * w + xx) * 4; const ti = (ty * this.w + tx) * 4;
        this.fb[ti] = data[si]; this.fb[ti + 1] = data[si + 1]; this.fb[ti + 2] = data[si + 2]; this.fb[ti + 3] = 255;
      }
    }
  }
  fillText(text, x, y) {
    const s = String(text);
    this.calls.push({ op: 'fillText', text: s, x, y, style: this._fillCss, baseline: this.textBaseline, align: this.textAlign });
    const fw = Math.max(1, rope2TextWidth(s));
    const fx = this.textAlign === 'center' ? x - (fw >> 1) : x;
    const keep = [this._fillCss, this._alpha];
    this.fillRect(fx, y, fw, 11);
    this._fillCss = keep[0]; this._fill = parseCss(keep[0]); this._alpha = keep[1];
  }
}

function makeFb(w, h, fill) {
  const fb = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) { fb[i * 4] = fill[0]; fb[i * 4 + 1] = fill[1]; fb[i * 4 + 2] = fill[2]; fb[i * 4 + 3] = 255; }
  return fb;
}
const px = (fb, w, x, y) => [fb[(y * w + x) * 4], fb[(y * w + x) * 4 + 1], fb[(y * w + x) * 4 + 2]];
function regionMode(fb, w, h, { x, y, w: rw, h: rh }) {
  const counts = new Map();
  for (let yy = Math.max(0, y); yy < Math.min(h, y + rh); yy += 1) {
    for (let xx = Math.max(0, x); xx < Math.min(w, x + rw); xx += 1) {
      const k = css(...px(fb, w, xx, yy));
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  let best = null; let bestN = 0; let total = 0;
  for (const [k, n] of counts) { total += n; if (n > bestN) { bestN = n; best = k; } }
  return { mode: best, frac: total ? bestN / total : 0 };
}
function fracEqual(fbA, fbB, w, h, { x, y, w: rw, h: rh }) {
  let same = 0; let total = 0;
  for (let yy = Math.max(0, y); yy < Math.min(h, y + rh); yy += 1) {
    for (let xx = Math.max(0, x); xx < Math.min(w, x + rw); xx += 1) {
      total += 1;
      const i = (yy * w + xx) * 4;
      if (fbA[i] === fbB[i] && fbA[i + 1] === fbB[i + 1] && fbA[i + 2] === fbB[i + 2]) same += 1;
    }
  }
  return total ? same / total : 1;
}
function overlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/* ------------------------------------------------- fixtures (served data) */
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/font-glyphs.json', __TESTS_URL), 'utf8'));
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name, tag, seed) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id, i) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, tag: `${tag}${i}`, css: css((seed + i * 37) % 200 + 30, (seed + i * 61) % 180 + 30, (seed + i * 97) % 160 + 40), px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const fontBundle = { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page };
const hostAssets = {
  banks: {
    PRESS: bankStubs('i/IMG_PRESS', 'P', 11),
    GRADE: bankStubs('i/IMG_GRADE_12', 'G', 77),
    CMENU: bankStubs('i/IMG_CMENU', 'C', 131),
  },
  sprites: { TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), M_SUB: payloadRec('s/SPR_M_SUB') },
  spriteImages: {
    TITLE: bankStubs('i/IMG_TITLE', 'T', 7),
    MAIN: bankStubs('i/IMG_MAIN', 'M', 41),
    M_SUB: bankStubs('i/IMG_M_SUB', 'S', 83),
  },
  font: fontBundle,
};
const menuAssets = {
  banks: {
    GMEM: bankStubs('i/IMG_GMENU', 'GM', 5),
    CMENU: bankStubs('i/IMG_CMENU', 'C', 131),
    I: bankStubs('i/IMG_I', 'I', 200),
  },
  sprites: { GM_T: payloadRec('s/SPR_GM_T'), M_SUB: payloadRec('s/SPR_M_SUB') },
  spriteImages: { GM_T: bankStubs('i/IMG_GM_T', 'GT', 23), M_SUB: bankStubs('i/IMG_M_SUB', 'S', 83) },
  font: fontBundle, tick: 0,
};

/** Paint like the hosts do: backdrop + plan + cancel over the synthetic room. */
function composeTitle(plan) {
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const ctx = new TestCtx(fb, W, H);
  const backdrop = paintRoP2HostBackdrop(ctx, hostAssets);
  const audit = paintRoP2TitlePlan(ctx, plan, hostAssets);
  const cancel = paintRoP2HostCancel(ctx, hostAssets);
  return { fb, under, ctx, audit, backdrop, cancel };
}
function composeCollection(plan, subAction) {
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const ctx = new TestCtx(fb, W, H);
  const backdrop = paintRoP2HostBackdrop(ctx, hostAssets);
  const subtitle = paintRoP2HostSubTitle(ctx, hostAssets, subAction, 0);
  const audit = paintRoP2CollectionPlan(ctx, plan);
  const cancel = paintRoP2HostCancel(ctx, hostAssets);
  return { fb, under, ctx, audit, backdrop, subtitle, cancel };
}
// Layered expectations over the room: backdrop blend, then the panel alpha.
// Mode 3: T(s,d) = trunc(s*d/31) per 5-bit channel, green (g>>2)>>1, expanded 5->8 / 6->8.
const blendTable3 = (fgHex, bgRgb) => {
  const fg = hex2rgb(fgHex);
  const sR = fg[0] >> 3;
  const sG = (fg[1] >> 2) >> 1;
  const sB = fg[2] >> 3;
  const dR = bgRgb[0] >> 3;
  const dG = (bgRgb[1] >> 2) >> 1;
  const dB = bgRgb[2] >> 3;
  const tR = Math.trunc((sR * dR) / 31);
  const tG = Math.trunc((sG * dG) / 31);
  const tB = Math.trunc((sB * dB) / 31);
  const word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
  const expand5 = (v) => (v << 3) | (v >> 2);
  const expand6 = (v) => (v << 2) | (v >> 4);
  return [expand5((word >> 11) & 0x1f), expand6((word >> 5) & 0x3f), expand5(word & 0x1f)];
};
const BLEND = blendTable3('#3b5e41', ROOM);
// GameMenu_drawBack @0x47fd4 paints TWO white PERCENT-10 scanline passes over
// the blend (3px pitch 0x480b8 + 2px pitch 0x48150, the latter phase-flipped by
// the frame word), so a backdrop region carries four row classes: unlit, lit
// once (either pass), lit twice (y % 6 == 0 at phase 0). A region's mode is
// any of the three colours — a pin on ONE of them pinned the old single-pass
// port, not the native.
const SCAN1 = hex2rgb(mixCss('#ffffff', BLEND, 0.1));
const SCAN2 = hex2rgb(mixCss('#ffffff', SCAN1, 0.1));
const BACKDROP_MODES = [BLEND, SCAN1, SCAN2].map((b) => css(...b));
const SCAN1_SCALED = canvasMix([255, 255, 255], BLEND, 0.1);
const BACKDROP_MODES_SCALED = [BLEND, SCAN1_SCALED, canvasMix([255, 255, 255], SCAN1_SCALED, 0.1)].map((b) => css(...b));
const expBands = (bandCss, a) => [BLEND, SCAN1, SCAN2].map((b) => mixCss(bandCss, b, a));
// Title / Collection frames use GameMenu_drawBack's _bInGame=0 blend #555f57
// (0x483f8), not the in-game #3b5e41 (0x483dc).
const TITLE_BLEND = blendTable3('#555f57', ROOM);
const TITLE_SCAN1 = hex2rgb(mixCss('#ffffff', TITLE_BLEND, 0.1));
const TITLE_SCAN2 = hex2rgb(mixCss('#ffffff', TITLE_SCAN1, 0.1));
const TITLE_BACKDROP_MODES = [TITLE_BLEND, TITLE_SCAN1, TITLE_SCAN2].map((b) => css(...b));
const TITLE_SCAN1_SCALED = canvasMix([255, 255, 255], TITLE_BLEND, 0.1);
const TITLE_BACKDROP_MODES_SCALED = [TITLE_BLEND, TITLE_SCAN1_SCALED, canvasMix([255, 255, 255], TITLE_SCAN1_SCALED, 0.1)].map((b) => css(...b));
const expTitleBands = (bandCss, a) => [TITLE_BLEND, TITLE_SCAN1, TITLE_SCAN2].map((b) => mixCss(bandCss, b, a));

function titleAdapterOn(record) {
  const ds = {};
  const fb = makeFb(W, H, ROOM);
  const adapter = createRoP2TitleAdapter({
    ctx: new TestCtx(fb, W, H), publish: (k, v) => { ds[k] = String(v); }, gameTickMs: 50,
    content: () => content, assets: () => hostAssets,
    session: { titleActivate: (t, r) => record.push([t, r]), titleHasSave: () => true, titleOnPhase: () => {} },
  });
  return { adapter, ds, fb };
}
function hubAdapterOn() {
  const ds = {};
  const fb = makeFb(W, H, ROOM);
  const adapter = createRoP2CollectionHubAdapter({
    ctx: new TestCtx(fb, W, H), publish: (k, v) => { ds[k] = String(v); }, gameTickMs: 50,
    content: () => content, assets: () => hostAssets,
    session: { saveGameState: () => ({ itemSlots: [], collSwitch: 0 }), saveProfileState: () => ({ endings: [0, 0, 0, 0] }) },
  });
  return { adapter, ds, fb };
}

/* ------------------------------------------- chain 1a: start + confirm ---- */
test('depth start: backdrop + rows + cancel own every pixel; rows at the pinned coords', () => {
  const { CX, CY } = ROP2_TITLE_LCD;
  const plan = describeRoP2StartMenuDraw({ sel: 1, texts: ['처음부터', '불러오기', '다시하기', '컬렉션 리스트'], subTitle: 0 });
  const { fb, under, audit } = composeTitle(plan);
  // Backdrop blend repaints the row band (right of the pills, no covers/subtitle here).
  const band = { x: 196, y: 150, w: 36, h: 30 };
  assert.ok(fracEqual(fb, under, W, H, band) < 0.05, 'row band shows no underlay');
  assert.ok(TITLE_BACKDROP_MODES.includes(regionMode(fb, W, H, band).mode), 'row band mode is the 50% title blend (either scanline class)');
  // Cancel band paints (window x0..110 avoids the CMENU 6 label blit AND the
  // CMENU[1] bottom-right cover, x >= 115: with the native two scanline passes
  // only three of the nine band rows stay unlit, so a window that includes the
  // cover would make the band-over-cover colour the plurality).
  const cb = { x: 0, y: 391, w: 110, h: 9 };
  assert.ok(fracEqual(fb, under, W, H, cb) < 0.05, 'cancel band shows no underlay');
  assert.ok(expTitleBands('#0e110c', 0.8).includes(regionMode(fb, W, H, cb).mode), 'cancel band mode is the 80% band blend');
  // Rows: pinned centres/ys, selected 144 / unselected 132, disjoint runs.
  const rects = audit.audit.filter((a) => a.kind === 'sel-rect');
  assert.deepEqual(rects.map((r) => [r.x, r.y, r.w, r.h, r.selected]),
    [[54, 142, 132, 16, false], [48, 170, 144, 16, true], [54, 198, 132, 16, false], [54, 226, 132, 16, false]]);
  const texts = audit.audit.filter((a) => a.kind === 'text');
  assert.equal(texts.length, 4);
  const runs = texts.map((t) => ({ x: t.x, y: t.y, w: rope2TextWidth(t.text), h: 11 }));
  for (let i = 0; i < runs.length; i += 1) {
    assert.equal(texts[i].y, ROP2_START_MENU.rowYs[i] + 3, `row ${i} y`);
    assert.equal(texts[i].x, CX - (rope2TextWidth(texts[i].text) >> 1), `row ${i} centred on CX=${CX}`);
    for (let j = i + 1; j < runs.length; j += 1) assert.ok(!overlap(runs[i], runs[j]), `rows ${i}/${j} disjoint`);
  }
  assert.ok(CY === 200 && ROP2_START_MENU.rowYs[0] === CY - 58, 'rows derive from the live CY word');
});

test('depth confirm: info frame + band + labels at the NewGame_Render coords', () => {
  const { CX, CY } = ROP2_TITLE_LCD;
  const body = '저장한 데이터를 불러옵니다.;이대로 진행하시겠습니까?';
  const plan = describeRoP2ConfirmDraw({ sel: 1, bodyText: body, rowLabels: ['예', '아니오'], infoLines: ['1층 현관', '양수연 00:00:00'] });
  const { fb, under, audit } = composeTitle(plan);
  // Info frame fill (50% #7d846a over the blend) owns its rect (text-free window above line 1).
  const info = { x: 48, y: 138, w: 144, h: 8 };
  assert.ok(fracEqual(fb, under, W, H, info) < 0.05, 'info frame shows no underlay');
  assert.ok(expTitleBands('#7d846a', 0.5).includes(regionMode(fb, W, H, info).mode), 'info fill mode is the 50% round-rect fill');
  // Band body (80% black over the blend) owns its rect (window above line 1).
  const bodyRect = { x: 10, y: 204, w: 220, h: 9 };
  assert.ok(fracEqual(fb, under, W, H, bodyRect) < 0.05, 'band body shows no underlay');
  assert.ok(expTitleBands('#000000', 0.8).includes(regionMode(fb, W, H, bodyRect).mode), 'band body mode is the 80% black');
  // Geometry is relative to the live LCD words, values are the native words.
  assert.deepEqual([ROP2_CONFIRM_POPUP.band.y, ROP2_CONFIRM_POPUP.msg.y, ROP2_CONFIRM_POPUP.noticeMsgY], [CY + 1, CY + 14, CY + 27 - 5]);
  assert.deepEqual([ROP2_CONFIRM_POPUP.info.x, ROP2_CONFIRM_POPUP.info.y], [CX - 0x52, CY - 0x3f]);
  const texts = audit.audit.filter((a) => a.kind === 'text');
  const ys = texts.map((t) => t.y);
  assert.deepEqual(ys.slice(0, 2), [CY - 53, CY - 39], 'info lines at 147/161');
  assert.deepEqual(ys.slice(2, 4), [CY + 14, CY + 30], 'message lines at 214/230 (step HEIGHT_HAN+5=16 @0x55360, audit popup-multiline-pitch-15 — a move back to 214/229 re-asserts RoP1s 15px step)');
  assert.deepEqual(ys.slice(4), [CY + 78, CY + 78], 'row labels at 278');
  const runs = texts.map((t) => ({ x: t.x, y: t.y, w: rope2TextWidth(t.text), h: 11 }));
  for (let i = 0; i < runs.length; i += 1) {
    for (let j = i + 1; j < runs.length; j += 1) assert.ok(!overlap(runs[i], runs[j]), `texts ${i}/${j} disjoint`);
  }
  const rows = audit.audit.filter((a) => a.kind === 'sel-rect');
  assert.deepEqual(rows.map((r) => [r.x, r.selected]), [[45, false], [129, true]]);
  assert.deepEqual(plan.notes, [], 'info lines supplied: no fail-closed note');
  const planNull = describeRoP2ConfirmDraw({ sel: 1, bodyText: body, rowLabels: ['예', '아니오'] });
  assert.deepEqual(planNull.notes, ['save-info-unavailable:floor/room/time (pre-game save readers)'], 'missing save words fail closed BY NAME');
});

test('depth confirm delete-notice: single pill + OK label + centred line', () => {
  const { CX, CY } = ROP2_TITLE_LCD;
  const plan = describeRoP2ConfirmDraw({ sel: 0, bodyText: '삭제되었습니다.', deleteNotice: true, rowLabels: ['OK'] });
  const rows = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.equal(rows.length, 1, 'one pill');
  assert.deepEqual([rows[0].x, rows[0].anchor, rows[0].selected], [CX, 0x11, true], 'centred single pill, selected: true per native NewGame_Render 0x75a20');
  const labels = plan.draws.filter((d) => d.kind === 'text' && d.y === CY + 78);
  assert.equal(labels.length, 1);
  assert.deepEqual([labels[0].x, labels[0].text], [CX, 'OK']);
  const msg = plan.draws.filter((d) => d.kind === 'text' && d.y !== CY + 78);
  assert.deepEqual(msg.map((m) => m.y), [CY + 27 - 5], 'notice line at 222');
});

/* ------------------------------------------- chain 1b: hub views ---------- */
test('depth hub-main: frame fill + band body + pills at 48/54; texts centred', () => {
  const { CY } = ROP2_TITLE_LCD;
  const rows = ['엔딩 0/30', '캐릭터 10 · 프로필 0/90', '키워드 0/165'];
  const plan = describeRoP2CollectionDraw({ view: 'main', heading: '엔딩 0/30', sel: 0, percent: 0, popup: '선택하십시오.', rows });
  const { fb, under, ctx, audit, subtitle } = composeCollection(plan, 6);
  assert.equal(subtitle.painted, true, 'M_SUB action 6 paints');
  assert.equal(subtitle.action, 6);
  // Header frame fill (50% #7d846a; text-free window left of the centred header).
  const fr = { x: 40, y: 139, w: 30, h: 16 };
  assert.ok(fracEqual(fb, under, W, H, fr) < 0.05, 'header frame shows no underlay');
  assert.ok(expBands('#7d846a', 0.5).includes(regionMode(fb, W, H, fr).mode), 'header fill mode is the 50% round-rect fill');
  // Popup band body (80% black; window between the top bands and line 1 at 184).
  const band = { x: 10, y: 175, w: 220, h: 8 };
  assert.ok(fracEqual(fb, under, W, H, band) < 0.05, 'band body shows no underlay');
  assert.ok(expBands('#000000', 0.8).includes(regionMode(fb, W, H, band).mode), 'band body mode is the 80% black');
  // Pills land at the native anchored boxes (selected 48/144, unselected 54/132).
  const pills = audit.rects.filter((r) => !r.frame && !r.popup);
  assert.deepEqual(pills.map((r) => [r.x, r.y, r.w, r.selected]), [[48, 236, 144, true], [54, 261, 132, false], [54, 286, 132, false]]);
  const pillPx = regionMode(fb, W, H, { x: 48, y: 236, w: 144, h: 16 });
  assert.equal(pillPx.mode, PILL_SEL, 'selected pill body paints at the native rect');
  // Texts: audit carries native centres; calls centre on the top baseline.
  const calls = ctx.calls.filter((c) => c.op === 'fillText');
  assert.ok(calls.length >= 4, 'header + popup + 3 rows paint');
  for (const c of calls) {
    assert.equal(c.align, 'center', `'${c.text.slice(0, 12)}' centred`);
    assert.equal(c.baseline, 'top', `'${c.text.slice(0, 12)}' top-baselined`);
    assert.equal(c.x, 120, `'${c.text.slice(0, 12)}' at CX`);
  }
  const header = calls[0];
  assert.deepEqual([header.y, header.style], [CY - 58, '#fdff9a'], 'header at 142 in 0xFDFF9A');
  assert.deepEqual(audit.texts.map((t) => t.y), [CY - 58, CY - 16, CY + 39, CY + 64, CY + 89], 'text rows at 142/184/239/264/289');
  const runs = calls.map((c) => { const w = rope2TextWidth(c.text); return { x: c.x - (w >> 1), y: c.y, w, h: 11 }; });
  for (let i = 0; i < runs.length; i += 1) {
    for (let j = i + 1; j < runs.length; j += 1) assert.ok(!overlap(runs[i], runs[j]), `hub texts ${i}/${j} disjoint`);
  }
});

test('depth hub-endmenu: header + 30 cells at the grid coords', () => {
  const cells = Array.from({ length: 30 }, (_, i) => ({ open: i % 3 !== 0, seen: true, badge: 0, index: i }));
  const plan = describeRoP2CollectionDraw({ view: 'endmenu', heading: '엔딩', cells, sel: 0, openTotal: 20, lockedLabel: '미입수 엔딩' });
  const { fb, under, audit, subtitle } = composeCollection(plan, 9);
  assert.equal(subtitle.action, 9, 'M_SUB action 9 paints');
  const g = ROP2_COLLECTION_ENDMENU;
  assert.deepEqual([g.x0, g.y0, g.pitchX, g.pitchY], [26, 167, 24, 23]);
  const icons = audit.icons.filter((c) => c.kind === 'kw-icon');
  assert.equal(icons.length, 30, '30 cell icons audited');
  // Cell 0 is locked (0%3===0) → GMEM dot at cell+(4,6); cell 29 is open → CMENU 15 at the cell.
  assert.deepEqual([icons[0].x, icons[0].y, icons[0].child], [26 + 4, 167 + 6, 0], 'locked cell 0 draws the dot at cell+(4,6)');
  assert.deepEqual([icons[29].x, icons[29].y, icons[29].child], [26 + 24 * 5, 167 + 23 * 3, 15], 'open id 29 at col 5 row 3');
  const cellPx = regionMode(fb, W, H, { x: 26, y: 167, w: 21, h: 21 });
  assert.notEqual(cellPx.mode, css(...ROOM), 'cell paints over the room');
  assert.ok(fracEqual(fb, under, W, H, { x: 26, y: 167, w: 188, h: 92 }) < 0.05, 'grid shows no underlay');
  const fr = { x: 40, y: 139, w: 30, h: 16 };
  assert.ok(expBands('#7d846a', 0.5).includes(regionMode(fb, W, H, fr).mode), 'endmenu header fill matches the main header');
});

test('depth hub-char (adapter): header at 131 + centred names/jobs', () => {
  const { adapter, ds, fb } = hubAdapterOn();
  adapter.mount();
  adapter.handlePointer(120, 268); // main row 1 cursor move
  adapter.paint(); // the rendered frame consumes the pending point (MainFrame_initTouchPoint @0x5be94)
  adapter.handlePointer(120, 268); // main row 1 -> char
  assert.equal(ds.rop2CollectionView, 'char');
  const under = makeFb(W, H, ROOM);
  const audit = adapter.paint();
  assert.ok(audit && audit.subtitle && audit.subtitle.painted, 'subtitle composes');
  assert.equal(audit.subtitle.action, 7, 'char subtitle action 7');
  const header = audit.texts[0];
  assert.deepEqual([header.x, header.y], [120, ROP2_COLLECTION_CHAR_HEADER.y], 'char header centred at (120,131)');
  assert.match(String(header.text), /0\/90$/, 'char header carries open/90');
  const names = audit.texts.filter((t) => t.kind === 'char-name');
  assert.ok(names.length > 0, 'names paint');
  assert.ok(names.every((t) => t.x === 87), 'names centred on 87');
  const jobs = audit.texts.filter((t) => t.kind === 'char-job');
  assert.ok(jobs.every((t) => t.x === 153), 'jobs centred on 153');
  const pills = audit.rects.filter((r) => !r.frame && !r.popup);
  assert.deepEqual(pills.map((r) => [r.x, r.y, r.w, r.h, r.selected])[0], [43, 150, 154, 15, true], 'selected char pill at (43,150,154,15)');
  assert.ok(pills.slice(1).every((r) => r.x === 50 && r.w === 141 && r.h === 15 && !r.selected), 'unselected char pills at (50,*,141,15)');
  assert.ok(fracEqual(fb, under, W, H, { x: 43, y: 150, w: 154, h: 15 }) < 0.05, 'char row 0 shows no underlay');
  assert.equal(regionMode(fb, W, H, { x: 43, y: 150, w: 154, h: 15 }).mode, PILL_SEL, 'selected char pill body paints');
});

test('depth hub-detail: banded frame + centred title; locked labels by kind', () => {
  for (const [dscKind, lockedLabel, subAction, line2Y] of [['end', '미입수 엔딩', 9, 225], ['keyword', '미입수 키워드', 8, 225]]) {
    const plan = describeRoP2CollectionDraw({ view: 'detail', detail: { title: 'catalog-row', sw: 0 }, dscKind, page: 0, pages: 1, lockedLabel });
    const { fb, under, ctx, audit, subtitle } = composeCollection(plan, subAction);
    assert.equal(subtitle.action, subAction, `${dscKind} keeps the parent subtitle`);
    // Dsc frame body (60% black over the blend; window below the dots row).
    const body = { x: 10, y: 230, w: 220, h: 20 };
    assert.ok(fracEqual(fb, under, W, H, body) < 0.05, `${dscKind} frame shows no underlay`);
    assert.ok(expBands('#000000', 0.6).includes(regionMode(fb, W, H, body).mode), `${dscKind} frame body is the 60% black`);
    const calls = ctx.calls.filter((c) => c.op === 'fillText');
    assert.equal(calls.length, 3, 'locked num prefix + subject + second line (KeywordMenu_drawTitle @0x594e8)');
    const w1 = rop2HfGetWidth('01.');
    const w2 = rop2HfGetWidth(lockedLabel);
    const x0 = 120 - ((w1 + w2) >> 1);
    assert.deepEqual([calls[0].x, calls[0].y, calls[0].text, calls[0].align, calls[0].baseline], [x0, 191, '01.', 'left', 'top'], `locked num prefix at (${x0},191)`);
    assert.deepEqual([calls[1].x, calls[1].y, calls[1].text, calls[1].align, calls[1].baseline], [x0 + w1, 191, lockedLabel, 'left', 'top'], `locked subject at (${x0 + w1},191)`);
    assert.equal(audit.texts[0].y, ROP2_COLLECTION_DSC.titleY, 'locked title at the pinned y');
    assert.deepEqual([calls[2].x, calls[2].y, calls[2].text, calls[2].align, calls[2].baseline], [120, line2Y, lockedLabel, 'center', 'top'], `locked second line at (120,${line2Y})`);
  }
  // Unlocked keyword detail: num-title centred as prefix+subject, body left at 26, disjoint.
  const plan = describeRoP2CollectionDraw({
    view: 'detail', dscKind: 'keyword', page: 0, pages: 1,
    detail: { title: '메뉴 사용', body: '밤 11시에 이방 저방에서;소리가 들린다.', subject: '밤 11시', sw: 2 },
  });
  const { ctx } = composeCollection(plan, 8);
  const calls = ctx.calls.filter((c) => c.op === 'fillText');
  const w1 = rop2HfGetWidth('01.');
  const w2 = rop2HfGetWidth('메뉴 사용');
  const x0 = 120 - ((w1 + w2) >> 1);
  const prefix = calls.find((c) => /^\d\d\./.test(c.text));
  const subject = calls.find((c) => c.text === '메뉴 사용');
  assert.ok(prefix, 'num-title prefix paints');
  assert.ok(subject, 'num-title subject paints');
  assert.deepEqual([prefix.x, prefix.y, prefix.align], [x0, 191, 'left'], `num-title prefix at (${x0},191)`);
  assert.deepEqual([subject.x, subject.y, subject.align], [x0 + w1, 191, 'left'], `num-title subject at (${x0 + w1},191)`);
  const bodyCalls = calls.filter((c) => !/^\d\d\./.test(c.text) && c.text !== '메뉴 사용');
  assert.ok(bodyCalls.length > 0, 'desc body paints');
  for (const bc of bodyCalls) {
    assert.deepEqual([bc.x, bc.align], [26, 'left'], 'desc body left at 26');
  }
  const runs = calls.map((c) => { const w = rope2TextWidth(c.text); return { x: c.align === 'center' ? c.x - (w >> 1) : c.x, y: c.y, w, h: 11 }; });
  for (let i = 0; i < runs.length; i += 1) {
    for (let j = i + 1; j < runs.length; j += 1) assert.ok(!overlap(runs[i], runs[j]), `detail texts ${i}/${j} disjoint`);
  }
});

test('depth title-options overlay: no up tabs out of game; chrome composes', () => {
  const entries = content.textBanks['t/T_SYS'].entries;
  const plan = describeRoP2OptMenuDraw({
    sel: 2, labels: [2, 3, 4, 5, 6, 7, 8, 9].map((id) => entries[id]),
    values: [1, 1, 1, 4, 0, 1, 0, 0],
    valueStrings: { on: entries[10], off: entries[11], basic: entries[12], word: entries[13] },
    head: { inGame: false },
  });
  assert.ok(!plan.draws.some((d) => d.kind === 'leaf-strip'), 'title-side overlay emits no up tabs');
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const ctx = new TestCtx(fb, W, H);
  const secAssets = {
    banks: { CMENU: menuAssets.banks.CMENU }, sprites: { M_SUB: menuAssets.sprites.M_SUB },
    spriteImages: { M_SUB: menuAssets.spriteImages.M_SUB }, font: fontBundle,
  };
  const backdrop = paintRoP2HostBackdrop(ctx, secAssets);
  const subtitle = paintRoP2HostSubTitle(ctx, secAssets, 1, 0);
  const audit = paintRoP2SecondaryPlan(ctx, plan, secAssets);
  const cancel = paintRoP2HostCancel(ctx, secAssets);
  assert.equal(backdrop.painted, true);
  assert.equal(subtitle.painted, true, 'M_SUB action 1 paints');
  assert.equal(cancel.painted, true);
  assert.ok(fracEqual(fb, under, W, H, { x: 20, y: 150, w: 200, h: 120 }) < 0.05, 'row zone shows no underlay');
  assert.ok(fracEqual(fb, under, W, H, { x: 0, y: 391, w: 200, h: 9 }) < 0.05, 'cancel band shows no underlay');
  const rows = audit.audit.filter((a) => a.kind === 'sel-rect');
  assert.equal(rows.length, 8, '8 row pills');
  assert.deepEqual([rows[0].x, rows[0].y, rows[2].x, rows[2].w], [50, 134, 43, 154], 'unselected 50/140, selected 43/154');
  assert.ok(audit.audit.some((a) => a.kind === 'cancel-band'), 'cancel marker audited');
});

test('shot-B regression: start over a hub-painted canvas owns its band', () => {
  const record = [];
  const { adapter, fb } = titleAdapterOn(record);
  adapter.mount();
  adapter.handlePointer(120, 200); adapter.handlePointer(120, 200); adapter.tick(50 * 40);
  adapter.handlePointer(94 + 27, 136 + 7); // menu row 0 -> start
  adapter.paint(); // start over the menu
  // Paint the hub onto the shared canvas, then leave its pixels stale (hub
  // dismiss keeps the last hub frame on screen — the shot-B setup).
  const hubPlan = describeRoP2CollectionDraw({ view: 'main', heading: '엔딩 0/30', sel: 0, percent: 0, popup: '', rows: ['엔딩 0/30', '캐릭터 10 · 프로필 0/90', '키워드 0/165'] });
  paintRoP2HostBackdrop(new TestCtx(fb, W, H), hostAssets);
  paintRoP2CollectionPlan(new TestCtx(fb, W, H), hubPlan);
  const stale = Uint8ClampedArray.from(fb);
  adapter.paint(); // start repaints over the stale hub surface
  const band = { x: 0, y: 137, w: 240, h: 120 };
  assert.ok(fracEqual(fb, stale, W, H, band) < 0.5, `start band mostly fresh (got ${fracEqual(fb, stale, W, H, band).toFixed(3)})`);
  // And the composed audit still carries the plan audit for the headless mirror.
  const audit = adapter.paint();
  assert.equal(audit.kind, 'rop2-start-menu');
  assert.ok(Array.isArray(audit.audit) && audit.audit.length > 0, 'plan audit intact');
  assert.ok(audit.backdrop && audit.backdrop.painted, 'backdrop audit attached');
  assert.ok(audit.cancel && audit.cancel.painted, 'cancel audit attached');
});

/* ------------------------------------------------ chain 2: notebook ----- */
function menuExtra(over = {}) {
  const kwSwitch = new Map(content.keywords.map((k) => [k.id, 2]));
  return {
    rosterIds: content.chars.map((c) => c.id),
    seen: new Set(), kwSwitch,
    kwEnabled: (id) => keywordSwitchEnabled(kwSwitch.get(id)),
    profileEnabled: () => true, profileSwitch: new Map(content.profiles.map((p) => [p.id, 1])),
    inGame: true, mapIndex: 7, optValues: [1, 1, 1, 4, 0, 1, 0, 0],
    ...over,
  };
}
function composeMenu(menu) {
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const ctx = new TestCtx(fb, W, H);
  const ops = describeRoP2MenuDraw(menu, { inventory: [0, 1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], mapId: 7 }, content, menuExtra());
  const audit = paintRoP2Menu(ctx, ops, menuAssets);
  return { fb, under, ctx, ops, audit };
}
const BACKDROP_WIN = { x: 150, y: 60, w: 60, h: 30 }; // no covers/subtitle/rows
const CANCEL_WIN = { x: 0, y: 391, w: 200, h: 9 }; // label-free band window

test('depth menu leaves: backdrop + cancel repaint every depth; texts disjoint', () => {
  const depths = [
    ['overview', { open: true, overview: true, tab: 0, sel: 0, anim: 0 }],
    ['item', { open: true, tab: 0, sel: 0, anim: 0 }],
    ['char', { open: true, tab: 1, sel: 0, anim: 0 }],
    ['char-info', { open: true, tab: 1, sel: 0, sub: 'char-info', charId: 0, subSel: 0, anim: 0 }],
    ['keyword', { open: true, tab: 2, sel: 0, cat: 0, kwTab: 0, anim: 0 }],
    ['keyword-dsc', { open: true, tab: 2, sel: 0, cat: 0, sub: 'keyword-dsc', dscIdx: 0, dscSel: 0, anim: 0 }],
    ['map', { open: true, tab: 3, sel: 0, anim: 0 }],
    ['opt', { open: true, tab: 4, sel: 3, anim: 0 }],
    ['sys', { open: true, tab: 5, sel: 0, anim: 0 }],
  ];
  for (const [label, menu] of depths) {
    const { fb, under, ops, audit } = composeMenu(menu);
    assert.ok(ops, `${label}: plan builds`);
    assert.ok(fracEqual(fb, under, W, H, BACKDROP_WIN) < 0.05, `${label}: backdrop shows no underlay`);
    assert.ok(BACKDROP_MODES.includes(regionMode(fb, W, H, BACKDROP_WIN).mode), `${label}: backdrop mode is the 50% blend (either scanline class)`);
    assert.ok(fracEqual(fb, under, W, H, CANCEL_WIN) < 0.05, `${label}: cancel shows no underlay`);
    assert.ok(ops.draws.some((d) => d.kind === 'cancel-band'), `${label}: cancel emitted`);
    // Menu audits carry native centres for centred kinds (first-line footprints;
    // multi-line desc bodies are bound by their plan width/maxLines pins).
    const runs = (audit.text ?? []).map((t) => {
      const w = Math.max(1, rope2TextWidth(String(t.text ?? '').slice(0, 24)));
      const centred = t.kind === 'opt-label' || t.kind === 'num-title' || t.anchor === 1;
      return { x: centred ? t.x - (w >> 1) : t.x, y: t.y, w, h: 11 };
    });
    for (let i = 0; i < runs.length; i += 1) {
      for (let j = i + 1; j < runs.length; j += 1) assert.ok(!overlap(runs[i], runs[j]), `${label}: texts ${i}/${j} disjoint`);
    }
  }
});

test('depth opt/sys: a drawMenuSelRect pill behind EVERY row at 43/50', () => {
  const opt = composeMenu({ open: true, tab: 4, sel: 3, anim: 0 });
  const optPills = opt.ops.draws.filter((d) => d.kind === 'opt-row');
  assert.equal(optPills.length, 8, '8 opt pills');
  assert.deepEqual(optPills.map((d) => [d.y, d.w, d.selected]),
    [134, 154, 174, 194, 214, 234, 254, 274].map((y) => [y, y === 194 ? 154 : 140, y === 194]));
  assert.ok(optPills.every((d) => d.x === 120 && d.anchor === 0x11), 'opt pills centred on CX anchor 0x11');
  assert.equal(regionMode(opt.fb, W, H, { x: 43, y: 194, w: 154, h: 16 }).mode, PILL_SEL, 'selected opt pill body at (43,194)');
  assert.equal(regionMode(opt.fb, W, H, { x: 50, y: 134, w: 140, h: 16 }).mode, PILL_NORM, 'unselected opt pill body at (50,134)');
  const sys = composeMenu({ open: true, tab: 5, sel: 0, anim: 0 });
  const sysPills = sys.ops.draws.filter((d) => d.kind === 'opt-row');
  assert.equal(sysPills.length, 4, '4 sys pills');
  assert.deepEqual(sysPills.map((d) => [d.y, d.w, d.selected]),
    [170, 190, 210, 230].map((y) => [y, y === 170 ? 154 : 140, y === 170]));
  assert.equal(regionMode(sys.fb, W, H, { x: 43, y: 170, w: 154, h: 16 }).mode, PILL_SEL, 'selected sys pill body at (43,170)');
  assert.equal(regionMode(sys.fb, W, H, { x: 50, y: 190, w: 140, h: 16 }).mode, PILL_NORM, 'unselected sys pill body at (50,190)');
  const quit = composeMenu({ open: true, tab: 5, sel: 3, quitConfirm: { v: 0 }, anim: 0 });
  const qpills = quit.ops.draws.filter((d) => d.kind === 'opt-row' && d.y === 251);
  assert.equal(qpills.length, 2, 'both quit buttons paint');
  assert.deepEqual(qpills.map((d) => [d.x, d.w, d.selected]), [[40, 66, false], [134, 66, true]],
    'CENTRES CX-0x2f=73 / CX+0x2f=167 (0x4849c sub r0,r0,#0x2f) — top-lefts 40/134, exactly the touch zones (0x45e30 sub r2,r5,#0x50 / 0x45e8c add r5,#0xe); move back = the 91/149 decimal-slip pill pair at 58/116');
});

test('depth keyword-dsc: banded frame + centred num-title + left body', () => {
  const { fb, under, ops } = composeMenu({ open: true, tab: 2, sel: 0, cat: 0, sub: 'keyword-dsc', dscIdx: 0, dscSel: 0, anim: 0 });
  const frame = ops.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h, frame.mode, frame.alphaPct], [0, 137, 240, 196, 1, 0x3c], 'dsc frame is the XYWH style-1 call at alpha 60');
  const body = { x: 10, y: 310, w: 40, h: 20 };
  assert.ok(fracEqual(fb, under, W, H, body) < 0.05, 'dsc body shows no underlay');
  assert.ok(expBands('#000000', 0.6).includes(regionMode(fb, W, H, body).mode), 'dsc body mode is the 60% black');
  const top = { x: 150, y: 137, w: 80, h: 1 };
  assert.ok(expBands('#898989', 0.6).includes(regionMode(fb, W, H, top).mode), 'dsc top band is the style-1 0x898989');
  const nt = ops.draws.find((d) => d.kind === 'num-title');
  assert.deepEqual([nt.cx, nt.y], [120, 191], 'num-title centred at (120,191)');
});

test('depth sys overlays: help tab glyphs + quit pills paint at the native coords (both sizes)', () => {
  // HelpMenu_Render @0x485d8: the 8 section tabs are CMENU glyph blits
  // (plain child 0x11, selected 0x10, 9x14, x (CX-0x2e)+12i, y CY-0x14 —
  // 0x486f4/0x48708/0x48720), NOT an 'n/8' text stand-in.
  const help = composeMenu({ open: true, tab: 5, sel: 2, help: { section: 3, page: 0 }, anim: 0 });
  const tabs = help.ops.draws.filter((d) => d.kind === 'help-tab');
  assert.equal(tabs.length, 8, 'eight tab glyphs');
  assert.deepEqual(tabs.map((d) => [d.child, d.x, d.y, d.anchor]),
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i === 3 ? 0x10 : 0x11, 74 + 12 * i, 180, 9]),
    'selected glyph child 16 at the section, 17 elsewhere, on the 12px ladder');
  assert.ok(!help.ops.draws.some((d) => d.kind === 'opt-label' && /\/8$/.test(String(d.text))),
    'move back = the "section x/8" text stand-in for the CMENU 16/17 glyphs returns');
  const glyph = help.ctx.calls.filter((c) => c.op === 'drawImage' && (c.tag === 'C16' || c.tag === 'C17'));
  assert.equal(glyph.length, 8, 'every glyph blits through the anchored image path');
  assert.deepEqual(glyph.map((c) => [c.x, c.y]), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [74 + 12 * i, 180]));

  // QuitGame_Render @0x4849c/0x484d8: pill CENTRES CX-0x2f=73 / CX+0x2f=167 —
  // anchored lefts 40/134, exactly the checkTouchPoint zones @0x45e30/0x45e8c.
  const quit = composeMenu({ open: true, tab: 5, sel: 3, quitConfirm: { v: 0 }, anim: 0 });
  assert.equal(regionMode(quit.fb, W, H, { x: 44, y: 252, w: 58, h: 13 }).mode, PILL_NORM,
    'v 0 = 아니오 held: the YES pill (left x 40) paints UNSELECTED #1e2217');
  assert.equal(regionMode(quit.fb, W, H, { x: 137, y: 252, w: 58, h: 13 }).mode, PILL_SEL,
    'the NO pill (left x 134) paints SELECTED #444738');
  const gap = regionMode(quit.fb, W, H, { x: 108, y: 251, w: 24, h: 16 });
  assert.ok(BACKDROP_MODES.includes(gap.mode),
    `the 106..134 inter-pill gap stays pure backdrop (old 91/149 pair painted pill into it): ${gap.mode}`);
  // Same geometry at 320x480 client pixels (non-uniform scale, logical 240x400).
  const fb2 = makeFb(320, 480, ROOM);
  const ctx2 = new TestCtx(fb2, 320, 480);
  ctx2.setTransform(320 / 240, 0, 0, 480 / 400, 0, 0);
  paintRoP2Menu(ctx2, quit.ops, menuAssets);
  assert.equal(regionMode(fb2, 320, 480, { x: 64, y: 310, w: 60, h: 12 }).mode, PILL_NORM_SCALED,
    'scaled yes-pill body (logical 43..103) still unselected grey');
  assert.equal(regionMode(fb2, 320, 480, { x: 190, y: 310, w: 60, h: 12 }).mode, PILL_SEL_SCALED,
    'scaled no-pill body (logical 137..197) still selected gold-brown');
});

/* --------------------------------------- size-proof + blank control ------ */
test('painters assume no backing size: the start frame scales to 320x480', () => {
  const plan = describeRoP2StartMenuDraw({ sel: 0, texts: ['처음부터', '불러오기', '다시하기', '컬렉션 리스트'], subTitle: 0 });
  const under = makeFb(320, 480, ROOM);
  const fb = makeFb(320, 480, ROOM);
  const ctx = new TestCtx(fb, 320, 480);
  ctx.setTransform(320 / 240, 0, 0, 480 / 400, 0, 0); // logical 240x400 -> 320x480 backing
  paintRoP2HostBackdrop(ctx, hostAssets);
  paintRoP2TitlePlan(ctx, plan, hostAssets);
  paintRoP2HostCancel(ctx, hostAssets);
  // Scaled row band (0,137,240,120) -> (0,182.7,320,160): right of the pills.
  // (Fractional scanline rows inflate under ceil, so either row phase proves the paint.)
  const band = { x: 264, y: 240, w: 48, h: 40 };
  assert.ok(fracEqual(fb, under, 320, 480, band) < 0.05, 'scaled band shows no underlay');
  assert.ok(TITLE_BACKDROP_MODES_SCALED.includes(regionMode(fb, 320, 480, band).mode), 'scaled band mode is the 50% title blend (either scanline class)');
  // Scaled selected pill (48,142,144,16) -> x64..256, y170.4..189.6.
  const pill = { x: 80, y: 174, w: 160, h: 12 };
  assert.equal(regionMode(fb, 320, 480, pill).mode, PILL_SEL_SCALED, 'scaled pill body paints');
});

test('depth hub-keyword: hub fill + tabs + 32-grid + footer; art blits with banks, boxes without', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'keyword', heading: '달성도', openTotal: 0, cat: 0, sel: 0, gridFocus: true,
    content, kwSwitch: () => 0, mapIndex: 0,
  });
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const ctx = new TestCtx(fb, W, H);
  paintRoP2HostBackdrop(ctx, hostAssets);
  const audit = paintRoP2CollectionPlan(ctx, plan, menuAssets);
  paintRoP2HostCancel(ctx, hostAssets);
  // Hub fill (80,140,84,20) paints before the strip; header text at y145.
  // The hub fill is the OPAQUE DM_FillRectRGB (no alpha slot): its pixels are
  // 0x7b7e6e's packed 565 word, whatever lies beneath.
  assert.equal(regionMode(fb, W, H, { x: 80, y: 155, w: 84, h: 5 }).mode, rop2Css565('#7b7e6e'), 'hub fill owns its band');
  const tabs = audit.icons.filter((c) => c.kind === 'kw-tab');
  assert.equal(tabs.length, 4, '4 strip tabs');
  assert.ok(tabs.every((t) => t.blitted), 'tabs blit with banks (no fallback)');
  const dots = audit.icons.filter((c) => c.kind === 'kw-icon');
  assert.ok(dots.length > 0 && dots.every((d) => d.blitted && d.child === 0), 'sw0 type-0 cells blit the GMEM dot');
  assert.ok(audit.missingArt.length === 0, `no missing art with full banks (got ${JSON.stringify(audit.missingArt).slice(0, 200)})`);
  // Without banks the SAME plan degrades to exact-geometry boxes, every miss listed.
  const ctx2 = new TestCtx(makeFb(W, H, ROOM), W, H);
  const audit2 = paintRoP2CollectionPlan(ctx2, plan);
  assert.ok(audit2.missingArt.length > 0, 'missing banks are listed, never silent');
  assert.ok(audit2.icons.every((c) => c.blitted === false), 'fallback boxes, no blits');
});

test('depth hub-profile: band + labels/fields + 5x2 grid + edge-box footer; portrait audits without art', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'profile', charId: 0, sel: 0, content,
    profileSwitch: () => 3, charAction: 22, tick: 0,
  });
  const { fb, under, ctx, audit } = composeCollection(plan, 7);
  assert.ok(expBands('#000000', 0x46 / 100).includes(regionMode(fb, W, H, { x: 10, y: 165, w: 220, h: 5 }).mode), 'ci band owns its row (70% black)');
  assert.equal(audit.icons.filter((c) => c.kind === 'ci-label').length, 5, '5 field labels');
  assert.equal(audit.texts.filter((c) => c.kind === 'ci-field').length, 4, '4 field texts');
  assert.ok(audit.rects.some((r) => r.edgeBox && r.w === 117 && r.h === 18), 'footer edge box (21,336,117,18)');
  const portrait = audit.sprites.find((s) => s.sprite === 'CH_00');
  assert.equal(portrait.action, 22, 'portrait sprite + hub action audited');
  assert.equal(portrait.parts, 0, 'no CH art in the host bundle (app.js DIFF pending)');
  assert.ok(audit.missingArt.some((m) => m.kind === 'ci-portrait'), 'portrait miss listed, never a silent hole');
});

test('depth hub-desc: full-text op slices the requested 6-line page at (26,225)', () => {
  const body = Array.from({ length: 14 }, (_, i) => `line${i};`).join('');
  for (const [page, first] of [[0, 'line0'], [1, 'line6']]) {
    const plan = describeRoP2CollectionDraw({
      view: 'detail', dscKind: 'keyword', page, pages: 3,
      detail: { title: 't', body, sw: 2, number: 0 },
    });
    const ctx = new TestCtx(makeFb(W, H, ROOM), W, H);
    const audit = paintRoP2CollectionPlan(ctx, plan);
    const desc = audit.texts.find((t) => t.kind === 'desc');
    assert.deepEqual([desc.x, desc.y, desc.page, desc.lines], [26, 225, page, 6], `page ${page} slices 6 lines at (26,225)`);
    const firstLine = ctx.calls.find((c) => c.op === 'fillText' && c.y === 225 && c.align === 'left' && !/^\d\d\./.test(c.text));
    assert.ok(firstLine && firstLine.text.startsWith(first), `page ${page} starts at ${first} (got ${firstLine?.text})`);
  }
});

test('blank control: empty plans score 0 and touch no pixel', () => {
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const audit = paintRoP2CollectionPlan(new TestCtx(fb, W, H), { kind: 'rop2-collection', view: 'main', draws: [] });
  assert.equal(audit.score, 0);
  assert.equal(fracEqual(fb, under, W, H, { x: 0, y: 0, w: W, h: H }), 1, 'no pixel touched');
  const taudit = paintRoP2TitlePlan(new TestCtx(fb, W, H), { kind: 'rop2-start-menu', draws: [] }, hostAssets);
  assert.deepEqual(taudit.audit, []);
  assert.equal(fracEqual(fb, under, W, H, { x: 0, y: 0, w: W, h: H }), 1, 'no pixel touched');
});
});

// --- tests/rop2-menu-leaves.test.js ---
await __suiteDescribe("rop2-menu-leaves", async () => {
/** RoP2 notebook LEAF contract tests (notebook-leaves.md): every grid origin,
 *  cell size, pitch, icon anchor, cursor rule, page size and text anchor is
 *  pinned to a cited native address in assets/guest/libroomofprey2.arm32
 *  (symbols .analysis/rop2/native/guest-symbols2.json). Absence assertions
 *  follow the frame discipline (a leaf must NEVER draw stale/invented art).
 *
 *  TAB NUMBERING (D1 renumber): tabs are the native GameMenu_select elem
 *  0..5 = item/char/keyword/map/opt/sys (PC+8 = 0x4744c; the overview is the
 *  root element, not tab 0). Every tab literal below moved one down from the
 *  old off-by-one keys; move any of them back up = strip taps land one leaf
 *  left again (faithful D1). */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));
const content = loadRoP2Content(contentJson);
const G = ROP2_MENU_GEOMETRY;
const L = ROP2_LEAF_GEOMETRY;

function bankDims(name) {
  const record = manifest.records.find((r) => r.name === name);
  return record.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}
const CMENU = bankDims('i/IMG_CMENU');
const GMEM = bankDims('i/IMG_GMENU');
const IMG_I = bankDims('i/IMG_I');
const emptySnap = (inv = []) => ({ inventory: inv });

/** 12-slot plan helper for the item leaf. */
function itemPlan(sel, inv, menu = {}) {
  return describeRoP2MenuDraw({ open: true, tab: 0, sel, popupOpen: false, ...menu }, emptySnap(inv), content, {}).draws;
}

test('item leaf: exactly 12 cell-family ops at x in {53,77,101,125,149,173} y in {129,153}, radius 2 #1e2217 — ItemMenu_drawBg 0x58478/0x5841c/0x584c4', () => {
  const draws = itemPlan(0, []);
  const cells = draws.filter((d) => d.kind === 'cell' || d.kind === 'cell-sel-art');
  assert.equal(cells.length, 12);
  const xs = [...new Set(cells.map((d) => d.x))].sort((a, b) => a - b);
  const ys = [...new Set(cells.map((d) => d.y))].sort((a, b) => a - b);
  assert.deepEqual(xs, [53, 77, 101, 125, 149, 173], '6 cols pitch 24 from x=120-0x43');
  assert.deepEqual(ys, [129, 153], '2 rows pitch 24 from y=200-0x47');
  for (const d of draws.filter((x) => x.kind === 'cell')) {
    assert.equal(d.size, 21); assert.equal(d.radius, 2); assert.equal(d.rgb, '#1e2217');
  }
});

test('item leaf: the SELECTED slot emits a CMENU child-3 op at (x,y) anchor 9 INSTEAD of the round rect (never both) — 0x584f0 beq 0x58648', () => {
  const draws = itemPlan(7, []);
  const sel = draws.filter((d) => d.kind === 'cell-sel-art');
  assert.equal(sel.length, 1);
  assert.deepEqual({ child: sel[0].child, x: sel[0].x, y: sel[0].y, anchor: sel[0].anchor }, { child: 3, x: 53 + 24, y: 153, anchor: 9 }, 'slot 7 = col 1 row 1 → (77,153)');
  assert.equal(draws.find((d) => d.kind === 'cell' && d.x === sel[0].x && d.y === sel[0].y), undefined, 'no round rect under the selected cell');
});

test('item icon anchor: item slot carries cx=cell+10, cy=cell+10, anchor 0x12; painter blits the 19x16 IMG_I at (cellX+1, cellY+2) — 0x58548 / Item_DrawItemIcon 0x578c8', () => {
  const withItem = describeRoP2MenuDraw({ open: true, tab: 0, sel: 0 }, emptySnap([content.items[3].id]), content, {}).draws;
  const icon = withItem.find((d) => d.kind === 'slot-icon' && d.bank === 'I');
  assert.equal(icon.cx, 53 + 10);
  assert.equal(icon.cy, 129 + 10);
  assert.equal(icon.anchor, 0x12);
  assert.equal(CMENU.length, 25);
  const child = icon.child;
  assert.equal(IMG_I[child].width, 19);
  assert.equal(IMG_I[child].height, 16);
  // paint it and assert the resolved box (applyAnchor 0x12: x-w/2, y-h/2)
  const audit = paintItem(withItem, { I: IMG_I, CMENU, GMEM });
  const painted = audit.icons.find((i) => i.bank === 'I');
  assert.deepEqual([painted.x, painted.y], [63 - (19 >> 1), 139 - (16 >> 1)]);
});

function paintItem(draws, banksOverride) {
  const ops = { tab: 0, tabKey: 'item', leafMeta: {}, draws: [
    { kind: 'cancel-band', ...G.cancel.band }, { kind: 'cancel-label', ...G.cancel.label, bank: 'CMENU' }, ...draws,
  ] };
  const assets = {
    banks: { CMENU, GMEM, I: banksOverride.I, GUI: [] },
    sprites: {},
    spriteImages: {},
    font: { font: {}, layout: () => ({ pages: [{ lines: [] }] }), drawPage: () => 1 },
  };
  const calls = [];
  const ctx = new Proxy({
    drawImage(img, x, y) { calls.push([x, y]); },
    fillRect() {}, fillText() {}, save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, clip() {}, translate() {}, scale() {},
    set fillStyle(v) {}, set globalAlpha(v) {}, set strokeStyle(v) {}, set font(v) {}, measureText: () => ({ width: 0 }),
  }, { get(t, p) { return p in t ? t[p] : () => {}; }, set() { return true; } });
  const audit = paintRoP2Menu(ctx, ops, assets);
  audit.icons.forEach((i) => { i.x = Math.round(i.x); i.y = Math.round(i.y); });
  return audit;
}

test('empty slot ABSENCE guard: a negative slot draws the GMEM[0] 5x5 placeholder and NO IMG_I icon at that cell (never a stale icon) — Item_DrawItemIcon2 0x579c0', () => {
  const draws = itemPlan(0, [-1]);
  const icons = draws.filter((d) => d.kind === 'slot-icon' && d.cx === 63 && d.cy === 139);
  assert.equal(icons.length, 1);
  assert.deepEqual([icons[0].bank, icons[0].child], ['GMEM', 0], 'empty = _cGMImage child 0');
  assert.equal(icons[0].bank === 'I', false, 'an empty slot must NOT emit an I-bank icon');
  assert.deepEqual(GMEM[0], { width: 5, height: 5 });
});

test('item cursor: exactly ONE CMENU child-4 per frame at (51+24*(sel%6), 130+24*floor(sel/6)) for sel 0/5/6/11; ZERO while the popup is open — ItemMenu_Render 0x58700..0x5876c', () => {
  for (const sel of [0, 5, 6, 11]) {
    const draws = itemPlan(sel, [1, 2, 3]);
    const cursors = draws.filter((d) => d.child === 4 && ['cell-cursor', 'merge-glow', 'cell-sel-art'].includes(d.kind));
    assert.equal(cursors.length, 1, `exactly one cursor op for sel=${sel} (no per-cell dot spam)`);
    const c = cursors[0];
    assert.equal(c.kind, 'cell-cursor');
    assert.equal(c.bank, 'CMENU');
    assert.equal(c.x, 51 + 24 * (sel % 6));
    assert.equal(c.y, 130 + 24 * Math.floor(sel / 6));
    assert.equal(c.anchor, 9);
  }
  const open = itemPlan(3, [1], { popupOpen: true });
  assert.equal(open.filter((d) => d.kind === 'cell-cursor').length, 0, 'cursor skipped while the item popup is open (state 1)');
  assert.deepEqual(CMENU[4], { width: 6, height: 7 });
});

test('item name plate: drawEdgeDrawBox(120,323,123,18,anchor 0x12,a0x3c,edge 0x383838,fill 0) with anchor-1 text at (120,318); empty uses T_GM[0]; desc at (10,355) w220 — 0x58304 / 0x62c28 / 0x63064', () => {
  assert.deepEqual(
    { x: G.nameBox.x, y: G.nameBox.y, w: G.nameBox.w, h: G.nameBox.h, anchor: G.nameBox.anchor, textY: G.nameBox.textY, textX: G.nameBox.textX },
    { x: 120, y: 323, w: 0x7b, h: 0x12, anchor: 0x12, textY: 318, textX: 120 },
  );
  assert.equal(G.nameBox.edge, '#383838');
  assert.equal(G.nameBox.fill, '#000000');
  assert.equal(G.nameBox.alphaPct, 0x3c, "name plate PERCENT 60 (0x5830c), not 0x3c/255=23");
  const empty = itemPlan(0, [-1]).find((d) => d.kind === 'name-plate');
  assert.equal(empty.text, '빈 슬롯');
  const held = itemPlan(0, [content.items[2].id]).find((d) => d.kind === 'name-plate');
  assert.equal(held.text, content.items[2].name);
  const desc = itemPlan(0, [content.items[2].id]).find((d) => d.kind === 'desc');
  assert.deepEqual({ x: desc.x, y: desc.y, width: desc.width }, { x: 10, y: 355, width: 220 });
});

test('keyword grid shape: cat 0 (55 entries) page 1 = 32 cells at x 26..194 step 24, y 167..236 step 23; page 2 = 23 — KeywordMenu_init 0x5a52c..0x5a54c + drawBg 0x59f34/0x59fe8', () => {
  const ids = content.keywords.filter((k) => k.category === 0);
  assert.equal(ids.length, 55);
  const plan = (sel) => describeRoP2MenuDraw({ open: true, tab: 2, sel, cat: 0 }, emptySnap(), content, { mapIndex: 99 }).draws;
  const rects1 = plan(0).filter((d) => d.kind === 'kw-rect');
  assert.equal(rects1.length, 32);
  // rect x/y = CELL - 4 / CELL - 2 (drawIcon 0x59b98/0x59bb0): cells are the
  // 26+24c / 167+23r lattice, the art hangs 4px left and 2px up.
  assert.deepEqual([...new Set(rects1.map((d) => d.x + 4))].sort((a, b) => a - b), [26, 50, 74, 98, 122, 146, 170, 194]);
  assert.deepEqual([...new Set(rects1.map((d) => d.y + 2))].sort((a, b) => a - b), [167, 190, 213, 236]);
  const rects2 = plan(32).filter((d) => d.kind === 'kw-rect');
  assert.equal(rects2.length, 23, '55 - 32 = 23 on page 2');
  assert.equal(rects2[0].y + 2, 167, 'page 2 restarts at row 0');
  // the drawn rect sits at (cell-4, cell-2) (drawIcon 0x59b98/0x59bb0)
  assert.deepEqual({ dx: L.keyword.rect.dx, dy: L.keyword.rect.dy, size: L.keyword.rect.size, radius: L.keyword.rect.radius }, { dx: -4, dy: -2, size: 21, radius: 4 });
});

test('keyword cell-art table: cross product sw{0..3} x sel x sameRoom x focus pins rect colour/icon/badge/cursor — KeywordMenu_drawIcon 0x59b18', () => {
  const ids = content.keywords.filter((k) => k.category === 0);
  const kw = ids[0];
  const planFor = ({ sel = 0, sw = 0, mapIndex = 99, kwTab = 0 }) => describeRoP2MenuDraw(
    { open: true, tab: 2, sel, cat: 0, kwTab },
    emptySnap(),
    content,
    { mapIndex, kwSwitch: (id) => (id === kw.id ? sw : 0) },
  ).draws;
  const at = (draws) => ({
    rgb: draws.find((d) => d.kind === 'kw-rect')?.rgb,
    iconBank: draws.find((d) => d.kind === 'kw-icon')?.bank,
    iconChild: draws.find((d) => d.kind === 'kw-icon')?.child,
    badge: draws.some((d) => d.kind === 'kw-badge'),
    cursor: draws.some((d) => d.kind === 'kw-cursor'),
    tabCursor: draws.some((d) => d.kind === 'kw-tab-cursor'),
  });
  assert.deepEqual(at(planFor({ sw: 0 })), { rgb: '#959595', iconBank: 'GMEM', iconChild: 0, badge: false, cursor: true, tabCursor: false }, 'selected+unseen on foreign room: dot icon, no badge, grid cursor, 0x959595');
  assert.equal(at(planFor({ sw: 0, mapIndex: kw.roomIdx })).rgb, '#cea35d', 'sameRoom SELECTED -> 0xCEA35D (gridSelSame)');
  const unselected = planFor({ sel: 1, sw: 0, mapIndex: kw.roomIdx });
  const rects = unselected.filter((d) => d.kind === 'kw-rect');
  assert.equal(rects[0].rgb, '#342917', 'sameRoom unselected -> 0x342917');
  assert.equal(unselected.find((d) => d.kind === 'kw-cursor').x, 50 - 4, 'cursor follows the selected cell (col 1)');
  assert.equal(at(planFor({ sw: 1 })).iconChild, 15, 'selected override: even heard -> 15 (jump table + selected)');
  assert.equal(at(planFor({ sw: 1, sel: 1 })).iconChild, 14, 'heard unselected -> CMENU 14 (12x14)');
  assert.equal(at(planFor({ sw: 1 })).rgb, '#959595', 'selected foreign -> 0x959595');
  assert.equal(at(planFor({ sw: 2 })).iconChild, 15, 'new -> 15 (selected override)');
  assert.equal(at(planFor({ sw: 2 })).badge, true, 'switch 2 adds the 9/10 badge');
  assert.equal(at(planFor({ sw: 3 })).iconChild, 15, 'read -> 15 (13x17)');
  assert.equal(at(planFor({ sw: 3, sel: 1 })).iconChild, 15, 'unselected sw>=2 -> 15 as well');
  assert.equal(at(planFor({ sw: 1, sel: 1 })).badge, false);
  const strip = at(planFor({ sw: 3, kwTab: 1 }));
  assert.deepEqual({ rgb: strip.rgb, cursor: strip.cursor, tabCursor: strip.tabCursor }, { rgb: '#1e2217', cursor: false, tabCursor: true }, 'strip focus: selection colour/cursor ignored, tab cursor owns focus');
  assert.equal(at(planFor({ sw: 3, mapIndex: kw.roomIdx, kwTab: 1 })).rgb, '#342917', 'strip focus same-room -> 0x342917 even when selected');
});

test('keyword cell-art strip focus: selected colour is ignored (same 0x342917/0x1E2217), cursor moves to the tab strip', () => {
  const ids = content.keywords.filter((k) => k.category === 0);
  const kw = ids[0];
  const draw = (mapIndex, kwTab, sel) => describeRoP2MenuDraw(
    { open: true, tab: 2, sel, cat: 0, kwTab },
    emptySnap(),
    content,
    { mapIndex, kwSwitch: (id) => (id === kw.id ? 3 : 0) },
  ).draws;
  // selection under strip focus keeps the unselected colouring
  assert.equal(draw(99, 1, 0).find((d) => d.kind === 'kw-rect').rgb, '#1e2217');
  assert.equal(draw(kw.roomIdx, 1, 0).find((d) => d.kind === 'kw-rect').rgb, '#342917');
  assert.equal(draw(99, 1, 0).some((d) => d.kind === 'kw-cursor'), false, 'no grid cursor while the strip owns focus');
  assert.equal(draw(99, 1, 0).some((d) => d.kind === 'kw-tab-cursor'), true);
  // tab icons: 84+20i, current uses child 19 at x-1, anchor 12 (bottom-left)
  const tabs = draw(99, 1, 0).filter((d) => d.kind === 'kw-tab');
  assert.deepEqual(tabs.map((t) => [t.child, t.x, t.y, t.anchor]), [[19, 83, 144, 12], [18, 104, 144, 12], [18, 124, 144, 12], [18, 144, 144, 12]]);
  const cur = draw(99, 1, 0).find((d) => d.kind === 'kw-tab-cursor');
  assert.deepEqual([cur.child, cur.x, cur.y], [4, 80, 129]);
});

test('keyword footer modes: strip focus = dsc band + 0x00CEA35D category line; grid sw0 = bank-4 미입수 키워드 numbered panel; sw1 = ?-mode; sw>=2 = catalog subject + room + category lines — 0x5a048..0x5a480', () => {
  const ids = content.keywords.filter((k) => k.category === 0);
  const kw = ids[1];
  const plan = (sel, sw, kwTab = 0) => describeRoP2MenuDraw(
    { open: true, tab: 2, sel: 0, cat: 0, kwTab },
    emptySnap(),
    content,
    { mapIndex: kw.roomIdx, kwSwitch: (id) => (id === kw.id ? sw : 3), seen: null },
  ).draws;
  // NOTE: the FOOTER always renders the cell at elem[0] (sel 0 here). Point
  // the cursor AT the probe keyword by counting: kw is ids[1].
  const planAt = (sw) => describeRoP2MenuDraw(
    { open: true, tab: 2, sel: 1, cat: 0 },
    emptySnap(),
    content,
    { mapIndex: kw.roomIdx, kwSwitch: (id) => (id === kw.id ? sw : 3) },
  ).draws;
  const strip = plan(0, 3, 1);
  const stripText = strip.filter((d) => d.kind === 'text');
  assert.deepEqual(stripText.map((t) => [t.x, t.y, t.color, t.text]), [[120, 355, '#cea35d', content.textBanks['t/T_GM'].entries[25]]], 'strip footer: T_GM[25+cat] at (120,355) anchor 1 in #cea35d (0x5a130)');
  assert.ok(strip.some((d) => d.kind === 'dsc-box'));
  assert.equal(strip.some((d) => d.kind === 'edge-box'), false, 'no numbered panel box for strip focus');
  const unseen = planAt(0).filter((d) => d.kind === 'num-title')[0];
  assert.deepEqual({ text: unseen.text, y: unseen.y, cx: unseen.cx, catalog: unseen.catalog, number: unseen.number }, { text: '미입수 키워드', y: 281, cx: 120, catalog: false, number: 1 }, 'bank-4 label (0x5a220 Text_getText(4, 0x13))');
  const box = planAt(0).find((d) => d.kind === 'edge-box');
  assert.deepEqual({ x: box.x, y: box.y, w: box.w, h: box.h, anchor: box.anchor }, { x: 120, y: 277, w: 136, h: 18, anchor: 0x11 });
  const heard = planAt(1).filter((d) => d.kind === 'text');
  assert.ok(heard.some((t) => t.text === '[미입수 키워드]' && t.y === 355 && t.color === '#677138'), '?-mode T_GM[32] centred at (120,355) in 0x677138');
  assert.equal(planAt(1).some((d) => d.kind === 'num-title'), false, '?-mode has NO numbered title');
  const known = planAt(3).filter((d) => d.kind === 'num-title')[0];
  assert.equal(known.text, kw.subject);
  assert.equal(known.catalog, true);
  const lines = planAt(3).filter((d) => d.kind === 'text');
  assert.deepEqual(lines.map((t) => [t.x, t.y, t.color]).slice(0, 2), [[120, 355, '#cea35d'], [120, 371, '#ffffff']], 'room line same-room #CEA35D at 355, category line white at 355+HEIGHT_HAN(11)+5=371');
  const foreign = describeRoP2MenuDraw({ open: true, tab: 2, sel: 1, cat: 0 }, emptySnap(), content, { mapIndex: 99, kwSwitch: () => 3 }).draws.filter((d) => d.kind === 'text');
  assert.equal(foreign[0].color, '#959595', 'foreign-room line #959595 (0x5a300)');
});

test('keyword scrollbar: NO ops for pageCount 1; track/thumb/arrows pinned for 2..6 pages — drawBg 0x5a014 + drawScrollBar 0x62270', () => {
  const cat3 = content.keywords.filter((k) => k.category === 3).length; // 13 <= 32 -> one page
  assert.ok(cat3 <= 32);
  const plan = (sel, cat) => describeRoP2MenuDraw({ open: true, tab: 2, sel, cat }, emptySnap(), content, { mapIndex: 99 }).draws;
  assert.equal(plan(0, 3).filter((d) => d.kind === 'scrollbar').length, 0, 'single page: no scrollbar (elem[5] <= 1)');
  const bars = plan(0, 0).filter((d) => d.kind === 'scrollbar');
  assert.equal(bars.length, 1);
  assert.deepEqual({ x: bars[0].x, y: bars[0].y, len: bars[0].len, total: bars[0].total, cur: bars[0].cur }, { x: 222, y: 160, len: 89, total: 2, cur: 1 });
  // Pixel math (paintRoP2Menu 'scrollbar'): track (222,160,2,89) #3c3c3c,
  // thumb #999999 at y+(cur-1)*step (or y+len-step on the last page), stepped
  // arrows #9c9a9c.
  const rects = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, drawImage() {},
    fillRect(x, y, w, h) { rects.push([x, y, w, h, this._fill, this._alpha]); },
    set fillStyle(v) { this._fill = v; }, set globalAlpha(v) { this._alpha = v; },
  };
  const mkPlan = (total, cur) => ({ tab: 2, tabKey: 'keyword', leafMeta: {}, draws: [{ kind: 'scrollbar', x: 222, y: 160, len: 89, total, cur }] });
  const paint = (total, cur) => { rects.length = 0; const a = paintRoP2Menu(ctx, mkPlan(total, cur), { banks: { CMENU, GMEM, I: IMG_I }, sprites: {}, spriteImages: {}, font: null }); return a; };
  // MenuFrame_drawScrollBar @0x62270 paints in guest order — the three
  // up-arrow rows (fg 0x9c9a9c @0x622c8), the 0x3c3c3c track (@0x62350), the
  // 0x999999 thumb (@0x62374), then the down arrow — each in its packed 565
  // pen (0x999999 and 0x9c9a9c share the word 0x9cd3; tests/rop2-parity-
  // primitives.test.js pins the pack).
  paint(6, 1);
  assert.deepEqual(rects[3].slice(0, 5), [222, 160, 2, 89, rop2Css565(0x3c3c3c)], 'track');
  assert.deepEqual(rects[4].slice(0, 5), [222, 160, 2, 14, rop2Css565(0x999999)], 'thumb page1 y = 160 + 0*step');
  paint(6, 3);
  assert.equal(rects[4][1], 188, 'thumb page3');
  paint(6, 6);
  assert.equal(rects[4][1], 160 + 89 - 14, 'last page thumb bottom-anchored');
  assert.ok(rects.some((r) => r[0] === 220 && r[1] === 156 && r[2] === 6 && r[3] === 2 && r[4] === rop2Css565(0x9c9a9c)), 'up arrow base row (x-2, y-4, 6x2)');
  assert.ok(rects.some((r) => r[0] === 220 && r[1] === 251 && r[2] === 6 && r[3] === 2 && r[4] === rop2Css565(0x9c9a9c)), 'down arrow mirrored at y+len+2');
});

test('char list paging: 10 roster -> page1 = 9 rows y 150..302 step 19 + scrollbar (203,150,148); page2 = 1 row; unselected rows are VISIBLE pills — CharMenu_init 0x2fee0 + drawBg 0x2fa58', () => {
  const roster = content.chars.map((c) => c.id); // 10
  const p1 = describeRoP2MenuDraw({ open: true, tab: 1, sel: 0 }, emptySnap(), content, { rosterIds: roster }).draws;
  const rows1 = p1.filter((d) => d.kind === 'char-row');
  assert.equal(rows1.length, 9);
  assert.deepEqual([...new Set(rows1.map((r) => r.y))], [150, 169, 188, 207, 226, 245, 264, 283, 302]);
  assert.equal(p1.find((d) => d.kind === 'scrollbar' && d.x === 203 && d.y === 150 && d.len === 148).cur, 1);
  const p2 = describeRoP2MenuDraw({ open: true, tab: 1, sel: 9 }, emptySnap(), content, { rosterIds: roster }).draws;
  assert.equal(p2.filter((d) => d.kind === 'char-row').length, 1);
  assert.equal(p2.find((d) => d.kind === 'scrollbar').cur, 2);
});

test('char pill widths/colours: selected w=154 x=43 fill #444738 edge #e1bd76, unselected w=141 x=50 fill #1e2217 edge #505342, alpha 0x64 — drawMenuSelRect 0x62e60', () => {
  const roster = content.chars.map((c) => c.id);
  const draws = describeRoP2MenuDraw({ open: true, tab: 1, sel: 2 }, emptySnap(), content, { rosterIds: roster }).draws;
  const rows = draws.filter((d) => d.kind === 'char-row');
  const sel = rows[2]; const unsel = rows[0];
  assert.equal(sel.w, 0x9a); assert.equal(sel.selected, true);
  assert.equal(unsel.w, 0x8d); assert.equal(unsel.selected, false);
  assert.equal(unsel.alpha, undefined, 'kind has no alpha=0 — the pill always renders (0x2f950)');
  // painter resolves the 0x11 anchor: sel x = 120-77 = 43, unsel 120-70 = 50
  const { audit } = paintLeaf(draws, {});
  assert.deepEqual([audit.pills[0].x, audit.pills[0].w], [50, 141]);
  assert.deepEqual([audit.pills[2].x, audit.pills[2].w], [43, 154]);
});

function paintLeaf(draws, extraAssets) {
  const assets = {
    banks: { CMENU, GMEM, I: IMG_I, GUI: [] },
    sprites: extraAssets.sprites ?? {},
    spriteImages: extraAssets.spriteImages ?? {},
    font: { font: {}, layout: () => ({ pages: [{ lines: [] }] }), drawPage: () => 1 },
  };
  const ctx = new Proxy({}, {
    get(t, p) {
      if (p === 'measureText') return () => ({ width: 0 });
      return () => {};
    },
    set() { return true; },
  });
  const audit = paintRoP2Menu(ctx, { tab: 1, tabKey: 'char', leafMeta: {}, draws }, assets);
  return { audit };
}

test('char text anchor: name x=87 job x=153 both anchor 1 (CENTER) at y=rowY+2, colours sel #ffffff unsel #888888 (or #ff0000 when charSwitch==2 in-game) — drawChar 0x2ede4 + 0x2fab0', () => {
  const roster = [0, 1, 2];
  const draws = describeRoP2MenuDraw({ open: true, tab: 1, sel: 1 }, emptySnap(), content, { rosterIds: roster }).draws;
  const names = draws.filter((d) => d.kind === 'char-name');
  const jobs = draws.filter((d) => d.kind === 'char-job');
  assert.equal(names[1].x, 87); assert.equal(names[1].anchor, 1); assert.equal(names[1].y, 150 + 19 + 2);
  assert.equal(jobs[1].x, 153); assert.equal(jobs[1].anchor, 1);
  assert.equal(names[1].color, '#ffffff', 'selected white');
  assert.equal(names[0].color, '#888888', 'unselected #888888 (NOT the old #ff0000)');
  assert.notEqual(names[1].anchor, 2, 'right-align (anchor 2) is gone');
  const known = describeRoP2MenuDraw({ open: true, tab: 1, sel: 1 }, emptySnap(), content, { rosterIds: roster, inGame: true, charSwitch: () => 2 }).draws.filter((d) => d.kind === 'char-name');
  assert.equal(known[1].color, '#ff0000', 'charSwitch==2 in-game selected -> #ff0000 (CharMenu_drawChar @0x2ee08..0x2ee18)');
  assert.equal(known[0].color, '#ff0000', 'charSwitch==2 in-game unselected -> #ff0000 (CharMenu_drawChar @0x2ee08..0x2ee18)');
});

test('char colours stay 0xFFFFFF/0x888888 out of game even with charSwitch==2 (the ff0000 branch is inGame-gated)', () => {
  const roster = [0, 1];
  const draws = describeRoP2MenuDraw({ open: true, tab: 1, sel: 1 }, emptySnap(), content, { rosterIds: roster, charSwitch: () => 2 }).draws.filter((d) => d.kind === 'char-name');
  assert.equal(draws[1].color, '#ffffff');
  assert.equal(draws[0].color, '#888888');
});

test('PROFILE leaf (char-info) smoke: band 154..239, portrait (120,206) a0x12, 5 GMEM labels (33,159+13k), 41x1 separators (21,166+13k), sex icon (67,158), fields x=67 y 171/184/197/210, 5-col grid x 21..117 y 248/271, footer (21,336,117,18) + title (79,340) — 0x2ee84/0x2f1f4', () => {
  const draws = describeRoP2MenuDraw(
    { open: true, tab: 1, sel: 0, sub: 'char-info', charId: 0, subSel: 3 },
    emptySnap(),
    content,
    { rosterIds: [0, 1] },
  ).draws;
  const band = draws.find((d) => d.kind === 'ci-band');
  assert.deepEqual({ x: band.x, y: band.y, w: band.w, h: band.h, alphaPct: band.alphaPct }, { x: 0, y: 154, w: 240, h: 85, alphaPct: 0x46 });
  assert.equal(band.y + band.h, 239);
  const portrait = draws.find((d) => d.kind === 'ci-portrait');
  assert.deepEqual({ sprite: portrait.sprite, x: portrait.x, y: portrait.y, anchor: portrait.anchor }, { sprite: 'CH_00', x: 120, y: 206, anchor: 0x12 });
  const labels = draws.filter((d) => d.kind === 'ci-label');
  assert.deepEqual(labels.map((l) => [l.bank, l.child, l.x, l.y]), [[ 'GMEM', 13, 33, 159], ['GMEM', 14, 33, 172], ['GMEM', 15, 33, 185], ['GMEM', 16, 33, 198], ['GMEM', 17, 33, 211]]);
  const seps = draws.filter((d) => d.kind === 'ci-sep');
  assert.deepEqual(seps.map((s) => [s.x, s.y, s.w, s.h, s.rgb]), [[21, 166, 41, 1, '#374430'], [21, 179, 41, 1, '#374430'], [21, 192, 41, 1, '#374430'], [21, 205, 41, 1, '#374430'], [21, 218, 41, 1, '#374430']]);
  const sex = draws.find((d) => d.kind === 'ci-icon');
  assert.deepEqual([sex.bank, sex.child, sex.x, sex.y], ['CMENU', 7 + content.chars[0].sex, 67, 158]);
  const fields = draws.filter((d) => d.kind === 'ci-field');
  assert.deepEqual(fields.map((f) => [f.x, f.y, f.anchor]), [[67, 171, 0], [67, 184, 0], [67, 197, 0], [67, 210, 0]]);
  assert.deepEqual(fields.map((f) => f.text), ['양수연', '24세', '166cm', '대학생'], "'%d%s' + T_GM[30] 세 / T_GM[31] cm (fmt @0x85e18)");
  const cells = draws.filter((d) => d.kind === 'ci-cell');
  assert.equal(cells.length, 10, 'one char pages exactly 10 profiles (setPage 0x2f50c)');
  assert.deepEqual([...new Set(cells.map((c) => c.x))].sort((a, b) => a - b), [21, 45, 69, 93, 117]);
  assert.deepEqual([...new Set(cells.map((c) => c.y))].sort((a, b) => a - b), [248, 271]);
  const sel = cells.find((c) => c.rgb === '#7a7d6d');
  assert.deepEqual([sel.x, sel.y], [93, 248], "subSel 3 = col 3 row 0 (21+24*3)");
  const cur = draws.find((d) => d.kind === 'ci-cursor');
  assert.deepEqual([cur.child, cur.x, cur.y], [4, 93, 249]);
  const box = draws.filter((d) => d.kind === 'edge-box').find((d) => d.anchor === 9);
  assert.deepEqual({ x: box.x, y: box.y, w: box.w, h: box.h }, { x: 21, y: 336, w: 117, h: 18 });
  const title = draws.find((d) => d.kind === 'num-title');
  assert.deepEqual([title.cx, title.y, title.number, title.catalog], [79, 340, 3, true]);
  assert.equal(title.text, content.profiles[3].subject);
});

test('profile empty state: with no unlocked switch a cell shows ONLY the dark rect (no CMENU icon/badge) and the footer falls back to "? ? ?"', () => {
  const draws = describeRoP2MenuDraw(
    { open: true, tab: 1, sel: 0, sub: 'char-info', charId: 1, subSel: 0 },
    emptySnap(),
    content,
    { rosterIds: [1], profileSwitch: () => 0 },
  ).draws;
  assert.equal(draws.some((d) => d.kind === 'ci-grid-icon'), false, 'locked profiles draw no acquired icon (no stale art)');
  assert.equal(draws.find((d) => d.kind === 'num-title').text, '? ? ?');
});

test('minimap leaf: frame (0,129,240,187) (frameW 240 not 60), title centred (120,145), 5 floor buttons (10,174+17k,20,15) current #7d846a/#1e2217 rest #1e2217/#374430 — MiniMap_Render 0x495a8/0x49694', () => {
  const draws = describeRoP2MenuDraw({ open: true, tab: 3, sel: 0 }, { inventory: [], mapId: 7 }, content, { miniMapIdx: 7 }).draws;
  const frame = draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual({ x: frame.x, y: frame.y, w: frame.w, h: frame.h, mode: frame.mode, alphaPct: frame.alphaPct }, { x: 0, y: 129, w: 240, h: 187, mode: 1, alphaPct: 0x3c });
  assert.equal(G.map.frameW, 240);
  const title = draws.find((d) => d.kind === 'text' && d.y === 145);
  assert.deepEqual([title.x, title.y, title.anchor, title.color], [120, 145, 1, '#ffffff']);
  const rects = draws.filter((d) => d.kind === 'round-rect');
  assert.equal(rects.length, 5);
  assert.deepEqual(rects.map((r) => [r.x, r.y, r.w, r.h]), [[10, 174, 20, 15], [10, 191, 20, 15], [10, 208, 20, 15], [10, 225, 20, 15], [10, 242, 20, 15]]);
  assert.deepEqual(rects[1].rgb, '#7d846a', 'miniMapIdx 7 -> first bound >= 7 is 13 (floor 1)');
  const labels = draws.filter((d) => d.kind === 'text' && d.y >= 177);
  assert.deepEqual(labels.map((l) => [l.x, l.text, l.color]), [[20, '1F', '#374430'], [20, '2F', '#1e2217'], [20, '3F', '#374430'], [20, '4F', '#374430'], [20, '5F', '#374430']]);
});

test('minimap floor table + rect tables extracted from .data: floors {6,13,20,29,36}, 37 int16 entries, index 36 -> floor 4 boundary', () => {
  assert.deepEqual(L.map.floors, [6, 13, 20, 29, 36]);
  assert.equal(L.map.rectX.length, 37);
  assert.equal(L.map.rectY.length, 37);
  assert.equal(L.map.rectW.length, 37);
  assert.equal(L.map.rectH.length, 37);
  // highlight = (135 + X[i], 232 + Y[i], W, H) — MiniMap_Render 0x4985c/0x49858
  const draws = describeRoP2MenuDraw({ open: true, tab: 3 }, { inventory: [], mapId: 0 }, content, { miniMapIdx: 5, mapSprite: true }).draws;
  const hl = draws.find((d) => d.kind === 'rect');
  assert.deepEqual([hl.x, hl.y, hl.w, hl.h, hl.rgb], [135 + L.map.rectX[5], 232 + L.map.rectY[5], L.map.rectW[5], L.map.rectH[5], '#7d846a'], 'room 5 highlight from the .data tables');
  assert.deepEqual([L.map.rectX[5], L.map.rectY[5], L.map.rectW[5], L.map.rectH[5]], [-41, 13, 55, 36], 'int16 entry 5 dumped from 0x8d344/0x8d390/0x8d3dc/0x8d428');
  const sprite = draws.find((d) => d.kind === 'sprite-anchor');
  assert.deepEqual([sprite.sprite, sprite.x, sprite.y, sprite.anchor], ['MAP_0', 135, 232, 0x12], 'miniMapIdx 5 -> floor 0 (6>=5)');
});

test('minimap skip rule: no sprite ops without the host mapSprite flag; floor 5 (beyond the table) skips both (0x497fc..0x49820)', () => {
  const draws = describeRoP2MenuDraw({ open: true, tab: 3 }, { inventory: [], mapId: 44 }, content, {}).draws;
  assert.equal(draws.some((d) => d.kind === 'rect'), false, 'no highlight without the loaded sprite bank');
  assert.equal(draws.some((d) => d.kind === 'sprite-anchor'), false);
});

test('touch round-trip: every drawn item/keyword/profile cell centre hit-tests back to that cell; cancel band beats everything', () => {
  for (let n = 0; n < 12; n += 1) {
    const x = 53 + 24 * (n % 6) + 10;
    const y = 129 + 24 * Math.floor(n / 6) + 10;
    assert.equal(slotAt(x, y), n, `item cell ${n} centre`);
  }
  for (let i = 0; i < 32; i += 1) {
    const x = 26 + 24 * (i % 8) + 10;
    const y = 167 + 23 * Math.floor(i / 8) + 10;
    assert.equal(keywordCellAt(x, y, 32), i, `keyword cell ${i} centre`);
  }
  for (let i = 0; i < 10; i += 1) {
    const x = 21 + 24 * (i % 5) + 10;
    const y = 248 + 23 * Math.floor(i / 5) + 10;
    assert.equal(profileCellAt(x, y, 10), i, `profile cell ${i} centre`);
  }
  assert.equal(inCancel(120, 391), true);
  // category zones sit at (84+20i,129..144) ABOVE the grid (167+): no overlap
  assert.equal(keywordCatAt(85, 136, 1), 0);
  assert.equal(keywordCatAt(85 + 20, 136, 1), 1, 'current cat widened to 16px');
});

test('validator fail-closed: removing CMENU[14]/[19], GMEM[0]/[15] (etc.) one at a time throws NAMING the missing child', () => {
  const kwDraws = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 0 }, emptySnap(), content, {}).draws;
  const profDraws = describeRoP2MenuDraw({ open: true, tab: 1, sel: 0, sub: 'char-info', charId: 0 }, emptySnap(), content, {}).draws.filter((d) => ['ci-label', 'ci-portrait', 'ci-grid-icon', 'ci-icon'].includes(d.kind));
  const itemDraws = itemPlan(0, [1, 2]);
  const dscDraws = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 0, sub: 'keyword-dsc', dscIdx: content.keywords[0].id }, emptySnap(), content, {}).draws;
  const baseAssets = (cm, gm) => ({
    banks: { CMENU: cm, GMEM: gm, I: IMG_I },
    sprites: { GM_T: {}, M_SUB: {}, CH_00: {} },
    spriteImages: { GM_T: [], M_SUB: [], CH_00: [] },
    font: { font: {} },
  });
  const clone = (a) => a.map((x) => ({ ...x }));
  assert.equal(validateRoP2MenuAssets({ draws: [...kwDraws, ...itemDraws, ...profDraws, ...dscDraws, { kind: 'cancel-band' }, { kind: 'cancel-label', bank: 'CMENU', child: 6 }] }, baseAssets(clone(CMENU), clone(GMEM))), true, 'full bank validates');
  const dropC = (child) => { const cm = clone(CMENU); delete cm[child]; return baseAssets(cm, clone(GMEM)); };
  const dropG = (child) => { const gm = clone(GMEM); delete gm[child]; return baseAssets(clone(CMENU), gm); };
  const plan = { draws: [...kwDraws, ...itemDraws, ...profDraws, ...dscDraws, { kind: 'cancel-band' }, { kind: 'cancel-label', bank: 'CMENU', child: 6 }] };
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(14)), /CMENU\[14\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(19)), /CMENU\[19\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropG(0)), /GMEM\[0\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropG(15)), /GMEM\[15\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(3)), /CMENU\[3\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(4)), /CMENU\[4\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(16)), /CMENU\[16\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(21)), /CMENU\[21\]/);
  const noPortrait = baseAssets(clone(CMENU), clone(GMEM));
  delete noPortrait.sprites.CH_00;
  assert.throws(() => validateRoP2MenuAssets({ draws: [...profDraws, { kind: 'cancel-band' }, { kind: 'cancel-label', bank: 'CMENU', child: 6 }] }, noPortrait), /s\/SPR_CH_00/);
});

test('MenuFrame element math: setPage/getCurPage/getLinePerPage/getMaxLine/shiftRow/shiftCurSel — 0x61508..0x6176c', () => {
  const e = createMenuElement({ total: 55, rowsPerPage: 4, cols: 8, perPage: 32 });
  assert.equal(e.pageCount, 2);
  assert.equal(menuCurPage(e), 1);
  assert.equal(menuStartIdx(e), 0);
  assert.equal(menuEntriesOnPage(e), 32);
  assert.equal(menuLinePerPage(e), 4);
  assert.equal(menuMaxLine(e), 7);
  e.sel = 40;
  assert.equal(menuCurPage(e), 2);
  assert.equal(menuEntriesOnPage(e), 23);
  assert.equal(menuLinePerPage(e), 3);
  const c = createMenuElement({ total: 12, rowsPerPage: 2, cols: 6 });
  c.sel = 2; menuShiftRow(c, 'up');
  assert.equal(c.sel, 8, 'row wrap: sel 2 up -> 8 (sel + 6*(maxLine-1) when < cols)');
  menuShiftRow(c, 'up');
  assert.equal(c.sel, 2);
  c.sel = 0; menuShiftRow(c, 'down');
  assert.equal(c.sel, 6);
  c.sel = 11; menuShiftCurSel(c, 'right');
  assert.equal(c.sel, 0, 'mod 12 wrap');
  menuShiftCurSel(c, 'left');
  assert.equal(c.sel, 11);
  const k = createMenuElement({ total: 13, rowsPerPage: 4, cols: 8, perPage: 32 });
  assert.equal(k.pageCount, 1);
  assert.equal(menuEntriesOnPage(k), 13);
  assert.equal(menuLinePerPage(k), 2, 'ceil(13/8)');
  const zero = createMenuElement({ total: 0, cols: 8, rowsPerPage: 4, perPage: 32 });
  assert.equal(menuEntriesOnPage(zero), 0);
  assert.equal(menuLinePerPage(zero), 0);
  assert.equal(setMenuPage(zero, 1).pageCount, 1);
});

// Round-2 parity: the dot/arrow numbers below were re-derived from the
// Unicorn run of KeywordDscMenu_drawBg (tests/fixtures/rop2-parity-items-
// menus/dsc-vectors.json): dots from CX-0x34=68 (@0x590c4) pitch 5+7
// (@0x59118/@0x5913c), separator at the 5th x (116,152) (@0x59178), the right
// arrow at CX+0x60=216 (@0x591b0 add #0x60), both arrows only while the LIST
// element holds > 1 entry (@0x590ac/@0x591b4 `cmp #1; ble`) — the old pins
// (91.., sep 143, arrow x 180, page-driven visibility) were not native.
test('keyword-dsc page furniture: frame (0,137,240,196) a0x3c mode 1, divider (15,205,210,1) #4c4c4c, arrows (25,155)/(216,155), 8 dots + CMENU[16] separator 4|sep|4 — KeywordDscMenu_drawBg 0x58ff8', () => {
  const kw = content.keywords[0]; // id 0, dsc spans 2 pages (7 wrapped lines at width 188)
  assert.ok(kw.id === 0);
  const draws = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 3, sub: 'keyword-dsc', dscIdx: kw.id, dscSel: 0 }, emptySnap(), content, { kwSwitch: (id) => (id === kw.id ? 3 : 0) }).draws;
  const frame = draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual({ x: frame.x, y: frame.y, w: frame.w, h: frame.h }, { x: 0, y: 137, w: 240, h: 196 });
  assert.equal(frame.alphaPct, 0x3c, "dsc popup frame PERCENT 60, not 0x3c/255");
  const divider = draws.find((d) => d.kind === 'rect');
  assert.deepEqual([divider.x, divider.y, divider.w, divider.h, divider.rgb], [15, 205, 210, 1, '#4c4c4c'], 'y = (200-0x2d)+0x32 = 205 (0x59208)');
  const dots = draws.filter((d) => d.kind === 'dsc-dot');
  assert.deepEqual(dots.map((dd) => dd.x), [68, 80, 92, 104, 132, 144, 156, 168]);
  assert.equal(dots[0].bank, 'GMEM');
  const sep = draws.find((d) => d.kind === 'dsc-dot-sep');
  assert.deepEqual([sep.bank, sep.child, sep.x, sep.y], ['CMENU', 16, 116, 152]);
  const arrows = draws.filter((d) => d.kind === 'dsc-arrow');
  assert.deepEqual(arrows.map((a) => [a.child, a.x, a.y, a.visible]), [[21, 25, 155, true], [22, 216, 155, true]], 'the (not in-game) list counts every category-3 entry → > 1 → both entry arrows');
  const title = draws.find((d) => d.kind === 'num-title');
  assert.deepEqual([title.number, title.y, title.cx, title.text], [kw.id, 191, 120, kw.subject]);
  assert.ok(GMEM[0].width === 5 && CMENU[16].width === 9 && CMENU[21].width === 8 && CMENU[22].width === 8);
});

test('state machine: keyword UP on row 0 moves focus to the category strip, DOWN returns, strip left/right change the category, OK opens the detail sub-page', () => {
  const host = {
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => content.chars.map((c) => c.id),
    getContent: () => content,
  };
  const m = createRoP2NativeMenu(host);
  m.open(2);
  assert.equal(m.state.kwTab, 0);
  m.state.sel = 3;
  m.move('up'); // row 0 -> strip focus
  assert.equal(m.state.kwTab, 1, 'UP on first row moves the cursor to the tab strip (KeywordMenu_KeyPressed 0x5ae18)');
  m.move('left'); // strip focus -> category change
  assert.equal(m.state.cat, 3, 'strip left wraps category 0 -> 3');
  m.move('right');
  assert.equal(m.state.cat, 0);
  m.move('down');
  assert.equal(m.state.kwTab, 0, 'DOWN returns focus to the grid');
  assert.equal(m.state.cat, 0);
  m.state.sel = 0;
  const ok = m.confirm();
  assert.equal(ok.type, 'open-keyword-dsc', 'OK opens the detail page (KeywordDscMenu_OnMsgOpen 0x59410)');
  assert.equal(m.state.sub, 'keyword-dsc');
  const firstKw = content.keywords.filter((k) => k.category === 0)[0];
  assert.equal(ok.kwId, firstKw.id);
  m.cancel();
  assert.equal(m.state.sub, null, 'cancel pops the detail back to the grid');
});

test('state machine: grid LEFT/RIGHT/UP/DOWN move sel mod total with native row wrap', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => content.chars.map((c) => c.id), getContent: () => content });
  m.open(2);
  const total = content.keywords.filter((k) => k.category === 0).length; // 55
  m.state.sel = total - 1;
  m.move('right');
  assert.equal(m.state.sel, 0, 'right wraps mod total');
  m.move('left');
  assert.equal(m.state.sel, total - 1, 'left wraps mod total');
  m.state.sel = 40; // page 2
  m.move('up');
  assert.equal(m.state.sel, 32, 'up by 8 stays on page');
  m.move('up');
  // sel 32 - 8 = 24, but row-wrap: 32>=8 so -8 = 24
  assert.equal(m.state.sel, 24);
  m.state.sel = 3;
  m.move('up');
  assert.equal(m.state.kwTab, 1, 'row 0 up -> strip (not a wrap)');
});

test('state machine: char OK opens the profile sub-page, profile grid navigates by row-wrap, cancel returns to the list', () => {
  const roster = content.chars.map((c) => c.id);
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => roster, getContent: () => content });
  m.open(1);
  m.state.sel = 2;
  const ok = m.confirm();
  assert.deepEqual({ type: ok.type, charId: ok.charId }, { type: 'open-char-info', charId: 2 }, 'CharMenu OK -> CharInfoMenu (0x2fc74)');
  assert.equal(m.state.sub, 'char-info');
  assert.equal(m.state.charId, 2);
  m.state.subSel = 0;
  m.move('down');
  assert.equal(m.state.subSel, 5, 'profile grid down = +5 cols');
  m.move('right');
  assert.equal(m.state.subSel, 6);
  m.state.subSel = 0;
  m.move('left');
  assert.equal(m.state.subSel, 9, 'profile left wraps mod 10');
  m.cancel();
  assert.equal(m.state.sub, null);
  assert.equal(m.state.tab, 1, 'cancel from profile lands back on the char list (elem 1)');
});

test('state machine: char list pages by 9 (row-wrap uses maxLine of the 1-col element)', () => {
  const roster = content.chars.map((c) => c.id); // 10
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => roster, getContent: () => content });
  m.open(1);
  m.state.sel = 8;
  m.move('down');
  assert.equal(m.state.sel, 9, 'down to last (total-cols=9 > 8)');
  m.move('down');
  assert.equal(m.state.sel, 0, 'down from 9 wraps to 0 (1 col maxLine 10)');
  m.state.sel = 9;
  const page2 = describeRoP2MenuDraw(m.snapshot(), { inventory: [] }, content, { rosterIds: roster }).draws;
  assert.equal(page2.filter((d) => d.kind === 'char-row').length, 1, 'row 9 alone on page 2');
  assert.equal(page2.filter((d) => d.kind === 'char-row')[0].selected, true);
});

/* ---------- alpha domains (_alpha-scales.md, guard src/render/rop2/alpha-domains.js) ---------- */

function paintAlphaProbe(draws) {
  const seen = [];
  let alpha = 1;
  const ctx = {
    get globalAlpha() { return alpha; },
    set globalAlpha(v) { alpha = v; },
    set fillStyle(v) {}, get fillStyle() { return '#000'; },
    set strokeStyle(v) {}, set font(v) {},
    save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {}, translate() {}, scale() {}, rotate() {},
    rect() { seen.push(alpha); }, roundRect() {}, fill() { seen.push(alpha); }, stroke() {},
    fillRect() { seen.push(alpha); },
    drawImage() { seen.push(alpha); return true; },
    measureText: () => ({ width: 0 }),
  };
  const assets = {
    banks: { CMENU, GMEM, I: IMG_I },
    sprites: {}, spriteImages: {},
    font: { font: {}, layout: () => ({ pages: [] }), drawPage: () => 0 },
  };
  paintRoP2Menu(ctx, { tab: 0, tabKey: 'item', leafMeta: {}, draws }, assets);
  return seen;
}

test('ALPHA DOMAINS: geometry constants are integer PERCENTS (0x50=80, 0x64=100, 0x3c=60, 0x46=70) — the old percent/0xff fractions are gone', () => {
  assert.equal(G.strip.alphaPct, 0x50); assert.equal(G.strip.alpha, undefined);
  assert.equal(G.upPill.alphaPct, 0x64); assert.equal(G.upPill.alpha, undefined);
  assert.equal(G.cancel.band.alphaPct, 0x50);
  assert.equal(G.grid.cellAlphaPct, 0x64); assert.equal(G.grid.cellAlpha, undefined);
  assert.equal(G.nameBox.alphaPct, 0x3c);
  assert.equal(L.keyword.rect.alphaPct, 0x50);
  assert.equal(L.keyword.strip.fill.alphaPct, 0x50);
  assert.equal(L.keyword.footer.box.alphaPct, 0x64);
  assert.equal(L.char.pill.alphaPct, 0x64);
  assert.equal(L.profile.band.alphaPct, 0x46);
  assert.equal(L.profile.grid.alphaPct, 0x50);
  assert.equal(L.profile.footer.box.alphaPct, 0x64);
  assert.equal(L.map.frame.alphaPct, 0x3c);
  assert.equal(L.map.buttons.alphaPct, 0x64);
  assert.equal(L.dscBox.alphaPct, 0x3c);
  assert.equal(L.item.icon.alphaNormalPct, 0x32);
  assert.equal(L.item.icon.alphaSelectedPct, 0x64);
  // every percent constant must be a legal PERCENT (0 draws nothing, 100 opaque,
  // NO clamp: a 0..255 byte in this slot scrambles non-monotonically).
  for (const v of [80, 100, 60, 70, 50, 10]) assert.doesNotThrow(() => assertAlphaPct(v));
  for (const old of [0x50 / 0xff, 0x64 / 0xff]) assert.throws(() => assertAlphaPct(old), /PERCENT/); // the old fractions cannot pass
  // alphaFraction picks the divisor FROM THE FIELD NAME and rejects the old bare `alpha`.
  assert.equal(alphaFraction({ alphaPct: 100 }), 1);
  assert.equal(alphaFraction({ alpha255: 255 }), 1);
  assert.throws(() => alphaFraction({ alpha: 0x64 / 0xff }), /no alpha field/);
  assert.throws(() => alphaFraction({ alphaPct: 0x64 / 0xff, alpha255: 0x64 }), /carries 2 alpha fields|exactly one/);
});

test('ALPHA DOMAINS: effective canvas opacity per corrected site is the PERCENT (x/100), NOT the old x/0xff', () => {
  const one = (draw) => paintAlphaProbe([draw]);
  // The probe has no pixel access, so the 565 primitives (src/render/rop2/
  // prim565.js) take their canvas fallback: the SAME native coverage (a round
  // rect = its integer arc pixels + three bands; a MenuFrame box = its own
  // fills) painted at the PERCENT opacity. Every recorded fill must carry it.
  const at = (seen, v, msg) => {
    assert.ok(seen.length > 0, `${msg}: painted`);
    assert.deepEqual([...new Set(seen)], [v], msg);
    return seen;
  };
  assert.deepEqual(one({ kind: 'strip', x: 0, y: 190, w: 240, h: 20, rgb: '#151611', alphaPct: 0x50 }), [0.8], 'strip 0x50 -> 0.80 (old /0xff gave 0.314)');
  at(one({ kind: 'up-pill', x: 40, y: -3, w: 160, h: 24, radius: 6, rgb: '#000000', alphaPct: 0x64 }), 1, 'up-pill 0x64 -> 1.00 (old gave 0.392)');
  assert.deepEqual(one({ kind: 'cancel-band', x: 0, y: 391, w: 240, h: 9, rgb: '#0e110c', alphaPct: 0x50 }), [0.8], 'cancel band -> 0.80');
  at(one({ kind: 'cell', x: 53, y: 129, size: 21, radius: 2, rgb: '#1e2217', alphaPct: 0x64 }), 1, 'grid cell -> 1.00 (old 0.392)');
  at(one({ kind: 'kw-rect', x: 22, y: 165, size: 21, radius: 4, alphaPct: 0x50, rgb: '#1e2217' }), 0.8, 'keyword cell rect -> 0.80');
  assert.deepEqual(one({ kind: 'ci-band', x: 0, y: 154, w: 240, h: 85, rgb: '#000000', alphaPct: 0x46 }), [0.7], 'profile band -> 0.70 (old 0.275)');
  at(one({ kind: 'ci-cell', x: 21, y: 248, size: 21, radius: 4, alphaPct: 0x50, rgb: '#1e2217' }), 0.8, 'profile grid cell -> 0.80');
  at(one({ kind: 'round-rect', x: 10, y: 174, w: 20, h: 15, radius: 4, alphaPct: 0x64, rgb: '#7d846a' }), 1, 'floor button -> 1.00');
  assert.deepEqual(one({ kind: 'strip-edge', y: 189, color: '#0e0e0e', alphaPct: 0x50 }), [0.8], 'strip edge lines -> 0.80');
  assert.deepEqual(at(one({ kind: 'dsc-box', y: 346 }), 0.6, 'dsc box -> 0.60 (old 0.235)').length, 7, 'drawItemDscBox = seven fills');
  // move-back-means: opt-row was 1 flat fill; now the 5 drawMenuSelRect fills (body + 4 edges), all 1.00
  assert.deepEqual(one({ kind: 'opt-row', x: 54, y: 166, w: 140, h: 16, alphaPct: 0x64 }), [1, 1, 1, 1, 1], 'opt row -> 1.00');
  assert.deepEqual(one({ kind: 'popup-frame', x: 0, y: 257, w: 240, h: 22, mode: 2, alphaPct: 0x64, edge: '#383838', body: '#000000' }).slice(0, 1), [1], 'item popup frame -> 1.00');
  assert.deepEqual(one({ kind: 'edge-box', x: 120, y: 277, w: 136, h: 18, anchor: 0x11, alphaPct: 0x64, edge: '#383838', fill: '#000000' }).slice(0, 1), [1], 'kw footer box -> 1.00 (old 0.392)');
  assert.deepEqual(one({ kind: 'name-plate', ...ROP2_MENU_GEOMETRY.nameBox, text: 'x' }).slice(0, 1), [0.6], 'name plate box -> 0.60 (old 0.235)');
  // RESTORE GUARD: an op carrying the old bare `alpha` fraction carries no
  // *Pct/*255 field and no legal domain — the guard must refuse to paint it.
  assert.throws(() => one({ kind: 'cell', x: 53, y: 129, size: 21, radius: 2, rgb: '#1e2217', alpha: 0x64 / 0xff }), /alpha guard/);
  assert.throws(() => one({ kind: 'strip', x: 0, y: 190, w: 240, h: 20, rgb: '#151611', alphaPct: 0x50 / 0xff }), /PERCENT/);
});

test('ALPHA DOMAINS: merge-glow is the BYTE path (GM_DrawEffect) — alpha255 0xc8 stays 200/255; a /100 route would THROW, not mis-draw', () => {
  const seen = paintAlphaProbe([{ kind: 'merge-glow', bank: 'CMENU', child: 2, x: 53, y: 129, anchor: 9, alpha255: 0xc8 }]);
  assert.equal(seen[0], 0xc8 / 255, 'effect path keeps the cited byte 0xc8');
  assert.throws(() => assertAlphaPct(0xc8), /PERCENT/, '0xc8=200 is itself proof it is not a percent');
  assert.equal(assertAlpha255(0xc8), 0xc8 / 255);
  // ItemMenu_drawBg @0x58558 asks ItemPop_isSelectedMergeItem @0x5723c per
  // cell: `ldrsb _itemMenuState; cmp r2,#2; movne r0,#0` (@0x5724c..0x57254),
  // then `ldrsh _itemPopupEnable[0]` (the ItemPop slot) == cell @0x57264 —
  // the glow exists ONLY in state 2 (merge
  // pick) on that slot. _itemMenuState is one byte, so the ItemPop (state 1)
  // and the merge pick (state 2) can never stand together.
  const glows = (menu) => itemPlan(0, [1, 2], menu).filter((d) => d.kind === 'merge-glow');
  const glowOp = glows({ itemState: 2, mergeFirst: 0 });
  assert.equal(glowOp.length, 1);
  assert.deepEqual({ x: glowOp[0].x, y: glowOp[0].y }, { x: 53, y: 129 }, 'on the ItemPop slot (cell 0)');
  assert.equal(glowOp[0].alpha255, 0xc8);
  assert.equal(glowOp[0].alpha, undefined);
  assert.deepEqual(glows({ itemState: 2, mergeFirst: 1 }).map((d) => d.x), [77], 'state 2 glows the picked slot, not the cursor');
  for (const itemState of [0, 1, 3, 4]) {
    assert.deepEqual(glows({ itemState, mergeFirst: 0 }), [], `state ${itemState} draws no merge glow (cmp #2 @0x57250)`);
  }
  assert.deepEqual(glows({ mergeFirst: 0, popupOpen: true }), [], 'the open ItemPop (state 1) is not the merge pick');
});

test('ALPHA DOMAINS: sprite effect parts stay BYTE (/255 via the guard); opaque DM_FillRectRGB / Gbm_DrawGbmImg ops carry NO alpha field at all', () => {
  const rect = paintAlphaProbe([{ kind: 'rect', x: 15, y: 205, w: 210, h: 1, rgb: '#4c4c4c' }]);
  assert.deepEqual(rect, [1], 'divider rect (DM_FillRectRGB) has no alpha argument');
  const hl = describeRoP2MenuDraw({ open: true, tab: 3, sel: 0 }, { inventory: [], mapId: 7 }, content, { miniMapIdx: 7, mapSprite: true, floor: 1 }).draws.filter((d) => d.kind === 'rect');
  assert.ok(hl.every((d) => d.alpha === undefined && d.alphaPct === undefined && d.alpha255 === undefined), 'highlight rect opaque, no alpha field');
  const cur = paintAlphaProbe([{ kind: 'cell-cursor', bank: 'CMENU', child: 4, x: 51, y: 130, anchor: 9 }]);
  assert.deepEqual(cur, [1], 'Gbm_DrawGbmImg cursor is fully opaque');
});

test('BACKDROP: GameMenu_drawBack is a FULL-COVERAGE blend-MODE-3 fill (no alpha field, colour 0x3B5E41 @0x483dc) + 133 white scanlines every 3px at PERCENT 10 — 0x4807c + 0x480b8..0x480dc', () => {
  const plan = describeRoP2MenuDraw({ open: true, tab: 0, sel: 0 }, emptySnap(), content, {});
  const [blend, scan, ...rest] = plan.draws;
  assert.equal(blend.kind, 'backdrop-blend');
  assert.deepEqual({ x: blend.x, y: blend.y, w: blend.w, h: blend.h, rgb: blend.rgb }, { x: 0, y: 0, w: 240, h: 400, rgb: '#3b5e41' }, 'full LCD coverage, colour literal 0x003B5E41 @0x483dc');
  assert.equal(blend.blendMode, 3, '[sp,#4]=#3 at 0x48070 — DM_FillRectBlendingRGB mode index, NOT an alpha');
  assert.equal(blend.alpha, undefined, 'the invented 0x50/0xff alpha is GONE from the backdrop');
  assert.equal(blend.alphaPct, undefined); assert.equal(blend.alpha255, undefined);
  assert.equal(scan.kind, 'backdrop-scanlines');
  assert.deepEqual({ x: scan.x, y: scan.y, w: scan.w, h: scan.h, step: scan.step, count: scan.count, rgb: scan.rgb, alphaPct: scan.alphaPct }, { x: 0, y: 0, w: 240, h: 1, step: 3, count: 133, rgb: '#ffffff', alphaPct: 10 }, 'DM_FillRectAlphaRGB(0,3k,240,1, PERCENT 10 (sb=0xa @0x480b4), 0x00FFFFFF @0x480b8); floor(H/3)=133');
  assert.deepEqual(rest.slice(0, 3).map((d) => d.kind), ['backdrop-scanlines2', 'backdrop-sweep', 'backdrop-wave'], 'the 2px flicker pass, the _iSlowLineY bands and the _iWaveLineY lines sit between the first pass and the covers (0x48104..0x48374)');
  assert.deepEqual(rest.slice(3, 5).map((d) => d.kind), ['cover', 'cover'], 'covers follow (0x482d0..)');
  // effective canvas behaviour: 133 scanline fillRects at globalAlpha 0.1 in
  // white on y = 0,3,...,396 + ONE 0.5-mix backdrop pass (no 0.314 anywhere).
  const seen = [];
  let alpha = 1; let fill = '';
  const ctx = {
    get globalAlpha() { return alpha; }, set globalAlpha(v) { alpha = v; },
    set fillStyle(v) { fill = v; }, get fillStyle() { return fill; },
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, stroke() {}, clip() {}, translate() {}, scale() {}, rotate() {},
    drawImage() { return true; }, measureText: () => ({ width: 0 }),
    fillRect(x, y, w, h) { seen.push([x, y, w, h, fill, alpha]); },
  };
  const assets = { banks: { CMENU, GMEM, I: IMG_I }, sprites: {}, spriteImages: {}, font: { font: {}, layout: () => ({ pages: [] }), drawPage: () => 0 } };
  const audit = paintRoP2Menu(ctx, plan, assets);
  // paint order = native order: the 133 rows of the 3px pass come first, then
  // the 200 rows of the 2px pass (phase 0 at frame 0: even rows 0..398).
  const whiteFills = seen.filter((c) => c[4] === '#ffffff' && c[3] === 1 && c[0] === 0 && c[2] === 240);
  assert.equal(whiteFills.length, 333, '133 + 200 white scanline rows painted');
  const scanFills = whiteFills.slice(0, 133);
  assert.ok(scanFills.every((c, i) => c[1] === 3 * i), 'the first pass is y = 0,3,...,396');
  assert.ok(whiteFills.slice(133).every((c, i) => c[1] === 2 * i), 'the second pass is y = 0,2,...,398 (0x48150 loop, offset 0 at frame 0)');
  assert.ok(whiteFills.every((c) => c[5] === 0.1), 'every scanline at 10 percent (0.1), never 0xa/0xff=0.039');
  assert.equal(scanFills[0][1], 0); assert.equal(scanFills[132][1], 396);
  const bd = seen.find((c) => c[4] === '#3b5e41');
  assert.deepEqual(bd.slice(0, 4), [0, 0, 240, 400], 'full-coverage');
  // Recorder stub ctx lacks getImageData, so painter takes the documented fallback (exact: false);
  // live path is the mode-3 565 table, covered by rop2-apk-title-opening-regression.test.js.
  assert.deepEqual(audit.backdrop, { blendMode: 3, rgb: '#3b5e41', w: 240, h: 400, blendPct: 50, exact: false });
  assert.deepEqual(audit.scanlines, { count: 133, step: 3, rgb: '#ffffff', alphaPct: 10 });
  // restore guard: the old kind must not come back
  assert.ok(!plan.draws.some((d) => d.kind === 'dim'), 'the invented 0x50/0xff dim op is gone');
});
});

// --- tests/rop2-parity-camera-moves.test.js ---
await __suiteDescribe("rop2-parity-camera-moves", async () => {
/** RoP2 (pack 2) native-parity pins — SCRIPTED CAMERA and CURSOR moves, and
 *  the rest of the Map_procCamera state machine they share.
 *
 *  Native: .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (text VA ==
 *  file offset). Golden vectors: tests/fixtures/rop2-parity-camera-moves/
 *  native-vectors.json, produced by tools/rop-audit/rop2-camera-moves-cpu.py —
 *  unicorn running the guest's OWN EventMgr_onFunctions case bodies, one
 *  EventMgr_tickMovie per event frame (movieSkip under the skip byte) and
 *  GameFrame_Render's Map_procCamera on room-idle frames, over every corpus
 *  function chunk that carries ops 1-9 / 49-55 / 58 / 60-62 (1,028 unique
 *  (map size, op list) sequences) plus 400 seeded stress sequences, each in
 *  three skip modes. The VM replays every one through RoP2GameSession.execute
 *  + tick and must reproduce the per-frame camera/cursor block tuple exactly.
 *
 *  What this file pins as FIXED (each against the instruction words):
 *   1. ops 1/2/3/4/6 now MOVE: EventMgr_setMovePos @0x3b23c → Map_setEvtDirect
 *      Camera (state 2), Map_setEvtSmoothCamera (state 1, [+0x30] px/frame from
 *      the 2/5/10/20 table), Map_setZoomIn (state 11 spotlight squeeze),
 *      Map_setZoomOut (state 12), Map_setFlashLightZoom (state 17) — the
 *      camera arm holds the script for the real frame count, not one frame;
 *   2. ops 7/8/9 move the cursor block: Cursor_moveDirectX/Y (op7), the
 *      Cursor_setNextMove walk parked on Cursor_isCursorMoving (op8: step =
 *      max(|dx|,|dy|)/speed px, done the frame after landing), Cursor_move
 *      Center(0) (op9); the camera follows through Cursor_moveX/Y's dead band;
 *   3. op5 Map_setFlashLight + [+0x2f] is painted: DM_MaskShape around the
 *      cursor BEFORE Cursor_drawCursor (@0x5f6d4 → @0x603ac), and the zoom
 *      spotlight (@0x5fcf8 / @0x5fcb0 / the [+0x2e] latch @0x5f948);
 *   4. the host world cursor and camera ARE the VM blocks (touch converts
 *      through the camera a script moved);
 *   6. the drawMap-side flashes: op63's udada fills (@0x5f9b0) and op58's
 *      pinlight (state 20 @0x5fadc — i/IMG_PL halves, bars, the 0xa37c66
 *      multiply, the white fade), both pinned to the emulated arm;
 *   5. procCamera exactness beyond the moves: only the state-16 terminal
 *      applies the [+0x50] reveal (@0x60978), circle-in ends on a frame that
 *      STARTS at count <= progress (@0x609bc), the tone terminal applies one
 *      more step (@0x60834 → @0x60854), the circle/pinlight/tone counters do
 *      not wrap at 0, and the skip arms are the guest's own.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const ELF = fs.readFileSync(BIN);
/** Pack-2 guest symbol addresses, read from the ELF section headers
 *  (SHT_SYMTAB/SHT_DYNSYM entries resolved through the linked SHT_STRTAB —
 *  the same tables tools/rop-audit/native_elf.py reads) so the test needs
 *  only the shipped binary. The gitignored guest-symbols2.json is NOT the
 *  source of truth: its shape drifted (2026-09-12: a top-level array of
 *  { name, value, size } instead of { symbols: { NAME: { addr } } }), and a
 *  clean checkout has no copy at all. A present JSON file in either shape
 *  still fills names the ELF tables lack; on conflict the ELF wins so the
 *  B()/BL() math stays consistent with the words read from the same binary. */
function pack2SymbolsFromElf(elf) {
  const syms = {};
  if (elf.length < 0x34 || elf[0] !== 0x7f || elf[1] !== 0x45 || elf[2] !== 0x4c || elf[3] !== 0x46) return syms;
  const shoff = elf.readUInt32LE(0x20);
  const shentsize = elf.readUInt16LE(0x2e);
  const shnum = elf.readUInt16LE(0x30);
  const secs = [];
  for (let i = 0; i < shnum; i += 1) {
    const o = shoff + i * shentsize;
    secs.push({
      type: elf.readUInt32LE(o + 4),
      off: elf.readUInt32LE(o + 0x10),
      size: elf.readUInt32LE(o + 0x14),
      link: elf.readUInt32LE(o + 0x18),
    });
  }
  for (const s of secs) {
    if (s.type !== 2 && s.type !== 11) continue; // SHT_SYMTAB / SHT_DYNSYM
    const st = secs[s.link];
    if (!st || st.type !== 3) continue; // linked SHT_STRTAB
    for (let o = s.off; o + 16 <= s.off + s.size; o += 16) {
      const nm = elf.readUInt32LE(o);
      if (!nm) continue;
      const start = st.off + nm;
      const end = elf.indexOf(0, start);
      if (end < 0 || end >= st.off + st.size) continue;
      const name = elf.toString('utf8', start, end);
      if (!(name in syms)) syms[name] = { addr: elf.readUInt32LE(o + 4) };
    }
  }
  return syms;
}

function pack2SymbolsFromJsonFile() {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'guest-symbols2.json'), 'utf8'));
  } catch {
    return {};
  }
  const raw = parsed?.symbols ?? parsed;
  if (Array.isArray(raw)) {
    return Object.fromEntries(raw
      .filter((e) => e && typeof e.name === 'string')
      .map((e) => [e.name, { addr: e.value ?? e.addr }]));
  }
  if (raw && typeof raw === 'object') return raw;
  return {};
}

const SYMS = { ...pack2SymbolsFromJsonFile(), ...pack2SymbolsFromElf(ELF) };
const FIXTURE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-camera-moves', 'native-vectors.json'), 'utf8'));
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const worldInputSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'world-input.js'), 'utf8');
const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'boot.js'), 'utf8');

const word = (va) => ELF.readUInt32LE(va);
const P2STR = (va) => ELF.toString('latin1', va, ELF.indexOf(0, va));
const at = (name) => SYMS[name].addr;
const B = (from, to) => (0xea000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const BL = (from, to) => (0xeb000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const s8 = (v) => ((v & 0xff) << 24) >> 24;

/* ------------------------------------------------------------ native words */

test('native words: the fixture is the shipped guest', () => {
  assert.equal(crypto.createHash('sha256').update(ELF).digest('hex'), FIXTURE.source.sha256);
});

test('native words: onFunctions ops 0-9 and EventMgr_setMovePos route into the camera / cursor setters', () => {
  const table = 0x3e9f0; // `addls pc,pc,r0,lsl #2` @0x3e9e8
  const body = [0x3eec8, 0x3eebc, 0x3eebc, 0x3eebc, 0x3ee9c, 0x3ee8c, 0x3ee38, 0x3eebc, 0x3eebc, 0x3ee28];
  body.forEach((to, op) => assert.equal(word(table + 4 * op), B(table + 4 * op, to), `op${op} → @0x${to.toString(16)}`));
  assert.equal(word(0x3eec0), BL(0x3eec0, at('EventMgr_setMovePos')), 'ops 1/2/3/7/8 → EventMgr_setMovePos');
  assert.equal(word(0x3b328), B(0x3b328, at('Map_setEvtDirectCamera')), 'op1');
  assert.equal(word(0x3b348), B(0x3b348, at('Map_setEvtSmoothCamera')), 'op2');
  assert.equal(word(0x3b368), B(0x3b368, at('Map_setZoomIn')), 'op3');
  assert.equal(word(0x3b374), BL(0x3b374, at('Cursor_moveDirectX')), 'op7 X');
  assert.equal(word(0x3b384), B(0x3b384, at('Cursor_moveDirectY')), 'op7 Y');
  assert.equal(word(0x3b310), B(0x3b310, at('Cursor_setNextMove')), 'op8');
  assert.equal(word(0x3eeb4), BL(0x3eeb4, at('Map_setZoomOut')), 'op4');
  assert.equal(word(0x3ee84), BL(0x3ee84, at('Map_setFlashLightZoom')), 'op6');
  assert.equal(word(0x3b15c), B(0x3b15c, at('Map_setFlashLight')), 'op5 = setParam1 case 5');
  assert.equal(word(0x3ee2c), BL(0x3ee2c, at('Cursor_moveCenter')), 'op9');
  assert.equal(word(0x3ee28), 0xe3a00000, 'op9: mov r0,#0 (no inside test)');
});

test('native words: the tickMovie / movieSkip arms and the procCamera move switch', () => {
  const movie = 0x3dd2c;
  for (const op of [7, 8]) assert.equal(word(movie + 4 * op), B(movie + 4 * op, 0x3df84), `tickMovie case ${op} → the cursor arm`);
  assert.equal(word(0x3df84), BL(0x3df84, at('Cursor_isCursorMoving')));
  assert.equal(word(0x3df90), BL(0x3df90, at('Cursor_procCursor')));
  assert.equal(word(0x3df94), 0xe3a00001, 'mov r0,#1 — busy through the completing step');
  assert.equal(word(0x3b5e0), BL(0x3b5e0, at('Map_isEffOn')), 'movieSkip 7/8 test Map_isEffOn (raised by setNextMove)');
  assert.equal(word(0x3b5ec), BL(0x3b5ec, at('Cursor_procCursor')));
  assert.equal(word(0x31c0c), BL(0x31c0c, at('Map_setEffOn')), 'Cursor_setNextMove: Map_setEffOn(1)');
  // procCamera switch (`addls pc,pc,r2,lsl #2` @0x606c8, r2 = state-1)
  const sw = 0x606d0;
  const arms = { 1: 0x60be4, 2: 0x60b98, 9: 0x60c4c, 10: 0x60a20, 11: 0x60a20, 12: 0x609d0, 13: 0x60744, 14: 0x60994, 15: 0x60ab8, 16: 0x60924, 17: 0x60898, 20: 0x60748 };
  for (const [state, to] of Object.entries(arms)) {
    const va = sw + 4 * (Number(state) - 1);
    assert.equal(word(va), B(va, to), `state ${state} → @0x${to.toString(16)}`);
  }
  // Map_setEvtSmoothCamera speed table → [+0x30]; Map_setRadius → [+0x34]
  assert.deepEqual([word(0x5e384), word(0x5e398), word(0x5e3ac), word(0x5e310)], [0xe3a02014, 0xe3a0200a, 0xe3a02005, 0xe3a02002], '20/10/5/2 px');
  assert.deepEqual([word(0x5c808), word(0x5c7f0), word(0x5c7d8), word(0x5c7c0)], [0xe3a02032, 0xe3a02019, 0xe3a02014, 0xe3a0200a], 'radius 50/25/20/10');
  assert.equal(word(0x605ec), 0xe5d34030, 'MoveGapXY ldrb r4,[r3,#0x30]');
  assert.equal(word(0x605f4), 0x13a04005, 'movne r4,#5 (a byte with bit 7 → 5)');
  assert.equal(word(0x31bfc), 0xe1560000, 'setNextMove cmp r6,r0');
  assert.equal(word(0x31c00), 0xb1a06000, 'movlt r6,r0 — the step is the LARGER per-axis quotient');
  assert.equal(word(0x31c04), 0xe5c36022, 'strb r6,[r3,#0x22]');
  assert.equal(word(0x3198c), 0xe3120001, 'procCursor completion needs a frame that STARTS on target (tst r2,#1)');
  assert.equal(word(0x60bd4), BL(0x60bd4, at('Cursor_moveCenter')), 'state 1/2 terminal re-centres the cursor');
  assert.equal(word(0x60d10), 0xe5c3002e, 'zoom-in terminal latches [+0x2e]');
  // fresh blocks per map load
  assert.equal(word(0x60fa4), 0xe3a00064, 'Map_loadMap MC_knlCalloc(0x64) — the camera block');
  assert.equal(word(0x322bc), 0xe3a00024, 'Cursor_loadRes MC_knlCalloc(0x24) — the cursor block');
});

test('native words: Map_drawMap paints the flashlight before the cursor and the zoom spotlights', () => {
  assert.equal(word(0x5f6d4), 0xe5d3302f, 'ldrb r3,[r3,#0x2f] (flashlight)');
  assert.equal(word(0x5f6dc), 0x1a000332, 'bne @0x603ac');
  assert.equal(word(0x603ac), BL(0x603ac, at('Cursor_getCursorX')));
  assert.equal(word(0x603e8), 0xe1d333f8, 'ldrsh r3,[r3,#0x38] (radius)');
  assert.equal(word(0x603f0), BL(0x603f0, at('DM_MaskShape')));
  assert.equal(word(0x603f4), B(0x603f4, 0x5f6e0), '→ Cursor_drawCursor (@0x5f6e4) after the mask');
  assert.equal(word(0x5fd00), 0xe5dc3028, 'states 9-11: ldrb [+0x28]');
  assert.equal(word(0x5fd04), 0xe3530001, 'cmp r3,#1 — phase 1 only');
  assert.equal(word(0x5fd28), 0xe0030391, 'mul r3,r1,r3 ([+0x27] * [+0x34])');
  assert.equal(word(0x5fd38), 0xe283303c, 'add r3,r3,#0x3c');
  assert.equal(word(0x5fcd8), 0xe0030397, 'state 12: mul r3,r7,r3');
  assert.equal(word(0x5fce8), 0xe283303c, 'add r3,r3,#0x3c');
  assert.equal(word(0x5f948), 0xe5dc302e, 'ldrb [+0x2e] after the switch');
  assert.equal(word(0x60398), 0xe3a0303c, 'the zoomed-in latch radius 60');
  // the reveal write is state 16's only
  assert.equal(word(0x60b94), B(0x60b94, 0x6098c), 'shared ramp terminal → effOff, NOT @0x60978');
  assert.equal(word(0x609c0), 0x9a00013c, 'circle-in `bls` terminal before the increment');
});

/* ---------------------------------------------- emulated guest vs the VM */

const TUPLE = FIXTURE.fields;
const progressCompared = (op) => op[0] === 58 || op[0] === 61 || (op[0] === 50 && op[1] === 1);

function tupleOf(s, flag, progress) {
  const c = s.camFx;
  const k = s.cursorBlock;
  const t = c.tone;
  return [
    s8(c.state), c.camX, c.camY, c.nextX, c.nextY, c.zoomX, c.zoomY, c.count & 0xff, c.phase & 0xff, c.effOn & 0xff,
    c.zoomHold & 0xff, c.flashLight & 0xff, c.smoothSpeed & 0xff, c.zoomSpeed & 0xff, c.zoomOutTarget & 0xff,
    c.zoomRadius, c.flashRadius, s8(c.flashStep), k.x, k.y, k.targetX, k.targetY, k.moving & 0xff, s8(k.step),
    c.flashMode & 0xff, c.step & 0xff, progress ? c.progress & 0xff : null, c.circleRadius & 0xff, c.coverSpeed & 0xff,
    c.covered & 0xff, c.reverse & 0xff, s.mapDelete.on & 0xff, t.on & 0xff, t.alpha & 0xff, s8(t.step), t.color >>> 0,
    t.target & 0xff, s.mapDelete.color >>> 0, s.mapFade.level & 0xff, s8(s.mapFade.step), t.tail & 0xff,
    c.reveal & 0xff, s8(c.shakeMoveAxis), s8(c.shakeX), s8(c.shakeY), flag,
  ];
}

/** One scenario through the REAL VM: execute() the op, tick() one event
 *  frame at a time until the script would resume, then two room-idle frames.
 *  UM_Random is 0 in the emulation (UM_Rand(lo,hi) = lo): the session RNG
 *  returns lo. */
function replay(caseDef, mode) {
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0, rng: (lo) => lo,
  });
  s.camFx = createRoP2CameraFx(rop2MapViewRect(caseDef.map[0], caseDef.map[1]));
  s.cursorBlock = createCursorBlock(s.camFx);
  if (caseDef.init) {
    const w = (v) => ((v & 0xffff) << 16) >> 16;
    s.cursorBlock.x = w(caseDef.init.curX);
    s.cursorBlock.y = w(caseDef.init.curY);
    s.camFx.camX = w(caseDef.init.camX);
    s.camFx.camY = w(caseDef.init.camY);
  }
  const ops = [];
  for (const o of caseDef.ops) {
    s.skipping = mode === 'all';
    s.wait = null;
    const ins = { opcode: o[0], operands: Uint8Array.from(o.slice(1)), offset: 0 };
    const ret = s.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
    const p = progressCompared(o);
    const rec = [ret, tupleOf(s, ret, p), []];
    if (ret === 0) {
      s.funcQueue = [];
      for (let f = 0; f < FIXTURE.source.cap; f += 1) {
        if (mode === 'mid' && f === 2) s.skipping = true;
        s.tick();
        const busy = s.wait !== null ? 1 : 0;
        rec[2].push(tupleOf(s, busy, p));
        if (!busy) break;
      }
      s.wait = null;
      s.mapFadeWait = false;
      s.cursorMoveWait = false;
    }
    ops.push(rec);
  }
  s.skipping = false;
  const idle = [];
  for (let k = 0; k < 2; k += 1) { s.tick(); idle.push(tupleOf(s, 0, false)); }
  return { ops, idle };
}
const digest = (trace) => crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);

/** The generator's corpus derivation (tools/rop-audit/rop2-camera-moves-cpu.py
 *  corpus_cases): chunk order, the op filter and the (size, ops) dedupe. */
function corpusCases() {
  const m = readJson(path.join(ASSETS, 'maps.json'));
  const man = readJson(path.join(ASSETS, 'manifest.json'));
  const imgs = new Map(man.images.map((i) => [i.id, i]));
  const dims = new Map();
  for (const r of man.records) {
    if (!r.name?.startsWith('mt/IMG_M_')) continue;
    const f = imgs.get(r.imageIds[0]);
    dims.set(Number(r.name.slice(9)), [f.width, f.height]);
  }
  const roomImage = new Map(m.maps.map((r) => [r.id, r.imageId]));
  const OPS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 49, 50, 51, 52, 53, 54, 55, 58, 60, 61, 62]);
  const seen = new Map();
  for (const sc of m.scenes) {
    const d = dims.get(roomImage.get(sc.header.scene));
    if (!d) continue;
    for (const ch of sc.functions?.chunks ?? []) {
      let ins;
      try { ins = decodeRoP2Function(ch.hex, { mapId: sc.id, chunkId: ch.id }); } catch { continue; }
      const ops = ins.filter((i) => OPS.has(i.opcode)).map((i) => [i.opcode, ...i.operands]);
      if (!ops.some((o) => o[0] !== 5 && o[0] !== 9 && o[0] !== 51 && o[0] !== 53)) continue;
      const key = JSON.stringify([d, ops]);
      if (!seen.has(key)) seen.set(key, { label: `corpus ${sc.id}/F${ch.id}`, map: d, init: null, ops });
    }
  }
  return [...seen.values()];
}

test('emulated guest: the corpus scenarios are exactly the fixture\'s (1,028 chunk sequences)', () => {
  const corpus = corpusCases();
  assert.equal(corpus.length, FIXTURE.corpusCount);
  assert.deepEqual(corpus.map((c) => c.label), FIXTURE.cases.slice(0, corpus.length).map((c) => c.label));
  assert.deepEqual(corpus.map((c) => c.map), FIXTURE.cases.slice(0, corpus.length).map((c) => c.map));
  const sites = corpus.flatMap((c) => c.ops).reduce((h, o) => { h[o[0]] = (h[o[0]] ?? 0) + 1; return h; }, {});
  for (const op of [1, 2, 3, 4, 6, 7, 8]) assert.ok(sites[op] > 0, `corpus sequences cover op${op}`);
});

test('emulated guest: every corpus + stress sequence replays frame-exact through the VM, in all three skip modes', () => withStrictOriginalPolicy(() => {
  const corpus = corpusCases();
  const cases = FIXTURE.cases.map((c, i) => (i < corpus.length ? { ...c, ops: corpus[i].ops, init: null } : c));
  const bad = [];
  for (const c of cases) {
    for (const mode of ['none', 'all', 'mid']) {
      const trace = replay(c, mode === 'none' ? null : mode);
      const frames = trace.ops.reduce((n, o) => n + o[2].length, 0);
      if (digest(trace) !== c.digest[mode] || frames !== c.frames[mode]) bad.push(`${c.label} [${mode}] frames ${frames}/${c.frames[mode]}`);
    }
  }
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} of ${cases.length * 3} scenario traces differ from the emulated guest`);
}));

test('emulated guest: one readable full trace per scripted move op (smallest corpus chunk carrying it)', () => withStrictOriginalPolicy(() => {
  assert.deepEqual(FIXTURE.samples.map((s) => s.op), [1, 2, 3, 4, 6, 7, 8]);
  for (const sample of FIXTURE.samples) {
    const trace = replay({ map: sample.map, ops: sample.ops, init: null }, null);
    for (let i = 0; i < sample.trace.ops.length; i += 1) {
      const [nRet, nAt, nFrames] = sample.trace.ops[i];
      const [jRet, jAt, jFrames] = trace.ops[i];
      const label = `${sample.label} op${sample.ops[i][0]}[${sample.ops[i].slice(1)}]`;
      assert.equal(jRet, nRet, `${label}: onFunctions return`);
      assert.deepEqual(Object.fromEntries(TUPLE.map((k, j) => [k, jAt[j]])), Object.fromEntries(TUPLE.map((k, j) => [k, nAt[j]])), `${label}: after the op`);
      assert.equal(jFrames.length, nFrames.length, `${label}: event frames until the script resumes`);
      nFrames.forEach((nf, f) => {
        assert.deepEqual(Object.fromEntries(TUPLE.map((k, j) => [k, jFrames[f][j]])), Object.fromEntries(TUPLE.map((k, j) => [k, nf[j]])), `${label}: frame ${f + 1}`);
      });
    }
  }
}));

/* ------------------------------------------------- explicit behaviour pins */

function block(w = 320, h = 220) {
  const cam = createRoP2CameraFx(rop2MapViewRect(w, h));
  const cur = createCursorBlock(cam);
  return { cam, cur, skip: false };
}

test('op2 smooth camera: 20/10/5/2 px a frame, clamped to the scroll range, the terminal frame on the target', () => {
  const ctx = block(360, 220); // camX seed 60, maxCamX 120
  mapSetEvtSmoothCamera(ctx, 0, 110, 5); // → origin clamp(0 - 120) = 0
  assert.deepEqual([ctx.cam.state, ctx.cam.smoothSpeed, ctx.cam.nextX, ctx.cam.effOn], [1, 10, 0, 1]);
  const xs = [];
  while (ctx.cam.state !== 0) { procCameraMove(ctx); xs.push(ctx.cam.camX); }
  assert.deepEqual(xs, [50, 40, 30, 20, 10, 0, 0], '10 px/frame; the frame that starts on the target ends it');
  mapSetEvtSmoothCamera(ctx, 400, 110, 7); // speed 7 is not in the table: [+0x30] keeps 10
  assert.equal(ctx.cam.smoothSpeed, 10);
  assert.equal(ctx.cam.nextX, 120, 'target clamped to maxCamX (Map_setNextCameraXY @0x5c524)');
});

test('op8 scripted cursor walk: step = the larger |d|/speed, completion the frame after landing, camera via the dead band', () => {
  const ctx = block(360, 220); // camX 60, cursor (180, 160)
  cursorSetNextMove(ctx, 1, 43, 125, 20);
  assert.deepEqual([ctx.cur.moving, ctx.cur.step, ctx.cam.effOn], [1, 6, 1], 'max(137/20, 35/20) = 6');
  let frames = 0;
  while (ctx.cur.moving) { cursorProcCursor(ctx); frames += 1; }
  assert.deepEqual([ctx.cur.x, ctx.cur.y, ctx.cam.camX, ctx.cam.effOn], [43, 125, 1, 0], 'the camera scrolled left with the cursor (Cursor_moveX @0x31828)');
  assert.equal(frames, 24, '23 walking frames + the completing one (corpus 63/F0)');
  const tiny = block(240, 220);
  tiny.cur.x = 100; tiny.cur.y = 100;
  cursorSetNextMove(tiny, 1, 103, 100, 5); // |d| < speed → step 0: the guest never arrives
  assert.equal(tiny.cur.step, 0);
  for (let f = 0; f < 10; f += 1) cursorProcCursor(tiny);
  assert.deepEqual([tiny.cur.x, tiny.cur.moving], [100, 1], 'a zero step walks forever (native hazard kept; no corpus site reaches it from the load centre)');
});

test('VM: op3 zoom-in squeezes the spotlight then latches it; op4 widens it again; op6 ramps the flashlight', () => {
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  s.camFx = createRoP2CameraFx(rop2MapViewRect(280, 220));
  s.cursorBlock = createCursorBlock(s.camFx);
  const run = (op, operands) => {
    const ins = { opcode: op, operands: Uint8Array.from(operands), offset: 0 };
    return s.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
  };
  const radii = () => (s.camFx.state >= 9 && s.camFx.state <= 11 && s.camFx.phase === 1) || s.camFx.state === 12
    ? s.camFx.count * s.camFx.zoomRadius + 60 : (s.camFx.zoomHold ? 60 : null);
  assert.equal(run(3, [63, 0, 26, 0, 5]), 0); // corpus 48/F18 point, speed 5 → radius 25
  const seq = [];
  do { s.tick(); seq.push(radii()); } while (s.wait !== null);
  assert.deepEqual(seq, [null, 185, 160, 135, 110, 85, 60, 60], 'lead-in, 5 squeeze frames, the latch (Map_drawMap @0x5fcf8/@0x60374)');
  assert.equal(s.camFx.camX, 0, 'the lead-in frame landed the camera on the zoom point');
  assert.equal(run(4, [5]), 0);
  const out = [];
  do { s.tick(); out.push(radii()); } while (s.wait !== null);
  assert.deepEqual(out, [85, 110, 135, 160, null, null], 'state 12 widens every frame, the latch is dropped');
  s.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 5, operands: Uint8Array.from([1]), offset: 0 });
  assert.deepEqual([s.camFx.flashLight, s.camFx.flashRadius], [1, 60], 'op5 Map_setFlashLight(1): radius 60');
  assert.equal(run(6, [1, 5]), 0);
  const fl = [];
  do { s.tick(); fl.push(s.camFx.flashRadius); } while (s.wait !== null);
  assert.deepEqual(fl, [56, 52, 48, 44, 40, 40, 40], 'step -20/5 per frame, the 0-count frame snaps + re-clamps');
});

test('VM: only the fade terminal applies the reveal; circle-in spans count+1 frames; the tone terminal applies one more step', () => {
  __p2StrictSet(__p2StrictPol);
  try {
    const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
    const run = (op, operands) => {
      const ins = { opcode: op, operands: Uint8Array.from(operands), offset: 0 };
      s.wait = null;
      const r = s.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
      let frames = 0;
      if (r === 0) do { s.tick(); frames += 1; } while (s.wait !== null && frames < 400);
      return frames;
    };
    // corpus 43/F0: a fade-in (reveal latch 1), then 53[0] shows the map, then
    // the pinlight must NOT hide it again at its terminal.
    run(54, [1, 0, 5]);
    assert.equal(s.mapDelete.on, 1, 'fade-in terminal: [map+0x3b] := [map+0x50]');
    run(53, [0, 0, 0, 0, 0]);
    assert.equal(s.mapDelete.on, 0);
    run(60, [2]);
    assert.equal(s.mapDelete.on, 0, 'a shake terminal (@0x607e4 → effOff) leaves [map+0x3b] alone');
    assert.equal(run(50, [1, 5]), 12, 'circle-in: 10 increments, the 11th frame ends it, the 12th resumes');
    assert.equal(s.camFx.covered, 1);
    // corpus 142/F0: tone target 100 over 1 frame (step 100): the terminal
    // snaps to 100 then adds 100 → 200 (s8 -56 is not > 100: no cap).
    run(62, [1, 68, 87, 96, 0, 100, 11, 1]);
    assert.equal(s.camFx.tone.alpha, 200, '@0x60834 then @0x60854: the wrapped byte stands');
  } finally {
    __p2StrictSet(null);
  }
});

/* -------------------------------------------------- renderer and host */

test('planCameraFxOverlays: the zoom squeeze (phase 1), the zoom-out widening, then the latch before the tone', () => {
  const fx = { ...createRoP2CameraFx(), zoomX: 63, zoomY: 26, zoomRadius: 25 };
  const opts = { lcdW: 240, lcdH: 400, showBox: [0, 90, 240, 220], camera: { x: 0, y: 0, maxX: 40, maxY: 0 } };
  assert.deepEqual(planCameraFxOverlays({ ...fx, state: 11, phase: 0, count: 1 }, opts), [], 'lead-in: nothing');
  const squeeze = planCameraFxOverlays({ ...fx, state: 11, phase: 1, count: 3 }, opts);
  assert.deepEqual(squeeze.map((o) => [o.kind, o.mask]), [['zoom', { cx: 63, cy: 116, shape: 0, radius: 135 }]], '[+0x1c] + showX - camX, [+0x1e] + showY - camY');
  const widen = planCameraFxOverlays({ ...fx, state: 12, count: 2, camFx: undefined }, { ...opts, camera: { x: 20, y: 0 } });
  assert.deepEqual(widen[0].mask, { cx: 43, cy: 116, shape: 0, radius: 110 });
  const held = planCameraFxOverlays({ ...fx, state: 0, zoomHold: 1, tone: { on: 1, alpha: 50, color: 0, target: 50, tail: 0 } }, opts);
  assert.deepEqual(held.map((o) => o.kind), ['zoomHold', 'tone'], '@0x5f948 latch precedes the @0x5f954 tone');
  assert.equal(held[0].mask.radius, 60);
});

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage: (img, ...args) => ops.push(['drawImage', img?.__id ?? 'img', ...args]),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w) * Math.max(0, h) * 4) }),
    putImageData: () => ops.push(['putImageData']),
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  return { boot, ops };
}

test('real corpus scene 63: the scripted walk moves the VM cursor + camera, and renderRoom masks the flashlight around it', async () => {
  const { boot, ops } = await bootPack2();
  const s = boot.session;
  boot.enterScene(63);
  // Drive the entry until the op8 walk to (43,125) is under way.
  for (let n = 0; n < 3000 && !(s.cursorMoveWait && s.cursorBlock.x < 150); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.cursorMoveWait, true, 'parked on the Cursor_isCursorMoving arm');
  assert.deepEqual([s.cursorBlock.targetX, s.cursorBlock.targetY, s.cursorBlock.step], [43, 125, 6]);
  assert.equal(s.camFx.flashLight, 1);
  assert.equal(s.camFx.flashRadius, 40, 'op6[1,5] already narrowed it');
  ops.length = 0;
  const r = await boot.renderRoom();
  const cx = s.cursorBlock.x + r.showBox[0] - r.camera.x;
  const cy = s.cursorBlock.y + r.showBox[1] - r.camera.y;
  assert.equal(r.camera.x, s.camFx.camX, 'painted with the VM camera');
  assert.deepEqual([r.flashLight.cx, r.flashLight.cy, r.flashLight.radius, r.flashLight.mask], [cx, cy, 40, 'circle']);
  assert.ok(ops.some((o) => o[0] === 'fillRect' && o[1] === 0 && o[2] === 0 && o[3] === 240 && o[4] === cy - 40), 'the band above the light is black');
  // the walk ends where the guest ends it
  while (s.cursorMoveWait) s.tick(50);
  assert.deepEqual([s.cursorBlock.x, s.cursorBlock.y], [43, 125]);
});

test('host wiring: the world nav IS the VM camera/cursor; boot paints and publishes through the same words', () => {
  const bindAt = worldInputSrc.indexOf('function rop2BindNavToVmBlocks(c, nav, session) {');
  const bind = worldInputSrc.slice(bindAt, worldInputSrc.indexOf('\n}\n', bindAt));
  assert.match(bind, /get: \(\) => session\.getRoomCamera\(\)/, 'nav.camera reads [camera+0x14]/[+0x16]');
  assert.match(bind, /set: \(camera\) => \{ session\.setRoomCamera\(camera\.x, camera\.y\); \}/, 'a tap/key scroll lands in the VM block');
  assert.match(bind, /session\.getRoomCursor\(\)/, 'nav.cursor reads [cursor+0xa]/[+0xc]');
  assert.match(bind, /cursorRefreshRoP2\(/, 'a VM-moved cursor re-runs the checkMapEdge + checkObject tail');
  const resetAt = worldInputSrc.indexOf('function rop2ResetWorldNav(c) {');
  assert.match(worldInputSrc.slice(resetAt, resetAt + 3000), /rop2BindNavToVmBlocks\(c, nav, session\);/);
  assert.match(bootSrc, /const live = liveCameraBlock\(\);/, 'roomOrigin paints with the VM camera');
  assert.match(bootSrc, /session\.setRoomCamera\(camera\.x \| 0, camera\.y \| 0\)/, 'setRoomCamera writes the VM camera');
  assert.match(bootSrc, /paintMaskShape\(ctx, mask, lcdW, lcdH\)/, 'the flashlight mask');
});

/* ------------------------------------------ drawMap flashes (item 2 pins) */

test('native words + VM: op63 udada fills are the value the drawMap pass painted (@0x5f9c0 switch)', () => {
  assert.equal(word(0x5f9c8), 0x908ff102, 'addls pc,pc,r2,lsl #2 over v-1');
  assert.equal(word(0x5fac8), 0xe3a0c00e, 'v 1/2: mode 0xe');
  assert.equal(word(0x60050), 0x0016585f, 'v 1/2 colour');
  assert.equal(word(0x5fa98), 0xe3a0c001, 'v 4: mode 1');
  assert.equal(word(0x6004c), 0x00300e04, 'v 4 colour');
  assert.deepEqual([word(0x5f9ec), word(0x5f9f4), word(0x5fa08)], [0xe3a0cc4b, 0xe28cc055, 0xe3a0e002], 'v 5: colour 0x4b55, mode 2');
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  const ins = { opcode: 63, operands: Uint8Array.from([]), offset: 0 };
  s.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
  const drawn = [s.camFx.udadaDrawn];
  while (s.wait === 'udada') { s.tick(); drawn.push(s.camFx.udadaDrawn); }
  assert.deepEqual(drawn, [0, 1, 2, 3, 4, 5, 6, 6], 'the op frame paints 0, then one pass per frame to 6');
  const fills = [0, 1, 2, 3, 4, 5, 6].map((v) => planCameraFxOverlays({ ...createRoP2CameraFx(), udadaDrawn: v }, { lcdW: 240, lcdH: 400 })
    .filter((o) => o.kind === 'udada').map((o) => [o.mode, o.color, o.box]));
  assert.deepEqual(fills, [[], [[0xe, 0x16585f, [0, 0, 240, 400]]], [[0xe, 0x16585f, [0, 0, 240, 400]]], [], [[1, 0x300e04, [0, 0, 240, 400]]], [[2, 0x004b55, [0, 0, 240, 400]]], []]);
});

test('pinlight: planPinLight reproduces the emulated state-20 arm call list for every progress (84x320 i/IMG_PL)', () => {
  const [iw, ih] = FIXTURE.pinlight.image;
  const [W, H] = FIXTURE.pinlight.lcd;
  for (const [progress, calls] of FIXTURE.pinlight.calls) {
    const op = planPinLight(progress, { lcdW: W, lcdH: H, pinLight: { width: iw, height: ih } });
    const mine = (op?.steps ?? []).map((st) => {
      if (st.prim === 'GM_DrawEffect') return ['GM_DrawEffect', st.x, st.y, st.blit.flip, 0, 100, 100, 3, 255, 5, st.anchor];
      if (st.prim === 'DM_FillRectAlphaRGB') return [st.prim, ...st.alphaFill, st.pct, st.color];
      if (st.prim === 'DM_FillRectRGB') return [st.prim, ...st.fill, st.color];
      return [st.prim, ...st.fill, st.mode, st.color];
    });
    const native = calls.filter((c) => c[0] !== 'Map_freePinLight');
    assert.deepEqual(mine, native, `progress ${progress}`);
  }
  assert.equal(word(0x5d3d4), 0xe5c31027, 'Map_setPinLight: [+0x27] := 0x42 (@0x5d3d0 mov r1,#0x42)');
  assert.equal(P2STR(0x86318), 'i/IMG_PL', 'Map_loadPinLight GM_LoadImage name');
});

test('VM + boot: op58 walks [+0x29] 1..66 (terminal on the 67th frame) and renderRoom paints the pinlight', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  for (let n = 0; n < 3000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 58, operands: Uint8Array.from([]), offset: 0 }, { opcode: 71, operands: Uint8Array.from([7, 0, 1]), offset: 0 }] }];
  s.pump();
  assert.deepEqual([s.camFx.state, s.camFx.count, s.camFx.progress, s.wait], [20, 0x42, 0, 'screenFx']);
  const r0 = await boot.renderRoom();
  assert.deepEqual(r0.camFx.overlays, ['pinlight'], 'the op frame paints progress 0 (black)');
  const progress = [];
  let painted = null;
  while (s.wait === 'screenFx') {
    s.tick(50);
    progress.push(s.camFx.state === 20 ? s.camFx.progress : -1);
    if (s.camFx.progress === 10 && !painted) painted = await boot.renderRoom();
  }
  assert.deepEqual(progress.slice(0, 3), [1, 2, 3]);
  assert.equal(progress.length, 68, '66 ramp frames, the [+0x27] == 0 terminal (still busy), then the resume frame');
  assert.deepEqual(progress.slice(-3), [66, -1, -1]);
  assert.ok(painted.camFx.overlays.includes('pinlight'));
});
});

// --- tests/rop2-parity-dialogue-text.test.js ---
await __suiteDescribe("rop2-parity-dialogue-text", async () => {
/** Pack-2 (RoP2) dialogue-text native parity — the EventMgr textbox machine,
 * the HF drawer and the drawTextFrame chrome, pinned to the guest:
 *   .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *
 * Findings fixed (each cited to its instructions):
 *   D1 DSC sheet / name tag / SKIP chrome / ▼ hang on the drawText FLAG
 *      (mode <= 1, @0x3cc58-0x3cc60), not on +0xbe: `bne @0x3c85c` tests the
 *      flags of `cmp r2,#0 @0x3c848` (the `ldrb [+0xbe] @0x3c858` between them
 *      sets none). +0xbe only fades them in and decays on EVERY drawTextFrame
 *      call (@0x3c9b8-0x3c9c0).
 *   D2 typing takes TWO printable glyphs per frame (HF_GetNextLen: the second
 *      glyph returns, `cmp sl,#1 @0x526b0/@0x526c4`), option row 6 (단어)
 *      selects HF_GetNextWord (`ldrb [_iOptionSel,#6] @0x3d180`).
 *   D3 the pause char 0x60 stops the draw (`cmp r0,#0x60 @0x554a4` →
 *      EventMgr_PauseText(1)) and freezes typing until an OK releases it
 *      (@0x3d228 → PauseText(0)); 1933 corpus strings carry it.
 *   D4 op37/41/42 boxes with a dwell byte != 1 ignore OK (+0x78 > 0,
 *      `ble @0x3d214`) and close themselves dwell frames after the whole
 *      string is typed (`subge @0x3de9c`).
 *   D5 per-mode frame Y / anchor (EventMgr_drawText jump table, modes 1, 3,
 *      5..8 were all painted at the mode-0 origin).
 *   D6 an overflowing space is dropped, never the next line's first glyph.
 *   D7 name tag: side from face slot A / setPrintPDir (not id > 99); ids
 *      > 100 draw t/T_GM[33] "? ? ?" (`mov r1,#0x21 @0x3b7c8`).
 *   D8 +0xbe = 2 only when a face enters an EMPTY slot A (@0x3e1f0/0x3e1f8).
 *   D9 faces: left-side slots draw action+11 (`addeq r2,r2,#0xb @0x3ce10`).
 * The golden vectors (fixtures/rop2-parity-dialogue-text/native-vectors.json)
 * were produced by emulating the guest routines themselves (unicorn).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const VECTORS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-dialogue-text', 'native-vectors.json'), 'utf8'));
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'sprites.json'));
const inputRouterSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'input-router.js'), 'utf8');

// .text/.rodata are identity-mapped in this ELF (sh_addr == sh_offset).
const word = (addr) => BIN.readUInt32LE(addr);

/** CP949 byte offset of a code-unit index (wide chars are two bytes). */
function byteOf(text, i) {
  let n = 0;
  for (let k = 0; k < Math.min(i, text.length); k += 1) n += text.charCodeAt(k) > 0x7f ? 2 : 1;
  return n + Math.max(0, i - text.length);
}

test('guest words behind the fixes (D1..D9)', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x3c848, 0xe3520000, 'cmp r2,#0 — the drawTextFrame FLAG test'],
    [0x3c858, 0xe5da30be, 'ldrb r3,[sl,#0xbe] — sets no flags'],
    [0x3c85c, 0x1a00005a, 'bne 0x3c9cc — branches on the FLAG'],
    [0x3c9bc, 0xc2422001, 'subgt r2,r2,#1 — +0xbe decays every call'],
    [0x3c9c0, 0xc5c320be, 'strbgt r2,[r3,#0xbe]'],
    [0x3cc58, 0xe3520001, 'cmp r2,#1 — flag = (mode <= 1)'],
    [0x3cc60, 0xd3a02001, 'movle r2,#1'],
    [0x526b0, 0xe35a0001, 'HF_GetNextLen: cmp sl,#1 (ASCII 2nd glyph)'],
    [0x526c4, 0xe35a0001, 'HF_GetNextLen: cmp sl,#1 (wide 2nd glyph)'],
    [0x526d8, 0xe2640002, 'rsb r0,r4,#2 — returns past the 2nd wide glyph'],
    [0x3d180, 0xe5d33006, 'ldrb r3,[_iOptionSel,#6] — word mode'],
    [0x3d1bc, 0xe3520029, 'cmp #0x29 — op41 lands the page'],
    [0x554a4, 0xe3500060, 'cmp r0,#0x60 — the pause char in the drawer'],
    [0x3d20c, 0xe5942078, 'ldr r2,[r4,#0x78] — the dwell lock'],
    [0x3d214, 0xda000000, 'ble — keys pass only while +0x78 <= 0'],
    [0x3d228, 0xe3530001, 'cmp pause state,#1 — OK releases a pause'],
    [0x3de9c, 0xa2433001, 'subge r3,r3,#1 — dwell counts once typed'],
    [0x3b760, 0xe3530064, 'cmp name,#0x64'],
    [0x3b7c8, 0xe3a01021, 'mov r1,#0x21 — t/T_GM[33]'],
    [0x3b7cc, 0xe3a00001, 'mov r0,#1 — bank 1 = t/T_GM'],
    [0x3b690, 0xe2539000, 'subs sb,r3,#0 — side byte 0 = right arm'],
    [0x3e1f0, 0xe3a03002, 'mov r3,#2 — empty-slot-A arm'],
    [0x3e1f8, 0xe5c530be, 'strb r3,[r5,#0xbe] — the only +0xbe := 2'],
    [0x3ce10, 0x0282200b, 'addeq r2,r2,#0xb — left faces draw action+11'],
    [0x3c608, 0xe2422028, 'op37/41 wrap lcdW-0x28'],
    [0x3c660, 0xe04727c2, 'default wrap lcdW-2*10'],
    [0x3c678, 0xe2422032, 'mode-4 wrap lcdW-0x32'],
    [0x3e4cc, 0xe3a02005, 'op37/41 +0xa8 = 5'],
    [0x3e58c, 0xe3a03003, 'op42 +0xa8 = 3'],
    [0x3e468, 0xe3a03002, 'op44 +0xa8 = 2'],
    [0x39efc, 0xe3520004, 'DnArrow blink: lit while MainFrame%10 <= 4'],
    [0x3caec, 0xe2400011, 'mode-4 ▼ at lcdW-0x11'],
    [0x3fdf4, 0xebfff363, 'EventMgr_Render: drawText …'],
    [0x3fc04, 0xebfff73c, '… then drawSelect (the select body box sits under the bars)'],
    [0x3c710, 0xebffffa3, 'setSelect → setTextBox(op[1], 0): the select body box'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VECTORS.source.sha256, 'golden vectors come from this very guest');
});

test('D2/D3: HF_GetNextLen / HF_GetNextWord / HF_GetLineCount equal the emulated guest on the vectors', () => {
  for (const c of VECTORS.cases) {
    const t = c.text;
    const byteLen = byteOf(t, t.length);
    const seq = [];
    for (let cur = 0, g = 0; g < 400; g += 1) {
      const v = rop2NextLen(t, 0, cur);
      seq.push(v);
      if (v >= byteLen || v === cur) break;
      cur = v;
    }
    assert.deepEqual(seq, c.nextLen, `${c.label}: nextLen`);
    const words = [];
    for (let cur = 0, g = 0; g < 400; g += 1) {
      const v = rop2NextWord(t, 0, cur);
      words.push(v);
      if (v >= byteLen || v === cur) break;
      cur = v;
    }
    assert.deepEqual(words, c.nextWord, `${c.label}: nextWord`);
    for (const [w, n] of Object.entries(c.lineCount)) assert.equal(rop2NativeLineCount(t, Number(w)), n, `${c.label}: lineCount@${w}`);
  }
});

test('D3/D6: the HF_DrawTextAnchorH2 walk (anchors 0/1/2, pause stop) equals the emulated drawer', () => {
  for (const c of VECTORS.cases) {
    const byteLen = byteOf(c.text, c.text.length);
    for (const d of c.draw) {
      const walk = rop2DrawWalk(c.text, {
        start: 0, end: byteLen, width: d.width, anchor: d.anchor, x: d.x, y: 50, pauseSkip: d.pauseSkip,
      });
      assert.deepEqual(walk.glyphs.map((g) => [g.x, g.y, g.rawIndex]), d.glyphs, `${c.label}: anchor ${d.anchor} skip ${d.pauseSkip}`);
      assert.equal(walk.pauseHit, d.paused, `${c.label}: pause stop (anchor ${d.anchor})`);
    }
  }
});

test('D2/D3/D4: the textbox machine replays the emulated tickMovie/keyPressedInTextBox traces frame by frame', () => {
  for (const c of VECTORS.cases) {
    const m = c.machine;
    const tb = rop2OpenTextBox({ raw: c.text, op: m.op, width: m.width, maxLines: m.maxLines, dwell: m.dwell });
    const trace = [];
    for (let f = 0; f < m.frames; f += 1) {
      let closed = rop2TextBoxTick(tb, { wordMode: m.word }).close;
      let keyVerdict = null;
      if (!closed && m.keys.includes(f)) {
        keyVerdict = rop2TextBoxKey(tb, { wordMode: m.word });
        closed = keyVerdict === 'close';
        // S01-V03: EventMgr_keyPressedInTextBox @0x3d1f8 never arms _iPauseState = 1;
        // only HF_DrawTextAnchorH2 @0x55de4 -> EventMgr_PauseText(1) @0x3981c does.
        if (keyVerdict && keyVerdict !== 'ignored') assert.notEqual(tb.pauseState, 1);
      }
      if (closed) { trace.push([f, 'closed']); break; }
      // The recorded fixture ran HF_DrawTextAnchorH2 after keyPressedInTextBox on key frames.
      const drawnPauseState = keyVerdict && rop2DrawWalk(tb.raw, {
        start: tb.pageStart, end: tb.pageStart + tb.cursor, width: tb.width, pauseSkip: tb.pauseSkip,
      }).pauseHit ? 1 : tb.pauseState;
      trace.push([f, tb.pageStart, tb.cursor, tb.pageLen, drawnPauseState, tb.pauseSkip, tb.dwell]);
    }
    assert.deepEqual(trace, m.trace, `${c.label}: op${m.op} dwell ${m.dwell} word ${m.word}`);
  }
});

test('D6: an overflowing space is dropped at the break (layoutRoP2Text agrees with the span counter)', () => {
  // 19 wide glyphs fill 209px of a 220 box; the space would need pen+5 = 214
  // (fits), the 20th glyph pen+10 = 225 does not — so craft the overflow on
  // the SPACE: 20 glyphs = 220px, then ' ' needs 225 > 220.
  const text = '가나다라마바사아자차카타파하가나다라마바 사아자';
  const laid = layoutRoP2Text(text, { width: 220, maxLines: 9 });
  const line2 = laid.pages[0].lines[1];
  assert.equal(line2.items[0].char, '사', 'the new line starts on the glyph after the dropped space');
  assert.equal(line2.items[0].x, 0);
  const walk = rop2DrawWalk(text, { width: 220, pauseSkip: Infinity });
  assert.deepEqual(walk.glyphs.filter((g) => g.line === 1).map((g) => g.char).join(''), '사아자');
});

test('D5: drawText frame Y / drawTextFrame anchor per mode on a 240x400 LCD', () => {
  const box = (mode, raw = '가나다;라마', extra = {}) => {
    const tb = rop2OpenTextBox({ raw, op: extra.op ?? null, mode, width: 220, maxLines: 3 });
    rop2TextBoxTick(tb);
    tb.cursor = tb.pageLen;
    return rop2TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 });
  };
  const at = (p) => [p.flag, p.frameY, p.text.x, p.text.y, p.text.anchor];
  assert.deepEqual(at(box(0)), [true, 326, 10, 335, 0], 'mode 0: H-74 (@0x3cc80), left at 10');
  assert.deepEqual(at(box(1)), [true, 2, 10, 11, 0], 'mode 1 (op45): y 2 (@0x3cca0) — a full-screen sheet');
  // mode 2: n = HF_GetLineCount@(lcdW-14) = 2 → CY - ((32-5)>>1) = 187
  assert.deepEqual(at(box(2)), [false, 187, 120, 196, 1], 'mode 2 (op37/41): centred on CX');
  assert.deepEqual(at(box(3)), [false, 326, 230, 335, 2], 'mode 3: right at lcdW-10');
  const m4 = box(4);
  assert.deepEqual(at(m4), [false, 152, 120, 165, 1], 'mode 4 (op44): CY-48, text +4');
  assert.deepEqual(m4.popup, { x: 0, y: 152, w: 240, h: 50, style: 1, alphaPct: 60 });
  assert.deepEqual(m4.marker, { kind: 'arrow', x: 223, y: 185 }, 'mode-4 ▼ at (lcdW-17, textY+20) (@0x3cad8-0x3caf8)');
  assert.deepEqual(at(box(5)), [false, 273, 10, 282, 0], 'mode 5 (op42 +0): showY+showH-77, left');
  assert.deepEqual(at(box(6)), [false, 273, 120, 282, 1], 'mode 6 (op42 +1): centred');
  assert.deepEqual(at(box(7)), [false, 273, 230, 282, 2], 'mode 7 (op42 +2): right');
  // mode 8: showY+showH-19-16*(+0x94): one line → 315
  assert.deepEqual(at(box(8, '{엔딩1& [위험한 선구안]')), [false, 315, 230, 324, 2], 'mode 8 (op42 +3): right, above the view bottom');
  assert.deepEqual(box(0).marker, { kind: 'arrow', x: 226, y: 385 }, 'flag box fully typed: ▼ at (lcdW-14, lcdH-15)');
});

test('D3: a pause stops the draw, freezes typing, shows drawContinue, and one OK releases it', () => {
  const tb = rop2OpenTextBox({ raw: '가나다.` 라마바', op: 39, mode: 0, width: 220, maxLines: 3 });
  let step;
  for (let f = 0; f < 10; f += 1) step = rop2TextBoxTick(tb);
  assert.equal(step.paused, true, 'the typed range crossed the pause: PauseText(1)');
  const frozen = tb.cursor;
  rop2TextBoxTick(tb);
  assert.equal(tb.cursor, frozen, 'tickTextBox does not step while the pause state is 1 (@0x3dcc0)');
  const plan = rop2TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 });
  assert.equal(plan.glyphs.map((g) => g.char).join(''), '가나다.', 'nothing past the pause is drawn');
  assert.equal(plan.marker?.kind, frozen < tb.pageLen ? 'continue' : 'arrow');
  assert.equal(rop2TextBoxKey(tb), 'unpause', 'the OK is swallowed by the pause');
  for (let f = 0; f < 10; f += 1) rop2TextBoxTick(tb);
  assert.equal(rop2TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 }).glyphs.map((g) => g.char).join(''), '가나다. 라마바', 'the pen>0 space is a (blank) HF cell');
  assert.equal(rop2TextBoxKey(tb), 'close');
});

test('D4: an op41 dwell box ignores OK and closes itself dwell frames after it is typed', () => {
  const tb = rop2OpenTextBox({ raw: '환풍구 나사를 풀 방법은?', op: 41, mode: 2, width: 200, maxLines: 5, dwell: 3 });
  assert.equal(tb.autoClose, true);
  assert.equal(rop2TextBoxTick(tb).close, false, 'op41 types the whole page at once (@0x3d1bc) — dwell 3 → 2');
  assert.equal(rop2TextBoxKey(tb), 'ignored', 'the OK is dropped while +0x78 > 0');
  assert.equal(rop2TextBoxTick(tb).close, false, 'dwell 2 → 1');
  assert.equal(rop2TextBoxTick(tb).close, true, 'dwell 1 → 0 closes via initTextBox (@0x3deac)');
  const keyBox = rop2OpenTextBox({ raw: '가', op: 37, mode: 2, width: 200, maxLines: 5, dwell: 1 });
  assert.equal(keyBox.autoClose, false, 'dwell byte 1 = an OK box (+0x74 = 1, +0x78 = 0)');
});

test('page walk: a trailing escape-only span is a page of its own (the guest advances +0x80 until +0x84)', () => {
  assert.equal(rop2TextBoxPageCount('가;나;다;&', 220, 3), 2);
  assert.equal(rop2TextBoxPageCount('가;나;다;', 220, 3), 1);
});

test('D7/D8: face slots, the print-direction side and the +0xbe fade arm (setTextBoxWithFace @0x3e0a8)', () => {
  const vm = { faceSlots: [null, null], textDsc: 0, printPDir: { last: -1, side: -1 } };
  const put = (face, name, motion) => RoP2GameSession.prototype.setTextBoxWithFace.call(vm, face, name, motion);
  let a = put(2, 102, 5);
  assert.deepEqual([a.face, a.side, a.slide, vm.textDsc], [2, 0, 2, 2], 'empty slot A: right side, slide 2, +0xbe = 2');
  vm.textDsc = 0;
  a = put(2, 102, 7);
  assert.deepEqual([a.face, a.motion, vm.textDsc, vm.faceSlots[1]], [2, 7, 0, null], 'same face: motion only, no fade');
  a = put(3, 3, 1);
  assert.deepEqual([a.face, a.side, vm.faceSlots[1].face, vm.faceSlots[1].flag, vm.textDsc], [3, 1, 2, 1, 0], 'second face: LEFT, old face to B');
  a = put(2, 102, 5);
  assert.deepEqual([a.face, a.side, a.flag, vm.faceSlots[1].face], [2, 0, 2, 3], 'face == B: swap');
  a = put(4, 4, 1);
  assert.deepEqual([a.face, a.side, vm.faceSlots[1].face], [4, 1, 2], 'third face: opposite side of the evicted-to-B speaker');
  const pdir = (d) => RoP2GameSession.prototype.setPrintPDir.call(vm, d).side;
  assert.deepEqual([pdir(5), pdir(5), pdir(7), pdir(5)], [1, 1, 0, 1], 'op38/43 tag: left first, toggles on a speaker change (@0x394b0)');
});

test('D9: the per-frame face draw — talking/idle motion, left action +11, slide out of slot B', () => {
  const vm = { faceSlots: [null, null], textDsc: 0 };
  const frame = (o) => RoP2GameSession.prototype.faceFrame.call(vm, o);
  RoP2GameSession.prototype.setTextBoxWithFace.call(vm, 2, 102, 5);
  let d = frame({ speaking: true, frameOdd: false });
  assert.deepEqual(d.map((x) => [x.slot, x.action, x.dx, x.dy, x.overlay]), [['A', 5, 10, 6, 0]], 'first face slides in from the right under the action-0 overlay');
  frame({ speaking: true, frameOdd: false });
  d = frame({ speaking: true, frameOdd: false });
  assert.deepEqual([d[0].dx, d[0].overlay], [0, null], 'odd (talking) motion steps the slide every frame; at rest the overlay stops');
  RoP2GameSession.prototype.setTextBoxWithFace.call(vm, 3, 3, 1);
  d = frame({ speaking: true, frameOdd: false });
  assert.deepEqual(d.map((x) => [x.slot, x.face, x.action, x.dx, x.dy, x.overlay]), [
    ['A', 3, 1 + 11, -10, 6, 11], // left, sliding in with the action-11 overlay
    ['B', 2, 6 + 0, 0, 0, 0], // B: motion 5 rounded up to 6, right, the action-0 overlay
  ]);
  d = frame({ speaking: false, frameOdd: true });
  assert.equal(d[0].action, 2 + 11, 'idle: an odd motion becomes motion+1 (@0x3d0f8)');
  d = frame({ speaking: false, frameOdd: true });
  assert.equal(d[1].dx, 5, 'slot B slides outward on odd frames (@0x3d03c-0x3d048)');
});

/* ------------------------------------------------------ boot integration */

function makeBootRenderer() {
  const base = new URL('../public/assets2/', __TESTS_URL);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {}, roundRect() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(image, x, y) { ops.push(['drawImage', image?.__id ?? '', x, y]); },
    fillText() {},
    // a white LCD read-back, so the 565 alpha lerps (prim565) are measurable
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) }; },
    putImageData(d, x, y) { ops.push(['putImageData', x, y, d.width, d.height, [d.data[0], d.data[1], d.data[2]], d]); },
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson, ops };
}

test('D1: a mode-0 box paints the DSC sheet at +0xbe = 0 (60%), the chrome after it, and decays +0xbe once per EventMgr_Render frame', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson, ops } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  assert.equal(s.wait, 'dialogue');
  // a plain op43 narration box (mode 0, no name byte) with the fade at rest
  boot.resetDialogueBox();
  s.dialogue = { ...s.dialogue, opcode: 43, mode: 0, nameId: null, nameLeft: false, face: null, scroll: null };
  s.textDsc = 0;
  await boot.renderRoom();
  ops.length = 0;
  const painted = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(painted.flag, true);
  // EventMgr_drawDscBox's body is DM_FillRectAlphaRGB(0, y+3, W, H-y,
  // (60 - 0)%, 0x080808): a 565 read-modify-write (src/render/rop2/prim565.js,
  // tests/rop2-parity-primitives.test.js) clipped to the LCD — rows 329..399 —
  // lerping 0x080808 over the white read-back with a = 60*255/100 = 153.
  const a = Math.trunc((60 * 255) / 100); const inv = 255 - a;
  const r5 = (inv * 0xf8 + a * 8) >> 11; const g6 = (inv * 0xfc + a * 8) >> 10;
  const ink = [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (r5 << 3) | (r5 >> 2)];
  const sheet = ops.find((o) => o[0] === 'putImageData' && o[1] === 0 && o[2] === 326 && o[3] === 240 && o[4] === 400 - 326);
  assert.ok(sheet, 'the 0x080808 sheet body is painted with +0xbe = 0 (from H-74+3 to the LCD bottom)');
  const bodyIdx = (3 * 240 + 1) * 4;
  assert.deepEqual(
    [sheet[6].data[bodyIdx], sheet[6].data[bodyIdx + 1], sheet[6].data[bodyIdx + 2]],
    ink,
    'at (60 - 0)% alpha over the read-back',
  );
  const skip = ops.findIndex((o) => o[0] === 'drawImage' && o[2] === 211 && o[3] === 392);
  assert.ok(skip > ops.indexOf(sheet), 'the SKIP label (child 16 at lcdW-29, lcdH-8) is drawn AFTER the sheet (@0x3c9e4 → @0x3ca88)');
  s.textDsc = 2;
  assert.equal(boot.paintDialogue(s.dialogue.rawText).dsc, 2);
  assert.equal(s.textDsc, 2, 'extra repaints outside EventMgr_Render do not consume +0xbe');
  assert.equal(boot.tickDialogueReveal(), true, 'EventMgr_Render frame 0 steps +0xbe 2 -> 1 (@0x3c9ac-0x3c9c0)');
  assert.equal(s.textDsc, 1);
  assert.equal(boot.paintDialogue(s.dialogue.rawText).dsc, 2, 'frame 0 draws the pre-decrement +0xbe = 2 across repeated repaints');
  assert.equal(boot.paintDialogue(s.dialogue.rawText).dsc, 2);
  assert.equal(boot.tickDialogueReveal(), true, 'EventMgr_Render frame 1 steps +0xbe 1 -> 0');
  assert.equal(s.textDsc, 0);
  assert.equal(boot.paintDialogue(s.dialogue.rawText).dsc, 1);
});

test('D4 wiring: a dwell box that runs out resumes the VM from the pump tick', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  assert.equal(s.wait, 'dialogue');
  let resumed = 0;
  s.advanceDialogue = () => { resumed += 1; s.wait = null; };
  boot.resetDialogueBox();
  s.dialogue = { ...s.dialogue, rawText: '가나', opcode: 41, mode: 2, scroll: { dwell: 2, auto: 0 } };
  boot.tickDialogueReveal(); // the box is armed on the frame it is first seen
  assert.equal(boot.completeDialogueReveal(), 'reveal', 'the OK is swallowed (dwell lock)');
  assert.equal(boot.dialogueRevealState().lastKey, 'ignored');
  boot.tickDialogueReveal(); // typed at once (op41), dwell 2 → 1
  assert.equal(resumed, 0);
  boot.tickDialogueReveal(); // dwell 1 → 0: initTextBox
  assert.equal(resumed, 1, 'tickMovie @0x3deac closes the box and the script resumes');
});

test('D10: the event OK arms — OK on a talk box types/turns it, OK off one cuts a running op10 delay (tap and key alike)', (t) => {
  // EventMgr_KeyPressed @0x3d29c: skip byte set → return (@0x3d2bc); OK on a
  // talk state tail-calls keyPressedInTextBox (@0x3d3e0/@0x3d46c); otherwise,
  // with no NtPopup, `ldr r3,[em,#4]; cmp #0; ble ret; … str r3(=0),[em,#4]`
  // (@0x3d3f8-0x3d410) zeroes the running delay. EventMgr_checkTouchPoint
  // posts the same OK (-5, @0x39b74) for a tap off the softkeys.
  if (BIN) {
    const pins = [
      [0x3d2bc, 0x1a000002, 'bne ret — keys ignored while skipping'],
      [0x3d3e0, 0xebfff062, 'bl EventMgr_isTalkState'],
      [0x3d46c, 0xeaffff61, 'b EventMgr_keyPressedInTextBox'],
      [0x3d3f8, 0xe5963004, 'ldr r3,[em,#4] — the op10 delay counter'],
      [0x3d400, 0xdaffffb1, 'ble ret — no running delay'],
      [0x3d410, 0xe5863004, 'str r3(=0),[em,#4] — the delay is cut'],
    ];
    for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
  } else {
    t.diagnostic('guest ELF not present — word pins skipped');
  }
  // the tap arm (OK outside the softkey zones)
  assert.match(inputRouterSrc, /if \(snap\.wait === 'delay'\) \{[\s\S]{0,400}?session\.cutDelay\(\);\s*\n\s*return 'cut-delay';/,
    'a tap during an op10 delay cuts it (was consume-fade)');
  // the keyboard arms (the second pack-2 keydown listener)
  assert.match(inputRouterSrc, /if \(mapped === 'OK' && snap\.skipping !== true && snap\.wait === 'dialogue'\) \{[\s\S]{0,300}?c\.rop2AdvanceDialogueTap\(\)/,
    'keyboard OK reaches the talk box (was dropped: verdict null)');
  assert.match(inputRouterSrc, /if \(mapped !== 'OK' \|\| snap\.skipping === true \|\| snap\.wait !== 'delay'\) return null;\s*\n\s*c\.rop2\.session\.cutDelay\(\);/,
    'keyboard OK cuts a running delay');
  // the dialogue close drains one-frame yields only: an op10 delay after a
  // line runs its [em+4] frames on the pump (tickMovie case 10 @0x3df9c)
  const close = inputRouterSrc.slice(inputRouterSrc.indexOf('function rop2AdvanceDialogueTap(c)'), inputRouterSrc.indexOf('async function rop2RepaintNow(c'));
  assert.ok(close.length > 0);
  assert.doesNotMatch(close, /session\.wait === 'delay'\)\s*&&\s*yieldFrames/, 'the close never burns delay frames synchronously');
  // [S01-01] EventMgr_keyPressedInTextBox @0x3d1f8 clears textbox only; synchronous yield loop removed
  assert.doesNotMatch(close, /while \(session\.wait === 'yield'/, 'the close never burns yield frames synchronously');
  assert.match(close, /requestDialogueAdvance/, 'manual dialog tap requests deferred dialogue advance');
  // the VM half: cutDelay zeroes a delay and is inert elsewhere / under skip
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  const op = (opcode, operands) => ({ opcode, operands: Uint8Array.from(operands), offset: 0 });
  s.funcQueue = [{ id: 0, pc: 0, instructions: [op(10, [30])] }];
  s.pump();
  assert.equal(s.wait, 'delay');
  s.cutDelay();
  assert.equal(s.delayTicks, 0, '[em+4] := 0');
});

test('P2-DLG-02: op42/mode-7 boxes sit on the map show rect, not the DP rect', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async (t) => {
  // EventMgr_drawText modes 5..7: y0 = Map_getShowY + Map_getShowH - 77
  // (@0x3cd70/@0x3cd80/@0x3cd88/@0x3cd8c); right-anchored modes 3/7/8 take
  // X = (lcdW > showW ? showX + showW : lcdW) - 10 (@0x3c8dc/@0x3c8e0/@0x3cb48,
  // margin 10 @0x61264). The Map getters read the per-map Map_initVar rect
  // (Map+8/+a/+c/+e), never the DP box.
  if (BIN) {
    const pins = [
      [0x3cd70, 0xeb0080a6, 'bl Map_getShowY (modes 5-7 Y)'],
      [0x3cd80, 0xeb0080b4, 'bl Map_getShowH'],
      [0x3cd88, 0xe0866820, 'add r6,r6,r0,lsr #16 (showY+showH)'],
      [0x3cd8c, 0xe246604d, 'sub r6,r6,#0x4d (77)'],
      [0x3cbe8, 0xeb008108, 'bl Map_getShowY (mode-8 Y)'],
      [0x3cbf8, 0xeb008116, 'bl Map_getShowH (mode-8)'],
      [0x3c8dc, 0xe1d8a4bc, 'ldrh sl,[r8,#0x4c] (live lcdW)'],
      [0x3c8e0, 0xeb0081d3, 'bl Map_getShowW (right-X compare)'],
      [0x3cb48, 0xeb008127, 'bl Map_getShowX (show-rect right edge)'],
      [0x61264, 0xe3a0000a, 'mov r0,#10 (DscBox X margin)'],
    ];
    for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
  } else {
    t.diagnostic('guest ELF not present — word pins skipped');
  }
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  assert.equal(s.wait, 'dialogue');
  // A live op42 mode-7 box (s8(op0)+5 with op0=2): right-anchored, frame on
  // the show rect. The corpus scene-102 example is op42[2,1,60].
  boot.resetDialogueBox();
  s.dialogue = { ...s.dialogue, opcode: 42, mode: 7, rawText: '가나다라마', scroll: { dwell: 1, auto: 1 } };
  await boot.renderRoom();
  const lcdW = renderer.ctx.canvas.width;
  const lcdH = renderer.ctx.canvas.height;
  const painted = boot.paintDialogue(s.dialogue.rawText);
  const scene = boot.pack2.scenario.byScene.get(s.mapId);
  assert.ok(scene, 'the live scene resolves');
  const dims = boot.pack2.imageDimensions.get(rop2SceneBackdropId(scene));
  assert.ok(dims, 'the live room background size is staged');
  const dp = rop2DpRect(lcdW, lcdH);
  const view = rop2MapViewRect(dims.w, dims.h, dp);
  const show = { x: view.showX, y: view.showY, w: view.showW, h: view.showH };
  const expY = show.y + show.h - 77 + 9;
  const expX = (lcdW > show.w ? show.x + show.w : lcdW) - 10;
  assert.equal(painted.origin.y, expY, `mode-7 text Y follows showY+showH-77+9 (${show.y}+${show.h}-77+9), not the DP rect (${dp.y + dp.h - 77 + 9})`);
  assert.equal(painted.origin.x, expX, 'mode-7 right X follows the show-rect right edge');
  assert.equal(painted.origin.align, 'right');
});

test('P2-DLG-03: a paused faceless flag box owes a repaint every frame (the continue marker blinks)', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async (t) => {
  // EventMgr_drawTextFrame compares the pause state with 1 (@0x3ca54-0x3ca58)
  // and calls EventMgr_drawContinue (@0x3ca80); inside, `cmp r3,#4` (@0x39e64)
  // with the lit arm for <=4 (@0x39e68) blinks five frames on / five off
  // while paused. Op43 sets mode 0 (@0x3e5e8), a flag box.
  if (BIN) {
    const pins = [
      [0x3ca58, 0xe3530001, 'cmp pause state,#1'],
      [0x3ca80, 0xebfff4e8, 'bl EventMgr_drawContinue'],
      [0x39e64, 0xe3530004, 'cmp r3,#4 (blink: lit while %10 <= 4)'],
      [0x39e68, 0xda000009, 'ble lit arm'],
      [0x3e5e8, 0xe3a01000, 'mov r1,#0 (op43 mode 0)'],
    ];
    for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
  } else {
    t.diagnostic('guest ELF not present — word pins skipped');
  }
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  assert.equal(s.wait, 'dialogue');
  // A faceless mode-0 op43 box with a backtick pause mid-page (text ID 3 on
  // the scene-39 -> 44 route carries one): type to the pause, then the typing
  // freezes with cursor below the page length and no op39 faces to step.
  boot.resetDialogueBox();
  s.dialogue = { ...s.dialogue, opcode: 43, mode: 0, rawText: '가나다라마바사`아자차카타파하', face: null, nameId: null, nameLeft: false, scroll: null };
  boot.tickDialogueReveal(); // arm the box on its first-seen frame
  for (let f = 0; f < 12 && boot.dialogueRevealState().pauseState !== 1; f += 1) {
    s.gameFrameCount = (s.gameFrameCount + 1) | 0;
    boot.tickDialogueReveal();
  }
  const st = boot.dialogueRevealState();
  assert.equal(st.pauseState, 1, 'the typed range crossed the pause: PauseText(1)');
  assert.ok(st.typed < st.pageLen, 'paused mid-page: the cursor sits below the page length');
  assert.equal(s.dialogue.face, null, 'faceless: no op39 face steps to force a repaint');
  // With typing frozen and no faces, the ONLY pixel change is the 5-on/5-off
  // continue marker — yet the host must repaint every frame or it sits frozen
  // in a static room. Before the fix this returned false.
  const lit = [];
  for (let f = 0; f < 20; f += 1) {
    s.gameFrameCount = (s.gameFrameCount + 1) | 0;
    assert.equal(boot.tickDialogueReveal(), true, `paused frame ${f}: a repaint is owed for the blinking marker`);
    lit.push((s.gameFrameCount % 10) <= 4);
  }
  assert.ok(lit.includes(true) && lit.includes(false), 'the blink phase actually toggles across the hold');
});

test('P2-24 / ROP2-B26: internal game-over 15 (엔딩16) keeps its orange number and paints [농락] black only when patched', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  // F28: OP54 white delete, OP42 text 78 (mode 8), OP15 game-over 15. Each
  // case owns an explicit-policy boot (no process-wide policy is touched).
  async function bootEnding15(mode, overrides = null) {
    const events = [];
    const policy = createRoP2PatchPolicy({ mode, ...(overrides ? { overrides } : {}), onPatchFired: (e) => events.push(e) });
    const { renderer, fetchJson, ops } = makeBootRenderer();
    const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {}, policy });
    boot.enterScene(92);
    const s = boot.session;
    const paint = ({ dialogue, revealed = null, mapId = 92 }) => {
      boot.resetDialogueBox();
      s.dialogue = dialogue; s.wait = 'dialogue'; s.mapId = mapId;
      boot.tickDialogueReveal();
      if (revealed === null) {
        for (let i = 0; i < 60; i += 1) {
          const st = boot.dialogueRevealState();
          if (st.pageLen > 0 && st.complete) break;
          boot.tickDialogueReveal();
        }
        const st = boot.dialogueRevealState();
        assert.ok(st.pageLen > 0 && st.complete, 'the box typed to completion before the paint');
      }
      ops.length = 0;
      events.length = 0;
      const painted = boot.paintDialogue(dialogue.rawText, revealed === null ? {} : { revealed });
      const inks = ops.filter((o) => o[0] === 'fillRect' && o[2] >= painted.origin.y && o[2] < painted.origin.y + 16).map((o) => o[5]);
      return { painted, inks, b26: events.filter((e) => e.id === 'ROP2-B26'), state: boot.dialogueRevealState() };
    };
    return { boot, s, policy, paint };
  }
  const patchedCtx = await bootEnding15('patched');
  const s = patchedCtx.s;
  assert.equal(s.mapId, 92, 'the live scene is map 92 (room 37)');
  const scene92 = patchedCtx.boot.pack2.scenario.byScene.get(92);
  const chunk28 = scene92.functions.chunks.find((c) => c.id === 28);
  assert.ok(chunk28, 'scene 92 carries function chunk 28');
  const f28 = decodeRoP2FunctionBytes(hexToBytes(chunk28.hex), { mapId: 92, chunkId: 28 });
  const lastOp = (op) => f28.filter((i) => i.opcode === op).at(-1);
  assert.deepEqual([lastOp(54).offset, [...lastOp(54).operands]], [76, [1, 1, 5]], 'OP54 [1,1,5] @76: solid white map delete');
  assert.deepEqual([lastOp(42).offset, [...lastOp(42).operands]], [90, [3, 78, 50]], 'OP42 [3,78,50] @90: mode 8, textId 78, dwell 50');
  assert.deepEqual([lastOp(15).offset, [...lastOp(15).operands]], [96, [15]], 'OP15 [15] @96: game over 15');
  const raw = s.mapStringSafe(78);
  assert.equal(raw, '{엔딩16& [농락]', 'textId 78: orange number, white title');

  const ORANGE = rop2Css565('#d78330'); // CTT '{' ink after the 565 round trip
  const WHITE = '#ffffff';
  const BLACK = '#000000';
  const liveEnding15 = (over = {}) => ({
    rawText: raw, profileId: null, nameId: null, nameLeft: false, mode: 8, side: 'none',
    textId: 78, face: null, scroll: { dwell: 50, auto: 0 }, opcode: 42, dsc: 0, closeupId: null,
    ...over,
  });
  function stageFade(session, on, c, n, color, label) {
    session.setMapFadeInOut(on, c, n);
    for (let i = 0; i < 40 && session.mapFade.busy; i += 1) session.stepCameraFx();
    assert.equal(session.mapFade.busy, false, `${label}: fade completed within the bound`);
    assert.equal(session.mapDelete.on, 1, `${label}: mapDelete active`);
    assert.equal((session.mapDelete.color >>> 0) & 0x00ffffff, color, `${label}: mapDelete colour staged`);
  }
  function assertNumberThenTitle(result, titleInk, label) {
    assert.ok(result.inks.length > 0, `${label}: glyph pixels painted`);
    assert.deepEqual([...new Set(result.inks)].sort(), [ORANGE, titleInk].sort(), `${label}: exactly the orange number ink and the title ink`);
    const firstTitle = result.inks.findIndex((c) => c !== ORANGE);
    assert.ok(firstTitle > 0, `${label}: the number paints first, in orange`);
    assert.ok(result.inks.slice(0, firstTitle).every((c) => c === ORANGE)
      && result.inks.slice(firstTitle).every((c) => c === titleInk),
    `${label}: every run before the title is orange, every run after it is the title ink`);
  }
  const paintPatched = patchedCtx.paint;
  assert.equal(s.mapDelete.on, 0, 'the patched boot starts with no mapDelete fill');
  const inactive = paintPatched({ dialogue: liveEnding15() });
  assertNumberThenTitle(inactive, WHITE, 'patched, fill inactive');
  assert.deepEqual(inactive.b26, [], 'patched, fill inactive: B26 never fires');

  stageFade(s, 1, 1, 5, 0x00ffffff, 'ending15 white fade (OP54)');
  const patched = paintPatched({ dialogue: liveEnding15() });
  assertNumberThenTitle(patched, BLACK, 'patched on white fill');
  assert.deepEqual(patched.b26.map((e) => [e.id, e.site, e.channels, e.paths]), [['ROP2-B26', 'EventMgr_drawText:ending15-title-contrast', ['visual'], ['visual']]], 'patched on white fill: exactly one visual-only B26 event');
  assert.equal(s.dialogue.rawText, raw, 'fixture source text unchanged by the paint');

  const partial = paintPatched({ dialogue: liveEnding15(), revealed: 4 });
  assert.equal(partial.painted.drawn, 4, 'patched partial: only 엔딩16 is drawn');
  assert.deepEqual([...new Set(partial.inks)], [ORANGE], 'patched partial: number-only ink is orange, no title ink');
  assert.deepEqual(partial.b26, [], 'patched partial: B26 does not fire before the title is painted');

  for (const [label, over, mapId = 92] of [
    ['wrong opcode', { opcode: 43 }],
    ['wrong mode', { mode: 7 }],
    ['other ending title', { rawText: '{엔딩1& [위험한 선구안]', textId: 25 }],
    ['same textId outside scene 92', {}, 91],
  ]) {
    const r = paintPatched({ dialogue: liveEnding15(over), mapId });
    assertNumberThenTitle(r, WHITE, `${label} on white fill (patched)`);
    assert.deepEqual(r.b26, [], `${label}: B26 never fires`);
  }

  stageFade(s, 1, 0, 10, 0x000000, 'black fill (OP54[1,0,10])');
  const onBlack = paintPatched({ dialogue: liveEnding15() });
  assertNumberThenTitle(onBlack, WHITE, 'patched on black fill');
  assert.deepEqual(onBlack.b26, [], 'patched on black fill: B26 never fires');

  const strictCtx = await bootEnding15('strict-original');
  stageFade(strictCtx.s, 1, 1, 5, 0x00ffffff, 'strict-original white fade');
  const strict = strictCtx.paint({ dialogue: liveEnding15() });
  assertNumberThenTitle(strict, WHITE, 'strict-original on white fill');
  assert.deepEqual(strict.b26, [], 'strict-original: B26 never fires');
  assert.deepEqual(strict.painted.origin, patched.painted.origin, 'layout origin unchanged by the patch');
  assert.deepEqual([strict.painted.drawn, strict.painted.glyphs, strict.painted.pageCount, strict.painted.origin.lines, strict.painted.color, strict.painted.penColor], [patched.painted.drawn, patched.painted.glyphs, patched.painted.pageCount, patched.painted.origin.lines, patched.painted.color, patched.painted.penColor], 'drawn/glyphs/lines/source pen unchanged by the patch');
  assert.deepEqual([strict.state.cursor, strict.state.glyphs, strict.state.pageLen, strict.state.complete], [patched.state.cursor, patched.state.glyphs, patched.state.pageLen, patched.state.complete], 'reveal state unchanged by the patch');

  const disabledCtx = await bootEnding15('patched', { 'ROP2-B26': false });
  assert.equal(disabledCtx.policy.isIdEnabled('ROP2-B26'), false, 'the disabled override really disables B26');
  stageFade(disabledCtx.s, 1, 1, 5, 0x00ffffff, 'disabled-override white fade');
  const disabled = disabledCtx.paint({ dialogue: liveEnding15() });
  assertNumberThenTitle(disabled, WHITE, 'patched with B26 disabled on white fill');
  assert.deepEqual(disabled.b26, [], 'disabled override: B26 never fires');
  assert.deepEqual(disabled.painted.origin, patched.painted.origin, 'disabled override: layout unchanged');
});
});

// --- tests/rop2-parity-input.test.js ---
await __suiteDescribe("rop2-parity-input", async () => {
/** Pack-2 (RoP2) input parity — round 2, pinned to the guest
 * (.analysis/rop2/native/assets/guest/libroomofprey2.arm32) and the APK host
 * (roomofprey2_64bit_v6.apk classes.dex MainActivity; I6 instruction sites
 * re-derived to v6 in W3, guest sites byte-identical):
 *   I1  key release: only GameFrame_KeyReleased @0x45068 and
 *       MiniGame_KeyReleased @0x64104 exist; every other element installs
 *       MainFrame_NullKey, and touch release is MainFrame_NullPoint.
 *   I2  the shared `_iKeyCode` latch: MiniGame_KeyPressed latches only while
 *       empty, KeyReleased empties it, the intro card keeps a non-gate key
 *       latched (@0x68118 → @0x68094) — replayed against Unicorn-executed
 *       native vectors (tools/rop-audit/rop2-input-latch-cpu.py).
 *   I3  the GameFrame hold: GameFrame_KeyPressed/KeyReleased/KeyProc tail +
 *       Cursor_moveAndCheck step sizes (5/6/9/40 px, 199 ms double press,
 *       500 ms hold) and the held/jump cursor motions — native vectors.
 *   I4  minigame touch: the press stores the point, the NEXT frame's
 *       MiniGame_Process walks it (the real app.js slice via the input audit
 *       harness).
 *   I5  select: SEL+0x1c != 0 swallows every tap/key (no back zone, no row
 *       move); drawSTimer keeps counting under the fade; the expiry frame
 *       draws the open popup; MainFrame[0] counts every frame (0..1001).
 *   I6  keyboard: MainActivity.toWipiKey executed from the dex; the browser
 *       table; menu '1'/'3' leaf tabs and the short keyword '9'.
 *   I7  the in-game menu ROOT has no top-pill zone and no subtitle band
 *       (GameMenu_checkTouchPoint @0x47208 = selectClear + strip only).
 *   I12 the op25 sky ignores '#': a loaded sky at any phase rejects the
 *       movie-skip arm (the KeyPressed head gate @0x3d2d0-0x3d358 returns
 *       at phase <= 2; the '#' arm's own [ev+0x4e0] check @0x3d38c-0x3d398
 *       refuses the [ev+0x17] store at phase 3).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const APK_PATH = path.join(ROOT, 'roomofprey2_64bit_v6.apk');
const VECTORS_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-input', 'native-vectors.json');
const VECTORS = fs.existsSync(VECTORS_PATH) ? JSON.parse(fs.readFileSync(VECTORS_PATH, 'utf8')) : null;
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'manifest.json'));
const inputRouterSrc = readHostSource('input-router.js');
const worldInputSrc = readHostSource('world-input.js');
const frameLoopSrc = readHostSource('frame-loop.js');
const quickMenuSrc = readHostSource('quick-menu.js');
const stackSrc = readHostSource('stack.js');
const minigamesSrc = readHostSource('minigames.js');

/** vaddr → file word (text at offset == vaddr, data PT_LOAD at vaddr-0x1000). */
function word(va) {
  const off = va >= 0x8bc48 ? va - 0x1000 : va;
  return BIN.readUInt32LE(off);
}

/* ------------------------------------------------------------------ I1 --- */

test('I1 guest words: two release handlers, NullKey/NullPoint elsewhere, onHandleEvent type 3', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x2e65c, 0xe3500003, 'onHandleEvent: cmp r0,#3 (key release)'],
    [0x2e668, 0xea00b47b, 'b MainFrame_KeyReleased @0x5b85c'],
    [0x8c484, 0x45068, 'GOT slot GameFrame_SetElementFunc r3 → GameFrame_KeyReleased'],
    [0x8c7b8, 0x64104, 'GOT slot MiniGame_SetElementFunc r3 → MiniGame_KeyReleased'],
    [0x8c0c8, 0x5b888, 'GOT slot every other SetElementFunc r3 → MainFrame_NullKey'],
    [0x5b888, 0xe12fff1e, 'MainFrame_NullKey: bx lr'],
    [0x8c5e4, 0x5b88c, 'GOT slot PointElementAt release → MainFrame_NullPoint'],
    [0x5b88c, 0xe12fff1e, 'MainFrame_NullPoint: bx lr'],
    [0x5be90, 0xe12fff1e, 'MainFrame_setTouchReleaseTime: bx lr'],
    [0x6411c, 0xe5812000, 'MiniGame_KeyReleased: str NOKEY,[_iKeyCode] (unconditional)'],
    [0x640f4, 0x05810000, 'MiniGame_KeyPressed: streq (latch only while NOKEY)'],
    [0x43460, 0xe1520003, 'GameFrame_KeyPressed: cmp _iKeyCode,NOKEY'],
    [0x450a8, 0xe1c300f0, 'GameFrame_KeyReleased: strd 0 → _lMouseCTime'],
    [0x450cc, 0xe5823000, 'GameFrame_KeyReleased: str NOKEY'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
});

/* ------------------------------------------------------------------ I2 --- */

test('I2 guest words: the intro card returns with the key still latched', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(word(0x68118), 0xe3700010, 'cmn r0,#0x10 (CLR?)');
  assert.equal(word(0x6811c), 0x1affffdc, 'bne #0x68094');
  assert.equal(word(0x68094), 0xe8bd8070, '@0x68094 pop — no `str NOKEY`');
  assert.equal(word(0x68090), 0xe5823000, '@0x68090 the common clear (skipped by the branch)');
});

const toMiniPopup = (p) => POPUP_VALUE[p];
function miniState(slot, popup) {
  const st = rules.createMiniGame(slot, { answer: slot === 2 || slot === 3 ? [9, 6, 1] : [1, 2, 3, 4], rng: (lo) => lo, nowMs: 0 });
  if (popup === 1) st.popup = rules.POPUP.SUCCESS;
  if (popup === 2) st.popup = rules.POPUP.FAILURE;
  return st;
}

test('I2 native vectors: MiniGame press/release/KeyProc over every slot and popup', (t) => withStrictOriginalPolicy(() => {
  if (!VECTORS) return t.skip('native vectors not generated');
  assert.equal(VECTORS.nokey, ROP2_NOKEY);
  let checked = 0;
  for (const c of VECTORS.minigame) {
    const latch = createRoP2KeyLatch();
    let st = miniState(c.slot, c.popup);
    for (const [ev, expected] of c.events) {
      const [code, popup, calls] = expected;
      const got = [];
      if (ev[0] === 'press') rop2MiniGameKeyPressed(latch, ev[1]);
      else if (ev[0] === 'release') rop2MiniGameKeyReleased(latch);
      else if (latch.code !== ROP2_NOKEY) {
        const key = latch.code;
        const keep = !rules.miniKeyProcClearsLatch(st, key);
        const before = st.popup;
        const res = rules.stepMiniGame(st, key);
        st = res.state;
        if (before === rules.POPUP.INTRO && st.popup === rules.POPUP.PLAY) {
          if (TIMED_SLOTS.includes(c.slot)) got.push(['timerPause', 0]);
          got.push(['setPop', -1]);
        }
        if (res.done) got.push(['exit', res.success ? 1 : 0]);
        if (!keep) latch.code = ROP2_NOKEY;
      }
      const at = `slot ${c.slot} popup ${c.popup} ${JSON.stringify(ev)}`;
      assert.equal(latch.code, code, `${at}: _iKeyCode`);
      assert.equal(toMiniPopup(st.popup), popup, `${at}: popup`);
      assert.deepEqual(got, calls, `${at}: calls`);
      checked += 1;
    }
  }
  assert.ok(checked > 1000, `checked ${checked}`);
}));

/* ------------------------------------------------------------------ I3 --- */

test('I3 guest words: KeyProc keeps a held direction, moveAndCheck step table, double-press window', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x44f14, 0xcaffff9a, 'tail: _lMouseCTime hi > 0 → return (key stays latched)'],
    [0x44f24, 0x1affff96, 'tail: lo != 0 → return (key stays latched)'],
    [0x31e04, 0xe3a00028, 'double press: 40 px jump'],
    [0x31d1c, 0xe3a00005, '_lMouseCTime 0: 5 px'],
    [0x32040, 0xe3a00006, 'held <= 500 ms: 6 px'],
    [0x31f98, 0xe3a00009, 'held > 500 ms: 9 px'],
    [0x31fb8, 0xe3500f7d, 'cmp elapsed,#500'],
    [0x43524, 0xe35a00c7, 'KeyPressed: cmp elapsed,#199 (double press)'],
    [0x320f8, 0xe3a01002, 'UP held arm: setCursorMot(100,2,r2)'],
    [0x31eb4, 0xe5d72000, 'ldrb r2,[_isFastMotionSet] — the r2 (0) the UP arm passes as dir'],
    [0x3214c, 0xe3a02001, 'DOWN held arm: mov r2,#1 (explicit dir)'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
});

test('I3 native vectors: GameFrame press/release/KeyProc + Cursor_moveAndCheck, frame by frame', (t) => {
  if (!VECTORS) return t.skip('native vectors not generated');
  const F = VECTORS.gameframeFields;
  const idx = (name) => F.indexOf(name);
  let checked = 0;
  let moves = 0;
  for (const c of VECTORS.gameframe) {
    const latch = createRoP2KeyLatch();
    let vis = cursorVisualInitRoP2();
    let lastDir = 0;
    let now = c.clockBase;
    for (const [ev, e] of c.events) {
      const calls = [];
      if (ev[0] === 'press') rop2GameFrameKeyPressed(latch, ev[1], now);
      else if (ev[0] === 'release') {
        rop2GameFrameKeyReleased(latch, { policy: STRICT_ORIGINAL_ROP2_POLICY });
        vis = cursorVisualReleaseRoP2(vis);
      } else if (ev[0] === 'advance') now += ev[1];
      else if (ev[0] === 'anim-end') vis = { ...vis, motion: 0 };
      else if (rop2GameFrameKeyGate(latch)) {
        const code = latch.code;
        if (rop2IsDirectionKey(code)) {
          const dir = code === -1 || code === 0x32 ? 0 : code === -2 || code === 0x38 ? 1 : code === -3 || code === 0x34 ? 2 : 3;
          const step = rop2CursorMoveStep(latch, dir, now, { okAnimating: cursorOkMotionBusyRoP2(vis) });
          if (!step.blocked) {
            vis = cursorVisualMoveRoP2(vis); // @0x31cd0: a latch whose motion ended is dropped
            if (step.motion && step.motion.act === 2) vis = cursorSetMotRoP2(vis, 100, step.motion.act, step.motion.dir);
            calls.push([dir < 2 ? 'moveY' : 'moveX', step.delta]);
            if (step.motion && step.motion.act === 3) vis = cursorSetMotRoP2(vis, 100, step.motion.act, step.motion.dir);
            lastDir = dir;
            moves += 1;
          }
        } else if (code === -5) {
          // Cursor_pressOkKey @0x30c2c: checkObject + setCursorMot(100,1,0) + [+0x21] := 1 unless latched
          if (!vis.okLatch) calls.push(['checkObject']);
          vis = cursorVisualPressRoP2(vis);
        }
        rop2GameFrameKeyProcTail(latch);
      }
      const okPending = vis.okLatch | 0;
      const at = `${JSON.stringify(ev)} @ event ${checked}`;
      assert.equal(latch.code, e[idx('code')], `${at}: _iKeyCode`);
      assert.equal(latch.ctime, e[idx('ctime')], `${at}: _lMouseCTime`);
      assert.equal(latch.beforeTime, e[idx('before')], `${at}: _lBeforClickTime`);
      assert.equal(latch.bKey, e[idx('bKey')], `${at}: _iBKeyCode`);
      assert.equal(latch.doubleClick ? 1 : 0, e[idx('dbl')], `${at}: _isDoubleClick`);
      assert.equal(latch.fastMotion ? 1 : 0, e[idx('fast')], `${at}: _isFastMotionSet`);
      assert.equal(vis.type, e[idx('type')], `${at}: cursor type`);
      assert.equal(vis.motion, e[idx('motion')], `${at}: cursor motion`);
      assert.equal(vis.dir & 0xff, e[idx('dir')], `${at}: cursor dir`);
      assert.equal(vis.savedMotion, e[idx('saved')], `${at}: saved motion`);
      assert.equal(lastDir, e[idx('lastDir')], `${at}: [+0x1b]`);
      assert.equal(okPending, e[idx('okPending')], `${at}: [+0x21]`);
      assert.deepEqual(calls, e[idx('calls')], `${at}: calls`);
      checked += 1;
    }
  }
  assert.ok(checked > 3000 && moves > 300, `checked ${checked} events, ${moves} moves`);
});

test('I3 hold model: a press held past 500 ms speeds up, a quick second press jumps, release stops', () => {
  const latch = createRoP2KeyLatch();
  const t0 = 1_000_000;
  assert.equal(rop2GameFrameKeyPressed(latch, ROP2_KEY.RIGHT, t0), true);
  assert.equal(rop2GameFrameKeyPressed(latch, ROP2_KEY.OK, t0 + 10), false, 'the held key refuses every later press');
  assert.equal(rop2CursorMoveStep(latch, 3, t0 + 50).delta, 6);
  assert.equal(rop2GameFrameKeyProcTail(latch), 'held');
  const fast = rop2CursorMoveStep(latch, 3, t0 + 550);
  assert.deepEqual([fast.delta, fast.motion], [9, { act: 2, dir: 3 }], 'first fast frame sets the held motion');
  assert.equal(rop2CursorMoveStep(latch, 3, t0 + 600).motion, null, 'only once');
  rop2GameFrameKeyReleased(latch);
  assert.equal(latch.code, ROP2_NOKEY);
  assert.equal(rop2GameFrameKeyProcTail(latch), 'cleared');
  rop2GameFrameKeyPressed(latch, ROP2_KEY.RIGHT, t0 + 700);
  rop2GameFrameKeyReleased(latch);
  rop2GameFrameKeyPressed(latch, ROP2_KEY.RIGHT, t0 + 700 + 199);
  const jump = rop2CursorMoveStep(latch, 3, t0 + 900);
  assert.deepEqual([jump.delta, jump.motion], [40, { act: 3, dir: 3 }], 'same key within 199 ms: the 40 px jump');
  const upHeld = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(upHeld, ROP2_KEY.UP, 0x1234_5678_9a);
  assert.deepEqual(rop2CursorMoveStep(upHeld, 0, 0x1234_5678_9a + 501).motion, { act: 2, dir: 0 },
    'the UP held arm passes the just-tested _isFastMotionSet byte (0) as its dir (@0x31eb4 → @0x320f4)');
  const blocked = rop2CursorMoveStep(createRoP2KeyLatch(), 1, 0, { okAnimating: true });
  assert.equal(blocked.blocked, true, '@0x31cc8: an OK press still animating blocks the move');
  assert.equal(rop2GameFrameKeyGate({ code: -1 }, { cameraState: 1 }), false, 'camera move: the key waits latched');
  assert.equal(rop2GameFrameKeyGate({ code: -1 }, { titleBannerStep: 3 }), false, 'banner: the key waits latched');
});

test('I3 visual release: held motion → standby, a saved held motion forgotten', () => {
  const held = cursorSetMotRoP2(cursorVisualInitRoP2(), 100, 2, 3);
  assert.deepEqual([cursorVisualReleaseRoP2(held).motion, cursorVisualReleaseRoP2(held).dir], [0, 0]);
  const saved = { ...cursorVisualInitRoP2(), savedMotion: 2 };
  assert.equal(cursorVisualReleaseRoP2(saved).savedMotion, 0, 'defMotBefCursor @0x302fc stores 0 (not 100)');
  const jump = cursorSetMotRoP2(cursorVisualInitRoP2(), 100, 3, 1);
  assert.equal(cursorVisualReleaseRoP2(jump), jump, 'a jump (motion 3) is left to its own animation');
});

/* ------------------------------------------------------------------ I4 --- */

test('I4 guest words: the minigame frame walks the stored touch before KeyProc', (t) => withStrictOriginalPolicy(() => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(word(0x68654), 0xebffffea, 'MiniGame_Render: bl MiniGame_Process');
  assert.equal(word(0x68614), 0xebffef73, 'MiniGame_Process: bl MiniGame_checkTouchPoint (isTouchState)');
  assert.equal(word(0x5be6c), 0xc12fff1e, 'MainFrame_setTouchPoint: bxgt lr — a pending x > 0 drops the press');
  const latch = createRoP2KeyLatch();
  assert.equal(rop2SetTouchPoint(latch, 30, 40), true);
  assert.equal(rop2SetTouchPoint(latch, 50, 60), false, 'second press before the frame is dropped');
  assert.deepEqual(rop2TakeTouchPoint(latch), { x: 30, y: 40 });
  assert.equal(rop2TakeTouchPoint(latch), null);
  assert.equal(rop2SetTouchPoint(latch, 0, 9), true);
  assert.equal(rop2SetTouchPoint(latch, 7, 9), true, 'a pending x == 0 is overwritten (`cmp #0; bxgt`)');
}));

async function appHarness() {
  const { extractInputHost, inputHostHarness } = await import("../../../tools/rop-audit/rop2-input-fast-audit.mjs");
  const host = extractInputHost([
    fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'state.js'), 'utf8'),
    fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8'),
    fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'minigames.js'), 'utf8'),
    fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'input-router.js'), 'utf8'),
    fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'shell.js'), 'utf8'),
  ]);
  return inputHostHarness(host, rules);
}

test('I4 the real app.js host: a tap walks on the NEXT frame, against that frame\'s state', async () => {
  const h = await appHarness();
  const digi = () => rules.stepMiniGame(rules.createMiniGame(2, { nowMs: 0 }), rules.KEY.OK).state;
  h.reset(digi());
  h.pointerNow(96, 187); await h.flush();
  assert.equal(h.walks.length, 0, 'the press only stores the point (MainFrame_setTouchPoint)');
  assert.deepEqual(h.state().digits, [-1, -1, -1]);
  h.frame();
  assert.equal(h.walks.length, 1, 'MiniGame_Process walked it');
  assert.deepEqual(h.delivered.map((d) => d.key), [49]);
  assert.deepEqual(h.state().digits, [1, -1, -1], 'and KeyProc ran in the same frame');
  // A tap on the intro card is -5 at the frame (0x64550) and closes it there.
  h.reset(rules.createMiniGame(2, { nowMs: 0 }));
  h.pointerNow(5, 5); await h.flush();
  assert.equal(h.state().popup, rules.POPUP.INTRO);
  h.frame();
  assert.equal(h.state().popup, rules.POPUP.PLAY);
});

test('I2 the real app.js host: a non-gate key on the intro card blocks every key until released', () => withStrictOriginalPolicyAsync(async () => {
  const h = await appHarness();
  h.reset(rules.createMiniGame(2, { nowMs: 0 }));
  h.key('9'); h.frame();
  assert.equal(h.state().popup, rules.POPUP.INTRO, 'a digit does not close the intro');
  assert.equal(h.latch.code, 0x39, '@0x68118 → @0x68094: still latched');
  h.key('5'); h.frame();
  assert.equal(h.state().popup, rules.POPUP.INTRO, "'5' is refused by MiniGame_KeyPressed while '9' stands");
  h.pointerNow(5, 5); await h.flush(); h.frame();
  assert.equal(h.state().popup, rules.POPUP.INTRO, 'so is the touch-posted -5');
  h.keyUp();
  assert.equal(h.latch.code, ROP2_NOKEY, 'MiniGame_KeyReleased empties the latch');
  h.key('5'); h.frame();
  assert.equal(h.state().popup, rules.POPUP.PLAY);
  // In play the digit is spent by KeyProc; a release between keydown and the
  // frame loses the key (the release lands first).
  h.key('4'); h.keyUp(); h.frame();
  assert.deepEqual(h.state().digits, [-1, -1, -1]);
}));

/* ------------------------------------------------------------------ I5 --- */

test('I5 guest words: fade swallows input, drawSTimer runs under the fade, MainFrame wraps after 1001', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x39b24, 0xe593301c, 'EventMgr_checkTouchPoint: ldr [sel,#0x1c]'],
    [0x39b2c, 0x0a000001, 'beq → selectClear/checkTouchSelect only while 0 (else initTouchPoint)'],
    [0x3da88, 0xe1d331f8, 'drawSelect: ldrsh [sel,#0x18] (timed?)'],
    [0x3da90, 0xda000026, 'ble → skip the timer block — no +0x1c test'],
    [0x3db2c, 0xebfffe54, 'bl EventMgr_drawSTimer'],
    [0x3d734, 0xe594301c, 'drawSTimer: ldr [sel,#0x1c]'],
    [0x3d73c, 0x1a00000c, 'bne → no expiry commit once answered'],
    [0x5bfac, 0xe3530ffa, 'MainFrame_Process: cmp old,#1000'],
    [0x5bfbc, 0xda000002, 'ble → keep old+1'],
    [0x5bfc8, 0xe5803000, 'else str #0'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
});

function bare() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
}
function openSelect(s, timer = 0) {
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 64, operands: Uint8Array.from([timer, 0, 1, 2, 3, 40, 41, 42]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
}

test('I5 drawSTimer keeps counting under the close fade; the answered select never commits again', () => {
  const s = bare();
  openSelect(s, 15);
  s.onSelectCommitKey = () => {};
  for (let i = 0; i < 40; i += 1) s.tick(50); // 2000 ms of countdown
  const before = s.select.timerElapsedMs;
  s.beginSelectConfirm(1, s.select.id);
  const seconds = [];
  let results = 0;
  for (let i = 0; i < 20 && s.wait === 'select'; i += 1) {
    s.tick(50);
    if (s.wait === 'select') seconds.push(s.select.timerElapsedMs);
    results = s.effects.filter((e) => e.type === 'selectResult').length;
  }
  assert.ok(seconds.length > 6 && seconds.every((v, i) => v === before + 50 * (i + 1)), `the digits count on: ${seconds}`);
  assert.equal(results, 1, 'one answer only');
  assert.equal(s.effects.filter((e) => e.type === 'selectTimeout').length, 0);
});

test('I5 the expiry frame paints the OPEN popup; the next frame the fade', () => {
  const s = bare();
  openSelect(s, 15);
  s.onSelectCommitKey = () => { s.gameFrameCount = 0; };
  let verdict = null;
  for (let i = 0; i < 400 && verdict === null; i += 1) {
    s.tick(50);
    if (s.select?.timeoutFrame) verdict = 'timeout';
  }
  assert.equal(verdict, 'timeout');
  const snap = s.snapshot();
  assert.equal(snap.select.closePhase, 2, 'the same-frame tail step is spent (1 → 2 on an even word)');
  assert.equal(snap.select.paintPhase, 0, 'but this frame drew the head\'s phase-0 colours (@0x3dc38)');
  s.tick(50);
  assert.equal(s.snapshot().select.paintPhase, s.select.closePhase, 'the next frame draws the fade');
  assert.equal(s.select.timeoutFrame, false);
});

test('I5 MainFrame[0] counts every frame — the fade parity follows the frames before the select', () => {
  const s = bare();
  s.gameFrameCount = 1000;
  assert.equal(s.stepMainFrame(), 1001);
  assert.equal(s.stepMainFrame(), 0, 'old word 1001 > 1000 → 0');
  // Two idle frames after an initTextBox (word 0), then the select opens;
  // the OK lands on a body box that does NOT close (no reset): the fade's
  // first tail test reads the word as it stands.
  const run = (idleFrames) => {
    const t = bare();
    t.gameFrameCount = 0;
    for (let i = 0; i < idleFrames; i += 1) t.tick(50);
    openSelect(t);
    t.onSelectCommitKey = () => {};
    t.tick(50);
    t.beginSelectConfirm(0, t.select.id);
    const seen = [];
    for (let f = 0; f < 20 && t.wait === 'select'; f += 1) { t.tick(50); seen.push(t.wait === 'select' ? t.select.closePhase : 'closed'); }
    return seen;
  };
  // idle 2 → select frame word 3 (odd): commit; frame 4 (even) draws 1 then steps → 2 at frame 5.
  assert.deepEqual(run(2), [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed']);
  assert.deepEqual(run(1), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed']);
});

test('I5 adapter: an answered select swallows the back zone, the rows and every key', () => {
  let backs = 0;
  let moves = 0;
  const sel = { options: [{ labelText: 'a' }, { labelText: 'b' }, { labelText: 'c' }], selected: 0, closePhase: 0, id: 'x', opcode: 64 };
  const ctx = {
    canvas: { width: 240, height: 400 },
    session: {
      selectState: () => sel, selectBack: () => { backs += 1; }, selectMove: () => { moves += 1; },
      selectShift: () => { moves += 1; }, selectConfirm: () => { moves += 1; },
    },
    publish: () => {},
  };
  const a = createRoP2SelectAdapter(ctx);
  a.mount();
  assert.equal(a.handlePointer(235, 395), 'back', 'open: the back zone opens the menu');
  sel.closePhase = 3;
  assert.equal(a.handlePointer(235, 395), 'answered', '@0x39b24: no back zone during the fade');
  const g = a.geometry();
  assert.equal(a.handlePointer(g.rows[1].x + 4, g.rows[1].y + 4), 'answered', 'no row move either');
  for (const k of ['up', 'down', 'OK', 'CLR']) assert.equal(a.handleKey(k), 'answered', k);
  assert.equal(a.dismiss(), false);
  assert.deepEqual([backs, moves], [1, 0]);
  sel.paintPhase = 0;
  assert.equal(a.plan().closePhase, 0, 'the plan draws the frame\'s paintPhase');
});

test('I5 native vectors: EventMgr_checkTouchPoint over every close-fade word — only +0x1c == 0 answers a tap', (t) => {
  if (!VECTORS?.selectTouch) return t.skip('native vectors not generated');
  let calls = null;
  const sel = { options: [{ labelText: 'a' }, { labelText: 'b' }, { labelText: 'c' }], selected: 0, closePhase: 0, id: 'x', opcode: 64 };
  const ctx = {
    canvas: { width: 240, height: 400 },
    session: {
      selectState: () => sel, selectBack: () => calls.push('back'), selectMove: () => calls.push('move'),
      selectShift: () => calls.push('shift'), selectConfirm: () => calls.push('confirm'),
    },
    publish: () => {},
  };
  const a = createRoP2SelectAdapter(ctx);
  a.mount();
  const g = a.geometry();
  const point = { current: [g.rows[0].x + 4, g.rows[0].y + 4], other: [g.rows[1].x + 4, g.rows[1].y + 4], back: [235, 395] };
  assert.equal(VECTORS.selectTouch.length, 27);
  for (const v of VECTORS.selectTouch) {
    calls = [];
    sel.closePhase = v.phase;
    sel.selected = 0;
    const verdict = a.handlePointer(...point[v.tap]);
    const native = v.posted.includes(-5) ? 'confirm' : v.posted.includes(-16) ? 'back' : v.row !== 0 ? 'move' : 'answered';
    assert.equal(verdict, native, `+0x1c ${v.phase} ${v.tap}: native row ${v.row} posted ${JSON.stringify(v.posted)}`);
    assert.equal(v.cleared, true, 'the point is consumed either way (initTouchPoint)');
    assert.deepEqual(calls, native === 'answered' ? [] : [native]);
  }
});

async function bootAtOpeningSelect() {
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
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  return boot;
}

test('I5 the expiry frame still shows the question box; it is gone the frame after', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const boot = await bootAtOpeningSelect();
  const s = boot.session;
  boot.tickDialogueReveal();
  for (let i = 0; i < 40 && !boot.dialogueRevealState().complete; i += 1) boot.tickDialogueReveal();
  // Force a countdown on the opening select at its last second.
  s.select.timerTotalSec = 15;
  s.select.timerElapsedMs = 13990;
  s.tick(50);
  assert.equal(s.select.timeoutFrame, true, 'drawSTimer committed this frame');
  boot.tickDialogueReveal();
  const onExpiry = boot.paintDialogue(s.dialogue.rawText);
  assert.ok(onExpiry.drawn > 0 && onExpiry.flag === true, `the expiry frame drew the box (drawText @0x3fbec precedes drawSelect): ${JSON.stringify([onExpiry.drawn, onExpiry.flag])}`);
  s.tick(50);
  boot.tickDialogueReveal();
  const after = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(after.drawn, 0, 'initTextBox took the talk state: nothing from the next frame on');
});

/* ------------------------------------------------------------------ I6 --- */

function readApkMember(apk, name) {
  let end = -1;
  for (let p = apk.length - 22; p >= Math.max(0, apk.length - 65557); p -= 1) {
    if (apk.readUInt32LE(p) === 0x06054b50) { end = p; break; }
  }
  assert.ok(end >= 0, 'zip end record');
  const count = apk.readUInt16LE(end + 10);
  let p = apk.readUInt32LE(end + 16);
  for (let i = 0; i < count; i += 1) {
    assert.equal(apk.readUInt32LE(p), 0x02014b50);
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

/** Execute the MainActivity.toWipiKey Dalvik body (v6 code_off 0x3d634, mid 249;
 *  body byte-identical to v4 code_off 0x3cef8, mid 223) for one Android
 *  keycode — the five opcodes it uses: const/4, const/16, if-eq,
 *  packed-switch, return. */
function toWipiKey(dex, keycode) {
  const code = 0x3d634;
  const n = dex.readUInt32LE(code + 12);
  const u = (i) => dex.readUInt16LE(code + 16 + i * 2);
  const s16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const regs = [0, keycode];
  let pc = 0;
  for (let steps = 0; steps < 64; steps += 1) {
    assert.ok(pc < n, 'pc in the method');
    const w = u(pc); const op = w & 0xff;
    if (op === 0x12) { const b = w >> 12; regs[(w >> 8) & 0xf] = b >= 8 ? b - 16 : b; pc += 1; }
    else if (op === 0x13) { regs[w >> 8] = s16(u(pc + 1)); pc += 2; }
    else if (op === 0x32) { pc = regs[(w >> 8) & 0xf] === regs[w >> 12] ? pc + s16(u(pc + 1)) : pc + 2; }
    else if (op === 0x2b) {
      const off = u(pc + 1) | (u(pc + 2) << 16);
      const p = pc + off;
      assert.equal(u(p), 0x0100, 'packed-switch payload');
      const size = u(p + 1); const first = u(p + 2) | (u(p + 3) << 16);
      const i = regs[w >> 8] - first;
      pc = i >= 0 && i < size ? pc + (u(p + 4 + 2 * i) | (u(p + 5 + 2 * i) << 16)) : pc + 3;
    } else if (op === 0x0f) return regs[w >> 8];
    else throw new Error(`unexpected dalvik op ${op.toString(16)} at ${pc}`);
  }
  throw new Error('toWipiKey did not return');
}

test('I6 MainActivity.toWipiKey executed from classes.dex == the documented key table', { skip: !fs.existsSync(APK_PATH) && 'APK not present' }, () => {
  const dex = readApkMember(fs.readFileSync(APK_PATH), 'classes.dex');
  const table = new Map(ROP2_ANDROID_TO_WIPI.map(([k, v]) => [k, v]));
  for (let keycode = 0; keycode < 300; keycode += 1) {
    assert.equal(toWipiKey(dex, keycode), table.get(keycode) ?? 0, `KEYCODE ${keycode}`);
  }
  // dispatchKeyEvent (v6 code_off 0x3d574, mid 222; v4 was 0x3ce2c, mid 195):
  // ACTION_DOWN → type 2, else 3. The const/4 sites are unchanged; the v6 tail
  // delivers via the queueKey nestmate instead of the v4 lambda (W5 context).
  const d = (i) => dex.readUInt16LE(0x3d574 + 16 + i * 2);
  assert.equal(d(0x26), 0x2112, 'const/4 v1,#2 (key press)');
  assert.equal(d(0x28), 0x3112, 'const/4 v1,#3 (key release)');
});

test('I6 browser map: arrows/Enter/Escape/digits/*/# only; numpad swaps 2 and 8 for directions', () => {
  const k = (key, numpad) => rop2NativeKeyForBrowserKey(key, { numpad });
  assert.deepEqual(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'Backspace', '*', '#'].map((x) => k(x)),
    [-1, -2, -3, -4, -5, -16, -16, 0x2a, 0x23]);
  assert.deepEqual('0123456789'.split('').map((x) => k(x)), [0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39]);
  assert.deepEqual(['8', '2'].map((x) => k(x, true)), [0x32, 0x38]);
  for (const other of [' ', 'a', 'Tab', 'Shift', 'F5', 'Delete']) assert.equal(k(other), null, `${other} is not a phone key`);
  assert.deepEqual(['8', '2', '4', '6', '5', 'Enter', 'Escape', '1', '3', '7', '9', '0', '*', '#'].map(rop2BrowserKeyIntent),
    ['up', 'down', 'left', 'right', 'OK', 'OK', 'CLR', '1', '3', '7', '9', '0', '*', '#']);
  assert.equal(rop2KeyIntent(ROP2_KEY.NUM2), 'up', "the phone's own '2' is UP (MenuFrame_keyUpDown @0x616ec)");
  for (const c of [-1, -2, -3, -4, 0x32, 0x34, 0x36, 0x38]) assert.equal(rop2IsDirectionKey(c), true);
  for (const c of [-5, 0x35, -16, 0x31, 0x2a]) assert.equal(rop2IsDirectionKey(c), false);
});

function content() {
  const keywords = [];
  for (let id = 0; id < 10; id += 1) keywords.push({ id, category: 0, subject: `kw${id}`, roomIdx: 3 });
  return {
    keywords,
    keywordById: new Map(keywords.map((kw) => [kw.id, kw])),
    roomTitleByMap: new Map([[3, { name: 'room3' }]]),
    textBanks: { 't/T_GM': { entries: Array.from({ length: 41 }, (_, i) => `gm${i}`) }, 't/T_MAINM': { entries: [] } },
  };
}
function menuAt(tab, opts = {}) {
  const c = content();
  const menu = createRoP2NativeMenu({
    getContent: () => c, getRoster: () => [0, 1], getSnapshot: () => ({ inventory: [] }),
    isKeywordEnabled: () => true,
  });
  menu.open(tab, opts);
  menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  return menu;
}

test('I6 guest words: the leaf tab keys and the short keyword close', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(word(0x477cc), 0xe3540031, "GameMenu_LeftRight: '1' → -3");
  assert.equal(word(0x477d8), 0xe3540033, "GameMenu_LeftRight: '3' → -4");
  assert.equal(word(0x5ab3c), 0xeaffbb7f, "KeywordMenu_KeyPressedInTab '9' → b GameMenu_Close");
  assert.equal(word(0x3d378), 0xe3550023, "EventMgr_KeyPressed: cmp key,#'#'");
  assert.equal(word(0x3d398), 0x05c63017, 'strbeq #1,[em,#0x17] — the movie skip');
  assert.equal(word(0x44ee0), 0x0a000058, 'GameFrame_KeyProc -16 → @0x45048');
  assert.equal(word(0x4504c), 0xeb0013e8, 'bl GameMenu_OnMsgOpen(-1)');
});

test("I6 menu keys: '1'/'3' change the installed leaf, not on the root; '9' closes a short keyword strip", () => withStrictOriginalPolicy(() => {
  const root = menuAt(-1);
  assert.equal(root.key('1').verdict, 'consume', 'GameMenu_KeyPressed has no row for 0x31');
  assert.equal(root.state.overview, true);
  const item = menuAt(0);
  assert.deepEqual([item.key('1').verdict, item.state.installed], ['tab-key', 5], 'item → wraps to sys');
  assert.deepEqual([item.key('3').verdict, item.state.installed], ['tab-key', 0]);
  const charQuick = menuAt(1, { quick: true });
  assert.equal(charQuick.key('3').verdict, 'consume', 'CharMenu @0x2fc8c: not while _isQuickIn');
  const kwQuick = menuAt(2, { quick: true });
  kwQuick.state.kwTab = 0;
  assert.equal(kwQuick.key('3').verdict, 'tab-key', 'the keyword GRID tests _bInGame alone (@0x5ad84)');
  const kwStrip = menuAt(2, { quick: true });
  kwStrip.state.kwTab = 1;
  assert.equal(kwStrip.key('1').verdict, 'consume', 'the strip also tests _isQuickIn (@0x5ab08)');
  assert.equal(kwStrip.key('9').verdict, 'short-close');
  assert.equal(kwStrip.isOpen(), false);
  const kwFull = menuAt(2);
  kwFull.state.kwTab = 1;
  assert.equal(kwFull.key('9').verdict, 'consume', "'9' in a notebook opened from the menu: no effect");
  assert.equal(kwFull.isOpen(), true);
  const charFull = menuAt(1);
  assert.equal(charFull.key('7').verdict, 'consume', "'7' in the menu's char leaf: no effect (@0x2fcb8)");
  assert.equal(charFull.isOpen(), true);
  const overSelect = menuAt(1, { selectPopup: true });
  overSelect.selectTab(1);
  assert.deepEqual([overSelect.key('3').verdict, overSelect.state.installed], ['tab-key', 2], 'over a select: 1 <-> 2 toggle');
  assert.equal(overSelect.key('1').tab, 1);
}));

test('I6 acquisition popup keys: OK and # close it, CLR and the arrows are consumed', () => {
  let dismissed = 0;
  const ctx = { session: { popupState: () => ({ type: 2, keywordId: 7 }), popupDismiss: () => { dismissed += 1; } }, publish: () => {} };
  const a = createRoP2AcquisitionAdapter(ctx);
  a.mount();
  for (const k of ['CLR', 'up', 'down', 'left', 'right']) assert.equal(a.handleKey(k), 'consume', k);
  assert.equal(dismissed, 0);
  assert.equal(a.handleKey('OK'), 'dismiss');
  assert.equal(a.handleKey('#'), 'dismiss');
  assert.equal(dismissed, 2);
});

/* ------------------------------------------------------------------ I7 --- */

test('I7 the root GameMenu_checkTouchPoint calls neither selectUpSel nor selectSubTitle', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const calls = [];
  for (let a = 0x47208; a < 0x47304; a += 4) {
    const w = word(a);
    if ((w & 0x0f000000) === 0x0b000000) calls.push((a + 8 + ((w << 8) >> 6)) >>> 0);
  }
  assert.deepEqual(calls, [0x61c28, 0x5ba4c, 0x397d8, 0x61bfc], 'selectClear, isPointInZone, isSelectPopup, SelectTouchMenuList');
  assert.equal(word(0x2f68c) >>> 24, 0xeb, 'a LEAF (CharMenu) does call selectSubTitle');
});

test('I7 menu touch: the root has no pill row and no subtitle band; leaves keep both', () => {
  const root = menuAt(-1);
  const pill = (() => { for (let x = 0; x < 240; x += 1) if (topTabAt(x, 12) === 3) return x; return -1; })();
  const strip = (() => { for (let x = 0; x < 240; x += 1) if (stripTabAt(x, 200) === 3) return x; return -1; })();
  assert.equal(root.touch(pill, 12).verdict, 'consume', 'no hidden pill zone on the root');
  assert.deepEqual([root.state.overview, root.state.tab], [true, 0]);
  assert.equal(root.touch(120, 114).verdict, 'consume', 'the subtitle band is inert on the root');
  assert.equal(root.isOpen(), true);
  assert.equal(root.touch(strip, 200).verdict, 'strip-tab-move', 'the native strip two-step');
  assert.equal(root.touch(strip, 200).verdict, 'strip-tab');
  assert.equal(root.state.installed, 3);
  assert.equal(root.touch(pill + 27, 12).verdict, 'tab', 'a leaf installs the tapped pill at once');
  assert.equal(root.touch(120, 114).verdict, 'subtitle', 'a leaf\'s subtitle band backs out');
  assert.equal(root.state.overview, true);
});

test('I6 QuickMenu keys: the element reads LITERAL phone digits through the one key table (0x34 != -3 @0x6f8cc); host numpad 8 = UP (phone 0x32)', () => {
  const m = /function rop2QmNativeKeyForEvent\(c, event\) \{([\s\S]*?)\n\}/.exec(quickMenuSrc);
  assert.ok(m, 'rop2QmNativeKeyForEvent present');
  assert.match(m[1], /rop2NativeKeyForBrowserKey\(event\.key, \{ numpad: true \}\)/);
  const k = (key) => rop2NativeKeyForBrowserKey(key, { numpad: true });
  assert.equal(k('8'), 0x32, 'browser 8 -> phone "2" (QuickMenu UP rows -1/0x32 @0x6fccc)');
  assert.equal(k('2'), 0x38, 'browser 2 -> phone "8" (QuickMenu DOWN rows -2/0x38 @0x708bc)');
  assert.equal(k('4'), 0x34, 'browser 4 stays the literal 0x34 (the @0x6f8cc step-back reads it, not -3)');
  assert.equal(k('5'), 0x35, 'browser 5 is phone "5" (MenuFrame_isOkKey @0x6132c accepts 0x35)');
  assert.equal(k(' '), null, 'Space is no phone key');
});

test('I8 GameFrame non-OK keys (CLR 0 1 3 * 7 9): latched at the press, their KeyProc arm runs on the next open frame', (t) => {
  // KeyProc table @0x44d9c (`addls pc,pc,r3,lsl #2` @0x44d94, index code+0x10).
  if (BIN) {
    const arms = [
      [0x44d9c, 0xea000048, -16, 'CLR → @0x44ec4 pause + GameMenu_OnMsgOpen'],
      [0x44e9c, 0xea000031, 0x30, "'0' → @0x44f68 QuikSave_OnMsgOpen(0)"],
      [0x44ea0, 0xea00002a, 0x31, "'1' → @0x44f50 initUseChar + changeCursor(0)"],
      [0x44ea8, 0xea000043, 0x33, "'3' → @0x44fbc QuickMenu_OnMsgOpen(1,1)"],
      [0x44e84, 0xea000042, 0x2a, "'*' → @0x44f94 situation"],
      [0x44eb8, 0xea000001, 0x37, "'7' → @0x44ec4 → OpenShortMenu"],
      [0x44ec0, 0xeaffffff, 0x39, "'9' → @0x44ec4 → OpenShortMenu"],
    ];
    for (const [addr, w, code, what] of arms) {
      assert.equal(word(addr), w, what);
      assert.equal(0x44d9c + 4 * (code + 0x10), addr, `${what}: table index code+0x10`);
      assert.ok(ROP2_GF_DEFERRED_KEYS.has(code), `${what} is a deferred arm`);
    }
    assert.equal(word(0x44d80), 0x1a000000, 'gate: bne @0x44d88 only when +0x370 bit 7 set');
    assert.equal(word(0x44d84), 0xe8bd8070, 'gate shut: return WITHOUT `str NOKEY` (the key stays latched)');
    assert.equal(word(0x43460), 0xe1520003, 'GameFrame_KeyPressed: latch only while NOKEY');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  assert.equal(ROP2_GF_DEFERRED_KEYS.has(-5), false, 'OK stays on the room cursor path');
  // Latch model: gated frames keep it, a release drops it, an open frame spends it.
  const latch = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(latch, 0x33, 1000);
  assert.equal(rop2GameFrameKeyGate(latch, { titleBannerStep: 4 }), false);
  assert.equal(latch.code, 0x33, 'banner up: still latched');
  assert.equal(rop2GameFrameKeyGate(latch, { cameraState: 2 }), false);
  assert.equal(rop2GameFrameKeyGate(latch, {}), true, 'gate open: the arm runs');
  assert.equal(rop2GameFrameKeyProcTail(latch), 'cleared');
  rop2GameFrameKeyPressed(latch, 0x39, 2000);
  rop2GameFrameKeyReleased(latch, { policy: STRICT_ORIGINAL_ROP2_POLICY });
  assert.equal(rop2GameFrameKeyGate(latch, {}), false, 'released before the gate opened: dropped');
  // The host wiring: keydown returns latched; the pump's KeyProc frame runs the arm.
  assert.match(inputRouterSrc, /function handleRop2GameFrameKeydown\(c, event, nativeKey, mapped\) \{[\s\S]{0,1200}?c\.canvas\.dataset\.rop2SoftkeyTap = `key:\$\{mapped \?\? event\.key\}:world:latched`;\s*\n\s*return true;/);
  assert.match(worldInputSrc, /if \(ROP2_GF_DEFERRED_KEYS\.has\(code\)\) \{[\s\S]{0,300}?const tail = rop2GameFrameKeyProcTail\(latch\);\s*\n\s*verdict = rop2GameFrameKeyArm\(c, code\);/);
  // PC-3: the '1' arm is initUseChar FIRST, then changeCursor(0) — the port
  // must re-home the diverted item-use actor on the hero, not just the nav
  // cursor (native: bl @0x44f50 -> GameData_initUseChar @0x40090, whose
  // strb @0x400ac writes the hero byte to _useData+3).
  if (BIN) {
    assert.equal(word(0x44f50), 0xebffec4e, "'1' @0x44f50: bl GameData_initUseChar @0x40090");
    assert.equal(word(0x44f54), 0xe3a00000, "mov r0,#0 @0x44f54 (changeCursor arg)");
    assert.equal(word(0x44f58), 0xebffac8e, "'1' @0x44f58: bl Cursor_changeCursor @0x30198");
    assert.equal(word(0x400ac), 0xe5c23003, 'initUseChar @0x400ac: strb hero,[_useData,#3]');
    assert.equal(word(0x301c0), 0xe3530002, 'Cursor_changeCursor @0x301c0: cmp r3,#2 (foot guard)');
    assert.equal(word(0x301c4), 0x0a000010, 'Cursor_changeCursor @0x301c4: beq early return');
  } else {
    t.diagnostic('guest ELF not present: PC-3 word pins skipped');
  }
  const initCharPos = worldInputSrc.indexOf('g.useDataChar = g.heroChar;');
  const footGuardPos = worldInputSrc.indexOf("if (vis && vis.type === 2) return 'world:cursor-reset:foot';");
  assert.ok(initCharPos > 0 && initCharPos < footGuardPos, 'initUseChar runs BEFORE foot guard in rop2IdleCursorReset');
  assert.match(worldInputSrc, /g\.useDataChar = g\.heroChar;/,
    "rop2IdleCursorReset runs the initUseChar half (the diverted actor re-homes on the hero)");
  assert.match(worldInputSrc, /via: 'idleKey1'/,
    'the actor re-home is journalled as a host state effect');
});

test('I9 minigame load: LoadFrame owns the keypad with MainFrame_NullKey — a key before the mount is dropped', (t) => {
  if (BIN) {
    assert.equal(word(0x5b54c), 0xe79c2003, 'LoadFrame_SetElementFunc: ldr r2 = MainFrame_NullKey (GOT 0x8c0c8)');
    assert.equal(word(0x5b56c), 0xe1a03002, 'mov r3,r2: the SAME NullKey for press and release');
    assert.equal(word(0x5b6b8), 0xeb0031a0, 'LoadFrame_Finalize: bl MiniGame_SetElementFunc (only at the load end)');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  assert.match(inputRouterSrc, /if \(wait === 'minigame'\) return handleRop2MinigameLoadingKey\(c, event\);/, 'the loader wait owns the keypad');
  assert.match(inputRouterSrc, /if \(!c\.rop2\.miniMounting\) \{\s*\n\s*c\.canvas\.dataset\.rop2SoftkeyTap = `key:\$\{String\(event\.key\)\}:minigame-load:null-key`;\s*\n\s*return true;/);
});

test('S14-08: minigame input and clocks are gated until artwork loads (MiniGame_LoadMiniGame @0x67ce0, MiniGame_LoadRes @0x68810, LoadFrame_Finalize @0x5b6b8)', async (t) => {
  if (BIN) {
    assert.equal(word(0x67cf4), 0xebff6cf1, 'MiniGame_LoadMiniGame: bl GameFrame_TimerPause(1) freezes timer');
    assert.equal(word(0x5b760), 0xeb00342a, 'LoadFrame_Process: bl MiniGame_LoadRes loads art first');
    assert.equal(word(0x5b6b8), 0xeb0031a0, 'LoadFrame_Finalize: bl MiniGame_SetElementFunc only installs input callbacks after load');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  assert.match(minigamesSrc, /const art = await ensureRop2MiniArt\(c, mount\.slot, pending\);[\s\S]{0,250}?installRop2MiniRecord\(c, pending, mount\.slot, mount\.state, mount\.createCtx, art\);/,
    'mountRop2Minigame awaits ensureRop2MiniArt before publishing the active record');
  assert.match(frameLoopSrc, /function runRop2MinigameHandoffSlice\(c, sliceMs\) \{[\s\S]{0,1400}?c\.rop2VmFn\('accruePlayTime'\)\.call\(c\.rop2\.session, miniDeltaMs\);[\s\S]{0,600}?c\.mountRop2Minigame\(\);/,
    'the loader arm accrues playtime and then mounts the minigame');

  const miniRecordNames = ['i/IMG_MINI_06', 'i/IMG_STIMER', 'i/IMG_MINI_06_T', 'i/IMG_SPACE', 'i/IMG_GUI', 'i/IMG_TIMER'];
  const miniRecordByName = new Map();
  const miniImageById = new Map();
  for (const name of miniRecordNames) {
    const imageId = `mini:${name}`;
    miniRecordByName.set(name, { imageIds: [imageId] });
    miniImageById.set(imageId, { src: `mini/${name}.png`, format: 'png' });
  }
  const miniPack2 = {
    manifest: { recordByName: miniRecordByName, imageById: miniImageById },
    sprites: { raw: { sprites: [] } },
  };

  function makeHost(session, renderer) {
    const state = createRop2HostState();
    const host = {
      canvas: { dataset: {}, width: 240, height: 400 },
      renderer,
      gate: { isCurrent: () => true },
      token: 'rop2-native-p1',
      patchPolicy: null,
      state,
      publishRop2BandAudit: () => {},
      drainRop2Audio: () => {},
      rop2Status: () => {},
      rop2PublishWaitState: () => {},
      rop2VmFn: (name) => {
        const fn = session[name];
        if (typeof fn !== 'function') throw new Error(`rop2 host seam MISSING: session.${name}`);
        return fn;
      },
      rop2: {
        session,
        content: null,
        pack2: miniPack2,
        appHidden: false,
        menuLoading: null,
        playtimePaused: false,
        gameplayResumeAt: 0,
        resumeShowArmed: false,
        lastClockSampleAt: 0,
        lastSliceMs: 0,
        eventRetiredToIdleThisSlice: false,
        idleFirstRenderPending: false,
        miniMounting: false,
        miniMountInFlight: null,
        miniLoadInputs: null,
        miniMountHideAt: null,
        collSaveBusy: false,
        frameSampleAt: 0,
        selectClockSampleAt: 0,
        chapterClockSampleAt: 0,
      },
    };
    state.session.gameStarted = true;
    state.session.sessionObj = { minigameCreateCtx: () => ({ rng: () => 10, nowMs: 0 }) };
    state.session.host = {
      audio: { handle: () => {}, noteGesture: () => {}, mount: () => {}, suspend: () => {}, resume: () => {} },
      gameover: { status: () => ({ mounted: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false }), stepFrame: () => {} },
      title: { status: () => ({ mounted: false }), tick: () => {}, paint: () => {} },
      select: { tick: () => {}, invalidate: () => {} },
      acquisition: { tick: () => {}, invalidate: () => {} },
      saves: {},
    };
    state.session.collectionHub = { tick: () => {}, status: () => ({ mounted: false }) };
    state.menu.active = { isOpen: () => false };
    state.qm.active = { open: false };
    state.input.keyLatch = createRoP2KeyLatch();
    createRop2WorldInputHost(host);
    createRop2SaveFlowsHost(host);
    createRop2RunLifecycleHost(host);
    createRop2MinigamesHost(host);
    createRop2FrameLoopHost(host);
    createRop2InputRouterHost(host);
    return host;
  }

  const pendingReq = { type: 'minigame', slot: 6, backImgIdx: 0, mapBackImgIdx: 0 };
  let resolveArt = null;
  const artGate = new Promise((resolve) => { resolveArt = resolve; });
  const mountRenderer = {
    ctx: {},
    loadImage: (src, format) => artGate.then(() => ({ __id: src, format, width: 1, height: 1 })),
  };
  const mountSession = { pendingRequest: pendingReq, wait: 'minigame', pauseGameTimer() {} };
  const mountHost = makeHost(mountSession, mountRenderer);
  const mountPromise = mountRop2Minigame(mountHost);

  // 1. While artwork loading is pending: the active record must remain null,
  // and inputs arriving during resource loading wait in the queue (S14-01:
  // GameSurface queueKey/queueTouch @0x3d1d4/@0x3d1f8 behind synchronous
  // frame @0x3cfb2).
  assert.equal(mountHost.state.mini.active, null, 'the active record must not be published before artwork has loaded');
  assert.equal(mountHost.state.mini.mounting, true, 'resource loading is in progress');
  mountHost.handleRop2Keydown({ key: 'Enter', target: null, preventDefault() {}, stopPropagation() {} });
  assert.equal(mountHost.rop2.miniLoadInputs.length, 1, 'the loading keydown is queued behind the mount frame');
  assert.equal(mountHost.state.input.keyLatch.code, ROP2_NOKEY, 'queued input does not latch before MiniGame_SetElementFunc');

  // 2. Once artwork resolves: the active record is published with the intro
  // popup and 0 clocks, and the queued input is delivered to
  // MiniGame_KeyPressed for the next frame.
  resolveArt();
  await mountPromise;

  const activeMini = mountHost.state.mini.active;
  assert.ok(activeMini !== null, 'the active record is published once artwork resolves');
  assert.equal(activeMini.state.popup, 'intro', 'intro popup is displayed once artwork loads');
  assert.equal(activeMini.clockMs, 0, 'clocks have not advanced during the loading stage');
  assert.equal(activeMini.slices, 0, 'no minigame slice has run beyond the loading frame');
  assert.equal(mountHost.state.input.keyLatch.code, ROP2_KEY.OK, 'queued Enter latched after MiniGame_SetElementFunc');
  assert.equal(mountHost.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame');

  // 3. Loader slice advances playtime while chapter clock and minigame remain gated
  const testSession = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  testSession.pendingRequest = null;
  testSession.wait = 'minigame';
  testSession.game.timer2.limitMs = 180000;
  testSession.pauseGameTimer(true);

  setRoP2FrameSliceMs(52);
  const sliceHost = makeHost(testSession, { ctx: {}, loadImage: async () => null });

  for (let i = 0; i < 10; i += 1) {
    assert.equal(sliceHost.rop2GameSlice(), true, `loader slice ${i} was admitted`);
  }

  assert.equal(testSession.game.playTimeMs, 520, 'ten 52ms loading frames accrue 520ms playtime');
  assert.equal(testSession.game.timer2.elapsedMs, 0, 'chapter timer remains 0 during loading');
  assert.equal(testSession.game.timer2.paused, true, 'chapter timer remains paused during loading');

  const saveBytes = encodeRunSave(testSession.game);
  const decodedSave = decodeRunSave(saveBytes);
  assert.equal(decodedSave.playTimeMs, 520, 'save-visible playtime matches accrued value');

  restoreRoP2DefaultFrameSliceMs();
});

test('I10 EventMgr taps: stored at the press, read by the NEXT frame\'s EventMgr_Render head (checkTouchPoint before tickEvent)', (t) => {
  if (BIN) {
    assert.equal(word(0x3fcb8), 0xeb0070a8, 'EventMgr_Render: bl MainFrame_isTouchState');
    assert.equal(word(0x3fcc4), 0xebffe78e, 'bl EventMgr_checkTouchPoint (pending point only)');
    assert.equal(word(0x3fcc8), 0xeaffffa3, 'b @0x3fb5c: THEN the frame\'s tickEvent');
    assert.equal(word(0x3fb5c), 0xebffffa8, '@0x3fb5c: bl EventMgr_tickEvent');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  const tapFn = inputRouterSrc.slice(inputRouterSrc.indexOf('async function routeRoP2LogicalTap(c, lx, ly)'));
  const tap = tapFn.slice(0, tapFn.indexOf('function routeRop2SavedInputTap'));
  const worldTapFn = inputRouterSrc.slice(inputRouterSrc.indexOf('function routeRop2WorldTap(c, snap, lx, ly) {'));
  const worldTap = worldTapFn.slice(0, worldTapFn.indexOf('\n}'));
  assert.match(worldTap, /if \(rop2EventOwnsTouch\(c, snap\)\) \{[\s\S]{0,400}?verdict = latchRop2TouchPoint\(c, lx, ly, \{ policy \}\)/,
    'the press only stores the point while EventMgr owns the frame');
  assert.match(inputRouterSrc, /function latchRop2TouchPoint\(c, lx, ly, opts\) \{\s*\n\s*return \(c\.setTouchPoint \?\? rop2SetTouchPoint\)\(c\.state\.input\.keyLatch, lx, ly, opts\);/, 'the shared latch delegates to MainFrame_setTouchPoint');
  assert.doesNotMatch(tap, /host\.select\.handlePointer|host\.acquisition\.handlePointer|rop2AdvanceDialogueTap\(|cutDelay\(/,
    'no select / popup / dialogue / delay verdict at tap time');
  assert.match(frameLoopSrc, /function runRop2GameSlice\(c, frameElapsedMs[\s\S]{0,900}?c\.rop2EventTouchFrameHead\(\);[\s\S]{0,300}?const head = beginRop2GameSliceFrame\(c, frameElapsedMs\);/,
    'the frame head consumes it before the VM tick (tickEvent)');
});

test('I11 / S05-13: QuickMenu close discards parked touch via MainFrame_ElementPointXY -> initTouchPoint', (t) => {
  if (BIN) {
    // QuickMenu_Close @0x6f958 tails GameFrame_SetElementFunc @0x432f4
    assert.equal(word(0x6f990), 0xeaff4e57, 'QuickMenu_Close tails GameFrame_SetElementFunc @0x432f4');
    assert.equal(word(0x6f934), 0xeaff4e6e, 'pass OK arm: b GameFrame_SetElementFunc @0x432f4');
    // GameFrame_SetElementFunc @0x432f4 tails MainFrame_ElementPointXY @0x5bec8
    assert.equal(word(0x43378), 0xea0062d2, 'GameFrame_SetElementFunc tails MainFrame_ElementPointXY @0x5bec8');
    // MainFrame_ElementPointXY @0x5bec8 calls MainFrame_initTouchPoint @0x5be94
    assert.equal(word(0x5becc), 0xebfffff0, 'MainFrame_ElementPointXY calls MainFrame_initTouchPoint @0x5be94');
    // initTouchPoint clears _tPointX and _tPointY to -1
    assert.equal(word(0x5beb0), 0xe1c020b0, 'initTouchPoint clears X to -1');
    assert.equal(word(0x5beb4), 0xe1c120b0, 'initTouchPoint clears Y to -1');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  // The element: tap → CLR before the next frame → the parked point is discarded on close
  const content = { items: [], recipes: [], disassembly: [] };
  const world = {
    bag: [1, 2, 102, 84, -1, -1, -1, -1, -1, -1, -1, -1], roster: [], content,
    cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 }, useData: [-1, -1, 0], hero: 0,
  };
  const st = createRoP2QuickMenu();
  assert.equal(openRoP2QuickMenu(st, world, 1), true);
  rop2QuickMenuFrame(st);
  assert.equal(rop2QuickMenuTap(st, 173, 202), true);
  const out = rop2QuickMenuKey(st, -16);
  assert.equal(out.left, true);
  assert.equal(out.worldTap, undefined, 'pending touch is discarded and never forwarded as a world tap');
  assert.deepEqual(st.touch, [-1, -1], 'initTouchPoint clears element touch point to [-1, -1]');

  // Reopen on the same instance: nothing is pending
  assert.equal(openRoP2QuickMenu(st, world, 1), true);
  assert.deepEqual(st.touch, [-1, -1], 'reopen starts with cleared point');
  rop2QuickMenuFrame(st);
  assert.equal(st.loop, 0, 'no stale scroll');

  // The host: no close-transferred tap replay in the quick-menu lane
  assert.doesNotMatch(quickMenuSrc, /rop2QmClosedTap/, 'no close-transferred tap stash in the quick-menu host');
  assert.doesNotMatch(quickMenuSrc, /fromQmClose/, 'no close-transferred router flag in the quick-menu host');
  assert.doesNotMatch(inputRouterSrc, /rop2QmClosedTap|fromQmClose/, 'no close-transferred tap replay in the input router');
});

/* ----------------------------------------------------------------- I12 --- */

test("I12 guest words: the sky-busy head gate returns before any key handling at phase<=2; '#' never sets the skip while loaded", (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x3d2d0, 0xe5d214e0, 'KeyPressed: ldrb r1,[r2,#0x4e0] (sky loaded)'],
    [0x3d2d4, 0xe3510000, 'cmp r1,#0'],
    [0x3d2d8, 0x1a00001b, 'bne → the phase test'],
    [0x3d34c, 0xe5d224e1, 'ldrb r2,[r2,#0x4e1] (phase)'],
    [0x3d350, 0xe3520002, 'cmp r2,#2'],
    [0x3d354, 0x8affffe0, 'bhi → normal handling (phase 3+)'],
    [0x3d358, 0xeaffffdb, 'b → return: phase<=2 ignores the key'],
    [0x3d378, 0xe3550023, "cmp r5,#0x23 ('#')"],
    [0x3d38c, 0xe5d634e0, "'#': ldrb r3,[r6,#0x4e0]"],
    [0x3d390, 0xe3530000, 'cmp r3,#0'],
    [0x3d398, 0x05c63017, 'strbeq r3,[r6,#0x17]: the skip is set only while UNLOADED'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
});

test("I12 the sky ignores '#': a loaded sky at any phase rejects the Pack-2 skip arm; unloaded accepts", () => {
  assert.equal(typeof rop2Sky.rop2SkyIgnoresHash, 'function', 'sky.js exports the KeyPressed sky gate');
  const { rop2SkyIgnoresHash } = rop2Sky;
  for (const phase of [0, 1, 2, 3]) {
    assert.equal(rop2SkyIgnoresHash({ loaded: 1, phase, hold: 0, counter: 0, drawn: null }), true,
      `loaded phase ${phase}: '#' is ignored`);
  }
  assert.equal(rop2SkyIgnoresHash({ loaded: 0, phase: 0xff, hold: 0, counter: 0, drawn: null }), false,
    'freed sky (op25[0]): the arm stays');
  assert.equal(rop2SkyIgnoresHash({ loaded: 0, phase: 0, hold: 0, counter: 0, drawn: null }), false,
    'fresh sky: the arm stays');
  assert.equal(rop2SkyIgnoresHash(null), false, 'no sky cell: the arm stays');
  assert.equal(rop2SkyIgnoresHash(undefined), false);
});

test("I12 wiring: the Pack-2 '#' arm (phone key + right softkey) consults the sky gate before arming skip", () => {
  assert.match(inputRouterSrc, /import \{ rop2SkyIgnoresHash \} from '\.\.\/core\/sky\.js';/, 'the input router imports the sky gate');
  assert.match(inputRouterSrc, /async function rop2MovieSkipArm\(c, snap\) \{[\s\S]{0,800}?rop2SkyIgnoresHash\(c\.rop2\.session\?\.sky\)/,
    "rop2MovieSkipArm checks the gate first (both '#' entries funnel through it)");
});

/* ---------------- P2CI-01/F2: a world tap's OK is refused while latched --- */

test('P2CI-01 world touch vs an occupied GameFrame latch: the Y-then-X move stands, the touch -5 is refused', () => {
  // Map 0 (275x206): showX 0 / showY 97, initial camera (17, 0) — the record's
  // geometry: logical (41,155) lands on the door at world (58,58), event 4.
  const view = rop2MapViewRect(275, 206);
  assert.deepEqual([view.showX, view.showY, view.camX, view.camY], [0, 97, 17, 0]);
  const cursor = cursorInitRoP2(view, -1);
  const camera = { x: view.camX, y: view.camY };
  const world = {
    doors: [{ x: 58, y: 58, w: 20, h: 20, eventId: 4, state: 0 }],
    objects: [], zones: [], edgeMap: [],
  };
  const tap = { g: { titleBannerStep: -1 }, logicalX: 41, logicalY: 155, cursor, camera, view, world, cameraState: 0 };
  const free = resolveWorldTapRoP2(tap);
  assert.equal(free.type, 'hotspot');
  assert.equal(free.eventId, 4);
  assert.deepEqual([free.cursor.x, free.cursor.y], [58, 58]);
  // A held direction (GameFrame_KeyPressed @0x43460 refuses the touch's -5
  // while _iKeyCode is occupied — @0x43468 returns, the store is @0x43478):
  // same move, same camera, checkObject still ran — but move-only, no press.
  const busy = resolveWorldTapRoP2({ ...tap, keyLatched: true });
  assert.equal(busy.type, 'move');
  assert.equal(busy.latchBusy, true);
  assert.deepEqual([busy.cursor.x, busy.cursor.y], [free.cursor.x, free.cursor.y], 'forTouchMoveY/X test the OK latch, not _iKeyCode');
  assert.deepEqual(busy.camera, free.camera);
  assert.equal(busy.hover.latched, true, 'the move tail still ran checkObject');
  assert.equal(busy.hover.eventId, 4);
  // Behind the camera gate the refused touch leaves nothing pending either.
  const gated = resolveWorldTapRoP2({ ...tap, keyLatched: true, cameraState: 2 });
  assert.equal(gated.type, 'move');
  assert.equal(gated.latchBusy, true);
  assert.equal(gated.okPending, undefined, 'the refused -5 never pends (the slot is untouched)');
});

test('P2CI-01 wiring: the world tap threads the latch into the verdict and a refused touch moves without pressing', () => {
  const tapBody = worldInputSrc.slice(
    worldInputSrc.indexOf('async function runRop2WorldTapPress(c, nav, verdict, tapBase, cameraMoved) {'),
    worldInputSrc.indexOf('\n}', worldInputSrc.indexOf('async function runRop2WorldTapPress(c, nav, verdict, tapBase, cameraMoved) {')),
  );
  assert.match(worldInputSrc, /keyLatched: c\.state\.input\.keyLatch\.code !== ROP2_NOKEY/, 'the tap verdict sees the GameFrame latch');
  assert.match(tapBody, /if \(verdict\.latchBusy === true\) \{/, 'the refused touch takes the move-only path');
  assert.match(tapBody, /return 'world:move:latch-busy';/, '... and reports it');
  const busyStart = tapBody.indexOf('if (verdict.latchBusy === true)');
  const busyBlock = tapBody.slice(busyStart, tapBody.indexOf("return 'world:move:latch-busy';", busyStart));
  assert.doesNotMatch(busyBlock, /rop2PublishRoomCursor\(c, nav, 'press'\)|c\.state\.world\.okPending = \{/, 'no OK motion, no dispatch');
});

/* ---------------- F3: keyboard OK runs on the KeyProc frame, not keydown --- */

test('F3 kb-ok-timing: the OK press runs on the KeyProc frame — press+release within one frame is lost, a shut gate keeps it', (t) => {
  if (BIN) {
    assert.equal(word(0x44dc8), 0xea000096, 'case 11 (-5) → Cursor_pressOkKey @0x45028');
    assert.equal(word(0x44eb0), 0xea00005c, "'5' → Cursor_pressOkKey @0x45028");
    assert.equal(word(0x45028), 0xebffaeff, 'bl Cursor_pressOkKey @0x30c2c');
    assert.equal(word(0x450cc), 0xe5823000, 'KeyReleased clears the latch');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  // press → open KeyProc: the press runs, the tail spends it
  const held = createRoP2KeyLatch();
  assert.equal(rop2GameFrameKeyPressed(held, ROP2_KEY.OK, 1000), true);
  assert.equal(rop2GameFrameKeyGate(held, {}), true);
  assert.equal(rop2GameFrameKeyProcTail(held), 'cleared');
  // press + release within one frame: NOKEY at KeyProc — the OK is lost
  const quick = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(quick, ROP2_KEY.OK, 2000);
  rop2GameFrameKeyReleased(quick, { policy: STRICT_ORIGINAL_ROP2_POLICY });
  assert.equal(rop2GameFrameKeyGate(quick, {}), false);
  // gate shut: the OK stays latched for the open frame (never dropped)
  const gated = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(gated, ROP2_KEY.OK, 3000);
  assert.equal(rop2GameFrameKeyGate(gated, { cameraState: 1 }), false);
  assert.equal(gated.code, ROP2_KEY.OK);
  assert.equal(rop2GameFrameKeyGate(gated, { titleBannerStep: 3 }), false);
  assert.equal(gated.code, ROP2_KEY.OK);
  // the host: keydown latches OK for the pump; the pump's KeyProc arm presses
  // and spends; nothing presses at the key event
  assert.match(inputRouterSrc, /c\.canvas\.dataset\.rop2SoftkeyTap = `key:\$\{mapped \?\? event\.key\}:world:latched`;[\s\S]{0,120}?return true;/, 'keydown latches OK like the other arms');
  assert.match(worldInputSrc, /case -5:\s*\n\s*case 0x35:[\s\S]{0,500}?void rop2IdlePressOk\(c\)/, 'the KeyProc frame presses it (case 11)');
  assert.doesNotMatch(worldInputSrc, /world:ok-pending/, 'no immediate press at the key event');
});

/* ---------------- F4: unflagged -999 ani records shadow later hotspots --- */

test('F4 deco-shadow: an unflagged -999 ani record shadows later hotspots in scan order and clears hover', (t) => {
  if (BIN) {
    assert.equal(word(0x6e158), 0xe31a0902, 'loader: tst flag,#0x8000');
    assert.equal(word(0x6e168), 0x059d3018, 'no flag: id -999');
    assert.equal(word(0x6e17c), 0x01c531b4, 'strheq id');
    assert.equal(word(0x30a0c), 0xe3a03b3f, 'checkObject builds 0xfc00');
    assert.equal(word(0x30a10), 0xe2833019, '+ 0x19 = 0xfc19');
    assert.equal(word(0x30a14), 0xe1520003, 'cmp id');
    assert.equal(word(0x30a18), 0x03a03000, 'moveq hover,0');
    assert.equal(word(0x30a20), 0x05c13000, 'strbeq hover');
    assert.equal(word(0x30a24), 0xeaffff49, 'branch out: later sprites/zones shadowed');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  // scene-4 shape at overlapping motions: the deco record first, the event-3
  // hotspot behind it, both under the cursor
  const cursor = { x: 78, y: 112 };
  const deco = { x: 78, y: 112, eventId: -999, enabled: true, rect: { x: -5, y: -5, w: 10, h: 10 } };
  const hot = { x: 80, y: 114, eventId: 3, enabled: true, rect: { x: -4, y: -4, w: 8, h: 8 } };
  const shadowed = hitTestRoP2(cursor, { objects: [deco, hot] });
  assert.deepEqual(
    { latched: shadowed.latched, eventId: shadowed.eventId, kind: shadowed.kind, index: shadowed.index },
    { latched: false, eventId: ROP2_EVENT_NONE, kind: null, index: 0 },
    'the -999 record stops the scan; event 3 never latches',
  );
  const alone = hitTestRoP2(cursor, { objects: [hot] });
  assert.deepEqual([alone.latched, alone.eventId], [true, 3], 'without the deco the hotspot latches');
  const vis = cursorVisualAfterRefreshRoP2({ ...cursorVisualInitRoP2(), hover: 1 }, { edgeDir: ROP2_EDGE_NONE, hover: shadowed }, []);
  assert.equal(vis.hover, 0, 'strbeq @0x30a20 clears hover on the shadow hit');
  // the host list keeps non-event sprites in order as id -999 (current-motion
  // box + shown) instead of skipping them
  assert.match(worldInputSrc, /const eventId = Number\.isInteger\(placed\.eventId\) \? placed\.eventId : ROP2_EVENT_NONE;/);
  assert.doesNotMatch(worldInputSrc, /if \(!Number\.isInteger\(placed\.eventId\)\) continue;/);
});

/* ---------------- F5: SetFirstDraw rescans checkObject on return-to-idle --- */

test('F5 handoff-rescan: the first idle frame re-runs checkObject at the stationary cursor (SetFirstDraw)', async (t) => {
  if (BIN) {
    assert.equal(word(0x4328c), 0xe3a03001, 'SetFirstDraw: mov r3,#1');
    assert.equal(word(0x43290), 0xe5c03004, 'strb [+0x4]');
    assert.equal(word(0x4590c), 0xeb00af41, 'bl SM_PlayBg(1)');
    assert.equal(word(0x45910), 0xebffab79, 'bl Cursor_checkObject');
    assert.equal(word(0x4592c), 0xe5c03004, 'clear [+0x4]');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  const { cursorHandoffRescanRoP2 } = await import("../../../src/packs/rop2/domain/cursor.js");
  assert.equal(typeof cursorHandoffRescanRoP2, 'function', 'the stationary checkObject-only rescan');
  // scene 0 event 1 at sprite 1, cursor (109,107): pre-event the hotspot
  // latches; after function 2 empties its box the rescan misses — unmoved.
  const cursor = { x: 109, y: 107, edgeDir: ROP2_EDGE_NONE, eventId: 1 };
  const live = { objects: [{ x: 122, y: 117, eventId: 1, enabled: true, rect: { x: -20, y: -15, w: 30, h: 25 } }] };
  const hit = cursorHandoffRescanRoP2(cursor, live);
  assert.deepEqual([hit.hover.latched, hit.hover.eventId, hit.cursor.eventId], [true, 1, 1]);
  const consumed = { objects: [{ x: 122, y: 117, eventId: 1, enabled: true, rect: { x: 0, y: 0, w: 0, h: 0 } }] };
  const miss = cursorHandoffRescanRoP2(cursor, consumed);
  assert.deepEqual([miss.hover.latched, miss.cursor.eventId], [false, ROP2_EVENT_NONE]);
  assert.deepEqual([miss.cursor.x, miss.cursor.y], [109, 107], 'no cursor move');
  assert.equal(miss.edgeDir, ROP2_EDGE_NONE, 'no edge re-run');
  const vis = cursorVisualAfterRefreshRoP2({ ...cursorVisualInitRoP2(), hover: 1 }, miss, []);
  assert.equal(vis.hover, 0, 'the stuck highlight clears on the first idle frame');
  // the pump runs it on idle room slices and publishes the visual result
  assert.match(frameLoopSrc, /const rescanned = c\.rop2\.cursorHandoffRescan\?\.\(nav\.cursor, c\.rop2WorldData\(\)\);/);
  assert.match(frameLoopSrc, /c\.rop2PublishRoomCursor\(nav, 'refresh', \{\s*\n\s*refreshed: \{ edgeDir: rescanned\.edgeDir, hover: rescanned\.hover, objectOnly: true \},\s*\n\s*\}\);/);
});

/* -------- F7: a parked point dies on the menu/quickmenu/quicksave frame --- */

test('F7 parked-touch: a point parked under one owner dies on the menu/quickmenu/quicksave frame (never leaks to the resume path)', (t) => {
  if (BIN) {
    assert.equal(word(0x63e44), 0xebffe045, 'MenuFrame_Render: bl isTouchState');
    assert.equal(word(0x63324), 0xeaffe2da, 'checkTouchPoint tails to initTouchPoint (clears even on a miss)');
    assert.equal(word(0x5be2c), 0xe35c0000, 'setTouchPoint: pending-x test');
    assert.equal(word(0x5be30), 0xc12fff1e, 'x > 0: the new press drops');
    assert.equal(word(0x5be34), 0xe1c200b0, 'store X');
    assert.equal(word(0x5be40), 0xe1c310b0, 'store Y');
    // QuikSave_Render @0x465e4: ProcessSave @0x465f0 FIRST, then the pending
    // point (@0x46654 isTouchState -> @0x46670 QuikSave_checkTouchPoint), so
    // the consume uses the post-ProcessSave step.
    assert.equal(word(0x465f0), 0xebffffc7, 'QuikSave_Render: bl SysMenu_ProcessSave @0x46514');
    assert.equal(word(0x46654), 0xeb005641, 'QuikSave_Render: bl MainFrame_isTouchState @0x5bf60');
    assert.equal(word(0x46670), 0xeafffd00, 'QuikSave_Render: b QuikSave_checkTouchPoint @0x45a78');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  // tap while a select owns input (parked), short menu opens before the next
  // frame: the menu frame consumes-or-clears it exactly once — the resumed
  // select never sees it.
  const latch = createRoP2KeyLatch();
  assert.equal(rop2SetTouchPoint(latch, 120, 200), true);
  assert.deepEqual(rop2TakeTouchPoint(latch), { x: 120, y: 200 }, 'the owning frame takes it');
  assert.equal(rop2TakeTouchPoint(latch), null, 'exactly once — nothing leaks to the resume path');
  // S10-05: GameMenu_Process @0x45988 is a bare `bx lr`; the notebook frame consumes the parked
  // point in its Render TAIL (GameMenu_Render @0x49928/@0x4993c), i.e. right after the scheduled
  // paint (rop2MenuRenderTailTouch), exactly once — still never leaking to the resume path.
  const menuTailStart = inputRouterSrc.indexOf('async function rop2MenuRenderTailTouch(c) {');
  const menuTail = inputRouterSrc.slice(menuTailStart, inputRouterSrc.indexOf('\n}', menuTailStart));
  assert.ok(menuTailStart > 0, 'rop2MenuRenderTailTouch found');
  assert.match(
    menuTail,
    /const parked = rop2TakeTouchPoint\(c\.state\.input\.keyLatch\);/,
    'menu frames consume the parked point (Render tail)',
  );
  assert.match(
    frameLoopSrc,
    /c\.rop2RepaintScheduled\(\)\s*\n\s*\.then\(\(\) => c\.rop2MenuRenderTailTouch\(\)\)/,
    'the tail runs after the scheduled paint of the same frame',
  );
  const qm = frameLoopSrc.indexOf('if (c.state.qm.active?.open) {');
  assert.ok(qm >= 0);
  const save = frameLoopSrc.indexOf('if (c.state.save.worldSaveStep !== 0) {');
  assert.ok(save > qm);
  const qmSliceStart = frameLoopSrc.indexOf('function runRop2QuickMenuSlice(c, frameHeadAt) {');
  const qmSlice = frameLoopSrc.slice(qmSliceStart, frameLoopSrc.indexOf('\n}', qmSliceStart));
  assert.match(qmSlice, /rop2TakeTouchPoint\(c\.state\.input\.keyLatch\);/, 'quickmenu frames consume the parked point');
  assert.ok(save >= 0);
  const saveSliceStart = frameLoopSrc.indexOf('function runRop2WorldSaveSlice(c) {');
  const saveBranch = frameLoopSrc.slice(saveSliceStart, frameLoopSrc.indexOf('\n}', saveSliceStart));
  assert.doesNotMatch(saveBranch, /rop2TakeTouchPoint\(c\.state\.input\.keyLatch\);/,
    'S22-11: the save branch does NOT consume before SysMenu_ProcessSave');
  const advance = frameLoopSrc.indexOf('const worldSaveTimerPolled = c.rop2WorldSaveAdvance();');
  assert.ok(advance >= 0);
  const saveFrame = frameLoopSrc.slice(advance, advance + 800);
  assert.match(saveFrame, /c\.rop2CollectionSaveAdvance\(\);[\s\S]{0,400}?c\.rop2SaveTouchFrameHead\(\);/,
    'S22-11: the quicksave point is consumed after ProcessSave (QuikSave_Render @0x465f0 then @0x46654)');
  const helper = inputRouterSrc.slice(
    inputRouterSrc.indexOf('function rop2SaveTouchFrameHead(c) {'),
    inputRouterSrc.indexOf('function ignoreRop2PreSavedSaveTouch(c) {'),
  );
  assert.match(helper, /rop2TakeTouchPoint\(c\.state\.input\.keyLatch\);[\s\S]{0,700}?c\.rop2WorldSaveModalInput\(\);/,
    'the owner frame takes the stored point and evaluates QuikSave_KeyPressed at the post-save step');
});

test('S05-01: MainFrame_setTouchPoint @0x5be18 parks idle points; GameFrame_Process @0x458b4 consumes before KeyProc', (t) => {
  if (BIN) {
    assert.equal(word(0x5be2c), 0xe35c0000, 'setTouchPoint: cmp ip,#0');
    assert.equal(word(0x5be30), 0xc12fff1e, 'x > 0: bxgt lr (refuse second press)');
    assert.equal(word(0x5be34), 0xe1c200b0, 'store X');
    assert.equal(word(0x5be40), 0xe1c310b0, 'store Y');
    assert.equal(word(0x458d8), 0xeb0059a0, 'GameFrame_Process: bl isTouchState @0x5bf60');
    assert.equal(word(0x458e4), 0xebfffd14, 'GameFrame_Process: bl KeyProc @0x44d3c (after touch)');
    assert.equal(word(0x45934), 0xebfff548, 'touch branch: bl checkTouchPoint @0x42e5c');
    assert.equal(word(0x42ddc), 0xe3a00031, 'selectQuickMenu cell 0: mov r0, #0x31');
    assert.equal(word(0x42e04), 0xe3a00033, 'selectQuickMenu cell 1: mov r0, #0x33');
    assert.equal(word(0x42e1c), 0xe3a00037, 'selectQuickMenu cell 2: mov r0, #0x37');
    assert.equal(word(0x42e34), 0xe3a00039, 'selectQuickMenu cell 3: mov r0, #0x39');
    assert.equal(word(0x42d9c), 0xe3a00030, 'selectQuickMenu cell 4: mov r0, #0x30');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  const latch = createRoP2KeyLatch();
  assert.equal(rop2SetTouchPoint(latch, 100, 150), true, 'first press is stored');
  assert.equal(rop2SetTouchPoint(latch, 120, 160), false, 'second press with x>0 is refused');
  assert.deepEqual(latch.touch, { x: 100, y: 150 }, 'first point preserved');

  // S22-01 / S05-V02: MainFrame_setTouchPoint @0x5be18 x == 0 allows replacement
  withStrictOriginalPolicy(() => {
    const latchZero = createRoP2KeyLatch();
    assert.equal(rop2SetTouchPoint(latchZero, 0, 150), true, 'first press at x=0');
    assert.equal(rop2SetTouchPoint(latchZero, 120, 160), true, 'replacement permitted when pending x == 0');
    assert.deepEqual(latchZero.touch, { x: 120, y: 160 });
  });
  assert.deepEqual(rop2TakeTouchPoint(latch), { x: 100, y: 150 }, 'consumed at frame head');
  assert.equal(rop2TakeTouchPoint(latch), null);

  // Mixed touch/key regression: Up1000/release, first quick-cell touch1060 at (60,370), Up1180
  const mixedLatch = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(mixedLatch, ROP2_KEY.UP, 1000);
  rop2GameFrameKeyReleased(mixedLatch);
  assert.equal(mixedLatch.bKey, ROP2_KEY.UP);
  assert.equal(mixedLatch.beforeTime, 1000);

  const hit = hitTestRoP2IdleBottom(60, 370, ROP2_HUD_DESCRIPTOR);
  assert.deepEqual(hit, { key: '1', action: 'cursor-reset' });
  const nativeKey = hit.key === 'CLR' ? ROP2_KEY.CLR : (hit.key === '*' ? ROP2_KEY.STAR : (0x30 + Number(hit.key)));
  assert.equal(nativeKey, 49);
  assert.equal(rop2GameFrameKeyPressed(mixedLatch, nativeKey, 1060), true);
  assert.equal(mixedLatch.bKey, 49, 'bKey updated to 49 after touch');
  assert.equal(mixedLatch.beforeTime, 1060, 'beforeTime updated to 1060');
  assert.equal(mixedLatch.doubleClick, false, 'doubleClick is 0');

  // KeyProc tail clears code to NOKEY
  rop2GameFrameKeyProcTail(mixedLatch);
  assert.equal(mixedLatch.code, ROP2_NOKEY);

  // Up pressed at 1180ms: doubleClick must NOT be armed
  rop2GameFrameKeyPressed(mixedLatch, ROP2_KEY.UP, 1180);
  assert.equal(mixedLatch.doubleClick, false, 'doubleClick is NOT armed because bKey was 49');
  const step = rop2CursorMoveStep(mixedLatch, 0, 1180);
  assert.equal(step.delta, -6, 'moves standard step (-6), not jump (-40)');
  assert.equal(step.motion, null, 'no jump motion');

  // All idle zones map to deferred keys
  for (const zone of ROP2_HUD_DESCRIPTOR.idleZones) {
    const k = zone.key === 'CLR' ? ROP2_KEY.CLR : (zone.key === '*' ? ROP2_KEY.STAR : (0x30 + Number(zone.key)));
    assert.ok(ROP2_GF_DEFERRED_KEYS.has(k), `zone key ${zone.key} (${k}) in ROP2_GF_DEFERRED_KEYS`);
  }

  assert.match(inputRouterSrc, /verdict = latchRop2TouchPoint\(c, lx, ly, \{ policy \}\) \? 'room:touch-pending' : 'room:touch-dropped';/);
  assert.match(frameLoopSrc, /c\.rop2WorldTouchFrameHead\(\);[\s\S]{0,400}?c\.rop2GameFrameKeyProcFrame\(animSnap\);/);
  assert.match(inputRouterSrc, /const latched = rop2GameFrameKeyPressed\(c\.state\.input\.keyLatch, nativeKey, readRop2WallMs\(c\), readRop2WallMs\(c\)\);/);
});

test('S05-05: Touch OK posts -5 to GameFrame latch, breaking direction double-press chain', (t) => {
  if (BIN) {
    assert.equal(word(0x42f6c), 0xe3e00004, 'checkTouchPoint: mvn r0,#4 (-5)');
    assert.equal(word(0x434bc), 0xe5823000, 'KeyPressed: str r3,[r2] (save _iBKeyCode)');
    assert.equal(word(0x434c4), 0xe1c140f0, 'KeyPressed: strd r4,r5,[r1] (save _lBeforClickTime)');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  const latch = createRoP2KeyLatch();
  // Up pressed at t=1000ms
  assert.equal(rop2GameFrameKeyPressed(latch, -3, 1000), true); // -3 is UP
  assert.equal(latch.bKey, -3);
  assert.equal(latch.doubleClick, false);
  rop2GameFrameKeyReleased(latch);

  // Room tap at t=1060ms posts OK (-5)
  assert.equal(rop2GameFrameKeyPressed(latch, ROP2_KEY.OK, 1060), true);
  assert.equal(latch.bKey, ROP2_KEY.OK, 'bKey updated to -5');
  rop2GameFrameKeyReleased(latch, { policy: STRICT_ORIGINAL_ROP2_POLICY });

  // Up pressed again at t=1180ms (within 180ms of first Up, but intervening tap broke chain)
  assert.equal(rop2GameFrameKeyPressed(latch, -3, 1180), true);
  assert.equal(latch.doubleClick, false, 'doubleClick is NOT armed because bKey was -5');

  // Verify the world-input host wires rop2GameFrameKeyPressed into handleRoP2WorldTap
  assert.match(worldInputSrc, /rop2GameFrameKeyPressed\(c\.state\.input\.keyLatch, ROP2_KEY\.OK, performance\.now\(\), performance\.now\(\)\);/);
});

test('S05-07: Map-title banner routes touch through EventMgr_checkTouchPoint and accepts SKIP softkey', (t) => {
  if (BIN) {
    // EventMgr_checkTouchPoint @0x39b04 calls MainFrame_checkPointSoftKey @0x5bb2c
    assert.equal(word(0x39b64), 0xeb0087f0, 'checkTouchPoint calls checkPointSoftKey @0x5bb2c');
    // MainFrame_checkPointSoftKey @0x5bb84 posts '#' (0x23) for right softkey
    assert.equal(word(0x5bb84), 0xe3a00023, 'checkPointSoftKey posts # (0x23) for right softkey');
    // EventMgr_KeyPressed @0x3d378 handles '#' by setting skip = 1 ([r6, #0x17])
    assert.equal(word(0x3d378), 0xe3550023, 'EventMgr_KeyPressed tests # (0x23)');
    // EventMgr_movieSkip @0x3b620 frees title image and sets titleBannerStep to -1
    assert.equal(word(0x3b620), 0xeb0021b9, 'movieSkip frees title image @0x43d0c');
    assert.equal(word(0x3b630), 0xe5c32370, 'movieSkip stores -1 to em+0x370');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  // EventMgr owns touch during title wait. S17-R3-02 made the terminal waits
  // conditional (they belong to EventMgr only once the free frame painted),
  // so the invariant is now: the only unconditional non-owner is minigame and
  // 'title' never appears in this predicate.
  const ownsStart = inputRouterSrc.indexOf('function rop2EventOwnsTouch(c, snap) {');
  const ownsMatch = inputRouterSrc.slice(ownsStart, inputRouterSrc.indexOf('\n}', ownsStart));
  assert.ok(ownsStart > 0, 'rop2EventOwnsTouch body found');
  assert.match(ownsMatch, /if \(snap\.wait === 'minigame'\) return false;/,
    'rop2EventOwnsTouch keeps minigame as the unconditional non-owner');
  assert.doesNotMatch(ownsMatch, /snap\.wait === 'title'/,
    'rop2EventOwnsTouch does not exclude title wait');
  // Off-softkey touch during title wait reports banner refusal without ticking banner
  assert.match(inputRouterSrc, /if \(snap\.wait === 'title'\) \{[\s\S]*?c\.rop2PublishWorldGate\('banner'\);[\s\S]*?return 'consume-gated:banner';/,
    'rop2EventTouchFrame handles off-softkey banner refusal');
  // routeRoP2LogicalTap does not swallow title touches before event routing
  assert.doesNotMatch(inputRouterSrc, /if \(snap\.wait === 'title'\) \{[\s\S]{0,100}worldInputEnabledRoP2/,
    'routeRoP2LogicalTap no longer swallows title banner touch ahead of EventMgr');
});

test('S05-11: Keyboard OK is armed in GameFrame_KeyProc before room animation tick and completes on frame 4', (t) => {
  if (BIN) {
    // GameFrame_Process @0x458b4 runs GameFrame_KeyProc @0x458e4
    assert.equal(word(0x458e4), 0xebfffd14, 'GameFrame_Process calls GameFrame_KeyProc @0x458e4');
    // GameFrame_Render @0x45858 runs Map_drawMap @0x5fc0c
    assert.equal(word(0x45858), 0xeb006612, 'GameFrame_Render calls Map_drawMap @0x45858');
    // Map_drawMap calls Cursor_drawCursor @0x5f6e4
    assert.equal(word(0x5f6e4), 0xebff45f3, 'Map_drawMap calls Cursor_drawCursor @0x5f6e4');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  // In the idle GameFrame owner slice, rop2GameFrameKeyProcFrame must run BEFORE rop2.advanceRoomTick()
  const keyProcIdx = frameLoopSrc.indexOf('c.rop2GameFrameKeyProcFrame(animSnap);');
  const advanceTickAfterKeyProc = frameLoopSrc.indexOf('rop2.advanceRoomTick();', keyProcIdx);
  assert.ok(keyProcIdx > 0, 'rop2GameFrameKeyProcFrame present');
  assert.ok(advanceTickAfterKeyProc > keyProcIdx, 'KeyProc runs BEFORE advanceRoomTick in rop2GameSlice idle branch');
});

test('S05-14: GameFrame_drawTimer @0x457b4..0x457b8 invokes GameFrame_KeyReleased on timerAlarm', (t) => {
  if (BIN) {
    // GameFrame_drawTimer alarm path:
    // 0x457b0: bl EventMgr_dispatchEvent (0x3f938)
    assert.equal(word(0x457b0), 0xebffe860, 'bl EventMgr_dispatchEvent @0x3f938');
    // 0x457b4: mvn r0, #4 (-5)
    assert.equal(word(0x457b4), 0xe3e00004, 'mvn r0, #4 (-5)');
    // 0x457b8: bl GameFrame_KeyReleased (0x45068)
    assert.equal(word(0x457b8), 0xebfffe2a, 'bl GameFrame_KeyReleased @0x45068');
    // 0x457bc: strb r5, [r6] (tickAlarmEventId = -1)
    assert.equal(word(0x457bc), 0xe5c65000, 'strb tickAlarmEventId = -1');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  // Unit parity: latch clearing on timerAlarm
  const latch = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(latch, -3, 1000); // UP pressed
  latch.ctime = 600; // held past 500ms
  latch.fastMotion = true;
  assert.equal(latch.code, -3);
  assert.equal(latch.fastMotion, true);

  // When timer alarm fires, GameFrame_KeyReleased is invoked
  rop2GameFrameKeyReleased(latch);
  assert.equal(latch.code, ROP2_NOKEY, 'cleared to NOKEY');
  assert.equal(latch.ctime, 0, 'ctime reset to 0');
  assert.equal(latch.fastMotion, false, 'fastMotion cleared');

  // Retired broken pin (host-stack onTimerAlarm wiring): behaviour covered by rop2-host-stack.test.js (installRop2HostStack installs and invokes onTimerAlarm) and the latch assertions above.
});

test('S05-15: Event conditions 1 and 11 evaluate liveCursorType (foot type 2 bypasses item branches)', async (t) => {
  if (BIN) {
    // EventMgr_onConditions case 1 calls Cursor_getCursorType @0x303b0
    assert.equal(word(0x3f2a8), 0xebffc440, 'case 1 calls Cursor_getCursorType');
    // EventMgr_onConditions case 11 calls Cursor_getCursorType @0x303b0
    assert.equal(word(0x3f43c), 0xebffc3db, 'case 11 calls Cursor_getCursorType');
    assert.equal(word(0x3f444), 0xe3500401, 'case 11 checks cursor type == 1');
    // Cursor_checkObject calls Cursor_changeFootCursor @0x30108 on open door
    assert.equal(word(0x30c08), 0xebfffd3e, 'Cursor_checkObject calls Cursor_changeFootCursor');
    // Cursor_doingOkKey dispatches door event
    assert.equal(word(0x30e1c), 0xeb003af1, 'Cursor_doingOkKey calls checkAndDoEvent');
    // EventMgr_setItemScript @0x3b050 (opcode 30) calls Cursor_setItemCursor(-1, 0)
    assert.equal(word(0x3b078), 0xebffd480, 'opcode 30 calls Cursor_setItemCursor(-1, 0)');
    // Cursor_setItemCursor(-1) disarm sequence:
    assert.equal(word(0x302ac), 0xe5d32012, 'setItemCursor loads type at +0x12');
    assert.equal(word(0x302b0), 0xe3520001, 'setItemCursor compares type == 1');
    assert.equal(word(0x302b4), 0x03a02000, 'setItemCursor moveq r2, #0');
    assert.equal(word(0x302b8), 0x05c32012, 'setItemCursor strbeq r2, [+0x12]');
    assert.equal(word(0x302c0), 0xe3520002, 'setItemCursor compares type == 2 (foot)');
    assert.equal(word(0x302c8), 0xe5d32019, 'setItemCursor loads savedType at +0x19');
    assert.equal(word(0x302cc), 0xe3520001, 'setItemCursor compares savedType == 1');
    assert.equal(word(0x302d0), 0x03a02000, 'setItemCursor moveq r2, #0');
    assert.equal(word(0x302d4), 0x05c32019, 'setItemCursor strbeq r2, [+0x19]');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  // Session VM parity with item equipped
  const session = new RoP2GameSession({
    maps: new Map(), sprites: [], gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.cursorType = 1;
  session.game.useData = [104, 0, -1];

  // Default / equipped mode: cond 1(1) and cond 11(104) are true
  assert.equal(session.evaluateCondition({ code: 1, operands: Uint8Array.from([1]), offset: 0 }, 3), true);
  assert.equal(session.evaluateCondition({ code: 11, operands: Uint8Array.from([104]), offset: 0 }, 3), true);

  // When hovering on open door, liveCursorType becomes 2 (foot)
  session.game.liveCursorType = 2;
  assert.equal(session.evaluateCondition({ code: 1, operands: Uint8Array.from([1]), offset: 0 }, 3), false,
    'cond 1(1) is false under live foot cursor (type 2 !== 1)');
  assert.equal(session.evaluateCondition({ code: 11, operands: Uint8Array.from([104]), offset: 0 }, 3), false,
    'cond 11(104) is false under live foot cursor (type 2 !== 1)');

  // Moving off door restores liveCursorType to 1
  session.game.liveCursorType = 1;
  assert.equal(session.evaluateCondition({ code: 1, operands: Uint8Array.from([1]), offset: 0 }, 3), true);
  assert.equal(session.evaluateCondition({ code: 11, operands: Uint8Array.from([104]), offset: 0 }, 3), true);

  // Verify the world-input host wires liveCursorType sync in rop2RunWorldOkDone
  assert.match(worldInputSrc, /session\.game\.liveCursorType\s*=\s*liveCursor\.type;/);

  if (!HAVE_ASSETS2) return;

  // Real boot execution of shipped scene-0 event1 acquire coin -> equip -> event13 consume -> cursor publication -> event14 acquires box 2
  const renderer = {
    ctx: {
      canvas: { width: 240, height: 400 },
      save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {},
      fillRect() {}, clearRect() {}, rect() {}, arc() {}, closePath() {},
      drawImage() {}, fillText() {}, measureText() { return { width: 10 }; },
      setTransform() {}, resetTransform() {}, clip() {},
      translate() {}, scale() {}, rotate() {}, setLineDash() {},
      moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {}, ellipse() {},
      createPattern() { return null; },
      createLinearGradient() { return { addColorStop() {} }; },
    },
    async loadImage(imgSrc) {
      return { __id: imgSrc, width: 10, height: 10, px: new Uint8ClampedArray(400) };
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => JSON.parse(fs.readFileSync(path.join(ASSETS2, name), 'utf8')),
    href: 'http://localhost/?game=2',
    setStatus: () => {},
  });
  boot.enterScene(0);
  const s = boot.session;
  const drain = () => {
    for (let n = 0; n < 9000; n += 1) {
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'popup') s.dismissPopup();
      else if (s.wait === 'select') s.respondSelect(0);
      else if (s.wait === null && s.funcQueue.length === 0) break;
      else s.tick();
    }
  };
  drain();
  boot.setRoomCursorGate(() => true);
  boot.setRoomCursor({ sceneId: 0, x: 100, y: 100, verb: 'init' });

  // 1. Shipped event 1 acquires coin 0
  s.dispatchEvent(1, 1);
  drain();
  assert.deepEqual(s.game.itemSlots, [0], 'coin 0 acquired via shipped event 1');

  // 2. Equip coin 0
  s.selectUseSlot(0);
  assert.equal(s.game.cursorType, 1, 'cursor armed to 1');
  assert.equal(s.game.liveCursorType, 1, 'live cursor is 1');
  assert.equal(boot.roomCursorVisual().type, 1, 'boot roomCursor visual type is 1');
  assert.equal(s.evaluateCondition({ code: 11, operands: Uint8Array.from([0]), offset: 0 }, 13), true,
    'cond 11 matches coin 0 when armed');

  // 3. Shipped event 13 consumes coin 0 via opcode 30 (removeItemRoP2 @0x3b078)
  s.dispatchEvent(2, 13);
  drain();
  assert.deepEqual(s.game.itemSlots, [], 'inventory empty after event 13 consumption');
  assert.equal(s.game.cursorType, 0, 'cursorType reset to 0');
  assert.equal(s.game.liveCursorType, 0, 'liveCursorType reset to 0');
  assert.equal(boot.roomCursorVisual().type, 0, 'visual type disarmed to 0 via production listener');
  assert.deepEqual(s.game.useData, [-1, -1, -1], 'useData cleared');

  // 4. The production first-draw rescan/publication lanes over the real boot.
  const { cursorHandoffRescanRoP2 } = await import("../../../src/packs/rop2/domain/cursor.js");
  await boot.renderRoom();
  const c = {
    canvas: { dataset: {}, width: 240, height: 400 },
    renderer,
    gate: { isCurrent: () => true },
    token: 'rop2-native-p1',
    patchPolicy: null,
    state: createRop2HostState(),
    publishRop2BandAudit: () => {},
    drainRop2Audio: () => {},
    rop2Status: () => {},
    rop2PublishWaitState: () => {},
    rop2VmFn: (name) => {
      const fn = boot.session[name];
      if (typeof fn !== 'function') throw new Error(`rop2 host seam MISSING: session.${name}`);
      return fn;
    },
    rop2: boot,
  };
  c.state.session.gameStarted = true;
  c.state.session.host = {
    audio: { handle: () => {}, noteGesture: () => {} },
    gameover: { status: () => ({ mounted: false }), stepFrame: () => {} },
    credits: { status: () => ({ mounted: false }), stepFrame: () => {} },
    title: { status: () => ({ mounted: false }), tick: () => {}, paint: () => {} },
    select: { tick: () => {}, invalidate: () => {} },
    acquisition: { tick: () => {}, invalidate: () => {} },
    saves: {},
  };
  c.state.session.collectionHub = { tick: () => {}, status: () => ({ mounted: false }) };
  c.state.menu.active = { isOpen: () => false };
  c.state.qm.active = { open: false };
  c.rop2.cursorHandoffRescan = (cursor, world) => cursorHandoffRescanRoP2(cursor, world);
  createRop2WorldInputHost(c);
  createRop2SaveFlowsHost(c);
  createRop2RunLifecycleHost(c);
  createRop2MinigamesHost(c);
  createRop2FrameLoopHost(c);
  createRop2InputRouterHost(c);

  const productionWorldData = c.rop2WorldData();
  assert.equal(productionWorldData.objects.length, 5, 'production rop2WorldData in scene 0 contains 5 objects');

  c.state.world.firstDrawPending = true;
  c.state.world.nav = {
    mapId: 0,
    cursor: { x: 100, y: 100, edgeDir: ROP2_EDGE_NONE, eventId: ROP2_EVENT_NONE },
    hover: { latched: false, eventId: ROP2_EVENT_NONE, kind: 'none', index: -1 },
  };
  assert.equal(c.rop2GameSlice(), true, 'the idle GameFrame slice runs the production rescan');

  assert.equal(c.state.world.firstDrawPending, false, 'afterFirstDraw.pending is false');
  assert.equal(boot.roomCursorVisual().type, 0, 'visual remains inspect (0) after first-draw rescan');
  assert.equal(s.game.liveCursorType, 0, 'liveCursorType remains inspect (0)');
  assert.equal(s.game.cursorType, 0, 'cursorType remains inspect (0)');

  // 5. Dispatch shipped event 14 and assert inventory gains box 2
  s.dispatchEvent(1, 14);
  drain();
  assert.deepEqual(s.game.itemSlots, [2], 'afterEvent14.inventory gains box 2');

  // 6. Foot restoration under item consumption:
  // Equip item 5 while standing, then move onto open door (type 2, savedType 1)
  s.game.itemSlots = [5];
  s.selectUseSlot(0);
  assert.equal(boot.roomCursorVisual().type, 1, 'equipped item 5');

  s.game.doors[0].state = 1; // door unlocked
  boot.setRoomCursor({
    sceneId: 0,
    x: 65,
    y: 70,
    verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0 } },
    doors: s.game.doors,
  });
  assert.equal(boot.roomCursorVisual().type, 2, 'cursor becomes foot');
  assert.equal(boot.roomCursorVisual().savedType, 1, 'savedType is 1 under foot');
  assert.equal(s.game.liveCursorType, 2, 'liveCursorType is 2 under foot');

  // Event consumes item 5 while on foot
  s.execute({ id: 0 }, { opcode: 30, operands: [5], offset: 0 });
  assert.equal(boot.roomCursorVisual().type, 2, 'cursor remains foot while on door');
  assert.equal(boot.roomCursorVisual().savedType, 0, 'savedType reset from 1 to 0 under foot');
  assert.equal(s.game.liveCursorType, 2, 'liveCursorType remains 2 under foot');

  // Step off foot: cursorSetBefore restores savedType (0)
  boot.setRoomCursor({
    sceneId: 0,
    x: 100,
    y: 100,
    verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: {} },
    doors: s.game.doors,
  });
  assert.equal(boot.roomCursorVisual().type, 0, 'restores to inspect cursor (0), not stale item (1)');
  assert.equal(s.game.liveCursorType, 0, 'liveCursorType restored to 0');
});

test('S05-V03: GameFrame_KeyPressed / KeyReleased never clears _isDoubleClick once set', (t) => {
  if (BIN) {
    // GameFrame_KeyPressed @0x4350c..0x43518 sets _isDoubleClick = 1
    assert.equal(word(0x43518), 0xe5c10000, 'KeyPressed sets _isDoubleClick');
    // GameFrame_KeyReleased @0x45068 clears key, ctime, fast motion, but never _isDoubleClick
    assert.equal(word(0x4509c), 0x15c32000, 'KeyReleased clears fast motion byte');
    assert.equal(word(0x450a8), 0xe1c300f0, 'KeyReleased clears ctime strd');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  const latch = createRoP2KeyLatch();
  // Up pressed at 1000ms
  rop2GameFrameKeyPressed(latch, -3, 1000);
  // Up released at 1020ms
  rop2GameFrameKeyReleased(latch);

  // Up pressed again at 1101ms (within 199ms window) -> doubleClick = true
  rop2GameFrameKeyPressed(latch, -3, 1101);
  assert.equal(latch.doubleClick, true, 'doubleClick armed by quick second press');

  // Released at 1110ms before frame processing
  rop2GameFrameKeyReleased(latch, { policy: STRICT_ORIGINAL_ROP2_POLICY });
  assert.equal(latch.doubleClick, true, 'doubleClick survives KeyReleased (original bug)');

  // Different key (e.g. Right) pressed much later at 5000ms
  rop2GameFrameKeyPressed(latch, -4, 5000);
  assert.equal(latch.doubleClick, true, 'doubleClick survives different key press');

  // Consumed by rop2CursorMoveStep (dir: 0=UP, 1=DOWN, 2=LEFT, 3=RIGHT)
  const step = rop2CursorMoveStep(latch, 3, 5000);
  assert.equal(step.delta, 40, 'jumps 40px using stale doubleClick flag');
  assert.equal(step.motion?.act, 3, 'motion act 3 jump');
  assert.equal(latch.doubleClick, false, 'cleared once consumed');
});
});
