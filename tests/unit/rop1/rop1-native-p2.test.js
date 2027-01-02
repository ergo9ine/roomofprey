// Consolidated unit suite (9 source files): tests/unit/rop1/rop1-native-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { nativeSequenceCollisionRect } from '../../../src/packs/rop1/domain/cursor-geometry.js';
import { shortMenuLeafFor } from '../../../src/packs/rop1/domain/native-choice-state.js';
import { isRoomIdle, movePlayerCursor, NativeCursorInput, pickUseSlot, resetUseActor, resolveSceneLayout } from '../../../src/packs/rop1/application/player-actions.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { buildPopupDrawList } from '../../../src/packs/rop1/domain/minigames/popup.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { describeCursor } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { hitTestHudBottom } from '../../../src/platform/classic/native-hud.js';
import { networkMenuPlan } from '../../../src/packs/rop1/presentation/render/native-network-menu.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../../../src/platform/classic/rop1-display.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { getNetworkText } from '../../../src/resources/native-network-text.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { createBusyFrame } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { isOrdinaryPopupAckEvent } from '../../../src/packs/rop1/presentation/ui/native-acquisition.js';
import { createNativeNetworkMenu, describeControls, mountNativeNetworkMenu, selectedControlId } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { createMinimapController } from '../../../src/packs/rop1/adapters/minimap-hud.js';
import { compare565, currentCpuRuntimeEvidence, nativeFrameBytes, runCpuJob, saveNativeFrame, sha as __imp_0_sha } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { lockCpuFrames, lockRepeatCpuCommands, lockRepeatCpuPlans, projectLockHeap, verifyLockNative } from '../../../tools/rop-audit/rop1-lock-repeat-cpu-audit.mjs';
import { browserKey, dispatchMiniPanelKey, miniActionCommands, miniStateFrames, verifyNativeCommands } from '../../../tools/rop-audit/rop1-mini-action-pixel-audit.mjs';
import { createMiniExitDomFactory, createMiniExitHost, extractMiniExitHost, loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { createRop1HostContext } from '../../helpers/rop1-host-test-harness.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { button, menuDocument } from '../../helpers/s07-dom.js';
import { followupBrowser } from '../../helpers/s08-followup-browser.js';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-l14-down-display-integration.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-l14-down-display-integration", async () => {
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
    // The lane latches the delivered point onto the secondary owner and
    // then calls the api-resolved syncChrome seam; record each new
    // latched point there (internal secondaryTouchAt calls are direct).
    const deliver = syncChrome;
    let lastPoint = null;
    syncChrome = (...args) => {
      const point = secondary?.renderPoint;
      if (point && point !== lastPoint) {
        lastPoint = point;
        this.deliveries.push({ x: point.x, y: point.y });
      }
      return deliver(...args);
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
    cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', windowsHide: true, timeout: 30000,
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
    cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', windowsHide: true, timeout: 30000,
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-lock-repeat-cpu.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-lock-repeat-cpu", async () => {
      const sha = __imp_0_sha;
const root = resolve(__TESTS_DIR, '..'), modules = await loadMiniExitModules(root);
const host = extractMiniExitHost();
function mounted(id, run) {
  const env = createMiniExitDomFactory(root)(); let h;
  try {
    h = createMiniExitHost(host, modules, env, id); h.advanceFrame(0); h.click('확인'); h.advanceFrame(50);
    const pointer = (type, direction = 'up') => {
      const target = type === 'pointerdown' ? h.walk(e => e.getAttribute?.('aria-label') === `자릿수 1 ${direction === 'up' ? '올리기' : '내리기'}`)[0] : h.container.children[0];
      // Literal interior points from the ID4/5/6 original hold captures:
      // lock456-hold-master-26dc1dd-20261003-v1/{case}/native.json.
      assert.ok(target); target.dispatchEvent({ type, pointerId: 7, bubbles: true,
        clientX: 107, clientY: direction === 'up' ? 171 : 208 });
    };
    run(h, pointer);
  } finally { try { h?.close(); } finally { env.restore(); } }
}
test('lock cache verification rejects omitted runtime DLL and identically tampered before/after versions', () => {
  const runtime = currentCpuRuntimeEvidence(), apkSha = sha('test apk'), guestSha = sha('test guest');
  const native = { apk_sha256: apkSha, guest_sha256: guestSha, status: 'CALLS_RETURNED', error: null,
    observations: [], calls: [], runtime_before: runtime, runtime_after: runtime };
  verifyLockNative(native, [], { apkSha, guestSha, runtime });
  const missing = structuredClone(runtime), dll = Object.keys(missing.files).find(p => /\.(?:dll|so(?:\.\d+)*|dylib)$/i.test(p)); assert.ok(dll);
  delete missing.files[dll];
  assert.throws(() => verifyLockNative({ ...native, runtime_before: missing, runtime_after: missing }, [], { apkSha, guestSha, runtime }), /manifest missing or changed/);
  const changed = structuredClone(runtime); changed.unicorn = 'tampered-version';
  assert.throws(() => verifyLockNative({ ...native, runtime_before: changed, runtime_after: changed }, [], { apkSha, guestSha, runtime }), /manifest missing or changed/);
  assert.throws(() => verifyLockNative({ ...native, apk_sha256: sha('other apk') }, [], { apkSha, guestSha, runtime }));
});
test('lock CPU plans bind each input channel to original owner calls without direct mini processing or state writes', () => {
  const plans = lockRepeatCpuPlans(); assert.equal(plans.length, 9); assert.equal(new Set(plans.map(p => p.name)).size, 9);
  for (const plan of plans) {
    const commands = lockRepeatCpuCommands(plan);
    assert.ok(commands.every(c => Object.keys(c).every(k => ['call', 'args', 'clock_ms', 'read_heap', 'frame'].includes(k))));
    assert.ok(!commands.some(c => c.call === 'MiniGame_Process' || c.call === 'MiniGame_Render'));
    assert.equal(commands.filter(c => c.frame).length, plan.frames + plan.index + 7);
    assert.equal(commands.filter(c => c.read_heap).length, (plan.frames + plan.index + 7) * 2);
    const touches = commands.filter(c => c.call === 'onHandleEvent');
    assert.deepEqual(touches.map(c => c.args), plan.channel === 'touch' ? [
      [19, 106 + plan.index * 15, plan.direction === 'up' ? 172 : 208, 0],
      [20, 106 + plan.index * 15, plan.direction === 'up' ? 172 : 208, 0],
    ] : []);
  }
  for (const change of [{ id: 3 }, { index: 3 }, { period: 0 }, { frames: 301 }, { channel: 'inject' }]) {
    assert.throws(() => lockRepeatCpuCommands({ ...plans[0], ...change }));
  }
});
test('native lock heap uses signed16 counter and bounded two-phase observations', () => {
  assert.deepEqual(projectLockHeap('02090104ffff0100'), { selectedDigit: 2, digits: [9, 1, 4], counter: -1, direction: 1 });
  assert.throws(() => projectLockHeap('00'));
  const read = { read_heap: { symbol: '_iIDMiniLock', allocation_size: 8, size: 8 }, allocation_size: 8, pointer: 0x30000100, hex: '00010000ffff0000' };
  assert.equal(lockCpuFrames({ observations: [read, read, { frame: 'x' }] }).length, 1);
  assert.throws(() => lockCpuFrames({ observations: [read, { frame: 'x' }] }));
  assert.throws(() => lockCpuFrames({ observations: [{ ...read, pointer: 0 }] }));
});
test('actual arrow holds start strictly after1000ms, count eligible frames only and preserve the99 to minus1 pause', () => {
  for (const id of [4, 5]) mounted(id, (h, pointer) => {
    pointer('pointerdown'); const checkpoints = new Map();
    for (let i = 1; i <= 125; i++) {
      h.advanceFrame(50); if ([20, 21, 24, 25, 120, 121, 122, 125].includes(i)) checkpoints.set(i, h.mounted.session.digits[0]);
    }
    assert.deepEqual([...checkpoints], [[20, 1], [21, 2], [24, 2], [25, 3], [120, 6], [121, 7], [122, 7], [125, 8]]);
    pointer('pointerup'); for (let i = 0; i < 20; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 8);
  });
});
test('input sync redraws cannot advance the lock repeat counter', () => {
  mounted(4, (h, pointer) => {
    pointer('pointerdown'); for (let i = 0; i < 21; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 2);
    for (let i = 0; i < 25; i++) h.mounted.controller.sync(); assert.equal(h.mounted.session.digits[0], 2);
    for (let i = 0; i < 3; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 2);
    h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 3);
  });
});
test('new opposite hold resets its phase and pointer cancellation stops repetition', () => {
  mounted(5, (h, pointer) => {
    pointer('pointerdown'); for (let i = 0; i < 21; i++) h.advanceFrame(50); pointer('pointerup');
    pointer('pointerdown', 'down'); assert.equal(h.mounted.session.digits[0], 2, 'callback preserves the previous digit');
    h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 1, 'next Render consumes the down point');
    for (let i = 1; i < 20; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 1);
    h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 0); pointer('pointercancel');
    for (let i = 0; i < 20; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 0);
  });
});
test('ID6 touch holds and each family physical key holds remain single changes', () => {
  mounted(6, (h, pointer) => { pointer('pointerdown'); for (let i = 0; i < 125; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 8); });
  for (const id of [4, 5, 6]) mounted(id, h => {
    const key = browserKey(id, 50, -1); dispatchMiniPanelKey(h, key, 'keydown');
    for (let i = 0; i < 125; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 1);
    dispatchMiniPanelKey(h, key, 'keyup');
  });
});
test('lock CPU CLI refuses unknown/duplicate/missing switches and existing evidence', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-lock-repeat-cpu-audit.mjs');
  for (const args of [['--output', tool], ['--output'], ['--bad', 'x'], ['--output', 'x', '--output', 'y']]) {
    assert.equal(spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }).status, 2);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini1-input-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini1-input-clock", async () => {
/**
 * Two input-earned ID1 histories through the original ARM MainFrame owner and
 * actual mounted production controller/view. Supplied clock/DOM/CPU Canvas,
 * not Android input, a fresh-game story route, or whole-pack pixel parity.
 */

