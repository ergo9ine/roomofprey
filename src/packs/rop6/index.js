/**
 * Pack 6 (`회색도시 2` / Gray City 2) canonical pack entrypoint.
 *
 * Exports `ROP6_DESCRIPTOR`, `ROP6_PLUGIN`, `startRoP6(shell)`, and `bootPack6()`.
 * Extracted cleanly from `src/app.js` during Phase 2C Wave 1 cutover with zero
 * cross-pack imports and a single canonical decode-worker URL anchor.
 */

import { createPackPlugin } from '../../platform/contracts/pack-plugin.js';
import { createHostShell } from '../../platform/shell/host-shell.js';
import { navigateToPackSelector } from '../../runtime/shell.js';
import { createPackRuntime } from '../../runtime/runtime.js';
import { packMemoryBudget } from '../../platform/adapters/resource-scope.js';
import { ROP6_DESCRIPTOR } from './descriptor.js';
import { installRop6HostStack } from './host/stack.js';
import {
  bootRop6Session,
  createRop6AudioElementFn,
  createRop6CanvasPoint,
  createRop6DpSurface,
  createRop6DrawableFn,
  createRop6LoadingIndicator,
  createRop6Measure,
  createRop6DsSet,
  createRop6Ph2Landed,
  createRop6SessionContext,
  createRop6TitleHostsBoot,
  measureRop6Surface,
  mountRop6ShellDom,
  mountRop6Storage,
  publishRop6BootStatus,
  publishRop6GuestStop,
  publishRop6LandingStatus,
  publishRop6Ph2State,
  publishRop6ResumeDatasets,
  readRop6ResumeBoot,
  rop6RefusalOf,
  scheduleRop6BootReady } from './host/session-boot.js';
import {
  acquireRoP6PatchPolicy,
  createRop6CanvasHelpers,
  installRoP6EscapeHandler,
  releaseRoP6PatchPolicy,
  rememberRoP6BootOptions,
  rop6FaRecordPaintStats,
  rop6PaintCoverLayer } from './host/state.js';
import { ROP6_DATA_BASE, parseRoP6MenuForms, roP6FullViewFrame, ROP6_TITLE_FONTS } from './host/boot.js';
import { createRoP6RobustHost, rop6HttpError, paintRoP6Refusal } from './core/session-resilience.js';
import { ROP6_ID_HIDDEN } from './ui/forms.js';
import { createRoP6AudioHost } from './ui/audio-host.js';
import { createRoP6Stepper, createRoP6TickClock } from './core/stepper.js';
import { createRoP6Ph2Profile, createRoP6RangeFetch, rop6Ph2RegisterProfile } from './resources/asset-transport.js';
import { rop6Ph2PageDecoder } from './resources/decode-client.js';
import { rop6DismissTutorialTap } from './render/play-overlay.js';
import { captureRop6EntryPointer, hasRop6EntryModal } from './host/entry-modal.js';
import '../../platform/myst/index.js';

export { ROP6_DESCRIPTOR };

let rop6LastAudioDetach = null;
let rop6LastSessionDispose = null;

/**
 * Best-effort teardown of the previous Pack-6 session owner.
 * @returns {void}
 */
function rop6DisposePreviousSession() {
  if (rop6LastSessionDispose) {
    try { rop6LastSessionDispose(); } catch { /* expected: a previous session teardown is best-effort */ }
    rop6LastSessionDispose = null;
  }
  if (rop6LastAudioDetach) { rop6LastAudioDetach(); rop6LastAudioDetach = null; }
}

/**
 * @param {any} q
 * @param {any} make
 * @returns {any}
 */
function createRop6Ph2IfEnabled(q, make) {
  return q.get('rop6load') === 'legacy' ? null : make();
}

/**
 * @param {any} ac
 * @returns {any}
 */
function rop6SignalOrNull(ac) {
  return ac ? ac.signal : null;
}

/**
 * @param {any} ac
 * @returns {any}
 */
function createRop6ListenerOpts(ac) {
  return ac ? { signal: ac.signal } : undefined;
}

/**
 * @param {any} ac
 * @returns {any}
 */
