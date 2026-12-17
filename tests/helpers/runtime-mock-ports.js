// @ts-check
/**
 * Deterministic, DOM-free runtime port doubles for the shared kernel tests.
 *
 * Every synthetic object (canvas, document, window, audio channel, storage)
 * is a plain closure over local state: nothing here reads a browser global, so
 * the helper runs identically under Node and a bundler. The returned bundle is
 * validated by the production `createRuntimePorts` contract.
 */

import { PackError } from '../../src/platform/primitives/errors.js';
import { createRuntimePorts, createStoragePort } from '../../src/runtime/ports.js';

/** @returns {any} */
function createEventTarget() {
  /** @type {Map<string, Set<(event: any) => void>>} */
  const listeners = new Map();
  return {
    addEventListener(/** @type {any} */ type, /** @type {any} */ listener, /** @type {any} */ options) {
      if (typeof listener !== 'function') return;
      let set = listeners.get(String(type));
      if (!set) {
        set = new Set();
        listeners.set(String(type), set);
      }
      set.add(listener);
      if (options && typeof options === 'object' && options.signal && typeof options.signal.addEventListener === 'function') {
        options.signal.addEventListener('abort', () => set?.delete(listener), { once: true });
      }
    },
    removeEventListener(/** @type {any} */ type, /** @type {any} */ listener) {
      listeners.get(String(type))?.delete(listener);
    },
    dispatch(/** @type {any} */ type, /** @type {any} */ event = {}) {
      const key = String(type);
      // A shared, already type-tagged event keeps its identity like a real
      // `dispatchEvent(event)`, so doc + win observers see the same object.
      const payload = event && event.type === key ? event : { type: key, ...event };
      for (const listener of [...(listeners.get(key) ?? [])]) listener(payload);
    },
  };
}

/** @returns {any} */
function createContext2d() {
  /** @type {Record<string, any>} */
  const context = {
    calls: [],
    canvas: null,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: false,
    getImageData(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ width, /** @type {any} */ height) {
      return { data: new Uint8ClampedArray(Math.max(0, width * height * 4)), width, height };
    },
    createImageData(/** @type {any} */ width, /** @type {any} */ height) {
      return { data: new Uint8ClampedArray(Math.max(0, width * height * 4)), width, height };
    },
    measureText(/** @type {any} */ text) {
      return { width: String(text).length * 8 };
    },
    getTransform() {
      return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    },
  };
  const names = [
    'save', 'restore', 'translate', 'scale', 'setTransform', 'resetTransform',
    'clearRect', 'fillRect', 'strokeRect', 'beginPath', 'closePath', 'moveTo',
    'lineTo', 'arc', 'ellipse', 'rect', 'fill', 'stroke', 'clip', 'drawImage',
    'fillText', 'strokeText', 'putImageData', 'quadraticCurveTo', 'bezierCurveTo',
  ];
  for (const name of names) {
    context[name] = /** @type {(...args: any[]) => void} */ ((...args) => {
      context.calls.push({ name, args });
    });
  }
  return context;
}

/**
 * @param {{ left: number, top: number, width: number, height: number }} rect
 * @returns {any}
 */
function createCanvasStub(rect) {
  const attributes = new Map();
  const context = createContext2d();
  /** @type {Record<string, any>} */
  const canvas = {
    width: 240,
    height: 400,
    dataset: {},
    tabIndex: 0,
    focused: false,
    style: {},
    getContext(/** @type {any} */ type) {
      return type === '2d' ? context : null;
    },
    getBoundingClientRect() {
      return {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
      };
    },
    setAttribute(/** @type {any} */ name, /** @type {any} */ value) {
      attributes.set(String(name), String(value));
    },
    getAttribute(/** @type {any} */ name) {
      return attributes.has(String(name)) ? attributes.get(String(name)) : null;
    },
    removeAttribute(/** @type {any} */ name) {
      attributes.delete(String(name));
    },
    addEventListener() {},
    removeEventListener() {},
    focus() {
      canvas.focused = true;
    },
    setPointerCapture() {},
    remove() {},
  };
  context.canvas = canvas;
  return canvas;
}

