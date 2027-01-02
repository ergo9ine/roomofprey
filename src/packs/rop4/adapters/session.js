// @ts-check
/**
 * Pack 4 session host on the shared runtime kernel: page refs, the shell
 * handle, the monotonic pause-gap clock, the HUD/surface pumps, lifecycle
 * pause classes, boot, the `_rop4Host` oracle, and idempotent teardown.
 */

import { createGate, navigateToPackSelector } from '../../../runtime/shell.js';
import { createRoP4PatchPolicy, getActiveRoP4PatchPolicy, setActiveRoP4PatchPolicy } from '../domain/patches/index.js';
import { createTitleFlow } from '../application/title-flow.js';
import { buildRoP4RoomDrawList } from '../presentation/render/scene.js';
import { parseRoP4Markup } from '../presentation/render/markup.js';
import { layoutRoP4Dialogue, layoutRoP4Select } from '../presentation/render/dialogue.js';
import { Rop4Renderer, getRop4RendererForCanvas } from '../presentation/render/index.js';
import { tapAction4, touchPhase4, classifyKey4 } from '../application/input.js';
import { resolveEvtIdx } from '../domain/events.js';
import { launchMinigame, VERDICT_TRIGGER } from '../application/minigames/session-runner.js';
import {
  isDeathEnding, isGalleryEnding, ROP4_CREDITS_PAIRED_ID,
} from '../presentation/render/ending-screen.js';
import { selComponent } from '../domain/select.js';
import { FRAME as ROP4_FRAME } from '../presentation/ui/frame-controller.js';
import { umRand4 } from '../domain/rng.js';
import { siteBaseFromUrl } from '../../../resources/assets.js';
import { mountRop4Audio, createRop4AudioBridge } from './audio-bridge.js';
import { createRop4StorageBridge } from './storage-bridge.js';
import { createRop4HudController } from './hud-controller.js';
import { createRop4Surfaces } from './surfaces.js';
import { createRop4FrontendBridge } from './frontend-bridge.js';
import {
  createRop4InputBridge, ROP4_ONLINE_PAUSE_FRAMES, ROP4_PLAYTIME_FRAMES,
} from './input-bridge.js';
import { projectRoP4TouchPoint } from './geometry.js';
import { rop4LogicalSize } from './boot.js';

/** @param {any} options @param {any} locationSearch @returns {any} */
function readPatchModeParam(options, locationSearch) {
  const explicit = options.patchMode;
  if (explicit === 'strict-original' || explicit === 'patched') return explicit;
  const search = options.search || locationSearch || '';
  if (!search) return null;
  const qs = new URLSearchParams(search);
  const param = qs.get('patchMode') || qs.get('patch');
  return param === 'strict-original' || param === 'patched' ? param : null;
}

/** @param {any} host @returns {any} */
function acquirePatchPolicy(host) {
  const opts = host.hostOptions ?? {};
  const injected = opts.patchPolicy ?? opts.policy;
  let explicit = injected && typeof injected.isEnabled === 'function' ? injected : null;
  if (!explicit) {
    const mode = readPatchModeParam(opts, host.locationSearch());
    if (mode || opts.overrides || opts.onPatchFired) {
      explicit = createRoP4PatchPolicy({
        mode: mode || getActiveRoP4PatchPolicy().mode,
        overrides: opts.overrides || null,
        onPatchFired: opts.onPatchFired || null,
      });
    }
  }
  const prev = explicit ? getActiveRoP4PatchPolicy() : null;
  if (explicit) setActiveRoP4PatchPolicy(explicit);
  return { explicit, prev, policy: explicit || getActiveRoP4PatchPolicy() };
}