function createRop6CaptureOpts(ac) {
  return ac ? { capture: true, signal: ac.signal } : true;
}

/**
 * @param {any} ac
 * @param {any} owner
 * @returns {any}
 */
function createRop6AudioDetachHook(ac, owner) {
  return () => {
    if (rop6LastAudioDetach === owner.fn) rop6LastAudioDetach = null;
    try { if (ac) ac.abort(); } catch { /* expected: the audio controller may already be aborted */ }
  };
}

/**
 * @param {any} c
 * @returns {void}
 */
function installRop6TitleAccountGate(c) {
  const ROP6_TITLE_ACCOUNT_LOAD_OFFSET = 812; // m_sgAccountLoadBtn (1_32.bin group; panel 776 anchors it at -37,655)
  const rop6AccountPortabilityActive = () => {
    try { const play = c.play; return play && play.net && play.net.sd && play.net.sd.apActive === 1; } catch { return false; }
  };
  const rop6TitleAccountLoadGate = () => {
    try {
      const form = c.titleHosts && c.titleHosts.form;
      if (!form || !Array.isArray(form.children)) return;
      const active = rop6AccountPortabilityActive();
      const visit = (node) => {
        if (!node) return;
        if (node.offset === ROP6_TITLE_ACCOUNT_LOAD_OFFSET) {
          const word = (node.idWord >>> 0) & ~ROP6_ID_HIDDEN;
          node.idWord = active ? word : (word | ROP6_ID_HIDDEN);
        }
        for (const child of node.children || []) visit(child);
      };
      for (const node of form.children) visit(node);
      c.canvas.dataset.rop6AccountLoad = active ? 'shown' : 'hidden:flag0';
    } catch { /* expected: a hostless title form never breaks the gate */ }
  };
  Object.assign(c, { ROP6_TITLE_ACCOUNT_LOAD_OFFSET, rop6TitleAccountLoadGate });
}

/**
 * The E12 §3.1 registration order: modal capture, talent, scene, trail,
 * episode, timing and the QX finger, then the resize owners.
 * @param {any} p
 * @returns {void}
 */
function installRop6PointerListeners(p) {
  const { canvas, listenerOpts, captureOpts, sessionAbort } = p;
  const {
    rop6ModalPointer, rop6EntryLostPointer, rop6TlOnDown, rop6TlOnMove, rop6TlOnCancel,
    onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onWheel,
    rop6PpDown, rop6PpMove, rop6PpCancel, rop6PpUpClear,
    rop6EpDown, rop6EpMove, rop6EpCancel, rop6TqDown, rop6TqCancel,
    rop6QxDown, rop6QxMove, rop6QxUp, rop6PpOnResize,
  } = p;
  try {
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) canvas.addEventListener(type, rop6ModalPointer, captureOpts);
  } catch { /* expected: listener registration is best-effort */ }
  canvas.addEventListener('lostpointercapture', rop6EntryLostPointer, captureOpts);
  canvas.addEventListener('pointerdown', rop6TlOnDown, listenerOpts);
  canvas.addEventListener('pointermove', rop6TlOnMove, listenerOpts);
  canvas.addEventListener('pointercancel', rop6TlOnCancel, listenerOpts);
  canvas.addEventListener('lostpointercapture', rop6TlOnCancel, listenerOpts);
  canvas.addEventListener('pointerdown', onPointerDown, listenerOpts);
  canvas.addEventListener('pointermove', onPointerMove, listenerOpts);
  canvas.addEventListener('pointerup', onPointerUp, listenerOpts);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('lostpointercapture', onPointerCancel);
  const wheelOpts = sessionAbort ? { passive: false, signal: sessionAbort.signal } : { passive: false };
  if (typeof onWheel === 'function') canvas.addEventListener('wheel', onWheel, wheelOpts);
  sessionAbort?.signal?.addEventListener('abort', () => {
    canvas.removeEventListener('lostpointercapture', rop6EntryLostPointer, captureOpts);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('lostpointercapture', onPointerCancel);
  }, { once: true });
  canvas.addEventListener('pointerdown', rop6PpDown, listenerOpts);
  canvas.addEventListener('pointermove', rop6PpMove, listenerOpts);
  canvas.addEventListener('pointercancel', rop6PpCancel, listenerOpts);
  canvas.addEventListener('pointerup', rop6PpUpClear, listenerOpts);
  canvas.addEventListener('pointerdown', rop6EpDown, listenerOpts);
  canvas.addEventListener('pointermove', rop6EpMove, listenerOpts);
  canvas.addEventListener('pointercancel', rop6EpCancel, listenerOpts);
  canvas.addEventListener('pointerdown', rop6TqDown, listenerOpts);
  canvas.addEventListener('pointercancel', rop6TqCancel, listenerOpts);
  canvas.addEventListener('lostpointercapture', rop6TqCancel, listenerOpts);
  canvas.addEventListener('pointerdown', rop6QxDown, listenerOpts);
  canvas.addEventListener('pointermove', rop6QxMove, listenerOpts);
  canvas.addEventListener('pointerup', rop6QxUp, listenerOpts);
  canvas.addEventListener('pointercancel', rop6QxUp, listenerOpts);
  canvas.addEventListener('lostpointercapture', rop6QxUp, listenerOpts);
  window.addEventListener('resize', rop6PpOnResize, listenerOpts);
  window.addEventListener('orientationchange', rop6PpOnResize, listenerOpts);
}