/** @param {string} tagName @returns {any} */
function createElementStub(tagName) {
  const attributes = new Map();
  /** @type {Map<string, Set<(event: any) => void>>} */
  const listeners = new Map();
  /** @type {Record<string, any>} */
  const element = {
    tagName: String(tagName).toUpperCase(),
    id: '',
    hidden: false,
    textContent: '',
    dataset: {},
    children: [],
    parentNode: null,
    setAttribute(/** @type {any} */ name, /** @type {any} */ value) {
      attributes.set(String(name), String(value));
    },
    getAttribute(/** @type {any} */ name) {
      return attributes.has(String(name)) ? attributes.get(String(name)) : null;
    },
    removeAttribute(/** @type {any} */ name) {
      attributes.delete(String(name));
    },
    addEventListener(/** @type {any} */ type, /** @type {any} */ listener) {
      if (typeof listener !== 'function') return;
      const key = String(type);
      let set = listeners.get(key);
      if (!set) {
        set = new Set();
        listeners.set(key, set);
      }
      set.add(listener);
    },
    removeEventListener(/** @type {any} */ type, /** @type {any} */ listener) {
      listeners.get(String(type))?.delete(listener);
    },
    dispatch(/** @type {any} */ type, /** @type {any} */ event = {}) {
      for (const listener of [...(listeners.get(String(type)) ?? [])]) {
        listener({ type: String(type), target: element, ...event });
      }
    },
    appendChild(/** @type {any} */ child) {
      element.children.push(child);
      if (child && typeof child === 'object') child.parentNode = element;
      return child;
    },
    remove() {
      const parent = element.parentNode;
      if (!parent || !Array.isArray(parent.children)) {
        element.parentNode = null;
        return;
      }
      const index = parent.children.indexOf(element);
      if (index >= 0) parent.children.splice(index, 1);
      element.parentNode = null;
    },
    focus() {},
    querySelector() {
      return null;
    },
  };
  return element;
}

/**
 * @param {any} doc
 * @param {string | null} src
 * @returns {any}
 */
function createAudioStub(doc, src) {
  const element = createElementStub('audio');
  element.preload = 'auto';
  element.muted = false;
  element.volume = 1;
  element.paused = true;
  element.ended = false;
  element.src = src ?? '';
  element.playCalls = 0;
  element.pauseCalls = 0;
  element.play = () => {
    element.playCalls += 1;
    element.paused = false;
    return Promise.resolve();
  };
  element.pause = () => {
    element.pauseCalls += 1;
    element.paused = true;
  };
  element.load = () => {};
  if (src) element.setAttribute('src', src);
  if (doc) element.ownerDocument = doc;
  return element;
}

/**
 * @param {{ width: number, height: number }} initialRect
 * @returns {any}
 */
function createDocStub(initialRect) {
  const target = createEventTarget();
  /** @type {Map<string, any>} */
  const elements = new Map();
  const rect = { left: 0, top: 0, width: initialRect.width, height: initialRect.height };
  const canvas = createCanvasStub(rect);
  elements.set('game', canvas);
  elements.set('status', createElementStub('div'));
  elements.set('dialogue-live', createElementStub('div'));
  elements.set('frame-error', createElementStub('div'));
  elements.set('frame-error-text', createElementStub('span'));
  const frameWrap = createElementStub('div');

  const body = createElementStub('body');

  /** @param {any} node @param {string} id @returns {any} */
  function walk(node, id) {
    if (!node) return null;
    if (String(node.id ?? '') === id) return node;
    for (const child of node.children ?? []) {
      /** @type {any} */
      const hit = walk(child, id);
      if (hit) return hit;
    }
    return null;
  }

  /** @type {Record<string, any>} */
  const doc = {
    hidden: false,
    visibilityState: 'visible',
    activeElement: null,
    fonts: null,
    documentElement: createElementStub('html'),
    body,
    canvasRect: rect,
    addEventListener: target.addEventListener,
    removeEventListener: target.removeEventListener,
    dispatch: target.dispatch,
    createElement(/** @type {any} */ tagName) {
      const tag = String(tagName).toLowerCase();
      if (tag === 'audio') return createAudioStub(doc, null);
      if (tag === 'canvas') {
        const offscreen = createCanvasStub({ left: 0, top: 0, width: 240, height: 400 });
        offscreen.id = '';
        return offscreen;
      }
      return createElementStub(tag);
    },
    getElementById(/** @type {any} */ id) {
      const key = String(id);
      if (elements.has(key)) return elements.get(key);
      return walk(body, key);
    },
    querySelector(/** @type {any} */ selector) {
      if (selector === '.frame-wrap') return frameWrap;
      return null;
    },
  };
  return { doc, canvas, rect, frameWrap, elements };
}

