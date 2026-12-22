// @ts-check
/**
 * Browser-backed runtime port bundle (Rewrite Wave 1 Step 1A).
 *
 * Builds the six frozen runtime ports over the shared page DOM (`#game`,
 * `#status`, `#dialogue-live`, `#frame-error`, `.frame-wrap`), the offline
 * storage adapters, and the pack-neutral shell controllers. The media port
 * generalises the audited Pack 6 audio host: silent-WAV gesture unlock, iOS
 * read-only `volume` detection with an `AudioContext` `GainNode` route, and
 * `NotAllowedError` retry tracking. Nothing here imports a pack.
 */

import { PackError } from '../platform/primitives/errors.js';
import { ResourceScope, releaseDrawable } from '../platform/adapters/resource-scope.js';
import { createIndexedDbBackedStorage } from '../platform/adapters/storage-idb.js';
import { createLocalStoragePort } from '../platform/adapters/storage-local.js';
import { setActiveGamePack } from '../game/active-pack.js';
import { installHostGestureBoundary, observeHostLayout } from '../ui/gesture-gate.js';
import { isInspectMode } from '../ui/frame-shell.js';
import {
  applyPackDocumentAttributes,
  collectShellDomRefs,
  createFirstGestureImmersive,
  createFrameErrorController,
  createFullscreenController,
  createGate,
  createOrientationController,
  eventLogicalPoint,
  isEditableKeyTarget,
  isPlainEscapeKey,
  isPrimaryPointerButton,
  navigateToPackSelector,
} from './shell.js';
import {
  createDiagnosticPort,
  createInputPort,
  createMediaPort,
  createNetPort,
  createRuntimePorts,
  createStoragePort,
  createSurfacePort,
} from './ports.js';

export const SILENT_WAV_DATA_URL = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

/**
 * @param {any} descriptor
 * @returns {{ width: number, height: number }}
 */
function readLogical(descriptor) {
  const width = Number.isInteger(descriptor?.logical?.width) && descriptor.logical.width > 0
    ? descriptor.logical.width
    : 240;
  const height = Number.isInteger(descriptor?.logical?.height) && descriptor.logical.height > 0
    ? descriptor.logical.height
    : 400;
  return { width, height };
}

/**
 * @param {any} descriptor
 * @returns {string}
 */
function readSlug(descriptor) {
  return typeof descriptor?.slug === 'string' && descriptor.slug.length > 0 ? descriptor.slug : 'rop';
}

/**
 * @param {any} value
 * @param {number} fallback
 * @returns {number}
 */
function toExtent(value, fallback) {
  const extent = Math.floor(Number(value));
  return Number.isFinite(extent) && extent > 0 ? extent : fallback;
}

/**
 * @param {any} win
 * @returns {{ play: any, pause: any }}
 */
function readMediaPrototype(win) {
  const proto = win?.HTMLMediaElement?.prototype ?? null;
  return {
    play: proto && typeof proto.play === 'function' ? proto.play : null,
    pause: proto && typeof proto.pause === 'function' ? proto.pause : null,
  };
}

/**
 * iOS/Safari keeps `HTMLMediaElement.volume` at 1; the host then routes each
 * element through `MediaElementAudioSourceNode -> GainNode -> destination`.
 * @param {any} win
 * @returns {boolean}
 */
function detectVolumeSettable(win) {
  try {
    const AudioCtor = win?.Audio;
    if (typeof AudioCtor !== 'function') return true;
    const probe = new AudioCtor();
    probe.volume = 0.5;
    return probe.volume === 0.5;
  } catch {
    /* expected: Audio constructor unavailable in a headless harness */
    return true;
  }
}

/**
 * @param {any} surface
 * @param {any} rgba
 * @param {number} width
 * @param {number} height
 * @param {any} win
 * @returns {void}
 */
function paintSurface(surface, rgba, width, height, win) {
  if (!rgba || !surface || typeof surface.getContext !== 'function') return;
  try {
    const context = surface.getContext('2d');
    const ImageDataCtor = win?.ImageData;
    if (context && typeof context.putImageData === 'function' && typeof ImageDataCtor === 'function') {
      context.putImageData(new ImageDataCtor(rgba, width, height), 0, 0);
    }
  } catch {
    /* expected: drawable cannot accept ImageData */
  }
}

/**
 * @param {any} surface
 * @param {any} win
 * @param {any} rgba
 * @param {number} width
 * @param {number} height
 * @param {(drawable: any) => any} track
 * @returns {void}
 */
function attachBitmap(surface, win, rgba, width, height, track) {
  if (!surface || !rgba) return;
  const createBitmap = win?.createImageBitmap;
  const ImageDataCtor = win?.ImageData;
  if (typeof createBitmap !== 'function' || typeof ImageDataCtor !== 'function') return;

  /** @param {any} bitmap @returns {void} */
  function adopt(bitmap) {
    surface.bitmap = bitmap;
    track(bitmap);
  }

  try {
    const pending = createBitmap(new ImageDataCtor(rgba, width, height));
    surface.bitmap = pending;
    if (pending && typeof pending.then === 'function') pending.then(adopt, () => {});
  } catch {
    /* expected: createImageBitmap unsupported for this surface */
  }
}

/**
 * @param {any} state
 * @param {any} element
 * @returns {any}
 */
function mediaStateOf(state, element) {
  let record = state.live.get(element);
  if (!record) {
    record = {
      want: false,
      bg: false,
      blocked: false,
      probing: false,
      srcNode: null,
      gain: null,
      vol: 1,
      listeners: null,
      nativePlay: null,
      nativePause: null,
    };
    state.live.set(element, record);
  }
  return record;
}

/** @param {any} state @returns {any} */
function mediaEnsureContext(state) {
  if (state.context || state.volumeSettable || typeof state.AudioContextCtor !== 'function') return state.context;
  try {
    state.context = new state.AudioContextCtor();
  } catch {
    /* expected: AudioContext construction rejected outside a gesture */
    state.context = null;
  }
  return state.context;
}

/**
 * @param {any} state
 * @param {any} element
 * @returns {void}
 */
