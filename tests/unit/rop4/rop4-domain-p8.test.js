// Consolidated unit suite (5 source files): tests/unit/rop4/rop4-domain-p8.test.js
import { describe as __suiteDescribe } from 'node:test';
import { condFuncRefs, resolveEvtIdx } from '../../../src/packs/rop4/core/events.js';
import { findOp80Targets } from '../../../src/packs/rop4/core/map-file.js';
import { FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/core/opcode.js';
import { createRoP4PatchPolicy } from '../../../src/packs/rop4/core/patches/policy.js';
import { loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { decodeRoP4MapFile } from '../../../src/packs/rop4/core/scene.js';
import { createTitleFlow, ROP4_MENUFRAME_ENTRIES, ROP4_TITLE_ROW_TARGETS } from '../../../src/packs/rop4/core/titleflow.js';
import { CONTROLS_ROP4 } from '../../../src/packs/rop4/render/controls.js';
import { ROP4_GAMEOVER_DEF_ASSET, ROP4_GAMEOVER_IMG_ASSET } from '../../../src/packs/rop4/render/endingscreen.js';
import { childPixelIndex, decodeChild, decodeChildToRgba, decodeContainer } from '../../../src/packs/rop4/render/image-codec.js';
import { expandStagedChild, loadScenePixels, loadUiImageGroup, minigameUiAssets, qteUiAssets, resolveControlWireArt, resolveUiSurfacePixels, ROP4_GAMEFRAME_PRERENDER_ADDR, ROP4_IMAGE_ASSET_FORMAT, ROP4_LOCK_CONTAINER_IMMS, ROP4_LOCK_INIT_ADDR, ROP4_LOCK_STRIP_CONTAINER, ROP4_LOCK_STRIP_LOAD_SITES, ROP4_MICROSCOPE_LOAD_SITE, ROP4_MINIGAME_PANEL_ASSET, ROP4_MINIGAME_PANEL_BG_CHILD, ROP4_MINIGAME_RENDER_ADDR, ROP4_MINIGAME_SPR_IMAGE, ROP4_POSTRENDER_ADDR, ROP4_QTE_CARD_IDS, ROP4_QTE_CARD_SHELL, ROP4_QTE_DRAW_ADDR, ROP4_QTE_DRAW_CALLSITE, ROP4_QTE_FX_IMAGE, ROP4_SP_DRAW_SPRITE_AUTO_ADDR, ROP4_SP_LOAD_SPRITE_RES_ADDR, ROP4_UI_AFTER_ROOM_CALLSITE, ROP4_UI_AFTER_ROOM_Z, ROP4_UI_DRAW_FN_ADDR, ROP4_UI_DRAW_SINGLE_ADDR, ROP4_UI_DRAW_SUBMENU_ADDR, ROP4_UI_DRAW_SUBMENU_CALLER, ROP4_UI_IMAGES_FORMAT, ROP4_UI_OVERLAY_FORMAT, ROP4_UI_POS_ADDR, ROP4_UI_POS_CALLSITES, ROP4_UI_POS_VENEER, ROP4_UI_WIRE_DEF_BASE, ROP4_UI_WIRE_DEF_SITES, ROP4_UI_WIRE_DRAW_CALLSITE, ROP4_UI_WIRE_IMAGE, ROP4_UI_WIRE_IMG_BASE, ROP4_UI_WIRE_IMG_SITES, ROP4_UI_WIRE_INDEX_COPY_ADDR, ROP4_UI_WIRE_LOADER_ADDR, ROP4_UI_WIRE_MERGER_CALLSITE, ROP4_UNKNOWN_SYNCHRO_FX, ROP4_UNKNOWN_UI_CHILD_SELECT, stagedPixelIndex, uiImageGroupUrl, uiOverlayEntries, uiPixelAssetsForSurface, uiSurfaceRow, uiUnresolvedForSurface } from '../../../src/packs/rop4/render/images.js';
import { ROP4_DRAWLIST_FORMAT as DRAWLIST_FORMAT } from '../../../src/packs/rop4/render/scene.js';
import { installHostGestureBoundary, observeHostLayout } from '../../../src/ui/gesture-gate.js';
import { GAP_VERDICTS, qteTransition, qteVerdictEvent, VERDICT_ADDRS } from '../../fixtures/rop4-verdicts/verdict-map.mjs';
import { exprSource, fnSource, hostContext, invoke, listenerSource, loadExpressions, loadFunctions, pointer } from '../../helpers/host-input-source.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop4-title-menu-dispatch.test.js ---
await __suiteDescribe("rop4-title-menu-dispatch", async () => {
/** Pack-4 title-menu row dispatch + no-save confirm popup (fix units, 2026-09-19).
 *
 * Proves DISAGREE (a) and (b) of `tests/rop4-hub-faithful.test.js` resolved at
 * the port's own flow + app layer: every one of the seven `MenuFrame::SelectMenu
 * @0xac0b4` rows (PC+8 table @0xac0d0) dispatches to its catalogue (frame,sub);
 * port-ABSENT frames are NAMED fail-closed targets — never GameStart, never an
 * invented screen; and the row-1 no-save tap arms the `@0xac1d0` confirm popup
 * (text id 0x96, PostRender @0xac414/@0xac43c) whose press-0 confirm follows
 * the native arm `@0xabf10` (SetPopupState(0) + SFX 0x656, NO ChangeFrame).
 *
 * Native words are pinned straight from `.analysis/rop4/native/libroomofprey4.arm32`
 * (VA == file offset, PC+8). No image is opened anywhere (hard rule); no
 * device-derived value is baked — popup geometry stays LIVE-halves-sourced.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const APP = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');
const u32 = (va) => P4BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const content = { endings: Array.from({ length: 40 }, (_, id) => ({ id, title: `E${id}` })) };
const freshMenu = () => {
  const flow = createTitleFlow({ content, saves: {} });
  flow.boot();
  flow.tapTitle();
  return flow;
};

test('row dispatch: each enabled title row lands on its catalogue (frame,sub) — 7/7 arms of @0xac0b4', () => {
  assert.equal(ROP4_TITLE_ROW_TARGETS.length, 7);
  assert.deepEqual(ROP4_TITLE_ROW_TARGETS.map((t) => [t.frame, t.sub]),
    ROP4_MENUFRAME_ENTRIES.map((e) => [e.frame, e.sub]),
    'the dispatch table mirrors the 7-row catalogue (SelectMenu arms: (1,10)/(2,4)/(2,27)/(2,20)/(2,25)/(2,24)/(2,23))');
  const rec0 = freshMenu().menuRowTap(0, { savePresent: false });
  assert.deepEqual({ verb: rec0.verb, frame: rec0.frame, entry: rec0.entry },
    { verb: 1, frame: 10, entry: 0 }, 'row0 -> GameStart (1,10) @0xac0f0 (replace)');
  assert.equal(rec0.screen, 'GameStart');
  const rec1 = freshMenu().menuRowTap(1, { savePresent: true });
  assert.deepEqual({ verb: rec1.verb, frame: rec1.frame }, { verb: 2, frame: 4 },
    'row1 gate-pass -> CharMenu hub (2,4) @0xac144 (push)');
  const rec2 = freshMenu().menuRowTap(2, { savePresent: true });
  assert.deepEqual({ verb: rec2.verb, frame: rec2.frame }, { verb: 2, frame: 27 },
    'row2 -> Option (2,27) @0xac150 — NOT GameStart');
  const rec4 = freshMenu().menuRowTap(4, { savePresent: true });
  assert.deepEqual({ verb: rec4.verb, frame: rec4.frame }, { verb: 2, frame: 25 },
    'row4 -> Help (2,25) @0xac190 — NOT GameStart');
  const strict = createRoP4PatchPolicy('strict-original');
  for (const [index, sub] of [[3, 20], [5, 24], [6, 23]]) {
    assert.deepEqual([ROP4_TITLE_ROW_TARGETS[index].frame, ROP4_TITLE_ROW_TARGETS[index].sub], [2, sub],
      `row${index} catalogue target (2,${sub})`);
    assert.equal(ROP4_TITLE_ROW_TARGETS[index].landing, 'offline-screen');
    assert.equal(ROP4_TITLE_ROW_TARGETS[index].offlinePolicy, 'ROP4-D01');
    const rec = freshMenu().menuRowTap(index, { savePresent: true });
    assert.deepEqual({ verb: rec.verb, frame: rec.frame, offlinePolicy: rec.offlinePolicy },
      { verb: 2, frame: sub, offlinePolicy: 'ROP4-D01' });
    assert.throws(() => freshMenu().menuRowTap(index, { savePresent: true, policy: strict }), /live-service-excluded/,
      `row${index} refuses under strict-original when ROP4-D01 is off`);
  }
  assert.throws(() => freshMenu().menuRowTap(7, { savePresent: true }), /unknown row/, 'no 8th row (cmp r1,#6 @0xac0c4)');
});

test('all 7 title rows resolve to real ported frames (no stale placeholder or refused tags)', () => {
  for (const [index, relPath] of [
    [0, 'src/packs/rop4/ui/frames/game-start.js'],
    [1, 'src/packs/rop4/ui/frames/character-menu.js'],
    [2, 'src/packs/rop4/ui/frames/option.js'],
    [4, 'src/packs/rop4/ui/frames/help.js'],
  ]) {
    const target = ROP4_TITLE_ROW_TARGETS[index];
    assert.equal(target.landing, 'screen', `row${index} lands on ported native frame`);
    assert.equal(target.absentInPort, undefined);
    assert.ok(target.builtIn.includes(relPath), `row${index} builtIn cites ${relPath}`);
    assert.equal(fs.existsSync(path.join(ROOT, relPath)), true, `${relPath} exists`);
  }
  for (const [index, relPath] of [
    [3, 'src/packs/rop4/ui/frames/buy-collection.js'],
    [5, 'src/packs/rop4/ui/frames/contact.js'],
    [6, 'src/packs/rop4/ui/frames/community.js'],
  ]) {
    const target = ROP4_TITLE_ROW_TARGETS[index];
    assert.equal(target.landing, 'offline-screen', `row${index} lands on local offline frame`);
    assert.equal(target.offlinePolicy, 'ROP4-D01');
    assert.equal(target.builtIn, relPath);
    assert.equal(fs.existsSync(path.join(ROOT, relPath)), true, `${relPath} exists`);
  }
});

test('row 1 with no save: the @0xac1d0 confirm popup is ARMED as state — the row stays live', () => {
  const flow = freshMenu();
  const rec = flow.menuRowTap(1, { savePresent: false });
  assert.equal(rec.action, 'popup');
  assert.equal(rec.popup, 'no-save-confirm');
  assert.equal(rec.textId, 0x96, 'confirm popup text id 0x96 (painted by PostRender @0xac43c)');
  assert.match(rec.via, /@0xac1d0/, 'the record cites the popup body @0xac1d0');
  assert.match(rec.via, /SetPopupState\(1\) @0xac1d8->@0xabd5c/);
  assert.match(rec.via, /InitPopupState\(1\) @0xac1e4->@0xabd6c/);
  assert.match(rec.geometry, /LIVE/, 'popup geometry is live-halves-derived (@0xabdf4/@0xabe00), never baked');
  const snap = flow.snapshot();
  assert.equal(snap.popup, 'no-save-confirm', 'reader-decided STATE (effect-vs-state), not a dead button');
  assert.deepEqual({ frame: snap.frame, sub: snap.sub, menu: snap.menu },
    { frame: 1, sub: 0, menu: 'main' }, 'no navigation: still MenuFrame (1,0)');
});

test('row 1 confirm: press 0 follows the native arm @0xabf10; other presses leave the popup open', () => {
  const flow = freshMenu();
  flow.menuRowTap(1, { savePresent: false });
  assert.throws(() => flow.gameStartConfirm(true), /no confirm popup armed/,
    'the title popup is NOT the GameStart confirm family — the app must use menuPopupPress');
  const ignored = flow.menuPopupPress(1);
  assert.equal(ignored.action, 'popup-ignored');
  assert.match(ignored.via, /@0xabf08/);
  assert.equal(flow.snapshot().popup, 'no-save-confirm', 'mode-1 popup consumes press 0 only (bne @0xabf04)');
  const closed = flow.menuPopupPress(0);
  assert.equal(closed.action, 'popup-close');
  assert.equal(closed.sfx, 0x656, 'SFX 0x656 @0xabf4c tail b @0xc9574');
  assert.match(closed.via, /SetPopupState\(0\) @0xabd5c/);
  assert.match(closed.via, /no ChangeFrame/);
  const snap = flow.snapshot();
  assert.equal(snap.popup, null);
  assert.deepEqual({ frame: snap.frame, sub: snap.sub, menu: snap.menu },
    { frame: 1, sub: 0, menu: 'main' }, 'confirm stays on the menu — the native arm navigates nowhere');
  assert.throws(() => flow.menuPopupPress(0), /no title popup armed/, 'closed popup cannot be re-pressed');
});

test('native words for the fixed arms (binary, PC+8 applied)', () => {
  assert.equal(branchTarget(0xac120), 0x8d22c, 'row1 gate reader bl @0xac120');
  assert.equal(u32(0xac128), 0x0a000028, 'beq @0xac128');
  assert.equal(branchTarget(0xac128), 0xac1d0, 'no-save tap -> popup body @0xac1d0');
  assert.equal(u32(0xac1d4), 0xe3a01001, 'mov r1,#1 (state 1) @0xac1d4');
  assert.equal(branchTarget(0xac1d8), 0xabd5c, 'SetPopupState @0xabd5c');
  assert.equal(branchTarget(0xac1e4), 0xabd6c, 'InitPopupState @0xabd6c');
  assert.equal(u32(0xabf08), 0xe3570000, 'confirm gate cmp r7,#0 @0xabf08');
  assert.equal(branchTarget(0xabf0c), 0xabf04, 'press != 0 returns @0xabf04 — popup stays open');
  assert.equal(branchTarget(0xabf28), 0xabd5c, 'confirm closes via SetPopupState(0) @0xabf28');
  assert.equal(u32(0xabf48), 0xe3a01e65, 'SFX #0x650 base @0xabf48');
  assert.equal(u32(0xabf4c), 0xe2811006, '+6 -> SFX 0x656 @0xabf4c');
  assert.equal(u32(0xac43c), 0xe3a00096, 'popup text id #0x96 @0xac43c');
});

test('app wiring: the title menu is the ported native MenuFrame — no DOM row router, the game handed over as an ExternalFrame request (the hub is a frame)', () => {
  // Pre-audit this pinned the DOM `showMenu` (titleflow.menuRowTap + showTitlePlaceholder + a disabled-row list): non-native. The rows,
  // the no-CG-data popup (@0xac1d0) and every ChangeFrame target are frames/menu.js (replayed by menu_row0..6 / menu_cg_popup in
  // tests/rop4-parity-ui-frames.test.js); the page keeps only the requests the frame host cannot run itself.
  assert.ok(!/flow\.menuRowTap\(index|showTitlePlaceholder|showTitlePopup|const entries = \['시작'/.test(APP), 'the DOM row router is gone');
  assert.match(APP, /const frontMount = createFrontMount\(\{/, 'the front end is mounted');
  assert.match(APP, /if \(id === ROP4_FRAME\.GAME\) \{/, 'ChangeFrame(1,2) = GameFrame starts the game with the NewLoad slot');
  assert.ok(!/showCharHub/.test(APP), 'the DOM hub screen is gone: row 1 (2,4) creates the shipped CharMenu frame (frames/charmenu.js)');
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'ui', 'frontend.js'), 'utf8'), /\.\.\.COLLECT_FACTORIES/, 'the front end carries the CharMenu factory');
});
});

// --- tests/rop4-touch-gate.test.js ---
await __suiteDescribe("rop4-touch-gate", async () => {
/** Actual pack-4 guest boundaries: v6 197/181/188/198 and browser adaptation. */

function fixture(values = {}) {
  const events = [];
  const context = hostContext(4, {
    rop4Boot: {}, canvas: { dataset: { rop4Phase: 'game' } },
    rop4CanvasPx: event => ({ x: event.clientX, y: event.clientY }),
    rop4Mini: { ready: true }, rop4Event: null, rop4Press: null, rop4WorldGesture: false,
    rop4MiniPointer: (...args) => events.push(args), rop4AudioPlayer: { retryBlocked() {} },
    ...values,
  });
  loadExpressions(context, ['onRoP4CanvasPress', 'onRoP4CanvasMove', 'onRoP4CanvasRelease', 'onRoP4CanvasCancel']);
  return { context, events, gesture: context.rop4Gesture };
}

test('pack-4 press is tracked with its last XY however the guest answers (mid 197)', () => {
  const { context, gesture } = fixture({ rop4Mini: null, rop4HudInput: () => true, rop4Press: 'sentinel' });
  context.onRoP4CanvasPress(pointer(7, 30, 50, true));
  assert.deepEqual(gesture.lastPoint(7), { x: 30, y: 50 });
  assert.equal(context.rop4Press, null, 'HUD-consumed press still occupies admission');
});

test('pack-4 bare MOVE is dropped; a tracked MOVE drags and re-stamps last XY (mid 197)', () => {
  const { context, events, gesture } = fixture();
  context.onRoP4CanvasMove(pointer(7, 100, 100));
  assert.deepEqual(events, []);
  context.onRoP4CanvasPress(pointer(7, 30, 50, true));
  context.onRoP4CanvasMove(pointer(999, 300, 200));
  context.onRoP4CanvasMove(pointer(7, 100, 100));
  assert.deepEqual(events, [['press', 30, 50], ['drag', 100, 100]]);
  assert.deepEqual(gesture.lastPoint(7), { x: 100, y: 100 });
});

test('pack-4 bare UP is dropped; a tracked UP releases at the lift point (mid 197)', async () => {
  const { context, events, gesture } = fixture();
  await context.onRoP4CanvasRelease(pointer(999, 200, 200));
  assert.deepEqual(events, []);
  context.onRoP4CanvasPress(pointer(7, 30, 50, true));
  context.onRoP4CanvasPress(pointer(8, 80, 90, false));
  await context.onRoP4CanvasRelease(pointer(7, 200, 200, true));
  assert.equal(gesture.accepting, true, 'browser primary can lift first');
  await context.onRoP4CanvasRelease(pointer(8, 180, 190, false));
  await context.onRoP4CanvasRelease(pointer(8, 0, 0));
  assert.deepEqual(events.slice(2), [['release', 200, 200], ['release', 180, 190]]);
  assert.equal(gesture.accepting, false);
});

test('pack-4 CANCEL releases at the last tracked XY; untracked cancels are silent (mid 181)', () => {
  const { context, events, gesture } = fixture();
  context.onRoP4CanvasPress(pointer(9, 30, 50, true));
  context.onRoP4CanvasPress(pointer(2, 80, 90, false));
  context.onRoP4CanvasMove(pointer(9, 35, 55));
  context.onRoP4CanvasCancel(pointer(999, 200, 200));
  assert.deepEqual(events.slice(3), [['release', 80, 90], ['release', 35, 55]]);
  assert.deepEqual(gesture.trackedIds, []);
  context.onRoP4CanvasCancel(pointer(999, 200, 200));
  assert.equal(events.length, 5);
});

test('pack-4 admission rejects third DOWN and flushes stale UPs before a new DOWN', () => {
  const { context, events, gesture } = fixture();
  context.onRoP4CanvasPress(pointer(9, 30, 50, true));
  context.onRoP4CanvasPress(pointer(2, 80, 90, false));
  context.onRoP4CanvasPress(pointer(3, 100, 100, false));
  assert.equal(events.length, 2);
  assert.deepEqual(gesture.contactIds, [2, 3, 9]);
  context.onRoP4CanvasPress(pointer(10, 120, 130, true));
  assert.deepEqual(events.slice(2), [['release', 80, 90], ['release', 30, 50], ['press', 120, 130]]);
});

test('pack-4 hide sends every tracked UP before timer and BGM pause and drops late lifts', async () => {
  const { context, events, gesture } = fixture({
    rop4PauseFrameClass: () => 'base', rop4ClockMs: () => { events.push(['pauseTimer']); return 1000; },
    rop4SurfaceTimer: null, rop4HudTimer: null, rop4AudioPlayer: { retryBlocked() {}, suspend: () => events.push(['pauseBgm']) },
  });
  context.rop4HostBoundary = installHostGestureBoundary({
    gesture, isLive: context.rop4InputLive, point: context.rop4CanvasPx,
    release: entry => context.onRoP4CanvasRelease(null, entry),
  });
  context.onRoP4CanvasPress(pointer(9, 30, 50, true));
  context.onRoP4CanvasPress(pointer(2, 80, 90, false));
  context.document.hidden = true; // real visibility callback runs after this flag changes
  invoke(context, fnSource('rop4OnAppHide'));
  assert.deepEqual(events.slice(2), [['release', 80, 90], ['release', 30, 50], ['pauseTimer'], ['pauseBgm']]);
  await context.onRoP4CanvasRelease(pointer(9, 200, 200));
  assert.equal(events.length, 6);
  assert.equal(context.rop4AppHidden, true);
});

test('pack-4 resize flushes only actual layout changes at last XY (browser-adaptive)', () => {
  const { context, events } = fixture();
  let rect = { left: 0, top: 0, width: 800, height: 480 };
  const layout = observeHostLayout({ getBoundingClientRect: () => rect }, () => context.onRoP4CanvasCancel(pointer()));
  try {
    context.onRoP4CanvasPress(pointer(7, 30, 50, true));
    layout.sample();
    assert.equal(events.length, 1);
    rect = { ...rect, width: 400, height: 240 };
    layout.sample();
    assert.deepEqual(events, [['press', 30, 50], ['release', 30, 50]]);
  } finally { layout.disconnect(); }
});

test('pack-4 front-end keys while hidden are dropped; visible still dispatch (mid 188)', () => {
  for (const hidden of [true, false]) for (const name of ['onKeyDownRaw', 'onKeyUpRaw']) {
    const keys = [];
    const context = hostContext(4, {
      document: { hidden }, active: true, hooks: {}, rop4Boot: {}, episodeModal: null,
      fe: { key: (...args) => keys.push(args) }, dispatchRequests() {},
    });
    loadExpressions(context, ['keyMask', 'inputLive'], 'front');
    invoke(context, exprSource(name, 'front'), { key: 'Escape', preventDefault() {}, stopImmediatePropagation() {} });
    assert.equal(keys.length, hidden ? 0 : 1);
    if (!hidden) assert.equal(keys[0][0], name === 'onKeyDownRaw' ? 'press' : 'release');
  }
});

test('pack-4 episode modal consumes cancel and never forwards keys to the underlying frame', () => {
  const keys = [];
  const cancel = [];
  const context = hostContext(4, {
    document: { hidden: false }, active: true, hooks: {},
    episodeModal: { back: () => cancel.push('back') },
    fe: { key: (...args) => keys.push(args) }, dispatchRequests() {},
  });
  loadExpressions(context, ['keyMask', 'inputLive'], 'front');
  for (const name of ['onKeyDownRaw', 'onKeyUpRaw']) for (const key of ['Escape', 'Enter', 'ArrowDown']) {
    invoke(context, exprSource(name, 'front'), { key, preventDefault() {}, stopImmediatePropagation() {} });
  }
  assert.deepEqual(cancel, ['back']);
  assert.deepEqual(keys, []);
});

test('pack-4 hidden event, QTE and quicksave key owners all drop DOWN/UP', () => {
  const sources = [listenerSource('keydown', 'keyFromEvent4'), listenerSource('keyup', 'keyFromEvent4'),
    exprSource('rop4SurfaceKey'), exprSource('rop4QuickSaveKeyUp')];
  for (const blocked of [{ rop4AppHidden: true }, { document: { hidden: true } },
    { gate: { isCurrent: () => false } }, { rop4Boot: null }, {}]) {
    const calls = [];
    const context = hostContext(4, {
      rop4Boot: { session: { wait: 'qte' } }, canvas: { dataset: { rop4Phase: 'game' } },
      frontMount: { hud: { live: false } }, isEditableKeyTarget: () => false,
      rop4Event: { kind: 'route', presenter: { key: (...args) => calls.push(args) } },
      keyFromEvent4: () => ({ kind: 'ok', mask: 0x10 }), rop4QteKeyMask: () => 4, rop4PublishSurface() {},
      rop4QuickSave: {}, rop4QuickSaveRelease: kind => calls.push(['save', kind]), ...blocked,
    });
    for (const source of sources) invoke(context, source, { key: 'Enter', preventDefault() {}, stopPropagation() {} });
    assert.deepEqual(calls, Object.keys(blocked).length ? []
      : [['press', 0x10], ['release', 0x10], ['press', 4], ['save', 'key']], 'live controls exercise every guest boundary');
  }
});

test('pack-4 visible blur guard is registered in its actual lifecycle event array', () => {
  const context = hostContext(4, { rop4Boot: {}, calls: 0, rop4OnAppHide() { context.calls++; } });
  loadFunctions(context, ['shouldSkipVisibleBlurForFocusLoss']);
  const source = fnSource('startRoP4');
  assert.match(source, /'blur', \(\) => \{\s*if \(shouldSkipVisibleBlurForFocusLoss\(\)\) return;\s*rop4OnAppHide\(\);/);
  // Execute the registered arrow itself, not an invented focus-loss handler.
  const arrow = source.match(/'blur', (\(\) => \{[\s\S]*?\})\]/)[1];
  invoke(context, arrow);
  assert.equal(context.calls, 0);
  context.document.hidden = true;
  invoke(context, arrow);
  assert.equal(context.calls, 1);
});
});

// --- tests/rop4-uiart.test.js ---
await __suiteDescribe("rop4-uiart", async () => {
/** RoP4 UI art group: every UI surface's declared art ids resolve or are fenced.
 *
 *  Proves `public/assets4/images/ui.json` (written by `scripts/rop4-stage.mjs`)
 *  plus its 19 shared pixel-asset files against the SOURCES, never against
 *  itself: raw VFS dumps decoded through the committed `decodeContainer`/
 *  `decodeChild`, the committed consumer constants (`endingscreen.js`
 *  gameover binding, `controls.js` wire art ids, `minigame-host.js` popup
 *  card ids), and the analysis binding tables the grouping cites. A missing
 *  record, a sha drift, or a count mismatch is a FAILURE, never a skip.
 *
 *  Covers (all tallies measured here, not quoted from a plan):
 *  - group shape: `ui.json` format tag, 48/48 staged pixel assets (396/396
 *    children — the eight minimap pictures joined), 56/56 nonPixel (53 sprite-def DATA + 3 popup-card ids),
 *    26/26 surface rows each carrying a non-empty resolution note.
 *  - coverage by consumer: every surface row's declared ids each resolve
 *    to a staged pixel file, a listed def-only sprite DATA record, or an
 *    explicitly unresolvable/no-art status WITH the reason inline. The
 *    control layer's wire ids (keyword 49/51/2, title 169) are pinned
 *    against `controls.js` and RESOLVED through the reversed UI-auto
 *    namespace (def = wire + 1945, container = 1886 + table[slot];
 *    `df49_0` is an A-band map).
 *  - sprite fingerprinting: SPR 2179 -> mini/microscope (image container
 *    df2173_0 staged, NOT room families), SPR 2180 -> mini/qte (df2174_0),
 *    lock strips 2177/2178/2182/2183 (df2160_0 + conflict-flagged df2172_0),
 *    door anim 2176 (df2171_0, weaker cite flagged), 0x55/0x56 -> BigPopup
 *    record-card ids (shell df2126_0), gameover def 1535 -> df1499_0.
     *  - global census with UI in the set: 1388 served (823 scene/bank + 396
     *    UI + 169 CG) + 1493 unreferenced = 2881/2881, every decoded child in
     *    exactly one group. A move back to 502/1270/408/1611 would mean the
     *    argrole-23 staging was reverted and twenty-three reachable-play
    *    images paint nothing again (and a move back to 490/1210/420/1671
    *    would mean the CG group was unstaged too).
 *  - byte fidelity: every UI asset file rebuilds its raw VFS record
 *    exactly (header + palette + pixels, container framing included).
 *  - transparency: UI staged expansion == `decodeChildToRgba` byte-equal
 *    (key-only alpha; black opaque).
 *  - loader: `loadUiImageGroup` + `loadScenePixels` serve all 19 files;
 *    bad shapes fail closed; the room draw-call contract is UNCHANGED
 *    (format tag pinned; UI sprite needs are unexpressible in it —
 *    reported, not edited).
 *  - sizes: UI payload re-measured from disk == manifest; the first-room
 *    payload is still exactly 130,492 bytes (the deploy number must not
 *    quietly grow).
 *
 *  Reads only: raw dumps, analysis manifest, staged public/assets4.
 *  Never opens/views an image: pixel evidence is structured numbers,
 *  dims, byte lengths and hashes only.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const A4 = path.join(ROOT, 'public', 'assets4');
const IMG = path.join(A4, 'images');

assert.ok(fs.existsSync(path.join(IMG, 'ui.json')), 'staged images/ui.json absent — run scripts/rop4-stage.mjs');
const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
const uiGroup = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} dump absent although the corpus declares it`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return bytes;
}

const fetchJson = async (url) => {
  assert.ok(url.startsWith('/assets4/'), `loader asked outside the pack: ${url}`);
  const p = path.join(ROOT, 'public', url.slice(1));
  assert.ok(fs.existsSync(p), `staged file absent for ${url} although the split declares it`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};

function controlOf(name) {
  const c = CONTROLS_ROP4.find((x) => x.control === name);
  assert.ok(c, `controls.js declares control ${name}`);
  return c;
}

/* ------------------------------ group shape ---------------------------- */

test('rop4 uiart: ui.json shape — 51 assets, 59 nonPixel, 26 surfaces', () => {
  assert.equal(uiGroup.format, ROP4_UI_IMAGES_FORMAT);
  assert.equal(uiGroup.group, 'ui');
  assert.deepEqual([...uiGroup.assets].sort(), uiGroup.assets, 'ui assets sorted');
  assert.equal(new Set(uiGroup.assets).size, 51, 'ui pixel records 51/51 (was 48; +3 cursor trio df1876..df1878; before that +8 minimap, +1 help illustration)');
  assert.deepEqual(uiGroup.assets, [
    'df1499_0', 'df1500_0', 'df1876_0', 'df1877_0', 'df1878_0',
    'df1886_0', 'df1889_0', 'df1890_0', 'df1892_0',
    'df1893_0', 'df1895_0', 'df1896_0', 'df1897_0', 'df1899_0', 'df1901_0',
    'df1902_0', 'df1910_0', 'df1918_0', 'df1921_0', 'df1928_0', 'df1941_0',
    'df1944_0', 'df2119_0', 'df2121_0', 'df2125_0', 'df2126_0', 'df2131_0', 'df2132_0',
    'df2160_0', 'df2165_0', 'df2166_0', 'df2167_0', 'df2168_0', 'df2169_0',
    'df2170_0', 'df2171_0', 'df2172_0', 'df2173_0', 'df2174_0', 'df2175_0',
    'df2184_0', 'df2185_0', 'df2188_0', 'df2189_0', 'df2190_0', 'df2191_0',
    'df2192_0', 'df2193_0', 'df2194_0', 'df2195_0', 'df2197_0',
  ]);
  assert.equal(uiGroup.nonPixel.length, 59, 'ui nonPixel 59/59 (56 defs + 3 cards)');
  assert.deepEqual(uiGroup.nonPixel, [
    'card-0x55', 'card-0x56', 'card-0x57',
    'df1535_0', 'df1536_0',
    'df1879_0', 'df1880_0', 'df1881_0',
    'df1946_0', 'df1947_0', 'df1948_0', 'df1949_0', 'df1950_0', 'df1951_0',
    'df1952_0', 'df1953_0', 'df1954_0', 'df1955_0', 'df1956_0', 'df1957_0',
    'df1958_0', 'df1959_0', 'df1960_0', 'df1964_0', 'df1965_0', 'df1966_0',
    'df1968_0', 'df1969_0', 'df1994_0', 'df1995_0', 'df1996_0', 'df2032_0',
    'df2049_0', 'df2050_0', 'df2051_0', 'df2053_0', 'df2055_0', 'df2057_0',
    'df2059_0', 'df2093_0', 'df2094_0', 'df2096_0', 'df2097_0', 'df2098_0',
    'df2099_0', 'df2114_0',
    'df2133_0', 'df2134_0', 'df2136_0', 'df2137_0',
    'df2176_0', 'df2177_0', 'df2178_0', 'df2179_0', 'df2180_0', 'df2181_0',
    'df2182_0', 'df2183_0', 'df2198_0',
  ]);
  assert.equal(uiGroup.surfaces.length, 27, 'ui surfaces 27/27 (was 26; cursor reticle joined; before that 23; minimap, then help-frame + save-frame)');
  for (const s of uiGroup.surfaces) {
    assert.ok(typeof s.surface === 'string' && s.surface.length > 0, 'surface named');
    assert.ok(Array.isArray(s.ids), `${s.surface} lists ids`);
    assert.ok(['staged', 'staged-with-def', 'unresolvable', 'no-art'].includes(s.status),
      `${s.surface} carries a resolution status`);
    assert.ok(typeof s.note === 'string' && s.note.length > 20, `${s.surface} carries the reason`);
  }
  // Every staged UI asset file exists on disk with the pinned child count.
  const expectedKids = {
    df2165_0: 29, df2166_0: 10, df2167_0: 21, df2168_0: 22, df2169_0: 11, df2170_0: 1,
    df2171_0: 2, df2172_0: 2, df2173_0: 21, df2174_0: 33, df2175_0: 1, df2160_0: 1,
    df1499_0: 9, df1500_0: 11, df2119_0: 2, df2121_0: 3, df2125_0: 2, df2126_0: 6,
    df2197_0: 3,
    df1876_0: 10, df1877_0: 6, df1878_0: 3,
    df1886_0: 1, df1889_0: 5, df1890_0: 22, df1892_0: 2, df1893_0: 3,
    df1895_0: 13, df1896_0: 8, df1897_0: 3, df1899_0: 10, df1901_0: 29,
    df1902_0: 5, df1910_0: 1, df1918_0: 14, df1921_0: 9, df1928_0: 53,
    df1941_0: 5, df1944_0: 10, df2184_0: 2, df2185_0: 1, df2132_0: 1,
    df2188_0: 1, df2189_0: 1, df2190_0: 1, df2191_0: 1, df2192_0: 1, df2193_0: 1, df2194_0: 1, df2195_0: 1,
    df2131_0: 1,
  };
  let kids = 0;
  for (const name of uiGroup.assets) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    assert.equal(doc.format, ROP4_IMAGE_ASSET_FORMAT, `${name} format`);
    assert.equal(doc.asset, name, `${name} self-names`);
    assert.equal(doc.childCount, expectedKids[name], `${name} children == decoder measure`);
    assert.equal(doc.referencedByUI, undefined, `${name} asset schema byte-stable (UI membership lives in ui.json, not per-file)`);
    assert.ok(uiGroup.assets.includes(doc.asset), `${name} cited by the UI group`);
    kids += doc.childCount;
  }
  assert.equal(kids, 415, 'ui children 415/415 (was 396; +19 cursor children)');
});

/* -------------------------- coverage by consumer ------------------------ */

test('rop4 uiart: control layer wire ids pinned to controls.js and resolved', () => {
  const keyword = controlOf('keyword');
  assert.deepEqual(keyword.art, {
    comp16: 49, comp17: 51, comp18: 51, comp19: 51, comp20: 51, comp21: 51,
    comp22: 51, comp23: 51, comp24: 51, comp25: 51, comp26: 51, comp27: 51,
    comp28: 51, comp29: 2,
  });
  const title = controlOf('title-touch');
  assert.equal(title.art, 169);
  const row = (n) => uiGroup.surfaces.find((s) => s.surface === n);
  assert.deepEqual(row('keyword').ids.slice(0, 3), [49, 51, 2]);
  assert.equal(row('keyword').status, 'staged');
  assert.ok(row('keyword').note.includes('1945'), 'keyword carries the namespace resolution');
  assert.deepEqual(row('title-touch').ids[0], 169);
  assert.equal(row('title-touch').status, 'staged');
  // A numeral proves nothing: df49_0 is an A-band map file, not UI art.
  const stagedMaps = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
  const map49 = stagedMaps.maps.find((m) => m.assetId === 49);
  assert.ok(map49 && map49.name === 'df49_0', 'df49_0 is A-band map file 49 (wire 49 is NOT df49)');
  // The four control ids resolve end to end (wire -> def -> staged file).
  assert.deepEqual(resolveControlWireArt(49), [{ wire: 49, def: 1994, defAsset: 'df1994_0', table: 16, image: 'df1902_0' }]);
  assert.deepEqual(resolveControlWireArt(51), [{ wire: 51, def: 1996, defAsset: 'df1996_0', table: 32, image: 'df1918_0' }]);
  assert.deepEqual(resolveControlWireArt(2), [{ wire: 2, def: 1947, defAsset: 'df1947_0', table: 0, image: 'df1886_0' }]);
  assert.deepEqual(resolveControlWireArt(169), [{ wire: 169, def: 2114, defAsset: 'df2114_0', table: 58, image: 'df1944_0' }]);
  for (const [wire, file] of [[49, 'df1902_0'], [51, 'df1918_0'], [2, 'df1886_0'], [169, 'df1944_0']]) {
    assert.ok(uiGroup.assets.includes(file), `wire ${wire} container ${file} staged`);
    assert.ok(fs.existsSync(path.join(IMG, `${file}.json`)), `wire ${wire} container ${file} on disk`);
  }
});

test('rop4 uiart: every surface row resolves or fences with its reason', () => {
  const stagedFiles = new Set(uiGroup.assets);
  const defSet = new Set(uiGroup.nonPixel);
  for (const s of uiGroup.surfaces) {
    for (const id of s.ids) {
      if (typeof id === 'number') {
        // Numeric wire ids resolve through ROP4_UI_WIRE_IMAGE on staged
        // rows; an unresolvable row must not carry one.
        const hit = ROP4_UI_WIRE_IMAGE[id];
        assert.ok(hit, `${s.surface} wire id ${id} resolves through the UI-auto map`);
        for (const image of hit.images) {
          assert.ok(stagedFiles.has(image), `${s.surface} wire ${id} -> staged ${image}`);
        }
        assert.ok(s.status === 'staged',
          `${s.surface} wire id ${id} rides a staged row, not ${s.status}`);
        continue;
      }
      assert.ok(typeof id === 'string', `${s.surface} id ${id} is a string`);
      if (id.endsWith('(def-only)')) {
        const base = id.slice(0, -'(def-only)'.length);
        assert.ok(defSet.has(base), `${s.surface} ${id}: def listed as nonPixel`);
        continue;
      }
      if (id.startsWith('card-')) {
        assert.ok(defSet.has(id), `${s.surface} ${id}: card listed as nonPixel`);
        continue;
      }
      assert.ok(stagedFiles.has(id), `${s.surface} ${id}: staged pixel file`);
      assert.ok(fs.existsSync(path.join(IMG, `${id}.json`)), `${s.surface} ${id} on disk`);
    }
    if (s.status === 'unresolvable' || s.status === 'no-art') {
      assert.ok(/unresolvable|no-art|no component|takes no touch|no .* label|not blob|code immediates|partly reversed|inference|row logic/i.test(s.note),
        `${s.surface} ${s.status} row states the reason`);
    }
  }
  // The ten rect-less surfaces from the gap statement are all present.
  for (const n of ['qte-hotspot', 'textbox-advance', 'collect-touch', 'staff-roll',
    'title-touch', 'option-touch', 'minigame-touch', 'keyword', 'inventory', 'menu-frame']) {
    assert.ok(uiGroup.surfaces.some((s) => s.surface === n), `surface ${n} covered`);
  }
});

/* --------------------------- sprite fingerprint -------------------------- */

test('rop4 uiart: SPR ids fingerprinted — reticle 2179 is mini/microscope, not room art', () => {
  const parsed = JSON.parse(fs.readFileSync(
    path.join(ROOT, '.analysis', 'rop4', 'spec-sprites', 'sprites-parsed.json'), 'utf8'));
  // 2179 is in NONE of the room image ranges (614+/1262+/1460+) and NONE of
  // the room def ranges (938+/1361+/1470+/1481+): it is SPR anim 2179 whose
  // pixels live in container df2173_0.
  for (const base of [614, 1262, 1460, 938, 1361, 1470, 1481]) {
    assert.notEqual(2179, base, 'sanity: distinct base');
  }
  assert.ok(2179 < 938 || 2179 > 938 + 400, '2179 outside the colAni def run it could collide with');
  const s2179 = parsed.sprites['2179'];
  assert.ok(s2179, 'SPR 2179 parses as a sprite definition');
  assert.equal(s2179.family, 'mini/microscope', 'SPR 2179 fingerprinted mini/microscope');
  assert.deepEqual(s2179.pairing, [{ slot: 0, imgAsset: 2173, maxChild: 20, children: 21, ok: true }]);
  const s2180 = parsed.sprites['2180'];
  assert.equal(s2180.family, 'mini/qte', 'SPR 2180 fingerprinted mini/qte');
  assert.deepEqual(s2180.pairing, [{ slot: 0, imgAsset: 2174, maxChild: 32, children: 33, ok: true }]);
  // The staged containers hold exactly the paired child counts.
  assert.equal(JSON.parse(fs.readFileSync(path.join(IMG, 'df2173_0.json'), 'utf8')).childCount, 21);
  assert.equal(JSON.parse(fs.readFileSync(path.join(IMG, 'df2174_0.json'), 'utf8')).childCount, 33);
  // QTE 0x55/0x56 are BigPopup record-card ids, not SPR ids: the staged
  // shell is df2126_0 (image for def 2137 ui/bigpopup), cards ride nonPixel.
  assert.ok(uiGroup.nonPixel.includes('card-0x55') && uiGroup.nonPixel.includes('card-0x56'));
  assert.ok(uiGroup.assets.includes('df2126_0'), 'bigpopup shell staged');
  // Gameover binding is committed code, not analysis prose.
  assert.equal(ROP4_GAMEOVER_DEF_ASSET, 'df1535_0');
  assert.equal(ROP4_GAMEOVER_IMG_ASSET, 'df1499_0');
  assert.ok(uiGroup.nonPixel.includes('df1535_0'), 'gameover def listed nonPixel');
  assert.ok(uiGroup.assets.includes('df1499_0'), 'gameover image staged');
  // Every UI def is genuinely sprite-def DATA: none decodes as a GBM image.
  for (const name of uiGroup.nonPixel.filter((n) => n.startsWith('df'))) {
    const bytes = readRaw(name);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name, decodeChildren: false });
    } catch {
      framed = null;
    }
    assert.equal(framed, null, `${name} is not a GBM container`);
    assert.throws(() => decodeChild(bytes, { name: `${name}:raw` }), /rop4 image/,
      `${name} is not a raw GBM single either`);
  }
});

