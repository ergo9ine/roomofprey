import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { isOrdinaryPopupAckEvent } from '../src/ui/native-acquisition.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { fnSource, loadFunctions, listenerSource } from './helpers/host-input-source.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// onHandleEvent 0x5698c forwards every DOWN to MainFrame_KeyPressed0x4d924.
// GameFrame_KeyPressed0x3dc70 rejects only an occupied slot; KeyProcess
// 0x3d8f4/0x3da00/0x3da18 consumes commands. MiniMap_KeyPressed0x566d4
// closes on every42/-16 with no repeat counter or key-release requirement.
test('S05-04 APK repeats alternate minimap owners and re-enter consumed room command slots', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-command-native.py'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    owners: ['minimap', 'room', 'minimap', 'room'], clrOwner: 'room',
    commands: [55, 57, 48, 35, -16].map(key => ({ key,
      accepted: [key >>> 0, key >>> 0], consumed: [0xffffd8f1, 0xffffd8f1],
      effects: key === 35 ? [] : key === 48 ? [['save'], ['save']]
        : [['menu', key === 55 ? 1 : key === 57 ? 2 : 0], ['menu', key === 55 ? 1 : key === 57 ? 2 : 0]],
    })),
  });
});

function fixture(pack = 1) {
  const h = makeS05Host({ w: 230, pack });
  const { c, session } = h;
  const saves = [];
  Object.assign(c, {
    document: { activeElement: null }, menuAcquireQueue: [], shortMenuLeafFor, playtimeMs: 0,
    nativeTitleReturnOwnsInput: () => false,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false,
    QUICK_SLOT: 0, saveToSlot: (slot, options) => saves.push({ slot, ...options }),
    isNativeActivatableTarget: () => false, isEditingTarget: () => false,
  });
  loadFunctions(c, ['keyActionFor', 'isEditableKeyTarget', 'keyContextAllows',
    'openReferenceShortcut', 'escapeArming', 'toggleMinimap',
    'minimapToggleDecision', 'minimapModalPreventDefault', 'skipEntryAllows']);
  vm.runInContext(fnSource('createMinimapController'), c);
  c.minimapController = c.createMinimapController({
    getSession: () => session, getSnapshot: () => session.snapshot(), buildPlan: () => ({ available: true }),
    getToken: () => c.request, isCurrent: () => true, timerRunning: () => false,
    onPauseTimer() {}, syncChrome() {}, focusClose() {}, focusGame() {}, repaintScene() {}, paint() {},
  });
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  return { ...h, saves,
    send(key, repeat = true, extras = {}) {
      const code = key === 'Escape' ? 'Escape' : key === '*' ? 'Digit8' : key === '#' ? 'Digit3' : `Digit${key}`;
      keydown({ key, code, repeat, target: null, preventDefault() {}, ...extras });
    },
  };
}

for (const code of ['Digit8', 'NumpadMultiply']) {
  test(`S05-04 ${code} repeated star closes immediately and reopens on the following Process`, () => {
    const h = fixture();
    h.send('*', false, { code });
    assert.equal(h.c.pendingNativeMenuOpen?.kind, 'minimap');
    h.step();
    assert.equal(h.c.minimapController.isOpen(), true);
    h.send('*', true, { code });
    assert.equal(h.c.minimapController.isOpen(), false);
    h.send('*', true, { code });
    assert.equal(h.c.pendingNativeMenuOpen?.kind, 'minimap');
    h.step();
    assert.equal(h.c.minimapController.isOpen(), true);
  });
}

test('S05-04 repeated CLR closes the minimap immediately', () => {
  const h = fixture();
  h.c.minimapController.open({ paint: false });
  h.send('Escape');
  assert.equal(h.c.minimapController.isOpen(), false);
});

// S12-R3-01: onHandleEvent 0x56974..0x56990 forwards each DOWN through
// MainFrame_KeyPressed 0x4d924. MiniMap_KeyPressed 0x566d4..0x566e0 accepts
// exactly 42/-16, regardless of the repeat count, and closes in that callback.
test('S12-R3-01 APK minimap close whitelist is identical for initial and repeated DOWNs', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-command-native.py', 'minimap-keys'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [0, 1, 7].flatMap(repeat =>
    [42, -16, -5, -1, -2, -3, -4, 35, 48, 49, 51, 55, 57].map(key => ({
      key, repeat, closes: key === 42 || key === -16 ? 1 : 0,
    }))));
});

