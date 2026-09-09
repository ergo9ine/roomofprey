/** S15-V02: the Approved ROP1-B56 failed Continue read is reported in the frame.
 *
 * Native GameData_LoadGame (0x3bcdc, read at 0x3bd00, branch at 0x3bd08 to
 * 0x3be20) falls back to map 105 on a failed 'xk' read. Approved ROP1-B56
 * refuses that fallback and keeps the Continue confirmation for a retry, but
 * the port reported the reason only through notify() into the 1-px clipped
 * #status line, so confirming Continue looked ignored. This drives the real
 * titleContinueFlow, processNativeTitleContinue and loadFromSlot plus the
 * real showFrameError bodies: a throwing read and an unreadable slot are
 * visible in the frame, closing returns to the Continue confirmation for a
 * retry, and no opening is started.
 *
 * Reachability: a title screen with a saved checkpoint, then Continue while
 * localStorage.getItem throws or the slot is unreadable.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import { createProfile } from '../src/storage/profile.js';
import { decideCheckpointContinue, decideNoCheckpointContinue } from '../src/ui/native-title-transaction.js';
import { RUN_SLOT, slotKey } from '../src/storage/saves.js';
import { frameErrorText } from '../src/ui/frame-shell.js';

function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
    focus() {},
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
function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function titleFixture() {
  const storage = memoryStorage();
  storage.setItem(slotKey(RUN_SLOT), 'previewed-save-bytes');
  const notices = [];
  const openings = [];
  const dom = frameErrorDocument();
  const previousMenu = {};
  const previousRun = { snapshot: () => ({ mapId: 19, clearCount: 1 }) };
  const checkpoint = Object.freeze({ slot: RUN_SLOT, raw: 'previewed-save-bytes', preview: Object.freeze({ route: 1 }) });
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
    titleMenu: previousMenu,
    pendingNativeTitleContinue: null,
    titlePaintBusy: false,
    paintOwner: { busy: () => false },
    renderer: { invalidate() {} },
    refreshTitleMount() {},
    localStorage: storage,
    fingerprint: undefined,
    decideCheckpointContinue,
    decideNoCheckpointContinue,
    nativeTitleContinueOwnsInput: () => false,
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
    syncChrome: () => {},
    lastPanelSig: null,
  };
  const c = hostContext(['titleContinueFlow', 'nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue',
    'processNativeTitleContinue', 'loadFromSlot',
    'showFrameError', 'hideFrameError', 'isFrameErrorVisible',
    'syncFrameErrorOwnership', 'frameErrorResaveDecision', 'frameErrorOwnsGameplay'], state);
  return { c, state, storage, notices, openings, dom, checkpoint, previousMenu, previousRun };
}

test('S15-V02: a throwing Continue read is visible in the frame and retryable', async () => {
  const h = titleFixture();
  const read = h.storage.getItem;
  h.storage.getItem = () => { throw new Error('read denied'); };
  await h.c.titleContinueFlow();
  assert.equal(h.state.screen, 'title', 'no opening is started');
  assert.deepEqual(h.openings, []);
  assert.equal(h.state.titleMenu, h.previousMenu, 'the title stays intact');
  assert.equal(h.state.titleCheckpoint, h.checkpoint);
  assert.equal(h.c.isFrameErrorVisible(), true, 'the B56 reason is visible in the frame');
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.equal(h.dom.retry.hidden, true, 'no reload control is offered');
  assert.equal(h.dom.cont.hidden, false, 'the dismiss control is offered');
  // S15-V02: fixed Korean sentence, raw reason to console only (S24-04 class).
  assert.match(h.dom.text.textContent, /불러오기 실패: 저장 데이터를 읽을 수 없습니다/);
  assert.doesNotMatch(h.dom.text.textContent, /unreadable:/);
  assert.doesNotMatch(h.dom.text.textContent, /read denied/);
  assert.match(h.dom.text.textContent, /아래 단추로 계속하세요/);
  assert.equal(h.dom.titleLayer.inert, true, 'the title confirmation is inert beneath the report');
  assert.ok(h.notices.some((n) => n.startsWith('불러오기 실패:')), 'the status line stays for assistive technology');
  assert.equal(h.state.session, h.previousRun, 'progress stays intact');
  // Closing returns to the Continue confirmation for a retry.
  assert.equal(typeof h.dom.cont.listeners.click, 'function');
  h.dom.cont.listeners.click();
  assert.equal(h.c.isFrameErrorVisible(), false);
  assert.equal(h.dom.titleLayer.inert, false, 'the title takes hits again');
  assert.equal(h.state.titleCheckpoint, h.checkpoint, 'the checkpoint is unchanged');
  h.storage.getItem = read;
  await h.c.titleContinueFlow();
  assert.ok(h.state.pendingNativeTitleContinue, 'retry can reserve the same frozen checkpoint again');
});

test('S15-V02: an unreadable slot in the deferred load is visible in the frame', () => {
  const h = titleFixture();
  const read = h.storage.getItem;
  // Two allowed reads: the confirmation recheck and the deferred recheck both
  // pass; the staged load itself then fails (loadGame throws).
  let allowedReads = 2;
  h.storage.getItem = (key) => (allowedReads-- > 0 ? read(key) : (() => { throw new Error('read denied'); })());
  return h.c.titleContinueFlow().then(() => {
    assert.ok(h.state.pendingNativeTitleContinue, 'the confirmation reserved the load');
    assert.equal(h.c.processNativeTitleContinue(100), true);
    assert.equal(h.state.screen, 'title', 'no opening is started');
    assert.deepEqual(h.openings, []);
    assert.equal(h.c.isFrameErrorVisible(), true, 'the deferred B56 failure is visible in the frame');
    assert.match(h.dom.text.textContent, /불러오기 실패:/);
    assert.equal(h.state.titleMenu, h.previousMenu);
    assert.equal(h.state.session, h.previousRun);
    h.dom.cont.listeners.click();
    assert.equal(h.c.isFrameErrorVisible(), false);
    assert.equal(h.state.titleCheckpoint, h.checkpoint);
  });
});
