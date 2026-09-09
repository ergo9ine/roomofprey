/**
 * ID3 callback/Render boundaries independently observed in original ARM:
 * scratch/rop1-audit-results/id3-560c231-20261003-v1/*-native.json
 * travel SHA594ba636314797c1c505f119cf73477579d57afbb74b3fcc1622f7bc410186f1;
 * CLR SHA47122a37367b672b4eedcfab026d292ce5140484d8c2c64285e461dd79aaef21.
 * Additional original holds in scratch/id3-held-speed-20261003-v1 show
 * x68 at495ms, x65 at550ms and x53 at770ms, then stop on any mapped keyup.
 * Literal state oracles below include that speed rule's strict boundary.
 * These DOM/controller regressions do not claim physical/browser pixels,
 * pointer equivalence or fresh-story reachability. Duplicate-key timestamp
 * admission below is the existing adapter contract, not a new native trace.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { mountMiniGame } from '../src/minigames/view.js';

const LIMITS = [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }];
const key = (value, extra = {}) => ({ key: value,
  code: /^\d$/.test(value) ? `Digit${value}` : value, ...extra });
function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return { now: () => time,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(id) { pending.delete(id); } },
    pending: () => pending.size,
    advance(dt) { time += dt; },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear();
      for (const fn of due) fn(time); },
  };
}
function harness(nativeKeyRender = true) {
  const time = clock(), session = new MiniGameSession({ id: 3, slateLimits: LIMITS });
  const paints = [], exits = [], order = [];
  for (const method of ['dispatch', 'tick', 'didRender']) {
    const original = session[method].bind(session);
    session[method] = (...args) => { order.push(method); return original(...args); };
  }
  const controller = createMiniGameController(session, { nativeKeyRender,
    now: time.now, scheduler: time.scheduler,
    onFrame() { order.push('frame'); },
    onPaint(snapshot, context) { order.push('paint'); paints.push({ snapshot, context }); },
    onExit(result, receipt) { order.push('exit'); exits.push({ result, receipt }); },
  });
  time.frame(0); // A real initial scheduled paint, not an input dispatch.
  return { time, session, controller, paints, exits, order };
}
function ack(h) {
  h.controller.routeKeyEvent(key('5')); h.time.frame(); h.controller.routeKeyUp(key('5'));
  assert.equal(h.session.snapshot().popup, -1);
}

describe('Pack1 ID3 native scheduled key/return contract', () => {
  it('intro ACK changes neither state nor paints until Render; no fake verdict follows OK', () => {
    const h = harness();
    try {
      const before = h.session.snapshot(), paints = h.paints.length; h.order.length = 0;
      assert.deepEqual(h.controller.routeKeyEvent(key('5')), { handled: true, action: null, pending: true });
      assert.deepEqual(h.session.snapshot(), before); assert.equal(h.paints.length, paints);
      assert.deepEqual(h.order, []); h.time.frame();
      assert.equal(h.session.snapshot().popup, -1); assert.equal(h.paints.length, paints + 1);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.ok(h.order.indexOf('dispatch') < h.order.indexOf('tick'));
      assert.ok(h.order.indexOf('tick') < h.order.indexOf('paint'));
      h.controller.routeKeyUp(key('5'));
      for (const value of ['Enter', '5']) {
        const state = h.session.snapshot(); h.controller.routeKeyEvent(key(value));
        assert.deepEqual(h.session.snapshot(), state); h.time.frame();
        assert.deepEqual(h.session.snapshot(), state);
        assert.equal(h.session.peekResult(), null); assert.equal(h.exits.length, 0);
        assert.equal(h.controller._pendingNativeKey, null); h.controller.routeKeyUp(key(value));
      }
    } finally { h.controller.destroy(); }
  });

  it('0/#/* and their keypad aliases select exactly once at Render, not callback', () => {
    const h = harness();
    try {
      ack(h);
      for (const [event, layer] of [[key('0'), 1], [key('#'), 2], [key('*'), 0],
        [key('', { code: 'NumpadSubtract' }), 2], [key('', { code: 'NumpadMultiply' }), 0]]) {
        const before = h.session.snapshot(), paints = h.paints.length;
        h.controller.routeKeyEvent(event);
        assert.deepEqual(h.session.snapshot(), before); assert.equal(h.paints.length, paints);
        h.time.frame(); assert.equal(h.session.snapshot().selectedLayer, layer);
        assert.deepEqual(h.session.snapshot().positions, LIMITS);
        assert.equal(h.controller._pendingNativeKey, null);
        const dispatches = h.order.filter(v => v === 'dispatch').length;
        h.time.frame(); assert.equal(h.order.filter(v => v === 'dispatch').length, dispatches);
        h.controller.routeKeyUp(event);
      }
    } finally { h.controller.destroy(); }
  });

  // S14-08: MainActivity.dispatchKeyEvent (DEX 0x3d574 pc0x15..0x19)
  // drops keys mapped to0 by toWipiKey (0x3d634 pc0x0a). Delivered UPs
  // clear key/time in MiniGame_KeyReleased 0x53f5c..0x53f60; otherwise
  // MiniGame_KeyProc 0x54c7c..0x54c9c retains the held direction.
  it('one held left event moves across eight Renders and an unmapped UP; a mapped UP stops it', () => {
    const h = harness();
    try {
      ack(h); h.controller.routeKeyEvent(key('0')); h.time.frame(); h.controller.routeKeyUp(key('0'));
      const event = key('ArrowLeft'), before = h.session.snapshot(), paints = h.paints.length;
      h.controller.routeKeyEvent(event); event.key = event.code = 'ArrowRight';
      assert.deepEqual(h.session.snapshot(), before); assert.equal(h.paints.length, paints);
      const pending = h.controller._pendingNativeKey, pressedAt = h.controller._nativeSlatePressedAt;
      assert.equal(h.controller.routeKeyUp(key('a')), false);
      assert.equal(h.controller._pendingNativeKey, pending);
      assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
      for (const x of [68, 67, 66, 65, 64, 63, 62, 61]) {
        h.time.frame(); assert.deepEqual(h.session.snapshot().positions,
          [{ x: 77, y: 103 }, { x, y: 95 }, { x: 23, y: 49 }]);
        assert.equal(h.controller._pendingNativeKey.key, 'ArrowLeft');
      }
      assert.equal(h.paints.length, paints + 8);
      const released = h.session.snapshot();
      // Approved ROP1-B130 (S14-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears every key; ArrowRight does not stop a held ArrowLeft. Release ArrowLeft before the stop check.
      assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      assert.notEqual(h.controller._nativeSlatePressedAt, null);
      assert.deepEqual(h.session.snapshot(), released); assert.equal(h.paints.length, paints + 8);
      assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.controller._nativeSlatePressedAt, null);
      h.time.frame(); h.time.frame(); assert.deepEqual(h.session.snapshot(), released);
    } finally { h.controller.destroy(); }
  });

  it('active CLR returns at scheduled Render without Process, repaint, or fictitious result popup', () => {
    const h = harness();
    try {
      ack(h); const before = h.session.snapshot(), paints = h.paints.length;
      h.order.length = 0; h.controller.routeKeyEvent(key('Escape'));
      assert.deepEqual(h.session.snapshot(), before); assert.equal(h.exits.length, 0);
      assert.equal(h.paints.length, paints); assert.deepEqual(h.order, []);
      h.time.frame(); assert.equal(h.exits.length, 1);
      assert.equal(h.exits[0].result.outcome, 'return');
      assert.equal(h.exits[0].result.successFlag, null); assert.equal(h.session.snapshot().popup, -1);
      assert.equal(h.exits[0].receipt.kind, 'native-key-render-exit');
      assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
      assert.equal(h.exits[0].receipt.session, h.session);
      assert.equal(h.exits[0].receipt.controller, h.controller);
      assert.equal(h.controller._nativeSlatePressedAt, null);
      assert.equal(h.paints.length, paints); assert.equal(h.time.pending(), 0);
      assert.ok(!h.order.includes('tick') && !h.order.includes('paint') && !h.order.includes('didRender'));
      h.controller.sync(); h.time.frame(); assert.equal(h.paints.length, paints);
      assert.equal(h.exits.length, 1);
    } finally { h.controller.destroy(); }
  });

  // MiniGame_HideNotify 0x53b50..0x53b8c stops sound and writes only the
  // ID4..6 lock direction; MainFrame_HideNotify 0x4e294..0x4e2dc and
  // ShowNotify 0x4e234..0x4e280 stop/restart the timer and sound. None of
  // them clears the ID3 key latch written by MiniGame_KeyPressed
  // 0x53ff0..0x5403c. MiniGame_Render 0x54dbc runs MiniGame_KeyProc
  // 0x542ac before Process, and its ID3 table (0x54464..0x54594) maps
  // 48 -> layer1 (0x54bc0), 35 -> layer2 (0x54c38), 42 -> layer0
  // (0x54b88) and CLR -16 -> exit (0x54c20). Only a delivered key-up
  // clears it (MiniGame_KeyReleased 0x53f20..0x53f60).
  it('app Hide keeps a latched layer selector; KeyProc applies it at the first resumed Render', () => {
    const h = harness();
    try {
      ack(h);
      for (const [event, layer] of [[key('0'), 1], [key('#'), 2], [key('*'), 0]]) {
        const before = h.session.snapshot().selectedLayer;
        h.controller.routeKeyEvent(event);
        const held = h.controller._pendingNativeKey, pressedAt = h.controller._nativeSlatePressedAt;
        h.controller.setActive(false, { appNotification: true });
        h.time.advance(3300);
        assert.equal(h.controller._pendingNativeKey, held, `${event.key} latch survives Hide`);
        assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
        assert.equal(h.session.snapshot().selectedLayer, before, 'Hide itself applies nothing');
        h.controller.setActive(true, { appNotification: true });
        assert.equal(h.session.snapshot().selectedLayer, before, 'Show alone applies nothing');
        h.time.frame();
        assert.equal(h.session.snapshot().selectedLayer, layer,
          `${event.key} applies on the first resumed Render`);
        assert.equal(h.controller._pendingNativeKey, null);
        assert.equal(h.controller._nativeSlatePressedAt, null);
        assert.equal(h.exits.length, 0);
      }
    } finally { h.controller.destroy(); }
  });

  it('app Hide keeps a latched CLR; the first resumed Render returns without a fresh press', () => {
    const h = harness();
    try {
      ack(h);
      h.controller.routeKeyEvent(key('Escape'));
      assert.equal(h.exits.length, 0);
      h.controller.setActive(false, { appNotification: true });
      h.time.advance(3300);
      assert.equal(h.controller._pendingNativeKey?.key, 'Escape');
      h.controller.setActive(true, { appNotification: true });
      h.time.frame();
      assert.equal(h.exits.length, 1);
      assert.equal(h.exits[0].result.outcome, 'return');
      assert.equal(h.controller._pendingNativeKey, null);
    } finally { h.controller.destroy(); }
  });

  it('a delivered UP clears the app-retained selector before the first resumed Render', () => {
    const h = harness();
    try {
      ack(h); h.controller.routeKeyEvent(key('0')); h.time.frame(); h.controller.routeKeyUp(key('0'));
      h.controller.routeKeyEvent(key('*'));
      h.controller.setActive(false, { appNotification: true });
      h.time.advance(3300);
      h.controller.setActive(true, { appNotification: true });
      assert.equal(h.controller.routeKeyUp(key('*')), true,
        'a mapped key-up reports the latch without clearing an unconsumed key');
      assert.equal(h.controller._pendingNativeKey?.key, '*');
      h.time.frame();
      assert.equal(h.session.snapshot().selectedLayer, 0, 'the unconsumed selector reaches KeyProc once');
      assert.equal(h.controller._pendingNativeKey, null);
    } finally { h.controller.destroy(); }
  });

  it('an unused phone key keeps the ID3 latch and its slot across app Hide', () => {
    const h = harness();
    try {
      ack(h);
      h.controller.routeKeyEvent(key('1'));
      const unused = h.controller._pendingNativeKey, pressedAt = h.controller._nativeSlatePressedAt;
      h.controller.setActive(false, { appNotification: true });
      h.time.advance(3300);
      assert.equal(h.controller._pendingNativeKey, unused, 'the default KeyProc entry still owns the slot');
      assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
      h.controller.setActive(true, { appNotification: true });
      h.time.frame();
      assert.equal(h.controller._pendingNativeKey, null, 'the first resumed Render consumes it once');
      assert.equal(h.session.snapshot().selectedLayer, 0);
      h.controller.routeKeyEvent(key('0')); h.time.frame();
      assert.equal(h.session.snapshot().selectedLayer, 1);
    } finally { h.controller.destroy(); }
  });

  it('an unconsumed instruction OK survives a mapped keyup; pause cancels a held direction', () => {
    const h = harness();
    try {
      h.controller.routeKeyEvent(key('5')); const pending = h.controller._pendingNativeKey;
      assert.equal(pending.key, '5');
      assert.equal(h.controller.routeKeyUp(key('a')), false);
      assert.equal(h.controller._pendingNativeKey, pending);
      assert.equal(h.session.snapshot().popup, 0);
      assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
      assert.equal(h.controller._pendingNativeKey, pending);
      h.time.frame();
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.controller._nativeSlatePressedAt, null);
      assert.equal(h.session.snapshot().popup, -1);
      h.controller.routeKeyUp(key('5'));
      h.controller.routeKeyEvent(key('ArrowLeft')); h.controller.pause();
      assert.equal(h.controller._pendingNativeKey, null); h.controller.resume(); h.time.frame();
      assert.equal(h.controller._nativeSlatePressedAt, null);
      assert.deepEqual(h.session.snapshot().positions, LIMITS);
      for (const event of [key('z'), key('5', { ctrlKey: true }), key('5', { isComposing: true }),
        key('5', { target: { tagName: 'INPUT' } })]) {
        assert.equal(h.controller.routeKeyEvent(event).handled, false);
        assert.equal(h.controller._pendingNativeKey, null);
      }
    } finally { h.controller.destroy(); }
  });

  it('between-frame input uses its callback clock: held499/500 move1, held501 moves3', () => {
    const h = harness();
    try {
      ack(h); h.time.advance(25); const pressedAt = h.time.now();
      h.controller.routeKeyEvent(key('ArrowLeft'));
      assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
      h.time.frame(499); assert.equal(h.session.snapshot().positions[0].x, 76);
      h.time.frame(1); assert.equal(h.session.snapshot().positions[0].x, 75);
      h.time.frame(1); assert.equal(h.session.snapshot().positions[0].x, 72);
      assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
      // Approved ROP1-B130 (S14-01): an unrelated release keeps the >500ms stamp. Release ArrowLeft before movement must stop.
      h.controller.routeKeyUp(key('ArrowRight'));
      assert.equal(h.controller._nativeSlatePressedAt, pressedAt);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      h.controller.routeKeyUp(key('ArrowLeft'));
      assert.equal(h.controller._nativeSlatePressedAt, null);
      h.time.frame(55); assert.equal(h.session.snapshot().positions[0].x, 72);
    } finally { h.controller.destroy(); }
  });

  it('duplicate/repeat keydown cannot replace the admitted direction or reset its clock', () => {
    const h = harness();
    try {
      ack(h); h.controller.routeKeyEvent(key('ArrowLeft')); const admitted = h.time.now();
      h.time.advance(499);
      h.controller.routeKeyEvent(key('ArrowRight'));
      h.controller.routeKeyEvent(key('ArrowLeft', { repeat: true }));
      assert.equal(h.controller._nativeSlatePressedAt, admitted);
      assert.equal(h.controller._pendingNativeKey.key, 'ArrowLeft');
      h.time.frame(2); assert.equal(h.session.snapshot().positions[0].x, 74);
      // MiniGame_KeyPressed 0x54010..0x5403c admits/stamps only an idle slot.
      assert.equal(h.controller.routeKeyUp(key('a')), false);
      assert.equal(h.controller._nativeSlatePressedAt, admitted);
      assert.equal(h.controller._pendingNativeKey.key, 'ArrowLeft'); h.time.advance(1000);
      h.controller.routeKeyEvent(key('ArrowRight'));
      assert.equal(h.controller._nativeSlatePressedAt, admitted);
      assert.equal(h.controller._pendingNativeKey.key, 'ArrowLeft');
      // Approved ROP1-B130 (S14-01): ArrowRight's release does not clear the admitted ArrowLeft or its stamp. Release ArrowLeft before a new direction can take the slot.
      assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      assert.equal(h.controller._nativeSlatePressedAt, admitted);
      assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.controller._nativeSlatePressedAt, null);
      h.controller.routeKeyEvent(key('ArrowRight'));
      assert.equal(h.controller._nativeSlatePressedAt, h.time.now());
      h.time.frame(55); assert.equal(h.session.snapshot().positions[0].x, 75);
    } finally { h.controller.destroy(); }
  });

  it('pause discards the direction and its timestamp; resumed input excludes inactive time', () => {
    const h = harness();
    try {
      ack(h); h.controller.routeKeyEvent(key('ArrowLeft')); h.time.frame(495);
      assert.equal(h.session.snapshot().positions[0].x, 76);
      h.controller.pause(); assert.equal(h.controller._nativeSlatePressedAt, null);
      h.time.advance(10000); h.controller.resume();
      h.controller.routeKeyEvent(key('ArrowLeft')); h.time.frame(55);
      assert.equal(h.session.snapshot().positions[0].x, 75);
      h.controller.destroy(); assert.equal(h.controller._nativeSlatePressedAt, null);
    } finally { h.controller.destroy(); }
  });

  it('key admission before the first RAF records actual time independently of nowMs/_lastT', () => {
    const time = clock(), session = new MiniGameSession({ id: 3, slateLimits: LIMITS });
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, { nativeKeyRender: true,
      now: time.now, scheduler: time.scheduler });
    try {
      time.advance(25); controller.routeKeyEvent(key('ArrowLeft'));
      assert.equal(controller.nowMs, 0); assert.equal(controller._lastT, null);
      assert.equal(controller._nativeSlatePressedAt, 100075);
      time.frame(501); assert.equal(session.snapshot().positions[0].x, 74);
      assert.equal(controller.nowMs, 0, 'initial RAF clock anchor is not the key hold origin');
    } finally { controller.destroy(); }
  });

  it('opt-out ID3 and semantic pointer adapters retain their established immediate behavior', () => {
    const legacy = harness(false), native = harness();
    try {
      legacy.controller.routeKeyEvent(key('5')); assert.equal(legacy.session.popup, -1);
      const paints = legacy.paints.length; legacy.controller.routeKeyEvent(key('ArrowLeft'));
      assert.equal(legacy.session.snapshot().positions[0].x, 76);
      assert.equal(legacy.paints.length, paints + 1);
      ack(native); native.controller.exit();
      assert.equal(native.exits[0].result.outcome, 'return');
      assert.equal(native.exits[0].receipt, undefined, 'no keyboard receipt is invented for the semantic adapter');
    } finally { legacy.controller.destroy(); native.controller.destroy(); }
  });
});

class Element {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.nodeType = 1; this.children = [];
    this.style = {}; this.listeners = []; this.attrs = new Map(); this.className = ''; this.textContent = ''; }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  set innerHTML(value) { this.children = []; this.html = value; }
  get innerHTML() { return this.html ?? ''; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.get(name) ?? null; }
  addEventListener(type, callback, opts = {}) { this.listeners.push({ type, callback, opts }); }
  emit(type, event = {}) { event.type = type; event.target ??= this;
    event.preventDefault ??= () => { event.prevented = true; };
    event.stopPropagation ??= () => { event.stopped = true; };
    for (const listener of [...this.listeners]) if (listener.type === type && !listener.opts.signal?.aborted) listener.callback(event);
    if (!event.stopped && this.parentNode) this.parentNode.emit(type, event); return event; }
  click() { if (!this.disabled) this.emit('click'); }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width ?? 240, height: this.height ?? 400 }; }
}
function dom(t) {
  const old = { document: globalThis.document, window: globalThis.window };
  const document = new Element('document'); document.createElement = tag => {
    const e = new Element(tag); if (tag !== 'canvas') return e;
    e.width = e.height = e.writes = 0;
    const c = { canvas: e, fillRect() { e.writes++; }, clearRect() { e.writes++; }, drawImage() { e.writes++; },
      putImageData() { e.writes++; }, fillText() { e.writes++; }, strokeRect() { e.writes++; },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      getImageData(x, y, w, h) { return this.createImageData(w, h); },
      measureText(text) { return { width: text.length * 8 }; }, save() {}, restore() {} };
    e.getContext = kind => kind === '2d' ? c : null; return e;
  };
  globalThis.document = document; globalThis.window = new Element('window');
  t.after(() => { globalThis.document = old.document; globalThis.window = old.window; }); return document;
}
const walk = (root, match) => [root, ...root.children.flatMap(child => walk(child, match))].filter(match);

it('mounted ID3 focused OK suppresses default activation; CLR receipt retains the actual untouched slate canvas', t => {
  const document = dom(t), time = clock(), session = new MiniGameSession({ id: 3, slateLimits: LIMITS });
  let exit;
  const parent = document.createElement('div'), handle = mountMiniGame(parent, { session,
    nativeKeyRender: true, now: time.now, scheduler: time.scheduler,
    onExit(result, receipt) { exit = { result, receipt }; } });
  try {
    const panel = walk(parent, e => e.className.split(' ').includes('mg-root'))[0];
    const canvas = walk(parent, e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400)[0];
    assert.ok(panel && canvas); time.frame(0); const writes = canvas.writes;
    const event = panel.emit('keydown', key('Enter', { target: document.createElement('button') }));
    assert.equal(event.prevented, true); assert.equal(event.stopped, true);
    assert.equal(session.popup, 0); assert.equal(canvas.writes, writes); assert.equal(exit, undefined);
    time.frame(); assert.equal(session.popup, -1); panel.emit('keyup', key('Enter'));
    const rendered = canvas.writes, before = session.snapshot();
    panel.emit('keydown', key('Escape')); assert.deepEqual(session.snapshot(), before);
    assert.equal(canvas.writes, rendered); assert.equal(exit, undefined);
    time.frame(); assert.equal(exit.result.outcome, 'return');
    assert.equal(exit.receipt.canvas, canvas); assert.equal(exit.receipt.controller, handle.controller);
    assert.equal(exit.receipt.session, session); assert.equal(exit.receipt.boundary, 'scheduled-render');
    assert.equal(canvas.writes, rendered); assert.equal(time.pending(), 0);
  } finally { handle.destroy(); }
});
