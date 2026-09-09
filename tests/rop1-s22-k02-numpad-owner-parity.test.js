/**
 * S22-K02: the two NumLock forms of one numpad key act as the same phone key.
 *
 * Native EventMgr_KeyPressed 0x378fc, non-select branch 0x37994..0x379ac:
 * 0x37998 isOkKey 0x51628 (-5 / 0x35) -> 0x379d0, 0x379a4 `cmn r6, #2`
 * (raw DPAD_DOWN -2) -> 0x379d0, 0x379ac `cmp r6, #0x23` ('#') -> skip or
 * closeEvtPopup; every other code returns at 0x37920. MainActivity.toWipiKey
 * (classes.dex code_off 0x3d634) maps Android KEYCODE_2/4/6/8 to WIPI
 * 50/52/54/56 and has no NumLock concept, so a numpad digit reported as
 * ArrowDown/Left/Right/Up with NumLock off is the same delivered digit.
 *
 * The test drives the real app.js keydown listener and the real GameSession
 * for the three owners (dialogue, script delay, acquisition popups).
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

function createSession(command) {
  const session = new GameSession({
    mapsJson: { maps: [map(106, [...command, 14, 4]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);
  return session;
}

function makeHost(command) {
  const session = createSession(command);
  const notices = [];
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
    notify: message => notices.push(message),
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
  const press = (key, code, extra = {}) => {
    const event = {
      type: 'keydown', key, code, repeat: false,
      ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
      shiftKey: false, target: BODY, activeElement: null,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
      ...extra,
    };
    keydown(event);
    return event;
  };
  return { session, press, notices };
}

const OWNERS = [
  { name: 'dialogue', command: [34, 7, 34, 8], acked: s => s.hasPendingNativeWaitAck() && s.nativeWaitAck?.kind === 'dialogue' },
  { name: 'delay', command: [14, 4], acked: s => s.delayTicks === 0 },
  { name: 'acquisition type0', command: [23, 0], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
  { name: 'acquisition type1', command: [53, 0, 1], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
  { name: 'acquisition type2', command: [56, 0, 2], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
];

// Chrome's NumLock-off .key for each numpad digit (US layout).
const OFF_KEY = ['Insert', 'End', 'ArrowDown', 'PageDown', 'ArrowLeft', 'Clear', 'ArrowRight', 'Home', 'ArrowUp', 'PageUp'];

test('S22-K02 real ArrowDown still acknowledges every dialogue/delay/popup owner', () => {
  for (const owner of OWNERS) {
    const h = makeHost(owner.command);
    h.press('ArrowDown', 'ArrowDown');
    assert.equal(owner.acked(h.session), true, owner.name);
  }
});

test('S22-K02 NumLock-on and NumLock-off forms of every numpad digit agree in each owner', () => {
  for (const owner of OWNERS) {
    for (let digit = 0; digit <= 9; digit += 1) {
      const on = makeHost(owner.command);
      const off = makeHost(owner.command);
      on.press(String(digit), `Numpad${digit}`);
      off.press(OFF_KEY[digit], `Numpad${digit}`);
      assert.equal(owner.acked(off.session), owner.acked(on.session),
        `${owner.name}: Numpad${digit} NumLock-on=${on.session.snapshot().wait} off=${off.session.snapshot().wait}`);
    }
  }
});
