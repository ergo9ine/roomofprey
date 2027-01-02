// Consolidated unit suite (11 source files): tests/unit/rop1/rop1-native-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { choiceRequestFor, shortMenuLeafFor } from '../../../src/packs/rop1/domain/native-choice-state.js';
import { trackNativeNotebookColor } from '../../../src/packs/rop1/domain/native-notebook-color.js';
import { cycleUseItem, isRoomIdle, movePlayerCursor, NativeCursorInput, pickUseSlot, resetUseActor, resolveSceneLayout } from '../../../src/packs/rop1/application/player-actions.js';
import { createProfile } from '../../../src/platform/classic/profile.js';
import { getSwitchQuest } from '../../../src/platform/classic/state.js';
import { getGamePack, setActiveGamePack } from '../../../src/game/registry.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { describeCursor } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../../../src/platform/classic/rop1-display.js';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { slotKey } from '../../../src/packs/rop1/application/saves.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { isOrdinaryPopupAckEvent } from '../../../src/packs/rop1/presentation/ui/native-acquisition.js';
import { createNativeChoice } from '../../../src/packs/rop1/presentation/ui/native-choice.js';
import { choiceTabAvailable, mountNativeMenuLayer, resolveMenuAction } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { createNativeNetworkMenu, keyForEvent, mountNativeNetworkMenu, networkOptionRectsForPack } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { advanceOwner, buildCharacterRows, characterListKey, characterListTouch, createCharacterDetail, createCharacterList, createHelpMenu, createKeywordDetail, createKeywordMenu, createMenuOwner, createOptionsMenu, helpKey, helpRenderCached, helpTouch, keywordKey, keywordTouch, mountCharacterDetail, mountCharacterList, mountHelpMenu, mountKeywordDetail, mountKeywordMenu, mountOptionsMenu, optionsTouch, restampState } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createNativeTitleMenu, isNativeActivatableTarget, mountNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { planFreshReplacement } from '../../../src/packs/rop1/presentation/ui/native-title-transaction.js';
import { createAudioOwner } from '../../../src/packs/rop1/adapters/audio.js';
import { createRop1HostContext, makeStubRenderer, settle } from '../../helpers/rop1-host-test-harness.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { makeS05TouchHost } from '../../helpers/s05-touch-host.js';
import { menuDocument as __imp_2_menuDocument, pointer } from '../../helpers/s07-dom.js';
import { downWhenIdle, followupBrowser } from '../../helpers/s08-followup-browser.js';
import { inventoryHost } from '../../helpers/s11-inventory-host.js';
import { menuDocument as __imp_1_menuDocument } from '../../helpers/s11-menu-dom.js';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-s05-r9-choice-shortcut-repeat.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r9-choice-shortcut-repeat", async () => {
// S05-V01 (round 9): onHandleEvent 0x56964 (0x56974..0x56990) forwards every
// KEY_PRESSED event (type 2) to MainFrame_KeyPressed 0x4d924 without filtering
// getRepeatCount (classes.dex MainActivity.dispatchKeyEvent 0x3d5d6..0x3d5e2,
// lambda$queueKey$2 0x3ceda). When an active choice owns EventMgr input
// (type 3, phase 9 at EventMgr_KeyPressed 0x37924..0x37940), ASCII 55 ('7') and
// 57 ('9') at 0x37a0c..0x37a20 invoke GMenuFrame_OpenShortMenu 0x3b26c ->
// GMenuFrame_Initialize(1|2) 0x3b208 + CharMenu_OnMsgOpen(1) 0x2f940 or
// KeywordMenu_OnMsgOpen(1) 0x4cec4. Closing phases 8..1 (0x37938..0x37940) and
// phase 0 (0x37924 -> non-select 0x37994..0x379b0) stay inert, and once the
// notebook/leaf is open, menu-owned 7/9 repeats remain inert.

const root = fileURLToPath(new URL('..', __TESTS_URL));
const mapsJson = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'), 'utf8'));
const spritesJson = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const imageDimensions = Object.fromEntries(mapsJson.maps.map(m => [m.imageId, { w: 240, h: 400 }]));

const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;
const hasUnicorn = Boolean(python) && spawnSync(python, [
  '-I', '-B', '-c',
  'import sys; from pathlib import Path; r = Path.cwd(); sys.path[:0] = [str(r / ".analysis/native-audit/deps"), str(r / ".analysis/rop1/unicorn-runtime")]; import elftools, unicorn',
], { cwd: root, encoding: 'utf8', windowsHide: true }).status === 0;

// The choice/menu/key owners are live lane methods on the host context.

function attachChoiceMenuHost(h, pack = 1) {
  const { c } = h;
  Object.assign(c, {
    GAME_PACK: { id: pack },
    catalogs,
    advanceOwner,
    buildCharacterRows,
    characterListKey,
    createCharacterList,
    createKeywordMenu,
    createMenuOwner,
    keywordKey,
    restampState,
    shortMenuLeafFor,
    choiceTabAvailable,
    resolveMenuAction,
    isOrdinaryPopupAckEvent,
    isNativeActivatableTarget,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isEditingTarget: () => false,
    currentProfileSafe: () => null,
    sanitizeOptionValues: () => [],
    unionEndingBytes: () => [],
    liveVmEndingBytes: () => [],
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    retireAcquireMount() {},
    secondaryMount: null,
    secondaryMountSig: null,
    titleMount: null,
    lastTitleSuspended: false,
    ensureSecondaryLayer: () => null,
    focusSecondaryLeaf() {},
    focusTitleSelection() {},
    focusCanvas() {},
    requestTitlePaint() {},
    renderer: { invalidate() {} },
    MENU_CADENCE_MS: 50,
    gameTickMs: 33,
    lastTick: 0,
  });
  return {
    ...h,
    key(key, code, extra = {}) {
      const ev = {
        type: 'keydown', key, code, repeat: false, cancelable: true,
        target: { tagName: 'BODY' },
        preventDefault() { this.defaultPrevented = true; },
        ...extra,
      };
      c.handleDocumentKeyDown(ev);
      return ev;
    },
  };
}

function makeShippedChoiceHost(mapId, pack = 1) {
  const h = makeS05TouchHost({ choice: false, pack });
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.game.clearCount = 1;
  session.gamePack = { ...session.gamePack, id: pack };
  session.enterMap(mapId);
  session.drainEffects();
  h.session = session;
  h.c.session = session;
  h.c.lastSnap = session.snapshot();
  h.c.syncChoiceOwner = () => {
    const snap = session.snapshot();
    if (snap.wait !== 'select' || !snap.select) return null;
    if (!h.c.choiceOwner || h.c.choiceOwner.id !== snap.select.id) {
      h.c.choiceOwner = {
        session,
        id: snap.select.id,
        controller: createNativeChoice(choiceRequestFor(snap)),
        pendingPoint: null,
      };
    }
    return h.c.choiceOwner;
  };
  return attachChoiceMenuHost(h, pack);
}

test('S05-V01 APK onHandleEvent 0x56964 -> EventMgr_KeyPressed 0x378fc -> GMenuFrame_OpenShortMenu 0x3b26c opens char/keyword leaf on repeated 7/9 at phase 9 only', {
  skip: hasUnicorn ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-r9-choice-shortmenu-native.py'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 60000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    7: {
      non_select: 'EventMgr_KeyPressed',
      phase9_repeats: ['CharMenu_KeyPressed', 'CharMenu_KeyPressed', 'CharMenu_KeyPressed'],
      non_phase9: [
        { phase: 8, owner: 'EventMgr_KeyPressed' },
        { phase: 1, owner: 'EventMgr_KeyPressed' },
        { phase: 0, owner: 'EventMgr_KeyPressed' },
      ],
    },
    9: {
      non_select: 'EventMgr_KeyPressed',
      phase9_repeats: ['KeywordMenu_KeyPressed', 'KeywordMenu_KeyPressed', 'KeywordMenu_KeyPressed'],
      non_phase9: [
        { phase: 8, owner: 'EventMgr_KeyPressed' },
        { phase: 1, owner: 'EventMgr_KeyPressed' },
        { phase: 0, owner: 'EventMgr_KeyPressed' },
      ],
    },
  });
});

for (const [mapId, expectedOpcode] of [[10, 50], [113, 51]]) {
  for (const [key, code, expectedTab, expectedKind] of [
    ['7', 'Digit7', 1, 'char'],
    ['7', 'Numpad7', 1, 'char'],
    ['9', 'Digit9', 2, 'keyword'],
    ['9', 'Numpad9', 2, 'keyword'],
  ]) {
    test(`S05-V01 shipped map${mapId} (op${expectedOpcode}): ${code} held during preceding dialogue opens ${expectedKind} leaf on repeated DOWN once phase-9 choice activates`, () => {
      const h = makeShippedChoiceHost(mapId, 1);
      let preGuard = 0;
      while (h.session.wait !== 'dialogue' && preGuard < 50) {
        h.session.tick();
        h.c.lastSnap = h.session.snapshot();
        preGuard += 1;
      }
      assert.equal(h.session.wait, 'dialogue', 'shipped entry reaches dialogue before choice');

      // Initial press and repeat during preceding dialogue are ignored by EventMgr non-select
      h.key(key, code, { repeat: false });
      h.key(key, code, { repeat: true });
      assert.equal(h.menu.isOpen(), false);
      assert.equal(h.c.secondary, null);

      // Advance shipped script naturally until the active choice gains input
      let guard = 0;
      while (h.session.wait !== 'select' && guard < 100) {
        if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
        else if (h.session.wait === 'popup') h.session.dismissPopup();
        h.session.tick();
        h.c.lastSnap = h.session.snapshot();
        guard += 1;
      }
      assert.equal(h.session.wait, 'select');
      assert.equal(h.session.select.opcode, expectedOpcode);
      const owner = h.c.syncChoiceOwner();
      assert.equal(owner.controller.snapshot().phase, 9);
      const choiceBefore = h.session.select;

      // Next repeated DOWN (key still held from dialogue) opens the reference leaf directly
      const openEv = h.key(key, code, { repeat: true });
      assert.equal(openEv.defaultPrevented, true);
      assert.equal(h.menu.isOpen(), true);
      assert.equal(h.menu.snapshot().choiceRef, true);
      assert.equal(h.menu.snapshot().tab, expectedTab);
      assert.equal(h.c.secondary?.kind, expectedKind);
      assert.equal(h.c.secondary?.phase, 'ingame');
      assert.equal(h.c.secondary?.returnTo?.type, 'overview');
      assert.equal(h.session.select, choiceBefore);
      assert.equal(h.session.select.confirmed, false);
      assert.equal(owner.controller.snapshot().phase, 9);

      // Continuing to hold 7/9 while the leaf owns input stays inert
      const leafBefore = h.c.secondary.leaf;
      const ownerBefore = h.c.secondary.owner;
      const heldEv = h.key(key, code, { repeat: true });
      assert.equal(heldEv.defaultPrevented, true);
      assert.equal(h.c.secondary.leaf, leafBefore);
      assert.equal(h.c.secondary.owner, ownerBefore);

      // Return from leaf to choiceRef overview: repeated 7/9 remains inert on GMenuFrame overview
      h.key('Escape', 'Escape', { repeat: false });
      assert.equal(h.c.secondary, null);
      assert.equal(h.menu.isOpen(), true);
      assert.equal(h.menu.snapshot().choiceRef, true);
      h.key('7', 'Digit7', { repeat: true });
      h.key('9', 'Digit9', { repeat: true });
      assert.equal(h.c.secondary, null);
      assert.equal(h.menu.snapshot().tab, expectedTab);
    });
  }
}

