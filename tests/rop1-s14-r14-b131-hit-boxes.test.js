/**
 * Approved ROP1-B131 (S14-02, round 14).
 * Native: MainFrame_isPointInZone 0x4db3c, MiniGame_checkTouchRegion 0x52c20.
 * APK:
 *   - MainFrame_isPointInZone compares with inclusive upper bounds (zx <= x <= zx+w, zy <= y <= zy+h),
 *     making every zone 1px wider and 1px taller than nominal size (w+1 x h+1 pixels).
 *   - MiniGame_checkTouchRegion 0x52cb4..0x52cf4 applies identical inclusive bounds to the picture.
 * Port improvement (Approved ROP1-B131):
 *   - Minigame hit tests match drawn art using strict upper bounds (x < zx+w, y < zy+h).
 *   - Zones already changed by Approved ROP1-B02/B05/B47/B101/B102 remain unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { slateBoxRect, slateHitFromPoint } from '../src/minigames/slate.js';
import { lockHitFromPoint, lockDigitRect, lockArrowRects, LOCK_CONFIRM } from '../src/minigames/lock.js';
import { puzzleHitFromPoint, PUZZLE_CONFIRM } from '../src/minigames/puzzle.js';
import { wallHitFromPoint } from '../src/minigames/wall.js';
import { steamHitFromPoint } from '../src/minigames/steam.js';

test('Approved ROP1-B131 (S14-02): slate selector boxes match drawn 7x7 art with strict upper bounds', () => {
  const box1 = slateBoxRect(1); // { x: 71, y: 262, w: 7, h: 7 }
  // Right endpoint pixel (71 + 7 = 78):
  // At base (APK inclusive): 78, 262 selected layer 1.
  // Under Approved ROP1-B131: 78, 262 is outside the 7x7 box (71..77) and falls through to picture move.
  assert.deepEqual(slateHitFromPoint(box1.x + box1.w - 1, 262), { kind: 'select', layer: 1 }, '77,262 is inside box 1');
  assert.deepEqual(slateHitFromPoint(box1.x + box1.w, 262), { kind: 'move' }, '78,262 is outside box 1');
});

test('Approved ROP1-B131 (S14-02): slate picture and cancel zones match drawn art with strict upper bounds', () => {
  // Picture (60, 127, w: 120, h: 146): x < 180, y < 273
  // At base: x=180, y=200 was inside picture ({ kind: 'move' }).
  // Under Approved ROP1-B131: x=180, y=200 is outside picture (null).
  assert.deepEqual(slateHitFromPoint(179, 200), { kind: 'move' }, '179,200 is inside picture');
  assert.equal(slateHitFromPoint(180, 200), null, '180,200 is outside picture');

  // Cancel (188, 368, w: 50, h: 30): x < 238, y < 398
  // At base: x=238, y=380 was inside cancel ({ kind: 'cancel' }).
  // Under Approved ROP1-B131: x=238, y=380 is outside cancel (null).
  assert.deepEqual(slateHitFromPoint(237, 380), { kind: 'cancel' }, '237,380 is inside cancel');
  assert.equal(slateHitFromPoint(238, 380), null, '238,380 is outside cancel');
});

test('Approved ROP1-B131 (S14-02): lock digit columns and confirm zone match drawn art with strict upper bounds', () => {
  const digit0 = lockDigitRect(0); // { x: 100, y: 178, w: 12, h: 21 }
  // At base: x=112, y=183 was inside digit 0 ({ kind: 'digit', index: 0 }).
  // Under Approved ROP1-B131: x=112, y=183 is outside digit 0 (null).
  assert.deepEqual(lockHitFromPoint(digit0.x + digit0.w - 1, 183, 0), { kind: 'digit', index: 0 });
  assert.equal(lockHitFromPoint(digit0.x + digit0.w, 183, 0), null, '112,183 is outside digit 0');

  // Lock confirm (106, 243, w: 33, h: 14): x < 139, y < 257
  // At base: x=139, y=250 was inside confirm ({ kind: 'confirm' }).
  // Under Approved ROP1-B131: x=139, y=250 is outside confirm (null).
  assert.deepEqual(lockHitFromPoint(LOCK_CONFIRM.x + LOCK_CONFIRM.w - 1, 250, 0), { kind: 'confirm' });
  assert.equal(lockHitFromPoint(LOCK_CONFIRM.x + LOCK_CONFIRM.w, 250, 0), null, '139,250 is outside lock confirm');
});

test('Approved ROP1-B131 (S14-02): lock up/down arrow zones match drawn art with strict upper bounds', () => {
  const arrows = lockArrowRects(0);
  // At base: inclusive endpoints were accepted.
  // Under Approved ROP1-B131: endpoints are outside (null).
  assert.equal(lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y + arrows.up.h, 0), null);
  assert.equal(lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y, 0), null);
  assert.equal(lockHitFromPoint(arrows.down.x + arrows.down.w, arrows.down.y + arrows.down.h, 0), null);

  // Interior pixels 1px inside boundaries hit digit/up/down:
  assert.deepEqual(lockHitFromPoint(arrows.up.x + arrows.up.w - 1, arrows.up.y + arrows.up.h - 1, 0),
    { kind: 'digit', index: 0 });
  assert.deepEqual(lockHitFromPoint(arrows.up.x + arrows.up.w - 1, arrows.up.y, 0),
    { kind: 'up', index: 0, dir: 'up' });
  assert.deepEqual(lockHitFromPoint(arrows.down.x + arrows.down.w - 1, arrows.down.y + arrows.down.h - 1, 0),
    { kind: 'down', index: 0, dir: 'down' });
});

test('Approved ROP1-B131 (S14-02): puzzle confirm zone matches drawn art with strict upper bounds', () => {
  // Puzzle confirm is (104, 239, 33, 14) per Approved ROP1-B179 (drawn button; native zone 105,240): x < 137, y < 253.
  // At base: the inclusive corner was inside confirm ({ kind: 'confirm' }).
  // Under Approved ROP1-B131: that corner is outside confirm (null).
  assert.deepEqual(puzzleHitFromPoint(PUZZLE_CONFIRM.x + PUZZLE_CONFIRM.w - 1, PUZZLE_CONFIRM.y + PUZZLE_CONFIRM.h - 1), { kind: 'confirm' });
  assert.equal(puzzleHitFromPoint(PUZZLE_CONFIRM.x + PUZZLE_CONFIRM.w, PUZZLE_CONFIRM.y + 10), null, '137,249 is outside puzzle confirm');
});

// MiniGame_checkTouchRegion 0x52c68/0x52c6c branch ID0 and ID1 into the shared
// inclusive compares at 0x52cbc..0x52cf4. The 120x146 pictures (VFS PNG
// 120x146) therefore accept (180,200), (120,273) and (180,273). view.js
// onNativeWallPoint / onNativeDryerPoint call these production hit functions.
test('Approved ROP1-B131 (S14-02): ID0 wall picture uses the strict 120x146 gate', () => {
  assert.equal(wallHitFromPoint(179, 200), 3, '179,200 stays in region 3');
  assert.equal(wallHitFromPoint(180, 200), null, '180,200 is outside the picture');
  assert.equal(wallHitFromPoint(120, 272), 5, 'B01 still clamps the interior bottom pixel');
  assert.equal(wallHitFromPoint(120, 273), null, '120,273 is outside the picture');
  assert.equal(wallHitFromPoint(179, 272), 5, '179,272 stays in region 5');
  assert.equal(wallHitFromPoint(180, 273), null, '180,273 is outside the picture');
});

test('Approved ROP1-B131 (S14-02): ID1 Dry picture uses the strict 120x146 gate', () => {
  assert.equal(steamHitFromPoint(179, 200), 3, '179,200 stays in region 3');
  assert.equal(steamHitFromPoint(180, 200), null, '180,200 is outside the picture');
  assert.equal(steamHitFromPoint(120, 272), 5, 'B03 still clamps the interior bottom pixel');
  assert.equal(steamHitFromPoint(120, 273), null, '120,273 is outside the picture');
  assert.equal(steamHitFromPoint(179, 272), 5, '179,272 stays in region 5');
  assert.equal(steamHitFromPoint(180, 273), null, '180,273 is outside the picture');
});
