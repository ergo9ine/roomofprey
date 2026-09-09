import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { insertItem, setSwitchChar } from '../src/game/state.js';
import {
  loadCatalogs,
  getProfileName,
  getProfileSex,
  getProfileSkill,
  getItemName,
  getItemDsc,
} from '../src/resources/catalogs.js';
import {
  pickUseSlot,
  inspectItem,
  armCombineSlot,
  combineItems,
  disassembleItem,
  openTransferSlot,
  transferItemTo,
  clearMenuTuple,
  unlockedCharacters,
} from '../src/game/player-actions.js';
import {
  createNativeMenu,
  resolveMenuAction,
  menuQueueEntryValid,
  choiceTabAvailable,
  slotAt,
  popupAt,
  inCancel,
  overviewTabAt,
  inOverviewContent,
} from '../src/ui/native-menu.js';
import { describeNativeMenuDraw, validateNativeMenuAssets } from '../src/render/native-menu.js';
import {
  COLOR_CHAR_STATE2,
  buildCharacterRows,
  buildKeywordEnabledIds,
  createCharacterList,
  createKeywordMenu,
  createMenuOwner,
  advanceOwner,
  restampState,
} from '../src/ui/native-secondary-menu.js';
import {
  buildCharacterOverviewOps,
  buildKeywordOverviewOps,
  buildOptionsOverviewOps,
  captureCharLeafForOverview,
  initOverviewPresentation,
  overviewFullInitialize,
  validateOverviewArt,
} from '../src/render/native-menu-overview.js';
import { fnSource, installHostInputState, loadFunctions } from './helpers/host-input-source.js';

const ROOT = resolve(import.meta.dirname, '..');
const readJson = (name) => JSON.parse(readFileSync(resolve(ROOT, `public/assets/${name}.json`), 'utf8'));
const mapsJson = readJson('maps');
const spritesJson = readJson('sprites');
const catalogs = loadCatalogs(readJson('catalogs'));
const HOSPITAL_ACTIVE_ROWS = [2, 6, 9, 13, 15, 19];
const EXPECTED_HOSPITAL_ROSTER = [0, 2, 6, 9, 13, 15, 19];

function makeHospitalHost(items = [12, 9, 10]) {
  const session = new GameSession({ mapsJson, spritesJson });
  for (const item of items) insertItem(session.game, item);
  // Map 3 function 12 offset 201 writes row 0 = 2 while [2,6,9,13,15,19] stay state 1.
  setSwitchChar(session.game, 0, 2);
  for (const row of HOSPITAL_ACTIVE_ROWS) setSwitchChar(session.game, row, 1);

  const c = vm.createContext({});
  const notices = [];
  const menu = createNativeMenu({
    isPack1: () => true,
    getSnapshot: () => session.snapshot(),
    getTransferRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    transferDraft: () => c.transferDraft,
    allowIngredientReselect: () => true,
  });

  const groups = {};
  for (const [group, count] of [
    ['s/RMNO', 12], ['p/RMGM', 16], ['p/RMNI', 16], ['p/RMNT', 16],
    ['p/RMI', 80], ['p/RMGC', 24], ['p/RMKW', 80], ['c/RPT1', 16],
  ]) {
    groups[group] = Array.from({ length: count }, (_, child) => ({
      url: `${group}:${child}`,
      format: 'stub',
    }));
  }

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
    secondaryLayer: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastSnap: session.snapshot(),
    lastPanelSig: null,
    lastPreflightFailure: null,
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
    MENU_IMAGE_LOAD_CONCURRENCY: 8,
    overviewPresentation: initOverviewPresentation(),
    nativeMenuLayer: { setAttribute() {}, querySelector: () => null },
    document: { activeElement: null },
    gate: { isCurrent: (token) => token === c.request },
    minimapController: { isOpen: () => false },
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    nativeTitleReturnOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    OpeningHaltError: class extends Error {},
    GameHaltError: class extends Error {},
    pauseWithBoundary: (err) => { throw err; },
    ensureSecondaryLayer: () => null,
    retireAcquireMount() {},
    syncPlacedBank() {},
    focusCanvas() {},
    focusSecondaryLeaf() {},
    syncSecondaryLayer() {},
    isRoomIdle: () => true,
    audioOwner: { markNativeRoomReturn() {} },
    timerRun: { running: false, remainingMs: 0 },
    lastMenuTick: 1000,
    MENU_CADENCE_MS: 50,
    gameTickMs: 55,
    Date: { now: () => 1000 },
    gameTouchClock: () => 1000,
    notify: (msg) => notices.push(msg),
    notifyPreflightFailure: (msg) => notices.push(msg),
    syncChrome() {},
    menuUiText: (_id, fallback) => fallback,
    menuTransferDisabled: () => menu.isTransferLatched() || unlockedCharacters(session.snapshot(), catalogs).length === 0,
    menuRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    currentProfileSafe: () => ({ options: [1, 1, 1, 1, 1], endings: [] }),
    sanitizeOptionValues: (v) => v ?? [1, 1, 1, 1, 1],
    unionEndingBytes: () => [],
    liveVmEndingBytes: () => [],
    secondaryRtcm: () => Array(15).fill(''),
    childItems: (name) => groups[name] ?? [],
    sprites: { get: () => ({ stub: true }) },
    directionParts: () => Array(81).fill({ stub: true }),
    renderer: {
      font: {},
      invalidate() {},
      present() {},
      loadImage: async (url) => ({ url, w: 16, h: 16 }),
    },
    pickUseSlot,
    inspectItem,
    armCombineSlot,
    combineItems,
    disassembleItem,
    openTransferSlot,
    transferItemTo,
    clearMenuTuple,
    unlockedCharacters,
    getProfileName,
    getProfileSex,
    getProfileSkill,
    getItemName,
    getItemDsc,
    resolveMenuAction,
    menuQueueEntryValid,
    choiceTabAvailable,
    slotAt,
    popupAt,
    inCancel,
    overviewTabAt,
    inOverviewContent,
    describeNativeMenuDraw,
    validateNativeMenuAssets,
    buildCharacterRows,
    buildKeywordEnabledIds,
    createCharacterList,
    createKeywordMenu,
    createMenuOwner,
    advanceOwner,
    restampState,
    buildCharacterOverviewOps,
    buildKeywordOverviewOps,
    buildOptionsOverviewOps,
    captureCharLeafForOverview,
    initOverviewPresentation,
    overviewFullInitialize,
    validateOverviewArt,
    describeCommonNoticeDraw: ({ text, width }) => ({ text, width }),
    describeAcquisitionDraw: (m) => m,
    getUiText: (_cat, id) => String(id),
  });

  installHostInputState(c);
  loadFunctions(c, [
    'createPaintOwner',
    'runAction',
    'takeOwnedAction',
    'runItemMenuEffectAction',
    'runCharSelTransferAction',
    'decodePacked2',
    'secondarySourceIngame',
    'keywordPlanContext',
    'closeSecondary',
    'openSecondary',
    'resetOverviewPresentation',
    'currentOverviewPreview',
    'overviewMenuOwnsPoint',
    'overviewPointPaintTab',
    'resolveNativeMenuAssets',
    'loadMenuImagesBounded',
    'preflightMenuComposition',
    'setMenuAcquireQueue',
    'ackMenuAcquire',
    'requestMenuPaint',
    'clearMenuDrafts',
    'closeNativeMenu',
    'applyMenuUseSlot',
    'handleMenuEffect',
    'itemMenuOwnsPoint',
    'charSelOwnsPoint',
    'handleNativeMenuPointer',
  ]);
  c.paintOwner = c.createPaintOwner();

  return { c, menu, session, notices };
}