function mediaAttachGain(state, element) {
  const record = mediaStateOf(state, element);
  const audioContext = mediaEnsureContext(state);
  if (!audioContext || record.gain) return;
  try {
    const srcNode = audioContext.createMediaElementSource(element);
    const gain = audioContext.createGain();
    gain.gain.value = state.muted ? 0 : record.vol;
    srcNode.connect(gain);
    gain.connect(audioContext.destination);
    record.srcNode = srcNode;
    record.gain = gain;
  } catch {
    /* expected: element already routed or context unsupported */
    record.srcNode = null;
    record.gain = null;
  }
}

/** @param {any} state @returns {any} */
function mediaEnsureBox(state) {
  const doc = state.doc;
  if (!doc || typeof doc.createElement !== 'function') return null;
  let box = typeof doc.getElementById === 'function' ? doc.getElementById(state.boxId) : null;
  if (box) return box;
  box = doc.createElement('div');
  box.id = state.boxId;
  box.setAttribute('data-audio-host', '1');
  box.hidden = true;
  doc.body?.appendChild?.(box);
  return box;
}

/** @param {any} element @returns {boolean} */
function mediaHasSource(element) {
  const source = typeof element.getAttribute === 'function' ? element.getAttribute('src') : element?.src;
  return Boolean(source);
}

/**
 * @param {any} state
 * @param {any} element
 * @param {any} err
 * @returns {void}
 */
function mediaMarkRejected(state, element, err) {
  if (!err || err.name !== 'AbortError') mediaStateOf(state, element).blocked = true;
}

/**
 * @param {any} state
 * @param {any} element
 * @returns {any}
 */
function mediaStartElement(state, element) {
  const record = mediaStateOf(state, element);
  record.probing = false;
  record.want = true;
  element.muted = state.muted;
  let pending;
  try {
    pending = record.nativePlay ? record.nativePlay.call(element) : undefined;
  } catch {
    /* expected: media play rejected synchronously by the host */
    record.blocked = true;
    return undefined;
  }
  if (pending && typeof pending.then === 'function') {
    pending.then(() => { record.blocked = false; }, (/** @type {any} */ err) => mediaMarkRejected(state, element, err));
  }
  return pending;
}

/**
 * @param {any} state
 * @param {any} element
 * @returns {any}
 */
function mediaPauseElement(state, element) {
  const record = mediaStateOf(state, element);
  record.want = false;
  record.blocked = false;
  record.bg = false;
  if (!record.nativePause) return undefined;
  return record.nativePause.call(element);
}

/**
 * @param {any} state
 * @param {any} element
 * @returns {void}
 */
function mediaHandleEnded(state, element) {
  const record = mediaStateOf(state, element);
  if (record.probing) return;
  record.want = false;
  if (typeof state.hooks.onEnded === 'function') state.hooks.onEnded(element.id);
}

/**
 * @param {any} state
 * @param {any} element
 * @returns {void}
 */
function mediaDefineVolumeProxy(state, element) {
  const record = mediaStateOf(state, element);
  Object.defineProperty(element, 'volume', {
    configurable: true,
    get: () => record.vol,
    set: (value) => {
      record.vol = Math.max(0, Math.min(1, Number(value) || 0));
      if (record.gain) record.gain.gain.value = state.muted ? 0 : record.vol;
    },
  });
}

/**
 * @param {any} state
 * @param {any} element
 * @returns {any}
 */
function mediaWireElement(state, element) {
  const record = mediaStateOf(state, element);
  record.nativePlay = typeof element.play === 'function' ? element.play : state.prototype.play;
  record.nativePause = typeof element.pause === 'function' ? element.pause : state.prototype.pause;
  element.play = () => mediaStartElement(state, element);
  element.pause = () => mediaPauseElement(state, element);
  record.listeners = {
    onEnded: () => mediaHandleEnded(state, element),
    onError: () => mediaHandleEnded(state, element),
    onPause: () => {
      if (!record.probing && record.want && !record.bg && !element.ended) record.blocked = true;
    },
  };
  element.addEventListener?.('ended', record.listeners.onEnded);
  element.addEventListener?.('error', record.listeners.onError);
  element.addEventListener?.('pause', record.listeners.onPause);
  if (!state.volumeSettable) {
    mediaDefineVolumeProxy(state, element);
    if (state.unlocked) mediaAttachGain(state, element);
  }
  return element;
}

/**
 * @param {any} state
 * @param {any} domId
 * @param {any} src
 * @returns {any}
 */
function mediaMakeElement(state, domId, src) {
  const doc = state.doc;
  if (!doc || typeof doc.createElement !== 'function') return null;
  const element = doc.createElement('audio');
  element.id = domId;
  element.preload = 'auto';
  if (src) element.setAttribute('src', String(src));
  mediaEnsureBox(state)?.appendChild?.(element);
  return mediaWireElement(state, element);
}

/**
 * @param {any} state
 * @param {any} domId
 * @param {Record<string, any>} [opts]
 * @returns {any}
 */
function mediaAcquireChannel(state, domId, opts = {}) {
  const id = String(domId);
  const doc = state.doc;
  const existing = typeof doc?.getElementById === 'function' ? doc.getElementById(id) : null;
  if (existing) {
    if (!state.live.has(existing)) mediaWireElement(state, existing);
    return existing;
  }
  return mediaMakeElement(state, id, opts.src ?? null);
}

/**
 * Construct the factory element: a full DOM-compatible `win.Audio(src)` when
 * the host exposes one (real browsers and the headless observer wrapper),
 * otherwise the document's own `<audio>` element.
 * @param {any} state
 * @param {any} src
 * @returns {any}
 */
function mediaConstructFactoryElement(state, src) {
  if (typeof state.win?.Audio === 'function') {
    let candidate = null;
    try {
      candidate = new state.win.Audio(src);
    } catch {
      /* expected: fallback when win.Audio is non-DOM probe */
    }
    if (candidate && typeof candidate.play === 'function'
      && typeof candidate.setAttribute === 'function' && typeof candidate.getAttribute === 'function') {
      return candidate;
    }
  }
  return state.doc && typeof state.doc.createElement === 'function' ? state.doc.createElement('audio') : null;
}

/**
 * Wrap `element.remove` so a factory voice leaves `state.live` (and detaches
 * its listeners/graph) instead of accumulating dead transients.
 * @param {any} state
 * @param {any} element
 * @returns {void}
 */
