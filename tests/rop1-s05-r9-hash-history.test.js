// S05-01 (round 9): GameFrame_KeyPressed 0x3dc44 accepts any key when _iKeyCode
// is free (0x3dc70..0x3dc78); GameFrame_IsDirectionKey 0x3c43c returns 0 for '#'
// (35), so the non-direction tail 0x3dcbc..0x3dcd8 writes _iBKeyCode = 35 and
// _lBeforClickTime = _lMouseCTime. A subsequent direction press within 199ms
// (0x3dd04..0x3dd2c) therefore sees _iBKeyCode != rawKey and does NOT arm
// _bDoubleClick. Approved ROP1-B91 (S05-13) still removes the dead
// Map_changeDrawCollision 0x4ee80 toggle and _iKeyCode slot reservation.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { movePlayerCursor } from '../src/game/player-actions.js';
import { shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;
const hasUnicorn = Boolean(python) && spawnSync(python, [
  '-I', '-B', '-c',
  'import sys; from pathlib import Path; r = Path.cwd(); sys.path[:0] = [str(r / ".analysis/native-audit/deps"), str(r / ".analysis/rop1/unicorn-runtime")]; import elftools, unicorn',
], { cwd: root, encoding: 'utf8', windowsHide: true }).status === 0;

const helperScript = new vm.Script([
  'keyActionFor', 'isEditableKeyTarget', 'keyContextAllows',
  'moveSessionCursor', 'syncNativeCursorMovementMode',
  'openReferenceShortcut', 'escapeArming', 'toggleMinimap',
  'minimapToggleDecision', 'minimapModalPreventDefault', 'skipEntryAllows',
].map(name => fnSource(name)).join('\n'));
const keydownScript = new vm.Script(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`);
const keyupScript = new vm.Script(`(${listenerSource('keyup', 'releaseNativeRoomKey')})`);

function makeFixture(pack = 1) {
  const h = makeS05Host({ w: 350, h: 206, pack });
  const { c } = h;
  let now = 1000;
  Object.assign(c, {
    GAME_PACK: { id: pack },
    Date: { now: () => now },
    gameTouchClock: () => now,
    document: { activeElement: null },
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    movePlayerCursor,
    menuAcquireQueue: [],
    shortMenuLeafFor,
    playtimeMs: 0,
    nativeTitleReturnOwnsInput: () => false,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isNativeActivatableTarget: () => false,
    isEditingTarget: () => false,
    QUICK_SLOT: 0,
    saveToSlot() {},
  });
  helperScript.runInContext(c);
  const keydown = keydownScript.runInContext(c);
  const keyup = keyupScript.runInContext(c);
  return {
    ...h,
    setNow(t) { now = t; },
    down(key, code, extra = {}) {
      const ev = {
        type: 'keydown', key, code, repeat: false, shiftKey: key === '#',
        target: { tagName: 'BODY' }, preventDefault() { this.defaultPrevented = true; },
        ...extra,
      };
      keydown(ev);
      return ev;
    },
    up(key, code, extra = {}) {
      const ev = {
        type: 'keyup', key, code, repeat: false,
        target: { tagName: 'BODY' }, preventDefault() {},
        ...extra,
      };
      keyup(ev);
      return ev;
    },
  };
}

test('S05-01 APK GameFrame_KeyPressed 0x3dc44 stamps _iBKeyCode=35 on # and prevents Right-#-Right double-tap', {
  skip: hasUnicorn ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-r9-hash-native.py'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 60000,
  });
  assert.equal(result.status, 0, result.stderr);
  const native = JSON.parse(result.stdout);
  assert.deepEqual(native.arrow_control, { x1: 181, bkey: -4, slot: -9999, dbl: 1, x2: 221 });
  assert.deepEqual(native.arrow_with_hash, { x1: 181, bkey: 35, slot: -9999, dbl: 0, x2: 187 });
  assert.deepEqual(native.digit_control, { x1: 181, bkey: 54, slot: -9999, dbl: 1, x2: 221 });
  assert.deepEqual(native.digit_with_hash, { x1: 181, bkey: 35, slot: -9999, dbl: 0, x2: 187 });
});

for (const [label, key, code, expectedRaw] of [
  ['ArrowRight', 'ArrowRight', 'ArrowRight', -4],
  ['Digit6', '6', 'Digit6', 54],
]) {
  test(`S05-01 production idle # updates GameFrame key history so ${label}-#-${label} moves 6px instead of 40px`, () => {
    const control = makeFixture(1);
    assert.equal(control.session.snapshot().cursor.x, 175);
    control.setNow(1000); control.down(key, code);
    control.setNow(1010); control.c.processNativeCursorInput();
    assert.equal(control.session.snapshot().cursor.x, 181);
    control.setNow(1020); control.up(key, code);
    control.setNow(1150); control.down(key, code);
    assert.equal(control.session.nativeDirectionKeys.pendingDouble, true);
    control.setNow(1160); control.c.processNativeCursorInput();
    assert.equal(control.session.snapshot().cursor.x, 221);
    assert.equal(control.session.nativeCursorInput.movement?.motion, 3);

    const withHash = makeFixture(1);
    assert.equal(withHash.session.snapshot().cursor.x, 175);
    withHash.setNow(1000); withHash.down(key, code);
    withHash.setNow(1010); withHash.c.processNativeCursorInput();
    assert.equal(withHash.session.snapshot().cursor.x, 181);
    withHash.setNow(1020); withHash.up(key, code);

    withHash.setNow(1060);
    const hashEv = withHash.down('#', 'Digit3');
    assert.equal(hashEv.defaultPrevented, true);
    // Approved ROP1-B91 (S05-13): idle '#' still reserves nothing in _iKeyCode.
    assert.equal(withHash.session.nativeCursorInput.key, null);
    assert.equal(withHash.session.nativeDirectionKeys.currentRawKey, null);
    // GameFrame_KeyPressed 0x3dcbc..0x3dcd8: history records 35 at 1060.
    assert.equal(withHash.session.nativeDirectionKeys.previousRawKey, 35);
    assert.equal(withHash.session.nativeDirectionKeys.previousDownTime, 1060);

    withHash.setNow(1080); withHash.c.processNativeCursorInput();
    withHash.setNow(1090); withHash.up('#', 'Digit3');

    withHash.setNow(1150); withHash.down(key, code);
    assert.equal(withHash.session.nativeDirectionKeys.currentRawKey, expectedRaw);
    assert.equal(withHash.session.nativeDirectionKeys.pendingDouble, false);
    withHash.setNow(1160); withHash.c.processNativeCursorInput();
    assert.equal(withHash.session.snapshot().cursor.x, 187, 'ordinary 6px step, not 40px double-tap');
    assert.equal(withHash.session.nativeCursorInput.movement, null);
  });
}

