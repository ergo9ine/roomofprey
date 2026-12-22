// Audit #13 (chapter 10, worldmap 7): the live world-map opening used to
// idle-drift (+1,-0.5)/tick forever past tick 45, parking the camera at the
// clamp corner (640,0) so the single destination pin sat at (-488,505) off
// screen, and no real pointer drag ever reached the view (only the wheel
// was wired in the input bridge). These tests pin the settled camera, the
// drag lane through the live pointer pipeline, and tap-vs-drag semantics.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { rop5BuildWorldMapModel } from '../../../src/packs/rop5/host/boot.js';
import { bindRoP5InputBridge } from '../../../src/packs/rop5/host/input-bridge.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import {
  createRoP5WorldMapView,
  rop5WorldMapRows,
  rop5WorldMapDragBegin,
  rop5WorldMapDragEnd,
  rop5WorldMapDragMove,
  rop5WorldMapPointer,
  rop5WorldMapWheel,
  rop5WorldMapTick,
  ROP5_WORLDMAP_OPEN_CAM,
} from '../../../src/packs/rop5/ui/worldmap.js';
import { createRoP5FormRouter } from '../../../src/packs/rop5/ui/router.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiWorldMapForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const SURFACE = Object.freeze({ width: 960, height: 640 });

const loadTables = () => parseRoP5Tables(
  new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/xlsx.png/container.bin'))),
);
const tickN = (view, n) => { for (let i = 0; i < n; i += 1) rop5WorldMapTick(view, { liveStaging: true }); };
const camOf = (view) => ({ camX: view.camX, camY: view.camY });
const pinRowOf = (view, mapNo) => rop5WorldMapRows(view, 960, 640)
  .find((r) => r.kind === 'location' && r.mapNo === mapNo);

/** Chapter-10 worldmap 7: one real destination, pin loc12 (212,565). */
function worldmap7View(extra = {}) {
  const model = rop5BuildWorldMapModel(loadTables(), 7);
  assert.ok(model, 'worldmap 7 model builds');
  return createRoP5WorldMapView({ ...model, ...extra });
}

test('audit13: native opening preserved, then single target settles reachable and stable for thousands of frames', () => {
  const view = worldmap7View();
  const real = view.entries.filter((e) => e.mapNo >= 0);
  assert.equal(real.length, 1, 'worldmap 7 has a single real destination');
  assert.deepEqual({ x: real[0].x, y: real[0].y }, { x: 212, y: 565 }, 'pin is loc12 (212,565)');

  tickN(view, 10);
  assert.deepEqual(camOf(view), { camX: 0, camY: 0 }, 'native hold for the first 10 ticks');

  tickN(view, ROP5_WORLDMAP_OPEN_CAM.ticks - 10);
  assert.deepEqual(camOf(view), { camX: 119, camY: 245 }, 'native glide endpoint at tick 45 preserved');

  tickN(view, 1);
  assert.deepEqual(
    camOf(view),
    { camX: 0, camY: 245 },
    'single target settles centred on its pin, clamped (x clamped to the canvas edge)',
  );
  const row = pinRowOf(view, 85);
  assert.ok(row, 'destination row exists');
  assert.equal(row.screenX, 212, 'pin projects on screen');
  assert.equal(row.screenY, 320, 'pin projects on screen');
  assert.ok(
    row.rect.x >= 0 && row.rect.y >= 0 && row.rect.x + row.rect.w <= 960 && row.rect.y + row.rect.h <= 640,
    `pin hit rect fully on screen (${row.rect.x},${row.rect.y})`,
  );

  const settled = camOf(view);
  tickN(view, 5000);
  assert.deepEqual(camOf(view), settled, 'no idle drift after thousands of idle frames');
  assert.deepEqual(
    camOf(view),
    { camX: 0, camY: 245 },
    'camera never parks at the clamp corner (640,0) again',
  );
});

