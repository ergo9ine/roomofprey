import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { createRoP2Boot } from '../../src/packs/rop2/adapters/boot.js';
import { createRop2HostState } from '../../src/packs/rop2/adapters/state.js';
import { installRop2HostStack } from '../../src/packs/rop2/adapters/stack.js';
import {
  installRoP2MenuFrameRate,
  setRoP2NetworkCadence,
} from '../../src/packs/rop2/domain/cadence.js';
import { getActiveRoP2PatchPolicy } from '../../src/packs/rop2/domain/patches/policy.js';
import { createRoP2TitleAdapter } from '../../src/packs/rop2/adapters/ui/title.js';
import { createRoP2SavesAdapter } from '../../src/packs/rop2/adapters/ui/saves.js';
import { createRoP2KeyLatch } from '../../src/packs/rop2/presentation/ui/key-latch.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ASSETS = path.join(ROOT, 'public', 'assets2');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

export function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

export function makeFakeTitleAssets() {
  const img = (w = 24, h = 24) => ({ width: w, height: h, px: new Uint8ClampedArray(w * h * 4) });
  const spriteAction = () => ({
    frames: [{ parts: [{ bank: 0, sx: 0, sy: 0, sw: 8, sh: 8, dx: 0, dy: 0, flags: 0 }], hold: 1 }],
  });
  const sprite = (count = 8) => ({ actions: Array.from({ length: count }, spriteAction) });
  return {
    banks: {
      0: [img()], 1: [img()], 2: [img()], 3: [img()],
      PRESS: [img()], GRADE: [img()], GRAC: [img()], LOGO_EA: [img()], LOGO_GR: [img()],
      POPUP_BG: [img(200, 120)], POPUP_BTN: [img(48, 20), img(48, 20)],
    },
    sprites: {
      TITLE: sprite(4),
      MAIN: sprite(8),
      M_SUB: sprite(8),
      LOADING: sprite(4),
    },
    spriteImages: {
      TITLE: [img()],
      MAIN: [img()],
      M_SUB: [img()],
      LOADING: [img()],
    },
    font: {
      ready: true,
      measure: (s) => String(s ?? '').length * 10,
      drawText: (ctx, text, x, y) => { ctx.fillRect(x, y, Math.max(1, String(text ?? '').length * 6), 10); },
      drawGlyph: (ctx, _ch, x, y) => { ctx.fillRect(x, y, 6, 10); },
    },
    texts: {
      MAINM: Array.from({ length: 48 }, (_, i) => `MAINM_${i}`),
      SYS: Array.from({ length: 32 }, (_, i) => `SYS_${i}`),
    },
  };
}

