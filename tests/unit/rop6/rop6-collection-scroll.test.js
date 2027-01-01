// Pack-6 Collection scrolling: list drag, scrollbar track and mouse wheel
// for the Hub Collection and the Pause Collection lanes, wired through the
// real frame-input pointer routers. Screens are real
// mountRoP6CollectionScreen instances over a minimal form-21 model
// (10 trophy rows x 224px over a 621px viewport -> max 1619).
//
// Run: node --test tests/unit/rop6/rop6-collection-scroll.test.js

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  mountRoP6CollectionScreen,
  ROP6_COLLECTION_MODES,
} from '../../../src/packs/rop6/ui/collection.js';
import { createRop6CollectionScrollController } from '../../../src/packs/rop6/host/collection-scroll.js';
import { createRop6FrameInputHost } from '../../../src/packs/rop6/host/frame-input.js';
import { createRop6HostState } from '../../../src/packs/rop6/host/state.js';
import {
  clearRop6EntryModal,
  hasRop6EntryModal,
  openRop6EntryModal,
} from '../../../src/packs/rop6/host/entry-modal.js';

const MAX10 = 10 * 224 - 621; // 1619

function makeScreen({ rowsCount = 10, newRows = [], sw } = {}) {
  const rows = Array.from({ length: rowsCount }, (_, i) => ({ id: i, isNew: newRows.includes(i) }));
  const modes = ROP6_COLLECTION_MODES.map((m, idx) => ({
    ...m,
    subs: [{ sub: 0, cat: m.catBase, rows: idx === 0 ? rows : [] }],
  }));
  const screen = mountRoP6CollectionScreen({ formId: 21 }, { modes }, sw ? { sw } : {});
  return { screen, rows };
}

function makeCanvas() {
  return {
    dataset: {}, width: 1280, height: 768,
    addEventListener() {}, removeEventListener() {},
  };
}

/** Minimal frame-input host `c` driving the controller directly. */
function makeHost(screen, lane = 'hub') {
  const canvas = makeCanvas();
  const hostState = createRop6HostState({});
  if (lane === 'hub') {
    hostState.hub.screen = { kind: 'collection', screen };
  } else {
    hostState.ingame.menu = {};
    hostState.ingame.menuMode = { driver: 'CollectionMenu', screen };
  }
  const c = {
    play: {}, token: 1,
    gate: { isCurrent: () => true },
    guestInputAllowed: () => true,
    mode: lane === 'hub' ? 'mainmenu' : 'play',
    canvas,
    rop6HostState: hostState,
    rop6ToolsHost: { consoleScreen: { view: { showing: false } }, couponScreen: { kind: 'other' } },
    rop6ToDesign: (p) => ({ x: p.x, y: p.y }),
    canvasPoint: (ev) => ({ x: ev.dx, y: ev.dy }),
  };
  c.rop6CollectionScroll = createRop6CollectionScrollController(c);
  return { c, canvas, hostState };
}

function wheelEv(deltaY, deltaMode = 0) {
  const ev = {
    deltaY, deltaMode, prevented: false,
    preventDefault() { ev.prevented = true; },
  };
  return ev;
}

const touchMove = (pointerId, dy) => ({ pointerId, pointerType: 'touch', buttons: 1, dx: 600, dy });

test('hub wheel: deltaMode 0/1/2 scrolls, clamps to 0..max and publishes the window', () => {
  const { screen } = makeScreen();
  const { c, canvas } = makeHost(screen);
  const ctl = c.rop6CollectionScroll;

  const e1 = wheelEv(100);
  assert.equal(ctl.wheel(e1), true);
  assert.equal(e1.prevented, true);
  assert.equal(screen.state.scroll, 100);
  assert.equal(canvas.dataset.rop6CollectionScroll, `100/${MAX10}:0-3`);
  assert.equal(canvas.dataset.rop6Fire, 'wheel:collection:100');

  assert.equal(ctl.wheel(wheelEv(-40)), true);
  assert.equal(screen.state.scroll, 60);

  assert.equal(ctl.wheel(wheelEv(2, 1)), true); // lines: 2 * 32
  assert.equal(screen.state.scroll, 124);

  assert.equal(ctl.wheel(wheelEv(1, 2)), true); // pages: 1 * 480
  assert.equal(screen.state.scroll, 604);

  assert.equal(ctl.wheel(wheelEv(10 ** 6)), true);
  assert.equal(screen.state.scroll, MAX10);
  assert.equal(canvas.dataset.rop6CollectionScroll, `${MAX10}/${MAX10}:7-9`);

  assert.equal(ctl.wheel(wheelEv(-(10 ** 6))), true);
  assert.equal(screen.state.scroll, 0);

  assert.equal(ctl.wheel(wheelEv(0)), false);
  assert.equal(ctl.wheel({ deltaY: undefined }), false);
  assert.equal(ctl.wheel({ deltaY: Number.NaN }), false);
  assert.equal(screen.state.scroll, 0);
});

