/** S15-V02: frame-error panels are Korean and keyboard-operable (S24-04 class).
 *
 * Native QuitMenu_ProcessSave (0x5b8d4 -> 0x5b90c BL GameData_SaveGame
 * 0x3be64 -> 0x5b910..0x5b91c setPopupMsg RTGM30) shows no English.
 * GameData_LoadGame (0x3bcdc -> 0x3bd00 read -> 0x3bd08 blt 0x3be20
 * mov r2,#0x69) falls back to map 105 with no English text. The port must
 * show fixed Korean sentences (exception to console only) and answer the
 * game keys in every #frame-error panel: OK activates the focused action
 * or dismisses, Escape chooses Continue, arrows toggle when retry is visible.
 *
 * This drives the real titleContinueFlow / processNativeTitleContinue /
 * loadFromSlot and the real showFrameError + key handlers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hostContext } from './helpers/s07-host.js';
import { frameErrorText } from '../src/ui/frame-shell.js';
import { createProfile } from '../src/storage/profile.js';
import { decideCheckpointContinue, decideNoCheckpointContinue } from '../src/ui/native-title-transaction.js';
import { RUN_SLOT, slotKey } from '../src/storage/saves.js';
import { parse } from 'acorn';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function extractFunctionBody(source, name) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const node = ast.body.find((n) => {
    const decl = n.type === 'ExportNamedDeclaration' ? n.declaration : n;
    return decl?.type === 'FunctionDeclaration' && decl.id?.name === name;
  });
  assert.ok(node, `host source contains ${name}`);
  const decl = node.type === 'ExportNamedDeclaration' ? node.declaration : node;
  return source.slice(decl.start, decl.end);
}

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

function titleFixture() {
  const data = new Map();
  const storage = {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
  storage.setItem(slotKey(RUN_SLOT), 'previewed-save-bytes');
  const notices = [];
  const openings = [];
  const dom = frameErrorDocument();
  const checkpoint = Object.freeze({ slot: RUN_SLOT, raw: 'previewed-save-bytes', preview: Object.freeze({ route: 1 }) });
  const previousMenu = {};
  const previousRun = { snapshot: () => ({ mapId: 19, clearCount: 1 }) };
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
    loadGame: () => { throw new Error('QuotaExceededError unreadable: SecurityError'); },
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
    titlePreviewCacheDirty: false,
    titlePreviewCache: null,
  };
  const c = hostContext(['titleContinueFlow', 'processNativeTitleContinue', 'loadFromSlot',
    'showFrameError', 'hideFrameError', 'isFrameErrorVisible',
    'syncFrameErrorOwnership', 'frameErrorResaveDecision', 'frameErrorOwnsGameplay'], state);
  return { c, state, storage, notices, openings, dom, checkpoint, previousMenu, previousRun };
}

test('S15-V02: Title Continue read failure shows fixed Korean, no raw exception', async () => {
  const h = titleFixture();
  h.storage.getItem = () => { throw new Error('SecurityError: Failed to read getItem'); };
  await h.c.titleContinueFlow();
  assert.equal(h.c.isFrameErrorVisible(), true);
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.match(h.dom.text.textContent, /불러오기 실패: 저장 데이터를 읽을 수 없습니다/);
  assert.doesNotMatch(h.dom.text.textContent, /unreadable:/);
  assert.doesNotMatch(h.dom.text.textContent, /SecurityError/);
  assert.doesNotMatch(h.dom.text.textContent, /Failed to read/);
  assert.ok(h.notices.some((n) => n.includes('저장 데이터를 읽을 수 없습니다')));
  assert.doesNotMatch(h.notices.join('\n'), /unreadable:/);
});

test('S15-V02: loadFromSlot read failure shows fixed Korean, no raw exception', () => {
  const h = titleFixture();
  h.state.session = { gamePack: { id: 1 }, snapshot: () => ({ mapId: 42, error: null, wait: null, queue: [], pendingRequest: null, pendingMapId: null }) };
  h.state.screen = 'game';
  h.state.mg = null;
  h.state.paused = false;
  h.state.halt = null;
  h.state.request = 1;
  h.c.loadFromSlot(RUN_SLOT);
  assert.equal(h.c.isFrameErrorVisible(), true);
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.match(h.dom.text.textContent, /불러오기 실패: 저장 데이터를 읽을 수 없습니다/);
  assert.doesNotMatch(h.dom.text.textContent, /QuotaExceededError|SecurityError|unreadable/);
});

test('S15-V02: game dismiss panel answers OK and Escape (Digit5/Numpad5 and Escape)', () => {
  function extractBlock(source, marker) {
    const start = source.indexOf(marker);
    assert.ok(start >= 0, `host source contains block: ${marker}`);
    const open = source.indexOf('{', start);
    assert.ok(open > start, 'block opens');
    let depth = 0;
    for (let i = open; i < source.length; i++) {
      if (source[i] === '{') depth += 1;
      else if (source[i] === '}') {
        depth -= 1;
        if (depth === 0) return source.slice(start, open) + source.slice(open, i + 1);
      }
    }
    throw new Error('unbalanced body');
  }
  const visBody = extractFunctionBody(appSource, 'isFrameErrorVisible');
  const ownBody = extractFunctionBody(appSource, 'frameErrorOwnsGameplay');
  const syncBody = extractFunctionBody(appSource, 'syncFrameErrorOwnership');
  const showBody = extractFunctionBody(appSource, 'showFrameError');
  const hideBody = extractFunctionBody(appSource, 'hideFrameError');
  const modalBlock = extractBlock(appSource, "if (screen === 'game' && frameErrorOwnsGameplay()) {");
  function fakeButton(name, documentStub) {
    return {
      hidden: false,
      textContent: '',
      dataset: {},
      listeners: {},
      clickCount: 0,
      focus() { documentStub.activeElement = this; },
      click() {
        this.clickCount += 1;
        for (const fn of this.listeners.click ?? []) fn();
      },
      addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    };
  }
  const documentStub = { activeElement: { tagName: 'BODY' }, getElementById: () => null };
  const retry = fakeButton('retry', documentStub);
  const cont = fakeButton('continue', documentStub);
  const text = { textContent: '' };
  const errEl = {
    hidden: true,
    parentElement: null,
    querySelector(sel) {
      if (sel === '[data-frame-error-text]') return text;
      if (sel === '[data-frame-error-retry]') return retry;
      if (sel === '[data-frame-error-continue]') return cont;
      return null;
    },
  };
  const layer = { contains: () => false };
  const frameWrap = { lastElementChild: null, append() {} };
  documentStub.getElementById = (id) => {
    if (id === 'frame-error') return errEl;
    if (id === 'native-menu-layer' || id === 'secondary-menu-layer' || id === 'title-layer') return layer;
    return null;
  };
  const factory = new Function(
    'document', 'frameWrap', 'GAME_PACK', 'frameErrorText',
    'syncChrome', 'frameErrorResaveDecision', 'quitMenuSave', 'reportError',
    'requestQuickSave', 'paintOwner', 'renderGame', 'requestTitlePaint',
    'isEditableKeyTarget', 'isNativeActivatableTarget', 'toggleSoundMuted', 'toggleFullscreen',
    'keyActionFor',
    `
    var session = { snapshot: () => ({ mapId: 0 }) };
    var request = 1;
    var screen = 'game';
    var halt = null;
    var secondary = null;
    var nativeMenu = { isOpen: () => false, snapshot: () => null };
    var gate = { isCurrent: () => true };
    var location = { reload: () => {} };
    var frameErrorRetryMode = 'reload';
    var frameErrorOwner = null;
    var lastPanelSig = null;
    var frameErrorEl = null;
    ${visBody}
    ${ownBody}
    ${syncBody}
    ${hideBody}
    ${showBody}
    function runModalKey(event, mapped) {
      var screen = 'game';
      ${modalBlock}
    }
    return { showFrameError, hideFrameError, frameErrorOwnsGameplay, runModalKey, getMode: () => frameErrorRetryMode };
    `,
  );
  const keyActionFor = (event) => {
    if (!event) return null;
    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return null;
    if (event.key === 'Enter' || event.key === ' ' || event.code === 'Enter' || event.code === 'Space') return { action: 'confirm' };
    if (event.key === 'Escape' || event.code === 'Escape') return { action: 'cancel' };
    if (event.code === 'Digit5' || event.code === 'Numpad5' || event.key === '5') return { action: 'confirm' };
    if (event.key === 'ArrowLeft' || event.code === 'ArrowLeft') return { action: 'left' };
    if (event.key === 'ArrowRight' || event.code === 'ArrowRight') return { action: 'right' };
    if (event.key === 'ArrowUp' || event.code === 'ArrowUp') return { action: 'up' };
    if (event.key === 'ArrowDown' || event.code === 'ArrowDown') return { action: 'down' };
    return null;
  };
  const api = factory(
    documentStub, frameWrap, { id: 1 }, frameErrorText,
    () => {}, () => 'resave', () => {}, () => {}, () => {},
    { busy: () => false }, () => {}, () => {},
    () => false, () => false, () => {}, () => {},
    keyActionFor,
  );
  const keyEvent = (over = {}) => ({
    key: '', code: '', target: { tagName: 'BODY' },
    ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    cancelable: true, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    ...over,
  });
  api.showFrameError('설정을 저장하지 못했습니다.', { retryAction: 'dismiss', showContinue: true });
  assert.equal(retry.hidden, true);
  assert.equal(cont.hidden, false);
  api.runModalKey(keyEvent({ code: 'Digit5', key: '5' }), { action: 'confirm' });
  assert.equal(cont.clickCount, 1, 'Digit5 (OK) activates Continue on dismiss');
  assert.equal(errEl.hidden, true, 'panel retires after OK on dismiss');
  api.showFrameError('설정을 저장하지 못했습니다.', { retryAction: 'dismiss', showContinue: true });
  cont.clickCount = 0;
  api.runModalKey(keyEvent({ code: 'Escape', key: 'Escape' }), { action: 'cancel' });
  assert.equal(cont.clickCount, 1, 'Escape (CLR) activates Continue on dismiss');
  assert.equal(errEl.hidden, true);
  api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave-quit', showContinue: true });
  assert.equal(retry.hidden, false);
  assert.equal(cont.hidden, false);
  assert.equal(documentStub.activeElement, retry);
  api.runModalKey(keyEvent({ code: 'ArrowRight', key: 'ArrowRight' }), { action: 'right' });
  assert.equal(documentStub.activeElement, cont, 'ArrowRight toggles focus to Continue');
  api.runModalKey(keyEvent({ code: 'ArrowLeft', key: 'ArrowLeft' }), { action: 'left' });
  assert.equal(documentStub.activeElement, retry, 'ArrowLeft toggles focus back to Retry');
});
