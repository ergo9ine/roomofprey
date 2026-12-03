// Consolidated unit suite (19 source files): tests/unit/rop1/rop1-slices-s10-17-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { trackNativeNotebookColor } from '../../../src/game/native-notebook-color.js';
import { isRoomIdle, useItemOn } from '../../../src/game/player-actions.js';
import { getSwitchEvent } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import { MiniGameSession } from '../../../src/minigames/session.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { creditsPlan } from '../../../src/render/native-credits.js';
import { gameOverPlan, paintGameOverPlan } from '../../../src/render/native-gameover.js';
import { endingGridPlan } from '../../../src/render/native-title-menu.js';
import * as textModule from '../../../src/render/text.js';
import { getLinkedText, loadLinkedText } from '../../../src/resources/linked-text.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { frameErrorText } from '../../../src/ui/frame-shell.js';
import { createNativeCredits } from '../../../src/ui/native-credits.js';
import { createNativeGameOver } from '../../../src/ui/native-gameover.js';
import { describeExitPanel, mountNativeExitAdapter } from '../../../src/ui/native-network-menu.js';
import { advanceOwner, createMenuOwner, createOptionsMenu, optionsKey, optionsTouch, restampState } from '../../../src/ui/native-secondary-menu.js';
import { createNativeTitleMenu, describeEndingGrid, endingIdAtPoint, normalizeEndingSource } from '../../../src/ui/native-title-menu.js';
import * as completeness from '../../../tools/asset-completeness-rop123.mjs';
import { flush as __imp_0_flush, secondaryHost, titleHost } from '../../helpers/s07-title-bgm-hold.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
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

// --- tests/rop1-s15-v02-selected-marking.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v02-selected-marking", async () => {
/**
 * S15-V02 follow-up: pack-1 frame-error selection marking.
 *
 * Premise: pack 1 draws no focus ring (owner rule 2026-11-02,
 * public/styles.css html[data-pack="1"] #frame-error button:focus-visible),
 * so the arrow focus toggle of the S15-V02 panels was invisible and
 * Down then 5 silently continued without saving. The native two-option
 * popups always draw the selected option (inverted colours).
 *
 * This pins the pack-1 visible selected-state: the panel marks Retry
 * initially, arrows move the marking, OK/5 activates the marked action,
 * Escape continues, hold-repeat does not bounce, and packs 2-6 are
 * unchanged. Native reference: the same rule the reviewer cited — the APK
 * has no browser focus ring concept; the port must show selection itself.
 *
 * The harness executes the exact production showFrameError / syncFrameErrorOwnership /
 * hideFrameError / frameErrorOwnsGameplay bodies and the exact game-key
 * modal block (and the title dismiss block) with a fake DOM that supports
 * classList.
 *
 * r3 follow-up (review PROBLEM): the marking and the browser focus were two
 * separate states. Tab or pointer focus moved the focus while Retry stayed
 * drawn selected, and both confirm handlers preferred document.activeElement
 * over the marking, so OK/5 activated the unmarked button while the player
 * saw Retry selected. The fix keeps one state (a pack-1 focusin listener on
 * #frame-error syncs the marking to the focus) and makes OK/5 activate the
 * marked button as a fallback. It also stops marking the single reload-mode
 * button: reload mode is not keyboard-owned (frameErrorOwnsGameplay is
 * false), so there is no selection to draw. Native rule: NewGameSub_drawYesNo
 * 0x59600 always draws its selected option (selection image at
 * (centre-0x1e)+sel*0x3c, mla 0x596d0).
 */

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const cssSource = fs.readFileSync(new URL('../public/styles.css', __TESTS_URL), 'utf8');

function extractFunctionBody(source, name) {
  const marker = `function ${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains ${name}`);
  let parens = 0;
  let bodyStart = -1;
  for (let i = start + marker.length - 1; i < source.length; i++) {
    if (source[i] === '(') parens += 1;
    else if (source[i] === ')') {
      parens -= 1;
      if (parens === 0) {
        bodyStart = source.indexOf('{', i);
        break;
      }
    }
  }
  assert.ok(bodyStart > 0, `host source body opens for ${name}`);
  return bracedBody(source, bodyStart);
}