test('S05-V01 closing phases 8..1, phase 0, skip-active, browser KeyC repeat, host guards and packs 2..6 stay inert', () => {
  for (const phase of [8, 5, 1, 0]) {
    const h = attachChoiceMenuHost(makeS05TouchHost({ choice: true, pack: 1 }), 1);
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > phase) {
      h.c.choiceOwner.controller.onPaintSuccess();
    }
    for (const [key, code] of [['7', 'Digit7'], ['9', 'Digit9']]) {
      h.key(key, code, { repeat: true });
      assert.equal(h.menu.isOpen(), false, `confirmed phase ${phase} ${code}`);
      assert.equal(h.c.secondary, null, `confirmed phase ${phase} ${code}`);
      assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase);
    }
  }

  // Controller phase guard alone (even if liveSelect.confirmed were false) blocks phases 8..1
  for (const phase of [8, 1]) {
    const h = attachChoiceMenuHost(makeS05TouchHost({ choice: true, pack: 1 }), 1);
    const snap = h.c.choiceOwner.controller.snapshot();
    h.c.choiceOwner.controller = { snapshot: () => ({ ...snap, phase }) };
    h.key('7', 'Digit7', { repeat: true });
    h.key('9', 'Digit9', { repeat: true });
    assert.equal(h.menu.isOpen(), false, `controller phase ${phase}`);
    assert.equal(h.c.secondary, null, `controller phase ${phase}`);
  }

  // Active _bSkipEvent blocks choice 7/9 repeats (EventMgr_KeyPressed 0x37914..0x37920)
  {
    const h = attachChoiceMenuHost(makeS05TouchHost({ choice: true, pack: 1 }), 1);
    h.session.setSkipEvent(true);
    const ev = h.key('7', 'Digit7', { repeat: true });
    assert.equal(ev.defaultPrevented, true);
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.c.secondary, null);
  }

  // Browser-only KeyC alias has toWipiKey == 0: repeat stays blocked while fresh KeyC still works
  {
    const h = attachChoiceMenuHost(makeS05TouchHost({ choice: true, pack: 1 }), 1);
    h.key('c', 'KeyC', { repeat: true });
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.c.secondary, null);
    h.key('c', 'KeyC', { repeat: false });
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.c.secondary?.kind, 'char');
  }

  // Modifier, IME, editable target, paused, and minimap guards block repeated 7/9
  for (const extra of [
    { ctrlKey: true }, { altKey: true }, { metaKey: true },
    { isComposing: true }, { target: { tagName: 'INPUT' } },
  ]) {
    const h = attachChoiceMenuHost(makeS05TouchHost({ choice: true, pack: 1 }), 1);
    h.key('7', 'Digit7', { repeat: true, ...extra });
    h.key('9', 'Digit9', { repeat: true, ...extra });
    assert.equal(h.menu.isOpen(), false);
  }
  {
    const h = attachChoiceMenuHost(makeS05TouchHost({ choice: true, pack: 1 }), 1);
    h.c.paused = true;
    h.key('7', 'Digit7', { repeat: true });
    assert.equal(h.menu.isOpen(), false);
  }
  {
    const h = attachChoiceMenuHost(makeS05TouchHost({ choice: true, pack: 1 }), 1);
    h.c.minimapController = { isOpen: () => true, toggle() {} };
    h.key('7', 'Digit7', { repeat: true });
    assert.equal(h.menu.isOpen(), false);
  }

  // Packs 2..6 remain unchanged
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = attachChoiceMenuHost(makeS05TouchHost({ choice: true, pack }), pack);
    h.key('7', 'Digit7', { repeat: true });
    h.key('9', 'Digit9', { repeat: true });
    assert.equal(h.menu.isOpen(), false, `pack ${pack}`);
    assert.equal(h.c.secondary, null, `pack ${pack}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-r9-hash-history.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r9-hash-history", async () => {
// S05-01 (round 9): GameFrame_KeyPressed 0x3dc44 accepts any key when _iKeyCode
// is free (0x3dc70..0x3dc78); GameFrame_IsDirectionKey 0x3c43c returns 0 for '#'
// (35), so the non-direction tail 0x3dcbc..0x3dcd8 writes _iBKeyCode = 35 and
// _lBeforClickTime = _lMouseCTime. A subsequent direction press within 199ms
// (0x3dd04..0x3dd2c) therefore sees _iBKeyCode != rawKey and does NOT arm
// _bDoubleClick. Approved ROP1-B91 (S05-13) still removes the dead
// Map_changeDrawCollision 0x4ee80 toggle and _iKeyCode slot reservation.

const root = fileURLToPath(new URL('..', __TESTS_URL));
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;
const hasUnicorn = Boolean(python) && spawnSync(python, [
  '-I', '-B', '-c',
  'import sys; from pathlib import Path; r = Path.cwd(); sys.path[:0] = [str(r / ".analysis/native-audit/deps"), str(r / ".analysis/rop1/unicorn-runtime")]; import elftools, unicorn',
], { cwd: root, encoding: 'utf8', windowsHide: true }).status === 0;

// The key/cursor owners are live lane methods on the host context.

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
    saveToSlot() {},
  });
  // Direction timing reads the monotonic clock under ROP1-B123.
  c.performance = { now: () => now };
  c.runtime.perfNow = () => now;
  return {
    ...h,
    setNow(t) { now = t; },
    down(key, code, extra = {}) {
      const ev = {
        type: 'keydown', key, code, repeat: false, shiftKey: key === '#', cancelable: true,
        target: { tagName: 'BODY' }, preventDefault() { this.defaultPrevented = true; },
        ...extra,
      };
      c.handleDocumentKeyDown(ev);
      return ev;
    },
    up(key, code, extra = {}) {
      const ev = {
        type: 'keyup', key, code, repeat: false, cancelable: true,
        target: { tagName: 'BODY' }, preventDefault() {},
        ...extra,
      };
      c.handleDocumentKeyUp(ev);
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-world-repeat.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-world-repeat", async () => {
const root = fileURLToPath(new URL('..', __TESTS_URL));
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
    sprites: JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL))),
    imageDimensions: { 0: { w: 230, h: 206 } } });
  session.loadMap(900); session.tick();
  // Explicit item-selection fixture; this is a command-owner unit test.
  session.game.itemSlots = [0, 13]; pickUseSlot(session, 0);
  session.gamePack = { ...session.gamePack, id: pack };
  const c = createRop1HostContext({ session, GAME_PACK: { id: pack }, doc: { activeElement: null },
    request: 7, token: 7, gate: { generation: 7, issue: () => 7, current: () => 7, isCurrent: value => value === 7 },
    nativeCursorOwner: null,
    screen: 'game', lastSnap: session.snapshot(), halt: null, paused: false, mg: null,
    nativeTitleReturnOwnsInput: () => false, terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false }, menuAcquireQueue: [],
    api: { minimapController: { isOpen: () => false } },
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, isOrdinaryPopupAckEvent: () => false,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, secondary: null,
    maps: session.mapsById, sprites: session.nativeCursorSpriteDefs, catalogs: {},
    runAction: (_name, action) => action(), inspectItem: () => ({ name: 'item' }),
    notify() {}, syncChrome() {}, unlockAudio() {}, useCursorArmed: true,
    armedUseSlot: 0, armedCombineSlot: null, transferDraft: null, lastPanelSig: null,
  });
  return { c, session,
    send(key, repeat = false, extras = {}) {
      c.handleDocumentKeyDown({ key, code: `Digit${key}`, repeat, target: null, cancelable: true, preventDefault() {}, ...extras });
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-confirm-withdrawal.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-confirm-withdrawal", async () => {
// NewGameSub_Render 0x599cc/0x59c58 consumes XY before options/popup drawing.
// KeyPressed 0x59fb4 checks keyPressDelete 0x596fc before its key switch;
// 0x5a1a8..0x5a1d4 deletes the checkpoint only for the selected fresh YES.
test('S07-05: actual ARM touch-then-OK keeps default NO and never deletes the checkpoint', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's07-native-confirm.py'],
    { cwd: new URL('helpers/', __TESTS_URL), env, encoding: 'utf8', timeout: 120000, windowsHide: true }));
  assert.equal(native.initial, 1);
  assert.deepEqual(native.point, { selection: 1, x: 90, y: 260 });
  assert.equal(native.render, 0x5a3f0);
  assert.equal(native.render, native.newGameRender);
  assert.deepEqual(native.deletes, []);
  assert.equal(native.xAfterKey, 0xffffffff);
});

function confirmation({ kind = 'fresh', hasCheckpoint = true, pack = 1, endings = [] } = {}) {
  const menu = createNativeTitleMenu({ hasCheckpoint, endings,
    checkpointPreview: hasCheckpoint ? { mapTitle: 'checkpoint', playtime: '', route: 0 } : null,
    // Approved ROP1-B218 (S05-T11): the underline union is Pack 1 only.
    packId: pack,
    deferConfirmTouch: pack === 1 });
  menu.skipTitleGate(); menu.pressKey('ok'); menu.pressKey('ok');
  if (kind === 'fresh' && hasCheckpoint) menu.pressKey('up');
  if (kind === 'continue' && !hasCheckpoint) menu.pressKey('down');
  menu.pressKey('ok');
  return menu;
}

function renderPoint(menu) {
  const frame = menu.beginConfirmRender();
  if (!frame) return null;
  menu.commitPaint(frame.state);
  menu.endConfirmRender();
  return frame.intent;
}

for (const pack of [1, 2]) {
  test(`S07-05: pack ${pack} fresh YES follows its input phase`, () => {
    const menu = confirmation({ pack });
    assert.equal(menu.state.confirm.sel, 1);
    assert.equal(menu.touch(90, 252).changed, pack !== 1);
    if (pack === 1) {
      assert.equal(menu.state.confirm.sel, 1, 'a press only stores XY');
      assert.equal(menu.touch(90, 252).intent, null, 'one positive-x point per Render');
      assert.equal(renderPoint(menu), null);
    }
    assert.equal(menu.state.confirm.sel, 0);
    if (pack === 1) assert.equal(menu.touch(90, 252).intent, null, 'one positive-x point per paint');
    menu.commitPaint({ ...menu.paintIdentity(), view: 'confirm' });
    const second = menu.touch(90, 252);
    assert.equal((pack === 1 ? renderPoint(menu) : second.intent)?.type, 'start-fresh');
    assert.equal(menu.consumePaintIntent(), null);
    const empty = confirmation({ pack, hasCheckpoint: false });
    const first = empty.touch(90, 252);
    assert.equal((pack === 1 ? renderPoint(empty) : first.intent)?.type, 'start-fresh');
  });

  test(`S07-05: pack ${pack} continue selection and activation follow its input phase`, () => {
    const single = confirmation({ pack, kind: 'continue' });
    const singlePoint = single.touch(120, 233);
    assert.equal((pack === 1 ? renderPoint(single) : singlePoint.intent)?.type, 'start-continue');
    const dual = confirmation({ pack, kind: 'continue', endings: [1] });
    assert.equal(dual.state.confirm.maxSel, 2);
    // Approved ROP1-B218 (S05-T11): in Pack 1 the selected row 0 union reaches
    // its underline tail y255, so y252 confirms row 0. Use y260 (row 1 and
    // outside row 0's union) for the select-the-other-row phase.
    const otherRowY = pack === 1 ? 260 : 252;
    assert.equal(dual.touch(120, otherRowY).changed, pack !== 1);
    if (pack === 1) {
      assert.equal(dual.state.confirm.sel, 0);
      assert.equal(renderPoint(dual), null);
    }
    assert.equal(dual.state.confirm.sel, 1);
    if (pack === 1) assert.equal(dual.touch(120, otherRowY).intent, null, 'one positive-x point per paint');
    dual.commitPaint({ ...dual.paintIdentity(), view: 'confirm' });
    const second = dual.touch(120, otherRowY);
    assert.equal((pack === 1 ? renderPoint(dual) : second.intent)?.type, 'start-newcycle');
  });

  test(`S07-05: pack ${pack} an armed notice keeps key and point phases distinct`, () => {
    const menu = confirmation({ pack });
    menu.showDeleteNotice(getRtcm(14));
    assert.equal(menu.pressKey('ok').intent, null);
    assert.equal(menu.touch(1, 1).intent, null);
    menu.armDeleteNotice();
    assert.equal(menu.pressKey('left').intent?.type, 'ack-fresh-delete');
    const point = menu.touch(1, 1);
    assert.equal((pack === 1 ? renderPoint(menu) : point.intent)?.type, 'ack-fresh-delete');
    assert.equal(menu.consumePaintIntent(), null);
  });
}

let __confirmRawAssets = null;
function confirmRawAssets() {
  if (!__confirmRawAssets) {
    const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
    const sprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
    const manifestJson = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
    const linkedText = JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', __TESTS_URL), 'utf8'));
    __confirmRawAssets = { maps, sprites, spriteMap: loadSprites(sprites), linkedText,
      manifest: loadManifest(manifestJson),
      imageDimensions: Object.fromEntries(maps.maps.map(m => [m.imageId, { w: 240, h: 400 }])) };
  }
  return __confirmRawAssets;
}

function host({ pack = 1, kind = 'fresh', hasCheckpoint = true } = {}) {
  const menu = confirmation({ pack, kind, hasCheckpoint });
  const origCommitPaint = menu.commitPaint;
  const events = [], starts = [], plans = [];
  const raw = 'represented checkpoint';
  const data = new Map(hasCheckpoint ? [[slotKey('manual:0'), raw]] : []);
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  // The lane stages a real GameSession and reads the global localStorage;
  // record its startNewGame calls on the shared prototype (call-through).
  const origStart = GameSession.prototype.startNewGame;
  GameSession.prototype.startNewGame = function (options) {
    starts.push({ ...options });
    return origStart.call(this, options);
  };
  globalThis.localStorage = storage;
  globalThis.Audio = class {
    constructor(src) { this.src = src; this.paused = true; this.currentTime = 0; }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    load() {}
    removeAttribute() {}
  };
  let token = 7;
  const assets = confirmRawAssets();
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, titleMenu: menu, screen: 'title', request: token,
    rankingOverlay: null, exitOverlay: null, secondary: null,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    gate: { isCurrent: value => value === token, issue: () => ++token, current: () => token, generation: 7 },
    renderer: {
      present() { events.push('present'); },
      ctx: { save() {}, restore() {}, fillRect() {}, strokeRect() {}, clearRect() {}, drawImage() {},
        beginPath() {}, fill() {}, stroke() {}, measureText: () => ({ width: 10 }), fillText() {},
        canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', font: '' },
      font: { drawGlyph() {}, measureLine: () => ({ width: 1 }), drawLine() {} },
      clear() {}, drawSpriteParts() {}, drawAnchored() {}, drawRunText() {},
      loadImage: async () => ({ width: 1, height: 1 }),
      invalidate() {},
    },
    catalogs: loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8'))),
    titleCheckpoint: hasCheckpoint ? { slot: 'manual:0', raw, preview: menu.checkpointPreview } : null,
    deletedCheckpointPreview: null, pendingFreshCommit: null, session: null,
    fingerprint: 'test', currentProfile: () => createProfile(), trackNativeNotebookColor,
    mapsJsonRaw: assets.maps, spritesJsonRaw: assets.sprites, imageDimensions: assets.imageDimensions,
    sprites: assets.spriteMap, linkedText: assets.linkedText, manifest: assets.manifest,
    nativeUseDataForSession: () => ({}), getRtcm,
    notify() {}, refreshTitleMount() {}, syncChrome() {}, requestTitlePaint() {},
    nativeTitleContinueOwnsInput: () => false, pack1InputLive: () => true,
    nativeTitleDismissOwnsInput: () => false, syncTitleDestinationMusic() {},
    enterGame: route => events.push(`fresh:${route}`),
    titleContinueFlow: () => events.push('continue'), titleNewCycleFlow: () => events.push('newcycle'),
    portraits: { reset() {} }, placedSprites: { reset() {} },
    stopTimer() {}, destroyMinigame() {}, closeNativeMenuSilent() {},
    closeTitleMenuSilent() { c.titleMenu = null; },
    destroyTerminalPresentations() {}, closeRankingOverlay() {}, closeExitOverlay() {},
    minimapController: { forceClose() {} }, terminalOccurrence: 0,
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    dialogueKeyOf: () => null, INSPECT: false, gameTouchClock: () => 100000,
    pauseWithBoundary(error) { throw error; },
    buildTitleMenu() { throw new Error('unexpected checkpoint refresh'); },
  });
  menu.commitPaint = plan => { plans.push({ view: plan.view, confirm: plan.confirm }); return origCommitPaint(plan); };
  return { c, menu, events, starts, plans, data };
}

test('S07-05: present precedes confirmation commit; no extra popup preparation', async () => {
  const h = host();
  const commit = h.menu.commitPaint;
  h.menu.commitPaint = plan => { h.events.push('commit'); return commit(plan); };
  assert.equal(await h.c.paintTitleMenuOverlay(7), 'painted');
  assert.deepEqual(h.events, ['present', 'commit']);
});

test('S07-05: painting an unarmed key notice never arms its acknowledgement gate', async () => {
  const h = host(); h.menu.showDeleteNotice(getRtcm(14));
  h.c.deletedCheckpointPreview = h.menu.checkpointPreview;
  assert.equal(await h.c.paintTitleMenuOverlay(7), 'painted');
  assert.equal(h.menu.pressKey('ok').intent, null);
  assert.equal(h.menu.touch(1, 1).intent, null);
  h.menu.armDeleteNotice();
  assert.equal(h.menu.touch(1, 1).intent, null);
  assert.equal(renderPoint(h.menu)?.type, 'ack-fresh-delete');
});

for (const pack of [1, 2]) for (const input of ['key', 'touch']) {
  test(`S07-05: pack ${pack} ${input} replacement stages and publishes once at its native boundary`, async () => {
    const h = host({ pack }); h.menu.pressKey('left');
    if (input === 'key') h.c.dispatchTitleKey('ok');
    else h.c.dispatchTitleTouch(90, 252);
    assert.equal(h.c.session, null);
    const renderTouch = pack === 1 && input === 'touch';
    if (renderTouch) {
      assert.equal(h.data.has(slotKey('manual:0')), true, 'the press cannot delete');
      assert.equal(h.c.pendingFreshCommit, null);
      await h.c.paintTitleMenuOverlay(7);
      assert.equal(h.plans.at(-1)?.view, 'delete-notice', 'the creating Render draws RTCM14 last');
    }
    await settle();
    assert.equal(h.data.has(slotKey('manual:0')), false);
    assert.equal(h.c.titleCheckpoint, null);
    assert.equal(h.menu.state.view, 'delete-notice');
    assert.deepEqual(h.starts, [{ route: 0 }]);
    const staged = h.c.pendingFreshCommit.stagedSession;
    assert.equal(h.c.session, null);
    assert.deepEqual(h.events, renderTouch || pack === 2 ? ['present'] : []);
    if (input === 'key') h.c.dispatchTitleKey('left');
    else h.c.dispatchTitleTouch(1, 1);
    if (renderTouch) {
      assert.equal(h.c.session, null, 'notice press also waits for Render');
      await h.c.paintTitleMenuOverlay(7);
      assert.equal(h.plans.at(-1)?.view, 'confirm', 'acknowledging Render omits the closed popup');
    }
    assert.equal(h.c.session, staged);
    assert.equal(h.c.pendingFreshCommit, null);
    assert.equal(h.c.titleMenu, null);
    assert.equal(h.c.screen, 'game');
    assert.equal(h.c.request, 8);
    assert.equal(h.c.terminalOccurrence, 1);
    assert.deepEqual(h.starts, pack === 1 ? [{ route: 0 }, { route: 0, deferLoader: true }] : [{ route: 0 }]);
    h.c.commitPendingFreshCommit();
    assert.equal(h.c.request, 8);
    assert.equal(h.c.terminalOccurrence, 1);
    assert.deepEqual(h.events, renderTouch ? ['present', 'present'] : pack === 2 ? ['present'] : []);
  });
}

for (const kind of ['fresh', 'continue']) for (const input of ['key', 'touch']) {
  test(`S07-05: ${kind} ${input} without deletion starts at its native boundary`, async () => {
    const h = host({ kind, hasCheckpoint: kind === 'continue' });
    if (input === 'key') h.c.dispatchTitleKey('ok');
    else h.c.dispatchTitleTouch(...(kind === 'fresh' ? [90, 252] : [120, 233]));
    if (input === 'touch') {
      assert.deepEqual(h.events, []);
      await h.c.paintTitleMenuOverlay(7);
      assert.equal(h.plans.at(-1)?.view, 'confirm');
    }
    if (kind === 'fresh') {
      assert.deepEqual(h.events, [...(input === 'touch' ? ['present'] : []), 'fresh:0']);
    } else {
      // Continue reserves its loader at the dispatch/render boundary; the
      // lane's processNativeTitleContinue consumes it on a later frame.
      assert.deepEqual(h.events, input === 'touch' ? ['present'] : []);
      assert.equal(h.c.pendingNativeTitleContinue?.slot, 'manual:0');
    }
  });
}

test('S07-05: YES point followed by OK before Render preserves the checkpoint selected NO', async () => {
  const h = host();
  h.c.dispatchTitleTouch(90, 260);
  assert.equal(h.menu.state.confirm.sel, 1);
  h.c.dispatchTitleKey('ok');
  await settle();
  assert.equal(h.menu.state.view, 'new');
  assert.equal(h.menu.state.newSelected, 0);
  assert.equal(h.data.get(slotKey('manual:0')), 'represented checkpoint');
  assert.equal(h.c.pendingFreshCommit, null);
  assert.deepEqual(h.starts, []);
  assert.deepEqual(h.events, []);
});

test('S07-05: a confirmation point is evaluated against the selection at Render', async () => {
  const h = host();
  h.c.dispatchTitleTouch(90, 260);
  h.c.dispatchTitleKey('left');
  assert.equal(h.menu.state.confirm.sel, 0);
  await h.c.paintTitleMenuOverlay(7);
  assert.equal(h.plans.at(-1)?.view, 'delete-notice', 'the now-selected YES activates inside Render');
  assert.equal(h.data.has(slotKey('manual:0')), false);
  assert.equal(h.c.session, null);
  assert.equal(h.menu.pressKey('left').intent?.type, 'ack-fresh-delete', 'the creating frame armed the popup after present');
});

test('S07-05: point latched before a key-created delete popup acknowledges it in the next Render', async () => {
  const h = host(); h.menu.pressKey('left');
  h.c.dispatchTitleTouch(1, 1);
  h.c.dispatchTitleKey('ok');
  await settle();
  assert.equal(h.menu.state.view, 'delete-notice');
  assert.equal(h.c.session, null);
  const staged = h.c.pendingFreshCommit.stagedSession;
  await h.c.paintTitleMenuOverlay(7);
  assert.equal(h.plans.at(-1)?.view, 'confirm');
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.session, staged);
  assert.deepEqual(h.events, ['present']);
});

test('S07-05: the Render that creates a delete popup consumes its point and cannot acknowledge it again', async () => {
  const h = host(); h.menu.pressKey('left'); h.c.dispatchTitleTouch(90, 260);
  const views = [], origCommit = h.menu.commitPaint;
  h.menu.commitPaint = plan => { views.push(plan.view); return origCommit(plan); };
  await h.c.paintTitleMenuOverlay(7);
  await h.c.paintTitleMenuOverlay(7);
  assert.deepEqual(views, ['delete-notice', 'delete-notice']);
  assert.equal(h.c.session, null);
  assert.ok(h.c.pendingFreshCommit);
});

test('S07-05: continue uses Render-time selection, including both two-row directions', () => {
  for (const key of ['up', 'down']) {
    const menu = confirmation({ kind: 'continue', endings: [1] });
    menu.touch(120, 252);
    assert.equal(menu.state.confirm.sel, 0);
    menu.pressKey(key);
    assert.equal(renderPoint(menu)?.type, 'start-newcycle');
  }
});

// Approved ROP1-B20 (S06-07): the deferred confirm slot keeps pending X>=0,
// so neither an outside positive point nor X=0 yields to a later YES.
test('Approved ROP1-B20 (S06-07): X=0 and an outside point both block a later YES', async () => {
  const outside = host();
  outside.c.dispatchTitleTouch(1, 1); outside.c.dispatchTitleTouch(90, 260);
  await outside.c.paintTitleMenuOverlay(7);
  assert.equal(outside.menu.state.confirm.sel, 1);
  const zero = host();
  zero.c.dispatchTitleTouch(0, 1); zero.c.dispatchTitleTouch(90, 260);
  await zero.c.paintTitleMenuOverlay(7);
  assert.equal(zero.menu.state.confirm.sel, 1, 'X=0 blocks the later YES');
  assert.equal(zero.data.has(slotKey('manual:0')), true, 'the blocked YES does not delete the checkpoint');
});

test('S07-05: keys and mount points arriving during replacement preparation wait until popup flush', async () => {
  const h = host(); h.menu.pressKey('left'); h.c.dispatchTitleTouch(90, 260);
  const paint = h.c.paintTitleMenuOverlay(7);
  h.c.dispatchTitleKey('left');
  h.menu.touch(1, 1); // the real mount invokes the controller directly
  assert.equal(h.menu.state.confirm.sel, 0);
  assert.equal(h.c.session, null);
  assert.equal(h.data.has(slotKey('manual:0')), true);
  assert.equal(await paint, 'painted');
  assert.equal(h.plans.at(-1)?.view, 'delete-notice');
  assert.deepEqual(h.events, ['present'], 'the queued key acknowledges only after the popup frame');
  assert.equal(h.c.titleMenu, null, 'the queued key published and closed the title menu');
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.terminalOccurrence, 1);
});

test('S07-05: selection keys during asynchronous option paint cannot stale or interleave that Render', async () => {
  const h = host(); h.c.dispatchTitleTouch(90, 260);
  let releaseGate;
  const gate = new Promise(resolve => { releaseGate = () => resolve({ width: 1, height: 1 }); });
  h.c.renderer.loadImage = () => gate;
  const finish = () => releaseGate();
  const paint = h.c.paintTitleMenuOverlay(7);
  assert.equal(h.menu.state.confirm.sel, 0);
  h.c.dispatchTitleKey('right');
  assert.equal(h.menu.state.confirm.sel, 0, 'queued until present');
  finish(); assert.equal(await paint, 'painted');
  assert.deepEqual(h.events, ['present']);
  assert.equal(h.menu.state.confirm.sel, 1);
});

test('S07-05: queued keys keep arrival order across a key-created replacement popup', async () => {
  const h = host(); h.c.dispatchTitleTouch(90, 260);
  let releaseGate;
  const gate = new Promise(resolve => { releaseGate = () => resolve({ width: 1, height: 1 }); });
  h.c.renderer.loadImage = () => gate;
  const finish = () => releaseGate();
  const paint = h.c.paintTitleMenuOverlay(7);
  h.c.dispatchTitleKey('ok');
  h.c.dispatchTitleKey('left');
  assert.equal(h.c.pendingFreshCommit, null);
  assert.equal(h.data.has(slotKey('manual:0')), true);
  finish(); assert.equal(await paint, 'painted');
  assert.equal(h.c.screen, 'game', 'the second key acknowledges the popup installed by the first key');
  assert.equal(h.c.terminalOccurrence, 1);
  assert.equal(h.c.pendingFreshCommit, null);
});

// NewGameSub_keyPressDelete 0x59710..0x59728 retains the popup until an
// explicit acknowledgement selects loader6; a failed web preflight must
// retain the pending arm until a current notice frame is presented.
for (const failure of ['rejected', 'stale']) for (const input of ['key', 'touch']) {
  test('S07-05: ' + failure + ' notice paint retries still allow ' + input + ' acknowledgement', async () => {
    const h = host();
    h.menu.pressKey('left'); h.c.dispatchTitleTouch(90, 260);
    const originalLoadImage = h.c.renderer.loadImage;
    h.c.renderer.loadImage = async () => {
      if (failure === 'rejected') throw new Error('injected art preflight rejection');
      h.menu.invalidate();
      return { width: 1, height: 1 };
    };
    if (failure === 'rejected') await assert.rejects(h.c.paintTitleMenuOverlay(7), /injected art preflight rejection/);
    else assert.equal(await h.c.paintTitleMenuOverlay(7), 'stale');
    assert.equal(h.data.has(slotKey('manual:0')), false);
    assert.equal(h.menu.state.view, 'delete-notice');
    const staged = h.c.pendingFreshCommit.stagedSession;
    assert.equal(h.c.session, null);
    assert.equal(h.menu.pressKey('left').intent, null, 'no acknowledgement before a successful notice present');
    assert.deepEqual(h.events, []);
    h.c.renderer.loadImage = originalLoadImage;
    assert.equal(await h.c.paintTitleMenuOverlay(7), 'painted');
    assert.equal(h.plans.at(-1)?.view, 'delete-notice');
    assert.equal(h.c.session, null, 'retry only arms the notice');
    assert.equal(h.menu.pressKey('left').intent?.type, 'ack-fresh-delete');
    if (input === 'key') h.c.dispatchTitleKey('left');
    else {
      h.c.dispatchTitleTouch(1, 1);
      assert.equal(h.c.session, null, 'touch acknowledgement waits for its Render');
      assert.equal(await h.c.paintTitleMenuOverlay(7), 'painted');
      assert.equal(h.plans.at(-1)?.view, 'confirm');
    }
    assert.equal(h.c.session, staged);
    assert.equal(h.c.screen, 'game');
    assert.equal(h.c.pendingFreshCommit, null);
    assert.equal(h.c.terminalOccurrence, 1);
    assert.deepEqual(h.starts, [{ route: 0 }, { route: 0, deferLoader: true }]);
    assert.deepEqual(h.events, input === 'key' ? ['present'] : ['present', 'present']);
    h.c.commitPendingFreshCommit();
    assert.equal(h.c.terminalOccurrence, 1, 'publish remains one-shot');
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-menu-resume-music.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-menu-resume-music", async () => {
function fixture(pack=1, view='main') {
  const players=[],events=[];
  // The lane-installed audio owner creates players through the global
  // Audio constructor; record those elements as the fixture players.
  globalThis.Audio = class {
    constructor(src) {
      this.src = src; this.currentTime = 0; this.paused = true;
      players.push(this);
    }
    play() { this.paused = false; events.push('play'); return Promise.resolve(); }
    pause() { this.paused = true; }
    load() {}
    removeAttribute() { this.src = ''; events.push('release'); }
  };
  const titleMenu=createNativeTitleMenu({endings:[1]});
  if(view!=='title'){titleMenu.skipTitleGate();titleMenu.pressKey('ok');}
  if(['new','confirm','delete-notice','endings','ending-detail'].includes(view)) titleMenu.pressKey('ok');
  if(['confirm','delete-notice'].includes(view)) titleMenu.pressKey('ok');
  if(view==='delete-notice') titleMenu.showDeleteNotice('삭제완료');
  if(['endings','ending-detail'].includes(view)){titleMenu.pressKey('up');titleMenu.pressKey('ok');}
  if(view==='ending-detail'){titleMenu.pressKey('right');titleMenu.pressKey('ok');}
  const c=createRop1HostContext({
    GAME_PACK:{id:pack},screen:'title',request:7,titleMenu,session:null,lastSnap:null,mg:null,paused:false,
    muted:false,bgmEnabled:true,playingBgmKey:null,bgmPlayOk:false,
    manifest:{audioByName:new Map([['snd/_S_BG_08.ogg',{src:'bgm8.ogg',name:'snd/_S_BG_08.ogg'}]])},bgmAudio:()=>({src:'bgm8.ogg'}),
    gate:{generation:7,issue:()=>7,current:()=>7,isCurrent:token=>token===7},nativeTitleDismissOwnsInput:()=>false,isOptionsAudioHeld:()=>false,
    notify(){},pauseTimerForAppHide(){},resumeTimerAfterAppShow(){},pack1HostBoundary:null,
    retainedNativePlaytimePaused:false,retainedNativePlaytimeAnchor:0,pendingCheckpointPlaytimeResume:null,
    lastPlaytimeTick:0,gameTouchClock:()=>c.now,performance:{now:()=>c.now},now:1000,
    appHidden:false,lastTick:1000,gameFrame:12,TITLE_CADENCE_MS:50,titleMount:null,
    rankingOverlay:null,exitOverlay:null,secondary:view==='help'?{kind:'help',phase:'nogame'}:null,
    processNativeTitleContinue:()=>false,processNativeTitleDismiss(){},requestAnimationFrame(){},
    paintTitleMenuOverlay:async()=>{events.push('render','present');return 'painted';},
    reportError(error){throw error;},
    titleFrame:0,TITLE_FRAME_COUNT:41,singleImage:()=>({src:'image',format:'png'}),childItems:()=>[],
    titleLayout:{background:{}},titleOps:()=>[],renderer:{render:async()=> 'painted',present(){}},
  });
  // c.audioOwner is the lane-installed owner over the Audio stub above.
  // The chrome lane's installed appHidden/appVisible closures share the
  // delivered latch (MainFrame_ShowNotify 0x4e234). With no busy frame
  // delivery installed, Hide/Show deliver synchronously to the owners.
  for (const holder of [c.runtime, c.ports]) {
    if (holder && Object.prototype.hasOwnProperty.call(holder, 'pack1FrameDelivery')) {
      delete holder.pack1FrameDelivery;
    }
  }
  c.pack1FrameDelivery = null;
  c.hide = () => c.api.appHidden();
  c.show = () => c.api.appVisible();
  return {c,players,events};
}

// MainFrame_ShowNotify0x4e254 invokes the owner Show callback, then ResumeSound.
// Null-Show menus cannot recreate a released DEX MediaPlayer (0x3beac..0x3bece).
// timerCB0x568c8 calls CheckPlayBGM0x5cabc -> CheckAndPlayBGM0x5c9f0 AFTER flush.
// StopBgmSound0x5c608 clears _bBgmPlaying; 0x5ca54 calls PlayBgmSound, whose
// 0x5c718 -> MC_mdaPlay0x62b9c requests clipPlayMusic. DEX playMusic0x3bc46
// constructs another MediaPlayer and 0x3bc8a starts it after failed resume.
test('S07-07: actual ARM timer audio service restarts the released player once',()=>{
  // CheckPlayBGM (0x5cabc -> CheckAndPlayBGM 0x5c9f0), without shell setup or a root cwd.
  const env={...process.env};
  delete env.PYTHONPATH;
  const output=execFileSync(process.execPath,['../../scripts/run-python.mjs','s07-native-resume.py'],
    {cwd:new URL('helpers/',__TESTS_URL),env,encoding:'utf8',timeout:120000});
  const {trace,entryService}=JSON.parse(output);
  assert.equal(trace[1].player,false);
  assert.deepEqual(trace[1].events.at(-1),{call:'clipResumeMusic',result:-1});
  assert.equal(trace[2].player,true);
  assert.deepEqual(trace[2].events.at(-1),{call:'clipPlayMusic',handle:123,repeat:1,recreatesReleasedPlayer:true});
  assert.equal(trace[3].events.filter(event=>event.call==='clipPlayMusic').length,1);
  assert.equal(entryService.player,true,'the freshly installed title clip also starts in the callback audio service');
});

test('S07-07 / S07-02: main menu resumes held BG08 inside Show and repeated gestures/frames coalesce', async()=>{
  const h=fixture();h.c.ensureTrack('bgm:8',7);await settle();
  assert.equal(h.players.length,1);assert.equal(h.c.audioOwner.snapshot().ok,true);
  h.players[0].currentTime=12.5;h.c.hide();h.c.hide();h.c.show();h.c.show();await settle();
  // Approved ROP1-B95 (S16-02) + S07-02: MainFrame_ShowNotify 0x4e280 tail-calls
  // ResumeSound 0x5c3c8 -> AudioBridge.resumeMusic 0x3be9c, resuming the held
  // player inside Show before any timerCB flush.
  assert.equal(h.players.length,1);
  assert.equal(h.players[0].paused,false);
  assert.equal(h.players[0].currentTime,12.5);
  assert.equal(h.events.includes('present'),false);
  assert.equal(h.events.filter(x=>x==='play').length,2);
  h.c.unlockAudio();h.c.unlockAudio();await settle();
  h.c.now=1041;h.c.frameLoop(h.c.now);await settle();
  assert.equal(h.players.length,1);
  assert.equal(h.events.filter(x=>x==='play').length,2);
  assert.equal(h.players[0].src,'bgm8.ogg');
  assert.equal(h.players[0].currentTime,12.5);
  assert.equal(h.players[0].paused,false);
  assert.ok(h.events.lastIndexOf('play')<h.events.indexOf('present'));
});

for(const view of ['new','confirm','delete-notice','help','ending-detail']) {
  test(`S07-07 / S07-02: Null-Show ${view} resumes held BG08 inside MainFrame_ShowNotify tail`,async()=>{
    const h=fixture(1,view);h.c.ensureTrack('bgm:8',7);await settle();
    h.players[0].currentTime=9;
    h.c.hide();h.c.show();await settle();
    // S07-02: the leaf's Null Show callback cannot suppress MainFrame_ShowNotify
    // 0x4e280 -> ResumeSound 0x5c3c8 on the B95-held player.
    assert.equal(h.players.length,1);
    assert.equal(h.players[0].currentTime,9);
    assert.equal(h.players[0].paused,false);
    assert.equal(h.events.includes('present'),false);
    h.c.now=1041;h.c.frameLoop(h.c.now);await settle();
    assert.equal(h.players.length,1);
    assert.ok(h.events.lastIndexOf('play')<h.events.indexOf('present'));
    h.c.now=1082;h.c.frameLoop(h.c.now);await settle();
    assert.equal(h.players.length,1);
  });
}

// Approved ROP1-B133 (S21-V01): period-50 title waits for deadline 1050 (not deadline-9 at 1041).
// timerCB 0x568c8 CheckPlayBGM runs after flush; stale Render cannot restart the released player early.
test('S07-07/B133: a released player waits for a successful flush; an in-flight or stale menu Render cannot restart it early',async()=>{
  const h=fixture();h.c.ensureTrack('bgm:8',7);await settle();
  // Simulate an actually-released player at Show (AudioBridge.resumeMusic 0x3becc -> -1).
  h.c.hide();h.c.audioOwner.pauseBgm();h.c.playingBgmKey=null;h.c.show();
  let finish;
  h.c.paintTitleMenuOverlay=()=>new Promise(resolve=>{finish=resolve;});
  h.c.now=1050;h.c.frameLoop(h.c.now);await settle();
  assert.equal(h.players.length,1);
  finish('stale');await settle();assert.equal(h.players.length,1);
  h.c.paintTitleMenuOverlay=async()=>{h.events.push('present');return 'painted';};
  h.c.now=1091;h.c.frameLoop(h.c.now);await settle();
  assert.equal(h.players.length,2);
  assert.equal(h.players[1].paused,false);
  assert.equal(h.players[1].src,'bgm8.ogg');
});

test('S07-07: ending grid ShowNotifySM keeps immediate replay; ranking stays silent',async()=>{
  const h=fixture(1,'endings');h.c.ensureTrack('bgm:8',7);await settle();
  h.players[0].currentTime=4;
  h.c.hide();h.c.show();await settle();
  assert.equal(h.players.length,1);
  assert.equal(h.players[0].currentTime,4);
  assert.equal(h.players[0].paused,false);
  assert.equal(h.events.includes('present'),false);
  h.c.titleMenu.pressKey('back');h.c.titleMenu.pressKey('back');
  h.c.audioOwner.stopBgm();h.c.playingBgmKey='stop';h.c.rankingOverlay={};
  h.c.unlockAudio();h.c.hide();h.c.show();await settle();
  assert.equal(h.players.length,1);
  assert.equal(h.players[0].src,'');
});

test('S07-V02: Pack2 retains the existing visibility audio recovery',async()=>{
  const h=fixture(2);h.c.ensureTrack('bgm:8',7);await settle();h.c.hide();h.c.show();await settle();
  assert.equal(h.players.length,2);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-mounted-title-projection.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-mounted-title-projection", async () => {
      const menuDocument = __imp_1_menuDocument;
const env = { ...process.env }; delete env.PYTHONPATH;
const native = JSON.parse(execFileSync(process.execPath,
  ['scripts/run-python.mjs', 'tests/helpers/s07-title-projection-native.py'],
  { cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', timeout: 60000, windowsHide: true }));

// DEX FixedRenderGeometry.<init>/touchX/touchY0x3c62c/0x3c4f8/0x3c548
// keeps marginY0.5, while ARM64 host0x1a9ec0 truncates drawY to0.
// S22-01: the port shares the truncated margin 0, so the miss/hit edges
// move up one physical pixel (98/99 instead of the APK 99/100).
// MenuFrame_Render0x5208c/0x52190 supplies origin(0,99) to
// MenuFrame_checkTouchPoint0x51eb0 -> Menu_ProcessTouchMenuList0x51c64.
test('S07-R3-02 APK half-pixel margin misses row0 at physical y99 and hits it at y100', () => {
  assert.deepEqual(native.geometry, { width: 240, height: 401, logicalWidth: 240, logicalHeight: 400,
    scale: 1, marginX: 0, marginY: 0.5 });
  assert.deepEqual(native.drawOffset, [0, 0]);
  assert.deepEqual(native.cases, [
    { physical: [120, 99], point: [120, 98], origin: [0, 99], selected: 1, consumed: [-1, -1] },
    { physical: [120, 100], point: [120, 99], origin: [0, 99], selected: 0, consumed: [-1, -1] },
  ]);
});

test('S07-R3-02 production title mount forwards the live pack1 projector and retains other-pack defaults', () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const { doc, layer } = menuDocument();
    const create = doc.createElement;
    doc.createElement = tag => {
      const el = create(tag);
      el.removeEventListener = (type, listener) => {
        el.listeners[type] = (el.listeners[type] ?? []).filter(fn => fn !== listener);
      };
      return el;
    };
    const controller = createNativeTitleMenu({ deferMainMenuTouch: pack === 1 });
    controller.skipTitleGate(); controller.completeTitleDismiss(); controller.pressKey('down');
    assert.equal(controller.state.mainSelected, 1);
    const points = [], touch = controller.touch;
    controller.touch = (x, y) => { points.push({ x, y }); return touch(x, y); };
    let livePoint = { x: 120, y: 98 }, projections = 0;
    const c = createRop1HostContext({ GAME_PACK: { id: pack }, doc, screen: 'title', titleMenu: controller,
      titleMount: null, titleMountSig: null, lastTitleSuspended: false, lastPanelSig: null,
      rankingOverlay: null, exitOverlay: null, secondary: null,
      dom: { canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(),
        rop1DisplayPoint: () => { projections++; return livePoint; } } },
      titleLayer: layer,
      nativeTitleDismissOwnsInput: () => false,
      nativeTitleContinueOwnsInput: () => false, unlockAudio() {}, syncChrome() {},
      request: 7, requestTitlePaint() {}, handleTitleIntent() {}, syncTitleDestinationMusic() {},
    });
    c.state.dom.canvas.ownerDocument = doc;
    // Execute the actual lane mount, including its owner/suspension checks.
    c.syncTitleLayer();
    assert.ok(c.titleMount);
    const stage = c.titleMount.element;
    const event = { clientX: 120, clientY: 99, pointerId: 71, button: 0, detail: 1 };
    const button = () => stage.querySelector('[data-control="main-0"]');
    if (pack === 1) {
      stage.fire('pointerdown', event);
      assert.deepEqual(points, [{ x: 120, y: 98 }]);
      controller.commitPaint({ ...controller.paintIdentity(), view: 'main' });
      assert.equal(controller.state.mainSelected, 1);
      button().fire('pointerup', event); button().fire('click', event);
      assert.equal(points.length, 1, 'release/compatibility click never replaces the DOWN point');
      livePoint = { x: 120, y: 99 };
      stage.fire('pointerdown', { ...event, pointerId: 72 });
      controller.commitPaint({ ...controller.paintIdentity(), view: 'main' });
      assert.deepEqual(points, [{ x: 120, y: 98 }, { x: 120, y: 99 }]);
      assert.equal(controller.state.mainSelected, 0);
      assert.equal(projections, 2, 'each DOWN reads the current host adapter');
      c.secondary = { kind: 'options', phase: 'nogame' };
      stage.fire('pointerdown', event);
      assert.equal(projections, 2, 'the underlying title is suspended by its secondary owner');
      c.secondary = null; c.titleMenu = {};
      stage.fire('pointerdown', event);
      assert.equal(projections, 2, 'a stale title mount cannot project input');
    } else {
      button().fire('click', { detail: 0 });
      assert.equal(controller.state.mainSelected, 0, `pack${pack} retains semantic activation`);
      assert.equal(projections, 0);
    }
    c.titleMount.unmount();
  }
});

test('S07-R3-02 real production main-0 DOWN at 240x401 preserves the APK Options selection', async () => {
  await followupBrowser(async (page, errors) => {
    // TitleFrame_KeyPressed 0x5e1f8 cmp r3,#9 / 0x5e200 bgt 0x5e208 /
    // 0x5e204 pop: every delivered key is ignored while the MainFrame
    // counter is signed <= 9. The mounted stage publishes that gate as
    // data-title-gate. screen==='title' plus a fixed delay does not
    // prove the counter has passed 9, so '5' (keyForEvent ok) is a no-op
    // and the main view never appears.
    await page.waitForFunction(() => globalThis.document
      .querySelector('[data-native-title-menu="stage"]')
      ?.getAttribute('data-title-gate') === 'open');
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.s08Menus.state().title?.view === 'main');
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => globalThis.s08Menus.state().title?.mainSelected === 1);
    await page.waitForLoadState('networkidle');
    for (const [i, row] of native.cases.entries()) {
      // S22-01: click half a physical pixel above the APK edge to keep the
      // same logical point/expected selection (98/99 instead of 99/100)
      // while staying on the row button's hit area.
      const click = [row.physical[0], row.physical[1] - 0.5];
      const pressed = await downWhenIdle(page, ...click, 71 + i);
      assert.equal(pressed.control, 'main-0', 'the real DOM hit target is the first main row');
      assert.deepEqual(pressed.point, { x: row.point[0], y: row.point[1] });
      assert.equal(pressed.state.title.mainSelected, 1, 'DOWN queues until the scheduled Render');
      await page.waitForFunction(revision => !globalThis.s08Menus.state().busy
        && globalThis.s08Menus.state().title.revision > revision, pressed.state.title.revision);
      const rendered = await page.evaluate(() => globalThis.s08Menus.state());
      assert.equal(rendered.title.mainSelected, row.selected);
      assert.equal(rendered.title.view, 'main');
      assert.equal(rendered.halt, null);
      await page.evaluate(({ physical, id }) => globalThis.s08Menus.release(...physical, id),
        { physical: click, id: 71 + i });
      await page.waitForFunction(revision => globalThis.s08Menus.state().title.revision > revision,
        rendered.title.revision);
      const released = await page.evaluate(() => globalThis.s08Menus.state());
      assert.equal(released.title.mainSelected, row.selected, 'compatibility click stays inert');
      assert.equal(released.title.view, 'main');
      assert.equal(released.secondary, null);
    }
    assert.deepEqual(errors, []);
  }, { width: 240, height: 401 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-ranking-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-ranking-touch", async () => {
      const menuDocument = __imp_1_menuDocument;
const menu = () => createNativeNetworkMenu({ packId: 1, deferTouch: true });
const paint = controller => controller.commitPaint({ ...controller.paintIdentity(), netState: controller.paintState?.netState ?? controller.state.netState });

// NetMenu_OnMsgOpen0x58790 installs PointXY. MainFrame_setTouchPoint0x4df20
// only latches. NetMenu_Render0x5881c/0x589d8 checks it BEFORE choosing the page;
// NetMenu_checkTouchPoint0x58378..0x583a8 uses state0 mask0x1c01 (any point OK).
test('S07-V01: state0 touch then LEFT opens consentYES only at Render', () => {
  const c = menu(); c.touch(10, 10);
  assert.equal(c.state.netState, 0); c.pressKey('left');
  assert.equal(c.state.sel, 0); assert.equal(c.paintState.netState, 1);
  paint(c); assert.equal(c.state.netState, 1); assert.equal(c.state.sel, 0);
});

test('S07-V01: option touch uses Render-time selection, first positive point, and one consumption', () => {
  const c = menu(); c.pressKey('ok');
  const [x,y] = networkOptionRectsForPack(1)[0];
  c.touch(x+1, y+1); assert.equal(c.state.netState, 1);
  c.touch(150, y+1); c.pressKey('left');
  const stale = {...c.paintIdentity()}; c.invalidate(); c.commitPaint(stale);
  assert.equal(c.state.sel, 1);
  paint(c); assert.equal(c.state.sel, 0); assert.equal(c.state.netState, 1);
  assert.equal(c.consumePaintIntent(), null);
  // Approved ROP1-B20 (S06-07): deferred pack-1 ranking keeps pending X>=0.
  c.touch(0, 10); c.touch(x+1, y+1); paint(c);
  assert.equal(c.state.netState, 1, 'X=0 is not replaced by the later option');
  assert.equal(c.consumePaintIntent(), null);
  paint(c); assert.equal(c.consumePaintIntent(), null);
});

test('S07-V01: Pack2 retains immediate touch handling even when deferred mode is requested', () => {
  const c = createNativeNetworkMenu({packId:2, deferTouch:true});
  c.touch(10,10); assert.equal(c.state.netState,1);
});

test('S07-V01: a masked loading-page point cannot invalidate its unchanged loading plan', () => {
  let reads=0;
  const c=createNativeNetworkMenu({packId:1,deferTouch:true,readLocalRank(){reads++;return null;}});
  const first={...c.paintIdentity(),netState:5};
  c.touch(120,200);c.commitPaint(first);
  assert.equal(c.state.netState,0);assert.equal(reads,1);assert.equal(c.consumePaintIntent(),null);
  paint(c);assert.equal(c.state.netState,0);assert.equal(reads,1);
});

// Approved ROP1-B133 (S21-V01): period-50 title ranking waits for deadline (1050, then 1100), not deadline-9.
test('S07-V01/B133: the host schedules ranking Renders after its summary page', async () => {
  const controller = menu(), pages = [];
  let now = 1000;
  const c = createRop1HostContext({
    GAME_PACK:{id:1},screen:'title',request:7,appHidden:false,lastTick:1000,
    gameFrame:12,TITLE_CADENCE_MS:50,titleMount:null,titleMenu:{state:{view:'main'}},
    rankingOverlay:{controller,needsSummaryPaint:false},requestAnimationFrame(){},
    // MIDASKernelManager::currentTime 0x690b8 reads ftime for timer samples.
    Date:{now:()=>now},
    performance:{now:()=>now},
    gameTouchClock:()=>now,
    processNativeTitleContinue(){return false;},processNativeTitleDismiss(){},
    paintRankingOverlay:async()=>{pages.push(controller.paintState.netState);paint(controller);},
    paintTitleMenuOverlay:async()=>{},reportError(error){throw error;},
  });
  controller.touch(10,10);controller.pressKey('left');
  // MIDASKernelManager::timerLoop 0x6913c/0x69220..0x69224 admits
  // now+10 > deadline natively; B133 waits for deadline. MyTimer_setTimerAfterPaint
  // 0x56778 rearms from the scheduled boundary; timerCB 0x56898 renders every admitted frame.
  const frame = async time => { now=time;c.frameLoop(time);await settle(); };
  await frame(1039);assert.deepEqual(pages,[]);
  await frame(1040);assert.deepEqual(pages,[],'equality still waits');
  await frame(1041);assert.deepEqual(pages,[],'B133: deadline-9 waits');
  await frame(1050);assert.deepEqual(pages,[1]);
  assert.equal(controller.state.netState,1);assert.equal(controller.state.sel,0);
  await frame(1099);assert.deepEqual(pages,[1],'no duplicate render before rearm');
  await frame(1100);assert.deepEqual(pages,[1,1],'summary input does not disable later renders');
  assert.equal(c.gameFrame,14,'one Process for each accepted Render');
});

test('INT-L7: actual APK timer admits the ranking boundary and clamps repaint work', () => {
  // Executes timerLoop 0x690ec and MyTimer_setTimerAfterPaint 0x56778.
  // The helper resolves the checkout binary and dependencies without scratch
  // or an inherited PYTHONPATH, just like run-native-elf.mjs.
  const env={...process.env};delete env.PYTHONPATH;
  const output=execFileSync(process.execPath,['../../scripts/run-python.mjs','l7-native-timer.py'],
    {cwd:new URL('helpers/',__TESTS_URL),env,encoding:'utf8',timeout:120000,windowsHide:true});
  const native=JSON.parse(output);
  assert.deepEqual(native.boundary,[
    {now:1039,admitted:false},{now:1040,admitted:false},{now:1041,admitted:true},
    {now:1049,admitted:true},{now:1050,admitted:true},{now:1100,admitted:true},
  ]);
  assert.deepEqual(native.afterPaint,[
    {elapsed:0,delay:50},{elapsed:5,delay:45},{elapsed:20,delay:30},
    {elapsed:21,delay:30},{elapsed:75,delay:30},
  ]);
});

test('S07-V01: the real title host installs deferred ranking input', () => {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const { doc, layer } = menuDocument();
  const frameWrap = doc.createElement('div');
  doc.getElementById = id => id === 'native-ranking-layer' ? layer : null;
  const c=createRop1HostContext({
    GAME_PACK:{id:1},screen:'title',titleMenu:{},rankingOverlay:null,request:7,
    gate:{generation:7,issue:()=>7,current:()=>7,isCurrent:()=>true},nativeRankReadPending:false,
    doc, dom:{rankingLayer:layer, frameWrap}, loadRank:()=>null,
    closeExitOverlay(){},audioOwner:{stopBgm(){}},playingBgmKey:null,bgmPlayOk:false,
    lastPanelSig:null,syncChrome(){},paintRankingOverlay(){},notify(error){throw Error(error);},
  });
  assert.equal(c.openRankingOverlay(),true);
  // Deferred pack-1 ranking input: the touch only latches until Render.
  c.rankingOverlay.controller.touch(10,10);
  assert.equal(c.rankingOverlay.controller.state.netState,0);
});

test('S07-V01: the actual ranking painter projects the new page and commits only its accepted input', async () => {
  const controller=menu(),pages=[],music=[];
  let closed=0, presents=0;
  const spriteBank = JSON.parse(readFileSync(resolve(fileURLToPath(new URL('..', __TESTS_URL)), 'public/assets/sprites.json'), 'utf8'));
  const rcnoEntry = spriteBank.sprites.find(entry => entry.name === 's/RCNO');
  const c=createRop1HostContext({
    GAME_PACK:{id:1},screen:'title',request:7,
    rankingOverlay:{controller,token:7,mount:{refresh(){pages.push(controller.paintState?.netState);},unmount(){closed++;}},layer:{}},
    sprites:new Map([['s/RCNO', rcnoEntry]]),
    renderer:{
      font:{drawGlyph(){}},
      ctx:{save(){},restore(){},fillRect(){},strokeRect(){},clearRect(){},drawImage(){},beginPath(){},fill(){},stroke(){},measureText:()=>({width:10}),fillText(){},canvas:{width:240,height:400},globalAlpha:1,fillStyle:'#000',strokeStyle:'#000',font:''},
      clear(){},drawSpriteParts(){},drawAnchored(){},drawRunText(){},
      loadImage:async()=>({width:1,height:1}),
      present(){presents++;},
    },
    notify(error){throw Error(error);},
    api:{
      childItems:()=>Array.from({length:128},(_,i)=>({url:`img:${i}`,format:'png'})),
      loadMenuImagesBounded:async(items,loadOne)=>Promise.all(items.map(loadOne)),
    },
    pushTerminalReceipt(){},createTerminalReceipt:value=>value,
    ensureTrack:key=>music.push(key),lastPanelSig:null,syncChrome(){},requestTitlePaint(){},focusTitleSelection(){},
  });
  c.gate = { isCurrent: () => true };
  controller.touch(10,10);
  c.screen = 'game';
  await c.paintRankingOverlay(7);
  assert.equal(presents, 0);
  assert.equal(controller.state.netState,0,'stale receipt retains the latched point');
  c.screen = 'title';
  await c.paintRankingOverlay(7);
  assert.deepEqual(pages,[1]);assert.equal(controller.state.netState,1);
  controller.pressKey('left');controller.touch(150,227);
  await c.paintRankingOverlay(7);
  assert.equal(closed,1);assert.equal(c.rankingOverlay,null);assert.deepEqual(music,['bgm:8']);
});

// FixedRenderGeometry.touchX/Y DEX0x3c4f8/0x3c548 keeps the float margin while
// ARM64 display-fit 0x1a9ec0 truncates it for the draw quad. Approved
// ROP1-B86 (S22-R3-01-net) makes the ranking press project through the draw
// origin, so a drawn row and its touch row always coincide.
test('S22-R3-01-net: mounted ranking press projects through the draw origin', () => {
  const { doc, layer } = menuDocument();
  const controller = menu();
  const geometry = rop1DisplayGeometry(391, 845);
  const split = Object.freeze({ ...geometry, drawX: geometry.marginX + 20, drawY: geometry.marginY + 4 });
  const touches = [];
  const touch = controller.touch.bind(controller);
  controller.touch = (x, y) => { touches.push({ x, y }); return touch(x, y); };
  mountNativeNetworkMenu(doc, layer, controller, {
    pointForEvent: event => rop1DisplayPoint(event, split, { left: 0, top: 0, width: 391, height: 845 }),
  });
  layer.children[0].fire('pointerdown', { button: 0, pointerId: 3, clientX: 100, clientY: 400 });
  // drawX=20, drawY=100.6666: (100-20)/1.6291667=49.1 -> 49,
  // (400-100.6666)/1.6291667=183.7 -> 183. The float margins would give 61/186.
  assert.deepEqual(touches, [{ x: 49, y: 183 }]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-return-music-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-return-music-order", async () => {
      const menuDocument = __imp_2_menuDocument;
// Execute the modular lane owners, not a separate model of their audio order.
function host(kind, packId = 1) {
  const titleMenu = createNativeTitleMenu();
  titleMenu.skipTitleGate(); titleMenu.pressKey('ok');
  const events = [], pictures = [], ownersAtPresent = [], players = [];
  const doc = menuDocument(), layer = doc.createElement('div');
  const titleCommit = titleMenu.commitPaint;
  titleMenu.commitPaint = plan => { pictures.push(plan.view); return titleCommit(plan); };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, screen: 'title', request: 7, titleMenu,
    secondary: null, rankingOverlay: null, exitOverlay: null, titleMount: null, secondaryMount: null,
    secondaryMountSig: null, lastTitleSuspended: false,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    gate: { generation: 7, issue: () => 7, current: () => 7, isCurrent: token => token === 7 },
    nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false, rankingKeyForEvent: keyForEvent,
    createHelpMenu, advanceOwner, restampState, helpKey, helpTouch, helpRenderCached,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    manifest: (() => { const m = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')));
      m.audioByName.set('snd/_S_BG_08.ogg', { src: 'bgm8.ogg', name: 'snd/_S_BG_08.ogg' }); return m; })(),
    bgmAudio: () => ({ src: 'bgm8.ogg' }), isOptionsAudioHeld: () => false,
    renderer: {
      font: { drawGlyph() {}, measureLine: () => ({ width: 1 }), drawLine() {} },
      ctx: { save() {}, restore() {}, fillRect() {}, strokeRect() {}, clearRect() {}, drawImage() {},
        beginPath() {}, fill() {}, stroke() {}, measureText: () => ({ width: 10 }), fillText() {},
        canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', font: '' },
      clear() {}, drawSpriteParts() {}, drawAnchored() {}, drawRunText() {},
      loadImage: async () => ({ width: 1, height: 1 }),
      present() {
        events.push('present'); ownersAtPresent.push({ secondary: c.secondary, ranking: c.rankingOverlay });
      },
    },
    sprites: loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'))),
    api: {
      childItems: () => Array.from({ length: 128 }, (_, i) => ({ url: `img:${i}`, format: 'png' })),
      loadMenuImagesBounded: async (items, loadOne) => Promise.all(items.map(loadOne)),
    },
    paintSecondaryOverlay: async () => {
      const point = c.secondaryRenderPoint(); pictures.push('help');
      return { status: 'painted', point };
    },
    ensureSecondaryLayer: () => layer,
    syncChrome() {}, requestTitlePaint() {}, requestMenuPaint() {}, focusTitleSelection() {}, refreshTitleMount() {},
    pushTerminalReceipt() {}, createTerminalReceipt: value => value,
    notify(error) { throw Error(error); }, reportError(error) { throw error; }, handleTitleIntent() {},
  });
  const audioOwner = createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, paused: true, currentTime: 0,
      play() { this.paused = false; events.push('play'); return Promise.resolve(); },
      pause() { this.paused = true; }, removeAttribute() { this.src = ''; }, load() {} };
    players.push(player); return player;
  } });
  c.audioOwner = audioOwner;
  c.api.getAudioOwner = () => audioOwner;
  c.ports.audioOwner = audioOwner;
  c.runtime.audioOwner = audioOwner;
  let retiring;
  if (kind === 'help') {
    const owner = createMenuOwner('help');
    c.secondary = retiring = { kind, phase: 'nogame', owner, detail: null, renderPoint: null,
      returnTo: { type: 'title-main' }, leaf: restampState(createHelpMenu({ phase: 'nogame', renderCached: packId === 1 }), owner) };
    c.secondaryMount = mountHelpMenu(doc, layer, retiring.leaf, {
      nativePointerPress: packId === 1, onTouch: (x, y) => c.secondaryTouchAt(x, y), onClose: () => c.secondaryCancel(),
    }, owner);
  } else {
    const controller = createNativeNetworkMenu({ packId, deferTouch: packId === 1 });
    controller.pressKey('ok'); controller.pressKey('right');
    const rankingCommit = controller.commitPaint;
    controller.commitPaint = plan => { pictures.push(`ranking:${plan.netState}`); return rankingCommit(plan); };
    const mount = mountNativeNetworkMenu(doc, layer, controller);
    c.rankingOverlay = retiring = { controller, mount, token: 7, layer };
  }
  return { c, events, pictures, ownersAtPresent, players, layer, retiring,
    paint: () => kind === 'ranking' && c.rankingOverlay ? c.paintRankingOverlay(7) : c.paintTitleMenuOverlay(7) };
}

async function rankingResumeHost(page, packId = 1) {
  const h = host('ranking', packId), { c } = h;
  h.retiring.mount.unmount();
  const doc = menuDocument();
  let clock = 1000;
  // FixedRenderGeometry.touchX/Y DEX0x3c4f8/0x3c548: the production
  // ranking DOWN now reads the canvas adapter, even in extracted hosts.
  const canvas = doc.createElement('canvas');
  canvas.rop1DisplayPoint = event => rop1DisplayPoint(event,
    rop1DisplayGeometry(480, 800), canvas.getBoundingClientRect());
  Object.assign(c, {
    document: doc, canvas, rankingOverlay: null, nativeRankReadPending: false,
    Date: class extends Date { static now() { return clock; } },
    performance: { now: () => clock },
    closeExitOverlay() {}, loadRank: () => null,
    mg: null, paused: false, pack1HostBoundary: { flush() {} },
    pauseTimerForAppHide() {}, resumeTimerAfterAppShow() {},
    requestAnimationFrame() {}, processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {}, appHidden: false, gameFrame: 12,
    TITLE_CADENCE_MS: 50, lastTick: 950,
    // ROP1-B66 (S18-02): the pack-1 pump reads this clock, so it must advance
    // with the test's frame clock instead of staying at the initial sample.
    gameTouchClock: () => clock,
  });
  c.runtime.perfNow = () => clock;
  for (const holder of [c.runtime, c.ports]) {
    if (holder && Object.prototype.hasOwnProperty.call(holder, 'pack1FrameDelivery')) {
      delete holder.pack1FrameDelivery;
    }
  }
  c.pack1FrameDelivery = null;
  c.state.dom.rankingLayer = h.layer;
  doc.getElementById = id => id === 'native-ranking-layer' ? h.layer : null;
  c.state.dom.frameWrap = doc.createElement('div');
  c.doc = doc;
  assert.equal(c.openRankingOverlay(), true);
  h.retiring = c.rankingOverlay;
  const resumeCommit = h.retiring.controller.commitPaint;
  h.retiring.controller.commitPaint = plan => { h.pictures.push(`ranking:${plan.netState}`); return resumeCommit(plan); };
  h.retiring.controller.pressKey('ok');
  if (page === 2) {
    h.retiring.controller.pressKey('ok');
    if (packId === 1) {
      // NetMenu_HideNotify 0x587d0..0x587dc -> Network_Error 0x57698
      // reaches live retry2 from connecting3; ShowNotify 0x58250 retains it.
      doc.hidden = true; c.api.appHidden();
      doc.hidden = false; c.api.appVisible();
      // Settle that first retry Render before exercising a second Hide/Show.
      clock = 1050; c.frameLoop(clock); await settle();
      clock = 1100; c.frameLoop(clock); await settle();
      clock = 1150; c.frameLoop(clock); await settle();
      clock = 1000; c.lastTick = 950;
    }
  }
  assert.equal(h.retiring.controller.state.netState, page);
  h.retiring.controller.pressKey('right');
  h.retiring.mount.refresh();
  // Other packs paint on entry; this fixture starts at the settled page.
  h.events.length = 0; h.pictures.length = 0; h.ownersAtPresent.length = 0;
  return { ...h,
    visibility(hidden) {
      doc.hidden = hidden;
      if (hidden) c.api.appHidden();
      else c.api.appVisible();
    },
    async tick() { clock += 50; c.frameLoop(clock); await settle(); },
  };
}

// HelpMenu_Render 0x4a018 -> KeyPressed 0x4a1b0 and NetMenu_Render
// 0x589d8 -> KeyPressed 0x594c8 install MenuFrame 0x51ee4. Its
// load8/play1 at 0x51f24..30 occur before the entered body's flush
// (timerCB 0x568c4); CheckPlayBGM remains after flush at 0x568c8.
test('S07-R2-01: APK keys and touches play before the corresponding timer flush', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const output = execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's07-native-return-music.py'],
    { cwd: new URL('helpers/', __TESTS_URL), env, encoding: 'utf8', timeout: 120000, windowsHide: true });
  const traces = JSON.parse(output);
  assert.equal(traces.length, 6);
  for (const { owner, route, events } of traces) {
    const picture = route.startsWith('key') ? ['draw', 'main'] : ['draw', owner, owner === 'help' ? 4 : 5];
    assert.deepEqual(events, [['load', 8], ['play', 1], picture, ['flush'], ['audio-service']], `${owner}/${route}`);
  }
});

// Real MainFrame_HideNotify 0x4e294/ShowNotify 0x4e234 retain the network
// callbacks and touch latch. MenuFrame_SetElementFunc 0x51f24..0x51f30
// still loads/plays before timerCB's flush 0x568c4, while the ordinary
// CheckPlayBGM service stays after it at 0x568c8, including an idle resume.
test('S07-R2-01: APK Hide/Show preserves explicit menu-install music order on both ranking pages', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const output = execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's07-native-return-music.py', '--resume'],
    { cwd: new URL('helpers/', __TESTS_URL), env, encoding: 'utf8', timeout: 120000, windowsHide: true });
  const traces = JSON.parse(output);
  assert.equal(traces.length, 10);
  for (const { route, page, resume, events } of traces) {
    assert.equal(resume, true);
    const picture = route.startsWith('key') ? ['draw', 'main'] : ['draw', 'ranking', 5];
    const install = route === 'idle' ? [] : [['load', 8], ['play', 1]];
    assert.deepEqual(events, [...install, picture, ['flush'], ['audio-service']], `page${page}/${route}`);
  }
});

for (const page of [1, 2]) for (const route of ['body-back', 'mounted-back', 'retained-cancel', 'retained-no']) {
  test(`S07-R2-01: resumed ranking page${page} ${route} plays once before its first flush`, async () => {
    const h = await rankingResumeHost(page);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop', 'ranking entry freed clip8');
    assert.equal(h.c.audioOwner.snapshot().ok, true, 'the stopped owner still records a settled intent');
    if (route.startsWith('retained')) {
      h.retiring.mount.element.fire('pointerdown', pointer(...(route === 'retained-no' ? [150, 227] : [213, 383])));
    }
    h.visibility(true); h.visibility(false);
    assert.ok(h.c.audioOwner.snapshot().nativeRenderIntent, 'the real lifecycle installed the render hold');
    assert.deepEqual(h.events, [], 'Show alone cannot issue a new play request');
    if (route === 'body-back') h.c.routeRankingKey({ key: 'Escape' });
    if (route === 'mounted-back') h.retiring.mount.element.fire('keydown', { key: 'Escape' });
    await h.tick();
    assert.deepEqual(h.events, ['play', 'present']);
    const touch = route.startsWith('retained');
    assert.deepEqual(h.pictures, [touch ? `ranking:${page}` : 'main']);
    assert.equal(h.ownersAtPresent[0].ranking, touch ? h.retiring : null,
      'a retained touch keeps the retiring picture owner through present');
    assert.equal(h.c.rankingOverlay, null);
    assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, undefined);
    await h.paint(); await settle();
    assert.equal(h.events.filter(event => event === 'play').length, 1, 'no duplicate post-flush restart');
  });
}

for (const page of [1, 2]) test(`S07-R2-01: page${page} fresh post-Show pointer keeps its existing pre-flush play`, async () => {
  const h = await rankingResumeHost(page);
  h.visibility(true); h.visibility(false);
  h.retiring.mount.element.fire('pointerdown', pointer(213, 383));
  assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, undefined, 'the fresh gesture unlocks the stopped owner');
  await h.tick();
  assert.deepEqual(h.events, ['play', 'present']);
  assert.equal(h.ownersAtPresent[0].ranking, h.retiring);
  assert.equal(h.c.rankingOverlay, null);
});

for (const page of [1, 2]) test(`S07-R2-01: page${page} resume without menu installation retains post-flush recovery`, async () => {
  const h = await rankingResumeHost(page), finish = h.c.audioOwner.finishBgmRender;
  h.c.audioOwner.finishBgmRender = intent => { h.events.push('audio-service'); return finish(intent); };
  h.visibility(true); h.visibility(false);
  await h.tick();
  assert.deepEqual(h.events, ['present', 'audio-service']);
  assert.deepEqual(h.pictures, [`ranking:${page}`]);
  assert.equal(h.retiring.controller.state.netState, page);
  assert.equal(h.c.rankingOverlay, h.retiring);
  assert.equal(h.players.length, 0);
  assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, undefined);
});

for (const kind of ['help', 'ranking']) for (const route of ['key', 'canvas-point', 'mounted-press']) {
  test(`S07-R2-01: ${kind} ${route} plays once before present and publishes the owner afterwards`, async () => {
    const h = host(kind);
    if (kind === 'help') { h.c.ensureTrack('bgm:8', 7); await settle(); h.players[0].currentTime = 12; }
    h.events.length = 0;
    if (route === 'key') {
      if (kind === 'help') h.c.secondaryKey('cancel');
      else h.c.routeRankingKey({ key: 'Escape' });
      await settle(); // input completes before the next admitted timer callback
    } else {
      if (route === 'canvas-point') {
        if (kind === 'help') h.c.secondaryTouchAt(213, 383);
        else h.retiring.controller.touch(213, 383);
      } else h.layer.children[0].fire('pointerdown', pointer(213, 383));
      assert.equal(h.events.length, 0, 'a latched point alone cannot start music');
    }
    assert.equal(await h.paint(), 'painted'); await settle();
    // Approved ROP1-B94 (S16-01): Help's already-playing BG08 is not reloaded
    // by MenuFrame_SetElementFunc 0x51f24. Ranking still installs a stopped clip.
    if (kind === 'help') {
      assert.deepEqual(h.events, ['present']);
      assert.equal(h.players.length, 1);
      assert.equal(h.players[0].currentTime, 12);
      assert.equal(h.players[0].src, 'bgm8.ogg');
    } else {
      assert.deepEqual(h.events, ['play', 'present']);
    }
    assert.deepEqual(h.pictures, [route === 'key' ? 'main' : kind === 'help' ? 'help' : 'ranking:1']);
    if (route !== 'key') {
      assert.equal(h.ownersAtPresent[0][kind === 'help' ? 'secondary' : 'ranking'], h.retiring);
    }
    assert.equal(h.c.secondary, null); assert.equal(h.c.rankingOverlay, null);
    await h.paint(); await settle();
    assert.equal(h.events.filter(event => event === 'play').length, kind === 'help' ? 0 : 1,
      'no duplicate post-present restart');
  });
}

for (const route of ['key', 'touch']) test(`S07-R2-01: ranking selected NO via ${route} also services music before present`, async () => {
  const h = host('ranking');
  if (route === 'key') h.c.routeRankingKey({ key: 'Enter' });
  else h.retiring.controller.touch(150, 227);
  await h.paint(); await settle();
  assert.deepEqual(h.events, ['play', 'present']);
  assert.equal(h.c.rankingOverlay, null);
  if (route === 'touch') assert.equal(h.ownersAtPresent[0].ranking, h.retiring);
});

for (const kind of ['help', 'ranking']) for (const status of ['failed', 'stale']) {
  test(`S07-R2-01: ${kind} ${status} paint cannot service or publish a return`, async () => {
    const h = host(kind);
    if (kind === 'help') {
      h.c.secondaryTouchAt(213, 383);
      h.c.paintSecondaryOverlay = async () => ({ status, point: h.c.secondaryRenderPoint() });
    } else {
      h.retiring.controller.touch(213, 383);
      if (status === 'failed') {
        h.c.renderer.loadImage = async () => { throw new Error('injected ranking art failure'); };
      } else {
        h.c.gate = { isCurrent: () => false };
      }
    }
    if (kind === 'ranking' && status === 'failed') {
      await assert.rejects(h.paint(), /injected ranking art failure/);
    } else {
      assert.equal(await h.paint(), status);
    }
    assert.deepEqual(h.events, []);
    assert.equal(h.c[kind === 'help' ? 'secondary' : 'rankingOverlay'], h.retiring);
  });
}

test('S07-R2-01: a replaced Help point receipt cannot restart the current owner', async () => {
  const h = host('help'); h.c.secondaryTouchAt(213, 383);
  h.c.paintSecondaryOverlay = async () => {
    const point = h.c.secondaryRenderPoint();
    h.c.secondary.renderPoint = Object.freeze({ x: 50, y: 200 });
    return { status: 'painted', point };
  };
  await h.paint(); await settle();
  assert.deepEqual(h.events, ['present']); assert.equal(h.c.secondary, h.retiring);
});

test('S07-R2-01: a changed ranking revision during preparation cannot restart music', async () => {
  const h = host('ranking'); h.retiring.controller.touch(150, 227);
  const origLoad = h.c.renderer.loadImage;
  h.c.renderer.loadImage = async (...args) => { h.retiring.controller.pressKey('left'); return origLoad(...args); };
  assert.equal(await h.paint(), 'stale'); assert.deepEqual(h.events, []);
  assert.equal(h.c.rankingOverlay, h.retiring);
});

test('S07-R2-01: ranking music projection respects the current page and select-then-confirm rule', () => {
  const controller = createNativeNetworkMenu({ packId: 1, deferTouch: true });
  const commit = () => controller.commitPaint({ ...controller.paintIdentity() });
  controller.touch(213, 383);
  assert.equal(controller.returnMainPending, false, 'page0 consumes even the cancel zone as OK');
  commit(); assert.equal(controller.state.netState, 1);
  controller.touch(150, 227);
  assert.equal(controller.returnMainPending, false, 'first NO touch only selects it');
  commit(); assert.equal(controller.state.sel, 1);
  controller.touch(150, 227);
  const before = controller.state;
  assert.equal(controller.returnMainPending, true);
  assert.equal(controller.returnMainPending, true, 'inspection cannot consume the return');
  assert.equal(controller.state, before, 'inspection cannot publish the destination');
  commit(); assert.equal(controller.consumePaintIntent().type, 'return-main');
  assert.equal(controller.returnMainPending, false);
});

test('S07-R2-01: pack2 never acquires a deferred ranking music request', () => {
  const controller = createNativeNetworkMenu({ packId: 2, deferTouch: true });
  controller.pressKey('ok'); controller.pressKey('right');
  assert.equal(controller.touch(213, 383).intent.type, 'return-main');
  assert.equal(controller.returnMainPending, false);
});

test('S07-R2-01: pack2 retains its immediate Help return', async () => {
  const h = host('help', 2); h.c.ensureTrack('bgm:8', 7); await settle(); h.events.length = 0;
  h.c.secondaryTouchAt(213, 383); await settle();
  assert.equal(h.c.secondary, null); assert.deepEqual(h.events, ['play']);
  await h.paint(); assert.deepEqual(h.events, ['play', 'present']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-followup-menus.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-followup-menus", async () => {
      const menuDocument = __imp_1_menuDocument;
const env = { ...process.env }; delete env.PYTHONPATH;
const native = JSON.parse(execFileSync(process.execPath,
  ['scripts/run-python.mjs', 'tests/helpers/s08-followup-native.py'],
  { cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
const physical = (x, y) => ({ clientX: x, clientY: y, pointerId: 71,
  pointerType: 'touch', button: 0, detail: 1 });
function testDocument() {
  const value = menuDocument(), create = value.doc.createElement;
  value.doc.createElement = tag => {
    const el = create(tag);
    el.removeEventListener = (type, fn) => {
      el.listeners[type] = (el.listeners[type] ?? []).filter(listener => listener !== fn);
    };
    return el;
  };
  return value;
}

// DEX FixedRenderGeometry.touchX/Y code_items 0x3c4f8/0x3c548.
// NetMenu_OnMsgOpen 0x58790 installs ElementPointXY 0x4df7c;
// NetMenu_checkTouchPoint 0x58338 uses base149+77 for the option row.
// The host projects DOWN before the guest's inclusive hit test.
test('S22-R3-01-net ranking DOWN preserves the APK point and waits for Render', () => {
  assert.deepEqual(native.projection.map(row => row.point), [[120, 135], [89, 225], [89, 226]]);
  // S22-01 review: 393x873 fused bridge drawY is 108 (DEX float 109), so the
  // shared origin projects physical (197,331) to (120,136).
  for (const row of native.projection) {
    const { doc, layer } = testDocument();
    const controller = createNativeNetworkMenu({ packId: 1, deferTouch: true });
    controller.pressKey('ok');
    const seen = [];
    const touch = controller.touch;
    controller.touch = (x, y) => { seen.push({ x, y }); return touch(x, y); };
    const geometry = rop1DisplayGeometry(row.width, row.height);
    const pointForEvent = event => rop1DisplayPoint(event, geometry,
      { left: 0, top: 0, width: row.width, height: row.height });
    const mounted = mountNativeNetworkMenu(doc, layer, controller, { pointForEvent });
    mounted.element.getBoundingClientRect = () => ({ left: 0, top: 108, width: 393, height: 655 });
    const button = mounted.element.children[0];
    // S22-01 review: 393x873 fused drawY is 108 (DEX 109), so shift the DOWN
    // by 1 to keep the shared-origin logical point on the DEX row.
    const event = physical(row.physical[0], row.physical[1] - 1);
    const point = { x: row.point[0], y: row.point[1] };
    mounted.element.fire('pointerdown', { ...event, target: button });
    assert.deepEqual(seen, [point], 'the adapter point arrives on DOWN, while held');
    assert.equal(controller.state.netState, 1, 'DOWN only latches');
    // NetMenu_KeyPressed0x594a8 -> Network_Rank_Use0x57648 ->
    // Network_Connect0x57478 enters progress state3, before retry state2.
    assert.equal(controller.paintState.netState, point.y === 226 ? 3 : 1);
    controller.commitPaint(controller.paintIdentity());
    assert.equal(controller.state.netState, point.y === 226 ? 3 : 1);
    button.fire('pointerup', event);
    button.fire('click', event);
    assert.deepEqual(seen, [point], 'release and compatibility click do not redeliver');
    mounted.element.children[0].fire('click', { detail: 0 });
    assert.equal(seen.length, 2, 'assistive activation stays semantic');
    mounted.unmount();
    mounted.element.fire('pointerdown', event);
    assert.equal(seen.length, 2, 'detached owner stays inert');
  }
});

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
function notebookCases() {
  const charStates = new Array(25).fill(0);
  for (const row of [0, 2, 6, 8, 13, 15, 19]) charStates[row] = 1;
  const rows = buildCharacterRows(charStates, catalogs);
  const keywordStates = new Array(80).fill(0);
  for (const id of [0, 1, 2, 79]) keywordStates[id] = 2;
  return [
    { kind: 'char', mount: mountCharacterList, state: createCharacterList({ rows }),
      selectors: ['[data-action="char-confirm"]', '[data-action="cancel"]'] },
    { kind: 'char', mount: mountCharacterDetail, state: createCharacterDetail({ row: 0, catalogs }),
      selectors: ['[data-action="detail-any-touch"]'] },
    { kind: 'keyword', mount: mountKeywordMenu,
      state: createKeywordMenu({ keywordStates, catalogs, category: 2 }),
      selectors: ['[data-action="keyword-category"][data-category="2"]', '[data-action="keyword-confirm"]', '[data-action="cancel"]'] },
    { kind: 'keyword', mount: mountKeywordDetail,
      state: createKeywordDetail({ id: 0, keywordState: 2, catalogs, packId: 1 }),
      selectors: ['[data-action="detail-any-touch"]'] },
  ];
}

// CharMenu_OnMsgOpen 0x2f9b4 / KeywordMenu_OnMsgOpen 0x4cf4c
// install ElementPointXY. CharInfoMenu0x2f5a4/KeywordDscMenu0x4bdac
// install ElementAnyPointOK. onHandleEvent0x56994 dispatches DOWN
// immediately; PointXY retains it for Render, AnyPointOK emits -5 now.
test('S12-R3-05 character/keyword rows, categories, cancel and details deliver DOWN once', () => {
  assert.deepEqual(native.pressTrace, { down: [69, 121], secondDown: [69, 121], release: [69, 121],
    anyDown: [-5], anyRelease: [-5] });
  for (const row of notebookCases()) for (const selector of row.selectors) {
    const { doc, layer } = testDocument(), points = [];
    let semantic = 0;
    const mounted = row.mount(doc, layer, row.state, { nativePointerPress: true,
      pointForEvent: event => rop1DisplayPoint(event, rop1DisplayGeometry(240, 400),
        { left: 0, top: 0, width: 240, height: 400 }),
      onTouch: (x, y) => points.push({ x, y }),
      onCancel: () => { semantic++; }, onClose: () => { semantic++; },
    });
    const button = layer.children[0].querySelector(selector);
    assert.ok(button, `${row.state.kind} ${selector}`);
    const x = parseFloat(button.style.left) * 2.4 + 0.75;
    const y = parseFloat(button.style.top) * 4 + 0.75;
    const point = { x: Math.trunc(x), y: Math.trunc(y) };
    const event = physical(x, y);
    button.fire('pointerdown', event);
    assert.deepEqual(points, [point], `${row.state.kind} ${selector} receives held DOWN`);
    button.fire('pointerup', event);
    button.fire('click', event);
    assert.deepEqual(points, [point]);
    assert.equal(semantic, 0, 'compatibility click cannot enter the semantic callback');
    button.fire('click', { detail: 0 });
    assert.equal(points.length + semantic, 2, 'one accessible activation');
    mounted.unmount();
    button.fire('pointerdown', event);
    assert.equal(points.length + semantic, 2, 'retired controls are inert');
  }
});

test('S12-R3-05 secondary notebook wiring enables projected DOWN only in pack1', () => {
  for (const packId of [1, 2, 3, 4, 5, 6]) for (const row of notebookCases()) {
    const { doc, layer } = menuDocument();
    const detail = row.state.kind.endsWith('detail') ? row.state : null;
    const owner = createMenuOwner(row.kind);
    const leaf = restampState(row.state, owner);
    let projections = 0;
    const c = createRop1HostContext({ GAME_PACK: { id: packId }, doc, catalogs,
      secondary: { kind: row.kind, leaf, detail, owner, renderPoint: null },
      secondaryMount: null, secondaryMountSig: null,
      dom: { canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(),
        rop1DisplayPoint: () => { projections++; return { x: 69, y: 121 }; } } },
      secondaryLayer: layer,
    });
    c.syncSecondaryLayer();
    const selector = row.selectors[0];
    const button = layer.querySelector?.(selector) ?? layer.children[0]?.querySelector?.(selector);
    assert.ok(button, `${row.kind} ${selector} pack${packId} mounted`);
    button.fire('pointerdown', physical(69, 121));
    if (packId !== 1) {
      assert.equal(projections, 0, `pack${packId} never projects a DOM DOWN`);
      assert.equal(c.secondary?.renderPoint ?? null, null, `pack${packId} DOWN stays inert`);
      continue;
    }
    assert.ok(projections >= 1, 'pack1 DOWN reads the live canvas adapter');
    if (detail) {
      assert.equal(c.secondary?.detail, null, 'detail AnyPointOK consumes the DOWN at once');
    } else {
      assert.deepEqual(c.secondary?.renderPoint, { x: 69, y: 121 });
    }
  }
});

test('S12-R3-05 notebook mounts without the pack1 flag retain click activation', () => {
  for (const row of notebookCases()) {
    const { doc, layer } = testDocument();
    let actions = 0;
    row.mount(doc, layer, row.state, { nativePointerPress: false,
      pointForEvent: () => assert.fail('other packs do not project a DOM DOWN'),
      onTouch: () => { actions++; }, onCancel: () => { actions++; }, onClose: () => { actions++; },
    });
    const button = layer.children[0].querySelector(row.selectors[0]);
    button.fire('pointerdown', physical(69, 121));
    assert.equal(actions, 0);
    button.fire('click', { detail: 1 });
    assert.equal(actions, 1);
  }
});

// GMenuFrame_SetElementFunc 0x3af98 also installs ElementPointXY.
// This overview path already exists at base and must stay press-latched.
test('S12-R3-05 ordinary production notebook overview already queues adapter DOWN', () => {
  const { c, session, menu } = inventoryHost();
  const { doc, layer } = testDocument();
  session.gamePack = { ...session.gamePack, id: 1 };
  menu.close(); menu.open(1);
  Object.assign(c, { document: doc, syncFrameErrorOwnership() {},
    canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(),
      rop1DisplayPoint: () => ({ x: 80, y: 125 }) },
  });
  c.doc = doc;
  c.state.menu.nativeMenuLayer = layer;
  c.syncNativeMenuLayer();
  const button = layer.querySelector('[data-menu-action="overview-confirm"]');
  assert.ok(button);
  button.fire('pointerdown', physical(80.75, 125.75));
  assert.deepEqual({ x: c.pendingOverviewMenuPoint.x, y: c.pendingOverviewMenuPoint.y }, { x: 80, y: 125 });
  assert.equal(menu.snapshot().leaf, false, 'DOWN waits for the overview Render');
  button.fire('pointerup', physical(80.75, 125.75));
  button.fire('click', physical(80.75, 125.75));
  assert.equal(menu.snapshot().leaf, false, 'compatibility click does not eagerly confirm');
});

test('S22-R3-01-net production ranking mount reads the current pack1 display adapter', () => {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  // The choice-terminal lane resolves pack identity from the active
  // registry pack (its production boot source), so align it per case.
  const savedPack = getGamePack(1);
  try {
  for (const packId of [1, 2, 3, 4, 5, 6]) {
    setActiveGamePack(getGamePack(packId) ?? savedPack);
    const { doc, layer } = menuDocument();
    let livePoint = { x: 120, y: 135 }, projections = 0;
    const frameWrap = doc.createElement('div');
    doc.getElementById = id => id === 'native-ranking-layer' ? layer : null;
    const c = createRop1HostContext({ GAME_PACK: { id: packId }, doc,
      screen: 'title', titleMenu: {}, rankingOverlay: null, request: 7,
      gate: { generation: 7, issue: () => 7, current: () => 7, isCurrent: () => true },
      closeExitOverlay() {}, nativeRankReadPending: false,
      loadRank: () => null,
      sprites: loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'))),
      dom: { canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(),
        rop1DisplayPoint: () => { projections++; return livePoint; } }, rankingLayer: layer, frameWrap },
      audioOwner: { stopBgm() {} }, playingBgmKey: null, bgmPlayOk: false, unlockAudio() {},
      renderer: makeStubRenderer({ font: { drawGlyph() {} }, clear() {}, drawSpriteParts() {}, drawAnchored() {}, drawRunText() {}, present() {} }),
      manifest: loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'))),
      api: {
        childItems: () => Array.from({ length: 128 }, (_, i) => ({ url: `img:${i}`, format: 'png' })),
        loadMenuImagesBounded: async (items, loadOne) => Promise.all(items.map(loadOne)),
      },
      lastPanelSig: null, syncChrome() {}, paintRankingOverlay() {}, notify: assert.fail,
    });
    assert.equal(c.openRankingOverlay(), true);
    const controller = c.rankingOverlay.controller;
    const seen = [];
    const origTouch = controller.touch;
    controller.touch = (x, y) => { seen.push({ x, y }); return origTouch(x, y); };
    const stage = c.rankingOverlay.mount.element ?? layer.children[0];
    const button = stage.querySelector?.('[data-action="network-opt-0"]') ?? stage.querySelector?.('button') ?? stage.children?.[0];
    assert.ok(button, `pack${packId} ranking mount rendered a control`);
    projections = 0;
    stage.fire('pointerdown', physical(120, 135));
    if (packId !== 1) {
      assert.deepEqual(seen, [], `pack${packId} never delivers a projected DOM DOWN`);
      continue;
    }
    assert.deepEqual(seen, [{ x: 120, y: 135 }]);
    livePoint = { x: 89, y: 225 };
    stage.fire('pointerdown', physical(89, 225));
    assert.deepEqual(seen.at(-1), { x: 89, y: 225 });
    stage.fire('pointerdown', { ...physical(0, 0), rop1GuestPoint: { x: 120, y: 135 } });
    assert.deepEqual(seen.at(-1), { x: 120, y: 135 });
  }
  } finally {
    setActiveGamePack(savedPack);
  }
});

// MainFrame_checkPointCancel 0x4dc94..0x4dcf0 tests inclusive
// (188,368,50,30) before OptionMenu's rows (0x5a844).
test('S22-R3-03 options back already preserves the projected DOWN instead of a fixed point', () => {
  assert.deepEqual(native.optionsProjection, [[200, 367], [200, 368]]);
  assert.deepEqual(native.optionsKeys, [[], [-16]]);
  // S22-01 review: 393x873 fused drawY is 108 (DEX 109), so the cancel
  // y368 edge is at physical 710.6; 710 stays 367 and 711 is 368.
  for (const [i, y] of [710, 711].entries()) {
    const { doc, layer } = testDocument();
    const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame' });
    const seen = [];
    let semanticBacks = 0;
    const mounted = mountOptionsMenu(doc, layer, state, {
      nativePointerPress: true,
      pointForEvent: event => rop1DisplayPoint(event, rop1DisplayGeometry(393, 873),
        { left: 0, top: 0, width: 393, height: 873 }),
      onTouch: (x, y) => seen.push({ x, y }), onBack: () => { semanticBacks++; },
    });
    const wrap = layer.children[0], button = wrap.querySelector('[data-action="options-back"]');
    const event = physical(328, y);
    wrap.fire('pointerdown', { ...event, target: button });
    assert.deepEqual(seen, [{ x: 200, y: 367 + i }]);
    const result = optionsTouch(state, seen[0].x, seen[0].y);
    assert.equal(result.effect?.type ?? null, i ? 'options-commit' : null);
    button.fire('pointerup', event);
    button.fire('click', event);
    assert.equal(semanticBacks, 0, 'physical click never calls the fixed semantic back callback');
    button.fire('click', { detail: 0 });
    assert.equal(semanticBacks, 1, 'assistive back remains available');
    mounted.unmount();
  }
});

test('S22-R3-03 ordinary options stays open at CSS (328,710) in a 393x873 viewport', async () => {
  // S22-01 review: fused drawY is 108, so CSS y710 stays logical 367.
  await followupBrowser(async (page, errors) => {
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus.state();
      return st.title?.view === 'main' && !st.busy;
    });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus.state();
      return st.secondary === 'options' && !st.busy;
    });
    const button = page.locator('button[data-action="options-back"]');
    await button.waitFor({ state: 'visible' });
    await page.waitForLoadState('networkidle'); // wait for the first options art/Render
    assert.equal(await page.evaluate(() => globalThis.document.elementFromPoint(328, 710)?.getAttribute('data-action')), 'options-back');
    const pressed = await downWhenIdle(page, 328, 710);
    assert.deepEqual(pressed.point, { x: 200, y: 367 });
    assert.equal(pressed.action, 'options-back');
    assert.deepEqual(pressed.state.point, { x: 200, y: 367 });
    await page.waitForFunction(startFrame => {
      const st = globalThis.s08Menus.state();
      return st.point === null && st.frame !== startFrame && !st.busy;
    }, pressed.state.frame);
    assert.equal(await page.evaluate(() => globalThis.s08Menus.state().secondary), 'options');
    assert.deepEqual(await page.evaluate(async () => (await import('/src/packs/rop1/adapters/world-input.js')).eventLogicalPoint({ clientX: 328, clientY: 710 })),
      { x: 200, y: 367 });
    const releaseFrame = await page.evaluate(() => {
      const frame = globalThis.s08Menus.state().frame;
      globalThis.s08Menus.release(328, 710, 71);
      return frame;
    });
    await page.waitForFunction(startFrame => {
      const st = globalThis.s08Menus.state();
      return st.frame !== startFrame && !st.busy;
    }, releaseFrame);
    assert.equal(await page.evaluate(() => globalThis.s08Menus.state().secondary), 'options');
    assert.deepEqual(errors, []);
  });
});

// EndMenu_Render 0x4c45c/0x4c470 supplies (65,120) to
// EndMenu_checkTouchPoint 0x4c07c -> Menu_ProcessTouchTable 0x51d30.
// DEX touchY 0x3c566..0x3c580 yields 119 above that first row. S22-01: the
// port draws from the truncated margin 299, so the first click shifts to
// CSS y319 to keep logical 119 (the second click is unchanged).
test('S12-R3-04 ending-grid stage latches the APK DOWN point above the second cell', () => {
  assert.deepEqual(native.endingProjection, [[88, 119], [88, 120]]);
  assert.deepEqual(native.endingSelection, [0, 1]);
  for (const [i, y] of [319, 321].entries()) {
    const { doc, layer } = testDocument();
    const controller = createNativeTitleMenu({ createdAt: 0, now: () => 60000,
      endings: [], deferEndingMenuTouch: true });
    for (const key of ['ok', 'ok', 'down', 'down', 'ok']) controller.pressKey(key);
    assert.equal(controller.state.view, 'endings');
    const seen = [], touch = controller.touch;
    controller.touch = (x, y) => { seen.push({ x, y }); return touch(x, y); };
    const geometry = rop1DisplayGeometry(1082, 2402);
    const mounted = mountNativeTitleMenu(doc, layer, controller, {
      nativePointerCoordinates: true, nativePointerPress: true,
      pointForEvent: event => rop1DisplayPoint(event, geometry,
        { left: 0, top: 0, width: 412, height: 915 }, 2.625),
    });
    mounted.element.getBoundingClientRect = () => ({ left: 0, top: geometry.drawY / 2.625,
      width: (geometry.vertices[2] - geometry.drawX) / 2.625,
      height: (geometry.vertices[5] - geometry.vertices[1]) / 2.625 });
    const event = physical(151.3082539683, y);
    mounted.element.fire('pointerdown', event);
    assert.deepEqual(seen, [{ x: 88, y: 119 + i }]);
    assert.equal(controller.state.endingSelected, 0, 'selection waits for Render');
    controller.commitPaint({ ...controller.paintIdentity(), view: 'endings' });
    assert.equal(controller.state.endingSelected, native.endingSelection[i]);
    mounted.element.fire('pointerup', event);
    mounted.element.fire('click', event);
    assert.equal(seen.length, 1, 'release never replaces or repeats the stored DOWN');
    mounted.unmount();
  }
});

test('S12-R3-04 production title/gallery mount supplies the live pack1 adapter', () => {
  for (const id of [1, 2, 3, 4, 5, 6]) {
    const { doc, layer } = menuDocument();
    const controller = createNativeTitleMenu({ createdAt: 0, now: () => 60000,
      endings: [], deferEndingMenuTouch: true });
    for (const key of ['ok', 'ok', 'down', 'down', 'ok']) controller.pressKey(key);
    assert.equal(controller.state.view, 'endings');
    const seen = [];
    const origTouch = controller.touch;
    controller.touch = (x, y) => { seen.push({ x, y }); return origTouch(x, y); };
    let livePoint = { x: 88, y: 119 }, projections = 0;
    const c = createRop1HostContext({ GAME_PACK: { id }, doc, screen: 'title', titleMenu: controller,
      titleMount: null, titleMountSig: null, rankingOverlay: null, exitOverlay: null,
      dom: { canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(),
        rop1DisplayPoint: () => { projections++; return livePoint; } } },
      titleLayer: layer,
    });
    c.state.dom.canvas.ownerDocument = doc;
    c.syncTitleLayer();
    assert.ok(c.titleMount, `pack${id} title mount installed`);
    const stage = c.titleMount.element;
    stage.fire('pointerdown', physical(88, 119));
    if (id !== 1) {
      assert.equal(projections, 0, `pack${id} never projects a DOM DOWN`);
      assert.deepEqual(seen, []);
      continue;
    }
    assert.deepEqual(seen, [{ x: 88, y: 119 }]);
    stage.fire('pointerdown', { ...physical(0, 0), rop1GuestPoint: { x: 88, y: 120 } });
    assert.deepEqual(seen.at(-1), { x: 88, y: 120 });
  }
});

test('S12-R3-04 ordinary ending gallery keeps selection0 above cell1 at DPR2.625', async () => {
  await followupBrowser(async (page, errors) => {
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus.state();
      return st.title?.view === 'main' && !st.busy;
    });
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus.state();
      return st.title?.view === 'new' && !st.busy;
    });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus.state();
      return st.title?.view === 'endings' && !st.busy;
    });
    await page.waitForLoadState('networkidle');
    for (const [i, y] of [319, 321].entries()) {
      const pressed = await downWhenIdle(page, 151.3082539683, y, 81 + i);
      assert.deepEqual(pressed.point, { x: 88, y: 119 + i });
      assert.equal(pressed.state.title.endingSelected, 0, 'DOWN is latched before Render');
      await page.waitForFunction(startFrame => {
        const st = globalThis.s08Menus.state();
        return st.frame !== startFrame && !st.busy;
      }, pressed.state.frame);
      assert.equal(await page.evaluate(() => globalThis.s08Menus.state().title.endingSelected), native.endingSelection[i]);
      const releaseFrame = await page.evaluate(({ y, id }) => {
        const frame = globalThis.s08Menus.state().frame;
        globalThis.s08Menus.release(151.3082539683, y, id);
        return frame;
      }, { y, id: 81 + i });
      await page.waitForFunction(startFrame => {
        const st = globalThis.s08Menus.state();
        return st.frame !== startFrame && !st.busy;
      }, releaseFrame);
      assert.equal(await page.evaluate(() => globalThis.s08Menus.state().title.endingSelected), native.endingSelection[i]);
    }
    assert.deepEqual(errors, []);
  }, { width: 412, height: 915, dpr: 2.625 });
});

// MainFrame_checkScrollBar 0x4de90 checks inclusive upper y107..161
// BEFORE lower y161..215; 0x4dee4 sends -1. CharMenu_checkTouchPoint
// 0x2f67c calls it unconditionally; actual CharMenu_KeyPressed0x2fa00
// wraps a seven-entry selection0 to6 (native page2) on that shared edge.
// Approved ROP1-B136 (S08-01): the port uses strict upper bounds, so the
// shared y=161 edge is the first DOWN pixel (1, page 0) instead of UP.
test('S12-R3-06 character scrollbar sends the shared edge DOWN under Approved ROP1-B136', () => {
  assert.deepEqual(native.charScroll.map(({ point, keys, selected, page }) => ({ point, keys, selected, page })), [
    { point: [175, 160], keys: [-1], selected: 6, page: 2 },
    { point: [175, 161], keys: [-1], selected: 6, page: 2 },
    { point: [175, 162], keys: [-2], selected: 1, page: 1 },
  ]);
  for (const i of [1, 0, 2]) {
    const y = [160.5, 161.5, 162.5][i];
    const { doc, layer } = testDocument(), points = [];
    const state = notebookCases()[0].state;
    const mounted = mountCharacterList(doc, layer, state, { nativePointerPress: true,
      pointForEvent: event => rop1DisplayPoint(event, rop1DisplayGeometry(240, 400),
        { left: 0, top: 0, width: 240, height: 400 }),
      onTouch: (x, y) => points.push({ x, y }),
    });
    const button = layer.children[0].querySelector(`[data-action="char-scroll-${i === 0 ? 'up' : 'down'}"]`);
    const event = physical(175.5, y), point = { x: 175, y: Math.trunc(y) };
    button.fire('pointerdown', event);
    const held = [...points];
    button.fire('pointerup', event);
    button.fire('click', event);
    assert.deepEqual({ held, afterClick: points }, { held: [point], afterClick: [point] },
      'the lower CSS target must not invent a DOWN action point');
    const result = characterListTouch(state, points[0].x, points[0].y);
    const improved = i === 1 ? { selected: 1, page: 0 } : null;
    assert.equal(result.state.selectedIndex, improved ? improved.selected : native.charScroll[i].selected);
    assert.equal(result.state.page, improved ? improved.page : native.charScroll[i].page - 1);
    button.fire('click', { detail: 0 });
    assert.equal(points.length, 2, 'one semantic scrollbar activation stays available');
    mounted.unmount();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s10-held-clr.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s10-held-clr", async () => {
// Execute the modular lanes' actual keydown, entry/return owners, menu
// controller, choice controller and VM; only browser painting/audio are omitted.
function choiceHost(pack = 1, { realChrome = false } = {}) {
  const h = makeS05TouchHost({ choice: true, pack }), c = h.c;
  const chrome = [];
  Object.assign(c, {
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    resaveRecoveryModalOwnsInput: () => false, menuAcquireQueue: [], isOrdinaryPopupAckEvent,
    resolveMenuAction, tickDialogueReveal: () => false, focusCanvas() {},
    isNativeActivatableTarget,
    renderer: { invalidate() {} }, closeSecondary() {}, clearMenuDrafts() {},
    MENU_CADENCE_MS: 50, gameTickMs: 33, lastTick: 0,
    ...(realChrome ? {} : {
      toggleSoundMuted: () => chrome.push('sound'), toggleFullscreen: () => chrome.push('fullscreen'),
    }),
  });
  if (realChrome) {
    // Real host chrome seams with observable browser state: the sound
    // toggle flips the hidden button text/aria-pressed and mutes the audio
    // owner; fullscreen issues exactly one requestFullscreen call.
    const soundBtn = { textContent: '소리 켜짐', attrs: {},
      setAttribute(name, value) { this.attrs[name] = value; } };
    let fullRequests = 0;
    Object.assign(c, {
      soundBtn,
      audioOwner: { setMuted(value) { this.muted = value; },
        snapshot() { return { bgmKey: null, ok: true }; } },
    });
    c.state.dom.soundBtn = soundBtn;
    Object.defineProperty(c, 'fullRequests', { configurable: true, enumerable: true, get: () => fullRequests });
    c.state.dom.canvas.ownerDocument = {
      fullscreenElement: null, fullscreenEnabled: true,
      documentElement: { requestFullscreen() { fullRequests += 1; return Promise.resolve(); } },
    };
  }
  return { ...h, chrome, key(extra = {}) {
    const event = { key: 'Escape', code: 'Escape', repeat: false, cancelable: true, target: { tagName: 'BODY' },
      preventDefault() { this.defaultPrevented = true; }, ...extra };
    c.handleDocumentKeyDown(event);
    return event;
  } };
}

test('S10-01 original guest delivers held CLR and alternates the phase9 owners', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['../../scripts/run-python.mjs', 's10-native-input.py'],
    { cwd: new URL('helpers/', __TESTS_URL), env, encoding: 'utf8', timeout: 120000, windowsHide: true }));
  assert.deepEqual(native.repeats, ['notebook', 'choice', 'notebook', 'choice', 'notebook']
    .map((owner, repeat) => ({ repeat, owner, phase: 9 })));
  assert.deepEqual(native.closing, [{ phase: 8, owner: true }, { phase: 1, owner: true }]);
});

// onHandleEvent 0x56974..0x56990 forwards each event2 regardless of r2.
// EventMgr_KeyPressed 0x37a2c..0x37a34 opens tab1 and GMenuFrame_KeyPressed
// 0x3b1e4..0x3b1f4 restores the unchanged choice on the next CLR.
test('S10-01 held Escape alternates notebook and unchanged, uncommitted choice', () => {
  const h = choiceHost(), before = h.session.snapshot(), owners = [], prevented = [];
  for (let repeat = 0; repeat < 5; repeat++) {
    const event = h.key({ repeat: repeat > 0 });
    prevented.push(event.defaultPrevented === true);
    owners.push(h.menu.isOpen() ? 'notebook' : 'choice');
    if (h.menu.isOpen()) {
      assert.equal(h.menu.snapshot().tab, 1);
      assert.equal(h.menu.snapshot().choiceRef, true);
    }
    assert.equal(h.session.select.id, before.select.id);
    assert.equal(h.session.select.confirmed, false);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, 9);
    assert.deepEqual(h.session.snapshot().switches, before.switches);
  }
  assert.deepEqual(owners, ['notebook', 'choice', 'notebook', 'choice', 'notebook']);
  assert.deepEqual(prevented, [true, true, true, true, true]);
});

test('S10-01 confirmed phases8..1 and protected host targets still reject CLR', () => {
  for (const phase of [8, 1]) {
    const h = choiceHost(); h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > phase) h.c.choiceOwner.controller.onPaintSuccess();
    h.key({ repeat: true });
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase);
  }
  for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true },
    { isComposing: true }, { target: { tagName: 'INPUT' } }]) {
    const h = choiceHost(); h.key(); h.key({ repeat: true, ...extra });
    assert.equal(h.menu.isOpen(), true);
  }
  const h = choiceHost(); h.key(); h.c.paused = true; h.key({ repeat: true });
  assert.equal(h.menu.isOpen(), true);
});

test('S10-01 notebook repeats retain S11 delivery for pack1 and other-pack guards', () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const h = choiceHost(pack); h.menu.open(1, { choiceRef: pack !== 1 });
    h.key({ repeat: true });
    // S11-R2-01 admits pack1 CLR to this fixture's ordinary menu controller;
    // onHandleEvent 0x5698c does not filter it using the repeat count.
    assert.equal(h.menu.isOpen(), pack !== 1);
  }
  const h = choiceHost(); h.key();
  for (const [key, code] of [['m', 'KeyM'], ['f', 'KeyF']]) h.key({ key, code, repeat: true });
  assert.deepEqual(h.chrome, []);
});

// MainActivity.toWipiKey (classes.dex code@0x3d634) returns 0 for
// KEYCODE_M(41)/KEYCODE_F(34); dispatchKeyEvent code@0x3d574 queues only a
// nonzero result, so neither reaches the guest. They are web-shell chrome
// and stay live in every host owner, including the displayed blocking
// choice. The choice itself must not move, confirm, cancel or re-enter a
// notebook.
test('S10-01 pending choice keeps host sound/fullscreen chrome live without touching the choice', () => {
  const h = choiceHost(1, { realChrome: true });
  const before = h.session.snapshot();
  const phaseBefore = h.c.choiceOwner.controller.snapshot().phase;
  h.key({ key: 'm', code: 'KeyM' });
  assert.equal(h.c.soundBtn.textContent, '소리 꺼짐');
  assert.equal(h.c.soundBtn.attrs['aria-pressed'], 'false');
  assert.equal(h.c.audioOwner.muted, true);
  h.key({ key: 'f', code: 'KeyF' });
  assert.equal(h.c.fullRequests, 1, 'one requestFullscreen call');
  const after = h.session.snapshot();
  assert.equal(after.wait, 'select');
  assert.equal(after.select.id, before.select.id);
  assert.equal(after.select.selected, before.select.selected);
  assert.equal(after.select.confirmed, false);
  assert.deepEqual(after.switches, before.switches);
  assert.equal(h.c.choiceOwner.controller.snapshot().selection, before.select.selected);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, phaseBefore);
  assert.equal(h.menu.isOpen(), false, 'M/F never open the reference notebook');
  assert.deepEqual(h.paints, []);
});

test('S10-01 confirmed choice phases 8..1 keep host chrome live and the phase unchanged', () => {
  for (const phase of [8, 4, 1]) {
    const h = choiceHost();
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > phase) h.c.choiceOwner.controller.onPaintSuccess();
    const choiceBefore = h.session.snapshot().select;
    h.key({ key: 'm', code: 'KeyM' });
    h.key({ key: 'f', code: 'KeyF' });
    assert.deepEqual(h.chrome, ['sound', 'fullscreen'], `phase ${phase}`);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase);
    assert.equal(h.session.snapshot().select.id, choiceBefore.id);
    assert.equal(h.session.snapshot().select.confirmedIndex, choiceBefore.confirmedIndex);
  }
});

test('S10-01 packs 2-6 keep their pending-choice M/F behaviour', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = choiceHost(pack);
    const before = h.session.snapshot();
    h.key({ key: 'm', code: 'KeyM' });
    h.key({ key: 'f', code: 'KeyF' });
    assert.deepEqual(h.chrome, [], `pack ${pack}`);
    assert.equal(h.session.snapshot().select.id, before.select.id);
    assert.equal(h.session.snapshot().select.confirmed, false);
  }
});

test('S10-01 title-page M/F chrome control still toggles only the host', () => {
  const chrome = [];
  const context = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'title', session: null, titleMenu: { state: { view: 'main' } }, splash: null,
    appHidden: false, paused: false, halt: null,
    nativeTitleReturnOwnsInput: () => false, deleteNoticeBodyKeyRoute: () => null,
    rankingOverlay: null, exitOverlay: null, secondary: null,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    minimapController: { isOpen: () => false },
    toggleSoundMuted: () => chrome.push('sound'), toggleFullscreen: () => chrome.push('fullscreen'),
  });
  for (const [key, code] of [['m', 'KeyM'], ['f', 'KeyF']]) {
    context.handleDocumentKeyDown({ key, code, repeat: false, cancelable: true, target: { tagName: 'BODY' }, preventDefault() {} });
  }
  assert.deepEqual(chrome, ['sound', 'fullscreen']);
  assert.equal(context.titleMenu.state.view, 'main', 'chrome keys never move the title menu');
});

// GMenuFrame_Initialize 0x3b260 selects the menu rate; reference cancel at
// GMenuFrame_KeyPressed 0x3b1f4 reinstalls EventMgr without restoring it in the APK.
test('ROP1-B82: actual choice notebook entry and CLR return restore every selected game period', () => {
  for (const period of [45, 55, 71, 100, 166]) {
    const h = choiceHost(), c = h.c, choice = h.session.select;
    c.gameTickMs = period;
    c.frameLoop = Object.assign(() => {}, { nativeTimer: { period, deadline: 1234 } });
    h.key();
    assert.equal(h.menu.snapshot().choiceRef, true);
    assert.equal(c.frameLoop.nativeTimer.period, 50);
    h.key();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(c.frameLoop.nativeTimer.period, period, `choice return/${period}`);
    assert.equal(c.frameLoop.nativeTimer.deadline, 1234);
    assert.equal(h.session.select, choice);
    assert.equal(choice.confirmed, false);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s10-queued-choice-projection.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s10-queued-choice-projection", async () => {
class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) Object.defineProperty(this, key, { value });
    }
  }
}

// FixedRenderGeometry.touchX DEX 0x3c516..0x3c530: (346.25-290.5)/1.75
// truncates to31 in the APK. S22-01: the port projects from the truncated
// integer margin 290, so (345.25-290)/1.75 = 31.57 truncates to the same
// x31. onTouchEvent projects before queueTouch at0x3c9d0.
// EventMgr_checkTouchSelect 0x3572c uses MainFrame_isPointInZone0x4db3c;
// same-row OK0x3575c -> EventMgr_KeyPressed0x37960..0x37988 writes quest
// and phase8 only for x>=32. Display-fit0x1a9eb8 truncates drawX to290.
test('S10-R3-01: the APK ignores projected x31 and confirms inclusive x32', () => {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-menu-projection-native.py', 'choice'], {
    cwd: new URL('..', __TESTS_URL), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  const native = JSON.parse(child.stdout);
  assert.deepEqual(native.point, [31, 154]);
  assert.equal(native.display.drawX, 290);
  assert.deepEqual(native.cases, [
    { point: [31, 154], phase: 9, quest: 0 },
    { point: [32, 154], phase: 8, quest: 1 },
  ]);
});

test('S10-R3-01: busy-frame replay keeps the outside choice unconfirmed through resize', () => {
  const h = makeS05TouchHost({ choice: true });
  h.c.GAME_PACK = { id: 1 };
  const owner = new EventTarget();
  owner.tagName = 'MAIN';
  owner.defaultView = { PointerEvent: InputEvent, KeyboardEvent: InputEvent };
  const canvas = new EventTarget();
  canvas.getBoundingClientRect = () => ({ left: 290, top: 0, width: 420, height: 700 });
  const geometry = rop1DisplayGeometry(1001, 700);
  const adapter = event => rop1DisplayPoint(event, geometry, { left: 0, top: 0, width: 1001, height: 700 });
  canvas.rop1DisplayPoint = adapter;
  const frame = createBusyFrame();
  installBusyFrameInput({ owner, frame, isGuestKey: () => false, pointerTarget: () => canvas });
  const delivered = [];
  canvas.addEventListener('pointerdown', event => {
    const point = h.c.eventLogicalPoint(event);
    delivered.push({ x: point.x, y: point.y });
    h.c.routeCanvasPointer(point, event);
  });
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown', {
    clientX: 345.25, clientY: 269.5, pointerType: 'touch', pointerId: 1, button: 0,
  }));
  assert.deepEqual(delivered, []);
  canvas.rop1DisplayPoint = () => assert.fail('queued touch must not be reprojected after resize');
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 400 });
  frame.finish(token);
  assert.deepEqual(delivered, [{ x: 31, y: 154 }]);
  h.renderPoint();
  assert.equal(h.session.select.confirmed, false);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 9);
  assert.equal(getSwitchQuest(h.session.game, 3), 0);

  canvas.rop1DisplayPoint = adapter;
  const inside = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown', {
    clientX: 347, clientY: 269.5, pointerType: 'touch', pointerId: 2, button: 0,
  }));
  frame.finish(inside);
  h.renderPoint();
  assert.deepEqual(delivered.at(-1), { x: 32, y: 154 });
  assert.equal(h.session.select.confirmed, true);
  assert.equal(getSwitchQuest(h.session.game, 3), 1);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 8);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
