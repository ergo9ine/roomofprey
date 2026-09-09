import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { createNativeTitleMenu, mountNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { followupBrowser, downWhenIdle } from './helpers/s08-followup-browser.js';

const env = { ...process.env }; delete env.PYTHONPATH;
const native = JSON.parse(execFileSync(process.execPath,
  ['scripts/run-python.mjs', 'tests/helpers/s07-title-projection-native.py'],
  { cwd: new URL('..', import.meta.url), env, encoding: 'utf8', timeout: 60000, windowsHide: true }));

// DEX FixedRenderGeometry.<init>/touchX/touchY0x3c62c/0x3c4f8/0x3c548
// keeps marginY0.5, while ARM64 host0x1a9ec0 truncates drawY to0.
// S22-01: the port shares the truncated margin 0, so the miss/hit edges
// move up one physical pixel (98/99 instead of the APK 99/100).
// MenuFrame_Render0x5208c/0x52190 supplies origin(0,99) to
// MenuFrame_checkTouchPoint0x51eb0 -> Menu_ProcessTouchMenuList0x51c64.
test('S07-R3-02 APK half-pixel margin misses row0 at physical y99 and hits it at y100', () => {
  assert.deepEqual(native.geometry, { width: 240, height: 401, logicalWidth: 240, logicalHeight: 400,
    scale: 1, marginX: 0, marginY: 0.5 });
  assert.deepEqual(native.drawOffset, [0, 0]);
  assert.deepEqual(native.cases, [
    { physical: [120, 99], point: [120, 98], origin: [0, 99], selected: 1, consumed: [-1, -1] },
    { physical: [120, 100], point: [120, 99], origin: [0, 99], selected: 0, consumed: [-1, -1] },
  ]);
});

test('S07-R3-02 production title mount forwards the live pack1 projector and retains other-pack defaults', () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const { doc, layer } = menuDocument();
    const create = doc.createElement;
    doc.createElement = tag => {
      const el = create(tag);
      el.removeEventListener = (type, listener) => {
        el.listeners[type] = (el.listeners[type] ?? []).filter(fn => fn !== listener);
      };
      return el;
    };
    const controller = createNativeTitleMenu({ deferMainMenuTouch: pack === 1 });
    controller.skipTitleGate(); controller.completeTitleDismiss(); controller.pressKey('down');
    assert.equal(controller.state.mainSelected, 1);
    const points = [], touch = controller.touch;
    controller.touch = (x, y) => { points.push({ x, y }); return touch(x, y); };
    let hooks, livePoint = { x: 120, y: 98 }, projections = 0;
    const c = vm.createContext({ GAME_PACK: { id: pack }, document: doc, screen: 'title', titleMenu: controller,
      titleMount: null, titleMountSig: null, lastTitleSuspended: false, lastPanelSig: null,
      rankingOverlay: null, exitOverlay: null, secondary: null,
      ensureTitleLayer: () => layer, nativeTitleDismissOwnsInput: () => false,
      nativeTitleContinueOwnsInput: () => false, unlockAudio() {}, syncChrome() {},
      request: 7, requestTitlePaint() {}, handleTitleIntent() {}, syncTitleDestinationMusic() {},
      canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(),
        rop1DisplayPoint: () => { projections++; return livePoint; } },
      mountNativeTitleMenu: (...args) => { hooks = args[3]; return mountNativeTitleMenu(...args); },
    });
    // Execute the actual app.js mount, including its owner/suspension checks.
    loadFunctions(c, ['syncTitleLayer', 'titleSignature', 'eventLogicalPoint']);
    c.syncTitleLayer();
    assert.ok(c.titleMount);
    assert.equal(hooks.nativePointerPress, pack === 1);
    const stage = c.titleMount.element;
    const event = { clientX: 120, clientY: 99, pointerId: 71, button: 0, detail: 1 };
    const button = () => stage.querySelector('[data-control="main-0"]');
    if (pack === 1) {
      assert.equal(typeof hooks.pointForEvent, 'function');
      stage.fire('pointerdown', event);
      assert.deepEqual(points, [{ x: 120, y: 98 }]);
      controller.commitPaint({ ...controller.paintIdentity(), view: 'main' });
      assert.equal(controller.state.mainSelected, 1);
      button().fire('pointerup', event); button().fire('click', event);
      assert.equal(points.length, 1, 'release/compatibility click never replaces the DOWN point');
      livePoint = { x: 120, y: 99 };
      stage.fire('pointerdown', { ...event, pointerId: 72 });
      controller.commitPaint({ ...controller.paintIdentity(), view: 'main' });
      assert.deepEqual(points, [{ x: 120, y: 98 }, { x: 120, y: 99 }]);
      assert.equal(controller.state.mainSelected, 0);
      assert.equal(projections, 2, 'each DOWN reads the current host adapter');
      c.secondary = { phase: 'nogame' };
      stage.fire('pointerdown', event);
      assert.equal(projections, 2, 'the underlying title is suspended by its secondary owner');
      c.secondary = null; c.titleMenu = {};
      stage.fire('pointerdown', event);
      assert.equal(projections, 2, 'a stale title mount cannot project input');
    } else {
      assert.equal(hooks.pointForEvent, undefined);
      button().fire('click', { detail: 0 });
      assert.equal(controller.state.mainSelected, 0, `pack${pack} retains semantic activation`);
      assert.equal(projections, 0);
    }
    c.titleMount.unmount();
  }
});

