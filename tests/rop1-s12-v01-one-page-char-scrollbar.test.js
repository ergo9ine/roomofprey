// Approved ROP1-B105 (S12-V01, round 9):
// Native CharMenu_drawBg (0x2f738) loads _charMenu.pageCount at 0x2f8e0 and skips
// drawScrollBar(175, 117, pageCount, curPage, 88) (0x3aab8) when pageCount <= 1
// (cmp r3, #1 at 0x2f8e4; ble 0x2f910 at 0x2f8e8). CharSelMenu_Render (0x2fb68)
// shares CharMenu_drawBg(1) (0x2fb74). However, CharMenu_checkTouchPoint (0x2f604)
// unconditionally calls CharMenu_getScrollBarY (0x2f5e0) and
// MainFrame_checkScrollBar(175, 117, 88) (0x4de3c) at 0x2f66c..0x2f67c, dispatching
// -1 (UP) for inclusive (165, 107, 35, 54) and -2 (DOWN) for (165, 161, 35, 54)
// (0x4de48..0x4def0) to CharSelMenu_KeyPressed (0x2fb80) / CharMenu_KeyPressed (0x2fa00).
// Approved ROP1-B105 guards the scrollbar touch halves and DOM controls with
// pageCount > 1 (setPage(&_charMenu, 5) at 0x51788: > 5 entries), matching visibility
// while keeping keyboard UP/DOWN wrapping and multi-page scrollbar touch native.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { exprSource, loadFunctions } from './helpers/host-input-source.js';
import {
  NATIVE_MENU, createNativeMenu, mountNativeMenuLayer, resolveMenuAction, menuQueueEntryValid,
  slotPos, slotAt, popupAt, inCancel, overviewTabAt, inOverviewContent, choiceTabAvailable,
} from '../src/ui/native-menu.js';
import { describeNativeMenuDraw, validateNativeMenuAssets } from '../src/render/native-menu.js';
import {
  createMenuOwner, advanceOwner, restampState, isLiveFor,
  buildCharacterRows, createCharacterList, characterListKey, characterListTouch,
  createCharacterDetail, characterDetailKey, characterDetailTouch,
  mountCharacterList, mountCharacterDetail, scrollBarHalfRects,
} from '../src/ui/native-secondary-menu.js';
import {
  characterListPlan, characterDetailPlan, createRecordingAdapter, paintPlan,
} from '../src/render/native-secondary-menu.js';
import { loadCatalogs, getProfileName } from '../src/resources/catalogs.js';
import { insertItem, setSwitchChar } from '../src/game/state.js';
import {
  unlockedCharacters, openTransferSlot, transferItemTo, inspectItem, listInventory,
} from '../src/game/player-actions.js';

const root = resolve(import.meta.dirname, '..');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const noop = () => {};