/** @param {any} ports @param {any} options @returns {any} */
function createSessionState(ports, options) {
  const hostOptions = options.hostOptions ?? options;
  const win = hostOptions.win ?? globalThis.window ?? null;
  const doc = hostOptions.doc ?? globalThis.document ?? null;
  const canvas = ports.surface?.canvas ?? doc?.getElementById?.('game') ?? null;
  const gate = createGate();
  const token = gate.issue();
  const host = {
    ports, options, hostOptions, win, doc, canvas, gate, token,
    renderer: canvas ? (getRop4RendererForCanvas(canvas) ?? new Rop4Renderer(canvas, { doc })) : new Rop4Renderer(null, { doc }),
    scope: options.runtimeScope ?? null,
    inspect: options.inspect === true,
    notify: /** @param {any} message @returns {any} */ (message) => { try { ports.diag?.setStatus?.(message); } catch { /* expected: status is best-effort */ } },
    reportError: /** @param {any} error @param {any} tok @returns {any} */ (error, tok) => { try { ports.diag?.reportError?.(error, tok); } catch { /* expected: report is best-effort */ } },
    isEditableKeyTarget: /** @param {any} target @returns {any} */ (target) => ports.input?.isEditableTarget?.(target) ?? false,
    locationHref: () => {
      const href = win?.location?.href ?? globalThis.location?.href;
      return typeof href === 'string' && href.length > 0 ? href : 'http://127.0.0.1/';
    },
    locationSearch: () => {
      const search = win?.location?.search ?? globalThis.location?.search;
      return typeof search === 'string' ? search : '';
    },
    siteBase: () => siteBaseFromUrl(host.locationHref()),
    vibrate: /** @param {any} ms @returns {any} */ (ms) => { try { ports.media?.vibrate?.(ms); } catch { /* expected: browser-only adaptation */ } },
    fetchJson: /** @param {any} rel @returns {any} */ (rel) => ports.net.fetchJson(String(rel)),
    clockSource: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    rop4LiveDrain: Object.freeze({ holdDialogue: true, holdSelect: true, holdTimed: true }),
    rop4AppHidden: false,
    rop4HideStampMs: null,
    rop4ClockPausedMs: 0,
    audioCursor: 0,
    playSlot: 0,
    noSlotExists: false,
    enterMode: 'new',
    optionsBytes: null,
    rop4QuickSave: null,
    quickSaveDef: null,
    hudCg9: 0,
    hudOps: null,
    hudSig: '',
    hudGesture: false,
    hudPeriod: 33,
    hudRectSig: '',
    rop4Boot: null,
    rop4Frontend: null,
    rop4Resident: null,
    menuBoot: null,
    menuBootPromise: null,
    rop4Preview: null,
    rop4Cursor: null,
    cursorSceneId: null,
    cursorFxSeen: 0,
    worldGesture: false,
    dialoguePaging: { key: null, pageIndex: 0, pageCount: 0 },
    pendingOk: false,
    canvasTouch: false,
    barTouch: false,
    rop4Press: null,
    rop4Event: null,
    eventPresenter: null,
    eventLoading: false,
    eventSyncAgain: false,
    eventSnap: null,
    eventSnapDirty: true,
    eventInputs: 0,
    eventFxMark: 0,
    cutinUnmounted: null,
    cutinInput: null,
    cutinSkipInTick: false,
    evtSprLast: null,
    evtSprEnsuring: false,
    mapSetBack: null,
    mapSetBackLoading: false,
    mapSetBackFrame: null,
    battleFxMark: 0,
    battleMap: null,
    routePick: null,
    rop4Mini: null,
    miniPresenter: null,
    miniLoading: false,
    miniSnap: null,
    miniSnapDirty: true,
    surfacePeriod: 33,
    qteInProcess: false,
    qteResumeDue: false,
    rop4GameOver: null,
    gameOverLoading: false,
    gameOverAssets: null,
    rop4Credits: null,
    creditsLoading: false,
    creditsRoll: null,
    roomRepaintBusy: false,
    cursorPaintPending: false,
    lastFrameArgs: { caption: null },
    dispatchLog: [],
    frontTapped: false,
    frontPending: { mode: 0, slot: 0 },
    disposed: false,
    booted: false,
    hostHandle: null,
  };
  return host;
}

/**
 * @param {import('../../../runtime/ports.js').RuntimePorts} ports
 * @param {Record<string, any>} [options]
 * @returns {any}
 */