test('S07-R3-02 real production main-0 DOWN at 240x401 preserves the APK Options selection', async () => {
  await followupBrowser(async (page, errors) => {
    // TitleFrame_KeyPressed 0x5e1f8 cmp r3,#9 / 0x5e200 bgt 0x5e208 /
    // 0x5e204 pop: every delivered key is ignored while the MainFrame
    // counter is signed <= 9. The mounted stage publishes that gate as
    // data-title-gate. screen==='title' plus a fixed delay does not
    // prove the counter has passed 9, so '5' (keyForEvent ok) is a no-op
    // and the main view never appears.
    await page.waitForFunction(() => globalThis.document
      .querySelector('[data-native-title-menu="stage"]')
      ?.getAttribute('data-title-gate') === 'open');
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.s08Menus.state().title?.view === 'main');
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => globalThis.s08Menus.state().title?.mainSelected === 1);
    await page.waitForLoadState('networkidle');
    for (const [i, row] of native.cases.entries()) {
      // S22-01: click half a physical pixel above the APK edge to keep the
      // same logical point/expected selection (98/99 instead of 99/100)
      // while staying on the row button's hit area.
      const click = [row.physical[0], row.physical[1] - 0.5];
      const pressed = await downWhenIdle(page, ...click, 71 + i);
      assert.equal(pressed.control, 'main-0', 'the real DOM hit target is the first main row');
      assert.deepEqual(pressed.point, { x: row.point[0], y: row.point[1] });
      assert.equal(pressed.state.title.mainSelected, 1, 'DOWN queues until the scheduled Render');
      await page.waitForFunction(revision => !globalThis.s08Menus.state().busy
        && globalThis.s08Menus.state().title.revision > revision, pressed.state.title.revision);
      const rendered = await page.evaluate(() => globalThis.s08Menus.state());
      assert.equal(rendered.title.mainSelected, row.selected);
      assert.equal(rendered.title.view, 'main');
      assert.equal(rendered.halt, null);
      await page.evaluate(({ physical, id }) => globalThis.s08Menus.release(...physical, id),
        { physical: click, id: 71 + i });
      await page.waitForFunction(revision => globalThis.s08Menus.state().title.revision > revision,
        rendered.title.revision);
      const released = await page.evaluate(() => globalThis.s08Menus.state());
      assert.equal(released.title.mainSelected, row.selected, 'compatibility click stays inert');
      assert.equal(released.title.view, 'main');
      assert.equal(released.secondary, null);
    }
    assert.deepEqual(errors, []);
  }, { width: 240, height: 401 });
});
