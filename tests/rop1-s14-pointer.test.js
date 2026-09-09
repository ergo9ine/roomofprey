import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

// MiniGame_checkTouchPoint 0x53064..0x53088 requests OK for every popup
// coordinate before hit testing; MiniGame_Render 0x5503c consumes it.
for (const [id, y] of [[2, 10], [3, 10], [4, 10], [5, 10], [6, 10], [3, 38], [3, 66], [4, 38]]) {
  test(`S14-05: ID${id} popup accepts a real press over invisible controls at y${y}`, async () => {
    const game = await browser.game(id);
    try {
      const { page } = game;
      const target = await page.evaluate(y => document.elementFromPoint(50, y)?.tagName, y);
      assert.equal(target, 'BUTTON');
      await page.mouse.move(50, y);
      await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 0, 'press queues until Render');
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1, 'held press acknowledges at Render');
      await page.mouse.up();
      assert.equal(await page.evaluate(() => window.s14.snapshot().popup), -1, 'release cannot confirm the active game');
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

for (const success of [false, true]) {
  test(`S14-05: a real top-band press acknowledges ${success ? 'success' : 'failure'} once`, async () => {
    const game = await browser.game(4);
    try {
      const { page } = game;
      await page.evaluate(success => {
        window.s14.session.dispatch({ type: 'confirm' });
        if (success) [9, 3, 1].forEach((digit, index) => {
          for (let i = 0; i < digit; i++) window.s14.session.dispatch({ type: 'digit', index, dir: 'up' });
        });
        window.s14.handle.controller.confirm();
      }, success);
      assert.equal(await page.evaluate(() => window.s14.snapshot().popup), success ? 2 : 3);
      await page.mouse.move(50, 10);
      await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.snapshot().resultTaken), false);
      assert.equal(await page.evaluate(() => window.s14.frame().resultTaken), true);
      await page.mouse.up();
      assert.equal(await page.evaluate(() => window.s14.handle.controller.finished), true);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

// MiniGame_checkTouchPoint 0x5364c..0x53754 centers the selected image
// using its actual width/height, then clamps. checkTouchRegion 0x52cbc..
// 0x52cf4 and selector calls 0x531d4/0x534c0 include endpoint pixels.
test('S14-06: slate picture presses reach the raw queue through the overlay', async () => {
  const game = await browser.game(3);
  try {
    const { page } = game;
    await page.mouse.click(10, 120);
    await page.evaluate(() => window.s14.frame());
    assert.equal(await page.evaluate(() => document.elementFromPoint(120, 180).className), 'mg-hit');
    await page.mouse.move(120, 180);
    await page.mouse.down();
    assert.deepEqual(await page.evaluate(() => window.s14.snapshot().positions[0]), { x: 77, y: 122 });
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 39, y: 41 });
    await page.mouse.move(80, 140);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 39, y: 41 }, 'motion is not another press');
    await page.mouse.up();
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 39, y: 41 });
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('Approved ROP1-B131 (S14-02): slate selector and picture endpoint pixels survive DOM gaps', async () => {
  const game = await browser.game(3);
  try {
    const { page } = game;
    await page.mouse.click(10, 120); await page.evaluate(() => window.s14.frame());
    for (const [x, layer] of [[77, 1], [86, 2], [68, 0]]) {
      await page.mouse.move(x, 268); await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.frame().selectedLayer), layer);
      await page.mouse.up();
    }
    await page.mouse.click(179, 272);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 77, y: 122 });
    await page.mouse.click(60, 127);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 0, y: 0 });
    await page.mouse.click(180, 273);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().positions[0]), { x: 0, y: 0 });
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

// MainFrame_setTouchPointTime 0x4e158..0x4e180 latches DOWN. Render
// 0x5503c consumes it; MiniGame_checkTouchPoint 0x53598..0x535cc moves a
// tile and 0x534cc..0x534dc selects a layer without waiting for release.
for (const releaseFirst of [false, true]) {
  test(`S14-07: puzzle tile moves only at Render (${releaseFirst ? 'quick tap' : 'held press'})`, async () => {
    const game = await browser.game(2);
    try {
      const { page } = game;
      await page.mouse.click(10, 120); await page.evaluate(() => window.s14.frame());
      const initial = [6, 0, 5, 1, 4, 2, 3, 7, 99];
      await page.mouse.move(118, 210); await page.mouse.down();
      if (releaseFirst) await page.mouse.up();
      assert.deepEqual(await page.evaluate(() => window.s14.snapshot().board), initial);
      const moved = [6, 0, 5, 1, 4, 2, 3, 99, 7];
      assert.deepEqual(await page.evaluate(() => window.s14.frame().board), moved);
      if (!releaseFirst) await page.mouse.up();
      assert.deepEqual(await page.evaluate(() => window.s14.snapshot().board), moved);
      assert.deepEqual(await page.evaluate(() => window.s14.frame().board), moved, 'release cannot undo the move');
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

test('S14-07: slate selector button changes layer while still held', async () => {
  const game = await browser.game(3);
  try {
    const { page } = game;
    await page.mouse.click(10, 120); await page.evaluate(() => window.s14.frame());
    await page.mouse.move(74, 265); await page.mouse.down();
    assert.equal(await page.evaluate(() => window.s14.snapshot().selectedLayer), 0);
    assert.equal(await page.evaluate(() => window.s14.frame().selectedLayer), 1);
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.s14.snapshot().selectedLayer), 1);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S14-07: puzzle confirmation is queued on press and cannot acknowledge its result on release', async () => {
  const game = await browser.game(2);
  try {
    const { page } = game;
    await page.mouse.click(10, 120); await page.evaluate(() => window.s14.frame());
    await page.mouse.move(120, 246); await page.mouse.down();
    assert.equal(await page.evaluate(() => window.s14.snapshot().popup), -1);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), 3);
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.s14.frame().resultTaken), false);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S14-13: decoded native controls retain semantic keyboard accessibility', async () => {
  for (const id of [2, 3, 4]) {
    const game = await browser.game(id);
    try {
      const { page } = game;
      const clickLabel = text => page.evaluate(text => {
        [...document.querySelectorAll('.mg-ghost')].find(button => button.textContent === text).click();
      }, text);
      await clickLabel('확인');
      assert.equal(await page.evaluate(() => window.s14.snapshot().popup), -1);
      if (id === 3) {
        await clickLabel('네모 2');
        assert.equal(await page.evaluate(() => window.s14.snapshot().selectedLayer), 1);
        await clickLabel('←');
        assert.equal(await page.evaluate(() => window.s14.snapshot().positions[1].x), 68);
        await clickLabel('나가기');
        assert.equal(await page.evaluate(() => window.s14.handle.controller.finished), true);
      } else if (id === 4) {
        await clickLabel('선택 2');
        assert.equal(await page.evaluate(() => window.s14.snapshot().selectedDigit), 1);
      }
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  }
});
