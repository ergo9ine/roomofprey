import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { inputBrowser, startGame } from './helpers/rop1-s22-browser.js';

// FixedRenderGeometry.touchX DEX0x3c4f8: mul0x3c516, div0x3c522,
// sub0x3c528, div0x3c52e, float-to-int0x3c530, min/max clamps.
// touchY is the same sequence at0x3c548..0x3c594.
test('S22-V01 double-precision input keeps the exact HUD boundary', () => {
  const geometry = rop1DisplayGeometry(288, 600);
  const rect = { left: 0, top: 0, width: 288, height: 600 };
  const original = rop1DisplayPoint({ clientX: 132, clientY: 530 }, geometry, rect);
  // Approved ROP1-B87: the APK's float32 chain lands on 109 (APK HUD key 3);
  // the port's double input scale keeps the exact x=110 (HUD key 7).
  // S22-01: the shared margin is the truncated integer 59, so (530-59)/1.2
  // lands on y=392 (HUD key 7 spans it either way).
  // Approved ROP1-B145 (S19-01): strict upper bounds give HUD key 3 x89..108 and make x109 a consumed gap.
  assert.deepEqual(original, { x: 110, y: 392 });
  assert.equal(hitTestHudBottom(original.x, original.y).key, '7');
  assert.deepEqual(hitTestHudBottom(109, 391), { consumed: true });
  assert.equal(hitTestHudBottom(108, 391).key, '3');
  assert.equal(rop1DisplayPoint({ clientX: 6, clientY: 530 }, geometry, rect).x, 5);
});

// A plain double scale/margin quotient lands one ulp under these integers.
// GameFrame_checkTouchPoint 0x3c894 maps x110 to ASCII '7' and x109 to '3'.
test('S22-V01 exact rational input keeps HUD boundaries that double truncation misses', () => {
  const wide = rop1DisplayGeometry(1920, 1080);
  const widePoint = rop1DisplayPoint({ clientX: 933, clientY: 1050 }, wide,
    { left: 0, top: 0, width: 1920, height: 1080 });
  assert.equal(widePoint.x, 110);
  assert.equal(hitTestHudBottom(widePoint.x, widePoint.y).key, '7');
  const hidpi = rop1DisplayGeometry(3840, 2160);
  const hidpiPoint = rop1DisplayPoint({ clientX: 933, clientY: 1050 }, hidpi,
    { left: 0, top: 0, width: 1920, height: 1080 }, 2);
  assert.equal(hidpiPoint.x, 110);
  assert.equal(hitTestHudBottom(hidpiPoint.x, hidpiPoint.y).key, '7');
  assert.equal(rop1DisplayPoint({ clientX: 1866, clientY: 2100 }, hidpi,
    { left: 0, top: 0, width: 3840, height: 2160 }).x, 110);
  const phone = rop1DisplayGeometry(391, 845);
  const rect = { left: 0, top: 0, width: 391, height: 845 };
  assert.equal(rop1DisplayPoint({ clientX: 200, clientY: 227 }, phone, rect).y, 80);
  assert.equal(rop1DisplayPoint({ clientX: 200, clientY: 618 }, phone, rect).y, 320);
  // 320x480 has no letterbox: the float32 marginY is -1.5e-5 and B85 clamps
  // the drawn origin to 0, so the exact y=5 boundary must not move.
  const box = rop1DisplayGeometry(320, 480);
  assert.equal(rop1DisplayPoint({ clientX: 200, clientY: 6 }, box,
    { left: 0, top: 0, width: 320, height: 480 }).y, 5);
});

