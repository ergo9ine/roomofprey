import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { insertItem, setSwitchChar, setSwitchKeyword } from '../src/game/state.js';
import { loadCatalogs, getProfileName } from '../src/resources/catalogs.js';
import {
  pickUseSlot,
  inspectItem,
  openTransferSlot,
  transferItemTo,
  clearMenuTuple,
  discardPopupArmedTuple,
  restorePopupArmedTuple,
  savePopupArmedTuple,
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
import { describeNativeMenuDraw } from '../src/render/native-menu.js';
import {
  buildCharacterRows,
  buildKeywordEnabledIds,
  createCharacterList,
  createKeywordMenu,
  scrollBarHalfRects,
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
  readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'),
);
const mapsJson = readJson('maps');
const spritesJson = readJson('sprites');
const catalogs = loadCatalogs(readJson('catalogs'));
const FIRST_ROOM_ROSTER = [0, 2, 6, 9, 13, 15, 19];

function makeCancelPreviewHost({ packId = 1, roster = FIRST_ROOM_ROSTER } = {}) {
  const session = new GameSession({ mapsJson, spritesJson });
  insertItem(session.game, 0); // pin0 in first room
  for (const row of roster) setSwitchChar(session.game, row, 1);
  for (const kwId of [0, 1, 4, 5]) setSwitchKeyword(session.game, kwId, 2);

  const c = vm.createContext({});
  const menu = createNativeMenu({
    isPack1: () => packId === 1,
    getSnapshot: () => session.snapshot(),
    getTransferRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    transferDraft: () => c.transferDraft,
    allowIngredientReselect: () => packId === 1,
  });

  Object.assign(c, {
    GAME_PACK: { id: packId },
    session: packId === 1 ? session : new Proxy(session, {
      get(target, prop, receiver) {
        if (prop === 'gamePack') return { id: packId };
        return Reflect.get(target, prop, receiver);
      },
    }),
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
    focusCanvas() {},
    isRoomIdle: () => true,
    audioOwner: { markNativeRoomReturn() {} },
    timerRun: { running: false, remainingMs: 0 },
    lastMenuTick: 1000,
    MENU_CADENCE_MS: 50,
    gameTickMs: 55,
    Date: { now: () => 1000 },
    gameTouchClock: () => 1000,
    notify() {},
    syncChrome() {},
    menuUiText: (_id, fallback) => fallback,
    menuTransferDisabled: () => menu.isTransferLatched() || unlockedCharacters(session.snapshot(), catalogs).length === 0,
    menuRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    pickUseSlot,
    inspectItem,
    openTransferSlot,
    transferItemTo,
    clearMenuTuple,
    discardPopupArmedTuple,
    restorePopupArmedTuple,
    savePopupArmedTuple,
    getProfileName,
    resolveMenuAction,
    menuQueueEntryValid,
    choiceTabAvailable,
    slotAt,
    popupAt,
    inCancel,
    overviewTabAt,
    inOverviewContent,
    scrollBarHalfRects,
    describeNativeMenuDraw,
    buildCharacterRows,
    buildKeywordEnabledIds,
    buildCharacterOverviewOps,
    buildKeywordOverviewOps,
    buildOptionsOverviewOps,
    captureCharLeafForOverview,
    captureKeywordLeafForOverview,
    initOverviewPresentation,
    overviewFullInitialize,
    overviewKeyboardTabChange,
    sanitizeOptionValues: (v) => v ?? [1, 1, 1, 1, 1],
    currentProfileSafe: () => ({ options: [1, 1, 1, 1, 1] }),
    secondaryRtcm: () => Array(15).fill(''),
    commitSecondaryRenderPoint() {},
    renderGame() {},
    paintNativeMenu() {},
    renderer: {
      invalidate() {},
      present() {},
    },
  });

  installHostInputState(c);
  loadFunctions(c, [
    'createPaintOwner',
    'runAction',
    'takeOwnedAction',
    'runItemMenuEffectAction',
    'runCharSelTransferAction',
    'decodePacked2',
    'keywordPlanContext',
    'closeSecondary',
    'resetOverviewPresentation',
    'currentOverviewPreview',
    'stampMenuPaintIdentity',
    'requestMenuPaint',
    'clearMenuDrafts',
    'closeNativeMenu',
    'applyMenuUseSlot',
    'handleMenuEffect',
    'itemMenuOwnsPoint',
    'queueItemMenuPoint',
    'itemMenuRenderPoint',
    'itemMenuAcquireAfterPoint',
    'charSelOwnsPoint',
    'queueCharSelPoint',
    'charSelRenderPoint',
    'handleNativeMenuPointer',
    'commitMenuComposition',
  ]);
  c.paintOwner = c.createPaintOwner();

  function retainPage1AndCategory2() {
    const snap = session.snapshot();
    const charRows = buildCharacterRows(c.decodePacked2(snap.switches.char, 25), catalogs);
    const charLeaf = createCharacterList({
      rows: charRows,
      selectedIndex: Math.min(6, Math.max(0, charRows.length - 1)),
    });
    const kwLeaf = createKeywordMenu({
      keywordStates: c.decodePacked2(snap.switches.keywords, 80),
      catalogs,
      packId,
      category: 2,
      focus: 'category',
      selectedIndex: 0,
    });
    c.overviewPresentation = captureKeywordLeafForOverview(
      captureCharLeafForOverview(initOverviewPresentation(), charLeaf),
      kwLeaf,
    );
    if (packId === 1) {
      menu.keywordEnabledSlots = kwLeaf.enabledSlots;
      menu.keywordCategory = 2;
    }
  }

  function renderPointCommit() {
    const snap = menu.snapshot();
    const recipients = unlockedCharacters(session.snapshot(), catalogs);
    const charRows = buildCharacterRows(c.decodePacked2(session.snapshot().switches.char, 25), catalogs);
    const prepared = {
      epoch: snap.epoch,
      rev: snap.rev,
      tab: snap.tab,
      acquireGen: c.menuAcquireGen,
      acquireHead: null,
      acquire: null,
      secondary: c.secondary,
      notice: null,
      ops: describeNativeMenuDraw(snap, session.snapshot(), catalogs, {
        mergeFirst: c.armedCombineSlot,
        transferOpen: c.transferDraft !== null,
        transferList: recipients,
        transferDisabled: c.menuTransferDisabled(),
      }),
      assets: {
        transferEntries: recipients,
        charSelCancelEntries: charRows,
      },
      texts: {},
    };
    assert.equal(c.paintOwner.begin(c.request), true);
    try {
      return c.commitMenuComposition(prepared, c.request, true);
    } finally {
      c.paintOwner.finish(c.request);
    }
  }

  return { c, menu, session, retainPage1AndCategory2, renderPointCommit };
}

// ItemPopupList_keyPressed CLR 0x4b898..0x4b8a0 -> CharMenu_init(1,0),
// ItemPopupList_select transfer 0x4b80c..0x4b814 -> CharMenu_init(0,0),
// and CharSelMenu_KeyPressed CLR 0x2fbb8..0x2fbc0 -> CharMenu_init(1,0)
// all reset _charMenu selection/page to 0 (closeMenu 0x51564) while leaving
// KeywordMenu category untouched.
test('S11-03 native ARM: popup CLR, transfer entry and transfer CLR reset CharMenu page without resetting KeywordMenu', () => {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const out = JSON.parse(
    execFileSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/s11-03-cancel-preview-native.py'], {
      env,
      encoding: 'utf8',
      timeout: 60000,
      windowsHide: true,
    }),
  );

  assert.equal(out.transferOpenedSel, 0);
  assert.equal(out.transferMovedSel, 6);
  for (const key of ['popupClrKey', 'popupClrTouch', 'transferClrKey', 'transferClrTouch']) {
    assert.deepEqual(out[key], {
      charSel: 0,
      charPage: 0,
      kwCategory: 2,
      overviewRows: [0, 2, 6, 9, 13],
    }, key);
  }
  assert.deepEqual(out.bagClrOnly, {
    charSel: 6,
    charPage: 1,
    kwCategory: 2,
    overviewRows: [15, 19],
  });
});