function domWithRemoveListener() {
  const dom = menuDocument();
  const queryAllFrom = (root, selector) => {
    const attributes = [...selector.matchAll(/\[([^=]+)="([^"]+)"\]/g)];
    const results = [];
    const walk = (node) => {
      for (const child of node.children ?? []) {
        if (child.tagName === 'BUTTON' && attributes.every(([, key, value]) => child.attrs[key] === value)) {
          results.push(child);
        }
        walk(child);
      }
    };
    walk(root);
    return results;
  };
  const installQueries = (el) => {
    el.removeEventListener = (type, fn) => {
      el.listeners[type] = (el.listeners[type] ?? []).filter((cb) => cb !== fn);
    };
    el.querySelectorAll = (selector) => queryAllFrom(el, selector);
    el.querySelector = (selector) => queryAllFrom(el, selector)[0] ?? null;
    return el;
  };
  const rawCreate = dom.doc.createElement;
  dom.doc.createElement = (tag) => installQueries(rawCreate(tag));
  installQueries(dom.layer);
  return dom;
}

function makeCharSelHost(configureState) {
  const base = makeS05TouchHost({ pack: 1 });
  const { c, session } = base;
  configureState(session.game);
  const dom = domWithRemoveListener();
  const painted = [];
  const notices = [];
  Object.assign(c, {
    document: dom.doc,
    nativeMenuLayer: dom.layer,
    ensureNativeMenuLayer: () => dom.layer,
    catalogs,
    lastSnap: session.snapshot(),
    lastPanelSig: null,
    secondary: null,
    transferDraft: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    menuRepaintWanted: null,
    admittedCharSelRender: null,
    admittedItemMenuRender: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    MENU_CADENCE_MS: 50,
    gameTickMs: 55,
    lastMenuTick: 1000,
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    OpeningHaltError: class extends Error {},
    GameHaltError: class extends Error {},
    createNativeMenu,
    mountNativeMenuLayer,
    resolveMenuAction,
    menuQueueEntryValid,
    NATIVE_MENU,
    slotPos,
    slotAt,
    popupAt,
    inCancel,
    overviewTabAt,
    inOverviewContent,
    scrollBarHalfRects,
    describeNativeMenuDraw,
    validateNativeMenuAssets,
    unlockedCharacters,
    openTransferSlot,
    transferItemTo,
    inspectItem,
    listInventory,
    getProfileName,
    menuUiText: (_id, fallback) => fallback,
    commonNoticeFrame: () => ({ x: 80, y: 186, w: 80, h: 27 }),
    syncFrameErrorOwnership: noop,
    syncChrome: () => { c.lastSnap = session.snapshot(); c.syncNativeMenuLayer(); },
    notify: (msg) => { notices.push(msg); },
    pauseWithBoundary: (err) => { throw err; },
    closeSecondary: () => { c.secondary = null; },
    retireAcquireMount: noop,
    focusCanvas: noop,
    isRoomIdle: () => true,
    hasTypedTerminalPending: () => false,
    audioOwner: { markNativeRoomReturn: noop },
    paintNativeMenu: (_renderer, ops, _assets, _texts, opts) => {
      painted.push({ part: opts?.part ?? 'all', ops });
    },
    commitSecondaryRenderPoint: noop,
    itemMenuAcquireAfterPoint: () => null,
    renderer: { invalidate: noop, present: noop },
    canvas: { getBoundingClientRect: () => dom.layer.getBoundingClientRect() },
    console: { error: (err) => { throw err; } },
  });
  loadFunctions(c, [
    'createPaintOwner', 'runAction', 'takeOwnedAction', 'runItemMenuEffectAction',
    'menuRecipients', 'menuTransferDisabled', 'syncNativeMenuLayer', 'eventLogicalPoint',
    'overviewMenuOwnsPoint', 'queueOverviewMenuPoint',
    'itemMenuOwnsPoint', 'queueItemMenuPoint', 'itemMenuRenderPoint',
    'charSelOwnsPoint', 'queueCharSelPoint', 'charSelRenderPoint', 'runCharSelTransferAction',
    'handleNativeMenuPointer', 'handleMenuEffect', 'closeNativeMenu', 'clearMenuDrafts',
    'requestMenuPaint', 'stampMenuPaintIdentity', 'commitMenuComposition',
  ]);
  c.paintOwner = c.createPaintOwner();
  c.nativeMenu = vm.runInContext(exprSource('nativeMenu'), c);

  // Open notebook -> enter bag -> open slot 0 popup -> select & confirm transfer (popup index 3).
  c.nativeMenu.open(0);
  c.nativeMenu.confirm();
  c.handleMenuEffect(c.nativeMenu.touchSlot(0));
  c.handleMenuEffect(c.nativeMenu.touchPopup(3));
  c.handleMenuEffect(c.nativeMenu.touchPopup(3));
  c.syncChrome();

  const renderCharSel = (scheduled = true) => {
    const snap = c.nativeMenu.snapshot();
    const recips = c.menuRecipients();
    const ops = describeNativeMenuDraw(snap, session.snapshot(), catalogs, {
      transferOpen: c.transferDraft !== null,
      transferList: recips,
      transferDisabled: c.menuTransferDisabled(),
      mergeFirst: c.armedCombineSlot,
    });
    const prepared = {
      epoch: snap.epoch,
      rev: snap.rev,
      tab: snap.tab,
      acquireGen: c.menuAcquireGen,
      acquireHead: null,
      acquire: null,
      secondary: null,
      notice: null,
      ops,
      assets: { transferEntries: recips, charSelCancelEntries: recips },
      texts: {},
    };
    assert.equal(c.paintOwner.begin(c.request), true);
    try {
      return { outcome: c.commitMenuComposition(prepared, c.request, scheduled), initialOps: ops };
    } finally {
      c.paintOwner.finish(c.request);
      c.syncChrome();
    }
  };

  return { c, session, dom, painted, renderCharSel };
}

function makeCharMenuHost(charStates) {
  const c = vm.createContext({});
  const dom = domWithRemoveListener();
  const packed = Array(7).fill(0);
  for (let row = 0; row < 25; row++) {
    packed[row >> 2] |= (charStates[row] & 3) << (6 - 2 * (row & 3));
  }
  const session = {
    gamePack: { id: 1 },
    snapshot: () => ({ switches: { char: packed, keywords: Array(20).fill(0) } }),
  };
  const menu = createNativeMenu({ isPack1: () => true });
  menu.open(1);
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    screen: 'game',
    halt: false,
    session,
    lastSnap: session.snapshot(),
    catalogs,
    nativeMenu: menu,
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastPanelSig: null,
    request: 1,
    menuRepaintWanted: null,
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    pendingCharSelPoint: null,
    pendingOverviewMenuPoint: null,
    nativeMenuLayer: null,
    document: dom.doc,
    canvas: { getBoundingClientRect: () => dom.layer.getBoundingClientRect() },
    ensureSecondaryLayer: () => dom.layer,
    gate: { isCurrent: (token) => token === c.request },
    nativeTitleReturnOwnsInput: () => false,
    portraitChildCount: () => 8,
    itemMenuRenderPoint: () => null,
    paintNativeMenu: noop,
    secondaryCanvasAdapter: () => c.adapter,
    assertSecondaryArtReady: noop,
    unlockAudio: noop,
    notify: (msg) => { throw new Error(`unexpected notify: ${msg}`); },
    syncChrome: () => { c.syncSecondaryLayer(); },
    closeSecondary: () => {
      if (c.secondary) {
        c.secondary.owner.detach();
        c.secondary = null;
      }
      c.syncSecondaryLayer();
    },
    secondarySourceIngame: () => ({ charStates: [...charStates] }),
    createMenuOwner,
    advanceOwner,
    restampState,
    isLiveFor,
    choiceTabAvailable,
    buildCharacterRows,
    createCharacterList,
    characterListKey,
    characterListTouch,
    createCharacterDetail,
    characterDetailKey,
    characterDetailTouch,
    mountCharacterList,
    mountCharacterDetail,
    characterListPlan,
    characterDetailPlan,
    paintPlan,
    adapter: createRecordingAdapter(),
    renderer: { present: noop },
    console: { error: (err) => { throw err; } },
  });
  loadFunctions(c, [
    'openSecondary', 'secondarySignature', 'syncSecondaryLayer', 'eventLogicalPoint',
    'secondaryTouchAt', 'secondaryKey', 'secondaryKeyCode',
    'secondaryRenderPoint', 'commitSecondaryRenderPoint',
    'closeSecondaryDetail', 'runSecondaryEffect', 'openCharacterDetail',
    'buildSecondaryPlan', 'commitMenuComposition', 'stampMenuPaintIdentity',
    'requestMenuPaint', 'charSelRenderPoint', 'charSelOwnsPoint',
  ]);
  const renderLeaf = () => {
    const live = menu.snapshot();
    const prepared = {
      epoch: live.epoch,
      rev: live.rev,
      tab: live.tab,
      acquireGen: 0,
      acquireHead: null,
      acquire: null,
      secondary: c.secondary,
      notice: null,
      ops: null,
      assets: {},
      texts: {},
      secondaryPre: { status: 'ready', live: c.secondary?.owner, groups: {} },
    };
    return c.commitMenuComposition(prepared, c.request, true);
  };
  return { c, dom, renderLeaf };
}