/**
 * @param {any} c
 * @returns {void}
 */
function installRop6SessionListeners(c) {
  const fi = c.frameInputHost;
  /**
   * Route capture phase pointers to the tools modal first and the entry guide second.
   * A captured guide press cancels any underlying pointer gesture.
   * @param {any} ev
   * @returns {void}
   */
  const rop6ModalPointer = (ev) => {
    if (c.toolsHost.modalActive()) {
      c.toolsHost.modalPointer(ev);
      return;
    }
    if (!c.gate.isCurrent(c.token) || c.rop6GuestStopped()) return;
    const captured = captureRop6EntryPointer(c.hostState, c.canvas, ev, c.tkRun);
    if (captured && ev.type === 'pointerdown' && typeof fi?.rop6GestureCancel === 'function') {
      try { fi.rop6GestureCancel(); } catch { /* expected: A cancel refusal never blocks the guide press. */ }
    }
  };
  /**
   * Forward a genuine pointer capture loss to the active entry guide.
   * The tools modal lane stays untouched on this fifth event.
   * @param {any} ev
   * @returns {void}
   */
  const rop6EntryLostPointer = (ev) => {
    if (!c.gate.isCurrent(c.token) || c.rop6GuestStopped()) return;
    captureRop6EntryPointer(c.hostState, c.canvas, ev, c.tkRun);
  };
  installRop6PointerListeners({
    canvas: c.canvas, listenerOpts: c.listenerOpts, captureOpts: c.captureOpts, sessionAbort: c.sessionAbort,
    rop6ModalPointer, rop6EntryLostPointer,
    rop6TlOnDown: c.rop6TlOnDown, rop6TlOnMove: c.rop6TlOnMove, rop6TlOnCancel: c.rop6TlOnCancel,
    onPointerDown: fi.onPointerDown, onPointerUp: fi.onPointerUp, onPointerMove: fi.onPointerMove, onPointerCancel: fi.onPointerCancel, onWheel: fi.onWheel,
    rop6PpDown: fi.rop6PpDown, rop6PpMove: fi.rop6PpMove, rop6PpCancel: fi.rop6PpCancel, rop6PpUpClear: fi.rop6PpUpClear,
    rop6EpDown: fi.rop6EpDown, rop6EpMove: fi.rop6EpMove, rop6EpCancel: fi.rop6EpCancel,
    rop6TqDown: c.rop6TqDown, rop6TqCancel: c.rop6TqCancel,
    rop6QxDown: c.rop6QxDown, rop6QxMove: c.rop6QxMove, rop6QxUp: c.rop6QxUp,
    rop6PpOnResize: fi.rop6PpOnResize });
}

/**
 * @param {any} c
 * @param {any} live
 * @returns {void}
 */