/* ------------------------------ global census ---------------------------- */

test('rop4 uiart: global census 2881/2881 with UI in the set, exactly one group each', () => {
  assert.equal(stagedManifest.coverage.total, '2881/2881');
  assert.deepEqual(
    [stagedManifest.coverage.servedRecords, stagedManifest.coverage.servedChildren,
      stagedManifest.coverage.unreferencedRecords, stagedManifest.coverage.unreferencedChildren],
    [540, 1407, 370, 1474],
  );
  assert.deepEqual(stagedManifest.coverage.ui, { records: 51, children: 415 });
  // The effect group holds the 8 CG images plus the 4 staged draw-arm gaps
  // plus the 23 staged argrole live gaps plus the 2 gauge strips plus the
  // df2120 select-timer digit strip.
  assert.deepEqual(stagedManifest.coverage.cg, { records: 38, children: 169 });
  const sceneAssets = new Set();
  for (let id = 0; id <= 171; id += 1) {
    for (const a of JSON.parse(fs.readFileSync(path.join(IMG, `scene_${id}.json`), 'utf8')).assets) {
      sceneAssets.add(a);
    }
  }
  const bankAssets = new Set();
  for (const row of stagedManifest.banks) {
    for (const a of JSON.parse(fs.readFileSync(path.join(IMG, `bank_${row.bank}.json`), 'utf8')).assets) {
      bankAssets.add(a);
    }
  }
  const uiAssets = new Set(uiGroup.assets);
  assert.equal(uiAssets.size, 51);
  for (const a of uiAssets) {
    assert.ok(!sceneAssets.has(a) && !bankAssets.has(a), `${a} served ONLY by the UI group`);
  }
  const cgGroup = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  const cgAssets = new Set(cgGroup.assets);
  assert.equal(cgAssets.size, 38, 'effect group: 8 CG + 4 staged draw-arm gaps + 23 argrole live gaps + 2 gauge strips + the df2120 digit strip');
  for (const a of cgAssets) {
    assert.ok(!sceneAssets.has(a) && !bankAssets.has(a) && !uiAssets.has(a), `${a} served ONLY by the CG group`);
  }
  const unref = new Set(stagedManifest.coverage.unreferenced);
  assert.equal(unref.size, 370);
  for (const a of [...sceneAssets, ...bankAssets, ...uiAssets, ...cgAssets]) {
    assert.ok(!unref.has(a), `${a} served, not listed unreferenced`);
  }
  // Every unreferenced record re-decodes as an image here and sums exactly.
  let unrefKids = 0;
  for (const name of unref) {
    const bytes = readRaw(name);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name, decodeChildren: false });
    } catch {
      framed = null;
    }
    if (framed) {
      for (const c of framed.children) decodeChild(c.bytes, { name: `${name} child[${c.index}]` });
      unrefKids += framed.childCount;
      continue;
    }
    const k = decodeChild(bytes, { name: `${name}:raw` });
    assert.ok(k.kind.startsWith('gbm'), `${name} listed unreferenced but is not a GBM image`);
    unrefKids += 1;
  }
  assert.equal(unrefKids, 1474, 'unreferenced children 1474/1474 (was 1493; the cursor trio staged out; before that 1502/1494)');
  assert.equal(1407 + unrefKids, 2881, 'served + unreferenced = 2881/2881');
});