test('S11-03 port: popup cancel, transfer entry and transfer cancel reset character preview page while keeping keyword preview', () => {
  // 1. Item-popup cancel by keyboard CLR (close-popup)
  {
    const h = makeCancelPreviewHost();
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm()); // enter bag
    h.c.handleMenuEffect(h.menu.confirm()); // open popup
    assert.equal(h.menu.snapshot().popupOpen, true);

    h.c.handleMenuEffect(h.menu.cancel()); // close-popup
    assert.equal(h.menu.snapshot().popupOpen, false);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);
    assert.equal(h.menu.keywordCategory, 2);

    h.c.handleMenuEffect(h.menu.cancel()); // CLR out of bag to overview
    h.c.handleNativeMenuPointer({ x: 20, y: 124 }); // pointer to character tab
    const charPreview = h.c.currentOverviewPreview(1, h.session.snapshot());
    const rows = buildCharacterRows(h.c.decodePacked2(h.session.snapshot().switches.char, 25), catalogs);
    assert.equal(charPreview.page, 0);
    assert.equal(charPreview.selectedIndex, 0);
    assert.equal(charPreview.ops[0].text, rows[0].name);
  }

  // 2. Item-popup cancel by queued canvas Cancel touch (213, 383)
  {
    const h = makeCancelPreviewHost();
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm()); // enter bag
    h.c.handleMenuEffect(h.menu.confirm()); // open popup

    assert.equal(h.c.queueItemMenuPoint({ x: 213, y: 383 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.equal(h.menu.snapshot().popupOpen, false);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);
  }

  // 3. Transfer entry (openTransferSlot) and transfer cancel by keyboard CLR
  {
    const h = makeCancelPreviewHost();
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm()); // enter bag
    h.c.handleMenuEffect(h.menu.confirm()); // open popup
    h.menu.touchPopup(3);
    h.c.handleMenuEffect(h.menu.confirm()); // openTransferSlot -> CharMenu_init(0,0)

    assert.notEqual(h.c.transferDraft, null);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    // Even if overviewPresentation.char had non-zero selection before transfer cancel,
    // CharSelMenu CLR (case 'retain') resets char preview to 0. Approved
    // ROP1-B166 (S12-02): the picker found the cleared tuple (no 사용 armed
    // in this run), so the cancel restores [-1,-1,-1] instead of the APK's
    // half-written [0, 0, -1].
    const rows = buildCharacterRows(h.c.decodePacked2(h.session.snapshot().switches.char, 25), catalogs);
    h.c.overviewPresentation = captureCharLeafForOverview(
      h.c.overviewPresentation,
      createCharacterList({ rows, selectedIndex: 6 }),
    );
    for (let i = 0; i < 6; i++) h.menu.move('down');
    assert.equal(h.menu.snapshot().transferPage, 1);

    h.c.handleMenuEffect(h.menu.cancel()); // transfer-cancel -> CharMenu_init(1,0)
    assert.equal(h.c.transferDraft, null);
    assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    h.c.handleMenuEffect(h.menu.cancel()); // bag CLR -> overview
    h.c.handleNativeMenuPointer({ x: 20, y: 124 }); // pointer to character tab
    const charPreview = h.c.currentOverviewPreview(1, h.session.snapshot());
    assert.equal(charPreview.page, 0);
    assert.equal(charPreview.ops[0].text, rows[0].name);
  }

  // 4. Transfer cancel by queued canvas Cancel touch (213, 383)
  {
    const h = makeCancelPreviewHost();
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.handleMenuEffect(h.menu.confirm());
    h.menu.touchPopup(3);
    h.c.handleMenuEffect(h.menu.confirm());

    const rows = buildCharacterRows(h.c.decodePacked2(h.session.snapshot().switches.char, 25), catalogs);
    h.c.overviewPresentation = captureCharLeafForOverview(
      h.c.overviewPresentation,
      createCharacterList({ rows, selectedIndex: 6 }),
    );
    assert.equal(h.c.queueCharSelPoint({ x: 213, y: 383 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.equal(h.c.transferDraft, null);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);
  }

  // 5. Ordinary bag CLR without opening popup/transfer still retains page 1.
  {
    const h = makeCancelPreviewHost();
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm()); // enter bag
    h.c.handleMenuEffect(h.menu.cancel()); // to-overview (no popup/transfer)
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 6, page: 1 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);
  }

  // 6. Packs 2-6 stay unchanged.
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = makeCancelPreviewHost({ packId });
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.handleMenuEffect(h.menu.cancel());
    assert.equal(h.c.overviewPresentation.char.selectedIndex, 6, `pack ${packId}`);
  }
});
