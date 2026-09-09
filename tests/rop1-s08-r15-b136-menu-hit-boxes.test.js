/**
 * Approved ROP1-B136 (S08-01, round 15).
 *
 * Native MainFrame_isPointInZone 0x4db3c..0x4db68 accepts both rectangle
 * edges (hit iff x <= px <= x+w and y <= py <= y+h); MainFrame_isPointInLine
 * 0x4db1c..0x4db34 is inclusive the same way. GMenuFrame_checkTouchPoint
 * 0x3b368 -> Menu_ProcessTouchMenuList 0x51c64 scans the 30x22 overview icon
 * zones with pitch 22 and takes the first hit, so the APK's shared row
 * y=113+22i selects icon i. Approved ROP1-B136 (the same rule as ROP1-B131
 * for the minigames) makes every Pack-1 menu zone end one pixel earlier on
 * the right/bottom edge so it matches its drawn art; the shared row then
 * belongs to the next icon.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNativeMenu,
  slotAt,
  popupAt,
  transferRowAt,
  overviewTabAt,
  inCancel,
  inOverviewContent,
} from '../src/ui/native-menu.js';
import {
  createOptionsMenu,
  createQuitMenu,
  createCharacterList,
  buildCharacterRows,
  optionsTouch,
  quitTouch,
  characterListTouch,
  optionRowZone,
  CHAR_SCROLLBAR,
  CANCEL_ZONE,
  HELP_GEOMETRY,
  helpTitleBar,
  helpTouch,
  createHelpMenu,
} from '../src/ui/native-secondary-menu.js';
import { isMinimapCancelPoint, MINIMAP_CANCEL_RECT } from '../src/game/minimap.js';
import {
  createNativeTitleMenu,
  mountNativeTitleMenu,
  pointInRect,
  endingCellRect,
  endingIdAtPoint,
  MAIN_TOUCH_RECTS,
  NEW_TOUCH_RECTS,
  FRESH_TOUCH_RECTS,
  CONTINUE_TOUCH,
  CANCEL_TOUCH_RECT,
} from '../src/ui/native-title-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { readFileSync } from 'node:fs';

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', import.meta.url), 'utf8',
)));

test('ROP1-B136: the overview icon shared row belongs to the next icon', () => {
  // GMenuFrame_checkTouchPoint 0x3b368 / Menu_ProcessTouchMenuList 0x51c64:
  // overviewTabTouch is x4,w30,y0 91,h22,step22.
  assert.equal(overviewTabAt(19, 112), 0);
  assert.equal(overviewTabAt(19, 113), 1);
  assert.equal(overviewTabAt(19, 134), 1);
  assert.equal(overviewTabAt(19, 135), 2);
  assert.equal(overviewTabAt(34, 113), -1, 'right edge x34 is outside the 4..33 icon zone');
  // Approved ROP1-B165 (S10-03): the choice-reference overview paints and now
  // tests the same ordinary 30x22 list (tabs 1/2 only), so the same strict
  // upper bounds apply; the old 15x15 leaf strip is gone from this screen.
  assert.equal(overviewTabAt(27, 131, true), 1);
  assert.equal(overviewTabAt(28, 131, true), 1);
  assert.equal(overviewTabAt(20, 132, true), 1);
  assert.equal(overviewTabAt(20, 134, true), 1);
  assert.equal(overviewTabAt(20, 135, true), 2);
  assert.equal(overviewTabAt(20, 139, true), 2);
  assert.equal(overviewTabAt(33, 124, true), 1);
  assert.equal(overviewTabAt(34, 124, true), -1);
  assert.equal(overviewTabAt(20, 157, true), -1, 'row 3 stays locked in the choice reference');
  const menu = createNativeMenu();
  menu.open(4);
  menu.touchTab(overviewTabAt(19, 113));
  assert.equal(menu.snapshot().tab, 1, 'the shared row selects the next tab in the owner');
});

test('ROP1-B136: notebook, cancel and minimap zones reject the native inclusive edge', () => {
  // MainFrame_checkPointCancel 0x4dc94: (188,368,50,30), glyph at (220,380).
  assert.equal(inCancel(188, 368), true);
  assert.equal(inCancel(237, 397), true);
  assert.equal(inCancel(238, 398), false);
  assert.equal(inCancel(238, 397), false);
  assert.equal(inCancel(237, 398), false);
  // GMenuFrame_checkPointGameMenuNote 0x3a914: (67,120,130,130).
  assert.equal(inOverviewContent(196, 249), true);
  assert.equal(inOverviewContent(197, 250), false);
  // Menu_ProcessTouchTable 0x51d30 bag cells use the native 19px immediate.
  assert.equal(slotAt(81, 142), 0);
  assert.equal(slotAt(82, 142), -1);
  assert.equal(slotAt(81, 143), -1);
  assert.equal(popupAt(110, 195), 0);
  assert.equal(popupAt(111, 196), -1);
  assert.equal(transferRowAt(130), 0);
  assert.equal(transferRowAt(131), -1);
  // MainFrame_ElementPointCancel 0x4dad0 minimap zone (188,368,50,30).
  assert.deepEqual([...MINIMAP_CANCEL_RECT], [188, 368, 50, 30]);
  assert.equal(isMinimapCancelPoint(237, 397), true);
  assert.equal(isMinimapCancelPoint(238, 398), false);
  assert.equal(isMinimapCancelPoint(238, 397), false);
  assert.equal(isMinimapCancelPoint(237, 398), false);
});

test('ROP1-B136: system option and quit row edges end one pixel earlier', () => {
  const row0 = optionRowZone('ingame', 0, 240, 400, 1);
  // Approved ROP1-B220 (S05-T13): the selected underline paints through
  // rowY+15 (OptionMenu_drawBg 0x5aeb0..0x5aecc), so the approved row is 18
  // rows tall (118..135) instead of the native 15 (118..132).
  assert.deepEqual([row0.x, row0.y, row0.w, row0.h], [67, 118, 110, 18]);
  const options = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame' });
  const opt = (x, y) => optionsTouch(options, x, y, { packId: 1 });
  assert.equal(opt(row0.x, row0.y + 1).state.selectedRow, 0);
  assert.equal(opt(row0.x + row0.w - 1, row0.y + row0.h - 1).state.selectedRow, 0);
  assert.equal(opt(row0.x + row0.w, row0.y + 1).effect, null,
    'the old right edge x177 is outside the 110px row');
  assert.equal(opt(row0.x + row0.w - 1, row0.y + 1).effect?.type, 'options-apply',
    'the last interior column still cycles the selected row');
  assert.equal(opt(row0.x + 1, row0.y + 15).effect?.type, 'options-apply',
    'approved: the last painted underline row y133 now activates the selected row');
  assert.equal(opt(row0.x + 1, row0.y + row0.h).effect, null,
    'the first row below the underline (y136) stays outside');
  assert.equal(opt(row0.x + 1, row0.y + row0.h - 1).state.selectedRow, 0);
  assert.equal(optionsTouch(options, row0.x + 1, row0.y + 15).effect, null,
    'packs 2-6 keep the native 15-row zone (y133 outside)');

  const quit = createQuitMenu({ selectedIndex: 0 });
  assert.equal(quitTouch(quit, 67 + 49, 120).effect?.type, 'quit-action');
  assert.equal(quitTouch(quit, 67 + 50, 120).effect, null);
});

test('ROP1-B136: character and help scrollbar halves split on the strict edge', () => {
  // MainFrame_checkScrollBar 0x4de3c/0x4de90: top (x-10,y-10,35,half+10),
  // bottom (x-10,y+half,35,half+10). Strict bounds give y=161 to the lower half.
  const rows = buildCharacterRows(new Array(25).fill(1), catalogs);
  const list = createCharacterList({ rows, selectedIndex: 0 });
  assert.equal(list.pageCount, 5);
  assert.equal(characterListTouch(list, CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y + 44 - 1).state.selectedIndex, 24,
    'last upper-half pixel keeps UP');
  assert.equal(characterListTouch(list, CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y + 44).state.selectedIndex, 1,
    'shared edge is DOWN');

  const geo = HELP_GEOMETRY.ingame;
  const bar = helpTitleBar(geo.title.x, geo.title.y);
  assert.equal(helpTouch(createHelpMenu({ topic: 0, phase: 'ingame' }), bar.leftZone.x, bar.leftZone.y).state.topic, 7);
  assert.equal(helpTouch(createHelpMenu({ topic: 0, phase: 'ingame' }), bar.leftZone.x + 15, bar.leftZone.y).state.topic, 0,
    'right edge of the left arrow is outside its 15px zone');
  assert.equal(helpTouch(createHelpMenu({ topic: 0, phase: 'ingame' }), bar.rightZone.x, bar.rightZone.y).state.topic, 1);
  assert.equal(helpTouch(createHelpMenu({ topic: 0, phase: 'ingame' }), bar.rightZone.x + 15, bar.rightZone.y).state.topic, 0,
    'right edge of the right arrow is outside its 15px zone');
});

test('ROP1-B136: the common cancel zone still contains its drawn glyph', () => {
  assert.equal(inCancel(220, 380), true);
  assert.equal(inCancel(CANCEL_ZONE.x, CANCEL_ZONE.y), true);
  assert.equal(isMinimapCancelPoint(220, 380), true);
});

test('ROP1-B136 (S08-V01): MenuFrame main rows and NewGame rows reject their inclusive right/bottom edges', () => {
  // MenuFrame_checkTouchPoint 0x51eb0 -> Menu_ProcessTouchMenuList 0x51c64:
  // MenuFrame_Initialize 0x52258..0x52264 sets w=240, h=30, gap=37 at origin (0, 99).
  assert.equal(pointInRect(120, 128, MAIN_TOUCH_RECTS[0]), true);
  assert.equal(pointInRect(239, 128, MAIN_TOUCH_RECTS[0]), true);
  assert.equal(pointInRect(120, 129, MAIN_TOUCH_RECTS[0]), false);
  assert.equal(pointInRect(120, 130, MAIN_TOUCH_RECTS[0]), false);
  assert.equal(pointInRect(240, 110, MAIN_TOUCH_RECTS[0]), false);

  for (const deferMainMenuTouch of [false, true]) {
    const main = createNativeTitleMenu({ deferMainMenuTouch });
    main.skipTitleGate();
    main.pressKey('ok');
    assert.equal(main.state.view, 'main');
    // Approved ROP1-B213 (S05-T06): row 0 is the selected row, whose painted
    // frame-12 label reaches y134, so y129 now confirms row 0. The native
    // strict upper bound is asserted here on an UNSELECTED row (row 1 ends at
    // y165): (120,166)/(120,167) stay outside while row 0 owns y129.
    const selectedTail = createNativeTitleMenu({ deferMainMenuTouch });
    selectedTail.skipTitleGate();
    selectedTail.pressKey('ok');
    selectedTail.touch(120, 129);
    if (deferMainMenuTouch) selectedTail.commitPaint({ ...selectedTail.paintIdentity(), view: 'main' });
    assert.equal(selectedTail.state.view, 'new',
      `selected row 0 painted tail y=129 confirms (defer=${deferMainMenuTouch})`);
    for (const [x, y] of [[120, 166], [120, 167], [240, 110]]) {
      const rejected = main.touch(x, y);
      if (deferMainMenuTouch) {
        main.commitPaint({ ...main.paintIdentity(), view: 'main' });
        assert.equal(main.consumePaintIntent(), null);
      } else {
        assert.equal(rejected.changed, false);
        assert.equal(rejected.intent, null);
      }
      assert.equal(main.state.view, 'main', `main (${x},${y}) defer=${deferMainMenuTouch}`);
      assert.equal(main.state.mainSelected, 0);
    }
    main.touch(120, 128);
    if (deferMainMenuTouch) main.commitPaint({ ...main.paintIdentity(), view: 'main' });
    assert.equal(main.state.view, 'new', `last interior row y=128 activates row 0 (defer=${deferMainMenuTouch})`);
  }

  for (let i = 0; i < MAIN_TOUCH_RECTS.length; i += 1) {
    const c = createNativeTitleMenu();
    c.skipTitleGate();
    c.pressKey('ok');
    c.pressKey('up'); // move selection to row 4 so rows 0..3 select on first hit
    if (i === 4) c.pressKey('up');
    const bottomEdge = 129 + 37 * i;
    assert.equal(c.touch(120, bottomEdge).changed, false, `main row ${i} rejects y=${bottomEdge}`);
    assert.equal(c.touch(120, bottomEdge - 1).changed, true, `main row ${i} accepts y=${bottomEdge - 1}`);
    assert.equal(c.state.mainSelected, i);
  }

  // NewGame_checkTouchPoint 0x59e70 -> Menu_ProcessTouchMenuList 0x51c64:
  // NewGame_SetElementFunc 0x59f08..0x59f14 sets w=240, h=30, gap=37; NewGame_Render 0x5a410/0x5a504..0x5a510 passes origin (0, 136).
  for (const deferNewMenuTouch of [false, true]) {
    const ng = createNativeTitleMenu({ deferNewMenuTouch });
    ng.skipTitleGate();
    ng.pressKey('ok');
    ng.pressKey('ok');
    assert.equal(ng.state.view, 'new');
    // Approved ROP1-B213 (S05-T06): new row 0 is selected and its painted
    // frame-12 label reaches y173, so the native strict bound is asserted on
    // the unselected row 1 (ends y202): y203/y204 stay outside.
    const selectedNewTail = createNativeTitleMenu({ deferNewMenuTouch });
    selectedNewTail.skipTitleGate();
    selectedNewTail.pressKey('ok');
    selectedNewTail.pressKey('ok');
    selectedNewTail.touch(120, 166);
    if (deferNewMenuTouch) selectedNewTail.commitPaint({ ...selectedNewTail.paintIdentity(), view: 'new' });
    assert.equal(selectedNewTail.state.view, 'confirm',
      'selected new row 0 painted tail y=166 confirms');
    for (const [x, y] of [[120, 203], [120, 204], [240, 150]]) {
      ng.touch(x, y);
      if (deferNewMenuTouch) ng.commitPaint({ ...ng.paintIdentity(), view: 'new' });
      assert.equal(ng.state.view, 'new', `new (${x},${y}) defer=${deferNewMenuTouch}`);
      assert.equal(ng.state.newSelected, 0);
    }
    ng.touch(120, 165);
    if (deferNewMenuTouch) ng.commitPaint({ ...ng.paintIdentity(), view: 'new' });
    assert.equal(ng.state.view, 'confirm', `last interior row y=165 activates new row 0 (defer=${deferNewMenuTouch})`);
  }

  for (let i = 0; i < NEW_TOUCH_RECTS.length; i += 1) {
    const c = createNativeTitleMenu();
    c.skipTitleGate();
    c.pressKey('ok');
    c.pressKey('ok');
    c.pressKey('up'); // row 2
    if (i === 2) c.pressKey('up');
    const bottomEdge = 166 + 37 * i;
    assert.equal(c.touch(120, bottomEdge).changed, false, `new row ${i} rejects y=${bottomEdge}`);
    assert.equal(c.touch(120, bottomEdge - 1).changed, true, `new row ${i} accepts y=${bottomEdge - 1}`);
    assert.equal(c.state.newSelected, i);
  }
});

test('ROP1-B136 (S08-V01): fresh/continue confirmation zones and shared x=120 edge use strict upper bounds', () => {
  // NewGameSub_checkTouchPoint 0x59744 -> MainFrame_checkPointSelectTwo 0x4dda0:
  // FRESH_TOUCH_RECTS = [[65, 252, 55, 25], [120, 252, 55, 25]].
  // Strict bounds make shared x=120 belong to option 1 (No) instead of option 0 (Yes).
  assert.equal(pointInRect(119, 276, FRESH_TOUCH_RECTS[0]), true);
  assert.equal(pointInRect(120, 260, FRESH_TOUCH_RECTS[0]), false);
  assert.equal(pointInRect(120, 260, FRESH_TOUCH_RECTS[1]), true);
  assert.equal(pointInRect(174, 276, FRESH_TOUCH_RECTS[1]), true);
  assert.equal(pointInRect(175, 260, FRESH_TOUCH_RECTS[1]), false);
  assert.equal(pointInRect(90, 277, FRESH_TOUCH_RECTS[0]), false);

  for (const deferConfirmTouch of [false, true]) {
    const fresh = createNativeTitleMenu({
      hasCheckpoint: true,
      checkpointPreview: { mapTitle: 'room', playtime: '', route: 0 },
      deferConfirmTouch,
    });
    fresh.skipTitleGate();
    for (const key of ['ok', 'ok', 'up', 'ok', 'left']) fresh.pressKey(key);
    assert.deepEqual({ view: fresh.state.view, sel: fresh.state.confirm?.sel }, { view: 'confirm', sel: 0 });

    for (const [x, y] of [[175, 260], [90, 277]]) {
      fresh.touch(x, y);
      if (deferConfirmTouch) assert.equal(fresh.beginConfirmRender().intent, null);
      if (deferConfirmTouch) fresh.endConfirmRender();
      assert.deepEqual({ view: fresh.state.view, sel: fresh.state.confirm?.sel }, { view: 'confirm', sel: 0 });
    }

    // Shared x=120 selects option 1 (No) instead of confirming option 0 (Yes).
    const shared = fresh.touch(120, 260);
    const sharedIntent = deferConfirmTouch ? fresh.beginConfirmRender().intent : shared.intent;
    if (deferConfirmTouch) fresh.endConfirmRender();
    assert.equal(sharedIntent, null);
    assert.deepEqual({ view: fresh.state.view, sel: fresh.state.confirm?.sel }, { view: 'confirm', sel: 1 });

    // Last interior column x=119 selects option 0 (Yes).
    fresh.touch(119, 276);
    if (deferConfirmTouch) {
      assert.equal(fresh.beginConfirmRender().intent, null);
      fresh.endConfirmRender();
    }
    assert.deepEqual({ view: fresh.state.view, sel: fresh.state.confirm?.sel }, { view: 'confirm', sel: 0 });

    // NewGameSub_checkTouchPoint 0x59890 / MainFrame_checkPointSelectList 0x4dd04:
    // CONTINUE_TOUCH = { x: 95, width: 50, height: 15, y0: 233, y1: 252 }.
    const cont = createNativeTitleMenu({
      hasCheckpoint: true,
      checkpointPreview: { mapTitle: 'room', playtime: '', route: 0 },
      endings: [1],
      deferConfirmTouch,
    });
    cont.skipTitleGate();
    for (const key of ['ok', 'ok', 'ok']) cont.pressKey(key);
    assert.deepEqual({ view: cont.state.view, sel: cont.state.confirm?.sel, maxSel: cont.state.confirm?.maxSel },
      { view: 'confirm', sel: 0, maxSel: 2 });

    // Approved ROP1-B218 (S05-T11): the selected row 0 union reaches its
    // underline bottom y255, so the old reject point (120,248) is now live and
    // is pinned by tests/rop1-s21-b218-continue-underline.test.js. Reject
    // points outside both rows remain: the old 50px right edge, the gap left
    // of the second-cycle label and the row past both unions.
    for (const [x, y] of [[145, 240], [80, 256], [120, 267]]) {
      cont.touch(x, y);
      if (deferConfirmTouch) {
        assert.equal(cont.beginConfirmRender().intent, null);
        cont.endConfirmRender();
      }
      assert.equal(cont.state.confirm.sel, 0, `continue rejects (${x},${y})`);
    }
    cont.touch(CONTINUE_TOUCH.x + CONTINUE_TOUCH.width - 1, CONTINUE_TOUCH.y1 + CONTINUE_TOUCH.height - 1); // (144, 266)
    if (deferConfirmTouch) {
      assert.equal(cont.beginConfirmRender().intent, null);
      cont.endConfirmRender();
    }
    assert.equal(cont.state.confirm.sel, 1, 'continue row 1 accepts (144, 266)');
    cont.touch(CONTINUE_TOUCH.x + CONTINUE_TOUCH.width - 1, CONTINUE_TOUCH.y0 + CONTINUE_TOUCH.height - 1); // (144, 247)
    if (deferConfirmTouch) {
      assert.equal(cont.beginConfirmRender().intent, null);
      cont.endConfirmRender();
    }
    assert.equal(cont.state.confirm.sel, 0, 'continue row 0 accepts (144, 247)');
  }
});

test('ROP1-B136 (S08-V01): EndMenu 12x14 cells and shared title CANCEL_TOUCH_RECT reject far edges while non-zone surfaces stay unchanged', () => {
  // EndMenu_checkTouchPoint 0x4c07c -> Menu_ProcessTouchTable 0x51d30;
  // KeywordMenu_OnMsgOpen 0x4cee4..0x4cef4 sets cell extent 12x14 at origin (65, 120), pitch 22x20.
  assert.deepEqual([...endingCellRect(0)], [65, 120, 12, 14]);
  assert.equal(endingIdAtPoint(76, 133), 0);
  assert.equal(endingIdAtPoint(77, 133), null);
  assert.equal(endingIdAtPoint(76, 134), null);
  assert.equal(endingIdAtPoint(77, 134), null);
  assert.equal(endingIdAtPoint(120, 193), 17);
  assert.equal(endingIdAtPoint(121, 193), null);
  assert.equal(endingIdAtPoint(120, 194), null);

  for (const deferEndingMenuTouch of [false, true]) {
    const gallery = createNativeTitleMenu({ endings: [0, 1], deferEndingMenuTouch });
    gallery.skipTitleGate();
    for (const key of ['ok', 'ok', 'down', 'down', 'ok']) gallery.pressKey(key);
    assert.equal(gallery.state.view, 'endings');
    for (const [x, y] of [[99, 133], [87, 134], [99, 134], [238, 380], [200, 398]]) {
      gallery.touch(x, y);
      if (deferEndingMenuTouch) gallery.commitPaint({ ...gallery.paintIdentity(), view: 'endings' });
      assert.equal(gallery.state.view, 'endings', `gallery (${x},${y})`);
      assert.equal(gallery.state.endingSelected, 0);
    }
    gallery.touch(98, 133);
    if (deferEndingMenuTouch) {
      assert.equal(gallery.paintState.endingSelected, 1);
      gallery.commitPaint({ ...gallery.paintIdentity(), view: 'endings' });
    }
    assert.equal(gallery.state.endingSelected, 1, 'cell 1 accepts last interior pixel (98, 133)');

    // Open ending detail and verify non-zone AnyPointOK still closes detail.
    gallery.touch(98, 133);
    if (deferEndingMenuTouch) gallery.commitPaint({ ...gallery.paintIdentity(), view: 'endings' });
    assert.equal(gallery.state.view, 'ending-detail');
    gallery.touch(239, 399);
    assert.equal(gallery.state.view, 'endings');

    // MainFrame_checkPointCancel 0x4dc94: CANCEL_TOUCH_RECT = [188, 368, 50, 30] shared with strict inCancel.
    assert.deepEqual([...CANCEL_TOUCH_RECT], [188, 368, 50, 30]);
    gallery.touch(237, 397);
    if (deferEndingMenuTouch) gallery.commitPaint({ ...gallery.paintIdentity(), view: 'endings' });
    assert.equal(gallery.state.view, 'new');
  }

  // newCancelPending also honors strict CANCEL_TOUCH_RECT.
  const deferredNew = createNativeTitleMenu({ deferNewMenuTouch: true });
  deferredNew.skipTitleGate();
  deferredNew.pressKey('ok');
  deferredNew.pressKey('ok');
  deferredNew.touch(238, 380);
  assert.equal(deferredNew.newCancelPending, false);
  deferredNew.commitPaint({ ...deferredNew.paintIdentity(), view: 'new' });
  assert.equal(deferredNew.state.view, 'new');
  deferredNew.touch(237, 397);
  assert.equal(deferredNew.newCancelPending, true);
  deferredNew.commitPaint({ ...deferredNew.paintIdentity(), view: 'new' });
  assert.equal(deferredNew.state.view, 'main');

  // Mounted DOM adapter with nativePointerCoordinates + nativePointerPress routes strict coordinates.
  const { doc, layer } = menuDocument();
  const createElement = doc.createElement;
  doc.createElement = (tag) => {
    const el = createElement(tag);
    el.removeEventListener = (type, fn) => {
      el.listeners[type] = (el.listeners[type] ?? []).filter(listener => listener !== fn);
    };
    return el;
  };
  const mountedCtrl = createNativeTitleMenu({ createdAt: 0, now: () => 10000 });
  mountedCtrl.skipTitleGate();
  mountedCtrl.pressKey('ok');
  const mounted = mountNativeTitleMenu(doc, layer, mountedCtrl, {
    nativePointerCoordinates: true,
    nativePointerPress: true,
    pointForEvent: event => ({ x: event.clientX, y: event.clientY }),
  });
  // Approved ROP1-B213 (S05-T06): the selected main row 0 band reaches y134,
  // so the strict reject point is one row past that art (y135).
  mounted.element.fire('pointerdown', { clientX: 120, clientY: 135, pointerId: 1, pointerType: 'touch', button: 0, detail: 1 });
  assert.equal(mountedCtrl.state.view, 'main');
  mounted.element.fire('pointerdown', { clientX: 120, clientY: 128, pointerId: 2, pointerType: 'touch', button: 0, detail: 1 });
  assert.equal(mountedCtrl.state.view, 'new');
  mounted.unmount();

  // Delete-notice whole-canvas acknowledgement (NewGameSub_keyPressDelete 0x596fc, non-zone) stays unchanged.
  const notice = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: 'room', playtime: '', route: 0 },
  });
  notice.skipTitleGate();
  for (const key of ['ok', 'ok', 'up', 'ok', 'left']) notice.pressKey(key);
  const startFresh = notice.pressKey('ok');
  notice.showDeleteNotice(startFresh.intent.deleteNotice);
  notice.armDeleteNotice();
  assert.equal(notice.touch(240, 400).intent?.type, 'ack-fresh-delete');
});
