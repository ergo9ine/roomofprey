/** S15-V01: the Approved ROP1-B10 failed option write is reported in the frame.
 *
 * Native OptionMenu_SaveFile (0x5b0bc, called at 0x5b140) ignores the
 * UM_FileWrite result, keeps the edited options in RAM and closes normally
 * without a message. Approved ROP1-B10 keeps the RAM values and reports once
 * after the menu closes, but secondaryOptionsCommit reported only through
 * notify() into the 1-px clipped #status line, so the player saw nothing.
 * This drives the real secondaryOptionsCommit and showFrameError bodies: a
 * failed write is visible once in the frame with a dismiss control, the
 * edited options stay active, and a successful write shows nothing.
 *
 * Reachability: open Options from the title main menu or the in-game
 * notebook and close it while localStorage.setItem throws.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import { createProfile, storeProfile, PROFILE_KEY } from '../src/storage/profile.js';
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

function fixture({ phase = 'nogame', fail = true } = {}) {
  const data = new Map();
  let writes = 0;
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
  const saved = storeProfile(storage, createProfile({ options: [5, 0, 0, 3, 0] }));
  const original = storage.getItem(PROFILE_KEY);
  const live = createProfile({ options: [...saved.options] });
  const events = [];
  const dom = frameErrorDocument();
  const paints = [];
  const c = hostContext(['sanitizeOptionValues', 'applyOptionsLive', 'setGameFps', 'unionEndingBytes',
    'commitOptionsTransaction', 'secondaryOptionsCommit',
    'showFrameError', 'hideFrameError', 'isFrameErrorVisible',
    'syncFrameErrorOwnership', 'frameErrorResaveDecision', 'frameErrorOwnsGameplay'], {
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 }, profile: saved, localStorage: storage, storeProfile,
    session: { getProfile: () => live },
    currentProfileSafe: () => c.profile, liveVmEndingBytes: () => live.endings,
    OPTION_FPS: [6, 10, 14, 18, 22], OPTION_FPS_PERIODS: [166, 100, 71, 55, 45], GAME_TICK_MS: 55, gameTickMs: 55, lastTick: 12345,
    audioOwner: { setVolume: (value) => { c.volume = value; } },
    setBgmEnabled: (on) => { c.bgmEnabled = on; }, sfxEnabled: true, textRevealMode: 'basic',
    screen: phase === 'nogame' ? 'title' : 'game', muted: false,
    secondary: { kind: 'options', phase, returnTo: { type: phase === 'nogame' ? 'title-main' : 'overview' },
      leaf: { values: [0, 1, 1, 4, 1], before: [5, 0, 0, 3, 0], endings: [0, 0, 32] } },
    closeSecondary: () => { events.push('close'); c.secondary = null; },
    openSecondary: () => events.push('reopen-quit'),
    nativeMenu: { isOpen: () => phase === 'ingame' }, request: 7,
    syncChrome: () => events.push('chrome'), requestMenuPaint: () => paints.push('menu'),
    requestTitlePaint: () => paints.push('title'), unlockAudio: () => events.push('title-bgm'),
    notify: (message) => events.push(message),
    lastPanelSig: null, bgmEnabled: true,
    frameErrorRetryMode: 'reload', frameErrorOwner: null,
    paintOwner: { busy: () => false },
    renderGame: () => paints.push('game'),
  });
  storage.setItem = (key, value) => { writes++; if (fail) throw Error('quota'); data.set(key, value); };
  return { c, live, events, original, storage, dom, paints, get writes() { return writes; } };
}

test('S15-V01: a failed option write is visible once in the frame after the title menu closes', () => {
  const h = fixture({ phase: 'nogame', fail: true });
  h.c.secondaryOptionsCommit('ok');
  assert.equal(h.c.secondary, null, 'the menu closes as the APK does');
  assert.deepEqual(Array.from(h.c.profile.options), [0, 1, 1, 4, 1], 'RAM keeps the edited options');
  assert.deepEqual(Array.from(h.live.options), [0, 1, 1, 4, 1], 'the live profile keeps the edited options');
  assert.equal(h.storage.getItem(PROFILE_KEY), h.original, 'old persistent bytes survive the failed write');
  assert.equal(h.c.isFrameErrorVisible(), true, 'the B10 failure is visible in the frame');
  assert.equal(h.c.frameErrorRetryMode, 'dismiss', 'no retry and no reload are offered');
  assert.equal(h.dom.retry.hidden, true, 'the retry control stays hidden');
  assert.equal(h.dom.cont.hidden, false, 'the dismiss control is offered');
  assert.match(h.dom.text.textContent, /설정을 저장하지 못했습니다/);
  assert.match(h.dom.text.textContent, /아래 단추로 계속하세요/);
  assert.ok(h.events.indexOf('close') < h.events.indexOf('설정을 저장하지 못했습니다'), 'the report comes after the close');
  assert.equal(h.paints.includes('title'), true, 'the player returns to the title main menu');
  // Dismissing leaves the player where they were, with the edited options active.
  assert.equal(typeof h.dom.cont.listeners.click, 'function');
  h.dom.cont.listeners.click();
  assert.equal(h.c.isFrameErrorVisible(), false, 'dismiss hides the report');
  assert.deepEqual(Array.from(h.c.profile.options), [0, 1, 1, 4, 1], 'dismiss keeps the edited options active');
  assert.equal(h.c.screen, 'title', 'dismiss stays on the title');
  assert.equal(h.writes, 1, 'nothing is retried automatically');
});

test('S15-V01: a failed option write is visible once in the frame after the in-game notebook closes', () => {
  const h = fixture({ phase: 'ingame', fail: true });
  h.c.secondaryOptionsCommit('ok');
  assert.equal(h.c.secondary, null);
  assert.deepEqual(Array.from(h.c.profile.options), [0, 1, 1, 4, 1]);
  assert.equal(h.c.isFrameErrorVisible(), true);
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.equal(h.dom.retry.hidden, true);
  assert.match(h.dom.text.textContent, /설정을 저장하지 못했습니다/);
  assert.equal(typeof h.dom.cont.listeners.click, 'function');
  h.dom.cont.listeners.click();
  assert.equal(h.c.isFrameErrorVisible(), false);
  assert.deepEqual(Array.from(h.live.options), [0, 1, 1, 4, 1]);
  assert.equal(h.c.screen, 'game', 'dismiss stays in the game view');
});

test('S15-V01 control: a successful option write shows no in-frame report', () => {
  const h = fixture({ phase: 'nogame', fail: false });
  h.c.secondaryOptionsCommit('ok');
  assert.equal(h.c.secondary, null);
  assert.equal(h.c.isFrameErrorVisible(), false, 'a successful write shows nothing');
  assert.equal(h.events.filter((e) => e === '설정을 저장하지 못했습니다').length, 0);
});
