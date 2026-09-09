import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';
import { inputBrowser } from './helpers/rop1-s22-browser.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

// FixedRenderGeometry constructor DEX0x3c662..0x3c692 and touchX/Y
// 0x3c516..0x3c594 round each float operation, truncate, then clamp.
// OptionMenu_checkTouchPoint0x5a85c..0x5a8b0 uses the inclusive zone
// x67..177,y118..133 through MainFrame_isPointInZone0x4db3c.
test('S08-R3-03 APK float projection excludes x66 and accepts the adjacent x67 options point', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s08-menu-projection-native.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.deepEqual(native.cases.map(row => row.point),
    [[66, 118], [67, 118], [0, 0], [239, 399], [109, 391], [66, 118]]);
  assert.deepEqual(native.optionsKeys, [[], [-4]]);
  for (const row of native.cases) for (const dpr of [1, 1.25, 2]) {
    const geometry = rop1DisplayGeometry(row.width, row.height);
    const rect = { left: 17.25, top: 8.5, width: row.width / dpr, height: row.height / dpr };
    const event = { clientX: rect.left + row.physical[0] / dpr, clientY: rect.top + row.physical[1] / dpr };
    // Approved ROP1-B87: the APK's float32 chain lands on (109,391) at
    // 288x600; the port's double input keeps the exact x=110 boundary.
    // S22-01: the shared margin is the truncated integer 59, so y is 392.
    // S22-01 review: fused bridge drawX at 640x960 is 31 (DEX float 32), so
    // physical 191.9000064 projects to x67 from the shared origin.
    const shared = row.width === 640 && row.height === 960 && row.point[0] === 66
      ? { x: 67, y: row.point[1] } : null;
    const want = row.point[0] === 109 && row.point[1] === 391
      ? { x: 110, y: 392 } : shared ?? { x: row.point[0], y: row.point[1] };
    assert.deepEqual(rop1DisplayPoint(event, geometry, rect, dpr), want);
  }
});

test('S08-R3-03 production secondary mounts inject the live eventLogicalPoint adapter for pack1 only', () => {
  for (const pack of [1, 2]) for (const kind of ['options', 'quit', 'help']) {
    const { doc, layer } = menuDocument();
    let actions;
    const mount = (_doc, _layer, _state, value) => { actions = value; return {}; };
    const c = vm.createContext({ GAME_PACK: { id: pack }, document: doc,
      secondary: { kind, leaf: {}, owner: {} }, secondaryMount: null, secondaryMountSig: null,
      ensureSecondaryLayer: () => layer, secondarySignature: () => kind,
      mountOptionsMenu: mount, mountQuitMenu: mount, mountHelpMenu: mount, quitRowLabels: () => [],
      canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 576, height: 960 }),
        rop1DisplayPoint: () => ({ x: 66, y: 118 }) },
    });
    loadFunctions(c, ['syncSecondaryLayer', 'eventLogicalPoint']);
    c.syncSecondaryLayer();
    if (pack !== 1) { assert.equal(actions.pointForEvent, undefined); continue; }
    assert.deepEqual(actions.pointForEvent({}), { x: 66, y: 118 });
    c.canvas.rop1DisplayPoint = () => ({ x: 67, y: 118 });
    assert.deepEqual(actions.pointForEvent({}), { x: 67, y: 118 }, 'adapter is read on DOWN, not captured at mount');
    const captured = { x: 66, y: 118 };
    assert.equal(actions.pointForEvent({ rop1GuestPoint: captured }), captured, 'reuse the host capture projection');
  }
});

test('S08-R3-03 real letterboxed DOM DOWN uses the canvas projection in all five mounts', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 640, height: 960 });
    await page.evaluate(() => new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))));
    const rows = await page.evaluate(async () => {
      const menus = await import('/src/ui/native-secondary-menu.js');
      const acquisition = await import('/src/ui/native-acquisition.js');
      const notebook = await import('/src/ui/native-menu.js');
      const { eventLogicalPoint } = await import('/src/app.js');
      const canvas = globalThis.document.getElementById('game');
      const result = [];
      for (const kind of ['options', 'quit', 'help', 'acquisition', 'overview']) {
        // S22-01 review: fused bridge drawX at 640x960 is 31, so the x67
        // edge is at clientX 191.8; 191.7 stays x66 and 191.9000064 is x67.
        for (const clientX of [191.7, 191.9000064]) {
          const el = globalThis.document.createElement('div');
          Object.assign(el.style, { position: 'absolute', inset: '0' });
          canvas.parentElement.append(el);
          const points = [], keys = [];
          let activations = 0;
          const options = menus.createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame' });
          const actions = { nativePointerPress: true, pressOnPointerDown: true,
            pointForEvent: event => eventLogicalPoint(event),
            onTouch: (x, y) => points.push({ x, y }),
            onPointDown: point => { points.push(point); return true; },
            onAck: () => { activations++; }, onKey: key => keys.push(key),
          };
          let mounted;
          if (kind === 'options') mounted = menus.mountOptionsMenu(globalThis.document, el, options, actions);
          else if (kind === 'quit') mounted = menus.mountQuitMenu(globalThis.document, el, menus.createQuitMenu({}), actions);
          else if (kind === 'help') mounted = menus.mountHelpMenu(globalThis.document, el,
            menus.createHelpMenu({ phase: 'ingame', renderCached: true }), actions);
          else if (kind === 'acquisition') mounted = acquisition.mountNativeAcquisitionLayer(globalThis.document, el,
            acquisition.describeAcquisitionDraw({ itemId: 13 }), actions);
          else {
            const menu = notebook.createNativeMenu(); menu.open(0);
            notebook.mountNativeMenuLayer(globalThis.document, el, menu.snapshot(), {}, null, actions);
          }
          const button = el.querySelector('button');
          const event = { clientX, clientY: 283.3000113, pointerId: 81, pointerType: 'touch',
            isPrimary: true, button: 0, detail: 1, bubbles: true, cancelable: true };
          button.dispatchEvent(new globalThis.PointerEvent('pointerdown', event));
          const pressed = points.map(point => ({ ...point }));
          button.dispatchEvent(new globalThis.PointerEvent('pointerup', event));
          button.dispatchEvent(new globalThis.MouseEvent('click', event));
          const afterClick = points.length;
          button.dispatchEvent(new globalThis.MouseEvent('click', { detail: 0, bubbles: true }));
          result.push({ kind, clientX, projected: canvas.rop1DisplayPoint(event), pressed, afterClick,
            volume: pressed.length ? menus.optionsTouch(options, pressed[0].x, pressed[0].y).state.values[0] : null,
            accessible: kind === 'acquisition' ? activations : kind === 'overview' ? keys.length : points.length - afterClick });
          mounted?.unmount();
          el.remove();
        }
      }
      return result;
    });
    for (const row of rows) {
      const point = { x: row.clientX < 191.8 ? 66 : 67, y: 118 };
      assert.deepEqual(row.projected, point);
      assert.deepEqual(row.pressed, [point], row.kind);
      assert.equal(row.volume, point.x === 66 ? 5 : 0, `${row.kind} Render hit result`);
      assert.equal(row.afterClick, 1, `${row.kind} compatibility click stays inert`);
      assert.equal(row.accessible, 1, `${row.kind} detail0 activation retained`);
    }
    assert.deepEqual(errors, []);
  });
});