const root = resolve(__TESTS_DIR, '..'), BASE = 100000;
const sources = ['src/packs/rop1/adapters/minigames.js', 'src/packs/rop1/presentation/minigames/controller.js', 'src/packs/rop1/presentation/minigames/view.js',
  'src/packs/rop1/domain/minigames/session.js', 'src/packs/rop1/domain/minigames/input.js',
  'tools/rop-audit/rop1-mini-action-pixel-audit.mjs', 'tools/rop-audit/rop1-mini-exit-fast-audit.mjs',
  'tools/rop-audit/rop1-cpu-render-harness.mjs', 'tools/rop-audit/rop1_native_cpu.py'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pins = () => Object.fromEntries(sources.map(p => [p, sha(readFileSync(resolve(root, p)))]));
const key = value => ({ key: value, code: value === 'Enter' ? 'Enter' : `Digit${value}`, repeat: false });
const clock = ms => ({ clock_ms: BASE + ms });
const call = (name, ...args) => ({ call: name, ...(args.length ? { args } : {}) });
const processRender = () => [call('MainFrame_Process'), call('MainFrame_Render')];
const snapshot = label => [
  { read: { symbol: '_iCurMiniIdx', size: 1 } },
  { read_heap: { symbol: '_iIDMiniInfo', allocation_size: 24, size: 13 } },
  { read_heap: { symbol: '_iIDMiniDry', allocation_size: 392, size: 165 } },
  { frame: label },
];
// These original ARM inputs/bytes are immutable. Reusing them does not reuse
// old web screenshots: every run below mounts/rasterizes the current product.
const retainedNative = {
  'press-between-frames': ['mini1-input-clock-JgUCVv', 'f9c0d97162b0c0a220b8b12a698a96472cb6554e7d7f93405e8be72594381d6a'],
  'release-between-frames': ['mini1-input-clock-swhK46', '1c518a060e9f0dc49b9325eaec92b06c98806c861b1c354e750f7a22a25f7051'],
  'before-first-raf': ['mini1-input-clock-XFQIOf', '48b016b9c5cbb7243a613a933763a012457fc69e9b14ed8b2a05f4eaf2776f68'],
  'any-key-release': ['mini1-input-clock-uleKVL', '62e41303c9c0520d4872664a6e2d960d44a93edcd3a77b166ad27864559bad4a'],
};

function commandsFor(kind) {
  // Existing cold-start recipe; no heat/stage/timestamp/result state writes.
  const commands = miniActionCommands({ id: 1, ops: [] });
  if (kind === 'before-first-raf') {
    commands.push(clock(25), call('MainFrame_KeyPressed', 53), ...snapshot('intro-pressed-25'),
      clock(50), ...processRender(), ...snapshot('first-render-50'),
      clock(75), call('MainFrame_KeyReleased', 53), ...snapshot('intro-released-75'),
      clock(100), ...processRender(), ...snapshot('after-release-100'));
    return commands;
  }
  commands.push(call('MainFrame_KeyPressed', 53), ...processRender(),
    call('MainFrame_KeyReleased', 53));
  if (kind === 'press-between-frames') {
    commands.push(clock(25), call('MainFrame_KeyPressed', 53));
    for (let ms = 50; ms <= 500; ms += 50) commands.push(clock(ms), ...processRender());
    commands.push(...snapshot('press-25-observe-500'));
  } else {
    assert.ok(['release-between-frames', 'any-key-release'].includes(kind));
    commands.push(call('MainFrame_KeyPressed', 53));
    for (let ms = 50; ms <= 1000; ms += 50) commands.push(clock(ms), ...processRender());
    commands.push(...snapshot('held-1000'), clock(1025),
      call('MainFrame_KeyReleased', kind === 'any-key-release' ? 65 : 53),
      ...snapshot(kind === 'any-key-release' ? 'other-key-released-1025' : 'released-1025'));
    if (kind === 'any-key-release') commands.push(clock(1050), ...processRender(), ...snapshot('other-key-released-observe-1050'));
    else {
      for (let ms = 1050; ms <= 4050; ms += 50) commands.push(clock(ms), ...processRender());
      commands.push(...snapshot('released-1025-observe-4050'));
    }
  }
  return commands;
}

function nativeSamples(native) {
  const frames = miniStateFrames(native, 1).filter(r => r.frame.frame !== 'intro');
  const dryReads = native.observations.filter(o => o.read_heap?.symbol === '_iIDMiniDry').slice(1);
  assert.equal(frames.length, dryReads.length);
  return frames.map((row, i) => {
    const stamp = Number(Buffer.from(dryReads[i].hex, 'hex').readBigInt64LE(104));
    return { ...row, releasedAt0: stamp === 0 ? null : stamp - BASE };
  });
}

async function webSamples(kind, native, directory) {
  const modules = await loadMiniExitModules(root);
  const host = extractMiniExitHost();
  const env = createRasterMiniEnvironment(root), rows = [], original = nativeSamples(native);
  let h, hostCtx;
  try {
    h = createMiniExitHost(host, modules, env, 1, { beforeMount(c) {
      hostCtx = c;
      c.childItems = name => modules.assets.groupChildren(modules.manifest, name)
        .map(image => ({ url: image.src, format: image.format }));
      c.sprites = modules.sprites;
    } });
    await env.raster.settle();
    assert.equal(h.walk(e => /불러오지 못|그림 일부가 없어|그림을 찾을 수 없|크기가 다릅니다/.test(e.textContent ?? '')).length, 0);
    const canvases = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400);
    assert.equal(canvases.length, 1);
    const canvas = canvases[0], ctx = canvas.getContext('2d'), origin = h.now();
    // Approved ROP1-B142 (S20-01): p/RMGC[4]'s 28 genuine 0x0000 black outline
    // pixels are transparent in the APK and drawn opaque black in Pack 1.
    const arrowMeta = modules.assets.groupChildren(modules.manifest, 'p/RMGC')[4];
    const arrowRawBytes = readFileSync(resolve(root, 'public', arrowMeta.src.slice(1)));
    const arrowApkImg = await env.raster.api.loadImage(arrowRawBytes);
    const arrowB142Img = await env.raster.api.loadImage(
      Buffer.from(modules.assets.restorePackedOpaqueBlack(arrowRawBytes).bytes),
    );
    const arrowApkCv = env.raster.createCanvas(arrowMeta.width, arrowMeta.height);
    arrowApkCv.getContext('2d').drawImage(arrowApkImg, 0, 0);
    const arrowApkRgba = arrowApkCv.getContext('2d').getImageData(0, 0, arrowMeta.width, arrowMeta.height).data;
    const arrowB142Cv = env.raster.createCanvas(arrowMeta.width, arrowMeta.height);
    arrowB142Cv.getContext('2d').drawImage(arrowB142Img, 0, 0);
    const arrowB142Rgba = arrowB142Cv.getContext('2d').getImageData(0, 0, arrowMeta.width, arrowMeta.height).data;
    const arrowBlackOutlineOffsets = [];
    for (let py = 0; py < arrowMeta.height; py += 1) {
      for (let px = 0; px < arrowMeta.width; px += 1) {
        const idx = (py * arrowMeta.width + px) * 4;
        if (arrowApkRgba[idx + 3] === 0 && arrowB142Rgba[idx + 3] === 255) {
          assert.deepEqual([...arrowB142Rgba.subarray(idx, idx + 4)], [0, 0, 0, 255]);
          arrowBlackOutlineOffsets.push([px, py]);
        }
      }
    }
    assert.equal(arrowBlackOutlineOffsets.length, 28, 'p/RMGC[4] has 28 genuine 0x0000 black outline pixels');
    const capture = label => {
      const n = original[rows.length]; assert.equal(n.frame.frame, label);
      const snap = h.mounted.session.snapshot();
      const web = Object.fromEntries(Object.keys(n.state).map(name => [name, snap[name]]));
      // Explicit release-history oracles. The native snapshots carry the APK's
      // preloaded 3000ms byte on every cell even before a hold ends, so the
      // port's releasedAt/decayDelay pair is never inferred from the snapshot
      // under test. Each label states why the port may differ:
      // - Approved ROP1-B42 (S13-R5-03): the unpatched APK stamped cooldown on
      //   every OK release, including popup dismissal where no hold existed.
      //   The port records a release only for a cell that was actually held.
      //   press-between-frames/held-1000/before-first-raf have no held release
      //   (the release at 0 or 75 dismissed the instruction popup).
      // - Approved ROP1-B97 (S13-02): releasing an unlatched key while key 5 is
      //   held is ignored, so the active hold continues and heats through
      //   1050ms (heat[0] = 1050 instead of stopping at 1000), with no release
      //   timestamp or cooldown written.
      // - released-1025 is a real held OK release: it must write both the
      //   callback clock (1025) and the non-hot 3000ms grace. The following
      //   4050 sample is that grace having expired and re-stamped by Process.
      const expectedState = { ...n.state };
      const releaseHistory = {
        'press-between-frames': {
          'press-25-observe-500': { decayDelay0: 0, releasedAt0: null },
        },
        'release-between-frames': {
          'held-1000': { decayDelay0: 0, releasedAt0: null },
          'released-1025': { decayDelay0: 3000, releasedAt0: 1025, holdRelease: true },
          'released-1025-observe-4050': { decayDelay0: 0, releasedAt0: 4050 },
        },
        'before-first-raf': {
          'intro-pressed-25': { decayDelay0: 0, releasedAt0: null },
          'first-render-50': { decayDelay0: 0, releasedAt0: null },
          'intro-released-75': { decayDelay0: 0, releasedAt0: null },
          'after-release-100': { decayDelay0: 0, releasedAt0: null },
        },
        'any-key-release': {
          'held-1000': { decayDelay0: 0, releasedAt0: null },
          'other-key-released-1025': { decayDelay0: 0, releasedAt0: null },
          'other-key-released-observe-1050': { decayDelay0: 0, releasedAt0: null, heat0: 1050 },
        },
      };
      const expectedRelease = releaseHistory[kind]?.[label];
      if (!expectedRelease) throw new Error(`${kind}:${label}: input history has an explicit release oracle`);
      expectedState.decayDelay = [expectedRelease.decayDelay0, ...n.state.decayDelay.slice(1)];
      if ('heat0' in expectedRelease) expectedState.heat = [expectedRelease.heat0, ...n.state.heat.slice(1)];
      const expectedReleasedAt0 = expectedRelease.releasedAt0;
      const rawNativeBytes = nativeFrameBytes(n.frame);
      const webRgba = ctx.getImageData(0, 0, 240, 400).data;
      const rawComparison = compare565(rawNativeBytes, webRgba);
      let expectedFrameBytes = rawNativeBytes;
      if (snap.popup !== -1) {
        // Approved ROP1-B142 (S20-01): while the popup is open, EventMgr_drawDnArrow
        // (0x36114, 0x36158-0x36160) draws p/RMGC[4] at y - (frame % 6 === 1 ? 1 : 0)
        // with its 28 genuine 0x0000 black outline pixels opaque instead of transparent.
        const popupPlan = buildPopupDrawList(snap);
        assert.ok(popupPlan);
        assert.equal(rawComparison.different_pixels, 28, `${label}: raw APK differs on exactly p/RMGC[4]'s 28 black outline pixels`);
        const arrowY = popupPlan.arrow.y - ((hostCtx?.gameFrame ?? 0) % 6 === 1 ? 1 : 0);
        expectedFrameBytes = Buffer.from(rawNativeBytes);
        for (const [px, py] of arrowBlackOutlineOffsets) {
          const offset = ((arrowY + py) * 240 + (popupPlan.arrow.x + px)) * 2;
          expectedFrameBytes.writeUInt16LE(0x0000, offset);
        }
      }
      const row = { label, input_elapsed_ms: h.now() - origin, controller_elapsed_ms: h.mounted.controller.nowMs,
        native_state: n.state, expected_state: expectedState, web_state: web, native_released_at_0: n.releasedAt0,
        expected_released_at_0: expectedReleasedAt0,
        web_released_at_0: snap.releasedAt[0], hold_release: expectedRelease.holdRelease === true,
        differing_state_fields: Object.keys(n.state).filter(name => !isDeepStrictEqual(expectedState[name], web[name])),
        raw_apk_different_pixels: rawComparison.different_pixels,
        ...compare565(expectedFrameBytes, webRgba),
      };
      if (row.hold_release) {
        // Negative control: the same oracle must reject an observed snapshot
        // that omits either write of a real held-key release.
        const missingWrites = { ...row.expected_state, decayDelay: [0, ...row.expected_state.decayDelay.slice(1)] };
        assert.equal(isDeepStrictEqual(missingWrites, row.expected_state), false, `${label}: omitted release delay is rejected`);
        assert.notEqual(row.expected_released_at_0, null, `${label}: omitted release timestamp is rejected`);
      }
      saveNativeFrame(env.raster.api, n.frame, resolve(directory, `${label}-native.png`));
      writeFileSync(resolve(directory, `${label}-web.png`), canvas.toBuffer('image/png'), { flag: 'wx' });
      rows.push(row);
    };
    if (kind === 'before-first-raf') {
      // The production mount's initial paint is not a scheduled mini RAF.
      assert.equal(h.mounted.controller.nowMs, 0);
      assert.equal(h.pending(), 1);
      h.advance(25, { mini: false });
      dispatchMiniPanelKey(h, key('Enter'), 'keydown');
      capture('intro-pressed-25');
      h.advanceFrame(25); capture('first-render-50');
      h.advance(25, { mini: false });
      dispatchMiniPanelKey(h, key('Enter'), 'keyup');
      capture('intro-released-75');
      h.advanceFrame(25); capture('after-release-100');
      assert.equal(rows.length, original.length);
      assert.equal(h.resolves.length, 0);
      return rows;
    }
    h.advanceFrame(0);
    dispatchMiniPanelKey(h, key('Enter'), 'keydown');
    h.advanceFrame(0);
    dispatchMiniPanelKey(h, key('Enter'), 'keyup');
    assert.equal(h.mounted.session.popup, -1);
    assert.equal(h.mounted.session.holding, null);
    assert.equal(h.mounted.controller.nowMs, 0);
    if (kind === 'press-between-frames') {
      h.advance(25, { mini: false });
      dispatchMiniPanelKey(h, key('5'), 'keydown');
      h.advanceFrame(25);
      for (let ms = 100; ms <= 500; ms += 50) h.advanceFrame(50);
      capture('press-25-observe-500');
    } else {
      dispatchMiniPanelKey(h, key('5'), 'keydown');
      for (let ms = 50; ms <= 1000; ms += 50) h.advanceFrame(50);
      capture('held-1000');
      h.advance(25, { mini: false });
      dispatchMiniPanelKey(h, kind === 'any-key-release' ? { key: 'A', code: 'KeyA', repeat: false } : key('5'), 'keyup');
      capture(kind === 'any-key-release' ? 'other-key-released-1025' : 'released-1025');
      h.advanceFrame(25);
      if (kind === 'any-key-release') capture('other-key-released-observe-1050');
      else {
        for (let ms = 1100; ms <= 4050; ms += 50) h.advanceFrame(50);
        capture('released-1025-observe-4050');
      }
    }
    assert.equal(rows.length, original.length);
    assert.equal(h.resolves.length, 0, 'Neither history acknowledges a result');
    return rows;
  } finally { try { h?.close(); } finally { env.restore(); } }
}

for (const kind of ['press-between-frames', 'release-between-frames', 'before-first-raf', 'any-key-release']) {
  test(`ID1 original ARM and mounted view agree: ${kind}`, async () => {
    const before = pins(), directory = mkdtempSync(resolve(root, 'scratch/mini1-input-clock-'));
    console.log(JSON.stringify({ id1_input_clock_start: { kind, directory, source: before } }));
    const commands = commandsFor(kind), [savedDirectory, savedHash] = retainedNative[kind];
    const retained = resolve(root, 'scratch', savedDirectory, 'native.json');
    let native;
    if (existsSync(retained) && process.env.ROP1_MINI1_FRESH_NATIVE !== '1') {
      const bytes = readFileSync(retained); assert.equal(sha(bytes), savedHash, 'retained native source pin');
      native = JSON.parse(bytes);
      console.log(JSON.stringify({ id1_native_reuse: { kind, original: retained, sha256: savedHash, cpu_executed: false } }));
    } else native = await runCpuJob(root, commands, resolve(directory, 'native.json'));
    verifyNativeCommands(native, commands);
    const rows = await webSamples(kind, native, directory), after = pins();
    console.log(JSON.stringify({ id1_input_clock_result: { kind, directory, rows, source_unchanged: isDeepStrictEqual(before, after) } }));
    assert.deepEqual(after, before, 'Product and execution harness source must remain fixed');
    if (kind === 'press-between-frames') {
      assert.equal(rows[0].native_state.heat[0], 475);
      assert.equal(rows[0].native_state.stages[0], -1);
    } else if (kind === 'release-between-frames') {
      assert.equal(rows[0].native_state.heat[0], 1000);
      assert.equal(rows[1].native_released_at_0, 1025);
      assert.equal(rows[2].native_state.heat[0], 1000);
      assert.equal(rows[2].native_state.stages[0], 1);
      // A real held OK release at 1025ms writes both the callback clock and
      // the non-hot 3000ms grace; neither value comes from the observed row.
      const released = rows.find(row => row.label === 'released-1025');
      assert.equal(released.expected_released_at_0, 1025, 'held release callback clock');
      assert.equal(released.expected_state.decayDelay[0], 3000, 'held release non-hot grace');
      assert.equal(released.web_released_at_0, 1025, 'port records the held release callback clock');
      assert.equal(released.web_state.decayDelay[0], 3000, 'port records the held release non-hot grace');
    }
    for (const row of rows) {
      assert.deepEqual(row.web_state, row.expected_state ?? row.native_state, row.label + ': input-earned state');
      assert.equal(row.web_released_at_0, 'expected_released_at_0' in row ? row.expected_released_at_0 : row.native_released_at_0, row.label + ': callback timestamp');
      assert.equal(row.different_pixels, 0, row.label + ': supplied-clock CPU Canvas RGB565 surface');
    }
  });
}

// Compatibility/pause/receipt tests use the real controller with an explicit
// semantic fixture setup. They are not additional original CPU/pixel credit.
function clockFixture({ nativeDryerInput = true, nativeKeyRender = false, id = 1, intro = false,
  onNativePuzzlePoint = () => {}, onNativeWallPoint = () => null, onNativeLockPoint = () => null,
  onNativeSlatePoint = () => {}, } = {}) {
  const session = new MiniGameSession({ id }); if (!intro) session.onConfirm();
  let time = BASE, next = 0; const pending = new Map(), draws = [], exits = [], timerPauses = [];
  const controller = createMiniGameController(session, { nativeDryerInput, nativeKeyRender, now: () => time,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(token) { pending.delete(token); } },
    onPaint(snap, phase) { draws.push({ snap, phase }); }, onExit(result, receipt) { exits.push({ result, receipt }); },
    onTimerPause(paused) { timerPauses.push(paused); },
    onNativeWallPoint, onNativeLockPoint, onNativeSlatePoint,
    onNativePuzzlePoint(point) { onNativePuzzlePoint(point, session); },
  });
  return { session, controller, draws, exits, timerPauses, at(ms) { time = BASE + ms; },
    frame(ms) { time = BASE + ms; const callbacks = [...pending.values()]; pending.clear();
      assert.equal(callbacks.length, 1); callbacks[0](time); },
  };
}

test('ID1 opt-in samples before first RAF without input paint or double charging', () => {
  const f = clockFixture();
  try {
    f.at(25); f.controller.routeKeyEvent(key('5'));
    assert.equal(f.draws.length, 0); assert.equal(f.session.heat[0], 0);
    f.frame(500); assert.equal(f.controller.nowMs, 500); assert.equal(f.session.heat[0], 475);
  } finally { f.controller.destroy(); }
});

for (const gap of [250, 251, 5000]) test(`ID1 opt-in charges ${gap}ms foreground gap; callback release still does not draw`, () => {
  const f = clockFixture();
  try {
    f.controller.routeKeyEvent(key('5')); f.frame(gap);
    assert.equal(f.controller.nowMs, gap);
    assert.equal(f.session.heat[0], gap > 400 ? Math.min(4000, gap) : 0);
    const drawn = f.draws.length; f.at(gap + 25); f.controller.routeKeyUp(key('5'));
    assert.equal(f.session.releasedAt[0], gap + 25); assert.equal(f.draws.length, drawn);
  } finally { f.controller.destroy(); }
});

