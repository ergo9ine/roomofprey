/**
 * Approved ROP1-B218 (S05-T11): the continue row owns its painted underline
 * and the second-cycle label ink.
 *
 * NewGameSub_checkTouchPoint 0x597d0 uses MainFrame_checkPointSelectList(95,
 * 233, 50, 15, 19, 2); the single row at 0x59890 uses the same rectangle.
 * NewGameSub_Render paints the selected p/RMGM[3] 36x6 underline at
 * (120, 250+19*sel) anchor 0x11 (0x59aa8..0x59acc) and at (120, 249)
 * (0x59cdc..0x59cf8), and the second-cycle label "2회차 재도전" inks
 * x85..152 (HF_DrawTextAnchorH2 0x48570). The approved Pack-1 port unions
 * the selected row with its underline, widens the second-cycle row to the
 * label ink and tests the selected row first.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNativeTitleMenu,
  describeControls,
  continueTouchRects,
} from '../src/ui/native-title-menu.js';

const PREVIEW = { mapTitle: 'room', playtime: '', route: 0 };

function continueConfirm(endings) {
  const c = createNativeTitleMenu({
    createdAt: 0, now: () => 60000, hasCheckpoint: true, checkpointPreview: PREVIEW, endings,
  });
  c.skipTitleGate();
  for (const key of ['ok', 'ok', 'ok']) c.pressKey(key);
  assert.equal(c.state.view, 'confirm');
  assert.equal(c.state.confirm.kind, 'continue');
  return c;
}

const SINGLE = continueConfirm([]);
const DUAL = continueConfirm([1]);

test('the corrected continue rectangles are the underline/label union', () => {
  assert.deepEqual(continueTouchRects(SINGLE.state.confirm).map((e) => [e.index, ...e.rect]),
    [[0, 95, 233, 50, 22]]);
  assert.deepEqual(continueTouchRects(DUAL.state.confirm).map((e) => [e.index, ...e.rect]),
    [[0, 95, 233, 50, 23], [1, 85, 252, 68, 15]]);
  const second = continueConfirm([1]);
  second.pressKey('down');
  assert.equal(second.state.confirm.sel, 1);
  assert.deepEqual(continueTouchRects(second.state.confirm).map((e) => [e.index, ...e.rect]),
    [[1, 85, 252, 68, 23], [0, 95, 233, 50, 15]]);
});

test('every painted pixel of the single selected underline confirms', () => {
  const rect = continueTouchRects(SINGLE.state.confirm)[0].rect;
  for (let y = rect[1]; y < rect[1] + rect[3]; y++) {
    for (let x = rect[0]; x < rect[0] + rect[2]; x++) {
      const c = continueConfirm([]);
      const hit = c.touch(x, y);
      assert.equal(hit.intent?.type, 'start-continue',
        `single continue union pixel (${x},${y}) confirms`);
    }
  }
  // The painted 36x6 underline itself (0x59cf8: x102..137, y249..254).
  for (let y = 249; y <= 254; y++) {
    for (let x = 102; x <= 137; x++) {
      const c = continueConfirm([]);
      assert.equal(c.touch(x, y).intent?.type, 'start-continue',
        `painted single underline pixel (${x},${y}) confirms`);
    }
  }
});

test('every painted pixel of the selected dual row confirms its own action', () => {
  for (let y = 233; y <= 255; y++) {
    for (let x = 95; x <= 144; x++) {
      const c = continueConfirm([1]);
      assert.equal(c.touch(x, y).intent?.type, 'start-continue',
        `dual row 0 union pixel (${x},${y}) confirms row 0`);
    }
  }
  // Row 1 selected: the label ink x85..152 y256..265 and underline x102..137
  // y269..274 are both inside the 68x23 union.
  for (let y = 252; y <= 274; y++) {
    for (let x = 85; x <= 152; x++) {
      const c = continueConfirm([1]);
      c.pressKey('down');
      assert.equal(c.touch(x, y).intent?.type, 'start-newcycle',
        `dual row 1 union pixel (${x},${y}) confirms row 1`);
    }
  }
});

test('the selected row wins where the underline overlaps the other native row', () => {
  // y252..255 is both row 0's underline tail and row 1's native top.
  const first = continueConfirm([1]);
  assert.equal(first.touch(120, 252).intent?.type, 'start-continue');
  const second = continueConfirm([1]);
  second.pressKey('down');
  assert.equal(second.touch(120, 252).intent?.type, 'start-newcycle');
});

test('an unselected row keeps its native zone and selects on first touch', () => {
  const c = continueConfirm([1]);
  // Row 0 selected; row 1's native corners outside row 0's union select row 1.
  for (const [x, y] of [[85, 252], [152, 252], [85, 266], [152, 266]]) {
    const probe = continueConfirm([1]);
    const hit = probe.touch(x, y);
    assert.equal(hit.changed, true, `unselected row 1 corner (${x},${y}) selects`);
    assert.equal(probe.state.confirm.sel, 1);
  }
  const other = continueConfirm([1]);
  other.pressKey('down');
  for (const [x, y] of [[95, 233], [144, 233], [95, 247], [144, 247]]) {
    const probe = continueConfirm([1]);
    probe.pressKey('down');
    const hit = probe.touch(x, y);
    assert.equal(hit.changed, true, `unselected row 0 corner (${x},${y}) selects`);
    assert.equal(probe.state.confirm.sel, 0);
  }
  assert.equal(c.state.confirm.sel, 0);
});

test('the mounted continue controls expose the same union', () => {
  const single = describeControls(SINGLE.state).filter((c) => c.id.startsWith('continue-'));
  assert.deepEqual(single.map((c) => [c.id, ...c.rect]), [['continue-0', 95, 233, 50, 22]]);
  const dual = describeControls(DUAL.state).filter((c) => c.id.startsWith('continue-'));
  assert.deepEqual(dual.map((c) => [c.id, ...c.rect]),
    [['continue-0', 95, 233, 50, 23], ['continue-1', 85, 252, 68, 15]]);
  const second = continueConfirm([1]);
  second.pressKey('down');
  const picked = describeControls(second.state).filter((c) => c.id.startsWith('continue-'));
  assert.deepEqual(picked.map((c) => [c.id, ...c.rect]),
    [['continue-0', 95, 233, 50, 15], ['continue-1', 85, 252, 68, 23]]);
});