function mediaWrapFactoryRemove(state, element) {
  const nativeRemove = typeof element.remove === 'function' ? element.remove : null;
  element.remove = () => {
    const record = state.live.get(element);
    if (!record) {
      nativeRemove?.call(element);
      return;
    }
    element.remove = nativeRemove;
    state.live.delete(element);
    mediaDetachElement(record, element);
  };
}

/**
 * @param {any} state
 * @param {any} src
 * @returns {any}
 */
function mediaCreateElement(state, src) {
  const element = mediaConstructFactoryElement(state, src);
  if (!element) return null;
  element.preload = 'auto';
  element.setAttribute('data-media-factory', '1');
  if (src) element.setAttribute('src', String(src));
  mediaEnsureBox(state)?.appendChild?.(element);
  mediaWireElement(state, element);
  mediaWrapFactoryRemove(state, element);
  return element;
}

/**
 * @param {any} state
 * @param {any} element
 * @param {boolean} ok
 * @param {any} err
 * @returns {void}
 */
function mediaFinishProbe(state, element, ok, err) {
  const record = mediaStateOf(state, element);
  try {
    if (typeof element.getAttribute === 'function' && element.getAttribute('src') === SILENT_WAV_DATA_URL) {
      try { record.nativePause?.call(element); } catch { /* expected: probe pause unsupported */ }
      element.removeAttribute?.('src');
      try { element.load?.(); } catch { /* expected: probe reload unsupported */ }
    }
    if (!record.want) element.muted = state.muted;
  } finally {
    record.probing = false;
  }
  if (!ok && (!err || err.name !== 'AbortError')) state.unlocked = false;
}

/**
 * @param {any} state
 * @param {any} element
 * @returns {void}
 */
function mediaProbeElement(state, element) {
  const record = mediaStateOf(state, element);
  if (!state.volumeSettable) mediaAttachGain(state, element);
  if (mediaHasSource(element)) return;
  record.probing = true;
  element.muted = true;
  element.setAttribute?.('src', SILENT_WAV_DATA_URL);
  let pending;
  try {
    pending = record.nativePlay ? record.nativePlay.call(element) : undefined;
  } catch (err) {
    mediaFinishProbe(state, element, false, err);
    return;
  }
  if (pending && typeof pending.then === 'function') {
    pending.then(
      () => mediaFinishProbe(state, element, true, null),
      (/** @type {any} */ err) => mediaFinishProbe(state, element, false, err),
    );
    return;
  }
  mediaFinishProbe(state, element, true, null);
}

/** @param {any} state @returns {void} */
function mediaUnlock(state) {
  if (state.unlocked || state.disposed) return;
  state.unlocked = true;
  mediaEnsureContext(state);
  for (const element of state.live.keys()) mediaProbeElement(state, element);
  mediaResume(state);
}

/** @param {any} state @returns {void} */
function mediaResume(state) {
  const audioContext = state.context;
  if (audioContext && audioContext.state === 'suspended') {
    try {
      const pending = audioContext.resume();
      if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    } catch {
      /* expected: AudioContext resume rejected outside a gesture */
    }
  }
  for (const [element, record] of state.live) {
    if (record.want && (record.blocked || record.bg) && element.paused && mediaHasSource(element)) {
      record.bg = false;
      record.blocked = false;
      mediaStartElement(state, element);
    }
  }
}

/**
 * @param {any} state
 * @param {number} ms
 * @returns {void}
 */
function mediaVibrate(state, ms) {
  try {
    const nav = state.win?.navigator;
    if (nav && typeof nav.vibrate === 'function') nav.vibrate(Number(ms) || 0);
  } catch {
    /* expected: vibration unsupported or denied */
  }
}

/** @param {any} state @returns {void} */
function mediaSuspend(state) {
  for (const [element, record] of state.live) {
    if (record.want && !element.paused && !element.ended) {
      record.bg = true;
      if (record.nativePause) record.nativePause.call(element);
    }
  }
  const audioContext = state.context;
  if (audioContext && audioContext.state === 'running') {
    try { audioContext.suspend(); } catch { /* expected: AudioContext suspend best-effort */ }
  }
  mediaVibrate(state, 0);
}

/**
 * @param {any} state
 * @param {boolean} nextMuted
 * @returns {void}
 */
function mediaSetMuted(state, nextMuted) {
  state.muted = nextMuted === true;
  for (const [element, record] of state.live) {
    element.muted = state.muted;
    if (record.gain) record.gain.gain.value = state.muted ? 0 : record.vol;
  }
}

/** @param {any} state @returns {Readonly<Record<string, any>>} */
function mediaSnapshot(state) {
  let blocked = 0;
  const channels = [];
  for (const [element, record] of state.live) {
    channels.push(String(element.id ?? ''));
    if (record.blocked) blocked += 1;
  }
  const audioContext = state.context;
  return Object.freeze({
    muted: state.muted,
    unlocked: state.unlocked,
    suspended: Boolean(audioContext && audioContext.state === 'suspended'),
    contextState: audioContext ? audioContext.state : 'none',
    volumeSettable: state.volumeSettable,
    channels: Object.freeze(channels),
    blocked,
  });
}

/**
 * @param {any} state
 * @param {any} event
 * @returns {void}
 */
function mediaOnGesture(state, event) {
  if (event && event.isTrusted === false) return;
  mediaUnlock(state);
  mediaResume(state);
}

/** @param {any} state @returns {void} */
function mediaInstallGesture(state) {
  if (state.installed || state.options.unlockOnGesture === false) return;
  const doc = state.doc;
  if (!doc || typeof doc.addEventListener !== 'function') return;
  state.installed = true;
  const signal = state.scope?.signal;
  const opts = signal ? { signal, capture: true } : { capture: true };
  doc.addEventListener('pointerup', state.onGesture, opts);
  doc.addEventListener('click', state.onGesture, opts);
  doc.addEventListener('keydown', state.onGesture, opts);
}