test('ROP1-B105 (S12-V01): shipped map17 four-recipient CharSel omits scrollbar and ignores blank scrollbar-column touches', () => {
  // Replay shipped progression: _FILE_M_00 fn9 registers 8 living profiles;
  // map3 fn11 marks row0 dead; map12 fn20 marks row15 dead; map16 fn3 updates
  // profile4 from row9 to row10; map17 fn21 acquires hammer (item29); map17 fn14
  // marks rows 10 and 19 dead, leaving 4 living state-1 recipients.
  const h = makeCharSelHost((game) => {
    for (const row of [0, 2, 6, 9, 13, 15, 19, 23]) setSwitchChar(game, row, 1);
    setSwitchChar(game, 0, 2);
    setSwitchChar(game, 15, 2);
    setSwitchChar(game, 9, 0);
    setSwitchChar(game, 10, 1);
    setSwitchChar(game, 10, 2);
    setSwitchChar(game, 19, 2);
    insertItem(game, 29);
  });

  const recips = h.c.menuRecipients();
  assert.equal(recips.length, 4);
  assert.notEqual(h.c.transferDraft, null);
  assert.deepEqual(h.session.game.useData, [29, 0, -1]);

  // Touching every edge/center of native MainFrame_checkScrollBar(175, 117, 88) (0x4de3c)
  // upper rect (165,107,35,54) and lower rect (165,161,35,54) leaves selection at 0.
  for (const point of [
    { x: 175, y: 117 },
    { x: 165, y: 107 },
    { x: 200, y: 161 },
    { x: 175, y: 162 },
    { x: 200, y: 215 },
  ]) {
    assert.equal(h.c.queueCharSelPoint(point), true);
    const { outcome, initialOps } = h.renderCharSel(true);
    assert.equal(outcome, 'painted');
    assert.equal(initialOps.draws.some((d) => d.op === 'scrollbar'), false);
    assert.equal(h.c.nativeMenu.snapshot().transferPage, 0);
    assert.equal(h.c.nativeMenu.snapshot().transferSel, 0, `blank point (${point.x},${point.y}) must stay inert`);
    assert.notEqual(h.c.transferDraft, null);
    assert.deepEqual(h.session.game.useData, [29, 0, -1]);
  }

  // No scrollbar is drawn (CharMenu_drawBg 0x2f8e0..0x2f8e8) and no DOM scroll buttons mount.
  assert.equal(h.dom.layer.querySelectorAll('button[data-menu-action="transfer-row"]').length, 4);
  assert.equal(h.dom.layer.querySelector('button[data-menu-action="transfer-scroll-up"]'), null);
  assert.equal(h.dom.layer.querySelector('button[data-menu-action="transfer-scroll-down"]'), null);

  // Surrounding behaviour stays native: keyboard UP still wraps 0 -> 3 (CharSelMenu_KeyPressed 0x2fb80),
  // and touching recipient row 3 confirms the actor transfer.
  h.c.nativeMenu.move('up');
  assert.equal(h.c.nativeMenu.snapshot().transferSel, 3);
  assert.equal(h.c.queueCharSelPoint({ x: 110, y: 120 + 21 * 3 + 5 }), true);
  h.renderCharSel(true);
  assert.equal(h.c.nativeMenu.isOpen(), false);
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.session.game.useData[0], 29);
  assert.equal(h.session.game.useData[2], recips[3].profile);
});

