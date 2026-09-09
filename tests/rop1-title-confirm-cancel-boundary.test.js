import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';

// NewGameSub_Render handles the latched cancel point while retaining the
// confirmation pixels. These state regressions complement the actual CPU pair.
function freshConfirmation(deferConfirmTouch = true) {
  const menu = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 사색의 관', playtime: '', route: 1 },
    endings: [2, 0, 0],
    deferConfirmTouch,
  });
  menu.skipTitleGate();
  menu.pressKey('ok');
  menu.pressKey('ok');
  menu.pressKey('up');
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.state.confirm.sel, 1);
  return menu;
}

// NewGameSub_Render0x59c58 consumes the current point before option draw;
// 0x59c60 re-reads maxSel. Approved ROP1-B260 (S07-01): the pack-1 port
// keeps the entered layout on that retiring frame instead of the APK's
// one-option collapse. Present/host transitions are tested separately.
function paintConfirmation(menu, plan = { ...menu.paintIdentity(), view: 'confirm' }) {
  if (!menu.isCurrentPlan(plan)) return menu.commitPaint(plan);
  const render = menu.beginConfirmRender();
  menu.commitPaint(render?.state ?? plan);
  menu.endConfirmRender();
  return render?.state ?? menu.state;
}

test('confirmation cancel retains the rendered owner until its valid paint commits', () => {
  const menu = freshConfirmation();
  const before = menu.state;
  assert.equal(menu.touch(213, 383).changed, false);
  assert.equal(menu.state.view, before.view);
  assert.deepEqual(menu.state.confirm, before.confirm);
  assert.equal(menu.isCurrentPlan(before), false, 'the stored receipt retires a pre-input plan');
  const receipt = menu.state;
  // A second point cannot replace MainFrame's first latched point.
  menu.touch(90, 257);
  assert.equal(menu.state, receipt);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.state.newSelected, 0);
  assert.equal(menu.state.anim, before.anim);
});

test('selection keys preserve a pending cancel, but stale paint cannot consume it', () => {
  const menu = freshConfirmation();
  menu.touch(213, 383);
  const stale = { ...menu.paintIdentity(), view: 'confirm' };
  menu.pressKey('left');
  assert.equal(menu.state.confirm.sel, 0);
  menu.commitPaint(stale);
  assert.equal(menu.state.view, 'confirm');
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new');
});

test('keyboard owner change clears the old cancel point before reopening', () => {
  const menu = freshConfirmation();
  menu.touch(213, 383);
  menu.pressKey('back');
  assert.equal(menu.state.view, 'new');
  menu.pressKey('ok');
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'confirm');
});

test('other callers retain immediate confirmation cancellation', () => {
  const menu = freshConfirmation(false);
  assert.equal(menu.touch(213, 383).changed, true);
  assert.equal(menu.state.view, 'new');
});

test('an outside first point blocks cancellation until the current confirmation paint', () => {
  const menu = freshConfirmation();
  menu.touch(1, 1);
  const stale = { ...menu.paintIdentity(), view: 'confirm' };
  menu.pressKey('left');
  menu.commitPaint(stale);
  menu.touch(213, 383);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.state.confirm.sel, 0);
  // Rendering consumes the outside point, so the next frame may cancel.
  menu.touch(213, 383);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new');
});

// Approved ROP1-B20 (S06-07): pendingConfirmTouch keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): a zero-x confirmation point is not replaced by cancel', () => {
  const menu = freshConfirmation();
  menu.touch(0, 1);
  menu.touch(213, 383);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'confirm');
  menu.touch(213, 383);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new', 'the next frame can cancel after X=0 was consumed');
});

test('leaving confirmation clears an outside point', () => {
  const menu = freshConfirmation();
  menu.pressKey('back');
  assert.equal(menu.state.view, 'new');
  menu.pressKey('ok');
  menu.touch(1, 1);
  menu.pressKey('back');
  menu.pressKey('ok');
  menu.touch(213, 383);
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new');
});