/** @param {any} state @returns {void} */
function mediaRemoveGesture(state) {
  if (!state.installed) return;
  state.installed = false;
  try {
    const doc = state.doc;
    if (typeof doc?.removeEventListener === 'function') {
      doc.removeEventListener('pointerup', state.onGesture, true);
      doc.removeEventListener('click', state.onGesture, true);
      doc.removeEventListener('keydown', state.onGesture, true);
    }
  } catch {
    /* expected: non-DOM harness teardown */
  }
}

/**
 * @param {any} elementState
 * @param {any} element
 * @returns {void}
 */
function mediaDetachElement(elementState, element) {
  if (elementState.listeners && typeof element.removeEventListener === 'function') {
    try {
      element.removeEventListener('ended', elementState.listeners.onEnded);
      element.removeEventListener('error', elementState.listeners.onError);
      element.removeEventListener('pause', elementState.listeners.onPause);
    } catch {
      /* expected: stub element teardown */
    }
  }
  try { elementState.srcNode?.disconnect?.(); } catch { /* expected: node already disconnected */ }
  try { elementState.gain?.disconnect?.(); } catch { /* expected: node already disconnected */ }
  try { elementState.nativePause?.call(element); } catch { /* expected: element already detached */ }
  try { element.removeAttribute?.('src'); } catch { /* expected: stub element teardown */ }
  try { element.load?.(); } catch { /* expected: stub element teardown */ }
  try { element.remove?.(); } catch { /* expected: stub element teardown */ }
}

/** @param {any} state @returns {void} */
function mediaDispose(state) {
  if (state.disposed) return;
  state.disposed = true;
  mediaRemoveGesture(state);
  for (const [element, record] of [...state.live.entries()]) mediaDetachElement(record, element);
  state.live.clear();
  state.hooks.onEnded = null;
  state.unlocked = false;
  try { state.doc?.getElementById?.(state.boxId)?.remove?.(); } catch { /* expected: audio box already removed */ }
  if (state.context) {
    const pendingContext = state.context;
    state.context = null;
    try {
      const pending = pendingContext.close?.();
      if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    } catch {
      /* expected: AudioContext close best-effort */
    }
  }
}

/**
 * @param {{
 *   descriptor?: any,
 *   win?: any,
 *   doc?: any,
 *   scope?: any,
 *   options?: Record<string, any>,
 * }} [args]
 * @returns {import('./ports.js').MediaChannelPort}
 */
export function buildMediaPort({ descriptor = null, win = null, doc = null, scope = null, options = {} } = {}) {
  /** @type {Record<string, any>} */
  const state = {
    boxId: `${readSlug(descriptor)}-audio`,
    prototype: readMediaPrototype(win),
    volumeSettable: detectVolumeSettable(win),
    AudioContextCtor: win?.AudioContext ?? win?.webkitAudioContext ?? null,
    live: new Map(),
    hooks: /** @type {{ onEnded: ((id: any) => void) | null }} */ ({ onEnded: null }),
    context: null,
    muted: false,
    unlocked: false,
    installed: false,
    disposed: false,
    onGesture: null,
    win,
    doc,
    scope,
    options,
  };
  state.onGesture = (/** @type {any} */ event) => mediaOnGesture(state, event);
  mediaInstallGesture(state);

  return createMediaPort({
    acquireChannel: (/** @type {any} */ domId, /** @type {any} */ opts) => mediaAcquireChannel(state, domId, opts),
    createElement: (/** @type {any} */ src) => mediaCreateElement(state, src),
    unlock: () => mediaUnlock(state),
    suspend: () => mediaSuspend(state),
    resume: () => mediaResume(state),
    setMuted: (/** @type {any} */ nextMuted) => mediaSetMuted(state, nextMuted),
    isMuted: () => state.muted,
    vibrate: (/** @type {any} */ ms) => mediaVibrate(state, ms),
    snapshot: () => mediaSnapshot(state),
    dispose: () => mediaDispose(state),
    hooks: state.hooks,
  });
}

/**
 * @param {any} state
 * @param {any} drawable
 * @returns {any}
 */
function surfaceTrack(state, drawable) {
  if (!drawable) return drawable;
  state.drawables.add(drawable);
  if (state.scope && typeof state.scope.trackDrawable === 'function') state.scope.trackDrawable(drawable);
  return drawable;
}

/**
 * @param {any} state
 * @param {number} width
 * @param {number} height
 * @returns {any}
 */
function surfaceCreateRaw(state, width, height) {
  const Offscreen = state.win?.OffscreenCanvas;
  if (typeof Offscreen === 'function') {
    try {
      return new Offscreen(width, height);
    } catch {
      /* expected: OffscreenCanvas construction unavailable */
    }
  }
  const doc = state.doc;
  if (doc && typeof doc.createElement === 'function') {
    const element = doc.createElement('canvas');
    element.width = width;
    element.height = height;
    return element;
  }
  return { width, height, getContext: () => null };
}

/** @param {any} state @returns {any} */
function surfaceGetContext2d(state) {
  if (state.context) return state.context;
  try {
    state.context = state.canvas && typeof state.canvas.getContext === 'function'
      ? state.canvas.getContext('2d')
      : null;
  } catch {
    /* expected: headless stub canvas without 2d context */
    state.context = null;
  }
  return state.context;
}

/** @param {any} state @returns {Readonly<{ width: number, height: number }>} */
function surfaceGetLogicalSize(state) {
  return Object.freeze({ width: state.logical.width, height: state.logical.height });
}

/**
 * @param {any} state
 * @param {number} width
 * @param {number} height
 * @returns {void}
 */
function surfaceSetLogicalSize(state, width, height) {
  state.logical = {
    width: toExtent(width, state.logical.width),
    height: toExtent(height, state.logical.height),
  };
}

/** @param {any} state @returns {Readonly<{ width: number, height: number }>} */
function surfaceSyncBackingSize(state) {
  const ratio = Number.isFinite(state.win?.devicePixelRatio) && state.win.devicePixelRatio > 0
    ? state.win.devicePixelRatio
    : 1;
  const width = Math.max(1, Math.round(state.logical.width * ratio));
  const height = Math.max(1, Math.round(state.logical.height * ratio));
  if (state.canvas && 'width' in state.canvas) {
    try {
      state.canvas.width = width;
      state.canvas.height = height;
    } catch {
      /* expected: read-only canvas stub */
    }
  }
  return Object.freeze({ width, height });
}

