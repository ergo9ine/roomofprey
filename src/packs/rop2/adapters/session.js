// @ts-check
/**
 * Pack-2 session host on the shared runtime kernel: host-context construction,
 * patch-policy resolution & restore, the browser boot sequence, adapter
 * mounting, the rAF pump handoff, page lifecycle and idempotent teardown.
 */

import { createGate, clampTouchToFrame } from '../../../runtime/shell.js';
import { PACK_MEMORY_BUDGETS } from '../../../platform/adapters/resource-scope.js';
import { ROP2_PACK } from '../../../game/packs/rop2-pack.js';
import { ROP2_HUD_DESCRIPTOR } from '../../../platform/classic/native-hud.js';
import { Rop2Renderer } from '../presentation/render/index.js';
import { attachRop2Display } from '../../../platform/classic/rop1-display.js';
import {
  DEFAULT_ROP2_PATCH_POLICY,
  STRICT_ORIGINAL_ROP2_POLICY,
  getActiveRoP2PatchPolicy,
  resolveRoP2PatchPolicy,
} from '../domain/patches/policy.js';
import { installRoP2MenuFrameRate } from '../domain/cadence.js';
import { createRoP2Boot } from './boot.js';
import {
  bindRop2SessionActivePolicy,
  createRop2HostState,
  disposePreviousRop2Session,
  initRop2RuntimeFields,
  readRop2WallMs,
} from './state.js';
import { disposeRop2HostStack, installRop2HostStack } from './stack.js';

const ROP2_DEFAULT_HREF = 'http://127.0.0.1/';

/**
 * @param {string} search
 * @returns {'strict-original' | 'patched' | null}
 */