test('audit13: multi-target opening settles at the clamped native endpoint; legacy non-live tick stays a no-op', () => {
  const view = createRoP5WorldMapView({
    entries: [
      { loc: 1, mapNo: 3, second: -1, unlocked: true, label: 'a' },
      { loc: 6, mapNo: 15, second: -1, unlocked: true, label: 'b' },
    ],
    cursor: 0,
  });
  tickN(view, 45);
  assert.deepEqual(camOf(view), { camX: 119, camY: 245 }, 'native endpoint');
  tickN(view, 5000);
  assert.deepEqual(camOf(view), { camX: 119, camY: 245 }, 'stable at the native endpoint, no drift');

  const legacy = createRoP5WorldMapView({
    entries: [{ loc: 12, mapNo: 85, second: -1, unlocked: true, label: 'x', x: 212, y: 565 }],
    cursor: 0,
  });
  const before = camOf(legacy);
  rop5WorldMapTick(legacy);
  assert.deepEqual(camOf(legacy), before, 'non-live legacy tick never runs the opening');
  assert.equal(legacy.openTick, undefined, 'legacy view gains no opening clock');
});

test('audit13: user pan (drag and wheel) is never overridden after opening and drags clamp at the edges', () => {
  const view = worldmap7View();
  tickN(view, 100);
  assert.deepEqual(camOf(view), { camX: 0, camY: 245 }, 'settled');

  rop5WorldMapPointer(view, { phase: 'down', x: 480, y: 320 });
  const moved = rop5WorldMapPointer(view, { phase: 'move', x: 180, y: 320 });
  assert.equal(moved.moved, true, 'drag past threshold moves');
  assert.deepEqual(camOf(view), { camX: 300, camY: 245 }, 'camera follows the drag');
  tickN(view, 3000);
  assert.deepEqual(camOf(view), { camX: 300, camY: 245 }, 'ticks never pull the camera back after a drag');

  // Drag limits: the camera clamps to [0,640] x [0,960] at both extremes.
  rop5WorldMapPointer(view, { phase: 'down', x: 480, y: 320 });
  rop5WorldMapPointer(view, { phase: 'move', x: -5000, y: -5000 });
  assert.deepEqual(camOf(view), { camX: 640, camY: 960 }, 'drag clamps at the far corner');
  rop5WorldMapPointer(view, { phase: 'move', x: 9000, y: 9000 });
  assert.deepEqual(camOf(view), { camX: 0, camY: 0 }, 'drag clamps at the near corner');
  const end = rop5WorldMapPointer(view, { phase: 'up', x: 9000, y: 9000 });
  assert.equal(end.moved, true, 'release after a long drag is a pan, not a tap');
  assert.equal(view.drag, null, 'drag cleared on release');

  // Wheel pans (and clamps); opening ticks afterwards leave it alone.
  assert.equal(rop5WorldMapWheel(view, { deltaX: 120, deltaY: 60 }), true, 'wheel moves the camera');
  assert.deepEqual(camOf(view), { camX: 120, camY: 60 }, 'wheel pans by its delta');
  tickN(view, 1000);
  assert.deepEqual(camOf(view), { camX: 120, camY: 60 }, 'ticks never override a wheel pan');
  assert.equal(rop5WorldMapWheel(view, { deltaX: -5000, deltaY: -5000 }), true, 'wheel back moves');
  assert.deepEqual(camOf(view), { camX: 0, camY: 0 }, 'wheel clamps at the edges');

  // A drag begun mid-opening ends the opening: no settle snap over it.
  const mid = worldmap7View();
  tickN(mid, 20);
  rop5WorldMapDragBegin(mid, 480, 320);
  rop5WorldMapDragMove(mid, 380, 420);
  const userCam = camOf(mid);
  assert.equal(mid.userPanned, true, 'mid-opening drag marks the user pan');
  tickN(mid, 500);
  assert.deepEqual(camOf(mid), userCam, 'opening never overrides a mid-opening user drag');
});