test('hub list drag: >8px drags 1:1 (finger up scrolls down) and consumes the release', () => {
  const { screen } = makeScreen();
  const { c, canvas } = makeHost(screen);
  const ctl = c.rop6CollectionScroll;

  assert.equal(ctl.down({ x: 600, y: 400 }, { pointerId: 7 }), false, 'list press itself routes as a tap');
  assert.equal(ctl.move(touchMove(7, 395)), false, '5px stays inside the slop');
  assert.equal(screen.state.scroll, 0);
  assert.equal(ctl.move(touchMove(7, 300)), true);
  assert.equal(screen.state.scroll, 100);
  assert.equal(canvas.dataset.rop6CollectionScroll, `100/${MAX10}:0-3`);
  assert.equal(ctl.move(touchMove(7, 280)), true);
  assert.equal(screen.state.scroll, 120);
  assert.equal(ctl.up({ pointerId: 99 }), false, 'a foreign release never consumes');
  assert.equal(ctl.up({ pointerId: 7 }), true, 'the drag release is consumed');
  assert.equal(canvas.dataset.rop6Fire, 'scroll:collection:120');
  assert.equal(ctl.up({ pointerId: 7 }), false, 'the latch is spent');
});

test('hub short tap: <=8px never scrolls and the release passes through', () => {
  const { screen } = makeScreen();
  const { c } = makeHost(screen);
  const ctl = c.rop6CollectionScroll;
  ctl.down({ x: 600, y: 400 }, { pointerId: 8 });
  assert.equal(ctl.move(touchMove(8, 394)), false);
  assert.equal(screen.state.scroll, 0);
  assert.equal(ctl.up({ pointerId: 8 }), false);
});

test('hub scrollbar: track press jumps proportionally and drag spans 0..max', () => {
  const { screen } = makeScreen();
  const { c, canvas } = makeHost(screen);
  const ctl = c.rop6CollectionScroll;
  // thumbH = round(532*621/2240) = 147, span = 385; y=406 is the exact mid.
  assert.equal(ctl.down({ x: 1245, y: 140 }, { pointerId: 3 }), true);
  assert.equal(screen.state.scroll, 0);
  assert.equal(canvas.dataset.rop6CollectionScroll, `0/${MAX10}:0-2`);
  assert.equal(ctl.move({ pointerId: 3, pointerType: 'touch', buttons: 1, dx: 1245, dy: 672 }), true);
  assert.equal(screen.state.scroll, MAX10);
  assert.equal(ctl.move({ pointerId: 3, pointerType: 'touch', buttons: 1, dx: 1245, dy: 406 }), true);
  assert.equal(screen.state.scroll, 810, 'mid-track maps to half of max (round(1619/2))');
  assert.equal(ctl.up({ pointerId: 3 }), true);
  assert.equal(canvas.dataset.rop6Fire, 'scroll:collection:810');
});

test('scrollbar press with no scroll range falls back to a plain list latch', () => {
  const { screen } = makeScreen({ rowsCount: 0 });
  const { c } = makeHost(screen);
  assert.equal(screen.window().max, 0);
  assert.equal(c.rop6CollectionScroll.down({ x: 1245, y: 300 }, { pointerId: 4 }), false);
});

