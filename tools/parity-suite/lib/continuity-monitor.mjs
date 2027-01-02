/** Universal Playwright telemetry monitor (parity suite, Method 5).
 *
 * Zero-import ESM: the browser helpers run inside the page through the
 * caller's `page.addInitScript` / `page.evaluate`, so no browser driver is
 * needed here. The init script counts 2D/WebGL draw and texture-upload
 * calls, snapshots one downscaled RGBA frame per animation frame from its
 * own saved requestAnimationFrame loop (independent of the page's frame
 * loop, so setInterval-driven engines are captured too), and exposes the
 * bounded trace as `globalThis.__ropContinuity` for
 * `collectMonitorTrace`, whose frames are shaped for
 * `analyzeFrameContinuity` in continuity-core.mjs.
 */

/**
 * In-page init script (self-contained: Playwright serializes its source).
 * Guarded against double-install via `globalThis.__ropContinuityState`.
 * @param {{ sampleW?: number, sampleH?: number, maxFrames?: number, canvasId?: string }} [cfg]
 */
function universalContinuityInit(cfg) {
  if (globalThis.__ropContinuityState) return;
  const opts = cfg && typeof cfg === 'object' ? cfg : {};
  const posInt = (v, dflt) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.trunc(n) : dflt;
  };
  const sampleW = posInt(opts.sampleW, 64);
  const sampleH = posInt(opts.sampleH, 48);
  const maxFrames = posInt(opts.maxFrames, 600);
  const canvasId = typeof opts.canvasId === 'string' && opts.canvasId !== '' ? opts.canvasId : 'game';
  const state = {
    frames: [],
    phase: 'boot',
    seq: 0,
    drawCalls: 0,
    texUploads: 0,
    dropped: 0,
    err: null,
    sampling: false,
    sampleCanvas: null,
    sampleCtx: null,
  };
  globalThis.__ropContinuityState = state;

  if (typeof HTMLCanvasElement !== 'undefined' && HTMLCanvasElement.prototype) {
    const orig = HTMLCanvasElement.prototype.getContext;
    if (typeof orig === 'function' && !orig.__ropPreserveWrapped) {
      const wrappedGetContext = function (type, attrs) {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
          return orig.call(this, type, { ...(attrs && typeof attrs === 'object' ? attrs : {}), preserveDrawingBuffer: true });
        }
        return orig.apply(this, arguments);
      };
      wrappedGetContext.__ropPreserveWrapped = true;
      try {
        HTMLCanvasElement.prototype.getContext = wrappedGetContext;
      } catch { /* expected: readonly prototype in locked-down engine */ }
    }
  }

  const wrapMethod = (proto, name, counter) => {
    if (!proto) return;
    const orig = proto[name];
    if (typeof orig !== 'function' || orig.__ropWrapped) return;
    const wrapped = function (...args) {
      if (!state.sampling) state[counter] += 1;
      return orig.apply(this, args);
    };
    wrapped.__ropWrapped = true;
    try {
      proto[name] = wrapped;
    } catch { /* expected: readonly prototype in locked-down engine */ }
  };

  if (typeof CanvasRenderingContext2D !== 'undefined') {
    for (const name of ['drawImage', 'putImageData', 'fillRect', 'clearRect']) {
      wrapMethod(CanvasRenderingContext2D.prototype, name, 'drawCalls');
    }
  }
  const glCtors = [];
  if (typeof WebGLRenderingContext !== 'undefined') glCtors.push(WebGLRenderingContext);
  if (typeof WebGL2RenderingContext !== 'undefined') glCtors.push(WebGL2RenderingContext);
  for (const ctor of glCtors) {
    for (const name of ['drawArrays', 'drawElements']) wrapMethod(ctor.prototype, name, 'drawCalls');
    for (const name of ['texImage2D', 'texSubImage2D']) wrapMethod(ctor.prototype, name, 'texUploads');
  }

  const encodeB64 = (bytes) => {
    let bin = '';
    for (let o = 0; o < bytes.length; o += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(o, o + 0x8000));
    }
    return btoa(bin);
  };

  const copyDataset = (canvas) => {
    const out = {};
    if (canvas && canvas.dataset) {
      for (const k of Object.keys(canvas.dataset)) out[k] = String(canvas.dataset[k]);
    }
    return out;
  };

  const resolvePresentationCanvas = (primaryCanvas) => {
    try {
      const el = document.querySelector('canvas[data-rop1-presentation], canvas[data-rop2-presentation], canvas[data-rop3-presentation], canvas[data-rop4-presentation]');
      if (el && el.width > 0 && el.height > 0 && el.style?.display !== 'none') return el;
    } catch { /* expected: presentation canvas lookup unavailable */ }
    return primaryCanvas;
  };

  const readInspector = () => {
    try {
      const pre = document.querySelector('#inspector pre');
      if (!pre) return null;
      const parsed = JSON.parse(pre.textContent || '');
      if (!parsed || typeof parsed !== 'object') return null;
      return {
        mapId: parsed.mapId ?? null,
        camera: parsed.camera ?? null,
        cursor: parsed.cursor ?? null,
        wait: parsed.wait ?? null,
      };
    } catch { /* expected: inspector JSON not ready yet */
      return null;
    }
  };

  const samplePixels = (canvas) => {
    if (!canvas) return null;
    try {
      if (!state.sampleCtx) {
        const off = document.createElement('canvas');
        off.width = sampleW;
        off.height = sampleH;
        state.sampleCanvas = off;
        state.sampleCtx = off.getContext('2d', { willReadFrequently: true });
      }
      if (!state.sampleCtx) return null;
      state.sampling = true;
      try {
        state.sampleCtx.drawImage(canvas, 0, 0, sampleW, sampleH);
        const img = state.sampleCtx.getImageData(0, 0, sampleW, sampleH);
        return encodeB64(new Uint8Array(img.data.buffer, img.data.byteOffset, img.data.byteLength));
      } finally {
        state.sampling = false;
      }
    } catch { /* expected: preserveDrawingBuffer or detached canvas */
      return null;
    }
  };

  const snapshot = () => {
    const drawCalls = state.drawCalls;
    const texUploads = state.texUploads;
    state.drawCalls = 0;
    state.texUploads = 0;
    try {
      const canvas = document.getElementById(canvasId) || document.querySelector('canvas');
      const rect = canvas ? canvas.getBoundingClientRect() : null;
      const inspector = readInspector();
      const frame = {
        seq: state.seq,
        ts: performance.now(),
        phase: state.phase,
        drawCalls,
        texUploads,
        cw: canvas ? canvas.width || 0 : 0,
        ch: canvas ? canvas.height || 0 : 0,
        rect: rect ? { x: rect.x, y: rect.y, w: rect.width, h: rect.height } : { x: 0, y: 0, w: 0, h: 0 },
        dataset: copyDataset(canvas),
        inspector,
        inspectorCam: inspector ? inspector.camera ?? null : null,
        w: sampleW,
        h: sampleH,
        rgbaB64: samplePixels(resolvePresentationCanvas(canvas)),
      };
      state.seq += 1;
      if (state.frames.length >= maxFrames) {
        state.frames.shift();
        state.dropped += 1;
      }
      state.frames.push(frame);
    } catch { /* expected: preserveDrawingBuffer or detached canvas */ }
  };

  // The monitor drives sampling from its own saved rAF loop instead of
  // wrapping the page's requestAnimationFrame: setInterval-driven engines
  // (e.g. Pack 4) never call rAF, so page-callback sampling would capture
  // nothing. Keeping this loop as the only sampler also avoids
  // double-sampling on pages that do use rAF. A missing rAF (Node
  // fake-DOM tests) simply leaves sampling idle instead of throwing.
  let origRaf = null;
  let loopStarted = false;
  const startLoop = () => {
    if (loopStarted) return;
    const raf = origRaf || globalThis.requestAnimationFrame;
    if (typeof raf !== 'function') return;
    origRaf = raf;
    loopStarted = true;
    const tick = () => {
      try {
        snapshot();
      } catch { /* expected: sampling never breaks the frame loop */ }
      try {
        origRaf.call(globalThis, tick);
      } catch { loopStarted = false; }
    };
    try {
      origRaf.call(globalThis, tick);
    } catch { loopStarted = false; }
  };
  try {
    if (typeof document !== 'undefined' && document.readyState === 'loading'
      && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', startLoop, { once: true });
    }
  } catch { /* expected: locked-down document, fall back to starting now */ }
  // Start on init; the DOMContentLoaded listener above is an idempotent
  // retry for the case where rAF was not available yet at init time.
  startLoop();

  globalThis.__ropContinuity = {
    markPhase(label) {
      state.phase = String(label);
    },
    reset() {
      state.frames.length = 0;
      state.seq = 0;
      state.drawCalls = 0;
      state.texUploads = 0;
      state.dropped = 0;
    },
    collect() {
      return state.frames;
    },
  };
}