/* ----------------------------- byte fidelity ----------------------------- */

function childRawBytes(staged, pixels) {
  const pal = staged.palette;
  const header = new Uint8Array(staged.headerBytes);
  if (staged.headerBytes === 8) {
    const bppFlag = staged.bpp | (staged.flag ? 0x40 : 0);
    header[0] = 0x80 | bppFlag;
    header[1] = 0xff;
    header[2] = staged.w & 0xff;
    header[3] = (staged.w >> 8) & 0xff;
    header[4] = staged.h & 0xff;
    header[5] = (staged.h >> 8) & 0xff;
    header[6] = staged.paletteCount & 0xff;
    header[7] = (staged.paletteCount >> 8) & 0xff;
  } else {
    header[0] = staged.bpp | (staged.flag ? 0x10 : 0);
    header[1] = staged.paletteCount;
    header[2] = staged.w & 0xff;
    header[3] = (staged.w >> 8) & 0xff;
    header[4] = staged.h & 0xff;
    header[5] = (staged.h >> 8) & 0xff;
  }
  const palBytes = new Uint8Array(pal.length * 2);
  for (let i = 0; i < pal.length; i += 1) {
    palBytes[2 * i] = pal[i] & 0xff;
    palBytes[2 * i + 1] = (pal[i] >> 8) & 0xff;
  }
  const out = new Uint8Array(staged.byteLength);
  out.set(header, 0);
  out.set(palBytes, staged.headerBytes);
  out.set(pixels, staged.headerBytes + pal.length * 2);
  return out;
}

test('rop4 uiart: EVERY UI asset file rebuilds its raw VFS record exactly', () => {
  let checked = 0;
  let checkedKids = 0;
  for (const name of uiGroup.assets) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    const raw = readRaw(name);
    const rec = byName.get(name);
    assert.deepEqual(doc.record, { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
      `${name} record provenance`);
    const rebuilt = [];
    for (const staged of doc.children) {
      const pixels = Buffer.from(staged.pixelsB64, 'base64');
      assert.equal(pixels.length, staged.stride * staged.h, `${name}#${staged.index} pixel bytes == stride*h`);
      const childBytes = childRawBytes(staged, pixels);
      const fresh = decodeChild(childBytes, { name: `${name}#${staged.index}` });
      assert.deepEqual([fresh.w, fresh.h, fresh.bpp, fresh.flag, fresh.paletteCount, fresh.transparentIndex],
        [staged.w, staged.h, staged.bpp, staged.flag, staged.paletteCount, staged.transparentIndex],
        `${name}#${staged.index} staged == fresh decode`);
      rebuilt.push(childBytes);
      checkedKids += 1;
    }
    let expected;
    if (doc.kind === 'container') {
      const parts = [new Uint8Array(4)];
      parts[0][0] = doc.childCount & 0xff;
      parts[0][1] = (doc.childCount >> 8) & 0xff;
      parts[0][2] = (doc.childCount >> 16) & 0xff;
      parts[0][3] = (doc.childCount >> 24) & 0xff;
      for (const childBytes of rebuilt) {
        const len = new Uint8Array(4);
        len[0] = childBytes.length & 0xff;
        len[1] = (childBytes.length >> 8) & 0xff;
        len[2] = (childBytes.length >> 16) & 0xff;
        len[3] = (childBytes.length >> 24) & 0xff;
        parts.push(len, childBytes);
      }
      expected = Buffer.concat(parts.map((u) => Buffer.from(u)));
    } else {
      assert.equal(rebuilt.length, 1, `${name} raw-single holds one child`);
      expected = Buffer.from(rebuilt[0]);
    }
    assert.equal(expected.length, raw.length, `${name} rebuilt length == raw`);
    assert.equal(expected.toString('hex'), Buffer.from(raw).toString('hex'), `${name} staged bytes == raw VFS bytes`);
    checked += 1;
  }
  assert.equal(checked, 51, 'byte-exact UI asset files 51/51 (was 48; the cursor trio df1876..df1878 rebuild byte-exact too)');
  assert.equal(checkedKids, 415, 'byte-exact UI children 415/415 (was 396; +19 cursor children)');
});

/* ----------------------------- transparency ------------------------------ */

test('rop4 uiart: UI staged expansion == decoder RGBA (key-only alpha, black opaque)', () => {
  const samples = [];
  for (const name of uiGroup.assets) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    const hit = doc.children.find((c) => c.transparentIndex >= 0);
    if (hit) samples.push({ asset: name, child: hit.index });
    if (samples.length === 2) break;
  }
  assert.equal(samples.length, 2, 'two keyed UI samples measured');
  for (const { asset, child } of samples) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${asset}.json`), 'utf8'));
    const staged = doc.children.find((c) => c.index === child);
    const raw = readRaw(asset);
    let decoded;
    try {
      decoded = decodeContainer(raw, { name: asset }).children[staged.index].child;
    } catch {
      decoded = decodeChild(raw, { name: asset });
    }
    assert.equal(staged.transparentIndex, decoded.transparentIndex, `${asset}#${child} key == decoder`);
    for (const [x, y] of [[0, 0], [decoded.w - 1, 0], [0, decoded.h - 1], [decoded.w - 1, decoded.h - 1]]) {
      assert.equal(stagedPixelIndex(staged, x, y), childPixelIndex(decoded, x, y),
        `${asset}#${child} index (${x},${y})`);
    }
    assert.deepEqual(Buffer.from(expandStagedChild(staged)), Buffer.from(decodeChildToRgba(decoded)),
      `${asset}#${child} staged RGBA == decoder RGBA`);
  }
});

/* --------------------------------- loader --------------------------------- */

test('rop4 uiart: loader serves the UI group through the existing group mechanism', async () => {
  assert.equal(uiImageGroupUrl(), '/assets4/images/ui.json');
  const group = await loadUiImageGroup(fetchJson);
  assert.equal(group.assets.length, 51, 'ui pixel files 51/51 (was 48; the cursor trio joined)');
  assert.equal(group.nonPixel.length, 59, 'ui nonPixel 59/59');
  assert.equal(group.surfaces.length, 27, 'ui surfaces 27/27 (was 26; cursor reticle joined; before that 23; minimap, then help-frame + save-frame)');
  const pixels = await loadScenePixels(fetchJson, group);
  assert.equal(pixels.size, 51, 'ui pixel files fetched 51/51');
  let kids = 0;
  for (const doc of pixels.values()) kids += doc.childCount;
  assert.equal(kids, 415, 'ui children fetched 415/415 (was 396; the cursor trio joined)');
  // Fail-closed shapes: foreign format, empty assets, wrong answer, no fetch.
  await assert.rejects(loadUiImageGroup(async () => ({ ...uiGroup, format: 'nope' })), /format/);
  await assert.rejects(loadUiImageGroup(async () => ({ ...uiGroup, assets: [] })), /non-empty/);
  await assert.rejects(loadUiImageGroup(async () => ({ ...uiGroup, assets: ['df524_0', 'df524_0'] })), /unique/);
  await assert.rejects(loadUiImageGroup(async () => ({ ...uiGroup, surfaces: [] })), /surfaces/);
  await assert.rejects(loadUiImageGroup(null), /fetchJson/);
});

test('rop4 uiart: loader promise shape + draw-call contract untouched', async () => {
  const p = loadUiImageGroup(fetchJson);
  assert.ok(p instanceof Promise, 'loadUiImageGroup is async like the scene/bank loaders');
  await p;
  // The renderer draw-call contract is pinned and room-only: UI sprite needs
  // (sprite-def + auto-path GbmData list) are unexpressible in it — the UI
  // group reuses the fetch mechanism (loadScenePixels) without editing it.
  assert.equal(DRAWLIST_FORMAT, 'roomofprey4-room-drawlist-v1', 'draw-call contract unchanged');
});

/* ---------------------------------- sizes ---------------------------------- */

test('rop4 uiart: sizes — UI payload == disk, first-room still 130,492 bytes', () => {
  const sizeOf = (p) => fs.statSync(p).size;
  let bytes = sizeOf(path.join(IMG, 'ui.json'));
  for (const a of uiGroup.assets) bytes += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(bytes, stagedManifest.sizes.ui.bytes, 'ui payload == disk');
  assert.equal(stagedManifest.sizes.ui.assets, 51, 'ui assets 51/51 (was 48)');
  // The deploy number: scene 0 fetches exactly its own group, byte-identical
  // to before the UI group existed (ui.json + UI assets touch no scene file).
  const s0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  let first = sizeOf(path.join(IMG, 'scene_0.json'));
  for (const a of s0.assets) first += sizeOf(path.join(IMG, `${a}.json`));
  assert.deepEqual(s0.assets, ['df524_0'], 'scene 0 still loads only its bg');
  assert.equal(first, 130492, 'first-room payload still 130,492 bytes (deploy plan holds)');
  assert.deepEqual(stagedManifest.sizes.firstRoom,
    { scene: 0, assets: 1, bytes: 130492 }, 'manifest first-room == disk');
  // UI growth is measured, not free: the cap moves 12 -> 13 MB with this
  // job's +197 UI children as the cited cause (scene/bank payloads and
  // the first-room deploy number are unchanged — see above). The CG group
  // (+32 children), the draw arms (+28) and the argrole-23 (+106 children,
  // +2,588,135 B measured) move the cap 13 -> 16 MB as their cited causes.
  assert.ok(stagedManifest.sizes.stagedImagesBytes < 16 * 1048576, 'staged images under 16 MB');
});

/* --------------------------------- unknowns --------------------------------- */

test('rop4 uiart: open questions fenced — gamestart art, gauge strip, orphan SPR', () => {
  assert.equal(stagedManifest.unknowns.length, 9, 'nine fenced unknowns (2 room + 3 UI + 2 bank-group + 2 CG)');
  const joined = stagedManifest.unknowns.join('\n');
  assert.ok(joined.includes('UNKNOWN-ui-wire-art-RESOLVED'), 'wire-art namespace resolved');
  assert.ok(joined.includes('UNKNOWN-lock-strips-RESOLVED'), 'lock container conflict resolved');
  assert.ok(joined.includes('UNKNOWN-synchro-fx-RESOLVED'), 'orphan ids resolved (2181 stays open)');
  assert.ok(joined.includes('436'), 'asset-436 padding fenced (stays unstaged)');
  assert.ok(joined.includes('save-only'), 'save-only banks fenced (staged, why cited)');
  assert.ok(joined.includes('UNKNOWN-effect-cg-STAGED'), 'reachable effect CG staged (why cited)');
  assert.ok(joined.includes('UNKNOWN-large-cg-7'), '7 unknown-loader CG fenced (left alone)');
  assert.deepEqual(stagedManifest.ui, {
    assets: uiGroup.assets,
    nonPixel: uiGroup.nonPixel,
    surfaces: 27,
  }, 'manifest ui row == ui.json');
  // The UI group invents no scene/bank files: scene rows still 0..171 only.
  assert.ok(!stagedManifest.scenes.some((r) => r.scene === 287), 'scene 287 still absent');
  assert.equal(stagedManifest.scenes.length, 172, 'scene rows 172/172');
  assert.equal(stagedManifest.banks.length, 138, 'bank rows 138/138');
});

/* ------------------------- overlay widening (RoP4 job) ----------------------
 * The renderer contract is widened ONCE, deliberately: UI sprites resolve
 * through the overlay resolvers in `src/packs/rop4/render/images.js` (same staged
 * files, same `loadScenePixels` fetch) into a SEPARATE stream the host
 * composites after the room list. The room draw-call format is never
 * extended. No image is opened: ids, dims, counts and guest words only. */

const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');

function guestW32(addr) {
  return fs.readFileSync(BIN4).readUInt32LE(addr);
}