function installRop6SessionEscape(c, live) {
  installRoP6EscapeHandler({
    listenerOpts: c.listenerOpts,
    readState: () => ({
      isBlocked: !c.gate.isCurrent(c.token)
        || c.rop6GuestStopped()
        || c.rop6ModalActive()
        || c.rop6DpLoad.active
        || hasRop6EntryModal(c.hostState),
      mode: live.getMode(),
      hubScreenKind: c.hostState.hub.screen ? c.hostState.hub.screen.kind : null,
      overlayKind: c.rop6ActiveOverlayEscapeKind() }),
    onCloseOverlay: c.rop6CloseOverlayForEscape,
    onCloseSubscreen: c.rop6StepBackSubscreen,
    onExitToSelector: c.frameInputHost.rop6ExitToSelector });
}

/**
 * @param {any} c
 * @param {any} live
 * @returns {void}
 */
function exposeRop6HostHandle(c, live) {
  c.shell._rop6Host = Object.freeze({
    get mode() { return live.getMode(); },
    get play() { return live.getPlay(); },
    get boot() { return c.boot; },
    get titleHosts() { return c.titleHosts; },
    get refusal() { return c.frameInputHost.lastRefusal; },
    status: () => ({ mode: live.getMode(), state: c.canvas.dataset.rop6State, pixels: c.frameInputHost.pixels, refusal: c.frameInputHost.lastRefusal }),
    clock: () => ({ run: c.tkRun, granted: c.rop6TkStepper.ticks, forgiven: c.rop6TkStepper.forgiven, suspends: c.rop6TkStepper.suspends, suspended: c.rop6TkStepper.suspended, periodMs: c.rop6TkStepper.periodMs, maxCatchUp: c.rop6TkStepper.maxCatchUp, clockMs: c.rop6TkClock.ms }),
    dispose: c.frameInputHost.rop6SessionDispose });
}

/**
 * Lazily mount the inspect UI audit after session setup finishes.
 * The gate is rechecked after loading because mount subscribes to abort synchronously.
 * @param {any} c
 * @param {boolean} inspect
 * @returns {void}
 */
function scheduleRop6UiAuditMount(c, inspect) {
  /** @returns {boolean} */
  const open = () => {
    try {
      return Boolean(inspect)
        && c?.canvas?.ownerDocument?.documentElement?.dataset?.inspect === '1'
        && !c?.sessionAbort?.signal?.aborted
        && typeof c?.gate?.isCurrent === 'function'
        && Boolean(c.gate.isCurrent(c.token));
    } catch { return false; }
  };
  if (!open()) return;
  void import('./host/ui-audit-mount.js').then((mod) => {
    if (!open()) return;
    try { mod.mountRoP6UiAudit?.(c); } catch { /* expected: audit mount stays best effort */ }
  }).catch(() => { /* expected: audit loading never blocks the session */ });
}

/**
 * @param {any} c
 * @param {any} live
 * @param {any} x
 * @returns {void}
 */
function finishRop6Session(c, live, x) {
  x.setModal(c.rop6ModalActive);
  x.setGestureCancel(c.frameInputHost.rop6GestureCancel);
  c.rop6TitleAccountLoadGate();
  c.assetsHost.rop6DpFontStart();
  x.stopLoading();
  c.assetsHost.activate();
  publishRop6LandingStatus(c.notify, 'title'); // [P6-STATUS] boot landed on the title: clear the loading line
  c.frameInputHost.start();
  c.paintShell([{ key: 'entry', value: c.canvas.dataset.rop6Entry }, { key: 'title', value: c.canvas.dataset.rop6Title }, { key: 'surface', value: c.canvas.dataset.rop6Surface }]);
  installRop6SessionEscape(c, live);
  x.setDispose(c.frameInputHost.rop6SessionDispose);
  exposeRop6HostHandle(c, live);
}

/**
 * @param {any} rb
 * @param {any} readBody
 * @returns {any}
 */
