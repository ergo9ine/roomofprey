/**
 * Approved ROP1-B179 (S14-F01, round 21) - Puzzle (ID2, map 20) on-picture OK
 * and cell zones follow the drawn art.
 *
 * Native:
 * - MiniGame_Initialize 0x55984 centers the 120x146 i/_IMG_M_2 picture:
 *   base = ((240-120)/2, (400-146)/2) = (60,127) (info+0/+2).
 * - MiniGame_checkTouchPoint ID2 branch 0x5326c..0x532a0 tests the OK zone
 *   (baseX+45, baseY+113, 33, 14) = (105,240,33,14) with
 *   MainFrame_isPointInZone 0x4db3c, whose compares are inclusive
 *   (x <= zx+w, y <= zy+h): the APK accepts x 105..138, y 240..254.
 * - The drawn OK button is the 1px RGB(138,138,138) frame of i/_IMG_M_2
 *   child 0 (VFS record 26, 120x146 PNG, local x 44..76, y 112..125), i.e.
 *   screen x 104..136, y 239..252. The APK zone is shifted one pixel right
 *   and down, so the button's left column and top row are dead and pixels
 *   outside its right/bottom edges confirm.
 * - MiniGame_Render 0x5529c draws the base at (baseX, baseY) and
 *   0x5532c..0x55344 draws 26x26 tiles at (baseX+PUZ_X[col],
 *   baseY-1+PUZ_X[row]) with PUZ_X at 0x6e660 = [21,47,73]; the drawn grid
 *   therefore spans x 81..158, y 147..224, while the APK cell gate
 *   0x53220..0x53268 reaches baseX+100 (x 159..160, the 2px band right of the
 *   drawn tiles).
 *
 * Port (this test): the OK zone is the drawn button rectangle (104,239,33,14)
 * with strict upper bounds (x 104..136, y 239..252), and the cell zone ends at
 * the drawn right edge x=158. Every assertion drives the production host path
 * (mountMiniGame + canvas pointerdown/pointerup through view.js and
 * controller.queueNativePuzzlePoint); taps outside the drawn button leave the
 * session in active play (popup -1) and an unsolved-board confirm opens popup 3.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MiniGameSession } from '../src/minigames/session.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { groupChildren, loadManifest } from '../src/resources/assets.js';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8')));

function createClock() {
  let time = 100000;
  let next = 0;
  const pending = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(fn) {
        pending.set(++next, fn);
        return next;
      },
      cancelFrame(id) {
        pending.delete(id);
      },
    },
    frame(dt = 55) {
      time += dt;
      const due = [...pending.values()];
      pending.clear();
      for (const fn of due) fn(time);
    },
  };
}

async function mountNativeMini(id) {
  const env = createRasterMiniEnvironment(ROOT);
  const time = createClock();
  const session = new MiniGameSession({ id });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    session,
    nativeKeyRender: true,
    assets: {
      groupChildren(name) {
        return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format }));
      },
    },
    now: time.now,
    scheduler: time.scheduler,
    onExit() {},
  });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas, 'expected mounted 240x400 minigame canvas');
  await env.raster.settle();
  time.frame(0);
  return {
    env,
    time,
    session,
    canvas,
    point(type, x, y) {
      canvas.dispatchEvent({
        type,
        pointerId: 1,
        bubbles: true,
        clientX: x,
        clientY: y,
        preventDefault() {},
        stopPropagation() {},
      });
    },
    tap(x, y) {
      this.point('pointerdown', x, y);
      this.point('pointerup', x, y);
    },
    keyDown(key, code = key) {
      canvas.dispatchEvent({
        type: 'keydown',
        bubbles: true,
        key,
        code,
        preventDefault() {},
        stopPropagation() {},
      });
    },
    close() {
      handle.destroy();
      env.restore();
    },
  };
}

/** Dismiss the instruction popup (popup 0) through a real popup touch. */
async function activePlay() {
  const h = await mountNativeMini(2);
  h.tap(120, 160);
  h.time.frame();
  assert.equal(h.session.snapshot().popup, -1, 'intro popup dismissed');
  return h;
}

test('Approved ROP1-B179 (S14-F01): the drawn OK button left column and top row confirm', async () => {
  for (const [x, y] of [[104, 245], [120, 239], [104, 239]]) {
    const h = await activePlay();
    try {
      h.tap(x, y);
      h.time.frame();
      assert.equal(h.session.snapshot().popup, 3,
        `(${x},${y}) is on the drawn button frame (104..136, 239..252) and must confirm`);
    } finally {
      h.close();
    }
  }
});

test('Approved ROP1-B179 (S14-F01): pixels right of and below the drawn button do not confirm', async () => {
  for (const [x, y] of [[137, 245], [120, 253], [137, 253], [103, 245], [120, 238]]) {
    const h = await activePlay();
    try {
      h.tap(x, y);
      h.time.frame();
      assert.equal(h.session.snapshot().popup, -1,
        `(${x},${y}) is outside the drawn button (104..136, 239..252) and must not confirm`);
    } finally {
      h.close();
    }
  }

  // Last drawn pixel (bottom-right of the frame) and the button interior.
  for (const [x, y] of [[136, 252], [120, 247]]) {
    const h = await activePlay();
    try {
      h.tap(x, y);
      h.time.frame();
      assert.equal(h.session.snapshot().popup, 3, `(${x},${y}) confirms`);
    } finally {
      h.close();
    }
  }
});

test('Approved ROP1-B179 (S14-F01): the cell grid ends at the drawn right edge x=158', async () => {
  const initial = [6, 0, 5, 1, 4, 2, 3, 7, 99];
  for (const x of [159, 160]) {
    const h = await activePlay();
    try {
      h.tap(x, 174); // row 1, right of the drawn tile grid
      h.time.frame();
      assert.deepEqual(h.session.snapshot().board, initial,
        `x=${x} is outside the drawn tile grid (ends at 158) and must not move a tile`);
    } finally {
      h.close();
    }
  }

  const h = await activePlay();
  try {
    h.tap(158, 174); // last drawn column, row 1 -> cell 5; tile 2 moves into blank cell 8
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 0, 5, 1, 4, 99, 3, 7, 2],
      'x=158 is the last drawn column (cell 5) and still moves tile 2');
  } finally {
    h.close();
  }
});

test('Approved ROP1-B179 (S14-F01): the keyboard confirm path is unchanged', async () => {
  const h = await mountNativeMini(2);
  try {
    h.keyDown('Enter', 'Enter');
    h.time.frame();
    assert.equal(h.session.snapshot().popup, -1, 'Enter dismisses the instruction popup');
    h.keyDown('Enter', 'Enter');
    h.time.frame();
    assert.equal(h.session.snapshot().popup, 3, 'Enter confirms the unsolved board');
  } finally {
    h.close();
  }
});