test('ID1 pause abandons hold without grace and resume anchors before first resumed RAF', () => {
  const f = clockFixture();
  try {
    f.controller.routeKeyEvent(key('5')); f.frame(500); f.at(550); f.controller.pause();
    assert.equal(f.session.holding, null); assert.equal(f.session.releasedAt[0], null);
    assert.equal(f.controller.nowMs, 550);
    f.at(10550); assert.equal(f.controller.routeKeyUp(key('5')), false);
    assert.equal(f.session.releasedAt[0], null); f.controller.resume();
    f.at(10575); f.controller.routeKeyEvent(key('5')); f.frame(11050);
    assert.equal(f.controller.nowMs, 1050); assert.equal(f.session.heat[0], 975);
  } finally { f.controller.destroy(); }
});

test('ID1 native result ACK exits before another Process/paint with retained-frame receipt identity', () => {
  const f = clockFixture();
  try {
    let ms = 0;
    for (const index of [0, 1, 2, 5]) {
      f.controller.press(index); ms += 1500; f.frame(ms); f.controller.release();
    }
    f.frame(ms); assert.equal(f.session.popup, 2);
    const drawn = f.draws.length, tick = f.session.tick.bind(f.session); let ticks = 0;
    f.session.tick = (...args) => { ticks++; return tick(...args); };
    f.controller.routeKeyEvent(key('Enter')); assert.equal(f.exits.length, 0); f.frame(ms);
    assert.equal(ticks, 0); assert.equal(f.draws.length, drawn); assert.equal(f.exits.length, 1);
    assert.equal(f.exits[0].receipt.kind, 'native-key-render-exit');
    assert.equal(f.exits[0].receipt.session, f.session); assert.equal(f.exits[0].receipt.controller, f.controller);
    assert.equal(f.controller.routeKeyUp(key('5')), false, 'a retired result owner cannot admit release');
  } finally { f.controller.destroy(); }
});

test('unflagged ID1 semantic adapter retains its immediate paint and 250ms clamp', () => {
  const f = clockFixture({ nativeDryerInput: false });
  try {
    f.frame(0); f.at(25); f.controller.routeKeyEvent(key('5'));
    assert.ok(f.draws.length > 1); assert.equal(f.session.holding.startMs, 0);
    f.frame(500); assert.equal(f.controller.nowMs, 0); assert.equal(f.session.heat[0], 0);
  } finally { f.controller.destroy(); }
});

test('nativeDryerInput cannot opt another minigame into the ID1 adapter', () => {
  const f = clockFixture({ id: 0 });
  try { assert.equal(f.controller.nativeDryerInput, false); }
  finally { f.controller.destroy(); }
});


test('ID1 app Hide/Show terminates held OK at the single hide sample and samples clock/anchor once (Approved ROP1-B113)', () => {
  const f = clockFixture();
  try {
    f.controller.routeKeyEvent(key('5')); f.frame(330); f.at(385);
    assert.notEqual(f.controller._pendingNativeKey, null); assert.notEqual(f.session.holding, null);
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller.nowMs, 385); assert.equal(f.controller._lastT, BASE + 385);
    assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 385); assert.equal(f.session.decayDelay[0], 3000);
    f.at(410); f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller.nowMs, 385); assert.equal(f.controller._lastT, BASE + 385);
    assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 385);
    // Approved ROP1-B84: the app Hide now pauses the armed gas clock.
    assert.deepEqual(f.timerPauses, [false, true]);
    f.controller.setActive(true, { appNotification: true });
    f.at(420); f.controller.setActive(true, { appNotification: true });
    // Approved ROP1-B379 (S18-01): app Show re-anchors the frame clock, so the 25ms hidden span (385->410) never enters nowMs; only the 30ms visible span counts.
    f.frame(440); assert.equal(f.controller.nowMs, 415); assert.equal(f.session.heat[0], 0);
    f.controller.routeKeyUp(key('5')); assert.equal(f.session.releasedAt[0], 385);
  } finally { f.controller.destroy(); }
});

test('ID1 app hidden span pauses grace; it expires after visible time and decays on the next frame (Approved ROP1-B379)', () => {
  const f = clockFixture();
  try {
    f.controller.press(1); f.frame(550); f.controller.release();
    assert.equal(f.session.heat[1], 550); assert.equal(f.session.decayDelay[1], 3000);
    f.controller.setActive(false, { appNotification: true });
    f.at(3850); f.controller.setActive(true, { appNotification: true });
    // Approved ROP1-B379 (S18-01): the 3300ms hidden span consumes no grace;
    // only the 55ms visible span counts, so the 3000ms grace is still intact.
    f.frame(3905); assert.equal(f.controller.nowMs, 605);
    assert.equal(f.session.heat[1], 550); assert.equal(f.session.decayDelay[1], 3000);
    assert.equal(f.session.releasedAt[1], 550); assert.deepEqual(f.timerPauses, [false, true, false]);
    // 3000ms of VISIBLE time burns the grace (the expiry pass subtracts nothing).
    f.frame(6905); assert.equal(f.session.decayDelay[1], 0); assert.equal(f.session.releasedAt[1], 3605);
    assert.equal(f.session.heat[1], 550);
    f.frame(6960); assert.equal(f.session.heat[1], 495);
  } finally { f.controller.destroy(); }
});

test('ID1 hidden Digit5 UP is dropped while Hide terminates the keyboard hold (Approved ROP1-B113)', () => {
  // Approved ROP1-B113 (S05-01, round 10): Hide terminates a live ID1 keyboard
  // hold at the hide clock sample before Android's v6 lambda$queueKey (mid 188
  // @0x3cea8 pc 0x00-0x10) drops hidden key UP, so hidden elapsed time cannot
  // heat after Show. The hidden UP itself still changes nothing while paused.
  const f = clockFixture();
  try {
    f.at(55); f.controller.routeKeyEvent(key('5')); f.frame(440);
    assert.equal(f.session.heat[0], 0); assert.equal(f.session.stages[0], -1);
    assert.notEqual(f.session.holding, null);
    f.controller.setActive(false, { appNotification: true }); f.at(3740);
    assert.equal(f.controller._pendingNativeKey, null);
    assert.equal(f.session.holding, null, 'Hide terminates the live keyboard hold');
    assert.equal(f.session.releasedAt[0], 440); assert.equal(f.session.decayDelay[0], 3000);
    const localClock = f.controller.nowMs, anchor = f.controller._lastT, paints = f.draws.length;
    const timerPauses = [...f.timerPauses], tick = f.session.tick.bind(f.session); let ticks = 0;
    f.session.tick = (...args) => { ticks++; return tick(...args); };
    assert.equal(f.controller.routeKeyUp(key('5')), false);
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 440, 'dropped hidden UP does not re-stamp release');
    assert.equal(f.session.decayDelay[0], 3000);
    assert.equal(f.session.heat[0], 0); assert.equal(f.session.stages[0], -1);
    assert.equal(f.controller.active, false); assert.equal(f.controller._nativeAppInactive, true);
    assert.equal(f.controller._frameId, null); assert.equal(ticks, 0);
    assert.equal(f.controller.nowMs, localClock); assert.equal(f.controller._lastT, anchor);
    assert.equal(f.draws.length, paints); assert.deepEqual(f.timerPauses, timerPauses);
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller.nowMs, localClock); assert.equal(f.controller._lastT, anchor);
    f.controller.setActive(true, { appNotification: true }); f.frame(3795);
    // Approved ROP1-B379 (S18-01): the 3300ms hidden span is paused, so nowMs advances only by the 55ms visible span (440->495).
    assert.equal(f.controller.nowMs, 495, 'hidden elapsed is paused by the real Process');
    assert.equal(f.session.holding, null, 'terminated hold stays released after Show');
    assert.equal(f.session.heat[0], 0);
    assert.equal(f.session.releasedAt[0], 440); assert.equal(ticks, 1);
    assert.equal(f.controller.routeKeyUp(key('5')), true, 'the post-show UP delivers without re-stamping');
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 440); assert.equal(f.session.decayDelay[0], 3000);
  } finally { f.controller.destroy(); }
});

test('ID1 hidden OK UP is dropped; Hide releases the hot hold with 10s grace so hidden span does not heat (Approved ROP1-B113)', () => {
  // Approved ROP1-B113 (S05-01, round 10): Hide releases the hot keyboard hold
  // at the hide clock with 10s hot grace before v6 key gate (mid 188) drops a
  // hidden UP, preventing 1500 -> 4000 heat accrual across the hidden span.
  const f = clockFixture();
  try {
    f.controller.routeKeyEvent(key('5')); f.frame(1500);
    assert.equal(f.session.heat[0], 1500); assert.equal(f.session.stages[0], 2);
    assert.notEqual(f.session.holding, null);
    f.controller.setActive(false, { appNotification: true }); f.at(4800);
    const paints = f.draws.length, anchor = f.controller._lastT;
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 1500); assert.equal(f.session.decayDelay[0], 10000);
    assert.equal(f.controller.routeKeyUp(key('5')), false);
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 1500); assert.equal(f.session.decayDelay[0], 10000);
    assert.equal(f.session.heat[0], 1500);
    assert.equal(f.controller.nowMs, 1500); assert.equal(f.controller._lastT, anchor);
    assert.equal(f.draws.length, paints);
    f.controller.setActive(true, { appNotification: true }); f.frame(4855);
    // Approved ROP1-B379 (S18-01): the 3300ms hidden span is paused, so nowMs advances only by the 55ms visible span (1500->1555).
    assert.equal(f.controller.nowMs, 1555);
    assert.equal(f.session.heat[0], 1500, 'released on Hide: hidden span does not heat to 4000 and stays within 10s grace');
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 1500); assert.equal(f.session.decayDelay[0], 10000);
    assert.equal(f.controller.routeKeyUp(key('5')), true, 'the post-show UP delivers without overwriting the Hide stamp');
    assert.equal(f.session.holding, null);
    assert.equal(f.session.releasedAt[0], 1500); assert.equal(f.session.decayDelay[0], 10000);
    // 10000ms of VISIBLE time burns the hot grace (the expiry pass subtracts nothing).
    f.frame(14800);
    assert.equal(f.session.decayDelay[0], 0); assert.equal(f.session.releasedAt[0], 11500);
    f.frame(14855);
    assert.equal(f.session.heat[0], 1445);
  } finally { f.controller.destroy(); }
});

test('Approved ROP1-B379 (S18-01): app Hide/Show pauses Dryer steam grace and cooling clocks', () => {
  // The APK burns both clocks across the hidden span (MiniGame_HideNotify
  // 0x53b50 / ShowNotify 0x53b08 never touch the Dry struct and the clock
  // is wall time); Approved ROP1-B379 pauses them in the port: the hidden
  // span consumes no grace and removes no heat, resuming from hide values.
  const f = clockFixture();
  try {
    f.controller.press(0); f.frame(4000);
    assert.equal(f.session.heat[0], 4000);
    f.controller.release();
    assert.equal(f.session.decayDelay[0], 10000);
    // Hide 8s, show: the full 10s grace is still left (only visible time counts).
    f.controller.setActive(false, { appNotification: true });
    f.at(12000); f.controller.setActive(true, { appNotification: true });
    f.frame(12055);
    assert.equal(f.session.heat[0], 4000, 'hidden 8s does not cool');
    assert.equal(f.session.decayDelay[0], 10000, 'hidden 8s does not burn the 10s grace');
    assert.equal(f.session.stages[0], 2);
    // The old 10000ms wall deadline (release 4000 + 10000 = 14000) is survived:
    // hidden time never counts toward the stage-2 grace.
    f.frame(14000);
    assert.equal(f.session.decayDelay[0], 10000, 'grace survives at the old 10000ms wall deadline');
    assert.equal(f.session.heat[0], 4000);
    // Exactly 10000ms of VISIBLE time expires the grace: alive at 9999ms
    // visible (wall 21999), gone at 10000ms visible (wall 22000), and the
    // expiry pass subtracts no heat.
    f.frame(21999);
    assert.equal(f.session.decayDelay[0], 10000, 'grace alive at 9999ms visible');
    f.frame(22000);
    assert.equal(f.session.decayDelay[0], 0, 'grace expires at exactly 10000ms visible');
    assert.equal(f.session.heat[0], 4000, 'expiry pass subtracts nothing');
    f.frame(22055);
    assert.equal(f.session.heat[0], 3945, 'cooling resumes at 55ms/frame');
    // A cooling cell keeps its heat across a 10s hide.
    f.controller.setActive(false, { appNotification: true });
    f.at(32055); f.controller.setActive(true, { appNotification: true });
    f.frame(32055);
    assert.equal(f.session.heat[0], 3945, 'Show frame itself cools nothing');
    f.frame(32110);
    assert.equal(f.session.heat[0], 3890, 'hidden 10s does not cool; only the 55ms visible cools');
  } finally { f.controller.destroy(); }
});

test('Approved ROP1-B379 (S18-01) rollback: backward app Show sample keeps the Hide high-water anchor', () => {
  // Production path: controller.setActive(true, { appNotification: true })
  // with the injected clock going backwards (Show 3500 after Hide 3600).
  // The Hide branch stores the high-water anchor (Math.max) and _frame
  // never lets _lastT move backwards; Show must keep that floor instead of
  // replacing it with the backward sample. Before the fix the first
  // resumed Process at 3600 charged the 100ms (3600-3500) and cooled 500
  // to 400.
  const f = clockFixture();
  try {
    f.controller.press(0); f.frame(550); f.controller.release();
    f.frame(3550); f.frame(3600);
    assert.equal(f.session.heat[0], 500, 'cooling cell holds 500 before Hide');
    assert.equal(f.controller.now(), 3600, 'active clock 3600 before Hide');
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._lastT, BASE + 3600, 'Hide stores the 3600 high-water anchor');
    f.at(3500); f.controller.setActive(true, { appNotification: true });
    assert.equal(f.controller._lastT, BASE + 3600, 'backward Show keeps the Hide anchor as the floor');
    f.frame(3600);
    assert.equal(f.controller.now(), 3600, 'return to the floor charges no time');
    assert.equal(f.session.heat[0], 500, 'return to the floor cools nothing');
    // Forward motion after the floor resumes cooling normally.
    f.frame(3655);
    assert.equal(f.controller.now(), 3655);
    assert.equal(f.session.heat[0], 445, 'forward 55ms after the floor cools 500 to 445');
  } finally { f.controller.destroy(); }
});

test('Approved ROP1-B379 (S18-01) ordinary rollback: ordinary pause/resume keeps the base anchor (no app floor)', () => {
  // Production path: controller.pause()/resume() (and app Show after an
  // ordinary pause). MiniGame_HideNotify 0x53b50 / MiniGame_ShowNotify
  // 0x53b08 never touch the Dry struct; the high-water floor is an app
  // Hide/Show pause mechanism only. Ordinary resume re-anchors to
  // nativeNow() (BASE+3500), so Process at 3600 charges 100ms and cools
  // 500 to 400, instead of keeping the 3600 floor.
  const f = clockFixture();
  try {
    f.controller.press(0); f.frame(550); f.controller.release();
    f.frame(3550); f.frame(3600);
    assert.equal(f.session.heat[0], 500, 'cooling cell holds 500 before ordinary pause');
    assert.equal(f.controller.now(), 3600, 'active clock 3600 before ordinary pause');
    f.controller.pause();
    assert.equal(f.controller._nativeAppInactive, false, 'ordinary pause is not an app Hide');
    f.at(3500); f.controller.resume();
    assert.equal(f.controller._lastT, BASE + 3500, 'ordinary resume re-anchors to the backward sample (no floor)');
    f.frame(3600);
    assert.equal(f.controller.now(), 3700, 'ordinary resume charges 100ms (3600-3500)');
    assert.equal(f.session.heat[0], 400, 'ordinary resume cools 500 to 400');
    f.frame(3655);
    assert.equal(f.controller.now(), 3755);
    assert.equal(f.session.heat[0], 345, 'forward 55ms cools 400 to 345');
  } finally { f.controller.destroy(); }
  const g = clockFixture();
  try {
    g.controller.press(0); g.frame(550); g.controller.release();
    g.frame(3550); g.frame(3600);
    assert.equal(g.session.heat[0], 500, 'cooling cell holds 500 before ordinary pause');
    g.controller.pause();
    g.at(3500); g.controller.setActive(true, { appNotification: true });
    assert.equal(g.controller._lastT, BASE + 3500, 'app Show after an ordinary pause keeps the base anchor (no floor)');
    g.frame(3600);
    assert.equal(g.controller.now(), 3700, 'app Show after ordinary pause charges 100ms');
    assert.equal(g.session.heat[0], 400, 'app Show after ordinary pause cools 500 to 400');
  } finally { g.controller.destroy(); }
});