function bracedBody(source, bodyStart) {
  let depth = 0;
  for (let i = bodyStart; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  throw new Error('unbalanced body');
}

function extractBlock(source, marker) {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains block: ${marker}`);
  const open = source.indexOf('{', start);
  assert.ok(open > start, 'block opens');
  return source.slice(start, open) + bracedBody(source, open);
}

function classListStub() {
  const set = new Set();
  return {
    _set: set,
    add(c) { set.add(c); },
    remove(c) { set.delete(c); },
    toggle(c, force) {
      if (force === undefined) {
        if (set.has(c)) set.delete(c);
        else set.add(c);
      } else if (force) set.add(c);
      else set.delete(c);
      return set.has(c);
    },
    contains(c) { return set.has(c); },
  };
}

function fakeButton(documentStub) {
  return {
    hidden: false,
    textContent: '',
    dataset: {},
    listeners: {},
    clickCount: 0,
    classList: classListStub(),
    focus() {
      documentStub.activeElement = this;
    },
    click() {
      this.clickCount += 1;
      for (const fn of this.listeners.click ?? []) fn();
    },
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
  };
}

function buildGameHarness(packId = 1) {
  const visBody = extractFunctionBody(appSource, 'isFrameErrorVisible');
  const ownBody = extractFunctionBody(appSource, 'frameErrorOwnsGameplay');
  const syncBody = extractFunctionBody(appSource, 'syncFrameErrorOwnership');
  const showBody = extractFunctionBody(appSource, 'showFrameError');
  const hideBody = extractFunctionBody(appSource, 'hideFrameError');
  const modalBlock = extractBlock(appSource, "if (screen === 'game' && frameErrorOwnsGameplay()) {");
  const titleBlock = extractBlock(appSource, "if (GAME_PACK.id === 1 && screen === 'title'\n    && typeof frameErrorOwnsGameplay");
  const markBody = extractFunctionBody(appSource, 'markFrameErrorSelected');

  const body = { tagName: 'BODY' };
  const documentStub = { activeElement: body, getElementById: () => null };
  const retry = fakeButton(documentStub);
  const cont = fakeButton(documentStub);
  cont.hidden = true;
  const text = { textContent: '' };
  const errEl = {
    hidden: true,
    parentElement: null,
    dataset: {},
    listeners: {},
    contains: () => false,
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    querySelector(sel) {
      if (sel === '[data-frame-error-text]') return text;
      if (sel === '[data-frame-error-retry]') return retry;
      if (sel === '[data-frame-error-continue]') return cont;
      return null;
    },
  };
  errEl.contains = (n) => n === retry || n === cont || n === body;
  const layer = { contains: () => false };
  const frameWrap = { lastElementChild: null, append() {} };
  documentStub.getElementById = (id) => {
    if (id === 'frame-error') return errEl;
    if (id === 'native-menu-layer' || id === 'secondary-menu-layer' || id === 'title-layer') return layer;
    return null;
  };

  const calls = { quickSave: 0, quitSave: 0 };
  const factory = new Function(
    'document', 'frameWrap', 'GAME_PACK', 'frameErrorText',
    'syncChrome', 'frameErrorResaveDecision', 'quitMenuSave', 'reportError',
    'requestQuickSave', 'paintOwner', 'renderGame', 'requestTitlePaint',
    'isEditableKeyTarget', 'isNativeActivatableTarget', 'toggleSoundMuted', 'toggleFullscreen',
    'unlockAudio', 'keyActionFor',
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
    function isFrameErrorVisible()${visBody}
    function frameErrorOwnsGameplay()${ownBody}
    function syncFrameErrorOwnership()${syncBody}
    function hideFrameError()${hideBody}
    function showFrameError(message, options = {})${showBody}
    function markFrameErrorSelected(retry, cont, selected)${markBody}
    function runModalKey(event, mapped) {
      var screen = 'game';
      ${modalBlock}
    }
    function runTitleKey(event, mapped) {
      var screen = 'title';
      ${titleBlock}
    }
    return {
      showFrameError, hideFrameError, frameErrorOwnsGameplay, runModalKey, runTitleKey,
      getMode: () => frameErrorRetryMode,
    };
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
    documentStub, frameWrap, { id: packId }, frameErrorText,
    () => {}, () => 'resave', () => { calls.quitSave += 1; return Promise.resolve(); }, () => {}, () => { calls.quickSave += 1; },
    { busy: () => false }, () => {}, () => {},
    () => false, () => false, () => {}, () => {}, () => {},
    keyActionFor,
  );
  const dispatchFocusIn = (target) => {
    documentStub.activeElement = target;
    for (const fn of (errEl.listeners.focusin ?? [])) fn({ target });
  };
  return { api, body, retry, cont, text, errEl, documentStub, calls, dispatchFocusIn };
}

const keyEvent = (over = {}) => ({
  key: '', code: '', target: { tagName: 'BODY' },
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  cancelable: true, defaultPrevented: false,
  preventDefault() { this.defaultPrevented = true; },
  ...over,
});

test('STATIC: pack-1 selected style uses inverted colours, not an outline', () => {
  assert.ok(cssSource.includes('html[data-pack="1"] #frame-error button.is-selected'), 'pack-1 selected style exists');
  assert.ok(cssSource.includes('background: var(--fg)'), 'selected background is inverted fg');
  assert.ok(cssSource.includes('color: #161616'), 'selected text is inverted');
  const m = cssSource.match(/html\[data-pack="1"\] #frame-error button\.is-selected\s*\{[^}]*\}/);
  assert.ok(m, 'selected block found');
  assert.doesNotMatch(m[0], /outline:\s*2px/, 'selected uses no outline');
});

test('initial state marks Retry (pack 1)', () => {
  const h = buildGameHarness(1);
  const ok = h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
  assert.equal(ok, true);
  assert.equal(h.errEl.hidden, false);
  assert.ok(h.retry.classList.contains('is-selected'), 'initial Retry is marked');
  assert.ok(!h.cont.classList.contains('is-selected'), 'Continue is not marked initially');
});

test('after Down the Continue button carries the selected state and Retry does not', () => {
  const h = buildGameHarness(1);
  h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave-quit', showContinue: true });
  assert.ok(h.retry.classList.contains('is-selected'));
  h.api.runModalKey(keyEvent({ code: 'ArrowDown', key: 'ArrowDown' }), { action: 'down' });
  assert.ok(h.cont.classList.contains('is-selected'), 'after Down Continue is marked');
  assert.ok(!h.retry.classList.contains('is-selected'), 'after Down Retry is not marked');
  assert.equal(h.documentStub.activeElement, h.cont, 'focus follows selection');
});

test('after Down + 5 the panel continues (game modal)', () => {
  const h = buildGameHarness(1);
  h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
  h.api.runModalKey(keyEvent({ code: 'ArrowDown', key: 'ArrowDown' }), { action: 'down' });
  assert.ok(h.cont.classList.contains('is-selected'));
  h.api.runModalKey(keyEvent({ code: 'Digit5', key: '5' }), { action: 'confirm' });
  assert.equal(h.cont.clickCount, 1, 'Digit5 activates the marked Continue');
  assert.equal(h.errEl.hidden, true, 'panel retires after Down+5');
});

test('holding an arrow does not auto-repeat the toggle', () => {
  const h = buildGameHarness(1);
  h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
  h.api.runModalKey(keyEvent({ code: 'ArrowDown', key: 'ArrowDown' }), { action: 'down' });
  assert.ok(h.cont.classList.contains('is-selected'));
  h.api.runModalKey(keyEvent({ code: 'ArrowDown', key: 'ArrowDown', repeat: true }), { action: 'down' });
  assert.ok(h.cont.classList.contains('is-selected'), 'repeat does not toggle back');
  assert.ok(!h.retry.classList.contains('is-selected'));
});

test('packs 2-6 do not mark selection', () => {
  for (const packId of [2, 5]) {
    const h = buildGameHarness(packId);
    h.api.showFrameError('저장 실패: fixture', { retryAction: 'resave', showContinue: true });
    assert.ok(!h.retry.classList.contains('is-selected'), `pack ${packId}: no marking`);
    assert.ok(!h.cont.classList.contains('is-selected'), `pack ${packId}: no marking on continue`);
    h.api.runModalKey(keyEvent({ code: 'ArrowDown', key: 'ArrowDown' }), { action: 'down' });
    assert.ok(!h.retry.classList.contains('is-selected'), `pack ${packId}: arrow does not mark`);
    assert.ok(!h.cont.classList.contains('is-selected'), `pack ${packId}: arrow does not mark cont`);
  }
});

test('dismiss panels mark only the visible Continue', () => {
  const h = buildGameHarness(1);
  h.api.showFrameError('설정을 저장하지 못했습니다.', { retryAction: 'dismiss', showContinue: true });
  assert.equal(h.retry.hidden, true);
  assert.ok(h.cont.classList.contains('is-selected'), 'dismiss marks Continue');
  assert.ok(!h.retry.classList.contains('is-selected'), 'dismiss does not mark hidden retry');
});

// r3 PROBLEM 1: a non-arrow focus move (Tab, pointer press released off the
// button) must keep the marking and OK/5 in agreement. Native rule:
// NewGameSub_drawYesNo 0x59600 draws its selected option on every render, so
// the marked button is the one OK activates.
test('game modal: Tab focusin moves the marking and 5 activates the marked button', () => {
  const h = buildGameHarness(1);
  h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
  assert.ok(h.retry.classList.contains('is-selected'), 'open marks Retry');
  assert.equal(h.documentStub.activeElement, h.retry, 'open focuses Retry');
  h.dispatchFocusIn(h.cont);
  assert.ok(h.cont.classList.contains('is-selected'), 'Tab to Continue moves the marking');
  assert.ok(!h.retry.classList.contains('is-selected'), 'Tab to Continue unmarks Retry');
  h.api.runModalKey(keyEvent({ code: 'Digit5', key: '5' }), { action: 'confirm' });
  assert.equal(h.cont.clickCount, 1, '5 activates the marked Continue');
  assert.equal(h.retry.clickCount, 0, '5 does not activate the unmarked Retry');
  assert.equal(h.errEl.hidden, true, 'panel retires after Tab+5');
});

test('game modal: 5 activates the marked button even if focus disagrees', () => {
  const h = buildGameHarness(1);
  h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
  assert.ok(h.retry.classList.contains('is-selected'), 'open marks Retry');
  // Focus moved without a focusin sync (the pre-fix Tab path): the browser
  // focus is on Continue while Retry is still the marked button.
  h.documentStub.activeElement = h.cont;
  assert.ok(h.retry.classList.contains('is-selected'), 'Retry is still marked');
  h.api.runModalKey(keyEvent({ code: 'Digit5', key: '5' }), { action: 'confirm' });
  assert.equal(h.retry.clickCount, 1, '5 activates the marked Retry, not the focused Continue');
  assert.equal(h.cont.clickCount, 0, '5 does not activate the focused but unmarked Continue');
});

// r3 PROBLEM 1 (title path): the title dismiss block must behave the same as
// the in-game block the existing tests cover.
test('title block: Tab focusin moves the marking and 5 activates the marked button', () => {
  const h = buildGameHarness(1);
  h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'dismiss', showContinue: true });
  // Dismiss marks only Continue; use a resave panel for the title block too
  // (the block requires frameErrorOwnsGameplay, true for both modes).
  h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
  assert.ok(h.retry.classList.contains('is-selected'), 'open marks Retry');
  h.dispatchFocusIn(h.cont);
  assert.ok(h.cont.classList.contains('is-selected'), 'Tab to Continue moves the marking (title)');
  assert.ok(!h.retry.classList.contains('is-selected'), 'Tab to Continue unmarks Retry (title)');
  h.api.runTitleKey(keyEvent({ code: 'Digit5', key: '5' }), { action: 'confirm' });
  assert.equal(h.cont.clickCount, 1, 'title 5 activates the marked Continue');
  assert.equal(h.retry.clickCount, 0, 'title 5 does not activate the unmarked Retry');
  assert.equal(h.errEl.hidden, true, 'panel retires after title Tab+5');
});

test('title block: 5 activates the marked Retry when focus disagrees', () => {
  const h = buildGameHarness(1);
  h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
  assert.ok(h.retry.classList.contains('is-selected'), 'open marks Retry');
  h.documentStub.activeElement = h.cont;
  assert.ok(h.retry.classList.contains('is-selected'), 'Retry is still marked (title)');
  h.api.runTitleKey(keyEvent({ code: 'Digit5', key: '5' }), { action: 'confirm' });
  assert.equal(h.retry.clickCount, 1, 'title 5 activates the marked Retry');
  assert.equal(h.cont.clickCount, 0, 'title 5 does not activate the focused Continue');
});

// r3 PROBLEM 2: reload mode is not keyboard-owned (frameErrorOwnsGameplay is
// false), so its single button is never drawn selected. Native rule:
// NewGameSub_drawYesNo 0x59600 is only the two-option popup; the reload-mode
// asset-failure panel is not that popup.
test('reload-mode panel has no is-selected button', () => {
  const h = buildGameHarness(1);
  const ok = h.api.showFrameError('이미지를 불러오지 못했습니다.', {});
  assert.equal(ok, true);
  assert.equal(h.api.getMode(), 'reload', 'panel is in reload mode');
  assert.equal(h.api.frameErrorOwnsGameplay(), false, 'reload mode is not keyboard-owned');
  assert.equal(h.errEl.hidden, false, 'panel is visible');
  assert.ok(!h.retry.classList.contains('is-selected'), 'reload Retry is not marked');
  assert.ok(!h.cont.classList.contains('is-selected'), 'reload Continue is not marked');
  h.dispatchFocusIn(h.retry);
  assert.ok(!h.retry.classList.contains('is-selected'), 'focusin in reload mode does not mark');
  assert.ok(!h.cont.classList.contains('is-selected'), 'focusin in reload mode marks neither');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-01-title-unmute-views.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-01-title-unmute-views", async () => {
      const flush = __imp_0_flush;
// S16-01: the web-shell sound toggle (M / the ?inspect=1 sound button) must
// not silence the title music while a title sub-view is open.
//
// Native ground truth (libroomofprey1.arm32):
//  - MenuFrame_SetElementFunc 0x51ee4 loads and plays BG08 on every install:
//    0x51f24 mov r0,#8; 0x51f28 bl SM_loadBgSoundClip; 0x51f2c mov r0,#1;
//    0x51f30 bl SM_PlayBg.
//  - No title sub-view owner stops or frees it: NewGame_SetElementFunc
//    0x59ed4 and NewGameSub_SetElementFunc 0x59554 install MainFrame_Null
//    without a sound call; KeywordMenu_OnMsgOpen 0x4cec4 (ending list) and
//    KeywordDscMenu_OnMsgOpen 0x4bd44 (ending detail) reach no SM_* function.
//  - The APK has no mute at all, so BG08 keeps playing in every title view.
//
// The port's shell mute releases the player (audioOwner.setMuted) and the
// unmute asks desiredTrackKey() which track to restart. titleTrackKeyForView
// is the production owner of that choice, so these tests drive the real
// toggleSoundMuted -> unlockAudio -> ensureTrack path.

function hostFor(view) {
  const h = titleHost('new', { menuOptions: view === 'ending-detail' ? { endings: [0] } : {} });
  assert.equal(h.menu.state.view, 'new', 'fixture starts in the 게임시작 sub-menu');
  if (view === 'new') return h;
  if (view === 'confirm') h.menu.pressKey('ok');
  if (view === 'delete-notice') {
    h.menu.pressKey('ok');
    h.menu.showDeleteNotice('삭제 완료');
  }
  if (view === 'endings' || view === 'ending-detail') {
    h.menu.pressKey('down');
    h.menu.pressKey('down');
    h.menu.pressKey('ok');
    if (view === 'ending-detail') h.menu.pressKey('ok');
  }
  assert.equal(h.menu.state.view, view);
  return h;
}

const VIEWS = ['new', 'confirm', 'delete-notice', 'endings', 'ending-detail'];

for (const view of VIEWS) {
  test(`S16-01: unmute inside title view '${view}' restarts BG08`, async () => {
    const h = hostFor(view);
    h.c.ensureTrack('bgm:8', h.c.request);
    await flush();
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
    assert.equal(h.state.plays.length, 1);
    assert.equal(h.c.desiredTrackKey(), 'bgm:8',
      `${view} is a BGM-owning title view (MenuFrame_SetElementFunc 0x51f24-0x51f30)`);

    assert.equal(h.c.toggleSoundMuted(), true, 'first M mutes and releases the clip');
    assert.equal(h.c.audioOwner.snapshot().bgmKey, null);

    assert.equal(h.c.toggleSoundMuted(), false, 'second M unmutes');
    await flush();
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8',
      `${view}: the native title owner never loses BG08, so unmute must restart it`);
    assert.equal(h.state.plays.length, 2, `${view}: exactly one replacement play`);
    assert.equal(h.state.plays[1].src, h.state.plays[0].src, `${view}: the same BG08 asset restarts`);
  });
}

test('S16-01: unmute on the main menu still restarts BG08', async () => {
  const h = titleHost('main');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.plays.length, 1);
  h.c.toggleSoundMuted();
  h.c.toggleSoundMuted();
  await flush();
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(h.state.plays.length, 2);
});

test('S16-01: Help keeps the bgm-owning choice (MainFrame_Null Show/Hide)', async () => {
  const h = secondaryHost('help');
  assert.equal(h.c.secondary?.kind, 'help');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.plays.length, 1);
  h.c.toggleSoundMuted();
  assert.equal(h.c.audioOwner.snapshot().bgmKey, null);
  h.c.toggleSoundMuted();
  await flush();
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(h.state.plays.length, 2);
});

for (const overlay of ['ranking', 'exit']) {
  test(`S16-01: the ${overlay} overlay still owns silence across mute/unmute`, async () => {
    const h = titleHost('main');
    h.c.ensureTrack('bgm:8', h.c.request);
    await flush();
    assert.equal(h.state.plays.length, 1);
    if (overlay === 'ranking') h.c.rankingOverlay = { controller: {}, mount: {}, layer: null };
    else h.c.exitOverlay = { visible: true };
    assert.equal(h.c.desiredTrackKey(), 'stop',
      `NetMenu_OnMsgOpen 0x58708 frees the clip; the exit overlay owns the screen`);
    h.c.toggleSoundMuted();
    h.c.toggleSoundMuted();
    await flush();
    assert.equal(h.state.plays.length, 1, `${overlay}: unmute must not start a title clip`);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
  });
}

test('S16-01: the title Options page keeps its silent hold on unmute', async () => {
  const h = titleHost('main');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.plays.length, 1);
  // OptionMenu_OnMsgOpen 0x5a930 frees the BG08 clip; the host holds the
  // options session and re-installs MenuFrame 0x51ee4 only on close.
  h.c.isOptionsAudioHeld = () => true;
  h.c.toggleSoundMuted();
  h.c.toggleSoundMuted();
  await flush();
  assert.equal(h.state.plays.length, 1, 'no generic-gesture restart inside Options');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-audio", async () => {
const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const linkedText = loadLinkedText(JSON.parse(fs.readFileSync(new URL('../public/assets/linked-text.json', __TESTS_URL), 'utf8')));
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node);
function actual(name) {
  const matches = nodes.filter(node => node?.id?.name === name
    || node?.declarations?.some(decl => decl.id?.name === name));
  assert.equal(matches.length, 1, `unique production declaration ${name}`);
  return source.slice(matches[0].start, matches[0].end);
}
const definitions = [
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard',
  'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
  'installFirstGestureHooks', 'trackKeyFor', 'pack1MinigameTrackKey',
  'titleTrackKeyForView', 'desiredTrackKey', 'ensureTrack', 'unlockAudio',
  'openRankingOverlay', 'toggleSoundMuted',
  'processEffects', 'ensureCreditsOwner',
  'setBgmEnabled', 'stopBgmPlayback', 'serviceNativeMapBgm',
].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

function fixture(pack = 1, { readyState = 4, blockedPlay = 0, webAudio = false } = {}) {
  const players = [], calls = [], listeners = new Map(), ctxCalls = [], gains = [];
  let playCount = 0;
  const noop = () => {};
  const audioCtx = {
    state: 'running',
    destination: {},
    createMediaElementSource: () => ({ connect: noop }),
    createGain: () => {
      const node = { gain: { value: -1 }, connect: noop };
      gains.push(node);
      return node;
    },
    resume() {
      ctxCalls.push('resume');
      audioCtx.state = 'running';
      return Promise.resolve();
    },
  };
  const context = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', request: 1,
    gate: { isCurrent: token => token === context.request, issue: () => context.request + 1 },
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: true,
    session: { wait: null }, lastSnap: { bgm: { id: 3, enabled: 1 } },
    mg: null, rankingOverlay: null, titleMenu: null, manifest: {},
    bgmAudio: (_manifest, id) => ({ src: `bg-${id}.ogg` }),
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    notify: noop, toggleFullscreen: noop,
    document: { addEventListener: (name, fn) => listeners.set(name, fn) },
    window: { matchMedia: () => ({ matches: false }), addEventListener: noop },
  });
  vm.runInContext(definitions, context);
  context.audioOwner = context.createAudioOwner({
    nativeSoundPool: pack === 1,
    ...(webAudio ? { createAudioContext: () => audioCtx } : {}),
    createPlayer(src) {
      const el = {
        src, originalSrc: src, currentTime: 0, volume: 1, readyState, paused: true, removed: false,
        play() {
          el.paused = false;
          calls.push({ op: 'play', src });
          playCount++;
          return playCount === blockedPlay
            ? Promise.reject(Object.assign(new Error('gesture required'), { name: 'NotAllowedError' }))
            : Promise.resolve();
        },
        pause() { el.paused = true; calls.push({ op: 'stop', src }); },
        removeAttribute() { el.removed = true; el.src = ''; calls.push({ op: 'free', src }); },
        load: noop,
      };
      players.push(el);
      calls.push({ op: 'load', src });
      return el;
    },
  });
  return { context, players, calls, listeners, audioCtx, ctxCalls, gains,
    run: code => vm.runInContext(code, context),
    gesture: () => listeners.get('pointerup')({ isTrusted: true }),
  };
}

// MiniGame_LoadRes 0x561d8 releases BGM, but its common SM_PlayBg(1)
// at 0x56274/0x56278 records a pending retained-index request even for
// IDs0/2. Their Render 0x55064 skips its own service, but timerCB 0x568c8
// unconditionally calls CheckPlayBGM: 0x5ca8c/0x5ca88 reloads the index,
// then 0x5ca54 plays it on a later callback. Actual LoadRes+Initialize and
// sound-manager execution confirm BG03 replay for IDs0/2. Thus S16-03's
// sustained-silence premise is rejected. These tests pin selection only;
// they do not claim port/native callback timing parity.
for (const [id, key] of [[0, 'bgm:3'], [1, 'bgm:3'], [2, 'bgm:3'],
  [3, 'bgm:2'], [4, 'bgm:2'], [5, 'bgm:2'], [6, 'bgm:2']]) {
  test(`S16-03 mini${id} retry keeps the native eventual music selection`, async () => {
    const f = fixture();
    f.context.mg = { id };
    f.context.session.wait = 'minigame';
    f.context.lastSnap.bgm.id = Number(key.slice(4));
    f.run(`audioOwner.stopBgm(); ensureTrack(pack1MinigameTrackKey(${id}), request)`);
    await flush();
    const before = f.calls.filter(call => call.op === 'play').length;
    f.gesture();
    await flush();
    assert.equal(f.run('desiredTrackKey()'), key);
    assert.equal(f.context.audioOwner.snapshot().bgmKey, key);
    const afterGesture = before + (id === 0 || id === 2 ? 1 : 0);
    assert.equal(f.calls.filter(call => call.op === 'play').length, afterGesture);
    f.context.audioOwner.setMuted(true);
    f.context.audioOwner.setMuted(false);
    f.gesture();
    await flush();
    assert.equal(f.context.audioOwner.snapshot().bgmKey, key);
    assert.equal(f.calls.filter(call => call.op === 'play').length, afterGesture + 1);
  });
}

test('S16-03 other packs keep the room snapshot selection during minigames', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const f = fixture(pack);
    f.context.mg = { id: 0 };
    f.context.session.wait = 'minigame';
    assert.equal(f.run('desiredTrackKey()'), 'bgm:3');
  }
});

// NetMenu_OnMsgOpen 0x58708 -> res_freeBGMSound 0x5c62c stops/frees
// the clip. NetMenu_ShowNotify 0x58250 is bx lr. MenuFrame's return
// installs BG08 again at 0x51f24..0x51f30, after the network owner leaves.
test('S16-04 actual ranking owner holds music through gestures and mute recovery until return', async () => {
  const f = fixture();
  const noop = () => {};
  let intent;
  const layer = { hidden: true, querySelector: () => null };
  Object.assign(f.context, {
    screen: 'title', titleMenu: { state: { view: 'main' } },
    closeExitOverlay: noop, localStorage: {}, nativeRankReadPending: false,
    loadRank: () => null, createNativeNetworkMenu: () => ({}),
    ensureRankingLayer: () => layer,
    mountNativeNetworkMenu: (_doc, _layer, _controller, options) => {
      intent = options.onIntent;
      return { unmount: noop };
    },
    lastPanelSig: null, syncChrome: noop, paintRankingOverlay: noop,
    requestTitlePaint: noop, focusTitleSelection: noop,
  });
  f.run("ensureTrack('bgm:8', request)");
  await flush();
  assert.equal(f.run('openRankingOverlay()'), true);
  assert.equal(f.context.audioOwner.snapshot().bgmKey, 'stop');
  const before = f.calls.filter(call => call.op === 'play').length;
  f.gesture();
  f.run('toggleSoundMuted(); toggleSoundMuted()');
  f.run("ensureTrack('bgm:8', request, { retry: true })");
  await flush();
  assert.equal(f.calls.filter(call => call.op === 'play').length, before);
  assert.ok(f.context.rankingOverlay);
  intent({ type: 'return-main', selection: 3, restoreBgm: 8 });
  await flush();
  assert.equal(f.context.rankingOverlay, null);
  assert.equal(f.context.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(f.calls.filter(call => call.op === 'play').length, before + 1);
});

// GameOver_StepLoad 0x3e250..0x3e260 unconditionally loads clip 7 and
// plays it. LoadBGMSound 0x5c950/0x5c960 creates/replaces the clip even
// for the same asset; MC_mdaClipCreate 0x63098..0x630bc allocates its
// separate handle. One loader initialization therefore starts at zero.
test('S16-05 credits reload BG07 once even when the ending already plays it', async () => {
  const f = fixture();
  f.context.session.wait = 'credits';
  f.run("ensureTrack('bgm:7', request)");
  await flush();
  f.players[0].currentTime = 42;
  f.run("processEffects([{ type: 'credits' }], request)");
  await flush();
  assert.equal(f.players.length, 2, 'StepLoad replaces the old BG07 clip');
  assert.equal(f.players[0].removed, true);
  assert.equal(f.players[1].currentTime, 0);
  const noop = () => {};
  Object.assign(f.context, {
    halt: null, lastSnap: { wait: 'credits', mapId: 33 }, terminalCredits: null,
    terminalGo: null, terminalOccurrence: 0, terminalSessionToken: 1,
    terminalNoteSessionRef: noop, destroyTerminalCredits: noop,
    linkedText, createNativeCredits, getLinkedText,
    renderer: { font: { drawGlyph: noop } },
  });
  const first = f.run('ensureCreditsOwner()');
  await first.preflight;
  assert.equal(f.run('ensureCreditsOwner()'), first);
  f.gesture();
  await flush();
  assert.equal(f.players.length, 2, 'owner installation and gesture coalesce with the new clip');
  assert.equal(f.calls.filter(call => call.op === 'play').length, 2);
});

function installSwap(f, pack = 1) {
  const noop = () => {};
  Object.assign(f.context, {
    // releaseMap 0x50be0 -> SM_ReleaseEffSnd 0x5c3c4 is a no-op. Run
    // swapSession with its real decorator, preserving every SFX assertion.
    trackNativeNotebookColor,
    quickSaveGen: 0, destroyMinigame: noop, closeNativeMenuSilent: noop,
    closeTitleMenuSilent: noop, paintOwner: { reset: noop }, stopTimer: noop,
    portraits: { reset: noop }, placedSprites: { reset: noop },
    minimapController: { forceClose: noop }, dialogueKeyOf: () => null,
    syncChrome: noop, renderGame: noop, INSPECT: false,
    nextSession: { gamePack: { id: pack }, wait: null,
      snapshot: () => ({ mapId: 0, bgm: { stopped: true } }) },
  });
  f.run(actual('swapSession'));
}

// GameFrame_ReleaseRes 0x3d22c -> releaseMap 0x50bdc/0x50be0:
// SM_ReleaseBgSnd frees BGM, but SM_ReleaseEffSnd 0x5c3c4 is bx lr.
// Session/map installation must retain the global sample bank and streams.
test('S16-06 actual Pack1 session swap preserves a live effect; master mute still stops it', async () => {
  const f = fixture();
  installSwap(f);
  f.context.audioOwner.playSfx('eff-4.ogg');
  await flush();
  assert.equal(f.context.audioOwner.snapshot().liveSfx, 1);
  const stream = f.players.find(el => !el.removed && !el.paused);
  assert.ok(stream);
  f.run('swapSession(nextSession)');
  await flush();
  assert.equal(f.context.request, 2);
  assert.equal(f.context.audioOwner.snapshot().liveSfx, 1);
  assert.equal(stream.paused, false);
  assert.equal(stream.removed, false);
  f.run('toggleSoundMuted()');
  assert.equal(f.context.audioOwner.snapshot().liveSfx, 0);
  assert.equal(stream.removed, true);
});

test('S16-06 a pending Pack1 sample play crosses the actual session swap', async () => {
  const f = fixture(1, { readyState: 0 });
  installSwap(f);
  assert.equal(f.context.audioOwner.playSfx('eff-4.ogg'), 'pending-load');
  const loader = f.players[0];
  f.run('swapSession(nextSession)');
  loader.readyState = 4;
  loader.oncanplaythrough();
  await flush();
  assert.equal(f.calls.filter(call => call.op === 'play' && call.src === 'eff-4.ogg').length, 1);
  assert.equal(f.context.audioOwner.snapshot().liveSfx, 1);
});

test('S16-06 other-pack session swaps and explicit full reset retain effect cleanup', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const f = fixture(pack);
    installSwap(f, pack);
    f.context.audioOwner.playSfx('eff-4.ogg');
    await flush();
    f.run('swapSession(nextSession)');
    assert.equal(f.context.audioOwner.snapshot().liveSfx, 0);
    assert.equal(f.players[0].removed, true);
  }
  const f = fixture();
  f.context.audioOwner.playSfx('eff-4.ogg');
  await flush();
  f.context.audioOwner.resetSession();
  assert.equal(f.context.audioOwner.snapshot().liveSfx, 0);
});

// SoundMgr_extern_init 0x5c23c/0x5c24c initializes _iBgIdx=0.
// LoadBGMSound 0x5c924..0x5c938 returns while BGM is off, before the
// index stores 0x5c9a4/0x5c9ac. GameFrame_Process 0x3dd94 services BGM
// before firstDraw's PlayBg at 0x3ddb0; CheckAndPlayBGM 0x5ca8c/0x5ca88
// later reloads the retained default. This stale BG00 is an original bug.
test('ROP1-B59 cold BGM-OFF launch then in-game enable loads the latest room track in delayed phases', async () => {
  const f = fixture();
  f.context.screen = 'title';
  f.run('setBgmEnabled(false)');
  f.run("ensureTrack('bgm:8', request)");
  f.context.screen = 'game';
  f.run("audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:3' }); ensureTrack('bgm:3', request, { nativeMapLoad: true })");
  assert.equal(f.players.length, 0, 'disabled title and room requests remember selection without creating players');
  f.run('stopBgmPlayback({ nativeFree: true })');
  f.context.isOptionsAudioHeld = () => true;
  f.run('setBgmEnabled(true)');
  assert.equal(f.players.length, 0, 'enabling inside options cannot load or play');
  f.context.isOptionsAudioHeld = () => false;
  f.context.audioOwner.markNativeRoomReturn();
  f.run('serviceNativeMapBgm(request, true); ensureTrack(desiredTrackKey(), request)');
  assert.equal(f.players.length, 0);
  assert.equal(f.context.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.context.audioOwner.snapshot().nativeRoomPhase, 'requested');
  f.run('serviceNativeMapBgm(request, true); ensureTrack(desiredTrackKey(), request)');
  assert.equal(f.players.length, 1);
  assert.equal(f.players[0].originalSrc, 'bg-3.ogg');
  assert.equal(f.calls.filter(call => call.op === 'play').length, 0, 'reload-only owner call');
  f.run('serviceNativeMapBgm(request, true)');
  await flush();
  assert.equal(f.context.audioOwner.snapshot().bgmKey, 'bgm:3');
  assert.equal(f.calls.filter(call => call.op === 'play').length, 1);
});

function installTitleLifecycle(f, view = 'title') {
  const noop = () => {};
  Object.assign(f.context, {
    screen: 'title', titleMenu: { state: { view } }, mg: null, paused: false,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0,
    pendingCheckpointPlaytimeResume: null, lastPlaytimeTick: 0,
    pack1HostBoundary: { flush: noop }, gameTouchClock: () => 1000,
    pauseTimerForAppHide: noop, resumeTimerAfterAppShow: noop,
    titleFrame: 0, TITLE_FRAME_COUNT: 16, titleLayout: { background: {} },
    singleImage: () => ({ src: 'art', format: 'png' }), childItems: () => [], titleOps: () => [],
    renderer: { render: async () => 'painted', present: () => f.calls.push({ op: 'present' }) },
  });
  f.run(actual('drawTitle'));
  const at = source.indexOf("document.addEventListener('visibilitychange'");
  const block = nodes.filter(node => node?.type === 'IfStatement' && node.start < at && node.end > at);
  assert.equal(block.length, 1, 'actual background lifecycle block');
  f.run(source.slice(block[0].start, block[0].end));
  return hidden => {
    f.context.document.hidden = hidden;
    f.listeners.get('visibilitychange')();
  };
}

// TitleFrame_ShowNotify 0x5dd30/0x5dd34 only clears the first-render latch.
// Render 0x5dea8/0x5deb8 reaches PlayBg at 0x5e124..0x5e130 next time;
// that explicit call precedes drawing at 0x5e138. timerCB 0x568c8 also
// services BGM after MainFrame_Render, without moving the explicit call.
// MainFrame_ShowNotify 0x4e260/0x4e280 does not issue a new PlayBgmSound.
test('S16-V01 / S07-02 title held clip resumes inside Show, while a released player waits for title render before graphics', async () => {
  // 1. Held clip (Approved ROP1-B95 + S07-02): MainFrame_ShowNotify 0x4e280 ->
  // ResumeSound 0x5c3c8 resumes the paused player inside Show before drawTitle.
  const held = fixture();
  const heldVisibility = installTitleLifecycle(held);
  held.run("ensureTrack('bgm:8', request)");
  await flush();
  held.players[0].currentTime = 42;
  heldVisibility(true);
  heldVisibility(false);
  await flush();
  assert.equal(held.players.length, 1);
  assert.equal(held.players[0].paused, false);
  assert.equal(held.players[0].currentTime, 42);
  assert.equal(held.calls.filter(call => call.op === 'play').length, 2, 'ResumeSound resumes held BG08 inside Show');
  held.gesture();
  await held.run('drawTitle(request)');
  await flush();
  assert.equal(held.players.length, 1);
  assert.equal(held.calls.filter(call => call.op === 'play').length, 2);

  // 2. Released player: AudioBridge.resumeMusic returns -1, so TitleFrame_Render
  // 0x5e128 requests playback on the next render before graphics at 0x5e138.
  const f = fixture();
  const visibility = installTitleLifecycle(f);
  f.run("ensureTrack('bgm:8', request)");
  await flush();
  visibility(true);
  f.context.audioOwner.pauseBgm(); // release hold so Show enters deferBgmToRender
  visibility(false);
  f.gesture();
  await flush();
  assert.equal(f.calls.filter(call => call.op === 'play').length, 1, 'released player waits for TitleFrame_Render');
  f.context.renderer.render = async () => {
    f.calls.push({ op: 'render' });
    assert.equal(f.calls.filter(call => call.op === 'play').length, 2, 'TitleFrame_Render requests playback before graphics');
    return 'busy';
  };
  await f.run('drawTitle(request)');
  assert.equal(f.calls.filter(call => call.op === 'play').length, 2, 'the render callback owns audio even if the web paint is busy');
  f.context.renderer.render = async () => 'painted';
  await f.run('drawTitle(request)');
  await flush();
  assert.equal(f.players.length, 2);
  assert.equal(f.players[1].currentTime, 0);
  const graphics = f.calls.findIndex(call => call.op === 'render');
  assert.ok(f.calls.findLastIndex(call => call.op === 'play') < graphics, 'explicit PlayBg precedes title graphics');
  await f.run('drawTitle(request)');
  assert.equal(f.players.length, 2, 'only the first render callback restarts');
});

test('S16-V01 blocked render-owned play keeps real gesture recovery', async () => {
  const f = fixture(1, { blockedPlay: 2 });
  const visibility = installTitleLifecycle(f);
  f.run("ensureTrack('bgm:8', request)");
  await flush();
  visibility(true);
  visibility(false);
  await f.run('drawTitle(request)');
  await flush();
  assert.equal(f.context.audioOwner.snapshot().blocked, true);
  f.gesture();
  await flush();
  assert.equal(f.context.audioOwner.snapshot().ok, true);
  // Approved ROP1-B95 (S16-02): the resumed play is the same element. Autoplay
  // rejection still releases it, and the gesture builds one replacement.
  assert.equal(f.players.length, 2);
});

test('S16-V01 an in-flight render cannot consume a newer released-player hide/show intent', async () => {
  const f = fixture();
  const visibility = installTitleLifecycle(f);
  f.run("ensureTrack('bgm:8', request)");
  await flush();
  visibility(true);
  f.context.audioOwner.pauseBgm();
  visibility(false);
  let resolvePaint;
  f.context.renderer.render = () => new Promise(resolve => { resolvePaint = resolve; });
  const oldRender = f.run('drawTitle(request)');
  const playsAtStart = f.calls.filter(call => call.op === 'play').length;
  visibility(true);
  f.context.audioOwner.pauseBgm();
  visibility(false);
  resolvePaint('painted');
  await oldRender;
  assert.equal(f.players.length, 2, 'completion of the old graphics cannot consume the newer foreground intent');
  assert.equal(f.calls.filter(call => call.op === 'play').length, playsAtStart);
  assert.equal(f.players[1].paused, true);
  f.context.renderer.render = async () => 'painted';
  await f.run('drawTitle(request)');
  await flush();
  assert.equal(f.players.length, 3, 'the following render restarts the released clip');
  assert.equal(f.calls.filter(call => call.op === 'play').length, playsAtStart + 1);
});

test('S16-V01 / S07-02 main-menu foreground resumes held BG08 inside Show and other packs retain foreground recovery', async () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const f = fixture(pack);
    const visibility = installTitleLifecycle(f, pack === 1 ? 'main' : 'title');
    f.run("ensureTrack('bgm:8', request)");
    await flush();
    visibility(true);
    visibility(false);
    await flush();
    if (pack === 1) {
      // MainFrame_ShowNotify 0x4e280 -> ResumeSound 0x5c3c8 resumes the B95-held
      // player inside Show before the next MenuFrame_Render flush.
      assert.equal(f.calls.filter(call => call.op === 'play').length, 2);
      Object.assign(f.context, {
        appHidden: false, lastTick: 950, TITLE_CADENCE_MS: 50, titleMount: null,
        gameFrame: 12, rankingOverlay: null, exitOverlay: null,
        requestAnimationFrame() {}, processNativeTitleContinue: () => false,
        processNativeTitleDismiss() {},
        paintTitleMenuOverlay: async () => { f.calls.push({ op: 'present' }); return 'painted'; },
        reportError(error) { throw error; },
      });
      f.run(actual('frameLoop'));
      f.run('frameLoop(1000)');
      await flush();
      assert.ok(f.calls.findLastIndex(call => call.op === 'play') < f.calls.findIndex(call => call.op === 'present'));
    }
    assert.equal(f.calls.filter(call => call.op === 'play').length, 2);
    assert.equal(f.context.audioOwner.snapshot().ok, true);
  }
});

// Approved ROP1-B95 (S16-02): MainFrame_HideNotify 0x4e294 -> Stop 0x5c644 ->
// StopBgmSound 0x5c5e4 releases the APK player, while pack 1 hold-pauses and
// resumes the live element in place. When the browser suspends the Web Audio
// graph during hide, the held-resume retry path must still call AudioContext.resume().
test('S16-02 (ROP1-B95): held-resume with retry:true resumes a suspended AudioContext', async () => {
  const f = fixture(1, { webAudio: true });
  const visibility = installTitleLifecycle(f);
  f.run("ensureTrack('bgm:8', request)");
  await flush();
  f.players[0].currentTime = 8.205;
  f.audioCtx.state = 'suspended';
  assert.equal(f.context.audioOwner.pauseBgm({ holdPosition: true }), 'paused-held');
  assert.equal(f.context.audioOwner.startBgm('bgm:8', 'bg-8.ogg', { nativeShow: true }), 'resumed');
  await flush();
  assert.deepEqual(f.ctxCalls, [], 'non-retry resume does not touch the AudioContext');

  f.audioCtx.state = 'suspended';
  visibility(true);
  visibility(false);
  await f.run('drawTitle(request)');
  await flush();
  assert.deepEqual(f.ctxCalls, ['resume']);
  assert.equal(f.audioCtx.state, 'running');
  assert.equal(f.players.length, 1);
  assert.equal(f.players[0].currentTime, 8.205);
  assert.equal(f.context.audioOwner.snapshot().ok, true);
});

// Approved ROP1-B95 (S16-02) + ROP1-B94 (S16-01) + ROP1-B96 (S16-03) + S07-02:
// OptionMenu_OnMsgOpen 0x5a908 installs Null Hide/Show, but MainFrame_ShowNotify
// 0x4e280 unconditionally tail-calls ResumeSound 0x5c3c8 -> AudioBridge.resumeMusic
// 0x3be9c. With B95 holding the paused player and B96 keeping _pBgmClip across
// Options, Show resumes the held BG08 inside visibility(false) at 5.73s, and both
// touch exit (syncTitleDestinationMusic) and keyboard exit (unlockAudio) keep that
// live element playing without reloading from 0:00.
for (const route of ['touch', 'key']) {
  test(`S16-02 / S07-02 (ROP1-B95): hide/show inside title Options resumes held BG08 in Show and keeps it across ${route} exit`, async () => {
    const f = fixture(1, { webAudio: true });
    const noop = () => {};
    const visibility = installTitleLifecycle(f, 'main');
    Object.assign(f.context, {
      secondary: null, secondaryMount: null, secondaryMountSig: null,
      lastTitleSuspended: false, titleMount: null, exitOverlay: null, catalogs: {},
      titlePaintBusy: false, titlePaintWanted: false,
      LOGICAL_WIDTH: 240, LOGICAL_HEIGHT: 400,
      createMenuOwner, advanceOwner, restampState, createOptionsMenu, optionsKey, optionsTouch,
      sanitizeOptionValues: values => values ?? [5, 0, 0, 3, 0],
      unionEndingBytes: () => [0, 0, 0],
      currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
      liveVmEndingBytes: () => [0, 0, 0],
      ensureSecondaryLayer: () => null, focusSecondaryLeaf: noop, focusTitleSelection: noop,
      requestTitlePaint: noop, requestMenuPaint: noop, refreshTitleMount: noop, syncChrome: noop,
      nativeTitleReturnOwnsInput: () => false,
      commitOptionsTransaction: () => ({ ok: true }),
      sfxEnabled: true, setGameFps: noop, textRevealMode: 'basic', previewMenuSound: noop,
      choiceTabAvailable: () => false, secondaryTabIconTo: noop,
      sprites: new Map(),
      buildTitleMenuPlan: () => ({ ops: [] }),
      prepareAndPaintMenu: async () => 'painted',
      resolveTitleArt: async () => ({}),
      nogameNotebookOps: () => [],
      paintMenuPlan: noop,
      paintSecondaryOverlay: async () => ({ status: 'painted', point: f.context.secondaryRenderPoint() }),
      handleTitleIntent: noop, reportError: err => { throw err; },
    });
    f.context.titleMenu = {
      state: { view: 'main', anim: 1 },
      isCurrentPlan: () => true,
      paintIdentity: () => ({}),
      consumePaintIntent: () => null,
      commitPaint: () => f.context.titleMenu.state,
    };
    f.run([
      'isOptionsAudioHeld', 'sanitizeOptionValues', 'openSecondary', 'closeSecondary',
      'secondaryKeyCode', 'secondaryKey', 'secondaryTouchAt', 'secondaryRenderPoint',
      'stageAcceptedOptionsTouch', 'commitSecondaryRenderPoint', 'runOptionIntents',
      'runSecondaryEffect', 'secondaryOptionsCommit', 'syncTitleDestinationMusic',
      'paintTitleMenuOverlay',
    ].map(actual).join('\n'));

    f.run("ensureTrack('bgm:8', request)");
    await flush();
    f.players[0].currentTime = 5.73;
    assert.equal(f.run("openSecondary('options', { phase: 'nogame' })"), true);
    assert.equal(f.context.isOptionsAudioHeld(), true);
    assert.equal(f.players[0].paused, false);

    f.audioCtx.state = 'suspended';
    f.calls.length = 0;
    visibility(true);
    assert.equal(f.players[0].paused, true);
    visibility(false);
    await flush();
    assert.equal(f.players[0].paused, false, 'MainFrame_ShowNotify -> ResumeSound resumes held BG08 inside Show');
    assert.equal(f.players[0].currentTime, 5.73);
    assert.deepEqual(f.ctxCalls, ['resume']);
    assert.equal(f.audioCtx.state, 'running');
    assert.deepEqual(f.calls.map(c => c.op), ['stop', 'play']);
    f.calls.length = 0;

    if (route === 'touch') {
      f.context.secondaryTouchAt(230, 390);
      assert.equal(await f.context.paintTitleMenuOverlay(f.context.request), 'painted');
      await flush();
    } else {
      f.context.secondaryKey('cancel');
      await flush();
    }
    assert.equal(f.context.secondary, null);
    assert.equal(f.players.length, 1, 'live resumed BG08 element stays kept across Options exit (ROP1-B94)');
    assert.equal(f.players[0].removed, false);
    assert.equal(f.players[0].paused, false);
    assert.equal(f.players[0].currentTime, 5.73);
    assert.deepEqual(f.calls.map(c => c.op), route === 'touch' ? ['present'] : []);
    assert.equal(f.context.audioOwner.snapshot().ok, true);
    assert.equal(f.context.audioOwner.snapshot().held, undefined);
  });
}

// Approved ROP1-B96 (S16-03): OptionMenu_OnMsgOpen 0x5a930 freed BGM in the APK so
// OptionMenu_keyLR 0x5afd4 -> OptionMenu_SetValue 0x5af54 -> SM_SetVolume 0x5c4dc only
// updated effects while PlayBgmSound 0x5c6fc -> SetBgmVolume 0x5c4e0 applied the stored
// level on reload. With B96 keeping the live clip across title and in-game Options,
// changing the Sound row to OFF (0) must mute the kept BGM element immediately and keep
// it at gain 0 after leaving Options.
for (const webAudio of [true, false]) {
  test(`S16-03 (ROP1-B96): Sound OFF inside title Options mutes kept BG08 (${webAudio ? 'GainNode' : 'element'})`, async () => {
    const f = fixture(1, { webAudio });
    const noop = () => {};
    installTitleLifecycle(f, 'main');
    let savedOptions = [5, 0, 0, 3, 0];
    Object.assign(f.context, {
      secondary: null, secondaryMount: null, secondaryMountSig: null,
      lastTitleSuspended: false, titleMount: null, exitOverlay: null, catalogs: {},
      titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
      LOGICAL_WIDTH: 240, LOGICAL_HEIGHT: 400,
      createMenuOwner, advanceOwner, restampState, createOptionsMenu, optionsKey, optionsTouch,
      sanitizeOptionValues: values => values ?? [5, 0, 0, 3, 0],
      unionEndingBytes: () => [0, 0, 0],
      currentProfileSafe: () => ({ options: [...savedOptions], endings: [0, 0, 0] }),
      liveVmEndingBytes: () => [0, 0, 0],
      ensureSecondaryLayer: () => null, focusSecondaryLeaf: noop, focusTitleSelection: noop,
      requestTitlePaint: noop, requestMenuPaint: noop, refreshTitleMount: noop, syncChrome: noop,
      nativeTitleReturnOwnsInput: () => false,
      commitOptionsTransaction: options => {
        savedOptions = [...options];
        f.context.audioOwner.setVolume(options[0]);
        return { ok: true };
      },
      sfxEnabled: true, setGameFps: noop, textRevealMode: 'basic', previewMenuSound: noop,
      choiceTabAvailable: () => false, secondaryTabIconTo: noop,
      nativeMenu: { isOpen: () => false },
    });
    f.run([
      'volumeLevelFromPercent', 'isOptionsAudioHeld', 'sanitizeOptionValues',
      'openSecondary', 'closeSecondary', 'secondaryKeyCode', 'secondaryKey',
      'runOptionIntents', 'runSecondaryEffect', 'secondaryOptionsCommit',
    ].map(actual).join('\n'));

    f.run("ensureTrack('bgm:8', request)");
    await flush();
    f.players[0].currentTime = 4.2;
    const gainOf = () => (webAudio ? f.gains[0].gain.value : f.players[0].volume);
    assert.equal(gainOf(), 1);
    assert.equal(f.run("openSecondary('options', { phase: 'nogame' })"), true);
    assert.equal(f.players.length, 1);

    f.context.secondaryKey('left');
    assert.equal(f.context.secondary.leaf.values[0], 0);
    assert.equal(gainOf(), 0, 'Sound OFF mutes the kept BG08 clip inside Options');
    f.context.secondaryKey('right');
    assert.equal(f.context.secondary.leaf.values[0], 5);
    assert.equal(gainOf(), 1, 'restoring Sound ON un-mutes the kept BG08 clip');
    f.context.secondaryKey('left');
    assert.equal(f.context.secondary.leaf.values[0], 0);
    assert.equal(gainOf(), 0);

    // Approved ROP1-B104 (S15-01, round 9): cancel restores entry Sound ON (5); OK keeps Sound OFF (0).
    f.context.secondaryKey('cancel');
    await flush();
    assert.equal(f.context.secondary, null);
    assert.equal(gainOf(), 1, 'cancel restores kept BG08 clip gain to entry Sound ON');

    assert.equal(f.run("openSecondary('options', { phase: 'nogame' })"), true);
    f.context.secondaryKey('left');
    assert.equal(gainOf(), 0);
    f.context.secondaryKey('confirm');
    await flush();
    assert.equal(f.context.secondary, null);
    assert.equal(f.players.length, 1, 'kept BG08 clip is not recreated on Options exit');
    assert.equal(f.players[0].currentTime, 4.2);
    assert.equal(gainOf(), 0, 'kept BG08 clip remains muted back on the main menu');
  });
}

test('S16-03 (ROP1-B96): Sound OFF inside in-game notebook Options mutes kept room BGM', async () => {
  const f = fixture(1, { webAudio: true });
  const noop = () => {};
  let menuOpen = true;
  Object.assign(f.context, {
    screen: 'game', secondary: null, secondaryMount: null, secondaryMountSig: null,
    lastTitleSuspended: false, titleMount: null, exitOverlay: null, catalogs: {},
    lastPanelSig: null,
    createMenuOwner, advanceOwner, restampState, createOptionsMenu, optionsKey, optionsTouch,
    secondarySourceIngame: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    ensureSecondaryLayer: () => null, focusSecondaryLeaf: noop, focusTitleSelection: noop,
    requestTitlePaint: noop, requestMenuPaint: noop, refreshTitleMount: noop, syncChrome: noop,
    nativeTitleReturnOwnsInput: () => false,
    commitOptionsTransaction: options => {
      f.context.audioOwner.setVolume(options[0]);
      return { ok: true };
    },
    sfxEnabled: true, setGameFps: noop, textRevealMode: 'basic', previewMenuSound: noop,
    choiceTabAvailable: () => false, secondaryTabIconTo: noop,
    nativeMenu: { isOpen: () => menuOpen, close: () => { menuOpen = false; } },
  });
  f.run([
    'volumeLevelFromPercent', 'isOptionsAudioHeld', 'openSecondary', 'closeSecondary',
    'secondaryKeyCode', 'secondaryKey', 'runOptionIntents', 'runSecondaryEffect',
    'secondaryOptionsCommit',
  ].map(actual).join('\n'));

  f.context.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:3' });
  f.run("ensureTrack('bgm:3', request, { nativeMapLoad: true })");
  await flush();
  f.players[0].currentTime = 7.5;
  assert.equal(f.gains[0].gain.value, 1);

  assert.equal(f.run("openSecondary('options', { phase: 'ingame' })"), true);
  f.context.secondaryKey('left');
  assert.equal(f.context.secondary.leaf.values[0], 0);
  assert.equal(f.gains[0].gain.value, 0, 'Sound OFF mutes kept room BGM immediately');

  f.context.secondaryKey('right');
  assert.equal(f.context.secondary.leaf.values[0], 5);
  assert.equal(f.gains[0].gain.value, 1, 'restoring Sound ON un-mutes kept room BGM');
  f.context.secondaryKey('left');
  assert.equal(f.gains[0].gain.value, 0);

  // Approved ROP1-B104 (S15-01, round 9): cancel restores entry Sound ON (5); OK keeps Sound OFF (0).
  f.context.secondaryKey('cancel');
  await flush();
  assert.equal(f.context.secondary, null);
  assert.equal(f.gains[0].gain.value, 1, 'cancel restores kept room BGM gain to entry Sound ON');

  assert.equal(f.run("openSecondary('options', { phase: 'ingame' })"), true);
  f.context.secondaryKey('left');
  assert.equal(f.gains[0].gain.value, 0);
  f.context.secondaryKey('confirm');
  await flush();
  assert.equal(f.context.secondary, null);
  assert.equal(f.players.length, 1);
  assert.equal(f.players[0].currentTime, 7.5);
  assert.equal(f.gains[0].gain.value, 0, 'kept room BGM stays at gain 0 after Options closes');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-r23-minigame-same-track.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-r23-minigame-same-track", async () => {
// Approved ROP1-B246 (S16-04): MiniGame_LoadRes 0x561d0 calls releaseMap
// 0x561d8 (SM_ReleaseBgSnd 0x5c63c frees the room clip) and then loads BGM 3
// for ID1 at 0x56438/0x5643c (0x56344 branch) or BGM 2 for ID3 at
// 0x5649c/0x564a0 (0x56474 branch; IDs 4/5/6 at 0x56268/0x5626c via 0x5623c;
// IDs 0/2 load no clip) before the SM_PlayBg(1) tail at 0x56274/0x56278. The
// dispatch is the 0x56208..0x56218 addls-pc table at 0x56220 on
// _iCurMiniIdx. With the shipped data every origin room already plays that
// index, so the APK restarts the same track at 0:00 on a new clip. The port
// keeps the live element and playhead instead; a different or freed clip
// still releases and reloads from 0:00.

const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node);
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name || n?.declarations?.some(d => d.id.name === name));
  assert.ok(node, name);
  return source.slice(node.start, node.end);
}
const definitions = ['createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement',
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION',
  'mediaErrorOf', 'createAudioOwner', 'trackKeyFor', 'pack1MinigameTrackKey',
  'ensureTrack', 'desiredTrackKey', 'serviceNativeMapBgm', 'mountMinigame',
  'unlockAudio', 'toggleSoundMuted',
  'processEffects', 'nativeMapBgmKey'].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

function fixture() {
  const events = [], players = [];
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, muted: false, bgmEnabled: true,
    gate: { isCurrent: token => token === c.request }, playingBgmKey: null, bgmPlayOk: true,
    lastSnap: { bgm: { id: 3, enabled: 1 } },
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    soundBtn: { textContent: '', setAttribute: noop },
    session: { gamePack: { id: 1 }, wait: 'minigame' }, mg: null,
    manifest: {}, bgmAudio: (_m, id) => ({ src: `bg-${id}.ogg` }),
    notify: noop, installFirstGestureHooks: noop, MiniGameSession,
    panelMinigame: null, slateLimits: () => undefined, minigameAssets: () => ({}),
    destroyMinigame: noop, closeNativeMenuSilent: noop, pauseTimer: noop, syncChrome: noop,
    timerRun: { minutes: 0 }, lastPanelSig: null,
    pack1Gesture: {}, pauseWithBoundary: error => { throw error; },
    mountMiniGame: (_panel, deps) => ({ session: deps.session, controller: {} }),
  });
  vm.runInContext(definitions, c);
  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: true,
    createPlayer(src) {
      const el = {
        src, currentTime: src.startsWith('eff-') ? 0 : 42, loop: false, paused: true, readyState: 4,
        play() { this.paused = false; events.push(['play', src, this.loop, this.currentTime]); return Promise.resolve(); },
        pause() { this.paused = true; events.push(['stop', src]); },
        removeAttribute() { this.src = ''; events.push(['free', src]); }, load() { events.push(['load', src]); },
      };
      players.push(el); return el;
    },
  });
  return { c, events, players };
}

function enterMinigame(f, { roomTrack, id, roomTime = 5.02 }) {
  f.c.session.wait = 'dialogue';
  f.c.audioOwner.startBgm(`bgm:${roomTrack}`, `bg-${roomTrack}.ogg`);
  f.c.audioOwner.markNativeRoomReturn();
  return flush().then(() => {
    const live = f.players.at(-1);
    live.currentTime = roomTime;
    f.events.length = 0;
    f.c.session.wait = 'minigame';
    f.c.mountMinigame(id);
    return flush();
  });
}

for (const [id, track] of [[1, 3], [3, 2], [4, 2], [5, 2], [6, 2]]) {
  test(`ROP1-B246: minigame ${id} keeps the live BG0${track} element and playhead`, async () => {
    const f = fixture();
    await enterMinigame(f, { roomTrack: track, id });
    const live = f.players.at(-1);
    assert.deepEqual(f.events, [], `minigame ${id} starts no new clip`);
    assert.equal(f.players.length, 1);
    assert.equal(live.paused, false);
    assert.equal(live.currentTime, 5.02, 'same currentTime');
    assert.equal(f.c.desiredTrackKey(), `bgm:${track}`);
    assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  });
}

test('ROP1-B246: a different room index still releases and reloads the minigame clip from 0:00', async () => {
  const f = fixture();
  await enterMinigame(f, { roomTrack: 7, id: 1 });
  assert.deepEqual(f.events, [
    ['stop', 'bg-7.ogg'], ['free', 'bg-7.ogg'], ['load', 'bg-7.ogg'],
    ['play', 'bg-3.ogg', true, 0],
  ]);
  assert.equal(f.players.at(-1).src, 'bg-3.ogg');
  assert.equal(f.players.at(-1).currentTime, 0);
});

test('ROP1-B246: a released clip still loads the minigame clip at entry', async () => {
  const f = fixture();
  f.c.session.wait = 'dialogue';
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  f.c.audioOwner.stopBgm();
  f.events.length = 0;
  f.c.session.wait = 'minigame';
  f.c.mountMinigame(1);
  await flush();
  assert.deepEqual(f.events, [['play', 'bg-3.ogg', true, 0]],
    'a released clip is reloaded at entry, never left silent');
});

test('ROP1-B246: BGM off does not keep the live element', async () => {
  const f = fixture();
  f.c.session.wait = 'dialogue';
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  f.c.bgmEnabled = false;
  f.events.length = 0;
  f.c.session.wait = 'minigame';
  f.c.mountMinigame(1);
  await flush();
  assert.deepEqual(f.events, [['stop', 'bg-3.ogg'], ['free', 'bg-3.ogg'], ['load', 'bg-3.ogg']],
    'BGM off releases the live element and starts nothing');
  assert.equal(f.players.at(-1).paused, true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-r23-skip-effect-sounds.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-r23-skip-effect-sounds", async () => {
// Approved ROP1-B244 (S16-01): EventMgr_setParam1 0x38824 -> 0x38880 calls
// SM_PlayEff 0x5c6c0 for opcode 52 without testing _bSkipEvent, while
// Map_SetEffShake 0x4f574 and EventMgr_setScreenEffect 0x3827c suppress the
// shake/vibration and flash/fade of the same skipped script. The port drops
// the opcode-52 effect sound while skipping instead of starting every sound
// left in the script in one tick.

const readAsset = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
const mapsJson = readAsset('maps');
const spritesJson = readAsset('sprites');

function openingSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions: {}, clearCount: 0 });
  session.loadMap(0);
  driveIdle(session);
  session.drainEffects();
  return session;
}

function driveIdle(session, onEffects = () => {}, maxSteps = 30000) {
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    onEffects(session.drainEffects());
    if (isRoomIdle(snap)) return snap;
    assert.ok(maxSteps-- > 0, `drive: step budget exceeded wait=${snap.wait}`);
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`drive: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

// processEffects plays an opcode-52 sound only when soundId is an integer; the
// a/b acquisition popup requests are a different opcode and keep playing.
const soundsOf = (effects) => effects
  .filter((effect) => effect?.type === 'sound' && Number.isInteger(effect.soundId))
  .map((effect) => effect.soundId);

// Shipped opening event: map 0 trigger 1 event 2 -> function 10, whose script
// carries 52(8) 49(3) ... 52(8) 49(5). EventMgr_KeyPressed 0x379ac sets
// _bSkipEvent on '#' and EventMgr_tick 0x39380 fast-forwards the remaining
// functions; the two 52(8) calls still reach SM_PlayEff in the APK.
test('ROP1-B244: SKIP starts no effect sound of the skipped opening script', () => {
  const session = openingSession();
  assert.equal(session.dispatchEvent(1, 2), true);
  session.drainEffects();
  session.setSkipEvent(true);
  session.tick();
  assert.deepEqual(soundsOf(session.drainEffects()), [], 'no opcode-52 sound while skipping');
});

// The same script without SKIP still starts its effect sounds, one per
// opcode-52 site, so the skip gate does not swallow ordinary playback.
test('ROP1-B244: the same opening script without SKIP still starts both effect sounds', () => {
  const session = openingSession();
  assert.equal(session.dispatchEvent(1, 2), true);
  session.drainEffects();
  const played = [];
  driveIdle(session, (effects) => played.push(...soundsOf(effects)));
  assert.deepEqual(played, [8, 8], 'both 52(8) sites play when not skipping');
});

// A sound requested before the SKIP press is already a live stream in the
// host; the gate only stops new opcode-52 requests, it never stops one.
test('ROP1-B244: an effect started before SKIP stays queued and is not retracted', () => {
  const session = openingSession();
  assert.equal(session.dispatchEvent(1, 2), true);
  session.drainEffects();
  // Advance to the first 52(8) normally.
  let guard = 400;
  let firstSound = null;
  while (guard-- > 0) {
    session.tick();
    const sounds = soundsOf(session.drainEffects());
    if (sounds.length > 0) { firstSound = sounds[0]; break; }
    const snap = session.snapshot();
    assert.equal(snap.error, null);
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') session.didRender();
  }
  assert.equal(firstSound, 8, 'the first 52(8) played normally before the skip');
  session.setSkipEvent(true);
  session.tick();
  assert.deepEqual(soundsOf(session.drainEffects()), [], 'the skip adds no new 52 sound');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-r3-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-r3-audio", async () => {
const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node);
function actual(name) {
  const node = nodes.find(node => node?.id?.name === name
    || node?.declarations?.some(decl => decl.id?.name === name));
  assert.ok(node, `production declaration ${name}`);
  return source.slice(node.start, node.end);
}
const settle = async () => { for (let n = 0; n < 16; n++) await Promise.resolve(); };

function fixture(pack = 1, readyState = 4) {
  const players = [], trace = [], listeners = new Map();
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', request: 1, session: { wait: null },
    gate: { isCurrent: token => token === c.request },
    muted: false, bgmEnabled: true, sfxEnabled: true, playingBgmKey: null, bgmPlayOk: true,
    manifest: {}, mg: null, rankingOverlay: null, titleMenu: null, secondary: null,
    lastSnap: { bgm: { id: 2, enabled: 1 } },
    bgmAudio: (_manifest, id) => ({ src: `bg-${id}.ogg` }),
    sfxEntry: id => ({ src: `eff-${id}.ogg` }),
    commitOptionsTransaction: () => ({ ok: true }),
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    notify(message) { throw new Error(message); }, toggleFullscreen: noop,
    document: { addEventListener: (name, fn) => listeners.set(name, fn) },
    window: { matchMedia: () => ({ matches: false }), addEventListener: noop },
  });
  vm.runInContext([
    'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard',
    'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
    'installFirstGestureHooks', 'ensureTrack', 'desiredTrackKey', 'trackKeyFor',
    'titleTrackKeyForView', 'pack1MinigameTrackKey', 'volumeLevelFromPercent',
    'runOptionIntents', 'runSecondaryEffect', 'previewMenuSound',
  ].map(actual).join('\n'), c);
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: pack === 1, createPlayer(src) {
    const player = { src, originalSrc: src, readyState, paused: true, removed: false, currentTime: 0,
      play() { this.paused = false; trace.push(['play', src]); return Promise.resolve(); },
      pause() { this.paused = true; trace.push(['pause', src]); },
      removeAttribute() { this.src = ''; this.removed = true; trace.push(['free', src]); },
      load: noop,
    };
    players.push(player); return player;
  } });
  return { c, players, trace, listeners, run: code => vm.runInContext(code, c) };
}