// FixedRenderGeometry.touchX/touchY DEX0x3c516..0x3c580 receives the
// physical View point. Chromium reports devicePixelRatio 1.2999999523162842
// for an exact 1.3 display, while the measured 240x400 CSS plane holds the
// rounded 312x520 View: the plane's exact 312/240 ratio must drive the
// projection, not the float DPR. GameFrame_checkTouchPoint 0x3c7c8..0x3c7dc
// tests [halfW-10,halfW+10]=[110,130] first; 0x3c8d8 dispatches key 55 ('7').
test('S22-V01 fractional DPR keeps the exact HUD character boundary', () => {
  const geometry = rop1DisplayGeometry(312, 520);
  const rect = { left: 0, top: 0, width: 240, height: 400 };
  const dpr = 1.2999999523162842;
  assert.deepEqual(rop1DisplayPoint({ clientX: 110, clientY: 392 }, geometry, rect, dpr), { x: 110, y: 392 });
  assert.equal(hitTestHudBottom(110, 392).key, '7');
  assert.deepEqual(rop1DisplayPoint({ clientX: 109.5, clientY: 392 }, geometry, rect, dpr), { x: 109, y: 392 });
  assert.deepEqual(rop1DisplayPoint({ clientX: 130, clientY: 392 }, geometry, rect, dpr), { x: 130, y: 392 });
  assert.deepEqual(rop1DisplayPoint({ clientX: 130.5, clientY: 392 }, geometry, rect, dpr), { x: 130, y: 392 });
  assert.deepEqual(rop1DisplayPoint({ clientX: 131, clientY: 392 }, geometry, rect, dpr), { x: 131, y: 392 });
  assert.equal(hitTestHudBottom(131, 392).key, '9');
  // 360x640 stage: the 360x600 plane starts at CSS y=20 inside the 468x832 View.
  const phone = rop1DisplayGeometry(468, 832);
  const stage = { left: 0, top: 0, width: 360, height: 640 };
  assert.deepEqual(rop1DisplayPoint({ clientX: 165, clientY: 608 }, phone, stage, dpr), { x: 110, y: 392 });
  assert.deepEqual(rop1DisplayPoint({ clientX: 165.5, clientY: 608 }, phone, stage, dpr), { x: 110, y: 392 });
  assert.deepEqual(rop1DisplayPoint({ clientX: 164.5, clientY: 608 }, phone, stage, dpr), { x: 109, y: 392 });
});

// FixedRenderGeometry constructor DEX0x3c62c derives width/240 from the real
// 511x1170 View that a 393x900 CSS content box at Chromium DPR 1.2999999523162842
// produces. touchX 0x3c508..0x3c530 then maps the physical 234.2083282470703
// to 110; GameFrame_checkTouchPoint 0x3c7c8..0x3c7dc gives the inclusive
// [110,130] interval to 0x3c8d8, key 55 ('7'), before the 89..109 item cycle.
// The width/rect.width factor belongs in the same quotient as the logical map.
test('S22-V01 393x900 fractional DPR carries the content factor through one rational', () => {
  const geometry = rop1DisplayGeometry(511, 1170);
  const rect = { left: 0, top: 0, width: 393, height: 900 };
  const dpr = 1.2999999523162842;
  const at = (clientX, clientY) => rop1DisplayPoint({ clientX, clientY }, geometry, rect, dpr);
  // CSS 180.125 = 393 * 110/240 is the visible character boundary; 765.26328125
  // is 900 * 392.5/400 and the DEX truncates the same y to 392.
  assert.deepEqual(at(180.125, 765.26328125), { x: 110, y: 392 });
  assert.equal(hitTestHudBottom(110, 392).key, '7');
  assert.deepEqual(at(179.30625, 765.26328125), { x: 109, y: 392 });
  // Approved ROP1-B145 (S19-01): strict upper bounds make x=109 a consumed gap after HUD key 3 (x89..108).
  assert.deepEqual(hitTestHudBottom(109, 392), { consumed: true });
  assert.equal(hitTestHudBottom(108, 392).key, '3');
  assert.deepEqual(at(180.141375, 765.26328125), { x: 110, y: 392 });
  // The right edge of the same interval: 130 at CSS 212.875, 131 at 214.5125.
  assert.deepEqual(at(212.87, 765.26328125), { x: 129, y: 392 });
  assert.deepEqual(at(212.875, 765.26328125), { x: 130, y: 392 });
  assert.deepEqual(at(214.5125, 765.26328125), { x: 131, y: 392 });
  assert.equal(hitTestHudBottom(131, 392).key, '9');
});