test('ID1 hidden release admission excludes ordinary pause, semantic adapters, other IDs and destroyed owners', () => {
  const paused = clockFixture(), semantic = clockFixture({ nativeDryerInput: false });
  const puzzle = clockFixture({ id: 2, nativeKeyRender: true }), destroyed = clockFixture();
  try {
    paused.controller.routeKeyEvent(key('5')); paused.frame(440);
    paused.controller.setActive(false, { appNotification: true }); paused.controller.pause(); paused.at(3740);
    const pausedSnapshot = paused.session.snapshot(), pausedClock = paused.controller.nowMs;
    assert.equal(paused.controller.routeKeyUp(key('5')), false);
    assert.deepEqual(paused.session.snapshot(), pausedSnapshot); assert.equal(paused.controller.nowMs, pausedClock);
    semantic.controller.routeKeyEvent(key('5')); semantic.controller.setActive(false, { appNotification: true });
    semantic.at(3300); const semanticSnapshot = semantic.session.snapshot();
    assert.equal(semantic.controller.routeKeyUp(key('5')), false);
    assert.deepEqual(semantic.session.snapshot(), semanticSnapshot);
    puzzle.controller.queueNativePuzzlePoint({ x: 147, y: 187 });
    puzzle.controller.setActive(false, { appNotification: true }); puzzle.at(3300);
    const point = puzzle.controller._pendingNativePuzzlePoint;
    assert.equal(puzzle.controller.routeKeyUp(key('5')), false);
    assert.equal(puzzle.controller._pendingNativePuzzlePoint, point);
    destroyed.controller.routeKeyEvent(key('5')); destroyed.controller.setActive(false, { appNotification: true });
    destroyed.controller.destroy(); destroyed.at(3300); const destroyedSnapshot = destroyed.session.snapshot();
    assert.equal(destroyed.controller.routeKeyUp(key('5')), false);
    assert.deepEqual(destroyed.session.snapshot(), destroyedSnapshot);
  } finally { paused.controller.destroy(); semantic.controller.destroy(); puzzle.controller.destroy(); destroyed.controller.destroy(); }
});

test('ID1 app gas exemption cannot survive an ordinary inactive pause', () => {
  const f = clockFixture();
  try {
    f.controller.press(0); f.frame(440);
    f.controller.setActive(false, { appNotification: true }); f.controller.pause();
    assert.equal(f.controller._nativeAppInactive, false); assert.equal(f.session.holding, null);
    assert.deepEqual(f.timerPauses, [false, true]);
    f.at(5440); f.controller.resume(); f.frame(5495);
    assert.equal(f.controller.nowMs, 495); assert.deepEqual(f.timerPauses, [false, true, false]);
  } finally { f.controller.destroy(); }
});

test('ID1 app inactive popup and destroyed owners still pause the gas timer', () => {
  const intro = clockFixture({ intro: true });
  try {
    intro.controller.setActive(false, { appNotification: true });
    intro.at(3300); intro.controller.setActive(true, { appNotification: true }); intro.frame(3355);
    assert.deepEqual(intro.timerPauses, [true]); assert.equal(intro.session.popup, 0);
  } finally { intro.controller.destroy(); }
  const f = clockFixture();
  f.controller.setActive(false, { appNotification: true }); f.controller.destroy();
  assert.deepEqual(f.timerPauses, [false, true]);
});


for (const id of [0, 2]) test(`ID${id} app gas exemption keeps neutral input and local frame-clock policies`, () => {
  const f = clockFixture({ id, nativeKeyRender: true });
  try {
    assert.equal(f.controller.nativeAppTimer, true); assert.equal(f.controller.nativeDryerInput, false);
    f.frame(55); const localClock = f.controller.nowMs;
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._nativeAppInactive, true);
    // Approved ROP1-B84: the app Hide now pauses the armed gas clock.
    assert.deepEqual(f.timerPauses, [false, true]);
    f.at(3355); f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller.nowMs, localClock);
    f.controller.setActive(true, { appNotification: true });
    assert.equal(f.controller._lastT, null, 'gas-only opt-in preserves the old non-ID1 resume anchor');
    f.frame(3410); assert.equal(f.controller.nowMs, localClock);
    f.frame(3465); assert.equal(f.controller.nowMs, localClock + 55);
    assert.equal(f.controller._pendingNativeKey, null); assert.deepEqual(f.timerPauses, [false, true, false]);
    f.controller.setActive(false, { appNotification: true }); f.controller.pause();
    assert.equal(f.controller._nativeAppInactive, false); assert.deepEqual(f.timerPauses, [false, true, false, true]);
    f.controller.resume(); f.controller.exit();
    // Original ID0/2 active Exit is a no-op; do not invent a terminal result.
    assert.equal(f.controller.finished, false); assert.equal(f.timerPauses.at(-1), false);
  } finally { f.controller.destroy(); }
});

for (const id of [0, 2]) test(`ID${id} app gas exemption does not resume an instruction popup or destroyed owner`, () => {
  const f = clockFixture({ id, nativeKeyRender: true, intro: true });
  try {
    f.controller.setActive(false, { appNotification: true }); f.at(3300);
    f.controller.setActive(true, { appNotification: true }); f.frame(3355);
    assert.deepEqual(f.timerPauses, [true]); assert.equal(f.session.popup, 0);
  } finally { f.controller.destroy(); }
  const active = clockFixture({ id, nativeKeyRender: true });
  active.controller.setActive(false, { appNotification: true }); active.controller.destroy();
  assert.deepEqual(active.timerPauses, [false, true]);
});

// MiniGame_HideNotify 0x53b50..0x53b8c stops sound/lock direction but never pauses gas, for every ID.
test('app gas opt-in excludes semantic adapters and includes native ID3 through6', () => {
  for (const id of [0, 1, 2, 3, 4, 5, 6]) {
    const f = clockFixture({ id, nativeDryerInput: false, nativeKeyRender: id >= 3 });
    try { assert.equal(f.controller.nativeAppTimer, id >= 3); }
    finally { f.controller.destroy(); }
  }
});

for (const { id, press } of [{ id: 0, press: '5' }, { id: 2, press: '6' }]) {
  for (const releaseKey of ['5', '6']) test(`native ID${id} hidden ${releaseKey} UP is dropped; the retained key acts at first resumed Render`, () => {
    // v6 key gate (mid 188): the hidden UP clears nothing, so the
    // app-retained key survives Hide and acts exactly once at the first
    // resumed Render - no fresh press. (v4 delivered hidden keys; v6 gates.)
    const f = clockFixture({ id, nativeKeyRender: true });
    try {
      f.frame(55); f.controller.routeKeyEvent(key(press));
      const pending = f.controller._pendingNativeKey, before = f.session.snapshot();
      const after = id === 0 ? [1, 0, 0, 0, 0, 0] : [6, 0, 5, 1, 4, 99, 3, 7, 2];
      assert.notEqual(pending, null);
      f.controller.setActive(false, { appNotification: true }); f.at(3355);
      f.controller.setActive(false, { appNotification: true });
      assert.equal(f.controller._pendingNativeKey, pending);
      const clockBefore = f.controller.nowMs, anchor = f.controller._lastT;
      const draws = f.draws.length, timerCalls = f.timerPauses.length, frame = f.controller._frameId;
      assert.equal(f.controller.routeKeyUp(key(releaseKey)), false);
      assert.equal(f.controller._pendingNativeKey, pending, 'the hidden UP retains the key');
      assert.equal(f.controller.active, false);
      assert.equal(f.controller.nowMs, clockBefore); assert.equal(f.controller._lastT, anchor);
      assert.equal(f.controller._frameId, frame); assert.equal(f.draws.length, draws);
      assert.equal(f.timerPauses.length, timerCalls); assert.deepEqual(f.session.snapshot(), before);
      f.controller.setActive(true, { appNotification: true }); f.frame(3410);
      assert.equal(f.controller._pendingNativeKey, null);
      assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().counters, after);
      f.frame(3465);
      assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().counters, after, 'the retained key acts only once');
    } finally { f.controller.destroy(); }
  });

  test(`native ID${id} app-retained key acts once on first resumed Render and UP prevents any repeat`, () => {
    const f = clockFixture({ id, nativeKeyRender: true });
    try {
      f.frame(55); f.controller.routeKeyEvent(key(press));
      const pending = f.controller._pendingNativeKey, draws = f.draws.length;
      const before = f.session.snapshot().board ?? f.session.snapshot().counters;
      const after = id === 0 ? [1, 0, 0, 0, 0, 0] : [6, 0, 5, 1, 4, 99, 3, 7, 2];
      assert.notEqual(pending, null);
      f.controller.setActive(false, { appNotification: true }); f.at(3355);
      f.controller.setActive(false, { appNotification: true });
      assert.equal(f.controller._pendingNativeKey, pending);
      f.controller.setActive(true, { appNotification: true }); f.controller.setActive(true, { appNotification: true });
      assert.equal(f.controller._pendingNativeKey, pending); assert.equal(f.draws.length, draws);
      assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().counters, before);
      f.frame(3410); assert.equal(f.controller._pendingNativeKey, null);
      assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().counters, after);
      f.controller.routeKeyUp(key(press)); f.frame(3465);
      assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().counters, after);
      assert.deepEqual(f.timerPauses, [false, true, false]);
    } finally { f.controller.destroy(); }
  });
}

test('native ID0 app Hide retains its wall point for exactly one scheduled Render after Show', () => {
  const consumed = [];
  const f = clockFixture({ id: 0, nativeKeyRender: true,
    onNativeWallPoint(point) { consumed.push(point); return 0; },
  });
  try {
    f.frame(55); assert.equal(f.controller.queueNativeWallPoint({ x: 90, y: 151 }), true);
    const point = f.controller._pendingNativeWallPoint, before = f.session.snapshot().counters;
    f.controller.setActive(false, { appNotification: true }); f.at(3355);
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativeWallPoint, point);
    assert.equal(f.controller._nativeAppInputInactive, true);
    assert.equal(consumed.length, 0); assert.deepEqual(f.session.snapshot().counters, before);
    f.controller.setActive(true, { appNotification: true }); f.controller.setActive(true, { appNotification: true });
    assert.equal(consumed.length, 0); assert.equal(f.controller._nativeAppInputInactive, false);
    f.frame(3410); assert.deepEqual(consumed, [{ x: 90, y: 151 }]);
    assert.deepEqual(f.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    assert.equal(f.controller._pendingNativeWallPoint, null);
    f.controller.routeKeyUp(key('5')); f.frame(3465);
    assert.equal(consumed.length, 1); assert.deepEqual(f.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    assert.deepEqual(f.timerPauses, [false, true, false]);
  } finally { f.controller.destroy(); }
});

test('native ID2 app Hide retains the point until the first scheduled Render after Show', () => {
  const consumed = [];
  const f = clockFixture({ id: 2, nativeKeyRender: true,
    onNativePuzzlePoint(point, session) { consumed.push(point); session.dispatch({ type: 'move', cell: 5 }); },
  });
  try {
    f.frame(55); const before = f.session.snapshot().board;
    assert.deepEqual(before, [6, 0, 5, 1, 4, 2, 3, 7, 99]);
    assert.equal(f.controller.queueNativePuzzlePoint({ x: 147, y: 187 }), true);
    const point = f.controller._pendingNativePuzzlePoint;
    f.controller.setActive(false, { appNotification: true });
    f.at(3355); f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativePuzzlePoint, point);
    assert.equal(f.controller._nativeAppInputInactive, true);
    assert.equal(consumed.length, 0); assert.deepEqual(f.session.snapshot().board, before);
    f.controller.setActive(true, { appNotification: true });
    f.controller.setActive(true, { appNotification: true });
    assert.equal(consumed.length, 0); assert.equal(f.controller._nativeAppInputInactive, false);
    f.frame(3410);
    assert.deepEqual(consumed, [{ x: 147, y: 187 }]);
    assert.deepEqual(f.session.snapshot().board, [6, 0, 5, 1, 4, 99, 3, 7, 2]);
    assert.equal(f.controller._pendingNativePuzzlePoint, null);
    f.frame(3465); assert.equal(consumed.length, 1);
    assert.deepEqual(f.timerPauses, [false, true, false]);
  } finally { f.controller.destroy(); }
});

test('native ID3 app Hide clears a held direction and its press stamp (Approved ROP1-B103)', () => {
  const f = clockFixture({ id: 3, nativeKeyRender: true });
  try {
    const initialX = f.session.snapshot().positions[0].x;
    f.at(25); f.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
    f.frame(55); assert.equal(f.session.snapshot().positions[0].x, initialX - 1);
    const localClock = f.controller.nowMs;
    f.controller.setActive(false, { appNotification: true });
    f.at(3355); f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.controller._nativeSlatePressedAt, null);
    assert.equal(f.controller._nativeSlateKeyHeld, false);
    assert.equal(f.controller._nativeAppInputInactive, false);
    f.controller.setActive(true, { appNotification: true }); f.frame(3410);
    assert.equal(f.session.snapshot().positions[0].x, initialX - 1, 'held direction cleared on Hide does not move on resume');
    assert.equal(f.controller.nowMs, localClock, 'ID3 active-clock clamp and resume anchor stay unchanged');
    assert.equal(f.controller.routeKeyUp({ key: 'ArrowLeft', code: 'ArrowLeft' }), false);
    assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.controller._nativeSlatePressedAt, null);
    f.frame(3465); assert.equal(f.session.snapshot().positions[0].x, initialX - 1);
  } finally { f.controller.destroy(); }
});

for (const releaseKey of ['ArrowLeft', 'ArrowRight']) test(`native ID3 hidden ${releaseKey} UP is dropped while Hide clears the held direction (Approved ROP1-B103)`, () => {
  // Approved ROP1-B103 (S14-03, round 9): Hide clears a held ID3 direction so
  // a hidden UP dropped by the v6 key gate cannot leave stale movement on resume.
  const f = clockFixture({ id: 3, nativeKeyRender: true });
  try {
    f.at(25); f.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
    f.frame(55); const heldX = f.session.snapshot().positions[0].x;
    f.controller.setActive(false, { appNotification: true }); f.at(3355);
    const localClock = f.controller.nowMs, anchor = f.controller._lastT, paints = f.draws.length;
    const timerPauses = [...f.timerPauses];
    assert.equal(f.controller.routeKeyUp({ key: releaseKey, code: releaseKey }), false);
    assert.equal(f.controller._pendingNativeKey, null, 'Hide cleared the held direction');
    assert.equal(f.controller._nativeSlatePressedAt, null);
    assert.equal(f.controller._nativeSlateKeyHeld, false);
    assert.equal(f.controller.active, false); assert.equal(f.controller._frameId, null);
    assert.equal(f.controller.nowMs, localClock); assert.equal(f.controller._lastT, anchor);
    assert.equal(f.draws.length, paints); assert.deepEqual(f.timerPauses, timerPauses);
    assert.equal(f.session.snapshot().positions[0].x, heldX);
    f.controller.setActive(true, { appNotification: true }); f.frame(3410); f.frame(3465);
    assert.equal(f.session.snapshot().positions[0].x, heldX, 'cleared direction does not move on resumed frames');
  } finally { f.controller.destroy(); }
});

