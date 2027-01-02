import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { hexToBytes } from '../../../src/platform/classic/opening.js';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { advanceAudio, initialAudioState, SCENE_MUSIC_SILENT } from '../../../src/packs/rop2/application/audio.js';
import { createCameraView, cursorMoveCenter } from '../../../src/packs/rop2/domain/camera.js';
import { applyCollectionRewards, getCollSwitch } from '../../../src/packs/rop2/application/collection.js';
import { cursorStartPointRoP2, cursorVisualAfterRefreshRoP2, cursorVisualInitRoP2, hitTestRoP2, ROP2_EDGE_NONE } from '../../../src/packs/rop2/domain/cursor.js';
import { applyPointer, createMiniGame, KEY, miniKeyProcClearsLatch, stepMiniGame } from '../../../src/packs/rop2/application/minigames/index.js';
import { cursorOps } from '../../../src/packs/rop2/domain/minigames/puzzle.js';
import { createRoP2PatchPolicy, ROP2_APPROVED_PATCHES, setActiveRoP2PatchPolicy } from '../../../src/packs/rop2/domain/patches/policy.js';
import { createRoP2Options, cycleOption, ifChangeThenSave, synchOptions } from '../../../src/packs/rop2/domain/options.js';
import { executeRoP2MenuIntent } from '../../../src/packs/rop2/adapters/menus.js';
import { createRop2OptionsHost } from '../../../src/packs/rop2/adapters/options.js';
import { createRop2HostState, purchaseRop2TitleItem } from '../../../src/packs/rop2/adapters/state.js';
import { encodeItemSave, encodeRunSave, hasValidRunSaveData, decodeRunSave, decodeItemSave } from '../../../src/packs/rop2/domain/saves.js';
import { decodeRoP2FunctionBytes, loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { rop2SkyHoldByte } from '../../../src/packs/rop2/domain/sky.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { describeRoP2CollectionDraw } from '../../../src/packs/rop2/presentation/render/collection.js';
import { createRoP2CreditsState, describeRoP2CreditsDraw } from '../../../src/packs/rop2/presentation/render/credits.js';
import { planEffectSlots } from '../../../src/packs/rop2/presentation/render/effects.js';
import { rop2GameOverPlanAt } from '../../../src/packs/rop2/presentation/render/game-over.js';
import { describeRoP2MenuDraw } from '../../../src/packs/rop2/presentation/render/menu.js';
import { planRoomSprites, roP2TimerReadout } from '../../../src/packs/rop2/presentation/render/room.js';
import { describeRoP2NetManageDraw, rop2HelpBodyHeight } from '../../../src/packs/rop2/presentation/render/secondary.js';
import { selectRowAt } from '../../../src/packs/rop2/presentation/render/select.js';
import { rop2SelectTimerValue } from '../../../src/packs/rop2/domain/select-rules.js';
import { createLoadedMotionState, simulateRuntimeCollision } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { rop2GetLineWidth, rop2OpenTextBox, rop2TextBoxDrawPlan } from '../../../src/packs/rop2/presentation/render/textbox.js';
import { cashOfflineZoneAt, describeRoP2ResReqDraw, describeRoP2TitleDraw, rop2ConfirmInfoLines, startMenuRowAt, titleHelpPageAt } from '../../../src/packs/rop2/presentation/render/title.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/adapters/ui/collection-hub.js';
import { createRoP2GameOverAdapter } from '../../../src/packs/rop2/adapters/ui/game-over.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { createRoP2KeyLatch, rop2CursorMoveStep, rop2GameFrameKeyPressed, rop2MiniGameKeyPressed, rop2MiniGameKeyReleased, rop2SetTouchPoint } from '../../../src/packs/rop2/presentation/ui/key-latch.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { createRoP2QuickMenu, openRoP2QuickMenu, ROP2_QM_STATE, rop2QuickMenuFrame, rop2QuickMenuKey, rop2QuickMenuTap } from '../../../src/packs/rop2/presentation/ui/quick-menu.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const MAPS_PATH = path.join(ROOT, 'public/assets2/maps.json');
const CONTENT = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8')));

function makeTracked(mode) {
  const events = [];
  const policy = createRoP2PatchPolicy({ mode, onPatchFired: (e) => events.push(e) });
  return { policy, events };
}

function withActivePolicy(policy, fn) {
  setActiveRoP2PatchPolicy(policy);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}

function assertFired(events, id, site) {
  assert.ok(events.some((e) => e.id === id && (!site || e.site === site)), `expected telemetry ${id} (${site ?? '*'})`);
}

function makeMemStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeBareSession(policy, opts = {}) {
  return new RoP2GameSession({
    maps: [{ id: 0, width: 15, height: 15, imageId: 0, doors: [], sprites: [], objects: [], functions: { chunks: [] }, conditions: { chunks: [{ id: 0, hex: '' }] } }],
    sprites: [],
    imageDimensions: new Map(),
    gamePack: ROP2_PACK,
    clearCount: 0,
    patchPolicy: policy,
    ...opts,
  });
}

function makeFakeAssets() {
  const spr = (frames) => ({
    header: { actionCount: frames.length },
    actions: frames.map((maxFrame) => ({
      maxFrame,
      dirCount: 1,
      dirs: [{ cells: [{ parts: [{ image: 0, child: 0, x: 0, y: 0, type: 0, op: 'drawEffect' }] }] }],
    })),
  });
  return {
    sprites: { TITLE: spr([20, 40, 10, 1]), MAIN: spr(Array(40).fill(1)), M_SUB: spr(Array(11).fill(16)) },
    spriteImages: { TITLE: [{ width: 1, height: 1 }], MAIN: [{ width: 1, height: 1 }], M_SUB: [{ width: 1, height: 1 }] },
  };
}

function makeMinimalSpriteBytes(cellCount = 2) {
  const bytes = [0, 1, 1, cellCount];
  for (let i = 0; i < cellCount; i += 1) bytes.push(1, 0, i, 0, 0);
  return Uint8Array.from(bytes);
}

/* =========================================================================
 * ROP2-B17: Cursor Center, Edge, colX, Select Bounds & Latch Timing
 * ========================================================================= */

test('ROP2-B17: cursorMoveCenter Y=200/edge clear, lastDir restore order, colX=-1, selectRowAt, x===0 & single sample (S05-R7-01, S18-13)', () => {
  const res = {};
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const view = createCameraView({ dp: { x: 0, y: 50 }, showX: 0, showY: 50, showW: 240, showH: 300, maxCamX: 0, maxCamY: 0, scrollX: 0, scrollY: 0, mapW: 240, mapH: 300 });
    const cam = { camX: 0, camY: 0, effOn: 0, state: 0, view };
    const cur = { x: 0, y: 0, minX: 40, maxX: 200, minY: 20, maxY: 280, recentered: true };
    cursorMoveCenter({ cam, cur, skip: false, policy }, 0);

    const start = cursorStartPointRoP2({ camY: 0, camX: 0, dp: { x: 0, y: 50 }, showW: 240, showH: 300 }, { policy });
    const vis = { ...cursorVisualInitRoP2(0), type: 2, motion: 2, dir: 3, lastDir: 2, savedType: 0, savedMotion: 2 };
    const visAfter = cursorVisualAfterRefreshRoP2(vis, { edgeDir: ROP2_EDGE_NONE, hover: {}, dir: 3 }, [], null, { policy });

    const sim = simulateRuntimeCollision({
      name: 'ev',
      header: { hasCollision: true },
      actions: [{
        empty: false,
        dirs: [{
          cells: [
            { index: 0, box: { colX: 5, colY: 10, colW: 20, colH: 20 } },
            { index: 1, box: { colX: -1, colY: 0, colW: 0, colH: 0 } },
          ],
        }],
      }],
    }, { policy });
    const hitColX = withActivePolicy(policy, () => hitTestRoP2(
      { x: 28, y: 30 },
      { doors: [], objects: [{ x: 28, y: 38, enabled: true, eventId: 13, rect: { x: -1, y: -25, w: 23, h: 23 } }], zones: [] },
    ));

    const selectGeom = { sel: 0, rows: [{ i: 0, x: 39, y: 100, w: 161, h: 16 }, { i: 1, x: 39, y: 121, w: 161, h: 16 }] };
    const selEdge = selectRowAt(200, 100, selectGeom, { policy });
    const selInset = selectRowAt(41, 125, selectGeom, { policy });

    const latch = createRoP2KeyLatch({ policy });
    rop2SetTouchPoint(latch, 0, 100);
    const overX0 = rop2SetTouchPoint(latch, 50, 120);
    rop2GameFrameKeyPressed(latch, -3, 1000);
    const moveStep = rop2CursorMoveStep(latch, 0, 1490, { secondNowMs: 1510, policy });

    res[mode] = {
      events,
      curY: cur.y,
      recentered: cur.recentered,
      startY: start.y,
      lastDirAfter: visAfter.lastDir,
      simCol: sim[0],
      hitLatched: hitColX.latched,
      selEdge,
      selInset,
      overX0,
      moveDelta: moveStep.delta,
    };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.equal(res['strict-original'].curY, 200);
  assert.equal(res['strict-original'].recentered, true);
  assert.equal(res['strict-original'].startY, 200);
  assert.equal(res['strict-original'].lastDirAfter, 2);
  assert.deepEqual(res['strict-original'].simCol, { colX: -1, colY: 10, colW: 20, colH: 20 });
  assert.equal(res['strict-original'].hitLatched, true);
  assert.equal(res['strict-original'].selEdge, 0);
  assert.equal(res['strict-original'].selInset, 1);
  assert.equal(res['strict-original'].overX0, true);
  assert.equal(res['strict-original'].moveDelta, 0);

  assert.equal(res.patched.curY, 150);
  assert.equal(res.patched.recentered, false);
  assert.equal(res.patched.startY, 150);
  assert.equal(res.patched.lastDirAfter, 3);
  assert.deepEqual(res.patched.simCol, { colX: 0, colY: 0, colW: 0, colH: 0 });
  assert.equal(res.patched.hitLatched, false);
  assert.equal(res.patched.selEdge, -1);
  assert.equal(res.patched.selInset, -1);
  assert.equal(res.patched.overX0, false);
  assert.equal(res.patched.moveDelta, -6);

  for (const site of [
    'Cursor_moveCenter:omit-dpy', 'Cursor_moveCenter:check-map-edge', 'Cursor_startPoint:omit-dpy',
    'Cursor_moveAndCheck:record-lastDir-before-restore', 'SP_loadSprite:colX-sentinel',
    'Cursor_checkObject:colx-sentinel', 'EventMgr_checkTouchPoint:select-drawn-bounds',
    'MainFrame_setTouchPoint:reject-overwrite-at-x0', 'Cursor_moveAndCheck:single-clock-sample',
  ]) {
    assertFired(res.patched.events, 'ROP2-B17', site);
  }
});

/* =========================================================================
 * ROP2-B18: Inventory Queueing, Recipe 27 & ItemMenu / QuickMenu Integrity
 * ========================================================================= */

test('ROP2-B18 (part 1): op31/op32 full-bag queue + deliverPendingPickup, multi-disasm guard & Recipe 27 (S11-R7-01, S11-R7-04)', () => {
  const res = {};
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const s = makeBareSession(policy);
    s.game.itemSlots = Array.from({ length: 12 }, (_, i) => i + 1);
    const op31 = { opcode: 31, operands: Uint8Array.from([25]), offset: 0 };
    const op32 = { opcode: 32, operands: Uint8Array.from([26]), offset: 0 };
    s.execute({ id: 0, pc: 0, instructions: [op31] }, op31);
    s.execute({ id: 0, pc: 0, instructions: [op32] }, op32);
    const pendingBefore = s.game.pendingBagPickups?.length ?? 0;
    s.game.itemSlots.pop();
    const delivered = s.deliverPendingPickup();
    const has25 = s.game.itemSlots.includes(25);

    const invFull = [39, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const itemMenu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: invFull }), getRoster: () => [], getContent: () => CONTENT, policy });
    itemMenu.open(0);
    itemMenu.confirm();
    itemMenu.move('right');
    itemMenu.move('right');
    const disVerdict = itemMenu.confirm();

    const qmFull = createRoP2QuickMenu({ policy });
    openRoP2QuickMenu(qmFull, { bag: invFull, content: CONTENT, roster: [], cursor: { type: 1, mot: 0, itemType: 39, slot: 0, shown: 1 }, useData: [39, 0, 0], hero: 0 }, 1);
    rop2QuickMenuKey(qmFull, -1);
    rop2QuickMenuKey(qmFull, -3);
    rop2QuickMenuKey(qmFull, -5);
    rop2QuickMenuFrame(qmFull);

    const symMenu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [118, 114] }), getRoster: () => [], getContent: () => CONTENT, policy });
    symMenu.open(0);
    symMenu.confirm();
    symMenu.move('right');
    symMenu.confirm();
    symMenu.move('right');
    const r27 = symMenu.confirm();

    const symFallbackMenu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [114, 118] }), getRoster: () => [], getContent: () => CONTENT, policy });
    symFallbackMenu.open(0);
    symFallbackMenu.confirm();
    symFallbackMenu.move('right');
    symFallbackMenu.confirm();
    symFallbackMenu.move('right');
    const r27Rev = symFallbackMenu.confirm();

    res[mode] = {
      events,
      pendingBefore,
      delivered,
      has25,
      itemDisState: itemMenu.snapshot().itemState,
      disType: disVerdict.intent?.type ?? disVerdict.type,
      qmDisState: qmFull.q[5],
      r27Results: r27?.results ?? null,
      r27RevResults: r27Rev?.results ?? null,
    };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.equal(res['strict-original'].pendingBefore, 0);
  assert.equal(res['strict-original'].delivered, false);
  assert.equal(res['strict-original'].has25, false);
  assert.equal(res['strict-original'].qmDisState, 0);
  assert.equal(res['strict-original'].r27Results, null);
  assert.equal(res['strict-original'].r27RevResults, null);

  assert.equal(res.patched.pendingBefore, 2);
  assert.equal(res.patched.delivered, true);
  assert.equal(res.patched.has25, true);
  assert.equal(res.patched.itemDisState, 4);
  assert.equal(res.patched.disType, 'disassemble-refused');
  assert.equal(res.patched.qmDisState, ROP2_QM_STATE.errDisasm);
  assert.deepEqual(res.patched.r27Results, [133, -1]);
  assert.deepEqual(res.patched.r27RevResults, [133, -1]);

  for (const site of [
    'EventMgr_increaseItem:queue-full-bag', 'EventMgr_op32:queue-full-bag',
    'RoP2GameSession_deliverPendingPickup:deliver', 'ItemPop_processItemDisAsm:bag-space-guard',
    'ItemPop_select:skip-init-usedata-on-refusal', 'ItemPop_processItemDisAsm:quick-bag-space-guard',
    'ItemPop_setMergedItem:symmetric-recipe-fallback', 'ItemPop_processItemMerge:symmetric-recipe-fallback',
  ]) {
    assertFired(res.patched.events, 'ROP2-B18', site);
  }
});

