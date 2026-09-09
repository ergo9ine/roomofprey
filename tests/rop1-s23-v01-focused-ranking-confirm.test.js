// S23-V01: Focused ranking buttons in Pack 1 must route physical Enter/Space
// directly to the ranking owner's pressKey('ok') without going through the
// deferred touch latch or firing a duplicate default DOM button click.
//
// Native ground truth:
// - MainActivity.dispatchKeyEvent / toWipiKey (classes.dex 0x3d574 / 0x3d634):
//   KEYCODE_ENTER (66) maps at code units +3..+6 -> +0x38 (0x3d6b4) to -5, and
//   dispatchKeyEvent queues every nonzero phone key (type 2/3 at 0x3d5e2,
//   repeats forwarded) with no browser focus concept.
// - Java_co_kr_eamobile_CletEntry_nativeKeyHandleEvent (0x653d4, mutex
//   0x653f8..0x65418) -> onHandleEvent (0x56964) -> NetMenu_KeyPressed (0x5939c):
//   page 0 (-5/'5' at 0x593f4..0x593fc -> 0x59510) immediately calls
//   NetMenu_ChangeNetState(1) (0x58254); a second confirm before NetMenu_Render
//   sees page 1 and branches through 0x59484..0x594a8 -> Network_Rank_Use
//   (0x57648) -> Network_Connect (0x57478), immediately selecting page 3;
//   page 3 (0x593cc -> 0x59408) ignores further OK confirms.
// - MainFrame_setTouchPoint (0x4df0c) / NetMenu_checkTouchPoint (0x582a0):
//   the one-point-per-Render latch belongs to POINT input only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import {
  createNativeNetworkMenu,
  mountNativeNetworkMenu,
  isEditingTarget,
  isNativeActivatableTarget,
  keyForEvent as rankingKeyForEvent,
} from '../src/ui/native-network-menu.js';
import { keyForEvent } from '../src/ui/native-title-menu.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { followupBrowser } from './helpers/s08-followup-browser.js';
import { menuDocument, button } from './helpers/s07-dom.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';

const env = { ...process.env };
delete env.PYTHONPATH;
const nativeTrace = JSON.parse(execFileSync(
  process.execPath,
  ['scripts/run-python.mjs', 'tests/helpers/s23-v01-native-ranking-confirm.py'],
  { cwd: new URL('..', import.meta.url), env, encoding: 'utf8', timeout: 120000, windowsHide: true },
));

const browserProbe = `
  globalThis.s23v01Clicks = 0;
  globalThis.document.addEventListener('click', (event) => {
    const layer = globalThis.document.getElementById('native-ranking-layer');
    if (layer && event.target && layer.contains(event.target)) globalThis.s23v01Clicks += 1;
  }, true);
  let frozenClock = null;
  let frozenDate = null;
  const originalPerfNow = performance.now.bind(performance);
  const originalDateNow = Date.now.bind(Date);
  performance.now = () => (frozenClock !== null ? frozenClock : originalPerfNow());
  Date.now = () => (frozenDate !== null ? frozenDate : originalDateNow());
  globalThis.s23v01 = {
    freezeClock: () => { frozenClock = originalPerfNow(); frozenDate = originalDateNow(); return frozenClock; },
    advanceClock: (ms) => {
      if (frozenClock !== null) { frozenClock += ms; frozenDate += ms; }
      else { frozenClock = originalPerfNow() + ms; frozenDate = originalDateNow() + ms; }
      return frozenClock;
    },
    unfreezeClock: () => { frozenClock = null; frozenDate = null; },
    state: () => ({
      gameFrame,
      titleView: titleMenu?.state?.view ?? null,
      mainSelected: titleMenu?.state?.mainSelected ?? null,
      rankingOpen: rankingOverlay !== null,
      netState: rankingOverlay?.controller?.state?.netState ?? null,
      paintNetState: rankingOverlay?.controller?.paintState?.netState ?? null,
      sel: rankingOverlay?.controller?.state?.sel ?? null,
      busy: paintOwner.busy() || (typeof pack1FrameDelivery !== 'undefined' && pack1FrameDelivery?.busy === true),
      live: pack1InputLive(),
      clicks: globalThis.s23v01Clicks,
      activeTag: globalThis.document.activeElement?.tagName ?? null,
      activeControl: globalThis.document.activeElement?.getAttribute?.('data-control') ?? null,
    }),
  };
`;

async function toTitleMain(page) {
  await page.waitForFunction(() => globalThis.s23v01?.state().titleView === 'title');
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const view = await page.evaluate(() => globalThis.s23v01.state().titleView);
    if (view === 'main') return;
    await page.keyboard.press('5');
    await page.waitForTimeout(120);
  }
  assert.fail('title did not hand off to the main menu');
}