test('native ID3 active point survives app Hide independently of the key latch', () => {
  const points = [];
  const f = clockFixture({ id: 3, nativeKeyRender: true, onNativeSlatePoint: p => points.push(p) });
  try {
    f.frame(55);
    f.controller.queueNativeSlatePoint({ x: 120, y: 200 });
    const point = f.controller._pendingNativeSlatePoint;
    f.controller.setActive(false, { appNotification: true }); f.at(3355);
    assert.equal(f.controller._pendingNativeSlatePoint, point);
    assert.equal(f.controller._pendingNativeKey, null);
    f.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(f.controller._pendingNativeSlatePoint, point);
    assert.deepEqual(points, []);
    f.controller.setActive(true, { appNotification: true }); f.frame(3410); f.frame(3465);
    assert.deepEqual(points, [point], 'first resumed Render consumes XY exactly once');
    assert.equal(f.controller._pendingNativeSlatePoint, null);
  } finally { f.controller.destroy(); }
});

for (const id of [0, 2, 3]) test(`native ID${id} ordinary inactive pause revokes app-retained input`, () => {
  const f = clockFixture({ id, nativeKeyRender: true });
  try {
    const before = f.session.snapshot();
    if (id === 0) { f.controller.queueNativeWallPoint({ x: 90, y: 151 }); f.controller.routeKeyEvent(key('5')); }
    else if (id === 2) { f.controller.queueNativePuzzlePoint({ x: 147, y: 187 }); f.controller.routeKeyEvent(key('6')); }
    else {
      f.controller.queueNativeSlatePoint({ x: 120, y: 200 });
      f.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
    }
    f.controller.setActive(false, { appNotification: true }); f.controller.pause();
    assert.equal(f.controller._nativeAppInputInactive, false);
    assert.equal(f.controller._nativeAppInactive, false);
    assert.equal(f.controller._pendingNativeWallPoint, null);
    assert.equal(f.controller._pendingNativeSlatePoint, null);
    assert.equal(f.controller._pendingNativePuzzlePoint, null);
    assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.controller._nativeSlatePressedAt, null);
    f.at(3300); f.controller.resume(); f.frame(3355);
    assert.deepEqual(f.session.snapshot().board ?? f.session.snapshot().positions ?? f.session.snapshot().counters,
      before.board ?? before.positions ?? before.counters);
  } finally { f.controller.destroy(); }
});

for (const id of [0, 2, 3]) test(`native ID${id} app-retained input cannot survive owner destruction`, () => {
  const f = clockFixture({ id, nativeKeyRender: true });
  if (id === 0) { f.controller.queueNativeWallPoint({ x: 90, y: 151 }); f.controller.routeKeyEvent(key('5')); }
  else if (id === 2) { f.controller.queueNativePuzzlePoint({ x: 147, y: 187 }); f.controller.routeKeyEvent(key('6')); }
  else f.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
  f.controller.setActive(false, { appNotification: true }); f.controller.destroy();
  assert.equal(f.controller._nativeAppInputInactive, false);
  assert.equal(f.controller._pendingNativeWallPoint, null);
  assert.equal(f.controller._pendingNativePuzzlePoint, null);
  assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.controller._nativeSlatePressedAt, null);
  f.controller.setActive(true, { appNotification: true }); assert.equal(f.controller.active, false);
  assert.equal(f.timerPauses.at(-1), true);
});


for (const id of [4, 5, 6]) test(`ID${id} app-hide retains a pending lock key across a dropped UP until one resumed Render`, () => {
  // v6 key gate (mid 188): the hidden UP clears nothing, so the retained
  // lock key survives Hide and acts at the first resumed Render - no
  // fresh press. A later post-show UP still clears without acting twice.
  const f = clockFixture({ id, nativeKeyRender: true });
  try {
    f.frame(55); f.controller.routeKeyEvent(key('ArrowUp'));
    const pending = f.controller._pendingNativeKey;
    f.controller.setActive(false, { appNotification: true }); f.at(3355);
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativeKey, pending);
    const snap = f.session.snapshot(), clock = f.controller.nowMs, anchor = f.controller._lastT;
    const draws = f.draws.length, timerCalls = f.timerPauses.length;
    assert.equal(f.controller.routeKeyUp(key('ArrowDown')), false, 'the hidden UP clears nothing');
    assert.equal(f.controller._pendingNativeKey, pending);
    assert.equal(f.controller.active, false); assert.equal(f.controller._frameId, null);
    assert.equal(f.controller.nowMs, clock); assert.equal(f.controller._lastT, anchor);
    assert.equal(f.draws.length, draws); assert.equal(f.timerPauses.length, timerCalls);
    assert.deepEqual(f.session.snapshot(), snap);
    f.controller.setActive(true, { appNotification: true }); f.frame(3410);
    assert.equal(f.controller._pendingNativeKey, null);
    assert.deepEqual(f.session.snapshot().digits, [1, 0, 0], 'the retained key acts at the first resumed Render');
    f.frame(3465);
    assert.deepEqual(f.session.snapshot().digits, [1, 0, 0], 'the retained key acts only once');

    f.controller.routeKeyEvent(key('ArrowUp'));
    f.controller.setActive(false, { appNotification: true }); f.at(6765);
    assert.equal(f.controller._pendingNativeKey.key, 'ArrowUp');
    f.controller.setActive(true, { appNotification: true });
    const token = f.controller._frameId;
    f.controller.setActive(true, { appNotification: true });
    assert.equal(f.controller._frameId, token, 'duplicate Show schedules no additional Render');
    f.frame(6820);
    assert.equal(f.controller._pendingNativeKey, null);
    assert.deepEqual(f.draws.at(-1).snap.digits, [2, 0, 0]);
    f.controller.routeKeyUp(key('ArrowUp')); f.frame(6875);
    assert.deepEqual(f.session.snapshot().digits, [2, 0, 0], 'one-shot input produces no second action');
  } finally { f.controller.destroy(); }
});

for (const id of [4, 5, 6]) test(`ID${id} app-hide retains lock XY and timing, resets direction, and preserves paint-before-repeat`, () => {
  const f = clockFixture({ id, nativeKeyRender: true, onNativeLockPoint: () => ({ kind: 'up' }) });
  try {
    f.frame(55); assert.equal(f.controller.queueNativeLockPoint({ x: 137, y: 171 }), true);
    const firstPoint = f.controller._pendingNativeLockPoint, firstPress = f.controller._nativeLockPressedAt;
    f.controller.setActive(false, { appNotification: true }); f.at(3355);
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativeLockPoint, firstPoint);
    assert.equal(f.controller._nativeLockPressedAt, firstPress);
    assert.equal(f.controller._nativeLockReleased, false); assert.equal(f.controller._nativeLockCounter, -1);
    assert.equal(f.controller._nativeLockDirection, null);
    const draws = f.draws.length, clock = f.controller.nowMs;
    assert.equal(f.controller.releaseNativeLockPoint(), true);
    assert.equal(f.controller._pendingNativeLockPoint, firstPoint, 'hidden pointer UP retains XY');
    assert.equal(f.controller._nativeLockReleased, true);
    assert.equal(f.controller._nativeLockPressedAt, firstPress);
    assert.equal(f.draws.length, draws); assert.equal(f.controller.nowMs, clock);
    f.controller.setActive(true, { appNotification: true }); f.frame(3410);
    assert.equal(f.controller._pendingNativeLockPoint, null);
    assert.deepEqual(f.draws.at(-1).snap.digits, [1, 0, 0]);
    f.controller.repeatNativeLockAfterPaint(); f.frame(3465); f.controller.repeatNativeLockAfterPaint();
    assert.deepEqual(f.session.snapshot().digits, [1, 0, 0], 'released point is consumed once without repeat');

    assert.equal(f.controller.queueNativeLockPoint({ x: 137, y: 171 }), true);
    const heldPoint = f.controller._pendingNativeLockPoint, heldPress = f.controller._nativeLockPressedAt;
    assert.equal(f.controller._nativeLockDirection, 'up', 'the previous consumed point supplied direction');
    f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._nativeLockDirection, null, 'Hide resets direction independently of XY/time/counter');
    f.at(6765); f.controller.setActive(false, { appNotification: true });
    assert.equal(f.controller._pendingNativeLockPoint, heldPoint);
    assert.equal(f.controller._nativeLockPressedAt, heldPress);
    assert.equal(f.controller._nativeLockReleased, false); assert.equal(f.controller._nativeLockCounter, -1);
    f.controller.setActive(true, { appNotification: true }); f.frame(6820);
    assert.deepEqual(f.draws.at(-1).snap.digits, [2, 0, 0], 'first touch action is painted before repeat');
    f.controller.repeatNativeLockAfterPaint();
    assert.equal(f.controller._nativeLockCounter, 0);
    assert.deepEqual(f.session.snapshot().digits, [3, 0, 0], 'absolute hold repeat occurs after paint');
    assert.deepEqual(f.draws.at(-1).snap.digits, [2, 0, 0], 'repeat does not repaint the retained buffer');
    f.controller.releaseNativeLockPoint(); f.frame(6875); f.controller.repeatNativeLockAfterPaint();
    assert.deepEqual(f.draws.at(-1).snap.digits, [3, 0, 0]);
    assert.deepEqual(f.session.snapshot().digits, [3, 0, 0]);
  } finally { f.controller.destroy(); }
});

test('ordinary pause supersedes app-hidden lock inputs, and destroy or finish retires the pending owner', () => {
  for (const id of [4, 5, 6]) for (const boundary of ['pause', 'destroy', 'finish']) {
    const f = clockFixture({ id, nativeKeyRender: true });
    try {
      f.frame(55); f.controller.routeKeyEvent(key('ArrowUp'));
      assert.equal(f.controller.queueNativeLockPoint({ x: 137, y: 171 }), true);
      if (boundary === 'finish') f.controller.timeout();
      else {
        f.controller.setActive(false, { appNotification: true }); f.at(3355);
        if (boundary === 'pause') f.controller.pause(); else f.controller.destroy();
      }
      assert.equal(f.controller._nativeAppInputInactive, false);
      assert.equal(f.controller._pendingNativeKey, null); assert.equal(f.controller._pendingNativeLockPoint, null);
      assert.equal(f.controller._nativeLockPressedAt, null); assert.equal(f.controller._nativeLockReleased, true);
      assert.equal(f.controller._nativeLockDirection, null); assert.equal(f.controller._nativeLockCounter, -1);
      assert.equal(f.controller.routeKeyUp(key('ArrowUp')), false);
      if (boundary === 'pause') {
        f.controller.setActive(true, { appNotification: true }); f.frame(3410);
        f.controller.repeatNativeLockAfterPaint(); assert.deepEqual(f.session.snapshot().digits, [0, 0, 0]);
      }
    } finally { f.controller.destroy(); }
  }
});