test('ROP2-B18 (part 2): QuickMenu errMerge icon, solo pass/3 slots, halfword itemAt, sync, loop & ItemPop guards (S11-R7-02, S11-R7-03, S11-04)', () => {
  const res = {};
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const bag = new Array(12).fill(-1);
    bag[0] = 7;
    bag[1] = 25;
    bag[2] = 133;
    const qm = createRoP2QuickMenu({ policy });
    qm.q[1] = 5;
    openRoP2QuickMenu(qm, { bag, content: CONTENT, roster: [], cursor: { type: 1, mot: 0, itemType: 25, slot: 1, shown: 1 }, useData: [25, -1, 0], hero: 0 }, 1);
    const syncedSlot = qm.q[1];

    rop2QuickMenuKey(qm, -5);
    const changedUseSlot = qm.useData[1];
    const soloQm = createRoP2QuickMenu({ policy });
    openRoP2QuickMenu(soloQm, { bag, content: CONTENT, roster: [], cursor: { type: 1, mot: 0, itemType: 7, slot: 0, shown: 1 }, useData: [7, 0, 0], hero: 0 }, 1);
    rop2QuickMenuKey(soloQm, -1);
    rop2QuickMenuKey(soloQm, -4);
    soloQm.menu.sel = 2;
    rop2QuickMenuKey(soloQm, -5);
    rop2QuickMenuFrame(soloQm);
    const soloPassState = soloQm.q[5];

    const cmdTap = createRoP2QuickMenu({ policy });
    openRoP2QuickMenu(cmdTap, { bag, content: CONTENT, roster: [], cursor: { type: 1, mot: 0, itemType: 7, slot: 0, shown: 1 }, useData: [7, 0, 0], hero: 0 }, 0);
    rop2QuickMenuTap(cmdTap, 120 - 0x1f + 0x15 * 2 + 5, 200 - 0x1e + 5);
    rop2QuickMenuFrame(cmdTap);
    const soloTapSel = cmdTap.menu.sel;

    const errMergeQm = createRoP2QuickMenu({ policy });
    openRoP2QuickMenu(errMergeQm, { bag: [7, 8], content: CONTENT, roster: [], cursor: { type: 1, mot: 0, itemType: 7, slot: 0, shown: 1 }, useData: [7, 0, 0], hero: 0 }, 0);
    rop2QuickMenuKey(errMergeQm, -5);
    rop2QuickMenuFrame(errMergeQm);
    const mergeRender = rop2QuickMenuFrame(errMergeQm);
    const mergeBoxes = mergeRender.draws.filter((d) => d[0] === 'rrect' && d[7] === 0x7b7e6e).length;
    rop2QuickMenuKey(errMergeQm, -4);
    rop2QuickMenuKey(errMergeQm, -5);
    const errRender = rop2QuickMenuFrame(errMergeQm);
    const errCmdImg = errRender.draws.find((d) => d[0] === 'text' && typeof d[3] === 'string' && d[3].startsWith('T:1:'));

    const loopQm = createRoP2QuickMenu({ policy });
    openRoP2QuickMenu(loopQm, { bag, content: CONTENT, roster: [1], cursor: { type: 1, mot: 0, itemType: 7, slot: 0, shown: 1 }, useData: [7, 0, 0], hero: 0 }, 1);
    loopQm.loop = 2;
    rop2QuickMenuKey(loopQm, -5);
    const loopSlot = loopQm.q[1];

    const hwQm = createRoP2QuickMenu({ policy });
    openRoP2QuickMenu(hwQm, { bag: [-1, 8], content: CONTENT, roster: [], cursor: { type: 1, mot: 0, itemType: 8, slot: 1, shown: 1 }, useData: [8, 1, 0], hero: 0 }, 1);
    hwQm.q[1] = 1;
    rop2QuickMenuTap(hwQm, 120, 200 - 0x10);
    rop2QuickMenuFrame(hwQm);
    const hwState = hwQm.q[5];

    const im = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [13, 19] }), getRoster: () => [], getContent: () => CONTENT, policy });
    im.open(0);
    im.confirm();
    im.key(49);
    const blockedPopSel = im.snapshot().popupSel;
    const pillTouch = im.touch(68 + 10, 5);

    const imMerge = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [13, 19] }), getRoster: () => [], getContent: () => CONTENT, policy });
    imMerge.open(0);
    imMerge.confirm();
    imMerge.move('right');
    imMerge.confirm();
    imMerge.move('right');
    imMerge.confirm();
    const twoResultSel = imMerge.snapshot().sel;

    res[mode] = {
      events,
      syncedSlot,
      changedUseSlot,
      soloPassState,
      soloTapSel,
      mergeBoxes,
      errCmdLabel: errCmdImg?.[3] ?? null,
      loopSlot,
      hwState,
      blockedPopSel,
      pillTouchVerdict: pillTouch.verdict,
      twoResultSel,
    };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.equal(res['strict-original'].syncedSlot, 5);
  assert.equal(res['strict-original'].changedUseSlot, -1);
  assert.equal(res['strict-original'].soloPassState, ROP2_QM_STATE.pass);
  assert.equal(res['strict-original'].soloTapSel, 2);
  assert.equal(res['strict-original'].mergeBoxes, 2);
  assert.equal(res['strict-original'].errCmdLabel, 'T:1:3');
  assert.equal(res['strict-original'].loopSlot, 11);
  assert.equal(res['strict-original'].hwState, ROP2_QM_STATE.inven);
  assert.equal(res['strict-original'].blockedPopSel, 2);
  assert.equal(res['strict-original'].pillTouchVerdict, 'tab');
  assert.equal(res['strict-original'].twoResultSel, 1);

  assert.equal(res.patched.syncedSlot, 1);
  assert.equal(res.patched.changedUseSlot, 1);
  assert.equal(res.patched.soloPassState, ROP2_QM_STATE.main);
  assert.equal(res.patched.soloTapSel, 1);
  assert.equal(res.patched.mergeBoxes, 3);
  assert.equal(res.patched.errCmdLabel, 'T:1:2');
  assert.equal(res.patched.loopSlot, 0);
  assert.equal(res.patched.hwState, ROP2_QM_STATE.main);
  assert.equal(res.patched.blockedPopSel, 0);
  assert.notEqual(res.patched.pillTouchVerdict, 'tab');
  assert.equal(res.patched.twoResultSel, 0);

  for (const site of [
    'QuickMenu_OnMsgOpen:sync-equipped-slot', 'QuickMenu_changeItem:sync-usedata-slot',
    'QuickMenu_Render:guard-pass-empty-roster', 'QuickMenu_checkTouchPoint:cmd-total-bound',
    'QuickMenu_drawMergeItem:fixed-3-slots', 'QuickMenu_Render:err-merge-cmd-icon',
    'QuickMenu_KeyPressed:scroll-ignore-non-lr', 'QuickMenu_checkTouchPoint:halfword-item-check',
    'ItemPop_keyPressed:transfer-disabled-ignore-non-lr', 'ItemMenu_checkTouchPoint:gate-pills-to-state0',
    'ItemPop_processItemMerge:two-result-sel',
  ]) {
    assertFired(res.patched.events, 'ROP2-B18', site);
  }
});