async function selectRankingRow(page) {
  for (let guard = 0; guard < 6; guard += 1) {
    const selected = await page.evaluate(() => globalThis.s23v01.state().mainSelected);
    if (selected === 3) return;
    await page.keyboard.press(selected < 3 ? 'ArrowDown' : 'ArrowUp');
  }
  assert.equal(await page.evaluate(() => globalThis.s23v01.state().mainSelected), 3);
}

test('S23-V01: native NetMenu_KeyPressed advances 0 -> 1 -> 3 immediately without touching tPointX or Render', () => {
  for (const keyName of ['two_enter', 'two_enter_repeat', 'two_digit5']) {
    const trace = nativeTrace[keyName];
    assert.deepEqual(
      trace.steps.slice(0, 3).map(s => ({ page: s.page, sel: s.sel, tPointX: s.tPointX })),
      [
        { page: 0, sel: 0, tPointX: -1 },
        { page: 1, sel: 0, tPointX: -1 },
        { page: 3, sel: 0, tPointX: -1 },
      ],
    );
    assert.equal(trace.visits.includes('MainFrame_setTouchPoint'), false);
    assert.equal(trace.visits.includes('NetMenu_Render'), false);
    assert.equal(trace.visits.includes('NetMenu_checkTouchPoint'), false);
  }
  // Third OK on page 3 stays locked at page 3 (0x593cc -> 0x59408).
  assert.equal(nativeTrace.two_enter.steps[3].page, 3);
  // Enter -> Right -> Enter selects NO and returns immediately to MenuFrame_KeyPressed.
  assert.deepEqual(
    nativeTrace.enter_right_enter_no.steps.map(s => ({ page: s.page, sel: s.sel })),
    [
      { page: 0, sel: 0 },
      { page: 1, sel: 0 },
      { page: 1, sel: 1 },
      { page: 1, sel: 1 },
    ],
  );
  assert.equal(nativeTrace.enter_right_enter_no.visits.includes('MenuFrame_SetElementFunc'), true);
});

test('S23-V01: live browser focused network-ok confirms Enter and Space twice before the next frame', async () => {
  await followupBrowser(async (page, errors) => {
    await toTitleMain(page);
    await selectRankingRow(page);

    // First entry consumes the one-time local rank read (page 5 -> page 0).
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => globalThis.s23v01.state().rankingOpen
      && globalThis.s23v01.state().netState === 0);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !globalThis.s23v01.state().rankingOpen);

    for (const key of ['Enter', ' ']) {
      await selectRankingRow(page);
      await page.keyboard.press('5');
      await page.waitForFunction(() => globalThis.s23v01.state().rankingOpen
        && globalThis.s23v01.state().activeControl === 'network-ok');

      // Align just after a 50-ms gameFrame boundary so two physical key presses
      // arrive between consecutive frames without mocking timers.
      let burst = null;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const anchor = await page.evaluate(() => globalThis.s23v01.state().gameFrame);
        await page.waitForFunction(prev => globalThis.s23v01.state().gameFrame > prev
          && !globalThis.s23v01.state().busy, anchor);
        const before = await page.evaluate(() => globalThis.s23v01.state());
        assert.equal(before.netState, 0);
        assert.equal(before.activeTag, 'BUTTON');
        assert.equal(before.activeControl, 'network-ok');

        await page.keyboard.press(key);
        await page.keyboard.press(key);
        const afterTwo = await page.evaluate(() => globalThis.s23v01.state());
        if (afterTwo.gameFrame === before.gameFrame || attempt === 3) {
          burst = { before, afterTwo };
          break;
        }
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !globalThis.s23v01.state().rankingOpen);
        await selectRankingRow(page);
        await page.keyboard.press('5');
        await page.waitForFunction(() => globalThis.s23v01.state().rankingOpen
          && globalThis.s23v01.state().activeControl === 'network-ok');
      }

      assert.equal(burst.afterTwo.clicks, burst.before.clicks,
        `focused ${JSON.stringify(key)} must not synthesize a default DOM button click`);
      assert.equal(burst.afterTwo.netState, 3,
        `two rapid ${JSON.stringify(key)} presses on focused network-ok must advance 0 -> 1 -> 3 immediately`);
      assert.equal(burst.afterTwo.paintNetState, 3);
      assert.equal(burst.afterTwo.activeControl, 'cancel');

      // A third focused Enter/Space on page 3 (where cancel holds focus) stays
      // locked on connecting (NetMenu_KeyPressed 0x593cc -> 0x59408).
      // Bound the pre-deadline assertion with a frozen clock so awaited browser
      // operations cannot race the approved 100ms connection timer callback.
      await page.evaluate(() => globalThis.s23v01.freezeClock());
      await page.waitForFunction(() => !globalThis.s23v01.state().busy);
      await page.keyboard.press(key);
      await page.waitForFunction(() => !globalThis.s23v01.state().busy);
      const afterThird = await page.evaluate(() => globalThis.s23v01.state());
      assert.equal(afterThird.rankingOpen, true);
      assert.equal(afterThird.netState, 3,
        'third focused confirm before connection deadline stays locked on connecting page 3');
      assert.equal(afterThird.clicks, burst.before.clicks);

      // Separate due-callback assertion: advancing past the 100ms deadline triggers
      // the approved connect callback to select retry page 2.
      await page.evaluate(() => globalThis.s23v01.advanceClock(150));
      await page.waitForFunction(() => !globalThis.s23v01.state().busy
        && globalThis.s23v01.state().live
        && globalThis.s23v01.state().netState === 2);
      const dueRetry = await page.evaluate(() => {
        globalThis.s23v01.unfreezeClock();
        return globalThis.s23v01.state();
      });
      assert.equal(dueRetry.netState, 2, 'due connection callback selects retry page 2');
      assert.equal(dueRetry.sel, 0);

      // Lifecycle pagehide/pageshow on retry page 2 preserves retry state.
      await page.evaluate(() => {
        globalThis.dispatchEvent(new globalThis.Event('pagehide'));
        globalThis.dispatchEvent(new globalThis.Event('pageshow'));
      });
      await page.waitForFunction(() => !globalThis.s23v01.state().busy
        && globalThis.s23v01.state().live
        && globalThis.s23v01.state().netState === 2);
      const retry = await page.evaluate(() => globalThis.s23v01.state());
      assert.equal(retry.netState, 2);
      assert.equal(retry.sel, 0);

      // Tab focus on network-opt-1 while sel===0 still confirms sel===0 via pressKey.
      await page.evaluate(() => {
        globalThis.document.querySelector('[data-control="network-opt-1"]')?.focus();
      });
      assert.equal(await page.evaluate(() => globalThis.s23v01.state().activeControl), 'network-opt-1');
      await page.evaluate(() => globalThis.s23v01.freezeClock());
      await page.keyboard.press(key);
      await page.waitForFunction(() => !globalThis.s23v01.state().busy);
      const reconnected = await page.evaluate(() => {
        const state = globalThis.s23v01.state();
        globalThis.s23v01.unfreezeClock();
        return state;
      });
      assert.equal(reconnected.netState, 3, 'Tab focus on NO must not turn OK into a touch on NO');
      assert.equal(reconnected.clicks, burst.before.clicks);

      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !globalThis.s23v01.state().rankingOpen);
    }

    assert.deepEqual(errors, []);
  }, { extraProbe: browserProbe });
});

