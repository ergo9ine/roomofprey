// Consolidated unit suite (1 source file): tests/unit/rop1/native-title-menu-state.test.js
import { freshOptionText, getRtcm, lockedEndingText, RTCM_DELETE_DONE_ID, RTCM_LOCKED_ENDING_ID, RTCM_NO_ID, RTCM_YES_ID, rtcmCount } from '../../../src/resources/native-menu-text.js';
import { animDrawFrame, CANCEL_TOUCH_RECT, CONTINUE_TOUCH, createNativeTitleMenu, describeControls, describeEndingDetail, describeEndingGrid, ENDING_GRID, ENDING_IDS, endingCellOrigin, endingCellRect, endingIdAtPoint, FRESH_TOUCH_RECTS, isEditingTarget, isNativeActivatableTarget, keyForEvent, MAIN_ROW_SEQS, MAIN_TOUCH_RECTS, MAP_TO_LOAD_CONTINUE, MAP_TO_LOAD_FRESH, MAP_TO_LOAD_NEW_CYCLE, mountNativeTitleMenu, NEW_CYCLE_ENDING_ID, NEW_ROW_SEQS, NEW_TOUCH_RECTS, nextAnimValue, normalizeCheckpointPreview, normalizeEndingSource, pointInRect, selectedControlId, selectionSignature, shiftTableDown, shiftTableHorizontal, shiftTableUp } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import assert from 'node:assert/strict';
import test from 'node:test';

const PREVIEW = Object.freeze({ mapTitle: '5층 창고', playtime: '01:23:45', route: 0 });

function menu(options = {}) {
  return createNativeTitleMenu({
    hasCheckpoint: false,
    endings: [],
    // Title handoff long past (injected clock past the
    // HandsOnFrame_Finalize 0x490a0 / TitleFrame_KeyPressed 0x5e1f0-0x5e204
    // ~0.5s gate): these tests cover post-handoff views, not the gate
    // itself (which has its own dedicated tests).
    createdAt: 0,
    now: () => 60_000,
    ...options,
  });
}

function toMain(controller) {
  const result = controller.pressKey('ok');
  assert.equal(result.next.view, 'main');
  return result;
}

function toNew(controller) {
  toMain(controller);
  const result = controller.pressKey('ok');
  assert.equal(result.next.view, 'new');
  return result;
}

test('RTCM snapshot holds all 15 exact source strings', () => {
  assert.equal(rtcmCount(), 15);
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(getRtcm),
    ['사운드', '배경음', '효과음', '속도', '진동', '텍스트', 'ON', 'OFF',
      '기본', '단어', '미확인 엔딩', '예', '아니오', '확인', '삭제완료'],
  );
  assert.equal(RTCM_LOCKED_ENDING_ID, 10);
  assert.equal(RTCM_YES_ID, 11);
  assert.equal(RTCM_NO_ID, 12);
  assert.equal(RTCM_DELETE_DONE_ID, 14);
  assert.equal(lockedEndingText(), '미확인 엔딩');
  assert.equal(freshOptionText(0), '예');
  assert.equal(freshOptionText(1), '아니오');
  assert.throws(() => getRtcm(15), RangeError);
  assert.throws(() => getRtcm(-1), RangeError);
  assert.throws(() => freshOptionText(2), RangeError);
});

test('main/new touch geometry matches proven logical rectangles', () => {
  assert.deepEqual([...MAIN_ROW_SEQS], [3, 4, 5, 6, 8]);
  assert.deepEqual([...NEW_ROW_SEQS], [0, 1, 2]);
  assert.deepEqual(MAIN_TOUCH_RECTS.map((rect) => [...rect]), [
    [0, 99, 240, 30], [0, 136, 240, 30], [0, 173, 240, 30], [0, 210, 240, 30], [0, 247, 240, 30],
  ]);
  assert.deepEqual(NEW_TOUCH_RECTS.map((rect) => [...rect]), [
    [0, 136, 240, 30], [0, 173, 240, 30], [0, 210, 240, 30],
  ]);
  assert.deepEqual([...CANCEL_TOUCH_RECT], [188, 368, 50, 30]);
  assert.deepEqual(FRESH_TOUCH_RECTS.map((rect) => [...rect]), [[65, 252, 55, 25], [120, 252, 55, 25]]);
  // Approved ROP1-B136 (S08-01): strict upper bounds give shared fresh option edge x=120 to option 1.
  assert.equal(pointInRect(119, 260, FRESH_TOUCH_RECTS[0]), true);
  assert.equal(pointInRect(120, 260, FRESH_TOUCH_RECTS[0]), false);
  assert.equal(pointInRect(120, 260, FRESH_TOUCH_RECTS[1]), true);
  assert.equal(pointInRect(0, 99, MAIN_TOUCH_RECTS[0]), true);
  assert.equal(pointInRect(239, 128, MAIN_TOUCH_RECTS[0]), true);
  assert.equal(pointInRect(240, 128, MAIN_TOUCH_RECTS[0]), false);
  assert.equal(pointInRect(120, 129, MAIN_TOUCH_RECTS[0]), false);
});

test('ending grid geometry: origin, pitch, 12x14 extents, stable 18 ids', () => {
  assert.deepEqual({ ...ENDING_GRID }, {
    originX: 65, originY: 120, pitchX: 22, pitchY: 20, cellW: 12, cellH: 14, columns: 5, count: 18,
  });
  assert.deepEqual([...ENDING_IDS], Array.from({ length: 18 }, (_, id) => id));
  assert.deepEqual(endingCellOrigin(0), { x: 65, y: 120 });
  assert.deepEqual(endingCellOrigin(4), { x: 153, y: 120 });
  assert.deepEqual(endingCellOrigin(5), { x: 65, y: 140 });
  assert.deepEqual(endingCellOrigin(17), { x: 109, y: 180 });
  assert.deepEqual([...endingCellRect(0)], [65, 120, 12, 14]);
  assert.deepEqual([...endingCellRect(1)], [87, 120, 12, 14]);
  assert.throws(() => endingCellOrigin(18), RangeError);
  assert.throws(() => endingCellRect(18), RangeError);
  // Approved ROP1-B136 (S08-01): strict 12x14 extents; cell interior hits, far edges and gaps do not.
  assert.equal(endingIdAtPoint(65, 120), 0);
  assert.equal(endingIdAtPoint(76, 133), 0);
  assert.equal(endingIdAtPoint(77, 134), null);
  assert.equal(endingIdAtPoint(77, 120), null);
  assert.equal(endingIdAtPoint(65, 134), null);
  assert.equal(endingIdAtPoint(87, 120), 1);
  assert.equal(endingIdAtPoint(200, 200), null);
  // Menu_ProcessTouchTable 0x51e68..74 accepts these in the APK; ROP1-B62 rejects the blanks.
  assert.equal(endingIdAtPoint(65 + 22 * 3, 120 + 20 * 3), null);
  assert.equal(endingIdAtPoint(65 + 22 * 4, 120 + 20 * 3), null);
  assert.equal(endingIdAtPoint(10, 10), null);
  assert.equal(endingIdAtPoint(Number.NaN, 120), null);
});

