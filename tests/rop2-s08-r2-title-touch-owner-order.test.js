/** Pack 2 S08-04 (round 2): a title-menu touch changes the displayed owner or
 *  selection only at the native Render boundary.
 *
 *  Native libroomofprey2.arm32:
 *   - MenuFrame_Render @0x63e24 consumes a stored point at its HEAD
 *     (@0x63e44 MainFrame_isTouchState -> @0x63fa4 MenuFrame_checkTouchPoint
 *     @0x63244), but the same call still runs MenuFrame_drawBack @0x639f8 and
 *     the six MAIN row sprites @0x63e60..@0x63f00: the activation frame still
 *     paints the root menu and the new owner (OptMenu / Help / QuitApp, opened
 *     via MenuFrame_selectMainMenu @0x6389c -> OptMenu_OnMsgOpen @0x46d60..
 *     @0x46e00, HelpMenu_OnMsgOpen @0x46148, QuitApp_OnMsgOpen @0x63350) first
 *     renders on the next timerCB.
 *   - QuitApp_Render @0x636c0 draws both choice rects/labels and GameMenu_
 *     drawCancel @0x4738c BEFORE it tests MainFrame_isTouchState @0x5bf60 and
 *     tails to QuitApp_checkTouchPoint @0x63138 (@0x63868..@0x63888), so the
 *     tap-consuming frame paints the OLD choice.
 *
 *  Drives the real host (?game=2 src/app.js) through its pointerdown router.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP2_MAIN_MENU_ROWS, ROP2_START_MENU, ROP2_CONFIRM_POPUP,
} from '../src/render/rop2/title.js';
import { ROP2_OPTMENU, ROP2_HELPMENU } from '../src/render/rop2/secondary.js';
import { ROP2_COLLECTION_MAIN } from '../src/render/rop2/collection.js';
import {
  RUN_SAVE_BYTES, ITEM_SAVE_BYTES, decodeRunSave, encodeRunSave,
} from '../src/game/rop2/saves.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

const settle = () => new Promise((done) => setTimeout(done, 20));

const selRects = (plan) => (plan?.draws ?? plan?.audit ?? [])
  .filter((d) => d.kind === 'sel-rect')
  .map((d) => `${d.x},${d.y}:${d.selected ? 'SEL' : '-'}`);

/** MAIN row sprite actions in row order (the selected row starts a select-in
 *  motion: row0 = 0 when selected, 3 while unselected). */
const mainActions = (plan) => (plan?.draws ?? plan?.audit ?? [])
  .filter((d) => d.kind === 'sprite' && d.sprite === 'MAIN')
  .map((d) => d.action);

let sharedHost = null;
async function getSharedHost() {
  if (!sharedHost) sharedHost = await bootS08Host();
  return sharedHost;
}

