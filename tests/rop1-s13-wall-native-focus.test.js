// S13-01: Pack-1 wall (minigame ID0) native keyboard play must not paint a
// browser focus rectangle over the recovered art.
//
// Native rule (libroomofprey1.arm32):
// - MiniGame_Render 0x54d88, ID0 body 0x5509c..0x55280: the frame is the
//   cached background child 2 (0x5512c), the six wall parts in ORDER_DRAW
//   (0x55164..0x551a4), optional debris (0x55730) and the hammer sprite
//   (0x55228). The hammer position is selected by the session's Break+1
//   byte (0x551c8..0x55204); MiniGame_KeyProc 0x542ac -> 0x54960..0x54978
//   changes only that byte on a right key. MiniGame_Initialize 0x55bfc
//   draws only the four RGB70 picture border rectangles (0x55c28, 0x55c58,
//   0x55c8c, 0x55cc0); there is no per-cell rectangle.
//
// Port rule: the wall grid still carries real focusable buttons for
// accessibility, and the non-native fallback keeps its :focus-visible ring
// (tests/minigames-wall.test.js pins that), but in the Pack-1 native-key
// presentation (data-native-key-render) the browser ring must not appear:
// the native selected-cell indicator is the hammer sprite.
//
// The native key route moves only the session selection, not DOM focus
// (controller _consumeNativeKey -> wallMove/dispatch 'select'), so a stale
// ring can otherwise stay on the previous cell after ArrowRight.

import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

async function acknowledgeInstructions(page) {
  await page.keyboard.down('Enter');
  await page.waitForTimeout(100);
  // Native keys are latched by KeyProc and consumed inside Process/Render.
  await page.evaluate(() => window.s14.frame());
  await page.keyboard.up('Enter');
  await page.waitForFunction(() => window.s14.snapshot().popup === -1);
  await page.waitForFunction(() => document.querySelector('.mg-wall-grid.mg-wall-art'));
}

const activeState = page => page.evaluate(() => {
  const el = document.activeElement;
  const cs = el ? getComputedStyle(el) : null;
  return {
    tag: el?.tagName ?? null,
    cls: el?.className ?? '',
    region: el?.getAttribute?.('data-region') ?? null,
    text: el?.textContent ?? '',
    focusVisible: el?.matches?.(':focus-visible') === true,
    outlineStyle: cs?.outlineStyle ?? null,
    outlineWidth: cs?.outlineWidth ?? null,
  };
});

test('S13-01: native wall keyboard focus draws no cell rectangle and leaves no stale ring', async () => {
  const game = await browser.game(0, { native: true });
  try {
    const { page, errors } = game;
    await page.waitForFunction(() => window.s14.snapshot().popup === 0);
    await acknowledgeInstructions(page);
    assert.equal((await page.evaluate(() => window.s14.snapshot())).selected, 0);

    // The native instruction acknowledgement lands DOM focus on region 0.
    // It is genuinely :focus-visible, but native mode must not paint the
    // 2px white browser ring over the wall art (MiniGame_Initialize only
    // draws the four RGB70 picture borders).
    const focused = await activeState(page);
    assert.equal(focused.tag, 'BUTTON');
    assert.equal(focused.region, '0');
    assert.equal(focused.focusVisible, true,
      'the cell keeps accessible keyboard focus');
    assert.equal(focused.outlineStyle, 'none',
      'native wall art must not gain a browser focus rectangle');

    // Right key: MiniGame_KeyProc 0x54960..0x54978 changes Break+1 only;
    // the port moves the session selection, not DOM focus. The old cell
    // stays focused (so an outline rule would leave a stale rectangle).
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(100);
    await page.evaluate(() => window.s14.frame());
    await page.keyboard.up('ArrowRight');
    await page.waitForFunction(() => window.s14.snapshot().selected === 1);

    const afterMove = await activeState(page);
    assert.equal(afterMove.region, '0', 'native key movement does not move DOM focus');
    assert.equal(afterMove.focusVisible, true);
    assert.equal(afterMove.outlineStyle, 'none',
      'no stale white rectangle over the previously selected cell');
    assert.deepEqual(errors, []);
  } finally {
    await game.close();
  }
});

test('S13-01: non-native fallback keeps the visible keyboard focus ring', async () => {
  const game = await browser.game(0, { native: false });
  try {
    const { page } = game;
    await page.waitForFunction(() => window.s14.snapshot().popup === 0);
    await acknowledgeInstructions(page);
    // No native hammer indicator exists on the fallback path, so the
    // browser ring stays (the native-mode suppression is scoped by
    // data-native-key-render and must not leak into packs 2-6).
    const cell = await page.evaluate(() => {
      const el = document.querySelector('.mg-wall-grid > button');
      el.focus();
      const cs = getComputedStyle(el);
      return { focusVisible: el.matches(':focus-visible'), outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth, outlineColor: cs.outlineColor };
    });
    assert.equal(cell.focusVisible, true);
    assert.equal(cell.outlineStyle, 'solid');
    assert.equal(cell.outlineWidth, '2px');
    assert.equal(cell.outlineColor, 'rgb(255, 255, 255)');
  } finally {
    await game.close();
  }
});