// setSelectItemIndex 0x4b900..0x4b904 -> getCountEnableChar(0) 0x3b6b4 overwrites
// _enAbledCharIdx 0x8bd94 with state-1 rows without clearing its tail or _charMenu count.
// ItemPopupList_select disassemble 0x4b7dc -> processItemDisAsm 0x4b67c leaves it corrupt,
// and CharMenu_OnMsgOpen(1) 0x2f9b8 runs only closeMenu 0x51564.
test('Approved ROP1-B114 (S11-02, round 10) native ARM: APK item popup + disassemble corrupts _enAbledCharIdx', () => {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const out = JSON.parse(
    execFileSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/s11-02-char-list-native.py'], {
      env,
      encoding: 'utf8',
      timeout: 60000,
      windowsHide: true,
    }),
  );

  assert.deepEqual(out.initialArray, EXPECTED_HOSPITAL_ROSTER);
  assert.deepEqual(out.initialDrawn, EXPECTED_HOSPITAL_ROSTER);
  assert.deepEqual(out.afterPopupArray, [2, 6, 9, 13, 15, 19, 19]);
  assert.deepEqual(out.afterDisasmArray, [2, 6, 9, 13, 15, 19, 19]);
  assert.deepEqual(out.corruptOverviewPage0, [2, 6, 9, 13, 15]);
  assert.deepEqual(out.corruptLeafAll, [2, 6, 9, 13, 15, 19, 19]);
  assert.deepEqual(out.repairedAfterPopupClr, EXPECTED_HOSPITAL_ROSTER);
});