test('S12-R3-01 minimap-owned close keys dispatch immediately without leaking to the room slot', () => {
  const h = fixture();
  for (const repeat of [false, true]) {
    for (const [key, code] of [['*', 'Digit8'], ['*', 'NumpadMultiply'], ['Escape', 'Escape']]) {
      h.c.minimapController.open({ paint: false });
      let prevented = false;
      h.send(key, repeat, { code, preventDefault() { prevented = true; } });
      assert.equal(h.c.minimapController.isOpen(), false, `${code}/repeat${repeat}`);
      assert.equal(prevented, true);
      assert.equal(h.c.pendingNativeMenuOpen, null, 'close does not enqueue an underlying room command');
      assert.equal(h.session.nativeCursorInput?.key ?? null, null);
      assert.equal(h.menu.isOpen(), false);
    }
  }
});

test('S12-R3-01 repeated non-close gameplay keys stay inert while the minimap owns input', () => {
  const h = fixture();
  h.c.minimapController.open({ paint: false });
  for (const [key, code] of [['Enter', 'Enter'], ['5', 'Digit5'], ['7', 'Digit7'], ['9', 'Digit9'],
    ['0', 'Digit0'], ['#', 'Digit3'], ['ArrowUp', 'ArrowUp'], ['1', 'Digit1'], ['3', 'Digit3']]) {
    h.send(key, true, { code });
    assert.equal(h.c.minimapController.isOpen(), true, code);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.equal(h.session.nativeCursorInput?.key ?? null, null);
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.saves.length, 0);
  }
  h.send('Escape');
  assert.equal(h.c.minimapController.isOpen(), false);
});

for (const [key, tab] of [['7', 1], ['9', 2], ['Escape', 0]]) {
  test(`S05-04 repeated ${key} queues the real notebook owner after return to idle`, () => {
    const h = fixture();
    for (let press = 0; press < 2; press++) {
      h.send(key);
      assert.equal(h.c.pendingNativeMenuOpen?.tab, tab);
      h.step();
      assert.equal(h.menu.isOpen(), true);
      h.menu.close();
    }
  });
}

test('S05-04 repeated zero reaches the quicksave command; idle hash reserves nothing', () => {
  // Approved ROP1-B91 (S05-13): GameFrame_KeyProcess 0x3d9f0 only toggles the
  // unread debug byte _bDrawCollision 0x8f5ac, so the dead toggle is removed.
  const h = fixture();
  h.send('0'); h.send('0');
  assert.deepEqual(h.saves, [{ slot: 0, keyboard: true }, { slot: 0, keyboard: true }]);
  h.send('#');
  assert.equal(h.session.nativeCursorInput?.key ?? null, null);
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, null);
  h.c.processNativeCursorInput();
  assert.equal(h.session.nativeCursorInput?.key ?? null, null);
  h.send('#');
  assert.equal(h.session.nativeCursorInput?.key ?? null, null);
});

test('S05-04 a later command replaces an occupied room slot', () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70 keeps the first key; the port replaces it.
  const h = fixture();
  const input = h.c.currentNativeCursorOwner(true).input;
  input.queueKey({ kind: 'direction', nativeKey: -1, dx: 0, dy: -1, startedAt: 1000 });
  h.send('*');
  assert.equal(input.key.nativeKey, 42);
  assert.equal(h.c.pendingNativeMenuOpen.kind, 'minimap');
  h.send('7');
  assert.equal(input.key.nativeKey, 55);
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1);
  // Approved ROP1-B91 (S05-13): idle '#' no longer owns the slot, so the menu key stands.
  h.send('#');
  assert.equal(input.key.nativeKey, 55);
  assert.equal(input.key.kind, 'menu');
});

