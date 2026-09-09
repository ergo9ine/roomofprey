// Approved ROP1-B118 (S23-01, round 10): Ranking connect failure reaches native
// connection-failed/retry page 2 instead of animating connecting page 3 forever.
//
// Native ground truth (libroomofprey1.arm32 + libmidas_bridge.so):
// - MenuFrame_select (0x51f54, row 3 at 0x51fb0..0x51fcc) -> NetMenu_OnMsgOpen(0)
//   (0x586f8): opens initial local-read page 5 (_isMustRankRead != 0) or summary
//   page 0; NetMenu_Render (0x587e8 -> Network_RankMenuEnter 0x573a8) reads rf
//   and transitions 5 -> 0.
// - NetMenu_KeyPressed (0x5939c): OK on page 0 -> NetMenu_ChangeNetState(1)
//   (0x58254); OK on page 1/2 with _iNetworkSel == 0 (0x59484..0x594a8) ->
//   Network_Rank_Use (0x57648, _iNetworkType = 1) -> Network_Connect(1) (0x57478).
// - Network_Connect(1) (0x57478..0x57514): selects page 3 via NetMenu_ChangeNetState(3),
//   sets _bNetConnecting = 1, writes MC_knlCurrentTime() to netSocket at 0x8f708
//   via GOT slot 0x769e8 (R_ARM_RELATIVE; connectInfo is separate at 0x8f794, and
//   _iNetConTime at 0x77ee8 remains -1), and calls MX_netConnect(Network_netConnectCB, 0, 0)
//   (0x238f8 -> MX_smartConnect 0x23844 -> _midas_funcLibConnect 0x2377c), which
//   stores Network_netConnectCB (0x578f0) in _midas_internalLibConnCB (0x8704c) and
//   arms _midas_internalLibConnTimer (0x83a70, _midas_funcLibConnectTimerCB 0x2d9e4)
//   for 100 ms (0x237c0..0x237d0). For deferred touch Yes, NetMenu_Render
//   (0x5881c / 0x589d4..0x589dc -> NetMenu_checkTouchPoint 0x58360..0x58370)
//   dispatches Yes and arms that 100 ms timer BEFORE drawing page 3.
// - MC_netConnect (0x62598 -> AndroidService::isNetworkAvailable 0x65a98 ->
//   CallStaticIntMethod 0x65920 slot 130 -> libmidas_bridge.so 0x1b5a44..0x1b8774
//   `str wzr, [x27]`): bridge reports availability 0 and MC_netConnect returns -1.
// - APK bug: _midas_funcLibConnectTimerCB (0x2d9e4..0x2da14) invokes the callback
//   only for -10 and drops -1, while Network_CheckConnTime (0x57954..0x579a4) skips
//   _iNetConTime == -1, leaving page 3 forever.
// - Approved ROP1-B118 repair: surface the negative MC_netConnect result at the
//   100 ms connect callback (admitted by MIDASKernelManager::timerLoop 0x6913c..0x69224
//   when (now + 10) > deadline) and arm the 60,000 ms rank-use timeout, routing
//   through Network_netConnectCB(-1) (0x578f0) -> Network_Error (0x57698) ->
//   Network_Close (0x57434) + NetMenu_ChangeNetState(2) (0x58254) to retry page 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  createNativeNetworkMenu,
  describeControls,
  mountNativeNetworkMenu,
  selectedControlId,
} from '../src/ui/native-network-menu.js';
import { networkMenuPlan, prepareAndPaintNetwork } from '../src/render/native-network-menu.js';
import { getNetworkText } from '../src/resources/native-network-text.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import { followupBrowser, downWhenIdle } from './helpers/s08-followup-browser.js';
import { hostContext } from './helpers/s07-host.js';
import { menuDocument } from './helpers/s07-dom.js';

const env = { ...process.env };
delete env.PYTHONPATH;
const nativeProof = JSON.parse(execFileSync(
  process.execPath,
  ['scripts/run-python.mjs', 'tests/helpers/s23-01-native-ranking-connect.py'],
  { cwd: new URL('..', import.meta.url), env, encoding: 'utf8', timeout: 120000, windowsHide: true },
));