test('ROP2-B18 (part 3): time-reset filters pending 16..51 and scene 15 avoids duplicate pending 16 (S11-R7-01)', () => {
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(MAPS_PATH, 'utf8')));
  const maps = [...scenario.byScene.values()].map((m) => ({ ...m, id: m.sceneId }));
  const dims = new Map(maps.flatMap((m) => [[m.imageId, { w: 240, h: 400 }], [m.header.scene, { w: 240, h: 400 }]]));
  const settle = (s) => {
    for (let i = 0; i < 512 && (s.wait !== null || s.funcQueue.length > 0); i += 1) {
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'popup') s.dismissPopup();
      else if (s.wait === 'gameover') break;
      else s.tick();
    }
  };
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const nativeReset = makeBareSession(policy);
    nativeReset.game.itemSlots = [15, 16, 51, 52, 130];
    nativeReset._applyRoP2TimeGameOverReset();
    assert.deepEqual(nativeReset.game.itemSlots, [15, 52, 130]);
    assert.equal('pendingBagPickups' in nativeReset.game, false);

    const qReset = makeBareSession(policy);
    qReset.game.itemSlots = [15, 16, 51, 52];
    qReset.game.pendingBagPickups = [15, 16, 51, 52].map((itemId, i) => ({ itemId, via: i === 3 ? 'op32' : 'op31', mapId: i + 1 }));
    qReset._applyRoP2TimeGameOverReset();
    assert.deepEqual(qReset.game.itemSlots, [15, 52]);
    assert.deepEqual(qReset.game.pendingBagPickups.map((e) => e.itemId), mode === 'patched' ? [15, 52] : [15, 16, 51, 52]);

    const s = new RoP2GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP2_PACK, clearCount: 0, patchPolicy: policy });
    s.enterMap(4); settle(s);
    s.game.itemSlots = Array.from({ length: 12 }, (_, i) => i + 1);
    s.funcQueue.push({ id: 32, pc: 0, instructions: s.decodeFunction(s.mapsById.get(4), 32) });
    s.pump(); settle(s);
    s.enterMap(15); settle(s);
    const ckpt = s.exportCheckpoint();
    s.importCheckpoint(ckpt);
    ckpt.rop2.state.itemSlots.pop();
    s.importCheckpoint(ckpt);
    if (mode === 'strict-original') {
      assert.equal(events.length, 0);
      assert.equal(s.game.pendingBagPickups, undefined);
      assert.equal(s.game.itemSlots.includes(16), true);
    } else {
      assert.equal(s.game.itemSlots.length, 11);
      assert.equal(s.game.itemSlots.includes(16), false);
      assert.deepEqual(s.game.pendingBagPickups, [{ itemId: 16, via: 'op31', mapId: 4 }]);
      assert.equal(s.deliverPendingPickup(), true);
      assert.equal(s.wait, 'popup');
      assert.equal(s.popup?.itemId, 16);
      assert.deepEqual(s.game.pendingBagPickups, []);
      s.dismissPopup(); settle(s);
      s.game.itemSlots = s.game.itemSlots.filter((id) => id !== 16);
      s.enterMap(15); settle(s);
      assert.equal(s.game.itemSlots.includes(16), true);
      const dup = makeBareSession(policy);
      dup.game.itemSlots = Array.from({ length: 12 }, (_, i) => i + 1);
      const op32 = { opcode: 32, operands: Uint8Array.from([77]), offset: 0 };
      dup.execute({ id: 0, pc: 0, instructions: [op32] }, op32);
      dup.execute({ id: 0, pc: 0, instructions: [op32] }, op32);
      assert.equal(dup.game.pendingBagPickups.length, 2);
      assertFired(events, 'ROP2-B18', 'GameFrame_freeGameOver:filter-pending-ch2-items');
      assertFired(events, 'ROP2-B18', 'EventMgr_op32:skip-duplicate-pending-16');
    }
  }
});

/* =========================================================================
 * ROP2-B19: Collection Rewards, CashShop Full-Bag, Save Validity & Errors
 * ========================================================================= */

test('ROP2-B19 (part 1): collection bag-full defer, New Game ia reset vs Restart, showHero & hasValidRunSaveData (S15-R7-01..03, S07-V01)', () => {
  const res = {};
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const fullGame = {
      itemSlots: Array.from({ length: 12 }, (_, i) => i + 1),
      collSwitch: 0,
      compPercent: 0,
      keywordBytes: new Uint8Array(42),
      profileSwitchBytes: new Uint8Array(23),
      endingBytes: new Uint8Array(4),
    };
    const rFull = applyCollectionRewards(fullGame, { endings: [0xff, 0xff, 0xff, 0xff], policy });
    const switchWhileFull = getCollSwitch(fullGame.collSwitch, 2);
    fullGame.itemSlots.pop();
    applyCollectionRewards(fullGame, { endings: [0xff, 0xff, 0xff, 0xff], policy });

    const storage = makeMemStorage();
    const emptyGame = {
      itemSlots: [], collSwitch: 0, clearCount: 0, keywordBytes: new Uint8Array(42),
      profileSwitchBytes: new Uint8Array(23), endingBytes: new Uint8Array(4),
      listUpCharBytes: [1, 1, 1], digitKey0: [-1, -1, -1], analogKey0: [-1, -1, -1],
      switches: new Uint8Array(100), eventSwitches: new Uint8Array(32), timers: [],
      showHero: 0x0101, playTimeMs: 0, rankTimeMs: 0,
    };
    const saves = createRoP2SavesAdapter({
      storage,
      policy,
      session: {
        saveGameState: () => emptyGame,
        saveProfileState: () => ({ options: [2, 1, 0, 3, 0, 0, 1], endings: [0, 0, 0, 0], smsAgreeCount: 0 }),
        saveItemState: () => ({ itemSlots: emptyGame.itemSlots, collSwitch: emptyGame.collSwitch }),
      },
    });
    const fakeEnv = { format: 'roomofprey2-native-save-v1', at: '00'.repeat(10), ia: Buffer.from(encodeItemSave({ itemSlots: [7, 130], collSwitch: 4 })).toString('hex') };
    storage.setItem(saves.envelopeKeys.runKey, JSON.stringify(fakeEnv));
    const hasEmptyAt = saves.isExistKGData();

    const fullRunBytes = encodeRunSave({ mapId: 1, playTimeMs: 5000, showHero: 0 });
    storage.setItem(saves.envelopeKeys.runKey, JSON.stringify({
      format: 'roomofprey2-native-save-v1',
      at: Buffer.from(fullRunBytes).toString('hex'),
      ia: Buffer.from(encodeItemSave({ itemSlots: [7, 130], collSwitch: 4 })).toString('hex'),
    }));
    saves.flushCollectionSave({ options: [2, 1, 0, 3, 0, 0, 1], endings: [1, 0, 0, 0], smsAgreeCount: 0 }, { policy });
    const decodedAfterEndSave = decodeRunSave(Buffer.from(JSON.parse(storage.getItem(saves.envelopeKeys.runKey)).at, 'hex'));

    saves.beginNewGame({ options: [2, 1, 0, 3, 0, 0, 1], endings: [0, 0, 0, 0], smsAgreeCount: 0 }, { policy });

    res[mode] = {
      events,
      switchWhileFull,
      deferredCount: rFull.deferred?.length ?? 0,
      has132AfterFree: fullGame.itemSlots.includes(132),
      hasEmptyAt,
      savedShowHero: decodedAfterEndSave.showHero,
      newGameSlots: [...emptyGame.itemSlots],
      newGameCollSwitch: emptyGame.collSwitch,
      validHelper: hasValidRunSaveData(fakeEnv.at),
    };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.equal(res['strict-original'].switchWhileFull, 1);
  assert.equal(res['strict-original'].deferredCount, 0);
  assert.equal(res['strict-original'].has132AfterFree, false);
  assert.equal(res['strict-original'].hasEmptyAt, true);
  assert.equal(res['strict-original'].savedShowHero, 0);
  assert.deepEqual(res['strict-original'].newGameSlots, [130]);
  assert.equal(res['strict-original'].newGameCollSwitch, 4);

  assert.equal(res.patched.switchWhileFull, 0);
  assert.equal(res.patched.deferredCount, 1);
  assert.equal(res.patched.has132AfterFree, true);
  assert.equal(res.patched.hasEmptyAt, false);
  assert.equal(res.patched.validHelper, false);
  assert.equal(res.patched.savedShowHero, 0x0101);
  // Native Item_removeAllExceptCollItem @0x57074 keeps exactly 130/131/132;
  // the port must preserve that authored collection-key carry (ending-27's
  // special 3F profile key) instead of emptying the bag.
  assert.deepEqual(res.patched.newGameSlots, [130]);
  assert.equal(res.patched.newGameCollSwitch, 4);

  for (const site of [
    'Collection_Proc:defer-full-bag-reward',
    'GameData_isExistKGData:require-valid-at-data',
    'GameData_SaveEndSwitch:persist-showHero',
    'GameData_LoadGame:newgame-reset-ia',
  ]) {
    assertFired(res.patched.events, 'ROP2-B19', site);
  }
});

