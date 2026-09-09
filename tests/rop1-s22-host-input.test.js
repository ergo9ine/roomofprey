import test from 'node:test';
import assert from 'node:assert/strict';
import { inputBrowser, back, startGame, repeatKey } from './helpers/rop1-s22-browser.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';

// TitleFrame_KeyPressed 0x5e1e8..0x5e230: any key, including -16,
// requests loader4 only when the Process counter is greater than nine.
test('S22-01 Back retains the interactive title counter gate', () => {
  let frame = 9;
  const menu = createNativeTitleMenu({ getProcessFrame: () => frame, deferTitleDismiss: true });
  assert.equal(menu.pressKey('back').intent, null);
  frame = 10;
  assert.equal(menu.pressKey('back').intent.type, 'title-dismissed');
});

// MainActivity.dispatchKeyEvent dex:0x3d5c4..0x3d5e2 forwards every
// ACTION_DOWN with getRepeatCount. onHandleEvent 0x56974..0x56990 has
// no repeat gate. OptionMenu_KeyPressed -5/53/-16 all enter 0x5b31c.
test('S22-04 repeated phone commands reach title and secondary owners', async () => {
  await inputBrowser(async (page, errors) => {
    await repeatKey(page, 'Escape', 'Escape');
    await page.waitForFunction(() => globalThis.s22.state().title?.view === 'main');
    await page.keyboard.press('ArrowDown');
    for (const [key, code] of [['5', 'Digit5'], ['5', 'Numpad5'], ['Enter', 'Enter'], [' ', 'Space'], ['Escape', 'Escape']]) {
      await page.keyboard.press('5');
      await page.waitForFunction(() => globalThis.s22.state().secondary === 'options');
      await repeatKey(page, '5', 'Digit5', { ctrlKey: true });
      assert.equal(await page.evaluate(() => globalThis.s22.state().secondary), 'options');
      await repeatKey(page, key, code);
      await page.waitForFunction(() => globalThis.s22.state().secondary === null);
    }
    await startGame(page);
    for (const key of ['5', 'Escape']) {
      await page.evaluate(() => globalThis.s22.openOptions());
      await page.waitForFunction(() => globalThis.s22.state().secondary === 'options');
      await repeatKey(page, key, key === '5' ? 'Digit5' : 'Escape');
      await page.waitForFunction(() => globalThis.s22.state().secondary === null);
    }
    assert.deepEqual(errors, []);
  });
});

// MainActivity.toWipiKey dex:0x3d634 maps BACK to -16; onHandleEvent
// 0x5698c forwards it to the active owner. OptionMenu_KeyPressed
// 0x5b180 -> 0x5b31c saves/returns. MiniGame_KeyProc 0x54304/0x54384
// handles popup CLR; active slate CLR 0x54474 -> 0x54c20 exits.
test('S22-01 browser Back and Escape reach the same title and minigame owners', async () => {
  await inputBrowser(async (page, errors) => {
    await back(page);
    await page.waitForFunction(() => globalThis.s22.state().title?.view === 'main');
    const before = await page.evaluate(() => globalThis.s22.state().title.mainSelected);
    await back(page);
    assert.equal(await page.evaluate(() => globalThis.s22.state().title.mainSelected), before);
    assert.equal(await page.evaluate(() => globalThis.s22.state().title.view), 'main');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.s22.state().secondary === 'options');
    await back(page);
    await page.waitForFunction(() => globalThis.s22.state().secondary === null);
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.s22.state().secondary === 'options');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => globalThis.s22.state().secondary === null);
    await startGame(page);
    await page.evaluate(() => globalThis.s22.mountMini(3));
    await page.waitForFunction(() => globalThis.s22.state().miniReady && globalThis.s22.state().mini?.popup === 0);
    await back(page);
    await page.waitForFunction(() => globalThis.s22.state().mini?.popup === -1);
    await back(page);
    // The mounted fixture has no story request to resolve. Observe the
    // real mini result before the host correctly rejects that stale handoff.
    await page.waitForFunction(() => globalThis.s22.state().mini?.result?.outcome === 'return');
    for (const id of [0, 1, 2, 3, 4, 5, 6]) {
      await page.evaluate(id => globalThis.s22.mountMini(id), id);
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      await back(page);
      await page.waitForFunction(() => globalThis.s22.state().mini?.popup === -1);
      if (id !== 3) {
        await back(page);
        assert.equal(await page.evaluate(() => globalThis.s22.state().mini.result), null);
      }
    }
    for (const [popup, outcome] of [[2, 'success'], [3, 'failure']]) {
      await page.evaluate(() => globalThis.s22.mountMini(3));
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      await page.evaluate(value => globalThis.s22.popup(value), popup);
      await back(page);
      await page.waitForFunction(outcome => globalThis.s22.state().mini?.result?.outcome === outcome, outcome);
    }
    assert.deepEqual(errors, []);
  });
});

// onHandleEvent 0x56974..0x56990 delivers DOWN/UP to the current owner.
// MiniGame_KeyPressed 0x54010..0x5401c preserves the first key; every
// MiniGame_KeyReleased 0x53f54..0x53f60 clears it to -9999. KeyProc
// 0x542f8..0x543a4 consumes CLR during Render before its release.
// Approved ROP1-B130 (S14-01): the port correction releases the latch only
// when the released key is the latched key, so a Back UP of another key
// leaves ArrowRight held and latched; its DOWN is dropped and the popup
// stays open until ArrowRight itself is released. Mini 1 additionally
// follows Approved ROP1-B97 (S13-02), which keeps the Dryer latch across
// the same non-matching Back UP.
test('S22-01 completed Back releases a held direction before the next Back', async () => {
  await inputBrowser(async (page, errors) => {
    await back(page);
    await page.waitForFunction(() => globalThis.s22.state().title?.view === 'main');
    await page.keyboard.press('ArrowDown');
    await startGame(page);
    for (const id of [0, 1, 2, 4, 5, 6]) {
      await page.evaluate(id => globalThis.s22.mountMini(id), id);
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      await page.keyboard.down('ArrowRight');
      let arrowHeld = true;
      try {
        await back(page);
        assert.equal(await page.evaluate(() => globalThis.s22.state().mini.popup), 0,
          `mini ${id}: the first Back DOWN preserves the held direction`);
        await back(page);
        assert.equal(await page.evaluate(() => globalThis.s22.state().mini.popup), 0,
          `mini ${id}: Approved ROP1-B130 keeps ArrowRight latched across the Back UP`);
        await page.keyboard.up('ArrowRight');
        arrowHeld = false;
        await back(page);
        assert.equal(await page.evaluate(() => globalThis.s22.state().mini.popup), -1,
          `mini ${id}: releasing the held direction lets the next Back dismiss`);
      } finally {
        if (arrowHeld) await page.keyboard.up('ArrowRight');
      }
    }
    assert.deepEqual(errors, []);
  });
});
