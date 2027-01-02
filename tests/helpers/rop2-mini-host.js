/**
 * Pack-2 host harness over the real modular `src/packs/rop2/host/*.js` lanes.
 *
 * It builds a genuine host context `c` (state + `installRop2HostStack`),
 * exposes a `sandbox` proxy whose legacy names read/write the real `c.state.*`
 * and `c.*` owners, and runs every host entry point with the simulated clock.
 */
import fs from 'node:fs';

import {
  POPUP as ROP2_MG_POPUP,
  applyPointer,
  createMiniGame,
  miniKeyProcClearsLatch,
  stepMiniGame,
} from '../../src/packs/rop2/application/minigames/index.js';
import {
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
  setRoP2FrameSliceMs,
} from '../../src/packs/rop2/domain/cadence.js';
import {
  createRoP2KeyLatch,
  rop2MiniGameKeyPressed,
  rop2MiniGameProcessFrame,
} from '../../src/packs/rop2/presentation/ui/key-latch.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame, validateRoP2MinigameArt } from '../../src/packs/rop2/presentation/render/minigame.js';
import { parseSpriteRecord } from '../../src/packs/rop2/presentation/render/sprite.js';
import { createRop2HostState, initRop2RuntimeFields } from '../../src/packs/rop2/adapters/state.js';
import { installRop2HostStack } from '../../src/packs/rop2/adapters/stack.js';

const ROOT = new URL('../..', import.meta.url);
const TEST_SPRITE_RECORD = parseSpriteRecord(Uint8Array.from([0x00, 0x01, 0x00]), 'test-sprite');

/** Real manifest record/image ids so the modular art loader can size banks. */
let rop2ManifestCache = null;
function readRop2Manifest() {
  if (rop2ManifestCache) return rop2ManifestCache;
  const json = JSON.parse(fs.readFileSync(new URL('public/assets2/manifest.json', ROOT), 'utf8'));
  rop2ManifestCache = json;
  return json;
}

/**
 * Synthetic manifest for the real `ensureRop2MiniArt` loader: every record maps
 * to `${record}#${index}` image ids, and the renderer's deferred loader
 * resolves each id from the fake art bank delivered by `deliverArt`.
 * @returns {any}
 */
function createMiniArtManifest() {
  const json = readRop2Manifest();
  const records = new Map(json.records.map((record) => [record.name, record]));
  const images = new Map(json.images.map((image) => [image.id, image]));
  const imageById = new Map();
  const recordByName = new Map();
  const recordFor = (name) => {
    let record = recordByName.get(name);
    if (record) return record;
    const real = records.get(name);
    const count = Math.max(1, real?.imageIds?.length ?? 1);
    const imageIds = Array.from({ length: count }, (_, index) => `${name}#${index}`);
    for (const [index, id] of imageIds.entries()) {
      // Real decoded dimensions so the modular art validator accepts the
      // synthetic bank exactly as it accepts the shipped asset.
      const realImage = images.get(real?.imageIds?.[index]);
      imageById.set(id, {
        src: id,
        format: 'rgb565-indexed',
        width: realImage?.width ?? 24,
        height: realImage?.height ?? 24,
      });
    }
    record = { name, imageIds };
    recordByName.set(name, record);
    return record;
  };
  return {
    recordByName: {
      get: (name) => recordFor(name),
      has: (name) => records.has(name),
    },
    imageById: {
      get: (id) => imageById.get(id),
      has: (id) => imageById.has(id),
    },
  };
}

/**
 * @param {any} partial
 * @returns {any}
 */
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

/**
 * Build a real modular Pack-2 host context and drive it with a simulated clock.
 * @param {{
 *   session: any,
 *   customRenderer?: any,
 *   customBoot?: any,
 *   artDelivery?: 'immediate' | 'deferred',
 *   initialPumpTs?: number,
 *   extraScope?: Record<string, any>,
 * }} [options]
 * @returns {any}
 */