test('pause collection: wheel, list drag, short tap and scrollbar all work in play mode', () => {
  const { screen } = makeScreen();
  const { c, canvas } = makeHost(screen, 'play');
  const ctl = c.rop6CollectionScroll;

  assert.equal(ctl.wheel(wheelEv(100)), true);
  assert.equal(screen.state.scroll, 100);
  assert.equal(canvas.dataset.rop6Fire, 'wheel:collection:100');

  ctl.down({ x: 600, y: 400 }, { pointerId: 11 });
  assert.equal(ctl.move(touchMove(11, 350)), true);
  assert.equal(screen.state.scroll, 150);
  assert.equal(ctl.up({ pointerId: 11 }), true, 'release consumed: rop6PpMenuTapAt must not run');

  ctl.down({ x: 600, y: 400 }, { pointerId: 12 });
  assert.equal(ctl.move(touchMove(12, 396)), false);
  assert.equal(ctl.up({ pointerId: 12 }), false, 'short tap passes through to the menu tap');

  assert.equal(ctl.down({ x: 1245, y: 672 }, { pointerId: 13 }), true);
  assert.equal(screen.state.scroll, MAX10);
  assert.equal(ctl.up({ pointerId: 13 }), true);
});

test('releaseNew fires for rows leaving the window; a missing sw writer never throws', () => {
  const writes = [];
  const { screen, rows } = makeScreen({
    newRows: [0, 1],
    sw: { setNewread: (id, v) => writes.push([id, v]) },
  });
  const { c } = makeHost(screen);
  assert.equal(c.rop6CollectionScroll.wheel(wheelEv(224)), true);
  assert.deepEqual(writes, [[0, 2]]);
  assert.equal(rows[0].isNew, false);
  assert.equal(rows[1].isNew, true, 'row 1 is still visible at scroll 224');

  const bare = makeScreen({ newRows: [0, 1] });
  const bareHost = makeHost(bare.screen);
  assert.doesNotThrow(() => bareHost.c.rop6CollectionScroll.wheel(wheelEv(224)));
  assert.equal(bare.screen.state.scroll, 224);

  const throwing = makeScreen({ newRows: [0] });
  throwing.screen.releaseNew = () => { throw new Error('host refused'); };
  const throwingHost = makeHost(throwing.screen);
  assert.doesNotThrow(() => throwingHost.c.rop6CollectionScroll.wheel(wheelEv(224)));
  assert.equal(throwing.screen.state.scroll, 224);
});

test('gating: popup, backlog, console, recommend, artOpen and dead play all block scrolling', () => {
  const { screen } = makeScreen();
  const { c, hostState } = makeHost(screen);
  const ctl = c.rop6CollectionScroll;

  hostState.overlays.popup = {};
  assert.equal(ctl.wheel(wheelEv(50)), false);
  assert.equal(ctl.down({ x: 600, y: 400 }, { pointerId: 1 }), false);
  hostState.overlays.popup = null;

  hostState.overlays.backlog.screen = {};
  assert.equal(ctl.wheel(wheelEv(50)), false);
  hostState.overlays.backlog.screen = null;

  c.rop6ToolsHost.consoleScreen.view.showing = true;
  assert.equal(ctl.wheel(wheelEv(50)), false);
  c.rop6ToolsHost.consoleScreen.view.showing = false;

  c.rop6ToolsHost.couponScreen.kind = 'recommend';
  assert.equal(ctl.wheel(wheelEv(50)), false);
  c.rop6ToolsHost.couponScreen.kind = 'other';

  screen.state.artOpen = { set: 1, cut: 0, age: 0 };
  assert.equal(ctl.wheel(wheelEv(50)), false);
  assert.equal(ctl.down({ x: 600, y: 400 }, { pointerId: 1 }), false);
  screen.state.artOpen = null;

  const play = c.play;
  c.play = null;
  assert.equal(ctl.wheel(wheelEv(50)), false);
  c.play = play;

  assert.equal(screen.state.scroll, 0);
  assert.equal(ctl.wheel(wheelEv(50)), true, 'scrolling works again once every gate clears');
  assert.equal(screen.state.scroll, 50);
});

test('gating: an active entry modal blocks scrolling until it clears', () => {
  const stride = 20;
  const bytes = new Uint8Array(stride * 41);
  const view = new DataView(bytes.buffer);
  const base = 27 * stride; // collection lane row (SET_08 row 27, switch 25)
  for (let i = 0; i < 8; i += 1) view.setInt16(base + i * 2, -1, true);
  view.setInt16(base, 508, true);
  view.setInt16(base + 2, 1, true);
  view.setInt32(base + 0x10, 25, true);
  const tables = { sheets: { SET_08: { count: 41, stride, rows: bytes } } };

  const { screen } = makeScreen();
  const { c, canvas, hostState } = makeHost(screen);
  const play = { gameSwitch: () => ({ getSwitchTutorial: () => 0 }) };
  assert.equal(openRop6EntryModal(hostState, canvas, tables, play, 'collection', hostState.hub.screen), true);
  assert.equal(hasRop6EntryModal(hostState), true);
  assert.equal(c.rop6CollectionScroll.wheel(wheelEv(50)), false);
  assert.equal(c.rop6CollectionScroll.down({ x: 600, y: 400 }, { pointerId: 1 }), false);
  assert.equal(screen.state.scroll, 0);

  clearRop6EntryModal(hostState, canvas);
  assert.equal(hasRop6EntryModal(hostState), false);
  assert.equal(c.rop6CollectionScroll.wheel(wheelEv(50)), true);
});

