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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { frameErrorText } from '../src/ui/frame-shell.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const cssSource = fs.readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');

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
