// Wave 3.5 Fixup shard w35f-8: real PatchPolicy divergence for every module group.
// Pure Node (`node:test` + `node:assert/strict`); no browser or Playwright paths.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { deflateSync } from 'node:zlib';

import { NativeDirectionKeyState } from '../../../src/packs/rop1/domain/native-direction-key.js';
import { rectsOverlapInclusive } from '../../../src/packs/rop1/domain/cursor-geometry.js';
import { NativeCursorInput, disassembleItem, findRecipe, hitTest } from '../../../src/packs/rop1/application/player-actions.js';
import { sortRank } from '../../../src/platform/classic/profile.js';
import { popupTextFor, slateLimitsFallback } from '../../../src/packs/rop1/domain/minigames/constants.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { lockHitFromPoint } from '../../../src/packs/rop1/domain/minigames/lock.js';
import { puzzleHitFromPoint } from '../../../src/packs/rop1/domain/minigames/puzzle.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { slateHitFromPoint } from '../../../src/packs/rop1/domain/minigames/slate.js';
import { steamHitFromPoint } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { wallHitFromPoint } from '../../../src/packs/rop1/domain/minigames/wall.js';
import { createPatchPolicy } from '../../../src/platform/contracts/patch-policy.js';
import { buildNativeChoicePlan } from '../../../src/packs/rop1/presentation/render/native-choice.js';
import { characterDetailPlan, keywordMenuPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { timerDigitDraws } from '../../../src/platform/classic/native-hud.js';
import { paintNativeMask } from '../../helpers/legacy-native-mask.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../../../src/platform/classic/rop1-display.js';
import { applyPngColorkey, restorePackedOpaqueBlack } from '../../../src/resources/assets.js';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadLinkedText } from '../../../src/resources/linked-text.js';
import { recordHappyEndClear } from '../../../src/storage/profile.js';
import { pointInRowInclusive } from '../../../src/packs/rop1/presentation/ui/native-choice.js';
import { createNativeCredits } from '../../../src/packs/rop1/presentation/ui/native-credits.js';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { createNativeMenu } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { createNativeNetworkMenu } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { describeControls, endingIdAtPoint } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { mountInventory } from '../../../src/packs/rop1/presentation/ui/panels.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const CATALOG_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/rewrite/rop1-b-catalog.json'), 'utf8'));
const GAME_CATALOGS = loadCatalogs(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/catalogs.json'), 'utf8')));
const LINKED_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/linked-text.json'), 'utf8'));
const LINKED = loadLinkedText(LINKED_JSON);
const LONG_END_LINKED = {
  format: 'roomofprey-linked-text-v1',
  schemaVersion: 1,
  banks: {
    credits: {
      entries: [
        { id: 0, text: LINKED_JSON.banks.credits.entries[0].text },
        { id: 1, text: `THE END${'A'.repeat(80)}` },
      ],
    },
  },
};

function makePolicies() {
  const patchedEvents = [];
  const strictEvents = [];
  return {
    patched: createPatchPolicy({ mode: 'patched', onPatchFired: (event) => patchedEvents.push(event) }),
    strict: createPatchPolicy({ mode: 'strict-original', onPatchFired: (event) => strictEvents.push(event) }),
    patchedEvents,
    strictEvents,
  };
}

function assertOnlyPatched(pair, expectedIds) {
  assert.deepEqual(pair.strictEvents.map((event) => event.id), [], 'strict-original fires 0 patchFired events');
  const patchedIds = pair.patchedEvents.map((event) => event.id);
  for (const id of expectedIds) {
    assert.ok(patchedIds.includes(id), `patched mode fires ${id} (saw ${patchedIds.join(', ') || 'none'})`);
  }
  for (const event of pair.patchedEvents) assert.match(event.id, /^ROP1-B\d+$/, 'canonical ROP1-B<digits> telemetry id');
}

function walkJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJsFiles(abs, out);
    else if (entry.name.endsWith('.js')) out.push(abs);
  }
  return out;
}

function rop1IdsInSource() {
  const ids = new Set();
  for (const file of walkJsFiles(path.join(ROOT, 'src'))) {
    for (const match of fs.readFileSync(file, 'utf8').matchAll(/ROP1-B[0-9A-Za-z_-]+/g)) ids.add(match[0]);
  }
  return ids;
}

