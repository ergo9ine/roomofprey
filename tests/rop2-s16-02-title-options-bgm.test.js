/** S16-02 — Re-enabling BGM in title Options restores the APK latched room track
 *  on CLR (main menu plays the stale in-game track), whereas NetManage exit-root
 *  goes through NetMenu_clearKey -> MenuFrame_OnMsgOpen(1) and plays track 0.
 *
 *  Native ground (libroomofprey2.arm32):
 *  - OptMenu_OnMsgOpen @0x46d60: @0x46db8-0x46dc0 latches _iRealBg := _iBgIdx
 *    before res_freeBGMSound @0x46dc4; LoadBGMSound @0x717d0 returns early while
 *    _isOnOffBg == 0, keeping _iBgIdx stale across room/main-menu loads.
 *  - OptMenu_KeyPressed @0x47804 (CLR -16 -> @0x4799c): when _bInGame == 0,
 *    calls MenuFrame_OnMsgOpen(0) @0x47a20 (SM_loadBgSoundClip(0) @0x63bbc) and
 *    branches back @0x47a24 -> @0x479bc: SM_loadBgSoundClip(sext(_iRealBg))
 *    @0x479c8 + SM_PlayBg(1) @0x479d8 -> plays _iBgIdx = _iRealBg looped.
 *  - NetMenu_clearKey @0x6c910: tail-branches to MenuFrame_OnMsgOpen(1) @0x6c918
 *    without reloading _iRealBg, so NetManage exit-root plays menu track 0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { advanceAudio, initialAudioState, withBgmEnabled } from '../src/game/rop2/audio.js';
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { bgmSrc } from '../src/resources/rop2/audio-manifest.js';
import { encodeRunSave, encodeItemSave } from '../src/game/rop2/saves.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { projectRoP2RunRecord } from '../src/ui/rop2/host/saves.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';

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

test('S16-02 native words: OptMenu_OnMsgOpen @0x46dc0, OptMenu_KeyPressed @0x47a20->@0x479bc, NetMenu_clearKey @0x6c918', () => {
  assert.equal(u32(0x46dc0), 0xe5c32000, 'strb r2, [r3] (_iRealBg := _iBgIdx) @0x46dc0');
  assert.equal(u32(0x46dc4), 0xeb00a9c4, 'bl res_freeBGMSound @0x46dc4');
  assert.equal(u32(0x47a20), 0xeb007062, 'bl MenuFrame_OnMsgOpen @0x47a20');
  assert.equal(u32(0x47a24), 0xeaffffe4, 'b 0x479bc @0x47a24');
  assert.equal(u32(0x479c8), 0xeb00a7ab, 'bl SM_loadBgSoundClip @0x479c8');
  assert.equal(u32(0x479d8), 0xea00a70e, 'b SM_PlayBg @0x479d8');
  assert.equal(u32(0x63bbc), 0xeb00372e, 'bl SM_loadBgSoundClip(0) @0x63bbc');
  assert.equal(u32(0x6c918), 0xeaffdca4, 'b MenuFrame_OnMsgOpen @0x6c918');
});

test('S16-02 audio reducer + adapter: out-of-game options CLR restores latched room track over MenuFrame load 0', () => {
  const bgmPlays = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const el = {
        src,
        loop: false,
        volume: 1,
        onended: null,
        onerror: null,
        play() {},
        pause() {},
      };
      bgmPlays.push(el);
      return el;
    },
  });
  adapter.mount();

  // Room with BGM 1 -> in-game Options -> BGM OFF -> CLR -> quit to main menu -> Title Options -> BGM ON -> CLR
  adapter.handle({ type: 'map', music: 1 });
  assert.equal(adapter.status().bgmId, 1);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  adapter.setBgmEnabled(false);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'clear' });
  adapter.handle({ type: 'title', phase: 'exit' });
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(adapter.status().policy.loadedBgmIdx, 1, 'LoadBGMSound(0) returns early while BGM is OFF');

  const countBeforeTitleOpt = bgmPlays.length;
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  assert.equal(adapter.status().policy.optionsRealBgIdx, 1, '_iRealBg latches stale room track 1');
  adapter.setBgmEnabled(true);
  const clrIntents = adapter.handle({ type: 'menu', menu: 'options', phase: 'clear', inGame: false });

  assert.deepEqual(clrIntents, [{ play: 'bgm', id: 1, loop: 1 }], 'out-of-game CLR emits a single play intent for _iRealBg=1');
  assert.equal(bgmPlays.length - countBeforeTitleOpt, 1, 'only one BGM player is created on CLR (no transient track 0 start)');
  assert.equal(bgmPlays.at(-1).src, bgmSrc(1));
  assert.equal(bgmPlays.at(-1).loop, true);
  assert.equal(adapter.status().bgmId, 1);

  // If Title Options was closed via 'close' + 'menu/main/open' (old port path),
  // it would instead play track 0; verify out-of-game 'clear' plays track 1
  // even when preceded by no in-game 'clear' helper:
  let s1 = initialAudioState();
  s1 = advanceAudio(s1, { type: 'map', music: 1 }).state;
  s1 = advanceAudio(s1, { type: 'menu', menu: 'options', phase: 'open' }).state;
  s1 = withBgmEnabled(s1, false);
  s1 = advanceAudio(s1, { type: 'menu', menu: 'options', phase: 'clear' }).state;
  s1 = advanceAudio(s1, { type: 'title', phase: 'exit' }).state;
  s1 = advanceAudio(s1, { type: 'menu', menu: 'main', phase: 'open' }).state;
  s1 = advanceAudio(s1, { type: 'menu', menu: 'options', phase: 'open' }).state;
  s1 = withBgmEnabled(s1, true);
  const s1Clr = advanceAudio(s1, { type: 'menu', menu: 'options', phase: 'clear', inGame: false });
  assert.deepEqual(s1Clr.intents, [{ play: 'bgm', id: 1, loop: 1 }]);

  // Subsequent timerCB CheckPlayBGM ticks keep track 1 playing without restarting
  assert.deepEqual(adapter.handle({ type: 'bgmCheck' }), []);
  assert.equal(adapter.status().bgmId, 1);

  // Edge case: if _iRealBg was -1 (unsigned > 15), SM_loadBgSoundClip(-1) @0x479c8
  // fails cmp r5,#0xf without freeing the track-0 clip loaded by MenuFrame_OnMsgOpen(0),
  // so SM_PlayBg(1) plays track 0.
  let s = withBgmEnabled({ ...initialAudioState(), loadedBgmIdx: -1 }, true);
  s = advanceAudio(s, { type: 'menu', menu: 'options', phase: 'open' }).state;
  const fallback = advanceAudio(s, { type: 'menu', menu: 'options', phase: 'clear', inGame: false });
  assert.deepEqual(fallback.intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.equal(fallback.state.loadedBgmIdx, 0);

  adapter.unmount();
});

test('S16-02 production app.js: room BGM 1 -> in-game BGM OFF -> quit -> Title Options BGM ON -> CLR plays track 1, NetManage exit-root plays track 0', { timeout: 180000 }, async () => {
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

  // Seed a checkpoint at map 1 (header.music === 1) with switch 20 set so entry idles immediately
  const seedSession = new RoP2GameSession({ gamePack: ROP2_PACK, maps: [], sprites: [] });
  Object.assign(seedSession, { mapId: 1, rop2RoomId: 1 });
  Object.assign(seedSession.game, {
    clearCount: 0,
    heroChar: 0,
    teamIdx: 0,
    eventBytes: [0, 0, 16], // event switch 20 (0x14) set
    itemSlots: [],
    collSwitch: 0,
  });
  const toHex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
  const storedAt = toHex(encodeRunSave(projectRoP2RunRecord(seedSession)));
  const storedIa = toHex(encodeItemSave({ itemSlots: [], collSwitch: 0 }));
  store.set(`${ROP2_PACK.storage.savePrefix}at`, JSON.stringify({
    format: 'roomofprey2-native-save-v1', version: 1, at: storedAt, ia: storedIa,
  }));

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
        this.loop = false;
        this.volume = 1;
        this.onended = null;
        this.onerror = null;
        audioPlayers.push(this);
      }
      pause() {}
      play() { return Promise.resolve(); }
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
    const poll = async (cond, label) => {
      for (let i = 0; i < 300; i += 1) {
        if (cond()) return;
        await pump(2);
      }
      throw new Error(`timed out waiting for ${label} (phase=${canvas.dataset.rop2TitlePhase} state=${canvas.dataset.rop2State} menu=${canvas.dataset.rop2Menu} opt=${canvas.dataset.rop2OptOverlay} bgm=${canvas.dataset.rop2AudioBgm})`);
    };

    // Boot -> Title -> Main Menu -> Start -> Continue -> Yes -> Room 1 (BGM 1)
    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    await poll(() => canvas.dataset.rop2TitlePhase === 'menu', 'main menu');
    key('Enter');
    await poll(() => canvas.dataset.rop2TitlePhase === 'start', 'start menu');
    await pump(4);
    key('Enter'); // Continue (default row 1 when save exists)
    await poll(() => canvas.dataset.rop2TitlePhase === 'confirm', 'continue confirm');
    key('Enter'); // Yes
    await poll(() => Boolean(canvas.dataset.rop2RunRestored), 'run start');

    for (let i = 0; i < 200; i += 1) {
      const st = canvas.dataset.rop2State ?? '';
      if (st && st !== 'title' && !st.startsWith('wait:')) break;
      if (st === 'wait:dialogue' || st === 'wait:select' || st === 'wait:popup') key('Enter');
      await pump(2);
    }
    await pump(2); // let rop2GameSlice drain the scene-entry audio effect
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:1', 'room 1 plays BGM 1');

    // Open in-game notebook -> tab 4 (Options) -> row 1 (BGM) OFF -> CLR -> tab 5 (System) -> Quit -> Yes
    key('Escape');
    await poll(() => canvas.dataset.rop2Menu === 'open', 'in-game menu open');
    for (let i = 0; i < 8 && canvas.dataset.rop2MenuTab !== '4'; i += 1) {
      key('ArrowRight');
      await pump(2);
    }
    assert.equal(canvas.dataset.rop2MenuTab, '4');
    key('Enter');
    await pump(4);
    key('ArrowDown'); // row 1 = 배경음
    await pump(2);
    key('ArrowRight'); // toggle BGM OFF
    await pump(2);
    key('Escape'); // CLR out of OptMenu leaf back to GameMenu overview
    await pump(4);
    key('ArrowRight'); // tab 5 = 시스템
    await pump(2);
    assert.equal(canvas.dataset.rop2MenuTab, '5');
    key('Enter');
    await pump(4);
    for (let i = 0; i < 6 && canvas.dataset.rop2MenuSel !== '3'; i += 1) {
      key('ArrowDown');
      await pump(2);
    }
    key('Enter'); // 타이틀로
    await pump(4);
    key('ArrowLeft'); // 예
    await pump(2);
    key('Enter');
    await poll(() => canvas.dataset.rop2State === 'title' && canvas.dataset.rop2TitlePhase === 'menu', 'returned to main menu');
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent', 'main menu stays silent while BGM is OFF');

    // Open Title Options (menu row 1) -> row 1 (배경음) ON -> CLR
    for (let i = 0; i < 8 && canvas.dataset.rop2TitleSel !== 'menu:1'; i += 1) {
      key(Number((canvas.dataset.rop2TitleSel ?? 'menu:0').split(':')[1]) < 1 ? 'ArrowDown' : 'ArrowUp');
      await pump(1);
    }
    key('Enter');
    await poll(() => canvas.dataset.rop2OptOverlay === 'open', 'title options open');
    key('ArrowDown'); // row 1 = 배경음
    await pump(1);
    key('ArrowRight'); // toggle BGM ON (plays S_EFF_00 click)
    await pump(1);

    const bgmPlayersBeforeClr = audioPlayers.filter((p) => p.src === bgmSrc(0) || p.src === bgmSrc(1)).length;
    key('Escape'); // CLR on Title Options
    await poll(() => canvas.dataset.rop2OptOverlay === 'closed' && canvas.dataset.rop2TitlePhase === 'menu', 'title options closed by CLR');

    const newBgmPlayers = audioPlayers
      .filter((p) => p.src === bgmSrc(0) || p.src === bgmSrc(1))
      .slice(bgmPlayersBeforeClr);
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:1', 'CLR on Title Options plays latched room track 1 on main menu');
    assert.deepEqual(newBgmPlayers.map((p) => p.src), [bgmSrc(1)], 'single BGM player created for track 1 (track 0 never started)');
    assert.equal(newBgmPlayers[0].loop, true);

    // Subsequent main-menu ticks preserve track 1 without restarting
    await pump(6);
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:1');
    assert.equal(
      audioPlayers.filter((p) => p.src === bgmSrc(0) || p.src === bgmSrc(1)).length,
      bgmPlayersBeforeClr + 1,
      'subsequent main-menu frames do not restart or replace track 1',
    );

    // Contrast: NetManage exit-root (NetMenu_clearKey @0x6c910 -> MenuFrame_OnMsgOpen(1)) resets to track 0
    store.delete(`${ROP2_PACK.storage.savePrefix}at`); // without KGData, state 4 OK enters state 6
    for (let i = 0; i < 8 && canvas.dataset.rop2TitleSel !== 'menu:1'; i += 1) {
      key(Number((canvas.dataset.rop2TitleSel ?? 'menu:0').split(':')[1]) < 1 ? 'ArrowDown' : 'ArrowUp');
      await pump(1);
    }
    key('Enter');
    await poll(() => canvas.dataset.rop2OptOverlay === 'open', 'title options re-opened');
    for (let i = 0; i < 7; i += 1) key('ArrowDown'); // row 7 = 데이터 관리
    await pump(2);
    key('Enter');
    await pump(2);
    key('1'); // state 4 -> 6 (no KGData)
    await pump(2);
    key('Escape'); // state 6 CLR -> NetMenu_clearKey @0x6c910 -> MenuFrame_OnMsgOpen(1) (exit-root)
    await poll(() => canvas.dataset.rop2OptOverlay === 'closed' && canvas.dataset.rop2TitlePhase === 'menu', 'netmanage exit-root');
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent', 'MenuFrame_OnMsgOpen(1) @0x63bb8..0x63bd0 loads track 0 silently until MenuFrame_Render');
    await pump(1);
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:0', 'NetManage exit-root plays main-menu track 0 on MenuFrame_Render @0x63fac');
  } finally {
    Date.now = origNow;
  }
});
