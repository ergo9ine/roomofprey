/** S23-05 — the front surfaces consume a touch at the Render tail.
 *
 *  Native rule (guest3.arm32, re-read for this test):
 *    MainFrame_setTouchPoint @0x6e0f4 stores the FIRST point while x > 0
 *    (@0x6e118-@0x6e12c) and nothing else; MainFrame_initTouchPoint @0x6e1d8
 *    clears it. CommMenu_Render @0x70824 returns at @0x70848-@0x70854 while
 *    paperMot != 0x11 WITHOUT clearing the point; when it is 0x11 the arm
 *    draws the current selection and only then runs stuExistActCode +
 *    CommMenu_checkTouchPoint @0x70920-@0x70934 (whose tail is initTouchPoint).
 *    InqueryMenu_Render has the same gate/tail (@0x70a20 / @0x70ac4-@0x70ae0);
 *    SurveyMain_Render @0x6fd38 / @0x6fdd0; NetMenu_Render @0x81828 /
 *    @0x81a6c. A tap therefore changes the NEXT frame, never the frame that
 *    was already drawn, and a tap during the paper opening survives until the
 *    first ready render.
 *
 *  The test drives the production adapters (handlePointer + frame().describe).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { createPaperMachine } from '../src/render/rop3/menu.js';
import { rop3NotebookOps } from '../src/render/rop3/notebook.js';
import {
  createRoP3NetAdapter, createRoP3FrontAdapter, createRoP3SavesAdapter, createRoP3OfflineService,
} from '../src/ui/rop3/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(read('public/assets3/shell-records.json')));
const content = JSON.parse(read('public/assets3/content.json'));
const LCD = { W: 240, H: 400, CX: 120, CY: 200 };

function fakeStorage() {
  return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
}

function makeWorld({ now = () => 1_000_000 } = {}) {
  const published = {};
  const publish = (k, v) => { published[k] = String(v); };
  const queue = [];
  const paper = createPaperMachine({ inGame: () => false });
  const session = {
    frontPaper: () => paper,
    frontAudio: () => {},
    frontExit: () => {},
    frontCashBank: () => ({ ...saves.loadCashData(), itemSlots: [] }),
    frontRankLoad: () => {},
    frontRankLive: () => ({ playTimeMs: 0, clearCnt: 0, percent: 0, rankTimer: 600, rankFlag: 0 }),
    frontKgExists: () => false,
    frontMainSel: () => 4,
    frontResetMainFrame: () => {},
    netPurchaseBank: () => ({ itemSlots: front.cashBag() }),
  };
  const saves = createRoP3SavesAdapter({ storage: fakeStorage(), session: {}, publish });
  const service = createRoP3OfflineService({ storage: fakeStorage(), defer: (fn) => queue.push(fn), now: () => new Date(2026, 9, 17) });
  const net = createRoP3NetAdapter({ publish, session }, { saves, service });
  net.mount();
  const front = createRoP3FrontAdapter({ publish, session, touch: () => layouts, content: () => content, now }, { net });
  front.mount();
  return { front, paper, flush: () => { while (queue.length) queue.shift()(); } };
}

/** The paper-opening motion needs this many frame cells before 0x11. */
const slowPaper = () => (key, action) => (action === 0x0f ? 5 : 0);
const opsEnv = (w, maxFrame = slowPaper()) => ({ paper: w.paper, bgCell: 0, frameNo: 0, maxFrame, lcd: LCD, text: () => '' });
const selectedRow = (plan) => (plan.draws ?? []).filter((d) => d.kind === 'hftext' && d.outline !== undefined).map((d) => d.text);