// Approved ROP1-B260 (S07-01): NewGame_SetElementFunc 0x59f28..0x59f30 stores
// _iMaxSel=1 while NewGameSub_Render runs and 0x59c60 re-reads it; the approved
// pack-1 port keeps the entered two-option layout on the retiring frame.
test('Continue cancellation keeps the entered two options on the retiring Render', () => {
  const menu = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '', route: 1 },
    endings: [1],
    deferConfirmTouch: true,
  });
  menu.skipTitleGate();
  menu.pressKey('ok');
  menu.pressKey('ok');
  menu.pressKey('ok');
  menu.pressKey('down');
  assert.equal(menu.state.confirm.maxSel, 2);
  assert.equal(menu.state.confirm.sel, 1);
  const stale = { ...menu.paintIdentity(), view: 'confirm' };
  menu.touch(213, 383);
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.state.confirm.maxSel, 2);
  assert.equal(menu.paintState.confirm.maxSel, 2, 'no Render has consumed the point yet');
  assert.equal(menu.isCurrentPlan(stale), false);
  menu.commitPaint(stale);
  assert.equal(menu.state.view, 'confirm');
  const painted = paintConfirmation(menu);
  assert.equal(painted.confirm.maxSel, 2, 'the retiring frame keeps the entered _iMaxSel');
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.paintState, menu.state);
});

function newMenu(deferNewMenuTouch = true) {
  const menu = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '', route: 1 },
    endings: [1],
    deferNewMenuTouch,
  });
  menu.skipTitleGate();
  menu.pressKey('ok');
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'new');
  return menu;
}

// Approved ROP1-B20 (S06-07): pendingNewTouch keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): new-menu X=0 is not replaced by cancel', () => {
  const menu = newMenu();
  menu.pressKey('up');
  const beforeAnim = menu.state.anim;
  menu.touch(0, 150);
  assert.equal(menu.state.view, 'new');
  const plan = { ...menu.paintIdentity(), view: 'new' };
  menu.touch(213, 383);
  assert.equal(menu.isCurrentPlan(plan), true, 'the rejected cancel does not retire the X=0 plan');
  menu.commitPaint(plan);
  assert.equal(menu.state.view, 'confirm', 'painting X=0 opens confirmation; cancel did not replace it');
  assert.equal(menu.state.anim, beforeAnim + 1);
});

test('new-menu first positive point selects in the painted frame and activates on a later frame', () => {
  const menu = newMenu();
  menu.touch(10, 150);
  menu.touch(213, 383);
  assert.equal(menu.state.newSelected, 1);
  assert.equal(menu.paintState.newSelected, 0);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'new' });
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.state.newSelected, 0);
  const beforeAnim = menu.state.anim;
  menu.touch(10, 150);
  assert.equal(menu.paintState.view, 'new');
  menu.commitPaint({ ...menu.paintIdentity(), view: 'new' });
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.state.anim, beforeAnim + 1);
});

test('a keyboard owner transition clears an unpainted new-menu point', () => {
  const menu = newMenu();
  menu.touch(10, 150);
  const stale = { ...menu.paintIdentity(), view: 'new' };
  menu.pressKey('back');
  menu.pressKey('ok');
  menu.commitPaint(stale);
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.paintState, menu.state);
  assert.equal(menu.state.newSelected, 1);
});

test('new-menu callers without the opt-in keep immediate touch selection', () => {
  const menu = newMenu(false);
  assert.equal(menu.touch(10, 150).changed, true);
  assert.equal(menu.state.newSelected, 0);
  assert.equal(menu.touch(10, 150).changed, true);
  assert.equal(menu.state.view, 'confirm');
});

test('default NO keeps the confirmation receipt until paint and ignores a following cancel point', () => {
  const menu = freshConfirmation();
  menu.touch(147, 264);
  menu.touch(213, 383);
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.paintState.view, 'confirm');
  paintConfirmation(menu);
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.state.newSelected, 0);
});

