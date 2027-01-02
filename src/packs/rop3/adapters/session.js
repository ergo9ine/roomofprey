// @ts-check
/*
 * Pack-3 (`검은방 3` / Room of Prey 3) session host on the shared runtime
 * kernel: host-context construction, patch-policy resolution & restore, the
 * browser boot sequence (splash, shell records, catalogs), adapter mounting,
 * the rAF pump handoff, page lifecycle and idempotent teardown.
 *
 * Mirrors `src/packs/rop2/adapters/session.js` while preserving every Pack-3
 * runtime contract from the original `src/packs/rop3/index.js` `startRoP3`
 * (lines 325-10390): the `canvas.dataset.rop3*` diagnostic keys, the
 * `P3-G01` text-bank merge, the canonical mount order and the cash-switch
 * hook that `Cursor_initValue @0x372d8` reads before the first run.
 */

import {
  clampTouchToFrame,
  createGate,
  shouldSkipVisibleBlurForFocusLoss,
} from '../../../platform/shell/host-shell.js';
import { PACK_MEMORY_BUDGETS } from '../../../platform/adapters/resource-scope.js';
import { ROP3_PACK } from '../../../game/packs/rop3-pack.js';
import { Rop3Renderer } from '../presentation/render/index.js';
import { attachRop3Display } from '../../../platform/classic/rop1-display.js';
import {
  DEFAULT_ROP3_PATCH_POLICY,
  STRICT_ROP3_PATCH_POLICY,
  getActiveRoP3PatchPolicy,
  setActiveRoP3PatchPolicy,
} from '../domain/patches/policy.js';
import { loadRoP3Catalogs } from '../domain/data/catalogs.js';
import { loadShellTexts } from '../domain/data/texts.js';
import { loadTouchLayouts } from '../domain/data/touch-layout.js';
import { createRoP3TitleBannerCellState } from '../presentation/render/hud.js';
import { createRoP3Boot } from './boot.js';
import {
  attachPolicyToRoP3Session,
  createRop3HostState,
  createRoP3PatchGate,
  readRop3WallMs,
  resolveBootPatchPolicy,
} from './state.js';
import { disposeRop3HostStack, installRop3HostStack } from './stack.js';

const ROP3_DEFAULT_HREF = 'http://127.0.0.1/';

/**
 * @param {string} search
 * @returns {'strict-original' | 'patched' | null}
 */
function readRop3PatchModeParam(search) {
  if (!search) return null;
  try {
    const param = new URLSearchParams(search).get('patchMode')
      ?? new URLSearchParams(search).get('patch');
    return param === 'strict-original' || param === 'patched' ? param : null;
  } catch {
    /* expected: malformed query string falls back to the active policy */
    return null;
  }
}

/**
 * Resolve the boot policy: an explicit host policy wins, then `?patchMode=`,
 * then the runtime's pinned strict mode, then the process-wide active policy
 * (the `resolveBootPatchPolicy` fallback).
 * @param {any} options
 * @param {any} hostOptions
 * @param {() => string} locationSearch
 * @returns {any}
 */
function resolveRop3SessionPatchPolicy(options, hostOptions, locationSearch) {
  if (hostOptions?.patchPolicy) return hostOptions.patchPolicy;
  const search = typeof hostOptions?.search === 'string' && hostOptions.search.length > 0
    ? hostOptions.search : locationSearch();
  const param = readRop3PatchModeParam(search);
  if (param === 'strict-original') return STRICT_ROP3_PATCH_POLICY;
  if (param === 'patched') return DEFAULT_ROP3_PATCH_POLICY;
  if (options?.patchMode === 'strict-original' || hostOptions?.patchMode === 'strict-original') {
    return STRICT_ROP3_PATCH_POLICY;
  }
  if (hostOptions?.patchMode === 'patched') return DEFAULT_ROP3_PATCH_POLICY;
  return resolveBootPatchPolicy({ search: '' });
}

/**
 * Bind the session's patch policy as the process-wide active policy and return
 * an idempotent restore closure (null when no binding was needed).
 * @param {any} policy
 * @returns {(() => void) | null}
 */