test('ROP2-B19 (part 1b): native New Game keeps the profile-key 131 and collection latches (ending-27 prerequisite)', () => {
  const { policy, events } = makeTracked('patched');
  const storage = makeMemStorage();
  const game = {
    itemSlots: [], collSwitch: 0, clearCount: 0, keywordBytes: [], profileSwitchBytes: [],
    endingBytes: [], listUpCharBytes: [], digitKey0: [-1, -1, -1], analogKey0: [-1, -1, -1],
    switches: [], eventSwitches: [], timers: [], showHero: 0, playTimeMs: 0, rankTimeMs: 0,
  };
  const saves = createRoP2SavesAdapter({
    storage,
    policy,
    session: {
      saveGameState: () => game,
      saveProfileState: () => ({ options: [2, 1, 0, 3, 0, 0, 1], endings: [0, 0, 0, 0], smsAgreeCount: 0 }),
      saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
    },
  });
  const at = Buffer.from(encodeRunSave({ mapId: 0, playTimeMs: 0, showHero: 0 })).toString('hex');
  const ia = Buffer.from(encodeItemSave({ itemSlots: [7, 130, 131], collSwitch: 6 })).toString('hex');
  storage.setItem(saves.envelopeKeys.runKey, JSON.stringify({ format: 'roomofprey2-native-save-v1', at, ia }));
  saves.beginNewGame({ options: [2, 1, 0, 3, 0, 0, 1], endings: [0, 0, 0, 0], smsAgreeCount: 0 }, { policy });
  // Item_removeAllExceptCollItem @0x57074: 7 is dropped, 130/131 stay; the
  // reward latch byte is restored from the ia record, not zeroed by the port.
  assert.deepEqual(game.itemSlots, [130, 131]);
  assert.equal(game.collSwitch, 6);
  assertFired(events, 'ROP2-B19', 'GameData_LoadGame:newgame-reset-ia');
});

test('ROP2-B19 (part 1c): empty kept bag preserves the claimed collSwitch latch (E27-SRC-01)', () => {
  for (const mode of ['strict-original', 'patched']) {
    const { policy } = makeTracked(mode);
    const storage = makeMemStorage();
    const game = {
      itemSlots: [], collSwitch: 0, clearCount: 0, keywordBytes: [],
      profileSwitchBytes: [], endingBytes: [], listUpCharBytes: [],
      digitKey0: [-1, -1, -1], analogKey0: [-1, -1, -1],
      switches: [], eventSwitches: [], timers: [], showHero: 0, playTimeMs: 0, rankTimeMs: 0,
    };
    const saves = createRoP2SavesAdapter({
      storage,
      policy,
      session: {
        saveGameState: () => game,
        saveProfileState: () => ({ options: [2, 1, 0, 3, 0, 0, 1], endings: [0, 0, 0, 0], smsAgreeCount: 0 }),
        saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
      },
    });
    const at = Buffer.from(encodeRunSave({ mapId: 0, playTimeMs: 0, showHero: 0 })).toString('hex');
    // 7 is not a collection key, so the native keep-test leaves an EMPTY bag;
    // GameData_LoadGame @0x4235c-0x4236c still stores ia[0x18]=6 unconditionally.
    const ia = Buffer.from(encodeItemSave({ itemSlots: [7], collSwitch: 6 })).toString('hex');
    storage.setItem(saves.envelopeKeys.runKey, JSON.stringify({ format: 'roomofprey2-native-save-v1', at, ia }));
    saves.beginNewGame({ options: [2, 1, 0, 3, 0, 0, 1], endings: [0, 0, 0, 0], smsAgreeCount: 0 }, { policy });
    assert.deepEqual(game.itemSlots, [], `${mode}: non-collection 7 is dropped`);
    assert.equal(game.collSwitch, 6, `${mode}: claimed collection latch survives the empty kept bag`);
    const env = JSON.parse(storage.getItem(saves.envelopeKeys.runKey));
    const decoded = decodeItemSave(Buffer.from(env.ia, 'hex'));
    assert.deepEqual(decoded.itemSlots, [], `${mode}: auto-saved ia has the empty kept bag`);
    assert.equal(decoded.collSwitch, 6, `${mode}: auto-saved ia preserves collSwitch 6`);
  }
});

test('ROP2-B19 (part 2): CashShop bag-full refusal, delete/save failure propagation & GameOver pre-step-1 touch/caption (S17-02, S17-04, S08-R7-01)', () => {
  const res = {};
  const assets = makeFakeAssets();
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const errs = [];
    const title = createRoP2TitleAdapter({
      policy,
      assets: () => assets,
      content: () => CONTENT,
      publish: (k, v) => { if (k === 'rop2TitleError') errs.push(v); },
      gameTickMs: 50,
      session: {
        titleHasSave: () => true,
        titleDeleteSave: () => ({ ok: false, reason: 'disk-error' }),
        titlePurchaseItem: () => ({ ok: false, reason: 'bag-full' }),
        titleSaveInfo: () => ({ miniMapIdx: 0, mapTitleIdx: 0, teamIdx: 0, playTimeMs: 0 }),
      },
    });
    title.mount();
    title.handlePointer(120, 200);
    title.handlePointer(120, 200);
    title.tick(50 * 40);
    title.handleKey('OK');
    title.handleKey('up');
    title.handleKey('OK');
    title.handleKey('left');
    const delVerdict = title.handleKey('OK');

    const cashTitle = createRoP2TitleAdapter({
      policy,
      assets: () => assets,
      content: () => CONTENT,
      publish: (k, v) => { if (k === 'rop2TitleError') errs.push(v); },
      gameTickMs: 50,
      session: {
        titleHasSave: () => true,
        titlePurchaseItem: () => ({ ok: false, reason: 'bag-full' }),
        titleSaveInfo: () => ({ miniMapIdx: 0, mapTitleIdx: 0, teamIdx: 0, playTimeMs: 0 }),
      },
    });
    cashTitle.mount();
    cashTitle.handlePointer(120, 200);
    cashTitle.handlePointer(120, 200);
    cashTitle.tick(50 * 40);
    for (let i = 0; i < 4; i += 1) cashTitle.handleKey('down');
    cashTitle.handleKey('OK');
    cashTitle.handleKey('OK');
    cashTitle.handleKey('OK');
    cashTitle.handleKey('OK');
    cashTitle.handleKey('left');
    cashTitle.handleKey('OK');
    const cashRes = cashTitle.flushHostFrameTail();

    const hub = createRoP2CollectionHubAdapter({
      policy,
      publish: () => {},
      content: () => CONTENT,
      assets: () => ({}),
      session: {
        hasRun: false,
        saveGameState: () => ({
          itemSlots: Array.from({ length: 12 }, (_, i) => i + 1),
          collSwitch: 0,
          keywordBytes: new Uint8Array(42),
          profileSwitchBytes: new Uint8Array(23),
        }),
        saveProfileState: () => ({ endings: [0xff, 0xff, 0xff, 0xff] }),
        saveItemRecord: () => true,
      },
    });
    hub.mount();
    hub.tick(50);
    const hubCollSwitch = hub.status().granted.length;

    const hubNoRun = createRoP2CollectionHubAdapter({
      policy,
      publish: () => {},
      content: () => CONTENT,
      assets: () => ({}),
      session: {
        hasRun: false,
        saveGameState: () => ({
          itemSlots: [7],
          collSwitch: 0,
          keywordBytes: new Uint8Array(42),
          profileSwitchBytes: new Uint8Array(23),
        }),
        saveProfileState: () => ({ endings: [0xff, 0xff, 0xff, 0xff] }),
        saveRun: () => false,
        saveItemRecord: () => true,
      },
    });
    hubNoRun.mount();
    hubNoRun.tick(50);
    hubNoRun.handleKey('OK');
    hubNoRun.tick(50);

    const go = createRoP2GameOverAdapter({
      policy,
      gameTickMs: 50,
      content: () => CONTENT,
      publish: () => {},
      session: { gameoverId: () => 0, gameoverFlushEndings: () => true, gameoverFinish: () => {}, gameoverResolve: () => {} },
    });
    go.mount();
    for (let i = 0; i < 57; i += 1) go.tick(50);
    go.paint();
    const preStepTouch = go.handlePointer(120, 200);
    go.tick(50);
    go.tick(50);
    go.paint();
    go.handleKey('OK');
    const retainedSavedCaption = go.plan();

    res[mode] = {
      events,
      delVerdict,
      cashRes,
      hasErr: errs.some((e) => e.includes('REFUSED')),
      hubCollSwitch,
      hubNoRunState: hubNoRun.status().stateByte,
      preStepTouch,
      captionRetained: retainedSavedCaption?.draws?.some((d) => d.kind === 'popup-frame') ?? false,
    };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.equal(res['strict-original'].cashRes, true);
  assert.equal(res['strict-original'].preStepTouch, 'touch-pending');
  assert.equal(res['strict-original'].captionRetained, false);

  assert.equal(res.patched.delVerdict, 'confirm-yes:seam-refused');
  assert.equal(res.patched.cashRes, false);
  assert.equal(res.patched.hasErr, true);
  assert.equal(res.patched.hubCollSwitch, 0);
  assert.equal(res.patched.hubNoRunState, 5);
  assert.equal(res.patched.preStepTouch, 'inert');
  assert.equal(res.patched.captionRetained, true);

  for (const site of [
    'NewGame_selectNewGame:delete-save-failure',
    'NetMenu_buySuc:bag-full-refusal',
    'Collection_Proc:save-ia-only-no-run',
    'QuikSave_checkTouchPoint:ignore-saving-touch',
    'QuikSave_Render:keep-completion-caption-on-close',
  ]) {
    assertFired(res.patched.events, 'ROP2-B19', site);
  }
});

