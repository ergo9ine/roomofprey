/**
 * Test harness over the real modular RoP2 host lanes.
 *
 * `buildHostHarness` builds a genuine host context from the modular lane
 * factories and exposes the legacy `createHarness(...)` surface the module
 * suites drive.
 */

import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../../src/packs/rop2/presentation/ui/keys.js';
import { rop2SetTouchPoint as prodSetTouchPoint, rop2TakeTouchPoint as prodTakeTouchPoint } from '../../src/packs/rop2/presentation/ui/key-latch.js';
import { setRoP2FrameSliceMs } from '../../src/packs/rop2/domain/cadence.js';
import { createRop2HostState } from '../../src/packs/rop2/adapters/state.js';
import { installRop2HostStack } from '../../src/packs/rop2/adapters/stack.js';

/** @param {any} partial @returns {any} */
function makeStubCtx(partial = {}) {
  const noop = () => {};
  return {
    save: noop, restore: noop, drawImage: noop, fillRect: noop, strokeRect: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, stroke: noop,
    fill: noop, fillText: noop, measureText: () => ({ width: 10 }), clearRect: noop,
    setTransform: noop, translate: noop, scale: noop, rotate: noop, rect: noop,
    roundRect: noop, clip: noop, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', font: '',
    ...partial,
  };
}

export function buildHostHarness({
  setTouchPoint = prodSetTouchPoint,
  takeTouchPoint = prodTakeTouchPoint,
} = {}) {
  return function createHarness(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    rop2Menu, rop2Qm, rop2WorldSaveStep, rop2SkyIgnoresHash, gate, token,
    nativeKeyMap = rop2NativeKeyForBrowserKey, keyIntent = rop2KeyIntent,
    setTouch = setTouchPoint, takeTouch = takeTouchPoint
  ) {
    void rop2SkyIgnoresHash;
    void nativeKeyMap;
    void keyIntent;
    void setTouch;
    void takeTouch;

    const renderer = { ctx: makeStubCtx(), presentation: null };
    const patchPolicy = null;
    const c = {
      GAME_PACK: { id: 2 },
      INSPECT: false,
      canvas,
      doc: null,
      win: null,
      ports: null,
      eventLogicalPoint: () => null,
      fetchJson: async () => null,
      gate,
      token,
      isPrimaryPointerButton: () => true,
      locationHref: () => 'http://localhost/?game=2',
      locationSearch: () => '',
      mkButton: () => null,
      notify: () => {},
      patchPolicy,
      renderer,
      reportError: () => {},
      restoreActivePolicy: () => {},
      rop2,
      rop2Hud,
      rop2Status: () => {},
      sessionAbort: new AbortController(),
      setMarginTapHandler: () => {},
      startBtn: null,
      newcycleBtn: null,
      state: createRop2HostState({ patchPolicy }),
      booted: false,
      disposed: false,
    };
    c.sessionSignal = c.sessionAbort.signal;
    if (rop2KeyLatch) c.state.input.keyLatch = rop2KeyLatch;
    c.state.session.host = rop2Host;
    c.state.menu.active = rop2Menu ?? {
      isOpen: () => false,
      close: () => {},
      resetAnim: () => {},
      syncExternal: () => {},
      advanceSave: () => ({ step: 0 }),
    };
    c.state.qm.active = rop2Qm ?? { open: false };
    c.state.save.worldSaveStep = rop2WorldSaveStep ?? 0;
    c.state.session.gameStarted = true;
    if (!rop2.pack2) rop2.pack2 = { manifest: { recordByName: new Map(), imageById: new Map() }, scenario: {}, sprites: { raw: { sprites: [] } } };
    if (setTouchPoint) c.setTouchPoint = setTouchPoint;

    installRop2HostStack(c);
    // The caller's adapter stub is the harness contract (the stack factories
    // would otherwise install the full browser adapter set).
    c.state.session.host = rop2Host;

    return {
      c,
      rop2GameSlice: (frameElapsedMs) => c.rop2GameSlice(frameElapsedMs),
      routeRoP2LogicalTap: (lx, ly) => c.routeRoP2LogicalTap(lx, ly),
      rop2EventTouchFrameHead: () => c.rop2EventTouchFrameHead(),
      onKeydown: (event) => c.handleRop2Keydown(event),
      ensureRoP2GameOverMount: () => c.ensureRop2GameOverMount(),
      ensureRoP2CreditsMount: () => c.ensureRop2CreditsMount(),
      rop2Session: c.state.session.sessionObj,
      get rop2SessionTickedThisSlice() { return c.state.frame.sessionTickedThisSlice; },
      set rop2SessionTickedThisSlice(v) { c.state.frame.sessionTickedThisSlice = v; },
      setSliceMs(ms) { setRoP2FrameSliceMs(ms); },
    };
  };
}
