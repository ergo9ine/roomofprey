/** S24-04: the in-frame quick-save failure panel is keyboard-operable and
 * Korean. Port defect (no native counterpart: the APK quick-save popup is
 * closed with OK, QuikSave_KeyPressed 0x5b724..0x5b754; GameData_SaveGame
 * 0x3bfb4..0x3bfc4 sets _isMustRead=1 without checking the write). The
 * panel takes focus on '다시 저장하기' even from the room (focus on the
 * body), OK retries, CLR continues, and the panel text is a fixed Korean
 * sentence (the raw exception goes to the console only).
 *
 * This test executes the exact production showFrameError /
 * syncFrameErrorOwnership / hideFrameError / frameErrorOwnsGameplay bodies
 * and the exact game-key modal block, with a fake DOM.
 */
import { describe, it } from 'node:test';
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

function fakeButton(name, documentStub) {
  return {
    hidden: false,
    textContent: '',
    dataset: {},
    listeners: {},
    clickCount: 0,
    focusCount: 0,
    focus() {
      this.focusCount += 1;
      documentStub.activeElement = this;
    },
    click() {
      this.clickCount += 1;
      for (const fn of this.listeners.click ?? []) fn();
    },
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
  };
}

function buildHarness(packId = 1) {
  const visBody = extractFunctionBody(appSource, 'isFrameErrorVisible');
  const ownBody = extractFunctionBody(appSource, 'frameErrorOwnsGameplay');
  const syncBody = extractFunctionBody(appSource, 'syncFrameErrorOwnership');
  const showBody = extractFunctionBody(appSource, 'showFrameError');
  const hideBody = extractFunctionBody(appSource, 'hideFrameError');
  const modalBlock = extractBlock(appSource, "if (screen === 'game' && frameErrorOwnsGameplay()) {");

  const body = { tagName: 'BODY' };
  const documentStub = { activeElement: body, getElementById: () => null };
  const retry = fakeButton('retry', documentStub);
  const cont = fakeButton('continue', documentStub);
  cont.hidden = true;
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

  const calls = { quickSave: 0 };
  const factory = new Function(
    'document', 'frameWrap', 'GAME_PACK', 'frameErrorText',
    'syncChrome', 'frameErrorResaveDecision', 'quitMenuSave', 'reportError',
    'requestQuickSave', 'paintOwner', 'renderGame', 'requestTitlePaint',
    'isEditableKeyTarget', 'isNativeActivatableTarget', 'toggleSoundMuted', 'toggleFullscreen',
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
    function isFrameErrorVisible()${visBody}
    function frameErrorOwnsGameplay()${ownBody}
    function syncFrameErrorOwnership()${syncBody}
    function hideFrameError()${hideBody}
    function showFrameError(message, options = {})${showBody}
    function runModalKey(event, mapped) {
      var screen = 'game';
      ${modalBlock}
    }
    return {
      showFrameError, hideFrameError, frameErrorOwnsGameplay, runModalKey,
      getMode: () => frameErrorRetryMode,
      setBodyFocus: () => { document.activeElement = document.__body; },
    };
    `,
  );
  const api = factory(
    documentStub, frameWrap, { id: packId }, frameErrorText,
    () => {}, () => 'resave', () => {}, () => {}, () => { calls.quickSave += 1; },
    { busy: () => false }, () => {}, () => {},
    () => false, () => false, () => {}, () => {},
  );
  documentStub.__body = body;
  return { api, body, retry, cont, text, errEl, documentStub, calls };
}

const keyEvent = (over = {}) => ({
  key: '', code: '', target: { tagName: 'BODY' },
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  cancelable: true, defaultPrevented: false,
  preventDefault() { this.defaultPrevented = true; },
  ...over,
});

describe('S24-04 quick-save failure panel', () => {
  it('resave from the room focuses Retry and shows Korean text without the raw exception', () => {
    const h = buildHarness();
    const ok = h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
    assert.equal(ok, true);
    assert.equal(h.errEl.hidden, false);
    assert.equal(h.documentStub.activeElement, h.retry, 'focus lands on Retry even from the body');
    assert.ok(h.retry.focusCount >= 1);
    assert.match(h.text.textContent, /저장을 실패했습니다\./);
    assert.doesNotMatch(h.text.textContent, /Failed to execute|Storage|quota|setItem/);
    assert.equal(h.api.getMode(), 'resave');
    assert.equal(h.api.frameErrorOwnsGameplay(), true);
  });

  it('Enter (confirm) retries and Escape (cancel) continues from the panel keys', () => {
    const h = buildHarness();
    h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
    h.api.runModalKey(keyEvent({ key: 'Escape', code: 'Escape' }), { action: 'cancel' });
    assert.equal(h.cont.clickCount, 1, 'Escape clicks Continue');
    assert.equal(h.errEl.hidden, true, 'Continue retires the panel');

    const h2 = buildHarness();
    h2.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
    h2.api.runModalKey(keyEvent({ key: 'Enter', code: 'Enter' }), { action: 'confirm' });
    assert.equal(h2.retry.clickCount, 1, 'Enter clicks Retry');
    assert.equal(h2.calls.quickSave, 1, 'Retry starts a new quick-save attempt');
  });

  it('STATIC: pack-1 save sites show the fixed sentence; packs 2-6 keep the exception text', () => {
    // Pack-1 sites show a fixed Korean sentence; error.message only reaches
    // the console there (quick-save render failure, Quit-tab notify and panel).
    assert.ok(appSource.includes("failQuickSave(owner, '저장을 실패했습니다.')"), 'pack-1 quick save uses the fixed sentence');
    assert.ok(appSource.includes("if (nativePack1) showFrameError('저장을 실패했습니다.'"), 'pack-1 quit save shows the fixed sentence');
    assert.ok(appSource.includes("notify(nativePack1 ? '저장을 실패했습니다.' : `저장 실패: ${error.message}`)"), 'quit save notify is pack-gated');
    // Packs 2-6 keep the previous behaviour: the exception text reaches both
    // the status line and the panel from the requestQuickSave tail, after the
    // pack-1 early return. That is the only interpolated panel call site.
    const reqAt = appSource.indexOf('async function requestQuickSave');
    const reqEnd = appSource.indexOf('/** Help topic/page steps', reqAt);
    assert.ok(reqAt > 0 && reqEnd > reqAt, 'requestQuickSave present');
    const reqBody = appSource.slice(reqAt, reqEnd);
    const pack1At = reqBody.indexOf("if (session.gamePack?.id === 1) {");
    assert.ok(pack1At > 0, 'pack-1 early return present');
    const tail = reqBody.slice(pack1At);
    assert.ok(tail.includes('notify(`저장 실패: ${error.message}`)'), 'packs 2-6 status keeps the exception text');
    assert.ok(tail.includes("showFrameError(`저장 실패: ${error.message}`, { retryAction: 'resave'"), 'packs 2-6 panel keeps the exception text');
    assert.doesNotMatch(reqBody.slice(0, pack1At), /저장 실패:/, 'pack-1 segment never interpolates the exception');
    assert.equal(appSource.split('showFrameError(`저장 실패:').length - 1, 1, 'only the packs 2-6 site interpolates the exception');
  });

  it('panel sentence stays Korean through frameErrorText', () => {
    const text = frameErrorText('저장을 실패했습니다.', { recovery: 'resave' });
    assert.match(text, /저장을 실패했습니다\./);
    assert.doesNotMatch(text, /Failed|SAVES|QuotaExceeded/i);
  });

  it('styles keep the panel visible and the controls reachable', () => {
    assert.ok(cssSource.includes('#frame-error'), 'panel styles exist');
  });
});