test('S05-04 repeat delivery retains modifier/editable/lifecycle guards and other packs', () => {
  for (const extras of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true },
    { target: { tagName: 'INPUT' } }, { target: { isContentEditable: true } }]) {
    const h = fixture(); h.send('7', true, extras);
    assert.equal(h.c.pendingNativeMenuOpen, null);
  }
  // S05-02: an AltGr/Option '*' is the phone * key (dispatchKeyEvent
  // 0x3d574 / toWipiKey 0x3d634), so it queues the minimap command, while
  // Ctrl-only, Meta, composing and editable chords stay ignored.
  for (const extras of [{ ctrlKey: true }, { metaKey: true }, { isComposing: true },
    { target: { tagName: 'INPUT' } }, { target: { isContentEditable: true } }]) {
    const h = fixture(); h.send('*', true, extras);
    assert.equal(h.c.pendingNativeMenuOpen, null, JSON.stringify(extras));
  }
  for (const extras of [{ altKey: true }, { ctrlKey: true, altKey: true }]) {
    const h = fixture(); h.send('*', true, extras);
    assert.equal(h.c.pendingNativeMenuOpen?.kind, 'minimap', JSON.stringify(extras));
  }
  for (const state of [{ paused: true }, { appHidden: true }, { screen: 'loading' }, { halt: 'fixture' }]) {
    const h = fixture(); Object.assign(h.c, state); h.send('7'); h.send('*');
    assert.equal(h.c.pendingNativeMenuOpen, null);
  }
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack);
    for (const key of ['*', '7', '9', '0', '#', 'Escape']) h.send(key);
    assert.equal(h.c.pendingNativeMenuOpen, null, `pack${pack}`);
    assert.equal(h.saves.length, 0);
    h.c.minimapController.open({ paint: false });
    h.send('*'); h.send('Escape');
    assert.equal(h.c.minimapController.isOpen(), true, `pack${pack} modal repeats unchanged`);
  }
});

// S05-V01: onHandleEvent 0x56974..0x56990 delivers every DOWN to MainFrame_KeyPressed,
// and EventMgr_KeyPressed 0x378fc (0x379ac..0x379c4) accepts repeated ASCII 35 (#)
// to set _bSkipEvent during ordinary story waits (dialogue / delay).
test('S05-V01 held # repeat enters skip during EventMgr dialogue and delay', () => {
  const h = fixture();
  for (const wait of ['dialogue', 'delay']) {
    h.session.wait = wait;
    h.session.skipping = false;
    h.c.lastSnap = h.session.snapshot();
    h.send('#', true);
    assert.equal(h.session.skipping, true, `held # repeat enters skip in ${wait}`);
  }
});

test('S05-V01 held # acknowledges story popup then enters skip on following repeat during dialogue', () => {
  const h = fixture();
  const dismissed = [];
  h.c.isOrdinaryPopupAckEvent = isOrdinaryPopupAckEvent;
  h.c.dismissPopupOfType = (type) => {
    dismissed.push(type);
    h.session.popup = null;
    h.session.wait = 'dialogue';
    h.c.lastSnap = h.session.snapshot();
  };
  h.session.wait = 'popup';
  h.session.popup = { type: 0, itemId: 13 };
  h.c.lastSnap = h.session.snapshot();

  // Initial # dismisses popup
  h.send('#', false);
  assert.deepEqual(dismissed, [0]);
  assert.equal(h.session.wait, 'dialogue');
  assert.equal(h.session.skipping, false);

  // Continuing to hold #: next repeat arrives during dialogue and enters skip
  h.send('#', true);
  assert.equal(h.session.skipping, true, 'held repeat enters skip during dialogue');

  // Further repeats while skipping stay consumed
  h.send('#', true);
  assert.equal(h.session.skipping, true);
});

test('S05-V01 repeat delivery for # retains modal guards and packs 2-6 neutrality', () => {
  // Minimap modal open blocks skip repeat
  const hMinimap = fixture();
  hMinimap.session.wait = 'dialogue';
  hMinimap.c.lastSnap = hMinimap.session.snapshot();
  hMinimap.c.minimapController.open({ paint: false });
  hMinimap.send('#', true);
  assert.equal(hMinimap.session.skipping, false, 'minimap open blocks skip repeat');

  // Native menu open blocks skip repeat
  const hMenu = fixture();
  hMenu.session.wait = 'dialogue';
  hMenu.c.lastSnap = hMenu.session.snapshot();
  hMenu.menu.open();
  hMenu.send('#', true);
  assert.equal(hMenu.session.skipping, false, 'menu open blocks skip repeat');

  // Active choice wait blocks skip repeat
  const hChoice = fixture();
  hChoice.session.wait = 'select';
  hChoice.session.select = { id: 1, options: [] };
  hChoice.c.lastSnap = hChoice.session.snapshot();
  hChoice.send('#', true);
  assert.equal(hChoice.session.skipping, false, 'choice wait blocks skip repeat');

  // Other packs (2-6) ignore repeat # in dialogue
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack);
    h.session.wait = 'dialogue';
    h.send('#', true);
    assert.equal(h.session.skipping, false, `pack ${pack} ignores skip repeat`);
  }
});