// OptionMenu_keyLR 0x5b008..0x5b024 toggles row0; KeyPressed 0x5b34c
// then plays EFF04. DEX AudioBridge.playSound code_item0x3c480 units14..18
// overwrites SoundClip.streamId; applySoundVolume0x3c1d4 units21..29
// updates only that ID, leaving the older overlapping copy audible.
test('ROP1-B60 three LEFT options inputs update every overlapping stream', async () => {
  const h = fixture();
  let state = createOptionsMenu({ phase: 'nogame', options: [5, 0, 0, 3, 0], endings: [0, 0, 0] });
  h.c.secondary = { kind: 'options', phase: 'nogame', leaf: state };
  const gains = [], volumes = [];
  // EFF04 lasts 0.441s: all three ordinary presses within 200ms overlap.
  for (const time of [0, 0.1, 0.2]) {
    for (const player of h.players) if (!player.paused) player.currentTime = time;
    const out = optionsKey(state, -3);
    state = out.state; h.c.secondary.leaf = state;
    h.c.runSecondaryEffect(out.effect);
    await settle();
    volumes.push(state.values[0]);
    gains.push(h.players.filter(player => !player.paused).map(player => player.volume));
  }
  assert.deepEqual(volumes, [0, 5, 0]);
  assert.deepEqual(gains, [[0], [1, 1], [0, 0, 0]]);
  assert.equal(h.c.audioOwner.snapshot().volume, 0);
  assert.equal(h.c.audioOwner.snapshot().liveSfx, 3);
});