function bindRop3SessionActivePolicy(policy) {
  const prev = getActiveRoP3PatchPolicy();
  if (!policy || prev === policy) return null;
  setActiveRoP3PatchPolicy(policy);
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    if (getActiveRoP3PatchPolicy() === policy) setActiveRoP3PatchPolicy(prev);
  };
}

/**
 * @param {any} win
 * @param {'href' | 'search'} key
 * @returns {string}
 */
function readRop3LocationPart(win, key) {
  const value = win?.location?.[key] ?? globalThis.location?.[key];
  if (key === 'search') return typeof value === 'string' ? value : '';
  return typeof value === 'string' && value.length > 0 ? value : ROP3_DEFAULT_HREF;
}

/**
 * @param {any} target
 * @param {any} canvas
 * @returns {boolean}
 */
function isRop3NonMarginTarget(target, canvas) {
  if (!target || target === canvas) return true;
  const tag = String(target.tagName ?? '').toUpperCase();
  if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA'
    || tag === 'SELECT' || tag === 'CANVAS') {
    return true;
  }
  if (target.isContentEditable === true) return true;
  if (typeof target.closest === 'function') {
    try {
      return target.closest(
        'button, a, input, textarea, select, canvas, #frame-error,'
        + ' #panels, #panel-minigame, [data-choice], [data-acquire-pending],'
        + ' [role="alert"], [role="dialog"]',
      ) !== null;
    } catch {
      /* expected: partial DOM shim without selector engine */
      return false;
    }
  }
  return tag !== 'BODY' && tag !== 'MAIN' && tag !== 'DIV' && tag !== 'HTML';
}

/**
 * Margin tap routing: prefer the shell handler; otherwise mirror the shared
 * host-shell pointerdown clamp locally and detach on abort/teardown.
 * @param {{ doc: any, canvas: any, shell: any, signal: any }} args
 * @returns {(fn: any) => void}
 */
function createRop3MarginTapController({ doc, canvas, shell, signal }) {
  if (shell && typeof shell.setMarginTapHandler === 'function') {
    return (/** @param {any} fn */ (fn) => shell.setMarginTapHandler(fn));
  }
  /** @type {any} */
  let listener = null;
  /** @type {any} */
  let handler = null;
  const detach = () => {
    if (listener && doc && typeof doc.removeEventListener === 'function') {
      try { doc.removeEventListener('pointerdown', listener); } catch { /* expected: mocked document during teardown */ }
    }
    listener = null;
    handler = null;
  };
  const setMarginTapHandler = (/** @param {any} fn */ (fn) => {
    detach();
    handler = typeof fn === 'function' ? fn : null;
    if (!handler || !doc || typeof doc.addEventListener !== 'function') return;
    listener = (/** @param {any} event */ (event) => {
      try {
        if (!handler) return;
        if (isRop3NonMarginTarget(event.target, canvas)) return;
        const rect = canvas?.getBoundingClientRect?.();
        if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
        const rawX = ((event.clientX - rect.left) * 240) / rect.width;
        const rawY = ((event.clientY - rect.top) * 400) / rect.height;
        const clamped = clampTouchToFrame({ x: rawX, y: rawY }, 240, 400);
        if (clamped) handler(clamped, event);
      } catch {
        /* expected: margin tap routing is best-effort */
      }
    });
    doc.addEventListener('pointerdown', listener);
  });
  signal?.addEventListener?.('abort', detach, { once: true });
  return setMarginTapHandler;
}

/**
 * Build the shared host context `c` with every required PackInstance base key.
 * @param {import('../../../runtime/ports.js').RuntimePorts} ports
 * @param {Record<string, any>} options
 * @returns {any}
 */
