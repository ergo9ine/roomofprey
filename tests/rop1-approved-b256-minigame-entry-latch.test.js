// Approved ROP1-B256 (S13-Y01): Pack 1 starts every minigame with an empty
// key latch. Native room, event and minigame share _iKeyCode (0x8bdf0):
// GameFrame_checkTouchPoint 0x3c90c stores a HUD MENU tap (-16) and
// GameFrame_KeyProcess 0x3d958..0x3d978 keeps a held direction across the OK
// motion, while the entry chain (EventMgr_tickEvent 0x395e4 ->
// MiniGame_LoadMiniGame 0x538d4 -> LoadRes 0x561d0 -> Initialize 0x55864)
// never clears it. The first MiniGame_KeyProc 0x542f0..0x54310 then consumes
// -16/-5 and MiniGame_Render's popup branch 0x5500c at 0x5505c skips the
// instruction popup; a held direction blocks the first OK (and every Break
// tap, because MainFrame_setTouchReleaseTime 0x4e0f4 only clears id 1).
// The port already starts mountMinigame with controller._pendingNativeKey
// null, so popup 0 is painted and the first OK/tap acknowledges it. This test
// pins that approved behaviour (it passes at the base too).
//
// Reachability is the shipped Break launch: map 17 function chunk 7 is
// 25 ff 09 13 00 -> opcode 0x13 (19) id 0.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { miniHost } from './helpers/s21-mini-host.js';
import { NativeCursorInput } from '../src/game/player-actions.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));

class SyntheticKeyEvent extends Event {
  constructor(type, init = {}) {
    super(type, { bubbles: true, cancelable: true, composed: true });
    this.key = init.key ?? '';
    this.code = init.code ?? (/^\d$/.test(this.key) ? `Digit${this.key}` : this.key);
    this.repeat = init.repeat ?? false;
    this.location = 0;
    this.ctrlKey = false;
    this.altKey = false;
    this.metaKey = false;
    this.shiftKey = false;
    this.isComposing = false;
  }
}

class SyntheticPointerEvent extends Event {
  constructor(type, init = {}) {
    super(type, { bubbles: true, cancelable: true, composed: true });
    this.pointerId = init.pointerId ?? 1;
    this.isPrimary = true;
    this.button = 0;
    this.clientX = init.clientX ?? 120;
    this.clientY = init.clientY ?? 200;
  }
}

const walk = (root, pred, out = []) => {
  if (pred(root)) out.push(root);
  for (const c of root.children || []) walk(c, pred, out);
  return out;
};
const byClass = (root, cls) => walk(root, (n) => String(n.className || '').split(' ').includes(cls));

function roomLatch(kind) {
  const latch = new NativeCursorInput();
  const key = kind === 'menu'
    ? { kind: 'menu', nativeKey: -16 }
    : { kind: 'direction', dx: 1, dy: 0, nativeKey: -4 };
  if (!latch.queueKey({ ...key })) latch.key = { ...key };
  return latch;
}

describe('Approved ROP1-B256: minigame entry starts with an empty key latch', () => {
  it('the shipped Break launch is map 17 function chunk 7 opcode 19 id 0', () => {
    const map = mapsJson.maps.find((entry) => entry.id === 17);
    assert.ok(map, 'map 17 is shipped');
    const chunk = map.functions.chunks.find((entry) => entry.id === 7);
    assert.equal(chunk.hex, '25ff091300');
    assert.equal(chunk.hex.slice(6, 8), '13', 'opcode 0x13 = minigame handoff');
    assert.equal(chunk.hex.slice(8, 10), '00', 'Break (ID0)');
  });

  for (const kind of ['menu', 'direction']) {
    it(`a room ${kind} key never latches into the minigame: popup 0 is painted, first OK and Break taps work`, async (t) => {
      const h = await miniHost(t, 0);
      const c = h.c;
      // The room's shared latch is occupied when the event hands the frame to
      // the minigame (native _iKeyCode keeps the MENU tap / held direction).
      const latch = roomLatch(kind);
      c.session.nativeCursorInput = latch;
      // Count popup glyph paints to prove the instruction box really painted.
      const baseAssets = c.minigameAssets();
      let glyphs = 0;
      c.minigameAssets = () => ({ ...baseAssets, font: { drawGlyph() { glyphs += 1; } } });

      const loading = c.mountMinigame(0);
      assert.ok(c.mg?.controller, 'the real mountMinigame installed the controller');
      assert.equal(c.mg.controller._pendingNativeKey, null,
        'a fresh minigame latch, not the room _iKeyCode');
      assert.equal(c.mg.session.snapshot().popup, 0);
      assert.equal(latch.key?.kind, kind === 'menu' ? 'menu' : 'direction',
        'the room latch itself is untouched by the entry (native clears nothing)');

      await h.release();
      await loading;
      glyphs = 0;
      const clock = { t: 100000 };
      const pump = (dt = 50) => {
        clock.t += dt;
        const cb = c.frameLoop.miniFrame;
        c.frameLoop.miniFrame = null;
        if (typeof cb === 'function') cb(clock.t);
      };
      // First complete frame after art: popup 0 is on screen.
      pump();
      assert.equal(c.mg.session.snapshot().popup, 0);
      assert.ok(glyphs > 0, 'the instruction popup text was painted on the first Render');
      assert.deepEqual(c.mg.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);

      // First OK acknowledges the popup (native KeyProc -5 arm 0x54390).
      globalThis.document.dispatchEvent(new SyntheticKeyEvent('keydown', { key: 'Enter', code: 'Enter' }));
      pump();
      globalThis.document.dispatchEvent(new SyntheticKeyEvent('keyup', { key: 'Enter', code: 'Enter' }));
      assert.equal(c.mg.session.snapshot().popup, -1, 'the first OK closes the painted popup');
      assert.deepEqual(c.mg.session.snapshot().counters, [0, 0, 0, 0, 0, 0],
        'the acknowledge is not a hit');

      // Break taps work immediately: tap the first wall's native center.
      const canvas = c.mg.view.currentCanvas();
      canvas.dispatchEvent(new SyntheticPointerEvent('pointerdown', { clientX: 90, clientY: 151 }));
      pump();
      canvas.dispatchEvent(new SyntheticPointerEvent('pointerup', { clientX: 90, clientY: 151 }));
      assert.deepEqual(c.mg.session.snapshot().counters, [1, 0, 0, 0, 0, 0],
        'the first tap after entry hits wall 1');
    });
  }
});