const readAsset = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
const linkedText = loadLinkedText(readAsset('linked-text'));
function installLifecycle(h) {
  const start = source.indexOf('  let bgmHiddenLive = false;');
  const end = source.indexOf("  document.addEventListener('visibilitychange'", start);
  assert.ok(start > 0 && end > start);
  h.run('{' + source.slice(start, end)
    + '\nglobalThis.hideAudio = onAppHidden; globalThis.showAudio = onAppVisible; }');
}

async function gameFixture(kind = 'credits', pack = 1) {
  const h = fixture(pack), { c, trace } = h, noop = () => {};
  let clock = 1000, finishPaint;
  const model = new GameSession({ mapsJson: readAsset('maps'), spritesJson: readAsset('sprites') });
  if (kind === 'credits') {
    // The ending has already selected BG07 when it reserves credits.
    model.game.bgmId = 7; model.game.selectedBgm = 7; model.game.bgmEnabled = 1;
    model.fireYieldAction({ op: 18, id: 2 }); model.resolveGameOver(); model.tick();
    assert.equal(model.wait, 'credits');
  } else {
    model.loadMap(105);
    for (let n = 0; model.wait !== 'loader'; n++) {
      assert.ok(n < 1000, 'shipped opening reserves loader7');
      if (model.wait === 'dialogue') model.advanceDialogue();
      else if (model.wait === 'popup') model.dismissPopup();
      else { model.tick(); model.didRender(); }
      model.drainEffects();
    }
    assert.equal(model.pendingLoader.kind, 7);
    assert.equal(model.pendingLoader.targetMapId, 106);
  }
  model.drainEffects();
  if (pack !== 1) model.gamePack = { ...model.gamePack, id: pack };
  Object.assign(c, {
    session: model, lastSnap: model.snapshot(), appHidden: false, paused: false, halt: false,
    Date: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame: noop,
    gameFrame: 20, gameTickMs: 55, MENU_CADENCE_MS: 50, lastTick: 1000, lastMenuTick: 1000,
    lastPlaytimeTick: 1000, playtimeMs: 0, retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
    pack1HostBoundary: null, pauseTimerForAppHide: noop, resumeTimerAfterAppShow: noop,
    processNativeTitleReturn: () => false, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, quickSaveState: null,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    pendingNativeQuickSave: null, pendingQuickSaveIsCurrent: () => false,
    pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    timerRun: { running: false, remainingMs: 0, minutes: 0 },
    consumeNativeChoicePoint: noop, tickTimer: noop, isRoomIdle,
    lastMapId: 106, lastPlacedMapId: 105, lastDialogueKey: null, dialogueKeyOf: () => null,
    portraits: { reset: noop }, placedSprites: { reset: noop }, syncPlacedBank: noop,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    pendingScriptBgm: null, timerExpired: false, pageIndex: 0, revealShown: 0,
    terminalGo: null, terminalCredits: null, terminalOccurrence: 0, terminalSessionToken: 0,
    terminalSessionRef: null, terminalInternalCompleting: false,
    renderer: { font: { drawGlyph: noop } }, linkedText, getLinkedText, createNativeCredits, creditsPlan,
    paintCreditsPlan: noop, createTerminalReceipt: value => value, pushTerminalReceipt: noop,
    stageAndCommitTerminalPlan(_renderer, _assets, _plan, _paint, current) {
      assert.equal(current(), true);
      trace.push(['render', 'credits']);
      if (c.paintStatus === 'painted') trace.push(['flush', 'credits']);
      return c.paintStatus;
    }, paintStatus: 'painted',
    renderGame() {
      trace.push(['render', model.mapId]);
      return new Promise(resolve => { finishPaint = status => {
        if (status === 'painted') trace.push(['flush', model.mapId]);
        resolve(status);
      }; });
    },
    syncChrome: noop, notify: noop, INSPECT: false,
    pauseWithBoundary(error) { throw error; }, reportError(error) { throw error; },
  });
  h.run(['createPaintOwner', 'frameLoop', 'onAppHidden', 'onAppVisible', 'serviceNativeMapBgm',
    'gameStep', 'processEffects', 'nativeMapBgmKey', 'terminalNoteSessionRef',
    'destroyTerminalGo', 'destroyTerminalCredits', 'ensureCreditsOwner', 'stepCreditsOwner',
    'retryCreditsOwner', 'drainCreditsCompletion', 'nextTickAnchor'].map(actual).join('\n'));
  c.paintOwner = c.createPaintOwner();
  installLifecycle(h);
  const key = kind === 'credits' ? 'bgm:7' : `bgm:${model.snapshot().bgm.id}`;
  if (kind !== 'credits' && pack === 1) c.audioOwner.markRoomTransition({ nativePack1: true, key });
  c.ensureTrack(key, 1, { nativeMapLoad: kind !== 'credits' });
  await settle();
  if (kind === 'credits') assert.ok(c.ensureCreditsOwner().ready);
  trace.length = 0;
  const tick = model.tick.bind(model);
  model.tick = (...args) => { trace.push(['process', model.mapId]); return tick(...args); };
  return { ...h, model,
    hide() { c.hideAudio(); c.onAppHidden(); },
    show(time = 2000) { clock = time; c.showAudio(); c.onAppVisible(); },
    async frame(time) { clock = time; c.frameLoop(time); await settle(); },
    async finish(status = 'painted') { assert.ok(finishPaint); finishPaint(status); await settle(); },
  };
}
const plays = h => h.trace.filter(row => row[0] === 'play');
function flushedBeforePlay(h) {
  const flush = h.trace.findIndex(row => row[0] === 'flush');
  assert.ok(flush >= 0 && h.trace.findIndex(row => row[0] === 'play') > flush, JSON.stringify(h.trace));
}

// GameOver_SetElementFunc(1) 0x3e5e8..0x3e614 installs MainFrame_Null
// for Show/Hide. MainFrame_ShowNotify 0x4e234..0x4e280 tail-calls ResumeSound 0x5c3c8.
// Under Approved ROP1-B95, the retained BG07 player resumes inside Show, before Render/flush.
test('S16-R3-02 credits Show and gesture wait for the first resumed credits flush', async () => {
  const h = await gameFixture();
  h.hide(); h.show(); await settle();
  assert.equal(plays(h).length, 1, 'MainFrame_ShowNotify resumes BG07 in Show');
  h.listeners.get('pointerup')({ isTrusted: true }); await settle();
  assert.equal(plays(h).length, 1, 'gesture coalesces with already resumed player');
  await h.frame(2020); assert.equal(plays(h).length, 1);
  await h.frame(2030);
  const flush = h.trace.findIndex(row => row[0] === 'flush');
  const play = h.trace.findIndex(row => row[0] === 'play');
  assert.ok(flush >= 0 && play >= 0 && play < flush, 'resumed play in Show precedes credits flush');
  assert.equal(plays(h).length, 1);
  await h.frame(2080); assert.equal(plays(h).length, 1);
});

test('S16-R3-02 failed credits paint retains the hold until its successful retry', async () => {
  const h = await gameFixture();
  h.hide(); h.show(); h.c.paintStatus = 'failed';
  await settle();
  assert.equal(plays(h).length, 1, 'MainFrame_ShowNotify resumes BG07 in Show');
  await h.frame(2030);
  assert.equal(plays(h).length, 1);
  // Approved ROP1-B111 (S18-02): second frame on 55 ms period waits until deadline (2030 + 55 = 2085).
  h.c.paintStatus = 'painted'; await h.frame(2085);
  assert.equal(plays(h).length, 1);
});

test('S16-R3-02 credits Null Show/checker cannot reserve an already freed clip', async () => {
  // res_freeBGMSound0x5c62c frees _pBgmClip and leaves currentIndex255;
  // CheckAndPlayBGM0x5ca68..0x5ca78 returns without a new reservation.
  const h = await gameFixture();
  h.c.audioOwner.stopBgm(); h.trace.length = 0;
  h.hide(); h.show(); await h.frame(2030); await h.frame(2080);
  assert.equal(plays(h).length, 0);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
});

// LoadFrame_SetElementFunc0x4d518..0x4d528 installs Null notifications.
// MainFrame_ShowNotify 0x4e280 tail-calls ResumeSound 0x5c3c8 synchronously.
// Next timerCB 0x56894 runs LoadFrame_Process to load/select destination audio.
test('S16-R3-02 a resumed shipped map105 loader runs Process before any music play', async () => {
  const h = await gameFixture('loader');
  const outgoing = h.players.at(-1);
  h.hide(); h.show(); await settle();
  assert.equal(plays(h).length, 1, 'resumes outgoing clip in Show');
  h.c.ensureTrack(h.c.desiredTrackKey(), 1, { retry: true });
  assert.equal(plays(h).length, 1, 'retry must not replay the outgoing clip');
  await h.frame(2030);
  assert.equal(h.model.mapId, 106);
  assert.equal(outgoing.removed, false, 'same-index map105->106 keeps the live BG07 clip (ROP1-B245)');
  assert.equal(h.players.at(-1), outgoing);
  const process = h.trace.findIndex(row => row[0] === 'process');
  assert.ok(process >= 0);
  assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, undefined);
  if (h.trace.some(row => row[0] === 'render')) await h.finish();
});

test('S16-R3-02 an older in-flight credits frame cannot consume a newer foreground hold', async () => {
  const h = await gameFixture(), owner = h.c.terminalCredits;
  let ready;
  owner.ready = false;
  owner.preflight = new Promise(resolve => { ready = resolve; });
  h.hide(); h.show(); await settle();
  assert.equal(plays(h).length, 1);
  await h.frame(2030);
  h.hide(); h.show(2040); await settle();
  assert.equal(plays(h).length, 2);
  owner.ready = true; ready('ready'); await settle();
  await h.frame(2070);
  assert.equal(plays(h).length, 2);
});

test('S16-R3-02 a stopped clip or replaced request/session cannot replay on credits completion', async () => {
  for (const retire of [h => h.c.audioOwner.stopBgm(), h => { h.c.request++; },
    h => { h.c.session = { gamePack: { id: 1 }, wait: 'credits' }; }]) {
    const h = await gameFixture(), owner = h.c.terminalCredits;
    let ready;
    owner.ready = false;
    owner.preflight = new Promise(resolve => { ready = resolve; });
    h.hide(); h.show(); await settle();
    assert.equal(plays(h).length, 1, 'MainFrame_ShowNotify resumes BG07 in Show');
    await h.frame(2030);
    retire(h); owner.ready = true; ready('ready'); await settle();
    assert.equal(plays(h).length, 1, 'retire prevents any replay on credits completion');
  }
});

test('S16-R3-02 credits foreground in packs2-6 keeps immediate recovery', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = await gameFixture('credits', pack);
    h.hide(); h.show(); await settle();
    assert.equal(plays(h).length, 1);
  }
});

