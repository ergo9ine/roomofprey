/** S16-V01 — Out-of-game Collection character list (CharMenu): backgrounding and
 *  returning starts the main-menu BGM in the APK because CharMenu_OnMsgOpen installs
 *  the ungated MainFrame_ShowNotifySM callback; sibling Collection views stay silent.
 *
 *  Native ground (libroomofprey2.arm32):
 *  - CharMenu_OnMsgOpen @0x2fabc: loads GOT @0x8c388 -> MainFrame_ShowNotifySM
 *    (@0x5c014) and GOT @0x8c314 -> MainFrame_HideNotifySM (@0x5c044), pushing them
 *    at @0x2fb04/@0x2fb08 into MainFrame_ElementAt @0x2fb18.
 *  - MainFrame_ShowNotifySM @0x5c014: ungated `mov r0, #1; b SM_PlayBg` (@0x5c014..0x5c018),
 *    unlike MainFrame_GameShowNotifySM @0x5bfe8 which checks `_bInGame != 0` (@0x5bffc)
 *    and is used by KeywordMenu, KeywordDscMenu, CharInfoMenu, and CharDscMenu, or
 *    MainFrame_Null @0x5b884 used by Collection, EndMenu, and EndDscMenu.
 *  - MenuFrame_selectMainMenu @0x6389c: calls res_freeBGMSound @0x638ac, leaving
 *    _pBgmClip = NULL while _iBgIdx stays 0 (menu track).
 *  - On ShowNotify in CharMenu, SM_PlayBg(1) -> PlayBgmSound @0x71570 arms the NULL
 *    clip (_bBgmPlaying = 1, _currentBgmClipIdx = _iBgIdx = 0, loop = 1); the next
 *    two timerCB (@0x68c60 -> CheckPlayBGM @0x68cb4 -> CheckAndPlayBGM @0x7189c)
 *    callbacks reload S_BG_00 and start playback looped.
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

test('S16-V01 native words: CharMenu_OnMsgOpen @0x2fb18, ungated ShowNotifySM @0x5c014 vs gated GameShowNotifySM @0x5bffc', () => {
  assert.equal(u32(0x2fb04), 0xe58de000, 'str lr, [sp] (MainFrame_HideNotifySM) @0x2fb04');
  assert.equal(u32(0x2fb08), 0xe58dc004, 'str ip, [sp, #4] (MainFrame_ShowNotifySM) @0x2fb08');
  assert.equal(u32(0x2fb18), 0xeb00af98, 'bl MainFrame_ElementAt @0x2fb18');
  assert.equal(u32(0x5c014), 0xe3a00001, 'mov r0, #1 @0x5c014');
  assert.equal(u32(0x5c018), 0xea00557e, 'b SM_PlayBg @0x5c018');
  assert.equal(u32(0x5bffc), 0xe3530000, 'cmp r3, #0 (_bInGame gate) @0x5bffc');
  assert.equal(u32(0x744b0), 0xebfeed81, 'bl CharMenu_OnMsgOpen @0x744b0');
  assert.equal(u32(0x638ac), 0xeb00370a, 'bl res_freeBGMSound @0x638ac');
});

test('S16-V01 adapter + owner resolution: out-of-game Collection view "char" arms BGM 0 on resume and plays after two bgmChecks; sibling views stay silent', () => {
  let hubView = 'main';
  const mockHub = { status: () => ({ mounted: true, view: hubView }) };
  const mockTitle = { status: () => ({ mounted: true, phase: 'start' }) };
  const players = [];

  const adapter = createRoP2AudioAdapter({
    inGame: () => false,
    elementOwner: () => resolveRoP2InstalledElementOwner({
      rop2GameStarted: false,
      rop2CollectionHub: mockHub,
      rop2Title: mockTitle,
    }),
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
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' }); // BGM 0 load
  adapter.handle({ type: 'menu', menu: 'main', phase: 'render' }); // MenuFrame_Render @0x63fac plays BGM 0
  adapter.handle({ type: 'title', phase: 'exit' }); // StartMenu frees BGM clip, loadedBgmIdx = 0
  assert.equal(players.length, 1);
  assert.equal(adapter.status().bgmId, null);

  // Sibling Collection views stay silent across hide/show + two bgmCheck ticks
  for (const silentView of ['main', 'endmenu', 'keyword', 'profile', 'detail']) {
    hubView = silentView;
    assert.equal(adapter.suspend(), true);
    assert.equal(adapter.resume(), true);
    assert.equal(adapter.status().policy.bgmPlaybackArmed, false, `${silentView}: does not arm BGM out of game`);
    adapter.handle({ type: 'bgmCheck' });
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(adapter.status().bgmId, null, `${silentView}: stays silent after two bgmChecks`);
    assert.equal(players.length, 1);
  }

  // CharMenu ('char') installs ungated MainFrame_ShowNotifySM @0x5c014
  hubView = 'char';
  assert.equal(
    resolveRoP2InstalledElementOwner({ rop2GameStarted: false, rop2CollectionHub: mockHub, rop2Title: mockTitle }),
    'CharMenu',
  );
  assert.equal(adapter.suspend(), true);
  assert.equal(adapter.resume(), true);
  assert.equal(adapter.status().policy.bgmPlaybackArmed, true, 'CharMenu ShowNotifySM arms NULL clip');
  assert.equal(adapter.status().policy.currentBgmClipIdx, 0);
  assert.equal(adapter.status().bgmId, null, 'still silent before timer ticks');

  // Tick 1 reloads S_BG_00; tick 2 plays it looped
  adapter.handle({ type: 'bgmCheck' });
  assert.equal(adapter.status().policy.bgmClipLoaded, true);
  assert.equal(adapter.status().bgmId, null);
  adapter.handle({ type: 'bgmCheck' });
  assert.equal(adapter.status().bgmId, 0, 'second bgmCheck starts BGM 0');
  assert.equal(players.length, 2);
  assert.equal(players[1].initialSrc, bgmSrc(0));
  assert.equal(players[1].loop, true);
  assert.equal(players[1].plays, 1);

  // Once loaded and playing, navigating to KeywordMenu keeps BGM 0 alive and
  // a later hide/show replays it on the first bgmCheck
  hubView = 'keyword';
  assert.equal(adapter.suspend(), true);
  assert.equal(adapter.resume(), true);
  assert.equal(players.length, 2, 'Collection/KeywordMenu ShowNotify defers replay to timerCB');
  adapter.handle({ type: 'bgmCheck' });
  assert.equal(players.length, 3, 'first bgmCheck replays retained BGM 0');
  assert.equal(adapter.status().bgmId, 0);

  adapter.unmount();
});

test('S16-V01 production app.js: out-of-game Collection KeywordMenu hide/show stays silent; CharMenu hide/show starts BGM 0 after two timer slices', { timeout: 120000 }, async () => {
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
    const poll = async (cond, label) => {
      for (let i = 0; i < 200; i += 1) {
        if (cond()) return;
        await pump(2);
      }
      throw new Error(`timed out waiting for ${label} (phase=${canvas.dataset.rop2TitlePhase} sel=${canvas.dataset.rop2TitleSel} view=${canvas.dataset.rop2CollectionView} bgm=${canvas.dataset.rop2AudioBgm})`);
    };

    // Boot -> Title -> Main Menu -> 시작 -> 컬렉션 (StartMenu row 3)
    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    await poll(() => canvas.dataset.rop2TitlePhase === 'menu', 'main menu');
    key('Enter');
    await poll(() => canvas.dataset.rop2TitlePhase === 'start', 'start menu');
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent', 'entering StartMenu frees BGM');

    for (let i = 0; i < 8 && canvas.dataset.rop2TitleSel !== 'start:3'; i += 1) {
      key('ArrowDown');
      await pump(1);
    }
    assert.equal(canvas.dataset.rop2TitleSel, 'start:3');
    key('Enter');
    await poll(() => canvas.dataset.rop2CollectionView === 'main', 'collection hub main');

    // 1. KeywordMenu ('keyword', cursor 2): gated GameShowNotifySM stays silent out of game
    key('ArrowDown');
    await pump(1);
    key('ArrowDown');
    await pump(1);
    key('Enter');
    await poll(() => canvas.dataset.rop2CollectionView === 'keyword', 'collection keyword view');
    fireVisibility(true);
    fireVisibility(false);
    await pump(6);
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent', 'KeywordMenu hide/show stays silent out of game');

    // 2. Return to Collection main, open 캐릭터 파일 ('char', cursor 1)
    key('Escape');
    await poll(() => canvas.dataset.rop2CollectionView === 'main', 'back to collection main');
    key('ArrowUp');
    await pump(1);
    key('Enter');
    await poll(() => canvas.dataset.rop2CollectionView === 'char', 'collection char view');
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent');

    const bgm0Before = audioPlayers.filter((p) => p.initialSrc === bgmSrc(0)).length;
    fireVisibility(true);
    fireVisibility(false);
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent', 'ShowNotifySM arms NULL clip without immediate play');

    // After two resumed timer slices, CheckAndPlayBGM reloads and plays S_BG_00 looped
    await poll(() => canvas.dataset.rop2AudioBgm === 'bgm:0', 'CharMenu hide/show starts BGM 0');
    const startedPlayers = audioPlayers.filter((p) => p.initialSrc === bgmSrc(0)).slice(bgm0Before);
    assert.equal(startedPlayers.length, 1);
    assert.equal(startedPlayers[0].loop, true);
    assert.equal(startedPlayers[0].plays, 1);

    // Navigating across hub screens keeps BGM 0 playing
    key('Escape');
    await poll(() => canvas.dataset.rop2CollectionView === 'main', 'collection main with BGM 0');
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:0');
  } finally {
    Date.now = origNow;
  }
});