test('S22-V01 touch projection follows the DEX cases except the improved float boundaries and the S22-01 margin', () => {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-display-native.py'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  // Approved ROP1-B87: these inputs sit on an exact HUD boundary where the
  // APK's per-operation float32 rounding moves the result by one pixel. The
  // port keeps the exact double result instead. S22-01: at 391x845 and
  // 288x600 the shared margin is the truncated integer (96 / 59), so y
  // moves one logical pixel up from the DEX float-margin result
  // (266 vs 265, 392 vs 391); sizes with integer margins still follow DEX.
  const corrected = new Map([
    ['288x600|6,530|288,600', { x: 5, y: 392 }],
    ['288x600|12,530|288,600', { x: 10, y: 392 }],
    ['288x600|24,530|288,600', { x: 20, y: 392 }],
    ['288x600|42,530|288,600', { x: 35, y: 392 }],
    ['288x600|48,530|288,600', { x: 40, y: 392 }],
    ['288x600|54,530|288,600', { x: 45, y: 392 }],
    ['288x600|78,530|288,600', { x: 65, y: 392 }],
    ['288x600|84,530|288,600', { x: 70, y: 392 }],
    ['288x600|132,530|288,600', { x: 110, y: 392 }],
    ['288x600|131.999999,530.00001|288,600', { x: 109, y: 392 }],
    ['288x600|66,265|144,300', { x: 110, y: 392 }],
    ['391x845|6,530|391,845', { x: 3, y: 266 }],
    ['391x845|12,530|391,845', { x: 7, y: 266 }],
    ['391x845|24,530|391,845', { x: 14, y: 266 }],
    ['391x845|42,530|391,845', { x: 25, y: 266 }],
    ['391x845|48,530|391,845', { x: 29, y: 266 }],
    ['391x845|54,530|391,845', { x: 33, y: 266 }],
    ['391x845|78,530|391,845', { x: 47, y: 266 }],
    ['391x845|84,530|391,845', { x: 51, y: 266 }],
    ['391x845|132,530|391,845', { x: 81, y: 266 }],
    ['391x845|131.999999,530.00001|391,845', { x: 81, y: 266 }],
    ['240x400|131.999999,530.00001|240,400', { x: 131, y: 399 }],
  ]);
  for (const row of JSON.parse(child.stdout)) {
    const geometry = rop1DisplayGeometry(row.width, row.height);
    for (const { point, view, expected } of row.touchCases) {
      const want = corrected.get(`${row.width}x${row.height}|${point}|${view}`) ?? { x: expected[0], y: expected[1] };
      for (const dpr of [1, 1.25, 2, 3]) {
        const rect = { left: 10, top: 20, width: view[0] / dpr, height: view[1] / dpr };
        const actual = rop1DisplayPoint({ clientX: 10 + point[0] / dpr, clientY: 20 + point[1] / dpr }, geometry, rect, dpr);
        assert.deepEqual(actual, want, `${row.width}x${row.height} ${point} DPR${dpr}`);
      }
    }
    // GameFrame_checkTouchPoint0x3c894..0x3c960 actually emits ASCII3/7;
    // MainFrame_isPointInLine0x4db1c uses inclusive endpoints.
    if (row.width === 288) assert.deepEqual(row.hudKeys, [[51], [55]]);
  }
});

test('S22-V01 app.js uses the adapter for ordinary real browser points', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    // S22-01: the frame is anchored at the truncated integer draw margin
    // (59 physical px), quantized to the browser layout grid.
    await page.waitForFunction(() => Math.abs(globalThis.document.getElementById('game').getBoundingClientRect().top
      - 59) < 0.02);
    const points = await page.evaluate(async () => {
      const { eventLogicalPoint } = await import('/src/app.js');
      return [eventLogicalPoint({ clientX: 132, clientY: 530 }), eventLogicalPoint({ clientX: 6, clientY: 530 })];
    });
    assert.deepEqual(points, [{ x: 110, y: 392 }, { x: 5, y: 392 }]);
    assert.deepEqual(errors, []);
  });
});