test('S05-01 preserves Approved ROP1-B90 latched press and ROP1-B91 slot non-reservation', () => {
  const h = makeFixture(1);
  // Press and release ArrowRight before Process (latched under ROP1-B90), then press '#'
  h.setNow(1000); h.down('ArrowRight', 'ArrowRight');
  h.setNow(1020); h.up('ArrowRight', 'ArrowRight');
  assert.equal(h.session.nativeCursorInput.pendingRelease, true);
  h.setNow(1040); h.down('#', 'Digit3');
  assert.equal(h.session.nativeCursorInput.key?.dx, 1, 'B90 latched press is not displaced');
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, -4);
  assert.equal(h.session.nativeDirectionKeys.previousRawKey, 35);
  h.setNow(1055); h.c.processNativeCursorInput();
  assert.equal(h.session.snapshot().cursor.x, 181, 'B90 latched press still moves 6px');
  assert.equal(h.session.nativeCursorInput.key, null);
  h.setNow(1150); h.down('ArrowRight', 'ArrowRight');
  assert.equal(h.session.nativeDirectionKeys.pendingDouble, false);
  h.setNow(1160); h.c.processNativeCursorInput();
  assert.equal(h.session.snapshot().cursor.x, 187, 'intervening # still broke the double-tap');

  // Occupied menu slot stands when idle '#' arrives (ROP1-B91)
  h.setNow(2000); h.down('7', 'Digit7');
  assert.equal(h.session.nativeCursorInput.key?.kind, 'menu');
  assert.equal(h.session.nativeCursorInput.key?.nativeKey, 55);
  h.setNow(2020); h.down('#', 'Digit3');
  assert.equal(h.session.nativeCursorInput.key?.kind, 'menu');
  assert.equal(h.session.nativeCursorInput.key?.nativeKey, 55);

  // Packs 2-6 ignore Pack-1 NativeCursorInput history
  for (const pack of [2, 3, 4, 5, 6]) {
    const p = makeFixture(pack);
    p.down('#', 'Digit3');
    assert.equal(p.session.nativeDirectionKeys.previousRawKey, 0, `pack ${pack}`);
    assert.equal(p.session.nativeDirectionKeys.previousDownTime, 0, `pack ${pack}`);
  }
});