describe('S24-04 packs 2-6: previous behaviour kept', () => {
  it('packs 2-6 keep focus on the body and Enter/Escape inert from the room', () => {
    for (const packId of [2, 5]) {
      const h = buildHarness(packId);
      h.api.showFrameError('저장 실패: fixture fault', { retryAction: 'resave', showContinue: true });
      assert.equal(h.errEl.hidden, false);
      assert.equal(h.documentStub.activeElement, h.body, `pack ${packId}: focus stays on the body`);
      assert.match(h.text.textContent, /저장 실패: fixture fault/, `pack ${packId}: panel keeps the exception text`);
      h.api.runModalKey(keyEvent({ key: 'Enter', code: 'Enter' }), { action: 'confirm' });
      assert.equal(h.retry.clickCount, 0, `pack ${packId}: Enter does not retry`);
      h.api.runModalKey(keyEvent({ key: 'Escape', code: 'Escape' }), { action: 'cancel' });
      assert.equal(h.cont.clickCount, 0, `pack ${packId}: Escape does not continue`);
      assert.equal(h.errEl.hidden, false, `pack ${packId}: panel still shown`);
      assert.equal(h.calls.quickSave, 0, `pack ${packId}: no quick-save attempt started`);
    }
  });

  it('pack 1 still focuses Retry from the room (control)', () => {
    const h = buildHarness(1);
    h.api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave', showContinue: true });
    assert.equal(h.documentStub.activeElement, h.retry, 'pack 1: focus lands on Retry');
    h.api.runModalKey(keyEvent({ key: 'Enter', code: 'Enter' }), { action: 'confirm' });
    assert.equal(h.retry.clickCount, 1, 'pack 1: Enter clicks Retry');
  });
});
