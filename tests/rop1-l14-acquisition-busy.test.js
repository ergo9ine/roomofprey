import test from 'node:test';
import assert from 'node:assert/strict';
import { frameBrowser } from './helpers/s21-frame-browser.js';

// nativeTouchHandleEvent0x653a8 locks the same mutex held by
// nativeLoop0x65354..0x65374, before onHandleEvent0x56964 dispatches
// DOWN19 to the PointXY owner. The acquisition frame's transparent DOM
// button must wait just like its canvas. DEX0x3c992/0x3c9aa/0x3c9d0
// captures the projected integer before waiting, including after resize.
test('INT-15: a busy acquisition DOWN queues the adapter point while shell clicks stay live', async t => {
  const page = await frameBrowser(t);
  await page.evaluate(() => {
    const layer = globalThis.document.createElement('section');
    layer.id = 'acquire-layer';
    const button = globalThis.document.createElement('button');
    button.textContent = 'acquisition';
    button.addEventListener('pointerdown', () => globalThis.effects.push('unqueued acquisition'));
    layer.append(button);
    globalThis.document.body.append(layer);
    const canvas = globalThis.document.querySelector('#game');
    globalThis.acquisitionPoints = [];
    globalThis.adapterCalls = 0;
    canvas.rop1DisplayPoint = () => { globalThis.adapterCalls++; return { x: 200, y: 367 }; };
    canvas.addEventListener('pointerdown', event => globalThis.acquisitionPoints.push(event.rop1GuestPoint));
    globalThis.beginFrame();
  });
  await page.locator('#acquire-layer button').dispatchEvent('pointerdown', {
    clientX: 328, clientY: 711, pointerId: 7, pointerType: 'touch', button: 0,
  });
  assert.deepEqual(await page.evaluate(() => globalThis.effects), []);
  assert.deepEqual(await page.evaluate(() => globalThis.acquisitionPoints), []);
  assert.equal(await page.evaluate(() => globalThis.adapterCalls), 1);
  await page.locator('#sound').click();
  assert.deepEqual(await page.evaluate(() => globalThis.effects), ['sound']);
  await page.evaluate(() => {
    globalThis.document.querySelector('#game').rop1DisplayPoint = () => { throw Error('must retain DOWN point'); };
    globalThis.finishFrame();
  });
  assert.deepEqual(await page.evaluate(() => globalThis.acquisitionPoints), [{ x: 200, y: 367 }]);
  assert.deepEqual(await page.evaluate(() => globalThis.effects), ['sound', 'pointerdown']);
  await page.locator('#acquire-layer button').dispatchEvent('click', { detail: 1, pointerId: 7 });
  assert.deepEqual(await page.evaluate(() => globalThis.acquisitionPoints), [{ x: 200, y: 367 }]);
});
