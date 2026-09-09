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
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { GameSession } from '../src/game/vm.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import { choiceRequestFor, shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { isOrdinaryPopupAckEvent } from '../src/ui/native-acquisition.js';
import { isNativeActivatableTarget } from '../src/ui/native-title-menu.js';
import { resolveMenuAction, choiceTabAvailable } from '../src/ui/native-menu.js';
import {
  advanceOwner,
  buildCharacterRows,
  characterListKey,
  createCharacterList,
  createKeywordMenu,
  createMenuOwner,
  keywordKey,
  restampState,
} from '../src/ui/native-secondary-menu.js';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const root = fileURLToPath(new URL('..', import.meta.url));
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

const helperScript = new vm.Script([
  'keyActionFor', 'isEditableKeyTarget', 'keyContextAllows', 'skipEntryAllows',
  'handleChoiceKey', 'handleMenuEffect', 'closeNativeMenu',
  'combineInstructionHashKeyRoute', 'openReferenceShortcut', 'openSecondary',
  'secondaryKey', 'secondaryKeyCode', 'secondarySourceIngame', 'keywordPlanContext',
  'decodePacked2', 'closeSecondary', 'runSecondaryEffect', 'secondaryCloseReason',
  'resolveSecondaryReturn', 'clearMenuDrafts',
].map(name => fnSource(name)).join('\n'));
const keydownScript = new vm.Script(`(${listenerSource('keydown', 'ackFocusedItemNoticeEnter')})`);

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
  helperScript.runInContext(c);
  const keydown = keydownScript.runInContext(c);
  return {
    ...h,
    key(key, code, extra = {}) {
      const ev = {
        type: 'keydown', key, code, repeat: false,
        target: { tagName: 'BODY' },
        preventDefault() { this.defaultPrevented = true; },
        ...extra,
      };
      keydown(ev);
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
