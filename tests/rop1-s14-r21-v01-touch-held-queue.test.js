/**
 * Round-21 S14-V01 (Pack 1): Puzzle, Slate and Lock touch buttons are
 * pointer-owned key presses, never fabricated held physical keys.
 *
 * Native reference (libroomofprey1.arm32):
 *   - MiniGame_Render 0x54d88 calls MainFrame_isTouchState (0x54d90) and, when
 *     a point exists, MiniGame_checkTouchPoint 0x53040 (0x5503c) BEFORE
 *     MiniGame_KeyProc 0x542ac (0x54dbc) in the same Render.
 *   - MiniGame_checkTouchPoint synthesizes nBASE_KeyPressed:
 *       active Puzzle confirm (x+0x2d,y+0x71,33x14)  -> -5  (0x5326c..0x532a0)
 *       active Slate cancel  (MainFrame_checkPointCancel) -> -16 (0x533f0..0x534f8)
 *       active Lock confirm  (x+0x2e,y+0x74,33x14)  -> -5  (0x537c4..0x53824)
 *   - MiniGame_KeyPressed 0x53ff0: 0x54010..0x54018 returns while _iKeyCode is
 *     occupied; 0x5402c otherwise latches the scalar for that Render. A touch
 *     press never creates a held physical-key queue entry.
 *
 * Port rule: route those three touch paths with the controller's pointer
 * marker. The touch then replaces a released latch (a key-up already freed
 * _iKeyCode) and is dropped while a genuinely held key owns the slot; it never
 * joins the B45/B130 keyboard queue and never leaves released:false behind.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { mountMiniGame } from '../src/minigames/view.js';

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

// Native button rects on the 240x400 minigame frame:
// Puzzle confirm (104,239,33,14) -> point (120,247);
// Slate cancel (188,368,50,30) -> point (213,383);
// Lock confirm (106,243,33,14) -> point (122,250).
const FAMILIES = [
  { id: 2, tap: { key: '8', code: 'Digit8' }, held: { key: '6', code: 'Digit6' }, later: { key: '6', code: 'Digit6' }, button: { x: 120, y: 247 } },
  { id: 3, tap: { key: '#', code: 'NumpadSubtract' }, held: { key: 'ArrowLeft', code: 'ArrowLeft' }, later: null, button: { x: 213, y: 383 } },
  { id: 4, tap: { key: 'ArrowUp', code: 'ArrowUp' }, held: { key: 'ArrowRight', code: 'ArrowRight' }, later: { key: 'Escape', code: 'Escape' }, button: { x: 122, y: 250 } },
  { id: 5, tap: { key: 'ArrowUp', code: 'ArrowUp' }, held: { key: 'ArrowRight', code: 'ArrowRight' }, later: { key: 'Escape', code: 'Escape' }, button: { x: 122, y: 250 } },
  { id: 6, tap: { key: 'ArrowUp', code: 'ArrowUp' }, held: { key: 'ArrowRight', code: 'ArrowRight' }, later: { key: 'Escape', code: 'Escape' }, button: { x: 122, y: 250 } },
];

function withMountedMiniGame(id, fn) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevImg = globalThis.Image;
  const doc = new DomEl('document');
  doc.hidden = false;
  doc.createElement = (tag) => new DomEl(tag);
  const win = new DomEl('window');
  class StubImage {
    set src(value) { this._src = value; }
    get src() { return this._src; }
  }
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Image = StubImage;

  let now = 2000;
  let seq = 0;
  const frames = new Map();
  const exits = [];
  const parent = doc.createElement('div');
  const session = new MiniGameSession({ id });
  session.dispatch({ type: 'confirm' }); // intro popup 0 -> active play (-1)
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

  const stepFrame = (dt = 55) => {
    now += dt;
    const due = [...frames.values()];
    frames.clear();
    for (const cb of due) cb(now);
    return session.snapshot();
  };
  // Production touch entry points used by the view's pointer listeners
  // (view.js: queueNativePuzzlePoint / queueNativeSlatePoint /
  // queueNativeLockPoint); the lock tap releases the repeat gate like a real
  // pointerup through ctl.pointerUp -> releaseNativeLockPoint.
  const touchButton = (point) => {
    if (id === 2) handle.controller.queueNativePuzzlePoint(point);
    else if (id === 3) handle.controller.queueNativeSlatePoint(point);
    else {
      handle.controller.queueNativeLockPoint(point);
      handle.controller.releaseNativeLockPoint();
    }
  };

  try {
    return fn({ session, ctl: handle.controller, exits, stepFrame, touchButton });
  } finally {
    handle.destroy();
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.Image = prevImg;
  }
}

for (const family of FAMILIES) {
  const { id } = family;

  test(`S14-V01: ID${id} touch confirm/cancel replaces a released short tap and runs on Render 1`, () => {
    withMountedMiniGame(id, ({ session, ctl, exits, stepFrame, touchButton }) => {
      const snap = session.snapshot();
      assert.equal(snap.popup, -1, 'starts in active play');

      // Short keyboard tap (down+up) before the Render; B45/B130 retains it.
      ctl.routeKeyEvent(family.tap);
      ctl.routeKeyUp(family.tap);
      assert.equal(ctl._pendingNativeKeyReleased, true);

      // Touch the native confirm/cancel button before that Render.
      touchButton(family.button);

      // Native Render checks the touch first and KeyProc consumes it in the
      // same frame (0x5503c -> 0x54dbc).
      const render1 = stepFrame();
      assert.equal(ctl._queuedNativeKeys.length, 0, 'touch must not leave a queued key entry');
      assert.equal(ctl._pendingNativeKey, null, 'touch must not fabricate a held key');
      if (id === 3) {
        assert.equal(ctl.finished, true, 'Slate cancel exits on the Render that consumed the touch');
        assert.equal(exits.length, 1);
        assert.equal(exits[0].outcome, 'return');
      } else {
        assert.equal(render1.popup, 3, 'Puzzle/Lock confirm opens the failure popup on Render 1');
        assert.equal(ctl.finished, false);
        // The next real keydown is accepted (the native slot is free).
        ctl.routeKeyEvent(family.later);
        assert.equal(ctl._pendingNativeKey?.key, family.later.key,
          'a real keydown after the touch takes the free native slot');
      }
    });
  });

  test(`S14-V01: ID${id} touch button is dropped while a genuinely held key owns the slot`, () => {
    withMountedMiniGame(id, ({ session, ctl, stepFrame, touchButton }) => {
      assert.equal(session.snapshot().popup, -1);

      // Released short tap, then a still-held gameplay key before Render.
      ctl.routeKeyEvent(family.tap);
      ctl.routeKeyUp(family.tap);
      ctl.routeKeyEvent(family.held);
      assert.equal(ctl._queuedNativeKeys.length, 1);
      assert.equal(ctl._queuedNativeKeys[0].released, false);

      touchButton(family.button);
      const render1 = stepFrame();

      // KeyPressed 0x54010..0x54018 returns while the held key owns the
      // slot; the held key's own action runs on this Render.
      assert.equal(ctl._queuedNativeKeys.length, 0);
      if (id === 2) {
        assert.deepEqual(render1.board, [6, 0, 5, 1, 4, 99, 3, 7, 2],
          'held Digit6 moves the blank; the touch creates no second key');
        assert.equal(render1.popup, -1);
      } else if (id === 3) {
        assert.equal(render1.selectedLayer, 0, 'held ArrowLeft owns the slot; the dropped tap does not select layer 2');
        assert.equal(render1.positions[0].x, 76);
        assert.equal(ctl._nativeSlateKeyHeld, true, 'held slate direction keeps its native latch');
        assert.equal(ctl._pendingNativeKey?.key, 'ArrowLeft');
      } else {
        assert.equal(render1.selectedDigit, 1, 'held ArrowRight selects the second wheel');
        assert.deepEqual(render1.digits, [0, 0, 0]);
        assert.equal(render1.popup, -1);
      }
    });
  });
}