function appRankingKeyHarness(packId = 1) {
  const doc = menuDocument();
  const layer = doc.createElement('div');
  const controller = createNativeNetworkMenu({ packId, deferTouch: packId === 1 });
  const tracks = [];
  const chrome = [];
  const overlay = {
    controller,
    layer,
    token: 7,
    painted: false,
    mount: null,
  };
  overlay.mount = mountNativeNetworkMenu(doc, layer, controller, {
    isSuspended: () => context.rankingOverlay !== overlay,
  });
  const first = button(overlay.mount.element, 'network-ok');
  first.focus();

  const context = vm.createContext({
    document: doc,
    GAME_PACK: { id: packId },
    screen: 'title',
    titleMenu: { state: { view: 'main' } },
    splash: null,
    session: null,
    lastSnap: null,
    request: 7,
    lastPanelSig: 'sig',
    gate: { isCurrent: token => token === 7 },
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false,
    nativeTitleContinueOwnsInput: () => false,
    deleteNoticeBodyKeyRoute: () => null,
    keyForEvent,
    rankingKeyForEvent,
    isNativeActivatableTarget,
    isEditingTarget,
    isPhoneKeyEvent,
    unlockAudio() {},
    toggleSoundMuted: () => chrome.push('sound'),
    toggleFullscreen: () => chrome.push('fullscreen'),
    rankingOverlay: overlay,
    exitOverlay: null,
    secondary: null,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    ensureTrack: (...args) => tracks.push(args),
    paintRankingOverlay() {},
    refreshTitleMount() {},
    syncChrome() {},
    syncTitleDestinationMusic() {},
    requestTitlePaint() {},
    focusTitleSelection() {},
    handleTitleIntent() { return null; },
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget', 'routeRankingKey', 'dispatchTitleKey']);
  const handleKeyDown = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, context);

  const dispatchDocKey = (init) => {
    const event = {
      key: 'Enter',
      code: 'Enter',
      target: doc.activeElement,
      cancelable: true,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      isComposing: false,
      defaultPrevented: false,
      repeat: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
      ...init,
    };
    handleKeyDown(event);
    return event;
  };

  return { doc, layer, controller, overlay, context, tracks, chrome, dispatchDocKey };
}

test('S23-V01: app keydown route and mount handler share the Pack-1 focused-button policy while preserving pointer/assistive clicks and Packs 2-6', () => {
  // 1. Direct app.js document keydown route with focused ranking controls (including repeats & Space).
  {
    const h = appRankingKeyHarness(1);
    assert.equal(h.doc.activeElement, button(h.overlay.mount.element, 'network-ok'));

    // Outside chrome button keeps its own browser activation when focused.
    const chromeButton = h.doc.createElement('button');
    chromeButton.focus();
    const chromeEv = h.dispatchDocKey({ key: 'Enter', code: 'Enter', target: chromeButton });
    assert.equal(chromeEv.defaultPrevented, false);
    assert.equal(h.controller.state.netState, 0);

    // Detached ranking button stays inert.
    const detached = h.doc.createElement('button');
    detached.isConnected = false;
    const detachedEv = h.dispatchDocKey({ key: 'Enter', code: 'Enter', target: detached, activeElement: detached });
    assert.equal(detachedEv.defaultPrevented, false);
    assert.equal(h.controller.state.netState, 0);

    // Focused network-ok routes Enter and repeated Space directly through routeRankingKey -> pressKey('ok').
    button(h.overlay.mount.element, 'network-ok').focus();
    const first = h.dispatchDocKey({ key: 'Enter', code: 'Enter' });
    assert.equal(first.defaultPrevented, true);
    assert.equal(h.controller.state.netState, 1);
    assert.equal(h.doc.activeElement, button(h.overlay.mount.element, 'network-opt-0'));

    const second = h.dispatchDocKey({ key: ' ', code: 'Space', repeat: true });
    assert.equal(second.defaultPrevented, true);
    assert.equal(h.controller.state.netState, 3);
    assert.equal(h.doc.activeElement, button(h.overlay.mount.element, 'cancel'));

    // Selecting NO on page 1 and confirming via focused button immediately returns to main with bgm:8.
    const hReturn = appRankingKeyHarness(1);
    hReturn.dispatchDocKey({ key: 'Enter', code: 'Enter' });
    hReturn.dispatchDocKey({ key: 'ArrowRight', code: 'ArrowRight' });
    assert.equal(hReturn.controller.state.sel, 1);
    assert.equal(hReturn.doc.activeElement, button(hReturn.overlay.mount.element, 'network-opt-1'));
    const confirmNo = hReturn.dispatchDocKey({ key: ' ', code: 'Space' });
    assert.equal(confirmNo.defaultPrevented, true);
    assert.equal(hReturn.context.rankingOverlay, null);
    assert.equal(hReturn.tracks.length, 1);
    assert.equal(hReturn.tracks[0][0], 'bgm:8');
  }

  // 2. Mounted stage handler: Pack 1 focused Enter/Space uses pressKey; pointer & assistive click keep deferTouch.
  {
    const doc = menuDocument();
    const layer = doc.createElement('div');
    const c = createNativeNetworkMenu({ packId: 1, deferTouch: true });
    const mounted = mountNativeNetworkMenu(doc, layer, c);
    const okBtn = button(mounted.element, 'network-ok');
    okBtn.focus();

    // Assistive semantic click (detail === 0, no keydown) preserves deferred touch latch.
    okBtn.fire('click', { detail: 0 });
    assert.equal(c.state.netState, 0, 'semantic assistive click stays on the deferred touch path');
    assert.equal(c.paintState.netState, 1);
    c.commitPaint(c.paintIdentity());
    assert.equal(c.state.netState, 1);
    mounted.refresh();

    // Physical Space on focused network-opt-0 prevents default click and confirms immediately.
    const opt0 = button(mounted.element, 'network-opt-0');
    opt0.focus();
    const keyEv = opt0.fire('keydown', { key: ' ', code: 'Space', repeat: true });
    assert.equal(keyEv.defaultPrevented, true);
    assert.equal(c.state.netState, 3);
    mounted.unmount();
  }

  // 3. Packs 2-6 keep their existing focused-button click activation unchanged.
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = appRankingKeyHarness(packId);
    const okBtn = button(h.overlay.mount.element, 'network-ok');
    okBtn.focus();
    const stageEv = okBtn.fire('keydown', { key: 'Enter', code: 'Enter' });
    assert.equal(stageEv.defaultPrevented, false);
    assert.equal(h.controller.state.netState, 0);
    const docEv = h.dispatchDocKey({ key: 'Enter', code: 'Enter', target: okBtn });
    assert.equal(docEv.defaultPrevented, false);
    assert.equal(h.controller.state.netState, 0);
    h.overlay.mount.unmount();
  }
});