test('mouse move without buttons drops the latch; mid-drag screen switch drops it too', () => {
  const { screen } = makeScreen();
  const { c, hostState } = makeHost(screen);
  const ctl = c.rop6CollectionScroll;
  ctl.down({ x: 600, y: 400 }, { pointerId: 21 });
  assert.equal(ctl.move({ pointerId: 21, pointerType: 'mouse', buttons: 0, dx: 600, dy: 200 }), false);
  assert.equal(screen.state.scroll, 0);
  assert.equal(ctl.up({ pointerId: 21 }), false, 'the mouse-up latch was already dropped');

  ctl.down({ x: 600, y: 400 }, { pointerId: 22 });
  hostState.hub.screen = null;
  assert.equal(ctl.move(touchMove(22, 300)), false);
  assert.equal(ctl.up({ pointerId: 22 }), false);
  assert.equal(screen.state.scroll, 0);
});

/** Real createRop6FrameInputHost over a minimal stub host, one lane at a time. */
function makeFactoryRig(lane) {
  const { screen } = makeScreen();
  const canvas = makeCanvas();
  const hostState = createRop6HostState({});
  if (lane === 'hub') hostState.hub.screen = { kind: 'collection', screen };
  else {
    hostState.ingame.menu = {};
    hostState.ingame.menuMode = { driver: 'CollectionMenu', screen };
  }
  const calls = { hubTap: [], menuTap: [] };
  let mode = lane === 'hub' ? 'mainmenu' : 'play';
  const deps = {
    canvas, ctx2d: null,
    gate: { isCurrent: () => true }, token: 1,
    guestInputAllowed: () => true,
    getPlay: () => ({ waits: () => [] }), setPlay() {},
    getMode: () => mode, setMode: (v) => { mode = v; },
    getTitleHosts: () => null, getTkRun: () => 0, setTkRun() {},
    canvasPoint: (ev) => ({ x: ev.dx, y: ev.dy }),
    rop6ToDesign: (p) => ({ x: p.x, y: p.y }),
    rop6HostState: hostState,
    rop6ToolsHost: { consoleScreen: { view: { showing: false } }, couponScreen: null },
    rop6TheaterHost: { isDown: () => false, clearDown() {}, markDown() {} },
    rop6ScratchCtrl: { isActive: () => false, clear() {} },
    rop6OverlayTap: () => false,
    rop6HubTap: (x, y) => { calls.hubTap.push([x, y]); return { button: 'rec' }; },
    rop6TmTap: () => ({}), rop6TmAudio() {}, rop6RecommendTap: () => ({}),
    rop6PpMenuTapAt: (x, y) => { calls.menuTap.push([x, y]); },
    rop6PpTakeTrail: () => null,
    rop6QtKinds: new Set(), rop6QtLiveKind: () => null, rop6QtDesign: (p) => p,
    requestAnimationFrame: () => 1,
  };
  return { fi: createRop6FrameInputHost(deps), screen, canvas, calls };
}

