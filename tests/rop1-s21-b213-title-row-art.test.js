/**
 * Approved ROP1-B213 (S05-T06): selected title/new labels keep their painted
 * tail touchable.
 *
 * MenuFrame_Render 0x5208c..0x52198 feeds y99 to five 30-high menu targets
 * (Menu_ProcessTouchMenuList 0x51c64, step 37) and draws the selected row
 * with SS_DrawSprite(s/RCM, seq, direction 1, 120, 127+37i). NewGame_Render
 * 0x5a504..0x5a510 uses y136/step37 and draws at (120, 164+37i). The shipped
 * frame-12 label reaches main rows y134/171/205/239/281 and new rows
 * y173/210/246, below the fixed native bands (which end at 129/166/203/240/
 * 277 and 166/203/240). The approved Pack-1 port tests the selected row
 * first with its band extended to that last art row; unselected rows keep
 * the native rectangles.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNativeTitleMenu,
  describeControls,
  MAIN_TOUCH_RECTS,
  NEW_TOUCH_RECTS,
  MAIN_SELECTED_TOUCH_RECTS,
  NEW_SELECTED_TOUCH_RECTS,
} from '../src/ui/native-title-menu.js';

// Frame-12 drawn bottoms measured from the native render trace (see header).
const MAIN_ART_BOTTOM = [134, 171, 205, 239, 281];
const NEW_ART_BOTTOM = [173, 210, 246];

function mainController(selected) {
  const c = createNativeTitleMenu({ createdAt: 0, now: () => 60000 });
  c.skipTitleGate();
  c.pressKey('ok');
  for (let i = 0; i < selected; i++) c.pressKey('down');
  assert.equal(c.state.mainSelected, selected);
  return c;
}

function newController(selected) {
  const c = createNativeTitleMenu({ createdAt: 0, now: () => 60000 });
  c.skipTitleGate();
  c.pressKey('ok');
  c.pressKey('ok');
  for (let i = 0; i < selected; i++) c.pressKey('down');
  assert.equal(c.state.newSelected, selected);
  return c;
}

test('main selected-row bands extend to the frame-12 art bottom', () => {
  for (let i = 0; i < 5; i++) {
    const rect = MAIN_SELECTED_TOUCH_RECTS[i];
    assert.equal(rect[0], 0);
    assert.equal(rect[2], 240, 'the full-width native band is kept');
    assert.equal(rect[1], MAIN_TOUCH_RECTS[i][1], 'the native top is kept');
    assert.equal(rect[1] + rect[3] - 1, MAIN_ART_BOTTOM[i], `row ${i} reaches its frame-12 art bottom`);
    assert.ok(rect[3] >= MAIN_TOUCH_RECTS[i][3], 'the native band is never shrunk');
  }
  for (let i = 0; i < 3; i++) {
    const rect = NEW_SELECTED_TOUCH_RECTS[i];
    assert.equal(rect[1], NEW_TOUCH_RECTS[i][1]);
    assert.equal(rect[1] + rect[3] - 1, NEW_ART_BOTTOM[i], `new row ${i} reaches its frame-12 art bottom`);
    assert.ok(rect[3] >= NEW_TOUCH_RECTS[i][3]);
  }
});

test('every pixel of the selected main label band activates that row', () => {
  for (let i = 0; i < 5; i++) {
    const [x, y, w, h] = MAIN_TOUCH_RECTS[i];
    const [sx, sy, sw, sh] = MAIN_SELECTED_TOUCH_RECTS[i];
    for (let py = sy; py < sy + sh; py++) {
      for (let px = sx; px < sx + sw; px += 3) {
        const c = mainController(i);
        const hit = c.touch(px, py);
        assert.ok(hit.changed === true || hit.intent !== null,
          `main row ${i} pixel (${px},${py}) activates the selected row`);
      }
    }
    // Every previously accepted native pixel still activates (sample the
    // four corners and the mid-lines; the native rect is a subset).
    for (const [px, py] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1], [x + 120, y + 5]]) {
      const c = mainController(i);
      const hit = c.touch(px, py);
      assert.ok(hit.changed === true || hit.intent !== null,
        `native main pixel (${px},${py}) still activates row ${i}`);
    }
    // One row past the art never activates this row.
    const past = sy + sh;
    if (past < 400 && !MAIN_TOUCH_RECTS.some((r) => past >= r[1] && past < r[1] + r[3])) {
      const c = mainController(i);
      const miss = c.touch(120, past);
      assert.equal(miss.changed, false, `main row ${i} art bottom + 1 (y=${past}) is inert`);
      assert.equal(c.state.mainSelected, i);
    }
  }
});

test('every pixel of the selected new-label band activates that row', () => {
  for (let i = 0; i < 3; i++) {
    const [x, y, w, h] = NEW_TOUCH_RECTS[i];
    const [sx, sy, sw, sh] = NEW_SELECTED_TOUCH_RECTS[i];
    for (let py = sy; py < sy + sh; py++) {
      for (let px = sx; px < sx + sw; px += 3) {
        const c = newController(i);
        const hit = c.touch(px, py);
        assert.ok(hit.changed === true || hit.intent !== null,
          `new row ${i} pixel (${px},${py}) activates the selected row`);
      }
    }
    for (const [px, py] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1], [x + 120, y + 5]]) {
      const c = newController(i);
      const hit = c.touch(px, py);
      assert.ok(hit.changed === true || hit.intent !== null,
        `native new pixel (${px},${py}) still activates row ${i}`);
    }
    const past = sy + sh;
    if (past < 400 && !NEW_TOUCH_RECTS.some((r) => past >= r[1] && past < r[1] + r[3])) {
      const c = newController(i);
      assert.equal(c.touch(120, past).changed, false, `new row ${i} art bottom + 1 (y=${past}) is inert`);
      assert.equal(c.state.newSelected, i);
    }
  }
});

test('the selected row is tested before the next row where their bands overlap', () => {
  // New row 0 art reaches y173, which is row 1's native top.
  const first = newController(0);
  assert.equal(first.touch(120, 173).changed, true, 'selected row 0 owns the shared y173 row');
  assert.equal(first.state.view, 'confirm');
  const second = newController(1);
  const picked = second.touch(120, 173);
  assert.equal(picked.changed, true, 'with row 0 unselected y173 selects row 1');
  assert.equal(second.state.newSelected, 1);
  // Row 1 art reaches y210, row 2's native top.
  const middle = newController(1);
  assert.equal(middle.touch(120, 210).changed, true);
  assert.equal(middle.state.view, 'confirm');
});

test('the mounted controls expose the selected-row union band', () => {
  for (let i = 0; i < 5; i++) {
    const controls = describeControls(mainController(i).state);
    for (const control of controls) {
      if (!control.id.startsWith('main-')) continue;
      const row = Number(control.id.slice('main-'.length));
      assert.deepEqual([...control.rect], [...(row === i ? MAIN_SELECTED_TOUCH_RECTS[row] : MAIN_TOUCH_RECTS[row])]);
    }
  }
  for (let i = 0; i < 3; i++) {
    const controls = describeControls(newController(i).state);
    for (const control of controls) {
      if (!control.id.startsWith('new-')) continue;
      const row = Number(control.id.slice('new-'.length));
      assert.deepEqual([...control.rect], [...(row === i ? NEW_SELECTED_TOUCH_RECTS[row] : NEW_TOUCH_RECTS[row])]);
    }
  }
});
