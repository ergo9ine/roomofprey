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
  unlockedCharacters,
} from '../src/game/player-actions.js';
import {
  createNativeMenu,
  mountNativeMenuLayer,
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

function makeBagPreviewHost({ packId = 1 } = {}) {
  const session = new GameSession({ mapsJson, spritesJson });
  insertItem(session.game, 0); // pin0 in first room
  for (const row of FIRST_ROOM_ROSTER) setSwitchChar(session.game, row, 1);
  for (const kwId of [0, 1, 4, 5]) setSwitchKeyword(session.game, kwId, 2);

  const c = vm.createContext({});
  const draws = [];
  const notices = [];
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
    notify: (msg) => notices.push(msg),
    syncChrome() {},
    menuUiText: (_id, fallback) => fallback,
    menuTransferDisabled: () => menu.isTransferLatched() || unlockedCharacters(session.snapshot(), catalogs).length === 0,
    menuRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    pickUseSlot,
    inspectItem,
    openTransferSlot,
    transferItemTo,
    clearMenuTuple,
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
    paintNativeMenu: (_renderer, ops, _assets, _texts, opts) => {
      draws.push({ part: opts?.part ?? 'all', ops });
    },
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
    'overviewPresentationOnKeyboardTabChange',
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

  function retainPriorVisits() {
    const snap = session.snapshot();
    const charRows = buildCharacterRows(c.decodePacked2(snap.switches.char, 25), catalogs);
    const charLeaf = createCharacterList({ rows: charRows, selectedIndex: 6 });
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
      c.secondary = {
        kind: 'keyword',
        phase: 'ingame',
        leaf: kwLeaf,
        owner: { detach() {} },
      };
      c.closeSecondary();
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

  return { c, menu, session, draws, notices, retainPriorVisits, renderPointCommit };
}

// ItemMenu_checkTouchPoint 0x4ac1c and CharMenu_checkTouchPoint 0x2f660 call
// GMenuFrame_checkPointGameMenuIcon 0x3b2c8; on a different icon (0x3b31c..0x3b34c)
// GMenuFrame_OnMsgGameMenu 0x3b2b8 runs GMenuFrame_Initialize 0x3b208:
// CharMenu_init(1,0) at 0x3b21c and KeywordMenu_init(0)/KeywordMenu_initTemp at
// 0x3b228..0x3b230 (writing _keyWordType = 0 at 0x4c004).
test('S11-01 native ARM: bag, merge and transfer icon switches run GMenuFrame_Initialize', () => {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const out = JSON.parse(
    execFileSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/s11-01-preview-exit-native.py'], {
      env,
      encoding: 'utf8',
      timeout: 60000,
      windowsHide: true,
    }),
  );

  assert.equal(out.overviewRetained.owner, 'overview');
  assert.equal(out.overviewRetained.tab, 0);
  assert.equal(out.overviewRetained.charSel, 6);
  assert.equal(out.overviewRetained.charPage, 1);
  assert.equal(out.overviewRetained.kwCategory % 10, 2);

  assert.equal(out.bagSameTab.owner, 'item');
  assert.equal(out.bagSameTab.charSel, 6);
  assert.equal(out.bagSameTab.kwCategory % 10, 2);

  assert.equal(out.popupBlocksIcon.owner, 'item');
  assert.equal(out.popupBlocksIcon.itemState, 1);
  assert.equal(out.popupBlocksIcon.charSel, 6);
  assert.equal(out.popupBlocksIcon.kwCategory % 10, 2);

  for (const [label, state, expectedTab] of [
    ['bagToKw', out.bagToKw, 2],
    ['mergeToChar', out.mergeToChar, 1],
    ['transferToKw', out.transferToKw, 2],
  ]) {
    assert.equal(state.owner, 'overview', label);
    assert.equal(state.tab, expectedTab, label);
    assert.equal(state.charSel, 0, `${label} resets _charMenu selection`);
    assert.equal(state.charPage, 0, `${label} resets _charMenu page`);
    assert.equal(state.kwCategory, 0, `${label} resets _keyWordType via KeywordMenu_initTemp`);
  }
});