function createRop3SessionContext(ports, options) {
  const hostOptions = options.hostOptions ?? options;
  const shell = hostOptions.shell ?? null;
  const doc = hostOptions.doc ?? globalThis.document ?? null;
  const win = hostOptions.win ?? globalThis.window ?? null;
  const canvas = shell?.canvas ?? ports.surface?.canvas ?? doc?.getElementById?.('game') ?? null;
  const gate = createGate();
  const token = gate.issue();
  const sessionAbort = new AbortController();
  const sessionSignal = sessionAbort.signal;
  const locationHref = () => readRop3LocationPart(win, 'href');
  const locationSearch = () => readRop3LocationPart(win, 'search');
  const patchPolicy = resolveRop3SessionPatchPolicy(options, hostOptions, locationSearch);
  const restoreActivePolicy = bindRop3SessionActivePolicy(patchPolicy);
  const notify = (/** @param {any} message */ (message) => {
    try { ports.diag?.setStatus?.(String(message ?? '')); } catch { /* expected: status is best-effort */ }
  });
  const reportError = (/** @param {any} error @param {any} tok */ (error, tok) => {
    try { ports.diag?.reportError?.(error, tok); } catch { /* expected: diag report is best-effort */ }
  });
  const renderer = new Rop3Renderer(canvas, {
    assetLoadTimeoutMs: 0,
    maxCacheBytes: PACK_MEMORY_BUDGETS[3],
  });
  const isEditableKeyTarget = (/** @param {any} target */ (target) => {
    if (shell && typeof shell.isEditableKeyTarget === 'function') return shell.isEditableKeyTarget(target);
    if (typeof ports.input?.isEditableTarget === 'function') return ports.input.isEditableTarget(target);
    return false;
  });
  const bindPackHostInput = (/** @param {any} gesture @param {any} isLive @param {any} point @param {any} release */ (gesture, isLive, point, release) => (
    shell && typeof shell.bindPackHostInput === 'function'
      ? shell.bindPackHostInput(gesture, isLive, point, release)
      : ports.input.bindGestureBoundary({ gesture, isLive, point, release, signal: sessionSignal })
  ));
  return {
    GAME_PACK: ROP3_PACK,
    canvas,
    doc,
    win,
    ports,
    shell,
    gate,
    token,
    sessionAbort,
    sessionSignal,
    listenerOpts: { signal: sessionSignal },
    captureOpts: { capture: true, signal: sessionSignal },
    locationHref,
    locationSearch,
    patchPolicy,
    patchOn: createRoP3PatchGate(patchPolicy),
    restoreActivePolicy,
    notify,
    reportError,
    startBtn: doc?.getElementById?.('btn-start') ?? null,
    newcycleBtn: doc?.getElementById?.('btn-newcycle') ?? null,
    renderer,
    /** @param {any} rel */
    fetchJson: (rel) => ports.net.fetchJson(String(rel)),
    /** @param {any} event */
    eventLogicalPoint: (event, lw = 240, lh = 400) => ports.input.projectClientPoint(event, lw, lh),
    clampTouchToFrame,
    /** @param {any} event */
    isPrimaryPointerButton: (event) => ports.input.isPrimaryButton(event),
    isEditableKeyTarget,
    shouldSkipVisibleBlurForFocusLoss: () => shouldSkipVisibleBlurForFocusLoss(ROP3_PACK, doc),
    setMarginTapHandler: createRop3MarginTapController({ doc, canvas, shell, signal: sessionSignal }),
    bindPackHostInput,
    rop3: null,
    state: createRop3HostState({
      patchPolicy,
      createTitleBannerState: createRoP3TitleBannerCellState,
    }),
    booted: false,
    disposed: false,
  };
}

/**
 * @param {any} c
 * @returns {void}
 */