/**
 * Install the universal continuity monitor as an init script (runs before
 * page scripts on every navigation).
 * @param {object} page caller-supplied page with addInitScript
 * @param {{ sampleW?: number, sampleH?: number, maxFrames?: number, canvasId?: string }} [opts]
 * @returns {Promise<void>}
 */
export async function installUniversalContinuityMonitor(
  page,
  { sampleW = 64, sampleH = 48, maxFrames = 600, canvasId = 'game' } = {},
) {
  await page.addInitScript(universalContinuityInit, { sampleW, sampleH, maxFrames, canvasId });
}

/**
 * Tag subsequently captured frames with a phase label.
 * @param {object} page caller-supplied page with evaluate
 * @param {unknown} label phase label (stringified in-page)
 * @returns {Promise<void>}
 */
export async function markPhase(page, label) {
  await page.evaluate((l) => { globalThis.__ropContinuity?.markPhase(l); }, label);
}

/**
 * Clear the captured trace and per-frame counters (phase label kept).
 * @param {object} page caller-supplied page with evaluate
 * @returns {Promise<void>}
 */
export async function resetMonitor(page) {
  await page.evaluate(() => { globalThis.__ropContinuity?.reset(); });
}

/**
 * Pull the captured trace and decode each frame's `rgbaB64` back into a
 * `rgba` Uint8Array (base64 kept alongside), ready for
 * `analyzeFrameContinuity`.
 * @param {object} page caller-supplied page with evaluate
 * @returns {Promise<object[]>}
 */
export async function collectMonitorTrace(page) {
  const frames = await page.evaluate(() => globalThis.__ropContinuity?.collect() ?? []);
  const list = Array.isArray(frames) ? frames : [];
  return list.map((f) => {
    const src = f && typeof f === 'object' ? f : {};
    const { rgbaB64, ...rest } = src;
    const rgba = rgbaB64 ? new Uint8Array(Buffer.from(rgbaB64, 'base64')) : new Uint8Array(0);
    return { ...rest, rgba, rgbaB64: rgbaB64 ?? null };
  });
}