/** @param {any} state @returns {any} */
function surfaceGetBoundingRect(state) {
  try {
    return state.canvas?.getBoundingClientRect?.() ?? null;
  } catch {
    /* expected: non-DOM harness */
    return null;
  }
}

/**
 * @param {any} state
 * @param {{ w?: number, h?: number, rgba?: any }} [spec]
 * @returns {any}
 */
function surfaceCreateDrawable(state, spec = {}) {
  const width = toExtent(spec.w, 1);
  const height = toExtent(spec.h, 1);
  const surface = surfaceCreateRaw(state, width, height);
  paintSurface(surface, spec.rgba, width, height, state.win);
  attachBitmap(surface, state.win, spec.rgba, width, height, (drawable) => surfaceTrack(state, drawable));
  return surfaceTrack(state, surface);
}

/**
 * @param {any} state
 * @param {number} width
 * @param {number} height
 * @returns {any}
 */
function surfaceCreateOffscreen(state, width, height) {
  return surfaceTrack(state, surfaceCreateRaw(state, toExtent(width, 1), toExtent(height, 1)));
}

/**
 * @param {any} state
 * @param {() => void} onChange
 * @returns {any}
 */
function surfaceObserveLayout(state, onChange) {
  if (!state.canvas) return { sample: () => {}, disconnect: () => {} };
  state.observed = observeHostLayout(state.canvas, typeof onChange === 'function' ? onChange : () => {}, {
    signal: state.scope?.signal,
  });
  return state.observed;
}

/** @param {any} state @returns {any} */
function surfaceEnsureDataset(state) {
  if (!state.canvas) return null;
  if (!state.canvas.dataset) state.canvas.dataset = {};
  return state.canvas.dataset;
}

/**
 * @param {any} state
 * @param {string} key
 * @param {any} value
 * @returns {void}
 */
function surfaceSetDataset(state, key, value) {
  const dataset = surfaceEnsureDataset(state);
  if (dataset) dataset[String(key)] = String(value);
}

/**
 * @param {any} state
 * @param {string} key
 * @returns {void}
 */
function surfaceDeleteDataset(state, key) {
  const dataset = surfaceEnsureDataset(state);
  if (dataset) delete dataset[String(key)];
}

/**
 * @param {any} state
 * @param {string} key
 * @returns {string | undefined}
 */
function surfaceGetDataset(state, key) {
  return state.canvas?.dataset ? state.canvas.dataset[String(key)] : undefined;
}

/** @param {any} state @returns {void} */
function surfaceDispose(state) {
  if (state.disposed) return;
  state.disposed = true;
  try { state.observed?.disconnect?.(); } catch { /* expected: layout observer already detached */ }
  state.observed = null;
  for (const drawable of state.drawables) {
    if (drawable !== state.canvas) releaseDrawable(drawable);
  }
  state.drawables.clear();
}

/**
 * @param {{
 *   descriptor?: any,
 *   win?: any,
 *   doc?: any,
 *   scope?: any,
 *   dom?: any,
 *   options?: Record<string, any>,
 * }} [args]
 * @returns {import('./ports.js').SurfacePort}
 */
export function buildSurfacePort({ descriptor = null, win = null, doc = null, scope = null, dom = null, options = {} } = {}) {
  const refs = dom ?? collectShellDomRefs(doc);
  const notify = typeof options.notify === 'function' ? options.notify : () => {};
  const orientation = createOrientationController({ pack: descriptor, win });
  const toggleFullscreenFn = createFullscreenController({
    pack: descriptor,
    doc,
    win,
    notify,
    lockActiveOrientation: orientation.lockActiveOrientation,
  });
  const installFirstGestureImmersiveFn = createFirstGestureImmersive({
    doc,
    win,
    orientation,
    toggleFullscreen: toggleFullscreenFn,
  });
  /** @type {Record<string, any>} */
  const state = {
    win,
    doc,
    scope,
    canvas: options.canvas ?? refs.canvas ?? null,
    logical: readLogical(descriptor),
    context: null,
    observed: null,
    disposed: false,
    drawables: new Set(),
    orientation,
    toggleFullscreenFn,
    installFirstGestureImmersiveFn,
  };

  return createSurfacePort({
    canvas: state.canvas,
    getContext2d: () => surfaceGetContext2d(state),
    getLogicalSize: () => surfaceGetLogicalSize(state),
    setLogicalSize: (/** @type {any} */ width, /** @type {any} */ height) => surfaceSetLogicalSize(state, width, height),
    syncBackingSize: () => surfaceSyncBackingSize(state),
    getBoundingRect: () => surfaceGetBoundingRect(state),
    createDrawable: (/** @type {any} */ spec) => surfaceCreateDrawable(state, spec),
    createOffscreenSurface: (/** @type {any} */ width, /** @type {any} */ height) => surfaceCreateOffscreen(state, width, height),
    observeLayout: (/** @type {any} */ onChange) => surfaceObserveLayout(state, onChange),
    lockOrientation: () => orientation.lockActiveOrientation(),
    toggleFullscreen: (/** @type {any} */ opts) => toggleFullscreenFn(opts),
    installFirstGestureImmersive: (/** @type {any} */ opts) => installFirstGestureImmersiveFn(opts),
    setDataset: (/** @type {any} */ key, /** @type {any} */ value) => surfaceSetDataset(state, key, value),
    deleteDataset: (/** @type {any} */ key) => surfaceDeleteDataset(state, key),
    getDataset: (/** @type {any} */ key) => surfaceGetDataset(state, key),
    dispose: () => surfaceDispose(state),
  });
}

/**
 * @param {{
 *   descriptor?: any,
 *   doc?: any,
 *   scope?: any,
 *   dom?: any,
 *   options?: Record<string, any>,
 * }} [args]
 * @returns {import('./ports.js').InputPort}
 */