export async function createLoaderHandoffRig({ storage = makeMemoryStorage() } = {}) {
  installRoP2MenuFrameRate();
  setRoP2NetworkCadence(false);

  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));

  let clock = 1000;
  const drawLog = [];
  let renderRoomCalls = 0;
  const presentLog = [];
  let surfaceTag = 'cold';

  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '#000000',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    clip() {},
    fill() { drawLog.push({ op: 'fill', fillStyle: String(this.fillStyle), alpha: this.globalAlpha }); },
    roundRect() {},
    clearRect(x, y, w, h) {
      drawLog.push({ op: 'clearRect', x, y, w, h });
      if (x <= 0 && y <= 0 && w >= 240 && h >= 400) surfaceTag = 'cleared';
    },
    fillText(text, x, y) { drawLog.push({ op: 'fillText', text: String(text), x, y }); },
    fillRect(x, y, w, h) {
      const style = String(this.fillStyle);
      drawLog.push({ op: 'fillRect', x, y, w, h, fillStyle: style, alpha: this.globalAlpha });
      if (x <= 0 && y <= 0 && w >= 240 && h >= 400) {
        surfaceTag = `fill:${style}@${this.globalAlpha}`;
      }
    },
    drawImage(_img, ...rest) {
      drawLog.push({ op: 'drawImage', args: rest });
    },
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() { drawLog.push({ op: 'putImageData' }); },
  };

  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 24, height: 24 };
      const p = Promise.resolve({
        __id: src,
        width: d.width,
        height: d.height,
        canvas: { width: d.width, height: d.height },
        px: new Uint8ClampedArray(Math.max(1, d.width) * Math.max(1, d.height) * 4),
      });
      renderer.cache.set(src, p);
      return p;
    },
    present() {
      presentLog.push({
        at: clock,
        drawOpsSinceReset: drawLog.length,
        renderRoomCalls,
        surfaceTag,
        wait: boot.session.wait,
        op21HandoffFrame: boot.session.op21HandoffFrame,
        mapId: boot.session.mapId,
      });
    },
  };

  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const realRenderRoom = boot.renderRoom.bind(boot);
  boot.renderRoom = async (...args) => {
    renderRoomCalls += 1;
    return realRenderRoom(...args);
  };

  const titleAssets = makeFakeTitleAssets();
  const audioEvents = [];
  const patchPolicy = getActiveRoP2PatchPolicy();
  const sessionAbort = new AbortController();
  const gate = { isCurrent: () => true, issue: () => 1 };
  const c = {
    GAME_PACK: { id: 2 },
    INSPECT: false,
    canvas,
    doc: { getElementById: () => null },
    win: null,
    ports: null,
    eventLogicalPoint: () => null,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    gate,
    token: 's07-v02',
    isPrimaryPointerButton: () => true,
    locationHref: () => 'http://localhost/?game=2',
    locationSearch: () => '',
    mkButton: () => null,
    notify: () => {},
    patchPolicy,
    renderer,
    reportError: (error) => { throw error; },
    restoreActivePolicy: () => {},
    rop2: boot,
    rop2Hud: {},
    rop2Status: () => {},
    sessionAbort,
    sessionSignal: sessionAbort.signal,
    setMarginTapHandler: () => {},
    startBtn: null,
    newcycleBtn: null,
    state: createRop2HostState({ patchPolicy }),
    booted: false,
    disposed: false,
  };
  c.state.input.keyLatch = createRoP2KeyLatch({ processStart: true });
  c.state.session.gameStarted = false;
  installRop2HostStack(c);
  c.state.menu.active = {
    isOpen: () => false,
    close: () => {},
    resetAnim: () => {},
    syncExternal: () => {},
    advanceSave: () => ({ step: 0 }),
  };
  c.state.menu.optOverlay = null;
  c.state.qm.active = { open: false };

  const publish = (k, v) => { canvas.dataset[k] = String(v); };
  const saves = createRoP2SavesAdapter({
    publish,
    session: c.state.session.sessionObj,
    policy: patchPolicy,
    storage,
  });
  const rawTitle = createRoP2TitleAdapter({
    canvas,
    ctx,
    publish,
    assets: () => titleAssets,
    content: () => boot.content,
    session: c.state.session.sessionObj,
  });
  const wrappedTitle = {
    ...rawTitle,
    paint(opts) {
      const out = rawTitle.paint(opts);
      surfaceTag = `title:${rawTitle.status().phase}`;
      return out;
    },
  };

  c.state.session.host = {
    saves,
    title: wrappedTitle,
    audio: {
      noteGesture() {},
      handle(ev) {
        audioEvents.push(ev);
        return [];
      },
      suspend() {},
      resume() {},
    },
    select: { tick() {}, paint() {}, invalidate() {}, mount() {} },
    acquisition: { tick() {}, paint() {}, mount() {} },
    gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {}, unmount() {}, mount() {} },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {}, mount() {} },
  };

  /** Run one host entry point with the rig's simulated wall clock. */
  function withClock(fn) {
    const realNow = Date.now;
    Date.now = () => clock;
    let result;
    try {
      result = fn();
    } catch (error) {
      Date.now = realNow;
      throw error;
    }
    if (result && typeof result.then === 'function') {
      return result.finally(() => { Date.now = realNow; });
    }
    Date.now = realNow;
    return result;
  }

  function wrapHostFn(fn) {
    return (...args) => withClock(() => fn(...args));
  }

  const api = {
    rop2Session: c.state.session.sessionObj,
    startRoP2Run: wrapHostFn((mode) => c.startRop2Run(mode)),
    beginRop2Opening: wrapHostFn(() => c.beginRop2Opening()),
    applyRop2RunLanding: wrapHostFn((decoded, options) => c.applyRop2RunLanding(decoded, options)),
    rop2RepaintNow: wrapHostFn((opts) => c.rop2RepaintNow(opts)),
    rop2PaintFrame: wrapHostFn((opts) => c.rop2PaintFrame(opts)),
    rop2GameSlice: wrapHostFn((ms) => c.rop2GameSlice(ms)),
    rop2FrameOwnerOnce: wrapHostFn((now) => c.rop2FrameOwnerOnce(now)),
  };

  /** Legacy `scope` surface backed by the real host context. */
  const scope = new Proxy({}, {
    get(_target, key) {
      if (typeof key !== 'string') return undefined;
      switch (key) {
        case 'rop2': return c.rop2;
        case 'rop2Session': return c.state.session.sessionObj;
        case 'rop2Host': return c.state.session.host;
        case 'rop2GameStarted': return c.state.session.gameStarted;
        case 'rop2FrameDue': return c.state.frame.due;
        case 'rop2FrameLastSample': return c.state.frame.lastSample;
        case 'rop2RepaintChain': return c.state.frame.repaintChain;
        case 'rop2MenuTailPending': return c.state.frame.menuTailPending;
        case 'canvas': return c.canvas;
        case 'renderer': return c.renderer;
        case 'rop2WorldSaveStep': return c.state.save.worldSaveStep;
        case 'rop2PrevWait': return c.state.frame.prevWait;
        case 'rop2FirstDrawPending': return c.state.world.firstDrawPending;
        case 'rop2ScenePaintInFlight': return c.state.frame.scenePaintInFlight;
        case 'rop2EventReturnFrame': return c.state.world.eventReturnFrame;
        case 'rop2RouteBusy': return c.state.frame.routeBusy;
        case 'rop2SessionTickedThisSlice': return c.state.frame.sessionTickedThisSlice;
        case 'rop2FrameBusy': return c.state.frame.busy;
        case 'rop2MenuAnimPending': return c.state.frame.menuAnimPending;
        case 'gate': return c.gate;
        case 'token': return c.token;
        case 'Date': return { now: () => clock };
        case 'Math': return Math;
        default: break;
      }
      if (key in c) {
        const value = c[key];
        return typeof value === 'function' ? wrapHostFn(value) : value;
      }
      return undefined;
    },
    set(_target, key, value) {
      if (typeof key !== 'string') return false;
      switch (key) {
        case 'rop2GameStarted': c.state.session.gameStarted = value; return true;
        case 'rop2FrameDue': c.state.frame.due = value; return true;
        case 'rop2FrameLastSample': c.state.frame.lastSample = value; return true;
        case 'rop2RepaintChain': c.state.frame.repaintChain = value; return true;
        case 'rop2Host': c.state.session.host = value; return true;
        case 'rop2': c.rop2 = value; return true;
        default: c[key] = value; return true;
      }
    },
  });

  saves.mount();
  wrappedTitle.mount();

  function advanceToStartMenu() {
    withClock(() => {
      wrappedTitle.handleKey('OK'); // intro -> idle
      wrappedTitle.handleKey('OK'); // idle -> exit
      wrappedTitle.handleKey('OK'); // exit -> LoadFrame(5)
      wrappedTitle.tick(50);        // MenuFrame
      wrappedTitle.handleKey('OK'); // StartMenu
    });
    assert.equal(wrappedTitle.status().phase, 'start');
    wrappedTitle.paint({ scheduled: true });
    assert.equal(surfaceTag, 'title:start');
  }

  function resetSpies() {
    drawLog.length = 0;
    renderRoomCalls = 0;
    presentLog.length = 0;
  }

  async function stepCallback() {
    clock += 50;
    c.state.frame.due = clock;
    const ran = await api.rop2FrameOwnerOnce(clock);
    await c.state.frame.repaintChain;
    return ran;
  }

  return {
    boot,
    session: boot.session,
    saves,
    title: wrappedTitle,
    scope,
    api,
    storage,
    drawLog,
    presentLog,
    audioEvents,
    getSurfaceTag: () => surfaceTag,
    getRenderRoomCalls: () => renderRoomCalls,
    advanceToStartMenu,
    resetSpies,
    stepCallback,
  };
}