async function titleFixture(readyState = 4) {
  const h = fixture(1, readyState), { c, trace } = h, noop = () => {};
  let clock = 1000;
  Object.assign(c, {
    screen: 'title', appHidden: false, paused: false, halt: false,
    gameFrame: 11, titleFrame: 11, lastTick: 1000, lastPlaytimeTick: 1000,
    TITLE_CADENCE_MS: 50, TITLE_FRAME_COUNT: 41, titleMount: null,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null, exitOverlay: null,
    Date: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame: noop,
    pack1InputLive: () => !c.appHidden, nativeTitleContinueOwnsInput: () => false,
    pack1HostBoundary: null, pauseTimerForAppHide: noop, resumeTimerAfterAppShow: noop,
    refreshTitleMount: noop, syncChrome: noop, requestTitlePaint: noop,
    processNativeTitleContinue: () => false,
    renderer: { invalidate: noop }, paintStatus: 'painted',
    async paintTitleMenuOverlay() { trace.push(['render', 'main']); return c.paintStatus; },
    reportError(error) { throw error; },
  });
  c.titleMenu = createNativeTitleMenu({ createdAt: 0, now: () => clock,
    hasCheckpoint: false, endings: [0, 0, 0], deferTitleDismiss: true,
    getProcessFrame: () => c.gameFrame });
  h.run(['nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
    'dispatchTitleKey', 'handleTitleIntent', 'syncTitleDestinationMusic',
    'frameLoop', 'onAppHidden', 'onAppVisible'].map(actual).join('\n'));
  installLifecycle(h);
  c.ensureTrack('bgm:8', 1); await settle(); trace.length = 0;
  return { ...h,
    hide() { c.hideAudio(); c.onAppHidden(); },
    show() { clock = 2000; c.showAudio(); c.onAppVisible(); },
    async frame(time) { clock = time; c.frameLoop(time); await settle(); },
  };
}

// Approved ROP1-B109 (S16-03, round 9): TitleFrame_KeyPressed 0x5e208 and
// TitleFrame_Finalize 0x5e1dc no longer stop/free a live BG08 across loader4;
// MainFrame_ShowNotify 0x4e280 -> ResumeSound 0x5c3c8 resumes a B95-held clip
// inside Show, while an unloaded/stopped title dismissal still starts BG08 in
// MenuFrame_SetElementFunc 0x51f24..0x51f30 during Process before Render.
test('S16-V01 / ROP1-B109 resumed pending title dismissal preserves held BG08 in Show and starts an unloaded BG08 during Process before Render', async () => {
  // 1. Live BG08 kept across title dismissal (ROP1-B109) + Hide/Show (ROP1-B95 + S07-02).
  const live = await titleFixture();
  live.players[0].currentTime = 14.5;
  live.c.dispatchTitleKey('ok');
  assert.equal(live.c.nativeTitleDismissOwnsInput(), true);
  assert.equal(live.c.titleMenu.state.view, 'title');
  assert.equal(live.players[0].removed, false);
  assert.equal(live.players[0].paused, false);
  live.hide(); live.show(); await settle();
  assert.equal(plays(live).length, 1, 'held BG08 resumes inside MainFrame_ShowNotify tail');
  assert.equal(live.players.length, 1);
  assert.equal(live.players[0].currentTime, 14.5);
  live.c.paintStatus = 'busy';
  await live.frame(2030);
  assert.equal(live.c.titleMenu.state.view, 'main');
  assert.equal(live.players.length, 1, 'MenuFrame keeps the already-live BG08 without reloading');
  assert.equal(plays(live).length, 1);
  assert.equal(live.players[0].currentTime, 14.5);

  // 2. Unloaded/stopped clip before dismissal: LoadFrame Null Show stays silent
  // and MenuFrame starts BG08 in Process before its first Render.
  const h = await titleFixture();
  h.c.audioOwner.stopBgm();
  h.trace.length = 0;
  h.c.dispatchTitleKey('ok');
  assert.equal(h.c.nativeTitleDismissOwnsInput(), true);
  assert.equal(h.c.titleMenu.state.view, 'title');
  h.hide(); h.show(); await settle();
  assert.equal(plays(h).length, 0, 'the loader Null Show is silent when no clip is held');
  h.c.paintStatus = 'busy';
  await h.frame(2030);
  assert.equal(h.c.titleMenu.state.view, 'main');
  assert.equal(plays(h).length, 1, 'the new owner starts its own clip even before a paint receipt');
  assert.ok(h.trace.findIndex(row => row[0] === 'play') < h.trace.findIndex(row => row[0] === 'render'));
  assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, undefined);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
});

test('S16-V01 stale title dismissal cannot consume a replacement render intent', async () => {
  const h = await titleFixture();
  h.c.dispatchTitleKey('ok'); h.hide(); h.show(); await settle();
  h.trace.length = 0;
  h.c.request++;
  const replacement = h.c.audioOwner.deferBgmToRender();
  assert.equal(h.c.processNativeTitleDismiss(), false);
  assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, replacement);
  assert.equal(plays(h).length, 0);
});

function installExitAdapter(h) {
  function element(tag) {
    return { tagName: tag.toUpperCase(), children: [], attrs: {}, textContent: '',
      setAttribute(name, value) { this.attrs[name] = value; },
      append(...nodes) { this.children.push(...nodes); },
      removeChild(node) { this.children.splice(this.children.indexOf(node), 1); },
      addEventListener() {}, focus() {},
      querySelector() { return null; },
    };
  }
  const layer = element('div');
  Object.assign(h.c.document, { createElement: element });
  Object.assign(h.c, { ensureExitLayer: () => layer, describeExitPanel, mountNativeExitAdapter,
    closeRankingOverlay() {}, focusTitleSelection() {}, exitOverlay: null,
    syncChrome() {}, lastPanelSig: null,
  });
  h.run(actual('openExitOverlay'));
  return layer;
}

async function optionsPreviewBeforeExit(readyState = 4) {
  const h = await titleFixture(readyState);
  installExitAdapter(h);
  h.c.dispatchTitleKey('ok'); await h.frame(1055);
  assert.equal(h.c.titleMenu.state.view, 'main');
  h.c.dispatchTitleKey('down');
  assert.equal(h.c.titleMenu.state.mainSelected, 1);
  // Approved ROP1-B51: the menu preview follows the SFX row, so keep effects on
  // to exercise a live preview; this fixture is about Exit teardown.
  const state = createOptionsMenu({ options: [5, 0, 1, 3, 0], endings: [0, 0, 0],
    phase: 'nogame', selectedRow: 2 });
  const preview = optionsKey(state, -4);
  h.c.secondary = { kind: 'options', phase: 'nogame', leaf: preview.state };
  h.c.runSecondaryEffect(preview.effect); await settle();
  h.c.secondary = null; // options cancel retains the main selection1
  h.trace.length = 0;
  return { ...h, exit() {
    for (const key of ['down', 'down', 'down', 'ok']) h.c.dispatchTitleKey(key);
    assert.ok(h.c.exitOverlay, 'real Exit intent mounts the real adapter');
  } };
}

// MenuFrame_select(4)0x51f80..0x51f88 calls MC_knlExit(27).
// Original DEX onDrawFrame0x3cf40 -> finish lambda0x3ce28 unit0xa ->
// onDestroy0x3da28 unit0xc -> AudioBridge.destroy0x3c240 units15..26:
// clearing samples and SoundPool.release terminates every live/pending effect.
test('S16-V02 title Exit stops a still-playing real options preview as well as BGM', async () => {
  const h = await optionsPreviewBeforeExit();
  const preview = h.players.find(player => player.originalSrc === 'eff-4.ogg' && !player.paused);
  assert.ok(preview); assert.equal(preview.volume, 1);
  assert.equal(h.c.audioOwner.snapshot().liveSfx, 1);
  h.exit(); await settle();
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(h.c.audioOwner.snapshot().liveSfx, 0);
  assert.equal(preview.paused, true);
  assert.equal(preview.removed, true);
});

test('S16-V02 title Exit cancels a pending options sample before its late load completion', async () => {
  const h = await optionsPreviewBeforeExit(0);
  const loader = h.players.find(player => player.originalSrc === 'eff-4.ogg');
  assert.ok(loader);
  const complete = loader.oncanplaythrough;
  assert.equal(h.c.audioOwner.snapshot().liveSfx, 0);
  h.exit(); loader.readyState = 4; complete(); await settle();
  assert.equal(h.trace.filter(row => row[0] === 'play' && row[1] === 'eff-4.ogg').length, 0);
  assert.equal(h.c.audioOwner.snapshot().liveSfx, 0);
});

test('S16-V02 the shared exit adapter preserves packs2-6 audio behavior', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack);
    h.c.screen = 'title'; installExitAdapter(h);
    h.c.ensureTrack('bgm:8', 1); h.c.audioOwner.playSfx('eff-4.ogg'); await settle();
    assert.equal(h.c.openExitOverlay(), true);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
    assert.equal(h.c.audioOwner.snapshot().liveSfx, 1);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-r33-01-mute-options.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-r33-01-mute-options", async () => {
// S16-01 round 33: host mute is output-only (OptionMenu_OnMsgOpen 0x5a930
// frees the clip but keeps _iBgIdx; GameFrame_Process 0x3dd94/0x3ddb0
// replays _iBgIdx). Muting across a room entry and an Options visit must
// keep the room selection so unmute plays the room track.

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const nodes = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => (node.type === 'ExportNamedDeclaration' ? node.declaration : node));
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name || n?.declarations?.some(d => d.id.name === name));
  assert.ok(node, name);
  return appSource.slice(node.start, node.end);
}
const definitions = [
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard', 'isAutoplayBlockError',
  'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'trackKeyFor', 'pack1MinigameTrackKey',
  'ensureTrack', 'desiredTrackKey', 'titleTrackKeyForView', 'serviceNativeMapBgm',
  'unlockAudio', 'toggleSoundMuted', 'isOptionsAudioHeld', 'setBgmEnabled', 'stopBgmPlayback',
  'openSecondary', 'closeSecondary',
].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function fixture() {
  const plays = [];
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: {} },
    screen: 'title',
    request: 1,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    soundBtn: { textContent: '', setAttribute: noop },
    gate: { isCurrent: token => token === c.request },
    session: null,
    lastSnap: null,
    mg: null,
    titleMenu: null,
    rankingOverlay: null,
    exitOverlay: null,
    manifest: {},
    bgmAudio: (_m, id) => ({ src: `bg-${id}.ogg` }),
    secondary: null,
    nativeMenu: { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 1, tab: 0, noticeKind: null }) },
    catalogs: {},
    pendingOverviewMenuPoint: null,
    lastPanelSig: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastTitleSuspended: false,
    titleMount: null,
    installFirstGestureHooks: noop,
    frameLoop: null,
    appHidden: false,
    pack1FrameDelivery: undefined,
    queueNativeBgmPrepare: () => null,
    syncChrome: noop,
    notify: noop,
    requestMenuPaint: noop,
    requestTitlePaint: noop,
    focusSecondaryLeaf: noop,
    focusTitleSelection: noop,
    ensureSecondaryLayer: () => ({ hidden: true, replaceChildren: noop }),
    secondarySourceIngame: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    sanitizeOptionValues: v => v,
    currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    liveVmEndingBytes: () => [0, 0, 0],
    unionEndingBytes: () => [0, 0, 0],
  });
  // Inject real secondary builders as functions openSecondary expects.
  vm.runInContext(`this.createMenuOwner = undefined;`, c);
  c.createMenuOwner = createMenuOwner;
  c.advanceOwner = advanceOwner;
  c.restampState = restampState;
  c.createOptionsMenu = createOptionsMenu;
  vm.runInContext(definitions, c);
  c.audioOwner = c.createAudioOwner({
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const el = {
        src, currentTime: 0, loop: false, paused: true,
        play() { el.paused = false; plays.push(src); return Promise.resolve(); },
        pause() { el.paused = true; },
        removeAttribute() { el.src = ''; },
        load: noop,
      };
      return el;
    },
  });
  return { c, plays };
}

test('S16-01 mute on title then map0 Options keeps room BG02 for unmute', async () => {
  const f = fixture();
  const { c } = f;
  // Title BG08 playing (_iBgIdx 8 via MenuFrame 0x51f24-0x51f30).
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  // M on title (host mute, no native counterpart).
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.audioOwner.snapshot().bgmKey, null);
  // Start new game, enter map 0 while muted (EventMgr_onMsgMapEvent 0x3980c).
  c.screen = 'game';
  c.session = { wait: null };
  c.lastSnap = { bgm: { id: 2, enabled: 1 } };
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'muted entry starts no player');
  // Notebook -> Options (openSecondary is the production owner).
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.isOptionsAudioHeld(), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'muted room selection is a kept clip (host mute output-only)');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2', 'room selection survives the muted Options visit');
  // Close Options back to notebook overview (production close).
  c.closeSecondary();
  assert.equal(c.secondary, null);
  assert.equal(c.isOptionsAudioHeld(), false);
  // Unmute must sound map0 BG02, not stale title BG08 or silence.
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.desiredTrackKey(), 'bgm:2');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg']);
});

test('S16-01 BGM OFF/ON inside Options after a muted room entry returns BG02', async () => {
  const f = fixture();
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.equal(c.toggleSoundMuted(), true);
  // Muted map-entry selection (EventMgr_onMsgMapEvent 0x3980c/0x39814).
  c.screen = 'game';
  c.session = { wait: null };
  c.lastSnap = { bgm: { id: 2, enabled: 1 } };
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'muted entry starts no player');
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  // BGM OFF inside Options is the actual free (res_freeBGMSound 0x5c62c):
  // silence holds through OFF->ON until the return, and the selected room
  // key/source survive the free (OptionMenu_SetValue 0x5afa4-0x5afac only
  // writes _bOnOffBg at 0x5c2d0).
  c.setBgmEnabled(false);
  c.setBgmEnabled(true);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'OFF->ON stays silent inside Options');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  c.closeSecondary();
  c.audioOwner.markNativeRoomReturn();
  c.serviceNativeMapBgm(c.request, true);
  c.serviceNativeMapBgm(c.request, false);
  c.serviceNativeMapBgm(c.request, false);
  await flush();
  // GameFrame_Process 0x3ddb0 replays _iBgIdx (BG02) on return.
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg']);
});

test('S16-01 BGM OFF/ON inside Options after an audible room entry returns BG02', async () => {
  const f = fixture();
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  c.screen = 'game';
  c.session = { wait: null };
  c.lastSnap = { bgm: { id: 2, enabled: 1 } };
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg']);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  c.setBgmEnabled(false);
  c.setBgmEnabled(true);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg'], 'OFF->ON stays silent inside Options');
  c.closeSecondary();
  c.audioOwner.markNativeRoomReturn();
  c.serviceNativeMapBgm(c.request, true);
  c.serviceNativeMapBgm(c.request, false);
  c.serviceNativeMapBgm(c.request, false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg', 'bg-2.ogg']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-r33-02-unmute-kept-clip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-r33-02-unmute-kept-clip", async () => {
// S16-02 round 33: unmuting inside Options with a B96-kept live clip
// restarts it (host mute is output-only; Approved ROP1-B96 keeps the clip
// across Options, OptionMenu_OnMsgOpen 0x5a930 raw-free is replaced).

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const nodes = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => (node.type === 'ExportNamedDeclaration' ? node.declaration : node));
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name || n?.declarations?.some(d => d.id.name === name));
  assert.ok(node, name);
  return appSource.slice(node.start, node.end);
}
const definitions = [
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard', 'isAutoplayBlockError',
  'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'trackKeyFor', 'pack1MinigameTrackKey',
  'ensureTrack', 'desiredTrackKey', 'titleTrackKeyForView', 'serviceNativeMapBgm',
  'unlockAudio', 'toggleSoundMuted', 'isOptionsAudioHeld', 'setBgmEnabled', 'stopBgmPlayback',
  'openSecondary', 'closeSecondary',
].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function fixture(phase) {
  const plays = [];
  const players = [];
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: {} },
    screen: phase === 'nogame' ? 'title' : 'game',
    request: 1,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    soundBtn: { textContent: '', setAttribute: noop },
    gate: { isCurrent: token => token === c.request },
    session: phase === 'ingame' ? { wait: null } : null,
    lastSnap: phase === 'ingame' ? { bgm: { id: 2, enabled: 1 } } : null,
    mg: null,
    titleMenu: null,
    rankingOverlay: null,
    exitOverlay: null,
    manifest: {},
    bgmAudio: (_m, id) => ({ src: `bg-${id}.ogg` }),
    secondary: null,
    nativeMenu: { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 1, tab: 0, noticeKind: null }) },
    catalogs: {},
    pendingOverviewMenuPoint: null,
    lastPanelSig: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastTitleSuspended: false,
    titleMount: null,
    installFirstGestureHooks: noop,
    frameLoop: null,
    appHidden: false,
    pack1FrameDelivery: undefined,
    queueNativeBgmPrepare: () => null,
    syncChrome: noop,
    notify: noop,
    requestMenuPaint: noop,
    requestTitlePaint: noop,
    focusSecondaryLeaf: noop,
    focusTitleSelection: noop,
    ensureSecondaryLayer: () => ({ hidden: true, replaceChildren: noop }),
    secondarySourceIngame: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    sanitizeOptionValues: v => v,
    currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    liveVmEndingBytes: () => [0, 0, 0],
    unionEndingBytes: () => [0, 0, 0],
  });
  c.createMenuOwner = createMenuOwner;
  c.advanceOwner = advanceOwner;
  c.restampState = restampState;
  c.createOptionsMenu = createOptionsMenu;
  vm.runInContext(definitions, c);
  c.audioOwner = c.createAudioOwner({
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const el = {
        src, currentTime: 0, loop: false, paused: true,
        play() { el.paused = false; plays.push(src); return Promise.resolve(); },
        pause() { el.paused = true; },
        removeAttribute() { el.src = ''; },
        load: noop,
      };
      players.push(el);
      return el;
    },
  });
  return { c, plays, players };
}

test('S16-02 in-game unmute inside kept Options restarts BG02 and stays on the notebook', async () => {
  const f = fixture('ingame');
  const { c } = f;
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-2.ogg']);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.audioOwner.snapshot().bgmKey, null);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2', 'unmute inside Options restarts the kept clip');
  assert.deepEqual(f.plays, ['bg-2.ogg', 'bg-2.ogg']);
  c.closeSecondary();
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2', 'notebook after Options keeps the clip');
});

test('S16-02 title unmute inside kept Options restarts BG08', async () => {
  const f = fixture('nogame');
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  assert.equal(c.openSecondary('options', { phase: 'nogame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-8.ogg']);
});

test('S16-02 ordinary gesture inside Options never restarts a failed kept clip', async () => {
  const f = fixture('nogame');
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  assert.equal(c.openSecondary('options', { phase: 'nogame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  // The kept title player fails; an ordinary Options gesture (no mute
  // toggle) is no fresh music request (OptionMenu_OnMsgOpen 0x5a930 free
  // vs Approved ROP1-B96 keep), so it must not create a replacement.
  f.players[0].error = { code: 2, message: 'controlled media network error' };
  f.players[0].onerror();
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  c.unlockAudio();
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'ordinary gesture stays silent');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:8');
});

test('GATE-T01 a clip freed at the Options boundary stays silent on unmute', async () => {
  const f = fixture('nogame');
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  assert.equal(c.openSecondary('options', { phase: 'nogame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  // The actual free (res_freeBGMSound 0x5c62c) clears the kept signal;
  // unmute inside Options then stays silent until close.
  c.stopBgmPlayback({ nativeFree: true });
  assert.equal(c.secondary.optionsKeptClip, false);
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'freed clip stays silent on unmute');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-r33-gate-t01-repeat.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-r33-gate-t01-repeat", async () => {
// GATE-T01 repeat-visit: reopening notebook Options while host-muted
// must not re-label an Options-freed room clip as kept
// (OptionMenu_OnMsgOpen 0x5a930 frees via res_freeBGMSound 0x5c62c
// StopBgmSound 0x5c5e4 + FreeBGMSound 0x5c568; _iBgIdx survives).
// The fallback in openSecondary must exclude nativeRoomOptionsFreed
// or it skips the free boundary (bgmKey stays null) and the
// ShowNotifySM 0x4e228 -> SM_PlayBg(1) 0x5c76c restarts BG02
// while the notebook is still open (Approved ROP1-B146 violation).

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const nodes = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => (node.type === 'ExportNamedDeclaration' ? node.declaration : node));
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name || n?.declarations?.some(d => d.id.name === name));
  assert.ok(node, name);
  return appSource.slice(node.start, node.end);
}
const definitions = [
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard', 'isAutoplayBlockError',
  'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'trackKeyFor', 'pack1MinigameTrackKey',
  'ensureTrack', 'desiredTrackKey', 'titleTrackKeyForView', 'serviceNativeMapBgm',
  'unlockAudio', 'toggleSoundMuted', 'isOptionsAudioHeld', 'setBgmEnabled', 'stopBgmPlayback',
  'openSecondary', 'closeSecondary',
].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function fixture() {
  const plays = [];
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: {} },
    screen: 'game',
    request: 1,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    soundBtn: { textContent: '', setAttribute: noop },
    gate: { isCurrent: token => token === c.request },
    session: { wait: null },
    lastSnap: { bgm: { id: 2, enabled: 1 } },
    mg: null,
    titleMenu: null,
    rankingOverlay: null,
    exitOverlay: null,
    manifest: {},
    bgmAudio: (_m, id) => ({ src: `bg-${id}.ogg` }),
    secondary: null,
    nativeMenu: { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 1, tab: 0, noticeKind: null }) },
    catalogs: {},
    pendingOverviewMenuPoint: null,
    lastPanelSig: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastTitleSuspended: false,
    titleMount: null,
    installFirstGestureHooks: noop,
    frameLoop: null,
    appHidden: false,
    pack1FrameDelivery: undefined,
    queueNativeBgmPrepare: () => null,
    syncChrome: noop,
    notify: noop,
    requestMenuPaint: noop,
    requestTitlePaint: noop,
    focusSecondaryLeaf: noop,
    focusTitleSelection: noop,
    ensureSecondaryLayer: () => ({ hidden: true, replaceChildren: noop }),
    secondarySourceIngame: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    sanitizeOptionValues: v => v,
    currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    liveVmEndingBytes: () => [0, 0, 0],
    unionEndingBytes: () => [0, 0, 0],
  });
  c.createMenuOwner = createMenuOwner;
  c.advanceOwner = advanceOwner;
  c.restampState = restampState;
  c.createOptionsMenu = createOptionsMenu;
  vm.runInContext(definitions, c);
  c.audioOwner = c.createAudioOwner({
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const el = {
        src, currentTime: 0, loop: false, paused: true,
        play() { el.paused = false; plays.push(src); return Promise.resolve(); },
        pause() { el.paused = true; },
        removeAttribute() { el.src = ''; },
        load: noop,
      };
      return el;
    },
  });
  return { c, plays };
}