test('ROP2-B19 (part 2b): cash save failure rolls back tentative key, retries same key; strict keeps native mutation', () => {
  const assets = makeFakeAssets();
  function makeRig(mode, slots, collSwitch) {
    const { policy, events } = makeTracked(mode);
    const game = { itemSlots: [...slots], collSwitch };
    const bagRef = game.itemSlots;
    let quota = true;
    const map = new Map();
    const storage = {
      map,
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => {
        if (quota) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; }
        map.set(k, String(v));
      },
      removeItem: (k) => { map.delete(k); },
    };
    const saves = createRoP2SavesAdapter({
      storage,
      policy,
      session: {
        saveGameState: () => game,
        saveProfileState: () => ({ options: [2, 1, 0, 3, 0, 0, 1], endings: [0, 0, 0, 0], smsAgreeCount: 0 }),
        saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
      },
    });
    const storedIa = () => {
      const raw = storage.getItem(saves.envelopeKeys.runKey);
      return raw ? decodeItemSave(Buffer.from(JSON.parse(raw).ia, 'hex')) : null;
    };
    return { policy, events, game, bagRef, saves, storage, storedIa, recover: () => { quota = false; } };
  }

  // Patched, real adapter: setItem throws QuotaExceededError, the adapter
  // returns false, and only the tentative key/bit roll back (in place).
  const rig = makeRig('patched', [], 0);
  assert.deepEqual(purchaseRop2TitleItem(rig.game, rig.saves, 0, rig.policy), { ok: false, reason: 'save-failed' });
  assert.equal(rig.game.itemSlots, rig.bagRef);
  assert.deepEqual(rig.game.itemSlots, []);
  assert.equal(rig.game.collSwitch, 0);
  assert.equal(rig.storage.map.size, 0);
  assertFired(rig.events, 'ROP2-B19', 'GameData_SaveItemData:cash-save-failure');

  // Patched, thrown save: other items/bits survive; success after recovery
  // persists only the real purchases (no phantom 130 from the refusal).
  const throwRig = makeRig('patched', [7], 4);
  assert.deepEqual(
    purchaseRop2TitleItem(throwRig.game, { saveItemRecord: () => { throw new Error('QuotaExceededError'); } }, 1, throwRig.policy),
    { ok: false, reason: 'save-failed' },
  );
  assert.equal(throwRig.game.itemSlots, throwRig.bagRef);
  assert.deepEqual(throwRig.game.itemSlots, [7]);
  assert.equal(throwRig.game.collSwitch, 4);
  const haveRig = makeRig('patched', [130], 0);
  assert.deepEqual(purchaseRop2TitleItem(haveRig.game, haveRig.saves, 0, haveRig.policy), { ok: false, reason: 'save-failed' });
  assert.deepEqual(haveRig.game.itemSlots, [130]);
  assert.equal(haveRig.game.collSwitch, 0);

  rig.recover();
  assert.equal(purchaseRop2TitleItem(rig.game, rig.saves, 0, rig.policy), true);
  assert.deepEqual(rig.game.itemSlots, [130]);
  assert.equal(rig.game.collSwitch, 1);
  assert.deepEqual(rig.storedIa().itemSlots, [130]);
  assert.equal(purchaseRop2TitleItem(rig.game, rig.saves, 1, rig.policy), true);
  assert.deepEqual(rig.game.itemSlots, [130, 131]);
  assert.equal(rig.game.collSwitch, 3);
  assert.deepEqual(rig.storedIa().itemSlots, [130, 131]);
  assert.equal(rig.storedIa().collSwitch, 3);

  // Patched full-bag refusal is untouched.
  const fullRig = makeRig('patched', Array.from({ length: 12 }, (_, i) => i + 1), 0);
  fullRig.recover();
  assert.deepEqual(purchaseRop2TitleItem(fullRig.game, fullRig.saves, 0, fullRig.policy), { ok: false, reason: 'bag-full' });
  assert.deepEqual(fullRig.game.itemSlots, Array.from({ length: 12 }, (_, i) => i + 1));
  assert.equal(fullRig.game.collSwitch, 0);

  // Strict-original: native mutation and plain false return are preserved.
  const strictRig = makeRig('strict-original', [], 0);
  assert.equal(purchaseRop2TitleItem(strictRig.game, strictRig.saves, 0, strictRig.policy), false);
  assert.deepEqual(strictRig.game.itemSlots, [130]);
  assert.equal(strictRig.game.collSwitch, 1);
  assert.equal(strictRig.events.length, 0);
  strictRig.recover();
  assert.equal(purchaseRop2TitleItem(strictRig.game, strictRig.saves, 1, strictRig.policy), true);
  assert.deepEqual(strictRig.storedIa().itemSlots, [130, 131]);

  // UI: accurate save-failure (not bag-full), same-key retry, then success.
  const uiRig = makeRig('patched', [], 0);
  const errs = [];
  const title = createRoP2TitleAdapter({
    policy: uiRig.policy,
    assets: () => assets,
    content: () => CONTENT,
    publish: (k, v) => { if (k === 'rop2TitleError') errs.push(v); },
    gameTickMs: 50,
    session: {
      titleHasSave: () => true,
      titleSaveInfo: () => ({ miniMapIdx: 0, mapTitleIdx: 0, teamIdx: 0, playTimeMs: 0 }),
      saveItemState: () => ({ itemSlots: uiRig.game.itemSlots, collSwitch: uiRig.game.collSwitch }),
      titlePurchaseItem: (item) => purchaseRop2TitleItem(uiRig.game, uiRig.saves, item, uiRig.policy),
    },
  });
  title.mount();
  title.handlePointer(120, 200);
  title.handlePointer(120, 200);
  title.tick(50 * 40);
  for (let i = 0; i < 4; i += 1) title.handleKey('down');
  title.handleKey('OK');
  title.handleKey('OK');
  title.handleKey('OK');
  title.handleKey('OK');
  title.handleKey('left');
  title.handleKey('OK');
  assert.equal(title.flushHostFrameTail(), false);
  const failMsg = [...errs].reverse().find(Boolean) ?? '';
  assert.ok(failMsg.includes('save-failed'), failMsg);
  assert.ok(!failMsg.includes('가방이 가득'), failMsg);
  assert.deepEqual(uiRig.game.itemSlots, []);
  assert.equal(uiRig.game.collSwitch, 0);
  assert.equal(uiRig.storage.map.size, 0);
  assert.equal(title.status().cash.screen, 'shop');
  assert.equal(title.status().cash.shopSel, 0);
  assert.deepEqual(title.status().cash.owned, [false, false]);
  assertFired(uiRig.events, 'ROP2-B19', 'NetMenu_buySuc:bag-full-refusal');
  uiRig.recover();
  title.handleKey('OK');
  title.handleKey('OK');
  title.handleKey('OK');
  title.handleKey('left');
  title.handleKey('OK');
  assert.equal(title.flushHostFrameTail(), true);
  assert.deepEqual(uiRig.game.itemSlots, [130]);
  assert.equal(uiRig.game.collSwitch, 1);
  assert.deepEqual(uiRig.storedIa().itemSlots, [130]);
  assert.equal(title.status().cash.screen, 'success');
});

/* =========================================================================
 * ROP2-B20: Collection Keywords, Minimap Remap, Textbox, Title & Menus
 * ========================================================================= */