function disposePreviousRop3Hosts(c) {
  const seen = new Set();
  for (const target of [c.shell, c.canvas]) {
    if (!target || seen.has(target)) continue;
    seen.add(target);
    const dispose = target._rop3Dispose;
    if (typeof dispose !== 'function') continue;
    try { dispose(); } catch { /* expected: stale host teardown is best-effort */ }
    try { delete target._rop3Dispose; } catch { /* expected: frozen host surface */ }
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function installRop3SessionDisposePointers(c) {
  const dispose = () => disposeSession(c);
  c._rop3DisposeFn = dispose;
  if (c.canvas) c.canvas._rop3Dispose = dispose;
  if (c.shell && c.shell !== c.canvas) c.shell._rop3Dispose = dispose;
}

/**
 * @param {any} c
 * @returns {void}
 */
function clearRop3SessionDisposePointers(c) {
  const dispose = c._rop3DisposeFn;
  if (!dispose) return;
  if (c.canvas?._rop3Dispose === dispose) delete c.canvas._rop3Dispose;
  if (c.shell && c.shell !== c.canvas && c.shell._rop3Dispose === dispose) delete c.shell._rop3Dispose;
  c._rop3DisposeFn = null;
}

/**
 * @param {any} c
 * @param {string} key
 * @param {any} value
 * @returns {void}
 */
function stampRop3Dataset(c, key, value) {
  try {
    if (c.canvas?.dataset) c.canvas.dataset[key] = String(value);
  } catch {
    /* expected: detached canvas */
  }
}

/**
 * @param {any} c
 * @param {any} error
 * @param {string} [key]
 * @returns {void}
 */
function recordRop3SessionError(c, error, key = 'rop3HostError') {
  stampRop3Dataset(c, key, error?.message ?? error);
}

/**
 * Run a host task and fold both synchronous throws and async rejections into
 * the canvas diagnostic key.
 * @param {any} c
 * @param {() => any} invoke
 * @returns {void}
 */
function runRop3SessionTask(c, invoke) {
  try {
    const pending = invoke();
    if (pending && typeof pending.catch === 'function') {
      pending.catch((/** @param {any} error */ (error) => recordRop3SessionError(c, error)));
    }
  } catch (error) {
    recordRop3SessionError(c, error);
  }
}

/**
 * Wire the boot seams the VM/adapters read before the first run frame.
 * @param {any} c
 * @param {any} rop3
 * @returns {void}
 */
function prepareRop3BootSeams(c, rop3) {
  // Cursor_initValue @0x372d8 reads GameData_getCashSwitch(0); install the
  // host cash reader BEFORE any run can load a map (MainFrame_Initialize
  // @0x6e704 loads the same c_d bank; the adapter set lands below).
  rop3.session.world3Hooks.cashSwitch = () => {
    try {
      return c.state.session.host?.saves?.loadCashData?.()?.cash?.[0] ?? 0;
    } catch {
      /* expected: saves adapter optional during early boot */
      return 0;
    }
  };
  if (c.canvas) attachPolicyToRoP3Session(rop3.session, c.patchPolicy, c.canvas);
  c.state.session.display = c.canvas ? attachRop3Display(c.canvas) : null;
  if (c.state.session.display) c.renderer.installPresentation(c.state.session.display);
  // MC_knlCurrentTime seam: every REAL pack-3 draw samples the native integer
  // wall clock (ParticleOnIdle @0x85a78/@0x85f40), and the minigame
  // TimerSet/Pause arms read the same source (S18-07/S18-08).
  try { rop3.session.setParticleWallClock(() => readRop3WallMs(c)); } catch { /* expected: VM particle clock seam is best-effort */ }
  try { rop3.session.setWallClock?.(() => readRop3WallMs(c)); } catch { /* expected: VM wall clock seam is best-effort */ }
  stampRop3Dataset(c, 'rop3State', 'title');
  stampRop3Dataset(c, 'rop3VmState', 'title');
}

/**
 * Fetch the splash art, shell records and catalogs concurrently (BR-04) and
 * publish them on `c.state.art`; each fetch records its own diagnostic key.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function loadRop3ShellAssets(c) {
  await Promise.all([
    typeof c.rop3.prepareSplash === 'function' ? c.rop3.prepareSplash() : Promise.resolve(),
    c.fetchJson('shell-records.json').then((/** @param {any} shell */ (shell) => {
      c.state.art.touchLayouts = loadTouchLayouts(shell);
      c.state.art.content = { textBanks: loadShellTexts(shell).banks };
    })).catch((/** @param {any} error */ (error) => {
      stampRop3Dataset(c, 'rop3ShellError', /** @type {any} */ (error)?.message ?? error);
    })),
    c.fetchJson('catalogs.json').then((/** @param {any} doc */ (doc) => {
      c.state.art.catalogs = loadRoP3Catalogs(doc);
    })).catch((/** @param {any} error */ (error) => {
      stampRop3Dataset(c, 'rop3CatalogError', /** @type {any} */ (error)?.message ?? error);
    })),
  ]);
}

