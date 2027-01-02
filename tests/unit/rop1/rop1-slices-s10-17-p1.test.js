// Consolidated unit suite (31 source files): tests/unit/rop1/rop1-slices-s10-17-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { choiceRequestFor } from '../../../src/packs/rop1/domain/native-choice-state.js';
import { trackNativeNotebookColor } from '../../../src/packs/rop1/domain/native-notebook-color.js';
import { armCombineSlot, checkNativeCursorContact, combineItems, disassembleItem, findRecipe, inspectItem, isRoomIdle, openTransferSlot, recipesForItem, restorePopupArmedTuple, savePopupArmedTuple, transferItemTo, unlockedCharacters } from '../../../src/packs/rop1/application/player-actions.js';
import * as playerActions from '../../../src/packs/rop1/application/player-actions.js';
import { decodeFunctionChunk } from '../../../src/platform/classic/script.js';
import { changeNextUseItem, createGameState, getSwitchChar, getSwitchKeyword, getSwitchQuest, insertItem, setSwitchEvent, setSwitchKeyword, setUseChar, setUseItemSlot } from '../../../src/platform/classic/state.js';
import { APPROVED_CHOICE_LABEL_CORRECTIONS, GameHaltError, GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { buildSteamDrawList, createSteamVisual, steamHitFromPoint, steamTopmostDrawnAt } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { buildWallDrawList, createWallVisual, wallHitFromPoint } from '../../../src/packs/rop1/domain/minigames/wall.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { buildNativeChoicePlan } from '../../../src/packs/rop1/presentation/render/native-choice.js';
import { describeCursor, resolveCursorMode } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../../../src/platform/classic/native-hud.js';
import { overviewFullInitialize, overviewKeyboardTabChange } from '../../../src/packs/rop1/presentation/render/native-menu-overview.js';
import { describeNativeMenuDraw } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { characterDetailPlan, characterListPlan, createRecordingAdapter, keywordDetailComposedPlan, keywordDetailPlan, keywordMenuPlan, paintPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { ENDING_DETAIL } from '../../../src/packs/rop1/presentation/render/native-title-menu.js';
import { drawLaidOutPage, layoutText, servedDialogueText } from '../../../src/platform/classic/text.js';
import * as textModule from '../../../src/platform/classic/text.js';
import { applyPngColorkey, groupChildren, loadManifest } from '../../../src/resources/assets.js';
import { getCharacterProfile, getCombinationInput, getCombinationResult, getEndingDsc, getItemMixIdx, getKeywordDsc, getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { createBusyFrame } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { CHOICE_WIDE_B, createNativeChoice, pointInRowInclusive } from '../../../src/packs/rop1/presentation/ui/native-choice.js';
import { choiceTabAvailable, createNativeMenu, resolveMenuAction } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { isPhoneKeyEvent } from '../../../src/packs/rop1/presentation/ui/native-phone-keys.js';
import { advanceOwner, buildCharacterRows, buildKeywordEnabledIds, createCharacterDetail, createKeywordDetail, createKeywordMenu, createMenuOwner, DETAIL_BODY, isLiveFor, keywordCategoryZone, keywordCellZone, keywordDetailKey, keywordDetailTouch, keywordKey, keywordTouch, restampState } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import * as model from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import * as completeness from '../../../tools/asset-completeness-rop123.mjs';
import { loadDialogueChoiceModules, makeDialogueChoiceHost } from '../../../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { createRop1HostContext, disposeRop1HostContext } from '../../helpers/rop1-host-test-harness.js';
import { createMinimapController } from '../../../src/packs/rop1/adapters/minimap-hud.js';
import { inventoryHost } from '../../helpers/s11-inventory-host.js';
import { audioFrameHost } from '../../helpers/s18-audio-host.js';
import { nativeS18R3 } from '../../helpers/s18-r3-native.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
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

// --- tests/rop1-s10-02-b235-choice-confirm-retire.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s10-02-b235-choice-confirm-retire", async () => {
// Approved ROP1-B235 (S10-02): confirming a choice while its prompt page is
// still typing must retire the prompt box on the first textbox service tick.
//
// Native path (ELF libroomofprey1.arm32):
//  - EventMgr_KeyPressed 0x37980 stores popup phase 8, 0x37988 calls
//    setQuestSwitch and 0x37990 tail-calls EventMgr_keyPressedInTextBox
//    (0x35450: _proceedTalk = 1).
//  - EventMgr_tickMovie 0x37d44 checks isSelectPopup and calls
//    EventMgr_tickTextBox 0x373a0 (0x37ed4).
//  - EventMgr_tickTextBox's page-still-typing arm 0x373e0..0x373fc only
//    completes the page and clears _proceedTalk; the page-complete arm
//    0x37418..0x37444 calls EventMgr_initTextBox at 0x3746c and retires.
//  - EventMgr_drawTextFrame 0x36f14 picks MENU CLR through
//    GameFrame_drawGameRBack while isSelectPopup is true (0x36f2c) and the
//    phase-0 SKIP raster through GameFrame_drawGameSkip (0x36f7c).
//
// The APK therefore keeps the completed prompt through the eight confirm
// paints and draws it with SKIP after the bars (the original bug). The
// approved correction retires a confirmed choice's box in the same service
// tick, so the textbox region of the first confirm frame equals the
// late-confirm frame and no SKIP label appears before the follow-up event.
//
// This test drives the shipped map 113 entry choice through the real VM
// (GameSession + public/assets/maps.json), the real native choice controller,
// the actual app.js choiceConfirmRow / tickDialogueReveal / gameStep, and the
// actual buildSceneState + planHudForSnapshot scene builder.

const root = resolve(__TESTS_DIR, '..');
// The genuine modular Pack-1 stack (installed by the dialogue-choice audit
// host) already provides advanceInput/afterResume/frameLoop/nextTickAnchor/
// choiceConfirmRow/choiceSelectRow/handleChoiceKey/cursorForSnapshot on c.
const host = {};
const empty = () => {};

function imageDimensionsFromManifest() {
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8'));
  const imageById = new Map(manifest.images.map(image => [image.id, image]));
  const dimensions = {};
  for (const record of manifest.records) {
    const name = record.name ?? '';
    if (!name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    const image = imageById.get(record.imageIds?.[0]);
    if (Number.isInteger(id) && image) dimensions[id] = { w: image.width, h: image.height };
  }
  return dimensions;
}

async function makeShippedChoice() {
  const modules = await loadDialogueChoiceModules(root);
  const h = makeDialogueChoiceHost(host, modules, { opcode: 51, text: 'ABCD', command: [51, 7, 8, 9, 3, 4] });
  const c = h.ctx;
  const mapsJson = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'), 'utf8'));
  const spritesJson = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8'));
  const imageDimensions = imageDimensionsFromManifest();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(113);
  let snap = session.snapshot();
  for (let i = 0; i < 4000 && snap.wait !== 'select'; i++) {
    snap = session.tick();
    if (snap.wait === 'dialogue') {
      session.advanceDialogue();
      snap = session.snapshot();
    }
  }
  assert.equal(snap.wait, 'select', 'shipped map 113 entry choice is reachable');
  assert.equal(snap.mapId, 113);
  assert.equal(snap.select?.opcode, 51);
  session.gamePack = { ...session.gamePack, id: 1 };
  const owner = {
    session,
    id: snap.select.id,
    controller: createNativeChoice(choiceRequestFor(snap)),
    pendingPoint: null,
    textboxProceed: undefined,
  };
  Object.assign(c, {
    request: 1,
    lastPanelSig: null,
    pendingActions: [],
    paintBusy: false,
    paintOwner: { busy: () => c.paintBusy },
    appHidden: false,
    runAction: (_label, action) => action(1),
    requestAnimationFrame: empty,
    tickTimer: empty,
    resumeTimer: empty,
    revalidateMenuOwnership: empty,
    consumeEntryEffects: empty,
    reportError: error => { throw error; },
    timerStatusText: () => 'off',
    session,
    choiceOwner: owner,
    lastSnap: session.snapshot(),
    maps: session.mapsById,
    imageDimensions,
    planHudForSnapshot,
    ROP1_HUD_DESCRIPTOR,
  });
  c.pagesCache = {
    key: null,
    pages: [],
    textbox: null,
    nativePagePending: false,
    nativeRevealPage: 0,
    nativeRawOffset: 0,
  };
  c.pageIndex = 0;
  c.revealShown = 0;
  c.gameFrame = 0;
  session.drainEffects();
  await h.paint();
  return { h, c, session, owner, body: session.dialogue };
}

function frame(c, session) {
  const scene = c.buildSceneState(session.snapshot());
  return {
    retired: c.pagesCache.nativeTextboxRetired === true,
    shown: c.revealShown,
    text: scene.text !== null,
    frame: scene.frame !== null,
    arrow: scene.arrow !== null,
    right: scene.hud?.textRight ?? null,
  };
}

async function revealWholePage(c) {
  for (let i = 0; i < 20; i++) {
    const page = c.pagesCache.pages[c.pageIndex];
    if (page && c.pagesCache.nativeRawOffset >= page.rawEnd) return;
    await c.gameStep(1);
  }
  const page = c.pagesCache.pages[c.pageIndex];
  assert.ok(page && c.pagesCache.nativeRawOffset >= page.rawEnd, 'prompt page finished typing');
}

test('Approved ROP1-B235 (S10-02): an early choice confirm retires the prompt like a late confirm', async () => {
  // Early: OK one real VM tick after the choice appears, while its prompt page
  // is still typing (native _talkPageOffset < _talkPageTotalLength, 0x373dc).
  const early = await makeShippedChoice();
  await early.c.gameStep(1);
  const earlyPage = early.c.pagesCache.pages[early.c.pageIndex];
  assert.ok(earlyPage, 'dialogue layout built the shipped prompt page');
  assert.ok(early.c.pagesCache.nativeRawOffset < earlyPage.rawEnd, 'prompt page is still typing');
  assert.equal(early.session.select.confirmed, false);
  early.c.choiceConfirmRow(0, early.owner.id);
  assert.equal(early.session.select.confirmed, true);
  assert.equal(early.owner.controller.snapshot().phase, 8);
  assert.equal(early.owner.textboxProceed.textbox, early.body);
  assert.equal(getSwitchQuest(early.session.game, 20), 1, 'OK still commits the quest switch');
  // The first textbox service after OK is the APK's page-still-typing arm
  // (0x373e0..0x373fc); the approved correction retires in that same tick.
  await early.c.gameStep(1);
  assert.equal(early.session.wait, 'select');
  assert.equal(early.session.select.id, early.owner.id);
  assert.equal(early.c.pagesCache.nativeTextboxRetired, true, 'partial prompt retires in one step');
  assert.equal(early.c.revealShown, 0);
  assert.equal(early.owner.textboxProceed, null);
  const earlyFirst = frame(early.c, early.session);
  assert.deepEqual(earlyFirst, {
    retired: true, shown: 0, text: false, frame: false, arrow: false, right: null,
  });
  for (let phase = 8; phase >= 1; phase--) {
    assert.equal(early.owner.controller.snapshot().phase, phase);
    assert.deepEqual(frame(early.c, early.session), earlyFirst, `confirm phase ${phase}`);
    assert.equal(early.owner.controller.onPaintSuccess().effect, 'painted');
    if (phase > 1) await early.c.gameStep(1);
  }
  assert.equal(early.owner.controller.snapshot().phase, 0);
  await early.c.gameStep(1); // phase-0 close: finishSelectResume, yieldTo opcode20
  assert.equal(early.session.wait, 'yieldTo');
  assert.equal(early.session.yieldTo.op, 20);
  assert.equal(early.session.select, null);
  assert.deepEqual(frame(early.c, early.session), earlyFirst, 'phase-0 close never revives the prompt');
  assert.equal(early.c.buildSceneState(early.session.snapshot()).hud?.textRight ?? null, null,
    'no SKIP label between the choice and its follow-up event');
  await early.c.gameStep(1); // EventMgr_endEvent -> initTextBox replaces the event
  assert.equal(early.session.wait, 'dialogue');
  assert.notEqual(early.session.dialogue, early.body, 'opcode20 hands over to a fresh textbox');

  // Late: the same choice after the prompt finished typing. The APK already
  // retires here (0x37418..0x3746c); the correction must leave it unchanged.
  const late = await makeShippedChoice();
  await revealWholePage(late.c);
  assert.equal(late.session.select.confirmed, false);
  late.c.choiceConfirmRow(0, late.owner.id);
  await late.c.gameStep(1);
  assert.equal(late.c.pagesCache.nativeTextboxRetired, true);
  const lateFirst = frame(late.c, late.session);
  assert.deepEqual(lateFirst, earlyFirst, 'early and late confirm first frames are identical');
  assert.equal(lateFirst.right, null);
});

test('Approved ROP1-B235 (S10-02): an unconfirmed typing prompt keeps its box and MENU label', async () => {
  const { c, session, owner } = await makeShippedChoice();
  for (let i = 0; i < 3; i++) await c.gameStep(1);
  assert.equal(session.select.confirmed, false);
  assert.notEqual(c.pagesCache.nativeTextboxRetired, true);
  const scene = c.buildSceneState(session.snapshot());
  assert.notEqual(scene.text, null, 'unconfirmed prompt still draws');
  assert.equal(scene.hud.textRight, 'menu', 'isSelectPopup phase 9 keeps MENU CLR');
  assert.equal(owner.controller.snapshot().phase, 9);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s10-b333-choice-labels.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s10-b333-choice-labels", async () => {
/**
 * Approved ROP1-B333 (S10-01, round 30): five choice labels whose shipped
 * script strings carry spacing slips; the APK serves them verbatim.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_drawSelectBar
 * 0x358d0 calls EventMgr_getString 0x35280 at 0x3594c and draws the
 * returned string verbatim at 0x35acc/0x35b1c; EventMgr_getString 0x35280
 * adds the _evtText base to EventMgr_getStringOffset 0x35218 output with
 * no text transform. Map 24 #26 ('범인은 셋중에') was already corrected by
 * ROP1-B319 and is out of scope here.
 *
 * The port serves the standard spellings below for pack 1 only, through the
 * same approved choice-label path (APPROVED_CHOICE_LABEL_CORRECTIONS /
 * GameSession.servedChoiceLabel); each corrected label keeps one line in
 * the 162 px choice bar (layout rule).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;

/** [mapId, chunkId, optionIndex, textId, shipped, served] for B333. */
const B333 = [
  [4, 23, 0, 58, '다음방으로 이동', '다음 방으로 이동'],
  [18, 5, 1, 15, '가만 두었다', '가만두었다'],
  [50, 7, 1, 106, '못생긴게 당연', '못생긴 게 당연'],
  [116, 9, 0, 54, '사건현장에 장치가 있었다', '사건 현장에 장치가 있었다'],
  [116, 25, 2, 167, '제 3의 인물', '제3의 인물'],
];

function runToSelect(mapId, chunkId) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(mapId);
  const m = mapsJson.maps.find((x) => x.id === mapId);
  session.funcQueue = [{ id: chunkId, pc: 0, instructions: session.decodeFunction(m, chunkId) }];
  session.wait = null;
  session.dialogue = null;
  session.tick(50);
  for (let steps = 0; steps < 400; steps += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'select') return snap;
    if (snap.error) throw new Error(`map ${mapId} chunk ${chunkId} select run halted: ${JSON.stringify(snap.error)}`);
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'effect' || snap.wait === 'mapEffect' || snap.wait === 'blind'
      || snap.wait === 'camera' || snap.wait === 'animation' || snap.wait === 'yield') session.tick(500);
    else session.tick(50);
  }
  throw new Error(`map ${mapId} chunk ${chunkId} select run did not reach select`);
}

test('ROP1-B333 (S10-01): five labels serve standard spellings on the production path', () => {
  for (const [mapId, chunkId, optionIndex, textId, shipped, served] of B333) {
    assert.equal(mapText(mapId, textId), shipped, `map ${mapId}:${textId} ships the slipped string`);
    const snap = runToSelect(mapId, chunkId);
    assert.equal(snap.select.options[optionIndex].labelTextId, textId,
      `map ${mapId} chunk ${chunkId} option ${optionIndex} is text ${textId}`);
    assert.equal(snap.select.options[optionIndex].labelText, served,
      `map ${mapId}:${textId} VM serves the approved label`);
    const req = choiceRequestFor(snap);
    assert.equal(req.labels[optionIndex], served,
      `map ${mapId}:${textId} choiceRequestFor carries the approved label`);
    const plan = buildNativeChoicePlan(createNativeChoice(req).snapshot());
    assert.equal(plan.rows[optionIndex].label, served,
      `map ${mapId}:${textId} native choice plan draws the approved label`);
    assert.equal(plan.rows[optionIndex].lines.length, 1,
      `map ${mapId}:${textId} approved label keeps 1 line in the 162px bar`);
    assert.equal(plan.rows[optionIndex].text.width, CHOICE_WIDE_B - 14,
      'choice bar text width is 162px');
    assert.deepEqual(plan.rows[optionIndex].lines, [served],
      `map ${mapId}:${textId} choice bar line text`);
  }
});

test('ROP1-B333 (S10-01): neighbouring labels stay as shipped (no orphan corrections)', () => {
  // Map 116 #31 already ships the standard '제3의 인물' and must not be
  // correction-targeted; map 24 #26 stays under ROP1-B319 only.
  const control = runToSelect(116, 4);
  const opt31 = control.select.options.find((o) => o.labelTextId === 31);
  assert.ok(opt31, 'map 116 chunk 4 has option 31');
  assert.equal(mapText(116, 31), '제3의 인물', 'map 116:31 ships the standard form');
  assert.equal(opt31.labelText, '제3의 인물', 'map 116:31 serves as shipped');
  assert.equal(APPROVED_CHOICE_LABEL_CORRECTIONS.find((c) => c.mapId === 116 && c.textId === 31), undefined,
    'map 116:31 is not declared');
  const b319 = APPROVED_CHOICE_LABEL_CORRECTIONS.filter((c) => c.approved === 'ROP1-B319');
  assert.equal(b319.length, 1, 'exactly one B319 choice-label correction is declared');
});

test('ROP1-B333 (S10-01): corrections are declared in the VM table and SERVED_TEXT_OVERRIDES', () => {
  const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.filter((c) => c.approved === 'ROP1-B333');
  assert.equal(declared.length, 5, 'exactly five B333 choice-label corrections are declared');
  for (const [mapId, , , textId, shipped, served] of B333) {
    const c = declared.find((d) => d.mapId === mapId && d.textId === textId);
    assert.ok(c, `map ${mapId}:${textId} must be declared`);
    assert.deepEqual({ ...c }, { mapId, textId, shipped, served, approved: 'ROP1-B333' });
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = completeness.SERVED_TEXT_OVERRIDES[1]?.[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs equals the shipped string`);
    assert.equal(o.port, served, `${bank}#${textId} port equals the declared served string`);
    assert.equal(o.approvedId, 'ROP1-B333', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B333 (S10-01): packs 2-6 keep shipped text', () => {
  for (const [mapId, , , textId, shipped] of B333) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
    session.gamePack = { id: 2 };
    session.loadMap(mapId);
    assert.equal(session.servedChoiceLabel(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s10-b374-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s10-b374-text", async () => {
/**
 * Approved ROP1-B374 (S10-V03): two choice-adjacent misspellings.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 serves the shipped strings verbatim: map 116 string 56
 * '시작부터 죽은 자가 너희를 위험해 빠뜨렸다?' and map 109 string 82
 * '}여새를 몰아 고쳐쥔 무기를 들고 달려가려는 찰나,&'. The port serves
 * the standard spelling for exactly those ids (src/render/text.js),
 * keeping the drawn pages/lines.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id) => ({
  ...imageById.get(id),
  index: rpt1Record.imageIds.indexOf(id),
}));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const fallbackDims = Object.values(imageDimensions)[0];
for (const map of mapsJson.maps) {
  if (!imageDimensions[map.imageId]) imageDimensions[map.imageId] = fallbackDims;
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;

function layoutShape(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    sourceText: laid.sourceText,
    laid,
  };
}

const LINES = [
  [116, 56, '시작부터 죽은 자가 너희를 위험해 빠뜨렸다?', '시작부터 죽은 자가 너희를 위험에 빠뜨렸다?'],
  [109, 82, '}여새를 몰아 고쳐쥔 무기를 들고 달려가려는 찰나,&', '}여세를 몰아 고쳐쥔 무기를 들고 달려가려는 찰나,&'],
];

test('ROP1-B374 (S10-V03): dialogue lines serve the corrected text on Pack 1 only', () => {
  for (const [mapId, textId, shipped, standard] of LINES) {
    assert.equal(mapText(mapId, textId), shipped, `map ${mapId}:${textId} ships raw`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.equal(served, standard, `map ${mapId}:${textId} serves corrected`);
    assert.equal(textModule.approvedOpeningText(shipped), standard, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped`);
  }
});

test('ROP1-B374 (S10-V03): dialogue layout keeps pages and lines at width 218', () => {
  for (const [mapId, textId, shipped] of LINES) {
    const after = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(after.pages, before.pages, `map ${mapId}:${textId} pages unchanged`);
    const beforeTotal = before.lines.reduce((a, b) => a + b, 0);
    const afterTotal = after.lines.reduce((a, b) => a + b, 0);
    assert.ok(afterTotal <= beforeTotal, `map ${mapId}:${textId} adds no line`);
    const beforeTexts = before.laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    const afterTexts = after.laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    afterTexts.forEach((text, i) => {
      const wasPunct = beforeTexts[i] && beforeTexts[i].length > 0 && '.,!?;:'.includes(beforeTexts[i][0]);
      const isPunct = text.length > 0 && '.,!?;:'.includes(text[0]);
      assert.ok(!isPunct || wasPunct, `map ${mapId}:${textId} no new punct-start line`);
    });
  }
});

test('ROP1-B374 (S10-V03): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of LINES) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B374 (S10-V03): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of LINES) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B374'), `${bank}#${textId} approved id`);
  }
});

test('ROP1-B374 (S10-V03): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  assert.ok(textSrc.includes('// Approved ROP1-B374 (S10-V03):'), 'marker present in text.js');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s10-b375-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s10-b375-text", async () => {
/**
 * Approved ROP1-B375 (S10-V04): choice-adjacent spacing slips.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 serves the shipped strings verbatim. The port serves the
 * standard spacing for exactly those ids (src/render/text.js), keeping
 * the drawn pages/lines:
 *  - 50:30 '성격나쁜' -> '성격 나쁜' (extends the ROP1-B321
 *    '궁금해 하는' entry on the same line),
 *  - 10:18 '밑도끝도' -> '밑도 끝도',
 *  - 0:96 '보기드문' -> '보기 드문', '정신나간' -> '정신 나간',
 *  - 24:72 '자 들' -> '자들',
 *  - 101:42 '시간동안' -> '시간 동안',
 *  - 33:85 '모른다고 밖에' -> '모른다고밖에',
 *  - 101:53 '도망 갔겠지' -> '도망갔겠지'.
 * 31:112 is already corrected by ROP1-B364 ('이런곳' -> '이런 곳') and
 * is skipped. 17:61 and 31:114 are left as shipped: spacing them would
 * wrap the box to an extra line starting with punctuation ('?' / '.').
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id) => ({
  ...imageById.get(id),
  index: rpt1Record.imageIds.indexOf(id),
}));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const fallbackDims = Object.values(imageDimensions)[0];
for (const map of mapsJson.maps) {
  if (!imageDimensions[map.imageId]) imageDimensions[map.imageId] = fallbackDims;
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;

function layoutShape(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    sourceText: laid.sourceText,
    laid,
  };
}

const LINES = [
  [50, 30, '{이런 성격나쁜 중년에 대해 궁금해 하는 사람도 있다니 놀라울 따름이네요.&', '{이런 성격 나쁜 중년에 대해 궁금해하는 사람도 있다니 놀라울 따름이네요.&'],
  [10, 18, '}밑도끝도 없이 이거라니 무엇을..?&', '}밑도 끝도 없이 이거라니 무엇을..?&'],
  [0, 96, '..이거, 요즘 세상에 보기드문 정신나간 자식 아냐!', '..이거, 요즘 세상에 보기 드문 정신 나간 자식 아냐!'],
  [24, 72, '}..이미 죽은 자 들 안에 범인이 있을지 모른다는 생각을 했다.&', '}..이미 죽은 자들 안에 범인이 있을지 모른다는 생각을 했다.&'],
  [101, 42, '}길지 않은 시간동안 덩치 큰 주환씨를 해치려면 더 빠른 방법이 있었을 것이다.&', '}길지 않은 시간 동안 덩치 큰 주환씨를 해치려면 더 빠른 방법이 있었을 것이다.&'],
  [33, 85, '}분하지만 아무것도 모른다고 밖에 말할 수 없었다.&', '}분하지만 아무것도 모른다고밖에 말할 수 없었다.&'],
  [101, 53, '어딜 가긴, 어디론가 도망 갔겠지. 저 앞의 방도 있고 비밀통로도 있을지 알게 뭐야!', '어딜 가긴, 어디론가 도망갔겠지. 저 앞의 방도 있고 비밀통로도 있을지 알게 뭐야!'],
];
// Layout rule left-outs (see header): [mapId, textId, shipped, corrected candidate].
const LEFT_OUT = [
  [17, 61, '}잠깐, 뭐가 지금 어떻게 되고 있는거야?&', '}잠깐, 뭐가 지금 어떻게 되고 있는 거야?&'],
  [31, 114, '}모두 입모아 [즐쳐드셈!]이라고 외쳤다.&', '}모두 입 모아 [즐쳐드셈!]이라고 외쳤다.&'],
];

test('ROP1-B375 (S10-V04): dialogue lines serve the corrected text on Pack 1 only', () => {
  for (const [mapId, textId, shipped, standard] of LINES) {
    assert.equal(mapText(mapId, textId), shipped, `map ${mapId}:${textId} ships raw`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.equal(served, standard, `map ${mapId}:${textId} serves corrected`);
    assert.equal(textModule.approvedOpeningText(shipped), standard, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped`);
  }
});

test('ROP1-B375 (S10-V04): dialogue layout keeps pages and lines at width 218', () => {
  for (const [mapId, textId, shipped] of LINES) {
    const after = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(after.pages, before.pages, `map ${mapId}:${textId} pages unchanged`);
    const beforeTotal = before.lines.reduce((a, b) => a + b, 0);
    const afterTotal = after.lines.reduce((a, b) => a + b, 0);
    assert.ok(afterTotal <= beforeTotal, `map ${mapId}:${textId} adds no line`);
    const beforeTexts = before.laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    const afterTexts = after.laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    afterTexts.forEach((text, i) => {
      const wasPunct = beforeTexts[i] && beforeTexts[i].length > 0 && '.,!?;:'.includes(beforeTexts[i][0]);
      const isPunct = text.length > 0 && '.,!?;:'.includes(text[0]);
      assert.ok(!isPunct || wasPunct, `map ${mapId}:${textId} no new punct-start line`);
    });
  }
});

test('ROP1-B375 (S10-V04): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of LINES) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B375 (S10-V04): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of LINES) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B375'), `${bank}#${textId} approved id`);
  }
});

test('ROP1-B375 (S10-V04): 31:112 stays the ROP1-B364 correction (skipped)', () => {
  const shipped = mapText(31, 112);
  assert.equal(shipped, '이런곳일수록 더 들어가고 싶은 법이지.', 'map 31:112 ships raw');
  assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: 31, textId: 112 }),
    '이런 곳일수록 더 들어가고 싶은 법이지.', 'map 31:112 keeps the ROP1-B364 correction');
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_31']?.[112];
  assert.ok(o, 'mf/_FILE_M_31#112 must be declared');
  assert.equal(o.approvedId, 'ROP1-B364', 'mf/_FILE_M_31#112 still approved by ROP1-B364 only');
});

test('ROP1-B375 (S10-V04): layout-rule left-outs keep shipped text', () => {
  for (const [mapId, textId, shipped, candidate] of LEFT_OUT) {
    assert.equal(mapText(mapId, textId), shipped, `map ${mapId}:${textId} ships raw`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId }), shipped,
      `map ${mapId}:${textId} keeps shipped (layout rule)`);
    const before = layoutShape(shipped, mapId, textId, 2);
    const cand = layoutShape(candidate, mapId, textId, 2);
    const beforeTotal = before.lines.reduce((a, b) => a + b, 0);
    const candTotal = cand.lines.reduce((a, b) => a + b, 0);
    assert.ok(candTotal > beforeTotal, `map ${mapId}:${textId} candidate would add a line (left out)`);
  }
});

test('ROP1-B375 (S10-V04): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  assert.ok(textSrc.includes('// Approved ROP1-B375 (S10-V04):'), 'marker present in text.js');
  const linesSrc = textSrc.split('\n');
  const i = linesSrc.findIndex((l, idx) => l.includes('mapId: 50,') && linesSrc[idx + 1]?.includes('textId: 30,'));
  assert.ok(i >= 0, 'map 50:30 entry found');
  const block = linesSrc.slice(i, i + 12).join('\n');
  assert.ok(block.includes('// Approved ROP1-B375 (S10-V04):'), '50:30 carries local B375 marker');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s10-choice-fringe.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s10-choice-fringe", async () => {
const choice = () => createNativeChoice({ id: 's10-fringe', opcode: 51,
  labels: ['First', 'Second'], quests: [3, 4] });

// EventMgr_checkTouchSelect 0x35718..0x3572c passes full B and 15*L+5
// to MainFrame_isPointInZone 0x4db48..0x4db68, whose endpoints are inclusive.
// drawSelectBar 0x359ac..0x35a84 ends at x+B-1/y+h-1 instead.
// Under Approved ROP1-B28 (S10-08), pointInRowInclusive bounds hit testing to painted pixels.
test('Approved ROP1-B28 (S10-08): touch hit box matches painted bar footprint exactly', () => {
  const controller = choice(), row = controller.snapshot().rows[0];
  assert.deepEqual({ x: row.x, y: row.y, w: row.w, h: row.h }, { x: 32, y: 149, w: 176, h: 20 });
  const bar = buildNativeChoicePlan(controller.snapshot()).rows[0];
  assert.equal(bar.fill.y + bar.fill.h - 1, 168);
  assert.equal(Math.max(bar.fill.x + bar.fill.w - 1, bar.outerRight.x1, bar.innerRight.x1), 207);
  for (const [x, y] of [[207, 150], [33, 168], [207, 168]]) {
    assert.equal(pointInRowInclusive(x, y, row), true, `${x},${y}`);
  }
  for (const [x, y] of [[208, 150], [33, 169], [208, 169], [209, 150], [33, 170], [209, 170], [31, 150], [33, 148]]) {
    assert.equal(pointInRowInclusive(x, y, row), false, `${x},${y}`);
  }
});

test('Approved ROP1-B28 (S10-08): selected-row painted edge confirms while fringe pixels miss', () => {
  for (const [x, y, expected] of [[207, 150, 'confirm'], [33, 168, 'confirm'], [207, 168, 'confirm'],
    [208, 150, 'none'], [33, 169, 'none'], [208, 169, 'none'], [209, 150, 'none'], [33, 170, 'none']]) {
    const controller = choice();
    const intent = controller.handleTap(x, y);
    assert.equal(intent.effect, expected, `${x},${y}`);
    assert.equal(controller.snapshot().phase, expected === 'confirm' ? 8 : 9);
    if (expected === 'confirm') assert.equal(intent.questId, 3);
  }
});

test('Approved ROP1-B28 (S10-08): unselected-row painted edge selects and confirms while fringe misses', () => {
  const controller = choice(), row = controller.snapshot().rows[1];
  const fringeX = row.x + row.w, fringeY = row.y + row.h;
  assert.equal(controller.handleTap(fringeX, fringeY).effect, 'none');
  const paintedX = row.x + row.w - 1, paintedY = row.y + row.h - 1;
  assert.equal(controller.handleTap(paintedX, paintedY).effect, 'select');
  assert.equal(controller.snapshot().selection, 1);
  assert.equal(controller.snapshot().phase, 9);
  const confirmed = controller.handleTap(paintedX, paintedY);
  assert.equal(confirmed.effect, 'confirm');
  assert.equal(confirmed.questId, 4);
  assert.equal(controller.snapshot().phase, 8);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s10-frame-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s10-frame-audio", async () => {
// timerCB 0x568c8/cc -> AfterPaint 0x56780 also governs EventMgr choices.
// OptionMenu_SetValue(3,1) 0x5af84 selects 10fps; OnMsgEvent 0x377f0
// retains that rate, so period100 here comes from normal native setup.
for (const closing of [false, true]) {
  test(`S10-R3-03: ${closing ? 'closing' : 'unanswered'} choice charges its BGM check before rearming`, async () => {
    const native = nativeS18R3('audio_frame', 0, 30, 10);
    assert.equal(native.period, 100);
    assert.deepEqual(native.reads, [1000, 1040, 1040]);
    assert.equal(native.deadline, 1100);
    const h = audioFrameHost({ owner: 'choice', period: native.period, paintMs: 30, bgmMs: 10 });
    const session = new GameSession({ mapsJson: { maps: [{ id: 900, imageId: 0, doors: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 1, hex: '330708090304' }] },
      strings: { entries: [{ id: 7, text: 'Choose' }, { id: 8, text: 'First' }, { id: 9, text: 'Second' }] },
    }] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } });
    session.loadMap(900);
    assert.equal(session.wait, 'select');
    const choice = createNativeChoice(choiceRequestFor(session.snapshot()));
    if (closing) { session.beginSelectConfirm(0); choice.handleKey('Enter'); }
    assert.equal(session.select.confirmed, closing);
    h.c.session = session; h.c.lastSnap = session.snapshot();
    const paint = h.c.gameStep;
    h.c.gameStep = token => { choice.onPaintSuccess(); return paint(token); };
    await h.frame();
    assert.deepEqual(h.calls, ['Render', 'play']);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, native.deadline);
    assert.deepEqual(h.time.reads.slice(-2), [1040, 1040]);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s11-01-b148-popup-restores-armed-item.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s11-01-b148-popup-restores-armed-item", async () => {
// Approved ROP1-B148 (S11-01): item-popup actions that change no item must
// not drop the item armed in the room.
//
// Native: ItemPopupList_select 0x4b784 calls GameData_initUseData 0x3c298 at
// 0x4b79c BEFORE its action jump table, so the armed tuple is cleared before
// every popup action. The APK never restores it: keyPressed_SelectMerger
// 0x4b5d8 -16 (조합 취소!), onMsgFailMerge 0x4b494 (조합불가능),
// processItemDisAsm 0x4b67c 분해불가능 and the disabled-transfer arm all
// leave _useData = -1/-1/-1. The approved correction keeps the native clear
// for actions that change or re-arm an item (사용, successful 조합/분해 and
// a completed 전달) but restores the armed tuple when the popup action
// changed no item. These tests drive the production keydown listener,
// handleMenuEffect, native-menu owner and player-actions facades.

function startArmed({ items = [1], recipients, roomCursor = false, confirmation = null } = {}) {
  const h = inventoryHost({ pack: 1, item: 39, ...(recipients ? { recipients } : {}) });
  Object.assign(h.c, {
    armCombineSlot,
    combineItems,
    disassembleItem,
    isPhoneKeyEvent,
    // At the base these are undefined; the host's typeof guards then keep
    // the unimproved clear so the assertions below fail for the real reason.
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
  });
  for (const item of items) insertItem(h.session.game, item);
  if (roomCursor || confirmation !== null) {
    h.session.nativeCursorInput = new playerActions.NativeCursorInput(h.session.nativeDirectionKeys);
  }

  // Arm item 39 through the real 사용 popup: open popup on slot 0, confirm 使用.
  h.send('Enter');
  h.send('Enter');
  assert.deepEqual([...h.session.game.useData], [39, 0, 0]);
  assert.equal(h.session.game.useCursorIdx, 39);
  assert.equal(h.session.game.cursorType, 1);
  assert.equal(h.session.snapshot().cursor.type, 1);
  assert.equal(h.c.armedUseSlot, 0);
  assert.equal(h.c.useCursorArmed, true);

  // Production contact path (Cursor_CheckMapEdge/Cursor_ChangeFootCursor):
  // the armed item cursor moves onto the map's left exit edge.
  if (roomCursor) enterFoot(h);
  if (confirmation !== null) {
    h.session.nativeCursorInput.pressOk(confirmation.mode, confirmation.frameCount);
  }

  // Reopen the notebook, enter the bag and move to the other item.
  h.menu.open(0);
  h.c.handleMenuEffect(h.menu.confirm());
  h.send('ArrowRight');
  assert.equal(h.menu.snapshot().bagSel, 1);
  return h;
}

// The four item-popup actions that change no item: 조합 취소, 조합불가능,
// 분해불가능 and the disabled 전달 gate. The sequences are the production
// keydown/menu path used by the tests above.
const NO_CHANGE_EXITS = {
  'combine cancel': (h) => {
    h.send('Enter');
    h.send('ArrowRight');
    h.send('Enter');
    h.send('Enter');
    h.send('Escape');
  },
  'combine failure': (h) => {
    h.send('Enter');
    h.send('ArrowRight');
    h.send('Enter');
    h.send('Enter');
    h.send('Enter');
  },
  'disassemble failure': (h) => {
    h.send('Enter');
    h.send('ArrowRight');
    h.send('ArrowRight');
    h.send('Enter');
  },
  'transfer disabled': (h) => {
    h.send('Enter');
    h.send('ArrowRight');
    h.send('ArrowRight');
    h.send('ArrowRight');
    h.send('Enter');
  },
};

// Deliver the room-edge contact exactly as the host's per-move check does:
// checkNativeCursorContact (Cursor_CheckMapEdge 0x306.. /
// Cursor_ChangeFootCursor 0x2fd04) selects foot on an eligible edge.
function enterFoot(h) {
  const input = h.session.nativeCursorInput;
  const room = {
    ...h.session.snapshot(),
    cursor: { x: 5, y: 100, type: h.session.game.cursorType, visible: true },
    viewport: { dims: { w: 206, h: 206 } },
    edgeMap: [-1, -1, 5, -1],
    doors: [],
    sprites: [],
    zones: [],
  };
  checkNativeCursorContact(input, room, { id: 1, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: true });
  assert.equal(input.visualMode, 'foot');
  assert.equal(input.beforeFootMode, 'item');
  assert.equal(input.contact?.mode, 'foot');
  assert.equal(input.contact?.edge, 3);
  return input;
}

function assertArmed(h, label) {
  assert.deepEqual([...h.session.game.useData], [39, 0, 0], `${label}: useData restored`);
  assert.equal(h.session.game.useCursorIdx, 39, `${label}: useCursorIdx restored`);
  assert.equal(h.session.game.cursorType, 1, `${label}: cursor type restored`);
  assert.equal(h.session.snapshot().cursor.type, 1, `${label}: room item cursor restored`);
  assert.equal(h.c.armedUseSlot, 0, `${label}: room armed slot restored`);
  assert.equal(h.c.useCursorArmed, true, `${label}: room item-use flag restored`);
}

test('ROP1-B148 combine cancel (CLR) restores the armed tuple', () => {
  const h = startArmed();
  h.send('Enter'); // open popup on slot 1
  h.send('ArrowRight'); // 조합
  assert.equal(h.menu.snapshot().popupSel, 1);
  h.send('Enter'); // combine-arm: native clear 0x4b79c
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');

  h.send('Enter'); // Approved ROP1-B128: dismiss the instruction only
  assert.equal(h.menu.snapshot().notice, null);
  h.send('Escape'); // keyPressed_SelectMerger -16 -> 조합 취소!

  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assertArmed(h, 'combine cancel');
});

test('ROP1-B148 failed combine (조합불가능) restores the armed tuple', () => {
  const h = startArmed();
  h.send('Enter'); // open popup on slot 1
  h.send('ArrowRight'); // 조합
  h.send('Enter'); // combine-arm
  h.send('Enter'); // dismiss instruction (merge still armed)
  h.send('Enter'); // partner slot 0 -> onMsgFailMerge 0x4b494

  assert.equal(h.menu.snapshot().notice, '조합불가능');
  assertArmed(h, 'combine failure');
});

test('ROP1-B148 failed disassemble (분해불가능) restores the armed tuple', () => {
  const h = startArmed();
  h.send('Enter'); // open popup on slot 1
  h.send('ArrowRight');
  h.send('ArrowRight'); // 분해
  assert.equal(h.menu.snapshot().popupSel, 2);
  h.send('Enter'); // processItemDisAsm 0x4b67c rejects item 1

  assert.equal(h.menu.snapshot().notice, '분해불가능');
  assertArmed(h, 'disassemble failure');
});

test('ROP1-B148 disabled transfer keeps the popup but restores the armed tuple', () => {
  const h = startArmed({ recipients: [] });
  h.send('Enter'); // open popup on slot 1 (latches transfer disabled)
  h.send('ArrowRight');
  h.send('ArrowRight');
  h.send('ArrowRight'); // 전달
  assert.equal(h.menu.snapshot().popupSel, 3);
  const noticesBefore = h.notices.length;
  h.send('Enter'); // disabled-transfer gate keeps the popup open; S11-V02: ItemPopupList_select 0x4b7c4 returns silently

  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().popupOpen, true, 'popup stays open');
  assert.equal(h.notices.length, noticesBefore, 'S11-V02: no #status text for the disabled 전달');
  assert.ok(!h.notices.some((n) => String(n).includes('전달할 인물이 없습니다')), 'S11-V02: port-only refusal removed');
  assertArmed(h, 'transfer disabled');
});

test('ROP1-B148 successful combine still clears the tuple (native 0x4b79c stands)', () => {
  const h = startArmed({ items: [55, 52] });
  h.send('Enter'); // open popup on slot 1 (item 55)
  h.send('ArrowRight'); // 조합
  h.send('Enter'); // combine-arm slot 1
  h.send('Enter'); // dismiss instruction
  h.send('ArrowRight'); // merge cursor slot 1 (the armed ingredient)
  h.send('ArrowRight'); // merge cursor slot 2 (item 52)
  assert.equal(h.menu.snapshot().bagSel, 2);
  h.send('Enter'); // processItemMerge 0x4b4b0 -> 56

  assert.ok(h.session.game.itemSlots.includes(56));
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.session.game.useCursorIdx, -1);
  assert.equal(h.session.game.cursorType, 0);
  assert.equal(h.c.armedUseSlot, null);
  assert.equal(h.c.useCursorArmed, false);
});

test('ROP1-B148 successful disassemble still clears the tuple (native 0x4b79c stands)', () => {
  const h = startArmed({ items: [54] });
  h.send('Enter'); // open popup on slot 1 (item 54)
  h.send('ArrowRight');
  h.send('ArrowRight'); // 분해
  h.send('Enter'); // processItemDisAsm 0x4b67c -> 56

  assert.ok(h.session.game.itemSlots.includes(56));
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.session.game.useCursorIdx, -1);
  assert.equal(h.session.game.cursorType, 0);
  assert.equal(h.c.armedUseSlot, null);
  assert.equal(h.c.useCursorArmed, false);
});

test('ROP1-B148 no-change exits restore the foot (exit) cursor exactly', () => {
  for (const [name, run] of Object.entries(NO_CHANGE_EXITS)) {
    const h = startArmed({
      roomCursor: true,
      ...(name === 'transfer disabled' ? { recipients: [] } : {}),
    });
    const input = h.session.nativeCursorInput;
    assert.equal(input.visualMode, 'foot', `${name}: armed cursor sits on the exit edge`);

    run(h);

    assert.deepEqual([...h.session.game.useData], [39, 0, 0], `${name}: tuple restored`);
    assert.equal(input.visualMode, 'foot', `${name}: foot visual restored`);
    assert.equal(input.beforeFootMode, 'item', `${name}: saved before-type restored`);
    assert.equal(input.contact?.mode, 'foot', `${name}: contact visual restored`);
    // The next production draw (describeCursor -> resolveCursorMode) must
    // select the foot arrow, not the item icon on the exit edge.
    const view = resolveCursorMode(h.session.snapshot());
    assert.equal(view.mode, 'foot', `${name}: renderer keeps the foot cursor`);
    assert.equal(view.edge, 3, `${name}: still on the exit edge`);
  }
});

test('ROP1-B148 no-change exits restore an in-flight OK confirmation', () => {
  for (const [name, run] of Object.entries(NO_CHANGE_EXITS)) {
    const h = startArmed({
      confirmation: { mode: 'item', frameCount: 1 },
      ...(name === 'transfer disabled' ? { recipients: [] } : {}),
    });
    const input = h.session.nativeCursorInput;
    assert.equal(input.confirmation?.mode, 'item');
    assert.equal(input.confirmation?.frameCount, 1);

    run(h);

    assert.equal(input.confirmation?.mode, 'item', `${name}: confirmation mode restored`);
    assert.equal(input.confirmation?.frameCount, 1, `${name}: confirmation length restored`);
  }
});

test('ROP1-B148 unarmed popup exits do not arm the cursor', () => {
  for (const name of ['combine cancel', 'combine failure', 'disassemble failure']) {
    const h = inventoryHost({ pack: 1, item: 39 });
    Object.assign(h.c, {
      armCombineSlot,
      combineItems,
      disassembleItem,
      isPhoneKeyEvent,
      savePopupArmedTuple: playerActions.savePopupArmedTuple,
      restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    });
    const input = new playerActions.NativeCursorInput(h.session.nativeDirectionKeys);
    h.session.nativeCursorInput = input;
    input.syncMovementMode('examine');
    // Open and close the popup without confirming 사용: nothing is armed.
    h.send('Enter');
    h.send('Escape');
    assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);

    NO_CHANGE_EXITS[name](h);

    assert.deepEqual([...h.session.game.useData], [-1, -1, -1], `${name}: no spurious arm`);
    assert.equal(h.session.game.useCursorIdx, -1, `${name}: no cursor index stored`);
    assert.equal(h.session.game.cursorType, 0, `${name}: cursor stays examine type`);
    assert.equal(input.visualMode, 'examine', `${name}: room cursor untouched`);
    assert.equal(input.beforeFootMode, null, `${name}: no foot history invented`);
    assert.equal(input.confirmation, null, `${name}: no confirmation invented`);
  }
});

test('ROP1-B148 cursor capture stays inert outside pack 1', () => {
  const input = new playerActions.NativeCursorInput();
  input.syncMovementMode('item');
  input.syncMovementMode('foot');
  const session = {
    gamePack: { id: 2 },
    game: { useData: [39, 0, 0], useCursorIdx: 39, cursorType: 1 },
    nativeCursorInput: input,
    snapshot: () => ({}),
    setUseCursorIndex: () => { throw new Error('pack 2 must not touch the tuple'); },
    setCursorType: () => { throw new Error('pack 2 must not touch the cursor type'); },
  };

  assert.equal(playerActions.savePopupArmedTuple(session, { armedUseSlot: 0, useCursorArmed: true }), null);
  assert.equal(playerActions.restorePopupArmedTuple(session), null);
  assert.deepEqual(session.game.useData, [39, 0, 0]);
  assert.equal(input.visualMode, 'foot');
  assert.equal(input.beforeFootMode, 'item');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s11-01-b226-merge-tab-exit-restore.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s11-01-b226-merge-tab-exit-restore", async () => {
// Approved ROP1-B226 (S11-V01): leaving the 조합 ingredient picker through a
// notebook tab icon changes no item, so the item armed in the room before
// 조합 must come back like it does for the 조합 취소! exit (ROP1-B148).
//
// Native: ItemPopupList_select 0x4b784 calls GameData_initUseData 0x3c298 at
// 0x4b79c (clearing _useData/_cursorType/_iSelCursorIdx) before its action
// jump table; action 1 (조합) runs setStateSelectMergedItem 0x4b44c at
// 0x4b7e8 and GameData_initUseData again at 0x4b7f0. ItemMenu_checkTouchPoint
// 0x4ab74 (state 2) then reaches GMenuFrame_checkPointGameMenuIcon 0x3b2c8
// -> GMenuFrame_OnMsgGameMenu 0x3b2b8 -> GMenuFrame_Initialize 0x3b208 /
// SetElementFunc 0x3af28, which re-init CharMenu/KeywordMenu but never write
// _useData (GameData_initUseData has no xref on this path). The APK leaves
// the armed item dropped although nothing was combined; the approved
// correction restores the pre-조합 tuple and host room flags on that exit and
// on a notebook close (packs 2-6 unchanged).

function makeHost({ items = [1, 2, 14] } = {}) {
  const h = inventoryHost({ pack: 1, item: items[0] });
  Object.assign(h.c, {
    armCombineSlot: playerActions.armCombineSlot,
    combineItems: playerActions.combineItems,
    disassembleItem: playerActions.disassembleItem,
    isPhoneKeyEvent,
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
  });
  for (const item of items.slice(1)) insertItem(h.session.game, item);
  return h;
}

function itemState(h) {
  return {
    useData: [...h.session.game.useData],
    useCursorIdx: h.session.game.useCursorIdx,
    cursorType: h.session.game.cursorType,
    armedUseSlot: h.c.armedUseSlot,
    useCursorArmed: h.c.useCursorArmed,
    armedCombineSlot: h.c.armedCombineSlot,
  };
}

const ARMED = {
  useData: [1, 0, 0],
  useCursorIdx: 1,
  cursorType: 1,
  armedUseSlot: 0,
  useCursorArmed: true,
  armedCombineSlot: null,
};

/** Arm the first item in the room through the real 사용 popup. */
function armUse(h, type = 1) {
  h.send('Enter'); // open the bag item popup on slot 0
  h.send('Enter'); // confirm 사용
  assert.deepEqual([...h.session.game.useData], [type, 0, 0]);
  assert.equal(h.session.game.useCursorIdx, type);
  assert.equal(h.session.game.cursorType, 1);
  assert.equal(h.c.armedUseSlot, 0);
  assert.equal(h.c.useCursorArmed, true);
}

/** Notebook > bag > slot 1 (초) > 조합: the native entry clears the tuple. */
function openMergeOnSecondItem(h) {
  if (!h.menu.snapshot().leaf) {
    h.menu.open(0);
    h.c.handleMenuEffect(h.menu.confirm()); // notebook > bag
  }
  h.send('ArrowRight');
  assert.equal(h.menu.snapshot().bagSel, 1);
  h.send('Enter'); // item popup on slot 1
  assert.equal(h.menu.snapshot().popupOpen, true);
  h.send('ArrowRight'); // 조합
  assert.equal(h.menu.snapshot().popupSel, 1);
  h.send('Enter'); // ItemPopupList_select action 1 -> GameData_initUseData
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.session.game.useCursorIdx, -1);
  assert.equal(h.session.game.cursorType, 0);
  assert.equal(h.c.armedUseSlot, null);
  assert.equal(h.c.useCursorArmed, false);
  assert.equal(h.c.armedCombineSlot, 1);
  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
}

/** Arm item 1, confirm 조합 on item 2, dismiss the instruction (ROP1-B128). */
function armedMerge() {
  const h = makeHost();
  armUse(h);
  openMergeOnSecondItem(h);
  h.send('Enter'); // dismiss the combine instruction only
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.c.armedCombineSlot, 1);
  return h;
}

test('Approved ROP1-B226 (S11-V01): a notebook tab icon out of the 조합 picker restores the armed item', () => {
  const h = armedMerge();
  const bagBefore = [...h.session.game.itemSlots];

  // GMenuFrame_checkPointGameMenuIcon 0x3b2c8 hit on the character tab icon
  // -> GMenuFrame_OnMsgGameMenu 0x3b2b8: no item changes, no tuple write.
  h.c.handleMenuEffect(h.menu.touchTab(1));

  assert.deepEqual(itemState(h), ARMED);
  assert.equal(h.session.snapshot().cursor.type, 1, 'room item cursor is armed again');
  assert.deepEqual([...h.session.game.itemSlots], bagBefore, 'bag unchanged');
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.menu.snapshot().leaf, false);
  // Approved ROP1-B32 keeps clearing the picker highlight on a tab switch.
  assert.equal(h.menu.snapshot().mergeFirst, null);

  // Closing the notebook keeps the restored item armed in the room.
  h.send('Escape');
  assert.equal(h.menu.isOpen(), false);
  assert.deepEqual(itemState(h), ARMED);
});

test('Approved ROP1-B226 (S11-V01): each other tab icon restores the armed item', () => {
  for (const tab of [1, 2, 3, 4]) {
    const h = armedMerge();
    h.c.handleMenuEffect(h.menu.touchTab(tab));
    assert.deepEqual(itemState(h), ARMED, `tab ${tab}`);
    assert.equal(h.menu.snapshot().tab, tab);
  }
});

test('Approved ROP1-B226 (S11-V01): the notebook close while the picker is armed restores the armed item', () => {
  const h = armedMerge();
  const bagBefore = [...h.session.game.itemSlots];

  // The APK needs the CLR that exits the picker first (keyPressed_SelectMerger
  // 0x4b5d8 -16 -> 0x4b620); the web close shortcut performs the same
  // no-change exit, so its end state matches the APK's after that CLR.
  h.c.closeNativeMenu();

  assert.equal(h.menu.isOpen(), false);
  assert.deepEqual(itemState(h), ARMED);
  assert.deepEqual([...h.session.game.itemSlots], bagBefore, 'bag unchanged');
});

test('Approved ROP1-B226 (S11-V01): the same tab icon leaves the picker armed and changes nothing', () => {
  const h = armedMerge();
  // GMenuFrame_checkPointGameMenuIcon compares the hit with the current tab
  // (0x3b31c) and returns inert; the merge picker keeps its state.
  h.c.handleMenuEffect(h.menu.touchTab(0));
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.c.armedCombineSlot, 1);
  assert.equal(h.menu.snapshot().mergeFirst, 1);
  assert.equal(h.menu.snapshot().leaf, true);

  // The subsequent 조합 취소! exit still restores through ROP1-B148.
  h.send('Escape');
  assert.deepEqual(itemState(h), ARMED);
});

test('Approved ROP1-B226 (S11-V01): the web alias keys take the same tab path', () => {
  const char = armedMerge();
  char.send('c'); // KeyC -> touchTab(1)
  assert.deepEqual(itemState(char), ARMED);
  assert.equal(char.menu.snapshot().tab, 1);

  const inventory = armedMerge();
  inventory.send('i'); // KeyI -> touchTab(0), the current tab: inert
  assert.deepEqual([...inventory.session.game.useData], [-1, -1, -1]);
  assert.equal(inventory.c.armedCombineSlot, 1);
  assert.equal(inventory.menu.snapshot().leaf, true);
});

test('Approved ROP1-B226 (S11-V01): 조합 취소! still restores the armed item', () => {
  const h = armedMerge();
  h.send('Escape'); // keyPressed_SelectMerger -16 -> 조합 취소!
  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assert.deepEqual(itemState(h), ARMED);
});

test('Approved ROP1-B226 (S11-V01): a completed combination still consumes the ingredients and arms nothing', () => {
  const h = makeHost({ items: [39, 55, 52] });
  armUse(h, 39);
  openMergeOnSecondItem(h); // popup on slot 1 (item 55)
  h.send('Enter'); // dismiss instruction
  h.send('ArrowRight'); // merge cursor to slot 1 (the armed ingredient)
  h.send('ArrowRight'); // merge cursor to slot 2 (item 52)
  assert.equal(h.menu.snapshot().bagSel, 2);
  h.send('Enter'); // processItemMerge 0x4b4b0

  assert.ok(h.session.game.itemSlots.includes(56));
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.session.game.useCursorIdx, -1);
  assert.equal(h.session.game.cursorType, 0);
  assert.equal(h.c.armedUseSlot, null);
  assert.equal(h.c.useCursorArmed, false);
  assert.equal(h.c.armedCombineSlot, null);
});

test('Approved ROP1-B226 (S11-V01): a tab-icon exit with nothing armed restores nothing', () => {
  const h = makeHost();
  openMergeOnSecondItem(h); // nothing armed in the room beforehand
  h.send('Enter'); // dismiss instruction
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);

  h.c.handleMenuEffect(h.menu.touchTab(1));

  assert.deepEqual(itemState(h), {
    useData: [-1, -1, -1],
    useCursorIdx: -1,
    cursorType: 0,
    armedUseSlot: null,
    useCursorArmed: false,
    armedCombineSlot: null,
  });
  assert.equal(h.session.snapshot().cursor.type, 0, 'no item cursor invented');
});

test('Approved ROP1-B226 (S11-V01): the 전달 picker tab-icon exit keeps the ROP1-B166 restore', () => {
  const h = makeHost();
  armUse(h);
  h.menu.open(0);
  h.c.handleMenuEffect(h.menu.confirm());
  h.send('ArrowRight');
  h.send('Enter'); // popup on slot 1
  for (let i = 0; i < 3; i++) h.send('ArrowRight'); // 전달
  h.send('Enter');
  assert.deepEqual(JSON.parse(JSON.stringify(h.c.transferDraft)), { slot: 1 });
  assert.deepEqual([...h.session.game.useData], [2, 1, -1]);

  h.c.handleMenuEffect(h.menu.touchTab(1));

  assert.deepEqual(itemState(h), ARMED);
  assert.equal(h.c.transferDraft, null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s11-02-usedata-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s11-02-usedata-reset", async () => {
// Approved ROP1-B129 (S11-02, round 14): _useData starts as {-1,-1,-1} at boot and is
// reset (GameData_initUseData @0x3c298) where the cursor falls back to examine cursor
// on map load (Cursor_InitCursorValue @0x30d80, LoadFrame state 6 @0x4d6d4).
// First item-cycle key 3 (GameData_changeNextUseItem @0x3c2e0) starts at slot 0.

function createMap(id, gameOver = false) {
  return {
    id,
    imageId: 0,
    doors: [],
    conditions: { chunks: [{ id: 0, hex: gameOver ? '01' : '' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: gameOver ? '1201' : '' }] },
    strings: { entries: [] },
  };
}

const deps = {
  mapsJson: { maps: [createMap(105), createMap(1), createMap(2), createMap(901, true)] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
};

test('Approved ROP1-B129: fresh session starts at [-1, -1, -1] and first key 3 arms slot 0', () => {
  // Native APK GameData_extern_init @0x3b538 left cold _useData @0x8bd90 as {0,0,0}.
  // In GameData_changeNextUseItem @0x3c2e0, next=(int8)_useData[1]+1: with slot 0, next was 1!
  // Approved correction: _useData starts as {-1,-1,-1}, so next=(-1)+1=0 (arms slot 0).
  const session = new GameSession({ ...deps, gamePack: { id: 1 } });
  assert.deepEqual(session.game.useData, [-1, -1, -1]);

  insertItem(session.game, 0); // slot 0: item 0
  insertItem(session.game, 13); // slot 1: item 13
  insertItem(session.game, 21); // slot 2: item 21
  assert.deepEqual(session.game.itemSlots, [0, 13, 21]);

  // First cycle on unselected inventory:
  const armed = changeNextUseItem(session.game);
  assert.deepEqual(armed, { slot: 0, type: 0 }, 'first key 3 arms slot 0');
  assert.deepEqual(session.game.useData, [0, 0, -1], 'useData names slot 0 and item 0');
});

test('Approved ROP1-B129: room change (map transition) resets _useData so next key 3 restarts at slot 0', () => {
  // Native Cursor_InitCursorValue @0x30d80 resets cursor type to 0 and _iSelCursorIdx to -1,
  // but left _useData intact. Key 3 would resume after the old slot instead of slot 0.
  // Approved correction: map transition with hadMap resets _useData via GameData_initUseData.
  const session = new GameSession({ ...deps, gamePack: { id: 1 } });
  session.loadMap(1);

  insertItem(session.game, 0);
  insertItem(session.game, 13);
  insertItem(session.game, 21);

  // Arm slot 1 (item 13)
  setUseItemSlot(session.game, 1);
  setUseChar(session.game, 2);
  assert.deepEqual(session.game.useData, [13, 1, 2]);

  // Transition to map 2 (hadMap is true)
  session.loadMap(2);
  assert.equal(session.game.cursorType, 0, 'cursor reset to examine');
  assert.equal(session.game.useCursorIdx, -1, 'useCursorIdx reset to -1');
  assert.deepEqual(session.game.useData, [-1, -1, -1], 'useData reset to [-1, -1, -1]');

  // Next key 3 starts at slot 0, not slot 2
  const nextArmed = changeNextUseItem(session.game);
  assert.deepEqual(nextArmed, { slot: 0, type: 0 }, 'key 3 after room change starts at slot 0');
});

test('Approved ROP1-B129: Continue (importCheckpoint) starts from reset tuple [-1, -1, -1]', () => {
  // Native GameData_LoadGame @0x3bcdc does not touch _useData; stale process tuple survived.
  // Approved correction: Continue starts from {-1,-1,-1}.
  const session = new GameSession({ ...deps, gamePack: { id: 1 } });
  session.loadMap(1);
  insertItem(session.game, 0);
  insertItem(session.game, 13);
  setUseItemSlot(session.game, 1);
  const checkpoint = session.exportCheckpoint();

  const restored = GameSession.importCheckpoint(checkpoint, { ...deps, gamePack: { id: 1 } });
  assert.deepEqual(restored.game.useData, [-1, -1, -1], 'Continue starts with reset tuple');

  const armed = changeNextUseItem(restored.game);
  assert.deepEqual(armed, { slot: 0, type: 0 }, 'key 3 after Continue arms slot 0');
});

test('Approved ROP1-B129: new game and next-cycle restart start from reset tuple [-1, -1, -1]', () => {
  // Native LoadFrame_Process state 6 @0x4d6d4 resets items but does not call GameData_initUseData.
  // Approved correction: newGame and gameover next-cycle start from {-1,-1,-1}.
  const session = new GameSession({ ...deps, gamePack: { id: 1 } });
  session.loadMap(1);
  insertItem(session.game, 7);
  setUseItemSlot(session.game, 0);
  setUseChar(session.game, 3);
  assert.deepEqual(session.game.useData, [7, 0, 3]);

  // Start new game
  session.startNewGame({ route: 0 });
  assert.deepEqual(session.game.useData, [-1, -1, -1], 'new game resets useData');

  // Arm item again and test gameover next-cycle
  insertItem(session.game, 7);
  setUseItemSlot(session.game, 0);
  session.loadMap(901);
  session.tick(); // enters gameover
  assert.equal(session.wait, 'gameover');
  session.resolveGameOver(); // kind 1 next-cycle
  assert.deepEqual(session.game.useData, [-1, -1, -1], 'gameover resolve resets useData');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s11-combine-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s11-combine-order", async () => {
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

function sessionWith(items) {
  const session = new GameSession({ maps: [], sprites: [] });
  session.game.itemSlots = [...items];
  return session;
}

// processItemMerge 0x4b4b0 reads candidates from the first item's mixCode only (0x4b4d0, 0x4b510).
// In the original APK, item 52 (driver) has mixCode 6 (combination 6: 48+52 -> 53),
// while item 55 (loose chip) has mixCode 7 (combination 7: 52+55 -> 56).
// In the APK, 55 then 52 succeeded, but 52 then 55 failed.
// Approved ROP1-B31 (S11-03) improves recipe lookup to search both items' candidate recipes,
// making combination order-independent.
test('S11-03 (ROP1-B31): findRecipe finds recipe 7 regardless of selection order between 52 and 55', () => {
  const forward = findRecipe(catalogs, 55, 52);
  assert.notEqual(forward, null);
  assert.equal(forward.mixId, 7);
  assert.equal(forward.result, 56);

  // Failed at base (73f521ea75325cc8fc42b581e2e0be4832d36652): returned null because 52 only lists mixCode 6
  const reverse = findRecipe(catalogs, 52, 55);
  assert.notEqual(reverse, null);
  assert.equal(reverse.mixId, 7);
  assert.equal(reverse.result, 56);
});

test('S11-03 (ROP1-B31): combineItems production path combines 52 and 55 regardless of slot order', () => {
  // Order 1: slot 0 has 55, slot 1 has 52
  const session1 = sessionWith([55, 52]);
  const result1 = combineItems(session1, catalogs, 0, 1);
  assert.equal(result1.mixId, 7);
  assert.equal(result1.result, 56);
  assert.equal(session1.game.itemSlots[0], 56);

  // Order 2: slot 0 has 52, slot 1 has 55
  // Failed at base (73f521ea75325cc8fc42b581e2e0be4832d36652): threw 'combineItems: no native recipe for 52+55'
  const session2 = sessionWith([52, 55]);
  const result2 = combineItems(session2, catalogs, 0, 1);
  assert.equal(result2.mixId, 7);
  assert.equal(result2.result, 56);
  assert.equal(session2.game.itemSlots[0], 56);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s11-inventory-overflow.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s11-inventory-overflow", async () => {
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
function sessionWith(items) {
  const session = new GameSession({ maps: [], sprites: [] });
  session.game.itemSlots = [...items];
  return session;
}

// Item_findBlankSlot 0x4a348 searches slots 0..14; Item_insertItem 0x4a3b8
// branches at 0x4a3d4 to return 0 without writing when no slot remains.
test('S11-02: the fifteenth item fits and the sixteenth insertion changes nothing', () => {
  const state = createGameState();
  state.itemSlots = Array(14).fill(0);
  assert.equal(insertItem(state, 13), true);
  assert.deepEqual(state.itemSlots, [...Array(14).fill(0), 13]);
  assert.equal(insertItem(state, 14), false);
  assert.deepEqual(state.itemSlots, [...Array(14).fill(0), 13]);
});

// Approved ROP1-B30 (S11-02): EventMgr_increaseItem 0x364e0 ignored the insertion
// return at 0x36514 and still opened the popup at 0x36528 / sound at 0x36538.
// The port holds the packed id (it does not block the opcode) and, once a slot
// is free at room idle, inserts it through the same popup and sound path.
function scriptOf(instructions) {
  return [{ id: 1, pc: 0, instructions }];
}

test('S11-02 (ROP1-B30): full-bag acquisition is held and delivered with popup and sound when a slot frees', () => {
  const full = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const held = sessionWith(full);
  held.skipping = true;
  held.funcQueue = scriptOf([
    { opcode: 23, operands: Uint8Array.of(16), offset: 0 },
  ]);
  held.tick();
  held.tick();
  assert.equal(held.skipping, false);
  assert.equal(held.wait, null);
  assert.equal(held.popup, null);
  assert.deepEqual(held.pendingAcquisitions, [16]);
  assert.deepEqual(held.game.itemSlots, full);
  assert.deepEqual(held.effects.filter(e => e.type === 'sound'), []);
  assert.deepEqual(held.effects.filter(e => e.type === 'popup'), []);
  const checkpoint = held.exportCheckpoint();
  assert.deepEqual(checkpoint.pendingAcquisitions, [16]);
  assert.deepEqual(checkpoint.inventory, full);

  const delivered = sessionWith(full);
  delivered.funcQueue = scriptOf([
    { opcode: 23, operands: Uint8Array.of(16), offset: 0 },
    { opcode: 12, operands: Uint8Array.of(0), offset: 1 },
  ]);
  delivered.tick();
  assert.deepEqual(delivered.pendingAcquisitions, [16]);
  assert.equal(delivered.wait, 'yield');
  assert.equal(delivered.popup, null);
  delivered.tick();
  assert.deepEqual(delivered.pendingAcquisitions, []);
  assert.equal(delivered.game.itemSlots.includes(0), false);
  assert.equal(delivered.game.itemSlots.at(-1), 16);
  assert.equal(delivered.wait, 'popup');
  assert.deepEqual(delivered.popup, { type: 0, itemId: 16, arg: 0, title: null, text: null });
  assert.deepEqual(delivered.effects.filter(e => e.type === 'sound'), [{ type: 'sound', mapId: null, a: 0, b: 0 }]);
  assert.deepEqual(delivered.effects.filter(e => e.type === 'popup'), [{ type: 'popup', mapId: null, popupType: 0, itemId: 16 }]);

  // A later acquire must not take the freed slot ahead of the held item.
  // Opcode 23 retries after the held popup (takeHeldAcquisition, pc stays).
  const ordered = sessionWith(full);
  ordered.funcQueue = scriptOf([
    { opcode: 23, operands: Uint8Array.of(16), offset: 0 },
    { opcode: 12, operands: Uint8Array.of(0), offset: 1 },
    { opcode: 23, operands: Uint8Array.of(17), offset: 2 },
  ]);
  ordered.tick();
  ordered.tick();
  assert.equal(ordered.popup?.itemId, 16);
  assert.equal(ordered.game.itemSlots.includes(17), false);
  assert.equal(ordered.funcQueue[0].pc, 2);
  ordered.dismissPopup();
  // The freed slot was spent on 16, so 17 is held instead of inserted.
  assert.equal(ordered.popup, null);
  assert.equal(ordered.wait, 'yield');
  assert.deepEqual(ordered.pendingAcquisitions, [17]);
  assert.equal(ordered.game.itemSlots.includes(16), true);
  assert.equal(ordered.game.itemSlots.includes(17), false);
});

// EventMgr_OnMsgEvent 0x377f0..0x37800 calls Cursor_setCursorShow(0): 0x30214
// stores the show byte at cursor+0x4c (0x30228) and the event takes the paint
// owner. An idle ROP1-B30 delivery opens the same popup, so the idle room
// cursor must be hidden inside that event boundary until its acknowledgement
// ends the event and GameFrame_SetElementFunc 0x3dbd4 returns the room owner.
test('S11-02 (ROP1-B30): idle delivery hides the cursor inside the event owner until the popup is acknowledged', () => {
  const full = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const session = sessionWith(full);
  session.funcQueue = scriptOf([
    { opcode: 23, operands: Uint8Array.of(16), offset: 0 },
    { opcode: 12, operands: Uint8Array.of(0), offset: 1 },
  ]);
  session.tick();
  session.tick();
  assert.equal(session.wait, 'popup');
  assert.equal(session.popup?.itemId, 16);
  assert.equal(session.nativeCursorRoomActive, false, 'the delivered popup takes the event owner');
  assert.equal(session.game.cursorVisible, false, 'EventMgr_OnMsgEvent hides the room cursor');
  assert.equal(session.snapshot().cursor.visible, false);
  assert.equal(describeCursor(session.snapshot()).mode, 'hidden');

  // Key time records the acknowledgement but the event owner (and its hidden
  // cursor) survives until EventMgr_Render services it on the following tick.
  let current = true;
  assert.equal(session.requestPopupDismiss(() => current), true);
  assert.equal(session.nativeCursorRoomActive, false);
  assert.equal(session.game.cursorVisible, false);
  assert.equal(describeCursor(session.snapshot()).mode, 'hidden');
  session.tick();
  current = false;
  assert.equal(session.wait, null);
  assert.equal(session.popup, null);
  assert.equal(session.nativeCursorRoomActive, true, 'idle room owner returns');
  assert.equal(session.game.cursorVisible, true, 'the room cursor is visible again');
  assert.notEqual(describeCursor(session.snapshot()).mode, 'hidden');
  assert.equal(session.nativeCursorNeedsCheck, true, 'GameFrame_SetElementFunc requests one cursor check');
});

// A scripted acquisition keeps the script's own cursor-show semantics: the
// binary hides the cursor when the message event starts (0x377f0), not inside
// EventMgr_increaseItem 0x364e0, so opcode 10 show + opcode 23 stays visible.
test('S11-02 (ROP1-B30): scripted acquisition keeps the script cursor-show byte', () => {
  const session = sessionWith([0, 1, 2]);
  session.funcQueue = scriptOf([
    { opcode: 10, operands: Uint8Array.of(1), offset: 0 },
    { opcode: 23, operands: Uint8Array.of(16), offset: 1 },
  ]);
  session.tick();
  session.tick();
  assert.equal(session.wait, 'popup');
  assert.equal(session.nativeCursorRoomActive, false);
  assert.equal(session.game.cursorVisible, true);
  assert.notEqual(describeCursor(session.snapshot()).mode, 'hidden');
});

// EventMgr_increaseItem 0x364e0: Item_insertItem 0x4a3b8 returns 0 on a full bag (0x4a3ec).
// S11-01: the acquire effect stream must record inserted: false when the bag is full,
// and inserted: true when space was available.
test('S11-01: full-bag acquisition records inserted:false in effect stream', () => {
  const fullSession = sessionWith(Array(15).fill(0));
  const fullEntry = { id: 0, pc: 0, instructions: [] };
  fullSession.execute(fullEntry, { opcode: 23, operands: Uint8Array.of(13), offset: 0 });
  assert.deepEqual(fullSession.effects.filter(e => e.type === 'acquire'), [
    { type: 'acquire', mapId: null, packed: 13, itemId: 13, inserted: false },
  ]);

  const nonFullSession = sessionWith(Array(14).fill(0));
  const nonFullEntry = { id: 0, pc: 0, instructions: [] };
  nonFullSession.execute(nonFullEntry, { opcode: 23, operands: Uint8Array.of(13), offset: 0 });
  assert.deepEqual(nonFullSession.effects.filter(e => e.type === 'acquire'), [
    { type: 'acquire', mapId: null, packed: 13, itemId: 13, inserted: true },
  ]);
});

test('S11-01: full-bag acquisition via opcode 24 records inserted:false in effect stream', () => {
  const fullSession = sessionWith(Array(15).fill(0));
  const fullEntry = { id: 0, pc: 0, instructions: [] };
  fullSession.execute(fullEntry, { opcode: 24, operands: Uint8Array.of(13, 14, 15), offset: 0 });
  assert.deepEqual(fullSession.effects.filter(e => e.type === 'acquire'), [
    { type: 'acquire', mapId: null, packed: 13, itemId: 13, inserted: false },
  ]);
});

// Approved ROP1-B30 (S11-02): processItemDisAsm 0x4b67c removes the source at 0x4b6b0,
// ignores each insert result at 0x4b6e0 and announces the declared count at 0x4b720.
// Under ROP1-B30, disassembly is refused if capacity is insufficient, preserving the source.
test('S11-02 (ROP1-B30): full-bag disassembly refuses before consuming source', () => {
  for (const sourceSlot of [0, 7, 14]) {
    const items = Array(15).fill(0);
    items[sourceSlot] = 14;
    const session = sessionWith(items);
    assert.throws(() => disassembleItem(session, catalogs, sourceSlot), /inventory full/);
    assert.equal(session.game.itemSlots[sourceSlot], 14, 'source item is preserved');
  }
});

test('S11-02: the same disassembly keeps both outputs when two slots are available', () => {
  const session = sessionWith([14, ...Array(13).fill(0)]);
  const result = disassembleItem(session, catalogs, 0);
  assert.deepEqual(session.game.itemSlots, [...Array(13).fill(0), 15, 16]);
  assert.deepEqual(result.outputs.map(output => output.type), [15, 16]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s11-ordered-combination.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s11-ordered-combination", async () => {
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
function sessionWith(items) {
  const session = new GameSession({ maps: [], sprites: [] });
  session.game.itemSlots = [...items];
  return session;
}

// ItemData_getMixIdx 0x4aa30 reads i/RDI0 byte +2 through CSV_getByte
// 0x4a8e0. The APK has 52 -> 6 and 55 -> 7; i/RDI2[6] is (48,52)->53
// and i/RDI2[7] is (52,55)->56. ItemData_getCountMixedNote 0x4a550 and
// ItemData_getMixedNoteIdx 0x4a56c each expose only that one recipe here.
test('S11-03: the shipped screwdriver and loose-chip rows list different recipes', () => {
  assert.deepEqual([getItemMixIdx(catalogs, 52), getItemMixIdx(catalogs, 55)], [6, 7]);
  assert.deepEqual(recipesForItem(catalogs, 52), [6]);
  assert.deepEqual(recipesForItem(catalogs, 55), [7]);
  const recipe = id => [getCombinationInput(catalogs, id, 0), getCombinationInput(catalogs, id, 1), getCombinationResult(catalogs, id)];
  assert.deepEqual(recipe(6), [48, 52, 53]);
  assert.deepEqual(recipe(7), [52, 55, 56]);
});

// processItemMerge 0x4b4b0 reads only the originally selected mix code
// at 0x4b4d0/0x4b510 and fails at 0x4b55c without searching the second
// item's list. Approved ROP1-B31 (S11-03) searches both lists. These
// valid catalog bags are synthetic.
test('S11-03: selecting loose chip first succeeds regardless of physical bag order', () => {
  for (const items of [[52, 55], [55, 52]]) {
    const session = sessionWith(items);
    const result = combineItems(session, catalogs, items.indexOf(55), items.indexOf(52));
    assert.equal(result.mixId, 7);
    assert.equal(result.result, 56);
    assert.deepEqual(result.consumed.map(input => input.type), [55, 52]);
    assert.deepEqual(session.game.itemSlots, [56]);
  }
});

test('S11-03 (ROP1-B31): selecting screwdriver first succeeds and consumes both inputs', () => {
  for (const items of [[52, 55], [55, 52]]) {
    const session = sessionWith(items);
    const result = combineItems(session, catalogs, items.indexOf(52), items.indexOf(55));
    assert.equal(result.mixId, 7);
    assert.equal(result.result, 56);
    assert.deepEqual(session.game.itemSlots, [56]);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s11-transfer-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s11-transfer-latch", async () => {
function fixture(packId = 1) {
  let count = 0;
  const menu = createNativeMenu({
    isPack1: () => packId === 1,
    getSnapshot: () => ({ inventory: [13] }),
    getTransferRecipients: () => Array.from({ length: count }, (_, row) => ({ row })),
  });
  return {
    menu,
    openTransfer(recipients) {
      count = recipients;
      menu.open(0);
      assert.equal(menu.confirm().effect, 'enter-bag');
      assert.equal(menu.touchSlot(0).effect, 'open-popup');
      assert.equal(menu.touchPopup(3).effect, 'select-popup');
      return menu.confirm().effect;
    },
  };
}

// Approved ROP1-B29 (S11-01): setSelectItemIndex 0x4b8b8, specifically 0x4b918..0x4b924,
// only wrote enable[3] = -2 for a nonpositive count without clearing it when recipients return.
// The port now recomputes the transfer latch whenever a popup opens.
test('S11-01 (ROP1-B29): transfer re-enables when recipients return across close/open', () => {
  const { menu, openTransfer } = fixture();
  for (const count of [0, 1, 0, 0, 1]) {
    const expected = count > 0 ? 'transfer-open' : 'transfer-disabled';
    assert.equal(openTransfer(count), expected, `recipient count ${count}`);
    assert.equal(menu.isTransferLatched(), count === 0);
    assert.equal(menu.snapshot().popupOpen, count === 0);
    menu.close();
  }
});

// ItemPopupList_extern_init 0x4bcfc clears the four enable bytes at 0x4bd10.
test('S11-01 (ROP1-B29): returning recipients re-enable transfer in the same menu owner', () => {
  const first = fixture();
  assert.equal(first.openTransfer(1), 'transfer-open');
  first.menu.close();
  assert.equal(first.openTransfer(0), 'transfer-disabled');
  first.menu.close();
  // Failed at base (73f521ea75325cc8fc42b581e2e0be4832d36652): returned 'transfer-disabled' because latch was stuck.
  assert.equal(first.openTransfer(1), 'transfer-open');
  assert.equal(first.menu.isTransferLatched(), false);
  const fresh = fixture();
  assert.equal(fresh.openTransfer(1), 'transfer-open');
  assert.equal(fresh.menu.isTransferLatched(), false);
});

test('S11-01: the shared menu does not introduce the Pack 1 latch into packs 2-6', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const { menu, openTransfer } = fixture(packId);
    assert.equal(openTransfer(0), 'transfer-disabled', `pack ${packId}`);
    assert.equal(menu.isTransferLatched(), false, `pack ${packId}`);
    menu.close();
    assert.equal(openTransfer(1), 'transfer-open', `pack ${packId}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s11-v02-popup-refusal.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s11-v02-popup-refusal", async () => {
// S11-V02: item-popup refusals write no port-only text to #status.
// Native:
// - ItemPopupList_select 0x4b784 case 3 (전달) 0x4b7c4..0x4b7d8: when
//   _itemPopupEnable[3] == -2 (no character to give to) it pop/returns with
//   no popup message and no text anywhere (grey label only,
//   drawItemPopupList 0x4bb6c..0x4bc38); the popup stays open.
// - onMsgFailMerge 0x4b494: setPopupMsg(0, 0x10, 0x50) — RTGM16
//   '조합불가능' only.
// - processItemDisAsm 0x4b67c 0x4b72c..0x4b740: _itemPopupEnable[2] < 0 ->
//   setPopupMsg(0, 0x11, 0x50) — RTGM17 '분해불가능' only.
// Port (pack 1): the disabled 전달 does nothing silently (no notify); a
// failed combine/disassemble announces exactly the in-frame notice text and
// nothing more in #status.


function makeHost(opts = {}) {
  const h = inventoryHost({ pack: 1, item: 39, ...(opts.recipients ? { recipients: opts.recipients } : {}) });
  Object.assign(h.c, {
    armCombineSlot,
    combineItems,
    disassembleItem,
    isPhoneKeyEvent,
    savePopupArmedTuple: playerActions.savePopupArmedTuple ?? savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple ?? restorePopupArmedTuple,
    syncPlacedBank: () => {},
  });
  for (const item of opts.items ?? []) insertItem(h.session.game, item);
  return h;
}

test('S11-V02 disabled 전달 is silent in #status; popup stays open', () => {
  // ItemPopupList_select 0x4b7c4 case 3 with _itemPopupEnable[3] == -2.
  const h = makeHost({ recipients: [] });
  h.send('Enter'); // open popup
  h.send('ArrowRight');
  h.send('ArrowRight');
  h.send('ArrowRight'); // 전달
  assert.equal(h.menu.snapshot().popupSel, 3);
  h.send('Enter'); // disabled-transfer gate: no text anywhere
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().popupOpen, true, 'popup stays open');
  assert.deepEqual(h.notices, [], 'no #status text for the disabled 전달');
});

test('S11-V02 failed combine announces exactly 조합불가능', () => {
  // onMsgFailMerge 0x4b494: setPopupMsg(0, 0x10, 0x50) only.
  const h = makeHost({ items: [1] });
  h.send('ArrowRight'); // bagSel 0->1
  h.send('Enter'); // popup slot 1 (item 1)
  h.send('ArrowRight'); // 조합
  h.send('Enter'); // combine-arm
  h.send('Enter'); // dismiss instruction
  h.send('Enter'); // partner slot 0 -> no native recipe -> 조합불가능
  assert.equal(h.menu.snapshot().notice, '조합불가능');
  assert.equal(h.notices.at(-1), '조합불가능');
  assert.ok(!h.notices.some((n) => String(n).includes(': combineItems')), 'no internal error in #status');
});

test('S11-V02 failed disassemble announces exactly 분해불가능', () => {
  // processItemDisAsm 0x4b72c: setPopupMsg(0, 0x11, 0x50) only.
  const h = makeHost();
  h.send('Enter'); // popup slot 0 (item 39)
  h.send('ArrowRight');
  h.send('ArrowRight'); // 분해
  assert.equal(h.menu.snapshot().popupSel, 2);
  h.send('Enter'); // no disassembly row -> 분해불가능
  assert.equal(h.menu.snapshot().notice, '분해불가능');
  assert.equal(h.notices.at(-1), '분해불가능');
  assert.ok(!h.notices.some((n) => String(n).includes(': disassembleItem')), 'no internal error in #status');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-01-b275-yield.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-01-b275-yield", async () => {
/**
 * S12-01: Approved ROP1-B275 keeps the keyword write corrected in the first
 * cycle but must keep every removed op56 instruction's frame yield.
 * Native evidence: EventMgr_onFunctions 0x388a0, op56 entry at 0x389fc
 * (bl EventMgr_setSwitch 0x380fc, then b 0x389bc returning !!_bSkipEvent),
 * EventMgr_setSwitch 0x380fc op56 arm at 0x381b0 (getSwitchKeyword, bgt
 * return without a write when old > 1, else setSwitchKeyword), and
 * EventMgr_doInterpreteScrit 0x39024 (0x39064 bl EventMgr_onFunctions,
 * cmp r0,#0 at 0x39068, bne next opcode else pop): a 0 return ends the
 * frame, so every op56(id,1) costs one frame in both cycles regardless of
 * the keyword store.
 */

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function firstEntryFrames(mapId, clearCount) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  session.loadMap(mapId);
  const frameSeq = [];
  function note() {
    const s = session.snapshot();
    frameSeq.push(`${s.wait}:${s.funcId}:${s.pc}`);
    return s;
  }
  let s = note();
  let guard = 0;
  while (s.status === 'waiting' && guard++ < 2000) {
    if (s.wait === 'dialogue') { session.advanceDialogue(); s = note(); }
    else if (s.wait === 'popup') { session.dismissPopup(); s = note(); }
    else if (s.wait === 'select') { session.respondSelect(0); s = note(); }
    else if (s.wait === 'animation' || s.wait === 'title') { session.didRender(); s = note(); }
    session.tick();
    s = note();
  }
  assert.equal(s.status, 'done', `map ${mapId} first entry finishes at clear count ${clearCount}`);
  return { session, frameSeq };
}

test('S12-01: first-cycle first entry matches the second cycle frame for frame while B275 stays corrected', () => {
  const expected = new Map([
    [27, [45]], [28, [74]], [30, [75]], [31, [76, 77]],
  ]);
  for (const [mapId, ids] of expected) {
    const first = firstEntryFrames(mapId, 0);
    const second = firstEntryFrames(mapId, 1);
    assert.deepEqual(first.frameSeq, second.frameSeq,
      `map ${mapId}: first-cycle and second-cycle first-entry frames (yields included) are identical`);
    for (const id of ids) {
      assert.equal(getSwitchKeyword(first.session.game, id), 0,
        `map ${mapId} keyword ${id} stays unwritten at clear count 0 (B275 kept)`);
      assert.equal(getSwitchKeyword(second.session.game, id), 1,
        `map ${mapId} keyword ${id} registers at clear count 1`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-character-prefix-color.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-character-prefix-color", async () => {
const json = name => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(json('catalogs'));
const mapsJson = json('maps'), spritesJson = json('sprites');
const font = createBitmapFont(json('font'));
const description = plan => plan.ops.find(op => op.op === 'text' && op.width !== undefined);
const word565 = ({r,g,b}) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
function referenceHost(session, packId = 1, row = 18) {
  const pixels = new Map();
  const ctx = { fillStyle: '', fillRect(x, y, w = 1, h = 1) {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
      pixels.set(`${x + dx},${y + dy}`, this.fillStyle);
    }
  } };
  const detail = createCharacterDetail({ catalogs, row });
  const c = createRop1HostContext({ GAME_PACK: { id: packId }, session,
    secondary: { kind: 'char', detail, leaf: {}, owner: { isLive: () => true } },
    characterDetailPlan, renderer: { ctx, font }, layoutText, drawLaidOutPage });
  // The lane's secondaryCanvasAdapter is internal (painted via paintPlan);
  // expose the same text() path it implements for this fixture.
  c.secondaryCanvasAdapter = (groups = {}) => ({
    text(text, x, y, color, align, width) {
      const ink = typeof color === 'string' ? color
        : (color && Number.isFinite(color.r) ? `rgb(${color.r},${color.g},${color.b})` : '#000');
      const icons = Array.isArray(groups?.rpt1) ? groups.rpt1 : [];
      const laid = layoutText(String(text), {
        font, width, maxLines: 32, align: align || 'left',
        defaultColor: packId === 1 ? ink : undefined,
        iconDrawWidths: packId === 1 ? icons.map(art => art.width) : undefined,
      });
      drawLaidOutPage(ctx, font, laid.pages[0], x, y, {
        drawIcon(iconCtx, index, ix, iy) {
          const art = icons[index];
          if (art) iconCtx.drawImage(art, Math.round(ix), Math.round(iy));
        },
      });
    },
  });
  return { c, pixels, detail };
}
function choiceSession({ precedingDialogue = true } = {}) {
  const session = trackNativeNotebookColor(new GameSession({ mapsJson, spritesJson }));
  const map = mapsJson.maps.find(m => m.id === 17);
  const chunk = map.functions.chunks.find(c => c.id === 4);
  // Original mf/_FILE_M_17 function4 has 35[108,4,5] at offset28,
  // followed by 51[6,7,8,24,25] at offset32 (VFS choice address 0x4520d).
  const instructions = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: 17, chunkId: 4 })
    .filter(ins => ins.offset === 32 || (precedingDialogue && ins.offset === 28));
  session.mapId = 17;
  session.funcQueue = [{ id: 4, pc: 0, instructions }];
  return session;
}

test('ROP1-B36 (S12-05) a dialogue sets previous-color flag, but character description renders white', () => {
  // Native EventMgr_setTextScript 0x37664..0x37670 sets _checkColorPrv;
  // native ItemData_DrawText3 0x4a700 / HF_DrawTextAnchorH3 0x47b1c scanned length byte 0x24.
  // Approved ROP1-B36 always renders character descriptions in white.
  const session = choiceSession();
  assert.equal(session.nativeCheckColorPrv, false);
  session.pump();
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.nativeCheckColorPrv, true);
  session.advanceDialogue();
  assert.equal(session.wait, 'select');
  assert.equal(session.nativeCheckColorPrv, true);
  const h = referenceHost(session);
  const ink = description(h.c.buildSecondaryPlan(null));
  assert.equal(word565(ink.color), 0xffff);
  assert.equal(session.wait, 'select', 'reference rendering cannot resolve the choice');
  session.endEventToIdle();
  assert.equal(session.nativeCheckColorPrv, false);
  assert.equal(word565(description(h.c.buildSecondaryPlan(null)).color), 0xffff);
});

for (const [clearCount, switch122, expectedChunk] of [[0, 0, 22], [1, 0, 21], [1, 1, 20], [2, 0, 21]]) {
  test(`S09-02 later-cycle notebook colour: clearCount=${clearCount}, switch122=${switch122}`, () => {
    // EventMgr_onConditions 0x38eb4..0x38ee0 compares _cntClear >= 1.
    // APK map12 event12 chooses 22 on cycle0, otherwise 21/20, whose
    // opcode53 at offset51 registers RDI5 row18=2. Map31 function7 has
    // 37(ff,7) at offset21, then 50(8,9,10,11,34,35,36) at offset24.
    // EventMgr_setTextScript 0x37664..0x37670 sets _checkColorPrv;
    // setSelect 0x36c74 and initTextBox 0x36000 retain it. H3
    // 0x47bb4..0x47c30 scans row18's length byte 0x24; GetColorBy
    // 0x476e8 + RGB565 packing 0x60408..0x60418 produce 0x4a49.
    // This is a bounded event replay, with room traversal omitted.
    const manifest = json('manifest');
    const imageDimensions = Object.fromEntries(manifest.records
      .filter(record => /^mt\/_IMG_M_\d+$/.test(record.name ?? ''))
      .map(record => {
        const image = manifest.images.find(image => image.id === record.imageIds[0]);
        return [Number(record.name.match(/\d+$/)[0]), { w: image.width, h: image.height }];
      }));
    const characterData = {
      profileOfRow: row => getCharacterProfile(catalogs, row),
      profileName: profile => getProfileName(catalogs, profile),
    };
    const session = trackNativeNotebookColor(new GameSession({ mapsJson, spritesJson, characterData, imageDimensions }));
    session.game.clearCount = clearCount;
    setSwitchEvent(session.game, 122, switch122);
    const advanceUntil = predicate => {
      for (let count = 0; count < 500; count++) {
        if (predicate()) return;
        if (session.wait === 'dialogue') session.advanceDialogue();
        else if (session.wait === 'popup') session.dismissPopup();
        else {
          assert.ok([null, 'yield', 'yieldTo', 'delay', 'camera'].includes(session.wait), `unexpected wait ${session.wait}`);
          session.tick();
          session.didRender();
        }
      }
      assert.fail('bounded event did not reach its expected state');
    };
    // Obtain the prior profile row from the shipped map104 instruction;
    // do not inject row18 or bypass the corpse's cycle-dependent branch.
    const map104 = session.mapsById.get(104);
    const prior = map104.functions.chunks.flatMap(chunk =>
      decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: 104, chunkId: chunk.id }))
      .find(ins => ins.opcode === 53 && ins.operands[0] === 17);
    assert.ok(prior);
    session.execute({ id: 0, pc: 0 }, prior);
    assert.ok(getSwitchChar(session.game, 17) > 0);
    session.endEventToIdle();
    session.mapId = 12;
    const map12 = session.mapsById.get(12);
    session.initCamera(map12, 12);
    const queued = session.evaluateAndQueue(map12, map12.conditions.chunks.find(chunk => chunk.id === 12), 12);
    assert.deepEqual(queued.map(entry => entry.id), [expectedChunk]);
    session.pump();
    advanceUntil(() => clearCount === 0
      ? session.wait === null && session.funcQueue.length === 0
      : getSwitchChar(session.game, 18) === 2);
    if (clearCount === 0) {
      assert.equal(getSwitchChar(session.game, 18), 0, 'row18 is unavailable on the first cycle');
      assert.ok(getSwitchChar(session.game, 17) > 0);
      return;
    }
    assert.deepEqual([15, 16, 17, 18].map(row => getSwitchChar(session.game, row)), [0, 0, 0, 2]);
    session.endEventToIdle();
    const h = referenceHost(session);
    assert.equal(word565(description(h.c.buildSecondaryPlan(null)).color), 0xffff, 'idle notebook remains white');
    session.mapId = 31;
    const map31 = session.mapsById.get(31);
    session.initCamera(map31, 31);
    assert.deepEqual(session.evaluateAndQueue(map31, map31.conditions.chunks.find(chunk => chunk.id === 3), 3)
      .map(entry => entry.id), [7]);
    session.pump();
    advanceUntil(() => session.wait === 'select');
    assert.match(session.select.id, /^select:31:7:24:/);
    assert.equal(session.nativeCheckColorPrv, true);
    const rows = buildCharacterRows(Array.from({ length: 25 }, (_, row) => getSwitchChar(session.game, row)), catalogs);
    assert.deepEqual(rows.filter(row => row.profile === 6).map(row => row.row), [18]);
    const choiceBefore = JSON.stringify(session.select);
    const ink = description(h.c.buildSecondaryPlan(null));
    assert.deepEqual([ink.x, ink.y, ink.width], [11, 332, 218]);
    assert.equal(word565(ink.color), 0xffff);
    const adapter = h.c.secondaryCanvasAdapter({});
    adapter.text(ink.text, ink.x, ink.y, ink.color, ink.align, ink.width);
    assert.ok(h.pixels.size > 0);
    assert.deepEqual([...new Set(h.pixels.values())], ['rgb(255,255,255)']);
    assert.equal(JSON.stringify(session.select), choiceBefore, 'reference paint preserves the pending choice');
    // EventMgr_initTemp 0x37fb4 clears the scan flag at event end.
    const positions = [...h.pixels.keys()];
    session.endEventToIdle();
    h.pixels.clear();
    const white = description(h.c.buildSecondaryPlan(null));
    adapter.text(white.text, white.x, white.y, white.color, white.align, white.width);
    assert.deepEqual([...h.pixels.keys()], positions);
    assert.deepEqual([...new Set(h.pixels.values())], ['rgb(255,255,255)']);
  });
}

test('S12-05 shipped map50 replacement clears the flag before its choice and notebook', () => {
  // EventMgr_tickEvent 0x395b8 calls endEvent(0) -> initTemp
  // 0x38014/0x37fb4 before checkAndDoEvent(-1,id) at 0x395c4.
  // APK mf/_FILE_M_50 function3 at VFS0x54efa ends with20[3];
  // condition3 starts function4's choice50 at VFS0x54f67.
  const session = trackNativeNotebookColor(new GameSession({ mapsJson, spritesJson }));
  const chunk = mapsJson.maps.find(map => map.id === 50).functions.chunks.find(chunk => chunk.id === 3);
  session.mapId = 50;
  session.funcQueue = [{ id: 3, pc: 0, instructions: decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: 50, chunkId: 3 }) }];
  const dispatchFlags = [];
  const evaluateAndQueue = session.evaluateAndQueue;
  session.evaluateAndQueue = function (...args) {
    dispatchFlags.push(this.nativeCheckColorPrv);
    return evaluateAndQueue.apply(this, args);
  };
  session.pump();
  let dialogues = 0;
  while (session.wait === 'dialogue' && dialogues < 100) {
    assert.equal(session.nativeCheckColorPrv, true);
    dialogues++;
    session.advanceDialogue();
  }
  assert.equal(dialogues, 27);
  assert.equal(session.wait, 'yieldTo');
  assert.deepEqual(session.yieldTo, { op: 20, eventId: 3 });
  assert.equal(session.nativeCheckColorPrv, true, 'opcode20 defers endEvent until the handoff tick');
  session.tick();
  assert.deepEqual(dispatchFlags, [false], 'initTemp clears the old flag before replacement dispatch');
  assert.equal(session.wait, 'select');
  assert.match(session.select.id, /^select:50:4:0:/);
  assert.equal(session.nativeCheckColorPrv, false);
  for (let i = 0; i < 10; i++) session.tick();
  assert.equal(session.wait, 'select');
  assert.equal(session.nativeCheckColorPrv, false);
  assert.equal(word565(description(referenceHost(session).c.buildSecondaryPlan(null)).color), 0xffff);
});

test('S12-05 opcode19 clears the previous-color flag at its deferred minigame handoff', () => {
  // EventMgr_tickEvent 0x395e4 loads the minigame, then 0x395ec calls
  // endEvent(0) -> initTemp; the 0x37fb4 store clears _checkColorPrv.
  const session = choiceSession();
  session.pump();
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.nativeCheckColorPrv, true);
  session.funcQueue = [{ id: 4, pc: 0, instructions: [{ opcode: 19, operands: [3], offset: 0 }] }];
  session.advanceDialogue();
  assert.equal(session.wait, 'yieldTo');
  assert.equal(session.nativeCheckColorPrv, true, 'the queued opcode has not ended the event yet');
  session.tick();
  assert.equal(session.wait, 'loader');
  assert.equal(session.pendingLoader.kind, 8);
  assert.equal(session.pendingLoader.miniId, 3);
  assert.equal(session.nativeCheckColorPrv, false);
});

test('ROP1-B36 (S12-05) the real bitmap paragraph renders white and does not use gray pen', () => {
  // Approved ROP1-B36: character description renders white regardless of checkColorPrv.
  const h = referenceHost({ nativeCheckColorPrv: true });
  assert.equal(h.detail.dscLengthPrefix, 36);
  const ink = description(h.c.buildSecondaryPlan(null));
  const adapter = h.c.secondaryCanvasAdapter({});
  adapter.text(ink.text, ink.x, ink.y, ink.color, ink.align, ink.width);
  // Approved ROP1-B318 (S20-04) widens row 18 by one glyph
  // ('알콜' -> '알코올'), so the ink coverage is 542, not 513.
  assert.equal(h.pixels.size, 542);
  assert.deepEqual([...new Set(h.pixels.values())], ['rgb(255,255,255)']);
  const positions = [...h.pixels.keys()];
  h.pixels.clear();
  h.c.session.nativeCheckColorPrv = false;
  const white = description(h.c.buildSecondaryPlan(null));
  adapter.text(white.text, white.x, white.y, white.color, white.align, white.width);
  assert.deepEqual([...h.pixels.keys()], positions);
  assert.deepEqual([...new Set(h.pixels.values())], ['rgb(255,255,255)']);
});

test('ROP1-B36 (S12-05) all shipped character descriptions render white regardless of flag', () => {
  // Raw RDI5 row18 is [size38, profile6, length36, text...]; approved ROP1-B36
  // renders white for all descriptions.
  for (let row = 0; row < 25; row++) {
    const detail = createCharacterDetail({ row, catalogs });
    const normal = description(characterDetailPlan(detail));
    const previous = description(characterDetailPlan(detail, 240, 400, { packId: 1, checkColorPrv: true }));
    assert.equal(word565(normal.color), 0xffff);
    assert.equal(word565(previous.color), 0xffff, `row${row}`);
  }
});

test('a choice without a preceding text opcode keeps the original white description', () => {
  const session = choiceSession({ precedingDialogue: false });
  session.pump();
  assert.equal(session.wait, 'select');
  assert.equal(session.nativeCheckColorPrv, false);
  const h = referenceHost(session);
  assert.equal(word565(description(h.c.buildSecondaryPlan(null)).color), 0xffff);
});

test('skipped dialogue does not set the prefix scan flag before a choice reference', () => {
  // EventMgr_setTextScript 0x3759c..0x375a8 returns on the skip flag
  // before reaching the _checkColorPrv=1 store at 0x37670.
  const session = choiceSession();
  session.skipping = true;
  session.pump();
  assert.equal(session.wait, 'select');
  assert.equal(session.nativeCheckColorPrv, false);
  assert.equal(word565(description(referenceHost(session).c.buildSecondaryPlan(null)).color), 0xffff);
});

test('other packs keep white character descriptions even with a Pack1 flag in a test double', () => {
  for (const packId of [2,3,4,5,6]) {
    const h = referenceHost({ nativeCheckColorPrv: true }, packId);
    assert.equal(word565(description(h.c.buildSecondaryPlan(null)).color), 0xffff);
  }
});

test('Pack1 tracking covers an already-started checkpoint dialogue and preserves it on reattachment', () => {
  const session = choiceSession();
  session.pump();
  session.nativeCheckColorPrv = true;
  assert.equal(trackNativeNotebookColor(session), session);
  assert.equal(session.nativeCheckColorPrv, true);
  const restored = new GameSession({ mapsJson, spritesJson });
  restored.mapId = session.mapId;
  restored.wait = 'dialogue';
  restored.dialogue = { ...session.dialogue };
  assert.equal(trackNativeNotebookColor(restored).nativeCheckColorPrv, true);
  restored.resetTransient();
  assert.equal(restored.nativeCheckColorPrv, false);
});

test('Pack2-6 sessions are returned with their methods and fields unchanged', () => {
  for (const id of [2,3,4,5,6]) {
    const session = { gamePack: { id }, execute() {}, resetTransient() {} };
    const entries = Object.entries(session);
    assert.equal(trackNativeNotebookColor(session), session);
    assert.deepEqual(Object.entries(session), entries);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-keyword-blank.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-keyword-blank", async () => {
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
function context() {
  const keywordStates = Array(80).fill(0);
  keywordStates[5] = 2;
  return { keywordStates, catalogs, packId: 1 };
}

test('ROP1-B34 (S12-01) blank final-row cell ignores touch and unacquired detail cannot open', () => {
  // Native Menu_ProcessTouchTable 0x51d30 (0x51e68..0x51e74) accepted all 5 cells
  // in the final row; approved ROP1-B34 ignores touches beyond enabled items on the page.
  // Native KeywordDscMenu_OnMsgOpen 0x4bd44 read the backing byte; detail requires acquired state.
  const ctx = context();
  const menu = createKeywordMenu({ ...ctx, focus: 'grid' });
  const touched = keywordTouch(menu, 88, 138, ctx);
  assert.equal(touched.state.selectedIndex, 0, 'blank cell touch does not change selection');
  assert.equal(touched.effect, null, 'blank cell touch produces no effect');
  assert.equal(touched.state, menu, 'blank cell touch leaves state unchanged');
  assert.throws(() => createKeywordDetail({ id: 0, keywordState: 0, catalogs, packId: 1 }),
    /keyword detail needs an acquired state/);
});

test('S12-01 category rebuild and reopen retain bytes beyond the new enabled count', () => {
  // getKeywordType 0x3c150..0x3c15c only overwrites matching entries;
  // getCountEnableKeywordType 0x3c18c never clears the remaining array.
  const ctx = context();
  for (const id of [4, 48, 1, 0]) ctx.keywordStates[id] = 2;
  const old = createKeywordMenu({ ...ctx, category: 1, focus: 'grid' });
  assert.deepEqual(old.enabledIds, [48, 4, 1, 0]);
  ctx.keywordStates.fill(0);
  ctx.keywordStates[5] = 2;
  const zone = keywordCategoryZone(0);
  const changed = keywordMenuPlan(keywordTouch(old, zone.x, zone.y, ctx).state, ctx).renderState;
  assert.deepEqual(changed.enabledIds, [5]);
  assert.deepEqual(changed.enabledSlots.slice(0, 5), [5, 4, 1, 0, 0]);
  const reopened = createKeywordMenu({ ...ctx, focus: 'grid', enabledSlots: changed.enabledSlots });
  const blank = keywordTouch(reopened, 88, 138, ctx).state;
  assert.equal(blank, reopened, 'blank cell touch is ignored');
  assert.equal(keywordTouch(reopened, 66, 158, ctx).state, reopened, 'no extra blank row');
});

test('ROP1-B34 (S12-01) production detail validation rejects stale Pack1 slot', () => {
  // Native KeywordDscMenu_OnMsgOpen 0x4bd44 read stale RAM slot;
  // approved ROP1-B34 restricts validation to enabledIds.
  const ctx = context();
  const leaf = Object.freeze({ ...createKeywordMenu({ ...ctx, focus: 'grid' }), selectedIndex: 1 });
  const c = createRop1HostContext({ secondary: { kind: 'keyword', phase: 'ingame', leaf, detail: null,
      owner: { isLive: () => true, detach() {} } }, GAME_PACK: { id: 1 }, catalogs,
    session: { snapshot: () => ({ switches: { keywords: Array(20).fill(0) } }) }, halt: false });
  try {
    // keywordEntryState is lane-internal; its production consumer
    // openKeywordDetail must reject the stale slot and unknown ids alike.
    c.openKeywordDetail(0, 1);
    assert.equal(c.secondary.detail, null, 'stale slot 0 is rejected');
    c.openKeywordDetail(19, 19);
    assert.equal(c.secondary.detail, null, 'unrelated IDs remain rejected');
    c.GAME_PACK = { id: 2 };
    c.openKeywordDetail(0, 1);
    assert.equal(c.secondary.detail, null);
  } finally { disposeRop1HostContext(c); }
});

test('other packs keep ignoring blank keyword cells', () => {
  const ctx = context(); ctx.packId = 2;
  const menu = createKeywordMenu({ ...ctx, focus: 'grid' });
  assert.equal(keywordTouch(menu, 88, 138, ctx).state, menu);
  assert.equal(keywordKey(menu, -5, ctx).effect.id, 5);
  assert.throws(() => createKeywordDetail({ id: 0, keywordState: 0, catalogs, packId: 2 }));
});

test('S12-01 production close retains Pack1 backing slots for the next notebook opening', () => {
  const ctx = context();
  const leaf = createKeywordMenu(ctx);
  for (const packId of [1, 2]) {
    const nativeMenu = {};
    const c = createRop1HostContext({ secondary: { kind: 'keyword', phase: 'ingame', leaf,
      owner: { detach() {} } }, secondaryMount: null, GAME_PACK: { id: packId },
      nativeMenu, catalogs });
    try {
      c.closeSecondary();
      assert.equal(nativeMenu.keywordEnabledSlots, packId === 1 ? leaf.enabledSlots : undefined);
    } finally { disposeRop1HostContext(c); }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-keyword-fresh-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-keyword-fresh-reset", async () => {
const root = resolve(__TESTS_DIR, '..');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const bitmapFont = createBitmapFont(JSON.parse(readFileSync(resolve(root, 'public/assets/font.json'), 'utf8')));
const noop = () => {};

function makeHost(packId = 1, keywordStates = null) {
  const states = keywordStates ? [...keywordStates] : Array(80).fill(2);
  const game = createGameState();
  states.forEach((state, id) => { if (state) setSwitchKeyword(game, id, state); });
  const session = { gamePack: { id: packId }, game,
    snapshot: () => ({ switches: { keywords: game.keywordBytes, char: game.charBytes,
      events: game.eventBytes, under: game.underBytes, quest: game.questBytes,
      minimap: game.minimapBytes } }) };
  const menu = createNativeMenu();
  menu.open(2);
  const ctx = {
    canvas: { width: 240, height: 400 },
    save: noop, restore: noop, drawImage: noop, fillRect: noop, strokeRect: noop,
    clearRect: noop, beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop, fill: noop,
    fillText: noop, measureText: () => ({ width: 10 }), setTransform: noop, translate: noop,
    scale: noop, rotate: noop, rect: noop, clip: noop, closePath: noop,
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: noop, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '',
  };
  const artStub = { width: 10, height: 10 };
  const group = n => Array(n).fill(artStub);
  const c = createRop1HostContext({
    secondary: null, nativeMenu: menu, session, catalogs,
    request: 1, GAME_PACK: { id: packId }, halt: false, lastSnap: session.snapshot(),
    lastPanelSig: null, menuRepaintWanted: null, menuAcquireQueue: [], menuAcquireGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    pendingCharSelPoint: null, pendingOverviewMenuPoint: null, pendingItemMenuPoint: null,
    screen: 'game',
    gate: { isCurrent: token => token === 1, issue: () => 1 }, nativeTitleReturnOwnsInput: () => false,
    syncChrome: noop, requestMenuPaint: noop,
    notify: message => { throw new Error(message); },
    renderer: { ctx, font: bitmapFont, present: noop, drawAnchored: noop,
      drawSpriteParts: noop, drawRunText: noop, invalidate: noop,
      loadImage: async () => artStub },
  });
  // The boot lane publishes its own gate on c; restore the fixture gate the
  // commit identity check reads (token 1 is current).
  c.gate = { isCurrent: token => token === 1, issue: () => 1 };
  const plan = () => {
    const live = menu.snapshot();
    const groups = { 'p/RMGC': group(32), 'p/RMGM': group(32), 'p/RMKW': group(32),
      'p/RMPF': group(32), 'c/RPT1': group(32), rpt1: group(32) };
    return {
      epoch: live.epoch, rev: live.rev, tab: live.tab, acquireGen: 0,
      acquireHead: null, acquire: null, secondary: c.secondary, notice: null,
      ops: describeNativeMenuDraw(live, session.snapshot(), catalogs,
        { activeSecondary: c.secondary ? { kind: c.secondary.kind } : undefined }),
      assets: { noteImages: [artStub], noteParts: group(81), rmni: group(32),
        rmnt: group(32), rmgm: group(32), rmi: group(256), rmgc: group(32), rpt1: group(32) },
      texts: {},
      secondaryPre: { status: 'ready', live: c.secondary?.owner, groups },
    };
  };
  return { c, menu, plan, packed: game.keywordBytes, states };
}

test('ROP1-B41 (S12-R4-V01) createKeywordMenu sets pendingCategory:null on fresh pack1 category 0', () => {
  // Native KeywordMenu_OnMsgOpen 0x4cec4 left raw category 0 unnormalized;
  // approved ROP1-B41 initializes pendingCategory as null.
  const keywordStates = Array(80).fill(2);
  const context = { catalogs, keywordStates };

  const freshPack1 = createKeywordMenu({ ...context, packId: 1 });
  assert.equal(freshPack1.category, 0);
  assert.equal(freshPack1.pendingCategory, null);
  assert.equal(freshPack1.focus, 'category');
  assert.equal(freshPack1.selectedIndex, 0);

  const pack2 = createKeywordMenu({ ...context, packId: 2 });
  assert.equal(pack2.category, 0);
  assert.equal(pack2.pendingCategory, null);

  const cat1 = createKeywordMenu({ ...context, packId: 1, category: 1 });
  assert.equal(cat1.pendingCategory, null);

  const grid = createKeywordMenu({ ...context, packId: 1, focus: 'grid' });
  assert.equal(grid.pendingCategory, null);
});

test('ROP1-B41 (S12-R4-V01) pre-render selection is preserved on first drawBg', () => {
  // Native KeywordMenu_drawBg 0x4caac reset selection to 0 through setMenu 0x5152c / setSelMenu 0x51508;
  // approved ROP1-B41 preserves pre-render selection.
  const keywordStates = Array(80).fill(2);
  const context = { catalogs, keywordStates, packId: 1 };
  let leaf = createKeywordMenu(context);
  assert.equal(leaf.pendingCategory, null);

  leaf = keywordKey(leaf, -5, context).state;
  assert.equal(leaf.focus, 'grid');
  assert.equal(leaf.selectedIndex, 0);
  assert.equal(leaf.pendingCategory, null);

  leaf = keywordKey(leaf, -4, context).state;
  assert.equal(leaf.focus, 'grid');
  assert.equal(leaf.selectedIndex, 1);
  assert.equal(leaf.pendingCategory, null);

  const plan = keywordMenuPlan(leaf, context);
  assert.equal(plan.renderState.pendingCategory, null);
  assert.equal(plan.renderState.selectedIndex, 1, 'first drawBg preserves pre-render selection');
  assert.equal(plan.renderState.focus, 'grid', 'focus remains in grid');

  const marker = plan.ops.find(op => op.art === 'p/RMGM');
  assert.ok(marker);
  assert.deepEqual([marker.x, marker.y], [88, 138]);

  const next = keywordKey(plan.renderState, -4, context).state;
  assert.equal(next.selectedIndex, 2);
  const nextPlan = keywordMenuPlan(next, context);
  assert.equal(nextPlan.renderState.selectedIndex, 2, 'normalized category retains navigation');
});

test('ROP1-B41 (S12-R4-V01) host openSecondary installs pendingCategory:null and first render preserves pre-render keys', () => {
  // openSecondary(keyword) installs fresh leaf with pendingCategory:null.
  // Intervening keys (OK, RIGHT) advance focus and selection; first render preserves selection 1.
  const h = makeHost(1);
  assert.equal(h.c.openSecondary('keyword'), true);
  assert.equal(h.c.secondary.leaf.category, 0);
  assert.equal(h.c.secondary.leaf.pendingCategory, null);
  assert.equal(h.c.secondary.leaf.focus, 'category');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);

  h.c.secondaryKey('confirm');
  assert.equal(h.c.secondary.leaf.focus, 'grid');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);
  assert.equal(h.c.secondary.leaf.pendingCategory, null);

  h.c.secondaryKey('right');
  assert.equal(h.c.secondary.leaf.focus, 'grid');
  assert.equal(h.c.secondary.leaf.selectedIndex, 1);
  assert.equal(h.c.secondary.leaf.pendingCategory, null);

  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.c.secondary.leaf.selectedIndex, 1);
  assert.equal(h.c.secondary.leaf.pendingCategory, null);
  assert.equal(h.c.secondary.leaf.focus, 'grid');

  assert.equal(h.c.secondaryRenderPoint(), null, 'subsequent idle frame needs no rebuild');
});

test('ROP1-B41 (S12-R4-V01) detail opened before first render keeps detail and underlying leaf selection', () => {
  // Detail opened before first render retains selection 1 on underlying leaf.
  const h = makeHost(1);
  assert.equal(h.c.openSecondary('keyword'), true);
  const targetId = h.c.secondary.leaf.enabledIds[1];

  h.c.secondaryKey('confirm');
  h.c.secondaryKey('right');
  assert.equal(h.c.secondary.leaf.selectedIndex, 1);

  h.c.secondaryKey('confirm');
  assert.ok(h.c.secondary.detail);
  assert.equal(h.c.secondary.detail.id, targetId);
  assert.equal(h.c.secondary.leaf.pendingCategory, null);

  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.ok(h.c.secondary.detail, 'detail remains open');
  assert.equal(h.c.secondary.detail.id, targetId);
  assert.equal(h.c.secondary.leaf.selectedIndex, 1, 'underlying leaf selection preserved');
  assert.equal(h.c.secondary.leaf.pendingCategory, null);
});

test('ROP1-B41 (S12-R4-V01) all packs retain pre-render keyword navigation', () => {
  for (const packId of [1, 2]) {
    const keywordStates = Array(80).fill(2);
    const context = { catalogs, keywordStates, packId };
    let leaf = createKeywordMenu(context);
    assert.equal(leaf.pendingCategory, null);
    leaf = keywordKey(leaf, -5, context).state;
    leaf = keywordKey(leaf, -4, context).state;
    assert.equal(leaf.selectedIndex, 1);
    const plan = keywordMenuPlan(leaf, context);
    assert.equal(plan.renderState.selectedIndex, 1);
    const marker = plan.ops.find(op => op.art === 'p/RMGM');
    assert.deepEqual([marker.x, marker.y], [88, 138]);
  }
});

test('ROP1-B39 (S12-R7-01) empty category grid ignores horizontal keys and cannot open stale slot', () => {
  // Native KeywordMenu_KeyPressed 0x4c940..0x4c95c / shiftCurSel 0x51570 moved selection via (0+1)%0 = 1;
  // approved ROP1-B39 ignores horizontal navigation in empty categories and ignores confirm on empty list.
  const keywordStates = Array(80).fill(0);
  keywordStates[0] = 2; // 의문의 초대, category 1
  keywordStates[1] = 2; // 각자의 사연, category 1
  const h = makeHost(1, keywordStates);
  assert.equal(h.c.openSecondary('keyword'), true);
  // Fresh category0 is empty; Right updates immediately under Approved ROP1-B125.
  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.c.secondary.leaf.category, 1);
  assert.equal(h.c.secondary.leaf.count, 2);
  assert.deepEqual([...h.c.secondary.leaf.enabledIds], [1, 0]);
  // Left switches back to category 0 immediately (count 0); Down does not enter grid under Approved ROP1-B125.
  h.c.secondaryKey('left');
  h.c.secondaryKey('down');
  assert.equal(h.c.secondary.leaf.focus, 'category');
  assert.equal(h.c.secondary.leaf.category, 0);
  assert.equal(h.c.secondary.leaf.count, 0);
  // Grid focus in empty category (e.g. from restored state or direct setup) ignores navigation.
  h.c.secondary.leaf = { ...h.c.secondary.leaf, focus: 'grid' };
  // Horizontal key in empty category does not move selection; OK produces no detail.
  h.c.secondaryKey('right');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);
  h.c.secondaryKey('confirm');
  assert.equal(h.c.secondary.detail, null);
  // Packs 2-6 keep their existing zero-count no-op (no shared change).
  const emptyPack2 = createKeywordMenu({ keywordStates, catalogs, category: 0, focus: 'grid', packId: 2 });
  assert.deepEqual([...emptyPack2.enabledIds], []);
  assert.equal(keywordKey(emptyPack2, 6, { catalogs, keywordStates, packId: 2 }).state, emptyPack2);
});

test('ROP1-B39 (S12-R7-01) empty category Left does not move selection to -1', () => {
  // Native KeywordMenu_KeyPressed 0x4c970..0x4c988 / shiftCurSel 0x51570 created selection -1;
  // approved ROP1-B39 keeps selection at 0.
  const keywordStates = Array(80).fill(0);
  keywordStates[0] = 2; // 의문의 초대, category 1
  keywordStates[1] = 2; // 각자의 사연, category 1
  const h = makeHost(1, keywordStates);
  assert.equal(h.c.openSecondary('keyword'), true);

  // Switch to category 1 (count 2), then switch to category 0 (count 0).
  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  h.c.secondaryKey('left');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.c.secondary.leaf.category, 0);
  assert.equal(h.c.secondary.leaf.count, 0);
  // Set focus to grid for empty category navigation test.
  h.c.secondary.leaf = { ...h.c.secondary.leaf, focus: 'grid' };
  assert.equal(h.c.secondary.leaf.focus, 'grid');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);

  // Production host path: Left does not step selection to -1.
  h.c.secondaryKey('left');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);

  // Up key on selection 0 enters category focus.
  h.c.secondaryKey('up');
  assert.equal(h.c.secondary.leaf.focus, 'category');

  // Verify pack 1 via keywordKey:
  const ctx1 = { catalogs, keywordStates, packId: 1 };
  const baseGrid = Object.freeze({
    kind: 'keyword-menu',
    focus: 'grid',
    category: 0,
    count: 0,
    enabledIds: Object.freeze([]),
    enabledSlots: Object.freeze([0]),
    page: 0,
    pageCount: 1,
  });

  // Step Left and Right from 0: stay at 0
  assert.equal(keywordKey({ ...baseGrid, selectedIndex: 0 }, 4, ctx1).state.selectedIndex, 0);
  assert.equal(keywordKey({ ...baseGrid, selectedIndex: 0 }, 6, ctx1).state.selectedIndex, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-keyword-reinitialize.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-keyword-reinitialize", async () => {
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

function fixture(packId = 1) {
  const keywordStates = Array(80).fill(0);
  for (const id of [0, 1, 4, 5]) keywordStates[id] = 2;
  const context = { keywordStates, catalogs, packId };
  const leaf = createKeywordMenu({ ...context, category: 1, focus: 'grid' });
  const game = createGameState();
  keywordStates.forEach((state, id) => { if (state) setSwitchKeyword(game, id, state); });
  const session = { gamePack: { id: packId }, game,
    snapshot: () => ({ switches: { keywords: game.keywordBytes, char: game.charBytes,
      events: game.eventBytes, under: game.underBytes, quest: game.questBytes,
      minimap: game.minimapBytes } }) };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, nativeMenu: {}, catalogs, session,
    overviewPresentation: overviewFullInitialize(),
    secondary: { kind: 'keyword', phase: 'ingame', leaf, owner: { detach() {} } },
    secondaryMount: null, secondaryMountSig: null, lastPanelSig: null,
  });
  return { c, context, leaf };
}

test('ROP1-B37 (S12-R2-01) full notebook Initialize resets category first and clears unused slots', () => {
  // Native GMenuFrame_Initialize 0x3b224..0x3b230 ran KeywordMenu_init(0) with the old category
  // before KeywordMenu_initTemp 0x3b230 reset category to 0.
  // Approved ROP1-B37 resets category to 0 first and clears unused slots.
  const { c, context, leaf } = fixture();
  assert.deepEqual(leaf.enabledIds, [4, 1, 0]);
  context.keywordStates[4] = 3; // Opening its description marks it read; the live list stays frozen.
  c.closeSecondary();
  assert.deepEqual(c.nativeMenu.keywordEnabledSlots.slice(0, 3), [4, 1, 0]);
  c.resetOverviewPresentation();
  assert.deepEqual([...c.nativeMenu.keywordEnabledSlots.slice(0, 3)], [5, 0, 0]);
  const reopened = createKeywordMenu({ ...context, focus: 'grid', enabledSlots: c.nativeMenu.keywordEnabledSlots });
  assert.deepEqual(reopened.enabledSlots.slice(0, 3), [5, 0, 0]);
  // Touching blank cell is ignored; selection stays at 0.
  const blank = keywordTouch(reopened, 88, 138, context).state;
  assert.equal(keywordKey(blank, -5, context).effect.id, 5);
  assert.equal(keywordTouch(blank, 88, 138, context).effect, null);
  assert.equal(c.nativeMenu.keywordCategory, 0);
});

test('S12-R2-01 other packs do not acquire the Pack1 retained backing table', () => {
  const { c } = fixture(2);
  c.closeSecondary();
  c.resetOverviewPresentation();
  assert.equal(c.nativeMenu.keywordEnabledSlots, undefined);
  assert.equal(c.nativeMenu.keywordCategory, undefined);
});

test('S12-R2-01 keyboard initTemp resets the retained category without rebuilding its bytes', () => {
  // GMenuFrame_initTemp(2) 0x3b138 -> KeywordMenu_initTemp 0x4bfec.
  const { c } = fixture();
  c.closeSecondary();
  const slots = c.nativeMenu.keywordEnabledSlots;
  c.overviewPresentationOnKeyboardTabChange(2);
  assert.equal(c.nativeMenu.keywordCategory, 0);
  assert.equal(c.nativeMenu.keywordEnabledSlots, slots);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-keyword-render-category.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-keyword-render-category", async () => {
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const context = { catalogs, keywordStates: Array(80).fill(2), packId: 1 };

test('Approved ROP1-B125 (S12-01) right/down/right switches to new category immediately and steps within new grid', () => {
  // Approved ROP1-B125 (S12-01, round 14): the APK KeyPressedInTab 0x4c870..0x4c8c8 only wrote raw type and
  // read the old count until drawBg 0x4cb0c -> 0x4cdc4..0x4cdd0. The port rebuilds immediately.
  const initial = createKeywordMenu(context);
  assert.equal(initial.count, 26);
  let state = keywordKey(initial, -4, context).state;
  assert.equal(state.category, 1);
  assert.equal(state.pendingCategory, null);
  assert.equal(state.count, 43);
  assert.notEqual(state.enabledIds, initial.enabledIds);
  assert.equal(state.enabledIds[0], 74);
  assert.equal(state.selectedIndex, 0);
  state = keywordKey(state, -2, context).state;
  assert.equal(state.focus, 'grid');
  assert.equal(state.selectedIndex, 0);
  state = keywordKey(state, -4, context).state;
  assert.equal(state.selectedIndex, 1);
  assert.equal(state.enabledIds[state.selectedIndex], 73);
  const plan = keywordMenuPlan(state, context);
  assert.equal(plan.renderState.count, 43);
  assert.equal(plan.renderState.selectedIndex, 1);
  assert.equal(plan.renderState.enabledIds[0], 74);
  assert.equal(plan.renderState.pendingCategory, null);
  assert.equal(plan.renderState.focus, 'grid');
  assert.equal(plan.ops.find(op => op.op === 'text').text, catalogs.groups['6'].rows[73].subject);
  assert.equal(keywordKey(plan.renderState, -5, context).effect.id, 73);
});

test('Approved ROP1-B125 (S12-01) down tests the newly selected category count', () => {
  for (const sourceEmpty of [true, false]) {
    const keywordStates = Array(80).fill(0);
    keywordStates[sourceEmpty ? 4 : 5] = 2;
    const ctx = { ...context, keywordStates };
    const initial = createKeywordMenu(ctx);
    let state = keywordKey(initial, -4, ctx).state;
    state = keywordKey(state, -2, ctx).state;
    assert.equal(state.focus, sourceEmpty ? 'grid' : 'category');
    assert.equal(state.count, sourceEmpty ? 1 : 0);
    assert.equal(state.selectedIndex, 0);
  }
});

test('S12-04 category touches rebuild in drawBg after the old list handles input', () => {
  const initial = createKeywordMenu({ ...context, focus: 'grid', selectedIndex: 20 });
  const zone = keywordCategoryZone(1);
  const touched = keywordTouch(initial, zone.x, zone.y, context).state;
  assert.equal(touched.focus, 'category');
  assert.equal(touched.count, 26);
  assert.equal(touched.selectedIndex, 20);
  assert.equal(touched.pendingCategory, 1);
  const rendered = keywordMenuPlan(touched, context).renderState;
  assert.equal(rendered.count, 43);
  assert.equal(rendered.selectedIndex, 0);
});

test('other packs retain immediate category rebuilds', () => {
  const ctx = { ...context, packId: 2 };
  const initial = createKeywordMenu(ctx);
  let state = keywordKey(initial, -4, ctx).state;
  assert.equal(state.count, 43);
  state = keywordKey(state, -2, ctx).state;
  state = keywordKey(state, -4, ctx).state;
  assert.equal(state.enabledIds[state.selectedIndex], 73);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-minimap-resume-rate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-minimap-resume-rate", async () => {
function fixture(fps, gasRunning, packId = 1) {
  const c = createRop1HostContext({ GAME_PACK: { id: packId }, screen: 'game', appHidden: true,
    session: { gamePack: { id: packId } }, lastSnap: {}, lastTick: 0, lastPlaytimeTick: 0,
    gameTickMs: Math.trunc(1000 / fps), gameTouchClock: () => 1000, Date: { now: () => 1000 },
    performance: { now: () => 1000 },
  });
  c.frameLoop = Object.assign(() => {}, { nativeTimer: { period: Math.trunc(1000 / fps), deadline: 900, epoch: 0 } });
  // The frame-loop lane resolves frameLoop/delivery through runtime -> ports
  // -> api (hostHandle); mirror the fixture stubs there so the real
  // onAppVisible schedules on this timer and runs synchronously (no queued
  // Show delivery), exactly like the former extracted-function fixture.
  if (c.runtime) c.runtime.frameLoop = c.frameLoop;
  if (c.ports) c.ports.frameLoop = c.frameLoop;
  if (c.runtime) c.runtime.pack1FrameDelivery = null;
  if (c.ports) c.ports.pack1FrameDelivery = null;
  if (c.api) c.api.pack1FrameDelivery = null;
  c.pack1FrameDelivery = null;
  c.resumeTimerAfterAppShow = () => {};
  c.resumeTimer = () => { gasRunning = true; };
  c.gameTouchClock = () => 1000;
  // Production minimapDeps callbacks (minimap-hud lane): pack-1 close only
  // restores the frame rate; non-pack-1 close also resumes the gas timer.
  const controller = createMinimapController({
    onResumeTimer: () => { if (packId !== 1) c.resumeTimer(); },
    onRestoreFrameRate: () => {
      if (packId !== 1) return;
      c.session.nativeCursorNeedsCheck = true;
      c.frameLoop.nativeTimer.period = c.gameTickMs;
    },
    getSession: () => c.session, getSnapshot: () => ({}), buildPlan: () => ({ available: true }),
    getToken: () => 1, isCurrent: () => true, timerRunning: () => gasRunning,
    onPauseTimer() { gasRunning = false; }, syncChrome() {}, focusClose() {}, focusGame() {},
    repaintScene() {}, notify(message) { throw new Error(message); },
  });
  controller.open({ paint: false });
  return { c, controller, gasRunning: () => gasRunning };
}

test('S12-R2-03 minimap cancel restores every selected game period after Show, even without gas', () => {
  // MiniMap_KeyPressed 0x566d4..0x566e0 -> GameFrame_SetElementFunc
  // 0x3dbcc -> MyTimer_setFrameRateDefault 0x56740..0x56754.
  // MyTimer_setTimer 0x56848 schedules 30ms; 0x56864 selects 20fps.
  // OptionMenu_SetValue 0x5af84..0x5af94 reads bytes at 0x77f08.
  for (const [fps, period] of [[6, 166], [10, 100], [14, 71], [18, 55], [22, 45]]) {
    for (const running of [true, false]) {
      const { c, controller, gasRunning } = fixture(fps, running);
      c.onAppVisible();
      // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B76 (S19-09) / ROP1-B79 (S21-02): Show preserves the selected minimap period instead of forcing 20fps.
      assert.equal(c.frameLoop.nativeTimer.period, period, 'ROP1-B79 preserves the minimap owner period');
      assert.equal(c.frameLoop.nativeTimer.deadline, 1030);
      assert.equal(controller.close(), true);
      assert.equal(c.frameLoop.nativeTimer.period, period, `fps${fps}/gas${running}`);
      assert.equal(c.frameLoop.nativeTimer.deadline, 1030, 'installing GameFrame does not reschedule the reserved callback');
      assert.equal(gasRunning(), false, 'Pack1 gas resumes in its next GameFrame_Process');
    }
  }
});

test('S12-R2-03 minimap lifecycle teardown does not reinstall a retiring GameFrame', () => {
  const { c, controller } = fixture(6, true);
  c.onAppVisible();
  controller.forceClose();
  // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B76 (S19-09) / ROP1-B79 (S21-02): forceClose does not restore a rate, and Show leaves the selected 166ms tick in place.
  assert.equal(c.frameLoop.nativeTimer.period, 166);
});

test('S12-R2-03 other packs preserve their existing gas-timer close behavior', () => {
  for (const running of [true, false]) {
    const { c, controller, gasRunning } = fixture(6, running, 2);
    c.frameLoop.nativeTimer.period = 50;
    controller.close();
    assert.equal(c.frameLoop.nativeTimer.period, 50);
    assert.equal(gasRunning(), running);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-null-show-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-null-show-audio", async () => {
// The genuine modular Pack-1 stack supplies createAudioOwner/ensureTrack/
// frameLoop/onAppHidden/onAppVisible and the whole Hide/Show lifecycle; the
// fixture below only installs its trace/clock seams on that real context.
async function settle() { for (let i = 0; i < 24; i++) await Promise.resolve(); }
function assertFlushedBeforePlay(trace) {
  const flush = trace.lastIndexOf('flush'), play = trace.lastIndexOf('play');
  assert.ok(flush >= 0 && play > flush, JSON.stringify(trace));
}
function observeHelpFrameTails(h) {
  const checker = h.c.serviceNativeMapBgm;
  h.c.serviceNativeMapBgm = (...args) => { h.trace.push('checker'); return checker(...args); };
}

async function fixture(kind = 'profile', packId = 1, playDelay = 0, nativeRoom = false) {
  let clock = 1000, finishPaint;
  const trace = [], players = [];
  const isMini = kind === 'mini0' || kind === 'mini2';
  const isGameOver = kind === 'gameover';
  const miniId = isMini ? Number(kind.slice(4)) : null;
  const secondary = kind === 'transfer' || isGameOver || isMini ? null : kind === 'help'
    ? { kind: 'help', phase: 'ingame', detail: null }
    : { kind: kind === 'keyword' ? 'keyword' : 'char',
      phase: 'ingame', detail: kind === 'list' ? null : {} };
  const session = { gamePack: { id: packId }, wait: isMini ? 'minigame' : isGameOver ? 'gameover' : null,
    snapshot: () => ({ wait: session.wait, error: null }), tick() {}, drainEffects: () => [] };
  const mg = isMini ? { id: miniId } : null;
  const isMenuOpen = () => !isMini && !isGameOver;
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, screen: 'game', request: 1,
    session, lastSnap: { wait: null },
    secondary, transferDraft: kind === 'transfer' ? {} : null,
    nativeMenu: { isOpen: isMenuOpen, snapshot: () => ({ open: isMenuOpen(), tab: kind === 'transfer' ? 0 : 1, leaf: true }) },
    menuPaintIdentity: { epoch: 1, rev: 1, seq: 1 },
    appHidden: false, paused: false, halt: false, mg, pack1HostBoundary: null,
    lastTick: 1000, lastMenuTick: 1000, lastQuickRetry: 0, menuTickCount: 0,
    lastPlaytimeTick: 1000, playtimeMs: 0, retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 1000,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    pendingAppTimerResume: null, pendingCheckpointPlaytimeResume: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    pendingNativeTitleReturn: null,
    gameFrame: 0, gameTickMs: 55, MENU_CADENCE_MS: 50, quickSaveState: null,
    Date: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame() {},
    gate: { isCurrent: token => token === c.request }, paintOwner: { busy: () => false },
    minimapController: { isOpen: () => false }, processNativeTitleReturn: () => false,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    revalidateMenuOwnership() {},
    isOptionsAudioHeld: () => false, desiredTrackKey: () => 'bgm:2',
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    manifest: { audioByName: new Map([['snd/_S_BG_02.ogg', { src: 'bg-2.ogg' }]]) },
    bgmAudio: () => ({ src: 'bg-2.ogg' }),
    notify(message) { throw new Error(message); }, reportError(error) { throw error; },
    renderGame() {
      trace.push('render');
      return new Promise(resolve => { finishPaint = status => {
        if (status === 'painted') {
          trace.push('flush');
          if (c.nativeMenu.isOpen()) c.menuPaintIdentity.seq++;
        }
        resolve(status);
      }; });
    },
  });
  // `gate` is consumed as a createRop1HostContext option, so the boot lane's
  // own gate (whose token is not the fixture request 1) is published on c;
  // restore the fixture gate the audio/frame lanes read via `c.gate`.
  c.gate = { isCurrent: token => token === c.request, issue: () => c.request };
  // The boot lane publishes its own (closed) native menu into ports, which
  // hostHandle-based lanes resolve before the fixture menu; keep one synced
  // cell (state bucket + runtime + ports + api) for `c.nativeMenu`.
  let menuCell = c.nativeMenu;
  const setMenu = (value) => {
    menuCell = value;
    if (c.state?.menu) c.state.menu.nativeMenu = value;
    if (c.runtime) c.runtime.nativeMenu = value;
    if (c.ports) c.ports.nativeMenu = value;
    if (c.api) c.api.nativeMenu = value;
  };
  Object.defineProperty(c, 'nativeMenu', {
    configurable: true, enumerable: true,
    get: () => menuCell, set: setMenu,
  });
  setMenu(menuCell);
  // Frame delivery resolves runtime -> ports -> api in the frame-loop lane
  // and api-first in the chrome lane; keep one synced cell so tests that
  // assign `c.pack1FrameDelivery = createBusyFrame()` steer every lane.
  // The default is null (synchronous Hide/Show), mirroring the former
  // extracted-function fixture which had no delivery gate installed.
  let deliveryCell = null;
  const setDelivery = (value) => {
    deliveryCell = value;
    if (c.runtime) c.runtime.pack1FrameDelivery = value;
    if (c.ports) c.ports.pack1FrameDelivery = value;
    if (c.api) c.api.pack1FrameDelivery = value;
  };
  Object.defineProperty(c, 'pack1FrameDelivery', {
    configurable: true, enumerable: true,
    get: () => deliveryCell, set: setDelivery,
  });
  setDelivery(null);
  // Production Hide/Show listener bodies (chrome audio + frame-loop timer):
  // api.appHidden/api.appVisible are the combined document-listener owners.
  c.hideAudio = () => c.api.appHidden?.();
  c.showAudio = () => c.api.appVisible?.();
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: packId === 1, createPlayer(src) {
    const player = { src, currentTime: 0, readyState: 4,
      play() { trace.push('play'); clock += playDelay; return Promise.resolve(); }, pause() { trace.push('pause'); },
      removeAttribute() {}, load() {},
    };
    players.push(player); return player;
  } });
  if (nativeRoom) c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', 1, { nativeMapLoad: nativeRoom }); await settle();
  assert.deepEqual(trace, ['play']);
  players[0].currentTime = 12;
  trace.length = 0;
  return { c, trace, players,
    hide() { c.hideAudio(); },
    show(time = 2000) {
      clock = time;
      c.showAudio();
      if (c.pack1FrameDelivery) c.pack1FrameDelivery.retry();
    },
    frame(time) { clock = time; c.frameLoop(time); },
    async finish(status = 'painted') {
      // The room paint may be deferred behind the frame-load barrier's
      // settlement; let that microtask run so renderGame has started.
      await settle(); finishPaint(status); await settle();
    },
  };
}

// CharInfoMenu_OnMsgOpen 0x2f574..0x2f598, KeywordDscMenu_OnMsgOpen
// 0x4bd7c..0x4bda0, CharSelMenu_OnMsgOpen 0x2fb18..0x2fb40 install Null
// ShowNotify. MainFrame_ShowNotify 0x4e234..0x4e280 tail-calls ResumeSound 0x5c3c8.
// Under Approved ROP1-B95, the retained player resumes inside ShowNotify.
for (const kind of ['profile', 'keyword', 'transfer']) {
  test(`S12-R2-04 ${kind}: MainFrame_ShowNotify resumes retained player inside Show`, async () => {
    const h = await fixture(kind);
    h.hide(); h.show(); await settle();
    assert.equal(h.trace.includes('play'), true, 'MainFrame_ShowNotify 0x4e280 ResumeSound resumes retained clip');
    assert.equal(h.players.at(-1).currentTime, 12);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
    h.c.ensureTrack('bgm:2', 1, { retry: true });
    assert.equal(h.trace.filter(op => op === 'play').length, 1, 'incidental retries do not duplicate resumed clip');
    h.frame(2020); assert.equal(h.trace.includes('render'), false);
    h.frame(2030); assert.equal(h.trace.at(-1), 'render');
    await h.finish();
    assert.equal(h.players.at(-1).currentTime, 12);
    h.frame(2080); await h.finish();
    assert.equal(h.trace.filter(op => op === 'play').length, 1);
  });
}

// HelpMenu_OnMsgOpen 0x49bbc loads GOT slot 0x767f8 (=0x4d974
// MainFrame_Null); 0x49bd4/0x49bd8 store it as Hide/Show for
// MainFrame_ElementAt 0x4da70, so the in-game Help owner has a Null
// ShowNotify like the detail leaves above. MainFrame_ShowNotify
// 0x4e25c..0x4e280 calls that Null Show, arms the timer, then
// ResumeSound 0x5c3c8. Under Approved ROP1-B95, the retained player
// resumes inside ShowNotify.
test('S08-R3-01 in-game Help: MainFrame_ShowNotify resumes retained player inside Show', async () => {
  const h = await fixture('help', 1, 0, true);
  observeHelpFrameTails(h);
  h.hide(); h.show(); await settle();
  assert.equal(h.trace.includes('play'), true, 'MainFrame_ShowNotify 0x4e280 ResumeSound resumes retained clip');
  assert.equal(h.players.at(-1).currentTime, 12);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
  h.c.ensureTrack('bgm:2', 1, { retry: true });
  assert.equal(h.trace.filter(op => op === 'play').length, 1, 'incidental retries do not duplicate resumed clip');
  h.frame(2020); assert.equal(h.trace.includes('render'), false);
  h.frame(2030); assert.equal(h.trace.at(-1), 'render');
  await h.finish();
  assert.equal(h.players.at(-1).currentTime, 12);
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  for (const time of [2080, 2130, 2180, 2230]) { h.frame(time); await h.finish(); }
  assert.equal(h.c.menuTickCount, 5, 'Help keeps its Null Process and advances five menu frames');
  assert.equal(h.trace.filter(op => op === 'checker').length, 5);
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
  assert.equal(h.players.length, 1, 'the retained player is reused');
});

// INT-15-A01: res_freeBGMSound 0x5c62c calls StopBgmSound (currentIndex
// becomes255 at0x5c618), then FreeBGMSound0x5c568 clears the clip handle.
// Help's Null Show0x49bbc..0x49bd8 cannot reserve another clip. Both checker
// paths return on255 at0x5ca70..0x5ca78 and0x5ca94..0x5caa0, even after
// timerCB's resumed Process/Render/flush/checker0x56894..0x568c8 repeats.
test('INT-15-A01 in-game Help: a clip freed before Hide/Show stays absent across five resumed tails', async () => {
  const h = await fixture('help', 1, 0, true);
  observeHelpFrameTails(h);
  // The room retains its selected BGM index while releaseMap frees the
  // current clip: the production owner represents currentIndex255 as released.
  h.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');
  assert.equal(h.c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  h.trace.length = 0;
  const created = h.c.audioOwner.snapshot().created;
  function assertAbsent() {
    assert.equal(h.trace.includes('play'), false);
    assert.equal(h.players.length, 1, 'a null player must not be reconstructed');
    assert.equal(h.c.audioOwner.snapshot().created, created);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');
  }
  h.hide(); assertAbsent();
  h.show(); await settle(); assertAbsent();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
  h.frame(2020); assert.deepEqual(h.trace, []);
  for (const time of [2030, 2080, 2130, 2180, 2230]) {
    const processed = h.c.menuTickCount;
    h.frame(time); assertAbsent();
    assert.equal(h.c.menuTickCount, processed + 1, 'the resumed Help frame passes its Null Process');
    assert.equal(h.trace.at(-1), 'render');
    await h.finish(); assertAbsent();
    assert.equal(h.trace.at(-1), 'checker');
  }
  assert.deepEqual(h.trace, Array.from({ length: 5 }, () => ['render', 'flush', 'checker']).flat());
});

test('S12-R2-04 stale or failed notebook paint cannot consume the deferred restart', async () => {
  const h = await fixture(); h.hide(); h.show(); await settle();
  assert.equal(h.trace.includes('play'), true);
  h.frame(2030);
  await h.finish('failed');
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
  h.frame(2080); await h.finish();
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
});

test('S12-R2-04 a newer hide/show waits for its own resumed frame', async () => {
  const h = await fixture(); h.hide(); h.show(); await settle();
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
  h.frame(2030); await h.finish();
  h.hide(); h.show(2040); await settle();
  assert.equal(h.trace.filter(op => op === 'play').length, 2);
  h.frame(2080); await h.finish();
  assert.equal(h.trace.filter(op => op === 'play').length, 2);
});

test('S12-R2-04 a released clip cancelled before paint does not revive on a late frame', async () => {
  for (const cancel of [h => h.c.audioOwner.stopBgm(), h => { h.c.request++; }]) {
    const h = await fixture('profile', 1, 0, true);
    h.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
    h.hide(); h.show();
    assert.equal(h.trace.includes('play'), false);
    h.frame(2030);
    cancel(h); await h.finish();
    assert.equal(h.trace.includes('play'), false);
  }
});

test('S12-R2-04 ordinary list ShowNotify and other packs keep immediate recovery', async () => {
  for (const [kind, pack] of [['list', 1], ['profile', 2], ['help', 2]]) {
    const h = await fixture(kind, pack); h.hide(); h.show(); await settle();
    assert.equal(h.trace.filter(op => op === 'play').length, 1);
  }
});

test('S12-R2-04 MainFrame_ShowNotify arms T+30 timer before common ResumeSound', async () => {
  // MainFrame_ShowNotify: 0x4e264 MyTimer_setTimer before 0x4e280 ResumeSound.
  // With Show at 2000 and playDelay 40, audio completes at 2040; native deadline remains 2030.
  const h = await fixture('profile', 1, 40);
  h.hide(); h.show(); await settle();
  assert.equal(h.trace.includes('play'), true);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030, 'audio completes 2040; native deadline 2030');
  h.frame(2040); await h.finish();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2090);
});

test('S16-03 delayed retained-player resume preserves pre-resume deadline', async () => {
  // Real MainFrame_ShowNotify: 0x4e264 MyTimer_setTimer before 0x4e280 ResumeSound.
  // With playDelay 40 and real busy-frame delivery, Show at 2000 pre-arms
  // deadline 2030 and returns without waiting; the resume settles at 2040.
  const h = await fixture('profile', 1, 40);
  h.c.pack1FrameDelivery = createBusyFrame();
  h.hide();
  h.show(2000);
  h.c.pack1FrameDelivery.retry();
  await settle();
  assert.equal(h.trace.includes('play'), true);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030,
    'Null Show must arm at 2000 before common ResumeSound, rather than at 2040 after it');
  assert.equal(h.c.pack1FrameDelivery.busy, false);
});

// GameOver_SetElementFunc 0x3e57c installs MainFrame_Null (0x4d974) as ShowNotify
// (6th MainFrame_ElementAt 0x4da70 argument via GOT slot 0x148 -> 0x767f8).
// MainFrame_ShowNotify 0x4e234: 0x4e260 calls Null Show, 0x4e264 MyTimer_setTimer
// arms T+30 before 0x4e280 ResumeSound. S21-01: a Null Show installs no
// SM_PlayBg, and Hide released the player (MainFrame_HideNotify 0x4e2e0 ->
// Stop 0x5c644 -> StopBgmSound 0x5c5e4), so ResumeSound returns -1
// (AudioBridge.resumeMusic 0x3be9c) and Show returns immediately instead of
// parking behind the B95 held resume's asynchronous settlement.
test('S16-R12-V02 GameOver Null Show arms pre-ResumeSound deadline 2030 and completes without waiting for it', async () => {
  const h = await fixture('gameover', 1, 40);
  h.c.pack1FrameDelivery = createBusyFrame();
  h.hide();
  h.show(2000);
  assert.equal(h.c.frameLoop.nativeTimer?.deadline, 2030,
    'GameOver Null Show must pre-reserve deadline 2030 before common ResumeSound');
  assert.equal(h.c.pack1FrameDelivery.busy, false,
    'a Null Show returns immediately; the held resume settles asynchronously');
  h.c.pack1FrameDelivery.retry();
  await settle();
  assert.equal(h.trace.includes('play'), true);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030,
    'GameOver Null Show must preserve pre-resume deadline 2030 after audio settlement');
  assert.equal(h.c.pack1FrameDelivery.busy, false);
});

// MiniGame_ShowNotify 0x53b08: mini0 and mini2 do not call SM_PlayBg (0x53b24/40).
// MainFrame_ShowNotify 0x4e264 arms T+30 before common ResumeSound 0x4e280.
// S21-01: with no SM_PlayBg in Show and the player released by Hide,
// ResumeSound returns -1 (AudioBridge.resumeMusic 0x3be9c), so Show returns
// immediately instead of parking behind the B95 held resume's settlement.
for (const mini of ['mini0', 'mini2']) {
  test(`S16-R12-V03 ${mini} arms pre-ResumeSound deadline 2030 and survives production resumeTimerAfterAppShow`, async () => {
    const h = await fixture(mini, 1, 40);
    h.c.pack1FrameDelivery = createBusyFrame();
    h.hide();
    h.show(2000);
    assert.equal(h.c.frameLoop.nativeTimer?.deadline, 2030,
      `${mini} must pre-reserve deadline 2030 before common ResumeSound`);
    assert.equal(h.c.pack1FrameDelivery.busy, false,
      'a Null-audio Show returns immediately; the held resume settles asynchronously');
    h.c.pack1FrameDelivery.retry();
    await settle();
    assert.equal(h.trace.includes('play'), true);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030,
      `${mini} deadline 2030 must survive production resumeTimerAfterAppShow`);
    assert.equal(h.c.pack1FrameDelivery.busy, false);
  });
}

test('S16-R12-V03 repeated lifecycle delivery replaces pre-resume reservation without helper overwrite', async () => {
  const h = await fixture('profile', 1, 40);
  h.c.pack1FrameDelivery = createBusyFrame();
  h.hide();
  h.show(2000);
  h.c.pack1FrameDelivery.retry();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);

  h.hide();
  h.show(3000);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 3030,
    'second Show at 3000 must replace reservation with 3030');
  h.c.pack1FrameDelivery.retry();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 3030,
    'second Show must preserve 3030 after audio settlement through resumeTimerAfterAppShow');
  assert.equal(h.c.pack1FrameDelivery.busy, false);
});

test('INT-13 notebook recovery keeps distinct wall-clock callback, completion and arm samples', async () => {
  // timerCB 0x5687c samples callback start;
  // MyTimer_setTimerAfterPaint 0x56780 samples completion, then
  // MC_knlSetTimer 0x62104 independently samples the absolute arm time.
  const h = await fixture(); h.hide(); h.show(); await settle();
  // Approved ROP1-B66 (S18-02): currentTime 0x690b8 is read through the single
  // pack-1 frame clock, so poll/playtime/callback/completion/arm are the five
  // monotonic samples. The poll and playtime reads precede timerCB.
  const samples = [2030, 2031, 2037, 2050, 2055];
  h.c.gameTouchClock = () => {
    assert.ok(samples.length, 'unexpected frame-clock sample');
    return samples.shift();
  };
  h.frame(2030); await h.finish();
  assert.deepEqual(samples, []);
  // Approved ROP1-B19 / ROP1-B68 / ROP1-B79: open notebook keeps its 50ms menu period (GMenuFrame_Initialize 0x3b260 -> 0x56760).
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2055 + (50 - (2050 - 2037)));
});

test('INT-13 the room BGM tail and notebook render hold recover the same retained clip once', async () => {
  const h = await fixture('profile', 1, 0, true);
  const service = h.c.serviceNativeMapBgm;
  h.c.serviceNativeMapBgm = (...args) => { h.trace.push('bgm-tail'); return service(...args); };
  h.hide(); h.show(); await settle();
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
  h.frame(2030); await h.finish();
  assert.ok(h.trace.indexOf('bgm-tail') > h.trace.indexOf('flush'));
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
  h.frame(2080); await h.finish();
  assert.equal(h.trace.filter(op => op === 'bgm-tail').length, 2);
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
});

test('INT-13 a busy notebook frame delivers Hide/Show only after its tail and defers the new restart', async () => {
  // nativeLoop 0x65354..0x65374 serializes the complete timerCB
  // Process/Render/flush/CheckPlayBGM transaction (0x56894..0x568d0).
  // S21-02: GameFrame_HideNotify 0x3d768 silences audio at the Hide request
  // (SM_StopSound 0x3d76c first), so 'pause' lands before the flush. The
  // flush itself stays at delivery, and delivered HideNotify never pauses twice.
  const h = await fixture();
  h.c.pack1FrameDelivery = createBusyFrame();
  h.frame(1050);
  assert.equal(h.c.pack1FrameDelivery.busy, true);
  h.hide(); h.show(1070);
  assert.deepEqual(h.trace, ['render', 'pause']);
  await h.finish();
  assert.deepEqual(h.trace, ['render', 'pause', 'flush']);
  assert.equal(h.c.pack1FrameDelivery.busy, false);
  assert.equal(h.c.appHidden, true);
  assert.equal(h.c.pack1FrameDelivery.guestPaused, true);
  h.frame(1080);
  await settle();
  assert.equal(h.c.appHidden, false);
  assert.equal(h.c.pack1FrameDelivery.guestPaused, false);
  assert.deepEqual(h.trace, ['render', 'pause', 'flush', 'play']);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1110);
  h.frame(1110); await h.finish();
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
});

async function transferFixture() {
  const readAsset = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
  const session = new GameSession({ mapsJson: readAsset('maps'), spritesJson: readAsset('sprites'), clearCount: 0 });
  function driveIdle() {
    for (let n = 0; n < 30000; n++) {
      const snap = session.snapshot();
      assert.equal(snap.error, null);
      if (isRoomIdle(snap)) return;
      if (snap.wait === 'dialogue') session.advanceDialogue();
      else if (snap.wait === 'popup') session.dismissPopup();
      else { session.didRender(); session.tick(); }
    }
    assert.fail('first-cycle room did not become idle');
  }
  session.startNewGame(); driveIdle();
  session.inspect(2); driveIdle();
  session.inspect(13); driveIdle();
  assert.equal(session.mapId, 0);
  assert.deepEqual(session.snapshot().inventory, [13]);
  session.drainEffects();
  const catalogs = loadCatalogs(readAsset('catalogs'));
  const h = await fixture('transfer', 1, 0, true), { c } = h, noop = () => {};
  Object.assign(c, {
    session, catalogs, lastSnap: session.snapshot(), transferDraft: null, GameHaltError,
    isRoomIdle, openTransferSlot, transferItemTo, inspectItem, getProfileName, resolveMenuAction,
    pack1InputLive: () => !c.appHidden, nativeTitleReturnOwnsInput: () => false,
    hasTypedTerminalPending: () => false, MENU_ACTION_ALLOW: new Set(['transfer']),
    pendingActions: [], armedCombineSlot: null, armedUseSlot: null, useCursorArmed: false,
    lastPanelSig: null, syncChrome: noop, requestMenuPaint: noop,
    menuUiText: (_id, fallback) => fallback,
    notify: message => assert.doesNotMatch(message, /실패:/),
    timerRun: { running: false, remainingMs: 0, minutes: 0 },
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    pendingNativeTitleReturn: null, pendingRoomTimerResume: null, pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null, pendingQuickSaveIsCurrent: () => false,
    retainedNativePlaytimeAnchor: 0, menuRepaintWanted: null,
    menuAcquireQueue: [], menuAcquireGen: 0, retireAcquireMount: noop,
    secondaryMount: null, secondaryMountSig: null, ensureSecondaryLayer: () => null,
    renderer: { invalidate: noop }, focusCanvas: noop, tickTimer: noop,
    consumeNativeChoicePoint: noop, processEffects: noop, dialogueKeyOf: () => null,
    lastDialogueKey: null, portraits: { reset: noop }, syncPlacedBank: noop,
    lastMapId: session.mapId, trackKeyFor: () => 'bgm:2',
  });
  c.nativeMenu = createNativeMenu({ isPack1: () => true, getSnapshot: () => session.snapshot(),
    transferDraft: () => c.transferDraft,
    getTransferRecipients: () => unlockedCharacters(session.snapshot(), catalogs) });
  c.nativeMenu.open(0); c.handleMenuEffect(c.nativeMenu.confirm());
  c.nativeMenu.touchSlot(0); c.nativeMenu.touchPopup(3); c.handleMenuEffect(c.nativeMenu.confirm());
  assert.equal(c.charSelOwnsPoint(), true);
  h.trace.length = 0;
  return h;
}

test('S12-R2-04 Show -> recipient OK -> first GameFrame Process restarts before room Render', async () => {
  // CharSelMenu_KeyPressed 0x2fbd8..0x2fc04 -> ItemPopupList_setUseItemMode
  // 0x4b76c installs GameFrame. GameFrame_Process 0x3dd94 checks BGM and
  // 0x3ddb0 plays on firstDraw, BEFORE timerCB Render/flush 0x56898/0x568c4.
  const h = await transferFixture(), { c, trace } = h;
  h.hide(); h.show(); await settle();
  assert.equal(trace.includes('play'), true, 'MainFrame_ShowNotify resumes retained clip in Show');
  const paintSeq = c.menuPaintIdentity.seq;
  c.serviceNativeMapBgm(1, false);
  c.handleMenuEffect(c.nativeMenu.confirm());
  assert.equal(c.nativeMenu.isOpen(), false);
  assert.deepEqual(c.session.snapshot().useData, [13, 0, 1]);
  assert.equal(c.frameLoop.nativeTimer.deadline, 2030, 'return keeps the reserved callback');
  h.frame(2020);
  h.frame(2030);
  assert.equal(trace.filter(op => op === 'play').length, 1);
  assert.equal(c.audioOwner.snapshot().nativeRenderIntent, undefined);
  assert.ok(!c.frameLoop.nativeBgmResume);
  await h.finish();
  for (let n = 1; n < 5; n++) { h.frame(2030 + n * 55); await h.finish(); }
  assert.equal(c.menuPaintIdentity.seq, paintSeq, 'room paints never advance the notebook receipt');
  assert.equal(trace.filter(op => op === 'play').length, 1, 'later frames coalesce the recovered clip');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-r36-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-r36-text", async () => {
/** Approved ROP1-B388..B391 (S12 round 36): keyword/ending/dialogue spacing corrections.
 *
 * Native rule: KeywordData_getDsc 0x4a840 delegates to CSV_getText 0x4a7a4
 * (mov r1,r0 / mov r2,#3 / mov r0,#6 / mov r3,#1 / b 0x4a7a4) and
 * KeywrodDscMenu_drawText 0x4be0c draws the shipped i/RDI6_touch row
 * verbatim at x=29 width=177. The port serves standard-spacing
 * replacements in getKeywordDsc for Pack 1 (Approved markers in
 * src/resources/catalogs.js), keeping the drawn pages/lines.
 */

const assets = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
const rawCatalogs = assets('catalogs');
const catalogs = loadCatalogs(rawCatalogs);
const rawDsc = (id) => rawCatalogs.groups['6'].rows[id].dsc;
const bitmapFont = createBitmapFont(assets('font'));
const manifest = assets('manifest');
const rpt1Widths = manifest.records.find((r) => r.name === 'c/RPT1').imageIds.slice(0, 9)
  .map((id) => manifest.images.find((im) => im.id === id).width);

function detailText(id) {
  const detail = createKeywordDetail({ id, keywordState: 2, catalogs, revision: 1 });
  assert.equal(detail.missing, false);
  return detail.text;
}

// Whole-row expected text for each round-36 corrected keyword: the shipped
// row with only that row's approved replacements applied.
const WHOLE_EXPECTED = new Map([
  [8, (raw) => raw.replaceAll('진행중인', '진행 중인').replaceAll('단 한번이라도', '단 한 번이라도')],
  [17, (raw) => raw.replaceAll('여러가지', '여러 가지').replaceAll('듯 하다', '듯하다').replaceAll('질나쁜', '질 나쁜').replaceAll('서류뭉치에', '서류 뭉치에')],
  [31, (raw) => raw.replaceAll('다음날', '다음 날')],
  [34, (raw) => raw.replaceAll('취침전', '취침 전')],
  [45, (raw) => raw.replaceAll('[2층 샤워장]', '[2층 샤워실]').replaceAll('2층 샤워장을', '2층 샤워실을').replaceAll('빠져 나갈', '빠져나갈')],
  [51, (raw) => raw.replaceAll('어긋난데다', '어긋난 데다')],
  [56, (raw) => raw.replaceAll('단독행동을', '단독 행동을')],
  [64, (raw) => raw.replaceAll('알콜중독', '알코올중독').replaceAll('그만 두었을', '그만두었을').replaceAll('오래 전에', '오래전에')],
  [65, (raw) => raw.replaceAll('웬지', '왠지').replaceAll('화이트 보드', '화이트보드')],
  [74, (raw) => raw.replaceAll('듯 하다', '듯하다').replaceAll('복도쪽으로', '복도 쪽으로')],
  [75, (raw) => raw.replaceAll('어둠속', '어둠 속').replaceAll('] 라고', ']라고').replaceAll('듯 한데', '듯한데')],
]);

function wholeExpected(id) {
  const fn = WHOLE_EXPECTED.get(id);
  assert.ok(fn, `kw${id} has a whole-row expectation`);
  return fn(rawDsc(id));
}

test('ROP1-B388 (S12-02): bound-noun/quotation spacing is corrected', () => {
  for (const id of [8, 34, 51, 74, 75]) {
    assert.equal(detailText(id), wholeExpected(id), `kw${id} whole row`);
    assert.equal(getKeywordDsc(catalogs, id), wholeExpected(id), `kw${id} getter whole row`);
  }
  // Layout rule: '다섯 번째' is excluded (width-177 wrap would add a line
  // starting with '.'; 7 lines -> 8), so the shipped form stays; the
  // whole-row pin above already locks that in.
  assert.ok(detailText(34).includes('다섯번째 침상'), 'kw34 keeps 다섯번째');
  assert.ok(!detailText(34).includes('다섯 번째'), 'kw34 no 다섯 번째');
  for (const [id, slip] of [[8, '단 한번이라도'], [34, '취침전'], [51, '어긋난데다'], [74, '복도쪽으로'], [75, '] 라고']]) {
    assert.ok(!detailText(id).includes(slip), `keyword ${id} still serves ${slip}`);
  }
});

test('ROP1-B389 (S12-03): split single-word forms are joined', () => {
  for (const id of [45, 64, 65]) {
    assert.equal(detailText(id), wholeExpected(id), `kw${id} whole row`);
  }
  // Layout rule: K12 '힘센' is excluded (width-177 wrap would leave '.' alone
  // on the last line), so the shipped form stays and the whole row is verbatim.
  assert.equal(detailText(12), rawDsc(12), 'kw12 stays verbatim');
  for (const [id, slip] of [[45, '빠져 나갈'], [64, '그만 두었을'], [65, '화이트 보드']]) {
    assert.ok(!detailText(id).includes(slip), `keyword ${id} still serves ${slip}`);
  }
});

test('ROP1-B390 (S12-04): joined separate words are spaced', () => {
  for (const id of [17, 31, 56]) {
    assert.equal(detailText(id), wholeExpected(id), `kw${id} whole row`);
  }
  // Layout rule: E6 is excluded (width-177 wrap would grow 3 lines -> 4),
  // so the shipped form stays.
  assert.equal(getEndingDsc(catalogs, 6), rawCatalogs.groups['1'].rows[6].dsc, 'e6 stays verbatim');
});

test('ROP1-B391 (S12-V01): map 26 text 80 and keyword 64 serve 오래전에', () => {
  const src = '}화분 안의 작은 나무는 오래 전에 말라 죽은 듯 했다.&';
  const served = servedDialogueText(src, { packId: 1, mapId: 26, textId: 80 });
  assert.equal(served, '}화분 안의 작은 나무는 오래전에 말라 죽은 듯했다.&');
  assert.equal(detailText(64), wholeExpected(64), 'kw64 whole row');
});

test('layout rule: every corrected page keeps its line count and avoids punctuation-leading lines', () => {
  // Live geometry: DETAIL_BODY.w (177) from keywordDetailPlan, laid out
  // with the pack-1 secondary painter's 32-line cap and real icon widths
  // (secondaryCanvasAdapter: maxLines 32, iconDrawWidths from c/RPT1).
  const kwDetail = createKeywordDetail({ id: 8, keywordState: 2, catalogs, revision: 1 });
  const kwPlan = keywordDetailPlan(kwDetail);
  const textOp = kwPlan.ops.find((op) => op.op === 'text');
  assert.equal(textOp.width, DETAIL_BODY.w, 'keyword detail width is DETAIL_BODY.w');
  const width = textOp.width;
  for (const id of [8, 17, 31, 34, 45, 51, 56, 64, 65, 74, 75]) {
    const raw = rawDsc(id);
    const served = wholeExpected(id);
    const before = layoutText(raw, { font: bitmapFont, width, maxLines: 32, iconDrawWidths: rpt1Widths }).pages;
    const after = layoutText(served, { font: bitmapFont, width, maxLines: 32, iconDrawWidths: rpt1Widths }).pages;
    assert.equal(before.length, 1, `keyword ${id} raw fits one page at 32-line cap`);
    assert.equal(after.length, 1, `keyword ${id} served fits one page at 32-line cap`);
    assert.equal(after.length, before.length, `keyword ${id} page count changed`);
    assert.equal(
      after.map((p) => p.lines.length).join(','),
      before.map((p) => p.lines.length).join(','),
      `keyword ${id} line count changed`,
    );
    for (const page of after) {
      for (const line of page.lines) {
        if (line.items.length > 0) {
          assert.ok(!['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char), `keyword ${id} has punctuation-leading line`);
        }
      }
    }
  }
  const src = '}화분 안의 작은 나무는 오래 전에 말라 죽은 듯 했다.&';
  const before = layoutText(src, { font: bitmapFont, width: 218, maxLines: 99, iconAdvance: rpt1Widths }).pages;
  const after = layoutText('}화분 안의 작은 나무는 오래전에 말라 죽은 듯했다.&', { font: bitmapFont, width: 218, maxLines: 99, iconAdvance: rpt1Widths }).pages;
  assert.equal(after.length, before.length);
  assert.equal(after.map((p) => p.lines.length).join(','), before.map((p) => p.lines.length).join(','));
  // Counterfactuals behind the layout exclusions: each would add a line
  // or leave a lone period, so it stays as shipped.
  {
    const served34 = wholeExpected(34);
    const candidate = served34.replace('다섯번째', '다섯 번째');
    const lines = (t) => layoutText(t, { font: bitmapFont, width, maxLines: 32, iconDrawWidths: rpt1Widths }).pages.flatMap((p) => p.lines).map((l) => l.items.map((it) => it.char ?? `<${it.iconIndex}>`).join(''));
    const baseLines = lines(served34);
    const candLines = lines(candidate);
    assert.equal(candLines.length, baseLines.length + 1, 'K34 다섯 번째 adds a line');
    assert.equal(candLines.at(-1), '.', 'K34 다섯 번째 leaves a lone period');
  }
  {
    const served12 = detailText(12);
    const candidate = served12.replace('힘 센', '힘센');
    const lines = (t) => layoutText(t, { font: bitmapFont, width, maxLines: 32, iconDrawWidths: rpt1Widths }).pages.flatMap((p) => p.lines).map((l) => l.items.map((it) => it.char ?? `<${it.iconIndex}>`).join(''));
    const candLines = lines(candidate);
    assert.equal(candLines.at(-1), '.', 'K12 힘센 leaves a lone period');
  }
  {
    // E6 is drawn by the title ending-detail plan (endingDetailPlan:
    // width 177, maxLines 32, no icon widths — paintWrappedText).
    const e6 = getEndingDsc(catalogs, 6);
    const e6Width = ENDING_DETAIL.body.width;
    assert.equal(e6Width, 177, 'ending-detail body width is 177');
    const lines = (t) => layoutText(t, { font: bitmapFont, width: e6Width, maxLines: 32 }).pages.flatMap((p) => p.lines).map((l) => l.items.map((it) => it.char ?? `<${it.iconIndex}>`).join(''));
    const pagesOf = (t) => layoutText(t, { font: bitmapFont, width: e6Width, maxLines: 32 }).pages;
    assert.equal(pagesOf(e6).length, 1, 'e6 fits one page at title 32-line cap');
    const base = lines(e6).length;
    assert.equal(base, 3, 'e6 stays at 3 lines');
    for (const cand of [e6.replace('이세상에', '이 세상에'), e6.replace('하나있지', '하나 있지')]) {
      assert.equal(pagesOf(cand).length, 1, 'e6 candidate still one page');
      assert.equal(lines(cand).length, 4, 'e6 candidate grows to 4 lines');
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-r7-approved-header.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-r7-approved-header", async () => {
// S12-R7-03 review pin: the connector test's header used to claim an
// ORIGINAL-BUG faithful bit-27 reproduction. The approved remap (ROP1-B40)
// is already what GameSession opcode 57 does, and the connector test body
// already expects bit 25. This file fails while that header still says
// the opposite.

const source = fs.readFileSync(
  new URL("./unit/rop1/rop1-s12-r7-unmapped-minimap-connector.test.js", __TESTS_URL),
  'utf8',
);
const header = source.split(/\r?\n/).slice(0, 8).join('\n');

test('ROP1-B40 (S12-R7-03) connector test header describes the approved bit 25 remap', () => {
  assert.match(header, /Approved ROP1-B40 \(S12-R7-03\)/);
  assert.match(header, /connector bit 25/);
  assert.doesNotMatch(header, /ORIGINAL-BUG/);
  assert.doesNotMatch(header, /no parity change/);
  assert.doesNotMatch(header, /faithful reproduction/);
  assert.doesNotMatch(header, /writes bit27 exactly/);
  assert.doesNotMatch(header, /draw list is unchanged/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-retiring-notebook.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-retiring-notebook", async () => {
// The genuine modular Pack-1 stack supplies secondaryRenderPoint/
// buildSecondaryPlan/commitMenuComposition; this fixture only installs its
// trace seams (present-time base/body capture, tab-commit trace) on it.
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const bitmapFont = createBitmapFont(JSON.parse(readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8')));
const noop = () => {};

function fixture(kind) {
  const owner = model.createMenuOwner('notebook-retiring');
  const keywordStates = Array(80).fill(0);
  for (const id of [0, 1, 4]) keywordStates[id] = 2;
  const context = { keywordStates, catalogs, packId: 1 };
  const rows = model.buildCharacterRows(Array.from({ length: 25 }, (_, id) => id < 7 ? 1 : 0), catalogs);
  const leaf = kind === 'char' ? model.createCharacterList({ rows, selectedIndex: 6, owner })
    : model.createKeywordMenu({ ...context, category: 1, focus: 'grid', selectedIndex: 1, owner });
  const tab = kind === 'char' ? 1 : 2;
  const touchedTab = kind === 'char' ? 2 : 1;
  const target = { kind, phase: 'ingame', owner, leaf, detail: null,
    renderPoint: { x: 20, y: 100 + 22 * touchedTab } };
  const menu = createNativeMenu(); menu.open(tab);
  const live = menu.snapshot(), trace = [];
  const origTouchTab = menu.touchTab.bind(menu);
  menu.touchTab = (t) => { trace.push({ committedTab: t }); return origTouchTab(t); };
  const game = createGameState();
  keywordStates.forEach((state, id) => { if (state) setSwitchKeyword(game, id, state); });
  const session = { gamePack: { id: 1 }, game,
    snapshot: () => ({ switches: { keywords: game.keywordBytes, char: game.charBytes,
      events: game.eventBytes, under: game.underBytes, quest: game.questBytes,
      minimap: game.minimapBytes } }) };
  const ctx = {
    canvas: { width: 240, height: 400 },
    save: noop, restore: noop, drawImage: noop, fillRect: noop, strokeRect: noop,
    clearRect: noop, beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop, fill: noop,
    fillText: noop, measureText: () => ({ width: 10 }), setTransform: noop, translate: noop,
    scale: noop, rotate: noop, rect: noop, clip: noop, closePath: noop,
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: noop, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '',
  };
  const artStub = { width: 10, height: 10 };
  const group = n => Array(n).fill(artStub);
  const groups = { 'p/RMGC': group(32), 'p/RMGM': group(32), 'p/RMKW': group(32),
    'p/RMPF': group(32), 'c/RPT1': group(32), rpt1: group(32) };
  const assets = { noteImages: [artStub], noteParts: group(81), rmni: group(32),
    rmnt: group(32), rmgm: group(32), rmi: group(256), rmgc: group(32), rpt1: group(32) };
  let prepared;
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, nativeMenu: menu, secondary: target,
    request: 1, session, lastSnap: session.snapshot(), catalogs, pendingNativeQuitSave: null,
    menuAcquireGen: 0, menuAcquireQueue: [], lastPanelSig: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    nativeTitleReturnOwnsInput: () => false,
    syncChrome: noop, notify(message) { throw new Error(message); },
    renderer: { ctx, font: bitmapFont,
      present() {
        trace.push({ base: prepared?.ops });
        trace.push({ presented: true, selectedIndex: target.leaf.selectedIndex, tab: menu.snapshot().tab });
        trace.push({ body: c.buildSecondaryPlan(c.secondaryRenderPoint()) });
      },
      drawAnchored: noop, drawSpriteParts: noop, drawRunText: noop, invalidate: noop,
      loadImage: async () => artStub },
  });
  // The boot lane publishes its own gate/native menu; restore the fixture
  // gate (token 1 current) and mirror the fixture menu into the
  // hostHandle slots (runtime -> ports -> api) the lanes resolve through.
  c.gate = { isCurrent: t => t === 1, issue: () => 1 };
  if (c.runtime) c.runtime.nativeMenu = menu;
  if (c.ports) c.ports.nativeMenu = menu;
  if (c.api) c.api.nativeMenu = menu;
  prepared = { ...live, acquireGen: 0, acquireHead: null, acquire: null,
    secondary: target, notice: null, assets, texts: {},
    ops: describeNativeMenuDraw(live, {}, catalogs, { activeSecondary: { kind } }),
    secondaryPre: { status: 'ready', live: owner, groups } };
  return { c, target, trace, prepared, rows };
}

test('ROP1-B38 (S12-R2-02) Keyword retiring frame preserves its state and old heading before handing off', () => {
  // Native KeywordMenu_Render 0x4ce88..0x4ceb8 handled touch before drawBack/body.
  // Approved ROP1-B38 preserves the current leaf state and heading on the retiring frame.
  const h = fixture('keyword');
  const projected = h.c.secondaryRenderPoint().result.state;
  assert.deepEqual([projected.category, projected.focus, projected.selectedIndex], [1, 'grid', 1]);
  assert.equal(h.c.commitMenuComposition(h.prepared, 1, true), 'painted');
  assert.equal(h.trace[0].base.draws.find(op => op.op === 'tab-title').child, 2);
  const body = h.trace.find(t => t.body).body;
  assert.equal(body.renderState.count, 3);
  assert.equal(body.renderState.focus, 'grid');
  assert.equal(h.trace.find(t => t.presented).selectedIndex, 1);
  assert.deepEqual(h.trace.at(-1), { committedTab: 1 });
});

test('ROP1-B38 (S12-R2-02) Character retiring frame preserves selection and page before handing off', () => {
  // Native CharMenu_drawBg handled touch at 0x2f918..0x2f924 before its page query at 0x2f774..0x2f7a4.
  // Approved ROP1-B38 preserves selection 6 and page 1 until new tab mounts.
  const h = fixture('char');
  assert.equal(h.target.leaf.page, 1);
  const projected = h.c.secondaryRenderPoint().result.state;
  assert.deepEqual([projected.selectedIndex, projected.page], [6, 1]);
  assert.equal(h.c.commitMenuComposition(h.prepared, 1, true), 'painted');
  assert.equal(h.trace[0].base.draws.find(op => op.op === 'tab-title').child, 1);
  const body = h.trace.find(t => t.body).body;
  assert.deepEqual([body.selectedIndex, body.page], [6, 1]);
  assert.deepEqual(body.ops.filter(op => op.op === 'text' && op.x === 68).map(op => op.text),
    h.rows.slice(5, 10).map(row => row.name));
  assert.equal(h.trace.find(t => t.presented).selectedIndex, 6);
  assert.deepEqual(h.trace.at(-1), { committedTab: 2 });
});

test('S12-R2-02 same notebook icon preserves the retiring leaf state', () => {
  for (const kind of ['char', 'keyword']) {
    const h = fixture(kind);
    h.target.renderPoint = { x: 20, y: 100 + 22 * h.prepared.tab };
    assert.equal(h.c.secondaryRenderPoint().result.state, h.target.leaf);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s12-v01-out-of-range-ok.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-v01-out-of-range-ok", async () => {
const root = resolve(__TESTS_DIR, '..');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const bitmapFont = createBitmapFont(JSON.parse(readFileSync(resolve(root, 'public/assets/font.json'), 'utf8')));
// The genuine modular Pack-1 stack supplies secondaryTouchAt/secondaryKey/
// openKeywordDetail/commitMenuComposition/openSecondary; this fixture only
// installs its session/menu/renderer seams on that real context.
const noop = () => {};

function openingKeywordStates() {
  const states = Array(80).fill(0);
  for (const id of [0, 1, 4, 2, 3, 79]) states[id] = 2;
  return states;
}

function makeHost(packId = 1, keywordStates = openingKeywordStates()) {
  const game = createGameState();
  keywordStates.forEach((state, id) => { if (state) setSwitchKeyword(game, id, state); });
  // Live view over the game keyword bank: lane mark-read writes go through
  // session.game, and the assertions read h.states[id] back.
  const states = [...keywordStates];
  for (let id = 0; id < 80; id += 1) {
    Object.defineProperty(states, id, {
      configurable: true, enumerable: true,
      get: () => getSwitchKeyword(game, id),
      set: (value) => setSwitchKeyword(game, id, value),
    });
  }
  const session = { gamePack: { id: packId }, game,
    snapshot: () => ({ switches: { keywords: game.keywordBytes, char: game.charBytes,
      events: game.eventBytes, under: game.underBytes, quest: game.questBytes,
      minimap: game.minimapBytes } }) };
  const menu = createNativeMenu();
  menu.open(2);
  const ctx = {
    canvas: { width: 240, height: 400 },
    save: noop, restore: noop, drawImage: noop, fillRect: noop, strokeRect: noop,
    clearRect: noop, beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop, fill: noop,
    fillText: noop, measureText: () => ({ width: 10 }), setTransform: noop, translate: noop,
    scale: noop, rotate: noop, rect: noop, clip: noop, closePath: noop,
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: noop, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '',
  };
  const artStub = { width: 10, height: 10 };
  const group = n => Array(n).fill(artStub);
  const c = createRop1HostContext({
    secondary: null, nativeMenu: menu, session, catalogs,
    request: 1, GAME_PACK: { id: packId }, halt: false, lastSnap: session.snapshot(),
    lastPanelSig: null, menuRepaintWanted: null, menuAcquireQueue: [], menuAcquireGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, nativeMenuLayer: null,
    pendingCharSelPoint: null, pendingOverviewMenuPoint: null, pendingItemMenuPoint: null,
    screen: 'game',
    nativeTitleReturnOwnsInput: () => false,
    syncChrome: noop, requestMenuPaint: noop,
    notify: message => { throw new Error(message); },
    renderer: { ctx, font: bitmapFont, present: noop, drawAnchored: noop,
      drawSpriteParts: noop, drawRunText: noop, invalidate: noop,
      loadImage: async () => artStub },
  });
  // The boot lane publishes its own gate/native menu; restore the fixture
  // gate (token 1 is current) and mirror the fixture menu into the
  // hostHandle slots (runtime -> ports -> api) the lanes resolve through.
  c.gate = { isCurrent: token => token === 1, issue: () => 1 };
  if (c.runtime) c.runtime.nativeMenu = menu;
  if (c.ports) c.ports.nativeMenu = menu;
  if (c.api) c.api.nativeMenu = menu;
  const plan = () => {
    const live = menu.snapshot();
    const groups = { 'p/RMGC': group(32), 'p/RMGM': group(32), 'p/RMKW': group(32),
      'p/RMPF': group(32), 'c/RPT1': group(32), rpt1: group(32) };
    return {
      epoch: live.epoch, rev: live.rev, tab: live.tab, acquireGen: 0,
      acquireHead: null, acquire: null, secondary: c.secondary, notice: null,
      ops: describeNativeMenuDraw(live, session.snapshot(), catalogs,
        { activeSecondary: c.secondary ? { kind: c.secondary.kind } : undefined }),
      assets: { noteImages: [artStub], noteParts: group(81), rmni: group(32),
        rmnt: group(32), rmgm: group(32), rmi: group(256), rmgc: group(32), rpt1: group(32) },
      texts: {},
      secondaryPre: { status: 'ready', live: c.secondary?.owner, groups },
    };
  };
  return { c, menu, plan, packed: game.keywordBytes, states };
}

test('ROP1-B98 (S12-V01) shipped opening empty-category sequence ignores Left+OK and keeps keyword 0 unread', () => {
  // Native KeywordMenu_KeyPressed 0x4c8ec (0x4c9a0..0x4c9dc) + KeywordDscMenu_OnMsgOpen 0x4bd44
  // (0x4bdb0..0x4bde8) + shiftCurSel 0x51570 read unsigned _enAbledKeywordIdx[sel & 0xff] (0x8bd24)
  // with no count/bounds check, so sel=-1 read 0x8be23 (=0) and opened/marked keyword 0.
  // Approved ROP1-B39 + ROP1-B98 keep selection in range and ignore OK on empty/out-of-range slots.
  const h = makeHost(1, openingKeywordStates());
  assert.equal(h.c.openSecondary('keyword'), true);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');

  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.c.secondary.leaf.category, 1);
  assert.deepEqual([...h.c.secondary.leaf.enabledIds], [4, 1, 0]);

  // Approved ROP1-B125: Left rebuilds category 0 (empty) at once, so Down stays in category focus (ROP1-B39).
  h.c.secondaryKey('left');
  h.c.secondaryKey('down');
  assert.equal(h.c.secondary.leaf.focus, 'category');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.c.secondary.leaf.category, 0);
  assert.equal(h.c.secondary.leaf.count, 0);
  assert.equal(h.c.secondary.leaf.focus, 'category');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);
  // Empty-category grid focus is no longer reachable by keys; force it to keep the ROP1-B98 OK guard covered.
  h.c.secondary.leaf = { ...h.c.secondary.leaf, focus: 'grid' };

  h.c.secondaryKey('left');
  h.c.secondaryKey('confirm');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);
  assert.equal(h.c.secondary.detail, null);
  assert.equal(h.states[0], 2, 'keyword 0 keeps unread state 2');
});

test('ROP1-B98 (S12-V01) host openKeywordDetail rejects out-of-range signed/unsigned listIndex and slot mismatches', () => {
  // Cite: KeywordMenu_KeyPressed 0x4c8ec (0x4c9c0..0x4c9cc), KeywordDscMenu_OnMsgOpen 0x4bd44
  // (0x4bdb0..0x4bde8), _enAbledKeywordIdx 0x8bd24.
  const h = makeHost(1, openingKeywordStates());
  assert.equal(h.c.openSecondary('keyword'), true);
  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  h.c.secondaryKey('down');
  assert.deepEqual([...h.c.secondary.leaf.enabledIds], [4, 1, 0]);

  for (const outOfRange of [-1, -2, -128, 3, 81, 127, 255]) {
    h.c.runSecondaryEffect({ type: 'open-keyword-detail', id: 0, listIndex: outOfRange, markRead: true });
    assert.equal(h.c.secondary.detail, null, `openKeywordDetail rejects listIndex=${outOfRange}`);
    assert.equal(h.states[0], 2, `keyword 0 stays state 2 after rejected listIndex=${outOfRange}`);
  }

  // Slot/id mismatch (id 0 claimed for listIndex 0 where enabledIds[0] is 4) is rejected.
  h.c.runSecondaryEffect({ type: 'open-keyword-detail', id: 0, listIndex: 0, markRead: true });
  assert.equal(h.c.secondary.detail, null);
  assert.equal(h.states[0], 2);

  // Valid in-range slot (listIndex 2 -> enabledIds[2] === 0) opens and marks read (2 -> 3).
  h.c.runSecondaryEffect({ type: 'open-keyword-detail', id: 0, listIndex: 2, markRead: true });
  assert.ok(h.c.secondary.detail);
  assert.equal(h.c.secondary.detail.id, 0);
  assert.equal(h.c.secondary.detail.listIndex, 2);
  assert.equal(h.states[0], 3);
});

test('ROP1-B98 (S12-V01) host OK and render ignore out-of-range signed/unsigned selections without OOB slot read', () => {
  // Cite: KeywordMenu_KeyPressed 0x4c8ec (0x4c9c0..0x4c9cc), KeywordMenu_drawBg 0x4caac (0x4ccb4..0x4cccc).
  const h = makeHost(1, openingKeywordStates());
  assert.equal(h.c.openSecondary('keyword'), true);
  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  h.c.secondaryKey('down');
  assert.equal(h.c.secondary.leaf.focus, 'grid');
  assert.deepEqual([...h.c.secondary.leaf.enabledIds], [4, 1, 0]);

  for (const outOfRange of [-1, -2, -128, 3, 81, 127, 255]) {
    advanceOwner(h.c.secondary.owner);
    h.c.secondary.leaf = restampState(
      Object.freeze({ ...h.c.secondary.leaf, selectedIndex: outOfRange }),
      h.c.secondary.owner,
    );
    h.c.secondaryKey('confirm');
    assert.equal(h.c.secondary.detail, null, `OK ignored for selectedIndex=${outOfRange}`);
    assert.equal(h.states[0], 2, `keyword 0 unread preserved for selectedIndex=${outOfRange}`);

    assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted',
      `render succeeds without OOB slot read for selectedIndex=${outOfRange}`);
    const plan = keywordMenuPlan(h.c.secondary.leaf, {
      keywordStates: h.states, catalogs, packId: 1,
    });
    const footer = plan.ops.find(op => op.op === 'text');
    assert.equal(footer.text, catalogs.rtgm.entries[25].text,
      `out-of-range selection ${outOfRange} renders RTGM25 instead of a stale slot subject`);
  }

  // Valid in-range slot (selectedIndex 2 -> enabledIds[2] === 0) still opens and marks read (2 -> 3).
  advanceOwner(h.c.secondary.owner);
  h.c.secondary.leaf = restampState(
    Object.freeze({ ...h.c.secondary.leaf, selectedIndex: 2 }),
    h.c.secondary.owner,
  );
  h.c.secondaryKey('confirm');
  assert.ok(h.c.secondary.detail);
  assert.equal(h.c.secondary.detail.id, 0);
  assert.equal(h.c.secondary.detail.listIndex, 2);
  assert.equal(h.states[0], 3);
});

test('ROP1-B98 (S12-V01) Pack 1 touch confirm reads enabledIds rather than stale enabledSlots; Pack 2 unchanged', () => {
  // Cite: KeywordMenu_checkTouchPoint 0x4c0f4 / KeywordDscMenu_OnMsgOpen 0x4bd44.
  const states = Array(80).fill(0);
  states[1] = 2;
  states[4] = 2;
  const h = makeHost(1, states);
  assert.equal(h.c.openSecondary('keyword'), true);
  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  h.c.secondaryKey('down');
  assert.deepEqual([...h.c.secondary.leaf.enabledIds], [4, 1]);

  // Inject stale backing slots (id 0 at slot 0) while enabledIds has [4, 1].
  advanceOwner(h.c.secondary.owner);
  h.c.secondary.leaf = restampState(Object.freeze({
    ...h.c.secondary.leaf,
    enabledSlots: Object.freeze(Array(81).fill(0)),
    selectedIndex: 0,
  }), h.c.secondary.owner);

  const cell0 = keywordCellZone(0);
  h.c.secondaryTouchAt(cell0.x + 1, cell0.y + 1);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.ok(h.c.secondary.detail, 'touch confirm opens the valid enabledIds[0] detail');
  assert.equal(h.c.secondary.detail.id, 4);
  assert.equal(h.states[4], 3);
  assert.equal(h.states[0], 0);

  // Pack 2 behaviour remains identical.
  const h2 = makeHost(2, openingKeywordStates());
  assert.equal(h2.c.openSecondary('keyword'), true);
  h2.c.secondaryKey('right');
  h2.c.secondaryKey('down');
  assert.deepEqual([...h2.c.secondary.leaf.enabledIds], [4, 1, 0]);
  h2.c.secondaryKey('confirm');
  assert.equal(h2.c.secondary.detail?.id, 4);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-abandoned-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-abandoned-hold", async () => {
/**
 * MiniGame_KeyReleased 0x53f20 stamps the selected dryer cell on an OK
 * release (GameFrame_IsOkKey 0x3c47c, store 0x53f94, delay 0x53fac/0x53fc4)
 * even after an earlier non-OK release cleared the latch at 0x53f5c.
 * Approved ROP1-B42 (S13-R5-03): a release with no hold does not stamp;
 * a hold abandoned by cancelPress still cools when OK itself is released.
 */

const enter = { key: 'Enter', code: 'Enter' };
const right = { key: 'ArrowRight', code: 'ArrowRight' };

function harness() {
  let time = 1000;
  const callbacks = new Map();
  let next = 0;
  const session = new MiniGameSession({ id: 1 });
  const controller = createMiniGameController(session, {
    nativeDryerInput: true,
    now: () => time,
    scheduler: {
      requestFrame(fn) { callbacks.set(++next, fn); return next; },
      cancelFrame(token) { callbacks.delete(token); },
    },
  });
  return {
    session,
    controller,
    at(ms) { time = ms; },
    now() { return time; },
    frame() {
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
    },
  };
}

function dismiss(h) {
  h.controller.routeKeyEvent(enter);
  h.frame();
  h.controller.routeKeyUp(enter);
  assert.equal(h.session.snapshot().popup, -1);
}

test('S13-R5-03 / ROP1-B97: non-OK release preserves the latched OK hold until OK itself releases and cools', () => {
  const h = harness();
  try {
    dismiss(h);
    assert.equal(h.session.snapshot().releasedAt[0], null, 'intro OK with no hold does not stamp');
    assert.equal(h.session.snapshot().decayDelay[0], 0);

    h.controller.routeKeyEvent(enter);
    for (let i = 1; i <= 12; i += 1) {
      h.at(1000 + i * 55);
      h.frame();
    }
    const heated = h.session.snapshot();
    assert.equal(heated.holding?.index, 0);
    assert.ok(heated.heat[0] > 400, `heat should pass the 400ms gate, got ${heated.heat[0]}`);

    // Approved ROP1-B97 (S13-02): APK MiniGame_KeyReleased 0x53f5c clears the
    // latch on any key-up; the port ignores a different key's release while OK
    // stays latched, keeping the hold alive without stamping grace early.
    h.controller.routeKeyEvent(right);
    assert.equal(h.controller.routeKeyUp(right), true);
    const preserved = h.session.snapshot();
    assert.deepEqual(preserved.holding, heated.holding);
    assert.equal(preserved.releasedAt[0], null, 'the non-OK release neither abandons nor stamps grace');
    assert.equal(preserved.heat[0], heated.heat[0]);

    h.controller.routeKeyUp(enter);
    const stamped = h.session.snapshot();
    assert.equal(stamped.holding, null);
    assert.equal(stamped.releasedAt[0], h.controller.nowMs);
    assert.equal(stamped.decayDelay[0], 3000);
    assert.equal(stamped.heat[0], heated.heat[0]);

    h.at(h.now() + 3000);
    h.frame();
    assert.equal(h.session.snapshot().heat[0], heated.heat[0], 'the grace boundary does not cool');
    assert.equal(h.session.snapshot().decayDelay[0], 0);
    h.at(h.now() + heated.heat[0] + 80);
    h.frame();
    assert.equal(h.session.snapshot().heat[0], 0);
    assert.equal(h.session.snapshot().releasedAt[0], null);
  } finally {
    h.controller.destroy();
  }
});

test('S13-R5-03: ordinary pause abandons the hold and the resumed OK release cools it', () => {
  const h = harness();
  try {
    dismiss(h);
    h.controller.routeKeyEvent(enter);
    for (let i = 1; i <= 12; i += 1) {
      h.at(1000 + i * 55);
      h.frame();
    }
    const heat = h.session.snapshot().heat[0];
    assert.ok(heat > 400);
    h.controller.pause();
    assert.equal(h.session.snapshot().holding, null);
    assert.equal(h.session.snapshot().releasedAt[0], null);
    h.controller.resume();
    h.controller.routeKeyUp(enter);
    const stamped = h.session.snapshot();
    assert.equal(stamped.releasedAt[0], h.controller.nowMs);
    assert.equal(stamped.decayDelay[0], 3000);
    assert.equal(stamped.heat[0], heat);
  } finally {
    h.controller.destroy();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-b290-mounted.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-b290-mounted", async () => {
// Approved ROP1-B290 (S13-01): mounted production path — the game itself
// must strike the drawn wall, not the APK grid cell.
// Native: MiniGame_checkTouchPoint 0x532a4..0x53350 maps Break[1]=row*2+col
// on a 60x48 grid while MiniGame_Render 0x55140..0x551a4 draws six
// overlapping walls at (96,219) in ORDER_DRAW [1,0,2,3,5,4]. The port
// strikes the topmost drawn opaque wall via view.js
// viewWallHitFromPoint/buildWallHitImages -> wall.js wallHitFromPoint.

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL))));
const sprites = new Map(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL))).sprites.map((sprite) => [sprite.name, sprite]));

function clock() {
  let now = 100050;
  let next = 0;
  const pending = new Map();
  return {
    now: () => now,
    scheduler: {
      requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(id) { pending.delete(id); },
    },
    frame(dt = 55) {
      now += dt;
      const due = [...pending.values()];
      pending.clear();
      for (const fn of due) fn(now);
    },
  };
}

async function mounted() {
  const env = createRasterMiniEnvironment(ROOT);
  const time = clock();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    id: 0,
    nativeKeyRender: true,
    now: time.now,
    scheduler: time.scheduler,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); },
    },
  });
  await env.raster.settle();
  time.frame(0);
  const find = (predicate) => env.support.walk(parent, predicate);
  const canvas = find((e) => e.tagName === 'CANVAS' && (e.className ?? '').split(' ').includes('mg-wall'))[0];
  assert.ok(canvas, 'persistent wall canvas exists');
  const emit = (target, type, x, y) => target.dispatchEvent({
    type, pointerId: 7, bubbles: true, clientX: x, clientY: y,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.bubbles = false; },
  });
  return {
    ...handle,
    env,
    time,
    canvas,
    tap(x, y) { emit(canvas, 'pointerdown', x, y); emit(canvas, 'pointerup', x, y); },
    close() { handle.destroy(); env.restore(); },
  };
}

function values(session) {
  const s = session.snapshot();
  return { popup: s.popup, selected: s.selected, counters: s.counters };
}

test('mounted: taps strike drawn walls 5 and 4; a gap keeps the grid (Approved ROP1-B290)', async () => {
  const h = await mounted();
  try {
    assert.equal(values(h.session).popup, 0);
    h.tap(10, 10);
    h.time.frame();
    assert.equal(values(h.session).popup, -1);

    // (119,213) is drawn by wall 5 but its 60x48 grid cell is 2.
    h.tap(119, 213);
    h.time.frame();
    assert.deepEqual(values(h.session), { popup: -1, selected: 5, counters: [0, 0, 0, 0, 0, 1] });

    // (79,218) is drawn by wall 4 but its 60x48 grid cell is 2.
    h.tap(79, 218);
    h.time.frame();
    assert.deepEqual(values(h.session), { popup: -1, selected: 4, counters: [0, 0, 0, 0, 1, 1] });

    // (60,127) is a transparent corner inside the picture: no wall drawn there, keep grid 0.
    h.tap(60, 127);
    h.time.frame();
    assert.deepEqual(values(h.session), { popup: -1, selected: 0, counters: [1, 0, 0, 0, 1, 1] });
  } finally {
    h.close();
  }
});

test('mounted: after wall 5 breaks, its former area keeps the grid (Approved ROP1-B290)', async () => {
  const h = await mounted();
  try {
    h.tap(10, 10);
    h.time.frame();
    for (let i = 0; i < 15; i += 1) {
      h.tap(119, 213);
      h.time.frame();
    }
    assert.deepEqual(values(h.session).counters, [0, 0, 0, 0, 0, 15]);
    for (let i = 0; i < 6; i += 1) h.time.frame();
    // (123,219) is opaque wall 5 while intact; broken, nothing is drawn there -> grid 3.
    h.tap(123, 219);
    h.time.frame();
    assert.deepEqual(values(h.session), { popup: -1, selected: 3, counters: [0, 0, 0, 1, 0, 15] });
    assert.equal(values(h.session).counters[5], 15, 'broken wall 5 is not struck again');
  } finally {
    h.close();
  }
});

test('wall: an alpha-less image is skipped, never treated as an opaque rectangle', () => {
  // One fake wall 5 covering the whole picture; without alpha the tap must
  // fall back to the grid instead of striking wall 5.
  const drawList = { walls: [{ seq: 5, motion: 1, x: 60, y: 127, parts: [{ image: 0, x: 0, y: 0 }] }] };
  const images = [{ width: 120, height: 146 }];
  assert.equal(wallHitFromPoint(90, 151, { drawList, images }), 0);
  assert.equal(wallHitFromPoint(90, 151), 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-b290-wall-pixel.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-b290-wall-pixel", async () => {
function decodePng(buf) {
  if (buf[0] !== 0x89) throw new Error('png sig');
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idats = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') idats.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || colorType !== 6) throw new Error(`png ${width}x${height} bd${bitDepth} ct${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const stride = width * 4;
  const out = Buffer.alloc(height * stride);
  let pos = 0;
  for (let y = 0; y < height; y += 1) {
    const filt = raw[pos];
    pos += 1;
    const row = raw.subarray(pos, pos + stride);
    const prev = y === 0 ? Buffer.alloc(stride) : out.subarray((y - 1) * stride, y * stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= 4 ? cur[x - 4] : 0;
      const b = prev[x];
      const c = x >= 4 ? prev[x - 4] : 0;
      let v = row[x];
      if (filt === 0) cur[x] = v;
      else if (filt === 1) cur[x] = (v + a) & 0xff;
      else if (filt === 2) cur[x] = (v + b) & 0xff;
      else if (filt === 3) cur[x] = (v + ((a + b) >> 1)) & 0xff;
      else if (filt === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        cur[x] = (v + pr) & 0xff;
      } else throw new Error(`filt ${filt}`);
    }
    pos += stride;
  }
  return { width, height, rgba: out };
}

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const byName = loadSprites(spritesJson);
const wallEntry = byName.get('s/_SPR_M_0_00');
const hammerEntry = byName.get('s/_SPR_M_0_01');
const rec = manifestJson.records.find((r) => r.name === 'i/_IMG_M_0_00');
const imgById = new Map(manifestJson.images.map((im) => [im.id, im]));
const wallImgs = rec.imageIds.map((id) => imgById.get(id));
const decoded = wallImgs.map((im) => {
  const buf = fs.readFileSync(new URL(`../public${im.src}`, __TESTS_URL));
  const d = decodePng(buf);
  assert.equal(d.width, im.width, `manifest width for ${im.src}`);
  assert.equal(d.height, im.height, `manifest height for ${im.src}`);
  return d;
});

function drawList(counters) {
  return buildWallDrawList({ counters, selected: 0, visual: createWallVisual(), wallEntry, hammerEntry });
}

function ownerMap(dl) {
  const W = 240;
  const H = 400;
  const owner = new Int16Array(W * H).fill(-1);
  for (const w of dl.walls) {
    if (w.motion >= 4) continue;
    for (const part of w.parts) {
      const d = decoded[part.image];
      if (!d) continue;
      const ox = w.x + part.x;
      const oy = w.y + part.y;
      for (let sy = 0; sy < d.height; sy += 1) {
        const ey = oy + sy;
        if (ey < 0 || ey >= H) continue;
        for (let sx = 0; sx < d.width; sx += 1) {
          const ex = ox + sx;
          if (ex < 0 || ex >= W) continue;
          const a = d.rgba[(sy * d.width + sx) * 4 + 3];
          if (a > 0) owner[ey * W + ex] = w.seq;
        }
      }
    }
  }
  return owner;
}

describe('Approved ROP1-B290 (S13-01): wall pixel drives its own wall', () => {
  it('taps at (119,213) and (79,218) strike their drawn walls 5 and 4', () => {
    const dl = drawList([0, 0, 0, 0, 0, 0]);
    // Approved ROP1-B290 (S13-01): APK MiniGame_checkTouchPoint 0x532a4..0x53350 maps Break[1] on a 60x48 grid (119,213)->2, (79,218)->2 while MiniGame_Render 0x55140..0x551a4 draws overlapping walls in ORDER_DRAW [1,0,2,3,5,4]; port strikes 5 and 4 via pixel ownership.
    assert.equal(wallHitFromPoint(119, 213, { drawList: dl, images: decoded }), 5, '119,213 is on wall 5 but its grid cell is 2');
    assert.equal(wallHitFromPoint(79, 218, { drawList: dl, images: decoded }), 4, '79,218 is on wall 4 but its grid cell is 2');
    // Without draw context the grid still maps there (base behaviour preserved for callers without art).
    assert.equal(wallHitFromPoint(119, 213), 2);
    assert.equal(wallHitFromPoint(79, 218), 2);
  });

  it('every drawn non-transparent pixel strikes its topmost wall in motions 1,2,3', () => {
    const cases = [
      { counters: [0, 0, 0, 0, 0, 0], label: 'motion1' },
      { counters: [5, 5, 5, 5, 5, 5], label: 'motion2' },
      { counters: [10, 10, 10, 10, 10, 10], label: 'motion3' },
    ];
    for (const { counters, label } of cases) {
      const dl = drawList(counters);
      const owner = ownerMap(dl);
      let visible = 0;
      let mis = 0;
      for (let y = 0; y < 400; y += 1) {
        for (let x = 0; x < 240; x += 1) {
          const o = owner[y * 240 + x];
          if (o < 0) continue;
          visible += 1;
          const improved = wallHitFromPoint(x, y, { drawList: dl, images: decoded });
          if (improved !== o) mis += 1;
        }
      }
      assert.ok(visible > 0, `${label} has visible pixels`);
      assert.equal(mis, 0, `${label}: 0 mis-strikes expected, got ${mis}/${visible}`);
    }
  });

  it('tap in a gap keeps the 60x48 grid (ROP1-B01/B131)', () => {
    const dl = drawList([0, 0, 0, 0, 0, 0]);
    const owner = ownerMap(dl);
    let checked = 0;
    outer: for (let y = 127; y < 273; y += 1) {
      for (let x = 60; x < 180; x += 1) {
        if (owner[y * 240 + x] !== -1) continue;
        const grid = wallHitFromPoint(x, y);
        const improved = wallHitFromPoint(x, y, { drawList: dl, images: decoded });
        assert.equal(improved, grid, `gap (${x},${y}) must keep grid ${grid}`);
        checked += 1;
        if (checked >= 50) break outer;
      }
    }
    assert.ok(checked >= 1, 'need at least one gap pixel inside the picture');
  });

  it('tap on a broken wall former area keeps the grid when no wall is drawn there', () => {
    // Break wall 5 only; its former opaque pixel at (119,213) is no longer opaque from wall 5.
    // If no other wall covers it, improved falls back to grid; if another wall covers, it returns that wall (still 2 here).
    const dl = drawList([0, 0, 0, 0, 0, 15]);
    const owner = ownerMap(dl);
    // (119,213) under wall5 broken: check that improved is either grid or topmost drawn wall (which is 2 either way).
    const improved = wallHitFromPoint(119, 213, { drawList: dl, images: decoded });
    const grid = wallHitFromPoint(119, 213);
    // grid is 2; improved must not be 5 (broken wall gone)
    assert.notEqual(improved, 5, 'broken wall 5 must not be struck');
    assert.ok(improved === grid || owner[213 * 240 + 119] === improved, 'broken area either grid or underlying drawn wall');
    // Find a point whose only owner was wall 5 when intact and is now -1 (gap) and ensure grid fallback.
    const dlIntact = drawList([0, 0, 0, 0, 0, 0]);
    const ownerIntact = ownerMap(dlIntact);
    let found = null;
    outer2: for (let y = 127; y < 273; y += 1) {
      for (let x = 60; x < 180; x += 1) {
        if (ownerIntact[y * 240 + x] !== 5) continue;
        if (owner[y * 240 + x] !== -1) continue;
        found = { x, y };
        break outer2;
      }
    }
    if (found) {
      const g = wallHitFromPoint(found.x, found.y);
      const imp = wallHitFromPoint(found.x, found.y, { drawList: dl, images: decoded });
      assert.equal(imp, g, `former wall5-only gap (${found.x},${found.y}) keeps grid`);
    }
  });

  it('grid API without draw context is unchanged (B01/B131 limits)', () => {
    assert.equal(wallHitFromPoint(59, 151), null);
    assert.equal(wallHitFromPoint(179, 151), 1);
    assert.equal(wallHitFromPoint(180, 151), null);
    assert.equal(wallHitFromPoint(90, 272), 4);
    assert.equal(wallHitFromPoint(90, 273), null);
    assert.equal(wallHitFromPoint(90, 151), 0);
    assert.equal(wallHitFromPoint(Number.NaN, 151), null);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-b314-mounted.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-b314-mounted", async () => {
// Approved ROP1-B314 (S13-01): mounted production path — the game itself
// must heat the cell whose drawn steam pixel was pressed, not the APK
// grid cell.
// Native: MiniGame_checkTouchPoint 0x53354..0x533e8 maps Dry[0]=row*2+col
// on a 60x48 grid while MiniGame_Render 0x553e4..0x5556c draws steam
// patches ascending 0..5 plus the dryer last. The port strikes the
// topmost drawn opaque steam/dryer cell via view.js
// viewSteamHitFromPoint -> steam.js steamHitFromPoint/steamTopmostDrawnAt.

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL))));
const sprites = new Map(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL))).sprites.map((sprite) => [sprite.name, sprite]));

function clock() {
  let now = 100050;
  let next = 0;
  const pending = new Map();
  return {
    now: () => now,
    scheduler: {
      requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(id) { pending.delete(id); },
    },
    frame(dt = 55) {
      now += dt;
      const due = [...pending.values()];
      pending.clear();
      for (const fn of due) fn(now);
    },
  };
}

async function mounted() {
  const env = createRasterMiniEnvironment(ROOT);
  const time = clock();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    id: 1,
    nativeDryerInput: true,
    now: time.now,
    scheduler: time.scheduler,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); },
    },
  });
  await env.raster.settle();
  time.frame(0);
  const canvas = handle.currentCanvas();
  assert.ok(canvas, 'frame canvas exists');
  const emit = (target, type, x, y, pointerId = 7) => target.dispatchEvent({
    type, pointerId, bubbles: true, clientX: x, clientY: y,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.bubbles = false; },
  });
  return {
    ...handle,
    env,
    time,
    canvas,
    down(x, y, pointerId = 7) { emit(canvas, 'pointerdown', x, y, pointerId); },
    up(x, y, pointerId = 7) { emit(canvas, 'pointerup', x, y, pointerId); },
    tap(x, y) { emit(canvas, 'pointerdown', x, y, 7); emit(canvas, 'pointerup', x, y, 7); },
    close() { handle.destroy(); env.restore(); },
  };
}

function values(session) {
  const s = session.snapshot();
  return { popup: s.popup, selected: s.selected, heat: [...s.heat], holding: s.holding ? s.holding.index : null };
}

test('mounted: tap on cell 4 stage-2 fog selects and heats cell 4 (Approved ROP1-B314)', async () => {
  const h = await mounted();
  try {
    assert.equal(values(h.session).popup, 0);
    h.tap(10, 10);
    h.time.frame();
    assert.equal(values(h.session).popup, -1);

    // Stage cell 4: hold its grid center until its fog reaches stage 2.
    h.down(90, 247);
    let staged = 0;
    while (values(h.session).heat[4] < 1500 && staged < 80) {
      h.time.frame();
      staged += 1;
    }
    h.up(90, 247);
    h.time.frame();
    assert.ok(values(h.session).heat[4] >= 1500, `cell 4 must reach stage 2, heat=${values(h.session).heat[4]}`);
    assert.equal(values(h.session).selected, 4);

    // (90,218) is an opaque pixel of cell 4's stage-2 fog patch but its
    // 60x48 grid cell is 2. The APK heats cell 2; the port heats cell 4.
    const heatBefore = values(h.session).heat[4];
    const heat2Before = values(h.session).heat[2];
    h.down(90, 218);
    assert.equal(values(h.session).selected, 4, 'fog pixel must select cell 4, not grid cell 2');
    assert.equal(values(h.session).holding, 4, 'fog pixel must heat cell 4');
    for (let i = 0; i < 20; i += 1) h.time.frame();
    h.up(90, 218);
    h.time.frame();
    const after = values(h.session);
    assert.ok(after.heat[4] > heatBefore, `cell 4 must heat further: ${heatBefore} -> ${after.heat[4]}`);
    assert.equal(after.heat[2], heat2Before, 'cell 2 must not heat');
  } finally {
    h.close();
  }
});

test('mounted: tap on an undrawn pixel keeps the grid (Approved ROP1-B314)', async () => {
  const h = await mounted();
  try {
    h.tap(10, 10);
    h.time.frame();
    assert.equal(values(h.session).popup, -1);
    // (60,127) is the picture corner: no steam/dryer pixel drawn there,
    // so the fixed grid cell 0 is selected unchanged.
    h.tap(60, 127);
    h.time.frame();
    assert.equal(values(h.session).selected, 0);
    assert.equal(values(h.session).heat[2], 0);
  } finally {
    h.close();
  }
});

// Approved ROP1-B314 (S13-01), painted-frame follow-up: the APK runs
// MainFrame_setTouchPointTime 0x4e198..0x4e208 (MiniGame_checkTouchPoint
// immediately on press) while MiniGame_Render 0x5539c..0x5556c only
// repaints on the next frame. The hit test must use the frame on screen
// (steam.lastDraw), not a list rebuilt from the live session and the
// post-paint visual. Case A: (150,199) moves the dryer to cell 3, then
// before the next Render (152,223) is pressed where only the mirror
// (dryer still at cell 0) is on screen, so the APK grid cell 5 wins.
test('mounted: press before the next repaint uses the painted frame (Approved ROP1-B314)', async () => {
  const h = await mounted();
  try {
    h.tap(10, 10);
    h.time.frame();
    assert.equal(values(h.session).popup, -1);
    assert.equal(values(h.session).selected, 0);
    h.down(150, 199);
    assert.equal(values(h.session).selected, 3, 'grid cell 3 at (150,199)');
    h.up(150, 199);
    assert.equal(values(h.session).holding, null);
    // No frame between the release and this press: the screen still shows
    // the dryer at cell 0, and nothing is drawn at (152,223) (mirror
    // 155,154,140). The APK grid gives cell 5.
    h.down(152, 223);
    assert.equal(values(h.session).selected, 5, 'undrawn pixel before repaint must keep grid cell 5');
    assert.equal(values(h.session).holding, 5, 'undrawn pixel must heat grid cell 5');
    h.up(152, 223);
    h.time.frame();
  } finally {
    h.close();
  }
});

// Approved ROP1-B314 (S13-01), painted-frame follow-up: paintSteam
// advances the held dryer frame after drawing (toolFrame+1 every 4th
// render; held f0 part y=-13, f1..f4 y=-11), so (89,182) is drawn only
// by frames f1..f4 (grid cell 2, dryer cell 0). The hit test must follow
// the displayed frame: render 4 shows f0 (no dryer there, grid wins),
// render 20 shows f4 (dryer drawn there, dryer cell wins).
test('mounted: held dryer frame decides pixel ownership (Approved ROP1-B314)', async () => {
  for (const [renders, want, label] of [[4, 2, 'f0 undrawn'], [20, 0, 'f4 drawn']]) {
    const h = await mounted();
    try {
      h.tap(10, 10);
      h.time.frame();
      h.down(90, 151, 7);
      assert.equal(values(h.session).selected, 0, 'pointer 7 holds cell 0');
      assert.equal(values(h.session).holding, 0);
      for (let i = 0; i < renders; i += 1) h.time.frame();
      assert.equal(values(h.session).holding, 0, 'pointer 7 still holds cell 0');
      h.down(89, 182, 9);
      assert.equal(values(h.session).selected, want, `after ${renders} renders (${label}) selected must be ${want}`);
      assert.equal(values(h.session).holding, want, `after ${renders} renders (${label}) holding must be ${want}`);
      h.up(89, 182, 9);
      h.up(90, 151, 7);
    } finally {
      h.close();
    }
  }
});

test('steam: an alpha-less image is skipped, never treated as an opaque rectangle', () => {
  // One fake steam covering the whole picture; without alpha data the
  // tap must fall back to the grid instead of striking it.
  const dl = {
    steams: [{ region: 4, stage: 2, seq: 2, parts: [{ image: 0, x: 0, y: 0 }], x: 60, y: 127, alpha: 180 }],
    tool: { parts: [], x: 0, y: 0 },
  };
  const fakePixels = [[], [], [], [], [{ w: 120, h: 146 }], [], []];
  assert.equal(steamHitFromPoint(90, 218, { drawList: dl, steamPixels: fakePixels }), 2);
  assert.equal(steamHitFromPoint(90, 218), 2);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s13-b314-steam-pixel.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s13-b314-steam-pixel", async () => {
function decodePng(buf) {
  if (buf[0] !== 0x89) throw new Error('png sig');
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idats = [];
  let palette = null;
  let trns = null;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') idats.push(data);
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8) throw new Error(`png ${width}x${height} bd${bitDepth} ct${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idats));
  if (colorType === 3) {
    // Palette PNG (the steam/dryer art): PLTE + optional tRNS, 1 byte/pixel.
    if (!palette) throw new Error(`palette png ${width}x${height} missing PLTE`);
    const paletteCount = palette.length / 3;
    const out = Buffer.alloc(width * height * 4);
    let pos = 0;
    let prevRow = Buffer.alloc(width);
    for (let y = 0; y < height; y += 1) {
      const filt = raw[pos];
      pos += 1;
      const row = raw.subarray(pos, pos + width);
      const cur = Buffer.alloc(width);
      for (let x = 0; x < width; x += 1) {
        const a = x >= 1 ? cur[x - 1] : 0;
        const b = prevRow[x];
        const c = x >= 1 ? prevRow[x - 1] : 0;
        let v;
        if (filt === 0) v = row[x];
        else if (filt === 1) v = (row[x] + a) & 0xff;
        else if (filt === 2) v = (row[x] + b) & 0xff;
        else if (filt === 3) v = (row[x] + ((a + b) >> 1)) & 0xff;
        else if (filt === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          v = (row[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
        } else throw new Error(`filt ${filt}`);
        cur[x] = v;
        if (v >= paletteCount) throw new Error(`palette index ${v}`);
        const o = (y * width + x) * 4;
        out[o] = palette[v * 3];
        out[o + 1] = palette[v * 3 + 1];
        out[o + 2] = palette[v * 3 + 2];
        out[o + 3] = trns && v < trns.length ? trns[v] : 255;
      }
      prevRow = cur;
      pos += width;
    }
    return { width, height, rgba: out };
  }
  if (colorType !== 6) throw new Error(`png ${width}x${height} bd${bitDepth} ct${colorType}`);
  const stride = width * 4;
  const out = Buffer.alloc(height * stride);
  let pos = 0;
  for (let y = 0; y < height; y += 1) {
    const filt = raw[pos];
    pos += 1;
    const row = raw.subarray(pos, pos + stride);
    const prev = y === 0 ? Buffer.alloc(stride) : out.subarray((y - 1) * stride, y * stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= 4 ? cur[x - 4] : 0;
      const b = prev[x];
      const c = x >= 4 ? prev[x - 4] : 0;
      let v = row[x];
      if (filt === 0) cur[x] = v;
      else if (filt === 1) cur[x] = (v + a) & 0xff;
      else if (filt === 2) cur[x] = (v + b) & 0xff;
      else if (filt === 3) cur[x] = (v + ((a + b) >> 1)) & 0xff;
      else if (filt === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        cur[x] = (v + pr) & 0xff;
      } else throw new Error(`filt ${filt}`);
    }
    pos += stride;
  }
  return { width, height, rgba: out };
}

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const byName = loadSprites(spritesJson);
const entries = [0, 1, 2, 3, 4, 5].map((i) => byName.get(`s/_SPR_M_1_0${i}`));
const toolEntry = byName.get('s/_SPR_M_1_06');
const imgById = new Map(manifestJson.images.map((im) => [im.id, im]));

function decodedGroup(recordName) {
  const rec = manifestJson.records.find((r) => r.name === recordName);
  assert.ok(rec, `manifest record ${recordName}`);
  return rec.imageIds.map((id) => {
    const im = imgById.get(id);
    const buf = fs.readFileSync(new URL(`../public${im.src}`, __TESTS_URL));
    const d = decodePng(buf);
    assert.equal(d.width, im.width, `manifest width for ${im.src}`);
    assert.equal(d.height, im.height, `manifest height for ${im.src}`);
    // Production load (view.js loadPngImage): F81F key transparent, tRNS kept.
    const data = new Uint8ClampedArray(d.rgba);
    applyPngColorkey(data, { preserveAlpha: true });
    return { w: d.width, h: d.height, data };
  });
}

const steamPixels = [0, 1, 2, 3, 4, 5].map((i) => decodedGroup(`i/_IMG_M_1_0${i}`));
steamPixels[6] = [decodedGroup('i/_IMG_M_1_06')[0]];

function drawList(heat, selected, holding = false) {
  return buildSteamDrawList({ heat, selected, holding, visual: createSteamVisual(), steamEntries: entries, toolEntry });
}

function ownerMap(dl, selected) {
  const W = 240;
  const H = 400;
  const owner = new Int16Array(W * H).fill(-1);
  const paint = (parts, ox, oy, images, cell) => {
    for (const part of parts) {
      const img = images[part.image];
      if (!img) continue;
      const bx = ox + part.x;
      const by = oy + part.y;
      for (let sy = 0; sy < img.h; sy += 1) {
        const ey = by + sy;
        if (ey < 0 || ey >= H) continue;
        for (let sx = 0; sx < img.w; sx += 1) {
          const ex = bx + sx;
          if (ex < 0 || ex >= W) continue;
          if (img.data[(sy * img.w + sx) * 4 + 3] > 0) owner[ey * W + ex] = cell;
        }
      }
    }
  };
  for (const s of dl.steams) {
    if (!s.parts || s.parts.length === 0) continue;
    paint(s.parts, s.x, s.y, steamPixels[s.region], s.region);
  }
  paint(dl.tool.parts, dl.tool.x, dl.tool.y, steamPixels[6], selected);
  return owner;
}

describe('Approved ROP1-B314 (S13-01): steam/dryer pixel drives its own cell', () => {
  it('tap at (90,218) on cell 4 stage-2 fog selects cell 4, not grid cell 2', () => {
    const dl = drawList([0, 0, 0, 0, 2000, 0], 4);
    // Approved ROP1-B314 (S13-01): APK MiniGame_checkTouchPoint 0x53354..0x533e8 maps Dry[0]=2 for (90,218) on the fixed 60x48 grid while MiniGame_Render 0x553e4..0x5556c draws cell 4's stage-2 fog opaque there; port strikes 4 via pixel ownership.
    assert.equal(steamHitFromPoint(90, 218, { drawList: dl, steamPixels }), 4, '90,218 is on cell 4 fog but its grid cell is 2');
    assert.equal(steamHitFromPoint(90, 218), 2, 'grid without draw context stays 2');
    assert.equal(steamTopmostDrawnAt(90, 218, dl, steamPixels), 4);
  });

  it('every drawn opaque pixel inside the picture strikes its topmost cell; gaps keep the grid', () => {
    const cases = [
      { heat: [2000, 2000, 2000, 2000, 2000, 2000], selected: 4, label: 'all stage2' },
      { heat: [500, 500, 500, 500, 500, 500], selected: 0, label: 'all stage0' },
      { heat: [0, 0, 0, 0, 0, 0], selected: 2, label: 'tool only' },
    ];
    for (const { heat, selected, label } of cases) {
      const dl = drawList(heat, selected);
      const owner = ownerMap(dl, selected);
      let visible = 0;
      let mis = 0;
      let first = null;
      for (let y = 127; y < 273; y += 1) {
        for (let x = 60; x < 180; x += 1) {
          const o = owner[y * 240 + x];
          const grid = steamHitFromPoint(x, y);
          const improved = steamHitFromPoint(x, y, { drawList: dl, steamPixels });
          const want = o >= 0 ? o : grid;
          if (o >= 0) visible += 1;
          if (improved !== want) {
            mis += 1;
            if (!first) first = { x, y, o, grid, improved };
          }
        }
      }
      assert.ok(visible > 0, `${label} has visible pixels`);
      assert.equal(mis, 0, `${label}: 0 mis-strikes, got ${mis}/${visible} first=${JSON.stringify(first)}`);
    }
  });

  it("dryer overhang keeps the dryer's own cell", () => {
    // selected 0: the tool overhangs into row 1 (grid cells 2/3) below.
    const dl = drawList([0, 0, 0, 0, 0, 0], 0);
    const owner = ownerMap(dl, 0);
    let checked = 0;
    let overhang = 0;
    for (let y = 127; y < 273; y += 1) {
      for (let x = 60; x < 180; x += 1) {
        const o = owner[y * 240 + x];
        if (o !== 0) continue;
        checked += 1;
        const grid = steamHitFromPoint(x, y);
        if (grid !== 0) overhang += 1;
        assert.equal(steamHitFromPoint(x, y, { drawList: dl, steamPixels }), 0, `tool pixel (${x},${y}) grid ${grid}`);
      }
    }
    assert.ok(checked > 0, 'dryer has visible pixels');
    assert.ok(overhang > 0, 'dryer must overhang outside its own grid cell');
  });

  it('drawn pixels outside the picture stay null (B131 gate)', () => {
    const dl = drawList([2000, 2000, 2000, 2000, 2000, 2000], 0);
    assert.equal(steamHitFromPoint(90, 126, { drawList: dl, steamPixels }), null);
    assert.equal(steamHitFromPoint(90, 273, { drawList: dl, steamPixels }), null);
    assert.equal(steamHitFromPoint(180, 151, { drawList: dl, steamPixels }), null);
    assert.equal(steamHitFromPoint(59, 151, { drawList: dl, steamPixels }), null);
  });

  it('an image without alpha data is skipped, never treated as opaque', () => {
    // One fake stage-2 steam covering the whole picture; without alpha
    // data the tap must fall back to the grid instead of striking it.
    const fakePixels = [[], [], [], [], [{ w: 120, h: 146 }], [], []];
    const dl = drawList([0, 0, 0, 0, 2000, 0], 4);
    assert.equal(steamHitFromPoint(90, 218, { drawList: dl, steamPixels: fakePixels }), 2);
    assert.equal(steamHitFromPoint(90, 218), 2);
  });

  it('grid API without draw context is unchanged (B03/B131 limits)', () => {
    assert.equal(steamHitFromPoint(59, 151), null);
    assert.equal(steamHitFromPoint(179, 151), 1);
    assert.equal(steamHitFromPoint(180, 151), null);
    assert.equal(steamHitFromPoint(90, 272), 4);
    assert.equal(steamHitFromPoint(90, 273), null);
    assert.equal(steamHitFromPoint(90, 151), 0);
    assert.equal(steamHitFromPoint(Number.NaN, 151), null);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
