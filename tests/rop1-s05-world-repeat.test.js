import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { NativeCursorInput, isRoomIdle, pickUseSlot, resetUseActor, cycleUseItem, resolveSceneLayout } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { installHostInputState, loadFunctions, listenerSource } from './helpers/host-input-source.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// GameFrame_KeyPressed 0x3dc44 and KeyProcess 0x3d784 retain no numeric-key latch after Process.
test('S05-03 original GameFrame consumes each numeric command and accepts the next DOWN without keyup', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-native.py', 'repeat'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    modes: [0, 1, 0, 1], keys: Array(4).fill(0xffffd8f1), items: [13, 0, 13],
  });
});

function host(pack = 1) {
  const map = { id: 900, imageId: 0, sprites: [], doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] } };
  const session = new GameSession({ maps: [map],
    sprites: JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url))),
    imageDimensions: { 0: { w: 230, h: 206 } } });
  session.loadMap(900); session.tick();
  // Explicit item-selection fixture; this is a command-owner unit test.
  session.game.itemSlots = [0, 13]; pickUseSlot(session, 0);
  session.gamePack = { ...session.gamePack, id: pack };
  const c = vm.createContext({ session, GAME_PACK: { id: pack }, document: { activeElement: null },
    request: 7, gate: { isCurrent: value => value === 7 }, nativeCursorOwner: null,
    NativeCursorInput, isRoomIdle, describeCursor, resolveSceneLayout, resetUseActor, cycleUseItem,
    screen: 'game', lastSnap: session.snapshot(), halt: null, paused: false, mg: null,
    nativeTitleReturnOwnsInput: () => false, terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false }, menuAcquireQueue: [], minimapController: { isOpen: () => false },
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, isOrdinaryPopupAckEvent: () => false,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, secondary: null,
    maps: session.mapsById, sprites: session.nativeCursorSpriteDefs, catalogs: {},
    runAction: (_name, action) => action(), inspectItem: () => ({ name: 'item' }),
    notify() {}, syncChrome() {}, unlockAudio() {}, useCursorArmed: true,
    armedUseSlot: 0, armedCombineSlot: null, transferDraft: null, lastPanelSig: null,
  });
  installHostInputState(c);
  loadFunctions(c, ['keyActionFor', 'isEditableKeyTarget', 'keyContextAllows', 'currentNativeCursorOwner',
    'processNativeCursorInput', 'resetActorAction', 'cycleItemAction']);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  return { c, session,
    send(key, repeat = false, extras = {}) {
      keydown({ key, code: `Digit${key}`, repeat, target: null, preventDefault() {}, ...extras });
    },
    process() { c.processNativeCursorInput(); },
  };
}

// Android dispatchKeyEvent code_item 0x3d574 units0x20..0x2f queues repeats;
// onHandleEvent 0x56974..0x56990 forwards every DOWN. GameFrame_KeyProcess
// 0x3da40 calls Cursor_changeCursor(0), then 0x3d944..0x3d950 consumes key49.
for (const code of ['Digit1', 'Numpad1']) test(`S05-03 ${code} repeat toggles selected-item/examine on each Process`, () => {
  const h = host(), modes = [];
  for (const repeat of [false, true, true, true]) {
    h.send('1', repeat, { code }); h.process();
    modes.push(h.session.game.cursorType);
    assert.equal(h.session.nativeCursorInput.key, null);
  }
  assert.deepEqual(modes, [0, 1, 0, 1]);
  assert.deepEqual(h.session.game.useData.slice(0, 2), [0, 0]);
});

// GameFrame_KeyProcess 0x3da58 calls Cursor_changeItem 0x30c84 for key51.
for (const code of ['Digit3', 'Numpad3']) test(`S05-03 ${code} repeat advances the real compact item selection`, () => {
  const h = host(), items = [];
  for (const repeat of [false, true, true]) {
    h.send('3', repeat, { code }); h.process();
    items.push(h.session.game.useData[0]);
  }
  assert.deepEqual(items, [13, 0, 13]);
});

test('S05-03 same-key repeat stays latched; a different numeric command replaces it', () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70 drops key 3 while key 1 is stored; the port replaces the slot.
  const h = host();
  h.send('1'); const key = h.session.nativeCursorInput.key;
  h.send('1', true);
  assert.equal(h.session.nativeCursorInput.key, key);
  h.send('3', true);
  assert.equal(h.session.nativeCursorInput.key.kind, 'cycle');
  h.process();
  assert.equal(h.session.game.useData[0], 13);
  assert.equal(h.session.nativeCursorInput.key, null);
});

test('S05-03 repeat keeps input guards and the other packs unchanged', () => {
  for (const extras of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true },
    { target: { tagName: 'INPUT' } }, { target: { isContentEditable: true } }]) {
    const h = host(); h.send('1', true, extras); h.process();
    assert.equal(h.session.game.cursorType, 1, `guard ${JSON.stringify(extras)}`);
  }
  for (const state of [{ paused: true }, { appHidden: true }, { screen: 'loading' }, { halt: 'fixture' }]) {
    const h = host(); Object.assign(h.c, state); h.send('1', true); h.process();
    assert.equal(h.session.game.cursorType, 1, `state ${JSON.stringify(state)}`);
  }
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = host(pack);
    h.send('1', true); h.send('3', true);
    assert.equal(h.session.game.cursorType, 1, `pack ${pack}`);
    assert.equal(h.session.game.useData[0], 0);
  }
});
