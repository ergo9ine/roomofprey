/** GAME-PACK 3 (RoP3) front-surface host adapter proofs (SB-19, node only).
 *
 *  Drives createRoP3FrontAdapter + createRoP3NetAdapter + the D1 local
 *  offline service end to end against the decoded td/T_D_MM pages and the
 *  staged content banks. Every expectation is native-derived (addresses
 *  in the test titles); the session seams are recorded, never faked into
 *  adapter internals.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { createPaperMachine } from '../src/render/rop3/menu.js';
import {
  createRoP3TitleAdapter, createRoP3NetAdapter, createRoP3FrontAdapter,
  createRoP3SavesAdapter, createRoP3OfflineService,
} from '../src/ui/rop3/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(read('public/assets3/shell-records.json')));
const content = JSON.parse(read('public/assets3/content.json'));

function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeWorld({ live = { playTimeMs: 0, clearCnt: 0, percent: 0, rankTimer: 600, rankFlag: 0 }, kg = false, mainSel0 = 4, drop = false } = {}) {
  const published = {};
  const publish = (k, v) => { published[k] = String(v); };
  const calls = [];
  const paper = createPaperMachine({ inGame: () => false });
  const storage = fakeStorage();
  let nowMs = 1_000_000;
  let mainSel = mainSel0;
  const session = {
    frontPaper: () => paper,
    frontAudio: (kind) => calls.push(['audio', kind]),
    frontExit: (to, arg) => calls.push(['exit', to, arg]),
    frontCashBank: () => ({ ...saves.loadCashData(), itemSlots: [] }),
    frontRankLoad: () => calls.push(['rankLoad']),
    frontRankLive: () => live,
    frontKgExists: () => kg,
    frontMainSel: () => mainSel,
    frontResetMainFrame: () => calls.push(['resetMainFrame']),
    netPurchaseBank: () => ({ itemSlots: front.cashBag() }),
  };
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish });
  const queue = [];
  const service = createRoP3OfflineService({
    storage,
    defer: drop ? () => {} : (fn) => queue.push(fn),
    now: () => new Date(2026, 9, 17),
  });
  const net = createRoP3NetAdapter({ publish, session }, { saves, service });
  net.mount();
  const front = createRoP3FrontAdapter(
    { publish, session, touch: () => layouts, content: () => content, now: () => nowMs },
    { net },
  );
  const flush = () => { while (queue.length) queue.shift()(); };
  return {
    published, calls, paper, saves, service, net, front, flush,
    advance: (ms) => { nowMs += ms; },
    setMainSel: (v) => { mainSel = v; },
    setKg: (v) => { kg = v; },
    setLive: (v) => { live = v; },
  };
}

/** NetMenu_Render's frame: the DSP timeout is applied inside the render
 *  (Network_checkConnTime @0x81b7c inside the state-34 draw), so tests that
 *  expect the timed-out state must run the describe step, not only frame(). */
const NET_ENV = { paperMot: 0x11, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [120, 30], frameNo: 0, text: () => '' };
function renderNet(w) {
  const plan = w.front.frame();
  if (plan) plan.describe(NET_ENV);
  return plan;
}

function toRankState0(w) {
  w.front.open('comm', 1);
  w.front.handleKey(-5); // -> rankmain
  w.front.handleKey(-5); // -> net state 0
}

