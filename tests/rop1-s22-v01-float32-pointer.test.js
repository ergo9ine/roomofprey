import test from 'node:test';
import assert from 'node:assert/strict';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';
import { inputBrowser, startGame } from './helpers/rop1-s22-browser.js';

// FixedRenderGeometry.touchX/touchY (classes.dex code_items 0x3c4f8/0x3c548,
// insns 0x3c516..0x3c544 and 0x3c566..0x3c594):
//   trunc((x * width / max(1, viewW) - marginX) / scale), clamp 0..239 / 0..399.
// MainActivity$GameSurface.onTouchEvent (code_item 0x3c878) passes
// MotionEvent.getX/getY at 0x3c982/0x3c99a and getWidth/getHeight at
// 0x3c98a/0x3c9a2; onMeasure 0x3cfec builds FixedRenderGeometry(w,h,240,400)
// from the same specs and calls setFixedSize(w,h) at 0x3d03a, so viewW is
// geometry.width and a physical pixel p maps to trunc((p - draw)/scale),
// where S22-01 sets draw to the truncated integer margin (the APK keeps
// the float margin in Java touch).
// Chromium delivers the same physical pixel as binary32 CSS pixels
// (clientX = Math.fround(p / dpr)), which is a few ulps below p/dpr.

const FRACTIONAL_DPRS = [1.1, 1.25, 1.5, 1.75, 2.25, 2.5, 2.625];
const VIEWPORTS = [
  [1280, 720], [1920, 1080], [1366, 768], [1440, 900], [1536, 864],
  [2560, 1440], [1463, 823], [1024, 768], [800, 600], [360, 640],
  [390, 844], [393, 900], [412, 915], [240, 400], [288, 600], [391, 845],
];

function project(cssW, cssH, nominalDpr) {
  // window.devicePixelRatio is the browser's binary32 device scale
  // (deviceScaleFactor 1.1 reports 1.100000023841858).
  const dpr = Math.fround(nominalDpr);
  const width = Math.round(cssW * dpr), height = Math.round(cssH * dpr);
  const geometry = rop1DisplayGeometry(width, height);
  const rect = { left: 0, top: 0, width: cssW, height: cssH };
  const useW = width * 400 <= height * 240;
  const sn = useW ? width : height, sd = useW ? 240 : 400;
  const marginXNum = width * sd - 240 * sn, marginYNum = height * sd - 400 * sn;
  // S22-01: the port projects from the truncated integer origin, so logical
  // k starts at the physical pixel ceil(draw + k*scale) with scale = sn/sd
  // (the APK exact float-margin boundary ceil(margin + k*scale) is one
  // pixel later whenever the margin has a fraction).
  const firstPixel = (draw, k) => Math.ceil((2 * sd * draw + 2 * k * sn) / (2 * sd));
  return { dpr, width, height, geometry, rect, marginXNum, marginYNum, firstPixel };
}

