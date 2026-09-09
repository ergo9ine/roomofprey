/** Approved ROP1-B312 (S12-03, round 26): notebook overview preview agrees with what OK opens.
 *
 * Native: KeywordMenu_KeyPressedInTab 0x4c6e0 (key -16 -> 0x4c8d0
 * GMenuFrame_SetElementFunc) returns to the overview keeping _keyWordType /
 * _keyWordMenu, so the preview draws the category that was left; but
 * KeywordMenu_OnMsgOpen 0x4cec4 (r0 != 0) calls KeywordMenu_initTemp 0x4bfec
 * (_keyWordType = 0 / _keyWordTab = 1), so OK opens category 0. CharMenu_KeyPressed
 * 0x2fa00 (-16/-3 -> 0x2fa70) keeps the selection while CharMenu_OnMsgOpen 0x2f940
 * resets via closeMenu 0x51564 (sel = 0), so OK opens page 1 row 1. Only a tab
 * move (GMenuFrame_KeyPressed 0x3b144 -> GMenuFrame_initTemp 0x3b118) resets the
 * retained preview. The port keeps the APK navigation and resets the preview
 * state the same way when the keyword / character list returns to the overview.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { setSwitchChar, setSwitchKeyword } from '../src/game/state.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import {
  advanceOwner,
  buildCharacterRows,
  characterDetailKey,
  characterListKey,
  createCharacterDetail,
  createCharacterList,
  createHelpMenu,
  createKeywordDetail,
  createKeywordMenu,
  createMenuOwner,
  createOptionsMenu,
  createQuitMenu,
  keywordDetailKey,
  keywordKey,
  restampState,
} from '../src/ui/native-secondary-menu.js';
import {
  buildCharacterOverviewOps,
  buildKeywordOverviewOps,
  buildOptionsOverviewOps,
  captureCharLeafForOverview,
  captureKeywordLeafForOverview,
  initOverviewPresentation,
  overviewFullInitialize,
  overviewKeyboardTabChange,
} from '../src/render/native-menu-overview.js';
import { installHostInputState, loadFunctions } from './helpers/host-input-source.js';

const readJson = (name) => JSON.parse(
  fs.readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'),
);
const mapsJson = readJson('maps');
const spritesJson = readJson('sprites');
const catalogs = loadCatalogs(readJson('catalogs'));
const FIRST_ROOM_ROSTER = [0, 2, 6, 9, 13, 15, 19];

function makePreviewHost() {
  const session = new GameSession({ mapsJson, spritesJson });
  for (const row of FIRST_ROOM_ROSTER) setSwitchChar(session.game, row, 1);
  // Category 0 keywords (0/1/4/5) and category 1 keywords (2/3/6/7/8) for a visible switch.
  for (const id of [0, 1, 2, 3, 4, 5, 6, 7, 8]) setSwitchKeyword(session.game, id, 2);
  const c = vm.createContext({});
  const menu = createNativeMenu({
    isPack1: () => true,
    getSnapshot: () => session.snapshot(),
  });
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    session,
    catalogs,
    nativeMenu: menu,
    request: 1,
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastSnap: session.snapshot(),
    lastPanelSig: null,
    transferDraft: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    admittedItemMenuRender: null,
    admittedCharSelRender: null,
    pendingActions: [],
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    menuRepaintWanted: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    overviewPresentation: initOverviewPresentation(),
    nativeMenuLayer: { setAttribute() {}, querySelector: () => null },
    document: { activeElement: null },
    gate: { isCurrent: (token) => token === c.request },
    minimapController: { isOpen: () => false },
    nativeTitleReturnOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    OpeningHaltError: class extends Error {},
    GameHaltError: class extends Error {},
    pauseWithBoundary: (err) => { throw err; },
    ensureSecondaryLayer: () => null,
    retireAcquireMount() {},
    focusCanvas() {},
    focusSecondaryLeaf() {},
    focusTitleSelection() {},
    isRoomIdle: () => true,
    audioOwner: { markNativeRoomReturn() {} },
    timerRun: { running: false, remainingMs: 0 },
    lastMenuTick: 1000,
    MENU_CADENCE_MS: 50,
    gameTickMs: 33,
    Date: { now: () => 1000 },
    gameTouchClock: () => 1000,
    notify() {},
    syncChrome() {},
    requestMenuPaint() {},
    requestTitlePaint() {},
    syncTitleDestinationMusic() {},
    titleMenu: null,
    lastTitleSuspended: false,
    currentProfileSafe: () => null,
    sanitizeOptionValues: (v) => v ?? [1, 1, 1, 1, 1],
    secondaryRtcm: () => Array(15).fill(''),
    unionEndingBytes: () => [],
    liveVmEndingBytes: () => [],
    portraitChildCount: () => 8,
    createMenuOwner,
    advanceOwner,
    restampState,
    buildCharacterRows,
    characterDetailKey,
    characterListKey,
    createCharacterDetail,
    createCharacterList,
    createKeywordDetail,
    createKeywordMenu,
    createOptionsMenu,
    createQuitMenu,
    createHelpMenu,
    keywordDetailKey,
    keywordKey,
    captureCharLeafForOverview,
    captureKeywordLeafForOverview,
    initOverviewPresentation,
    overviewFullInitialize,
    overviewKeyboardTabChange,
    buildCharacterOverviewOps,
    buildKeywordOverviewOps,
    buildOptionsOverviewOps,
  });
  installHostInputState(c);
  loadFunctions(c, [
    'decodePacked2',
    'secondarySourceIngame',
    'keywordPlanContext',
    'closeSecondary',
    'secondaryCloseReason',
    'openSecondary',
    'currentOverviewPreview',
    'resolveSecondaryReturn',
    'resetOverviewPresentation',
    'overviewPresentationOnKeyboardTabChange',
  ]);
  return { c, menu, session };
}

test('ROP1-B312 (S12-03): closing the keyword list on category 1 resets the preview to category 0', () => {
  const { c, menu } = makePreviewHost();
  menu.open(2);
  assert.equal(c.openSecondary('keyword', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  assert.equal(c.secondary.leaf.category, 0);
  // Drive the production category move to the second category (right / -4).
  const moved = keywordKey(c.secondary.leaf, -4, { keywordStates: c.decodePacked2(c.session.snapshot().switches.keywords, 80), catalogs, packId: 1 });
  c.secondary.leaf = restampState(moved.state, c.secondary.owner);
  assert.equal(c.secondary.leaf.category, 1);
  // CLR back to the overview (KeywordMenu_KeyPressedInTab -16 -> secondaryCloseReason).
  c.secondaryCloseReason('notebook-overview');
  assert.equal(c.secondary, null);
  assert.deepEqual(c.overviewPresentation.keyword, { category: 0, selectedIndex: 0, page: 0, enabledIds: null });
  // Preview now shows the first category; OK opens exactly that.
  const preview = c.currentOverviewPreview(2, c.session.snapshot());
  assert.equal(preview.category, 0);
  assert.equal(preview.selectedIndex, 0);
  assert.equal(preview.page, 0);
  assert.equal(c.openSecondary('keyword', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  assert.equal(c.secondary.leaf.category, preview.category);
  assert.equal(c.secondary.leaf.selectedIndex, preview.selectedIndex);
  assert.deepEqual([...c.secondary.leaf.enabledIds], [...preview.enabledIds]);
});

test('ROP1-B312 (S12-03): closing the character list on page 2 resets the preview to page 1', () => {
  const { c, menu } = makePreviewHost();
  menu.open(1);
  assert.equal(c.openSecondary('char', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  // Move to the second page (selected index 5) through the production keys.
  for (let i = 0; i < 5; i += 1) {
    const stepped = characterListKey(c.secondary.leaf, -2);
    c.secondary.leaf = restampState(stepped.state, c.secondary.owner);
  }
  assert.equal(c.secondary.leaf.selectedIndex, 5);
  assert.equal(c.secondary.leaf.page, 1);
  c.secondaryCloseReason('notebook-overview');
  assert.equal(c.secondary, null);
  assert.deepEqual(c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
  const preview = c.currentOverviewPreview(1, c.session.snapshot());
  assert.equal(preview.page, 0);
  assert.equal(preview.selectedIndex, 0);
  assert.equal(c.openSecondary('char', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  assert.equal(c.secondary.leaf.selectedIndex, preview.selectedIndex);
  assert.equal(c.secondary.leaf.page, preview.page);
});
