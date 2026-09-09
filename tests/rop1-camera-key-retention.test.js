import test from 'node:test';
import assert from 'node:assert/strict';
import { makeS05Host } from './helpers/s05-input-host.js';

// GameFrame_KeyPressed 0x3dc8c stores a first key without a camera guard.
// GameFrame_KeyProcess 0x3d7ac..0x3d7b4 returns before the 0x3d950 clear;
// after procCamera, the following Process dispatches -16 at 0x3d8f4 or
// -5 at 0x3d990. GameFrame_KeyReleased 0x3d048 cancels either pending key.
for (const kind of ['ok', 'menu']) {
  test(`S05-V01 ${kind} waits in the first-key slot through cursor scrolling`, () => {
    const h = makeS05Host();
    assert.equal(h.reserve().x, 110);
    if (kind === 'ok') h.c.advanceInput();
    else assert.equal(h.c.openNativeMenu(0, { keyboard: true }), true);
    assert.equal(h.session.nativeCursorInput?.key?.kind, kind);
    while (h.session.cursorCameraTarget !== null) {
      h.step();
      assert.equal(h.session.nativeCursorInput.key.kind, kind);
      assert.equal(h.menu.isOpen(), false);
      assert.equal(h.session.nativeCursorInput.confirmation, null);
    }
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null);
    if (kind === 'menu') assert.equal(h.menu.isOpen(), true);
    else assert.ok(h.session.nativeCursorInput.confirmation);
  });

  // S05-01: GameFrame_KeyReleased 0x3cfe4 stores -9999 on the key-up itself, so
  // a press released before the first camera-gated Process is already gone when
  // that Process (0x3d7ac..0x3d7b4) runs. The B90 latch and its reservation die
  // at the gate instead of replaying after the glide.
  test(`S05-01 keyup before the camera gate drops the unprocessed ${kind} press`, () => {
    const h = makeS05Host(); h.reserve();
    if (kind === 'ok') h.c.confirmAt(h.session.game.cursor);
    else h.c.openNativeMenu(0, { keyboard: true });
    // Approved ROP1-B69 (S18-05): only the matching UP matches the held raw key;
    // ok holds -5 (confirm) while the tab-0 menu holds -16 (cancel).
    h.c.releaseNativeRoomKey(kind === 'menu' ? 'cancel' : 'confirm');
    assert.equal(h.session.nativeCursorInput.pendingRelease, true);
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null, 'the gate Process ran after the key-up');
    assert.equal(h.session.nativeCursorInput.pendingRelease, false);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.notEqual(h.session.cursorCameraTarget, null, 'the pan is still in force');
    while (h.session.cursorCameraTarget !== null) h.step();
    h.step();
    assert.equal(h.menu.isOpen(), false, 'nothing opens after the pan');
    assert.equal(h.session.nativeCursorInput.confirmation, null, 'no OK motion starts');
  });
}

test('S05-V01 a later OK replaces the retained menu key instead of opening the menu', () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70..0x3dc80 keeps
  // one slot; the port lets the later OK replace the deferred menu key, so the
  // displaced menu reservation never opens.
  const h = makeS05Host(); h.reserve();
  h.c.timerRun = { running: false, remainingMs: 10000 };
  assert.equal(h.c.openNativeMenu(1, { keyboard: true }), true);
  h.c.confirmAt(h.session.game.cursor);
  assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  assert.equal(h.c.pendingNativeMenuOpen, null);
  while (h.session.cursorCameraTarget !== null) h.step();
  h.step();
  assert.equal(h.menu.isOpen(), false);
  assert.ok(h.session.nativeCursorInput.confirmation, 'the replacing OK starts its own motion');
});

test('S05-V01 stale request does not open a retained menu', () => {
  const h = makeS05Host(); h.reserve(); h.c.openNativeMenu(0, { keyboard: true });
  h.c.request++;
  while (h.session.cursorCameraTarget !== null) h.step();
  h.step();
  assert.equal(h.menu.isOpen(), false);
});

test('other packs keep immediate menu entry', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = makeS05Host({ pack });
    assert.equal(h.c.openNativeMenu(), true);
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.c.pendingNativeMenuOpen, null);
  }
});