const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const stubSprites = { rcno: { parsed: { sequences: [sequence, sequence, sequence] } } };
const planFor = controller => networkMenuPlan(
  controller.paintState,
  stubSprites,
  { networkText: getNetworkText, rtcm: getRtcm },
);

const browserProbe = `
  globalThis.s2301 = (() => {
    const transitions = [];
    let lastRecordedSig = null;
    const readControls = () => {
      const stage = globalThis.document.querySelector('[data-native-network-menu="stage"]');
      return stage
        ? Array.from(stage.querySelectorAll('button[data-control]')).map(el => el.getAttribute('data-control'))
        : [];
    };
    const recordTransition = () => {
      const open = rankingOverlay !== null;
      const netState = rankingOverlay?.controller?.state?.netState ?? null;
      const controls = readControls();
      const sig = JSON.stringify({ open, netState, controls });
      if (sig !== lastRecordedSig) {
        lastRecordedSig = sig;
        transitions.push({
          open,
          netState,
          controls,
          t: Math.trunc(typeof gameTouchClock === 'function' ? gameTouchClock() : globalThis.performance.now()),
        });
      }
    };
    const obs = new globalThis.MutationObserver(() => recordTransition());
    obs.observe(globalThis.document.documentElement, { childList: true, subtree: true, attributes: true });
    const poll = () => {
      recordTransition();
      globalThis.requestAnimationFrame(poll);
    };
    globalThis.requestAnimationFrame(poll);
    const snapshot = () => {
      recordTransition();
      const networkReceipts = lastTerminalReceipts.filter(r => r?.family === 'network');
      const lastReceipt = networkReceipts.at(-1) ?? null;
      const controls = readControls();
      return {
        screen,
        gameFrame,
        titleView: titleMenu?.state?.view ?? null,
        mainSelected: titleMenu?.state?.mainSelected ?? null,
        playingBgmKey,
        rankingOpen: rankingOverlay !== null,
        painted: rankingOverlay?.painted ?? false,
        netState: rankingOverlay?.controller?.state?.netState ?? null,
        progressCount: rankingOverlay?.controller?.state?.progressCount ?? null,
        sel: rankingOverlay?.controller?.state?.sel ?? null,
        controls,
        activeControl: globalThis.document.activeElement?.getAttribute?.('data-control') ?? null,
        lastReceiptNetState: lastReceipt?.pending?.netState ?? null,
        lastReceiptSel: lastReceipt?.pending?.sel ?? null,
        networkReceiptPages: networkReceipts.map(r => r.pending?.netState),
        transitions: transitions.slice(),
      };
    };
    const dispatchKeyDown = (key, code = key) => {
      const target = globalThis.document.activeElement ?? globalThis.document.body;
      target.dispatchEvent(new globalThis.KeyboardEvent('keydown', {
        key,
        code,
        bubbles: true,
        cancelable: true,
      }));
      recordTransition();
    };
    return {
      state: snapshot,
      clearTransitions: () => {
        transitions.length = 0;
        lastRecordedSig = null;
        recordTransition();
      },
      pressKeyInTask: (key, code = key) => {
        dispatchKeyDown(key, code);
        return snapshot();
      },
      enterConnectingAndEscapeInTask: () => {
        dispatchKeyDown('Enter', 'Enter');
        const duringConnecting = snapshot();
        dispatchKeyDown('Escape', 'Escape');
        const afterEscape = snapshot();
        return { duringConnecting, afterEscape };
      },
      optionCenterClient: (index) => {
        const stage = globalThis.document.querySelector('[data-native-network-menu="stage"]');
        const btn = stage?.querySelector(\`[data-control="network-opt-\${index}"]\`);
        if (!btn) return null;
        const box = btn.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      },
    };
  })();
`;

async function reachMainMenu(page) {
  await page.waitForFunction(() => globalThis.s2301?.state().titleView === 'title');
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const view = await page.evaluate(() => globalThis.s2301.state().titleView);
    if (view === 'main') return;
    await page.keyboard.press('5');
    await page.waitForTimeout(120);
  }
  assert.fail('title screen did not advance to 5-row main menu');
}

