import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { followupBrowser } from './helpers/s08-followup-browser.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';

// GameSurface.onTouchEvent DEX0x3c992/0x3c9aa computes guest integers
// before queueTouch0x3c9d0. MainFrame_ElementPointXY0x4df7c installs
// setTouchPoint0x4df0c on DOWN, NullPoint0x4d97c on UP. The first
// positive-X point survives moves and release until Render consumes it.
const probe = `
globalThis.l14 = {
  state: () => ({ title: titleMenu?.state, secondary: secondary?.kind ?? null,
    phase: secondary?.phase, leaf: secondary?.leaf, point: secondary?.renderPoint,
    busy: pack1FrameDelivery.busy, room: session?.snapshot() }),
  hold() {
    if (pack1FrameDelivery.busy) return false;
    const paint = paintTitleMenuOverlay;
    this.held = false;
    paintTitleMenuOverlay = (...args) => {
      paintTitleMenuOverlay = paint;
      this.held = true;
      return new Promise(resolve => { this.release = () => resolve(paint(...args)); });
    };
    return true;
  },
  finish() { this.release(); },
  openIngameOptions() { nativeMenu.open(3); openSecondary('options'); },
  observe() {
    const adapter = canvas.rop1DisplayPoint;
    this.points = [];
    this.deliveries = [];
    const deliver = secondaryTouchAt;
    secondaryTouchAt = (x, y, ...args) => {
      this.deliveries.push({ x, y });
      return deliver(x, y, ...args);
    };
    canvas.rop1DisplayPoint = event => {
      const point = adapter(event);
      this.points.push({ type: event.type, point });
      return point;
    };
  },
};`;

async function openOptions(page) {
  await page.keyboard.press('5');
  await page.waitForFunction(() => globalThis.l14.state().title?.view === 'main');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('5');
  await page.waitForFunction(() => globalThis.l14.state().secondary === 'options');
  await page.waitForLoadState('networkidle');
}

test('INT-15: acceptance coordinates execute the original DEX and ARM inclusive options zones', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/l14-down-display-native.py'], {
    cwd: new URL('..', import.meta.url), env, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr || child.error?.message);
  const rows = JSON.parse(child.stdout);
  assert.deepEqual(rows.map(row => row.point), [[120, 135], [200, 367], [81, 152], [81, 118], [81, 117]]);
  assert.equal(rows[0].geometry.scale, 1.6375000476837158);
  assert.equal(rows[0].geometry.marginY, 109);
  assert.deepEqual(rows[1].options.keys, []); // cancel begins y368 (MainFrame_checkPointCancel0x4dc94).
  assert.deepEqual(rows[2].options.keys, [-4]); // OptionMenu_checkTouchPoint0x5a86c: first row y152.
  assert.deepEqual(rows[3].ingame.keys, [-4]); // in-game first row begins y118.
  assert.deepEqual(rows[4].ingame.keys, []);
  // S22-01: at 1179x2556 (marginY 295.5) the port projects from the
  // truncated integer margin 295, so (400,880)/(400,875) land on y119/118
  // where the DEX float margin gives the native y118/117.
  // S22-01 review: 393x873 fused bridge drawY is 108 (DEX float 109), so
  // (197,331)/(328,711) project to (120,136)/(200,368) from the shared origin.
  const portPoints = new Map([
    ['1179x2556|400,880', { x: 81, y: 119 }],
    ['1179x2556|400,875', { x: 81, y: 118 }],
    ['393x873|197,331', { x: 120, y: 136 }],
    ['393x873|328,711', { x: 200, y: 368 }],
  ]);
  for (const row of rows) {
    const [width, height] = row.buffer, [clientX, clientY] = row.physical;
    const want = portPoints.get(`${width}x${height}|${clientX},${clientY}`)
      ?? { x: row.point[0], y: row.point[1] };
    assert.deepEqual(rop1DisplayPoint({ clientX, clientY }, rop1DisplayGeometry(width, height),
      { left: 0, top: 0, width, height }), want);
  }
});