test('ROP2-B20: Hub footer, Keyword 9/1/3/cancel/kwTab, Minimap remap, Mode-2 textbox & title UI (S12-R7-01..03, S09-R7-01)', () => {
  const res = {};
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const collPlan = describeRoP2CollectionDraw({
      view: 'keyword',
      cat: 0, sel: 0, gridFocus: true, kwAccess: [0, 0, 0, 2],
      kwSwitch: () => 2, mapIndex: 0,
      content: CONTENT, heading: '키워드', openTotal: 1, policy,
    });
    const footerTexts = collPlan.draws.filter((d) => d.kind === 'text').length;

    const kwQuick = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => CONTENT, policy });
    kwQuick.open(2, { quick: true });
    kwQuick.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
    const k3 = kwQuick.key('3').verdict;
    const k9 = kwQuick.key('9').verdict;

    const kwMenu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => CONTENT, policy });
    kwMenu.open(2);
    kwMenu.state.kwTab = 1;
    kwMenu.beginRender({ scheduled: true }, { policy });
    const kwTabKept = kwMenu.state.kwTab;
    const cancelCorner = kwMenu.touch(220, 390).verdict;

    const map95 = describeRoP2MenuDraw({ open: true, tab: 3, sel: 0 }, { mapId: 95 }, CONTENT, { sceneId: 95, miniMapIdx: 0, mapSprite: true, policy });
    const map63 = describeRoP2MenuDraw({ open: true, tab: 3, sel: 0 }, { mapId: 63 }, CONTENT, { sceneId: 63, miniMapIdx: 0, mapSprite: true, policy });
    const map150 = describeRoP2MenuDraw({ open: true, tab: 3, sel: 0 }, { mapId: 150 }, CONTENT, { sceneId: 150, miniMapIdx: 0, mapSprite: true, policy });
    const mapSprites = [map95, map63, map150].map((m) => m.draws.find((d) => d.kind === 'sprite-anchor')?.sprite ?? null);

    const tb = rop2OpenTextBox({ raw: '가나다라마바사아자차카타파하가나다라마바사', mode: 2, width: 200, maxLines: 5, stalePageLen: 12, policy });
    const lw = rop2GetLineWidth('가나다;ABCD', 7, 200, 1, { policy });
    const mode2Plan = rop2TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400, policy });

    const phantom = startMenuRowAt(120, 262, 0, { policy });
    const titlePlan = describeRoP2TitleDraw({ mot: 1, cell: 0, frm: 1 }, { policy });
    const pressAlpha = titlePlan.draws.find((d) => d.kind === 'image' && d.bank === 'PRESS')?.alpha ?? 0;
    const roomLine = rop2ConfirmInfoLines({ miniMapIdx: 0, mapTitleIdx: 2, teamIdx: 0, playTimeMs: 1000 }, CONTENT, { policy })[0];
    // ROP2-B20 cash Y correction (S07-30/S23-13): reference drawn rows
    // 312..328 vs native zones 311..328; live 320x480 shifts the centre
    // by (+40,+40) (CX 120->160, CY 200->240). Isolated probe policies so
    // cash telemetry can be asserted per screen.
    const cashTable = {};
    const cashEventsByScreen = {};
    for (const screen of ['confirmA', 'confirmB', 'offline', 'detail']) {
      const cashProbe = makeTracked(mode);
      for (const [zone, x] of [['yes', 60], ['no', 150]]) {
        for (const y of [310, 311, 312, 328, 329]) {
          cashTable[`ref:${screen}:${zone}:${y}`] = cashOfflineZoneAt(x, y, { policy: cashProbe.policy, screen });
        }
      }
      cashEventsByScreen[screen] = cashProbe.events;
      events.push(...cashProbe.events);
    }
    const liveCashTable = {};
    const liveCashEventsByScreen = {};
    for (const screen of ['confirmA', 'confirmB', 'offline', 'detail']) {
      const cashProbe = makeTracked(mode);
      for (const [zone, x] of [['yes', 100], ['no', 180]]) {
        for (const y of [350, 351, 352, 368, 369]) {
          liveCashTable[`live:${screen}:${zone}:${y}`] = cashOfflineZoneAt(x, y, { lcdW: 320, lcdH: 480, policy: cashProbe.policy, screen });
        }
      }
      liveCashEventsByScreen[screen] = cashProbe.events;
      events.push(...cashProbe.events);
    }
    const helpHit = titleHelpPageAt(50, 290, { policy });
    const helpH = rop2HelpBodyHeight(policy);

    res[mode] = {
      events,
      footerTexts,
      k3,
      k9,
      kwTabKept,
      cancelCorner,
      mapSprites,
      tbPageLen: tb.pageLen,
      lw,
      mode2Y: mode2Plan.y,
      phantom,
      pressAlpha,
      roomLine,
      cashTable,
      cashEventsByScreen,
      liveCashTable,
      liveCashEventsByScreen,
      helpHit,
      helpH,
    };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.equal(res['strict-original'].footerTexts, 1);
  assert.equal(res['strict-original'].k3, 'tab-key');
  assert.equal(res['strict-original'].k9, 'consume');
  assert.equal(res['strict-original'].kwTabKept, 0);
  assert.notEqual(res['strict-original'].cancelCorner, 'cancel');
  assert.deepEqual(res['strict-original'].mapSprites, ['MAP_0', 'MAP_0', 'MAP_0']);
  assert.equal(res['strict-original'].tbPageLen, 12);
  assert.equal(res['strict-original'].phantom, 4);
  assert.equal(res['strict-original'].pressAlpha, 255);
  assert.equal(res['strict-original'].roomLine, '1층 파이프의 방');
  assert.equal(res['strict-original'].helpHit, -1);
  assert.equal(res['strict-original'].helpH, 62);

  assert.ok(res.patched.footerTexts >= 2);
  assert.equal(res.patched.k3, 'consume');
  assert.equal(res.patched.k9, 'short-close');
  assert.equal(res.patched.kwTabKept, 1);
  assert.equal(res.patched.cancelCorner, 'cancel');
  assert.deepEqual(res.patched.mapSprites, [null, 'MAP_3', 'MAP_3']);
  assert.ok(res.patched.tbPageLen > 12);
  assert.notEqual(res.patched.lw, res['strict-original'].lw);
  assert.equal(res.patched.phantom, -1);
  assert.notEqual(res.patched.pressAlpha, 255);
  assert.equal(res.patched.roomLine, '1층 파이프의 방2');
  assert.equal(res.patched.helpHit, 'body');
  assert.equal(res.patched.helpH, 90);

  // Cash-offline Y table (S07-30/S23-13): strict keeps native 311..328 on
  // every screen; patched confirm/offline cover exactly the drawn
  // 312..328 (positive hits at 312/328, no invisible hit at 329); patched
  // detail keeps native 311..328 unshifted.
  for (const screen of ['confirmA', 'confirmB', 'offline']) {
    for (const zone of ['yes', 'no']) {
      assert.equal(res['strict-original'].cashTable[`ref:${screen}:${zone}:310`], -1);
      assert.equal(res['strict-original'].cashTable[`ref:${screen}:${zone}:311`], zone);
      assert.equal(res['strict-original'].cashTable[`ref:${screen}:${zone}:312`], zone);
      assert.equal(res['strict-original'].cashTable[`ref:${screen}:${zone}:328`], zone);
      assert.equal(res['strict-original'].cashTable[`ref:${screen}:${zone}:329`], -1);
      assert.equal(res.patched.cashTable[`ref:${screen}:${zone}:310`], -1);
      assert.equal(res.patched.cashTable[`ref:${screen}:${zone}:311`], -1);
      assert.equal(res.patched.cashTable[`ref:${screen}:${zone}:312`], zone);
      assert.equal(res.patched.cashTable[`ref:${screen}:${zone}:328`], zone);
      assert.equal(res.patched.cashTable[`ref:${screen}:${zone}:329`], -1);
      assert.equal(res['strict-original'].liveCashTable[`live:${screen}:${zone}:351`], zone);
      assert.equal(res.patched.liveCashTable[`live:${screen}:${zone}:350`], -1);
      assert.equal(res.patched.liveCashTable[`live:${screen}:${zone}:351`], -1);
      assert.equal(res.patched.liveCashTable[`live:${screen}:${zone}:352`], zone);
      assert.equal(res.patched.liveCashTable[`live:${screen}:${zone}:368`], zone);
      assert.equal(res.patched.liveCashTable[`live:${screen}:${zone}:369`], -1);
    }
  }
  for (const mode of ['strict-original', 'patched']) {
    for (const zone of ['yes', 'no']) {
      assert.equal(res[mode].cashTable[`ref:detail:${zone}:310`], -1);
      assert.equal(res[mode].cashTable[`ref:detail:${zone}:311`], zone);
      assert.equal(res[mode].cashTable[`ref:detail:${zone}:312`], zone);
      assert.equal(res[mode].cashTable[`ref:detail:${zone}:328`], zone);
      assert.equal(res[mode].cashTable[`ref:detail:${zone}:329`], -1);
      assert.equal(res[mode].liveCashTable[`live:detail:${zone}:351`], zone);
      assert.equal(res[mode].liveCashTable[`live:detail:${zone}:352`], zone);
      assert.equal(res[mode].liveCashTable[`live:detail:${zone}:369`], -1);
    }
  }
  // Telemetry: the Y correction fires only where patched differs from
  // native (confirm/offline at the top edge) — never for detail or strict.
  for (const screen of ['confirmA', 'confirmB', 'offline']) {
    assertFired(res.patched.cashEventsByScreen[screen], 'ROP2-B20', 'NetMenu_checkTouchPoint:cash-offline-y312');
    assertFired(res.patched.liveCashEventsByScreen[screen], 'ROP2-B20', 'NetMenu_checkTouchPoint:cash-offline-y312');
    assert.equal(res['strict-original'].cashEventsByScreen[screen].length, 0);
    assert.equal(res['strict-original'].liveCashEventsByScreen[screen].length, 0);
  }
  assert.ok(!res.patched.cashEventsByScreen.detail.some((e) => e.site === 'NetMenu_checkTouchPoint:cash-offline-y312'));
  assert.ok(!res.patched.liveCashEventsByScreen.detail.some((e) => e.site === 'NetMenu_checkTouchPoint:cash-offline-y312'));

  for (const site of [
    'Collection_KeywordMenu_drawBg:bypass-zero-access-byte', 'GameMenu:quick-block-tab-keys',
    'KeywordMenu_KeyPressed:short-menu-9-grid-close', 'KeywordMenu_Render:preserve-tab-focus',
    'KeywordMenu_checkTouchPoint:cancel-corner-zone', 'MiniMap:remap-mistagged-b7',
    'EventMgr_setTextBox:fresh-page-len', 'HF_GetLineWidth:start-offset-bounds',
    'StartMenu_checkTouchPoint:ignore-phantom-rows', 'Title_Render:apply-prompt-fade-alpha',
    'NewGame_Render:full-room-title-len', 'NetMenu_checkTouchPoint:cash-offline-y312',
    'HelpMenu_setText:body-hit-height-90',
  ]) {
    assertFired(res.patched.events, 'ROP2-B20', site);
  }
});

/* =========================================================================
 * ROP2-B21: Explicit #ffffff Font Pen Init
 * ========================================================================= */

test('ROP2-B21: explicit #ffffff pen init in NetMenu, ResReQ state 1 & CharDscMenu title', () => {
  const res = {};
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const netPlan = describeRoP2NetManageDraw({ netState: 4, bodyText: '테스트', labels: [], fontColor: '#4c4c4c', policy });
    const netColor = netPlan.draws.find((d) => d.kind === 'text')?.color;

    const menu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => CONTENT, policy });
    menu.open(4);
    menu.beginRender({ scheduled: true }, { policy });
    for (let i = 0; i < 7; i += 1) menu.key('down');
    menu.key('OK');
    const netInMenu = describeRoP2MenuDraw(menu.snapshot(), { inventory: [] }, CONTENT, { policy });
    const netMenuColor = netInMenu.draws.find((d) => d.kind === 'opt-label')?.color;

    const resReq = describeRoP2ResReqDraw({ resState: 1, isRestart: 1, bodyText: '저장했습니다.', labels: ['OK'], frame: 0, penColor: '#4c4c4c', policy });
    const resReqColor = resReq.draws.find((d) => d.kind === 'text')?.color;

    const charDsc = describeRoP2CollectionDraw({
      view: 'detail',
      dscKind: 'profile', sel: 0, page: 0, pages: 1, heading: '인물',
      detail: { number: 1, title: '한도형', subject: '주인공', body: '설명', sw: 2 },
      pen: '#4c4c4c', policy,
    });
    const charTitleColor = charDsc.draws.find((d) => d.kind === 'num-title')?.color;

    res[mode] = { events, netColor, netMenuColor, resReqColor, charTitleColor };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.equal(res['strict-original'].netColor, '#4c4c4c');
  assert.equal(res['strict-original'].netMenuColor, '#4c4c4c');
  assert.equal(res['strict-original'].resReqColor, '#4c4c4c');
  assert.equal(res['strict-original'].charTitleColor, '#4c4c4c');

  assert.equal(res.patched.netColor, '#ffffff');
  assert.equal(res.patched.netMenuColor, '#ffffff');
  assert.equal(res.patched.resReqColor, '#ffffff');
  assert.equal(res.patched.charTitleColor, '#ffffff');

  assertFired(res.patched.events, 'ROP2-B21', 'NetMenu_draw:explicit-white-body-pen');
  assertFired(res.patched.events, 'ROP2-B21', 'ResReQ_Render:explicit-white-body-pen');
  assertFired(res.patched.events, 'ROP2-B21', 'CharDscMenu_drawText:explicit-white-title-pen');
});

/* =========================================================================
 * ROP2-B22: EvtSpr Reuse, Tone Ramp/Skip, Sky/GameOver/Credits, Circle, Effect & Talk
 * ========================================================================= */

