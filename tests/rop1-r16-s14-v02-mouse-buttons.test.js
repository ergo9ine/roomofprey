// S14-V02 (round 16): Non-primary mouse buttons (right=2, middle=1) must be
// dropped at the minigame cell, shadow, and margin pointer handlers, and their
// matching pointerup events ignored, while touch, pen, and primary mouse (0)
// continue to operate normally.
//
// Native rule (libroomofprey1.arm32):
// - onHandleEvent (0x56964): dispatches only event codes 2 (MainFrame_KeyPressed
//   0x4d924), 3 (MainFrame_KeyReleased 0x4d94c), 0x13 (MainFrame_PointPress
//   0x4d980) and 0x14 (MainFrame_PointRelease 0x4d9a8); Android's
//   GameSurface.onTouchEvent forwards touch press/release only and has no
//   secondary mouse-button concept.
// - MainFrame_setTouchPointTime (0x4e140): stores _tPointX/_tPointY
//   (0x4e168..0x4e180) solely from touch press coordinates.
// - Mirrors isPrimaryPointerButton (FACT 4 in src/app.js) across S14 surfaces.

import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createS14Browser } from './helpers/rop1-s14-browser.js';
import { appBrowser } from './helpers/s21-app-browser.js';

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

async function clickButton(page, x, y, button) {
  await page.mouse.move(x, y);
  await page.mouse.down({ button });
  await page.evaluate(() => globalThis.window.s14.frame(globalThis.window.s14.time + 60));
  await page.mouse.up({ button });
  return page.evaluate(() => globalThis.window.s14.frame(globalThis.window.s14.time + 60));
}

for (const id of [2, 3, 4, 5, 6]) {
  test(`S14-V02: ID${id} popup ignores right and middle mouse buttons and accepts primary left button`, async () => {
    const game = await browser.game(id);
    try {
      const { page, errors } = game;
      assert.equal(await page.evaluate(() => globalThis.window.s14.snapshot().popup), 0);

      for (const button of ['right', 'middle']) {
        for (const [x, y] of [[120, 200], [50, 10]]) {
          const snap = await clickButton(page, x, y, button);
          assert.equal(snap.popup, 0, `ID${id}: ${button} press at (${x},${y}) must not acknowledge popup 0`);
        }
      }

      const afterLeft = await clickButton(page, 120, 200, 'left');
      assert.equal(afterLeft.popup, -1, `ID${id}: primary left press must acknowledge popup 0`);
      assert.deepEqual(errors, []);
    } finally {
      await game.close();
    }
  });
}