function createRop6Fetchers(rb, readBody) {
  const fetchJson6 = (rel) => rb.net.run(rel, async () => {
    const response = await fetch(new URL(`${ROP6_DATA_BASE}${rel}`, location.href));
    if (!response.ok) throw rop6HttpError(response.status, `자료를 불러오지 못했습니다: ${rel}`);
    return JSON.parse(new TextDecoder().decode(await readBody(response)));
  });
  const fetchBytes6 = (rel) => rb.net.run(rel, async () => {
    const response = await fetch(new URL(`${ROP6_DATA_BASE}${rel}`, location.href));
    if (!response.ok) throw rop6HttpError(response.status, `자료를 불러오지 못했습니다: ${rel}`);
    return readBody(response);
  });
  return { fetchJson6, fetchBytes6 };
}

/**
 * @param {any} deps
 * @returns {any}
 */
function createRop6Ph2ProfileForBoot(deps) {
  return createRop6Ph2IfEnabled(deps.query, () => rop6Ph2RegisterProfile(deps.fetchBytes6, createRoP6Ph2Profile({
    fetchBytes: deps.fetchBytes6,
    fetchJson: deps.fetchJson6,
    fetchRange: createRoP6RangeFetch({
      base: new URL(ROP6_DATA_BASE, location.href).href,
      readBody: deps.readBody,
      signal: rop6SignalOrNull(deps.sessionAbort),
      onFailure: (rel, err) => {
        const status = err && Number.isInteger(err.rop6Status) ? err.rop6Status : null;
        deps.rb.net.failed(rel, status === null ? 'network' : 'http', status === null ? String((err && err.message) || err) : status);
      },
      onSuccess: (rel) => { deps.rb.net.ok(rel); } }),
    storeBudget: Math.floor(deps.budget * 0.30),
    decoder: rop6Ph2PageDecoder({ mode: deps.decodeMode === 'main' ? 'main' : 'auto', workerUrl: new URL('./resources/decode-worker.js', import.meta.url), workers: 'auto', coreOpts: { budgetBytes: Math.floor(deps.budget * 0.50) } }),
    defer: !deps.inspect,
    publish: deps.publish })));
}