test('ending vertical wrap follows the exact partial-row formulas', () => {
  // Contract goldens for N18/C5: up0..4 => 15,16,17,17,17; down13..17 => 17,17,0,1,2.
  assert.deepEqual([0, 1, 2, 3, 4].map((s) => shiftTableUp(s, 18, 5)), [15, 16, 17, 17, 17]);
  assert.deepEqual([13, 14, 15, 16, 17].map((s) => shiftTableDown(s, 18, 5)), [17, 17, 0, 1, 2]);
  // Interior rows move by a full column step.
  assert.equal(shiftTableUp(5, 18, 5), 0);
  assert.equal(shiftTableUp(17, 18, 5), 12);
  assert.equal(shiftTableDown(0, 18, 5), 5);
  assert.equal(shiftTableDown(12, 18, 5), 17);
  // Horizontal movement is ordinary modulo 18.
  assert.equal(shiftTableHorizontal(0, 18, -1), 17);
  assert.equal(shiftTableHorizontal(17, 18, 1), 0);
  assert.equal(shiftTableHorizontal(7, 18, 1), 8);
  assert.throws(() => shiftTableUp(18, 18, 5), RangeError);
  assert.throws(() => shiftTableDown(-1, 18, 5), RangeError);
  assert.throws(() => shiftTableHorizontal(0, 18, 5), RangeError);
});

test('ending grid keys use partial-row wrap through the controller', () => {
  const controller = menu();
  toNew(controller);
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  assert.equal(controller.state.endingSelected, 0);
  controller.pressKey('up');
  assert.equal(controller.state.endingSelected, 15);
  controller.pressKey('down');
  assert.equal(controller.state.endingSelected, 0);
  for (let i = 0; i < 17; i++) controller.pressKey('right');
  assert.equal(controller.state.endingSelected, 17);
  controller.pressKey('right');
  assert.equal(controller.state.endingSelected, 0);
  controller.pressKey('left');
  assert.equal(controller.state.endingSelected, 17);
  controller.pressKey('down');
  assert.equal(controller.state.endingSelected, 2);
});

test('title handoff accepts any key or point into main selection 0', () => {
  const controller = menu();
  assert.equal(controller.state.view, 'title');
  const keyed = controller.pressKey('back');
  assert.equal(keyed.next.view, 'main');
  assert.equal(keyed.next.mainSelected, 0);
  assert.equal(keyed.intent.type, 'title-dismissed');
  const controller2 = menu();
  const touched = controller2.touch(200, 350);
  assert.equal(touched.next.view, 'main');
  assert.equal(touched.intent.type, 'title-dismissed');
});

test('main keyboard wraps and resets animation; pack-1 touch resets it too', () => {
  const controller = menu();
  toMain(controller);
  controller.pressKey('up');
  assert.equal(controller.state.mainSelected, 4);
  assert.equal(controller.state.anim, 0);
  controller.pressKey('down');
  assert.equal(controller.state.mainSelected, 0);
  // Approved ROP1-B243 (S07-02): pack 1 restarts the counter when a touch
  // changes the selected row, exactly like the key path.
  controller.commitPaint(controller.state);
  controller.commitPaint(controller.state);
  assert.equal(controller.state.anim, 2);
  const touched = controller.touch(120, 136 + 18);
  assert.equal(touched.next.mainSelected, 1);
  assert.equal(touched.next.anim, 0);
  assert.equal(touched.intent, null);
  // Packs 2-6 keep the APK behaviour: touch keeps the running counter.
  const pack2 = menu({ packId: 2 });
  toMain(pack2);
  pack2.commitPaint(pack2.state);
  pack2.commitPaint(pack2.state);
  assert.equal(pack2.state.anim, 2);
  const touched2 = pack2.touch(120, 136 + 18);
  assert.equal(touched2.next.mainSelected, 1);
  assert.equal(touched2.next.anim, 2);
});

test('main select-then-confirm: first tap on initial row confirms, otherwise selects first', () => {
  const controller = menu();
  toMain(controller);
  const immediate = controller.touch(120, 99 + 15);
  assert.equal(immediate.next.view, 'new');
  const controller2 = menu();
  toMain(controller2);
  const select = controller2.touch(120, 173 + 15);
  assert.equal(select.next.view, 'main');
  assert.equal(select.next.mainSelected, 2);
  const confirm = controller2.touch(120, 173 + 15);
  assert.equal(confirm.intent.type, 'open-help');
});

test('main rows dispatch exact host intents without leaving the menu', () => {
  const rows = ['new', 'open-options', 'open-help', 'open-ranking', 'exit-request'];
  rows.forEach((expected, index) => {
    const controller = menu();
    toMain(controller);
    for (let i = 0; i < index; i++) controller.pressKey('down');
    const result = controller.pressKey('ok');
    if (expected === 'new') assert.equal(result.next.view, 'new');
    else {
      assert.equal(result.next.view, 'main');
      assert.equal(result.intent.type, expected);
    }
  });
  // Main has no back branch.
  const controller = menu();
  toMain(controller);
  assert.equal(controller.pressKey('back').next.view, 'main');
});