test('GATE-T01 muted repeat-visit after an Options free does not relabel as kept', async () => {
  const f = fixture();
  const { c } = f;
  // Audible map 0 entry: nativeRoomKey bgm:2, live clip.
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2', 'audible entry starts BG02');

  // First Options visit: kept clip (live BG02, Approved ROP1-B96).
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'first visit keeps the live clip');
  // BGM OFF -> actual free (res_freeBGMSound 0x5c62c).
  c.setBgmEnabled(false);
  c.setBgmEnabled(true);
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, true, 'OFF->ON frees the clip but keeps _iBgIdx');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2', 'selected room index survives the free');
  // Close only Options back to the still-open notebook.
  const playsAfterFree = [...f.plays];
  c.closeSecondary();

  // Host-mute, then reopen Options while muted (the repeat-visit).
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  // Crucial: the freed clip must NOT be re-labelled kept.
  // At the base this fallback set kept=true while nativeRoomOptionsFreed=true,
  // skipping the free boundary and leaving bgmKey null.
  assert.equal(c.secondary.optionsKeptClip, false,
    'muted repeat-visit must not keep an Options-freed clip');
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, true);
  // The free boundary runs: bgmKey is 'stop' (not null), so the
  // Show guard at ShowNotifySM keeps the clip silent while the notebook owns Show.
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop',
    'second muted open must still perform the free boundary');
  // Unmute inside the second Options: stays silent (freed clip).
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.deepEqual(f.plays, playsAfterFree,
    'unmute inside the freed repeat-visit stays silent until the notebook closes');
  // Close only Options back to notebook; Hide/Show must stay silent
  // because bgmKey is 'stop' with nativeRoomOptionsFreed while notebook is open.
  c.closeSecondary();
  assert.deepEqual(f.plays, playsAfterFree,
    'notebook Hide/Show keeps the Options-freed clip silent');
  // Sanity: closing the notebook itself must still replay BG02
  // via GameFrame_Process 0x3ddb0 reload of the surviving _iBgIdx.
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, true,
    'the freed marker survives until room return');
});

test('GATE-T01 control: muted fresh room entry without a prior free still keeps BG02', async () => {
  const f = fixture();
  const { c } = f;
  // Title BG08 then fresh muted room entry (EventMgr_onMsgMapEvent selects BG02 while host-muted).
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.equal(c.toggleSoundMuted(), true);
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, undefined,
    'no Options free has happened yet');
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true,
    'fresh muted selection is kept (host mute is output-only)');
  // But once an actual Options free happens, the repeat visit must flip to false.
  c.setBgmEnabled(false);
  c.setBgmEnabled(true);
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, true);
  c.closeSecondary();
  // Still muted from the fresh entry; reopen while muted.
  assert.equal(c.audioOwner.snapshot().muted, true);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, false,
    'after the free the same muted reopen is no longer kept');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop');
  // Unmute inside the freed repeat-visit stays silent.
  const playsBeforeUnmute = [...f.plays];
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.deepEqual(f.plays, playsBeforeUnmute,
    'freed clip stays silent on unmute inside the repeat visit');
});

// Full production lifecycle mirror of the review replay (OptionMenu_OnMsgOpen
// 0x5a908 frees at 0x5a930 via res_freeBGMSound 0x5c62c; MainFrame_ShowNotifySM
// 0x4e228 -> SM_PlayBg 0x5c76c would otherwise restart BG02 behind the
// notebook; Approved ROP1-B146 requires silence until notebook close, then
// GameFrame_Process 0x3ddb0 / CheckPlayBGM 0x5cabc reload). Host-mute happens
// before the first Options close, then reopen+unmute, second close, real
// Hide/Show, notebook frames, and notebook-close restart at 0.
const requireGate = createRequire(__TESTS_URL);
async function loadLifecycleFixture() {
  const fixtureUrl = new URL("./unit/rop1/rop1-s16-01-options-bgm-off-on-hold.test.js", __TESTS_URL);
  const fixtureSource = fs.readFileSync(fixtureUrl, 'utf8').split("\ntest('S16-01:")[0];
  const library = fixtureSource
    .replace(/from ['"](\.[^'"]+)['"]/g, (_, specifier) => `from '${new URL(specifier, fixtureUrl).href}'`)
    .replace("from 'acorn'", `from '${pathToFileURL(requireGate.resolve('acorn')).href}'`)
    .replace(/new URL\(['"](\.[^'"]+)['"], (?:import\.meta\.url|__TESTS_URL)\)/g, (_, p) => `new URL('${new URL(p, new URL('./__virtual__.test.js', __TESTS_URL)).href}')`)
    .replace("'trackKeyFor', 'ensureTrack'", "'toggleSoundMuted', 'trackKeyFor', 'ensureTrack'")
    .replace('    mapId: 17,', '    mapId: 0,');
  const url = `data:text/javascript;base64,${Buffer.from(library + '\nexport { createHostFixture, settle };').toString('base64')}`;
  return import(url);
}

test('GATE-T01 repeat-visit lifecycle: muted reopen stays silent through Hide/Show and restarts on notebook close', async () => {
  const { createHostFixture, settle } = await loadLifecycleFixture();
  const h = createHostFixture({ phase: 'ingame' });
  const { c } = h;
  const bg02 = c.bgmAudio(c.manifest, 2).src;
  const plays = () => h.events.filter(e => e[0] === 'bgm-play').map(e => [e[1] === bg02 ? 2 : e[1], e[2]]);
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await settle();
  assert.equal(plays().length, 1, 'audible room entry plays BG02 once');
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'first visit keeps the live clip');
  c.secondaryKey('down');
  c.secondaryKey('right');
  await settle();
  assert.equal(c.bgmEnabled, false, 'BGM OFF frees the kept clip');
  c.secondaryKey('right');
  await settle();
  assert.equal(c.bgmEnabled, true, 'BGM ON stays silent inside Options');
  assert.equal(c.toggleSoundMuted(), true, 'host-mute before the first Options close');
  c.secondaryKey('confirm');
  await settle();
  assert.equal(c.secondary, null, 'first Options close returns to the notebook');
  assert.equal(c.nativeMenu.isOpen(), true, 'notebook still owns Show after first close');
  assert.deepEqual(plays(), [[2, 0]], 'only the entry play so far');
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true, 'reopen Options while muted');
  assert.equal(c.secondary.optionsKeptClip, false, 'freed clip is not relabelled kept on muted reopen');
  assert.equal(c.audioOwner.snapshot().nativeRoomOptionsFreed, true, 'free marker survives');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop', 'free boundary still runs on repeat visit');
  assert.equal(c.toggleSoundMuted(), false, 'unmute inside the second Options visit');
  await settle();
  assert.deepEqual(plays(), [[2, 0]], 'unmute inside the freed visit stays silent');
  c.secondaryKey('confirm');
  await settle();
  assert.equal(c.secondary, null, 'second Options close returns to the notebook');
  assert.equal(c.nativeMenu.isOpen(), true, 'notebook still owns Show after second close');
  assert.deepEqual(plays(), [[2, 0]], 'second close adds no BG02 play');
  h.hide(2000);
  assert.equal(c.document.hidden, true, 'Hide delivered');
  h.show(2020);
  assert.equal(c.document.hidden, false, 'Show delivered');
  await settle();
  await h.stepFrame(60);
  await h.stepFrame(60);
  assert.deepEqual(plays(), [[2, 0]], 'Hide/Show plus notebook frames keep the freed clip silent');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop', 'freed clip still reserved as stop');
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'released', 'freed phase survives Show');
  assert.equal(c.closeNativeMenu(), true, 'notebook close');
  assert.deepEqual(plays(), [[2, 0]], 'close callback itself starts no audio');
  await h.stepFrame(60);
  await h.stepFrame(60);
  assert.deepEqual(plays(), [[2, 0], [2, 0]], 'one BG02 restart from zero on room return');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-r33-v01-muted-open-options.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-r33-v01-muted-open-options", async () => {
// S16-V01 round 33: Options opened while the host mute is on is not the
// raw native free (OptionMenu_OnMsgOpen 0x5a930 frees, but Approved
// ROP1-B96 keeps the clip; host mute is output-only). Unmute restarts the
// kept BG02/BG08 inside Options and on the notebook afterwards.

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const nodes = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => (node.type === 'ExportNamedDeclaration' ? node.declaration : node));
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name || n?.declarations?.some(d => d.id.name === name));
  assert.ok(node, name);
  return appSource.slice(node.start, node.end);
}
const definitions = [
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard', 'isAutoplayBlockError',
  'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'trackKeyFor', 'pack1MinigameTrackKey',
  'ensureTrack', 'desiredTrackKey', 'titleTrackKeyForView', 'serviceNativeMapBgm',
  'unlockAudio', 'toggleSoundMuted', 'isOptionsAudioHeld', 'setBgmEnabled', 'stopBgmPlayback',
  'openSecondary', 'closeSecondary',
].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function fixture(phase) {
  const plays = [];
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: {} },
    screen: phase === 'nogame' ? 'title' : 'game',
    request: 1,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    soundBtn: { textContent: '', setAttribute: noop },
    gate: { isCurrent: token => token === c.request },
    session: phase === 'ingame' ? { wait: null } : null,
    lastSnap: phase === 'ingame' ? { bgm: { id: 2, enabled: 1 } } : null,
    mg: null,
    titleMenu: null,
    rankingOverlay: null,
    exitOverlay: null,
    manifest: {},
    bgmAudio: (_m, id) => ({ src: `bg-${id}.ogg` }),
    secondary: null,
    nativeMenu: { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 1, tab: 0, noticeKind: null }) },
    catalogs: {},
    pendingOverviewMenuPoint: null,
    lastPanelSig: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastTitleSuspended: false,
    titleMount: null,
    installFirstGestureHooks: noop,
    frameLoop: null,
    appHidden: false,
    pack1FrameDelivery: undefined,
    queueNativeBgmPrepare: () => null,
    syncChrome: noop,
    notify: noop,
    requestMenuPaint: noop,
    requestTitlePaint: noop,
    focusSecondaryLeaf: noop,
    focusTitleSelection: noop,
    ensureSecondaryLayer: () => ({ hidden: true, replaceChildren: noop }),
    secondarySourceIngame: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    sanitizeOptionValues: v => v,
    currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    liveVmEndingBytes: () => [0, 0, 0],
    unionEndingBytes: () => [0, 0, 0],
  });
  c.createMenuOwner = createMenuOwner;
  c.advanceOwner = advanceOwner;
  c.restampState = restampState;
  c.createOptionsMenu = createOptionsMenu;
  vm.runInContext(definitions, c);
  c.audioOwner = c.createAudioOwner({
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const el = {
        src, currentTime: 0, loop: false, paused: true,
        play() { el.paused = false; plays.push(src); return Promise.resolve(); },
        pause() { el.paused = true; },
        removeAttribute() { el.src = ''; },
        load: noop,
      };
      return el;
    },
  });
  return { c, plays };
}

test('S16-V01 muted-open then notebook unmute restarts BG02 at once', async () => {
  const f = fixture('ingame');
  const { c } = f;
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.deepEqual(f.plays, ['bg-2.ogg']);
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'muted open keeps the room clip');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  c.closeSecondary();
  // Notebook overview, still muted: no sound yet.
  assert.equal(c.audioOwner.snapshot().bgmKey, null);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-2.ogg', 'bg-2.ogg']);
});

test('S16-V01 muted-open then inside-Options unmute restarts BG02', async () => {
  const f = fixture('ingame');
  const { c } = f;
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true);
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.isOptionsAudioHeld(), true);
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-2.ogg', 'bg-2.ogg']);
});

test('S16-V01 muted room entry then inside-Options unmute restarts BG02', async () => {
  const f = fixture('ingame');
  const { c } = f;
  c.screen = 'title';
  c.session = null;
  c.lastSnap = null;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.equal(c.toggleSoundMuted(), true);
  // Room entry under the same host mute (EventMgr_onMsgMapEvent 0x3980c):
  // the APK selects the room index, so the kept room key must restart on
  // unmute even though the entry release left owner bgmKey 'stop'.
  c.screen = 'game';
  c.session = { wait: null };
  c.lastSnap = { bgm: { id: 2, enabled: 1 } };
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2', preserveLive: true });
  c.ensureTrack('bgm:2', c.request, { nativeMapLoad: true });
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg'], 'muted entry starts no player');
  assert.equal(c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  assert.equal(c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'muted room selection is kept, not an Options free');
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-2.ogg']);
});

test('S16-V01 title muted-open then inside-Options unmute restarts BG08', async () => {
  const f = fixture('nogame');
  const { c } = f;
  c.ensureTrack('bgm:8', c.request);
  await flush();
  assert.deepEqual(f.plays, ['bg-8.ogg']);
  assert.equal(c.toggleSoundMuted(), true);
  assert.equal(c.openSecondary('options', { phase: 'nogame' }), true);
  assert.equal(c.secondary.optionsKeptClip, true, 'muted title open keeps BG08');
  assert.equal(c.toggleSoundMuted(), false);
  await flush();
  assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.deepEqual(f.plays, ['bg-8.ogg', 'bg-8.ogg']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-r4-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-r4-audio", async () => {
// S16-R4-01: Options touch audio timing parity with native libroomofprey1.arm32:
// - OptionMenu_Render (0x5af0c) calls OptionMenu_drawBg (0x5abec).
// - OptionMenu_drawBg 0x5ac38..0x5ac3c branches to touch check at 0x5aed4..0x5aee8
//   before drawing option rows.
// - OptionMenu_checkTouchPoint (0x5a814) calls OptionMenu_KeyPressed(-4) (0x5b160).
// - OptionMenu_KeyPressed at 0x5b314/0x5b350 calls SM_PlayMenu(0) (0x5c6b4),
//   which selects EFF04 at 0x5c6b8 and plays preview sound immediately.
// - Title Options Cancel branches at 0x5b348 to MenuFrame_SetElementFunc (0x51ee4),
//   whose 0x51f24..0x51f30 calls SM_loadBgSoundClip(8) and SM_PlayBg(1) to restart
//   BG08 immediately.
// - timerCB (0x56874) runs MainFrame_Render (0x56898) before CUSTOM_grpFlushLcd (0x568c4).
// All audio dispatches occur before LCD frame presentation.

const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => (node.type === 'ExportNamedDeclaration' ? node.declaration : node));
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name
    || n?.declarations?.some(decl => decl.id?.name === name));
  assert.ok(node, `production declaration ${name}`);
  return source.slice(node.start, node.end);
}

function createOwner() {
  let rev = 0;
  let live = true;
  return {
    get rev() { return rev; },
    isLive: () => live,
    detach: () => { live = false; },
    advance: () => { rev++; },
  };
}

function fixture(pack = 1) {
  const trace = [];
  const owner = createOwner();
  const state = createOptionsMenu({ phase: 'nogame', options: [5, 0, 0, 3, 0], endings: [0, 0, 0], selectedRow: 2 });
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    screen: 'title',
    request: 1,
    rankingOverlay: null,
    exitOverlay: null,
    titlePaintBusy: false,
    titlePaintWanted: false,
    gate: { isCurrent: () => true },
    titleMenu: { state: { view: 'main', anim: 1 }, isCurrentPlan: () => true, paintIdentity: () => ({}), consumePaintIntent: () => null, commitPaint: () => c.titleMenu.state },
    secondary: { kind: 'options', phase: 'nogame', owner, leaf: state, renderPoint: null, returnTo: { type: 'title-main' } },
    renderer: {
      present: () => trace.push(['present']),
      font: { drawGlyph: () => {} },
    },
    sprites: new Map(),
    buildTitleMenuPlan: () => ({ ops: [] }),
    prepareAndPaintMenu: async () => 'painted',
    resolveTitleArt: async () => ({}),
    nogameNotebookOps: () => [],
    paintMenuPlan: () => {},
    paintSecondaryOverlay: async () => {
      const point = c.secondaryRenderPoint();
      return { status: 'painted', point };
    },
    syncTitleDestinationMusic: (prev, next) => {
      trace.push(['sync-bgm', prev, next]);
    },
    previewMenuSound: () => {
      trace.push(['preview-eff04']);
    },
    commitOptionsTransaction: (options, endings) => {
      trace.push(['commit-options', options, endings]);
      return { ok: true };
    },
    advanceOwner: (o) => o.advance(),
    restampState: (s, o) => ({ ...s, ownerRevision: o.rev }),
    syncChrome: () => {},
    lastPanelSig: null,
    choiceTabAvailable: () => false,
    secondaryTabIconTo: () => {},
    bgmEnabled: true,
    muted: false,
    setBgmEnabled: (on) => { c.bgmEnabled = on; },
    sfxEnabled: true,
    setGameFps: () => {},
    textRevealMode: 'basic',
    stopBgmPlayback: () => {},
    unlockAudio: () => { trace.push(['unlock-audio']); },
    closeSecondary: () => { c.secondary = null; trace.push(['close-secondary']); },
    openSecondary: () => {},
    requestTitlePaint: () => {},
    requestMenuPaint: () => {},
    refreshTitleMount: () => {},
    reportError: (err) => { throw err; },
    notify: (msg) => { trace.push(['notify', msg]); },
    LOGICAL_WIDTH: 240,
    LOGICAL_HEIGHT: 400,
    optionsTouch,
    nativeTitleReturnOwnsInput: () => false,
    nativeMenu: { snapshot: () => ({ open: true, epoch: 1, rev: 1, tab: 3 }) },
    menuAcquireGen: 0,
    menuAcquireQueue: [],
    itemMenuRenderPoint: () => null,
    charSelRenderPoint: () => null,
    paintNativeMenu: () => {},
    buildSecondaryPlan: () => ({ kind: 'options-menu', ops: [] }),
    isLiveFor: () => true,
    assertSecondaryArtReady: () => {},
    paintPlan: () => {},
    secondaryCanvasAdapter: () => ({}),
    menuPaintIdentity: { epoch: 1, rev: 1, seq: 1 },
    stampMenuPaintIdentity: () => {},
    session: { snapshot: () => ({}) },
    catalogs: {},
    menuTransferDisabled: () => false,
  });

  const extracted = [
    'secondaryRenderPoint',
    'stageAcceptedOptionsTouch',
    'commitSecondaryRenderPoint',
    'runOptionIntents',
    'runSecondaryEffect',
    'secondaryOptionsCommit',
    'paintTitleMenuOverlay',
    'commitMenuComposition',
  ].map(actual).join('\n');

  vm.runInContext(extracted, c);
  return { c, trace, owner };
}

// OptionMenu_drawBg 0x5aed4..0x5aee8 -> OptionMenu_KeyPressed(-4) 0x5b350
// calls SM_PlayMenu(0) -> EFF04 before CUSTOM_grpFlushLcd 0x568c4.
test('S16-R4-01 Title Options row touch issues preview EFF04 before present', async () => {
  const { c, trace } = fixture(1);
  c.secondary.renderPoint = Object.freeze({ x: 100, y: 205 }); // SFX row
  const status = await c.paintTitleMenuOverlay(1);
  assert.equal(status, 'painted');

  const eff04Idx = trace.findIndex(t => t[0] === 'preview-eff04');
  const presentIdx = trace.findIndex(t => t[0] === 'present');
  assert.ok(eff04Idx !== -1, 'preview-eff04 was called');
  assert.ok(presentIdx !== -1, 'present was called');
  assert.ok(eff04Idx < presentIdx, 'preview-eff04 called before present');
  assert.equal(trace.filter(t => t[0] === 'preview-eff04').length, 1, 'single-shot preview sound');
});