async function selectMainRow3(page) {
  for (let guard = 0; guard < 8; guard += 1) {
    const selected = await page.evaluate(() => globalThis.s2301.state().mainSelected);
    if (selected === 3) return;
    await page.keyboard.press(selected < 3 ? 'ArrowDown' : 'ArrowUp');
  }
  assert.equal(await page.evaluate(() => globalThis.s2301.state().mainSelected), 3);
}

async function waitForRetryPage2(page, timeoutMs = 2500) {
  const deadline = Date.now() + timeoutMs;
  let latest = await page.evaluate(() => globalThis.s2301.state());
  while (Date.now() < deadline) {
    latest = await page.evaluate(() => globalThis.s2301.state());
    if (latest.rankingOpen
      && latest.netState === 2
      && latest.painted === true
      && latest.lastReceiptNetState === 2) {
      return latest;
    }
    await page.waitForTimeout(40);
  }
  return latest;
}

test('ROP1-B118 (S23-01): native ARM32/AArch64 proof of dropped -1 connect failure and Network_Error -> page 2 repair', () => {
  assert.deepEqual(nativeProof.bridgeFallbackAt1b8774, ['str wzr, [x27]', 'b #0x1b850c']);
  // Network_Connect 0x574c4..0x574d8 loads GOT slot 0x769e8 -> netSocket at 0x8f708 (R_ARM_RELATIVE = 23),
  // distinct from connectInfo at 0x8f794 and _iNetConTime at 0x77ee8.
  assert.deepEqual(nativeProof.got769e8, {
    slot: '0x769e8',
    target: '0x8f708',
    relocType: 23,
    symbols: ['netSocket'],
    connectInfo: '0x8f794',
    netConTime: '0x77ee8',
  });
  assert.equal(nativeProof.apkBug.afterOpen.netState, 5);
  assert.equal(nativeProof.apkBug.afterLocalRead.netState, 0);
  assert.equal(nativeProof.apkBug.afterRecordOk.netState, 1);
  assert.deepEqual(nativeProof.apkBug.afterYes, {
    netState: 3,
    sel: 0,
    progress: 0,
    connecting: 1,
    netType: 1,
    netConTime: -1,
  });
  assert.equal(nativeProof.apkBug.netSocketTimeAfterYes, 1000);
  assert.equal(nativeProof.apkBug.connectInfoTimeAfterYes, 0);
  assert.equal(nativeProof.apkBug.registeredCb, nativeProof.symbols.Network_netConnectCB);
  assert.deepEqual(nativeProof.apkBug.timers, [{
    timer: '0x83a70',
    cb: nativeProof.symbols._midas_funcLibConnectTimerCB,
    delayMs: 100,
    registeredAt: 1000,
  }]);
  assert.deepEqual(nativeProof.apkBug.mcNetConnectReturns, [-1]);
  // Unmodified APK stays on connecting page 3 after 100 ms, 60,001 ms and 24 hours.
  assert.equal(nativeProof.apkBug.afterTimerCb.netState, 3);
  assert.equal(nativeProof.apkBug.timeoutChecks['60001'].netState, 3);
  assert.equal(nativeProof.apkBug.timeoutChecks['86400000'].netState, 3);

  // Surfacing MC_netConnect's -1 to Network_netConnectCB invokes Network_Error -> retry page 2.
  assert.equal(nativeProof.repairedCallback.afterRender1.netState, 3);
  assert.deepEqual(nativeProof.repairedCallback.afterTimerCb, {
    netState: 2,
    sel: 0,
    progress: 0,
    connecting: 0,
    netType: 1,
    netConTime: -1,
  });
  // Arming _iNetConTime also enables the > 60,000 ms Network_CheckConnTime fallback.
  assert.equal(nativeProof.repairedTimeoutOnly.timeoutChecks['60000'].netState, 3);
  assert.equal(nativeProof.repairedTimeoutOnly.timeoutChecks['60001'].netState, 2);

  // Deferred touch Yes in NetMenu_Render (0x5881c / 0x589d4..0x589dc -> NetMenu_checkTouchPoint
  // 0x58360..0x58370) registers the 100 ms timer at Render start (t=5000) BEFORE drawing page 3;
  // after 100 ms Render work (t=5100), the approved failed callback is already due.
  assert.equal(nativeProof.touchTiming.afterLatch.timerCount, 0);
  assert.equal(nativeProof.touchTiming.afterLatch.state.netState, 1);
  assert.equal(nativeProof.touchTiming.afterTouchRender.clockAfterRender, 5100);
  assert.deepEqual(nativeProof.touchTiming.afterTouchRender.state, {
    netState: 3,
    sel: 0,
    progress: 2,
    connecting: 1,
    netSocketTime: 5000,
  });
  assert.deepEqual(nativeProof.touchTiming.afterTouchRender.timers, [{
    timer: '0x83a70',
    cb: nativeProof.symbols._midas_funcLibConnectTimerCB,
    delayMs: 100,
    registeredAt: 5000,
    deadline: 5100,
  }]);
  assert.deepEqual(nativeProof.touchTiming.timerLoopAdmissions, {
    '5090': false,
    '5091': true,
    '5100': true,
  });
  assert.deepEqual(nativeProof.touchTiming.afterDueCbAt5100, {
    netState: 2,
    sel: 0,
    progress: 0,
    connecting: 0,
    netSocketTime: 5000,
  });
});