export function createRop4SessionHost(ports, options = {}) {
  const host = createSessionState(ports, options);
  const patchCtx = acquirePatchPolicy(host);
  host.patchCtx = patchCtx;
  host.patchPolicy = patchCtx.policy;
  host.rop4PatchPolicy = patchCtx.policy;
  host.shell = ensureShell(host.doc);
  host.paint = /** @param {any} title @param {any} buttons @returns {any} */ (title, buttons) => paintShell(host, title, buttons);

  createRop4AudioBridge(host);
  createRop4StorageBridge(host);
  createRop4HudController(host);
  createRop4Surfaces(host);
  createRop4FrontendBridge(host);
  createRop4InputBridge(host);
  installSessionHooks(host);
  installSessionLifecycle(host);

  host.rop4MiniRand = umRand4;
  host.dispose = () => disposeSession(host);
  host.handle = createHostHandle(host);

  return {
    boot: () => bootSession(host),
    step() { if (!host.disposed && host.rop4Boot) host.surfaceTick(1); },
    paint() { if (!host.disposed && host.rop4Boot) return host.repaintFrame(); return undefined; },
    /** @param {any} input @returns {any} */
    handleInput(input) { return routeHostInput(host, input); },
    /** @param {any} kind @returns {any} */
    onLifecycle(kind) { if (!host.disposed) host.onLifecycle(kind); },
    getSnapshot() {
      return host.disposed ? { pack: 4, state: 'disposed', ports: true } : (host.hostHandle ?? { pack: 4, state: 'idle', ports: true });
    },
    dispose: () => disposeSession(host),
  };
}

/** @param {any} host @param {any} input @returns {any} */
function routeHostInput(host, input) {
  if (host.disposed || !input) return false;
  if (input.phase === 'down') { host.canvasPress(input); return true; }
  if (input.phase === 'move') { host.canvasMove(input); return true; }
  if (input.phase === 'up') { void host.canvasRelease(input); return true; }
  if (input.phase === 'cancel') { host.canvasCancel(input); return true; }
  return false;
}

/** @param {any} host @returns {void} */
function installSessionHooks(host) {
  host.effectiveClockMs = () => {
    const raw = host.clockSource();
    if (host.rop4AppHidden && host.rop4HideStampMs !== null) return Math.floor(host.rop4HideStampMs - host.rop4ClockPausedMs);
    return Math.floor(raw - host.rop4ClockPausedMs);
  };
  host.pumpPeriodNow = () => host.frontMount?.fe?.periodMs ?? 33;
  host.timerHoldNow = () => {
    const d = host.canvas.dataset;
    return host.rop4AppHidden || host.rop4QuickSave !== null
      || d.rop4SystemMenu !== undefined || d.rop4MenuPause !== undefined
      || d.rop4EndingPrompt !== undefined
      || (d.rop4Phase !== undefined && d.rop4Phase !== 'game');
  };
  host.titlePauseClass = /** @param {any} top @returns {any} */ (top) => {
    if (top.state === 6) return 'base';
    if (top.state === 4 || top.state === 0x16) return 'online';
    return 'noop';
  };
  host.pauseFrameClass = () => resolvePauseFrameClass(host);
}

/** @param {any} host @returns {any} */
function resolvePauseFrameClass(host) {
  const s = host.rop4Boot?.session;
  const d = host.canvas.dataset;
  if (d.rop4Phase === 'inventory') return 'subframe';
  const top = host.frontMount?.active ? (host.frontMount.fe?.frame ?? null) : null;
  const topName = top?.constructor?.name ?? '';
  if (topName === 'Inventory') return 'subframe';
  if (topName === 'TitleFrame') return host.titlePauseClass(top);
  if (ROP4_ONLINE_PAUSE_FRAMES.has(topName)) return 'online';
  if (ROP4_PLAYTIME_FRAMES.has(topName)) return 'playtime';
  if (host.rop4QuickSave !== null) return 'base';
  if (d.rop4Menu !== undefined && d.rop4Phase === 'game') return 'playtime';
  if (!s || d.rop4Phase !== 'game') return 'base';
  if (d.rop4SystemMenu !== undefined) return 'gf4';
  const busy = s.wait !== null || (Array.isArray(s.funcQueue) && s.funcQueue.length > 0)
    || s.pendingRequest != null || s.pendingMapId != null;
  return busy ? 'gf2' : 'gf3';
}