test('1. Comm -> Rank -> board -> back (@0x701c0/@0x70044/@0x6f898/@0x825f4/@0x82f14/@0x7fa1c/@0x82efc/@0x71524)', () => {
  const w = makeWorld();
  w.front.mount();
  assert.equal(w.published.rop3Front, 'closed');
  assert.equal(w.front.status().mounted, true);
  const bare = createRoP3FrontAdapter({ publish: () => {}, session: {} }, { net: null });
  assert.throws(() => bare.open('comm', 1), /open before mount/);

  w.front.open('comm', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  assert.ok(w.calls.some((c) => c[0] === 'audio' && c[1] === 'release'));
  assert.equal(w.front.status().page, 0x2c);
  w.front.handleKey(-5);
  assert.equal(w.front.status().surface, 'rankmain');
  assert.ok(w.calls.some((c) => c[0] === 'rankLoad'), 'full arm loads KGameData');
  const releasesBefore = w.calls.filter((c) => c[0] === 'audio' && c[1] === 'release').length;
  w.front.handleKey(-5);
  let st = w.front.status();
  assert.deepEqual([st.surface, st.netState, st.connType, st.page, st.menuSel], ['net', 0, 0, 0x1e, 1]);
  assert.equal(w.paper.paperMot, 0x11);
  assert.ok(w.calls.filter((c) => c[0] === 'audio' && c[1] === 'release').length > releasesBefore, 'SetElementFunc releases the BGM');
  w.front.handleKey(-5); // menuSel 1 = 예 -> Connect(0)
  st = w.front.status();
  assert.deepEqual([st.netState, st.pending, st.armed], [1, true, true]);
  assert.equal(w.paper.paperMot, 0x12);
  assert.ok(w.calls.some((c) => c[0] === 'resetMainFrame'));
  w.flush();
  st = w.front.status();
  assert.deepEqual([st.netState, st.armed, st.pending], [3, false, false]);
  assert.equal(w.net.globals.rankCount, 0);
  assert.equal(w.net.globals.records[0].rankNum, 0);
  w.front.handleKey(-5); // state 3: only cancel acts
  assert.equal(w.front.status().netState, 3);
  w.front.handleKey(-16);
  assert.equal(w.front.status().surface, 'rankmain');
  w.front.handleKey(-16);
  assert.equal(w.front.status().surface, 'comm');
  w.front.handleKey(-16);
  assert.deepEqual(w.calls.slice(-2), [['audio', 'restore'], ['exit', 'mainmenu', 0]]);
  assert.equal(w.front.status().surface, null);
});

test('2. Played record: one board entry, records[0] is my row (@0x7fb98, D1)', () => {
  const w = makeWorld({ live: { playTimeMs: 3661000, clearCnt: 1, percent: 55, rankTimer: 600, rankFlag: 0 } });
  w.front.mount();
  toRankState0(w);
  w.front.handleKey(-5);
  w.flush();
  assert.equal(w.front.status().netState, 3);
  assert.equal(w.net.globals.rankCount, 1);
  assert.deepEqual(w.net.globals.records[0], { rankNum: 1, playTime: 3661, percent: 55, clearCnt: 1, phone: '', timer: 600 });
  assert.deepEqual(w.net.globals.records[1], { rankNum: 1, playTime: 3661, percent: 55, clearCnt: 1, phone: '', timer: 600 });
  // second submission (clearCnt 3 -> playTime 359999) replaces the entry
  w.setLive({ playTimeMs: 3661000, clearCnt: 3, percent: 55, rankTimer: 600, rankFlag: 0 });
  w.front.handleKey(-16); // -> rankmain
  w.front.handleKey(-5); // -> net state 0
  w.front.handleKey(-5); // -> connect
  w.flush();
  assert.equal(w.service.rankingStore.read(0).length, 1);
  assert.equal(w.net.globals.records[0].playTime, 359999);
});

test('3. Timeout -> Error state 2; cancel dead, OK clears to RankMain (@0x7fca0/@0x7f740/@0x82fc8/@0x82d00)', () => {
  const w = makeWorld();
  w.front.mount();
  toRankState0(w);
  w.front.handleKey(-5);
  assert.equal(w.front.status().netState, 1);
  w.advance(50000);
  renderNet(w);
  assert.equal(w.front.status().netState, 1, '50,000 ms is still armed');
  w.advance(1);
  renderNet(w);
  assert.deepEqual([w.front.status().netState, w.front.status().armed], [2, false]);
  w.flush(); // the late local answer is dropped by the accept gate
  assert.equal(w.published.rop3NetDropped, '0');
  assert.equal(w.front.status().netState, 2);
  w.front.handleKey(-16); // no cancel arm in state 2
  assert.equal(w.front.status().netState, 2);
  w.front.handleKey(-5); // KeyClear ct 0 -> RankMain
  assert.equal(w.front.status().surface, 'rankmain');
});

test('4. Cash purchase row 0: 9/10/11 -> Connect(1) -> grant + saveType(1) -> 12 (@0x7025c/@0x7f9d4/@0x4f1a4/@0x83150)', () => {
  const w = makeWorld({ mainSel0: 0 });
  w.front.mount();
  w.front.open('cash', 1);
  assert.deepEqual([w.paper.paperMot, w.front.status().page], [0x11, 0x20]);
  w.front.handleKey(-5);
  let st = w.front.status();
  assert.deepEqual([st.surface, st.netState, st.connType, st.page], ['net', 9, 2, 0x21]);
  w.front.handleKey(-5);
  assert.deepEqual([w.front.status().netState, w.front.status().page], [10, 0x22]);
  w.front.handleKey(-5);
  assert.deepEqual([w.front.status().netState, w.front.status().page], [11, 0x23]);
  w.front.handleKey(-5);
  assert.equal(w.front.status().netState, 1);
  w.flush();
  assert.equal(w.front.status().netState, 12);
  assert.deepEqual(w.saves.loadCashData().cash, [1, 0, 0, 0, 2]);
  assert.deepEqual(w.saves.loadCashData().collItem, [0, 0, 0, 0]);
  w.front.handleKey(-5); // sel 0 <= 2 -> back to CashMain (bank reloaded)
  assert.equal(w.front.status().surface, 'cash');
  w.front.handleKey(-16); // main cursor 0 -> StartMenu_OnMsgOpen(0) @0x702f8
  assert.deepEqual(w.calls.at(-1), ['exit', 'startmenu', 0]);
});

test('5. Cash row 3: bundle grant, state 13 second card (@0x82138/@0x82288)', () => {
  const w = makeWorld({ mainSel0: 4 });
  w.front.mount();
  w.front.open('cash', 1);
  w.front.handleKey(-2); w.front.handleKey(-2); w.front.handleKey(-2); // cursor -> row 3
  w.front.handleKey(-5); // 9
  w.front.handleKey(-5); // 10
  w.front.handleKey(-5); // 11
  w.front.handleKey(-5); // connect
  w.flush();
  assert.equal(w.front.status().netState, 12);
  assert.deepEqual(w.saves.loadCashData().cash, [0, 1, 1, 1, 2]);
  assert.deepEqual(w.saves.loadCashData().collItem, [1, 1, 0, 0]);
  w.front.handleKey(-5); // sel 3 > 2 -> state 13
  assert.equal(w.front.status().netState, 13);
  w.front.handleKey(-5); // state 13 sel 3 -> goCashMenu
  assert.equal(w.front.status().surface, 'cash');
});

function buyToConnecting(w) {
  w.front.open('cash', 1);
  w.front.handleKey(-5); // 9
  w.front.handleKey(-5); // 10
  w.front.handleKey(-5); // 11
  w.front.handleKey(-5); // Connect(1) -> state 1
}

test('6. [R#15] A late purchase is still granted, like MTX_Result_CB (@0x7fefc/@0x9ab5c/@0x7f9d4/@0x7fa10)', () => {
  const w = makeWorld({ mainSel0: 0 });
  w.front.mount();
  buyToConnecting(w);
  assert.equal(w.front.status().netState, 1);
  w.advance(50001);
  renderNet(w);
  assert.deepEqual([w.front.status().netState, w.front.status().armed], [2, false], 'Network_Error ran');
  w.flush(); // the MTX callback outlives the timeout: no accept gate for kind 1
  assert.deepEqual(w.saves.loadCashData().cash, [1, 0, 0, 0, 2]);
  assert.deepEqual([w.front.status().netState, w.front.status().surface], [12, 'net']);
  assert.equal(w.published.rop3NetDropped, undefined);

  // kind 0 keeps the gate under the same timing
  const w2 = makeWorld();
  w2.front.mount();
  toRankState0(w2);
  w2.front.handleKey(-5);
  w2.advance(50001);
  renderNet(w2);
  assert.equal(w2.front.status().netState, 2);
  w2.flush();
  assert.equal(w2.published.rop3NetDropped, '0');
  assert.equal(w2.front.status().netState, 2);

  // front closed: grant + persist only, publish rop3NetLate, never re-open
  const w3 = makeWorld({ mainSel0: 0 });
  w3.front.mount();
  buyToConnecting(w3);
  w3.advance(50001);
  renderNet(w3); // state 2
  w3.front.handleKey(-5); // ct 2 -> goCashMenu @0x82fc8
  assert.equal(w3.front.status().surface, 'cash');
  w3.front.handleKey(-16); // -> exit('startmenu', 0)
  assert.equal(w3.front.status().surface, null);
  w3.flush();
  assert.deepEqual(w3.saves.loadCashData().cash, [1, 0, 0, 0, 2]);
  assert.equal(w3.published.rop3NetLate, '12');
  assert.equal(w3.front.status().surface, null);
});

test('7. DSP from options: no local answer, 50 s -> state 43 (@0x55798/@0x83234/@0x8332c/@0x7fcec)', () => {
  const w = makeWorld();
  w.front.mount();
  w.front.enterNet({ conn: 7, init: 1, state: 0x1e });
  let st = w.front.status();
  assert.deepEqual([st.netState, st.page, st.connType], [30, 0x2d, 7]);
  w.front.handleKey(-5); // kg false -> 32
  assert.equal(w.front.status().netState, 32);
  w.front.handleKey(-5);
  assert.deepEqual(w.calls.at(-1), ['exit', 'mainmenu', 1]);
  w.setKg(true);
  w.front.enterNet({ conn: 7, init: 1, state: 0x1e });
  w.front.handleKey(-5); // 31
  assert.equal(w.front.status().netState, 31);
  w.front.handleKey(-5); // 33
  assert.equal(w.front.status().netState, 33);
  w.front.handleKey(-5); // 34 + DSP_Connect arms the timer
  st = w.front.status();
  assert.deepEqual([st.netState, st.armed], [34, true]);
  w.advance(50001);
  renderNet(w);
  st = w.front.status();
  assert.deepEqual([st.netState, st.armed], [43, false]);
  w.front.handleKey(-5);
  assert.deepEqual(w.calls.at(-1), ['exit', 'mainmenu', 1]);
  w.front.enterNet({ conn: 7, init: 1, state: 0x1e });
  w.front.handleKey(-16); // dspClear -> OptMainMenu(0)
  assert.deepEqual(w.calls.at(-1), ['exit', 'optmain', 0]);
});

test('8. Survey: local date, state 5, grid moves, back (@0x713fc/@0x7f77c/@0x82308/@0x83018)', () => {
  const w = makeWorld();
  w.front.mount();
  w.front.open('surveymain', 1);
  assert.ok(w.calls.some((c) => c[0] === 'audio' && c[1] === 'release'));
  w.front.handleKey(-5); // 예 -> changeNetState(1,1), connType 6, Connect(5)
  let st = w.front.status();
  assert.deepEqual([st.netState, st.connType], [1, 6]);
  w.flush();
  st = w.front.status();
  assert.deepEqual([st.netState, st.page], [5, 0x26]);
  assert.equal(w.net.globals.surveyA, 2026);
  assert.equal(w.net.globals.surveyB, 10);
  w.front.handleKey(-5); // answer 5: nothing opens
  assert.equal(w.front.status().netState, 5);
  const cursorAt = () => {
    const calls = w.front.frame().describe({ paperMot: 0x11, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [120, 30], frameNo: 0, text: () => '' });
    const b = calls.find((c) => c[0] === 'Constant_drawBorderRect');
    return [b[1], b[2]];
  };
  w.front.handleKey(-4); // surveyRow 0 -> 1 (cell x 102, y 177)
  assert.deepEqual(cursorAt(), [102, 177]);
  w.front.handleKey(-2); // surveyRow 1 -> 4 (cell x 102, y 205)
  assert.deepEqual(cursorAt(), [102, 205]);
  w.front.handleKey(-16);
  assert.deepEqual(w.calls.slice(-2), [['audio', 'restore'], ['exit', 'mainmenu', 0]]);
});

test('9. Touch gates: paper-moving, row cursor model, NetMenu 예 zone (@0x70a20/@0x81828/@0x6fdd0)', () => {
  const w = makeWorld();
  w.front.mount();
  w.front.open('comm', 1);
  assert.equal(w.front.handlePointer(120, 245), 'paper-moving'); // latched, Render @0x70848 returned early
  w.paper.drawPaper(1, () => 0); // cell 1 > max 0 -> settle 0xf -> 0x11
  assert.equal(w.paper.paperMot, 0x11);
  assert.equal(w.front.handlePointer(120, 245), 'touch-dropped', 'MainFrame_setTouchPoint keeps the FIRST point @0x6e11c');
  const env = { paper: w.paper, bgCell: 0, frameNo: 0, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, text: () => '' };
  w.front.frame().describe(env); // draws row 0, then CommMenu_checkTouchPoint moves the cursor @0x70920-@0x70934
  assert.equal(w.front.status().surface, 'comm', 'the move is applied at the render tail, not the tap');
  assert.equal(w.front.handlePointer(120, 245), 'touch-pending');
  w.front.frame().describe(env); // draws row 1 selected, then activate -> CashMain
  assert.equal(w.front.status().surface, 'cash');
  // NetMenu state 0 through RankMain: tap the 예 zone centre (page 0x1e, 15001)
  const w2 = makeWorld();
  w2.front.mount();
  toRankState0(w2);
  assert.equal(w2.front.status().netState, 0);
  assert.equal(w2.front.handlePointer(78, 289), 'touch-pending');
  assert.equal(w2.front.status().netState, 0, 'the tap waits for the NetMenu_Render tail @0x81a6c');
  w2.front.frame().describe({ paperMot: 0x11, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [120, 30], frameNo: 0, text: () => '' });
  assert.equal(w2.front.status().netState, 1);
});

test('10. Softkey: T_D_MM page 3 act 15005 is MainFrame_KeyPressed(0x23) (@0x70b18)', () => {
  const seen = [];
  const title = createRoP3TitleAdapter({
    publish: () => {},
    touch: () => layouts,
    content: () => content,
    assets: () => null,
    session: { titleActivate: (t) => seen.push(t), titleHasSave: () => false, titleOnPhase: () => {} },
  });
  title.mount();
  title.handleKey('OK'); // title -> menu
  assert.equal(title.status().phase, 'menu');
  assert.equal(title.handlePointer(206, 386), 'touch-pending');
  title.paint();
  assert.deepEqual(seen, ['surveymain']);
  assert.equal(title.nativeKey(0x23), 'activate:surveymain');
  assert.deepEqual(seen, ['surveymain', 'surveymain']);
  assert.equal(title.handlePointer(100, 386), 'touch-pending');
  title.paint();
});

test('12. [mfix A-02] a frame bound to a surface that closes during the art load is dropped, never described against the successor', () => {
  const w = makeWorld();
  w.front.mount();
  const opsEnv = () => ({ paper: w.paper, bgCell: 0, frameNo: 0, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, text: () => '' });
  // ops surface: start a Comm frame, cancel out before "art" arrives, then describe.
  w.front.open('comm', 1);
  const commPlan = w.front.frame();
  assert.equal(commPlan.surface, 'comm');
  w.front.handleKey(-16); // -> mainmenu exit; surface closed
  assert.equal(w.front.status().surface, null);
  let described;
  assert.doesNotThrow(() => { described = commPlan.describe(opsEnv()); });
  assert.equal(described.dropped, true);
  assert.deepEqual(described.draws, []);
  // net surface: start a NetMenu frame at state 0, cancel to RankMain, then describe.
  toRankState0(w);
  const netPlan = w.front.frame();
  assert.equal(netPlan.surface, 'net');
  w.front.handleKey(-16); // state 0 cancel -> RankMain
  assert.equal(w.front.status().surface, 'rankmain');
  const callsEnv = { paperMot: 0x11, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [120, 30], frameNo: 0, text: () => '' };
  assert.equal(netPlan.describe(callsEnv), null);
  // a frame described while its surface is still current is unaffected
  const livePlan = w.front.frame();
  assert.equal(livePlan.surface, 'rankmain');
  assert.ok(livePlan.describe(opsEnv()).draws.length > 0);
});

test('11. returnToMainMenu mirrors MainMenu_OnMsgOpen(r0) @0x712e0 (silent, initVal only when full)', () => {
  const phases = [];
  const published = {};
  const title = createRoP3TitleAdapter({
    publish: (k, v) => { published[k] = String(v); },
    touch: () => layouts,
    content: () => content,
    assets: () => null,
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: (phase, opts) => phases.push([phase, opts]),
    },
  });
  title.mount();
  title.handleKey('OK');
  for (let i = 0; i < 4; i += 1) title.handleKey('down');
  assert.equal(title.status().menuSel, 4);
  title.returnToMainMenu({ full: 0 });
  assert.equal(title.status().menuSel, 4, 'OnMsgOpen(0) keeps the cursor');
  assert.equal(published.rop3TitlePhase, 'menu');
  assert.deepEqual(phases.at(-1), ['menu', { silent: true }]);
  title.returnToMainMenu({ full: 1 });
  assert.equal(title.status().menuSel, 0, 'OnMsgOpen(1) re-runs initVal');
  assert.deepEqual(phases.at(-1), ['menu', { silent: true }]);
});