function guestBlTarget(at) {
  const word = guestW32(at);
  assert.equal((word >>> 24) & 0xf, 0xb, `word @${at.toString(16)} is not a BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

test('rop4 uiart overlay: UI draws after the room in a separate pass (byte-verified)', () => {
  assert.equal(ROP4_GAMEFRAME_PRERENDER_ADDR, 0x965d0);
  assert.equal(ROP4_UI_AFTER_ROOM_CALLSITE, 0x96740);
  assert.equal(ROP4_UI_DRAW_FN_ADDR, 0x94a64);
  assert.equal(ROP4_POSTRENDER_ADDR, 0x8a770);
  assert.equal(ROP4_QTE_DRAW_ADDR, 0xc4a7c);
  assert.equal(ROP4_QTE_DRAW_CALLSITE, 0x8a778);
  assert.equal(ROP4_UI_DRAW_SINGLE_ADDR, 0x49964);
  assert.equal(ROP4_UI_DRAW_SUBMENU_ADDR, 0x94b88);
  assert.equal(ROP4_UI_DRAW_SUBMENU_CALLER, 0x96390);
  assert.equal(ROP4_SP_DRAW_SPRITE_AUTO_ADDR, 0xc9a44);
  assert.equal(ROP4_SP_LOAD_SPRITE_RES_ADDR, 0xcb094);
  // Room renders first …
  assert.equal(guestBlTarget(0x8a9ec), 0xa9dfc, 'EventMgr::PreRender @0x8a924 draws the room');
  assert.equal(guestBlTarget(0x96650), 0xa9dfc, 'GameFrame::PreRender @0x965d0 draws the room');
  assert.equal(guestBlTarget(0x96700), 0xa9dfc, 'GameFrame::PreRender second room draw');
  // … then UI in the same frame function (straight-line frame tail order).
  assert.equal(guestBlTarget(0x96740), 0x94a64, 'GameFrame::PreRender draws UI AFTER the room');
  assert.ok(0x96740 > 0x96700, 'UI call site follows the room draw in the frame');
  // QTE/battle/UI overlay is a separate PostRender pass, never DrawObjects.
  assert.equal(guestBlTarget(0x8a778), 0xc4a7c, 'PostRender @0x8a770 -> QTE::draw (sole caller)');
  assert.equal(guestBlTarget(0x8a8b8), 0x49964, 'PostRender draws UI single components');
  assert.equal(guestBlTarget(0x8a8c8), 0x49964, 'PostRender draws UI single components (2)');
  assert.equal(guestBlTarget(0x96390), 0x94b88, 'UI fn @0x96294 -> DrawSubMenu (sole caller)');
  assert.ok(ROP4_UI_AFTER_ROOM_Z.includes('@0x96740'), 'overlay z cites the after-room site');
  assert.ok(ROP4_UI_AFTER_ROOM_Z.includes('@0x8a778'), 'overlay z cites the QTE draw site');
});

test('rop4 uiart overlay: Lock container settles at df2172_0 (draw path, not the pairing table)', () => {
  assert.equal(ROP4_LOCK_INIT_ADDR, 0xae2a8);
  assert.deepEqual({ ...ROP4_LOCK_CONTAINER_IMMS }, { mov: 0xae2c4, add: 0xae2cc });
  assert.deepEqual([...ROP4_LOCK_STRIP_LOAD_SITES], [0xae318, 0xae32c, 0xae340, 0xae354]);
  assert.equal(ROP4_MICROSCOPE_LOAD_SITE, 0xae13c);
  // Container 0x870 + 0xc = 0x87c = 2172, built straight-line in Lock init.
  assert.equal(guestW32(0xae2c4), 0xe3a05e87, 'Lock init: mov r5,#0x870 @0xae2c4');
  assert.equal(guestW32(0xae2cc), 0xe285500c, 'Lock init: add r5,#0xc -> 0x87c = 2172 @0xae2cc');
  assert.equal(guestW32(0xae2d0), 0xe3a06d22, 'Lock init: mov r6,#0x880 (SPR base 2176) @0xae2d0');
  for (const site of ROP4_LOCK_STRIP_LOAD_SITES) {
    assert.equal(guestBlTarget(site), 0xcb094, `Lock strip load @${site.toString(16)} -> SP_LoadSpriteRes`);
  }
  // Same idiom loads the MicroScope strip (corroborates r2=anim, r3=container).
  assert.equal(guestW32(0xae124), 0xe3a02d22, 'MicroScope load: mov r2,#0x880 @0xae124');
  assert.equal(guestW32(0xae128), 0xe3a03e87, 'MicroScope load: mov r3,#0x870 @0xae128');
  assert.equal(guestW32(0xae134), 0xe2822003, 'MicroScope load: add r2,#3 -> 2179 @0xae134');
  assert.equal(guestW32(0xae138), 0xe283300d, 'MicroScope load: add r3,#0xd -> 0x87d = 2173 @0xae138');
  assert.equal(guestBlTarget(0xae13c), 0xcb094, 'MicroScope load @0xae13c -> SP_LoadSpriteRes');
  assert.equal(ROP4_LOCK_STRIP_CONTAINER, 'df2172_0', 'runtime Lock container is df2172_0');
  // Resolver carries the settlement (df2160_0 stays staged, unconsumed here).
  const lock = minigameUiAssets(10);
  assert.equal(lock.panel, 'df2169_0');
  assert.equal(lock.panelBgChild, 10);
  assert.equal(lock.renderAddr, ROP4_MINIGAME_RENDER_ADDR.lock);
  assert.deepEqual(lock.sprites.map((s) => s.def), [2177, 2178, 2182, 2183]);
  assert.ok(lock.sprites.every((s) => s.image === 'df2172_0'), 'all four Lock strips resolve to df2172_0');
  assert.deepEqual(lock.sprites.map((s) => s.status), ['settled', 'settled', 'settled-dangling', 'settled-dangling']);
  assert.ok(uiGroup.assets.includes('df2160_0'), 'df2160_0 stays staged (sibling-owned bytes, untouched)');
});

test('rop4 uiart overlay: dial strip resolves end to end (SPR 2177 -> df2172_0 pixels + dims)', async () => {
  const group = await loadUiImageGroup(fetchJson);
  const pixels = await loadScenePixels(fetchJson, group);
  const row = uiSurfaceRow(group, 'lock-dial');
  assert.equal(row.status, 'staged-with-def');
  assert.deepEqual(uiPixelAssetsForSurface(group, 'lock-dial'), ['df2169_0', 'df2160_0', 'df2172_0']);
  assert.deepEqual([...uiUnresolvedForSurface(group, 'lock-dial')].sort(),
    ['df2177_0(def-only)', 'df2178_0(def-only)', 'df2182_0(def-only)', 'df2183_0(def-only)'].sort());
  const resolved = resolveUiSurfacePixels(group, 'lock-dial', pixels);
  const strips = resolved.find((r) => r.asset === 'df2172_0');
  assert.equal(strips.childCount, 2, 'Lock strip container holds 2 children');
  assert.deepEqual(strips.children.map((c) => [c.index, c.w, c.h]), [[0, 37, 34], [1, 40, 40]]);
  const dial = resolved.find((r) => r.asset === 'df2169_0');
  assert.equal(dial.children.find((c) => c.index === 10).w, 240, 'Lock dial bg child 10 is 240 wide');
  assert.equal(dial.children.find((c) => c.index === 10).h, 240, 'Lock dial bg child 10 is 240 high');
  // Staged bytes are the decoder's bytes (key-only alpha, black opaque).
  const staged = JSON.parse(fs.readFileSync(path.join(IMG, 'df2172_0.json'), 'utf8'));
  const raw = readRaw('df2172_0');
  const decoded = decodeContainer(raw, { name: 'df2172_0' }).children[0].child;
  assert.deepEqual(Buffer.from(expandStagedChild(staged.children[0])), Buffer.from(decodeChildToRgba(decoded)),
    'df2172_0#0 staged RGBA == decoder RGBA');
});

test('rop4 uiart overlay: minigame tile resolves end to end (gameIdx 0 -> df2166_0 63x63)', async () => {
  assert.equal(ROP4_MINIGAME_PANEL_ASSET[0], 'df2166_0');
  assert.equal(ROP4_MINIGAME_PANEL_BG_CHILD[0], 8);
  assert.equal(ROP4_MINIGAME_RENDER_ADDR.block, 0xadaa4);
  const block = minigameUiAssets(0);
  assert.deepEqual([block.family, block.panel, block.panelBgChild], ['block', 'df2166_0', 8]);
  assert.deepEqual(block.sprites, [], 'Block draws panel children only (no SPR def)');
  assert.throws(() => minigameUiAssets(11), /0\.\.10/);
  const group = await loadUiImageGroup(fetchJson);
  const pixels = await loadScenePixels(fetchJson, group);
  const resolved = resolveUiSurfacePixels(group, 'minigame-panels', pixels);
  const panel = resolved.find((r) => r.asset === 'df2166_0');
  assert.equal(panel.childCount, 10, 'Block panel holds 10 children');
  assert.deepEqual(panel.children.slice(0, 8).map((c) => [c.w, c.h]),
    [[63, 63], [63, 63], [63, 63], [63, 63], [63, 63], [63, 63], [63, 63], [63, 63]],
    'children 0..7 are the 63x63 tiles');
  assert.deepEqual([panel.children[8].w, panel.children[8].h], [240, 240], 'child 8 is the 240x240 panel');
  const staged = JSON.parse(fs.readFileSync(path.join(IMG, 'df2166_0.json'), 'utf8'));
  const raw = readRaw('df2166_0');
  const decoded = decodeContainer(raw, { name: 'df2166_0' }).children[0].child;
  assert.deepEqual(Buffer.from(expandStagedChild(staged.children[0])), Buffer.from(decodeChildToRgba(decoded)),
    'df2166_0#0 staged RGBA == decoder RGBA');
  // Overlay entries composite after the room list (frozen, keyed, cited).
  const entries = uiOverlayEntries(group, 'minigame-panels', pixels, { bgChild: 8 });
  assert.ok(entries.length > 10, 'overlay covers every panel child');
  const tile0 = entries.find((e) => e.asset === 'df2166_0' && e.child === 0);
  assert.deepEqual([tile0.w, tile0.h, tile0.key], [63, 63, 0xf81f]);
  assert.equal(tile0.select, ROP4_UNKNOWN_UI_CHILD_SELECT, 'tile choice stays open');
  assert.equal(tile0.x, null, 'unpositioned by default (never invented)');
  assert.equal(tile0.y, null, 'unpositioned by default (never invented)');
  const bg = entries.find((e) => e.asset === 'df2166_0' && e.child === 8);
  assert.ok(bg.select.startsWith('pinned-bg-child 8'), 'panel bg child pinned by the render fn');
  assert.ok(entries.every((e) => e.format === ROP4_UI_OVERLAY_FORMAT && e.z === ROP4_UI_AFTER_ROOM_Z));
  assert.ok(entries.every(Object.isFrozen) && Object.isFrozen(entries));
  // Overlay geometry is derived (blob base + code scale), never stored:
  // keyword boxmore comp16 (x121/y84/wp50/hp50) draws at (321,204).
  assert.deepEqual(ROP4_UI_POS_ADDR, { x: 0xd0460, y: 0xd04f4 });
  assert.deepEqual(ROP4_UI_POS_VENEER, { x: 0x49274, y: 0x49238 });
  assert.deepEqual([...ROP4_UI_POS_CALLSITES], [0x499dc, 0x499f0]);
  assert.equal(guestBlTarget(0x499dc), 0x49274, 'UI_DrawSingleComponent @0x499dc -> PositionX');
  assert.equal(guestBlTarget(0x499f0), 0x49238, 'UI_DrawSingleComponent @0x499f0 -> PositionY');
  const placed = uiOverlayEntries(group, 'keyword', pixels, { x: 321, y: 204 });
  assert.ok(placed.length > 0, 'keyword overlay resolves');
  assert.ok(placed.every((e) => e.x === 321 && e.y === 204), 'caller-measured position rides every entry');
  assert.ok(placed.every(Object.isFrozen) && Object.isFrozen(placed));
  assert.throws(() => uiOverlayEntries(group, 'keyword', pixels, { x: 1.5, y: 2 }), /integers/);
});

test('rop4 uiart overlay: QTE fx resolves (SPR 2180 -> df2174_0, 33 children; cards fenced)', async () => {
  const qte = qteUiAssets();
  assert.deepEqual(qte.fx.map((f) => [f.def, f.image]), [[2180, 'df2174_0']]);
  assert.equal(qte.drawAddr, ROP4_QTE_DRAW_ADDR);
  assert.equal(qte.postRender, ROP4_POSTRENDER_ADDR);
  assert.equal(qte.drawCallsite, ROP4_QTE_DRAW_CALLSITE);
  // Merger load site: QTE::init @0xc56d0 (anim 2180, container 2174).
  assert.equal(guestW32(0xc56d0), 0xe3a02d22, 'QTE::init: mov r2,#0x880 @0xc56d0');
  assert.equal(guestW32(0xc56dc), 0xe2822004, 'QTE::init: add r2,#4 -> 2180 @0xc56dc');
  assert.equal(guestW32(0xc56e4), 0xe283300e, 'QTE::init: add r3,#0xe -> 0x87e = 2174 @0xc56e4');
  assert.equal(guestBlTarget(0xc56ec), 0xcb094, 'QTE::init @0xc56ec -> SP_LoadSpriteRes');
  assert.deepEqual(qte.cards.ids, [...ROP4_QTE_CARD_IDS]);
  assert.equal(qte.cards.shell, ROP4_QTE_CARD_SHELL);
  assert.ok(qte.cards.select.includes('UNKNOWN'), 'card->child selection stays open');
  const group = await loadUiImageGroup(fetchJson);
  const pixels = await loadScenePixels(fetchJson, group);
  const resolved = resolveUiSurfacePixels(group, 'qte-sprites', pixels);
  const fx = resolved.find((r) => r.asset === 'df2174_0');
  assert.equal(fx.childCount, 33, 'QTE fx container holds 33 children');
  // The BigPopup shell rides the synchro surface (cards + shell staged together).
  const syn = resolveUiSurfacePixels(group, 'synchro', pixels);
  const shell = syn.find((r) => r.asset === ROP4_QTE_CARD_SHELL);
  assert.equal(shell.childCount, 6, 'BigPopup shell holds 6 children');
  assert.deepEqual([...uiUnresolvedForSurface(group, 'qte-sprites')].sort(),
    ['card-0x55', 'card-0x56', 'df2180_0(def-only)'].sort());
});

test('rop4 uiart overlay: control wire ids resolve (namespace reversed, bases byte-verified)', async () => {
  // Wire -> def base 1945 (0x799): add r3,#0x790 + add r3,#9 at four sites.
  assert.equal(ROP4_UI_WIRE_DEF_BASE, 1945);
  assert.deepEqual([...ROP4_UI_WIRE_DEF_SITES.add790], [0x4a08c, 0x4a224, 0x49630, 0x49494]);
  assert.deepEqual([...ROP4_UI_WIRE_DEF_SITES.add9], [0x4a090, 0x4a228, 0x49634, 0x4949c]);
  assert.equal(guestW32(0x4a08c), 0xe2833e79, 'TopState: add r3,#0x790 @0x4a08c');
  assert.equal(guestW32(0x4a090), 0xe2833009, 'TopState: add r3,#9 @0x4a090');
  assert.equal(guestW32(0x49630), 0xe2833e79, 'UI_SetComponentSingle: add r3,#0x790 @0x49630');
  // Image base 1886 (0x75e): mov #0x750 + add #0xe at four sites.
  assert.equal(ROP4_UI_WIRE_IMG_BASE, 1886);
  assert.deepEqual([...ROP4_UI_WIRE_IMG_SITES.mov750], [0x4a03c, 0x4a1d4, 0x49628, 0x49484]);
  assert.deepEqual([...ROP4_UI_WIRE_IMG_SITES.addE], [0x4a044, 0x4a1dc, 0x49644, 0x49490]);
  assert.equal(guestW32(0x4a03c), 0xe3a03e75, 'TopState: mov r3,#0x750 @0x4a03c');
  assert.equal(guestW32(0x4a044), 0xe283300e, 'TopState: add r3,#0xe @0x4a044');
  // Index copy (blob +0x1a -> [frame+0x5c]) + loader + draw.
  assert.equal(ROP4_UI_WIRE_INDEX_COPY_ADDR, 0xce5c8);
  assert.equal(guestW32(0xce608), 0xe1d001ba, 'loadResIndex: ldrh r0,[r1,#0x1a] @0xce608');
  assert.equal(guestW32(0xce614), 0xe18100b3, 'loadResIndex: strh r0,[r1,r3] @0xce614');
  assert.equal(ROP4_UI_WIRE_LOADER_ADDR, 0xcb14c);
  assert.equal(guestBlTarget(0x4a0ac), 0xcb14c, 'TopState @0x4a0ac -> SP_LoadAutoSprite_GbmDataIdx');
  assert.equal(guestBlTarget(0x4a244), 0xcb14c, 'ReturnFrame @0x4a244 -> SP_LoadAutoSprite_GbmDataIdx');
  assert.equal(guestBlTarget(0x49658), 0xcb14c, 'UI_SetComponentSingle @0x49658 -> SP_LoadAutoSprite_GbmDataIdx');
  assert.equal(guestBlTarget(0x494b8), 0xcb14c, 'UI_SetComponentActivated @0x494b8 -> SP_LoadAutoSprite_GbmDataIdx');
  assert.equal(ROP4_UI_WIRE_MERGER_CALLSITE, 0xcb260);
  assert.equal(guestBlTarget(0xcb260), 0x9ea64, 'auto loader @0xcb260 -> LoadGbmMerger (id = 1886 + table)');
  assert.equal(ROP4_UI_WIRE_DRAW_CALLSITE, 0x49810);
  assert.equal(guestBlTarget(0x49810), 0xc9a44, 'UI_DrawSprite @0x49810 -> SP_DrawSpriteAuto');
  // Every numeric art id controls.js declares resolves; unknown ids fail
  // closed (fail-closed for the unstaged, never guessed).
  const wireIds = new Set();
  for (const c of CONTROLS_ROP4) {
    const walk = (v) => {
      if (typeof v === 'number') wireIds.add(v);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(c.art);
  }
  assert.ok(wireIds.has(49) && wireIds.has(51) && wireIds.has(2) && wireIds.has(169),
    'keyword/title wire ids in the sweep');
  for (const id of wireIds) {
    const got = resolveControlWireArt(id);
    assert.ok(got.length >= 1, `wire ${id} resolves`);
    for (const r of got) {
      assert.equal(r.def, 1945 + id, `wire ${id} def == 1945 + wire`);
      assert.equal(r.image, `df${1886 + r.table}_0`, `wire ${id} image == 1886 + table`);
      assert.ok(uiGroup.assets.includes(r.image), `wire ${id} container ${r.image} staged`);
    }
  }
  assert.throws(() => resolveControlWireArt(51.5), /integer/);
  assert.throws(() => resolveControlWireArt(9999), /no staged container/);
  const group = await loadUiImageGroup(fetchJson);
  const pixels = await loadScenePixels(fetchJson, group);
  assert.equal(uiSurfaceRow(group, 'keyword').status, 'staged');
  const kw = resolveUiSurfacePixels(group, 'keyword', pixels);
  assert.deepEqual(kw.map((r) => r.asset).sort(), ['df1886_0', 'df1902_0', 'df1918_0']);
  const title = resolveUiSurfacePixels(group, 'title-touch', pixels);
  assert.deepEqual(title.map((r) => r.asset), ['df1944_0']);
  assert.deepEqual([...uiUnresolvedForSurface(group, 'keyword')], [], 'keyword has no remainder');
  assert.deepEqual([...uiUnresolvedForSurface(group, 'lock-dial')].sort(),
    ['df2177_0(def-only)', 'df2178_0(def-only)', 'df2182_0(def-only)', 'df2183_0(def-only)'].sort());
  assert.throws(() => resolveUiSurfacePixels(group, 'qte-hotspot', pixels), /no-art/);
  assert.throws(() => resolveUiSurfacePixels(group, 'no-such-surface', pixels), /not listed/);
});

test('rop4 uiart overlay: 2184/2185 resolve as direct image loads, 2181 stays open', async () => {
  assert.ok(ROP4_UNKNOWN_SYNCHRO_FX.includes('2181'), 'UNKNOWN names the orphan SPR');
  const synchro = minigameUiAssets(5);
  assert.equal(synchro.panel, 'df2165_0');
  assert.equal(synchro.panelBgChild, 27);
  assert.deepEqual(synchro.sprites.map((s) => s.def), [2181]);
  assert.equal(synchro.sprites[0].image, null, 'SPR 2181 claims no container (unattributed, no pairing)');
  assert.equal(synchro.sprites[0].status, 'open-unattributed');
  assert.ok(!('2184' in ROP4_MINIGAME_SPR_IMAGE) && !('2185' in ROP4_MINIGAME_SPR_IMAGE),
    '2184/2185 are not SPR defs — no entry, by design');
  assert.ok(!('2184' in ROP4_QTE_FX_IMAGE), 'QTE map claims no gauge/game-start image');
  // 2184/2185 are image ids with direct merger loads (byte-verified).
  assert.equal(guestW32(0x9ab14), 0xe3a01d22, 'GameStart::Init: mov r1,#0x880 @0x9ab14');
  assert.equal(guestW32(0x9ab1c), 0xe2811008, 'GameStart::Init: add r1,#8 -> 0x888 = 2184 @0x9ab1c');
  assert.equal(guestBlTarget(0x9ab24), 0x9ea64, 'GameStart::Init @0x9ab24 -> LoadGbmMerger (2184)');
  assert.equal(guestW32(0x52d28), 0xe3a05d22, 'Mission::CM_LoadGageImg: mov r5,#0x880 @0x52d28');
  const group = await loadUiImageGroup(fetchJson);
  assert.ok(group.assets.includes('df2184_0') && group.assets.includes('df2185_0'),
    'gamestart + gauge images staged in the UI group');
  assert.equal(uiSurfaceRow(group, 'gamestart').status, 'staged');
  assert.equal(uiSurfaceRow(group, 'gauge').status, 'staged');
  // DoorBlock anim settled with its load site (was weak-cite).
  assert.equal(ROP4_MINIGAME_SPR_IMAGE[2176].status, 'settled');
  assert.equal(guestW32(0xae984), 0xe3a03e87, 'DoorBlock init: mov r3,#0x870 @0xae984');
  assert.equal(guestW32(0xae994), 0xe283300b, 'DoorBlock init: add r3,#0xb -> 0x87b = 2171 @0xae994');
  assert.equal(guestW32(0xae99c), 0xe3a02d22, 'DoorBlock init: mov r2,#0x880 = 2176 @0xae99c');
  assert.equal(guestBlTarget(0xae9a0), 0xcb094, 'DoorBlock init @0xae9a0 -> SP_LoadSpriteRes');
  const door = minigameUiAssets(4);
  assert.equal(door.sprites[0].image, 'df2171_0');
  const pixels = await loadScenePixels(fetchJson, group);
  const doorResolved = resolveUiSurfacePixels(group, 'doorblock', pixels);
  assert.deepEqual(doorResolved.find((r) => r.asset === 'df2171_0').children.map((c) => [c.w, c.h]),
    [[81, 84], [40, 41]]);
  const game = resolveUiSurfacePixels(group, 'gamestart', pixels);
  assert.deepEqual(game.find((r) => r.asset === 'df2184_0').children.map((c) => [c.w, c.h]),
    [[224, 20], [22, 24]]);
  assert.deepEqual(game.find((r) => r.asset === 'df2132_0').children.map((c) => [c.w, c.h]), [[6, 9]]);
  const gauge = resolveUiSurfacePixels(group, 'gauge', pixels);
  assert.deepEqual(gauge.find((r) => r.asset === 'df2185_0').children.map((c) => [c.w, c.h]), [[1, 12]]);
});

test('rop4 uiart overlay: room contract untouched, overlay tag distinct', async () => {
  assert.equal(DRAWLIST_FORMAT, 'roomofprey4-room-drawlist-v1', 'room draw-list format unchanged');
  assert.notEqual(ROP4_UI_OVERLAY_FORMAT, DRAWLIST_FORMAT, 'overlay is a separate stream, not a room kind');
  assert.equal(ROP4_UI_OVERLAY_FORMAT, 'roomofprey4-ui-overlay-v1');
  assert.ok(ROP4_UNKNOWN_UI_CHILD_SELECT.startsWith('UNKNOWN-'), 'child select stays a named UNKNOWN');
  // The room resolvers keep their shape (spot: background call unchanged).
  const { pixelAssetsForCall } = await import("../../../src/packs/rop4/render/images.js");
  assert.deepEqual(pixelAssetsForCall({ kind: 'background', asset: 'df524_0' }), ['df524_0']);
  assert.throws(() => pixelAssetsForCall({ kind: 'ui-panel' }), /unknown draw-call kind/,
    'room resolvers refuse overlay kinds — no quiet widening');
});
});

// --- tests/rop4-unreferenced.test.js ---
await __suiteDescribe("rop4-unreferenced", async () => {
/** RoP4: the unreferenced assets, re-partitioned four ways (RoP4-unreferenced).
 *
 * The image census is 2,881/2,881 arithmetically (served children in served
 * records + 1,494 unreferenced children in 374 records) — but the
 * MiniMap costing job proved "unreferenced" already means "referenced by a
 * frame nobody had built yet" for at least four assets (the map picture
 * strip). This job re-partitions the 385 WITHOUT restaging anything:
 *
 *   B (121): referenced by a frame the port has not built (or built surface
 *           with unbuilt extras) — per-frame attribution list included:
 *           32 UI-auto/direct (old; was 33 — df2120 staged as the select-timer
 *           digit strip) + 83 portraits (CharMenu table-driven
 *           chain) + 3 cursor (Cursor::LoadRes) + 2 contact (Contact::Init,
 *           excluded frame) + 1 help (Help::Init).
 *   A (247): genuinely unreferenced by anything in the corpus: 48 old
 *           (19 chrome + 29 room spares) + 172 glyph second-part spares
 *           (the font loader cites only 0x693/0x694) + 27 shell spares.
 *   C (0):  referenced by something the census grouping rule missed.
 *   U (15): unattributed either way (7 CG, REACHABLE-UNPROVEN: 1496
 *           zero-loader corpus-wide + 1504/1513/1514/1516/1517/1518 at
 *           unreachable-only sites; + 6 banners, REACHABLE-UNPROVEN + 2 gauge
 *           strip-neighbours 2186/2187, CONFIRMED LIVE GAP: three
 *           table-dispatched gauge draws blit them via @0x9e7a8, port
 *           pixel-less, unstaged). df2199 left U for A (zero-loader
 *           re-derived binary-wide, 14 children, paints 4,138).
 *           The four earlier U live gaps (2123/2124/2128/2196) were staged out,
 *           and now the 23 argrole event-sprite gaps with them (LoadEvtSpr
 *           @0x81100 img 1491+t0, draw fn @0x811ac).
 *
 * A move back to 33 / 48 / 0 / 331 would mean the portrait/cursor/contact/
 * help/glyph/shell attributions below were reverted and the 248 are
 * unattributed again. A move of U back to 38 / staged back to 502 would mean
 * the argrole-23 verdicts below were reverted: the 23 staged event sprites
 * would paint nothing in reachable play again. A move of U back to 39 / A
 * back to 247 would mean the last39 verdicts below were reverted: df2199's
 * zero-loader re-derivation (U->A) and the 2186/2187 live-gap draw arms
 * (still U, now flagged).
 *
 * Measurement only. No image is ever opened: ids, dims, byte lengths,
 * hashes and counts. Hashes live in fixtures, never bytes. No `src/` write,
 * no `public/assets4` write, no lane write, no sweep, no browser run.
 *
 * Measurement only. No image is ever opened: ids, dims, byte lengths,
 * hashes and counts. Hashes live in fixtures, never bytes. No `src/` write,
 * no `public/assets4` write, no lane write, no sweep, no browser run.
 *
 * Owned files only: this test + `tests/fixtures/rop4-unreferenced/**` +
 * `.analysis/rop4/spec-content/unreferenced.md`. New files only.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-unreferenced');
const SCENARIO_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const OP80_TARGETS_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-addressing', 'op80-targets.json');

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
const uiDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
const censusFix = JSON.parse(fs.readFileSync(path.join(FIX, 'census.json'), 'utf8'));
const wiresFix = JSON.parse(fs.readFileSync(path.join(FIX, 'wires.json'), 'utf8'));
const defFix = JSON.parse(fs.readFileSync(path.join(FIX, 'defmap.json'), 'utf8'));
const bucketsFix = JSON.parse(fs.readFileSync(path.join(FIX, 'buckets.json'), 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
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

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from the RoP4 analysis manifest`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} dump absent although the corpus declares it`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return bytes;
}

/* ---------------- census pins: the 420 and the 2,881 ---------------- */

test('rop4 unreferenced: census pins — 370 records, 1,474 children, 2,881 total', () => {
  // Was 420 / 1,671. Thirty-five of those records were never unreferenced in
  // the sense the word implied: op20/21/25 show them in reachable play and
  // the port painted nothing. They are staged now, so they left this list —
  // which is exactly the movement this audit predicted when it called
  // "2,881/2,881 accounted for" true and misleading. The 2,881 itself does
  // not move and must not. A 36th left with the df2120 select-timer digit
  // strip (DrawSTimer @0x85a3c paints it; prior attribution bucket B
  // routeselect-direct), taking a child with it: 383/1503 -> 382/1502.
  // The eight minimap pictures, then the help illustration df2131_0,
  // and now the cursor trio df1876..df1878 left as well.
  const unref = stagedManifest.coverage.unreferenced;
  assert.equal(unref.length, 370, 'unreferenced records 370/370 (was 373; the cursor trio df1876..df1878 staged out; before 374 the help illustration, 382 the eight minimap pictures)');
  assert.deepEqual([...unref].sort(), unref, 'unreferenced list sorted');
  assert.equal(new Set(unref).size, 370, 'unreferenced names unique');
  assert.ok(!unref.includes('df2120_0'), 'df2120_0 no longer unreferenced (the select-timer digit strip is staged)');
  assert.ok(!unref.includes('df2131_0'), 'df2131_0 no longer unreferenced (the Help illustration is staged via Help::Init @0x9f828)');
  assert.ok(!unref.includes('df1876_0'), 'df1876_0 no longer unreferenced (cursor hand image staged)');
  assert.ok(!unref.includes('df1877_0'), 'df1877_0 no longer unreferenced (cursor foot image staged)');
  assert.ok(!unref.includes('df1878_0'), 'df1878_0 no longer unreferenced (cursor effect image staged)');
  assert.equal(stagedManifest.coverage.total, '2881/2881', 'census total');
  assert.deepEqual(
    [stagedManifest.coverage.servedRecords, stagedManifest.coverage.servedChildren,
      stagedManifest.coverage.unreferencedRecords, stagedManifest.coverage.unreferencedChildren],
    [540, 1407, 370, 1474],
    'census splits after the cursor sprite family was staged (was [537, 1388, 373, 1493] with the help illustration, [536, 1387, 374, 1494] with the eight minimap pictures, [528, 1379, 382, 1502] with the df2120_0 digit strip)',
  );
  // The icon precedent stays outside: df483_0 is in neither census group.
  assert.ok(!unref.includes('df483_0'), 'df483_0 not in unreferenced (182-icon game-wide singleton, filed non-image)');
  assert.equal(bucketsFix.total, 370, 'fixture total 370/370 (8 CG + 4 draw-arm + 23 argrole + 2 gauge + 1 select-timer + 8 minimap + 1 help + 3 cursor records staged out)');
  assert.deepEqual(
    [bucketsFix.buckets.B.length, bucketsFix.buckets.A.length, bucketsFix.buckets.C.length, bucketsFix.buckets.U.length],
    [109, 248, 0, 13],
    're-partition 109 / 248 / 0 / 13 (B dropped df2120 + 8 minimap + df2131 help + 3 cursor df1876..df1878; U dropped 2 gauge strips; 7 CG + 6 banners stay)',
  );
  const all = [...bucketsFix.buckets.B, ...bucketsFix.buckets.A, ...bucketsFix.buckets.C, ...bucketsFix.buckets.U].map((r) => r.asset);
  assert.deepEqual([...all].sort(), unref, 'buckets cover exactly the 370, once each');
});

test('rop4 unreferenced: every one of the 420 re-decodes here (1,505 live kids after the argrole-23 staging; fixture still sums 1,671)', () => {
  assert.equal(censusFix.records, 420, 'fixture records 420/420');
  assert.equal(censusFix.rows.length, 420, 'fixture rows 420/420');
  let containers = 0;
  let raw = 0;
  let kids = 0;
  for (const row of censusFix.rows) {
    const bytes = readRaw(row.asset);
    assert.equal(bytes.length, row.size, `${row.asset}: size == fixture`);
    assert.equal(sha256(bytes), row.sha256, `${row.asset}: sha256 == fixture`);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name: row.asset, decodeChildren: false });
    } catch {
      framed = null;
    }
    const dims = {};
    if (framed) {
      for (const c of framed.children) {
        const k = decodeChild(c.bytes, { name: `${row.asset} child` });
        dims[`${k.w}x${k.h}/${k.bpp}`] = (dims[`${k.w}x${k.h}/${k.bpp}`] || 0) + 1;
      }
      assert.equal(row.kind, 'container', `${row.asset}: kind == fixture`);
      assert.equal(row.kids, framed.childCount, `${row.asset}: kids == fixture`);
      containers += 1;
    } else {
      const k = decodeChild(bytes, { name: `${row.asset}:raw` });
      dims[`${k.w}x${k.h}/${k.bpp}`] = 1;
      assert.equal(row.kind, 'raw-single', `${row.asset}: kind == fixture`);
      assert.equal(row.kids, 1, `${row.asset}: raw single holds one child`);
      raw += 1;
    }
    assert.deepEqual(row.dims, dims, `${row.asset}: dims == fixture`);
    kids += row.kids;
  }
  assert.equal(containers, 301, 'unreferenced containers 301/301');
  assert.equal(raw, 119, 'unreferenced raw singles 119/119');
  assert.equal(kids, 1671, 'unreferenced children 1671/1671');
  assert.equal(1210 + kids, 2881, 'served + unreferenced = 2881/2881 (arithmetic intact)');
});

