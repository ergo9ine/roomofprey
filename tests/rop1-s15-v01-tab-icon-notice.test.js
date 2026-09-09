/** S15-V01: tab-icon exit must report a pending Options save failure.
 *
 * Native OptionMenu_SaveFile (0x5b0bc) ignores the UM_FileWrite result at
 * 0x5b140 and keeps RAM values; OptionMenu_checkTouchPoint (0x5a814) at
 * 0x5a8b8..0x5a8cc for _bInGame!=0 calls GMenuFrame_checkPointGameMenuIcon
 * 0x3b2c8 without a second SaveFile. Approved ROP1-B10 keeps the RAM values
 * and reports the failure once when Options closes (dismiss-only in-frame
 * notice '설정을 저장하지 못했습니다.'). The port reported that only via
 * secondaryOptionsCommit (OK/CLR/cancel touch); secondaryTabIconTo
 * (tab icons, KeyI/KeyC, render point) previously cleared secondary without
 * checking optionsSaveFailed, dropping the notice.
 *
 * This test drives the real secondaryTabIconTo body: a pending failure
 * surfaces once after the tab switch, a success shows nothing, and
 * packs 2-6 stay silent. It fails at the base (0 notices on tab exit).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import { secondaryTabIconDecision } from '../src/render/native-menu-overview.js';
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

function fixture({ packId = 1, optionsSaveFailed = true } = {}) {
  const events = [];
  const frameErrors = [];
  const dom = frameErrorDocument();
  const nativeMenu = {
    snapshot: () => ({ tab: 4 }),
    syncExternal() { events.push('syncExternal'); },
    touchTab: (t) => { events.push(`touchTab:${t}`); return { effect: t }; },
  };
  const c = hostContext(['secondaryTabIconTo',
    'showFrameError', 'hideFrameError', 'isFrameErrorVisible',
    'syncFrameErrorOwnership', 'frameErrorOwnsGameplay', 'frameErrorResaveDecision'], {
    GAME_PACK: { id: packId },
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    secondary: optionsSaveFailed === null ? null : {
      kind: 'options', phase: 'ingame',
      owner: { isLive: () => true },
      detail: null,
      optionsSaveFailed: optionsSaveFailed === true,
    },
    nativeMenu,
    secondaryTabIconDecision,
    closeSecondary: () => { events.push('close'); c.secondary = null; },
    resetOverviewPresentation: () => events.push('resetOverview'),
    handleMenuEffect: (effect) => events.push(`menuEffect:${JSON.stringify(effect)}`),
    notify: (message) => events.push(message),
    lastPanelSig: null,
    syncChrome: () => events.push('chrome'),
    frameErrorRetryMode: 'reload',
    frameErrorOwner: null,
    request: 7,
    screen: 'game',
    transferDraft: null,
    armedCombineSlot: null,
  });
  const origShow = c.showFrameError;
  c.showFrameError = (message, options) => {
    frameErrors.push({ message, options });
    return origShow(message, options);
  };
  c.lastPanelSig = null;
  return { c, events, frameErrors, dom, nativeMenu };
}

test('S15-V01: tab-icon exit reports the pending Approved ROP1-B10 failure once (dismiss-only)', () => {
  const h = fixture({ packId: 1, optionsSaveFailed: true });
  const verdict = h.c.secondaryTabIconTo(0);
  assert.equal(verdict, 'close-then-switch');
  assert.equal(h.c.secondary, null, 'Options leaf is torn down');
  assert.ok(h.events.includes('설정을 저장하지 못했습니다'), 'status notice is reported on tab exit');
  assert.equal(h.frameErrors.length, 1, 'exactly one in-frame report');
  assert.equal(h.frameErrors[0].message, '설정을 저장하지 못했습니다.');
  assert.equal(h.frameErrors[0].options.retryAction, 'dismiss');
  assert.equal(h.frameErrors[0].options.showContinue, true);
  assert.equal(h.dom.text.textContent.includes('설정을 저장하지 못했습니다'), true);
  assert.equal(h.dom.retry.hidden, true, 'dismiss reports hide retry');
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
});

test('S15-V01 control: a clean Options tab exit shows no report', () => {
  const h = fixture({ packId: 1, optionsSaveFailed: false });
  const v = h.c.secondaryTabIconTo(0);
  assert.equal(v, 'close-then-switch');
  assert.equal(h.c.secondary, null);
  assert.equal(h.events.filter((e) => e === '설정을 저장하지 못했습니다').length, 0);
  assert.equal(h.frameErrors.length, 0);
});

test('S15-V01 packs 2-6 keep silent on tab-icon exit', () => {
  const h = fixture({ packId: 2, optionsSaveFailed: true });
  const v = h.c.secondaryTabIconTo(0);
  assert.equal(v, 'close-then-switch');
  assert.equal(h.events.filter((e) => e === '설정을 저장하지 못했습니다').length, 0);
  assert.equal(h.frameErrors.length, 0);
});