test('new menu default is continue row when a valid checkpoint exists', () => {
  const withFile = menu({ hasCheckpoint: true, checkpointPreview: PREVIEW });
  toMain(withFile);
  assert.equal(withFile.pressKey('ok').next.newSelected, 1);
  const withoutFile = menu();
  toMain(withoutFile);
  assert.equal(withoutFile.pressKey('ok').next.newSelected, 0);
});

test('new back retains main selection/animation; cancel touch returns to main', () => {
  const controller = menu();
  toMain(controller);
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('up');
  controller.pressKey('up');
  controller.pressKey('ok');
  assert.equal(controller.state.view, 'new');
  // Advance the shared counter inside the submenu, then return: the
  // main menu must NOT re-initialize selection or animation.
  controller.commitPaint(controller.state);
  controller.commitPaint(controller.state);
  assert.equal(controller.state.anim, 2);
  assert.equal(controller.pressKey('back').next.view, 'main');
  assert.equal(controller.state.mainSelected, 0);
  assert.equal(controller.state.anim, 2);
  controller.pressKey('ok');
  assert.equal(controller.state.view, 'new');
  const cancelled = controller.touch(CANCEL_TOUCH_RECT[0] + 5, CANCEL_TOUCH_RECT[1] + 5);
  assert.equal(cancelled.next.view, 'main');
  assert.equal(controller.state.mainSelected, 0);
});

test('fresh replacement defaults to 아니오; only explicit 예 starts', () => {
  const controller = menu({ hasCheckpoint: true, checkpointPreview: PREVIEW });
  toNew(controller);
  assert.equal(controller.state.newSelected, 1);
  controller.pressKey('up');
  const opened = controller.pressKey('ok');
  assert.equal(opened.next.view, 'confirm');
  assert.equal(opened.next.confirm.kind, 'fresh');
  assert.equal(opened.next.confirm.sel, 1);
  // OK on 아니오 returns to new row 0 without any start intent.
  const declined = controller.pressKey('ok');
  assert.equal(declined.intent, null);
  assert.equal(declined.next.view, 'new');
  assert.equal(declined.next.newSelected, 0);
  // Explicit 예 issues the fresh start intent with the delete boundary.
  controller.pressKey('ok');
  controller.pressKey('left');
  assert.equal(controller.state.confirm.sel, 0);
  const started = controller.pressKey('ok');
  assert.deepEqual({ ...started.intent }, {
    type: 'start-fresh', mapToLoad: MAP_TO_LOAD_FRESH, replacesCheckpoint: true, deleteNotice: '삭제완료',
  });
});

test('fresh with no checkpoint defaults to 예 and carries no delete notice', () => {
  const controller = menu();
  toNew(controller);
  const opened = controller.pressKey('ok');
  assert.equal(opened.next.confirm.sel, 0);
  const started = controller.pressKey('ok');
  assert.deepEqual({ ...started.intent }, {
    type: 'start-fresh', mapToLoad: MAP_TO_LOAD_FRESH, replacesCheckpoint: false, deleteNotice: null,
  });
});

test('continue without ending bit1 offers exactly one choice; unrelated bits do not gate', () => {
  const controller = menu({ hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [0, 2, 5, 17] });
  toNew(controller);
  assert.equal(controller.state.newSelected, 1);
  const opened = controller.pressKey('ok');
  assert.equal(opened.next.confirm.kind, 'continue');
  assert.equal(opened.next.confirm.maxSel, 1);
  assert.equal(opened.next.confirm.sel, 0);
  const started = controller.pressKey('ok');
  assert.deepEqual({ ...started.intent }, { type: 'start-continue', mapToLoad: MAP_TO_LOAD_CONTINUE });
});

test('new-cycle gate always derives from exactly ending bit 1; overrides rejected', () => {
  assert.equal(menu({ endings: [1] }).state.canNewCycle, true);
  assert.equal(menu({ endings: [0, 2, 5, 17] }).state.canNewCycle, false);
  assert.equal(menu({ endings: [] }).state.canNewCycle, false);
  // Both contradiction directions throw instead of bypassing/relocking.
  assert.throws(() => menu({ endings: [], canNewCycle: true }), TypeError);
  assert.throws(() => menu({ endings: [1], canNewCycle: false }), TypeError);
  assert.throws(() => menu({ endings: [1], canNewCycle: true }), TypeError);
  // True-bypass with no bit is impossible through the real flow.
  const locked = menu({ hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [] });
  toNew(locked);
  assert.equal(locked.pressKey('ok').next.confirm.maxSel, 1);
  assert.equal(NEW_CYCLE_ENDING_ID, 1);
  const controller = menu({ hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [1] });
  toNew(controller);
  const opened = controller.pressKey('ok');
  assert.equal(opened.next.confirm.maxSel, 2);
  controller.pressKey('down');
  assert.equal(controller.state.confirm.sel, 1);
  const cycled = controller.pressKey('ok');
  assert.deepEqual({ ...cycled.intent }, { type: 'start-newcycle', mapToLoad: MAP_TO_LOAD_NEW_CYCLE });
  // Fresh replacement path never consults ending bits.
  const fresh = menu({ endings: [5] });
  toNew(fresh);
  assert.equal(fresh.pressKey('ok').next.confirm.kind, 'fresh');
});

test('confirmation touch selects-then-confirms; cancel returns to the source row', () => {
  const controller = menu({ hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [1] });
  toNew(controller);
  controller.pressKey('ok');
  controller.pressKey('down');
  assert.equal(controller.state.confirm.sel, 1);
  // Touch on the already selected second row confirms the new-cycle.
  const confirmed = controller.touch(CONTINUE_TOUCH.x + 5, CONTINUE_TOUCH.y1 + 5);
  assert.equal(confirmed.intent.type, 'start-newcycle');
  // Back from continue confirmation restores new row 1.
  const controller2 = menu({ hasCheckpoint: true, checkpointPreview: PREVIEW });
  toNew(controller2);
  controller2.pressKey('ok');
  assert.equal(controller2.pressKey('back').next.newSelected, 1);
});