test('ROP1-B118 (S23-01): fresh process production path opens ranking, acknowledges record, and Yes while offline reaches page 2', async () => {
  const externalRequests = [];
  await followupBrowser(async (page, errors) => {
    page.on('request', req => {
      const url = new URL(req.url());
      if (url.hostname !== 's08.test') externalRequests.push(req.url());
    });

    await reachMainMenu(page);
    await selectMainRow3(page);

    // Open ranking from ordinary row 3: stops BGM, runs local-read page 5 -> record summary page 0.
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return st.rankingOpen && st.netState === 0 && st.painted && st.lastReceiptNetState === 0;
    });
    const atSummary = await page.evaluate(() => globalThis.s2301.state());
    assert.equal(atSummary.playingBgmKey, 'stop');
    assert.ok(atSummary.networkReceiptPages.includes(5), 'first entry paints local-read page 5 before page 0');
    assert.deepEqual(atSummary.controls, ['network-ok']);

    // Acknowledge record page 0 -> consent page 1 (예 selected).
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return st.rankingOpen && st.netState === 1 && st.sel === 0 && st.lastReceiptNetState === 1;
    });

    // Choose Yes while offline: capture initial page 3 and Cancel controls within the same
    // browser input task (no unbounded RPC race), then independently await painted page 2.
    await page.evaluate(() => globalThis.s2301.clearTransitions());
    const immediatelyAfterYes = await page.evaluate(() => globalThis.s2301.pressKeyInTask('Enter'));
    assert.equal(immediatelyAfterYes.netState, 3);
    assert.deepEqual(immediatelyAfterYes.controls, ['cancel']);

    const atRetry = await waitForRetryPage2(page);
    assert.equal(atRetry.netState, 2, 'offline ranking Yes must reach native connection-failed/retry page 2 instead of waiting forever on page 3');
    assert.equal(atRetry.sel, 0);
    assert.equal(atRetry.painted, true);
    assert.equal(atRetry.lastReceiptNetState, 2);
    assert.deepEqual(atRetry.controls, ['network-opt-0', 'network-opt-1', 'cancel']);
    assert.deepEqual(
      atRetry.transitions.map(entry => entry.netState),
      [1, 3, 2],
    );

    // Retry Yes on page 2 re-enters connecting page 3 (captured in-task) and fails cleanly back to page 2.
    await page.evaluate(() => globalThis.s2301.clearTransitions());
    const immediatelyAfterRetry = await page.evaluate(() => globalThis.s2301.pressKeyInTask('Enter'));
    assert.equal(immediatelyAfterRetry.netState, 3);
    assert.deepEqual(immediatelyAfterRetry.controls, ['cancel']);
    const retried = await waitForRetryPage2(page);
    assert.equal(retried.netState, 2);
    assert.equal(retried.sel, 0);
    assert.deepEqual(
      retried.transitions.map(entry => entry.netState),
      [2, 3, 2],
    );

    // Approved ROP1-B09 remains intact: enter page 3 and press Escape atomically during page 3.
    const b09 = await page.evaluate(() => globalThis.s2301.enterConnectingAndEscapeInTask());
    assert.equal(b09.duringConnecting.netState, 3);
    assert.deepEqual(b09.duringConnecting.controls, ['cancel']);
    assert.equal(b09.afterEscape.rankingOpen, false);
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return !st.rankingOpen && st.titleView === 'main' && st.mainSelected === 3 && st.playingBgmKey === 'bgm:8';
    });

    // Subsequent open skips page 5 -> summary 0 (focused network-ok) -> touch Yes -> retry page 2 -> select No -> main row 3.
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return st.rankingOpen && st.netState === 0 && st.lastReceiptNetState === 0;
    });
    assert.equal(await page.evaluate(() => globalThis.s2301.state().activeControl), 'network-ok');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return st.rankingOpen && st.netState === 1 && st.lastReceiptNetState === 1;
    });
    assert.equal(await page.evaluate(() => globalThis.s2301.state().activeControl), 'network-opt-0');
    await page.evaluate(() => globalThis.s2301.clearTransitions());
    const yesPt = await page.evaluate(() => globalThis.s2301.optionCenterClient(0));
    assert.ok(yesPt);
    await downWhenIdle(page, yesPt.x, yesPt.y, 81);
    await page.evaluate(({ x, y }) => globalThis.s08Menus.release(x, y, 81), yesPt);
    const touchRetry = await waitForRetryPage2(page);
    assert.equal(touchRetry.netState, 2);
    assert.equal(touchRetry.sel, 0);
    assert.equal(touchRetry.activeControl, 'network-opt-0');
    assert.deepEqual(
      touchRetry.transitions.map(entry => entry.netState),
      [1, 3, 2],
    );

    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return !st.rankingOpen && st.titleView === 'main' && st.mainSelected === 3 && st.playingBgmKey === 'bgm:8';
    });

    assert.deepEqual(externalRequests, []);
    assert.deepEqual(errors, []);
  }, { extraProbe: browserProbe });
});