test('S08-04: root MenuFrame keeps its six-row frame and QuitApp draws the pre-tap choice', { timeout: 120000 }, async () => {
  const host = await getSharedHost();
  const { dataset, key, pump, tap, titlePaint, overlayPaint } = host;
  await host.toTitleMenu();
  await host.menuTo(5); // title main-menu row 5 = Quit
  await pump(3);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.deepEqual(mainActions(titlePaint()).slice(0, 1), [3], 'row 0 is unselected while row 5 is the cursor');

  // A root-menu MOVE is applied by MenuFrame_checkTouchPoint at the render
  // head, and the same call still draws the rows: the moved cursor is this
  // frame's picture (nothing is held back).
  const first = ROP2_MAIN_MENU_ROWS[0];
  tap(first.origin.x, first.origin.y);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitleSel, 'menu:0');
  assert.deepEqual(mainActions(titlePaint()).slice(0, 1), [0], 'the moved cursor is painted by the consuming frame');

  // Root Options row 1 (105, 164): MenuFrame_Render @0x63fa4 calls
  // MenuFrame_checkTouchPoint @0x63244 -> MenuFrame_selectMainMenu row 1
  // (@0x638e8..@0x638f8 -> OptMenu_OnMsgOpen(1,0) @0x46d60..@0x46e00, which
  // does not render), then branches at @0x63fa8 to @0x63e50, calls
  // MenuFrame_drawBack @0x63e60 and draws all six MAIN rows through @0x63f00.
  // OptMenu_Render @0x49110 first paints on the next scheduled timerCB.
  const optRow = ROP2_MAIN_MENU_ROWS[1];
  assert.deepEqual([optRow.origin.x, optRow.origin.y], [105, 164]);
  for (const pass of ['cold-art', 'warm-art']) {
    await host.menuTo(1);
    await pump(3);
    delete dataset().rop2TitlePaint;
    delete dataset().rop2OptOverlayPaint;

    tap(optRow.origin.x, optRow.origin.y);
    await settle();
    assert.notEqual(dataset().rop2OptOverlay, 'open', `${pass}: tap only latches at press time`);
    assert.equal(titlePaint(), null);
    assert.equal(overlayPaint(), null);
    assert.equal(dataset().rop2SoftkeyTap ?? '', '105,164:title:touch-pending');

    await pump(1);
    assert.equal(dataset().rop2OptOverlay, 'open',
      `${pass}: MenuFrame_selectMainMenu @0x638e8..@0x638f8 ran OptMenu_OnMsgOpen(1,0) @0x46d60`);
    assert.equal(titlePaint()?.kind, 'rop2-main-menu',
      `${pass}: MenuFrame_Render @0x63fa4->@0x63fa8->@0x63e50 still draws drawBack @0x63e60 + six MAIN rows @0x63ea8..@0x63f00`);
    assert.equal(mainActions(titlePaint()).length, 6);
    assert.equal(titlePaint()?.backdrop, null);
    assert.equal(titlePaint()?.cancel, null);
    assert.equal(overlayPaint(), null,
      `${pass}: OptMenu_OnMsgOpen @0x46d60..@0x46e00 does not render on the activation frame`);

    // Interleaved key between the activation frame and the first scheduled
    // Options Render: OptMenu_KeyPressed Down @0x479fc..@0x47a1c only calls
    // SM_StopSound @0x714f4 and tail-calls MenuFrame_keyUpDown @0x616e0
    // (MenuFrame_shiftRow @0x615d0 changes the row byte; no draw). The
    // overlay must stay unpainted until OptMenu_Render @0x49110 runs on the
    // next scheduled timerCB, and that first frame shows the moved cursor.
    delete dataset().rop2TitlePaint;
    delete dataset().rop2OptOverlayPaint;
    key('ArrowDown');
    await settle();
    assert.equal(overlayPaint(), null,
      `${pass}: OptMenu_KeyPressed Down draws nothing before the scheduled Render`);
    assert.equal(titlePaint(), null);

    await pump(1);
    assert.equal(overlayPaint()?.kind, 'rop2-opt-menu',
      `${pass}: OptMenu_Render @0x49110 first paints on the next scheduled timerCB`);
    assert.deepEqual(selRects(overlayPaint()), ['50,134:-', '43,154:SEL', '50,174:-', '50,194:-', '50,214:-', '50,234:-', '50,254:-', '50,274:-'],
      `${pass}: the first OptMenu_Render paints the row the interleaved Down selected`);
    assert.equal(titlePaint(), null);

    key('Escape');
    await host.waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitlePhase === 'menu', `${pass}: close Options`);
    await pump(1);
  }

  // Reviewer residual check: touch-activate Options, then Up+Enter before its
  // first scheduled Render (next frame is NetMenu state 4; OptMenu_Render has
  // still never run), then press CLR (NetMenu_clearKey @0x6c880 -> @0x6c8dc..
  // @0x6c8e4 -> OptMenu_OnMsgOpen(1,7) @0x46d60..@0x46e00). Zero drawImage
  // calls and null overlayPaint before the scheduled callback; the next
  // scheduled callback runs OptMenu_Render @0x49110 with row 7 (43,274:SEL).
  await host.menuTo(1);
  await pump(2);
  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  tap(optRow.origin.x, optRow.origin.y);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2OptOverlay, 'open');
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(overlayPaint(), null);
  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  key('ArrowUp');
  key('Enter');
  await settle();
  assert.equal(overlayPaint(), null, 'Up+Enter before first OptMenu_Render draws nothing');
  await pump(1);
  assert.equal(overlayPaint()?.kind, 'rop2-net-manage', 'scheduled NetMenu_Render @0x6b9e0 paints state 4');
  assert.notEqual(overlayPaint()?.cancel, null, 'state 4 paints GameMenu_drawCancel');
  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  let clrDraws = 0;
  const origDraw = host.canvas.context2d.drawImage;
  host.canvas.context2d.drawImage = function countDraw(...args) {
    clrDraws += 1;
    return origDraw.apply(this, args);
  };
  try {
    key('Escape');
    await settle();
  } finally {
    host.canvas.context2d.drawImage = origDraw;
  }
  assert.equal(clrDraws, 0,
    'NetMenu_clearKey @0x6c880 -> OptMenu_OnMsgOpen(1,7) @0x46d60 emits zero drawImage calls before timerCB');
  assert.equal(overlayPaint(), null, 'beforeCallback.overlay stays null until scheduled OptMenu_Render');
  await pump(1);
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu', 'MainFrame_Render -> OptMenu_Render @0x49110 paints on timerCB');
  assert.deepEqual(selRects(overlayPaint()), [
    '50,134:-', '50,154:-', '50,174:-', '50,194:-',
    '50,214:-', '50,234:-', '50,254:-', '43,274:SEL',
  ], 'OptMenu_OnMsgOpen(1,7) selects row 7 (43,274,154,16)');
  key('Escape');
  await host.waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitlePhase === 'menu', 'close Options after NetMenu CLR');
  await pump(1);

  // Key-triggered OptMenu_OnMsgOpen(1,0) (@0x46d60..@0x46e00) also suppresses
  // immediate open/art-ready painting until the next scheduled callback.
  delete dataset().rop2OptOverlayPaint;
  key('Enter');
  await settle();
  assert.equal(dataset().rop2OptOverlay, 'open');
  assert.equal(overlayPaint(), null,
    'OptMenu_OnMsgOpen(1,0) @0x46d60..@0x46e00 does not paint before the next scheduled timerCB');
  await pump(1);
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu',
    'OptMenu_Render @0x49110 first paints on the next scheduled callback');
  key('Escape');
  await host.waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitlePhase === 'menu', 'close key-opened Options');
  await pump(1);

  await host.menuTo(5);
  await pump(3);

  const row = ROP2_MAIN_MENU_ROWS[5];
  tap(row.origin.x, row.origin.y);
  await settle();
  // The press only stored the point (MainFrame_setTouchPoint @0x5be18).
  assert.equal(dataset().rop2TitlePhase, 'menu', 'the tap does not open QuitApp at press time');
  assert.match(dataset().rop2SoftkeyTap ?? '', /title:touch-pending$/);

  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'quit', 'CheckTouchPoint ran on this frame');
  assert.equal(titlePaint()?.kind, 'rop2-main-menu',
    'MenuFrame_Render @0x63e24 still draws its six MAIN rows after the head consume (@0x63e60..@0x63f00)');

  await pump(2);
  assert.equal(titlePaint()?.kind, 'rop2-quit-app', 'the new owner first renders on the next frame');

  // QuitApp_OnMsgOpen seeds _isQuitGame = 0 (아니오). A tap on 예 only latches;
  // the drawing frame still shows 아니오 selected.
  tap(73, 251);
  await settle();
  assert.equal(dataset().rop2SoftkeyTap ?? '', '73,251:title:touch-pending');
  assert.equal(dataset().rop2TitleSel, 'quit:0', 'no state change before the owner Render');
  await pump(1);
  assert.deepEqual(selRects(titlePaint()), ['40,251:-', '134,251:SEL'],
    'QuitApp_Render draws the current choice before consuming the point at @0x63888');
  await pump(1);
  assert.deepEqual(selRects(titlePaint()), ['40,251:SEL', '134,251:-'],
    'the next Render paints the new choice');

  // Dismiss taps (QuitApp No @0x63138, QuitApp cancel @0x63160, StartMenu
  // cancel @0x73e7c) must paint the pre-dismiss sub-menu frame on the
  // tap-consuming Render — never a hybrid rop2-main-menu with sub-menu
  // backdrop/cancel — and first paint a clean rop2-main-menu on the next tick.
  tap(167, 251); // QuitApp 아니오: first tap moves cursor 1 -> 0
  await settle();
  await pump(1);
  assert.deepEqual(selRects(titlePaint()), ['40,251:SEL', '134,251:-'],
    'first No tap still draws 예 selected before tail consume');
  await pump(1);
  assert.deepEqual(selRects(titlePaint()), ['40,251:-', '134,251:SEL']);

  tap(167, 251); // QuitApp 아니오: second tap dismisses to MenuFrame
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'menu', 'QuitApp_checkTouchPoint @0x63138 dismissed at the Render tail');
  assert.equal(titlePaint()?.kind, 'rop2-quit-app',
    'QuitApp_Render @0x636c0 still paints QuitApp on the dismiss tap frame (not hybrid rop2-main-menu)');
  assert.notEqual(titlePaint()?.backdrop, null);
  assert.notEqual(titlePaint()?.cancel, null, 'QuitApp_Render @0x63868 draws GameMenu_drawCancel');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'MenuFrame_Render @0x63e24 first paints on the next frame');
  assert.equal(titlePaint()?.backdrop, null, 'clean root menu has no sub-menu backdrop');
  assert.equal(titlePaint()?.cancel, null, 'clean root menu has no cancel corner');

  // Re-open QuitApp and dismiss via the cancel corner (190, 370).
  key('Enter');
  await host.waitFor((d) => d.rop2TitlePhase === 'quit' && titlePaint()?.kind === 'rop2-quit-app', 're-open QuitApp');
  tap(190, 370);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'menu');
  assert.equal(titlePaint()?.kind, 'rop2-quit-app',
    'QuitApp cancel tap paints rop2-quit-app on the tap-consuming frame');
  assert.notEqual(titlePaint()?.cancel, null);
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(titlePaint()?.backdrop, null);
  assert.equal(titlePaint()?.cancel, null);

  // Open StartMenu and dismiss via the cancel corner (190, 370).
  await host.openStartMenu();
  await host.waitFor(() => titlePaint()?.kind === 'rop2-start-menu', 'StartMenu painted');
  tap(190, 370);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'menu');
  assert.equal(titlePaint()?.kind, 'rop2-start-menu',
    'StartMenu_Render @0x73f68 paints rop2-start-menu before StartMenu_checkTouchPoint @0x73e54');
  assert.notEqual(titlePaint()?.backdrop, null);
  assert.notEqual(titlePaint()?.cancel, null, 'StartMenu_Render @0x74058 draws GameMenu_drawCancel');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(titlePaint()?.backdrop, null);
  assert.equal(titlePaint()?.cancel, null);
});

