/** S07-01 (round 4) — Fast title Options entry inherits live title HF pen (#333333).
 *
 *  Native:
 *   - Title_Render @0x3863c: 0x3890c loads 0x333333 and 0x38910 calls HF_SetColor;
 *     this is the last text colour left by the idle title.
 *   - OptMenu_OnMsgOpen @0x46d60 (0x46d88..0x46e00) does not call HF_SetColor.
 *   - OptMenu_KeyPressed navigation (0x479fc..0x47a1c) and row-7 entry
 *     (0x47a28..0x47a4c) also do not set a text colour.
 *   - NetMenu_drawBox @0x6abb8: Text(6,0) reaches HF_DrawTextAnchorH2 at 0x6ac4c
 *     before any HF_SetColor, inheriting the live 0x333333 pen.
 *
 *  The production host must read the shared rop2HfPen for an unrendered owner
 *  and publish the final pen of scheduled Options/NetMenu draws.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { fnSource } from './helpers/host-input-source.js';
import {
  createRoP2NetManage, netManageKey, netManageBodyPen,
} from '../src/ui/rop2/netmanage.js';
import {
  describeRoP2NetManageDraw, describeRoP2OptMenuDraw,
} from '../src/render/rop2/secondary.js';
import { optMenuKeyVerdict, secondaryCursorShift } from '../src/ui/rop2/secondary.js';
import { createRoP2Options, synchOptions } from '../src/game/rop2/options.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const SKT = content.textBanks['t/T_SKT'].entries;

function makeHost({ initialPen = '#333333', hasRunSave = false } = {}) {
  const rop2HfPen = { color: initialPen };
  const ctx = vm.createContext({
    rop2HfPen,
    rop2OptOverlay: null,
    rop2: {
      content,
      session: {
        getRoP2Options: () => null,
        gameFrameCount: 0,
      },
    },
    rop2Host: {
      title: { unmount() {}, mount() {}, paintMenuFrameBack: () => false },
      saves: { hasRunSave: () => hasRunSave, readSmsAgreeCount: () => 0 },
      audio: { handle() {} },
    },
    renderer: { ctx: { save() {}, restore() {}, fillRect() {} } },
    canvas: { dataset: {}, width: 240, height: 400 },
    rop2MenuArt: {
      banks: { CMENU: [] },
      sprites: { M_SUB: null, CONN: null },
      spriteImages: { M_SUB: [], CONN: [] },
      font: null,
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
    createRoP2Options,
    synchOptions,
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
    ensureRoP2MenuArt: async () => {},
    rop2GetSmsCount: () => 0,
  });

  vm.runInContext(fnSource('openRoP2TitleOptions'), ctx);
  vm.runInContext(fnSource('paintRoP2TitleOptions'), ctx);
  vm.runInContext(fnSource('rop2TitleOptionsKey'), ctx);
  vm.runInContext(fnSource('applyRoP2TitleNetManage'), ctx);

  return ctx;
}

const bodyAt = (plan, y) => plan.draws.find((d) => d.kind === 'text' && d.y === y);

test('S07-01: fast title Options entry inherits live title HF pen (#333333) before any Options render', async () => {
  const ctx = makeHost({ initialPen: '#333333' });
  await ctx.openRoP2TitleOptions();

  // Fast navigation to row 7 (game data management) before any scheduled Options render:
  assert.equal(ctx.rop2TitleOptionsKey('up'), 'options:move');
  assert.equal(ctx.rop2TitleOptionsKey('OK'), 'options:net-manage');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4);

  // ORIGINAL-BUG P2-S07-R4-01: Must inherit #333333 from Title_Render, not fabricated #4c4c4c
  assert.equal(ctx.rop2OptOverlay.netmanage.fontColor, '#333333', 'fast entry inherits title pen #333333');

  // Scheduled NetMenu render paints state-4 body with #333333:
  ctx.paintRoP2TitleOptions({ scheduled: true });
  const body = bodyAt(ctx.lastPlan, 195);
  assert.equal(body.text, SKT[0]);
  assert.equal(body.color, '#333333', 'state-4 body drawn with inherited #333333 pen');
});

test('S07-01: scheduled Options render publishes final pen and updates rop2HfPen', async () => {
  const ctx = makeHost({ initialPen: '#333333' });
  await ctx.openRoP2TitleOptions();

  // Scheduled render at row 0 (unselected row 7 leaves grey #4c4c4c)
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(ctx.rop2HfPen.color, '#4c4c4c', 'Options render published row-7 grey to rop2HfPen');

  // Now enter NetMenu: inherits #4c4c4c
  assert.equal(ctx.rop2TitleOptionsKey('up'), 'options:move');
  assert.equal(ctx.rop2TitleOptionsKey('OK'), 'options:net-manage');
  assert.equal(ctx.rop2OptOverlay.netmanage.fontColor, '#4c4c4c', 'inherits #4c4c4c from rendered Options');
});
