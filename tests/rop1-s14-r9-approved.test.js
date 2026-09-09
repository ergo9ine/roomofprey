/**
 * Round-9 Surface S14 approved original-bug improvements (Pack 1).
 *
 * - ROP1-B101 (S14-01): MiniGame_Render 0x54f10..0x54f70 paints Lock up/down
 *   arrows (i/_IMG_M_4 children 1/2, 11x8) at (baseX + LOCK_X[sel], baseY + 40)
 *   and (baseX + LOCK_X[sel], baseY + 76) with LOCK_X at 0x6e67c = [40, 56, 72],
 *   whereas MiniGame_checkTouchPoint 0x535d4..0x53610 and 0x5375c..0x5378c
 *   checks baseX + 41 + 15*sel and down y = baseY + 77. The port aligns arrow
 *   touch rects with LOCK_X and painted down y = baseY + 76 while retaining
 *   inclusive 12x15 padding and digit-before-arrow priority (0x53150/0x53470/0x53520).
 * - ROP1-B102 (S14-02): MiniGame_Render 0x55284..0x55358 draws 26x26 puzzle tiles
 *   at (60 + PUZ_X[col], 126 + PUZ_X[row]) with PUZ_X at 0x6e660 = [21, 47, 73]
 *   (grid origin (81, 147)), whereas MiniGame_checkTouchPoint 0x53220..0x53268
 *   and 0x53598..0x535cc divides offsets from (82, 148). The port aligns the
 *   touch grid origin to (81, 147). Approved ROP1-B179 later ends the cell zone
 *   at the drawn right edge x=158 (the APK's x=159..160 is its shadow band).
 * - ROP1-B103 (S14-03): MiniGame_HideNotify 0x53b50..0x53b8c clears only Lock
 *   direction +6 while DEX GameSurface.lambda$queueKey$2 0x3ceb8..0x3ceea drops
 *   hidden key-up, leaving a held ID3 Slate direction moving via Sla_Move 0x52e40
 *   and leaving ignored S14 popup keys in _iKeyCode blocking touch/OK confirmation
 *   (MiniGame_KeyProc 0x542f0..0x5438c, KeyPressed 0x54010..0x54020). The port
 *   clears a held ID3 Slate direction and ignored S14 popup keys on Hide while
 *   retaining admitted selector/CLR/ACK inputs, B45 short-press taps, and pending touches.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MiniGameSession } from '../src/minigames/session.js';
import { LOCK_ANSWERS, PUZ_SOLUTION_TRACE } from '../src/minigames/constants.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { lockHitFromPoint } from '../src/minigames/lock.js';
import { puzzleHitFromPoint } from '../src/minigames/puzzle.js';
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
    advance(ms) {
      time += ms;
    },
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
  const exits = [];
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
    onExit(result, receipt) {
      exits.push({ result, receipt });
    },
  });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas, 'expected mounted 240x400 minigame canvas');
  await env.raster.settle();
  time.frame(0);
  return {
    env,
    parent,
    time,
    session,
    controller: handle.controller,
    canvas,
    exits,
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
    keyDown(key, code = /^\d$/.test(key) ? `Digit${key}` : key) {
      canvas.dispatchEvent({
        type: 'keydown',
        bubbles: true,
        key,
        code,
        preventDefault() {},
        stopPropagation() {},
      });
    },
    keyUp(key, code = /^\d$/.test(key) ? `Digit${key}` : key) {
      canvas.dispatchEvent({
        type: 'keyup',
        bubbles: true,
        key,
        code,
        preventDefault() {},
        stopPropagation() {},
      });
    },
    hideApp() {
      env.dom.document.hidden = true;
      handle.controller.setActive(false, { appNotification: true });
    },
    showApp() {
      env.dom.document.hidden = false;
      handle.controller.setActive(true, { appNotification: true });
    },
    close() {
      handle.destroy();
      env.restore();
    },
  };
}

for (const id of [4, 5, 6]) {
  test(`Approved ROP1-B101 (S14-01): ID${id} Lock painted arrow edge pixels accept touch while retaining digit priority`, async () => {
    const h = await mountNativeMini(id);
    try {
      // Dismiss intro popup via real canvas tap + Render.
      h.tap(120, 200);
      h.time.frame();
      assert.equal(h.session.snapshot().popup, -1);
      assert.deepEqual(h.session.snapshot().digits, [0, 0, 0]);

      // Selection 0: painted down top row y=203 (x=105 and leftmost x=100) and leftmost up x=100 accept input.
      h.tap(105, 203);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 0, 0], 'painted down row y=203 decrements selection 0');

      h.tap(100, 170);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [0, 0, 0], 'leftmost painted up pixel x=100 increments selection 0');

      h.tap(100, 203);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 0, 0], 'leftmost painted down corner (100,203) decrements selection 0');

      // Inclusive overlap y=178..182 still prioritizes digit selection over up arrow.
      assert.deepEqual(lockHitFromPoint(100, 178, 0), { kind: 'digit', index: 0 });
      h.tap(100, 178);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 0, 0], 'digit overlap at y=178 selects digit 0 without stepping');

      // Selection 1: painted down row y=203 at x=121 accepts input.
      h.tap(116, 185);
      h.time.frame();
      assert.equal(h.session.snapshot().selectedDigit, 1);
      h.tap(121, 203);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 9, 0], 'painted down row y=203 decrements selection 1');

      // Selection 2: unpainted x=131 misses, while painted x=132 accepts up/down input.
      h.tap(132, 185);
      h.time.frame();
      assert.equal(h.session.snapshot().selectedDigit, 2);
      h.tap(131, 170);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 9, 0], 'unpainted x=131 outside LOCK_X[2]=132 misses');
      h.tap(132, 170);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 9, 1], 'painted x=132 increments selection 2');
      h.tap(132, 203);
      h.time.frame();
      assert.deepEqual(h.session.snapshot().digits, [9, 9, 0], 'painted (132,203) decrements selection 2');
    } finally {
      h.close();
    }
  });
}

test('Approved ROP1-B102 (S14-02): ID2 Puzzle painted tile edges select their drawn cells while keeping ROP1-B02 and ROP1-B05', async () => {
  const h = await mountNativeMini(2);
  try {
    // Dismiss intro popup via real canvas tap + Render.
    h.tap(120, 160);
    h.time.frame();
    assert.equal(h.session.snapshot().popup, -1);
    assert.deepEqual(h.session.snapshot().board, [6, 0, 5, 1, 4, 2, 3, 7, 99]);

    // Drawn cell 7 starts at (107, 199): tapping painted left edge (107, 210) selects cell 7 (not cell 6) and moves tile 7 into cell 8.
    h.tap(107, 210);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 0, 5, 1, 4, 2, 3, 99, 7], 'painted cell 7 left edge (107,210) moves tile 7 into cell 8');

    // Drawn cell 4 starts at (107, 173): tapping painted top-left corner (107, 173) moves tile 4 down into cell 7.
    h.tap(107, 173);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 0, 5, 1, 99, 2, 3, 4, 7], 'painted cell 4 corner (107,173) moves tile 4 into cell 7');

    // Drawn cell 1 starts at (107, 147): tapping painted top edge (107, 147) moves tile 0 down into cell 4.
    h.tap(107, 147);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 99, 5, 1, 0, 2, 3, 4, 7], 'painted cell 1 top edge (107,147) moves tile 0 into cell 4');

    // Drawn cell 0 starts at (81, 147): tapping painted top-left board corner (81, 147) moves tile 6 right into cell 1.
    h.tap(81, 147);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [99, 6, 5, 1, 0, 2, 3, 4, 7], 'painted top-left board corner (81,147) moves tile 6 into cell 1');

    // Unpainted (80, 147) and (81, 146) remain outside the grid.
    assert.equal(puzzleHitFromPoint(80, 147), null);
    assert.equal(puzzleHitFromPoint(81, 146), null);

    // Approved ROP1-B179 (S14-F01): the drawn grid ends at x=158; x=159..160
    // (the APK's shadow band) are outside the cell zone. ROP1-B05 (y=226
    // out-of-board row ignored) remains intact:
    // Move blank to cell 2 so we can test the right edge on row 1 (cell 5).
    h.tap(107, 147);
    h.time.frame();
    h.tap(133, 147);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 5, 99, 1, 0, 2, 3, 4, 7]);
    // Tap y=226 out-of-board -> ignored per ROP1-B05.
    h.tap(158, 226);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 5, 99, 1, 0, 2, 3, 4, 7], 'y=226 remains ignored per ROP1-B05');
    // Tap x=159 and x=160 on row 1 (y=174) -> outside the drawn grid (ROP1-B179).
    h.tap(159, 174);
    h.time.frame();
    h.tap(160, 174);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 5, 99, 1, 0, 2, 3, 4, 7], 'x=159..160 are outside the drawn grid per ROP1-B179');
    // Tap the last drawn column x=158 on row 1 (y=174) -> cell 5 moves tile 2 up into cell 2.
    h.tap(158, 174);
    h.time.frame();
    assert.deepEqual(h.session.snapshot().board, [6, 5, 2, 1, 0, 99, 3, 4, 7], 'x=158 selects cell 5 (last drawn column)');
  } finally {
    h.close();
  }
});

test('Approved ROP1-B103 (S14-03): ID3 Slate clears a held direction on Hide while preserving B45 short-press taps and selector/CLR keys', async () => {
  const h = await mountNativeMini(3);
  try {
    h.tap(120, 200);
    h.time.frame();
    assert.equal(h.session.snapshot().popup, -1);
    assert.equal(h.session.snapshot().positions[0].x, 77);

    // Hold Left, render once (x=76), hide, release Left while hidden, return after >2s: must stay at x=76 (not 73, 70).
    h.keyDown('ArrowLeft');
    h.time.frame();
    assert.equal(h.session.snapshot().positions[0].x, 76);
    h.hideApp();
    h.keyUp('ArrowLeft');
    h.time.advance(2500);
    h.showApp();
    h.time.frame();
    h.time.frame();
    assert.equal(h.session.snapshot().positions[0].x, 76, 'held direction released on Hide does not keep moving after Show');

    // ROP1-B45 short-press latch: tap+release Left BEFORE Hide moves 1px once on resumed Render even after >2s hidden.
    h.keyDown('ArrowLeft');
    h.keyUp('ArrowLeft');
    h.hideApp();
    h.time.advance(2500);
    h.showApp();
    h.time.frame();
    assert.equal(h.session.snapshot().positions[0].x, 75, 'B45 short-press direction tap moves 1px once on resume');
    h.time.frame();
    assert.equal(h.session.snapshot().positions[0].x, 75, 'B45 short-press tap does not repeat');

    // Selector ('0' -> layer 1) and CLR ('Escape' -> return) remain preserved across Hide.
    h.keyDown('0');
    h.hideApp();
    h.time.advance(1000);
    h.showApp();
    h.time.frame();
    assert.equal(h.session.snapshot().selectedLayer, 1);

    h.keyDown('Escape');
    h.hideApp();
    h.time.advance(1000);
    h.showApp();
    h.time.frame();
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].result.outcome, 'return');
  } finally {
    h.close();
  }
});

async function reachS14Popup(id, popup) {
  const h = await mountNativeMini(id);
  if (popup === 0) return h;
  h.tap(120, 200);
  h.time.frame();
  assert.equal(h.session.snapshot().popup, -1);
  if (id === 2 && popup === 2) {
    // S24-06: each cell is addressed by its PC-numpad-position digit.
    for (const cell of PUZ_SOLUTION_TRACE) {
      const digit = String(((2 - Math.floor(cell / 3)) * 3 + (cell % 3)) + 1);
      h.keyDown(digit);
      h.time.frame();
      h.keyUp(digit);
    }
  } else if (id >= 4 && popup === 2) {
    const answer = LOCK_ANSWERS[id];
    for (let col = 0; col < 3; col += 1) {
      if (col > 0) {
        h.keyDown('ArrowRight');
        h.time.frame();
        h.keyUp('ArrowRight');
      }
      for (let step = 0; step < answer[col]; step += 1) {
        h.keyDown('ArrowUp');
        h.time.frame();
        h.keyUp('ArrowUp');
      }
    }
  }
  h.keyDown('Enter');
  h.time.frame();
  h.keyUp('Enter');
  assert.equal(h.session.snapshot().popup, popup);
  return h;
}

test('Approved ROP1-B103 (S14-03): all 13 reachable S14 popup states clear ignored held keys on Hide so post-Show touch and OK confirm immediately', async () => {
  const states = [
    [2, 0], [3, 0], [4, 0], [5, 0], [6, 0],
    [2, 2], [4, 2], [5, 2], [6, 2],
    [2, 3], [4, 3], [5, 3], [6, 3],
  ];
  assert.equal(states.length, 13);

  for (const [id, popup] of states) {
    // 1) Touch confirmation after Hide + hidden key release.
    const hTouch = await reachS14Popup(id, popup);
    try {
      hTouch.keyDown('ArrowLeft');
      hTouch.time.frame();
      assert.equal(hTouch.session.snapshot().popup, popup);
      hTouch.hideApp();
      hTouch.keyUp('ArrowLeft');
      hTouch.time.advance(1500);
      hTouch.showApp();
      hTouch.tap(120, 200);
      hTouch.time.frame();
      if (popup === 0) {
        assert.equal(hTouch.session.snapshot().popup, -1, `ID${id} popup0 touch confirms after Hide`);
      } else {
        assert.equal(hTouch.exits.length, 1, `ID${id} popup${popup} touch exits after Hide`);
        assert.equal(hTouch.exits[0].result.outcome, popup === 2 ? 'success' : 'failure');
      }
    } finally {
      hTouch.close();
    }

    // 2) OK keydown confirmation after Hide + hidden key release.
    const hKey = await reachS14Popup(id, popup);
    try {
      hKey.keyDown('ArrowLeft');
      hKey.time.frame();
      assert.equal(hKey.session.snapshot().popup, popup);
      hKey.hideApp();
      hKey.keyUp('ArrowLeft');
      hKey.time.advance(1500);
      hKey.showApp();
      hKey.keyDown('Enter');
      hKey.time.frame();
      if (popup === 0) {
        assert.equal(hKey.session.snapshot().popup, -1, `ID${id} popup0 Enter confirms after Hide`);
      } else {
        assert.equal(hKey.exits.length, 1, `ID${id} popup${popup} Enter exits after Hide`);
        assert.equal(hKey.exits[0].result.outcome, popup === 2 ? 'success' : 'failure');
      }
    } finally {
      hKey.close();
    }
  }
});