/* ---------------- UI-auto namespace re-derived, not trusted ---------------- */

test('rop4 unreferenced: wire+1945=def, container=1886+slot re-derived from sources', () => {
  // Code pins for the namespace (uiauto.md): def = wire + 1945, container base 1886.
  assert.equal(guestW32(0x4a08c), 0xe2833e79, 'TopState @0x4a08c add r3,#0x790 (1945 base lo)');
  assert.equal(guestW32(0x4a090), 0xe2833009, 'TopState @0x4a090 add r3,#9 (1945 base hi)');
  // Every blob wire 0..173 has a def record; re-parse slots from raw bytes.
  for (let w = 0; w <= 173; w += 1) {
    const fix = defFix.defs[w];
    const dn = `df${1945 + w}_0`;
    if (!byName.has(dn)) {
      assert.equal(fix, null, `wire ${w}: no def record, fixture agrees`);
      continue;
    }
    const bytes = readRaw(dn);
    const n = bytes[1];
    assert.ok(bytes.length >= 2 + 2 * n, `def ${dn}: ${bytes.length} bytes hold ${n} slots`);
    const slots = Array.from({ length: n }, (_, i) => bytes[2 + 2 * i] | (bytes[3 + 2 * i] << 8));
    assert.equal(fix.def, dn, `wire ${w}: def == fixture`);
    assert.equal(fix.n, n, `wire ${w}: n == fixture`);
    assert.deepEqual(fix.slots, slots, `wire ${w}: slots == fixture`);
    assert.deepEqual(fix.containers, slots.map((s) => 1886 + s), `wire ${w}: containers == fixture`);
  }
  // Method validation: every STAGED UI-auto prediction in the stage script's
  // table resolves to a staged file (the formula is corroborated, not assumed).
  const stagedSet = new Set(uiDoc.assets);
  const predictedStaged = [1886, 1889, 1890, 1892, 1893, 1895, 1896, 1897, 1899, 1901, 1902, 1910, 1918, 1921, 1928, 1941, 1944];
  for (const c of predictedStaged) assert.ok(stagedSet.has(`df${c}_0`), `df${c}_0 staged (formula corroborated)`);
  // No def slot anywhere cites offsets 8/57: 1894/1943 are wire-orphans.
  // Slot 5 IS cited (wire 89 = def df2034_0) and slot 23 (df1909_0) by wires
  // 48/74 — but wires 74/89 ship ZERO comps in the 27-scene blob, and wire 48
  // only frameless ones: ghost-wire consumers, still genuinely unreferenced.
  const cited = new Set();
  for (const d of Object.values(defFix.defs)) {
    if (d && d.slots) for (const s of d.slots) cited.add(s);
  }
  for (const orphan of [8, 57]) {
    assert.ok(!cited.has(orphan), `no def cites slot ${orphan} (df${1886 + orphan}_0 has no wire consumer)`);
  }
  assert.ok(cited.has(5), 'slot 5 cited (wire-89 def df2034_0 exists)');
  const blobWires = new Set();
  for (const sc of wiresFix.scenes) for (const c of sc.comps) blobWires.add(c.wire);
  for (const ghost of [74, 89]) {
    assert.ok(!blobWires.has(ghost), `wire ${ghost} ships no blob comp (ghost-wire consumer)`);
  }
});

test('rop4 unreferenced: blob walk exact-EOF, 27 scenes, framed-wire attribution re-derived', () => {
  const bytes = readRaw(wiresFix.record);
  assert.equal(bytes.length, wiresFix.size, 'blob size == fixture');
  let off = 0;
  const u8 = () => bytes[off++];
  const s16 = () => {
    const v = bytes[off] | (bytes[off + 1] << 8);
    off += 2;
    return v & 0x8000 ? v - 0x10000 : v;
  };
  off += 1 + u8() + 2;
  assert.equal(off, 0x11, 'sceneCount at file+0x11');
  assert.equal(u8(), wiresFix.scenes.length, 'scene count == fixture');
  let compTotal = 0;
  const framedBy = {};
  for (const sc of wiresFix.scenes) {
    const sl = u8();
    const sname = Buffer.from(bytes.slice(off, off + sl)).toString().replace(/\0/g, '');
    off += sl;
    assert.equal(sname, sc.name, `scene ${sc.scene}: name == fixture`);
    u8();
    const cc = u8();
    assert.equal(cc, sc.comps.length, `scene ${sc.scene}: comp count == fixture`);
    for (const fx of sc.comps) {
      const at = off;
      const cl = u8();
      const label = Buffer.from(bytes.slice(off, off + cl)).toString().replace(/\0/g, '');
      off += cl;
      const x = s16();
      const y = s16();
      const wp = u8();
      const hp = u8();
      const art = u8();
      u8();
      const nf = u8();
      off += nf * 8;
      const nsub = u8();
      off += nsub * 0x56;
      assert.equal(label, fx.label, `scene ${sc.scene} comp ${fx.comp}: label == fixture`);
      assert.equal(art, fx.wire, `scene ${sc.scene} comp ${fx.comp}: wire == fixture`);
      assert.equal(nf, fx.frames, `scene ${sc.scene} comp ${fx.comp}: frames == fixture`);
      assert.equal(`0x${at.toString(16)}`, fx.at, `scene ${sc.scene} comp ${fx.comp}: offset == fixture`);
      void x; void y; void wp; void hp;
      compTotal += 1;
      if (nf > 0) (framedBy[art] = framedBy[art] || []).push(`${sc.scene}:${fx.comp}:${label}`);
    }
  }
  assert.equal(off, bytes.length, 'blob walk exact EOF');
  assert.equal(compTotal, 685, 'components 685/685');
  // Recompute the UI-auto bucket split from wire+def+framed and require the fixture.
  const wiresFor = {};
  for (const [w, d] of Object.entries(defFix.defs)) {
    if (!d || !d.containers) continue;
    for (const ct of d.containers) (wiresFor[ct] = wiresFor[ct] || []).push(Number(w));
  }
  const recomputedB = new Set();
  const recomputedA = new Set();
  for (const row of censusFix.rows) {
    const id = parseInt(row.asset.slice(2), 10);
    if (id < 1886 || id > 1944 || id === 2120 || id === 2127 || (id >= 2188 && id <= 2195)) continue;
    const framed = [];
    for (const w of (wiresFor[id] || [])) for (const fc of (framedBy[w] || [])) framed.push(`w${w}@${fc}`);
    if (framed.length) recomputedB.add(row.asset);
    else recomputedA.add(row.asset);
  }
  const fixB = new Set(bucketsFix.buckets.B.filter((r) => r.via === 'ui-auto-framed').map((r) => r.asset));
  // The 199 A-promotions (glyph/shell spares) carry their own vias; the
  // UI-auto re-derivation below covers only the 19 original chrome entries.
  const OLD_A_VIAS = new Set(['ghost-wire-only', 'no-wire-consumer', 'ui-auto-frameless-only']);
  const fixA = new Set(bucketsFix.buckets.A.filter((r) => OLD_A_VIAS.has(r.via)).map((r) => r.asset));
  assert.deepEqual([...recomputedB].sort(), [...fixB].sort(), 'ui-auto-framed set == fixture (23 assets)');
  assert.deepEqual([...recomputedA].sort(), [...fixA].sort(), 'ui-auto-frameless/orphan set == fixture (19 assets)');
  assert.equal(fixB.size, 23, 'ui-auto-framed containers 23/23');
  assert.equal(fixA.size, 19, 'ui-auto-frameless/orphan containers 19/19');
});

/* ---------------- direct-load pins: words, not claims ---------------- */

test('rop4 unreferenced: Timeline df2127_0 merger load re-read from the binary', () => {
  // Timeline::Init tail: mov r1,#0x840 @0xccae4, add r1,#0xf @0xccaec, B LoadGbmMerger @0xccaf4.
  assert.equal(guestW32(0xccae4), 0xe3a01d21, 'timeline tail @0xccae4 mov r1,#0x840 (2112)');
  assert.equal(guestW32(0xccaec), 0xe281100f, 'timeline tail @0xccaec add r1,#0xf (-> 0x84f = 2127)');
  assert.equal(guestBranchTarget(0xccaf4), 0x9ea64, 'timeline tail @0xccaf4 -> LoadGbmMerger');
  // df2127_0 is a 1-child container (42x26/4), not a raw single.
  const framed = decodeContainer(readRaw('df2127_0'), { name: 'df2127_0', decodeChildren: false });
  assert.equal(framed.childCount, 1, 'df2127_0 holds one child');
  const k = decodeChild(framed.children[0].bytes, { name: 'df2127_0 child[0]' });
  assert.equal(k.w, 42, 'df2127_0 width 42');
  assert.equal(k.h, 26, 'df2127_0 height 26');
});

test('rop4 unreferenced: RouteSelect df2120_0 merger load re-read from the binary', () => {
  // EventMgr::LoadRouteSelect: mov r1,#0x840 @0x8790c, add r1,#8 @0x87914, BL merger @0x87918.
  assert.equal(guestW32(0x8790c), 0xe3a01d21, 'routeselect @0x8790c mov r1,#0x840');
  assert.equal(guestW32(0x87914), 0xe2811008, 'routeselect @0x87914 add r1,#8 (-> 0x848 = 2120)');
  assert.equal(guestBranchTarget(0x87918), 0x9ea64, 'routeselect @0x87918 -> LoadGbmMerger');
});

test('rop4 unreferenced: minimap strip loader re-read (LoadGbm 0x88c+b-1, fixed 2195)', () => {
  assert.equal(guestW32(0xb41d8), 0xe2810d22, 'loader @0xb41d8 add r0,r1,#0x880');
  assert.equal(guestW32(0xb41dc), 0xe280000c, 'loader @0xb41dc add #0xc (-> 0x88c base)');
  assert.equal(guestBranchTarget(0xb41e0), 0x9ead8, 'loader @0xb41e0 -> GrpMgr::LoadGbm');
  assert.equal(guestW32(0xb48fc), 0xe3a01007, 'init @0xb48fc mov r1,#7 (fixed image 7 -> 0x88c+7 = 2195)');
  // Strip dims re-decoded (numbers only): seven 178x116 + one 24x18.
  for (const name of ['df2188_0', 'df2189_0', 'df2190_0', 'df2191_0', 'df2192_0', 'df2193_0', 'df2194_0']) {
    const k = decodeChild(readRaw(name), { name: `${name}:raw` });
    assert.equal(k.w, 178, `${name} width`);
    assert.equal(k.h, 116, `${name} height`);
  }
  const kf = decodeChild(readRaw('df2195_0'), { name: 'df2195_0:raw' });
  assert.deepEqual([kf.w, kf.h], [24, 18], 'df2195_0 fixed 24x18');
});