/** @returns {any} */
function createClock() {
  let current = 0;
  let nextId = 1;
  /** @type {Map<number, (ts: number) => void>} */
  const frames = new Map();
  /** @type {Map<number, { callback: () => void, periodMs: number }>} */
  const intervals = new Map();
  return {
    now: () => current,
    advance(/** @type {any} */ ms) {
      current += Number(ms) || 0;
      return current;
    },
    requestFrame(/** @type {any} */ callback) {
      const id = nextId;
      nextId += 1;
      frames.set(id, callback);
      return id;
    },
    cancelFrame(/** @type {any} */ id) {
      frames.delete(id);
    },
    flushRaf(/** @type {any} */ ts = current) {
      const batch = [...frames.entries()];
      frames.clear();
      for (const [, callback] of batch) callback(ts);
      return batch.length;
    },
    setIntervalFn(/** @type {any} */ callback, /** @type {any} */ periodMs) {
      const id = nextId;
      nextId += 1;
      intervals.set(id, { callback, periodMs });
      return id;
    },
    clearIntervalFn(/** @type {any} */ id) {
      intervals.delete(id);
    },
    flushIntervals(/** @type {any} */ times = 1) {
      for (let tick = 0; tick < times; tick += 1) {
        for (const entry of [...intervals.values()]) entry.callback();
      }
    },
    activeIntervalCount: () => intervals.size,
  };
}

/**
 * @param {{
 *   search?: string,
 *   href?: string,
 *   storageMode?: 'memory' | 'idb' | 'local',
 *   inspect?: boolean,
 *   descriptor?: any,
 *   rect?: { width?: number, height?: number },
 *   storageSeed?: Record<string, string>,
 *   jsonMap?: Record<string, any>,
 *   bytesMap?: Record<string, Uint8Array>,
 *   fontsMap?: Record<string, string>,
 *   failFonts?: boolean,
 * }} [options]
 * @returns {any}
 */