test('locked ending confirm is a no-op; unlocked detail opens and returns with selection kept', () => {
  const controller = menu({ endings: [3] });
  toNew(controller);
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  assert.equal(controller.state.view, 'endings');
  assert.equal(controller.state.endingSelected, 0);
  // Locked confirm does nothing.
  assert.equal(controller.pressKey('ok').changed, false);
  assert.equal(controller.state.view, 'endings');
  // Move to unlocked id 3 and open detail.
  controller.pressKey('right');
  controller.pressKey('right');
  controller.pressKey('right');
  assert.equal(controller.state.endingSelected, 3);
  const opened = controller.pressKey('ok');
  assert.equal(opened.next.view, 'ending-detail');
  assert.deepEqual({ ...opened.intent }, { type: 'open-ending-detail', id: 3 });
  assert.equal(controller.pressKey('back').next.endingSelected, 3);
});

test('ending grid never leaks locked content and blocks ids 18+', () => {
  const seen = [];
  const catalogReader = {
    title: (id) => { seen.push(['title', id]); return `제목${id}`; },
    outline: (id) => { seen.push(['outline', id]); return `개요${id}`; },
    dsc: (id) => { seen.push(['dsc', id]); return `상세${id}`; },
  };
  const controller = menu({ endings: [3] });
  toNew(controller);
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  const endings = normalizeEndingSource([3]);
  const grid = describeEndingGrid(controller.state, endings, catalogReader);
  assert.equal(grid.cells.length, 18);
  assert.deepEqual(grid.cells.map((cell) => cell.unlocked), Array.from({ length: 18 }, (_, id) => id === 3));
  for (const cell of grid.cells) {
    if (cell.id !== 3) {
      assert.equal(cell.title, null);
      assert.equal(cell.outline, null);
    }
  }
  assert.deepEqual({ ...grid.footer }, { kind: 'locked', title: '미확인 엔딩', outline: null });
  assert.ok(!seen.some(([, id]) => id !== 3), 'locked ids never reach the catalog reader');
  assert.throws(() => describeEndingDetail(0, endings, catalogReader), RangeError);
  const detail = describeEndingDetail(3, endings, catalogReader);
  assert.equal(detail.title, '제목3');
  assert.equal(detail.outline, '개요3');
  assert.equal(detail.dsc, '상세3');
});

test('preview/select/cancel never mutate host inputs', () => {
  const preview = { mapTitle: '5층 창고', playtime: '01:23:45', route: 0 };
  const endings = [1, 3];
  const frozenPreview = Object.freeze({ ...preview });
  const controller = menu({ hasCheckpoint: true, checkpointPreview: frozenPreview, endings: [...endings] });
  const before = JSON.stringify(controller.state);
  toNew(controller);
  controller.touch(120, 173 + 15);
  controller.pressKey('up');
  controller.pressKey('back');
  assert.deepEqual({ ...preview }, { mapTitle: '5층 창고', playtime: '01:23:45', route: 0 });
  assert.deepEqual([...endings], [1, 3]);
  assert.ok(JSON.stringify(controller.state) !== before);
});

test('normalizeCheckpointPreview and ending sources validate strictly', () => {
  assert.equal(normalizeCheckpointPreview(null), null);
  assert.deepEqual({ ...normalizeCheckpointPreview(PREVIEW) }, { mapTitle: '5층 창고', playtime: '01:23:45', route: 0 });
  assert.throws(() => normalizeCheckpointPreview({ mapTitle: '', playtime: 'x', route: 0 }), TypeError);
  assert.throws(() => normalizeCheckpointPreview({ mapTitle: 'x', playtime: 'y', route: 2 }), RangeError);
  assert.throws(() => menu({ hasCheckpoint: true }), TypeError);
  const fromProfile = normalizeEndingSource({ endings: [0b000010, 0, 0] });
  assert.equal(fromProfile.isUnlocked(1), true);
  assert.equal(fromProfile.isUnlocked(0), false);
  // EndMenu_Render 0x4c588..59c reads reserved packed bits for blank selections.
  assert.equal(fromProfile.isUnlocked(18), false);
  assert.throws(() => fromProfile.isUnlocked(24), RangeError);
  const fromFn = normalizeEndingSource(() => true);
  assert.equal(fromFn.isUnlocked(17), true);
  assert.throws(() => normalizeEndingSource(42), TypeError);
});

test('animation counter wraps selected 12 to 0 only on committed paints', () => {
  assert.equal(animDrawFrame(0), 0);
  assert.equal(animDrawFrame(12), 12);
  assert.equal(animDrawFrame(13), 0);
  assert.equal(nextAnimValue(12), 13);
  assert.equal(nextAnimValue(13), 1);
  assert.equal(nextAnimValue(0), 1);
  assert.throws(() => nextAnimValue(14), RangeError);
  const controller = menu();
  toMain(controller);
  const before = controller.state;
  const painted = controller.commitPaint(before);
  assert.equal(painted.anim, 1);
  // A superseded revision never advances, even with the same owner.
  const stale = controller.commitPaint(before);
  assert.equal(stale.anim, painted.anim);
  assert.equal(stale.revision, painted.revision);
});

test('close/reopen invalidates stale paints via owner revision guard', () => {
  const controller = menu();
  toMain(controller);
  const before = controller.state;
  controller.invalidate();
  assert.notEqual(controller.state.revision, before.revision);
  assert.equal(controller.state.owner, before.owner);
  const stale = controller.commitPaint(before);
  assert.equal(stale.anim, 0);
});

test('replacement owner rejects the closed owner plan despite equal numerals', () => {
  const closed = menu();
  closed.pressKey('ok');
  const closedPlan = { owner: closed.state.owner, revision: closed.state.revision };
  closed.invalidate();
  const fresh = menu();
  fresh.pressKey('ok');
  assert.equal(fresh.state.revision, closedPlan.revision);
  assert.notEqual(fresh.state.owner, closedPlan.owner);
  assert.equal(fresh.isCurrentPlan(closedPlan), false);
  assert.equal(fresh.isCurrentPlan(fresh.state), true);
  assert.equal(closed.isCurrentPlan(closedPlan), false);
});

