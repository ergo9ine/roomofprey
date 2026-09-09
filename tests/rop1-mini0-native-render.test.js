/**
 * APK literal ID0 KeyProc -> Process -> draw contracts, through the real
 * session/controller/mounted view. Canvas calls are observable fixtures,
 * not Android screenshots or a certificate of whole-pack pixel parity.
 * Native: first-key 0x54014, hit 0x54980, threshold 0x54d24,
 * Process success 0x53c48, Render/ACK 0x54dbc/0x54dcc.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createMiniGame } from '../src/minigames/session.js';
import { mountMiniGame } from '../src/minigames/view.js';

const sprites = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const wallEntry = sprites.sprites.find(value => value.name === 's/_SPR_M_0_00');
const hammerEntry = sprites.sprites.find(value => value.name === 's/_SPR_M_0_01');

function clock() {
  let now = 0, next = 0;
  const frames = new Map();
  return { now: () => now, pending: () => frames.size,
    scheduler: { requestFrame(fn) { frames.set(++next, fn); return next; }, cancelFrame(id) { frames.delete(id); } },
    frame() { now += 50; const pending = [...frames.values()]; frames.clear(); assert.equal(pending.length, 1); pending[0](now); },
  };
}

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.nodeType = 1; this.children = []; this.style = {};
    this.listeners = []; this.attrs = new Map(); this.textContent = ''; this.className = ''; this.disabled = false;
  }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  set innerHTML(value) { for (const child of this.children) child.parentNode = null; this.children = []; this.html = value; }
  get innerHTML() { return this.html ?? ''; }
  contains(target) { return this === target || this.children.some(child => child.contains(target)); }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.get(name) ?? null; }
  focus() { globalThis.document.activeElement = this; }
  addEventListener(type, callback, opts = {}) { this.listeners.push({ type, callback, opts }); }
  emit(type, event = {}) {
    event.type = type; event.target ??= this;
    event.preventDefault ??= () => { event.prevented = true; };
    event.stopPropagation ??= () => { event.stopped = true; };
    for (const listener of [...this.listeners]) {
      if (listener.type === type && !listener.opts.signal?.aborted) listener.callback(event);
    }
    if (!event.stopped && this.parentNode) this.parentNode.emit(type, event);
    return event;
  }
  click() { if (!this.disabled) this.emit('click'); }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width ?? 240, height: this.height ?? 400 }; }
}

const walk = root => [root, ...root.children.flatMap(walk)];
const byClass = (root, name) => walk(root).filter(node => node.className.split(' ').includes(name));

// Valid solid PNGs supply only the image dimensions to the fixture decoder.
// Sprite positions/sequences use the production recovered sprite metadata.
function fixturePng(width, height) {
  const crc = bytes => {
    let value = 0xffffffff;
    for (const byte of bytes) {
      value ^= byte;
      for (let i = 0; i < 8; ++i) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    }
    return (value ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, bytes) => {
    const result = Buffer.alloc(bytes.length + 12);
    result.writeUInt32BE(bytes.length); result.write(type, 4); bytes.copy(result, 8);
    result.writeUInt32BE(crc(result.subarray(4, result.length - 4)), result.length - 4);
    return result;
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 4 + 1) * height))), chunk('IEND', Buffer.alloc(0))]);
}

function installDom(t) {
  const names = ['document', 'window', 'Image', 'fetch', 'createImageBitmap'];
  const original = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const document = new Element('document'), window = new Element('window'), canvases = [];
  document.createElement = tag => {
    const element = new Element(tag);
    if (tag !== 'canvas') return element;
    element.width = 0; element.height = 0; element.calls = [];
    const context = { canvas: element, imageSmoothingEnabled: false,
      drawImage(...args) { element.calls.push(['drawImage', ...args]); },
      fillRect(...args) { element.calls.push(['fillRect', this.fillStyle, ...args]); },
      clearRect(...args) { element.calls.push(['clearRect', ...args]); },
      putImageData(...args) { element.calls.push(['putImageData', ...args]); },
      fillText(...args) { element.calls.push(['fillText', ...args]); },
      strokeRect(...args) { element.calls.push(['strokeRect', ...args]); },
      createImageData(width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4) }; },
      getImageData(x, y, width, height) { return this.createImageData(width, height); },
      measureText(text) { return { width: text.length * 8 }; }, save() {}, restore() {},
    };
    element.getContext = kind => kind === '2d' ? context : null;
    canvases.push(element); return element;
  };
  class Image {
    set src(value) { this._src = value; this.width = this.naturalWidth = 8; this.height = this.naturalHeight = 8;
      queueMicrotask(() => this.onload?.()); }
    get src() { return this._src; }
  }
  const dims = new Map([['h0', [26, 45]], ['h1', [23, 45]], ['h2', [120, 146]], ['bg', [206, 206]]]);
  globalThis.fetch = async url => {
    assert.ok(dims.has(url), `fixture fetch: ${url}`);
    const bytes = fixturePng(...dims.get(url));
    return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  globalThis.createImageBitmap = async blob => {
    const bytes = Buffer.from(await blob.arrayBuffer());
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  };
  Object.assign(globalThis, { document, window, Image });
  t.after(() => { for (const name of names) {
    if (original[name] === undefined) delete globalThis[name]; else globalThis[name] = original[name];
  } });
  return { document, window, canvases };
}

function assets() {
  return { groupChildren(name) {
    if (name === 'i/_IMG_M_0_00') return Array.from({ length: 20 }, (_, i) => ({ url: `w${i}` }));
    if (name === 'i/_IMG_M_0_01') return [{ url: 'h0' }, { url: 'h1' }, { url: 'h2' }];
    if (name === 'mt/_IMG_M_19') return [{ url: 'bg' }];
    if (name === 'p/_IMG_G_UI') return Array.from({ length: 5 }, () => ({ url: 'hud' }));
    if (name === 'p/RMGC') return Array.from({ length: 5 }, () => ({ url: 'arrow' }));
    throw new Error(`fixture unavailable: ${name}`);
  }, sprite(name) {
    if (name === 's/_SPR_M_0_00') return wallEntry;
    if (name === 's/_SPR_M_0_01') return hammerEntry;
    throw new Error(`fixture unavailable: ${name}`);
  } };
}

async function mount(t, { nativeKeyRender = true, active = true, artwork = true, remaining = null } = {}) {
  const dom = installDom(t), time = clock(), order = [], effects = [], exits = [], pauses = [], samples = [], timerReads = [];
  const container = new Element('div');
  const handle = mountMiniGame(container, { id: 0, nativeKeyRender, now: time.now, scheduler: time.scheduler,
    assets: artwork ? assets() : undefined, timerRemainingMs: () => { timerReads.push(remaining); return remaining; },
    nativeRandom: { range(lo, hi) { samples.push([lo, hi]); return samples.length % 2 === 1 ? 2 : -3; } },
    onFrame() { order.push('frame'); },
    onEffects(values) { effects.push(...values); for (const value of values) order.push(`effect:${value.type}:${value.id ?? value.region}`); },
    onTimerPause(value) { pauses.push(value); order.push(`timer:${value}`); },
    onExit(result, receipt) { exits.push({ result, receipt }); order.push('exit'); },
  });
  t.after(() => handle.destroy());
  const root = container.children[0], wall = byClass(root, 'mg-wall')[0];
  const confirm = byClass(root, 'mg-btn').find(button => button.textContent === '확인');
  // LoadFrame_Process 0x4d7ec finishes LoadRes before Finalize 0x4d69c
  // enables input. Settle the complete fixture artwork before pressing OK.
  for (let i = 0; i < 4; ++i) await new Promise(resolve => setImmediate(resolve));
  if (active) {
    confirm.click();
    if (nativeKeyRender) {
      // Native semantic OK now enters the same first-key slot as pointer
      // OK. This is its actual next Render, not an arbitrary wait/padding.
      assert.equal(handle.session.snapshot().popup, 0);
      time.frame();
    }
    assert.equal(handle.session.snapshot().popup, -1);
  }
  for (const method of ['dispatch', 'tick', 'didRender']) {
    const original = handle.session[method].bind(handle.session);
    handle.session[method] = (...args) => {
      order.push(method === 'dispatch' ? `dispatch:${args[0].type}` : method);
      const result = original(...args);
      if (method === 'tick') order.push(`tick-popup:${result.popup}`);
      return result;
    };
  }
  const paint = handle.controller._paint.bind(handle.controller);
  handle.controller._paint = (...args) => { order.push(`paint:${args[0] ?? false}`); return paint(...args); };
  // Settle only fixture art promises; no browser or guest is created.
  for (let i = 0; i < 4; ++i) await new Promise(resolve => setImmediate(resolve));
  if (artwork) {
    if (active) assert.ok(byClass(root, 'mg-wall-grid')[0].className.includes('mg-wall-art'));
    assert.equal(byClass(root, 'mg-note')[0].textContent, '원본 팝업 글꼴이 없습니다.',
      'the fixture deliberately supplies wall art, not native popup font pixels');
  }
  const press = (key, { target = root, ...extra } = {}) => {
    const event = { key, target, ...extra };
    dom.document.emit('keydown', event);
    // Even if a host incorrectly redispatches the owned event to the panel,
    // the __mgOwned marker must prevent a second route.
    target.emit('keydown', event);
    return event;
  };
  const release = (key = 'Unmapped', target = new Element('button')) => {
    const event = { key, target }; dom.document.emit('keyup', event); target.emit('keyup', event); return event;
  };
  const clear = () => { order.length = effects.length = pauses.length = samples.length = timerReads.length = 0;
    for (const canvas of dom.canvases) canvas.calls.length = 0; };
  const scheduled = () => { wall.calls.length = 0; time.frame(); return [...wall.calls]; };
  clear();
  return { ...dom, ...handle, time, order, effects, exits, pauses, samples, timerReads, root, wall, confirm, press, release, clear, scheduled };
}

const hammer = calls => calls.filter(call => call[0] === 'drawImage' && [23, 26].includes(call[1]?.width)
  && call[1]?.height === 45).map(call => [call[1].width, call[2], call[3]]);
const cacheOffsets = calls => calls.filter(call => call[0] === 'drawImage' && call[1]?.width === 240
  && call[1]?.height === 400).map(call => [call[2], call[3]]);

describe('ID0 original literal session Process success boundary', () => {
  it('defers only explicit native hits, opens success once in the opt-in Process', () => {
    const session = createMiniGame(0); session.dispatch({ type: 'confirm' });
    session.counters = [14, 15, 15, 15, 15, 15];
    const hit = session.dispatch({ type: 'hit', index: 0, deferSuccessToProcess: true });
    assert.deepEqual(hit.counters, [15, 15, 15, 15, 15, 15]); assert.equal(hit.popup, -1);
    assert.deepEqual(session.drainEffects(), [{ type: 'sound', id: 8, reason: 'wallBreak' }, { type: 'shake', region: 0 }]);
    assert.equal(session.tick(50).popup, -1); assert.deepEqual(session.drainEffects(), []);
    assert.equal(session.tick(100, { nativeWallProcess: false }).popup, -1);
    assert.equal(session.tick(150, { nativeWallProcess: true }).popup, 2);
    assert.deepEqual(session.drainEffects(), [{ type: 'sound', id: 0, reason: 'success' }]);
    assert.equal(session.tick(200, { nativeWallProcess: true }).popup, 2); assert.deepEqual(session.drainEffects(), []);
  });
  for (const defer of [undefined, false, 1, 'true']) it(`semantic hit keeps immediate success: ${String(defer)}`, () => {
    const session = createMiniGame(0); session.dispatch({ type: 'confirm' }); session.counters = [15, 15, 15, 15, 15, 14];
    assert.equal(session.dispatch({ type: 'hit', index: 5, deferSuccessToProcess: defer }).popup, 2);
  });
  it('native Process never invents victory under intro, result or other families', () => {
    const intro = createMiniGame(0); intro.counters = [15, 15, 15, 15, 15, 15];
    assert.equal(intro.tick(0, { nativeWallProcess: true }).popup, 0); assert.deepEqual(intro.drainEffects(), []);
    for (const id of [1, 2, 3, 4, 5, 6]) {
      const session = createMiniGame(id); session.dispatch({ type: 'confirm' });
      assert.equal(session.tick(0, { nativeWallProcess: true }).popup, -1);
    }
  });
});

describe('ID0 actual mounted native key and visual ownership', () => {
  it('single hit changes neither counters nor canvas at keydown, draws frame0 once at Render', async t => {
    const h = await mount(t); const before = h.session.snapshot();
    const event = h.press('Enter'); assert.equal(event.prevented, true); assert.equal(event.__mgOwned, true);
    assert.deepEqual(h.session.snapshot(), before); assert.deepEqual(h.wall.calls, []); assert.deepEqual(h.order, []);
    const first = h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    assert.deepEqual(hammer(first), [[26, 74, 139]]); assert.deepEqual(cacheOffsets(first), [[0, 0]]);
    assert.equal(h.order.filter(value => value === 'dispatch:hit').length, 1);
    assert.equal(h.order.filter(value => value === 'tick').length, 1);
    assert.equal(h.order.filter(value => value === 'paint:true').length, 1);
    assert.equal(h.order.includes('paint:false'), false);
    const second = h.scheduled(); assert.deepEqual(hammer(second), [[26, 74, 139]]);
    const third = h.scheduled(); assert.deepEqual(hammer(third), [[23, 92, 137]]);
    assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    h.clear(); h.release(); assert.deepEqual(h.wall.calls, []); assert.deepEqual(h.order, []);
  });
  for (const index of [0, 1, 2, 3, 4, 5]) it(`threshold 14->15 region ${index} has one sound8 and four shake Process samples`, async t => {
    const h = await mount(t); h.session.selected = index; h.session.counters[index] = 14; h.controller.sync(); h.clear();
    h.press('5'); assert.equal(h.session.snapshot().counters[index], 14); assert.deepEqual(h.wall.calls, []);
    const first = h.scheduled(); assert.equal(h.session.snapshot().counters[index], 15);
    assert.deepEqual(h.effects, [{ type: 'sound', id: 8, reason: 'wallBreak' }, { type: 'shake', region: index }]);
    assert.deepEqual(cacheOffsets(first), [[2, -3]]); assert.deepEqual(h.samples, [[-5, 5], [-5, 5]]);
    assert.ok(h.order.indexOf('effect:sound:8') < h.order.indexOf('paint:true'));
    for (let n = 0; n < 3; ++n) assert.deepEqual(cacheOffsets(h.scheduled()), [[2, -3]]);
    assert.equal(h.samples.length, 8, 'shake5 decrements before draw: remaining4/3/2/1 sample x,y');
    assert.deepEqual(cacheOffsets(h.scheduled()), [[0, 0]]); assert.equal(h.samples.length, 8);
    assert.equal(h.effects.filter(value => value.type === 'sound' && value.id === 8).length, 1);
  });
  it('capped15->15 still restarts hammer frame0 without threshold shake or sound', async t => {
    const h = await mount(t); h.session.counters[0] = 15; h.controller.sync(); h.clear();
    h.press('Enter'); assert.deepEqual(h.wall.calls, []);
    assert.deepEqual(hammer(h.scheduled()), [[26, 74, 139]]);
    h.scheduled(); assert.deepEqual(hammer(h.scheduled()), [[23, 92, 137]]);
    h.press('Enter', { repeat: true }); assert.deepEqual(hammer(h.scheduled()), [[26, 74, 139]]);
    assert.deepEqual(h.session.snapshot().counters, [15, 0, 0, 0, 0, 0]);
    assert.deepEqual(h.effects, []); assert.deepEqual(h.samples, []);
    assert.equal(h.order.filter(value => value === 'dispatch:hit').length, 2);
  });
  it('OS repeat cannot overwrite first slot and no new key means no repeated hit', async t => {
    const h = await mount(t); h.press('Enter'); for (let i = 0; i < 10; ++i) h.press('Enter', { repeat: true });
    h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    for (let i = 0; i < 5; ++i) h.scheduled();
    assert.equal(h.order.filter(value => value === 'dispatch:hit').length, 1);
    h.press('Enter', { repeat: true }); h.scheduled(); assert.equal(h.session.snapshot().counters[0], 2);
  });
  // S14-08: MainActivity.toWipiKey (DEX 0x3d634 pc0x0a) returns0 for
  // unmapped keys; dispatchKeyEvent (0x3d574 pc0x19) skips their UPs.
  // MiniGame_KeyReleased 0x53f5c..0x53f60 clears the slot for any mapped UP.
  it('first direction owns the slot; an unconsumed key survives one Render and then clears', async t => {
    const h = await mount(t); h.press('ArrowDown'); h.press('Enter');
    assert.equal(h.session.snapshot().selected, 0); h.scheduled(); assert.equal(h.session.snapshot().selected, 2);
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.press('Enter'); h.clear(); const pending = h.controller._pendingNativeKey;
    assert.equal(pending.key, 'Enter');
    assert.notEqual(h.release('Unmapped').stopped, true);
    assert.equal(h.controller._pendingNativeKey, pending);
    assert.deepEqual(h.order, []); assert.deepEqual(h.wall.calls, []);
    assert.equal(h.release('ArrowRight').stopped, true);
    assert.equal(h.controller._pendingNativeKey, pending, 'unconsumed Enter survives a mapped keyup');
    assert.deepEqual(h.order, []); assert.deepEqual(h.wall.calls, []);
    h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [0, 0, 1, 0, 0, 0]);
    assert.equal(h.controller._pendingNativeKey, null);
  });
  for (const [selected, key, expected] of [
    [0, 'ArrowUp', 0], [0, 'ArrowLeft', 0], [0, 'ArrowRight', 1], [0, 'ArrowDown', 2],
    [5, 'ArrowDown', 5], [5, 'ArrowRight', 5], [5, 'ArrowUp', 3], [5, 'ArrowLeft', 4],
  ]) it(`native selection is scheduled and clamps the2x3 grid: ${selected}/${key}->${expected}`, async t => {
    const h = await mount(t); h.session.selected = selected; h.controller.sync(); h.clear();
    h.press(key); assert.equal(h.session.snapshot().selected, selected); assert.deepEqual(h.wall.calls, []);
    h.scheduled(); assert.equal(h.session.snapshot().selected, expected);
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.scheduled(); assert.equal(h.session.snapshot().selected, expected);
    assert.equal(h.order.includes('dispatch:hit'), false);
  });
  for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }]) {
    it(`modifier/composition guard does not reserve a native key slot: ${JSON.stringify(extra)}`, async t => {
      const h = await mount(t); const event = h.press('Enter', extra);
      assert.notEqual(event.prevented, true); assert.notEqual(event.__mgOwned, true);
      assert.deepEqual(h.wall.calls, []); assert.deepEqual(h.order, []);
      h.press('Enter'); h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    });
  }
  it('unmapped and editable keys do not reserve a slot, but active native0 does', async t => {
    const h = await mount(t); const input = new Element('input');
    assert.notEqual(h.press('Enter', { target: input }).__mgOwned, true);
    assert.notEqual(h.press('q').__mgOwned, true); assert.deepEqual(h.order, []);
    h.press('0'); h.press('Enter'); h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.press('Enter'); h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
  });
  it('intro dismisses only at scheduled Render, and ignores first0 until a mapped keyup', async t => {
    const h = await mount(t, { active: false }); h.press('0'); h.press('Enter'); h.scheduled();
    assert.equal(h.session.snapshot().popup, 0); assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.press('Enter'); h.scheduled(); assert.equal(h.session.snapshot().popup, 0);
    const pending = h.controller._pendingNativeKey; assert.equal(pending.key, '0');
    assert.notEqual(h.release('Unmapped').stopped, true);
    assert.equal(h.controller._pendingNativeKey, pending);
    h.press('Enter'); h.scheduled(); assert.equal(h.session.snapshot().popup, 0);
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    // Approved ROP1-B130 (S14-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears every key; an unrelated release keeps the latched 0. Release that 0 before the OK that dismisses the intro.
    assert.equal(h.release('ArrowRight').stopped, true);
    assert.equal(h.controller._pendingNativeKey?.key, '0');
    assert.equal(h.release('0').stopped, true);
    assert.equal(h.controller._pendingNativeKey, null);
    h.clear(); h.press('Enter'); assert.equal(h.session.snapshot().popup, 0);
    assert.deepEqual(h.wall.calls, []); h.scheduled(); assert.equal(h.session.snapshot().popup, -1);
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    assert.equal(h.order.includes('dispatch:hit'), false); assert.deepEqual(hammer(h.wall.calls), [[23, 92, 137]]);
  });
  for (const key of ['Enter', ' ']) it(`focused ${JSON.stringify(key)} is one scheduled hit, never a default click`, async t => {
    const h = await mount(t); const button = byClass(h.root, 'mg-wall-grid')[0].children[3]; button.focus();
    const event = h.press(key, { target: button });
    if (!event.prevented) button.click(); // simulate the browser's unprevented default activation
    assert.equal(event.prevented, true); assert.equal(event.stopped, true); assert.equal(event.__mgOwned, true);
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    assert.equal(h.order.filter(value => value === 'dispatch:hit').length, 1);
  });
  it('final hit produces sound8, then Process victory and paused timer before exactly one draw', async t => {
    const h = await mount(t); h.session.counters = [14, 15, 15, 15, 15, 15]; h.controller.sync(); h.clear();
    let atHit = null; const original = h.session.onHit.bind(h.session);
    h.session.onHit = action => { assert.equal(action.deferSuccessToProcess, true); atHit = original(action); return atHit; };
    h.press('Enter'); assert.equal(h.session.snapshot().popup, -1); assert.deepEqual(h.effects, []);
    const frame = h.scheduled(); assert.equal(atHit.popup, -1); assert.equal(h.session.snapshot().popup, 2);
    assert.deepEqual(h.effects, [{ type: 'sound', id: 8, reason: 'wallBreak' }, { type: 'shake', region: 0 },
      { type: 'sound', id: 0, reason: 'success' }]);
    for (const event of ['tick-popup:2', 'effect:sound:0', 'timer:true']) {
      assert.ok(h.order.indexOf(event) >= 0 && h.order.indexOf(event) < h.order.indexOf('paint:true'), event);
    }
    assert.equal(h.order.filter(value => value.startsWith('paint:')).length, 1);
    // Native origin(83,157) + frame0(-9,-18) + Process shake(2,-3).
    assert.deepEqual(hammer(frame), [[26, 76, 136]]); assert.deepEqual(cacheOffsets(frame), [[2, -3]]);
  });
  for (const popup of [2, 3]) for (const key of ['Enter', 'Escape']) it(`ACK popup${popup}/${key} retains wall canvas without Process/draw/timer read`, async t => {
    const h = await mount(t, { remaining: 1234 }); h.session.popup = popup; h.controller.sync(); h.clear();
    const visible = h.currentCanvas(); assert.equal(visible, h.wall); const unused = byClass(h.root, 'mg-native')[0];
    h.press(key); assert.equal(h.session.peekResult(), null); assert.deepEqual(h.wall.calls, []);
    h.scheduled(); assert.equal(h.exits.length, 1); assert.equal(h.exits[0].receipt.canvas, visible);
    assert.notEqual(h.exits[0].receipt.canvas, unused); assert.equal(h.exits[0].receipt.kind, 'native-key-render-exit');
    assert.equal(h.exits[0].receipt.session, h.session); assert.equal(h.exits[0].receipt.controller, h.controller);
    assert.equal(h.exits[0].result.outcome, popup === 2 ? 'success' : 'failure');
    assert.equal(h.order.includes('tick'), false); assert.equal(h.order.includes('didRender'), false);
    assert.equal(h.order.some(value => value.startsWith('paint:')), false); assert.deepEqual(h.wall.calls, []);
    assert.deepEqual(h.timerReads, [], 'ACK must not call the timer painter or remaining reader');
    assert.equal(h.time.pending(), 0); h.release(); h.controller.sync(); assert.deepEqual(h.wall.calls, []);
  });
  it('pause/blur/release cleanup never causes a delayed hit after resuming', async t => {
    const h = await mount(t); h.press('Enter'); h.controller.pause(); h.clear();
    h.release('Unmapped'); h.window.emit('blur'); assert.deepEqual(h.wall.calls, []); assert.deepEqual(h.order, []);
    h.controller.resume(); h.clear(); h.scheduled(); assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
  });
  it('native semantic cell click waits for one scheduled select+KeyProc hit+Process paint', async t => {
    const h = await mount(t); byClass(h.root, 'mg-wall-grid')[0].children[3].click();
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    assert.equal(h.session.snapshot().selected, 0);
    assert.deepEqual(h.order, []); assert.deepEqual(h.wall.calls, []);
    h.scheduled();
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 1, 0, 0]); assert.equal(h.session.snapshot().selected, 3);
    assert.equal(h.order.filter(value => value === 'paint:true').length, 1);
    assert.equal(h.order.includes('paint:false'), false);
    assert.equal(h.order.includes('tick'), true); assert.equal(h.order.includes('didRender'), true);
    assert.ok(h.wall.calls.length > 0); h.clear(); h.scheduled(); assert.equal(h.session.snapshot().counters[3], 1);
  });
  it('explicit legacy keyboard remains immediate rather than changing every pack', async t => {
    const h = await mount(t, { nativeKeyRender: false }); h.press('Enter');
    assert.equal(h.session.snapshot().counters[0], 1); assert.ok(h.wall.calls.length > 0);
    assert.equal(h.order.filter(value => value === 'paint:false').length, 1);
  });
});

describe('actual app Pack1 native mount eligibility, not an independent model', () => {
  it('uses only IDs0,2,3,4,5,6 in Pack1 for all42 pack/id pairs', () => {
    const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
    const expressions = [...source.matchAll(/nativeKeyRender:\s*(session\.gamePack\.id\s*===\s*1\s*&&\s*\[[^\]]+\]\.includes\(id\))/g)];
    assert.equal(expressions.length, 1, 'actual mount must declare the explicit native family scope once');
    const enabled = new Function('session', 'id', `return ${expressions[0][1]};`);
    for (const pack of [1, 2, 3, 4, 5, 6]) for (const id of [0, 1, 2, 3, 4, 5, 6]) {
      const expected = pack === 1 && [0, 2, 3, 4, 5, 6].includes(id);
      assert.equal(enabled({ gamePack: { id: pack } }, id), expected, `Pack${pack}/ID${id}`);
    }
  });
});
