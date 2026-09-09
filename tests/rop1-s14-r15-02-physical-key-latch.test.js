/**
 * S14-02 (round 15): Match Pack-1 minigame key-up against recorded physical KeyboardEvent.code.
 *
 * Native reference (libroomofprey1.arm32):
 *   - MiniGame_KeyReleased @ 0x53f20: 0x53f54..0x53f60 clears _lMouseCTime = 0 (0x53f5c) and
 *     _iKeyCode = -9999 (0x53f60) on key release, so no key latch survives a physical release.
 *   - MiniGame_KeyPressed @ 0x53ff0: 0x54010..0x5402c latches a key only when _iKeyCode == -9999.
 *   - MiniGame_KeyProc @ 0x542ac: non-acknowledge keys on popups 0/2/3 return at 0x5430c with the
 *     latch retained until release; ID3 Slate direction keys are retained while _lMouseCTime > 0
 *     (0x54b9c -> GameFrame_IsDirectionKey 0x3c43c -> 0x54c7c).
 *
 * Port rule (Approved ROP1-B130 + S14-02 fix):
 *   - Match key-up by the physical key identity recorded when the latch was taken
 *     (KeyboardEvent.code, or the normalized native key code it maps to), so releasing Shift
 *     before Digit8/Digit3 (or pressing Shift/NumLock/IME during a held key) never strands the
 *     latch, while unrelated key-ups still preserve an active latch under ROP1-B130 / ROP1-B97
 *     and S06-02 FIFO composition stays intact.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { steamHitFromPoint } from '../src/minigames/steam.js';
import { wallHitFromPoint } from '../src/minigames/wall.js';

function createHarness(id, { popup = 0 } = {}) {
  let time = 2000;
  let seq = 0;
  const callbacks = new Map();
  const exits = [];
  const session = new MiniGameSession({ id });
  if (popup !== 0) {
    if (popup === -1) session.dispatch({ type: 'confirm' });
    else session.openPopup(popup);
  }
  const controller = createMiniGameController(session, {
    nativeKeyRender: [0, 2, 3, 4, 5, 6].includes(id),
    nativeDryerInput: id === 1,
    now: () => time,
    onNativeDryerPoint: (pt) => steamHitFromPoint(pt.x, pt.y),
    onNativeWallPoint: (pt) => wallHitFromPoint(pt.x, pt.y),
    onExit: (res) => exits.push(res),
    scheduler: {
      requestFrame(fn) {
        const token = ++seq;
        callbacks.set(token, fn);
        return token;
      },
      cancelFrame(token) {
        callbacks.delete(token);
      },
    },
  });
  return {
    session,
    controller,
    exits,
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn(time);
      return session.snapshot();
    },
  };
}

const SHIFT_CHORDS = [
  {
    label: 'Shift+8 (* -> 8)',
    down: { key: '*', code: 'Digit8', shiftKey: true },
    up: { key: '8', code: 'Digit8', shiftKey: false },
  },
  {
    label: 'Shift+3 (# -> 3)',
    down: { key: '#', code: 'Digit3', shiftKey: true },
    up: { key: '3', code: 'Digit3', shiftKey: false },
  },
];

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`S14-02: ID${id} popups 0/2/3 release ${SHIFT_CHORDS.map((c) => c.label).join(' and ')} when Shift goes up first`, () => {
    for (const popup of [0, 2, 3]) {
      for (const chord of SHIFT_CHORDS) {
        for (const renderWhileHeld of [true, false]) {
          const h = createHarness(id, { popup });
          try {
            assert.equal(h.controller.routeKeyEvent({ key: 'Shift', code: 'ShiftLeft', shiftKey: true }).handled, false);
            assert.equal(h.controller.routeKeyEvent(chord.down).handled, true);
            if (renderWhileHeld) {
              h.frame();
              assert.equal(h.session.snapshot().popup, popup, `ID${id} popup ${popup}: ${chord.label} does not acknowledge`);
            }
            assert.equal(h.controller.routeKeyUp({ key: 'Shift', code: 'ShiftLeft', shiftKey: false }), false);
            assert.equal(h.controller.routeKeyUp(chord.up), true,
              `ID${id} popup ${popup}: physical release ${chord.up.code} must match ${chord.label}`);
            if (renderWhileHeld) {
              assert.equal(h.controller._pendingNativeKey, null);
            } else {
              assert.equal(h.controller._pendingNativeKeyReleased, true);
            }

            // Subsequent Enter must take the latch and acknowledge the popup.
            h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
            h.frame();
            if (popup === 0) {
              assert.equal(h.session.snapshot().popup, -1,
                `ID${id} intro popup dismissed after ${chord.label} (renderWhileHeld=${renderWhileHeld})`);
            } else {
              assert.equal(h.controller.finished, true);
              assert.equal(h.exits.length, 1);
              assert.equal(h.exits[0].outcome, popup === 2 ? 'success' : 'failure');
            }
          } finally {
            h.controller.destroy();
          }
        }
      }
    }
  });
}

test('S14-02: ID3 active slate stops moving and accepts Escape when held Digit8 is released with Shift down', () => {
  const h = createHarness(3, { popup: -1 });
  try {
    const startY = h.session.snapshot().positions[0].y;
    assert.equal(startY, 122);

    // Hold '8' (up), move for two renders, then press Shift and release Digit8 (keyup key '*').
    h.controller.routeKeyEvent({ key: '8', code: 'Digit8', shiftKey: false });
    h.frame();
    h.frame();
    const afterTwoMovesY = h.session.snapshot().positions[0].y;
    assert.equal(afterTwoMovesY, 120);

    assert.equal(h.controller.routeKeyEvent({ key: 'Shift', code: 'ShiftLeft', shiftKey: true }).handled, false);
    assert.equal(h.controller.routeKeyUp({ key: '*', code: 'Digit8', shiftKey: true }), true);
    assert.equal(h.controller._nativeSlateKeyHeld, false);
    assert.equal(h.controller._pendingNativeKey, null);

    for (let i = 0; i < 15; i += 1) h.frame();
    assert.equal(h.session.snapshot().positions[0].y, afterTwoMovesY, 'slate layer stops immediately after Digit8 release');

    h.controller.routeKeyEvent({ key: 'Escape', code: 'Escape' });
    h.frame();
    assert.equal(h.controller.finished, true);
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].outcome, 'return');
  } finally {
    h.controller.destroy();
  }
});

test('S14-02: physical KeyboardEvent.code releases across layout/NumLock/IME .key changes while keeping B130 own-key semantics', () => {
  // Layout symbol key whose unshifted .key is unmapped (e.g. JIS Shift+Quote '*' -> ':').
  const popupH = createHarness(2, { popup: 0 });
  try {
    popupH.controller.routeKeyEvent({ key: '*', code: 'Quote', shiftKey: true });
    popupH.frame();
    assert.equal(popupH.controller._pendingNativeKey?.key, '*');
    // Unrelated unmapped UP returns false; unrelated mapped UP keeps latch under B130.
    assert.equal(popupH.controller.routeKeyUp({ key: ';', code: 'Semicolon' }), false);
    assert.equal(popupH.controller.routeKeyUp({ key: 'ArrowLeft', code: 'ArrowLeft' }), true);
    assert.equal(popupH.controller._pendingNativeKey?.key, '*');
    // Releasing physical Quote with unshifted ':' clears the latch.
    assert.equal(popupH.controller.routeKeyUp({ key: ':', code: 'Quote', shiftKey: false }), true);
    assert.equal(popupH.controller._pendingNativeKey, null);
    popupH.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    popupH.frame();
    assert.equal(popupH.session.snapshot().popup, -1);
  } finally {
    popupH.controller.destroy();
  }

  // NumLock toggled while Numpad8 is held in ID3 Slate ('8' -> 'ArrowUp' on same physical Numpad8).
  const slateH = createHarness(3, { popup: -1 });
  try {
    slateH.controller.routeKeyEvent({ key: '8', code: 'Numpad8' });
    slateH.frame();
    const movedY = slateH.session.snapshot().positions[0].y;
    assert.equal(movedY, 121);
    assert.equal(slateH.controller.routeKeyUp({ key: 'ArrowUp', code: 'Numpad8' }), true);
    assert.equal(slateH.controller._pendingNativeKey, null);
    slateH.frame();
    assert.equal(slateH.session.snapshot().positions[0].y, movedY);
  } finally {
    slateH.controller.destroy();
  }

  // IME .key change on Space key-up (' ' -> 'Process', code 'Space') during ID1 active dryer hold grants grace.
  const dryH = createHarness(1, { popup: -1 });
  try {
    dryH.controller.routeKeyEvent({ key: ' ', code: 'Space' });
    dryH.frame(1000);
    assert.equal(dryH.session.heat[0], 1000);
    assert.equal(dryH.controller.routeKeyUp({ key: 'Process', code: 'Space', isComposing: true }), true);
    assert.equal(dryH.controller._pendingNativeKey, null);
    assert.equal(dryH.session.holding, null);
    assert.equal(dryH.session.releasedAt[0], 1000);
    assert.equal(dryH.session.decayDelay[0], 3000);
  } finally {
    dryH.controller.destroy();
  }
});

test('S14-02 + S06-02: queued Shift+3 tap released after Shift lift composes in FIFO order', () => {
  const h = createHarness(3, { popup: 0 });
  try {
    const startLayer2X = h.session.snapshot().positions[2].x;
    // Tap intro OK, then tap Shift+3 ('#', layer 2) releasing Shift before Digit3, then hold ArrowLeft.
    h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    assert.equal(h.controller.routeKeyUp({ key: 'Enter', code: 'Enter' }), true);
    h.controller.routeKeyEvent({ key: '#', code: 'Digit3', shiftKey: true });
    assert.equal(h.controller.routeKeyUp({ key: 'Shift', code: 'ShiftLeft', shiftKey: false }), false);
    assert.equal(h.controller.routeKeyUp({ key: '3', code: 'Digit3', shiftKey: false }), true);
    h.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });

    const r1 = h.frame();
    assert.equal(r1.popup, -1, 'Render 1 dismisses intro popup');
    assert.equal(r1.selectedLayer, 0);

    const r2 = h.frame();
    assert.equal(r2.selectedLayer, 2, 'Render 2 applies queued Shift+3 layer selection');
    assert.equal(r2.positions[2].x, startLayer2X);

    const r3 = h.frame();
    assert.equal(r3.positions[2].x, startLayer2X - 1, 'Render 3 moves layer 2 via held ArrowLeft');
  } finally {
    h.controller.destroy();
  }
});

test('S14-02: mounted view DOM capture releases Shift+8 popup latch and Shift-modified Digit8 slate hold before cancel-zone touch', () => {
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
      for (const c of this.children) c._parent = null;
      this.children = [];
    }

    get innerHTML() { return this._html ?? ''; }
    append(...nodes) {
      for (const n of nodes) {
        n._parent = this;
        this.children.push(n);
      }
    }

    setAttribute(k, v) { this._attrs.set(k, String(v)); }
    getAttribute(k) { return this._attrs.get(k) ?? null; }
    getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; }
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
      let cur = this;
      while (cur) {
        for (const l of [...cur._listeners]) {
          if (l.type === ev.type) l.fn.call(cur, ev);
        }
        if (!ev.bubbles || ev.stopped) break;
        cur = cur._parent;
      }
      return !ev.defaultPrevented;
    }
  }

  const findDescendant = (node, pred) => {
    if (pred(node)) return node;
    for (const child of node.children) {
      const hit = findDescendant(child, pred);
      if (hit) return hit;
    }
    return null;
  };

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevImg = globalThis.Image;
  const doc = new DomEl('document');
  doc.hidden = false;
  doc.createElement = (tag) => new DomEl(tag);
  const win = new DomEl('window');
  class StubImage {
    set src(v) { this._src = v; }
    get src() { return this._src; }
  }
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Image = StubImage;

  try {
    for (const id of [2, 3, 4]) {
      let now = 100000;
      let seq = 0;
      const frames = new Map();
      const exits = [];
      const session = new MiniGameSession({ id });
      const parent = doc.createElement('div');
      const handle = mountMiniGame(parent, {
        session,
        nativeKeyRender: true,
        now: () => now,
        scheduler: {
          requestFrame(fn) {
            const token = ++seq;
            frames.set(token, fn);
            return token;
          },
          cancelFrame(token) {
            frames.delete(token);
          },
        },
        onExit(result) {
          exits.push(result);
        },
      });
      const stepFrame = (dt = 55) => {
        now += dt;
        const due = [...frames.values()];
        frames.clear();
        for (const fn of due) fn(now);
      };
      try {
        stepFrame(0);
        assert.equal(session.snapshot().popup, 0);

        // Physical Shift+8 down -> Render -> Shift up -> 8 up -> Enter down -> Render
        doc.dispatchEvent({ type: 'keydown', key: 'Shift', code: 'ShiftLeft', shiftKey: true, repeat: false });
        doc.dispatchEvent({ type: 'keydown', key: '*', code: 'Digit8', shiftKey: true, repeat: false });
        stepFrame();
        assert.equal(session.snapshot().popup, 0);
        doc.dispatchEvent({ type: 'keyup', key: 'Shift', code: 'ShiftLeft', shiftKey: false });
        doc.dispatchEvent({ type: 'keyup', key: '8', code: 'Digit8', shiftKey: false });
        doc.dispatchEvent({ type: 'keydown', key: 'Enter', code: 'Enter', repeat: false });
        stepFrame();
        doc.dispatchEvent({ type: 'keyup', key: 'Enter', code: 'Enter' });
        assert.equal(session.snapshot().popup, -1, `mounted ID${id}: Enter dismisses intro after Shift+8 release`);

        if (id === 3) {
          const slateCanvas = findDescendant(
            parent,
            (e) => e.tagName === 'CANVAS' && e.className.split(' ').includes('mg-slate'),
          );
          assert.ok(slateCanvas, 'expected mounted ID3 slate canvas');

          // Hold '8' (up), step one frame, press Shift, release Digit8 ('*'), verify 15 frames stay still, then tap cancel zone.
          doc.dispatchEvent({ type: 'keydown', key: '8', code: 'Digit8', shiftKey: false, repeat: false });
          stepFrame();
          const movedY = session.snapshot().positions[0].y;
          assert.equal(movedY, 121);
          doc.dispatchEvent({ type: 'keydown', key: 'Shift', code: 'ShiftLeft', shiftKey: true, repeat: false });
          doc.dispatchEvent({ type: 'keyup', key: '*', code: 'Digit8', shiftKey: true });
          for (let i = 0; i < 15; i += 1) stepFrame();
          assert.equal(session.snapshot().positions[0].y, movedY, 'mounted ID3 layer stops moving after Digit8 release');

          slateCanvas.dispatchEvent({
            type: 'pointerdown',
            pointerId: 7,
            isPrimary: true,
            bubbles: true,
            clientX: 200,
            clientY: 380,
          });
          slateCanvas.dispatchEvent({
            type: 'pointerup',
            pointerId: 7,
            isPrimary: true,
            bubbles: true,
            clientX: 200,
            clientY: 380,
          });
          stepFrame();
          assert.equal(handle.controller.finished, true, 'mounted ID3 cancel-zone touch exits after Shift-modified release');
          assert.equal(exits.length, 1);
          assert.equal(exits[0].outcome, 'return');
        }
      } finally {
        handle.destroy();
      }
    }
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.Image = prevImg;
  }
});