test('S14-V02: ID2 puzzle drops right/middle presses on tiles and OK zone while keeping left, touch, and pen', async () => {
  const game = await browser.game(2);
  try {
    const { page, errors } = game;
    await clickButton(page, 120, 200, 'left');
    const initialBoard = [6, 0, 5, 1, 4, 2, 3, 7, 99];
    assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().board), initialBoard);

    for (const button of ['right', 'middle']) {
      // Movable tile 7 at (120, 212) (cell pointerdown)
      let snap = await clickButton(page, 120, 212, button);
      assert.deepEqual(snap.board, initialBoard, `ID2: ${button} press on tile cell must not move tile`);
      assert.equal(snap.popup, -1);

      // OK confirm zone at (120, 246) (cell pointerdown)
      snap = await clickButton(page, 120, 246, button);
      assert.equal(snap.popup, -1, `ID2: ${button} press on OK zone must not open failure popup`);
    }

    // Primary mouse moves tile 7 -> [6, 0, 5, 1, 4, 2, 3, 99, 7]
    const movedOnce = [6, 0, 5, 1, 4, 2, 3, 99, 7];
    let snap = await clickButton(page, 120, 212, 'left');
    assert.deepEqual(snap.board, movedOnce);

    // Pen primary contact (pointerType: 'pen', button: 0) moves tile back -> initialBoard
    await page.evaluate(() => {
      const cell = globalThis.document.querySelectorAll('button.mg-cell')[8];
      const down = new globalThis.PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: 11, pointerType: 'pen', isPrimary: true,
        button: 0, buttons: 1, clientX: 155, clientY: 212,
      });
      const up = new globalThis.PointerEvent('pointerup', {
        bubbles: true, cancelable: true, pointerId: 11, pointerType: 'pen', isPrimary: true,
        button: 0, buttons: 0, clientX: 155, clientY: 212,
      });
      cell.dispatchEvent(down);
      globalThis.window.s14.frame(globalThis.window.s14.time + 60);
      cell.dispatchEvent(up);
    });
    assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().board), initialBoard,
      'pen primary contact must still move tile');

    // Touch primary contact (pointerType: 'touch', button: 0) moves tile again -> movedOnce
    await page.evaluate(() => {
      const cell = globalThis.document.querySelectorAll('button.mg-cell')[7];
      const down = new globalThis.PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: 12, pointerType: 'touch', isPrimary: true,
        button: 0, buttons: 1, clientX: 120, clientY: 212,
      });
      const up = new globalThis.PointerEvent('pointerup', {
        bubbles: true, cancelable: true, pointerId: 12, pointerType: 'touch', isPrimary: true,
        button: 0, buttons: 0, clientX: 120, clientY: 212,
      });
      cell.dispatchEvent(down);
      globalThis.window.s14.frame(globalThis.window.s14.time + 60);
      cell.dispatchEvent(up);
    });
    assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().board), movedOnce,
      'touch primary contact must still move tile');

    assert.deepEqual(errors, []);
  } finally {
    await game.close();
  }
});

test('S14-V02: ID3 slate drops right/middle presses on picture, selector boxes, and cancel zone', async () => {
  const game = await browser.game(3);
  try {
    const { page, errors } = game;
    await clickButton(page, 120, 200, 'left');
    const initialPos = { x: 77, y: 122 };
    assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().positions[0]), initialPos);
    assert.equal(await page.evaluate(() => globalThis.window.s14.snapshot().selectedLayer), 0);

    for (const button of ['right', 'middle']) {
      // Picture body (shadow pointerdown)
      let snap = await clickButton(page, 120, 200, button);
      assert.deepEqual(snap.positions[0], initialPos, `ID3: ${button} press on picture must not move layer 0`);

      // Layer 2 selector box at (75, 265) (cell pointerdown)
      snap = await clickButton(page, 75, 265, button);
      assert.equal(snap.selectedLayer, 0, `ID3: ${button} press on selector box must not change layer`);

      // Cancel zone at (170, 265) (cell pointerdown)
      snap = await clickButton(page, 170, 265, button);
      assert.equal(await page.evaluate(() => globalThis.window.s14.handle.controller.finished), false,
        `ID3: ${button} press on cancel zone must not exit`);
    }

    // Primary left button still selects box 2 and moves layer 1
    let snap = await clickButton(page, 75, 265, 'left');
    assert.equal(snap.selectedLayer, 1);
    snap = await clickButton(page, 120, 180, 'left');
    assert.notDeepEqual(snap.positions[1], { x: 69, y: 65 });
    assert.deepEqual(errors, []);
  } finally {
    await game.close();
  }
});