test('S22-V01 wall and shared minigame pointer owners use the same physical adapter', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    await startGame(page);
    for (let id = 0; id < 7; id++) {
      await page.evaluate(id => globalThis.s22.mountMini(id), id);
      await page.waitForFunction(() => {
        const st = globalThis.s22.state();
        return st.miniReady && st.miniPresented && !st.busy;
      });
      await page.evaluate(() => {
        const active = [...globalThis.document.querySelectorAll('canvas')].find(c => c.id !== 'game'
          && c.rop1DisplayPoint && c.isConnected && c.getBoundingClientRect().width > 0);
        if (!active) throw new Error('mounted physical minigame input owner missing');
        const point = active.rop1DisplayPoint;
        globalThis.s22TouchCalls = [];
        active.rop1DisplayPoint = event => {
          const p = point(event);
          globalThis.s22TouchCalls.push(p);
          return p;
        };
      });
      await page.mouse.click(6, 530);
      await page.waitForFunction(() => !globalThis.s22.state().busy);
      assert.deepEqual(await page.evaluate(() => globalThis.s22TouchCalls), [{ x: 5, y: 392 }], `mini ${id}`);
    }
    assert.deepEqual(errors, []);
  });
});

// GameSurface.onTouchEvent DEX0x3c992/0x3c9aa calls touchX/Y even in
// letterbox margins. GameFrame_checkTouchPoint 0x3c894..0x3c960 maps the
// APK float32 result (109,399) to ASCII51; the corrected double input is
// (110,399), which GameFrame_checkTouchPoint maps to ASCII55.
test('S22-V01 real room margin clicks use the corrected double projection before HUD dispatch', async () => {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-display-native.py'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  const native = JSON.parse(child.stdout).find(row => row.width === 288);
  assert.deepEqual(native.marginCases.map(row => row.expected), [[109, 399], [109, 0]]);
  // Approved ROP1-B87: the same margin clicks project to the exact x=110.
  assert.deepEqual(native.marginHudKeys, [[51], [55]]);
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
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
    assert.equal(await page.evaluate(() => globalThis.s22.room().wait), null);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), false);
    await page.evaluate(() => globalThis.s22.observeRoomPoints());
    for (const { point: [x, y], expected } of native.marginCases) {
      await page.waitForFunction(() => !globalThis.s22.state().busy);
      await page.mouse.click(x, y);
      await page.waitForFunction(() => !globalThis.s22.state().busy);
      const { routed, routedFrame } = await page.evaluate(() => ({
        routed: globalThis.s22RoomPoints.splice(0),
        routedFrame: globalThis.s22.state().frame,
      }));
      assert.deepEqual(routed, [{ x: 110, y: expected[1] }]);
      await page.waitForFunction(before => {
        const st = globalThis.s22.state();
        const advanced = st.frame >= before ? st.frame - before : (1002 - before) + st.frame;
        return advanced >= 2 && !st.busy;
      }, routedFrame);
      // Approved ROP1-B87: x=110 is the exact character-tab boundary, so the
      // bottom margin now opens the notebook (the APK's x=109 hit HUD key 3).
      // The top margin lands on y=0, outside every HUD row.
      const opensNotebook = expected[1] === 399;
      assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), opensNotebook);
      if (opensNotebook) {
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !globalThis.s22.notebookOpen() && !globalThis.s22.state().busy);
        const closeFrame = await page.evaluate(() => globalThis.s22.state().frame);
        await page.waitForFunction(before => {
          const st = globalThis.s22.state();
          const advanced = st.frame >= before ? st.frame - before : (1002 - before) + st.frame;
          return advanced >= 2 && !st.busy;
        }, closeFrame);
      }
    }
    assert.deepEqual(errors, []);
  });
});

test('S22-V01 both real margins reach each active mini with the DEX point', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    await startGame(page);
    for (const [y, expectedY] of [[590, 399], [10, 0]]) {
      for (let id = 0; id < 7; id++) {
        await page.evaluate(id => globalThis.s22.mountMini(id), id);
        await page.waitForFunction(() => {
          const st = globalThis.s22.state();
          return st.miniReady && st.miniPresented && !st.busy;
        });
        await page.evaluate(() => globalThis.s22.observeMiniPoints());
        await page.mouse.click(132, y);
        await page.waitForFunction(() => !globalThis.s22.state().busy);
        assert.deepEqual(await page.evaluate(() => globalThis.s22MiniPoints), [{ x: 110, y: expectedY }], `mini ${id}, margin ${y}`);
      }
    }
    assert.deepEqual(errors, []);
  });
});