test('S22-V01 binary32 pointer at every fractional-DPR physical boundary maps to the shared-margin logical pixel', () => {
  let checked = 0;
  for (const [cssW, cssH] of VIEWPORTS) {
    for (const nominalDpr of FRACTIONAL_DPRS) {
      const { dpr, width, height, geometry, rect, firstPixel }
        = project(cssW, cssH, nominalDpr);
      for (let k = 0; k < 240; k++) {
        const p = firstPixel(geometry.drawX, k);
        if (p < 0 || p >= width) continue;
        const point = rop1DisplayPoint({
          clientX: Math.fround(p / dpr), clientY: Math.fround(200.5 / dpr),
        }, geometry, rect, dpr);
        assert.equal(point.x, k, `${cssW}x${cssH}@${dpr} physical x ${p}`);
        checked++;
      }
      for (let k = 0; k < 400; k++) {
        const p = firstPixel(geometry.drawY, k);
        if (p < 0 || p >= height) continue;
        const point = rop1DisplayPoint({
          clientX: Math.fround(120.5 / dpr), clientY: Math.fround(p / dpr),
        }, geometry, rect, dpr);
        assert.equal(point.y, k, `${cssW}x${cssH}@${dpr} physical y ${p}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 60000, `checked ${checked} boundaries`);
});

test('S22-V01 cited viewports and integer DPRs keep the exact APK boundary', () => {
  // 1280x720 CSS at DPR 1.25: 1600x900 buffer, scale 2.25, marginX 530.
  // Logical 152 starts at physical 530 + 152*2.25 = 872, the quick-save icon.
  const wide = project(1280, 720, 1.25);
  assert.deepEqual(rop1DisplayPoint({
    clientX: Math.fround(871 / wide.dpr), clientY: Math.fround(878 / wide.dpr),
  }, wide.geometry, wide.rect, wide.dpr), { x: 151, y: 390 });
  assert.deepEqual(rop1DisplayPoint({
    clientX: Math.fround(872 / wide.dpr), clientY: Math.fround(878 / wide.dpr),
  }, wide.geometry, wide.rect, wide.dpr), { x: 152, y: 390 });
  // 1463x823 CSS at DPR 1.75: 2560x1440 buffer, scale 3.6, marginX 848.
  // Logical 110 starts at physical 1244.
  const tall = project(1463, 823, 1.75);
  assert.deepEqual(rop1DisplayPoint({
    clientX: Math.fround(1244 / tall.dpr), clientY: Math.fround(1404 / tall.dpr),
  }, tall.geometry, tall.rect, tall.dpr), { x: 110, y: 390 });
  assert.deepEqual(rop1DisplayPoint({
    clientX: Math.fround(1243 / tall.dpr), clientY: Math.fround(1404 / tall.dpr),
  }, tall.geometry, tall.rect, tall.dpr), { x: 109, y: 390 });
  // Integer DPR reports exact CSS pixels; every boundary is unchanged.
  for (const dpr of [1, 2, 3]) {
    const { width, height, geometry, rect, firstPixel }
      = project(1280, 720, dpr);
    for (let k = 0; k < 240; k++) {
      const p = firstPixel(geometry.drawX, k);
      if (p < 0 || p >= width) continue;
      assert.equal(rop1DisplayPoint({ clientX: p / dpr, clientY: 0 }, geometry, rect, dpr).x,
        k, `integer DPR ${dpr} physical x ${p}`);
    }
    for (let k = 0; k < 400; k++) {
      const p = firstPixel(geometry.drawY, k);
      if (p < 0 || p >= height) continue;
      assert.equal(rop1DisplayPoint({ clientX: 0, clientY: p / dpr }, geometry, rect, dpr).y,
        k, `integer DPR ${dpr} physical y ${p}`);
    }
  }
});

test('S22-V01 genuine sub-pixel pointers keep the pre-existing rational map', () => {
  // Positions between physical pixels are not snapped; the values are the
  // base map measured before the recovery was added.
  const subPixel = (cssW, cssH, nominalDpr, physicalX, physicalY) => {
    const { dpr, geometry, rect } = project(cssW, cssH, nominalDpr);
    return rop1DisplayPoint({
      clientX: Math.fround(physicalX / dpr), clientY: Math.fround(physicalY / dpr),
    }, geometry, rect, dpr);
  };
  assert.deepEqual(subPixel(1280, 720, 1.25, 872.4, 878.4), { x: 152, y: 390 });
  assert.deepEqual(subPixel(1280, 720, 1.25, 871.6, 877.6), { x: 151, y: 390 });
  assert.deepEqual(subPixel(1463, 823, 1.75, 1244.5, 1404.5), { x: 110, y: 390 });
  assert.deepEqual(subPixel(1463, 823, 1.75, 1243.4, 1403.4), { x: 109, y: 389 });
  assert.deepEqual(subPixel(393, 900, 1.3, 300.4, 600.4), { x: 141, y: 207 });
  assert.deepEqual(subPixel(393, 900, 1.3, 300.6, 600.6), { x: 141, y: 207 });
});

// FixedRenderGeometry.touchX DEX0x3c516..0x3c544 and touchY 0x3c566..0x3c594
// truncate the transformed float; they never round to the nearest integer.
// Chromium stores the CSS point as binary32, so only a coordinate that is the
// float32 encoding of a physical pixel may be recovered. Genuine subpixel pen
// positions stay below the native truncation even when they are close to an
// integer. GameFrame_checkTouchPoint 0x3c700 uses the integer result directly.
test('S22-V01 near-integer genuine subpixels keep the native truncation on both axes', () => {
  const at = (geometry, rect, dpr, clientX, clientY) =>
    rop1DisplayPoint({ clientX, clientY }, geometry, rect, dpr);
  // 240x400 @ DPR1: client pixels are physical pixels, so both are genuinely
  // below the quick-save x152 and the HUD y380 boundaries.
  const square = project(240, 400, 1);
  assert.deepEqual(at(square.geometry, square.rect, square.dpr, 151.9990234375, 390),
    { x: 151, y: 390 });
  assert.deepEqual(at(square.geometry, square.rect, square.dpr, 160, 379.9990234375),
    { x: 160, y: 379 });
  // 1280x720 @ DPR1.25: 697.599609375 is six float32 steps below the encoding
  // of physical 872 (697.5999755859375); 854.9995 is physical y below the
  // y380 HUD edge at 855. Both stay in the previous logical column/row.
  const wide = project(1280, 720, 1.25);
  assert.deepEqual(at(wide.geometry, wide.rect, wide.dpr, 697.599609375, 702.4000244140625),
    { x: 151, y: 390 });
  assert.deepEqual(at(wide.geometry, wide.rect, wide.dpr, 697.5999755859375,
    Math.fround(854.9995 / wide.dpr)), { x: 152, y: 379 });
});

// The float32 encoding interval belongs to the candidate pixel's CSS position,
// so the measured content origin is part of the check (rect.left/top), not a
// viewport-wide radius.
test('S22-V01 float32 recovery includes the measured content origin', () => {
  const wide = project(1280, 720, 1.25);
  const rect = { left: 424, top: 10, width: 1280, height: 720 };
  const at = clientX => rop1DisplayPoint({
    clientX: Math.fround(424 + clientX / wide.dpr),
    clientY: Math.fround(10 + 878 / wide.dpr),
  }, wide.geometry, rect, wide.dpr);
  assert.equal(at(872).x, 152);
  assert.equal(at(871.9996).x, 151);
});

// 1463x823 @ DPR1.75 renders a rounded 2560x1440 buffer for 2560.25x1440.25
// device pixels. The same transform must drive the recovered point and the
// continuous point: clientX 710.8571166992188 (the float32 encoding of
// physical 1244) and the larger 710.8628540039062 both project to logical 110.
// The recovered 1244 is the start of GameFrame_checkTouchPoint's quick-save
// zone; a backwards step here made the zone edge depend on the server pixel.
test('S22-V01 rounded-buffer pointer projection never moves backwards', () => {
  const tall = project(1463, 823, 1.75);
  const at = clientX => rop1DisplayPoint({
    clientX, clientY: 802.2857055664062,
  }, tall.geometry, tall.rect, tall.dpr);
  assert.deepEqual(at(710.8571166992188), { x: 110, y: 390 });
  assert.deepEqual(at(710.8628540039062), { x: 110, y: 390 });
  let previous = -1;
  for (let step = 0; step <= 600; step++) {
    const clientX = Math.fround(710.85 + step * 0.00001);
    const point = at(clientX);
    assert.ok(point.x >= previous, `clientX ${clientX} moved ${previous} -> ${point.x}`);
    previous = point.x;
  }
});

// Real Chromium at deviceScaleFactor 1.25 reports devicePixelRatio 1.25 and
// delivers the pointer on physical column 872 as clientX 697.5999755859375.
// The real attachRop1Display adapter and app.js eventLogicalPoint must deliver
// logical (152,390), and GameFrame_checkTouchPoint 0x3c700 dispatches key
// 0x30 ('0' quick save) for x 152..172 inside the y 380..400 band.
test('S22-V01 real 1280x720 DPR 1.25 click on physical column 872 opens the quick save', async () => {
  await inputBrowser(async (page, errors) => {
    page.setDefaultTimeout(90000);
    await page.waitForFunction(() => globalThis.innerWidth === 1280
      && globalThis.innerHeight === 720 && globalThis.devicePixelRatio === 1.25);
    const direct = await page.evaluate(async () => {
      const { eventLogicalPoint } = await import('/src/app.js');
      const canvas = globalThis.document.getElementById('game');
      const rect = canvas.getBoundingClientRect();
      return {
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        points: [871, 872].map(p => eventLogicalPoint({
          clientX: Math.fround(p / 1.25), clientY: Math.fround(878 / 1.25),
        })),
      };
    });
    // The 1600x900 buffer plane is 864 physical px wide (scale 2.25) and the
    // 530 px left margin puts its CSS origin at 424 inside the 1280 stage.
    assert.deepEqual(direct.rect, { left: 424, top: 0, width: 432, height: 720 });
    assert.deepEqual(direct.points, [{ x: 151, y: 390 }, { x: 152, y: 390 }]);
    await startGame(page);
    const visited = new Set();
    for (let i = 0; i < 400; i++) {
      const state = await page.evaluate(() => {
        const { mapId, status, wait } = globalThis.s22.room();
        return { mapId, status, wait };
      });
      visited.add(state.mapId);
      if (state.mapId === 0 && state.status === 'done' && state.wait === null) break;
      await page.keyboard.press('5');
      await page.waitForTimeout(100);
    }
    assert.ok(visited.has(105) && visited.has(106) && visited.has(0));
    // S24-03: the map-load status is only the drawn room banner (no
    // '탐색 중' exploration instruction any more).
    await page.waitForFunction(() => !globalThis.s22.state().busy
      && ((globalThis.document.getElementById('status')?.textContent ?? '').length > 0)
      && !(globalThis.document.getElementById('status')?.textContent ?? '').includes('자료를'));
    await page.waitForTimeout(150);
    const status = () => page.evaluate(() => globalThis.document.getElementById('status')?.textContent ?? '');
    // Approved ROP1-B381 (S08-02) retarget: the status mirror publishes exactly the spaced popup text.
    // Negative oracle (S08-02 review): a stale completion notice in joined
    // or spaced form before the save gesture must fail.
    assert.equal(/저장 ?완료/.test(await status()), false);
    await page.evaluate(() => globalThis.s22.observeRoomPoints());
    // page.mouse click at CSS 872/1.25 = 697.6, the first physical column of
    // logical 152; Chromium reports clientX 697.5999755859375 here.
    await page.mouse.click(872 / 1.25, 878 / 1.25);
    await page.waitForFunction(() => globalThis.s22RoomPoints.length > 0);
    assert.deepEqual(await page.evaluate(() => globalThis.s22RoomPoints.splice(0)), [{ x: 152, y: 390 }]);
    // Approved ROP1-B381 (S08-02) retarget: the status mirror publishes exactly the spaced popup text.
    await page.waitForFunction(() => /저장 완료/.test(
      globalThis.document.getElementById('status')?.textContent ?? ''));
    assert.deepEqual(errors, []);
  }, { deviceScaleFactor: 1.25, viewport: { width: 1280, height: 720 } });
});

// Real Chromium at 1463x823 / deviceScaleFactor 1.75 reports the rounded
// 2560x1440 buffer for a 2560.25x1440.25 device viewport. The pointer adapter
// must use the same grid for the float32-recovered pixel and its neighbour, so
// increasing clientX cannot step from logical 110 back to 109. Real mouse
// input reproduces both clientX values; the recovered 1244 is the physical
// start of the quick-save zone in GameFrame_checkTouchPoint 0x3c804..0x3c818.
test('S22-V01 real 1463x823 DPR 1.75 rounded buffer never moves backwards', async () => {
  await inputBrowser(async (page, errors) => {
    await page.waitForFunction(() => globalThis.innerWidth === 1463
      && globalThis.innerHeight === 823 && globalThis.devicePixelRatio === 1.75);
    const measured = await page.evaluate(async () => {
      const { eventLogicalPoint } = await import('/src/app.js');
      const plane = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
      const rect = plane.getBoundingClientRect();
      return {
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        buffer: [plane.width, plane.height],
        points: [1243.6, 1244, 1244.01].map(p => ({
          physical: p,
          point: eventLogicalPoint({
            clientX: Math.fround(p / 1.75), clientY: Math.fround(1404 / 1.75),
          }),
        })),
      };
    });
    assert.deepEqual(measured.rect, { left: 0, top: 0, width: 1463, height: 823 });
    assert.deepEqual(measured.buffer, [2560, 1440]);
    assert.deepEqual(measured.points.map(p => p.point), [
      { x: 109, y: 390 }, { x: 110, y: 390 }, { x: 110, y: 390 },
    ]);
    assert.deepEqual(errors, []);
  }, { deviceScaleFactor: 1.75, viewport: { width: 1463, height: 823 } });
});