export async function startRoP6(hostShell = null) {
  const host = hostShell ?? createHostShell({ pack: ROP6_DESCRIPTOR });
  const { canvas, startBtn, newcycleBtn, gate, notify, inspect: INSPECT } = host;
  rop6DisposePreviousSession();
  const ROP6_MEM_BUDGET = packMemoryBudget(6);
  const sessionAbort = typeof AbortController === 'function' ? new AbortController() : null;
  host.installFirstGestureImmersive?.({ signal: sessionAbort?.signal });
  const listenerOpts = createRop6ListenerOpts(sessionAbort);
  const captureOpts = createRop6CaptureOpts(sessionAbort);
  const token = host.issueRequest();
  const rop6PatchCtx = acquireRoP6PatchPolicy(hostShell);
  const patchPolicy = rop6PatchCtx.policy;
  canvas.dataset.rop6PatchMode = patchPolicy.mode;
  const refusalOf = rop6RefusalOf;
  let rop6DpLoadingStop = () => {};
  let rop6StorageNotice = null;
  let rop6Ph2Profile = null;
  let rop6AudioDetach = null;
  let rop6AudioHost = null;
  let rop6RbLife = null;
  let rop6Rb = null;
  const releaseBootResources = () => {
    releaseRoP6PatchPolicy(rop6PatchCtx);
    rop6DpLoadingStop();
    try { sessionAbort?.abort(); } catch { /* expected: the session controller may already be aborted */ }
    try { rop6StorageNotice?.stop?.(); } catch { /* expected: the notice may already be stopped */ }
    try { rop6AudioDetach?.(); } catch { /* expected: the audio gesture listeners may already be detached */ }
    // Title audio can start before the session publishes its normal disposer.
    try { rop6AudioHost?.dispose(); } catch { /* expected: the audio host may already be disposed */ }
    try { rop6RbLife?.detach?.(); } catch { /* expected: the lifecycle may already be detached */ }
    try { rop6Ph2Profile?.dispose?.(); rop6Ph2Profile?.fetchRange?.dispose?.(); rop6Ph2Profile?.store?.clear?.(); } catch { /* expected: the PH2 profile may already be torn down */ }
    try { rop6Rb?.dispose?.(); } catch { /* expected: the robust host may already be torn down */ }
  };
  try {
    notify('회색도시 2 자료를 불러오는 중…'); canvas.dataset.game = '6'; canvas.dataset.rop6State = 'boot';
    rop6StorageNotice = mountRop6Storage(canvas, startBtn, newcycleBtn).notice;
    const { shell, paintShell } = mountRop6ShellDom({ canvas, gate, token, INSPECT });
    const { rop6DpCss, rop6DpK, rop6DpMount } = createRop6DpSurface(canvas);
    const loading = createRop6LoadingIndicator({ canvas, gate, token });
    const { rop6DpRead, rop6DpLoad } = loading;
    rop6DpLoadingStop = loading.stop;
    const surface = measureRop6Surface(canvas, notify, paintShell);
    if (!surface) { releaseBootResources(); return; }
    rop6DpMount(surface.width, surface.height);
    const bootEl = document.getElementById('boot-loading'); if (bootEl) bootEl.hidden = true;
    loading.start();
    rop6Rb = createRoP6RobustHost({ win: window, doc: document, canvas, isCurrent: () => gate.isCurrent(token) });
    const { fetchJson6, fetchBytes6 } = createRop6Fetchers(rop6Rb, rop6DpRead);
    const rop6ResumeBoot = readRop6ResumeBoot(rop6Rb); publishRop6ResumeDatasets(canvas, rop6ResumeBoot);
    const rop6Ph2Q = new URLSearchParams(location.search);
    const rop6Ph2Publish = (pf) => { canvas.dataset.rop6Ph2Load = pf.describe(); canvas.dataset.rop6Ph2Decode = pf.decoder.describe(); };
    rop6Ph2Profile = createRop6Ph2ProfileForBoot({ query: rop6Ph2Q, fetchBytes6, fetchJson6, readBody: rop6DpRead, sessionAbort, rb: rop6Rb, budget: ROP6_MEM_BUDGET, decodeMode: rop6Ph2Q.get('rop6decode'), inspect: INSPECT, publish: rop6Ph2Publish });
    publishRop6Ph2State(rop6Ph2Profile, rop6Ph2Publish, canvas);
    const boot = await bootRop6Session({ canvas, gate, token, notify, fetchJson6, fetchBytes6, surface, resumeBoot: rop6ResumeBoot, patchPolicy, releasePatch: () => releaseRoP6PatchPolicy(rop6PatchCtx), stopLoading: rop6DpLoadingStop, paintShell, refusalOf, rop6DpMount });
    if (!boot) { releaseBootResources(); return; }
    publishRop6BootStatus(canvas, boot);
    const rop6Ph2Landed = createRop6Ph2Landed({ canvas, gate, token, boot, resumeBoot: rop6ResumeBoot });
    scheduleRop6BootReady(boot, { landed: rop6Ph2Landed, gate, token, canvas, refusalOf });
    const ctx2d = boot.ctx2dOf();
    const ROP6_DESIGN = Object.freeze({ w: 1280, h: 768 });
    const { rop6PpCss, rop6PpRect, rop6PpText } = createRop6CanvasHelpers({ getCanvas: () => canvas, getCtx: () => ctx2d });
    const measure = createRop6Measure(ctx2d);
    const rop6DsSet = createRop6DsSet(canvas);
    rop6AudioHost = createRoP6AudioHost({ doc: document, win: window });
    const rop6CreateAudioElement = createRop6AudioElementFn(rop6AudioHost, INSPECT);
    const rop6AudioAc = typeof AbortController === 'function' ? new AbortController() : null;
    const rop6AudioDetachOwner = { fn: null };
    rop6AudioDetach = createRop6AudioDetachHook(rop6AudioAc, rop6AudioDetachOwner);
    const rop6AudioGesture = (e) => { if (e && e.isTrusted === false) return; if (rop6Rb.guestStopped()) return; if (!gate.isCurrent(token)) { rop6AudioDetach(); return; } try { rop6AudioHost.unlock(); } catch { /* expected: unlock is best-effort */ } try { rop6AudioHost.resume(); } catch { /* expected: resume is best-effort */ } };
    rop6AudioDetachOwner.fn = rop6AudioDetach;
    rop6LastAudioDetach = rop6AudioDetach;
    if (!INSPECT) for (const ev of ['pointerup', 'click', 'touchend', 'keydown']) document.addEventListener(ev, rop6AudioGesture, rop6AudioAc ? { capture: true, signal: rop6AudioAc.signal } : true);
    if (!INSPECT) window.addEventListener('focus', () => { if (rop6Rb.guestStopped()) return; if (!gate.isCurrent(token)) { rop6AudioDetach(); return; } try { rop6AudioHost.resume(); } catch { /* expected: focus resume is best-effort */ } }, rop6AudioAc ? { signal: rop6AudioAc.signal } : undefined);
    const rop6TkStepper = createRoP6Stepper();
    const rop6TkClock = createRoP6TickClock();
    let rop6TkRun = 0, mode = 'title', play = null, titleHosts = null, rop6TmAudioEndedHook = null;
    rop6RbLife = rop6Rb.attach({
      getPlay: () => play,
      media: () => document.querySelectorAll('#rop6-audio audio'),
      onHide: () => { if (!INSPECT) rop6AudioHost.hide(); rop6TkStepper.suspend(); },
      onShow: () => { if (rop6GuestStopped()) return; if (!INSPECT) rop6AudioHost.resume(); rop6TkStepper.resume(); },
    });
    let rop6GestureCancelHook = null;
    const rop6GuestStopped = () => rop6Rb.guestStopped();
    let rop6ModalActive = () => false;
    const rop6GuestInputAllowed = () => !rop6GuestStopped() && !rop6ModalActive();
    const rop6LatchGuestStop = (reason) => publishRop6GuestStop(reason, { rb: rop6Rb, stepper: rop6TkStepper, inspect: INSPECT, audioHost: rop6AudioHost, getHook: () => rop6GestureCancelHook });
    titleHosts = await createRop6TitleHostsBoot({ canvas, fetchBytes6, fetchJson6, boot, patchPolicy, refusalOf, audioHost: rop6AudioHost, onAudioEnded: (bus, slot) => { if (rop6TmAudioEndedHook) rop6TmAudioEndedHook(bus, slot); }, createDrawable: createRop6DrawableFn(), createAudioElement: rop6CreateAudioElement, onTitleHosts: (hosts) => { titleHosts = hosts; } });
    const rop6SessionDisposeRef = { value: null };
    const accessors = { getPlay: () => play, setPlay: (value) => { play = value; }, getMode: () => mode, setMode: (value) => { mode = value; }, getTitleHosts: () => titleHosts, getTkRun: () => rop6TkRun, setTkRun: (value) => { rop6TkRun = value; } };
    const c = createRop6SessionContext({
      canvas, ctx2d, boot, surface, gate, token, notify, INSPECT, design: ROP6_DESIGN, rop6PatchCtx, patchPolicy, refusalOf, ROP6_MEM_BUDGET, ROP6_TITLE_FONTS, ROP6_PLAY_FONT_SIZE: 14, canvasPoint: createRop6CanvasPoint(canvas), rop6Ph2Landed, listenerOpts, captureOpts, sessionAbort,
      rop6DpCss, rop6DpK, rop6DpMount, rop6DpRead, rop6DpLoad, rop6DpLoadingStop, fetchBytes6, fetchJson6, resumeBoot: rop6ResumeBoot, rop6Ph2Profile, shell, paintShell, rb: rop6Rb, rop6TkStepper, rop6TkClock,
      measure, rop6PpCss, rop6PpRect, rop6PpText, rop6DsSet, rop6AudioHost, audioDetach: rop6AudioDetach, rop6GuestStopped, rop6LatchGuestStop, rop6GuestInputAllowed, rop6DismissTutorialTap, roP6FullViewFrame, window,
    }, accessors);
    Object.assign(c, {
      formBytes: new Map(), parseMenuForms: parseRoP6MenuForms, paintCoverLayer: rop6PaintCoverLayer, recordPaintStats: rop6FaRecordPaintStats, getRbLife: () => rop6RbLife, getStorageNotice: () => rop6StorageNotice, dpLoadingStop: rop6DpLoadingStop,
      releasePatchPolicy: () => releaseRoP6PatchPolicy(rop6PatchCtx), onDisposed: () => { if (rop6LastSessionDispose === rop6SessionDisposeRef.value) rop6LastSessionDispose = null; },
      navigateToSelector: () => navigateToPackSelector(), rop6ModalActive: () => false, rop6GestureCancelHook: null });
    installRop6TitleAccountGate(c);
    installRop6HostStack(c); rop6TmAudioEndedHook = c.rop6TmAudioEnded;
    installRop6SessionListeners(c);
    finishRop6Session(c, accessors, { setModal: (fn) => { rop6ModalActive = fn; }, setGestureCancel: (fn) => { rop6GestureCancelHook = fn; }, stopLoading: rop6DpLoadingStop, setDispose: (fn) => { rop6SessionDisposeRef.value = fn; rop6LastSessionDispose = fn; } });
    scheduleRop6UiAuditMount(c, INSPECT);
  } catch (error) {
    releaseBootResources();
    if (!gate.isCurrent(token)) return;
    canvas.dataset.rop6State = 'refused';
    canvas.dataset.rop6Refusal = refusalOf(error);
    notify('회색도시 2 시작에 실패했습니다.');
    paintRoP6Refusal(canvas, '회색도시 2 시작에 실패했습니다.', canvas.dataset.rop6Refusal);
  }
}