// OptionMenu_KeyPressed 0x5b31c calls OptionMenu_SaveFile 0x5b140 (UM_FileWrite)
// before 0x5b348 branches to MenuFrame_SetElementFunc 0x51ee4 (which loads and
// plays BG08 at 0x51f24..0x51f30) before CUSTOM_grpFlushLcd 0x568c4.
test('S16-R4-01 Title Options Cancel stages save < BG08 < present without duplicate write', async () => {
  const { c, trace } = fixture(1);
  c.secondary.renderPoint = Object.freeze({ x: 230, y: 390 }); // Cancel zone
  const status = await c.paintTitleMenuOverlay(1);
  assert.equal(status, 'painted');

  const commitOptionsIdx = trace.findIndex(t => t[0] === 'commit-options');
  const syncBgmIdx = trace.findIndex(t => t[0] === 'sync-bgm');
  const presentIdx = trace.findIndex(t => t[0] === 'present');
  const closeIdx = trace.findIndex(t => t[0] === 'close-secondary');

  assert.ok(commitOptionsIdx !== -1, 'commit-options was called');
  assert.ok(syncBgmIdx !== -1, 'sync-bgm was called');
  assert.ok(presentIdx !== -1, 'present was called');
  assert.ok(closeIdx !== -1, 'close-secondary was called');

  assert.ok(commitOptionsIdx < syncBgmIdx, 'commit-options called before sync-bgm (save < BG08)');
  assert.ok(syncBgmIdx < presentIdx, 'sync-bgm called before present (BG08 < present)');
  assert.ok(presentIdx < closeIdx, 'present called before close-secondary');
  assert.equal(trace.filter(t => t[0] === 'commit-options').length, 1, 'single-shot staged commit (no duplicate write)');
  assert.equal(trace.filter(t => t[0] === 'unlock-audio').length, 0, 'no duplicate unlockAudio');
  assert.equal(c.secondary, null, 'secondary overlay closed');
});

// OptionMenu_KeyPressed 0x5b31c calls OptionMenu_SaveFile 0x5b140 (UM_FileWrite)
// without checking the write return code, then 0x5b348 installs MenuFrame (BG08).
// Port ROP1-B10: storage write failure still proceeds with save < BG08 < present
// and single-shot save, and retains the post-present failure notification.
test('S16-R4-01 Title Options Cancel failed storage stages save < BG08 < present and retains failure notice', async () => {
  const { c, trace } = fixture(1);
  c.commitOptionsTransaction = (options, endings) => {
    trace.push(['commit-options', options, endings]);
    return { ok: false };
  };
  c.secondary.renderPoint = Object.freeze({ x: 230, y: 390 }); // Cancel zone
  const status = await c.paintTitleMenuOverlay(1);
  assert.equal(status, 'painted');

  const commitOptionsIdx = trace.findIndex(t => t[0] === 'commit-options');
  const syncBgmIdx = trace.findIndex(t => t[0] === 'sync-bgm');
  const presentIdx = trace.findIndex(t => t[0] === 'present');
  const closeIdx = trace.findIndex(t => t[0] === 'close-secondary');
  const notifyIdx = trace.findIndex(t => t[0] === 'notify');

  assert.ok(commitOptionsIdx !== -1, 'commit-options was called');
  assert.ok(syncBgmIdx !== -1, 'sync-bgm was called');
  assert.ok(presentIdx !== -1, 'present was called');
  assert.ok(closeIdx !== -1, 'close-secondary was called');
  assert.ok(notifyIdx !== -1, 'notify was called on failure');

  assert.ok(commitOptionsIdx < syncBgmIdx, 'commit-options called before sync-bgm (save < BG08)');
  assert.ok(syncBgmIdx < presentIdx, 'sync-bgm called before present (BG08 < present)');
  assert.ok(presentIdx < closeIdx, 'present called before close-secondary');
  assert.equal(trace.filter(t => t[0] === 'commit-options').length, 1, 'single-shot staged commit on failure');
  assert.equal(trace[notifyIdx][1], '설정을 저장하지 못했습니다', 'retains failure notice');
  assert.equal(c.secondary, null, 'secondary overlay closed despite write failure');
});

// In-game notebook Options: OptionMenu_Render 0x5af0c touch check at 0x5aed4
// applies row and requests EFF04 before CUSTOM_grpFlushLcd 0x568c4.
test('S16-R4-01 In-game Notebook Options row touch issues preview EFF04 before present', () => {
  const { c, trace, owner } = fixture(1);
  c.screen = 'game';
  const leaf = createOptionsMenu({ phase: 'ingame', options: [5, 0, 0, 3, 0], endings: [0, 0, 0], selectedRow: 2 });
  c.secondary = { kind: 'options', phase: 'ingame', owner, leaf, renderPoint: Object.freeze({ x: 100, y: 168 }), returnTo: { type: 'overview' } };

  const prepared = {
    epoch: 1, rev: 1, tab: 3, acquireGen: 0, acquireHead: null, secondary: c.secondary,
    secondaryPre: { status: 'ready', live: owner, groups: {} },
    ops: [], assets: {}, texts: [],
  };

  const status = c.commitMenuComposition(prepared, 1);
  assert.equal(status, 'painted');

  const eff04Idx = trace.findIndex(t => t[0] === 'preview-eff04');
  const presentIdx = trace.findIndex(t => t[0] === 'present');
  assert.ok(eff04Idx !== -1, 'preview-eff04 was called');
  assert.ok(presentIdx !== -1, 'present was called');
  assert.ok(eff04Idx < presentIdx, 'preview-eff04 called before present');
  assert.equal(trace.filter(t => t[0] === 'preview-eff04').length, 1, 'single-shot preview sound');
});

// Packs 2-6 do not change: pre-present options staging and cancel handoff stay Pack 1 only.
test('S16-R4-01 Packs 2-6 do not issue Options touch audio before present', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const { c, trace } = fixture(pack);
    c.secondary.renderPoint = Object.freeze({ x: 100, y: 205 }); // SFX row
    const status = await c.paintTitleMenuOverlay(1);
    assert.equal(status, 'painted');

    const eff04Idx = trace.findIndex(t => t[0] === 'preview-eff04');
    const presentIdx = trace.findIndex(t => t[0] === 'present');
    assert.ok(eff04Idx !== -1, 'preview-eff04 was called eventually in commit');
    assert.ok(presentIdx < eff04Idx, 'present was called BEFORE preview-eff04 in packs 2-6');
  }
});

// Approved deviation ROP1-B10: option write failure applies live settings and still issues audio.
test('S16-R4-01 ROP1-B10 Options touch write failure sets optionsSaveFailed and still plays EFF04 before present', async () => {
  const { c, trace } = fixture(1);
  c.commitOptionsTransaction = () => ({ ok: false });
  c.secondary.renderPoint = Object.freeze({ x: 100, y: 205 }); // SFX row
  const status = await c.paintTitleMenuOverlay(1);
  assert.equal(status, 'painted');
  assert.equal(c.secondary.optionsSaveFailed, true);
  const eff04Idx = trace.findIndex(t => t[0] === 'preview-eff04');
  const presentIdx = trace.findIndex(t => t[0] === 'present');
  assert.ok(eff04Idx !== -1 && eff04Idx < presentIdx, 'preview-eff04 called before present even on write failure');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-v01-title-bgm-element-release.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-v01-title-bgm-element-release", async () => {
      const flush = __imp_0_flush;
// S16-V01 / ROP1-B159: original clip-object leak in LoadBGMSound.
//
// Native (libroomofprey1.arm32): LoadBGMSound 0x5c8f4 creates a new
// MEDIAPLAYER clip (0x5c950 bl MC_mdaClipCreate) and stores it over the
// global _pBgmClip (0x5c95c-0x5c960) without freeing the previous clip.
// MenuFrame_SetElementFunc 0x51f24-0x51f30 reloads and plays BG08 on every
// install (title -> 게임시작 -> 취소, 도움말 -> close), so every return with a
// live clip leaks the old 32-byte struct, its handle block and the host
// Segment. MC_mdaClipFree 0x6424c is only reached from FreeBGMSound.
//
// The port's audio owner releases every replaced element (startBgm). This is
// the owner-approved improvement, recorded as ROP1-B159; the port must keep
// a single live title BGM element across those cycles.

test('ROP1-B159 (S16-V01): repeated 게임시작/취소 cycles keep one live BG08 element', async () => {
  const h = titleHost('main');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.players.length, 1, 'one live title clip');
  assert.equal(h.state.plays.length, 1);

  for (let cycle = 0; cycle < 3; cycle++) {
    h.c.dispatchTitleKey('ok');
    assert.equal(h.menu.state.view, 'new', 'main row 0 enters the 게임시작 sub-menu');
    h.c.dispatchTitleKey('back');
    assert.equal(h.menu.state.view, 'main', 'CLR returns to the main menu');
    await flush();
  }

  assert.equal(h.state.players.length, 1,
    'MenuFrame_SetElementFunc 0x51f28 never replaced the live clip (Approved ROP1-B94); no second element exists');
  assert.equal(h.state.plays.length, 1, 'the live clip was never restarted');
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
});

test('ROP1-B159 (S16-V01): 도움말 close keeps the live BG08 element', async () => {
  const h = secondaryHost('help');
  assert.equal(h.c.secondary?.kind, 'help');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.players.length, 1);

  h.setNow(100060);
  h.c.secondaryKey('cancel'); // HelpMenu_KeyPressed 0x4a1b0 -> MenuFrame_SetElementFunc 0x51ee4
  await flush();
  assert.equal(h.c.secondary, null, 'Help closed back to the main menu');
  assert.equal(h.state.players.length, 1,
    'the clip reload reuses the live BG08 element instead of leaking it');
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
});