test('audit13: drag release never taps; sub-threshold tap and live two-tap select/confirm transitions preserved', () => {
  // Legacy single-tap activation.
  const tapView = worldmap7View();
  tickN(tapView, 100);
  const row = pinRowOf(tapView, 85);
  rop5WorldMapDragBegin(tapView, row.screenX, row.screenY);
  const tap = rop5WorldMapDragEnd(tapView, row.screenX + 2, row.screenY + 1);
  assert.equal(tap.moved, false, 'sub-threshold release is a tap');
  assert.ok(
    tap.fx.some((f) => f.type === 'vm-verb' && f.verb === 'resolveWorldMap' && f.args[0] === 85),
    'tap activates the destination through resolveWorldMap',
  );

  // A travelled drag ending over the pin must not select it.
  const dragView = worldmap7View();
  tickN(dragView, 100);
  const row2 = pinRowOf(dragView, 85);
  rop5WorldMapDragBegin(dragView, row2.screenX - 300, row2.screenY);
  assert.equal(rop5WorldMapDragMove(dragView, row2.screenX, row2.screenY).moved, true);
  // camera now puts the pin exactly under the release point
  const row3 = pinRowOf(dragView, 85);
  const dragged = rop5WorldMapDragEnd(dragView, row3.screenX, row3.screenY);
  assert.equal(dragged.moved, true, 'travelled release is a drag');
  assert.equal(dragged.row, null, 'drag release activates nothing');
  assert.ok(!dragged.fx.some((f) => f.type === 'vm-verb'), 'no accidental tap after a drag');
  assert.equal(dragView.selected, -1, 'drag did not select the pin');

  // Live two-tap: first tap selects + pans (state 3), second confirms into
  // the zoom/fade exit (state 4 -> 6), exactly as before.
  const live = worldmap7View({ liveStaging: true });
  tickN(live, 100);
  const liveRow = pinRowOf(live, 85);
  rop5WorldMapDragBegin(live, liveRow.screenX, liveRow.screenY);
  const first = rop5WorldMapDragEnd(live, liveRow.screenX, liveRow.screenY);
  assert.equal(live.state, 3, 'first live tap enters the select-pan state');
  assert.ok(first.fx.some((f) => f.kind === 'worldmap-select-pending'), 'select pending noted');
  rop5WorldMapDragBegin(live, liveRow.screenX, liveRow.screenY);
  const second = rop5WorldMapDragEnd(live, liveRow.screenX, liveRow.screenY);
  assert.equal(live.state, 4, 'second tap enters the exit transition');
  assert.ok(live.exitAnim?.active === true, 'exit animation armed');
  assert.ok(
    second.fx.some((f) => f.type === 'vm-verb' && f.verb === 'resolveWorldMap' && f.args[0] === 85),
    'confirm queues resolveWorldMap',
  );
  tickN(live, 20);
  assert.equal(live.state, 6, 'exit transition completes');
  assert.equal(live.closed, true, 'view closed after the exit transition');
});

test('audit13: offscreen destination is reachable by dragging it on screen, then tappable', () => {
  const view = createRoP5WorldMapView({
    entries: [
      { loc: 1, mapNo: 3, second: -1, unlocked: true, label: 'a' },
      { loc: 6, mapNo: 15, second: -1, unlocked: true, label: 'b' },
    ],
    cursor: 0,
  });
  tickN(view, 100);
  let row = pinRowOf(view, 3);
  assert.ok(row.rect.x >= 960, `destination starts off screen right (${row.rect.x})`);

  rop5WorldMapDragBegin(view, 600, 320);
  rop5WorldMapDragMove(view, 300, 320);
  rop5WorldMapDragEnd(view, 300, 320);
  row = pinRowOf(view, 3);
  assert.ok(
    row.rect.x >= 0 && row.rect.x < 960 && row.rect.y >= 0 && row.rect.y < 640,
    `drag brought the destination on screen (${row.rect.x},${row.rect.y})`,
  );

  rop5WorldMapDragBegin(view, row.screenX, row.screenY);
  const tap = rop5WorldMapDragEnd(view, row.screenX, row.screenY);
  assert.ok(
    tap.fx.some((f) => f.type === 'vm-verb' && f.verb === 'resolveWorldMap' && f.args[0] === 3),
    'revealed destination taps through to its map',
  );
});