test('S23-05 CommMenu: a tap during the opening is kept and the settling frame draws the OLD selection', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  assert.equal(w.front.handlePointer(120, 240), 'paper-moving', 'CommMenu_Render @0x70848 leaves the point pending');
  const env = opsEnv(w);
  let plans = [];
  for (let i = 0; i < 5; i += 1) plans.push(w.front.frame().describe(env));
  assert.ok(plans.every((p) => selectedRow(p).length === 0), 'the body never draws while the paper moves');
  const settling = w.front.frame().describe(env); // cell 5 -> settle: gate sees 0x11, body draws row 0
  assert.equal(w.paper.paperMot, 0x11);
  assert.deepEqual(selectedRow(settling), ['랭킹보기'], 'first ready render draws the pre-touch selection, then consumes @0x70920');
  const next = w.front.frame().describe(env);
  assert.deepEqual(selectedRow(next), ['아이템 구매'], 'the move is visible from the next paint');
  assert.equal(w.front.status().surface, 'comm');
});

test('S23-05 CommMenu: an already-open tap also applies after the draws, never before them', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  for (let i = 0; i < 6; i += 1) w.front.frame().describe(opsEnv(w)); // settle
  assert.equal(w.paper.paperMot, 0x11);
  assert.equal(w.front.handlePointer(120, 240), 'touch-pending');
  assert.equal(w.front.status().surface, 'comm', 'no surface change at the tap');
  const moveFrame = w.front.frame().describe(opsEnv(w));
  assert.deepEqual(selectedRow(moveFrame), ['랭킹보기'], 'the frame being painted still shows row 0');
  assert.equal(w.front.status().surface, 'comm', 'CommMenu_checkTouchPoint moves the cursor at the tail');
  assert.equal(w.front.handlePointer(120, 240), 'touch-pending');
  const activateFrame = w.front.frame().describe(opsEnv(w));
  assert.deepEqual(selectedRow(activateFrame), ['아이템 구매'], 'the confirming frame still draws the selected row 1');
  assert.equal(w.front.status().surface, 'cash', 'CommMenu_checkTouchPoint activates row 1 at the tail');
});

test('S23-05 InqueryMenu: a tap during the opening survives the @0x70a20 gate', () => {
  const w = makeWorld();
  w.front.open('inquiry', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  const page = layouts['td/T_D_MM'].pages[0x1a];
  const z = page.zones.find((zn) => zn.act === 15000);
  assert.ok(z, 'the notice page has its cancel zone');
  const x = (page.originX ?? 0) + Math.round((z.x1 + z.x2) / 2);
  const y = (page.originY ?? 0) + Math.round((z.y1 + z.y2) / 2);
  assert.equal(w.front.handlePointer(x, y), 'paper-moving');
  for (let i = 0; i < 5; i += 1) {
    w.front.frame().describe(opsEnv(w));
    assert.equal(w.front.status().surface, 'inquiry', 'no action while the paper moves');
  }
  w.front.frame().describe(opsEnv(w)); // settling frame: notice drawn, then the tail cancels
  assert.equal(w.front.status().surface, null, 'InqueryMenu_checkTouchPoint act 15000 -> key -16 after the draw');
});

test('S23-05 SurveyMain: the settle render draws the Yes/No, then the retained tap confirms', () => {
  const w = makeWorld();
  w.front.open('surveymain', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  const page = layouts['td/T_D_MM'].pages[0x25];
  const z = page.zones.find((zn) => zn.act === 15001);
  assert.ok(z, '예 zone');
  const x = (page.originX ?? 0) + Math.round((z.x1 + z.x2) / 2);
  const y = (page.originY ?? 0) + Math.round((z.y1 + z.y2) / 2);
  assert.equal(w.front.handlePointer(x, y), 'paper-moving');
  for (let i = 0; i < 5; i += 1) w.front.frame().describe(opsEnv(w));
  assert.equal(w.front.status().surface, 'surveymain');
  const settling = w.front.frame().describe(opsEnv(w));
  assert.ok(settling.draws.some((d) => d.kind === 'hftext' && d.text === content.textBanks['t/T_SYS'].entries[0]), 'the 예 label was drawn before the tail');
  assert.equal(w.front.status().surface, 'net');
  assert.equal(w.front.status().netState, 1);
});

test('S23-05 (1) MainFrame_setTouchPoint @0x6e118-0x6e124: pending x==0 is replaced by next touch (0,240) then (120,240)', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  assert.equal(w.front.handlePointer(0, 240), 'paper-moving');
  assert.equal(w.front.handlePointer(120, 240), 'paper-moving', 'pending x==0 must be replaced by (120,240) @0x6e11c cmp/bxgt');
  const env = opsEnv(w);
  for (let i = 0; i < 5; i += 1) w.front.frame().describe(env);
  const settling = w.front.frame().describe(env); // settle to 0x11
  assert.equal(w.paper.paperMot, 0x11);
  assert.deepEqual(selectedRow(settling), ['랭킹보기'], 'first ready render draws pre-touch selection, then tail consumes (120,240)');
  const next = w.front.frame().describe(env);
  assert.deepEqual(selectedRow(next), ['아이템 구매'], '(120,240) selects row 1 natively');
});

test('S23-05 (2) MainFrame_PointPress @0x6e498: stuOnEvent @0x8fd84 updates act on every DOWN while positive coordinates survive', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  assert.equal(w.front.handlePointer(120, 240), 'paper-moving');
  // (214, 111) is in cancel zone (act 15000) of CommMenu page 0x2c
  assert.equal(w.front.handlePointer(214, 111), 'paper-moving', 'stuOnEvent updates act to 15000 while (120,240) survives');
  const env = opsEnv(w);
  for (let i = 0; i < 5; i += 1) w.front.frame().describe(env);
  w.front.frame().describe(env); // settling frame: tail consumes act 15000 -> cancel
  assert.equal(w.front.status().surface, null, 'act 15000 cancels CommMenu to MainMenu');
});