// MenuFrame_Render0x5208c and Menu_ProcessTouchMenuList0x51c64:
// main row1 begins y136, so (120,135) cannot select it.
// S22-01 review: fused drawY is 108, so CSS y330 stays (120,135) above row1.
test('INT-15 S22-R3-01: actual main-menu DOWN (197,330) at393x873 stays above row1', async () => {
  await followupBrowser(async (page, errors) => {
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.l14.state().title?.view === 'main');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => globalThis.l14.observe());
    await page.mouse.move(197, 330);
    await page.mouse.down();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => globalThis.l14.state().title.mainSelected), 0);
    assert.deepEqual(await page.evaluate(() => globalThis.l14.points.filter(row => row.type === 'pointerdown')),
      [{ type: 'pointerdown', point: { x: 120, y: 135 } }]);
    await page.mouse.move(10, 10);
    await page.mouse.up();
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => globalThis.l14.state().title.mainSelected), 0);
    assert.deepEqual(errors, []);
  }, { extraProbe: probe });
});

test('INT-15 S22-R3-02/03: busy-frame (328,710) keeps captured (200,367) and Options open after resize', async () => {
  // S22-01 review: fused drawY is 108, so CSS y710 stays (200,367).
  await followupBrowser(async (page, errors) => {
    await openOptions(page);
    await page.evaluate(() => globalThis.l14.observe());
    await page.waitForFunction(() => globalThis.l14.hold(), undefined, { polling: 10 });
    await page.waitForFunction(() => globalThis.l14.held && globalThis.l14.state().busy);
    await page.mouse.click(328, 710);
    assert.equal(await page.evaluate(() => globalThis.l14.state().busy), true);
    await page.setViewportSize({ width: 393, height: 852 });
    await page.evaluate(() => globalThis.l14.finish());
    await page.waitForFunction(() => !globalThis.l14.state().busy);
    assert.equal(await page.evaluate(() => globalThis.l14.state().secondary), 'options');
    assert.deepEqual(await page.evaluate(() => globalThis.l14.deliveries), [{ x: 200, y: 367 }]);
    assert.deepEqual(await page.evaluate(() => globalThis.l14.points.filter(row => row.type === 'pointerdown')),
      [{ type: 'pointerdown', point: { x: 200, y: 367 } }], 'replay uses the stamp without another adapter call');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => globalThis.l14.state().secondary), 'options');
    assert.deepEqual(errors, []);
  }, { extraProbe: probe });
});

test('INT-15 S22-R3-04: an Options row selects during a300ms hold; slide-off and release stay inert', async () => {
  await followupBrowser(async (page, errors) => {
    await openOptions(page);
    assert.equal(await page.evaluate(() => globalThis.l14.state().leaf.selectedRow), 0);
    await page.mouse.move(200, 400);
    await page.mouse.down();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => globalThis.l14.state().leaf.selectedRow), 1);
    await page.mouse.move(10, 10);
    await page.mouse.up();
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => globalThis.l14.state().leaf.selectedRow), 1);
    assert.equal(await page.evaluate(() => globalThis.l14.state().secondary), 'options');
    assert.deepEqual(errors, []);
  }, { extraProbe: probe });
});

test('INT-15 review2: stationary physical (400,1043) at1179x2556/DPR3 cycles volume on DOWN', async () => {
  await followupBrowser(async (page, errors) => {
    await openOptions(page);
    await page.evaluate(() => globalThis.l14.observe());
    assert.equal(await page.evaluate(() => globalThis.l14.state().leaf.values[0]), 5);
    await page.mouse.move(400 / 3, 1043 / 3);
    await page.mouse.down();
    await page.waitForFunction(() => globalThis.l14.state().leaf.values[0] === 0);
    assert.deepEqual(await page.evaluate(() => globalThis.l14.points.filter(row => row.type === 'pointerdown')),
      [{ type: 'pointerdown', point: { x: 81, y: 152 } }]);
    await page.mouse.up();
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => globalThis.l14.state().leaf.values[0]), 0, 'compatibility click cannot toggle again');
    assert.deepEqual(errors, []);
  }, { width: 393, height: 852, dpr: 3, extraProbe: probe });
});