/** @param {any} host @returns {void} */
function installSessionLifecycle(host) {
  host.onHide = () => {
    if (!host.gate.isCurrent(host.token) || host.rop4AppHidden) return;
    host.hostBoundary?.flush();
    const frameClass = host.pauseFrameClass();
    const top = host.frontMount?.active ? (host.frontMount.fe?.frame ?? null) : null;
    host.rop4AppHidden = true;
    host.rop4HideStampMs = host.clockSource();
    host.surfaceLoop.stop();
    host.hudLoop.stop();
    try {
      top?.pause?.();
      if (top?.constructor?.name === 'Inventory') host.frontMount?.fe?.host?.takeRequests?.();
    } catch { /* expected: frame pause hook is best-effort */ }
    hideAudio(host, frameClass);
    host.canvas.dataset.rop4Hidden = '1';
  };
  host.onShow = () => {
    if (!host.gate.isCurrent(host.token) || !host.rop4AppHidden || host.doc?.hidden === true) return;
    host.rop4AppHidden = false;
    if (host.rop4HideStampMs !== null) {
      host.rop4ClockPausedMs += Math.max(0, host.clockSource() - host.rop4HideStampMs);
      host.rop4HideStampMs = null;
    }
    const top = host.frontMount?.active ? (host.frontMount.fe?.frame ?? null) : null;
    try {
      top?.resume?.();
      if (top?.constructor?.name === 'Inventory') host.frontMount?.fe?.host?.takeRequests?.();
    } catch { /* expected: frame resume hook is best-effort */ }
    showAudio(host);
    if (host.rop4Boot) host.hudPumpSchedule();
    host.pumpEnsure();
    host.canvas.dataset.rop4Hidden = '0';
  };
  host.onLifecycle = /** @param {any} kind @returns {any} */ (kind) => {
    if (kind === 'hidden' || kind === 'pagehide') host.onHide?.();
    else if (kind === 'visible' || kind === 'pageshow') host.onShow?.();
  };
}

/** @param {any} host @param {any} frameClass @returns {any} */
function hideAudio(host, frameClass) {
  try {
    if (frameClass === 'gf3') {
      host.hudAppPause();
      host.suspendAudio();
    } else if (frameClass === 'subframe') {
      host.audioPlayer.stopAll();
      host.publishAudio('rop4AudioBgm', 'stop');
    } else if (frameClass !== 'gf4' && frameClass !== 'playtime' && frameClass !== 'online' && frameClass !== 'noop') {
      host.suspendAudio();
    }
  } catch { /* expected: the element voice is best-effort */ }
}

/** @param {any} host @returns {any} */
function showAudio(host) {
  try {
    const frameClass = host.pauseFrameClass();
    if (frameClass === 'subframe') {
      const [descriptor] = host.rop4Boot?.audioHost?.consumeEffects([{ type: 'bgm', mode: 'lastRequested' }]) ?? [];
      if (descriptor?.action === 'play') {
        host.audioPlayer.playBgm(descriptor);
        host.publishAudio('rop4AudioBgm', `play:${descriptor.bgmId}`);
      }
    } else if (frameClass !== 'gf4' && frameClass !== 'playtime' && frameClass !== 'online' && frameClass !== 'noop') {
      host.resumeAudio({
        bgm: host.rop4Boot?.audioHost?.bgmOption !== 0,
        sfx: host.rop4Boot?.audioHost?.sfxOption !== 0,
      });
    }
  } catch { /* expected: blocked resumes settle on the next gesture */ }
}