for (const id of [4, 5, 6]) {
  test(`S14-V02: ID${id} lock drops right/middle presses and matching pointerup across cells and failure popup`, async () => {
    const game = await browser.game(id);
    try {
      const { page, errors } = game;
      await clickButton(page, 120, 200, 'left');
      assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().digits), [0, 0, 0]);
      assert.equal(await page.evaluate(() => globalThis.window.s14.snapshot().selectedDigit), 0);

      for (const button of ['right', 'middle']) {
        // Digit 2 column (120, 195)
        let snap = await clickButton(page, 120, 195, button);
        assert.equal(snap.selectedDigit, 0, `ID${id}: ${button} press on digit column must not select digit`);

        // UP arrow for column 0 (108, 172)
        snap = await clickButton(page, 108, 172, button);
        assert.deepEqual(snap.digits, [0, 0, 0], `ID${id}: ${button} press on UP arrow must not step digit`);

        // DOWN arrow for column 0 (108, 220)
        snap = await clickButton(page, 108, 220, button);
        assert.deepEqual(snap.digits, [0, 0, 0], `ID${id}: ${button} press on DOWN arrow must not step digit`);

        // OK confirm zone (120, 247)
        snap = await clickButton(page, 120, 247, button);
        assert.equal(snap.popup, -1, `ID${id}: ${button} press on OK zone must not open failure popup`);
      }

      // While a touch hold is active on UP arrow, a right/middle press+release must not cancel the hold!
      await page.evaluate(() => {
        const upBtn = [...globalThis.document.querySelectorAll('button.mg-cell')]
          .find(b => b.getAttribute('aria-label')?.includes('올리기'));
        upBtn.dispatchEvent(new globalThis.PointerEvent('pointerdown', {
          bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
          button: 0, buttons: 1, clientX: 108, clientY: 172,
        }));
        globalThis.window.s14.frame(globalThis.window.s14.time + 60);
      });
      assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().digits), [1, 0, 0]);

      // Non-primary mouse press + release on the same UP arrow during the touch hold
      await page.mouse.move(108, 172);
      await page.mouse.down({ button: 'right' });
      await page.mouse.up({ button: 'right' });
      await page.mouse.down({ button: 'middle' });
      await page.mouse.up({ button: 'middle' });

      // Advance past the 1000ms hold repeat threshold (MiniGame_Render 0x54fb0..0x54ffc):
      // touch hold must still be alive (_nativeLockReleased === false) and auto-step the digit!
      await page.evaluate(() => globalThis.window.s14.frame(globalThis.window.s14.time + 1100));
      const digitsDuringHold = await page.evaluate(() => globalThis.window.s14.snapshot().digits[0]);
      assert.ok(digitsDuringHold >= 2,
        `ID${id}: right/middle pointerdown+pointerup must not release an active touch hold (got ${digitsDuringHold})`);

      // Lift touch finger
      await page.evaluate(() => {
        const upBtn = [...globalThis.document.querySelectorAll('button.mg-cell')]
          .find(b => b.getAttribute('aria-label')?.includes('올리기'));
        upBtn.dispatchEvent(new globalThis.PointerEvent('pointerup', {
          bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
          button: 0, buttons: 0, clientX: 108, clientY: 172,
        }));
      });

      // Open failure popup via primary click on OK zone, then verify right/middle cannot dismiss popup 3
      const failSnap = await clickButton(page, 120, 247, 'left');
      assert.equal(failSnap.popup, 3);
      for (const button of ['right', 'middle']) {
        const after = await clickButton(page, 120, 200, button);
        assert.equal(after.resultTaken, false, `ID${id}: ${button} press must not acknowledge popup 3`);
        assert.equal(await page.evaluate(() => globalThis.window.s14.handle.controller.finished), false);
      }
      await clickButton(page, 120, 200, 'left');
      assert.equal(await page.evaluate(() => globalThis.window.s14.handle.controller.finished), true);
      assert.deepEqual(errors, []);
    } finally {
      await game.close();
    }
  });
}