test('S23-05 (3) stuSetPage @0x9017c / MainFrame_ElementPointXY @0x6e298: menu install clears touch point and act code', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  for (let i = 0; i < 6; i += 1) w.front.frame().describe(opsEnv(w)); // settle
  assert.equal(w.paper.paperMot, 0x11);
  assert.equal(w.front.handlePointer(120, 240), 'touch-pending');
  // Enter before painting opens RankMain
  w.front.handleKey(-5);
  assert.equal(w.front.status().surface, 'rankmain');
  const frame1 = w.front.frame().describe(opsEnv(w));
  assert.deepEqual(selectedRow(frame1), ['종합랭킹'], 'RankMain opens with row 0 selected');
  const frame2 = w.front.frame().describe(opsEnv(w));
  assert.deepEqual(selectedRow(frame2), ['종합랭킹'], 'pending touch was cleared on menu install, staying on row 0');
});

test('S23-05 (4) NetMenu_Render @0x81814/@0x81a6c: background draws paper 17 before input tail consumes tap into paper 18', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  w.front.handleKey(-5); // -> rankmain
  w.front.handleKey(-5); // -> net state 0
  assert.equal(w.front.status().netState, 0);
  assert.equal(w.paper.paperMot, 0x11);

  // Tap 예 zone (page 0x1e, act 15001)
  w.front.handlePointer(78, 289);

  const plan = w.front.frame();
  assert.equal(plan.surface, 'net');

  const maxFrame = () => 3;
  const paperOps = (arg) => w.paper.drawPaper(arg, (mot) => maxFrame('GMP', mot)).ops
    .map((op) => (op.kind === 'sprite' ? { ...op, sprite: 'GMP' } : { kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb }));
  const bgOps = () => [{ kind: 'clear', x: 0, y: 0, w: LCD.W, h: LCD.H, color: '#000000' }, { kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: 0, x: LCD.CX, y: LCD.CY, flags: 0x12 }];

  // Production path in boot.js paintFrontFrame: describe with deferConsume, materialize ops via rop3NotebookOps, then consume
  const calls = plan.describe({ paperMot: () => w.paper.paperMot, maxFrame, lcd: LCD, gui16: [120, 30], frameNo: 0, text: () => '', deferConsume: true });
  const ops = rop3NotebookOps(calls, {
    text: () => '', cat: null, lcd: LCD, mainSel: 0, frameNo: 0, paperMot: () => w.paper.paperMot,
    defaultBg: () => [...bgOps(), ...paperOps(1)], bg: bgOps, paper: (arg) => paperOps(arg),
  });

  const gmpSprites = ops.filter((op) => op.kind === 'sprite' && op.sprite === 'GMP');
  assert.ok(gmpSprites.length > 0, 'must materialize GMP paper ops');
  assert.equal(gmpSprites[0].action, 17, 'GameMenu_drawDefaultBg @0x81814 must draw paper 17 before tail @0x81a6c');
  assert.equal(w.paper.paperMot, 17, 'paper stays 17 while frame ops materialize');
  assert.equal(w.front.status().netState, 0, 'netState stays 0 until tail consume');

  // Input tail NetMenu_checkTouchPoint @0x81a6c runs after draw-op materialization/paint
  if (typeof plan.consume === 'function') plan.consume();
  else if (typeof calls.consume === 'function') calls.consume();

  assert.equal(w.paper.paperMot, 18, 'tail consume updates paper to 18');
  assert.equal(w.front.status().netState, 1, 'tail consume advances netState to 1');
});