test('native lock intro clears ignored keys on Hide while retaining admitted keys and XY across a dropped UP (Approved ROP1-B103)', () => {
  for (const id of [4, 5, 6]) {
    const intro = clockFixture({ id, nativeKeyRender: true, intro: true });
    const admitted = clockFixture({ id, nativeKeyRender: true, intro: true });
    const semantic = clockFixture({ id, nativeKeyRender: false });
    try {
      intro.controller.routeKeyEvent(key('ArrowUp'));
      assert.equal(intro.controller.queueNativeLockPoint({ x: 137, y: 171 }), true);
      const point = intro.controller._pendingNativeLockPoint;
      intro.controller.setActive(false, { appNotification: true });
      assert.equal(intro.controller._pendingNativeKey, null, 'Approved ROP1-B103 clears ignored intro key on Hide');
      assert.equal(intro.controller._pendingNativeLockPoint, point);
      assert.equal(intro.controller._nativeAppInputInactive, true);
      assert.equal(intro.controller.routeKeyUp(key('ArrowRight')), false, 'v6 key gate drops the hidden UP');
      assert.equal(intro.controller._pendingNativeKey, null);
      assert.equal(intro.controller._pendingNativeLockPoint, point, 'keys and XY stay independent');
      assert.equal(intro.controller.active, false);
      intro.controller.setActive(true, { appNotification: true });
      intro.frame(55);
      assert.equal(intro.session.snapshot().popup, -1, 'retained intro touch acknowledges on resume');

      admitted.controller.routeKeyEvent(key('Enter'));
      assert.equal(admitted.controller.queueNativeLockPoint({ x: 137, y: 171 }), true);
      const admittedPoint = admitted.controller._pendingNativeLockPoint;
      admitted.controller.setActive(false, { appNotification: true });
      assert.equal(admitted.controller._pendingNativeKey.key, 'Enter');
      assert.equal(admitted.controller.routeKeyUp(key('ArrowRight')), false);
      assert.equal(admitted.controller._pendingNativeKey.key, 'Enter', 'admitted intro ACK survives dropped UP');
      assert.equal(admitted.controller._pendingNativeLockPoint, admittedPoint);

      assert.equal(semantic.controller.queueNativeLockPoint({ x: 137, y: 171 }), false);
      semantic.controller.routeKeyEvent(key('ArrowUp')); semantic.controller.setActive(false, { appNotification: true });
      assert.equal(semantic.controller._nativeAppInputInactive, false);
      assert.equal(semantic.controller.routeKeyUp(key('ArrowUp')), false);
    } finally { intro.controller.destroy(); admitted.controller.destroy(); semantic.controller.destroy(); }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-own-ranking-connecting.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-own-ranking-connecting", async () => {
const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const sprites = { rcno: { parsed: { sequences: [sequence, sequence, sequence] } } };
const plan = c => networkMenuPlan(c.paintState, sprites, { networkText: getNetworkText, rtcm: getRtcm });
function connecting(options) {
  const c = createNativeNetworkMenu(options);
  c.pressKey('ok');
  assert.equal(c.state.netState, 1);
  const yes = c.pressKey('ok');
  assert.equal(yes.next.netState, 3);
  assert.equal(yes.intent, null);
  return c;
}

function rankingLifecycle(packId = 1, frame = null) {
  const controller = createNativeNetworkMenu({ packId, deferTouch: true });
  controller.pressKey('ok'); controller.pressKey('ok');
  controller.commitPaint(plan(controller));
  const doc = menuDocument(), events = [];
  const layer = doc.createElement('div');
  const overlay = { controller, mount: mountNativeNetworkMenu(doc, layer, controller), painted: true, token: 7 };
  // The chrome lane installs the production visibilitychange listener on
  // this document at context creation; driving it exercises the real
  // Hide/Show owners (frame delivery, ranking notify, timer pause).
  let appTimerPaused = false;
  const c = createRop1HostContext({ doc, GAME_PACK: { id: packId }, rankingOverlay: overlay,
    screen: 'title', mg: null, paused: false, pack1FrameDelivery: frame,
    pack1HostBoundary: { flush() { events.push(['flush', controller.state.netState]); } },
    // Production pauseTimerForAppHide is idempotent per hide (the second
    // delivered owner reconciles instead of pausing again).
    pauseTimerForAppHide() {
      if (appTimerPaused) return;
      appTimerPaused = true;
      events.push(['pause', controller.state.netState]);
    },
    resumeTimerAfterAppShow() { appTimerPaused = false; },
    audioOwner: { snapshot: () => ({}), pauseBgm() {} }, lastPanelSig: 'connecting' });
  // Both delivery readers (runtime-first and api-first) must see the
  // one busy frame the fixture drives.
  if (frame) { c.runtime.pack1FrameDelivery = frame; c.ports.pack1FrameDelivery = frame; }
  return { c, controller, overlay, events,
    visibility(hidden) {
      doc.hidden = hidden;
      if (hidden) c.api.appHidden();
      else c.api.appVisible();
    } };
}

// NetMenu_OnMsgOpen 0x5874c..0x58784 installs Hide=0x587c0 and Show=0x58250.
// Connecting=1 at 0x574d4; Hide 0x587d0..0x587dc -> Network_Error 0x57698
// closes and selects retry2; ChangeNetState 0x58280/84 clears progress/sel.
test('ROP1-B09: APK-installed Hide selects retry, Show retains it, and YES reconnects', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const traces = JSON.parse(execFileSync(process.execPath,
    ['../../scripts/run-python.mjs', 'own-native-ranking-hide.py'],
    { cwd: new URL('helpers/', __TESTS_URL), env, encoding: 'utf8', timeout: 120000, windowsHide: true }));
  assert.equal(traces.length, 4);
  for (const row of traces) {
    assert.deepEqual(row.installed, { Hide: 0x587c0, Show: 0x58250 });
    assert.deepEqual(row.states.slice(0, 3), [
      { page: 3, sel: 0, progress: 2, connecting: 1 },
      { page: 2, sel: 0, progress: 0, connecting: 0 },
      { page: 2, sel: 0, progress: 0, connecting: 0 },
    ]);
    assert.deepEqual(row.states[3], row.touch?.[0] === 150
      ? { page: 2, sel: 1, progress: 0, connecting: 0 }
      : { page: 3, sel: 0, progress: row.touch ? 2 : 0, connecting: 1 });
    assert.deepEqual(row.retained, row.touch ?? [0xffffffff, 0xffffffff]);
    const hide = row.visits.indexOf('MainFrame_HideNotify');
    assert.deepEqual(row.visits.slice(hide, hide + 7), ['MainFrame_HideNotify', 'NetMenu_HideNotify',
      'Network_Error', 'Network_Close', 'NetMenu_ChangeNetState', 'MainFrame_ShowNotify', 'NetMenu_ShowNotify']);
  }
});

test('ROP1-B09: delivered host Hide refreshes retry controls and invalidates the connecting paint', () => {
  const h = rankingLifecycle(), c = h.controller;
  const before = plan(c), pages = [c.state.netState];
  assert.equal(c.state.progressCount, 2);
  h.visibility(true); pages.push(c.state.netState);
  assert.equal(c.isCurrentPlan(before), false);
  assert.equal(c.state.sel, 0);
  assert.equal(h.overlay.painted, false);
  assert.equal(h.c.lastPanelSig, null);
  assert.deepEqual(h.events, [['flush', 3], ['pause', 2]], 'retain touch delivery before NetMenu Hide');
  assert.ok(button(h.overlay.mount.element, 'network-opt-0'));
  assert.ok(button(h.overlay.mount.element, 'network-opt-1'));
  h.visibility(false); pages.push(c.state.netState);
  assert.deepEqual(pages, [3, 2, 2]);
  assert.equal(plan(c).ops.find(op => op.textId === 'net:2').text, getNetworkText(2));
  c.commitPaint(plan(c));
  assert.equal(c.state.netState, 2, 'Show and an idle Render leave retry visible');
  c.pressKey('ok');
  assert.equal(c.state.netState, 3);
  assert.equal(c.state.progressCount, 0);
  assert.equal(plan(c).ops.filter(op => op.op === 'fill-rect')[4].w, 2);
  h.overlay.mount.unmount();
});

test('ROP1-B09: Hide only changes a pack1 connecting owner and is idempotent', () => {
  for (const inGame of [false, true]) {
    const c = createNativeNetworkMenu({ inGame });
    for (const page of [0, 1]) {
      const before = c.state;
      assert.equal(before.netState, page);
      assert.deepEqual(c.hideNotify(), { next: before, changed: false, intent: null });
      c.pressKey('ok');
    }
    const result = c.hideNotify();
    assert.equal(result.changed, true);
    assert.equal(result.next.netState, 2);
    assert.equal(result.next.sel, 0);
    assert.deepEqual(c.hideNotify(), { next: c.state, changed: false, intent: null });
  }
  const loading = createNativeNetworkMenu({ readLocalRank: () => null });
  const before = loading.state;
  assert.deepEqual(loading.hideNotify(), { next: before, changed: false, intent: null });
});

// MainFrame_setTouchPoint 0x4df20 retains a point across NetMenu Hide/Show;
// NetMenu_Render 0x5881c/0x589d8 consumes it on the new retry page, before drawing.
for (const [x, page, sel] of [[90, 3, 0], [150, 2, 1]]) {
  test(`ROP1-B09: queued retained touch x${x} survives delivered Hide and acts on retry`, () => {
    const frame = createBusyFrame(), h = rankingLifecycle(1, frame), c = h.controller;
    const owner = frame.begin();
    frame.input('touch', () => { h.events.push(['touch', c.state.netState]); c.touch(x, 227); });
    h.visibility(true); h.visibility(false);
    assert.equal(c.state.netState, 3, 'Hide waits for the in-flight guest frame');
    frame.finish(owner);
    assert.deepEqual(h.events, [['touch', 3], ['flush', 3], ['pause', 2]]);
    assert.equal(c.state.netState, 2, 'a retained point is not consumed by Hide or Show');
    const p = plan(c);
    assert.equal(p.netState, page);
    assert.equal(p.sel, sel);
    c.commitPaint(p);
    assert.equal(c.state.netState, page);
    assert.equal(c.state.sel, sel);
    if (page === 3) assert.equal(c.state.progressCount, 2);
    assert.equal(c.consumePaintIntent(), null);
    h.overlay.mount.unmount();
  });
}

test('ROP1-B09: packs 2–6 keep their existing Hide/Show retry owner', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = rankingLifecycle(packId), before = h.controller.state;
    h.visibility(true); h.visibility(false);
    assert.equal(h.controller.state, before);
    assert.equal(h.overlay.painted, true);
    h.overlay.mount.unmount();
  }
});

// NetMenu_KeyPressed 0x59484..0x594a8 -> Network_Rank_Use 0x57648;
// Network_Connect 0x5750c..0x57510 selects page 3. NetMenu_Render
// 0x58bf4..0x58e18 draws t/_T_N[5], then eight 3px-high bar strips.
// Approved ROP1-B118 (S23-01, round 10): the 100 ms connect callback surfaces MC_netConnect's -1 to Network_Error -> page 2.
test('ROP1-B09: Yes paints native connecting text and exact progress strips per accepted Render', () => {
  let now = 1000;
  const c = connecting({ now: () => now });
  const clockless = connecting();
  const viaTouch = createNativeNetworkMenu({ deferTouch: true });
  viaTouch.pressKey('ok'); viaTouch.touch(90, 238);
  const touchedPlan = plan(viaTouch);
  assert.equal(touchedPlan.netState, 3);
  assert.deepEqual(touchedPlan.ops, plan(c).ops, 'touch Yes paints the same first connecting frame before publishing it');
  viaTouch.commitPaint(touchedPlan);
  assert.equal(viaTouch.state.progressCount, 2);
  const firstClockless = plan(clockless);
  clockless.commitPaint(firstClockless);
  assert.equal(clockless.state.netState, 3);
  assert.equal(clockless.state.progressCount, 2);
  clockless.commitPaint(firstClockless);
  assert.equal(clockless.state.netState, 3, 'a stale plan cannot advance connect failure');
  clockless.commitPaint(plan(clockless));
  assert.equal(clockless.state.netState, 2, 'Approved ROP1-B118 (S23-01): second 50 ms connecting Render reaches retry page 2');
  assert.equal(clockless.state.sel, 0);
  viaTouch.commitPaint(plan(viaTouch));
  assert.equal(viaTouch.state.netState, 2, 'Approved ROP1-B118 (S23-01): touch-entered connecting also reaches retry page 2');
  for (let frame = 1; frame <= 153; frame++) {
    const p = plan(c);
    const count = (frame * 2) % 102;
    // Approved ROP1-B344 (S23-V01): pack 1 serves spaced '접속 중' instead of shipped '접속중'.
    assert.deepEqual(p.ops.filter(op => op.op === 'text').map(({ text, x, y, width, color }) =>
      ({ text, x, y, width, color })), [{ text: '접속 중', x: 120, y: 180, width: 124, color: '#4a4c47' }]);
    assert.deepEqual(p.ops.filter(op => op.op === 'fill-rect').map(({ x, y, w, h, color }) => [x, y, w, h, color]), [
      [64, 203, 1, 3, 'rgb(211,182,72)'], [65, 203, 1, 3, 'rgb(207,105,91)'],
      [66, 203, 1, 3, 'rgb(204,83,68)'], [67, 203, 100, 3, 'rgb(134,134,134)'],
      [67, 203, count, 3, 'rgb(191,49,36)'], [167, 203, 1, 3, 'rgb(150,148,143)'],
      [168, 203, 1, 3, 'rgb(176,184,186)'], [169, 203, 1, 3, 'rgb(204,204,207)'],
    ]);
    assert.deepEqual(plan(c), p, 'preparing/retrying a plan cannot advance the native Render counter');
    c.commitPaint(p);
    assert.equal(c.state.progressCount, count);
    c.commitPaint(p);
    assert.equal(c.state.progressCount, count, 'a stale plan cannot advance twice');
    assert.equal(c.state.netState, 3, 'before the 100 ms connect callback deadline expires, connecting stays on page 3');
  }
  now = 1091;
  assert.equal(c.stepConnect().next.netState, 2, 'Approved ROP1-B118 (S23-01): 100 ms connect callback selects retry page 2');
});

// NetMenu_KeyPressed page-3 table entry 0x593cc returns at 0x59408:
// all keys are native-locked. ROP1-B09 approves only ordinary Back return.
test('ROP1-B09: only Back and the existing cancel control can leave connecting', () => {
  const ordinary = createNativeNetworkMenu(); ordinary.pressKey('ok');
  const expected = ordinary.pressKey('back').intent;
  for (const key of ['ok', 'left', 'right', -5, 5, -3, -4, -1, -2]) {
    const c = connecting(); const before = c.state;
    assert.deepEqual(c.pressKey(key), { next: before, changed: false, intent: null });
  }
  for (const back of ['back', -16]) assert.deepEqual(connecting().pressKey(back).intent, expected);
  const c = connecting();
  assert.equal(selectedControlId(c.state), 'cancel');
  assert.deepEqual(describeControls(c.state).map(control => control.id), ['cancel']);
  for (const [x, y] of [[90, 238], [150, 238], [120, 180]]) assert.equal(c.touch(x, y).intent, null);
  assert.deepEqual(c.touch(210, 380).intent, expected);
  const deferred = connecting({ deferTouch: true });
  deferred.touch(210, 380);
  assert.equal(deferred.returnMainPending, true, 'ordinary touch-return BGM path runs before flush');
  deferred.commitPaint(plan(deferred));
  assert.deepEqual(deferred.consumePaintIntent(), expected);
  assert.equal(deferred.consumePaintIntent(), null);
  const mountedController = connecting();
  const doc = menuDocument(), layer = doc.createElement('div');
  const mounted = mountNativeNetworkMenu(doc, layer, mountedController);
  for (const id of ['network-opt-0', 'network-opt-1']) {
    const before = mountedController.state;
    assert.equal(mounted.activateControl(id), null, 'retired Yes/No controls obey the connecting input lock');
    assert.equal(mountedController.state, before);
  }
  assert.throws(() => mounted.activateControl('unknown-control'), RangeError);
  mounted.unmount();
});

// Ordinary ranking CLR: 0x594c8 -> MenuFrame_SetElementFunc 0x51ee4;
// clip 8 is loaded on return. Browser Back already dispatches the same CLR.
test('ROP1-B09: Escape and browser Back reuse ranking main-menu return and title clip restart', () => {
  for (const browserBack of [false, true]) {
    const tracks = [], events = [], frames = [];
    const overlay = { controller: connecting(), token: 7, mount: { unmount() {} }, layer: { hidden: false } };
    const c = createRop1HostContext({
      GAME_PACK: { id: 1 }, rankingOverlay: overlay,
      gate: { generation: 7, issue: () => 7, current: () => 7, isCurrent: () => true }, screen: 'title',
      rankingKeyForEvent: e => e.key === 'Escape' ? 'back' : null,
      ensureTrack: (...args) => tracks.push(args), syncChrome() {}, requestTitlePaint() {}, focusTitleSelection() {},
      nativeTitleReturnOwnsInput: () => false, gameFrame: 1, pack1InputLive: () => false,
      requestAnimationFrame: cb => frames.push(cb), backGestureInstalled: false, backGestureScreen: null,
      doc: { dispatchEvent: e => { if (e.type === 'keydown') c.routeRankingKey(e); },
        defaultView: { history: { pushState() {} }, addEventListener: (name, fn) => events.push([name, fn]),
          KeyboardEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } } } },
    });
    // The input lane resolves the document through the canvas owner.
    c.state.dom.canvas.ownerDocument = c.doc;
    if (browserBack) { c.installBackGestureClr(); events.find(([name]) => name === 'popstate')[1](); frames.shift()(); }
    else c.routeRankingKey({ key: 'Escape' });
    assert.equal(c.rankingOverlay, null);
    assert.equal(overlay.layer.hidden, true);
    assert.equal(tracks.length, 1);
    assert.equal(tracks[0][0], 'bgm:8');
    assert.equal(tracks[0][1], 7);
    assert.equal(tracks[0][2].nativeClipLoad, true);
  }
});

test('ROP1-B09: packs 2–6 retain immediate offline retry and their controls', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const c = createNativeNetworkMenu({ packId }); c.pressKey('ok');
    const result = c.pressKey('ok');
    assert.equal(result.next.netState, 2);
    assert.equal(result.intent.type, 'offline-result');
    assert.equal(c.pressKey('ok').intent.from, 2);
    assert.deepEqual(describeControls(c.state).map(control => control.id), ['network-opt-0', 'network-opt-1', 'cancel']);
  }
});

