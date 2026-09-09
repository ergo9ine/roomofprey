/**
 * Independent ID4/5 keyboard boundaries for the shared native lock KeyProc:
 * 0x54354/0x54358/0x5435c -> 0x547a8, then NOKEY at 0x54440..0x5444c.
 * These are rule/paint-owner tests, not a claim of Android raster parity.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createMiniGame, createMiniGameController } from '../src/minigames/index.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

function clock() {
  let time = 0, next = 0;
  const callbacks = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(callback) { callbacks.set(++next, callback); return next; },
      cancelFrame(id) { callbacks.delete(id); },
    },
    pending: () => callbacks.size,
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()]; callbacks.clear();
      for (const callback of due) callback(time);
    },
  };
}

const key = (value, extra = {}) => ({ key: value, code: /^\d$/.test(value) ? `Digit${value}` : value, ...extra });
// Native phone 2 = up, while the existing web PC digit2 mapping remains down.
const literalKey = value => key(value === 50 ? 'ArrowUp' : value === 54 ? 'ArrowRight' : '5');
function harness(id, nativeKeyRender = true) {
  const time = clock(), session = createMiniGame(id), paints = [], effects = [], exits = [], pauses = [], order = [];
  for (const method of ['dispatch', 'tick', 'didRender']) {
    const original = session[method].bind(session);
    session[method] = (...args) => { order.push(method); return original(...args); };
  }
  const controller = createMiniGameController(session, {
    nativeKeyRender, now: time.now, scheduler: time.scheduler,
    onFrame() { order.push('frame'); },
    onPaint(snapshot, context) { order.push('paint'); paints.push({ snapshot, context }); },
    onEffects(values) { order.push('effects'); effects.push(...values); },
    onTimerPause(value) { order.push('timer'); pauses.push(value); },
    onExit(result, receipt) { order.push('exit'); exits.push({ result, receipt }); },
  });
  return { time, session, controller, paints, effects, exits, pauses, order };
}
const state = session => {
  const snapshot = session.snapshot();
  return [snapshot.popup, snapshot.digits, snapshot.selectedDigit, snapshot.result?.outcome ?? null, snapshot.resultTaken];
};

// Independent literal oracles; expected values are not computed from LOCK_ANSWERS,
// controller input mappings, or a second run of the product implementation.
const routes = [
  { id: 4, name: '931', inputs: [53, 50, 50, 50, 50, 50, 50, 50, 50, 50, 54, 50, 50, 50, 54, 50, 53, 53], expected: [
    [-1, [0, 0, 0], 0], [-1, [1, 0, 0], 0], [-1, [2, 0, 0], 0], [-1, [3, 0, 0], 0],
    [-1, [4, 0, 0], 0], [-1, [5, 0, 0], 0], [-1, [6, 0, 0], 0], [-1, [7, 0, 0], 0],
    [-1, [8, 0, 0], 0], [-1, [9, 0, 0], 0], [-1, [9, 0, 0], 1], [-1, [9, 1, 0], 1],
    [-1, [9, 2, 0], 1], [-1, [9, 3, 0], 1], [-1, [9, 3, 0], 2], [-1, [9, 3, 1], 2],
    [2, [9, 3, 1], 2], [2, [9, 3, 1], 2, 'success'],
  ] },
  { id: 5, name: '486', inputs: [53, 50, 50, 50, 50, 54, 50, 50, 50, 50, 50, 50, 50, 50, 54, 50, 50, 50, 50, 50, 50, 53, 53], expected: [
    [-1, [0, 0, 0], 0], [-1, [1, 0, 0], 0], [-1, [2, 0, 0], 0], [-1, [3, 0, 0], 0],
    [-1, [4, 0, 0], 0], [-1, [4, 0, 0], 1], [-1, [4, 1, 0], 1], [-1, [4, 2, 0], 1],
    [-1, [4, 3, 0], 1], [-1, [4, 4, 0], 1], [-1, [4, 5, 0], 1], [-1, [4, 6, 0], 1],
    [-1, [4, 7, 0], 1], [-1, [4, 8, 0], 1], [-1, [4, 8, 0], 2], [-1, [4, 8, 1], 2],
    [-1, [4, 8, 2], 2], [-1, [4, 8, 3], 2], [-1, [4, 8, 4], 2], [-1, [4, 8, 5], 2],
    [-1, [4, 8, 6], 2], [2, [4, 8, 6], 2], [2, [4, 8, 6], 2, 'success'],
  ] },
  ...[4, 5].map(id => ({ id, name: 'wrong', inputs: [53, 53, 53], expected: [
    [-1, [0, 0, 0], 0], [3, [0, 0, 0], 0], [3, [0, 0, 0], 0, 'failure'],
  ] })),
];

describe('Pack1 ID4/5 native lock keyboard latch', () => {
  for (const route of routes) for (let index = 0; index < route.inputs.length; index += 1) {
    it(`ID${route.id} ${route.name} literal${index}: before/pressed/held-render/released`, () => {
      assert.equal(route.inputs.length, route.expected.length);
      const h = harness(route.id);
      try {
        assert.equal(h.controller.nativeKeyRender, true);
        h.time.frame(0);
        for (let prior = 0; prior < index; prior += 1) {
          const event = literalKey(route.inputs[prior]);
          h.controller.routeKeyEvent(event); h.time.frame(); h.controller.routeKeyUp(event);
        }
        const before = h.session.snapshot(), paints = h.paints.length, effects = h.effects.length,
          pauses = h.pauses.length, activeMs = h.controller.now();
        const event = literalKey(route.inputs[index]); h.order.length = 0;
        assert.deepEqual(h.controller.routeKeyEvent(event), { handled: true, action: null, pending: true });
        assert.deepEqual(h.session.snapshot(), before);
        assert.deepEqual(h.order, [], 'pressed and held-before-Render have no mini work');
        assert.equal(h.paints.length, paints); assert.equal(h.effects.length, effects);
        assert.equal(h.pauses.length, pauses); assert.equal(h.controller.now(), activeMs);
        h.time.frame();
        const [popup, digits, selected, outcome = null] = route.expected[index];
        assert.deepEqual(state(h.session), [popup, digits, selected, outcome, outcome !== null]);
        assert.equal(h.controller._pendingNativeKey, null, 'native lock action clears the one-shot latch');
        if (outcome === null) {
          assert.equal(h.paints.length, paints + 1);
          assert.ok(h.order.indexOf('dispatch') < h.order.indexOf('tick'));
          assert.ok(h.order.indexOf('tick') < h.order.indexOf('paint'));
          assert.ok(h.order.indexOf('paint') < h.order.indexOf('didRender'));
          assert.equal(h.paints.at(-1).context.advance, true); assert.equal(h.time.pending(), 1);
          const consumed = state(h.session); h.time.frame();
          assert.deepEqual(state(h.session), consumed, 'physical hold alone cannot repeat a consumed keyboard action');
        } else {
          assert.equal(h.paints.length, paints);
          assert.ok(!h.order.includes('tick') && !h.order.includes('paint') && !h.order.includes('didRender'));
          assert.equal(h.exits.length, 1); assert.equal(h.time.pending(), 0);
          assert.equal(h.exits[0].receipt.kind, 'native-key-render-exit');
          assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
          assert.equal(h.exits[0].receipt.session, h.session);
          assert.equal(h.exits[0].receipt.controller, h.controller);
        }
        const rendered = h.session.snapshot(), writes = h.paints.length;
        h.controller.routeKeyUp(event);
        assert.deepEqual(h.session.snapshot(), rendered); assert.equal(h.paints.length, writes);
      } finally { h.controller.destroy(); }
    });
  }

  for (const id of [4, 5]) {
    // S14-08: dispatchKeyEvent DEX0x3d574 pc0x19 drops unmapped UPs;
    // MiniGame_KeyReleased0x53f5c unconditionally clears delivered UPs.
    it(`ID${id}: unused first slot, ignored popup arrows and repeat cannot replace the key; any mapped keyup clears`, () => {
      const h = harness(id);
      try {
        for (const ignored of ['0', 'ArrowUp']) {
          h.controller.routeKeyEvent(key(ignored)); h.controller.routeKeyEvent(key('5'));
          h.time.frame(); assert.equal(h.session.snapshot().popup, 0);
          h.controller.routeKeyEvent(key('Enter', { repeat: true })); h.time.frame();
          assert.equal(h.session.snapshot().popup, 0);
          assert.equal(h.controller.routeKeyUp(key('z')), false);
          assert.notEqual(h.controller._pendingNativeKey, null, 'unmapped UP never reaches the guest');
          // Approved ROP1-B130 (S14-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears every key; ArrowLeft keeps the ignored popup key. Release that key before the next admission.
          assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
          assert.equal(h.controller._pendingNativeKey?.key, ignored);
          assert.equal(h.controller.routeKeyUp(key(ignored)), true);
          assert.equal(h.controller._pendingNativeKey, null);
        }
        h.controller.routeKeyEvent(key('5')); h.time.frame();
        h.controller.routeKeyEvent(key('ArrowUp')); h.controller.routeKeyEvent(key('ArrowRight'));
        h.time.frame(); assert.deepEqual(state(h.session), [-1, [1, 0, 0], 0, null, false]);
        h.time.frame(); assert.deepEqual(h.session.snapshot().digits, [1, 0, 0]);
        h.controller.routeKeyEvent(key('0')); h.time.frame();
        assert.equal(h.controller._pendingNativeKey, null, 'unsupported active phone key is consumed once');
      } finally { h.controller.destroy(); }
    });

    it(`ID${id}: result-popup ignored key remains latched and CLR is admitted only after mapped release`, () => {
      const h = harness(id);
      try {
        h.controller.confirm(); h.controller.confirm();
        h.controller.routeKeyEvent(key('ArrowLeft')); h.controller.routeKeyEvent(key('Escape'));
        h.time.frame(); assert.equal(h.session.snapshot().popup, 3); assert.equal(h.exits.length, 0);
        assert.equal(h.controller.routeKeyUp(key('z')), false);
        assert.notEqual(h.controller._pendingNativeKey, null);
        // Approved ROP1-B130 (S14-01): an unrelated release keeps ArrowLeft. Release ArrowLeft before CLR can take the latch.
        assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
        assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
        assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
        assert.equal(h.controller._pendingNativeKey, null);
        h.controller.routeKeyEvent(key('Escape'));
        const paints = h.paints.length; h.time.frame();
        assert.equal(h.exits[0].result.outcome, 'failure'); assert.equal(h.paints.length, paints);
        assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
      } finally { h.controller.destroy(); }
    });

    it(`ID${id}: an unconsumed instruction OK survives a mapped keyup; guarded keys never occupy the latch`, () => {
      const guarded = harness(id);
      try {
        for (const event of [key('z'), key('5', { ctrlKey: true }), key('5', { altKey: true }),
          key('5', { metaKey: true }), key('5', { isComposing: true }), key('5', { target: { tagName: 'INPUT' } })]) {
          assert.equal(guarded.controller.routeKeyEvent(event).handled, false);
          assert.equal(guarded.controller._pendingNativeKey, null);
        }
        guarded.controller.routeKeyEvent(key('Escape')); guarded.time.frame();
        assert.equal(guarded.session.snapshot().popup, -1, 'CLR dismisses instructions at Render');
      } finally { guarded.controller.destroy(); }
      const h = harness(id);
      try {
        h.controller.routeKeyEvent(key('5'));
        assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
        assert.equal(h.controller._pendingNativeKey?.key, '5');
        h.time.frame();
        assert.equal(h.session.snapshot().popup, -1);
      } finally { h.controller.destroy(); }
    });

    it(`ID${id}: normalized key interprets current selection, not keydown selection`, () => {
      const h = harness(id);
      try {
        h.controller.confirm(); const event = key('ArrowUp'); h.controller.routeKeyEvent(event);
        event.key = event.code = 'ArrowRight'; h.session.dispatch({ type: 'selectDigit', index: 2 });
        h.time.frame(); assert.deepEqual(h.session.snapshot().digits, [0, 0, 1]);
        assert.equal(h.session.snapshot().selectedDigit, 2);
      } finally { h.controller.destroy(); }
    });

    it(`ID${id}: instruction key resumes timer at Render head; pause/destroy invalidate pending input`, () => {
      const h = harness(id);
      try {
        h.order.length = 0; h.controller.routeKeyEvent(key('5')); h.time.frame();
        assert.deepEqual(h.order, ['frame', 'dispatch', 'timer', 'tick', 'paint', 'didRender']);
        assert.deepEqual(h.pauses, [true, false]);
        h.controller.routeKeyEvent(key('ArrowUp')); h.controller.pause();
        assert.equal(h.controller._pendingNativeKey, null);
        assert.equal(h.controller.routeKeyEvent(key('ArrowUp')).handled, false);
        h.time.frame(); h.controller.resume(); h.time.frame();
        assert.deepEqual(h.session.snapshot().digits, [0, 0, 0]);
        h.controller.routeKeyEvent(key('ArrowUp')); h.controller.destroy(); h.time.frame();
        assert.deepEqual(h.session.snapshot().digits, [0, 0, 0]); assert.equal(h.time.pending(), 0);
      } finally { h.controller.destroy(); }
    });

    for (const method of ['confirm', 'sync']) {
      it(`ID${id}: semantic ${method} stays immediate but result ACK has no paint/tick/timer tail`, () => {
        const h = harness(id);
        try {
          h.controller.confirm(); assert.equal(h.session.snapshot().popup, -1); assert.equal(h.paints.length, 1);
          h.controller.confirm(); const paints = h.paints.length; h.order.length = 0;
          if (method === 'sync') h.session.dispatch({ type: 'confirm' });
          h.controller[method]();
          assert.equal(h.paints.length, paints); assert.equal(h.exits[0].result.outcome, 'failure');
          assert.equal(h.exits[0].receipt.boundary, 'semantic-action');
          assert.ok(!h.order.includes('paint') && !h.order.includes('tick') && !h.order.includes('didRender'));
          h.controller.sync(); assert.equal(h.paints.length, paints); assert.equal(h.time.pending(), 0);
        } finally { h.controller.destroy(); }
      });
    }

    it(`ID${id}: timeout retains the separate non-ACK path`, () => {
      const h = harness(id);
      try {
        h.controller.confirm(); const paints = h.paints.length; h.controller.timeout();
        assert.equal(h.paints.length, paints + 1); assert.equal(h.exits[0].result.outcome, 'timeout');
        assert.equal(h.exits[0].receipt, undefined);
      } finally { h.controller.destroy(); }
    });
  }
});

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.nodeType = 1; this.children = []; this.style = {};
    this.listeners = []; this.attrs = new Map(); this.textContent = ''; this.className = ''; this.disabled = false;
  }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  set innerHTML(value) { this.children = []; this.html = value; }
  get innerHTML() { return this.html ?? ''; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.get(name) ?? null; }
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

function dom(t) {
  const before = { document: globalThis.document, window: globalThis.window };
  const document = new Element('document');
  document.createElement = tag => {
    const element = new Element(tag);
    if (tag !== 'canvas') return element;
    element.width = 0; element.height = 0; element.writes = 0;
    const context = { canvas: element,
      fillRect() { element.writes += 1; }, clearRect() { element.writes += 1; },
      drawImage() { element.writes += 1; }, putImageData() { element.writes += 1; },
      fillText() { element.writes += 1; }, strokeRect() { element.writes += 1; },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      getImageData(x, y, w, h) { return this.createImageData(w, h); },
      measureText(text) { return { width: text.length * 8 }; }, save() {}, restore() {},
    };
    element.getContext = kind => kind === '2d' ? context : null;
    return element;
  };
  globalThis.document = document; globalThis.window = new Element('window');
  t.after(() => { globalThis.document = before.document; globalThis.window = before.window; });
  return document;
}

describe('mounted ID4/5 focused keyboard and pointer ACK ownership', () => {
  for (const id of [4, 5]) {
    for (const outcome of ['success', 'failure']) for (const value of ['Enter', ' ']) {
      it(`ID${id} ${outcome} focused ${JSON.stringify(value)}: latch, default-click suppression, no ACK canvas/timer tail`, t => {
        const document = dom(t), time = clock(), session = createMiniGame(id);
        session.dispatch({ type: 'confirm' });
        if (outcome === 'success') session.dispatch({ type: 'setDigits', digits: id === 4 ? [9, 3, 1] : [4, 8, 6] });
        session.dispatch({ type: 'confirm' });
        let exit = null, reads = 0;
        const handle = mountMiniGame(document.createElement('div'), { session, nativeKeyRender: true,
          now: time.now, scheduler: time.scheduler, timerRemainingMs() { reads += 1; return 100000; },
          onExit(result, receipt) { exit = { result, receipt }; },
        });
        try {
          const canvas = handle.currentCanvas(), writes = canvas.writes, timerReads = reads, before = session.snapshot();
          assert.ok(writes > 0 && reads > 0);
          const pressed = document.emit('keydown', key(value, { target: document.createElement('button') }));
          assert.equal(pressed.prevented, true); assert.equal(pressed.stopped, true);
          assert.deepEqual(session.snapshot(), before); assert.equal(canvas.writes, writes); assert.equal(exit, null);
          time.frame(); assert.equal(exit.result.outcome, outcome);
          assert.equal(exit.receipt.kind, 'native-key-render-exit'); assert.equal(exit.receipt.boundary, 'scheduled-render');
          assert.equal(exit.receipt.controller, handle.controller); assert.equal(exit.receipt.session, session);
          assert.equal(exit.receipt.canvas, canvas); assert.equal(canvas.writes, writes); assert.equal(reads, timerReads);
          document.emit('keyup', key(value)); time.frame();
          assert.equal(canvas.writes, writes); assert.equal(time.pending(), 0);
        } finally { handle.destroy(); }
      });
    }

    it(`ID${id}: document any-target mapped keyup keeps an unconsumed key; pointer popups wait for Render`, t => {
      const document = dom(t), time = clock(); let exit = null;
      const handle = mountMiniGame(document.createElement('div'), { id, nativeKeyRender: true,
        now: time.now, scheduler: time.scheduler, onExit(result, receipt) { exit = { result, receipt }; },
      });
      try {
        const canvas = handle.currentCanvas(), introWrites = canvas.writes;
        canvas.emit('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
        assert.equal(handle.session.snapshot().popup, 0); assert.equal(canvas.writes, introWrites);
        time.frame(); assert.equal(handle.session.snapshot().popup, -1);
        document.emit('keydown', key('ArrowUp', { target: document.createElement('div') }));
        const unmapped = document.emit('keyup', key('z', { target: document.createElement('input') }));
        assert.notEqual(unmapped.stopped, true);
        assert.equal(handle.controller._pendingNativeKey?.key, 'ArrowUp');
        document.emit('keyup', key('ArrowLeft', { target: document.createElement('input') }));
        assert.equal(handle.controller._pendingNativeKey?.key, 'ArrowUp');
        time.frame();
        assert.deepEqual(handle.session.snapshot().digits, [1, 0, 0]);
        assert.equal(handle.controller._pendingNativeKey, null);
        handle.controller.confirm(); assert.equal(handle.session.snapshot().popup, 3);
        const writes = canvas.writes, resultPopup = handle.session.snapshot();
        canvas.emit('pointerdown', { pointerId: 2, clientX: 100, clientY: 100 });
        assert.deepEqual(handle.session.snapshot(), resultPopup); assert.equal(canvas.writes, writes); assert.equal(exit, null);
        time.frame();
        assert.equal(exit.result.outcome, 'failure'); assert.equal(exit.receipt.boundary, 'scheduled-render');
        assert.equal(exit.receipt.canvas, canvas); assert.equal(canvas.writes, writes); assert.equal(time.pending(), 0);
      } finally { handle.destroy(); }
    });
  }
});

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const modeExpressions = [...app.matchAll(/^\s+nativeKeyRender: (.+),\r?$/gm)];
assert.equal(modeExpressions.length, 1, 'one actual app mount policy owns opt-in');
const appMode = new Function('session', 'id', `return (${modeExpressions[0][1]});`);

describe('actual app keyboard scope and bound ID4/5 ACK surface reader', () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) for (let id = 0; id <= 6; id += 1) {
    it(`Pack${pack} ID${id}: exact host opt-in and retained legacy contract`, () => {
      const mode = appMode({ gamePack: { id: pack } }, id), expected = pack === 1 && [0, 2, 3, 4, 5, 6].includes(id);
      assert.equal(mode, expected);
      const h = harness(id, mode);
      try {
        assert.equal(h.controller.nativeKeyRender, expected);
        h.controller.routeKeyEvent(key('5'));
        assert.equal(h.session.snapshot().popup, expected ? 0 : -1);
        assert.equal(h.paints.length, expected ? 0 : 1);
      } finally { h.controller.destroy(); }
    });
  }

  function host(id) {
    const sourceBytes = Uint8ClampedArray.from({ length: 240 * 400 * 4 }, (_, i) => (i * 31 + id) & 255);
    const copied = new Uint8ClampedArray(sourceBytes.length), log = [];
    const source = { width: 240, height: 400, getContext: () => ({ getImageData() {
      log.push('read'); return { width: 240, height: 400, data: sourceBytes };
    } }) };
    const target = { width: 240, height: 400, getContext: () => ({ putImageData(pixels) {
      log.push('copy'); copied.set(pixels.data);
    } }) };
    const session = { wait: 'minigame', pendingRequest: { type: 'minigame', id } }, miniSession = { id };
    const controller = { nativeKeyRender: true }, owner = { mounted: true, sessionRef: session,
      token: 1, miniSession, id, failed: false, consumed: false };
    const mg = { id, session: miniSession, controller, timerPaintOwner: owner, view: { currentCanvas: () => source } };
    const context = vm.createContext({ session, mg, request: 1, gate: { isCurrent: value => value === context.request },
      canvas: target, renderer: { invalidate: () => log.push('invalidate') }, native565RasterCanvas: canvas => canvas });
    vm.runInContext(extractHostFunctions(app, ['miniExitDeliveryIsCurrent', 'retainMiniExitSurface']).source, context);
    const receipt = { kind: 'native-key-render-exit', controller, session: miniSession, canvas: source };
    return { context, receipt, owner, sourceBytes, copied, log };
  }

  for (const id of [4, 5]) {
    it(`ID${id}: actual host accepts the occurrence-bound receipt and copies all 384000 existing bytes`, () => {
      const h = host(id);
      assert.equal(h.context.retainMiniExitSurface({ owner: h.owner, receipt: h.receipt }), true);
      assert.deepEqual(h.copied, h.sourceBytes); assert.deepEqual(h.log, ['read', 'invalidate', 'copy']);
    });
    for (const [name, change] of [
      ['controller', h => { h.receipt.controller = {}; }],
      ['session', h => { h.receipt.session = {}; }],
      ['canvas', h => { h.receipt.canvas = {}; }],
      ['kind', h => { h.receipt.kind = 'unbound'; }],
      ['disabled mode', h => { h.context.mg.controller.nativeKeyRender = false; }],
    ]) it(`ID${id}: wrong ${name} is rejected before reading or copying`, () => {
      const h = host(id); change(h);
      assert.throws(() => h.context.retainMiniExitSurface({ owner: h.owner, receipt: h.receipt }), /소유권/);
      assert.deepEqual(h.log, []); assert.ok(h.copied.every(value => value === 0));
    });
    it(`ID${id}: an old mount token cannot deliver the same-looking receipt`, () => {
      const h = host(id); h.context.request = 2;
      assert.equal(h.context.retainMiniExitSurface({ owner: h.owner, receipt: h.receipt }), false);
      assert.deepEqual(h.log, []);
    });
  }
});
