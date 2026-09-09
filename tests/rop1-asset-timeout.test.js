import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { Renderer } from '../src/render/renderer.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const appSource = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const appFunctions = extractHostFunctions(appSource, ['createPaintOwner', 'renderGame']);

function canvasStub() {
  const context = {
    imageSmoothingEnabled: false,
    fillRect() {},
    fillText() {},
    strokeRect() {},
    drawImage() {},
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    putImageData() {},
  };
  return { width: 0, height: 0, getContext: () => context };
}

function documentStub() {
  return {
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext: () => ({ drawImage() {}, putImageData() {} }),
      };
    },
  };
}

async function withGlobals(values, callback) {
  const descriptors = new Map();
  for (const [key, value] of Object.entries(values)) {
    descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, enumerable: true, writable: true, value });
  }
  try {
    return await callback();
  } finally {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

function trackTimers() {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const scheduled = [];
  const cleared = [];
  globalThis.setTimeout = (callback, delay, ...args) => {
    const handle = originalSetTimeout.call(globalThis, callback, delay, ...args);
    scheduled.push(handle);
    return handle;
  };
  globalThis.clearTimeout = (handle) => {
    cleared.push(handle);
    return originalClearTimeout.call(globalThis, handle);
  };
  return {
    scheduled,
    cleared,
    originalSetTimeout,
    originalClearTimeout,
    restore() {
      globalThis.setTimeout = originalSetTimeout;
      globalThis.clearTimeout = originalClearTimeout;
    },
  };
}

function settleWithin(promise, ms, setTimeoutFn = globalThis.setTimeout, clearTimeoutFn = globalThis.clearTimeout) {
  let timer;
  const pending = new Promise((resolvePending) => {
    timer = setTimeoutFn(() => resolvePending({ kind: 'pending' }), ms);
  });
  return Promise.race([
    promise.then(
      value => ({ kind: 'resolved', value }),
      error => ({ kind: 'rejected', error }),
    ),
    pending,
  ]).finally(() => clearTimeoutFn(timer));
}

class TrackingAbortController {
  constructor() {
    const listeners = new Set();
    this.signal = {
      aborted: false,
      reason: undefined,
      listeners,
      addEventListener(type, listener) {
        if (type === 'abort') listeners.add(listener);
      },
      removeEventListener(type, listener) {
        if (type === 'abort') listeners.delete(listener);
      },
    };
  }

  abort(reason) {
    if (this.signal.aborted) return;
    this.signal.aborted = true;
    this.signal.reason = reason;
    for (const listener of [...this.signal.listeners]) {
      listener.call(this.signal, { type: 'abort', target: this.signal });
    }
  }
}

function emptyScene() {
  return {
    screen: 'scene', map: null, overlay: null, effectSprite: null, effectImage: null,
    face: null, frame: null, name: null, text: null, popup: null, icons: null,
    placedAdvances: [],
  };
}

function makeRenderHost(renderer, sceneForPaint) {
  const boundaries = [];
  const inputs = [];
  let didRender = 0;
  const session = {
    gamePack: { id: 2 },
    didRender() { didRender += 1; },
    snapshot() { return { error: null, wait: null }; },
  };
  let context;
  context = vm.createContext({
    renderer,
    session,
    screen: 'game',
    request: 7,
    gate: { isCurrent: token => token === 7 },
    lastSnap: {},
    lastGeometry: null,
    menuRepaintWanted: null,
    nativeTitleReturnOwnsInput: () => false,
    minimapController: { isOpen: () => false },
    nativeMenu: { isOpen: () => false },
    quickSaveState: null,
    quickSaveOwnsInput: () => false,
    buildSceneState: () => sceneForPaint(),
    syncChoiceOwner: () => null,
    paintSessionAcquisitionOverlay: async () => {},
    syncChrome() {},
    notify() {},
    INSPECT: false,
    halt: false,
    pendingActions: [{ label: 'queued input', thunk: () => { inputs.push('applied'); } }],
    takeOwnedAction: action => action,
    pauseWithBoundary(error, token) {
      boundaries.push({ error, token });
      context.halt = true;
    },
  });
  installHostInputState(context);
  vm.runInContext(
    appFunctions.source + '\nthis.createPaintOwner = createPaintOwner; this.renderGame = renderGame;',
    context,
  );
  context.paintOwner = context.createPaintOwner();
  renderer.present = () => {};
  return {
    context,
    boundaries,
    inputs,
    paintOwner: context.paintOwner,
    renderGame: context.renderGame,
    get didRender() { return didRender; },
  };
}

test('timeout is disabled by default and the app enables it only for Pack 1', async () => {
  class FastImage {
    constructor() { this.width = 8; this.height = 9; }
    set src(value) {
      this._src = value;
      queueMicrotask(() => this.onload?.());
    }
  }
  await withGlobals({ Image: FastImage, document: documentStub() }, async () => {
    const timers = trackTimers();
    try {
      const renderer = new Renderer(canvasStub());
      const task = renderer.loadImage('fast.webp', 'webp');
      assert.strictEqual(renderer.loadImage('fast.webp', 'webp'), task);
      const image = await task;
      assert.equal(renderer.assetLoadTimeoutMs, 0);
      assert.equal(image.width, 8);
      assert.equal(timers.scheduled.length, 0);
      assert.strictEqual(renderer.loadImage('fast.webp', 'webp'), task);
    } finally {
      timers.restore();
    }
  });
  assert.match(appSource, /const renderer = new Renderer\(canvas, \{\s*nativeRgb565Presentation: GAME_PACK\.id === 1,\s*assetLoadTimeoutMs: GAME_PACK\.id === 1 \? 30000 : 0\s*\}\);/);
});

test('PNG fetch, body, and bitmap decode stalls time out, abort, clear timers, and evict cache entries', async () => {
  const imageBytes = readFileSync(resolve(root, 'public/icons/icon-72.png'));
  const pngArrayBuffer = imageBytes.buffer.slice(imageBytes.byteOffset, imageBytes.byteOffset + imageBytes.byteLength);
  const outcomes = [];
  for (const stage of ['fetch', 'arrayBuffer', 'createImageBitmap']) {
    let requestOptions;
    let bodyCalls = 0;
    let decodeCalls = 0;
    await withGlobals({
      document: documentStub(),
      fetch: (_url, options) => {
        requestOptions = options;
        if (stage === 'fetch') return new Promise(() => {});
        return Promise.resolve({
          ok: true,
          arrayBuffer: () => {
            bodyCalls += 1;
            return stage === 'arrayBuffer' ? new Promise(() => {}) : Promise.resolve(pngArrayBuffer);
          },
        });
      },
      createImageBitmap: () => {
        decodeCalls += 1;
        return stage === 'createImageBitmap'
          ? new Promise(() => {}) : Promise.resolve({ width: 1, height: 1 });
      },
    }, async () => {
      const timers = trackTimers();
      try {
        const renderer = new Renderer(canvasStub(), { assetLoadTimeoutMs: 20 });
        const task = renderer.loadImage('/assets/stalled-' + stage + '.png', 'png');
        const result = await settleWithin(task, 500, timers.originalSetTimeout, timers.originalClearTimeout);
        await Promise.resolve();
        outcomes.push({
          stage,
          result,
          requestOptions,
          bodyCalls,
          decodeCalls,
          cacheSize: renderer.cache.size,
          scheduled: [...timers.scheduled],
          cleared: [...timers.cleared],
        });
      } finally {
        timers.restore();
      }
    });
  }
  for (const outcome of outcomes) {
    assert.equal(outcome.result.kind, 'rejected', outcome.stage + ' must reject instead of holding paint');
    assert.equal(outcome.result.error.name, 'TimeoutError');
    assert.match(outcome.result.error.message, /timed out after 20 ms.*stalled-/);
    assert.equal(outcome.requestOptions.signal.aborted, true);
    assert.equal(outcome.cacheSize, 0);
    assert.equal(outcome.scheduled.length, 1);
    assert.ok(outcome.cleared.includes(outcome.scheduled[0]));
  }
  assert.equal(outcomes.find(outcome => outcome.stage === 'arrayBuffer').bodyCalls, 1);
  assert.equal(outcomes.find(outcome => outcome.stage === 'createImageBitmap').decodeCalls, 1);
});

test('a stalled image detaches handlers and retries after eviction; a fast retry keeps its cached result', async () => {
  let allowLoad = false;
  const images = [];
  class FakeImage {
    constructor() {
      this.width = 23;
      this.height = 17;
      this.onload = null;
      this.onerror = null;
      this.removedSource = false;
      images.push(this);
    }
    set src(value) {
      this._src = value;
      if (allowLoad) queueMicrotask(() => this.onload?.());
    }
    removeAttribute(name) {
      if (name === 'src') this.removedSource = true;
    }
  }
  const controllers = [];
  class CapturedAbortController extends TrackingAbortController {
    constructor() {
      super();
      controllers.push(this);
    }
  }
  await withGlobals({
    Image: FakeImage,
    AbortController: CapturedAbortController,
    document: documentStub(),
  }, async () => {
    const timers = trackTimers();
    try {
      const renderer = new Renderer(canvasStub(), { assetLoadTimeoutMs: 20 });
      const first = renderer.loadImage('/assets/retry.webp', 'webp');
      const result = await settleWithin(first, 500, timers.originalSetTimeout, timers.originalClearTimeout);
      assert.equal(result.kind, 'rejected');
      assert.equal(result.error.name, 'TimeoutError');
      assert.equal(images[0].onload, null);
      assert.equal(images[0].onerror, null);
      assert.equal(images[0].removedSource, true);
      assert.equal(controllers[0].signal.aborted, true);
      assert.equal(controllers[0].signal.listeners.size, 0);
      await Promise.resolve();
      assert.equal(renderer.cache.size, 0);

      allowLoad = true;
      const retry = renderer.loadImage('/assets/retry.webp', 'webp');
      assert.notStrictEqual(retry, first);
      assert.strictEqual(renderer.loadImage('/assets/retry.webp', 'webp'), retry);
      const canvas = await retry;
      assert.equal(canvas.width, 23);
      assert.equal(canvas.height, 17);
      assert.strictEqual(renderer.loadImage('/assets/retry.webp', 'webp'), retry);
      assert.equal(images[1].onload, null);
      assert.equal(images[1].onerror, null);
      assert.equal(controllers[1].signal.listeners.size, 0);
      assert.equal(timers.scheduled.length, 2);
      assert.equal(timers.cleared.length, 2);
    } finally {
      timers.restore();
    }
  });
});

test('the real renderGame rejection path releases the paint owner so the next paint drains queued input', async () => {
  let nextScene = {
    screen: 'scene',
    map: {
      background: { url: '/assets/stalled.png', format: 'png' },
      mapW: 20,
      mapH: 20,
      sprites: [],
      markers: [],
    },
    overlay: null,
    effectSprite: null,
    effectImage: null,
    face: null,
    frame: null,
    name: null,
    text: null,
    popup: null,
    icons: null,
    placedAdvances: [],
  };
  await withGlobals({
    document: documentStub(),
    fetch: () => new Promise(() => {}),
  }, async () => {
    const renderer = new Renderer(canvasStub(), { assetLoadTimeoutMs: 20 });
    const host = makeRenderHost(renderer, () => nextScene);
    const token = 7;
    try {
      const failedPaint = await settleWithin(host.renderGame(token), 500);
      assert.equal(failedPaint.kind, 'resolved', 'renderGame catches the timeout and reaches its boundary');
      assert.equal(host.boundaries.length, 1);
      assert.equal(host.boundaries[0].error.name, 'TimeoutError');
      assert.equal(host.paintOwner.busy(), false, 'the catch must release the actual paint owner');
      assert.deepEqual(host.inputs, []);
      assert.equal(host.context.pendingActions.length, 1);

      // Simulate the boundary being recovered and the next scheduled frame.
      host.context.halt = false;
      nextScene = emptyScene();
      await host.renderGame(token);
      assert.equal(host.didRender, 1);
      assert.deepEqual(host.inputs, ['applied']);
      assert.equal(host.context.pendingActions.length, 0);
      assert.equal(host.paintOwner.busy(), false);
    } finally {
      if (host.paintOwner.busy()) host.paintOwner.finish(token);
    }
  });
});