function quotedIn(text, id) {
  return text.includes(`'${id}'`) || text.includes(`"${id}"`) || text.includes(`\`${id}\``);
}

function checkCatalogIntegrity() {
  const catalogIds = new Set(CATALOG_JSON.entries.map((entry) => entry.id));
  const sourceIds = rop1IdsInSource();
  assert.equal(catalogIds.size, 403, 'catalog lists 403 ROP1-B IDs');
  assert.equal(sourceIds.size, 403, 'src contains 403 distinct ROP1-B literals');
  assert.deepEqual([...catalogIds].filter((id) => !sourceIds.has(id)).sort(), [], '0 catalog IDs missing from src');
  assert.deepEqual([...sourceIds].filter((id) => !catalogIds.has(id)).sort(), [], '0 extra ROP1-B literals in src');
  const canonical = CATALOG_JSON.entries.filter((entry) => (
    entry.category === 'ungated_non_app_js' && /^ROP1-B\d+$/.test(entry.id)
  ));
  assert.equal(canonical.length, 87, '87 canonical ungated_non_app_js entries');
  const unquoted = [];
  for (const entry of canonical) {
    const quoted = entry.files.some((file) => (
      quotedIn(fs.readFileSync(path.join(ROOT, file.path), 'utf8'), entry.id)
    ));
    if (!quoted) unquoted.push(entry.id);
  }
  assert.deepEqual(unquoted, [], 'every canonical ungated_non_app_js ID is quoted in its target file set');
}

function checkMinigameConstants(pair) {
  assert.equal(popupTextFor(8, pair.patched), '흩어진 블록을 순서대로 배열하라');
  assert.equal(popupTextFor(8, pair.strict), '흩어진 블럭을 순서대로 배열하라');
  assert.equal(popupTextFor(9, pair.patched), '화면터치:블록이동;확인:완료');
  assert.equal(popupTextFor(9, pair.strict), '화면터치:블럭이동;확인:완료');
  assert.equal(popupTextFor(18, pair.patched), '도어록 해제');
  assert.equal(popupTextFor(18, pair.strict), '도어락 해제');
  assert.equal(popupTextFor(16, pair.patched), '세 자리 숫자로 된 암호를 입력하라');
  assert.equal(popupTextFor(16, pair.strict), '세자리 숫자로 된 암호를 입력하라');
  assert.notDeepEqual(slateLimitsFallback(pair.patched), slateLimitsFallback(pair.strict));
}

function checkWallAndPuzzle(pair) {
  assert.equal(wallHitFromPoint(100, 272, null, pair.patched), 4);
  assert.equal(wallHitFromPoint(100, 272, null, pair.strict), 6);
  assert.equal(wallHitFromPoint(180, 200, null, pair.patched), null);
  assert.equal(wallHitFromPoint(180, 200, null, pair.strict), 4);
  assert.equal(puzzleHitFromPoint(81, 147, pair.patched)?.cell, 0);
  assert.equal(puzzleHitFromPoint(81, 147, pair.strict), null);
  assert.equal(puzzleHitFromPoint(100, 226, pair.patched), null);
  assert.deepEqual(puzzleHitFromPoint(100, 226, pair.strict), { kind: 'cell', cell: 9 });
  assert.deepEqual(puzzleHitFromPoint(159, 160, pair.patched), null);
  assert.deepEqual(puzzleHitFromPoint(159, 160, pair.strict), { kind: 'cell', cell: 2 });
  assert.deepEqual(puzzleHitFromPoint(137, 253, pair.patched), null);
  assert.deepEqual(puzzleHitFromPoint(137, 253, pair.strict), { kind: 'confirm' });
  const b02Policy = createPatchPolicy({
    mode: 'patched',
    overrides: { 'ROP1-B131': false, 'ROP1-B179': false },
    onPatchFired: (event) => pair.patchedEvents.push(event),
  });
  assert.deepEqual(puzzleHitFromPoint(160, 160, b02Policy), { kind: 'cell', cell: 2 });
  assert.deepEqual(puzzleHitFromPoint(160, 160, pair.strict), { kind: 'cell', cell: 3 });
}