function readRop2PatchModeParam(search) {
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
 * Resolve the boot patch policy while honoring createPackRuntime's
 * explicit `patchMode` (which defaults to `patched`); an in-process
 * `setActiveRoP2PatchPolicy` still wins when no URL/option pinned a mode.
 * @param {any} options
 * @param {any} hostOptions
 * @param {() => string} locationSearch
 * @returns {any}
 */
function resolveRop2SessionPatchPolicy(options, hostOptions, locationSearch) {
  if (hostOptions?.patchPolicy) return hostOptions.patchPolicy;
  const search = typeof hostOptions?.search === 'string' && hostOptions.search.length > 0
    ? hostOptions.search : locationSearch();
  const param = readRop2PatchModeParam(search);
  if (param === 'strict-original') return STRICT_ORIGINAL_ROP2_POLICY;
  if (param === 'patched') return DEFAULT_ROP2_PATCH_POLICY;
  if (options?.patchMode === 'strict-original' || hostOptions?.patchMode === 'strict-original') {
    return STRICT_ORIGINAL_ROP2_POLICY;
  }
  if (hostOptions?.patchMode === 'patched') return DEFAULT_ROP2_PATCH_POLICY;
  return getActiveRoP2PatchPolicy();
}

/**
 * @param {any} win
 * @param {'href' | 'search'} key
 * @returns {string}
 */
function readRop2LocationPart(win, key) {
  const value = win?.location?.[key] ?? globalThis.location?.[key];
  if (key === 'search') return typeof value === 'string' ? value : '';
  return typeof value === 'string' && value.length > 0 ? value : ROP2_DEFAULT_HREF;
}

/**
 * @param {any} target
 * @param {any} canvas
 * @returns {boolean}
 */
function isRop2NonMarginTarget(target, canvas) {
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
function createRop2MarginTapController({ doc, canvas, shell, signal }) {
  if (shell && typeof shell.setMarginTapHandler === 'function') {
    return (fn) => shell.setMarginTapHandler(fn);
  }
  /** @type {any} */ let listener = null;
  /** @type {any} */ let handler = null;
  const detach = () => {
    if (listener && doc && typeof doc.removeEventListener === 'function') {
      try { doc.removeEventListener('pointerdown', listener); } catch { /* expected: mocked document during teardown */ }
    }
    listener = null;
    handler = null;
  };
  const setMarginTapHandler = /** @param {any} fn */ (fn) => {
    detach();
    handler = typeof fn === 'function' ? fn : null;
    if (!handler || !doc || typeof doc.addEventListener !== 'function') return;
    listener = /** @param {any} event */ (event) => {
      try {
        if (!handler) return;
        if (isRop2NonMarginTarget(event.target, canvas)) return;
        const rect = canvas?.getBoundingClientRect?.();
        if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
        const rawX = ((event.clientX - rect.left) * 240) / rect.width;
        const rawY = ((event.clientY - rect.top) * 400) / rect.height;
        const clamped = clampTouchToFrame({ x: rawX, y: rawY }, 240, 400);
        if (clamped) handler(clamped, event);
      } catch {
        /* expected: margin tap routing is best-effort */
      }
    };
    doc.addEventListener('pointerdown', listener);
  };
  signal?.addEventListener?.('abort', detach, { once: true });
  return setMarginTapHandler;
}

/**
 * @param {any} doc
 * @returns {(id: string, control: string, label: string) => any}
 */
function createRop2ControlButtonFactory(doc) {
  const controls = typeof doc?.querySelector === 'function' ? doc.querySelector('.controls') : null;
  return (id, control, label) => {
    if (!doc || typeof doc.createElement !== 'function') return null;
    const button = doc.createElement('button');
    button.type = 'button';
    button.id = id;
    button.setAttribute('data-rop2-control', control);
    button.textContent = label;
    if (controls && typeof controls.append === 'function') controls.append(button);
    else if (controls && typeof controls.appendChild === 'function') controls.appendChild(button);
    return button;
  };
}

/**
 * Build the shared host context `c` with every required PackInstance base key.
 * @param {import('../../../runtime/ports.js').RuntimePorts} ports
 * @param {Record<string, any>} options
 * @returns {any}
 */
function createRop2SessionContext(ports, options) {
  const hostOptions = options.hostOptions ?? options;
  const shell = hostOptions.shell ?? null;
  const doc = hostOptions.doc ?? globalThis.document ?? null;
  const win = hostOptions.win ?? globalThis.window ?? null;
  const canvas = shell?.canvas ?? ports.surface?.canvas ?? doc?.getElementById?.('game') ?? null;
  const gate = createGate();
  const token = gate.issue();
  const sessionAbort = new AbortController();
  const sessionSignal = sessionAbort.signal;
  const locationHref = () => readRop2LocationPart(win, 'href');
  const locationSearch = () => readRop2LocationPart(win, 'search');
  const patchPolicy = resolveRop2SessionPatchPolicy(options, hostOptions, locationSearch);
  const restoreActivePolicy = bindRop2SessionActivePolicy(patchPolicy);
  const notify = /** @param {any} message */ (message) => {
    try { ports.diag?.setStatus?.(String(message ?? '')); } catch { /* expected: status is best-effort */ }
  };
  const reportError = /** @param {any} error @param {any} tok */ (error, tok) => {
    try { ports.diag?.reportError?.(error, tok); } catch { /* expected: diag report is best-effort */ }
  };
  const renderer = new Rop2Renderer(canvas, { assetLoadTimeoutMs: 0, maxCacheBytes: PACK_MEMORY_BUDGETS[2] });
  renderer.setEffectsHost({ playBg() {}, playEffect() {}, notify });
  const setMarginTapHandler = createRop2MarginTapController({ doc, canvas, shell, signal: sessionSignal });
  const INSPECT = options.inspect === true;
  const c = {
    GAME_PACK: ROP2_PACK,
    INSPECT,
    canvas,
    doc,
    win,
    ports,
    shell,
    eventLogicalPoint: /** @param {any} event */ (event, lw = 240, lh = 400) => ports.input.projectClientPoint(event, lw, lh),
    fetchJson: /** @param {any} rel */ (rel) => ports.net.fetchJson(String(rel)),
    gate,
    token,
    inspectorEl: doc?.getElementById?.('inspector') ?? null,
    isPrimaryPointerButton: /** @param {any} event */ (event) => ports.input.isPrimaryButton(event),
    locationHref,
    locationSearch,
    mkButton: createRop2ControlButtonFactory(doc),
    notify,
    patchPolicy,
    renderer,
    reportError,
    restoreActivePolicy,
    rop2: null,
    rop2Hud: ROP2_PACK.hud ?? ROP2_HUD_DESCRIPTOR,
    rop2Status: /** @param {any} message */ (message) => { if (c.INSPECT) notify(message); },
    sessionAbort,
    sessionSignal,
    setMarginTapHandler,
    startBtn: doc?.getElementById?.('btn-start') ?? null,
    newcycleBtn: doc?.getElementById?.('btn-newcycle') ?? null,
    state: createRop2HostState({ patchPolicy }),
    booted: false,
    disposed: false,
  };
  return c;
}

/**
 * @param {any} c
 * @returns {void}
 */
function disposePreviousRop2Hosts(c) {
  if (c.shell) disposePreviousRop2Session(c.shell);
  if (c.canvas && c.canvas !== c.shell) disposePreviousRop2Session(c.canvas);
}

/**
 * @param {any} c
 * @returns {void}
 */
function installRop2SessionDisposePointers(c) {
  const fn = () => disposeSession(c);
  c._rop2DisposeFn = fn;
  if (c.canvas) c.canvas._rop2Dispose = fn;
  if (c.shell && c.shell !== c.canvas) c.shell._rop2Dispose = fn;
}

/**
 * @param {any} c
 * @returns {void}
 */
function clearRop2SessionDisposePointers(c) {
  const fn = c._rop2DisposeFn;
  if (!fn) return;
  if (c.canvas?._rop2Dispose === fn) delete c.canvas._rop2Dispose;
  if (c.shell && c.shell !== c.canvas && c.shell._rop2Dispose === fn) delete c.shell._rop2Dispose;
  c._rop2DisposeFn = null;
}

/**
 * @param {any} c
 * @param {any} rop2
 * @returns {boolean}
 */
function prepareRop2BootCanvas(c, rop2) {
  const display = c.canvas ? attachRop2Display(c.canvas) : null;
  c.state.session.display = display;
  if (display) c.renderer.installPresentation(display);
  if (c.canvas?.dataset) {
    c.canvas.dataset.game = '2';
    c.canvas.dataset.rop2PatchMode = c.patchPolicy.mode;
    c.canvas.dataset.rop2State = 'title';
    c.canvas.dataset.rop2Scene = String(rop2.sceneId);
    c.canvas.dataset.rop2Font = rop2.fontRenderable ? 'hnf' : 'audit';
    c.canvas.dataset.rop2Map = String(rop2.mapId);
  }
  if (c.renderer.ctx && c.canvas) {
    c.renderer.ctx.globalAlpha = 1;
    c.renderer.ctx.fillStyle = '#000';
    c.renderer.ctx.fillRect(0, 0, c.canvas.width, c.canvas.height);
  }
  c.renderer.present?.();
  if (!c.gate.isCurrent(c.token)) return false;
  if (c.startBtn) c.startBtn.hidden = true;
  if (c.newcycleBtn) c.newcycleBtn.hidden = true;
  return true;
}

/** @param {any} savedProfile */ function isRop2ProfileReadFailure(savedProfile) {
  return Boolean(savedProfile && (savedProfile.via === 'error' || savedProfile.readFailed === true));
}

/** @param {any} c */ function isRop2B19Enabled(c) {
  return resolveRoP2PatchPolicy(c?.patchPolicy)?.isEnabled?.('ROP2-B19') === true;
}

/**
 * @param {any} session
 * @returns {any}
 */
function liveRop2ProfileForRecovery(session) {
  return session?.exportProfile?.()
    ?? (session?.profile ? { options: session.getRoP2Options?.(), endings: session.profile.endings, smsAgreeCount: session.profile.didAgreeSmsCnt } : null);
}

/**
 * @param {any} c
 * @param {any} savedProfile
 * @param {number} editedMask
 * @returns {void}
 */
function installRecoveredRop2Profile(c, savedProfile, editedMask) {
  const session = c.rop2?.session;
  const live = liveRop2ProfileForRecovery(session);
  const options = Array.isArray(savedProfile.options)
    ? savedProfile.options.map(/** @param {any} v @param {any} i */ (v, i) => ((editedMask & (1 << i)) && Number.isInteger(live?.options?.[i]) ? live.options[i] : v))
    : live?.options;
  const endings = Array.isArray(savedProfile.endings)
    ? savedProfile.endings.map(/** @param {any} b @param {any} i */ (b, i) => ((b | (live?.endings?.[i] ?? 0)) & 0xff))
    : (live?.endings ?? [0, 0, 0, 0]);
  const smsAgreeCount = Math.max(((savedProfile.smsAgreeCount ?? savedProfile.didAgreeSmsCnt ?? 0) | 0) & 0xff, ((live?.smsAgreeCount ?? live?.didAgreeSmsCnt ?? 0) | 0) & 0xff);
  const installed = session.importRoP2Profile({ options, endings, smsAgreeCount, didAgreeSmsCnt: smsAgreeCount });
  c.applyRoP2OptionIntents?.(installed.options);
}

/** @param {any} c */ function armRop2PendingProfileRecovery(c) {
  if (!c) return;
  let editedMask = 0;
  const recover = () => {
    if (c.recoverRop2PendingProfile !== recover) return true;
    let savedProfile;
    try { savedProfile = c.state.session.host.saves.loadProfile(); } catch (/** @type {any} */ error) {
      if (c.canvas?.dataset) c.canvas.dataset.rop2SaveError = String(error?.message ?? error);
      return false;
    }
    if (isRop2ProfileReadFailure(savedProfile)) {
      if (c.canvas?.dataset) c.canvas.dataset.rop2SaveError = 'rop2 host: profile read failed';
      return false;
    }
    if (savedProfile && savedProfile.via !== 'default') {
      installRecoveredRop2Profile(c, savedProfile, editedMask);
    }
    delete c.recoverRop2PendingProfile;
    if (c.canvas?.dataset) {
      delete c.canvas.dataset.rop2SaveError;
      if (!c.rop2?.pendingProfileSave) delete c.canvas.dataset.rop2OptionSaveFailed;
    }
    return true;
  };
  recover.markRow = /** @param {any} row */ (row) => { if (Number.isInteger(row) && row >= 0 && row < 7) editedMask |= (1 << row); };
  c.recoverRop2PendingProfile = recover;
}

/**
 * Restore persisted Pack-2 profile options/endings or write initial defaults.
 * @param {any} c
 * @returns {void}
 */
export function restoreRop2SavedProfile(c) {
  const host = c.state.session.host;
  let profileReadOk = false;
  try {
    const savedProfile = host.saves.loadProfile();
    profileReadOk = true;
    if (isRop2ProfileReadFailure(savedProfile) && isRop2B19Enabled(c)) {
      armRop2PendingProfileRecovery(c);
      c.applyRoP2OptionIntents(null);
      if (c.canvas?.dataset) c.canvas.dataset.rop2SaveError = 'rop2 host: profile read failed';
      return;
    }
    delete c.recoverRop2PendingProfile;
    if (savedProfile && savedProfile.via !== 'default') {
      const installed = c.rop2.session.importRoP2Profile(savedProfile);
      c.applyRoP2OptionIntents(installed.options);
    } else {
      c.applyRoP2OptionIntents(null);
      c.persistRoP2Profile();
    }
  } catch (/** @type {any} */ error) {
    if (!profileReadOk && isRop2B19Enabled(c)) {
      armRop2PendingProfileRecovery(c);
      try { c.applyRoP2OptionIntents?.(null); } catch { /* expected: partial harness */ }
    }
    if (c.canvas?.dataset) c.canvas.dataset.rop2SaveError = String(error?.message ?? error);
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function mountRop2InitialAdapters(c) {
  const host = c.state.session.host;
  host.saves.mount();
  host.audio.mount();
  host.select.mount();
  host.acquisition.mount();
  restoreRop2SavedProfile(c);
}

/**
 * P2-G01: boot milestones reach `#status` in normal mode too. Gameplay
 * toasts stay INSPECT-gated via `rop2Status`, but the loading sentence
 * written at boot (`c.notify('검은방 2 자료를 불러오는 중…')`) must be
 * cleared once the splash/title owns the frame (#status stays visually
 * hidden via the `.sr-only` CSS), and the shared `#boot-loading` node is
 * retired so it cannot linger over the title.
 * @param {any} c
 * @returns {void}
 */
function clearRop2BootStatus(c) {
  try { c.notify(''); } catch { /* expected: status is best-effort */ }
  try {
    const el = c.doc?.getElementById?.('boot-loading');
    if (el) {
      if (typeof el.remove === 'function') el.remove();
      else {
        el.hidden = true;
        if (el.style) el.style.display = 'none';
      }
    }
  } catch { /* expected: boot node may already be gone */ }
}

/**
 * @param {any} c
 * @returns {void}
 */
function finishRop2BootMount(c) {
  installRoP2MenuFrameRate();
  c.state.session.host.title.mount({ splash: true });
  clearRop2BootStatus(c);
  const rop2BootAt = Date.now();
  c.state.frame.due = rop2BootAt + 10;
  c.state.frame.lastSample = rop2BootAt;
  void c.ensureRop2HostArt().catch(/** @param {any} error */ (error) => {
    if (c.canvas?.dataset) c.canvas.dataset.rop2HostArtError = String(error?.message ?? error);
  });
  c.state.input.hostBoundary = c.ports.input.bindGestureBoundary({
    gesture: c.state.input.gesture,
    isLive: () => c.rop2InputLive(),
    point: c.eventLogicalPoint,
    release: () => {},
    signal: c.sessionSignal,
  });
  if (typeof requestAnimationFrame === 'function') c.state.frame.pumpRaf = requestAnimationFrame(c.rop2Pump) || 0;
  c.installRop2LifecycleListeners();
  c.installRop2MenuKeyListener();
  c.installRop2InputListeners();
  if (c.INSPECT) c.mountRoP2InspectHarness();
  c.booted = true;
}

/**
 * @param {any} c
 * @param {any} [rop2]
 * @returns {null}
 */
function abortRop2Boot(c, rop2 = null) {
  c.restoreActivePolicy?.();
  try { rop2?.dispose?.(); } catch { /* expected: aborted boot teardown */ }
  return null;
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
async function bootRop2SessionCore(c) {
  disposePreviousRop2Hosts(c);
  installRop2SessionDisposePointers(c);
  c.notify('검은방 2 자료를 불러오는 중…');
  const rop2 = await createRoP2Boot({
    renderer: c.renderer,
    fetchJson: c.fetchJson,
    href: c.locationHref(),
    setStatus: c.notify,
    policy: c.patchPolicy,
  });
  if (c.disposed || !c.gate.isCurrent(c.token)) return abortRop2Boot(c, rop2);
  initRop2RuntimeFields(rop2);
  c.rop2 = rop2;
  if (!prepareRop2BootCanvas(c, rop2)) return abortRop2Boot(c, rop2);
  installRop2HostStack(c);
  mountRop2InitialAdapters(c);
  finishRop2BootMount(c);
  return snapshotRop2Session(c);
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
async function bootRop2Session(c) {
  if (c.disposed) return null;
  if (c.booted) return snapshotRop2Session(c);
  try {
    return await bootRop2SessionCore(c);
  } catch (error) {
    disposeSession(c);
    if (c.startBtn) c.startBtn.disabled = true;
    c.reportError(error, c.token);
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
  disposeRop2HostStack(c);
  clearRop2SessionDisposePointers(c);
}

/**
 * @param {any} c
 * @param {any} input
 * @returns {boolean}
 */
function handleRop2SessionInput(c, input) {
  if (c.disposed || !c.booted || !input) return false;
  if (input.kind === 'keydown') {
    const event = input.event ?? input;
    c.handleRop2MenuKeydown?.(event);
    c.handleRop2Keydown?.(event);
    return true;
  }
  if (input.kind === 'keyup') {
    c.handleRop2Keyup?.(input.event ?? input);
    return true;
  }
  if (input.kind === 'tap' && typeof c.routeRoP2LogicalTap === 'function') {
    c.routeRoP2LogicalTap(input.x | 0, input.y | 0);
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
function recordRop2SessionError(c, error) {
  try {
    if (c.canvas?.dataset) c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  } catch {
    /* expected: detached canvas */
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function stepRop2Session(c) {
  if (c.disposed || !c.booted || typeof c.rop2FrameOwnerOnce !== 'function') return;
  try {
    const pending = c.rop2FrameOwnerOnce(readRop2WallMs(c));
    if (pending && typeof pending.catch === 'function') pending.catch(/** @param {any} error */ (error) => recordRop2SessionError(c, error));
  } catch (error) {
    recordRop2SessionError(c, error);
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function paintRop2Session(c) {
  if (c.disposed || !c.booted || typeof c.rop2PaintFrame !== 'function') return;
  try {
    c.rop2PaintFrame({ scheduled: true });
  } catch (error) {
    recordRop2SessionError(c, error);
  }
}

/**
 * @param {any} c
 * @param {string} kind
 * @returns {void}
 */
function handleRop2SessionLifecycle(c, kind) {
  if (c.disposed || !c.booted) return;
  if (kind === 'hidden' || kind === 'pagehide') c.rop2OnAppHide?.();
  else if (kind === 'visible' || kind === 'pageshow') c.rop2OnAppShow?.();
}

/**
 * @param {any} c
 * @returns {any}
 */
function snapshotRop2Session(c) {
  const ds = c.canvas?.dataset ?? {};
  return Object.freeze({
    pack: 2,
    state: c.disposed ? 'disposed' : (c.booted ? (ds.rop2State ?? 'title') : 'idle'),
    scene: ds.rop2Scene ?? null,
    map: ds.rop2Map ?? null,
    ports: Boolean(c.ports),
  });
}

/**
 * Create the canonical PackInstance for Pack 2 over the runtime ports.
 * @param {import('../../../runtime/ports.js').RuntimePorts} ports
 * @param {Record<string, any>} [options]
 * @returns {any}
 */
export function createRop2SessionHost(ports, options = {}) {
  const c = createRop2SessionContext(ports, options);
  options.runtimeScope?.addCleanup?.(() => disposeSession(c));
  return Object.freeze({
    boot: () => bootRop2Session(c),
    step() { stepRop2Session(c); },
    paint() { paintRop2Session(c); },
    /** @param {any} input */ handleInput(input) { return handleRop2SessionInput(c, input); },
    /** @param {any} kind */ onLifecycle(kind) { handleRop2SessionLifecycle(c, kind); },
    getSnapshot() { return snapshotRop2Session(c); },
    dispose() { disposeSession(c); },
  });
}