test('audit13: live pointer pipeline — drag pans via vmViewOf/vmSetView, moved release swallowed, tap/wheel preserved', async () => {
  const router = createRoP5FormRouter({
    forms: {},
    surface: { width: 960, height: 640 },
    audio: { playUiSound() {}, playAudioEvent() {}, playBgmBySheetId() {} },
  });
  const model = {
    entries: [{ loc: 12, mapNo: 85, second: -1, unlocked: true, label: '오미정의 가게', x: 212, y: 565 }],
    cursor: 0,
  };
  assert.equal(router.vmOpen('worldmap', model).opened, true, 'worldmap opens');
  for (let i = 0; i < 100; i += 1) router.tick();
  assert.deepEqual(camOf(router.vmViewOf('worldmap')), { camX: 0, camY: 245 }, 'settled after opening');

  // Fake boot mirroring the play loop: queued touch records drain into the
  // router lane (rop5PlayRouterHandles) — the real player's down/move/up path.
  const bootCalls = [];
  const boot = {
    touchPress(x, y) { bootCalls.push(['press', x, y]); return router.press(x, y); },
    touchMoved(x, y) { bootCalls.push(['moved', x, y]); return router.move(x, y); },
    touchRelease(x, y) { bootCalls.push(['release', x, y]); return router.release(x, y); },
    touchCancel() { bootCalls.push(['cancel']); return router.cancel(); },
    keyPress: () => ({}),
    formIdOf: () => 35,
    suspendedOf: () => false,
  };

  const listeners = {};
  const canvas = {
    addEventListener(type, handler) { listeners[type] = handler; },
    removeEventListener() {},
    contains: () => true,
    dataset: {},
    style: {},
    clientWidth: 960,
    clientHeight: 640,
    clientLeft: 0,
    clientTop: 0,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 640 }),
    setPointerCapture() {},
  };
  const bridge = bindRoP5InputBridge({
    ports: { input: { subscribe: () => () => {}, isPrimaryButton: () => true } },
    doc: { addEventListener() {}, body: {} },
    canvas,
    designSurface: { width: 960, height: 640 },
    isActive: () => true,
    isHidden: () => false,
    getBoot: () => boot,
    getRouter: () => router,
    isPlayActive: () => true,
    onRouteTitle: () => {},
    repaintTitle: () => {},
    syncRouterDataset: () => {},
    unlockAudio: () => {},
    afterInput: () => {},
    updateIntroHover: () => {},
    clearHover: () => false,
    onTouch: () => {},
    onKey: () => {},
    onEscape: () => false,
  });

  const fire = async (type, x, y, extra = {}) => {
    const handler = listeners[type];
    assert.equal(typeof handler, 'function', `${type} listener registered`);
    handler({
      type, target: canvas, clientX: x, clientY: y,
      pointerId: 7, button: 0, buttons: 1, isPrimary: true, preventDefault() {}, ...extra,
    });
    await Promise.resolve(); // let the bridge dedupe window lapse
  };
  const view = () => router.vmViewOf('worldmap');

  // Ordinary interactivity: a tap on empty map changes nothing.
  await fire('pointerdown', 900, 100);
  await fire('pointerup', 900, 100);
  assert.equal(view().closed, false, 'empty tap keeps the map open');
  assert.deepEqual(router.vmVerbs(), [], 'empty tap queues no verb');
  assert.deepEqual(camOf(view()), { camX: 0, camY: 245 }, 'empty tap does not pan');

  // Wheel still pans (and now sticks).
  listeners.wheel({
    type: 'wheel', target: canvas, clientX: 480, clientY: 320,
    deltaX: 120, deltaY: 0, preventDefault() {},
  });
  assert.deepEqual(camOf(view()), { camX: 120, camY: 245 }, 'wheel pans the live view');
  listeners.wheel({
    type: 'wheel', target: canvas, clientX: 480, clientY: 320,
    deltaX: -120, deltaY: 0, preventDefault() {},
  });
  assert.deepEqual(camOf(view()), { camX: 0, camY: 245 }, 'wheel pans back');

  // Real drag: down/move/up through the canvas pointer pipeline.
  const releasesBefore = bootCalls.filter((c) => c[0] === 'release').length;
  await fire('pointerdown', 480, 320);
  await fire('pointermove', 180, 320);
  assert.deepEqual(camOf(view()), { camX: 300, camY: 245 }, 'pointer drag pans the camera live');
  await fire('pointerup', 180, 320);
  assert.equal(
    bootCalls.filter((c) => c[0] === 'release').length,
    releasesBefore,
    'moved release is swallowed before the boot/router lane (no accidental tap)',
  );
  assert.deepEqual(router.vmVerbs(), [], 'drag queued no destination verb');
  assert.equal(view().selected, -1, 'drag did not select');
  assert.equal(view().drag, null, 'drag cleared after release');
  for (let i = 0; i < 1000; i += 1) router.tick();
  assert.deepEqual(camOf(view()), { camX: 300, camY: 245 }, 'user drag survives thousands of router ticks');

  // Drag back, then a plain tap on the revealed pin still confirms.
  await fire('pointerdown', 180, 320);
  await fire('pointermove', 480, 320);
  await fire('pointerup', 480, 320);
  assert.deepEqual(camOf(view()), { camX: 0, camY: 245 }, 'drag back restores the settled camera');
  const row = pinRowOf(view(), 85);
  await fire('pointerdown', row.screenX, row.screenY);
  await fire('pointerup', row.screenX, row.screenY);
  assert.equal(
    bootCalls.filter((c) => c[0] === 'release').length,
    releasesBefore + 1,
    'tap release forwards to the router lane',
  );
  const verbs = router.vmVerbs();
  assert.ok(
    verbs.some((v) => v.verb === 'resolveWorldMap' && v.args?.[0] === 85),
    'tap on the pin resolves the destination',
  );
  assert.equal(router.stackOf().some((f) => f.screen === 'worldmap'), false, 'worldmap closed after confirmation');
  bridge.dispose();
});

