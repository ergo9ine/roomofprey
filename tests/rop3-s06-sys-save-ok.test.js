/** S06-09: OK on a manual-save notice routes through live SysMenu row, not saves.handleKey when cursor != 1.
 *
 *  Native:
 *  - SysMenu_KeyPressed @0x59600: settled-paper switch has no _iSaveStep check;
 *    UP/DOWN call MenuFrame_keyUpDown @0x5977c, and OK reads _sysMenu.cur @0x59770
 *    and tails SysMenu_select(cur) @0x59778.
 *  - SysMenu_select @0x5674c: Row 1 handles save step at 0x56774..0x56838; row 2
 *    calls HelpMenu_OnMsgOpen(1) and sets UI7 at 0x567b8..0x567c8.
 *  - The port previously intercepted all mapped 'OK' keys on a completed manual save notice,
 *    preventing DOWN -> OK from opening Help.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext, listenerSource, invoke } from './helpers/host-input-source.js';

test('S06-09: manual save completed notice allows DOWN then OK to activate Help row', () => {
  let menuKeyCall = null;
  let savesKeyCall = null;
  const leaf = { kind: 'sys', cursor: 1, subLeaf: null };
  const context = hostContext(3, {
    rop3GameStarted: true,
    gate: { isCurrent: () => true },
    token: 7,
    isEditableKeyTarget: () => false,
    rop3InputLive: () => true,
    rop3Shell: { menu: {}, leaf },
    rop3: {
      session: {
        snapshot: () => ({}),
      },
    },
    rop3Host: {
      audio: { noteGesture() {}, handle() {} },
      saves: {
        quickSavePopup: { deferred: false },
        status: () => ({ quickSaveState: 0 }),
        handleKey: (k) => { savesKeyCall = k; return { step: 0 }; },
      },
      menu: {
        status: () => ({ popup: false }),
        handleKey: (k) => {
          menuKeyCall = k;
          if (k === 'down') {
            leaf.cursor = 2;
            return 'cursor:2';
          }
          if (k === 'OK') {
            return 'sys:help';
          }
          return 'none';
        },
      },
    },
  });

  const listener = listenerSource('keydown', 'manualSys');

  // Send DOWN: moves cursor from 1 to 2
  invoke(context, listener, { key: 'ArrowDown', preventDefault() {}, stopPropagation() {} });
  assert.equal(menuKeyCall, 'down');
  assert.equal(leaf.cursor, 2, 'cursor moved to Help row (2)');
  assert.equal(savesKeyCall, null, 'saves.handleKey not called for DOWN');

  // Send OK: should activate Help (row 2), not be intercepted by saves.handleKey
  menuKeyCall = null;
  savesKeyCall = null;
  invoke(context, listener, { key: 'Enter', preventDefault() {}, stopPropagation() {} });

  assert.equal(savesKeyCall, null, 'SysMenu_KeyPressed @0x59600 tails SysMenu_select without _iSaveStep interception for row 2');
  assert.equal(menuKeyCall, 'OK', 'menu.handleKey receives OK for current row');
  assert.equal(context.canvas.dataset.rop3SoftkeyTap, 'key:OK:menu:sys:help');
});

test('S06-09: manual save completed notice with cursor on row 1 closes the save notice', () => {
  let menuKeyCall = null;
  let savesKeyCall = null;
  const leaf = { kind: 'sys', cursor: 1, subLeaf: null };
  const context = hostContext(3, {
    rop3GameStarted: true,
    gate: { isCurrent: () => true },
    token: 7,
    isEditableKeyTarget: () => false,
    rop3InputLive: () => true,
    rop3Shell: { menu: {}, leaf },
    rop3: {
      session: {
        snapshot: () => ({}),
      },
    },
    rop3Host: {
      audio: { noteGesture() {}, handle() {} },
      saves: {
        quickSavePopup: { deferred: false },
        status: () => ({ quickSaveState: 0 }),
        handleKey: (k) => { savesKeyCall = k; return { step: 0 }; },
      },
      menu: {
        status: () => ({ popup: false }),
        handleKey: (k) => {
          menuKeyCall = k;
          // SysMenu_select @0x5674c row 1 closes the standing notice.
          if (k === 'OK' && (leaf.cursor ?? 0) === 1) {
            savesKeyCall = 'OK';
            return 'sys:save:close';
          }
          return 'none';
        },
      },
    },
  });

  const listener = listenerSource('keydown', 'manualSys');

  // Direct OK on row 1 reaches SysMenu_select through the live menu handler
  invoke(context, listener, { key: 'Enter', preventDefault() {}, stopPropagation() {} });
  assert.equal(menuKeyCall, 'OK', 'SysMenu_KeyPressed @0x59768 dispatches OK to SysMenu_select(curSel)');
  assert.equal(savesKeyCall, 'OK', 'SysMenu_select row 1 closes the save notice');
  assert.equal(context.canvas.dataset.rop3SoftkeyTap, 'key:OK:menu:sys:save:close');
});