test('keyForEvent maps DOM and legacy keys once', () => {
  assert.equal(keyForEvent({ key: 'ArrowUp' }), 'up');
  assert.equal(keyForEvent({ key: 'Enter' }), 'ok');
  assert.equal(keyForEvent({ key: ' ' }), 'ok');
  assert.equal(keyForEvent({ key: 'Escape' }), 'back');
  // TitleFrame_KeyPressed 0x5e1e8 never compares the key code: unmapped
  // non-modifier keys arrive as the 'any' wildcard (treated as 'ok' only
  // in view 'title', dropped with changed:false elsewhere).
  assert.equal(keyForEvent({ key: 'a' }), 'any');
  assert.equal(keyForEvent({ key: '1' }), 'any');
  assert.equal(keyForEvent({ key: 'Shift' }), null);
  assert.equal(keyForEvent({ key: 'Control' }), null);
  assert.equal(keyForEvent({ key: 'Alt' }), null);
  assert.equal(keyForEvent({ key: 'Meta' }), null);
  assert.equal(keyForEvent(null), null);
});

function fakeDocument() {
  const listenersOf = (el) => el.listeners;
  const makeElement = (tag) => {
    const el = {
      tag,
      tagName: String(tag).toUpperCase(),
      children: [],
      parent: null,
      attrs: {},
      listeners: {},
      textContent: '',
      style: {},
      append(...nodes) {
        for (const node of nodes) {
          if (node === null || node === undefined) continue;
          node.parent = el;
          el.children.push(node);
        }
      },
      appendChild(node) { el.append(node); return node; },
      removeChild(child) {
        const at = el.children.indexOf(child);
        if (at === -1) throw new Error('NotFoundError');
        el.children.splice(at, 1);
        child.parent = null;
        return child;
      },
      setAttribute(key, value) { el.attrs[key] = value; },
      getAttribute(key) { return el.attrs[key] ?? null; },
      addEventListener(kind, fn) { el.listeners[kind] = fn; },
      removeEventListener(kind, fn) { if (el.listeners[kind] === fn) delete el.listeners[kind]; },
      // Browser-faithful activation: dispatches the click listener.
      click() {
        const fn = el.listeners.click;
        if (typeof fn === 'function') fn({ type: 'click', target: el, preventDefault() {} });
      },
      // Browser-faithful bubbling: dispatches to this node, then parents.
      dispatchKey(event) {
        let node = el;
        while (node) {
          const fn = node.listeners?.keydown;
          if (typeof fn === 'function') fn(event);
          if (event.cancelBubble === true) break;
          node = node.parent;
        }
      },
      get firstChild() { return el.children[0] ?? null; },
    };
    return el;
  };
  const doc = {
    created: [],
    activeElement: null,
    createElement: (tag) => { const el = makeElement(tag); doc.created.push(el); return el; },
    createTextNode: (text) => ({ text, children: [] }),
  };
  // Wire focus ownership: focusing a created element sets activeElement.
  const originalCreate = doc.createElement;
  doc.createElement = (tag) => {
    const el = originalCreate(tag);
    el.focus = () => { doc.activeElement = el; };
    el.blur = () => { if (doc.activeElement === el) doc.activeElement = null; };
    return el;
  };
  return { doc, listenersOf };
}

function fakeContainer(doc) {
  const el = {
    children: [],
    append(node) { node.parent = el; el.children.push(node); },
    removeChild(child) {
      const at = el.children.indexOf(child);
      if (at === -1) throw new Error('NotFoundError');
      el.children.splice(at, 1);
      child.parent = null;
      return child;
    },
    contains(node) { return el.children.includes(node); },
  };
  return el;
}

test('mounted controls match exact hit areas and select-then-confirm', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  const intents = [];
  const mounted = mountNativeTitleMenu(doc, container, controller, { onIntent: (intent) => intents.push(intent) });
  assert.equal(container.children.length, 1);
  // Title stage offers the single any-point control.
  assert.deepEqual(
    describeControls(controller.state).map((control) => control.id),
    ['title-any'],
  );
  mounted.activateControl('title-any');
  assert.equal(controller.state.view, 'main');
  const mainControls = describeControls(controller.state);
  assert.deepEqual(mainControls.map((control) => control.id), ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  assert.deepEqual([...mainControls[2].rect], [0, 173, 240, 30]);
  // Activate row 2 twice: first selects, second confirms help intent.
  mounted.activateControl('main-2');
  assert.equal(controller.state.mainSelected, 2);
  assert.deepEqual(intents.map((intent) => intent.type), ['title-dismissed']);
  mounted.activateControl('main-2');
  assert.deepEqual(intents.map((intent) => intent.type), ['title-dismissed', 'open-help']);
  // Exit intent is explicit; the module never closes anything itself.
  mounted.activateControl('main-4');
  mounted.activateControl('main-4');
  assert.equal(intents.at(-1).type, 'exit-request');
  mounted.unmount();
  assert.equal(container.children.length, 0);
});

test('unmount removes listeners and children; unknown controls throw', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  const mounted = mountNativeTitleMenu(doc, container, controller);
  assert.throws(() => mounted.activateControl('nope'), RangeError);
  const before = controller.state.revision;
  mounted.unmount();
  assert.equal(container.children.length, 0);
  assert.equal(mounted.element.children.length, 0);
  // Closing the menu invalidates its paint identity.
  assert.notEqual(controller.state.revision, before);
});

function buttonById(stage, id) {
  const found = stage.children.find((child) => child.attrs?.['data-control'] === id);
  if (!found) throw new Error(`no button ${id}`);
  return found;
}

function keyEvent(key, target, extra = {}) {
  let prevented = false;
  return {
    event: {
      key, target, ...extra,
      preventDefault() { prevented = true; },
      stopPropagation() {},
    },
    get prevented() { return prevented; },
  };
}

