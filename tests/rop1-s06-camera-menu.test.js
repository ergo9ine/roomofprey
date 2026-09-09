import test from 'node:test';
import assert from 'node:assert/strict';
import { makeS05Host } from './helpers/s05-input-host.js';

// GameFrame_KeyPressed 0x3dc70..0x3dc8c admits the first raw key even
// while getCameraState is nonzero. KeyProcess 0x3d7ac..0x3d7b4 returns
// before clearing it. Once stationary, 0x3d8f4..0x3d924 opens tab 0/1/2
// for raw -16/55/57 respectively.
for (const [tab, raw] of [[0, -16], [1, 55], [2, 57]]) {
  test(`S06-03 raw ${raw} survives camera motion and opens tab ${tab}`, () => {
    const h = makeS05Host();
    h.reserve();
    assert.ok(h.session.cursorCameraTarget);
    assert.equal(h.c.openNativeMenu(tab, { keyboard: true }), true);
    assert.equal(h.session.nativeCursorInput.key.nativeKey, raw);
    let ticks = 0;
    while (h.session.cursorCameraTarget !== null) {
      assert.ok(++ticks < 100, 'real VM camera converges');
      h.step();
      assert.equal(h.menu.isOpen(), false);
      assert.equal(h.session.nativeCursorInput.key.nativeKey, raw);
      assert.equal(h.c.pendingNativeMenuOpen.tab, tab);
    }
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null);
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.menu.snapshot().tab, tab);
  });

  // S05-01: GameFrame_KeyReleased 0x3cfe4 stores -9999 on the key-up itself, so
  // a press released before the first camera-gated Process is already gone when
  // that Process (0x3d7ac..0x3d7b4) runs; the deferred menu never opens.
  test(`S05-01 releasing raw ${raw} during the pan drops the deferred menu`, () => {
    const h = makeS05Host(); h.reserve();
    h.c.openNativeMenu(tab, { keyboard: true });
    h.c.releaseNativeRoomKey(({ '-16': 'cancel', 55: 'chars', 57: 'keywords' })[raw]);
    assert.equal(h.session.nativeCursorInput.pendingRelease, true,
      'no Process has seen this press, so ROP1-B90 latches it');
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null, 'the gate Process dropped the latch');
    assert.equal(h.c.pendingNativeMenuOpen, null);
    let ticks = 0;
    while (h.session.cursorCameraTarget !== null) {
      assert.ok(++ticks < 100);
      h.step();
      assert.equal(h.menu.isOpen(), false);
    }
    h.step();
    assert.equal(h.menu.isOpen(), false, 'nothing opens after the pan');
  });

  test(`S06-03 an unrelated raw UP keeps the deferred menu ${raw}`, () => {
    const h = makeS05Host(); h.reserve();
    h.c.openNativeMenu(tab, { keyboard: true });
    h.c.releaseNativeRoomKey('confirm');
    assert.equal(h.session.nativeCursorInput.key.nativeKey, raw,
      'a different key UP must not cancel the stored menu command');
    while (h.session.cursorCameraTarget !== null) h.step();
    h.step();
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.menu.snapshot().tab, tab);
  });
}