function recordingCtx() {
  const fills = [];
  const texts = [];
  const draws = [];
  const noop = () => {};
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '', globalAlpha: 1,
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop, setTransform: noop,
    beginPath: noop, rect: noop, clip: noop, moveTo: noop, lineTo: noop, closePath: noop,
    fill: noop, stroke: noop, arc: noop, strokeRect: noop, strokeText: noop,
    fillRect(x, y, w, h) { fills.push({ x, y, w, h, style: this.fillStyle }); },
    fillText(text, x, y) { texts.push({ text: String(text), x, y, style: this.fillStyle }); },
    measureText(text) { return { width: Array.from(String(text)).length * 9 }; },
    drawImage(...args) { draws.push(args); },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { ctx, fills, texts, draws };
}

function realSpriteAssets() {
  const spriteDir = path.join(ASSETS5, 'blobs', 'sprite.png');
  const cache = new Map();
  const spriteSet = (setNo) => {
    if (!Number.isInteger(setNo) || setNo < 0) return null;
    if (!cache.has(setNo)) {
      const filePath = path.join(spriteDir, `1_${setNo}.bin`);
      cache.set(setNo, fs.existsSync(filePath)
        ? parseRoP5SpriteSet(new Uint8Array(fs.readFileSync(filePath)), setNo, { allowTrailing: true })
        : null);
    }
    return cache.get(setNo);
  };
  return {
    spriteSet,
    spriteImage: (setNo, idx) => ({ width: 8, height: 8, setNo, idx }),
    imageAt: (setNo, idx) => ({ drawable: { width: 60, height: 60, setNo, idx }, w: 60, h: 60 }),
    imageSize: () => ({ w: 8, height: 8 }),
    measure: () => 8,
  };
}

test('audit13: form 35 paints the settled camera (matching input rows) stably across draws and ticks', () => {
  const view = worldmap7View();
  tickN(view, 500);
  const settled = camOf(view);
  const row = pinRowOf(view, 85);

  const form35 = parseRoP5Form(
    new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'gameui.png', '1_34.bin'))),
    { formIndex: 34 },
  );
  const assets = realSpriteAssets();
  const wm = createCflUiWorldMapForm(form35, {
    surface: SURFACE,
    entries: view.entries,
    cursor: view.cursor,
    camX: view.camX,
    camY: view.camY,
    panned: view.userPanned,
  });
  assert.equal(wm.getState().camX, settled.camX, 'paint camera starts at the settled input camera');
  assert.equal(wm.getState().camY, settled.camY, 'paint camera starts at the settled input camera');

  const drawBackdrop = () => {
    const ops = [];
    drawCflUiForm(recordingCtx().ctx, wm.form, assets, { traceSink: (op) => ops.push(op) });
    return ops.filter((op) => op.kind === 'sprite' && op.setNo === 423 && op.dataIdx === 0);
  };
  const first = drawBackdrop();
  assert.ok(first.length > 0, 'SET_423 backdrop painted');
  const rec = recordingCtx();
  drawCflUiForm(rec.ctx, wm.form, assets, { traceSink: () => {} });
  assert.ok(rec.texts.some((t) => t.text === '오미정의 가게'), 'destination label painted at the settled camera');
  assert.ok(
    row.screenX >= 0 && row.screenX < 960 && row.screenY >= 0 && row.screenY < 640,
    'input row for the same pin is on screen where the form paints it',
  );

  for (let i = 0; i < 2000; i += 1) wm.form.processTick(assets.spriteSet);
  assert.equal(wm.getState().camX, settled.camX, 'form camera stable after thousands of ticks');
  assert.equal(wm.getState().camY, settled.camY, 'form camera stable after thousands of ticks');
  const again = drawBackdrop();
  assert.deepEqual(
    again.map((op) => ({ x: op.x, y: op.y })),
    first.map((op) => ({ x: op.x, y: op.y })),
    'backdrop paints at the identical camera after thousands of ticks',
  );
});