// NetMenu_changeNetState @0x82728 always tails NetMenu_SetElementFunc
// @0x80d10, whose tail @0x80d64 calls MainFrame_ElementPointXY @0x6e298.
// That clears coordinates via MainFrame_initTouchPoint @0x6e2bc, then the
// act code via stuInitActCode @0x6e228. Network_checkConnTime @0x7fd14-
// @0x7fd2c calls Network_Error once elapsed > 50000: state 1 -> state 2.
for (const point of [
  { label: 'a pending point and Yes act', x: 78, y: 289 },
  { label: 'a pending point outside the touch zones', x: 120, y: 200 },
]) {
  test(`S23-05 NetMenu_SetElementFunc clears ${point.label} before the timeout popup consumes input`, () => {
    let nowMs = 1_000_000;
    const w = makeWorld({ now: () => nowMs });
    w.front.open('comm', 1);
    w.front.handleKey(-5); // RankMain
    w.front.handleKey(-5); // NetMenu state 0, ranking confirmation
    w.front.handleKey(-5); // Network_Connect(0), state 1; local answer is deferred
    assert.deepEqual([w.front.status().surface, w.front.status().netState, w.front.status().pending], ['net', 1, true]);
    assert.equal(w.front.handlePointer(point.x, point.y), 'touch-pending');

    nowMs += 50_001;
    const frame = w.front.frame();
    const env = { ...opsEnv(w), paperMot: () => w.paper.paperMot, gui16: [120, 30] };
    frame.describe(env); // NetMenu_Render: connecting draws -> Network_checkConnTime -> changeNetState(0,2) -> input tail @0x81a6c
    assert.deepEqual([w.front.status().netState, w.front.status().pending, w.front.status().armed], [2, false, false]);
    assert.deepEqual([w.front.status().surface, w.front.status().netState], ['net', 2],
      'NetMenu_SetElementFunc must clear the pending point AND act so the new error popup stays open');
    w.front.frame().describe(env);
    w.flush(); // the delayed ranking answer is dropped after Network_Close
    assert.deepEqual([w.front.status().surface, w.front.status().netState], ['net', 2]);

    assert.equal(w.front.handlePointer(120, 200), 'touch-pending', 'only a fresh tap acknowledges the popup');
    w.front.frame().describe(env);
    assert.equal(w.front.status().surface, 'rankmain');
  });
}