export function buildInputPort({ descriptor = null, doc = null, scope = null, dom = null, options = {} } = {}) {
  const refs = dom ?? collectShellDomRefs(doc);
  const canvas = options.canvas ?? refs.canvas ?? null;
  const packId = Number.isInteger(descriptor?.id) ? descriptor.id : null;
  const logical = readLogical(descriptor);
  /** @type {Set<(event: any) => void>} */
  const listeners = new Set();
  /** @type {string[]} */
  const directTargets = [];
  /** @type {any} */
  let layout = null;
  let disposed = false;

  /** @param {any} event @param {number} [logicalW] @param {number} [logicalH] @returns {{ x: number, y: number } | null} */
  function projectClientPoint(event, logicalW = logical.width, logicalH = logical.height) {
    return eventLogicalPoint(event, logicalW, logicalH, {
      surface: canvas,
      packId,
      clamp: options.clamp === true,
    });
  }

  /** @param {Record<string, any>} [opts] @returns {{ flush: () => void }} */
  function bindGestureBoundary(opts = {}) {
    const owner = opts.owner ?? doc;
    const surface = opts.canvas ?? canvas;
    const isLive = typeof opts.isLive === 'function' ? opts.isLive : () => true;
    const release = typeof opts.release === 'function' ? opts.release : () => {};
    const point = typeof opts.point === 'function' ? opts.point : (/** @type {any} */ event) => projectClientPoint(event);
    const signal = opts.signal ?? scope?.signal;
    const boundary = installHostGestureBoundary({
      owner,
      gesture: opts.gesture,
      frame: opts.frame,
      isLive,
      release,
      ignore: opts.ignore ?? null,
      signal,
      point: (/** @type {any} */ event) => {
        layout?.sample();
        return point(event);
      },
    });
    if (surface) layout = observeHostLayout(surface, () => boundary.flush(), { signal });
    return boundary;
  }

  /** @param {(event: any) => void} listener @returns {() => void} */
  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }

  /** @param {any} event @returns {void} */
  function dispatch(event) {
    for (const listener of [...listeners]) listener(event);
  }

  /** @param {string} type @returns {void} */
  function bindDirect(type) {
    if (!doc || typeof doc.addEventListener !== 'function') return;
    doc.addEventListener(type, dispatch);
    directTargets.push(type);
  }

  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'keydown', 'keyup']) {
    if (scope && typeof scope.addEventListener === 'function') scope.addEventListener(doc, type, dispatch);
    else bindDirect(type);
  }

  /** @returns {void} */
  function dispose() {
    if (disposed) return;
    disposed = true;
    listeners.clear();
    try { layout?.disconnect?.(); } catch { /* expected: layout observer already detached */ }
    layout = null;
    if (typeof doc?.removeEventListener === 'function') {
      for (const type of directTargets) doc.removeEventListener(type, dispatch);
    }
    directTargets.length = 0;
  }

  return createInputPort({
    projectClientPoint,
    bindGestureBoundary,
    subscribe,
    isEditableTarget: (/** @type {any} */ target) => isEditableKeyTarget(target),
    isPlainEscape: (/** @type {any} */ event) => isPlainEscapeKey(event, doc),
    isPrimaryButton: (/** @type {any} */ event) => isPrimaryPointerButton(event),
    dispose,
  });
}

/**
 * Offline-only storage builder. Cloud/account capabilities never ride here.
 * @param {{
 *   descriptor?: any,
 *   win?: any,
 *   options?: Record<string, any>,
 * }} [args]
 * @returns {import('./ports.js').StoragePort}
 */
export function buildOfflineStoragePort({ descriptor = null, win = null, options = {} } = {}) {
  const mode = options.storageMode ?? 'idb';
  if (mode === 'local') {
    return createLocalStoragePort({
      win,
      onFallback: typeof options.onFallback === 'function' ? options.onFallback : null,
    });
  }
  if (mode === 'memory') {
    return createLocalStoragePort({ storage: null, win: null });
  }
  const namespace = typeof descriptor?.storageNamespace === 'string' ? descriptor.storageNamespace : '';
  const prefix = typeof options.storagePrefix === 'string' ? options.storagePrefix : namespace;
  return createStoragePort(createIndexedDbBackedStorage({
    win,
    prefix,
    ...(typeof options.dbName === 'string' && options.dbName.length > 0 ? { dbName: options.dbName } : {}),
    ...(typeof options.storeName === 'string' && options.storeName.length > 0 ? { storeName: options.storeName } : {}),
    fallbackStorage: options.fallbackStorage,
    onNotice: typeof options.onNotice === 'function' ? options.onNotice : null,
    onError: typeof options.onError === 'function' ? options.onError : null,
  }));
}

/**
 * @param {{
 *   descriptor?: any,
 *   win?: any,
 *   doc?: any,
 *   options?: Record<string, any>,
 * }} [args]
 * @returns {import('./ports.js').AssetNetPort}
 */