test('rop4 unreferenced: Contact::Init @0x580cc loads shells 2129+2130 (named, bucket B)', () => {
  // The "unnamed frame" is Contact::Init (288 B @0x580cc, next symbol
  // CostumePageBase::CP_GetCharIndex @0x58368): one symbol read, done.
  // mov r1,#0x850 (2128) @0x58164, add r1,#1 @0x5816c (-> 2129), BL merger @0x58174.
  assert.equal(guestW32(0x58164), 0xe3a01e85, '@0x58164 mov r1,#0x850 (2128)');
  assert.equal(guestW32(0x5816c), 0xe2811001, '@0x5816c add r1,#1 (-> 2129)');
  assert.equal(guestBranchTarget(0x58174), 0x9ea64, '@0x58174 -> LoadGbmMerger (2129)');
  // mov r1,#0x850 @0x581a4, add r1,#2 @0x581ac (-> 0x852 = 2130), BL merger @0x581b0.
  assert.equal(guestW32(0x581a4), 0xe3a01e85, '@0x581a4 mov r1,#0x850 (2128)');
  assert.equal(guestW32(0x581ac), 0xe2811002, '@0x581ac add r1,#2 (-> 0x852 = 2130)');
  assert.equal(guestBranchTarget(0x581b0), 0x9ea64, '@0x581b0 -> LoadGbmMerger');
  for (const a of ['df2129_0', 'df2130_0']) {
    const hit = bucketsFix.buckets.B.find((r) => r.asset === a);
    assert.ok(hit, `${a} sits in B (loader real AND frame named: Contact, excluded from build)`);
    assert.match(hit.frame, /contact/, `${a} B-frame is contact`);
  }
  // A move back to UNKNOWN means the Contact::Init symbol read above was
  // reverted; the words stay either way.
});

test('rop4 unreferenced: Help::Init @0x9f700 loads the illustration 2131 (staged out of bucket B)', () => {
  // mov r1,#0x850 (2128) @0x9f81c, add r1,#3 @0x9f824 (-> 2131), BL merger @0x9f828.
  assert.equal(guestW32(0x9f81c), 0xe3a01e85, '@0x9f81c mov r1,#0x850 (2128)');
  assert.equal(guestW32(0x9f824), 0xe2811003, '@0x9f824 add r1,#3 (-> 2131)');
  assert.equal(guestBranchTarget(0x9f828), 0x9ea64, '@0x9f828 -> LoadGbmMerger (2131)');
  // The Help (2,25) frame was built (render/rop4/help.js) and the 226x80/4
  // illustration staged, so df2131_0 left bucket B for nowServed.moved.
  // A move back into B means the system-menu build was reverted: the Help
  // illustration is unstaged again and the frame paints no illustration.
  const hit = bucketsFix.nowServed.moved.find((r) => r.entry.asset === 'df2131_0');
  assert.ok(hit, 'df2131_0 moved to nowServed.moved (staged out of B by the help-frame build)');
  assert.equal(hit.bucket, 'B', 'df2131_0 came out of bucket B');
  assert.match(hit.entry.frame, /help/, 'df2131_0 nowServed frame is help');
  assert.ok(!bucketsFix.buckets.B.some((r) => r.asset === 'df2131_0'), 'df2131_0 no longer sits in B');
  assert.ok(fs.existsSync(path.join(IMG, 'df2131_0.json')), 'df2131_0 is staged');
});

/* ---------------- bucket C is empty: the grouping rule missed nothing ---------------- */

test('rop4 unreferenced: no scene or bank references any of the 420 (bucket C empty, re-derived)', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FIXTURE, 'utf8')));
  assert.equal(scenario.sceneCount, 172, 'scenes 172/172');
  const union = new Set();
  for (const [, scene] of scenario.byScene) {
    const mf = decodeRoP4MapFile(readRaw(`df${scene.header.mapFile}_0`), { name: `df${scene.header.mapFile}_0` });
    union.add(`df${0x1e4 + scene.header.bg}_0`);
    for (const e of mf.keyedA) union.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) union.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) union.add(`df${1460 + e[0]}_0`);
  }
  const targets = JSON.parse(fs.readFileSync(OP80_TARGETS_FIXTURE, 'utf8'));
  const SAVE_ONLY = [368, 369, 376, 378, 382, 437, 471, 472, 473, 474, 476, 477, 478, 479, 480];
  for (const { target, asset } of targets.overDistinct.map(({ target, asset }) => ({ target, asset }))) {
    void target;
    const bank = scenario.bySystem.get(asset);
    const mf = decodeRoP4MapFile(readRaw(`df${bank.header.mapFile}_0`), { name: `df${bank.header.mapFile}_0` });
    union.add(`df${0x1e4 + bank.header.bg}_0`);
    for (const e of mf.keyedA) union.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) union.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) union.add(`df${1460 + e[0]}_0`);
  }
  for (const asset of SAVE_ONLY) {
    const bank = scenario.bySystem.get(asset);
    const mf = decodeRoP4MapFile(readRaw(`df${bank.header.mapFile}_0`), { name: `df${bank.header.mapFile}_0` });
    union.add(`df${0x1e4 + bank.header.bg}_0`);
    for (const e of mf.keyedA) union.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) union.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) union.add(`df${1460 + e[0]}_0`);
  }
  const unref = new Set(stagedManifest.coverage.unreferenced);
  for (const name of unref) {
    assert.ok(!union.has(name), `${name}: no scene/bank table cites it (bucket C stays empty)`);
  }
  // UI group likewise cites none of the 420.
  for (const a of uiDoc.assets) assert.ok(!unref.has(a), `${a}: UI-served, not listed unreferenced`);
  // Every staged df file serves a non-unreferenced asset.
  for (const f of fs.readdirSync(IMG).filter((x) => x.startsWith('df') && x.endsWith('.json'))) {
    assert.ok(!unref.has(f.replace(/\.json$/, '')), `${f}: staged file claims no unreferenced asset`);
  }
  assert.equal(bucketsFix.buckets.C.length, 0, 'bucket C 0/0: the census meaning holds, its arithmetic holds');
});

/* ---------------- per-frame attribution list (the valuable half) ---------------- */

test('rop4 unreferenced: bucket B pins the frame for every one of the original 33 (24 left, df2120 + the 8 minimap staged)', () => {
  // The 33 ORIGINAL bucket-B entries (the 89 promotions carry their own
  // pins in the portrait/cursor/contact/help tests below). df2120_0 was the
  // 33rd (routeselect-direct) and has now STAGED (select-timer digit strip,
  // DrawSTimer @0x85a3c), so it left bucket B for nowServed.moved; 32 remain.
  const old33 = new Set(['df1887_0', 'df1888_0', 'df1898_0', 'df1908_0', 'df1912_0', 'df1913_0', 'df1914_0', 'df1915_0', 'df1916_0', 'df1917_0', 'df1919_0', 'df1924_0', 'df1925_0', 'df1926_0', 'df1927_0', 'df1930_0', 'df1931_0', 'df1932_0', 'df1933_0', 'df1935_0', 'df1936_0', 'df1938_0', 'df1939_0', 'df2127_0', 'df2188_0', 'df2189_0', 'df2190_0', 'df2191_0', 'df2192_0', 'df2193_0', 'df2194_0', 'df2195_0']);
  const byAsset = new Map(bucketsFix.buckets.B.filter((r) => old33.has(r.asset)).map((r) => [r.asset, r]));
  assert.equal(byAsset.size, 24, 'bucket B old-33 24/24 left (was 33; df2120 then the eight minimap pictures staged out; 113 total with promotions)');
  assert.ok(!old33.has('df2120_0'), 'df2120_0 dropped from the old-33 frame set (staged via the select-timer countdown)');
  const expect = {
    df1887_0: 'inventory+hub+costume01',
    df1888_0: 'submenu-popup+gamestart+newload+save-slot+costume03',
    df1898_0: 'hub+costume01+costume02',
    df1908_0: 'hub+collection-pro02+collection-detail+keyword+collection-end+mission',
    df1912_0: 'collection-pro02',
    df1913_0: 'collection-pro02+hub+costume01',
    df1914_0: 'collection-detail+help',
    df1915_0: 'collection-detail',
    df1916_0: 'collection-pro02',
    df1917_0: 'collection-end',
    df1919_0: 'mission',
    df1924_0: 'timeline',
    df1925_0: 'main',
    df1926_0: 'gamestart',
    df1927_0: 'newload+save-slot+redeem',
    df1930_0: 'save-slot+redeem',
    df1931_0: 'save-slot+costume01+costume02+costume03+costume04+redeem',
    df1932_0: 'costume02',
    df1933_0: 'costume04',
    df1935_0: 'costume02',
    df1936_0: 'costume02',
    df1938_0: 'help',
    df1939_0: 'community',
    df2127_0: 'timeline-direct',
    // df2188_0..df2195_0 (the eight minimap pictures) left B for nowServed.moved
    // when the (2,15) frame was built — STAGED via MiniMap::LoadMiniMapImg
    // @0xb41d8; move BACK means: unstaging them returns them to B.
  };
  assert.deepEqual(Object.keys(expect).sort(), [...byAsset.keys()].sort(), 'bucket B asset set exact');
  for (const [asset, frame] of Object.entries(expect)) {
    assert.equal(byAsset.get(asset).frame, frame, `${asset}: frame == ${frame}`);
  }
  // Bucket B children: 158 UI-auto + 9 direct = 167 live frame-art children
  // inside the "unreferenced" (was 158 + 10 = 168 before df2120 staged out).
  let bKids = 0;
  for (const row of censusFix.rows) {
    if (byAsset.has(row.asset)) bKids += row.kids;
  }
  assert.equal(bKids, 159, 'bucket B old-frame children 159/159 (was 167; the eight minimap raw-single children staged out with their records)');
});

test('rop4 unreferenced: bucket A (248) and U (15) tallies with band counts', () => {
  assert.equal(bucketsFix.buckets.A.length, 248, 'bucket A 248/248 (was 247; +df2199 zero-loader re-derived)');
  assert.equal(bucketsFix.buckets.U.length, 13, 'U 13/13 (was 15; the 2 gauge gaps staged out)');
  const bandOf = (name) => {
    const id = parseInt(name.slice(2), 10);
    if (id >= 531 && id <= 613) return 'portrait';
    if (id >= 696 && id <= 928) return 'room-spare-colAni';
    if (id >= 1277 && id <= 1351) return 'room-spare-ncolAni';
    if (id >= 1491 && id <= 1526) return 'cg';
    if (id >= 1563 && id <= 1572) return 'banner';
    if (id >= 1704 && id <= 1878) return 'glyph';
    if (id >= 1886 && id <= 1944) return 'ui-chrome';
    if (id >= 2120 && id <= 2164) return 'shell';
    return 'strip';
  };
  const tally = (rows) => {
    const h = {};
    for (const r of rows) h[bandOf(r.asset)] = (h[bandOf(r.asset)] || 0) + 1;
    return h;
  };
  assert.deepEqual(
    tally(bucketsFix.buckets.A),
    { 'ui-chrome': 19, 'room-spare-colAni': 17, 'room-spare-ncolAni': 12, glyph: 172, shell: 27, strip: 1 },
    'bucket A bands: 19 chrome + 29 room spares (old) + 172 glyph + 27 shell spares + 1 strip (2199, zero-loader re-derived)',
  );
  assert.deepEqual(
    tally(bucketsFix.buckets.U),
    { cg: 7, banner: 6 },
    'U bands: 7 CG (1496 + 1504/1513/1514/1516/1517/1518, REACHABLE-UNPROVEN) + 6 banners; '
    + 'the 23 staged argrole gaps left the cg band and 2199 left the strip band for A; '
    + 'the 2 gauge-gap strips (2186/2187) staged out; '
    + 'the shell band stays EMPTY (2123/2124/2128 were traced to live draw arms and staged)',
  );
  assert.deepEqual(
    tally(bucketsFix.buckets.B),
    { 'ui-chrome': 23, shell: 3, portrait: 83 },
    'bucket B bands: 23 chrome + 3 shell (df2127 + 2129/2130 contact; df2120 staged out, 2131 help staged out, and df1876-df1878 cursor trio staged out) + 83 portraits; the 8-strip minimap band left B when the (2,15) frame was staged',
  );
  // A move back to {19,17,12} / {83,30,6,175,33,4} / {23,2,8} means the
  // portrait/cursor/contact/help/glyph/shell attributions were reverted.
});

/* ---------------- cost: what staging the frame art would move ---------------- */

test('rop4 unreferenced: staging cost measured, first-room payload unmoved', () => {
  const sizeOf = (p) => fs.statSync(p).size;
  const rows = new Map(censusFix.rows.map((r) => [r.asset, r]));
  const bBytes = bucketsFix.buckets.B.reduce((n, r) => n + rows.get(r.asset).size, 0);
  const aBytes = bucketsFix.buckets.A.reduce((n, r) => n + rows.get(r.asset).size, 0);
  const uBytes = bucketsFix.buckets.U.reduce((n, r) => n + rows.get(r.asset).size, 0);
  // Was 696,547 / 622,520 / 7,071,898 (33/48/331). The 288 attributions moved
  // bytes between buckets, which left the SUM unchanged. Staging is different:
  // staged records LEAVE the unreferenced set entirely, so the sum drops by
  // exactly their raw size. 8,290,074 - 1,897,142 = 6,392,932, and that
  // 1,897,142 is the same total the argrole fixture measured independently
  // (the draw-arms precedent: 8,390,965 - 100,891 = 8,290,074). Then the
  // gauge strips (76 B) and finally the df2120_0 digit strip (802 B) left B,
  // taking 878 B out of the bucket-sum on the way down to 6,392,054.
  assert.equal(bBytes, 2140091, 'bucket B raw VFS bytes 2,140,091 (was 2,147,878; the cursor trio df1876-df1878 carried 7,787 B out to the served set)');
  assert.equal(aBytes, 3338059, 'bucket A raw VFS bytes 3,338,059 (was 3,334,293; +df2199 3,766 U->A)');
  assert.equal(uBytes, 748353, 'U raw VFS bytes 748,353 (was 748,429; the 2 gauge strips carried 76 B out)');
  assert.equal(bBytes + aBytes + uBytes, 6226503, 'bucket raw bytes sum == full unreferenced raw (6,234,290 - 7,787 cursor trio staged out)');
  // Staged expansion ratio measured on the served set (staged JSON vs raw VFS).
  const servedRaw = (() => {
    const served = new Set(uiDoc.assets);
    for (const f of fs.readdirSync(IMG)) {
      // cg.json is a group file too — omitting it undercounted the served set
      // by its 8 records and skewed the expansion ratio below.
      if (/^scene_\d+\.json$/.test(f) || /^bank_\d+\.json$/.test(f) || f === 'cg.json') {
        for (const a of JSON.parse(fs.readFileSync(path.join(IMG, f), 'utf8')).assets) served.add(a);
      }
    }
    let n = 0;
    for (const a of served) n += byName.get(a).size;
    return { n, count: served.size };
  })();
  assert.equal(servedRaw.count, 540, 'served records 540/540 (was 537; the cursor trio df1876..df1878 joined UI group; before that 536/528/527/525/502/498/490)');
  const ratio = stagedManifest.sizes.stagedImagesBytes / servedRaw.n;
  assert.ok(ratio > 1.4 && ratio < 1.5, `staged expansion ratio ${ratio.toFixed(3)} sane`);
  const bStagedEst = Math.round(bBytes * ratio);
  assert.ok(bStagedEst > 3000000 && bStagedEst < 3250000, `bucket B staged estimate ~3.1 MB (${bStagedEst} B; portraits dominate, frame unbuilt so not warranted — dropped from ~3.3 MB when the minimap strip left B)`);
  // The two live-gap suspects would cost a fraction: 2124 (5,763 B) + 2196
  // (82,340 B) = 88,103 raw -> ~128 KB staged. Pinned here for the staging
  // job; this test stages nothing.
  const gapRaw = rows.get('df2124_0').size + rows.get('df2196_0').size;
  assert.equal(gapRaw, 88103, 'live-gap suspect raw bytes 88,103 (2124 + 2196)');
  const gapStagedEst = Math.round(gapRaw * ratio);
  assert.ok(gapStagedEst > 120000 && gapStagedEst < 135000, `live-gap suspects would stage ~0.13 MB (${gapStagedEst} B)`);
  // First room loads exactly df524_0: no bucket-B/U asset is in it.
  const group0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  assert.deepEqual(group0.assets, ['df524_0'], 'scene 0 loads only its bg');
  const bu = new Set([...bucketsFix.buckets.B, ...bucketsFix.buckets.U].map((r) => r.asset));
  for (const a of group0.assets) assert.ok(!bu.has(a), `${a}: first-room asset is not bucket-B/U`);
  let firstRoom = sizeOf(path.join(IMG, 'scene_0.json'));
  for (const a of group0.assets) firstRoom += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(firstRoom, 130492, 'worst-case first-room payload still 130,492 bytes (127.4 KB)');
  assert.equal(stagedManifest.sizes.stagedImagesBytes, 16123131, 'staged total 16,123,131 B (was 16,104,938; +18,193 B for the df1876-df1878 cursor trio)');
});

/* ---------------- the 248: glyph-parts verdict (bucket C stays zero) ---------------- */

test('rop4 unreferenced: font loader cites ONLY 0x693/0x694 — glyph band is a second part-set', () => {
  // EFont::LoadFont @0x7dbc4: add r0,r8,#3 (r8=0x690 -> 0x693=1683) then
  // UM_LoadRes; add r0,r8,#4 (-> 0x694=1684) then UM_LoadRes. Nothing else.
  assert.equal(guestW32(0x7dbf8), 0xe2880003, '@0x7dbf8 add r0,r8,#3 (0x690+3 = 0x693 = 1683)');
  assert.equal(guestBranchTarget(0x7dbfc), 0xd2a80, '@0x7dbfc -> UM_LoadRes (1683 bytes)');
  assert.equal(guestW32(0x7dc04), 0xe2880004, '@0x7dc04 add r0,r8,#4 (0x690+4 = 0x694 = 1684)');
  assert.equal(guestBranchTarget(0x7dc08), 0xd2a80, '@0x7dc08 -> UM_LoadRes (1684 bytes)');
  // The live text path (drawpath verdict) reaches GetEIMFEx @0x375d0 over
  // exactly these two staged faces — 16,701 strings render through it. No
  // font route cites 1704..1878, so the census grouping rule misses nothing:
  // bucket C stays zero (re-asserted by the scene/bank test above, which
  // covers all 412 including the glyph band).
  const glyphU = bucketsFix.buckets.U.filter((r) => {
    const id = parseInt(r.asset.slice(2), 10);
    return id >= 1704 && id <= 1878;
  });
  assert.equal(glyphU.length, 0, 'no glyph-band asset left unattributed without a loader verdict');
});

test('rop4 unreferenced: 83 portraits file with bucket B (CharMenu chain re-pinned)', () => {
  // CharMenu::UI_InitCharacter @0x50488 -> bl LoadCharSpr @0x502a0.
  assert.equal(guestBranchTarget(0x504bc), 0x502a0, '@0x504bc -> CharMenu::LoadCharSpr @0x502a0');
  // -> SP_LoadCharSprite @0xcb014 -> SP_LoadCharImage @0xcaa2c (table-driven).
  assert.equal(guestBranchTarget(0x503ec), 0xcb014, '@0x503ec -> SP_LoadCharSprite');
  assert.equal(guestBranchTarget(0xcb050), 0xcaa2c, '@0xcb050 -> SP_LoadCharImage');
  assert.equal(guestW32(0xcaa14), 0xe7901182, '@0xcaa14 ldr r1,[r0,r2,lsl#3] (table-driven id)');
  assert.equal(guestBranchTarget(0xcaa28), 0x9ea64, '@0xcaa28 -> LoadGbmMerger');
  // RouteSelect second consumer: @0x82d2c -> LoadRouteChr @0x82ae0 -> SP path.
  assert.equal(guestBranchTarget(0x82d2c), 0x82ae0, '@0x82d2c -> LoadRouteChr');
  assert.equal(guestBranchTarget(0x82c08), 0xcb014, 'LoadRouteChr @0x82c08 -> SP_LoadCharSprite');
  const bPortraits = bucketsFix.buckets.B.filter((r) => {
    const id = parseInt(r.asset.slice(2), 10);
    return id >= 531 && id <= 613;
  });
  assert.equal(bPortraits.length, 83, '83/83 portraits in B');
  assert.deepEqual(
    bPortraits.map((r) => r.asset).sort(),
    Array.from({ length: 83 }, (_, i) => `df${531 + i}_0`).sort(),
    'portraits contiguous df531..df613',
  );
  for (const r of bPortraits) assert.match(r.frame, /charmenu/, `${r.asset} B-frame names the menu chain`);
  let kids = 0;
  for (const r of bPortraits) kids += censusFix.rows.find((row) => row.asset === r.asset).kids;
  assert.equal(kids, 83, 'portrait children 83/83 (raw singles)');
  // A move back to U means the CharMenu loader read above was reverted; the
  // portraits test (not owned here) carries the full chain + dialogue negative.
});