/** @param {any} host @returns {Promise<any>} */
async function bootSession(host) {
  if (host.disposed || host.booted) return host.hostHandle;
  try {
    return await bootSessionCore(host);
  } catch (error) {
    const startBtn = host.doc?.getElementById?.('btn-start');
    if (startBtn) startBtn.disabled = true;
    throw error;
  }
}

/** @param {any} host @returns {Promise<any>} */
async function bootSessionCore(host) {
  mountRop4Audio(host);
  host.notify('검은방 4 자료를 불러오는 중…');
  const [content, textbanks] = await Promise.all([
    host.fetchJson('content.json'),
    host.fetchJson('textbanks.json'),
  ]);
  if (!host.gate.isCurrent(host.token)) return null;
  if (!content || content.format !== 'roomofprey4-content-v1'
    || !Array.isArray(content.endings) || content.endings.length !== 40) {
    throw new Error('rop4 boot: content.json is not the 40-ending roomofprey4-content-v1');
  }
  host.content = content;
  host.textbanks = textbanks;
  host.createHudGf();
  host.createInventorySeam();
  host.canvas.dataset.game = '4';
  host.canvas.dataset.rop4State = 'title';
  host.canvas.dataset.rop4PatchMode = host.patchPolicy.mode;
  const mount = rop4LogicalSize();
  host.canvas.width = mount.width;
  host.canvas.height = mount.height;
  for (const id of ['btn-start', 'btn-newcycle']) {
    const btn = host.doc?.getElementById?.(id);
    if (btn) btn.hidden = true;
  }
  host.flow = createTitleFlow({ content });
  host.flow.boot();
  host.canvas.dataset.rop4Phase = 'splash';
  host.notify('타이틀 — 검은방 4 (터치하여 시작)');
  await host.mountFrontend();
  host.hostBoundary = host.bindHostBoundary();
  host.installKeyboardListeners();
  void host.frontMount.show(ROP4_FRAME.TITLE);
  host.canvas.dataset.rop4Textbanks = Array.isArray(textbanks?.banks) ? String(textbanks.banks.length) : '0';
  host.shell._rop4Host = host.handle;
  host.hostHandle = host.handle;
  host.booted = true;
  return host.hostHandle;
}

/** @param {any} host @returns {any} */
function disposeSession(host) {
  if (host.disposed) return;
  host.disposed = true;
  host.surfaceLoop.stop();
  host.hudLoop.stop();
  try { host.hostBoundary?.dispose?.(); } catch { /* expected: boundary dispose is best-effort */ }
  try { host.frontMount?.stop?.(); } catch { /* expected: frontMount stop is best-effort */ }
  try { host.audioPlayer.stopAll(); } catch { /* expected: audio stop is best-effort */ }
  try { host.rasterCanvases.clear(); } catch { /* expected: cache clear is best-effort */ }
  try { host.cursorCanvases.clear(); } catch { /* expected: cache clear is best-effort */ }
  try { host.childCache.clear(); } catch { /* expected: cache clear is best-effort */ }
  try { host.rop4Boot?.dispose?.(); } catch { /* expected: boot dispose is best-effort */ }
  try { host.renderer?.dispose?.(); } catch { /* expected: teardown is best-effort */ }
  releasePatchPolicy(host.patchCtx);
  host.eventSnap = null;
  try { host.scope?.dispose?.(); } catch { /* expected: scope dispose is best-effort */ }
}

/** @param {any} patchCtx @returns {any} */
function releasePatchPolicy(patchCtx) {
  if (patchCtx?.explicit && patchCtx.prev) setActiveRoP4PatchPolicy(patchCtx.prev);
}

/** @param {any} doc @returns {any} */
function ensureShell(doc) {
  let shell = doc?.getElementById?.('rop4-shell') ?? null;
  if (!shell && doc) {
    shell = doc.createElement('div');
    shell.id = 'rop4-shell';
    shell.setAttribute('data-rop4-shell', '1');
    doc.body?.appendChild?.(shell);
  }
  if (shell) shell.hidden = false;
  return shell;
}