test('a stored NO point selects NO when an intervening key has selected YES', () => {
  const menu = freshConfirmation();
  menu.touch(147, 264);
  const stale = { ...menu.paintIdentity(), view: 'confirm' };
  menu.pressKey('left');
  assert.equal(menu.state.confirm.sel, 0);
  assert.equal(menu.paintState.confirm.sel, 0, 'selection stays unchanged until Render');
  menu.commitPaint(stale);
  assert.equal(menu.state.confirm.sel, 0);
  const painted = paintConfirmation(menu);
  assert.equal(painted.confirm.sel, 1);
  assert.equal(menu.state.view, 'confirm');
  assert.equal(menu.state.confirm.sel, 1);
});

function mainMenu() {
  const menu = createNativeTitleMenu({ deferMainMenuTouch: true });
  menu.skipTitleGate();
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'main');
  return menu;
}

// MenuFrame_SetElementFunc 0x51f3c -> MainFrame_ElementPointXY 0x4df7c ->
// MainFrame_setTouchPoint 0x4df20/0x4df24 protects only X>0, while
// MenuFrame_Render 0x520a8 (MainFrame_isTouchState 0x4e028) consumes X>=0.
// Approved ROP1-B20 (S06-07): pendingMainTouch keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): main-menu X=0 is not replaced before MenuFrame_Render', () => {
  const menu = createNativeTitleMenu({ deferMainMenuTouch: true });
  menu.skipTitleGate();
  menu.completeTitleDismiss();
  assert.equal(menu.state.view, 'main');
  const beforeAnim = menu.state.anim;
  menu.touch(0, 105);
  menu.touch(120, 180);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'main' });
  assert.equal(menu.state.mainSelected, 0);
  assert.equal(menu.state.view, 'new', 'painting X=0 activates row 0; row 2 did not replace it');
  assert.equal(menu.state.anim, beforeAnim + 1);

  const neg = createNativeTitleMenu({ deferMainMenuTouch: true });
  neg.skipTitleGate();
  neg.completeTitleDismiss();
  neg.touch(-1, 105);
  neg.touch(120, 180);
  neg.commitPaint({ ...neg.paintIdentity(), view: 'main' });
  assert.equal(neg.state.mainSelected, 2, 'negative X remains replaceable');
  assert.equal(neg.state.view, 'main');
});

test('two main-menu points select once and a later point opens Help after the main paint', () => {
  const menu = mainMenu();
  menu.touch(120, 184);
  menu.touch(120, 184);
  assert.equal(menu.state.mainSelected, 0);
  assert.equal(menu.paintState.mainSelected, 2);
  assert.equal(menu.consumePaintIntent(), null);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'main' });
  assert.equal(menu.state.mainSelected, 2);
  assert.equal(menu.consumePaintIntent(), null);
  const before = menu.state.anim;
  menu.touch(120, 184);
  assert.equal(menu.consumePaintIntent(), null);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'main' });
  assert.equal(menu.state.anim, before + 1);
  assert.deepEqual(menu.consumePaintIntent(), { type: 'open-help' });
  assert.equal(menu.consumePaintIntent(), null);
});

test('main-menu direction keys retain the point and reject an older paint', () => {
  const menu = mainMenu();
  menu.touch(120, 184);
  const stale = { ...menu.paintIdentity(), view: 'main' };
  menu.pressKey('up');
  assert.equal(menu.state.mainSelected, 4);
  assert.equal(menu.paintState.mainSelected, 2);
  menu.commitPaint(stale);
  assert.equal(menu.state.mainSelected, 4);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'main' });
  assert.equal(menu.state.mainSelected, 2);
  assert.equal(menu.consumePaintIntent(), null);
});

test('keyboard activation clears the main-menu point before opening a secondary owner', () => {
  const menu = mainMenu();
  menu.pressKey('down');
  menu.touch(120, 184);
  assert.deepEqual(menu.pressKey('ok').intent, { type: 'open-options' });
  assert.equal(menu.paintState.mainSelected, 1);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'main' });
  assert.equal(menu.state.mainSelected, 1);
  assert.equal(menu.consumePaintIntent(), null);
});

