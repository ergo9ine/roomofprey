/** S23-02 — NetMenu_drawRankDetail's personal footer is unconditional.
 *
 *  Native rule (guest3.arm32, re-read for this test):
 *    NetMenu_drawRankDetail @0x810a8. The zero-to-three leaderboard loop
 *    @0x810c4-@0x81138 ends on EVERY path at HF_SetColor(0xd2cbbd)
 *    @0x8113c-@0x81140, Network_getRankNum(0) @0x81144-@0x81148 and the
 *    sprintf("%d%s") @0x81150-@0x81178. There is no zero-rank test: a local
 *    success answer with no played record draws 0위 and
 *      state 3 (rankType 0): 0% at (124,283) and 미해결 (T_NET 9) at (174,283);
 *      state 4 (rankType 1): 기록없음 (T_NET 10) at (142,283).
 *
 *  The test drives the committed production path: the front adapter opens
 *  CommMenu -> RankMain -> the NetMenu confirmation, the deferred local
 *  service answers the empty board, and the real net frame is described.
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
import { rop3NotebookText } from '../src/render/rop3/notebook.js';
import { ROP3_TEXT_BANKS } from '../src/resources/rop3/catalogs3.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(read('public/assets3/shell-records.json')));
const content = JSON.parse(read('public/assets3/content.json'));
const textOf = (tok) => rop3NotebookText(tok, { bankText: (b, id) => content.textBanks?.[ROP3_TEXT_BANKS[b]]?.entries?.[id] ?? null });
const LCD = { W: 240, H: 400, CX: 120, CY: 200 };
const ENV = { paperMot: 0x11, maxFrame: () => 3, lcd: LCD, gui16: [120, 30], frameNo: 0, text: textOf };

function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

/** Fresh browser profile: no played record on either board. */
function makeWorld() {
  const published = {};
  const publish = (k, v) => { published[k] = String(v); };
  const storage = fakeStorage();
  const queue = [];
  const paper = createPaperMachine({ inGame: () => false });
  const live = { playTimeMs: 0, clearCnt: 0, percent: 0, rankTimer: 600, rankFlag: 0 };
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
  return { front, flush: () => { while (queue.length) queue.shift()(); } };
}

const netCalls = (front) => front.frame().describe(ENV);
const findCall = (calls, name, ...prefix) => calls.find((c) => c[0] === name && prefix.every((v, i) => c[i + 1] === v));

test('S23-02 state 3: an empty local board still draws the native 0위 / 0% / 미해결 footer', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  w.front.handleKey(-5); // CommMenu -> RankMain (row 0)
  w.front.handleKey(-5); // RankMain row 0 -> connType 0, net state 0
  w.front.handleKey(-5); // 예 -> Network_Connect(0)
  assert.deepEqual([w.front.status().surface, w.front.status().netState], ['net', 1]);
  w.flush(); // deferred D1 answer: empty board, rankNum 0
  assert.equal(w.front.status().netState, 3);
  const calls = netCalls(w.front);
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 137), ['DM_FillRectRGB', 'BUF', 137, 282, 1, 13, 0xa29c94]);
  assert.deepEqual(findCall(calls, 'HF_DrawText', 'BUF', 35), ['HF_DrawText', 'BUF', 35, 283, 'S:0위']);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 124), ['HF_DrawTextAnchorH', 'BUF', 124, 283, 'S:0%', undefined, 2]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 174), ['HF_DrawTextAnchorH', 'BUF', 174, 283, 'T8:9', undefined, 1]);
});

test('S23-02 state 4: an empty 타임어택 board draws 0위 and 기록없음 at (81/142,283)', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  w.front.handleKey(-5); // -> RankMain
  w.front.handleKey(-1); // row 0 -> row 1 (타임어택)
  w.front.handleKey(-5); // RankMain row 1 -> connType 1, net state 0
  w.front.handleKey(-5); // 예 -> Network_Connect(0)
  w.flush(); // deferred D1 answer: empty board, rankNum 0, rankFlag 0
  assert.equal(w.front.status().netState, 4);
  const calls = netCalls(w.front);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 81), ['HF_DrawTextAnchorH', 'BUF', 81, 283, 'S:0위', undefined, 2]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 142), ['HF_DrawTextAnchorH', 'BUF', 142, 283, 'T8:10', undefined, 1]);
});