test('ROP1-B118 (S23-01): exact 100 ms timer admission, 60,000 ms timeout fallback, and Packs 2-6 isolation', () => {
  // MIDASKernelManager::timerLoop 0x6913c..0x69224 admits strictly when (now + 10) > deadline (t0 + 100).
  let now = 5000;
  const c = createNativeNetworkMenu({ packId: 1, now: () => now });
  c.pressKey('ok');
  c.pressKey('ok');
  assert.equal(c.state.netState, 3);
  assert.equal(selectedControlId(c.state), 'cancel');

  now = 5050;
  c.commitPaint(planFor(c));
  assert.equal(c.state.netState, 3);
  assert.equal(c.state.progressCount, 2);

  now = 5090; // 5090 + 10 === 5100: equality still waits.
  assert.equal(c.stepConnect().changed, false);
  assert.equal(c.state.netState, 3);

  now = 5091; // 5091 + 10 > 5100: _midas_funcLibConnectTimerCB -> Network_Error -> page 2.
  const failed = c.stepConnect();
  assert.equal(failed.changed, true);
  assert.equal(failed.intent, null);
  assert.equal(c.state.netState, 2);
  assert.equal(c.state.sel, 0);
  assert.equal(c.state.progressCount, undefined);
  assert.deepEqual(describeControls(c.state).map(ctrl => ctrl.id), ['network-opt-0', 'network-opt-1', 'cancel']);
  const page2Plan = planFor(c);
  assert.equal(page2Plan.ops.find(op => op.textId === 'net:2').text, getNetworkText(2));

  // Network_CheckConnTime 0x57954..0x579a4 (> 60,000 ms) fallback inside NetMenu_Render commitPaint.
  let renderClock = 1000;
  const timeoutCtrl = createNativeNetworkMenu({ packId: 1, now: () => renderClock });
  timeoutCtrl.pressKey('ok');
  timeoutCtrl.pressKey('ok');
  renderClock = 61000; // dt === 60,000: not yet > 0xea60
  timeoutCtrl.commitPaint(planFor(timeoutCtrl));
  assert.equal(timeoutCtrl.state.netState, 3);
  renderClock = 61001; // dt === 60,001 > 0xea60 -> Network_Error -> page 2
  timeoutCtrl.commitPaint(planFor(timeoutCtrl));
  assert.equal(timeoutCtrl.state.netState, 2);
  assert.equal(timeoutCtrl.state.sel, 0);

  // Packs 2-6 remain identical: immediate offline-result to page 2, stepConnect is a no-op.
  for (const packId of [2, 3, 4, 5, 6]) {
    const other = createNativeNetworkMenu({ packId, now: () => 1000 });
    other.pressKey('ok');
    const res = other.pressKey('ok');
    assert.equal(res.next.netState, 2);
    assert.equal(res.intent?.type, 'offline-result');
    assert.deepEqual(other.stepConnect(5000), { next: other.state, intent: null, changed: false });
  }
});

