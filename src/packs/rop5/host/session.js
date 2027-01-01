// @ts-check
/**
 * Pack 5 session host on the shared runtime kernel: surface sizing, shell
 * diagnostics, offline storage, title/play mounting, the single 33 ms
 * deadline loop, page lifecycle, input wiring, and the `_rop5Host` oracle.
 *
 * All device effects ride the six runtime ports; no browser global is read
 * except through `win` / `doc` resolved from the host options or the canvas.
 */

import {
  createRoP5Boot,
  createRoP5PlayLoop,
  createRoP5TitleHosts,
  rop5DialFormGeometry,
  rop5HudFormGeometry,
  rop5LockPickFormGeometry,
  rop5MinigameFormGeometry,
  rop5MontageFormGeometry,
  rop5RouterForms,
  rop5ScratchFormGeometry,
  ROP5_DATA_BASE,
  ROP5_INTRO_FORM_ID,
  ROP5_TITLE_FORM_ID,
  ROP5_TITLE_FORM_S_ID,
  ROP5_PLAY_ENTRY_BLOCK,
  ROP5_PLAY_NEWGAME_REQ,
  ROP5_TITLE_FONTS,
} from './boot.js';
import { ROP5_TITLE_BGM_ID } from '../core/audio.js';
import {
  getActiveRoP5PatchPolicy,
  resolveRoP5PatchPolicy,
  setActiveRoP5PatchPolicy,
} from '../core/patches/policy.js';
import { rop5ListSavedChapters } from '../core/save.js';
import { rop5TransferCreateLane } from '../core/save-archive.js';
import { createRoP5Clock, ROP5_FRAME_MS } from '../core/clock.js';
import { createRoP5GameManager } from '../core/game-manager.js';
import { createRoP5MapEdgeTable, parseRoP5SlmIndex } from '../render/field.js';
import { createRoP5FormRouter } from '../ui/router.js';
import {
  ROP5_FORM_HYDRATION,
  ROP5_FORM_REQUIRED_SETS,
  createRoP5RouterAssets,
  createRoP5SessionTreePainter,
  resetRoP5FormTreePainter,
  setRoP5FormTreePainter,
  stepRoP5RouterAnimations,
} from '../render/form-paint.js';
import { createRoP5ArtMount } from '../resources/mount.js';
import {
  paintRoP5TitleRouterStack,
  rop5BranchSummary,
  rop5BuildRouteModel,
  rop5IntroHoverRegAt,
  ROP5_PLAY_NEWGAME_MENU,
  routeRoP5TitlePointer,
} from './title-router.js';
import { createRoP5AudioController } from './audio-bridge.js';
import { createRoP5LogoState, paintRoP5LogoState } from './logo-state.js';
import { ROP5_DESIGN_SURFACE, rop5TitleVersionDrawCall, rop5WithDesignTransform } from '../render/surface.js';
import { ensureRop5FontsLoaded } from '../render/typography.js';
import { setRop5FontMetrics } from '../render/typography.js';
import { ROP5_FONT_METRICS } from '../render/font-metrics.js';
import {
  ROP5_TOUCH_ACTIVATE,
  buildRoP5CollectionState,
  buildRoP5ExtraState,
} from '../ui/screens.js';
import { isRoP5SmallUi } from '../ui/dialogue.js';
import { createFormSurface } from './form-surface.js';
import { createCflUiManager, drawCflUiForm } from '../ui/cfl-ui/index.js';
import { createRoP5CflUiBridge, loadRoP5TitleForms } from './cfl-ui-bridge.js';
import {
  createCflUiCollectionForm,
  createCflUiExtraForm,
  createCflUiGameMenuForm,
  createCflUiIntroForm,
  createCflUiOptionsForm,
  createCflUiPopupForm,
  createCflUiRouteMapForm,
  createCflUiTitleForm,
} from '../ui/cfl-ui/forms/index.js';
import {
  createCflUiBackLogForm,
  createCflUiBannerForm,
  createCflUiHudForm,
  createCflUiInquiryForm,
  createCflUiInsightForm,
  createCflUiInvenForm,
  createCflUiItemInfoPopupForm,
  createCflUiSelectForm,
  createCflUiStaffRollForm,
  createCflUiSubsForm,
  createCflUiSystemMenuForm,
  createCflUiTalkForm,
  createCflUiWorldMapForm,
} from '../ui/cfl-ui/ingame/index.js';
import {
  createCflUiDialForm,
  createCflUiJigsawForm,
  createCflUiKeypadForm,
  createCflUiLockPickForm,
  createCflUiMontageForm,
  createCflUiQteForm,
  createCflUiRollForm,
  createCflUiScratchForm,
} from '../ui/cfl-ui/minigames/index.js';
import { bindRoP5InputBridge, handleRoP5EscapeKey } from './input-bridge.js';
import { createGate } from '../../../runtime/shell.js';

const ROP5_FONT_SPECS_BY_FAMILY = Object.freeze({
  RoP5Yba: Object.freeze(['38px "RoP5Yba"', '28px "RoP5Yba"']),
  RoP5NanumGothic: Object.freeze(['20px "RoP5NanumGothic"', '14px "RoP5NanumGothic"', 'bold 14px "RoP5NanumGothic"']),
});

/** Router screens that own the whole surface; modal popups stay over the title. */
const ROP5_TITLE_MODAL_ROUTER_SCREENS = new Set([
  'popup', 'confirm', 'timeup', 'gameover', 'popupInfo', 'popupItem', 'popupChar',
]);

/** Offline pass-character seed: six Form-3 target slots (regs 92..97). */
const ROP5_PASS_CHARS_SEED = Object.freeze([0, 1, 2, 3, 4, 5]);

/** @param {any} font @returns {string[]} */
function specsForRoP5TitleFont(font) {
  return ROP5_FONT_SPECS_BY_FAMILY[font.family] ?? [`14px "${font.family}"`, `bold 14px "${font.family}"`];
}

/** @param {any} error @returns {string} */
function refusalOf(error) {
  return String(error?.message ?? error).slice(0, 300);
}

/**
 * Publish a save failure: the dataset key and the shell notice.
 * @param {any} canvas
 * @param {(message: string) => void} notify
 * @param {any} sf
 * @returns {void}
 */
export function publishRoP5SaveFailure(canvas, notify, sf) {
  if (!sf) return;
  const keys = Array.isArray(sf.keys) && sf.keys.length ? sf.keys.join(',') : '-';
  const reason = String(sf.reason ?? 'save-failed').slice(0, 120);
  canvas.dataset.rop5PlaySaveFailure = `${sf.via ?? 'save'}:${sf.saveType ?? 'null'}:${keys}:${reason}`;
  if (typeof notify === 'function') notify(`회색도시 — 저장 실패 (${reason})`);
}

/**
 * Buffer IDB failures until the play loop exists, then note them once.
 * @param {{
 *   isCurrent: () => boolean,
 *   canvas: any,
 *   notify: (message: string) => void,
 *   getPlay: () => any,
 * }} args
 * @returns {{ onError: (info: any) => void, flushPending: () => void }}
 */
export function createRoP5StorageErrorReporter({ isCurrent, canvas, notify, getPlay }) {
  /** @type {any} */
  let pending = null;
  const dispatch = (sf) => {
    publishRoP5SaveFailure(canvas, notify, sf);
    const play = getPlay();
    if (play && typeof play.noteSaveFailure === 'function') {
      play.noteSaveFailure(sf);
      return true;
    }
    return false;
  };
  return {
    onError: (info) => {
      if (!isCurrent()) return;
      const sf = {
        via: info?.op ? `idb:${info.op}` : 'idb',
        saveType: null,
        keys: info?.key ? [String(info.key)] : [],
        reason: info?.reason ?? 'idb-commit-failed',
      };
      if (!dispatch(sf)) pending = sf;
    },
    flushPending: () => {
      if (!pending) return;
      if (dispatch(pending)) pending = null;
    },
  };
}

/**
 * Keep the inspect shell beside the canvas when the browser reports an
 * overlapping layout.
 * @param {any} canvas
 * @param {any} shell
 * @returns {boolean}
 */
export function syncRoP5InspectLayout(canvas, shell) {
  if (!shell?.style) return false;
  const inspect = typeof document !== 'undefined' && document.documentElement?.dataset?.inspect === '1';
  shell.style.marginLeft = '';
  if (!inspect || shell.hidden || !canvas) return false;
  if (typeof canvas.getBoundingClientRect !== 'function' || typeof shell.getBoundingClientRect !== 'function') {
    return false;
  }
  const cr = canvas.getBoundingClientRect();
  const sr = shell.getBoundingClientRect();
  if (!(cr.width > 0 && cr.height > 0 && sr.width > 0 && sr.height > 0)) return false;
  if (sr.top < cr.bottom && cr.right > sr.left + 1 && sr.right > cr.left + 1) {
    shell.style.marginLeft = `${Math.ceil(cr.right - sr.left) + 12}px`;
    return true;
  }
  return false;
}

/**
 * Whether this session is in inspect mode: only the explicit
 * `documentElement.dataset.inspect === '1'` gate qualifies. A mounted
 * shell alone never qualifies (normal sessions mount `rop5-shell` too).
 * @param {any} state
 * @returns {boolean}
 */
function isRoP5UiAuditInspect(state) {
  const doc = state?.doc ?? state?.canvas?.ownerDocument
    ?? (typeof document !== 'undefined' ? document : null);
  return doc?.documentElement?.dataset?.inspect === '1';
}

/**
 * Forward one already-emitted `cflUiDrawOp` op to the inspect audit's
 * bounded draw ring. No-op outside inspect mode; the op is the exact
 * object the existing trace sink received (the audit copies it).
 * @param {any} state
 * @param {any} op
 * @returns {void}
 */
function noteUiAuditDraw(state, op) {
  if (!state?.uiAudit) return;
  try { state.uiAudit.recordDraw?.(op); } catch { /* expected: audit recording is best-effort */ }
}

/**
 * Inspect-only lazy mount of the UI audit (`shell._rop5Audit` + panel),
 * after the host handle is mounted. The dynamic import runs only when
 * the inspect gate is set, so normal sessions never load the audit
 * modules (and never await this). A dispose landing during the import
 * wins via `isCurrent()`/`disposed`: the late mount is dropped instead
 * of resurrecting the shell slot, and any already-mounted handle is
 * disposed through its own cleanup (which only clears its own slot).
 * @param {any} state
 * @returns {Promise<void>}
 */
async function mountUiAuditAfterHost(state) {
  if (state.uiAudit || !isRoP5UiAuditInspect(state) || !state.shell || !state.canvas) return;
  try {
    const mod = await import('./ui-audit-mount.js');
    if (!state.isCurrent() || state.uiAudit) return;
    const mounted = mod.mountRoP5UiAudit({ state, canvas: state.canvas, shell: state.shell });
    if (!mounted) return;
    if (!state.isCurrent() || state.uiAudit) {
      try { mounted.dispose?.(); } catch { /* expected: late audit dispose */ }
      return;
    }
    state.uiAudit = mounted;
  } catch { /* expected: the read-only audit mount is best-effort and never blocks boot */ }
}

/**
 * Read the live CSS content-box size, falling back to the bounding rect when a
 * headless canvas mock has no clientWidth/clientHeight.
 * @param {any} canvas
 * @returns {{ width: number, height: number } | null}
 */
function rop5CanvasCssSize(canvas) {
  if (!canvas || typeof canvas.getBoundingClientRect !== 'function') return null;
  let rect = null;
  try { rect = canvas.getBoundingClientRect(); } catch { /* expected: headless rect stub */ rect = null; }
  const cw = Number(canvas.clientWidth);
  const ch = Number(canvas.clientHeight);
  const rawW = Number.isFinite(cw) && cw > 0 ? cw : Number(rect?.width);
  const rawH = Number.isFinite(ch) && ch > 0 ? ch : Number(rect?.height);
  if (!Number.isFinite(rawW) || !Number.isFinite(rawH)) return null;
  return { width: Math.floor(rawW), height: Math.floor(rawH) };
}

/** @param {any} win @param {any} canvas @returns {number} */
function rop5BackingDpr(win, canvas) {
  const hostWin = win ?? canvas?.ownerDocument?.defaultView ?? globalThis.window ?? null;
  const raw = Number(hostWin?.devicePixelRatio);
  return Math.max(1, Number.isFinite(raw) && raw > 0 ? raw : 1);
}

/**
 * Resize the canvas backing store to the live CSS content box times the
 * device pixel ratio. Design-space painters map logical 960x640 onto this
 * backing size through their own `surfW / 960, surfH / 640` transforms.
 * @param {any} canvas
 * @param {any} [win]
 * @returns {{ changed: boolean, valid: boolean }}
 */
export function syncRoP5CanvasBackingSize(canvas, win = null) {
  const css = rop5CanvasCssSize(canvas);
  if (!css || !Number.isInteger(css.width) || !Number.isInteger(css.height)
    || css.width <= 0 || css.height <= 0) {
    return { changed: false, valid: false };
  }
  const dpr = rop5BackingDpr(win, canvas);
  const width = Math.max(1, Math.round(css.width * dpr));
  const height = Math.max(1, Math.round(css.height * dpr));
  const changed = canvas.width !== width || canvas.height !== height;
  if (changed) {
    canvas.width = width;
    canvas.height = height;
  }
  if (canvas.dataset) canvas.dataset.rop5Surface = `${width}x${height}`;
  return { changed, valid: true };
}

/**
 * Create the Pack 5 `PackInstance` on the shared runtime ports.
 * @param {import('../../../runtime/ports.js').RuntimePorts} ports
 * @param {{ inspect?: boolean, patchMode?: string, runtimeScope?: any, hostOptions?: any }} [options]
 * @returns {any}
 */