/**
 * P3-G01: `core/boot.js` already loaded content.json's full textBanks (13
 * banks); shell-records.json stages only the 7 shell banks. Merge the boot's
 * canonical banks over the shell view so t/T_CASH, t/T_NET and t/T_SURVEY
 * resolve. Content wins where both have a bank; shell-only keys remain.
 * When the shell load failed (`c.state.art.content` stays null), initialize
 * the container from the boot banks alone instead of dropping them all.
 * @param {any} c
 * @param {any} rop3
 * @returns {void}
 */
export function mergeRop3BootTextBanks(c, rop3) {
  const bootBanks = rop3?.pack3?.contentJson?.textBanks;
  if (!bootBanks || typeof bootBanks !== 'object' || Array.isArray(bootBanks)) return;
  if (!c.state.art.content || typeof c.state.art.content !== 'object') {
    c.state.art.content = { textBanks: {} };
  }
  c.state.art.content.textBanks = { ...(c.state.art.content.textBanks ?? {}), ...bootBanks };
}

/**
 * @param {any} c
 * @param {any} rop3
 * @returns {void}
 */
function stampRop3BootSurface(c, rop3) {
  stampRop3Dataset(c, 'rop3Map', String(rop3.mapId));
  stampRop3Dataset(c, 'rop3VmMap', String(rop3.mapId));
  if (c.startBtn) c.startBtn.hidden = true;
  if (c.newcycleBtn) c.newcycleBtn.hidden = true;
}

/**
 * Mount the adapter set in the canonical order (saves -> audio -> option cells
 * -> menu/HUD -> front -> title), start the background host art, attach the
 * input/lifecycle listeners and hand the rAF pump to the frame loop.
 * @param {any} c
 * @returns {void}
 */
function startRop3HostSurfaces(c) {
  const host = c.state.session.host;
  host.saves.mount();
  host.audio.mount();
  // MainFrame_Initialize @0x6e700: GameData_loadOptData before any frame — the
  // "o_g" cells reach the audio adapter before the title BGM starts.
  try { c.rop3OptionCells(); } catch (error) { recordRop3SessionError(c, error, 'rop3SaveError'); }
  host.menu.mount();
  host.hud.mount();
  host.front.mount();
  host.title.mount();
  void c.ensureRoP3HostArt().catch((/** @param {any} error */ (error) => {
    stampRop3Dataset(c, 'rop3HostArtError', /** @type {any} */ (error)?.message ?? error);
  }));
  c.attachRop3InputListeners();
  c.attachRop3LifecycleListeners();
  // [P3-S21-12] MyTimer_setTimer @0x7e9ec arms the initial 10 ms timer in the
  // same wall domain timerLoop @0x9a7c0 compares against (S18-02).
  c.rop3.session._hostPumpDeadline = c.rop3WallNow() + 10;
  if (typeof requestAnimationFrame === 'function') {
    c.state.frame.pumpRaf = requestAnimationFrame(c.rop3Pump) || 0;
  }
  c.booted = true;
}

/**
 * @param {any} c
 * @param {any} [rop3]
 * @returns {null}
 */
