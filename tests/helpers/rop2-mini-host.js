import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

import { createMiniGame, stepMiniGame, applyPointer, miniKeyProcClearsLatch, POPUP as ROP2_MG_POPUP } from '../../src/packs/rop2/core/minigames/index.js';
import { createRoP2KeyLatch, rop2MiniGameProcessFrame, rop2MiniGameKeyPressed } from '../../src/packs/rop2/ui/key-latch.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame } from '../../src/packs/rop2/render/minigame.js';

export function sliceFunctionBody(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of ast.body) walk(item);
  if (!found) return null;
  return src.slice(found.start, found.end);
}

export function createRealRoP2HostContext({
  src,
  session,
  customRenderer = null,
  customBoot = {},
  artDelivery = 'immediate', // 'immediate' | 'deferred'
  initialPumpTs = 0,
  extraFunctions = [], // more production app.js functions sliced into the context
  extraScope = {}, // more host bindings (stubs the extra functions call)
} = {}) {
  const functionNames = Array.from(new Set([
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'rop2MiniStep',
    'rop2GameSlice',
    'rop2Pump',
    'paintRoP2MiniFrame',
    'rop2PaintFrame',
    'rop2OnAppHide',
    'rop2OnAppShow',
    'rop2ResumeInputFrameDone',
    'rop2FrameOwnerOnce',
    ...extraFunctions,
  ]));

  const functionCode = functionNames.map((name) => {
    const fn = sliceFunctionBody(src, name);
    if (!fn) throw new Error(`Could not slice ${name}`);
    return fn;
  }).join('\n\n');

  let deferredArtResolve = null;
  let mountPromise = null;

  const canvas = {
    dataset: {},
    width: 240,
    height: 400,
  };

  const renderer = customRenderer || {
    ctx: {
      save: () => {},
      restore: () => {},
      drawImage: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: () => {},
      measureText: () => ({ width: 10 }),
      clearRect: () => {},
      setTransform: () => {},
      globalAlpha: 1,
      fillStyle: '#000',
      strokeStyle: '#000',
      font: '',
    },
  };

  let sliceMsValue = 50;
  let simulatedNow = initialPumpTs || 1000;

  const rop2KeyLatch = createRoP2KeyLatch();

  const rop2 = {
    session,
    content: null,
    tickGameFrameSitu: () => false,
    advanceRoomTick: () => false,
    isScenePaintPending: () => false,
    ...customBoot,
  };

  const sandbox = {
    // Standard globals & libraries
    console,
    Math,
    Number,
    String,
    Date: {
      now: () => simulatedNow,
    },
    JSON,
    Array,
    ROP2_MG_POPUP,
    createMiniGame,
    stepMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    rop2MiniGameProcessFrame,
    describeRoP2MinigameDraw,
    validateRoP2MinigameArt: () => {},
    paintRoP2Minigame,

    // Host variables
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2FirstDrawPending: false,
    rop2EventReturnFrame: false,
    rop2SessionTickedThisSlice: false,
    rop2PumpCarry: 0,
    rop2PumpLastTs: initialPumpTs,
    rop2StallCarryMs: 0,
    rop2StallFracMs: 0,
    rop2AppHidden: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2VisibilityGen: 0,
    rop2FrameBusy: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    hostCtx: {},
    rop2GameStarted: true,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer,
    rop2,
    rop2Session: {
      minigameCreateCtx(slot) { return session.minigameCreateCtx(slot); },
      minigameResolve(pack) { return session.resolveMinigame ? session.resolveMinigame(pack) : null; },
      minigameAdvanceClock(deltaMs, clock, opts) {
        const wallNow = typeof sandbox?.Date?.now === 'function' ? sandbox.Date.now() : Date.now();
        const headAt = session?._frameHeadAt;
        const prePollMs = opts?.prePollMs !== undefined
          ? opts.prePollMs
          : (typeof headAt === 'number' && headAt > 0 ? Math.max(0, Math.floor(wallNow - headAt)) : 0);
        try { session.advanceGameClock(deltaMs, 1, clock, { ...opts, prePollMs }); } catch { /* clock not owner-eligible */ }
      },
    },
    rop2Host: {
      audio: { handle: () => {}, suspend: () => {} },
      saves: { mount: () => {}, loadProfile: () => null },
      select: { tick: () => {}, mount: () => {} },
      acquisition: { tick: () => {}, mount: () => {} },
      gameover: { tick: () => {}, stepFrame: () => {}, status: () => ({ mounted: false, running: false }) },
      credits: { tick: () => {}, stepFrame: () => {}, status: () => ({ mounted: false, running: false }) },
      title: { tick: () => {} },
    },
    rop2KeyLatch,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2RouteBusy: false,
    rop2WorldNav: { view: { showY: 0 } },
    rop2VmFn: (name) => session[name],
    getRoP2FrameSliceMs: () => sliceMsValue,
    setRoP2FrameSliceMs: (v) => { sliceMsValue = v; },
    installRoP2DefaultFrameRate: () => sliceMsValue,
    restoreRoP2DefaultFrameSliceMs: () => { sliceMsValue = 50; },
    ensureRoP2MiniArt: () => {
      if (artDelivery === 'deferred') {
        return new Promise((resolve) => {
          deferredArtResolve = resolve;
        });
      }
      return Promise.resolve({ bg: null });
    },
    requestAnimationFrame: () => { /* manual driving */ },
    rop2PublishWaitState: () => {},

    // No-op host stubs
    rop2QmClosedTapFrameHead: () => {},
    rop2EventTouchFrameHead: () => {},
    rop2TakeTouchPoint: () => {},
    rop2RepaintAfterTap: async () => {},
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => {},
    rop2CollectionHub: { tick: () => {} },
    rop2OptOverlay: null,
    rop2DrawBackStep: () => {},
    abortRoP2Minigame: () => {},
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
    ensureRoP2MenuArt: async () => {},
    rop2HelpPendingPoint: null,
    rop2TitlePaintPending: false,
    rop2TitleOptionsPaintPending: false,
    rop2RepaintChain: Promise.resolve(),
    rop2MenuTailPending: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    paintRoP2TitleOptions: () => {},
    paintRoP2Overlays: () => {},
    ...extraScope,
  };

  const context = vm.createContext(sandbox);
  vm.runInContext(functionCode, context);
  let lastPumpTs = null;

  return {
    context,
    sandbox,
    session,
    canvas,
    rop2KeyLatch,
    setNow(t) { simulatedNow = t; },
    advanceNow(dt) { simulatedNow += dt; },
    async deliverArt(art = {}) {
      if (deferredArtResolve) {
        deferredArtResolve(art);
      }
      if (mountPromise) await mountPromise;
      await Promise.resolve();
    },
    mount() {
      mountPromise = vm.runInContext('mountRoP2Minigame()', context);
      return mountPromise;
    },
    pump(ts) {
      if (Number.isFinite(ts)) simulatedNow = ts;
      if (sandbox.rop2ResumeShowPending) {
        void sandbox.rop2FrameOwnerOnce(simulatedNow);
      }
      // The S18 pump is one async Process+Render+flush per callback; a
      // synchronous test loop cannot await it. While the minigame element
      // owns the frame, drive the same production GameSlice (one admitted
      // 50 ms frame) directly so the harness observes every frame. A pump at
      // the SAME timestamp as the previous one is the post-ShowNotify
      // re-anchor frame: production samples dt = now - rop2FrameLastSample,
      // which is 0 there, so it must not charge a slice.
      const dt = Number.isFinite(ts) && lastPumpTs !== null ? ts - lastPumpTs : 50;
      lastPumpTs = Number.isFinite(ts) ? ts : lastPumpTs;
      if (!Number.isFinite(dt) || dt <= 0) return; // re-anchor frame: production admits no frame
      if (sandbox.rop2Mini || session.wait === 'minigame') {
        sandbox.rop2GameSlice(dt);
        sandbox.paintRoP2MiniFrame?.();
        return;
      }
      sandbox.rop2Pump(simulatedNow);
    },
    slice() {
      sandbox.rop2GameSlice();
    },
    paint() {
      sandbox.paintRoP2MiniFrame();
    },
    onHide() {
      sandbox.rop2OnAppHide();
    },
    onShow() {
      sandbox.rop2OnAppShow();
    },
    key(k) {
      if (k !== null && k !== undefined) {
        rop2MiniGameKeyPressed(rop2KeyLatch, k);
      }
    },
    getMini() {
      return sandbox.rop2Mini;
    },
    getPumpCarry() {
      return sandbox.rop2PumpCarry;
    },
  };
}