function checkSteamLockSlate(pair) {
  assert.equal(steamHitFromPoint(100, 272, null, pair.patched), 4);
  assert.equal(steamHitFromPoint(100, 272, null, pair.strict), 6);
  assert.equal(steamHitFromPoint(180, 200, null, pair.patched), null);
  assert.equal(steamHitFromPoint(180, 200, null, pair.strict), 4);
  assert.equal(lockHitFromPoint(100, 180, 0, pair.patched)?.kind, 'digit');
  assert.equal(lockHitFromPoint(100, 180, 0, pair.strict), null);
  assert.deepEqual(slateHitFromPoint(238, 398, pair.patched), null);
  assert.deepEqual(slateHitFromPoint(238, 398, pair.strict), { kind: 'cancel' });
}

function checkSessionRelease(pair) {
  const patched = new MiniGameSession({ id: 1, patchPolicy: pair.patched });
  patched.dispatch({ type: 'confirm' });
  const before = patched.snapshot().releasedAt;
  patched.dispatch({ type: 'release', atMs: 500 });
  assert.deepEqual(patched.snapshot().releasedAt, before, 'patched release without a live hold leaves cooldown untouched');
  const strict = new MiniGameSession({ id: 1, patchPolicy: pair.strict });
  strict.dispatch({ type: 'confirm' });
  strict.dispatch({ type: 'release', atMs: 500 });
  assert.equal(strict.snapshot().releasedAt[0], 500, 'strict-original stamps the selected cell');
}

