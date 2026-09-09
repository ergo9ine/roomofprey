/** S22-01: Option/AltGr '#' and '*' reach the pack-1 minigame key latch. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMiniGame, createMiniGameController } from '../src/minigames/index.js';
import {
  isGuardedKeyEvent,
  lockKeyAction,
  minigameKeyAction,
  puzzleKeyAction,
  slateKeyAction,
  steamKeyAction,
  wallKeyAction,
} from '../src/minigames/input.js';

// Native rule: MainActivity.toWipiKey (DEX 0x3d634) maps KEYCODE_POUND -> 35
// and KEYCODE_STAR -> 42; MiniGame_KeyPressed 0x53ff0 latches any delivered
// key code into _iKeyCode when free (0x54010..0x5402c), and MiniGame_KeyProc
// 0x54464 ID3 table routes 35 -> layer 2 (0x54540 -> 0x54c38) and
// 42 -> layer 0 (0x5455c -> 0x54b88). The room path admits the same chord
// via altChordHashStar (src/app.js keyActionFor): altKey set, metaKey clear,
// no composition.

function harness(id, { nativeKeyRender = true, nativeDryerInput = false } = {}) {
  const session = createMiniGame(id);
  let t = 0;
  let nextId = 1;
  const pending = new Map();
  const scheduler = {
    requestFrame(cb) {
      const fid = nextId++;
      pending.set(fid, cb);
      return fid;
    },
    cancelFrame(fid) {
      pending.delete(fid);
    },
  };
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler,
    autoStart: true,
    nativeKeyRender,
    nativeDryerInput,
    onPaint: () => {},
    onTimerPause: () => {},
    onEffects: () => {},
    onExit: () => {},
  });
  const frame = (dt = 16) => {
    t += dt;
    const jobs = [...pending.values()];
    pending.clear();
    for (const cb of jobs) cb(t);
  };
  return { session, ctl, frame };
}

function toActive(h) {
  h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  h.frame(16);
  h.frame(16);
  assert.equal(h.session.snapshot().popup, -1);
}

describe('S22-01: Option/AltGr hash-star chord reaches the minigame latch', () => {
  it('slate Option # selects layer 2 through the native render path', () => {
    const h = harness(3);
    try {
      toActive(h);
      const r = h.ctl.routeKeyEvent({ key: '#', code: 'Digit3', altKey: true });
      assert.equal(r.handled, true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 2);
    } finally {
      h.ctl.destroy();
    }
  });

  it('slate AltGr * (Ctrl+Alt) selects layer 0 through the native render path', () => {
    const h = harness(3);
    try {
      toActive(h);
      // Move to layer 2 first so layer 0 is observable.
      h.ctl.routeKeyEvent({ key: '#', code: 'Digit3' });
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 2);
      const r = h.ctl.routeKeyEvent({ key: '*', code: 'Digit8', altKey: true, ctrlKey: true });
      assert.equal(r.handled, true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 0);
    } finally {
      h.ctl.destroy();
    }
  });

  it('key-up carrying altKey releases the latched Option # and the frame still applies layer 2', () => {
    const h = harness(3);
    try {
      toActive(h);
      assert.equal(h.ctl.routeKeyEvent({ key: '#', code: 'Digit3', altKey: true }).handled, true);
      assert.equal(h.ctl.routeKeyUp({ key: '#', code: 'Digit3', altKey: true }), true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 2);
      assert.equal(h.ctl._pendingNativeKey, null);
    } finally {
      h.ctl.destroy();
    }
  });

  it('another minigame (ID0) latches the Option # chord as the native first key', () => {
    const h = harness(0);
    try {
      const r = h.ctl.routeKeyEvent({ key: '#', code: 'Digit3', altKey: true });
      assert.equal(r.handled, true);
      assert.deepEqual(h.ctl._pendingNativeKey, { key: '#', code: 'NumpadSubtract' });
    } finally {
      h.ctl.destroy();
    }
  });

  it('the dryer branch (ID1 nativeDryerInput) latches the Option # chord too', () => {
    const h = harness(1, { nativeKeyRender: false, nativeDryerInput: true });
    try {
      const r = h.ctl.routeKeyEvent({ key: '#', code: 'Digit3', altKey: true });
      assert.equal(r.handled, true);
      assert.deepEqual(h.ctl._pendingNativeKey, { key: '#', code: 'NumpadSubtract' });
    } finally {
      h.ctl.destroy();
    }
  });

  it('slateKeyAction maps the raw AltGr chord to a layer action', () => {
    assert.deepEqual(
      slateKeyAction({ key: '#', code: 'Digit3', altKey: true }),
      { kind: 'layer', layer: 2, allowRepeat: false },
    );
    assert.deepEqual(
      slateKeyAction({ key: '*', code: 'Digit8', altKey: true, ctrlKey: true }),
      { kind: 'layer', layer: 0, allowRepeat: false },
    );
  });

  it('literal # beats a NumpadMultiply alias; literal * beats a NumpadSubtract alias', () => {
    const h = harness(3);
    try {
      toActive(h);
      h.ctl.routeKeyEvent({ key: '0', code: 'Digit0' });
      h.frame(16);
      h.ctl.routeKeyUp({ key: '0', code: 'Digit0' });
      h.frame(16);
      const downHash = h.ctl.routeKeyEvent({ key: '#', code: 'NumpadMultiply', altKey: true, ctrlKey: true });
      assert.equal(downHash.handled, true);
      assert.deepEqual(h.ctl._pendingNativeKey, { key: '#', code: 'NumpadSubtract' });
      assert.equal(h.ctl.routeKeyUp({ key: 'Unidentified', code: 'NumpadMultiply' }), true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 2);
      assert.equal(h.ctl._pendingNativeKey, null);
      const downStar = h.ctl.routeKeyEvent({ key: '*', code: 'NumpadSubtract', altKey: true, ctrlKey: true });
      assert.equal(downStar.handled, true);
      assert.deepEqual(h.ctl._pendingNativeKey, { key: '*', code: 'NumpadMultiply' });
      assert.equal(h.ctl.routeKeyUp({ key: 'Unidentified', code: 'NumpadSubtract' }), true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 0);
      assert.equal(h.ctl._pendingNativeKey, null);
    } finally {
      h.ctl.destroy();
    }
  });

  it('slateKeyAction resolves literals before code aliases and still maps physical-only aliases', () => {
    assert.deepEqual(
      slateKeyAction({ key: '#', code: 'NumpadMultiply', altKey: true, ctrlKey: true }),
      { kind: 'layer', layer: 2, allowRepeat: false },
    );
    assert.deepEqual(
      slateKeyAction({ key: '*', code: 'NumpadSubtract', altKey: true, ctrlKey: true }),
      { kind: 'layer', layer: 0, allowRepeat: false },
    );
    assert.deepEqual(
      slateKeyAction({ key: 'Unidentified', code: 'NumpadMultiply' }),
      { kind: 'layer', layer: 0, allowRepeat: false },
    );
    assert.deepEqual(
      slateKeyAction({ key: 'Unidentified', code: 'NumpadSubtract' }),
      { kind: 'layer', layer: 2, allowRepeat: false },
    );
  });

  it('literal # beats Space and literal * beats Escape through the controller and raw mapper', () => {
    const hashSpace = { key: '#', code: 'Space', altKey: true, ctrlKey: true };
    const starEscape = { key: '*', code: 'Escape', altKey: true, ctrlKey: true };
    assert.deepEqual(slateKeyAction(hashSpace), { kind: 'layer', layer: 2, allowRepeat: false });
    assert.deepEqual(slateKeyAction(starEscape), { kind: 'layer', layer: 0, allowRepeat: false });

    const intro = harness(0);
    try {
      const down = intro.ctl.routeKeyEvent(hashSpace);
      assert.equal(down.handled, true);
      assert.deepEqual(intro.ctl._pendingNativeKey, { key: '#', code: 'NumpadSubtract' });
      intro.frame(16);
      assert.equal(intro.session.snapshot().popup, 0);
      assert.equal(intro.ctl.routeKeyUp({ key: 'Unidentified', code: 'Space' }), true);
      intro.frame(16);
      assert.equal(intro.ctl._pendingNativeKey, null);
      assert.equal(intro.session.snapshot().popup, 0);
    } finally {
      intro.ctl.destroy();
    }

    const slate = harness(3);
    try {
      toActive(slate);
      slate.ctl.routeKeyEvent({ key: '0', code: 'Digit0' });
      slate.frame(16);
      assert.equal(slate.session.snapshot().selectedLayer, 1);
      slate.ctl.routeKeyUp({ key: '0', code: 'Digit0' });
      slate.frame(16);
      const down = slate.ctl.routeKeyEvent(starEscape);
      assert.equal(down.handled, true);
      assert.deepEqual(slate.ctl._pendingNativeKey, { key: '*', code: 'NumpadMultiply' });
      assert.equal(slate.ctl.routeKeyUp({ key: 'Unidentified', code: 'Escape' }), true);
      slate.frame(16);
      assert.equal(slate.session.snapshot().selectedLayer, 0);
      assert.equal(slate.ctl.finished, false);
      assert.equal(slate.ctl._pendingNativeKey, null);
    } finally {
      slate.ctl.destroy();
    }
  });

  it('raw literal # on an arrow code selects layer 2, not movement', () => {
    assert.deepEqual(
      slateKeyAction({ key: '#', code: 'ArrowLeft', altKey: true, ctrlKey: true }),
      { kind: 'layer', layer: 2, allowRepeat: false },
    );
    assert.deepEqual(
      slateKeyAction({ key: '*', code: 'ArrowRight', altKey: true, ctrlKey: true }),
      { kind: 'layer', layer: 0, allowRepeat: false },
    );
    const h = harness(3);
    try {
      toActive(h);
      h.ctl.routeKeyEvent({ key: '0', code: 'Digit0' });
      h.frame(16);
      h.ctl.routeKeyUp({ key: '0', code: 'Digit0' });
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 1);
      const down = h.ctl.routeKeyEvent({ key: '#', code: 'ArrowLeft', altKey: true, ctrlKey: true });
      assert.equal(down.handled, true);
      h.frame(16);
      assert.equal(h.session.snapshot().selectedLayer, 2);
    } finally {
      h.ctl.destroy();
    }
  });

  it('the shared guard keeps rejecting symbol chords; legacy mappers do not digit-ify them', () => {
    const hash5 = { key: '#', code: 'Digit5', altKey: true, ctrlKey: true };
    const star8 = { key: '*', code: 'Digit8', altKey: true, ctrlKey: true };
    assert.equal(isGuardedKeyEvent(hash5), true);
    assert.equal(isGuardedKeyEvent(star8), true);
    assert.equal(wallKeyAction(hash5), null);
    assert.equal(steamKeyAction(hash5), null);
    assert.equal(puzzleKeyAction(hash5), null);
    assert.equal(lockKeyAction(hash5), null);
    assert.equal(wallKeyAction(star8), null);
    assert.equal(steamKeyAction(star8), null);
    assert.equal(puzzleKeyAction(star8), null);
    assert.equal(lockKeyAction(star8), null);
    assert.equal(minigameKeyAction(0, hash5, { popup: 0 }), null);
    assert.equal(wallKeyAction({ key: '#', code: 'Digit5', altKey: true, target: { tagName: 'INPUT' } }), null);
    assert.equal(slateKeyAction({ key: '#', code: 'Digit3', altKey: true, target: { tagName: 'INPUT' } }), null);
  });

  it('legacy ID0 controller keeps the instructions popup on AltGr # over Digit5', () => {
    const h = harness(0, { nativeKeyRender: false, nativeDryerInput: false });
    try {
      assert.equal(h.session.snapshot().popup, 0);
      const before = h.session.snapshot();
      const r = h.ctl.routeKeyEvent({ key: '#', code: 'Digit5', altKey: true, ctrlKey: true });
      assert.equal(r.handled, false);
      assert.deepEqual(h.session.snapshot(), before);
      assert.equal(h.session.snapshot().popup, 0);
    } finally {
      h.ctl.destroy();
    }
  });

  it('every other Ctrl/Alt/Meta/composing chord stays rejected', () => {
    const h = harness(3);
    try {
      toActive(h);
      const rejected = [
        ['Ctrl+C', { key: 'c', code: 'KeyC', ctrlKey: true }],
        ['Alt+letter', { key: 'a', code: 'KeyA', altKey: true }],
        ['Alt+Tab-like', { key: 'Tab', code: 'Tab', altKey: true }],
        ['Ctrl-only #', { key: '#', code: 'Digit3', ctrlKey: true }],
        ['Meta #', { key: '#', code: 'Digit3', altKey: true, metaKey: true }],
        ['composing #', { key: '#', code: 'Digit3', altKey: true, isComposing: true }],
        ['editable #', { key: '#', code: 'Digit3', altKey: true, target: { tagName: 'INPUT' } }],
      ];
      for (const [name, ev] of rejected) {
        const r = h.ctl.routeKeyEvent(ev);
        assert.equal(r.handled, false, `${name} must stay rejected`);
        assert.equal(h.ctl._pendingNativeKey, null, `${name} must not latch`);
        assert.equal(h.session.snapshot().selectedLayer, 0, `${name} must not change layer`);
      }
    } finally {
      h.ctl.destroy();
    }
  });
});
