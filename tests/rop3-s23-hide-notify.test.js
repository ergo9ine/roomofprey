/** S23-V02 — app hide dispatches NetMenu_HideNotify and cancels a pending rank.
 *
 *  Native rule (guest3.arm32, re-read for this test):
 *    onPauseApp @0x84e18 unconditionally branches to MainFrame_HideNotify
 *    @0x6e5f4, which calls the installed element hide callback
 *    (@0x6e61c-@0x6e620) BEFORE stopping the menu timer. NetMenu_SetElementFunc
 *    @0x80d10 installs NetMenu_HideNotify @0x80ccc: connType 4/5 return
 *    (@0x80ce0-@0x80ce8), the live _isConnect byte 0 returns (@0x80cf0-
 *    @0x80cfc), else Network_Error @0x7f740 runs: changeNetState(0,2)
 *    @0x7f754-@0x7f75c (state 23 for serverType 4 @0x7f76c) and Network_Close
 *    @0x7f768 -> @0x7f6c8 (disarm + flag 0).
 *
 *  The test drives the real front/net adapters and the deferred local service;
 *  the host route (src/app.js rop3OnAppHide) calls the same hideNotify.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { createPaperMachine } from '../src/render/rop3/menu.js';
import {
  createRoP3NetAdapter, createRoP3FrontAdapter, createRoP3SavesAdapter, createRoP3OfflineService,
} from '../src/ui/rop3/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(read('public/assets3/shell-records.json')));
const content = JSON.parse(read('public/assets3/content.json'));
const ENV = { paperMot: 0x11, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [120, 30], frameNo: 0, text: () => '' };

function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeWorld({ live = { playTimeMs: 0, clearCnt: 0, percent: 0, rankTimer: 600, rankFlag: 0 } } = {}) {
  const published = {};
  const publish = (k, v) => { published[k] = String(v); };
  const storage = fakeStorage();
  const queue = [];
  const paper = createPaperMachine({ inGame: () => false });
  const session = {
    frontPaper: () => paper,
    frontAudio: () => {},
    frontExit: () => {},
    frontCashBank: () => ({ ...saves.loadCashData(), itemSlots: [] }),
    frontRankLoad: () => {},
    frontRankLive: () => live,
    frontKgExists: () => false,
    frontMainSel: () => 4,
    frontResetMainFrame: () => {},
    netPurchaseBank: () => ({ itemSlots: front.cashBag() }),
  };
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish });
  const service = createRoP3OfflineService({ storage, defer: (fn) => queue.push(fn), now: () => new Date(2026, 9, 17) });
  const net = createRoP3NetAdapter({ publish, session }, { saves, service });
  net.mount();
  const front = createRoP3FrontAdapter({ publish, session, touch: () => layouts, content: () => content, now: () => 1_000_000 }, { net });
  front.mount();
  return { published, front, flush: () => { while (queue.length) queue.shift()(); } };
}

function toPendingRank(w) {
  w.front.open('comm', 1);
  w.front.handleKey(-5); // -> RankMain
  w.front.handleKey(-5); // row 0 -> connType 0, net state 0
  w.front.handleKey(-5); // 예 -> Network_Connect(0), state 1, flag 1
}

test('S23-V02 a pending rank request is cancelled by the app-hide notify', () => {
  const w = makeWorld();
  assert.equal(typeof w.front.hideNotify, 'function', 'the front adapter must expose the element hide callback');
  toPendingRank(w);
  assert.deepEqual([w.front.status().netState, w.front.status().pending, w.front.status().armed], [1, true, true]);
  assert.equal(w.front.hideNotify(), 'net-error');
  assert.deepEqual([w.front.status().netState, w.front.status().pending, w.front.status().armed], [2, false, false]);
  assert.equal(w.published.rop3NetHide, '2');
  w.flush(); // the deferred local success must be dropped, never reach state 3
  assert.equal(w.front.status().netState, 2);
  assert.equal(w.published.rop3NetDropped, '0');
  assert.notEqual(w.published.rop3NetRank, '0:0');
  // The state-2 error popup has NO cancel arm (NetMenu_KeyPressed @0x82fc8
  // ignores non-OK keys); OK runs KeyClear -> RankMain for connType 0.
  assert.equal(w.front.handleKey(-16), 'ignore');
  assert.equal(w.front.handleKey(-5), 'rankmain');
  assert.equal(w.front.status().surface, 'rankmain');
});

test('S23-V02 connType 4/5 and _isConnect==0 are exempt; a completed board is untouched', () => {
  const w = makeWorld();
  w.front.enterNet({ conn: 4, init: 0, state: 0 }); // SMS consent element
  assert.equal(w.front.status().connType, 4);
  assert.equal(w.front.hideNotify(), 'none');
  const w2 = makeWorld();
  w2.front.enterNet({ conn: 5, init: 0, state: 0 });
  assert.equal(w2.front.status().connType, 5);
  assert.equal(w2.front.hideNotify(), 'none');

  const done = makeWorld();
  toPendingRank(done);
  done.flush(); // success -> state 3, Network_Close clears flag
  assert.deepEqual([done.front.status().netState, done.front.status().pending, done.front.status().armed], [3, false, false]);
  assert.equal(done.front.hideNotify(), 'none');
  assert.equal(done.front.status().netState, 3);
});

test('S23-V02 a hide after the answer never rewrites the board frame', () => {
  const w = makeWorld();
  toPendingRank(w);
  w.front.hideNotify();
  // The hidden screen paints its native state-2 message on resume.
  const calls = w.front.frame().describe(ENV);
  assert.ok(calls.some((c) => c[0] === 'HF_DrawTextAnchorH2' && c[5] === 'T8:0'), 'state-2 error body T_NET 0');
});