test('ROP1-B105 (S12-V01): CharSel scrollbar touch and DOM mount activate strictly at >5 recipients (pageCount > 1)', () => {
  // Boundary 5 recipients -> pageCount === 1: inert.
  const five = makeCharSelHost((game) => {
    for (const row of [0, 2, 6, 9, 13]) setSwitchChar(game, row, 1);
    insertItem(game, 29);
  });
  assert.equal(five.c.menuRecipients().length, 5);
  assert.equal(five.c.queueCharSelPoint({ x: 175, y: 117 }), true);
  assert.equal(five.renderCharSel(true).initialOps.draws.some((d) => d.op === 'scrollbar'), false);
  assert.equal(five.c.nativeMenu.snapshot().transferSel, 0);
  assert.equal(five.c.queueCharSelPoint({ x: 175, y: 200 }), true);
  five.renderCharSel(true);
  assert.equal(five.c.nativeMenu.snapshot().transferSel, 0);
  assert.equal(five.dom.layer.querySelector('button[data-menu-action="transfer-scroll-up"]'), null);
  assert.equal(five.dom.layer.querySelector('button[data-menu-action="transfer-scroll-down"]'), null);

  // Boundary 6 recipients -> pageCount === 2: scrollbar draws, mounts, and steps 1 entry per half.
  const six = makeCharSelHost((game) => {
    for (const row of [0, 2, 6, 9, 13, 15]) setSwitchChar(game, row, 1);
    insertItem(game, 29);
  });
  assert.equal(six.c.menuRecipients().length, 6);
  assert.notEqual(six.dom.layer.querySelector('button[data-menu-action="transfer-scroll-up"]'), null);
  assert.notEqual(six.dom.layer.querySelector('button[data-menu-action="transfer-scroll-down"]'), null);
  // Approved ROP1-B136 (S08-01): strict upper bounds give the shared y=161
  // edge to the lower half, stepping 0 -> 1 (page 0, sel 1).
  assert.equal(six.c.queueCharSelPoint({ x: 175, y: 161 }), true);
  assert.equal(six.renderCharSel(true).initialOps.draws.some((d) => d.op === 'scrollbar'), true);
  assert.deepEqual([six.c.nativeMenu.snapshot().transferPage, six.c.nativeMenu.snapshot().transferSel], [0, 1]);
  // Lower half y=162 steps down 1 -> 2 (page 0, sel 2).
  assert.equal(six.c.queueCharSelPoint({ x: 175, y: 162 }), true);
  six.renderCharSel(true);
  assert.deepEqual([six.c.nativeMenu.snapshot().transferPage, six.c.nativeMenu.snapshot().transferSel], [0, 2]);
});