/** @param {any} host @param {any} title @param {any} buttons @returns {any} */
function paintShell(host, title, buttons) {
  if (!host.gate.isCurrent(host.token) || !host.shell) return;
  host.shell.replaceChildren();
  const head = host.doc.createElement('p');
  head.textContent = title;
  host.shell.appendChild(head);
  for (const { label, disabled, onClick } of buttons) {
    const button = host.doc.createElement('button');
    button.textContent = label;
    button.disabled = disabled === true;
    button.setAttribute('data-rop4-control', label);
    button.addEventListener('click', () => { void onClick(); });
    host.shell.appendChild(button);
  }
}

/** @param {any} host @returns {any} */
function createHostHandle(host) {
  return Object.freeze({
    renderRoom: /** @param {any} _ @returns {any} */ ({ scene, mapFile, bg }) => buildRoP4RoomDrawList({ scene, mapFile, bg }),
    layoutDialogue: /** @param {any} body @param {any} what @returns {any} */ (body, what = 'chunk') => layoutRoP4Dialogue(/** @type {any} */ (parseRoP4Markup(body, what)), what),
    layoutSelect: /** @param {any} group @param {any} what @returns {any} */ (group, what = 'select') => layoutRoP4Select(group, what),
    tapAt: /** @param {any} decodedMap @param {any} sceneRecord @param {any} x @param {any} y @returns {any} */ (decodedMap, sceneRecord, x, y) => tapAction4(decodedMap, sceneRecord, x, y),
    keyKind: /** @param {any} mask @returns {any} */ (mask) => classifyKey4(mask),
    touchPhase: /** @param {any} phase @param {any} insideFrame @returns {any} */ (phase, insideFrame) => touchPhase4(phase, insideFrame),
    resolveEvt: /** @param {any} sceneRecord @param {any} evtIdx @returns {any} */ (sceneRecord, evtIdx) => resolveEvtIdx(sceneRecord, evtIdx),
    launchForOp34: /** @param {any} args @returns {any} */ (args) => launchMinigame(args),
    feedVerdict: /** @param {any} miniSession @param {any} won @returns {any} */ (miniSession, won) => feedVerdict(host, miniSession, won),
    projectTouchPoint: projectRoP4TouchPoint,
    beginEnding: /** @param {any} args @returns {any} */ (args) => host.beginEnding(args),
    dispatchLog: host.dispatchLog,
    deathEnding: isDeathEnding,
    galleryEnding: isGalleryEnding,
    creditsPairedId: ROP4_CREDITS_PAIRED_ID,
    optionsRead: () => host.optionsRead(),
    optionsWrite: /** @param {any} bytes @returns {any} */ (bytes) => host.optionsWrite(bytes),
    cursor: () => cursorSnapshot(host),
    surfaces: () => surfacesSnapshot(host),
    miniTap: /** @param {any} x @param {any} y @returns {any} */ (x, y) => miniTap(host, x, y),
    miniPump: (n = 1) => miniPump(host, n),
    miniLoseToClock: () => miniLoseToClock(host),
    qteTap: /** @param {any} x @param {any} y @returns {any} */ (x, y) => qteTap(host, x, y),
    qtePump: (n = 1) => qtePump(host, n),
    battlePump: (n = 1) => battlePump(host, n),
    battleTap: /** @param {any} x @param {any} y @returns {any} */ (x, y) => host.eventPointer('release', x, y),
    endingTap: /** @param {any} x @param {any} y @returns {Promise<any>} */ async (x, y) => {
      const cont = host.endingDismissTap(x, y);
      await host.surfaceTail();
      return cont;
    },
    quickSavePump: (n = 1) => quickSavePump(host, n),
    quickSaveOpen: () => (host.rop4QuickSave ? { mode: host.rop4QuickSave.mode, ...host.rop4QuickSave.machine.snapshot() } : null),
    syncSurfaces: /** @param {any} drain @returns {any} */ (drain) => { host.syncSurfaces(drain ?? null); return host.canvas.dataset.rop4EndingStore ?? null; },
    clock: () => host.effectiveClockMs(),
    setClockSource: /** @param {any} fn @returns {any} */ (fn) => { host.clockSource = fn; },
    surfaceTick: (frames = 1) => host.surfaceTick(frames),
    surfaceActive: () => host.surfaceActive(),
    onHide: () => host.onHide(),
    onShow: () => host.onShow(),
    dispose: () => host.dispose(),
    navigateToSelector: () => navigateToPackSelector(),
  });
}