test('Approved ROP1-B114 (S11-02, round 10) port: disassemble and combine keep state-2 row 0 and never duplicate tail row 19', async () => {
  const h = makeHospitalHost([12, 9, 10]);
  h.menu.open(0);
  h.c.handleMenuEffect(h.menu.confirm()); // enter bag

  // 1. Attempt to disassemble retained wrench 12 (slot 0) -> 분해불가능
  h.c.handleMenuEffect(h.menu.confirm()); // open popup -> consults transfer recipients only for latch
  assert.equal(h.menu.isTransferLatched(), false);
  assert.deepEqual(
    unlockedCharacters(h.session.snapshot(), catalogs).map((r) => r.row),
    HOSPITAL_ACTIVE_ROWS,
  );
  h.menu.touchPopup(2); // select 분해
  h.c.handleMenuEffect(h.menu.confirm()); // execute disassembleItem -> 분해불가능 notice
  assert.equal(h.menu.snapshot().notice, '분해불가능');
  h.c.handleMenuEffect(h.menu.confirm()); // dismiss notice
  h.c.handleMenuEffect(h.menu.cancel()); // CLR out of bag to overview
  h.c.handleNativeMenuPointer({ x: 20, y: 124 }); // select character tab by pointer (no Initialize)
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.menu.snapshot().leaf, false);

  const page0Preview = h.c.currentOverviewPreview(1, h.session.snapshot());
  const expectedRows = buildCharacterRows(
    h.c.decodePacked2(h.session.snapshot().switches.char, 25),
    catalogs,
  );
  assert.deepEqual(expectedRows.map((r) => r.row), EXPECTED_HOSPITAL_ROSTER);
  assert.equal(page0Preview.ops[0].text, expectedRows[0].name);
  assert.deepEqual(page0Preview.ops[0].color, COLOR_CHAR_STATE2);

  const preflight = await h.c.preflightMenuComposition(h.c.request, h.menu.snapshot());
  assert.equal(preflight.status, 'ready');
  assert.equal(preflight.prepared.overview.preview.ops[0].text, expectedRows[0].name);
  assert.deepEqual(preflight.prepared.overview.preview.ops[0].color, COLOR_CHAR_STATE2);

  // Page 1 preview shows [15, 19] with no duplicated 19.
  const page1Leaf = createCharacterList({ rows: expectedRows, selectedIndex: 5 });
  h.c.overviewPresentation = captureCharLeafForOverview(h.c.overviewPresentation, page1Leaf);
  const page1Preview = h.c.currentOverviewPreview(1, h.session.snapshot());
  const page1Names = page1Preview.ops
    .filter((op) => op.op === 'text' && op.x === 68)
    .map((op) => op.text);
  assert.deepEqual(page1Names, [expectedRows[5].name, expectedRows[6].name]);

  // Entering character leaf via handleMenuEffect(confirm()) -> openSecondary('char') also builds all 7 rows.
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.c.secondary?.kind, 'char');
  assert.deepEqual(h.c.secondary.leaf.rows.map((r) => r.row), EXPECTED_HOSPITAL_ROSTER);
  h.c.closeSecondary();

  // 2. Combine items 9 + 10 -> 11 (RDI2 recipe 2) also leaves character list intact.
  h.c.handleNativeMenuPointer({ x: 20, y: 100 }); // select bag tab by pointer
  h.c.handleMenuEffect(h.menu.confirm()); // enter bag
  h.menu.touchSlot(1); // select slot 1 (item 9)
  h.c.handleMenuEffect(h.menu.confirm()); // open popup
  h.menu.touchPopup(1); // select 조합
  h.c.handleMenuEffect(h.menu.confirm()); // arm combine
  h.c.handleMenuEffect(h.menu.confirm()); // dismiss combine-instruction
  h.menu.touchSlot(2); // select slot 2 (item 10)
  h.c.handleMenuEffect(h.menu.touchSlot(2)); // confirm combine 9 + 10 -> 11
  assert.equal(h.c.menuAcquireQueue[0]?.itemId, 11);
  h.c.ackMenuAcquire();
  h.c.handleMenuEffect(h.menu.cancel()); // CLR to overview
  h.c.handleNativeMenuPointer({ x: 20, y: 124 }); // pointer to character tab

  h.c.overviewPresentation = initOverviewPresentation();
  const afterCombinePreview = h.c.currentOverviewPreview(1, h.session.snapshot());
  assert.equal(afterCombinePreview.ops[0].text, expectedRows[0].name);
  assert.deepEqual(afterCombinePreview.ops[0].color, COLOR_CHAR_STATE2);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.deepEqual(h.c.secondary.leaf.rows.map((r) => r.row), EXPECTED_HOSPITAL_ROSTER);
});

test('Approved ROP1-B114 (S11-02, round 10): approval markers document all port sites while keeping pack-2 menu intact', () => {
  const nativeMenuSource = readFileSync(resolve(ROOT, 'src/ui/native-menu.js'), 'utf8');
  const openSecondarySource = fnSource('openSecondary');
  const preflightSource = fnSource('preflightMenuComposition');
  const previewSource = fnSource('currentOverviewPreview');
  const rop2MenuSource = readFileSync(resolve(ROOT, 'src/ui/rop2/menu.js'), 'utf8');

  const marker = /Approved ROP1-B114 \(S11-02, round 10\)/;
  assert.match(nativeMenuSource, marker, 'src/ui/native-menu.js marks Approved ROP1-B114 (S11-02, round 10)');
  assert.match(openSecondarySource, marker, 'openSecondary marks Approved ROP1-B114 (S11-02, round 10)');
  assert.match(preflightSource, marker, 'preflightMenuComposition marks Approved ROP1-B114 (S11-02, round 10)');
  assert.match(previewSource, marker, 'currentOverviewPreview marks Approved ROP1-B114 (S11-02, round 10)');
  assert.doesNotMatch(rop2MenuSource, marker, 'pack-2 menu stays untouched');
});
