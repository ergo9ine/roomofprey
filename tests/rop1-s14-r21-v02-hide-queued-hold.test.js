/**
 * Round-21 S14-V02 (Pack 1): a held key queued behind a retained short submit
 * tap must not survive an app Hide as a held key and block the result popup.
 *
 * Native reference (libroomofprey1.arm32):
 *   - MiniGame_Render 0x54d88 -> MiniGame_KeyProc 0x542ac. In active play the
 *     first resumed KeyProc clears the single _iKeyCode slot (0x54440).
 *   - MiniGame_KeyPressed 0x53ff0 / 0x54010..0x54018 has only one scalar slot;
 *     MiniGame_KeyReleased 0x53f20 clears it to -9999 (0x53f54..0x53f60).
 *   - MiniGame_HideNotify 0x53b50 resets only sound/lock direction. Android's
 *     v6 queueKey lambda (classes.dex code_item 0x3cea8) drops key events
 *     while the activity is paused, so a held key's hidden key-up is lost.
 *     Once the retained submit opens popup 2/3, the guest's active-play clear
 *     is what lets the popup accept its normal acknowledgement keys.
 *
 * Port rule: on the real appNotification Hide, retire the still-held entries
 * of the B45/B130 queue (their physical key-up can never arrive); released
 * one-shot taps keep their admitted action. The retained submit tap still
 * opens its popup, and the first Enter/Space/5/Escape press after Show
 * acknowledges it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { LOCK_ANSWERS, PUZ_SOLUTION_TRACE } from '../src/minigames/constants.js';

class DomEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.className = '';
    this.textContent = '';
    this.style = {};
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.disabled = false;
    this.width = 240;
    this.height = 400;
  }
  get parentNode() { return this._parent; }
  set innerHTML(v) {
    this._html = String(v);
    for (const child of this.children) child._parent = null;
    this.children = [];
  }
  get innerHTML() { return this._html ?? ''; }
  append(...nodes) {
    for (const node of nodes) {
      node._parent = this;
      this.children.push(node);
    }
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
  getContext(kind) {
    if (kind !== '2d') return null;
    return {
      drawImage() {},
      clearRect() {},
      fillRect() {},
      getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
    };
  }
  addEventListener(type, fn, opts = {}) {
    const rec = { type, fn };
    this._listeners.push(rec);
    const sig = opts?.signal;
    if (sig) {
      if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
      else {
        sig.addEventListener('abort', () => {
          const idx = this._listeners.indexOf(rec);
          if (idx >= 0) this._listeners.splice(idx, 1);
        }, { once: true });
      }
    }
  }
  removeEventListener(type, fn) {
    this._listeners = this._listeners.filter((l) => !(l.type === type && l.fn === fn));
  }
  dispatchEvent(ev) {
    ev.target ??= this;
    ev.preventDefault ??= () => { ev.defaultPrevented = true; };
    ev.stopPropagation ??= () => { ev.stopped = true; };
    for (const listener of [...this._listeners]) {
      if (listener.type === ev.type) listener.fn.call(this, ev);
    }
    return !ev.defaultPrevented;
  }
}

const key = (value, code = /^\d$/.test(value) ? `Digit${value}` : value) => ({ key: value, code });

function createHarness(id) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevImg = globalThis.Image;
  const doc = new DomEl('document');
  doc.hidden = false;
  doc.visibilityState = 'visible';
  doc.createElement = (tag) => new DomEl(tag);
  const win = new DomEl('window');
  class StubImage {
    set src(value) { this._src = value; }
    get src() { return this._src; }
  }
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Image = StubImage;

  let now = 5000;
  let seq = 0;
  const frames = new Map();
  const exits = [];
  const parent = doc.createElement('div');
  const session = new MiniGameSession({ id });
  const handle = mountMiniGame(parent, {
    session,
    nativeKeyRender: true,
    now: () => now,
    onExit: (result) => exits.push(result),
    scheduler: {
      requestFrame(cb) {
        const token = ++seq;
        frames.set(token, cb);
        return token;
      },
      cancelFrame(token) {
        frames.delete(token);
      },
    },
  });
  handle.controller.setReady(true);

  const harness = {
    doc,
    session,
    ctl: handle.controller,
    exits,
    stepFrame(dt = 55) {
      now += dt;
      const due = [...frames.values()];
      frames.clear();
      for (const cb of due) cb(now);
      return session.snapshot();
    },
    tap(keys) {
      harness.ctl.routeKeyEvent(keys);
      harness.stepFrame();
      harness.ctl.routeKeyUp(keys);
    },
    close() {
      handle.destroy();
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
      globalThis.Image = prevImg;
    },
  };
  return harness;
}

// Walk the legal in-game moves that make popup 2 reachable (no state rewrite).
function solveResultState(h, id) {
  if (id === 2) {
    // S24-06: each cell is addressed by its PC-numpad-position digit.
    for (const cell of PUZ_SOLUTION_TRACE) {
      h.tap(key(String(((2 - Math.floor(cell / 3)) * 3 + (cell % 3)) + 1)));
    }
    return;
  }
  const answer = LOCK_ANSWERS[id];
  for (let col = 0; col < 3; col += 1) {
    if (col > 0) h.tap(key('ArrowRight'));
    for (let step = 0; step < answer[col]; step += 1) h.tap(key('ArrowUp'));
  }
}

// Active play -> short submit tap -> still-held gameplay key -> app Hide ->
// hidden key-up -> Show. The retained submit opens popup 2/3 and the queued
// hold is retired, so the first acknowledgement press works.
function runHiddenHoldScenario(id, resultPopup, ackKey) {
  const h = createHarness(id);
  try {
    h.tap(key('Enter')); // intro popup 0 -> active play
    assert.equal(h.session.snapshot().popup, -1, `ID${id}: active play`);

    if (resultPopup === 2) solveResultState(h, id);

    const held = id === 2 ? key('1') : key('ArrowUp');
    // Short submit tap: B45/B130 retains it for the first resumed Render.
    h.ctl.routeKeyEvent(key('Enter'));
    h.ctl.routeKeyUp(key('Enter'));
    // A gameplay key pressed before that Render waits behind the tap.
    h.ctl.routeKeyEvent(held);
    assert.equal(h.ctl._queuedNativeKeys.length, 1, `ID${id}: held key queued behind the tap`);
    assert.equal(h.ctl._queuedNativeKeys[0].released, false, `ID${id}: queued key is held`);

    // Real app Hide: visibilitychange/pagehide -> onAppHidden ->
    // setActive(false, { appNotification: true }).
    h.doc.hidden = true;
    h.doc.visibilityState = 'hidden';
    h.ctl.setActive(false, { appNotification: true });
    assert.equal(h.ctl.active, false, `ID${id}: controller hidden`);

    // Android drops the hidden key-up.
    assert.equal(h.ctl.routeKeyUp(held), false, `ID${id}: hidden key-up is dropped`);
    const queuedReleasedAfterHide = h.ctl._queuedNativeKeys[0].released;

    // Show + first resumed Render: the retained tap opens popup 2/3.
    h.doc.hidden = false;
    h.doc.visibilityState = 'visible';
    h.ctl.setActive(true, { appNotification: true });
    h.stepFrame();
    assert.equal(h.session.snapshot().popup, resultPopup,
      `ID${id}: retained submit opens popup ${resultPopup} after Show`);
    assert.equal(h.ctl._pendingNativeKey?.key, held.key, `ID${id}: the queued hold was promoted`);
    const promotedReleasedAfterRender1 = h.ctl._pendingNativeKeyReleased;

    // First acknowledgement press must be accepted.
    h.ctl.routeKeyEvent(ackKey);
    h.stepFrame();
    assert.equal(h.ctl.finished, true,
      `ID${id} popup${resultPopup}: ${ackKey.key} acknowledges on the first press after Show`);
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].outcome, resultPopup === 2 ? 'success' : 'failure');
    // The hidden physical hold was retired at Hide, so it cannot come back as
    // a held key after the retained submit opened its popup.
    assert.equal(queuedReleasedAfterHide, true,
      `ID${id}: the hidden hold is retired in the B45/B130 queue`);
    assert.equal(promotedReleasedAfterRender1, true,
      `ID${id}: the promoted hold is already released`);
  } finally {
    h.close();
  }
}

for (const id of [2, 4, 5, 6]) {
  for (const resultPopup of [2, 3]) {
    test(`S14-V02: ID${id} popup${resultPopup} Enter acknowledges after Hide retires the queued hold`, () => {
      runHiddenHoldScenario(id, resultPopup, key('Enter'));
    });
  }
}

for (const id of [2, 4, 5, 6]) {
  for (const ackKey of [key(' ', 'Space'), key('5'), key('Escape')]) {
    test(`S14-V02: ID${id} popup3 ${JSON.stringify(ackKey.key)} acknowledges after Hide retires the queued hold`, () => {
      runHiddenHoldScenario(id, 3, ackKey);
    });
  }
}