/** @param {any} host @param {any} miniSession @param {any} won @returns {any} */
function feedVerdict(host, miniSession, won) {
  const vm = host.rop4Boot?.session ?? null;
  const target = miniSession ?? vm?.minigame ?? null;
  if (!target) return null;
  const win = won === true;
  if (vm && vm.wait === 'minigame' && vm.minigame === target) {
    const verdict = host.miniCommit({ bool: win });
    const entry = {
      timerPause: 1, freeMiniGame: true, trigger: VERDICT_TRIGGER,
      event: verdict.event, bool: verdict.win === true, live: true,
    };
    host.dispatchLog.push(entry);
    host.publishSurface('rop4MinigameVerdict', `${entry.bool ? 'win' : 'lose'}:${entry.event}`);
    void host.surfaceTail();
    return { trigger: VERDICT_TRIGGER, event: entry.event, bool: entry.bool, live: true };
  }
  const dispatch = target.resolve(win);
  if (dispatch === null) return null;
  host.dispatchLog.push({ timerPause: 1, freeMiniGame: true, trigger: VERDICT_TRIGGER, event: dispatch.event, bool: dispatch.bool, live: false });
  return dispatch;
}

/** @param {any} host @returns {any} */
function cursorSnapshot(host) {
  if (!host.rop4Cursor) return null;
  const cam = host.rop4Boot?.session?.game?.cameraFx4;
  return Object.freeze({
    x: host.rop4Cursor.cursor.x, y: host.rop4Cursor.cursor.y,
    latched: host.rop4Cursor.latched,
    frame: { ...host.rop4Cursor.frame }, bg: { ...host.rop4Cursor.bg },
    offset: cam ? { x: cam.viewX - cam.curX, y: cam.viewY - cam.curY } : { x: 0, y: 0 },
  });
}

/** @param {any} host @returns {any} */
function surfacesSnapshot(host) {
  const ev = host.rop4Event;
  return Object.freeze({
    mini: host.rop4Mini ? Object.freeze({ gameIdx: host.rop4Mini.mg.idx, bytes: Array.from(host.rop4Mini.mg.m.b) }) : null,
    qte: ev?.presenter.qte?.active ? Object.freeze({ bytes: Array.from(ev.presenter.qte.obj.m.b) }) : null,
    battle: ev?.presenter.battle?.active
      ? Object.freeze({ busy: ev.presenter.battle.busy, timer: ev.presenter.battle.bt.m.s8(0x31b), op: ev.presenter.em.op })
      : null,
    endingPrompt: host.canvas.dataset.rop4EndingPrompt ?? null,
    evtSpr: host.evtSprLast,
    select: selectSnapshot(ev),
    event: eventSnapshot(ev),
  });
}

/** @param {any} ev @returns {any} */
function selectSnapshot(ev) {
  if (ev?.kind !== 'select' || !ev.presenter.em?.select) return null;
  const em = ev.presenter.em;
  const sel = em.select;
  const comp = selComponent(sel.op, sel.variant);
  const bars = [];
  for (let j = 0; j < sel.max; j += 1) {
    try { bars.push(Object.freeze({ ...em.frame.ui.collisionRect(comp, j) })); } catch { bars.push(null); }
  }
  const timer = sel.secs16 > 0
    ? Object.freeze({ limit: sel.limit >>> 0, acc: sel.acc >>> 0, paused: sel.paused, variant: sel.variant })
    : null;
  return Object.freeze({ op: sel.op, state: sel.state, cur: sel.cur, max: sel.max, bars: Object.freeze(bars), timer });
}

