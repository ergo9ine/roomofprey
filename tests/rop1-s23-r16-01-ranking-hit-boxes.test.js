/**
 * S23-01 (round 16) / Approved ROP1-B136 (S08-01): enforce strict upper bounds
 * (x < rx + w, y < ry + h) for Pack-1 ranking-menu Yes/No and cancel hit zones
 * in src/ui/native-network-menu.js and the live Pack-1 browser host (src/app.js ->
 * openRankingOverlay -> mountNativeNetworkMenu -> eventLogicalPoint ->
 * paintRankingOverlay -> returnMainPending / commitPaint / consumePaintIntent).
 *
 * Native ground truth (libroomofprey1.arm32):
 * - MainFrame_isPointInZone 0x4db3c..0x4db68: APK checks zx <= x <= zx + w and
 *   zy <= y <= zy + h (both upper edges inclusive).
 * - MainFrame_checkPointCancel 0x4dc94..0x4dce8: zone (lcdG[0x44] - 0x34,
 *   lcdG[0x48] - 0x20, 0x32, 0x1e) = (188, 368, 50, 30) -> nBASE_KeyPressed(-16).
 * - MainFrame_checkPointSelectTwo 0x4dda0..0x4de20: zone 1 (lcdG[0x4c] - 0x37,
 *   y, 0x37, 0x19) = (65, y, 55, 25) -> 0 (Yes), else zone 2 (lcdG[0x4c], y,
 *   0x37, 0x19) = (120, y, 55, 25) -> 1 (No), else -1.
 * - NetMenu_Render 0x587e8, 0x58808..0x5881c, 0x589d4..0x589dc: sets baseY =
 *   (_bInGame == 0) ? (lcdG[0x50] - 0x33) : (lcdG[0x50] - 0x55) = 149 (title)
 *   or 115 (in-game), and invokes NetMenu_checkTouchPoint(baseY) 0x582a0.
 * - NetMenu_checkTouchPoint 0x582a0..0x583b4:
 *   - mask 0x206 (pages 1, 2, 9): MainFrame_checkPointCancel (0x58320) first,
 *     then MainFrame_checkPointSelectTwo(baseY + 0x4d) (0x58338; y = 226 on
 *     title, 192 in-game); different option updates _iNetworkSel (0x58358),
 *     same option emits nBASE_KeyPressed(-5) (0x58364..0x58370).
 *   - mask 0x1c01 (pages 0, 10, 11, 12): MainFrame_PressAnyPointOK 0x4daf0 ->
 *     nBASE_KeyPressed(-5) across the whole canvas.
 *   - other pages (including connecting page 3): branches to 0x582c4 ->
 *     MainFrame_checkPointCancel (0x582dc).
 *
 * Approved ROP1-B136 (S08-01): Pack-1 menu hit zones use strict upper bounds
 * (x < rx + w, y < ry + h), so Yes is 65..119 x y..y+24, No is 120..174 x y..y+24
 * (shared column x=120 goes to No), and cancel is 188..237 x 368..397. Packs 2-6
 * retain their existing inclusive upper bounds and immediate offline-result flow.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NETWORK_CANCEL_RECT,
  NETWORK_OPTION_RECTS,
  createNativeNetworkMenu,
  networkOptionRectsForPack,
  optionIdAtPoint,
  pointInRect,
} from '../src/ui/native-network-menu.js';
import { followupBrowser, downWhenIdle } from './helpers/s08-followup-browser.js';

const browserProbe = `
  globalThis.s23R1601 = (() => {
    const transitions = [];
    let lastSig = null;
    const record = () => {
      const open = rankingOverlay !== null;
      const netState = rankingOverlay?.controller?.state?.netState ?? null;
      const sig = JSON.stringify({ open, netState });
      if (sig !== lastSig) {
        lastSig = sig;
        transitions.push({ open, netState });
      }
    };
    const obs = new globalThis.MutationObserver(() => record());
    obs.observe(globalThis.document.documentElement, { childList: true, subtree: true, attributes: true });
    const tick = () => {
      record();
      globalThis.requestAnimationFrame(tick);
    };
    globalThis.requestAnimationFrame(tick);
    return {
      clearTransitions: () => {
        transitions.length = 0;
        lastSig = null;
        record();
      },
      state: () => {
        record();
        const networkReceipts = lastTerminalReceipts.filter(r => r?.family === 'network');
        const lastReceipt = networkReceipts.at(-1) ?? null;
        return {
          screen,
          frame: gameFrame,
          busy: globalThis.s08Menus.state().busy,
          titleView: titleMenu?.state?.view ?? null,
          mainSelected: titleMenu?.state?.mainSelected ?? null,
          playingBgmKey,
          rankingOpen: rankingOverlay !== null,
          painted: rankingOverlay?.painted ?? false,
          netState: rankingOverlay?.controller?.state?.netState ?? null,
          sel: rankingOverlay?.controller?.state?.sel ?? null,
          lastReceiptNetState: lastReceipt?.pending?.netState ?? null,
          networkReceiptPages: networkReceipts.map(r => r.pending?.netState),
          transitions: transitions.slice(),
        };
      },
    };
  })();
`;

async function tapLogical(page, lx, ly, pointerId) {
  const client = await page.evaluate(({ lx, ly }) => {
    const canvas = globalThis.document.querySelector('canvas');
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + ((lx + 0.5) * rect.width) / 240,
      y: rect.top + ((ly + 0.5) * rect.height) / 400,
    };
  }, { lx, ly });
  const pressed = await downWhenIdle(page, client.x, client.y, pointerId);
  assert.deepEqual(pressed.point, { x: lx, y: ly });
  await page.waitForFunction((startFrame) => {
    const st = globalThis.s23R1601.state();
    return st.frame !== startFrame && !st.busy;
  }, pressed.state.frame);
  const releaseFrame = await page.evaluate(({ x, y, id }) => {
    const frame = globalThis.s23R1601.state().frame;
    globalThis.s08Menus.release(x, y, id);
    return frame;
  }, { x: client.x, y: client.y, id: pointerId });
  await page.waitForFunction((startFrame) => {
    const st = globalThis.s23R1601.state();
    return st.frame !== startFrame && !st.busy;
  }, releaseFrame);
  return page.evaluate(() => globalThis.s23R1601.state());
}

async function waitForRankingPage(page, expectedNetState) {
  await page.waitForFunction((target) => {
    const st = globalThis.s23R1601.state();
    return st.rankingOpen && st.netState === target && st.painted
      && st.lastReceiptNetState === target && !st.busy;
  }, expectedNetState);
  return page.evaluate(() => globalThis.s23R1601.state());
}

async function waitForTitleMain(page) {
  await page.waitForFunction(() => {
    const st = globalThis.s23R1601.state();
    return !st.rankingOpen && st.titleView === 'main' && st.mainSelected === 3
      && st.playingBgmKey === 'bgm:8' && !st.busy;
  });
  return page.evaluate(() => globalThis.s23R1601.state());
}

test('S23-01 / Approved ROP1-B136: live Pack-1 ranking host enforces strict upper bounds on Yes/No and cancel while preserving selection, confirm, and offline retry flow', async () => {
  const externalRequests = [];
  await followupBrowser(async (page, errors) => {
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (url.hostname !== 's08.test') externalRequests.push(req.url());
    });

    let pid = 201;

    // 1. Dismiss splash to 5-row MenuFrame main menu.
    await tapLogical(page, 200, 350, pid++);
    await page.waitForFunction(() => {
      const st = globalThis.s23R1601.state();
      return st.titleView === 'main' && !st.busy;
    });

    // 2. Select and open main row 3 (순위보기, [0, 210, 240, 30]): first entry paints page 5 -> summary page 0.
    let st = await tapLogical(page, 120, 225, pid++);
    assert.equal(st.mainSelected, 3);
    assert.equal(st.rankingOpen, false);

    await tapLogical(page, 120, 225, pid++);
    st = await waitForRankingPage(page, 0);
    assert.equal(st.playingBgmKey, 'stop');
    assert.ok(st.networkReceiptPages.includes(5), 'initial ranking open runs local-read page 5 before page 0');

    // 3. Page 0 uses MainFrame_PressAnyPointOK (0x4daf0, mask 0x1c01), not a zone:
    // (238, 398) still advances summary page 0 -> consent page 1 (sel=0).
    await tapLogical(page, 238, 398, pid++);
    st = await waitForRankingPage(page, 1);
    assert.equal(st.sel, 0);

    // 4. Consent page 1 strict upper bounds:
    // Old APK inclusive outer corners (175, 251) and (238, 398) and bottom edge y=251 now miss.
    st = await tapLogical(page, 175, 251, pid++);
    assert.equal(st.rankingOpen, true);
    assert.equal(st.netState, 1);
    assert.equal(st.sel, 0, '(175, 251) must miss No under strict upper bounds');

    st = await tapLogical(page, 238, 398, pid++);
    assert.equal(st.rankingOpen, true, '(238, 398) must miss cancel under strict upper bounds');
    assert.equal(st.netState, 1);
    assert.equal(st.sel, 0);
    assert.equal(st.playingBgmKey, 'stop');

    st = await tapLogical(page, 90, 251, pid++);
    assert.equal(st.netState, 1, '(90, 251) must miss Yes bottom edge');
    assert.equal(st.sel, 0);

    // Shared x=120 edge belongs to option 1 (No), selecting No without confirming Yes.
    st = await tapLogical(page, 120, 226, pid++);
    assert.equal(st.rankingOpen, true);
    assert.equal(st.netState, 1, 'shared x=120 must not confirm Yes into connecting page 3');
    assert.equal(st.sel, 1, 'shared x=120 selects option 1 (No)');

    // Last interior corner (119, 250) of Yes ([65, 226, 55, 25]) selects Yes (sel=0).
    st = await tapLogical(page, 119, 250, pid++);
    assert.equal(st.netState, 1);
    assert.equal(st.sel, 0, '(119, 250) selects option 0 (Yes)');

    // Last interior corner (174, 250) of No ([120, 226, 55, 25]) selects No, then second tap confirms No -> main.
    st = await tapLogical(page, 174, 250, pid++);
    assert.equal(st.netState, 1);
    assert.equal(st.sel, 1, '(174, 250) still hits option 1 (No)');

    await tapLogical(page, 174, 250, pid++);
    st = await waitForTitleMain(page);
    assert.equal(st.mainSelected, 3);
    assert.equal(st.playingBgmKey, 'bgm:8');

    // 5. Re-open ranking from focused main row 3 -> summary page 0 -> consent page 1 ->
    // last interior cancel pixel (237, 397) returns to main row 3 with BGM 8.
    await tapLogical(page, 120, 225, pid++);
    await waitForRankingPage(page, 0);
    await tapLogical(page, 120, 200, pid++);
    await waitForRankingPage(page, 1);

    await tapLogical(page, 237, 397, pid++);
    st = await waitForTitleMain(page);
    assert.equal(st.mainSelected, 3);
    assert.equal(st.playingBgmKey, 'bgm:8');

    // 6. Offline ranking flow unchanged: confirm Yes at (119, 250) -> connecting page 3 ->
    // 100 ms offline failure reaches retry page 2, where strict bounds also govern Yes/No/cancel.
    await tapLogical(page, 120, 225, pid++);
    await waitForRankingPage(page, 0);
    await tapLogical(page, 120, 200, pid++);
    await waitForRankingPage(page, 1);

    await page.evaluate(() => globalThis.s23R1601.clearTransitions());
    await tapLogical(page, 119, 250, pid++);
    st = await waitForRankingPage(page, 2);
    assert.equal(st.sel, 0);
    assert.deepEqual(
      st.transitions.map(entry => entry.netState),
      [1, 3, 2],
      'Yes confirm still transitions 1 -> connecting 3 -> offline retry 2',
    );

    st = await tapLogical(page, 175, 251, pid++);
    assert.equal(st.netState, 2);
    assert.equal(st.sel, 0, 'retry page 2 also rejects (175, 251)');

    st = await tapLogical(page, 238, 398, pid++);
    assert.equal(st.rankingOpen, true, 'retry page 2 also rejects (238, 398)');
    assert.equal(st.netState, 2);

    st = await tapLogical(page, 120, 250, pid++);
    assert.equal(st.netState, 2);
    assert.equal(st.sel, 1, 'retry page 2 shared x=120 / y=250 selects No');

    await tapLogical(page, 237, 397, pid++);
    await waitForTitleMain(page);

    assert.deepEqual(externalRequests, []);
    assert.deepEqual(errors, []);
  }, { width: 360, height: 600, dpr: 1, extraProbe: browserProbe });
});

test('S23-01 / Approved ROP1-B136: ranking hit-box helpers, deferred preview/return inspection, in-game row, and Packs 2-6 isolation', () => {
  // Pack-1 strict upper bounds on NETWORK_OPTION_RECTS and NETWORK_CANCEL_RECT.
  assert.equal(pointInRect(119, 250, NETWORK_OPTION_RECTS[0]), true);
  assert.equal(pointInRect(120, 226, NETWORK_OPTION_RECTS[0]), false);
  assert.equal(pointInRect(90, 251, NETWORK_OPTION_RECTS[0]), false);
  assert.equal(pointInRect(120, 226, NETWORK_OPTION_RECTS[1]), true);
  assert.equal(pointInRect(174, 250, NETWORK_OPTION_RECTS[1]), true);
  assert.equal(pointInRect(175, 251, NETWORK_OPTION_RECTS[1]), false);
  assert.equal(pointInRect(237, 397, NETWORK_CANCEL_RECT), true);
  assert.equal(pointInRect(238, 368, NETWORK_CANCEL_RECT), false);
  assert.equal(pointInRect(188, 398, NETWORK_CANCEL_RECT), false);
  assert.equal(pointInRect(238, 398, NETWORK_CANCEL_RECT), false);

  assert.equal(optionIdAtPoint(119, 226), 0);
  assert.equal(optionIdAtPoint(120, 226), 1);
  assert.equal(optionIdAtPoint(174, 250), 1);
  assert.equal(optionIdAtPoint(175, 250), null);
  assert.equal(optionIdAtPoint(174, 251), null);
  assert.equal(optionIdAtPoint(175, 251), null);

  // Deferred Pack-1 controller: paintState and returnMainPending honor strict upper bounds
  // on pages 1, 2, and connecting page 3.
  const deferred = createNativeNetworkMenu({ packId: 1, deferTouch: true, now: () => 1000 });
  deferred.pressKey('ok'); // page 1, sel 0
  deferred.touch(238, 398);
  assert.equal(deferred.returnMainPending, false);
  assert.equal(deferred.paintState.netState, 1);
  deferred.commitPaint(deferred.paintIdentity());
  assert.equal(deferred.consumePaintIntent(), null);
  assert.equal(deferred.state.netState, 1);

  deferred.touch(120, 226);
  assert.equal(deferred.paintState.netState, 1);
  assert.equal(deferred.paintState.sel, 1);
  assert.equal(deferred.returnMainPending, false);
  deferred.commitPaint(deferred.paintIdentity());
  assert.equal(deferred.state.sel, 1);

  deferred.touch(175, 251);
  assert.equal(deferred.returnMainPending, false);
  deferred.commitPaint(deferred.paintIdentity());
  assert.equal(deferred.consumePaintIntent(), null);

  deferred.touch(174, 250);
  assert.equal(deferred.returnMainPending, true);
  deferred.commitPaint(deferred.paintIdentity());
  assert.equal(deferred.consumePaintIntent()?.type, 'return-main');

  // Connecting page 3 cancel check (NetMenu_checkTouchPoint 0x582c4..0x582dc):
  // (238, 398) misses while (237, 397) sets returnMainPending and emits return-main.
  const connecting = createNativeNetworkMenu({ packId: 1, deferTouch: true, now: () => 2000 });
  connecting.pressKey('ok');
  connecting.pressKey('ok');
  assert.equal(connecting.state.netState, 3);
  connecting.touch(238, 398);
  assert.equal(connecting.returnMainPending, false);
  connecting.commitPaint(connecting.paintIdentity());
  assert.equal(connecting.consumePaintIntent(), null);
  assert.equal(connecting.state.netState, 3);

  connecting.touch(237, 397);
  assert.equal(connecting.returnMainPending, true);
  connecting.commitPaint(connecting.paintIdentity());
  assert.equal(connecting.consumePaintIntent()?.type, 'return-main');

  // In-game Pack-1 row ([65|120, 192, 55, 25] from baseY=115 + 0x4d): y=216 hits, y=217 misses.
  const inGameRects = networkOptionRectsForPack(1, 1, true);
  assert.equal(optionIdAtPoint(119, 216, inGameRects, 1), 0);
  assert.equal(optionIdAtPoint(120, 216, inGameRects, 1), 1);
  assert.equal(optionIdAtPoint(174, 216, inGameRects, 1), 1);
  assert.equal(optionIdAtPoint(174, 217, inGameRects, 1), null);
  assert.equal(optionIdAtPoint(175, 216, inGameRects, 1), null);

  const inGameCtrl = createNativeNetworkMenu({ packId: 1, inGame: true });
  inGameCtrl.pressKey('ok');
  assert.equal(inGameCtrl.touch(175, 217).changed, false);
  assert.equal(inGameCtrl.touch(120, 216).changed, true);
  assert.equal(inGameCtrl.state.sel, 1);

  // Packs 2-6 remain completely identical: inclusive upper bounds and immediate offline-result.
  for (const packId of [2, 3, 4, 5, 6]) {
    const rects = networkOptionRectsForPack(1, packId, false);
    assert.equal(optionIdAtPoint(120, 226, rects, packId), 0);
    assert.equal(optionIdAtPoint(175, 251, rects, packId), 1);
    assert.equal(pointInRect(238, 398, NETWORK_CANCEL_RECT, packId), true);

    const other = createNativeNetworkMenu({ packId });
    assert.equal(other.touch(238, 398).intent?.type, 'return-main');
    other.pressKey('ok');
    assert.equal(other.touch(175, 251).changed, true);
    assert.equal(other.state.sel, 1);
    const yesConfirm = other.touch(120, 226);
    assert.equal(yesConfirm.changed, true);
    assert.equal(other.state.sel, 0);
    const retry = other.touch(120, 251);
    assert.equal(retry.next.netState, 2);
    assert.equal(retry.intent?.type, 'offline-result');
  }
});
