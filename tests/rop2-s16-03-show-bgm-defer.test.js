/** S16-03 — Title and main-menu music restarts on the first timer callback after
 *  ShowNotify instead of synchronously inside ShowNotify.
 *
 *  Native ground (libroomofprey2.arm32 + classes.dex):
 *  - MainFrame_HideNotify @0x5c0a8: tail `b Stop` @0x5c0f4 -> StopBgmSound @0x71484
 *    stops and releases the MediaPlayer (AudioBridge.stopMusic DEX @0x3bf2c) while
 *    keeping _pBgmClip loaded and _iBgIdx = 0 retained.
 *  - MainFrame_ShowNotify @0x5c048: Title_ShowNotify @0x3808c only clears MainFrame+0x58
 *    (@0x38098) and MenuFrame_SetElementFunc @0x633c4 installs MainFrame_Null @0x5b884;
 *    MyTimer_setTimer @0x5c078 arms the next timer tick and tail ResumeSound @0x5c094
 *    -> AudioBridge.resumeMusic DEX @0x3beac returns -1 for the null musicPlayer.
 *  - timerCB @0x68c60: first callback after show runs Title_Render @0x387dc /
 *    CheckPlayBGM @0x68cb4 -> CheckAndPlayBGM @0x7189c -> PlayBgmSound @0x71900,
 *    creating and starting the fresh MediaPlayer.
 *  - Contrast: in-game owners (GameFrame_ShowNotify @0x43138, MainFrame_GameShowNotifySM
 *    @0x5bfe8, MainFrame_ShowNotifySM @0x5c014) call SM_PlayBg(1) synchronously inside
 *    ShowNotify.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { resolveRoP2InstalledElementOwner } from '../src/ui/rop2/host/index.js';
import { bgmSrc } from '../src/resources/rop2/audio-manifest.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);

const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));

function dimsFor(src) {
  if (imageDims.has(src)) return imageDims.get(src);
  for (const [key, dim] of imageDims) {
    if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
  }
  return [8, 8];
}

test('S16-03 native words: MainFrame_HideNotify @0x5c0f4, ShowNotify @0x5c078/@0x5c094, Title_ShowNotify @0x38098, timerCB @0x68cb4', () => {
  assert.equal(u32(0x5c0f4), 0xea0054fd, 'b Stop @0x5c0f4');
  assert.equal(u32(0x5c078), 0xeb0032e1, 'bl MyTimer_setTimer @0x5c078');
  assert.equal(u32(0x5c094), 0xea005473, 'b ResumeSound @0x5c094');
  assert.equal(u32(0x38098), 0xe5c03058, 'strb r3, [r0, #0x58] @0x38098');
  assert.equal(u32(0x68cb4), 0xeb00232b, 'bl CheckPlayBGM @0x68cb4');
  assert.equal(u32(0x71900), 0xebffff1a, 'bl PlayBgmSound @0x71900');
});

test('S16-03 adapter + owner resolution: Title and MenuFrame defer BGM replay to first bgmCheck; in-game owners replay inside resume()', () => {
  for (const phase of ['title', 'menu']) {
    const expectedOwner = phase === 'title' ? 'Title' : 'MenuFrame';
    const mockTitle = { status: () => ({ mounted: true, phase }) };

    const players = [];
    const adapter = createRoP2AudioAdapter({
      inGame: () => false,
      elementOwner: () => resolveRoP2InstalledElementOwner({ rop2GameStarted: false, rop2Title: mockTitle }),
      createPlayer: (src) => {
        const el = {
          src,
          initialSrc: src,
          loop: false,
          volume: 1,
          plays: 0,
          pauseCount: 0,
          onended: null,
          onerror: null,
          play() { this.plays += 1; },
          pause() { this.pauseCount += 1; },
        };
        players.push(el);
        return el;
      },
    });
    adapter.mount();
    if (phase === 'title') adapter.handle({ type: 'title', phase: 'enter' });
    else {
      adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
      adapter.handle({ type: 'menu', menu: 'main', phase: 'render' });
    }
    assert.equal(players.length, 1);

    assert.equal(adapter.suspend(), true);
    assert.equal(adapter.resume(), true);
    assert.equal(players.length, 1, `${expectedOwner}: resume() does not create/play BGM synchronously inside ShowNotify`);
    assert.equal(
      resolveRoP2InstalledElementOwner({ rop2GameStarted: false, rop2Title: mockTitle }),
      expectedOwner,
    );
    assert.equal(adapter.status().bgmId, 0, `${expectedOwner}: retained BGM id 0 survives ShowNotify`);

    // First timerCB CheckPlayBGM starts a fresh player from offset 0
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(players.length, 2, `${expectedOwner}: first bgmCheck creates and plays the fresh BGM player`);
    assert.equal(players[1].initialSrc, bgmSrc(0));
    assert.equal(players[1].loop, true);
    assert.equal(players[1].plays, 1);

    // Subsequent bgmCheck ticks do not duplicate playback
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(players.length, 2);

    // Stopping BGM (e.g. entering Options or leaving Title) before bgmCheck cancels deferred replay
    assert.equal(adapter.suspend(), true);
    assert.equal(adapter.resume(), true);
    adapter.handle({ type: 'title', phase: 'exit' });
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(players.length, 2, `${expectedOwner}: stopping BGM before first bgmCheck cancels deferred replay`);
    assert.equal(adapter.status().bgmId, null);

    adapter.unmount();
  }

  // Contrast: in-game owners call SM_PlayBg(1) synchronously inside ShowNotify
  for (const owner of ['GameFrame', 'EventMgr', 'GameMenu', 'MiniGame']) {
    const players = [];
    const adapter = createRoP2AudioAdapter({
      inGame: () => true,
      elementOwner: () => owner,
      createPlayer: (src) => {
        const el = { src, loop: false, plays: 0, play() { this.plays += 1; }, pause() {} };
        players.push(el);
        return el;
      },
    });
    adapter.mount();
    adapter.handle({ type: 'map', music: 2 });
    assert.equal(players.length, 1);
    adapter.suspend();
    adapter.resume();
    assert.equal(players.length, 2, `${owner}: replays synchronously inside resume()`);
    assert.equal(players[1].src, bgmSrc(2));
    assert.equal(players[1].plays, 1);
    adapter.unmount();
  }
});

test('S16-03 production app.js: visibility show on Title and Main Menu stays silent until the first resumed timer slice', { timeout: 120000 }, async () => {
  const elements = new Map();
  class FakeContext {
    constructor() {
      this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1; this.lineWidth = 1;
      this.textAlign = ''; this.font = ''; this.imageSmoothingEnabled = false;
    }
    save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
    fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  }
  class FakeElement {
    constructor(id) {
      this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
      this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
    }
    setAttribute() {} getAttribute() { return null; }
    append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
    addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
  }
  class FakeCanvas extends FakeElement {
    constructor() { super('game'); this.width = 240; this.height = 400; this.context2d = new FakeContext(); this.context2d.canvas = this; }
    getContext() { return this.context2d; }
  }

  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const store = new Map();
  const rafCallbacks = [];
  const audioPlayers = [];
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener: (kind, fn) => {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    hidden: false,
    querySelector: () => null,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };

  const origNow = Date.now;
  let wall = origNow();
  Date.now = () => wall;
  try {
    globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
    globalThis.document = doc;
    globalThis.window = { addEventListener: () => {} };
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
    globalThis.fetch = async (url) => {
      const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
      const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/content.json')) {
        return { ok: true, status: 200, json: async () => content };
      }
      let data;
      try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(data.toString('utf8')),
        arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      };
    };
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.Image = class {
      constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
      set src(v) {
        const [w, h] = dimsFor(v);
        this.width = w; this.height = h;
        queueMicrotask(() => this.onload?.());
      }
    };
    globalThis.Audio = class {
      constructor(src) {
        this.src = src;
        this.initialSrc = src;
        this.loop = false;
        this.volume = 1;
        this.plays = 0;
        this.onended = null;
        this.onerror = null;
        audioPlayers.push(this);
      }
      pause() {}
      play() { this.plays += 1; return Promise.resolve(); }
    };

    await import('../src/app.js');
    let now = 1000;
    const pump = async (n) => {
      for (let i = 0; i < n; i += 1) {
        const pending = rafCallbacks.splice(0, rafCallbacks.length);
        now += 60;
        wall += 60;
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      }
    };
    const key = (k) => {
      const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    };
    const fireVisibility = (hidden) => {
      doc.hidden = hidden;
      for (const fn of docListeners.get('visibilitychange') ?? []) fn();
    };
    const bgm0Players = () => audioPlayers.filter((p) => p.initialSrc === bgmSrc(0));

    // 1. Reach Title phase (BGM 0 playing)
    await pump(160);
    assert.equal(canvas.dataset.rop2TitlePhase, 'title');
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:0');

    const titleBgmBefore = bgm0Players().length;
    fireVisibility(true);
    fireVisibility(false);
    assert.equal(
      bgm0Players().length,
      titleBgmBefore,
      'Title: rop2OnAppShow does not create/play BGM 0 synchronously inside visibilitychange',
    );
    await pump(2); // first admitted timer slice after show runs bgmCheck
    assert.equal(
      bgm0Players().length,
      titleBgmBefore + 1,
      'Title: first timer callback after show creates and starts fresh BGM 0 player',
    );
    assert.equal(bgm0Players().at(-1).plays, 1);

    // 2. Advance to Main Menu (MenuFrame, BGM 0 playing)
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    assert.equal(canvas.dataset.rop2TitlePhase, 'menu');
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:0');

    const menuBgmBefore = bgm0Players().length;
    fireVisibility(true);
    fireVisibility(false);
    assert.equal(
      bgm0Players().length,
      menuBgmBefore,
      'MenuFrame: rop2OnAppShow does not create/play BGM 0 synchronously inside visibilitychange',
    );
    await pump(2);
    assert.equal(
      bgm0Players().length,
      menuBgmBefore + 1,
      'MenuFrame: first timer callback after show creates and starts fresh BGM 0 player',
    );
    assert.equal(bgm0Players().at(-1).plays, 1);
  } finally {
    Date.now = origNow;
  }
});
