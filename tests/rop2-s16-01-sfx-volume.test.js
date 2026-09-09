/** S16-01 — Rapid sound-option toggles leave older overlapping voices at their
 *  previous gain because the APK's AudioBridge remembers only one SoundClip.streamId
 *  per loaded sample.
 *
 *  Native ground (libroomofprey2.arm32 + classes.dex):
 *  - OptMenu_keyLR @0x46970: row 0 toggles 1-v (@0x469c0-0x469c8), calls
 *    OptMenu_setValue(0, v) @0x469cc -> SM_SetVolume(v*20) @0x7137c ->
 *    SetEffectVolume @0x71338 (0x71350-0x7136c: MC_mdaClipSetVolume(_pEffectClip[0],
 *    level*20) -> AndroidService::setSoundVolume), then tail-branches to
 *    SM_PlayMenu @0x469e4 -> PlayLoadedEffect(0, 0) @0x714f8.
 *  - AudioBridge.call("setSoundVolume") DEX @0x3b7d4 -> applySoundVolume @0x3c1d4:
 *    iterates sounds.values(), reads ONE SoundClip.streamId (@0x3c226) per loaded
 *    clip and calls SoundPool.setVolume(streamId, g, g) (@0x3c236).
 *  - AudioBridge.playSound DEX @0x3c480: overwrites SoundClip.streamId (@0x3c4c0)
 *    on every play, orphaning earlier still-playing instances of the same effect.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2Options, cycleOption, synchOptions } from '../src/game/rop2/options.js';
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { sfxSrc } from '../src/resources/rop2/audio-manifest.js';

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

test('S16-01 native words: OptMenu_keyLR @0x46970 toggles row 0, calls setValue, then SM_PlayMenu', () => {
  assert.equal(u32(0x469c0), 0xe2711001, 'rsbs r1, r1, #1 @0x469c0');
  assert.equal(u32(0x469cc), 0xebffff6d, 'bl OptMenu_setValue @0x469cc');
  assert.equal(u32(0x469e4), 0xea00aadd, 'b SM_PlayMenu @0x469e4');
});

test('S16-01 options reducer + audio adapter: rapid row-0 toggles update only the latest stream per effect id', () => {
  function runPresses(pressCount) {
    const sfxPlayers = [];
    const adapter = createRoP2AudioAdapter({
      createPlayer: (src) => {
        const el = {
          src,
          loop: false,
          volume: 1,
          onended: null,
          onerror: null,
          play() { return undefined; },
          pause() {},
        };
        if (src === sfxSrc(0)) sfxPlayers.push(el);
        return el;
      },
    });
    adapter.mount();
    let opt = synchOptions(createRoP2Options()); // default row 0 = 1 (ON)
    adapter.handle({ type: 'options', row: 0, value: opt.values[0] });

    for (let i = 0; i < pressCount; i += 1) {
      const next = cycleOption(opt, 0, 'right');
      opt = next.state;
      for (const intent of next.intents) {
        if (intent.type === 'masterVolume') {
          adapter.handle({ type: 'options', row: 0, value: intent.level / 20 });
        }
      }
      for (const fb of next.feedback) {
        if (fb.type === 'menuSfx') {
          adapter.handle({ type: 'cue', cue: 'optionsLR' });
        }
      }
    }

    const gains = sfxPlayers.map((p) => p.volume);
    adapter.unmount();
    return gains;
  }

  // 3 rapid presses from ON -> OFF, ON, OFF: press 2 raises stream 1 to 1 and
  // spawns stream 2 (orphaning stream 1); press 3 mutes stream 2 and spawns stream 3 at 0.
  assert.deepEqual(runPresses(3), [1, 0, 0], 'three overlapping row-0 toggles leave [1, 0, 0]');
  // 4 rapid presses -> OFF, ON, OFF, ON: stream 2 stays orphaned at 0 while stream 3 is raised to 1.
  assert.deepEqual(runPresses(4), [1, 0, 1, 1], 'four overlapping row-0 toggles leave [1, 0, 1, 1]');

  // Distinct loaded clips each hold their own SoundClip.streamId in sounds.values():
  const byClip = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const el = { src, loop: false, volume: 1, onended: null, onerror: null, play() {}, pause() {} };
      byClip.push(el);
      return el;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 0 }); // clip 0 stream A (gain 1)
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 0 }); // clip 0 stream B (gain 1, orphans A)
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 3 }); // clip 3 stream C (gain 1)
  adapter.handle({ type: 'options', row: 0, value: 0 }); // mute: updates latest of clip 0 (B) and clip 3 (C), not A
  assert.deepEqual(byClip.map((p) => p.volume), [1, 0, 0], 'mute updates latest stream of each clip id only');
  adapter.unmount();
});

test('S16-01 production app.js title Options: three rapid row-0 presses leave overlapping S_EFF_00 gains [1, 0, 0]', { timeout: 120000 }, async () => {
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

  const origNow = Date.now;
  let wall = origNow();
  Date.now = () => wall;
  try {
    globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
    globalThis.document = {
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

    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    assert.equal(canvas.dataset.rop2TitlePhase, 'menu');

    // Move to row 1 (Options) and open Title Options
    for (let i = 0; i < 12 && canvas.dataset.rop2TitleSel !== 'menu:1'; i += 1) {
      key(Number((canvas.dataset.rop2TitleSel ?? 'menu:0').split(':')[1]) < 1 ? 'ArrowDown' : 'ArrowUp');
      await pump(1);
    }
    key('Enter');
    for (let i = 0; i < 20 && canvas.dataset.rop2OptOverlay !== 'open'; i += 1) {
      await pump(1);
    }
    assert.equal(canvas.dataset.rop2OptOverlay, 'open');

    const sfx0Url = sfxSrc(0);
    const beforeCount = audioPlayers.filter((p) => p.src === sfx0Url).length;

    // Three rapid row-0 toggles within S_EFF_00's 470.2 ms lifetime (onended has not fired)
    key('ArrowRight');
    key('ArrowRight');
    key('ArrowRight');

    const clicks = audioPlayers.filter((p) => p.src === sfx0Url).slice(beforeCount);
    assert.equal(clicks.length, 3, 'three row-0 toggles spawn three effect-0 players');
    assert.deepEqual(clicks.map((p) => p.volume), [1, 0, 0],
      'second play orphans stream 1 at gain 1, third toggle mutes only stream 2 and spawns stream 3 at 0');
  } finally {
    Date.now = origNow;
  }
});
