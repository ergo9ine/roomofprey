/** S11-V02 — A room shortcut can open a menu before an acknowledged acquisition event retires.
 *
 *  Native re-derivation (guest3.arm32):
 *   - EventMgr_OnMsgEvent @0x41f54 installs EventMgr_Proc, EventMgr_Render, and
 *     EventMgr_KeyPressed as active callbacks (@0x41f84-@0x41fb4).
 *   - When OK is pressed on an acquisition popup, EventMgr_KeyPressed @0x4964c
 *     calls closeEvtPopup (@0x497fc).
 *   - If key 0x37 ('7', MissionMenu) arrives before the next render tick:
 *     EventMgr_KeyPressed checks cmp r6, #0x23 at 0x49740; bne @0x49744 rejects 0x37.
 *   - GameFrame callbacks are only reinstalled when EventMgr drains at the tail
 *     of EventMgr_tickEvent @0x4bfd0.
 *
 *  Port defect:
 *   - dismissPopup() sets wait = null immediately while _popupRetirePending = true
 *     and funcQueue has remaining bytecode (e.g. [{ id: 40, pc: 1 }]).
 *   - With wait == null, the room shortcut route in keydown sent 7 to rop3Session.hudKey,
 *     which fell through to hudKeyArm and opened the mission menu immediately.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { fnSource, exprSource } from './helpers/host-input-source.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S11-V02 native words: EventMgr_KeyPressed rejects non-OK/non-skip keys like 0x37', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // EventMgr_KeyPressed @0x4964c:
  // 0x49740 cmp r6, #0x23
  assert.equal(BIN.readUInt32LE(0x49740), 0xe3560023, 'cmp r6, #0x23 @0x49740');
  // 0x49744 bne #0x4967c
  assert.equal(BIN.readUInt32LE(0x49744), 0x1affffcc, 'bne 0x4967c @0x49744');
});

test('S11-V02: room shortcuts are blocked while an acknowledged acquisition event retires', () => {
  const shell = { leaf: null, menu: null };
  const dataset = {};

  const session = {
    wait: null,
    popup: null,
    _tickSeq: 1,
    _popupAckedSeq: 1,
    _popupRetirePending: true,
    funcQueue: [{ id: 40, pc: 1 }],
    popupAckedThisFrame() {
      return (this._popupAckedSeq | 0) === (this._tickSeq | 0);
    },
    dismissPopup() {
      this.popup = null;
      this.wait = null;
      this._popupAckedSeq = this._tickSeq | 0;
      this._popupRetirePending = true;
    },
    world3KeyDown: () => false,
  };

  const context = vm.createContext({
    canvas: { dataset, width: 240, height: 400 },
    rop3Shell: shell,
    rop3: { session },
    rop3GameStarted: true,
    rop3WorldNav: null,
    rop3ResetWorldNav: () => {},
    rop3PublishIdleNav: () => {},
    rop3RoomKeyGateOpen: () => true,
    rop3NotebookKeyNative: () => {},
    rop3CloseGameMenu: () => {},
    rop3OpenLeaf: (kind) => {
      shell.leaf = { kind };
    },
    rop3CloseLeaf: () => {},
    rop3WaitKeySync: (snap, mapped) => {
      if (session._popupRetirePending || session.popupAckedThisFrame?.()) {
        return mapped === 'OK' ? 'popup:ack-wait' : 'event-blocked';
      }
      return null;
    },
  });

  const rop3SessionObj = vm.runInContext(`(${exprSource('rop3Session')})`, context);
  context.rop3Session = rop3SessionObj;

  // Simulate popup acknowledgement
  session.dismissPopup();
  assert.equal(session.wait, null, 'wait is null after dismiss');
  assert.equal(session._popupRetirePending, true, 'retire pending flag is set');

  // Attempt to invoke room shortcut '7' (MissionMenu, 0x37) before the event drains
  const out = rop3SessionObj.hudKey(0x37);

  assert.equal(out, 'event-blocked', 'hudKey must return event-blocked while event is retiring');
  assert.equal(shell.leaf, null, 'mission leaf must NOT open while event is retiring');
  assert.equal(dataset.rop3MenuKey, 'hud:0x37:event-blocked', 'dataset reflects event-blocked');
});