export function createRoP5SessionHost(ports, options = {}) {
  const state = createSessionState(ports, options);
  return {
    async boot() {
      await bootSession(state);
    },
    step() {
      stepSessionFrame(state);
    },
    paint() {},
    handleInput(event) {
      if (state.disposed || !state.handle || !event) return;
      if (event.kind === 'tap') state.handle.tap?.(event.x, event.y);
      else if (event.kind === 'key') state.handle.key?.(event.code);
    },
    onLifecycle(kind) {
      handleSessionLifecycle(state, kind);
    },
    getSnapshot() {
      if (state.handle) return state.handle;
      return Object.freeze({
        pack: 5,
        state: state.disposed ? 'disposed' : 'idle',
        ports: Boolean(ports),
      });
    },
    dispose() {
      disposeSession(state);
    },
  };
}

/**
 * @param {any} ports
 * @param {any} options
 * @returns {any}
 */
function createSessionState(ports, options) {
  const hostOptions = options?.hostOptions ?? {};
  const canvas = ports?.surface?.canvas ?? null;
  const doc = hostOptions.doc ?? canvas?.ownerDocument ?? globalThis.document ?? null;
  const win = hostOptions.win ?? doc?.defaultView ?? globalThis.window ?? null;
  const gate = createGate();
  const token = gate.issue();
  const state = {
    ports,
    options,
    hostOptions,
    win,
    doc,
    canvas,
    gate,
    token,
    scope: options?.runtimeScope ?? null,
    designSurface: ROP5_DESIGN_SURFACE,
    notify: (message) => { try { ports.diag.setStatus(String(message ?? '')); } catch { /* expected: diag teardown */ } },
    reportError: (error) => { try { ports.diag.reportError(error, token); } catch { /* expected: diag teardown */ } },
    shell: null,
    boot: null,
    play: null,
    router: null,
    routerRaw: null,
    routerForms: null,
    passChars: null,
    guestFlag: 0,
    logoState: null,
    titleBuilt: null,
    assets: null,
    artMount: null,
    routerAssets: null,
    audioHost: null,
    audioCtrl: null,
    inputBridge: null,
    loop: null,
    clock: null,
    cflUi: null,
    cflUiBridge: null,
    titleForms: null,
    gameManager: null,
    cflUiFormFactories: null,
    cflUiInGameFactories: null,
    cflUiMinigameFactories: null,
    layoutObserver: null,
    storageErrors: null,
    patchCtx: null,
    uiAudit: null,
    handle: null,
    hidden: false,
    touches: 0,
    keys: 0,
    hoverReg: null,
    disposed: false,
    bootRefused: false,
    underlayWarned: false,
  };
  state.isCurrent = () => !state.disposed && gate.isCurrent(token);
  if (state.scope && typeof state.scope.addCleanup === 'function') {
    state.scope.addCleanup(() => disposeSession(state));
  }
  return state;
}

/** @param {any} state @returns {void} */
function releasePatch(state) {
  if (!state.patchCtx) return;
  const ctx = state.patchCtx;
  state.patchCtx = null;
  if (ctx.changed && ctx.prev) setActiveRoP5PatchPolicy(ctx.prev);
}

/**
 * @param {any} state
 * @param {string} title
 * @param {{ key: string, value: string }[]} lines
 * @returns {void}
 */
function paintShell(state, title, lines) {
  if (!state.isCurrent() || !state.shell) return;
  const doc = state.doc;
  /** @type {any[]} */
  const rows = [];
  if (doc && typeof doc.createElement === 'function') {
    const head = doc.createElement('p');
    head.textContent = title;
    rows.push(head);
    for (const line of lines) {
      const row = doc.createElement('p');
      row.setAttribute('data-rop5-line', line.key);
      row.textContent = `${line.key}: ${line.value}`;
      rows.push(row);
    }
  }
  if (typeof state.shell.replaceChildren === 'function') {
    state.shell.replaceChildren(...rows);
    return;
  }
  if (Array.isArray(state.shell.children)) {
    state.shell.children.length = 0;
    for (const row of rows) state.shell.appendChild(row);
  }
}

/** @param {any} state @returns {void} */
function paintTitleStatus(state) {
  paintShell(state, '회색도시 — 타이틀', [
    { key: 'surface', value: state.canvas?.dataset?.rop5Surface ?? 'none' },
    { key: 'census', value: state.canvas?.dataset?.rop5Census ?? 'none' },
    { key: 'form', value: state.canvas?.dataset?.rop5Form ?? 'none' },
    { key: 'bgm', value: state.canvas?.dataset?.rop5Bgm ?? 'none' },
    { key: 'paint', value: state.canvas?.dataset?.rop5Paint ?? 'none' },
  ]);
}

/**
 * @param {any} state
 * @param {string} title
 * @param {{ key: string, value: string }[]} lines
 * @returns {void}
 */
function paintInteractionStatus(state, title, lines) {
  paintShell(state, title, lines);
}

/** @param {any} state @returns {void} */
function mountSessionShell(state) {
  const shell = state.ports.diag.mountInspectShell('rop5-shell', 'data-rop5-shell');
  state.shell = shell ?? null;
  if (state.shell) state.shell.hidden = false;
}

/**
 * @param {any} state
 * @returns {boolean}
 */
function prepareSessionSurface(state) {
  const canvas = state.canvas;
  const css = rop5CanvasCssSize(canvas);
  const surface = { width: css?.width ?? 0, height: css?.height ?? 0 };
  if (!canvas?.dataset) return false;
  canvas.dataset.rop5Surface = `${surface.width}x${surface.height}`;
  state.surface = surface;
  if (!Number.isInteger(surface.width) || !Number.isInteger(surface.height)
    || surface.width <= 0 || surface.height <= 0) {
    canvas.dataset.rop5State = 'refused';
    canvas.dataset.rop5Refusal = 'rop5-surface-size-unknown (live rect is '
      + `${surface.width}x${surface.height}; native sizes from the Java surface)`;
    state.notify('회색도시 — 화면 크기를 읽을 수 없습니다.');
    paintShell(state, '회색도시 — 대기', [{ key: 'surface', value: canvas.dataset.rop5Refusal }]);
    state.handle = Object.freeze({ status: () => ({ state: 'refused', refusal: canvas.dataset.rop5Refusal }) });
    if (state.shell) state.shell._rop5Host = state.handle;
    state.bootRefused = true;
    releasePatch(state);
    return false;
  }
  syncRoP5CanvasBackingSize(canvas, state.win);
  try {
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', '회색도시 1');
  } catch { /* expected: non-DOM harness has no focusable canvas */ }
  for (const id of ['btn-start', 'btn-newcycle']) {
    const el = state.doc && typeof state.doc.getElementById === 'function' ? state.doc.getElementById(id) : null;
    if (el) el.hidden = true;
  }
  return true;
}

/** @param {any} state @returns {void} */
function applyPatchPolicy(state) {
  const policy = resolveRoP5PatchPolicy({ patchMode: state.options?.patchMode });
  const prev = getActiveRoP5PatchPolicy();
  const changed = policy !== prev;
  if (changed) setActiveRoP5PatchPolicy(policy);
  state.patchCtx = { prev, changed, policy };
  state.policy = policy;
}

/**
 * @param {any} state
 * @param {any} hooks
 * @returns {void}
 */
function attachStorageHooks(state, hooks) {
  if (!hooks || typeof hooks !== 'object') return;
  hooks.onNotice = (info) => handleStorageNotice(state, info);
  hooks.onError = (info) => state.storageErrors?.onError(info);
  for (const info of hooks.pendingNotices ?? []) handleStorageNotice(state, info);
  for (const info of hooks.pendingErrors ?? []) state.storageErrors?.onError(info);
  hooks.pendingNotices = [];
  hooks.pendingErrors = [];
}

/**
 * @param {any} state
 * @param {any} info
 * @returns {void}
 */
function handleStorageNotice(state, info) {
  if (!state.isCurrent()) return;
  const msg = typeof info === 'string' ? info : (info?.text ?? '');
  if (!msg) return;
  try { state.ports.diag.mountStorageNotice('rop5-storage-notice', msg); } catch { /* expected: diag teardown */ }
  state.notify(msg);
}

/** @param {any} state @returns {Promise<void>} */
async function bindSessionStorage(state) {
  state.storage = state.ports.storage;
  state.storageErrors = createRoP5StorageErrorReporter({
    isCurrent: state.isCurrent,
    canvas: state.canvas,
    notify: state.notify,
    getPlay: () => state.play,
  });
  attachStorageHooks(state, state.hostOptions.storageHooks ?? null);
  try {
    await state.storage.ready;
  } catch {
    /* expected: a refused IDB still leaves the fallback port usable */
  }
  if (!state.isCurrent()) return;
  const st = state.storage.status();
  state.canvas.dataset.rop5Store = st.mode === 'memory'
    ? `memory:${st.reason ?? 'unavailable'}`
    : st.mode;
}

/**
 * @param {any} state
 * @param {(rel: string) => Promise<any>} fetchJson5
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes5
 * @returns {Promise<boolean>}
 */
async function mountSessionBoot(state, fetchJson5, fetchBytes5) {
  const bootSurface = (state.surface.width < 896 && state.surface.height <= 560)
    ? state.surface
    : state.designSurface;
  try {
    state.boot = await createRoP5Boot({
      fetchJson: fetchJson5,
      fetchBytes: fetchBytes5,
      canvas: state.canvas,
      surface: bootSurface,
      setStatus: state.notify,
      hosts: state.hosts,
    });
  } catch (error) {
    if (!state.isCurrent()) return false;
    state.canvas.dataset.rop5State = 'refused';
    state.canvas.dataset.rop5Refusal = refusalOf(error);
    state.notify('회색도시 — 자료를 읽지 못했습니다.');
    paintShell(state, '회색도시 — 대기', [{ key: 'boot', value: state.canvas.dataset.rop5Refusal }]);
    state.handle = Object.freeze({ status: () => ({ state: 'refused', refusal: state.canvas.dataset.rop5Refusal }) });
    if (state.shell) state.shell._rop5Host = state.handle;
    state.bootRefused = true;
    releasePatch(state);
    return false;
  }
  const canvas = state.canvas;
  delete canvas.dataset.rop5Refusal;
  const st = state.boot.status();
  canvas.dataset.rop5Census = `${st.census.packEntries}/${st.census.imageSets}/${st.census.stagedImages}/${st.census.mp3}`;
  canvas.dataset.rop5Tables = `${st.tables.sets}/${st.tables.soundRows}`;
  canvas.dataset.rop5Script = `${st.script.chunks}/${st.script.blocks}/${st.script.commands}`;
  for (const key of ['rop5Title', 'rop5Font', 'rop5Fire', 'rop5Sfx', 'rop5Popup', 'rop5NewGame', 'rop5FormState']) {
    canvas.dataset[key] = 'none';
  }
  return true;
}

/**
 * Drawable adapter: the port's surface builder needs `Uint8ClampedArray`
 * ImageData bytes, while the asset loader hands `Uint8Array` slices.
 * @param {any} state
 * @param {{ key?: any, w?: number, h?: number, rgba?: any }} [spec]
 * @returns {any}
 */
function createRoP5Drawable(state, spec = {}) {
  const rgba = spec.rgba;
  const clamped = rgba && rgba.buffer
    ? new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength)
    : rgba;
  return state.ports.surface.createDrawable({ ...spec, rgba: clamped });
}

/**
 * Mirror canonical UI/option sound IDs onto the diag `cflUiReq` trace seam
 * so listeners observe exact SET_31 IDs even when multiple IDs share one MP3.
 * @param {any} state
 * @param {any} audio
 * @returns {void}
 */
function wrapAudioUiSoundTrace(state, audio) {
  if (!audio || typeof audio !== 'object') return;
  const emit = (req) => state.ports?.diag?.emitTrace?.({ kind: 'cflUiReq', req });
  if (typeof audio.playUiSound === 'function') {
    const orig = audio.playUiSound.bind(audio);
    try {
      audio.playUiSound = (id) => {
        const out = orig(id);
        if (Number.isInteger(id)) emit(['ui_sound', id]);
        return out;
      };
    } catch { /* expected: frozen mock audio keeps its own method */ }
  }
  if (typeof audio.playUiSoundForOption === 'function') {
    const orig = audio.playUiSoundForOption.bind(audio);
    try {
      audio.playUiSoundForOption = (line, id) => {
        const out = orig(line, id);
        if (Number.isInteger(line) && Number.isInteger(id)) emit(['option_sound', line, id]);
        return out;
      };
    } catch { /* expected: frozen mock audio keeps its own method */ }
  }
}

/**
 * @param {any} state
 * @param {(rel: string) => Promise<any>} fetchJson5
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes5
 * @returns {Promise<void>}
 */
async function mountSessionTitle(state, fetchJson5, fetchBytes5) {
  try {
    const built = await createRoP5TitleHosts({
      fetchJson: fetchJson5,
      fetchBytes: fetchBytes5,
      manifest: state.boot.manifest,
      tables: state.boot.tables,
      surface: state.designSurface,
      menuState: ROP5_PLAY_NEWGAME_MENU,
      vm: {
        fireScript: (id) => {
          if (!state.play) throw new Error('rop5-play-unavailable (play loop refused: see dataset.rop5Play)');
          return state.play.startBlock(id);
        },
      },
      createDrawable: (spec) => createRoP5Drawable(state, spec),
      createAudioElement: ({ domId }) => state.audioCtrl.createAudioElement({ domId }),
      patchPolicy: state.policy,
    });
    state.titleBuilt = built;
    state.hosts.formHost = built.formHost;
    state.hosts.painters = built.painters;
    state.audioHost = built.audio ?? null;
    wrapAudioUiSoundTrace(state, state.audioHost);
    state.hosts.audio = built.audio;
    state.assets = built.assets ?? null;
    const s = built.stats;
    state.canvas.dataset.rop5Title = `ready:${s.registered}/${s.spriteCtrls}/${s.spriteSets}/${s.imageKeys}`;
  } catch (error) {
    state.canvas.dataset.rop5Title = `refused:${refusalOf(error)}`;
  }
}

/**
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes5
 * @param {number} setNo
 * @returns {Promise<Uint8Array>}
 */
function fetchSpriteSetBytes5(fetchBytes5, setNo) {
  return fetchBytes5(`blobs/sprite.png/1_${setNo}.bin`);
}