test('S08-04: table-driven title owners defer every key, touch, CLR, and timer transition to scheduled Render before and after first Render', { timeout: 180000 }, async () => {
  const host = await getSharedHost();
  const { dataset, key, pump, tap, titlePaint, overlayPaint } = host;
  const collectionPaint = () => {
    try { return JSON.parse(dataset().rop2CollectionPaint ?? 'null'); } catch { return null; }
  };
  const auditTexts = (plan) => (plan?.audit ?? []).filter((d) => d.kind === 'text').map((d) => d.text);
  const selectedIndex = (plan) => (plan?.audit ?? []).filter((d) => d.kind === 'sel-rect').findIndex((d) => d.selected);
  const helpSelectedTab = (plan) => (plan?.audit ?? [])
    .filter((d) => d.kind === 'image' && d.bank === 'CMENU' && (d.child === 16 || d.child === 17))
    .findIndex((d) => d.child === 16);

  async function assertDeferredToScheduledRender(label, actionFn) {
    delete dataset().rop2TitlePaint;
    delete dataset().rop2OptOverlayPaint;
    delete dataset().rop2CollectionPaint;
    const ctx2d = host.canvas.context2d;
    const origDrawImage = ctx2d.drawImage;
    const origFillRect = ctx2d.fillRect;
    let drawImageCalls = 0;
    let fillRectCalls = 0;
    ctx2d.drawImage = function countDrawImage(...args) {
      drawImageCalls += 1;
      return origDrawImage.apply(this, args);
    };
    ctx2d.fillRect = function countFillRect(...args) {
      fillRectCalls += 1;
      return origFillRect.apply(this, args);
    };
    try {
      await actionFn();
      await settle();
    } finally {
      ctx2d.drawImage = origDrawImage;
      ctx2d.fillRect = origFillRect;
    }
    assert.equal(drawImageCalls, 0, `${label}: zero unscheduled drawImage calls before timerCB`);
    assert.equal(fillRectCalls, 0, `${label}: zero unscheduled fillRect calls before timerCB`);
    assert.equal(dataset().rop2TitlePaint ?? null, null, `${label}: rop2TitlePaint stays null until scheduled Render`);
    assert.equal(dataset().rop2OptOverlayPaint ?? null, null, `${label}: rop2OptOverlayPaint stays null until scheduled Render`);
    assert.equal(dataset().rop2CollectionPaint ?? null, null, `${label}: rop2CollectionPaint stays null until scheduled Render`);
  }

  /** Table of every title-side owner & host caller across keys, touch, CLR, and
   *  timer, exercised both BEFORE and AFTER the owner's first scheduled Render. */
  const CALLER_TABLE = [
    {
      id: 'optmenu-keys-cycle-clr',
      callers: [
        'openRoP2TitleOptions',
        'rop2TitleOptionsKey',
        'cycleRoP2TitleOption',
        'closeRoP2TitleOptions',
        'paintRoP2TitleOptions',
      ],
      nativeRef: 'OptMenu_OnMsgOpen @0x46d60, OptMenu_KeyPressed @0x47804, OptMenu_keyLR @0x46970, MenuFrame_OnMsgOpen @0x63bb0, OptMenu_Render @0x49110',
      async run() {
        for (const timing of ['before-first-render', 'after-first-render']) {
          await host.menuTo(1);
          await pump(1);
          await assertDeferredToScheduledRender(`${timing}: openRoP2TitleOptions key`, () => key('Enter'));
          if (timing === 'after-first-render') {
            await pump(1);
            assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');
          }
          await assertDeferredToScheduledRender(`${timing}: rop2TitleOptionsKey ArrowDown`, () => key('ArrowDown'));
          await assertDeferredToScheduledRender(`${timing}: cycleRoP2TitleOption ArrowRight`, () => key('ArrowRight'));
          await pump(1);
          assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');
          assert.equal(selRects(overlayPaint())[1], '43,154:SEL', `${timing}: row 1 painted on scheduled OptMenu_Render`);
          await assertDeferredToScheduledRender(`${timing}: closeRoP2TitleOptions CLR`, () => key('Escape'));
          await pump(1);
          assert.equal(titlePaint()?.kind, 'rop2-main-menu', `${timing}: MenuFrame_Render @0x63e24 paints on next timerCB`);
          assert.equal(overlayPaint(), null);
        }
      },
    },
    {
      id: 'optmenu-touch-move-cycle-open-net4-and-cancel',
      callers: [
        'rop2PreGameTouchFrameHead({ renderTail: true })',
        'rop2TitleOptionsTap',
        'cycleRoP2TitleOption',
        'closeRoP2TitleOptions',
      ],
      nativeRef: 'OptMenu_Render @0x49110 -> @0x4957c OptMenu_checkTouchPoint @0x474cc',
      async run() {
        await host.openTitleOptions();
        await pump(1);
        assert.equal(selRects(overlayPaint())[0], '43,134:SEL');

        // Row move tap: consuming OptMenu_Render draws pre-tap row 0, moves to row 2 at tail.
        const row2Y = ROP2_OPTMENU.y0 + 2 * ROP2_OPTMENU.step + 4;
        await assertDeferredToScheduledRender('OptMenu tap row 2', () => tap(120, row2Y));
        await pump(1);
        assert.equal(selRects(overlayPaint())[0], '43,134:SEL', 'consuming frame draws pre-tap row 0');
        await pump(1);
        assert.equal(selRects(overlayPaint())[2], '43,174:SEL', 'next Render draws row 2');

        // Move back to row 0, then tap right arrow to cycle sound toggle.
        await assertDeferredToScheduledRender('OptMenu tap row 0', () => tap(120, ROP2_OPTMENU.y0 + 4));
        await pump(2);
        assert.equal(selRects(overlayPaint())[0], '43,134:SEL');
        await assertDeferredToScheduledRender(
          'OptMenu tap right arrow (cycleRoP2TitleOption)',
          () => tap(ROP2_OPTMENU.zones.arrowRight.x + 4, ROP2_OPTMENU.y0 + 4),
        );
        await pump(2);
        assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');

        // Two-tap row 7 -> NetMenu state 4 at OptMenu_Render tail.
        const row7Y = ROP2_OPTMENU.y0 + 7 * ROP2_OPTMENU.step + 4;
        await assertDeferredToScheduledRender('OptMenu first tap row 7', () => tap(120, row7Y));
        await pump(2);
        assert.equal(selRects(overlayPaint())[7], '43,274:SEL');
        await assertDeferredToScheduledRender('OptMenu second tap row 7 -> NetMenu state 4', () => tap(120, row7Y));
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-opt-menu', 'activation tap still draws OptMenu_Render before tail consume');
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-net-manage', 'NetMenu_Render state 4 paints on next timerCB');
        assert.notEqual(overlayPaint()?.cancel, null, 'state 4 paints cancel corner');

        // CLR after first OptMenu_Render returns to OptMenu row 7 without unscheduled paint.
        await assertDeferredToScheduledRender('NetMenu state 4 CLR after first Render', () => key('Escape'));
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');
        assert.equal(selRects(overlayPaint())[7], '43,274:SEL');

        // Cancel corner tap on OptMenu closes at OptMenu_Render tail.
        await assertDeferredToScheduledRender('OptMenu cancel tap', () => tap(190, 370));
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-opt-menu', 'cancel tap frame still draws OptMenu_Render');
        assert.equal(dataset().rop2OptOverlay, 'closed');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
      },
    },
    {
      id: 'netmanage-states-4-6-20-24-23-before-and-after-first-render',
      callers: [
        'applyRoP2TitleNetManage',
        'rop2TitleOptionsKey',
        'rop2TitleOptionsTap',
        'netManageFrame',
      ],
      nativeRef: 'NetMenu_Render @0x6b9e0, NetMenu_clearKey @0x6c858, NetMenu_KeyPressed @0x6cc3c, Network_CheckConnTime @0x6978c',
      async run() {
        // Before first OptMenu_Render: touch-open Options -> Up+Enter+Enter (state 6) -> CLR exit-root.
        const optRow = ROP2_MAIN_MENU_ROWS[1];
        await host.menuTo(1);
        await pump(1);
        await assertDeferredToScheduledRender('MenuFrame touch Options', () => tap(optRow.origin.x, optRow.origin.y));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(overlayPaint(), null);
        await assertDeferredToScheduledRender('Up+Enter+Enter -> NetMenu state 6 before first OptMenu_Render', () => {
          key('ArrowUp');
          key('Enter');
          key('Enter');
        });
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-net-manage');
        assert.notEqual(overlayPaint()?.cancel, null, 'state 6 paints cancel corner');
        await assertDeferredToScheduledRender('NetMenu state 6 CLR exit-root', () => key('Escape'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(dataset().rop2TitleSel, 'menu:0');

        // After first OptMenu_Render: touch through 4 -> 6 -> 20 -> 24 -> timer 23 -> tap OK exit-root.
        await host.openTitleOptions();
        await pump(1);
        await assertDeferredToScheduledRender('Up+Enter -> NetMenu state 4', () => {
          key('ArrowUp');
          key('Enter');
        });
        await pump(1);
        const state4Texts = auditTexts(overlayPaint());
        assert.ok(state4Texts.length > 0);
        assert.notEqual(overlayPaint()?.cancel, null);

        await assertDeferredToScheduledRender('NetMenu state 4 tap -> state 6', () => tap(120, 200));
        await pump(1);
        assert.deepEqual(auditTexts(overlayPaint()), state4Texts, 'NetMenu_Render draws state 4 before tail checkTouchPoint');
        await pump(1);
        const state6Texts = auditTexts(overlayPaint());
        assert.notDeepEqual(state6Texts, state4Texts, 'next Render draws state 6');

        await assertDeferredToScheduledRender('NetMenu state 6 tap -> state 20', () => tap(120, 200));
        await pump(1);
        assert.deepEqual(auditTexts(overlayPaint()), state6Texts, 'NetMenu_Render draws state 6 before tail consume');
        await pump(1);
        assert.equal(selRects(overlayPaint()).length, 2, 'next Render draws state 20 Yes/No');
        assert.equal(overlayPaint()?.cancel, null, 'state 20 omits cancel corner');

        // State 20 cursor defaults to 0 (아니오 at right zone 132..198, y 289..305).
        await assertDeferredToScheduledRender('NetMenu state 20 tap No -> state 24', () => tap(150, 295));
        await pump(1);
        assert.equal(selRects(overlayPaint()).length, 2, 'NetMenu_Render draws state 20 before tail consume');
        await pump(1);
        assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting');

        for (let i = 0; i < 320 && overlayPaint()?.kind !== 'rop2-net-manage'; i += 1) {
          await pump(1);
        }
        assert.equal(overlayPaint()?.kind, 'rop2-net-manage');
        assert.deepEqual(auditTexts(overlayPaint()), ['네트워크 접속에 실패하였습니다.', 'OK']);

        await assertDeferredToScheduledRender('NetMenu state 23 tap OK -> exit-root', () => tap(120, 295));
        await pump(1);
        assert.deepEqual(auditTexts(overlayPaint()), ['네트워크 접속에 실패하였습니다.', 'OK'],
          'NetMenu_Render draws state 23 before tail exit-root');
        assert.equal(dataset().rop2OptOverlay, 'closed');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(dataset().rop2TitleSel, 'menu:0');
      },
    },
    {
      id: 'menuframe-root-key-touch-clr',
      callers: ['rop2Host.title.handleKey', 'rop2Host.title.handlePointer', 'rop2Host.title.paint'],
      nativeRef: 'MenuFrame_KeyPressed @0x63fd0, MenuFrame_Render @0x63e24',
      async run() {
        await host.menuTo(0);
        await pump(1);
        await assertDeferredToScheduledRender('MenuFrame ArrowDown', () => key('ArrowDown'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(dataset().rop2TitleSel, 'menu:1');

        await assertDeferredToScheduledRender('MenuFrame CLR swallowed', () => key('Escape'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(dataset().rop2TitleSel, 'menu:1');

        const helpRow = ROP2_MAIN_MENU_ROWS[2];
        await assertDeferredToScheduledRender('MenuFrame tap move row 2', () => tap(helpRow.origin.x, helpRow.origin.y));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(dataset().rop2TitleSel, 'menu:2');
      },
    },
    {
      id: 'helpmenu-key-touch-clr-before-and-after-first-render',
      callers: ['rop2Host.title (phase=help)'],
      nativeRef: 'HelpMenu_OnMsgOpen @0x46148, HelpMenu_KeyPressed @0x46370, HelpMenu_Render @0x485d8 -> @0x4876c HelpMenu_checkTouchPoint @0x45fc4',
      async run() {
        await host.menuTo(2);
        await pump(1);
        await assertDeferredToScheduledRender('Help open+Right+CLR before first Render', () => {
          key('Enter');
          key('ArrowRight');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        await assertDeferredToScheduledRender('Help open key', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-title-help');
        assert.equal(helpSelectedTab(titlePaint()), 0);

        await assertDeferredToScheduledRender('Help ArrowRight after first Render', () => key('ArrowRight'));
        await pump(1);
        assert.equal(helpSelectedTab(titlePaint()), 1);

        const tab2X = ROP2_HELPMENU.tabs.x0 + 2 * ROP2_HELPMENU.tabs.step + 2;
        const tabY = ROP2_HELPMENU.tabs.y + 4;
        await assertDeferredToScheduledRender('Help tap tab 2', () => tap(tab2X, tabY));
        await pump(1);
        assert.equal(helpSelectedTab(titlePaint()), 1, 'HelpMenu_Render draws section 1 before tail checkTouchPoint');
        await pump(1);
        assert.equal(helpSelectedTab(titlePaint()), 2);

        await assertDeferredToScheduledRender('Help tap cancel', () => tap(190, 370));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-title-help', 'HelpMenu_Render draws before tail cancel');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
      },
    },
    {
      id: 'netmenu-ranking-and-cash-key-touch-clr-before-and-after-first-render',
      callers: ['rop2Host.title (phase=net, phase=cash)'],
      nativeRef: 'NetMenu_KeyPressed @0x6ce54, NetMenu_Render @0x6b9e0 -> @0x6bca0 NetMenu_checkTouchPoint @0x6a368',
      async run() {
        // Ranking (MenuFrame row 3)
        await host.menuTo(3);
        await pump(1);
        await assertDeferredToScheduledRender('Net ranking open+Left+CLR before first Render', () => {
          key('Enter');
          key('ArrowLeft');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        await assertDeferredToScheduledRender('Net ranking open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-net-popup');
        await assertDeferredToScheduledRender('Net ranking ArrowLeft', () => key('ArrowLeft'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-net-popup');
        await assertDeferredToScheduledRender('Net ranking tap cancel', () => tap(190, 370));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-net-popup', 'NetMenu_Render draws before tail cancel');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        // Cash shop (MenuFrame row 4)
        await host.menuTo(4);
        await pump(1);
        await assertDeferredToScheduledRender('Cash shop open+Down+CLR before first Render', () => {
          key('Enter');
          key('ArrowDown');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        await assertDeferredToScheduledRender('Cash shop open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-cash-shop');
        await assertDeferredToScheduledRender('Cash shop ArrowDown', () => key('ArrowDown'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-cash-shop');
        assert.equal(dataset().rop2TitleSel, 'cash:30,1');
        await assertDeferredToScheduledRender('Cash shop tap cancel', () => tap(190, 370));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-cash-shop', 'NetMenu_Render draws cash shop before tail cancel');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
      },
    },
    {
      id: 'quitapp-key-touch-clr-before-and-after-first-render',
      callers: ['rop2Host.title (phase=quit)'],
      nativeRef: 'QuitApp_OnMsgOpen @0x63350, QuitApp_KeyPressed @0x63390, QuitApp_Render @0x636c0 -> @0x63888 QuitApp_checkTouchPoint @0x63138',
      async run() {
        await host.menuTo(5);
        await pump(1);
        await assertDeferredToScheduledRender('QuitApp open+Left+CLR before first Render', () => {
          key('Enter');
          key('ArrowLeft');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        await assertDeferredToScheduledRender('QuitApp open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-quit-app');
        await assertDeferredToScheduledRender('QuitApp ArrowLeft', () => key('ArrowLeft'));
        await pump(1);
        assert.deepEqual(selRects(titlePaint()), ['40,251:SEL', '134,251:-']);
        await assertDeferredToScheduledRender('QuitApp CLR', () => key('Escape'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
      },
    },
    {
      id: 'saved-run-netmanage-5-7-startmenu-newgame-resreq',
      callers: [
        'applyRoP2TitleNetManage (states 5, 7)',
        'rop2Host.title (phase=start, confirm, resreq)',
      ],
      nativeRef: 'StartMenu_Render @0x73f68, NewGame_Render @0x75650, ResReQ_Render @0x74a34, NetMenu states 5/7 @0x6cfd8',
      async run() {
        host.store.set('roomofprey2.save.at', JSON.stringify({
          format: 'roomofprey2-native-save-v1',
          savedAtMs: 1,
          at: '00'.repeat(RUN_SAVE_BYTES),
          ia: '00'.repeat(ITEM_SAVE_BYTES),
        }));

        // Saved-run NetManage: state 4 -> 5 -> 7 -> No (4) -> double CLR (Options -> MenuFrame).
        await host.openTitleOptions();
        await pump(1);
        await assertDeferredToScheduledRender('NetManage 4 -> 5 with run save', () => {
          key('ArrowUp');
          key('Enter');
          key('Enter');
        });
        await pump(1);
        assert.deepEqual(selRects(overlayPaint()), ['42,289:SEL', '132,289:-'], 'state 5 opens with Yes selected');
        await assertDeferredToScheduledRender('NetManage 5 Yes -> 7', () => key('Enter'));
        await pump(1);
        assert.deepEqual(selRects(overlayPaint()), ['42,289:-', '132,289:SEL'], 'state 7 opens with No selected');
        await assertDeferredToScheduledRender('NetManage 7 No -> 4', () => key('Enter'));
        await pump(1);
        assert.notEqual(overlayPaint()?.cancel, null, 'state 4 paints cancel corner');
        await assertDeferredToScheduledRender('NetManage 4 CLR + OptMenu CLR back-to-back', () => {
          key('Escape');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
        assert.equal(overlayPaint(), null);

        // StartMenu before & after first Render
        await host.menuTo(0);
        await pump(1);
        await assertDeferredToScheduledRender('StartMenu open+Down+CLR before first Render', () => {
          key('Enter');
          key('ArrowDown');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');

        await assertDeferredToScheduledRender('StartMenu open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');
        assert.equal(dataset().rop2TitleSel, 'start:1', 'saved run defaults StartMenu to row 1');

        await assertDeferredToScheduledRender(
          'StartMenu tap row 0',
          () => tap(120, ROP2_START_MENU.rowYs[0] + 4),
        );
        await pump(1);
        assert.equal(selectedIndex(titlePaint()), 1, 'StartMenu_Render draws pre-tap row 1 before tail consume');
        await pump(1);
        assert.equal(selectedIndex(titlePaint()), 0);

        // NewGame confirm before & after first Render
        await assertDeferredToScheduledRender('NewGame confirm open+Left+CLR before first Render', () => {
          key('Enter');
          key('ArrowLeft');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');

        await assertDeferredToScheduledRender('NewGame confirm open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-confirm');
        await assertDeferredToScheduledRender(
          'NewGame confirm tap Yes move',
          () => tap(ROP2_CONFIRM_POPUP.rows.entry0x + 8, ROP2_CONFIRM_POPUP.rows.y + 4),
        );
        await pump(1);
        assert.equal(selectedIndex(titlePaint()), 1, 'NewGame_Render draws pre-tap choice before tail consume');
        await pump(1);
        assert.equal(selectedIndex(titlePaint()), 0);
        await assertDeferredToScheduledRender('NewGame confirm tap cancel', () => tap(190, 370));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-confirm', 'NewGame_Render draws before tail cancel');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');

        // ResReQ before & after first Render
        await host.subMenuTo('start', 2);
        await assertDeferredToScheduledRender('Restart confirm open', () => key('Enter'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-confirm');
        await assertDeferredToScheduledRender('Confirm Yes -> ResReQ + Left + CLR before first ResReQ_Render', () => {
          key('ArrowLeft');
          key('Enter');
          key('ArrowLeft');
          key('Escape');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');

        await assertDeferredToScheduledRender('Re-open Restart -> ResReQ', () => {
          key('Enter');
          key('ArrowLeft');
          key('Enter');
        });
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-resreq');
        await assertDeferredToScheduledRender('ResReQ ArrowLeft', () => key('ArrowLeft'));
        await pump(1);
        assert.deepEqual(selRects(titlePaint()), ['42,289:SEL', '132,289:-']);
        await assertDeferredToScheduledRender('ResReQ tap cancel', () => tap(190, 370));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-resreq', 'ResReQ_Render draws before tail cancel');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');
      },
    },
    {
      id: 'collection-hub-touch-activation-and-render-tail',
      callers: [
        'rop2Host.title (StartMenu -> CollectionHub)',
        'rop2CollectionHub.handleKey',
        'rop2CollectionHub.handlePointer',
        'rop2CollectionHub.paint',
      ],
      nativeRef: 'StartMenu_Render @0x73f68 -> @0x74080 StartMenu_checkTouchPoint @0x73e54 -> Collection_OnMsgOpen @0x735b0, Collection_Render @0x744c0 -> @0x7472c Collection_checkTouchPoint @0x73ba4',
      async run() {
        await host.subMenuTo('start', 3);
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');

        await assertDeferredToScheduledRender(
          'StartMenu tap row 3 (Collection)',
          () => tap(120, ROP2_START_MENU.rowYs[3] + 4),
        );
        await pump(1);
        assert.equal(dataset().rop2CollectionView, 'main', 'Collection_OnMsgOpen ran at StartMenu_Render tail');
        assert.equal(titlePaint()?.kind, 'rop2-start-menu',
          'StartMenu_Render @0x73f68 paints StartMenu on the activation frame');
        assert.equal(collectionPaint(), null,
          'Collection_OnMsgOpen @0x735b0 does not paint on the StartMenu activation frame');

        const collectionRowWidths = () => (collectionPaint()?.rects ?? [])
          .filter((r) => r.h === 16)
          .map((r) => r.w);

        // Interleaved key before first Collection_Render
        await assertDeferredToScheduledRender('Collection ArrowDown before first Render', () => key('ArrowDown'));
        await pump(1);
        assert.equal(collectionPaint()?.kind, 'rop2-collection');
        assert.equal(collectionPaint()?.view, 'main');
        assert.deepEqual(collectionRowWidths(), [132, 144, 132], 'first Collection_Render paints moved row 1 selected');

        // Touch move to row 0: consuming Collection_Render draws row 1, next draws row 0.
        const mainRow0Y = ROP2_COLLECTION_MAIN.rowYs[0] + 4;
        await assertDeferredToScheduledRender('Collection tap row 0 move', () => tap(120, mainRow0Y));
        await pump(1);
        assert.deepEqual(collectionRowWidths(), [132, 144, 132], 'Collection_Render draws pre-tap row 1 before tail consume');
        await pump(1);
        assert.deepEqual(collectionRowWidths(), [144, 132, 132], 'next Collection_Render draws row 0 selected');

        // Touch activate row 0 -> EndMenu: consuming frame draws main, next draws endmenu.
        await assertDeferredToScheduledRender('Collection tap row 0 activate EndMenu', () => tap(120, mainRow0Y));
        await pump(1);
        assert.equal(collectionPaint()?.view, 'main', 'Collection_Render draws main before tail activate');
        assert.equal(dataset().rop2CollectionView, 'endmenu');
        await pump(1);
        assert.match(dataset().rop2CollectionPaint ?? '', /"view":"endmenu"/);

        // CLR from EndMenu -> main without immediate paint.
        await assertDeferredToScheduledRender('EndMenu CLR -> Collection main', () => key('Escape'));
        await pump(1);
        assert.equal(collectionPaint()?.view, 'main');

        // Cancel tap from Collection main -> StartMenu: consuming frame draws Collection main, next draws StartMenu.
        await assertDeferredToScheduledRender('Collection main tap cancel -> StartMenu', () => tap(190, 370));
        await pump(1);
        assert.equal(collectionPaint()?.view, 'main', 'Collection_Render draws main before tail cancel');
        assert.equal(titlePaint(), null, 'StartMenu_OnMsgOpen does not paint on Collection cancel frame');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-start-menu');

        await assertDeferredToScheduledRender('StartMenu CLR -> MenuFrame', () => key('Escape'));
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu');
      },
    },
    {
      id: 'ingame-quittomenu-and-netmanage-handoff-to-menuframe',
      callers: [
        'executeRoP2MenuIntent (quitToMenu)',
        'executeRoP2MenuIntent (netmanageHandoff)',
        'renderRoP2MenuFrame (!rop2GameStarted guard)',
      ],
      nativeRef: 'QuitGame_KeyPressed @0x46354 -> LoadFrame_setLoadWhat(5) @0x5b598, NetMenu_clearKey @0x6c8fc -> MenuFrame_OnMsgOpen(1) @0x63bb0',
      async run() {
        const seedVisitedRoom2 = () => {
          const rec = decodeRunSave(new Uint8Array(RUN_SAVE_BYTES));
          rec.mapId = 2;
          rec.eventBytes = new Uint8Array(rec.eventBytes.length).fill(0xff);
          const hex = Array.from(encodeRunSave(rec), (b) => b.toString(16).padStart(2, '0')).join('');
          host.store.set('roomofprey2.save.at', JSON.stringify({
            format: 'roomofprey2-native-save-v1',
            savedAtMs: 1,
            at: hex,
            ia: '00'.repeat(ITEM_SAVE_BYTES),
          }));
        };

        // 1. Continue into idle room 2 -> GameMenu -> SYS -> 게임종료 -> 예 (quitToMenu).
        seedVisitedRoom2();
        await host.openStartMenu();
        await host.subMenuTo('start', 1);
        key('Enter');
        await pump(1);
        key('Enter'); // confirm Continue (default 예)
        await host.waitFor((d) => d.rop2State === 'idle', 'continue room 2 idle');
        // S05-08: GameFrame_extern_init @0x42938/@0x429cc starts _iKeyCode at 0 (not -9999);
        // the first scheduled GameFrame_Process / KeyProc (@0x44d3c -> @0x44f3c) spends it.
        await pump(1);

        key('Escape'); // openRoP2NativeMenu
        await host.waitFor((d) => d.rop2Menu === 'open', 'in-game GameMenu open');
        key('ArrowLeft'); // overview cursor -> tab 5 (SYS)
        await pump(1);
        key('Enter'); // install SYS leaf
        await pump(1);
        key('ArrowDown');
        key('ArrowDown');
        key('ArrowDown'); // row 3 = 게임종료
        await pump(1);
        key('Enter'); // QuitGame Yes/No confirm (default 아니오)
        await pump(1);
        key('ArrowRight'); // toggle -> 예
        await pump(1);

        await assertDeferredToScheduledRender('in-game quitToMenu Yes', () => key('Enter'));
        assert.equal(dataset().rop2State, 'title');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'MenuFrame_Render @0x63e24 first paints on scheduled timerCB');

        // 2. Continue into idle room 2 -> GameMenu -> Options (tab 4) -> row 7 -> NetMenu state 4 -> state 6 -> CLR (netmanageHandoff).
        seedVisitedRoom2();
        await host.openStartMenu();
        await host.subMenuTo('start', 1);
        key('Enter');
        await pump(1);
        key('Enter');
        await host.waitFor((d) => d.rop2State === 'idle', 'continue room 2 idle (netmanageHandoff)');

        host.store.delete('roomofprey2.save.at'); // absent KG/run save so state 4 OK enters state 6
        key('Escape');
        await host.waitFor((d) => d.rop2Menu === 'open', 'in-game GameMenu open (Options)');
        key('ArrowLeft');
        key('ArrowLeft'); // overview cursor -> tab 4 (Options)
        await pump(1);
        key('Enter'); // install Options leaf
        await pump(1);
        key('ArrowUp'); // wrap to row 7 (게임데이터관리)
        await pump(1);
        key('Enter'); // NetMenu state 4
        await pump(1);
        key('Enter'); // NetMenu state 4 -> state 6
        await pump(1);

        await assertDeferredToScheduledRender('in-game netmanageHandoff state 6 CLR', () => key('Escape'));
        assert.equal(dataset().rop2State, 'title');
        await pump(1);
        assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'MenuFrame_Render @0x63e24 first paints on scheduled timerCB');
        assert.equal(dataset().rop2TitleSel, 'menu:0');
      },
    },
  ];

  for (const entry of CALLER_TABLE) {
    await entry.run();
  }
});