test('ROP1-B105 (S12-V01): notebook CharMenu leaf suppresses one-page scrollbar touch/mount and preserves two-page stepping', () => {
  for (const activeRows of [[0, 2, 6, 9], [0, 2, 6, 9, 13]]) {
    const states = Array(25).fill(0);
    activeRows.forEach((row, idx) => { states[row] = idx === 0 ? 2 : 1; });
    const h = makeCharMenuHost(states);
    assert.equal(h.c.openSecondary('char'), true);
    assert.equal(h.c.secondary.leaf.pageCount, 1);
    assert.equal(characterListPlan(h.c.secondary.leaf).ops.some((op) => op.op === 'scrollbar'), false);
    assert.equal(h.dom.layer.querySelector('[data-action="char-scroll-up"]'), null);
    assert.equal(h.dom.layer.querySelector('[data-action="char-scroll-down"]'), null);

    h.c.secondaryTouchAt(175, 117);
    assert.equal(h.renderLeaf(), 'painted');
    assert.equal(h.c.secondary.leaf.selectedIndex, 0);
    assert.equal(h.c.secondary.leaf.page, 0);

    h.c.secondaryTouchAt(175, 200);
    assert.equal(h.renderLeaf(), 'painted');
    assert.equal(h.c.secondary.leaf.selectedIndex, 0);
    assert.equal(h.c.secondary.leaf.page, 0);

    // Keyboard UP still wraps on 1-page lists with >1 entry (CharMenu_KeyPressed 0x2fa00..0x2fa3c).
    h.c.secondaryKey('up');
    assert.equal(h.c.secondary.leaf.selectedIndex, activeRows.length - 1);
  }

  // Two-page CharMenu (6 rows -> pageCount === 2) retains scrollbar draw, mount, and 1-step touch halves.
  const states6 = Array(25).fill(0);
  for (const row of [0, 2, 6, 9, 13, 15]) states6[row] = 1;
  const twoPage = makeCharMenuHost(states6);
  assert.equal(twoPage.c.openSecondary('char'), true);
  assert.equal(twoPage.c.secondary.leaf.pageCount, 2);
  assert.equal(characterListPlan(twoPage.c.secondary.leaf).ops.some((op) => op.op === 'scrollbar'), true);
  assert.notEqual(twoPage.dom.layer.querySelector('[data-action="char-scroll-up"]'), null);
  assert.notEqual(twoPage.dom.layer.querySelector('[data-action="char-scroll-down"]'), null);

  // Approved ROP1-B136 (S08-01): strict upper bounds give the shared y=161
  // edge to the lower half, stepping 0 -> 1 (page 0).
  twoPage.c.secondaryTouchAt(175, 161);
  assert.equal(twoPage.renderLeaf(), 'painted');
  assert.equal(twoPage.c.secondary.leaf.selectedIndex, 1);
  assert.equal(twoPage.c.secondary.leaf.page, 0);

  twoPage.c.secondaryTouchAt(175, 162);
  assert.equal(twoPage.renderLeaf(), 'painted');
  assert.equal(twoPage.c.secondary.leaf.selectedIndex, 2);
  assert.equal(twoPage.c.secondary.leaf.page, 0);
});
