import test from 'node:test';
import assert from 'node:assert/strict';
import { frameBrowser } from './helpers/s21-frame-browser.js';

// nativeLoop 0x65354..0x65374 serializes nativeTouchHandleEvent
// 0x653a8..0x653c8. DEX GameSurface.onTouchEvent 0x3c888..0x3c9f2
// queues surface MotionEvents; browser shell controls have their own owner.
test('S21-03/R01: real shell controls during a successful frame keep their owners', async t => {
  const page = await frameBrowser(t);
  await page.evaluate(() => window.beginFrame());
  for (const id of ['sound', 'fullscreen', 'pause', 'link']) {
    await page.locator(`#${id}`).click();
  }
  await page.locator('#input').click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'input');
  const expected = ['sound', 'fullscreen', 'pause', 'link'];
  assert.deepEqual(await page.evaluate(() => window.effects), expected);
  await page.evaluate(() => window.finishFrame());
  assert.deepEqual(await page.evaluate(() => window.effects), expected);
});

// GameSurface.onTouchEvent decodes guest touch actions (DEX 0x3c8be..0x3c91c).
// The browser's primary-button mapping must not give a rejected button a click.
test('S21-03/R03: a busy right click cannot suppress the next idle left click', async t => {
  const page = await frameBrowser(t);
  await page.evaluate(() => window.beginFrame());
  await page.locator('#game').click({ button: 'right' });
  await page.evaluate(() => window.finishFrame());
  await page.locator('#sound').click();
  assert.equal(await page.evaluate(() => window.effects.filter(e => e === 'sound').length), 1);
  assert.equal(await page.evaluate(() => window.effects.filter(e => e === 'pointerdown').length), 0);
});

test('S21-03: guest surface and bezel margin still queue through frame completion', async t => {
  const page = await frameBrowser(t);
  for (const selector of ['#game', '#margin']) {
    await page.evaluate(() => { window.effects.length = 0; window.beginFrame(); });
    await page.locator(selector).click({ position: { x: 10, y: 10 } });
    assert.deepEqual(await page.evaluate(() => window.effects), []);
    await page.evaluate(() => window.finishFrame());
    assert.deepEqual(await page.evaluate(() => window.effects), ['pointerdown', 'pointerup']);
  }
});