test('focused Enter activates the focused control exactly once, never the selected row', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  const intents = [];
  let changes = 0;
  const mounted = mountNativeTitleMenu(doc, container, controller, {
    onIntent: (intent) => intents.push(intent),
    onChange: () => { changes += 1; },
  });
  mounted.activateControl('title-any');
  assert.equal(controller.state.view, 'main');
  assert.equal(controller.state.mainSelected, 0);
  const stage = mounted.element;
  const focused = buttonById(stage, 'main-4');
  // Enter on focused main-4: native activation preserved (no preventDefault,
  // no owner routing). The browser then fires exactly one click.
  const enter = keyEvent('Enter', focused);
  focused.dispatchKey(enter.event);
  assert.equal(enter.prevented, false);
  assert.equal(controller.state.mainSelected, 0);
  assert.deepEqual(intents.map((intent) => intent.type), ['title-dismissed']);
  focused.click();
  assert.equal(controller.state.mainSelected, 4);
  assert.deepEqual(intents.map((intent) => intent.type), ['title-dismissed']);
  const selected = buttonById(mounted.element, 'main-4');
  selected.click();
  assert.deepEqual(intents.map((intent) => intent.type), ['title-dismissed', 'exit-request']);
  // Exactly two state changes: title handoff, then select main-4
  // (the confirm step is intent-only).
  assert.equal(changes, 2);
  mounted.unmount();
});

test('focused Space behaves like Enter; numeric 5 stays owner OK', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  const intents = [];
  const mounted = mountNativeTitleMenu(doc, container, controller, {
    onIntent: (intent) => intents.push(intent),
  });
  mounted.activateControl('title-any');
  const focused = buttonById(mounted.element, 'main-3');
  const space = keyEvent(' ', focused);
  focused.dispatchKey(space.event);
  assert.equal(space.prevented, false);
  assert.equal(controller.state.mainSelected, 0);
  focused.click();
  assert.equal(controller.state.mainSelected, 3);
  // Numeric 5 routes the owner's OK even from a focused button: it
  // confirms the now-selected row 3 (ranking intent), without a click.
  const five = keyEvent('5', buttonById(mounted.element, 'main-3'));
  buttonById(mounted.element, 'main-3').dispatchKey(five.event);
  assert.equal(five.prevented, true);
  assert.deepEqual(intents.map((intent) => intent.type), ['title-dismissed', 'open-ranking']);
  mounted.unmount();
});

test('Pack1 selected main Enter installs Options before Render; pointer remains deferred', () => {
  for (const origin of ['keyboard', 'pointer']) {
    const { doc } = fakeDocument();
    const controller = menu({ deferMainMenuTouch: true });
    toMain(controller);
    controller.pressKey('down');
    const intents = [];
    const activations = [];
    const order = [];
    const mounted = mountNativeTitleMenu(doc, fakeContainer(doc), controller, {
      nativeMainEnter: true,
      nativePointerPress: true,
      onNativeMainEnter: (event) => { activations.push(event); order.push('activation'); },
      onIntent: (intent) => { intents.push(intent.type); order.push(intent.type); },
    });
    const focused = buttonById(mounted.element, 'main-1');
    focused.focus();
    const beforeAnim = controller.state.anim;
    if (origin === 'keyboard') {
      const enter = keyEvent('Enter', focused);
      let stopped = 0;
      enter.event.stopPropagation = () => { stopped += 1; enter.event.cancelBubble = true; };
      focused.dispatchKey(enter.event);
      assert.equal(enter.prevented, true);
      assert.equal(stopped, 1);
      // Browser activation is suppressed, so no second click/intent follows.
      if (!enter.prevented) focused.click();
      assert.deepEqual(intents, ['open-options']);
      assert.deepEqual(activations, [enter.event], 'forward the original event exactly once');
      assert.deepEqual(order, ['activation', 'open-options'], 'unlock while Main still owns input');
      assert.equal(controller.state.anim, beforeAnim);
      assert.equal(controller.consumePaintIntent(), null);
    } else {
      mounted.element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 400 });
      mounted.element.listeners.pointerdown({ target: focused, pointerType: 'touch', pointerId: 1, button: 0, clientX: 120, clientY: 150 });
      assert.deepEqual(intents, []);
      assert.deepEqual(activations, [], 'real pointer retains the document activation path');
      controller.commitPaint(controller.state);
      assert.equal(controller.consumePaintIntent()?.type, 'open-options');
      assert.equal(controller.state.anim, nextAnimValue(beforeAnim));
    }
    mounted.unmount();
  }
});

test('focused main Enter opt-in preserves default callers, Space and repeated key policy', () => {
  for (const config of [
    { hooks: {}, key: 'Enter' },
    { hooks: { nativeMainEnter: false }, key: 'Enter' },
    { hooks: { nativeMainEnter: true }, key: ' ' },
    { hooks: { nativeMainEnter: true }, key: 'Enter', repeat: true },
  ]) {
    const { doc } = fakeDocument();
    const controller = menu({ deferMainMenuTouch: true });
    toMain(controller);
    controller.pressKey('down');
    const intents = [];
    const activations = [];
    const mounted = mountNativeTitleMenu(doc, fakeContainer(doc), controller, {
      ...config.hooks, onIntent: (intent) => intents.push(intent.type),
      onNativeMainEnter: (event) => activations.push(event),
    });
    const focused = buttonById(mounted.element, 'main-1');
    focused.focus();
    const enter = keyEvent(config.key, focused, { repeat: config.repeat === true });
    focused.dispatchKey(enter.event);
    assert.equal(enter.prevented, false);
    assert.deepEqual(intents, []);
    focused.click();
    assert.deepEqual(intents, []);
    controller.commitPaint(controller.state);
    assert.equal(controller.consumePaintIntent()?.type, 'open-options');
    assert.deepEqual(activations, [], 'unchanged activation paths are not forwarded');
    mounted.unmount();
  }
});