test('INT-15 review2: physical DOWNy880/UPy875 atDPR3 retains guest DOWNy119 (S22-01 truncated margin)', async () => {
  await followupBrowser(async (page, errors) => {
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.l14.state().title?.view === 'main');
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.l14.state().title?.view === 'new');
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.l14.state().title?.view === 'confirm');
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.s08Menus.state().screen === 'game');
    await page.waitForLoadState('networkidle');
    for (let i = 0; i < 400; i++) {
      const room = await page.evaluate(() => globalThis.l14.state().room);
      if (room.mapId === 0 && room.status === 'done' && room.wait === null) break;
      await page.keyboard.press('5');
      await page.waitForTimeout(100);
    }
    assert.equal(await page.evaluate(() => globalThis.l14.state().room.mapId), 0);
    assert.equal(await page.evaluate(() => globalThis.l14.state().room.wait), null);
    await page.evaluate(() => globalThis.l14.openIngameOptions());
    await page.waitForFunction(() => globalThis.l14.state().secondary === 'options');
    assert.equal(await page.evaluate(() => globalThis.l14.state().phase), 'ingame');
    await page.evaluate(() => globalThis.l14.observe());
    await page.mouse.move(400 / 3, 880 / 3);
    await page.mouse.down();
    await page.mouse.move(400 / 3, 875 / 3);
    await page.mouse.up();
    await page.waitForTimeout(200);
    // S22-01: truncated margin 295 gives guest y119 (still the first row).
    assert.deepEqual(await page.evaluate(() => globalThis.l14.points.filter(row => row.type === 'pointerdown')),
      [{ type: 'pointerdown', point: { x: 81, y: 119 } }]);
    assert.deepEqual(await page.evaluate(() => globalThis.l14.deliveries), [{ x: 81, y: 119 }]);
    assert.equal(await page.evaluate(() => globalThis.l14.state().leaf.values[0]), 0);
    assert.equal(await page.evaluate(() => globalThis.l14.state().secondary), 'options');
    assert.deepEqual(errors, []);
  }, { width: 393, height: 852, dpr: 3, extraProbe: probe });
});

// FixedRenderGeometry touchX DEX0x3c510..0x3c530 retains marginX0.5;
// MainFrame_checkPointSelectTwo0x4dddc..0x4ddfc gives the shared x120
// edge to Yes in the APK (NewGameSub_KeyPressed0x5a268..0x5a270 requests
// loader6). Approved ROP1-B136 (S08-01) strict upper bounds give shared
// x120 to option 1 (No) in the port while option 0 (Yes) ends at x119.
// S22-01: the port projects from the truncated integer margin 0 (not the
// DEX float 0.5), so physical (302.6,650) gives (302.6)/2.5 = 121.04 ->
// x121 instead of the APK x120; the Yes/No edge moves from 298.0 to 297.5.
test('S19-R3-01: original DEX/ARM maps (302.6,650) at601x1000 to Yes and loader6', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/l14-confirmation-native.py'], {
    cwd: new URL('..', import.meta.url), env, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr || child.error?.message);
  const native = JSON.parse(child.stdout);
  assert.equal(native.geometry.scale, 2.5);
  assert.equal(native.geometry.marginX, 0.5);
  // S22-01: the port draw origin is now the truncated integer offset 0 and
  // touch shares it, so the port point is x121 where the DEX float-margin
  // APK gives x120 (native.point below still pins the APK behaviour).
  assert.deepEqual(native.drawOffset, [0, 0]);
  assert.deepEqual(native.point, [120, 260]);
  assert.deepEqual(native.cases, [
    { point: [120, 260], keys: [-5], loaders: [6], selection: 0 },
    { point: [121, 260], keys: [-3], loaders: [], selection: 1 },
  ]);
  const geometry = rop1DisplayGeometry(601, 1000);
  assert.equal(geometry.scale, native.geometry.scale);
  assert.equal(geometry.marginX, native.geometry.marginX);
  assert.deepEqual(rop1DisplayPoint({ clientX: 302.6, clientY: 650 }, geometry,
    { left: 0, top: 0, width: 601, height: 1000 }), { x: 121, y: 260 });
});