export function createRealRoP2HostContext({
  session,
  customRenderer = null,
  customBoot = {},
  artDelivery = 'immediate',
  initialPumpTs = 0,
  extraScope = {},
} = {}) {
  if (!session) throw new TypeError('createRealRoP2HostContext requires a session');

  let deferredArtResolve = null;
  let deliveredArt = null;
  let mountPromise = null;
  let simulatedNow = initialPumpTs || 1000;
  let dateSource = { now: () => simulatedNow };
  let perfSource = { now: () => dateSource.now() };
  let pumpCarry = 0;
  let lastPumpTs = null;
  const pendingArtLoads = [];
  const overrides = new Map(Object.entries(extraScope));

  const canvas = { dataset: {}, width: 240, height: 400 };
  const renderer = customRenderer || { ctx: makeStubCtx() };
  if (!renderer.ctx) renderer.ctx = makeStubCtx();
  if (!renderer.presentation) renderer.presentation = null;

  const patchPolicy = null;

  const rop2 = {
    session,
    content: null,
    tickGameFrameSitu: () => false,
    advanceRoomTick: () => false,
    isScenePaintPending: () => false,
    ...customBoot,
  };
  initRop2RuntimeFields(rop2);

  const hostAudio = { handle: () => {}, suspend: () => {}, releaseMenuSnd: () => {}, stopSfx: () => {}, unmount: () => {} };
  const hostSaves = { mount: () => {}, loadProfile: () => null };
  const hostTitle = { tick: () => {}, mount: () => {}, unmount: () => {}, status: () => ({ mounted: false }), dismiss: () => {} };
  const idleStatus = () => ({ mounted: false, running: false });
  const rop2Host = {
    audio: hostAudio,
    saves: hostSaves,
    select: { tick: () => {}, mount: () => {}, paint: () => {}, invalidate: () => {} },
    acquisition: { tick: () => {}, mount: () => {}, paint: () => {}, status: () => ({ mounted: false }) },
    gameover: { tick: () => {}, stepFrame: () => {}, paint: () => {}, status: idleStatus, unmount: () => {} },
    credits: { tick: () => {}, stepFrame: () => {}, paint: () => {}, status: idleStatus, unmount: () => {} },
    title: hostTitle,
  };

  const gate = { isCurrent: () => true, issue: () => 1 };
  const sessionAbort = new AbortController();
  const c = {
    GAME_PACK: { id: 2 },
    INSPECT: false,
    canvas,
    doc: null,
    win: null,
    ports: null,
    shell: null,
    eventLogicalPoint: () => null,
    fetchJson: async () => null,
    gate,
    token: 1,
    inspectorEl: null,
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
    rop2Hud: { eventZonesOf: () => ({ left: { x0: 0, y0: 383, x1: 40, y1: 398 }, right: { x0: 198, y0: 383, x1: 238, y1: 398 } }) },
    rop2Status: () => {},
    sessionAbort,
    sessionSignal: sessionAbort.signal,
    setMarginTapHandler: () => {},
    startBtn: null,
    newcycleBtn: null,
    state: createRop2HostState({ patchPolicy }),
    booted: false,
    disposed: false,
  };
  c.state.input.keyLatch = createRoP2KeyLatch({ policy: patchPolicy });
  c.state.session.gameStarted = true;
  c.state.frame.lastSample = initialPumpTs;
  // The frame-loop lane drives the minigame clock through this seam method,
  // which the production boot exposes on the session bridge; the harness
  // installs the equivalent forwarding method here.
  if (typeof session.minigameAdvanceClock !== 'function') {
    session.minigameAdvanceClock = (deltaMs, clock, opts) => {
      const headAt = session._frameHeadAt;
      const prePollMs = opts?.prePollMs !== undefined
        ? opts.prePollMs
        : (typeof headAt === 'number' && headAt > 0 ? Math.max(0, Math.floor(dateSource.now() - headAt)) : 0);
      try { session.advanceGameClock(deltaMs, 1, clock, { ...opts, prePollMs }); } catch { /* clock not owner-eligible */ }
    };
  }

  installRop2HostStack(c);
  // The lane factories replace the adapter set; the mini harness owns its own
  // minimal adapter surface (tests replace individual methods directly).
  c.state.session.host = rop2Host;
  c.state.session.hostCtx = { gameTickMs: 50, hfPen: c.state.session.hfPen, ctx: renderer.ctx, canvas };
  c.ensureRop2HostArt = async () => null;
  const realPaintRop2MiniFrame = c.paintRop2MiniFrame;
  c.paintRop2MiniFrame = () => {
    const mini = c.state.mini.active;
    if (mini?.art) {
      if (!mini.art.sprites) mini.art.sprites = {};
      if (!mini.art.spriteImages) mini.art.spriteImages = {};
      // The synthetic art surface carries the popup text record the painter
      // validates (production art builds it from c.rop2.content textBanks).
      if (!mini.art.texts) mini.art.texts = {};
      mini.art.texts['t/T_MINI'] = true;
      for (const [sprite, atlas] of [['s/SPR_MINI_04_0', 'i/IMG_MINI_04_0'], ['s/SPR_MINI_00_0', 'i/IMG_MINI_00_0']]) {
        if (!mini.art.sprites[sprite]) mini.art.sprites[sprite] = TEST_SPRITE_RECORD;
        if (!Array.isArray(mini.art.spriteImages[atlas])) mini.art.spriteImages[atlas] = [];
      }
    }
    return realPaintRop2MiniFrame();
  };

  const miniManifest = createMiniArtManifest();
  rop2.pack2 = {
    manifest: miniManifest,
    sprites: {
      raw: {
        // Minimal valid sprite records (zero actions) so the modular mount's
        // `ensureRop2MiniArt` sprite-record branch stays exercised and safe.
        sprites: [
          { name: 's/SPR_MINI_00_0', payloadHex: '000100' },
          { name: 's/SPR_MINI_04_0', payloadHex: '000100' },
        ],
      },
    },
  };
  renderer.loadImage = (imageSrc) => {
    const meta = miniManifest.imageById.get(imageSrc);
    const loaded = { src: imageSrc, width: meta?.width ?? 24, height: meta?.height ?? 24 };
    if (artDelivery === 'immediate') {
      return Promise.resolve(loaded);
    }
    if (deliveredArt) {
      return Promise.resolve(resolveArtImage(imageSrc, deliveredArt));
    }
    return new Promise((resolve) => {
      pendingArtLoads.push({ imageSrc, resolve });
    });
  };

  const hostFnWrappers = new Map();
  /**
   * Bind one host entry point to the simulated clock (identity is cached so
   * repeated `sandbox.fn` reads do not mint new wrappers).
   * @param {string} key
   * @returns {(…args: any[]) => any}
   */
  function hostFnWrapper(key) {
    let wrapper = hostFnWrappers.get(key);
    if (!wrapper) {
      wrapper = (...args) => runWithClock(() => c[key](...args));
      hostFnWrappers.set(key, wrapper);
    }
    return wrapper;
  }

  const readStateValue = (key) => {
    switch (key) {
      case 'mountRoP2Minigame': return hostFnWrapper('mountRop2Minigame');
      case 'publishRoP2MiniState': return hostFnWrapper('publishRop2MiniState');
      case 'paintRoP2MiniFrame': return hostFnWrapper('paintRop2MiniFrame');
      case 'ensureRoP2MiniArt': return hostFnWrapper('ensureRop2MiniArt');
      case 'abortRoP2Minigame': return hostFnWrapper('abortRop2Minigame');
      case 'resolveRoP2Minigame': return hostFnWrapper('resolveRop2Minigame');
      case 'syncRoP2SurfaceTransitions': return hostFnWrapper('syncRop2SurfaceTransitions');
      case 'rop2Mini': return c.state.mini.active;
      case 'rop2MiniHiddenAt': return c.state.mini.hiddenAt;
      case 'rop2MiniMounting': return c.rop2.miniMounting;
      case 'rop2GameStarted': return c.state.session.gameStarted;
      case 'rop2Menu': return c.state.menu.active;
      case 'rop2Qm': return c.state.qm.active;
      case 'rop2FrameBusy': return c.state.frame.busy;
      case 'rop2FrameDue': return c.state.frame.due;
      case 'rop2FrameLastSample': return c.state.frame.lastSample;
      case 'rop2EventHiddenAt': return c.state.frame.eventHiddenAt;
      case 'rop2AppHidden': return c.state.frame.appHidden;
      case 'rop2FirstDrawPending': return c.state.world.firstDrawPending;
      case 'rop2PrevWait': return c.state.frame.prevWait;
      case 'rop2ResumeInputHeld': return c.state.frame.resumeInputHeld;
      case 'rop2ResumeFrameActive': return c.state.frame.resumeFrameActive;
      case 'rop2ResumeShowPending': return c.state.frame.resumeShowPending;
      case 'rop2ResumeAudioPending': return c.state.frame.resumeAudioPending;
      case 'rop2VisibilityGen': return c.state.frame.visibilityGen;
      case 'rop2WorldSaveStep': return c.state.save.worldSaveStep;
      case 'rop2CollSaveStep': return c.state.save.collSaveStep;
      case 'rop2CollSaveJustSaved': return c.state.save.collSaveJustSaved;
      case 'rop2WorldSavePopupFrame': return c.state.save.worldSavePopupFrame;
      case 'rop2WorldNav': return c.state.world.nav;
      case 'rop2RouteBusy': return c.state.frame.routeBusy;
      case 'rop2ScenePaintInFlight': return c.state.frame.scenePaintInFlight;
      case 'rop2RenderOwnedEventPending': return c.state.world.renderOwnedEventPending;
      case 'rop2EventReturnFrame': return c.state.world.eventReturnFrame;
      case 'rop2SessionTickedThisSlice': return c.state.frame.sessionTickedThisSlice;
      case 'rop2KeyLatch': return c.state.input.keyLatch;
      case 'rop2Host': return c.state.session.host;
      case 'rop2HfPen': return c.state.session.hfPen;
      case 'hostCtx': return c.state.session.hostCtx;
      case 'renderer': return c.renderer;
      case 'canvas': return c.canvas;
      case 'Date': return dateSource;
      case 'performance': return perfSource;
      case 'getRoP2FrameSliceMs': return getRoP2FrameSliceMs;
      case 'setRoP2FrameSliceMs': return setRoP2FrameSliceMs;
      case 'installRoP2DefaultFrameRate': return installRoP2DefaultFrameRate;
      case 'restoreRoP2DefaultFrameSliceMs': return restoreRoP2DefaultFrameSliceMs;
      case 'requestAnimationFrame': return () => 0;
      case 'rop2PumpCarry': return pumpCarry;
      case 'stepMiniGame': return stepMiniGame;
      case 'paintRoP2Minigame': return paintRoP2Minigame;
      case 'describeRoP2MinigameDraw': return describeRoP2MinigameDraw;
      case 'validateRoP2MinigameArt': return validateRoP2MinigameArt;
      case 'createMiniGame': return createMiniGame;
      case 'applyPointer': return applyPointer;
      case 'miniKeyProcClearsLatch': return miniKeyProcClearsLatch;
      case 'rop2MiniGameProcessFrame': return rop2MiniGameProcessFrame;
      case 'ROP2_MG_POPUP': return ROP2_MG_POPUP;
      default: break;
    }
    if (overrides.has(key)) return overrides.get(key);
    if (key in c) {
      const value = c[key];
      if (typeof value === 'function') return hostFnWrapper(key);
      return value;
    }
    return undefined;
  };

  const writeStateValue = (key, value) => {
    switch (key) {
      case 'rop2Mini': c.state.mini.active = value; return true;
      case 'rop2MiniHiddenAt': c.state.mini.hiddenAt = value; return true;
      case 'rop2MiniMounting': c.rop2.miniMounting = value; return true;
      case 'rop2GameStarted': c.state.session.gameStarted = value; return true;
      case 'rop2Menu': c.state.menu.active = value; return true;
      case 'rop2Qm': c.state.qm.active = value; return true;
      case 'rop2FrameBusy': c.state.frame.busy = value; return true;
      case 'rop2FrameDue': c.state.frame.due = value; return true;
      case 'rop2FrameLastSample': c.state.frame.lastSample = value; return true;
      case 'rop2EventHiddenAt': c.state.frame.eventHiddenAt = value; return true;
      case 'rop2AppHidden': c.state.frame.appHidden = value; return true;
      case 'rop2FirstDrawPending': c.state.world.firstDrawPending = value; return true;
      case 'rop2PrevWait': c.state.frame.prevWait = value; return true;
      case 'rop2ResumeInputHeld': c.state.frame.resumeInputHeld = value; return true;
      case 'rop2ResumeFrameActive': c.state.frame.resumeFrameActive = value; return true;
      case 'rop2ResumeShowPending': c.state.frame.resumeShowPending = value; return true;
      case 'rop2ResumeAudioPending': c.state.frame.resumeAudioPending = value; return true;
      case 'rop2VisibilityGen': c.state.frame.visibilityGen = value; return true;
      case 'rop2WorldSaveStep': c.state.save.worldSaveStep = value; return true;
      case 'rop2CollSaveStep': c.state.save.collSaveStep = value; return true;
      case 'rop2CollSaveJustSaved': c.state.save.collSaveJustSaved = value; return true;
      case 'rop2WorldSavePopupFrame': c.state.save.worldSavePopupFrame = value; return true;
      case 'rop2WorldNav': c.state.world.nav = value; return true;
      case 'rop2RouteBusy': c.state.frame.routeBusy = value; return true;
      case 'rop2ScenePaintInFlight': c.state.frame.scenePaintInFlight = value; return true;
      case 'rop2RenderOwnedEventPending': c.state.world.renderOwnedEventPending = value; return true;
      case 'rop2EventReturnFrame': c.state.world.eventReturnFrame = value; return true;
      case 'rop2SessionTickedThisSlice': c.state.frame.sessionTickedThisSlice = value; return true;
      case 'rop2KeyLatch': c.state.input.keyLatch = value; return true;
      case 'rop2Host': c.state.session.host = value; return true;
      case 'rop2HfPen': c.state.session.hfPen = value; return true;
      case 'hostCtx': c.state.session.hostCtx = value; return true;
      case 'Date':
        dateSource = value;
        return true;
      case 'performance':
        perfSource = value;
        return true;
      case 'rop2PumpCarry':
        pumpCarry = value;
        return true;
      case 'rop2': c.rop2 = value; return true;
      case 'renderer':
        c.renderer = value;
        return true;
      case 'canvas':
        c.canvas = value;
        return true;
      default:
        overrides.set(key, value);
        return true;
    }
  };

  const sandbox = new Proxy({}, {
    get: (_target, key) => (typeof key === 'string' ? readStateValue(key) : undefined),
    set: (_target, key, value) => (typeof key === 'string' ? writeStateValue(key, value) : false),
    has: (_target, key) => typeof key === 'string' && readStateValue(key) !== undefined,
    ownKeys: () => [],
    getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }),
  });

  /**
   * Run `fn` with the sandbox Date/performance and rAF overrides installed.
   * @template T
   * @param {() => T} fn
   * @returns {T}
   */
  function runWithClock(fn) {
    const realDate = globalThis.Date;
    const origDateNow = realDate.now;
    const perf = globalThis.performance;
    const origPerfNow = perf?.now;
    const origRaf = globalThis.requestAnimationFrame;
    realDate.now = () => dateSource.now();
    if (perf) perf.now = () => perfSource.now();
    globalThis.requestAnimationFrame = () => 0;
    const restore = () => {
      realDate.now = origDateNow;
      if (perf && origPerfNow) perf.now = origPerfNow;
      if (origRaf === undefined) delete globalThis.requestAnimationFrame;
      else globalThis.requestAnimationFrame = origRaf;
    };
    let result;
    try {
      result = fn();
    } catch (error) {
      restore();
      throw error;
    }
    if (result && typeof result.then === 'function') {
      return /** @type {any} */ (result.finally(restore));
    }
    restore();
    return result;
  }

  /** @param {string} id @param {any} art */
  function resolveArtImage(id, art) {
    const images = art?.images ?? {};
    const hash = id.lastIndexOf('#');
    const record = hash > 0 ? id.slice(0, hash) : id;
    const index = hash > 0 ? Number(id.slice(hash + 1)) : 0;
    const bank = images[record] ?? images[id];
    const resolved = Array.isArray(bank) ? bank[index] ?? bank[0] : bank;
    return resolved ?? { src: id, width: 24, height: 24 };
  }

  /** @param {any} art */
  function resolveArtLoads(art) {
    for (const pending of pendingArtLoads.splice(0)) {
      pending.resolve(resolveArtImage(pending.imageSrc, art));
    }
  }

  return {
    context: sandbox,
    sandbox,
    c,
    session,
    canvas,
    rop2KeyLatch: c.state.input.keyLatch,
    hostContext: c,
    setNow(t) { simulatedNow = t; },
    advanceNow(dt) { simulatedNow += dt; },
    async deliverArt(art = {}) {
      deliveredArt = art;
      if (deferredArtResolve) {
        deferredArtResolve(art);
        deferredArtResolve = null;
      }
      resolveArtLoads(art);
      if (mountPromise) {
        // Let the modular mount advance through its host-art await and
        // per-image loader awaits; each new load resolves from the same art.
        for (let i = 0; i < 200; i += 1) {
          const settled = await Promise.race([
            mountPromise.then(() => true, () => true),
            new Promise((resolve) => { setTimeout(resolve, 0, false); }),
          ]);
          if (settled) break;
          resolveArtLoads(art);
        }
        await mountPromise;
      }
      await Promise.resolve();
    },
    mount() {
      mountPromise = runWithClock(() => c.mountRop2Minigame());
      return mountPromise;
    },
    pump(ts) {
      return runWithClock(() => {
        if (Number.isFinite(ts)) simulatedNow = ts;
        if (c.state.frame.resumeShowPending) {
          void c.rop2FrameOwnerOnce(simulatedNow);
        }
        const dt = Number.isFinite(ts) && lastPumpTs !== null ? ts - lastPumpTs : 50;
        lastPumpTs = Number.isFinite(ts) ? ts : lastPumpTs;
        if (!Number.isFinite(dt) || dt <= 0) return;
        if (c.state.mini.active || session.wait === 'minigame') {
          c.rop2GameSlice(dt);
          c.paintRop2MiniFrame?.();
          return;
        }
        c.rop2Pump(simulatedNow);
      });
    },
    slice() {
      return runWithClock(() => c.rop2GameSlice());
    },
    paint() {
      return runWithClock(() => c.paintRop2MiniFrame());
    },
    onHide() {
      return runWithClock(() => c.rop2OnAppHide());
    },
    onShow() {
      return runWithClock(() => c.rop2OnAppShow());
    },
    key(k) {
      if (k === null || k === undefined) return;
      if (typeof k === 'string') {
        c.handleRop2Keydown({ key: k, target: null, preventDefault() {}, stopPropagation() {} });
        return;
      }
      rop2MiniGameKeyPressed(c.state.input.keyLatch, k);
    },
    getMini() {
      return c.state.mini.active;
    },
    getPumpCarry() {
      return pumpCarry;
    },
  };
}
