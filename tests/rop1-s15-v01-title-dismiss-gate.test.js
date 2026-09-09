/** S15-V01 round 2: the B10 dismiss report is modal on the title.
 *
 * Native OptionMenu_SaveFile (0x5b0bc, UM_FileWrite at 0x5b140) ignores the
 * write result and closes; Approved ROP1-B10 keeps the RAM options and reports
 * once after the close. secondaryOptionsCommit reports that kept-RAM failure in
 * the frame (dismiss-only), but on the title nothing gated input beneath the
 * report: ArrowDown moved the main-menu cursor, Enter opened Options, and a
 * rim tap drove the title. This drives the real secondaryOptionsCommit,
 * showFrameError, dispatchTitleKey/dispatchTitleTouch, routeCanvasPointer and
 * the real document keydown owner: while the dismiss report is visible the
 * title state and secondary are unchanged, and OK closes the report.
 *
 * Reachability: open Options from the title main menu and close it while
 * localStorage.setItem throws.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { hostContext } from './helpers/s07-host.js';
import { listenerSource } from './helpers/host-input-source.js';
import { createProfile, storeProfile, PROFILE_KEY } from '../src/storage/profile.js';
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
function frameErrorDocument() {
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
  const titleLayer = { inert: false };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    activeElement: null,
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

const HOST_NAMES = ['sanitizeOptionValues', 'applyOptionsLive', 'setGameFps', 'unionEndingBytes',
  'commitOptionsTransaction', 'secondaryOptionsCommit',
  'showFrameError', 'hideFrameError', 'isFrameErrorVisible', 'frameErrorOwnsGameplay',
  'syncFrameErrorOwnership', 'frameErrorResaveDecision',
  'dispatchTitleKey', 'dispatchTitleTouch', 'routeCanvasPointer',
  'keyActionFor', 'isEditableKeyTarget', 'hostKeyDeliveryAllowed', 'pack1InputLive'];

function fixture() {
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
  const saved = storeProfile(storage, createProfile({ options: [5, 0, 0, 3, 0] }));
  const live = createProfile({ options: [...saved.options] });
  const events = [];
  const dom = frameErrorDocument();
  const paints = [];
  const intents = [];
  const titleMenu = createNativeTitleMenu({ hasCheckpoint: false, endings: [], createdAt: 0, now: () => 0 });
  titleMenu.skipTitleGate();
  const c = hostContext(HOST_NAMES, {
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 }, profile: saved, localStorage: storage, storeProfile,
    session: { getProfile: () => live },
    currentProfileSafe: () => c.profile, liveVmEndingBytes: () => live.endings,
    OPTION_FPS: [6, 10, 14, 18, 22], OPTION_FPS_PERIODS: [166, 100, 71, 55, 45], GAME_TICK_MS: 55, gameTickMs: 55, lastTick: 12345,
    audioOwner: { setVolume: (value) => { c.volume = value; } },
    setBgmEnabled: (on) => { c.bgmEnabled = on; }, sfxEnabled: true, textRevealMode: 'basic',
    screen: 'title', muted: false, appHidden: false, paused: false, halt: null,
    secondary: { kind: 'options', phase: 'nogame', returnTo: { type: 'title-main' },
      leaf: { values: [0, 1, 1, 4, 1], before: [5, 0, 0, 3, 0], endings: [0, 0, 32] } },
    closeSecondary: () => { events.push('close'); c.secondary = null; },
    openSecondary: () => events.push('reopen-quit'),
    titleMenu,
    handleTitleIntent: (intent) => { intents.push(intent); return null; },
    refreshTitleMount: () => {}, syncTitleDestinationMusic: () => {},
    nativeMenu: { isOpen: () => false }, request: 7,
    syncChrome: () => events.push('chrome'), requestMenuPaint: () => paints.push('menu'),
    requestTitlePaint: () => paints.push('title'), unlockAudio: () => events.push('title-bgm'),
    notify: (message) => events.push(message),
    lastPanelSig: null, bgmEnabled: true,
    frameErrorRetryMode: 'reload', frameErrorOwner: null,
    paintOwner: { busy: () => false },
    renderGame: () => paints.push('game'),
    nativeTitleDismissOwnsInput: () => false, nativeTitleContinueOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false, noteGameTouchForGhostClick: () => {},
    backGestureInstalled: false, backGestureScreen: null,
    pack1Gesture: { pointerDown: () => ({ flushed: [], admitted: true }) }, mg: null,
    rankingOverlay: null, exitOverlay: null,
    secondaryTouchAt: () => { events.push('secondary-touch'); },
    enterGame: () => { events.push('enter-game'); },
    terminalOwnsCanvas: () => false, terminalCredits: null,
    quickSaveOwnsInput: () => false, quickSavePhase: () => 0, quickSaveTouchDecision: () => 'ignore',
    quickSaveState: {}, isQuickSaveAckReady: () => false, ackQuickSave: () => {},
    minimapController: { isOpen: () => false }, isMinimapCancelPoint: () => false,
    queueOverviewMenuPoint: () => false, queueItemMenuPoint: () => false, queueCharSelPoint: () => false,
    handleNativeMenuPointer: () => {}, transferDraft: null,
    focusPanelButton: () => {}, panelTransfer: null,
    isRoomIdle: () => false, eventZoneTapDecision: () => null,
    isNativeActivatableTarget, isEditingTarget, keyForEvent, isPhoneKeyEvent,
    splash: null, splashRawKeyRoute: () => null, splashKeyDecision: () => 'consume',
    toggleSoundMuted: () => events.push('sound'), toggleFullscreen: () => events.push('fullscreen'),
    ensureSecondaryLayer: () => null, ensureNativeMenuLayer: () => null,
    deleteNoticeBodyKeyRoute: () => null,
    menuAcquireQueue: [], isAcquisitionConfirmEvent: () => false, ackMenuAcquire: () => {},
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false, dismissPopupOfType: () => {},
    combineInstructionHashKeyRoute: () => null, handleMenuEffect: () => {},
    hasTypedTerminalPending: () => false, shouldInterceptGameAction: () => false,
    quickSaveHashKeyRoute: () => 'consume', routeRankingKey: () => {},
    choiceOwner: null,
  });
  storage.setItem = () => { throw Error('quota'); };
  return { c, live, events, storage, dom, paints, titleMenu, intents };
}

function keydownOwner(c) {
  const script = new vm.Script(`(${listenerSource('keydown', 'ackFocusedItemNoticeEnter')})`);
  return script.runInContext(c);
}
test('S15-V01 round 2: failed title option write shows a period-terminated dismiss report and focuses Continue', () => {
  const h = fixture();
  h.c.secondaryOptionsCommit('ok');
  assert.equal(h.c.secondary, null);
  assert.equal(h.c.isFrameErrorVisible(), true);
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.match(h.dom.text.textContent, /설정을 저장하지 못했습니다\./);
  assert.match(h.dom.text.textContent, /아래 단추로 계속하세요/);
  assert.equal(h.dom.cont.focused, true, 'Continue is focused even from the page body');
});

test('S15-V01 round 2: title keys, touches and canvas taps beneath the dismiss report stay inert', () => {
  const h = fixture();
  h.c.secondaryOptionsCommit('ok');
  assert.equal(h.c.isFrameErrorVisible(), true);
  const before = JSON.stringify(h.titleMenu.state);
  h.c.dispatchTitleKey('down');
  h.c.dispatchTitleKey('ok');
  h.c.dispatchTitleTouch(120, 150);
  h.c.routeCanvasPointer({ x: 120, y: 150 }, { preventDefault() {}, rop1GestureOutcome: { admitted: true } });
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'titleMenu.state is unchanged beneath the report');
  assert.equal(h.c.secondary, null, 'secondary is unchanged beneath the report');
  assert.equal(h.intents.length, 0, 'no title intent fires beneath the report');
  assert.equal(h.c.isFrameErrorVisible(), true, 'the report stays up');
});

test('S15-V01 round 2: real keydown consumes title input beneath the report and OK/Escape closes it', () => {
  const h = fixture();
  h.c.secondaryOptionsCommit('ok');
  const keydown = keydownOwner(h.c);
  const before = JSON.stringify(h.titleMenu.state);
  keydown(keyEvent('ArrowDown', 'ArrowDown'));
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'ArrowDown does not move the title cursor');
  assert.equal(h.c.secondary, null, 'secondary is unchanged');
  assert.equal(h.c.isFrameErrorVisible(), true, 'ArrowDown stays inert and leaves the report up');
  // S15-V02: Escape (CLR) chooses Continue and closes the dismiss report.
  keydown(keyEvent('Escape', 'Escape'));
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'Escape does not move the title cursor');
  assert.equal(h.c.isFrameErrorVisible(), false, 'Escape activates Continue and closes the report');
  // Reopen for the Enter check.
  h.c.secondaryOptionsCommit = () => {};
  // The report is closed; Enter now does nothing on the title behind a closed panel.
  // Re-show to verify Enter also closes.
  h.c.secondary = { kind: 'options', phase: 'nogame', returnTo: { type: 'title-main' }, leaf: { values: [0, 1, 1, 4, 1], before: [5, 0, 0, 3, 0], endings: [0, 0, 32] } };
  h.c.storage = h.storage;
  h.c.localStorage = h.storage;
  h.storage.setItem = () => { throw Error('quota'); };
  // Second dismiss
  const h2 = fixture();
  h2.c.secondaryOptionsCommit('ok');
  const keydown2 = keydownOwner(h2.c);
  const before2 = JSON.stringify(h2.titleMenu.state);
  keydown2(keyEvent('Enter', 'Enter'));
  assert.equal(h2.c.isFrameErrorVisible(), false, 'Enter activates Continue and closes the report');
  assert.equal(JSON.stringify(h2.titleMenu.state), before2, 'Enter does not also confirm the title beneath');
  assert.equal(h2.c.screen, 'title', 'dismiss stays on the title');
  assert.deepEqual(Array.from(h2.c.profile.options), [0, 1, 1, 4, 1], 'the kept-RAM options stay active');
});

function keyEvent(key, code) {
  return { type: 'keydown', key, code, target: { tagName: 'BODY', isConnected: true, disabled: false },
    cancelable: true, repeat: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
}