export function buildNetPort({ descriptor = null, win = null, doc = null, options = {} } = {}) {
  const dataBase = typeof descriptor?.dataBase === 'string' && descriptor.dataBase.length > 0
    ? descriptor.dataBase
    : (typeof options.dataBase === 'string' ? options.dataBase : 'assets/');
  /** @param {string} url @param {Record<string, any>} init @returns {Promise<any>} */
  async function invokeFetch(url, init) {
    if (typeof options.fetcher === 'function') return options.fetcher(url, init);
    if (typeof win?.fetch === 'function') return win.fetch(url, init);
    return globalThis.fetch(url, init);
  }

  /** @param {string} relPath @returns {string} */
  function resolveUrl(relPath) {
    const rel = String(relPath ?? '');
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rel) || rel.startsWith('//')) return rel;
    const href = typeof win?.location?.href === 'string' && win.location.href.length > 0
      ? win.location.href
      : 'https://localhost/';
    try {
      return new URL(rel.replace(/^\/+/, ''), new URL(dataBase, href)).href;
    } catch {
      /* expected: malformed base URL falls back to a plain concatenation */
      return `${dataBase}${rel.replace(/^\/+/, '')}`;
    }
  }

  /** @param {string} relPath @param {Record<string, any>} [opts] @returns {Promise<any>} */
  async function request(relPath, opts = {}) {
    const url = resolveUrl(relPath);
    /** @type {Record<string, any>} */
    const init = {};
    if (opts.signal) init.signal = opts.signal;
    if (Array.isArray(opts.range) && opts.range.length >= 2) {
      init.headers = { Range: `bytes=${Number(opts.range[0])}-${Number(opts.range[1])}` };
    }
    let response;
    try {
      response = await invokeFetch(url, init);
    } catch (err) {
      throw new PackError('HOST_FETCH_FAILED', `fetch failed for ${relPath}`, {
        cause: err,
        detail: { relPath, url },
      });
    }
    if (!response || response.ok === false) {
      throw new PackError('HOST_FETCH_FAILED', `fetch failed for ${relPath}`, {
        detail: { relPath, url, status: response?.status ?? null },
      });
    }
    return response;
  }

  /** @param {string} relPath @param {Record<string, any>} [opts] @returns {Promise<any>} */
  async function fetchJson(relPath, opts = {}) {
    const response = await request(relPath, opts);
    try {
      return await response.json();
    } catch (err) {
      throw new PackError('HOST_FETCH_FAILED', `invalid JSON from ${relPath}`, {
        cause: err,
        detail: { relPath },
      });
    }
  }

  /** @param {string} relPath @param {Record<string, any>} [opts] @returns {Promise<Uint8Array>} */
  async function fetchBytes(relPath, opts = {}) {
    const response = await request(relPath, opts);
    const buffer = await response.arrayBuffer();
    return buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  }

  /** @param {any} fonts @param {((ok: boolean) => void) | null} [probe] @returns {Promise<any[]>} */
  async function loadFonts(fonts, probe = null) {
    const list = Array.isArray(fonts) ? fonts : (fonts ? [fonts] : []);
    const fontSet = doc?.fonts;
    if (!fontSet || typeof fontSet.load !== 'function' || list.length === 0) {
      if (typeof probe === 'function') probe(false);
      return [];
    }
    try {
      const loaded = await Promise.all(list.map((font) => fontSet.load(font)));
      if (typeof probe === 'function') probe(true);
      return loaded;
    } catch (err) {
      if (typeof probe === 'function') probe(false);
      throw new PackError('HOST_FETCH_FAILED', 'font load failed', {
        cause: err,
        detail: { fonts: list },
      });
    }
  }

  /** @param {string} url @param {string} [kind] @returns {{ opened: any, kind: string }} */
  function openExternalUrl(url, kind = 'external') {
    try {
      const opened = win?.open?.(String(url), '_blank', 'noopener,noreferrer');
      return { opened: opened ?? null, kind };
    } catch {
      /* expected: popup blocked by the host */
      return { opened: null, kind };
    }
  }

  /** @returns {boolean} */
  function navigateToSelector() {
    return navigateToPackSelector({
      locationObj: win?.location ?? null,
      doc: doc ?? win?.document ?? null,
      storage: win?.localStorage ?? null,
    });
  }

  return createNetPort({
    dataBase,
    resolveUrl,
    fetchJson,
    fetchBytes,
    loadFonts,
    openExternalUrl,
    navigateToSelector,
  });
}

/**
 * Bounded console detail for a diagnostic-only report: a sanitized string
 * message only, taken from a string error or an object's string `message`.
 * Arbitrary objects are never stringified, so error payloads such as raw
 * save data or stacks cannot reach the console through this path.
 * @param {any} error
 * @returns {string}
 */