// NetMenu_Render (0x5881c / 0x589d4..0x589dc -> NetMenu_checkTouchPoint 0x58360..0x58370 ->
// Network_Rank_Use 0x57648 -> Network_Connect 0x57478 -> _midas_funcLibConnect 0x237c0..0x237d0)
// arms the 100 ms connect timer BEFORE drawing page 3. Async asset preparation inside
// paintRankingOverlay must not push the deadline/timeout to commitPaint completion time.
test('ROP1-B118 (S23-01): deferred touch Yes arms connect deadline and timeout from pre-paint Render start across async paintRankingOverlay', async () => {
  let now = 4900;
  let asyncPrepAdvanceMs = 0;
  let rejectNextLoad = false;
  let presents = 0;
  const notices = [];
  const receipts = [];
  const doc = menuDocument();
  const layer = doc.createElement('div');
  const sprites = new Map([['s/RCNO', stubSprites.rcno]]);
  const renderer = {
    font: { drawGlyph() {} },
    async loadImage() {
      if (asyncPrepAdvanceMs > 0) {
        const delta = asyncPrepAdvanceMs;
        asyncPrepAdvanceMs = 0;
        await Promise.resolve();
        now += delta;
      }
      if (rejectNextLoad) {
        rejectNextLoad = false;
        throw new Error('transient asset failure');
      }
      return { width: 8, height: 8 };
    },
    clear() {},
    drawSpriteParts() {},
    drawAnchored() {},
    drawRunText() {},
    ctx: { save() {}, restore() {}, fillRect() {} },
    present() { presents += 1; },
  };
  const host = hostContext(['openRankingOverlay', 'paintRankingOverlay'], {
    GAME_PACK: { id: 1 },
    screen: 'title',
    titleMenu: { state: { view: 'main' } },
    rankingOverlay: null,
    request: 7,
    gate: { isCurrent: tok => tok === 7 },
    nativeRankReadPending: false,
    localStorage: {},
    loadRank: () => null,
    gameTouchClock: () => now,
    createNativeNetworkMenu,
    mountNativeNetworkMenu,
    networkMenuPlan,
    prepareAndPaintNetwork,
    getNetworkText,
    getRtcm,
    sprites,
    childItems: () => Array.from({ length: 19 }, () => ({ url: 'stub.png', format: 'png' })),
    loadMenuImagesBounded: async (items, loader) => Promise.all(items.map(loader)),
    renderer,
    ensureRankingLayer: () => layer,
    document: doc,
    eventLogicalPoint: () => null,
    unlockAudio() {},
    closeExitOverlay() {},
    audioOwner: { stopBgm() {} },
    playingBgmKey: 'bgm:8',
    bgmPlayOk: true,
    lastPanelSig: null,
    syncChrome() {},
    ensureTrack() {},
    requestTitlePaint() {},
    focusTitleSelection() {},
    pushTerminalReceipt: r => receipts.push(r),
    createTerminalReceipt: x => x,
    notify: msg => notices.push(msg),
  });

  assert.equal(host.openRankingOverlay(), true);
  const { controller } = host.rankingOverlay;
  controller.pressKey('ok');
  assert.equal(controller.state.netState, 1);
  assert.equal(controller.state.sel, 0);

  // Touch Yes latched at t=4970; accepted Render starts at t=5000 and takes 100 ms async prep (ends at t=5100).
  now = 4970;
  controller.touch(90, 238);
  assert.equal(controller.state.netState, 1);

  now = 5000;
  asyncPrepAdvanceMs = 100;
  const paintedStatus = await host.paintRankingOverlay(7);
  assert.equal(paintedStatus, 'painted');
  assert.equal(now, 5100);
  assert.equal(presents, 1);
  assert.equal(controller.state.netState, 3);
  assert.equal(controller.state.progressCount, 2);
  assert.deepEqual(describeControls(controller.state).map(ctrl => ctrl.id), ['cancel']);

  // At t=5100 (100 ms after Render start 5000), (5100 + 10) > 5100 is already due -> page 2.
  const dueAt5100 = controller.stepConnect();
  assert.equal(dueAt5100.changed, true, '100 ms timer armed at Render start t=5000 must be due at t=5100 after 100 ms async paint');
  assert.equal(controller.state.netState, 2);
  assert.equal(controller.state.sel, 0);

  // Exact +90 waiting / +91 admission boundary when async prep takes 50 ms (start 5200 -> end 5250).
  now = 5180;
  controller.touch(90, 238);
  now = 5200;
  asyncPrepAdvanceMs = 50;
  assert.equal(await host.paintRankingOverlay(7), 'painted');
  assert.equal(now, 5250);
  assert.equal(controller.state.netState, 3);
  now = 5290;
  assert.equal(controller.stepConnect().changed, false, '5290 + 10 === 5300 still waits');
  assert.equal(controller.state.netState, 3);
  now = 5291;
  assert.equal(controller.stepConnect().changed, true, '5291 + 10 > 5300 transitions to retry page 2');
  assert.equal(controller.state.netState, 2);

  // Failed/uncommitted Render at t=6000 retains pendingTouch without locking in 6000, stale plans cannot
  // arm/commit, and accepted Render at t=7000..7100 anchors the >60,000 ms timeout to t=7000.
  now = 5970;
  controller.touch(90, 238);
  const staleBeforeInvalidate = planFor(controller);
  now = 6000;
  asyncPrepAdvanceMs = 20;
  rejectNextLoad = true;
  assert.equal(await host.paintRankingOverlay(7), 'failed');
  assert.equal(notices.length, 1);
  assert.equal(controller.state.netState, 2, 'failed paint does not consume pendingTouch');

  now = 7000;
  asyncPrepAdvanceMs = 100;
  assert.equal(await host.paintRankingOverlay(7), 'painted');
  assert.equal(now, 7100);
  assert.equal(controller.state.netState, 3);
  // Stale plan from before the accepted transition is rejected by revision guard.
  controller.commitPaint(staleBeforeInvalidate);
  assert.equal(controller.state.netState, 3);
  assert.equal(controller.state.progressCount, 2);

  // Network_CheckConnTime (> 60,000 ms) inside commitPaint uses Render start t=7000 (not 7100 or 6000).
  now = 67000; // 67000 - 7000 === 60000: equality keeps page 3
  assert.equal(await host.paintRankingOverlay(7), 'painted');
  assert.equal(controller.state.netState, 3);
  assert.equal(controller.state.progressCount, 4);

  now = 67001; // 67001 - 7000 === 60001 > 60000: times out to retry page 2
  assert.equal(await host.paintRankingOverlay(7), 'painted');
  assert.equal(controller.state.netState, 2);
  assert.equal(controller.state.sel, 0);
  assert.equal(host.rankingOverlay.painted, false);

  host.rankingOverlay.mount.unmount();
});
