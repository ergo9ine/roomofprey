// Approved ROP1-B135 (S12-01): in Pack 1's character-list leaf (CharMenu),
// physical keypad 4 (Digit4, Numpad4 with NumLock on or off, or forwarded '4')
// returns to the notebook overview identically to Left (-3).
//
// Native APK reference (libroomofprey1.arm32):
// - CharMenu_KeyPressed 0x2fa00: checks -5 (0x2fa04), -16 (0x2fa18 -> 0x2fa70),
//   -3 (0x2fa38/0x2fa3c -> 0x2fa70 -> GMenuFrame_SetElementFunc 0x3af28), and
//   0x35 ('5', 0x2fa40 -> 0x2fa48 CharInfoMenu_OnMsgOpen 0x2f558), then falls
//   through the count>1 guard (0x2fa28..0x2fa30) to key_UpDown 0x515f0
//   (-1/0x32 and -2/0x38 only), ignoring ASCII '4' (0x34 = 52).
// - GameFrame_KeyProcess 0x3d784 (0x3d8f4..0x3d924): room key '7' (0x37) opens
//   GMenuFrame overview tab 1; GMenuFrame_select 0x3b0a8 (0x3b0e4..0x3b0fc)
//   opens CharMenu_OnMsgOpen(1) 0x2f940 once character count > 0 (granted in
//   normal play on shipped map 0 event 2 F10).
// - CharInfoMenu_KeyPressed 0x2f498 closes only on isOkKey 0x51628 (-5/'5') or
//   isCancelKey 0x5163c (-16); Left/-3, '4', Right/-4 and '6' stay inert.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameSession } from '../src/game/vm.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import { choiceRequestFor, shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { isOrdinaryPopupAckEvent } from '../src/ui/native-acquisition.js';
import { isNativeActivatableTarget } from '../src/ui/native-title-menu.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import {
  choiceTabAvailable,
  resolveMenuAction,
} from '../src/ui/native-menu.js';
import {
  captureCharLeafForOverview,
  captureKeywordLeafForOverview,
  initOverviewPresentation,
  overviewFullInitialize,
  overviewKeyboardTabChange,
} from '../src/render/native-menu-overview.js';
import {
  advanceOwner,
  buildCharacterRows,
  characterDetailKey,
  characterListKey,
  createCharacterDetail,
  createCharacterList,
  createKeywordDetail,
  createKeywordMenu,
  createMenuOwner,
  keywordDetailKey,
  keywordKey,
  restampState,
} from '../src/ui/native-secondary-menu.js';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const elfPath = resolve(root, '.analysis/rop4/native/libroomofprey1.arm32');
const mapsJson = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'), 'utf8'));
const spritesJson = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const imageDimensions = Object.fromEntries(mapsJson.maps.map(m => [m.imageId, { w: 240, h: 400 }]));

const helperScript = new vm.Script([
  'keyActionFor', 'isEditableKeyTarget', 'keyContextAllows', 'skipEntryAllows',
  'handleChoiceKey', 'handleMenuEffect', 'closeNativeMenu',
  'combineInstructionHashKeyRoute', 'openReferenceShortcut', 'openSecondary',
  'secondaryKey', 'secondaryKeyCode', 'secondarySourceIngame', 'keywordPlanContext',
  'decodePacked2', 'closeSecondary', 'runSecondaryEffect', 'secondaryCloseReason',
  'resolveSecondaryReturn', 'clearMenuDrafts', 'openCharacterDetail',
  'closeSecondaryDetail', 'resetOverviewPresentation', 'overviewPresentationOnKeyboardTabChange',
].map(name => fnSource(name)).join('\n'));
const keydownScript = new vm.Script(`(${listenerSource('keydown', 'ackFocusedItemNoticeEnter')})`);

