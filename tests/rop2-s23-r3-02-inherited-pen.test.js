/** S23-02 (round 3) — NetMenu inherits the live HFont pen of the last RENDER.
 *
 *  Native: HF_SetColor @0x52c50 keeps ONE process-wide pen.
 *   - NetMenu_drawBox @0x6abb8 draws its body without any HF_SetColor and
 *     leaves the pen untouched (state 4 body call @0x6ac4c).
 *   - NetMenu_drawOkCancel @0x6ad74 sets white before the body (@0x6add4),
 *     then colours 예/아니오 (@0x6ae90..@0x6af24). The last label is 아니오:
 *     #4c4c4c when 예 is selected, white when 아니오 is selected.
 *   - NetMenu_drawOk @0x6acbc draws its body first (@0x6acf0) and only then
 *     sets white for its OK label (@0x6ad20).
 *   - Moving a cursor (NetMenu_select @0x6ca30 state-5 No -> ChangeNetState(4)
 *     @0x6cbd0) and confirming a state never repaints.
 *
 *  The test drives the real title host: it extracts paintRoP2TitleOptions /
 *  rop2TitleOptionsKey from src/app.js and runs the real OptMenu / NetManage
 *  reducers and planners. It fails on the old entry-colour/cursor-derived pen.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { fnSource } from './helpers/host-input-source.js';
import {
  createRoP2NetManage, netManageKey, netManageFrame, netManageBodyPen,
} from '../src/ui/rop2/netmanage.js';
import {
  describeRoP2NetManageDraw, describeRoP2OptMenuDraw, validateRoP2SecondaryAssets,
} from '../src/render/rop2/secondary.js';
import { optMenuKeyVerdict, secondaryCursorShift } from '../src/ui/rop2/secondary.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { describeRoP2MenuDraw } from '../src/render/rop2/menu.js';
import { createRoP2Options, synchOptions } from '../src/game/rop2/options.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const SKT = content.textBanks['t/T_SKT'].entries;
const MAINM = content.textBanks['t/T_MAINM'].entries;

function host({ hasRunSave }) {
  const ctx = vm.createContext({
    rop2OptOverlay: null,
    rop2: { content, session: { getRoP2Options: () => null, gameFrameCount: 0 } },
    rop2Host: {
      title: { paintMenuFrameBack: () => false },
      saves: { hasRunSave: () => hasRunSave, readSmsAgreeCount: () => 0 },
    },
    renderer: { ctx: { save() {}, restore() {}, fillRect() {} } },
    canvas: { dataset: {}, width: 240, height: 400 },
    rop2MenuArt: {
      banks: { CMENU: [] }, sprites: { M_SUB: null, CONN: null },
      spriteImages: { M_SUB: [], CONN: [] }, font: null,
    },
    ROP2_OPTMENU: { subTitle: 0 },
    ROP2_SUBTITLE_PHASE: { cell: 0 },
    rop2KeyLatch: null,
    rop2HostArt: {},
    describeRoP2NetManageDraw,
    describeRoP2OptMenuDraw,
    describeRoP2SmsConnectingDraw: () => ({ kind: 'rop2-net-sms-connecting', draws: [] }),
    netManageBodyPen,
    netManageKey,
    createRoP2NetManage,
    optMenuKeyVerdict,
    secondaryCursorShift,
    validateRoP2SecondaryAssets: () => {},
    rop2SecondaryDims: () => ({ banks: { CMENU: [] } }),
    paintRoP2HostBackdrop: () => ({}),
    paintRoP2HostSubTitle: () => ({}),
    paintRoP2HostCancel: () => ({}),
    paintRoP2TitlePlan: () => ({}),
    paintRoP2SecondaryPlan: (_ctx, ops) => { ctx.lastPlan = ops; return {}; },
    applyRoP2TitleNetManage: (r) => {
      ctx.rop2OptOverlay.netmanage = r.state;
      return null;
    },
    closeRoP2TitleOptions: () => {},
    cycleRoP2TitleOption: () => {},
    rop2ApplyNetworkCadence: () => {},
    rop2GetSmsCount: () => 0,
  });
  vm.runInContext(fnSource('paintRoP2TitleOptions'), ctx);
  vm.runInContext(fnSource('rop2TitleOptionsKey'), ctx);
  vm.runInContext(fnSource('applyRoP2TitleNetManage'), ctx);
  ctx.rop2OptOverlay = {
    sel: 0,
    renderedSel: 0,
    state: synchOptions(createRoP2Options(null)),
    netmanage: null,
  };
  return ctx;
}

const bodyAt = (plan, y) => plan.draws.find((d) => d.kind === 'text' && d.y === y);
const fastEntry = (ctx) => {
  ctx.paintRoP2TitleOptions({ scheduled: true }); // OptMenu_Render at row 0
  assert.equal(ctx.rop2TitleOptionsKey('up'), 'options:move');
  assert.equal(ctx.rop2TitleOptionsKey('OK'), 'options:net-manage');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4);
  assert.equal(ctx.rop2OptOverlay.netmanage.fontColor, '#4c4c4c', 'row-7 never rendered: grey entry pen');
};

test('S23-02: state-5 아니오 render leaves white for the returned state-4 body', () => {
  const ctx = host({ hasRunSave: true });
  fastEntry(ctx);

  // NetMenu_drawBox @0x6abb8 first frame: inherited grey.
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(bodyAt(ctx.lastPlan, 195).text, SKT[0]);
  assert.equal(bodyAt(ctx.lastPlan, 195).color, '#4c4c4c', 'state-4 body inherits the entry pen');

  // state 4 -> 5 (saved run); No is cursor 0.
  ctx.rop2TitleOptionsKey('OK');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 5);
  ctx.rop2TitleOptionsKey('left');
  assert.equal(ctx.rop2OptOverlay.netmanage.cursor, 0);

  // NetMenu_drawOkCancel @0x6ad74 renders No selected: the last label is white.
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(ctx.rop2OptOverlay.netmanage.pen ?? '#ffffff', '#ffffff', 'rendered No label sets the pen white');

  // Confirming No only ChangeNetState(4) (@0x6cbd0); the returned box inherits white.
  ctx.rop2TitleOptionsKey('OK');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4);
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(bodyAt(ctx.lastPlan, 195).text, SKT[0]);
  assert.equal(bodyAt(ctx.lastPlan, 195).color, '#ffffff', 'returned state-4 body keeps the last rendered white pen');
});

test('S23-02: fast state-20 예 confirmation keeps the last rendered white pen', () => {
  const ctx = host({ hasRunSave: false });
  fastEntry(ctx);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 4 render (grey)

  ctx.rop2TitleOptionsKey('OK');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 6);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 6 drawOk @0x6be14 (OK label leaves white)

  ctx.rop2TitleOptionsKey('OK');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 20);
  assert.equal(ctx.rop2OptOverlay.netmanage.cursor, 0);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // initial 아니오 selection: last label white
  assert.equal(ctx.rop2OptOverlay.netmanage.pen ?? '#ffffff', '#ffffff');

  // Move to 예 and confirm inside the same 50 ms menu interval: no render.
  ctx.rop2TitleOptionsKey('right');
  assert.equal(ctx.rop2OptOverlay.netmanage.cursor, 1);
  ctx.rop2TitleOptionsKey('OK');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 24);
  assert.equal(ctx.rop2OptOverlay.netmanage.pen ?? '#ffffff', '#ffffff', 'cursor move never changes the pen');

  // Network_CheckConnTime @0x6978c -> state 23; drawOk @0x6acbc body inherits.
  const timed = netManageFrame(ctx.rop2OptOverlay.netmanage, 60001).state;
  assert.equal(timed.netState, 23);
  ctx.rop2OptOverlay.netmanage = timed;
  // The timeout Render still paints the connecting strip (paintConn); the
  // next scheduled Render paints the state-23 body @0x6bd50.
  ctx.paintRoP2TitleOptions({ scheduled: true });
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(bodyAt(ctx.lastPlan, 185).text, MAINM[35]);
  assert.equal(bodyAt(ctx.lastPlan, 185).color, '#ffffff', 'fast 예: no rendered Yes label ever left grey');
  assert.equal(ctx.rop2OptOverlay.netmanage.pen ?? '#ffffff', '#ffffff');
});

test('S23-02: a rendered 예 selection still leaves the S09-37 grey first body', () => {
  const ctx = host({ hasRunSave: false });
  fastEntry(ctx);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 4
  ctx.rop2TitleOptionsKey('OK'); // 6
  ctx.paintRoP2TitleOptions({ scheduled: true });
  ctx.rop2TitleOptionsKey('OK'); // 20 (cursor 0)
  ctx.paintRoP2TitleOptions({ scheduled: true }); // initial 아니오, pen white
  ctx.rop2TitleOptionsKey('right'); // cursor 1 (예)
  ctx.paintRoP2TitleOptions({ scheduled: true }); // rendered 예: last label 아니오 grey
  assert.equal(ctx.rop2OptOverlay.netmanage.pen, '#4c4c4c');
  ctx.rop2TitleOptionsKey('OK'); // state 24
  ctx.rop2OptOverlay.netmanage = netManageFrame(ctx.rop2OptOverlay.netmanage, 60001).state;
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 23);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // timeout Render: connecting strip
  ctx.paintRoP2TitleOptions({ scheduled: true }); // next Render: drawOk body
  assert.equal(bodyAt(ctx.lastPlan, 185).color, '#4c4c4c', 'rendered 예 selection leaves grey for drawOk');
  assert.equal(ctx.rop2OptOverlay.netmanage.pen ?? '#ffffff', '#ffffff', 'OK label resets white @0x6ad20');
});

test('S23-02: state-6 drawOk leaves white for fast default-No without rendering state 20', () => {
  const ctx = host({ hasRunSave: false });
  fastEntry(ctx);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 4 render (grey)

  ctx.rop2TitleOptionsKey('OK'); // state 6
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 6);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 6 drawOk @0x6be14 leaves white
  assert.equal(ctx.rop2OptOverlay.netmanage.pen, '#ffffff');

  // Immediately enter state 20 and confirm default No without any state-20 Render
  ctx.rop2TitleOptionsKey('OK'); // state 20 (cursor 0)
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 20);
  ctx.rop2TitleOptionsKey('OK'); // state 24
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 24);
  assert.equal(ctx.rop2OptOverlay.netmanage.pen, '#ffffff', 'fast default-No retains state 6 white pen');

  const timed = netManageFrame(ctx.rop2OptOverlay.netmanage, 60001).state;
  assert.equal(timed.netState, 23);
  ctx.rop2OptOverlay.netmanage = timed;
  ctx.paintRoP2TitleOptions({ scheduled: true }); // timeout connecting frame
  ctx.paintRoP2TitleOptions({ scheduled: true }); // failure body
  assert.equal(bodyAt(ctx.lastPlan, 185).text, MAINM[35]);
  assert.equal(bodyAt(ctx.lastPlan, 185).color, '#ffffff', 'first failure body inherits white from state 6');
});

test('S23-02: fast Options re-entry without Options Render keeps the live pen across owner boundary', () => {
  const ctx = host({ hasRunSave: true });
  fastEntry(ctx);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 4

  // State 4 -> 5 -> select No -> render No (sets white) -> confirm No -> returned state 4
  ctx.rop2TitleOptionsKey('OK');
  ctx.rop2TitleOptionsKey('left');
  ctx.paintRoP2TitleOptions({ scheduled: true }); // renders No selected (pen white)
  ctx.rop2TitleOptionsKey('OK'); // confirm No -> returned state 4
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(bodyAt(ctx.lastPlan, 195).color, '#ffffff', 'returned state-4 body is white');

  // CLR to Options, then immediate OK before another Options Render
  assert.equal(ctx.rop2TitleOptionsKey('CLR'), 'options:netmanage-back');
  assert.equal(ctx.rop2OptOverlay.netmanage, null);
  assert.equal(ctx.rop2TitleOptionsKey('OK'), 'options:net-manage');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4);

  // Render reopened state 4: must retain white, not stale grey row-0
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(bodyAt(ctx.lastPlan, 195).color, '#ffffff', 'reopened state-4 body retains the live white pen');
});

test('S23-02: in-game timeout final connecting frame preserves inherited grey pen for first failure body', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(4); // Options tab
  for (let i = 0; i < 7; i += 1) m.key('down'); // row 7
  m.key('OK'); // state 4
  m.key('OK'); // state 6
  m.key('OK'); // state 20
  function paint() {
    const s = m.snapshot();
    s.netmanage.paintPen = m.netManagePaintPen(true);
    const ops = describeRoP2MenuDraw(s, { inventory: [] }, content);
    m.consumeNetManagePaint();
    return ops;
  }
  paint(); // state 20 initial No
  m.key('right'); // cursor 1 (Yes)
  paint(); // state 20 rendered Yes: pen becomes #4c4c4c
  assert.equal(m.snapshot().netmanage.pen, '#4c4c4c');
  m.key('OK'); // state 24
  m.advanceNetManage(60001); // times out to state 23 with carried paintConn

  const finalConn = paint(); // connecting frame: draws no text, must not advance pen
  assert.equal(finalConn.draws.some((d) => d.kind === 'opt-label'), false, 'final connecting frame has no text');
  assert.equal(m.snapshot().netmanage.pen, '#4c4c4c', 'carried connecting frame does not advance pen');

  const firstFail = paint(); // first failure body frame
  const failLabel = firstFail.draws.find((d) => d.kind === 'opt-label' && d.y === 185);
  assert.equal(failLabel.color, '#4c4c4c', 'first failure body inherits grey pen');
});

test('S23-02 / P2L6g-REV-02: Options livePen does not survive notebook close to override pen left by intervening dialogue (HF_SetColor @0x52c50, EventMgr_drawText @0x3c87c, NetMenu_drawBox @0x6ac4c)', () => {
  const hfPen = { color: '#ffffff' };
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getContent: () => content,
    hfPen,
    getActivePen: () => hfPen.color,
  });

  // 1. Keyboard entry after notebook close + intervening dialogue:
  m.open(4);
  m.beginRender({ scheduled: true }); // row 0 scheduled render leaves grey
  assert.equal(hfPen.color, '#4c4c4c');
  m.close();

  // Intervening dialogue sets the single global HF pen to white
  hfPen.color = '#ffffff';

  // Reopen notebook and enter NetMenu via keyboard before Options renders
  m.open(4);
  m.key('up'); // row 7
  m.key('OK'); // enters NetMenu state 4
  assert.equal(m.netManagePaintPen(), '#ffffff', 'keyboard entry inherits live white pen left by dialogue');
  assert.equal(m.snapshot().netmanage.pen ?? '#ffffff', '#ffffff');
  m.close();

  // 2. Touch entry after notebook close + intervening dialogue:
  m.open(4);
  m.beginRender({ scheduled: true }); // row 0 scheduled render leaves grey
  assert.equal(hfPen.color, '#4c4c4c');
  m.close();

  hfPen.color = '#ffffff';

  m.open(4);
  m.key('up'); // row 7
  m.touch(100, 280); // tap selected row 7
  assert.equal(m.netManagePaintPen(), '#ffffff', 'touch entry inherits live white pen left by dialogue');
  assert.equal(m.snapshot().netmanage.pen ?? '#ffffff', '#ffffff');
  m.close();
});