// NetMenu_Render 0x58808..0x58818/0x58bf4 shares the native in-game base
// for pages3/5. Approved ROP1-B236 (S23-01) gives the once-per-process local
// read its shipped t/_T_N[8] label at the fixed (120,180) with no bar;
// connecting3 keeps its native base.
test('ROP1-OWN-UNREL: page5 keeps its fixed local-read coordinates while page3 retains its native base', () => {
  for (const inGame of [false, true]) {
    const loading = createNativeNetworkMenu({ inGame, readLocalRank: () => null });
    const local = plan(loading);
    assert.equal(local.netState, 5);
    assert.deepEqual(local.ops.filter(op => op.op === 'text').map(({ textId, x, y }) => [textId, x, y]),
      [['net:8', 120, 180]]);
    assert.deepEqual(local.ops.filter(op => op.op === 'fill-rect'), []);
    const network = plan(connecting({ inGame }));
    assert.equal(network.ops.find(op => op.textId === 'net:5').y, inGame ? 146 : 180);
    assert.deepEqual(network.ops.filter(op => op.op === 'fill-rect').map(op => op.y), Array(8).fill(inGame ? 169 : 203));
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-command-repeat.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-command-repeat", async () => {
const root = fileURLToPath(new URL('..', __TESTS_URL));
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// onHandleEvent 0x5698c forwards every DOWN to MainFrame_KeyPressed0x4d924.
// GameFrame_KeyPressed0x3dc70 rejects only an occupied slot; KeyProcess
// 0x3d8f4/0x3da00/0x3da18 consumes commands. MiniMap_KeyPressed0x566d4
// closes on every42/-16 with no repeat counter or key-release requirement.
test('S05-04 APK repeats alternate minimap owners and re-enter consumed room command slots', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-command-native.py'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    owners: ['minimap', 'room', 'minimap', 'room'], clrOwner: 'room',
    commands: [55, 57, 48, 35, -16].map(key => ({ key,
      accepted: [key >>> 0, key >>> 0], consumed: [0xffffd8f1, 0xffffd8f1],
      effects: key === 35 ? [] : key === 48 ? [['save'], ['save']]
        : [['menu', key === 55 ? 1 : key === 57 ? 2 : 0], ['menu', key === 55 ? 1 : key === 57 ? 2 : 0]],
    })),
  });
});

function fixture(pack = 1) {
  const h = makeS05Host({ w: 230, pack });
  const { c, session } = h;
  const saves = [];
  Object.assign(c, {
    document: { activeElement: null }, menuAcquireQueue: [], shortMenuLeafFor, playtimeMs: 0,
    nativeTitleReturnOwnsInput: () => false,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false,
    saveToSlot: (slot, options) => saves.push({ slot, ...options }),
    isNativeActivatableTarget: () => false, isEditingTarget: () => false,
  });
  c.minimapController = createMinimapController({
    getSession: () => session, getSnapshot: () => session.snapshot(), buildPlan: () => ({ available: true }),
    getToken: () => c.request, isCurrent: () => true, timerRunning: () => false,
    onPauseTimer() {}, syncChrome() {}, focusClose() {}, focusGame() {}, repaintScene() {}, paint() {},
  });
  // Every controller lookup channel (runtime/ports/api) must resolve the
  // one fixture controller the pending-open Process drives.
  c.ports.minimapController = c.minimapController;
  c.runtime.minimapController = c.minimapController;
  return { ...h, saves,
    send(key, repeat = true, extras = {}) {
      const code = key === 'Escape' ? 'Escape' : key === '*' ? 'Digit8' : key === '#' ? 'Digit3' : `Digit${key}`;
      c.handleDocumentKeyDown({ key, code, repeat, target: null, cancelable: true, preventDefault() {}, ...extras });
    },
  };
}

for (const code of ['Digit8', 'NumpadMultiply']) {
  test(`S05-04 ${code} repeated star closes immediately and reopens on the following Process`, () => {
    const h = fixture();
    h.send('*', false, { code });
    assert.equal(h.c.pendingNativeMenuOpen?.kind, 'minimap');
    h.step();
    assert.equal(h.c.minimapController.isOpen(), true);
    h.send('*', true, { code });
    assert.equal(h.c.minimapController.isOpen(), false);
    h.send('*', true, { code });
    assert.equal(h.c.pendingNativeMenuOpen?.kind, 'minimap');
    h.step();
    assert.equal(h.c.minimapController.isOpen(), true);
  });
}

test('S05-04 repeated CLR closes the minimap immediately', () => {
  const h = fixture();
  h.c.minimapController.open({ paint: false });
  h.send('Escape');
  assert.equal(h.c.minimapController.isOpen(), false);
});

// S12-R3-01: onHandleEvent 0x56974..0x56990 forwards each DOWN through
// MainFrame_KeyPressed 0x4d924. MiniMap_KeyPressed 0x566d4..0x566e0 accepts
// exactly 42/-16, regardless of the repeat count, and closes in that callback.
test('S12-R3-01 APK minimap close whitelist is identical for initial and repeated DOWNs', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-command-native.py', 'minimap-keys'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [0, 1, 7].flatMap(repeat =>
    [42, -16, -5, -1, -2, -3, -4, 35, 48, 49, 51, 55, 57].map(key => ({
      key, repeat, closes: key === 42 || key === -16 ? 1 : 0,
    }))));
});

test('S12-R3-01 minimap-owned close keys dispatch immediately without leaking to the room slot', () => {
  const h = fixture();
  for (const repeat of [false, true]) {
    for (const [key, code] of [['*', 'Digit8'], ['*', 'NumpadMultiply'], ['Escape', 'Escape']]) {
      h.c.minimapController.open({ paint: false });
      let prevented = false;
      h.send(key, repeat, { code, preventDefault() { prevented = true; } });
      assert.equal(h.c.minimapController.isOpen(), false, `${code}/repeat${repeat}`);
      assert.equal(prevented, true);
      assert.equal(h.c.pendingNativeMenuOpen, null, 'close does not enqueue an underlying room command');
      assert.equal(h.session.nativeCursorInput?.key ?? null, null);
      assert.equal(h.menu.isOpen(), false);
    }
  }
});

test('S12-R3-01 repeated non-close gameplay keys stay inert while the minimap owns input', () => {
  const h = fixture();
  h.c.minimapController.open({ paint: false });
  for (const [key, code] of [['Enter', 'Enter'], ['5', 'Digit5'], ['7', 'Digit7'], ['9', 'Digit9'],
    ['0', 'Digit0'], ['#', 'Digit3'], ['ArrowUp', 'ArrowUp'], ['1', 'Digit1'], ['3', 'Digit3']]) {
    h.send(key, true, { code });
    assert.equal(h.c.minimapController.isOpen(), true, code);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.equal(h.session.nativeCursorInput?.key ?? null, null);
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.saves.length, 0);
  }
  h.send('Escape');
  assert.equal(h.c.minimapController.isOpen(), false);
});

for (const [key, tab] of [['7', 1], ['9', 2], ['Escape', 0]]) {
  test(`S05-04 repeated ${key} queues the real notebook owner after return to idle`, () => {
    const h = fixture();
    for (let press = 0; press < 2; press++) {
      h.send(key);
      assert.equal(h.c.pendingNativeMenuOpen?.tab, tab);
      h.step();
      assert.equal(h.menu.isOpen(), true);
      h.menu.close();
    }
  });
}

test('S05-04 repeated zero reaches the quicksave command; idle hash reserves nothing', () => {
  // Approved ROP1-B91 (S05-13): GameFrame_KeyProcess 0x3d9f0 only toggles the
  // unread debug byte _bDrawCollision 0x8f5ac, so the dead toggle is removed.
  const h = fixture();
  h.send('0'); h.send('0');
  assert.deepEqual(h.saves, [{ slot: 'quick:0', keyboard: true }, { slot: 'quick:0', keyboard: true }]);
  h.send('#');
  assert.equal(h.session.nativeCursorInput?.key ?? null, null);
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, null);
  h.c.processNativeCursorInput();
  assert.equal(h.session.nativeCursorInput?.key ?? null, null);
  h.send('#');
  assert.equal(h.session.nativeCursorInput?.key ?? null, null);
});

test('S05-04 a later command replaces an occupied room slot', () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70 keeps the first key; the port replaces it.
  const h = fixture();
  const input = h.c.currentNativeCursorOwner(true).input;
  input.queueKey({ kind: 'direction', nativeKey: -1, dx: 0, dy: -1, startedAt: 1000 });
  h.send('*');
  assert.equal(input.key.nativeKey, 42);
  assert.equal(h.c.pendingNativeMenuOpen.kind, 'minimap');
  h.send('7');
  assert.equal(input.key.nativeKey, 55);
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1);
  // Approved ROP1-B91 (S05-13): idle '#' no longer owns the slot, so the menu key stands.
  h.send('#');
  assert.equal(input.key.nativeKey, 55);
  assert.equal(input.key.kind, 'menu');
});

test('S05-04 repeat delivery retains modifier/editable/lifecycle guards and other packs', () => {
  for (const extras of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true },
    { target: { tagName: 'INPUT' } }, { target: { isContentEditable: true } }]) {
    const h = fixture(); h.send('7', true, extras);
    assert.equal(h.c.pendingNativeMenuOpen, null);
  }
  // S05-02: an AltGr/Option '*' is the phone * key (dispatchKeyEvent
  // 0x3d574 / toWipiKey 0x3d634), so it queues the minimap command, while
  // Ctrl-only, Meta, composing and editable chords stay ignored.
  for (const extras of [{ ctrlKey: true }, { metaKey: true }, { isComposing: true },
    { target: { tagName: 'INPUT' } }, { target: { isContentEditable: true } }]) {
    const h = fixture(); h.send('*', true, extras);
    assert.equal(h.c.pendingNativeMenuOpen, null, JSON.stringify(extras));
  }
  for (const extras of [{ altKey: true }, { ctrlKey: true, altKey: true }]) {
    const h = fixture(); h.send('*', true, extras);
    assert.equal(h.c.pendingNativeMenuOpen?.kind, 'minimap', JSON.stringify(extras));
  }
  for (const state of [{ paused: true }, { appHidden: true }, { screen: 'loading' }, { halt: 'fixture' }]) {
    const h = fixture(); Object.assign(h.c, state); h.send('7'); h.send('*');
    assert.equal(h.c.pendingNativeMenuOpen, null);
  }
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack);
    for (const key of ['*', '7', '9', '0', '#', 'Escape']) h.send(key);
    assert.equal(h.c.pendingNativeMenuOpen, null, `pack${pack}`);
    assert.equal(h.saves.length, 0);
    h.c.minimapController.open({ paint: false });
    h.send('*'); h.send('Escape');
    assert.equal(h.c.minimapController.isOpen(), true, `pack${pack} modal repeats unchanged`);
  }
});

// S05-V01: onHandleEvent 0x56974..0x56990 delivers every DOWN to MainFrame_KeyPressed,
// and EventMgr_KeyPressed 0x378fc (0x379ac..0x379c4) accepts repeated ASCII 35 (#)
// to set _bSkipEvent during ordinary story waits (dialogue / delay).
test('S05-V01 held # repeat enters skip during EventMgr dialogue and delay', () => {
  const h = fixture();
  for (const wait of ['dialogue', 'delay']) {
    h.session.wait = wait;
    h.session.skipping = false;
    h.c.lastSnap = h.session.snapshot();
    h.send('#', true);
    assert.equal(h.session.skipping, true, `held # repeat enters skip in ${wait}`);
  }
});

test('S05-V01 held # acknowledges story popup then enters skip on following repeat during dialogue', () => {
  const h = fixture();
  const dismissed = [];
  h.c.isOrdinaryPopupAckEvent = isOrdinaryPopupAckEvent;
  h.c.dismissPopupOfType = (type) => {
    dismissed.push(type);
    h.session.popup = null;
    h.session.wait = 'dialogue';
    h.c.lastSnap = h.session.snapshot();
  };
  h.session.wait = 'popup';
  h.session.popup = { type: 0, itemId: 13 };
  h.c.lastSnap = h.session.snapshot();

  // Initial # dismisses popup
  h.send('#', false);
  assert.deepEqual(dismissed, [0]);
  assert.equal(h.session.wait, 'dialogue');
  assert.equal(h.session.skipping, false);

  // Continuing to hold #: next repeat arrives during dialogue and enters skip
  h.send('#', true);
  assert.equal(h.session.skipping, true, 'held repeat enters skip during dialogue');

  // Further repeats while skipping stay consumed
  h.send('#', true);
  assert.equal(h.session.skipping, true);
});

test('S05-V01 repeat delivery for # retains modal guards and packs 2-6 neutrality', () => {
  // Minimap modal open blocks skip repeat
  const hMinimap = fixture();
  hMinimap.session.wait = 'dialogue';
  hMinimap.c.lastSnap = hMinimap.session.snapshot();
  hMinimap.c.minimapController.open({ paint: false });
  hMinimap.send('#', true);
  assert.equal(hMinimap.session.skipping, false, 'minimap open blocks skip repeat');

  // Native menu open blocks skip repeat
  const hMenu = fixture();
  hMenu.session.wait = 'dialogue';
  hMenu.c.lastSnap = hMenu.session.snapshot();
  hMenu.menu.open();
  hMenu.send('#', true);
  assert.equal(hMenu.session.skipping, false, 'menu open blocks skip repeat');

  // Active choice wait blocks skip repeat
  const hChoice = fixture();
  hChoice.session.wait = 'select';
  hChoice.session.select = { id: 1, options: [] };
  hChoice.c.lastSnap = hChoice.session.snapshot();
  hChoice.send('#', true);
  assert.equal(hChoice.session.skipping, false, 'choice wait blocks skip repeat');

  // Other packs (2-6) ignore repeat # in dialogue
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack);
    h.session.wait = 'dialogue';
    h.send('#', true);
    assert.equal(h.session.skipping, false, `pack ${pack} ignores skip repeat`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-cursor-reset-motion.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-cursor-reset-motion", async () => {
const root = fileURLToPath(new URL('..', __TESTS_URL));
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// Cursor_changeCursor 0x2fdd0..0x2fe08 -> setGCurMotion 0x2fcc4..0x2fcd8;
// GameFrame_KeyReleased 0x3cff0 resets only motion2, retaining motion3.
test('S05-01 APK key1 resets selected cursor motion/direction/frame and preserves last direction', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-return-native.py', 'reset'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [
    { selected: 13, startType: 1, releasedMotion: 3, type: 0, motion: 0, direction: 1, lastDirection: 4, frame: 0 },
    { selected: 13, startType: 0, releasedMotion: 3, type: 1, motion: 0, direction: 1, lastDirection: 4, frame: 0 },
    { selected: -1, startType: 0, releasedMotion: 3, type: 0, motion: 3, direction: 4, lastDirection: 4, frame: 2 },
  ]);
});

function fixture(selected = true, pack = 1) {
  const h = makeS05Host({ w: 230, pack });
  const { c, session } = h;
  session.game.itemSlots = [13];
  if (selected) pickUseSlot(session, 0);
  const input = session.nativeCursorInput = new NativeCursorInput(session.nativeDirectionKeys);
  input.syncMovementMode(selected ? 'item' : 'examine');
  input.setMovement(3, 4, selected ? 'item' : 'examine');
  input.movement.frame = 2;
  input.lastDirection = 4;
  input.releaseKey();
  Object.assign(c, { catalogs: {}, resetUseActor, useCursorArmed: selected,
    runAction: (_name, action) => action(), inspectItem: () => ({ name: 'item' }) });
  return { ...h, input };
}

test('S05-01 actual key1 Process returns item dash to examine hover, then resets the item bank on re-arm', () => {
  const { c, session, input } = fixture();
  for (const type of [0, 1]) {
    c.resetActorAction(true);
    const movement = session.snapshot().nativeCursorInput.movement;
    assert.equal(session.game.cursorType, type);
    assert.deepEqual({ mode: movement.mode, motion: movement.motion, direction: movement.direction, frame: movement.frame },
      { mode: type ? 'item' : 'examine', motion: 0, direction: 1, frame: 0 });
    assert.equal(input.lastDirection, 4);
    assert.deepEqual(session.game.useData.slice(0, 2), [13, 0]);
    if (type === 0) {
      const plan = describeCursor(session.snapshot(), { spriteDefs: c.sprites });
      assert.equal(plan.parts[0].image, 0, 'ordinary examine hover instead of the dash image');
    }
  }
});