// FixedRenderGeometry.touchX/touchY DEX 0x3c4f8 and Java_co_kr_eamobile_CletEntry_nativeTouchHandleEvent 0x65380:
// onHandleEvent 0x56964 receives DEX-projected coordinates with float margins for every pointer event,
// including taps delivered before the first minigame frame presents.
test('S22-01 minigame frame canvas gets DEX adapter at mount and maps pre-present taps', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    await startGame(page);
    for (let id = 0; id < 7; id++) {
      await page.waitForFunction(() => !globalThis.s22.state().busy);
      const result = await page.evaluate(async (id) => {
        const { eventLogicalPoint } = await import('/src/app.js');
        const paintPromise = globalThis.s22.mountMini(id);
        if (paintPromise) await paintPromise;
        await Promise.resolve();
        const canvas = globalThis.document.querySelector('#panel-minigame canvas');
        const hasAdapter = typeof canvas?.rop1DisplayPoint === 'function';
        const ev = new globalThis.PointerEvent('pointerdown', { clientX: 132, clientY: 590 });
        const logical = eventLogicalPoint(ev);
        globalThis.s22.observeMiniPoints();
        return { id, hasAdapter, logical, guestPoint: ev.rop1GuestPoint };
      }, id);
      assert.equal(result.hasAdapter, true, `mini ${id} adapter at mount`);
      assert.deepEqual(result.logical, { x: 110, y: 399 }, `mini ${id} logical point`);
      assert.deepEqual(result.guestPoint, { x: 110, y: 399 }, `mini ${id} guest point`);
      await page.mouse.click(132, 590);
      await page.waitForFunction(() => !globalThis.s22.state().busy);
      const points = await page.evaluate(() => globalThis.s22MiniPoints ?? []);
      assert.deepEqual(points, [{ x: 110, y: 399 }], `mini ${id} real click before first present`);
    }
    assert.deepEqual(errors, []);
  });
});

// GameSurface.onTouchEvent (DEX code_item 0x3c878 pc 0x2e..0x32, 0x72..0x7c, 0x92..0xa4)
// and nativeTouchHandleEvent (0x65380) / MiniGame_checkTouchPoint (0x53064):
// while a pack-1 callback holds the busy frame (e.g. room BGM prepare on load),
// an untracked pointermove returns before touchX/touchY, the active minigame's
// physical adapter projects DOWN once per click, and a queued letterbox margin
// click still reaches mg.view.pointerDown when the busy frame drains.
test('FLK-02 busy-frame physical click calls active mini adapter once and delivers margin point', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    let releaseAudio;
    const audioGate = new Promise(resolve => { releaseAudio = resolve; });
    let heldAudio = 0;
    await page.route('http://s22.test/assets/audio/**', async route => {
      heldAudio++;
      await audioGate;
      await route.fallback();
    });
    let inFrameCalls;
    let marginCalls;
    try {
      await startGame(page, { waitIdle: false });
      await page.waitForFunction(() => globalThis.s22.state().screen === 'game' && globalThis.s22.state().busy);
      assert.ok(heldAudio > 0, 'room BGM prepare holds the real pack-1 frame callback busy');
      await page.evaluate(() => globalThis.s22.mountMini(0));
      await page.waitForFunction(() => {
        const st = globalThis.s22.state();
        return st.miniReady && st.miniPresented && st.busy;
      });
      await page.evaluate(() => {
        const active = [...globalThis.document.querySelectorAll('canvas')].find(c => c.id !== 'game'
          && c.rop1DisplayPoint && c.isConnected && c.getBoundingClientRect().width > 0);
        if (!active) throw new Error('mounted physical minigame input owner missing');
        const point = active.rop1DisplayPoint;
        globalThis.s22TouchCalls = [];
        active.rop1DisplayPoint = event => {
          const p = point(event);
          globalThis.s22TouchCalls.push(p);
          return p;
        };
        globalThis.s22.observeMiniPoints();
      });
      await page.mouse.click(6, 530);
      inFrameCalls = await page.evaluate(() => globalThis.s22TouchCalls.splice(0));
      await page.mouse.click(132, 590);
      marginCalls = await page.evaluate(() => globalThis.s22TouchCalls.splice(0));
    } finally {
      releaseAudio();
    }
    await page.waitForFunction(() => !globalThis.s22.state().busy);
    const miniPoints = await page.evaluate(() => globalThis.s22MiniPoints);
    assert.deepEqual(
      { inFrameCalls, marginCalls, miniPoints },
      {
        inFrameCalls: [{ x: 5, y: 392 }],
        marginCalls: [{ x: 110, y: 399 }],
        miniPoints: [{ x: 110, y: 399 }],
      },
      'busy-frame clicks call active mini adapter once on DOWN and deliver margin point on drain',
    );
    assert.deepEqual(errors, []);
  });
});


