/** S15-V02 round 2: the B56 dismiss report is modal on the title.
 *
 * Native GameData_LoadGame (0x3bcdc, UM_FileRead 0x5e60c at 0x3bd00, blt
 * 0x3bd08 to 0x3be20 storing map 105) falls back to the opening on a failed
 * read. Approved ROP1-B56 refuses that fallback and keeps the Continue
 * confirmation for a retry, reported once in the frame (dismiss-only). On the
 * title the report was not modal: Enter retried beneath it, a successful
 * retry loaded beneath a stale panel, and a rim tap cancelled the
 * confirmation. This drives the real titleContinueFlow, showFrameError, the
 * real document keydown owner, routeCanvasPointer, dispatchTitleTouch and
 * loadFromSlot: while the report is visible no read, title move or cancel
 * happens; closing then retrying loads with the panel hidden; a stale
 * dismiss retires on a successful load; a reload-mode error leaves title
 * focus alone.
 *
 * Reachability: a title screen with a saved checkpoint, then Continue while
 * localStorage.getItem throws.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { hostContext } from './helpers/s07-host.js';
import { listenerSource } from './helpers/host-input-source.js';
import { createProfile } from '../src/storage/profile.js';
import { decideCheckpointContinue, decideNoCheckpointContinue } from '../src/ui/native-title-transaction.js';
import { RUN_SLOT, slotKey } from '../src/storage/saves.js';
import { createNativeTitleMenu, keyForEvent, isNativeActivatableTarget, isEditingTarget } from '../src/ui/native-title-menu.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { frameErrorText } from '../src/ui/frame-shell.js';

function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
    focused: false,
    focus() { this.focused = true; },
    click() { this.listeners.click?.(); },
    addEventListener(kind, fn) { this.listeners[kind] = fn; },
    querySelector() { return null; },
    ...extra,
  };
}
function frameErrorDocument(active = null) {
  const text = stubElement();
  const retry = stubElement();
  const cont = stubElement({ hidden: true });
  const panel = stubElement({ hidden: true });
  panel.querySelector = (selector) => {
    if (selector === '[data-frame-error-text]') return text;
    if (selector === '[data-frame-error-retry]') return retry;
    if (selector === '[data-frame-error-continue]') return cont;
    return null;
  };
  const layer = { inert: false };
  const secondaryLayer = { inert: false };
  const titleLayer = { inert: false, contains: (node) => node === active };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    activeElement: active,
    getElementById(id) {
      if (id === 'frame-error') return panel;
      if (id === 'native-menu-layer') return layer;
      if (id === 'secondary-menu-layer') return secondaryLayer;
      if (id === 'title-layer') return titleLayer;
      return null;
    },
  };
  return { document, frameWrap, panel, text, retry, cont, layer, secondaryLayer, titleLayer };
}

const HOST_NAMES = ['nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue',
  'processNativeTitleContinue', 'titleContinueFlow', 'loadFromSlot',
  'showFrameError', 'hideFrameError', 'isFrameErrorVisible', 'frameErrorOwnsGameplay',
  'syncFrameErrorOwnership', 'frameErrorResaveDecision',
  'dispatchTitleKey', 'dispatchTitleTouch', 'routeCanvasPointer',
  'keyActionFor', 'isEditableKeyTarget', 'hostKeyDeliveryAllowed', 'pack1InputLive'];

function memoryStorage() {
  const data = new Map();
  return {
    data,
    reads: 0,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function fixture({ throwRead = true } = {}) {
  const storage = memoryStorage();
  storage.setItem(slotKey(RUN_SLOT), 'previewed-save-bytes');
  const notices = [];
  const openings = [];
  const dom = frameErrorDocument();
  const previousRun = { snapshot: () => ({ mapId: 19, clearCount: 1 }) };
  const checkpoint = Object.freeze({ slot: RUN_SLOT, raw: 'previewed-save-bytes', preview: Object.freeze({ route: 1 }) });
  const titleMenu = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: { mapTitle: 'fixture title', playtime: '', route: 0 },
    endings: [], createdAt: 0, now: () => 0 });
  titleMenu.skipTitleGate();
  // Step to the Continue confirmation (confirm view, fresh choice).
  titleMenu.pressKey('ok'); titleMenu.pressKey('ok'); titleMenu.pressKey('ok');
  assert.equal(titleMenu.state.view, 'confirm', 'fixture starts on the Continue confirmation');
  const loadedSession = { gamePack: { id: 1 }, snapshot: () => ({ mapId: 17, clearCount: 1 }) };
  const state = {
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 },
    screen: 'title',
    request: 1,
    halt: null,
    session: previousRun,
    titleCheckpoint: checkpoint,
    titleMenu,
    pendingNativeTitleContinue: null,
    titlePaintBusy: false,
    paintOwner: { busy: () => false },
    renderer: { invalidate() {} },
    refreshTitleMount() {},
    localStorage: storage,
    fingerprint: undefined,
    decideCheckpointContinue,
    decideNoCheckpointContinue,
    quickSaveOwnsInput: () => false,
    nativeMenu: { isOpen: () => false },
    gate: { issue: () => 1, isCurrent: () => true },
    terminalBlocksSessionReplacement: () => false,
    currentProfile: () => createProfile(),
    loadGame: () => { throw new Error('unreadable: SecurityError'); },
    nativeUseDataForSession: () => [0, 0, 0],
    mapsJsonRaw: { records: [] }, spritesJsonRaw: { records: [] }, imageDimensions: {},
    characterData: null,
    swapSession: (next) => { state.session = next; },
    gameTouchClock: () => 123456,
    enterGame: async (route) => { openings.push(route); },
    buildTitleMenu: () => {},
    notify: (text) => notices.push(String(text)),
    lastTick: 50,
    TITLE_CADENCE_MS: 50,
    nextTickAnchor: (_last, now) => now,
    lastPlaytimeTick: 12345,
    playtimeMs: 98765,
    timerRun: { running: false, remainingMs: 4567 },
    timerExpired: false,
    lastSnap: null,
    frameErrorRetryMode: 'reload',
    frameErrorOwner: null,
    requestTitlePaint: () => {},
    renderGame: () => {},
    requestMenuPaint: () => {},
    unlockAudio: () => {},
    syncChrome: () => {},
    lastPanelSig: null,
    titleBtn: { hidden: true }, startBtn: { hidden: false }, newcycleBtn: { hidden: false }, pauseBtn: { hidden: true },
    retainedNativePlaytimeAnchor: 0, retainedLiveRoute: 0,
    gameStep: () => undefined,
    minigameTimerStrip: () => null, mgTimerStripTask: null,
    handleTitleIntent: () => null,
    syncTitleDestinationMusic: () => {},
    nativeTitleDismissOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false, noteGameTouchForGhostClick: () => {},
    backGestureInstalled: false, backGestureScreen: null,
    pack1Gesture: { pointerDown: () => ({ flushed: [], admitted: true }) }, mg: null,
    rankingOverlay: null, exitOverlay: null,
    secondaryTouchAt: () => {}, secondary: null,
    terminalOwnsCanvas: () => false, terminalCredits: null,
    quickSavePhase: () => 0, quickSaveTouchDecision: () => 'ignore',
    quickSaveState: {}, isQuickSaveAckReady: () => false, ackQuickSave: () => {},
    minimapController: { isOpen: () => false }, isMinimapCancelPoint: () => false,
    queueOverviewMenuPoint: () => false, queueItemMenuPoint: () => false, queueCharSelPoint: () => false,
    handleNativeMenuPointer: () => {}, transferDraft: null,
    focusPanelButton: () => {}, panelTransfer: null,
    isRoomIdle: () => false, eventZoneTapDecision: () => null,
    isNativeActivatableTarget, isEditingTarget, keyForEvent, isPhoneKeyEvent,
    splash: null, splashRawKeyRoute: () => null, splashKeyDecision: () => 'consume',
    toggleSoundMuted: () => {}, toggleFullscreen: () => {},
    ensureSecondaryLayer: () => null, ensureNativeMenuLayer: () => null,
    deleteNoticeBodyKeyRoute: () => null,
    menuAcquireQueue: [], isAcquisitionConfirmEvent: () => false, ackMenuAcquire: () => {},
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false, dismissPopupOfType: () => {},
    combineInstructionHashKeyRoute: () => null, handleMenuEffect: () => {},
    hasTypedTerminalPending: () => false, shouldInterceptGameAction: () => false,
    quickSaveHashKeyRoute: () => 'consume', routeRankingKey: () => {},
    choiceOwner: null, appHidden: false, paused: false,
  };
  const goodRead = storage.getItem.bind(storage);
  const c = hostContext(HOST_NAMES, state);
  if (throwRead) {
    storage.getItem = () => { storage.reads++; throw new Error('read denied'); };
  } else {
    storage.getItem = (key) => { storage.reads++; return goodRead(key); };
  }
  return { c, state, storage, notices, openings, dom, checkpoint, previousRun, titleMenu, loadedSession, goodRead };
}

function keydownOwner(c) {
  const script = new vm.Script(`(${listenerSource('keydown', 'ackFocusedItemNoticeEnter')})`);
  return script.runInContext(c);
}
test('S15-V02 round 2: Enter, arrows, Escape and a rim tap beneath the dismiss report do not retry or cancel', async () => {
  const h = fixture();
  await h.c.titleContinueFlow();
  assert.equal(h.c.isFrameErrorVisible(), true, 'the B56 reason is visible');
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.equal(h.state.screen, 'title');
  const reads = h.storage.reads;
  const before = JSON.stringify(h.titleMenu.state);
  const keydown = keydownOwner(h.c);
  keydown(keyEvent('ArrowDown', 'ArrowDown'));
  keydown(keyEvent('Escape', 'Escape'));
  keydown(keyEvent('Enter', 'Enter'));
  assert.equal(h.storage.reads, reads, 'no hidden Continue retry runs beneath the report');
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'titleMenu.state is unchanged beneath the report');
  assert.equal(h.c.isFrameErrorVisible(), false, 'Enter closes the report via Continue');
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'closing does not cancel the confirmation');
  // Rim tap on the cancel zone stays inert while the report is visible.
  h.c.showFrameError('불러오기 실패: unreadable: read denied 다시 시도해 주세요.', { retryAction: 'dismiss', showContinue: true });
  assert.equal(h.c.isFrameErrorVisible(), true);
  h.c.dispatchTitleTouch(220, 397);
  h.c.routeCanvasPointer({ x: 220, y: 397 }, { preventDefault() {}, rop1GestureOutcome: { admitted: true } });
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'the rim tap leaves the Continue confirmation in place');
  assert.equal(h.state.screen, 'title');
});

test('S15-V02 round 2: closing then retrying loads the save with the panel hidden', async () => {
  const h = fixture();
  await h.c.titleContinueFlow();
  assert.equal(h.c.isFrameErrorVisible(), true);
  h.dom.cont.listeners.click();
  assert.equal(h.c.isFrameErrorVisible(), false);
  assert.equal(h.titleMenu.state.view, 'confirm', 'closing returns to the Continue confirmation');
  // Reads now succeed; the retry reserves and the deferred load commits.
  h.storage.getItem = h.goodRead;
  h.state.loadGame = () => ({ session: h.loadedSession, timerRemainingMs: 0, playtimeMs: 7890, mapTitle: 'fixture title', routeFlag: 0, mapId: 17, fallback: false });
  await h.c.titleContinueFlow();
  assert.ok(h.state.pendingNativeTitleContinue, 'the retry reserves the same checkpoint');
  h.c.processNativeTitleContinue(100);
  assert.equal(h.state.screen, 'game', 'the save loads');
  assert.equal(h.state.session, h.loadedSession);
  assert.equal(h.c.isFrameErrorVisible(), false, 'no stale failure panel covers the loaded game');
});

test('S15-V02 round 2: a stale dismiss retires when a load commits', () => {
  const h = fixture({ throwRead: false });
  h.c.showFrameError('불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.', { retryAction: 'dismiss', showContinue: true });
  assert.equal(h.c.isFrameErrorVisible(), true);
  h.state.loadGame = () => ({ session: h.loadedSession, timerRemainingMs: 0, playtimeMs: 7890, mapTitle: 'fixture title', routeFlag: 0, mapId: 17, fallback: false });
  h.c.loadFromSlot(RUN_SLOT);
  assert.equal(h.state.screen, 'game', 'the load commits');
  assert.equal(h.c.isFrameErrorVisible(), false, 'the stale dismiss is retired');
});

test('S15-V02 round 2: a reload-mode error leaves title focus alone', () => {
  const active = { tagName: 'BUTTON' };
  const dom = frameErrorDocument(active);
  const c = hostContext(['showFrameError', 'hideFrameError', 'isFrameErrorVisible', 'frameErrorOwnsGameplay',
    'syncFrameErrorOwnership', 'frameErrorResaveDecision'], {
    document: dom.document, frameWrap: dom.frameWrap, frameErrorText, GAME_PACK: { id: 1 },
    screen: 'title', request: 1, session: {}, gate: { isCurrent: () => true },
    frameErrorRetryMode: 'reload', frameErrorOwner: null,
    nativeMenu: { isOpen: () => false }, secondary: null,
    paintOwner: { busy: () => false }, renderGame: () => {}, requestTitlePaint: () => {},
  });
  c.showFrameError('asset load failed');
  assert.equal(c.isFrameErrorVisible(), true);
  assert.equal(dom.retry.focused, false, '다시 불러오기 does not steal title focus in reload mode');
});

function keyEvent(key, code) {
  return { type: 'keydown', key, code, target: { tagName: 'BODY', isConnected: true, disabled: false },
    cancelable: true, repeat: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
}
