/**
 * S06-02 (round 15): Compose Approved ROP1-B45 and Approved ROP1-B130 in Pack-1 minigames.
 *
 * Native reference (libroomofprey1.arm32):
 *   - MiniGame_KeyPressed @ 0x53ff0: loads _iKeyCode (0x54010), compares -9999 (0x54014..0x54018),
 *     and stores the key only when _iKeyCode == -9999 (0x5402c); later key-downs are dropped.
 *   - MiniGame_KeyReleased @ 0x53f20: writes -9999 to _iKeyCode unconditionally for any key-up
 *     (0x53f54..0x53f60), losing taps released before the next MiniGame_Render (0x54d88).
 *   - MiniGame_KeyProc @ 0x542ac: popup 0 acknowledges on -5 (0x542f8), '5' / 0x35 (0x542fc) or
 *     -16 (0x54304) -> MiniGame_SetPop(-1) (0x54390) + _iKeyCode = -9999 (0x543a4), while any
 *     other key returns at 0x5430c leaving the popup open; popups 2/3 acknowledge at 0x54360..0x5438c
 *     -> MiniGame_ExitMiniGame(1/0).
 *
 * Composed port rule (Approved ROP1-B45 + Approved ROP1-B130):
 *   - A released, unconsumed acknowledgement or active action is kept for its Render (B45).
 *   - A replacement key admitted after release (B130) is handled on the following Render after
 *     that retained action, never overwriting it; popup acknowledgement remains single-action.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { steamHitFromPoint } from '../src/minigames/steam.js';
import { wallHitFromPoint } from '../src/minigames/wall.js';

const key = (value, code = /^\d$/.test(value) ? `Digit${value}` : value) => ({ key: value, code });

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
      for (const fn of due) fn();
      return session.snapshot();
    },
  };
}

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`S06-02: ID${id} intro OK tap then replacement key before Render dismisses popup first, then applies replacement`, () => {
    const h = createHarness(id);
    try {
      assert.equal(h.session.snapshot().popup, 0);
      const beforeBoard = id === 2 ? [...h.session.snapshot().board] : null;

      // Tap and release OK (Enter), then press a family-active replacement key before Render 1.
      h.controller.routeKeyEvent(key('Enter'));
      assert.equal(h.controller.routeKeyUp(key('Enter')), true);

      // S24-06: the cell-7 digit is 2 (bottom-middle).
      const replacement = id === 2 ? key('2') : id === 3 ? key('ArrowLeft') : key('ArrowRight');
      h.controller.routeKeyEvent(replacement);

      // Render 1 consumes the retained OK acknowledgement (popup 0 -> -1).
      const afterRender1 = h.frame();
      assert.equal(afterRender1.popup, -1, `ID${id}: retained OK must dismiss intro popup at Render 1`);
      if (id === 0 || id === 1) {
        assert.equal(afterRender1.selected, 0, `ID${id}: replacement move waits for Render 2`);
      } else if (id === 2) {
        assert.deepEqual(afterRender1.board, beforeBoard, 'ID2: replacement cell move waits for Render 2');
      } else if (id === 3) {
        assert.equal(afterRender1.positions[0].x, 77, 'ID3: replacement slate move waits for Render 2');
      } else {
        assert.equal(afterRender1.selectedDigit, 0, `ID${id}: replacement digit select waits for Render 2`);
      }

      // Render 2 consumes the replacement key admitted by B130.
      const afterRender2 = h.frame();
      assert.equal(afterRender2.popup, -1);
      if (id === 0 || id === 1) {
        assert.equal(afterRender2.selected, 1, `ID${id}: replacement ArrowRight moves selection at Render 2`);
      } else if (id === 2) {
        // Initial PUZ_INITIAL has blank (99) at index 8, so '2' (cell 7) slides right into index 8.
        assert.notDeepEqual(afterRender2.board, beforeBoard, 'ID2: replacement Digit2 slides adjacent tile at Render 2');
      } else if (id === 3) {
        assert.equal(afterRender2.positions[0].x, 76, 'ID3: replacement ArrowLeft moves slate at Render 2');
        // Because ArrowLeft is still physically held, ID3 continues moving on Render 3 until released.
        const afterRender3 = h.frame();
        assert.equal(afterRender3.positions[0].x, 75, 'ID3: held replacement ArrowLeft continues moving at Render 3');
        assert.equal(h.controller.routeKeyUp(replacement), true);
        const afterRender4 = h.frame();
        assert.equal(afterRender4.positions[0].x, 75, 'ID3: releasing replacement ArrowLeft stops movement');
      } else {
        assert.equal(afterRender2.selectedDigit, 1, `ID${id}: replacement ArrowRight selects digit 1 at Render 2`);
      }
    } finally {
      h.controller.destroy();
    }
  });
}

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`S06-02: ID${id} result popups 2/3 still exit when OK tap is followed by another key before Render`, () => {
    for (const popup of [2, 3]) {
      const h = createHarness(id, { popup });
      try {
        h.controller.routeKeyEvent(key('Enter'));
        assert.equal(h.controller.routeKeyUp(key('Enter')), true);
        h.controller.routeKeyEvent(key('ArrowRight'));

        h.frame();
        assert.equal(h.controller.finished, true, `ID${id} popup ${popup}: retained OK exits at Render 1`);
        assert.equal(h.exits.length, 1);
        assert.equal(h.exits[0].outcome, popup === 2 ? 'success' : 'failure');
      } finally {
        h.controller.destroy();
      }
    }
  });
}

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`S06-02: ID${id} popup acknowledgement stays a single action when a second ack arrives before Render`, () => {
    for (const secondAck of [key('Enter'), key('5'), key('Escape')]) {
      const h = createHarness(id);
      try {
        h.controller.routeKeyEvent(key('Enter'));
        assert.equal(h.controller.routeKeyUp(key('Enter')), true);
        h.controller.routeKeyEvent(secondAck);

        const r1 = h.frame();
        assert.equal(r1.popup, -1, `ID${id}: first Render dismisses intro popup`);
        assert.equal(h.controller.finished, false);

        const r2 = h.frame();
        assert.equal(r2.popup, -1, `ID${id}: second Render does not re-fire popup ack in active play`);
        assert.equal(h.controller.finished, false, `ID${id}: second ack (${secondAck.key}) must not exit or fail`);
        if (id === 0) {
          assert.deepEqual(r2.counters, [0, 0, 0, 0, 0, 0], 'ID0: second Enter/5 does not hit wall');
        }
      } finally {
        h.controller.destroy();
      }
    }
  });
}

test('S06-02: active-play released action composes in FIFO order with B130 replacement across families', () => {
  // ID0 Wall: ArrowRight tap then Enter before Render -> moves to cell 1 at Render 1, hits cell 1 at Render 2.
  const wall = createHarness(0, { popup: -1 });
  try {
    wall.controller.routeKeyEvent(key('ArrowRight'));
    wall.controller.routeKeyUp(key('ArrowRight'));
    wall.controller.routeKeyEvent(key('Enter'));

    const s1 = wall.frame();
    assert.equal(s1.selected, 1);
    assert.deepEqual(s1.counters, [0, 0, 0, 0, 0, 0]);

    const s2 = wall.frame();
    assert.equal(s2.selected, 1);
    assert.deepEqual(s2.counters, [0, 1, 0, 0, 0, 0]);
  } finally {
    wall.controller.destroy();
  }

  // ID4 Lock: ArrowUp tap then ArrowRight before Render -> increments digit 0 at Render 1, selects digit 1 at Render 2.
  const lock = createHarness(4, { popup: -1 });
  try {
    lock.controller.routeKeyEvent(key('ArrowUp'));
    lock.controller.routeKeyUp(key('ArrowUp'));
    lock.controller.routeKeyEvent(key('ArrowRight'));

    const s1 = lock.frame();
    assert.deepEqual(s1.digits, [1, 0, 0]);
    assert.equal(s1.selectedDigit, 0);

    const s2 = lock.frame();
    assert.deepEqual(s2.digits, [1, 0, 0]);
    assert.equal(s2.selectedDigit, 1);
  } finally {
    lock.controller.destroy();
  }

  // ID3 Slate: '#' (select layer 2) tap then held ArrowLeft before Render -> selects layer 2 then moves layer 2.
  const slate = createHarness(3, { popup: -1 });
  try {
    const startLayer0X = slate.session.snapshot().positions[0].x;
    const startLayer2X = slate.session.snapshot().positions[2].x;
    slate.controller.routeKeyEvent(key('#', 'NumpadSubtract'));
    slate.controller.routeKeyUp(key('#', 'NumpadSubtract'));
    slate.controller.routeKeyEvent(key('ArrowLeft'));
    // Unrelated key-up while replacement ArrowLeft is held leaves ArrowLeft held (B130).
    assert.equal(slate.controller.routeKeyUp(key('*', 'NumpadMultiply')), true);

    const s1 = slate.frame();
    assert.equal(s1.selectedLayer, 2);
    assert.equal(s1.positions[2].x, startLayer2X);

    const s2 = slate.frame();
    assert.equal(s2.positions[0].x, startLayer0X);
    assert.equal(s2.positions[2].x, startLayer2X - 1);

    const s3 = slate.frame();
    assert.equal(s3.positions[2].x, startLayer2X - 2);
  } finally {
    slate.controller.destroy();
  }
});

test('S06-02: mounted view document keydown/keyup capture preserves intro OK tap followed by ArrowRight (ID0 and ID1)', () => {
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
      for (const l of [...this._listeners]) {
        if (l.type === ev.type) l.fn.call(this, ev);
      }
      return !ev.defaultPrevented;
    }
  }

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
    for (const id of [0, 1]) {
      let now = 5000;
      let seq = 0;
      const frames = new Map();
      const parent = doc.createElement('div');
      const session = new MiniGameSession({ id });
      const handle = mountMiniGame(parent, {
        session,
        nativeKeyRender: id === 0,
        nativeDryerInput: id === 1,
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
      });
      try {
        const stepFrame = (dt = 55) => {
          now += dt;
          const due = [...frames.values()];
          frames.clear();
          for (const fn of due) fn(now);
        };
        doc.dispatchEvent({ type: 'keydown', key: 'Enter', code: 'Enter', repeat: false });
        doc.dispatchEvent({ type: 'keyup', key: 'Enter', code: 'Enter' });
        doc.dispatchEvent({ type: 'keydown', key: 'ArrowRight', code: 'ArrowRight', repeat: false });

        stepFrame();
        assert.equal(session.snapshot().popup, -1, `mounted ID${id}: Render 1 dismisses intro popup`);
        assert.equal(session.snapshot().selected, 0);

        stepFrame();
        assert.equal(session.snapshot().selected, 1, `mounted ID${id}: Render 2 applies replacement ArrowRight`);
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

test('S06-02: ID0 pointer wall OK after a released key takes the latch at the touched region', () => {
  // MiniGame_checkTouchPoint 0x532a4..0x5334c: the ID0 branch stores the
  // touched region (strb [obj+1], 0x53338) and then calls MiniGame_KeyPressed
  // with -5 (mvn 0x53340, blx 0x53348..0x5334c). MiniGame_KeyReleased
  // 0x53f54..0x53f60 has already cleared _iKeyCode on the arrow key-up, so
  // the APK latches the touch OK and KeyProc 0x542ac hits the touched region
  // in that same Render.
  const h = createHarness(0, { popup: -1 });
  try {
    assert.equal(wallHitFromPoint(60, 128), 0, 'fixture point belongs to wall region 0');
    h.controller.routeKeyEvent(key('ArrowDown'));
    assert.equal(h.controller.routeKeyUp(key('ArrowDown')), true);
    assert.equal(h.controller.queueNativeWallPoint({ x: 60, y: 128 }), true);

    const r1 = h.frame();
    assert.equal(r1.selected, 0, 'pointer OK must own the latch at the touched region');
    assert.deepEqual(r1.counters, [1, 0, 0, 0, 0, 0], 'touched region 0 is hit at Render 1');

    const r2 = h.frame();
    assert.equal(r2.selected, 0);
    assert.deepEqual(r2.counters, [1, 0, 0, 0, 0, 0], 'released ArrowDown is not replayed after the pointer OK');
  } finally {
    h.controller.destroy();
  }
});

test('S06-02: ID0 pointer wall OK is dropped while the newest queued key is still held', () => {
  // MiniGame_KeyPressed 0x53ff0 latches only while _iKeyCode == -9999
  // (ldr 0x54010, cmp 0x54014, beq 0x54018, str 0x5402c) and
  // MiniGame_KeyReleased 0x53f20 writes -9999 for any key-up
  // (0x53f54..0x53f60). The ArrowDown tap is cleared by its key-up, the held
  // ArrowRight owns the latch, so the ID0 checkTouchPoint 0x532a4..0x5334c
  // KeyPressed(-5) (mvn 0x53340) returns at 0x54018 and KeyProc 0x542ac runs
  // ArrowRight from the touched region: selected 0 -> 1, no hit.
  const h = createHarness(0, { popup: -1 });
  try {
    assert.equal(wallHitFromPoint(60, 128), 0, 'fixture point belongs to wall region 0');
    h.controller.routeKeyEvent(key('ArrowDown'));
    assert.equal(h.controller.routeKeyUp(key('ArrowDown')), true);
    h.controller.routeKeyEvent(key('ArrowRight')); // still held
    assert.equal(h.controller.queueNativeWallPoint({ x: 60, y: 128 }), true);

    const r1 = h.frame();
    assert.equal(r1.selected, 1, 'held ArrowRight owns the latch from the touched region');
    assert.deepEqual(r1.counters, [0, 0, 0, 0, 0, 0], 'touch OK is dropped, no hit at Render 1');

    const r2 = h.frame();
    assert.equal(r2.selected, 1);
    assert.deepEqual(r2.counters, [0, 0, 0, 0, 0, 0], 'no hit after the held key acted');
  } finally {
    h.controller.destroy();
  }
});

test('S06-UNREL: popup touch OK replaces a latched acknowledge key and bumps the ID1 press revision', () => {
  // MiniGame_checkTouchPoint popup branch 0x53078..0x53088 calls
  // MiniGame_KeyPressed(-5). The port's approved touch acknowledgement
  // (ROP1-B130) re-latches that OK even when an acknowledge key already owns
  // the slot, so the ID1 draw-counter reset revision is bumped again.
  const h = createHarness(1);
  try {
    h.controller.routeKeyEvent(key('Enter'));
    assert.equal(h.controller._nativeDryerPressRevision, 1);
    h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter', touchAck: true });
    assert.equal(h.controller._nativeDryerPressRevision, 2,
      'touch OK replaces the latched Enter and admits a fresh confirm');
    assert.equal(h.controller._pendingNativeKey?.key, 'Enter');
    assert.equal(h.controller._pendingNativeKeyReleased, false);

    const r1 = h.frame();
    assert.equal(r1.popup, -1, 'single touch OK dismisses the intro popup');
  } finally {
    h.controller.destroy();
  }
});
