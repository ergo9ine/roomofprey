/**
 * S22-K05 / Approved ROP1-B198: the keypad DOWN digit acknowledges a
 * dialogue, a script delay and an ordinary acquisition popup like DPAD_DOWN.
 *
 * Native EventMgr_KeyPressed 0x378fc accepts in its non-select branch only
 * OK (-5 / 0x35 via isOkKey 0x51628), raw DPAD_DOWN (-2, `cmn r6,#2` at
 * 0x379a4) and '#' (0x379ac); ASCII '8' (0x38) returns at 0x37920. Every
 * sibling owner pairs the two direction codes in key_UpDown 0x515f0:
 * -1/0x32 and -2/0x38. The APK therefore ignores the keypad DOWN digit here.
 * Owner decision 2026-10-28 (all pack-1 original bugs improved): the port
 * reproduces the APK today and now accepts the keypad DOWN digit as well.
 * Under the approved PC numpad map digit 2 is DOWN, so Digit2 and Numpad2
 * (both NumLock forms) acknowledge; the UP digit and all other digits keep
 * their native behaviour. The test drives the real app.js keydown listener
 * and the real GameSession.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { dismissAcquisition, isRoomIdle } from '../src/game/player-actions.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { acquisitionIdentityOf, isOrdinaryPopupAckEvent, popupAckStillValid } from '../src/ui/native-acquisition.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const BODY = { tagName: 'BODY' };

function map(id, command) {
  return {
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  };
}

function makeHost(command) {
  const session = new GameSession({
    mapsJson: { maps: [map(106, [...command, 14, 4]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);
  const c = {
    document: { activeElement: null },
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    catalogs,
    request: 1,
    gate: { isCurrent: token => token === 1 },
    sessionPopupSeq: 0,
    lastSnap: session.snapshot(),
    halt: null,
    paused: false,
    mg: null,
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    menuAcquireQueue: [],
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isOrdinaryPopupAckEvent,
    isRoomIdle,
    transferDraft: null,
    paintOwner: { busy: () => false },
    pendingActions: [],
    runAction: (_label, action) => action(1),
    acquisitionIdentityOf,
    popupAckStillValid,
    dismissAcquisition,
    notify: () => {},
    lastPanelSig: null,
    syncChrome: () => {},
    unlockAudio: () => {},
    pageIndex: 0,
    revealShown: 0,
    pagesCache: { key: '', pages: [] },
    tickDialogueReveal: () => {},
  };
  vm.createContext(c);
  vm.runInContext([
    fnSource('dismissPopupOfType'),
    fnSource('advanceInput'),
    fnSource('keyActionFor'),
    fnSource('isEditableKeyTarget'),
    fnSource('keyContextAllows'),
  ].join('\n'), c);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  const press = (key, code) => keydown({
    type: 'keydown', key, code, repeat: false,
    ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    shiftKey: false, target: BODY, activeElement: null,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
  });
  return { session, press };
}

const OWNERS = [
  { name: 'dialogue', command: [34, 7, 34, 8], acked: s => s.hasPendingNativeWaitAck() && s.nativeWaitAck?.kind === 'dialogue' },
  { name: 'delay', command: [14, 4], acked: s => s.delayTicks === 0 },
  { name: 'acquisition type0', command: [23, 0], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
  { name: 'acquisition type1', command: [53, 0, 1], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
  { name: 'acquisition type2', command: [56, 0, 2], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
];

const DOWN_DIGIT_FORMS = [
  ['Digit2', '2', 'Digit2'],
  ['Numpad2 NumLock-on', '2', 'Numpad2'],
  ['Numpad2 NumLock-off', 'ArrowDown', 'Numpad2'],
  // Shift changes .key but not the physical Digit2 code: still the digit.
  ['Shift+Digit2', '@', 'Digit2'],
];

test('S22-K05 keypad DOWN digit acknowledges dialogue, delay and acquisition popups', () => {
  for (const owner of OWNERS) {
    for (const [label, key, code] of DOWN_DIGIT_FORMS) {
      const h = makeHost(owner.command);
      h.press(key, code);
      assert.equal(owner.acked(h.session), true, `${owner.name}: ${label}`);
    }
  }
});

test('S22-K05 real ArrowDown still acknowledges and the UP digit still does not', () => {
  for (const owner of OWNERS) {
    const down = makeHost(owner.command);
    down.press('ArrowDown', 'ArrowDown');
    assert.equal(owner.acked(down.session), true, `${owner.name}: ArrowDown`);
    for (const [key, code] of [['ArrowUp', 'ArrowUp'], ['ArrowUp', 'Numpad8'], ['8', 'Numpad8'], ['8', 'Digit8']]) {
      const up = makeHost(owner.command);
      up.press(key, code);
      assert.equal(owner.acked(up.session), false, `${owner.name}: ${key}/${code}`);
    }
  }
});

test('S22-K05 no other digit acknowledges (OK digit 5 keeps its native OK role)', () => {
  for (const owner of OWNERS) {
    for (const digit of ['0', '1', '3', '4', '6', '7', '9']) {
      for (const code of [`Digit${digit}`, `Numpad${digit}`]) {
        const h = makeHost(owner.command);
        h.press(digit, code);
        assert.equal(owner.acked(h.session), false, `${owner.name}: ${code}`);
      }
    }
    const ok = makeHost(owner.command);
    ok.press('5', 'Digit5');
    assert.equal(owner.acked(ok.session), true, `${owner.name}: Digit5 is native OK 0x35`);
  }
});
