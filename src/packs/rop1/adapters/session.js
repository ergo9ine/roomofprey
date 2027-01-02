// @ts-check
/**
 * Pack-1 (`검은방`) session host on the shared runtime kernel (Wave 4 Option A,
 * Stage 4B-2b): host-context construction, patch-policy resolution & restore,
 * the browser input bindings the former `src/app.js` module scope installed,
 * the boot hand-off to the native asset pipeline and idempotent teardown.
 *
 * The context is the single canonical Pack-1 host context: every
 * `installRop1*Lane(c)` helper in `./` reads `c.state`, `c.dom`, `c.ports`,
 * `c.runtime`, `c.api` and `c.addCleanup`. Browser input adapters themselves
 * live in the lanes (document keydown/keyup and margin/ghost listeners); this
 * module binds only the canvas `pointerdown` route and the pack-1 gesture
 * boundary that the former app.js installed directly at module scope.
 */

import { ROP1_PACK } from '../../../game/packs/rop1-pack.js';
import {
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
  getActivePatchPolicy,
  setActivePatchPolicy,
} from '../domain/patches/policy.js';
import { bootRop1Host } from './boot.js';
import {
  createRop1HostContextBase,
  isInspectMode,
  isPrimaryPointerButton,
} from './state.js';
import { disposeRop1HostStack, installRop1HostStack } from './stack.js';

const ROP1_DEFAULT_HREF = 'http://127.0.0.1/';

/**
 * Read `?patchMode=` (or `?patch=`) from a query string.
 * @param {string} search
 * @returns {'strict-original' | 'patched' | null}
 */
function readRop1PatchModeParam(search) {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const param = params.get('patchMode') ?? params.get('patch');
    return param === 'strict-original' || param === 'patched' ? param : null;
  } catch {
    /* expected: malformed query string falls back to the active policy */
    return null;
  }
}

/**
 * Resolve the diagnostics (`?inspect=1`) bit for this session, mirroring the
 * shared runtime: an explicit `inspect` option wins, otherwise the URL
 * search decides. Defaults to false so ordinary `?game=1` play never
 * enables the inspector. The lanes read `c.inspect`, so no shared runtime
 * object needs to be mutated (and a frozen runtime stays intact).
 * @param {any} options
 * @param {any} hostOptions
 * @param {() => string} locationSearch
 * @returns {boolean}
 */
function resolveRop1SessionInspect(options, hostOptions, locationSearch) {
  if (options?.inspect === true || hostOptions?.inspect === true) return true;
  const search = typeof hostOptions?.search === 'string' && hostOptions.search.length > 0
    ? hostOptions.search : locationSearch();
  return isInspectMode(search);
}

/**
 * Resolve the boot policy: explicit host policy, then the URL patch mode, then
 * an explicit `patchMode` option, then the process-wide active policy.
 * @param {any} options
 * @param {any} hostOptions
 * @param {() => string} locationSearch
 * @returns {any}
 */
function resolveRop1SessionPatchPolicy(options, hostOptions, locationSearch) {
  const explicit = options?.patchPolicy ?? hostOptions?.patchPolicy ?? null;
  if (explicit) return explicit;
  const search = typeof hostOptions?.search === 'string' && hostOptions.search.length > 0
    ? hostOptions.search : locationSearch();
  const param = readRop1PatchModeParam(search);
  if (param === 'strict-original') return STRICT_ORIGINAL_POLICY;
  if (param === 'patched') return DEFAULT_PATCH_POLICY;
  const mode = options?.patchMode ?? hostOptions?.patchMode ?? null;
  if (mode === 'strict-original') return STRICT_ORIGINAL_POLICY;
  if (mode === 'patched') return DEFAULT_PATCH_POLICY;
  return getActivePatchPolicy();
}

/**
 * Bind the session patch policy as the process-wide active policy and return
 * an idempotent restore closure (null when no binding was needed).
 * @param {any} policy
 * @returns {(() => void) | null}
 */
function bindRop1SessionActivePolicy(policy) {
  const previous = getActivePatchPolicy();
  if (!policy || previous === policy) return null;
  setActivePatchPolicy(policy);
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    if (getActivePatchPolicy() === policy) setActivePatchPolicy(previous);
  };
}

/**
 * @param {any} win
 * @param {'href' | 'search'} key
 * @returns {string}
 */
