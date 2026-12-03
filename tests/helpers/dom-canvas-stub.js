/** Shared lightweight DOM, Canvas2D, localStorage, fetch, and media stubs for in-process host tests. */
import fs from 'node:fs';
import path from 'node:path';

export class FakeContext {
  constructor(canvas = null, { recordCalls = true, compactPutImageData = false } = {}) {
    this.canvas = canvas;
    this.calls = [];
    this._recordCalls = recordCalls;
    this._compactPutImageData = compactPutImageData;
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
    this.imageSmoothingEnabled = false;
  }

  _record(name, args) {
    if (this._recordCalls) this.calls.push([name, [...args]]);
  }

  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }

  putImageData(...a) {
    if (this._compactPutImageData) {
      const [data, x, y] = a;
      this._record('putImageData', [x, y, data?.width ?? 0, data?.height ?? 0]);
      return;
    }
    this._record('putImageData', a);
  }

  getImageData(x, y, w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }

  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
}

export class FakeElement {
  constructor(id, { width = 240, height = 400, registry = null } = {}) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
    this.dataset = {};
    this._rectWidth = width;
    this._rectHeight = height;
    this._registry = registry;
  }

  setAttribute(name, value) {
    this.attrs.set(name, String(value));
  }

  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }

  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
      if (this._registry && node.id && !this._registry.includes(node)) {
        this._registry.push(node);
      }
    }
  }

  appendChild(node) {
    this.append(node);
    return node;
  }

  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }

  replaceChildren(...nodes) {
    for (const child of [...this.children]) this.removeChild(child);
    this.append(...nodes);
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }

  removeEventListener(kind, fn) {
    const list = this.listeners.get(kind) ?? [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  }

  dispatch(kind, event = {}) {
    for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event);
  }

  click() {
    this.dispatch('click', { preventDefault() {}, stopPropagation() {} });
  }

  querySelectorAll() {
    return [];
  }

  contains() {
    return false;
  }

  get firstChild() {
    return this.children.length > 0 ? this.children[0] : null;
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, width: this._rectWidth, height: this._rectHeight };
  }
}

export class FakeCanvas extends FakeElement {
  constructor({
    id = 'game',
    width = 240,
    height = 400,
    registry = null,
    recordCalls = true,
    compactPutImageData = false,
  } = {}) {
    super(id, { width, height, registry });
    this.width = width;
    this.height = height;
    this.context2d = new FakeContext(this, { recordCalls, compactPutImageData });
  }

  getContext() {
    return this.context2d;
  }

  fire(kind, x, y, extra = {}) {
    this.dispatch(kind, {
      clientX: x,
      clientY: y,
      pointerId: 1,
      button: 0,
      pointerType: 'touch',
      preventDefault() {},
      stopPropagation() {},
      target: null,
      ...extra,
    });
  }

  firePointer(kind, x, y, extra = {}) {
    this.dispatch(kind, {
      clientX: x,
      clientY: y,
      pointerId: 1,
      button: 0,
      pointerType: 'touch',
      preventDefault() {},
      stopPropagation() {},
      ...extra,
    });
  }
}

export function createMemoryStorage(seed = {}) {
  const store = new Map(Object.entries(seed));
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  return { store, localStorage };
}

export function createLocalFetch(publicDir) {
  return async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(publicDir, pathname.replace(/^\/+/, ''));
    let data;
    try {
      data = fs.readFileSync(local);
    } catch {
      return { ok: false, status: 404 };
    }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
}

export function createFakeDocument({
  canvas = null,
  width = 240,
  height = 400,
  registry = [],
  recordCalls = true,
  compactPutImageData = false,
  onCreateElement = null,
} = {}) {
  const activeCanvas = canvas ?? new FakeCanvas({ width, height, registry, recordCalls, compactPutImageData });
  const body = new FakeElement('body', { width, height, registry });
  const elements = new Map();
  const docListeners = new Map();
  const doc = {
    addEventListener(kind, fn) {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    removeEventListener(kind, fn) {
      const list = docListeners.get(kind) ?? [];
      const at = list.indexOf(fn);
      if (at >= 0) list.splice(at, 1);
    },
    dispatch(kind, event = {}) {
      for (const fn of [...(docListeners.get(kind) ?? [])]) fn(event);
    },
    getElementById(id) {
      if (id === 'game') return activeCanvas;
      if (id === 'body') return body;
      if (!elements.has(id)) {
        const hit = registry.find((el) => el.id === id);
        if (hit) {
          elements.set(id, hit);
        } else {
          const created = new FakeElement(id, { width, height, registry });
          if (onCreateElement) onCreateElement(created, id);
          registry.push(created);
          elements.set(id, created);
        }
      }
      return elements.get(id);
    },
    createElement: (tag) => {
      if (tag === 'canvas') {
        const created = new FakeCanvas({ id: 'canvas', width, height, registry, recordCalls, compactPutImageData });
        created.ownerDocument = doc;
        return created;
      }
      return new FakeElement(tag, { width, height, registry });
    },
    createTextNode: (text) => ({ text, parentNode: null }),
    querySelector: () => null,
    hidden: false,
    body,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve(), dataset: {}, setAttribute() {} },
    activeElement: null,
  };
  if (activeCanvas && !activeCanvas.ownerDocument) activeCanvas.ownerDocument = doc;
  return { doc, canvas: activeCanvas, body, elements, docListeners, allElements: registry };
}

export function createFakeImageClass(resolveDims = null) {
  return class FakeImage {
    constructor() {
      this.width = 0;
      this.height = 0;
      this.onload = null;
      this.onerror = null;
    }

    set src(value) {
      if (resolveDims) {
        const dims = resolveDims(String(value));
        if (dims) {
          this.width = dims.width ?? dims.w ?? dims[0] ?? 0;
          this.height = dims.height ?? dims.h ?? dims[1] ?? 0;
        }
      }
      queueMicrotask(() => this.onload?.());
    }
  };
}

export class FakeAudio {
  constructor(src = '') {
    this.src = src ?? '';
    this.loop = false;
    this.volume = 1;
  }

  pause() {}

  play() {
    return Promise.resolve();
  }
}

export class FakeAudioContext {
  constructor() {
    this.state = 'running';
    this.destination = {};
  }

  createGain() {
    return { connect() {}, gain: { value: 1 } };
  }

  createBufferSource() {
    return { connect() {}, start() {}, stop() {}, buffer: null };
  }

  decodeAudioData() {
    return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 });
  }

  resume() {
    return Promise.resolve();
  }

  close() {
    return Promise.resolve();
  }
}