function createLockRepeatHost(policy, popup) {
  const session = new MiniGameSession({ id: 4, patchPolicy: policy });
  session.dispatch({ type: 'confirm' });
  session.popup = popup;
  const controller = createMiniGameController(session, {
    patchPolicy: policy, nativeKeyRender: true, autoStart: false, now: () => 4000,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  controller._nativeLockPressedAt = 1000;
  controller._nativeLockReleased = false;
  controller._nativeLockDirection = null;
  return controller;
}

function checkLockRepeats(pair) {
  const popupController = createLockRepeatHost(pair.patched, 2);
  popupController.repeatNativeLockAfterPaint();
  const strictPopup = createLockRepeatHost(pair.strict, 2);
  strictPopup.repeatNativeLockAfterPaint();
  assert.equal(popupController._nativeLockCounter, -1, 'patched freezes the lock repeat counter behind a popup');
  assert.equal(strictPopup._nativeLockCounter, 0, 'strict-original keeps repeating behind a popup');
  const cycleController = createLockRepeatHost(pair.patched, -1);
  cycleController._nativeLockCounter = 99;
  cycleController.repeatNativeLockAfterPaint();
  const strictCycle = createLockRepeatHost(pair.strict, -1);
  strictCycle._nativeLockCounter = 99;
  strictCycle.repeatNativeLockAfterPaint();
  assert.equal(cycleController._nativeLockCounter, 0, 'patched cycles 0..99');
  assert.equal(strictCycle._nativeLockCounter, -1, 'strict-original cycles -1..99');
}

function checkHideGasPause(pair) {
  const hide = (policy) => {
    const session = new MiniGameSession({ id: 1, patchPolicy: policy });
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, {
      patchPolicy: policy, nativeDryerInput: true, nativeAppTimer: true, autoStart: false,
      now: () => 1000, scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    controller.setActive(false, { appNotification: true });
    return controller;
  };
  assert.equal(hide(pair.patched)._nativeAppHideAt, 1000);
  assert.equal(hide(pair.strict)._nativeAppHideAt, 1000);
}

function checkOtherKeyRelease(pair) {
  const release = (policy) => {
    const session = new MiniGameSession({ id: 1, patchPolicy: policy });
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, {
      patchPolicy: policy, nativeDryerInput: true, autoStart: false,
      now: () => 1000, scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    controller.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
    controller.routeKeyUp({ key: 'ArrowDown', code: 'ArrowDown' });
    return controller._pendingNativeKey;
  };
  assert.deepEqual(release(pair.patched), { key: 'ArrowUp', code: 'ArrowUp' });
  assert.equal(release(pair.strict), null);
}

function paintBlind(policy) {
  const fills = [];
  const renderer = Object.create(Renderer.prototype);
  renderer.ctx = { fillStyle: '#000', fillRect: (...args) => fills.push(args) };
  renderer.paintMapEffect({
    kind: 'blind', mode: 1, type: 0, counter: 1, total: 2, showX: 0, showY: 0, showW: 10, showH: 50,
  }, { displayedW: 10, displayedH: 50 }, true, policy);
  return fills;
}

function paintMaskPixel(policy) {
  const data = new Uint8ClampedArray(20 * 20 * 4).fill(200);
  paintNativeMask(
    { canvas: { width: 20, height: 20 }, getImageData: () => ({ data }), putImageData() {} },
    10, 10, 5, { x: 0, y: 0, w: 20, h: 20 }, { closedDisc: true, policy },
  );
  return data[(10 * 20 + 15) * 4];
}

function checkRenderHudAndChoice(pair) {
  assert.equal(paintBlind(pair.patched).length, 3);
  assert.equal(paintBlind(pair.strict).length, 2);
  assert.deepEqual(timerDigitDraws(-1500, pair.patched).map((cell) => cell.srcX), [0, 0, 99, 0, 0, 90, 0, 0]);
  assert.equal(timerDigitDraws(-1500, pair.strict)[4].srcX, -9);
  const detail = {
    kind: 'char-detail', portraitAvailable: false, portraitIndex: 0, name: 'n', sexText: 'm',
    weight: 60, height: 170, job: 'j', dsc: 'd', row: 18,
  };
  const context = (policy) => ({ packId: 1, checkColorPrv: true, patchPolicy: policy });
  const colorOf = (plan) => plan.ops.find((op) => op.op === 'text' && op.text === 'd').color;
  assert.deepEqual(colorOf(characterDetailPlan(detail, 240, 400, context(pair.patched))), { r: 255, g: 255, b: 255 });
  assert.deepEqual(colorOf(characterDetailPlan(detail, 240, 400, context(pair.strict))), { r: 74, g: 74, b: 74 });
  const snap = {
    id: 1, phase: 1, selection: 0, B: 100, x: 10, y: 10,
    rows: [
      { index: 0, label: 'a', lines: ['a'], lineCount: 1, x: 10, y: 20, w: 60, h: 20 },
      { index: 1, label: 'b', lines: ['b'], lineCount: 1, x: 10, y: 50, w: 60, h: 20 },
    ],
  };
  assert.equal(buildNativeChoicePlan(snap, pair.patched).rows[0].outerLeft.y1, 37);
  assert.equal(buildNativeChoicePlan(snap, pair.strict).rows[0].outerLeft.y1, 36);
}

function checkRenderGeometryAndMask(pair) {
  const geometry = rop1DisplayGeometry(391, 845);
  const rect = { left: 0, top: 0, width: 391, height: 845 };
  const event = { clientX: 0, clientY: 291.5 };
  assert.deepEqual(rop1DisplayPoint(event, geometry, rect, 1, { policy: pair.patched }), { x: 0, y: 120 });
  assert.deepEqual(rop1DisplayPoint(event, geometry, rect, 1, { policy: pair.strict }), { x: 0, y: 119 });
  const keywordState = {
    kind: 'keyword-menu', category: 0, pendingCategory: null, focus: 'grid', selectedIndex: 0,
    enabledIds: [0], enabledSlots: [0], pageCount: 1, page: 0, count: 1,
  };
  const keywordContext = (policy) => ({ packId: 1, patchPolicy: policy, catalogs: GAME_CATALOGS, keywordStates: { 0: 1 } });
  const subjectOf = (plan) => plan.ops.find((op) => op.op === 'text' && op.y === 332).text;
  const patchedSubject = subjectOf(keywordMenuPlan(keywordState, keywordContext(pair.patched)));
  const strictSubject = subjectOf(keywordMenuPlan(keywordState, keywordContext(pair.strict)));
  assert.equal(patchedSubject, GAME_CATALOGS.rtgm.entries[20].text);
  assert.notEqual(patchedSubject, strictSubject);
  assert.equal(paintMaskPixel(pair.patched), 40);
  assert.equal(paintMaskPixel(pair.strict), 0);
}

function checkDirectionAndGeometry(pair) {
  const patchedKeys = new NativeDirectionKeyState(pair.patched);
  patchedKeys.accept(-1, 100);
  patchedKeys.release(-1);
  patchedKeys.accept(-1, 150);
  assert.equal(patchedKeys.pendingDouble, true);
  patchedKeys.release(-1);
  assert.equal(patchedKeys.pendingDouble, false);
  const strictKeys = new NativeDirectionKeyState(pair.strict);
  strictKeys.accept(-1, 100);
  strictKeys.release(-1);
  strictKeys.accept(-1, 150);
  strictKeys.release(-1);
  assert.equal(strictKeys.pendingDouble, true);
  const patchedMove = new NativeDirectionKeyState(pair.patched);
  patchedMove.accept(-1, () => 1000);
  assert.equal(patchedMove.directionMove(() => 1400).step, 6);
  const strictMove = new NativeDirectionKeyState(pair.strict);
  strictMove.accept(-1, () => 1000);
  let samples = 0;
  assert.equal(strictMove.directionMove(() => (samples++ === 0 ? 1400 : 1600)).step, 0);
  const target = { x: 0, y: 0, w: 20, h: 20 };
  const negative = { x: 10, y: 10, w: -1, h: 5 };
  assert.equal(rectsOverlapInclusive(target, negative, pair.patched), false);
  assert.equal(rectsOverlapInclusive(target, negative, pair.strict), true);
  const zone = { x: 55, y: 71, w: 2, h: 1, eventId: 9, id: 0 };
  const snap = {
    cursor: { type: 1 }, useData: [0, 0, -1], doors: [], zones: [zone],
    objPos: {}, objShow: {}, spriteMotions: {},
  };
  assert.deepEqual(hitTest({ x: 50, y: 60 }, snap, { sprites: [] }, null, pair.patched), { kind: 'zone', eventId: 9, index: 0 });
  assert.equal(hitTest({ x: 50, y: 60 }, snap, { sprites: [] }, null, pair.strict), null);
  const patchedInput = new NativeCursorInput(pair.patched);
  patchedInput.visualMode = 'examine';
  patchedInput.confirmation = { mode: 'item', motion: 5 };
  patchedInput.syncMovementMode('foot', pair.patched);
  const strictInput = new NativeCursorInput(pair.strict);
  strictInput.visualMode = 'examine';
  strictInput.confirmation = { mode: 'item', motion: 5 };
  strictInput.syncMovementMode('foot', pair.strict);
  assert.equal(patchedInput.confirmation.motion, 5);
  assert.equal(strictInput.confirmation.motion, 0);
}

function makeItemSession() {
  const itemSlots = Array.from({ length: 15 }, () => 14);
  return {
    gamePack: { id: 1 },
    game: { itemSlots, useData: [-1, -1, -1] },
    snapshot: () => ({ wait: null, error: null, queue: [] }),
    clearUseData() {},
  };
}

function checkInventoryAndRank(pair) {
  const rank = { isRankFileExist: true, records: [-1, 100, -1, -1] };
  assert.deepEqual(sortRank(rank, 200, 359999, { policy: pair.patched }).records, [200, 100, 200, -1]);
  assert.deepEqual(sortRank(rank, 200, 359999, { policy: pair.strict }).records, [200, 100, -1, -1]);
  assert.deepEqual(findRecipe(GAME_CATALOGS, 52, 55, pair.patched), { mixId: 7, result: 56 });
  assert.equal(findRecipe(GAME_CATALOGS, 52, 55, pair.strict), null);
  const patchedSession = makeItemSession();
  const strictSession = makeItemSession();
  assert.throws(() => disassembleItem(patchedSession, GAME_CATALOGS, 0, pair.patched), /inventory full/);
  assert.equal(disassembleItem(strictSession, GAME_CATALOGS, 0, pair.strict).outputs.length, 2);
  assert.deepEqual(patchedSession.game.itemSlots, Array.from({ length: 15 }, () => 14));
  assert.equal(strictSession.game.itemSlots.includes(15), true);
}

function createFakeDoc() {
  return {
    createElement(tag) {
      return {
        tag,
        children: [],
        attrs: {},
        append(...items) { this.children.push(...items); },
        setAttribute(name, value) { this.attrs[name] = String(value); },
        addEventListener() {},
      };
    },
    createTextNode(text) { return { text }; },
  };
}

function createFakePanel() {
  return {
    children: [],
    replaceChildren() { this.children = []; },
    append(...items) { this.children.push(...items); },
  };
}

function inventoryTitle(policy) {
  const panel = createFakePanel();
  const model = {
    entries: [], occupied: 0, capacity: 15, selectedSlot: null,
    selectedProfileName: null, selectedItemName: null,
  };
  mountInventory(createFakeDoc(), panel, model, {
    catalogs: { groups: {}, rtgm: { entries: [] } },
    patchPolicy: policy,
  });
  return panel.children[0].textContent;
}

function checkUiChoiceAndMenus(pair) {
  const row = { x: 10, y: 20, w: 40, h: 10 };
  assert.equal(pointInRowInclusive(50, 30, row, pair.patched), false);
  assert.equal(pointInRowInclusive(50, 30, row, pair.strict), true);
  const transferLatch = (policy) => {
    let recipients = [];
    const menu = createNativeMenu({
      isPack1: () => true,
      patchPolicy: policy,
      getSnapshot: () => ({ inventory: [11, null, null, null, null, null, null] }),
      getTransferRecipients: () => recipients,
    });
    menu.open(0);
    menu.confirm();
    menu.confirm();
    recipients = [{ row: 2 }];
    menu.cancel();
    menu.confirm();
    return menu.isTransferLatched();
  };
  assert.equal(transferLatch(pair.patched), false);
  assert.equal(transferLatch(pair.strict), true);
  assert.equal(inventoryTitle(pair.patched), '아이템 가방 (0/15)');
  assert.equal(inventoryTitle(pair.strict), '아이템가방 (0/15)');
}

function checkUiNetworkTitle(pair) {
  const patchedGameOver = createNativeGameOver({ kind: 0, initialSkyFrameREM2: 7, patchPolicy: pair.patched });
  const strictGameOver = createNativeGameOver({ kind: 0, initialSkyFrameREM2: 7, patchPolicy: pair.strict });
  assert.equal(patchedGameOver.state.skyFrameREM2, 0);
  assert.equal(strictGameOver.state.skyFrameREM2, 7);
  const backIntent = (policy) => {
    const menu = createNativeNetworkMenu({ patchPolicy: policy });
    menu.pressKey('ok');
    menu.pressKey('ok');
    assert.equal(menu.state.netState, 3);
    return menu.pressKey('back').intent;
  };
  assert.equal(backIntent(pair.patched)?.type, 'return-main');
  assert.equal(backIntent(pair.strict), null);
  assert.equal(endingIdAtPoint(132, 181, null, 1, pair.patched), null);
  assert.equal(endingIdAtPoint(132, 181, null, 1, pair.strict), 18);
  const state = { view: 'confirm', packId: 1, confirm: { kind: 'continue', hasFile: false, maxSel: 1, sel: 0 } };
  const labelOf = (policy) => describeControls(state, null, null, policy).find((control) => control.id === 'continue-0').label;
  assert.equal(labelOf(pair.patched), 'OK');
  assert.equal(labelOf(pair.strict), '이어하기');
}

function creditsAckStep(policy) {
  const credits = createNativeCredits({ linked: LINKED, patchPolicy: policy });
  for (let i = 0; i < 2000 && !(credits.state.phase === 1 && credits.state.y === 200); i += 1) {
    credits.step();
  }
  assert.equal(credits.state.phase, 1);
  assert.equal(credits.state.y, 200);
  return credits.pressKey().next.step;
}

function checkUiCredits(pair) {
  const patchedCredits = createNativeCredits({ linked: LONG_END_LINKED, patchPolicy: pair.patched });
  const strictCredits = createNativeCredits({ linked: LONG_END_LINKED, patchPolicy: pair.strict });
  assert.equal(patchedCredits.state.lineCount, 55);
  assert.equal(strictCredits.state.lineCount, 57);
  assert.equal(creditsAckStep(pair.patched), 3);
  assert.equal(creditsAckStep(pair.strict), 15);
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}

function failingStorage() {
  return {
    getItem: () => null,
    setItem: () => { throw new Error('quota'); },
    removeItem: () => {},
  };
}

function checkStorageProfile(pair) {
  const patched = recordHappyEndClear(memoryStorage(), -2000, {
    nativeRankSlots: true, nativeRankOwner: {}, patchPolicy: pair.patched,
  });
  const strict = recordHappyEndClear(memoryStorage(), -2000, {
    nativeRankSlots: true, nativeRankOwner: {}, patchPolicy: pair.strict,
  });
  assert.equal(patched.records[0], 0);
  assert.equal(strict.records[0], -2);
  assert.throws(() => recordHappyEndClear(failingStorage(), 1000, {
    nativeRankSlots: true, nativeRankOwner: {}, patchPolicy: pair.patched,
  }), /quota/);
  const strictWrite = recordHappyEndClear(failingStorage(), 1000, {
    nativeRankSlots: true, nativeRankOwner: {}, patchPolicy: pair.strict,
  });
  assert.equal(strictWrite.records[0], 1);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, payload) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(payload.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), payload])), 0);
  return Buffer.concat([head, payload, crc]);
}