export async function bootPack6(options = {}) {
  const portOptions = {
    ...(options.portOptions ?? {}),
    media: { unlockOnGesture: false, ...(options.portOptions?.media ?? {}) },
    storage: { storageMode: 'memory', ...(options.portOptions?.storage ?? {}) },
  };
  const runtime = createPackRuntime({
    plugin: ROP6_PLUGIN,
    ports: options.ports ?? null,
    portOptions,
    options: { ...options },
    win: options.win ?? null,
    doc: options.doc ?? null,
  });
  await runtime.boot();
  const handle = runtime.getSnapshot();
  let disposed = false;
  return Object.freeze({
    ...handle,
    runtime,
    dispose() {
      if (disposed) return;
      disposed = true;
      runtime.dispose();
    },
  });
}

export const ROP6_PLUGIN = createPackPlugin({
  descriptor: ROP6_DESCRIPTOR,
  create(ports, options = {}) {
    let activeHost = null;
    let disposed = false;
    const hostHandle = () => {
      if (typeof document === 'undefined') return null;
      return document.getElementById('rop6-shell')?._rop6Host ?? null;
    };
    return {
      async boot() {
        if (disposed) return null;
        const baseOpts = options.hostOptions ?? options;
        const hostOptions = {
          ...baseOpts,
          ...(options.patchMode !== undefined && baseOpts.patchMode === undefined ? { patchMode: options.patchMode } : {}),
          ...(options.inspect !== undefined && baseOpts.inspect === undefined ? { inspect: options.inspect } : {}),
        };
        activeHost = hostOptions.shell ?? createHostShell({ pack: ROP6_DESCRIPTOR, ...hostOptions });
        if (activeHost && hostOptions) rememberRoP6BootOptions(activeHost, hostOptions);
        await startRoP6(activeHost);
        return hostHandle();
      },
      step() {
        return hostHandle()?.clock?.() ?? null;
      },
      paint() {
        return hostHandle()?.status?.() ?? null;
      },
      handleInput() {
        return false;
      },
      onLifecycle() {
        return null;
      },
      getSnapshot() {
        return hostHandle()?.status?.() ?? {
          pack: ROP6_DESCRIPTOR.id,
          state: disposed ? 'disposed' : 'idle',
          ports: Boolean(ports) };
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        rop6DisposePreviousSession();
        activeHost?.issueRequest?.();
        activeHost = null;
      },
    };
  } });

export default ROP6_PLUGIN;
