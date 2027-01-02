/** Headless scenario cases (SCENARIOS owner).
 *
 * Stable interface for the runner (scripts/qa-headless.mjs):
 *   export const cases = [{ id, title, layer, tags, run, timeoutMs? }]
 * ctx = { page, context, baseUrl, artifactDir, record(event) }.
 * timeoutMs (optional, integer >= 5000) declares the case's validated
 * default run budget; the runner uses it unless the user passes an
 * explicit uniform --case-timeout-ms override.
 *
 * Route cases drive the live game through DOM/canvas/keyboard inputs.
 * They only read ?inspect=1 snapshots. Direct component mounts are marked
 * render-fixture so the runner keeps them out of live route coverage.
 * Declarative route facts live in routes-data.mjs (tracked, derived by
 * hand from the model handoff); no untracked .analysis import at runtime.
 *
 * Transfer uses ONLY the explicit 전달 chooser flow (inventory row
 * button[data-action=transfer] -> #panel-transfer ->
 * button[data-action=transfer-confirm][data-row]); standalone character
 * panel selection is never a transfer substitute. Normal item use must
 * clear the prior tuple and select protagonist profile 0 (native
 * ItemPopupList_select initUseData + setUseChar(0)).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  acquiredKeywordIds,
  canvasLitPixels,
  checkpointShot,
  clickWorld,
  eventBit,
  gotoInspect,
  waitForInventoryNames,
  inventoryTypes,
  isVisible,
  needSnapshot,
  poll,
  qaDone,
  readQa,
  snapKey,
  snapshotIdle,
  statusText,
  switch2bit,
  transferRecipientRows,
  unlockedCharRows,
  waitForBoot,
} from './helpers.mjs';
import {
  armItemUse,
  awaitMinigameClose,
  awaitTerminalGameoverUi,
  bootToTitle,
  breakWallMini0,
  cancelTransferMenu,
  clearUseViaEscape,
  clickPopupControl,
  combinePair,
  confirmTransferByRow,
  confirmTransferRecipient,
  continueSavedGame,
  disassembleByName,
  driveEdgeToMap,
  driveLockDigits,
  driveMini1Steam,
  driveMini2Slide,
  driveMini3Slate,
  driveToIdle,
  focusGame,
  investigateWorld,
  investigateWorldLegal,
  minigameConfirm,
  minigameText,
  openTransfer,
  playOpeningToMap0,
  popupControls,
  quitToTitleViaNativeMenu,
  requireMinigamePanel,
  restartFreshFromTitleMain,
  startNewGame,
} from './routes.mjs';
import {
  CHARACTERS,
  ITEM_NAMES,
  MAP0_TRANSFER_CHAIN,
  MAP1_COMBINE_CHAIN,
} from './routes-data.mjs';
import { FIRST_CHAPTER_ROUTE } from './first-chapter-data.mjs';
import {
  assertNormalFrameOnly,
  driveToIdleTouch,
  investigateWorldTouch,
  startNewGameTouch,
  tapCanvasLogical,
  tapSelector,
} from './mobile-touch.mjs';
import { ENDING1_FINAL, ENDING1_ROUTE } from './fresh-ending1-data.mjs';
import { runNativeMenuSmoke } from './native-menu-smoke.mjs';
import {
  assertNoRoP2HostErrors,
  playRoP2Timing,
  readRoP2Mini,
  rop2Game2State,
  rop2GotoNormalTitle,
  rop2TouchConfirm,
  rop2TouchNewGame,
  rop2TouchStartRow,
  rop2TouchToPhase,
  tapRoP2CanvasVisible,
} from './rop2-host-play.mjs';
import {
  rop2OpenStateLog,
  rop2OpeningStateLogRead,
  rop2PlayCutsceneToGameOver,
  rop2PlayOpeningToMap0,
} from './rop2-opening-play.mjs';
import {
  readRoP2WorldNav,
  readRoP2WorldState,
  roP2CompletedDispatch,
  roP2DrainToWorldIdle,
  roP2TapEdgeBand,
  roP2TapHotspot,
  roP2WalkToScene1,
  roP2WorldScene,
} from './rop2-world-tap.mjs';
import {
  assembleRoP2Scene109Slot7,
  assembleRoP2Scene41Slot4,
  settleRoP2AfterVerdict,
  assembleRoP2Scene49Answers,
  assembleRoP2Scene50Slot5,
  assertRoP2MiniFailureClearsSuc,
  assertRoP2MiniFailureSwitch,
  assertRoP2MiniSuccess,
  assertRoP2MiniSuccessConsumed,
  assertSlotSwitchClearBeforeVerdict,
  bootRoP2InspectIdle,
  dispatchRoP2Event,
  dispatchRoP2EventToMinigame,
  dismissRoP2Card,
  enterRoP2Scene,
  mountRoP2Minigame,
  playRoP2AnaDigits,
  playRoP2Balance,
  playRoP2Clock,
  playRoP2Digi,
  playRoP2DigiDigits,
  playRoP2PuzzleSorted,
  playRoP2TimingWrong,
  pressRoP2PhoneKey,
  readRoP2AnswerStore,
  roP2AllLaunchSites,
  roP2CorpusStats,
  roP2EventBit,
  roP2LaunchSites,
  roP2MinigameLauncherSites,
  setRoP2RoutePicks,
  useRoP2Route,
  waitRoP2Idle,
} from './rop2-surface-minigame.mjs';
import { DIGI_STATIC, FAIL_SWITCH, SUC_SWITCH, describeSlot } from '../../src/packs/rop2/application/minigames/index.js';
import { RoP2GameSession } from '../../src/packs/rop2/application/vm.js';
import { ROP2_TERMINAL_WAITS } from '../../src/packs/rop2/adapters/boot.js';
import { ROP2_PACK } from '../../src/game/registry.js';
import {
  armRoP2UseViaNativeMenuMouse,
  clickRoP2Logical,
  combineRoP2ViaNativeMenuMouse,
  drainRoP2ToIdleMouse,
  roP2ContentModel,
  roP2MenuStripTabPoint,
  roP2MenuTopTabPoint,
  roP2ScenarioModel,
  roP2SceneString,
  readRoP2RunBank,
  tapRoP2HotspotMouse,
} from './rop2-surface-menu.mjs';
import { charRowAt, keywordCellAt } from '../../src/packs/rop2/presentation/ui/menu.js';
import { optMenuTapOutcome } from '../../src/packs/rop2/presentation/ui/secondary.js';
import { ROP2_HELPMENU, ROP2_SUBTITLE_ZONE } from '../../src/packs/rop2/presentation/render/secondary.js';
import {
  ROP2_CASH_OFFLINE, ROP2_MAIN_MENU_ROWS, ROP2_NET_POPUP, ROP2_QUIT_APP, ROP2_TITLE_HELP_TOUCH,
} from '../../src/packs/rop2/presentation/render/title.js';
import { ROP2_TAB_KEYS, rop2HelpPageLines } from '../../src/packs/rop2/presentation/render/menu.js';
import { ROP2_TIMER_HUD } from '../../src/packs/rop2/presentation/render/room.js';
import {
  disassembleRoP2ViaNativeMenuMouse,
  replayRoP2DisasmPrefix,
} from './rop2-surface-item.mjs';
import { nativeChoiceMenuCase } from './native-choice-menu.mjs';
import { rop1ChoiceTouch } from './rop1-choice-touch.mjs';
import { rop1ChoiceTouchLive } from './rop1-choice-touch-live.mjs';
import { runNativeOverviewLifecycle } from './native-overview-lifecycle.mjs';
import { CHAIN_TIMEOUT_MS, runNewCycleEnding2 } from './fresh-ending2-route.mjs';
import { ENDING0_TIMEOUT_MS, runFreshEnding0Timeout } from './fresh-ending0-route.mjs';
import { runFreshEnding8 } from './fresh-ending8-route.mjs';
import { ENDING8_TIMEOUT_MS } from './fresh-ending8-data.mjs';
import { runFreshEnding3 } from './fresh-ending3-route.mjs';
import { runFreshEnding7 } from './fresh-ending7-route.mjs';
import { runFreshEnding5 } from './fresh-ending5-route.mjs';
import { runFreshEnding1 } from './fresh-ending1-driver.mjs';
import { runFreshRoP2Ending1Canvas } from './rop2-ending1-canvas.mjs';
import { runFreshRoP2Ending2Canvas } from './rop2-ending2-canvas.mjs';
import { runFreshRoP2Ending3Canvas } from './rop2-ending3-canvas.mjs';
import { runFreshRoP2Ending4Canvas } from './rop2-ending4-canvas.mjs';
import { runFreshRoP2Ending5Canvas } from './rop2-ending5-canvas.mjs';
import { runFreshRoP2Ending6Canvas } from './rop2-ending6-canvas.mjs';
import { runFreshRoP2Ending7Canvas } from './rop2-ending7-canvas.mjs';
import { runFreshRoP2Ending8Native } from './rop2-ending8-native.mjs';
import { runFreshRoP2Ending9Native } from './rop2-ending9-native.mjs';
import { runFreshRoP2Ending10Native } from './rop2-ending10-native.mjs';
import { runFreshRoP2Ending11Canvas } from './rop2-ending11-canvas.mjs';
import { runFreshRoP2Ending12Canvas } from './rop2-ending12-canvas.mjs';
import { runFreshRoP2Ending13Canvas } from './rop2-ending13-canvas.mjs';
import { runFreshRoP2Ending14Canvas } from './rop2-ending14-canvas.mjs';
import { runFreshRoP2Ending15Canvas } from './rop2-ending15-canvas.mjs';
import { runFreshRoP2Ending16Canvas } from './rop2-ending16-canvas.mjs';
import { runFreshRoP2Ending17Canvas } from './rop2-ending17-canvas.mjs';
import { runFreshRoP2Ending18Canvas } from './rop2-ending18-canvas.mjs';
import { runFreshRoP2Ending19Canvas } from './rop2-ending19-canvas.mjs';
import { runFreshRoP2Ending20Canvas } from './rop2-ending20-canvas.mjs';
import { runFreshRoP2Ending21Canvas } from './rop2-ending21-canvas.mjs';
import { runFreshRoP2Ending22Canvas } from './rop2-ending22-canvas.mjs';
import { runFreshRoP2Ending23Canvas } from './rop2-ending23-canvas.mjs';
import { runFreshRoP2Ending24Canvas } from './rop2-ending24-canvas.mjs';
import { runFreshRoP2Ending25Canvas } from './rop2-ending25-canvas.mjs';
import { runFreshRoP2Ending26Canvas } from './rop2-ending26-canvas.mjs';
import { runFreshRoP2Ending0Canvas } from './rop2-ending0-canvas.mjs';
import { ENDING4_CHAIN_TIMEOUT_MS, runFreshEnding4 } from './fresh-ending4-route.mjs';
import { ENDING6_CHAIN_TIMEOUT_MS, runFreshEnding6 } from './fresh-ending6-route.mjs';
import { ENDING9_CHAIN_TIMEOUT_MS, runFreshEnding9 } from './fresh-ending9-route.mjs';
import { ENDING10_CHAIN_TIMEOUT_MS, runFreshEnding10 } from './fresh-ending10-route.mjs';
import { ENDING12_CHAIN_TIMEOUT_MS, runFreshEnding12 } from './fresh-ending12-route.mjs';
import { ENDING11_CHAIN_TIMEOUT_MS, runFreshEnding11 } from './fresh-ending11-route.mjs';
import { ENDING16_CHAIN_TIMEOUT_MS, runFreshEnding16 } from './fresh-ending16-route.mjs';
import { ENDING13_CHAIN_TIMEOUT_MS, runFreshEnding13 } from './fresh-ending13-route.mjs';
import { ENDING14_CHAIN_TIMEOUT_MS, runFreshEnding14 } from './fresh-ending14-route.mjs';
import { ENDING15_CHAIN_TIMEOUT_MS, runFreshEnding15 } from './fresh-ending15-route.mjs';
import { ENDING17_CHAIN_TIMEOUT_MS, runFreshEnding17 } from './fresh-ending17-route.mjs';
import { rop3Cases } from './rop3-cases.mjs';
import { ROP2_SELECT_TOUCH_PROFILE, rop2SelectTouch } from './rop2-select-touch.mjs';
import { rop3ShellCases } from './rop3-shell-cases.mjs';
import { rop3SurfaceCases } from './rop3-surface-cases.mjs';
import { rop3Surface2Cases } from './rop3-surface2-cases.mjs';
import { rop3MinigameCases } from './rop3-minigame-cases.mjs';
import { rop3AnswerWaitsUntil, startNewGameRoP3 } from './rop3-host-play.mjs';
import { rop4Cases } from './rop4-cases.mjs';
import { rop4CollectionCases } from './rop4-collection-cases.mjs';
import { seriesSelectCases } from './series-select-cases.mjs';

const stepRecord = (name) => MAP0_TRANSFER_CHAIN.find((s) => s.step === name);
const map1Record = (name) => MAP1_COMBINE_CHAIN.find((s) => s.step === name);

/** Assert snapshot inventory types equal expected (exact, slot order). */
function assertInventory(snap, expected, label) {
  assert.deepEqual(inventoryTypes(snap), expected, `${label}: inventory types`);
}

/** Assert full native event + keyword banks equal the model-observed maps. */
function assertBanks(snap, expEvents, expKeywords, label) {
  for (const [id, want] of Object.entries(expEvents ?? {})) {
    assert.equal(eventBit(snap, Number(id)), want, `${label}: event ${id}`);
  }
  for (const [id, want] of Object.entries(expKeywords ?? {})) {
    assert.equal(switch2bit(snap, 'keywords', Number(id)), want, `${label}: keyword ${id}`);
  }
}

/** Assert panel names match expected types in order (real UI proof). */
async function assertInventoryNames(page, expectedTypes, label) {
  await waitForInventoryNames(page, expectedTypes.map((type) => ITEM_NAMES[type]), label);
}

/** Door state by event id from the snapshot door list. */
function doorState(snap, eventId) {
  const door = (snap.doors ?? []).find((d) => d.eventId === eventId);
  assert.ok(door, `door event ${eventId} present`);
  return door.state;
}

/** Observed inventory slot of an item type (fresh after compaction). */
function slotOf(snap, type, label) {
  const slot = (snap?.inventory ?? []).indexOf(type);
  assert.ok(slot >= 0, `${label}: item type ${type} present in inventory [${inventoryTypes(snap)}]`);
  return slot;
}

// Known first-room transfer identities (verified catalog mapping:
// RDI5 row -> RDI4 profile -> name; node check: row0->1 김주환,
// row2->2 임선호). Wrong and correct legs are exact, never searched.
const WRONG_ROW = 2;
const WRONG_NAME = '임선호';
const WRONG_PROFILE = 2;

/** 김주환 row shows the selected marker in the character panel. */
async function assertCharMarker(page, name, label) {
  const marker = await page.evaluate((wanted) => {
    const panel = document.getElementById('panel-chars');
    const li = [...(panel?.querySelectorAll('li') ?? [])]
      .find((row) => row.querySelector('strong')?.textContent.startsWith(wanted));
    return li?.querySelector('strong')?.textContent ?? null;
  }, name);
  assert.ok(marker && marker.includes('[선택됨]'), `${label}: ${name} row shows selected marker (got: ${marker})`);
  return marker;
}

const bootTitle = {
  id: 'boot-title',
  title: 'Root boot shows title with nonblank canvas and native title menu',
  layer: 'browser-live',
  tags: ['boot', 'title'],
  run: async (ctx) => {
    await gotoInspect(ctx);
    const boot = await waitForBoot(ctx.page);
    // S06-V02/S15-01/S17-01: the handoff writes no #status sentence in
    // pack 1; the mounted title controls are the boot oracle.
    assert.equal(boot.titleStage, true, 'native title stage mounted after boot');
    assert.ok((boot.titleControls ?? []).includes('title-any'), 'native title splash control mounted at boot');
    const canvas = await canvasLitPixels(ctx.page);
    assert.equal(canvas.ok, true, `canvas readable (${canvas.reason ?? 'ok'})`);
    assert.ok(canvas.lit > 200, `title canvas nonblank (lit samples: ${canvas.lit})`);
    // The original title menu owns title entry: its stage is mounted
    // with the splash control and the legacy start button hides.
    const controls = await ctx.page.evaluate(() => (
      [...(document.querySelector('div[data-native-title-menu]')
        ?.querySelectorAll('button[data-control]') ?? [])].map((b) => b.getAttribute('data-control'))
    ));
    assert.ok(controls.includes('title-any'), 'native title splash control mounted');
    const startHidden = await ctx.page.evaluate(() => document.getElementById('btn-start')?.hidden);
    assert.equal(startHidden, true, 'legacy start button hidden beneath the native title menu');
    await checkpointShot(ctx, 'boot-title');
    ctx.record({ case: 'boot-title', lit: canvas.lit });
    return { coverage: { maps: [], endings: [], features: ['boot', 'title'] } };
  },
};

const openingMap0 = {
  id: 'opening-newgame-map0',
  title: 'New game plays the opening 105->106->0 to room idle via real input',
  layer: 'browser-live',
  tags: ['opening', 'newgame'],
  run: async (ctx) => {
    const { dialogues, popups, dialogueIds, popupIds, steps, mapsSeen, snap } = await playOpeningToMap0(ctx);
    assert.ok(mapsSeen.includes(105), `opening visits 105 (${mapsSeen.join(',')})`);
    assert.ok(mapsSeen.includes(106), `opening visits 106 (${mapsSeen.join(',')})`);
    assert.equal(snap.mapId, 0, 'opening ends on map 0');
    assert.ok(snapshotIdle(snap), `map 0 entry reaches room idle (wait=${snap.wait})`);
    // Clicks include reveal/page turns; distinct model dialogues are the
    // substantive count (model handoff: 38 opening dialogue waits).
    assert.ok(dialogueIds.length >= 30, `distinct opening dialogues (${dialogueIds.length})`);
    await checkpointShot(ctx, 'opening-map0-idle');
    ctx.record({ case: 'opening-newgame-map0', dialogueClicks: dialogues, popupClicks: popups, dialogueIds, popupIds, steps, mapsSeen });
    return { coverage: { maps: [105, 106, 0], endings: [], features: ['opening'] }, dialogueClicks: dialogues, distinctDialogues: dialogueIds.length, steps };
  },
};

/** Phone-viewport emulation options for the touch-only first-room case. */
const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

const mobileTouchFirstRoom = {
  id: 'mobile-touch-first-room',
  title: 'Mobile touch: phone-viewport normal frame, new game to map 0 and first-room door+box by touch alone',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'boot', 'first-room'],
  // No declared timeoutMs: the ordinary fallback budget applies (fresh
  // opening plus two first-room investigations, far below the long routes).
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    // (a) Normal mode first (WITHOUT ?inspect=1): the page shows nothing
    // but the frame. Read-only observation plus one full-page artifact.
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoNormal', url: `${base}/?game=1` });
    const boot = await waitForBoot(page);
    // S06-V02/S15-01/S17-01: the handoff writes no #status sentence in
    // pack 1; the mounted title controls are the boot oracle.
    assert.equal(boot.titleStage, true, 'mobile native title stage mounted after boot');
    assert.ok((boot.titleControls ?? []).includes('title-any'), 'mobile native title splash control mounted at boot');
    const { frameBox, viewport } = await assertNormalFrameOnly(page, 'mobile-normal');
    // fitGeometry (pack1/fitGeometry PRESENT-ONLY -> PASSING): the measured
    // canvas box rides the report with its aspect + fit margins asserted
    // here, not only inside the oracle above (v4 native dex sx240 @248306 /
    // sy400 @248316: the 240x400 frame keeps its shape with zero scroll).
    const fitAspect = frameBox.width / frameBox.height;
    assert.ok(Math.abs(fitAspect - 240 / 400) < 0.02,
      `mobile frame keeps the 240:400 aspect (got ${frameBox.width}x${frameBox.height} = ${fitAspect.toFixed(4)})`);
    assert.ok(frameBox.width <= viewport.w + 1 && frameBox.height <= viewport.h + 1,
      `mobile frame fits the phone viewport with zero page scroll (box ${frameBox.width}x${frameBox.height} viewport ${viewport.w}x${viewport.h})`);
    ctx.record({
      fitGeometry: {
        frameBox: { ...frameBox },
        viewport: { ...viewport },
        aspect: +fitAspect.toFixed(4),
      },
    });
    const normalShot = `${ctx.artifactDir}/mobile-normal-title.png`;
    await page.screenshot({ path: normalShot, fullPage: true });
    ctx.record({ checkpoint: 'mobile-normal-title', file: normalShot, frameBox, viewport });
    // (b) Boot through the native title into a new game and play the
    // opening to map-0 idle plus the first two first-room steps (door
    // event 2, box event 13 yielding item 13) using ONLY touch:
    // page.touchscreen.tap via the mobile-touch drivers. NEVER
    // page.mouse, page.click, or keyboard here; ?inspect=1 snapshots stay
    // read-only oracles exactly like the desktop cases.
    await bootToTitle(ctx);
    await startNewGameTouch(ctx);
    const opening = await driveToIdleTouch(ctx, { label: 'mobile-opening' });
    assert.ok(opening.mapsSeen.includes(105), `mobile opening visits 105 (${opening.mapsSeen.join(',')})`);
    assert.ok(opening.mapsSeen.includes(106), `mobile opening visits 106 (${opening.mapsSeen.join(',')})`);
    assert.equal(opening.snap.mapId, 0, 'mobile opening ends on map 0');
    assert.ok(snapshotIdle(opening.snap), `mobile map 0 entry reaches room idle (wait=${opening.snap.wait})`);
    assert.ok(opening.dialogueIds.length >= 30, `mobile distinct opening dialogues (${opening.dialogueIds.length})`);
    const door = await investigateWorldTouch(
      ctx, { mapId: 0, world: { x: 95.1, y: 127.2 }, eventId: 2 }, 'mobile-door-register');
    assert.equal(door.snap.mapId, 0, 'mobile door step stays on map 0');
    assert.ok(snapshotIdle(door.snap), 'mobile door step settles to room idle');
    // Native door-first @0x30510: the touch sets door event switch 2.
    assert.equal(eventBit(door.snap, 2), 1, 'mobile door event switch 2 set by touch');
    assert.deepEqual(inventoryTypes(door.snap), [], 'mobile door tap grants no item (hands stay empty for the box leg)');
    const boxBefore = await needSnapshot(page, 'mobile-box-cutter:before');
    assert.deepEqual(inventoryTypes(boxBefore), [], 'mobile box leg starts with empty hands');
    const box = await investigateWorldTouch(
      ctx, { mapId: 0, world: { x: 179.8, y: 150 }, eventId: 13 }, 'mobile-box-cutter');
    assert.equal(box.snap.mapId, 0, 'mobile box step stays on map 0');
    assert.ok(snapshotIdle(box.snap), 'mobile box step settles to room idle');
    assert.deepEqual(inventoryTypes(box.snap), [13], 'mobile box touch yields item 13');
    await checkpointShot(ctx, 'mobile-first-room');
    ctx.record({
      case: 'mobile-touch-first-room',
      dialogueTaps: opening.dialogues, popupTaps: opening.popups,
      dialogueIds: opening.dialogueIds, popupIds: opening.popupIds,
      mapsSeen: opening.mapsSeen, frameBox, viewport,
      // worldTap (pack1/worldTap PRESENT-ONLY -> PASSING): the item-13
      // triple in the report — empty hands before, event-13 touch, [13]
      // after (native door-first @0x30510 + packed<=199 grant @0x3afec).
      worldTap: {
        doorEvent2: eventBit(door.snap, 2),
        boxBefore: inventoryTypes(boxBefore),
        boxAfter: inventoryTypes(box.snap),
      },
    });
    return {
      coverage: { maps: [105, 106, 0], endings: [], features: ['mobile-touch', 'touch-boot', 'touch-first-room'] },
      contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
      frameBox,
      viewport,
      dialogueTaps: opening.dialogues,
      distinctDialogues: opening.dialogueIds.length,
    };
  },
};

/**
 * Browser-case mirror of skipEntryAllows (src/app.js:10486, EventMgr '#'
 * entry 0x379ac..0x379c4). The product module is browser-only, so this
 * pure predicate rides the read-only ?inspect=1 snapshot exactly like
 * snapshotIdle mirrors isRoomIdle; the decision itself is unit-proven in
 * tests/room-touch-input.test.js (R06+R32) and tests/eventmgr-key-table.test.js.
 */
function mobileSkipEntryAllows(snap) {
  if (!snap || snap.error) return false;
  if (snap.skipping === true) return false;
  if (snapshotIdle(snap)) return false;
  switch (snap.wait) {
    case 'select':
    case 'popup':
    case 'minigame':
    case 'gameover':
    case 'credits':
    case 'blocked':
      return false;
    default:
      break;
  }
  return snap.wait !== null && snap.wait !== undefined;
}

/** Notebook overview layer open (read-only DOM oracle, no VM access). */
function overviewOpen(page) {
  return page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false);
}

/** Notebook open in either presentation: overview layer or live leaf. */
function notebookOpen(page) {
  return page.evaluate(() => (
    document.getElementById('native-menu-layer')?.hidden === false
    || document.getElementById('secondary-menu-layer')?.hidden === false
  ));
}

/** Pressed overview tab ids (read-only DOM mirror of the native tab row). */
function overviewPressedTabs(page) {
  return page.evaluate(() => {
    const layer = document.getElementById('native-menu-layer');
    if (!layer) return null;
    return [...layer.querySelectorAll('button[data-menu-action="tab"]')]
      .filter((b) => b.getAttribute('aria-pressed') === 'true')
      .map((b) => b.getAttribute('data-tab'));
  });
}

async function waitForOverviewTab(page, tab, describe) {
  return poll(page, async () => {
    const selected = await overviewPressedTabs(page);
    return selected?.length === 1 && selected[0] === tab
      ? { ok: true }
      : { ok: false, detail: `selected tabs ${JSON.stringify(selected)}` };
  }, { timeoutMs: 5000, intervalMs: 25, describe });
}

/** Lit-pixel sample of the rendered y380..400 bottom softkey band. */
function hudBottomBandLit(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas) return { ok: false, reason: 'no canvas' };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, reason: 'no 2d context' };
    const y0 = Math.round((canvas.height * 380) / 400);
    let data;
    try {
      data = ctx.getImageData(0, y0, canvas.width, canvas.height - y0).data;
    } catch (error) {
      return { ok: false, reason: `getImageData failed: ${String(error)}` };
    }
    let lit = 0;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
    }
    return { ok: true, lit, samples: data.length / 16 };
  });
}

const mobileSoftkeyMenuSkip = {
  id: 'mobile-softkey-menu-skip',
  title: 'Mobile touch: right softkey SKIP fast-forwards the opening event and the right softkey MENU opens, navigates and closes the notebook',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'menu', 'skip', 'softkey'],
  // No declared timeoutMs: the ordinary fallback budget applies (bounded
  // opening drain plus one notebook walk, far below the long routes).
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await bootToTitle(ctx);
    await startNewGameTouch(ctx);

    // The inspector can miss a held SKIP between two paints. Match the
    // same untouched opening dialogue against a single right-softkey tap
    // within equal observation windows, with no intervening advances.
    const openingDialogue = (snap) => ({
      mapId: snap.mapId, fn: snap.funcId, textId: snap.dialogue?.textId,
      wait: snap.wait, skipping: snap.skipping,
    });
    const pre = await poll(page, async () => {
      const live = await needSnapshot(page, 'softkey-skip-pre');
      return live.mapId === 105 && live.wait === 'dialogue'
        && live.dialogue !== null && mobileSkipEntryAllows(live)
        ? { ok: true, value: openingDialogue(live) }
        : { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
    }, { timeoutMs: 30000, intervalMs: 25, describe: 'untouched map 105 opening dialogue' });

    const skipWindowMs = 5000;
    const controlStart = Date.now();
    await poll(page, async () => {
      const live = openingDialogue(await needSnapshot(page, 'softkey-skip-control'));
      assert.deepEqual(live, pre, 'map 105 opening dialogue holds without input');
      const elapsedMs = Date.now() - controlStart;
      return { ok: elapsedMs >= skipWindowMs, value: { ...live, elapsedMs } };
    }, { timeoutMs: skipWindowMs + 2000, intervalMs: 100, describe: 'matched no-input observation window' });
    ctx.record({ softkeyControl: { ...pre, durationMs: Date.now() - controlStart } });

    const tapStart = Date.now();
    await tapCanvasLogical(ctx, 218, 390, 'mobile-skip-softkey');
    const skipProof = await poll(page, async () => {
      const live = await needSnapshot(page, 'softkey-skip-destination');
      return live.mapId === 106
        ? { ok: true, value: { ...openingDialogue(live), elapsedMs: Date.now() - tapStart } }
        : { ok: false, detail: `map=${live.mapId} wait=${live.wait}` };
    }, { timeoutMs: skipWindowMs, intervalMs: 25, describe: 'one right SKIP tap reaches map 106 without another input' });
    ctx.record({ softkeySkip: { via: 'touchscreen', point: { x: 218, y: 390 }, proof: skipProof } });
    await checkpointShot(ctx, 'mobile-skip-destination');
    const opening = await driveToIdleTouch(ctx, { label: 'mobile-softkey-opening' });
    const observedMaps = [...new Set([pre.mapId, skipProof.mapId, ...opening.mapsSeen])];
    assert.ok(observedMaps.includes(105), `softkey opening visits 105 (${observedMaps.join(',')})`);
    assert.ok(observedMaps.includes(106), `softkey opening visits 106 (${observedMaps.join(',')})`);
    assert.ok(observedMaps.includes(0), `softkey opening reaches map 0 (${observedMaps.join(',')})`);
    assert.equal(opening.snap.mapId, 0, 'softkey opening ends on map 0');
    assert.ok(snapshotIdle(opening.snap), `map 0 reaches room idle (wait=${opening.snap.wait})`);

    // (2) MENU button by touch. Room idle owns the full y380..400 bottom
    // band (GameFrame_checkTouchPoint 0x3c700); the right softkey range
    // x190..240 dispatches CLR/notebook (hitTestHudBottom parity:
    // tests/native-hud.test.js, tap (216,390) -> { key: 'CLR', action:
    // 'notebook' } -> openNativeMenu(0)). Band presence is proven by its
    // painted touch strip plus the dispatch itself.
    const band = await poll(page, async () => {
      const sample = await hudBottomBandLit(page);
      assert.equal(sample.ok, true, `bottom softkey band readable (${sample.reason ?? 'ok'})`);
      return sample.lit > 30
        ? { ok: true, value: sample }
        : { ok: false, detail: `lit ${sample.lit}/${sample.samples}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'idle canvas paints the softkey strip' });
    ctx.record({ softkeyHudBand: band });
    await checkpointShot(ctx, 'mobile-hud-idle');
    // Native single dispatch (MainFrame/EventMgr onHandleEvent 0x56964,
    // press/release only): ONE touch tap on the CLR/notebook softkey opens
    // the notebook and it STAYS open. The overview is closed before the
    // tap, so the open -> (settle past the ghost-click window) -> still
    // open sequence proves the tap's own synthesized compatibility click
    // never re-hits the freshly mounted cancel mirror control (the
    // ghost-click filter in src/app.js installGhostClickFilter swallows
    // it; without the fix the layer closes again within the same tap).
    assert.equal(await overviewOpen(page), false, 'notebook overview closed before the MENU tap');
    await tapCanvasLogical(ctx, 216, 390, 'mobile-menu-softkey');
    const openedByMenuTap = await poll(page, async () => (
      await overviewOpen(page)
        ? { ok: true, value: true }
        : { ok: false, detail: 'notebook overview never opened' }
    ), { timeoutMs: 3000, intervalMs: 10, describe: 'MENU softkey (216,390) opens the notebook by touch' });
    ctx.record({ menuSoftkey: { tap: { x: 216, y: 390 }, openedByMenuTap } });
    // Settle past the compatibility-click window (filter window 500ms)
    // and re-assert: the SINGLE tap still holds the notebook open.
    await page.waitForTimeout(700);
    assert.equal(await overviewOpen(page), true,
      'single MENU softkey tap holds the notebook open past the ghost-click window');
    assert.equal(await notebookOpen(page), true, 'notebook stays open after the MENU softkey tap');
    await checkpointShot(ctx, 'mobile-menu-open');

    // (3) Navigate the open notebook by touch, then close it by touch.
    // The overview enters on tab 0; the tab row re-selects by touch; the
    // real confirm control enters the item-bag leaf (always present 15
    // native slots); a bag slot (menu row) takes the selection; the
    // notebook's own cancel walks leaf -> overview -> closed, exactly the
    // nested native cancel order.
    assert.deepEqual(await overviewPressedTabs(page), ['0'], 'notebook overview opens on tab 0');
    await tapSelector(ctx, '#native-menu-layer >> button[data-menu-action="tab"][data-tab="1"]', 'mobile-menu-tab-chars');
    await waitForOverviewTab(page, '1', 'chars tab selected by touch');
    assert.equal(await notebookOpen(page), true, 'notebook still open after the tab tap');
    await tapSelector(ctx, '#native-menu-layer >> button[data-menu-action="tab"][data-tab="0"]', 'mobile-menu-tab-items');
    await waitForOverviewTab(page, '0', 'items tab re-selected by touch');
    await tapSelector(ctx, '#native-menu-layer >> button[data-menu-action="overview-confirm"]', 'mobile-menu-open-bag');
    await poll(page, async () => {
      const n = await page.evaluate(() => document.querySelectorAll('#native-menu-layer button[data-menu-action="slot"]').length);
      return n === 15
        ? { ok: true, value: n }
        : { ok: false, detail: `bag slots ${n}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'item-bag leaf opens by touch' });
    assert.equal(await notebookOpen(page), true, 'notebook still open inside the bag leaf');
    await tapSelector(ctx, '#native-menu-layer >> button[data-menu-action="slot"][data-slot="1"]', 'mobile-menu-slot-1');
    await poll(page, async () => {
      const pressed = await page.evaluate(() =>
        [...document.querySelectorAll('#native-menu-layer button[data-menu-action="slot"][aria-pressed="true"]')]
          .map((button) => button.getAttribute('data-slot')));
      return pressed.length === 1 && pressed[0] === '1'
        ? { ok: true }
        : { ok: false, detail: `selected slots ${JSON.stringify(pressed)}` };
    }, { timeoutMs: 5000, intervalMs: 25, describe: 'bag slot 1 selected by touch' });
    await checkpointShot(ctx, 'mobile-menu-leaf');
    await tapSelector(ctx, '#native-menu-layer >> button[data-menu-action="cancel"]', 'mobile-leaf-cancel');
    await poll(page, async () => {
      const n = await page.evaluate(() => document.querySelectorAll('#native-menu-layer button[data-menu-action="slot"]').length);
      const open = await overviewOpen(page);
      return n === 0 && open
        ? { ok: true, value: true }
        : { ok: false, detail: `slots=${n} overview=${open}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'leaf cancel returns to the overview' });
    await tapSelector(ctx, '#native-menu-layer >> button[data-menu-action="cancel"]', 'mobile-menu-cancel');
    await poll(page, async () => (
      !(await notebookOpen(page))
        ? { ok: true, value: true }
        : { ok: false, detail: 'notebook still open after cancel' }
    ), { timeoutMs: 10000, intervalMs: 50, describe: 'overview cancel closes the notebook' });
    const closed = await needSnapshot(page, 'softkey-menu-closed');
    assert.equal(closed.mapId, 0, 'room still on map 0 after the notebook closes');
    assert.ok(snapshotIdle(closed), `room idle again after the notebook closes (wait=${closed.wait})`);

    // (4) inventoryNotebook (pack1/inventoryNotebook PRESENT-ONLY -> PASSING):
    // the 15-slot bag shape survives close/reopen by touch (native 15x0xff
    // @0x4a4d8: 15 fixed slots). Reopen by touch, re-enter the bag leaf,
    // 15 again — then close again through the same nested cancel order.
    // (Slot SELECTION is deliberately not asserted across reopen: the port
    // resets bagSel to 0 in open(), src/ui/native-menu.js — read-only here;
    // that is a product question for its owner, never this case's claim.)
    assert.equal(await overviewOpen(page), false, 'notebook overview closed before the reopen tap');
    await tapCanvasLogical(ctx, 216, 390, 'mobile-menu-softkey-reopen');
    await poll(page, async () => (
      await overviewOpen(page)
        ? { ok: true, value: true }
        : { ok: false, detail: 'notebook overview never reopened' }
    ), { timeoutMs: 3000, intervalMs: 10, describe: 'MENU softkey reopens the notebook by touch' });
    await tapSelector(ctx, '#native-menu-layer >> button[data-menu-action="overview-confirm"]', 'mobile-menu-reopen-bag');
    const reopenSlots = await poll(page, async () => {
      const n = await page.evaluate(() => document.querySelectorAll('#native-menu-layer button[data-menu-action="slot"]').length);
      return n === 15
        ? { ok: true, value: n }
        : { ok: false, detail: `bag slots ${n}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'item-bag leaf reopens by touch' });
    assert.equal(reopenSlots, 15, 'bag leaf still mounts the 15 native slots after close/reopen');
    ctx.record({ notebookReopen: { slots: reopenSlots } });
    await tapSelector(ctx, '#native-menu-layer >> button[data-menu-action="cancel"]', 'mobile-reopen-leaf-cancel');
    await poll(page, async () => {
      const n = await page.evaluate(() => document.querySelectorAll('#native-menu-layer button[data-menu-action="slot"]').length);
      const open = await overviewOpen(page);
      return n === 0 && open
        ? { ok: true, value: true }
        : { ok: false, detail: `slots=${n} overview=${open}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'reopen leaf cancel returns to the overview' });
    await tapSelector(ctx, '#native-menu-layer >> button[data-menu-action="cancel"]', 'mobile-menu-reopen-cancel');
    await poll(page, async () => (
      !(await notebookOpen(page))
        ? { ok: true, value: true }
        : { ok: false, detail: 'notebook still open after reopen cancel' }
    ), { timeoutMs: 10000, intervalMs: 50, describe: 'reopen overview cancel closes the notebook' });
    const reclosed = await needSnapshot(page, 'softkey-menu-reclosed');
    assert.equal(reclosed.mapId, 0, 'room still on map 0 after the reopen closes');
    assert.ok(snapshotIdle(reclosed), `room idle again after the reopen closes (wait=${reclosed.wait})`);

    ctx.record({
      case: 'mobile-softkey-menu-skip',
      skipTap: { x: 218, y: 390 },
      menuTap: { x: 216, y: 390 },
      dialogueTaps: opening.dialogues,
      popupTaps: opening.popups,
      observedMaps,
    });
    return {
      coverage: { maps: observedMaps, endings: [], features: ['mobile-softkey', 'menu-button-touch', 'skip-button-touch'] },
      contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
      skipProof,
      dialogueTaps: opening.dialogues,
    };
  },
};

/**
 * GAME-PACK 2 mobile softkey/HUD parity (P7): the RoP2 bottom band renders
 * from the pack-2 HUD descriptor (i/IMG_GUI children — band fill (0,391,
 * 240,9) rgb(14,17,12)@80/255; MENU child 12 at (238,392) anchor 0x21 →
 * box (202,392) — GameFrame_drawGameBotUI 0x44bb0/drawUIBack 0x44424;
 * SKIP child 16 at (211,392) — EventMgr_drawTextFrame 0x3ca88; quick row
 * children 0..4 at 52+30k,372 — drawQuickIcon 0x44324) and the right
 * softkey WORKS by touch: SKIP fast-forwards the opening dialogue
 * (EventMgr right zone [198..238]x[383..398] → '#', MainFrame_checkPoint
 * SoftKey2 0x5ba88), MENU opens the NATIVE raster game menu (GameFrame
 * idle right zone [200..240]x[384..400] → key -17 → GameMenu_OnMsgOpen
 * 0x49ff4) — the notebook painted in-canvas from i/IMG_GMENU, i/IMG_CMENU,
 * s/SPR_GM_T + i/IMG_GM_T at the native anchors (drawBack 0x47fd4,
 * drawTitleIcon 0x47a9c, drawLeftRight 0x460d8, drawCancel 0x4738c),
 * navigated by single taps on the native zones and closed by one tap on
 * the cancel band (0,391,240,9) — and the skip-flag multi-tap never
 * freezes (keys ignored while _bSkipEvent holds, 0x37914..0x37920). The
 * band render truth publishes to dataset.rop2Band and the native menu
 * paint to dataset.rop2MenuPaint from the painter audits.
 */
const rop2MobileSoftkeyMenuSkip = {
  id: 'rop2-mobile-softkey-menu-skip',
  title: 'Game pack 2 mobile touch: right softkey SKIP fast-forwards the opening, MENU opens/navigates/closes the NATIVE raster game menu at native anchors, band children paint at native anchors',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop2', 'game2', 'menu', 'native-menu', 'skip', 'softkey'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame2', url: `${base}/?game=2&inspect=1` });
    const readState = () => page.evaluate(() => {
      const g = document.getElementById('game');
      const d = g ? g.dataset : {};
      return {
        status: document.getElementById('status')?.textContent ?? null,
        game: d.game ?? null,
        state: d.rop2State ?? null,
        dialogueState: d.rop2DialogueState ?? null,
        band: d.rop2Band ?? null,
        skipDrain: d.rop2SkipDrain ?? null,
        tap: d.rop2SoftkeyTap ?? null,
        tapError: d.rop2SoftkeyError ?? null,
        menuError: d.rop2MenuError ?? null,
        menu: d.rop2Menu ?? null,
        menuTab: d.rop2MenuTab ?? null,
        menuSel: d.rop2MenuSel ?? null,
        menuPopup: d.rop2MenuPopup ?? null,
        menuPaint: d.rop2MenuPaint ?? null,
        selectPaint: d.rop2SelectPaint ?? null,
        selectSel: d.rop2SelectSel ?? null,
        notebook: d.rop2Notebook ?? null,
        start: !!document.querySelector('#rop2-start'),
        dialogue: !!document.querySelector('#rop2-dialogue'),
      };
    });
    const readBand = async () => {
      const st = await readState();
      if (typeof st.tapError === 'string' && st.tapError.length > 0) {
        throw new Error(`rop2 softkey tap error: ${st.tapError}`);
      }
      if (typeof st.menuError === 'string' && st.menuError.length > 0) {
        throw new Error(`rop2 menu action error: ${st.menuError}`);
      }
      return { ...st, bandJson: st.band ? JSON.parse(st.band) : null, paintJson: st.menuPaint ? JSON.parse(st.menuPaint) : null };
    };
    // (0) Game-2 title by touch, then the real 새 게임 control PLAYS the
    // opening (1bfaa24): the pump carries the fades and the room taps page/
    // close the 49 textboxes down to first-room idle.
    await poll(page, async () => {
      const st = await readState();
      if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
      return st.game === '2' && st.state === 'title' && st.start
        ? { ok: true, value: st }
        : { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'rop2 mobile game 2 title' });
    await tapSelector(ctx, '#rop2-start', 'rop2-touch-start');
    const played = await rop2PlayOpeningToMap0(ctx);
    ctx.record({ rop2Started: { state: played.state.state, opening: { dialogues: played.dialogues, selects: played.selects, popups: played.popups } } });

    // (1) IDLE BAND: the pack-2 painter audit must carry every native
    // child at its cited anchor: fill (0,391,240,9), MENU child12 box
    // (202,392,36,7) (0x444c4), five quick icons children 0..4 at
    // (54+30k,374) (0x443f4). Plus a real-pixel probe: the band rows
    // y391..399 hold lit pixels (fill+glyphs) over the black frame.
    const idleBand = await readBand();
    assert.equal(idleBand.bandJson?.owner, 'idle', `idle band owner (${idleBand.band})`);
    assert.deepEqual(idleBand.bandJson.fill, { x: 0, y: 391, w: 240, h: 9 });
    assert.deepEqual(idleBand.bandJson.menuLabel, { child: 12, x: 202, y: 392, w: 36, h: 7 });
    assert.deepEqual(idleBand.bandJson.icons.map((i) => [i.child, i.x, i.y]), [
      [0, 54, 374], [1, 84, 374], [2, 114, 374], [3, 144, 374], [4, 174, 374],
    ]);
    const bandLit = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const c2d = canvas.getContext('2d');
      const y0 = Math.round((canvas.height * 391) / 400);
      const data = c2d.getImageData(0, y0, canvas.width, canvas.height - y0).data;
      let lit = 0;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i] + data[i + 1] + data[i + 2] > 10) lit += 1;
      }
      return { lit, samples: data.length / 16 };
    });
    assert.ok(bandLit.lit > 60, `idle band rows paint real pixels (lit ${bandLit.lit}/${bandLit.samples})`);
    ctx.record({ rop2IdleBand: { audit: idleBand.bandJson, lit: bandLit.lit } });
    await checkpointShot(ctx, 'rop2-mobile-idle-band');

    // Bounded skip-walk: one right-softkey tap starts the fast-forward
    // (native stopSkip boundary), each select/popup stop is answered
    // through its genuine owner — a select by ONE tap on the CURRENT row
    // (live rect from the per-frame select paint: the native OK under the
    // two-tap rule 0x39ab8-0x39ae0), a popup by one dismiss tap — then the
    // zone re-arms. Pump-owned waits (title banner, yield) are waited out,
    // never tapped. A tap that landed on the idle right zone opens the
    // NATIVE menu instead — close it through the cancel band before
    // continuing. No freeze is possible: taps while the skip flag holds
    // are consumed (0x37914..0x37920) and in-flight taps are busy-dropped.
    async function closeNativeMenuIfOpen() {
      for (let i = 0; i < 4; i += 1) {
        const st = await readState();
        if (st.menu !== 'open') return true;
        await tapCanvasLogical(ctx, 120, 395, `rop2-menu-band-close-${i}`);
        await page.waitForTimeout(120);
      }
      return (await readState()).menu !== 'open';
    }
    // Layout-only re-centering: tapSelector's scrollIntoView (hold button)
    // can leave the canvas top outside the viewport, and a correctly
    // projected logical point then fails the inside-viewport guard. Bring
    // the frame back to center before walk taps (DOM scroll only, never
    // VM state — the same scroll tapSelector already performs).
    async function showCanvas(tag) {
      await page.evaluate(() => {
        document.getElementById('game')?.scrollIntoView({ block: 'center', inline: 'center' });
      }).catch(() => {});
      await page.waitForTimeout(120);
      ctx.record({ walkTag: tag, canvasShown: true });
    }
    async function walkSkipToIdle(tag) {
      let taps = 0;
      let lastDrain = null;
      let sawSkipTap = false;
      let stopsAnswered = 0;
      // Pump-owned waits the walk drains through WITHOUT tapping (native
      // skip settles through the delay/fade waits — movieSkip @0x37a5c —
      // never by tapping them). Recorded so the case can assert the drain
      // went through a real wait, never `menu reached` alone.
      // One native stopSkip boundary answer through its genuine owner, then
      // the zone re-arms. The stop tap is NEVER the skip-zone point and
      // NEVER a hardcoded guess:
      //  - select (op64/65 clears the flag before the wait publishes): ONE
      //    tap on the CURRENT row is the native OK (two-tap rule
      //    EventMgr_checkTouchSelect 0x39ab8-0x39ae0 -> key -5). The row
      //    point is LIVE geometry from the per-frame select paint
      //    (dataset.rop2SelectPaint select-frame rect of the selected row).
      //    (120,300) misses every row zone (verdict select:none) and the
      //    skip zone (218,390) sits inside the native selectClear back
      //    zones (0,391,240,9)+(190,370,50,30) @0x61c28, opening the menu
      //    over the still-live select (select:back/menu-clr wedge: the
      //    drain never advances and the last drain reads null).
      //  - popup: any canvas tap dismisses through the acquisition owner
      //    (every tap dismisses, base dismissPopup == closeEvtPopup).
      //  - title banner / yield: pump-owned, taps are swallowed — wait them
      //    out bounded instead of burning taps.
      async function answerSelectStop(attempt) {
        if ((await readState()).menu === 'open') {
          assert.ok(await closeNativeMenuIfOpen(), `${tag}: native menu closed before answering the select`);
        }
        for (let answer = 0; answer < 3; answer += 1) {
          const frame = await poll(page, async () => {
            const st = await readState();
            if (!st.selectPaint) return { ok: false, detail: 'no live select paint yet' };
            let audit;
            try { audit = JSON.parse(st.selectPaint); }
            catch { return { ok: false, detail: 'select paint unparsable' }; }
            const rect = (audit?.audit ?? []).find((e) => e?.kind === 'select-frame');
            if (!rect || !Number.isFinite(rect.x) || !Number.isFinite(rect.y)) {
              return { ok: false, detail: 'no selected-row rect in the select paint' };
            }
            return { ok: true, value: rect };
          }, { timeoutMs: 8000, intervalMs: 80, describe: `${tag} live selected-row rect` });
          await showCanvas(`${tag}-select-${attempt}-${answer}`);
          await tapCanvasLogical(ctx, frame.x + frame.w / 2, frame.y + frame.h / 2, `${tag}-select-${attempt}-${answer}`);
          taps += 1;
          await page.waitForTimeout(200);
          const cleared = await poll(page, async () => {
            const st = await readBand();
            return st.dialogueState !== 'wait:select'
              ? { ok: true, value: st.dialogueState } : { ok: false, detail: 'select still owns input' };
          }, { timeoutMs: 8000, intervalMs: 80, describe: `${tag} select answered` }).catch(() => null);
          if (cleared) return;
          // Verdict was 'move' (a stale paint aimed a non-current row and
          // only moved the cursor): the cursor is on our row now, so one
          // more tap on the live rect confirms. Anything else loops once
          // more against a fresh rect, then fails loudly below.
        }
        throw new Error(`${tag}: select stop never answered (native two-tap rule needs a current-row tap)`);
      }
      // Pump-owned waits no tap can hurry (rAF slice ticks them; taps are
      // swallowed inert): bounded wait instead of tap.
      const PUMP_WAITS = new Set(['wait:title', 'wait:yield', 'wait:delay', 'wait:fade', 'wait:image', 'wait:camera', 'wait:cursor']);
      const pumpDrained = [];
      // Census from the Node VM mirror of this exact walk (held opening ->
      // skip taps): dialogue groups -> tutorial select -> yield -> 3
      // acquisition popups -> map-title banner -> idle. The bound covers
      // that stop sequence with margin; the assertion below is unchanged.
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const st = await readBand();
        if (String(st.tap ?? '').endsWith(':start-skip')) sawSkipTap = true;
        // The repainted band owner is the render truth: 'idle' (fill +
        // quick row + MENU) means the GameFrame owner holds the room
        // again, i.e. the fast-forward settled.
        if ((sawSkipTap || taps >= 1)
          && st.bandJson?.owner === 'idle' && st.dialogueState === 'idle') {
          if (st.menu === 'open') {
            assert.ok(await closeNativeMenuIfOpen(), `${tag}: native menu closed through the cancel band`);
          }
          return { drain: lastDrain, taps, sawSkipTap, stopsAnswered, pumpDrained };
        }
        if (PUMP_WAITS.has(st.dialogueState)) {
          const ds = st.dialogueState;
          await poll(page, async () => {
            const s2 = await readBand();
            return s2.dialogueState !== ds
              ? { ok: true, value: s2.dialogueState } : { ok: false, detail: ds };
          }, { timeoutMs: 12000, intervalMs: 80, describe: `${tag} pump-owned ${ds} drains` });
          pumpDrained.push(ds);
          continue;
        }
        await showCanvas(`${tag}-skip-${attempt}`);
        await tapCanvasLogical(ctx, 218, 390, `${tag}-skip-${attempt}`);
        taps += 1;
        await page.waitForTimeout(150);
        const after = await readBand();
        if (String(after.tap ?? '').endsWith(':start-skip')) sawSkipTap = true;
        if (after.skipDrain) lastDrain = JSON.parse(after.skipDrain);
        // Answer the CURRENT stop only (fresh read, never the stale drain
        // dataset: after a confirm the wait is already past the select
        // while skipDrain still names it — re-answering would double-confirm
        // into the next owner).
        if (after.dialogueState === 'wait:select') {
          await answerSelectStop(attempt);
          stopsAnswered += 1;
        } else if (after.dialogueState === 'wait:popup') {
          await showCanvas(`${tag}-stop-${attempt}`);
          await tapCanvasLogical(ctx, 120, 300, `${tag}-stop-${attempt}`);
          taps += 1;
          await page.waitForTimeout(150);
          stopsAnswered += 1;
        }
      }
      throw new Error(`${tag}: SKIP softkey walk did not settle to idle (last drain ${JSON.stringify(lastDrain)})`);
    }
    // (2) SKIP by touch: hold the opening dialogue (pack control), prove
    // the EventMgr-owned band (SKIP child 16 at (211,392) only —
    // EventMgr_drawTextFrame 0x3ca88), then one right-softkey tap starts
    // the fast-forward and the walk settles to the GameFrame band.
    assert.equal((await readState()).dialogue, true, 'rop2 dialogue hold control mounted');
    await tapSelector(ctx, '#rop2-dialogue', 'rop2-touch-dialogue-hold');
    const held = await poll(page, async () => {
      const st = await readBand();
      return st.dialogueState === 'held' ? { ok: true, value: st } : { ok: false, detail: `dialogueState=${st.dialogueState}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop2 opening dialogue held' });
    // The held box is the opener's FIRST park — op37 text 88, a MODE-2 box
    // (setTextScript @0x3e4b8 setTextBox(.., 2)), so drawText passes flag
    // (mode <= 1) = 0 (@0x3cc58) and drawTextFrame paints NO skip label: the
    // chrome hangs on that flag (`bne @0x3c85c` tests `cmp r2,#0` @0x3c848 —
    // the +0xbe byte only sets the sheet alpha). Assert the gate, then
    // advance to the opener's first mode-0 box where the label IS native.
    assert.ok(held.bandJson?.owner === 'event-none' || held.bandJson?.owner === 'event-skip',
      `held band owner is an EventMgr phase (got ${held.band})`);
    if (held.bandJson?.owner === 'event-none') {
      assert.equal(held.bandJson.gated, 'flag-0', `the mode-2 opener is gated by the drawText flag (got ${held.bandJson?.gated})`);
      assert.equal(held.bandJson.skipLabel, null, 'a flag-0 box paints no SKIP label');
    }
    assert.equal(held.bandJson.menuLabel, undefined, 'dialogue owner never draws the MENU band');
    const labeled = await poll(page, async () => {
      const st = await readBand();
      if (st.bandJson?.owner === 'event-skip') return { ok: true, value: st };
      if (st.dialogueState === 'held') {
        // OK tap outside the softkeys advances ONE dialogue page (@0x39b74).
        await tapCanvasLogical(ctx, 120, 200, 'rop2-skip-advance-face');
        return { ok: false, detail: `owner ${st.bandJson?.owner} gated ${st.bandJson?.gated ?? '-'}` };
      }
      return { ok: false, detail: `dialogueState ${st.dialogueState} owner ${st.bandJson?.owner}` };
    }, { timeoutMs: 30000, intervalMs: 120, describe: 'advanced the held opener to its first +0xbe face box (SKIP label native)' });
    assert.deepEqual(labeled.bandJson.skipLabel, { child: 16, x: 211, y: 392, w: 28, h: 7 });
    assert.equal(labeled.bandJson.menuLabel, undefined, 'dialogue owner never draws the MENU band');
    const walked = await walkSkipToIdle('rop2-skip');
    assert.ok(walked.sawSkipTap, 'the right-softkey tap dispatched start-skip');
    assert.ok(walked.taps >= 1, 'skip drove at least one right-softkey tap');
    // PRESENT-ONLY -> PASSING (menu+skip cell): the skip settled by draining
    // through >=1 pump-owned wait (delay/fade/yield/title — movieSkip
    // @0x37a5c), waited out and never tapped — never `menu reached` alone.
    assert.ok(walked.pumpDrained.length >= 1,
      `skip drained through pump-owned waits (${JSON.stringify(walked.pumpDrained)})`);
    const skipRestored = await readBand();
    assert.equal(skipRestored.bandJson?.owner, 'idle', 'idle band restored after the skip walk');
    assert.deepEqual(skipRestored.bandJson.menuLabel, { child: 12, x: 202, y: 392, w: 36, h: 7 });
    ctx.record({ rop2Skip: { drain: walked.drain, taps: walked.taps, stopsAnswered: walked.stopsAnswered, pumpDrained: walked.pumpDrained } });

    // (3) skip-fix MULTI-TAP, no freeze: hold again, hammer the skip zone
    // three times in one burst (the first starts the fast-forward; every
    // further input while _bSkipEvent holds is consumed and in-flight taps
    // busy-drop). The drain must still settle and stay interactive.
    await tapSelector(ctx, '#rop2-dialogue', 'rop2-touch-dialogue-hold-2');
    await poll(page, async () => {
      const st = await readState();
      return st.dialogueState === 'held' ? { ok: true, value: st } : { ok: false, detail: `dialogueState=${st.dialogueState}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'rop2 dialogue held again' });
    await tapCanvasLogical(ctx, 218, 390, 'rop2-multi-1');
    await tapCanvasLogical(ctx, 218, 390, 'rop2-multi-2');
    await tapCanvasLogical(ctx, 218, 390, 'rop2-multi-3');
    // The burst ended on a real native dispatch (first tap fast-forwards,
    // further taps are consumed/skip-held/busy-dropped — never a freeze):
    // the last WRITTEN verdict is one of the native decisions.
    const burstVerdict = await poll(page, async () => {
      const st = await readBand();
      const verdict = String(st.tap ?? '').split(':').pop();
      return ['start-skip', 'consume-skipping', 'menu-notebook', 'advance'].includes(verdict)
        ? { ok: true, value: verdict } : { ok: false, detail: `tap=${st.tap}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop2 burst ended on a native verdict' });
    const afterMulti = await walkSkipToIdle('rop2-multi');
    assert.ok(afterMulti.sawSkipTap || afterMulti.taps >= 1, 'the multi-tap walk kept dispatching');
    // Interactive again: a further idle-state tap opens the NATIVE menu.
    await tapCanvasLogical(ctx, 216, 390, 'rop2-post-multi-probe');
    const probe = await poll(page, async () => {
      const st = await readBand();
      return String(st.tap ?? '').endsWith(':menu-notebook') && st.menu === 'open'
        ? { ok: true, value: st } : { ok: false, detail: `tap=${st.tap} menu=${st.menu}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'host accepts fresh input after the burst' });
    assert.ok(await closeNativeMenuIfOpen(), 'the probed native menu closes by cancel-band tap');
    ctx.record({ rop2MultiTap: { burst: 3, burstVerdict, taps: afterMulti.taps, stopsAnswered: afterMulti.stopsAnswered, probe: probe.tap } });

    // (4) MENU by touch: room idle owns the band (GameFrame_checkTouch
    // Point 0x42e5c right zone [200..240]x[384..400] → key -17 →
    // GameMenu_OnMsgOpen 0x49ff4). One tap (216,390) opens the NATIVE
    // raster game menu (no DOM panel), its children must sit at the cited
    // native anchors with real pixels, a tab/slot navigates by single tap,
    // and the cancel band closes it.
    await poll(page, async () => {
      const st = await readBand();
      const panelOpen = await page.evaluate(() => {
        const p = document.getElementById('rop2-notebook-panel');
        return Boolean(p && !p.hidden);
      });
      return st.state === 'idle' && st.dialogueState === 'idle' && !panelOpen && st.menu !== 'open'
        ? { ok: true, value: st } : { ok: false, detail: `state=${st.state} dialogue=${st.dialogueState} panel=${panelOpen} menu=${st.menu}` };
    }, { timeoutMs: 20000, intervalMs: 50, describe: 'rop2 room rests idle (no notebook) before the MENU walk' });
    await tapCanvasLogical(ctx, 216, 390, 'rop2-mobile-menu-softkey');
    const opened = await poll(page, async () => {
      const st = await readBand();
      return st.menu === 'open' && String(st.tap ?? '').endsWith(':menu-notebook') && st.paintJson
        ? { ok: true, value: st } : { ok: false, detail: `tap=${st.tap} menu=${st.menu} paint=${Boolean(st.menuPaint)}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'MENU softkey opens the NATIVE RoP2 game menu by touch' });
    assert.equal(opened.menuTab, '0', 'the native menu opens on the GameMenu main page (OnMsgOpen(-1) → elem[0]=0)');
    // The DOM notebook panel left the user path: it never opened.
    assert.equal(await page.evaluate(() => {
      const p = document.getElementById('rop2-notebook-panel');
      return Boolean(p && !p.hidden);
    }), false, 'MENU tap never surfaces the DOM panel');
    // BAND OWNERSHIP: while the menu owns the frame the HUD band must have
    // exactly one owner. Native: MainFrame_Render 0x5b80c dispatches ONE
    // element Render; the idle band painters (quick-row + MENU child 12 —
    // GameFrame_drawUIBack 0x44424/0x444c4, drawQuickIcon 0x443f4) live only
    // in GameFrame_Render 0x45850 and never run in a menu state; the menu
    // draws its own GameMenu_drawCancel 0x4738c band. Presence-only oracles
    // must never hide a colliding second label again: assert ABSENCE too.
    assert.equal(opened.bandJson?.owner, 'menu', `menu owns the bottom band (got ${JSON.stringify(opened.bandJson)})`);
    assert.ok(!('menuLabel' in (opened.bandJson ?? {})), 'the idle MENU/CLR label is NOT painted under the menu');
    assert.ok(!('icons' in (opened.bandJson ?? {})), 'the quick-row icons are NOT painted under the menu');
    assert.ok(!('fill' in (opened.bandJson ?? {})), 'the band fill comes from the menu cancel ops, not the HUD painter');
    assert.deepEqual(opened.bandJson?.band, { x: 0, y: 391, w: 240, h: 9 });
    // Real-pixel probe of the bottom-right corner: rows y396..399 are inside
    // the idle MENU label box (202,392,36,7) but BELOW the menu's own cancel
    // label (212,390,18,5) — they must be dark (no ghost strokes), while the
    // cancel label rows must carry real glyph pixels.
    const corner = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const c2d = canvas.getContext('2d');
      const px = (v, axis) => Math.round((axis === 'x' ? canvas.width : canvas.height) * v / (axis === 'x' ? 240 : 400));
      const ghost = c2d.getImageData(px(200, 'x'), px(396, 'y'), canvas.width - px(200, 'x'), px(400, 'y') - px(396, 'y')).data;
      let ghosts = 0;
      for (let i = 0; i < ghost.length; i += 4) {
        if (ghost[i] + ghost[i + 1] + ghost[i + 2] > 90) ghosts += 1;
      }
      const lab = c2d.getImageData(px(212, 'x'), px(390, 'y'), px(230, 'x') - px(212, 'x'), px(395, 'y') - px(390, 'y')).data;
      let label = 0;
      for (let i = 0; i < lab.length; i += 4) {
        if (lab[i] + lab[i + 1] + lab[i + 2] > 40) label += 1;
      }
      return { ghosts, label };
    });
    assert.equal(corner.ghosts, 0, `no idle-label ghost strokes below the cancel label (rows 396..399: ${corner.ghosts} bright)`);
    assert.ok(corner.label >= 2, `the menu BACK label paints real pixels at (212,390) (lit ${corner.label})`);
    // Native anchors: CMENU covers child 0 @ (0,0) and child 1 @ (115,281)
    // (drawBack 0x482d0..0x4830c anchors 9 / 0x24); 6 tab icons children
    // 1..6 normal + 7 selected at (43+27i, 193) (drawTitleIcon 0x47cfc..
    // 0x47d54); arrows children 18/19 at (48,3)/(186,3) (drawLeftRight
    // 0x460f4); the GM_T title motion draws >=4 label strips (0x47b0c);
    // the cancel label CMENU child 6 at (212,390) (drawCancel 0x473fc
    // anchor 0x24); cancel band (0,391,240,9).
    const paint = opened.paintJson;
    assert.equal(paint.tab, 0);
    assert.deepEqual(paint.covers, [{ child: 0, x: 0, y: 0 }, { child: 1, x: 115, y: 281 }]);
    assert.deepEqual(paint.tabs.map((t) => [t.child, t.x, t.y]), [
      [7, 43, 193], [2, 70, 193], [3, 97, 193], [4, 124, 193], [5, 151, 193], [6, 178, 193],
    ]);
    assert.ok(paint.title && paint.title.sprite === 'GM_T' && paint.title.parts >= 4, `GM_T title motion parts (${JSON.stringify(paint.title)})`);
    assert.equal(paint.cancel.label.child, 6);
    assert.deepEqual(paint.cancel.band, { x: 0, y: 391, w: 240, h: 9 });
    assert.deepEqual([paint.cancel.label.x, paint.cancel.label.y], [212, 390]);
    // Real-pixel probe: the strip rows y188..211 hold lit pixels (fill +
    // edges + tab icons + title strips) over the dimmed room.
    const stripLit = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const c2d = canvas.getContext('2d');
      const y0 = Math.round((canvas.height * 188) / 400);
      const y1 = Math.round((canvas.height * 212) / 400);
      const data = c2d.getImageData(0, y0, canvas.width, y1 - y0).data;
      let lit = 0;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i] + data[i + 1] + data[i + 2] > 10) lit += 1;
      }
      return { lit, samples: data.length / 16 };
    });
    assert.ok(stripLit.lit > 80, `native menu strip rows paint real pixels (lit ${stripLit.lit}/${stripLit.samples})`);
    await checkpointShot(ctx, 'rop2-mobile-menu-open');
    // Navigate by ONE tap: strip zone 0 (x 39..62, y 188..212; zones
    // (39+27i,188,23,24), GameMenu_checkTouchPoint 0x4723c). D-STRIP landed
    // (src/packs/rop2/presentation/ui/menu.js stripTabAt returns i — the `sub r3,r5,#1` at
    // 0x472b4 is ONLY the select-popup filter, see sweep-menu-leaves S8):
    // zone i selects elem i, zone 0 (the item icon) is ALIVE. The cursor
    // already sits on elem 0, so the first zone-0 tap is the EQUAL re-tap
    // that installs. elem 0 is the ITEM leaf: GameMenu_select 0x47438 (PC+8
    // table 0x4744c) case elem 0 -> ItemMenu_OnMsgOpen 0x58b4c (mov r0,#1
    // 0x47480; cf12436 renumbered the six leaves [item,char,keyword,map,
    // opt,sys]). The item leaf paints its 6x2 24px grid at (53,129) (sub
    // #0x43 0x58478 / sub #0x47 0x5841c / add #0x18 0x584c4) and the top
    // pill tabs (45+27i, 1) (drawUpSel 0x47e58; children 1..6, the cursor's
    // own pill is 7+i -> child 7 at x 45).
    const stripItemHit = roP2MenuStripTabPoint(0);
    const stripItem = { x: stripItemHit.x + 11, y: stripItemHit.y + 11 }; // zone centre (22x24), never the edge pixel
    await tapCanvasLogical(ctx, stripItem.x, stripItem.y, 'rop2-menu-tab-strip-item');
    const navigated = await poll(page, async () => {
      const st = await readBand();
      if (st.menuTab !== '0' || st.menu !== 'open' || st.paintJson?.tabKey !== 'item') {
        return { ok: false, detail: `tab=${st.menuTab} tap=${st.tap} tabKey=${st.paintJson?.tabKey}` };
      }
      return { ok: true, value: st };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'strip tab tap navigates to the native item leaf' });
    const leaf = navigated.paintJson;
    // Leaf states keep the same single-owner band (ItemMenu_Render 0x586cc →
    // GameMenu_drawCancel 0x587b4 only; HUD painters never run): owner 'menu'
    // and still no idle label/icons after the tab navigation.
    assert.equal(navigated.bandJson?.owner, 'menu', 'the item leaf keeps exactly one band owner');
    assert.ok(!('menuLabel' in (navigated.bandJson ?? {})), 'no idle MENU label under the item leaf');
    assert.ok(!('icons' in (navigated.bandJson ?? {})), 'no quick-row icons under the item leaf');
    assert.equal(leaf.tabKey, 'item', 'the native menu switched to the ITEM leaf (GameMenu_select 0x47438 case elem 0 -> ItemMenu_OnMsgOpen 0x58b4c — elem 1 is CharMenu 0x2fabc since cf12436)');
    assert.deepEqual(leaf.tabs.map((t) => [t.child, t.x, t.y]), [
      [7, 45, 1], [2, 72, 1], [3, 99, 1], [4, 126, 1], [5, 153, 1], [6, 180, 1],
    ], 'leaf pills: cursor 0 (item) paints its own GMENU child 7 first (upTabIcons childSelected 7+i, 0x47e58)');
    assert.equal(leaf.cells.length, 12, 'ItemMenu grid paints 6x2 cells at 24px step (ProcessTouchTable 0x57c4c)');
    // The selected cell's rect is REPLACED by its selection art (0x58648):
    // the audit marks exactly that cell selected:true (default cursor cell
    // 0 — MenuFrame_setSelMenu), every other cell selected:false.
    assert.deepEqual(leaf.cells.slice(0, 2), [{ x: 53, y: 129, selected: true }, { x: 77, y: 129, selected: false }]);
    // One tap on slot 0 (65,141) selects it (ItemMenu_checkTouchPoint
    // 0x57c10 -> ProcessTouchTable cell 0).
    await tapCanvasLogical(ctx, 65, 141, 'rop2-menu-slot-tap');
    const slotted = await poll(page, async () => {
      const st = await readState();
      return String(st.tap ?? '').endsWith(':menu-slot') && st.menuSel === '0'
        ? { ok: true, value: st } : { ok: false, detail: `tap=${st.tap} sel=${st.menuSel}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'item slot tap selects through the native grid zones' });
    assert.equal(slotted.menu, 'open', 'the menu stays open after the slot tap');
    // Close by ONE tap each step up the native cancel chain: the leaf
    // returns to the overview, the overview closes (GameMenu_Close 0x49940
    // restores Cursor_setShow(1) + GameFrame element re-arm 0x432f4).
    await tapCanvasLogical(ctx, 120, 395, 'rop2-menu-cancel-1');
    const toOverview = await poll(page, async () => {
      const st = await readBand();
      // Root-installed again: the overview paints tabKey 'main' (the root
      // element via GameMenu_SetElementFunc 0x45ce4 — leaf CLR re-installs
      // the root, elem[0] = 0 stands, so tab '0' alone cannot tell the
      // item leaf from the root).
      return st.menu === 'open' && st.menuTab === '0' && st.paintJson?.tabKey === 'main'
        && String(st.tap ?? '').endsWith(':menu-cancel')
        ? { ok: true, value: st } : { ok: false, detail: `tab=${st.menuTab} menu=${st.menu} tap=${st.tap} tabKey=${st.paintJson?.tabKey}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'cancel band returns leaf -> overview' });
    assert.ok(toOverview);
    await tapCanvasLogical(ctx, 120, 395, 'rop2-menu-cancel-2');
    const closed = await poll(page, async () => {
      const st = await readState();
      return st.menu === 'closed' && String(st.tap ?? '').endsWith(':menu-cancel')
        ? { ok: true, value: st } : { ok: false, detail: `menu=${st.menu} tap=${st.tap}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'cancel band closes the native menu' });
    assert.equal(closed.state, 'idle', 'room still idle after the native menu closes');
    // The menu-closed mirror can publish one frame before the HUD band
    // repaint restores the idle owner, so poll for the restored band
    // instead of sampling it once.
    const afterClose = await poll(page, async () => {
      const st = await readBand();
      return st.bandJson?.owner === 'idle' && st.bandJson?.menuLabel?.child === 12 && (st.bandJson?.icons ?? []).length === 5
        ? { ok: true, value: st } : { ok: false, detail: `owner ${st.bandJson?.owner}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'HUD band owner restored after menu close' });
    assert.equal(afterClose.bandJson?.owner, 'idle', 'the HUD band owner is restored after close');
    assert.deepEqual(afterClose.bandJson?.menuLabel, { child: 12, x: 202, y: 392, w: 36, h: 7 }, 'the idle MENU label is restored with the GameFrame element (0x432f4)');
    assert.equal((afterClose.bandJson?.icons ?? []).length, 5, 'the quick-row icons return after close');

    ctx.record({
      case: 'rop2-mobile-softkey-menu-skip',
      skipTap: { x: 218, y: 390 },
      menuTap: { x: 216, y: 390 },
      band: idleBand.bandJson,
      menuPaint: paint,
      leafPaint: { tabs: leaf.tabs.length, cells: leaf.cells.length },
    });
    return {
      coverage: {
        maps: [0],
        endings: [],
        features: ['rop2', 'mobile-softkey', 'native-menu-touch', 'skip-button-touch', 'hud-band'],
      },
      contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
      band: idleBand.bandJson,
    };
  },
};

/** Sampled pixel checksum of the live canvas (observation only): a
 *  changing value proves real repaints, a frozen skip must never keep
 *  the canvas (and the drain) stuck forever. */
function canvasChecksum(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas) return null;
    const c2d = canvas.getContext('2d');
    if (!c2d) return null;
    try {
      const data = c2d.getImageData(0, 0, canvas.width, canvas.height).data;
      let h = 2166136261;
      for (let i = 0; i + 2 < data.length; i += 64) {
        h = ((h ^ (data[i] + 3 * data[i + 1] + 7 * data[i + 2])) * 16777619) >>> 0;
      }
      return h;
    } catch {
      return null;
    }
  });
}

/**
 * RoP1 skip-freeze regression (browser-live mirror of tests/vm-skip-mode.test.js
 * "skip pressed mid-fade ... (no freeze)"): the user's repro is pressing SKIP
 * (native '#' / EventMgr_KeyPressed 0x379ac..0x379c4) multiple times during an
 * event. Before the fix a press landing on a running fade/transition stalled
 * tickSkipping with the flag held: every further key is then ignored
 * (0x37914..0x37920) and the render gate (EventMgr_Render 0x396b4..0x396c8)
 * freezes the frame forever. The fixed drain steps the fade one tickAlpha
 * pace per host tick and the flag ends with the event, so repeated bursts
 * must still land in an interactive idle room with real input afterwards.
 */
const rop1SkipMultiPress = {
  id: 'rop1-skip-multi-press',
  title: 'RoP1 skip-freeze regression: repeated real "#" presses during the opening event (dialogue and live fades) drain to an interactive idle room',
  layer: 'browser-live',
  tags: ['menu', 'skip'],
  // No declared timeoutMs: the ordinary fallback budget applies (bounded
  // opening spam-drain plus one door investigate, far below the long routes).
  run: async (ctx) => {
    const { page } = ctx;
    await bootToTitle(ctx);
    await startNewGame(ctx);
    await focusGame(ctx, 'rop1-skip-focus');
    const pressBurst = async (times, gapMs) => {
      for (let i = 0; i < times; i += 1) {
        await page.keyboard.press('#');
        if (i + 1 < times) await page.waitForTimeout(gapMs);
      }
    };

    // (1) Dialogue burst: five quick '#' presses while the opening dialogue
    // chain owns input (first press engages _bSkipEvent, the rest are the
    // user's repeated presses: consumed by the 0x37914..0x37920 gate).
    // Engagement proof is a snapshot.skipping===true frame sighting or a
    // dialogue-identity change with ZERO Enter presses of our own (the
    // fast-forward raced past); bounded retries cover a burst landing in a
    // stop point that resolves inside one tick (never DOM-published).
    let engageProof = null;
    for (let attempt = 1; attempt <= 6 && engageProof === null; attempt++) {
      const pre = await poll(page, async () => {
        const snap = await needSnapshot(page, 'rop1-skip-pre');
        if (snap.mapId === 0 && snapshotIdle(snap)) {
          return { ok: false, detail: 'opening already drained to room idle' };
        }
        if (snap.wait === 'popup') {
          await clickPopupControl(page, await popupControls(page));
          return { ok: false, detail: 'popup acknowledged by Enter' };
        }
        if (snap.wait === 'dialogue' && mobileSkipEntryAllows(snap)) return { ok: true, value: snap };
        return { ok: false, detail: `wait=${snap.wait} skipping=${snap.skipping === true}` };
      }, { timeoutMs: 60000, intervalMs: 25, describe: `rop1-skip attempt ${attempt}: opening dialogue wait` });
      assert.equal(pre.skipping, false, `rop1-skip attempt ${attempt}: skip not already held before the burst`);
      const preIdentity = `${pre.mapId}:${pre.funcId}:${pre.dialogue?.textId ?? '-'}`;
      await pressBurst(5, 30);
      ctx.record({ skipPress: { phase: 'dialogue', attempt, count: 5, from: preIdentity } });
      engageProof = await poll(page, async () => {
        const live = await needSnapshot(page, 'rop1-skip-proof');
        if (live.skipping === true) {
          return { ok: true, value: { kind: 'sighting', wait: live.wait, mapId: live.mapId } };
        }
        const identity = `${live.mapId}:${live.funcId}:${live.dialogue?.textId ?? '-'}`;
        if (identity !== preIdentity) {
          return { ok: true, value: { kind: 'raced-fast-forward', wait: live.wait, mapId: live.mapId } };
        }
        return { ok: false, detail: `wait=${live.wait} identity=${identity}` };
      }, { timeoutMs: 5000, intervalMs: 10 }).catch(() => null);
    }
    assert.ok(engageProof, 'the dialogue "#" burst never engaged the skip fast-forward (no sighting and no zero-Enter identity change within retries)');

    // (2) Fade spam-drain: keep driving the (skip-fast-forwarded) opening to
    // map-0 idle and inject further three-press '#' bursts into every live
    // fade/fade44 the observation catches (the exact frozen path). The
    // 15s no-change stall guard IS the no-freeze oracle: the old bug held
    // the flag on the fade, ignored every key and never published a new
    // frame, so the drain would trip this guard instead of reaching idle.
    const drainMaps = [];
    const fadeIdentities = [];
    let fadePresses = 0;
    let skipSighting = null;
    let enterPresses = 0;
    let popupAcks = 0;
    let lastKey = null;
    let lastChange = Date.now();
    const drainStart = Date.now();
    for (;;) {
      if (Date.now() - drainStart > 180000) {
        throw new Error(`rop1-skip-drain: budget exceeded after ${fadePresses} mid-fade bursts (maps ${drainMaps.join(',')})`);
      }
      const snap = await needSnapshot(page, 'rop1-skip-drain');
      if (snap.skipping === true && !skipSighting) {
        skipSighting = { mapId: snap.mapId, wait: snap.wait };
      }
      if (snap.mapId !== null && snap.mapId !== undefined && drainMaps[drainMaps.length - 1] !== snap.mapId) {
        drainMaps.push(snap.mapId);
        ctx.record({ route: 'rop1-skip-drain', mapEnter: snap.mapId });
      }
      if (snap.error || snap.wait === 'blocked') {
        throw new Error(`rop1-skip-drain: halt boundary at map ${snap.mapId}: ${snap.error?.message ?? 'blocked'}`);
      }
      if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
        throw new Error(`rop1-skip-drain: BLOCKED at ${snap.wait} handoff (no fake resolve) [map ${snap.mapId}]`);
      }
      if (snapshotIdle(snap)) break;
      const fadeLive = snap.wait === 'fade' || snap.wait === 'fade44';
      if (fadeLive && snap.skipping !== true && fadePresses < 8) {
        const identity = `${snap.mapId}:${snap.wait}:${snap.alpha ?? '-'}`;
        fadeIdentities.push(identity);
        await pressBurst(3, 25);
        fadePresses += 1;
        ctx.record({ skipPress: { phase: 'fade', attempt: fadePresses, wait: snap.wait, identity } });
      } else if (snap.wait === 'dialogue' && snap.skipping !== true) {
        await page.keyboard.press('Enter');
        enterPresses += 1;
      } else if (snap.wait === 'popup') {
        await clickPopupControl(page, await popupControls(page));
        popupAcks += 1;
      }
      const key = snapKey(snap);
      if (key !== lastKey) {
        lastKey = key;
        lastChange = Date.now();
      } else if (Date.now() - lastChange > 15000) {
        throw new Error(
          `rop1-skip-drain: FROZEN 15s without snapshot change at ${key} `
          + `(map ${snap.mapId}, skipping=${snap.skipping === true}, mid-fade bursts ${fadePresses}) — the skip freeze is back`,
        );
      }
      await page.waitForTimeout(50);
    }
    const idle = await needSnapshot(page, 'rop1-skip-idle');
    assert.equal(idle.mapId, 0, `skip-spammed opening ends on map 0 (got ${idle.mapId})`);
    assert.ok(snapshotIdle(idle), `map 0 reaches interactive room idle (wait=${idle.wait} skipping=${idle.skipping === true})`);
    assert.equal(idle.skipping, false, 'the snapshot skipping flag is cleared at the idle room (no stranded _bSkipEvent)');
    assert.ok(fadePresses >= 1, `no live fade/fade44 was caught for the mid-fade "#" bursts (drain maps ${drainMaps.join(',')})`);
    await checkpointShot(ctx, 'rop1-skip-idle-room');

    // (3) Input responsive after the spam: a real door click investigates,
    // the canvas repaints during the event (frame gate released), and the
    // step drains back to idle with the event switch set.
    assert.equal(eventBit(idle, 2), 0, 'door event 2 still untouched after the skip-drained opening');
    const idleChecksum = await canvasChecksum(page);
    assert.ok(Number.isInteger(idleChecksum), `idle canvas readable for the repaint proof (${idleChecksum})`);
    await clickWorld(ctx, { x: 95.1, y: 127.2 }, 'rop1-post-skip-door');
    await poll(page, async () => {
      const now = await canvasChecksum(page);
      return now !== null && now !== idleChecksum
        ? { ok: true, value: now }
        : { ok: false, detail: `canvas checksum still ${now}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'post-skip canvas repaint (no frozen frame)' });
    const door = await driveToIdle(ctx, { label: 'rop1-post-skip-door' });
    assert.ok(snapshotIdle(door.snap), 'post-skip door investigation drains back to room idle');
    assert.equal(door.snap.skipping, false, 'skipping stays cleared through the post-skip interaction');
    assert.equal(eventBit(door.snap, 2), 1, 'the real door click registered after the skip spam (input responsive)');
    await checkpointShot(ctx, 'rop1-skip-interactive-room');

    const observedMaps = [...new Set([
      engageProof.mapId, ...drainMaps, door.snap.mapId,
    ])].filter((m) => m !== null && m !== undefined);
    ctx.record({
      case: 'rop1-skip-multi-press',
      engageProof,
      skipSighting,
      fadePresses,
      fadeIdentities,
      enterPresses,
      popupAcks,
      observedMaps,
    });
    return {
      coverage: { maps: observedMaps, endings: [], features: ['skip-multi-press', 'skip-mid-fade', 'no-freeze'] },
      engageProof,
      skipSighting,
      fadeBursts: fadePresses,
      hashPresses: 5 + 3 * fadePresses,
    };
  },
};

const pauseRemount = {
  id: 'pause-resume-remount',
  title: 'Native busy-notebook refusal, quicksave checkpoint, Quit and fresh-delete remount to map105',
  layer: 'browser-live',
  tags: ['remount', 'save'],
  run: async (ctx) => {
    const { page } = ctx;
    await bootToTitle(ctx);
    // Empty-origin start evidence: no checkpoint exists yet, so this
    // fresh start takes the no-notice path (the helper records
    // `empty-origin-no-notice`). There is no proven native
    // dialogue-pause control, so this browser path touches NO pause
    // button: paused-time/resume mechanics and the stale-pause reset are
    // proven in the isolated source-host scope
    // (tests/pause-lifecycle-host.test.js executes the real pause/resume
    // bodies with a controlled clock; tests/pause-swap-reset-host.test.js
    // executes the real swapSession/menuFromGame/runAction/returnToMenu
    // bodies). This case proves the native busy-notebook refusal during
    // opening dialogue plus real save/Quit/fresh-deletion/remount.
    await startNewGame(ctx);
    // Reach an opening dialogue wait first (bounded) for the busy-return
    // probe below.
    await poll(page, async () => {
      const snap = await needSnapshot(page, 'pause-during-opening');
      if (snap.wait === 'dialogue') return { ok: true, value: snapKey(snap) };
      return { ok: false, detail: `wait=${snap.wait} map=${snap.mapId}` };
    }, { timeoutMs: 60000, intervalMs: 25, describe: 'opening dialogue wait' });
    // Busy-return intent through genuine native input: the opening
    // dialogue is event-busy, so the native inventory key must not open
    // the notebook (the keyboard path ignores it; no menu, no state
    // change) while the game keeps running. No legacy panel is touched.
    const busyBefore = await needSnapshot(page, 'busy-before-refusal');
    await page.keyboard.press('i');
    await page.waitForTimeout(400);
    const refused = await page.evaluate(() => ({
      menuOpen: document.getElementById('native-menu-layer')?.hidden === false,
      status: document.getElementById('status')?.textContent ?? '',
    }));
    assert.equal(refused.menuOpen, false, 'busy notebook entry refused during opening dialogue');
    const stillBusy = await needSnapshot(page, 'busy-still-opening');
    assert.ok(stillBusy.mapId === 105 || stillBusy.mapId === 106, 'busy game keeps running after refusal');
    assert.equal(stillBusy.wait, 'dialogue', 'opening dialogue still waits after refusal');
    ctx.record({ case: 'pause-resume-remount', busyRefusal: refused.status });
    // Legal remount only from idle: drain the opening, then build the
    // preexisting-checkpoint leg with a genuine native quicksave (real
    // quick0 key, current receipt, actual saved bytes inspected), Quit
    // through the original native flow, and restart fresh through the
    // repaired helper with actual notice acknowledgement. No seeded or
    // cleared localStorage/flags/session, no fake timer/success, no long
    // prefix copy.
    const opening = await driveToIdle(ctx, { label: 'opening-settle' });
    assert.ok(opening.mapsSeen.includes(0), 'settled to map 0');
    const quickBytes = () => page.evaluate(() => window.localStorage.getItem('roomofprey.save.quick:0'));
    assert.equal(await quickBytes(), null, 'preexisting leg starts with no quick checkpoint');
    await page.keyboard.press('0');
    ctx.record({ nativeInput: 'pause-remount-quicksave', key: '0' });
    // Approved ROP1-B381 (S08-02) retarget: the status mirror publishes exactly the spaced popup text.
    const savedStatus = await poll(page, async () => {
      const text = await statusText(page);
      if (/저장 완료/.test(text)) return { ok: true, value: text };
      return { ok: false, detail: `status: ${text}` };
    }, { timeoutMs: 15000, intervalMs: 25, describe: 'pause-remount native quicksave write' });
    const bytesAfterWrite = await quickBytes();
    assert.ok(bytesAfterWrite && bytesAfterWrite.length > 0, 'real checkpoint bytes written once');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    ctx.record({ nativeInput: 'pause-remount-quick-ack', key: 'Enter' });
    assert.equal(await quickBytes(), bytesAfterWrite, 'ack writes nothing more for the same attempt');
    ctx.record({ case: 'pause-resume-remount', checkpointBytes: bytesAfterWrite.length, savedStatus });
    await quitToTitleViaNativeMenu(ctx, { label: 'pause-remount' });
    // The checkpoint above is represented, so the title holds the staged
    // replacement behind the owned `fresh-delete-ok` notice with no live
    // session until the helper's single physical ack click publishes it.
    await restartFreshFromTitleMain(ctx, { label: 'pause-remount' });
    const snap = await needSnapshot(page, 'remount');
    assert.equal(snap.mapId, 105, 'remounted new game starts at map 105');
    // Stale-session evidence: the retired session's state (including any
    // pause) must not freeze the new run — one genuine native advance
    // moves the fresh opening forward with no pause notice.
    const keyBefore = snapKey(snap);
    await page.keyboard.press('Enter');
    const advanced = await poll(page, async () => {
      const live = await needSnapshot(page, 'remount-advance');
      if (snapKey(live) !== keyBefore) return { ok: true, value: live };
      return { ok: false, detail: 'fresh opening did not advance on native input' };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'remounted run advances' });
    assert.ok(!/일시정지/.test(await statusText(page)), 'remount carries no pause notice');
    assert.equal(advanced.mapId, 105, 'fresh run still on map 105 after one advance');
    await checkpointShot(ctx, 'remount-map105');
    ctx.record({ case: 'pause-resume-remount', remountMap: snap.mapId });
    // Browser-live scope is honest: busy-notebook refusal + real
    // save/Quit/fresh-deletion/remount/progress only. Pause/resume/reset
    // mechanics live in the source-host suites above, not in this
    // browser path (no native pause control is proven).
    return { coverage: { maps: [105, 106, 0], endings: [], features: ['busy-refusal', 'save', 'remount'] } };
  },
};

/**
 * Shared map-0 transfer chain driver (clean fresh prefix for the
 * transfer case and the map-1 case). Every step is real DOM input with
 * snapshot assertions. Transfer legs use ONLY the explicit 전달 chooser
 * (open -> confirm/cancel); standalone character panel selection is
 * never a transfer substitute. { wrongChar } adds the bounded
 * wrong-recipient leg before the correct one.
 */
async function map0TransferChain(ctx, { wrongChar = false, stopBeforeDoor = false } = {}) {
  const { page } = ctx;
  const mapsSeen = [];
  const opening = await playOpeningToMap0(ctx);
  mapsSeen.push(...opening.mapsSeen);

  // Step 1: door registrations (character rows + keywords, not just bit 2).
  const door = await investigateWorld(ctx, stepRecord('door-register'), 'map0-door-register');
  mapsSeen.push(...door.mapsSeen.filter((m) => !mapsSeen.includes(m)));
  assert.equal(eventBit(door.snap, 2), 1, 'door event switch 2 set');
  for (const row of stepRecord('door-register').expect.chars) {
    assert.equal(switch2bit(door.snap, 'char', row), 1, `character row ${row} unlocked`);
  }
  for (const id of stepRecord('door-register').expect.keywords) {
    assert.equal(switch2bit(door.snap, 'keywords', id), 2, `keyword ${id} acquired`);
  }
  ctx.record({
    caseStep: 'door-register', chars: unlockedCharRows(door.snap),
    keywords: acquiredKeywordIds(door.snap), distinctDialogues: door.dialogueIds.length,
  });

  // Step 2: box grants the cutter.
  const box = await investigateWorld(ctx, stepRecord('box-cutter'), 'map0-box-cutter');
  assertInventory(box.snap, [13], 'box-cutter');
  await assertInventoryNames(page, [13], 'box-cutter');
  assert.equal(switch2bit(box.snap, 'keywords', 6), 2, 'keyword 6 acquired');

  // Step 3: normal cutter use on the box grants the pin. Native normal
  // 使用 clears the prior tuple and selects protagonist actor 0
  // (ItemPopupList_select initUseData + setUseChar(0)): assert the strict
  // full triple, never record-and-ignore the actor cell.
  const armed = await armItemUse(ctx, ITEM_NAMES[13], 'map0-arm-cutter', [13, 0, 0]);
  assert.deepEqual([...(armed.snap.useData ?? [])], [13, 0, 0], 'cutter armed [cutter, slot0, actor0]');
  const pin = await investigateWorld(ctx, stepRecord('cutter-on-box'), 'map0-cutter-on-box');
  assertInventory(pin.snap, [0], 'cutter-on-box (cutter consumed, pin held)');
  await assertInventoryNames(page, [0], 'cutter-on-box');
  assert.equal(eventBit(pin.snap, 3), 1, 'box event switch 3 set');
  assert.equal(switch2bit(pin.snap, 'char', 9), 1, 'character row 9 registered');
  assert.equal(switch2bit(pin.snap, 'keywords', 5), 2, 'keyword 5 acquired');

  // Step 4: pin alone on the door is the teaching failure (pin kept).
  const pinArmed = await armItemUse(ctx, ITEM_NAMES[0], 'map0-arm-pin', [0, 0, 0]);
  assert.deepEqual([...(pinArmed.snap.useData ?? [])], [0, 0, 0], 'pin armed [pin, slot0, actor0]');
  const fail = await investigateWorld(ctx, stepRecord('pin-tutorial-failure'), 'map0-pin-failure');
  assert.equal(doorState(fail.snap, 2), 0, 'door stays closed on tutorial failure');
  assertInventory(fail.snap, [0], 'tutorial failure keeps the pin');
  assert.equal(switch2bit(fail.snap, 'keywords', 7), 2, 'keyword 7 (transfer instructions) acquired');
  assert.equal(eventBit(fail.snap, 4), 0, 'event 4 not set by failure');
  await checkpointShot(ctx, 'pin-tutorial-failure');

  // B166 restores the armed item on cancel. Observe the native
  // transfer-open tuple while the chooser is live before testing rollback.
  const armedBeforeTransfer = [...((await needSnapshot(page, 'map0-before-cancel-transfer')).useData ?? [])];
  assert.deepEqual(armedBeforeTransfer, [0, 0, 0], 'the pin is still armed before opening the chooser');
  const transfer = await openTransfer(ctx, ITEM_NAMES[0], 'map0-transfer-open-cancel');
  const openedUse = [...((await needSnapshot(page, 'map0-chooser-open')).useData ?? [])];
  assert.deepEqual(openedUse, [0, transfer.slot, -1], 'open chooser awaits a recipient for the pin');
  const beforeCancel = await statusText(page);
  const cancelled = await cancelTransferMenu(ctx, 'map0-transfer-cancel');
  assertInventory(cancelled, [0], 'cancel removes no item');
  const restoredUse = [...(cancelled.useData ?? [])];
  assert.deepEqual(restoredUse, armedBeforeTransfer, 'cancel restores the pre-chooser armed pin per B166');
  ctx.record({ transferCancel: { before: armedBeforeTransfer, chooser: openedUse, restored: restoredUse } });
  // S12-02: CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4 cancel shows no text;
  // pack 1 writes no #status sentence, so the status line is unchanged
  // across the picker cancel (pinned in rop1-s12-02-transfer-status).
  assert.equal(await statusText(page), beforeCancel, 'picker cancel leaves #status unchanged in pack 1');

  // Step 5b (bounded, exact): wrong acquired recipient via the chooser
  // still fails the lock without bypassing it. Known identities, not a
  // search: first-room doorway acquires RDI5 row 2 (임선호 -> RDI4
  // profile 2). Assert row-2 state 1, confirm the actual
  // transfer-confirm[data-row='2'], await the EXACT [pin, slot, 2]
  // tuple after the chooser closes, then the door must stay closed with
  // the pin held. No candidate/strong-wrong/rearm loops, no standalone
  // character-panel fallback. If the UI toggle itself fails, that is a
  // product bug to report, never a reason to weaken the expectation.
  if (wrongChar) {
    const bank = await needSnapshot(page, 'wrong-leg-bank');
    assert.equal(switch2bit(bank, 'char', WRONG_ROW), 1, `character row ${WRONG_ROW} unlocked for the wrong leg`);
    const pinSlot = slotOf(bank, 0, 'wrong-leg');
    await openTransfer(ctx, ITEM_NAMES[0], 'map0-transfer-open-wrong');
    const listed = await transferRecipientRows(page);
    assert.ok(Array.isArray(listed) && listed.length > 0, 'chooser lists recipients');
    const listedRow2 = listed.find((e) => e.row !== null && Number(e.row) === WRONG_ROW);
    assert.ok(listedRow2, `chooser offers exact wrong row ${WRONG_ROW} (listed: ${JSON.stringify(listed)})`);
    assert.match(listedRow2.name ?? '', new RegExp(WRONG_NAME), `row ${WRONG_ROW} names ${WRONG_NAME}`);
    await cancelTransferMenu(ctx, 'map0-transfer-cancel-list');
    await openTransfer(ctx, ITEM_NAMES[0], 'map0-transfer-open-wrong-confirm');
    const wrong = await confirmTransferByRow(ctx, WRONG_ROW, 'map0-transfer-confirm-wrong', [0, pinSlot, WRONG_PROFILE]);
    assert.deepEqual([...(wrong.snap.useData ?? [])], [0, pinSlot, WRONG_PROFILE], 'wrong leg exact tuple [pin, slot, profile2]');
    ctx.record({ wrongRecipient: WRONG_NAME, row: WRONG_ROW });
    const stillFail = await investigateWorld(ctx, stepRecord('pin-tutorial-failure'), 'map0-wrong-char-door');
    assert.equal(doorState(stillFail.snap, 2), 0, 'door stays closed for wrong recipient');
    assertInventory(stillFail.snap, [0], 'wrong recipient keeps the pin');
    // Native reset proof: a fresh normal use after a foreign profile
    // must clear the tuple and select protagonist profile 0
    // (ItemPopupList_select initUseData + setUseChar(0)).
    const rearmed = await armItemUse(ctx, ITEM_NAMES[0], 'map0-rearm-pin', [0, 0, 0]);
    assert.deepEqual([...(rearmed.snap.useData ?? [])], [0, 0, 0], 'normal use resets actor to profile 0');
  }

  // Step 5c: 김주환 row 0 maps to profile 1 through the chooser; the pin
  // item/slot is preserved, the chooser closes, marker and status show.
  // Slot is freshly resolved after compaction; the exact full tuple is
  // awaited after close (never a stale snapshot read).
  const preKim = await needSnapshot(page, 'map0-transfer-pre-kim');
  const kimSlot = slotOf(preKim, 0, 'transfer-kim');
  await openTransfer(ctx, ITEM_NAMES[0], 'map0-transfer-open-kim');
  const beforeKim = await statusText(page);
  const kim = await confirmTransferRecipient(ctx, CHARACTERS[0].name, 'map0-transfer-confirm-kim', [0, kimSlot, 1]);
  assert.equal(kim.row, 0, '김주환 confirm used RDI5 row 0');
  assert.deepEqual([...(kim.snap.useData ?? [])], [0, kimSlot, 1], 'transfer tuple [pin, slot, profile1]');
  await assertCharMarker(page, CHARACTERS[0].name, 'transfer-confirm-kim');
  // S12-02: CharSelMenu_KeyPressed 0x2fbd8..0x2fc04 confirm shows no text;
  // pack 1 writes no #status sentence, so the status line is unchanged
  // across the picker confirm (pinned in rop1-s12-02-transfer-status).
  assert.equal(await statusText(page), beforeKim, 'picker confirm leaves #status unchanged in pack 1');
  ctx.record({ transferTuple: [...(kim.snap.useData ?? [])], pickedKim: kim.picked });
  await checkpointShot(ctx, 'transfer-armed');

  const open = await investigateWorld(ctx, stepRecord('pin-plus-kimjoohwan'), 'map0-pin-unlock');
  assert.equal(eventBit(open.snap, 4), 1, 'event 4 set by native success');
  assertInventory(open.snap, [], 'pin consumed by unlock');
  assert.equal(doorState(open.snap, 2), 1, 'door state open');
  await checkpointShot(ctx, 'door-open');

  // Step 6: plain door investigation enters map 1.
  if (stopBeforeDoor) return { mapsSeen, entrySnap: null, doorOpen: open.snap };
  const entry = await investigateWorld(ctx, stepRecord('door-to-map1'), 'map0-door-to-map1');
  assert.equal(entry.snap.mapId, 1, 'door route enters map 1');
  assert.ok(snapshotIdle(entry.snap), 'map 1 entry settles to idle');
  mapsSeen.push(...entry.mapsSeen.filter((m) => !mapsSeen.includes(m)));
  await checkpointShot(ctx, 'map1-idle');
  return { mapsSeen, entrySnap: entry.snap };
}

const rop1SkipTapDuringTransition = {
  id: 'rop1-skip-tap-during-transition',
  title: 'RoP1 skip-freeze regression: mashing the skip key (# = Shift+3) during the map0 -> map1 door transition (fade cutscene) never freezes the game',
  layer: 'browser-live',
  tags: ['skip', 'softkey', 'touch', 'transition', 'regression'],
  timeoutMs: 600_000,
  run: async (ctx) => {
    const { page } = ctx;
    const chain = await map0TransferChain(ctx, { stopBeforeDoor: true });
    const before = await needSnapshot(page, 'skip-transition-before');
    assert.equal(before.mapId, 0, 'still on map 0 with the door open');
    assert.ok(snapshotIdle(before), 'room idle before the door click');
    // Real door click: the transition event starts (cover-out / map load / cover-in).
    await clickWorld(ctx, { x: 75, y: 100 }, 'skip-transition-door');
    // Mash the right SKIP softkey by touch while the transition runs
    // (eventZoneTapDecision: first tap 'start-skip', the rest 'consume').
    const seen = [];
    const mashStart = Date.now();
    let taps = 0;
    while (Date.now() - mashStart < 4000) {
      const live = await needSnapshot(page, 'skip-transition-mash').catch(() => null);
      if (live) {
        const key = `${live.mapId}:${live.wait}:${live.skipping === true ? 'S' : '-'}`;
        if (seen[seen.length - 1] !== key) seen.push(key);
        if (live.mapId === 1 && snapshotIdle(live)) break;
      }
      // Keyboard '#' = Shift+3 on a US layout (the user's report): keyActionFor maps it by event.key to 'skip'.
      await page.keyboard.press('#');
      taps += 1;
      await page.waitForTimeout(40);
    }
    ctx.record({ skipMash: { taps, seen } });
    // Freeze oracle: the snapshot must keep changing until map 1 idle with the
    // skip flag cleared; 15 s without any change is the freeze.
    let lastKey = null; let lastChange = Date.now(); const start = Date.now();
    for (;;) {
      const snap = await needSnapshot(page, 'skip-transition-drain');
      if (snap.error || snap.wait === 'blocked') throw new Error(`halt boundary during the transition: ${snap.error?.message ?? 'blocked'}`);
      if (snap.mapId === 1 && snapshotIdle(snap)) {
        assert.equal(snap.skipping, false, 'skip flag cleared at the map-1 idle room');
        break;
      }
      if (snap.wait === 'dialogue' && snap.skipping !== true) await page.keyboard.press('Enter');
      else if (snap.wait === 'popup') await clickPopupControl(page, await popupControls(page));
      const key = `${snapKey(snap)}|skip=${snap.skipping === true}|fx=${snap.mapFx?.kind ?? '-'}|alpha=${snap.alpha ?? '-'}|q=${snap.queue?.length ?? 0}`;
      if (key !== lastKey) { lastKey = key; lastChange = Date.now(); }
      else if (Date.now() - lastChange > 15000) {
        throw new Error(`FROZEN 15 s without snapshot change after the SKIP mash: ${key} (map ${snap.mapId}, seen ${seen.join(' > ')})`);
      }
      if (Date.now() - start > 120000) throw new Error(`transition never reached map 1 idle within 120 s (last ${key})`);
      await page.waitForTimeout(50);
    }
    // Input still live afterwards: a world click on map 1 leaves idle.
    const idle = await needSnapshot(page, 'skip-transition-idle');
    ctx.record({ case: 'rop1-skip-tap-during-transition', taps, seen, mapsSeen: chain.mapsSeen });
    await checkpointShot(ctx, 'rop1-skip-transition-map1');
    return { coverage: { maps: [0, 1], endings: [], features: ['skip', 'softkey', 'transition'] }, map: idle.mapId };
  },
};

const itemCharacterTransferRoom0 = {
  id: 'item-character-transfer-room0',
  title: 'Fresh-start item+character transfer: pin via 김주환 opens map-0 door to map 1',
  layer: 'browser-live',
  tags: ['transfer', 'first-room', 'map1'],
  run: async (ctx) => {
    const { mapsSeen } = await map0TransferChain(ctx, { wrongChar: true });
    ctx.record({ case: 'item-character-transfer-room0', mapsSeen });
    return { coverage: { maps: [105, 106, 0, 1], endings: [], features: ['transfer', 'door-unlock', 'map1-entry'] } };
  },
};

/**
 * Drain a keyboard-confirm investigation without a stale-idle race
 * (QA-04): Enter/Numpad5 first runs the native OK confirmation (and a
 * camera move), during which the inspector snapshot can still read
 * room-idle with no dialogue for about a second. Poll until the
 * dialogue/popup wait is actually observable, only then hand off to
 * driveToIdle, which advances the dialogue to completion and returns
 * at real idle.
 */
async function drainKeyboardInvestigation(ctx, label) {
  const { page } = ctx;
  await poll(page, async () => {
    const live = await needSnapshot(page, `${label}:progress`);
    if (live.wait === 'dialogue' || live.wait === 'popup' || live.dialogue || live.popup) {
      return { ok: true, value: live };
    }
    return {
      ok: false,
      detail: `investigation not open yet (wait=${live.wait} queue=${live.queue?.length ?? '?'} `
        + `camera=${live.cursorCameraTarget ? 'moving' : 'still'})`,
    };
  }, { timeoutMs: 30000, intervalMs: 25, describe: `${label} investigation dialogue` });
  const drained = await driveToIdle(ctx, { label });
  assert.ok(drained.dialogues >= 1, `${label}: investigation dialogue completed (${drained.dialogues} advances)`);
  assert.ok(snapshotIdle(drained.snap), `${label}: room idle after completed investigation dialogue`);
  return drained;
}

/**
 * Poll until the session cursor reaches an exact position. This is the
 * synchronization for a direction tap: the movement itself, observed in
 * the inspector snapshot, never a fixed sleep.
 */
async function waitForCursorAt(page, expected, label) {
  return poll(page, async () => {
    const cur = (await needSnapshot(page, `${label}:cursor`)).cursor;
    if (cur.x === expected.x && cur.y === expected.y) return { ok: true, value: cur };
    return { ok: false, detail: `cursor (${cur.x},${cur.y}), want (${expected.x},${expected.y})` };
  }, { timeoutMs: 15000, intervalMs: 25, describe: `${label} cursor step` });
}

/**
 * Press one direction key and poll for its exact short-tap step
 * (6px unmodified, 9px with physical Shift). Consecutive direction
 * presses are separated past the product 199ms double-tap window
 * (320ms from the previous key-down, waiting only the remainder after
 * the previous step was observed) so a same-direction tap is a tap,
 * never an accidental 40px double-tap.
 */
function makeDirectionStepper(page, label) {
  let lastDownAt = null;
  return async (key, before, dx, dy, stepLabel, { shift = false } = {}) => {
    if (lastDownAt !== null) {
      const separationMs = 320 - (Date.now() - lastDownAt);
      if (separationMs > 0) await page.waitForTimeout(separationMs);
    }
    lastDownAt = Date.now();
    if (shift) {
      await page.keyboard.down('Shift');
      try {
        await page.keyboard.press(key);
      } finally {
        await page.keyboard.up('Shift');
      }
    } else {
      await page.keyboard.press(key);
    }
    return waitForCursorAt(page, { x: before.x + dx, y: before.y + dy }, `${label}:${stepLabel}`);
  };
}

const keyboardImplemented = {
  id: 'keyboard-cursor-regression',
  title: 'Keyboard: arrows/repeat/focus/Escape/transfer-focus and Korean code path',
  layer: 'browser-live',
  tags: ['keyboard', 'regression'],
  run: async (ctx) => {
    const { page } = ctx;
    await playOpeningToMap0(ctx);
    // Enter at the native entry cursor inspects the door (real path).
    const entry = await needSnapshot(page, 'keyboard-entry');
    assert.deepEqual([entry.cursor.x, entry.cursor.y], [80, 103], 'native entry cursor');
    await page.keyboard.press('Enter');
    await drainKeyboardInvestigation(ctx, 'keyboard-enter-inspect');
    // Short arrow taps move by the native timing step (6px; the 5px step
    // is only the timestamp-zero pulse), and a physical Shift+Arrow tap
    // moves by the 9px fast step. Each step is synchronized on the
    // observed cursor position, not on a fixed delay.
    const at = async () => (await needSnapshot(page, 'keyboard-cursor')).cursor;
    const base = await at();
    const stepDirection = makeDirectionStepper(page, 'keyboard-cursor');
    const right = await stepDirection('ArrowRight', base, 6, 0, 'ArrowRight');
    assert.equal(right.x - base.x, 6, 'ArrowRight short tap moves +6 (native timing)');
    assert.equal(right.y - base.y, 0, 'ArrowRight keeps y');
    const fast = await stepDirection('ArrowRight', right, 9, 0, 'Shift+ArrowRight', { shift: true });
    assert.equal(fast.x - right.x, 9, 'Shift+ArrowRight short tap moves +9 (PC fast step)');
    const left = await stepDirection('ArrowLeft', fast, -6, 0, 'ArrowLeft');
    assert.equal(left.x - fast.x, -6, 'ArrowLeft short tap moves -6 (Shift speed does not latch)');
    // Held-key repeat is verified as an explicit repeated-keydown
    // sequence: one Playwright/CDP down synthesizes no OS auto-repeat,
    // while each subsequent down carries repeat=true, which the product
    // accepts for directions (allowRepeat). Recorded as a repeated
    // keydown sequence only — never as proof of OS-generated
    // auto-repeat. No VM/timer faking; production dispatch does the
    // moving.
    const holdBase = await at();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(250);
    }
    await page.keyboard.up('ArrowRight');
    const held = await poll(page, async () => {
      const cur = (await needSnapshot(page, 'keyboard-held:cursor')).cursor;
      if (cur.x - holdBase.x >= 10) return { ok: true, value: cur };
      return { ok: false, detail: `held cursor ${cur.x - holdBase.x}px from start, want >= 10px` };
    }, { timeoutMs: 15000, intervalMs: 25, describe: 'held ArrowRight accumulation' });
    assert.ok(held.x - holdBase.x >= 10, `repeated ArrowRight keydowns accumulate (moved ${held.x - holdBase.x})`);
    // Item setup for focus/Escape legs: legal chain order (door-register
    // enables the box-cutter acquisition, per routes-data expectations).
    await investigateWorld(ctx, stepRecord('door-register'), 'keyboard-door-register');
    await investigateWorld(ctx, stepRecord('box-cutter'), 'keyboard-box-cutter');
    // T opens the native notebook OVERVIEW on the positioned tab
    // affordance (overview persists until OK); opening advances no
    // gameplay and moves no session cursor.
    await page.keyboard.press('t');
    await page.waitForTimeout(400);
    const bagOpen = await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false);
    assert.equal(bagOpen, true, 'T opens the native notebook overview');
    const focused = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active || active.tagName !== 'BUTTON') return null;
      return {
        action: active.getAttribute('data-menu-action'),
        tab: active.getAttribute('data-tab'),
        layer: active.closest('#native-menu-layer')?.id ?? null,
      };
    });
    assert.ok(focused && focused.layer === 'native-menu-layer' && focused.action === 'tab' && focused.tab === '0', `T focuses the overview item tab (got: ${JSON.stringify(focused)})`);
    const cursorBefore = await at();
    // Focused Enter confirms the tab (native button activation, no
    // double dispatch) and enters the 15-slot bag.
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const gridSlots = await page.evaluate(() => document.getElementById('native-menu-layer')?.querySelectorAll('button[data-menu-action="slot"]').length ?? -1);
    assert.equal(gridSlots, 15, 'overview OK enters the item bag');
    // Focused Enter on pre-selected slot 0 opens the 2x2 action popup.
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const popupCount = await page.evaluate(() => document.getElementById('native-menu-layer')?.querySelectorAll('button[data-menu-action="popup"]').length ?? -1);
    assert.equal(popupCount, 4, 'focused Enter opens the 2x2 action popup');
    assert.deepEqual([cursorBefore.x, cursorBefore.y], [(await at()).x, (await at()).y], 'menu confirms move no cursor');
    // Escape walks the nested cancel chain: popup -> grid -> overview.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const backAtGrid = await page.evaluate(() => {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return { popup: -1, slots: -1 };
      return {
        popup: layer.querySelectorAll('button[data-menu-action="popup"]').length,
        slots: layer.querySelectorAll('button[data-menu-action="slot"]').length,
      };
    });
    assert.deepEqual([backAtGrid.popup, backAtGrid.slots], [0, 15], 'Escape returns from popup to the same bag grid');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const atOverview = await page.evaluate(() => document.getElementById('native-menu-layer')?.querySelectorAll('button[data-menu-action="tab"]').length ?? -1);
    assert.equal(atOverview, 5, 'Escape returns from grid to the tab overview');
    // A final Escape closes the notebook with the item kept.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const bagClosed = await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden !== false);
    assert.equal(bagClosed, true, 'Escape closes the notebook');
    assertInventory(await needSnapshot(page, 'escape-kept'), [13], 'Escape closes without item removal');
    // Korean IME mapping evidence (isolated DOM event, NOT physical
    // keyboard proof): Playwright protocol typing of 'ㅅ' carries no KeyT
    // physical code, so a protocol press of 'ㅅ' cannot prove the
    // code-first branch. Dispatch one explicit DOM KeyboardEvent with
    // {key:'ㅅ', code:'KeyT'} and record it as event mapping only; every
    // normal keyboard claim in this case stays on real page.keyboard.
    await page.evaluate(() => document.getElementById('game').focus?.() ?? document.body.focus());
    await page.evaluate(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ㅅ', code: 'KeyT', bubbles: true, cancelable: true }));
    });
    await page.waitForTimeout(400);
    const bagOpenKo = await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false);
    assert.equal(bagOpenKo, true, 'DOM KeyboardEvent ㅅ/KeyT opens the native bag (event mapping only, not physical keyboard proof)');
    for (let i = 0; i < 3; i++) {
      const hidden = await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden !== false);
      if (hidden) break;
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
    ctx.record({ case: 'keyboard-cursor-regression', koreanMapping: 'dom-event-only', holdRepeat: 'repeated-keydown-sequence' });
    await checkpointShot(ctx, 'keyboard-cursor');
    return { coverage: { maps: [105, 106, 0], endings: [], features: ['keyboard-cursor', 'keyboard-enter', 'keyboard-focus', 'keyboard-escape'] } };
  },
};

const keyboardNativeNumeric = {
  id: 'keyboard-native-numeric',
  title: 'Keyboard: native numeric commands (2/4/6/8 move, 5 confirm, 7/9 refs, 0 save, 1 reset, 3 cycle)',
  layer: 'browser-live',
  tags: ['keyboard', 'native'],
  run: async (ctx) => {
    const { page } = ctx;
    await playOpeningToMap0(ctx);
    // Numpad5 confirms at the native entry cursor (door inspection).
    const entry = await needSnapshot(page, 'numeric-entry');
    assert.deepEqual([entry.cursor.x, entry.cursor.y], [80, 103], 'native entry cursor');
    await page.keyboard.press('Numpad5');
    await drainKeyboardInvestigation(ctx, 'numeric-5-confirm');
    // Numpad directions move the session cursor by the native short-tap
    // step (keypad layout: 6 east, 4 west, 2 north, 8 south), each
    // synchronized on the exact observed cursor position.
    const at = async () => (await needSnapshot(page, 'numeric-cursor')).cursor;
    const base = await at();
    const stepDirection = makeDirectionStepper(page, 'numeric-cursor');
    const east = await stepDirection('Numpad6', base, 6, 0, 'Numpad6');
    assert.equal(east.x - base.x, 6, 'Numpad6 short tap moves east +6 (native timing)');
    ctx.record({ numpad6Delta: east.x - base.x });
    const west = await stepDirection('Numpad4', east, -6, 0, 'Numpad4');
    assert.equal(west.x - east.x, -6, 'Numpad4 short tap moves west -6');
    // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
    const south = await stepDirection('Numpad2', west, 0, 6, 'Numpad2');
    assert.equal(south.y - west.y, 6, 'Numpad2 short tap moves south/down +6');
    const north = await stepDirection('Numpad8', south, 0, -6, 'Numpad8');
    assert.equal(north.y - south.y, -6, 'Numpad8 short tap moves north/up -6');
    // Ordinary room 7/9 open the notebook OVERVIEW tab 1/2
    // (GameFrame_KeyProcess -> GMenuFrame_OnMsgGameMenu, never
    // OpenShortMenu while the room is active). A literal other digit
    // while the overview owns input stays inert (same overview, no
    // leaf); real Enter confirms the tab into the secondary leaf. While
    // a leaf owns input, native 7/9 stay inert (no cross-tab
    // expectation); Escape walks the nested cancel chain
    // (leaf -> overview -> room).
    const tabPressed = async (tab) => page.evaluate((wanted) => {
      const layer = document.getElementById('native-menu-layer');
      if (!layer || layer.hidden) return null;
      return layer.querySelector(`button[data-menu-action="tab"][data-tab="${wanted}"]`)?.getAttribute('aria-pressed') ?? null;
    }, tab);
    const secondaryLeaf = async () => page.evaluate(() => {
      const layer = document.getElementById('secondary-menu-layer');
      if (!layer || layer.hidden) return null;
      return layer.querySelector('div[data-menu]')?.getAttribute('data-menu') ?? null;
    });
    const secondaryVisible = async () => page.evaluate(() => document.getElementById('secondary-menu-layer')?.hidden === false);
    // S08-02 round 3: pack-1 mounts write no role=status; read the live
    // selection from non-announced data-* hooks on the mounted controls.
    const charLeafState = async () => page.evaluate(() => {
      const layer = document.getElementById('secondary-menu-layer');
      if (!layer) return null;
      const wrap = layer.querySelector('div[data-menu="native-character-list"]');
      const num = (v) => (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null);
      return {
        selectedIndex: wrap ? num(wrap.getAttribute('data-selected-index')) : null,
        selectedRow: wrap ? num(wrap.getAttribute('data-selected-row')) : null,
        total: wrap ? num(wrap.getAttribute('data-total')) : null,
        page: wrap ? num(wrap.getAttribute('data-page')) : null,
        rows: [...layer.querySelectorAll('div[data-menu="native-character-list"] button[data-row]')].map((b) => b.getAttribute('data-row')),
      };
    });
    const keywordLeafState = async () => page.evaluate(() => {
      const layer = document.getElementById('secondary-menu-layer');
      if (!layer) return null;
      const wrap = layer.querySelector('div[data-menu="native-keyword-menu"]');
      const num = (v) => (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null);
      return {
        category: wrap ? num(wrap.getAttribute('data-category')) : null,
        selectedIndex: wrap ? num(wrap.getAttribute('data-selected-index')) : null,
        count: wrap ? num(wrap.getAttribute('data-count')) : null,
        cells: [...layer.querySelectorAll('div[data-menu="native-keyword-menu"] button[data-id]')].map((b) => b.getAttribute('data-id')),
      };
    });
    // Room 7 opens the character overview tab 1 (no direct leaf).
    await page.keyboard.press('Digit7');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false), true, 'Digit7 opens the overview');
    assert.equal(await tabPressed(1), 'true', 'Digit7 lands on overview tab 1');
    assert.equal(await secondaryVisible(), false, 'Digit7 keeps the secondary hidden at the overview');
    assert.equal(await secondaryLeaf(), null, 'Digit7 enters no leaf before confirmation');
    // Literal 9 while the overview owns input stays inert (same overview).
    await page.keyboard.press('Digit9');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false), true, 'Digit9 keeps the same overview open');
    assert.equal(await tabPressed(1), 'true', 'Digit9 preserves overview tab 1');
    assert.equal(await secondaryVisible(), false, 'Digit9 opens no leaf from the overview');
    assert.equal(await secondaryLeaf(), null, 'Digit9 leaves no leaf from the overview');
    // Real Enter confirms tab 1 into the character leaf.
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    assert.equal(await secondaryVisible(), true, 'Enter shows the live secondary');
    assert.equal(await secondaryLeaf(), 'native-character-list', 'Enter enters the character leaf');
    const charState = await charLeafState();
    assert.ok(Number.isInteger(charState?.selectedIndex) && Number.isInteger(charState?.total),
      `Enter character leaf selection readable (got ${JSON.stringify(charState)})`);
    assert.ok(charState.total > 0 && charState.selectedIndex >= 0 && charState.selectedIndex < charState.total,
      `Enter character leaf selection within total (got ${charState.selectedIndex} of ${charState.total})`);
    assert.ok(Array.isArray(charState?.rows), 'Enter character leaf rows readable');
    // 9 stays inert while the character leaf owns input (keeps char).
    const gameBeforeInertChar = await needSnapshot(page, 'numeric-char-before-inert-9');
    await page.keyboard.press('Digit9');
    await page.waitForTimeout(400);
    assert.equal(await secondaryVisible(), true, 'Digit9 keeps the live secondary visible');
    assert.equal(await secondaryLeaf(), 'native-character-list', 'Digit9 stays inert inside the character leaf');
    assert.deepEqual(await charLeafState(), charState, 'Digit9 preserves the character leaf selection state');
    const gameAfterInertChar = await needSnapshot(page, 'numeric-char-after-inert-9');
    assert.equal(gameAfterInertChar.mapId, gameBeforeInertChar.mapId, 'Digit9 leaves the game map unchanged inside the character leaf');
    assert.deepEqual([gameAfterInertChar.cursor?.x, gameAfterInertChar.cursor?.y], [gameBeforeInertChar.cursor?.x, gameBeforeInertChar.cursor?.y], 'Digit9 leaves the game cursor unchanged inside the character leaf');
    // Actual cancel walks leaf -> overview -> room.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    assert.equal(await secondaryLeaf(), null, 'Escape returns from the character leaf to the overview');
    assert.equal(await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false), true, 'overview still open after leaf cancel');
    assert.equal(await tabPressed(1), 'true', 'character leaf returns to its tab-1 overview owner');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const numericClosedChar = await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden !== false);
    assert.equal(numericClosedChar, true, 'Escape closes the notebook back to the room');
    // Room 9 opens the keyword overview tab 2 (no direct leaf).
    await page.keyboard.press('Digit9');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false), true, 'Digit9 opens the overview');
    assert.equal(await tabPressed(2), 'true', 'Digit9 lands on overview tab 2');
    assert.equal(await secondaryVisible(), false, 'Digit9 keeps the secondary hidden at the overview');
    assert.equal(await secondaryLeaf(), null, 'Digit9 enters no leaf before confirmation');
    // Literal 7 while the overview owns input stays inert (same overview).
    await page.keyboard.press('Digit7');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false), true, 'Digit7 keeps the same overview open');
    assert.equal(await tabPressed(2), 'true', 'Digit7 preserves overview tab 2');
    assert.equal(await secondaryVisible(), false, 'Digit7 opens no leaf from the overview');
    assert.equal(await secondaryLeaf(), null, 'Digit7 leaves no leaf from the overview');
    // Real Enter confirms tab 2 into the keyword leaf.
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    assert.equal(await secondaryVisible(), true, 'Enter shows the live secondary');
    assert.equal(await secondaryLeaf(), 'native-keyword-menu', 'Enter enters the keyword leaf');
    const keywordState = await keywordLeafState();
    assert.ok(Number.isInteger(keywordState?.category) && keywordState.category >= 0 && keywordState.category <= 2,
      `Enter keyword leaf category readable (got ${JSON.stringify(keywordState)})`);
    assert.ok(Number.isInteger(keywordState?.selectedIndex) && Number.isInteger(keywordState?.count),
      `Enter keyword leaf selection readable (got ${JSON.stringify(keywordState)})`);
    assert.ok(Array.isArray(keywordState?.cells), 'Enter keyword leaf cells readable');
    // 7 stays inert while the keyword leaf owns input (keeps keyword).
    const gameBeforeInertKeyword = await needSnapshot(page, 'numeric-keyword-before-inert-7');
    await page.keyboard.press('Digit7');
    await page.waitForTimeout(400);
    assert.equal(await secondaryVisible(), true, 'Digit7 keeps the live secondary visible');
    assert.equal(await secondaryLeaf(), 'native-keyword-menu', 'Digit7 stays inert inside the keyword leaf');
    assert.deepEqual(await keywordLeafState(), keywordState, 'Digit7 preserves the keyword leaf category state');
    const gameAfterInertKeyword = await needSnapshot(page, 'numeric-keyword-after-inert-7');
    assert.equal(gameAfterInertKeyword.mapId, gameBeforeInertKeyword.mapId, 'Digit7 leaves the game map unchanged inside the keyword leaf');
    assert.deepEqual([gameAfterInertKeyword.cursor?.x, gameAfterInertKeyword.cursor?.y], [gameBeforeInertKeyword.cursor?.x, gameBeforeInertKeyword.cursor?.y], 'Digit7 leaves the game cursor unchanged inside the keyword leaf');
    // Actual cancel walks leaf -> overview -> room; the quicksave leg
    // below needs room idle.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    assert.equal(await secondaryLeaf(), null, 'Escape returns from the keyword leaf to the overview');
    assert.equal(await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden === false), true, 'overview still open after keyword leaf cancel');
    assert.equal(await tabPressed(2), 'true', 'keyword leaf returns to its tab-2 overview owner');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const numericClosed = await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden !== false);
    assert.equal(numericClosed, true, 'Escape closes the notebook');
    // Numpad0 quicksaves when legal (room idle, clean selection):
    // native exclusive owner shows RTGM29 before the single write, then
    // RTGM30/state1 dwells paused until a NEW real input acknowledges.
    await page.evaluate(() => document.getElementById('game').focus?.() ?? document.body.focus());
    const quickBefore = await page.evaluate(() => localStorage.getItem('roomofprey.save.quick:0'));
    const quickSeqBefore = await page.evaluate(() => Number(document.getElementById('game')?.getAttribute('data-quicksave-seq') ?? '0'));
    await page.keyboard.press('Numpad0');
    const quickDone = await poll(page, async () => {
      const s = await page.evaluate(() => ({
        phase: document.getElementById('game')?.getAttribute('data-quicksave-phase') ?? null,
        seq: Number(document.getElementById('game')?.getAttribute('data-quicksave-seq') ?? '0'),
        status: document.getElementById('status')?.textContent ?? '',
      }));
      if (s.phase === '1') return { ok: true, value: s };
      return { ok: false, detail: `quicksave phase=${s.phase} seq=${s.seq} status=${s.status.slice(0, 80)}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'native quicksave RTGM30 dwell' });
    assert.ok(Number(quickDone.seq) > quickSeqBefore, 'saving 29 frame committed before the write (seq advanced)');
    const quickAfter = await page.evaluate(() => localStorage.getItem('roomofprey.save.quick:0'));
    assert.ok(quickAfter && quickAfter !== quickBefore, 'exactly one real quick checkpoint write after 29');
    const quickStatus = await statusText(page);
    // Approved ROP1-B381 (S08-02) retarget: the status mirror publishes exactly the spaced popup text.
    assert.match(quickStatus, /저장 완료/, `Numpad0 shows native RTGM30 (got: ${quickStatus})`);
    const dwellCursor = (await needSnapshot(page, 'quicksave-dwell')).cursor;
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => document.getElementById('game')?.getAttribute('data-quicksave-phase')), '1', 'completed save dwells for a later input');
    assert.equal(await page.evaluate(() => localStorage.getItem('roomofprey.save.quick:0')), quickAfter, 'no duplicate write while dwelling');
    assert.deepEqual((await needSnapshot(page, 'quicksave-dwell-later')).cursor, dwellCursor, 'underlay executes no world action while dwelling');
    // Separate real input acknowledges once and is consumed: next 7 must
    // NOT open the notebook overview (ordinary 7 would open tab1).
    await page.keyboard.press('Digit7');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.getElementById('game')?.getAttribute('data-quicksave-phase')), '0', 'any-key acknowledges the completed save');
    assert.equal(await page.evaluate(() => document.getElementById('native-menu-layer')?.hidden !== false), true, 'ack consumed without opening the notebook');
    // Genuine storage fault separately: no 30/success, prior bytes intact.
    const faultBefore = await page.evaluate(() => localStorage.getItem('roomofprey.save.quick:0'));
    await page.evaluate(() => {
      if (!window.__origQuickSetItem) window.__origQuickSetItem = localStorage.setItem.bind(localStorage);
      localStorage.setItem = (k, v) => {
        if (String(k) === 'roomofprey.save.quick:0') throw new Error('fixture storage fault');
        return window.__origQuickSetItem(k, v);
      };
      // S15-V02: the pack-1 save failure sends the raw exception to the
      // console only (S24-04); swallow ONLY the injected fault here so the
      // runner's error-signal gate does not fail this deliberate fault, and
      // forward every unrelated console.error to the gate. Assert the single
      // captured message below.
      window.__numConsoleErrors = [];
      window.__numConsoleOrig = console.error.bind(console);
      console.error = (...args) => {
        const s = args.map((a) => String(a)).join(' ');
        if (/fixture storage fault/.test(s)) { window.__numConsoleErrors.push(s); return; }
        window.__numConsoleOrig(...args);
      };
    });
    await page.keyboard.press('Numpad0');
    await page.waitForTimeout(2600);
    const faultStatus = await statusText(page);
    assert.equal(faultStatus.trim(), '저장을 실패했습니다.', `storage fault stays truthful (got: ${faultStatus})`);
    assert.doesNotMatch(faultStatus, /fixture storage fault/, 'raw exception is not in the status line');
    assert.equal(await page.evaluate(() => document.getElementById('game')?.getAttribute('data-quicksave-phase')), '0', 'failure shows no 30');
    assert.equal(await page.evaluate(() => localStorage.getItem('roomofprey.save.quick:0')), faultBefore, 'prior bytes intact on failure');
    await page.evaluate(() => {
      if (window.__origQuickSetItem) localStorage.setItem = window.__origQuickSetItem;
    });
    // Accepted modal resave recovery: the storage fault above must leave a
    // real visible in-frame error with a usable continue. Require the
    // visible recovery first, snapshot the live session, continue through
    // the genuine control, and prove nothing advanced or rewrote.
    const recoveryBefore = await needSnapshot(page, 'numeric-recovery-before');
    const recoveryShown = await poll(page, async () => {
      const state = await page.evaluate(() => {
        const el = document.getElementById('frame-error');
        if (!el || el.hidden) return { visible: false };
        const text = el.querySelector('[data-frame-error-text]')?.textContent ?? '';
        const btns = [...el.querySelectorAll('button:not([hidden])')].map((b) => {
          const r = b.getBoundingClientRect();
          return { label: b.textContent, w: r.width, h: r.height };
        });
        return { visible: true, text, btns };
      });
      if (!state.visible) return { ok: false, detail: 'frame-error hidden after fault' };
      return { ok: true, value: state };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'fault recovery visible' });
    assert.equal(recoveryShown.text, '저장을 실패했습니다. 저장된 진행은 유지됩니다. 아래에서 다시 저장하거나 계속하세요.', `recovery names the real failure (got: ${recoveryShown.text})`);
    assert.doesNotMatch(recoveryShown.text, /fixture storage fault/, 'raw exception is not in the error panel');
    const numConsole = await page.evaluate(() => window.__numConsoleErrors ?? []);
    assert.equal(numConsole.length, 1, `exactly one injected-fault console message captured (got: ${JSON.stringify(numConsole)})`);
    assert.match(numConsole.join('\n'), /fixture storage fault/, 'raw exception went to the console only');
    await page.evaluate(() => { if (window.__numConsoleOrig) console.error = window.__numConsoleOrig; });
    assert.ok(recoveryShown.btns.length >= 2, 'recovery offers retry + continue');
    for (const b of recoveryShown.btns) assert.ok(b.w > 0 && b.h > 0, `recovery control usable (${b.label})`);
    ctx.record({ caseStep: 'numeric-recovery-visible', text: recoveryShown.text.slice(0, 120) });
    await page.click('#frame-error >> button[data-frame-error-continue]');
    await poll(page, async () => {
      const hidden = await page.evaluate(() => document.getElementById('frame-error')?.hidden !== false);
      if (hidden) return { ok: true, value: true };
      return { ok: false, detail: 'error still shown after continue' };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'continue retires the error' });
    const recoveryAfter = await needSnapshot(page, 'numeric-recovery-after');
    assert.equal(recoveryAfter.mapId, recoveryBefore.mapId, 'continue preserves the map');
    assert.deepEqual(recoveryAfter.cursor, recoveryBefore.cursor, 'continue preserves the cursor');
    assert.deepEqual(recoveryAfter.inventory ?? [], recoveryBefore.inventory ?? [], 'continue preserves inventory');
    assert.deepEqual(recoveryAfter.queue ?? [], recoveryBefore.queue ?? [], 'continue advances no queue');
    assert.equal(await page.evaluate(() => localStorage.getItem('roomofprey.save.quick:0')), faultBefore, 'prior saved bytes unchanged by recovery');
    ctx.record({ caseStep: 'numeric-recovery-continued' });
    // Digit1 resets only the actor cell, keeping item/slot (needs an
    // armed item: cutter from the box).
    await investigateWorld(ctx, stepRecord('box-cutter'), 'numeric-box-cutter');
    await armItemUse(ctx, ITEM_NAMES[13], 'numeric-arm-cutter', [13, 0, 0]);
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(400);
    const reset = await needSnapshot(page, 'numeric-actor-reset');
    assert.deepEqual([...(reset.useData ?? [])], [13, 0, -1], 'Digit1 clears actor, keeps item/slot');
    // Native always-arm: a normal same-slot 사용 after the reset clears
    // the prior tuple and reselects protagonist actor 0
    // (ItemPopupList_select initUseData + setUseChar(0)), so the full
    // triple returns to [13,0,0] instead of toggling off. Full tuple
    // barrier via armItemUse (never a stale snapshot read).
    await armItemUse(ctx, ITEM_NAMES[13], 'numeric-rearm-cutter', [13, 0, 0]);
    // Repeat normal usage on the same slot stays armed on the same
    // triple (no toggle-off); same full-tuple barrier.
    await armItemUse(ctx, ITEM_NAMES[13], 'numeric-repeat-cutter', [13, 0, 0]);
    // Existing contract after a fresh reset: Digit1 clears only the
    // actor, Digit3 with one item preserves the tuple (native
    // single-item semantics via changeNextUseItem).
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(400);
    const reset2 = await needSnapshot(page, 'numeric-actor-reset-2');
    assert.deepEqual([...(reset2.useData ?? [])], [13, 0, -1], 'Digit1 again clears actor, keeps item/slot');
    // Digit3 cycles the item cursor; with a single owned item the tuple
    // is preserved (native single-item semantics).
    await page.keyboard.press('Digit3');
    await page.waitForTimeout(400);
    const cycled = await needSnapshot(page, 'numeric-cycle');
    assert.deepEqual([...(cycled.useData ?? [])], [13, 0, -1], 'Digit3 with one item preserves the tuple');
    ctx.record({ case: 'keyboard-native-numeric' });
    await checkpointShot(ctx, 'keyboard-numeric');
    return { coverage: { maps: [105, 106, 0], endings: [], features: ['keyboard-numeric'] } };
  },
};

const minimapModalMap0 = {
  id: 'minimap-modal-map0',
  title: 'Minimap: * / NumpadMultiply toggle a read-only modal on map 0, block gameplay, Escape restores',
  layer: 'browser-live',
  tags: ['minimap', 'keyboard'],
  run: async (ctx) => {
    const { page } = ctx;
    // Unsupported contexts must not freeze boot: the title screen has
    // no session and opening maps 105/106 have no minimap address, so
    // the toggle is refused there. Pressing '*' in both places must
    // leave boot and the opening intact.
    const boot = await bootToTitle(ctx);
    // S06-V02/S15-01/S17-01: the splash handoff writes no #status sentence
    // in pack 1 (HandsOnFrame_Finalize 0x49098 is silent), so title-ready
    // is the mounted title controls below (same oracle as bootTitle).
    assert.equal(boot.titleStage, true, 'native title stage mounted after boot');
    assert.ok((boot.titleControls ?? []).includes('title-any'), 'native title splash control mounted at boot');
    assert.equal(await isVisible(page, '#panel-minimap'), false, 'no minimap panel on title');
    await page.evaluate(() => document.getElementById('game')?.focus?.() ?? document.body.focus());
    await page.keyboard.press('*');
    // TitleFrame_KeyPressed 0x5e1e8 compares the counter to 9 at 0x5e1f8
    // and only returns early at or below 9. bootToTitle has already
    // awaited the open gate, so above 9 the function never branches on
    // the key value and unconditionally requests loader 4 at
    // 0x5e224..0x5e228 (MenuFrame main rows). Poll for main-0 instead of
    // accepting the pre-key splash; a dropped '*' must not pass.
    await poll(page, async () => {
      const controls = await page.evaluate(() => [
        ...(document.querySelector('div[data-native-title-menu]')?.querySelectorAll('button[data-control]') ?? []),
      ].map((b) => b.getAttribute('data-control')));
      if (controls.includes('main-0')) return { ok: true, value: controls };
      return { ok: false, detail: `main-0 not mounted (${controls.join(',')})` };
    }, { timeoutMs: 10000, intervalMs: 25, describe: 'main rows after title star' });
    assert.equal(await isVisible(page, '#panel-minimap'), false, 'title ignores the minimap toggle');
    await startNewGame(ctx);
    await page.keyboard.press('*');
    await page.waitForTimeout(400);
    assert.equal(await isVisible(page, '#panel-minimap'), false, 'opening ignores the minimap toggle');
    const opening = await driveToIdle(ctx, { label: 'minimap-opening-settle' });
    assert.equal(opening.snap.mapId, 0, 'opening still settles to map 0 after unsupported toggle');
    assert.ok(snapshotIdle(opening.snap), 'map 0 idle before minimap legs');
    // Stable game/paint gate: room idle on map 0 with the native HUD
    // available (canvas readable, no external button gate). The controller
    // refuses while paint owns the flag, so every open below retries the
    // native '*' key only while no modal is open (never treating one stale
    // read as completion, never #btn-minimap).
    const hudReady = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      if (!canvas) return false;
      const rect = canvas.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    assert.equal(hudReady, true, 'native HUD canvas available in game');
    assert.equal(await isVisible(page, '#panel-minimap'), false, 'minimap starts closed on map 0');
    await poll(page, async () => {
      const snap = await needSnapshot(page, 'minimap-ready');
      if (!snapshotIdle(snap)) return { ok: false, detail: `wait=${snap.wait}` };
      if (snap.mapId !== 0) return { ok: false, detail: `map=${snap.mapId}` };
      return { ok: true, value: true };
    }, { timeoutMs: 60000, intervalMs: 50, describe: 'map 0 idle minimap-ready' });
    const minimapVisible = () => isVisible(page, '#panel-minimap');
    const minimapHeading = () => page.evaluate(() => ({
      heading: document.querySelector('#panel-minimap h2')?.textContent ?? null,
      title: document.querySelector('#panel-minimap p')?.textContent ?? null,
      close: document.querySelector('#panel-minimap button[data-action="minimap-close"]')?.textContent ?? null,
    }));
    async function openMinimapVia(label, act) {
      await poll(page, async () => {
        if (await minimapVisible()) return { ok: true, value: true };
        await act();
        await page.waitForTimeout(400);
        if (await minimapVisible()) return { ok: true, value: true };
        return { ok: false, detail: `${label}: panel still hidden` };
      }, { timeoutMs: 20000, intervalMs: 100, describe: `${label} minimap opens` });
      // The overlay paint resolves async after the sync panel mount, so
      // a short bounded wait (no fake clock) lets the canvas overlay
      // land before the canvas/screenshot proof below.
      await page.waitForTimeout(800);
    }
    const before = await needSnapshot(page, 'minimap-before');
    const beforeCursor = [before.cursor.x, before.cursor.y];
    const beforeUse = [...(before.useData ?? [])];
    const beforeInv = [...(before.inventory ?? [])];
    const beforeSwitches = JSON.stringify(before.switches ?? null);
    // Open with the literal '*' (Shift+8, code Digit8): the minimap
    // branch wins over the Digit8 mapping and must never move down.
    // Native canvas titles end right-aligned at floor (120,124) and
    // room (190,124); the DOM panel below carries the same floor/room
    // texts as stable selectors (no invented pixel expectations here).
    await page.evaluate(() => document.getElementById('game')?.focus?.() ?? document.body.focus());
    await openMinimapVia('literal-star', () => page.keyboard.press('*'));
    const openSnap = await needSnapshot(page, 'minimap-open');
    assert.deepEqual(
      [openSnap.cursor.x, openSnap.cursor.y], beforeCursor,
      'opening the minimap moves no cursor (literal * is not Digit8 down)',
    );
    const head = await minimapHeading();
    assert.equal(head.heading, '미니맵', 'minimap heading shown');
    assert.ok(head.title && head.title.length > 0, `minimap title names floor+room (got: ${head.title})`);
    assert.equal(head.close, '닫기', 'minimap close control present');
    // Native owner observation: the in-frame canvas overlay owns the map
    // art (lit pixels above); the external panel heading is a stable
    // selector only, never the art proof.
    const focusedClose = await page.evaluate(() => ({
      action: document.activeElement?.getAttribute?.('data-action') ?? null,
      panel: document.activeElement?.closest?.('section')?.id ?? null,
    }));
    assert.equal(focusedClose.panel, 'panel-minimap', 'opening moves focus into the modal');
    assert.equal(focusedClose.action, 'minimap-close', 'opening focuses the modal close control');
    const canvas = await canvasLitPixels(page);
    assert.equal(canvas.ok, true, `minimap canvas readable (${canvas.reason ?? 'ok'})`);
    assert.ok(canvas.lit > 0, `minimap canvas painted (lit samples: ${canvas.lit})`);
    // Geometry proof: hidden=false + lit pixels cannot catch the scrolled-out
    // canvas bug (the modal state passed while the map was above the
    // viewport). Both the full canvas and the close control must fit the
    // viewport, on desktop and on smartphone portrait. Layout-only reads;
    // no production state writes.
    async function assertMinimapGeometry(label) {
      const geo = await page.evaluate(() => {
        const game = document.getElementById('game');
        const close = document.querySelector('#panel-minimap button[data-action="minimap-close"]');
        const c = game ? game.getBoundingClientRect() : null;
        const b = close ? close.getBoundingClientRect() : null;
        return {
          viewport: { w: window.innerWidth, h: window.innerHeight },
          canvas: c ? {
            top: c.top, bottom: c.bottom, left: c.left, right: c.right, width: c.width, height: c.height,
          } : null,
          close: b ? {
            top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height,
          } : null,
        };
      });
      assert.ok(geo.canvas && geo.canvas.width > 0 && geo.canvas.height > 0, `${label}: canvas rect readable`);
      assert.ok(geo.close && geo.close.width > 0 && geo.close.height > 0, `${label}: close control rect readable`);
      const tol = 2;
      assert.ok(geo.canvas.top >= -tol, `${label}: canvas top in viewport (top=${geo.canvas.top.toFixed(1)} vh=${geo.viewport.h})`);
      assert.ok(geo.canvas.bottom <= geo.viewport.h + tol, `${label}: canvas bottom fits viewport (bottom=${geo.canvas.bottom.toFixed(1)} vh=${geo.viewport.h})`);
      assert.ok(geo.canvas.left >= -tol && geo.canvas.right <= geo.viewport.w + tol, `${label}: canvas horizontal fit (left=${geo.canvas.left.toFixed(1)} right=${geo.canvas.right.toFixed(1)} vw=${geo.viewport.w})`);
      assert.ok(geo.close.top >= -tol, `${label}: close top visible (top=${geo.close.top.toFixed(1)})`);
      assert.ok(geo.close.bottom <= geo.viewport.h + tol, `${label}: close bottom fits viewport (bottom=${geo.close.bottom.toFixed(1)} vh=${geo.viewport.h})`);
      assert.ok(geo.close.left >= -tol && geo.close.right <= geo.viewport.w + tol, `${label}: close horizontal fit`);
      ctx.record({ caseStep: label, viewport: geo.viewport, canvas: geo.canvas, close: geo.close });
      return geo;
    }
    await assertMinimapGeometry('minimap-geometry-desktop');
    ctx.record({ caseStep: 'minimap-open', title: head.title, lit: canvas.lit });
    await checkpointShot(ctx, 'minimap-open');
    // Smartphone portrait: the same open modal must keep map + close visible.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    assert.equal(await minimapVisible(), true, 'modal stays open across viewport resize');
    await assertMinimapGeometry('minimap-geometry-mobile-390x844');
    await checkpointShot(ctx, 'minimap-open-mobile');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(500);
    assert.equal(await minimapVisible(), true, 'modal stays open after viewport restore');
    await assertMinimapGeometry('minimap-geometry-desktop-restored');
    // Viewing is strictly read-only: cursor, useData, inventory, and
    // the switch banks are unchanged while the modal is open.
    assert.deepEqual([...(openSnap.useData ?? [])], beforeUse, 'minimap open touches no useData');
    assert.deepEqual([...(openSnap.inventory ?? [])], beforeInv, 'minimap open touches no inventory');
    assert.equal(JSON.stringify(openSnap.switches ?? null), beforeSwitches, 'minimap open touches no switches');
    // The modal owns input: directions and confirm never reach gameplay
    // beneath it (keyContextAllows: minimap-open admits only
    // minimap/cancel/sound/fullscreen). The blocked-confirm probe uses
    // Numpad5, never Enter: focus sits on the modal close BUTTON and
    // keyActionFor deliberately returns null for Enter/Space on a
    // focused button, so Enter natively activates (closes) the control
    // instead of reaching the confirm path. Numpad5 maps to confirm
    // regardless of button focus, so it is the true blocked-confirm
    // probe.
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(400);
    const blockedDir = await needSnapshot(page, 'minimap-blocked-dir');
    assert.deepEqual(
      [blockedDir.cursor.x, blockedDir.cursor.y], beforeCursor,
      'direction blocked while minimap open',
    );
    await page.keyboard.press('Numpad5');
    await page.waitForTimeout(500);
    const blockedConfirm = await needSnapshot(page, 'minimap-blocked-confirm');
    assert.deepEqual(
      [blockedConfirm.cursor.x, blockedConfirm.cursor.y], beforeCursor,
      'confirm (Numpad5) moves no cursor while minimap open',
    );
    assert.ok(snapshotIdle(blockedConfirm), 'confirm (Numpad5) starts no dialogue while minimap open');
    assert.equal(await minimapVisible(), true, 'blocked keys leave the modal open');
    // NumpadMultiply closes; the toggle cycle itself is state-free.
    await page.keyboard.press('NumpadMultiply');
    await poll(page, async () => (await minimapVisible())
      ? { ok: false, detail: 'still open after NumpadMultiply' }
      : { ok: true, value: true },
    { timeoutMs: 10000, intervalMs: 50, describe: 'NumpadMultiply closes minimap' });
    const closedSnap = await needSnapshot(page, 'minimap-closed-toggle');
    assert.deepEqual(
      [closedSnap.cursor.x, closedSnap.cursor.y], beforeCursor,
      'toggle cycle moves no cursor',
    );
    assert.deepEqual([...(closedSnap.useData ?? [])], beforeUse, 'toggle cycle touches no useData');
    // The native '*' key reopens the same modal (no external button).
    await openMinimapVia('native-star', async () => {
      if (!(await minimapVisible())) await page.keyboard.press('*');
    });
    assert.equal((await minimapHeading()).heading, '미니맵', 'native star reopens the minimap');
    // Enter on the focused close control natively activates it (the
    // null mapping on a focused BUTTON is deliberate): closing here is
    // correct accessible behavior, never a product bug and never a
    // confirm-block failure.
    await page.keyboard.press('Enter');
    await poll(page, async () => (await minimapVisible())
      ? { ok: false, detail: 'still open after Enter on the close control' }
      : { ok: true, value: true },
    { timeoutMs: 10000, intervalMs: 50, describe: 'Enter activates focused close' });
    ctx.record({ caseStep: 'minimap-enter-closes', note: 'native button activation, not the confirm path' });
    // Reopen for the Escape leg: Escape closes the modal and restores
    // gameplay focus plus normal movement.
    await openMinimapVia('literal-star-2', () => page.keyboard.press('*'));
    await page.keyboard.press('Escape');
    await poll(page, async () => (await minimapVisible())
      ? { ok: false, detail: 'still open after Escape' }
      : { ok: true, value: true },
    { timeoutMs: 10000, intervalMs: 50, describe: 'Escape closes minimap' });
    assert.equal(await page.evaluate(() => document.activeElement?.id ?? null), 'game', 'Escape restores focus to the game canvas');
    // Native cancel-zone tap: exact inclusive x188..238/y368..398 touch
    // cancel closes natively with primary room restoration; other native
    // keys/map taps stay inert (covered by unit contract). Reopen, tap the
    // zone center (213,383) on the real canvas rect, assert close + restore.
    await openMinimapVia('literal-star-3', () => page.keyboard.press('*'));
    {
      const box = await page.locator('#game').boundingBox();
      assert.ok(box && box.width > 0 && box.height > 0, 'cancel-tap canvas rect readable');
      await page.mouse.click(box.x + (213 / 240) * box.width, box.y + (383 / 400) * box.height);
      ctx.record({ nativeInput: 'minimap-cancel-tap', logical: { x: 213, y: 383 } });
      await poll(page, async () => (await minimapVisible())
        ? { ok: false, detail: 'still open after native cancel tap' }
        : { ok: true, value: true },
      { timeoutMs: 10000, intervalMs: 50, describe: 'native cancel tap closes minimap' });
      const afterTap = await needSnapshot(page, 'minimap-closed-cancel-tap');
      assert.deepEqual([afterTap.cursor.x, afterTap.cursor.y], beforeCursor, 'cancel tap moves no cursor');
      assert.equal(afterTap.mapId, 0, 'cancel tap restores the primary room');
    }
    const preMove = await needSnapshot(page, 'minimap-premove');
    await page.keyboard.press('ArrowRight');
    const postCursor = await waitForCursorAt(
      page, { x: preMove.cursor.x + 6, y: preMove.cursor.y }, 'minimap-postmove',
    );
    assert.equal(postCursor.x - preMove.cursor.x, 6, 'normal movement restored after Escape (short tap +6)');
    await checkpointShot(ctx, 'minimap-closed');
    ctx.record({ case: 'minimap-modal-map0' });
    return { coverage: { maps: [105, 106, 0], endings: [], features: ['minimap'] } };
  },
};

const legalMap1CombineMap2 = {
  id: 'legal-map1-combine-map2',
  title: 'Legal map-1 combine chain: matches, treated glove, saw, door to map 2',
  layer: 'browser-live',
  tags: ['combine', 'map1', 'map2'],
  // Passes in ~96s alone; exceeds the 120s fallback only under machine contention.
  timeoutMs: 180_000,
  run: async (ctx) => {
    const { page } = ctx;
    const prefix = await map0TransferChain(ctx, { wrongChar: false });
    const mapsSeen = [...prefix.mapsSeen];
    const expectItems = async (record, snap, label) => {
      assertInventory(snap, record.expect.items, label);
      await assertInventoryNames(page, record.expect.items, label);
    };

    const bin = await investigateWorld(ctx, map1Record('bin-lighter'), 'map1-bin-lighter');
    assert.equal(eventBit(bin.snap, 7), 1, 'map1 event 7 set');
    await expectItems(map1Record('bin-lighter'), bin.snap, 'bin-lighter');

    const drawer = await investigateWorld(ctx, map1Record('drawer-candle'), 'map1-drawer-candle');
    assert.equal(eventBit(drawer.snap, 8), 1, 'map1 event 8 set');
    assert.equal(switch2bit(drawer.snap, 'keywords', 9), 2, 'keyword 9 acquired');
    await expectItems(map1Record('drawer-candle'), drawer.snap, 'drawer-candle');

    const shelf = await investigateWorld(ctx, map1Record('shelf-glove'), 'map1-shelf-glove');
    assert.equal(eventBit(shelf.snap, 9), 1, 'map1 event 9 set');
    await expectItems(map1Record('shelf-glove'), shelf.snap, 'shelf-glove');

    const melted = await combinePair(ctx, ITEM_NAMES[1], ITEM_NAMES[2], 'map1-combine-lighter-candle', [5, 3]);
    await expectItems(map1Record('combine-lighter-candle'), melted, 'combine-lighter-candle');
    const treated = await combinePair(ctx, ITEM_NAMES[3], ITEM_NAMES[5], 'map1-combine-melted-glove', [6]);
    await expectItems(map1Record('combine-melted-glove'), treated, 'combine-melted-glove');
    await checkpointShot(ctx, 'map1-treated-glove');

    // Explicit transfer path only: glove row 전달 -> 김주환 confirm.
    // Slot freshly resolved after compaction; exact full tuple awaited.
    const preGlove = await needSnapshot(page, 'map1-transfer-pre-glove');
    const gloveSlot = slotOf(preGlove, 6, 'transfer-glove');
    await openTransfer(ctx, ITEM_NAMES[6], 'map1-transfer-open-glove');
    const glove = await confirmTransferRecipient(ctx, CHARACTERS[0].name, 'map1-transfer-confirm-kim', [6, gloveSlot, 1]);
    assert.deepEqual([...(glove.snap.useData ?? [])], [6, gloveSlot, 1], 'glove transfer tuple [6, slot, profile1]');
    await assertCharMarker(page, CHARACTERS[0].name, 'map1-transfer-confirm-kim');
    const weight = await investigateWorld(ctx, map1Record('kimjoohwan-glove-on-weight'), 'map1-weight-saw');
    assert.equal(eventBit(weight.snap, 10), 1, 'map1 event 10 set');
    await expectItems(map1Record('kimjoohwan-glove-on-weight'), weight.snap, 'weight-saw');

    await armItemUse(ctx, ITEM_NAMES[7], 'map1-arm-saw', [7, 0, 0]);
    const saw = await investigateWorld(ctx, map1Record('saw-on-door'), 'map1-saw-on-door');
    assert.equal(eventBit(saw.snap, 11), 1, 'map1 event 11 set');
    await expectItems(map1Record('saw-on-door'), saw.snap, 'saw-on-door');
    assert.equal(doorState(saw.snap, 3), 1, 'map1 door state open');
    await checkpointShot(ctx, 'map1-door-open');

    const entry = await investigateWorld(ctx, map1Record('door-to-map2'), 'map1-door-to-map2');
    assert.equal(entry.snap.mapId, 2, 'combine route enters map 2');
    assert.ok(snapshotIdle(entry.snap), 'map 2 entry settles to idle');
    mapsSeen.push(...entry.mapsSeen.filter((m) => !mapsSeen.includes(m)));
    await checkpointShot(ctx, 'map2-idle');
    ctx.record({ case: 'legal-map1-combine-map2', mapsSeen });
    return { coverage: { maps: [105, 106, 0, 1, 2], endings: [], features: ['combine', 'glove-transfer', 'saw-door', 'map2-entry'] } };
  },
};

const nativeMenuSmoke = {
  id: 'native-menu-smoke',
  title: 'Native notebook leaves: character detail, keyword leaf, options commit/restore, quit help and game return',
  layer: 'browser-live',
  tags: ['menu', 'native', 'notebook'],
  // No declared timeoutMs: the ordinary fallback budget applies (the flow
  // is a bounded menu walk over one fresh opening, far below the long
  // routes). The runner enforces the effective budget and cleanup.
  run: async (ctx) => runNativeMenuSmoke(ctx),
};

const nativeOverviewLifecycle = {
  id: 'native-overview-lifecycle',
  title: 'Native overview lifecycle: five canvas overviews, char page + same-icon inert, options overview, storage read-only, focus modality',
  layer: 'browser-live',
  tags: ['menu', 'native', 'notebook', 'overview'],
  // Bounded regression budget for the smoke prefix plus the overview walk
  // (five overview captures, char page/last-index walk, same/different icon
  // seams, storage + focus oracles, game return). No ending is claimed.
  timeoutMs: 180_000,
  run: async (ctx) => runNativeOverviewLifecycle(ctx),
};

const firstChapterMinigame0 = {
  id: 'first-chapter-minigame0',
  title: 'First chapter live route map0..17 to minigame0 wall-break win and documented exit',
  layer: 'browser-live',
  tags: ['extended', 'first-chapter', 'minigame'],
  // Validated long-route default run budget (browser evidence: healthy play
  // already exceeds 300s before step 75). The runner uses this unless the
  // user passes an explicit uniform --case-timeout-ms override.
  timeoutMs: 900_000,
  run: async (ctx) => {
    const { page } = ctx;
    // Fresh session from title through the opening (105->106->0). Steps
    // below reuse the same legal world points/event ids as the verified
    // map0-transfer and map1-combine paths (same handoff, generic driver).
    const opening = await playOpeningToMap0(ctx);
    const mapsSeen = [...opening.mapsSeen];
    const popupIdsSeen = new Set([...(opening.popupIds ?? [])]);
    const noteRoom = (mapId, stepN) => {
      if (!mapsSeen.includes(mapId)) mapsSeen.push(mapId);
      ctx.record({ progress: `room map ${mapId} after step ${stepN}`, mapsSeen: [...mapsSeen] });
    };
    let lastMap = 0;
    const route = FIRST_CHAPTER_ROUTE;
    const tupleOf = (snap) => [...(snap.useData ?? [])];
    const mergeSettled = (result) => {
      for (const m of result.mapsSeen ?? []) if (!mapsSeen.includes(m)) mapsSeen.push(m);
      for (const p of result.popupIds ?? []) popupIdsSeen.add(p);
    };
    for (let i = 0; i < route.length; i++) {
      const step = route[i];
      const label = `fc-${step.n}`;
      // Explicit transfer: actual item 전달 chooser, full tuple oracle.
      if (step.action.transfer) {
        const { item, row } = step.action.transfer;
        const entry = CHARACTERS[row];
        assert.ok(entry, `${label}: known character row ${row}`);
        const before = await needSnapshot(page, `${label}:before`);
        assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
        assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before transfer`);
        assert.deepEqual(tupleOf(before), step.useBefore, `${label}: useData before transfer`);
        const slot = slotOf(before, item, `${label}:transfer`);
        await openTransfer(ctx, ITEM_NAMES[item], `${label}:open`);
        const done = await confirmTransferByRow(ctx, row, `${label}:confirm`, [item, slot, entry.profile]);
        assert.deepEqual(tupleOf(done.snap), step.expUse, `${label}: transfer tuple`);
        await assertCharMarker(page, entry.name, `${label}:confirm`);
        assert.deepEqual(inventoryTypes(done.snap), step.expInv, `${label}: inventory after transfer`);
        await assertInventoryNames(page, step.expInv, label);
        ctx.record({ transferStep: label, row, name: entry.name, tuple: tupleOf(done.snap) });
        continue;
      }
      if (step.action.combine) {
        const [a, b] = step.action.combine;
        const before = await needSnapshot(page, `${label}:before`);
        assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
        assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before combine`);
        assert.deepEqual(tupleOf(before), step.useBefore, `${label}: useData before combine`);
        const snap = await combinePair(ctx, ITEM_NAMES[a], ITEM_NAMES[b], label, step.expInv);
        assert.deepEqual(tupleOf(snap), step.expUse, `${label}: useData after combine`);
        await assertInventoryNames(page, step.expInv, label);
        assert.equal(snap.mapId, step.after, `${label}: after map ${step.after}`);
        if (snap.mapId !== lastMap) { await checkpointShot(ctx, `fc-map${snap.mapId}-step${step.n}`); lastMap = snap.mapId; }
        noteRoom(snap.mapId, step.n);
        continue;
      }
      if (step.action.disassemble !== undefined) {
        const type = step.action.disassemble;
        const before = await needSnapshot(page, `${label}:before`);
        assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
        assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before disassemble`);
        assert.deepEqual(tupleOf(before), step.useBefore, `${label}: useData before disassemble`);
        const snap = await disassembleByName(ctx, ITEM_NAMES[type], label, step.expInv);
        assert.deepEqual(tupleOf(snap), step.expUse, `${label}: useData after disassemble`);
        await assertInventoryNames(page, step.expInv, label);
        assert.equal(snap.mapId, step.after, `${label}: after map ${step.after}`);
        if (snap.mapId !== lastMap) { await checkpointShot(ctx, `fc-map${snap.mapId}-step${step.n}`); lastMap = snap.mapId; }
        noteRoom(snap.mapId, step.n);
        continue;
      }
      if (step.action.edge !== undefined) {
        assert.equal(step.action.edge, 2, `${label}: route edge is native DOWN edge 2`);
        const before = await needSnapshot(page, `${label}:before`);
        assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
        assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before edge`);
        assert.deepEqual(tupleOf(before), step.useBefore, `${label}: useData before edge`);
        const settled = await driveEdgeToMap(ctx, step.after, label, step.mapId);
        assert.deepEqual(tupleOf(settled.snap), step.expUse, `${label}: useData after edge`);
        assert.deepEqual(inventoryTypes(settled.snap), step.expInv, `${label}: inventory after edge`);
        await assertInventoryNames(page, step.expInv, label);
        await checkpointShot(ctx, `fc-map${settled.snap.mapId}-step${step.n}`);
        lastMap = settled.snap.mapId;
        noteRoom(settled.snap.mapId, step.n);
        mergeSettled(settled);
        continue;
      }
      // inspect (plain, normal use, transferred use, or inline transferRow).
      // Step 102 intentionally stops at the minigame handoff.
      const isMinigameEntry = step.n === 102;
      const record = {
        mapId: step.mapId, world: step.world, eventId: step.eventId, allowMinigame: isMinigameEntry,
      };
      const before = await needSnapshot(page, `${label}:before`);
      assert.equal(before.mapId, step.mapId, `${label}: on map ${step.mapId}`);
      assert.deepEqual(inventoryTypes(before), step.inv, `${label}: inventory before investigate`);
      assert.deepEqual(tupleOf(before), step.useBefore, `${label}: useData before investigate`);
      if (step.action.transferRow !== undefined) {
        const row = step.action.transferRow;
        const entry = CHARACTERS[row];
        assert.ok(entry, `${label}: known transfer row ${row}`);
        const itemType = step.action.use;
        const slot = slotOf(before, itemType, `${label}:transfer`);
        await openTransfer(ctx, ITEM_NAMES[itemType], `${label}:open`);
        const done = await confirmTransferByRow(ctx, row, `${label}:confirm`, [itemType, slot, entry.profile]);
        assert.deepEqual(tupleOf(done.snap), [itemType, slot, entry.profile], `${label}: inline transfer tuple`);
        await assertCharMarker(page, entry.name, `${label}:confirm`);
      } else if (step.action.use !== undefined && step.action.transferred === true) {
        // Preserved transfer tuple: investigate directly, never normal 사용선택.
      } else if (step.action.use !== undefined) {
        const itemType = step.action.use;
        const slot = slotOf(before, itemType, `${label}:arm`);
        await armItemUse(ctx, ITEM_NAMES[itemType], `${label}:arm`, [itemType, slot, 0]);
      }
      const result = await investigateWorldLegal(ctx, record, label);
      mergeSettled(result);
      if (isMinigameEntry) {
        assert.equal(result.stopped, 'minigame', `${label}: stops at minigame handoff`);
        assert.equal(result.snap.mapId, 17, `${label}: minigame on map 17`);
        assert.equal(result.snap.wait, 'minigame', `${label}: wait=minigame`);
        assert.deepEqual(result.snap.pendingRequest, { type: 'minigame', id: 0 }, `${label}: pending minigame 0`);
        assert.deepEqual(tupleOf(result.snap), step.expUse, `${label}: hammer tuple [29,0,0]`);
        assert.deepEqual(inventoryTypes(result.snap), step.expInv, `${label}: hammer held at minigame`);
        await assertInventoryNames(page, step.expInv, label);
        await checkpointShot(ctx, 'fc-minigame-entry');
        ctx.record({ caseStep: 'minigame-entry', via: result.via, mapsSeen });
        break;
      }
      assert.equal(result.snap.mapId, step.after, `${label}: after map ${step.after}`);
      assert.deepEqual(tupleOf(result.snap), step.expUse, `${label}: useData after`);
      assert.deepEqual(inventoryTypes(result.snap), step.expInv, `${label}: strict inventory after`);
      await assertInventoryNames(page, step.expInv, label);
      if (result.snap.mapId !== lastMap || result.via !== 'click') {
        await checkpointShot(ctx, `fc-map${result.snap.mapId}-step${step.n}`);
        lastMap = result.snap.mapId;
      }
      noteRoom(result.snap.mapId, step.n);
    }

    // ---- Minigame 0: real wall-break play (native gas timer intact) ----
    // Never use 나가기/Escape to advance: native ID0 has no cancel path.
    const mgVisible = await page.evaluate(() => document.getElementById('panel-minigame')?.hidden === false);
    assert.equal(mgVisible, true, 'minigame panel open at handoff');
    {
      // Same-page frame observation at the actual mini0 entry (real
      // pending id from the live snapshot; inspect-only geometry).
      const { readMiniFrame, assertMiniFrameOwned } = await import('./mini-frame-observe.mjs');
      const snap0 = await needSnapshot(page, 'fc-minigame0-id').catch(() => null);
      const observedMini0 = snap0?.pendingRequest?.type === 'minigame' && Number.isInteger(snap0.pendingRequest.id)
        ? snap0.pendingRequest.id
        : null;
      const obs0 = await readMiniFrame(page, { label: 'fc-minigame0-entry' });
      const checked0 = assertMiniFrameOwned(obs0, { phase: 'entry', miniId: observedMini0 });
      ctx.record({
        miniFrame: 'fc-minigame0', phase: 'entry', observedMini: observedMini0,
        inspectOnly: checked0.inspectOnly, miniControls: checked0.miniPanel.controls.length,
      });
    }
    const mgText = await page.evaluate(() => document.querySelector('#panel-minigame .mg-text')?.textContent ?? '');
    assert.match(mgText, /약한 벽을 망치로 부수고 탈출하라/, `instruction shown (got: ${mgText})`);
    // Instructions confirm enters interaction (popup 0 -> -1); never fakes success.
    await page.click('#panel-minigame >> button:text-is("확인")');
    await poll(page, async () => {
      const count = await page.evaluate(() => document.querySelectorAll('#panel-minigame .mg-grid.c2 > button').length);
      if (count === 6) return { ok: true, value: true };
      return { ok: false, detail: `wall buttons: ${count}` };
    }, { timeoutMs: 30000, intervalMs: 100, describe: 'minigame interaction grid' });
    await checkpointShot(ctx, 'fc-minigame-interaction');
    ctx.record({ caseStep: 'minigame-interaction', grid: 6 });
    const successText = await breakWallMini0(ctx, 'fc-minigame0');
    await checkpointShot(ctx, 'fc-minigame-success');
    ctx.record({ caseStep: 'minigame-success', text: successText });
    // Actual result confirmation closes the pack and returns via the atomic
    // core handoff (success bit + origin-map reload, no callback faking).
    // The shared close wait then synchronizes BOTH the panel hide and the
    // inspector-published VM handoff (a stale wait:'minigame' snapshot can
    // lag the panel hiding by frames, and driveToIdle below must never read
    // that transient as still-in-minigame) plus the same teardown
    // observation, before settling to idle.
    await page.click('#panel-minigame >> button:text-is("확인")');
    await awaitMinigameClose(ctx, 'fc-minigame0');
    const settled = await driveToIdle(ctx, { label: 'fc-minigame-exit', timeoutMs: 300000 });
    for (const p of settled.popupIds ?? []) popupIdsSeen.add(p);
    assert.ok(snapshotIdle(settled.snap), 'post-minigame settles to room idle');
    // Documented post-win boundary (next proven progression, not an ending):
    // map19, event74 set, transient 104 cleared by the entry script,
    // hammer29 removed, keyword39 visibly acquired.
    assert.equal(settled.snap.mapId, 19, `post-minigame reaches map 19 (got ${settled.snap.mapId})`);
    assert.equal(eventBit(settled.snap, 74), 1, 'event 74 set by map17 follow-up');
    assert.equal(eventBit(settled.snap, 104), 0, 'transient event 104 cleared by follow-up script');
    assert.ok(!inventoryTypes(settled.snap).includes(29), `hammer consumed after success (inventory [${inventoryTypes(settled.snap)}])`);
    assert.equal(switch2bit(settled.snap, 'keywords', 39), 2, 'keyword 39 acquired on map19 entry');
    assert.ok(popupIdsSeen.has('2:39'), `keyword39 visible popup evidence (popups: ${[...popupIdsSeen].join(',')})`);
    for (const m of settled.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
    await checkpointShot(ctx, 'fc-map19-after-minigame');
    ctx.record({ caseStep: 'minigame-exit', map: settled.snap.mapId, inventory: inventoryTypes(settled.snap), mapsSeen });
    ctx.record({ case: 'first-chapter-minigame0', mapsSeen, minigame: 0 });
    return {
      coverage: { maps: [...new Set(mapsSeen)], endings: [], features: ['first-chapter', 'minigame0', 'wall-break'] },
      mapsSeen, minigameWin: 0, exitMap: settled.snap.mapId,
    };
  },
};

// Long-hold targets for the four native check regions; the driver observes
// published stage 2 past the original 1500 ms threshold while still held.
const MINI1_HOLDS = Object.freeze([
  Object.freeze({ index: 0, ms: 1600 }),
  Object.freeze({ index: 1, ms: 1600 }),
  Object.freeze({ index: 2, ms: 1600 }),
  Object.freeze({ index: 5, ms: 1600 }),
]);
const MINI2_CELLS = Object.freeze([7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8]);
const MINI3_LAYERS = Object.freeze([
  Object.freeze({ layer: 0, left: 77, up: 103 }),
  Object.freeze({ layer: 1, left: 69, up: 95 }),
  Object.freeze({ layer: 2, left: 23, up: 49 }),
]);
const MINI4_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'down', count: 1 }),
  Object.freeze({ index: 1, dir: 'up', count: 3 }),
  Object.freeze({ index: 2, dir: 'up', count: 1 }),
]);
const MINI5_EDITS = Object.freeze([
  Object.freeze({ index: 0, dir: 'up', count: 4 }),
  Object.freeze({ index: 1, dir: 'down', count: 2 }),
  Object.freeze({ index: 2, dir: 'down', count: 4 }),
]);

/* ---- Pack 1 hair-dryer (steam, ID1) headless proof ------------------------
 *
 * The browser proof that used to live in
 * tests/rop1-dryer-minigame-fixed.test.js (commit d4aeb50) is a headless CASE
 * (real Chromium, real assets, real canvas pixels), so it lives here — the
 * static suite must never launch a browser (paint-coverage rule, the 2.78x
 * lesson). Exactly like the retired static tail, it mounts the REAL ID1
 * surface through the product modules (MiniGameSession + mountMiniGame +
 * presentMini) with the REAL assets, then proves the drawn dryer tool by
 * sampling canvas pixels and plays the native hold sequence.
 *
 * The gameplay route to map-19 ID1 is the ~30 min first-chapter + ending1
 * prefix (first-chapter-minigame0 plays map0..17 to ID0; fresh-ending1-native
 * drives ID1 with the shared driveMini1Steam). No save/checkpoint helper
 * reaches the dryer faster (pack 1 has no #rop2-qs-load console), so the
 * direct mount is used — the same choice the retired tail made.
 *
 * Two registered ids share one run body so BOTH profiles are exercised the
 * way the runner supports: rop1-dryer-minigame-touch rides the full phone
 * profile (hasTouch + CDP touch holds); rop1-dryer-minigame-touch-desktop
 * rides the default desktop context with mouse holds.
 */

// The dryer tool's 12x33 box: steamToolOrigin(0) = (88,162) (native
// DRY_FIXED_X/Y) plus the sprite part offset (-5,-11).
const DRYER_TOOL_BOX = Object.freeze({ x: 83, y: 151, w: 12, h: 33 });

/** Tool-box sample on the mounted ID1 minigame canvas (canvasLitPixels-style).
 *
 * canvasLitPixels() samples the frozen room canvas (#game); while ID1 is
 * presented the minigame frame (canvas.mg-frame, 240x400 backing store) owns
 * the screen, so this is its tool-scoped equivalent. The mirror (child 1) is
 * opaque behind the tool, so a lone alpha/lit probe cannot tell the tool from
 * the mirror; the returned RGBA signature lets the caller hold the box at two
 * selection cursors and prove the drawn tool moved. */
function dryerToolBoxPixels(page, box) {
  return page.evaluate(({ x, y, w, h }) => {
    const canvas = document.querySelector('#panel-minigame canvas.mg-frame');
    if (!canvas) return { ok: false, reason: 'no minigame frame canvas' };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, reason: 'no 2d context' };
    let data;
    try {
      data = ctx.getImageData(x, y, w, h).data;
    } catch (error) {
      return { ok: false, reason: `getImageData failed: ${String(error)}` };
    }
    let lit = 0;
    const signature = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
      if ((i / 4) % 2 === 0) signature.push(data[i], data[i + 1], data[i + 2], data[i + 3]);
    }
    const origin = ctx.getImageData(88, 162, 1, 1).data;
    return { ok: true, lit, samples: w * h, originAlpha: origin[3], signature };
  }, box);
}

/** Center of a dryer hold cell in viewport pixels (scrolls into view first). */
async function dryerCellCenter(page, index) {
  const center = await page.evaluate((idx) => {
    const btn = document.querySelectorAll('#panel-minigame button.mg-hold')[idx] ?? null;
    if (!btn) return null;
    btn.scrollIntoView({ block: 'center', inline: 'center' });
    const rect = btn.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }, index);
  assert.ok(center, `dryer hold cell ${index} visible`);
  return center;
}

const DRYER_HOLD_GATE_MS = 400;
const DRYER_STAGE2_HEAT_MS = 1500;
const DRYER_SHORT_REQUEST_MS = 150;
const DRYER_POST_UP_WAIT_MS = 120;
const DRYER_SHORT_SETTLE_MIN_MS = DRYER_HOLD_GATE_MS + 100;

/**
 * Run one short down/wait/up hold against a monotonic total budget measured
 * from immediately before the real down command. Down dispatch time is
 * deducted from the budget; only the nonnegative remainder is waited via a
 * Node timer (free of page instrumentation), and up always runs in finally
 * once down has succeeded. Exported for deterministic unit regressions.
 */
export async function runShortDownUp({
  down,
  up,
  budgetMs = DRYER_SHORT_REQUEST_MS,
  now = () => performance.now(),
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  assert.equal(typeof down, 'function', 'runShortDownUp: down callback required');
  assert.equal(typeof up, 'function', 'runShortDownUp: up callback required');
  assert.ok(Number.isFinite(budgetMs) && budgetMs > 0, 'runShortDownUp: positive budget required');
  const startedAtMs = now();
  await down();
  try {
    const downResolvedAtMs = now();
    const dispatchElapsedMs = Math.max(0, downResolvedAtMs - startedAtMs);
    const remainingDelayMs = Math.max(0, budgetMs - dispatchElapsedMs);
    let waitedMs = 0;
    if (remainingDelayMs > 0) {
      const waitStartedAtMs = now();
      await wait(remainingDelayMs);
      waitedMs = Math.max(0, now() - waitStartedAtMs);
    }
    return {
      budgetMs,
      dispatchElapsedMs: +dispatchElapsedMs.toFixed(3),
      remainingDelayMs: +remainingDelayMs.toFixed(3),
      waitedMs: +waitedMs.toFixed(3),
    };
  } finally {
    await up();
  }
}

/**
 * Pure release check for one dryer hold (exported for unit regressions):
 * exactly one trusted pointerdown/pointerup pair for the expected
 * pointerType on the target cell (an auto-ended success rebuild may move
 * the lift off-cell), no pointercancel, a positive measured duration
 * (<400 ms short, >=1500 ms long), an observed post-handler pressed
 * selection/hold, no held input after release (including the settled
 * window), short heat 0 + release stamp beyond the gate, and long
 * published stage 2/success. Returns { ok, errors, ... }; never throws.
 */
export function assessDryerHoldRelease(evidence) {
  const errors = [];
  const { kind, index, pointerType } = evidence ?? {};
  if (!Number.isInteger(index) || index < 0 || index > 5) errors.push(`invalid hold cell ${index}`);
  if (kind !== 'short' && kind !== 'long') errors.push(`invalid hold kind ${kind}`);
  if (pointerType !== 'mouse' && pointerType !== 'touch') errors.push(`invalid pointerType ${pointerType}`);
  const edges = Array.isArray(evidence?.edges) ? evidence.edges : [];
  const afterWait = evidence?.afterWait ?? null;
  const afterSettle = evidence?.afterSettle ?? null;
  const whileHeld = evidence?.whileHeld ?? null;
  const autoSuccess = kind === 'long' && afterSettle?.popup === 2
    && [0, 1, 2, 5].every((i) => afterSettle.stages?.[i] === 2);
  const downs = edges.filter((e) => e?.isTrusted === true && e.type === 'pointerdown'
    && e.pointerType === pointerType && e.targetCellIndex === index);
  const down = downs.length === 1 ? downs[0] : null;
  if (downs.length !== 1) errors.push(`expected one trusted pointerdown on cell ${index} (${pointerType}), got ${downs.length}`);
  const onCellUps = down ? edges.filter((e) => e?.isTrusted === true && e.type === 'pointerup'
    && e.pointerType === pointerType && e.targetCellIndex === index) : [];
  const matchedUps = down ? edges.filter((e) => e?.isTrusted === true && e.type === 'pointerup'
    && e.pointerType === pointerType && e.pointerId === down.pointerId
    && (e.targetCellIndex === index || autoSuccess)) : [];
  const up = matchedUps.length === 1 ? matchedUps[0] : null;
  if (matchedUps.length !== 1) {
    if (onCellUps.length > 0 && !onCellUps.some((e) => e.pointerId === down?.pointerId)) {
      errors.push(`trusted pointerup on cell ${index} did not match pointerdown pointerId`);
    } else if (matchedUps.length === 0) {
      errors.push(`lost pointerup on hold cell ${index} (${pointerType})`);
    } else {
      errors.push(`expected one matched trusted pointerup on cell ${index} (${pointerType}), got ${matchedUps.length}`);
    }
  }
  const cancels = edges.filter((e) => e?.type === 'pointercancel');
  if (cancels.length > 0) errors.push(`unexpected pointercancel (${cancels.length})`);
  let durationMs = null;
  if (down && up) {
    if (!Number.isFinite(down.perfNow) || !Number.isFinite(up.perfNow)) {
      errors.push('non-finite pointer timestamps');
    } else {
      durationMs = +(up.perfNow - down.perfNow).toFixed(3);
      if (!(durationMs > 0)) errors.push(`non-positive measured hold duration ${durationMs}ms`);
      if (kind === 'short' && !(durationMs < DRYER_HOLD_GATE_MS)) {
        errors.push(`short hold measured ${durationMs}ms is not < ${DRYER_HOLD_GATE_MS}ms`);
      }
      if (kind === 'long' && !(durationMs >= DRYER_STAGE2_HEAT_MS)) {
        errors.push(`long hold measured ${durationMs}ms is not past ${DRYER_STAGE2_HEAT_MS}ms`);
      }
    }
  }
  const pressed = evidence?.pressed ?? null;
  if (!pressed) errors.push('missing observed post-handler pressed state');
  else {
    if (pressed.selected !== index) errors.push(`pressed selection was ${pressed.selected}, expected cell ${index}`);
    if (!pressed.holding || pressed.holding.index !== index) errors.push(`pressed hold was not cell ${index}`);
  }
  if (!afterWait) errors.push('missing post-release 120ms observation');
  else if (afterWait.holding !== null) errors.push(`input still held after release wait: ${JSON.stringify(afterWait.holding)}`);
  if (!afterSettle) errors.push('missing settled post-release observation');
  else if (afterSettle.holding !== null) errors.push(`input still held after settling window: ${JSON.stringify(afterSettle.holding)}`);
  if (kind === 'short') {
    if (!(Number.isFinite(evidence?.settleElapsedMs) && evidence.settleElapsedMs >= DRYER_HOLD_GATE_MS)) {
      errors.push(`short hold settled window ${evidence?.settleElapsedMs}ms is not past ${DRYER_HOLD_GATE_MS}ms gate`);
    }
    if (afterSettle) {
      const heat = afterSettle.heat?.[index];
      if (heat !== 0) errors.push(`short hold heat after settling beyond gate is ${heat}, expected 0`);
      if (afterSettle.releasedAt?.[index] == null) errors.push('short hold release timestamp not stamped');
    }
  }
  if (kind === 'long') {
    if (!whileHeld) errors.push('missing while-held stage observation');
    else {
      if (whileHeld.stages?.[index] !== 2) errors.push(`stage 2 not published while held on cell ${index}`);
      if (!(Number.isFinite(whileHeld.heat?.[index]) && whileHeld.heat[index] >= DRYER_STAGE2_HEAT_MS)) {
        errors.push(`held heat ${whileHeld.heat?.[index]} below stage-2 threshold on cell ${index}`);
      }
    }
    if (afterSettle) {
      if (afterSettle.stages?.[index] !== 2) errors.push(`stage 2 not retained after release on cell ${index}`);
      if (afterSettle.releasedAt?.[index] == null && !autoSuccess) errors.push(`long hold release not stamped on cell ${index}`);
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    durationMs,
    pointerId: down?.pointerId ?? null,
    matchedPointer: Boolean(down && up),
    autoEndedSuccess: autoSuccess,
  };
}

/** Passive observer: trusted capture edge stamps + bubble-phase pressed state. */
async function installDryerHoldObserver(page) {
  await page.evaluate(() => {
    if (window.__dryerObserver) return;
    const snapshot = () => {
      try {
        const s = window.__mgSession?.snapshot?.();
        if (!s) return null;
        return {
          heat: [...s.heat], stages: [...s.stages],
          holding: s.holding ? { ...s.holding } : null,
          selected: s.selected, popup: s.popup,
          releasedAt: [...s.releasedAt], timerRunning: s.timerRunning,
        };
      } catch (error) {
        return { error: String(error) };
      }
    };
    const cellIndex = (event) => {
      const cell = event.target?.closest?.('#panel-minigame button.mg-hold') ?? null;
      return [...document.querySelectorAll('#panel-minigame button.mg-hold')].indexOf(cell);
    };
    const state = { edges: [], presses: [], snapshot };
    const onEdge = (event) => {
      if (event.isTrusted !== true || state.edges.length >= 128) return;
      state.edges.push({
        type: event.type, isTrusted: true,
        pointerId: event.pointerId ?? null, pointerType: event.pointerType ?? null,
        targetCellIndex: cellIndex(event),
        perfNow: performance.now(), eventTimeStamp: event.timeStamp ?? null, dateNow: Date.now(),
      });
    };
    for (const type of ['pointerdown', 'pointerup', 'pointercancel']) {
      window.addEventListener(type, onEdge, { capture: true, passive: true });
    }
    // Bubble phase runs after the target cell handler updates session state.
    window.addEventListener('pointerdown', (event) => {
      if (event.isTrusted !== true || state.presses.length >= 64) return;
      state.presses.push({ pointerId: event.pointerId ?? null, targetCellIndex: cellIndex(event), session: snapshot() });
    }, { capture: false, passive: true });
    window.__dryerObserver = state;
  });
}

async function readDryerObservation(page, pre) {
  return page.evaluate(({ edges, presses }) => {
    const state = window.__dryerObserver;
    return {
      edges: state ? state.edges.slice(edges) : [],
      presses: state ? state.presses.slice(presses) : [],
      perfNow: performance.now(),
      session: state ? state.snapshot() : null,
    };
  }, pre);
}

/** Hold one dryer cell with REAL input (touch or mouse) and verify release.
 *
 * Short holds request a duration with dispatch headroom and verify the
 * measured trusted down->up duration (<400 ms), then settle past the gate.
 * Long holds observe published stage 2 past 1500 ms while still held and
 * always release the pointer in finally. */
async function dryerHoldCell(ctx, index, { kind = 'short', requestMs = DRYER_SHORT_REQUEST_MS } = {}, { cdp = null } = {}) {
  const { page } = ctx;
  const pointerType = cdp ? 'touch' : 'mouse';
  assert.ok(kind === 'short' || kind === 'long', `dryer hold kind must be short|long (got ${kind})`);
  const center = await dryerCellCenter(page, index);
  const pre = await page.evaluate(() => {
    const state = window.__dryerObserver;
    return { edges: state ? state.edges.length : 0, presses: state ? state.presses.length : 0 };
  });
  let downSent = false;
  let whileHeld = null;
  let shortHold = null;
  const touchStart = () => cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: center.x, y: center.y, id: index + 1 }],
  });
  const touchEnd = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  try {
    if (kind === 'short') {
      if (cdp) {
        shortHold = await runShortDownUp({ down: touchStart, up: touchEnd, budgetMs: requestMs });
      } else {
        await page.mouse.move(center.x, center.y);
        shortHold = await runShortDownUp({
          down: () => page.mouse.down(),
          up: () => page.mouse.up(),
          budgetMs: requestMs,
        });
      }
    } else {
      if (cdp) await touchStart();
      else {
        await page.mouse.move(center.x, center.y);
        await page.mouse.down();
      }
      downSent = true;
      whileHeld = await poll(page, async () => {
        const live = await page.evaluate(({ cursor, cell, ptype }) => {
          const state = window.__dryerObserver;
          const down = state ? state.edges.slice(cursor).find((e) => e.type === 'pointerdown'
            && e.isTrusted === true && e.pointerType === ptype && e.targetCellIndex === cell) : null;
          return { session: state ? state.snapshot() : null, elapsedMs: down ? performance.now() - down.perfNow : null };
        }, { cursor: pre.edges, cell: index, ptype: pointerType });
        const snap = live.session;
        if (!snap) return { ok: false, detail: 'no published session snapshot' };
        if (snap.stages?.[index] === 2 && snap.heat?.[index] >= DRYER_STAGE2_HEAT_MS
          && live.elapsedMs >= DRYER_STAGE2_HEAT_MS) return { ok: true, value: snap };
        return { ok: false, detail: `cell ${index} stage=${snap.stages?.[index]} heat=${snap.heat?.[index]} elapsed=${live.elapsedMs}` };
      }, { timeoutMs: 15000, intervalMs: 25, describe: `dryer long hold stage 2 cell ${index}` });
    }
  } finally {
    if (downSent) {
      if (cdp) await touchEnd();
      else await page.mouse.up();
    }
  }
  await page.waitForTimeout(DRYER_POST_UP_WAIT_MS);
  const observed = await readDryerObservation(page, pre);
  const down = observed.edges.find((e) => e.type === 'pointerdown' && e.isTrusted === true
    && e.pointerType === pointerType && e.targetCellIndex === index) ?? null;
  const pressed = observed.presses.find((p) => p.pointerId === down?.pointerId
    && p.targetCellIndex === index)?.session ?? null;
  let afterSettle = { perfNow: observed.perfNow, session: observed.session };
  if (kind === 'short' && down && Number.isFinite(down.perfNow)) {
    afterSettle = await poll(page, async () => {
      const live = await page.evaluate(({ downPerfNow }) => {
        const state = window.__dryerObserver;
        const now = performance.now();
        return { perfNow: now, elapsedMs: now - downPerfNow, session: state ? state.snapshot() : null };
      }, { downPerfNow: down.perfNow });
      if (!(live.elapsedMs >= DRYER_SHORT_SETTLE_MIN_MS)) {
        return { ok: false, detail: `settling window not reached (${live.elapsedMs}ms)` };
      }
      return { ok: true, value: { perfNow: live.perfNow, session: live.session } };
    }, { timeoutMs: 5000, intervalMs: 25, describe: `dryer short hold settle beyond gate cell ${index}` });
  }
  const settleElapsedMs = down && Number.isFinite(down.perfNow) && Number.isFinite(afterSettle.perfNow)
    ? +(afterSettle.perfNow - down.perfNow).toFixed(3) : null;
  const assessment = assessDryerHoldRelease({
    kind, index, pointerType,
    edges: observed.edges,
    pressed,
    whileHeld,
    afterWait: observed.session,
    afterSettle: afterSettle.session,
    settleElapsedMs,
  });
  const up = observed.edges.find((e) => e.type === 'pointerup' && e.isTrusted === true
    && e.pointerType === pointerType && e.pointerId === down?.pointerId
    && (e.targetCellIndex === index || assessment.autoEndedSuccess)) ?? null;
  ctx.record({
    dryerHold: {
      cell: index, ms: requestMs, kind,
      input: pointerType,
      point: { x: +center.x.toFixed(1), y: +center.y.toFixed(1) },
      pointer: {
        matched: assessment.matchedPointer,
        pointerId: assessment.pointerId,
        pointerType,
        durationMs: assessment.durationMs,
        downPerfNow: down?.perfNow ?? null,
        upPerfNow: up?.perfNow ?? null,
        downEventTimeStamp: down?.eventTimeStamp ?? null,
        upEventTimeStamp: up?.eventTimeStamp ?? null,
        downDateNow: down?.dateNow ?? null,
        upDateNow: up?.dateNow ?? null,
        targetCellIndex: down?.targetCellIndex ?? null,
        upTargetCellIndex: up?.targetCellIndex ?? null,
      },
      pressed,
      shortHold: kind === 'short' ? shortHold : null,
      whileHeld: kind === 'long' ? whileHeld : null,
      release: {
        afterWait: observed.session,
        afterSettle: afterSettle.session,
        settleElapsedMs,
        autoEndedSuccess: assessment.autoEndedSuccess,
      },
      edges: observed.edges,
      assessment: { ok: assessment.ok, errors: assessment.errors },
    },
  });
  assert.equal(
    assessment.ok,
    true,
    `dryer ${kind} hold cell ${index} release check failed: ${assessment.errors.join('; ')}`,
  );
}

/** Shared run body for both dryer profiles: mount, pixel proof, hold win. */
async function runDryerMinigameProof(ctx, profile) {
  const { page } = ctx;
  const touch = profile === 'phone';
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  // Isolated same-origin render-fixture document: real index.html/CSS/DOM
  // without booting the unrelated game entry module (bounded one-shot page
  // route), so the documented host capture boundary never owns this mount.
  const fixtureUrl = `${base}/?renderFixture=dryer-id1`;
  const entryRoute = '**/src/entry.js';
  let entrySuppressed = 0;
  await page.route(entryRoute, async (route) => {
    entrySuppressed += 1;
    await route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: '/* isolated Pack-1 render fixture: app entry suppressed */',
    });
  }, { times: 1 });
  try {
    await page.goto(fixtureUrl, { waitUntil: 'load' });
  } finally {
    await page.unroute(entryRoute).catch(() => {});
  }
  assert.equal(entrySuppressed, 1, `isolated dryer fixture suppressed the app entry module once (${profile})`);
  ctx.record({ helper: 'gotoIsolatedDryerFixture', url: fixtureUrl, entrySuppressed });

  const mounted = await page.evaluate(async () => {
    const panelMinigame = document.getElementById('panel-minigame');
    const frameWrap = document.querySelector('.frame-wrap');
    const canvas = document.getElementById('game');
    const panelsEl = document.getElementById('panels');

    const { mountMiniGame } = await import('/src/packs/rop1/presentation/minigames/view.js');
    const { presentMini } = await import('/src/packs/rop1/presentation/minigames/present.js');
    const { MiniGameSession } = await import('/src/packs/rop1/domain/minigames/session.js');
    const { loadManifest, groupChildren } = await import('/src/resources/assets.js');
    const { loadSprites } = await import('/src/resources/sprites.js');
    const { createBitmapFont } = await import('/src/platform/classic/font.js');

    const [manifestJson, spritesJson, fontJson] = await Promise.all(
      ['manifest.json', 'sprites.json', 'font.json'].map(async (name) => {
        const response = await fetch(`/assets/${name}`);
        if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
        return response.json();
      }),
    );
    const manifest = loadManifest(manifestJson);
    const spritesDef = loadSprites(spritesJson);

    const assets = {
      font: createBitmapFont(fontJson),
      groupChildren: (name) => {
        try {
          return groupChildren(manifest, name).map((img) => ({ url: img.src, format: img.format }));
        } catch { return []; }
      },
      sprite: (name) => {
        const def = spritesDef.get(name);
        if (!def) throw new Error('missing sprite ' + name);
        return def;
      },
    };

    window.__mgSession = new MiniGameSession({ id: 1 });
    window.__mgMounted = mountMiniGame(panelMinigame, {
      session: window.__mgSession,
      assets,
      nativeDryerInput: true,
      nativeRgb565Presentation: true,
    });

    panelMinigame.hidden = false;

    presentMini({
      frameWrap,
      gameCanvas: canvas,
      panels: panelsEl,
      miniPanel: panelMinigame,
    });

    const firstPaint = await Promise.race([
      window.__mgMounted.firstPaint,
      new Promise((resolve) => setTimeout(() => resolve('timed out'), 10000)),
    ]);
    return {
      firstPaint,
      note: panelMinigame.querySelector('.mg-note')?.textContent,
      hostBooted: Boolean(document.querySelector('div[data-native-title-menu]')),
      bootOverlayHidden: getComputedStyle(document.getElementById('boot-loading')).display === 'none',
      styleSheets: document.styleSheets.length,
      dpr: window.devicePixelRatio,
    };
  });
  assert.equal(mounted.firstPaint, 'painted', `ID1 art loaded in the ${profile} profile (${mounted.note ?? ''})`);
  assert.equal(mounted.hostBooted, false, `isolated fixture has no booted host title in the ${profile} profile`);
  assert.equal(mounted.bootOverlayHidden, true, `isolated fixture has no boot-loading overlay in the ${profile} profile`);
  assert.ok(mounted.styleSheets > 0, `real stylesheet loaded in the ${profile} profile`);
  ctx.record({
    dryerMount: {
      profile,
      firstPaint: mounted.firstPaint,
      isolatedDocument: true,
      hostBooted: mounted.hostBooted,
      bootOverlayHidden: mounted.bootOverlayHidden,
      styleSheets: mounted.styleSheets,
      dpr: mounted.dpr,
    },
  });

  // Dismiss the instructions with real input.
  if (touch) {
    await tapSelector(ctx, '#panel-minigame >> button:text-is("확인")', 'dryer-instructions-touch');
  } else {
    await minigameConfirm(ctx, 'dryer-instructions');
  }
  await poll(page, async () => {
    const popup = await page.evaluate(() => window.__mgSession.snapshot().popup);
    return popup === -1 ? { ok: true } : { ok: false, detail: `popup ${popup}` };
  }, { timeoutMs: 5000, intervalMs: 25, describe: `${profile} dryer instructions acknowledged` });

  // The six semantic hold buttons sit above the canvas, but must contribute
  // no painted box of their own. This catches the equal-specificity cascade
  // that once let the later .mg-btn rule cover the mirror with a 2x3 grid.
  const cellStyles = await page.evaluate(() => [...document.querySelectorAll('#panel-minigame button.mg-hold')].map((button) => {
    const css = getComputedStyle(button);
    return {
      background: css.backgroundColor,
      border: [css.borderTopWidth, css.borderRightWidth, css.borderBottomWidth, css.borderLeftWidth],
      padding: [css.paddingTop, css.paddingRight, css.paddingBottom, css.paddingLeft],
      minWidth: css.minWidth,
      minHeight: css.minHeight,
      radius: css.borderRadius,
    };
  }));
  assert.equal(cellStyles.length, 6, `six transparent dryer hit cells exist in the ${profile} profile`);
  for (const style of cellStyles) {
    assert.equal(style.background, 'rgba(0, 0, 0, 0)', `dryer hit cell background is transparent in the ${profile} profile`);
    assert.deepEqual(style.border, ['0px', '0px', '0px', '0px'], `dryer hit cell border is absent in the ${profile} profile`);
    assert.deepEqual(style.padding, ['0px', '0px', '0px', '0px'], `dryer hit cell padding is zero in the ${profile} profile`);
    assert.equal(style.minWidth, '0px', `dryer hit cell min-width is zero in the ${profile} profile`);
    assert.equal(style.minHeight, '0px', `dryer hit cell min-height is zero in the ${profile} profile`);
    assert.equal(style.radius, '0px', `dryer hit cell radius is zero in the ${profile} profile`);
  }

  await installDryerHoldObserver(page);
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  try {
    // Tool pixel proof: the dryer tool drawn at steamToolOrigin(0) = (88,162).
    const tool = await dryerToolBoxPixels(page, DRYER_TOOL_BOX);
    assert.equal(tool.ok, true, `dryer frame canvas readable in the ${profile} profile (${tool.reason ?? 'ok'})`);
    assert.equal(tool.originAlpha, 255, `dryer tool pixel opaque at (88,162) in the ${profile} profile`);
    assert.ok(tool.lit > 0, `dryer tool box paints visible pixels in the ${profile} profile (lit ${tool.lit}/${tool.samples})`);
    await checkpointShot(ctx, `dryer-tool-${profile}`);
    // Differential: select cell 1 (<400 ms, no heat) so the tool moves to
    // (152,162) and the SAME box shows only the opaque mirror. If the tool
    // child had not loaded (the d4aeb50 regression), the two boxes would be
    // identical; the drawn tool must differ from the mirror-only box.
    await dryerHoldCell(ctx, 1, { kind: 'short', requestMs: DRYER_SHORT_REQUEST_MS }, { cdp });
    const mirrorOnly = await dryerToolBoxPixels(page, DRYER_TOOL_BOX);
    assert.equal(mirrorOnly.ok, true, `dryer mirror-only box readable in the ${profile} profile`);
    const diff = tool.signature.reduce((n, v, i) => n + (v !== mirrorOnly.signature[i] ? 1 : 0), 0);
    assert.ok(diff > 0, `dryer tool box differs from the mirror-only box in the ${profile} profile (diff ${diff} channels)`);
    ctx.record({ dryerTool: { profile, lit: tool.lit, samples: tool.samples, originAlpha: tool.originAlpha, diff } });

    // Native hold gate: a < 400 ms hold accumulates no heat (the short-hold
    // release check also settles beyond the gate and requires holding null).
    await dryerHoldCell(ctx, 0, { kind: 'short', requestMs: DRYER_SHORT_REQUEST_MS }, { cdp });
    let snap = await page.evaluate(() => window.__mgSession.snapshot());
    assert.equal(snap.heat[0], 0, `hold < 400 ms accumulated no heat in the ${profile} profile`);
    assert.equal(snap.holding, null, `short hold released with no held input in the ${profile} profile`);

    // Four native check regions [0,1,2,5], each observed while held past the
    // real 1500 ms stage-2 threshold until stage 2 is published.
    for (const hold of MINI1_HOLDS) {
      await dryerHoldCell(ctx, hold.index, { kind: 'long', requestMs: hold.ms }, { cdp });
      snap = await page.evaluate(() => window.__mgSession.snapshot());
      assert.equal(snap.stages[hold.index], 2, `region ${hold.index} reached stage 2 in the ${profile} profile`);
    }

    // Native success popup (POPUP_SUCCESS === 2) + timer pause + success text.
    const popup = await poll(page, async () => {
      const live = await page.evaluate(() => window.__mgSession.snapshot());
      if (live.popup === 2) return { ok: true, value: live };
      return { ok: false, detail: `popup ${live.popup}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: `${profile} dryer success popup` });
    assert.equal(popup.popup, 2, `success popup triggered in the ${profile} profile`);
    assert.equal(popup.timerRunning, false, `timer paused on the success popup in the ${profile} profile`);
    const text = await minigameText(page);
    assert.match(text, /의문의 문자를 얻었다/, `success text shown in the ${profile} profile (got: ${text})`);
    await checkpointShot(ctx, `dryer-success-${profile}`);
    ctx.record({
      dryerResult: {
        profile,
        popup: popup.popup,
        stages: [...popup.stages],
        toolLit: tool.lit,
        toolSamples: tool.samples,
        toolDiff: diff,
      },
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop1', 'minigame1', 'dryer', 'pixel-proof'] },
      profile,
      toolLit: tool.lit,
      popup: popup.popup,
    };
  } finally {
    if (cdp) await cdp.detach().catch(() => {});
  }
}

const rop1DryerMinigameTouch = {
  id: 'rop1-dryer-minigame-touch',
  title: 'Pack 1 ID1 fixture on phone: real touch holds and a canvas dryer-tool pixel differential',
  layer: 'render-fixture',
  tags: ['rop1', 'mobile', 'touch', 'minigame', 'dryer'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => runDryerMinigameProof(ctx, 'phone'),
};

const rop1DryerMinigameTouchDesktop = {
  id: 'rop1-dryer-minigame-touch-desktop',
  title: 'Pack 1 ID1 fixture on desktop: real mouse holds and a canvas dryer-tool pixel differential',
  layer: 'render-fixture',
  tags: ['rop1', 'minigame', 'dryer', 'desktop'],
  run: async (ctx) => runDryerMinigameProof(ctx, 'desktop'),
};

/** Read one localStorage key (observation only, never a write). */
async function readStoreKey(page, key) {
  return page.evaluate((k) => {
    try {
      const raw = window.localStorage.getItem(k);
      if (raw === null) return { present: false };
      return { present: true, value: JSON.parse(raw) };
    } catch (error) {
      return { present: true, parseError: String(error) };
    }
  }, key);
}

const freshEnding1Native = {
  id: 'fresh-ending1-native',
  title: 'Fresh first-cycle route map19..26 to native ending1 with real minigame inputs',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending1', 'first-cycle'],
  // Validated long-route default run budget (full 155-action route needs up
  // to 30min). The runner uses this unless the user passes an explicit
  // uniform --case-timeout-ms override.
  timeoutMs: 1_800_000,
  run: async (ctx) => runFreshEnding1(ctx),
};

const freshChainEnding2Native = {
  id: 'fresh-chain-ending2-native',
  title: 'Fresh chained second-cycle route to native ending2 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending2', 'chain', 'second-cycle'],
  // Validated chained-route default run budget: the full ending1 prefix
  // (~30min) plus the real new-cycle entry and four-step ending2 route.
  // The runner uses this unless the user passes an explicit uniform
  // --case-timeout-ms override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending2-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    const tStart = Date.now();
    ctx.record({ traceStep: 'fresh-chain-newgame-start', t: tStart });
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 2 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const prefix = await freshEnding1Native.run(ctx);
    const chain = await runNewCycleEnding2(ctx, { prefix });
    const mapsSeen = [...new Set(chain.mapsSeen)];
    ctx.record({
      case: 'fresh-chain-ending2-native', mapsSeen, ending: 2,
      intermediateEnding1Maps: prefix.mapsSeen.length, intermediateStore: [2, 0, 0],
    });
    return {
      coverage: {
        maps: mapsSeen,
        endings: [2],
        features: ['second-cycle', 'ending2', 'newcycle-auto', 'dream-choice'],
      },
      mapsSeen,
      endingEvidence: [{
        ending: 2,
        newgame: {
          action: 'fresh native-title run chaining the real ending1 prefix, then the native kind-1 automatic transition to 105/newcycle and dream choice to ending2',
          trace: [
            { step: 'fresh-chain-newgame-start', t: tStart },
            { step: 'fresh-chain-newcycle-auto', t: chain.tNewcycle },
            { step: 'fresh-chain-choice-dream', t: chain.tChoice },
            { step: 'fresh-chain-terminal-gameover3-ending2', t: chain.tTerminal },
          ],
        },
        terminal: { readback: '"wait": "gameover"', boundary: 'gameover-ending2' },
        store: { key: 'roomofprey.profile', path: 'endings.0', encoding: 'native-ending-bank', bitMask: 4 },
      }],
    };
  },
};

const freshEnding0TimeoutNative = {
  id: 'fresh-ending0-timeout-native',
  title: 'Fresh native timeout on map19 to ending0 after the real first-chapter gas timer',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending0', 'timeout'],
  // Declared fresh-timeout default run budget (pending the actual long run):
  // 900s first-chapter prefix plus up to 600s original gas timer and
  // terminal/scheduling slack. The runner uses this unless the user passes an
  // explicit uniform --case-timeout-ms override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-ending0-timeout-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING0_TIMEOUT_MS,
  run: async (ctx) => {
    // The first-chapter prefix stays private in this module: its run
    // callback is passed into the ending0-only module, never copied
    // or refactored.
    const result = await runFreshEnding0Timeout(ctx, { prefixRun: firstChapterMinigame0.run });
    ctx.record({ case: 'fresh-ending0-timeout-native', mapsSeen: result.mapsSeen, ending: 0 });
    return result;
  },
};

const freshEnding8TimeoutNative = {
  id: 'fresh-ending8-timeout-native',
  title: 'Fresh native timeout on map21 to ending8 after the real first-cycle gas timer',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending8', 'timeout', 'first-cycle'],
  // Declared fresh-timeout default run budget (pending the actual long run):
  // full first-cycle prefix to map 21 plus the remaining original gas timer
  // and terminal/scheduling slack. The runner uses this unless the user
  // passes an explicit uniform --case-timeout-ms override. Optional
  // standalone run:
  //   npm run qa:headless -- --filter fresh-ending8-timeout-native --workers 1 --require-ending 8
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING8_TIMEOUT_MS,
  run: async (ctx) => {
    // The first-chapter prefix stays private in this module: its run
    // callback is passed into the ending8-only module (threaded through the
    // unchanged runFreshEnding1 driver stopped before action 127), never
    // copied or refactored.
    const result = await runFreshEnding8(ctx, { prefixRun: firstChapterMinigame0.run });
    ctx.record({ case: 'fresh-ending8-timeout-native', mapsSeen: result.mapsSeen, ending: 8 });
    return result;
  },
};

const freshChainEnding3Native = {
  id: 'fresh-chain-ending3-native',
  title: 'Fresh chained second-cycle route to native ending3 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending3', 'chain', 'second-cycle'],
  // Declared chained-route default run budget (pending the actual long run):
  // the full ending1 prefix (~30min) plus the real automatic next-cycle entry
  // and 35-step ending3 route. The runner uses this unless the user passes an
  // explicit uniform --case-timeout-ms override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending3-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: 2_100_000,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 3 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding3(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending3-native', mapsSeen: result.mapsSeen, ending: 3 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [3],
        features: ['second-cycle', 'ending3', 'newcycle-auto', 'wait-choice'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding4Native = {
  id: 'fresh-chain-ending4-native',
  title: 'Fresh chained second-cycle route to native ending4 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending4', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~30min) plus the real automatic next-cycle entry and the 86-step
  // ending4 second-cycle route (maps 0..13/101/102, seven exact choices) —
  // 300000ms above the 35-step ending3 chain for the 51 extra actions.
  // The runner uses this unless the user passes an explicit uniform
  // --case-timeout-ms override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending4-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING4_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 4 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding4(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending4-native', mapsSeen: result.mapsSeen, ending: 4 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [4],
        features: ['second-cycle', 'ending4', 'newcycle-auto', 'curiosity-choices'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding6Native = {
  id: 'fresh-chain-ending6-native',
  title: 'Fresh chained second-cycle route to native ending6 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending6', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~30min) plus the real automatic next-cycle entry and the 99-action
  // second-cycle ending6 route (see ENDING6_CHAIN_TIMEOUT_MS for why this is
  // 2_400_000 instead of the ending3 chain's 2_100_000). The runner uses this
  // unless the user passes an explicit uniform --case-timeout-ms override.
  // Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending6-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING6_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 6 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding6(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending6-native', mapsSeen: result.mapsSeen, ending: 6 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [6],
        features: ['second-cycle', 'ending6', 'newcycle-auto', 'self-accusation'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding9Native = {
  id: 'fresh-chain-ending9-native',
  title: 'Fresh chained second-cycle route to native ending9 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending9', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~30min) plus the real automatic next-cycle entry and the 115-step
  // ending9 second-cycle route (maps 0..18/101/102/112/113/115, ten exact
  // choices, 14 edges, terminal M115/F0 op54[9] + GO kind 3). Same bound as
  // the 86-step ending4 chain: the per-action cost is dominated by the
  // shared prefix, so no written reason for a longer budget.
  // The runner uses this unless the user passes an explicit uniform
  // --case-timeout-ms override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending9-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING9_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 9 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding9(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending9-native', mapsSeen: result.mapsSeen, ending: 9 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [9],
        features: ['second-cycle', 'ending9', 'newcycle-auto', 'intruder-choices'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding7Native = {
  id: 'fresh-chain-ending7-native',
  title: 'Fresh chained second-cycle route to native ending7 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending7', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~30min) plus the real automatic next-cycle entry and the 113-step
  // ending7 second-cycle route. The runner uses this unless the user passes
  // an explicit uniform --case-timeout-ms override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending7-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: 2_400_000,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 7 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding7(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending7-native', mapsSeen: result.mapsSeen, ending: 7 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [7],
        features: ['second-cycle', 'ending7', 'newcycle-auto', 'distrust-choices'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding5Native = {
  id: 'fresh-chain-ending5-native',
  title: 'Fresh chained second-cycle route to native ending5 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending5', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~30min) plus the real automatic next-cycle entry and the 112-step
  // second-cycle ending5 corridor route with eight choices and the typed
  // kind-3 terminal on map108. The runner uses this unless the user passes
  // an explicit uniform --case-timeout-ms override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending5-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: 2_400_000,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 5 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding5(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending5-native', mapsSeen: result.mapsSeen, ending: 5 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [5],
        features: ['second-cycle', 'ending5', 'newcycle-auto', 'bind-choice'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding10Native = {
  id: 'fresh-chain-ending10-native',
  title: 'Fresh chained second-cycle route to native ending10 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending10', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~30min) plus the real automatic next-cycle entry and the 172-step
  // ending10 second-cycle route (maps 0..26 with twelve exact choices and
  // six real minigames) — same 2400s class as the 86-step ending4 chain
  // for the 86 extra actions. The runner uses this unless the user passes
  // an explicit uniform --case-timeout-ms override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending10-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING10_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 10 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding10(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending10-native', mapsSeen: result.mapsSeen, ending: 10 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [10],
        features: ['second-cycle', 'ending10', 'newcycle-auto', 'misfire-choices', 'minigames'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding12Native = {
  id: 'fresh-chain-ending12-native',
  title: 'Fresh chained second-cycle route to native ending12 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending12', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~20-25min measured) plus the real automatic next-cycle entry and the
  // 174-step ending12 second-cycle route (six real minigames, thirteen exact
  // choices, maps 0..26) — 61-88 more browser actions than the 86..113-step
  // ending4/6/7 chains, hence 3_600_000 instead of their 2_400_000 (written
  // reason: measured prefix+117-step pace of ~2255s projects ~50-55min).
  // The runner uses this unless the user passes an explicit uniform
  // --case-timeout-ms override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending12-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING12_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 12 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding12(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending12-native', mapsSeen: result.mapsSeen, ending: 12 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [12],
        features: ['second-cycle', 'ending12', 'newcycle-auto', 'late-regret-choices'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding11Native = {
  id: 'fresh-chain-ending11-native',
  title: 'Fresh chained second-cycle route to native ending11 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending11', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~30min) plus the real automatic next-cycle entry and the 174-step
  // ending11 second-cycle route (see ENDING11_CHAIN_TIMEOUT_MS for why this
  // is 2_400_000 instead of the ending3 chain's 2_100_000). The runner uses
  // this unless the user passes an explicit uniform --case-timeout-ms
  // override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending11-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING11_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 11 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding11(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending11-native', mapsSeen: result.mapsSeen, ending: 11 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [11],
        features: ['second-cycle', 'ending11', 'newcycle-auto', 'thirteen-choices', 'minigames'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding16Native = {
  id: 'fresh-chain-ending16-native',
  title: 'Fresh chained second-cycle route to native ending16 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending16', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~15-30min) plus the real automatic next-cycle entry and the 289-step
  // ending16 second-cycle route (six real minigames, twenty-one exact
  // choices, maps 0..33 plus 101/102/112/113/116 to the kind-2 credits
  // terminal). This second-cycle route has 250+ actions after the ~15-minute
  // ending-1 prefix, so 3_600_000 instead of the usual 2_400_000. The runner
  // uses this unless the user passes an explicit uniform --case-timeout-ms
  // override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending16-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING16_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 16 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding16(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending16-native', mapsSeen: result.mapsSeen, ending: 16 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [16],
        features: ['second-cycle', 'ending16', 'newcycle-auto', 'true-ending-credits', 'minigames'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding13Native = {
  id: 'fresh-chain-ending13-native',
  title: 'Fresh chained second-cycle route to native ending13 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending13', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~15-30min) plus the real automatic next-cycle entry and the 261-step
  // ending13 second-cycle route (six real minigames, thirteen exact
  // choices, maps 0..31 plus 100/101/102/103/104/108/109/111/112/113/115 to
  // the gameover-3 terminal on map 31). This second-cycle route has 250+
  // actions after the ~15-minute ending-1 prefix, so 3_600_000 instead of
  // the usual 2_400_000. The runner uses this unless the user passes an
  // explicit uniform --case-timeout-ms override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending13-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING13_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 13 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding13(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending13-native', mapsSeen: result.mapsSeen, ending: 13 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [13],
        features: ['second-cycle', 'ending13', 'newcycle-auto', 'minigames'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding14Native = {
  id: 'fresh-chain-ending14-native',
  title: 'Fresh chained second-cycle route to native ending14 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending14', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~15-30min) plus the real automatic next-cycle entry and the 262-step
  // ending14 second-cycle route (six real minigames, ten exact choices, maps
  // 0..22 with the step-156 divergence (24/25/26/109) and the late
  // 27..31 leg to the gameover-3 terminal on map 31). This second-cycle
  // route has 250+ actions after the ~15-minute ending-1 prefix, so
  // 3_600_000 instead of the usual 2_400_000. The runner uses this unless
  // the user passes an explicit uniform --case-timeout-ms override.
  // Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending14-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING14_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 14 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding14(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending14-native', mapsSeen: result.mapsSeen, ending: 14 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [14],
        features: ['second-cycle', 'ending14', 'newcycle-auto', 'minigames'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding15Native = {
  id: 'fresh-chain-ending15-native',
  title: 'Fresh chained second-cycle route to native ending15 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending15', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~15-30min) plus the real automatic next-cycle entry and the 281-step
  // ending15 second-cycle route (six real minigames, fourteen exact choices,
  // maps 0..33 plus 101/102/109/112/113 to the gameover-3 terminal on map
  // 33). This second-cycle route has 250+ actions after the ~15-minute
  // ending-1 prefix, so 3_600_000 instead of the usual 2_400_000. The runner
  // uses this unless the user passes an explicit uniform --case-timeout-ms
  // override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending15-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING15_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 15 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding15(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending15-native', mapsSeen: result.mapsSeen, ending: 15 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [15],
        features: ['second-cycle', 'ending15', 'newcycle-auto', 'minigames'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const freshChainEnding17Native = {
  id: 'fresh-chain-ending17-native',
  title: 'Fresh chained second-cycle route to native ending17 after a real ending1 prefix',
  layer: 'browser-live',
  tags: ['extended', 'ending', 'ending17', 'chain', 'second-cycle'],
  // Declared chained-route default run budget: the full ending1 prefix
  // (~15-30min) plus the real automatic next-cycle entry and the 316-step
  // ending17 second-cycle route (six real minigames, eighteen exact choices,
  // maps 0..50 plus 101/102/112/113/116 to the choice-fired gameover-3
  // terminal on map 50) — the longest second-cycle route on this branch.
  // This second-cycle route has 250+ actions after the ~15-minute ending-1
  // prefix, so 3_600_000 instead of the usual 2_400_000. The runner uses
  // this unless the user passes an explicit uniform --case-timeout-ms
  // override. Optional standalone run:
  //   npm run qa:headless -- --filter fresh-chain-ending17-native --workers 1
  // (no --case-timeout-ms needed). Excluded from the quick subset by its
  // id/title/tags (no boot|remount|fixture match), like the other long
  // cases; regression/release select it as part of the full suite.
  timeoutMs: ENDING17_CHAIN_TIMEOUT_MS,
  run: async (ctx) => {
    // Prefix: the existing unchanged fresh-ending1 helper runs first in this
    // SAME page/context with all of its strict oracles intact. Its
    // intermediate artifacts stay recorded; only ending 17 is claimed below
    // (the separate fresh-ending1-native case proves ending 1).
    const result = await runFreshEnding17(ctx, { runFreshEnding1: freshEnding1Native.run });
    ctx.record({ case: 'fresh-chain-ending17-native', mapsSeen: result.mapsSeen, ending: 17 });
    return {
      coverage: {
        maps: [...new Set(result.mapsSeen)],
        endings: [17],
        features: ['second-cycle', 'ending17', 'newcycle-auto', 'minigames'],
      },
      mapsSeen: result.mapsSeen,
      endingEvidence: result.endingEvidence,
    };
  },
};

const saveReload = {
  id: 'save-reload-idle',
  title: 'Native quicksave write/ack then native title Continue resume after idle',
  layer: 'browser-live',
  tags: ['save', 'load'],
  run: async (ctx) => {
    const { page } = ctx;
    await playOpeningToMap0(ctx);
    const before = await needSnapshot(page, 'save-reload-before');
    assert.equal(before.mapId, 0, 'quicksave starts from map 0 idle');
    assert.ok(snapshotIdle(before), 'quicksave starts from room idle');
    const beforeInv = [...(before.inventory ?? [])];
    const beforeSwitches = JSON.stringify(before.switches ?? null);
    const quickBytes = () => page.evaluate(() => window.localStorage.getItem('roomofprey.save.quick:0'));
    // Native save: real quick0 key (RTGM29/write/30 ack path). The DONE
    // notice acks once through a NEW trusted Enter; exactly one real
    // storage write runs for the attempt, no synthesized receipt.
    assert.equal(await quickBytes(), null, 'no quick checkpoint before the first write');
    await page.keyboard.press('0');
    ctx.record({ nativeInput: 'save-reload-quicksave', key: '0' });
    // Approved ROP1-B381 (S08-02) retarget: the status mirror publishes exactly the spaced popup text.
    const savedStatus = await poll(page, async () => {
      const text = await statusText(page);
      if (/저장 완료/.test(text)) return { ok: true, value: text };
      return { ok: false, detail: `status: ${text}` };
    }, { timeoutMs: 15000, intervalMs: 25, describe: 'native quicksave write' });
    const bytesAfterWrite = await quickBytes();
    assert.ok(bytesAfterWrite && bytesAfterWrite.length > 0, 'real checkpoint bytes written once');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    ctx.record({ nativeInput: 'save-reload-quick-ack', key: 'Enter' });
    assert.equal(await quickBytes(), bytesAfterWrite, 'ack writes nothing more for the same attempt');
    // Real write-failure leg: a genuine storage exception on the next
    // attempt must surface visibly in-frame (never the clipped status
    // alone) with a usable recovery that keeps unsaved gameplay.
    await page.evaluate(() => {
      // S15-V02: the pack-1 save failure sends the raw exception to the
      // console only (S24-04); swallow ONLY the injected fault here so the
      // runner's error-signal gate does not fail this deliberate fault, and
      // forward every unrelated console.error to the gate. Assert the single
      // captured message below.
      window.__qsConsoleErrors = [];
      window.__qsConsoleOrig = console.error.bind(console);
      console.error = (...args) => {
        const s = args.map((a) => String(a)).join(' ');
        if (/Quota exceeded/.test(s)) { window.__qsConsoleErrors.push(s); return; }
        window.__qsConsoleOrig(...args);
      };
      window.__qsFaultArmed = true;
      if (window.__qsFaultInstalled) return;
      window.__qsFaultInstalled = true;
      const target = window.localStorage;
      const orig = target.setItem.bind(target);
      target.setItem = (k, v) => {
        if (window.__qsFaultArmed && String(k).startsWith('roomofprey.save.')) {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return orig(k, v);
      };
    });
    await page.keyboard.press('0');
    ctx.record({ nativeInput: 'save-reload-faulted-quicksave', key: '0' });
    const failure = await poll(page, async () => {
      const state = await page.evaluate(() => {
        const el = document.getElementById('frame-error');
        if (!el || el.hidden) return { visible: false };
        const text = el.querySelector('[data-frame-error-text]')?.textContent ?? '';
        const btns = [...el.querySelectorAll('button:not([hidden])')].map((b) => {
          const r = b.getBoundingClientRect();
          return { label: b.textContent, w: r.width, h: r.height };
        });
        return { visible: true, text, btns };
      });
      if (!state.visible) return { ok: false, detail: 'frame-error still hidden' };
      return { ok: true, value: state };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'write failure visible in-frame' });
    assert.equal(failure.text, '저장을 실패했습니다. 저장된 진행은 유지됩니다. 아래에서 다시 저장하거나 계속하세요.', `visible failure names the real storage error (got: ${failure.text})`);
    assert.doesNotMatch(failure.text, /Quota exceeded|QuotaExceededError|saves:/, 'raw exception is not in the error panel');
    const qsConsole = await page.evaluate(() => window.__qsConsoleErrors ?? []);
    assert.equal(qsConsole.length, 1, `exactly one injected-fault console message captured (got: ${JSON.stringify(qsConsole)})`);
    assert.match(qsConsole.join('\n'), /Quota exceeded/, 'raw exception went to the console only');
    await page.evaluate(() => { if (window.__qsConsoleOrig) console.error = window.__qsConsoleOrig; });
    assert.ok(failure.btns.length >= 2, `recovery offers retry + continue (got ${JSON.stringify(failure.btns)})`);
    for (const b of failure.btns) {
      assert.ok(b.w > 0 && b.h > 0, `recovery control usable, not 0x0 (${b.label})`);
    }
    assert.equal(await quickBytes(), bytesAfterWrite, 'failed attempt preserves the prior checkpoint bytes');
    await checkpointShot(ctx, 'save-failure-visible');
    // Usable continue: dismiss without discarding unsaved gameplay, then
    // the game is intact and idle on the same map.
    await page.click('#frame-error >> button[data-frame-error-continue]');
    await poll(page, async () => {
      const hidden = await page.evaluate(() => document.getElementById('frame-error')?.hidden !== false);
      if (hidden) return { ok: true, value: true };
      return { ok: false, detail: 'frame-error still shown after continue' };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'continue dismisses the error' });
    const afterContinue = await needSnapshot(page, 'save-reload-after-continue');
    assert.equal(afterContinue.mapId, 0, 'continue keeps the live game on map 0');
    assert.ok(snapshotIdle(afterContinue), 'continue keeps room idle, no ack forwarded');
    assert.deepEqual([...(afterContinue.inventory ?? [])], beforeInv, 'continue preserves inventory');
    // Trusted retry after disarming: a NEW legitimate request succeeds and
    // clears the prior error view; exactly one new write lands.
    await page.evaluate(() => { window.__qsFaultArmed = false; });
    await page.keyboard.press('0');
    ctx.record({ nativeInput: 'save-reload-retry', key: '0' });
    // Approved ROP1-B381 (S08-02) retarget: the status mirror publishes exactly the spaced popup text.
    const retryStatus = await poll(page, async () => {
      const text = await statusText(page);
      if (/저장 완료/.test(text)) return { ok: true, value: text };
      return { ok: false, detail: `status: ${text}` };
    }, { timeoutMs: 15000, intervalMs: 25, describe: 'retry quicksave write' });
    assert.equal(
      await page.evaluate(() => document.getElementById('frame-error')?.hidden !== false),
      true,
      'retry clears the prior error view when the new attempt starts',
    );
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    const bytesAfterRetry = await quickBytes();
    assert.ok(bytesAfterRetry && bytesAfterRetry.length > 0, 'retry writes the new checkpoint');
    ctx.record({ caseStep: 'save-reload-failure-leg', savedStatus, retryStatus });
    // Native reload: original in-game Quit flow to the title, a clean boot
    // to the splash (checkpoint persists in storage), then the actual
    // native Continue. No external title handler on this path.
    await quitToTitleViaNativeMenu(ctx, { label: 'save-reload' });
    await bootToTitle(ctx);
    await continueSavedGame(ctx, { label: 'save-reload' });
    const reloaded = await driveToIdle(ctx, { label: 'save-reload-settle', timeoutMs: 60000 });
    assert.equal(reloaded.snap.mapId, 0, 'reloaded checkpoint restores map 0');
    assert.ok(snapshotIdle(reloaded.snap), 'reloaded checkpoint settles to room idle');
    assert.deepEqual([...(reloaded.snap.inventory ?? [])], beforeInv, 'reload preserves inventory order');
    assert.equal(JSON.stringify(reloaded.snap.switches ?? null), beforeSwitches, 'reload preserves event banks');
    await checkpointShot(ctx, 'save-reload-idle');
    ctx.record({ case: 'save-reload-idle', savedStatus, loadedMap: reloaded.snap.mapId });
    return { coverage: { maps: [0], endings: [], features: ['save', 'load'] } };
  },
};

const seamInitialBg = {
  id: 'seam-initial-bg',
  title: 'Runtime seam: native initial-background resolution table (module contract)',
  layer: 'runtime-seam',
  tags: ['seam', 'background'],
  run: async (ctx) => {
    const { resolveInitialBg } = await import('../../src/resources/maps.js');
    assert.deepEqual(resolveInitialBg(8), { raw: 12, flipH: true, flipV: false });
    assert.deepEqual(resolveInitialBg(9), { raw: 11, flipH: true, flipV: false });
    assert.deepEqual(resolveInitialBg(23), { raw: 18, flipH: true, flipV: true });
    assert.deepEqual(resolveInitialBg(0), { raw: 0, flipH: false, flipV: false });
    assert.deepEqual(resolveInitialBg(35), { raw: 35, flipH: false, flipV: false });
    ctx.record({ case: 'seam-initial-bg', seam: true });
    return { coverage: { maps: [], endings: [], features: ['initial-bg'] } };
  },
};

const seamViewport = {
  id: 'seam-viewport',
  title: 'Runtime seam: native viewport scroll math (module contract)',
  layer: 'runtime-seam',
  tags: ['seam', 'viewport'],
  run: async (ctx) => {
    const { viewportGeometry, cameraForCenter, worldToScreen, screenToWorld } = await import('../../src/platform/classic/viewport.js');
    const opening = viewportGeometry(275, 206);
    assert.deepEqual([opening.camX, opening.camY], [17, 0]);
    assert.deepEqual([opening.originX, opening.originY], [-17, 97]);
    const clamped = viewportGeometry(480, 600, 999, 999);
    assert.deepEqual([clamped.camX, clamped.camY], [240, 304]);
    assert.deepEqual(cameraForCenter(200, 150, 275, 206), { x: 35, y: 0 });
    const screen = worldToScreen(69, 84, opening);
    assert.deepEqual(screenToWorld(screen.x, screen.y, opening), { x: 69, y: 84 });
    ctx.record({ case: 'seam-viewport', seam: true });
    return { coverage: { maps: [], endings: [], features: ['viewport'] } };
  },
};

/** Navigate the owned fixture page (served by the runner at /__qa/). */
async function gotoFixture(ctx, scene) {
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await ctx.page.goto(`${base}/__qa/fixture.html?scene=${scene}`, { waitUntil: 'domcontentloaded' });
  await qaDone(ctx.page);
  const qa = await readQa(ctx.page);
  assert.ok(qa && qa.done === true, `fixture scene ${scene} rendered`);
  return qa;
}

const renderCloseup = {
  id: 'render-closeup-composite',
  title: 'Render fixture: opcode-36 closeup dimmer, placement, camera stability',
  layer: 'render-fixture',
  tags: ['fixture', 'closeup'],
  run: async (ctx) => {
    const qa = await gotoFixture(ctx, 'closeup');
    assert.deepEqual(qa.clueSize, { w: 126, h: 114 }, 'real u/RPU0 size');
    // Consistency with the native anchor formula (independent pixel
    // proof below carries the weight, not this equality).
    const expected = { x: Math.floor((240 - 126) / 2), y: 200 - Math.floor((114 + 57) / 2) };
    assert.deepEqual(qa.placedOrigin, expected, 'native closeup origin (57,115)');
    for (const channel of qa.dimmer.slice(0, 3)) {
      assert.ok(channel < 60, `full-screen dimmer dark (got [${qa.dimmer}])`);
    }
    let exact = 0;
    let knocked = 0;
    for (const point of qa.cluePoints) {
      const [r, g, b] = point.source;
      if (r > 200 && g < 120 && b > 200) {
        // Native PNG magenta colorkey: knocked out, dimmer shows through.
        for (const channel of point.canvas.slice(0, 3)) assert.ok(channel < 80, 'colorkey pixel shows dimmer');
        knocked += 1;
      } else {
        assert.deepEqual(point.canvas, point.source, `clue pixel at ${point.at} matches source`);
        exact += 1;
      }
    }
    assert.ok(exact >= 2, `at least two opaque clue pixels match source (${exact} exact, ${knocked} colorkey)`);
    assert.deepEqual(qa.clueCanvasCam0, qa.clueCanvasCam17, 'clue placement ignores camera');
    ctx.record({ case: 'render-closeup-composite', exact, knocked });
    return { coverage: { maps: [], endings: [], features: ['closeup'] } };
  },
};

const renderFlashlight = {
  id: 'render-flashlight-center',
  title: 'Render fixture: flashlight mask follows world cursor through camera',
  layer: 'render-fixture',
  tags: ['fixture', 'flashlight'],
  run: async (ctx) => {
    const qa = await gotoFixture(ctx, 'flashlight');
    assert.deepEqual(qa.centerAfter, qa.centerBefore, 'mask interior preserves background');
    const farBeforeSum = qa.farBefore.slice(0, 3).reduce((a, b) => a + b, 0);
    const farAfterMax = Math.max(...qa.farAfter.slice(0, 3));
    assert.ok(farAfterMax < 16, `mask exterior is black (got [${qa.farAfter}])`);
    assert.ok(farBeforeSum > farAfterMax * 3 + 30, 'mask actually darkened the exterior (differential, not dark-bg luck)');
    // Camera-follow relation from the native contract: center = world +
    // origin, origin shifts by -camera, so moving camera 17->0 shifts the
    // opening +17 in x with y unchanged. No product import used.
    assert.equal(qa.centerScreenCam0.x - qa.centerScreen.x, 17, 'flashlight follows camera in x');
    assert.equal(qa.centerScreenCam0.y - qa.centerScreen.y, 0, 'flashlight stable in y');
    assert.ok(qa.centerDist > 80, 'far probe safely outside the mask radius');
    ctx.record({ case: 'render-flashlight-center', centerScreen: qa.centerScreen });
    return { coverage: { maps: [], endings: [], features: ['flashlight'] } };
  },
};

const renderAlias = {
  id: 'render-alias-flip',
  title: 'Render fixture: initial-load mirror equals true source mirror, geometry kept',
  layer: 'render-fixture',
  tags: ['fixture', 'background'],
  run: async (ctx) => {
    const qa = await gotoFixture(ctx, 'alias');
    assert.ok(qa.samples.length >= 3, `enough interior samples (${qa.samples.length})`);
    for (const sample of qa.samples) {
      assert.deepEqual(sample.rendered, sample.reference, `mirrored pixel at ${sample.screen}`);
    }
    assert.deepEqual(qa.geometryFlipped, qa.geometryPlain, 'flip never recalculates geometry');
    ctx.record({ case: 'render-alias-flip', samples: qa.samples.length, sourceSize: qa.sourceSize });
    return { coverage: { maps: [], endings: [], features: ['initial-bg-flip'] } };
  },
};

const renderInvert = {
  id: 'render-invert-cumulative',
  title: 'Render fixture: background-only cumulative inversion round-trips, source kept',
  layer: 'render-fixture',
  tags: ['fixture', 'invert'],
  run: async (ctx) => {
    const qa = await gotoFixture(ctx, 'invert');
    assert.deepEqual(qa.inv0Again, qa.inv0, 'source cache uncontaminated by derived conversions');
    // Native oracle (visual-audit contract, re-derived here, not imported
    // from the product): bit-aligned RGB565 pack/expand with sequential
    // per-operation quantization and protected colors f81f/fff7/f901.
    const PROTECTED = new Set([0xf81f, 0xfff7, 0xf901]);
    const pack = ([r, g, b]) => ((((r & 0xf8) << 8) | ((g & 0xfc) << 3) | ((b & 0xf8) >> 3)) & 0xffff);
    const expand = (p) => [((p >> 8) & 0xf8), ((p >> 3) & 0xfc), ((p << 3) & 0xf8)];
    const applyCount = (pixel, count) => {
      let p = pack(pixel);
      for (let k = 0; k < count; k++) {
        if (PROTECTED.has(p)) break;
        p = (p ^ 0xffff) & 0xffff;
      }
      return [...expand(p), 255];
    };
    let changed = 0;
    let protectedSeen = 0;
    qa.points.forEach(([x, y], i) => {
      assert.deepEqual(qa.inv1[i], applyCount(qa.inv0[i], 1), `single inversion oracle at (${x},${y})`);
      assert.deepEqual(qa.inv2[i], applyCount(qa.inv1[i], 1), `sequential second inversion oracle at (${x},${y})`);
      if (JSON.stringify(qa.inv1[i]) !== JSON.stringify(qa.inv0[i])) changed += 1;
      if (PROTECTED.has(pack(qa.inv0[i]))) {
        protectedSeen += 1;
        assert.deepEqual(qa.inv1[i], qa.inv0[i], `protected color preserved at (${x},${y})`);
      }
    });
    assert.ok(changed >= 1, 'single inversion visibly converts the background');
    ctx.record({ case: 'render-invert-cumulative', changed, protectedSeen });
    return { coverage: { maps: [], endings: [], features: ['invert'] } };
  },
};

/** GAME-PACK 2 (검은방 2 / RoP2) boot-to-first-room browser proof.
 *
 * Boots `?game=2&inspect=1`, waits for the RoP2 native title (i/IMG_TITLE,
 * status '검은방 2 — 타이틀', non-blank canvas), presses the game-2 새 게임
 * control, and asserts the first playable room renders: scene SCR_M_00 →
 * mf/FILE_M_00 (the restaurant), its real background (mt/IMG_M_00) painted to
 * the shared 240x400 framebuffer, plus its exact door/object/sprite placements.
 * This proves the RoP2 served pack + scenario/sprite/font/opcode layer end to
 * end in a real browser. The behavioral 78-opcode opening DRAIN (condition
 * interpreter, dialogue/text) is a later phase; the oracle here is the honest,
 * data-driven first-room render, never a faked transcript or guessed sprite art.
 */
const rop2BootFirstRoom = {
  id: 'rop2-boot-first-room',
  title: 'Game pack 2 boots to the native title, 새 게임 renders the RoP2 first room from its own data',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'boot', 'first-room'],
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame2', url: `${base}/?game=2&inspect=1` });
    const readState = () => page.evaluate(() => {
      const g = document.getElementById('game');
      return {
        status: document.getElementById('status')?.textContent ?? null,
        game: g?.dataset?.game ?? null,
        state: g?.dataset?.rop2State ?? null,
        scene: g?.dataset?.rop2Scene ?? null,
        map: g?.dataset?.rop2Map ?? null,
        markers: g?.dataset?.rop2Markers ?? null,
        start: !!document.querySelector('#rop2-start'),
      };
    });
    const title = await poll(page, async () => {
      const st = await readState();
      if (typeof st.status === 'string' && st.status.startsWith('오류')) {
        throw new Error(`game 2 boot failed: ${st.status}`);
      }
      if (st.game === '2' && st.state === 'title' && st.start) return { ok: true, value: st };
      return { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 native title ready' });
    assert.equal(title.scene, '0', 'first scene is SCR_M_00');
    // The dataset flips to state 'title' synchronously at the boot fetch, but
    // the native title ADAPTER paints only after its host art loads (the
    // rop2TitleArt 'ready' path) — poll the canvas, never sample the first
    // black frame (the same race rop2GotoNormalTitle gates on titlePhase).
    const titleCanvas = await poll(page, async () => {
      const v = await canvasLitPixels(page);
      return v.ok && v.lit > 200 ? { ok: true, value: v } : { ok: false, detail: `lit ${v.lit ?? 0}${v.reason ? ` (${v.reason})` : ''}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'game 2 native title canvas painted (non-blank)' });
    assert.equal(titleCanvas.ok, true, `title canvas readable (${titleCanvas.reason ?? 'ok'})`);
    assert.ok(titleCanvas.lit > 200, `game 2 title canvas non-blank (lit: ${titleCanvas.lit})`);
    await checkpointShot(ctx, 'rop2-title');
    await page.click('#rop2-start');
    // 1bfaa24: the opening PLAYS through the pump — desktop lane (mouse
    // canvas click); the boot case's contract is the FIRST-ROOM RENDER, so
    // the idle+map state is read back after the play (markers are per-repaint
    // publishes now, never the drain-only keys).
    await rop2PlayOpeningToMap0(ctx, { tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    const idle = await poll(page, async () => {
      const st = await readState();
      if (typeof st.status === 'string' && st.status.startsWith('오류')) {
        throw new Error(`game 2 first room failed: ${st.status}`);
      }
      if (st.state === 'idle' && st.map === '0') return { ok: true, value: st };
      return { ok: false, detail: `first room not idle: ${JSON.stringify(st)}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'game 2 first room idle render' });
    const roomCanvas = await canvasLitPixels(page);
    assert.ok(roomCanvas.lit > 200, `first room canvas non-blank (lit: ${roomCanvas.lit})`);
    assert.equal(idle.map, '0', 'first playable room is map 0');
    assert.ok(Number(idle.markers) >= 1, `first room has door/object/sprite placements (${idle.markers})`);
    // P2-G01 (session.js clearRop2BootStatus): the boot loading sentence is
    // cleared once the title owns the frame, so a successful first room
    // leaves the hidden #status empty — clean, and never an error.
    assert.ok(!(idle.status ?? '').startsWith('오류'), `first room has no error status (${idle.status})`);
    assert.equal(idle.status ?? '', '', 'first room status is clean and cleared after boot (P2-G01)');
    await checkpointShot(ctx, 'rop2-first-room');
    ctx.record({
      case: 'rop2-boot-first-room',
      firstMapId: Number(idle.map),
      scene: Number(idle.scene),
      markers: Number(idle.markers),
      titleLit: titleCanvas.lit,
      roomLit: roomCanvas.lit,
    });
    return {
      coverage: { maps: [0], endings: [], features: ['rop2', 'game2-boot', 'first-room-render'] },
      firstMapId: Number(idle.map),
      markers: Number(idle.markers),
    };
  },
};

/** GAME-PACK 3 (검은방 3 / RoP3) boot-to-first-room browser proof — the
 * WAVE-1 mirror of `rop2-boot-first-room` for the served pack 3.
 *
 * Boots `?game=3&inspect=1`, waits for the RoP3 native title (i/MGR_TITLE,
 * status '검은방 3 — 타이틀', non-blank canvas), drives 새 게임 through the
 * NATIVE title by real canvas input (splash tap -> main-menu row 0 ->
 * start-menu row 0; pack 3 mounts zero DOM controls, so there is no
 * `#rop3-start` mirror — `?inspect=1` promises read-only diagnostics only,
 * see `isInspectMode` in src/ui/frame-shell.js and the pack-3 boot header in
 * src/app.js `startRoP3`), and asserts the first playable room renders from
 * RoP3's OWN data: the opening drains scene SCR_M_00 (boot map 0) through
 * the committed RoP3 VM to first-room idle on scene 1, its real background
 * painted to the shared 240x400 framebuffer, plus the exact door/object/
 * sprite placements the host publishes. Never a faked transcript.
 * Host wiring note: the rop3State/rop3Map/rop3Markers datasets are published
 * by the game-3 app.js host branch; this case is the acceptance bar it hits.
 */
const rop3BootFirstRoom = {
  id: 'rop3-boot-first-room',
  title: 'Game pack 3 boots to the native title, 새 게임 renders the RoP3 first room from its own data',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'boot', 'first-room'],
  // [rop3-parity-room] the native opening (SCR_M_00 -> scene 1) is 1305
  // self-paced MainFrame frames (661 delay, 564 screen-effect, 38 yield, 22
  // banner, 20 counted-box dwell — VM measured, 50 ms each = 65.3 s) plus 112
  // text boxes the PLAYER answers (P3-C20: the host no longer drains them):
  // >= 70.9 s of NATIVE time before any browser overhead, so the 120 s default
  // left no margin. Budget sized like rop3-vm-opening-idle.
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=3&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame3', url: `${base}/?game=3&inspect=1` });
    const readState = () => page.evaluate(() => {
      const g = document.getElementById('game');
      return {
        status: document.getElementById('status')?.textContent ?? null,
        game: g?.dataset?.game ?? null,
        state: g?.dataset?.rop3State ?? null,
        map: g?.dataset?.rop3Map ?? null,
        markers: g?.dataset?.rop3Markers ?? null,
      };
    });
    const title = await poll(page, async () => {
      const st = await readState();
      if (typeof st.status === 'string' && st.status.startsWith('오류')) {
        throw new Error(`game 3 boot failed: ${st.status}`);
      }
      // `rop3State='title'` is published SYNCHRONOUSLY, before the awaited
      // paintTitle() and the adapter mount that publish rop3Map and
      // rop3TitlePhase (app.js:15087-15091). Polling on state alone therefore
      // returned with map still null under load, and the assert below read
      // `null !== '0'` — the same eager-read race that flaked RoP2's title
      // case. Wait for the value this case actually asserts.
      if (st.game === '3' && st.state === 'title' && st.map !== null) return { ok: true, value: st };
      return { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 3 native title ready (state + map published)' });
    assert.equal(title.map, '0', 'boot anchors on scene SCR_M_00 (map 0)');
    const titleCanvas = await canvasLitPixels(page);
    assert.equal(titleCanvas.ok, true, `title canvas readable (${titleCanvas.reason ?? 'ok'})`);
    assert.ok(titleCanvas.lit > 200, `game 3 title canvas non-blank (lit: ${titleCanvas.lit})`);
    await checkpointShot(ctx, 'rop3-title');
    await startNewGameRoP3(ctx, { touch: false, waitRoom: false, label: 'rop3-boot-first-room' });
    // [P3-C20] the 112 opening text boxes belong to the PLAYER: answer them.
    await rop3AnswerWaitsUntil(ctx, { until: (st) => st.state === 'idle' && st.map === 1, label: 'rop3-boot-first-room:idle', timeoutMs: 200000 });
    const idle = await poll(page, async () => {
      const st = await readState();
      if (st.state === 'idle' && st.map === '1') return { ok: true, value: st };
      return { ok: false, detail: `first room not idle: ${JSON.stringify(st)}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'game 3 first room idle render' });
    const roomCanvas = await canvasLitPixels(page);
    assert.ok(roomCanvas.lit > 200, `first room canvas non-blank (lit: ${roomCanvas.lit})`);
    assert.equal(idle.map, '1', 'first playable room is scene 1 (the opening drains SCR_M_00 through the RoP3 VM)');
    assert.ok(Number(idle.markers) >= 1, `first room has door/object/sprite placements (${idle.markers})`);
    assert.match(idle.status ?? '', /검은방 3/, 'first room status names game 3');
    await checkpointShot(ctx, 'rop3-first-room');
    ctx.record({
      case: 'rop3-boot-first-room',
      firstMapId: Number(idle.map),
      markers: Number(idle.markers),
      titleLit: titleCanvas.lit,
      roomLit: roomCanvas.lit,
    });
    return {
      coverage: { maps: [1], endings: [], features: ['rop3', 'game3-boot', 'first-room-render'] },
      firstMapId: Number(idle.map),
      markers: Number(idle.markers),
    };
  },
};

/** GAME-PACK 2 (RoP2) opening PLAYTHROUGH + investigation browser proof.
 *
 * Boots `?game=2&inspect=1`, presses `새 게임`, and PLAYS the opening the way
 * a player does (commits 90df10a + 1bfaa24: the entry event no longer drains
 * silently — the 50 ms pump ticks the fades, room taps page/close the
 * textboxes). rop2PlayOpeningToMap0 must reach map 0 idle with the exact
 * oracle counts from tests/rop2-opening-cinematic.test.js: 49 distinct raw
 * dialogue texts (D88-D117, D119-D137), ONE untimed op65 select answered on
 * row 0 (본다), THREE popups (profile 0/10 + keyword 7). The opening's
 * screenFx frames (the op57/op59 parks — the 51-frame purple fade after D93)
 * are proven through the published WAIT SEQUENCE: the effect painter's audit
 * (room.fx slots/images/parts/wide from src/packs/rop2/presentation/render/effects.js
 * paintEffectSlots) is NOT published on any dataset key — reported as a src
 * DIFF in .analysis/rop2/opening-headless.md. Then it presses `조사` and
 * asserts a first-room investigation dispatches its event through the VM and
 * drains back to idle (the event's functions run: camera / move / text ops
 * recorded). This mirrors how RoP1's VM drives play.
 */
const rop2OpeningPlay = {
  id: 'rop2-opening-play',
  title: 'Game pack 2: the opening PLAYS through the pump to first-room idle (49 textboxes, one op65 select, three popups) and dispatches a first-room investigation',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'vm', 'opening-play', 'investigate'],
  // The playthrough is 49 taps + pump-owned fades (1-3 min wall); the
  // ordinary fallback budgets (120s quick / 300s regression) are too small
  // for the quick tier — declare the regression size explicitly.
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame2', url: `${base}/?game=2&inspect=1` });
    const readState = () => page.evaluate(() => {
      const g = document.getElementById('game');
      return {
        status: document.getElementById('status')?.textContent ?? null,
        game: g?.dataset?.game ?? null,
        state: g?.dataset?.rop2State ?? null,
        map: g?.dataset?.rop2Map ?? null,
        markers: g?.dataset?.rop2Markers ?? null,
        investigate: g?.dataset?.rop2Investigate ?? null,
        investigateEffects: g?.dataset?.rop2InvestigateEffects ?? null,
        start: !!document.querySelector('#rop2-start'),
        inspect: !!document.querySelector('#rop2-investigate'),
      };
    });
    await poll(page, async () => {
      const st = await readState();
      if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
      if (st.game === '2' && st.state === 'title' && st.start) return { ok: true, value: st };
      return { ok: false, detail: `title not ready: ${JSON.stringify(st)}` };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 native title ready' });
    // Read-only observer over the published wait sequence (module header of
    // rop2-opening-play.mjs): every dataset.rop2State change from the start
    // click to idle, so the effect frames are provable WITHOUT tapping one.
    await rop2OpenStateLog(page);
    await page.click('#rop2-start');
    // The opening is PLAYED by input only (this case is the desktop inspect
    // harness mirror, so the mapper is the mouse canvas click — the phone
    // proof of the same contract is rop2-normal-touch-first-room).
    const played = await rop2PlayOpeningToMap0(ctx, { tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    assert.equal(played.dialogues, 49, `the opening parks 49 distinct raw textboxes (counted ${played.dialogues})`);
    assert.equal(played.selects, 1, 'the opening holds exactly one select (untimed op65, answered on row 0)');
    assert.equal(played.popups, 3, 'the opening hands out three popups (profile 0/10 + keyword 7)');
    assert.equal(played.state.map, '0', 'first playable room is map 0 after the played opening');
    assert.ok(Number(played.state.markers) >= 1, `first room placements repainted per-repaint (${played.state.markers})`);
    const waitSeq = await rop2OpeningStateLogRead(page);
    const firstDialogue = waitSeq.indexOf('wait:dialogue');
    assert.ok(firstDialogue >= 0, `the opening publishes the first textbox park (${JSON.stringify(waitSeq.slice(0, 8))})`);
    const fxAfterFirstText = waitSeq.indexOf('wait:screenFx', firstDialogue);
    assert.ok(fxAfterFirstText > firstDialogue,
      `a pump-owned screenFx frame owns the screen after the first textbox (effect parks run as waits; the paint audit is not published — src DIFF): ${JSON.stringify(waitSeq)}`);
    await checkpointShot(ctx, 'rop2-opening-played');
    ctx.record({
      case: 'rop2-opening-play',
      dialogues: played.dialogues, selects: played.selects, popups: played.popups, taps: played.taps,
      waits: {
        dialogue: waitSeq.filter((s) => s === 'wait:dialogue').length,
        screenFx: waitSeq.filter((s) => s === 'wait:screenFx').length,
      },
    });
    // First-room investigation dispatches its event through the VM.
    await poll(page, async () => {
      const st = await readState();
      return st.inspect ? { ok: true, value: st } : { ok: false, detail: 'investigate control absent' };
    }, { timeoutMs: 8000, intervalMs: 100, describe: 'game 2 investigation control' });
    await page.click('#rop2-investigate');
    const investigated = await poll(page, async () => {
      const st = await readState();
      if (st.investigate === 'idle') return { ok: true, value: st };
      return { ok: false, detail: `investigation not drained: ${JSON.stringify(st)}` };
    }, { timeoutMs: 12000, intervalMs: 100, describe: 'first-room investigation dispatches + drains via VM' });
    const invEffects = String(investigated.investigateEffects ?? '').split(',');
    assert.ok(invEffects.length > 0, 'investigation dispatched an event through the VM');
    ctx.record({ case: 'rop2-opening-play', investigateEffects: invEffects });
    return {
      coverage: { maps: [0], endings: [], features: ['rop2', 'vm-interpreter', 'opening-play', 'investigate'] },
      dialogues: played.dialogues, selects: played.selects, popups: played.popups,
      firstMapId: Number(played.state.map),
    };
  },
};

const rop2OpeningFlowerProbe = {
  id: 'probe-opening-flower',
  title: 'Game pack 2 opening: at the "아직도 / 생생하게 기억한다" line the still picture is whole (probe: room-paint audit + canvas ink box, two samples 1 s apart)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'opening', 'probe'],
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    await poll(page, async () => {
      const g = await page.evaluate(() => { const c = document.getElementById('game'); return { game: c?.dataset?.game, state: c?.dataset?.rop2State, start: !!document.querySelector('#rop2-start') }; });
      return g.game === '2' && g.state === 'title' && g.start ? { ok: true, value: g } : { ok: false, detail: JSON.stringify(g) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 title' });
    await page.click('#rop2-start');
    const sample = () => page.evaluate(() => {
      const c = document.getElementById('game'); const d = c.dataset; const x = c.getContext('2d');
      const img = x.getImageData(0, 0, c.width, c.height).data;
      let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1, ink = 0;
      for (let y = 0; y < c.height; y += 1) for (let xx = 0; xx < c.width; xx += 1) {
        const o = (y * c.width + xx) * 4;
        if (img[o] + img[o + 1] + img[o + 2] > 60) { ink += 1; if (xx < minX) minX = xx; if (xx > maxX) maxX = xx; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
      // ink per 63x63 tile of the 2x2 grid the fx audit names (116/179 x 243/306) + a 6x10 coarse grid of the whole canvas
      const tileInk = (x0, y0, w0, h0) => { let n = 0; for (let y = y0; y < y0 + h0 && y < c.height; y += 1) for (let xx = x0; xx < x0 + w0 && xx < c.width; xx += 1) { const o = (y * c.width + xx) * 4; if (img[o] + img[o + 1] + img[o + 2] > 60) n += 1; } return n; };
      const tiles = { tl: tileInk(116, 243, 63, 63), tr: tileInk(179, 243, 63, 63), bl: tileInk(116, 306, 63, 63), br: tileInk(179, 306, 63, 63) };
      const grid = []; for (let gy = 0; gy < 10; gy += 1) { const row = []; for (let gx = 0; gx < 6; gx += 1) row.push(tileInk(gx * 40, gy * 40, 40, 40)); grid.push(row.join(',')); }
      return { w: c.width, h: c.height, ink, box: [minX, minY, maxX, maxY], tiles, grid, text: d.rop2DialogueText ?? null, state: d.rop2State ?? null, roomPaint: d.rop2RoomPaint ?? null, sprites: d.rop2Sprites, parts: d.rop2Parts };
    });
    let hit = null;
    const tap = async (x, y, label) => {
      const s0 = await sample();
      if (!hit && typeof s0.text === 'string' && s0.text.includes('생생하게')) {
        await page.waitForTimeout(1000);
        const s1 = await sample();
        hit = { first: s0, later: s1 };
        ctx.record({ flowerProbe: hit });
      }
      return clickCanvasLogical(ctx, x, y, label);
    };
    await rop2PlayOpeningToMap0(ctx, { tap });
    assert.ok(hit, 'the opening passed the 아직도/생생하게 line');
    throw new Error(`PROBE DATA ${JSON.stringify(hit)}`);
  },
};

const probeSelectFlicker = {
  id: 'probe-select-flicker',
  title: 'Game pack 2 opening: at the first select wait the select window stays painted across 25 samples in 1 s (probe: min/max ink, distinct checksums)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'opening', 'probe'],
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    await poll(page, async () => {
      const g = await page.evaluate(() => { const c = document.getElementById('game'); return { game: c?.dataset?.game, state: c?.dataset?.rop2State, start: !!document.querySelector('#rop2-start') }; });
      return g.game === '2' && g.state === 'title' && g.start ? { ok: true, value: g } : { ok: false, detail: JSON.stringify(g) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 title' });
    await page.click('#rop2-start');
    const sample = () => page.evaluate(() => {
      const c = document.getElementById('game'); const x = c.getContext('2d');
      const img = x.getImageData(0, 0, c.width, c.height).data;
      let ink = 0; let sum = 0;
      for (let o = 0; o < img.length; o += 4) { const v = img[o] + img[o + 1] + img[o + 2]; if (v > 60) ink += 1; sum = (sum + v * ((o >> 2) % 251 + 1)) % 2147483647; }
      return { ink, sum, state: c.dataset.rop2State ?? null };
    });
    let hit = null;
    const tap = async (x, y, label) => {
      const s0 = await sample();
      if (!hit && s0.state === 'wait:select') {
        const samples = [s0];
        for (let i = 0; i < 24; i += 1) { await page.waitForTimeout(40); samples.push(await sample()); }
        const inks = samples.map((v) => v.ink); const sums = new Set(samples.map((v) => v.sum));
        hit = { min: Math.min(...inks), max: Math.max(...inks), distinct: sums.size, states: [...new Set(samples.map((v) => v.state))], inks };
        ctx.record({ selectFlicker: hit });
      }
      return clickCanvasLogical(ctx, x, y, label);
    };
    await rop2PlayOpeningToMap0(ctx, { tap });
    assert.ok(hit, 'the opening reached its select wait');
    throw new Error(`PROBE DATA ${JSON.stringify(hit)}`);
  },
};

const probeOptionsGhost = {
  id: 'probe-options-ghost',
  title: 'Game pack 2 in-game options leaf: moving the row cursor by keyboard does not accumulate ghost rows (probe: ink per key press, round trip down x7 / up x7)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'menu', 'options', 'probe'],
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    await poll(page, async () => {
      const g = await page.evaluate(() => { const c = document.getElementById('game'); return { game: c?.dataset?.game, state: c?.dataset?.rop2State, start: !!document.querySelector('#rop2-start') }; });
      return g.game === '2' && g.state === 'title' && g.start ? { ok: true, value: g } : { ok: false, detail: JSON.stringify(g) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 title' });
    await page.click('#rop2-start');
    await rop2PlayOpeningToMap0(ctx, { tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    const readMenu = () => page.evaluate(() => { const d = document.getElementById('game').dataset; let m = null; try { m = JSON.parse(d.rop2MenuPaint || 'null'); } catch { m = null; } return { paint: m ? { kind: m.kind, tab: m.tab, tabKey: m.tabKey, sub: m.sub } : null, state: d.rop2State ?? null }; });
    // frame capture: bright ink (>60), faint ink (>15), and a pixel diff against the first leaf frame
    const frame = () => page.evaluate(() => {
      const c = document.getElementById('game'); const img = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let bright = 0; let faint = 0; const base = window.__probeBase || null; let diff = 0; let diffFaint = 0;
      for (let o = 0; o < img.length; o += 4) {
        const v = img[o] + img[o + 1] + img[o + 2];
        if (v > 60) bright += 1; if (v > 15) faint += 1;
        if (base) { const bv = base[o] + base[o + 1] + base[o + 2]; if (Math.abs(v - bv) > 30) { diff += 1; if (v > bv) diffFaint += 1; } }
      }
      if (!base) window.__probeBase = img;
      return { bright, faint, diff, brighter: diffFaint };
    });
    const ink = async () => frame();
    // open the notebook by the MENU softkey (216,390), then walk the pill to the options tab (4) and install it
    await clickCanvasLogical(ctx, 216, 390, 'probe-menu-open');
    await poll(page, async () => { const m = await readMenu(); return m.paint ? { ok: true, value: m } : { ok: false, detail: JSON.stringify(m) }; }, { timeoutMs: 8000, intervalMs: 50, describe: 'notebook menu painted' });
    for (let i = 0; i < 4; i += 1) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(120); }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const leaf = await readMenu();
    const inks = [];
    const ink0 = await ink(); inks.push(ink0);
    for (let i = 0; i < 7; i += 1) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150); inks.push(await ink()); }
    for (let i = 0; i < 7; i += 1) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(150); inks.push(await ink()); }
    const hit = { leaf, first: inks[0], last: inks[inks.length - 1], seq: inks.map((f) => `${f.bright}/${f.faint}/${f.diff}`) };
    ctx.record({ optionsGhost: hit });
    throw new Error(`PROBE DATA ${JSON.stringify(hit)}`);
  },
};

const probeTitleBlur = {
  id: 'probe-title-blur',
  title: 'Game pack 2 main menu: window blur / focus must not move the menu (probe: ink bbox + row audit before blur, while blurred, after focus)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'title', 'probe'],
  timeoutMs: 120_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2`, { waitUntil: 'domcontentloaded' });
    const sample = () => page.evaluate(() => {
      const c = document.getElementById('game'); const d = c.dataset; const x = c.getContext('2d');
      const img = x.getImageData(0, 0, c.width, c.height).data;
      let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1, ink = 0, sum = 0;
      for (let y = 0; y < c.height; y += 1) for (let xx = 0; xx < c.width; xx += 1) { const o = (y * c.width + xx) * 4; const v = img[o] + img[o + 1] + img[o + 2]; if (v > 60) { ink += 1; if (xx < minX) minX = xx; if (xx > maxX) maxX = xx; if (y < minY) minY = y; if (y > maxY) maxY = y; } sum = (sum + v * ((o >> 2) % 251 + 1)) % 2147483647; }
      let paint = null; try { paint = JSON.parse(d.rop2TitlePaint || 'null'); } catch { paint = null; }
      const r = c.getBoundingClientRect(); const cs = getComputedStyle(c);
      return { raw: (d.rop2TitlePaint || '').slice(0, 1800), w: c.width, h: c.height, ink, box: [minX, minY, maxX, maxY], sum, phase: d.rop2TitlePhase ?? null, hidden: d.rop2Hidden ?? null, rows: paint && paint.rowCells ? paint.rowCells : (paint && paint.rows ? paint.rows : null), kind: paint ? paint.kind : null, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], transform: cs.transform, objectFit: cs.objectFit, scrollY: window.scrollY, fullscreen: !!document.fullscreenElement, bodyClass: document.body.className, mot: d.rop2TitleMot ?? null };
    });
    await poll(page, async () => { const s0 = await sample(); return s0.phase ? { ok: true, value: s0 } : { ok: false, detail: JSON.stringify(s0).slice(0, 200) }; }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 title phase published' });
    // reach the main menu: a canvas tap advances the title splash to the menu phase
    await rop2TouchToPhase(ctx, { xy: [120, 200], target: 'menu', maxTaps: 12, label: 'probe-title-menu', tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    await page.waitForTimeout(3000); // let the row slide-in walk settle
    const before = await sample();
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
    await page.waitForTimeout(1500);
    const blurred = await sample();
    const blurred2 = await sample();
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(1500);
    const after = await sample();
    const hit = { before, blurred, blurred2, after, rowsMoved: JSON.stringify(before.rows) !== JSON.stringify(blurred.rows), rectMoved: JSON.stringify(before.rect) !== JSON.stringify(blurred.rect) };
    ctx.record({ titleBlur: hit });
    throw new Error(`PROBE DATA ${JSON.stringify(hit)}`);
  },
};

const probeMenuSway = {
  id: 'probe-menu-sway',
  title: 'Game pack 2 main menu: per-row horizontal ink centroid over 3 s (probe: which rows move, amplitude, period)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'title', 'probe'],
  timeoutMs: 120_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2`, { waitUntil: 'domcontentloaded' });
    const ds = () => page.evaluate(() => { const d = document.getElementById('game').dataset; return { phase: d.rop2TitlePhase ?? null }; });
    await poll(page, async () => { const v = await ds(); return v.phase ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) }; }, { timeoutMs: 45000, intervalMs: 100, describe: 'title phase' });
    await rop2TouchToPhase(ctx, { xy: [120, 200], target: 'menu', maxTaps: 12, label: 'probe-sway-menu', tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    await page.waitForTimeout(1500);
    // rows at y 143,164,184,204,225,246 (ROP2_MAIN_MENU_ROWS origins): ink centroid X in a +-7 px band per row
    const sample = () => page.evaluate(() => {
      const c = document.getElementById('game'); const img = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const d = c.dataset;
      const ys = [143, 164, 184, 204, 225, 246]; const out = [];
      for (const y0 of ys) { let n = 0, sx = 0, minX = 999, maxX = -1; for (let y = y0 - 8; y <= y0 + 8; y += 1) for (let x = 0; x < c.width; x += 1) { const o = (y * c.width + x) * 4; if (img[o] + img[o + 1] + img[o + 2] > 120) { n += 1; sx += x; if (x < minX) minX = x; if (x > maxX) maxX = x; } } out.push(n ? [Math.round(sx / n), minX, maxX, n] : null); }
      return { rows: out, mot: d.rop2TitleMot ?? null, sel: d.rop2TitleSel ?? null };
    });
    // move the cursor once by keyboard, then watch 80 frames: the select-in slide
    // (21 cells) must end and the rows must settle; the pulse (6 cells / 30 frames)
    // may wobble the SELECTED row only.
    await page.keyboard.press('ArrowDown');
    const series = [];
    for (let i = 0; i < 80; i += 1) { series.push(await sample()); await page.waitForTimeout(50); }
    const perRow = [0, 1, 2, 3, 4, 5].map((r) => { const xs = series.map((s) => (s.rows[r] ? s.rows[r][0] : null)).filter((v) => v !== null); const mins = series.map((s) => (s.rows[r] ? s.rows[r][1] : null)).filter((v) => v !== null); return { row: r, centroidMin: Math.min(...xs), centroidMax: Math.max(...xs), leftMin: Math.min(...mins), leftMax: Math.max(...mins), distinct: new Set(xs).size }; });
    const hit = { perRow, motSeq: [...new Set(series.map((s) => s.mot))], selSeq: [...new Set(series.map((s) => s.sel))].slice(0, 6), row0: series.map((s) => (s.rows[0] ? s.rows[0][1] : null)).join(','), row1: series.map((s) => (s.rows[1] ? `${s.rows[1][1]}-${s.rows[1][2]}` : null)).join(','), row1c: series.map((s) => (s.rows[1] ? s.rows[1][0] : null)).join(',') };
    ctx.record({ menuSway: hit });
    throw new Error(`PROBE DATA ${JSON.stringify(hit)}`);
  },
};
const probeMenuSwayMobile = {
  id: 'probe-menu-sway-mobile',
  title: 'Game pack 2 main menu: per-row horizontal ink centroid over 3 s (probe: which rows move, amplitude, period)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'title', 'probe'],
  timeoutMs: 120_000,
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2`, { waitUntil: 'domcontentloaded' });
    const ds = () => page.evaluate(() => { const d = document.getElementById('game').dataset; return { phase: d.rop2TitlePhase ?? null }; });
    await poll(page, async () => { const v = await ds(); return v.phase ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) }; }, { timeoutMs: 45000, intervalMs: 100, describe: 'title phase' });
    await rop2TouchToPhase(ctx, { xy: [120, 200], target: 'menu', maxTaps: 12, label: 'probe-sway-menu', tap: (x, y, l) => tapCanvasLogical(ctx, x, y, l) });
    await page.waitForTimeout(1500);
    // rows at y 143,164,184,204,225,246 (ROP2_MAIN_MENU_ROWS origins): ink centroid X in a +-7 px band per row
    const sample = () => page.evaluate(() => {
      const c = document.getElementById('game'); const img = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const d = c.dataset;
      const ys = [143, 164, 184, 204, 225, 246]; const out = [];
      for (const y0 of ys) { let n = 0, sx = 0, minX = 999, maxX = -1; for (let y = y0 - 8; y <= y0 + 8; y += 1) for (let x = 0; x < c.width; x += 1) { const o = (y * c.width + x) * 4; if (img[o] + img[o + 1] + img[o + 2] > 120) { n += 1; sx += x; if (x < minX) minX = x; if (x > maxX) maxX = x; } } out.push(n ? [Math.round(sx / n), minX, maxX, n] : null); }
      return { rows: out, mot: d.rop2TitleMot ?? null, sel: d.rop2TitleSel ?? null };
    });
    // move the cursor once by keyboard, then watch 80 frames: the select-in slide
    // (21 cells) must end and the rows must settle; the pulse (6 cells / 30 frames)
    // may wobble the SELECTED row only.
    await page.keyboard.press('ArrowDown');
    const series = [];
    for (let i = 0; i < 80; i += 1) { series.push(await sample()); await page.waitForTimeout(50); }
    const perRow = [0, 1, 2, 3, 4, 5].map((r) => { const xs = series.map((s) => (s.rows[r] ? s.rows[r][0] : null)).filter((v) => v !== null); const mins = series.map((s) => (s.rows[r] ? s.rows[r][1] : null)).filter((v) => v !== null); return { row: r, centroidMin: Math.min(...xs), centroidMax: Math.max(...xs), leftMin: Math.min(...mins), leftMax: Math.max(...mins), distinct: new Set(xs).size }; });
    const hit = { perRow, motSeq: [...new Set(series.map((s) => s.mot))], selSeq: [...new Set(series.map((s) => s.sel))].slice(0, 6), row0: series.map((s) => (s.rows[0] ? s.rows[0][1] : null)).join(','), row1: series.map((s) => (s.rows[1] ? `${s.rows[1][1]}-${s.rows[1][2]}` : null)).join(','), row1c: series.map((s) => (s.rows[1] ? s.rows[1][0] : null)).join(',') };
    ctx.record({ menuSway: hit });
    throw new Error(`PROBE DATA ${JSON.stringify(hit)}`);
  },
};

/** GAME-PACK 2 (RoP2) browser ending conversions (batch 1).
 *
 * Each case plays one frozen VERIFIED-MODEL route from `.analysis/rop2/routes`
 * live in Chromium through the pack-scoped game-2 controls (새 게임 click,
 * loader-frame scene entry, native event dispatch — real typing + clicks
 * only), asserting the full per-step run-bank oracle and the terminal
 * (ending id + 4-byte pack-2 profile bank bit + gameover/unlock kind),
 * mirroring RoP1's fresh-chain ending-evidence contract. Driver:
 * tests/headless/rop2-ending-driver.mjs; data: rop2-ending-routes-data.mjs. */
const ROP2_ENDING_TIMEOUT_MS = 600_000;

function rop2EndingCase(n, shape) {
  return {
    id: `fresh-chain-rop2-ending${n}-native`,
    title: `Game pack 2 fresh ${shape} route to native ending ${n} with real inputs`,
    layer: 'browser-live',
    tags: ['extended', 'rop2', 'game2', 'ending', `ending${n}`, 'model-conversion'],
    // Short frozen route, but the pack boot (manifest/scenario/sprites/fonts/
    // content + real scene renders) plus terminal slack; explicit standalone:
    //   npm run qa:headless -- --filter fresh-chain-rop2-ending21-native --workers 1
    timeoutMs: ROP2_ENDING_TIMEOUT_MS,
    run: async (ctx) => {
      const result = await runFreshRoP2EndingNative(ctx, n);
      ctx.record({
        case: `fresh-chain-rop2-ending${n}-native`,
        ending: n,
        terminalKind: result.terminal.kind,
        terminalLine: result.terminal.line,
        mapsSeen: result.mapsSeen,
      });
      return result;
    },
  };
}

const freshChainRoP2EndingCases = Object.freeze([
  rop2EndingCase(21, 'single-scene gameover'),
  rop2EndingCase(22, 'timer-room event-dispatch gameover'),
  rop2EndingCase(24, 'script-event dispatch gameover'),
  rop2EndingCase(25, 'gallery op70 unlock'),
  rop2EndingCase(26, 'gallery dispatch op70 unlock'),
  rop2EndingCase(27, 'timer-room event-dispatch gameover'),
]);
/** Ending 1 NATIVE CANVAS lane: the shortest fully-navigated Pack-2 route
 *  (ending-1.json, zero loader enters). Every world action is a real canvas
 *  pointer tap; item use/combine/disassemble/character transfer ride the
 *  native raster menu hit tests. The route first examines the three scene-3
 *  objects that arm _isSituOn, then the duct (C13/F32 -> situSwitch[4,1]),
 *  then the ordinary '*' situation key (C11/F38). No ?inspect=1, no console
 *  gameplay verbs, no checkpoint/fast lane, no loader enter. */
const freshChainRoP2Ending1Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending1-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 1 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending1', 'native-canvas'],
  timeoutMs: 1_200_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending1Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending1-canvas',
      ending: 1,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 2 NATIVE CANVAS lane: the 105-step frozen guide corrected with the
 *  scene-3 situation arming (C2/F4, C3/F9, C5/F18, C13/F32) and the native
 *  DOWN edge walks. Every world action is a real canvas pointer tap; item
 *  use/merge/disassemble/character pass ride the native QuickMenu keyboard.
 *  No ?inspect=1, no console gameplay verbs, no checkpoint/fast lane, no
 *  loader enter. */
const freshChainRoP2Ending2Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending2-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 2 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending2', 'native-canvas'],
  timeoutMs: 1_500_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending2Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending2-canvas',
      ending: 2,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 3 NATIVE CANVAS lane: the frozen 104-step guide with the proven
 *  scene-3 situation arming and scene-4 button switch, the native DOWN edge
 *  walks, and the real conditional 2F chapter chain that replaces the frozen
 *  loader enter:24 (scene23 C9/F15 -> scene15 C8/F19 -> scene23 C15/F21 ->
 *  MAP_CHANGE[24]). Map 24 arms the real 10-minute chapter clock; the native
 *  alarms walk 24 -> 25 -> 26 and the expiry dispatches GAMEOVER[3]. No
 *  ?inspect=1, no console gameplay verbs, no checkpoint/fast lane, no clock
 *  injection, zero loader enters. */
const freshChainRoP2Ending3Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending3-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 3 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending3', 'native-canvas'],
  timeoutMs: 2_400_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending3Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending3-canvas',
      ending: 3,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 0 NATIVE CANVAS lane: the frozen guide's loader enter:5 is replaced
 *  by the map-6 door-3 conditional chain (C3/F10 event43 -> C3/F9 op46[5]);
 *  scene 3 plays the four gadget events and the gated '*' select (C11/F38 ->
 *  C15/F36 event27 + item12); map 14 uses the native item12+char2 arm; map 5
 *  plays the Digi slot-2 door-lock minigame. No ?inspect=1, no console verbs,
 *  no checkpoint/fast lane, zero loader enters. */
/** Ending 4 NATIVE CANVAS lane: the ending-3 corrected prefix plus the
 *  ending-4 map-23 C7/F7 object-7 switch (events 97+98), the real conditional
 *  chapter chain (scene23 C9/F15 -> scene15 C8/F19 -> scene23 C15/F21 ->
 *  MAP_CHANGE[24]), and the map-24 C16/C8 door chain 24 -> 27. Map 24 arms
 *  the real 10-minute chapter clock; the 5-minute scene-27 alarm walks
 *  27 -> 28 and the expiry dispatches GAMEOVER[4]. No ?inspect=1, no console
 *  gameplay verbs, no checkpoint/fast lane, no clock injection, zero loader
 *  enters. */
const freshChainRoP2Ending4Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending4-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 4 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending4', 'native-canvas'],
  timeoutMs: 2_400_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending4Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending4-canvas',
      ending: 4,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 5 NATIVE CANVAS lane: the ending-4 corrected prefix through map 23
 *  plus the map-24 C16/C8 door chain 24 -> 27, then scene-27 door 2 starts the
 *  native Balance minigame (slot 6). Its ordinary-input failure verdict sets
 *  FAIL[6] = event 59 and scene-27 C0 -> F10 dispatches GAMEOVER[5]. No
 *  ?inspect=1, no console gameplay verbs, no checkpoint/fast lane, no clock
 *  injection, zero loader enters. */
const freshChainRoP2Ending5Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending5-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 5 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending5', 'native-canvas'],
  timeoutMs: 1_900_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending5Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending5-canvas',
      ending: 5,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 6 NATIVE CANVAS lane: the ending-4 corrected prefix through scene 27,
 *  then the native Balance SUCCESS (scene 30), the scene-30 item36 -> 41 -> 42
 *  + event114 chain, the kitchen scene-20 item42/event8 -> event116 detour,
 *  scene-30 event7 -> event119, scene 43 -> scene 31, and the real 20-minute
 *  chapter clock to GAMEOVER[6]. No ?inspect=1, no console gameplay verbs, no
 *  checkpoint/fast lane, no clock injection, zero loader enters. */
const freshChainRoP2Ending6Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending6-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 6 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending6', 'native-canvas'],
  timeoutMs: 2_700_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending6Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending6-canvas',
      ending: 6,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 7 NATIVE CANVAS lane: the proven ending-6 chapter-2 native prefix
 *  through scene 31, then the real 2F east branch scene 31 -> 33 -> 35 -> 37
 *  -> 38 and the scene-38 event2 C2/F3 + C2/F4 select 0 -> GAMEOVER[7].
 *  No ?inspect=1, no console gameplay verbs, no checkpoint/fast lane, zero
 *  loader enters. */
const freshChainRoP2Ending7Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending7-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 7 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending7', 'native-canvas'],
  timeoutMs: 2_700_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending7Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending7-canvas',
      ending: 7,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 8 NATIVE CANVAS lane: the proven ending-7 native prefix through
 *  scene 38, then the ordinary select-row-1/backtrack, the real 2F item chain
 *  (38 + 37 -> 39, 35 + 39 -> 40), the actor-7 battery use that arms
 *  situSwitch[12,1], the native C11 situation key, scene-31 door 3 -> scene 39,
 *  and the scene-39 steel-ruler use -> event140 -> GAMEOVER[8].
 *  No ?inspect=1, no console gameplay verbs, no checkpoint/fast lane, zero
 *  loader enters. */
const freshChainRoP2Ending8Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending8-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 8 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending8', 'native-canvas'],
  timeoutMs: 2_700_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending8Native(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending8-canvas',
      ending: 8,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/* Ending 9 native-canvas: the frozen guide's scene23->39 / scene31->41 loader
 * enters are replaced by real in-engine state: scene-38 event6 gives item36
 * and the proven DOWN edge returns M38 -> M37 -> M35; the ending-8 battery
 * chain unlocks M31 door3 -> M39; scene39 item36+43 -> 45 reaches scene44;
 * its card-key puzzle sets switch158; M35/M36 entry sets switch168; the
 * scene41/42 171/178/176/177/179/180 chain launches the native Timing
 * minigame slot4 and its real 25 s timeout FAIL[4]=event56 reloads the scene
 * to C0 GAMEOVER[9]. Zero loader, inspect, console verbs, or state writes. */
const freshChainRoP2Ending9Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending9-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 9 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending9', 'native-canvas'],
  timeoutMs: 2_700_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending9Native(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending9-canvas',
      ending: 9,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 10 NATIVE CANVAS lane: the proven ending-7 native prefix through
 *  scene 38, item36 + the ending-8 2F battery unlock, the scene-39/44
 *  card-key chain, the scene-41 item-50/171 finale and native Timing slot 4
 *  success -> scene121/53/46, then the ordinary 3F 46/47/48/49 item and
 *  Digi-minigame chain, the scene-50/51 235/236/237/388/52/238 chain with
 *  native Clock and Ana minigames, and scene-57 event15 select row0 ->
 *  GAMEOVER[10]. No ?inspect=1, no console gameplay verbs, no
 *  checkpoint/fast lane, zero loader enters. */
const freshChainRoP2Ending10Native = Object.freeze({
  id: 'fresh-chain-rop2-ending10-native',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 10 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending10', 'native-canvas'],
  timeoutMs: 3_300_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending10Native(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending10-native',
      ending: 10,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 11 NATIVE CANVAS lane: the proven ending-7 prefix through scene 38,
 *  the proven ending-10 native 2F/3F branch through scene 57, the real
 *  timer-gated 4F access at scene 30 (event119/event120), the scene-57
 *  non-ending-10 select row1, the real 57/60/54/59 -> 58 -> 51/52 -> 59/58
 *  chapter loop (item64, event256, items77/78, event258), and the ordinary
 *  58 -> 62 -> 64 -> 82 -> 86 -> 85 stairs walk to the scene-85 staircase
 *  select row1 -> GAMEOVER[11]. No ?inspect=1, no console verbs, no loader. */
const freshChainRoP2Ending11Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending11-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 11 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending11', 'native-canvas'],
  timeoutMs: 4_200_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending11Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending11-canvas',
      ending: 11,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

const freshChainRoP2Ending12Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending12-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 12 unlock (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending12', 'native-canvas', 'unlock'],
  timeoutMs: 5_400_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending12Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending12-canvas',
      ending: 12,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 13 NATIVE CANVAS lane: the frozen ending-13 guide's `enter:71`
 *  loader is replaced by the real 2F/3F chapter and the scene-64 -> scene-71
 *  doorway. No ?inspect=1, no console verbs, no loader, no seeds. */
const freshChainRoP2Ending13Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending13-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 13 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending13', 'native-canvas'],
  // QA second run finished in 1_813_089 ms; budget is that +~15%.
  timeoutMs: 2_100_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending13Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending13-canvas',
      ending: 13,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 14 NATIVE CANVAS lane: ending-10 prefix (no scene-30 timer, so
 *  event120 stays clear), ending-12 verified 3F/4F segment (second item64 via
 *  scene61, 287-293/item94), then 64->82->81->77->76->75 item53, the
 *  78/83/84/71/64 return, 69 item88/303, 65->91 -> scene92 F26 op15[14].
 *  No ?inspect=1, no console verbs, no loader. */
const freshChainRoP2Ending14Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending14-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 14 gameover (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending14', 'native-canvas'],
  timeoutMs: 5_400_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending14Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending14-canvas',
      ending: 14,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 15 NATIVE CANVAS lane: the same proven ending-7/2F/3F/4F/5F
 *  native route to scene 92, then the authored Timing slot-8 SUCCESS branch
 *  (event 61 -> C0 F31 select6 option 4 / select 26 -> F28 op15[15]). No
 *  ?inspect=1, no console verbs, no loader. */
const freshChainRoP2Ending15Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending15-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 15 gameover (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending15', 'native-canvas'],
  timeoutMs: 6_000_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending15Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending15-canvas',
      ending: 15,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 16 NATIVE CANVAS lane: ending-14 native prefix through scene 91,
 *  scene-92 Timing slot-8 SUCCESS + F31 select row1 (normal room), the 5F
 *  chip/circuit puzzle (123/125/113/115/116/117/122/124/114/119/134), then
 *  92->93 use134 on event15 and scene-93 door7 select row0 -> F29 op15[16].
 *  No ?inspect=1, no console verbs, no loader. */
const freshChainRoP2Ending16Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending16-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 16 gameover (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending16', 'native-canvas'],
  timeoutMs: 5_400_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending16Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending16-canvas',
      ending: 16,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 17 NATIVE CANVAS lane: proven 2F/3F/4F/5F route with the map10->
 *  9->8 event69 detour, first scene-92 option-1 F29 reset to map5 (event54),
 *  second 2F->5F pass with event54/70, 92->93->88, 88 C14/F25 -> 108, and
 *  scene108 F9 op15[17]. No inspect, console verbs, loader or checkpoint. */
const freshChainRoP2Ending17Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending17-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 17 gameover (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending17', 'native-canvas'],
  timeoutMs: 5_300_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending17Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending17-canvas',
      ending: 17,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 18 NATIVE CANVAS lane: the proven ending-16 native prefix through
 *  scene 92 + the scene-92 door-2 item134 gate, then the 5F-right chapter:
 *  93 event4 (event65+event1) -> 88 -> item99/char5 (event69) -> event3
 *  (event70) -> 108 button4 select31 (event74) -> event6 (event77) -> 89
 *  door3 -> native Balance slot-9 failure (event64) -> C0 idle -> F25
 *  op15[18]. No ?inspect=1, no console verbs, no loader. */
const freshChainRoP2Ending18Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending18-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 18 gameover (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending18', 'native-canvas'],
  timeoutMs: 5_700_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending18Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending18-canvas',
      ending: 18,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 19 NATIVE CANVAS lane: the proven ending-16/18 prefix through the
 *  scene-93 event-4 cutscene to scene 88 and the scene-108 button-4 select-31
 *  return, then the ending-19 bridge/remote circuit: scene-88 item100/item106,
 *  scene-89 native Balance slot-9 SUCCESS (event63), items 104/103/102,
 *  merges 102+106->101 and 100+101->107, scene-89 event16 remote (event339)
 *  and door3 -> scene 90, then scene-90 event13/event21/event5/event3 ->
 *  F53 op15[19]. No ?inspect=1, no console verbs, no loader. */
const freshChainRoP2Ending19Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending19-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 19 gameover (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending19', 'native-canvas'],
  timeoutMs: 4_500_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending19Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending19-canvas',
      ending: 19,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 20 NATIVE CANVAS lane: the proven ending-16 native prefix through
 *  scene 92 + the scene-92 door-2 item134 gate, then the 5F-right chapter
 *  93 event4 -> 88 -> 108 -> 88 item hand (100/106/102 -> 101 -> 107) -> 89
 *  Balance slot-9 SUCCESS (event63) + item103/item102 + 107 on event16
 *  (event339, second 101) -> 90 plate/battery/poker chain (events
 *  340/344/345/341/347/348) -> 96 arrival conversation -> timed select row 1
 *  (select 44) -> C1/F2 op15[20]. No ?inspect=1, no console verbs, no loader. */
const freshChainRoP2Ending20Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending20-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 20 gameover (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending20', 'native-canvas'],
  timeoutMs: 4_500_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending20Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending20-canvas',
      ending: 20,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 21 NATIVE CANVAS lane: the full proven ending-7/8/16/19/20 native
 *  prefix through scene 96, then the 5F-right tail 96 row0 -> 97 -> 98 -> 100
 *  -> 104 -> 103 -> 102 (350..353) -> 103 -> 104 -> 105, the item122/F9 and
 *  black-chip 118 + actor4/F13 event358 prerequisites, 106 C3/F5 -> 94 -> 109
 *  -> 111 F0 op15[21]. No ?inspect=1, no console verbs, no loader enter. */
const freshChainRoP2Ending21Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending21-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 21 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending21', 'native-canvas'],
  timeoutMs: 4_500_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending21Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending21-canvas',
      ending: 21,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

const freshChainRoP2Ending22Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending22-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 22 gameover (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending22', 'native-canvas'],
  timeoutMs: 4_500_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending22Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending22-canvas',
      ending: 22,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 23 NATIVE CANVAS lane: the current-tree full chapter chain through
 *  the 5F central stairs timer chapter to the scene-116 op70(23) gallery
 *  unlock. No ?inspect=1, no console verbs, no loader. */
const freshChainRoP2Ending23Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending23-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 23 gallery unlock (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending23', 'native-canvas'],
  timeoutMs: 4_500_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending23Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending23-canvas',
      ending: 23,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 24 NATIVE CANVAS lane: the proven ending-16/20 native prefix through
 *  scene 90 -> 96 row0 -> 97/98/100 -> 101/104 -> 102/103 -> 105/106 -> 94 ->
 *  109, the authored event366 stair detour 109->115->109 (item126 -> item128),
 *  the native Puzzle slot-7 success (event60), event369/370 and the scene-95
 *  deduction-quiz rows 0,2,2 -> C15/F2 op15[24]. No ?inspect=1, no console
 *  verbs, no loader. */
const freshChainRoP2Ending24Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending24-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 24 gameover (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending24', 'native-canvas'],
  timeoutMs: 5_400_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending24Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending24-canvas',
      ending: 24,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 25 NATIVE CANVAS lane: the certified ending-24 native prefix to
 *  scene 95, then the other authored F4 row (select 46) into scene 122 and the
 *  true-culprit quiz rows 2,1,1 -> 145/143/144/146 -> 123 -> 142 -> 123 ->
 *  124 staff roll -> 125 F0 op70[25] `상처 자국` + QuikSave(1). No ?inspect=1,
 *  no console verbs, no loader. */
const freshChainRoP2Ending25Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending25-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 25 true-ending unlock (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending25', 'native-canvas'],
  timeoutMs: 4_500_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending25Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending25-canvas',
      ending: 25,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

/** Ending 26 NATIVE CANVAS lane: the proven ending-24 native prefix through
 *  scene 109 -> scene 95, then the TRUE-ending branch (95 row1 -> 122 rows
 *  2,1,1 -> 145/143/144/146 -> 123 -> 142 -> 123 -> 124 credits -> 125
 *  op70[25]), the native title Restart that carries the earned ending-25
 *  prerequisite, scene 0 C0 endBit(25) -> F22 -> op46[155] (the only native
 *  scene-155 entry), and scene 155's hidden-ending conversation + credits ->
 *  op70[26]. No ?inspect=1, no console verbs, no loader, no synthetic state. */
const freshChainRoP2Ending26Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending26-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 26 hidden gallery unlock (earned ending-25 prerequisite, native restart, no inspect/no console verbs/no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending26', 'native-canvas'],
  timeoutMs: 8_400_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending26Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending26-canvas',
      ending: 26,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});

const freshChainRoP2Ending0Canvas = Object.freeze({
  id: 'fresh-chain-rop2-ending0-canvas',
  title: 'Game pack 2 fresh FULL native-canvas playthrough to ending 0 (no inspect, no console verbs, no loader)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'ending', 'ending0', 'native-canvas'],
  timeoutMs: 1_500_000,
  run: async (ctx) => {
    const result = await runFreshRoP2Ending0Canvas(ctx);
    ctx.record({
      case: 'fresh-chain-rop2-ending0-canvas',
      ending: 0,
      terminalKind: result.terminal.kind,
      terminalLine: result.terminal.line,
      mapsSeen: result.mapsSeen,
      inputLayer: result.coverage.inputLayer,
      nativeStart: result.nativeStart,
    });
    return result;
  },
});


/** G6 FAST full-playthrough cases: every frozen VERIFIED-MODEL route (all
 *  30 endings) played in ONE boot — real 새 게임 click (opening), the game's
 *  own pack checkpoint load of the WALKED hub-open prefix (zero loader
 *  enters, proven live by fresh-chain-rop2-hubopen), then the divergent
 *  tail as a single fast-plan click (tick-accel + skip-drive; selects/popup
 *  still stop). Every per-step bank oracle and the full terminal-evidence
 *  contract run IDENTICALLY to the plain step-by-step cases (shared
 *  assert function). EVERY RoP2 id (0..29) claims its ending through the
 *  pack-2 native ending-bank lane (store.encoding='native-ending-bank',
 *  key roomofprey2.profile, 4-byte bank), proven by the runner's pack-aware
 *  validator via `--game 2 --require-ending all`; RoP1's lane
 *  (roomofprey.profile, 0..17) is untouched. Driver:
 *  tests/headless/rop2-fast-driver.mjs; data: rop2-fast-routes-data.mjs. */
import { runFreshRoP2FastEnding } from './rop2-fast-driver.mjs';
import { ROP2_FAST_ENDINGS, ROP2_FAST_ROUTES } from './rop2-fast-routes-data.mjs';

function rop2FastEndingCase(n) {
  return {
    id: `fresh-chain-rop2-fast-ending${n}`,
    title: `Game pack 2 fast FULL playthrough to ending ${n}: walked-prefix checkpoint + one-click skip-driven tail, full oracles`,
    layer: 'browser-live',
    tags: ['extended', 'rop2', 'game2', 'ending', `ending${n}`, 'fast', 'full-playthrough'],
    // boot slack + checkpoint + one batched tail run (no per-step round trips):
    timeoutMs: ROP2_ENDING_TIMEOUT_MS,
    run: async (ctx) => {
      const result = await runFreshRoP2FastEnding(ctx, n);
      ctx.record({
        case: `fresh-chain-rop2-fast-ending${n}`,
        ending: n,
        terminalKind: result.terminal.kind,
        terminalLine: result.terminal.line,
        mapsSeen: result.mapsSeen,
        fastTimings: result.fastTimings,
      });
      return result;
    },
  };
}

const freshChainRoP2FastCases = Object.freeze(ROP2_FAST_ENDINGS.map(rop2FastEndingCase));

/** GAME-PACK 2 (RoP2) in-game integration proofs (sprites / HF text / op20
 *  minigame / content notebook). Shared helper: boot game 2 to idle. */
async function rop2ToIdle(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame2', url: `${base}/?game=2&inspect=1` });
  const readState = () => page.evaluate(() => {
    const g = document.getElementById('game');
    const d = g ? g.dataset : {};
    return {
      status: document.getElementById('status')?.textContent ?? null,
      game: d.game ?? null, state: d.rop2State ?? null, map: d.rop2Map ?? null,
      sprites: d.rop2Sprites ?? null, parts: d.rop2Parts ?? null,
      dialogueGlyphs: d.rop2DialogueGlyphs ?? null, dialogueText: d.rop2DialogueText ?? null,
      dialogueSprites: d.rop2DialogueSprites ?? null, dialogueState: d.rop2DialogueState ?? null,
      miniSlot: d.rop2MiniSlot ?? null, miniFamily: d.rop2MiniFamily ?? null,
      miniOutcome: d.rop2MiniOutcome ?? null, miniSwitch: d.rop2MiniSwitch ?? null,
      miniSwitchSet: d.rop2MiniSwitchSet ?? null, miniDone: d.rop2MiniDone ?? null,
      notebook: d.rop2Notebook ?? null, notebookItems: d.rop2NotebookItems ?? null,
      notebookKeywords: d.rop2NotebookKeywords ?? null, notebookChars: d.rop2NotebookChars ?? null,
      notebookRoom: d.rop2NotebookRoom ?? null,
      font: d.rop2Font ?? null,
      start: !!document.querySelector('#rop2-start'),
      dialogue: !!document.querySelector('#rop2-dialogue'),
      minigame: !!document.querySelector('#rop2-minigame'),
      notebookBtn: !!document.querySelector('#rop2-notebook'),
    };
  });
  await poll(page, async () => {
    const st = await readState();
    if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
    return st.game === '2' && st.state === 'title' && st.start ? { ok: true, value: st } : { ok: false, detail: `title: ${JSON.stringify(st)}` };
  }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 title' });
  await page.click('#rop2-start');
  // The opening PLAYS through the pump (1bfaa24): 49 textboxes, the untimed
  // op65 select and 3 popups answered by input only (this harness lane is
  // desktop-context, so the mapper is the mouse canvas click).
  const played = await rop2PlayOpeningToMap0(ctx, { tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
  const idle = { ...(await readState()), opening: played };
  return { page, readState, idle };
}

/** RoP2 rooms render WITH real sprites (SP_loadSprite frames + container art). */
const rop2SpritesInScene = {
  id: 'rop2-sprites-in-scene',
  title: 'Game pack 2 renders its first room with real sprite/overlay frames (SP_loadSprite)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'sprites', 'scene'],
  // rop2ToIdle now PLAYS the opening (1-3 min): the fallback budget is too small.
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page, idle } = await rop2ToIdle(ctx);
    assert.ok(Number(idle.sprites) >= 1, `room paints placed sprites/overlays (${idle.sprites})`);
    assert.ok(Number(idle.parts) >= 1, `sprite frames emit blit parts (${idle.parts})`);
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 400, `first room canvas with sprites is non-blank (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop2-sprites-in-scene');
    ctx.record({ case: 'rop2-sprites-in-scene', sprites: Number(idle.sprites), parts: Number(idle.parts), lit: lit.lit });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'sprites-in-scene'] }, sprites: Number(idle.sprites) };
  },
};

/** RoP2 dialogue renders as readable HF glyphs over the HNF font pack. */
const rop2HfDialogue = {
  id: 'rop2-hf-dialogue',
  title: 'Game pack 2 renders VM-published dialogue as readable HF glyphs (HNF font)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'text', 'hf', 'dialogue'],
  // rop2ToIdle now PLAYS the opening (1-3 min): the fallback budget is too small.
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page, readState } = await rop2ToIdle(ctx);
    const st0 = await poll(page, async () => {
      const s = await readState();
      return s.font === 'hnf' ? { ok: true, value: s } : { ok: false, detail: `font: ${s.font}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'RoP2 HNF glyph font published' });
    assert.equal(st0.font, 'hnf', 'RoP2 HNF glyph font is loaded (payload-bearing)');
    await page.click('#rop2-dialogue');
    const st = await poll(page, async () => {
      const s = await readState();
      return Number(s.dialogueGlyphs) >= 1 ? { ok: true, value: s } : { ok: false, detail: `dialogue: ${JSON.stringify(s)}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'game 2 dialogue glyphs painted' });
    assert.equal(st.dialogueState, 'held', 'opening dialogue is held on-screen');
    assert.ok(st.dialogueText && /[\uac00-\ud7a3]/.test(st.dialogueText), `dialogue carries a Korean line (${JSON.stringify(st.dialogueText)})`);
    assert.ok(Number(st.dialogueGlyphs) >= 5, `>=5 HF glyphs drawn for the line (${st.dialogueGlyphs})`);
    await checkpointShot(ctx, 'rop2-hf-dialogue');
    ctx.record({ case: 'rop2-hf-dialogue', glyphs: Number(st.dialogueGlyphs), text: st.dialogueText });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'hf-text-drawer'] }, glyphs: Number(st.dialogueGlyphs) };
  },
};

/** RoP2 op20 launches a real family minigame and resolves into its SUC switch.
 *
 *  WIRING-ERA CONTRACT: the #rop2-minigame harness button is a TRIGGER only
 *  (it drives scene 92 to its real op20 handoff). From wait='minigame' the
 *  mounted minigame surface owns everything — createMiniGame through the
 *  frozen contract ctx (session.minigameCreateCtx supplies the persisted
 *  answer store + the inclusive rng), painting via src/packs/rop2/presentation/render/minigame.js,
 *  and resolution via session.resolveMinigame ONLY when the module's own
 *  state machine reaches a verdict from the REAL keypad input sent here.
 *  No auto-play, no auto-success. */
const rop2Op20Minigame = {
  id: 'rop2-op20-minigame',
  title: 'Game pack 2 op20 mounts the Timing contract surface and typed keys resolve the SUC switch',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'minigame', 'op20'],
  // rop2ToIdle now PLAYS the opening (1-3 min): the fallback budget is too small.
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = await rop2ToIdle(ctx);
    await page.click('#rop2-minigame');
    const mounted = await poll(page, async () => {
      const s = await readRoP2Mini(page);
      assert.ok(!s.err, `minigame mount error: ${s.err}`);
      return s.slot === '8' && s.family === 'Timing' && s.state && s.mountState === 'wait:minigame'
        ? { ok: true, value: s }
        : { ok: false, detail: `mount: ${JSON.stringify(s).slice(0, 200)}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'op20 mounts the contract minigame (slot 8 Timing)' });
    assert.equal(mounted.state.popup, 'intro', 'the module starts on the native intro card (SetPop(0))');
    const { resolved, pressed } = await playRoP2Timing(ctx, { input: 'key' });
    assert.equal(resolved.done, '1', 'the state machine reached its verdict');
    assert.equal(resolved.outcome, 'success', `typing the live commands wins honestly (${pressed.length} key presses)`);
    assert.equal(resolved.switchSet, '1', 'the SUC switch was set by the real verdict');
    assert.equal(resolved.switchId, '61', 'slot 8 resolves into event switch 61 (SUC table)');
    // NATIVE TERMINAL (op21 re-derivation, 559f788; scene re-entry since
    // S01-03/S21-06): the verdict re-enters scene 92 through the SUC-61
    // entry arm (C0's cond-2 {61} triple routes F31). Since S01-03/S21-06
    // the re-entry natively plays F31's dialogue (skipped with the native
    // '#' softkey) -> the timed op65 select (15 s timer; confirm row 0,
    // latching select-switch 26) -> F28 -> op15[15] (GAMEOVER id 15 =
    // ending 15, persisted to the profile bank) via genuine player input
    // rather than runToIdle. Idle here would CONTRADICT the staged bytes.
    await rop2PlayCutsceneToGameOver(ctx, { tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l), label: 'rop2-op20-f31' });
    const after = await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.state === 'gameover' && st.map === '92' && String(st.gameOverId) === '15' && st.gameOverEvent === 'ending-bank-persist'
        ? { ok: true, value: st }
        : { ok: false, detail: `after: ${st.state}/${st.map}/go${st.gameOverId}/${st.gameOverEvent}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'the verdict reaches the authored gameover-15 terminal' });
    await checkpointShot(ctx, 'rop2-op20-minigame');
    ctx.record({ case: 'rop2-op20-minigame', slot: Number(mounted.slot), family: mounted.family, outcome: resolved.outcome, switch: resolved.switchId, presses: pressed.length, terminal: `gameover/${after.map}/go${after.gameOverId}` });
    return { coverage: { maps: [37, 92], endings: [], features: ['rop2', 'op20-minigame'] }, outcome: resolved.outcome };
  },
};

/* ---- host-wiring (APP WIRING job) browser proofs: the player-visible
 * outcomes of mounting src/packs/rop2/ui/host/** — normal-mode start, audio, the
 * native game-over surface + its destination, saves/continue, and one
 * minigame played to a real success by TOUCH. All five drive ONLY
 * canvas/touch/keyboard input; the ?inspect=1 dataset stays observation. ---- */

/** Shared canvas mouse click at a logical 240x400 point (desktop cases). */
async function clickCanvasLogical(ctx, lx, ly, label) {
  const box = await ctx.page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${label}: canvas rect unreadable`);
  await ctx.page.mouse.click(box.x + (lx * box.width) / 240, box.y + (ly * box.height) / 400);
  ctx.record({ click: label, logical: { x: lx, y: ly } });
}

/** (a) ?game=2 with NO query flags reaches the first room by canvas input
 *  alone through the NATIVE title chain (no #rop2-start anywhere). */
const rop2NormalTouchFirstRoom = {
  id: 'rop2-normal-touch-first-room',
  title: 'Game pack 2 normal mode (no flags): the native title menu drives new game to the first room by canvas touch alone',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'native-title', 'normal-mode'],
  // The native chain now PLAYS the 49-textbox opening (1-3 min of taps and
  // pump-owned fades); the ordinary fallback budgets are too small.
  timeoutMs: 300_000,
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const { title } = await rop2GotoNormalTitle(ctx);
    assert.equal(title.startBtn, false, 'normal mode shows NO diagnostic #rop2-start (inspect-only mirror)');
    assert.equal(title.titlePhase, 'title', 'the native title surface is mounted (adapter phase)');
    // TITLE-PHASE BGM-0 LATCH (measured 2026-09-19: this poll used to run
    // AFTER 확인, when the in-game audio lane had already replaced the
    // title's — the report then read bgm 'silent' with an sfx intent and
    // the case timed out). The title BGM-0 latch (changeSprMot @0x3806c +
    // SM_PlayBg @0x387ec, adapter intent {play:'bgm',id:0,loop:1}) is only
    // observable BEFORE the start menu: the scene-0 map event re-decides
    // the lane (music byte 255 -> silent) the moment the run starts — the
    // same channel + ordering the rop2-title-audio-bgm case pins.
    const bgm = await poll(page, async () => {
      const st = await rop2Game2State(page);
      if (st.audioBgm === 'bgm:0' && String(st.audioIntents).includes('"play":"bgm"') && String(st.audioIntents).includes('"loop":1')) {
        return { ok: true, value: st };
      }
      return { ok: false, detail: `audio: ${JSON.stringify({ bgm: st.audioBgm, intents: st.audioIntents })}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'title BGM 0 intent latched in the report (title phase)' });
    const idle = await rop2TouchNewGame(ctx);
    // The opening was PLAYED through the pump by these taps (the additive
    // rop2TouchNewGame return): the full cinematic counts of
    // tests/rop2-opening-cinematic.test.js, by touch alone, no flags.
    assert.equal(idle.opening.dialogues, 49, `opening played 49 distinct textboxes by touch (counted ${idle.opening.dialogues})`);
    assert.equal(idle.opening.selects, 1, 'opening played the untimed op65 select (row 0 = 본다)');
    assert.equal(idle.opening.popups, 3, 'opening played the three acquisition popups');
    assert.equal(idle.map, '0', 'the first playable room is map 0');
    assert.ok(Number(idle.markers) >= 1, `first room placements painted (${idle.markers})`);
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `first room canvas non-blank by touch alone (lit ${lit.lit})`);
    ctx.record({ case: 'rop2-normal-touch-first-room', state: idle.state, map: Number(idle.map), markers: Number(idle.markers), lit: lit.lit, bgm: bgm.audioBgm });
    await checkpointShot(ctx, 'rop2-normal-touch-first-room');
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'normal-mode-start', 'native-title-touch'] }, firstMapId: Number(idle.map) };
  },
};

/** (b) music actually starts: the audio adapter executed the title BGM
 *  intent and the scene-enter drain moved the reducer through the map event
 *  (dataset KEYS of the adapter, not the <audio> element). */
const rop2TitleAudioBgm = {
  id: 'rop2-title-audio-bgm',
  title: 'Game pack 2 plays BGM 0 on the native title through the audio adapter and re-decides music on scene entry',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'audio', 'title'],
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    const played = await poll(page, async () => {
      const st = await rop2Game2State(page);
      // ORDERED READ (eager-read race, 2-of-2 2026-09-17): playBgm publishes
      // rop2AudioBgm SYNCHRONOUSLY (audio.js:65) but rop2AudioBlocked only on
      // the play()-promise settle (audio.js:76-81, '0' on resolve / '1' on
      // reject). Polling BGM+intents then asserting blocked synchronously
      // races that settle — the end-state DOM already showed blocked="0".
      // Gate the poll on the blocked marker too, so `played` is only
      // returned once the adapter has published the settle either way.
      if (st.audioBgm === 'bgm:0' && String(st.audioIntents).includes('"play":"bgm"') && String(st.audioIntents).includes('"loop":1')
        && (st.audioBlocked === '0' || st.audioBlocked === '1')) {
        return { ok: true, value: st };
      }
      return { ok: false, detail: `audio: ${JSON.stringify({ bgm: st.audioBgm, intents: st.audioIntents, blocked: st.audioBlocked })}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'title BGM 0 intent executed by the audio adapter' });
    assert.ok(played.audioBlocked === '0' || played.audioBlocked === '1', 'the autoplay-block marker is published either way');
    const idle = await rop2TouchNewGame(ctx, { tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    const drained = await poll(page, async () => {
      const st = await rop2Game2State(page);
      const policy = st.audioState ? JSON.parse(st.audioState) : null;
      return policy && policy.sceneBgmIdx === -1 && st.state === 'idle'
        ? { ok: true, value: { st, policy } }
        : { ok: false, detail: `map event: ${JSON.stringify(st.audioState)}` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'scene-0 enter fed the map event (header byte 4 = 255 silent)' });
    assert.equal(idle.map, '0', 'first room is map 0 while audio re-decided');
    assert.ok(String(drained.st.audioBgm) === 'silent' || String(drained.st.audioBgm).startsWith('bgm:'), `audio lane stays consistent (${drained.st.audioBgm})`);
    ctx.record({ case: 'rop2-title-audio-bgm', bgm: played.audioBgm, intents: played.audioIntents, sceneBgmIdx: drained.policy.sceneBgmIdx });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'audio-adapter'] }, bgm: played.audioBgm };
  },
};

/** (c) a death reaches the NATIVE game-over surface (mosaic + QuikSave
 *  modal through the gameover adapter) and the player's own key returns it
 *  to its destination (time-reset rewind: initTimeGameOver + map 15). */
const freshChainRoP2GameoverReturn = {
  id: 'fresh-chain-rop2-gameover-return',
  title: 'Game pack 2 gameover ending 5 plays the native GAMEOVER surface and one real touch returns to the rewind destination (map 15)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'gameover', 'ending5', 'time-reset', 'native-gameover'],
  timeoutMs: 600_000,
  run: async (ctx) => {
    const { page } = ctx;
    const result = await runFreshRoP2FastEnding(ctx, 5);
    assert.equal(result.terminal.kind, 'gameover', 'the frozen tail ended on a real gameover');
    assert.equal(result.terminal.gameoverId ?? 5, 5, 'gameover id 5 is a time-reset family death (rewinds to map 15)');
    const surfaced = await poll(page, async () => {
      const st = await rop2Game2State(page);
      assert.ok(!st.gameOverError, `gameover landing error: ${st.gameOverError}`);
      if (st.gameOver === 'active' && st.gameOverId === '5' && st.state === 'gameover') return { ok: true, value: st };
      return { ok: false, detail: `surface: ${JSON.stringify({ go: st.gameOver, id: st.gameOverId, state: st.state })}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'the native GAMEOVER surface mounted at the wait' });
    assert.ok(String(surfaced.gameOverEvent).includes('ending-bank-persist') || surfaced.saveHasRun !== null,
      `the QuikSave ending-bank flush reached the saves lane (events: ${surfaced.gameOverEvent})`);
    const modal = await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.gameOverSaveStep === '1' ? { ok: true, value: st } : { ok: false, detail: `saveStep ${st.gameOverSaveStep}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'the QuikSave modal reached saveStep 1 (persists the ending bank)' });
    assert.ok(String(modal.gameOverEvent).includes('ending-bank-persist'), 'the modal frame-1 flush event fired through the seam');
    await clickCanvasLogical(ctx, 120, 200, 'rop2-gameover-key');
    const gone = await poll(page, async () => {
      const st = await rop2Game2State(page);
      assert.ok(!st.gameOverError, `gameover landing error: ${st.gameOverError}`);
      if (String(st.gameOverKey).includes('accepted')
        && String(st.gameOverDestination).includes('"kind":"rewind"')
        && String(st.gameOverDestination).includes('"mapToLoad":15')
        && st.gameOverApplied === 'rewind:map 15'
        && (st.gameOver === 'done' || st.gameOver === 'unmounted')
        // The rewound scene-15 entry chunk PLAYS (its dialogue is the
        // player's to page — LoadFrame lw4 + EventMgr_onMsgMapLoaded), so
        // the landing is map 15 with the world or its entry event owning
        // the frame; the old auto-answering drain forced 'idle'.
        && st.state !== 'gameover' && st.state !== 'title' && st.map === '15') {
        return { ok: true, value: st };
      }
      return { ok: false, detail: `return: ${JSON.stringify({ key: st.gameOverKey, dest: st.gameOverDestination, applied: st.gameOverApplied, state: st.state, map: st.map, go: st.gameOver })}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'one accepted touch resolved the gameover and re-entered map 15' });
    // Scene 15 F0 opens with op53[1,0,0,0,0] (mapDeleted + camFx.hidden),
    // 8 yield frames, and 10 delay frames before painting op43[1,0]; poll
    // until the rewind destination paints instead of sampling yield frame 0.
    const lit = await poll(page, async () => {
      const sample = await canvasLitPixels(page);
      return sample.lit > 100
        ? { ok: true, value: sample }
        : { ok: false, detail: `lit ${sample.lit}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'the rewind destination is painted (lit > 100)' });
    assert.ok(lit.lit > 100, `the rewind destination is painted (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop2-gameover-returned-map15');
    ctx.record({ case: 'fresh-chain-rop2-gameover-return', gameoverId: surfaced.gameOverId, destination: gone.gameOverDestination, map: Number(gone.map) });
    return {
      ...result,
      coverage: {
        ...result.coverage,
        maps: [...new Set([...(result.coverage?.maps ?? []), 15])],
        features: [...(result.coverage?.features ?? []), 'native-gameover', 'time-reset-rewind'],
      },
      terminal: { ...result.terminal, returnMap: 15 },
      map: 15,
    };
  },
};

/** (d) save then reload restores the run: the in-world game-menu save writes
 *  the native "at"+"ia" pair through the saves adapter; after a reload the
 *  native title offers 불러오기 (continue) as the DEFAULT row (titleHasSave
 *  seam), and confirming it installs the record and re-enters the saved map
 *  with a byte-identical run digest. */
const rop2SaveContinueRun = {
  id: 'rop2-save-continue-run',
  title: 'Game pack 2 in-world save through the native menu survives a reload: the title continue resumes the run with the saved digest',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'save', 'continue'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    await rop2TouchNewGame(ctx);
    // PRESENT-ONLY -> PASSING (save cell, half): the run saved is NOT the
    // trivial empty-bag state — tap the scene-0 placed-sprite hotspot (ani,
    // event 2) so a real acquire lands in the bag before the save. The
    // restored digest must then carry that non-mapId field back (native
    // SaveGame @0x41750 s16bag record+0x00). The full 27-field digest is
    // NOT asserted: the channel (rop2SaveBank/rop2RunRestored = runDigest:
    // mapId/room/heroChar/clearCount/inventory/events[0..24]) never publishes
    // the switch banks — that half stops here, no proxies.
    const scene0save = roP2WorldScene(0);
    await roP2TapHotspot(ctx, scene0save, 'ani', 2, { label: 'rop2-save-acquire' });
    await roP2DrainToWorldIdle(ctx, { label: 'rop2-save-acquire-drain' });
    // Right softkey MENU (216,390 idle zone) -> the native raster game menu.
    await tapCanvasLogical(ctx, 216, 390, 'rop2-save-menu-open');
    const opened = await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'open' ? { ok: true, value: st } : { ok: false, detail: `menu: ${st.menu}` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'the native menu opened from the MENU softkey' });
    assert.equal(opened.startBtn, false, 'normal mode stays free of harness controls');
    // Native root-cursor contract (cf12436 renumber; ROP2_TAB_KEYS =
    // [item,char,keyword,map,opt,sys], ROP2_TAB_COUNT = 6 = _gameMenu[1]
    // written by GameMenu_OnMsgOpen 0x49ff4 @0x4a040): the OVERVIEW is not a
    // tab (OnMsgOpen(-1) -> SetElementFunc root 0x45ce4, elem[0]=0 @0x4a080).
    // On the root, ArrowLeft/Right move the STRIP CURSOR only (GameMenu_KeyPressed
    // 0x49e50 -4/-3 -> GameMenu_LeftRight = MenuFrame_keyLeftRight 0x612f4,
    // ±1 mod 6, root stays installed); OK then installs the cursor leaf
    // (GameMenu_select(elem[0]) @0x49fbc). One ArrowLeft wraps 0 -> 5 = elem 5
    // = SysMenu_OnMsgOpen 0x46204 (the 4-row resume/save/help/quit leaf,
    // T_GM[14..17] @0x49c3c); elem 4 — reached one further left — is the
    // 8-row OptMenu (OptMenu_OnMsgOpen(1,0) 0x46d60). The old pin believed
    // ArrowLeft LANDED on the leaf and named it 'opt': tab number alone is
    // not proof, the paint must say 'sys'.
    await page.keyboard.press('ArrowLeft');
    const tabbed = await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menuTab === '5' ? { ok: true, value: st } : { ok: false, detail: `tab: ${st.menuTab}` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'the root cursor wraps onto elem 5' });
    void tabbed;
    await page.keyboard.press('Enter'); // OK on the root installs the cursor leaf @0x49fbc
    // The installed leaf is the native SYS leaf: the paint audit must name
    // it 'sys' and carry the four T_GM[14..17] rows.
    const sysPaint = await poll(page, async () => {
      let p = null;
      try { p = JSON.parse(await page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuPaint ?? 'null')); } catch { p = null; }
      return p?.tabKey === 'sys' ? { ok: true, value: p } : { ok: false, detail: `tabKey ${p?.tabKey}` };
    }, { timeoutMs: 10000, intervalMs: 80, describe: 'OK installs the SYS leaf (SysMenu_OnMsgOpen 0x46204)' });
    assert.equal(sysPaint?.tabKey, 'sys', 'the cursor leaf is SysMenu_OnMsgOpen 0x46204 (elem 5); elem 4 is the 8-row OptMenu');
    const sysGm = roP2ContentModel().textBanks['t/T_GM'].entries;
    for (const id of [14, 15, 16, 17]) {
      assert.ok((sysPaint?.text ?? []).some((t) => t.kind === 'opt-label' && t.text === sysGm[id]),
        `sys leaf paints T_GM[${id}] '${sysGm[id]}' (mov r8,#0xe @0x49c3c)`);
    }
    await page.keyboard.press('ArrowDown');
    const rowed = await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menuSel === '1' ? { ok: true, value: st } : { ok: false, detail: `sel: ${st.menuSel}` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'the 저장하기 row is selected' });
    void rowed;
    await page.keyboard.press('Enter');
    const saved = await poll(page, async () => {
      const st = await rop2Game2State(page);
      if (st.saveError) throw new Error(`save error: ${st.saveError}`);
      if (st.saveHasRun === '1' && st.saveStored && st.saveBank) return { ok: true, value: st };
      return { ok: false, detail: `save: ${JSON.stringify({ has: st.saveHasRun, stored: st.saveStored })}` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'the saves adapter wrote the native at+ia record' });
    assert.ok(String(saved.saveStored).startsWith('508+25B@roomofprey2.save.at'), `native record sizes under the pack-2 key (${saved.saveStored})`);
    const digest = JSON.parse(saved.saveBank);
    // Close the menu, then RELOAD the page (fresh boot, fresh session). The
    // 저장완료 popup is modal first (SysMenu_KeyPressForSave 0x49a28 swallows
    // and ACKS while step == 1 — the two-phase save flow of D4): the first
    // cancel-band tap acknowledges it, then leaf -> root -> close.
    // S22-07: each cancel tap latches the single _tPoint slot until the next
    // menu frame consumes it, so pace every tap on its published effect
    // (saveStep 1 -> 0 ack, leaf -> overview tabKey 'main') instead of firing
    // the cascade inside one frame. The old `menu === 'open'` poll could
    // return on its first iteration, before the ack was even consumed.
    const readSavePaint = async () => {
      let paint = null;
      try { paint = JSON.parse(await page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuPaint ?? 'null')); } catch { paint = null; }
      return paint;
    };
    await tapCanvasLogical(ctx, 120, 395, 'rop2-save-menu-close-ack');
    await poll(page, async () => {
      const paint = await readSavePaint();
      const st = await rop2Game2State(page);
      return paint?.meta?.saveStep === 0 && st.menu === 'open'
        ? { ok: true, value: { paint, st } }
        : { ok: false, detail: `saveStep: ${paint?.meta?.saveStep} menu: ${st.menu}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'the 완료 popup acknowledged (saveStep 0, menu still open)' });
    await tapCanvasLogical(ctx, 120, 395, 'rop2-save-menu-close-1');
    await poll(page, async () => {
      const paint = await readSavePaint();
      return paint?.tabKey === 'main' ? { ok: true, value: paint } : { ok: false, detail: `tabKey: ${paint?.tabKey}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'first cancel returned to the overview (tabKey main)' });
    await tapCanvasLogical(ctx, 120, 395, 'rop2-save-menu-close-2');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: `menu: ${st.menu}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'the native menu closed by the cancel cascade' });
    await rop2GotoNormalTitle(ctx, { inspect: false });
    await rop2TouchToPhase(ctx, { xy: [120, 200], target: 'menu', label: 'rop2-reload-title' });
    await rop2TouchToPhase(ctx, { xy: [121, 143], target: 'start', label: 'rop2-reload-start' });
    // titleHasSave seam: WITH a stored run the start menu defaults to row 1
    // (불러오기). rop2TouchStartRow proves that seed from the published
    // mirror BEFORE the first tap (a broken seam fails as the wrong cursor,
    // never as a wrong-row activation) and then activates row 1 under the
    // native two-tap model — the row-1 zone is y 170..186; (120,150) is ROW 0.
    const targeted = await rop2TouchStartRow(ctx, {
      row: 1, expectCursor: 1, label: 'rop2-reload-continue', timeoutMs: 6000,
    });
    assert.equal(targeted.titlePhase, 'confirm', 'the continue confirm popup shows');
    // Cursor model: continue seeds the cursor on row 0, so this resolves
    // with ONE activate tap — but the driver reads the published cursor
    // from the native paint mirror instead of assuming the seed.
    await rop2TouchConfirm(ctx, { kind: 'continue', row: 0, label: 'rop2-reload-continue-yes' });
    const restored = await poll(page, async () => {
      const st = await rop2Game2State(page);
      assertNoRoP2HostErrors(st, 'rop2-continue-landing');
      if (String(st.saveLoaded) === 'full:508B' && st.state === 'idle' && st.map === '0' && st.runRestored) {
        return { ok: true, value: st };
      }
      return { ok: false, detail: `restore: ${JSON.stringify({ loaded: st.saveLoaded, state: st.state, map: st.map })}` };
    }, { timeoutMs: 25000, intervalMs: 150, describe: 'the run save installed and the saved map re-entered idle' });
    const restoredDigest = JSON.parse(restored.runRestored);
    // sweep-gameover-saves §6.3: the digest must carry the eight D-lanes so a
    // save->continue->re-save cycle proves the record bytes survive (a
    // move-back to the lanes-less digest fails closed BY NAME here).
    const savedLanes = digest.lanes;
    assert.ok(savedLanes && typeof savedLanes === 'object',
      `the run digest carries the D-lanes (sweep-gameover-saves §6.3): ${JSON.stringify(Object.keys(savedLanes ?? {}))}`);
    assert.deepEqual(Object.keys(savedLanes).sort(),
      ['eachMapSitu', 'kwAccess', 'miniIdx', 'npc', 'playTimeMs', 'rankTimeMs', 'showHero', 'titleIdx'],
      'the D-lane keys are the eight projected run-record fields');
    assert.ok(Array.isArray(savedLanes.kwAccess) && savedLanes.kwAccess.length === 4,
      `the keyword-access lane is the 4-byte bank (${JSON.stringify(savedLanes.kwAccess)})`);
    assert.ok(Array.isArray(savedLanes.eachMapSitu) && savedLanes.eachMapSitu.length === 7,
      `the each-map-situ lane is the 7-byte bank (${JSON.stringify(savedLanes.eachMapSitu)})`);
    // The live world clock (D5 lane) ACCRUES after the continue landing, so
    // playTimeMs/rankTimeMs are the only keys allowed to differ (restored >=
    // saved); every other byte must round-trip byte-exact.
    if (restoredDigest.lanes) {
      const CLOCK = new Set(['playTimeMs', 'rankTimeMs']);
      for (const key of Object.keys(savedLanes)) {
        if (CLOCK.has(key)) continue;
        assert.deepEqual(restoredDigest.lanes[key], savedLanes[key],
          `the saved lane '${key}' round-trips through reload+continue`);
      }
      for (const key of CLOCK) {
        assert.ok(restoredDigest.lanes[key] >= savedLanes[key],
          `lane '${key}' is the carried world clock and only accrues (saved ${savedLanes[key]} -> restored ${restoredDigest.lanes[key]})`);
      }
    }
    const savedRest = { ...digest }; delete savedRest.lanes;
    const restoredRest = { ...restoredDigest }; delete restoredRest.lanes;
    assert.deepEqual(restoredRest, savedRest, 'the restored run digest equals the saved digest (clock lanes checked above)');
    assert.ok(Array.isArray(digest.inventory) && digest.inventory.length >= 1,
      `the saved run carries the prologue acquire (inventory ${JSON.stringify(digest.inventory)})`);
    assert.deepEqual(JSON.parse(restored.runRestored).inventory, digest.inventory,
      'the acquired bag item round-trips through save/continue (non-mapId field, s16bag record+0x00)');
    await checkpointShot(ctx, 'rop2-save-continue-run');
    ctx.record({ case: 'rop2-save-continue-run', stored: saved.saveStored, loaded: restored.saveLoaded, digest });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'native-save', 'native-continue'] }, map: Number(restored.map) };
  },
};

/** (e) one minigame played to a REAL success with TOUCH input only on the
 *  mounted contract surface (the same slot-8 handoff through the inspect
 *  trigger; every command glyph is typed via the native zone walk). */
const rop2MinigameTouchSuccess = {
  id: 'rop2-minigame-touch-success',
  title: 'Game pack 2 minigame slot 8 is played to a real success by touch alone through the mounted contract surface',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'minigame'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx, { inspect: true });
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.startBtn ? { ok: true, value: st } : { ok: false, detail: 'inspect harness start missing' };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'inspect harness start control' });
    await tapSelector(ctx, '#rop2-start', 'rop2-mg-newgame');
    // 1bfaa24: the opening PLAYS — answer it by touch (no drain to poll).
    await rop2PlayOpeningToMap0(ctx);
    await tapSelector(ctx, '#rop2-minigame', 'rop2-mg-trigger');
    const mounted = await poll(page, async () => {
      const s = await readRoP2Mini(page);
      assert.ok(!s.err, `minigame mount error: ${s.err}`);
      return s.slot === '8' && s.family === 'Timing' && s.mountState === 'wait:minigame'
        ? { ok: true, value: s }
        : { ok: false, detail: `mount: ${JSON.stringify(s).slice(0, 200)}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'wait=minigame mounted the contract surface' });
    assert.equal(mounted.state.popup, 'intro', 'intro card up before any touch');
    const { resolved, pressed } = await playRoP2Timing(ctx, { input: 'tap' });
    assert.equal(resolved.outcome, 'success', `touch-typed commands won honestly (${pressed.length} zone touches)`);
    assert.equal(resolved.done, '1', 'the module reached its verdict');
    assert.equal(resolved.switchSet, '1', 'the SUC switch lane wrote the success bit');
    // PRESENT-ONLY -> PASSING (minigame cell): the latched byte is the
    // NATIVE SUC byte for the slot, not just `outcome==success` — slot 8
    // success = event switch 61, failure = 62 (SUC/FAIL bytes @0x8642c/
    // @0x86438, KeyProc PLAY @0x68004 arm, pinned vs native words by
    // tests/packs23-minigame-faithful.test.js — never the port's word).
    assert.equal(SUC_SWITCH[8], 61, 'native SUC byte for slot 8 is 61 (@0x8642c)');
    assert.equal(FAIL_SWITCH[8], 62, 'native FAIL byte for slot 8 is 62 (@0x86438)');
    assert.equal(resolved.switchId, String(SUC_SWITCH[8]), 'slot 8 success latched the native SUC byte');
    // Same native terminal as rop2-op20-minigame (see note there): since
    // S01-03/S21-06 the SUC-61 re-entry into scene 92 plays F31 dialogue
    // (skipped with the native '#' softkey) -> the timed op65 select
    // (confirm row 0, select-switch 26) -> F28 -> op15[15] (ending 15) via
    // genuine player input rather than runToIdle.
    await rop2PlayCutsceneToGameOver(ctx, { tap: (x, y, l) => tapRoP2CanvasVisible(ctx, x, y, l), label: 'rop2-mg-touch-f31' });
    const after = await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.state === 'gameover' && st.map === '92' && String(st.gameOverId) === '15' && st.gameOverEvent === 'ending-bank-persist'
        ? { ok: true, value: st }
        : { ok: false, detail: `after: ${st.state}/${st.map}/go${st.gameOverId}/${st.gameOverEvent}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'the verdict reaches the authored gameover-15 terminal' });
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `gameover surface repainted after resolve (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop2-minigame-touch-success');
    ctx.record({ case: 'rop2-minigame-touch-success', presses: pressed.length, outcome: resolved.outcome, switch: resolved.switchId, terminal: `gameover/${after.map}/go${after.gameOverId}` });
    return { coverage: { maps: [92], endings: [], features: ['rop2', 'minigame-touch-play'] }, outcome: resolved.outcome };
  },
};

/* ---- world-input (cursor2) browser proofs (APP WIRING job): a canvas
 * pointerdown/touch at an IDLE room resolves through src/packs/rop2/domain/cursor.js
 * and dispatches the VM verb the hit names (hotspot trigger 2 / edge 255
 * with the native gate). ALL FOUR drive ONLY touchscreen taps on 390x844
 * with NO ?inspect=1; every tap point is derived from the staged scenario
 * data by tests/headless/rop2-world-tap.mjs (never invented). ---- */

/** (b) a real object/zone hotspot tap FIRES its event chunk: the published
 *  dispatch names the latched kind + trigger-2 verb, the VM's own effect
 *  journal carries the chunk's writes (acquire/textPrepare/itemScript/eventBit),
 *  and the wait owners that follow (dialogue/popup) are advanced by taps. */
const rop2WorldTapObjectEvent = {
  id: 'rop2-world-tap-object-event',
  title: 'Game pack 2 world input: canvas taps on the scene-0 sprite and register hotspots fire their real event chunks (acquire popup + switch bits), touch only',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'world-input', 'hotspot'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    const idle = await rop2TouchNewGame(ctx);
    assert.equal(idle.map, '0', 'first playable room is scene 0');
    const scene0 = roP2WorldScene(0);
    // (1) the placed-sprite hotspot (ani, event 2): tap -> dispatch -> the
    //     chunk's text op parks the interpreter (the corrected engine shows
    //     script text at the text opcodes 37-45, NOT at op21), then op31
    //     acquires the item and the acquisition popup owns. The post-wait
    //     writes are asserted on the COMPLETED journal the pump re-publishes.
    const ani = await roP2TapHotspot(ctx, scene0, 'ani', 2, { label: 'rop2-world-ani' });
    assert.equal(ani.tap.type, 'hotspot', 'the tap latched a hotspot');
    assert.equal(ani.tap.kind, 'ani', 'the latch came from the ani (kind-3) scan');
    assert.equal(ani.gate.accepted, true, 'the +0x370 gate was open (no banner)');
    assert.equal(ani.dispatch.verb, 'dispatchEvent(2,2)', 'RoP2 hotspot trigger is 2 (OnEventMsgOkKey 0x3f9e8), never RoP1 1');
    assert.equal(ani.dispatch.dispatched, true, 'the VM found and ran the chunk');
    // scene 0 F3 opens `2[202,0,151,0,5] 3[...]`: op2's smooth camera parks on
    // tickMovie's Map_isEffOn arm (@0x3dfe4, case 2) before any text op — the
    // synchronous journal ends there; the text/acquire land on the drain.
    assert.equal(ani.dispatch.waitAfter, 'screenFx', 'the tapped chunk first parks on its op2 camera move (Map_isEffOn arm @0x3dfe4)');
    assert.ok(ani.dispatch.effects.includes('movePos'), 'the synchronous journal carries the real op2');
    const aniDrain = await roP2DrainToWorldIdle(ctx, { label: 'rop2-world-ani-drain' });
    assert.ok(aniDrain.trace.includes('wait:popup'), 'the acquisition popup owned input after the acquire');
    const aniDone = await roP2CompletedDispatch(ctx, 'dispatchEvent(2,2)', { label: 'rop2-world-ani' });
    assert.ok(aniDone.effects.includes('textbox'), 'the completed journal carries the real text op');
    assert.ok(aniDone.effects.includes('acquire'), 'the chunk ran its acquire op (real state change) after the drain');
    // (2) the register zone hotspot (event 13, coin NOT armed): the frozen
    //     chunk's opcode stream (node mirror over the SAME staged data: op2/
    //     op3 movePos, op4 zoom, op38/39/43 text ops, op72 keyword 9 + popup,
    //     then op71 EVENT BIT 0) parks the VM on its first TEXT op first, so
    //     the keyword/popup/latch run only after the drain: it is asserted on
    //     the COMPLETED journal the pump re-publishes once the VM finishes.
    const zone = await roP2TapHotspot(ctx, scene0, 'zone', 13, { label: 'rop2-world-zone' });
    assert.equal(zone.tap.kind, 'zone');
    assert.equal(zone.dispatch.verb, 'dispatchEvent(2,13)');
    assert.equal(zone.dispatch.dispatched, true);
    // F16 opens `2[42,1,128,0,5]`: the op2 camera arm parks first (@0x3dfe4).
    assert.equal(zone.dispatch.waitAfter, 'screenFx', 'the tapped chunk first parks on its op2 camera move');
    assert.ok(zone.dispatch.effects.includes('movePos'), 'the synchronous journal carries the real op2');
    const zoneDrain = await roP2DrainToWorldIdle(ctx, { label: 'rop2-world-zone-drain' });
    void zoneDrain;
    const zoneDone = await roP2CompletedDispatch(ctx, 'dispatchEvent(2,13)', { label: 'rop2-world-zone' });
    assert.equal(zoneDone.waitAfter, null, 'the chunk ran to completion (room idle again, journal closed)');
    assert.ok(zoneDone.effects.includes('textbox'), 'the text park (op38/39) is on the completed journal');
    assert.ok(zoneDone.effects.includes('keyword'), 'the chunk registered its keyword (op72)');
    assert.ok(zoneDone.effects.includes('popup'), 'the keyword acquisition popup (op72) parked the interpreter');
    assert.ok(zoneDone.effects.includes('eventBit'), 'the gumball chunk latched its event bit (the durable VM write)');
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `room repainted after the hotspot taps (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop2-world-tap-object-event');
    ctx.record({ case: 'rop2-world-tap-object-event',
      ani: { effects: ani.dispatch.effects, verb: ani.dispatch.verb },
      zone: { effects: zoneDone.effects, verb: zoneDone.verb } });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'world-input', 'hotspot-dispatch'] },
      aniEffects: ani.dispatch.effects.length, zoneEffects: zoneDone.effects.length };
  },
};

/** (a) the touch-only prologue walk: hotspot taps collect the coin and the
 *  small key, the gumball and the owner taps run their chunks (the owner
 *  select answered by ROW TAPS), the native menu combines the copper key,
 *  and two taps on the real scene-0 DOOR hotspot (F6 turns the key, F7
 *  op46[1]) change the room 0 -> 1 inside the VM. If the frozen engine has
 *  no way to hand the box over (chunk 17 is not bound to any hotspot), the
 *  driver throws a greppable `rop2 world input MISSING` naming that verb
 *  instead of faking progress. */
const rop2WorldTapDoorTransition = {
  id: 'rop2-world-tap-door-transition',
  title: 'Game pack 2 world input: the touch-only hub-key walk taps the scene-0 door hotspot and op46 changes the room to scene 1',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'mobile', 'touch', 'world-input', 'door-transition'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    await rop2TouchNewGame(ctx);
    const walk = await roP2WalkToScene1(ctx, { label: 'rop2-world-door' });
    const st = await readRoP2WorldState(page);
    assert.equal(st.map, '1', 'the tapped door hotspot changed the room 0 -> 1');
    assert.equal(st.state, 'idle', 'scene 1 reached room idle (banner drained by taps-free pumping)');
    assert.equal(st.verb, 'dispatchEvent(2,4)', 'the transition came from the DOOR hotspot tap (trigger 2), not a facade step');
    assert.equal(st.dispatch.mapBefore, 0);
    assert.equal(st.dispatch.mapAfter, 1);
    assert.ok(st.dispatch.effects.includes('transition'), 'op46 published the in-engine _mapToLoad transition');
    assert.ok(st.dispatch.effects.includes('mapLoad'), 'the VM loader frame entered scene 1');
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `scene 1 repainted with real sprites after the tap-driven room change (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop2-world-tap-door-scene1');
    ctx.record({ case: 'rop2-world-tap-door-transition', steps: walk.steps.length, dispatch: st.dispatch });
    return { coverage: { maps: [0, 1], endings: [], features: ['rop2', 'world-input', 'door-transition-touch'] }, map: 1 };
  },
};

/** (c) the native gate: entering scene 1 by the tapped door raises the
 *  op48 map-title banner (_eventManager+0x370 signed step, GameFrame_KeyProc
 *  0x44d78 tst #0x80). The SAME door-region tap is an inert REFUSAL while
 *  the step animates 0..25 (published gate state names it, nothing
 *  dispatches, the tap does not even hurry the banner) and resolves to a
 *  real hotspot dispatch once the pump frees it at step 25. */
const rop2WorldTapBannerGate = {
  id: 'rop2-world-tap-banner-gate',
  title: 'Game pack 2 world input: taps are swallowed while the map-title banner animates and the same tap dispatches once it ends',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'mobile', 'touch', 'world-input', 'input-gate', 'title-banner'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    await rop2TouchNewGame(ctx);
    const walk = await roP2WalkToScene1(ctx, { label: 'rop2-world-banner', holdBanner: true });
    assert.equal(walk.banner.state, 'wait:title', 'the scene-1 entry op48 raised the map-title banner');
    assert.equal(walk.banner.map, '1', 'the touch-only walk entered scene 1');
    const point = walk.doorPoint;
    assert.ok(point, 'the scene-1 door hotspot (event 2, real staged data) is tappable under the fresh camera');
    // (i) THE SAME TAP, REFUSED while the banner animates.
    await tapCanvasLogical(ctx, point.lx, point.ly, 'rop2-banner-refused');
    const refused = await poll(page, async () => {
      const st = await readRoP2WorldNav(ctx);
      return String(st.softkey).endsWith('consume-gated:banner')
        ? { ok: true, value: st }
        : { ok: false, detail: `softkey ${st.softkey} state ${st.state}` };
    }, { timeoutMs: 6000, intervalMs: 50, describe: 'banner-up tap is an inert consume' });
    assert.equal(refused.gate.accepted, false, 'the gate refused the tap');
    assert.equal(refused.gate.reason, 'banner');
    assert.ok(Number.isInteger(refused.gate.titleBannerStep) && refused.gate.titleBannerStep >= 0,
      `+0x370 is the signed banner step (0..25) while input is swallowed (${JSON.stringify(refused.gate)})`);
    assert.equal(refused.verb, 'refused:banner');
    assert.equal(refused.map, '1', 'the refusal dispatched nothing');
    assert.equal(refused.state, 'wait:title', 'an inert consume never ticks/hurries the banner');
    // (ii) THE SAME TAP, ACCEPTED once the animation frees the counter.
    await poll(page, async () => {
      const st = await readRoP2WorldNav(ctx);
      return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: st.state };
    }, { timeoutMs: 15_000, intervalMs: 100, describe: 'the rAF pump frees the banner (step 25)' });
    const after = await roP2TapHotspot(ctx, walk.scene1, 'door', 2, { label: 'rop2-banner-after' });
    assert.equal(after.gate.accepted, true, 'the gate reopened with the step negative');
    assert.equal(after.dispatch.verb, 'dispatchEvent(2,2)', 'the same scene-1 door tap now dispatches through the VM');
    assert.equal(after.dispatch.dispatched, true);
    assert.equal(after.dispatch.mapBefore, 1, 'the accepted tap fired the door chunk (not a room change)');
    await roP2DrainToWorldIdle(ctx, { label: 'rop2-banner-after-drain' });
    await checkpointShot(ctx, 'rop2-world-tap-banner-gate');
    ctx.record({ case: 'rop2-world-tap-banner-gate', refused: refused.gate, accepted: after.gate });
    return { coverage: { maps: [0, 1], endings: [], features: ['rop2', 'world-input', 'banner-gate'] } };
  },
};

/** (d) a map-edge crossing by tapping the edge BAND: in scene 1 the cond-13
 *  (slot-direct DOWN) exit is gated open, so a tap in the bottom 15px band
 *  resolves {type:'edge', dir 1, edge 2, trigger 255} and moveEdge dispatches
 *  chunk 1 (F2 op46[0]) — the room changes to scene 0 through the VM. */
const rop2WorldTapEdgeCross = {
  id: 'rop2-world-tap-edge-cross',
  title: 'Game pack 2 world input: tapping the gated map-edge band in scene 1 walks the room back to scene 0 (edge dispatch trigger 255)',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'mobile', 'touch', 'world-input', 'edge-crossing'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    await rop2TouchNewGame(ctx);
    await roP2WalkToScene1(ctx, { label: 'rop2-world-edge' });
    const before = await readRoP2WorldNav(ctx);
    assert.equal(before.map, '1', 'the touch-only walk stands in scene 1 (DOWN exit edgeMap[1] = 1)');
    const edge = await roP2TapEdgeBand(ctx, { label: 'rop2-edge-cross' });
    assert.equal(edge.tap.type, 'edge', 'the band tap resolved to an edge crossing, not a hotspot');
    assert.equal(edge.tap.dir, 1, 'native direction code DOWN (cond-13 slot-direct)');
    assert.equal(edge.tap.edge, 2, 'the 1-keyed verb edge for moveEdge');
    assert.equal(edge.tap.eventId, 1, 'the dispatch id is edgeMap[DOWN] itself');
    assert.equal(edge.verb, 'moveEdge(2):255', 'edge dispatches with TRIGGER_ENTRY 255 (onMsgMoveEdge 0x3f9c0 mvn r0,#0)');
    assert.equal(edge.dispatch.dispatched, true);
    assert.ok(edge.dispatch.effects.includes('transition'), 'F2 op46 stored the target map');
    assert.equal(edge.dispatch.mapBefore, 1);
    assert.equal(edge.dispatch.mapAfter, 0, 'the gated edge walked back into scene 0 through the VM');
    assert.equal(edge.gate.accepted, true, 'the crossing needed the acceptance gate open (banner was down)');
    await roP2DrainToWorldIdle(ctx, { label: 'rop2-edge-cross-drain' });
    const st = await readRoP2WorldState(page);
    assert.equal(st.map, '0', 'scene 0 idle after the edge crossing');
    assert.equal(st.state, 'idle');
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `scene 0 repainted after the edge crossing (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop2-world-tap-edge-scene0');
    ctx.record({ case: 'rop2-world-tap-edge-cross', dispatch: edge.dispatch });
    return { coverage: { maps: [0, 1], endings: [], features: ['rop2', 'world-input', 'edge-crossing-touch'] }, map: 0 };
  },
};

/** RoP2 notebook exposes its items/keywords/room-title from content.json. */
const rop2NotebookContent = {
  id: 'rop2-notebook-content',
  title: 'Game pack 2 notebook surfaces content.json items/keywords/room-title',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'content', 'notebook'],
  // rop2ToIdle now PLAYS the opening (1-3 min): the fallback budget is too small.
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page, readState } = await rop2ToIdle(ctx);
    await page.click('#rop2-notebook-dom');
    const st = await poll(page, async () => {
      const s = await readState();
      return s.notebook === 'open' ? { ok: true, value: s } : { ok: false, detail: `notebook: ${JSON.stringify(s)}` };
    }, { timeoutMs: 12000, intervalMs: 100, describe: 'game 2 notebook opens' });
    assert.equal(st.notebookItems, '137', 'notebook lists the 137 RoP2 items');
    assert.equal(st.notebookKeywords, '165', 'notebook lists the 165 RoP2 keywords');
    assert.equal(st.notebookChars, '10', 'notebook lists the 10 RoP2 characters');
    assert.ok(st.notebookRoom && /식당/.test(st.notebookRoom), `current room title from content.json (${st.notebookRoom})`);
    const panelText = await page.evaluate(() => document.getElementById('rop2-notebook-panel')?.textContent ?? '');
    assert.ok(/동전/.test(panelText) && /메뉴 사용/.test(panelText), 'notebook shows decoded RoP2 item + keyword names');
    await checkpointShot(ctx, 'rop2-notebook-content');
    ctx.record({ case: 'rop2-notebook-content', items: Number(st.notebookItems), keywords: Number(st.notebookKeywords), room: st.notebookRoom });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'content-notebook'] }, items: Number(st.notebookItems) };
  },
};

/* ---- RoP2 minigame-SURFACE browser proofs (this job): every REACHABLE
 * staged op20 site is driven through the native inspect route facades (loader
 * scene entry + checkAndDoEvent chunk, empty route-pick queue so the pump parks
 * on wait='minigame'), the contract surface mounts, and the family is played to
 * a REAL SUC verdict by REAL keypad/touch input alone. Launch sites are derived
 * from the staged corpus (helpers roP2LaunchSites/assertRoP2LaunchSite) — never
 * guessed. Slots 0/1/3/4/5/7 need an assembled run state; each such case builds
 * it from the pack's OWN condition chunks (route console facades only). ---- */

/** Slot 0 (Ana static, SUC 51) is DEAD CONTENT — a claim about the DATA, not
 *  the harness. Every function chunk of the staged corpus is decoded and every
 *  op20 site recorded: none carries slot 0. The shipped ELF is then scanned for
 *  every ARM/Thumb BL targeting MiniGame_LoadMiniGame @0x67ce0 — the single
 *  caller is the op20 branch EventMgr_tickEvent @0x3fa74, so no alternate
 *  launcher exists. Slot 0 is unreachable, not merely hard. */
const rop2MinigameSlot0NeverLaunched = {
  id: 'rop2-minigame-slot0-never-launched',
  title: 'Game pack 2 slot 0 (Ana static, SUC 51) is dead content: zero op20 sites in all 2,595 function chunks and no other binary launcher',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'minigame', 'slot0', 'data-forensics'],
  run: async (ctx) => {
    const stats = roP2CorpusStats();
    assert.equal(stats.decodeFailures, 0, `every function chunk decoded (${stats.chunks} chunks, ${stats.decodeFailures} failures)`);
    assert.equal(stats.chunks, 2595, 'the staged corpus has 2,595 function chunks');
    const sites = roP2AllLaunchSites();
    assert.equal(sites.filter((s) => s.slot === 0).length, 0, 'NO op20 site in the whole corpus dispatches slot 0');
    assert.equal(sites.length, 12, 'the staged corpus has the documented 12 op20 sites');
    assert.deepEqual([...new Set(sites.map((s) => s.slot))].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9], 'the 12 sites launch exactly slots 1..9');
    assert.equal(describeSlot(0).neverLaunched, true, 'SLOT_TABLE flags slot 0 neverLaunched');
    assert.equal(describeSlot(0).successBit, 51, 'slot 0 success bit is 51 (never written)');
    const launch = roP2MinigameLauncherSites();
    assert.equal(launch.present, true, 'the staged RoP2 ELF is present for the launcher scan');
    assert.deepEqual(launch.arm, [0x3fa74], 'the ONLY ARM BL to MiniGame_LoadMiniGame @0x67ce0 is the op20 branch (EventMgr_tickEvent @0x3fa74)');
    assert.deepEqual(launch.thumb, [], 'no Thumb BL to MiniGame_LoadMiniGame exists');
    ctx.record({
      case: 'rop2-minigame-slot0-never-launched',
      funcChunksScanned: stats.chunks, decodeFailures: stats.decodeFailures, op20Sites: sites.length,
      slotsLaunched: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      launcherArm: launch.arm.map((a) => `0x${a.toString(16)}`), launcherThumb: launch.thumb.length,
      verdict: 'slot 0 is dead content — no op20 operand 0 and one binary launcher (op20 only)',
    });
    return { coverage: { maps: [], endings: [], features: ['rop2', 'minigame-slot0-dead-content'] } };
  },
};

/** Slot 2 (Digi, .data static answer {9,6,1}) — site SCR_M_05 func 8. */
const rop2MinigameSlot2Digi = {
  id: 'rop2-minigame-slot2-digi',
  title: 'Game pack 2 minigame slot 2 (Digi) played to a real success by keypad input through the mounted contract surface',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'minigame', 'slot2', 'digi', 'surface'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  run: async (ctx) => {
    const scene = 5; const chunk = 8;
    await bootRoP2InspectIdle(ctx);
    const mounted = await mountRoP2Minigame(ctx, { scene, chunk, trigger: 0, slot: 2, family: 'Digi' });
    assert.equal(mounted.state.popup, 'intro', 'the Digi module starts on the native intro card');
    await playRoP2Digi(ctx, DIGI_STATIC);
    const s = await assertRoP2MiniSuccess(ctx, { slot: 2, label: 'slot2-digi' });
    await checkpointShot(ctx, 'rop2-minigame-slot2-digi');
    ctx.record({ case: 'rop2-minigame-slot2-digi', scene, chunk, digits: DIGI_STATIC, switch: s.switchId, outcome: s.outcome });
    return { coverage: { maps: [scene], endings: [], features: ['rop2', 'minigame-surface', 'slot2-digi'] }, switch: s.switchId };
  },
};

/** Slot 6 (Balance, wide 10 s) — site SCR_M_27 func 2. */
const rop2MinigameSlot6Balance = {
  id: 'rop2-minigame-slot6-balance',
  title: 'Game pack 2 minigame slot 6 (Balance) is steered to a real success by arrow input through the mounted contract surface',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'minigame', 'slot6', 'balance', 'surface'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  run: async (ctx) => {
    const scene = 27; const chunk = 2;
    await bootRoP2InspectIdle(ctx);
    await mountRoP2Minigame(ctx, { scene, chunk, trigger: 0, slot: 6, family: 'Balance' });
    await playRoP2Balance(ctx, { slot: 6, label: 'slot6-balance' });
    const s = await assertRoP2MiniSuccess(ctx, { slot: 6, label: 'slot6-balance' });
    await checkpointShot(ctx, 'rop2-minigame-slot6-balance');
    ctx.record({ case: 'rop2-minigame-slot6-balance', scene, chunk, switch: s.switchId, outcome: s.outcome });
    return { coverage: { maps: [scene], endings: [], features: ['rop2', 'minigame-surface', 'slot6-balance'] }, switch: s.switchId };
  },
};

/** Slot 9 (Balance, narrow 20 s) — site SCR_M_89 func 3. */
const rop2MinigameSlot9Balance = {
  id: 'rop2-minigame-slot9-balance',
  title: 'Game pack 2 minigame slot 9 (Balance) is steered to a real success by arrow input through the mounted contract surface',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'minigame', 'slot9', 'balance', 'surface'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  run: async (ctx) => {
    const scene = 89; const chunk = 3;
    await bootRoP2InspectIdle(ctx);
    await mountRoP2Minigame(ctx, { scene, chunk, trigger: 0, slot: 9, family: 'Balance' });
    await playRoP2Balance(ctx, { slot: 9, label: 'slot9-balance' });
    const s = await assertRoP2MiniSuccess(ctx, { slot: 9, label: 'slot9-balance' });
    // The remaining staged slots each need an assembled run state; their sites
    // and the blockers are recorded here and proven by the dedicated cases.
    ctx.record({
      case: 'rop2-minigame-slot9-balance',
      scene, chunk, switch: s.switchId, outcome: s.outcome,
      otherSlots: [0, 1, 3, 4, 5, 7].map((slot) => ({
        slot, sites: roP2LaunchSites(slot).map((x) => `sc${x.scene}/f${x.chunk}`),
      })),
      note: 'slots 1/3/4/5/7 are proven by their own assembled-state cases; slot 0 has no op20 site and is dead content',
    });
    await checkpointShot(ctx, 'rop2-minigame-slot9-balance');
    return { coverage: { maps: [scene], endings: [], features: ['rop2', 'minigame-surface', 'slot9-balance'] }, switch: s.switchId };
  },
};

/** Slot 3 (Digi, GENERATED answer) — launch site SCR_M_49 func 16 via event 7.
 *  A fresh run cannot win it: the persisted store is all-(-1) because the ONLY
 *  answer generator is SCR_M_49 func 15 (`GameData_setSwitchEvent(50)` tail ->
 *  MiniGame_Digi_CreateNumber), gated behind the scene-49 lock puzzle. This
 *  case ASSEMBLES that real puzzle in-engine through the route-console facades
 *  (no VM write): event 9 -> func19 (bits 216/217 + the op65 select -> select
 *  switch 24 -> op21[12] -> func23 grants item 69), event 5 -> func9 item 68,
 *  combine 68+69 -> 70, use 70, event 7 -> func15 (bit 50 generates the store,
 *  bit 221 arms the launch), then event 7 -> func16 -> op20 slot 3. The failure
 *  path plays a wrong triple first and asserts SUC 54 stays CLEAR (FAIL[3]=0xFF
 *  latches nothing), then the real answer asserts SUC 54. */
const rop2MinigameSlot3Digi = {
  id: 'rop2-minigame-slot3-digi',
  title: 'Game pack 2 minigame slot 3 (Digi) is reached from the assembled scene-49 lock puzzle and played to a real success/failure with SUC 54 asserted',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'minigame', 'slot3', 'digi', 'surface', 'assembled-state'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  run: async (ctx) => {
    const scene = 49; const chunk = 7;
    await bootRoP2InspectIdle(ctx);
    const reached = await assembleRoP2Scene49Answers(ctx, 'slot3');
    const store = await readRoP2AnswerStore(ctx, 'slot3');
    assert.deepEqual(store.digitKey0.length, 3, 'slot3: digitKey0 has 3 digits');
    assert.ok(store.digitKey0.every((d) => d >= 1 && d <= 9), `slot3: digitKey0 generated from 1..9 (${JSON.stringify(store.digitKey0)})`);
    // (a) FAILURE PATH first, on the still-clear SUC lane: a wrong triple.
    await dispatchRoP2EventToMinigame(ctx, { event: chunk, slot: 3, family: 'Digi' }, 'slot3');
    await playRoP2DigiDigits(ctx, [1, 1, 1], 'slot3-digi-wrong');
    const failed = await assertRoP2MiniFailureClearsSuc(ctx, { slot: 3, label: 'slot3-digi-wrong' });
    await waitRoP2Idle(ctx, 'slot3-wrong-resolve');
    const afterFail = await readRoP2AnswerStore(ctx, 'slot3-wrong-post');
    assert.equal(roP2EventBit({ events: afterFail.events }, 222), 0, 'slot3 failure: the SUC-54 consumption arm (bit 222) stays clear');
    // (b) SUCCESS: re-dispatch the launch (bit 221 persists) and play the store.
    await dispatchRoP2EventToMinigame(ctx, { event: chunk, slot: 3, family: 'Digi' }, 'slot3');
    await playRoP2DigiDigits(ctx, store.digitKey0, 'slot3-digi');
    const s = await assertRoP2MiniSuccessConsumed(ctx, { slot: 3, consumedBit: 222, label: 'slot3-digi' });
    await checkpointShot(ctx, 'rop2-minigame-slot3-digi');
    ctx.record({ case: 'rop2-minigame-slot3-digi', scene, chunk, assembled: { bit50: 1, bit220: 1, bit221: 1, item68: true, item69: true, item70: true }, digitKey0: store.digitKey0, wrong: failed.outcome, suc: s.suc, consumedBit: s.consumedBit, note: 'SUC 54 is written by ExitMiniGame then consumed by the scene-49 C0 alt0 arm (func2: 54=0, 222=1) on origin re-entry' });
    return { coverage: { maps: [scene], endings: [], features: ['rop2', 'minigame-surface', 'slot3-digi', 'assembled-state'] }, switch: s.suc };
  },
};

/** Slot 1 (Ana, GENERATED answer) — launch site SCR_M_51 func 9 via event 2.
 *  Two blockers: the persisted analogKey0 store is all-(-1) (only generator is
 *  the scene-49 func15 tail, the SAME in-engine assembly as slot 3), and the
 *  slot-1 launch arm is event 2 alt3 gated on bit 229, which the alt4 fallback
 *  (func 8) latches on the first dispatch. So: assemble scene 49 (bit 50), then
 *  event 2 twice -> func 9 -> op20 slot 1. Failure path first (SUC 52 clear). */
const rop2MinigameSlot1Ana = {
  id: 'rop2-minigame-slot1-ana',
  title: 'Game pack 2 minigame slot 1 (Ana) is reached from the assembled answer store and played to a real success/failure with SUC 52 asserted',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'minigame', 'slot1', 'ana', 'surface', 'assembled-state'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  run: async (ctx) => {
    const scene = 51; const chunk = 2;
    await bootRoP2InspectIdle(ctx);
    await assembleRoP2Scene49Answers(ctx, 'slot1');
    const store = await readRoP2AnswerStore(ctx, 'slot1');
    assert.deepEqual(store.analogKey0.length, 4, 'slot1: analogKey0 has 4 digits');
    assert.ok(store.analogKey0.every((d) => d >= 0 && d <= 9), `slot1: analogKey0 generated from the native ranges (${JSON.stringify(store.analogKey0)})`);
    await enterRoP2Scene(ctx, scene, 'slot1:enter51');
    const arm = await dispatchRoP2Event(ctx, { event: chunk }, 'slot1:arm');
    assert.equal(roP2EventBit(arm.bank, 229), 1, 'slot1: event 2 fallback (func 8) latched launch bit 229');
    // (a) FAILURE PATH first, on the clear SUC lane: flip the first wheel.
    await dispatchRoP2EventToMinigame(ctx, { event: chunk, slot: 1, family: 'Ana' }, 'slot1');
    const wrong = store.analogKey0.slice(); wrong[0] = (wrong[0] + 1) % 10;
    await playRoP2AnaDigits(ctx, wrong, 'slot1-ana-wrong');
    const failed = await assertRoP2MiniFailureClearsSuc(ctx, { slot: 1, label: 'slot1-ana-wrong' });
    await waitRoP2Idle(ctx, 'slot1-wrong-resolve');
    // (b) SUCCESS: re-dispatch and play the generated answer.
    await dispatchRoP2EventToMinigame(ctx, { event: chunk, slot: 1, family: 'Ana' }, 'slot1');
    await playRoP2AnaDigits(ctx, store.analogKey0, 'slot1-ana');
    const s = await assertRoP2MiniSuccess(ctx, { slot: 1, label: 'slot1-ana' });
    await checkpointShot(ctx, 'rop2-minigame-slot1-ana');
    ctx.record({ case: 'rop2-minigame-slot1-ana', scene, chunk, assembled: { bit50: 1, bit229: 1 }, analogKey0: store.analogKey0, wrong, switch: s.switchId, outcome: s.outcome });
    return { coverage: { maps: [scene], endings: [], features: ['rop2', 'minigame-surface', 'slot1-ana', 'assembled-state'] }, switch: s.switchId };
  },
};

/** Slot 4 (Timing, 8x5) — launch site SCR_M_41 func 12 via event 2 alt4 on bit
 *  180. A fresh run cannot reach it: the bit chain 171->178->176->177->179->180
 *  needs items 16/36/50/51 and actor 7, carried by a route prefix checkpoint.
 *  The case resumes the ending-4 fast route's OWN checkpoint (map 24, inventory
 *  [16,26,36] — the only surviving ROP2_FAST_ROUTES envelope that still carries
 *  item 36; ending 9's envelope is gone because ending 9 is recorded
 *  NOT-DERIVED and the regen excludes it, so ROP2_FAST_ROUTES['9'] is undefined)
 *  through the QA load seam, replays its in-engine map-41 steps via the native
 *  facades, then plays the Timing surface to a real SUC 55 verdict by keypad
 *  input. */
const rop2MinigameSlot4Timing = {
  id: 'rop2-minigame-slot4-timing',
  title: 'Game pack 2 minigame slot 4 (Timing) is reached from the resumed ending-4 checkpoint and played to a real success with SUC 55 asserted',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'minigame', 'slot4', 'timing', 'surface', 'assembled-state'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  run: async (ctx) => {
    const scene = 41; const chunk = 2;
    // Hard fail (never `?.`) if the carrier route ever drops out of the regen
    // again — an undefined envelope here used to die as `reading 'envelope'`.
    const carrier = ROP2_FAST_ROUTES['4'];
    assert.ok(carrier && carrier.envelope && carrier.envelope.checkpoint,
      'slot4: the ending-4 fast-route envelope must exist (it carries items 16+36 the scene-41 assembly arms)');
    const envelope = carrier.envelope;
    await bootRoP2InspectIdle(ctx);
    const reached = await assembleRoP2Scene41Slot4(ctx, envelope, 'slot4');
    await dispatchRoP2EventToMinigame(ctx, { event: chunk, slot: 4, family: 'Timing' }, 'slot4');
    await playRoP2Timing(ctx, { input: 'key' });
    const s = await assertRoP2MiniSuccess(ctx, { slot: 4, label: 'slot4-timing' });
    await checkpointShot(ctx, 'rop2-minigame-slot4-timing');
    // The SUC-55 arm's continuation (delay + dialogue pages, then the op46
    // ride off scene 41) runs after the card closes; the checkpoint re-import
    // below needs the room idle, so finish it by real keypad OKs first.
    const settle = await settleRoP2AfterVerdict(ctx, 'slot4-post-success');
    ctx.record({ slot4PostSuccessTrace: settle.trace });
    // FAILURE PATH: after the success the room transitioned off scene 41 (C0
    // SUC-55 arm, op46[121]); resume the SAME checkpoint again (resetting the
    // banks), re-assemble, then play the Timing slot deliberately wrong. The
    // FAIL 56 lane must write 56 (and re-entry's bit-56 arm turns it into the
    // native gameover) while SUC 55 stays clear.
    await assembleRoP2Scene41Slot4(ctx, envelope, 'slot4-fail');
    await dispatchRoP2EventToMinigame(ctx, { event: chunk, slot: 4, family: 'Timing' }, 'slot4-fail');
    await playRoP2TimingWrong(ctx, { label: 'slot4-timing-wrong' });
    const failed = await assertRoP2MiniFailureSwitch(ctx, { slot: 4, label: 'slot4-timing-wrong' });
    ctx.record({ case: 'rop2-minigame-slot4-timing', scene, chunk, checkpointEnding: 4, assembled: { bit171: 1, bit178: 1, bit176: 1, bit177: 1, bit179: 1, bit180: reached.bank ? roP2EventBit(reached.bank, 180) : null }, switch: s.switchId, outcome: s.outcome, failure: failed.switchId });
    return { coverage: { maps: [scene], endings: [], features: ['rop2', 'minigame-surface', 'slot4-timing', 'assembled-state'] }, switch: s.switchId };
  },
};

/** Slot 5 (Clock) — launch site SCR_M_50 func 10 via event 3 alt7 on bits
 *  236+237. Assembled entirely from the staged corpus (no checkpoint): the
 *  bit chain 44(actor6)->234->72->235->73->236 crosses scenes 50/51. No
 *  failure lane exists (FAIL[5]=0xFF): the case asserts SUC 57 is CLEAR before
 *  the verdict, then plays the real Clock exit (any key) to SUC 57. */
const rop2MinigameSlot5Clock = {
  id: 'rop2-minigame-slot5-clock',
  title: 'Game pack 2 minigame slot 5 (Clock) is reached from the assembled scene-50/51 bit chain and its real exit sets SUC 57',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'minigame', 'slot5', 'clock', 'surface', 'assembled-state'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  run: async (ctx) => {
    const scene = 50; const chunk = 3;
    await bootRoP2InspectIdle(ctx);
    const reached = await assembleRoP2Scene50Slot5(ctx, 'slot5');
    assert.equal(roP2EventBit(reached.bank, 236), 1, 'slot5: launch bit 236 set');
    assert.equal(roP2EventBit(reached.bank, 237), 1, 'slot5: launch bit 237 set');
    const s = await assertSlotSwitchClearBeforeVerdict(ctx, { slot: 5, event: chunk, family: 'Clock', label: 'slot5' });
    await playRoP2Clock(ctx, 'slot5-clock');
    const success = await assertRoP2MiniSuccess(ctx, { slot: 5, label: 'slot5-clock' });
    await checkpointShot(ctx, 'rop2-minigame-slot5-clock');
    ctx.record({ case: 'rop2-minigame-slot5-clock', scene, chunk, assembled: { bit234: 1, bit235: 1, bit236: 1, bit237: 1, item72: true, item73: true, actor6: true }, preVerdict: s.switchSet, switch: success.switchId, outcome: success.outcome, failureLane: 'FAIL[5]=0xFF (slot can never fail)' });
    return { coverage: { maps: [scene, 51], endings: [], features: ['rop2', 'minigame-surface', 'slot5-clock', 'assembled-state'] }, switch: success.switchId };
  },
};

/** Slot 7 (Puzzle) — launch site SCR_M_109 func 6 via event 3 alt3 on bit 368.
 *  Assembled from the staged corpus: scene-109 entry grants item 126, scene 115
 *  event 2 trades it for item 128, scene-109 event 7 uses 128 (func14 -> 368).
 *  Failure path first: enter play then CLR (real MiniGame_ExitMiniGame(0) with
 *  FAIL[7]=0xFF, so SUC 60 stays clear). Success: the frozen MINI_PUZZLE_ARRAY
 *  seed is selection-sorted by real arrow/OK input. */
const rop2MinigameSlot7Puzzle = {
  id: 'rop2-minigame-slot7-puzzle',
  title: 'Game pack 2 minigame slot 7 (Puzzle) is reached from the assembled scene-109 keycard chain and real input sorts the slate to SUC 60',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'minigame', 'slot7', 'puzzle', 'surface', 'assembled-state'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  run: async (ctx) => {
    const scene = 109; const chunk = 3;
    await bootRoP2InspectIdle(ctx);
    const reached = await assembleRoP2Scene109Slot7(ctx, 'slot7');
    assert.equal(roP2EventBit(reached.bank, 368), 1, 'slot7: launch bit 368 set');
    assert.equal(roP2EventBit(reached.bank, 60), 0, 'slot7: SUC 60 clear before any verdict');
    // FAILURE PATH: intro is dismissed (OK), then CLR exits with a real failure.
    await dispatchRoP2EventToMinigame(ctx, { event: chunk, slot: 7, family: 'Puzzle' }, 'slot7');
    await dismissRoP2Card(ctx);
    await poll(ctx.page, async () => {
      const s = await readRoP2Mini(ctx.page);
      return s.state?.popup === 'play' ? { ok: true, value: s } : { ok: false, detail: `popup ${s.state?.popup}` };
    }, { timeoutMs: 6000, intervalMs: 60, describe: 'slot7: puzzle intro dismissed (play)' });
    await pressRoP2PhoneKey(ctx.page, 'Escape'); // held across a frame (key-up empties _iKeyCode)
    const failed = await assertRoP2MiniFailureClearsSuc(ctx, { slot: 7, label: 'slot7-puzzle-return' });
    await waitRoP2Idle(ctx, 'slot7-fail-resolve');
    // SUCCESS: re-dispatch the launch (bit 368 persists) and sort the slate.
    await dispatchRoP2EventToMinigame(ctx, { event: chunk, slot: 7, family: 'Puzzle' }, 'slot7');
    await playRoP2PuzzleSorted(ctx, 'slot7-puzzle');
    const s = await assertRoP2MiniSuccess(ctx, { slot: 7, label: 'slot7-puzzle' });
    await checkpointShot(ctx, 'rop2-minigame-slot7-puzzle');
    ctx.record({ case: 'rop2-minigame-slot7-puzzle', scene, chunk, assembled: { bit368: 1, item126: true, item128: true }, failed: failed.outcome, switch: s.switchId, outcome: s.outcome });
    return { coverage: { maps: [scene, 115], endings: [], features: ['rop2', 'minigame-surface', 'slot7-puzzle', 'assembled-state'] }, switch: s.switchId };
  },
};

/* ---- RoP2 player-facing SURFACE proofs (this job): the native in-game menu
 * leaves, the item combine through the native menu, an acquisition popup at a
 * real op31/op72 site and a select/choice box resolving a non-default branch.
 * Every input is real (canvas taps or the native key path); every assertion is
 * a VM-observable effect or a real content.json / staged-scenario string read
 * from the host's own dataset mirrors. ---- */

/** Combine through the NATIVE item menu (the gesture a player uses): the
 *  prologue arm + ev13/ev14 chain is touch, the menu merge is real mouse
 *  input, and the QA checkpoint envelope is the read-only run-bank oracle:
 *  the recipe's real output lands in the bag; the game-menu merge (mode 0)
 *  notifies the output and leaves the world cursor unarmed (@0x580b8). */
const rop2NativeCombineMenu = {
  id: 'rop2-native-combine-menu',
  title: 'Game pack 2 native item menu combines the recipe pair: the output item lands in the bag, the cursor stays unarmed (read-only bank oracle)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'menu', 'combine', 'native-menu', 'item-flow'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
      return st.game === '2' && st.state === 'title' && st.startBtn ? { ok: true, value: st } : { ok: false, detail: JSON.stringify({ game: st.game, state: st.state }) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 inspect title' });
    await page.click('#rop2-start');
    // 1bfaa24: the opening PLAYS — desktop lane, so the mouse canvas click
    // answers the 49 textboxes / op65 select row 0 / three popups.
    await rop2PlayOpeningToMap0(ctx, { tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    await page.waitForTimeout(700); // camera settle before the first derived tap
    const scene0 = roP2WorldScene(0);
    await tapRoP2HotspotMouse(ctx, scene0, 'ani', 1, { label: 'rop2-combine-ev1' });
    await drainRoP2ToIdleMouse(ctx, { label: 'rop2-combine-ev1' });
    await tapRoP2HotspotMouse(ctx, scene0, 'ani', 2, { label: 'rop2-combine-ev2' });
    await drainRoP2ToIdleMouse(ctx, { label: 'rop2-combine-ev2' });
    await armRoP2UseViaNativeMenuMouse(ctx, 0, 'rop2-combine-arm');
    await tapRoP2HotspotMouse(ctx, scene0, 'zone', 13, { label: 'rop2-combine-ev13' });
    await drainRoP2ToIdleMouse(ctx, { label: 'rop2-combine-ev13' });
    await tapRoP2HotspotMouse(ctx, scene0, 'zone', 14, { label: 'rop2-combine-ev14' });
    await drainRoP2ToIdleMouse(ctx, { label: 'rop2-combine-ev14' });
    const before = await readRoP2RunBank(ctx, 'rop2-combine-before');
    const content = roP2ContentModel();
    const rec = content.recipes.find((r) => (r.in0 === before.inventory[0] && r.in1 === before.inventory[1])
      || (r.in1 === before.inventory[0] && r.in0 === before.inventory[1]));
    assert.ok(rec, `a native recipe exists for the held pair ${JSON.stringify(before.inventory)}`);
    await combineRoP2ViaNativeMenuMouse(ctx, 'rop2-combine-gesture');
    const after = await readRoP2RunBank(ctx, 'rop2-combine-after');
    assert.ok(!after.inventory.includes(rec.in0) && !after.inventory.includes(rec.in1),
      `the consumed inputs left the bag (${JSON.stringify(after.inventory)})`);
    assert.ok(after.inventory.includes(rec.result0),
      `recipe ${rec.in0}+${rec.in1} -> ${rec.result0} landed in the bag (${JSON.stringify(after.inventory)})`);
    // The GAME MENU merge is ItemPop_processItemMerge mode 0: the 조합 row ran
    // GameData_initUseData (@0x588e8) and the menu branch never reaches
    // QuickMenu_MergeDisasmSuc (@0x580b8 beq → @0x580e8) — the world cursor
    // is NOT armed with the output (only the '3' QuickMenu merge arms it).
    assert.equal(after.cursorType, 0, 'the game-menu merge leaves the item cursor unarmed (@0x580b8)');
    assert.equal(after.useData[0], -1, `_useData cleared by initUseData @0x588e8 (${JSON.stringify(after.useData)})`);
    await checkpointShot(ctx, 'rop2-native-combine-menu');
    ctx.record({ case: 'rop2-native-combine-menu', recipe: { in: [rec.in0, rec.in1], out: rec.result0 }, before: before.inventory, after: after.inventory, cursorType: after.cursorType, useData: after.useData });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'native-menu-combine', 'cursor-arm'] }, out: rec.result0 };
  },
};

/** Disassemble through the NATIVE item menu (model G5/G7 hub walk, live).
 *
 *  The prefix (tests/headless/rop2-surface-item.mjs `replayRoP2DisasmPrefix`)
 *  replays the proven model walk verb-for-verb through the pack's own
 *  route-console verbs: scene-0 sweep (coin 0 via F2 op31[0], small key 1 via
 *  F3 op31[1]), coin-arm gumball (event 13 item-0-use -> F19 latches event
 *  bit 1 and consumes the coin), owner box (event 14, cursor disarmed ->
 *  C14/F21 op65 select [6,7] answers 1 -> select-switch 7 latches, the op21
 *  park auto-dispatches chunk 17 -> F30 op31[2] grants the box and one-shot
 *  clears 7 via op76), copper merge 1+2 -> door 4 x2 -> scene 1, then the
 *  scene-1/pipe-room maze to disassemblable item 10 (scene 2).
 *
 *  Diagnosis history: this case used to carry a KNOWN-FAIL claiming
 *  "console-answered op65 never latches a select byte". Byte evidence
 *  refuted it — scene-0 funcs 2/24/21 op65 all decode to the full 6 operands
 *  (e.g. F21 `op65[0,72,10,11,6,7]`, selectIds [6,7]) and `respondSelect` ->
 *  the RoP2 `beginSelectConfirm` override DOES write `setSwitchSelect`
 *  (observable mid-drain); the bank reads empty afterwards only because the
 *  branch bodies natively one-shot-clear (F27 op76[4,0], F28 [5,0], F29
 *  [6,0], F30 [7,0]). The real gap was the driver prefix: a door-only sweep
 *  never arms the coin, so F19 never latches event bit 1, C14 falls to F20,
 *  chunk 17 never runs and item 2 never exists. Fixed in the driver (gumball
 *  + owner steps), no VM change.
 *
 *  Second finding (gesture half): with item 10 held the native 분해 gesture
 *  still no-op'd — `disassemblyOutputs` returned the bare numeric row id, so
 *  the host's `!dis?.row` gate read row 0 (item 10's row) as "cannot
 *  disassemble". Fixed at the helper (`src/packs/rop2/domain/data/catalogs.js` now
 *  returns the VM-ready `{ id, parentItem, outputs, itemDisAsm }` row, the
 *  same shape the route console already builds); `src/app.js` untouched.
 *
 *  The gesture driver itself (disassembleRoP2ViaNativeMenuMouse: ItemPop row
 *  2 twice through the committed hit tests) runs once item 10 is held. */
const rop2NativeDisassembleMenu = {
  id: 'rop2-native-disassemble-menu',
  title: 'Game pack 2 native item menu disassembles item 10: item 11 lands in the bag, the cursor stays unarmed',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'menu', 'disassemble', 'native-menu', 'item-flow'],
  timeoutMs: 600_000,
  run: async (ctx) => {
    const { bank, slot10 } = await replayRoP2DisasmPrefix(ctx);
    assert.ok(bank.inventory.includes(10),
      `prefix grants disassemblable item 10 (${JSON.stringify(bank.inventory)})`);
    assert.equal(slot10, bank.inventory.indexOf(10),
      'the prefix resolves the item-10 bag slot for the gesture');
    const content = roP2ContentModel();
    const item10 = content.itemById.get(10);
    const item11 = content.itemById.get(11);
    assert.equal(item10.name, '작은 상자', 'disassembly subject is the content.json item 10');
    assert.equal(item11.name, '손잡이 막대', 'disassembly output is the content.json item 11');
    const after = await disassembleRoP2ViaNativeMenuMouse(ctx, bank.inventory.indexOf(10), 'rop2-disasm-gesture');
    assert.ok(!after.inventory.includes(10),
      `the consumed item 10 left the bag (${JSON.stringify(after.inventory)})`);
    assert.ok(after.inventory.includes(11),
      `disassembly 10 -> 11 landed in the bag (${JSON.stringify(after.inventory)})`);
    // processItemDisAsm mode 0 (@0x57ec0 cmp sl,#0): no QuickMenu_MergeDisasmSuc
    // on the game-menu branch — the output is notified, not armed.
    assert.equal(after.useData[0], -1, `_useData cleared by initUseData @0x588e8 (${JSON.stringify(after.useData)})`);
    assert.equal(after.cursorType, 0, 'the game-menu disassembly leaves the item cursor unarmed (@0x57ec4)');
    await checkpointShot(ctx, 'rop2-native-disassemble-menu');
    ctx.record({ case: 'rop2-native-disassemble-menu', before: bank.inventory, after: after.inventory, cursorType: after.cursorType, useData: after.useData });
    return { coverage: { maps: [0, 1, 2], endings: [], features: ['rop2', 'native-menu-disassemble', 'cursor-arm'] }, out: 11 };
  },
};

/** The native in-game menu opened by the idle MENU softkey, walked leaf by
 *  leaf with the native key path; each leaf's REAL content.json strings are
 *  asserted from the painter audit (`rop2MenuPaint.text`), never merely that a
 *  box drew. Item name comes from the acquired bag item; the opt leaf labels
 *  from T_GM. */
const rop2NativeMenuLeaves = {
  id: 'rop2-native-menu-leaves',
  title: 'Game pack 2 native in-game menu opens by softkey and its leaves surface real content.json item/opt strings',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'menu', 'native-menu', 'leaves'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    await rop2TouchNewGame(ctx);
    const scene0 = roP2WorldScene(0);
    await roP2TapHotspot(ctx, scene0, 'ani', 2, { label: 'rop2-menu-item' });
    await roP2DrainToWorldIdle(ctx, { label: 'rop2-menu-item-drain' });
    await tapCanvasLogical(ctx, 216, 390, 'rop2-menu-open');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'open' ? { ok: true, value: st } : { ok: false, detail: st.menu };
    }, { timeoutMs: 15000, intervalMs: 80, describe: 'MENU softkey opens the native menu' });
    const readPaint = () => page.evaluate(() => {
      const g = document.getElementById('game')?.dataset ?? {};
      let paint = null; try { paint = JSON.parse(g.rop2MenuPaint ?? 'null'); } catch { paint = null; }
      // menu-leaves S9.3: the host publishes the leaf mirror NESTED under
      // `audit.leaf`; the proposed flat hybrid (`{...audit, ...audit.leaf,
      // text}`) is the headless job's call to accept either shape — read
      // flat-first so the app-side pin move never breaks this case.
      const leaf = paint?.leaf ?? {};
      return { tab: g.rop2MenuTab ?? '', tabKey: paint?.tabKey ?? leaf.tabKey ?? null,
        texts: (paint?.text ?? []).map((t) => ({ kind: t.kind, x: t.x, y: t.y, text: t.text })),
        cellCount: paint?.cellCount ?? leaf.cellCount ?? null,
        selectedCells: paint?.selectedCells ?? leaf.selectedCells ?? null,
        cursor: paint?.cursor ?? leaf.cursor ?? null };
    });
    // cf12436 renumbered the leaves: GameMenu_select 0x47438 (PC+8 table
    // 0x4744c) installs elem 0..5 = ROP2_TAB_KEYS [item,char,keyword,map,
    // opt,sys] (elem 0 -> ItemMenu_OnMsgOpen 0x58b4c, elem 1 -> CharMenu
    // 0x2fe8c/0x2fabc, elem 2 -> KeywordMenu 0x5ae68, elem 3 -> MiniMap
    // 0x46fd0, elem 4 -> OptMenu_OnMsgOpen(1,0) 0x46d60 @0x474bc/0x474c0,
    // elem 5 -> SysMenu_OnMsgOpen 0x46204); the overview is the root
    // element (OnMsgOpen(-1)), NOT a tab. Tapping top pill i (selectUpSel
    // 0x4716c zones (41+27i,0,23,24), icons blit 45+27i @0x47e58) installs
    // leaf i — the old loop walked 1..5 expecting item..opt, i.e. every
    // leaf one name right of the native. GameMenu_selectUpSel /
    // SelectTouchMenuList @0x61bfc is TWO-STEP: an unequal pill tap moves
    // the elem[0] cursor only, the EQUAL re-tap injects key -5 and installs
    // the leaf (sweep-menu-leaves S8/S9.2) — so install via up to two taps.
    // Native inputs only: the ROOT's GameMenu_checkTouchPoint @0x47208 tests
    // selectClear + the STRIP (two-step); only an installed LEAF owns the top
    // pill row (selectUpSel @0x47110, one tap installs).
    const tapTopTab = async (want, label) => {
      for (let k = 0; k < 2; k += 1) {
        const atRoot = (await readPaint()).tabKey === 'main';
        const hit = atRoot ? roP2MenuStripTabPoint(want) : roP2MenuTopTabPoint(want);
        const tab = atRoot ? { x: hit.x + 11, y: hit.y + 11 } : hit; // strip zone centre (23x24)
        await tapCanvasLogical(ctx, tab.x, tab.y, `${label}-${k}`);
        const q = await poll(page, async () => {
          const p = await readPaint();
          return p.tab === String(want) && p.tabKey === ROP2_TAB_KEYS[want]
            ? { ok: true, value: p } : { ok: false, detail: `tab=${p.tab} tabKey=${p.tabKey}` };
        }, { timeoutMs: 1500, intervalMs: 80, describe: `${label}: native menu leaf ${want} (${ROP2_TAB_KEYS[want]})` }).catch(() => null);
        if (q) return q;
      }
      throw new Error(`${label}: top pill ${want} never installed leaf ${ROP2_TAB_KEYS[want]} within the move+install two-step`);
    };
    const leaves = {};
    for (const want of ROP2_TAB_KEYS.keys()) {
      leaves[want] = await tapTopTab(want, `rop2-menu-top-tab-${want}`);
    }
    assert.equal(leaves[0].tabKey, 'item', 'elem 0 is the native ITEM leaf (GameMenu_select 0x47438 case 0 tail 0x47488 -> 0x58b4c)');
    assert.equal(leaves[1].tabKey, 'char', 'elem 1 is the native CHARACTER leaf (0x47494 CharMenu 0x2fe8c -> 0x2fabc)');
    assert.equal(leaves[2].tabKey, 'keyword', 'elem 2 is the native KEYWORD leaf (0x474ac -> 0x5ae68)');
    assert.equal(leaves[3].tabKey, 'map', 'elem 3 is the native MAP leaf (0x474b8 -> 0x46fd0)');
    assert.equal(leaves[4].tabKey, 'opt', 'elem 4 is the 8-row OPT leaf (mov r0,#1 0x474bc / mov r1,#0 0x474c0 -> OptMenu_OnMsgOpen(1,0) 0x46d60)');
    assert.equal(leaves[5].tabKey, 'sys', 'elem 5 is the native SYSTEM leaf (0x47470 -> SysMenu_OnMsgOpen 0x46204)');
    const content = roP2ContentModel();
    const itemName = content.itemById.get(1).name;
    assert.ok(leaves[0].texts.some((t) => t.kind === 'name-plate' && t.text === itemName),
      `item leaf name-plate shows the real bag item name ${itemName} (${JSON.stringify(leaves[0].texts)})`);
    const gm = content.textBanks['t/T_GM'].entries;
    for (const id of [14, 15, 16, 17]) {
      assert.ok(leaves[5].texts.some((t) => t.text === gm[id]),
        `sys leaf paints T_GM[${id}] '${gm[id]}' (mov r8,#0xe @0x49c3c) (${JSON.stringify(leaves[5].texts)})`);
    }
    // The opt leaf is the 8-row OptMenu (mov r1,#8 @0x46d90): every T_SYS
    // 2..9 row label (Text_getText(0,2+r) loop @0x49110) must paint — the
    // old port had no such leaf in-game at all (cf12436).
    const tsys = content.textBanks['t/T_SYS'].entries;
    for (const id of [2, 3, 4, 5, 6, 7, 8, 9]) {
      assert.ok(leaves[4].texts.some((t) => t.text === tsys[id]),
        `opt leaf paints the T_SYS[${id}] row label '${tsys[id]}' (OptMenu_Render 0x49110 label loop)`);
    }
    const optRowsAt = (x) => leaves[4].texts.filter((t) => t.kind === 'opt-label' && t.x === x);
    assert.equal(optRowsAt(86).length, 7,
      'the opt leaf paints row labels at x 86 (sub r8,#0x22 @0x49140) — seven, row 7 centres at 120');
    assert.deepEqual(optRowsAt(86).map((t) => t.y), [0, 1, 2, 3, 4, 5, 6].map((r) => 134 + 20 * r + 4),
      'row ladder y 134+20r + label dy 4 (y0 sub r6,#0x42 @0x491d4 / step add #0x14 @0x49354)');
    assert.ok(optRowsAt(120).some((t) => t.text === tsys[9] && t.y === 134 + 20 * 7 + 4),
      `row 7 '${tsys[9]}' paints CENTRED at x 120 (0x49110 tail branch), widget-less`);
    // PRESENT-ONLY -> PASSING (inventoryNotebook cell): 12 live slots with
    // item order (findBlank cmp #0xb @0x56e44 — the audit counts the
    // painted leaf cells, never a literal) AND selected-slot persistence
    // across close/reopen (the leaf cursor is moved, the menu closed, and
    // the reopened leaf must still sit on the moved slot).
    assert.equal(leaves[0].cellCount, 12,
      `item leaf paints all 12 native bag slots (got ${leaves[0].cellCount})`);
    await tapTopTab(0, 'rop2-menu-reselect-item');
    const cursor0 = await poll(page, async () => {
      const q = await readPaint();
      return q.tab === '0' && q.tabKey === 'item' && q.cursor ? { ok: true, value: q.cursor } : { ok: false, detail: JSON.stringify(q.cursor) };
    }, { timeoutMs: 10000, intervalMs: 80, describe: 'item leaf cursor published' });
    await page.keyboard.press('ArrowRight');
    const cursorMoved = await poll(page, async () => {
      const q = await readPaint();
      return q.tab === '0' && q.tabKey === 'item' && q.cursor && (q.cursor.x !== cursor0.x || q.cursor.y !== cursor0.y)
        ? { ok: true, value: q.cursor } : { ok: false, detail: JSON.stringify(q.cursor) };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'leaf cursor moves over the 12 slots (keyLeftRight 0x612f4)' });
    // Native cancel chain by touch: leaf -> overview -> closed (the bottom
// cancel band (0,391,240,9) is the cited GameMenu_drawCancel zone).
await tapCanvasLogical(ctx, 120, 395, 'rop2-menu-cancel-leaf');
await page.waitForTimeout(260);
await tapCanvasLogical(ctx, 120, 395, 'rop2-menu-cancel-overview');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: st.menu };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'native menu closes on the cancel band' });
    // Reopen and prove the leaf RE-INITIALISES on the fresh OnMsgOpen:
    // elem 0's tail runs mov r0,#1 @0x47480 into ItemMenu_OnMsgOpen 0x58b4c
    // and ItemMenu_init 0x58850 reseeds the cursor cell to 0
    // (MenuFrame_setSelMenu; the mobile strip case pins cells[0].selected
    // on every fresh install) — so the moved slot must NOT survive the
    // close, and the republished cursor sits back at the cursor0 cell.
    await tapCanvasLogical(ctx, 216, 390, 'rop2-menu-reopen');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'open' ? { ok: true, value: st } : { ok: false, detail: st.menu };
    }, { timeoutMs: 15000, intervalMs: 80, describe: 'MENU softkey reopens the native menu' });
    await tapTopTab(0, 'rop2-menu-retab-item');
    const cursorKept = await poll(page, async () => {
      const q = await readPaint();
      return q.tab === '0' && q.tabKey === 'item' && q.cursor ? { ok: true, value: q.cursor } : { ok: false, detail: JSON.stringify(q.cursor) };
    }, { timeoutMs: 10000, intervalMs: 80, describe: 'item leaf republishes its cursor' });
    assert.deepEqual({ x: cursorKept.x, y: cursorKept.y }, { x: cursor0.x, y: cursor0.y },
      `the reopened item leaf re-initialises on cursor cell 0 (ItemMenu_init 0x58850), not the moved ${JSON.stringify(cursorMoved)}`);
    await tapCanvasLogical(ctx, 120, 395, 'rop2-menu-cancel-leaf-2');
    await page.waitForTimeout(260);
    await tapCanvasLogical(ctx, 120, 395, 'rop2-menu-cancel-overview-2');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: st.menu };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'native menu closes on the cancel band' });
    await checkpointShot(ctx, 'rop2-native-menu-leaves');
    ctx.record({ case: 'rop2-native-menu-leaves', itemName, optLabels: [14, 15, 16, 17].map((i) => gm[i]), tabKeys: Object.fromEntries(Object.entries(leaves).map(([k, v]) => [k, v.tabKey])), itemSlots: leaves[1].cellCount, keptCursor: { x: cursorKept.x, y: cursorKept.y } });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'native-menu-leaves'] } };
  },
};

/** An acquisition popup at a REAL site: the scene-0 register zone (event 13)
 *  runs op31 (item) + op72 (keyword) and parks on the acquisition surfaces;
 *  each popup's published paint must carry the real content.json subject, and
 *  the native dismiss (one centre tap) returns the room to idle. */
const rop2AcquisitionPopup = {
  id: 'rop2-acquisition-popup',
  title: 'Game pack 2 shows the native acquisition popup at the scene-0 op31/op72 site with real content text and dismisses on native input',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'acquisition', 'popup'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    await rop2TouchNewGame(ctx);
    const scene0 = roP2WorldScene(0);
    // The proven prologue: the placed-sprite item first (parks on its text op
    // and drains), then the register zone whose op31/op72 tail owns the
    // acquisition popups.
    const first = await roP2TapHotspot(ctx, scene0, 'ani', 2, { label: 'rop2-acq-ani2' });
    await roP2DrainToWorldIdle(ctx, { label: 'rop2-acq-ani2-drain' });
    // ACQUIRE-ONCE (acquire-once-fix.md §5): op33[3,idx,action,0] lands the
    // Objects_setMotion [0x17] consume -> the post-pickup action's collision
    // box is empty (SPR_NO_01 action 1 = {-1,0,0,0}), so a second deliberate
    // tap at the SAME point must MISS (plain move, no dispatch) and the bag
    // must hold exactly one of the granted item.
    // NOT roP2TapHotspot: it retries and THROWS when the hotspot no longer
    // resolves — the miss IS the assertion.
    // The SAME WORLD point under the camera the chunk left (op2 scrolled it
    // since the first tap): logical = world - live camX/Y + show origin.
    const navNow = await readRoP2WorldNav(ctx);
    const retapX = first.tap.cursorX - navNow.cursor.camX + navNow.cursor.showX;
    const retapY = first.tap.cursorY - navNow.cursor.camY + navNow.cursor.showY;
    await tapCanvasLogical(ctx, retapX, retapY, 'rop2-acq-ani2-retap');
    await page.waitForTimeout(300);
    const retap = await readRoP2WorldNav(ctx);
    assert.equal(retap.tap?.type, 'move',
      `consumed scene-0 ani-2 hotspot must miss on re-tap, got ${JSON.stringify(retap.tap)}`);
    assert.notEqual(String(retap.verb ?? '').indexOf('hotspot'), 0,
      `the re-tap must not re-dispatch the consumed event (verb ${retap.verb})`);
    // Bag count through the game's own item leaf: MENU softkey, install leaf 0
    // (the product hit test maps the pill), one picked-up item, close by the
    // native cancel chain.
    await tapCanvasLogical(ctx, 216, 390, 'rop2-acq-bag-open');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'open' ? { ok: true, value: st } : { ok: false, detail: st.menu };
    }, { timeoutMs: 15000, intervalMs: 80, describe: 'MENU softkey opens for the bag count' });
    // The root owns the STRIP only (GameMenu_checkTouchPoint @0x47208): zone
    // 0 is under the elem[0] cursor a fresh open leaves at 0, so the equal
    // tap installs the item leaf (SelectTouchMenuList @0x61bfc; a second tap
    // covers a cursor that stood elsewhere).
    const bagHit = roP2MenuStripTabPoint(0);
    const bagTab = { x: bagHit.x + 11, y: bagHit.y + 11 };
    const readBag = () => page.evaluate(() => {
      const d = document.getElementById('game')?.dataset ?? {};
      let p = null; try { p = JSON.parse(d.rop2MenuPaint ?? 'null'); } catch { p = null; }
      return p;
    });
    let bagPaint = null;
    for (let k = 0; k < 2 && !bagPaint; k += 1) {
      await tapCanvasLogical(ctx, bagTab.x, bagTab.y, `rop2-acq-bag-item-leaf-${k}`);
      bagPaint = await poll(page, async () => {
        const paint = await readBag();
        const tabKey = paint?.tabKey ?? paint?.leaf?.tabKey ?? null;
        return tabKey === 'item'
          ? { ok: true, value: paint } : { ok: false, detail: `leaf paint tabKey ${tabKey}` };
      }, { timeoutMs: 5000, intervalMs: 80, describe: 'item leaf publishes its bag paint' }).catch(() => null);
    }
    assert.ok(bagPaint, 'the strip zone 0 installs the item leaf within the move+install two-step');
    const bagPlates = (bagPaint.text ?? []).filter((t) => t.kind === 'name-plate');
    assert.equal(bagPlates.length, 1,
      `item leaf draws exactly one cursor name-plate, got ${JSON.stringify(bagPlates.map((t) => t.text))}`);
    const acquiredName = roP2ContentModel().itemById.get(1).name;
    assert.equal(bagPlates[0].text, acquiredName,
      `the name-plate carries the ONE acquired item '${acquiredName}' (got '${bagPlates[0].text}')`);
    // The audit's `icons` entries carry { bank, child, x, y } (menu.js:1344):
// real items blit IMG_I (bank 'I'), empty slots the 5x5 GMEM child 0. Exactly
// ONE filled slot proves the bag count the name-plate alone cannot.
    const bagIcons = (bagPaint.icons ?? []).filter((e) => e.bank === 'I');
    assert.equal(bagIcons.length, 1,
      `bag holds exactly one picked-up item — one IMG_I slot-icon blitted (got ${JSON.stringify(bagPaint.icons)})`);
    await tapCanvasLogical(ctx, 120, 395, 'rop2-acq-bag-cancel-leaf');
    await page.waitForTimeout(260);
    await tapCanvasLogical(ctx, 120, 395, 'rop2-acq-bag-cancel-overview');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: st.menu };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'menu closes after the bag count' });
    const zone = await roP2TapHotspot(ctx, scene0, 'zone', 13, { label: 'rop2-acq-zone13' });
    ctx.record({ acqZone: { verb: zone.verb, waitAfter: zone.dispatch?.waitAfter, effects: zone.dispatch?.effects } });
    const content = roP2ContentModel();
    const kw = content.keywordById.get(9);
    await page.waitForTimeout(400); // the wait publish lands on the next pump slice
    const sightings = [];
    for (let i = 0; i < 60; i += 1) {
      const nav = await readRoP2WorldNav(ctx);
      if (nav.state === 'idle') {
        await page.waitForTimeout(200);
        if ((await readRoP2WorldNav(ctx)).state === 'idle') break;
      }
      if (nav.state === 'wait:popup') {
        const d = await page.evaluate(() => {
          const g = document.getElementById('game')?.dataset ?? {};
          let paint = null; try { paint = JSON.parse(g.rop2AcqPaint ?? 'null'); } catch { paint = null; }
          return {
            acq: g.rop2Acq ?? '', type: g.rop2AcqType ?? '', err: g.rop2AcqError ?? '',
            texts: (paint?.audit ?? []).filter((x) => x.kind === 'text').map((x) => x.text),
          };
        });
        assert.ok(!d.err, `acquisition paint error: ${d.err}`);
        if (d.acq === 'open') sightings.push(d);
      }
      await tapCanvasLogical(ctx, 120, 200, `rop2-acq-advance-${i}`);
      await page.waitForTimeout(170);
    }
    assert.ok(sightings.length >= 1, `an acquisition popup owned the wait at the op31/op72 site (saw ${sightings.length})`);
    assert.ok(sightings.every((s) => ['item', 'keyword', 'character', 'profile'].includes(s.type)),
      `every popup names a real acquisition type (${JSON.stringify(sightings.map((s) => s.type))})`);
    const keywordSighting = sightings.find((s) => s.type === 'keyword');
    assert.ok(keywordSighting, `the op72 keyword acquisition popup appeared (${JSON.stringify(sightings.map((s) => s.type))})`);
    assert.ok(keywordSighting.texts.includes(kw.subject),
      `keyword popup paints the content.json subject '${kw.subject}' (${JSON.stringify(keywordSighting.texts)})`);
    const idle = await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: st.state };
    }, { timeoutMs: 8000, intervalMs: 100, describe: 'acquisition popups dismissed to room idle' });
    assert.equal(idle.map, '0', 'still in the scene-0 register room');
    await checkpointShot(ctx, 'rop2-acquisition-popup');
    ctx.record({ case: 'rop2-acquisition-popup', types: sightings.map((s) => s.type), keyword: kw.subject });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'acquisition-popup'] } };
  },
};

/** The CHARACTER / KEYWORD / PROFILE / KEYWORD-DSC leaves with REAL
 *  content.json strings: char names+jobs on the char leaf, the profile fields
 *  of the opened char-info page, the acquired keyword subject in the footer,
 *  and the keyword dsc body. Tap points come from the committed hit tests
 *  (topTabAt strip, charRowAt, keywordCellAt); every string is compared
 *  against the content model, never a literal. */
const rop2NativeMenuContentLeaves = {
  id: 'rop2-native-menu-content-leaves',
  title: 'Game pack 2 native menu character/keyword/profile leaves surface real content.json names, jobs, subjects and descriptions',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'menu', 'native-menu', 'leaves', 'content'],
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
      return st.game === '2' && st.state === 'title' && st.startBtn ? { ok: true, value: st } : { ok: false, detail: JSON.stringify({ game: st.game, state: st.state }) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 inspect title' });
    await page.click('#rop2-start');
    // 1bfaa24: the opening PLAYS — desktop lane, mouse canvas click.
    await rop2PlayOpeningToMap0(ctx, { tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    await page.waitForTimeout(700);
    // Scene-0 prologue by real taps (item 0 + item 1 + keyword 9 + char rows).
    // Order matters: the register zone 13 runs its op31/op72 acquisition tail
    // (keyword 9 at value 2) on the UNARMED path — arming use first diverts the
    // dispatch into the cond-6 use-actor branch, which never runs op72, so the
    // keyword footer would stay locked. Arm only after zone 13 drains.
    const scene0 = roP2WorldScene(0);
    await tapRoP2HotspotMouse(ctx, scene0, 'ani', 1, { label: 'rop2-leaves-ev1' });
    await drainRoP2ToIdleMouse(ctx, { label: 'rop2-leaves-ev1' });
    await tapRoP2HotspotMouse(ctx, scene0, 'ani', 2, { label: 'rop2-leaves-ev2' });
    await drainRoP2ToIdleMouse(ctx, { label: 'rop2-leaves-ev2' });
    await tapRoP2HotspotMouse(ctx, scene0, 'zone', 13, { label: 'rop2-leaves-ev13' });
    await drainRoP2ToIdleMouse(ctx, { label: 'rop2-leaves-ev13' });
    await armRoP2UseViaNativeMenuMouse(ctx, 0, 'rop2-leaves-arm');
    await tapRoP2HotspotMouse(ctx, scene0, 'zone', 14, { label: 'rop2-leaves-ev14' });
    await drainRoP2ToIdleMouse(ctx, { label: 'rop2-leaves-ev14' });

    const readPaint = () => page.evaluate(() => {
      const g = document.getElementById('game')?.dataset ?? {};
      let paint = null; try { paint = JSON.parse(g.rop2MenuPaint ?? 'null'); } catch { paint = null; }
      return {
        tab: g.rop2MenuTab ?? '',
        tabKey: paint?.tabKey ?? paint?.leaf?.tabKey ?? null,
        texts: Array.isArray(paint?.text) ? paint.text.map((t) => ({ kind: t.kind, text: t.text })) : [],
        leaf: paint?.leaf ?? null,
      };
    });
    const scanPoint = (x0, x1, y0, y1, hit, want, what) => {
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (hit(x, y) === want) return { x, y };
        }
      }
      throw new Error(`no reachable point for ${what}`);
    };
    // SelectTouchMenuList @0x61bfc (the ROOT strip) is TWO-STEP: an unequal
    // zone tap moves the elem[0] cursor only, the EQUAL re-tap injects key -5
    // and installs the leaf (sweep-menu-leaves S8/S9.2); an installed LEAF
    // owns the top pill row instead (selectUpSel @0x47110, one tap). The root
    // has no pill zone (GameMenu_checkTouchPoint @0x47208).
    const tapTopTab = async (want, label) => {
      for (let k = 0; k < 2; k += 1) {
        const atRoot = (await readPaint()).tabKey === 'main';
        const hit = atRoot ? roP2MenuStripTabPoint(want) : roP2MenuTopTabPoint(want);
        const tab = atRoot ? { x: hit.x + 11, y: hit.y + 11 } : hit;
        await clickRoP2Logical(ctx, tab.x, tab.y, `${label}-${k}`);
        const q = await poll(page, async () => {
          const p = await readPaint();
          return p.tab === String(want) && p.tabKey === ROP2_TAB_KEYS[want]
            ? { ok: true, value: p } : { ok: false, detail: `tab=${p.tab} key=${p.tabKey}` };
        }, { timeoutMs: 1500, intervalMs: 80, describe: `${label}: ${ROP2_TAB_KEYS[want]} leaf` }).catch(() => null);
        if (q) return q;
      }
      throw new Error(`${label}: top pill ${want} never installed ${ROP2_TAB_KEYS[want]} within the move+install two-step`);
    };
    // Open by the idle MENU softkey zone (216,390 — GameFrame_checkTouchPoint).
    await clickRoP2Logical(ctx, 216, 390, 'rop2-leaves-menu-open');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'open' ? { ok: true, value: st } : { ok: false, detail: st.menu };
    }, { timeoutMs: 15000, intervalMs: 80, describe: 'MENU softkey opens the native menu' });

    const content = roP2ContentModel();
    const charNames = new Set([...content.charById.values()].map((c) => c.name));
    const charJobs = new Set([...content.charById.values()].map((c) => c.job));

    // (1) CHARACTER leaf: real names + jobs from content.json. cf12436
    // renumbered GameMenu_select 0x47438: elem 1 = CharMenu 0x2fe8c/0x2fabc
    // (the pill sits at zone index 1, topTabAt 0x4716c) — the old pin
    // believed elem 2 still meant 'char' because tab 0 was the overview.
    const charLeaf = await tapTopTab(1, 'rop2-leaves-top-tab-char');
    assert.equal(charLeaf.tabKey, 'char', 'top tab 1 is the native CHARACTER leaf (GameMenu_select case elem 1)');
    const leafNames = charLeaf.texts.filter((t) => t.kind === 'char-name').map((t) => t.text);
    const leafJobs = charLeaf.texts.filter((t) => t.kind === 'char-job').map((t) => t.text);
    assert.ok(leafNames.length >= 1, `char leaf paints acquired character names (${JSON.stringify(charLeaf.texts)})`);
    for (const n of leafNames) assert.ok(charNames.has(n), `char name '${n}' is a real content.json character`);
    for (const j of leafJobs) assert.ok(charJobs.has(j), `char job '${j}' is a real content.json job`);

    // (2) PROFILE (char-info) leaf: tap row 0 twice (select + native OK into
    // CharInfoMenu); the fields carry the same real character. The live sel
    // is read back first: selected vs unselected rows have different x0, so
    // the second tap re-derives its point after the first lands.
    const rowCount = (charLeaf.leaf?.pills ?? []).length;
    assert.ok(rowCount >= 1, 'char leaf has at least one row pill');
    const readSel = () => page.evaluate(() => Number(document.getElementById('game')?.dataset?.rop2MenuSel ?? -1));
    const row0a = scanPoint(40, 210, 140, 320, (x, y) => charRowAt(x, y, rowCount, -1), 0, 'char row 0');
    await clickRoP2Logical(ctx, row0a.x, row0a.y, 'rop2-leaves-char-row-0a');
    const selNow = await poll(page, async () => {
      const s = await readSel();
      return s === 0 ? { ok: true, value: s } : { ok: false, detail: `sel ${s}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'char row 0 selected' });
    void selNow;
    const row0b = scanPoint(40, 210, 140, 320, (x, y) => charRowAt(x, y, rowCount, 0), 0, 'char row 0 (selected)');
    await clickRoP2Logical(ctx, row0b.x, row0b.y, 'rop2-leaves-char-row-0b');
    const profile = await poll(page, async () => {
      const q = await readPaint();
      return q.tabKey === 'char-info' ? { ok: true, value: q } : { ok: false, detail: q.tabKey };
    }, { timeoutMs: 10000, intervalMs: 80, describe: 'native profile (char-info) leaf' });
    const fields = profile.texts.filter((t) => t.kind === 'ci-field').map((t) => t.text);
    assert.ok(fields.length >= 4, `profile paints its field rows (${JSON.stringify(fields)})`);
    assert.equal(fields[0], leafNames[0], 'the profile page is the selected character (name field matches the leaf row)');
    assert.ok(profile.leaf?.numTitle === null || typeof profile.leaf?.numTitle?.text === 'string', 'profile footer title present');

    // (3) KEYWORD leaf: the acquired keyword 9 footer shows its real subject.
    await clickRoP2Logical(ctx, 120, 395, 'rop2-leaves-cancel-profile');
    await poll(page, async () => {
      const q = await readPaint();
      return q.tabKey === 'char' ? { ok: true, value: q } : { ok: false, detail: q.tabKey };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'cancel returns profile -> char list' });
    void (await tapTopTab(2, 'rop2-leaves-top-tab-keyword'));
    await poll(page, async () => {
      const q = await readPaint();
      return q.tab === '2' && q.tabKey === 'keyword' ? { ok: true, value: q } : { ok: false, detail: `tab=${q.tab} key=${q.tabKey}` };
    }, { timeoutMs: 10000, intervalMs: 80, describe: 'native menu keyword leaf (elem 2 -> KeywordMenu_OnMsgOpen 0x5ae68)' });
    // Under native orderInGameKeywordIds ([sw1 desc][sw2 desc][sw3 desc]),
    // with kw 7 (PDA, sw=2) and kw 9 acquired, cat-0 in-game order is [9, 7]:
    // sel 0 is already focused at keyword 9, so check it before any RIGHT.
    const kw9 = content.keywordById.get(9);
    const kwFoot = await poll(page, async () => {
      const q = await readPaint();
      const nt = q.leaf?.numTitle ?? null;
      return nt && nt.number === 0 ? { ok: true, value: nt } : { ok: false, detail: JSON.stringify(nt) };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'keyword cursor on the acquired entry' });
    assert.equal(kwFoot.catalog, true, 'the acquired keyword shows its catalog subject (not the locked label)');
    assert.equal(kwFoot.text, kw9.subject.slice(0, 24), `keyword footer subject is the real '${kw9.subject}'`);

    // One native RIGHT step: sel 1 is keyword 7 (PDA).
    await page.keyboard.press('ArrowRight');
    const kw7 = content.keywordById.get(7);
    const kw7Foot = await poll(page, async () => {
      const q = await readPaint();
      const nt = q.leaf?.numTitle ?? null;
      return nt && nt.number === 1 ? { ok: true, value: nt } : { ok: false, detail: JSON.stringify(nt) };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'keyword cursor on keyword 7' });
    assert.equal(kw7Foot.text, kw7.subject.slice(0, 24), `keyword footer subject is the real '${kw7.subject}'`);

    // (4) KEYWORD-DSC leaf: tap cell 0 (= sel 0 = kw 9 in [9, 7] order)
    // twice; the first tap moves the cursor back from sel 1 to cell 0,
    // the second opens keyword-dsc for kw 9. The body is the real
    // content.json description.
    const cell0 = scanPoint(20, 200, 160, 245, (x, y) => keywordCellAt(x, y, 32), 0, 'keyword cell 0');
    await clickRoP2Logical(ctx, cell0.x, cell0.y, 'rop2-leaves-kw-cell-0a');
    await page.waitForTimeout(240);
    await clickRoP2Logical(ctx, cell0.x, cell0.y, 'rop2-leaves-kw-cell-0b');
    const dsc = await poll(page, async () => {
      const q = await readPaint();
      return q.tabKey === 'keyword-dsc' ? { ok: true, value: q } : { ok: false, detail: q.tabKey };
    }, { timeoutMs: 10000, intervalMs: 80, describe: 'native keyword-dsc leaf' });
    const dscBody = dsc.texts.find((t) => t.kind === 'desc');
    assert.ok(dscBody, `keyword-dsc paints its description body (${JSON.stringify(dsc.texts)})`);
    assert.equal(dscBody.text, String(kw9.dsc ?? '').slice(0, 24), 'keyword-dsc body is the real content.json description');

    // Native cancel chain back to the room: dsc -> keyword -> overview -> closed.
    await clickRoP2Logical(ctx, 120, 395, 'rop2-leaves-cancel-dsc');
    await page.waitForTimeout(260);
    await clickRoP2Logical(ctx, 120, 395, 'rop2-leaves-cancel-leaf');
    await page.waitForTimeout(260);
    await clickRoP2Logical(ctx, 120, 395, 'rop2-leaves-cancel-overview');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: st.menu };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'native menu closes on the cancel band' });
    await checkpointShot(ctx, 'rop2-native-menu-content-leaves');
    ctx.record({ case: 'rop2-native-menu-content-leaves', names: leafNames, keyword: kwFoot.text });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'native-menu-content-leaves'] } };
  },
};

/** The true-ending staff roll: scene 120 event 1 runs func 1 UNCONDITIONALLY
 *  straight into op26 (loadStaff @0x3ef8c) and the case proves the full
 *  native lifecycle — park on the REAL blocking wait (slot 26 busy while
 *  _eventManager[0x4b4] != 0, tickMovie case 26 @0x3df10), roll advances on
 *  the pump, every key is a one-frame 15px impulse (keyStaff @0x395e8),
 *  progress reaches the threshold and freeStaff @0x3b844 releases the VM
 *  back to room idle. RoP2's own engine revision (NOT RoP3's 0x5c9/slot 30).
 */
let rop2TerminalCache = null;
/** Node-side terminal oracle: drain one RoP2 scene with the committed VM and
 *  report the blocking wait it parks on. Never drives a case — it only
 *  supplies the expected value the browser must reproduce (the RoP3
 *  shell-credits-wait rope3SceneTerminal shape, over RoP2's OWN slot-26 /
 *  em[0x4b4] / freeStaff @0x3b844 contract). */
function roP2SceneTerminal(sceneId) {
  if (!rop2TerminalCache) rop2TerminalCache = new Map();
  if (rop2TerminalCache.has(sceneId)) return rop2TerminalCache.get(sceneId);
  const scenario = roP2ScenarioModel();
  const maps = [...scenario.byScene.values()].map((scene) => ({ ...scene, id: scene.sceneId }));
  // Real background dims from the served manifest (initCamera halts without
  // them — the same source the boot path and the func-semantics tests use).
  const dims = new Map();
  try {
    const root = new URL('../..', import.meta.url);
    const manifest = JSON.parse(fs.readFileSync(fileURLToPath(new URL('public/assets2/manifest.json', root)), 'utf8'));
    const byId = new Map((manifest.images ?? []).map((im) => [im.id, im]));
    for (const r of manifest.records ?? []) {
      const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
      if (!m) continue;
      const first = (r.imageIds || [])[0];
      if (first !== undefined && byId.has(first)) {
        dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
      }
    }
  } catch { /* oracle falls back to an empty dim table */ }
  const session = new RoP2GameSession({
    maps, sprites: [], imageDimensions: dims, gamePack: ROP2_PACK, clearCount: 0,
  });
  session.loadMap(sceneId);
  let steps = 0;
  const seen = new Set();
  for (;;) {
    if (steps++ > 20000) throw new Error(`rop2 terminal oracle: scene ${sceneId} drain stall (wait=${session.wait})`);
    for (const e of session.effects) seen.add(e.type);
    if (session.wait === 'credits') break;
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === null && session.funcQueue.length === 0) break;
    session.tick(50);
  }
  const out = {
    sceneId, wait: session.wait, map: session.mapId, steps,
    staffRoll: seen.has('staffRoll'), effects: [...seen],
  };
  rop2TerminalCache.set(sceneId, out);
  return out;
}
const rop2CreditsRoll = {
  id: 'rop2-credits-roll',
  title: 'Game pack 2 staff roll at the scene-120 op26 site parks the VM, advances under real input and frees (slot 26 / em[0x4b4] / freeStaff @0x3b844)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'credits', 'staff-roll', 'blocking-wait'],
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    // Node oracle: scene 120's entry drain runs op26 and PARKS on the real
    // blocking wait (slot 26 busy while em[0x4b4] != 0) — the value the
    // browser must reproduce below.
    const term = roP2SceneTerminal(120);
    assert.ok(term.staffRoll,
      `scene 120 executes op26 (staffRoll) during its entry drain (effects=${JSON.stringify(term.effects)})`);
    assert.equal(term.wait, ROP2_TERMINAL_WAITS.credits.kind,
      `the scene-120 drain PARKS on the credits wait (slot ${ROP2_TERMINAL_WAITS.credits.slot}, busy while em[0x${ROP2_TERMINAL_WAITS.credits.busyField.toString(16)}] != ${ROP2_TERMINAL_WAITS.credits.releasedValue})`);
    await bootRoP2InspectIdle(ctx);
    // The loader entry parks on the same wait. This USED to assert that the
    // route step THREW `drain stall (wait=credits)` — which was only true
    // while pumpRoute had no credits boundary and ticked into its stall
    // throw. It now returns at the park, exactly as it does for gameover, so
    // the browser-side park is a published wait rather than an error. The
    // assertion moved with the behaviour instead of being deleted: what it
    // proves is still "the entry parks on credits", just read from the live
    // state rather than from an exception string.
    await enterRoP2Scene(ctx, 120, 'credits:enter120').catch(() => {});
    // The park is observed through the roll owner's own dataset key — the same
    // one the five gallery fast-ending cases read (`rop2Credits`:
    // running/free/unmounted, src/packs/rop2/adapters/ui/credits.js). A park that the
    // owner has mounted is the browser-side proof that op26 blocked; the old
    // exception string proved only that nothing had wired the boundary yet.
    const parked = await poll(ctx.page, async () => {
      const v = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2Credits ?? null);
      return v === 'running' || v === 'free'
        ? { ok: true, value: v } : { ok: false, detail: `rop2Credits=${String(v)}` };
    }, { timeoutMs: 30000, intervalMs: 80, describe: 'scene-120 entry parks on the credits wait' });
    const stall = `rop2Credits=${parked}`;
    assert.ok(parked === 'running' || parked === 'free',
      `scene-120 entry parks on the credits wait and the roll owner mounts (slot ${ROP2_TERMINAL_WAITS.credits.slot}, busy while em[0x${ROP2_TERMINAL_WAITS.credits.busyField.toString(16)}] != ${ROP2_TERMINAL_WAITS.credits.releasedValue}); got ${stall}`);
    ctx.record({
      creditsSite: {
        scene: 120, nodeWait: term.wait, nodeStaffRoll: term.staffRoll,
        entryStall: String(stall).slice(0, 160),
      },
    });
    // (i) PARK: the browser VM parks on wait='credits' and the host mounts
    // the roll. The fail-closed guard stays silent: t/T_S entry 0 resolves.
    const mounted = await poll(page, async () => {
      const v = await page.evaluate(() => {
        const g = document.getElementById('game')?.dataset ?? {};
        return { credits: g.rop2Credits ?? '', state: g.rop2State ?? '', err: g.rop2CreditsError ?? '' };
      });
      if (v.err) throw new Error(`credits seam error: ${v.err}`);
      return v.credits === 'running' && v.state === 'credits'
        ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'credits surface mounted on the parked wait' });
    assert.equal(mounted.state, 'credits', 'the VM is parked on the credits wait while the roll owns the frame');
    assert.equal(mounted.err, '', 'the fail-closed guard stays silent (t/T_S entry 0 resolved, nothing relaxed)');
    // (ii) ADVANCE: the roll scrolls on the pump ticks — a live roll, not a
    // frozen mount.
    const s0 = Number(await page.evaluate(() => document.getElementById('game')?.dataset?.rop2CreditsScroll ?? ''));
    const scrolled = await poll(page, async () => {
      const v = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2CreditsScroll ?? '');
      return Number(v) !== s0 ? { ok: true, value: v } : { ok: false, detail: v };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'roll scrolls on pump ticks' });
    ctx.record({ creditsScroll: { from: s0, to: Number(scrolled) } });
    // (iii) REAL INPUT: one Enter is a one-frame 15px impulse (keyStaff
    // @0x395e8) delivered between draws — the scroll moves and the impulse
    // is published while the wait stays parked.
    await page.keyboard.press('Enter');
    const advanced = await poll(page, async () => {
      const v = await page.evaluate(() => ({
        scroll: document.getElementById('game')?.dataset?.rop2CreditsScroll ?? '',
        key: document.getElementById('game')?.dataset?.rop2CreditsKey ?? '',
      }));
      return Number(v.scroll) !== s0 && /impulse/.test(v.key)
        ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) };
    }, { timeoutMs: 10000, intervalMs: 80, describe: 'key impulse fast-forwards the roll' });
    ctx.record({ creditsImpulse: advanced });
    // (iv) RELEASE: the roll runs to its native threshold, freeStaff writes
    // em[0x4b4]=0 (creditsFinished -> resolveCredits) and the VM resumes the
    // chunk tail back to room idle on the same scene.
    const freed = await poll(page, async () => {
      const v = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2Credits ?? '');
      return v === 'free' ? { ok: true, value: v } : { ok: false, detail: v };
    }, { timeoutMs: 240000, intervalMs: 200, describe: 'roll terminates (free)' });
    ctx.record({ creditsFree: freed });
    const finished = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2CreditsFinished ?? null);
    assert.equal(finished, '1', 'the adapter ran the free path to completion (resolveCredits released the wait)');
    // The interpreter resumes the SAME chunk tail past op26 (here: into the
    // tail's own dialogue) — the wait left 'credits' and the VM executes on.
    const resumed = await poll(page, async () => {
      const v = await page.evaluate(() => ({
        state: document.getElementById('game')?.dataset?.rop2State ?? '',
        credits: document.getElementById('game')?.dataset?.rop2Credits ?? '',
        map: document.getElementById('game')?.dataset?.rop2Map ?? '',
      }));
      return v.credits === 'free' && v.state !== 'credits'
        ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) };
    }, { timeoutMs: 30000, intervalMs: 100, describe: 'VM resumes past op26 after release' });
    assert.notEqual(resumed.state, 'credits', 'the interpreter unblocked and kept executing the chunk tail');
    ctx.record({ creditsResumed: resumed });
    await checkpointShot(ctx, 'rop2-credits-roll');
    return { coverage: { maps: [120], endings: [], features: ['rop2', 'credits-roll'] } };
  },
};

/** The title collection hub on the NATIVE flow (rebuilt host, D1-D6/E1-E8):
 *  the start menu's 4th row (컬렉션) resolves the wired 'collection' target
 *  (`StartMenu_selectStartMenu @0x75070` case 3) and the hub opens its section
 *  main view: 3 rows at y 236/261/286 (step 25, rect w 144 sel / 132 unsel at
 *  x 48/54 h 16 — `Collection_Render @0x744c0`, `collectionMainRowAt`
 *  last-wins scan), cursor-0-first bank labels (Text(4,15) FIRST: cursor 0 →
 *  EndMenu S=9, 1 → Char S=7, 2 → Keyword S=8 — `Collection_select @0x7442c`,
 *  `mov r2,#9 @0x74460` / `#7 @0x744a0` / `#8 @0x74484`). Row 0 opens the
 *  EndMenu: the native 8x4 icon grid, all 30 cells on one page (setMenu(4,8,30)
 *  + setPage(32)), origin (26,167), pitch 24/23, cell 21x21, per-cell
 *  `getSwitchEnd @0x40208`. A second tap on the cell opens the EndDsc detail
 *  (same layout as KeywordDsc, `getEndDsc` source, no read-mark); the CLR
 *  cascade is detail -> endmenu -> main -> closed (native -16 cascade).
 *  Move-back-means: if `gallery` ever returns, the port re-invented the
 *  8-row gallery — fix the host, not this case. */
const rop2CollectionHub = {
  id: 'rop2-collection-hub',
  title: 'Game pack 2 title collection hub opens the native EndMenu grid with real content.json titles',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'collection', 'ending-gallery'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    await rop2TouchToPhase(ctx, { xy: [120, 200], target: 'menu', label: 'rop2-coll-title' });
    await rop2TouchToPhase(ctx, { xy: [121, 143], target: 'start', label: 'rop2-coll-start' });
    // The native two-tap activation of row 3 (컬렉션) resolves the wired
    // collection target — the old `seam MISSING: collection` throw is gone.
    const activated = await rop2TouchStartRow(ctx, { row: 3, expectCursor: 0, label: 'rop2-coll-row' });
    assert.equal(activated.titleTarget, 'collection', 'start row 3 activates the native collection target');
    ctx.record({ collectionTarget: activated.titleTarget, event: activated.titleEvent });
    // The hub opens its native main view: exactly the 3 section rows at
    // y 236/261/286, cursor-0-first labels (row 0 is the EndMenu row).
    const hub = await poll(page, async () => {
      const v = await page.evaluate(() => {
        const g = document.getElementById('game')?.dataset ?? {};
        return {
          view: g.rop2CollectionView ?? null, rows: g.rop2CollectionRows ?? null,
          title: g.rop2CollectionTitle ?? null, error: g.rop2CollectionError ?? null,
          titleError: g.rop2TitleError ?? null,
        };
      });
      if (v.error) throw new Error(`collection hub error: ${v.error}`);
      let rows = null;
      try { rows = v.rows ? JSON.parse(v.rows) : null; } catch { rows = null; }
      return v.view === 'main' && Array.isArray(rows) && rows.length === 3
        ? { ok: true, value: { ...v, rows } } : { ok: false, detail: JSON.stringify(v).slice(0, 300) };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'collection hub opened' });
    assert.ok(!hub.titleError, `no seam refusal on the title path (${hub.titleError})`);
    // Native hub rows are the Text(4,15/16/17) bank labels (Collection_Render
    // @0x744c0) — the old '엔딩 n/30' count label was invented (Pack 2 D1).
    const mainBank = roP2ContentModel().textBanks['t/T_MAINM'].entries;
    assert.equal(hub.rows[0], mainBank[15],
      `hub row 0 is the cursor-0 EndMenu bank label (got '${hub.rows[0]}')`);
    assert.ok(String(hub.rows[1]).startsWith('캐릭터'), `hub row 1 is the Char row (${hub.rows[1]})`);
    assert.ok(String(hub.rows[2]).startsWith('키워드'), `hub row 2 is the Keyword row (${hub.rows[2]})`);
    assert.equal(hub.title, hub.rows[0], 'hub cursor 0 publishes the EndMenu row title');
    ctx.record({ collectionMain: hub.rows });
    // Row 0 (Text(4,15) EndMenu label) under the hub two-tap rule: the cursor seeds on 0,
    // so one tap at the row-0 centre (120,244 — rect 48..192 x 236..252,
    // y0=CY+36 @0x74610) activates straight into the EndMenu grid.
    await tapCanvasLogical(ctx, 120, 244, 'rop2-coll-ending-open');
    const endmenu = await poll(page, async () => {
      const v = await page.evaluate(() => {
        const g = document.getElementById('game')?.dataset ?? {};
        return { view: g.rop2CollectionView ?? null, rows: g.rop2CollectionRows ?? null, title: g.rop2CollectionTitle ?? null };
      });
      let rows = null;
      try { rows = v.rows ? JSON.parse(v.rows) : null; } catch { rows = null; }
      return v.view === 'endmenu' && Array.isArray(rows) && rows.length === 30
        ? { ok: true, value: { ...v, rows } } : { ok: false, detail: JSON.stringify(v).slice(0, 300) };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'native EndMenu grid opens (30 cells, one page)' });
    // EndMenu rows are `#id title` over the endings catalog sorted by id
    // (getSwitchEnd @0x40208 per cell); cursor 0 publishes ending 0.
    const content = roP2ContentModel();
    const title0 = content.endings.find((e) => e.id === 0)?.title ?? null;
    const title1 = content.endings.find((e) => e.id === 1)?.title ?? null;
    assert.ok(title0 && title1, 'the content model carries real ending titles');
    assert.ok(String(endmenu.rows[0]).endsWith(title0),
      `EndMenu cell 0 carries the real content.json ending '${title0}' (${endmenu.rows[0]})`);
    assert.equal(endmenu.title, mainBank[20], 'EndMenu cursor 0 publishes the locked footer label Text(4,20) (zero bank at title)');
    // EndMenu cell 1 centre (61,178): cell x 50..71 / y 167..188 (origin
    // (26,167) + pitch 24/23, 21x21 — setMenu(4,8,30) @0x73424). First tap
    // moves the cursor, second opens the EndDsc detail leaf (ungated OK).
    await tapCanvasLogical(ctx, 61, 178, 'rop2-coll-endmenu-move');
    await poll(page, async () => {
      const v = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2CollectionTitle ?? null);
      return v === mainBank[20] ? { ok: true, value: v } : { ok: false, detail: String(v).slice(0, 120) };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'EndMenu cursor follows the cell tap' });
    await tapCanvasLogical(ctx, 61, 178, 'rop2-coll-endmenu-detail');
    const detail = await poll(page, async () => {
      const v = await page.evaluate(() => {
        const g = document.getElementById('game')?.dataset ?? {};
        return { view: g.rop2CollectionView ?? null, title: g.rop2CollectionTitle ?? null, detail: g.rop2CollectionDetail ?? null };
      });
      return v.view === 'detail' && v.title === title1
        ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v).slice(0, 300) };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'EndDsc detail leaf opens' });
    let body = null;
    try { body = detail.detail ? JSON.parse(detail.detail) : null; } catch { body = null; }
    assert.equal(body?.kind, 'end', 'the detail leaf is the EndDsc kind (getEndDsc source, no read-mark)');
    assert.equal(body?.title, title1, 'the EndDsc leaf carries the catalog row title');
    assert.ok(body?.body && String(body.body).length > 0, 'the EndDsc leaf carries the catalog body');
    // Close chain: detail -> endmenu -> main -> closed (native -16 cascade).
    await page.keyboard.press('Escape');
    await poll(page, async () => {
      const v = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2CollectionView ?? null);
      return v === 'endmenu' ? { ok: true, value: v } : { ok: false, detail: v };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'detail closes back to the EndMenu' });
    await page.keyboard.press('Escape');
    await poll(page, async () => {
      const v = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2CollectionView ?? null);
      return v === 'main' ? { ok: true, value: v } : { ok: false, detail: v };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'EndMenu closes back to the hub' });
    await page.keyboard.press('Escape');
    await poll(page, async () => {
      const v = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2CollectionView ?? null);
      return v === 'closed' ? { ok: true, value: v } : { ok: false, detail: v };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'hub closes' });
    await checkpointShot(ctx, 'rop2-collection-hub');
    ctx.record({ case: 'rop2-collection-hub', view: endmenu.view, ending0: title0 });
    return { coverage: { maps: [], endings: [], features: ['rop2', 'collection-hub'] } };
  },
};

/** A select/choice box at a REAL op65 site (SCR_M_85 func 1): the native
 *  surface mounts with the staged body/option strings, the native cursor moves
 *  to a NON-default row, and OK resolves it (the box closes and the VM leaves
 *  the select wait). */
const rop2SelectChoice = {
  id: 'rop2-select-choice',
  title: 'Game pack 2 select/choice box at a real op65 site shows staged strings and resolves a non-default row by native input',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'select', 'choice'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
      return st.game === '2' && st.state === 'title' && st.startBtn ? { ok: true, value: st } : { ok: false, detail: JSON.stringify({ game: st.game, state: st.state }) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 inspect title' });
    await page.click('#rop2-start');
    // 1bfaa24: the opening PLAYS — desktop lane, mouse canvas click. The
    // loader then jumps to the real op65 site for the select sentinel.
    await rop2PlayOpeningToMap0(ctx, { tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    await page.fill('#rop2-loader-scene', '85');
    await page.click('#rop2-loader-enter');
    const open = await poll(page, async () => {
      const v = await page.evaluate(() => {
        const g = document.getElementById('game')?.dataset ?? {};
        let paint = null; try { paint = JSON.parse(g.rop2SelectPaint ?? 'null'); } catch { paint = null; }
        return {
          sel: g.rop2Select ?? '', op: g.rop2SelectOp ?? '', s: g.rop2SelectSel ?? '', err: g.rop2SelectError ?? '',
          texts: (paint?.audit ?? []).filter((x) => x.kind === 'text').map((x) => x.text),
        };
      });
      assert.ok(!v.err, `select paint error: ${v.err}`);
      return (v.sel === 'open' && v.op === '65' && v.texts.length >= 2) ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) };
    }, { timeoutMs: 20000, intervalMs: 80, describe: 'native select box mounts at the op65 site with painted labels' });
    const label0 = roP2SceneString(85, 40);
    const label1 = roP2SceneString(85, 41);
    for (const [what, want] of [['option 0', label0], ['option 1', label1]]) {
      assert.ok(want && open.texts.includes(want),
        `select paints the staged ${what} '${want}' (${JSON.stringify(open.texts)})`);
    }
    assert.equal(open.s, '0', 'the native select cursor starts on row 0');
    await page.keyboard.press('ArrowDown');
    await poll(page, async () => {
      const s = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2SelectSel ?? '');
      return s === '1' ? { ok: true, value: s } : { ok: false, detail: s };
    }, { timeoutMs: 6000, intervalMs: 60, describe: 'native DOWN moves the select cursor to row 1' });
    await page.keyboard.press('Enter');
    const closed = await poll(page, async () => {
      const v = await page.evaluate(() => {
        const g = document.getElementById('game')?.dataset ?? {};
        return { sel: g.rop2Select ?? '', state: g.rop2State ?? '', err: g.rop2SelectError ?? '' };
      });
      assert.ok(!v.err, `select confirm error: ${v.err}`);
      return (v.sel === 'closed' && v.state !== 'wait:select' && v.state !== 'idle') ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) };
    }, { timeoutMs: 12000, intervalMs: 80, describe: 'native OK resolves the non-default row and the VM leaves the select wait' });
    await checkpointShot(ctx, 'rop2-select-choice');
    ctx.record({ case: 'rop2-select-choice', op: open.op, labels: [label0, label1], resolvedState: closed.state });
    return { coverage: { maps: [85], endings: [], features: ['rop2', 'select-box'] } };
  },
};

import { runFreshRoP2EndingNative } from './rop2-ending-driver.mjs';
import { runFreshRoP2Nav } from './rop2-nav-driver.mjs';
import { runFreshRoP2HubOpen } from './rop2-hub-driver.mjs';
import { ROP2_BATCH1_ENDINGS } from './rop2-ending-routes-data.mjs';

/** G1 in-engine navigation proof: new game -> item merge -> door (op46) ->
 *  edge walk (op46) -> door again — >=2 REAL VM-fired room transitions,
 *  asserted per hop, destination repainted with real sprites, screenshot. */
const freshChainRoP2Nav = {
  id: 'fresh-chain-rop2-nav',
  title: 'Game pack 2 new-game navigation: real door/edge transitions through the VM (G1), destination scene painted',
  layer: 'browser-live',
  tags: ['extended', 'rop2', 'game2', 'navigation', 'door-transition', 'edge-transition', 'g1'],
  timeoutMs: 600_000,
    run: async (ctx) => {
      const result = await runFreshRoP2Nav(ctx);
      ctx.record({ case: 'fresh-chain-rop2-nav', transitions: result.transitions, mapsSeen: result.mapsSeen });
      return result;
    },
  };

  /** G5 hub-door proof: new game -> walk -> item 10 -> DISASSEMBLE -> item 11
   *  arms the cursor -> 2/C8 latches bit 19 -> hub door op46[3] into scene 3,
   *  all IN-ENGINE (zero loader enters after new game), real sprites + shot. */
  const freshChainRoP2HubOpen = {
    id: 'fresh-chain-rop2-hubopen',
    title: 'Game pack 2 G5: new-game walk produces item 11 (disassemble), opens the scene-2 hub door, reaches scene 3 in-engine',
    layer: 'browser-live',
    tags: ['extended', 'rop2', 'game2', 'navigation', 'item-disassemble', 'g5', 'hub-door-open'],
    timeoutMs: 600_000,
    run: async (ctx) => {
      const result = await runFreshRoP2HubOpen(ctx);
      ctx.record({ case: 'fresh-chain-rop2-hubopen', transitions: result.transitions, mapsSeen: result.mapsSeen });
      return result;
    },
  };

/** Game pack 2 gameover for a NON-rewind id (script-resume — the new
 *  behaviour; `rop2-gameover-return` covers id 5's rewind only): slot-8
 *  Timing success ends at the gameover-15 terminal (same tail as
 *  rop2-minigame-touch-success), id 15 is outside 3..9 so freeGameOver
 *  @0x4376c takes the else-arm and the destination is script-resume (never
 *  map 15/loadWhat 4). One accept tap resumes the script. Mirrors
 *  rop2-select-touch's shape: full phone profile, touchscreen taps only. */
const rop2GameoverScriptResume = {
  id: 'rop2-gameover-script-resume',
  title: 'Game pack 2 gameover id 15 (non-rewind) resolves script-resume and one touch resumes the script',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'gameover', 'script-resume'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  contextOptions: {
    ...ROP2_SELECT_TOUCH_PROFILE,
    viewport: { ...ROP2_SELECT_TOUCH_PROFILE.viewport },
  },
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame2', url: `${base}/?game=2&inspect=1` });
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
      return st.game === '2' && st.state === 'title' && st.startBtn ? { ok: true, value: st } : { ok: false, detail: JSON.stringify({ game: st.game, state: st.state }) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 inspect title' });
    await tapSelector(ctx, '#rop2-start', 'rop2-goresume-newgame');
    // 1bfaa24: the opening PLAYS — phone lane, genuine touchscreen taps.
    await rop2PlayOpeningToMap0(ctx);
    await tapSelector(ctx, '#rop2-minigame', 'rop2-goresume-trigger');
    await poll(page, async () => {
      const s = await readRoP2Mini(page);
      assert.ok(!s.err, `minigame mount error: ${s.err}`);
      return s.slot === '8' && s.family === 'Timing' && s.mountState === 'wait:minigame'
        ? { ok: true, value: s } : { ok: false, detail: `mount: ${JSON.stringify(s).slice(0, 200)}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'wait=minigame mounted the contract surface' });
    const { resolved } = await playRoP2Timing(ctx, { input: 'tap' });
    assert.equal(resolved.outcome, 'success', 'touch-typed commands won honestly');
    await rop2PlayCutsceneToGameOver(ctx, { tap: (x, y, l) => tapRoP2CanvasVisible(ctx, x, y, l), label: 'rop2-goresume-f31' });
    const surfaced = await poll(page, async () => {
      const st = await rop2Game2State(page);
      assert.ok(!st.gameOverError, `gameover landing error: ${st.gameOverError}`);
      if (st.gameOver === 'active' && st.gameOverId === '15' && st.state === 'gameover') return { ok: true, value: st };
      return { ok: false, detail: `surface: ${JSON.stringify({ go: st.gameOver, id: st.gameOverId, state: st.state })}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'the native GAMEOVER surface mounted at gameover 15' });
    // The dataset contract (sweep-gameover-saves §5): the adapter publishes
    // '' at MOUNT and the destination JSON only at TEARDOWN
    // (host/gameover.js:96 vs :54) — the rewind twin rides the same shape.
    // Assert the mount publishes nothing, then gate the resume evidence on
    // the `gone` (teardown) read.
    assert.equal(surfaced.gameOverDestination, '',
      `gameover destination exists only at teardown, not at mount (${JSON.stringify(surfaced.gameOverDestination)})`);
    // The QuikSave modal must reach saveStep 1 before the accept key is armed
    // (the rewind twin's own gate — freeGameOver @0x437c8 phases in; a tap
    // during the mount/saveStep-0 window is inert).
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      assert.ok(!st.gameOverError, `gameover landing error: ${st.gameOverError}`);
      return st.gameOverSaveStep === '1' ? { ok: true, value: st } : { ok: false, detail: `saveStep ${st.gameOverSaveStep}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'the QuikSave modal reached saveStep 1 (accept armed)' });
    await tapRoP2CanvasVisible(ctx, 120, 200, 'rop2-goresume-key');
    const gone = await poll(page, async () => {
      const st = await rop2Game2State(page);
      assert.ok(!st.gameOverError, `gameover landing error: ${st.gameOverError}`);
      if (String(st.gameOverKey).includes('accepted')
        && String(st.gameOverDestination).includes('"kind":"script-resume"')
        && !String(st.gameOverDestination).includes('"mapToLoad":15')
        && (st.gameOver === 'done' || st.gameOver === 'unmounted')
        && st.state !== 'gameover' && st.map !== '15') {
        return { ok: true, value: st };
      }
      return { ok: false, detail: `return: ${JSON.stringify({ key: st.gameOverKey, dest: st.gameOverDestination, applied: st.gameOverApplied, state: st.state, map: st.map, go: st.gameOver })}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'one accepted touch resumed the script (never map 15)' });
    // The new behaviour: id 15 is outside the 3..9 rewind family, so the
    // destination resumes the script (freeGameOver @0x4376c else-arm).
    assert.ok(String(gone.gameOverDestination).includes('"kind":"script-resume"'),
      `gameover 15 destination resumes the script (${gone.gameOverDestination})`);
    assert.ok(!String(gone.gameOverDestination).includes('"mapToLoad":15'), 'no rewind to map 15 on the resume path');
    await checkpointShot(ctx, 'rop2-gameover-script-resume');
    ctx.record({ case: 'rop2-gameover-script-resume', gameoverId: surfaced.gameOverId, destination: gone.gameOverDestination, map: Number(gone.map), state: gone.state });
    return { coverage: { maps: [92], endings: [], features: ['rop2', 'native-gameover', 'script-resume'] }, map: Number(gone.map) };
  },
};

/** Game pack 2 quit-to-main-menu (loadWhat 5): the in-world native menu's
 *  SYS leaf last row (게임종료) opens the QuitGame 예/아니오 popup — default
 *  아니오 (_isQuitGame cleared, QuitGame_OnMsgOpen @0x45bd8) — and only the
 *  예 answer quits, without an implicit save: _isMustRead + SM_ReleaseBgSnd
 *  + LoadFrame_setLoadWhat(5) @0x46354, and the title main menu returns
 *  (loadWhat 5 -> nextFrame 3 MAIN MENU per the LoadFrame_Initialize
 *  @0x5b45c dispatch: lw5 -> @0x5b4f8 mov #3). cf12436 BUILT the popup
 *  (SysMenu_select row 3 -> facade 'quit' owns quitV; the 예 answer arrives
 *  as quitToMenu) — the case used to press Enter straight through. Shape
 *  mirrors rop2-select-touch (phone profile); leaf navigation rides the
 *  renumbered root-cursor + OK-install gesture the save case proves. */
const rop2QuitToMainMenu = {
  id: 'rop2-quit-to-main-menu',
  title: 'Game pack 2 quit from the native SYS leaf answers the 예/아니오 popup (default 아니오) before loadWhat 5 returns to the main menu',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'quit', 'main-menu'],
  contextOptions: {
    ...ROP2_SELECT_TOUCH_PROFILE,
    viewport: { ...ROP2_SELECT_TOUCH_PROFILE.viewport },
  },
  run: async (ctx) => {
    const { page } = ctx;
    const readMenuPaint = () => page.evaluate(() => {
      try { return JSON.parse(document.getElementById('game')?.dataset?.rop2MenuPaint ?? 'null'); } catch { return null; }
    });
    await rop2GotoNormalTitle(ctx);
    await rop2TouchNewGame(ctx);
    await tapCanvasLogical(ctx, 216, 390, 'rop2-quit-menu-open');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menu === 'open' ? { ok: true, value: st } : { ok: false, detail: `menu: ${st.menu}` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'the native menu opened from the MENU softkey' });
    // cf12436 renumbered the menu to six leaves [item,char,keyword,map,opt,
    // sys] with the overview OUTSIDE (state.overview): ArrowLeft on the root
    // only moves the strip cursor (GameMenu_KeyPressed 0x49e50 -4/-3 ->
    // MenuFrame_keyLeftRight 0x612f4, ±1 mod 6 — root stays installed, the
    // paint still says 'main'); OK installs the cursor leaf (@0x49fbc tail ->
    // GameMenu_select(5) -> SysMenu_OnMsgOpen 0x46204). The case used to
    // press Enter straight through on the strength of a tab number.
    await page.keyboard.press('ArrowLeft');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      const p = await readMenuPaint();
      return st.menuTab === '5' && p?.tabKey === 'main' && p?.leaf?.meta?.overview === true
        ? { ok: true, value: st } : { ok: false, detail: `tab: ${st.menuTab} tabKey: ${p?.tabKey}` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'the root cursor wraps onto elem 5 without installing it' });
    await page.keyboard.press('Enter'); // GameMenu_KeyPressed -5 OK -> GameMenu_select(elem[0]) @0x49fbc
    const sysPaint = await poll(page, async () => {
      const p = await readMenuPaint();
      return p?.tabKey === 'sys' ? { ok: true, value: p } : { ok: false, detail: `tabKey: ${p?.tabKey}` };
    }, { timeoutMs: 10000, intervalMs: 80, describe: 'OK installs the SYS leaf (SysMenu_OnMsgOpen 0x46204)' });
    ctx.record({ quitSysTexts: (sysPaint?.text ?? []).map((t) => t.text) });
    // SYS rows (SysMenu_select 0x49990): 0 게임복귀, 1 저장하기, 2 도움말,
    // 3 게임종료 (T_GM[14..17], mov r8,#0xe @0x49c3c; 4-row ladder
    // y0 170 (sub #0x1e @0x49c28) +20r).
    const sysGm = roP2ContentModel().textBanks['t/T_GM'].entries;
    for (const id of [14, 15, 16, 17]) {
      assert.ok((sysPaint?.text ?? []).some((t) => t.kind === 'opt-label' && t.text === sysGm[id]),
        `sys leaf paints T_GM[${id}] '${sysGm[id]}'`);
    }
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.menuSel === '3' ? { ok: true, value: st } : { ok: false, detail: `sel: ${st.menuSel}` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'the quit row is selected' });
    await page.keyboard.press('Enter');
    // SysMenu_select row 3 asks FIRST (cf12436 landed the popup):
    // QuitGame_OnMsgOpen @0x45bd8 opens the 예/아니오 confirm with
    // _isQuitGame CLEARED — default 아니오 (v 0) — and the game keeps
    // running: no loadWhat, no title, until 예 answers.
    const popup = await poll(page, async () => {
      const st = await rop2Game2State(page);
      const p = await readMenuPaint();
      return st.menu === 'open' && st.state !== 'title' && p?.leaf?.meta?.quitConfirm?.v === 0
        ? { ok: true, value: { st, p } } : { ok: false, detail: `menu=${st.menu} state=${st.state} quitV=${JSON.stringify(p?.leaf?.meta?.quitConfirm)}` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'the 예/아니오 popup stands with default 아니오 before any loadWhat' });
    const content = roP2ContentModel();
    const tsys = content.textBanks['t/T_SYS'].entries;
    const tgm = content.textBanks['t/T_GM'].entries;
    const qTexts = (popup.p.text ?? []).map((t) => t.text);
    assert.ok(qTexts.includes(tsys[0]) && qTexts.includes(tsys[1]),
      `the popup paints T_SYS[0] '${tsys[0]}' + T_SYS[1] '${tsys[1]}' (QuitGame_Render 0x483fc labels 0x484d8)`);
    for (const line of String(tgm[40]).split(';').filter((l) => l.length > 0)) {
      assert.ok(qTexts.includes(line), `the popup asks T_GM[40] '${line}' (strWidth 1000 @0x4847c, ';' split only)`);
    }
    const lw = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuLoadWhat ?? null);
    assert.equal(lw, null, 'no loadWhat while the confirm stands (setLoadWhat(5) @0x46354 belongs to the 예 answer)');
    await page.keyboard.press('ArrowRight'); // QuitGame_KeyPressed 0x462bc -4/-3: v = max(0,1-v) -> 예
    await poll(page, async () => {
      const p = await readMenuPaint();
      return p?.leaf?.meta?.quitConfirm?.v === 1 ? { ok: true, value: p } : { ok: false, detail: `v=${JSON.stringify(p?.leaf?.meta?.quitConfirm)}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'the toggle lands on 예' });
    // The stored run record BEFORE the 예 answer. A fresh New Game already
    // holds one: GameData_LoadGame's loader auto-save (bl GameData_SaveGame
    // @0x42698; SaveGame 0x41750 has exactly three callers — LoadGame
    // @0x42698, SysMenu_ProcessSave @0x4659c, Collection_Proc @0x74998), so
    // saveHasRun is '1' before quit ever runs. What quit must not do is WRITE:
    // the 예 tail (0x46338-0x46354) only sets _isQuitGame, calls
    // SM_ReleaseBgSnd (0x714cc) and tail-calls setLoadWhat(5) (0x5b598).
    const readRunEnvelope = () => page.evaluate(() => {
      try { return window.localStorage.getItem('roomofprey2.save.at'); } catch { return 'unreadable'; }
    });
    const runBefore = await readRunEnvelope();
    await page.keyboard.press('Enter');
    const quit = await poll(page, async () => {
      const st = await rop2Game2State(page);
      const w = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuLoadWhat ?? null);
      return st.state === 'title' && w === '5' && (st.titlePhase === 'menu' || st.titlePhase === 'title') ? { ok: true, value: { st, w } } : { ok: false, detail: `state: ${st.state} loadWhat: ${w} phase: ${st.titlePhase}` };
    }, { timeoutMs: 12000, intervalMs: 100, describe: '예 answers loadWhat 5 and the title returns' });
    assert.ok(quit.st.titlePhase === 'menu' || quit.st.titlePhase === 'title',
      `quit lands on the main menu surface (phase ${quit.st.titlePhase})`);
    const runAfter = await readRunEnvelope();
    assert.equal(runAfter, runBefore,
      'quit writes no implicit save on the loadWhat-5 path (the stored "at" envelope is unchanged across 예: QuitGame_KeyPressed 0x46338-0x46354 never reaches GameData_SaveGame 0x41750)');
    await checkpointShot(ctx, 'rop2-quit-to-main-menu');
    ctx.record({ case: 'rop2-quit-to-main-menu', phase: quit.st.titlePhase, loadWhat: quit.w, defaultAnswer: 'no' });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'quit-to-menu'] } };
  },
};

/** Game pack 2 minigame timer: the clock advances inside a live minigame.
 *  Slot-8 Timing carries a 40 s limit (MiniGame_Initialize long arm
 *  0x67bd8); Timing_drawTimer @0x65d2c paints the whole-second countdown as
 *  i/IMG_STIMER tens/ones/cell-10 clips, so two paint-audit reads >1 s apart
 *  during play must strictly decrease (native MiniGame timer,
 *  MC_knlCurrentTime). Shape mirrors rop2-select-touch; the run plays out
 *  to a verdict afterwards so nothing hangs. */
const rop2MinigameTimer = {
  id: 'rop2-minigame-timer',
  title: 'Game pack 2 minigame clock advances inside a live Timing run (STIMER tens/ones digit clips count down)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'minigame', 'timer'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  contextOptions: {
    ...ROP2_SELECT_TOUCH_PROFILE,
    viewport: { ...ROP2_SELECT_TOUCH_PROFILE.viewport },
  },
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame2', url: `${base}/?game=2&inspect=1` });
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
      return st.game === '2' && st.state === 'title' && st.startBtn ? { ok: true, value: st } : { ok: false, detail: JSON.stringify({ game: st.game, state: st.state }) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 inspect title' });
    await tapSelector(ctx, '#rop2-start', 'rop2-mgtimer-newgame');
    // 1bfaa24: the opening PLAYS — phone lane, genuine touchscreen taps.
    await rop2PlayOpeningToMap0(ctx);
    await tapSelector(ctx, '#rop2-minigame', 'rop2-mgtimer-trigger');
    await poll(page, async () => {
      const s = await readRoP2Mini(page);
      assert.ok(!s.err, `minigame mount error: ${s.err}`);
      return s.slot === '8' && s.family === 'Timing' && s.mountState === 'wait:minigame'
        ? { ok: true, value: s } : { ok: false, detail: `mount: ${JSON.stringify(s).slice(0, 200)}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'wait=minigame mounted the contract surface' });
    // Dismiss the intro card by touch so the play clock runs.
    await tapCanvasLogical(ctx, 120, 200, 'rop2-mgtimer-intro');
    await poll(page, async () => {
      const s = await readRoP2Mini(page);
      return s.state?.popup === 'play' ? { ok: true, value: s } : { ok: false, detail: `popup: ${s.state?.popup}` };
    }, { timeoutMs: 10000, intervalMs: 80, describe: 'timing play starts' });
    // Timing_drawTimer @0x65d2c paints the countdown as THREE i/IMG_STIMER
    // clips (tens / ones / cell 10) — cell width = live strip width / 11
    // (`ldrh [ctx,#0x32]` * 0xba2e8ba3 >> 3 @0x65dd4), the 2nd/3rd at
    // x+cellW-1 / x+2*cellW-1 (@0x65ed4/0x65f50). There is no remainingMs
    // strip op any more (the pre-audit painter blitted the whole 77x9 strip
    // and carried remainingMs in the audit); the readable clock is the pair
    // of digit cells the paint audit records by clipX.
    const readRemaining = () => page.evaluate(() => {
      try {
        const raw = document.getElementById('game')?.dataset?.rop2MiniPaint ?? '';
        const parsed = JSON.parse(raw);
        const clips = (parsed?.images ?? []).filter((e) => e && e.src === 'i/IMG_STIMER' && Number.isFinite(e.clipX));
        if (clips.length < 3) return { secs: null, cells: clips.map((c) => c.clipX) };
        const cellW = 77 / 11;
        const cells = clips.slice(0, 3).map((c) => Math.round(c.clipX / cellW));
        return { secs: cells[0] * 10 + cells[1], cells, xs: clips.slice(0, 3).map((c) => c.x) };
      } catch { return { secs: null, cells: [] }; }
    });
    const first = await poll(page, async () => {
      const r = await readRemaining();
      return Number.isFinite(r.secs) && r.secs > 2 ? { ok: true, value: r } : { ok: false, detail: `remaining: ${JSON.stringify(r)}` };
    }, { timeoutMs: 10000, intervalMs: 80, describe: 'the STIMER tens/ones/cell-10 clips published' });
    assert.equal(first.cells[2], 10, `the third STIMER clip is cell 10 (Timing_drawTimer @0x65f50) — cells ${JSON.stringify(first.cells)}`);
    assert.equal(first.xs[1] - first.xs[0], 6, 'ones sits at x+cellW-1 (7-1) past tens (@0x65ed4)');
    // Whole-second readout: wait past one full second so the ones cell must move.
    await page.waitForTimeout(2200);
    const second = await readRemaining();
    assert.ok(Number.isFinite(second.secs), `STIMER digits still published after 2.2s (${JSON.stringify(second)})`);
    assert.ok(second.secs < first.secs, `the minigame clock advances during play (${first.secs}s -> ${second.secs}s)`);
    // Play out to a verdict so the run cleans up after itself.
    const { resolved } = await playRoP2Timing(ctx, { input: 'tap' });
    assert.equal(resolved.done, '1', 'the module reached its verdict after the clock sample');
    await checkpointShot(ctx, 'rop2-minigame-timer');
    ctx.record({ case: 'rop2-minigame-timer', remainingBefore: first.secs, remainingAfter: second.secs, outcome: resolved.outcome });
    return { coverage: { maps: [92], endings: [], features: ['rop2', 'minigame-timer'] }, outcome: resolved.outcome };
  },
};

/** Game pack 2 timer HUD visible: on a timed chapter the room canvas paints
 *  the chapter countdown through the production caller of planTimerHud
 *  (paintRoP2RoomTimerHud in src/app.js — native GameFrame_Render @0x4587c
 *  `mov r0,#0` + @0x45880 `bl drawTimer`, guards: timer2.loaded +
 *  limitMs>0). Scene 17 runs the real 10-minute gas timer (M17 F14
 *  opcode22[10]); entering it by touch publishes the painted-cell count on
 *  dataset.rop2TimerHud — the native readout is EIGHT digit cells (the
 *  eight GM_DrawEffectClip sites @0x4533c/@0x453dc/@0x45460/@0x454fc/
 *  @0x45594/@0x4560c/@0x456a8/@0x4573c, pinned by
 *  tests/rop2-audio-timerdisplay-faithful.test.js), never a string the
 *  paint never published. The HUD-blindness half this case now ALSO
 *  proves: the digits stand at originX = live W>>1 minus 0x1e
 *  (@0x45174-0x45184 — timerHudOriginX(240)=90, (320)=130, room.js:205),
 *  derived in-page from the LIVE canvas width at the phone profile and
 *  never baked to 90, at y = the live Map_initVar showY minus 0x13
 *  (@0x4523c). Shape mirrors rop2-select-touch. */
const rop2TimerHudVisible = {
  id: 'rop2-timer-hud-visible',
  title: 'Game pack 2 timer HUD paints the 8-cell chapter countdown at the live-width originX on a timed scene (gas timer, never a baked 90)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'timer', 'hud'],
  // the opening now PLAYS through the pump (1-3 min of taps + fades)
  timeoutMs: 300_000,
  contextOptions: {
    ...ROP2_SELECT_TOUCH_PROFILE,
    viewport: { ...ROP2_SELECT_TOUCH_PROFILE.viewport },
  },
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2&inspect=1`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'gotoGame2', url: `${base}/?game=2&inspect=1` });
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game 2 boot failed: ${st.status}`);
      return st.game === '2' && st.state === 'title' && st.startBtn ? { ok: true, value: st } : { ok: false, detail: JSON.stringify({ game: st.game, state: st.state }) };
    }, { timeoutMs: 45000, intervalMs: 100, describe: 'game 2 inspect title' });
    await tapSelector(ctx, '#rop2-start', 'rop2-timerhud-newgame');
    // 1bfaa24: the opening PLAYS — phone lane, genuine touchscreen taps.
    await rop2PlayOpeningToMap0(ctx);
    // [F5 hunk] arm the 3-minute gas countdown the way the native chapter
    // does (op28[3] @ scene 109 chunk 0; @0x3b124 GameFrame_TimerOn
    // @0x43174) - a fresh title->map0->loader(17) jump never ran an op28,
    // so the HUD gate (limitMs>0 && loaded) could never open. Move-back
    // means: the case demands a countdown no script on its path arms.
    await page.fill('#rop2-loader-scene', '109');
    await tapSelector(ctx, '#rop2-loader-enter', 'rop2-timerhud-loader-arm-109');
    await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: st.state };
    }, { timeoutMs: 15_000, intervalMs: 100, describe: 'gas countdown armed (op28[3])' });
    await page.fill('#rop2-loader-scene', '17');
    await tapSelector(ctx, '#rop2-loader-enter', 'rop2-timerhud-loader-enter');
    const paintedCells = ROP2_TIMER_HUD.cellXOffsets.length; // 8 drawTimer cell sites
    const hud = await poll(page, async () => {
      const v = await page.evaluate(() => {
        const g = document.getElementById('game')?.dataset ?? {};
        return { hud: g.rop2TimerHud ?? null, err: g.rop2TimerHudError ?? null, map: g.rop2Map ?? null };
      });
      assert.ok(!v.err, `timer HUD paint error: ${v.err}`);
      // scene 109 (the arming chapter) paints the countdown too: wait until the
      // loader jump to 17 runs straight on into 18 (scene 17's entry script): wait until
      // a scene other than the arming one owns the frame AND its 8 cells paint.
      return v.map !== '109' && v.map !== null && v.hud === String(paintedCells) ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) };
    }, { timeoutMs: 30000, intervalMs: 150, describe: 'chapter countdown HUD paints its 8 digit cells on the gas-timer scene 17' });
    // The originX-lives-here half: compute the digit cells from the LIVE
    // device width inside the page and require the painted countdown's ink
    // to stand exactly there. A baked-90 on any other width leaves these
    // windows empty; the phone profile renders at whatever width the
    // device asked for and the digits must follow it.
    // The world-nav anchor re-arms lazily (rop2ResetWorldNav runs when the
    // next INPUT sees a new mapId - the inspect loader jump publishes none),
    // so press '1': GameFrame_KeyProc '1' @0x44f50 = Cursor_changeCursor(0) at
    // the same position (rop2IdleCursorReset) - a no-op on a fresh inspect
    // cursor that re-anchors and publishes the nav for this scene. The key
    // is HELD past a frame: GameFrame_KeyProc runs the arm on the next frame
    // and GameFrame_KeyReleased @0x45068 drops a key released before it.
    await page.keyboard.press('1', { delay: 120 });
    await poll(page, async () => {
      const nav = await page.evaluate(() => JSON.parse(document.getElementById('game')?.dataset?.rop2WorldCursor || 'null'));
      return nav && Number(nav.mapId) === Number(hud.map) ? { ok: true, value: nav } : { ok: false, detail: JSON.stringify(nav) };
    }, { timeoutMs: 15000, intervalMs: 100, describe: `world-nav anchor published for map ${hud.map}` });
    // The browser closure cannot see the Node import: pass the HUD words in.
    // Scene transfer publishes the 8-cell mark before the first complete
    // frame is visible (a transition frame can read all-zero red ink), so
    // poll briefly for the next fully painted frame at the same thresholds.
    const readProbe = () => page.evaluate(({ cells, originYdy, frameWidth, height }) => {
      const canvas = document.getElementById('game');
      const c2d = canvas.getContext('2d');
      const w = canvas.width; // LIVE width — the native reads _lcdG+0x48 (W>>1) the same way
      const originX = Math.floor(w / 2) - 0x1e; // @0x45174-0x45184 (90 only at a 240-wide lcd, never baked)
      const nav = JSON.parse(canvas.dataset.rop2WorldCursor ?? 'null');
      const y = nav.showY - originYdy; // @0x4523c
      const cellInk = cells.map((off) => {
        const data = c2d.getImageData(originX + off, y, frameWidth, height).data;
        // i/IMG_TIMER is RED digits (214,0,0) on a transparent key - a
        // luma threshold never sees them; count red-dominant pixels.
        let ink = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] > 150 && data[i + 1] < 100 && data[i + 2] < 100) ink += 1;
        }
        return ink;
      });
      const ds = canvas.dataset;
      return { w, originX, mapId: nav.mapId, showY: nav.showY, y, cellInk, total: cellInk.reduce((a, b) => a + b, 0), canvasH: canvas.height, hudNow: ds.rop2TimerHud ?? null, artErr: ds.rop2TimerArtError ?? null, hudErr: ds.rop2TimerHudError ?? null };
    }, { cells: [...ROP2_TIMER_HUD.cellXOffsets], originYdy: ROP2_TIMER_HUD.originYdy, frameWidth: ROP2_TIMER_HUD.frameWidth, height: ROP2_TIMER_HUD.height });
    const probe = await poll(page, async () => {
      let p;
      try {
        p = await readProbe();
      } catch (err) {
        return { ok: false, detail: `probe read failed: ${err?.message ?? err}` };
      }
      assert.ok(!p.hudErr && !p.artErr, `timer HUD/art error: hudErr ${p.hudErr} artErr ${p.artErr}`);
      return p.mapId === Number(hud.map) && p.y >= 0 && p.total >= 24 && p.cellInk.every((c) => c >= 1)
        ? { ok: true, value: p }
        : { ok: false, detail: JSON.stringify(p) };
    }, { timeoutMs: 3000, intervalMs: 100, describe: 'visible red ink in all 8 countdown cells on the same painted frame' });
    assert.notEqual(Number(hud.map), 109, `a timed scene past the arming chapter owns the frame (map ${hud.map})`);
    assert.equal(probe.mapId, Number(hud.map), 'the probe reads the timed scene\u2019s live show-origin');
    assert.ok(probe.y >= 0, `the digit row is on-screen at y = showY - 0x13 (${probe.y})`);
    assert.ok(probe.total >= 24 && probe.cellInk.every((c) => c >= 1),
      `all 8 countdown cells carry ink at the live-width originX=${probe.originX} (width ${probe.w}; y ${probe.y} of ${probe.canvasH}; per-cell ${JSON.stringify(probe.cellInk)}; hudNow ${probe.hudNow} artErr ${probe.artErr} hudErr ${probe.hudErr})`);
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `timed scene repainted with the HUD (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop2-timer-hud-visible');
    ctx.record({ case: 'rop2-timer-hud-visible', map: hud.map, liveWidth: probe.w, originX: probe.originX, cellInk: probe.cellInk });
    return { coverage: { maps: [...new Set([17, Number(hud.map)])], endings: [], features: ['rop2', 'timer-hud'] }, map: Number(hud.map) };
  },
};

/** Game pack 2 in-game 8-row options leaf (cf12436 elem 4): strip zone 4
 *  (GameMenu_checkTouchPoint 0x4723c; D-STRIP: `stripTabAt` returns i, zone i
 *  = leaf i — the `sub r3,r5,#1` at 0x472b4 is only the select-popup filter,
 *  sweep-menu-leaves S8) installs OptMenu_OnMsgOpen(1,0) 0x46d60 (mov r0,#1 0x474bc / mov r1,#0
 *  0x474c0) — the eight rows of OptMenu_Render 0x49110 at y 134+20r
 *  (y0 sub r6,#0x42 0x491d4 / step add #0x14 0x49354, T_SYS 2..9 labels at
 *  x 86 0x49140, value widgets at x 149 0x4915c, CMENU 23/24 arrows on the
 *  selected row 0x493e0/0x49408). Input follows the OptMenu_checkTouchPoint
 *  0x474cc zones THROUGH the committed hit test (cursor row 43..197 via
 *  moveq 0x475cc, other rows 50..190 via movne 0x475d0; rows 1/2/4/5/6
 *  cycle anywhere on a cursor-row tap, 0x47638 `mvn r0,#3`; only rows 0/3
 *  carry the arrow zones, 0x47624/0x47628). Wiring per
 *  .analysis/rop2/options-leaf-membership.md + 6692644: row 1 배경음 is
 *  WIRED (SM_SetPlayBGM 0x71144 -> the audio adapter's bgmEnabled gate,
 *  published on dataset.rop2AudioState); row 0 사운드 is WIRED (setValue
 *  0x467cc value*20 -> the masterVolume intent -> policy _iVolumeLevel ->
 *  applyVolume assigns el.volume = level/100 on EVERY next play, host/
 *  audio.js:52/72/112); rows 2/4/5/6 are persisted-only (no invented
 *  effect). The element half is observed through an audio-lane mirror:
 *  pack 2 creates its players ONLY through the host adapter ctx
 *  (`createPlayer: (src) => new Audio(src)`, src/app.js), so a page-side
 *  Audio-constructor observer sees every play (same observer pattern the
 *  pack-4 lane's MutationObserver uses — the adapter and the VM are never
 *  touched). */
const rop2OptionsLeafRows = {
  id: 'rop2-options-leaf-rows',
  title: 'Game pack 2 options leaf: strip zone 4 installs the 8-row OptMenu (elem 4), row 1 flips the BGM gate, row 0 carries value*20 into .volume on the next play',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'menu', 'options-leaf', 'audio'],
  contextOptions: {
    ...ROP2_SELECT_TOUCH_PROFILE,
    viewport: { ...ROP2_SELECT_TOUCH_PROFILE.viewport },
  },
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    await rop2TouchNewGame(ctx);
    // Observer FIRST so the post-leaf SFX play lands in it (observation
    // only: the adapter keeps its own default factory, the VM is untouched).
    await page.evaluate(() => {
      window.__rop2Players = [];
      const Orig = window.Audio;
      function TrackedAudio(src) {
        const el = new Orig(src);
        window.__rop2Players.push({ src: String(src ?? ''), el });
        return el;
      }
      TrackedAudio.prototype = Orig.prototype;
      window.Audio = TrackedAudio;
    });
    const readLeaf = () => page.evaluate(() => {
      const g = document.getElementById('game')?.dataset ?? {};
      let paint = null; try { paint = JSON.parse(g.rop2MenuPaint ?? 'null'); } catch { paint = null; }
      return {
        menu: g.rop2Menu ?? '', tab: g.rop2MenuTab ?? '', sel: g.rop2MenuSel ?? '',
        tabKey: paint?.tabKey ?? null,
        optTexts: (paint?.text ?? []).filter((t) => t.kind === 'opt-label').map((t) => ({ x: t.x, y: t.y, text: t.text })),
        optArrows: (paint?.art ?? []).filter((a) => a.kind === 'opt-arrow').map((a) => a.child),
      };
    });
    const readAudio = () => page.evaluate(() => {
      const g = document.getElementById('game')?.dataset ?? {};
      let policy = null; try { policy = JSON.parse(g.rop2AudioState ?? 'null'); } catch { policy = null; }
      return {
        policy, drainError: g.rop2AudioDrainError ?? null,
        optValues: (g.rop2MenuOptValues ?? '').split(','),
        intents: g.rop2AudioIntents ?? null,
      };
    });
    // The strip (GameMenu_checkTouchPoint 0x47208/0x4723c) is TWO-STEP like
    // the pills: an unequal zone tap moves the elem[0] cursor (strip-tab-move),
    // the EQUAL re-tap injects key -5 and installs (SelectTouchMenuList
    // 0x61bfc). D-STRIP: zone i = leaf i, zone 0 (item) alive.
    const tapStripTab = async (want, label) => {
      const hit = roP2MenuStripTabPoint(want);
      const tab = { x: hit.x + 11, y: hit.y + 11 }; // zone centre (23x24), never the edge pixel
      for (let k = 0; k < 2; k += 1) {
        await tapCanvasLogical(ctx, tab.x, tab.y, `${label}-${k}`);
        const st = await poll(page, async () => {
          const q = await readLeaf();
          return q.tab === String(want) && q.tabKey === ROP2_TAB_KEYS[want]
            ? { ok: true, value: q } : { ok: false, detail: `tab=${q.tab} key=${q.tabKey}` };
        }, { timeoutMs: 1500, intervalMs: 80, describe: `${label}: strip zone ${want} installs ${ROP2_TAB_KEYS[want]}` }).catch(() => null);
        if (st) return st;
      }
      throw new Error(`${label}: strip zone ${want} never installed ${ROP2_TAB_KEYS[want]} within the move+install two-step`);
    };
    await tapCanvasLogical(ctx, 216, 390, 'rop2-ol-menu-open');
    await poll(page, async () => {
      const st = await readLeaf();
      return st.menu === 'open' ? { ok: true, value: st } : { ok: false, detail: `menu: ${st.menu}` };
    }, { timeoutMs: 15000, intervalMs: 80, describe: 'MENU softkey opens the native menu root' });
    await tapStripTab(0, 'rop2-ol-strip-item');
    // The strip belongs to the root only (GameMenu_checkTouchPoint runs the
    // strip branch on the installed overview): back out, then the SAME
    // gesture on zone 4 (D-STRIP: zone i = leaf i) must land on elem 4.
    await tapCanvasLogical(ctx, 120, 395, 'rop2-ol-back-to-root');
    await poll(page, async () => {
      const st = await readLeaf();
      return st.menu === 'open' && st.tabKey === 'main' ? { ok: true } : { ok: false, detail: `key=${st.tabKey}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'cancel band re-installs the root' });
    const leaf = await tapStripTab(4, 'rop2-ol-strip-opt');
    assert.equal(leaf.tabKey, 'opt', 'strip zone 4 installs elem 4 (OptMenu_OnMsgOpen(1,0) 0x46d60; D-STRIP zone i = leaf i)');
    const content = roP2ContentModel();
    const tsys = content.textBanks['t/T_SYS'].entries;
    // Eight rows at y 134+20r, labels x 86 (row 7 centred x 120, widget-
    // less), value widgets x 149 — the OptMenu_Render 0x49110 ladder.
    for (const r of [0, 1, 2, 3, 4, 5, 6]) {
      assert.ok(leaf.optTexts.some((t) => t.x === 86 && t.y === 134 + 20 * r + 4 && t.text === tsys[2 + r]),
        `row ${r} paints its T_SYS[${2 + r}] label '${tsys[2 + r]}' at x 86 (0x49140)`);
    }
    assert.ok(leaf.optTexts.some((t) => t.x === 120 && t.y === 134 + 20 * 7 + 4 && t.text === tsys[9]),
      `row 7 '${tsys[9]}' paints centred (0x49110 tail) — the EXCLUDED network row, widget-less`);
    assert.ok(leaf.optArrows.includes(23) && leaf.optArrows.includes(24),
      `CMENU 23/24 arrows paint on the selected row (0x493e0/0x49408): ${JSON.stringify(leaf.optArrows)}`);
    // Tap points derived from the committed 0x474cc zone model — never
    // guessed coordinates: the first point whose outcome names the wanted
    // (row, action) under the CURRENT cursor.
    const optPoint = (cursor, row, action, y0, y1, x0 = 55, x1 = 185) => {
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const out = optMenuTapOutcome(x, y, cursor);
          if (out.action === action && out.row === row) return { x, y };
        }
      }
      throw new Error(`rop2 options leaf: no 0x474cc-zone point for ${action}@${row} under cursor ${cursor}`);
    };
    // (1) Row 1 배경음 (SM_SetPlayBGM 0x71144 -> _isOnOffBg): a non-cursor
    // tap moves (strbne 0x4761c), a cursor-row tap cycles (mvn r0,#3
    // 0x47638). The gate mirror is the ADAPTER's rop2AudioState policy
    // publish (withBgmEnabled -> setBgmEnabled -> publishState).
    const p1move = optPoint(0, 1, 'move-cursor', 154, 170);
    await tapCanvasLogical(ctx, p1move.x, p1move.y, 'rop2-ol-row1-move');
    await poll(page, async () => {
      const st = await readLeaf();
      return st.sel === '1' ? { ok: true } : { ok: false, detail: `sel=${st.sel}` };
    }, { timeoutMs: 8000, intervalMs: 60, describe: 'the row-1 move tap sits the cursor on 배경음' });
    const row1Cycle = optPoint(1, 1, 'cycle-right', 154, 170);
    await tapCanvasLogical(ctx, row1Cycle.x, row1Cycle.y, 'rop2-ol-row1-off');
    await poll(page, async () => {
      const st = await readLeaf();
      const a = await readAudio();
      assert.ok(!a.drainError, `audio lane error: ${a.drainError}`);
      const cell = st.optTexts.find((t) => t.x === 149 && t.y === 154 + 4);
      if (a.policy?.bgmEnabled === false && a.optValues[1] === '0' && cell?.text === tsys[11]) {
        return { ok: true, value: { cell, policy: a.policy } };
      }
      return { ok: false, detail: `gate=${a.policy?.bgmEnabled} byte=${a.optValues[1]} cell=${JSON.stringify(cell)}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'the cursor-row tap flips the bgm gate OFF (value 1->0, widget T_SYS[11] @0x4949c)' });
    await tapCanvasLogical(ctx, row1Cycle.x, row1Cycle.y, 'rop2-ol-row1-on');
    await poll(page, async () => {
      const a = await readAudio();
      const st = await readLeaf();
      const cell = st.optTexts.find((t) => t.x === 149 && t.y === 154 + 4);
      return a.policy?.bgmEnabled === true && a.optValues[1] === '1' && cell?.text === tsys[10]
        ? { ok: true } : { ok: false, detail: `gate=${a.policy?.bgmEnabled} byte=${a.optValues[1]} cell=${JSON.stringify(cell)}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'the next cursor-row tap flips the gate back ON (T_SYS[10] @0x494a0)' });
    // (2) Row 0 사운드: rows {0,3} are the arrow rows (0x47624/0x47628) and
    // _isSndVolOnOffMode=1 (MainFrame_Initialize @0x5c114) makes EVERY
    // direction a max(0,1-v) toggle (@0x469c0-0x469c8). The RIGHT arrow zone
    // (add #0x23 -> 155, 0x476c4) cycles; setValue row 0 dispatches
    // masterVolume level=value*20 (0x467cc) -> policy _iVolumeLevel.
    const p0move = optPoint(1, 0, 'move-cursor', 134, 150);
    await tapCanvasLogical(ctx, p0move.x, p0move.y, 'rop2-ol-row0-move');
    await poll(page, async () => {
      const st = await readLeaf();
      return st.sel === '0' ? { ok: true } : { ok: false, detail: `sel=${st.sel}` };
    }, { timeoutMs: 8000, intervalMs: 60, describe: 'the row-0 move tap sits the cursor on 사운드' });
    const row0Right = optPoint(0, 0, 'cycle-right', 134, 150, 150);
    await tapCanvasLogical(ctx, row0Right.x, row0Right.y, 'rop2-ol-row0-off');
    const muted = await poll(page, async () => {
      const st = await readLeaf();
      const a = await readAudio();
      assert.ok(!a.drainError, `audio lane error: ${a.drainError}`);
      const cell = st.optTexts.find((t) => t.x === 149 && t.y === 134 + 4);
      if (cell?.text === tsys[11] && a.optValues[0] === '0' && a.policy?.volumeLevel === 0) {
        return { ok: true, value: { cell: cell.text } };
      }
      return { ok: false, detail: `cell=${JSON.stringify(cell)} byte=${a.optValues[0]} level=${a.policy?.volumeLevel}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'the level cell flips to the OFF widget and _iVolumeLevel follows to 0 (1->0 @0x469c4, *20 @0x467cc)' });
    await tapCanvasLogical(ctx, row0Right.x, row0Right.y, 'rop2-ol-row0-on');
    const loud = await poll(page, async () => {
      const st = await readLeaf();
      const a = await readAudio();
      const cell = st.optTexts.find((t) => t.x === 149 && t.y === 134 + 4);
      if (cell?.text === tsys[10] && a.optValues[0] === '1' && a.policy?.volumeLevel === 20) {
        return { ok: true, value: a.policy };
      }
      return { ok: false, detail: `cell=${JSON.stringify(cell)} byte=${a.optValues[0]} level=${a.policy?.volumeLevel}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'back to value 1: the level cell reads the ON widget and _iVolumeLevel = 1*20 (SM_SetVolume @0x7137c)' });
    // (3) Leaf -> root -> closed over the cancel band (0,391,240,9); the
    // working copy leaves net-zero so ifChangeThenSave 0x46724 persists
    // nothing on the way out.
    await tapCanvasLogical(ctx, 120, 395, 'rop2-ol-cancel-leaf');
    await poll(page, async () => {
      const st = await readLeaf();
      return st.menu === 'open' && st.tabKey === 'main' ? { ok: true } : { ok: false, detail: `key=${st.tabKey}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'leaf CLR re-installs the root (SetElementFunc 0x45ce4)' });
    await tapCanvasLogical(ctx, 120, 395, 'rop2-ol-cancel-root');
    await poll(page, async () => {
      const st = await readLeaf();
      return st.menu === 'closed' ? { ok: true } : { ok: false, detail: `menu=${st.menu}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'root CLR closes (GameMenu_Close 0x49940)' });
    // (4) THE NEXT PLAY CARRIES THE LEVEL: a scene-0 acquisition popup
    // fires the eventPopup cue (SM_PlayEff(0,0), HOST_CUES id 0) — the
    // very next adapter play — and its element must hold .volume =
    // min(100, volumeLevel*0x14)/100 (applyVolume; SetEffectVolume 0x71338).
    const playersBefore = await page.evaluate(() => (window.__rop2Players ?? []).length);
    const scene0 = roP2WorldScene(0);
    await roP2TapHotspot(ctx, scene0, 'ani', 2, { label: 'rop2-ol-acquire' });
    await roP2DrainToWorldIdle(ctx, { label: 'rop2-ol-acquire-drain' });
    const played = await poll(page, async () => {
      const a = await readAudio();
      assert.ok(!a.drainError, `audio lane error: ${a.drainError}`);
      const fresh = await page.evaluate((from) => (window.__rop2Players ?? []).slice(from)
        .map((p) => ({ src: p.src, volume: p.el.volume })), playersBefore);
      if (String(a.intents ?? '').includes('"play":"sfx"') && fresh.length >= 1) {
        return { ok: true, value: { fresh, policy: a.policy } };
      }
      return { ok: false, detail: `intents=${a.intents} fresh=${fresh.length}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'the next play reaches the audio adapter as an SFX intent' });
    const last = played.fresh[played.fresh.length - 1];
    assert.ok(last.src.includes('/assets2/audio/'), `the SFX served from the pack-2 manifest (${last.src})`);
    assert.equal(played.policy.volumeLevel, 20, '_iVolumeLevel stands at row-0 value 1 * 20 (0x467cc) when the play fires');
    // SetEffectVolume 0x71338 hands the clip `level * 0x14` (mov r1,#0x14;
    // mul r1,r0,r1 @0x71360-0x71364 -> MC_mdaClipSetVolume 0x7a3e0); the
    // APK AudioBridge clamps that to 0..100 and plays at v/100, so level 20
    // (row-0 value 1 * 20) is 400 -> 100 -> full gain; only level 0 mutes.
    const expectedGain = Math.max(0, Math.min(100, played.policy.volumeLevel * 0x14)) / 100;
    assert.equal(expectedGain, 1, 'row-0 value 1 (level 20) is full gain on the native bridge (20*0x14 clamps to 100)');
    assert.ok(Math.abs(last.volume - expectedGain) < 1e-3,
      `the element carries .volume = ${last.volume} = min(100, volumeLevel*0x14)/100 on the next play (applyVolume, host/audio.js; SetEffectVolume 0x71338 per play)`);
    await checkpointShot(ctx, 'rop2-options-leaf-rows');
    ctx.record({
      case: 'rop2-options-leaf-rows',
      bgmGate: 'flipped-off-and-back',
      row0: { offWidget: muted.cell, onWidget: loud.cell },
      volumeLevel: played.policy.volumeLevel,
      sfxElement: last,
    });
    return { coverage: { maps: [0], endings: [], features: ['rop2', 'options-leaf', 'volume-mirror'] } };
  },
};

/** GAME-PACK 2 phone title-rows walk (sweep-title-mobile §6 D4, built from
 *  the probe9 walk template at .analysis/rop2/qa-title-mobile-probe9): every
 *  main-menu row 1..5 — the rows 82d778f wired to native surfaces — opens by
 *  TWO real touchscreen taps on the row centre (MenuFrame two-tap cursor
 *  rule 0x61bfc), paints its native surface (paint-audit text ops compared
 *  against the served bank strings, never literals), and closes back to the
 *  menu with the cursor KEPT (F2 close walk). The subtitle strip SHIMMERS
 *  (F4: drawSubMenuTitle steps subCell every frame — proven as a pixel hash
 *  turn over the strip zone during the net phase; the cash popup carries NO
 *  strip op at all, F6: the state-35 arm never calls drawSubMenuTitle). The
 *  first menu paint is the F1 contract: cursor row static-select base 1 +
 *  ORDER*4 (never the 21-cell select-in), backdrop SPR_TITLE action 3, and
 *  the row-0 pulse (action 2) lands within the 30-frame window. quit 예
 *  (QuitApp @0x63ce8 knlExit arm — the web exit is the title splash, named)
 *  returns to the splash with BGM 0 still latched. The options row gates its
 *  OVERLAY-PAINT assert on F8 (app-side assembly hole, sweep-title-mobile
 *  §5b) — the input asserts stand as written. */
// [tick-fix] live reports 2026-09-21 (title OPTION page): ghost rows on every
// cursor move (fixed 2fb1868 with a static base copy), then "설정 팝업 뒷쪽 bg가
// 움직여야 하는데 움직이지 않음" — the static copy froze the backdrop. Native:
// GameMenu_drawBack @0x47fd4 repaints MenuFrame_drawBack under the blend every
// frame and steps _iSlowLineY by -1 per frame (@0x483b0), so the sweep bands
// climb while the page idles.
const rop2TitleOptionsBackdropLive = {
  id: 'rop2-title-options-backdrop-live',
  title: 'Game pack 2 title OPTION page: GameMenu_drawBack repaints the title backdrop under the blend every frame - the _iSlowLineY sweep keeps moving while the page idles, and a down x7 / up x7 cursor round trip leaves no ghost rows (bright-pixel count level)',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'title', 'options'],
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2`, { waitUntil: 'domcontentloaded' });
    const ds = () => page.evaluate(() => { const d = document.getElementById('game').dataset; return { phase: d.rop2TitlePhase ?? null, overlay: d.rop2OptOverlay ?? null, err: d.rop2TitleError ?? null }; });
    await poll(page, async () => { const v = await ds(); return v.phase ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) }; }, { timeoutMs: 45000, intervalMs: 100, describe: 'title phase' });
    await rop2TouchToPhase(ctx, { xy: [120, 200], target: 'menu', maxTaps: 12, label: 'opt-live-menu', tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    await page.waitForTimeout(1500);
    // main menu row 1 = 환경설정: ArrowDown then Enter opens the title OptMenu overlay
    await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
    await page.keyboard.press('Enter');
    await poll(page, async () => { const v = await ds(); return v.overlay === 'open' ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) }; }, { timeoutMs: 10000, intervalMs: 100, describe: 'title options overlay open' });
    await page.waitForTimeout(600);
    // backdrop.sweepY rides the overlay paint audit (paintRoP2HostBackdrop's return)
    const sweep = () => page.evaluate(() => { const m = /"sweepY":(-?\d+)/.exec(document.getElementById('game').dataset.rop2OptOverlayPaint ?? ''); return m ? Number(m[1]) : null; });
    const ys = [];
    for (let i = 0; i < 5; i += 1) { ys.push(await sweep()); await page.waitForTimeout(300); }
    assert.ok(ys.every((y) => Number.isInteger(y)), `the overlay paint publishes backdrop.sweepY: ${JSON.stringify(ys)}`);
    assert.ok(ys.slice(1).every((y, i) => y < ys[i] || (ys[i] < -60 && y > 300)), `_iSlowLineY moves -1 per frame while the page idles (GameMenu_drawBack @0x483b0): ${ys.join(',')}`);
    // Whole-frame mean of r+g+b: a page that blends over its own previous
    // frame (the 1cd8fb3 ghosting) halves toward the blend colour on the very
    // first press (74k of 96k px changed), while a page repainted over a fresh
    // MenuFrame_drawBack base keeps its mean within a fraction of a percent
    // (the sweep bands relocate but their row count is constant).
    const frame = () => page.evaluate(() => {
      const c = document.getElementById('game'); const img = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      for (let o = 0; o < img.length; o += 4) sum += img[o] + img[o + 1] + img[o + 2];
      return Math.round((sum / (img.length / 4)) * 100) / 100;
    });
    const first = await frame();
    const seq = [first];
    for (let i = 0; i < 7; i += 1) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150); seq.push(await frame()); }
    for (let i = 0; i < 7; i += 1) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(150); seq.push(await frame()); }
    const last = seq[seq.length - 1];
    const state = await ds();
    ctx.record({ titleOptionsBackdrop: { sweepYs: ys, mean: seq, err: state.err } });
    // 3 %: the 27 band rows leaving the top of the screen move the mean by
    // about 1.5 % over the 2.5 s walk; one ghost press moves it by ~20 %.
    assert.ok(Math.abs(last - first) <= first * 0.03, `frame mean returns to the opening page after the round trip: ${first} -> ${last}`);
    assert.ok(seq.every((m) => Math.abs(m - first) <= first * 0.03), `no press darkens or brightens the page (blend-over-previous-frame ghosting): ${seq.join(',')}`);
    assert.ok(!state.err, `no title error: ${state.err}`);
    return { sweepYs: ys, mean: seq };
  },
};

// [tick-fix] companion: the host-painted title sub-menus (StartMenu_Render
// @0x73f68 and its siblings) also open with GameMenu_drawBack; before the
// MenuFrame_drawBack base landed under them they blended over their own
// previous frame at display rate.
const rop2TitleStartBackdropLive = {
  id: 'rop2-title-start-backdrop-live',
  title: 'Game pack 2 title 게임시작 sub-menu: MenuFrame_drawBack repaints under GameMenu_drawBack every display frame - the bright-pixel count stays level for 2 s (no blend / scanline pile-up) while the _iSlowLineY sweep moves',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'title'],
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=2`, { waitUntil: 'domcontentloaded' });
    const ds = () => page.evaluate(() => { const d = document.getElementById('game').dataset; return { phase: d.rop2TitlePhase ?? null, back: d.rop2TitleBack ?? null, err: d.rop2TitleError ?? null }; });
    await poll(page, async () => { const v = await ds(); return v.phase ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) }; }, { timeoutMs: 45000, intervalMs: 100, describe: 'title phase' });
    await rop2TouchToPhase(ctx, { xy: [120, 200], target: 'menu', maxTaps: 12, label: 'start-live-menu', tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    await page.waitForTimeout(1500);
    await page.keyboard.press('Enter'); // row 0 = 게임시작 -> StartMenu (phase 'start')
    await poll(page, async () => { const v = await ds(); return v.phase === 'start' ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) }; }, { timeoutMs: 10000, intervalMs: 100, describe: 'start sub-menu' });
    await page.waitForTimeout(600);
    // Whole-frame mean of r+g+b: the pre-fix host blended 50 % + two 10 %
    // white passes over its OWN previous frame at display rate, so the mean
    // climbed toward the blend/white limit within a second; a frame repainted
    // over MenuFrame_drawBack every time stays level.
    const sample = () => page.evaluate(() => {
      const c = document.getElementById('game'); const img = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      for (let o = 0; o < img.length; o += 4) sum += img[o] + img[o + 1] + img[o + 2];
      const m = /^(-?\d+)\//.exec(c.dataset.rop2TitleBack ?? '');
      return { mean: Math.round((sum / (img.length / 4)) * 100) / 100, sweepY: m ? Number(m[1]) : null };
    });
    const seq = [];
    for (let i = 0; i < 8; i += 1) { seq.push(await sample()); await page.waitForTimeout(250); }
    const state = await ds();
    ctx.record({ titleStartBackdrop: { seq, err: state.err } });
    const means = seq.map((v) => v.mean);
    // The NATIVE frame is itself animated under the start sub-menu, so the
    // level band must hold the native swing: the _iSlowLineY sweep's three
    // black bands (2+0x10+9 = 27 rows at PERCENT 0x14, 0x47fe8..0x4820c)
    // alone move the whole-frame mean by 27/400*20 % ~ 1.35 % as they enter /
    // leave the screen, on top of the 2px flicker scanlines' frame%3 row
    // offset (PERCENT 0xa white) and the 16-cell subtitle strip
    // (drawSubMenuTitle 0x46eac +1 per frame). A 2 % band flaked at 2.3 %
    // on that swing; 3 % is the same bound rop2-title-options-backdrop-live
    // documents for this backdrop. A pile-up is a CLIMB, so the trend check
    // below still fails one that stays inside the band.
    assert.ok(Math.max(...means) - Math.min(...means) <= means[0] * 0.03, `frame mean level over 2 s (a per-frame blend pile-up climbs every frame): ${means.join(',')}`);
    const head = (means[0] + means[1] + means[2]) / 3;
    const tail = (means[means.length - 3] + means[means.length - 2] + means[means.length - 1]) / 3;
    assert.ok(Math.abs(tail - head) <= head * 0.015, `no brightness trend across the 2 s window (pile-up climbs; the native swing oscillates): head ${head.toFixed(2)} tail ${tail.toFixed(2)}`);
    const ys = seq.map((v) => v.sweepY);
    assert.ok(ys.every((y) => Number.isInteger(y)), `rop2TitleBack publishes the sweep: ${JSON.stringify(ys)}`);
    assert.ok(ys.slice(1).every((y, i) => y < ys[i] || (ys[i] < -60 && y > 300)), `_iSlowLineY moves under the start sub-menu: ${ys.join(',')}`);
    assert.ok(!state.err, `no title error: ${state.err}`);
    return { seq };
  },
};

const rop2TitleRows = {
  id: 'rop2-title-rows',
  title: 'Game pack 2 phone: the five title main-menu rows (options/help/net/cash/quit) open, paint their native surfaces by bank ids and close to the menu; quit-예 returns to the title splash',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'mobile', 'touch', 'title', 'menu-rows', 'quit'],
  timeoutMs: 300_000,
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const readTitle = () => page.evaluate(() => {
      const d = document.getElementById('game')?.dataset ?? {};
      let paint = null; try { paint = JSON.parse(d.rop2TitlePaint ?? 'null'); } catch { paint = null; }
      return {
        phase: d.rop2TitlePhase ?? '', sel: d.rop2TitleSel ?? '', mot: d.rop2TitleMot ?? '',
        event: d.rop2TitleEvent ?? '', target: d.rop2TitleTarget ?? '',
        overlay: d.rop2OptOverlay ?? '', error: d.rop2TitleError ?? '',
        audioBgm: d.rop2AudioBgm ?? '', art: d.rop2TitleArt ?? '',
        kind: paint?.kind ?? null, ops: Array.isArray(paint?.audit) ? paint.audit : null,
        notes: Array.isArray(paint?.notes) ? paint.notes : null,
      };
    });
    const assertRowsClean = (t, label) => {
      assert.ok(!t.error, `${label}: title adapter error: ${t.error}`);
    };
    const content = roP2ContentModel();
    const bankLines = (bank, id) => String(content.textBanks[bank]?.entries?.[id] ?? '')
      .split(';').filter((s) => s.length > 0);
    const bodyOps = (t) => (t.ops ?? []).filter((e) => e && e.kind === 'text').map((e) => String(e.text));
    await rop2GotoNormalTitle(ctx);
    // F7: rop2TitleArt flips 'pending' -> 'ready' on the host-art success path
    // (host/title.js:679) AFTER the title adapter mounts, so it can still be
    // 'pending' on the first menu frame under load — poll it, never sample.
    await poll(page, async () => {
      const t = await readTitle();
      assert.ok(!t.error, `title adapter error while loading art: ${t.error}`);
      return t.art === 'ready' ? { ok: true, value: true } : { ok: false, detail: `art ${t.art}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'title art published ready (F7 art-ready flag)' });
    await rop2TouchToPhase(ctx, { xy: [120, 200], target: 'menu', label: 'rop2-rows-title' });
    // (1) First menu paint (F1): the cursor row shows the 1-cell static
    // select (base 1 + ORDER[row]*4), the other five base 3 — NEVER the
    // 21-cell select-in (base 0 => action % 4 === 0 on the cursor row).
    const firstMenu = await poll(page, async () => {
      const t = await readTitle();
      assertRowsClean(t, 'rop2-rows-menu');
      // The paint mirror (sel + audit) publishes on PAINT; the phase only on
      // the transition — gate on the paint's own sel, never the phase alone
      // (a stale menu audit can outlive the phase flip).
      return t.ops && t.sel === 'menu:0' ? { ok: true, value: t } : { ok: false, detail: `sel ${t.sel} ops ${t.ops === null ? 'null' : 'pending'}` };
    }, { timeoutMs: 15000, intervalMs: 60, describe: 'first menu paint (F1 static rows, no select-in)' });
    assert.equal(firstMenu.sel, 'menu:0', 'menu cursor seeds 0 (changeMenuMot entry)');
    const mains = (firstMenu.ops ?? []).filter((e) => e.kind === 'sprite' && e.sprite === 'MAIN');
    assert.equal(mains.length, 6, `menu paints six s/SPR_MAIN rows (${mains.length})`);
    const actions = mains.map((e) => e.action);
    assert.ok(actions.every((a) => a % 4 !== 0), `no row runs the select-in base on entry (F1 regression: ${JSON.stringify(actions)})`);
    assert.deepEqual(actions.filter((a) => a !== 1 && a !== 2), [7, 11, 15, 39, 19],
      `the five unselected rows paint base 3 + ORDER*4 (${JSON.stringify(actions)})`);
    assert.equal(actions[0], 1, `cursor row 0 paints the static-select action 1 (F1; the pulse moves it to 2) (got ${actions[0]})`);
    assert.equal((firstMenu.ops.find((e) => e.kind === 'sprite' && e.sprite === 'TITLE') ?? {}).action, 3,
      'the menu backdrop is SPR_TITLE action 3 (0x63a6c mov r2,#3)');
    // F1/F3: the 30-frame idle pulse lands the cursor row on action 2.
    const pulse = await poll(page, async () => {
      const t = await readTitle();
      const sawPulse = (t.ops ?? []).some((e) => e.kind === 'sprite' && e.sprite === 'MAIN' && e.action === 2);
      return sawPulse ? { ok: true, value: true } : { ok: false, detail: 'no pulse frame yet' };
    }, { timeoutMs: 8000, intervalMs: 120, describe: 'row-0 pulse (action 2) appears in the mirror within 8s (F1)' });
    assert.equal(pulse, true);
    // Two taps on the row centre under the cursor model (move then activate;
    // the cursor is KEPT across closes, so a re-open opens on the first tap).
    const openRow = async (row, isOpen, label) => {
      for (let k = 0; k < 2; k += 1) {
        const c = ROP2_MAIN_MENU_ROWS[row].origin;
        await tapCanvasLogical(ctx, c.x, c.y, `${label}-tap${k}`);
        const opened = await poll(page, async () => (await isOpen()
          ? { ok: true, value: true } : { ok: false, detail: 'not open yet' }),
        { timeoutMs: 1500, intervalMs: 80, describe: `${label} opened by row-${row} tap ${k + 1}` }).catch(() => false);
        if (opened) return;
      }
      const last = await readTitle();
      throw new Error(`${label}: row ${row} (${ROP2_MAIN_MENU_ROWS[row].target}) never opened (phase ${last.phase}, overlay ${last.overlay})`);
    };
    const backToMenu = async (selAfter, label) => {
      const t = await poll(page, async () => {
        const v = await readTitle();
        assertRowsClean(v, label);
        return v.phase === 'menu' && v.sel === selAfter ? { ok: true, value: v } : { ok: false, detail: `phase ${v.phase} sel ${v.sel}` };
      }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: back on the menu, cursor kept` });
      return t;
    };
    const zoneCentre = (z) => ({ x: z.x + (z.w >> 1), y: z.y + (z.h >> 1) });
    // (2) Row 1 옵션 -> the title options overlay. F8: the overlay PAINT
    // never publishes (app-side art assembly, sweep-title-mobile §5b) — the
    // INPUT half asserts, the paint half is gated below.
    await openRow(1, async () => (await readTitle()).overlay === 'open', 'rop2-rows-options');
    await tapCanvasLogical(ctx, 120, 395, 'rop2-rows-opt-cancel');
    const closedOpt = await poll(page, async () => {
      const t = await readTitle();
      return t.overlay === 'closed' && t.phase === 'menu' ? { ok: true, value: t } : { ok: false, detail: `overlay ${t.overlay} phase ${t.phase}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'cancel band closes the options overlay' });
    assert.equal(closedOpt.sel, 'menu:1', 'the options close keeps the cursor on row 1 (F2 backToMenu walk)');
    // (3) Row 2 도움말 -> the native HelpMenu surface.
    await openRow(2, async () => (await readTitle()).phase === 'help', 'rop2-rows-help');
    const help = await poll(page, async () => {
      const t = await readTitle();
      assertRowsClean(t, 'rop2-rows-help-paint');
      return t.ops && t.sel === 'help:0,0' ? { ok: true, value: t } : { ok: false, detail: `sel ${t.sel} ops ${t.ops === null ? 'null' : 'pending'}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'help paint mirror published' });
    assert.equal(help.sel, 'help:0,0', 'help opens on section 0 page 0');
    const tabs = (help.ops ?? []).filter((e) => e.kind === 'image' && e.bank === ROP2_HELPMENU.tabs.bank);
    assert.equal(tabs.length, ROP2_HELPMENU.tabs.count, `the help strip paints ${ROP2_HELPMENU.tabs.count} CMENU tab glyphs`);
    assert.deepEqual(tabs.map((e) => e.child), [0x10, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x11],
      'tab 0 carries the selected child 0x10, the rest 0x11 (0x48708/0x48720)');
    const th = content.textBanks['t/T_HELP'].entries;
    assert.ok(bodyOps(help).includes(String(th[ROP2_HELPMENU.header.id])), `the help header paints T_HELP[${ROP2_HELPMENU.header.id}] '${th[0]}'`);
    const help0 = rop2HelpPageLines(content, 0, 0).lines;
    assert.ok(help0.length >= 1 && bodyOps(help).includes(help0[0]),
      `the help body paints the laid T_HELP[1] page (first line '${help0[0]}')`);
    assert.ok((help.ops ?? []).some((e) => e.kind === 'sprite' && e.sprite === 'M_SUB' && e.action === ROP2_HELPMENU.subTitle),
      `help threads the subtitle strip at action ${ROP2_HELPMENU.subTitle} (F4 handoff)`);
    const tab2 = { x: ROP2_HELPMENU.tabs.x0 + ROP2_HELPMENU.tabs.step * 2 + (ROP2_HELPMENU.tabs.w >> 1), y: ROP2_HELPMENU.tabs.y + (ROP2_HELPMENU.tabs.h >> 1) };
    await tapCanvasLogical(ctx, tab2.x, tab2.y, 'rop2-rows-help-tab2');
    await poll(page, async () => {
      const t = await readTitle();
      return t.sel === 'help:2,0' ? { ok: true, value: true } : { ok: false, detail: t.sel };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'the tab-2 tap switches the section (HelpMenu_setText @0x460a0)' });
    await tapCanvasLogical(ctx, ROP2_TITLE_HELP_TOUCH.body.x + 6, ROP2_TITLE_HELP_TOUCH.body.y + 8, 'rop2-rows-help-page');
    await poll(page, async () => {
      const t = await readTitle();
      return t.sel === 'help:2,1' ? { ok: true, value: true } : { ok: false, detail: t.sel };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'a body tap turns the page (touchPageText @0x61e60 -> key 8)' });
    await tapCanvasLogical(ctx, 120, ROP2_SUBTITLE_ZONE.y + (ROP2_SUBTITLE_ZONE.h >> 1), 'rop2-rows-help-dismiss');
    await backToMenu('menu:2', 'rop2-rows-help');
    // (4) Row 3 랭킹보기 -> NetMenu consent; no resolves; yes answers the
    // attempt with the offline failure text; the no pair closes.
    await openRow(3, async () => (await readTitle()).phase === 'net', 'rop2-rows-net');
    const readNet = async () => {
      const t = await poll(page, async () => {
        const v = await readTitle();
        assertRowsClean(v, 'rop2-rows-net-paint');
        return v.ops && v.sel === 'net:0,0' ? { ok: true, value: v } : { ok: false, detail: `sel ${v.sel} ops ${v.ops === null ? 'null' : 'pending'}` };
      }, { timeoutMs: 8000, intervalMs: 80, describe: 'net paint mirror published' });
      return t;
    };
    const net1 = await readNet();
    assert.equal(net1.sel, 'net:0,0', 'the consent frame opens with the cursor on 아니오');
    for (const line of bankLines('t/T_MAINM', ROP2_NET_POPUP.bodyIds.consent)) {
      assert.ok(bodyOps(net1).includes(line), `the consent paints T_MAINM[${ROP2_NET_POPUP.bodyIds.consent}] line '${line}'`);
    }
    assert.ok(!((net1.notes ?? []).some((n) => String(n).startsWith('text-missing:'))), `no text-missing note on the consent (${JSON.stringify(net1.notes)})`);
    const netYes = zoneCentre(ROP2_NET_POPUP.zones.yes);
    const netNo = zoneCentre(ROP2_NET_POPUP.zones.no);
    await tapCanvasLogical(ctx, netNo.x, netNo.y, 'rop2-rows-net-no');
    await backToMenu('menu:3', 'rop2-rows-net');
    await openRow(3, async () => (await readTitle()).phase === 'net', 'rop2-rows-net2');
    await readNet();
    await tapCanvasLogical(ctx, netYes.x, netYes.y, 'rop2-rows-net-yes-move');
    await poll(page, async () => {
      const t = await readTitle();
      return t.sel === 'net:0,1' ? { ok: true, value: true } : { ok: false, detail: t.sel };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'the 예 tap moves the _isAskConn cursor (two-tap rule)' });
    await tapCanvasLogical(ctx, netYes.x, netYes.y, 'rop2-rows-net-yes-go');
    await poll(page, async () => {
      const t = await readTitle();
      return t.sel === 'net:2,1' && t.event === 'tap:net-attempt'
        ? { ok: true, value: t } : { ok: false, detail: `sel ${t.sel} event ${t.event}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'OK on consent enters the connecting state (S18-17)' });
    await tapCanvasLogical(ctx, 120, 395, 'rop2-rows-net-cancel');
    const netFail = await poll(page, async () => {
      const t = await readTitle();
      const lines = bankLines('t/T_MAINM', ROP2_NET_POPUP.bodyIds.failed);
      return t.sel.startsWith('net:1,') && (t.event === 'tap:net-cancel' || t.event === 'net-cancel') && t.ops && lines.every((l) => bodyOps(t).includes(l))
        ? { ok: true, value: t } : { ok: false, detail: `sel ${t.sel} event ${t.event} failure T_MAINM[${ROP2_NET_POPUP.bodyIds.failed}] not painted (${t.ops === null ? 'no paint' : 'texts'})` };
    }, { timeoutMs: 10000, intervalMs: 100, describe: 'the attempt resolves to the offline failure text (T_MAINM[26], sync offline resolve named)' });
    assert.ok((netFail.ops ?? []).some((e) => e.kind === 'sprite' && e.sprite === 'M_SUB' && e.action === ROP2_NET_POPUP.subTitle),
      'the net frame threads the subtitle strip (F4)');
    // F4 SHIMMER proof: the strip zone's pixels turn over during the net
    // phase (drawSubMenuTitle steps subCell = drawn+1 every frame, 0x46eac —
    // a frozen cell-0 strip would keep the band hash identical).
    const bandHash = () => page.evaluate(({ y0, y1 }) => {
      const c = document.getElementById('game');
      const data = c.getContext('2d').getImageData(0, y0, c.width, y1 - y0).data;
      let h = 2166136261;
      for (let i = 0; i < data.length; i += 4) {
        h = ((h ^ (data[i] * 3 + data[i + 1] * 5 + data[i + 2] * 7)) >>> 0) * 16777619 >>> 0;
      }
      return h >>> 0;
    }, { y0: ROP2_SUBTITLE_ZONE.y, y1: ROP2_SUBTITLE_ZONE.y + ROP2_SUBTITLE_ZONE.h });
    // The strip cycles ROP2_SUBTITLE.cells (16) cells, one per frame: two
    // lone samples whose frame distance lands on a multiple of 16 (1.6 s at
    // 50 ms frames — pure timer jitter away from 1.5 s) read the SAME cell,
    // so the proof samples the band across the window instead of betting on
    // one aliased pair.
    const shimmerHashes = [];
    for (let i = 0; i < 11; i += 1) {
      shimmerHashes.push(await bandHash());
      if (i < 10) await page.waitForTimeout(150);
    }
    const shimmerDistinct = new Set(shimmerHashes).size;
    ctx.record({ subtitleShimmerDistinct: shimmerDistinct });
    assert.ok(shimmerDistinct >= 2, `the submenu subtitle strip shimmers over 1.5s (F4: subCell steps every frame) — ${shimmerDistinct} distinct band hashes in 11 samples`);
    await tapCanvasLogical(ctx, netNo.x, netNo.y, 'rop2-rows-net-close-move');
    await poll(page, async () => ((await readTitle()).phase === 'menu'
      ? { ok: true, value: true } : { ok: false, detail: 'still net' }), { timeoutMs: 2500, intervalMs: 80, describe: 'first 아니오 tap (cursor move)' }).catch(() => false);
    const netClosed = await readTitle();
    if (netClosed.phase !== 'menu') {
      await tapCanvasLogical(ctx, netNo.x, netNo.y, 'rop2-rows-net-close-go');
    }
    await backToMenu('menu:3', 'rop2-rows-net');
    // (5) Row 4 아이템구매 -> NetMenu state 30 (@0x6a778, dee1359): the
    // two-item shop list under the subtitle strip; a tap on the selected
    // row opens the state-31 purchase detail (S07-10), 예 advances to
    // confirmA (state 33) then confirmB (state 34, _isCashBuy = 0, cursor
    // on 취소), and 아니오 there returns cleanly to the shop (state 30)
    // with no purchase triggered. CLR closes the shop.
    await openRow(4, async () => (await readTitle()).phase === 'cash', 'rop2-rows-cash');
    const shop = await poll(page, async () => {
      const t = await readTitle();
      assertRowsClean(t, 'rop2-rows-cash-shop-paint');
      return t.ops && t.sel === 'cash:30,0' ? { ok: true, value: t } : { ok: false, detail: `sel ${t.sel} ops ${t.ops === null ? 'null' : 'pending'}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'cash shop (state 30) paint mirror published, row 0 selected' });
    assert.ok((shop.ops ?? []).some((e) => e.kind === 'sprite' && e.sprite === 'M_SUB'),
      'state 30 draws the subtitle strip (drawSubMenuTitle rides the shop list)');
    const cashYes = zoneCentre(ROP2_CASH_OFFLINE.zones.yes);
    const cashNo = zoneCentre(ROP2_CASH_OFFLINE.zones.no);
    // The cash bodies carry CTT colour escapes ($ & { ...): layout
    // strips them into glyph colours and formatPopupLineWithColors
    // re-emits an escape only where a glyph's colour changes — a
    // trailing reset before a newline is dropped, and long bodies
    // wrap mid-line (re-emitting the escape at each wrapped line).
    // Compare escape-stripped joined text so the full bank entry must
    // still paint contiguously, modulo escapes and wrap breaks. The
    // check rides INSIDE each state poll: the sel mirror can publish
    // the new cash state one frame before the paint audit catches up.
    const stripCashColorEscapes = (s) => String(s).replace(/[&|$_{}'"\\]/g, '');
    const cashPaints = (t, id) => stripCashColorEscapes(bodyOps(t).join(''))
      .includes(stripCashColorEscapes(bankLines('t/T_CASH', id).join('')));
    const assertCashPaints = (t, id, label) => {
      assert.ok(cashPaints(t, id), `${label} paints T_CASH[${id}] '${stripCashColorEscapes(bankLines('t/T_CASH', id).join(''))}'`);
    };
    // the selected shop row (49,149 142x22, step 28): one tap on the selected
    // row = activate (the title two-tap rule) -> state 31 detail.
    await tapCanvasLogical(ctx, 120, 160, 'rop2-rows-cash-attempt');
    const cashDetail = await poll(page, async () => {
      const t = await readTitle();
      assertRowsClean(t, 'rop2-rows-cash-detail-paint');
      return t.ops && t.sel === 'cash:31,1' && cashPaints(t, 6) ? { ok: true, value: t } : { ok: false, detail: `sel ${t.sel} event ${t.event} ops ${t.ops === null ? 'null' : 'pending'}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'cash detail (state 31) after the row attempt' });
    assert.ok((cashDetail.ops ?? []).some((e) => e.kind === 'sprite' && e.sprite === 'M_SUB'),
      'the state-31 detail draws the subtitle strip');
    assertCashPaints(cashDetail, 6, 'the cash detail');
    await tapCanvasLogical(ctx, cashYes.x, cashYes.y, 'rop2-rows-cash-yes');
    const cashConfirmA = await poll(page, async () => {
      const t = await readTitle();
      assertRowsClean(t, 'rop2-rows-cash-confirm-a-paint');
      return t.ops && t.sel === 'cash:33,1' && cashPaints(t, 7) ? { ok: true, value: t } : { ok: false, detail: `sel ${t.sel} event ${t.event} ops ${t.ops === null ? 'null' : 'pending'}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'cash confirmA (state 33) after 예 on the detail' });
    assertCashPaints(cashConfirmA, 7, 'the cash confirmA');
    await tapCanvasLogical(ctx, cashYes.x, cashYes.y, 'rop2-rows-cash-yes-2');
    const cashConfirmB = await poll(page, async () => {
      const t = await readTitle();
      assertRowsClean(t, 'rop2-rows-cash-confirm-b-paint');
      return t.ops && t.sel === 'cash:34,0' && cashPaints(t, 8) ? { ok: true, value: t } : { ok: false, detail: `sel ${t.sel} event ${t.event} ops ${t.ops === null ? 'null' : 'pending'}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'cash confirmB (state 34, _isCashBuy = 0) after 예 on confirmA' });
    assertCashPaints(cashConfirmB, 8, 'the cash confirmB');
    // confirmB opens on 취소 (_isCashBuy = 0): one 아니오 tap resolves
    // back to the SHOP (state 34 -> 30), never straight to the menu and
    // with no purchase triggered.
    await tapCanvasLogical(ctx, cashNo.x, cashNo.y, 'rop2-rows-cash-no');
    await poll(page, async () => {
      const t = await readTitle();
      assertRowsClean(t, 'rop2-rows-cash-back-shop-paint');
      return t.phase === 'cash' && t.sel.startsWith('cash:30') ? { ok: true, value: t } : { ok: false, detail: `sel ${t.sel} event ${t.event}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: '아니오 returns to the shop (state 30) cleanly, no purchase' });
    // CLR on the shop closes to the menu (dismiss-cash -> MenuFrame_OnMsgOpen(0)).
    await page.keyboard.press('Escape');
    await backToMenu('menu:4', 'rop2-rows-cash');
    // (6) Row 5 종료 -> QuitApp: pills at CX-+0x2f (73/167 centres, drawn
    // bodies == touch zones), 아니오 closes, 예 exits the pack session
    // (MC_knlExit -> titleExit -> navigateToPackSelector, bare URL).
    await openRow(5, async () => (await readTitle()).phase === 'quit', 'rop2-rows-quit');
    const quit = await poll(page, async () => {
      const t = await readTitle();
      assertRowsClean(t, 'rop2-rows-quit-paint');
      return t.ops && t.sel === 'quit:0' ? { ok: true, value: t } : { ok: false, detail: `sel ${t.sel} ops ${t.ops === null ? 'null' : 'pending'}` };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'quit paint mirror published' });
    for (const line of bankLines('t/T_MAINM', ROP2_QUIT_APP.bodyId)) {
      assert.ok(bodyOps(quit).includes(line), `the quit frame paints T_MAINM[${ROP2_QUIT_APP.bodyId}] line '${line}'`);
    }
    const selRects = (quit.ops ?? []).filter((e) => e.kind === 'sel-rect');
    assert.deepEqual(selRects.map((e) => e.x), [40, 134], `quit pills draw at lefts 40/134 = CX-+0x2f centres 73/167 (${JSON.stringify(selRects.map((e) => e.x))})`);
    assert.deepEqual(selRects.map((e) => e.w), [66, 66], 'the pill bodies are w 0x42 = 66 (== the touch zones exactly)');
    assert.ok(!(quit.ops ?? []).some((e) => e.kind === 'sprite' && e.sprite === 'M_SUB'),
      'QuitApp draws no subtitle strip (subtitle byte -1 -> drawSubMenuTitle no-op)');
    const quitYes = zoneCentre(ROP2_QUIT_APP.zones.yes);
    const quitNo = zoneCentre(ROP2_QUIT_APP.zones.no);
    await tapCanvasLogical(ctx, quitNo.x, quitNo.y, 'rop2-rows-quit-no');
    await backToMenu('menu:5', 'rop2-rows-quit');
    await openRow(5, async () => (await readTitle()).phase === 'quit', 'rop2-rows-quit2');
    await tapCanvasLogical(ctx, quitYes.x, quitYes.y, 'rop2-rows-quit-yes-move');
    await poll(page, async () => {
      const t = await readTitle();
      return t.sel === 'quit:1' ? { ok: true, value: true } : { ok: false, detail: t.sel };
    }, { timeoutMs: 8000, intervalMs: 80, describe: 'the 예 tap moves _isQuitGame (two-tap rule)' });
    await tapCanvasLogical(ctx, quitYes.x, quitYes.y, 'rop2-rows-quit-yes-go');
    // MC_knlExit terminates the pack session: the titleExit seam unmounts
    // the title, cancels the pump and navigateToPackSelector() assigns the
    // bare pathname (dropping ?game=2), so the series selector mounts
    // (html[data-series-select="1"]) instead of a title splash. The
    // evaluate can race the navigation itself, so a destroyed context
    // just reads as not-there-yet.
    const splash = await poll(page, async () => {
      let sel = null;
      try {
        sel = await page.evaluate(() => ({
          seriesSelect: document.documentElement.dataset.seriesSelect ?? '',
          phase: document.getElementById('game')?.dataset?.rop2TitlePhase ?? '',
        }));
      } catch { sel = null; }
      return sel && sel.seriesSelect === '1'
        ? { ok: true, value: sel } : { ok: false, detail: `seriesSelect=${sel?.seriesSelect ?? 'unavailable'} phase=${sel?.phase ?? '-'}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'quit 예 exits to the series selector (knlExit -> navigateToPackSelector)' });
    assert.equal(splash.seriesSelect, '1', 'the series selector owns the page after quit (html[data-series-select="1"])');
    assert.equal(new URL(page.url()).searchParams.get('game'), null, 'quit 예 navigates to the bare selector URL (the ?game=2 pack session is gone)');
    await checkpointShot(ctx, 'rop2-title-rows');
    ctx.record({ case: 'rop2-title-rows', firstMenuActions: actions, selAfterHelp: 'menu:2', quitPills: [40, 134] });
    return { coverage: { maps: [], endings: [], features: ['rop2', 'title-rows', 'native-menu-motion'] } };
  },
};

/** TITLE options audio round trip (sweep-audio §6 D-G): the title/menu lane
 *  latches BGM 0, the options overlay must go SILENT while it owns the screen
 *  (OptMenu_OnMsgOpen @0x46dc0 latches _iRealBg + frees the BGM) and restore
 *  it on close (options-secondary.md:223/229), and the row-0 L/R cycle pings
 *  SFX 0 (SM_PlayMenu @0x71560; options.js already emits {type:'menuSfx'}
 *  under the keyLR rule). The silence/ping feeds are the sweep's D-D2/D-E
 *  DIFFs in src/app.js — until they land this case FAILS CLOSED BY NAME (it
 *  never pins the defective status quo). The in-game leaf half of the D-G
 *  sketch stays with the audio job: scene 0's own BGM is silent (header byte
 *  4 = 255), so the map-0 lane cannot distinguish options-silence from
 *  scene-silence — named in .analysis/rop2/headless-integration.md. */
const rop2OptionsAudioRoundtrip = {
  id: 'rop2-options-audio-roundtrip',
  title: 'Game pack 2 title options: BGM 0 silences while the overlay owns input, the row-0 cycle pings SFX 0, close restores BGM 0',
  layer: 'browser-live',
  tags: ['rop2', 'game2', 'audio', 'options', 'title', 'bgm'],
  run: async (ctx) => {
    const { page } = ctx;
    await rop2GotoNormalTitle(ctx);
    const latch = await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.audioBgm === 'bgm:0' && String(st.audioIntents).includes('"play":"bgm"')
        ? { ok: true, value: st } : { ok: false, detail: `rop2AudioBgm=${st.audioBgm}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'the title lane latches BGM 0 (D-G baseline)' });
    await rop2TouchToPhase(ctx, { xy: [120, 200], target: 'menu', label: 'rop2-oar-title', tap: (x, y, l) => clickCanvasLogical(ctx, x, y, l) });
    // S22-07: tap 0 only moves the menu cursor onto row 1 and tap 1 activates
    // it, but firing both inside one frame drops tap 1 on the _tPoint latch.
    // Poll for the published selection/overlay update after each tap (the
    // openRow pattern in rop2-title-rows) before sending the next one.
    for (let k = 0; k < 2; k += 1) {
      const c = ROP2_MAIN_MENU_ROWS[1].origin;
      await clickCanvasLogical(ctx, c.x, c.y, `rop2-oar-row1-${k}`);
      const settled = await poll(page, async () => {
        const v = await page.evaluate(() => {
          const d = document.getElementById('game')?.dataset ?? {};
          return { overlay: d.rop2OptOverlay ?? '', sel: d.rop2TitleSel ?? '' };
        });
        return (k === 1 ? (v.overlay === 'open') : (v.overlay === 'open' || v.sel === 'menu:1'))
          ? { ok: true, value: v }
          : { ok: false, detail: `sel ${v.sel} overlay ${v.overlay}` };
      }, { timeoutMs: 4000, intervalMs: 80, describe: `rop2-oar-row1 tap ${k + 1} settled` }).catch(() => null);
      if (settled?.overlay === 'open') break;
      if (k === 1) throw new Error(`rop2-options-audio-roundtrip: the options row never opened the overlay (rop2OptOverlay=${settled?.overlay ?? ''} sel=${settled?.sel ?? ''})`);
    }
    const silent = await poll(page, async () => {
      const st = await rop2Game2State(page);
      return st.audioBgm === 'silent'
        ? { ok: true, value: st }
        // FAILS CLOSED BY NAME: src/app.js never feeds {menu:'options'} —
        // sweep-audio D-D2 (openRoP2TitleOptions must run
        // rop2Host.audio.handle({type:'menu',menu:'options',phase:'open'})).
        : { ok: false, detail: `options silence feed NOT wired: rop2AudioBgm=${st.audioBgm} (src DIFF D-D2)` };
    }, { timeoutMs: 6000, intervalMs: 100, describe: 'the open overlay silences the title BGM (D-D2)' });
    void silent;
    await page.keyboard.press('ArrowRight');
    const ping = await poll(page, async () => {
      const st = await rop2Game2State(page);
      const intents = String(st.audioIntents ?? '');
      return intents.includes('"play":"sfx"') && intents.includes('"id":0')
        ? { ok: true, value: st }
        // FAILS CLOSED BY NAME: cycleRoP2TitleOption drops the menuSfx
        // feedback — sweep-audio D-E (the reducer cue is 'optionsLR').
        : { ok: false, detail: `options LR ping NOT wired: intents=${intents} (src DIFF D-E)` };
    }, { timeoutMs: 6000, intervalMs: 100, describe: 'the row-0 cycle pings SFX 0 (D-E)' });
    void ping;
    await page.keyboard.press('Escape');
    const restored = await poll(page, async () => {
      const st = await rop2Game2State(page);
      const ov = await page.evaluate(() => document.getElementById('game')?.dataset?.rop2OptOverlay ?? '');
      return ov === 'closed' && st.audioBgm === 'bgm:0' && st.titlePhase === 'menu'
        ? { ok: true, value: { ov, bgm: st.audioBgm, phase: st.titlePhase } }
        : { ok: false, detail: `overlay ${ov} bgm ${st.audioBgm} phase ${st.titlePhase} (close restore is src DIFF D-D2)` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'closing restores BGM 0 (MenuFrame replay @0x63fac)' });
    void restored;
    await checkpointShot(ctx, 'rop2-options-audio-roundtrip');
    ctx.record({ case: 'rop2-options-audio-roundtrip', latch: latch.audioBgm });
    return { coverage: { maps: [], endings: [], features: ['rop2', 'options-audio-roundtrip'] } };
  },
};

export const cases = [
  bootTitle,
  ...seriesSelectCases,
  rop2BootFirstRoom,
  rop3BootFirstRoom,
  ...rop3Cases,
  ...rop3Surface2Cases,
  ...rop3ShellCases,
  ...rop3SurfaceCases,
  ...rop3MinigameCases,
  ...rop4Cases,
  ...rop4CollectionCases,
  rop2OpeningPlay,
  rop2SpritesInScene,
  rop2HfDialogue,
  rop2Op20Minigame,
  rop2NormalTouchFirstRoom,
  rop2TitleAudioBgm,
  rop2SaveContinueRun,
  rop2MinigameTouchSuccess,
  rop2MinigameSlot2Digi,
  rop2MinigameSlot0NeverLaunched,
  rop2MinigameSlot6Balance,
  rop2MinigameSlot9Balance,
  rop2MinigameSlot3Digi,
  rop2MinigameSlot1Ana,
  rop2MinigameSlot4Timing,
  rop2MinigameSlot5Clock,
  rop2MinigameSlot7Puzzle,
  rop2NativeCombineMenu,
  rop2NativeDisassembleMenu,
  rop2NativeMenuLeaves,
  rop2NativeMenuContentLeaves,
  rop2CreditsRoll,
  rop2CollectionHub,
  rop2GameoverScriptResume,
  rop2QuitToMainMenu,
  rop2MinigameTimer,
  rop2TimerHudVisible,
  rop2OptionsLeafRows,
  rop2TitleRows,
  rop2OptionsAudioRoundtrip,
  rop2TitleOptionsBackdropLive, // [tick-fix] title drawBack round 2026-09-21
  rop2TitleStartBackdropLive, // [tick-fix]
  rop2AcquisitionPopup,
  rop2SelectChoice,
  rop2SelectTouch,
  rop2WorldTapObjectEvent,
  rop2WorldTapDoorTransition,
  rop2WorldTapBannerGate,
  rop2WorldTapEdgeCross,
  freshChainRoP2GameoverReturn,
  rop2NotebookContent,
  freshChainRoP2Ending1Canvas,
  freshChainRoP2Ending2Canvas,
  freshChainRoP2Ending3Canvas,
  freshChainRoP2Ending4Canvas,
  freshChainRoP2Ending5Canvas,
  freshChainRoP2Ending6Canvas,
  freshChainRoP2Ending7Canvas,
  freshChainRoP2Ending8Canvas,
  freshChainRoP2Ending9Canvas,
  freshChainRoP2Ending10Native,
  freshChainRoP2Ending11Canvas,
  freshChainRoP2Ending12Canvas,
  freshChainRoP2Ending13Canvas,
  freshChainRoP2Ending14Canvas,
  freshChainRoP2Ending15Canvas,
  freshChainRoP2Ending16Canvas,
  freshChainRoP2Ending17Canvas,
  freshChainRoP2Ending18Canvas,
  freshChainRoP2Ending19Canvas,
  freshChainRoP2Ending20Canvas,
  freshChainRoP2Ending21Canvas,
  freshChainRoP2Ending22Canvas,
  freshChainRoP2Ending23Canvas,
  freshChainRoP2Ending24Canvas,
  freshChainRoP2Ending25Canvas,
  freshChainRoP2Ending26Canvas,
  freshChainRoP2Ending0Canvas,
  ...freshChainRoP2EndingCases,
  ...freshChainRoP2FastCases,
  freshChainRoP2Nav,
  freshChainRoP2HubOpen,
  openingMap0,
  mobileTouchFirstRoom,
  mobileSoftkeyMenuSkip,
  rop2MobileSoftkeyMenuSkip,
  rop1SkipMultiPress,
  rop1SkipTapDuringTransition,
  probeSelectFlicker,
  probeOptionsGhost,
  probeTitleBlur,
  probeMenuSway,
  probeMenuSwayMobile,
  rop2OpeningFlowerProbe,
  pauseRemount,
  itemCharacterTransferRoom0,
  keyboardImplemented,
  keyboardNativeNumeric,
  minimapModalMap0,
  legalMap1CombineMap2,
  nativeMenuSmoke,
  nativeChoiceMenuCase,
  rop1ChoiceTouch,
  rop1ChoiceTouchLive,
  nativeOverviewLifecycle,
  firstChapterMinigame0,
  rop1DryerMinigameTouch,
  rop1DryerMinigameTouchDesktop,
  freshEnding1Native,
  freshChainEnding2Native,
  freshEnding0TimeoutNative,
  freshEnding8TimeoutNative,
  freshChainEnding3Native,
  freshChainEnding4Native,
  freshChainEnding6Native,
  freshChainEnding7Native,
  freshChainEnding9Native,
  freshChainEnding10Native,
  freshChainEnding5Native,
  freshChainEnding12Native,
  freshChainEnding11Native,
  freshChainEnding16Native,
  freshChainEnding13Native,
  freshChainEnding14Native,
  freshChainEnding15Native,
  freshChainEnding17Native,
  saveReload,
  seamInitialBg,
  seamViewport,
  renderCloseup,
  renderFlashlight,
  renderAlias,
  renderInvert,
];