function readRop1LocationPart(win, key) {
  const value = win?.location?.[key] ?? globalThis.location?.[key];
  if (key === 'search') return typeof value === 'string' ? value : '';
  return typeof value === 'string' && value.length > 0 ? value : ROP1_DEFAULT_HREF;
}

/**
 * @param {any} doc
 * @returns {any}
 */
function readRop1DomCanvas(doc) {
  try {
    return doc && typeof doc.getElementById === 'function' ? doc.getElementById('game') : null;
  } catch {
    /* expected: detached stub document rejects element lookup */
    return null;
  }
}

/**
 * Runtime ports are deep-frozen; host lanes publish mirrors (`gamePack`,
 * `frameLoop`, `storage`, `renderer`, ...) on `c.ports`. Keep the provided
 * identity when the host supplied a mutable port bundle, otherwise use a
 * shallow extensible surface over the same port objects.
 * @param {any} ports
 * @returns {Record<string, any>}
 */
function resolveRop1SessionPorts(ports) {
  if (!ports || typeof ports !== 'object') return {};
  try {
    return Object.isExtensible(ports) ? ports : { ...ports };
  } catch {
    /* expected: proxy-backed ports reject an extensibility probe */
    return {};
  }
}

/**
 * Boot DOM bank: injected handles first, then the shell/surface canvas, then
 * the page `#game` element. Missing entries stay null for headless harnesses.
 * @param {any} hostOptions
 * @param {any} ports
 * @param {any} doc
 * @returns {Record<string, any>}
 */
function resolveRop1SessionDom(hostOptions, ports, doc) {
  const injected = hostOptions?.dom && typeof hostOptions.dom === 'object' ? hostOptions.dom : {};
  const dom = { ...injected };
  if (!dom.canvas) {
    dom.canvas = hostOptions?.canvas
      ?? hostOptions?.shell?.canvas
      ?? ports?.surface?.canvas
      ?? readRop1DomCanvas(doc);
  }
  return dom;
}

/**
 * Publish the document/window/game-pack seams the host lanes resolve.
 * @param {any} c
 * @param {{ doc: any, win: any, hostOptions: any }} args
 * @returns {void}
 */
function attachRop1SessionRuntime(c, { doc, win, hostOptions }) {
  const runtime = c.runtime && typeof c.runtime === 'object' ? c.runtime : (c.runtime = {});
  try {
    if (doc && !runtime.document) runtime.document = doc;
    if (win && !runtime.window) runtime.window = win;
    if (!runtime.gamePack) runtime.gamePack = ROP1_PACK;
    if (typeof runtime.search !== 'string') runtime.search = readRop1LocationPart(win, 'search');
    if (typeof runtime.href !== 'string') {
      runtime.href = typeof hostOptions?.href === 'string' && hostOptions.href.length > 0
        ? hostOptions.href : readRop1LocationPart(win, 'href');
    }
  } catch {
    /* expected: a frozen runtime scope keeps its own seams */
  }
}

/**
 * Build the shared Pack-1 host context `c`.
 * @param {any} ports
 * @param {any} options
 * @returns {any}
 */
function createRop1SessionContext(ports, options) {
  const hostOptions = options?.hostOptions ?? options ?? {};
  const doc = hostOptions.doc ?? globalThis.document ?? null;
  const win = hostOptions.win ?? globalThis.window ?? null;
  const locationSearch = () => readRop1LocationPart(win, 'search');
  const inspect = resolveRop1SessionInspect(options, hostOptions, locationSearch);
  const patchPolicy = resolveRop1SessionPatchPolicy(options, hostOptions, locationSearch);
  const restoreActivePolicy = bindRop1SessionActivePolicy(patchPolicy);
  const sessionAbort = typeof AbortController === 'function' ? new AbortController() : null;
  const dom = resolveRop1SessionDom(hostOptions, ports, doc);
  const sessionPorts = resolveRop1SessionPorts(ports);
  const c = /** @type {any} */ (createRop1HostContextBase({
    dom,
    patchPolicy,
    ports: sessionPorts,
    runtime: hostOptions.runtime ?? options?.runtime ?? null,
    renderer: hostOptions.renderer ?? options?.renderer ?? null,
    gate: hostOptions.gate ?? options?.gate ?? null,
  }));
  c.canvas = dom.canvas ?? null;
  c.doc = doc;
  c.win = win;
  c.inspect = inspect;
  c.patchPolicy = patchPolicy;
  c.restoreActivePolicy = restoreActivePolicy;
  c.sessionAbort = sessionAbort;
  c.sessionSignal = sessionAbort?.signal ?? null;
  c.started = false;
  c.booted = false;
  c.disposed = false;
  attachRop1SessionRuntime(c, { doc, win, hostOptions });
  if (!c.ports.gamePack) c.ports.gamePack = ROP1_PACK;
  return c;
}