function rgbaPng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    Buffer.from(rgba.subarray(y * width * 4, (y + 1) * width * 4)).copy(raw, y * (width * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function checkAssetCodecs(pair) {
  const pixels = new Uint8ClampedArray([10, 20, 30, 128]);
  const b143Off = createPatchPolicy({ mode: 'patched', overrides: { 'ROP1-B143': false } });
  assert.equal(applyPngColorkey(pixels.slice(), { policy: pair.patched })[3], 128);
  assert.equal(applyPngColorkey(pixels.slice(), { policy: b143Off })[3], 255);
  assert.equal(applyPngColorkey(pixels.slice(), { policy: pair.strict })[3], 255);
  const png = rgbaPng(2, 1, Uint8Array.from([0, 0, 0, 0, 255, 0, 255, 0]));
  const patched = restorePackedOpaqueBlack(png, { policy: pair.patched });
  const strict = restorePackedOpaqueBlack(png, { policy: pair.strict });
  assert.ok(patched.restored > 0);
  assert.equal(strict.restored, 0);
  assert.notDeepEqual(patched.bytes, strict.bytes);
}

test('catalog integrity: 403/403 ROP1-B literals and 87/87 ungated non-app IDs quoted', () => {
  checkCatalogIntegrity();
});

test('Wave 3.5 group 1: minigame constants keep patched/native text and slate limits', () => {
  const pair = makePolicies();
  checkMinigameConstants(pair);
  assertOnlyPatched(pair, ['ROP1-B318', 'ROP1-B319', 'ROP1-B44']);
});

test('Wave 3.5 group 2: wall/puzzle/steam/lock/slate hit geometry diverges', () => {
  const pair = makePolicies();
  checkWallAndPuzzle(pair);
  checkSteamLockSlate(pair);
  assertOnlyPatched(pair, ['ROP1-B01', 'ROP1-B02', 'ROP1-B03', 'ROP1-B05', 'ROP1-B47', 'ROP1-B102', 'ROP1-B131', 'ROP1-B179']);
});

test('Wave 3.5 group 3: minigame session and controller policy gates', () => {
  const pair = makePolicies();
  checkSessionRelease(pair);
  checkLockRepeats(pair);
  checkHideGasPause(pair);
  checkOtherKeyRelease(pair);
  assertOnlyPatched(pair, ['ROP1-B04', 'ROP1-B42', 'ROP1-B46', 'ROP1-B84', 'ROP1-B97']);
});

test('Wave 3.5 group 4: render plans, projection and mask geometry diverge', () => {
  const pair = makePolicies();
  checkRenderHudAndChoice(pair);
  checkRenderGeometryAndMask(pair);
  assertOnlyPatched(pair, ['ROP1-B13', 'ROP1-B26', 'ROP1-B36', 'ROP1-B86', 'ROP1-B87', 'ROP1-B152', 'ROP1-B274', 'ROP1-B285']);
});

test('Wave 3.5 group 5: PNG codecs honour or drop alpha/black pixels', () => {
  const pair = makePolicies();
  checkAssetCodecs(pair);
  assertOnlyPatched(pair, ['ROP1-B142']);
});

test('Wave 3.5 group 6: game direction, contact, inventory and rank gates', () => {
  const pair = makePolicies();
  checkDirectionAndGeometry(pair);
  checkInventoryAndRank(pair);
  assertOnlyPatched(pair, ['ROP1-B16', 'ROP1-B17', 'ROP1-B30', 'ROP1-B31', 'ROP1-B49', 'ROP1-B71', 'ROP1-B230', 'ROP1-B342']);
});

test('Wave 3.5 group 7: UI choice/menu/network/title/credits adapters diverge', () => {
  const pair = makePolicies();
  checkUiChoiceAndMenus(pair);
  checkUiNetworkTitle(pair);
  checkUiCredits(pair);
  assertOnlyPatched(pair, ['ROP1-B07', 'ROP1-B09', 'ROP1-B28', 'ROP1-B29', 'ROP1-B62', 'ROP1-B72', 'ROP1-B238', 'ROP1-B291', 'ROP1-B381']);
});

test('Wave 3.5 group 8: storage rank seconds and write failures diverge', () => {
  const pair = makePolicies();
  checkStorageProfile(pair);
  assertOnlyPatched(pair, ['ROP1-B52', 'ROP1-B57']);
});
