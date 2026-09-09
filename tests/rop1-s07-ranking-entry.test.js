import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { hostContext, settle } from './helpers/s07-host.js';

function host(packId) {
  const pages = [], layer = { querySelector() { return null; } };
  const c = hostContext(['openRankingOverlay', 'frameLoop', 'nextTickAnchor'], {
    GAME_PACK: { id: packId }, screen: 'title', titleMenu: { state: { view: 'main' } },
    rankingOverlay: null, exitOverlay: null, request: 7, appHidden: false,
    gate: { isCurrent: () => true }, nativeRankReadPending: true,
    localStorage: {}, loadRank: () => null, createNativeNetworkMenu,
    ensureRankingLayer: () => layer, mountNativeNetworkMenu: () => ({}), document: {},
    closeExitOverlay() {}, audioOwner: { stopBgm() {} }, playingBgmKey: null, bgmPlayOk: false,
    lastPanelSig: null, syncChrome() {}, notify(message) { throw Error(message); },
    lastTick: 1000, gameFrame: 12, TITLE_CADENCE_MS: 50, titleMount: null,
    requestAnimationFrame() {}, processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {}, gameTouchClock: () => c.now,
    now: 1000, reportError(error) { throw error; },
    Date: { now: () => c.now },
    paintRankingOverlay() {
      const controller = c.rankingOverlay.controller;
      pages.push(controller.state.netState);
      controller.commitPaint({ ...controller.paintIdentity(), netState: controller.state.netState });
      return Promise.resolve('painted');
    },
  });
  return { c, pages };
}

// NetMenu_OnMsgOpen 0x586f8..0x58790 only installs state/callbacks/PointXY.
// NetMenu_Render 0x58bd4..0x58be4 -> 0x5935c calls Network_RankMenuEnter
// 0x573a8..0x573cc, changes state5 to0 and finishes the loading frame.
// Approved ROP1-B133 (S21-V01): period-50 title ranking waits for deadline (1050, then 1100), not deadline-9.
test('S07-04/B133: pack1 ranking keeps local loading for its first scheduled Render', async () => {
  const { c, pages } = host(1);
  c.openRankingOverlay();
  assert.deepEqual(pages, [], 'opening the owner is not a Render');
  assert.equal(c.rankingOverlay.controller.state.netState, 5);
  c.now = 1041; c.frameLoop(c.now); await settle();
  assert.deepEqual(pages, [], 'B133: deadline-9 waits');
  c.now = 1050; c.frameLoop(c.now); await settle();
  assert.deepEqual(pages, [5]);
  assert.equal(c.rankingOverlay.controller.state.netState, 0);
  c.now = 1100; c.frameLoop(c.now); await settle();
  assert.deepEqual(pages, [5, 0]);
});

test('S07-04: pack2 keeps its immediate ranking entry paint', () => {
  const { c, pages } = host(2);
  c.openRankingOverlay();
  assert.deepEqual(pages, [0]);
});