function abortRop3Boot(c, rop3 = null) {
  c.restoreActivePolicy?.();
  try { rop3?.dispose?.(); } catch { /* expected: aborted boot teardown */ }
  return null;
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
async function bootRop3SessionCore(c) {
  disposePreviousRop3Hosts(c);
  installRop3SessionDisposePointers(c);
  c.notify('검은방 3 자료를 불러오는 중…');
  const rop3 = await createRoP3Boot({
    renderer: c.renderer,
    fetchJson: c.fetchJson,
    href: c.locationHref(),
    setStatus: c.notify,
    splash: true, // native boot: EA828Frame -> EAFrame logo -> Title (LoadFrame lw1/2)
  });
  if (c.disposed || !c.gate.isCurrent(c.token)) return abortRop3Boot(c, rop3);
  c.rop3 = rop3;
  prepareRop3BootSeams(c, rop3);
  await loadRop3ShellAssets(c);
  if (c.disposed || !c.gate.isCurrent(c.token)) return abortRop3Boot(c, rop3);
  mergeRop3BootTextBanks(c, rop3);
  stampRop3BootSurface(c, rop3);
  installRop3HostStack(c);
  startRop3HostSurfaces(c);
  return snapshotRop3Session(c);
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
async function bootRop3Session(c) {
  if (c.disposed) return null;
  if (c.booted) return snapshotRop3Session(c);
  try {
    return await bootRop3SessionCore(c);
  } catch (error) {
    // The session gate is invalidated by disposal and is independent of the
    // diagnostics port's gate. Only the current boot may show the reload UI.
    if (!c.disposed && c.gate.isCurrent(c.token)) {
      if (c.startBtn) c.startBtn.disabled = true;
      if (/** @type {any} */ (error)?.name !== 'RoP3ContentError' || !c.shell?.showFrameError?.(/** @type {any} */ (error).message)) {
        c.reportError(error);
      }
    }
    disposeSession(c);
    throw error;
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function disposeSession(c) {
  if (!c || c.disposed) return;
  c.disposed = true;
  c.gate.issue();
  disposeRop3HostStack(c);
  try { c.renderer?.dispose?.(); } catch { /* expected: renderer teardown is best-effort */ }
  clearRop3SessionDisposePointers(c);
}

/**
 * @param {any} c
 * @param {any} input
 * @returns {boolean}
 */
function handleRop3SessionInput(c, input) {
  if (c.disposed || !c.booted || !input) return false;
  if (input.kind === 'keydown') {
    c.handleRop3Keydown?.(input.event ?? input);
    return true;
  }
  if (input.kind === 'keyup') {
    c.handleRop3Keyup?.(input.event ?? input);
    return true;
  }
  if (input.kind === 'tap' && typeof c.routeRoP3LogicalTap === 'function') {
    runRop3SessionTask(c, () => c.routeRoP3LogicalTap(input.x | 0, input.y | 0));
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @returns {void}
 */
function stepRop3Session(c) {
  if (c.disposed || !c.booted || typeof c.rop3GameSlice !== 'function') return;
  runRop3SessionTask(c, () => c.rop3GameSlice());
}

/**
 * @param {any} c
 * @returns {void}
 */
function paintRop3Session(c) {
  if (c.disposed || !c.booted || typeof c.rop3PaintFrame !== 'function') return;
  runRop3SessionTask(c, () => c.rop3PaintFrame(true));
}

/**
 * @param {any} c
 * @param {string} kind
 * @returns {void}
 */
function handleRop3SessionLifecycle(c, kind) {
  if (c.disposed || !c.booted) return;
  if (kind === 'hidden' || kind === 'pagehide') c.rop3OnAppHide?.();
  else if (kind === 'visible' || kind === 'pageshow') c.rop3OnAppShow?.();
}

/**
 * @param {any} c
 * @returns {any}
 */
function snapshotRop3Session(c) {
  const ds = c.canvas?.dataset ?? {};
  return Object.freeze({
    pack: 3,
    state: c.disposed ? 'disposed' : (c.booted ? (ds.rop3State ?? 'title') : 'idle'),
    map: ds.rop3Map ?? null,
    ports: Boolean(c.ports),
  });
}

/**
 * Create the canonical PackInstance for Pack 3 over the runtime ports.
 * @param {import('../../../runtime/ports.js').RuntimePorts} ports
 * @param {Record<string, any>} [options]
 * @returns {any}
 */
export function createRop3SessionHost(ports, options = {}) {
  const c = createRop3SessionContext(ports, options);
  options.runtimeScope?.addCleanup?.(() => disposeSession(c));
  return Object.freeze({
    boot: () => bootRop3Session(c),
    step() { stepRop3Session(c); },
    paint() { paintRop3Session(c); },
    /** @param {any} input */
    handleInput(input) { return handleRop3SessionInput(c, input); },
    /** @param {any} kind */
    onLifecycle(kind) { handleRop3SessionLifecycle(c, kind); },
    getSnapshot() { return snapshotRop3Session(c); },
    dispose() { disposeSession(c); },
  });
}