test('S14-V02: production app.js Pack-1 minigame and letterbox bezel drop right/middle presses', async t => {
  const miniProbe = `
globalThis.s14V02App = {
  enterAndLaunch(id) {
    closeTitleMenuSilent();
    enterGameChrome();
    session = new GameSession({
      mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '13' + id.toString(16).padStart(2, '0') }] },
        strings: { entries: [] } }] },
      spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } }, gamePack: GAME_PACK,
    });
    session.loadMap(0); session.drainEffects(); session.tick();
    lastSnap = session.snapshot();
    processEffects(session.drainEffects(), request);
    frameLoop.nativeTimer = { period: 55, deadline: 0, epoch: 0, busy: false };
  },
  miniSnap: () => mg ? {
    ready: !!mg.controller?.ready,
    hidden: document.getElementById('panel-minigame')?.hidden !== false,
    ...mg.session.snapshot(),
  } : null,
};`;
  const h = await appBrowser(t, { extraProbe: miniProbe });
  const { page } = h;
  await page.setViewportSize({ width: 800, height: 600 });
  await page.waitForFunction(() => globalThis.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });
  let boot;
  do {
    await h.pump(1);
    boot = await page.evaluate(() => globalThis.s21App.snapshot());
    assert.equal(boot.halt, false);
  } while (boot.screen === 'splash');

  await page.evaluate(() => globalThis.s14V02App.enterAndLaunch(2));
  for (let i = 0; i < 20; i += 1) {
    await h.pump(1);
    const st = await page.evaluate(() => globalThis.s14V02App.miniSnap());
    if (st?.ready && !st.hidden) break;
  }
  assert.equal((await page.evaluate(() => globalThis.s14V02App.miniSnap())).popup, 0);

  const frameBox = await page.locator('#panel-minigame').boundingBox();
  assert.ok(frameBox && frameBox.width > 0);
  const inFrameX = frameBox.x + frameBox.width * 0.5;
  const inFrameY = frameBox.y + frameBox.height * 0.5;
  const marginX = Math.max(5, frameBox.x - 30);
  const marginY = inFrameY;

  // Right and middle clicks both in-frame and in the letterbox margin must NOT dismiss popup 0
  for (const button of ['right', 'middle']) {
    for (const [x, y] of [[inFrameX, inFrameY], [marginX, marginY]]) {
      await page.mouse.move(x, y);
      await page.mouse.down({ button });
      await h.pump(2);
      await page.mouse.up({ button });
      await h.pump(1);
      assert.equal((await page.evaluate(() => globalThis.s14V02App.miniSnap())).popup, 0,
        `production host: ${button} press at (${Math.round(x)},${Math.round(y)}) must be dropped`);
    }
  }

  // Left click in-frame dismisses popup 0
  await page.mouse.move(inFrameX, inFrameY);
  await page.mouse.down({ button: 'left' });
  await h.pump(2);
  await page.mouse.up({ button: 'left' });
  await h.pump(1);
  const activeSnap = await page.evaluate(() => globalThis.s14V02App.miniSnap());
  assert.equal(activeSnap.popup, -1);

  // Right and middle clicks on movable puzzle tile cell (7) must NOT move tile
  const tile7Box = await page.locator('#panel-minigame button.mg-cell').nth(7).boundingBox();
  assert.ok(tile7Box && tile7Box.width > 0);
  const initialBoard = [6, 0, 5, 1, 4, 2, 3, 7, 99];
  for (const button of ['right', 'middle']) {
    await page.mouse.move(tile7Box.x + tile7Box.width / 2, tile7Box.y + tile7Box.height / 2);
    await page.mouse.down({ button });
    await h.pump(2);
    await page.mouse.up({ button });
    await h.pump(1);
    assert.deepEqual((await page.evaluate(() => globalThis.s14V02App.miniSnap())).board, initialBoard,
      `production host: ${button} press on puzzle tile must be dropped`);
  }

  // Left click moves tile 7
  await page.mouse.move(tile7Box.x + tile7Box.width / 2, tile7Box.y + tile7Box.height / 2);
  await page.mouse.down({ button: 'left' });
  await h.pump(2);
  await page.mouse.up({ button: 'left' });
  await h.pump(1);
  assert.deepEqual((await page.evaluate(() => globalThis.s14V02App.miniSnap())).board, [6, 0, 5, 1, 4, 2, 3, 99, 7]);
  assert.deepEqual(h.errors, []);
});