/**
 * Former app.js canvas `pointerdown` body: primary press only, native
 * touch pan/refresh suppression on title/game, then shared routing.
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
function handleRop1CanvasPointerDown(c, event) {
  if (!isPrimaryPointerButton(event)) return;
  const screen = c.state?.screen?.screen ?? null;
  if ((screen === 'title' || screen === 'game')
    && event.pointerType === 'touch' && event.isPrimary !== false) {
    try {
      if (typeof event.preventDefault === 'function') event.preventDefault();
    } catch {
      /* expected: non-cancelable synthetic pointer event */
    }
  }
  const api = c.api ?? null;
  const point = typeof api?.eventLogicalPoint === 'function' ? api.eventLogicalPoint(event) : null;
  api?.routeCanvasPointer?.(point, event);
}

/**
 * Install the canvas pointerdown route once per context.
 * @param {any} c
 * @returns {boolean}
 */
function bindRop1CanvasPointer(c) {
  const canvas = c.canvas ?? c.dom?.canvas ?? null;
  if (!canvas || typeof canvas.addEventListener !== 'function') return false;
  const runtime = c.runtime && typeof c.runtime === 'object' ? c.runtime : null;
  if (runtime?.rop1CanvasPointerInstalled === true) return false;
  /** @param {any} event */
  const onPointerDown = (event) => {
    handleRop1CanvasPointerDown(c, event);
  };
  try {
    canvas.addEventListener('pointerdown', onPointerDown);
  } catch {
    /* expected: stub canvas rejects listener registration */
    return false;
  }
  if (runtime) runtime.rop1CanvasPointerInstalled = true;
  c.addCleanup(() => {
    try {
      canvas.removeEventListener('pointerdown', onPointerDown);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
  return true;
}

/**
 * Install the pack-1 busy-frame input boundary (frame-loop lane seam).
 * @param {any} c
 * @returns {boolean}
 */
function installRop1BusyFrameInput(c) {
  const install = c.api?.installBusyFrameInput;
  if (typeof install !== 'function') return false;
  try {
    install();
    return true;
  } catch {
    /* expected: busy-frame input binding is best-effort */
    return false;
  }
}

/**
 * Bind the shared pack-1 gesture boundary and deliver flushed touch-ups to
 * the live minigame controller (former app.js `pack1HostBoundary`).
 * @param {any} c
 * @returns {any}
 */
function bindRop1HostBoundary(c) {
  const api = c.api ?? null;
  if (!api || typeof api.bindPackHostInput !== 'function') return null;
  try {
    const boundary = api.bindPackHostInput(
      api.pack1Gesture,
      api.pack1InputLive,
      api.eventLogicalPoint,
      /** @param {any} entry */ (entry) => c.state?.minigame?.mg?.controller?.deliverTouchUp?.(entry?.id),
    );
    c.addCleanup(() => {
      try {
        const live = c.state?.input?.pack1HostBoundary ?? boundary;
        live?.dispose?.();
      } catch {
        /* expected: gesture boundary teardown is best-effort */
      }
    });
    return boundary;
  } catch {
    /* expected: headless harness rejects the gesture boundary */
    return null;
  }
}

/**
 * Install the browser input bindings that app.js attached at module scope.
 * @param {any} c
 * @returns {void}
 */
function bindRop1SessionInputs(c) {
  bindRop1CanvasPointer(c);
  installRop1BusyFrameInput(c);
  bindRop1HostBoundary(c);
}

/**
 * Start the browser host: install the lane stack, bind browser input, then
 * hand the native asset pipeline to the boot lane.
 * @param {any} c
 * @returns {Promise<boolean>}
 */
async function startRop1Session(c) {
  if (!c || c.disposed) return false;
  if (c.booted) return true;
  if (!c.started) {
    installRop1HostStack(c);
    bindRop1SessionInputs(c);
    c.started = true;
  }
  const onHostContext = c.win?.__ROP1_ON_HOST_CONTEXT__ ?? /** @type {any} */ (globalThis).__ROP1_ON_HOST_CONTEXT__;
  if (typeof onHostContext === 'function') {
    try {
      onHostContext(c);
    } catch {
      /* expected: optional test observer hook never blocks host boot */
    }
  }
  const started = await bootRop1Host(c);
  c.booted = started === true;
  return c.booted;
}

/**
 * Restore the previous process-wide patch policy (idempotent).
 * @param {any} c
 * @returns {void}
 */
function restoreRop1SessionActivePolicy(c) {
  const restore = typeof c.restoreActivePolicy === 'function' ? c.restoreActivePolicy : null;
  c.restoreActivePolicy = null;
  if (!restore) return;
  try {
    restore();
  } catch {
    /* expected: policy restore is best-effort */
  }
}

/**
 * Abort the session-scoped listeners and gestures.
 * @param {any} c
 * @returns {void}
 */
function abortRop1Session(c) {
  try {
    c.sessionAbort?.abort?.();
  } catch {
    /* expected: session abort is best-effort */
  }
}

/**
 * Idempotent teardown: stack cleanups, policy restore, session abort.
 * @param {any} c
 * @returns {void}
 */
function disposeRop1Session(c) {
  if (!c || c.disposed) return;
  c.disposed = true;
  try {
    c.gate?.issue?.();
  } catch {
    /* expected: request gate teardown is best-effort */
  }
  disposeRop1HostStack(c);
  restoreRop1SessionActivePolicy(c);
  abortRop1Session(c);
}

/**
 * Route a logical tap supplied by a headless harness through the shared
 * canvas router. Browser keyboard/touch input stays on the document adapters.
 * @param {any} c
 * @param {any} input
 * @returns {boolean}
 */
function handleRop1SessionInput(c, input) {
  if (!c || c.disposed || !input || input.kind !== 'tap') return false;
  if (!Number.isFinite(input.x) || !Number.isFinite(input.y)) return false;
  const route = c.api?.routeCanvasPointer;
  if (typeof route !== 'function') return false;
  try {
    route({ x: input.x | 0, y: input.y | 0 }, input.event ?? null);
    return true;
  } catch {
    /* expected: routed harness input is best-effort */
    return false;
  }
}

/**
 * Forward page lifecycle events to the frame-loop lane's visibility owners.
 * @param {any} c
 * @param {string} kind
 * @returns {void}
 */
function handleRop1SessionLifecycle(c, kind) {
  if (!c || c.disposed || !c.booted) return;
  const hidden = kind === 'hidden' || kind === 'pagehide';
  const visible = kind === 'visible' || kind === 'pageshow';
  if (!hidden && !visible) return;
  const seam = hidden ? c.api?.onAppHidden : c.api?.onAppVisible;
  if (typeof seam !== 'function') return;
  try {
    seam();
  } catch {
    /* expected: visibility boundary is best-effort */
  }
}

/**
 * @param {any} c
 * @returns {any}
 */
function snapshotRop1Session(c) {
  const screen = c?.state?.screen?.screen ?? 'loading';
  return Object.freeze({
    pack: 1,
    state: c?.disposed ? 'disposed' : (c?.booted ? screen : 'idle'),
    screen,
    map: c?.state?.session?.lastMapId ?? null,
    ports: Boolean(c?.ports),
  });
}

/**
 * Create the canonical Pack-1 session host over the shared runtime ports.
 *
 * Accepts both call shapes:
 * - `createRop1SessionHost(options)` for direct unit-test hosts,
 * - `createRop1SessionHost(ports, options)` for `createPackPlugin`.
 * @param {any} [portsOrOptions]
 * @param {any} [maybeOptions]
 * @returns {any}
 */
export function createRop1SessionHost(portsOrOptions = {}, maybeOptions) {
  const pluginCall = maybeOptions !== undefined;
  const source = pluginCall ? maybeOptions : portsOrOptions;
  const options = source && typeof source === 'object' ? source : {};
  const ports = pluginCall ? portsOrOptions : (options.ports ?? null);
  const c = createRop1SessionContext(ports, options);
  options.runtimeScope?.addCleanup?.(() => disposeRop1Session(c));
  return Object.freeze({
    boot: () => startRop1Session(c),
    step() {
      // The boot lane's rAF pump owns Pack-1 stepping once started.
    },
    paint() {
      // The boot lane's rAF pump owns Pack-1 painting once started.
    },
    /** @param {any} input */
    handleInput(input) { return handleRop1SessionInput(c, input); },
    /** @param {any} kind */
    onLifecycle(kind) { handleRop1SessionLifecycle(c, kind); },
    getSnapshot() { return snapshotRop1Session(c); },
    dispose() { disposeRop1Session(c); },
  });
}