const confirmationProbe = probe + `
globalThis.l14.loads = [];
globalThis.l14.delivered = [];
const observeEnterGame = enterGame;
enterGame = (...args) => {
  const work = observeEnterGame(...args);
  globalThis.l14.loads.push({ route: args[0], wait: session?.wait,
    kind: session?.pendingLoader?.kind, reason: session?.pendingLoader?.reason });
  return work;
};
globalThis.document.addEventListener('pointerdown', event => {
  if (event.rop1GuestPoint) globalThis.l14.delivered.push({
    point: event.rop1GuestPoint, direct: event === globalThis.l14.originalDown });
}, { capture: true });
globalThis.l14.downWhenIdle = (clientX = 299.6, clientY = 650) => {
  if (pack1FrameDelivery.busy || paintOwner.busy()) return false;
  const target = globalThis.document.elementFromPoint(clientX, clientY);
  const event = new globalThis.PointerEvent('pointerdown', { clientX, clientY,
    pointerId: 91, pointerType: 'touch', isPrimary: true, button: 0,
    bubbles: true, cancelable: true });
  globalThis.l14.originalDown = event;
  target.dispatchEvent(event);
  return true;
};
globalThis.l14.canvasRect = () => {
  const rect = canvas.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
};`;

// Approved ROP1-B136 (S08-01): FRESH_TOUCH_RECTS ([65,252,55,25], [120,252,55,25])
// uses strict upper bounds. S22-01: the port projects from the truncated
// integer margin 0, so (299.6,650) -> (299.6)/2.5 = 119.84 -> x119
// confirms Yes and starts loader6, while (302.1,650) -> x120 belongs to
// option 1 (No) and keeps title confirmation open. Both clicks keep their
// frame-relative position from before (0.5px left with the drawn frame).
for (const busy of [false, true]) {
  test(`S19-R3-01: 601x1000 confirmation ${busy ? 'busy captured' : 'ordinary overlay'} DOWN starts loader6`, async () => {
    await followupBrowser(async (page, errors) => {
      for (const view of ['main', 'new', 'confirm']) {
        await page.keyboard.press('Enter');
        await page.waitForFunction(view => globalThis.l14.state().title?.view === view, view);
      }
      await page.waitForLoadState('networkidle');
      assert.deepEqual(await page.evaluate(() => globalThis.l14.state().title.confirm),
        { kind: 'fresh', maxSel: 1, sel: 0, hasFile: false });
      assert.deepEqual(await page.evaluate(() => globalThis.l14.canvasRect()),
        { left: 0, top: 0, width: 600, height: 1000 });
      assert.equal(await page.evaluate(() => globalThis.document.elementFromPoint(299.6, 650)?.getAttribute('data-control')),
        'fresh-1', 'the physical DOWN hits the rendered No overlay control');
      await page.evaluate(() => globalThis.l14.observe());
      if (busy) {
        await page.waitForFunction(() => globalThis.l14.hold(), undefined, { polling: 10 });
        await page.waitForFunction(() => globalThis.l14.held && globalThis.l14.state().busy);
        await page.mouse.move(299.6, 650);
        await page.mouse.down();
        assert.deepEqual(await page.evaluate(() => globalThis.l14.loads), [], 'captured DOWN waits for the held frame');
        assert.deepEqual(await page.evaluate(() => globalThis.l14.delivered), [], 'captured DOWN has not reached the overlay');
        assert.deepEqual(await page.evaluate(() => globalThis.l14.points.filter(row => row.type === 'pointerdown')),
          [{ type: 'pointerdown', point: { x: 119, y: 260 } }], 'projection happens before deferral');
        await page.evaluate(() => globalThis.l14.finish());
      } else {
        await page.waitForFunction(() => globalThis.l14.downWhenIdle(299.6, 650), undefined, { polling: 10 });
      }
      await page.waitForFunction(() => globalThis.l14.loads.length > 0);
      assert.deepEqual(await page.evaluate(() => globalThis.l14.loads),
        [{ route: 0, wait: 'loader', kind: 6, reason: 'new-game' }]);
      assert.deepEqual(await page.evaluate(() => globalThis.l14.points.filter(row => row.type === 'pointerdown')),
        [{ type: 'pointerdown', point: { x: 119, y: 260 } }], 'the overlay consumes the captured integer without reprojecting');
      assert.deepEqual(await page.evaluate(() => globalThis.l14.delivered),
        [{ point: { x: 119, y: 260 }, direct: !busy }]);
      assert.equal(await page.evaluate(() => globalThis.s08Menus.state().screen), 'game', 'DOWN alone starts the game');
      if (busy) await page.mouse.up();
      assert.deepEqual(errors, []);
    }, { width: 601, height: 1000, dpr: 1, extraProbe: confirmationProbe });
  });

  test(`S19-R3-01 / ROP1-B136: 601x1000 confirmation ${busy ? 'busy captured' : 'ordinary overlay'} DOWN at shared x=120 selects No without loader6`, async () => {
    await followupBrowser(async (page, errors) => {
      for (const view of ['main', 'new', 'confirm']) {
        await page.keyboard.press('Enter');
        await page.waitForFunction(view => globalThis.l14.state().title?.view === view, view);
      }
      await page.waitForLoadState('networkidle');
      assert.deepEqual(await page.evaluate(() => globalThis.l14.state().title.confirm),
        { kind: 'fresh', maxSel: 1, sel: 0, hasFile: false });
      assert.deepEqual(await page.evaluate(() => globalThis.l14.canvasRect()),
        { left: 0, top: 0, width: 600, height: 1000 });
      assert.equal(await page.evaluate(() => globalThis.document.elementFromPoint(302.1, 650)?.getAttribute('data-control')),
        'fresh-1', 'the physical DOWN hits the rendered No overlay control');
      await page.evaluate(() => globalThis.l14.observe());
      if (busy) {
        await page.waitForFunction(() => globalThis.l14.hold(), undefined, { polling: 10 });
        await page.waitForFunction(() => globalThis.l14.held && globalThis.l14.state().busy);
        await page.mouse.move(302.1, 650);
        await page.mouse.down();
        assert.deepEqual(await page.evaluate(() => globalThis.l14.loads), [], 'captured DOWN waits for the held frame');
        assert.deepEqual(await page.evaluate(() => globalThis.l14.delivered), [], 'captured DOWN has not reached the overlay');
        assert.deepEqual(await page.evaluate(() => globalThis.l14.points.filter(row => row.type === 'pointerdown')),
          [{ type: 'pointerdown', point: { x: 120, y: 260 } }], 'projection happens before deferral');
        await page.evaluate(() => globalThis.l14.finish());
      } else {
        await page.waitForFunction(() => globalThis.l14.downWhenIdle(302.1, 650), undefined, { polling: 10 });
      }
      await page.waitForFunction(() => (
        (globalThis.l14.state().title?.confirm?.sel === 1 && !globalThis.l14.state().busy)
        || globalThis.l14.loads.length > 0
        || globalThis.s08Menus.state().screen !== 'title'
      ));
      await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(() => globalThis.l14.loads), []);
      assert.deepEqual(await page.evaluate(() => globalThis.l14.state().title.confirm),
        { kind: 'fresh', maxSel: 1, sel: 1, hasFile: false });
      assert.deepEqual(await page.evaluate(() => globalThis.l14.points.filter(row => row.type === 'pointerdown')),
        [{ type: 'pointerdown', point: { x: 120, y: 260 } }], 'the overlay consumes the captured integer without reprojecting');
      assert.deepEqual(await page.evaluate(() => globalThis.l14.delivered),
        [{ point: { x: 120, y: 260 }, direct: !busy }]);
      assert.equal(await page.evaluate(() => globalThis.s08Menus.state().screen), 'title', 'shared x=120 selects No without starting loader6');
      if (busy) await page.mouse.up();
      assert.deepEqual(errors, []);
    }, { width: 601, height: 1000, dpr: 1, extraProbe: confirmationProbe });
  });
}