function makeShippedNotebookHost(mapId = null, pack = 1, { clearCount = 0 } = {}) {
  const h = makeS05TouchHost({ choice: false, pack });
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.gamePack = { ...session.gamePack, id: pack };
  if (mapId === null) {
    session.startNewGame({ route: clearCount });
  } else {
    session.game.clearCount = clearCount;
    session.enterMap(mapId);
  }
  session.drainEffects();
  h.session = session;
  const { c } = h;
  c.session = session;
  c.maps = session.mapsById;
  c.imageDimensions = imageDimensions;
  c.lastMapId = session.mapId;
  c.lastSnap = session.snapshot();
  c.syncChoiceOwner = () => {
    const snap = session.snapshot();
    if (snap.wait !== 'select' || !snap.select) return null;
    if (!c.choiceOwner || c.choiceOwner.id !== snap.select.id) {
      c.choiceOwner = {
        session,
        id: snap.select.id,
        controller: createNativeChoice(choiceRequestFor(snap)),
        pendingPoint: null,
      };
    }
    return c.choiceOwner;
  };
  Object.assign(c, {
    GAME_PACK: { id: pack },
    catalogs,
    advanceOwner,
    buildCharacterRows,
    characterDetailKey,
    characterListKey,
    createCharacterDetail,
    createCharacterList,
    createKeywordDetail,
    createKeywordMenu,
    createMenuOwner,
    keywordDetailKey,
    keywordKey,
    restampState,
    shortMenuLeafFor,
    choiceTabAvailable,
    resolveMenuAction,
    captureCharLeafForOverview,
    captureKeywordLeafForOverview,
    initOverviewPresentation,
    overviewFullInitialize,
    overviewKeyboardTabChange,
    overviewPresentation: initOverviewPresentation(),
    isOrdinaryPopupAckEvent,
    isNativeActivatableTarget,
    isPhoneKeyEvent,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isEditingTarget: () => false,
    currentProfileSafe: () => null,
    sanitizeOptionValues: () => [],
    unionEndingBytes: () => [],
    liveVmEndingBytes: () => [],
    portraitChildCount: () => 8,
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
    audioOwner: { markNativeRoomReturn() {} },
    timerRun: { running: false, remainingMs: 0 },
    pendingRoomTimerResume: null,
    playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    lastPlaytimeTick: 0,
    lastMenuTick: 0,
    MENU_CADENCE_MS: 50,
    gameTickMs: 33,
    lastTick: 0,
  });
  helperScript.runInContext(c);
  const keydown = keydownScript.runInContext(c);
  return {
    ...h,
    session,
    key(key, code, extra = {}) {
      const ev = {
        type: 'keydown',
        key,
        code,
        repeat: false,
        target: { tagName: 'BODY' },
        preventDefault() { this.defaultPrevented = true; },
        ...extra,
      };
      keydown(ev);
      return ev;
    },
    drainScriptToIdle() {
      let guard = 0;
      while ((session.wait !== null || session.funcQueue.length > 0) && guard < 2000) {
        if (session.wait === 'dialogue') session.requestDialogueAdvance(() => true);
        else if (session.wait === 'popup') session.dismissPopup();
        session.tick();
        session.drainEffects();
        session.didRender();
        c.lastMapId = session.mapId;
        c.lastSnap = session.snapshot();
        guard += 1;
      }
      c.lastMapId = session.mapId;
      c.lastSnap = session.snapshot();
      assert.equal(session.wait, null, 'script drained to idle');
    },
  };
}

