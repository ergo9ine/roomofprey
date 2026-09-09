/** S15-01: the Approved ROP1-B73 expired-gas Quit-tab refusal is reported in the frame.
 *
 * Native QuitMenu_Select row 1 (0x5b980..0x5b9e4) shows popup text 29 (저장중)
 * and QuitMenu_ProcessSave (0x5b8ec..0x5b928) shows text 30 (저장완료)
 * unconditionally, so the APK always writes and shows two popups. Approved
 * ROP1-B73 keeps the refusal (no write) but the port reported it only through
 * notify() into the 1-px clipped #status line, so confirming 저장하기 did
 * nothing on screen. This drives the real quitMenuSave and showFrameError
 * bodies: the B73 reason is visible in the frame with no retry/re-save
 * control, no record is written, closing returns to the Quit state, and a
 * live-timer save is unchanged.
 *
 * Reachability: gas section maps 17/19/20/21; open the notebook in the frame
 * the timer passes its limit, go to Quit and confirm 저장하기.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent } from '../src/game/state.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { canSaveAt, saveGame, QUICK_SLOT } from '../src/storage/saves.js';
import { frameErrorText } from '../src/ui/frame-shell.js';
import { hostContext } from './helpers/s07-host.js';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const mapsJson = readJson('../public/assets/maps.json');
const spritesJson = readJson('../public/assets/sprites.json');
const manifest = readJson('../public/assets/manifest.json');
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((img) => img.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
function idle(session) {
  for (let i = 0; i < 2000; i++) {
    session.drainEffects();
    assert.equal(session.error, null);
    if (session.wait === null) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else { session.tick(); session.didRender(); }
  }
  assert.fail('shipped map17 entry did not reach idle');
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
function fixture() {
  let wall = 1000;
  const notices = [];
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 71, 1); setSwitchEvent(session.game, 72, 1);
  session.loadMap(17);
  idle(session);
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  const menu = createNativeMenu();
  const dom = frameErrorDocument();
  const renders = [];
  const c = hostContext([
    'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'timerRemainingMs', 'commitNativeMenuOpen', 'quitMenuSave', 'processNativeQuitSaveRender',
    'showFrameError', 'hideFrameError', 'isFrameErrorVisible', 'frameErrorOwnsGameplay',
    'syncFrameErrorOwnership', 'frameErrorResaveDecision',
  ], {
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1, Date: { now: () => wall },
    gameTouchClock: () => wall, gate: { isCurrent: (t) => t === c.request },
    nativeMenu: menu, minimapController: { isOpen: () => false },
    timerRun: { running: false, minutes: 0, remainingMs: 0 }, timerExpired: false,
    secondary: null, paused: false, mg: null, halt: null, choiceOwner: null,
    pendingNativeQuitSave: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingRoomTimerResume: null, armedCombineSlot: null, transferDraft: null,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    retainedNativePlaytimePaused: false, lastPlaytimeTick: 1000, playtimeMs: 0,
    lastMenuTick: 0, menuRepaintWanted: null, lastPanelSig: null, quitSaveGen: 0,
    menuPaintIdentity: { epoch: 0, rev: 0, seq: 0 }, localStorage: storage,
    fingerprint: 's15-01', QUICK_SLOT, canSaveAt, saveGame,
    menuUiText: (_id, fallback) => fallback, mapTitleText: () => null,
    resetOverviewPresentation() {}, syncChrome() {}, requestMenuPaint() {},
    requestTitlePaint() {},
    notify: (text) => notices.push(String(text)),
    terminalBlocksSessionReplacement: () => false, quickSaveOwnsInput: () => false,
    frameErrorRetryMode: 'reload', frameErrorOwner: null,
    paintOwner: { busy: () => false },
    renderGame: (...args) => renders.push(args),
  });
  return { c, dom, data, notices, menu, renders, setWall: (v) => { wall = v; } };
}

test('S15-01: expired gas timer refuses the Quit-tab save in the frame with no retry or re-save', async () => {
  const h = fixture();
  h.c.startTimer(10, 1);
  h.setWall(601001);
  h.c.commitNativeMenuOpen(4, false, false);
  h.c.secondary = { kind: 'quit', owner: {} };
  assert.ok(h.c.timerRemainingMs(true) <= 0, 'gas timer is expired');
  await h.c.quitMenuSave();
  assert.equal(h.data.size, 0, 'no record is written');
  assert.equal(h.c.pendingNativeQuitSave, null, 'no save is staged');
  assert.equal(h.menu.snapshot().notice, null, 'no 저장중 popup is armed');
  assert.equal(h.c.isFrameErrorVisible(), true, 'the B73 reason is visible in the frame');
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.equal(h.dom.retry.hidden, true, 'no retry control is offered');
  assert.equal(h.dom.cont.hidden, false, 'the way back is offered');
  assert.match(h.dom.text.textContent, /제한 시간이 만료되었습니다\./);
  assert.match(h.dom.text.textContent, /아래 단추로 계속하세요/);
  assert.equal(h.dom.secondaryLayer.inert, true, 'the QuitMenu layer is inert beneath the report');
  assert.equal(h.c.frameErrorOwnsGameplay(), true, 'the report owns gameplay input and clocks');
  assert.ok(h.notices.some((n) => n.includes('만료')), 'the status line stays for assistive technology');
  assert.equal(h.c.secondary.kind, 'quit', 'the Quit state is kept beneath the report');
  // Closing the report returns to the game; the expired state is unchanged.
  assert.equal(typeof h.dom.cont.listeners.click, 'function');
  h.dom.cont.listeners.click();
  assert.equal(h.c.isFrameErrorVisible(), false, 'closing the report hides it');
  assert.equal(h.dom.secondaryLayer.inert, false, 'QuitMenu hit-testing is restored');
  assert.equal(h.c.secondary.kind, 'quit', 'notebook/Quit state is as it was');
  assert.ok(h.c.timerRemainingMs(true) <= 0, 'the timer is still expired');
  assert.equal(h.data.size, 0, 'still no record is written');
  await h.c.quitMenuSave();
  assert.equal(h.c.isFrameErrorVisible(), true, 'a second refusal reports in the frame again');
  assert.equal(h.data.size, 0);
});

test('S15-01 control: a live-timer Quit-tab save is unchanged (저장 중 / 저장 완료, no error surface)', async () => {
  const h = fixture();
  h.c.startTimer(10, 1);
  h.setWall(300000);
  h.c.commitNativeMenuOpen(4, false, false);
  h.c.secondary = { kind: 'quit', owner: {} };
  assert.ok(h.c.timerRemainingMs(true) > 0, 'gas timer has time left');
  await h.c.quitMenuSave();
  assert.ok(h.c.pendingNativeQuitSave, 'a live save is staged');
  assert.equal(h.menu.snapshot().noticeKind, 'save-saving');
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.deepEqual(h.menu.snapshot().notice, '저장 중');
  assert.equal(h.c.isFrameErrorVisible(), false, 'the live save shows no error surface');
});