test('S11-01 port: bag grid, merge selector and transfer chooser tab-icon exits reset character and keyword previews', () => {
  // 1. Bag grid queued canvas touch -> keyword icon (20, 145)
  {
    const h = makeBagPreviewHost();
    h.menu.open(1);
    h.retainPriorVisits();

    // Ordinary overview pointer switches (tab 1 -> tab 2 -> tab 0) retain previews.
    h.c.handleNativeMenuPointer({ x: 20, y: 145 });
    h.c.handleNativeMenuPointer({ x: 20, y: 100 });
    assert.equal(h.menu.snapshot().tab, 0);
    assert.equal(h.menu.snapshot().leaf, false);
    assert.equal(h.c.overviewPresentation.char.selectedIndex, 6);
    assert.equal(h.c.overviewPresentation.char.page, 1);
    assert.equal(h.c.overviewPresentation.keyword.category, 2);
    assert.equal(h.menu.keywordCategory, 2);

    // Confirm into the bag leaf.
    h.c.handleMenuEffect(h.menu.confirm());
    assert.equal(h.menu.snapshot().leaf, true);

    // Same-icon tap (bag icon 0 at 20, 100) stays inert and keeps previews.
    assert.equal(h.c.queueItemMenuPoint({ x: 20, y: 100 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.equal(h.menu.snapshot().leaf, true);
    assert.equal(h.c.overviewPresentation.char.selectedIndex, 6);
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    // Open popup: tab icons are bypassed while popup owns input (0x4ac14 -> 0x4ac4c).
    h.c.handleMenuEffect(h.menu.confirm());
    assert.equal(h.menu.snapshot().popupOpen, true);
    assert.equal(h.c.queueItemMenuPoint({ x: 20, y: 145 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.equal(h.menu.snapshot().popupOpen, true);
    assert.equal(h.menu.snapshot().tab, 0);
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    // Re-enter clean bag grid with retained previews and tap keyword icon (20, 145).
    h.menu.close(false);
    h.menu.open(0);
    h.retainPriorVisits();
    // Seed category-1 retained slots so Approved ROP1-B37 slot clearing is observable too.
    const cat1Leaf = createKeywordMenu({
      keywordStates: h.c.decodePacked2(h.session.snapshot().switches.keywords, 80),
      catalogs,
      packId: 1,
      category: 1,
      focus: 'grid',
    });
    h.menu.keywordEnabledSlots = cat1Leaf.enabledSlots;
    h.menu.keywordCategory = 2;
    assert.deepEqual(h.menu.keywordEnabledSlots.slice(0, 3), [4, 1, 0]);

    h.c.handleMenuEffect(h.menu.confirm());
    assert.equal(h.c.queueItemMenuPoint({ x: 20, y: 145 }), true);
    assert.equal(h.renderPointCommit(), 'painted');

    assert.equal(h.menu.snapshot().tab, 2);
    assert.equal(h.menu.snapshot().leaf, false);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.deepEqual(h.c.overviewPresentation.keyword, {
      category: 0,
      selectedIndex: 0,
      page: 0,
      enabledIds: null,
    });
    assert.equal(h.menu.keywordCategory, 0);
    assert.deepEqual([...h.menu.keywordEnabledSlots.slice(0, 3)], [5, 0, 0]);

    const snap = h.session.snapshot();
    const kwPreview = h.c.currentOverviewPreview(2, snap);
    assert.equal(kwPreview.category, 0);
    assert.equal(kwPreview.selectedIndex, 0);
    const charPreview = h.c.currentOverviewPreview(1, snap);
    assert.equal(charPreview.page, 0);
    assert.equal(charPreview.selectedIndex, 0);
  }

  // 2. Armed merge selector queued canvas touch -> character icon (20, 124)
  {
    const h = makeBagPreviewHost();
    h.menu.open(0);
    h.retainPriorVisits();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.armedCombineSlot = 0;
    h.menu.syncExternal({ mergeFirst: 0, transferOpen: false });

    assert.equal(h.c.queueItemMenuPoint({ x: 20, y: 124 }), true);
    assert.equal(h.renderPointCommit(), 'painted');

    assert.equal(h.menu.snapshot().tab, 1);
    assert.equal(h.menu.snapshot().leaf, false);
    assert.equal(h.c.armedCombineSlot, null);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 0);
    assert.equal(h.menu.keywordCategory, 0);
    assert.equal(h.c.currentOverviewPreview(1, h.session.snapshot()).page, 0);
  }

  // 3. Transfer chooser (CharSelMenu) queued canvas touch & DOM tab button -> keyword icon (20, 145)
  {
    const h = makeBagPreviewHost();
    h.menu.open(0);
    h.retainPriorVisits();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.handleMenuEffect(h.menu.confirm());
    h.menu.touchPopup(3);
    h.c.handleMenuEffect(h.menu.confirm());
    assert.notEqual(h.c.transferDraft, null);
    for (let i = 0; i < 6; i++) h.menu.move('down');
    assert.equal(h.menu.snapshot().transferPage, 1);
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    // Same icon (tab 0 at 20, 100) stays inert in CharSelMenu.
    assert.equal(h.c.queueCharSelPoint({ x: 20, y: 100 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.notEqual(h.c.transferDraft, null);
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    // Different icon (tab 2 at 20, 145) exits CharSelMenu to keyword overview and runs Initialize.
    assert.equal(h.c.queueCharSelPoint({ x: 20, y: 145 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.equal(h.c.transferDraft, null);
    assert.equal(h.menu.snapshot().tab, 2);
    assert.equal(h.menu.snapshot().leaf, false);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 0);
    assert.equal(h.menu.keywordCategory, 0);
    assert.equal(h.c.currentOverviewPreview(2, h.session.snapshot()).category, 0);
  }

  // 4. Mounted DOM accessible tab button from bag leaf routes through the same reset.
  {
    const h = makeBagPreviewHost();
    h.menu.open(0);
    h.retainPriorVisits();
    h.c.handleMenuEffect(h.menu.confirm());

    const buttons = [];
    const doc = {
      activeElement: null,
      createElement(tag) {
        const attrs = {};
        return {
          tagName: tag.toUpperCase(),
          style: {},
          disabled: false,
          textContent: '',
          children: [],
          setAttribute(k, v) { attrs[k] = v; },
          getAttribute(k) { return attrs[k]; },
          addEventListener(type, fn) { if (type === 'click') this.onclick = fn; },
          append(...nodes) { this.children.push(...nodes); },
          focus() {},
        };
      },
    };
    const container = {
      hidden: false,
      inert: false,
      children: [],
      setAttribute() {},
      removeAttribute() {},
      getAttribute() { return null; },
      replaceChildren() { this.children.length = 0; },
      append(node) { this.children.push(node); buttons.push(node); },
      querySelector() { return null; },
    };
    mountNativeMenuLayer(doc, container, h.menu.snapshot(), h.session.snapshot(), catalogs, {
      isTransfer: () => h.c.transferDraft !== null,
      onTab: (tab) => h.c.handleMenuEffect(h.menu.touchTab(tab)),
    });
    const kwTabBtn = buttons.find(
      (b) => b.getAttribute('data-menu-action') === 'tab' && b.getAttribute('data-tab') === '2',
    );
    assert.ok(kwTabBtn, 'bag leaf mounts tab 2 icon button');
    kwTabBtn.onclick({ detail: 0, preventDefault() {}, stopPropagation() {} });
    assert.equal(h.menu.snapshot().tab, 2);
    assert.equal(h.menu.snapshot().leaf, false);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 0);
    assert.equal(h.menu.keywordCategory, 0);
  }

  // 5. Non-pack-1 hosts keep their existing overviewPresentation untouched.
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = makeBagPreviewHost({ packId });
    h.menu.open(0);
    h.retainPriorVisits();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.handleMenuEffect(h.menu.touchTab(2));
    assert.equal(h.menu.snapshot().tab, 2);
    assert.equal(h.c.overviewPresentation.char.selectedIndex, 6, `pack ${packId}`);
    assert.equal(h.c.overviewPresentation.keyword.category, 2, `pack ${packId}`);
  }
});