test('Approved ROP1-B135 (S12-01): shipped map0 door rows open CharMenu and keypad 4 returns to overview like Left while Right/6 and detail 4 stay inert', () => {
  const h = makeShippedNotebookHost(null, 1);
  h.drainScriptToIdle();
  assert.equal(h.session.mapId, 0, 'new game opening drains to shipped map 0');

  // Fresh map0 before door event 2 has 0 character rows: room 7 queues GameFrame_KeyProcess 0x3d8f4..0x3d924 -> overview tab 1; Enter refuses silently (GMenuFrame_select 0x3b0f4).
  h.key('7', 'Digit7');
  h.step();
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.c.secondary, null);
  h.key('Enter', 'Enter');
  assert.equal(h.c.secondary, null);
  h.key('Escape', 'Escape');
  assert.equal(h.menu.isOpen(), false);

  // Inspect shipped map0 event 2 (F10 grants rows 0, 2, 6, 8, 13, 15, 19).
  h.session.inspect(2);
  h.drainScriptToIdle();
  const cursorBeforeMenu = { ...h.session.snapshot().cursor };

  // Room 7 -> GameFrame_KeyProcess -> notebook overview tab 1 -> Enter opens CharMenu leaf.
  h.key('7', 'Digit7');
  h.step();
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.c.secondary, null);
  h.key('Enter', 'Enter');
  assert.equal(h.c.secondary?.kind, 'char');
  assert.deepEqual(h.c.secondary.leaf.rows.map(r => r.row), [0, 2, 6, 8, 13, 15, 19]);

  // Step down twice (to index 2, row 6).
  h.key('ArrowDown', 'ArrowDown');
  h.key('2', 'Digit2');
  assert.equal(h.c.secondary.leaf.selectedIndex, 2);

  // Right / Digit6 / Numpad6 and literal 7/9 remain completely inert in CharMenu.
  for (const [k, code] of [
    ['ArrowRight', 'ArrowRight'],
    ['6', 'Digit6'],
    ['6', 'Numpad6'],
    ['ArrowRight', 'Numpad6'],
    ['7', 'Digit7'],
    ['9', 'Digit9'],
  ]) {
    const leafBefore = h.c.secondary.leaf;
    const ev = h.key(k, code);
    assert.equal(ev.defaultPrevented, true, `${code} (${k}) consumed by menu owner`);
    assert.equal(h.c.secondary?.kind, 'char', `${code} (${k}) leaves CharMenu open`);
    assert.equal(h.c.secondary.detail, null, `${code} (${k}) opens no detail`);
    assert.equal(h.c.secondary.leaf, leafBefore, `${code} (${k}) leaves CharMenu selection unchanged`);
  }

  // CharInfoMenu (0x2f498) still ignores Left and keypad 4; only OK/Cancel dismiss detail back to list.
  h.key('5', 'Digit5');
  assert.equal(h.c.secondary.detail?.kind, 'char-detail');
  assert.equal(h.c.secondary.detail.row, 6);
  for (const [k, code] of [
    ['ArrowLeft', 'ArrowLeft'],
    ['4', 'Digit4'],
    ['4', 'Numpad4'],
    ['ArrowLeft', 'Numpad4'],
    ['6', 'Digit6'],
  ]) {
    h.key(k, code);
    assert.equal(h.c.secondary.detail?.kind, 'char-detail', `${code} (${k}) leaves CharInfoMenu open`);
  }
  h.key('5', 'Digit5');
  assert.equal(h.c.secondary?.kind, 'char');
  assert.equal(h.c.secondary.detail, null);
  assert.equal(h.c.secondary.leaf.selectedIndex, 2);

  // Approved ROP1-B135 (S12-01): every physical 4 form closes CharMenu to the overview tab 1 just like ArrowLeft.
  for (const [label, k, code, extra] of [
    ['Digit4', '4', 'Digit4', {}],
    ['Numpad4 (NumLock on)', '4', 'Numpad4', { location: 3 }],
    ['Numpad4 (NumLock off)', 'ArrowLeft', 'Numpad4', { location: 3 }],
    ['forwarded phone 4', '4', '', {}],
    ['ArrowLeft baseline', 'ArrowLeft', 'ArrowLeft', {}],
  ]) {
    if (!h.c.secondary) {
      h.key('Enter', 'Enter');
      assert.equal(h.c.secondary?.kind, 'char', `${label}: re-entered CharMenu from overview`);
      h.key('ArrowDown', 'ArrowDown');
      assert.equal(h.c.secondary.leaf.selectedIndex, 1);
    }
    const expectedIndex = h.c.secondary.leaf.selectedIndex;
    const ev = h.key(k, code, extra);
    assert.equal(ev.defaultPrevented, true, `${label}: keydown preventDefault`);
    assert.equal(h.c.secondary, null, `${label}: closes CharMenu secondary leaf`);
    assert.equal(h.menu.isOpen(), true, `${label}: retains notebook overview`);
    assert.equal(h.menu.snapshot().tab, 1, `${label}: stays on overview tab 1`);
    // Approved ROP1-B312 (S12-03): pack-1 preview resets to page 1 instead of capturing the closing selection.
    assert.equal(h.c.overviewPresentation.char.selectedIndex, 0, `${label}: resets closing selection for overview preview`);
    assert.notEqual(expectedIndex, 0, `${label}: closing selection was not already 0`);
    assert.deepEqual(h.session.snapshot().cursor, cursorBeforeMenu, `${label}: room cursor untouched`);
  }

  // Pack-2 non-regression: Pack 2 continues to close character list on Digit4, Numpad4 and ArrowLeft.
  const h2 = makeShippedNotebookHost(0, 2);
  h2.drainScriptToIdle();
  h2.session.inspect(2);
  h2.drainScriptToIdle();
  h2.menu.open(1, { timerRunning: false, choiceRef: false });
  for (const [k, code] of [['4', 'Digit4'], ['4', 'Numpad4'], ['ArrowLeft', 'ArrowLeft']]) {
    h2.c.openSecondary('char', { phase: 'ingame', returnTo: { type: 'overview' } });
    assert.equal(h2.c.secondary?.kind, 'char');
    h2.key(k, code);
    assert.equal(h2.c.secondary, null, `Pack 2 ${code}: closes character list unchanged`);
    assert.equal(h2.menu.isOpen(), true);
  }
});