test('ROP2-B22: Studio sid 141/4 op13 reuse, state-18/op59/op62 tone, Sky/GameOver/Credits, op50, op33, op18 & talk (S03-R7-01, S04-R7-01, S17-R7-01)', () => {
  const res = {};
  const minSpr = makeMinimalSpriteBytes(2);
  const scenario = fs.existsSync(MAPS_PATH) ? loadRoP2Scenario(JSON.parse(fs.readFileSync(MAPS_PATH, 'utf8'))) : null;

  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const s = makeBareSession(policy);
    s.evtSprResolver = { loadable: () => true, maxFrame: () => 2 };
    s.loadEvtSpr(10, 0, 2, 4);
    s.loadEvtSpr(11, 0, 2, 4);
    s.loadEvtSpr(12, 0, 0, 4);
    s.loadEvtSpr(13, 0, 0, 4);
    const slotIds = s.evtSpr.map((slot) => slot?.id ?? null);
    if (scenario?.byScene?.has(141)) {
      const studioChunks = scenario.byScene.get(141).functions.chunks;
      assert.ok(studioChunks.some((ch) => decodeRoP2FunctionBytes(hexToBytes(ch.hex), { mapId: 141, chunkId: ch.id }).some((f) => f.opcode === 13)));
    }
    s.enterMap(0);
    const afterEnterLoaded = s.evtSpr.some((slot) => slot?.loaded === true);

    const toneS = makeBareSession(policy);
    const runOp = (sess, op, operands) => {
      const ins = { opcode: op, operands: Uint8Array.from(operands), offset: 0 };
      sess.wait = null;
      const r = sess.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
      if (r === 0) {
        for (let i = 0; i < 40 && sess.wait !== null; i += 1) sess.tick();
      }
    };
    runOp(toneS, 62, [1, 68, 87, 96, 0, 100, 11, 1]);
    const toneAlpha = toneS.camFx.tone.alpha;

    const skipToneS = makeBareSession(policy);
    skipToneS.skipping = true;
    runOp(skipToneS, 59, [1, 0x11, 0x22, 0x33, 0, 80, 0, 1]);
    runOp(skipToneS, 62, [1, 0xaa, 0xbb, 0xcc, 0, 90, 0, 1]);
    const ptTarget = skipToneS.ptone.target;
    const fxTarget = skipToneS.camFx.tone.target;

    const skyHold = rop2SkyHoldByte(370, 400, { policy });
    const goPlan = rop2GameOverPlanAt(0, 56 * 50, { gameTickMs: 50, policy });
    const goFadeAlpha = goPlan.draws.find((d) => d.kind === 'fade')?.alphaPct;
    const creditsPlan = describeRoP2CreditsDraw(createRoP2CreditsState({ text: 'A;B', lineCount: 2 }), { policy });
    const topAndBot = creditsPlan.draws.filter((d) => d.kind === 'band');
    const creditsBotAlphas = [topAndBot[1].alphaPct, topAndBot[3].alphaPct, topAndBot[5].alphaPct, topAndBot[7].alphaPct];

    const circS = makeBareSession(policy);
    const circIns = { opcode: 50, operands: Uint8Array.from([1, 5]), offset: 0 };
    circS.execute({ id: 0, pc: 0, instructions: [circIns] }, circIns);
    const circCount = circS.camFx.count;

    const motStates = new Map();
    const room = {
      spriteResources: [0, 1, 2, 3, 4, 5],
      sprites: [{ resourceId: 0, kind: 3, x: 0, y: 0, action: 0, dir: 0 }, { resourceId: 5, kind: 3, x: 0, y: 0, action: 0, dir: 0 }],
    };
    motStates.set('res3:5', { cell: 1, hold: 1 });
    motStates.set('sp:1:5', { ...createLoadedMotionState(), drawnCell: 0 });
    planRoomSprites(room, {
      parseDefinition: () => minSpr,
      containerChildren: () => [{ width: 8, height: 8 }],
      motionStates: motStates,
      objectMotion: (kind, idx) => (kind === 3 && idx === 1 ? { action: 0, hold: 0, gen: 9 } : null),
      policy,
    });
    const res5CellAfter = motStates.get('res3:5').cell;
    planRoomSprites(room, {
      parseDefinition: () => minSpr,
      containerChildren: () => [{ width: 8, height: 8 }],
      motionStates: motStates,
      effect: { blend: 1, alpha255: 128 },
      effectRedraw: true,
      policy,
    });

    const talkEff = planEffectSlots([{ id: 0, mot: 0, mode: 1, pos: 4, frame: 0, loaded: true, drawnFrame: 0 }], {
      definition: () => ({ header: { actionCount: 1 }, actions: [{ empty: false, dirCount: 1, dirs: [{ cells: [{ parts: [] }] }] }] }),
      childMeta: () => [{ width: 8, height: 8 }],
      lcdW: 240,
      lcdH: 400,
      maxFrame: () => 0,
      passIndex: 1,
      policy,
    });

    res[mode] = {
      events,
      slotIds,
      afterEnterLoaded,
      toneAlpha,
      ptTarget,
      fxTarget,
      skyHold,
      goFadeAlpha,
      creditsBotAlphas,
      circCount,
      res5CellAfter,
      talkSlotCount: talkEff.length,
    };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.deepEqual(res['strict-original'].slotIds, [10, 11]);
  assert.equal(res['strict-original'].afterEnterLoaded, true);
  assert.equal(res['strict-original'].toneAlpha, 200);
  assert.equal(res['strict-original'].ptTarget, 0);
  assert.equal(res['strict-original'].fxTarget, 0);
  assert.equal(res['strict-original'].skyHold, 0xe2);
  assert.equal(res['strict-original'].goFadeAlpha, 90);
  assert.deepEqual(res['strict-original'].creditsBotAlphas, [50, 60, 70, 80]);
  assert.equal(res['strict-original'].circCount, 10);
  assert.equal(res['strict-original'].res5CellAfter, 1);
  assert.equal(res['strict-original'].talkSlotCount, 2);

  assert.deepEqual(res.patched.slotIds, [12, 13]);
  assert.equal(res.patched.afterEnterLoaded, false);
  assert.equal(res.patched.toneAlpha, 100);
  assert.equal(res.patched.ptTarget, 80);
  assert.equal(res.patched.fxTarget, 90);
  assert.equal(res.patched.skyHold, 50);
  assert.equal(res.patched.goFadeAlpha, 100);
  assert.deepEqual(res.patched.creditsBotAlphas, [70, 80, 90, 100]);
  assert.equal(res.patched.circCount, 20);
  assert.equal(res.patched.res5CellAfter, 0);
  assert.equal(res.patched.talkSlotCount, 0);

  for (const site of [
    'EventMgr_loadEvtSpr:reuse-slot-when-full', 'EventMgr_initValue:free-evtspr-before-zero',
    'Map_procCamera:tone-terminal-early-return', 'EventMgr_setPTone:skip-store-color-target',
    'Map_setToneAlpha:skip-store-color-target', 'EventMgr_loadSkyImg:hold-duration',
    'GameFrame_drawGameOver:full-fade-alpha', 'EventMgr_drawStaff:mirror-bottom-band-alphas',
    'Map_setCircleOnOff:full-close-count', 'Objects_setMotion:kind3-resource-slot',
    'EventMgr_Render:suppress-talk-plan-effect-slots',
  ]) {
    assertFired(res.patched.events, 'ROP2-B22', site);
  }
});

/* =========================================================================
 * ROP2-B23: Minigame Short-Tap, Intro, Timing, Ana, Balance & Puzzle
 * ========================================================================= */

test('ROP2-B23: short-tap retention, intro non-gate clear, Timing key ignore, Ana spin/row, Balance & Puzzle (S13-R7-01..04, S14-01)', () => {
  const res = {};
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const latch = createRoP2KeyLatch({ policy });
    rop2MiniGameKeyPressed(latch, 0x35);
    rop2MiniGameKeyReleased(latch);
    const retainedCode = latch.code;

    const clears = miniKeyProcClearsLatch(createMiniGame(2, { nowMs: 0, policy }), 0x39, { policy });

    let tSt = stepMiniGame(createMiniGame(4, { nowMs: 0, rng: (lo, hi) => hi, policy }), KEY.OK).state;
    tSt = stepMiniGame(tSt, KEY.OK, { policy }).state;
    const timingHp = tSt.hp;

    let anaSt = stepMiniGame(createMiniGame(1, { answer: [5, 5, 5, 5], rng: (lo) => lo, policy }), KEY.OK).state;
    anaSt = stepMiniGame(anaSt, KEY.RIGHT, { policy }).state;
    const switched = stepMiniGame(anaSt, KEY.DOWN, { policy }).state;
    let anaBoundarySt = stepMiniGame(createMiniGame(1, { answer: [1, 2, 3, 4], rng: (lo) => lo, policy }), KEY.OK).state;
    anaBoundarySt = applyPointer(anaBoundarySt, 10, 193, null, { policy }).state;
    const rowBoundary = applyPointer(anaBoundarySt, 10, 193, null, { policy });

    let spinDrawSt = stepMiniGame(createMiniGame(1, { answer: [5, 5, 5, 5], rng: (lo) => lo, policy }), KEY.OK).state;
    spinDrawSt = stepMiniGame(spinDrawSt, KEY.RIGHT, { policy }).state;
    for (let f = 0; f < 3; f += 1) spinDrawSt = stepMiniGame(spinDrawSt, { nowMs: f * 50, frames: 1 }).state;
    spinDrawSt = stepMiniGame(spinDrawSt, { nowMs: 150, frames: 1 }).state;
    const frame3Sprite = spinDrawSt.frameOps.find((op) => op.op === 'sprite')?.cell ?? null;

    let bal = stepMiniGame(createMiniGame(6, { rng: () => 10, policy }), KEY.OK).state;
    while (bal.pos < 50) bal = stepMiniGame(bal, { nowMs: 1, frames: 1 }).state;
    const afterBounce = stepMiniGame(bal, { nowMs: 1, frames: 1 }).state;

    const puzCursors = cursorOps(0, 0, policy);
    const innerTopDy = puzCursors[4].y;
    const puzSt = stepMiniGame(createMiniGame(7, { nowMs: 0, policy }), KEY.OK).state;
    const puzBoundary = applyPointer(puzSt, 86, 117, null, { policy });

    res[mode] = {
      events,
      retainedCode,
      clears,
      timingHp,
      switchedMode: switched.mode,
      anaBoundaryCursor: rowBoundary.state.cursor,
      frame3Sprite,
      afterBouncePos: afterBounce.pos,
      innerTopDy,
      puzTile: puzBoundary.state.cursor,
    };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.equal(res['strict-original'].retainedCode, -9999);
  assert.equal(res['strict-original'].clears, false);
  assert.equal(res['strict-original'].timingHp, 8);
  assert.equal(res['strict-original'].switchedMode, 1);
  assert.equal(res['strict-original'].anaBoundaryCursor, 0);
  assert.equal(res['strict-original'].frame3Sprite, null);
  assert.equal(res['strict-original'].afterBouncePos, 51);
  assert.equal(res['strict-original'].innerTopDy, 0);
  assert.equal(res['strict-original'].puzTile, 0);

  assert.equal(res.patched.retainedCode, 0x35);
  assert.equal(res.patched.clears, true);
  assert.equal(res.patched.timingHp, 10);
  assert.equal(res.patched.switchedMode, -1);
  assert.equal(res.patched.anaBoundaryCursor, 1);
  assert.equal(res.patched.frame3Sprite, 3);
  assert.equal(res.patched.afterBouncePos, 49);
  assert.equal(res.patched.innerTopDy, 1);
  assert.equal(res.patched.puzTile, 1);

  for (const site of [
    'MiniGame_KeyReleased:retain-unconsumed-tap', 'MiniGame_KeyProc:clear-intro-non-gate-latch',
    'MiniGame_Timing_pressKey:ignore-unmapped-key', 'MiniGame_KeyProc:ana-row-switch-settles-spin',
    'MiniGame_checkTouchPoint:ana-non-overlapping-row',
    'MiniGame_Ana_Render:draw-spin-last-cell', 'MiniGame_Balance_drawTimer:sub-negative-mode-step',
    'Puzzle_drawCursor:inner-top-dy1', 'MiniGame_checkTouchPoint:puzzle-exclusive-tile-bounds',
  ]) {
    assertFired(res.patched.events, 'ROP2-B23', site);
  }
});