test('Pack1 Enter on an unselected main control keeps focused select-then-confirm meaning', () => {
  const { doc } = fakeDocument();
  const controller = menu({ deferMainMenuTouch: true });
  toMain(controller);
  controller.pressKey('down');
  const intents = [];
  const activations = [];
  const mounted = mountNativeTitleMenu(doc, fakeContainer(doc), controller, {
    nativeMainEnter: true, onIntent: (intent) => intents.push(intent.type),
    onNativeMainEnter: (event) => activations.push(event),
  });
  const unselected = buttonById(mounted.element, 'main-2');
  unselected.focus();
  const first = keyEvent('Enter', unselected);
  unselected.dispatchKey(first.event);
  assert.equal(first.prevented, false);
  unselected.click();
  assert.deepEqual(intents, []); // Never confirms the unrelated selected Options row.
  assert.deepEqual(activations, []);
  controller.commitPaint(controller.state);
  assert.equal(controller.state.mainSelected, 2);
  assert.equal(controller.consumePaintIntent(), null);
  mounted.refresh();
  const selected = buttonById(mounted.element, 'main-2');
  selected.focus();
  const second = keyEvent('Enter', selected);
  selected.dispatchKey(second.event);
  assert.equal(second.prevented, true);
  assert.deepEqual(intents, ['open-help']);
  assert.deepEqual(activations, [second.event]);
  mounted.unmount();
});

test('Pack1 selected main Enter rejects stale, outside, disabled and guarded key targets', () => {
  for (const kind of ['stale', 'outside', 'disabled', 'disconnected', 'editable', 'ctrl', 'alt', 'meta', 'ime', 'prevented']) {
    const { doc } = fakeDocument();
    const controller = menu({ deferMainMenuTouch: true });
    toMain(controller);
    controller.pressKey('down');
    const intents = [];
    const activations = [];
    const mounted = mountNativeTitleMenu(doc, fakeContainer(doc), controller, {
      nativeMainEnter: true, onIntent: (intent) => intents.push(intent.type),
      onNativeMainEnter: (event) => activations.push(event),
    });
    let target = buttonById(mounted.element, 'main-1');
    if (kind === 'stale') mounted.refresh();
    if (kind === 'outside') { target = doc.createElement('button'); target.setAttribute('data-control', 'main-1'); }
    if (kind === 'disabled') target.disabled = true;
    if (kind === 'disconnected') target.isConnected = false;
    if (kind === 'editable') target = doc.createElement('input');
    target.focus();
    const extra = { ctrlKey: kind === 'ctrl', altKey: kind === 'alt', metaKey: kind === 'meta',
      isComposing: kind === 'ime', defaultPrevented: kind === 'prevented' };
    const enter = keyEvent('Enter', target, extra);
    mounted.element.dispatchKey(enter.event);
    assert.equal(enter.prevented, false, kind);
    assert.deepEqual(intents, [], kind);
    assert.deepEqual(activations, [], kind);
    assert.equal(controller.state.mainSelected, 1, kind);
    mounted.unmount();
  }
});

test('editing targets, modifiers, and compositions are never routed', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  let changes = 0;
  const mounted = mountNativeTitleMenu(doc, container, controller, { onChange: () => { changes += 1; } });
  mounted.activateControl('title-any');
  changes = 0;
  const revision = controller.state.revision;
  const input = doc.createElement('input');
  const enterOnInput = keyEvent('Enter', input);
  mounted.element.dispatchKey(enterOnInput.event);
  assert.equal(enterOnInput.prevented, false);
  const ctrlEnter = keyEvent('Enter', buttonById(mounted.element, 'main-0'), { ctrlKey: true });
  mounted.element.dispatchKey(ctrlEnter.event);
  assert.equal(ctrlEnter.prevented, false);
  const composing = keyEvent('Enter', buttonById(mounted.element, 'main-0'), { isComposing: true });
  mounted.element.dispatchKey(composing.event);
  assert.equal(composing.prevented, false);
  assert.equal(controller.state.revision, revision);
  assert.equal(changes, 0);
  assert.equal(isEditingTarget(doc.createElement('textarea')), true);
  assert.equal(isEditingTarget(doc.createElement('select')), true);
  assert.equal(isNativeActivatableTarget(doc.createElement('button')), true);
  assert.equal(isNativeActivatableTarget(doc.createElement('div')), false);
  mounted.unmount();
});

test('ending mounted controls use the 12x14 hit extents', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  const mounted = mountNativeTitleMenu(doc, container, controller);
  mounted.activateControl('title-any');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  mounted.refresh();
  const controls = describeControls(controller.state);
  const cell0 = controls.find((control) => control.id === 'ending-0');
  const cell1 = controls.find((control) => control.id === 'ending-1');
  // Approved ROP1-B219 (S05-T12): the selected ending cell (0) also owns the
  // painted 9x9 p/RMGM[1] mark at (cellX,cellY) anchor 0x12, so its mounted
  // control is the 16x18 union; unselected cell 1 keeps the native 12x14.
  assert.deepEqual([...cell0.rect], [61, 116, 16, 18]);
  assert.deepEqual([...cell1.rect], [87, 120, 12, 14]);
  assert.equal(controls.filter((control) => control.id.startsWith('ending-')).length, 18);
  // Mounted 12x14 centers dispatch to their own cell only: cell 1
  // selects on first activation and locked-confirm no-ops on second.
  mounted.activateControl('ending-1');
  assert.equal(controller.state.endingSelected, 1);
  mounted.activateControl('ending-1');
  assert.equal(controller.state.endingSelected, 1);
  assert.equal(controller.state.view, 'endings');
  mounted.unmount();
});

test('selectedControlId tracks the current selection per view', () => {
  const controller = menu();
  assert.equal(selectedControlId(controller.state), 'title-any');
  toMain(controller);
  assert.equal(selectedControlId(controller.state), 'main-0');
  controller.pressKey('down');
  assert.equal(selectedControlId(controller.state), 'main-1');
  assert.throws(() => selectedControlId(null), TypeError);
  assert.throws(() => selectedControlId({ view: 'mystery' }), RangeError);
});

test('two successive Enters select then confirm with no external refocus', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  const intents = [];
  const mounted = mountNativeTitleMenu(doc, container, controller, {
    onIntent: (intent) => intents.push(intent),
  });
  mounted.activateControl('title-any');
  // Focus main-4 while selection stays main-0, exactly like the
  // independent browser counterexample.
  buttonById(mounted.element, 'main-4').focus();
  assert.equal(doc.activeElement.getAttribute('data-control'), 'main-4');
  const first = keyEvent('Enter', doc.activeElement);
  doc.activeElement.dispatchKey(first.event);
  assert.equal(first.prevented, false);
  // Browser native click after the keydown:
  doc.activeElement.click();
  assert.equal(controller.state.mainSelected, 4);
  assert.deepEqual(intents.map((intent) => intent.type), ['title-dismissed']);
  // Refresh rebuilt the buttons: focus must still sit on main-4 with
  // no test refocusing between the presses.
  assert.equal(doc.activeElement.getAttribute('data-control'), 'main-4');
  const second = keyEvent('Enter', doc.activeElement);
  doc.activeElement.dispatchKey(second.event);
  assert.equal(second.prevented, false);
  doc.activeElement.click();
  assert.deepEqual(intents.map((intent) => intent.type), ['title-dismissed', 'exit-request']);
  mounted.unmount();
});

