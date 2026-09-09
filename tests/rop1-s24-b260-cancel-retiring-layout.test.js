/**
 * Approved ROP1-B260 (S07-01): a touch that cancels the two-option
 * 불러오기 confirmation keeps the two-option layout on its retiring frame.
 *
 * Native rule (derived from the shipped ARM guest):
 * - NewGameSub_Render 0x598d0 consumes the stored point at 0x599cc/0x59c58
 *   and re-reads _iMaxSel at 0x59c60..0x59c68 (==1 -> single branch at
 *   0x59c70 -> 0x59c94..0x59cf8).
 * - A cancel point runs MainFrame_checkPointCancel 0x4dc94, which dispatches
 *   key -16 (0x4dcdc..0x4dce8) -> NewGameSub_KeyPressed table entry 0x59fd8
 *   -> 0x5a160 NewGame_SetElementFunc, whose 0x59f28..0x59f30 stores the
 *   submenu selection and _iMaxSel=1 while the Render is still running.
 * So the APK collapses the retiring cancel frame to one option: getLinkedText
 * (7,6) at (120,236) with the RMGM[3] underline at (120,249) for _iMaxSel 2.
 * Approved correction: pack 1 keeps the entered layout of that frame
 * (id6 at y237, id7 at y256, underline y250) and shows the submenu next tick.
 *
 * The test drives the real host paint (paintTitleMenuOverlay +
 * buildTitleMenuPlan -> confirmationPlan) and asserts the drawn ops.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostContext } from './helpers/s07-host.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { loadSprites } from '../src/resources/sprites.js';
import { getLinkedText } from '../src/resources/linked-text.js';
import {
  confirmationPlan,
  deleteNoticePlan,
  endingDetailPlan,
  endingGridPlan,
  mainMenuPlan,
  newGamePlan,
} from '../src/render/native-title-menu.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const spritesJson = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8'));
const linkedText = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8'));
const sprites = loadSprites(spritesJson);
const PREVIEW = Object.freeze({ mapTitle: '5층 창고', playtime: '01:23:45', route: 1 });

function openContinueConfirm({ hasCheckpoint = true, endings = [1] } = {}) {
  const menu = createNativeTitleMenu({
    hasCheckpoint,
    checkpointPreview: hasCheckpoint ? PREVIEW : null,
    endings,
    packId: 1,
    deferConfirmTouch: true,
  });
  menu.skipTitleGate();
  menu.pressKey('ok'); // title -> main
  menu.pressKey('ok'); // main row 0 게임시작 -> new
  if (!hasCheckpoint) menu.pressKey('down'); // new row 0 -> row 1 불러오기
  menu.pressKey('ok'); // NewGameSub open -> confirmation
  assert.equal(menu.state.view, 'confirm');
  return menu;
}

function hostFor(menu) {
  const plans = [];
  const events = [];
  const intents = [];
  const context = hostContext(['paintTitleMenuOverlay', 'buildTitleMenuPlan'], {
    GAME_PACK: { id: 1 },
    titleMenu: menu,
    screen: 'title',
    request: 1,
    gate: { isCurrent: token => token === 1 },
    rankingOverlay: null,
    exitOverlay: null,
    titlePaintBusy: false,
    titlePaintWanted: false,
    secondary: null,
    lastPanelSig: null,
    renderer: { present() { events.push('present'); }, font: { drawGlyph() {} } },
    sprites,
    linkedText,
    getLinkedText,
    confirmationPlan,
    mainMenuPlan,
    newGamePlan,
    deleteNoticePlan,
    endingGridPlan,
    endingDetailPlan,
    titleCheckpoint: menu.state.view === 'confirm' ? { preview: PREVIEW } : null,
    deletedCheckpointPreview: null,
    prepareAndPaintMenu: async (_renderer, _art, plan) => { plans.push(plan); return 'painted'; },
    resolveTitleArt: async () => ({}),
    notify() {},
    refreshTitleMount() { events.push('refreshTitleMount'); },
    syncChrome() {},
    requestTitlePaint() {},
    handleTitleIntent(intent) { intents.push(intent); },
    syncTitleDestinationMusic() {},
    titleFreshFlow: async () => { events.push('fresh-flow'); },
    dispatchTitleKey: async () => {},
    dispatchTitleTouch: async () => {},
    // Ending-view plan helpers are never reached by these confirmation frames.
    titleEndingsSource: () => ({ isUnlocked: () => false }),
    titleCatalogReader: () => ({}),
    describeEndingGrid: () => ({}),
    describeEndingDetail: () => ({}),
  });
  return { context, plans, events, intents };
}

function textOps(plan) {
  return Object.fromEntries(plan.ops.filter(op => op.op === 'text').map(op => [op.textId, op]));
}

function underlineOp(plan) {
  return plan.ops.find(op => op.op === 'icon' && op.group === 'rmgm');
}

test('Approved ROP1-B260 (S07-01): touch cancel keeps both 불러오기 rows on the retiring frame', async () => {
  const menu = openContinueConfirm();
  assert.equal(menu.state.confirm.maxSel, 2);
  const host = hostFor(menu);

  // Frame A: the entered two-option confirmation.
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frameA = host.plans.at(-1);
  assert.equal(frameA.view, 'confirm');
  const aTexts = textOps(frameA);
  assert.deepEqual([aTexts['load:6'].y, aTexts['load:7'].y], [237, 256]);
  assert.deepEqual([underlineOp(frameA).x, underlineOp(frameA).y], [120, 250]);

  // The cancel glyph only stores MainFrame's point; NewGameSub_Render consumes it.
  assert.equal(menu.touch(200, 380).changed, false);
  assert.equal(menu.state.view, 'confirm');
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frameB = host.plans.at(-1);
  assert.equal(frameB.view, 'confirm', 'the retiring frame is still the confirmation');
  const bTexts = textOps(frameB);
  assert.ok(bTexts['load:6'], 'row 1 이어하기 is still drawn');
  assert.ok(bTexts['load:7'], 'row 2 2회차 재도전 stays on the retiring frame');
  assert.deepEqual([bTexts['load:6'].x, bTexts['load:6'].y], [120, 237]);
  assert.deepEqual([bTexts['load:7'].x, bTexts['load:7'].y], [120, 256]);
  assert.deepEqual(
    { child: underlineOp(frameB).child, x: underlineOp(frameB).x, y: underlineOp(frameB).y, anchor: underlineOp(frameB).anchor },
    { child: 3, x: 120, y: 250, anchor: 0x11 },
    'the entered two-option underline is retained',
  );
  assert.equal(frameB.ops.some(op => op.op === 'text' && op.y === 236), false,
    'the one-option collapse (load:6 at y236) must not appear');
  assert.equal(frameB.ops.some(op => op.op === 'icon' && op.group === 'rmgm' && op.y === 249), false,
    'the one-option underline at y249 must not appear');
  assert.equal(menu.state.view, 'new', 'the cancel committed before the frame was presented');

  // Frame C: the next timer tick draws the NewGame submenu.
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frameC = host.plans.at(-1);
  assert.equal(frameC.view, 'new');
  assert.deepEqual(
    frameC.ops.filter(op => op.op === 'sprite' && op.group === 'rmm' && op.y >= 164).map(op => op.seq),
    [0, 1, 2],
  );
});

test('Approved ROP1-B260 (S07-01): the one-option confirmation keeps its single row and underline', async () => {
  const menu = openContinueConfirm({ endings: [] });
  assert.equal(menu.state.confirm.maxSel, 1);
  const host = hostFor(menu);

  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frameA = host.plans.at(-1);
  assert.deepEqual([textOps(frameA)['load:6'].y, underlineOp(frameA).y], [236, 249]);

  assert.equal(menu.touch(200, 380).changed, false);
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frameB = host.plans.at(-1);
  assert.equal(frameB.view, 'confirm');
  const bTexts = textOps(frameB);
  assert.deepEqual([bTexts['load:6'].x, bTexts['load:6'].y], [120, 236]);
  assert.equal(bTexts['load:7'], undefined);
  assert.deepEqual([underlineOp(frameB).x, underlineOp(frameB).y], [120, 249]);
  assert.equal(menu.state.view, 'new');
});

test('Approved ROP1-B260 (S07-01): a keyboard CLR never paints the retiring confirmation', async () => {
  const menu = openContinueConfirm();
  const host = hostFor(menu);

  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  assert.equal(host.plans.at(-1).view, 'confirm');

  // CLR is handled between ticks: NewGameSub_KeyPressed -16 installs the
  // submenu before any NewGameSub_Render, so no confirmation frame follows.
  assert.equal(menu.pressKey('back').next.view, 'new');
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  assert.equal(host.plans.at(-1).view, 'new');
  assert.equal(host.plans.length, 2);
});

test('Approved ROP1-B260 (S07-01): an option-row touch keeps both rows and moves the underline', async () => {
  const menu = openContinueConfirm();
  const host = hostFor(menu);

  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  assert.equal(menu.touch(120, 256).changed, false, 'the point is stored for the Render');
  assert.equal(menu.state.confirm.sel, 0);
  assert.equal(await host.context.paintTitleMenuOverlay(1), 'painted');
  const frame = host.plans.at(-1);
  assert.equal(frame.view, 'confirm');
  const texts = textOps(frame);
  assert.deepEqual([texts['load:6'].y, texts['load:7'].y], [237, 256]);
  assert.deepEqual([underlineOp(frame).x, underlineOp(frame).y], [120, 269]);
  assert.equal(menu.state.view, 'confirm', 'an option-row touch never leaves the confirmation');
  assert.equal(menu.state.confirm.sel, 1);
});
