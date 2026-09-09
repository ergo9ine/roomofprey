/**
 * Pack1 ID2 primary contract: KeyProc 0x5434c -> 0x548b0, ASCII1..9
 * selects cell0..8; native OK(-5), not ASCII5, invokes Puz_SucCheck.
 * PUZ_ARR at 0x6e654 supplies the literal initial board below.
 * Tests cover actual production controller/view ownership and independent
 * expected rules. They do not certify native raster or Android OS parity.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMiniGame, createMiniGameController } from '../src/minigames/index.js';
import { mountMiniGame } from '../src/minigames/view.js';

const INITIAL = [6, 0, 5, 1, 4, 2, 3, 7, 99];
const SOLVED = [0, 1, 2, 3, 4, 5, 6, 7, 99];
const SLIDE = { type: 'sound', id: 4, reason: 'slide' };
const key = (value, extra = {}) => ({ key: value, code: /^\d$/.test(value) ? `Digit${value}` : value, ...extra });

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

function harness({ board = null, active = true, id = 2, nativeKeyRender = true, nativeDryerInput = false } = {}) {
  const time = clock(), session = createMiniGame(id), paints = [], effects = [], exits = [], pauses = [], order = [];
  if (active) session.dispatch({ type: 'confirm' });
  if (board !== null) session.board = [...board]; // independent explicit fixture, not product-derived oracle
  session.drainEffects();
  for (const method of ['dispatch', 'tick', 'didRender']) {
    const original = session[method].bind(session);
    session[method] = (...args) => { order.push(method); return original(...args); };
  }
  const controller = createMiniGameController(session, {
    nativeKeyRender, nativeDryerInput, now: time.now, scheduler: time.scheduler,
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
  return [snapshot.popup, snapshot.board, snapshot.result?.outcome ?? null, snapshot.resultTaken];
};

// Each row is a literal independent native rule oracle. No product move,
// keypad decoder, adjacency helper, PUZ_INITIAL, or second execution produces
// an expected board. The center-blank fixture exercises all four neighbors.
const digitCases = [
  // S24-06: browser digits address the board by PC-numpad position
  // (7/8/9 top row): digits 1/2/3 and 7/8/9 swap cells vertically.
  { name: 'initial1-invalid', board: INITIAL, digit: '1', expected: INITIAL, sound: false },
  { name: 'initial2-cell7', board: INITIAL, digit: '2', expected: [6, 0, 5, 1, 4, 2, 3, 99, 7], sound: true },
  { name: 'initial3-invalid', board: INITIAL, digit: '3', expected: INITIAL, sound: false },
  { name: 'initial4-invalid', board: INITIAL, digit: '4', expected: INITIAL, sound: false },
  { name: 'initial5-cell4-not-OK', board: INITIAL, digit: '5', expected: INITIAL, sound: false },
  { name: 'initial6-cell5', board: INITIAL, digit: '6', expected: [6, 0, 5, 1, 4, 99, 3, 7, 2], sound: true },
  { name: 'initial7-invalid', board: INITIAL, digit: '7', expected: INITIAL, sound: false },
  { name: 'initial8-invalid', board: INITIAL, digit: '8', expected: INITIAL, sound: false },
  { name: 'initial9-blank', board: INITIAL, digit: '9', expected: INITIAL, sound: false },
  { name: 'center1-invalid', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '1', expected: [0, 1, 2, 3, 99, 5, 6, 7, 8], sound: false },
  { name: 'center2-cell7', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '2', expected: [0, 1, 2, 3, 7, 5, 6, 99, 8], sound: true },
  { name: 'center3-invalid', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '3', expected: [0, 1, 2, 3, 99, 5, 6, 7, 8], sound: false },
  { name: 'center4-cell3', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '4', expected: [0, 1, 2, 99, 3, 5, 6, 7, 8], sound: true },
  { name: 'center5-blank-not-OK', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '5', expected: [0, 1, 2, 3, 99, 5, 6, 7, 8], sound: false },
  { name: 'center6-cell5', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '6', expected: [0, 1, 2, 3, 5, 99, 6, 7, 8], sound: true },
  { name: 'center7-invalid', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '7', expected: [0, 1, 2, 3, 99, 5, 6, 7, 8], sound: false },
  { name: 'center8-cell1', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '8', expected: [0, 99, 2, 3, 1, 5, 6, 7, 8], sound: true },
  { name: 'center9-invalid', board: [0, 1, 2, 3, 99, 5, 6, 7, 8], digit: '9', expected: [0, 1, 2, 3, 99, 5, 6, 7, 8], sound: false },
];

describe('Pack1 ID2 independent native Render cell boundaries', () => {
  for (const row of digitCases) it(`${row.name}: before/pressed/held-render/released`, () => {
    const h = harness({ board: row.board });
    try {
      assert.equal(h.controller.nativeKeyRender, true); h.time.frame(0);
      const before = h.session.snapshot(), paints = h.paints.length, pauses = h.pauses.length, activeMs = h.controller.now();
      h.order.length = 0;
      assert.deepEqual(h.controller.routeKeyEvent(key(row.digit)), { handled: true, action: null, pending: true });
      assert.deepEqual(h.session.snapshot(), before); assert.deepEqual(h.order, []);
      assert.equal(h.paints.length, paints); assert.equal(h.effects.length, 0);
      assert.equal(h.pauses.length, pauses); assert.equal(h.controller.now(), activeMs);
      h.time.frame();
      assert.deepEqual(state(h.session), [-1, row.expected, null, false]);
      assert.deepEqual(h.effects, row.sound ? [SLIDE] : []);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.paints.length, paints + 1); assert.equal(h.paints.at(-1).context.advance, true);
      assert.ok(h.order.indexOf('dispatch') < h.order.indexOf('tick'));
      assert.ok(h.order.indexOf('tick') < h.order.indexOf('paint'));
      assert.ok(h.order.indexOf('paint') < h.order.indexOf('didRender'));
      const consumed = h.session.snapshot(), effectCount = h.effects.length;
      h.time.frame(); assert.deepEqual(h.session.snapshot(), consumed, 'hold without another keydown never repeats a cell swap');
      assert.equal(h.effects.length, effectCount);
      const writes = h.paints.length; h.controller.routeKeyUp(key('z'));
      assert.deepEqual(h.session.snapshot(), consumed); assert.equal(h.paints.length, writes);
    } finally { h.controller.destroy(); }
  });

  it('ASCII5 moves cell4 beside blank5 and never checks the answer', () => {
    const h = harness({ board: [0, 1, 2, 3, 4, 99, 6, 7, 5] });
    try {
      h.controller.routeKeyEvent(key('5')); assert.deepEqual(state(h.session), [-1, [0, 1, 2, 3, 4, 99, 6, 7, 5], null, false]);
      h.time.frame(); assert.deepEqual(state(h.session), [-1, [0, 1, 2, 3, 99, 4, 6, 7, 5], null, false]);
      assert.deepEqual(h.effects, [SLIDE]); h.time.frame();
      assert.deepEqual(h.session.snapshot().board, [0, 1, 2, 3, 99, 4, 6, 7, 5]);
      assert.equal(h.session.snapshot().popup, -1);
    } finally { h.controller.destroy(); }
  });

  it('wrong Enter checks at Render and opens popup3 with one failure sound', () => {
    const h = harness();
    try {
      assert.deepEqual(h.session.snapshot().board, INITIAL); h.controller.routeKeyEvent(key('Enter'));
      assert.equal(h.session.snapshot().popup, -1); assert.equal(h.effects.length, 0);
      h.time.frame(); assert.deepEqual(state(h.session), [3, INITIAL, null, false]);
      assert.deepEqual(h.effects, [{ type: 'sound', id: 0, reason: 'failure' }]);
      h.time.frame(); assert.deepEqual(state(h.session), [3, INITIAL, null, false]);
      assert.equal(h.effects.length, 1); h.controller.routeKeyUp(key('Enter'));
    } finally { h.controller.destroy(); }
  });

  it('cell9 completes the board without submitting; separate Enter opens popup2', () => {
    const h = harness({ board: [0, 1, 2, 3, 4, 5, 6, 99, 7] });
    try {
      // S24-06: cell 8 sits under digit 3 (3 = bottom-right).
      h.controller.routeKeyEvent(key('3')); assert.deepEqual(h.session.snapshot().board, [0, 1, 2, 3, 4, 5, 6, 99, 7]);
      h.time.frame(); assert.deepEqual(state(h.session), [-1, SOLVED, null, false]); assert.deepEqual(h.effects, [SLIDE]);
      h.time.frame(); assert.equal(h.session.snapshot().popup, -1);
      h.controller.routeKeyUp(key('3')); h.controller.routeKeyEvent(key('Enter'));
      assert.equal(h.session.snapshot().popup, -1); h.time.frame();
      assert.deepEqual(state(h.session), [2, SOLVED, null, false]);
      assert.deepEqual(h.effects, [SLIDE, { type: 'sound', id: 0, reason: 'success' }]);
      assert.equal(h.exits.length, 0, 'success popup requires its own acknowledgment');
    } finally { h.controller.destroy(); }
  });

  for (const value of ['5', 'Enter', ' ', 'Escape']) it(`instruction ${JSON.stringify(value)} only dismisses at Render; no same-key cell or submit`, () => {
    const h = harness({ active: false });
    try {
      h.order.length = 0; h.controller.routeKeyEvent(key(value));
      assert.deepEqual(state(h.session), [0, INITIAL, null, false]); assert.deepEqual(h.order, []);
      h.time.frame(); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]); assert.deepEqual(h.effects, []);
      assert.deepEqual(h.pauses, [true, false]);
      assert.deepEqual(h.order, ['frame', 'dispatch', 'timer', 'tick', 'paint', 'didRender']);
      h.time.frame(); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]);
    } finally { h.controller.destroy(); }
  });

  for (const value of ['0', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape']) it(`active ${value} is a one-shot no-op, not room exit`, () => {
    const h = harness();
    try {
      h.controller.routeKeyEvent(key(value)); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]);
      h.time.frame(); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]);
      assert.equal(h.controller._pendingNativeKey, null); assert.deepEqual(h.effects, []); assert.equal(h.exits.length, 0);
    } finally { h.controller.destroy(); }
  });

  // S14-08: dispatchKeyEvent DEX0x3d574 pc0x19 drops toWipiKey0x3d634
  // zero mappings; KeyReleased0x53f5c still clears any mapped release.
  for (const value of ['0', '1', '9', 'ArrowLeft']) it(`ignored popup first ${value} cannot be replaced by Enter until any mapped keyup`, () => {
    const h = harness({ active: false });
    try {
      h.controller.routeKeyEvent(key(value)); h.controller.routeKeyEvent(key('Enter'));
      h.time.frame(); assert.deepEqual(state(h.session), [0, INITIAL, null, false]);
      assert.notEqual(h.controller._pendingNativeKey, null);
      h.controller.routeKeyEvent(key('5', { repeat: true })); h.time.frame();
      assert.deepEqual(state(h.session), [0, INITIAL, null, false]);
      assert.equal(h.controller.routeKeyUp(key('z', { target: { tagName: 'INPUT' } })), false);
      assert.notEqual(h.controller._pendingNativeKey, null);
      // Approved ROP1-B130 (S14-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears every key; an unrelated release keeps the latched popup key. Release that key before Enter.
      assert.equal(h.controller.routeKeyUp(key('ArrowRight', { target: { tagName: 'INPUT' } })), true);
      assert.equal(h.controller._pendingNativeKey?.key, value);
      assert.equal(h.controller.routeKeyUp(key(value, { target: { tagName: 'INPUT' } })), true);
      assert.equal(h.controller._pendingNativeKey, null);
      h.controller.routeKeyEvent(key('Enter')); h.time.frame(); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]);
      assert.deepEqual(h.effects, []);
    } finally { h.controller.destroy(); }
  });

  it('invalid active first1 occupies the slot, ignores subsequent8, then clears', () => {
    const h = harness();
    try {
      h.controller.routeKeyEvent(key('1')); h.controller.routeKeyEvent(key('8')); h.time.frame();
      assert.deepEqual(state(h.session), [-1, INITIAL, null, false]); assert.deepEqual(h.effects, []);
      assert.equal(h.controller._pendingNativeKey, null);
      // S24-06: cell 7 sits under digit 2 (2 = bottom-middle).
      h.controller.routeKeyEvent(key('2')); h.time.frame();
      assert.deepEqual(state(h.session), [-1, [6, 0, 5, 1, 4, 2, 3, 99, 7], null, false]); assert.deepEqual(h.effects, [SLIDE]);
    } finally { h.controller.destroy(); }
  });

  it('an unconsumed valid8 survives a mapped keyup and slides once at Render', () => {
    const h = harness();
    try {
      h.time.frame(0); const paints = h.paints.length; h.order.length = 0;
      // S24-06: the sliding digit is 2 (bottom-middle = cell 7).
      h.controller.routeKeyEvent(key('2')); assert.equal(h.controller.routeKeyUp(key('Enter')), true);
      assert.equal(h.controller._pendingNativeKey?.key, '2');
      assert.deepEqual(h.order, []); assert.equal(h.paints.length, paints);
      h.time.frame();
      assert.deepEqual(state(h.session), [-1, [6, 0, 5, 1, 4, 2, 3, 99, 7], null, false]);
      assert.deepEqual(h.effects, [SLIDE]);
      assert.equal(h.controller._pendingNativeKey, null);
    } finally { h.controller.destroy(); }
  });

  it('guarded/unmapped events never take the first slot', () => {
    const h = harness();
    try {
      for (const event of [key('z'), key('8', { ctrlKey: true }), key('8', { altKey: true }), key('8', { metaKey: true }),
        key('8', { isComposing: true }), key('8', { target: { tagName: 'INPUT' } })]) {
        assert.equal(h.controller.routeKeyEvent(event).handled, false); assert.equal(h.controller._pendingNativeKey, null);
      }
      // S24-06: cell 7 sits under digit 2.
      h.controller.routeKeyEvent(key('2')); h.time.frame();
      assert.deepEqual(h.session.snapshot().board, [6, 0, 5, 1, 4, 2, 3, 99, 7]); assert.deepEqual(h.effects, [SLIDE]);
    } finally { h.controller.destroy(); }
  });

  it('normalized digit retains its keydown identity but uses the Render-time board', () => {
    const h = harness();
    try {
      // S24-06: the cell-8 digit is 3 (bottom-right).
      const event = key('3'); h.controller.routeKeyEvent(event); event.key = event.code = '1';
      h.session.board = [0, 1, 2, 3, 4, 5, 6, 99, 7]; h.time.frame();
      assert.deepEqual(state(h.session), [-1, SOLVED, null, false]); assert.deepEqual(h.effects, [SLIDE]);
    } finally { h.controller.destroy(); }
  });

  it('pause/destroy clears pending cells and does not apply them after resume', () => {
    const h = harness();
    try {
      h.controller.routeKeyEvent(key('8')); h.controller.pause(); assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.controller.routeKeyEvent(key('8')).handled, false); h.time.frame();
      h.controller.resume(); h.time.frame(); assert.deepEqual(state(h.session), [-1, INITIAL, null, false]);
      h.controller.routeKeyEvent(key('8')); h.controller.destroy(); h.time.frame();
      assert.deepEqual(state(h.session), [-1, INITIAL, null, false]); assert.deepEqual(h.effects, []); assert.equal(h.time.pending(), 0);
    } finally { h.controller.destroy(); }
  });
});

describe('ID2 popup ACK is finalized before Process/render/timer tail', () => {
  for (const outcome of ['success', 'failure']) for (const value of ['Enter', 'Escape', '5']) it(`${outcome} scheduled ${value}: retain the completed surface without mini tail`, () => {
    const h = harness({ board: outcome === 'success' ? SOLVED : INITIAL });
    try {
      h.controller.confirm(); const before = h.session.snapshot(), paints = h.paints.length, effects = h.effects.length, pauses = h.pauses.length;
      h.order.length = 0; h.controller.routeKeyEvent(key(value));
      assert.deepEqual(h.session.snapshot(), before); assert.deepEqual(h.order, []);
      h.time.frame(); assert.deepEqual(state(h.session), [outcome === 'success' ? 2 : 3, outcome === 'success' ? SOLVED : INITIAL, outcome, true]);
      assert.equal(h.paints.length, paints); assert.equal(h.effects.length, effects);
      assert.ok(!h.order.includes('tick') && !h.order.includes('paint') && !h.order.includes('didRender'));
      assert.ok(h.pauses.slice(pauses).every(value => value === true), 'only a final timer-pause notification is allowed');
      assert.equal(h.exits.length, 1); assert.equal(h.time.pending(), 0);
      assert.equal(h.exits[0].receipt.kind, 'native-key-render-exit');
      assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
      assert.equal(h.exits[0].receipt.session, h.session); assert.equal(h.exits[0].receipt.controller, h.controller);
      h.controller.routeKeyUp(key(value)); h.time.frame(); assert.equal(h.paints.length, paints); assert.equal(h.exits.length, 1);
    } finally { h.controller.destroy(); }
  });

  it('result-popup ignored first arrow remains latched, so CLR waits for any mapped keyup', () => {
    const h = harness();
    try {
      h.controller.confirm(); h.controller.routeKeyEvent(key('ArrowLeft')); h.controller.routeKeyEvent(key('Escape'));
      h.time.frame(); assert.equal(h.session.snapshot().popup, 3); assert.equal(h.exits.length, 0);
      assert.notEqual(h.controller._pendingNativeKey, null);
      assert.equal(h.controller.routeKeyUp(key('z')), false);
      assert.notEqual(h.controller._pendingNativeKey, null);
      // Approved ROP1-B130 (S14-01): an unrelated release keeps ArrowLeft. Release ArrowLeft before CLR can take the latch.
      assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
      assert.equal(h.controller._pendingNativeKey, null);
      h.controller.routeKeyEvent(key('Escape')); const paints = h.paints.length; h.time.frame();
      assert.equal(h.exits[0].result.outcome, 'failure'); assert.equal(h.paints.length, paints);
    } finally { h.controller.destroy(); }
  });

  for (const method of ['confirm', 'sync']) it(`semantic ${method} remains immediate but ACK skips redraw`, () => {
    const h = harness();
    try {
      h.controller.confirm(); const paints = h.paints.length; h.order.length = 0;
      if (method === 'sync') h.session.dispatch({ type: 'confirm' });
      h.controller[method](); assert.equal(h.exits[0].result.outcome, 'failure'); assert.equal(h.paints.length, paints);
      assert.equal(h.exits[0].receipt.boundary, 'semantic-action');
      assert.ok(!h.order.includes('tick') && !h.order.includes('paint') && !h.order.includes('didRender'));
      h.controller.sync(); assert.equal(h.paints.length, paints); assert.equal(h.time.pending(), 0);
    } finally { h.controller.destroy(); }
  });

  it('timeout remains a separate terminal path, not a fabricated popup ACK', () => {
    const h = harness();
    try {
      const paints = h.paints.length; h.controller.timeout();
      assert.equal(h.paints.length, paints + 1); assert.equal(h.exits[0].result.outcome, 'timeout'); assert.equal(h.exits[0].receipt, undefined);
    } finally { h.controller.destroy(); }
  });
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
    for (const listener of [...this.listeners]) if (listener.type === type && !listener.opts.signal?.aborted) listener.callback(event);
    if (!event.stopped && this.parentNode) this.parentNode.emit(type, event);
    return event;
  }
  click() { if (!this.disabled) this.emit('click'); }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width ?? 240, height: this.height ?? 400 }; }
}

function dom(t) {
  const before = { document: globalThis.document, window: globalThis.window }, document = new Element('document');
  document.createElement = tag => {
    const element = new Element(tag); if (tag !== 'canvas') return element;
    element.width = 0; element.height = 0; element.writes = 0;
    const context = { canvas: element,
      fillRect() { element.writes += 1; }, clearRect() { element.writes += 1; }, drawImage() { element.writes += 1; },
      putImageData() { element.writes += 1; }, fillText() { element.writes += 1; }, strokeRect() { element.writes += 1; },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      getImageData(x, y, w, h) { return this.createImageData(w, h); },
      measureText(text) { return { width: text.length * 8 }; }, save() {}, restore() {},
    };
    element.getContext = kind => kind === '2d' ? context : null; return element;
  };
  globalThis.document = document; globalThis.window = new Element('window');
  t.after(() => { globalThis.document = before.document; globalThis.window = before.window; }); return document;
}

describe('actual mounted ID2 focus and framebuffer ownership', () => {
  for (const outcome of ['success', 'failure']) for (const value of ['Enter', ' ']) it(`${outcome} focused ${JSON.stringify(value)}: suppress default activation and preserve the exact ACK canvas`, t => {
    const document = dom(t), time = clock(), session = createMiniGame(2);
    session.dispatch({ type: 'confirm' }); if (outcome === 'success') session.board = [...SOLVED]; session.dispatch({ type: 'confirm' });
    let exit = null, reads = 0;
    const handle = mountMiniGame(document.createElement('div'), { session, nativeKeyRender: true,
      now: time.now, scheduler: time.scheduler, timerRemainingMs() { reads += 1; return 100000; },
      onExit(result, receipt) { exit = { result, receipt }; },
    });
    try {
      const canvas = handle.currentCanvas(), writes = canvas.writes, timerReads = reads, before = session.snapshot();
      assert.equal(canvas.tagName, 'CANVAS'); assert.equal(canvas.width, 240); assert.equal(canvas.height, 400);
      assert.ok(writes > 0 && reads > 0);
      const pressed = document.emit('keydown', key(value, { target: document.createElement('button') }));
      assert.equal(pressed.prevented, true); assert.equal(pressed.stopped, true);
      assert.deepEqual(session.snapshot(), before); assert.equal(canvas.writes, writes); assert.equal(exit, null);
      time.frame(); assert.equal(exit.result.outcome, outcome); assert.equal(exit.receipt.kind, 'native-key-render-exit');
      assert.equal(exit.receipt.boundary, 'scheduled-render'); assert.equal(exit.receipt.session, session);
      assert.equal(exit.receipt.controller, handle.controller); assert.equal(exit.receipt.canvas, canvas);
      assert.equal(handle.currentCanvas(), canvas); assert.equal(canvas.writes, writes); assert.equal(reads, timerReads);
      document.emit('keyup', key(value)); time.frame();
      assert.equal(canvas.writes, writes); assert.equal(reads, timerReads); assert.equal(time.pending(), 0);
    } finally { handle.destroy(); }
  });

  it('focused instruction Enter consumes only the popup, never the active puzzle', t => {
    const document = dom(t), time = clock(), handle = mountMiniGame(document.createElement('div'), {
      id: 2, nativeKeyRender: true, now: time.now, scheduler: time.scheduler,
    });
    try {
      const canvas = handle.currentCanvas(), writes = canvas.writes;
      const pressed = document.emit('keydown', key('Enter', { target: document.createElement('button') }));
      assert.equal(pressed.prevented, true); assert.equal(pressed.stopped, true);
      assert.deepEqual(state(handle.session), [0, INITIAL, null, false]); assert.equal(canvas.writes, writes);
      time.frame(); assert.deepEqual(state(handle.session), [-1, INITIAL, null, false]);
      time.frame(); assert.deepEqual(state(handle.session), [-1, INITIAL, null, false]);
    } finally { handle.destroy(); }
  });

  it('document any-target mapped keyup keeps an unconsumed key; pointer popup actions wait for Render', t => {
    const document = dom(t), time = clock(); let exit = null;
    const handle = mountMiniGame(document.createElement('div'), { id: 2, nativeKeyRender: true,
      now: time.now, scheduler: time.scheduler, onExit(result, receipt) { exit = { result, receipt }; },
    });
    try {
      const canvas = handle.currentCanvas(), introWrites = canvas.writes;
      canvas.emit('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
      assert.deepEqual(state(handle.session), [0, INITIAL, null, false]); assert.equal(canvas.writes, introWrites);
      time.frame();
      assert.deepEqual(state(handle.session), [-1, INITIAL, null, false]);
      // S24-06: the sliding digit is 2 (bottom-middle = cell 7).
      document.emit('keydown', key('2', { target: document.createElement('div') }));
      const unmapped = document.emit('keyup', key('z', { target: document.createElement('input') }));
      assert.notEqual(unmapped.stopped, true);
      assert.equal(handle.controller._pendingNativeKey?.key, '2');
      document.emit('keyup', key('ArrowLeft', { target: document.createElement('input') }));
      assert.equal(handle.controller._pendingNativeKey?.key, '2');
      time.frame();
      assert.deepEqual(state(handle.session), [-1, [6, 0, 5, 1, 4, 2, 3, 99, 7], null, false]);
      handle.controller.confirm(); assert.equal(handle.session.snapshot().popup, 3); const writes = canvas.writes;
      canvas.emit('pointerdown', { pointerId: 2, clientX: 100, clientY: 100 });
      assert.equal(exit, null); assert.equal(handle.session.snapshot().popup, 3); assert.equal(canvas.writes, writes);
      time.frame();
      assert.equal(exit.result.outcome, 'failure'); assert.equal(exit.receipt.boundary, 'scheduled-render');
      assert.equal(exit.receipt.canvas, canvas); assert.equal(canvas.writes, writes); assert.equal(time.pending(), 0);
    } finally { handle.destroy(); }
  });
});

describe('actual app Pack1 ID2 policy and explicit ID1/3 legacy/native boundaries', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const policies = [...app.matchAll(/^\s+nativeKeyRender: (.+),\r?$/gm)];
  for (const pack of [1, 2, 3, 4, 5, 6]) it(`Pack${pack} ID2 actual host policy`, () => {
    assert.equal(policies.length, 1, 'one actual mount owns the native mode policy');
    const mode = new Function('session', 'id', `return (${policies[0][1]});`)({ gamePack: { id: pack } }, 2);
    assert.equal(mode, pack === 1);
    const h = harness({ active: false, nativeKeyRender: mode });
    try {
      assert.equal(h.controller.nativeKeyRender, pack === 1); h.controller.routeKeyEvent(key('5'));
      assert.deepEqual(state(h.session), [pack === 1 ? 0 : -1, INITIAL, null, false]);
      assert.equal(h.paints.length, pack === 1 ? 0 : 1);
    } finally { h.controller.destroy(); }
  });

  for (const option of [true, false]) it(`ID1 nativeKeyRender=${option}, nativeDryerInput=false: legacy adapter remains immediate`, () => {
    const h = harness({ id: 1, active: false, nativeKeyRender: option, nativeDryerInput: false });
    try {
      assert.equal(h.controller.nativeKeyRender, false); assert.equal(h.controller.nativeDryerInput, false);
      h.controller.routeKeyEvent(key('5'));
      assert.equal(h.session.snapshot().popup, -1); assert.equal(h.paints.length, 1);
    } finally { h.controller.destroy(); }
  });

  it('ID3 opt-in=false: legacy adapter remains immediate', () => {
    const h = harness({ id: 3, active: false, nativeKeyRender: false });
    try {
      assert.equal(h.controller.nativeKeyRender, false); h.controller.routeKeyEvent(key('5'));
      assert.equal(h.session.snapshot().popup, -1); assert.equal(h.paints.length, 1);
    } finally { h.controller.destroy(); }
  });

  it('ID3 opt-in=true: callback preserves the surface and the next Render consumes the popup key', () => {
    const h = harness({ id: 3, active: false, nativeKeyRender: true });
    try {
      assert.equal(h.controller.nativeKeyRender, true);
      const before = h.session.snapshot(); h.order.length = 0;
      assert.deepEqual(h.controller.routeKeyEvent(key('5')), { handled: true, action: null, pending: true });
      assert.deepEqual(h.session.snapshot(), before); assert.equal(h.paints.length, 0); assert.deepEqual(h.order, []);
      h.time.frame();
      assert.equal(h.session.snapshot().popup, -1); assert.equal(h.paints.length, 1);
      assert.equal(h.paints[0].context.advance, true);
      assert.ok(h.order.indexOf('dispatch') < h.order.indexOf('tick'));
      assert.ok(h.order.indexOf('tick') < h.order.indexOf('paint'));
      assert.ok(h.order.indexOf('paint') < h.order.indexOf('didRender'));
    } finally { h.controller.destroy(); }
  });
});