test('S05-01 no selected item retains the existing movement; packs2-6 retain their behavior', () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const { c, input } = fixture(false, pack);
    const before = { ...input.movement };
    c.resetActorAction(true);
    assert.deepEqual(input.movement, before, `pack${pack} without a selected item`);
  }
});

test('Approved ROP1-B18 (S05-R4-05): key1 clears the in-flight OK confirmation latch', () => {
  const { c, input } = fixture();
  input.pressOk('item', 1);
  c.resetActorAction(true);
  assert.equal(input.confirmation, null);
  assert.equal(input.movement.motion, 0);
});

// Approved ROP1-B18 (S05-R4-05): Cursor_changeCursor 0x2fdf8..0x2fe08 resets motion/frame to 0
// but retains cursor+0x4d in APK. The port clears confirmation so room taps are unlocked immediately.
test('Approved ROP1-B18 (S05-R4-05): key1 cancels OK motion and clears latch, unlocking room taps immediately', () => {
  const h = makeS05Host({ w: 230, pack: 1 });
  const { c, session } = h;
  session.game.itemSlots = [13];
  pickUseSlot(session, 0);
  const input = c.currentNativeCursorOwner(true).input;
  input.syncMovementMode('item');
  input.setMovement(3, 4, 'item');
  input.movement.frame = 2;
  input.lastDirection = 4;
  input.releaseKey();
  Object.assign(c, { catalogs: {}, resetUseActor, useCursorArmed: true, hitTestHudBottom, viewportGeometry, movePlayerCursor,
    runAction: (_name, action) => action(), inspectItem: () => ({ name: 'item' }) });
  input.pressOk('item', 1);
  c.resetActorAction(true);
  assert.equal(input.confirmation, null);

  // Subsequent paints retire without pending confirmation
  const receipt = c.nativeCursorPaintReceipt({ map: { cursor: true, covered: false } }, true);
  assert.equal(receipt?.motion, undefined);

  // Room tap is accepted immediately and moves cursor (unlocked by cleared latch)
  input.queuePoint({ x: 100, y: 100 });
  const beforeX = session.snapshot().cursor.x;
  c.consumeNativeWorldPoint();
  assert.equal(session.snapshot().cursor.x, 95, 'room tap moves cursor X');
  assert.equal(input.key?.kind, 'ok', 'room tap queues ok key for the tapped location');

  // Process accepts the queued ok key and starts examine interaction
  c.processNativeCursorInput();
  assert.equal(input.confirmation?.mode, 'examine', 'tapped target starts examine confirmation');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-foot-direction.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-foot-direction", async () => {
const root = fileURLToPath(new URL('..', __TESTS_URL));
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// setBeforeCursor 0x301cc..0x301d4 restores motion with cursor+0x3c;
// Cursor_MoveAndCheck 0x31990 -> 0x3178c..0x31798 writes the new direction later.
test('S05-01 original ARM restores rightward dash before recording a leftward step', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-native.py'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { x: 50, type: 0, motion: 3, direction: 4, lastDirection: 3 });
  // 0x3197c/0x31988 -> 0x318fc -> 0x3178c: even a skipped step records direction3.
  const zero = spawnSync(python, ['-I', '-B', '-c',
    "import runpy,json; m=runpy.run_path('tests/helpers/s05-native.py'); print(json.dumps(m['foot_direction'](True)))"], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(zero.status, 0, zero.stderr);
  assert.deepEqual(JSON.parse(zero.stdout), { x: 56, type: 2, motion: 0, direction: 0, lastDirection: 3 });
});

test('Approved ROP1-B14 (S05-01): actual Process restores movement in the new direction when leaving a door', () => {
  const sprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL)));
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] } };
  const session = new GameSession({ maps: [map], sprites, imageDimensions: { 0: { w: 230, h: 206 } } });
  session.loadMap(900);
  // Controlled fixture using the starting-room door geometry, no claimed story replay.
  session.game.doors = [{ x: 69, y: 84, w: 29, h: 48, state: 1, imageIndex: -1, eventId: 0 }];
  session.setCursorPos(4, 90); session.tick();
  let now = 1000, samples = null;
  const c = createRop1HostContext({ session, request: 7, nativeCursorOwner: null,
    gate: { generation: 7, issue: () => 7, current: () => 7, isCurrent: (token) => token === 7 },
    maps: session.mapsById, sprites: session.nativeCursorSpriteDefs,
    nativeMenu: { isOpen: () => false }, Date: { now: () => samples?.shift() ?? now },
    performance: { now: () => samples?.shift() ?? now }, lastSnap: session.snapshot() });
  const input = c.currentNativeCursorOwner(true).input;
  function step(at, dx, press = true) {
    now = at;
    if (press) assert.equal(input.queueKey({ kind: 'direction', dx, dy: 0, startedAt: at }), true);
    c.processNativeCursorInput();
    return session.game.cursor.x;
  }
  assert.equal(step(1000, 1), 10); input.releaseKey();
  assert.equal(step(1100, 1), 50);
  assert.equal(input.movement.direction, 4);
  assert.equal(step(1150, 1, false), 56);
  assert.equal(input.visualMode, 'foot');
  // Approved ROP1-B341 (S05-02): the APK saves the running motion-3 jump and replays it on exit; the port saves a motion-3 as ended motion 0.
  assert.equal(input.beforeFootMovement.motion, 0);
  input.releaseKey();
  assert.equal(step(1200, -1), 50);
  assert.equal(input.lastDirection, 3, 'epilogue still records the new direction');
  assert.equal(input.visualMode, 'examine');
  // Approved ROP1-B14 (S05-01): the APK restored the preceding direction (4); the port restores the current direction (3).
  // Approved ROP1-B341 (S05-02): the saved jump is ended, so no 4-frame replay is drawn.
  assert.equal(input.movement.direction, 3, 'restoration uses the current direction');
  assert.equal(input.movement.motion, 0, 'restored jump is ended, not replayed');
  assert.equal(input.movement.frame, 0);
  // Ordinary motion-0 paint, not the motion-3 jump sequence
  const plan = describeCursor(session.snapshot(), { spriteDefs: c.sprites });
  assert.notDeepEqual(plan.parts?.map(p => [p.image, p.x, p.y]), [[3, -4, -4]]);
  assert.equal(input.movementPainted({ ...input.movement }), true);
  // Approved ROP1-B71 (S18-10): the APK sampled the clock twice, so a second
  // read past 500 ms could skip both moves; the port samples once and selects
  // step 6 at the boundary. Cursor_MoveAndCheck still records the direction.
  input.releaseKey(); samples = [2500, 2501];
  input.queueKey({ kind: 'direction', dx: 0, dy: -1, startedAt: 2000 });
  const before = { ...session.game.cursor };
  c.processNativeCursorInput();
  assert.deepEqual(session.game.cursor, { x: before.x, y: before.y - 6 });
  assert.equal(input.lastDirection, 1, 'boundary frame still records the new direction');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-minimap-return.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-minimap-return", async () => {
const root = fileURLToPath(new URL('..', __TESTS_URL));
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// MiniMap_KeyPressed 0x566d4 -> GameFrame_SetElementFunc 0x3dbbc:
// SetFirstDraw 0x3dbb0, initTouchPoint 0x4df60..68, CheckObject 0x3ddb4.
test('S05-03 APK minimap return clears touch, preserves the raw key and checks narrower hover once', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-minimap-return-native.py'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    dashWidth: 18, hoverWidth: 14, dashTarget: 8,
    closes: [42, -16].map(key => ({ key, point: [-1, -1], firstDraw: 1, rawKey: 35, targetBeforeProcess: 8 })),
    targetAfterProcess: -999, checks: 1, firstDrawAfterProcess: 0,
  });
});

function fixture(pack = 1) {
  const h = makeS05Host({ w: 230, pack });
  const { c, session } = h;
  session.tick(); // consume initial room installation before the tested return
  const input = c.currentNativeCursorOwner(true)?.input;
  Object.assign(c, { gameTickMs: 100, frameLoop: { nativeTimer: { period: 50 } } });
  const controller = createMinimapController({
    getSession: () => session, getSnapshot: () => session.snapshot(),
    buildPlan: () => ({ available: true }), getToken: () => c.request,
    isCurrent: () => true, timerRunning: () => false,
    onPauseTimer() {}, syncChrome() {}, focusClose() {}, focusGame() {}, repaintScene() {},
    // Mirrors the lane's production onRestoreFrameRate wiring
    // (restoreMinimapFrameRate): discard the pre-entry point, recheck
    // contact on the next Process, restore the room frame period.
    onRestoreFrameRate() {
      if (c.GAME_PACK?.id !== 1) return;
      if (session.nativeCursorInput) session.nativeCursorInput.point = null;
      session.nativeCursorNeedsCheck = true;
      if (c.frameLoop?.nativeTimer) c.frameLoop.nativeTimer.period = c.state.options.gameTickMs;
    },
    notify(message) { throw new Error(message); },
  });
  return { ...h, input, controller };
}

test('S05-03 actual minimap close discards the pre-entry world point before returned Render', () => {
  const { c, session, input, controller } = fixture();
  input.queuePoint({ x: 200, y: 150 });
  const before = { ...session.game.cursor };
  controller.open({ paint: false });
  controller.close();
  assert.equal(input.point, null);
  c.consumeNativeWorldPoint();
  assert.deepEqual(session.game.cursor, before);
  assert.equal(input.key, null, 'discarded point does not synthesize an OK');
  assert.equal(session.nativeCursorNeedsCheck, true);
});

test('S05-03 returned Process recomputes stationary dash contact after four minimap paints', () => {
  const { session, input, controller } = fixture();
  session.game.zones = [{ x: 114, y: 64, w: 13, h: 14, eventId: 8, enabled: true }];
  session.setCursorPos(100, 54);
  input.setMovement(3, 1, 'examine');
  session.refreshNativeCursorContact(session.game.cursor, false);
  assert.equal(input.contact.hit.eventId, 8);
  controller.open({ paint: false });
  for (let i = 0; i < 4; i++) input.movementPainted({ ...input.movement });
  assert.equal(input.movement, null);
  controller.close();
  assert.equal(input.contact.hit.eventId, 8, 'CheckObject belongs to Process, not close');
  session.tick();
  assert.equal(input.contact.hit, null);
  assert.equal(session.nativeCursorNeedsCheck, false);
});

test('S05-03 return preserves key history, the queued key and the OK latch', () => {
  const { input, controller } = fixture();
  input.queueKey({ kind: 'hash', nativeKey: 35, startedAt: 1000 });
  input.pressOk('examine', 4);
  input.queuePoint({ x: 200, y: 150 });
  const key = input.key, confirmation = input.confirmation;
  const history = { ...input.directionKeys };
  controller.open({ paint: false }); controller.close();
  assert.equal(input.point, null);
  assert.equal(input.key, key);
  assert.equal(input.confirmation, confirmation);
  assert.deepEqual({ ...input.directionKeys }, history);
});

test('S05-03 teardown does not install a retiring room; other packs retain the existing return', () => {
  const h = fixture();
  h.input.queuePoint({ x: 200, y: 150 });
  h.controller.open({ paint: false }); h.controller.forceClose();
  assert.deepEqual(h.input.point, { x: 200, y: 150 });
  assert.equal(h.session.nativeCursorNeedsCheck, false);
  for (const pack of [2, 3, 4, 5, 6]) {
    const { session, controller } = fixture(pack);
    const before = session.nativeCursorNeedsCheck;
    controller.open({ paint: false }); controller.close();
    assert.equal(session.nativeCursorNeedsCheck, before, `pack${pack}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-negative-collision.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-negative-collision", async () => {
const root = fileURLToPath(new URL('..', __TESTS_URL));
const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL)));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL)));
const sprites = loadSprites(spritesJson);
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// SS_LoadSpriteDataColl 0x5d6e4..0x5d700 stores FE+1 as FF; SS_getColW/H
// 0x5cb30/0x5cb3c read it signed. checkCollision 0x2ff8c rejects only zero.
// Cursor_CheckObject 0x30688..0x3072c chooses sprites before zones, and
// Cursor_doingOkKey 0x30a10..0x30a18 keeps -999 from dispatching a zone event.
test('S05-04 original VFS sprite caches and ARM collision preserve the three no-event dead spots', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-native.py', 'phantom'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    rects: [
      [[1, 0, -1, -1], [1, 1, -1, -1], [1, 1, -1, -1]],
      [[1, 1, -1, -1], [1, 1, -1, -1], [1, 1, -1, -1]],
      [[1, 1, -1, -1], [1, 1, -1, -1], [1, 1, -1, -1]],
    ], targets: [-999, -999, -999, 4, 5, 6], dispatches: [[], [], [], [4], [5], [6]],
  });
});

function room(x, y) {
  const map = mapsJson.maps.find(m => m.id === 32);
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions: { [map.imageId]: { w: 240, h: 176 } } });
  session.enterMap(32);
  session.endEventToIdle(); // Isolate input after the entry fade; keep C0's real zones/sprites.
  session.setCursorPos(x, y); session.refreshNativeCursorContact();
  return session;
}

function confirm(session) {
  const input = session.nativeCursorInput;
  const owner = { session, request: 7, mapId: session.snapshot().mapId, input };
  const calls = [], actualInspect = session.inspect.bind(session);
  session.inspect = id => { calls.push(id); return actualInspect(id); };
  const noop = () => {};
  const c = createRop1HostContext({ session, nativeCursorOwner: owner,
    currentNativeCursorOwner: () => owner,
    gate: { generation: 7, issue: () => 7, current: () => 7, isCurrent: token => token === 7 },
    request: 7, maps: session.mapsById, sprites,
    armedUseSlot: null, useCursorArmed: false,
    nativeMenu: { isOpen: () => false },
    consumeEntryEffects: noop, dialogueKeyOf: () => null, lastSnap: session.snapshot(),
    lastDialogueKey: null, syncPlacedBank: noop, ensureTrack: noop, trackKeyFor: () => null,
    lastPanelSig: null, syncChrome: noop,
  });
  input.pressOk('examine', 4);
  for (let frame = 0; frame < 4; frame++) {
    assert.equal(c.finishNativeCursorPaint({ owner, motion: { ...input.confirmation } }, 7), frame === 3);
  }
  return calls;
}

for (const [index, point, control, event] of [
  [3, [30, 120], [10, 110], 4], [4, [70, 92], [60, 65], 5], [5, [90, 75], [85, 55], 6],
]) test(`Approved ROP1-B17 (S05-04): room32 sprite${index} with negative size does not block zone${event - 4}`, () => {
  const roomPoint = room(...point);
  // Approved ROP1-B17 (S05-04): APK hits sprite with -1x-1 size; port ignores nonpositive sizes and hits the zone.
  assert.deepEqual(roomPoint.nativeCursorInput.contact.hit, { kind: 'zone', index: event - 4, eventId: event });
  const def = sprites.get(`os/_SPR_ANI_${91 + index}`);
  for (let motion = 0; motion < def.parsed.sequences.length; motion++) {
    const rect = nativeSequenceCollisionRect(def, 0, 0, motion);
    assert.equal(rect.w, -1); assert.equal(rect.h, -1);
  }
  assert.deepEqual(confirm(roomPoint), [event]);
  const active = room(...control);
  assert.deepEqual(active.nativeCursorInput.contact.hit, { kind: 'zone', index: event - 4, eventId: event });
  assert.deepEqual(confirm(active), [event]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