function endingMenu(deferEndingMenuTouch = true) {
  const menu = createNativeTitleMenu({ endings: [1], deferEndingMenuTouch });
  menu.skipTitleGate();
  menu.pressKey('ok');
  menu.pressKey('ok');
  menu.pressKey('up');
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'endings');
  return menu;
}

// EndMenu_Render 0x4c468 (MainFrame_isTouchState 0x4e028) -> EndMenu_checkTouchPoint
// 0x4c07c consumes X>=0, while MainFrame_setTouchPoint 0x4df20/0x4df24 protects only X>0.
// Approved ROP1-B20 (S06-07): pendingEndingTouch keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): ending-menu X=0 is not replaced before EndMenu_Render', () => {
  const menu = endingMenu();
  menu.touch(0, 127);
  menu.touch(93, 127);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.endingSelected, 0, 'X=0 stays pending until paint instead of being replaced by cell 1');
  assert.equal(menu.state.view, 'endings');
  menu.touch(93, 127);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.endingSelected, 1, 'the next frame selects cell 1 after X=0 was consumed');

  const neg = endingMenu();
  neg.touch(-1, 127);
  neg.touch(93, 127);
  neg.commitPaint({ ...neg.paintIdentity(), view: 'endings' });
  assert.equal(neg.state.endingSelected, 1, 'negative X remains replaceable');
});

test('ending point followed by locked-cell OK selects only when the grid paints', () => {
  const menu = endingMenu();
  menu.touch(93, 127);
  assert.equal(menu.state.endingSelected, 0);
  assert.equal(menu.paintState.endingSelected, 1);
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'endings');
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.endingSelected, 1);
  assert.equal(menu.state.view, 'endings');
  assert.equal(menu.consumePaintIntent(), null);
  // A later touch activates ID 1, retaining the grid for the entered Render.
  menu.touch(93, 127);
  assert.equal(menu.paintState.view, 'endings');
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.view, 'ending-detail');
  assert.deepEqual(menu.consumePaintIntent(), { type: 'open-ending-detail', id: 1 });
});

test('ending direction keys retain the first point while stale paints cannot consume it', () => {
  const menu = endingMenu();
  menu.touch(93, 127);
  const stale = { ...menu.paintIdentity(), view: 'endings' };
  menu.touch(115, 127);
  menu.pressKey('down');
  assert.equal(menu.state.endingSelected, 5);
  assert.equal(menu.paintState.endingSelected, 1);
  menu.commitPaint(stale);
  assert.equal(menu.state.endingSelected, 5);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.endingSelected, 1);
});

test('ending detail inherits a stored grid point without changing its text ID', () => {
  const menu = endingMenu();
  menu.pressKey('right');
  menu.touch(115, 127);
  menu.pressKey('ok');
  assert.equal(menu.state.endingDetail.id, 1);
  assert.equal(menu.state.endingSelected, 1);
  assert.equal(menu.paintState.endingSelected, 2);
  assert.equal(menu.paintState.endingDetail.id, 1);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'ending-detail' });
  assert.equal(menu.state.view, 'ending-detail');
  assert.equal(menu.state.endingSelected, 2);
  assert.equal(menu.state.endingDetail.id, 1);
});

test('returning from ending detail clears an unpainted stored point', () => {
  const menu = endingMenu();
  menu.pressKey('right');
  menu.touch(115, 127);
  menu.pressKey('ok');
  assert.equal(menu.state.endingDetail.id, 1);
  menu.pressKey('back');
  assert.equal(menu.paintState.endingSelected, 1);
  menu.commitPaint({ ...menu.paintIdentity(), view: 'endings' });
  assert.equal(menu.state.endingSelected, 1);
});

test('other ending-menu callers retain immediate touch selection', () => {
  const menu = endingMenu(false);
  menu.touch(93, 127);
  assert.equal(menu.state.endingSelected, 1);
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'ending-detail');
});