/**
 * Deduped sprite-set byte transport: the session mount and the play loop's
 * boot-wrapped mount share this one function, so a set requested by both the
 * title router and Play fetches its bytes exactly once per session.
 * @param {any} state
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes5
 * @returns {(setNo: number) => Promise<Uint8Array>}
 */
function sessionSpriteBytesLoader(state, fetchBytes5) {
  const cache = state._spriteBytesCache ?? new Map();
  state._spriteBytesCache = cache;
  return (setNo) => {
    const hit = cache.get(setNo);
    if (hit) return hit;
    const pending = Promise.resolve().then(() => fetchSpriteSetBytes5(fetchBytes5, setNo));
    cache.set(setNo, pending);
    pending.catch(() => { if (cache.get(setNo) === pending) cache.delete(setNo); });
    return pending;
  };
}

/**
 * Deduped image transport over the title asset loader (manifest-backed).
 * @param {any} state
 * @returns {any}
 */
function sessionImageLoader(state) {
  if (typeof state.assets?.loadImage !== 'function') return undefined;
  const cache = state._imageLoadCache ?? new Map();
  state._imageLoadCache = cache;
  return (/** @type {any} */ set, /** @type {any} */ img) => {
    const key = `${set}/${img}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const pending = Promise.resolve().then(() => state.assets.loadImage(set, img));
    cache.set(key, pending);
    pending.catch(() => { if (cache.get(key) === pending) cache.delete(key); });
    return pending;
  };
}

/**
 * ONE canonical art mount per session: title router paint, router prefetch
 * and the play loop's `art` adapter all resolve through this single decoded
 * cache. Created once the boot manifest/tables, the byte transport and the
 * drawable factory are available (after the title hosts mount the loader).
 * @param {any} state
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes5
 * @returns {any}
 */
export function createRoP5SessionArtMount(state, fetchBytes5) {
  if (!state || typeof fetchBytes5 !== 'function') return null;
  if (state.artMount) return state.artMount;
  state.artMount = createRoP5ArtMount({
    loadSetBytes: sessionSpriteBytesLoader(state, fetchBytes5),
    loadImage: sessionImageLoader(state),
    createDrawable: (spec) => createRoP5Drawable(state, spec),
  });
  state.routerAssets = null;
  createSessionRouterAssets(state);
  return state.artMount;
}

/**
 * Router-stack assets adapter backed by the session art mount; newly
 * requested sets schedule a coalesced repaint when their decode lands.
 * @param {any} state
 * @returns {any}
 */
export function createSessionRouterAssets(state) {
  if (state.routerAssets) return state.routerAssets;
  if (!state?.artMount) return null;
  state.routerAssets = createRoP5RouterAssets(state.artMount, {
    formOf: (formId) => state.router?.formOf?.(formId) ?? null,
    onNeed: () => scheduleArtMountRepaint(state),
  });
  return state.routerAssets;
}

/** @param {any} state @returns {void} */
function repaintArtMountFrame(state) {
  if (state.disposed || !state.boot) return;
  if (typeof state.isCurrent === 'function' && !state.isCurrent()) return;
  try {
    repaintCurrentFrame(state);
  } catch (error) {
    if (state.canvas?.dataset) state.canvas.dataset.rop5Paint = `refused:${refusalOf(error)}`;
  }
}

/**
 * Coalesced repaint hook for async art: while any load is in flight, drain
 * the mount once and repaint the current frame (title or play) on landing.
 * @param {any} state
 * @returns {void}
 */
function scheduleArtMountRepaint(state) {
  const mount = state?.artMount;
  if (!mount || state._artRepaintScheduled || state.disposed) return;
  if (typeof mount.pendingCount === 'function' && mount.pendingCount() === 0) return;
  if (typeof mount.drain !== 'function') return;
  state._artRepaintScheduled = true;
  mount.drain().then(
    () => { state._artRepaintScheduled = false; repaintArtMountFrame(state); },
    () => { state._artRepaintScheduled = false; },
  );
}

/** Mute router option effects while seeding from the already-live audio host. */
function silenceRoP5OptionAudio(audio) {
  if (!audio || typeof audio !== 'object') return () => {};
  const saved = [];
  for (const name of ['setOption', 'playUiSound', 'playUiSoundForOption']) {
    if (typeof audio[name] !== 'function') continue;
    try {
      const desc = Object.getOwnPropertyDescriptor(audio, name);
      if (desc && !desc.configurable && !desc.writable) continue;
      saved.push([name, audio[name]]);
      audio[name] = () => {};
    } catch { /* expected: a frozen host audio keeps its methods */ }
  }
  return () => {
    for (const [name, fn] of saved) {
      try { audio[name] = fn; } catch { /* expected: a frozen host audio keeps its methods */ }
    }
  };
}

/** @param {any} router @param {string} bus @param {number} targetLevel @returns {void} */
function adjustRouterOptionLevel(router, bus, targetLevel) {
  const base = bus === 'bg' ? 'Sound_Line1' : (bus === 'eff' ? 'Sound_Line2' : 'Sound_Line3');
  for (let guard = 0; guard < 12; guard += 1) {
    const cur = router.optionStateOf?.() ?? null;
    const level = Number.isInteger(cur?.level?.[bus])
      ? cur.level[bus]
      : Math.trunc(Number(cur?.vol?.[bus] ?? 0) / 10);
    if (level === targetLevel) return;
    const panel = `${base}_${level < targetLevel ? 'RBtn' : 'LBtn'}`;
    router.dispatch('options', panel, ROP5_TOUCH_ACTIVATE, null);
  }
}

/** @param {any} opt @param {any} cur @returns {boolean} */
function routerOptionsMatchAudio(opt, cur) {
  if (Number.isInteger(opt.vib) && cur.vib !== (opt.vib ? 1 : 0)) return false;
  for (const bus of ['bg', 'eff', 'voice']) {
    if (!Number.isInteger(opt[bus])) continue;
    const target = Math.max(0, Math.min(10, Math.trunc(opt[bus] / 10)));
    const level = Number.isInteger(cur?.level?.[bus])
      ? cur.level[bus]
      : Math.trunc(Number(cur?.vol?.[bus] ?? 0) / 10);
    if (level !== target) return false;
  }
  return true;
}

/** @param {any} router @returns {boolean} */
function isOptionsMounted(router) {
  const stack = typeof router?.stackOf === 'function' ? router.stackOf() : [];
  return Array.isArray(stack) && stack.some((f) => f?.screen === 'options');
}

/**
 * Reseed the router option state from the live audio host snapshot (the
 * SfA slot-0 option lane loaded by the play loop) before options opens.
 * @param {any} state
 * @param {any} [router]
 * @returns {boolean}
 */
function syncRouterOptionsFromAudio(state, router = null) {
  const raw = router ?? state?.routerRaw ?? state?.router;
  if (!raw || typeof raw.optionStateOf !== 'function' || typeof raw.dispatch !== 'function') return false;
  const snap = typeof state.audioHost?.snapshot === 'function' ? state.audioHost.snapshot() : null;
  const opt = snap?.opt;
  if (!opt || typeof opt !== 'object') return false;
  const cur = raw.optionStateOf();
  if (!cur || routerOptionsMatchAudio(opt, cur)) return false;
  const restore = silenceRoP5OptionAudio(state.audioHost);
  try {
    if (Number.isInteger(opt.vib) && cur.vib !== (opt.vib ? 1 : 0)) {
      raw.dispatch('options', 'GamePlay_Line1_LBtn', ROP5_TOUCH_ACTIVATE, null);
    }
    for (const bus of ['bg', 'eff', 'voice']) {
      if (!Number.isInteger(opt[bus])) continue;
      const target = Math.max(0, Math.min(10, Math.trunc(opt[bus] / 10)));
      adjustRouterOptionLevel(raw, bus, target);
    }
  } finally {
    restore();
  }
  return true;
}

/**
 * Thin wrapper around the frozen router API: option opens always reseed from
 * the live audio host, including opens triggered inside a routed action or
 * RouteMap close tick.
 * @param {any} router
 * @param {any} state
 * @returns {any}
 */
function wrapSessionRouter(router, state) {
  const wrapped = {};
  const overridden = new Set(['open', 'tick', 'feed', 'press', 'move', 'release', 'dispatch']);
  for (const key of Reflect.ownKeys(router)) {
    if (typeof key === 'string' && overridden.has(key)) continue;
    const desc = Object.getOwnPropertyDescriptor(router, key);
    if (desc) Object.defineProperty(wrapped, key, { ...desc, configurable: true });
  }
  // Reseed only where Options is actually involved: an `options` dispatch,
  // any input while Options is mounted, or a tick/action that just opened
  // Options. Pressing RouteMap / Extra / Collection rows that stay off
  // Options never silently re-dispatches option panels.
  const synced = (name) => (...args) => {
    const optionsBefore = isOptionsMounted(router);
    if (optionsBefore || (name === 'dispatch' && args[0] === 'options')) {
      syncRouterOptionsFromAudio(state, router);
    }
    const result = router[name](...args);
    if (!optionsBefore && isOptionsMounted(router)) {
      syncRouterOptionsFromAudio(state, router);
    }
    return result;
  };
  for (const name of overridden) {
    if (typeof router[name] !== 'function') continue;
    const fn = name === 'open'
      ? (screen, ctx = {}) => {
        if (screen === 'options') syncRouterOptionsFromAudio(state, router);
        return router.open(screen, ctx);
      }
      : synced(name);
    Object.defineProperty(wrapped, name, { enumerable: true, configurable: true, writable: true, value: fn });
  }
  return Object.freeze(wrapped);
}

/**
 * Warm the router forms' visible sprite sets into the ONE session art mount
 * and register the session tree painter as form-paint's shared painter, so
 * title and play router paints reuse the same decoded cache. Fire-and-
 * forget: prefetch never blocks boot, and landing repaints the live frame.
 * @param {any} state
 * @param {Record<string, any>} forms
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes5
 * @returns {any}
 */
function wireSessionRouterPrefetch(state, forms, fetchBytes5) {
  if (!state.artMount) createRoP5SessionArtMount(state, fetchBytes5 ?? state.fetchBytes5);
  const painter = createRoP5SessionTreePainter({
    artMount: state.artMount,
    assets: createSessionRouterAssets(state),
    onLoad: () => scheduleArtMountRepaint(state),
  });
  setRoP5FormTreePainter(painter);
  state.formTrees = painter;
  for (const form of Object.values(forms)) {
    const hydration = ROP5_FORM_HYDRATION[form.formId] ?? null;
    painter.prefetchForm(form, { surface: state.designSurface, hydration }).catch(() => {
      /* expected: sprite prefetch is best-effort and never blocks boot */
    });
    for (const setNo of ROP5_FORM_REQUIRED_SETS[form.formId] ?? []) state.artMount?.requestSet?.(setNo);
  }
  return painter;
}

/** @param {any} state @returns {any} */
function sessionRouteCurrencies(state) {
  const totals = state.play?.status?.()?.serverData?.totals ?? null;
  if (!totals || typeof totals !== 'object') return null;
  const film = Number.isFinite(totals[4]) ? Math.max(0, Math.trunc(totals[4])) : 5;
  const token = Number.isFinite(totals[2]) ? Math.max(0, Math.trunc(totals[2])) : 0;
  const cash = Number.isFinite(totals[5]) ? Math.max(0, Math.trunc(totals[5])) : 0;
  return Object.freeze({ film, maxFilm: Math.max(5, film), token, cash });
}

/** @param {any} state @returns {number | null} */
function sessionSavedChapter(state) {
  const ch = state.play?.status?.()?.chapter;
  return Number.isInteger(ch) && ch >= 0 ? ch : null;
}

/** @param {any} state @returns {Set<number> | undefined} */
function sessionProfileReadOrdinals(state) {
  const fn = state.play?.profileNewReadOf;
  if (typeof fn !== 'function') return undefined;
  const read = new Set();
  for (let i = 0; i < 42; i += 1) {
    if (fn(i) === 0) read.add(i);
  }
  return read;
}

/** @param {any} state @returns {any} */
function buildSessionRouteModel(state) {
  const play = state.play ?? null;
  const curChapter = sessionSavedChapter(state);
  const opts = {
    cleared: play?.clearedChaptersOf?.() ?? [],
    ...(curChapter !== null ? { curChapter } : {}),
    ...(typeof play?.collectionOf === 'function' ? {
      collectionOf: (kind, idx) => play.collectionOf(kind, idx),
      collectionUnreadOf: (kind, idx) => (play.collectionOf(kind, idx) === 1 ? 1 : 0),
    } : {}),
    ...(typeof play?.extraOf === 'function' ? {
      extraOf: (kind, idx) => play.extraOf(kind, idx),
      extraUnreadOf: (kind, idx) => (play.extraOf(kind, idx) === 1 ? 1 : 0),
    } : {}),
  };
  const model = rop5BuildRouteModel(state.boot.tables, opts);
  if (!model) return null;
  const currencies = sessionRouteCurrencies(state);
  return currencies ? { ...model, currencies } : model;
}

/** @param {any} state @returns {any} */
function buildSessionCollectionState(state) {
  const play = state.play ?? null;
  const isUnlocked = (cat, idx) => Boolean(play?.collectionOf?.(cat, idx) > 0);
  const opts = {
    ...(typeof play?.collectionOf === 'function'
      ? { unread: (cat, idx) => play.collectionOf(cat, idx) === 1 } : {}),
    profileRead: sessionProfileReadOrdinals(state),
  };
  return buildRoP5CollectionState(state.boot.tables, isUnlocked, opts);
}

/** @param {any} state @returns {any} */
function buildSessionExtraState(state) {
  const play = state.play ?? null;
  const isUnlocked = (kind, idx) => Boolean(play?.extraOf?.(kind, idx) > 0);
  const opts = typeof play?.extraOf === 'function'
    ? { unread: (kind, idx) => play.extraOf(kind, idx) === 1 }
    : {};
  return buildRoP5ExtraState(state.boot.tables, isUnlocked, opts);
}

/**
 * @param {any} state
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes5
 * @returns {Promise<void>}
 */
async function mountSessionRouter(state, fetchBytes5) {
  try {
    const forms = await rop5RouterForms(fetchBytes5);
    const initialRoute = rop5BuildRouteModel(state.boot.tables);
    const raw = createRoP5FormRouter({
      forms,
      tables: state.boot.tables,
      route: () => buildSessionRouteModel(state),
      collection: () => buildSessionCollectionState(state),
      extra: () => buildSessionExtraState(state),
      surface: state.designSurface,
      save: (info) => (state.play
        ? state.play.doSave({ ...info, via: 'router', nativeVia: info.via })
        : { saved: false, refusal: 'rop5-play-unavailable' }),
      audio: state.audioHost,
      onProfileClose: (viewed) => state.play?.closeProfileMenu?.(viewed),
      onEndingRead: (idx) => state.play?.markEndingRead?.(idx),
      onExtraRead: (kind, idx) => state.play?.markExtraRead?.(kind, idx),
      extraUnlocked: (kind, idx) => Boolean(state.play?.extraOf?.(kind, idx) > 0),
      existDg: (row) => Boolean(state.play?.continueAvailableOf?.(row?.chapter ?? row?.index)),
      onExit: () => { try { exitToSelector(state); } catch { /* expected: exit teardown is best-effort */ } },
    });
    state.routerRaw = raw;
    state.routerForms = forms;
    state.router = wrapSessionRouter(raw, state);
    state.canvas.dataset.rop5FormRouter = `mounted:${Object.keys(forms).length}${initialRoute ? ':route-nodes' : ''}`;
  } catch (error) {
    state.canvas.dataset.rop5FormRouter = `refused:${refusalOf(error)}`;
    state.routerRaw = null;
    state.routerForms = null;
    state.router = null;
  }
}

/**
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes5
 * @param {number} [concurrency]
 * @returns {Promise<any>}
 */
async function rop5LoadMapEdgeTable(fetchBytes5, concurrency = 24) {
  try {
    const rawIdx = await fetchBytes5('blobs/slm.png/0.bin');
    const index = rawIdx instanceof Uint8Array ? rawIdx : new Uint8Array(rawIdx);
    const { count } = parseRoP5SlmIndex(index);
    const records = new Array(count);
    for (let base = 0; base < count; base += concurrency) {
      const end = Math.min(count, base + concurrency);
      const batch = [];
      for (let slot = base; slot < end; slot += 1) {
        batch.push(fetchBytes5(`blobs/slm.png/1_${slot}.bin`).then((raw) => {
          records[slot] = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
        }));
      }
      await Promise.all(batch);
    }
    return createRoP5MapEdgeTable({ index, readRecord: (slot) => records[slot] });
  } catch {
    return null;
  }
}

/**
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes5
 * @param {any} boot
 * @returns {Promise<any>}
 */
async function rop5LoadBootGeometry(fetchBytes5, boot) {
  const [dial, hud, lockpick, scratch, roll, keypad, montage] = await Promise.all([
    rop5DialFormGeometry(fetchBytes5, boot.surface),
    rop5HudFormGeometry(fetchBytes5, boot.surface),
    rop5LockPickFormGeometry(fetchBytes5, boot.tables, boot.surface),
    rop5ScratchFormGeometry(fetchBytes5, boot.surface),
    rop5MinigameFormGeometry(fetchBytes5, 41, boot.surface),
    rop5MinigameFormGeometry(fetchBytes5, 40, boot.surface),
    rop5MontageFormGeometry(fetchBytes5, boot.tables, boot.surface),
  ]);
  return { dial, hud, lockpick, scratch, roll, keypad, montage };
}

/**
 * Seed the live pass-character slots from host options or the six offline
 * Form-3 target slots (regs 92..97).
 * @param {any} state
 * @returns {readonly any[]}
 */
function seedRoP5PassChars(state) {
  if (state.passChars) return state.passChars;
  const fromHost = state.hostOptions?.passChars;
  let seeded = ROP5_PASS_CHARS_SEED;
  if (Array.isArray(fromHost)) seeded = Object.freeze([...fromHost]);
  else if (Number.isInteger(fromHost) && fromHost >= 0) seeded = Object.freeze([fromHost]);
  else if (fromHost && Number.isInteger(fromHost.mask)) {
    const ids = [];
    for (let bit = 0; bit < 6; bit += 1) if ((fromHost.mask >>> bit) & 1) ids.push(bit);
    seeded = Object.freeze(ids);
  }
  state.passChars = seeded;
  return seeded;
}

/** @param {any} state @param {any} play @returns {void} */
function wrapSessionPlayGuestGate(state, play = state.play) {
  if (!play || state._playGuestGateWrapped) return;
  state._playGuestGateWrapped = true;
  const origStatus = typeof play.status === 'function' ? play.status.bind(play) : null;
  const origDoSave = typeof play.doSave === 'function' ? play.doSave.bind(play) : null;
  const origContinue = typeof play.continueAvailableOf === 'function'
    ? play.continueAvailableOf.bind(play) : null;
  const origSetSaveGates = typeof play.setSaveGates === 'function' ? play.setSaveGates.bind(play) : null;
  try {
    if (origStatus) {
      play.status = () => {
        const out = origStatus();
        if (!state.guestFlag || !out || typeof out !== 'object') return out;
        return Object.freeze({
          ...out,
          saveGates: Object.freeze({ ...(out.saveGates ?? {}), guest: 1 }),
        });
      };
    }
    if (origDoSave) {
      play.doSave = (at = {}) => {
        if (!state.guestFlag) return origDoSave(at);
        return Object.freeze({
          saved: false,
          saveType: at?.saveType ?? 0,
          gated: true,
          reason: 'rop5-play-save-gated:guest ([GameSwitch+0x27] @0x18b316; GetFileName @0x189b22)',
        });
      };
    }
    if (origContinue) {
      play.continueAvailableOf = (ch) => (state.guestFlag ? false : origContinue(ch));
    }
    if (origSetSaveGates) {
      play.setSaveGates = (gates = {}) => {
        const hasGuest = Boolean(gates && Object.prototype.hasOwnProperty.call(gates, 'guest'));
        if (hasGuest) state.guestFlag = gates.guest ? 1 : 0;
        const out = origSetSaveGates(gates);
        return hasGuest
          ? Object.freeze({ ...(out ?? {}), guest: state.guestFlag ? 1 : 0 })
          : out;
      };
    }
  } catch { /* expected: a frozen play shim keeps its bare API */ }
}

/** @param {any} state @param {any} play @returns {void} */
function wrapSessionPlayChapterClearApi(state, play = state.play) {
  if (!play || state._playChapterClearWrapped) return;
  state._playChapterClearWrapped = true;
  try {
    if (typeof play.takeChapterClearGoMainMenu !== 'function') {
      play.takeChapterClearGoMainMenu = () => {
        const session = typeof play.sessionOf === 'function' ? play.sessionOf() : null;
        if ((session?.goMainMenuOpOf?.() ?? 0) !== 83) return false;
        return session?.takeGoMainMenu?.() === true;
      };
    }
  } catch { /* expected: a frozen play shim keeps its bare API */ }
}

/** @param {any} state @returns {void} */
function raiseRoP5GuestFlag(state) {
  state.guestFlag = 1;
  const play = state.play;
  if (!play) return;
  wrapSessionPlayGuestGate(state, play);
  try {
    if (typeof play.setGuestFlag === 'function') play.setGuestFlag(1);
    else if (typeof play.setSaveGates === 'function') play.setSaveGates({ guest: 1 });
  } catch { /* expected: a foreign play shim without guest gates refuses */ }
}

/**
 * @param {any} state
 * @param {any} geometry
 * @param {any} mapEdge
 * @returns {void}
 */
function createSessionPlayLoop(state, geometry, mapEdge) {
  const designSurface = state.designSurface;
  if (!state.artMount && state.fetchBytes5) createRoP5SessionArtMount(state, state.fetchBytes5);
  try {
    state.play = createRoP5PlayLoop({
      boot: state.boot,
      tables: state.boot.tables,
      audio: state.audioHost,
      surface: designSurface,
      storage: state.storage,
      patchPolicy: state.policy,
      hudForm: geometry.hud,
      now: () => sessionNow(state),
      router: state.router,
      // Canonical: boot wraps `art` in its own mount, so pass the session
      // mount itself — its deduped transports make title/play share one
      // fetch per set/image (see `createRoP5SessionArtMount`).
      art: state.artMount ?? (state.assets ? {
        loadSetBytes: async (setNo) => fetchSpriteSetBytes5(state.fetchBytes5, setNo),
        loadImage: async (set, img) => state.assets.loadImage(set, img),
        createDrawable: (spec) => createRoP5Drawable(state, spec),
      } : null),
      lockpickGeometry: geometry.lockpick,
      scratchGeometry: geometry.scratch,
      rollGeometry: geometry.roll,
      keypadGeometry: geometry.keypad,
      montageGeometry: geometry.montage,
      mapEdge,
      cflUiBridge: state.cflUiBridge ?? null,
      qteCenter: () => ({
        cx: designSurface.width >> 1,
        cy: designSurface.height >> 1,
      }),
      dialCenter: () => geometry.dial,
      loadField: (map) => state.fetchBytes5(`blobs/slm.png/1_${map}.bin`),
      passChars: state.passChars ?? seedRoP5PassChars(state),
      onSaveFailure: (sf) => publishRoP5SaveFailure(state.canvas, state.notify, sf),
    });
    wrapSessionPlayGuestGate(state);
    wrapSessionPlayChapterClearApi(state);
    state.canvas.dataset.rop5Play = `ready:${ROP5_PLAY_ENTRY_BLOCK}`;
    state.storageErrors?.flushPending();
  } catch (error) {
    state.canvas.dataset.rop5Play = `refused:${refusalOf(error)}`;
  }
}

/**
 * @param {any} state
 * @param {(rel: string) => Promise<Uint8Array>} fetchBytes5
 * @returns {Promise<void>}
 */
async function mountSessionPlay(state, fetchBytes5) {
  const [mapEdge, geometry] = await Promise.all([
    rop5LoadMapEdgeTable(fetchBytes5),
    rop5LoadBootGeometry(fetchBytes5, { ...state.boot, surface: state.designSurface }),
  ]);
  if (!state.isCurrent()) return;
  state.canvas.dataset.rop5Adaptive = 'browser-adaptive';
  createSessionPlayLoop(state, geometry, mapEdge);
  if (state.play) restoreSavedLanes(state);
  syncRouterOptionsFromAudio(state);
}

/**
 * @param {any} state
 * @returns {void}
 */
function restoreSavedLanes(state) {
  try {
    const chapters = rop5ListSavedChapters(state.storage, 'dg');
    if (chapters.length === 0) {
      state.canvas.dataset.rop5Restored = 'fresh';
      return;
    }
    const r = state.play.restoreSave(chapters);
    state.canvas.dataset.rop5Restored = r.bgmResume
      ? `saved:dg.${r.bgmResume.chapter}:bgm${r.bgmResume.id}`
      : `saved:chapters:${chapters.join(',')}`;
    if (r.position) {
      state.canvas.dataset.rop5PlayPos = `saved:${r.position.chapter}:${r.position.block}`;
    }
  } catch (error) {
    state.canvas.dataset.rop5Restored = `refused:${refusalOf(error)}`;
  }
}

/**
 * @param {any} state
 * @returns {Promise<void>}
 */
async function loadSessionTitleFonts(state) {
  const probe = '회색도시';
  const specs = ROP5_TITLE_FONTS.flatMap((font) => specsForRoP5TitleFont(font));
  const assetBaseUrl = state.hostOptions?.assetBaseUrl ?? ROP5_DATA_BASE;
  try {
    await ensureRop5FontsLoaded(assetBaseUrl, state.doc, state.win);
    await state.ports.net.loadFonts(specs);
    const fontSet = state.doc?.fonts;
    if (!fontSet || typeof fontSet.load !== 'function' || typeof fontSet.check !== 'function') {
      state.canvas.dataset.rop5Font = 'loaded';
      return;
    }
    await Promise.all(specs.map((spec) => fontSet.load(spec, probe)));
    const missing = ROP5_TITLE_FONTS.filter((font) => (
      specsForRoP5TitleFont(font).some((spec) => !fontSet.check(spec, probe))
    ));
    state.canvas.dataset.rop5Font = missing.length === 0
      ? 'loaded'
      : `refused:rop5-font-missing (${missing.map((font) => font.file).join(',')})`;
  } catch (error) {
    state.canvas.dataset.rop5Font = `refused:rop5-font-missing (${refusalOf(error)})`;
  }
}

/** @param {any} state @returns {boolean} */
function isPlayActive(state) {
  const phase = safePlayPhaseOf(state);
  if (!phase || !['scene', 'done', 'refused'].includes(phase)) return false;
  return state.play?.worldOf?.() !== 'mainmenu';
}

/** @param {any} state @returns {void} */
function syncBgm(state, refusal = null, suspended = null) {
  if (!state.audioCtrl) return;
  state.audioCtrl.syncBgmDataset(
    state.audioHost,
    refusal,
    state.audioCtrl.isMuted(),
    suspended === null ? state.boot?.suspendedOf?.() === true : suspended === true,
  );
}

/**
 * @param {any} state
 * @param {any} verdicts
 * @returns {void}
 */
function publishVerdicts(state, verdicts) {
  const canvas = state.canvas;
  for (const verdict of verdicts ?? []) {
    if (!verdict || verdict.status !== 'fire' || !verdict.result) continue;
    canvas.dataset.rop5Fire = `${verdict.handlerId}:${verdict.event?.touchType ?? '?'}`;
    try {
      if (typeof verdict.result.sound === 'number' && state.audioHost) {
        const played = state.audioHost.playUiSound(verdict.result.sound);
        canvas.dataset.rop5Sfx = `${played.id}:${played.file}`;
      }
    } catch (error) {
      canvas.dataset.rop5Sfx = `refused:${refusalOf(error)}`;
    }
    const branch = verdict.result.branch;
    if (branch && branch.kind === 'popup') {
      canvas.dataset.rop5Popup = `${branch.popup}:slot${branch.textSlot}`;
    }
    if (verdict.handlerId === 'OnKeypress/RightBottomBtn1'
      || verdict.handlerId === 'OnKeypress/RightBottomBtn2') {
      canvas.dataset.rop5NewGame = rop5BranchSummary(verdict.result.branch);
      publishTitleNewGameBranch(state, branch);
    }
    if (verdict.result.closed === true) canvas.dataset.rop5FormState = 'closed';
  }
}

/** @param {any} play @returns {boolean} */
function titlePlayReady(play) {
  if (!play) return false;
  return play.phaseOf?.() === 'menu' || play.worldOf?.() === 'mainmenu';
}

/** @param {any} state @param {any} branch @returns {number} */
function replayChapterOf(state, branch) {
  for (const candidate of [branch?.chapter, branch?.chA, branch?.chB]) {
    if (Number.isInteger(candidate)) return candidate;
  }
  const intro = state.play?.introChapterOf?.();
  return Number.isInteger(intro) ? intro : 0;
}

/** @param {any} state @param {any} branch @returns {void} */
function publishTitleNewGameBranch(state, branch) {
  const play = state.play;
  if (!play || !titlePlayReady(play)) return;
  const isNetwork = branch?.kind === 'network' && branch.req === ROP5_PLAY_NEWGAME_REQ;
  const isReplay = branch?.kind === 'replay';
  if (!isNetwork && !isReplay) return;
  try {
    const fired = isReplay
      ? (typeof play.realRunNewGame === 'function'
        ? play.realRunNewGame({ chapter: replayChapterOf(state, branch) })
        : play.newGame({ chapter: replayChapterOf(state, branch) }))
      : play.newGame();
    const entry = fired?.entry ?? '-';
    state.canvas.dataset.rop5NewGame = isNetwork
      ? `network:0x1e:${fired.status}:${fired.entry}`
      : `replay:${fired?.status ?? 'none'}:${entry}`;
    state.canvas.dataset.rop5PlayPhase = String(fired?.status === 'fired' ? 'scene' : fired?.status);
    if (fired?.status === 'fired') syncGameManagerState(state, 'play');
    state.loop?.start();
  } catch (error) {
    state.canvas.dataset.rop5NewGame = `refused:${refusalOf(error)}`;
  }
}

/**
 * @param {any} state
 * @param {any} f
 * @returns {void}
 */
export function publishPlayDataset(state, f) {
  if (!f) {
    syncRouterDataset(state);
    return;
  }
  const canvas = state.canvas;
  canvas.dataset.rop5PlayPhase = String(f.phase);
  canvas.dataset.rop5PlayBlock = String(f.block ?? '');
  canvas.dataset.rop5PlayWaits = (f.waits ?? []).join(',');
  canvas.dataset.rop5PlayText = String(f.text ?? '').slice(0, 240);
  canvas.dataset.rop5PlayFrames = String(f.frames ?? 0);
  canvas.dataset.rop5PlayPaint = String(f.painted ?? 0);
  if (f.route) canvas.dataset.rop5PlayRoute = String(f.route).slice(0, 80);
  canvas.dataset.rop5PlayGameOver = (f.screens ?? []).includes('gameover') ? 'mounted' : 'none';
  publishRunnerDataset(canvas, f);
  if (f.refusal) canvas.dataset.rop5PlayRefusal = String(f.refusal).slice(0, 300);
  else delete canvas.dataset.rop5PlayRefusal;
  publishSaveFailureDataset(state, f);
  syncRouterDataset(state);
}

/**
 * @param {any} canvas
 * @param {any} f
 * @returns {void}
 */
function publishRunnerDataset(canvas, f) {
  if (f.runner?.qte) {
    const q = f.runner.qte;
    canvas.dataset.rop5PlayQte = `${q.kind ?? '-'}:${q.phase ?? '-'}:${q.feedback ?? '-'}`
      + `:gauge=${q.gaugeFrac == null ? '-' : q.gaugeFrac.toFixed(2)}:t=${q.timeLeftFrac == null ? '-' : q.timeLeftFrac.toFixed(2)}`
      + (q.refusals?.length ? `:refused=${q.refusals[0].split(' ')[0]}` : '');
  } else delete canvas.dataset.rop5PlayQte;
  if (f.runner?.dial) {
    const d = f.runner.dial;
    canvas.dataset.rop5PlayDial = `${d.phase ?? '-'}:n=${d.currentNumber ?? '-'}:entered=${d.index ?? '-'}/${d.count ?? '-'}`;
  } else delete canvas.dataset.rop5PlayDial;
}

/**
 * @param {any} state
 * @param {any} f
 * @returns {void}
 */
function publishSaveFailureDataset(state, f) {
  const sf = f.saveFailure ?? f.lastSaveFailure ?? null;
  if (!sf) return;
  const keys = Array.isArray(sf.keys) && sf.keys.length ? sf.keys.join(',') : '-';
  const reason = String(sf.reason ?? 'save-failed').slice(0, 120);
  state.canvas.dataset.rop5PlaySaveFailure = `${sf.via ?? 'save'}:${sf.saveType ?? 'null'}:${keys}:${reason}`;
  state.notify(`회색도시 — 저장 실패 (${reason})`);
  if (state.play && typeof state.play.consumeSaveFailure === 'function') state.play.consumeSaveFailure();
}

/**
 * @param {any} state
 * @param {any} f
 * @returns {void}
 */
function publishPlayFrame(state, f) {
  publishPlayDataset(state, f);
  syncBgm(state);
}

/** Modal/router screens mirrored onto `dataset.rop5Popup` (confirm included). */
const ROP5_ROUTER_POPUP_SCREENS = new Set([
  'popup', 'confirm', 'timeup', 'gameover', 'popupInfo', 'popupItem', 'popupChar',
]);

/**
 * @param {any[]} stack
 * @returns {string | null}
 */
function routerPopupScreenOf(stack) {
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    const screen = stack[i]?.screen ?? null;
    if (screen && ROP5_ROUTER_POPUP_SCREENS.has(screen)) return screen;
  }
  return null;
}

/** @param {any} state @returns {any} */
function safePlayPhaseOf(state) {
  try {
    return state?.play?.phaseOf?.() ?? null;
  } catch { /* expected: a foreign play shim without a phase answers null */ return null; }
}

/** @param {any} state @param {string} next @returns {void} */
function syncGameManagerState(state, next) {
  if (!state?.gameManager || !next) return;
  try { state.gameManager.setState(next); } catch { /* expected: manager refuses unknown states */ }
}

/**
 * Canonical router dataset sync for BOTH title and play lanes: publishes the
 * mounted stack (`route`, `gameMenu>options`, `none`, ...) and the active
 * popup screen (topmost confirm/CommonPopup/info popup, else `none`).
 * @param {any} state
 * @returns {void}
 */
export function syncRouterDataset(state) {
  const canvas = state?.canvas;
  if (!canvas?.dataset) return;
  const stack = state.router?.stackOf?.() ?? [];
  const stackValue = stack.length ? stack.map((frame) => frame.screen).join('>') : 'none';
  canvas.dataset.rop5RouterStack = stackValue;
  const popup = routerPopupScreenOf(stack);
  if (popup) canvas.dataset.rop5Popup = popup;
  else if (ROP5_ROUTER_POPUP_SCREENS.has(canvas.dataset.rop5Popup)) canvas.dataset.rop5Popup = 'none';
  // Wave 2 surface sync: the RouteMap owns the surface while it (or a page
  // stacked over it) is open; an empty stack over active play (including
  // 0-wait live fields whose opening block finished with `phase === 'done'`)
  // owns play. The Logo state owns its own datasets until handover to Title.
  if (canvas.dataset.rop5State === 'logo') return;
  const routesOpen = stack.some((frame) => frame.screen === 'route');
  if (routesOpen) {
    canvas.dataset.rop5State = 'route';
    canvas.dataset.rop5Form = '43';
    syncGameManagerState(state, 'route');
  } else if (stack.length === 0 && (safePlayPhaseOf(state) === 'scene' || isPlayActive(state))) {
    canvas.dataset.rop5State = 'play';
    canvas.dataset.rop5Form = '1';
    syncGameManagerState(state, 'play');
  }
}

/** @param {any} state @returns {boolean} */
function isTitleRouterSurfaceActive(state) {
  const stack = state.router?.stackOf?.() ?? [];
  return stack.some((f) => !ROP5_TITLE_MODAL_ROUTER_SCREENS.has(f.screen))
    || state.canvas?.dataset?.rop5State === 'route';
}

/** @param {any} state @returns {string} */
function titleVersionTextForBridge(state) {
  return rop5TitleVersionDrawCall(23, null, state.boot?.tables ?? null)?.text ?? '1.0.0';
}

/** @param {any} state @param {boolean} active @returns {any} */
function introBridgeStateFor(state, active) {
  if (!active) return { active: false };
  const info = state.hosts?.formHost?.introStateOf?.() ?? null;
  return {
    active: true,
    parsedForm: state.titleForms?.[ROP5_INTRO_FORM_ID] ?? null,
    animatePanels: true,
    ...(info ? {
      introMeta: info.introMeta,
      menu: info.menu,
      completionRate: info.completionRate,
      rbbPressed: info.rbbPressed,
      cancelPressed: info.cancelPressed,
      closing: info.closing,
      dead: info.dead,
    } : {}),
  };
}

/** @param {any} state @returns {void} */
function syncBridgeForms(state) {
  const bridge = state.cflUiBridge;
  if (!bridge) return;
  const routerOwnsSurface = isTitleRouterSurfaceActive(state);
  const formId = state.boot?.formIdOf?.();
  const logoActive = Boolean(state.logoState && !state.logoState.snapshot().done);
  const surfaceReady = !isPlayActive(state)
    && !logoActive
    && !routerOwnsSurface
    && !state.boot?.suspendedOf?.();
  const titleActive = surfaceReady
    && (formId === ROP5_TITLE_FORM_ID || formId === ROP5_TITLE_FORM_S_ID);
  const introActive = surfaceReady && formId === ROP5_INTRO_FORM_ID;
  bridge.syncTitle({
    active: titleActive,
    formId,
    parsedForm: titleActive ? (state.titleForms?.[formId] ?? null) : null,
    versionText: titleActive ? titleVersionTextForBridge(state) : undefined,
    titleState: 'idle',
    pressedReg: null,
  });
  bridge.syncIntro?.(introBridgeStateFor(state, introActive));
  bridge.syncRouter(
    state.router,
    (id) => state.router?.formOf?.(id) ?? state.routerForms?.[id] ?? null,
  );
}

/** @param {any} state @returns {number} */
function paintTitleRouterLayer(state) {
  if ((state.router?.stackOf?.()?.length ?? 0) === 0) return 0;
  const ctx2d = state.boot?.ctx2dOf?.() ?? null;
  if (!ctx2d) return 0;
  return paintRoP5TitleRouterStack(ctx2d, state.router, createSessionRouterAssets(state), {
    surface: { width: ROP5_DESIGN_SURFACE.width, height: ROP5_DESIGN_SURFACE.height },
    tables: state.boot?.tables ?? null,
    artMount: state.artMount ?? null,
    cflUiBridge: state.cflUiBridge ?? null,
  });
}

/** @param {any} state @returns {number} */
function paintTitleRouterBackdropBlack(state) {
  const ctx2d = state.boot?.ctx2dOf?.() ?? null;
  if (!ctx2d || typeof ctx2d.fillRect !== 'function') return 0;
  const w = state.designSurface?.width ?? ROP5_DESIGN_SURFACE.width;
  const h = state.designSurface?.height ?? ROP5_DESIGN_SURFACE.height;
  return rop5WithDesignTransform(ctx2d, w, h, () => {
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, w, h);
    return 1;
  });
}

/** @param {any} state @returns {boolean} */
function paintTitleViaCflUiBridge(state) {
  const formId = state.boot.formIdOf?.();
  if (formId !== ROP5_TITLE_FORM_ID && formId !== ROP5_TITLE_FORM_S_ID) return false;
  if (!state.cflUiBridge || state.boot.suspendedOf?.()) return false;
  const ctx2d = state.boot?.ctx2dOf?.() ?? null;
  const routerAssets = createSessionRouterAssets(state);
  if (!ctx2d || !routerAssets) return false;
  state.cflUiBridge.syncIntro?.({ active: false });
  const synced = state.cflUiBridge.syncTitle({
    active: true,
    formId,
    parsedForm: state.titleForms?.[formId] ?? null,
    versionText: titleVersionTextForBridge(state),
    titleState: 'idle',
    pressedReg: null,
  });
  return synced && state.cflUiBridge.paintTitle(ctx2d, routerAssets);
}

/** @param {any} state @returns {boolean} */
function paintIntroViaCflUiBridge(state) {
  const formId = state.boot.formIdOf?.();
  if (formId !== ROP5_INTRO_FORM_ID) return false;
  if (!state.cflUiBridge || state.boot.suspendedOf?.()) return false;
  const ctx2d = state.boot?.ctx2dOf?.() ?? null;
  const routerAssets = createSessionRouterAssets(state);
  if (!ctx2d || !routerAssets) return false;
  state.cflUiBridge.syncTitle?.({ active: false });
  const synced = state.cflUiBridge.syncIntro?.(introBridgeStateFor(state, true));
  return Boolean(synced && state.cflUiBridge.paintIntro?.(ctx2d, routerAssets));
}

/**
 * Paint the title surface: Form 53/54 or Form 44 underneath any modal router
 * popup, or the router stack alone (black backdrop, never Form 53 bleed) once
 * a RouteMap / Options / Collection / Extra screen owns the surface.
 * @param {any} state
 * @returns {any}
 */
function paintTitleSurfaceLayer(state) {
  const stack = state.router?.stackOf?.() ?? [];
  const routerOwnsSurface = isTitleRouterSurfaceActive(state);
  if (!routerOwnsSurface) {
    if (paintTitleViaCflUiBridge(state) || paintIntroViaCflUiBridge(state)) {
      state.canvas.dataset.rop5Paint = 'painted';
      paintTitleRouterLayer(state);
      return { painted: true };
    }
    const painted = state.boot.paintFrame({ hoverReg: state.hoverReg });
    state.canvas.dataset.rop5Paint = painted.painted === true ? 'painted' : 'structure-only';
    if (paintTitleRouterLayer(state) > 0) state.canvas.dataset.rop5Paint = 'painted';
    return painted;
  }
  state.cflUiBridge?.syncTitle?.({ active: false });
  state.cflUiBridge?.syncIntro?.({ active: false });
  const backdrop = stack.length > 0 ? paintTitleRouterBackdropBlack(state) : 0;
  const painted = paintTitleRouterLayer(state) > 0;
  if (painted || backdrop > 0) state.canvas.dataset.rop5Paint = 'painted';
  return { painted: painted || backdrop > 0 };
}

/** @param {any} state @returns {boolean} */
function settleLogoState(state) {
  if (!state.logoState || !state.logoState.snapshot().done) return false;
  enterTitleState(state);
  return true;
}

/** @param {any} state @returns {void} */
function repaintTitleFrame(state) {
  if (state.logoState && !state.logoState.snapshot().done) { paintLogoFrame(state); return; }
  settleLogoState(state);
  if (!state.boot || state.boot.suspendedOf?.()) return;
  paintTitleSurfaceLayer(state);
  syncRouterDataset(state);
}

/**
 * @param {any} state
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */
function updateIntroHover(state, x, y) {
  if (isPlayActive(state) || state.hidden || !state.boot) return;
  if (state.boot.formIdOf?.() !== ROP5_INTRO_FORM_ID) return;
  if ((state.canvas.dataset.rop5FormState ?? 'open') === 'closed') return;
  let calls;
  try {
    calls = state.boot.drawList()?.calls ?? [];
  } catch {
    return; // the form is not entered yet (or is dead): no hover band
  }
  const next = rop5IntroHoverRegAt(calls, x, y, state.designSurface);
  if (next === state.hoverReg) return;
  state.hoverReg = next;
  if (state.boot.suspendedOf?.()) return;
  try {
    repaintTitleFrame(state);
  } catch (error) {
    state.canvas.dataset.rop5Paint = `refused:${refusalOf(error)}`;
  }
}

/** @param {any} state @returns {boolean} */
function clearIntroHover(state) {
  if (state.hoverReg === null) return false;
  state.hoverReg = null;
  return true;
}

/**
 * @param {any} state
 * @param {string} phase
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */
function routeTitlePointer(state, phase, x, y) {
  try {
    routeRoP5TitlePointer(state.router, phase, x, y);
    drainTitleRouteTransitions(state);
    if (phase !== 'cancelled') repaintTitleFrame(state);
    else syncRouterDataset(state);
  } catch (error) {
    state.canvas.dataset.rop5RouterError = refusalOf(error);
  }
}

/** @param {any} state @returns {void} */
function drainTitleRouteTransitions(state) {
  const enterGame = state.router?.takeEnterGame?.() ?? null;
  if (enterGame && Number.isInteger(enterGame.node)) openIntroForNode(state, enterGame);
  if (state.router?.takeEnterIntro?.()) openIntroState(state);
}

function isStandaloneForm(state, form) {
  return form && !state.cflUiBridge?.ownsForm?.(form);
}

function routeFormPointer(state, phase, x, y) {
  const manager = state.cflUi;
  if (!manager || !isStandaloneForm(state, manager.capturedForm ?? manager.topForm())) return false;
  const { hitTested, handled, formId, regIndex } = manager[phase](x, y);
  state.ports.diag.emitTrace?.({ kind: 'cflUiPointer', phase, x, y, hitTested, handled, formId, regIndex });
  return true;
}

/** @param {any} state @returns {void} */
function drawCflUiIfVisible(state) {
  if (!state.cflUi) return;
  const standalone = state.cflUi.visibleForms().filter((form) => isStandaloneForm(state, form));
  if (standalone.length === 0) return;
  const ctx2d = state.boot?.ctx2dOf?.() ?? null;
  if (!ctx2d) return;
  const w = state.designSurface?.width ?? ROP5_DESIGN_SURFACE.width;
  const h = state.designSurface?.height ?? ROP5_DESIGN_SURFACE.height;
  const traceSink = (op) => {
    noteUiAuditDraw(state, op);
    state.ports.diag.emitTrace?.({ kind: 'cflUiDrawOp', op });
  };
  rop5WithDesignTransform(ctx2d, w, h, () => {
    for (const form of standalone) {
      drawCflUiForm(ctx2d, form, state.artMount ?? null, { traceSink });
    }
  });
}

/** @param {any} state @returns {void} */
function repaintCurrentFrame(state) {
  if (state.logoState && !state.logoState.snapshot().done && !isPlayActive(state)) { paintLogoFrame(state); drawCflUiIfVisible(state); return; }
  if (isPlayActive(state)) {
    if (typeof state.play.paintFrame === 'function') publishPlayFrame(state, state.play.paintFrame());
    else publishPlayFrame(state, state.play.frame([]));
    drawCflUiIfVisible(state);
    return;
  }
  if (state.boot?.suspendedOf?.()) return;
  repaintTitleFrame(state);
  drawCflUiIfVisible(state);
}

/**
 * @param {any} state
 * @param {any} record
 * @returns {void}
 */
function bumpTouch(state, record) {
  state.touches += 1;
  state.canvas.dataset.rop5Touch = `${state.touches}:${record?.seq ?? '?'}`;
}

/**
 * @param {any} state
 * @param {any} record
 * @returns {void}
 */
function bumpKey(state, record) {
  state.keys += 1;
  state.canvas.dataset.rop5Key = `${state.keys}:${record?.seq ?? '?'}`;
}

/**
 * @param {any} state
 * @returns {void}
 */
function paintAfterInput(state) {
  if (!state.isCurrent()) return;
  state.audioCtrl?.unlockAudio();
  const active = isPlayActive(state);
  const canvas = state.canvas;
  const lines = [
    { key: 'surface', value: canvas.dataset.rop5Surface ?? 'none' },
    { key: 'census', value: canvas.dataset.rop5Census ?? 'none' },
    { key: 'form', value: canvas.dataset.rop5Form ?? 'none' },
    { key: 'bgm', value: canvas.dataset.rop5Bgm ?? 'none' },
    { key: 'paint', value: canvas.dataset.rop5Paint ?? 'none' },
    { key: 'touch', value: canvas.dataset.rop5Touch ?? '0' },
    { key: 'key', value: canvas.dataset.rop5Key ?? '0' },
    { key: 'fire', value: canvas.dataset.rop5Fire ?? 'none' },
    { key: 'sfx', value: canvas.dataset.rop5Sfx ?? 'none' },
    { key: 'newgame', value: canvas.dataset.rop5NewGame ?? 'none' },
  ];
  if (active) {
    lines.push({ key: 'play', value: `${canvas.dataset.rop5PlayPhase ?? 'none'}/${canvas.dataset.rop5PlayBlock ?? ''}` });
    lines.push({ key: 'text', value: canvas.dataset.rop5PlayText ?? '' });
  }
  if (canvas.dataset.rop5PlaySaveFailure) {
    lines.push({ key: 'save-error', value: canvas.dataset.rop5PlaySaveFailure });
  }
  paintInteractionStatus(state, active ? '회색도시 — 플레이' : '회색도시 — 타이틀', lines);
}

/** @param {any} state @returns {boolean} */
function openExitConfirm(state) {
  if (!state.router) return false;
  const opened = state.router.open('confirm', {
    model: { callback: 'ExitToSelector', textRow: 279, sub: 2, tables: state.boot.tables },
  });
  if (opened?.opened) state.canvas.dataset.rop5Popup = 'confirm';
  return opened?.opened === true;
}

/** @param {any} state @param {any} event @returns {boolean} */
function isPlainEscapeForSession(state, event) {
  const fn = state.ports?.input?.isPlainEscape;
  if (typeof fn === 'function') return fn(event) === true;
  return event?.key === 'Escape' || event?.code === 'Escape';
}

/** @param {any} state @returns {boolean} */
function closeInvenDrawerForEscape(state) {
  const play = state.play;
  if (!play) return false;
  if (typeof play.closeInven === 'function') {
    play.closeInven({ via: 'escape' });
    return true;
  }
  if (typeof play.closeInvenDrawer === 'function') {
    play.closeInvenDrawer('escape');
    return true;
  }
  const inven = play.invenOf?.();
  if (!inven?.open || typeof play.handleTouch !== 'function') return false;
  const rect = inven.rects?.cancelButton ?? inven.rects?.cancelZone;
  if (!rect) return false;
  const x = Math.round(rect.x + rect.w / 2);
  const y = Math.round(rect.y + rect.h / 2);
  play.handleTouch({ kind: 'touch', phase: 'press', x, y, seq: 0 });
  play.handleTouch({ kind: 'touch', phase: 'release', x, y, seq: 1 });
  return true;
}

/** @param {any} state @param {any} event @returns {boolean} */
function interceptEscapeOverlay(state, event) {
  if (!isPlainEscapeForSession(state, event) || state.hidden || state.boot?.suspendedOf?.()) return false;
  if (state.play?.backlogOpenOf?.()) {
    event.preventDefault?.();
    state.play.closeBacklog?.('escape');
    return true;
  }
  if (state.play?.invenOf?.()?.open) {
    event.preventDefault?.();
    closeInvenDrawerForEscape(state);
    return true;
  }
  return false;
}

/** @param {any} state @returns {void} */
function finishRoP5Escape(state) {
  const canvas = state.canvas;
  syncRouterDataset(state);
  try {
    repaintCurrentFrame(state);
  } catch (error) {
    canvas.dataset.rop5Paint = `refused:${refusalOf(error)}`;
  }
  paintAfterInput(state);
}

/**
 * @param {any} state
 * @param {any} event
 * @returns {boolean}
 */
export function runEscapeKey(state, event) {
  const canvas = state.canvas;
  if (interceptEscapeOverlay(state, event)) {
    finishRoP5Escape(state);
    return true;
  }
  const action = handleRoP5EscapeKey({
    event,
    isHidden: state.hidden,
    isSuspended: Boolean(state.boot.suspendedOf?.()),
    isPlayActive: isPlayActive(state),
    isBacklogOpen: Boolean(state.play?.backlogOpenOf?.()),
    hasRouterStack: Boolean(state.router?.stackOf?.().length > 0),
    popupState: canvas.dataset.rop5Popup ?? 'none',
    formId: state.boot.formIdOf?.(),
    formState: canvas.dataset.rop5FormState ?? 'none',
    isPlainEscape: (evt) => (typeof state.ports?.input?.isPlainEscape === 'function'
      ? state.ports.input.isPlainEscape(evt) : isPlainEscapeForSession(state, evt)),
    onRouterEscape: () => (state.router?.escape?.() ?? { handled: false }),
    onCloseBacklog: () => { state.play?.closeBacklog?.('escape'); },
    onOpenGameMenu: () => { state.play?.openGameMenu?.({ via: 'escape' }); },
    onOpenExitConfirm: () => openExitConfirm(state),
    onDismissPopup: () => { canvas.dataset.rop5Popup = 'none'; },
    onExit: () => exitToSelector(state),
  });
  if (action === 'none') return false;
  finishRoP5Escape(state);
  return true;
}

/** @param {any} state @returns {void} */
function exitToSelector(state) {
  state.canvas.dataset.rop5Exit = '1';
  state.loop?.stop();
  try { state.boot?.suspend?.(); } catch { /* expected: audio/boot teardown is best-effort during exit */ }
  cleanAudioDom(state.doc);
  try {
    void state.storage?.flush?.().catch?.(() => {});
  } catch { /* expected: storage flush is best-effort during exit */ }
  state.ports.net.navigateToSelector();
}

/** @param {any} doc @returns {void} */
function cleanAudioDom(doc) {
  try {
    const box = doc && typeof doc.getElementById === 'function' ? doc.getElementById('rop5-audio') : null;
    if (!box) return;
    if (typeof box.querySelectorAll === 'function') {
      for (const el of box.querySelectorAll('audio')) {
        try { el.pause(); } catch { /* expected: best-effort teardown */ }
        try { el.onended = null; el.onerror = null; } catch { /* expected: best-effort teardown */ }
        try { el.src = ''; el.removeAttribute('src'); el.load(); } catch { /* expected: best-effort teardown */ }
      }
    }
    box.remove();
  } catch { /* expected: non-DOM harness */ }
}

/** @param {any} state @returns {void} */
function onSessionResize(state) {
  if (!state.isCurrent()) return;
  state.cflUi?.resize?.(state.designSurface.width, state.designSurface.height);
  state.inputBridge?.cancelTracked({ route: true, after: true });
  syncRoP5InspectLayout(state.canvas, state.shell);
  const sized = syncRoP5CanvasBackingSize(state.canvas, state.win);
  if (sized.changed && !state.hidden) {
    try {
      repaintCurrentFrame(state);
    } catch (error) {
      state.canvas.dataset.rop5Paint = `refused:${refusalOf(error)}`;
    }
  }
}

/**
 * @param {any} state
 * @param {string} kind
 * @returns {void}
 */
function handleSessionLifecycle(state, kind) {
  if (state.disposed || !state.handle) return;
  if (kind === 'hidden' || kind === 'pagehide') hideSession(state);
  else if (kind === 'visible' || kind === 'pageshow') showSession(state);
  else if (kind === 'resize') onSessionResize(state);
}

/** @param {any} state @returns {void} */
function hideSession(state) {
  if (!state.isCurrent() || state.hidden) return;
  state.hidden = true;
  state.loop?.stop();
  state.gameManager?.suspend();
  state.canvas.dataset.rop5Hidden = '1';
  try { void state.storage?.flush?.().catch?.(() => {}); } catch { /* expected: best-effort IDB flush on hide */ }
  try { state.boot?.suspend?.(); } catch (error) { state.canvas.dataset.rop5SuspendError = refusalOf(error); }
  try { state.play?.suspend?.(); } catch (error) { state.canvas.dataset.rop5SuspendError = refusalOf(error); }
  state.audioCtrl?.suspend();
  syncBgm(state, null, true);
  state.inputBridge?.cancelTracked({ route: false, after: false });
}

/** @param {any} state @returns {void} */
function showSession(state) {
  if (!state.isCurrent() || !state.hidden) return;
  // A stray focus/pageshow in a hidden tab must not resume (native onResume
  // runs only once the activity is visible).
  if (state.doc?.hidden === true) return;
  state.hidden = false;
  state.loop?.resetAnchor();
  state.canvas.dataset.rop5Hidden = '0';
  try { state.boot?.resume?.(); } catch (error) { state.canvas.dataset.rop5SuspendError = refusalOf(error); }
  try { state.play?.resume?.(); } catch (error) { state.canvas.dataset.rop5SuspendError = refusalOf(error); }
  state.audioCtrl?.resume();
  syncBgm(state);
  state.gameManager?.resume();
  state.loop?.start();
}

/** @param {any} state @returns {number} */
function sessionNow(state) {
  if (typeof state.hostOptions.now === 'function') return Number(state.hostOptions.now()) || 0;
  if (state.win && typeof state.win.performance?.now === 'function') return state.win.performance.now();
  return Date.now();
}

/** @param {any} state @returns {any} */
function createSessionLoop(state) {
  const clock = state.clock ?? createRoP5Clock({ frameMs: ROP5_FRAME_MS });
  state.clock = clock;
  const hostOptions = state.hostOptions;
  const win = state.win;
  const requestFrame = typeof hostOptions.requestFrame === 'function'
    ? hostOptions.requestFrame
    : (typeof win?.requestAnimationFrame === 'function' ? (cb) => win.requestAnimationFrame(cb) : () => 0);
  const cancelFrame = typeof hostOptions.cancelFrame === 'function'
    ? hostOptions.cancelFrame
    : (typeof win?.cancelAnimationFrame === 'function' ? (handle) => win.cancelAnimationFrame(handle) : () => {});
  let running = false;
  /** @type {any} */
  let frameHandle = null;

  const tick = () => {
    stepSessionFrame(state);
  };

  /** @param {any} ts @returns {void} */
  function onFrame(ts) {
    frameHandle = null;
    if (!running) return;
    clock.poll(Number.isFinite(ts) ? ts : sessionNow(state), tick);
    schedule();
  }

  /** @returns {void} */
  function schedule() {
    if (!running) return;
    frameHandle = requestFrame(onFrame);
  }

  return Object.freeze({
    start: () => {
      if (running) return;
      running = true;
      if (clock.paused) clock.resume();
      schedule();
    },
    stop: () => {
      clock.pause();
      if (!running && frameHandle === null) return;
      running = false;
      if (frameHandle !== null) {
        const pending = frameHandle;
        frameHandle = null;
        cancelFrame(pending);
      }
    },
    stepNow: (/** @type {any} */ nowMs) => {
      const ts = Number.isFinite(nowMs) ? nowMs : sessionNow(state);
      return clock.step(ts, tick).stepped;
    },
    resetAnchor: () => { clock.resetAnchor(); },
    isRunning: () => running,
    lastAnchor: () => clock.anchorMs ?? 0,
  });
}

/** @param {any} state @returns {any} */
function runSessionStep(state) {
  // An externally skipped (done) logo still routes through stepLogoFrame
  // for its Title handoff — unless play was entered underneath it (shell
  // oracles can fire blocks during the splash), which owns the lane.
  if (state.logoState && !isPlayActive(state)) return stepLogoFrame(state);
  return isPlayActive(state) ? stepPlayFrame(state) : stepTitleFrame(state);
}

/**
 * @param {any} state
 * @returns {any}
 */
function stepSessionFrame(state) {
  if (!state.isCurrent()) return null;
  try {
    const gm = state.gameManager;
    if (!gm) return runSessionStep(state);
    /** @type {any} */
    const ctx = { result: undefined };
    const run = gm.runFrame(ctx);
    // Suspended cadence gates the poll loop; a direct step still publishes
    // the held frame, mirroring `clock.step()` bypassing `paused`.
    if (!run.stepped) return runSessionStep(state);
    return ctx.result;
  } catch (error) {
    state.canvas.dataset.rop5Paint = `refused:${refusalOf(error)}`;
    return { refusal: refusalOf(error) };
  }
}

/** @param {any} state @returns {any} */
function stepPlayFrame(state) {
  const boot = state.boot;
  if (boot.suspendedOf()) {
    // never consume the queue while suspended: the held step publishes
    // without draining (native: no frame runs while paused).
    const held = state.play.frame([]);
    publishPlayFrame(state, held);
    state.canvas.dataset.rop5Tick = `${boot.inputQueue.length}:held:${held.phase ?? ''}`;
    return held;
  }
  const records = boot.inputQueue.splice(0, boot.inputQueue.length);
  const f = state.play.frame(records);
  publishPlayFrame(state, f);
  if (state.play.worldOf?.() === 'ingame' && f.phase === 'done'
    && state.play.takeChapterClearGoMainMenu?.()) {
    state.play.leaveInGame?.('cGameInGameEvent::Proc [ev+0xe8] @0x14977c (op83)');
    syncRouterDataset(state);
  }
  state.canvas.dataset.rop5Tick = `${records.length}:play:${f.pump}`;
  const enterIntro = state.play.takeEnterIntro?.() ?? null;
  if (enterIntro) {
    if (Number.isInteger(enterIntro.chapter)) {
      try {
        state.play.introStartUp?.({
          chapter: enterIntro.chapter,
          completionRate: enterIntro.completionRate,
        });
      } catch (error) { /* expected: a foreign play shim without the probe still opens the intro */ state.canvas.dataset.rop5IntroStartUp = `refused:${refusalOf(error)}`; }
    }
    state.boot.enterIntro();
    state.canvas.dataset.rop5Form = String(ROP5_INTRO_FORM_ID);
    state.canvas.dataset.rop5FormState = 'open';
    state.canvas.dataset.rop5State = 'title';
    syncGameManagerState(state, 'intro');
    state.boot.tick();
    paintTitleSurfaceLayer(state);
  }
  return f;
}

/** @param {any} state @returns {any} */
function stepTitleFrame(state) {
  const frame = state.boot.tick();
  publishVerdicts(state, frame.verdicts);
  syncBgm(state);
  // [P5-G02] Wave 2 destinations: the tick's title advance opens RouteMap
  // (43) or guest EP.1 play HERE; a RouteMap episode tap (enterGame drained
  // in this lane) seeds Form 44; a route-close enterIntro reopens Form 44
  // as before, never re-arming the pre-title gate. While a router stack or
  // the route/play surface owns the lane, boot's stale form id must not
  // clobber the published `43`/`1`.
  // The tick frame is authoritative for the advance; clear boot's pending
  // mirror so a later frame can never re-fire a stale destination.
  const advance = frame.titleAdvance ?? null;
  state.boot.takeRouteAdvance?.();
  if (advance) handleTitleAdvance(state, advance);
  drainTitleRouteTransitions(state);
  if ((state.router?.stackOf?.()?.length ?? 0) > 0) {
    try {
      stepRoP5RouterAnimations(state.router, state.artMount ?? createSessionRouterAssets(state));
    } catch (error) {
      state.canvas.dataset.rop5RouterError = refusalOf(error);
    }
  }
  const activeForm = state.boot.formIdOf?.();
  const laneOwnsForm = (state.router?.stackOf?.()?.length ?? 0) > 0
    || state.canvas.dataset.rop5State === 'route'
    || state.canvas.dataset.rop5State === 'play'
    || isPlayActive(state);
  if (!laneOwnsForm && Number.isInteger(activeForm) && String(activeForm) !== state.canvas.dataset.rop5Form) {
    state.canvas.dataset.rop5Form = String(activeForm);
    state.canvas.dataset.rop5FormState = 'open';
  }
  if (frame.suspended) {
    state.canvas.dataset.rop5Paint = 'suspended';
    return frame;
  }
  const painted = paintTitleSurfaceLayer(state);
  syncRouterDataset(state);
  state.canvas.dataset.rop5Tick = `${frame.dispatched}/${frame.scriptTick}`;
  return { frame, painted };
}

/**
 * @param {any} state
 * @returns {any}
 */
function buildInputBridge(state) {
  state.inputBridge = bindRoP5InputBridge({
    ports: state.ports,
    doc: state.doc,
    canvas: state.canvas,
    scope: state.scope,
    designSurface: state.designSurface,
    isActive: state.isCurrent,
    isHidden: () => state.hidden,
    getBoot: () => state.boot,
    getRouter: () => state.router,
    isPlayActive: () => isPlayActive(state),
    onFormPointer: (phase, x, y) => routeFormPointer(state, phase, x, y),
    onRouteTitle: (phase, x, y) => routeTitlePointer(state, phase, x, y),
    repaintTitle: () => repaintTitleFrame(state),
    syncRouterDataset: () => syncRouterDataset(state),
    unlockAudio: () => state.audioCtrl?.unlockAudio(),
    afterInput: () => paintAfterInput(state),
    updateIntroHover: (x, y) => updateIntroHover(state, x, y),
    clearHover: () => clearIntroHover(state),
    onTouch: (record) => bumpTouch(state, record),
    onKey: (record) => bumpKey(state, record),
    // [P5-G23] M quick-mute: toggle the audio controller's master mute (the
    // same applyMuted lane the #btn-sound click drives) and publish it.
    onMuteKey: () => {
      const ctrl = state.audioCtrl;
      if (!ctrl) return;
      ctrl.setMuted(!ctrl.isMuted());
      state.canvas.dataset.rop5Muted = ctrl.isMuted() ? '1' : '0';
    },
    onEscape: (event) => runEscapeKey(state, event),
  });
  return state.inputBridge;
}

/** Release the title asset cache, the shared art mount, and the shared painter. @param {any} state @returns {void} */
function disposeSessionArt(state) {
  try { state.assets?.clear?.(); } catch { /* expected: asset cache clear */ }
  try { state.artMount?.dispose?.(); } catch { /* expected: art mount dispose */ }
  if (state.formTrees) {
    try { resetRoP5FormTreePainter(); } catch { /* expected: painter reset */ }
  }
}

/** @param {any} state @returns {void} */
function disposeSessionUiAndClock(state) {
  const uiAudit = state.uiAudit ?? null;
  try { uiAudit?.dispose?.(); } catch { /* expected: ui audit teardown */ }
  if (state.uiAudit === uiAudit) state.uiAudit = null;
  try { state.loop?.stop(); } catch { /* expected: loop teardown */ }
  try { state.cflUiBridge?.dispose?.(); } catch { /* expected: cfl-ui bridge teardown */ }
  try { state.cflUi?.cancel?.(); } catch { /* expected: cfl-ui teardown */ }
  try { state.clock?.pause?.(); } catch { /* expected: clock teardown */ }
}

/** @param {any} state @returns {void} */
function disposeSession(state) {
  if (state.disposed) return;
  state.disposed = true;
  disposeSessionUiAndClock(state);
  try { setRop5FontMetrics(null); } catch { /* expected: font metrics teardown */ }
  try { state.inputBridge?.dispose(); } catch { /* expected: input teardown */ }
  try { state.layoutObserver?.disconnect?.(); } catch { /* expected: layout observer teardown */ }
  try { state.storage?.close?.(); } catch { /* expected: storage close */ }
  try { state.ports.diag.clearStorageNotice('rop5-storage-notice'); } catch { /* expected: diag teardown */ }
  try { state.play?.dispose?.(); } catch { /* expected: play dispose */ }
  try { state.titleBuilt?.dispose?.(); } catch { /* expected: title dispose */ }
  disposeSessionArt(state);
  cleanAudioDom(state.doc);
  state.audioCtrl?.dispose?.();
  releasePatch(state);
}

/** @param {any} state @returns {any} */
function createShellHandle(state) {
  const handle = Object.freeze({
    status: () => (state.boot ? state.boot.status() : { state: state.disposed ? 'disposed' : 'idle' }),
    frame: () => stepSessionFrame(state),
    ...createShellInputOracles(state),
    boot: () => state.boot,
    logo: () => state.logoState,
    onHide: () => hideSession(state),
    onShow: () => showSession(state),
    onResize: () => onSessionResize(state),
    ...createShellPlayOracles(state),
    router: () => state.router,
    cflUi: () => state.cflUi ?? null,
    cflUiSurface: createFormSurface(state, isStandaloneForm, () => drawCflUiIfVisible(state)),
    gameManager: () => state.gameManager ?? null,
    cflUiForms: () => state.cflUiFormFactories ?? null,
    cflUiInGameForms: () => state.cflUiInGameFactories ?? null,
    cflUiMinigameForms: () => state.cflUiMinigameFactories ?? null,
    clock: () => state.clock ?? null,
    transfer: () => state.transfer,
    storageStatus: () => state.storage.status(),
    storageFlush: () => state.storage.flush(),
    dispose: () => disposeSession(state),
  });
  return handle;
}

/** @param {any} state @returns {any} */
function createShellInputOracles(state) {
  return {
    tap: (x, y) => {
      if (state.hidden) return null;
      const record = state.boot.touchPress(x, y);
      bumpTouch(state, record);
      state.inputBridge?.trackPress?.({ x, y });
      paintAfterInput(state);
      return record;
    },
    key: (code) => {
      if (state.hidden) return null;
      const record = state.boot.keyPress(code);
      bumpKey(state, record);
      paintAfterInput(state);
      return record;
    },
  };
}

/** @param {any} state @returns {any} */
function createShellPlayOracles(state) {
  return {
    play: () => state.play,
    playStatus: () => (state.play ? state.play.status() : null),
    playFrame: (n = 1) => {
      const out = [];
      if (!state.play) throw new Error('rop5-play-unavailable');
      for (let i = 0; i < n; i += 1) {
        const step = state.play.frame([]);
        if (step?.saveFailure) publishPlayFrame(state, step);
        out.push(step);
      }
      publishPlayFrame(state, out[out.length - 1]);
      return out[out.length - 1];
    },
    playTap: (x, y) => {
      if (state.hidden) return null;
      if (!state.play) throw new Error('rop5-play-unavailable');
      const press = state.play.handleTouch({ seq: 1e9, kind: 'touch', phase: 'press', x, y });
      const release = state.play.handleTouch({ seq: 1e9 + 1, kind: 'touch', phase: 'release', x, y });
      publishPlayFrame(state, state.play.frame([]));
      return { press, release };
    },
    playSave: (chapter) => {
      if (state.hidden) return null;
      if (!state.play) throw new Error('rop5-play-unavailable');
      state.play.setChapter(chapter);
      return state.play.doSave({ via: 'shell' });
    },
    playRestore: (chapters) => {
      if (state.hidden) return null;
      if (!state.play) throw new Error('rop5-play-unavailable');
      const restored = state.play.restoreSave(chapters);
      syncRouterOptionsFromAudio(state);
      return restored;
    },
    playPosition: () => (state.play ? state.play.positionOf() : null),
    playResume: () => {
      if (state.hidden) return null;
      if (!state.play) throw new Error('rop5-play-unavailable');
      const r = state.play.resumePosition();
      if (r.resumed) {
        state.canvas.dataset.rop5PlayPhase = 'scene';
        publishPlayFrame(state, state.play.frame([]));
        state.loop?.start();
      }
      return r;
    },
    playEnterBlock: (id) => {
      if (state.hidden) return null;
      if (!state.play) throw new Error('rop5-play-unavailable');
      const fired = state.play.startBlock(id);
      publishPlayFrame(state, state.play.frame([]));
      return fired;
    },
    playCleared: () => (state.play ? state.play.clearedChaptersOf() : []),
  };
}

/** @param {any} state @returns {void} */
function assignSessionCflUiFactories(state) {
  state.cflUiFormFactories = Object.freeze({
    title: createCflUiTitleForm,
    options: createCflUiOptionsForm,
    gameMenu: createCflUiGameMenuForm,
    routeMap: createCflUiRouteMapForm,
    intro: createCflUiIntroForm,
    popup: createCflUiPopupForm,
    extra: createCflUiExtraForm,
    collection: createCflUiCollectionForm,
  });
  state.cflUiInGameFactories = Object.freeze({
    hud: createCflUiHudForm,
    talk: createCflUiTalkForm,
    select: createCflUiSelectForm,
    inven: createCflUiInvenForm,
    backLog: createCflUiBackLogForm,
    banner: createCflUiBannerForm,
    itemInfoPopup: createCflUiItemInfoPopupForm,
    worldMap: createCflUiWorldMapForm,
    systemMenu: createCflUiSystemMenuForm,
    staffRoll: createCflUiStaffRollForm,
    inquiry: createCflUiInquiryForm,
    insight: createCflUiInsightForm,
    subs: createCflUiSubsForm,
  });
  state.cflUiMinigameFactories = Object.freeze({
    lockPick: createCflUiLockPickForm,
    jigsaw: createCflUiJigsawForm,
    scratch: createCflUiScratchForm,
    montage: createCflUiMontageForm,
    keypad: createCflUiKeypadForm,
    roll: createCflUiRollForm,
    dial: createCflUiDialForm,
    qte: createCflUiQteForm,
  });
}

/** @param {any} state @returns {Promise<void>} */
async function bootSession(state) {
  if (state.disposed) return;
  const canvas = state.canvas;
  if (!canvas) return;
  try {
    state.notify('회색도시 자료를 불러오는 중…');
    canvas.dataset.game = '5';
    canvas.dataset.rop5State = 'boot';
    applyPatchPolicy(state);
    canvas.dataset.rop5PatchMode = state.patchCtx.policy.mode;
    mountSessionShell(state);
    if (!prepareSessionSurface(state)) return;
    await bindSessionStorage(state);
    if (!state.isCurrent()) return;
    state.transfer = rop5TransferCreateLane(/** @type {any} */ ({
      storage: state.storage,
      stopGuest: () => {
        state.loop?.stop?.();
        return true;
      },
    }));
    const fetchJson5 = (rel) => state.ports.net.fetchJson(rel);
    const fetchBytes5 = (rel) => state.ports.net.fetchBytes(rel);
    state.fetchBytes5 = fetchBytes5;
    state.hosts = {};
    state.audioCtrl = createRoP5AudioController({
      ports: state.ports,
      doc: state.doc,
      shell: state.shell,
      canvas,
      scope: state.scope,
      getBoot: () => state.boot,
      getAudio: () => state.audioHost,
    });
    if (!(await mountSessionBoot(state, fetchJson5, fetchBytes5))) return;
    syncRoP5CanvasBackingSize(canvas, state.win);
    await mountSessionTitle(state, fetchJson5, fetchBytes5);
    if (!state.isCurrent()) return;
    createRoP5SessionArtMount(state, fetchBytes5);
    await mountSessionRouter(state, fetchBytes5);
    if (!state.isCurrent()) return;
    state.titleForms = await loadRoP5TitleForms(fetchBytes5);
    if (!state.isCurrent()) return;
    await loadSessionTitleFonts(state);
    setRop5FontMetrics(ROP5_FONT_METRICS);
    if (!state.isCurrent()) return;
    state.clock = state.clock ?? createRoP5Clock({ frameMs: ROP5_FRAME_MS });
    state.cflUi = createCflUiManager({
      surface: state.designSurface,
      clock: state.clock,
      onReq: (req) => state.ports.diag.emitTrace?.({ kind: 'cflUiReq', req }),
    });
    assignSessionCflUiFactories(state);
    state.cflUiBridge = createRoP5CflUiBridge({
      cflUi: state.cflUi,
      factories: state.cflUiFormFactories,
      ingameFactories: state.cflUiInGameFactories,
      designSurface: state.designSurface,
      artMount: state.artMount,
      emitTrace: (event) => {
        if (event?.kind === 'cflUiDrawOp') noteUiAuditDraw(state, event.op);
        state.ports.diag.emitTrace?.(event);
      },
      parseForm: (formId) => state.titleForms?.[formId]
        ?? state.router?.formOf?.(formId)
        ?? state.routerForms?.[formId]
        ?? null,
    });
    state.gameManager = createRoP5GameManager({
      clock: state.clock,
      initialState: 'boot',
      phases: {
        tickScript: (frame) => { frame.ctx.result = runSessionStep(state); },
        tickForms: () => {
          syncBridgeForms(state);
          state.cflUiBridge?.tick((setNo) => state.artMount?.spriteSet?.(setNo) ?? null);
        },
        drawForms: () => drawCflUiIfVisible(state),
        flushAudio: () => syncBgm(state),
      },
    });
    if (state.router && state.routerForms) {
      wireSessionRouterPrefetch(state, state.routerForms, fetchBytes5);
    }
    await mountSessionPlay(state, fetchBytes5);
    if (!state.isCurrent()) return;
    enterLogoState(state);
    syncBgm(state);
    state.loop = createSessionLoop(state);
    state.inputBridge = buildInputBridge(state);
    syncRoP5InspectLayout(canvas, state.shell);
    if (syncRoP5CanvasBackingSize(canvas, state.win).changed && !state.hidden) repaintCurrentFrame(state);
    state.layoutObserver = state.ports.surface.observeLayout(() => onSessionResize(state));
    state.handle = createShellHandle(state);
    state.shell._rop5Host = state.handle;
    if (state.router) state.shell._rop5Router = state.router;
    if (isRoP5UiAuditInspect(state)) await mountUiAuditAfterHost(state);
    if (!state.isCurrent()) return;
    state.loop.resetAnchor();
    state.loop.stepNow(); // unpaced initial step, anchored to boot clock
    state.loop.start();
    state.notify('회색도시 — 타이틀');
    paintTitleStatus(state);
  } catch (error) {
    if (!state.isCurrent()) return;
    state.reportError(error);
    state.canvas.dataset.rop5State = 'refused';
    releasePatch(state);
  }
}

function isLogoSkipRecord(rec) {
  if (rec?.kind === 'touch' && rec.phase === 'release') return true;
  return rec?.kind === 'key' && rec.phase === 'press' && (rec.code === 13 || rec.code === 32);
}

function prefetchLogoAssets(state) {
  const required = state.logoState?.requiredAssets?.() ?? null;
  if (!required) return;
  const assets = state.artMount ?? createSessionRouterAssets(state);
  for (const pair of required.images ?? []) assets.requestImage?.(pair[0], pair[1]);
  for (const setNo of required.spriteSets ?? []) assets.requestSet?.(setNo);
}

function paintLogoFrame(state) {
  const ctx2d = state.boot?.ctx2dOf?.() ?? null;
  if (!ctx2d || !state.logoState) return 0;
  const assets = state.artMount ?? createSessionRouterAssets(state);
  const painted = rop5WithDesignTransform(ctx2d, state.designSurface.width, state.designSurface.height, () => paintRoP5LogoState(ctx2d, state.logoState, assets, state.designSurface));
  if (state.canvas?.dataset) {
    state.canvas.dataset.rop5Paint = painted > 0 ? 'painted' : 'structure-only';
    state.canvas.dataset.rop5LogoSubstate = String(state.logoState.snapshot().substate);
  }
  return painted;
}

/** State 1 (Logo): play the Kakao logo sequence, then hand over to Title. */
function enterLogoState(state) {
  const { canvas } = state;
  try {
    state.logoState = createRoP5LogoState({
      smallUi: isRoP5SmallUi(state.designSurface.width, state.designSurface.height),
      tables: state.boot?.tables ?? null,
      assets: state.artMount,
    });
  } catch (error) {
    state.logoState = null;
    canvas.dataset.rop5Logo = `refused:${refusalOf(error)}`;
    enterTitleState(state);
    return;
  }
  prefetchLogoAssets(state);
  scheduleArtMountRepaint(state);
  canvas.dataset.rop5State = 'logo';
  canvas.dataset.rop5Form = 'logo';
  canvas.dataset.rop5FormState = 'open';
  syncGameManagerState(state, 'logo');
  paintLogoFrame(state);
}

function stepLogoFrame(state) {
  const logo = state.logoState;
  if (!logo) return null;
  if (state.boot?.suspendedOf?.()) return { suspended: true };
  const queue = state.boot?.inputQueue ?? [];
  const records = queue.splice(0, queue.length);
  if (records.some(isLogoSkipRecord)) logo.skip();
  else logo.step();
  if (!logo.snapshot().done) {
    paintLogoFrame(state);
    return { logo: logo.snapshot() };
  }
  settleLogoState(state);
  repaintTitleFrame(state);
  return { logoDone: true };
}

function openIntroState(state) {
  state.boot.enterIntro();
  state.canvas.dataset.rop5State = 'title';
  state.canvas.dataset.rop5Form = '44';
  state.canvas.dataset.rop5FormState = 'open';
  syncGameManagerState(state, 'intro');
  syncRouterDataset(state);
}

/** RouteMap (Form 43) episode tap from the title lane: seed + open Form 44. */
function openIntroForNode(state, enter) {
  const node = Number.isInteger(enter?.node) ? enter.node : null;
  if (node === null) return false;
  try {
    state.play?.setChapter?.(node);
  } catch (error) { /* expected: an unpinned chapter shim refuses, intro still opens */ state.canvas.dataset.rop5IntroChapter = `refused:${refusalOf(error)}`; }
  try {
    state.play?.introStartUp?.({
      chapter: node,
      completionRate: Number.isFinite(enter.completionRate) ? enter.completionRate : (enter.completion ?? 0),
    });
  } catch (error) { /* expected: a foreign play shim without the probe still opens the intro */ state.canvas.dataset.rop5IntroStartUp = `refused:${refusalOf(error)}`; }
  openIntroState(state);
  return true;
}

function startTitleBgmForState(state) {
  const canvas = state.canvas;
  try {
    state.boot.startTitleBgm(ROP5_TITLE_BGM_ID);
    syncBgm(state);
  } catch (error) {
    canvas.dataset.rop5Bgm = `refused:${refusalOf(error)}`;
  }
}

/** Form 53/54 advance: guest skips straight into EP.1 play; route opens Form 43. */
function handleTitleAdvance(state, advance) {
  const { canvas } = state;
  if (!advance || typeof advance !== 'object') return;
  if (advance.dest === 'guest-ep1' || advance.guest === true) {
    canvas.dataset.rop5Guest = '1';
    raiseRoP5GuestFlag(state);
    try {
      state.play?.newGame?.();
    } catch (error) {
      canvas.dataset.rop5NewGame = `refused:${refusalOf(error)}`;
    }
    canvas.dataset.rop5State = 'play';
    canvas.dataset.rop5Form = '1';
    canvas.dataset.rop5FormState = 'open';
    syncGameManagerState(state, 'play');
    syncRouterDataset(state);
    return;
  }
  state.router?.open?.('route');
  startTitleBgmForState(state);
  canvas.dataset.rop5State = 'route';
  canvas.dataset.rop5Form = '43';
  canvas.dataset.rop5FormState = 'open';
  syncGameManagerState(state, 'route');
  syncRouterDataset(state);
}

/** @param {any} state @returns {void} */
function enterTitleState(state) {
  const canvas = state.canvas;
  state.logoState = null;
  try {
    state.audioHost?.stopAllForChapter?.();
  } catch (error) { /* expected: title stop-all is best-effort */ void error; }
  let fallbackToIntro = false;
  try {
    // [P5-G02] official restoration: boot lands on the native pre-title
    // surface (Form 53 `cFormTitle_B`); a tap / Enter / Space advances into
    // the RouteMap (Form 43) through boot.tick's advance leg (guest taps
    // skip straight into EP.1). Hosts without the title mount fall back to
    // Form 44 inside boot.enterTitle.
    const entered = typeof state.boot.enterTitle === 'function'
      ? state.boot.enterTitle() : state.boot.enterIntro();
    const formId = entered?.formId ?? state.boot.formIdOf?.() ?? ROP5_TITLE_FORM_ID;
    canvas.dataset.rop5Form = String(formId);
    canvas.dataset.rop5State = 'title';
    canvas.dataset.rop5FormState = 'open';
    fallbackToIntro = formId === ROP5_INTRO_FORM_ID;
  } catch (error) {
    canvas.dataset.rop5Form = `refused:${refusalOf(error)}`;
  }
  if (fallbackToIntro) startTitleBgmForState(state);
  else syncBgm(state);
  syncGameManagerState(state, fallbackToIntro ? 'intro' : 'title');
}