function diagnosticConsoleDetail(error) {
  let value;
  try {
    value = typeof error === 'string' ? error : error?.message;
  } catch {
    return 'Unknown error';
  }
  const raw = typeof value === 'string' ? value : '';
  const firstLine = (raw.split(/[\r\n]/)[0] ?? '').trim();
  if (firstLine.startsWith('{') || firstLine.startsWith('[')) return 'Unknown error';
  const jsonAt = firstLine.search(/[{[]\s*["[{]/);
  const text = (jsonAt >= 0 ? firstLine.slice(0, jsonAt) : firstLine)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 300);
  return text || 'Unknown error';
}

/**
 * Diagnostic-only sink: log bounded safe detail once when the gate token
 * (if supplied) is current; never present, notify, or touch retry state.
 * @param {any} error
 * @param {number | undefined} token
 * @param {any} gate
 * @param {any} win
 * @returns {void}
 */
function logDiagnosticOnly(error, token, gate, win) {
  if (token !== undefined && typeof gate?.isCurrent === 'function' && !gate.isCurrent(token)) return;
  try {
    (win?.console ?? globalThis.console)?.error?.(diagnosticConsoleDetail(error));
  } catch {
    /* expected: a sandboxed console can reject diagnostics */
  }
}

/**
 * @param {{
 *   win?: any,
 *   doc?: any,
 *   dom?: any,
 *   scope?: any,
 *   gate?: any,
 *   options?: Record<string, any>,
 * }} [args]
 * @returns {import('./ports.js').DiagnosticPort}
 */
export function buildDiagPort({ win = null, doc = null, dom = null, scope = null, gate = null, options = {} } = {}) {
  const refs = dom ?? collectShellDomRefs(doc);
  const inspect = options.inspect === true || isInspectMode(win?.location?.search ?? '');
  const gateRef = gate ?? createGate();
  /** @type {Map<string, any>} */
  const notices = new Map();
  /** @type {Map<string, any>} */
  const shells = new Map();
  /** @type {any[]} */
  const traces = [];
  const published = new Map();
  const traceLimit = Number.isInteger(options.traceLimit) ? options.traceLimit : 50;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  let disposed = false;

  /** @param {string} text @returns {void} */
  function setStatus(text) {
    if (!refs.statusEl) return;
    try {
      refs.statusEl.textContent = String(text ?? '');
    } catch {
      /* expected: status element absent in harness */
    }
  }

  /** @param {string} text @returns {void} */
  function setLiveDialogue(text) {
    if (!refs.liveEl) return;
    try {
      refs.liveEl.textContent = String(text ?? '');
    } catch {
      /* expected: live dialogue element absent in harness */
    }
  }

  const errors = createFrameErrorController({
    doc,
    win,
    frameErrorEl: refs.frameErrorEl,
    gate: gateRef,
    notify: setStatus,
  });

  /** @param {string} title @param {any} [detail] @returns {boolean} */
  function showFrameError(title, detail = null) {
    return errors.showFrameError(title, detail);
  }

  /** @returns {boolean} */
  function hideFrameError() {
    return errors.hideFrameError();
  }

  /**
   * Generic presenting report by default. With `diagnosticOnly: true` this
   * single call logs bounded safe detail to the console and returns without
   * touching notify/status, the frame-error surface, or its retry control;
   * the caller lane owns any player-facing presentation.
   * @param {unknown} error
   * @param {number} [token]
   * @param {{ diagnosticOnly?: boolean }} [reportOptions]
   * @returns {void}
   */
  function reportError(error, token, reportOptions) {
    if (reportOptions?.diagnosticOnly === true) {
      logDiagnosticOnly(error, token, gateRef, win);
      return;
    }
    errors.reportError(error, token);
  }

  /** @param {string} id @param {string} message @returns {any} */
  function mountStorageNotice(id, message) {
    if (!doc || typeof doc.createElement !== 'function') return null;
    const key = String(id);
    let element = notices.get(key) ?? null;
    if (!element) {
      element = doc.createElement('div');
      element.id = key;
      element.setAttribute('role', 'status');
      doc.body?.appendChild?.(element);
      notices.set(key, element);
    }
    element.textContent = String(message ?? '');
    element.hidden = false;
    return element;
  }

  /** @param {string} id @returns {boolean} */
  function clearStorageNotice(id) {
    const key = String(id);
    const element = notices.get(key) ?? null;
    if (!element) return false;
    notices.delete(key);
    try { element.remove?.(); } catch { /* expected: notice already detached */ }
    return true;
  }

  /** @param {string} id @param {string} attrName @returns {any} */
  function mountInspectShell(id, attrName) {
    if (!doc || typeof doc.createElement !== 'function') return null;
    const key = String(id);
    let element = shells.get(key) ?? null;
    if (!element) {
      element = doc.createElement('div');
      element.id = key;
      if (attrName) element.setAttribute(String(attrName), '1');
      element.hidden = false;
      doc.body?.appendChild?.(element);
    }
    shells.set(key, element);
    return element;
  }

  /** @param {string} key @param {unknown} value @returns {void} */
  function publish(key, value) {
    const name = String(key);
    published.set(name, value);
    if (refs.canvas?.dataset) refs.canvas.dataset[name] = String(value);
  }

  /** @param {string} event @param {unknown} [data] @returns {void} */
  function emitTrace(event, data = null) {
    traces.push(Object.freeze({ event: String(event), data, at: now() }));
    if (traces.length > traceLimit) traces.shift();
  }

  /** @returns {void} */
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const element of notices.values()) {
      try { element.remove?.(); } catch { /* expected: notice already detached */ }
    }
    notices.clear();
    for (const element of shells.values()) {
      try { element.remove?.(); } catch { /* expected: shell already detached */ }
    }
    shells.clear();
    traces.length = 0;
    published.clear();
  }

  scope?.addCleanup?.(dispose);

  return createDiagnosticPort({
    inspect,
    setStatus,
    setLiveDialogue,
    showFrameError,
    hideFrameError,
    reportError,
    mountStorageNotice,
    clearStorageNotice,
    mountInspectShell,
    publish,
    emitTrace,
  });
}

/**
 * Create the complete browser port bundle for one pack descriptor.
 * @param {{
 *   descriptor?: any,
 *   win?: any,
 *   doc?: any,
 *   search?: string,
 *   inspect?: boolean,
 *   setDataPack?: boolean,
 *   parentScope?: any,
 *   media?: Record<string, any>,
 *   input?: Record<string, any>,
 *   surface?: Record<string, any>,
 *   storage?: Record<string, any>,
 *   net?: Record<string, any>,
 *   diag?: Record<string, any>,
 * }} [options]
 * @returns {{
 *   ports: import('./ports.js').RuntimePorts,
 *   scope: any,
 *   gate: any,
 *   dom: any,
 *   dispose: () => void,
 * }}
 */
export function createBrowserPorts(options = {}) {
  const descriptor = options.descriptor ?? null;
  const win = options.win ?? globalThis.window ?? null;
  const doc = options.doc ?? globalThis.document ?? null;
  const search = typeof options.search === 'string' ? options.search : (win?.location?.search ?? '');
  const inspect = options.inspect === true || isInspectMode(search);
  const scope = new ResourceScope(options.parentScope ?? null);
  const gate = createGate();
  applyPackDocumentAttributes({
    pack: descriptor,
    inspect,
    setDataPack: options.setDataPack !== false,
    doc,
  });
  if (descriptor && Number.isInteger(descriptor.id)) {
    try {
      setActiveGamePack(descriptor);
    } catch {
      /* expected: non-registered descriptor in a harness */
    }
  }

  const dom = collectShellDomRefs(doc);
  /** @param {string} message @returns {void} */
  const notify = (message) => {
    try {
      if (dom.statusEl) dom.statusEl.textContent = String(message ?? '');
    } catch {
      /* expected: status element absent in harness */
    }
  };

  const media = buildMediaPort({ descriptor, win, doc, scope, options: options.media ?? {} });
  const input = buildInputPort({ descriptor, doc, scope, dom, options: options.input ?? {} });
  const surface = buildSurfacePort({
    descriptor,
    win,
    doc,
    scope,
    dom,
    options: { ...(options.surface ?? {}), notify },
  });
  const storage = buildOfflineStoragePort({ descriptor, win, options: options.storage ?? {} });
  const net = buildNetPort({ descriptor, win, doc, options: options.net ?? {} });
  const diag = buildDiagPort({
    win,
    doc,
    dom,
    scope,
    gate,
    options: { ...(options.diag ?? {}), inspect },
  });
  const ports = createRuntimePorts({ media, input, surface, storage, net, diag });
  let disposed = false;

  /** @returns {void} */
  function dispose() {
    if (disposed) return;
    disposed = true;
    try { input.dispose(); } catch { /* expected: input teardown is best-effort */ }
    try { surface.dispose(); } catch { /* expected: surface teardown is best-effort */ }
    try { media.dispose(); } catch { /* expected: media teardown is best-effort */ }
    try { storage.close(); } catch { /* expected: storage teardown is best-effort */ }
    scope.dispose();
  }

  return Object.freeze({ ports, scope, gate, dom, dispose });
}