// Real Chromium at deviceScaleFactor 1.3 reports devicePixelRatio
// 1.2999999523162842. The measured 240x400 CSS presentation holds the rounded
// 312x520 physical View, so GameFrame_checkTouchPoint 0x3c7c8..0x3c7dc must
// receive the exact boundary (110,392) and 0x3c8d8 dispatches key 55 ('7').
// The 360x640 stage puts the same 360x600 plane at CSS y=20: (165,608).
test('S22-V01 fractional DPR real clicks keep the exact character HUD boundary', async () => {
  await inputBrowser(async (page, errors) => {
    const measured = await page.evaluate(async () => {
      const { eventLogicalPoint } = await import('/src/app.js');
      const rect = globalThis.document.getElementById('game').getBoundingClientRect();
      return {
        dpr: globalThis.devicePixelRatio,
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        points: [109.5, 110, 130, 130.5, 131].map(x => ({ at: x,
          point: eventLogicalPoint({ clientX: rect.left + x, clientY: rect.top + 392 }) })),
      };
    });
    assert.ok(Math.abs(measured.dpr - 1.3) < 0.001, `devicePixelRatio ${measured.dpr}`);
    assert.deepEqual(measured.rect, { left: 0, top: 0, width: 240, height: 400 });
    assert.deepEqual(measured.points, [
      { at: 109.5, point: { x: 109, y: 392 } },
      { at: 110, point: { x: 110, y: 392 } },
      { at: 130, point: { x: 130, y: 392 } },
      { at: 130.5, point: { x: 130, y: 392 } },
      { at: 131, point: { x: 131, y: 392 } },
    ]);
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
    await page.waitForFunction(() => !globalThis.s22.state().busy);
    await page.evaluate(() => globalThis.s22.observeRoomPoints());
    await page.mouse.click(110, 392);
    await page.waitForFunction(() => globalThis.s22RoomPoints.length > 0);
    const first = await page.evaluate(() => ({
      routed: globalThis.s22RoomPoints.splice(0), frame: globalThis.s22.state().frame,
    }));
    assert.ok(first.routed.length >= 1);
    assert.ok(first.routed.every(p => p.x === 110 && p.y === 392), JSON.stringify(first.routed));
    await page.waitForFunction(before => {
      const st = globalThis.s22.state();
      const advanced = st.frame >= before ? st.frame - before : (1002 - before) + st.frame;
      return advanced >= 2 && !st.busy;
    }, first.frame);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !globalThis.s22.notebookOpen() && !globalThis.s22.state().busy);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.waitForFunction(() => globalThis.innerWidth === 360 && globalThis.innerHeight === 640);
    await page.waitForFunction(() => {
      const rect = globalThis.document.getElementById('game').getBoundingClientRect();
      // S22-01 review: fused bridge drawY at 468x832 is 25 (DEX float 26), so
      // the 360x600 plane sits at 25/1.3 = 19.2307.
      return Math.abs(rect.left) < 0.02 && Math.abs(rect.top - 19.230769230769232) < 0.02
        && Math.abs(rect.width - 360) < 0.02 && Math.abs(rect.height - 600) < 0.02;
    });
    await page.evaluate(() => globalThis.s22.observeRoomPoints());
    await page.mouse.click(165, 608);
    await page.waitForFunction(() => globalThis.s22RoomPoints.length > 0);
    const second = await page.evaluate(() => ({
      routed: globalThis.s22RoomPoints.splice(0), frame: globalThis.s22.state().frame,
    }));
    assert.ok(second.routed.length >= 1);
    assert.ok(second.routed.every(p => p.x === 110 && p.y === 392), JSON.stringify(second.routed));
    await page.waitForFunction(before => {
      const st = globalThis.s22.state();
      const advanced = st.frame >= before ? st.frame - before : (1002 - before) + st.frame;
      return advanced >= 2 && !st.busy;
    }, second.frame);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), true);
    assert.deepEqual(errors, []);
  }, { deviceScaleFactor: 1.3, viewport: { width: 240, height: 400 } });
});