/* =========================================================================
 * ROP2-B24: Overdue Readout & Negative Clock / Save Clamps
 * ========================================================================= */

test('ROP2-B24: roP2TimerReadout overdue clamp >=0 and clock delta / save negative clamps', () => {
  const res = {};
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const readout = roP2TimerReadout(-5000, { policy });
    const selTimer = rop2SelectTimerValue(15, -2000, { policy });

    const s = makeBareSession(policy);
    s.game.playTimeMs = 1000;
    s.accruePlayTime(-400);
    s.game.timer2 = { loaded: true, limitMs: 10000, elapsedMs: 1000, paused: false, tickAlarmMinutes: -1, tickAlarmEventId: -1 };
    s.accrueChapterTime(-400);
    s.wait = 'select';
    s.select = { timerTotalSec: 15, timerElapsedMs: 1000, timerPaused: false, closePhase: 0 };
    s.advanceSelectClock(-400);

    const savedNeg = decodeRunSave(encodeRunSave({ mapId: 0, playTimeMs: -500, rankTimeMs: -500 }, { policy }), { policy });

    res[mode] = {
      events,
      readoutMin: readout.minutes,
      readoutSec: readout.seconds,
      selSecs: selTimer.displaySeconds,
      playMs: s.game.playTimeMs,
      chapMs: s.game.timer2.elapsedMs,
      selMs: s.select.timerElapsedMs,
      savedPlay: savedNeg.playTimeMs,
    };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.equal(res['strict-original'].readoutSec, -5);
  assert.equal(res['strict-original'].selSecs, 17);
  assert.equal(res['strict-original'].playMs, 600);
  assert.equal(res['strict-original'].chapMs, 600);
  assert.equal(res['strict-original'].selMs, 600);
  assert.equal(res['strict-original'].savedPlay, -500);

  assert.equal(res.patched.readoutMin, 0);
  assert.equal(res.patched.readoutSec, 0);
  assert.equal(res.patched.selSecs, 15);
  assert.equal(res.patched.playMs, 1000);
  assert.equal(res.patched.chapMs, 1000);
  assert.equal(res.patched.selMs, 1000);
  assert.equal(res.patched.savedPlay, 0);

  for (const site of [
    'GameFrame_drawTimer:clamp-negative-remain', 'EventMgr_drawSTimer:clamp-negative-elapsed',
    'GameFrame_PlaytimePause:clamp-negative-delta', 'GameFrame_TimerPause:clamp-negative-chapter-delta',
    'advanceSelectClock:clamp-negative-delta', 'GameData_SaveGame:clamp-non-negative-clock',
  ]) {
    assertFired(res.patched.events, 'ROP2-B24', site);
  }
});

/* =========================================================================
 * ROP2-B25: Silent-Room Audio Suppression & Options Tab-Away Restoration
 * ========================================================================= */

test('ROP2-B25: silent-room gameFrame/options clear silence and options tab-away BGM restore + SFX release (S16-R7-01, S16-R7-02)', () => {
  const res = {};
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);
    const mappedSilent = advanceAudio(initialAudioState(), { type: 'map', music: SCENE_MUSIC_SILENT }, { policy }).state;
    const silentBase = { ...mappedSilent, loadedBgmIdx: 2, bgmClipLoaded: true, bgmPlaybackArmed: true, gameFrameFirstDrawPending: true };
    const gf = advanceAudio(silentBase, { type: 'gameFrameProcess' }, { policy });

    const optSilentOpen = advanceAudio(
      { ...initialAudioState(), loadedBgmIdx: 3, bgmClipLoaded: true, requestedBgmIdx: -1 },
      { type: 'menu', menu: 'options', phase: 'open' },
      { policy },
    ).state;
    const optSilentClear = advanceAudio(optSilentOpen, { type: 'menu', menu: 'options', phase: 'clear' }, { policy });

    const optLoudOpen = advanceAudio(
      { ...initialAudioState(), loadedBgmIdx: 4, bgmClipLoaded: true, requestedBgmIdx: 4 },
      { type: 'menu', menu: 'options', phase: 'open' },
      { policy },
    ).state;
    const tabAway = advanceAudio(optLoudOpen, { type: 'menu', menu: 'options', phase: 'tab-away', destination: 0 }, { policy });

    let releasedSnd = 0;
    const m = createRoP2NativeMenu({
      getSnapshot: () => ({ inventory: [] }),
      getContent: () => CONTENT,
      releaseMenuSnd: () => { releasedSnd += 1; },
      policy,
    });
    m.open(4);
    m.touch(41, 5);

    res[mode] = {
      events,
      gfPlays: gf.intents.filter((i) => i.play === 'bgm').length,
      clearPlays: optSilentClear.intents.filter((i) => i.play === 'bgm').length,
      tabPlays: tabAway.intents.filter((i) => i.play === 'bgm').length,
      releasedSnd,
    };
  }

  assert.equal(res['strict-original'].events.length, 0);
  assert.equal(res['strict-original'].gfPlays, 1);
  assert.equal(res['strict-original'].clearPlays, 1);
  assert.equal(res['strict-original'].tabPlays, 0);
  assert.equal(res['strict-original'].releasedSnd, 0);

  assert.equal(res.patched.gfPlays, 0);
  assert.equal(res.patched.clearPlays, 0);
  assert.equal(res.patched.tabPlays, 1);
  assert.equal(res.patched.releasedSnd, 1);

  for (const site of [
    'GameFrame_Process:skip-first-draw-silent-bgm', 'OptMenu_KeyPressed:keep-silent-room-on-clear',
    'OptMenu_tabAway:restore-or-silence-bgm', 'OptMenu_checkTouchPoint:release-menu-snd',
  ]) {
    assertFired(res.patched.events, 'ROP2-B25', site);
  }
});

test('ROP2-B17..ROP2-B25 catalog completeness in ROP2_APPROVED_PATCHES', () => {
  for (let i = 17; i <= 25; i += 1) {
    const id = `ROP2-B${i}`;
    assert.ok(ROP2_APPROVED_PATCHES[id], `${id} present in ROP2_APPROVED_PATCHES`);
  }
});

/* =========================================================================
 * ROP2-B03: Real PatchPolicy gating of the dirty Options snapshot
 * ========================================================================= */

test('ROP2-B03: patched keeps the dirty snapshot; strict-original re-synchs it (patchFired = 0)', async () => {
  const res = {};
  for (const mode of ['strict-original', 'patched']) {
    const { policy, events } = makeTracked(mode);

    // In-game menu model: OptMenu row 7 -> NetMenu state 4 -> CLR.
    const menu = createRoP2NativeMenu({ getContent: () => CONTENT, policy });
    menu.open(4);
    for (let i = 0; i < 7; i += 1) menu.key('down');
    assert.equal(menu.snapshot().sel, 7);
    menu.key('OK');
    assert.equal(menu.snapshot().netmanage.netState, 4);
    const clr = menu.key('CLR');
    assert.equal(menu.snapshot().netmanage, null);

    // Host side: the opt leaf holds a dirty edit (sound ON -> OFF).
    const dirty = cycleOption(synchOptions(createRoP2Options()), 0, 'right').state;
    const c = {
      state: createRop2HostState({ patchPolicy: policy }),
      patchPolicy: policy,
      canvas: { dataset: {} },
    };
    c.state.menu.optLeaf = { state: dirty };
    await executeRoP2MenuIntent(c, clr.intent);

    res[mode] = {
      intent: clr.intent,
      totalEvents: events.length,
      b03Sites: events.filter((e) => e.id === 'ROP2-B03').map((e) => e.site),
      changed: ifChangeThenSave(c.state.menu.optLeaf.state).changed,
      row0: c.state.menu.optLeaf.state.values[0],
    };
  }

  assert.deepEqual(res['strict-original'].intent, { type: 'netmanage-options' });
  assert.equal(res['strict-original'].totalEvents, 0, 'strict-original fires no patch telemetry');
  assert.equal(res['strict-original'].changed, false, 'OptMenu_synch @0x45a38 drops the later save');
  assert.equal(res['strict-original'].row0, 0, 'live RAM value is kept; only the before-snapshot re-synchs');

  assert.equal(res.patched.changed, true, 'patched keeps the dirty snapshot for the Options close');
  assert.equal(res.patched.row0, 0);
  for (const site of ['netmanage.keepDirtySnapshot', 'host.menus.keepOptionsSnapshot']) {
    assert.ok(res.patched.b03Sites.includes(site), `patched fires ROP2-B03 at ${site}`);
  }
});

/* =========================================================================
 * P2-G04: live rop2OptionsApplied mirror sync
 * ========================================================================= */

test('P2-G04: live option cycles sync canvas.dataset.rop2OptionsApplied', () => {
  const c = {
    canvas: { dataset: { rop2OptionsApplied: '1,1,1,4,0,1,0' } },
    state: createRop2HostState({ patchPolicy: null }),
    patchPolicy: null,
    rop2: {
      session: {
        setRoP2Options: () => {},
        getRoP2Options: () => [1, 1, 1, 4, 0, 1, 0, 0],
      },
    },
  };
  c.state.session.host = {
    audio: { setBgmEnabled: () => {}, setSfxEnabled: () => {}, handle: () => {} },
  };
  const host = createRop2OptionsHost(c);

  // Title overlay live cycle: row 1 (배경음) ON -> OFF.
  c.state.menu.optOverlay = { state: synchOptions(createRoP2Options()) };
  host.cycleRoP2TitleOption(1, 'right');
  assert.equal(c.canvas.dataset.rop2OptionsApplied, '1,0,1,4,0,1,0', 'title live cycle mirrors the applied values');

  // In-game opt leaf live cycle: row 3 (속도) 4 -> 0.
  c.state.menu.optLeaf = { state: synchOptions(createRoP2Options([1, 0, 1, 4, 0, 1, 0, 0])) };
  host.cycleRoP2MenuOption(3, 'right');
  assert.equal(c.canvas.dataset.rop2OptionsApplied, '1,0,1,0,0,1,0', 'in-game live cycle mirrors the applied values');
});
