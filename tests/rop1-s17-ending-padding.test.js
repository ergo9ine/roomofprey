import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSprites } from '../src/resources/sprites.js';
import { createNativeTitleMenu, describeEndingGrid, endingIdAtPoint, normalizeEndingSource } from '../src/ui/native-title-menu.js';
import { endingGridPlan } from '../src/render/native-title-menu.js';

const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8')));
const locked = { endings: [0, 0, 0] };
function menu(deferred, endings = locked) {
  const controller = createNativeTitleMenu({ endings, deferEndingMenuTouch: deferred });
  controller.skipTitleGate();
  for (const key of ['ok', 'ok', 'down', 'down', 'ok']) controller.pressKey(key);
  assert.equal(controller.state.view, 'endings');
  return controller;
}
function rejectBlank(controller, id) {
  const selected = controller.state.endingSelected;
  controller.touch(id === 18 ? 131 : 153, 180);
  const painted = controller.paintState;
  assert.equal(painted.endingSelected, selected);
  controller.commitPaint(painted);
  assert.equal(controller.state.endingSelected, selected);
}

// KeywordMenu_init 0x4ca20..44: N18/C5; EndMenu_checkTouchPoint 0x4c0bc..d4:
// pitch22/20. Menu_ProcessTouchTable 0x51e68..74 stores row*5+col without N18 guard.
// KeywordMenu_OnMsgOpen 0x4cee4..f4:12x14 (strict upper bounds per Approved ROP1-B136 (S08-01)).
test('ROP1-B62: blank cells and their borders are excluded while real ending17 stays touchable', () => {
  for (let y = 179; y <= 196; y += 1) for (let x = 130; x <= 166; x += 1) {
    assert.equal(endingIdAtPoint(x, y), null, `point ${x},${y}`);
  }
  assert.equal(endingIdAtPoint(109, 180), 17);
  assert.equal(endingIdAtPoint(120, 193), 17);
  assert.equal(endingIdAtPoint(121, 194), null);
  assert.equal(endingIdAtPoint(65, 200), null, 'a fifth row is outside ceil(18/5)');
});

for (const deferred of [false, true]) for (const id of [18, 19]) {
  test(`ROP1-B62: blank${id}, deferred=${deferred}, retains selection and the locked footer`, () => {
    const controller = menu(deferred);
    rejectBlank(controller, id);
    const catalog = { title() { assert.fail('locked title read'); }, outline() { assert.fail('locked outline read'); } };
    // EndMenu_Render 0x4c588..59c reads the selected packed bit even for blank18/19.
    const grid = describeEndingGrid(controller.state, controller.endings, catalog);
    assert.equal(grid.selectedId, 0);
    assert.equal(grid.cells.length, 18);
    assert.equal(grid.cells.filter(cell => cell.selected).length, 1);
    assert.deepEqual(grid.footer, { kind: 'locked', title: '미확인 엔딩', outline: null });
    const plan = endingGridPlan(controller.state, { rcno: sprites.get('s/RCNO') }, grid);
    assert.equal(plan.ops.filter(op => op.op === 'icon' && op.group === 'rmkw').length, 18);
    assert.equal(plan.ops.some(op => op.op === 'icon' && op.group === 'rmgm'), true);
    assert.equal(plan.ops.find(op => op.textId === 'rtcm:10').text, '미확인 엔딩');
    assert.equal(controller.pressKey('ok').changed, false, 'the retained real ending0 is locked');
    controller.touch(id === 18 ? 143 : 165, 194);
    controller.commitPaint(controller.paintState);
    assert.equal(controller.state.view, 'endings', 'a second blank-cell tap is ignored too');
    assert.equal(controller.state.endingSelected, 0);
    controller.pressKey('back');
    assert.equal(controller.state.view, 'new');
    assert.equal(controller.state.newSelected, 2);
  });

  // shiftRow 0x5187c..94 / 0x518f0..5190c; shiftCurSel 0x51580..b0.
  for (const [key, expected] of [['up', 15], ['down', 5], ['left', 17], ['right', 1]]) {
    test(`ROP1-B62: ${key} after ignored blank${id}, deferred=${deferred}, selects${expected}`, () => {
      const controller = menu(deferred);
      rejectBlank(controller, id);
      controller.pressKey(key);
      assert.equal(controller.state.endingSelected, expected);
    });
  }
}

test('ROP1-B62: blank-cell touch cannot read a reserved packed bit or catalog entry', () => {
  const endings = normalizeEndingSource({ endings: [0, 0, 4] });
  const controller = menu(false, { endings: [0, 0, 4] });
  rejectBlank(controller, 18);
  const calls = [];
  const grid = describeEndingGrid(controller.state, endings, {
    title(id) { calls.push(id); return 'reserved title'; },
    outline(id) { calls.push(id); return 'reserved outline'; },
  });
  assert.equal(grid.cells.length, 18);
  assert.equal(grid.footer.kind, 'locked');
  assert.deepEqual(calls, []);
  assert.throws(() => endings.isUnlocked(24), RangeError);
});
