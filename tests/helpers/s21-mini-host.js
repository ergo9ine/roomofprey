import { MiniGameSession } from '../../src/minigames/session.js';
import { mountMiniGame } from '../../src/minigames/view.js';
import { hostContext, hostFunctions, settle } from './s07-host.js';
import vm from 'node:vm';
import { GameSession } from '../../src/game/vm.js';
import { createBusyFrame } from '../../src/ui/busy-frame.js';
import { readFileSync } from 'node:fs';
import { native565RasterCanvas } from '../../src/render/native-presentation.js';
import { attachRop1Display } from '../../src/render/rop1-display.js';

// Successful, controlled art IO and a DOM/canvas double. No APK assets or
// audit outputs are used; tests exercise the real mounted view and host.
export async function miniHost(t, id = 2) {
  let releaseArt;
  const art = new Promise(resolve => { releaseArt = resolve; });
  const previous = Object.fromEntries(['document', 'window', 'Image', 'fetch', 'createImageBitmap']
    .map(k => [k, globalThis[k]]));
  const paints = [], tracks = [], events = [], canvases = [];
  let host;
  class Element extends EventTarget {
    constructor(tag) {
      super(); this.nodeType = 1; this.tagName = tag.toUpperCase(); this.style = {};
      this.children = []; this.disabled = false;
      this._domListeners = [];
      let w = this.tagName === 'CANVAS' ? 300 : 240;
      let hDim = this.tagName === 'CANVAS' ? 150 : 400;
      let rawPixels = new Uint8ClampedArray(w * hDim * 4);
      Object.defineProperty(this, 'width', {
        get: () => w,
        set: val => { w = val; rawPixels = new Uint8ClampedArray(w * hDim * 4); },
        configurable: true, enumerable: true,
      });
      Object.defineProperty(this, 'height', {
        get: () => hDim,
        set: val => { hDim = val; rawPixels = new Uint8ClampedArray(w * hDim * 4); },
        configurable: true, enumerable: true,
      });
      this._ctx = { canvas: this, fillRect() {
        paints.push(id);
        if (host?.mg?.controller?.ready) events.push('paint');
        rawPixels.fill(id === 0 ? 0x77 : 0x88);
      }, strokeRect() {},
        drawImage() { rawPixels.fill(id === 0 ? 0x77 : 0x88); },
        clearRect() {}, putImageData(img) { rawPixels.set(img.data); },
        save() {}, restore() {},
        getImageData: (_x, _y, gw, gh) => ({ width: gw, height: gh, data: rawPixels.slice(0, gw * gh * 4) }),
        createImageData: (cw, ch) => ({ width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }) };
    }
    append(...nodes) { for (const n of nodes) { n.parentNode = this; this.children.push(n); } }
    addEventListener(type, listener, options) {
      const capture = typeof options === 'boolean' ? options : !!options?.capture;
      this._domListeners.push({ type, listener, capture });
      return super.addEventListener(type, listener, options);
    }
    removeEventListener(type, listener, options) {
      const capture = typeof options === 'boolean' ? options : !!options?.capture;
      this._domListeners = this._domListeners.filter(l => !(l.type === type && l.listener === listener && l.capture === capture));
      return super.removeEventListener(type, listener, options);
    }
    dispatchEvent(event) {
      if (!event.target) {
        Object.defineProperty(event, 'target', { value: this, configurable: true, writable: true });
      }
      const path = [];
      let curr = this;
      while (curr) {
        path.unshift(curr);
        curr = curr.parentNode;
      }
      for (let i = 0; i < path.length - 1; i++) {
        const node = path[i];
        if (node._domListeners) {
          for (const entry of [...node._domListeners]) {
            if (entry.type === event.type && entry.capture) {
              entry.listener.call(node, event);
              if (event.cancelBubble) return false;
            }
          }
        }
      }
      if (event.cancelBubble) return false;
      const result = super.dispatchEvent(event);
      if (event.cancelBubble) return result;
      if (event.bubbles !== false) {
        for (let i = path.length - 2; i >= 0; i--) {
          const node = path[i];
          if (node._domListeners) {
            for (const entry of [...node._domListeners]) {
              if (entry.type === event.type && !entry.capture) {
                entry.listener.call(node, event);
                if (event.cancelBubble) return result;
              }
            }
          }
        }
      }
      return result;
    }
    set innerHTML(_v) { this.children = []; }
    get innerHTML() { return ''; }
    setAttribute() {}
    getAttribute() { return null; }
    getContext() { return this._ctx; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
    focus() { globalThis.document.activeElement = this; }
    contains(node) { return node === this || this.children.some(c => c.contains?.(node)); }
    querySelector() { return null; }
  }
  const doc = new Element('document'); doc.hidden = false;
  doc.createElement = tag => {
    const el = new Element(tag);
    if (tag.toLowerCase() === 'canvas') canvases.push(el);
    return el;
  };
  globalThis.document = doc; globalThis.window = new EventTarget();
  globalThis.Image = class { set src(_url) { this.width = this.naturalWidth = 8; this.height = this.naturalHeight = 8; art.then(() => this.onload?.()); } };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=', 'base64');
  globalThis.fetch = async url => {
    await art;
    const bytes = Buffer.from(png);
    // ID0's successful-art fixture needs its cache's exact source sizes.
    const [w, h] = id === 0 && String(url).includes('mt/_IMG_M_19') ? [206, 206]
      : id === 0 && String(url).endsWith('i/_IMG_M_0_01/2') ? [120, 146] : [8, 8];
    bytes.writeUInt32BE(w, 16); bytes.writeUInt32BE(h, 20);
    return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  globalThis.createImageBitmap = async blob => {
    const bytes = new DataView(await blob.arrayBuffer());
    return { width: bytes.getUint32(16), height: bytes.getUint32(20) };
  };
  const container = new Element('div');
  doc.append(container);
  const wallSprites = id === 0
    ? JSON.parse(readFileSync(new URL('../../public/assets/sprites.json', import.meta.url), 'utf8')).sprites : null;
  const assets = {
    frame: () => 1,
    groupChildren: name => Array.from({ length: name === 'i/_IMG_M_0_00' ? 20 : name === 'i/_IMG_M_0_01' ? 3
      : name === 'i/_IMG_M_2' ? 9 : name === 'i/_IMG_M_4' ? 13 : 32 },
      (_, i) => ({ url: `https://art.invalid/${name}/${i}`, format: 'png' })),
    sprite: name => wallSprites?.find(entry => entry.name === name)
      ?? { parsed: { sequences: [{ frameCount: 1, frames: [] }, { frameCount: 1, frames: [] }] } },
  };
  const c = hostContext(['mountMinigame'], {
    request: 1, session: { gamePack: { id: 1 }, nativeRandom: null },
    MiniGameSession, mountMiniGame, minigameAssets: () => assets,
    native565RasterCanvas, attachRop1Display,
    slateLimits: () => undefined, mg: null, pack1Gesture: undefined,
    destroyMinigame() {}, closeNativeMenuSilent() {}, pauseTimer() {}, resumeTimer() {},
    timerRun: { running: false, minutes: 0 }, panelMinigame: container, frameWrap: {},
    canvas: {}, panelsEl: {}, presentMini: () => ({}), consumeMiniTimerPaint: () => false,
    handleMiniTimerPaint() {}, syncChrome() {}, lastPanelSig: null,
    onMiniExit() {}, playEffectSound() {}, document: doc, gameFrame: 1,
    audioOwner: { stopBgm: () => { tracks.push('stop'); events.push('stop'); } },
    ensureTrack: key => { tracks.push(key); events.push(key); },
    gate: { isCurrent: token => token === c.request },
    pauseWithBoundary(error) { throw error; },
    frameLoop: Object.assign(() => {}, { miniFrame: null }),
  });
  host = c;
  t.after(() => { c.mg?.view?.destroy(); Object.assign(globalThis, previous); });
  return { c, container, paints, tracks, events, canvases, async release() { releaseArt(); await settle(); }, id };
}

export async function miniLoaderPump(t, id = 2) {
  const h = await miniHost(t, id), c = h.c;
  const session = new GameSession({ mapsJson: { maps: [{ id: 0, imageId: 0,
    musicId: 0, sprites: [], doors: [], zones: [], conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: `13${id.toString(16).padStart(2, '0')}` }] },
    strings: { entries: [] } }] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } } });
  session.loadMap(0); session.drainEffects(); session.tick(); session.drainEffects();
  let clock = 1000;
  Object.assign(c, { session, GAME_PACK: { id: 1 }, screen: 'game',
    miniLoaderOwner: { session, request: 1, mapId: 0, miniId: id, loader: session.pendingLoader },
    lastSnap: session.snapshot(), pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null, quickSaveState: null, secondary: null,
    appHidden: false, paused: false, halt: null, retainedNativePlaytimePaused: false,
    playtimeMs: 0, lastPlaytimeTick: 1000, lastTick: 945, lastMenuTick: 0, lastQuickRetry: 0,
    gameTickMs: 55, pack1FrameDelivery: createBusyFrame(),
    Date: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame() {},
    paintOwner: { busy: () => false }, minimapController: { isOpen: () => false },
    nativeMenu: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, processNativeTitleReturn: () => false,
    isRoomIdle: snap => snap.wait === null, pendingQuickSaveIsCurrent: () => false,
    tickTimer() {}, processEffects() {}, checkMiniRoomExpiry() {},
    consumeNativeChoicePoint() {}, INSPECT: false,
  });
  vm.runInContext(hostFunctions(['frameLoop', 'gameStep']), c);
  c.frameLoop.nativeTimer = { period: 55, deadline: 1000, epoch: 0, busy: false };
  return { ...h, frame(time) { clock = time; c.frameLoop(time); }, time(time) { clock = time; } };
}