test('Approved ROP1-B135 (S12-01): pending-choice shortcut empty CharMenu leaf also returns to overview on Digit4 and Numpad4', () => {
  const h = makeShippedNotebookHost(10, 1, { clearCount: 1 });
  let guard = 0;
  while (h.session.wait !== 'select' && guard < 120) {
    if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    h.session.tick();
    h.session.drainEffects();
    h.c.lastSnap = h.session.snapshot();
    guard += 1;
  }
  assert.equal(h.session.wait, 'select');
  h.c.syncChoiceOwner();

  for (const [label, k, code] of [
    ['Digit4', '4', 'Digit4'],
    ['Numpad4', '4', 'Numpad4'],
    ['ArrowLeft', 'ArrowLeft', 'ArrowLeft'],
  ]) {
    // Open empty CharMenu via choice shortcut 7 (GMenuFrame_OpenShortMenu 0x3b26c).
    if (!h.menu.isOpen()) {
      h.key('7', 'Digit7');
    } else {
      h.key('Escape', 'Escape');
      assert.equal(h.menu.isOpen(), false);
      h.key('7', 'Digit7');
    }
    assert.equal(h.c.secondary?.kind, 'char');
    assert.equal(h.c.secondary.leaf.rows.length, 0);

    // Up, Down, Right, 6, and OK remain inert on the empty leaf.
    for (const [inertKey, inertCode] of [['2', 'Digit2'], ['8', 'Digit8'], ['6', 'Digit6'], ['5', 'Digit5']]) {
      h.key(inertKey, inertCode);
      assert.equal(h.c.secondary?.kind, 'char', `${label}: ${inertCode} inert on empty CharMenu`);
    }

    h.key(k, code);
    assert.equal(h.c.secondary, null, `${label}: closes empty CharMenu back to choice reference overview`);
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.menu.snapshot().choiceRef, true);
    assert.equal(h.menu.snapshot().tab, 1);
  }
});

test('Approved ROP1-B135 (S12-01): marker hygiene in src/app.js and native CharMenu_KeyPressed words', {
  skip: !existsSync(elfPath) && 'Original Pack1 ELF unavailable',
}, () => {
  const secondaryKeySrc = fnSource('secondaryKey');
  assert.match(secondaryKeySrc, /\/\/\s*Approved ROP1-B135 \(S12-01\):/);
  assert.doesNotMatch(secondaryKeySrc, /ORIGINAL-BUG\s+S12-01/);
  assert.doesNotMatch(secondaryKeySrc, /code\s*=\s*52/);

  const elf = readFileSync(elfPath);
  // CharMenu_KeyPressed 0x2fa00..0x2fa70: -3 at 0x2fa38/0x2fa3c -> 0x2fa70 (b 0x3af28 GMenuFrame_SetElementFunc);
  // non-53 falls through 0x2fa20..0x2fa34 (b 0x515f0 key_UpDown).
  assert.equal(elf.readUInt32LE(0x2fa38), 0xe3700003, 'cmn r0, #3 @0x2fa38');
  assert.equal(elf.readUInt32LE(0x2fa3c), 0x0a00000b, 'beq 0x2fa70 @0x2fa3c');
  assert.equal(elf.readUInt32LE(0x2fa34), 0xea0086ed, 'b 0x515f0 (key_UpDown) @0x2fa34');
  assert.equal(elf.readUInt32LE(0x2fa70), 0xea002d2c, 'b 0x3af28 (GMenuFrame_SetElementFunc) @0x2fa70');
});
