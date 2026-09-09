import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeChoice, pointInRowInclusive } from '../src/ui/native-choice.js';
import { buildNativeChoicePlan } from '../src/render/native-choice.js';

const choice = () => createNativeChoice({ id: 's10-fringe', opcode: 51,
  labels: ['First', 'Second'], quests: [3, 4] });

// EventMgr_checkTouchSelect 0x35718..0x3572c passes full B and 15*L+5
// to MainFrame_isPointInZone 0x4db48..0x4db68, whose endpoints are inclusive.
// drawSelectBar 0x359ac..0x35a84 ends at x+B-1/y+h-1 instead.
// Under Approved ROP1-B28 (S10-08), pointInRowInclusive bounds hit testing to painted pixels.
test('Approved ROP1-B28 (S10-08): touch hit box matches painted bar footprint exactly', () => {
  const controller = choice(), row = controller.snapshot().rows[0];
  assert.deepEqual({ x: row.x, y: row.y, w: row.w, h: row.h }, { x: 32, y: 149, w: 176, h: 20 });
  const bar = buildNativeChoicePlan(controller.snapshot()).rows[0];
  assert.equal(bar.fill.y + bar.fill.h - 1, 168);
  assert.equal(Math.max(bar.fill.x + bar.fill.w - 1, bar.outerRight.x1, bar.innerRight.x1), 207);
  for (const [x, y] of [[207, 150], [33, 168], [207, 168]]) {
    assert.equal(pointInRowInclusive(x, y, row), true, `${x},${y}`);
  }
  for (const [x, y] of [[208, 150], [33, 169], [208, 169], [209, 150], [33, 170], [209, 170], [31, 150], [33, 148]]) {
    assert.equal(pointInRowInclusive(x, y, row), false, `${x},${y}`);
  }
});

test('Approved ROP1-B28 (S10-08): selected-row painted edge confirms while fringe pixels miss', () => {
  for (const [x, y, expected] of [[207, 150, 'confirm'], [33, 168, 'confirm'], [207, 168, 'confirm'],
    [208, 150, 'none'], [33, 169, 'none'], [208, 169, 'none'], [209, 150, 'none'], [33, 170, 'none']]) {
    const controller = choice();
    const intent = controller.handleTap(x, y);
    assert.equal(intent.effect, expected, `${x},${y}`);
    assert.equal(controller.snapshot().phase, expected === 'confirm' ? 8 : 9);
    if (expected === 'confirm') assert.equal(intent.questId, 3);
  }
});

test('Approved ROP1-B28 (S10-08): unselected-row painted edge selects and confirms while fringe misses', () => {
  const controller = choice(), row = controller.snapshot().rows[1];
  const fringeX = row.x + row.w, fringeY = row.y + row.h;
  assert.equal(controller.handleTap(fringeX, fringeY).effect, 'none');
  const paintedX = row.x + row.w - 1, paintedY = row.y + row.h - 1;
  assert.equal(controller.handleTap(paintedX, paintedY).effect, 'select');
  assert.equal(controller.snapshot().selection, 1);
  assert.equal(controller.snapshot().phase, 9);
  const confirmed = controller.handleTap(paintedX, paintedY);
  assert.equal(confirmed.effect, 'confirm');
  assert.equal(confirmed.questId, 4);
  assert.equal(controller.snapshot().phase, 8);
});