test('rop4 unreferenced: Cursor::LoadRes @0x60508 owns the top of the glyph band (3 to B)', () => {
  // mov r4,#0x750 (1872) @0x6051c; three SP_LoadSpriteRes @0xcb094 calls with
  // (def,img) = (1879,1876) @0x60534, (1880,1877) @0x60548, (1881,1878) @0x6055c.
  assert.equal(guestW32(0x6051c), 0xe3a04e75, '@0x6051c mov r4,#0x750 (1872)');
  for (const at of [0x60534, 0x60548, 0x6055c]) {
    assert.equal(guestBranchTarget(at), 0xcb094, `@${at.toString(16)} -> SP_LoadSpriteRes`);
  }
  // Defs are n=1 (id = caller imgBase exactly): pin from raw bytes.
  for (const [def, img] of [[1879, 1876], [1880, 1877], [1881, 1878]]) {
    const bytes = readRaw(`df${def}_0`);
    void img;
    assert.ok(bytes.length < 7000, `def df${def}_0 small (${bytes.length} B)`);
  }
  for (const a of ['df1876_0', 'df1877_0', 'df1878_0']) {
    const hit = bucketsFix.nowServed.moved.find((r) => r.entry.asset === a);
    assert.ok(hit, `${a} moved to nowServed.moved (staged out of B by cursor decoders)`);
    assert.match(hit.entry.frame, /cursor/, `${a} nowServed frame is cursor`);
    assert.ok(!bucketsFix.buckets.B.some((r) => r.asset === a), `${a} no longer sits in B`);
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} is staged`);
  }
  let kids = 0;
  for (const a of ['df1876_0', 'df1877_0', 'df1878_0']) {
    kids += censusFix.rows.find((row) => row.asset === a).kids;
  }
  assert.equal(kids, 19, 'cursor children 10+6+3 = 19/19');
});

test('rop4 unreferenced: glyph-172 are second-part spares (bucket A, measured)', () => {
  const aGlyph = bucketsFix.buckets.A.filter((r) => {
    const id = parseInt(r.asset.slice(2), 10);
    return id >= 1704 && id <= 1875;
  });
  assert.equal(aGlyph.length, 172, 'glyph spares 172/172 in A (df1704..df1875)');
  let kids = 0;
  let bytes = 0;
  const dims = {};
  for (const r of aGlyph) {
    const row = censusFix.rows.find((x) => x.asset === r.asset);
    kids += row.kids;
    bytes += row.size;
    for (const [k, v] of Object.entries(row.dims)) dims[k] = (dims[k] || 0) + v;
  }
  assert.equal(kids, 974, 'glyph-spare children 974/974 (993 band - 19 cursor)');
  assert.equal(bytes, 2434737, 'glyph-spare raw bytes 2,434,737 (2,442,524 band - 7,787 cursor trio)');
  assert.equal(dims['1x1/4'], 326, '1x1/4 micro-dots 326/326 all live in the spare set');
  // Below the UI-auto floor (1886), above the banner band: no wire cites them.
  for (const r of aGlyph) {
    const id = parseInt(r.asset.slice(2), 10);
    assert.ok(id < 1886 && id > 1572, `${r.asset}: outside every wire-cited range`);
  }
  // A move back to U means a loader for one of the 172 was found after all;
  // name it with an address or the spare verdict stands.
});

/* ---------------- shells + strip: pinned loaders, paint, reachability ---------------- */

function countPainted4(rgba, count) {
  let n = 0;
  for (let i = 0; i < count; i += 1) {
    if (rgba[i * 4 + 3] > 127 && (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) > 30) n += 1;
  }
  return n;
}

function paintedOf(asset) {
  const bytes = readRaw(asset);
  const framed = decodeContainer(bytes, { name: asset, decodeChildren: false });
  let kids = 0;
  let painted = 0;
  const dims = {};
  for (const c of framed.children) {
    const k = decodeChild(c.bytes, { name: `${asset} child` });
    kids += 1;
    dims[`${k.w}x${k.h}/${k.bpp}`] = (dims[`${k.w}x${k.h}/${k.bpp}`] || 0) + 1;
    painted += countPainted4(decodeChildToRgba(k, {}), k.w * k.h);
  }
  return { kids, painted, dims };
}

test('rop4 unreferenced: collect-popup 2124 + event-icon 2196 are live-gap suspects (reachable + pixel-less + paint)', () => {
  // Loaders re-read from the binary (see fixture evidence for the full words).
  assert.equal(guestBranchTarget(0x95e54), 0x9ea64, 'SetCollectPopup @0x95e54 -> LoadGbmMerger (2124)');
  assert.equal(guestBranchTarget(0x80270), 0x9ea64, 'SetIconImg @0x80270 -> LoadGbmMerger (2196)');
  // Reachability re-read from the coverage fixture (not trusted).
  const cov = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));
  const byOp = new Map(cov.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(117).reachSites, 69, 'op117 (SetCollectPopup) reachSites 69/80');
  assert.equal(byOp.get(75).reachSites, 35, 'op75 (SetIconImg) reachSites 35/35');
  // These two were filed U as live-gap SUSPECTS and asserted UNSTAGED, because
  // when this was written staging was a later job. That job has run: their
  // native draw arms were traced, both came back LIVE GAP, and the pixels are
  // staged. So the assertion is inverted rather than deleted -- it now proves
  // they left bucket U by being FIXED, not by being reclassified.
  for (const a of ['df2124_0', 'df2196_0']) {
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} is staged (the live gap is closed)`);
    assert.ok(
      !bucketsFix.buckets.U.some((r) => r.asset === a),
      `${a} no longer sits in bucket U`,
    );
  }
  // A move back -- either file missing, or the asset reappearing in U -- means
  // the staging was reverted and an image the native draws in reachable play
  // paints nothing again.
  // Proven to paint (disciplined predicate, blank canvas scores 0 by construction).
  assert.deepEqual(paintedOf('df2124_0'), { kids: 5, painted: 2060, dims: { '17x20/8': 1, '26x28/8': 2, '25x39/8': 1, '26x33/8': 1 } }, '2124 paints 2,060/5 kids');
  const p2196 = paintedOf('df2196_0');
  assert.equal(p2196.kids, 20, '2196 children 20/20 (60x60/8 thumbs)');
  assert.equal(p2196.painted, 58604, '2196 paints 58,604 disciplined pixels');
  // If a staging job lands these two, they leave this list exactly like the 8
  // CG did (landed: the re-partition now reads 122 / 248 / 0 / 38 after the
  // last39 verdicts).
});

test('rop4 unreferenced: map 2123 + title 2128 have pinned loaders on built surfaces (stay U)', () => {
  // LoadMapSetBack @0x94b30 (called once, from LoadGameRes @0x96c18):
  // def 2135 (r2 = 0x850+7), img 2123 (r3 = 0x840+0xb), tail-B merger consumer.
  assert.equal(guestW32(0x94b44), 0xe3a02e85, '@0x94b44 mov r2,#0x850');
  assert.equal(guestW32(0x94b50), 0xe2822007, '@0x94b50 add r2,#7 (-> def 2135)');
  assert.equal(guestW32(0x94b54), 0xe283300b, '@0x94b54 add r3,#0xb (-> img 2123)');
  assert.equal(guestBranchTarget(0x94b58), 0xcb094, '@0x94b58 -> SP_LoadSpriteRes (2123)');
  // TitleFrame::SetState @0xcce84: mov r1,#0x850 (= 2128) @0xcd228, BL merger @0xcd22c.
  assert.equal(guestW32(0xcd228), 0xe3a01e85, '@0xcd228 mov r1,#0x850 (= 2128)');
  assert.equal(guestBranchTarget(0xcd22c), 0x9ea64, '@0xcd22c -> LoadGbmMerger (2128)');
  // These two were held U with the note "loader pinned, but the surface is
  // built: extra-vs-shown TBD" -- an honest refusal to guess. The TBD was then
  // resolved by reading their draw arms: 2123's reader is called
  // unconditionally from the vtable @0x96a6c, and 2128's arm is selected
  // through the @0xccec4 table (PC+8, DEFAULT @0xccf84) on the unconditional
  // boot chain. Both LIVE GAP, both now staged, so both left U.
  for (const a of ['df2123_0', 'df2128_0']) {
    assert.ok(
      !bucketsFix.buckets.U.some((r) => r.asset === a),
      `${a} left bucket U by being staged, not by being reclassified`,
    );
  }
  // Both paint, so the TBD matters: 2123 is an 87-pixel sliver, 2128 two
  // 103x121/4 plates at 15,099. Guessing either way has been wrong before.
  assert.equal(paintedOf('df2123_0').painted, 87, '2123 paints 87 (24x6/4 sliver)');
  assert.equal(paintedOf('df2128_0').painted, 15099, '2128 paints 15,099 (2x103x121/4)');
});

test('rop4 unreferenced: bucket B children 245/245 (kids move with the records)', () => {
  const inB = new Set(bucketsFix.buckets.B.map((r) => r.asset));
  let kids = 0;
  for (const row of censusFix.rows) {
    if (inB.has(row.asset)) kids += row.kids;
  }
  // Was 168 (33 old). +83 portraits +19 cursor +3 contact +1 help = 274; then
  // the df2120_0 digit strip (1 child) staged out of B -> 273; then the eight
  // minimap pictures (8 children) staged out with the (2,15) build -> 265; then
  // the df2131_0 help illustration (1 child) staged out with the system-menu
  // build -> 264; then the cursor trio df1876..df1878 (19 children) staged out -> 245.
  assert.equal(kids, 245, 'bucket B holds 245 children (was 264; the cursor trio df1876..df1878 staged out with 19 children)');
});

/* ---------------- last39: df2186/df2187 LIVE GAP, 2199 to A, CG/banner refutation ---------------- */

test('rop4 unreferenced: last39 — df2186/df2187 are a LIVE GAP (three gauge draws blit them)', () => {
  // Loaders: four 0x880-base triplets store LoadGbm @0x9ead8 handles.
  // Mission::CM_LoadGageImg @0x52d24: mov r5,#0x880, +9/+0xa/+0xb.
  assert.equal(guestW32(0x52d28), 0xe3a05d22, 'CM_LoadGageImg @0x52d28 mov r5,#0x880');
  assert.equal(guestBranchTarget(0x52d34), 0x9ead8, '@0x52d34 -> LoadGbm (2185)');
  assert.equal(guestBranchTarget(0x52d40), 0x9ead8, '@0x52d40 -> LoadGbm (2186)');
  assert.equal(guestBranchTarget(0x52d4c), 0x9ead8, '@0x52d4c -> LoadGbm (2187)');
  assert.equal(guestW32(0x52d38), 0xe5840084, '@0x52d38 str [r4,#0x84] (2185 cell)');
  assert.equal(guestW32(0x52d44), 0xe5840088, '@0x52d44 str [r4,#0x88] (2186 cell)');
  assert.equal(guestW32(0x52d50), 0xe584008c, '@0x52d50 str [r4,#0x8c] (2187 cell)');
  // Keyword::KW_LoadGageImg @0xa698c: cells +0xb4/+0xb8/+0xbc.
  assert.equal(guestW32(0xa6990), 0xe3a05d22, 'KW_LoadGageImg @0xa6990 mov r5,#0x880');
  assert.equal(guestBranchTarget(0xa699c), 0x9ead8, '@0xa699c -> LoadGbm (2185)');
  assert.equal(guestBranchTarget(0xa69a8), 0x9ead8, '@0xa69a8 -> LoadGbm (2186)');
  assert.equal(guestBranchTarget(0xa69b4), 0x9ead8, '@0xa69b4 -> LoadGbm (2187)');
  assert.equal(guestW32(0xa69a0), 0xe58400b4, '@0xa69a0 str [r4,#0xb4] (2185 cell)');
  assert.equal(guestW32(0xa69ac), 0xe58400b8, '@0xa69ac str [r4,#0xb8] (2186 cell)');
  assert.equal(guestW32(0xa69b8), 0xe58400bc, '@0xa69b8 str [r4,#0xbc] (2187 cell)');
  // @0xd40e8 triplet: cells +0x8c/+0x90/+0x94.
  assert.equal(guestW32(0xd40ec), 0xe3a05d22, '@0xd40ec mov r5,#0x880');
  assert.equal(guestBranchTarget(0xd40f8), 0x9ead8, '@0xd40f8 -> LoadGbm (2185)');
  assert.equal(guestBranchTarget(0xd4104), 0x9ead8, '@0xd4104 -> LoadGbm (2186)');
  assert.equal(guestBranchTarget(0xd4110), 0x9ead8, '@0xd4110 -> LoadGbm (2187)');
  assert.equal(guestW32(0xd40fc), 0xe584008c, '@0xd40fc str [r4,#0x8c]');
  assert.equal(guestW32(0xd4108), 0xe5840090, '@0xd4108 str [r4,#0x90]');
  assert.equal(guestW32(0xd4114), 0xe5840094, '@0xd4114 str [r4,#0x94]');
  // ColEnd::CE_LoadGageImg @0xd41f4: cells +0x8c/+0x90/+0x94.
  assert.equal(guestW32(0xd41f8), 0xe3a05d22, 'CE_LoadGageImg @0xd41f8 mov r5,#0x880');
  assert.equal(guestBranchTarget(0xd4204), 0x9ead8, '@0xd4204 -> LoadGbm (2185)');
  assert.equal(guestBranchTarget(0xd4210), 0x9ead8, '@0xd4210 -> LoadGbm (2186)');
  assert.equal(guestBranchTarget(0xd421c), 0x9ead8, '@0xd421c -> LoadGbm (2187)');
  assert.equal(guestW32(0xd4208), 0xe584008c, '@0xd4208 str [r4,#0x8c]');
  assert.equal(guestW32(0xd4214), 0xe5840090, '@0xd4214 str [r4,#0x90]');
  assert.equal(guestW32(0xd4220), 0xe5840094, '@0xd4220 str [r4,#0x94]');
  // Draws: each cell is ldred as the r1 image operand of blit @0x9e7a8
  // (convention pinned by the @0xcdda4 reference: r0=struct, r1=image).
  // Mission draw @0x5265c via wrapper @0x52b20 (BL @0x52b5c).
  assert.equal(guestBranchTarget(0x52b5c), 0x5265c, '@0x52b5c -> Mission gauge draw @0x5265c');
  assert.equal(guestW32(0x5271c), 0xe594a088, '@0x5271c ldr r10,[r4,#0x88] (2186)');
  assert.equal(guestW32(0x5278c), 0xe594a084, '@0x5278c ldr r10,[r4,#0x84] (2185)');
  assert.equal(guestW32(0x527d4), 0xe594a08c, '@0x527d4 ldr r10,[r4,#0x8c] (2187)');
  assert.equal(guestBranchTarget(0x52764), 0x9e7a8, '@0x52764 -> image blit (2186 loop / 2187 tail)');
  assert.equal(guestBranchTarget(0x5281c), 0x9e7a8, '@0x5281c -> image blit (2185 loop)');
  // Keyword draw @0xa6348 via wrapper @0xa6b24 (BL @0xa6b68).
  assert.equal(guestBranchTarget(0xa6b68), 0xa6348, '@0xa6b68 -> Keyword gauge draw @0xa6348');
  assert.equal(guestW32(0xa6418), 0xe59470b8, '@0xa6418 ldr r7,[r4,#0xb8] (2186)');
  assert.equal(guestW32(0xa6488), 0xe594a0b4, '@0xa6488 ldr r10,[r4,#0xb4] (2185)');
  assert.equal(guestW32(0xa64d0), 0xe594a0bc, '@0xa64d0 ldr r10,[r4,#0xbc] (2187)');
  assert.equal(guestBranchTarget(0xa6460), 0x9e7a8, '@0xa6460 -> image blit (all three cells)');
  // ColEnd draw @0xd3600 via wrapper @0xd3bac (BL @0xd3be8).
  assert.equal(guestBranchTarget(0xd3be8), 0xd3600, '@0xd3be8 -> ColEnd gauge draw @0xd3600');
  assert.equal(guestW32(0xd36c8), 0xe5947090, '@0xd36c8 ldr r7,[r4,#0x90] (2186)');
  assert.equal(guestW32(0xd3738), 0xe594a08c, '@0xd3738 ldr r10,[r4,#0x8c] (2185)');
  assert.equal(guestW32(0xd3780), 0xe594a094, '@0xd3780 ldr r10,[r4,#0x94] (2187)');
  assert.equal(guestBranchTarget(0xd3710), 0x9e7a8, '@0xd3710 -> image blit (2186)');
  assert.equal(guestBranchTarget(0xd37c8), 0x9e7a8, '@0xd37c8 -> image blit (2185 loop / 2187 tail)');
  // Table dispatch (no BL callers: vtable-driven like df2123's @0x96a6c host).
  assert.equal(guestW32(0xe768), 0x5265c, 'Mission draw in frame table @0xe768');
  // Both paint: 1x12 raw-singles, 12/12 disciplined pixels (numbers only).
  for (const name of ['df2186_0', 'df2187_0']) {
    const k = decodeChild(readRaw(name), { name: `${name}:raw` });
    assert.deepEqual([k.w, k.h], [1, 12], `${name} dims 1x12`);
    assert.equal(countPainted4(decodeChildToRgba(k, {}), k.w * k.h), 12, `${name} paints 12/12`);
    assert.ok(fs.existsSync(path.join(IMG, `${name}.json`)), `${name} staged (port tiles achievement bar)`);
    const hit = bucketsFix.nowServed.moved.find((r) => r.entry.asset === name);
    assert.ok(hit, `${name} moved to nowServed.moved (staged out of U)`);
    assert.equal(hit.entry.via, 'live-gap-gauge-draw', `${name} flagged live-gap-gauge-draw`);
  }
  // Moving back means either file was deleted/unstaged, or the draw-arm read above was reverted.
});

test('rop4 unreferenced: last39 — df2199 zero-loader re-derived, CG/banner refutation (immediates)', () => {
  // Re-derivation, not inheritance: decode ARM immediates in a 0x30 window
  // before EVERY LoadGbm-family BL binary-wide (23x @0x9ead8, 13x merger
  // @0x9ea64, 26x @0x9ea8c, 28x SP_LoadSpriteRes @0xcb094 = 90 sites) and
  // require that no r0-r3 value is an unattributed id. Bound: immediates
  // only; struct-driven SP sites (e.g. @0x81178) pass ids from memory and
  // stay open (noted in the fixture evidence strings).
  const cgIds = new Set(bucketsFix.buckets.U.filter((r) => r.via === 'unattributed-cg').map((r) => parseInt(r.asset.slice(2), 10)));
  assert.equal(cgIds.size, 7, 'CG unattributed set 7/7 (the 23 staged argrole gaps left U; 1496 + 1504/1513/1514/1516/1517/1518 stay)');
  const bannerIds = new Set(bucketsFix.buckets.U.filter((r) => r.via === 'unattributed-banner').map((r) => parseInt(r.asset.slice(2), 10)));
  assert.equal(bannerIds.size, 6, 'banner unattributed set 6/6');
  const watched = new Set([...cgIds, ...bannerIds, 0x897]);
  const ror = (v, s) => (((v >>> (s % 32)) | (v << (32 - (s % 32)))) >>> 0);
  const armImm = (wd) => ror(wd & 0xff, ((wd >>> 8) & 0xf) * 2);
  const blSites = [];
  for (let at = 0; at + 4 <= bin.length; at += 4) {
    const wd = guestW32(at);
    if (((wd >>> 24) & 0xf) !== 0xb) continue;
    let imm = (wd & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    const t = (at + 8 + imm) >>> 0;
    if (t === 0x9ead8 || t === 0x9ea64 || t === 0x9ea8c || t === 0xcb094) blSites.push([at, t]);
  }
  assert.equal(blSites.length, 90, 'LoadGbm-family BL sites 23+13+26+28 = 90/90');
  const found = [];
  for (const [s] of blSites) {
    const regs = new Map();
    for (let at = s - 0x30; at < s; at += 4) {
      const wd = guestW32(at);
      if (((wd >>> 26) & 3) !== 0 || ((wd >>> 25) & 1) !== 1) continue;
      const op = (wd >>> 21) & 0xf;
      const rn = (wd >>> 16) & 0xf;
      const rd = (wd >>> 12) & 0xf;
      if (op === 0xd) regs.set(rd, armImm(wd));
      else if (op === 0x4) regs.set(rd, ((regs.get(rn) ?? 0) + armImm(wd)) >>> 0);
      else if (op === 0x2) regs.set(rd, ((regs.get(rn) ?? 0) - armImm(wd)) >>> 0);
    }
    for (const v of regs.values()) {
      if (watched.has(v)) found.push([s, v]);
    }
  }
  assert.deepEqual(found, [], 'no unattributed CG/banner id and no 0x897 at any immediate loader site');
  // df2199 sits in A now: 14 children, paints, unstaged, zero-loader by the scan above.
  const hit = bucketsFix.buckets.A.find((r) => r.asset === 'df2199_0');
  assert.ok(hit, 'df2199_0 sits in A (genuinely unreferenced)');
  assert.equal(hit.via, 'strip-spare-zero-loader', 'df2199_0 via names the re-derivation');
  const row = censusFix.rows.find((x) => x.asset === 'df2199_0');
  assert.equal(row.kids, 14, 'df2199_0 children 14/14');
  assert.ok(!fs.existsSync(path.join(IMG, 'df2199_0.json')), 'df2199_0 unstaged');
  // A move back (2199 in U again) means a loader was found after all: name
  // it with an address or the zero-loader verdict stands.
});
});