export function createMockPorts(options = {}) {
  const descriptor = options.descriptor ?? {
    id: 1,
    slug: 'rop1',
    logical: { width: 240, height: 400 },
    dataBase: 'assets/',
    storageNamespace: 'roomofprey.',
  };
  const width = Number.isInteger(options.rect?.width) ? Number(options.rect?.width) : 240;
  const height = Number.isInteger(options.rect?.height) ? Number(options.rect?.height) : 400;
  const { doc, canvas, rect, elements } = createDocStub({ width, height });
  const clock = createClock();
  const winTarget = createEventTarget();
  /** @type {number[]} */
  const vibrateLog = [];
  const win = {
    location: {
      href: options.href ?? 'https://mock.test/?game=1',
      search: options.search ?? '?game=1',
    },
    navigator: {
      vibrate(/** @type {any} */ ms) {
        vibrateLog.push(Number(ms) || 0);
        return true;
      },
    },
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    addEventListener: winTarget.addEventListener,
    removeEventListener: winTarget.removeEventListener,
    dispatch: winTarget.dispatch,
    open: () => null,
    screen: { orientation: { lock: async () => true } },
    document: doc,
  };

  /** @type {any[]} */
  const audioLog = [];
  const channels = new Map();
  let muted = false;
  let unlocked = false;
  let suspended = false;

  /** @param {string} domId @returns {any} */
  function channelOf(domId) {
    let element = channels.get(domId);
    if (!element) {
      element = createAudioStub(doc, null);
      element.id = domId;
      channels.set(domId, element);
    }
    return element;
  }

  const mediaImpl = {
    acquireChannel(/** @type {any} */ domId, /** @type {any} */ opts = {}) {
      const element = channelOf(String(domId));
      if (opts?.src) element.setAttribute('src', String(opts.src));
      audioLog.push({ op: 'acquireChannel', domId: String(domId), opts });
      return element;
    },
    createElement(/** @type {any} */ src) {
      const element = createAudioStub(doc, src ? String(src) : null);
      audioLog.push({ op: 'createElement', src: String(src) });
      return element;
    },
    unlock() {
      unlocked = true;
      audioLog.push({ op: 'unlock' });
    },
    suspend() {
      suspended = true;
      audioLog.push({ op: 'suspend' });
    },
    resume() {
      suspended = false;
      audioLog.push({ op: 'resume' });
    },
    setMuted(/** @type {any} */ nextMuted) {
      muted = nextMuted === true;
      audioLog.push({ op: 'setMuted', muted });
    },
    isMuted: () => muted,
    vibrate(/** @type {any} */ ms) {
      vibrateLog.push(Number(ms) || 0);
      audioLog.push({ op: 'vibrate', ms: Number(ms) || 0 });
    },
    snapshot() {
      return Object.freeze({
        muted,
        unlocked,
        suspended,
        channels: Object.freeze([...channels.keys()]),
      });
    },
    dispose() {
      audioLog.push({ op: 'dispose' });
      channels.clear();
    },
    hooks: {},
  };

  /** @type {Set<(event: any) => void>} */
  const inputListeners = new Set();
  let logicalW = Number.isInteger(descriptor?.logical?.width) ? descriptor.logical.width : 240;
  let logicalH = Number.isInteger(descriptor?.logical?.height) ? descriptor.logical.height : 400;
  const layoutCallbacks = new Set();

  const inputImpl = {
    projectClientPoint(/** @type {any} */ event) {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return null;
      return {
        x: Math.floor(((event.clientX - box.left) * logicalW) / box.width),
        y: Math.floor(((event.clientY - box.top) * logicalH) / box.height),
      };
    },
    bindGestureBoundary() {
      return { flush() {} };
    },
    subscribe(/** @type {any} */ listener) {
      if (typeof listener !== 'function') return () => {};
      inputListeners.add(listener);
      return () => { inputListeners.delete(listener); };
    },
    isEditableTarget(/** @type {any} */ target) {
      const tag = String(target?.tagName ?? '').toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable === true;
    },
    isPlainEscape(/** @type {any} */ event) {
      return Boolean(event && event.key === 'Escape' && !event.repeat);
    },
    isPrimaryButton(/** @type {any} */ event) {
      return Boolean(event && event.button === 0);
    },
    dispose() {
      inputListeners.clear();
    },
  };

  /** @param {string} type @param {Record<string, any>} event @returns {any} */
  function emit(type, event) {
    const payload = { type, target: canvas, ...event };
    for (const listener of [...inputListeners]) listener(payload);
    doc.dispatch(type, payload);
    return payload;
  }

  const context2d = createContext2d();
  const surfaceImpl = {
    canvas,
    getContext2d: () => context2d,
    getLogicalSize: () => Object.freeze({ width: logicalW, height: logicalH }),
    setLogicalSize(/** @type {any} */ nextW, /** @type {any} */ nextH) {
      logicalW = Number(nextW) || logicalW;
      logicalH = Number(nextH) || logicalH;
    },
    syncBackingSize: () => Object.freeze({ width: canvas.width, height: canvas.height }),
    getBoundingRect: () => canvas.getBoundingClientRect(),
    createDrawable(/** @type {any} */ spec = {}) {
      return {
        width: Number(spec.w) || 1,
        height: Number(spec.h) || 1,
        getContext: () => context2d,
        close() {},
      };
    },
    createOffscreenSurface(/** @type {any} */ nextW, /** @type {any} */ nextH) {
      return {
        width: Number(nextW) || 1,
        height: Number(nextH) || 1,
        getContext: () => context2d,
        close() {},
      };
    },
    observeLayout(/** @type {any} */ callback) {
      layoutCallbacks.add(callback);
      callback();
      return {
        sample: () => callback(),
        disconnect: () => { layoutCallbacks.delete(callback); },
      };
    },
    lockOrientation: async () => true,
    toggleFullscreen: async () => true,
    installFirstGestureImmersive: () => true,
    setDataset(/** @type {any} */ key, /** @type {any} */ value) { canvas.dataset[String(key)] = String(value); },
    deleteDataset(/** @type {any} */ key) { delete canvas.dataset[String(key)]; },
    getDataset(/** @type {any} */ key) { return canvas.dataset[String(key)]; },
    dispose() { layoutCallbacks.clear(); },
  };

  const storageState = {
    mode: options.storageMode ?? 'memory',
    error: /** @type {string | null} */ (null),
    quota: false,
  };
  const values = new Map(Object.entries(options.storageSeed ?? {}));
  const storage = createStoragePort({
    ready: Promise.resolve({ mode: storageState.mode, ready: true }),
    getItem(/** @type {any} */ key) {
      if (storageState.error) throw new Error(storageState.error);
      const value = values.get(String(key));
      return value === undefined ? null : value;
    },
    setItem(/** @type {any} */ key, /** @type {any} */ value) {
      if (storageState.quota) {
        const err = new Error('quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      if (storageState.error) throw new Error(storageState.error);
      values.set(String(key), String(value));
      return true;
    },
    removeItem(/** @type {any} */ key) {
      if (storageState.error) throw new Error(storageState.error);
      values.delete(String(key));
    },
    keys: () => [...values.keys()],
    key(/** @type {any} */ index) {
      const all = [...values.keys()];
      const position = Number(index);
      return Number.isInteger(position) && position >= 0 && position < all.length ? all[position] : null;
    },
    get length() { return values.size; },
    async flush() {},
    close() {},
    status: () => ({ mode: storageState.mode, ready: true, error: storageState.error }),
    isQuotaError: (/** @type {any} */ err) => Boolean(err && err.name === 'QuotaExceededError'),
  });

  const jsonMap = new Map(Object.entries(options.jsonMap ?? {}));
  const bytesMap = new Map(Object.entries(options.bytesMap ?? {}));
  const fontsMap = new Map(Object.entries(options.fontsMap ?? {}));
  /** @type {any[]} */
  const fetchLog = [];
  /** @type {any[]} */
  const navigations = [];
  let failFonts = options.failFonts === true;

  const net = {
    dataBase: typeof descriptor?.dataBase === 'string' ? descriptor.dataBase : 'assets/',
    resolveUrl(/** @type {any} */ relPath) {
      return `https://mock.test/${String(relPath).replace(/^\/+/, '')}`;
    },
    async fetchJson(/** @type {any} */ relPath, /** @type {any} */ opts = {}) {
      fetchLog.push({ kind: 'json', relPath: String(relPath), opts });
      if (!jsonMap.has(String(relPath))) {
        throw new PackError('HOST_FETCH_FAILED', `missing json ${relPath}`, { detail: { relPath } });
      }
      return jsonMap.get(String(relPath));
    },
    async fetchBytes(/** @type {any} */ relPath, /** @type {any} */ opts = {}) {
      fetchLog.push({ kind: 'bytes', relPath: String(relPath), opts });
      if (!bytesMap.has(String(relPath))) {
        throw new PackError('HOST_FETCH_FAILED', `missing bytes ${relPath}`, { detail: { relPath } });
      }
      return bytesMap.get(String(relPath));
    },
    async loadFonts(/** @type {any} */ fonts, /** @type {any} */ probe = null) {
      const list = Array.isArray(fonts) ? fonts : [fonts];
      if (failFonts) {
        if (typeof probe === 'function') probe(false);
        throw new PackError('HOST_FETCH_FAILED', 'font load failed');
      }
      if (typeof probe === 'function') probe(true);
      return list.map((font) => fontsMap.get(String(font)) ?? String(font));
    },
    openExternalUrl(/** @type {any} */ url, /** @type {any} */ kind = 'external') {
      navigations.push({ url: String(url), kind });
      return { opened: { url: String(url) }, kind };
    },
    navigateToSelector() {
      navigations.push({ url: 'https://mock.test/', kind: 'selector' });
      return true;
    },
  };

  /** @type {string[]} */
  const statuses = [];
  /** @type {string[]} */
  const liveDialogue = [];
  /** @type {any[]} */
  const frameErrors = [];
  /** @type {any[]} */
  const errors = [];
  /** @type {Map<string, string>} */
  const notices = new Map();
  /** @type {Map<string, any>} */
  const published = new Map();
  /** @type {any[]} */
  const traces = [];
  let frameErrorHidden = 0;
  let diagDisposed = 0;

  const diag = {
    inspect: options.inspect !== false,
    setStatus(/** @type {any} */ text) { statuses.push(String(text)); },
    setLiveDialogue(/** @type {any} */ text) { liveDialogue.push(String(text)); },
    showFrameError(/** @type {any} */ title, /** @type {any} */ detail = null) {
      frameErrors.push({ title: String(title), detail });
      return true;
    },
    hideFrameError() {
      frameErrorHidden += 1;
      return true;
    },
    reportError(/** @type {any} */ error, /** @type {any} */ token) { errors.push({ error, token }); },
    mountStorageNotice(/** @type {any} */ id, /** @type {any} */ message) {
      notices.set(String(id), String(message));
      return { id: String(id), message: String(message) };
    },
    clearStorageNotice(/** @type {any} */ id) {
      return notices.delete(String(id));
    },
    mountInspectShell(/** @type {any} */ id, /** @type {any} */ attrName) {
      const element = createElementStub('div');
      element.id = String(id);
      if (attrName) element.setAttribute(String(attrName), '1');
      return element;
    },
    publish(/** @type {any} */ key, /** @type {any} */ value) { published.set(String(key), value); },
    emitTrace(/** @type {any} */ event, /** @type {any} */ data = null) { traces.push({ event: String(event), data }); },
    dispose() { diagDisposed += 1; },
  };

  const ports = createRuntimePorts({
    media: mediaImpl,
    input: inputImpl,
    surface: surfaceImpl,
    storage,
    net,
    diag,
  });
  let disposed = false;

  return Object.freeze({
    ports,
    descriptor,
    win,
    doc,
    canvas,
    clock,
    storage,
    rect,
    elements,
    getAudioLog: () => [...audioLog],
    getVibrateLog: () => [...vibrateLog],
    getFetchLog: () => [...fetchLog],
    getNavigations: () => [...navigations],
    getStatuses: () => [...statuses],
    getLiveDialogue: () => [...liveDialogue],
    getFrameErrors: () => [...frameErrors],
    getFrameErrorHiddenCount: () => frameErrorHidden,
    getErrors: () => [...errors],
    getNotices: () => new Map(notices),
    getPublished: () => new Map(published),
    getTraces: () => [...traces],
    getDiagDisposeCount: () => diagDisposed,
    emitPointer(/** @type {any} */ type = 'pointerdown', /** @type {any} */ event = {}) {
      return emit(type, { button: 0, pointerId: 1, clientX: 0, clientY: 0, isTrusted: true, ...event });
    },
    emitKey(/** @type {any} */ type = 'keydown', /** @type {any} */ event = {}) {
      return emit(type, { key: 'Escape', repeat: false, isTrusted: true, ...event });
    },
    emitWindow(/** @type {any} */ type, /** @type {any} */ event = {}) {
      winTarget.dispatch(type, event);
    },
    setRect(/** @type {any} */ left, /** @type {any} */ top, /** @type {any} */ nextWidth, /** @type {any} */ nextHeight) {
      rect.left = Number(left) || 0;
      rect.top = Number(top) || 0;
      rect.width = Number(nextWidth) || 0;
      rect.height = Number(nextHeight) || 0;
      return canvas.getBoundingClientRect();
    },
    setHidden(/** @type {any} */ nextHidden) {
      doc.hidden = nextHidden === true;
      doc.visibilityState = doc.hidden ? 'hidden' : 'visible';
      doc.dispatch('visibilitychange');
    },
    setStorageError(/** @type {any} */ message) {
      storageState.error = message === null || message === undefined ? null : String(message);
    },
    setQuotaOnWrite(/** @type {any} */ next) {
      storageState.quota = next === true;
    },
    setFailFonts(/** @type {any} */ next) {
      failFonts = next === true;
    },
    flushRaf(/** @type {any} */ ts) {
      return clock.flushRaf(ts);
    },
    flushIntervals(/** @type {any} */ times = 1) {
      clock.flushIntervals(times);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try { ports.input.dispose(); } catch { /* expected: mock input teardown */ }
      try { ports.surface.dispose(); } catch { /* expected: mock surface teardown */ }
      try { ports.media.dispose(); } catch { /* expected: mock media teardown */ }
      diag.dispose();
    },
  });
}
