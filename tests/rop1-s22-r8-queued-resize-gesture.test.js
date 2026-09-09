/** S22-R8-02: a resize touch-up queued behind a busy frame must not close or
 * erase a newer touch gesture when that frame finishes.
 *
 * APK ground truth (classes.dex + libroomofprey1.arm32):
 * - GameSurface.onSizeChanged (DEX code_item 0x3d070 pc 0x03) calls
 *   GameSurface.cancelActiveTouches (DEX code_item 0x3cad0) on the UI thread:
 *   pc 0x1f invokes queueTouch(20, x, y, id) per active id, pc 0x25 clears
 *   activeTouches, and pc 0x28 sets acceptingGesture = false immediately.
 * - GameSurface.onTouchEvent (DEX code_item 0x3c878): pc 0x26..0x2b ACTION_DOWN
 *   runs cancelActiveTouches and sets acceptingGesture = true; pc 0x2e..0x32
 *   drops non-DOWN events while acceptingGesture is false; pc 0x67..0xa4
 *   admits up to two pointers into activeTouches and queues touch19/20/21.
 * - GameSurface.lambda$queueTouch$3 (DEX code_item 0x3cef8 pc 0x00..0x0d)
 *   checks started/failed/guestPaused and calls NativeBridge.touch; it never
 *   reads or mutates activeTouches or acceptingGesture on the GL drain.
 * - MenuFrame_checkTouchPoint (0x51eb0) -> Menu_ProcessTouchMenuList (0x51c64)
 *   tests the five main-menu rows at y = 99 + 37 * i, height = 30: first touch
 *   at (120, 200) selects row 2, and a second finger at (125, 275) after that
 *   point is consumed selects row 4 (0 -> 2 -> 4).
 * - MainFrame_setTouchReleaseTime (0x4e0c8) -> MiniGame_KeyReleased (0x53f20)
 *   releases an active ID1 hold on touch20 (UP).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createGestureGate } from '../src/ui/gesture-gate.js';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { loadManifest, groupChildren } from '../src/resources/assets.js';
import { appBrowser } from './helpers/s21-app-browser.js';
import { hostContext, loadFunctions } from './helpers/host-input-source.js';

const menuProbe = `
globalThis.s22 = {
  evictRmmCache: () => {
    const srcs = groupChildren(manifest, 's/RMM').map(i => i.src);
    for (const key of renderer.cache.keys()) {
      if (srcs.some(src => key.startsWith(src))) renderer.cache.delete(key);
    }
  },
  state: () => ({
    screen,
    view: titleMenu?.state?.view ?? null,
    mainSelected: titleMenu?.state?.mainSelected ?? null,
    accepting: pack1Gesture?.accepting ?? null,
    trackedIds: pack1Gesture?.trackedIds ?? [],
    busy: pack1FrameDelivery?.busy ?? false,
    bgmKey: audioOwner?.snapshot?.()?.bgmKey ?? null,
    bgmOk: audioOwner?.snapshot?.()?.ok ?? false,
    halt: !!halt,
  }),
};`;

async function canvasPointForLogical(page, lx, ly) {
  return page.evaluate(({ x, y }) => {
    const r = globalThis.document.getElementById('game').getBoundingClientRect();
    return {
      clientX: r.left + r.width * ((x + 0.5) / 240),
      clientY: r.top + r.height * ((y + 0.5) / 400),
    };
  }, { x: lx, y: ly });
}

test('S22-R8-02: shipped title-to-main busy callback keeps a fresh touch gesture open across a queued resize release', async t => {
  const h = await appBrowser(t, { extraProbe: menuProbe });
  const { page } = h;
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForFunction(() => globalThis.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });

  // Advance startup splash through normal ticks until the title owner is live.
  let boot;
  do {
    await h.pump(1);
    boot = await page.evaluate(() => globalThis.s22.state());
    assert.equal(boot.halt, false);
  } while (boot.screen === 'splash');
  assert.equal(boot.screen, 'title');
  assert.equal(boot.view, 'title');

  // Open TitleFrame's >9 frame input gate (TitleFrame_KeyPressed 0x5e1e8).
  await h.pump(12);

  // Approved ROP1-B109 (S16-03, round 9) keeps live BG08 playing across title
  // dismissal without reloading _S_BG_08.ogg; LoadFrame_Process case 4 (0x4d768 ->
  // MenuFrame_Initialize 0x521fc -> SS_LoadSprite 0x5dacc at 0x52234) decodes
  // s/RMM main-menu sprites synchronously on this transition. S07-V01 preloads
  // those sprites at boot (preflightStartupMainSprites), so evict the cached
  // children here to recreate the cold state, and hold those shipped responses
  // below so the real loader4 callback stays busy. The title finger stays held
  // into that busy window: native nativeLoop 0x6533c / nativeKeyHandleEvent
  // 0x653d4 share midas_mutex, so the queued touch waits and then reaches
  // MenuFrame_checkTouchPoint 0x51eb0 after frame 0 (S07-V01 base release
  // runs before pack1FrameDelivery.finish drains the queue).
  const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8')));
  const rmmPaths = new Set(groupChildren(manifest, 's/RMM').map(img => img.src));
  const titleReady = await page.evaluate(() => globalThis.s22.state());
  assert.equal(titleReady.bgmKey, 'bgm:8');
  assert.equal(titleReady.bgmOk, true);
  await page.evaluate(() => { globalThis.s22.evictRmmCache(); });

  let releaseAssets;
  const assetsGate = new Promise(resolve => { releaseAssets = resolve; });
  t.after(() => releaseAssets());
  let heldRequests = 0;
  const heldPaths = [];
  await page.route('**/assets/**', async route => {
    heldRequests++;
    heldPaths.push(new URL(route.request().url()).pathname);
    await assetsGate;
    await route.fallback();
  });

  // Touch the title (id=3) and keep the finger held into the busy loader4 frame.
  const titlePt = await canvasPointForLogical(page, 120, 200);
  await page.evaluate(pt => {
    globalThis.document.getElementById('game').dispatchEvent(new globalThis.PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 3, pointerType: 'touch', isPrimary: true,
      clientX: pt.clientX, clientY: pt.clientY, button: 0, buttons: 1,
    }));
  }, titlePt);

  // Pump one tick: processNativeTitleDismiss transitions to main and awaits cold menu assets.
  await page.evaluate(() => globalThis.s21App.pump());
  await page.waitForFunction(
    () => globalThis.s22.state().busy === true && globalThis.s22.state().view === 'main',
    undefined,
    { polling: 10 },
  );
  for (let i = 0; i < 50 && heldRequests === 0; i++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.ok(heldRequests > 0, 'the real title-to-main callback is awaiting shipped assets');
  assert.equal(
    heldPaths.some(path => path.includes('_S_BG_08.ogg')),
    false,
    'Approved ROP1-B109 (S16-03) keeps live BG08 without reloading _S_BG_08.ogg',
  );
  assert.ok(
    heldPaths.every(path => rmmPaths.has(path)),
    'loader4 awaits the evicted s/RMM menu sprites',
  );
  assert.deepEqual(await page.evaluate(() => globalThis.s22.state().trackedIds), [3]);

  // Resize while the callback is busy: observeHostLayout -> boundary.flush()
  // clears UI-thread tracking immediately and queues UP(3) into pack1FrameDelivery.
  await page.setViewportSize({ width: 361, height: 640 });
  await page.waitForFunction(
    () => globalThis.s22.state().accepting === false && globalThis.s22.state().trackedIds.length === 0,
    undefined,
    { polling: 10 },
  );

  // Old finger lifts (dropped at ingress because acceptingGesture is false),
  // then a fresh primary touch (id=4) presses main-menu row 2 (120, 200) while still busy.
  const row2Pt = await canvasPointForLogical(page, 120, 200);
  const beforeFinish = await page.evaluate(pt => {
    const canvas = globalThis.document.getElementById('game');
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerup', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 3, pointerType: 'touch', isPrimary: true,
      clientX: pt.clientX, clientY: pt.clientY, button: 0, buttons: 0,
    }));
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 4, pointerType: 'touch', isPrimary: true,
      clientX: pt.clientX, clientY: pt.clientY, button: 0, buttons: 1,
    }));
    return globalThis.s22.state();
  }, row2Pt);
  assert.equal(beforeFinish.busy, true);
  assert.equal(beforeFinish.accepting, true);
  assert.deepEqual(beforeFinish.trackedIds, [4]);

  // Finish the busy title-to-main callback: queued UP(3) then DOWN(4) drain in FIFO order.
  releaseAssets();
  await page.waitForFunction(() => globalThis.s22.state().busy === false, undefined, { polling: 10 });

  const afterDrain = await page.evaluate(() => globalThis.s22.state());

  // MenuFrame_checkTouchPoint 0x51eb0 -> Menu_ProcessTouchMenuList 0x51c64:
  // the admitted touch(120, 200) selected row 2; pump one render so the menu consumes it.
  await h.pump(1);
  assert.equal(await page.evaluate(() => globalThis.s22.state().mainSelected), 2);

  // Second finger (id=5, non-primary) over main-menu row 4 (125, 275) must be admitted.
  const row4Pt = await canvasPointForLogical(page, 125, 275);
  const afterSecondDown = await page.evaluate(pt => {
    const canvas = globalThis.document.getElementById('game');
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 5, pointerType: 'touch', isPrimary: false,
      clientX: pt.clientX, clientY: pt.clientY, button: 0, buttons: 1,
    }));
    return globalThis.s22.state();
  }, row4Pt);
  await h.pump(1);
  const row4Selected = await page.evaluate(() => globalThis.s22.state().mainSelected);

  // Lifting both fingers closes the gesture cleanly without leaking tracked ids.
  const afterAllUp = await page.evaluate(({ p2, p4 }) => {
    const canvas = globalThis.document.getElementById('game');
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerup', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 5, pointerType: 'touch', isPrimary: false,
      clientX: p4.clientX, clientY: p4.clientY, button: 0, buttons: 1,
    }));
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerup', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 4, pointerType: 'touch', isPrimary: true,
      clientX: p2.clientX, clientY: p2.clientY, button: 0, buttons: 0,
    }));
    return globalThis.s22.state();
  }, { p2: row2Pt, p4: row4Pt });

  assert.equal(row4Selected, 4, 'selection advances 0 -> 2 -> 4');
  assert.equal(afterDrain.accepting, true, 'draining old resize UP(3) must not close the new gesture');
  assert.deepEqual(afterDrain.trackedIds, [4]);
  assert.equal(afterDrain.bgmKey, 'bgm:8');
  assert.equal(afterDrain.bgmOk, true);
  assert.equal(afterSecondDown.accepting, true);
  assert.deepEqual(afterSecondDown.trackedIds, [4, 5]);
  assert.equal(afterAllUp.accepting, false);
  assert.deepEqual(afterAllUp.trackedIds, []);
  assert.deepEqual(h.errors, []);
});

class HostPointerEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) {
        Object.defineProperty(this, key, { value });
      }
    }
  }
}

test('S22-R8-02: queued resize release does not erase a reused mouse pointerId or drop its ID1 hold release', t => {
  // Desktop mouse reuses pointerId 1 across gestures. With the old queued
  // gesture.up(1, true) in deliverRelease, draining the resize UP deleted the
  // newly admitted pointerId 1 from trackedIds and closed accepting, causing
  // the real pointerup to be dropped and leaving Dry heating unattended.
  const savedWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const win = new EventTarget();
  Object.defineProperty(globalThis, 'window', { configurable: true, writable: true, value: win });
  t.after(() => {
    if (savedWindow) Object.defineProperty(globalThis, 'window', savedWindow);
    else delete globalThis.window;
  });

  let nowMs = 1000;
  let rect = { left: 0, top: 0, width: 240, height: 400 };
  const gesture = createGestureGate();
  const frame = createBusyFrame({ ready: () => true });

  const session = new MiniGameSession({ id: 1 });
  const ctl = createMiniGameController(session, {
    gesture,
    busyFrame: frame,
    nativeDryerInput: true,
    autoStart: false,
    now: () => nowMs,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  t.after(() => ctl.destroy());
  // Enter interactive Dry play (popup 0 -> -1).
  session.dispatch({ type: 'confirm' });
  ctl.step();
  assert.equal(session.snapshot().popup, -1);

  // Wire the real production bindPackHostInput + installBusyFrameInput on one DOM-like parent->canvas path.
  const doc = new EventTarget();
  doc.hidden = false;
  doc.tagName = 'DOCUMENT';
  doc.defaultView = { PointerEvent: HostPointerEvent, KeyboardEvent: HostPointerEvent };
  let stopped = false;
  const origAdd = doc.addEventListener.bind(doc);
  doc.addEventListener = (type, fn, opts) => origAdd(type, event => {
    if (stopped) return;
    const origStop = event.stopImmediatePropagation?.bind(event);
    event.stopImmediatePropagation = () => { stopped = true; origStop?.(); };
    fn(event);
  }, opts);
  const canvas = {
    tagName: 'CANVAS',
    dataset: {},
    getBoundingClientRect: () => rect,
    closest: () => null,
    dispatchEvent(event) {
      stopped = false;
      Object.defineProperty(event, 'target', { configurable: true, value: canvas });
      doc.dispatchEvent(event);
      if (!stopped && !event.defaultPrevented && event.type === 'pointerdown') {
        const pt = event.rop1GuestPoint ?? { x: event.clientX, y: event.clientY };
        const adm = ctl.notePointerDown(event.pointerId ?? 1, {
          x: pt.x, y: pt.y, isPrimary: true, event,
        });
        if (adm.admitted) {
          // Dry cell press latches point + OK (MiniGame_checkTouchRegion 0x52c20 -> KeyPressed 0x53ff0).
          // S24-01: the queued point carries its admitting pointer id, and
          // the OK hold it starts belongs to that pointer.
          ctl._pendingNativeDryerPoint = { x: pt.x, y: pt.y, pointerId: event.pointerId ?? 1 };
          ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
          ctl.step();
          if (session.snapshot().holding !== null) ctl._dryerHoldPointerId = event.pointerId ?? 1;
        }
      }
      return !event.defaultPrevented;
    },
  };

  const context = hostContext(1, {
    document: doc,
    canvas,
    pack1Gesture: gesture,
    pack1FrameDelivery: frame,
    screen: 'game',
    paused: false,
    halt: false,
    appHidden: false,
  });
  loadFunctions(context, ['bindPackHostInput', 'isEditableKeyTarget', 'keyActionFor']);
  installBusyFrameInput({
    owner: doc,
    frame,
    isGuestKey: () => false,
    pointerTarget: () => canvas,
    gesture,
  });
  context.bindPackHostInput(
    gesture,
    context.pack1InputLive,
    event => event.rop1GuestPoint ?? {
      x: Math.floor((event.clientX - rect.left) * 240 / rect.width),
      y: Math.floor((event.clientY - rect.top) * 400 / rect.height),
    },
    entry => ctl.deliverTouchUp(entry.id),
  );

  // 1. Busy callback begins; mouse (id=1) presses Dry cell 3 (120, 175).
  const lock = frame.begin();
  canvas.dispatchEvent(new HostPointerEvent('pointerdown', {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
    isPrimary: true, button: 0, clientX: 120, clientY: 175,
  }));
  assert.deepEqual(gesture.trackedIds, [1]);

  // 2. Canvas resizes during the busy callback: observeHostLayout flushes at ingress.
  rect = { left: 0, top: 0, width: 480, height: 800 };
  win.dispatchEvent(new Event('resize'));
  assert.equal(gesture.accepting, false);
  assert.deepEqual(gesture.trackedIds, []);

  // 3. Old mouse press lifts (dropped at ingress), then a fresh mouse press (id=1)
  //    lands on Dry cell 0 (logical 90, 151 -> client 180, 302) before the frame ends.
  canvas.dispatchEvent(new HostPointerEvent('pointerup', {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
    isPrimary: true, button: 0, clientX: 240, clientY: 350,
  }));
  canvas.dispatchEvent(new HostPointerEvent('pointerdown', {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
    isPrimary: true, button: 0, clientX: 180, clientY: 302,
  }));
  assert.equal(gesture.accepting, true);
  assert.deepEqual(gesture.trackedIds, [1]);

  // 4. Busy callback finishes: old DOWN(1) + resize UP(1) release cell 3, then
  //    fresh DOWN(1) starts holding cell 0 without erasing the new mouse tracking.
  frame.finish(lock);
  const afterFinish = { accepting: gesture.accepting, trackedIds: gesture.trackedIds };
  assert.equal(session.snapshot().holding?.index, 0);

  nowMs += 550;
  ctl.step();
  assert.equal(session.snapshot().heat[0], 550);

  // 5. Real mouse release (id=1) must be admitted and release the Dry hold with 3000ms grace.
  canvas.dispatchEvent(new HostPointerEvent('pointerup', {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
    isPrimary: true, button: 0, clientX: 180, clientY: 302,
  }));
  assert.equal(session.snapshot().holding, null, 'fresh mouse UP must reach MiniGame_KeyReleased');
  assert.equal(afterFinish.accepting, true, 'draining old UP(1) must not close the fresh mouse gesture');
  assert.deepEqual(afterFinish.trackedIds, [1], 'draining old UP(1) must not delete the fresh mouse id');
  assert.equal(gesture.accepting, false);
  assert.deepEqual(gesture.trackedIds, []);

  nowMs += 1000;
  ctl.step();
  assert.equal(session.snapshot().heat[0], 550, '3000ms warm grace freezes the released cell');
});

test('L24c-01: Pack 1 preflightStartupTitleArt defers MenuFrame s/RMM until loader4 while Packs 2-6 preload all groups', async () => {
  // LoadFrame_Process 0x4d6d4 cases 2/3 (0x4d808 -> loadCommon 0x5bf24, 0x4d820 ->
  // LoadFrame_loadtitleBack 0x4d4a0 + TitleFrame_Initialize 0x5e23c) load common +
  // title art; s/RMM (0x6e610) is loaded in case 4 (0x4d768 -> MenuFrame_Initialize
  // 0x521fc -> SS_LoadSprite 0x5dacc at 0x52234).
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const loads = [];
    const context = vm.createContext({
      GAME_PACK: { id: pack },
      manifest: {},
      singleImage: (_manifest, name) => ({ src: name, format: 'png' }),
      childItems: name => [{ url: name, format: 'png' }],
      loadMenuImagesBounded: (items, load) => Promise.all(items.map(load)),
      splashLive: () => true,
      renderer: {
        loadImage: async (url, format, options) => {
          loads.push({ url, format, options });
          return {};
        },
      },
    });
    loadFunctions(context, ['resolveTitleArt', 'preflightStartupTitleArt']);
    await context.preflightStartupTitleArt('boot');
    const startupUrls = loads.map(entry => entry.url);
    if (pack === 1) {
      assert.equal(startupUrls.includes('s/RMM'), false, 'Pack 1 startup preflight must not load MenuFrame s/RMM');
      for (const expected of ['i/RTBP', 's/RPA', 's/RMT', 's/RMNO', 'p/RMMT', 'p/RMGM', 'p/RMKW', 'c/RPT1']) {
        assert.equal(startupUrls.includes(expected), true, `Pack 1 startup preflight still loads ${expected}`);
      }
      loads.length = 0;
      await context.resolveTitleArt();
      const menuRmm = loads.find(entry => entry.url === 's/RMM');
      assert.ok(menuRmm, 'MenuFrame resolveTitleArt loads s/RMM in loader4');
      assert.equal(menuRmm.options?.discardGamma, true);
    } else {
      assert.equal(startupUrls.includes('s/RMM'), true, `Pack ${pack} keeps existing startup preflight`);
    }
  }
});