// --- tests/rop4-verdicts.test.js ---
await __suiteDescribe("rop4-verdicts", async () => {
// RoP4 QTE verdict cell end to end + the three dark-ending gap answers.
//
// Owns: this file + tests/fixtures/rop4-verdicts/**.
// READS (never writes): src/game/rop4/*, .analysis/rop4/** (evidence disasm),
//   tests/fixtures/rop4-{scenario,graph,entry-edges,routeselect,reach2,drain}/.
// Sibling boundary: tests/rop4-minigames.test.js owns the launch census and the
// verdict-contract regexes; this file owns the verdict-TO-EVENT mapping (which
// dispatched event each verdict produces, whether it covers the gap conds,
// and what the fixpoint does with the verdict edge class folded in).
// No browser, no src/ writes, no VM diff (verdict model is the NEW module
// tests/fixtures/rop4-verdicts/verdict-map.mjs). No image access.


const __filename = fileURLToPath(__TESTS_URL);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const FIX = path.join(__dirname, 'fixtures', 'rop4-verdicts');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');

const readText = (p) => fs.readFileSync(p, 'utf8');
const census = JSON.parse(readText(path.join(FIX, 'op38-census.json')));
const gaps = JSON.parse(readText(path.join(FIX, 'gap-verdicts.json')));
const scenario = loadRoP4Scenario(JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const graph = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json')));
const reachNote = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'reachability.json')));
const reach2 = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json')));
const route = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json')));
const dispFx = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'dispatch-edges.json')));
const drain = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json')));

const W = FUNCTION_WIDTHS_ROP4;
const routeById = new Map(route.rows.map((r) => [r.id, r]));

function funcOps(rec, want) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    const list = [];
    while (i < b.length) {
      const o = b[i++];
      const n = W[o];
      const p = [...b.subarray(i, i + n)];
      i += n;
      list.push([o, p]);
    }
    list.forEach(([o, p], j) => {
      if (want === undefined || o === want) out.push({ unit: rec.id, chunk: c.id, ops: p, op: o, final: j === list.length - 1 });
    });
  }
  return out;
}

function op80Of(rec, condId) {
  let refs;
  try {
    refs = condFuncRefs(rec, condId);
  } catch {
    return [];
  }
  const fb = new Map(rec.functions.chunks.map((c) => [c.id, c]));
  const out = [];
  for (const r of refs) {
    const f = fb.get(r.func);
    if (f && f.hex) for (const t of findOp80Targets(f.hex)) out.push(t.target);
  }
  return out;
}

function s16(lo, hi) {
  let v = lo | (hi << 8);
  if (v > 32767) v -= 65536;
  return v;
}

// ---------------------------------------------------------------------------
// 1. The verdict cell, one address per step (evidence regexes, verdict half).
// ---------------------------------------------------------------------------
test('rop4 verdicts: latch cells da->+0x5b, db->+0x5c (init @0xc55cc)', () => {
  const qte = readText(path.join(EV, 'disasm-qte.txt'));
  const init = qte.slice(qte.indexOf('QTE::init'), qte.indexOf('QTE::proc'));
  assert.match(init, /ldrsb\s+r0, \[sp, #0x14\]/, 'stack arg da loaded @init');
  assert.match(init, /ldrsb\s+r1, \[sp, #0x18\]/, 'stack arg db loaded @init');
  assert.match(init, /strb\s+r0, \[r4, #0x5b\]/, 'da -> [+0x5b] @0xc5690');
  assert.match(init, /strb\s+r1, \[r4, #0x5c\]/, 'db -> [+0x5c] @0xc5694');
  assert.match(init, /strb\s+r5, \[r4, #0x6e\]/, '[+0x6e] cleared at init @0xc56a8');
  assert.equal(VERDICT_ADDRS.storeWinCell, 0xc5690);
  assert.equal(VERDICT_ADDRS.storeLoseCell, 0xc5694);
});

test('rop4 verdicts: WIN selects +0x5b, LOSE selects +0x5c (getProcEvtNum @0xc49d0)', () => {
  const qte = readText(path.join(EV, 'disasm-qte.txt'));
  const g = qte.slice(qte.indexOf('getProcEvtNum'));
  assert.match(g, /ldrb\s+r3, \[r0, #0x6e\]/, 'verdict flag read @0xc49d0');
  assert.match(g, /ldrbne\s+r0, \[r0, #0x5b\]/, '[+0x6e]!=0 (win) -> [+0x5b] (da) @0xc49d8');
  assert.match(g, /ldrbeq\s+r0, \[r0, #0x5c\]/, '[+0x6e]==0 (lose) -> [+0x5c] (db) @0xc49dc');
  // The recon labels are swapped vs this polarity (recorded, not re-litigated
  // beyond the two instructions above): launch-sites.json tags da as evtFail.
});

test('rop4 verdicts: one-shot drain — FreeQTE clears before dispatch @0x8ad98', () => {
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  const proc = evtpg.slice(evtpg.indexOf('EventMgr::Process'));
  assert.match(proc, /bl\s+#0xc5560/, 'Process polls QTE::proc @0x8ad54');
  assert.match(proc, /bl\s+#0xc49d0/, 'Process samples getProcEvtNum @0x8ad60 (while latched)');
  assert.match(proc, /cmp\s+r8, #0xff/, 'low byte 0xff = still running @0x8ad64');
  assert.match(proc, /bl\s+#0x91cd8/, 'TimerPause @0x8ad74');
  assert.match(proc, /bl\s+#0x8482c/, 'FreeQTE @0x8ad80 destroys the latch');
  assert.match(proc, /mvn\s+r1, #0/, 'trigger -1 (0xFF)');
  assert.match(proc, /bl\s+#0x88eb8/, 'CheckAndDoEvent @0x8ad98');
  const launch = readText(path.join(EV, 'disasm-launch-result.txt'));
  const free = launch.slice(launch.indexOf('FreeQTE'));
  assert.match(free, /strb\s+r3, \[r4, #0xba\]/, '[ev+#0xba] := 0 @FreeQTE');
  assert.match(free, /str\s+r3, \[r4, #0xbc\]/, '[ev+#0xbc] := 0 @FreeQTE');
  // Order: FreeQTE textually precedes the @0x8ad98 dispatch; sampling after
  // the drain sees active=0/obj=0 — the RoP3 op96 trap recurring.
  assert.ok(
    proc.indexOf('bl     #0x8482c') < proc.indexOf('bl     #0x88eb8'),
    'FreeQTE runs before the verdict dispatch',
  );
});

// ---------------------------------------------------------------------------
// 2. Pure verdict model (NEW module): polarity + one-shot transition.
// ---------------------------------------------------------------------------
test('rop4 verdicts: qteVerdictEvent sends win->da(ops[4]), lose->db(ops[5])', () => {
  assert.equal(qteVerdictEvent([60, 50, 4, 1, 8, 2], true), 8);
  assert.equal(qteVerdictEvent([60, 50, 4, 1, 8, 2], false), 2);
  assert.equal(qteVerdictEvent([60, 50, 3, 1, 21, 22], true), 21);
  assert.equal(qteVerdictEvent([30, 40, 7, 1, 28, 29], false), 29);
  assert.throws(() => qteVerdictEvent([1, 2, 3], true), RangeError);
});

test('rop4 verdicts: one-shot transition armed -> dispatched AND cleared', () => {
  const t = qteTransition();
  assert.deepEqual(t.arm(), { active: true, obj: true, verdict: null, dispatched: null });
  const done = t.finish([60, 50, 4, 1, 8, 2], true);
  assert.equal(done.dispatched, 8, 'win dispatches da');
  assert.equal(done.active, false, 'active flag drained (FreeQTE @0x8482c)');
  assert.equal(done.obj, false, '[ev+#0xbc] destroyed before @0x8ad98');
  assert.deepEqual(t.read(), done, 'post-drain sample looks like no QTE ever ran');
  const t2 = qteTransition();
  assert.throws(() => t2.finish([60, 50, 4, 1, 8, 2], true), 'finish without arm');
});

// ---------------------------------------------------------------------------
// 3. op38 operand domain across all 125 sites (consumer fingerprints da/db).
// ---------------------------------------------------------------------------
test('rop4 verdicts: op38 census is 125 sites with a disjoint position/event split', () => {
  const sites = [];
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    const sys = scenario.bySystem.has(rec.id);
    for (const s of funcOps(rec, 38)) sites.push({ sys, unit: rec.id, chunk: s.chunk, ops: s.ops });
  }
  assert.equal(sites.length, 125);
  assert.equal(sites.filter((s) => !s.sys).length, census.sceneSites);
  assert.equal(sites.filter((s) => s.sys).length, census.bankSites);
  const dom = [0, 1, 2, 3, 4, 5].map((k) => [...new Set(sites.map((s) => s.ops[k]))].sort((a, b) => a - b));
  assert.deepEqual(dom, census.domains);
  // kind is the 0..7 QTE mechanic; aux is 0..5; da/db are small cond-evtIdx
  // ids (0..33), fingerprinted by the CheckAndDoEvent->DoEvent->getToken
  // consumer (@0x88eb8/@0xa0010/@0x9fa74), not by range. Position operands
  // live in disjoint tens (xPct 20..80, yPct 30..70): {21,22} and {28,29}
  // adjacency is ladder design (win advances one rung), not a type code.
  assert.deepEqual(dom[2], [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.ok(Math.max(...dom[4]) <= 33 && Math.min(...dom[4]) >= 1, 'da in cond-evtIdx range');
  assert.ok(Math.max(...dom[5]) <= 33 && Math.min(...dom[5]) >= 0, 'db in cond-evtIdx range');
  for (const g of GAP_VERDICTS) {
    const hit = sites.find((s) => !s.sys && s.unit === g.scene && s.chunk === g.site.func);
    assert.deepEqual(hit.ops, [...g.site.ops], `scene ${g.scene} F${g.site.func} pair pinned`);
  }
});

// ---------------------------------------------------------------------------
// 4. The three gap answers: each verdict covers its gap cond on WIN.
// ---------------------------------------------------------------------------
test('rop4 verdicts: s8-C8 / s43-C21 / s150-C28 each resolve on the WIN event', () => {
  for (const g of GAP_VERDICTS) {
    const rec = scenario.byScene.get(g.scene);
    const win = qteVerdictEvent([...g.site.ops], true);
    const lose = qteVerdictEvent([...g.site.ops], false);
    assert.equal(win, g.winEvt);
    assert.equal(lose, g.loseEvt);
    const r = resolveEvtIdx(rec, win);
    assert.equal(r.status, 'chunk', `scene ${g.scene} evt ${win} resolves (non-empty chunk)`);
    const refs = condFuncRefs(rec, win).map((x) => x.func);
    assert.ok(refs.includes(g.gapFunc), `evt ${win} refs F${g.gapFunc}`);
    const targets = op80Of(rec, win);
    assert.ok(targets.includes(g.onward.target), `F${g.gapFunc} op80 -> ${g.onward.target}`);
    assert.equal(g.verdict, 'open');
  }
  // Gap cond bytes, exact.
  assert.equal(scenario.byScene.get(8).conditions.chunks.find((c) => c.id === 8).hex, '08');
  assert.equal(scenario.byScene.get(43).conditions.chunks.find((c) => c.id === 21).hex, '2f');
  assert.equal(scenario.byScene.get(150).conditions.chunks.find((c) => c.id === 28).hex, '1e');
});

test('rop4 verdicts: gap scenes carry no rival producer for the gap event', () => {
  // s8: zero op35/41/34/45, zero placements — the verdict is the only class.
  for (const op of [35, 41, 34, 45]) assert.equal(funcOps(scenario.byScene.get(8), op).length, 0, `s8 op${op}`);
  assert.equal(graph.edges.filter((e) => e.from === 8).length, 0, 's8 zero placement rows');
  // s43 op34 pairs exclude 21 (committed exclusion re-verified live).
  const t = new Set();
  for (const p of dispFx.op34.pairs) {
    if (!p.sys && p.scene === 43) { t.add(p.t2); t.add(p.t3); }
  }
  assert.deepEqual([...t].sort((a, b) => a - b), [23, 24, 25]);
  // s150 op35 operands are only {25,25}.
  assert.deepEqual(
    funcOps(scenario.byScene.get(150), 35).map((s) => s.ops[0]).sort((a, b) => a - b),
    [25, 25],
  );
});

// ---------------------------------------------------------------------------
// 5. Fixpoint with the verdict edge class: 153 / 107 / 32; 23+60+154 join.
// ---------------------------------------------------------------------------
function buildFixpoint(withQte) {
  const adj = new Map();
  for (let i = 0; i < 172; i += 1) adj.set(i, new Set());
  for (const e of graph.edges) if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  for (const e of graph.entry.edges) if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  const sToB = new Map(); const bToS = new Map(); const bToB = new Map();
  for (const rec of scenario.byScene.values()) {
    const st = new Set();
    for (const x of funcOps(rec, 80)) {
      const v = s16(x.ops[0], x.ops[1]);
      if (v >= 172 && v <= 310) st.add(v + 172);
    }
    if (st.size > 0) sToB.set(rec.id, st);
  }
  for (const rec of scenario.bySystem.values()) {
    const vs = funcOps(rec, 80).map((x) => s16(x.ops[0], x.ops[1]));
    const ts = new Set(vs.filter((v) => v >= 0 && v <= 171));
    const tb = new Set(vs.filter((v) => v >= 172 && v <= 310).map((v) => v + 172));
    if (ts.size > 0) bToS.set(rec.id, ts);
    if (tb.size > 0) bToB.set(rec.id, tb);
  }
  const p34byHost = new Map();
  for (const p of dispFx.op34.pairs) {
    const k = (p.sys ? 'b' : 's') + p.scene;
    if (!p34byHost.has(k)) p34byHost.set(k, []);
    p34byHost.get(k).push(p);
  }
  const evtsOf = (rec, isSys) => {
    const evts = [];
    for (const s of funcOps(rec, 35)) evts.push(s.ops[0]);
    for (const s of funcOps(rec, 41)) {
      const row = routeById.get(s.ops[0]);
      if (row) for (const d of row.dst) evts.push(d);
    }
    for (const p of (p34byHost.get((isSys ? 'b' : 's') + rec.id) || [])) evts.push(p.t2, p.t3);
    if (withQte) for (const s of funcOps(rec, 38)) evts.push(s.ops[4], s.ops[5]);
    return evts;
  };
  const dSS = new Map(); const dSB = new Map(); const dBS = new Map(); const dBB = new Map();
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
  for (const rec of scenario.byScene.values()) {
    for (const evt of evtsOf(rec, false)) {
      let r; try { r = resolveEvtIdx(rec, evt); } catch { continue; }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) {
        if (t >= 0 && t <= 171) add(dSS, rec.id, t);
        else if (t >= 172 && t <= 310) add(dSB, rec.id, t + 172);
      }
    }
  }
  for (const rec of scenario.bySystem.values()) {
    for (const evt of evtsOf(rec, true)) {
      let r; try { r = resolveEvtIdx(rec, evt); } catch { continue; }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) {
        if (t >= 0 && t <= 171) add(dBS, rec.id, t);
        else if (t >= 172 && t <= 310) add(dBB, rec.id, t + 172);
      }
    }
  }
  const bfs = () => {
    const seenS = new Set([0]); const seenB = new Set(); const q = [['s', 0]];
    while (q.length > 0) {
      const [kind, id] = q.pop();
      if (kind === 's') {
        for (const t of (adj.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        for (const b of (sToB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
        for (const t of (dSS.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        for (const b of (dSB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
      } else {
        for (const t of (bToS.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        for (const b of (bToB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
        for (const t of (dBS.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        for (const b of (dBB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
      }
    }
    return { seenS, seenB };
  };
  return { bfs, dSS };
}

test('rop4 verdicts: verdict-modelled fixpoint is 153 scenes / 107 banks / 32 endings', () => {
  const repro = buildFixpoint(false).bfs();
  assert.equal(repro.seenS.size, 134, 'without verdicts the committed 134 reproduces');
  const { bfs, dSS } = buildFixpoint(true);
  const rest = bfs();
  const scenes = [...rest.seenS].sort((a, b) => a - b);
  assert.equal(rest.seenS.size, gaps.fixpoint.scenes);
  assert.equal(rest.seenB.size, gaps.fixpoint.banks);
  assert.deepEqual(
    scenes.filter((s) => !reach2.restated.scenes.includes(s)),
    gaps.fixpoint.newScenes,
  );
  const hit = reachNote.endingScenes.filter((s) => rest.seenS.has(s));
  const missed = reachNote.endingScenes.filter((s) => !rest.seenS.has(s));
  assert.equal(hit.length, gaps.fixpoint.endingScenesHit);
  assert.deepEqual(missed, gaps.fixpoint.missed);
  // The three verdict links fire on WIN only.
  assert.ok((dSS.get(8) || new Set()).has(19), 's8 evt8 (F7 win) -> 19');
  assert.ok((dSS.get(43) || new Set()).has(44), 's43 evt21 (F18 win) -> 44');
  assert.ok((dSS.get(150) || new Set()).has(151), 's150 evt28 (F29 win) -> 151');
  // Endings follow at the same static-candidate bar (placement/entry rows).
  for (const s of [23, 60, 154]) assert.ok(rest.seenS.has(s), `ending-scene ${s} joins`);
  for (const s of [88, 157, 161]) assert.ok(!rest.seenS.has(s), `settled scene ${s} stays dark`);
});

test('rop4 verdicts: newly reachable endings ARE reachable and draining (lastmile flips the board)', () => {
  // Post-flashreverse bar: all 29 of the 29 fixpoint ending scenes drain
  // scene-locally (scenes 6/67/70/71/79 joined on op92, scene 77 on op88),
  // and the three target ending chunks each host op111 and drain — the
  // first reachable AND draining endings on this board (endings 6/13/31 via
  // scenes 23/60/154) now joined by endings 0/10/11/14/16/17.
  // (Pre-lastmile this pinned the honest "no": count 0 with s23/F1 blocked
  // on 115+120, s60/F12 on 39/68/93/118, s154/F2 on 18/20/42/64.)
  assert.equal(reach2.endingAndDraining.count, 29);
  assert.equal(reach2.endingAndDraining.today, 29);
  const need = { 23: [1, 6], 60: [12, 13], 154: [2, 31] };
  for (const [scene, [chunk, ending]] of Object.entries(need)) {
    const sites = funcOps(scenario.byScene.get(Number(scene)))
      .filter((s) => s.chunk === chunk);
    const ops = sites.map((s) => s.op);
    const e111 = sites.find((s) => s.op === 111);
    assert.ok(e111, `s${scene}/F${chunk} hosts the ending op111`);
    assert.deepEqual(e111.ops, [ending], `s${scene}/F${chunk} unlocks ending ${ending}`);
    const blocked = ops.filter((o) => drain.unimplementedOps.includes(o));
    assert.deepEqual(blocked, [], `s${scene}/F${chunk} drains under the landed set`);
  }
});
});
