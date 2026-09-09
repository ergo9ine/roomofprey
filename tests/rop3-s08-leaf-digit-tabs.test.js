/** S08-11: 1/3 stay live while the Options/System main sheet is mounted.
 *
 *  Native OptMainMenu_KeyPressed 0x59da0: the 0x31/0x33 table entries reach
 *  0x59ef4 (save changed settings) then GameMenu_LeftRight @0x59f00.
 *  SysMenu_KeyPressed 0x59600: the same digits reach GameMenu_LeftRight after
 *  the moving-paper gate. GameMenu_LeftRight 0x56318 remaps 1/3 to LEFT/RIGHT,
 *  wraps the five-tab cursor (0x56348) and opens the resulting leaf (0x56390).
 *
 *  The port's DOM keydown only forwarded unmapped digits when NO leaf was
 *  open (`rop3Shell.menu && !rop3Shell.leaf`), so a mounted Options/System
 *  sheet never saw them even though menuKey already implements the arm.
 *
 *  This test executes the REAL keydown callback extracted from app.js with the
 *  shell snapshots and reads which key the menu seam received.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import { listenerSource } from './helpers/host-input-source.js';

const callback = listenerSource('keydown', 'rop3SkipEntryAllows');

function press(key, shell) {
  const calls = [];
  const context = vm.createContext({
    gate: { isCurrent: () => true },
    token: 7,
    rop3InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop3Host: {
      audio: { noteGesture() {} },
      saves: { quickSavePopup: null },
      menu: { handleKey: (k) => { calls.push(k); return `key:${k}`; } },
    },
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: shell,
    rop3: { session: { snapshot: () => ({ error: false, wait: null }) } },
    rop3RoomKeyGateOpen: () => true,
    canvas: { dataset: {} },
    rop3Session: { hudKey() {} },
    rop3IdleCursorReset: () => 'idle',
  });
  const event = { key, preventDefault() {}, stopPropagation() {}, target: null };
  vm.runInContext(`(${callback})`, context)(event);
  return { calls, dataset: context.canvas.dataset };
}

test('a mounted System main sheet receives the 1/3 tab keys', () => {
  const sys = press('3', { menu: { tab: 4 }, leaf: { kind: 'sys', cursor: 0 } });
  assert.deepEqual(sys.calls, ['3']);
  assert.equal(sys.dataset.rop3SoftkeyTap, 'key:3:key:3');
});

test('a mounted Options main sheet receives the 1/3 tab keys', () => {
  const opt = press('1', { menu: { tab: 3 }, leaf: { kind: 'opt', st: { page: 'main' }, cursor: 0 } });
  assert.deepEqual(opt.calls, ['1']);
});

test('the parent strip still receives the digits; sub-leaves stay outside the arm', () => {
  const strip = press('1', { menu: { tab: 0 }, leaf: null });
  assert.deepEqual(strip.calls, ['1']);
  const help = press('1', { menu: { tab: 4 }, leaf: { kind: 'sys', subLeaf: 'help' } });
  assert.deepEqual(help.calls, []);
});