// Same Chromium fractional-DPR rule at the real 393x900 phone viewport: the
// nearest presenter covers the 393x900 content box with a 511x1170 buffer, so
// FixedRenderGeometry.touchX 0x3c508..0x3c530 gets physical 234.2083282470703
// for CSS 180.125 and GameFrame_checkTouchPoint 0x3c7c8..0x3c7dc dispatches
// key 55 ('7'). The 109 neighbour stays in the item-cycle zone.
test('S22-V01 393x900 fractional DPR real room click keeps the exact character boundary', async () => {
  await inputBrowser(async (page, errors) => {
    const measured = await page.evaluate(async () => {
      const { eventLogicalPoint } = await import('/src/app.js');
      const plane = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
      const rect = plane.getBoundingClientRect();
      // The visible 240x400 plane lives inside the 393x900 content box; the
      // DOWN-time point is projected from the content box the adapter stores.
      const game = globalThis.document.getElementById('game').getBoundingClientRect();
      const y = game.top + game.height * 392.5 / 400;
      return {
        dpr: globalThis.devicePixelRatio,
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        buffer: [plane.width, plane.height],
        css: { boundary: game.left + game.width * 110 / 240, left: game.left + game.width * 109.5 / 240,
          inside: game.left + game.width * 110.01 / 240, y },
        points: [109.5, 110, 110.01].map(x =>
          eventLogicalPoint({ clientX: game.left + game.width * x / 240, clientY: y })),
      };
    });
    assert.ok(Math.abs(measured.dpr - 1.3) < 0.001, `devicePixelRatio ${measured.dpr}`);
    assert.deepEqual(measured.rect, { left: 0, top: 0, width: 393, height: 900 });
    assert.deepEqual(measured.buffer, [511, 1170]);
    assert.deepEqual(measured.points, [{ x: 109, y: 392 }, { x: 110, y: 392 }, { x: 110, y: 392 }]);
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
    await page.waitForFunction(() => !globalThis.s22.state().busy);
    await page.evaluate(() => globalThis.s22.observeRoomPoints());
    const clickAt = async (x, y) => {
      await page.mouse.click(x, y);
      await page.waitForFunction(() => globalThis.s22RoomPoints.length > 0);
      const click = await page.evaluate(() => ({
        routed: globalThis.s22RoomPoints.splice(0), frame: globalThis.s22.state().frame,
      }));
      await page.waitForFunction(before => {
        const st = globalThis.s22.state();
        const advanced = st.frame >= before ? st.frame - before : (1002 - before) + st.frame;
        return advanced >= 2 && !st.busy;
      }, click.frame);
      return click.routed;
    };
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), false);
    // The exact boundary opens the character notebook.
    assert.deepEqual(await clickAt(measured.css.boundary, measured.css.y), [{ x: 110, y: 392 }]);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !globalThis.s22.notebookOpen() && !globalThis.s22.state().busy);
    // The left neighbour is the item cycle and leaves the notebook closed.
    assert.deepEqual(await clickAt(measured.css.left, measured.css.y), [{ x: 109, y: 392 }]);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), false);
    assert.deepEqual(await clickAt(measured.css.inside, measured.css.y), [{ x: 110, y: 392 }]);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), true);
    assert.deepEqual(errors, []);
  }, { deviceScaleFactor: 1.3, viewport: { width: 393, height: 900 } });
});
