/** S15-04: a failed notebook Quit-tab save is reported in the visible frame.
 *
 * Native QuitMenu_ProcessSave 0x5b8d4 calls GameData_SaveGame 0x3be64 at
 * 0x5b90c, ignores the UM_FileWrite result at 0x3bfb4 and unconditionally
 * installs setPopupMsg(0, 0x1e 저장완료, 0x50) at 0x5b910..0x5b91c. Approved
 * ROP1-B08 replaces that with "report failure and show completion only after a
 * successful write". The port's Quit-tab caller (quitMenuSave) reported the
 * failure only through notify() -> the 1-px clipped #status line, while the
 * quick-save caller shows the in-frame error with retry. This test drives the
 * real quitMenuSave/processNativeQuitSaveRender bodies and the real
 * showFrameError body, and clicks the real retry control.
 *
 * Reachability: only when localStorage.setItem throws (quota, blocked storage,
 * privacy mode). A successful Quit-tab save is unchanged and is the control.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { frameErrorText } from '../src/ui/frame-shell.js';
import { hostContext, settle } from './helpers/s07-host.js';

function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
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
  panel.parentElement = null;
  panel.querySelector = (selector) => {
    if (selector === '[data-frame-error-text]') return text;
    if (selector === '[data-frame-error-retry]') return retry;
    if (selector === '[data-frame-error-continue]') return cont;
    return null;
  };
  const layer = { inert: false };
  const secondaryLayer = { inert: false };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    getElementById(id) {
      if (id === 'frame-error') return panel;
      if (id === 'native-menu-layer') return layer;
      if (id === 'secondary-menu-layer') return secondaryLayer;
      return null;
    },
  };
  return { document, frameWrap, panel, text, retry, cont, layer, secondaryLayer };
}

function fixture({ failWrite }) {
  const menu = createNativeMenu();
  menu.open(4);
  const dom = frameErrorDocument();
  const writes = [], notices = [], errors = [];
  const owner = { id: 'quit-owner' };
  const session = { gamePack: { id: 1 }, snapshot: () => ({ mapId: 0 }) };
  const state = {
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 },
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    request: 1,
    session,
    secondary: { kind: 'quit', owner, leaf: null },
    nativeMenu: menu,
    gate: { isCurrent: token => token === 1 },
    QUICK_SLOT: 'quick:0',
    localStorage: { setItem() {} },
    fingerprint: 's15-04',
    playtimeMs: 1000,
    timerRun: { minutes: 0, running: false, remainingMs: 0 },
    timerRemainingMs: () => 0,
    pauseTimer() {},
    canSaveAt: () => ({ ok: true }),
    mapTitleText: () => '5층 시작의 관',
    menuUiText: (_id, fallback) => fallback,
    saveGame(_storage, slot, _session, options) {
      if (failWrite()) throw new Error('Quota exceeded (S15-04 fixture)');
      writes.push({ slot, playtimeMs: options.playtimeMs });
    },
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    frameErrorRetryMode: 'reload',
    frameErrorOwner: null,
    quitSaveGen: 0,
    pendingNativeQuitSave: null,
    lastPanelSig: null,
    syncChrome() {},
    requestMenuPaint() {},
    notify: message => notices.push(String(message)),
    reportError: error => errors.push(error),
    requestQuickSave() { throw new Error('quit retry must not start a quick save'); },
    renderGame() {},
    paintOwner: { busy: () => false },
  };
  const c = hostContext([
    'quitMenuSave', 'processNativeQuitSaveRender', 'showFrameError', 'hideFrameError',
    'isFrameErrorVisible', 'syncFrameErrorOwnership', 'frameErrorResaveDecision',
    'frameErrorOwnsGameplay',
  ], state);
  return { c, dom, menu, writes, notices, errors, state };
}

function paintSavingFrame(c) {
  const owner = c.pendingNativeQuitSave;
  assert.ok(owner, 'a quitting save owner is staged');
  c.menuPaintIdentity = { epoch: owner.epoch, rev: owner.rev, seq: owner.startSeq + 1 };
  assert.equal(c.processNativeQuitSaveRender(1), true, 'saving Render advances 3 -> 2');
  assert.equal(c.processNativeQuitSaveRender(1), true, 'next Render commits the write');
}

test('S15-04: a failed Quit-tab save shows the in-frame error with a working retry (only reachable with failing storage)', async () => {
  let failing = true;
  const h = fixture({ failWrite: () => failing });

  await h.c.quitMenuSave();
  paintSavingFrame(h.c);
  assert.equal(h.writes.length, 0, 'the failed write stored nothing');
  assert.equal(h.menu.snapshot().notice, null, 'the 저장중 notice was retired');
  assert.equal(h.c.isFrameErrorVisible(), true, 'the failure is visible in the frame');
  assert.equal(h.c.frameErrorRetryMode, 'resave-quit');
  assert.equal(h.c.frameErrorOwnsGameplay(), true, 'the modal recovery owns gameplay input');
  assert.equal(h.dom.layer.inert, true, 'the notebook overview layer is inert beneath the error');
  assert.equal(h.dom.secondaryLayer.inert, true, 'the live QuitMenu layer is inert beneath the error');
  assert.equal(h.dom.retry.textContent, '다시 저장하기', 'the visible control offers the retry');
  assert.equal(h.dom.cont.hidden, false, '계속하기 stays available');
  // S24-04: the panel shows the fixed Korean sentence (no raw exception);
  // the exception itself goes to the console only.
  assert.match(h.dom.text.textContent, /저장을 실패했습니다\./);
  assert.doesNotMatch(h.dom.text.textContent, /Quota exceeded/);
  assert.match(h.dom.text.textContent, /다시 저장하거나 계속하세요/);
  assert.ok(h.notices.some(text => text.includes('저장을 실패했습니다.')), 'the status line stays for assistive technology');

  // Retry with working storage: the real click handler starts a new legitimate
  // quit save through quitMenuSave; the next saving Render writes once and the
  // completion notice appears.
  failing = false;
  assert.equal(typeof h.dom.retry.listeners.click, 'function');
  h.dom.retry.listeners.click();
  await settle();
  assert.equal(h.c.isFrameErrorVisible(), false, 'the retry surface retires when the new save starts');
  assert.equal(h.dom.secondaryLayer.inert, false, 'the QuitMenu layer takes hits again when the error closes');
  assert.ok(h.c.pendingNativeQuitSave, 'the retry staged a fresh QuikSave owner');
  paintSavingFrame(h.c);
  assert.equal(h.writes.length, 1, 'the retry wrote the record exactly once');
  assert.equal(h.writes[0].slot, 'quick:0');
  assert.equal(h.menu.snapshot().noticeKind, 'save-done');
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.equal(h.menu.snapshot().notice, '저장 완료');
  assert.deepEqual(h.errors, []);
});

test('S15-04 control: a successful Quit-tab save is unchanged (저장 완료, one record, no error surface)', async () => {
  const h = fixture({ failWrite: () => false });
  await h.c.quitMenuSave();
  paintSavingFrame(h.c);
  assert.equal(h.writes.length, 1);
  assert.equal(h.menu.snapshot().noticeKind, 'save-done');
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.equal(h.menu.snapshot().notice, '저장 완료');
  assert.equal(h.c.isFrameErrorVisible(), false);
  assert.equal(h.c.frameErrorRetryMode, 'reload');
});