test('view transitions transfer stage-owned focus to the selected control', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  const mounted = mountNativeTitleMenu(doc, container, controller);
  mounted.activateControl('title-any');
  buttonById(mounted.element, 'main-0').focus();
  buttonById(mounted.element, 'main-0').click();
  assert.equal(controller.state.view, 'new');
  assert.equal(doc.activeElement.getAttribute('data-control'), 'new-0');
  mounted.unmount();
});

test('animation-only refresh keeps focus; outside focus is untouched', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  const mounted = mountNativeTitleMenu(doc, container, controller);
  mounted.activateControl('title-any');
  const focused = buttonById(mounted.element, 'main-2');
  focused.focus();
  mounted.refresh();
  assert.equal(doc.activeElement.getAttribute('data-control'), 'main-2');
  const outsider = doc.createElement('input');
  doc.activeElement = outsider;
  mounted.refresh();
  assert.equal(doc.activeElement, outsider);
  mounted.unmount();
});

test('arrow selection moves focus to the new row; Enter confirms it', () => {
  for (const key of ['ArrowDown', ' ']) {
    const { doc } = fakeDocument();
    const container = fakeContainer(doc);
    const controller = menu();
    const intents = [];
    const mounted = mountNativeTitleMenu(doc, container, controller, {
      onIntent: (intent) => intents.push(intent),
    });
    mounted.activateControl('title-any');
    buttonById(mounted.element, 'main-0').focus();
    // ArrowDown is an owner key: selection becomes 1 and focus must
    // follow the newly selected control (not stay on main-0).
    const arrow = keyEvent('ArrowDown', doc.activeElement);
    doc.activeElement.dispatchKey(arrow.event);
    assert.equal(arrow.prevented, true);
    assert.equal(controller.state.mainSelected, 1);
    assert.equal(doc.activeElement.getAttribute('data-control'), 'main-1');
    // Confirm without refocusing: one click on main-1, options intent.
    const confirm = keyEvent(key === ' ' ? ' ' : 'Enter', doc.activeElement);
    doc.activeElement.dispatchKey(confirm.event);
    assert.equal(confirm.prevented, false);
    doc.activeElement.click();
    assert.deepEqual(intents.map((intent) => intent.type), ['title-dismissed', 'open-options']);
    mounted.unmount();
  }
});

test('outside control with a matching id is not stage-owned', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  const mounted = mountNativeTitleMenu(doc, container, controller);
  mounted.activateControl('title-any');
  const outsider = doc.createElement('button');
  outsider.setAttribute('data-control', 'main-4');
  outsider.focus();
  assert.equal(doc.activeElement, outsider);
  // Refresh must not steal outside focus into the stage.
  mounted.refresh();
  assert.equal(doc.activeElement, outsider);
  // Navigation must not steal it either.
  controller.pressKey('down');
  mounted.refresh();
  assert.equal(controller.state.mainSelected, 1);
  assert.equal(doc.activeElement, outsider);
  mounted.unmount();
});

test('selectionSignature changes exactly on navigation', () => {
  const controller = menu();
  const title = selectionSignature(controller.state);
  toMain(controller);
  const main = selectionSignature(controller.state);
  assert.notEqual(main, title);
  controller.pressKey('down');
  assert.notEqual(selectionSignature(controller.state), main);
  // Animation commit changes revision but not the selection signature.
  const before = selectionSignature(controller.state);
  controller.commitPaint(controller.state);
  assert.equal(selectionSignature(controller.state), before);
  assert.throws(() => selectionSignature(null), TypeError);
});

test('mounted buttons use the shared 240x400 projection with exact hit extents', () => {
  const { doc } = fakeDocument();
  const container = fakeContainer(doc);
  const controller = menu();
  const mounted = mountNativeTitleMenu(doc, container, controller);
  mounted.activateControl('title-any');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  mounted.refresh();
  // Stage fills the stretched layer so geometry tracks display scale.
  assert.equal(mounted.element.style.width, '100%');
  assert.equal(mounted.element.style.height, '100%');
  const cell = buttonById(mounted.element, 'ending-1');
  // Ending cell 1 is [87,120,12,14]: 87/240, 120/400, 12/240, 14/400.
  assert.equal(cell.style.left, `${(87 / 240) * 100}%`);
  assert.equal(cell.style.top, `${(120 / 400) * 100}%`);
  assert.equal(cell.style.width, `${(12 / 240) * 100}%`);
  assert.equal(cell.style.height, `${(14 / 400) * 100}%`);
  assert.equal(cell.style.padding, '0');
  assert.equal(cell.style.margin, '0');
  assert.equal(cell.style.border, '0');
  assert.equal(cell.style.minWidth, '0');
  assert.equal(cell.style.minHeight, '0');
  assert.equal(cell.style.boxSizing, 'border-box');
  mounted.unmount();
});

test('commitPaint preserves anim on non-label views', () => {

  const controller = menu({ hasCheckpoint: true, checkpointPreview: PREVIEW });
  toNew(controller);
  controller.pressKey('up');
  controller.pressKey('ok');
  assert.equal(controller.state.view, 'confirm');
  const before = controller.state;
  assert.equal(controller.commitPaint(before).anim, before.anim);
  assert.equal(controller.commitPaint(before).revision, before.revision);
  const grid = menu();
  toNew(grid);
  grid.pressKey('down');
  grid.pressKey('down');
  grid.pressKey('ok');
  assert.equal(grid.state.view, 'endings');
  assert.equal(grid.commitPaint(grid.state).anim, 0);
});