/** @param {any} ev @returns {any} */
function eventSnapshot(ev) {
  if (ev === null || !ev.presenter.em) return null;
  const em = ev.presenter.em;
  return Object.freeze({
    kind: ev.kind, released: ev.released, op: em.op, lock: em.tb.lock, flag: em.f358, image: em.closeImg?.rec ?? null,
    view: Object.freeze({ ...em.view }),
    ops: Object.freeze(ev.presenter.ops.filter(/** @param {any} o @returns {any} */ (o) => o.op === 'fillA' || o.op === 'region').map(/** @param {any} o @returns {any} */ (o) => Object.freeze({
      op: o.op, rec: o.rec ?? null, x: o.x, y: o.y, w: o.w, h: o.h, anchor: o.anchor ?? null, argb: o.argb ?? null,
    }))),
  });
}

/** @param {any} host @param {any} x @param {any} y @returns {Promise<any>} */
async function miniTap(host, x, y) {
  if (!host.rop4Mini || !host.rop4Mini.ready) return { handled: false, reason: 'unmounted' };
  host.miniPointer('press', x, y);
  host.miniStep();
  if (!host.rop4Mini) return { handled: true, committed: true };
  host.miniPointer('release', x, y);
  host.miniStep();
  await new Promise((r) => { setTimeout(r, 0); });
  return { handled: true, committed: host.rop4Mini === null };
}

/** @param {any} host @param {any} n @returns {Promise<any>} */
async function miniPump(host, n) {
  for (let i = 0; i < n && host.rop4Mini; i += 1) host.miniStep();
  await new Promise((r) => { setTimeout(r, 0); });
  return host.rop4Mini ? { gameIdx: host.rop4Mini.mg.idx } : null;
}

/** @param {any} host @returns {Promise<any>} */
async function miniLoseToClock(host) {
  if (!host.rop4Mini) return null;
  const vm = host.rop4Boot.session;
  let out = null;
  if (vm.wait === 'minigame' && vm.minigame && vm.minigame.dispatches.length === 0) {
    out = vm.minigame.finish(false);
  } else if (host.rop4Mini.vmSession.dispatches.length > 0) {
    out = host.rop4Mini.vmSession.dispatches[0];
  }
  if (!out) return null;
  const verdict = host.miniCommit(out);
  await host.surfaceTail();
  return { out, verdict };
}

/** @param {any} host @param {any} x @param {any} y @returns {Promise<any>} */
async function qteTap(host, x, y) {
  if (host.rop4Event === null) return { accepted: false, reason: 'unmounted' };
  host.rop4Event.presenter.pointer('press', x, y);
  host.eventStep();
  host.rop4Event?.presenter.pointer('release', x, y);
  host.eventStep();
  await new Promise((r) => { setTimeout(r, 0); });
  return { accepted: true, active: Boolean(host.rop4Event?.presenter.qte?.active) };
}

/** @param {any} host @param {any} n @returns {Promise<any>} */
async function qtePump(host, n) {
  for (let i = 0; i < n; i += 1) host.eventStep();
  await new Promise((r) => { setTimeout(r, 0); });
  const o = host.rop4Event?.presenter.qte?.obj ?? null;
  return o ? { phase: o.m.s8(0x5d), kind: o.m.s8(0x54), key: o.m.s8(0x5a), win: o.m.u8(0x6e) } : null;
}

/** @param {any} host @param {any} n @returns {Promise<any>} */
async function battlePump(host, n) {
  for (let i = 0; i < n; i += 1) host.eventStep();
  await new Promise((r) => { setTimeout(r, 0); });
  const b = host.rop4Event?.presenter.battle ?? null;
  return { active: Boolean(b?.active), busy: b ? b.busy : null, wait: host.rop4Boot.session.wait };
}

/** @param {any} host @param {any} n @returns {Promise<any>} */
async function quickSavePump(host, n) {
  for (let i = 0; i < n; i += 1) host.quickSaveFrame();
  await new Promise((r) => { setTimeout(r, 0); });
  return host.rop4QuickSave ? host.rop4QuickSave.machine.snapshot() : null;
}
