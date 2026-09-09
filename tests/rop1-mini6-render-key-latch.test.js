/** Original ID6 KeyPressed -> KeyProc inside Render, including ACK's no-paint tail. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMiniGame, createMiniGameController } from '../src/minigames/index.js';
import { mountMiniGame } from '../src/minigames/view.js';

function schedulerClock() {
  let time = 0, id = 0;
  const jobs = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(fn) { jobs.set(++id, fn); return id; },
      cancelFrame(key) { jobs.delete(key); },
    },
    pending: () => jobs.size,
    frame(dt = 55) {
      time += dt;
      const due = [...jobs.values()];
      jobs.clear();
      for (const fn of due) fn(time);
    },
  };
}

function harness({ id = 6, nativeKeyRender = true, session = createMiniGame(id) } = {}) {
  const clock = schedulerClock(), paints = [], pauses = [], effects = [], exits = [], order = [];
  const tick = session.tick.bind(session), didRender = session.didRender.bind(session), dispatch = session.dispatch.bind(session);
  session.tick = (...args) => { order.push('tick'); return tick(...args); };
  session.didRender = (...args) => { order.push('didRender'); return didRender(...args); };
  session.dispatch = (...args) => { order.push('dispatch'); return dispatch(...args); };
  const ctl = createMiniGameController(session, {
    now: clock.now, scheduler: clock.scheduler, nativeKeyRender,
    onFrame() { order.push('frame'); },
    onPaint(snap, context) { order.push('paint'); paints.push({ snap, context }); },
    onTimerPause(value) { order.push('timer'); pauses.push(value); },
    onEffects(values) { order.push('effects'); effects.push(...values); },
    onExit(result, receipt) { order.push('exit'); exits.push({ result, receipt }); },
  });
  return { clock, session, ctl, paints, pauses, effects, exits, order };
}

const key = (value, extra = {}) => ({ key: value, code: /^\d$/.test(value) ? `Digit${value}` : value, ...extra });
// The stored native trace uses phone '2'=up. Its browser adapter is ArrowUp;
// browser digit2 retains the explicitly configured PC keypad/down convention.
const nativeKey = (code) => key(code === 50 ? 'ArrowUp' : code === 54 ? 'ArrowRight' : '5');
const projection = (session) => {
  const snap = session.snapshot();
  return { popup: snap.popup, digits: snap.digits, selectedDigit: snap.selectedDigit,
    outcome: snap.result?.outcome ?? null, resultTaken: snap.resultTaken };
};

describe('Pack1 ID6 native render key latch', () => {
  const attempts = [
    { name: 'wrong', inputs: [53, 53, 53], expected: [
      [-1, [0, 0, 0], 0, null], [3, [0, 0, 0], 0, null], [3, [0, 0, 0], 0, 'failure'],
    ] },
    { name: 'success', inputs: [53, 50, 50, 50, 50, 54, 50, 54, 50, 50, 50, 50, 50, 53, 53], expected: [
      [-1, [0, 0, 0], 0, null], [-1, [1, 0, 0], 0, null], [-1, [2, 0, 0], 0, null],
      [-1, [3, 0, 0], 0, null], [-1, [4, 0, 0], 0, null], [-1, [4, 0, 0], 1, null],
      [-1, [4, 1, 0], 1, null], [-1, [4, 1, 0], 2, null], [-1, [4, 1, 1], 2, null],
      [-1, [4, 1, 2], 2, null], [-1, [4, 1, 3], 2, null], [-1, [4, 1, 4], 2, null],
      [-1, [4, 1, 5], 2, null], [2, [4, 1, 5], 2, null], [2, [4, 1, 5], 2, 'success'],
    ] },
  ];
  for (const attempt of attempts) {
    for (let target = 0; target < attempt.inputs.length; target += 1) {
      it(`${attempt.name} literal input${target}: before/pressed/held-render/released`, () => {
        const h = harness();
        try {
          h.clock.frame(0);
          for (let prior = 0; prior < target; prior += 1) {
            h.ctl.routeKeyEvent(nativeKey(attempt.inputs[prior]));
            h.clock.frame();
            h.ctl.routeKeyUp(nativeKey(attempt.inputs[prior]));
          }
          const before = h.session.snapshot(), paintCount = h.paints.length,
            effectsCount = h.effects.length, pausesCount = h.pauses.length, clockBefore = h.ctl.now();
          h.order.length = 0;
          const event = nativeKey(attempt.inputs[target]);
          assert.equal(h.ctl.routeKeyEvent(event).handled, true);
          assert.deepEqual(h.session.snapshot(), before, 'KeyPressed stores only a key');
          assert.equal(h.paints.length, paintCount);
          assert.equal(h.effects.length, effectsCount);
          assert.equal(h.pauses.length, pausesCount);
          assert.equal(h.ctl.now(), clockBefore);
          assert.deepEqual(h.order, [], 'no mini Process or render at pressed/held outer Process');
          h.clock.frame();
          const [popup, digits, selectedDigit, outcome] = attempt.expected[target];
          assert.deepEqual(projection(h.session), { popup, digits, selectedDigit, outcome, resultTaken: outcome !== null });
          if (outcome === null) {
            assert.equal(h.paints.length, paintCount + 1);
            assert.ok(h.order.indexOf('dispatch') < h.order.indexOf('tick'));
            assert.ok(h.order.indexOf('tick') < h.order.indexOf('paint'));
            assert.ok(h.order.indexOf('paint') < h.order.indexOf('didRender'));
            assert.equal(h.paints.at(-1).context.advance, true);
            assert.equal(h.clock.pending(), 1, 'same render owner schedules the next frame');
          } else {
            assert.equal(h.paints.length, paintCount, 'ACK retains the completed result popup surface');
            assert.ok(!h.order.includes('tick') && !h.order.includes('paint') && !h.order.includes('didRender'));
            assert.equal(h.exits.length, 1);
            assert.equal(h.exits[0].receipt.kind, 'native-key-render-exit');
            assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
            assert.equal(h.exits[0].receipt.session, h.session);
            assert.equal(h.exits[0].receipt.controller, h.ctl);
            assert.equal(h.clock.pending(), 0);
          }
          const rendered = h.session.snapshot(), renderCount = h.paints.length;
          h.ctl.routeKeyUp(event);
          assert.deepEqual(h.session.snapshot(), rendered, 'KeyReleased changes only the latch');
          assert.equal(h.paints.length, renderCount);
        } finally { h.ctl.destroy(); }
      });
    }
  }

  it('first key wins, ignores repeats, and an ignored popup key persists until the latched key is released', () => {
    const h = harness();
    try {
      h.ctl.routeKeyEvent(key('ArrowUp'));
      h.ctl.routeKeyEvent(key('5'));
      h.clock.frame();
      assert.equal(h.session.snapshot().popup, 0);
      h.ctl.routeKeyEvent(key('Enter', { repeat: true }));
      h.clock.frame();
      assert.equal(h.session.snapshot().popup, 0);
      assert.equal(h.ctl.routeKeyUp(key('z')), false);
      assert.notEqual(h.ctl._pendingNativeKey, null);
      // Approved ROP1-B130 (S14-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears every key; ArrowRight keeps ArrowUp. Release ArrowUp before Enter.
      assert.equal(h.ctl.routeKeyUp(key('ArrowRight')), true);
      assert.equal(h.ctl._pendingNativeKey?.key, 'ArrowUp');
      assert.equal(h.ctl.routeKeyUp(key('ArrowUp')), true);
      assert.equal(h.ctl._pendingNativeKey, null);
      h.ctl.routeKeyEvent(key('Enter'));
      h.clock.frame();
      assert.equal(h.session.snapshot().popup, -1);
      h.ctl.routeKeyEvent(key('ArrowUp'));
      h.ctl.routeKeyEvent(key('ArrowUp', { repeat: true }));
      h.ctl.routeKeyEvent(key('ArrowRight'));
      h.clock.frame();
      assert.deepEqual(h.session.snapshot().digits, [1, 0, 0]);
      assert.equal(h.session.snapshot().selectedDigit, 0);
      h.clock.frame();
      assert.deepEqual(h.session.snapshot().digits, [1, 0, 0], 'consumed active key acts once while held');
    } finally { h.ctl.destroy(); }
  });

  // S14-08: MainActivity.dispatchKeyEvent DEX0x3d574 pc0x19 filters
  // unmapped UPs; MiniGame_KeyReleased0x53f5c clears any delivered key.
  it('an unconsumed instruction OK survives a mapped keyup and dismisses at Render', () => {
    for (const [released, cancels, popup] of [['5', true, -1], ['ArrowLeft', true, -1], ['0', true, -1], ['z', false, -1]]) {
      const h = harness();
      try {
        h.ctl.routeKeyEvent(key('5'));
        assert.equal(h.ctl.routeKeyUp(key(released)), cancels);
        h.clock.frame();
        assert.equal(h.session.snapshot().popup, popup);
      } finally { h.ctl.destroy(); }
    }
  });

  it('unused phone digits occupy the popup latch; unrelated browser keys and guards do not', () => {
    const h = harness();
    try {
      for (const event of [key('z'), key('5', { ctrlKey: true }), key('5', { altKey: true }),
        key('5', { metaKey: true }), key('5', { isComposing: true }), key('5', { target: { tagName: 'INPUT' } })]) {
        assert.equal(h.ctl.routeKeyEvent(event).handled, false);
        assert.equal(h.ctl._pendingNativeKey, null);
      }
      h.ctl.routeKeyEvent(key('0'));
      h.ctl.routeKeyEvent(key('Enter'));
      h.clock.frame();
      assert.equal(h.session.snapshot().popup, 0);
      h.ctl.routeKeyUp(key('0'));
      h.ctl.routeKeyEvent(key('5'));
      h.clock.frame();
      assert.equal(h.session.snapshot().popup, -1);
      h.ctl.routeKeyEvent(key('0'));
      h.clock.frame();
      assert.equal(h.ctl._pendingNativeKey, null, 'active KeyProc clears unsupported native digits');
    } finally { h.ctl.destroy(); }
  });

  it('stores normalized input, then derives its action from the render-time state', () => {
    const h = harness();
    try {
      h.ctl.confirm();
      const event = key('ArrowRight');
      h.ctl.routeKeyEvent(event);
      event.key = event.code = 'ArrowUp';
      h.session.dispatch({ type: 'selectDigit', index: 2 });
      h.clock.frame();
      assert.equal(h.session.snapshot().selectedDigit, 2, 'right applies to current column, not keydown column0');
      assert.deepEqual(h.session.snapshot().digits, [0, 0, 0], 'later event mutation cannot replace the stored key');
    } finally { h.ctl.destroy(); }
  });

  it('instruction key resumes the timer at the render head before mini Process and paint', () => {
    const h = harness();
    try {
      h.order.length = 0;
      h.ctl.routeKeyEvent(key('5'));
      h.clock.frame();
      assert.deepEqual(h.order, ['frame', 'dispatch', 'timer', 'tick', 'paint', 'didRender']);
      assert.deepEqual(h.pauses, [true, false]);
    } finally { h.ctl.destroy(); }
  });

  it('pause and destroy invalidate the pending key and stale scheduled callback', () => {
    const h = harness();
    h.ctl.routeKeyEvent(key('5'));
    h.ctl.pause();
    assert.equal(h.ctl._pendingNativeKey, null);
    assert.equal(h.ctl.routeKeyEvent(key('5')).handled, false);
    h.clock.frame();
    h.ctl.resume();
    h.clock.frame();
    assert.equal(h.session.snapshot().popup, 0);
    h.ctl.routeKeyEvent(key('5'));
    h.ctl.destroy();
    assert.equal(h.ctl._pendingNativeKey, null);
    h.clock.frame();
    assert.equal(h.session.snapshot().popup, 0);
  });

  for (const [id, mode] of [[6, false], [4, false], [5, false], [1, true]]) {
    it(`legacy immediate canary ID${id}, option${mode}`, () => {
      const h = harness({ id, nativeKeyRender: mode });
      try {
        assert.equal(h.ctl.nativeKeyRender, false);
        h.ctl.routeKeyEvent(key('5'));
        assert.equal(h.session.snapshot().popup, -1);
        assert.equal(h.paints.length, 1);
      } finally { h.ctl.destroy(); }
    });
  }

  it('semantic confirm stays immediate in the explicitly scoped adapter', () => {
    const h = harness();
    try {
      h.ctl.confirm();
      assert.equal(h.session.snapshot().popup, -1);
      assert.equal(h.paints.length, 1);
      assert.equal(h.ctl._pendingNativeKey, null);
    } finally { h.ctl.destroy(); }
  });

  for (const method of ['confirm', 'sync']) {
    it(`semantic ${method} ACK returns the native receipt before any new paint`, () => {
      const h = harness();
      try {
        h.ctl.confirm(); h.ctl.confirm();
        const paints = h.paints.length;
        h.order.length = 0;
        if (method === 'sync') h.session.dispatch({ type: 'confirm' });
        h.ctl[method]();
        assert.equal(h.paints.length, paints);
        assert.ok(!h.order.includes('paint') && !h.order.includes('tick') && !h.order.includes('didRender'));
        assert.equal(h.exits[0].result.outcome, 'failure');
        assert.equal(h.exits[0].receipt.boundary, 'semantic-action');
        assert.equal(h.exits[0].receipt.controller, h.ctl);
        assert.equal(h.clock.pending(), 0);
        h.ctl.sync();
        assert.equal(h.paints.length, paints, 'late sync cannot repaint a finished native ACK');
      } finally { h.ctl.destroy(); }
    });
  }

  it('timer expiry retains its separate completion path without a keyboard ACK receipt', () => {
    const h = harness();
    try {
      h.ctl.confirm();
      const before = h.paints.length;
      h.ctl.timeout();
      assert.equal(h.paints.length, before + 1);
      assert.equal(h.exits[0].result.outcome, 'timeout');
      assert.equal(h.exits[0].receipt, undefined);
    } finally { h.ctl.destroy(); }
  });
});

class ElementDouble {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.nodeType = 1;
    this.children = []; this.style = {}; this.listeners = []; this.attrs = new Map();
    this.textContent = ''; this.className = ''; this.disabled = false;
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

function installDom(t) {
  const oldDocument = globalThis.document, oldWindow = globalThis.window;
  const document = new ElementDouble('document');
  document.createElement = (tag) => {
    const element = new ElementDouble(tag);
    if (tag !== 'canvas') return element;
    element.width = 0; element.height = 0; element.writes = 0;
    const ctx = { canvas: element,
      fillRect() { element.writes += 1; }, clearRect() { element.writes += 1; },
      drawImage() { element.writes += 1; }, putImageData() { element.writes += 1; },
      fillText() { element.writes += 1; }, strokeRect() { element.writes += 1; },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      getImageData(x, y, w, h) { return this.createImageData(w, h); },
      measureText(text) { return { width: text.length * 8 }; }, save() {}, restore() {},
    };
    element.getContext = (kind) => kind === '2d' ? ctx : null;
    return element;
  };
  globalThis.document = document;
  globalThis.window = new ElementDouble('window');
  t.after(() => { globalThis.document = oldDocument; globalThis.window = oldWindow; });
  return document;
}

describe('mounted ID6 native ACK surface handoff', () => {
  for (const outcome of ['failure', 'success']) {
    it(`${outcome} ACK forwards the actual existing canvas with zero extra writes or timer reads`, (t) => {
      const doc = installDom(t), clock = schedulerClock(), container = doc.createElement('div');
      const session = createMiniGame(6);
      session.dispatch({ type: 'confirm' });
      if (outcome === 'success') session.dispatch({ type: 'setDigits', digits: [4, 1, 5] });
      session.dispatch({ type: 'confirm' });
      let timerReads = 0, exit = null;
      const handle = mountMiniGame(container, { session, nativeKeyRender: true, now: clock.now, scheduler: clock.scheduler,
        timerRemainingMs() { timerReads += 1; return 100000; },
        onExit(result, receipt) { exit = { result, receipt }; },
      });
      try {
        const canvas = handle.currentCanvas(), writes = canvas.writes, reads = timerReads;
        assert.equal(canvas.width, 240); assert.equal(canvas.height, 400);
        assert.ok(writes > 0 && reads > 0, 'mounted initial result popup actually used the canvas and timer');
        const before = session.snapshot();
        doc.emit('keydown', key('5', { target: doc.createElement('div') }));
        assert.deepEqual(session.snapshot(), before);
        assert.equal(canvas.writes, writes);
        assert.equal(exit, null);
        clock.frame();
        assert.equal(exit.result.outcome, outcome);
        assert.equal(exit.receipt.kind, 'native-key-render-exit');
        assert.equal(exit.receipt.boundary, 'scheduled-render');
        assert.equal(exit.receipt.session, session);
        assert.equal(exit.receipt.controller, handle.controller);
        assert.equal(exit.receipt.canvas, canvas);
        assert.equal(canvas.writes, writes, 'controller and view skip every ACK paint');
        assert.equal(timerReads, reads, 'ACK skips the timer painter tail');
        doc.emit('keyup', key('5'));
        clock.frame();
        assert.equal(canvas.writes, writes);
        assert.equal(clock.pending(), 0);
      } finally { handle.destroy(); }
    });
  }

  it('document capture owns native keys outside the panel and mapped releases from any target cancel them', (t) => {
    const doc = installDom(t), clock = schedulerClock(), container = doc.createElement('div');
    const handle = mountMiniGame(container, { id: 6, nativeKeyRender: true, now: clock.now, scheduler: clock.scheduler });
    try {
      const press = doc.emit('keydown', key('5', { target: doc.createElement('div') }));
      assert.equal(press.prevented, true); assert.equal(press.stopped, true);
      const unmapped = doc.emit('keyup', key('z', { target: doc.createElement('input') }));
      assert.notEqual(unmapped.stopped, true);
      assert.notEqual(handle.controller._pendingNativeKey, null);
      doc.emit('keyup', key('ArrowLeft', { target: doc.createElement('input') }));
      assert.equal(handle.controller._pendingNativeKey?.key, '5');
      clock.frame();
      assert.equal(handle.session.snapshot().popup, -1);
      const canvas = handle.currentCanvas();
      handle.destroy();
      const writes = canvas.writes;
      doc.emit('keydown', key('ArrowUp'));
      clock.frame();
      assert.equal(canvas.writes, writes, 'aborted capture does not revive the former owner');
    } finally { handle.destroy(); }
  });

  for (const value of ['Enter', ' ']) {
    it(`focused-button ${JSON.stringify(value)} uses the latch and prevents default click`, (t) => {
      const doc = installDom(t), clock = schedulerClock(), container = doc.createElement('div');
      const handle = mountMiniGame(container, { id: 6, nativeKeyRender: true, now: clock.now, scheduler: clock.scheduler });
      try {
        const press = doc.emit('keydown', key(value, { target: doc.createElement('button') }));
        assert.equal(press.prevented, true);
        assert.equal(press.stopped, true);
        assert.equal(handle.session.snapshot().popup, 0);
        clock.frame();
        assert.equal(handle.session.snapshot().popup, -1);
      } finally { handle.destroy(); }
    });
  }

  it('actual pointer result confirmation hands off its existing canvas without an ACK repaint', (t) => {
    const doc = installDom(t), clock = schedulerClock(), container = doc.createElement('div');
    const session = createMiniGame(6); session.dispatch({ type: 'confirm' }); session.dispatch({ type: 'confirm' });
    let exit = null;
    const handle = mountMiniGame(container, { session, nativeKeyRender: true, now: clock.now, scheduler: clock.scheduler,
      onExit(result, receipt) { exit = { result, receipt }; },
    });
    try {
      const canvas = handle.currentCanvas(), writes = canvas.writes, before = session.snapshot();
      canvas.emit('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
      assert.deepEqual(session.snapshot(), before); assert.equal(canvas.writes, writes); assert.equal(exit, null);
      clock.frame();
      assert.equal(exit.result.outcome, 'failure');
      assert.equal(exit.receipt.boundary, 'scheduled-render');
      assert.equal(exit.receipt.canvas, canvas);
      assert.equal(canvas.writes, writes);
      assert.equal(clock.pending(), 0);
    } finally { handle.destroy(); }
  });
});