test('factory wiring (hub): drag scrolls and suppresses rop6HubTap; tap and wheel pass through', () => {
  const { fi, screen, canvas, calls } = makeFactoryRig('hub');
  assert.equal(typeof fi.onWheel, 'function');

  fi.onPointerDown({ pointerId: 5, dx: 600, dy: 400 });
  fi.onPointerMove({ pointerId: 5, pointerType: 'touch', buttons: 1, dx: 600, dy: 300 });
  assert.equal(screen.state.scroll, 100, 'collection move runs before the theater gate');
  fi.onPointerUp({ pointerId: 5, dx: 600, dy: 300 });
  assert.deepEqual(calls.hubTap, []);
  assert.equal(canvas.dataset.rop6Fire, 'scroll:collection:100');

  fi.onPointerDown({ pointerId: 6, dx: 600, dy: 400 });
  fi.onPointerUp({ pointerId: 6, dx: 600, dy: 400 });
  assert.deepEqual(calls.hubTap, [[600, 400]], 'a plain tap still reaches rop6HubTap');

  const ev = wheelEv(32);
  fi.onWheel(ev);
  assert.equal(ev.prevented, true);
  assert.equal(screen.state.scroll, 132);

  fi.onPointerDown({ pointerId: 7, dx: 600, dy: 400 });
  fi.onPointerMove({ pointerId: 7, pointerType: 'touch', buttons: 1, dx: 600, dy: 300 });
  fi.onPointerCancel({ pointerId: 7 });
  fi.onPointerUp({ pointerId: 7, dx: 600, dy: 300 });
  assert.deepEqual(calls.hubTap, [[600, 400], [600, 300]], 'a cancelled drag no longer suppresses the tap');
});

test('factory wiring (pause): drag scrolls and suppresses rop6PpMenuTapAt; tap passes through', () => {
  const { fi, screen, calls } = makeFactoryRig('play');
  fi.onPointerDown({ pointerId: 8, dx: 600, dy: 400 });
  fi.onPointerMove({ pointerId: 8, pointerType: 'touch', buttons: 1, dx: 600, dy: 300 });
  assert.equal(screen.state.scroll, 100);
  fi.onPointerUp({ pointerId: 8, dx: 600, dy: 300 });
  assert.deepEqual(calls.menuTap, []);

  fi.onPointerDown({ pointerId: 9, dx: 600, dy: 400 });
  fi.onPointerUp({ pointerId: 9, dx: 600, dy: 400 });
  assert.deepEqual(calls.menuTap, [[600, 400]], 'a plain tap still reaches rop6PpMenuTapAt');
});

test('source wiring: wheel listener, teardown removal, shell state and claim clips', () => {
  const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
  const frameSrc = read('../../../src/packs/rop6/host/frame-input.js');
  const made = frameSrc.indexOf('c.rop6CollectionScroll = createRop6CollectionScrollController(c);');
  const installDown = frameSrc.indexOf('installPointerDown(c);');
  assert.ok(made !== -1 && installDown !== -1 && made < installDown, 'controller exists before the pointer handlers install');
  assert.ok(frameSrc.split("removeEventListener('wheel', c.onWheel)").length - 1 >= 2, 'wheel removal in both stale gates');
  assert.match(frameSrc, /onWheel: c\.onWheel,/);
  assert.match(frameSrc, /if \(c\.rop6CollectionScroll\?\.\move\(ev\)\) return;/);

  const indexSrc = read('../../../src/packs/rop6/index.js');
  assert.match(indexSrc, /canvas\.addEventListener\('wheel', onWheel, wheelOpts\)/);
  assert.match(indexSrc, /onWheel: fi\.onWheel/);

  const stackSrc = read('../../../src/packs/rop6/host/stack.js');
  assert.match(stackSrc, /scroll: c\.hostState\.hub\.screen\.screen\.state\.scroll/);
  assert.match(stackSrc, /max: c\.hostState\.hub\.screen\.screen\.window\(\)\.max/);

  const overlaySrc = read('../../../src/packs/rop6/render/play-overlay.js');
  const boxAt = overlaySrc.indexOf('const paintQueuedBox');
  const boxEnd = overlaySrc.indexOf('const flushTexts', boxAt);
  const boxSrc = overlaySrc.slice(boxAt, boxEnd);
  const clipAt = boxSrc.indexOf('withRoP6Clip(ctx2d, o.clip ?? null');
  assert.ok(clipAt !== -1 && clipAt < boxSrc.indexOf('ctx2d.fillRect(bx.x'), 'hub claim box paints inside the row clip');

  const ingameSrc = read('../../../src/packs/rop6/host/ingame-menus.js');
  const colAt = ingameSrc.indexOf('const rop6VpfModeCollectionPaint');
  const colEnd = ingameSrc.indexOf('Object.assign(c, { rop6VpfModeCollectionPaint })', colAt);
  const colSrc = ingameSrc.slice(colAt, colEnd);
  const scaledAt = colSrc.indexOf('rop6VpfWithScaledClip(ctx2d, oo.clip, sx, sy');
  assert.ok(scaledAt !== -1 && scaledAt < colSrc.indexOf('ctx2d.fillRect(bx.x'), 'pause claim box paints inside the scaled row clip');
});