test('ROP1-B159 (S16-V01): a replaced clip element is released, never leaked', async () => {
  const h = titleHost('main');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  const first = h.state.players[0];
  assert.equal(first.src === '', false);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');

  // The native overwrite path: a new LoadBGMSound clip replaces the old
  // _pBgmClip. The approved improvement releases the old element first.
  h.c.audioOwner.stopBgm();
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.players.length, 2, 'a replacement element was prepared');
  assert.equal(first.src, '', 'the replaced element was released before the new clip started');
  assert.equal(h.state.players[1].src === '', false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s17-b376-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s17-b376-text", async () => {
/**
 * Approved ROP1-B376 (S17-01): the Ending-6 line misspells '경찰청'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 serves mf/_FILE_M_112 string 5 verbatim:
 * '소개하지, 이쪽은 경찰정 제일의 형사 김주환.' The port serves the
 * standard spelling for exactly that id (src/render/text.js), keeping
 * the drawn 1-page 2-line shape ('정' and '청' share the 11 px advance).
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
  [112, 5, '소개하지, 이쪽은 경찰정 제일의 형사 김주환.', '소개하지, 이쪽은 경찰청 제일의 형사 김주환.'],
];

test('ROP1-B376 (S17-01): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B376 (S17-01): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B376 (S17-01): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of LINES) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B376 (S17-01): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of LINES) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B376'), `${bank}#${textId} approved id`);
  }
});

test('ROP1-B376 (S17-01): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/core/patches/dialogue-overlay.js'), 'utf8');
  assert.ok(textSrc.includes('// Approved ROP1-B376 (S17-01):'), 'marker present in text.js');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s17-b377-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s17-b377-text", async () => {
/**
 * Approved ROP1-B377 (S17-03): the Ending-12 line uses '핏자욱이'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 serves mf/_FILE_M_26 string 2 verbatim:
 * '파리한 안색의 얼굴에;검붉은 핏자욱이;엉겨붙어 있다.' The port serves
 * the standard spelling for exactly that id (src/render/text.js),
 * keeping the explicit 3-line ';' layout ('욱' and '국' share the 11 px advance).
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
  [26, 2, '파리한 안색의 얼굴에;검붉은 핏자욱이;엉겨붙어 있다.', '파리한 안색의 얼굴에;검붉은 핏자국이;엉겨붙어 있다.'],
];

test('ROP1-B377 (S17-03): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B377 (S17-03): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B377 (S17-03): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of LINES) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B377 (S17-03): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of LINES) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B377'), `${bank}#${textId} approved id`);
  }
});

test('ROP1-B377 (S17-03): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/core/patches/dialogue-overlay.js'), 'utf8');
  assert.ok(textSrc.includes('// Approved ROP1-B377 (S17-03):'), 'marker present in text.js');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s17-b378-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s17-b378-text", async () => {
/**
 * Approved ROP1-B378 (S17-04): the Ending-13 line joins the unit noun '개'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 serves mf/_FILE_M_31 string 55 verbatim:
 * '}놀라 달려오는 사람들의 얼굴이 수십개 수백개 수만개로 겹쳐보인다.&'
 * The port serves the standard spacing for exactly that id
 * (src/render/text.js): '수십 개 수백 개 수만 개로' and '겹쳐 보인다',
 * keeping the 1-page 2-line shape at width 218.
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
  [31, 55, '}놀라 달려오는 사람들의 얼굴이 수십개 수백개 수만개로 겹쳐보인다.&', '}놀라 달려오는 사람들의 얼굴이 수십 개 수백 개 수만 개로 겹쳐 보인다.&'],
];

test('ROP1-B378 (S17-04): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B378 (S17-04): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B378 (S17-04): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of LINES) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B378 (S17-04): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of LINES) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B378'), `${bank}#${textId} approved id`);
  }
});

test('ROP1-B378 (S17-04): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/core/patches/dialogue-overlay.js'), 'utf8');
  assert.ok(textSrc.includes('// Approved ROP1-B378 (S17-04):'), 'marker present in text.js');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s17-death-flash.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s17-death-flash", async () => {
const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));

// GameOver_tick 0x3e864..0x3e87c checks the sign BEFORE subtracting 8, so the
// last drawn state-9 alpha is -6. GameOver_setAlpha 0x3e730 leaves DM alpha
// full, and GameOver_Render 0x3ebd0/0x3ebe4 draws REC0 under white 250.
// Approved ROP1-B61 (S17-02) omits both on that held frame.
for (const kind of [0, 3]) {
  test(`ROP1-B61: GO${kind} ends state9 on black instead of a full caption`, () => {
    const owner = createNativeGameOver({ kind, rec0MaxFrames: 36 });
    const alphas = [], fills = [];
    let calls = 0, completed = false, lastPlan = null, spritePaints = 0;
    const renderer = {
      width: 240, height: 400,
      ctx: { globalAlpha: 1, fillStyle: '', fillRect() { fills.push(this.globalAlpha); } },
      clear() {}, drawAnchored() {}, drawSpriteParts() { spritePaints += 1; },
    };
    for (; calls < 200; calls += 1) {
      const frame = owner.step(calls);
      if (frame.completed) { completed = true; break; }
      if (frame.display?.nativeState !== 9) continue;
      alphas.push(frame.display.alpha);
      const plan = gameOverPlan(frame.display, { rec0: sprites.get('s/REC0') });
      lastPlan = plan;
      const fill = plan.ops.find(op => op.op === 'fill-white');
      const sprite = plan.ops.find(op => op.op === 'sprite');
      if (frame.display.alpha <= 0) {
        assert.equal(sprite, undefined, 'terminal nonpositive frame must not draw REC0');
        assert.equal(fill, undefined, 'terminal nonpositive frame must not draw the white overlay');
      } else {
        assert.equal(Math.round(fill.alpha * 255), frame.display.alpha);
        assert.equal(Math.round(sprite.alpha * 255), frame.display.alpha);
      }
      const spritesBefore = spritePaints;
      paintGameOverPlan(renderer, { rem0: Array(8).fill({}), rec0: Array(8).fill({}) }, plan);
      if (frame.display.alpha <= 0) assert.equal(spritePaints, spritesBefore);
    }
    assert.equal(completed, true);
    assert.equal(calls, 155, 'the following, 156th call completes without a draw');
    assert.deepEqual(alphas, Array.from({ length: 17 }, (_, i) => 122 - 8 * i));
    assert.deepEqual(fills.map(alpha => Math.round(alpha * 255)), alphas.slice(0, -1));
    assert.deepEqual(lastPlan.ops.map(op => op.op), ['reset-alpha', 'fill']);
    assert.equal(spritePaints, 16, 'only the sixteen positive fade frames draw REC0');
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s17-ending-padding.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s17-ending-padding", async () => {
const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));
const locked = { endings: [0, 0, 0] };
function menu(deferred, endings = locked) {
  const controller = createNativeTitleMenu({ endings, deferEndingMenuTouch: deferred });
  controller.skipTitleGate();
  for (const key of ['ok', 'ok', 'down', 'down', 'ok']) controller.pressKey(key);
  assert.equal(controller.state.view, 'endings');
  return controller;
}
function rejectBlank(controller, id) {
  const selected = controller.state.endingSelected;
  controller.touch(id === 18 ? 131 : 153, 180);
  const painted = controller.paintState;
  assert.equal(painted.endingSelected, selected);
  controller.commitPaint(painted);
  assert.equal(controller.state.endingSelected, selected);
}

// KeywordMenu_init 0x4ca20..44: N18/C5; EndMenu_checkTouchPoint 0x4c0bc..d4:
// pitch22/20. Menu_ProcessTouchTable 0x51e68..74 stores row*5+col without N18 guard.
// KeywordMenu_OnMsgOpen 0x4cee4..f4:12x14 (strict upper bounds per Approved ROP1-B136 (S08-01)).
test('ROP1-B62: blank cells and their borders are excluded while real ending17 stays touchable', () => {
  for (let y = 179; y <= 196; y += 1) for (let x = 130; x <= 166; x += 1) {
    assert.equal(endingIdAtPoint(x, y), null, `point ${x},${y}`);
  }
  assert.equal(endingIdAtPoint(109, 180), 17);
  assert.equal(endingIdAtPoint(120, 193), 17);
  assert.equal(endingIdAtPoint(121, 194), null);
  assert.equal(endingIdAtPoint(65, 200), null, 'a fifth row is outside ceil(18/5)');
});

for (const deferred of [false, true]) for (const id of [18, 19]) {
  test(`ROP1-B62: blank${id}, deferred=${deferred}, retains selection and the locked footer`, () => {
    const controller = menu(deferred);
    rejectBlank(controller, id);
    const catalog = { title() { assert.fail('locked title read'); }, outline() { assert.fail('locked outline read'); } };
    // EndMenu_Render 0x4c588..59c reads the selected packed bit even for blank18/19.
    const grid = describeEndingGrid(controller.state, controller.endings, catalog);
    assert.equal(grid.selectedId, 0);
    assert.equal(grid.cells.length, 18);
    assert.equal(grid.cells.filter(cell => cell.selected).length, 1);
    assert.deepEqual(grid.footer, { kind: 'locked', title: '미확인 엔딩', outline: null });
    const plan = endingGridPlan(controller.state, { rcno: sprites.get('s/RCNO') }, grid);
    assert.equal(plan.ops.filter(op => op.op === 'icon' && op.group === 'rmkw').length, 18);
    assert.equal(plan.ops.some(op => op.op === 'icon' && op.group === 'rmgm'), true);
    assert.equal(plan.ops.find(op => op.textId === 'rtcm:10').text, '미확인 엔딩');
    assert.equal(controller.pressKey('ok').changed, false, 'the retained real ending0 is locked');
    controller.touch(id === 18 ? 143 : 165, 194);
    controller.commitPaint(controller.paintState);
    assert.equal(controller.state.view, 'endings', 'a second blank-cell tap is ignored too');
    assert.equal(controller.state.endingSelected, 0);
    controller.pressKey('back');
    assert.equal(controller.state.view, 'new');
    assert.equal(controller.state.newSelected, 2);
  });

  // shiftRow 0x5187c..94 / 0x518f0..5190c; shiftCurSel 0x51580..b0.
  for (const [key, expected] of [['up', 15], ['down', 5], ['left', 17], ['right', 1]]) {
    test(`ROP1-B62: ${key} after ignored blank${id}, deferred=${deferred}, selects${expected}`, () => {
      const controller = menu(deferred);
      rejectBlank(controller, id);
      controller.pressKey(key);
      assert.equal(controller.state.endingSelected, expected);
    });
  }
}

test('ROP1-B62: blank-cell touch cannot read a reserved packed bit or catalog entry', () => {
  const endings = normalizeEndingSource({ endings: [0, 0, 4] });
  const controller = menu(false, { endings: [0, 0, 4] });
  rejectBlank(controller, 18);
  const calls = [];
  const grid = describeEndingGrid(controller.state, endings, {
    title(id) { calls.push(id); return 'reserved title'; },
    outline(id) { calls.push(id); return 'reserved outline'; },
  });
  assert.equal(grid.cells.length, 18);
  assert.equal(grid.footer.kind, 'locked');
  assert.deepEqual(calls, []);
  assert.throws(() => endings.isUnlocked(24), RangeError);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s17-terminal-lifecycle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s17-terminal-lifecycle", async () => {
const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const unwrap = node => node.type === 'ExportNamedDeclaration' ? node.declaration : node;
const functions = new Map(ast.body.map(unwrap).filter(node => node?.type === 'FunctionDeclaration').map(node => [node.id.name, node]));
const initializers = new Map();
function visit(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'VariableDeclarator' && ['onAppHidden', 'onAppVisible'].includes(node.id?.name)) {
    assert.equal(initializers.has(node.id.name), false);
    initializers.set(node.id.name, node.init);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') visit(value);
  }
}
visit(ast);
// Reuse only the IO fixture declaration; every product callback and frameLoop
// still executes verbatim from current app.js. No prior parity claims are inputs.
const fixtureText = readFileSync(new URL("./unit/rop1/rop1-gameover-loader-preflight.test.js", __TESTS_URL), 'utf8');
const fixtureNode = parse(fixtureText, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .find(node => node.type === 'FunctionDeclaration' && node.id.name === 'fixture');
const existingFixture = new Function('assert', 'vm', 'createNativeGameOver', 'source', 'ast',
  `${fixtureText.slice(fixtureNode.start, fixtureNode.end)}\nreturn fixture;`)
  (assert, vm, createNativeGameOver, source, ast);

async function fixture({ pack = 1, kind = 0, inheritedPaused = false } = {}) {
  const h = existingFixture({ pack, kind }), c = h.c;
  let now = 1000;
  Object.assign(c, {
    Date: { now: () => now }, performance: { now: () => now },
    retainedNativePlaytimeAnchor: 1000, retainedNativePlaytimePaused: inheritedPaused,
    lastPlaytimeTick: 1000, playtimeMs: 0, lastTick: 1000,
    timerRun: { minutes: 10, running: true, endsAt: 601000, remainingMs: 600000 },
    pendingAppTimerResume: null, pendingNativeQuickSave: null, pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null, secondary: null, mg: null,
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    pack1HostBoundary: { flush() {} }, bgmHiddenLive: false,
    audioOwner: { snapshot: () => ({ ok: false, pending: false }), pauseBgm() {} },
    PACK1_NATIVE_MAX_RANK_SECONDS: 359999, localStorage: {}, recordHappyEndClear() {},
  });
  const heldResume = { session: c.session, request: c.request };
  c.pendingCheckpointPlaytimeResume = heldResume;
  for (const name of ['gameTouchClock', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'pauseTimerForAppHide', 'resumeTimerAfterAppShow', 'onAppHidden', 'onAppVisible',
    'isNewCycleGameoverResolve', 'handleGameoverResolveClock']) {
    const node = functions.get(name); assert.ok(node, name);
    vm.runInContext(source.slice(node.start, node.end), c);
  }
  for (const [name, property] of [['onAppHidden', 'installedHide'], ['onAppVisible', 'installedShow']]) {
    const node = initializers.get(name); assert.ok(node, name);
    c[property] = vm.runInContext(`(${source.slice(node.start, node.end)})`, c);
  }
  const owner = c.ensureGameOverOwner();
  h.resolveAssets(); assert.equal(await owner.preflight, 'ready');
  return { ...h, heldResume,
    frame(time) { now = time; c.frameLoop(time); assert.deepEqual(h.errors, []); },
    hide(time) { now = time; c.installedHide(); c.onAppHidden(); },
    show(time) { now = time; c.installedShow(); c.onAppVisible(); },
    at(time) { now = time; },
  };
}

// GameOver_SetElementFunc 0x3e5c8/cc installs MainFrame_Null for both lifecycle
// callbacks via MainFrame_ElementAt0x4da70. MainFrame_HideNotify0x4e2bc and
// ShowNotify0x4e25c invoke them without PlaytimePause. A subsequent real
// GameFrame_PlaytimePause0x3d714..738 adds wallNow-anchor, including suspension.
// Approved ROP1-B80 (S21-03): the port pauses playtime on every owner's hide
// and resumes only an owner that was running before the hide.
for (const kind of [0, 1, 3]) for (const inheritedPaused of [false, true]) {
  test(`ROP1-B65: GO${kind} hide/show pauses and resumes inherited pause${Number(inheritedPaused)}`, async () => {
    const h = await fixture({ kind, inheritedPaused }), c = h.c;
    h.frame(3000);
    assert.equal(c.playtimeMs, inheritedPaused ? 0 : 2000);
    h.hide(3000); h.hide(4000);
    const phase = c.gameFrame, paints = h.paints.length;
    h.frame(5000); h.frame(7000);
    assert.equal(c.gameFrame, phase, 'hidden RAFs do not advance native presentation');
    assert.equal(h.paints.length, paints);
    // Approved ROP1-B65 / ROP1-B77 / ROP1-B80 (S17-01): terminal Hide pauses running playtime and Show resumes only when this Hide paused it; an existing pause (MainFrame_Null 0x4d974 / GameFrame_PlaytimePause 0x3d6d8) stays paused.
    assert.equal(c.retainedNativePlaytimePaused, true);
    assert.equal(c.retainedNativePlaytimeAnchor, 1000);
    h.show(8000); h.show(8000);
    assert.equal(c.retainedNativePlaytimePaused, inheritedPaused);
    assert.equal(c.retainedNativePlaytimeAnchor, inheritedPaused ? 1000 : 8000);
    assert.equal(c.pendingCheckpointPlaytimeResume, inheritedPaused ? h.heldResume : null,
      inheritedPaused ? 'Null terminal Show preserves an inherited pause receipt' : 'visible terminal clock resumes from its fresh anchor');
    h.frame(9000);
    assert.equal(c.playtimeMs, inheritedPaused ? 0 : 3000);
    // Independent countdown canary: preserve the existing pause/resume policy.
    assert.equal(c.timerRun.running, true);
    assert.equal(c.timerRun.endsAt, 601000, 'Null lifecycle leaves the armed gas anchor unchanged');
    if (kind === 1) {
      h.at(10000);
      c.handleGameoverResolveClock({ type: 'gameoverResolve', kind: 1, route: 1, mapId: null });
      assert.equal(c.playtimeMs, 0, 'ROP1-B63 starts a fresh next-cycle clock');
      assert.equal(c.retainedNativePlaytimeAnchor, 10000);
    }
  });
}

// S17-01: Network_AfterHappyEnd 0x573d8 -> GameFrame_PlaytimePause(1) 0x573e8
// sets frame[0x30]=1 (0x3d6e4..0x3d6f8 equality guard), and GameOver_SetElementFunc
// 0x3e57c installs MainFrame_Null 0x4d974 for GO2 sky (0x3e5b0..0x3e5d0) and
// credits (0x3e5f0..0x3e614) Hide/Show; MainFrame_ShowNotify 0x4e234 never clears it.
for (const credits of [false, true]) {
  test(`S17-01 / ROP1-B65: normally paused happy-end ${credits ? 'credits' : 'GO2'} stays paused across Hide/Show`, async () => {
    const h = await fixture({ kind: 2, inheritedPaused: false }), c = h.c;
    assert.equal(c.retainedNativePlaytimePaused, true, 'Network_AfterHappyEnd 0x573e8 paused playtime on GO2 load');
    if (credits) {
      c.lastSnap.wait = 'credits'; c.lastSnap.pendingRequest = { type: 'credits' };
      c.paintOwner.busy = () => true;
    }
    h.frame(3000); h.hide(3000); h.frame(7000); h.show(8000); h.frame(9000);
    assert.equal(c.retainedNativePlaytimePaused, true);
    assert.equal(c.retainedNativePlaytimeAnchor, 1000);
    assert.equal(c.playtimeMs, 0);
  });
}

for (const credits of [false, true]) for (const nextRun of ['new-game', 'continue', 'new-cycle']) {
  test(`S17-01: Hide/Show during happy-end ${credits ? 'credits' : 'GO2'} ${nextRun === 'new-game' ? 'clears pause on ROP1-B120 new-game start' : nextRun === 'continue' ? 'clears pause on ROP1-B124 continue start' : `keeps next-run ${nextRun} opening playtime paused`}`, async () => {
    const h = await fixture({ kind: 2, inheritedPaused: false }), c = h.c;
    for (const name of ['processEffects', 'loadFromSlot']) {
      const node = functions.get(name); assert.ok(node, name);
      vm.runInContext(source.slice(node.start, node.end), c);
    }
    Object.assign(c, {
      pageIndex: 0, revealShown: 0, lastDialogueKey: null, portraits: { reset() {} },
      quickSaveState: null, lastQuickRetry: 0, frameErrorOwnsGameplay: () => false,
      tickTimer() {}, ensureCreditsOwner: () => null, nativeFramePrepareAtStart: null,
      terminalBlocksSessionReplacement: () => false, currentProfile: () => ({}),
      nativeUseDataForSession: () => [], mapsJsonRaw: {}, spritesJsonRaw: {},
      imageDimensions: {}, characterData: {}, fingerprint: 's17-01',
      titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
      timerExpired: false, mgTimerStripTask: null, gameStep: () => undefined,
      swapSession(next) { c.session = next; c.request += 1; },
      loadGame: () => ({
        session: { gamePack: { id: 1 }, hasPendingNativeWaitAck: () => false, snapshot: () => c.lastSnap },
        timerRemainingMs: 0, playtimeMs: 7890,
      }),
    });
    c.session.snapshot = () => c.lastSnap;
    c.pendingCheckpointPlaytimeResume = null;
    if (credits) {
      c.lastSnap.wait = 'credits'; c.lastSnap.pendingRequest = { type: 'credits' };
      c.paintOwner.busy = () => true;
    }
    // Hide + Show during GO2 sky or credits must preserve AfterHappyEnd's pause (0x573e8).
    h.frame(3000); h.hide(3000); h.frame(5000); h.show(8000); h.frame(9000);
    assert.equal(c.retainedNativePlaytimePaused, true);

    // Start the next run in the same page session at t=10000 and run 10s of opening events.
    h.at(10000);
    c.lastSnap = { mapId: 105, wait: 'dialogue', pendingRequest: null };
    c.paintOwner.busy = () => true; // prevent GameOver stepping while frameLoop samples playtime
    if (nextRun === 'new-game') {
      c.processEffects([{ type: 'frameBoundary', owner: 'loader', kind: 6, phase: 'initialized', reason: 'new-game' }], c.request);
      assert.equal(c.playtimeMs, 0);
      // Approved ROP1-B120 (S19-01, round 10): loader6 new-game clears inherited pause so opening time counts.
      assert.equal(c.retainedNativePlaytimePaused, false);
      assert.equal(c.pendingCheckpointPlaytimeResume, null);
      h.frame(15000);
      h.frame(20000);
      assert.equal(c.playtimeMs, 10000,
        'Approved ROP1-B120: 10s of new-game opening cutscene events accrue 10000ms');
      return;
    } else if (nextRun === 'continue') {
      c.loadFromSlot('manual:0', { deferLoader: true });
      // S15-V01 (round 28): LoadFrame_Process 0x4d774 loader 6 emits no
      // message on a successful Continue, so this load commits no notice.
      assert.deepEqual(h.errors.splice(0), []);
      assert.equal(c.playtimeMs, 7890);
      // Approved ROP1-B124 (S15-V01, round 14): Continue clears inherited pause so opening time counts.
      assert.equal(c.retainedNativePlaytimePaused, false);
      assert.equal(c.pendingCheckpointPlaytimeResume, null);
      h.frame(15000);
      h.frame(20000);
      assert.equal(c.playtimeMs, 7890 + 10000,
        'Approved ROP1-B124: 10s of continue opening cutscene events accrue 10000ms');
      return;
    } else {
      c.handleGameoverResolveClock({ type: 'gameoverResolve', kind: 1, route: 1, mapId: null });
      assert.equal(c.playtimeMs, 0);
    }
    assert.equal(c.retainedNativePlaytimePaused, true);
    assert.equal(c.pendingCheckpointPlaytimeResume?.session, c.session,
      'GO1 next-cycle preserves AfterHappyEnd pause byte into C0 events');
    assert.equal(c.pendingCheckpointPlaytimeResume?.request, c.request);
    h.frame(15000);
    h.frame(20000);
    assert.equal(c.playtimeMs, 0,
      '10s of opening cutscene events must accrue 0ms while inherited AfterHappyEnd pause holds');
  });
}

// INT-07: GameOver_SetElementFunc 0x3e5c8/cc leaves playtime untouched;
// GameFrame_TimerPause 0x3d10c..128 still banks its independent running span,
// and TimerOn 0x3d144 preserves that bank after the S24/S17 integration.
test('ROP1-B65: terminal hide/show preserves the S24 rearm bank and excludes hidden playtime', async () => {
  const h = await fixture(), c = h.c;
  c.timerRun = { minutes: 5, running: true, endsAt: 241000,
    remainingMs: 240000, bankedElapsedMs: 60000 };
  h.frame(3000); h.hide(3000); h.show(8000); h.frame(9000);
  // Approved ROP1-B65 / ROP1-B77 (S19-10) / ROP1-B80: hide banks 2000ms and show resumes at 8000, so frame 9000 totals 3000.
  assert.equal(c.playtimeMs, 3000);
  assert.equal(c.retainedNativePlaytimeAnchor, 8000);
  assert.equal(c.timerRun.bankedElapsedMs, 60000);
  assert.equal(c.timerRun.running, true);
  assert.equal(c.timerRun.endsAt, 241000);
  const start = functions.get('startTimer');
  vm.runInContext(source.slice(start.start, start.end), c);
  h.at(10000); c.startTimer(5, c.request);
  assert.equal(c.timerRun.bankedElapsedMs, 60000);
  assert.equal(c.timerRun.remainingMs, 240000);
  assert.equal(c.timerRun.endsAt, 250000);
});

test('S17-V02: ordinary Pack1 room Hide/Show still pauses/resumes playtime and countdown', async () => {
  const h = await fixture(), c = h.c;
  c.lastSnap.wait = null; c.lastSnap.pendingRequest = null;
  h.hide(3000);
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.timerRun.running, false);
  h.show(8000);
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.retainedNativePlaytimeAnchor, 8000);
  assert.equal(c.lastPlaytimeTick, 8000);
  assert.equal(c.timerRun.running, true);
  assert.equal(c.timerRun.endsAt, 606000);
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`S17-V02: Pack${pack} terminal lifecycle keeps its existing clock policy`, async () => {
    const h = await fixture({ pack }), c = h.c;
    h.frame(3000); h.hide(3000); h.show(8000); h.frame(9000);
    assert.equal(c.retainedNativePlaytimePaused, false);
    assert.equal(c.retainedNativePlaytimeAnchor, 1000);
    assert.equal(c.playtimeMs, 0);
  });
}

// GameOver_SetElementFunc0x3e5c8/0x3e5cc and credits0x3e608/0x3e60c
// install MainFrame_Null0x4d974 (GOT0x767f8) for Hide/Show. The APK never
// invokes GameFrame_PlaytimePause0x3d6d8 here; ROP1-B65 uses the room clock.
for (const exportedOnly of [false, true]) {
  test(`ROP1-B65 hidden terminal RAFs cannot bank suspension time (exportedOnly=${exportedOnly})`, async () => {
    const h = await fixture(), c = h.c;
    h.frame(2000);
    h.at(2500);
    if (exportedOnly) c.onAppHidden(); else h.hide(2500);
    assert.equal(c.retainedNativePlaytimePaused, true, 'terminal Hide must freeze playtime');
    assert.equal(c.playtimeMs, 1500, 'bank only the visible interval before Hide');
    h.frame(5000); h.frame(7000);
    assert.equal(c.playtimeMs, 1500, 'hidden RAF samples cannot add time');
    h.at(8000);
    if (exportedOnly) c.onAppVisible(); else h.show(8000);
    assert.equal(c.retainedNativePlaytimeAnchor, 8000);
    h.frame(9000);
    assert.equal(c.playtimeMs, 2500, 'only the visible one-second interval resumes');
    assert.equal(c.timerRun.endsAt, 601000, 'terminal gas clock policy is unchanged');
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s17-timeout-unlock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s17-timeout-unlock", async () => {
const json = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
const mapsJson = json('maps'), spritesJson = json('sprites'), manifest = json('manifest');
const imageDimensions = {};
for (const record of manifest.records) if (record.name?.startsWith('mt/_IMG_M_')) {
  const image = manifest.images.find(image => image.id === record.imageIds[0]);
  imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
function settle(session) {
  for (let steps = 0; steps < 30000; steps += 1) {
    const snap = session.snapshot();
    assert.equal(snap.error, null);
    if (['gameover', 'minigame'].includes(snap.wait) || (snap.wait === null && snap.queue.length === 0)) return;
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (['animation', 'title'].includes(snap.wait)) { session.didRender(); session.tick(); }
    else if (snap.wait === 'select') assert.fail('unexpected gas-room choice');
    else session.tick();
  }
  assert.fail('gas-room script did not settle');
}
function gasRoom() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(17); settle(session);
  for (const event of [5, 5, 2, 2]) { session.inspect(event); settle(session); }
  assert.deepEqual(session.game.timer, { minutes: 10, running: true });
  assert.equal(getSwitchEvent(session.game, 73), 1);
  assert.ok(session.game.itemSlots.includes(29));
  session.drainEffects();
  return session;
}

// GameFrame_drawTimer 0x3d620..64c dispatches room(-1,11), but flag1 branches
// at0x3d638 to GameOver_OnMsgOpen(0),0x3d6a8..b4, bypassing ending unlock/save.
// APK mf/_FILE_M_17 F25: ending0 bytes36,00 at payload offset1134 (zero based),
// then gameover0 bytes12,00 at1138. EventMgr_setParam1 0x38830 -> setSwitchEndOn0x3c020.
for (const inMini of [false, true]) {
  test(`ROP1-B64: honest map17 ${inMini ? 'mini0' : 'room'} timeout performs Time Over unlock`, () => {
    const session = gasRoom();
    if (inMini) {
      useItemOn(session, session.game.itemSlots.indexOf(29), 2);
      settle(session);
      assert.equal(session.wait, 'minigame');
      assert.deepEqual(session.pendingRequest, { type: 'minigame', id: 0 });
      assert.deepEqual(session.game.timer, { minutes: 10, running: true });
      session.drainEffects();
      session.resolveMinigame({ id: 0, outcome: 'timeout' });
    } else {
      session.fireTimerExpiry();
    }
    settle(session);
    assert.equal(session.wait, 'gameover');
    assert.deepEqual(session.pendingRequest, { type: 'gameover', id: 0 });
    assert.equal(getSwitchEvent(session.game, 110), 1);
    assert.deepEqual(session.game.timer, { minutes: 0, running: false });
    assert.deepEqual(session.profile.endings, [1, 0, 0]);
    assert.equal(session.drainEffects().filter(effect => effect.type === 'profileSave').length, 1);
  });
}

// GameFrame_drawTimer0x3d638 skips event11 in mini mode and branches to
// GameOver_OnMsgOpen0x3ded0. Original VFS mf/_FILE_M_17 event11 selects F25,
// whose bytes36,00 at payload1134 unlock ending0 before bytes12,00 at1138.
test('ROP1-B64 real gas-room mini timeout unlocks and saves ending0 exactly once before retry', () => {
  const session = gasRoom();
  useItemOn(session, session.game.itemSlots.indexOf(29), 2);
  settle(session);
  assert.equal(session.wait, 'minigame');
  assert.deepEqual(session.profile.endings, [0, 0, 0]);
  session.drainEffects();
  session.resolveMinigame({ id: 0, outcome: 'timeout' });
  settle(session);
  assert.deepEqual(session.profile.endings, [1, 0, 0], 'mini expiry must execute the room ending-unlock script');
  const effects = session.drainEffects();
  assert.equal(effects.filter(effect => effect.type === 'profileSave').length, 1);
  assert.equal(effects.filter(effect => effect.type === 'timerExpiry').length, 1);
  assert.equal(effects.filter(effect => effect.type === 'minigameResult').length, 1);
  assert.equal(getSwitchEvent(session.game, 104), 0, 'timeout never awards mini0 success');
  assert.equal(session.pendingRequest.id, 0);
  session.resolveGameOver();
  session.tick();
  assert.equal(session.mapId, 16);
  assert.deepEqual(session.profile.endings, [1, 0, 0], 'retry retains the earned profile unlock');
  assert.equal(session.drainEffects().filter(effect => effect.type === 'profileSave').length, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
