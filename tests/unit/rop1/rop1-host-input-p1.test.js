// Consolidated unit suite (18 source files): tests/unit/rop1/rop1-host-input-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { choiceRequestFor, isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../../../src/game/native-choice-host.js';
import { trackNativeNotebookColor } from '../../../src/game/native-notebook-color.js';
import { clearUse, isRoomIdle, movePlayerCursor, NativeCursorInput, pickUseSlot, resetUseActor, resolveSceneLayout, unlockedCharacters } from '../../../src/game/player-actions.js';
import * as registry from '../../../src/game/registry.js';
import { decodeFunctionChunk } from '../../../src/game/script.js';
import { getSwitchEvent, insertItem, setSwitchChar, setSwitchKeyword } from '../../../src/game/state.js';
import { GameHaltError, GameSession } from '../../../src/game/vm.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { MiniGameSession } from '../../../src/minigames/session.js';
import { getCursorDryMotCount, setCursorDryMotCount } from '../../../src/minigames/steam.js';
import { creditsPlan } from '../../../src/render/native-credits.js';
import { describeCursor } from '../../../src/render/native-cursor.js';
import { buildCharacterOverviewOps, buildKeywordOverviewOps, buildOptionsOverviewOps, captureCharLeafForOverview, captureKeywordLeafForOverview, initOverviewPresentation, overviewFullInitialize, overviewKeyboardTabChange } from '../../../src/render/native-menu-overview.js';
import { describeNativeMenuDraw, paintNativeMenu, validateNativeMenuAssets } from '../../../src/render/native-menu.js';
import { Renderer } from '../../../src/render/renderer.js';
import { viewportGeometry } from '../../../src/render/viewport.js';
import { bgmAudio, loadManifest } from '../../../src/resources/assets.js';
import { getItemDsc, getItemName, getProfileName, getProfileSex, getProfileSkill, loadCatalogs } from '../../../src/resources/catalogs.js';
import { getLinkedText, loadLinkedText } from '../../../src/resources/linked-text.js';
import { fingerprintOf, loadGame, saveGame, slotKey } from '../../../src/storage/saves.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/ui/busy-frame.js';
import { isOrdinaryPopupAckEvent } from '../../../src/ui/native-acquisition.js';
import { createNativeChoice } from '../../../src/ui/native-choice.js';
import { createNativeCredits } from '../../../src/ui/native-credits.js';
import { createNativeGameOver } from '../../../src/ui/native-gameover.js';
import { choiceTabAvailable, createNativeMenu, inCancel, inOverviewContent, menuQueueEntryValid, overviewTabAt, popupAt, resolveMenuAction, slotAt } from '../../../src/ui/native-menu.js';
import { isPhoneKeyEvent } from '../../../src/ui/native-phone-keys.js';
import * as quick from '../../../src/ui/native-quicksave.js';
import { advanceOwner, buildCharacterRows, characterDetailKey, characterListKey, createCharacterDetail, createCharacterList, createHelpMenu, createKeywordDetail, createKeywordMenu, createMenuOwner, createOptionsMenu, createQuitMenu, keywordDetailKey, keywordKey, restampState } from '../../../src/ui/native-secondary-menu.js';
import { createNativeTitleMenu, isNativeActivatableTarget, keyForEvent, mountNativeTitleMenu } from '../../../src/ui/native-title-menu.js';
import { decideCheckpointContinue, decideNoCheckpointContinue } from '../../../src/ui/native-title-transaction.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { callOptionSource, fnSource, installHostInputState, invoke, listenerSource, loadExpressions, loadFunctions } from '../../helpers/host-input-source.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { makeS05TouchHost } from '../../helpers/s05-touch-host.js';
import { hostContext } from '../../helpers/s07-host.js';
import { parse as __imp_1_parse } from 'acorn';
import { parse as __imp_0_parse } from 'espree';
import assert from 'node:assert/strict';
import fs, { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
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

// --- tests/escape-queue-race.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("escape-queue-race", async () => {
      const parse = __imp_0_parse;
/** Actual extracted escapeArming queued-race regression (packs 2..6 disarm path).
 *
 * Executes the real `escapeArming` source (espree-extracted from
 * `src/app.js`, with `export ` stripped for the vm sandbox) against a real
 * idle GameSession plus real `clearUse`/`isRoomIdle` facades. Isolated
 * memory fixtures only; not gameplay proof. Fixtures remain labeled.
 *
 * The sessions present as pack 2 (methods stay bound to the real session):
 * Pack-1 idle Escape opens the notebook instead of disarming (CI-01, see
 * rop1-idle-escape-notebook.test.js), while packs 2..6 keep this queued
 * disarm path byte-for-byte. The one remaining probe failure: an ordinary
 * Escape queued during paint must NOT cancel a NEW transferDraft opened
 * before drain. The synchronous initial-transfer branch (draft owns the
 * key) still cancels explicitly.
 */

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`drive: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

function retainedSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  insertItem(session.game, 42);
  insertItem(session.game, 43);
  session.selectUseSlot(1);
  session.selectUseChar(0);
  assert.deepEqual(session.snapshot().useData, [43, 1, 0]);
  return session;
}

function extractedEscapeFunctions() {
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const names = new Set([
    'hasRetainedUseTuple',
    'escapeCancelDecision',
    'escapeArming',
    'cancelTransfer',
    'runAction',
  ]);
  const parts = [];
  for (const node of ast.body) {
    if (node.type === 'FunctionDeclaration' && names.has(node.id.name)) {
      parts.push(source.slice(...node.range));
    } else if (
      node.type === 'ExportNamedDeclaration'
      && node.declaration?.type === 'FunctionDeclaration'
      && names.has(node.declaration.id.name)
    ) {
      parts.push(source.slice(...node.declaration.range));
    }
  }
  assert.equal(parts.length, 5, `expected 5 extracted functions, got ${parts.length}`);
  return parts.join('\n');
}

const functions = extractedEscapeFunctions();

/** Present a real session as pack 2 to the extracted host code only: the
 * pack gate reads { id: 2 } while every method stays bound to the real
 * pack-1 session, so VM internals behave exactly as constructed. */
function asPack2(session) {
  return new Proxy(session, {
    get(target, prop) {
      if (prop === 'gamePack') return { id: 2 };
      const value = Reflect.get(target, prop);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

function sandbox(session, { paintBusy = false, minimapOpen = false } = {}) {
  const calls = [];
  let busy = paintBusy;
  let miniOpen = minimapOpen;
  const ctx = {
    screen: 'game',
    session: asPack2(session),
    halt: null,
    mg: null,
    paused: false,
    transferDraft: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    lastPanelSig: 'old',
    lastSnap: null,
    request: 7,
    pendingActions: [],
    paintOwner: { busy: () => busy },
    minimapController: { isOpen: () => miniOpen },
    // Terminal/quicksave/title-return owners stay shut for every escape
    // case here (genuinely affected by the three-lane merge; behavior
    // unchanged).
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    quickSaveOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false,
    // Notebook ownership read by the extracted runAction/cancelTransfer:
    // the menu stays shut for every escape case here.
    nativeMenu: { isOpen: () => false, snapshot: () => ({ epoch: 0, rev: 0 }) },
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    isRoomIdle,
    clearUse,
    GameHaltError,
    notify: (message) => calls.push(['notify', message]),
    syncChrome: () => calls.push(['sync']),
    pauseWithBoundary: () => calls.push(['boundary']),
    setBusy: (value) => { busy = value; },
    setMinimap: (value) => { miniOpen = value; },
  };
  vm.createContext(ctx);
  installHostInputState(ctx);
  vm.runInContext(functions, ctx);
  return {
    ctx,
    calls,
    setBusy: ctx.setBusy,
    setMinimap: ctx.setMinimap,
    drain: () => {
      // Call thunk references directly: re-serializing via toString would
      // drop the queued closure scope (target/draftAtQueue ownership).
      const queued = ctx.pendingActions.splice(0);
      for (const action of queued) action.thunk(7);
      return queued.length;
    },
  };
}

test('queued ordinary Escape never cancels a newly opened chooser', () => {
  const session = retainedSession();
  const seam = sandbox(session, { paintBusy: true });
  vm.runInContext('escapeArming()', seam.ctx);
  assert.equal(seam.ctx.pendingActions.length, 1, 'ordinary Escape queues during paint');
  assert.deepEqual(seam.calls, [], 'queueing commits nothing');
  // A NEW transfer chooser opens before drain and owns input now.
  seam.ctx.transferDraft = { slot: 0 };
  seam.setBusy(false);
  const drained = seam.drain();
  assert.equal(drained, 1);
  assert.deepEqual(seam.calls, [], 'stale queued Escape must call no handler');
  assert.deepEqual(seam.ctx.transferDraft, { slot: 0 }, 'new chooser preserved');
  assert.deepEqual(session.snapshot().useData, [43, 1, 0], 'retained tuple preserved');
});

test('synchronous initial transfer still cancels explicitly', () => {
  const session = retainedSession();
  const seam = sandbox(session, { paintBusy: false });
  seam.ctx.transferDraft = { slot: 0 };
  vm.runInContext('escapeArming()', seam.ctx);
  assert.equal(seam.ctx.pendingActions.length, 0, 'initial draft cancels synchronously');
  assert.deepEqual(seam.ctx.transferDraft, null, 'owning chooser cancelled');
  assert.ok(seam.calls.some(([kind, message]) => kind === 'notify' && message === '전달을 취소했습니다.'));
  assert.deepEqual(session.snapshot().useData, [43, 1, 0], 'explicit draft cancel keeps tuple');
});

test('queued Escape still clears when no new owner arrives', () => {
  const session = retainedSession();
  const seam = sandbox(session, { paintBusy: true });
  vm.runInContext('escapeArming()', seam.ctx);
  assert.equal(seam.ctx.pendingActions.length, 1);
  seam.setBusy(false);
  assert.equal(seam.drain(), 1);
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1], 'retained tuple cleared');
  assert.ok(seam.calls.some(([kind, message]) => kind === 'notify' && message === '선택을 해제했습니다.'));
});

test('queued Escape returns on replaced session and on busy drain', () => {
  const session = retainedSession();
  const seam = sandbox(session, { paintBusy: true });
  vm.runInContext('escapeArming()', seam.ctx);
  assert.equal(seam.ctx.pendingActions.length, 1);
  seam.setBusy(false);
  // Replaced session owns input now: never clear the new owner.
  const replacement = retainedSession();
  seam.ctx.session = asPack2(replacement);
  assert.equal(seam.drain(), 1);
  assert.deepEqual(seam.calls, [], 'replaced session: no handler');
  assert.deepEqual(replacement.snapshot().useData, [43, 1, 0], 'new owner untouched');

  const session2 = retainedSession();
  const seam2 = sandbox(session2, { paintBusy: true });
  vm.runInContext('escapeArming()', seam2.ctx);
  seam2.setBusy(false);
  session2.setCursorPos(80, 103);
  // Force a busy wait at drain time via a blocking dialogue path is heavy;
  // modal ownership is the light equivalent: minimap owns input at drain.
  seam2.setMinimap(true);
  assert.equal(seam2.drain(), 1);
  assert.deepEqual(seam2.calls, [], 'modal owner at drain: no handler');
  assert.deepEqual(session2.snapshot().useData, [43, 1, 0], 'tuple preserved under modal');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b135-char-list-keypad4-back.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b135-char-list-keypad4-back", async () => {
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

const root = fileURLToPath(new URL('..', __TESTS_URL));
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
        if (session.wait === 'dialogue') {
          if (session.gamePack?.id === 1) session.requestDialogueAdvance(() => true);
          else session.advanceDialogue();
        } else if (session.wait === 'popup') session.dismissPopup();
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b282-open-door-cursor-toggle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b282-open-door-cursor-toggle", async () => {
/**
 * Approved ROP1-B282 (S02-07): on open door 0 the cursor shows the walk
 * cursor whenever no item cursor is active, and key 1 toggles between the
 * armed item cursor and the walk cursor.
 *
 * Native evidence: Cursor_changeCursor (0x2fd94) cycles the type directly
 * (str r1,[r4,#0x28] at 0x2fe1c) and no direct type write clears the saved
 * pre-foot type (+0x34), so the APK keeps a hand cursor on the open door
 * until the cursor moves (Cursor_CheckObject 0x3082c refuses the walk
 * cursor while +0x34 != -1). The port instead shows the walk cursor when
 * the item cursor is not active (also after an owner return), toggles with
 * key 1, and dispatches OK with cursor type 1 when the item cursor is
 * shown (its item arm, or the room wrong-item line under the doors
 * direction A).
 *
 * The toggle above is for an open door, not for a map edge. At an edge the
 * cursor type is 2: Cursor_CheckMapEdge stores +0x44 (str [r3,#0x44]) and
 * Cursor_CheckObject returns at once (0x30544 ldrb r4,[r3,#0x44]; 0x30548
 * cmp r4,#0; 0x3054c bne 0x30730), so the stored door hit is stale and
 * Cursor_changeCursor returns for type 2 (0x2fdb8 ldr r2,[r4,#0x28];
 * 0x2fdbc cmp r2,#2; 0x2fdc0 beq 0x2fe0c). Key 1 at such an edge therefore
 * changes nothing, even when the stale hit is an open door; on leaving the
 * edge the saved cursor (item or hand) comes back via setBeforeCursor
 * 0x3013c.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function doorSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(35);
  drain(session);
  assert.equal(session.game.doors[0].state, 1, 'door 0 is open on entry');
  insertItem(session.game, 42);
  const slot = session.game.itemSlots.indexOf(42);
  const door = session.game.doors[0];
  session.game.cursor = { ...session.game.cursor, x: door.x, y: door.y };
  session.refreshNativeCursorContact(session.game.cursor, false);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'resting on the open door shows the walk cursor');
  pickUseSlot(session, slot);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor shows after use');
  assert.equal(session.game.cursorType, 1, 'the item cursor type is armed');
  return { session, slot };
}

test('Approved ROP1-B282 (S02-07): key 1 on the open door gives the walk cursor', () => {
  const { session } = doorSession();
  resetUseActor(session, session.snapshot());
  assert.equal(session.game.cursorType, 0, 'the type toggles to 0');
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor shows');
  assert.equal(session.nativeCursorInput?.visualMode, 'foot', 'the walk visual shows');
});

test('Approved ROP1-B282 (S02-07): the walk cursor survives an owner return and toggles back', () => {
  const { session } = doorSession();
  resetUseActor(session, session.snapshot());
  const door = session.game.doors[0];
  session.game.cursor = { ...session.game.cursor, x: door.x, y: door.y };
  session.refreshNativeCursorContact(session.game.cursor, false);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor survives the return');
  assert.equal(session.game.cursorType, 0, 'still no item cursor');

  resetUseActor(session, session.snapshot());
  assert.equal(session.game.cursorType, 1, 'key 1 re-arms the item type');
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor shows again');
});

test('Approved ROP1-B282 (S02-07): OK dispatches per the shown cursor', () => {
  const { session } = doorSession();
  resetUseActor(session, session.snapshot());
  resetUseActor(session, session.snapshot());
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor is shown');
  assert.ok(session.inspect(2), 'the door queues its event');
  assert.deepEqual(session.funcQueue.map((entry) => entry.id), [90], 'the item cursor plays the wrong-item line');
  drain(session);
  assert.equal(session.mapId, 35, 'no map change with the item cursor');

  resetUseActor(session, session.snapshot());
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor is shown');
  assert.ok(session.inspect(2), 'the door queues its event');
  assert.deepEqual(session.funcQueue.map((entry) => entry.id), [1], 'the walk cursor plays the walk function');
});

// Host-path pins for the same rule above: they extract and run the real
// resetActorAction from src/app.js through makeS05Host/loadFunctions (as
// tests/rop1-s05-cursor-reset-motion.test.js does), so the two
// !onPassableDoor guards and the shown-cursor toggle are executed.
// Native rule: Cursor_changeCursor 0x2fdb8..0x2fdc0 returns for the foot
// type 2, and Cursor_ChangeFootCursor 0x2fd2c..0x2fd3c saves type 1 under
// the walk cursor; key 1 on the door therefore must decide from the shown
// cursor (foot + item -> item type 1, item -> foot type 0) and with no
// item selected must not re-enter the walk cursor (0x2fd1c..0x2fd28
// refuses a nested foot entry; _iPlayMotCnt and the motion are kept).
function hostSession(mapId, items = []) {
  const map = mapsJson.maps.find((m) => m.id === mapId);
  const h = makeS05Host({ pack: 1, map, imageDimensions });
  const { c, session } = h;
  drain(session);
  for (const it of items) insertItem(session.game, it);
  Object.assign(c, { catalogs: {}, resetUseActor, runAction: (_n, action) => action(), inspectItem: () => ({ name: 'item' }) });
  loadFunctions(c, ['resetActorAction']);
  session.refreshNativeCursorContact(session.game.cursor, true);
  return { c, session };
}

function moveTo(session, x, y) {
  session.game.cursor = { ...session.game.cursor, x, y };
  session.refreshNativeCursorContact(session.game.cursor, true);
}

function okQueue(session) {
  const hit = session.nativeCursorInput?.contact?.hit;
  assert.ok(hit && hit.eventId >= 0, 'a hit is present for OK');
  session.inspect(hit.eventId);
  return session.funcQueue.map((entry) => entry.id);
}

test('Approved ROP1-B282 (S02-07) host: rest, menu use, key 1, owner return, key 1, OK f90', () => {
  const { c, session } = hostSession(35, [42]);
  const d = session.game.doors[0];
  moveTo(session, d.x, d.y);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'resting on the open door shows the walk cursor');
  pickUseSlot(session, session.game.itemSlots.indexOf(42));
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor shows after use');
  c.resetActorAction(true);
  assert.equal(session.game.cursorType, 0, 'key 1 gives the walk type');
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor shows');
  session.refreshNativeCursorContact(session.game.cursor, false);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor survives the owner return');
  c.resetActorAction(true);
  assert.equal(session.game.cursorType, 1, 'key 1 re-arms the item type');
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor shows again');
  assert.deepEqual(okQueue(session), [90], 'the item cursor plays the wrong-item line');
  drain(session);
  assert.equal(session.mapId, 35, 'no map change with the item cursor');
});

test('Approved ROP1-B282 (S02-07) host: armed away, moved onto the open door, key 1 stays armed', () => {
  const { c, session } = hostSession(7, [42]);
  const snapshot = session.snapshot();
  const layout = resolveSceneLayout(session.mapsById.get(7), snapshot);
  const zone = layout.zones.find((z) => z && z.enabled !== false && z.eventId === 9);
  assert.ok(zone, 'map 7 has a zone with event 9');
  const open = session.game.doors.findIndex((d) => (d.state ?? 0) !== 0);
  const d = session.game.doors[open];
  moveTo(session, zone.x + 2, zone.y + 2);
  pickUseSlot(session, session.game.itemSlots.indexOf(42));
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor shows on the zone');
  moveTo(session, d.x, d.y);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'moving onto the open door shows the walk cursor');
  assert.equal(session.nativeCursorInput?.beforeFootMode, 'item', 'the item type is saved under the walk cursor');
  assert.equal(session.game.cursorType, 1, 'the item type stays armed under the walk cursor');
  c.resetActorAction(true);
  assert.equal(session.game.cursorType, 1, 'key 1 does not store 0 under the walk cursor');
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'key 1 shows the item cursor at once');
  moveTo(session, zone.x + 2, zone.y + 2);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'item', 'the item cursor survives leaving the door');
  assert.deepEqual(okQueue(session), [18], 'OK plays the item arm, not the bare hand');
});

test('Approved ROP1-B282 (S02-07) host: no item, key 1 on the walk cursor is a no-op', () => {
  const { c, session } = hostSession(35, []);
  setCursorDryMotCount(0);
  const d = session.game.doors[0];
  moveTo(session, d.x, d.y);
  assert.equal(session.nativeCursorInput?.contact?.mode, 'foot', 'the walk cursor shows on the open door');
  for (let k = 0; k < 5; k++) setCursorDryMotCount(getCursorDryMotCount() + 1);
  session.nativeDirectionKeys.fastMotionSet = true;
  session.nativeCursorInput.setMovement(2, 1, 'foot');
  const beforeMovement = { ...session.nativeCursorInput.movement, frame: session.nativeCursorInput.movement.frame };
  c.resetActorAction(true);
  assert.equal(getCursorDryMotCount(), 5, 'the _iPlayMotCnt model is kept');
  assert.equal(session.nativeCursorInput?.movement?.mode, 'foot', 'the running foot motion is kept');
  assert.equal(session.nativeCursorInput?.movement?.motion, 2, 'the running motion index is kept');
  assert.deepEqual(session.nativeCursorInput?.movement?.frame, beforeMovement.frame, 'the running frame is kept');
  assert.equal(session.nativeDirectionKeys.fastMotionSet, true, 'fastMotionSet is kept');
  assert.equal(session.game.cursorType, 0, 'the type stays 0');
  setCursorDryMotCount(0);
});

// Map-edge guard for the toggle above (review on the B282 commit): at a map
// edge the cursor type is the walk type 2, so key 1 is a no-op in the APK
// even when the stored hit is stale and still names an open door. Map 32's
// fresh-entry state has the right edge enabled (edgeMap [-1,-1,-1,3]) and
// open sentinel door 1 (rect x 219..275) overlapping that band, which is
// reachable with the native 5 px key steps below.
function walk(session, dx, dy, step, until, max = 200) {
  for (let i = 0; i < max; i++) {
    if (until(session)) return i;
    movePlayerCursor(session, session.snapshot(), dx, dy, { nativeKeyStep: step });
    session.progressCursorCamera();
  }
  throw new Error(`walk did not reach target: dx=${dx} dy=${dy}`);
}

function edgeSession32(armed) {
  const { c, session } = hostSession(32, [42]);
  moveTo(session, 120, 20);
  pickUseSlot(session, session.game.itemSlots.indexOf(42));
  if (!armed) c.resetActorAction(true);
  walk(session, 0, 1, 5, (s) => s.game.cursor.y >= 120);
  const n = walk(session, 1, 0, 5, (s) => s.nativeCursorInput.contact?.hit?.kind === 'door');
  assert.ok(n >= 0, 'walks onto the open door');
  assert.equal(session.nativeCursorInput.contact.doorIndex, 1, 'standing on door 1');
  const m = walk(session, 1, 0, 5, (s) => (s.nativeCursorInput.contact?.edge ?? 0) !== 0);
  assert.ok(m >= 0, 'walks into the right edge band');
  assert.equal(session.nativeCursorInput.contact.edge, 4, 'right edge band');
  assert.equal(session.nativeCursorInput.contact.hit?.kind, 'door', 'the stale hit still names the door');
  assert.equal(session.nativeCursorInput.contact.mode, 'foot', 'the walk cursor shows at the edge');
  return { c, session };
}

test('Approved ROP1-B282 (S02-07) host: key 1 at an edge with a stale open-door hit is a no-op (armed item)', () => {
  const { c, session } = edgeSession32(true);
  assert.equal(session.game.cursorType, 1, 'the item type stays armed at the edge');
  assert.equal(session.nativeCursorInput.beforeFootMode, 'item', 'the item type is saved under the walk cursor');
  c.resetActorAction(true);
  assert.equal(session.game.cursorType, 1, 'key 1 changes nothing at the edge');
  assert.equal(session.nativeCursorInput.visualMode, 'foot', 'the walk cursor stays shown');
  assert.equal(session.nativeCursorInput.contact.mode, 'foot', 'the contact mode stays foot');
  assert.equal(session.nativeCursorInput.beforeFootMode, 'item', 'the saved cursor is kept');
  walk(session, 0, -1, 5, (s) => (s.nativeCursorInput.contact?.edge ?? 0) !== 0 && s.game.cursor.y <= 40);
  walk(session, -1, 0, 5, (s) => (s.nativeCursorInput.contact?.edge ?? 0) === 0 && s.nativeCursorInput.contact?.hit == null);
  assert.equal(session.nativeCursorInput.contact.mode, 'item', 'the item cursor returns after leaving the edge');
  assert.equal(session.game.cursorType, 1, 'the item type is still armed');
});

test('Approved ROP1-B282 (S02-07) host: key 1 at an edge with a stale open-door hit is a no-op (selected but disarmed)', () => {
  const { c, session } = edgeSession32(false);
  assert.equal(session.game.cursorType, 0, 'the item is selected but disarmed at the edge');
  assert.equal(session.nativeCursorInput.beforeFootMode, 'examine', 'the hand cursor is saved under the walk cursor');
  c.resetActorAction(true);
  assert.equal(session.game.cursorType, 0, 'key 1 changes nothing at the edge');
  assert.equal(session.nativeCursorInput.visualMode, 'foot', 'the walk cursor stays shown');
  assert.equal(session.nativeCursorInput.contact.mode, 'foot', 'the contact mode stays foot');
  assert.equal(session.nativeCursorInput.beforeFootMode, 'examine', 'the saved cursor is kept');
  walk(session, 0, -1, 5, (s) => (s.nativeCursorInput.contact?.edge ?? 0) !== 0 && s.game.cursor.y <= 40);
  walk(session, -1, 0, 5, (s) => (s.nativeCursorInput.contact?.edge ?? 0) === 0 && s.nativeCursorInput.contact?.hit == null);
  assert.equal(session.nativeCursorInput.contact.mode, 'examine', 'the hand cursor returns after leaving the edge');
  assert.equal(session.game.cursorType, 0, 'the item stays selected but disarmed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b312-overview-preview.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b312-overview-preview", async () => {
/** Approved ROP1-B312 (S12-03, round 26): notebook overview preview agrees with what OK opens.
 *
 * Native: KeywordMenu_KeyPressedInTab 0x4c6e0 (key -16 -> 0x4c8d0
 * GMenuFrame_SetElementFunc) returns to the overview keeping _keyWordType /
 * _keyWordMenu, so the preview draws the category that was left; but
 * KeywordMenu_OnMsgOpen 0x4cec4 (r0 != 0) calls KeywordMenu_initTemp 0x4bfec
 * (_keyWordType = 0 / _keyWordTab = 1), so OK opens category 0. CharMenu_KeyPressed
 * 0x2fa00 (-16/-3 -> 0x2fa70) keeps the selection while CharMenu_OnMsgOpen 0x2f940
 * resets via closeMenu 0x51564 (sel = 0), so OK opens page 1 row 1. Only a tab
 * move (GMenuFrame_KeyPressed 0x3b144 -> GMenuFrame_initTemp 0x3b118) resets the
 * retained preview. The port keeps the APK navigation and resets the preview
 * state the same way when the keyword / character list returns to the overview.
 */

const readJson = (name) => JSON.parse(
  fs.readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'),
);
const mapsJson = readJson('maps');
const spritesJson = readJson('sprites');
const catalogs = loadCatalogs(readJson('catalogs'));
const FIRST_ROOM_ROSTER = [0, 2, 6, 9, 13, 15, 19];

function makePreviewHost() {
  const session = new GameSession({ mapsJson, spritesJson });
  for (const row of FIRST_ROOM_ROSTER) setSwitchChar(session.game, row, 1);
  // Category 0 keywords (0/1/4/5) and category 1 keywords (2/3/6/7/8) for a visible switch.
  for (const id of [0, 1, 2, 3, 4, 5, 6, 7, 8]) setSwitchKeyword(session.game, id, 2);
  const c = vm.createContext({});
  const menu = createNativeMenu({
    isPack1: () => true,
    getSnapshot: () => session.snapshot(),
  });
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    session,
    catalogs,
    nativeMenu: menu,
    request: 1,
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastSnap: session.snapshot(),
    lastPanelSig: null,
    transferDraft: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    admittedItemMenuRender: null,
    admittedCharSelRender: null,
    pendingActions: [],
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    menuRepaintWanted: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    overviewPresentation: initOverviewPresentation(),
    nativeMenuLayer: { setAttribute() {}, querySelector: () => null },
    document: { activeElement: null },
    gate: { isCurrent: (token) => token === c.request },
    minimapController: { isOpen: () => false },
    nativeTitleReturnOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    OpeningHaltError: class extends Error {},
    GameHaltError: class extends Error {},
    pauseWithBoundary: (err) => { throw err; },
    ensureSecondaryLayer: () => null,
    retireAcquireMount() {},
    focusCanvas() {},
    focusSecondaryLeaf() {},
    focusTitleSelection() {},
    isRoomIdle: () => true,
    audioOwner: { markNativeRoomReturn() {} },
    timerRun: { running: false, remainingMs: 0 },
    lastMenuTick: 1000,
    MENU_CADENCE_MS: 50,
    gameTickMs: 33,
    Date: { now: () => 1000 },
    gameTouchClock: () => 1000,
    notify() {},
    syncChrome() {},
    requestMenuPaint() {},
    requestTitlePaint() {},
    syncTitleDestinationMusic() {},
    titleMenu: null,
    lastTitleSuspended: false,
    currentProfileSafe: () => null,
    sanitizeOptionValues: (v) => v ?? [1, 1, 1, 1, 1],
    secondaryRtcm: () => Array(15).fill(''),
    unionEndingBytes: () => [],
    liveVmEndingBytes: () => [],
    portraitChildCount: () => 8,
    createMenuOwner,
    advanceOwner,
    restampState,
    buildCharacterRows,
    characterDetailKey,
    characterListKey,
    createCharacterDetail,
    createCharacterList,
    createKeywordDetail,
    createKeywordMenu,
    createOptionsMenu,
    createQuitMenu,
    createHelpMenu,
    keywordDetailKey,
    keywordKey,
    captureCharLeafForOverview,
    captureKeywordLeafForOverview,
    initOverviewPresentation,
    overviewFullInitialize,
    overviewKeyboardTabChange,
    buildCharacterOverviewOps,
    buildKeywordOverviewOps,
    buildOptionsOverviewOps,
  });
  installHostInputState(c);
  loadFunctions(c, [
    'decodePacked2',
    'secondarySourceIngame',
    'keywordPlanContext',
    'closeSecondary',
    'secondaryCloseReason',
    'openSecondary',
    'currentOverviewPreview',
    'resolveSecondaryReturn',
    'resetOverviewPresentation',
    'overviewPresentationOnKeyboardTabChange',
  ]);
  return { c, menu, session };
}

test('ROP1-B312 (S12-03): closing the keyword list on category 1 resets the preview to category 0', () => {
  const { c, menu } = makePreviewHost();
  menu.open(2);
  assert.equal(c.openSecondary('keyword', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  assert.equal(c.secondary.leaf.category, 0);
  // Drive the production category move to the second category (right / -4).
  const moved = keywordKey(c.secondary.leaf, -4, { keywordStates: c.decodePacked2(c.session.snapshot().switches.keywords, 80), catalogs, packId: 1 });
  c.secondary.leaf = restampState(moved.state, c.secondary.owner);
  assert.equal(c.secondary.leaf.category, 1);
  // CLR back to the overview (KeywordMenu_KeyPressedInTab -16 -> secondaryCloseReason).
  c.secondaryCloseReason('notebook-overview');
  assert.equal(c.secondary, null);
  assert.deepEqual(c.overviewPresentation.keyword, { category: 0, selectedIndex: 0, page: 0, enabledIds: null });
  // Preview now shows the first category; OK opens exactly that.
  const preview = c.currentOverviewPreview(2, c.session.snapshot());
  assert.equal(preview.category, 0);
  assert.equal(preview.selectedIndex, 0);
  assert.equal(preview.page, 0);
  assert.equal(c.openSecondary('keyword', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  assert.equal(c.secondary.leaf.category, preview.category);
  assert.equal(c.secondary.leaf.selectedIndex, preview.selectedIndex);
  assert.deepEqual([...c.secondary.leaf.enabledIds], [...preview.enabledIds]);
});

test('ROP1-B312 (S12-03): closing the character list on page 2 resets the preview to page 1', () => {
  const { c, menu } = makePreviewHost();
  menu.open(1);
  assert.equal(c.openSecondary('char', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  // Move to the second page (selected index 5) through the production keys.
  for (let i = 0; i < 5; i += 1) {
    const stepped = characterListKey(c.secondary.leaf, -2);
    c.secondary.leaf = restampState(stepped.state, c.secondary.owner);
  }
  assert.equal(c.secondary.leaf.selectedIndex, 5);
  assert.equal(c.secondary.leaf.page, 1);
  c.secondaryCloseReason('notebook-overview');
  assert.equal(c.secondary, null);
  assert.deepEqual(c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
  const preview = c.currentOverviewPreview(1, c.session.snapshot());
  assert.equal(preview.page, 0);
  assert.equal(preview.selectedIndex, 0);
  assert.equal(c.openSecondary('char', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  assert.equal(c.secondary.leaf.selectedIndex, preview.selectedIndex);
  assert.equal(c.secondary.leaf.page, preview.page);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b69-key-release.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b69-key-release", async () => {
function fixture() {
  const input = new NativeCursorInput();
  const c = hostContext(['moveSessionCursor', 'releaseNativeRoomKey', 'keyActionFor'], {
    GAME_PACK: { id: 1 }, screen: 'game', session: {
      gamePack: { id: 1 }, nativeCursorInput: input, snapshot: () => ({ wait: null }),
    }, paused: false, halt: null, mg: null, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    currentNativeCursorOwner: () => ({ input }), isRoomIdle: () => true,
    pack1InputLive: () => true, Date: { now: () => 1000 },
  });
  const up = listenerSource('keyup', 'releaseNativeRoomKey');
  return { c, input, up: (key, code = key) => invoke(c, up, { key, code }) };
}

// GameFrame_KeyReleased 0x3d020..48 clears time/key without comparing r0;
// KeyPressed 0x3dc70..80 admits only the first down. The approved minimum
// correction preserves that admission rule but releases only the matching key.
test('ROP1-B69: production keyup of another key preserves the direction hold and acceleration', () => {
  const h = fixture();
  h.c.moveSessionCursor(1, 0, false);
  h.up('Escape'); h.up('Enter'); h.up('ArrowLeft');
  assert.equal(h.input.directionKeys.currentRawKey, -4);
  assert.equal(h.input.directionKeys.currentDownTime, 1000);
  assert.equal(h.input.directionMove(1600).step, 9);
  h.up('ArrowRight');
  assert.equal(h.input.key, null);
  assert.equal(h.input.directionKeys.currentDownTime, 0);
  assert.equal(h.input.directionKeys.fastMotionSet, false);
});

test('ROP1-B69: numeric and arrow releases retain their distinct raw-key identities', () => {
  const h = fixture();
  h.c.moveSessionCursor(1, 0, false, 54);
  h.up('ArrowRight');
  assert.equal(h.input.directionKeys.currentRawKey, 54);
  assert.equal(h.input.pendingRelease, false);
  h.up('6', 'Digit6');
  // Approved ROP1-B90 (S05-12): the matching UP latches on an unprocessed press until Process runs.
  assert.equal(h.input.pendingRelease, true);
  h.input.directionMove(1050);
  assert.equal(h.input.key, null);
  assert.equal(h.input.directionKeys.currentRawKey, null);
  h.c.moveSessionCursor(0, -1, false, 50);
  h.up('2', 'Numpad2');
  assert.equal(h.input.directionKeys.currentRawKey, 50, 'PC2 releases native down56');
  assert.equal(h.input.pendingRelease, false);
  h.up('8', 'Numpad8');
  assert.equal(h.input.pendingRelease, true, 'PC8 latches release on native up50');
  h.input.directionMove(1100);
  assert.equal(h.input.key, null, 'PC8 releases native up50');
  assert.equal(h.input.directionKeys.currentRawKey, null);
});

test('ROP1-B69: mismatched class release preserves fast-motion visuals and key history', () => {
  const input = new NativeCursorInput();
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 1000 });
  input.directionMove(1600); input.setMovement(2, 4, 'examine');
  input.releaseKey(-5);
  assert.equal(input.directionKeys.currentRawKey, -4);
  assert.equal(input.movement.motion, 2);
  input.releaseKey(-4);
  assert.equal(input.movement, null);
  assert.equal(input.directionKeys.previousRawKey, -4);
  assert.equal(input.directionKeys.previousDownTime, 1000);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-asset-timeout.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-asset-timeout", async () => {
const root = resolve(__TESTS_DIR, '..');
const appSource = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const appFunctions = extractHostFunctions(appSource, ['createPaintOwner', 'renderGame']);

function canvasStub() {
  const context = {
    imageSmoothingEnabled: false,
    fillRect() {},
    fillText() {},
    strokeRect() {},
    drawImage() {},
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    putImageData() {},
  };
  return { width: 0, height: 0, getContext: () => context };
}

function documentStub() {
  return {
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext: () => ({ drawImage() {}, putImageData() {} }),
      };
    },
  };
}

async function withGlobals(values, callback) {
  const descriptors = new Map();
  for (const [key, value] of Object.entries(values)) {
    descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, enumerable: true, writable: true, value });
  }
  try {
    return await callback();
  } finally {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

function trackTimers() {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const scheduled = [];
  const cleared = [];
  globalThis.setTimeout = (callback, delay, ...args) => {
    const handle = originalSetTimeout.call(globalThis, callback, delay, ...args);
    scheduled.push(handle);
    return handle;
  };
  globalThis.clearTimeout = (handle) => {
    cleared.push(handle);
    return originalClearTimeout.call(globalThis, handle);
  };
  return {
    scheduled,
    cleared,
    originalSetTimeout,
    originalClearTimeout,
    restore() {
      globalThis.setTimeout = originalSetTimeout;
      globalThis.clearTimeout = originalClearTimeout;
    },
  };
}

function settleWithin(promise, ms, setTimeoutFn = globalThis.setTimeout, clearTimeoutFn = globalThis.clearTimeout) {
  let timer;
  const pending = new Promise((resolvePending) => {
    timer = setTimeoutFn(() => resolvePending({ kind: 'pending' }), ms);
  });
  return Promise.race([
    promise.then(
      value => ({ kind: 'resolved', value }),
      error => ({ kind: 'rejected', error }),
    ),
    pending,
  ]).finally(() => clearTimeoutFn(timer));
}

class TrackingAbortController {
  constructor() {
    const listeners = new Set();
    this.signal = {
      aborted: false,
      reason: undefined,
      listeners,
      addEventListener(type, listener) {
        if (type === 'abort') listeners.add(listener);
      },
      removeEventListener(type, listener) {
        if (type === 'abort') listeners.delete(listener);
      },
    };
  }

  abort(reason) {
    if (this.signal.aborted) return;
    this.signal.aborted = true;
    this.signal.reason = reason;
    for (const listener of [...this.signal.listeners]) {
      listener.call(this.signal, { type: 'abort', target: this.signal });
    }
  }
}

function emptyScene() {
  return {
    screen: 'scene', map: null, overlay: null, effectSprite: null, effectImage: null,
    face: null, frame: null, name: null, text: null, popup: null, icons: null,
    placedAdvances: [],
  };
}

function makeRenderHost(renderer, sceneForPaint) {
  const boundaries = [];
  const inputs = [];
  let didRender = 0;
  const session = {
    gamePack: { id: 2 },
    didRender() { didRender += 1; },
    snapshot() { return { error: null, wait: null }; },
  };
  let context;
  context = vm.createContext({
    renderer,
    session,
    screen: 'game',
    request: 7,
    gate: { isCurrent: token => token === 7 },
    lastSnap: {},
    lastGeometry: null,
    menuRepaintWanted: null,
    nativeTitleReturnOwnsInput: () => false,
    minimapController: { isOpen: () => false },
    nativeMenu: { isOpen: () => false },
    quickSaveState: null,
    quickSaveOwnsInput: () => false,
    buildSceneState: () => sceneForPaint(),
    syncChoiceOwner: () => null,
    paintSessionAcquisitionOverlay: async () => {},
    syncChrome() {},
    notify() {},
    INSPECT: false,
    halt: false,
    pendingActions: [{ label: 'queued input', thunk: () => { inputs.push('applied'); } }],
    takeOwnedAction: action => action,
    pauseWithBoundary(error, token) {
      boundaries.push({ error, token });
      context.halt = true;
    },
  });
  installHostInputState(context);
  vm.runInContext(
    appFunctions.source + '\nthis.createPaintOwner = createPaintOwner; this.renderGame = renderGame;',
    context,
  );
  context.paintOwner = context.createPaintOwner();
  renderer.present = () => {};
  return {
    context,
    boundaries,
    inputs,
    paintOwner: context.paintOwner,
    renderGame: context.renderGame,
    get didRender() { return didRender; },
  };
}

test('timeout is disabled by default and the app enables it only for Pack 1', async () => {
  class FastImage {
    constructor() { this.width = 8; this.height = 9; }
    set src(value) {
      this._src = value;
      queueMicrotask(() => this.onload?.());
    }
  }
  await withGlobals({ Image: FastImage, document: documentStub() }, async () => {
    const timers = trackTimers();
    try {
      const renderer = new Renderer(canvasStub());
      const task = renderer.loadImage('fast.webp', 'webp');
      assert.strictEqual(renderer.loadImage('fast.webp', 'webp'), task);
      const image = await task;
      assert.equal(renderer.assetLoadTimeoutMs, 0);
      assert.equal(image.width, 8);
      assert.equal(timers.scheduled.length, 0);
      assert.strictEqual(renderer.loadImage('fast.webp', 'webp'), task);
    } finally {
      timers.restore();
    }
  });
  assert.match(appSource, /const renderer = new Renderer\(canvas, \{\s*nativeRgb565Presentation: GAME_PACK\.id === 1,\s*assetLoadTimeoutMs: GAME_PACK\.id === 1 \? 30000 : 0\s*\}\);/);
});

test('PNG fetch, body, and bitmap decode stalls time out, abort, clear timers, and evict cache entries', async () => {
  const imageBytes = readFileSync(resolve(root, 'public/icons/icon-72.png'));
  const pngArrayBuffer = imageBytes.buffer.slice(imageBytes.byteOffset, imageBytes.byteOffset + imageBytes.byteLength);
  const outcomes = [];
  for (const stage of ['fetch', 'arrayBuffer', 'createImageBitmap']) {
    let requestOptions;
    let bodyCalls = 0;
    let decodeCalls = 0;
    await withGlobals({
      document: documentStub(),
      fetch: (_url, options) => {
        requestOptions = options;
        if (stage === 'fetch') return new Promise(() => {});
        return Promise.resolve({
          ok: true,
          arrayBuffer: () => {
            bodyCalls += 1;
            return stage === 'arrayBuffer' ? new Promise(() => {}) : Promise.resolve(pngArrayBuffer);
          },
        });
      },
      createImageBitmap: () => {
        decodeCalls += 1;
        return stage === 'createImageBitmap'
          ? new Promise(() => {}) : Promise.resolve({ width: 1, height: 1 });
      },
    }, async () => {
      const timers = trackTimers();
      try {
        const renderer = new Renderer(canvasStub(), { assetLoadTimeoutMs: 20 });
        const task = renderer.loadImage('/assets/stalled-' + stage + '.png', 'png');
        const result = await settleWithin(task, 500, timers.originalSetTimeout, timers.originalClearTimeout);
        await Promise.resolve();
        outcomes.push({
          stage,
          result,
          requestOptions,
          bodyCalls,
          decodeCalls,
          cacheSize: renderer.cache.size,
          scheduled: [...timers.scheduled],
          cleared: [...timers.cleared],
        });
      } finally {
        timers.restore();
      }
    });
  }
  for (const outcome of outcomes) {
    assert.equal(outcome.result.kind, 'rejected', outcome.stage + ' must reject instead of holding paint');
    assert.equal(outcome.result.error.name, 'TimeoutError');
    assert.match(outcome.result.error.message, /timed out after 20 ms.*stalled-/);
    assert.equal(outcome.requestOptions.signal.aborted, true);
    assert.equal(outcome.cacheSize, 0);
    assert.equal(outcome.scheduled.length, 1);
    assert.ok(outcome.cleared.includes(outcome.scheduled[0]));
  }
  assert.equal(outcomes.find(outcome => outcome.stage === 'arrayBuffer').bodyCalls, 1);
  assert.equal(outcomes.find(outcome => outcome.stage === 'createImageBitmap').decodeCalls, 1);
});

test('a stalled image detaches handlers and retries after eviction; a fast retry keeps its cached result', async () => {
  let allowLoad = false;
  const images = [];
  class FakeImage {
    constructor() {
      this.width = 23;
      this.height = 17;
      this.onload = null;
      this.onerror = null;
      this.removedSource = false;
      images.push(this);
    }
    set src(value) {
      this._src = value;
      if (allowLoad) queueMicrotask(() => this.onload?.());
    }
    removeAttribute(name) {
      if (name === 'src') this.removedSource = true;
    }
  }
  const controllers = [];
  class CapturedAbortController extends TrackingAbortController {
    constructor() {
      super();
      controllers.push(this);
    }
  }
  await withGlobals({
    Image: FakeImage,
    AbortController: CapturedAbortController,
    document: documentStub(),
  }, async () => {
    const timers = trackTimers();
    try {
      const renderer = new Renderer(canvasStub(), { assetLoadTimeoutMs: 20 });
      const first = renderer.loadImage('/assets/retry.webp', 'webp');
      const result = await settleWithin(first, 500, timers.originalSetTimeout, timers.originalClearTimeout);
      assert.equal(result.kind, 'rejected');
      assert.equal(result.error.name, 'TimeoutError');
      assert.equal(images[0].onload, null);
      assert.equal(images[0].onerror, null);
      assert.equal(images[0].removedSource, true);
      assert.equal(controllers[0].signal.aborted, true);
      assert.equal(controllers[0].signal.listeners.size, 0);
      await Promise.resolve();
      assert.equal(renderer.cache.size, 0);

      allowLoad = true;
      const retry = renderer.loadImage('/assets/retry.webp', 'webp');
      assert.notStrictEqual(retry, first);
      assert.strictEqual(renderer.loadImage('/assets/retry.webp', 'webp'), retry);
      const canvas = await retry;
      assert.equal(canvas.width, 23);
      assert.equal(canvas.height, 17);
      assert.strictEqual(renderer.loadImage('/assets/retry.webp', 'webp'), retry);
      assert.equal(images[1].onload, null);
      assert.equal(images[1].onerror, null);
      assert.equal(controllers[1].signal.listeners.size, 0);
      assert.equal(timers.scheduled.length, 2);
      assert.equal(timers.cleared.length, 2);
    } finally {
      timers.restore();
    }
  });
});

test('the real renderGame rejection path releases the paint owner so the next paint drains queued input', async () => {
  let nextScene = {
    screen: 'scene',
    map: {
      background: { url: '/assets/stalled.png', format: 'png' },
      mapW: 20,
      mapH: 20,
      sprites: [],
      markers: [],
    },
    overlay: null,
    effectSprite: null,
    effectImage: null,
    face: null,
    frame: null,
    name: null,
    text: null,
    popup: null,
    icons: null,
    placedAdvances: [],
  };
  await withGlobals({
    document: documentStub(),
    fetch: () => new Promise(() => {}),
  }, async () => {
    const renderer = new Renderer(canvasStub(), { assetLoadTimeoutMs: 20 });
    const host = makeRenderHost(renderer, () => nextScene);
    const token = 7;
    try {
      const failedPaint = await settleWithin(host.renderGame(token), 500);
      assert.equal(failedPaint.kind, 'resolved', 'renderGame catches the timeout and reaches its boundary');
      assert.equal(host.boundaries.length, 1);
      assert.equal(host.boundaries[0].error.name, 'TimeoutError');
      assert.equal(host.paintOwner.busy(), false, 'the catch must release the actual paint owner');
      assert.deepEqual(host.inputs, []);
      assert.equal(host.context.pendingActions.length, 1);

      // Simulate the boundary being recovered and the next scheduled frame.
      host.context.halt = false;
      nextScene = emptyScene();
      await host.renderGame(token);
      assert.equal(host.didRender, 1);
      assert.deepEqual(host.inputs, ['applied']);
      assert.equal(host.context.pendingActions.length, 0);
      assert.equal(host.paintOwner.busy(), false);
    } finally {
      if (host.paintOwner.busy()) host.paintOwner.finish(token);
    }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-charsel-render-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-charsel-render-input", async () => {
// Actual CharSel functions with synthetic state and the recording unit harness.
// No game, art decoding, browser, guest CPU, save loading or public PASS claim.

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const hostSource = extractHostFunctions(source, [
  'createPaintOwner', 'runAction', 'takeOwnedAction', 'runItemMenuEffectAction',
  'handleMenuEffect', 'applyMenuUseSlot', 'closeNativeMenu', 'clearMenuDrafts',
  'requestMenuPaint', 'stampMenuPaintIdentity', 'itemMenuOwnsPoint',
  'queueItemMenuPoint', 'itemMenuRenderPoint', 'itemMenuAcquireAfterPoint',
  'charSelOwnsPoint', 'queueCharSelPoint', 'charSelRenderPoint', 'runCharSelTransferAction',
  'handleNativeMenuPointer', 'commitMenuComposition',
  'preflightMenuComposition', 'resolveNativeMenuAssets', 'loadMenuImagesBounded',
  'overviewMenuOwnsPoint', 'overviewPointPaintTab', 'decodePacked2', 'menuRecipients',
]).source;
const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));
const recipients = Array.from({ length: 8 }, (_, row) => ({ row, profile: row + 1 }));
const fixture = readFileSync(resolve(root, "tests/unit/rop1/rop1-item-menu-render-input.test.js"), 'utf8');
let harnessSource = fixture.slice(fixture.indexOf('function make('), fixture.indexOf("\ntest('queued point"));
assert.ok(harnessSource.startsWith('function make('));
const one = (old, next) => {
  assert.equal(harnessSource.split(old).length, 2, old.slice(0, 90));
  harnessSource = harnessSource.replace(old, next);
};
one('getTransferRecipients: () => [{ row: 0, profile: 1 }]',
  'getTransferRecipients: () => c.transferTestRecipients ?? recipients');
one("menuUiText: (_id, fallback) => fallback, menuTransferDisabled: () => false,", `
    menuUiText: (_id, fallback) => fallback, menuTransferDisabled: () => false,
    transferItemTo: (owner, _snap, _catalogs, slot, row) => {
      owner.useData = [13, slot, row + 1]; trace.push({ event: 'confirm-transfer', slot, row });
      return { slot, profile: row + 1 };
    },
    getProfileName: (_catalogs, profile) => 'profile' + profile,`);
one('assets: {}, texts: {}', 'assets: { transferEntries: recipients, charSelCancelEntries: recipients }, texts: {}');
const make = new Function('vm', 'assert', 'createNativeMenu', 'resolveMenuAction', 'menuQueueEntryValid',
  'slotAt', 'popupAt', 'inCancel', 'overviewTabAt', 'inOverviewContent', 'describeNativeMenuDraw',
  'hostSource', 'noop', 'recipients', 'installHostInputState', harnessSource + '\nreturn make;')(
  vm, assert, createNativeMenu, resolveMenuAction, menuQueueEntryValid,
  slotAt, popupAt, inCancel, overviewTabAt, inOverviewContent, describeNativeMenuDraw,
  hostSource, noop, recipients, installHostInputState);

function chooser() {
  const h = make();
  h.c.transferDraft = { slot: 0 };
  h.session.useData = [13, 0, -1];
  h.menu.syncExternal({ transferOpen: true });
  h.trace.length = 0;
  return h;
}

// Approved ROP1-B20 (S06-07): queueCharSelPoint keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): char-select X=0 is not replaced', () => {
  const h = chooser();
  assert.equal(h.c.queueCharSelPoint({ x: 0, y: 146 }), true);
  assert.equal(h.c.queueCharSelPoint({ x: 110, y: 146 }), true, 'the owner still accepts the call');
  assert.equal(h.c.pendingCharSelPoint.x, 0);
  assert.equal(h.c.pendingCharSelPoint.y, 146);
});

test('row point stays raw; Down precedes scheduled SAME-row confirm and retiring selection1', () => {
  const h = chooser(), old = h.prepared();
  assert.equal(h.c.queueCharSelPoint({ x: 110, y: 146 }), true);
  assert.equal(h.menu.snapshot().transferSel, 0);
  assert.deepEqual(h.session.useData, [13, 0, -1]);
  h.menu.move('down'); h.c.requestMenuPaint(1);
  assert.equal(h.menu.snapshot().transferSel, 1);
  assert.equal(h.commit(old), 'stale');
  assert.equal(h.c.pendingCharSelPoint.x, 110, 'rev move keeps live owner point');
  const current = h.prepared();
  assert.equal(h.commit(current, false), 'painted');
  assert.equal(h.menu.isOpen(), true, 'incidental Render cannot execute raw point');
  assert.equal(h.c.pendingCharSelPoint.x, 110);
  h.trace.length = 0;
  assert.equal(h.commit(current), 'painted');
  assert.deepEqual(h.trace.filter(x => x.event === 'confirm-transfer'), [{ event: 'confirm-transfer', slot: 0, row: 1 }]);
  assert.deepEqual(h.session.useData, [13, 0, 2]);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.pendingActions.length, 0);
  assert.equal(h.c.pendingCharSelPoint, null);
  assert.equal(h.c.admittedCharSelRender, null);
  const body = h.trace.find(x => x.event === 'paint' && x.part === 'item').ops;
  assert.equal(body.draws.filter(x => x.op === 'transfer-row').length, 5);
  assert.deepEqual(body.draws.filter(x => x.op === 'transfer-row' && x.selected).map(x => x.index), [1]);
  assert.equal(body.draws.at(-1).op, 'cancel');
  assert.equal(h.c.menuPaintIdentity.epoch, -1);
  assert.equal(h.c.menuPaintIdentity.rev, -1);
  assert.notEqual(h.c.menuPaintIdentity.epoch, h.menu.snapshot().epoch);
  assert.ok(h.trace.findIndex(x => x.event === 'confirm-transfer') < h.trace.findIndex(x => x.part === 'item'));
});

test('standalone different row selects during Render; later same row confirms exactly once', () => {
  const h = chooser();
  h.c.queueCharSelPoint({ x: 110, y: 146 });
  assert.equal(h.commit(), 'painted');
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().transferSel, 1);
  assert.deepEqual(h.session.useData, [13, 0, -1]);
  assert.equal(h.c.menuPaintIdentity.rev, h.menu.snapshot().rev);
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 0);
  h.c.queueCharSelPoint({ x: 110, y: 146 });
  assert.equal(h.commit(), 'painted');
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 1);
});

test('queued cancel returns to ItemMenu but entered CharSel still draws reset selection0 and cancel', () => {
  const h = chooser(); h.menu.move('down');
  const entered = h.prepared();
  h.c.queueCharSelPoint({ x: 213, y: 383 });
  assert.notEqual(h.c.transferDraft, null, 'input alone keeps CharSel owner');
  assert.equal(h.commit(entered), 'painted');
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.c.itemMenuOwnsPoint(), true);
  assert.deepEqual(h.session.useData, [13, 0, -1]);
  const body = h.trace.find(x => x.event === 'paint' && x.part === 'item').ops;
  assert.deepEqual(body.draws.filter(x => x.op === 'transfer-row' && x.selected).map(x => x.index), [0]);
  assert.equal(body.draws.at(-1).op, 'cancel');
  assert.equal(h.c.menuPaintIdentity.epoch, -1);
  assert.equal(h.c.menuPaintIdentity.rev, -1);
  assert.equal(h.c.pendingCharSelPoint, null);
  assert.equal(h.c.admittedCharSelRender, null);
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 0);
});

test('same epoch/rev selected0 cancel invalidates receipt before a retiring body paint failure', () => {
  const h = chooser(), entered = h.prepared();
  h.c.menuPaintIdentity = { epoch: entered.epoch, rev: entered.rev, seq: 7 };
  h.c.queueCharSelPoint({ x: 213, y: 383 });
  const recordingPaint = h.c.paintNativeMenu;
  h.c.paintNativeMenu = (...args) => {
    if (args[4].part === 'item') {
      assert.equal(h.c.transferDraft, null);
      assert.equal(h.menu.snapshot().epoch, entered.epoch);
      assert.equal(h.menu.snapshot().rev, entered.rev);
      assert.deepEqual(plain(h.c.menuPaintIdentity), { epoch: -1, rev: -1, seq: 7 });
      throw new Error('explicit retiring CharSel body painter failure');
    }
    return recordingPaint(...args);
  };
  assert.equal(h.commit(entered), 'failed');
  assert.equal(h.c.itemMenuOwnsPoint(), true);
  assert.deepEqual(plain(h.c.menuPaintIdentity), { epoch: -1, rev: -1, seq: 7 });
  assert.equal(h.attrs['data-paint-epoch'], '-1');
  assert.equal(h.attrs['data-paint-rev'], '-1');
  assert.equal(h.trace.some(x => x.event === 'present'), false);
  assert.equal(h.c.admittedCharSelRender, null);
});

// CharSelMenu_KeyPressed 0x2fbf0..0x2fc04 commits its actor and installs
// GameFrame before returning, without waiting for another Render.
test('keyboard transfer commits during paint; lookalike Render context cannot execute', () => {
  const h = chooser(); h.c.paintOwner.begin(1);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 1);
  assert.equal(h.c.pendingActions.length, 0);
  assert.equal(h.menu.isOpen(), false);
  h.c.paintOwner.finish(1);
  const guarded = chooser(); guarded.c.paintOwner.begin(1);
  const live = { request: 1, session: guarded.session, epoch: guarded.menu.snapshot().epoch, draft: guarded.c.transferDraft };
  guarded.c.admittedCharSelRender = live;
  let effects = 0;
  guarded.c.runCharSelTransferAction(() => effects++, { ...live });
  assert.equal(effects, 0);
  guarded.c.runCharSelTransferAction(() => effects++, live);
  assert.equal(effects, 1);
  guarded.c.admittedCharSelRender = null; guarded.c.paintOwner.finish(1);
});

test('confirmed transfer cannot be replayed by finishing its old paint', () => {
  const h = chooser(), entered = h.prepared();
  h.c.paintOwner.begin(h.c.request);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 1);
  assert.equal(h.c.pendingActions.length, 0);
  assert.equal(h.c.commitMenuComposition(entered, h.c.request, true), 'stale');
  assert.equal(h.c.paintOwner.finish(h.c.request), true);
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 1);
  assert.equal(h.menu.isOpen(), false);
});

test('keyboard transfer retires a pending Cancel point before the old CharSel Render', () => {
  const h = chooser(), entered = h.prepared(), draft = h.c.transferDraft;
  assert.equal(h.c.queueCharSelPoint({ x: 213, y: 383 }), true);
  h.c.paintOwner.begin(h.c.request);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.c.pendingCharSelPoint, null);
  assert.equal(h.c.commitMenuComposition(entered, h.c.request, true), 'stale');
  assert.equal(h.c.paintOwner.finish(h.c.request), true);
  assert.equal(h.c.pendingActions.length, 0);
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 1);
  assert.equal(h.menu.isOpen(), false);
  assert.deepEqual(h.session.useData, [13, draft.slot, 1]);
  assert.equal(h.c.armedUseSlot, draft.slot);
  assert.equal(h.c.useCursorArmed, true);
  assert.equal(h.trace.some(x => x.event === 'present'), false, 'old Cancel cannot paint over GameFrame');
});

test('actual positioned row and scrollbar callbacks carry different logical zones', async () => {
  const { mountNativeMenuLayer } = await import("../../../src/ui/native-menu.js");
  const uiFixture = readFileSync(resolve(root, "tests/unit/rop1/native-menu.test.js"), 'utf8');
  const start = uiFixture.indexOf('function stubDoc() {'), end = uiFixture.indexOf('\nfunction menuHost(', start);
  const stubDoc = new Function('return (' + uiFixture.slice(start, end) + ')')();
  const doc = stubDoc(), layer = doc.createElement('div'), h = chooser(), calls = [];
  mountNativeMenuLayer(doc, layer, h.menu.snapshot(), h.session.snapshot(), null, {
    isTransfer: () => true, listRecipients: () => recipients,
    onTransferRow: (...args) => calls.push(args),
  });
  for (const selector of ['button[data-menu-action="transfer-row"][data-index="1"]',
    'button[data-menu-action="transfer-scroll-down"]']) {
    const button = layer.querySelector(selector); assert.ok(button);
    button.listeners.click({ stopPropagation() {} });
  }
  assert.deepEqual(calls[0], [1, { x: 114, y: 146 }]);
  assert.equal(calls[1][0], 1, 'same semantic abs; actual position must distinguish it');
  assert.ok(calls[1][1].x >= 175, 'scrollbar point remains in its own zone');
});

// Synthetic packed bank with genuine production catalogs/row builder; no game or save loading.
const mode1Catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const mode1States = Array(25).fill(0); mode1States[0] = 2;
for (const row of [2, 6, 9, 13, 15, 19]) mode1States[row] = 1;
const mode1Rows = buildCharacterRows(mode1States, mode1Catalogs);
const mode1Recipients = mode1Rows.filter(row => row.state === 1);

function state2Chooser() {
  const h = chooser(), loaded = [], art = new Map(), groups = {};
  h.c.transferTestRecipients = mode1Recipients;
  const packed = Array(7).fill(0);
  for (let row = 0; row < mode1States.length; row++) packed[row >> 2] |= mode1States[row] << (6 - (row % 4) * 2);
  h.session.snapshot = () => ({ mapId: 22, inventory: [13, 4], wait: null, switches: { char: packed } });
  h.c.lastSnap = h.session.snapshot();
  for (const [group, count] of Object.entries({ 'p/RMGM': 7, 'p/RMNI': 10, 'p/RMNT': 6,
    'p/RMI': 17, 'p/RMGC': 8, 'c/RPT1': 10, 's/RMNO': 19 })) {
    groups[group] = Array.from({ length: count }, (_, child) => {
      const url = group + ':' + child;
      art.set(url, { tag: url, w: 10, h: 10 });
      return { url, format: 'recording-art' };
    });
  }
  const glyphs = [], anchors = [], bodyOps = [];
  Object.assign(h.c, { catalogs: mode1Catalogs, buildCharacterRows, getProfileSex, getProfileSkill,
    getProfileName, getItemName, getItemDsc, unlockedCharacters, validateNativeMenuAssets,
    MENU_IMAGE_LOAD_CONCURRENCY: 8, pendingOverviewMenuPoint: null, lastPreflightFailure: null,
    childItems: group => groups[group], sprites: { get: () => ({ recording: true }) },
    directionParts: () => Array(81).fill({ recording: true }),
    notifyPreflightFailure: message => h.notices.push(message) });
  Object.assign(h.c.renderer, { loadImage: async url => { loaded.push(url); return art.get(url) ?? null; },
    ctx: { save: noop, restore: noop, fillRect: noop, strokeRect: noop }, font: {},
    drawSpriteParts: noop,
    drawAnchored: (image, x, y, anchor, scale) => anchors.push({ tag: image.tag, x, y, anchor, scale }),
    drawRunText: (text, x, y, color, align) => glyphs.push({ text, x, y, color, align }) });
  h.c.paintNativeMenu = (renderer, ops, assets, texts, options) => {
    h.trace.push({ event: 'paint', part: options.part, ops });
    if (options.part === 'item') {
      bodyOps.push(ops);
      paintNativeMenu(renderer, ops, assets, texts, options);
    }
  };
  return { ...h, loaded, art, groups, glyphs, anchors, bodyOps };
}

test('Cancel preflights mode1 rows and paints state2 row0 red glyphs/icon while retiring CharSel', async () => {
  const h = state2Chooser(), before = h.menu.snapshot();
  const pre = await h.c.preflightMenuComposition(h.c.request, before);
  assert.equal(pre.status, 'ready', h.notices.join('\n'));
  assert.deepEqual(pre.prepared.assets.transferEntries.map(row => row.row), [2, 6, 9, 13, 15, 19]);
  assert.deepEqual(pre.prepared.assets.charSelCancelEntries.map(row => row.row), [0, 2, 6, 9, 13, 15, 19]);
  assert.equal(h.bodyOps.length, 0, 'preflight does not paint');
  const loadsBeforeCommit = h.loaded.length;
  h.c.queueCharSelPoint({ x: 213, y: 383 });
  assert.equal(h.commit(pre.prepared), 'painted');
  assert.equal(h.loaded.length, loadsBeforeCommit, 'Cancel commit loads no new art');
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.c.itemMenuOwnsPoint(), true);
  assert.equal(h.menu.snapshot().epoch, before.epoch);
  assert.equal(h.menu.snapshot().rev, before.rev);
  assert.deepEqual(plain(h.c.menuPaintIdentity), { epoch: -1, rev: -1, seq: 1 });
  assert.deepEqual(h.bodyOps[0].draws.filter(op => op.op === 'transfer-row').map(op => op.row), [0, 2, 6, 9, 13]);
  assert.equal(h.bodyOps[0].draws.find(op => op.op === 'scrollbar').totalPages, 2);
  const state2 = mode1Rows[0], iconChild = getProfileSex(mode1Catalogs, state2.profile) + 6;
  assert.ok(h.glyphs.some(g => g.text === state2.name && g.x === 68 && g.y === 120 && g.color === 'rgb(206,52,33)'));
  assert.ok(h.glyphs.some(g => g.text === state2.skill && g.x === 128 && g.y === 120 && g.color === 'rgb(206,52,33)'));
  assert.ok(h.anchors.some(a => a.tag === 'p/RMGC:' + iconChild && a.x === 108 && a.y === 125));
  assert.ok(h.glyphs.some(g => g.text === mode1Recipients[0].name && g.y === 141 && g.color === 'rgb(65,65,65)'));
});

test('Confirm retains mode0 recipients and entered selection; prepared Cancel rows stay unused', async () => {
  const h = state2Chooser(), pre = await h.c.preflightMenuComposition(h.c.request, h.menu.snapshot());
  assert.equal(pre.status, 'ready');
  h.c.queueCharSelPoint({ x: 110, y: 125 });
  assert.equal(h.commit(pre.prepared), 'painted');
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.trace.filter(event => event.event === 'confirm-transfer').length, 1);
  assert.deepEqual(h.bodyOps[0].draws.filter(op => op.op === 'transfer-row').map(op => op.row), [2, 6, 9, 13, 15]);
  assert.equal(h.glyphs.some(g => g.color === 'rgb(206,52,33)'), false);
  assert.deepEqual(plain(h.c.menuPaintIdentity), { epoch: -1, rev: -1, seq: 1 });
});

test('different tab resets the retiring character rows while the current tab remains inert', async () => {
  for (const tab of [0, 1]) {
    const h = state2Chooser(), pre = await h.c.preflightMenuComposition(h.c.request, h.menu.snapshot());
    assert.equal(pre.status, 'ready');
    h.c.queueCharSelPoint({ x: 20, y: 102 + 22 * tab });
    assert.equal(h.commit(pre.prepared), 'painted');
    assert.equal(h.menu.snapshot().tab, tab);
    assert.equal(h.menu.snapshot().leaf, tab === 0);
    assert.equal(h.c.transferDraft === null, tab === 1);
    assert.deepEqual(h.bodyOps[0].draws.filter(op => op.op === 'transfer-row').map(op => op.row),
      tab === 1 ? [0, 2, 6, 9, 13] : [2, 6, 9, 13, 15]);
    assert.equal(h.glyphs.some(g => g.color === 'rgb(206,52,33)'), tab === 1);
    assert.equal(h.trace.filter(event => event.event === 'confirm-transfer').length, 0);
    if (tab === 1) assert.deepEqual(plain(h.c.menuPaintIdentity), { epoch: -1, rev: -1, seq: 1 });
  }
});

test('missing mode1 icon fails preflight before either owner paints or raw Cancel is consumed', async () => {
  const h = state2Chooser(), state2 = mode1Rows[0], child = getProfileSex(mode1Catalogs, state2.profile) + 6;
  h.art.delete('p/RMGC:' + child);
  h.c.queueCharSelPoint({ x: 213, y: 383 });
  const pre = await h.c.preflightMenuComposition(h.c.request, h.menu.snapshot());
  assert.equal(pre.status, 'failed');
  assert.equal(h.bodyOps.length, 0);
  assert.equal(h.trace.some(x => x.event === 'paint' || x.event === 'present'), false);
  assert.notEqual(h.c.transferDraft, null);
  assert.equal(h.c.pendingCharSelPoint.x, 213);
  assert.match(h.notices.join('\n'), /rmgc/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-choice-phase-zero-key.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-choice-phase-zero-key", async () => {
const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8')).maps;

function closingChoice(phase, pack = 1, sourceMapId = null) {
  const h = makeS05TouchHost({ choice: true, pack });
  const c = h.c;
  if (sourceMapId !== null) {
    // Use the shipped choice and its opcode20 suffix in a bounded entry
    // fixture; reaching phase0 below is an explicit component receipt.
    const source = maps.find(map => map.id === sourceMapId);
    const chunk = source.functions.chunks.find(chunk => decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'))
      .some(instruction => instruction.opcode === (sourceMapId === 0 ? 51 : 50)));
    const choice = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'))
      .find(instruction => instruction.opcode === (sourceMapId === 0 ? 51 : 50));
    const map = h.session.mapsById.get(900);
    map.functions.chunks.find(chunk => chunk.id === 1).hex = chunk.hex.slice(choice.byteOffset * 2);
    map.strings = source.strings;
    h.session.enterMap(900);
    c.choiceOwner = { session: h.session, id: h.session.select.id,
      controller: createNativeChoice(choiceRequestFor(h.session.snapshot())), pendingPoint: null };
    c.lastSnap = h.session.snapshot();
    h.session.drainEffects();
  }
  Object.assign(c, {
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    menuAcquireQueue: [], isOrdinaryPopupAckEvent, isEditableKeyTarget: () => false,
    isNativeActivatableTarget: () => false, tickDialogueReveal: () => false,
  });
  loadFunctions(c, ['keyActionFor', 'keyContextAllows', 'skipEntryAllows', 'handleChoiceKey']);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'ackFocusedItemNoticeEnter')})`, c);
  if (phase < 9) c.choiceConfirmRow(0, c.choiceOwner.id);
  while (c.choiceOwner.controller.snapshot().phase > phase) c.choiceOwner.controller.onPaintSuccess();
  return { ...h, hash(extra = {}) {
    const event = { key: '#', code: 'Digit3', shiftKey: true, repeat: false,
      target: { tagName: 'BODY' }, preventDefault() { this.defaultPrevented = true; }, ...extra };
    keydown(event);
    return event;
  }, press(extra = {}) {
    const event = { key: 'Enter', code: 'Enter', repeat: false,
      target: { tagName: 'BODY' }, preventDefault() { this.defaultPrevented = true; }, ...extra };
    keydown(event);
    return event;
  } };
}

// EventMgr_drawSelect 0x35bec..0x35bf4 leaves phase0 for one frame;
// EventMgr_isSelectPopup 0x35554..0x35560 tests signed phase>0.
// EventMgr_KeyPressed 0x37994..0x379c0 therefore accepts # at phase0.
for (const phase of [9, 8, 1, 0]) {
  test(`S05-V05 actual keydown at choice phase${phase} ${phase === 0 ? 'accepts' : 'ignores'} #`, () => {
    const h = closingChoice(phase), before = h.c.choiceOwner.controller.snapshot();
    h.hash();
    assert.equal(h.session.skipping, phase === 0);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase, 'keydown never advances the closing paint');
    assert.equal(h.c.choiceOwner.controller.snapshot().closed, before.closed);
    assert.equal(h.session.wait, 'select', 'the existing paint owns final handoff');
  });
}

test('S05-V05 a stale/detached phase0 controller never authorizes skip', () => {
  const h = closingChoice(0), snap = h.session.snapshot(), ctrl = h.c.choiceOwner.controller.snapshot();
  assert.equal(h.c.skipEntryAllows(snap, ctrl), true);
  for (const bad of [{ ...ctrl, id: 'stale' }, { ...ctrl, detached: true },
    { ...ctrl, closed: true }, { ...ctrl, phase: 1 }, null]) {
    assert.equal(h.c.skipEntryAllows(snap, bad), false);
  }
});

test('S05-V05 repeated hash enters skip while modified hash keys retain host delivery guards', () => {
  // S05-V01: onHandleEvent 0x56974..0x56990 delivers every # DOWN including repeats to EventMgr
  const hRepeat = closingChoice(0); hRepeat.hash({ repeat: true }); assert.equal(hRepeat.session.skipping, true);
  for (const extra of [{ ctrlKey: true }, { isComposing: true }]) {
    const h = closingChoice(0); h.hash(extra); assert.equal(h.session.skipping, false);
  }
  // S05-02: an AltGr (Ctrl+Alt) or Option (Alt) '#' is the phone # key
  // (dispatchKeyEvent 0x3d574 / toWipiKey 0x3d634) and enters skip.
  for (const extra of [{ altKey: true }, { ctrlKey: true, altKey: true }]) {
    const h = closingChoice(0); h.hash(extra); assert.equal(h.session.skipping, true);
  }
});

test('other packs retain their closing-choice hash handling', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = closingChoice(0, pack); h.hash(); assert.equal(h.session.skipping, false);
  }
});

// EventMgr_isSelectPopup 0x35554..0x35560 is false at phase0.
// With skip armed, EventMgr_tickMovie 0x37d80..0x37d88 falls through to
// the op50/51 arm at 0x37d44: retire it at 0x37d50..0x37d60, then
// EventMgr_tickEvent 0x39584 -> 0x3960c runs the opcode20 continuation.
// EventMgr_Render 0x396a8..0x396c8 does this BEFORE its skip paint gate.
for (const sourceMapId of [0, 9]) {
  test(`S05-V05 shipped map${sourceMapId} choice resumes on the next scheduled tick while rendering is skipped`, async () => {
    const h = closingChoice(0, 1, sourceMapId), c = h.c;
    // Execute the complete production renderGame, including its early skip
    // return. A render-call spy would hide the original deadlock.
    loadFunctions(c, ['renderGame']);
    const pending = [], render = c.renderGame;
    c.renderGame = (...args) => { const task = render(...args); pending.push(task); return task; };
    const owner = c.choiceOwner, id = owner.id, quest = h.session.select.questId;
    const effects = [];
    c.processEffects = rows => effects.push(...rows);
    c.pagesCache = { key: null, pages: [] };
    c.gameFrame = 100;
    h.session.drainEffects();
    h.hash();
    assert.equal(h.session.skipping, true);
    assert.equal(h.session.select.id, id, 'input must not resume inline');
    assert.equal(c.gameFrame, 100, 'input must not run MainFrame_Process');
    await c.renderGame(c.request);
    assert.equal(h.session.select.id, id, 'incidental render must not resume');
    assert.equal(c.gameFrame, 100, 'incidental render must not advance the counter');
    h.step();
    await Promise.all(pending);
    assert.equal(h.session.error, null);
    assert.equal(h.session.wait, 'yieldTo', 'the next event tick executes the shipped opcode20');
    assert.equal(h.session.yieldTo.op, 20);
    assert.equal(h.session.yieldTo.eventId, sourceMapId === 0 ? 14 : 9);
    assert.equal(h.session.select, null);
    assert.equal(h.session.skipping, true, 'resuming a choice must not clear skip');
    assert.deepEqual(effects.filter(row => row.type === 'selectResume').map(row => row.selectId), [id]);
    assert.equal(effects.some(row => row.type === 'selectResult'), false, 'quest must not be committed twice');
    assert.equal(effects.find(row => row.type === 'selectResume').questId, quest);
    assert.equal(owner.controller.snapshot().phase, 0, 'no fabricated successful paint');
    assert.equal(pending.length, 2, 'incidental and scheduled production renders both reach the skip gate');
    // MainFrame_Process 0x4e408..0x4e410: 100 -> 101. The phase-zero
    // tickMovie arm (0x37d44..0x37d60) does not call initTextBox; opcode20
    // is only pending here. Its FOLLOWING tick calls endEvent 0x395b8 ->
    // initTemp 0x38014 -> initTextBox 0x37f70, which resets at 0x360b4.
    assert.equal(c.gameFrame, 101, 'choice retirement must preserve this Process increment');
    const map = h.session.mapsById.get(900), target = h.session.yieldTo.eventId;
    // A bounded replacement event stays alive so eventReplace, not the
    // separate end-to-idle path, must account for the following reset.
    map.conditions.chunks.push({ id: target, hex: '02' });
    map.functions.chunks.push({ id: 2, hex: '0e02' });
    c.renderGame = () => {};
    h.step();
    // Approved ROP1-B252 (S09-02): the phase-0 '#' is kept across the
    // opcode-20 replacement, so the bounded delay replacement is drained
    // instead of waiting (the APK's endEvent(0) cleared the skip here).
    assert.equal(h.session.wait, null);
    assert.equal(h.session.skipping, false);
    assert.equal(c.gameFrame, 0, 'actual opcode20 replacement resets on the next event tick');
    assert.equal(effects.filter(row => row.type === 'selectResume').length, 1);
    assert.equal(effects.filter(row => row.type === 'selectResult').length, 0);
    assert.equal(effects.some(row => row.type === 'eventReplace' && row.pending !== true), true);
  });
}

test('S05-V05 the choice receipt leaves ordinary textbox retirement unchanged in every shared pack', () => {
  // Pack1 tickTextBox calls initTextBox at 0x3746c; initTextBox resets
  // MainFrame at 0x360b4. Other packs are preservation canaries only.
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const h = makeS05Host({ pack, script: '25ff070e02', strings: [{ id: 7, text: 'Body' }] });
    h.c.gameFrame = 100;
    if (pack === 1) h.session.requestDialogueAdvance(() => true);
    // Legacy packs advance immediately. Invoke their real API at the VM
    // seam so gameStep can observe the same existing retirement predicate.
    else h.session.tick = () => h.session.advanceDialogue();
    h.step();
    assert.equal(h.session.wait, 'delay', `pack${pack} proceeds to the suffix`);
    assert.equal(h.c.gameFrame, 0, `pack${pack} still resets a retired textbox`);
  }
});

test('S05-V05 a matching skip resume cannot suppress loader or event-replacement resets', () => {
  // Boundary effects are injected at the VM/host seam to isolate reset
  // precedence. This is not a claim that these events share a shipped route.
  // EventMgr_endEvent 0x38014 -> initTemp 0x37f70 -> initTextBox 0x360b4.
  for (const effect of [
    { type: 'frameBoundary', owner: 'loader', phase: 'initialized', destinationRenderOwner: 'event' },
    { type: 'eventReplace', pending: false },
  ]) {
    const h = closingChoice(0, 1, 0), finish = h.session.finishSelectResume.bind(h.session);
    h.session.finishSelectResume = id => {
      const result = finish(id);
      h.session.effects.push(effect);
      return result;
    };
    h.c.pagesCache = { key: null, pages: [] };
    h.c.gameFrame = 100;
    h.hash();
    h.step();
    assert.equal(h.session.wait, 'yieldTo');
    assert.equal(h.c.gameFrame, 0, effect.type);
  }
});

test('S05-V05 the scheduled skip resume rejects mismatched and unfinished owners', () => {
  for (const invalid of ['session', 'owner-id', 'controller-id', 'detached', 'closed', 'phase', 'unconfirmed']) {
    const h = closingChoice(0), owner = h.c.choiceOwner;
    if (invalid === 'session') owner.session = {};
    else if (invalid === 'owner-id') owner.id = 'stale';
    else if (invalid === 'controller-id') {
      const snapshot = owner.controller.snapshot();
      owner.controller = { snapshot: () => ({ ...snapshot, id: 'stale' }) };
    } else if (invalid === 'detached') owner.controller.teardown();
    else if (invalid === 'closed') owner.controller.onPaintSuccess();
    else if (invalid === 'phase') {
      const snapshot = owner.controller.snapshot();
      owner.controller = { snapshot: () => ({ ...snapshot, phase: 1 }) };
    } else h.session.select.confirmed = false;
    h.session.setSkipEvent(true);
    const before = h.session.select.id;
    h.step();
    assert.equal(h.session.wait, 'select', invalid);
    assert.equal(h.session.select.id, before, invalid);
    assert.equal(h.session.skipping, true, invalid);
    assert.equal(h.session.drainEffects().some(row => row.type === 'selectResume'), false, invalid);
  }
});

// S10-01: EventMgr_isSelectPopup 0x35534 (type==3 AND signed phase>0) returns 0
// at choice phase 0, so EventMgr_KeyPressed 0x37924 returns via 0x3792c beq
// 0x37994 and OK (isOkKey 0x51628: -5 / 0x35) reaches 0x379d0..0x379f8: with
// no live text box (B235), no Nt popup and no script delay it returns
// silently at 0x37920. EventMgr_drawSelect 0x35bec..0x35bf4 leaves phase 0
// after the last confirm paint, so the frame below is the real one-frame
// hand-over window. The port must stay silent on all four confirm keys here;
// '#' / NumpadSubtract keep arming skip (B252), phases 8..1 and the open
// choice are unchanged.
for (const sourceMapId of [0, 9]) {
  for (const extra of [
    { key: 'Enter', code: 'Enter' },
    { key: ' ', code: 'Space' },
    { key: '5', code: 'Digit5' },
    { key: '5', code: 'Numpad5' },
  ]) {
    test(`S10-01 shipped map${sourceMapId} ${extra.code} at phase0 is silent and the script resumes`, () => {
      const h = closingChoice(0, 1, sourceMapId);
      const notifications = [];
      h.c.notify = message => notifications.push(message);
      const id = h.session.select.id;
      h.press(extra);
      assert.deepEqual(notifications, [], 'no status-line notice at phase 0');
      assert.equal(h.session.skipping, false, 'input must not arm skip');
      assert.equal(h.session.wait, 'select', 'input must not advance inline');
      assert.equal(h.session.select.id, id, 'input must not resume inline');
      assert.equal(h.c.choiceOwner.controller.snapshot().phase, 0, 'keydown never paints the phase');
      h.step();
      assert.equal(h.session.select, null, 'the scheduled tick retires the choice as before');
      assert.equal(h.session.wait, 'yieldTo', 'the shipped opcode20 continuation runs');
      assert.equal(h.session.yieldTo.op, 20);
      assert.equal(h.session.yieldTo.eventId, sourceMapId === 0 ? 14 : 9);
    });
  }
}

for (const phase of [8, 5, 1]) {
  test(`S10-01 confirm at phase${phase} stays silent (unchanged)`, () => {
    const h = closingChoice(phase);
    const notifications = [];
    h.c.notify = message => notifications.push(message);
    const id = h.session.select.id;
    h.press({ key: 'Enter', code: 'Enter' });
    assert.deepEqual(notifications, []);
    assert.equal(h.session.skipping, false);
    assert.equal(h.session.wait, 'select', 'the existing paint owns final handoff');
    assert.equal(h.session.select.id, id);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase, 'keydown never advances the closing paint');
  });
}

test('S10-01 confirm at the open phase-9 choice still confirms (unchanged)', () => {
  const h = closingChoice(9);
  const notifications = [];
  h.c.notify = message => notifications.push(message);
  h.press({ key: 'Enter', code: 'Enter' });
  assert.deepEqual(notifications, []);
  assert.equal(h.session.select.confirmed, true, 'the open choice is still answered by OK');
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 8, 'confirm arms the countdown');
});

test('S10-01 NumpadSubtract still arms skip at phase0 (B252)', () => {
  const h = closingChoice(0);
  const notifications = [];
  h.c.notify = message => notifications.push(message);
  h.press({ key: '-', code: 'NumpadSubtract' });
  assert.deepEqual(notifications, []);
  assert.equal(h.session.skipping, true);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 0, 'keydown never advances the closing paint');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-credits-loader-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-credits-loader-host", async () => {
      const parse = __imp_1_parse;
// Extract actual app functions; unit paint adapters record scheduling only.
// Full RGB565 parity is independently checked by the saved native GO2 replay.

const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const linkedText = loadLinkedText(JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', __TESTS_URL), 'utf8')));
function attach(c, names) {
  vm.createContext(c);
  installHostInputState(c);
  for (const name of names) {
    const node = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
      .find(n => n?.type === 'FunctionDeclaration' && n.id.name === name);
    assert.ok(node, name);
    vm.runInContext(source.slice(node.start, node.end), c);
  }
  return c;
}
const noop = () => {};
const boundary = phase => ({ type: 'frameBoundary', owner: 'loader', phase,
  kind: 10, reason: 'gameover-credits', originMapId: null });

function resumeFixture(pack = 1) {
  const calls = [];
  let effects = [boundary('retired')];
  const snap = { mapId: null, wait: 'loader', pendingLoader: { kind: 10, reason: 'gameover-credits', originMapId: null } };
  const session = { gamePack: { id: pack }, snapshot: () => snap,
    drainEffects: () => { const value = effects; effects = []; return value; } };
  const c = attach({ session, lastSnap: null, request: 1, gameFrame: 149,
    pageIndex: 4, revealShown: 12, lastDialogueKey: 'held', lastPanelSig: 'held',
    gate: { isCurrent: token => token === 1 }, portraits: { reset: () => calls.push('portrait') },
    syncChrome: () => calls.push('chrome'), syncPlacedBank: () => calls.push('placed'),
    trackKeyFor: () => 'bgm:7', ensureTrack: () => calls.push('music'),
    dialogueKeyOf: () => null, renderGame: () => calls.push('paint'),
    paintOwner: { busy: () => false }, pauseWithBoundary: error => { throw error; },
  }, ['processEffects', 'consumeEntryEffects', 'afterCoreResume']);
  return { c, calls };
}

test('GO2 reservation preserves phase149, held surface and nonterminal presentation state', () => {
  const { c, calls } = resumeFixture();
  c.afterCoreResume();
  assert.equal(c.lastSnap.wait, 'loader');
  assert.equal(c.lastSnap.pendingLoader.kind, 10);
  assert.equal(c.gameFrame, 149); assert.equal(c.pageIndex, 4); assert.equal(c.revealShown, 12);
  assert.equal(c.lastDialogueKey, 'held'); assert.deepEqual(calls, ['chrome']);
  assert.deepEqual(c.session.drainEffects(), []);
  c.processEffects([boundary('initialized')], 1);
  assert.equal(c.gameFrame, 149, 'loader10 initialization does not call initTextBox');
  assert.deepEqual(calls, ['chrome']);
});

test('other-pack post-core refresh still resets its phase and refreshes normal owners', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const { c, calls } = resumeFixture(pack); c.afterCoreResume();
    assert.equal(c.gameFrame, 0); assert.equal(c.pageIndex, 0); assert.equal(c.revealShown, 0);
    assert.deepEqual(calls, ['portrait', 'placed', 'music', 'chrome', 'paint']);
  }
});

function creditsFixture({ pack = 1, activeLoader = false } = {}) {
  const rows = [], errors = [], storage = [], music = [], ticks = [], retries = [];
  const session = new GameSession({ mapsJson: { maps: [] }, spritesJson: { sprites: [] }, imageDimensions: {} });
  session.fireYieldAction({ op: 18, id: 2 }); session.drainEffects(); session.resolveGameOver();
  if (!activeLoader && session.wait === 'loader') session.tick();
  const tick = session.tick.bind(session);
  session.tick = (...args) => { ticks.push(c.now); return tick(...args); };
  const c = attach({ session, lastSnap: session.snapshot(), request: 1, screen: 'game', appHidden: false,
    paused: false, halt: false, gameFrame: 149, gameTickMs: 55, lastTick: 108195,
    lastPlaytimeTick: 108195, lastMenuTick: 108195, playtimeMs: 1234, now: 108195,
    pendingNativeTitleReturn: null, terminalGo: null, terminalCredits: null, terminalOccurrence: 0,
    terminalSessionToken: 0, terminalSessionRef: null, terminalInternalCompleting: false,
    GAME_PACK: { id: pack }, nativePack1: pack === 1, Date: { now: () => c.now },
    // Approved ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock.
    gameTouchClock: () => c.now, INSPECT: false, gate: { isCurrent: token => token === 1 },
    renderer: { font: { drawGlyph() {} } }, linkedText, getLinkedText, createNativeCredits, creditsPlan,
    paintCreditsPlan: noop, createTerminalReceipt: value => value, pushTerminalReceipt: noop,
    stageAndCommitTerminalPlan: (_renderer, _assets, plan, _paint, current) => {
      assert.equal(current(), true); rows.push({ frame: c.gameFrame, revision: plan.revision }); return c.paintResult;
    }, paintResult: 'painted',
    localStorage: {}, recordHappyEndClear: (_store, ms) => storage.push(ms), ensureTrack: name => music.push(name),
    requestAnimationFrame: noop, processNativeTitleReturn: () => false,
    syncChrome: noop, notify: message => errors.push(message),
    menuFromGame: () => { throw new Error('Unexpected credits completion'); },
    portraits: { reset: () => { throw new Error('Unexpected textbox reset'); } },
    pageIndex: 4, revealShown: 12, lastDialogueKey: 'held', lastPanelSig: 'held',
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; },
  }, ['createPaintOwner', 'terminalNoteSessionRef', 'destroyTerminalGo', 'destroyTerminalCredits',
    'ensureCreditsOwner', 'stepCreditsOwner', 'retryCreditsOwner', 'drainCreditsCompletion',
    'nextTickAnchor', 'processEffects', 'consumeEntryEffects', 'frameLoop']);
  c.paintOwner = c.createPaintOwner();
  // Non-Pack1 counter policy is a host unit isolation, not native evidence.
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  if (!activeLoader) {
    session.drainEffects();
    const owner = c.ensureCreditsOwner(); assert.ok(owner?.ready);
    owner.lastTick = 108195;
  }
  return { c, session, rows, errors, storage, music, ticks, retries,
    frame(now) { c.now = now; c.frameLoop(now); } };
}

test('actual VM loader10 waits55ms, first credits is phase150, duplicate RAF does not step, next is151', () => {
  const h = creditsFixture({ activeLoader: true }), { c, session } = h;
  assert.equal(session.wait, 'loader'); assert.equal(session.pendingLoader.kind, 10);
  h.frame(108240); // timerLoop0x69220: equality at deadline-10 still waits.
  assert.equal(session.wait, 'loader'); assert.equal(c.gameFrame, 149);
  assert.equal(h.ticks.length, 0); assert.equal(h.storage.length, 0); assert.equal(h.rows.length, 0);
  h.frame(108250);
  assert.equal(session.wait, 'credits'); assert.equal(session.pendingLoader, null);
  assert.equal(c.gameFrame, 150); assert.equal(c.terminalCredits.controller.state.counter, 1);
  assert.equal(h.ticks.length, 1); assert.equal(h.storage.length, 0); assert.equal(h.rows.length, 1);
  h.frame(108250);
  assert.equal(c.gameFrame, 150); assert.equal(h.ticks.length, 1); assert.equal(h.rows.length, 1);
  h.frame(108305);
  assert.equal(c.gameFrame, 151); assert.equal(c.terminalCredits.controller.state.counter, 2);
  assert.equal(h.ticks.length, 1); assert.equal(h.storage.length, 0); assert.equal(h.rows.length, 2);
  assert.deepEqual(h.errors, [], 'S06-V04: pack 1 announces nothing on credits start');
});

test('credits effect keeps its status sentence in pack 2 only', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const { c, errors } = creditsFixture({ pack });
    c.processEffects([{ type: 'credits', mapId: 33, gameOverId: 2 }], 1);
    assert.deepEqual(errors, ['엔딩 크레딧을 표시합니다.'], `pack ${pack} still announces credits`);
  }
});

test('busy paint owner defers loader10 without consuming the session or increasing phase', () => {
  const h = creditsFixture({ activeLoader: true });
  h.c.paintOwner.begin(1); h.frame(108250);
  assert.equal(h.session.wait, 'loader'); assert.equal(h.c.gameFrame, 149); assert.equal(h.ticks.length, 0);
  h.c.paintOwner.finish(1); h.frame(108305);
  assert.equal(h.session.wait, 'credits'); assert.equal(h.c.gameFrame, 150); assert.equal(h.ticks.length, 1);
});

test('credits preflight, early RAF and stale session do not count a scheduled MainFrame', () => {
  const { c, rows } = creditsFixture(), owner = c.terminalCredits;
  owner.ready = false; c.stepCreditsOwner(108250); assert.equal(c.gameFrame, 149);
  owner.ready = true; c.stepCreditsOwner(108249); assert.equal(c.gameFrame, 149);
  const live = c.session; c.session = {}; c.stepCreditsOwner(108250); assert.equal(c.gameFrame, 149);
  c.session = live; c.stepCreditsOwner(108250); assert.equal(c.gameFrame, 150); assert.equal(rows.length, 1);
});

test('failed staged paint counts its due tick once; real retained retry never advances controller or phase', () => {
  const { c, rows } = creditsFixture(), owner = c.terminalCredits;
  c.paintResult = 'failed'; c.stepCreditsOwner(108250);
  assert.equal(c.gameFrame, 150); assert.equal(owner.controller.state.counter, 1); assert.equal(owner.failed, true);
  c.paintResult = 'painted'; c.stepCreditsOwner(108305);
  assert.equal(c.gameFrame, 150); assert.equal(owner.controller.state.counter, 1); assert.equal(owner.failed, false);
  assert.equal(rows.length, 2); assert.equal(owner.paintSerial, 1);
  c.stepCreditsOwner(108360);
  assert.equal(c.gameFrame, 151); assert.equal(owner.controller.state.counter, 2); assert.equal(owner.paintSerial, 2);
});

test('credits MainFrame wraps1000 to1001 to0, while other packs keep their previous phase policy', () => {
  const { c } = creditsFixture(); c.gameFrame = 1000;
  c.stepCreditsOwner(108250); assert.equal(c.gameFrame, 1001);
  c.stepCreditsOwner(108305); assert.equal(c.gameFrame, 0);
  for (const pack of [2, 3, 4, 5, 6]) {
    const other = creditsFixture({ pack }); other.c.stepCreditsOwner(108250);
    assert.equal(other.c.gameFrame, 149); assert.equal(other.c.terminalCredits.controller.state.counter, 1);
  }
});

test('exact loader10 owns generic input and session replacement only for the current Pack1 identity', () => {
  function fixture() {
    const session = new GameSession({ mapsJson: { maps: [] }, spritesJson: { sprites: [] }, imageDimensions: {} });
    session.fireYieldAction({ op: 18, id: 2 }); session.resolveGameOver();
    return attach({ session, lastSnap: session.snapshot(), screen: 'game', halt: false,
      terminalGo: null, terminalCredits: null, nativeTitleReturnOwnsInput: () => false,
    }, ['terminalOwnsCanvas', 'hasTypedTerminalPending', 'terminalBlocksSessionReplacement', 'runAction']);
  }
  const c = fixture();
  assert.equal(c.session.wait, 'loader'); assert.equal(c.terminalOwnsCanvas(), false);
  assert.equal(c.hasTypedTerminalPending(), true);
  assert.equal(c.terminalBlocksSessionReplacement(), true);
  let admitted = 0; c.runAction('inspect', () => admitted++); assert.equal(admitted, 0);
  // Read-only snapshot and live pending identity must agree. These explicit
  // corrupt/stale unit fixtures never stand in for the native replay.
  const invalid = [
    x => { x.screen = 'title'; }, x => { x.halt = { message: 'halt' }; },
    x => { x.session.gamePack = { ...x.session.gamePack, id: 2 }; },
    x => { x.session.wait = null; }, x => { x.lastSnap.wait = null; },
    x => { x.session.pendingLoader = null; }, x => { x.lastSnap.pendingLoader = null; },
    x => { x.session.pendingLoader.kind = 7; }, x => { x.lastSnap.pendingLoader.kind = 8; },
    x => { x.session.pendingLoader.reason = 'event-map'; }, x => { x.lastSnap.pendingLoader.reason = 'event-map'; },
    x => { x.session.pendingLoader.gameOverId = 1; }, x => { x.lastSnap.pendingLoader.gameOverId = 3; },
    x => { x.session.pendingLoader.originMapId = 21; }, x => { x.lastSnap.pendingLoader.originMapId = 21; },
    x => { x.lastSnap.mapId = 21; },
  ];
  for (const change of invalid) {
    const other = fixture(); change(other);
    assert.equal(other.hasTypedTerminalPending(), false, change.toString());
    assert.equal(other.terminalBlocksSessionReplacement(), false, change.toString());
  }
});

// Native LoadFrame_Process 0x4d724 -> 0x4d800 -> GameOver_StepLoad 0x3e1b8:
// 0x3e250 mov r0, #7; 0x3e254 bl SM_loadBgSoundClip; 0x3e258 mov r0, #1; 0x3e260 b SM_PlayBg.
// DEX AudioBridge.playMusic prepares and starts the player before returning;
// the first roll frame (y397) appears only after BG07 preparation completes.
test('S16-01 credits preflight and first paint await the BG07 native frame load barrier', async () => {
  let audioResolve;
  const audioPending = new Promise(resolve => { audioResolve = resolve; });
  const h = creditsFixture({ activeLoader: true });
  h.c.nativeFrameLoadBarrier = () => audioPending;
  h.c.awaitNativeFrameLoad = () => audioPending;

  h.frame(108250);
  // Before BG07 audio completes preparation, credits owner is not ready and no frame is painted
  assert.equal(h.c.terminalCredits?.ready, false, 'credits preflight stays pending while audio barrier loads');
  assert.equal(h.rows.length, 0, 'first credits roll frame does not paint before audio is ready');

  // Once audio preparation finishes, preflight settles and commits the first frame (y397)
  audioResolve();
  await h.c.terminalCredits.preflight;
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(h.c.terminalCredits.ready, true);
  assert.equal(h.rows.length, 1);
  assert.equal(h.c.terminalCredits.controller.state.counter, 1);
  assert.equal(h.c.gameFrame, 150);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-gameover-menu-loader.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-gameover-menu-loader", async () => {
// GO3 loader5 scheduling regression. Actual VM/controller/app functions with
// doubled I/O/paint adapters; NOT a new APK replay or RGB565 parity claim.
// Native evidence: gameover-host-boundary-master-5e534f8-20261003/native.json,
// SHA15ffb908...: tick156 Render reserves5/holds pixels;157 Process installs
// MenuFrame;157 Render paints animation0/post1 and keeps MainFrame157.

const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const loader = originMapId => ({ kind: 5, reason: 'gameover-menu', originMapId, gameOverId: 3 });
function sessionFixture(pack = 1) {
  const context = { mapsJson: { maps: [{ id: 109, imageId: 0, musicId: 0,
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] },
    sprites: [], doors: [], zones: [] }] }, spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 240, h: 206 } } };
  const session = new GameSession(context);
  session.loadMap(109);
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.fireYieldAction({ op: 18, id: 3 }); session.drainEffects();
  assert.equal(session.wait, 'gameover');
  return { session, context };
}

test('GO3 final Render reserves5 without changing map, banks/profile, or requesting a menu paint', () => {
  const { session: s } = sessionFixture();
  s.game.itemSlots = [42]; s.game.useData = [42, 0, 0]; s.game.clearCount = 1;
  s.profile.endings = [2, 4, 0]; s.profile.options = [4, 1, 0, 2, 0];
  s.alpha = 91;
  const game = s.game, profile = s.exportProfile(), camera = { ...s.camera };
  const result = s.resolveGameOver();
  assert.equal(result.mapId, 109); assert.equal(result.wait, 'loader');
  assert.deepEqual(result.pendingLoader, loader(109)); assert.equal(result.pendingRequest, null);
  assert.equal(s.game, game); assert.deepEqual(s.game.itemSlots, [42]);
  assert.deepEqual(s.game.useData, [42, 0, 0]); assert.equal(s.game.clearCount, 1);
  assert.deepEqual(s.exportProfile(), profile); assert.deepEqual(s.camera, camera); assert.equal(s.alpha, 91);
  assert.deepEqual(s.drainEffects(), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader(109) }]);
  const held = s.serialize();
  s.tickNormal(); s.tickSkipping(); s.didRender(); s.setSkipEvent(true);
  assert.deepEqual(s.serialize(), held); assert.deepEqual(s.drainEffects(), []);
  assert.throws(() => s.resolveGameOver(), /not waiting/);
  assert.throws(() => s.returnToMenu(), /pending loader/);
  s.tick();
  assert.equal(s.mapId, null); assert.equal(s.wait, null); assert.equal(s.pendingLoader, null);
  assert.equal(s.game, game); assert.deepEqual(s.exportProfile(), profile);
  assert.deepEqual(s.game.itemSlots, [42]); assert.deepEqual(s.game.useData, [42, 0, 0]);
  assert.deepEqual(s.drainEffects(), [
    { type: 'frameBoundary', owner: 'loader', phase: 'initialized', ...loader(109),
      destinationRenderOwner: 'main', dialogueReadyAtRenderStart: false },
    { type: 'menu', mapId: null, gameOverId: 3 },
  ]);
  s.tick(); assert.deepEqual(s.drainEffects(), []);
});

test('GO3 loader debug roundtrip and public mapless component keep the same deferred boundary', () => {
  const { session: s, context } = sessionFixture();
  s.resolveGameOver(); s.drainEffects();
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  const saved = s.serialize(), restored = GameSession.deserialize(saved, context);
  assert.deepEqual(restored.serialize(), saved); restored.tick(); assert.equal(restored.mapId, null);
  assert.equal(s.mapId, 109);
  const empty = new GameSession({ mapsJson: { maps: [] }, spritesJson: { sprites: [] } });
  empty.fireYieldAction({ op: 18, id: 3 }); empty.drainEffects(); empty.resolveGameOver();
  assert.deepEqual(empty.pendingLoader, loader(null)); empty.tick(); assert.equal(empty.wait, null);
});

for (const [label, change] of [
  ['wrong kind', p => p.pendingLoader.kind = 10],
  ['wrong reason', p => p.pendingLoader.reason = 'gameover-credits'],
  ['wrong GO', p => p.pendingLoader.gameOverId = 2],
  ['wrong origin', p => p.pendingLoader.originMapId = 0],
  ['extra target', p => p.pendingLoader.targetMapId = 109],
  ['stale pending', p => p.pendingRequest = { type: 'gameover', id: 3 }],
  ['skip', p => p.skipping = true],
]) test(`GO3 loader rejects ${label}`, () => {
  const { session: s, context } = sessionFixture(); s.resolveGameOver();
  const payload = s.serialize(); change(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

for (const pack of [2, 3, 4, 5, 6]) test(`pack${pack} GO3 still resolves immediately without a loader`, () => {
  if (pack === 2) {
    // Phase 2B decoupling: Pack 2 owns its canonical RoP2GameSession (which
    // exposes pendingLoader in snapshot()); Pack 1 GameSession is Pack-1-only.
    const rop2 = new RoP2GameSession({
      mapsJson: { maps: [{ id: 109, imageId: 0, musicId: 0,
        conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] },
        sprites: [], doors: [], zones: [] }] },
      spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
      gamePack: registry.ROP2_PACK,
    });
    rop2.loadMap(109);
    rop2.drainEffects();
    rop2.returnToMenu(3);
    assert.equal(rop2.mapId, null);
    assert.equal(rop2.wait, null);
    assert.equal(rop2.snapshot().pendingLoader, null);
    assert.deepEqual(rop2.drainEffects(), [{ type: 'menu', mapId: null, gameOverId: 3 }]);
  }
  const { session: s } = sessionFixture(pack); s.resolveGameOver();
  assert.equal(s.mapId, null); assert.equal(s.wait, null);
  assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false);
  assert.deepEqual(s.drainEffects(), [{ type: 'menu', mapId: null, gameOverId: 3 }]);
});

async function hostFixture() {
  const { session } = sessionFixture();
  session.profile.endings = [2, 4, 0];
  const logs = { game: [], title: [], splash: [], effects: [], releases: [], music: [], errors: [], notices: [], writes: [] };
  let scheduled;
  const c = {
    GAME_PACK: { id: 1 }, Date: { now: () => c.now }, session, lastSnap: session.snapshot(), request: 7, screen: 'game',
    gameFrame: 0, gameTickMs: 55, lastTick: 100000, now: 100000,
    lastPlaytimeTick: 100000, lastMenuTick: 100000, playtimeMs: 1234,
    titleFrame: 0, TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50, MENU_CADENCE_MS: 50,
    halt: null, paused: false, appHidden: false, mg: null, INSPECT: false,
    pendingNativeTitleReturn: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    pendingActions: [], menuRepaintWanted: null, quickSaveState: null, quickSaveGen: 0,
    terminalGo: null, terminalCredits: null, terminalOccurrence: 0,
    terminalSessionToken: 0, terminalSessionRef: null, terminalInternalCompleting: false,
    nativeMenu: createNativeMenu(), secondary: null, MENU_ACTION_ALLOW: new Set(),
    minimapController: { isOpen: () => false, forceClose: noop },
    terminalReceiptLog: [],
    gate: { issue: () => c.request + 1, isCurrent: token => token === c.request },
    createNativeGameOver, createNativeTitleMenu,
    sprites: new Map([['s/REC0', { parsed: {} }]]),
    renderer: { invalidate: noop, present: noop }, resolveGameOverAssets: async () => ({}),
    // Only drawing/asset I/O is doubled. Scheduling and completion are real.
    gameOverPlan: display => ({ ...display }), paintGameOverPlan: noop,
    stageAndCommitTerminalPlan: (_r, _a, plan, _paint, current) => {
      assert.equal(current(), true);
      logs.game.push({ clock: c.now, frame: c.gameFrame, revision: plan.revision });
      return 'painted';
    },
    createTerminalReceipt: value => value, pushTerminalReceipt: value => c.terminalReceiptLog.push(value),
    retryGameOverOwner: () => { throw new Error('Unexpected retry'); },
    titleMenu: null, titleMount: null, titleMountSig: null, titleLayer: null,
    titlePaintBusy: false, titlePaintWanted: false, rankingOverlay: null, exitOverlay: null,
    titleCheckpoint: null, pendingFreshCommit: null, deletedCheckpointPreview: null,
    retainedNativeUseData: null, lastPanelSig: 'old', lastPlacedMapId: 109,
    lastDialogueKey: 'old', pageIndex: 4, revealShown: 12,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    titleBtn: {}, startBtn: {}, nextBtn: {}, pauseBtn: {}, liveEl: {},
    catalogs: {}, linkedText: {}, localStorage: { setItem: (...args) => logs.writes.push(args) }, fingerprint: 'fixture',
    chooseTitleCheckpoint: () => null, currentProfileSafe: () => session.exportProfile().endings,
    nativeUseDataForSession: () => [...session.game.useData],
    detachChoiceOwner: () => logs.releases.push('choice'),
    portraits: { reset: () => logs.releases.push('portraits') },
    placedSprites: { reset: () => logs.releases.push('placed') },
    stopTimer: () => logs.releases.push('timer'), destroyMinigame: () => logs.releases.push('minigame'),
    closeSecondary: noop, clearMenuDrafts: noop, ensureNativeMenuLayer: () => null, ensureTitleLayer: () => null,
    syncChrome: noop, syncTitleLayer: noop, refreshTitleMount: noop, syncTitleDestinationMusic: noop,
    hideFrameError: noop, ensureTrack: (...args) => logs.music.push(args),
    resolveTitleArt: () => ({}),
    buildTitleMenuPlan: state => ({ owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [] }),
    prepareAndPaintMenu: async (_r, _a, plan) => {
      if (c.rejectTitlePaint) throw new Error('title paint rejected');
      logs.title.push({ clock: c.now, frame: c.gameFrame, view: plan.view, anim: plan.anim }); return 'painted';
    },
    drawTitle: async () => logs.splash.push(c.now),
    requestAnimationFrame: fn => { scheduled = fn; return 1; },
    notify: message => logs.notices.push(message),
    reportError: error => logs.errors.push(error),
    pauseWithBoundary: error => { logs.errors.push(error); c.halt = error; },
    quickSaveOwnsInput: () => false, OpeningHaltError: class extends Error {}, GameHaltError: class extends Error {},
    // Fresh Pack1 run: no inherited playtime pause byte or checkpoint receipt.
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
  };
  vm.createContext(c);
  installHostInputState(c);
  vm.runInContext(extractHostFunctions(source, [
    'createPaintOwner', 'terminalNoteSessionRef', 'destroyTerminalGo', 'destroyTerminalCredits',
    'terminalOwnsCanvas', 'hasTypedTerminalPending', 'ensureGameOverOwner', 'stepGameOverOwner', 'drainGameOverCompletion',
    'confirmGameOver', 'runAction', 'afterCoreResume', 'consumeEntryEffects', 'processEffects',
    'nextTickAnchor', 'gameTouchClock', 'frameLoop', 'renderGame', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
    'backToTitle', 'buildTitleMenu', 'closeTitleMenuSilent', 'closeNativeMenuSilent',
    'requestTitlePaint', 'paintTitleMenuOverlay', 'nativeTitleContinueOwnsInput', 'processNativeTitleContinue',
    'nativeTitleDismissOwnsInput', 'processNativeTitleDismiss',
  ]).source, c);
  c.paintOwner = c.createPaintOwner();
  // Real renderGame admission starts preflight and binds the GO tick anchor.
  await c.renderGame(c.request); await c.terminalGo.preflight;
  assert.equal(c.terminalGo.ready, true); assert.equal(c.terminalGo.lastTick, 100000);
  const tick = session.tick.bind(session);
  session.tick = () => { logs.effects.push({ type: 'Process', clock: c.now }); return tick(); };
  c.requestAnimationFrame(c.frameLoop);
  return { c, session, logs,
    async frame(now, allowError = false) {
      c.now = now; assert.equal(typeof scheduled, 'function');
      const fn = scheduled; scheduled = null; fn(now); await settle();
      if (!allowError) assert.deepEqual(logs.errors, []);
      assert.deepEqual(logs.notices.filter(value => value !== '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.'), []);
    },
  };
}

async function completeGo3(h) {
  for (let step = 1; step <= 155; step++) await h.frame(100000 + step * 55);
  assert.equal(h.c.gameFrame, 155); assert.equal(h.c.terminalGo.controller.state.nativeState, 9);
  assert.equal(h.c.terminalGo.controller.state.counter, 17); assert.equal(h.c.terminalGo.controller.state.alpha, -6);
  const paints = h.logs.game.length; assert.equal(paints, 151);
  await h.frame(108580);
  assert.equal(h.logs.game.length, paints, 'completion Render must not repaint');
  assert.equal(h.c.gameFrame, 156); assert.equal(h.c.screen, 'game'); assert.equal(h.c.session, h.session);
  assert.equal(h.c.terminalGo, null); assert.equal(h.c.lastSnap.wait, 'loader');
  assert.deepEqual(plain(h.c.lastSnap.pendingLoader), loader(109));
  assert.equal(h.c.hasTypedTerminalPending(), true);
  assert.deepEqual(h.logs.effects, []); assert.deepEqual(h.logs.title, []); assert.deepEqual(h.logs.splash, []);
  assert.deepEqual(h.logs.releases, []); assert.deepEqual(h.logs.music, []); assert.deepEqual(h.logs.writes, []);
}

test('actual GO3 completion/drain/frameLoop/backToTitle paints main once on157, never on156', async () => {
  const h = await hostFixture(); await completeGo3(h);
  const { c, session, logs } = h, profile = session.exportProfile();
  const held = session.serialize(); let generic = 0;
  c.runAction('inspect', () => { generic++; });
  await c.renderGame(c.request);
  assert.equal(generic, 0); assert.deepEqual(session.serialize(), held);
  await h.frame(108580); await h.frame(108634);
  assert.equal(c.gameFrame, 156); assert.deepEqual(logs.title, []); assert.deepEqual(logs.effects, []);
  await h.frame(108635);
  assert.equal(c.screen, 'title'); assert.equal(c.session, null); assert.equal(c.gameFrame, 157);
  assert.equal(c.titleMenu.state.view, 'main'); assert.equal(c.titleMenu.state.anim, 1);
  assert.deepEqual(logs.title, [{ clock: 108635, frame: 157, view: 'main', anim: 0 }]);
  assert.deepEqual(logs.effects, [{ type: 'Process', clock: 108635 }]);
  assert.deepEqual(logs.splash, []); assert.deepEqual(logs.writes, []);
  assert.deepEqual(session.exportProfile(), profile); // GO3 retains the running native playtime clock (d05998cf): 157 Processes x 55ms accrue before backToTitle (ROP1-B70/B83).
  assert.equal(c.playtimeMs, 1234 + 157 * 55);
  await h.frame(108635); assert.equal(logs.title.length, 1);
  await h.frame(108690); assert.equal(c.gameFrame, 158); assert.equal(c.titleMenu.state.anim, 2);
  assert.deepEqual(logs.title[1], { clock: 108690, frame: 158, view: 'main', anim: 1 });
});

test('GO3 loader5 pauses on busy/paused/hidden frames and consumes only the live session', async () => {
  const h = await hostFixture(); await completeGo3(h);
  h.c.paintOwner.begin(h.c.request); await h.frame(108635);
  assert.equal(h.c.gameFrame, 156); assert.deepEqual(h.logs.effects, []);
  h.c.paintOwner.finish(h.c.request); h.c.paused = true; await h.frame(108690);
  assert.equal(h.c.gameFrame, 156); h.c.paused = false;
  h.c.appHidden = true; await h.frame(108745);
  assert.equal(h.c.gameFrame, 156); h.c.appHidden = false;
  await h.frame(108799); assert.equal(h.c.gameFrame, 157); assert.equal(h.c.screen, 'title');
  assert.equal(h.logs.title.length, 1); assert.equal(h.logs.effects.length, 1);
});

test('GO3 loader5 invalid payload reports a boundary failure instead of painting a title', async () => {
  const h = await hostFixture(); await completeGo3(h);
  h.session.pendingLoader.gameOverId = 2;
  await h.frame(108635, true);
  assert.equal(h.logs.errors.length, 1); assert.match(h.logs.errors[0].message, /invalid gameover menu loader/);
  assert.equal(h.c.screen, 'game'); assert.deepEqual(h.logs.title, []); assert.deepEqual(h.logs.splash, []);
});

test('missing real backToTitle cannot be swallowed into successful GO3 completion', async () => {
  const h = await hostFixture(); await completeGo3(h);
  vm.runInContext('backToTitle = undefined', h.c);
  await h.frame(108635, true);
  assert.equal(h.logs.errors.length, 1); assert.match(h.logs.errors[0].message, /backToTitle/);
  assert.notEqual(h.c.screen, 'title'); assert.deepEqual(h.logs.title, []);
});

test('ROP1-B67 loader5 title install restores the menu timer period', async () => {
  const h = await hostFixture();
  h.c.renderer.present = noop; // keep the pre-existing fixture gap out of this assertion
  await completeGo3(h);
  assert.equal(h.c.frameLoop.nativeTimer.period, 55, 'room period before the loader5 Process');
  await h.frame(108635);
  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.frameLoop.nativeTimer.period, 50, 'approved MenuFrame entry installs its own rate');
  await h.frame(108684); assert.equal(h.c.gameFrame, 157, 'Approved ROP1-B133 (S21-V01): waits through deadline-1');
  await h.frame(108685); assert.equal(h.c.gameFrame, 158, 'the restored 50ms period owns the next title Process');
});

test('GO3 first menu paint rejection is reported and cannot advance the label sprite', async () => {
  const h = await hostFixture(); await completeGo3(h); h.c.rejectTitlePaint = true;
  await h.frame(108635, true);
  assert.equal(h.logs.errors.length, 1); assert.match(h.logs.errors[0].message, /title paint rejected/);
  assert.equal(h.c.titleMenu.state.anim, 0); assert.deepEqual(h.logs.title, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-idle-escape-notebook.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-idle-escape-notebook", async () => {
      const parse = __imp_0_parse;
/** CI-01: Pack-1 room-idle Escape/CLR opens notebook tab 0 like the original.
 *
 * Native GameFrame_KeyProcess case 0 (key -16) @0x3d7cc arms 0x3d8f4:
 * TimerPause(1), PlaytimePause(1), then GMenuFrame_OnMsgGameMenu with tab 0
 * and NO arming check, so an armed use tuple survives. Executes the real
 * `escapeArming` source (espree-extracted from `src/app.js`, same sandbox
 * technique as escape-queue-race.test.js) against real idle GameSessions.
 *
 * Pack-1 idle Escape with no transfer draft must take the queued menu path
 * (openNativeMenu(0)); the draft keeps nested-cancel priority; busy rooms
 * refuse; packs 2..6 keep the queued disarm path byte-for-byte.
 */

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`drive: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

function freshIdleSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  return session;
}

function plainIdleSession() {
  const session = freshIdleSession();
  // Approved ROP1-B129: fresh session starts at [-1, -1, -1]; clearUse keeps it empty.
  clearUse(session);
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
  return session;
}

function coldIdleSession() {
  const session = freshIdleSession();
  // Approved ROP1-B129: fresh session starts at [-1, -1, -1].
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
  return session;
}

function zeroArmedSession() {
  const session = plainIdleSession();
  insertItem(session.game, 0);
  session.selectUseSlot(0);
  session.selectUseChar(0);
  assert.deepEqual(session.snapshot().useData, [0, 0, 0]);
  return session;
}

function retainedSession() {
  const session = plainIdleSession();
  insertItem(session.game, 42);
  insertItem(session.game, 43);
  session.selectUseSlot(1);
  session.selectUseChar(0);
  assert.deepEqual(session.snapshot().useData, [43, 1, 0]);
  return session;
}

/** Present a real session as pack 2 to the extracted host code only: the
 * pack gate reads { id: 2 } while every method stays bound to the real
 * pack-1 session, so VM internals behave exactly as constructed. */
function asPack2(session) {
  return new Proxy(session, {
    get(target, prop) {
      if (prop === 'gamePack') return { id: 2 };
      const value = Reflect.get(target, prop);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

function extractedEscapeFunctions() {
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const names = new Set([
    'hasRetainedUseTuple',
    'escapeCancelDecision',
    'escapeArming',
    'cancelTransfer',
    'runAction',
  ]);
  const parts = [];
  for (const node of ast.body) {
    if (node.type === 'FunctionDeclaration' && names.has(node.id.name)) {
      parts.push(source.slice(...node.range));
    } else if (
      node.type === 'ExportNamedDeclaration'
      && node.declaration?.type === 'FunctionDeclaration'
      && names.has(node.declaration.id.name)
    ) {
      parts.push(source.slice(...node.declaration.range));
    }
  }
  assert.equal(parts.length, 5, `expected 5 extracted functions, got ${parts.length}`);
  return parts.join('\n');
}

const functions = extractedEscapeFunctions();

function sandbox(session, { paintBusy = false } = {}) {
  const calls = [];
  let busy = paintBusy;
  const ctx = {
    screen: 'game',
    session,
    halt: null,
    mg: null,
    paused: false,
    transferDraft: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    lastPanelSig: 'old',
    lastSnap: null,
    request: 7,
    pendingActions: [],
    paintOwner: { busy: () => busy },
    minimapController: { isOpen: () => false },
    // Terminal/quicksave/title-return owners stay shut for every case here.
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    quickSaveOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false,
    // Notebook ownership read by the extracted runAction/cancelTransfer:
    // the menu stays shut for every escape case here.
    nativeMenu: { isOpen: () => false, snapshot: () => ({ epoch: 0, rev: 0 }) },
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    isRoomIdle,
    clearUse,
    GameHaltError,
    notify: (message) => calls.push(['notify', message]),
    syncChrome: () => calls.push(['sync']),
    pauseWithBoundary: () => calls.push(['boundary']),
    unlockAudio: () => calls.push(['audio']),
    // Spread into the host realm: literals built inside the vm context
    // carry its Object prototype and fail deepStrictEqual otherwise.
    openNativeMenu: (tab, opts) => { calls.push(['menu', tab, { ...opts }]); return true; },
    setBusy: (value) => { busy = value; },
  };
  vm.createContext(ctx);
  installHostInputState(ctx);
  vm.runInContext(functions, ctx);
  return {
    ctx,
    calls,
    setBusy: ctx.setBusy,
    drain: () => {
      const queued = ctx.pendingActions.splice(0);
      for (const action of queued) action.thunk(7);
      return queued.length;
    },
  };
}

function menuCalls(calls) {
  return calls.filter(([kind]) => kind === 'menu');
}

test('pack-1 idle Escape with nothing armed opens notebook tab 0 (Approved ROP1-B129 cold session)', () => {
  const session = coldIdleSession();
  const seam = sandbox(session);
  vm.runInContext('escapeArming()', seam.ctx);
  assert.deepEqual(menuCalls(seam.calls), [['menu', 0, { keyboard: true }]]);
  assert.equal(seam.ctx.pendingActions.length, 0, 'menu path queues no disarm action');
  assert.ok(!seam.calls.some(([kind]) => kind === 'notify'), 'no toast on the menu path');
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1], 'empty tuple untouched');
});

test('pack-1 idle Escape with a non-empty tuple opens the menu and preserves it', () => {
  const cases = [
    ['armed', retainedSession, [43, 1, 0]],
    ['zero-armed', zeroArmedSession, [0, 0, 0]],
  ];
  for (const [label, makeSession, tuple] of cases) {
    for (const hostArmed of [null, 1]) {
      const session = makeSession();
      const seam = sandbox(session);
      seam.ctx.armedUseSlot = hostArmed;
      vm.runInContext('escapeArming()', seam.ctx);
      assert.deepEqual(menuCalls(seam.calls), [['menu', 0, { keyboard: true }]], label);
      assert.deepEqual(session.snapshot().useData, tuple, `${label}: VM tuple preserved`);
      assert.equal(seam.ctx.armedUseSlot, hostArmed, `${label}: host armed slot preserved`);
      assert.ok(!seam.calls.some(([kind, message]) => kind === 'notify' && message === '선택을 해제했습니다.'), label);
    }
  }
});

test('pack-1 Escape while a transfer draft is open cancels the draft only', () => {
  const session = retainedSession();
  const seam = sandbox(session);
  seam.ctx.transferDraft = { slot: 0 };
  vm.runInContext('escapeArming()', seam.ctx);
  assert.deepEqual(menuCalls(seam.calls), [], 'draft owns the key: no menu');
  assert.deepEqual(seam.ctx.transferDraft, null, 'owning chooser cancelled');
  // S06-sweep extra: CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4 cancel shows
  // no text, so pack 1 posts no port-only sentence (the menu-path cancel
  // was silenced by S12-02 at 12950); packs 2-6 keep it (see the
  // asPack2 seam tests).
  assert.ok(!seam.calls.some(([kind]) => kind === 'notify'), 'pack-1 draft cancel announces nothing');
  assert.deepEqual(session.snapshot().useData, [43, 1, 0], 'draft cancel keeps tuple');
});

test('pack-1 Escape while the room is busy opens no menu and clears nothing', () => {
  const session = plainIdleSession();
  const seam = sandbox(session);
  const liveSnapshot = session.snapshot.bind(session);
  session.snapshot = () => ({ ...liveSnapshot(), wait: 'dialogue' });
  try {
    vm.runInContext('escapeArming()', seam.ctx);
  } finally {
    session.snapshot = liveSnapshot;
  }
  assert.deepEqual(menuCalls(seam.calls), [], 'busy room: no menu');
  assert.equal(seam.ctx.pendingActions.length, 0, 'busy room: nothing queued');
  assert.deepEqual(seam.calls, [], 'busy room: no handler at all');
});

test('packs 2..6 keep the queued disarm path', () => {
  const session = retainedSession();
  const seam = sandbox(asPack2(session), { paintBusy: true });
  vm.runInContext('escapeArming()', seam.ctx);
  assert.deepEqual(menuCalls(seam.calls), [], 'older packs never take the menu path');
  assert.equal(seam.ctx.pendingActions.length, 1, 'disarm still queues during paint');
  seam.setBusy(false);
  assert.equal(seam.drain(), 1);
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1], 'queued disarm still clears');
  assert.ok(seam.calls.some(([kind, message]) => kind === 'notify' && message === '선택을 해제했습니다.'));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-keyup-release-admission.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-keyup-release-admission", async () => {
// Actual host keyup route against the APK keyboard bridge.
// MainActivity.dispatchKeyEvent (v6 classes.dex code_off 0x3d574,
// pc0x11..0x19 = 0x3d5a6..0x3d5b4) maps every key with toWipiKey (0x3d634)
// and queues ACTION_UP as event 3 (pc0x20..0x2f = 0x3d5c4..0x3d5e2) with no
// modifier, meta-state or focus test; only toWipiKey 0 and a null gameSurface
// fall back to super. The guest GameFrame_KeyReleased (0x3cfe4) then clears
// the shared key slot unconditionally: 0x3d00c..0x3d018 clears the hold flag,
// 0x3d020..0x3d024 zeroes _lMouseCTime and 0x3d038..0x3d048 stores -9999 into
// _iKeyCode (0x3d050..0x3d064 does the same after the motion==2 reset).
// This is a controlled host replay, not a physical-browser or pixel claim.

const BODY = { tagName: 'BODY' };

class InputEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.defaultPrevented = false;
    this.cancelBubble = false;
    this.immediateStopped = false;
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) this[key] = value;
    }
  }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.cancelBubble = true; }
  stopImmediatePropagation() { this.cancelBubble = true; this.immediateStopped = true; }
}

/** Minimal capture/bubble path: the production boundary listens on the
 * document ancestor, exactly like the browser it stands in for. */
function eventNode(tagName, parent = null) {
  const node = {
    tagName, parent, capture: new Map(), bubble: new Map(),
    addEventListener(type, fn, options = {}) {
      const store = typeof options === 'object' && options.capture === true ? node.capture : node.bubble;
      if (!store.has(type)) store.set(type, []);
      store.get(type).push(fn);
    },
    dispatchEvent(event) { dispatchEvent(node, event); return event.defaultPrevented !== true; },
  };
  return node;
}

function dispatchEvent(target, event) {
  Object.defineProperty(event, 'target', { value: target, configurable: true });
  const path = [];
  for (let node = target; node; node = node.parent) path.push(node);
  const fire = (node, store) => {
    const list = store.get(event.type);
    if (!list) return;
    for (const fn of [...list]) {
      if (event.immediateStopped) return;
      fn(event);
    }
  };
  for (let i = path.length - 1; i >= 1; i -= 1) {
    if (event.cancelBubble) return;
    fire(path[i], path[i].capture);
  }
  if (!event.cancelBubble) {
    fire(target, target.capture);
    if (!event.cancelBubble) fire(target, target.bubble);
  }
  for (let i = 1; i < path.length; i += 1) {
    if (event.cancelBubble) return;
    fire(path[i], path[i].bubble);
  }
}

function host() {
  const h = makeS05Host();
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode']);
  Object.assign(h.c, { movePlayerCursor });
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = event => keyupOwner({
    type: 'keyup', target: BODY, repeat: false, preventDefault() {}, ...event,
  });
  const press = () => vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  return { ...h, press, keyup };
}

const held = h => h.session.nativeCursorInput?.key ?? null;

test('S18-05 a different key UP leaves the occupied slot; the held key UP ends it at the next Process', () => {
  // Approved ROP1-B69 (S18-05) / ROP1-B88 (S05-01): GameFrame_KeyReleased 0x3d048 clears any key; the port replaces on a different DOWN and matches the released code on UP.
  // Approved ROP1-B90 (S05-12): a key-up before KeyProcess 0x3d784 keeps the unprocessed press latched.
  const h = host();
  h.press(); // ArrowRight down
  assert.equal(held(h).dx, 1);
  h.c.moveSessionCursor(0, -1, false, -1); // ArrowUp replaces the occupied slot
  assert.equal(held(h).dy, -1);
  assert.equal(held(h).nativeKey, -1);
  const downTime = h.session.nativeDirectionKeys.currentDownTime;
  assert.ok(downTime > 0, 'the accepted up key owns a live timestamp');
  h.keyup({ key: 'Enter', code: 'Enter' });
  assert.equal(held(h).nativeKey, -1, 'Enter is raw -5 and must not clear arrow -1');
  assert.equal(h.session.nativeDirectionKeys.currentDownTime, downTime);
  h.keyup({ key: 'ArrowUp', code: 'ArrowUp' });
  assert.equal(held(h).nativeKey, -1, 'the unprocessed press stays latched until Process sees it');
  assert.equal(h.session.nativeCursorInput.pendingRelease, true);
  h.c.processNativeCursorInput();
  assert.equal(held(h), null);
  assert.equal(h.session.nativeDirectionKeys.currentDownTime, 0);
});

/**
 * Production capture route: the real app.js `isGuestKey` admission predicate,
 * the real `installBusyFrameInput` FIFO (src/ui/busy-frame.js) and the real
 * app.js keyup owner, over the real GameSession cursor latch. The keydown
 * listener is the production setter the app listener reaches for a direction.
 */
function captureHost() {
  const h = makeS05Host();
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode']);
  Object.assign(h.c, { keyForEvent, movePlayerCursor });
  const isGuestKey = vm.runInContext(`(${callOptionSource('installBusyFrameInput', 'isGuestKey')})`, h.c);
  const keyup = vm.runInContext(`(${listenerSource('keyup', 'releaseNativeRoomKey')})`, h.c);
  const frame = createBusyFrame({ ready: () => true });
  h.c.pack1FrameDelivery = frame;
  const owner = eventNode('DOCUMENT');
  owner.defaultView = { KeyboardEvent: InputEvent, PointerEvent: InputEvent };
  const body = eventNode('BODY', owner);
  const seen = { phase: 'during', during: [], after: [] };
  owner.addEventListener('keyup', event => {
    (seen.phase === 'during' ? seen.during : seen.after).push(event.key);
  });
  owner.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') h.c.moveSessionCursor(1, 0, false);
  });
  owner.addEventListener('keyup', keyup);
  installBusyFrameInput({
    owner, frame, isGuestKey,
    pointerTarget: () => ({ tagName: 'CANVAS', closest: () => null }),
  });
  return { h, owner, body, frame, seen, isGuestKey };
}

test('mapped physical UP releases a latched direction despite Ctrl/Alt/Meta', () => {
  // The native UP is admitted by toWipiKey alone; the delivered GameFrame
  // key-up ends the hold in the next Process (Approved ROP1-B90 leaves an
  // unprocessed press latched until then).
  for (const modifier of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }]) {
    const h = host();
    h.press();
    assert.equal(held(h).kind, 'direction');
    assert.equal(held(h).dx, 1);
    h.keyup({ key: 'ArrowRight', code: 'ArrowRight', ...modifier });
    h.c.processNativeCursorInput();
    assert.equal(held(h), null, `release with ${Object.keys(modifier)[0]}`);
    h.press();
    assert.notEqual(held(h), null, 'the next DOWN still latches');
  }
});

test('mapped physical UP releases even when the UP targets an editable or focused control', () => {
  for (const target of [{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' },
    { tagName: 'BUTTON' }, { tagName: 'DIV', isContentEditable: true }]) {
    const h = host();
    h.press();
    assert.notEqual(held(h), null);
    h.keyup({ key: 'ArrowRight', code: 'ArrowRight', target });
    h.c.processNativeCursorInput();
    assert.equal(held(h), null, `release over ${target.tagName}`);
    h.keyup({ key: 'Enter', code: 'Enter', target, activeElement: target });
    assert.equal(held(h), null, 'confirm UP is delivered and has no key hold');
  }
  const h = host();
  h.press();
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight', activeElement: { tagName: 'BUTTON' } });
  h.c.processNativeCursorInput();
  assert.equal(held(h), null, 'a focused button never blocks the UP');
});

test('unmapped UP still cannot release (toWipiKey 0)', () => {
  const h = host();
  h.press();
  for (const event of [{ key: 'z', code: 'KeyZ' }, { key: 'Control', code: 'ControlLeft' },
    { key: 'F5', code: 'F5' }, { key: 'Shift', code: 'ShiftLeft' }]) {
    h.keyup(event);
    assert.equal(held(h).dx, 1, `${event.code} has no phone key`);
  }
});

test('the hidden/paused owner gate still blocks delivery', () => {
  const h = host();
  h.press();
  h.c.paused = true;
  assert.equal(h.c.pack1InputLive(), false);
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true });
  assert.notEqual(held(h), null, 'a paused host never delivers the UP');
  h.c.paused = false;
  h.c.processNativeCursorInput();
  assert.notEqual(held(h), null, 'the blocked UP left the press latched');
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  h.c.processNativeCursorInput();
  assert.equal(held(h), null);
});

test('keydown admission guards are unchanged', () => {
  const h = host();
  for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true },
    { target: { tagName: 'INPUT' } }, { target: { tagName: 'TEXTAREA', isContentEditable: true } }]) {
    assert.equal(h.c.keyActionFor({ key: 'ArrowRight', code: 'ArrowRight', target: BODY, ...extra }), null);
  }
  assert.equal(h.c.keyActionFor({ key: 'Enter', code: 'Enter', target: BODY,
    activeElement: { tagName: 'BUTTON' } }), null);
  assert.equal(h.c.keyActionFor({ key: 'ArrowRight', code: 'ArrowRight', target: BODY }).action, 'right');
  assert.equal(h.c.keyActionFor({ key: 'ArrowRight', code: 'ArrowRight', target: BODY }).allowRepeat, true);
});

// MainActivity.dispatchKeyEvent 0x3d574 pc0x11..0x19 (0x3d5a6..0x3d5b4)
// admits every ACTION_UP through toWipiKey 0x3d634 before queueKey 0x3d1ee
// (pc0x20..0x2f = 0x3d5c4..0x3d5e2) with no modifier/focus test. nativeLoop
// 0x6533c and nativeKeyHandleEvent 0x653d4 share the same mutex, so the UP
// waits behind the busy frame's queued DOWN and GameFrame_KeyReleased
// 0x3cfe4 clears the slot when the guest delivers it, never at DOM ingress.
test('S22-R6-01 busy-frame FIFO carries a mapped modified UP after its DOWN', () => {
  const { h, body, frame, seen } = captureHost();
  const token = frame.begin();
  body.dispatchEvent(new InputEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight' }));
  assert.equal(held(h), null, 'the DOWN waits for the busy frame');
  body.dispatchEvent(new InputEvent('keyup', { key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true }));
  assert.deepEqual(seen.during, [], 'a modified UP must not bypass the frame FIFO');
  seen.phase = 'after';
  frame.finish(token);
  assert.deepEqual(seen.after, ['ArrowRight'], 'the UP is delivered after the DOWN');
  assert.equal(h.session.nativeCursorInput.pendingRelease, true,
    'Approved ROP1-B90 latches the queued UP until KeyProcess consumes the DOWN');
  h.c.processNativeCursorInput();
  assert.equal(held(h), null, 'the queued DOWN then UP leaves no held direction after Process');
});

test('S22-R6-01 focused Enter/Space UP waits for the busy frame instead of firing early', () => {
  const { owner, frame, seen } = captureHost();
  const button = eventNode('BUTTON', owner);
  for (const [key, code] of [['Enter', 'Enter'], [' ', 'Space']]) {
    seen.phase = 'during';
    seen.during.length = 0;
    seen.after.length = 0;
    const token = frame.begin();
    button.dispatchEvent(new InputEvent('keyup', { key, code }));
    assert.deepEqual(seen.during, [], `focused ${code} UP must wait for the frame`);
    seen.phase = 'after';
    frame.finish(token);
    assert.deepEqual(seen.after, [key], `focused ${code} UP is delivered after the frame`);
  }
});

test('S22-R6-01 capture admission uses the physical UP route only for keyup', () => {
  const { isGuestKey } = captureHost();
  assert.equal(isGuestKey({ type: 'keyup', key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true,
    target: BODY }), true, 'modified UP is a guest key');
  assert.equal(isGuestKey({ type: 'keyup', key: 'ArrowRight', code: 'ArrowRight',
    target: { tagName: 'INPUT' }, isComposing: true }), true, 'editable/composing UP is a guest key');
  assert.equal(isGuestKey({ type: 'keydown', key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true,
    target: BODY }), false, 'modified DOWN keeps its browser-chord guard');
  assert.equal(isGuestKey({ type: 'keydown', key: 'ArrowRight', code: 'ArrowRight',
    target: { tagName: 'INPUT' } }), false, 'editable DOWN keeps its guard');
  assert.equal(isGuestKey({ type: 'keyup', key: 'q', code: 'KeyQ', target: BODY }), true,
    'the S17 unmapped-key queue admission is unchanged');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-direction-lifecycle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-direction-lifecycle", async () => {
// Actual direction/input owners and VM map lifecycle under controlled unit
// inputs. This does not execute the APK or establish rendered-pixel parity.

function make() {
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 200, h: 180 } } });
  session.loadMap(900);
  const input = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  input.syncMovementMode('examine');
  return { session, input };
}
const receipt = input => ({ ...input.snapshot().movement });

test('motion3 survives keyup and retires only after four matching successful paint receipts', () => {
  const { input } = make();
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 1000 });
  input.setMovement(3, 4, 'examine');
  const first = receipt(input);
  input.releaseKey();
  // Approved ROP1-B90 (S05-12): the press was never seen by KeyProcess, so the
  // key-up does not discard it; the motion receipt is untouched either way.
  assert.notEqual(input.key, null);
  input.takeKey();
  assert.equal(input.key, null); assert.deepEqual(receipt(input), first);
  for (const frame of [0, 1, 2, 3]) {
    assert.equal(input.movement.frame, frame);
    assert.equal(input.movementPainted(receipt(input)), true);
    assert.equal(input.movementPainted(first), false, 'old frame cannot count twice');
    if (frame < 3) assert.equal(input.movement.frame, frame + 1);
  }
  assert.equal(input.movement, null); assert.equal(input.snapshot(), null);
});

test('motion2 saves frame 2 after each successful paint while held, then keyup ends it', () => {
  const { input } = make();
  input.queueKey({ kind: 'direction', dx: 0, dy: -1, startedAt: 1000 });
  const move = input.directionMove(1501);
  assert.equal(move.step, 9); assert.equal(move.beforeMotion, 2);
  input.setMovement(move.beforeMotion, move.direction, 'examine');
  for (let i = 0; i < 4; i++) {
    assert.equal(input.movementPainted(receipt(input)), true);
    // Cursor_drawCursor 0x30b78..0x30ba8 saves normalized frame 0 + 2;
    // SS_DrawSpriteColl 0x5cf74..0x5cf94 normalizes it to 0 on the next paint.
    assert.equal(input.movement.frame, 2);
  }
  input.releaseKey(); assert.equal(input.movement, null);
  assert.equal(input.directionKeys.fastMotionSet, false);
});

for (const motion of [2, 3]) test(`foot entry saves motion${motion}, exit restores it with a fresh frame and sequence`, () => {
  const { input } = make();
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 1000 });
  input.directionMove(1501);
  input.lastDirection = 4; // Cursor_MoveAndCheck epilogue 0x31704..0x31710 follows movement/contact checks.
  input.setMovement(motion, 4, 'examine');
  if (motion === 3) input.movementPainted(receipt(input));
  const before = receipt(input);
  input.syncMovementMode('foot');
  // Approved ROP1-B341 (S05-02): the APK saves motion 3 and replays it; the port saves a motion-3 as ended motion 0.
  const expectedMotion = motion === 3 ? 0 : motion;
  const expectedBefore = { ...before, motion: expectedMotion };
  assert.deepEqual(input.beforeFootMovement, expectedBefore); assert.equal(input.movement, null);
  assert.equal(input.directionKeys.fastMotionSet, false, 'new foot bank can acquire its own fast motion');
  input.syncMovementMode('foot'); assert.deepEqual(input.beforeFootMovement, expectedBefore);
  input.setMovement(2, 1, 'foot');
  input.syncMovementMode('examine');
  assert.equal(input.movement.motion, expectedMotion); assert.equal(input.movement.frame, 0);
  assert.equal(input.movement.mode, 'examine'); assert.equal(input.movement.direction, 4);
  assert.ok(input.movement.sequence > before.sequence);
  assert.equal(input.beforeFootMovement, null);
  assert.equal(input.movementPainted(before), false, 'pre-foot paint cannot consume restored animation');
});

test('keyup while foot is active cancels saved motion2 but preserves saved motion3', () => {
  for (const motion of [2, 3]) {
    const { input } = make(); input.setMovement(motion, 1, 'examine');
    input.syncMovementMode('foot'); input.setMovement(2, 1, 'foot');
    input.releaseKey(); assert.equal(input.movement, null);
    input.syncMovementMode('examine');
    if (motion === 2) assert.equal(input.movement, null);
    // Approved ROP1-B341 (S05-02): a saved motion-3 is ended to motion 0, so restore is motion 0, not a replay of motion 3.
    else { assert.equal(input.movement.motion, 0); assert.equal(input.movement.frame, 0); }
  }
});

// Approved ROP1-B340 (S05-01): the APK keeps the item cursor's motion 3 forever; the port retires it after the same 4 paints as the hand.
test('Approved ROP1-B340 (S05-01): item motion 3 retires after 4 paints like the hand', () => {
  const { input } = make(); input.syncMovementMode('item'); input.setMovement(3, 2, 'item');
  const before = receipt(input);
  for (let i = 0; i < 4; i++) assert.equal(input.movementPainted(receipt(input)), true);
  assert.equal(input.movement, null, 'item motion 3 is retired');
  // keyup retains nothing (already retired)
  input.releaseKey();
  assert.equal(input.movement, null);
  // A fresh item motion that was not retired yet keeps its behaviour when leaving item mode: sync to examine retains frame 0
  const { input: input2 } = make(); input2.syncMovementMode('item'); input2.setMovement(3, 2, 'item');
  input2.syncMovementMode('examine');
  assert.equal(input2.movement.frame, 0); assert.equal(input2.movement.mode, 'examine');
  assert.equal(input2.movementPainted(receipt(input2)), true); assert.equal(input2.movement.frame, 1);
});

test('movement receipts bind sequence, frame, mode, motion and direction without advancing stale data', () => {
  const { input } = make(); input.setMovement(3, 4, 'examine');
  const before = receipt(input);
  for (const invalid of [null, {}, { ...before, sequence: before.sequence + 1 },
    { ...before, frame: 1 }, { ...before, mode: 'foot' }, { ...before, motion: 2 }, { ...before, direction: 1 }]) {
    assert.equal(input.movementPainted(invalid), false); assert.deepEqual(receipt(input), before);
  }
  const copy = input.snapshot(); copy.movement.frame = 3; copy.movement.direction = 1;
  assert.deepEqual(receipt(input), before);
  input.setMovement(3, 4, 'examine'); assert.equal(input.movementPainted(before), false);
  input.pressOk('examine', 4); assert.equal(input.movement, null);
  assert.equal(input.movementPainted(before), false, 'confirmation replacement owns the visual');
});

test('same-map reload resets live times/latches but retains the previous raw key on the real session', () => {
  const { session, input } = make(), keys = session.nativeDirectionKeys;
  assert.equal(input.directionKeys, keys);
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, nativeKey: 54, startedAt: 1000 });
  input.releaseKey();
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, nativeKey: 54, startedAt: 1100 });
  assert.equal(keys.pendingDouble, true); input.setMovement(3, 4, 'examine');
  session.loadMap(900);
  assert.notEqual(session.nativeCursorInput, input);
  assert.equal(session.nativeCursorInput.directionKeys, keys);
  assert.equal(session.nativeCursorInput.pending, false);
  assert.equal(session.nativeCursorInput.movement, null);
  assert.equal(session.nativeDirectionKeys, keys);
  assert.equal(keys.previousRawKey, 54);
  assert.equal(keys.currentRawKey, null); assert.equal(keys.currentDownTime, 0);
  assert.equal(keys.previousDownTime, 0); assert.equal(keys.pendingDouble, false);
  assert.equal(keys.fastMotionSet, false);
  const next = new NativeCursorInput(session.nativeDirectionKeys);
  next.queueKey({ kind: 'direction', dx: 1, dy: 0, nativeKey: 54, startedAt: 1200 });
  assert.equal(next.directionMove(1250).step, 6, 'old pre-load down time cannot create a double tap');
});

test('approved dialogue direction release stops the hold while preserving OK motion and other input owners', () => {
  const { session, input } = make();
  const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const c = vm.createContext({ session, screen: 'game', mg: null, isRoomIdle,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    pendingNativeMenuOpen: { keyboard: true }, pendingNativeQuickSave: { keyboard: true } });
  installHostInputState(c);
  vm.runInContext(extractHostFunctions(source, ['releaseNativeRoomKey']).source, c);
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 1000 });
  input.setMovement(3, 4, 'examine');
  const movement = receipt(input), key = input.key;
  session.wait = 'select'; c.releaseNativeRoomKey();
  assert.equal(input.key, key); assert.equal(session.nativeDirectionKeys.currentDownTime, 1000);
  assert.deepEqual(receipt(input), movement); assert.notEqual(c.pendingNativeMenuOpen, null);
  session.wait = 'dialogue';
  c.releaseNativeRoomKey('confirm'); c.releaseNativeRoomKey('left');
  assert.equal(input.key, key, 'releasing another action must not stop the held direction');
  c.releaseNativeRoomKey('right');
  assert.equal(input.key, null); assert.equal(session.nativeDirectionKeys.currentDownTime, 0);
  assert.equal(session.nativeDirectionKeys.previousRawKey, -4);
  assert.equal(session.nativeDirectionKeys.previousDownTime, 1000);
  assert.deepEqual(receipt(input), movement); assert.notEqual(c.pendingNativeMenuOpen, null);
  assert.notEqual(c.pendingNativeQuickSave, null);
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 2000 });
  const menuKey = input.key;
  session.wait = null; c.nativeMenu.isOpen = () => true; c.releaseNativeRoomKey();
  assert.equal(input.key, menuKey);
  c.nativeMenu.isOpen = () => false; c.releaseNativeRoomKey();
  // Approved ROP1-B90 (S05-12): the press is still unprocessed, so this key-up
  // is latched and the next Process performs the move before ending the hold.
  assert.equal(input.key, menuKey, 'the unprocessed direction stays latched');
  assert.equal(input.directionMove(2050).step, 6);
  assert.equal(input.key, null); assert.equal(session.nativeDirectionKeys.currentDownTime, 0);
  assert.equal(session.nativeDirectionKeys.previousRawKey, -4);
  assert.equal(session.nativeDirectionKeys.previousDownTime, 2000);
  assert.deepEqual(receipt(input), movement);
  // Approved ROP1-B90 (S05-12): the latched key-up keeps the reservations for
  // the Process that will read them; a release of a processed key clears them.
  assert.deepEqual(c.pendingNativeMenuOpen, { keyboard: true });
  assert.deepEqual(c.pendingNativeQuickSave, { keyboard: true });
  c.releaseNativeRoomKey();
  assert.equal(c.pendingNativeMenuOpen, null); assert.equal(c.pendingNativeQuickSave, null);
  input.queueKey({ kind: 'confirm', startedAt: 3000 });
  const confirmKey = input.key;
  session.wait = 'dialogue'; c.releaseNativeRoomKey();
  assert.equal(input.key, confirmKey, 'dialogue release exception only changes held directions');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-map-bgm-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-map-bgm-boundary", async () => {
      const parse = __imp_0_parse;
// Real host effects + AudioOwner + GameSession component regressions.
// GameFrame_Process 0x3dd94 checks before firstDraw's 0x3ddb0 reservation;
// timerCB 0x568c8 reloads at that frame's tail, then frame2 Process plays.
// Fake media calls are observable API boundaries, not audible/playhead proof.

const source=fs.readFileSync(new URL('../src/app.js',__TESTS_URL),'utf8');
const functions=extractHostFunctions(source,[
 'createAudioGuard','isAutoplayBlockError','releaseAudioElement','mediaErrorOf','createAudioOwner',
 'trackKeyFor','ensureTrack','processEffects','gameStep','consumeEntryEffects','afterCoreResume',
 'desiredTrackKey','unlockAudio','gameTouchClock','nativeMapBgmKey','serviceNativeMapBgm','mountMinigame',
]).source;
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module',range:true});
const constants=['NATIVE_EFFECT_HANDLES','SFX_GATED_BY_SFX_OPTION'].map(name=>{
 const declarations=ast.body.map(n=>n.type==='ExportNamedDeclaration'?n.declaration:n)
  .filter(n=>n?.type==='VariableDeclaration'&&n.declarations.some(d=>d.id.name===name));
 assert.equal(declarations.length,1);return source.slice(...declarations[0].range);
}).join('\n');
const manifest=loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json',__TESTS_URL),'utf8')),{base:'/'});
const map=(id,musicId,entry,func='')=>({id,musicId,imageId:0,doors:[],
 conditions:{chunks:[{id:0,hex:entry}]},functions:{chunks:[{id:0,hex:func}]},strings:{entries:[]}});
const maps=[map(105,7,'fd0701'),map(106,7,'00','2f00051c'),map(0,2,'fd0201'),
 map(1,2,'00','2f00051c'),map(2,2,'00','2f00051c'),map(3,7,'fd0201'),map(4,2,'fd0200')];
const flush=async()=>{for(let i=0;i<6;i++)await Promise.resolve();};

function fixture(pack=1,{playMode='resolve'}={}){
 let now=100000,noticeSeq=0;const calls=[],players=[],notices=[];
 const session=new GameSession({gamePack:registry[`ROP${pack}_PACK`],mapsJson:{maps},spritesJson:{sprites:[]},imageDimensions:{0:{w:240,h:206}}});
 const noop=()=>{};
 const c={session,GAME_PACK:{id:pack,audio:null},manifest,bgmAudio,isRoomIdle,
  request:1,gate:{isCurrent:token=>token===c.request},screen:'game',muted:false,bgmEnabled:true,
  playingBgmKey:null,bgmPlayOk:false,pendingScriptBgm:null,installFirstGestureHooks:noop,
  notify:message=>{noticeSeq++;notices.push({clock:now,message});},
  timerRun:{running:false,remainingMs:0,minutes:0},mg:null,paused:false,halt:false,secondary:null,
  nativeMenu:{isOpen:()=>false},minimapController:{isOpen:()=>false},paintOwner:{busy:()=>false},
  quickSaveOwnsInput:()=>false,frameErrorOwnsGameplay:()=>false,pendingQuickSaveIsCurrent:()=>false,
  pendingNativeQuickSave:null,pendingNativeMenuOpen:null,pendingRoomTimerResume:null,miniLoaderOwner:null,
  nativeTitleDismissOwnsInput:()=>false,isOptionsAudioHeld:()=>false,
  consumeNativeChoicePoint:noop,
  retainedNativePlaytimePaused:false,retainedNativePlaytimeAnchor:0,pendingCheckpointPlaytimeResume:null,
  armedUseSlot:null,armedCombineSlot:null,transferDraft:null,useCursorArmed:false,timerExpired:false,
  placedSprites:{reset:noop},portraits:{reset:noop},lastPlacedMapId:null,lastSnap:null,lastMapId:null,
  lastDialogueKey:null,gameFrame:0,pageIndex:0,revealShown:0,lastPanelSig:null,pagesCache:{key:null,pages:[]},
  Date:{now:()=>now},performance:{now:()=>now},resumeTimer:noop,syncChrome:noop,syncPlacedBank:noop,
  dialogueKeyOf:()=>null,tickDialogueReveal:()=>false,mapTitleText:()=>null,
  // Raster IO is omitted, but the real VM must receive its normal completed
  // paint notification (e.g. cover/fade release waits). No phase assignment.
  renderGame(){session.didRender();},
  pauseWithBoundary:error=>{throw error;},wrapHalt:error=>error,
 };
 vm.createContext(c);installHostInputState(c);vm.runInContext(functions+'\n'+constants,c);
 c.audioOwner=c.createAudioOwner({notify:c.notify,noticeSeqOf:()=>noticeSeq,
  createPlayer(src){
   let resolve,reject;const promise=new Promise((ok,bad)=>{resolve=ok;reject=bad;});
   const player={src,originalSrc:src,currentTime:37,paused:true,loop:false,resolve,reject,
    play(){this.paused=false;calls.push({clock:now,op:'play',src});if(playMode==='resolve')return Promise.resolve();return promise;},
    pause(){this.paused=true;calls.push({clock:now,op:'stop',src});},
    removeAttribute(name){assert.equal(name,'src');this.src='';calls.push({clock:now,op:'free',src});},load(){},
   };players.push(player);calls.push({clock:now,op:'load',src});return player;
  },
 });
 return{c,session,calls,players,notices,set:time=>{now=time;},
  enter(id,time){now=time;session.enterMap(id);c.afterCoreResume();assert.equal(session.error,null);},
  // The real frameLoop tail delivery is covered by rop1-s16-bgm-ownership.
  step(time){now=time;c.gameStep(c.request);c.serviceNativeMapBgm(c.request);assert.equal(session.error,null);},
  at(time){return calls.filter(row=>row.clock===time).map(({op,src})=>({op,src}));},
 };
}
const src=id=>bgmAudio(manifest,id).src;
const events=(id,...ops)=>ops.map(op=>({op,src:src(id)}));

test('ROP1-B58 / ROP1-B75 Pack1 map transitions keep an equal live index and reload a different index',async()=>{
 const f=fixture();f.enter(105,100000);await flush();
 assert.deepEqual(f.at(100000),events(7,'load','play'));
 const first=f.players[0];first.currentTime=12.5;
 f.enter(106,118205);await flush();assert.deepEqual(f.at(118205),[],'equal index keeps the live clip under ROP1-B245');
 assert.equal(f.players.length,1);assert.equal(f.players.at(-1),first);assert.equal(first.currentTime,12.5);
 for(const time of [118260,118315]){f.set(time);f.c.unlockAudio();f.c.ensureTrack(f.c.trackKeyFor(f.c.lastSnap),1);assert.deepEqual(f.at(time),[]);}
 f.enter(0,135915);await flush();assert.deepEqual(f.at(135915),[...events(7,'stop','free'),...events(2,'load','play')],'old07 must not play before destination02');
 const second=f.players.at(-1);second.currentTime=4.25;
 f.enter(1,156155);await flush();assert.deepEqual(f.at(156155),[],'equal index keeps clip 02');
 assert.equal(f.players.at(-1),second);assert.equal(second.currentTime,4.25);
 f.enter(2,176120);await flush();assert.deepEqual(f.at(176120),[],'equal index keeps clip 02');
 assert.equal(f.players.at(-1),second);
});

test('Approved ROP1-B245 (corrected ROP1-B58 / ROP1-B75): mapEnter handles a missing lastPlacedMapId and keeps an equal live index',async()=>{
 // SM_CheckReloadBg 0x5c2e0 returns 1 on cold 0xff, 0 on an unchanged _iBgIdx;
 // the port keeps the live equal-index clip instead of restarting it at 0:00.
 const f=fixture();delete f.c.lastPlacedMapId;
 f.enter(106,100000);await flush();
 assert.deepEqual(f.at(100000),events(7,'load','play'));
 assert.equal(f.c.lastPlacedMapId,106);
 const clip=f.players.at(-1);clip.currentTime=8.75;
 f.enter(106,110000);await flush();
 assert.deepEqual(f.at(110000),[],'106->106 keeps equal-index BGM7');
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 f.enter(105,120000);await flush();
 assert.deepEqual(f.at(120000),[],'106->105 keeps equal-index BGM7');
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 f.enter(106,130000);await flush();
 assert.deepEqual(f.at(130000),[],'105->106 keeps BGM7');
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 assert.equal(f.players.length,1);assert.equal(clip.currentTime,8.75);
});

test('ROP1-B245 first room Processes retain a kept equal-index clip',async()=>{
 const f=fixture();f.enter(0,135915);await flush();f.enter(1,156155);
 // This small VM fixture is not the full original route. Its ordinary fade
 // is serviced to completion, then the scheduler holds before the three
 // source-observed room checkpoints; no VM fields or phase are supplied.
 let time=156155,steps=0;
 while(!isRoomIdle(f.session.snapshot())){assert.ok(++steps<80);time+=55;f.step(time);}
 assert.ok(time<160225);assert.deepEqual(f.calls.filter(r=>r.clock>156155),[]);
 f.step(160225);await flush();assert.deepEqual(f.at(160225),[],'entry already kept the clip');
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 f.step(160280);await flush();assert.deepEqual(f.at(160280),[]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 f.step(160335);await flush();assert.deepEqual(f.at(160335),[]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
 f.enter(2,176120);assert.deepEqual(f.at(176120),[]);
});

test('destination C0 override is selected after the destination header, never the previous stash',async()=>{
 const f=fixture();f.enter(105,100000);await flush();f.enter(3,135915);await flush();
 assert.deepEqual(f.at(135915),[...events(7,'stop','free'),...events(2,'load','play')]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,'bgm:2');assert.equal(f.c.pendingScriptBgm,null);
});

test('same key while playing or pending coalesces without a duplicate media element',async()=>{
 const f=fixture(1,{playMode:'pending'});f.enter(0,135915);
 for(const time of [135920,135925]){f.set(time);f.c.unlockAudio();f.c.ensureTrack('bgm:2',1);assert.deepEqual(f.at(time),[]);}
 assert.equal(f.players.length,1);f.players[0].resolve();await flush();
 f.set(135930);f.c.unlockAudio();assert.deepEqual(f.at(135930),[]);assert.equal(f.players.length,1);
});

test('released element late rejection cannot revive music or overwrite a later notice',async()=>{
 const f=fixture(1,{playMode:'pending'});f.enter(0,135915);const old=f.players[0];
 f.enter(105,156155);const before=f.notices.length;old.reject(Object.assign(new Error('autoplay'),{name:'NotAllowedError'}));await flush();
 assert.equal(f.notices.length,before);assert.equal(f.c.audioOwner.snapshot().bgmKey,'bgm:7');
 f.set(156210);f.c.unlockAudio();assert.deepEqual(f.at(156210),[]);assert.equal(f.players.length,2);
});

test('stale host token cannot release current music or advance a missing-clip service',async()=>{
 const f=fixture();f.enter(0,135915);await flush();f.set(156155);
 f.c.processEffects([{type:'mapEnter',mapId:1}],0);f.c.ensureTrack('stop',0);f.c.serviceNativeMapBgm(0,true);
 assert.deepEqual(f.at(156155),[]);assert.equal(f.c.audioOwner.snapshot().bgmKey,'bgm:2');
 f.enter(1,156210);f.set(156265);f.c.serviceNativeMapBgm(0,true);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');assert.deepEqual(f.at(156265),[]);
});

test('autoplay blocking coalesces background requests; only a valid gesture retries playback',async()=>{
 const f=fixture(1,{playMode:'pending'});f.enter(0,135915);
 f.players[0].reject(Object.assign(new Error('autoplay blocked'),{name:'NotAllowedError'}));await flush();
 assert.equal(f.c.audioOwner.snapshot().blocked,true);assert.equal(f.players.length,1);
 f.set(135970);f.c.ensureTrack('bgm:2',1);assert.deepEqual(f.at(135970),[]);
 f.set(136025);f.c.unlockAudio();assert.deepEqual(f.at(136025),events(2,'load','play'));
 assert.equal(f.players.length,2);f.players[1].resolve();await flush();assert.equal(f.c.audioOwner.snapshot().ok,true);
});

for(const release of ['mute','resetSession','stopBgm'])test(`load-only prepared clip is released without playing on ${release}`,async()=>{
 const f=fixture();f.enter(0,135915);await flush();f.enter(1,156155);
 // Use the inherited release used by mini/menu ownership, independent of
 // ROP1-B58's corrected same-index destination reload.
 f.c.audioOwner.markRoomTransition({nativePack1:true,inherit:true});
 f.c.audioOwner.markNativeRoomReturn();
 let time=156155,steps=0;
 while(!isRoomIdle(f.session.snapshot())){assert.ok(++steps<80);time+=55;f.step(time);}
 f.step(160225);assert.deepEqual(f.at(160225),events(2,'load'));
 const prepared=f.players.at(-1);assert.notEqual(prepared.src,'');
 f.set(160300);
 if(release==='mute')f.c.audioOwner.setMuted(true);else f.c.audioOwner[release]();
 assert.deepEqual(f.at(160300),events(2,'stop','free'));assert.equal(prepared.src,'');
 if(release==='mute'){
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,'bgm:2');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'requested');
 }else assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,undefined);
 f.set(160335);f.c.serviceNativeMapBgm(1,true);assert.deepEqual(f.at(160335),[]);
});

test('option off/on while the native clip is released preserves the gate and cannot gesture-restart early',async()=>{
 const f=fixture();f.enter(0,135915);await flush();f.enter(1,156155);
 f.c.audioOwner.markRoomTransition({nativePack1:true,inherit:true});
 f.c.audioOwner.markNativeRoomReturn();
 f.set(156160);f.c.bgmEnabled=false;f.c.ensureTrack('bgm:2',1);await flush();assert.deepEqual(f.at(156160),[]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'released');
 f.set(156165);f.c.bgmEnabled=true;f.c.unlockAudio();await flush();assert.deepEqual(f.at(156165),[]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'released');
});

test('no-BGM C0 releases the clip; retained native loaded ID is requested only by the first room Process',async()=>{
 const f=fixture();f.enter(0,135915);await flush();f.enter(4,156155);await flush();
 assert.deepEqual(f.at(156155),events(2,'stop','free'));assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,null);
 f.set(156210);f.c.unlockAudio();assert.deepEqual(f.at(156210),[]);
 f.step(160225);assert.deepEqual(f.at(160225),events(2,'load'));assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,'bgm:2');
 f.step(160280);assert.deepEqual(f.at(160280),events(2,'play'));
 f.step(160335);assert.deepEqual(f.at(160335),[]);
});

for(const pack of [2,3,4,5,6])test(`Pack${pack} keeps the legacy one-shot same-key restart, with no native map gate`,async()=>{
 const f=fixture(pack);f.set(100000);f.c.ensureTrack('bgm:2',1);await flush();
 // The actual non-Pack1 effect branch keeps its existing one-shot restart
 // and consumes its existing selected-track stash immediately.
 f.set(100055);f.c.pendingScriptBgm='bgm:2';f.c.processEffects([{type:'mapEnter',mapId:0}],1);await flush();
 assert.deepEqual(f.at(100055),[...events(2,'stop','free'),...events(2,'load','play')]);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,undefined);
 f.set(100110);f.c.ensureTrack('bgm:2',1);assert.deepEqual(f.at(100110),[]);
});

for(const [id,cue] of [[1,3],[4,2]])test(`actual mini${id} mount stops the room gate before explicitly selecting BG${cue}`,async()=>{
 const f=fixture();f.enter(105,100000);await flush();
 f.session.fireYieldAction({op:19,id});assert.equal(f.session.wait,'loader');f.session.tick();
 assert.equal(f.session.wait,'minigame');assert.equal(f.session.pendingRequest.id,id);
 Object.assign(f.c,{MiniGameSession,panelMinigame:null,slateLimits:()=>undefined,minigameAssets:()=>({}),
  destroyMinigame(){},closeNativeMenuSilent(){},pauseTimer(){},
  // View/media output are isolated; the actual mount function owns the
  // real MiniGameSession, stop-before-selection order and cue selection.
  mountMiniGame:(_panel,deps)=>({session:deps.session,controller:{}}),
 });
 f.set(100055);f.c.mountMinigame(id);await flush();
 assert.equal(f.c.mg.id,id);assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,undefined);
 assert.deepEqual(f.at(100055),[...events(7,'stop','free'),...events(cue,'load','play')]);
 assert.equal(f.c.audioOwner.snapshot().bgmKey,`bgm:${cue}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-nextcycle-native-anchor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-nextcycle-native-anchor", async () => {
      const parse = __imp_0_parse;
// Component regressions using verbatim app functions and the real VM. The
// storage/paint fixture is not an earned story replay or native pixel proof.
// APK LoadFrame_Process 0x4d78c skips PlaytimeStart for automatic -3.
// Approved ROP1-B63 resets the new cycle's total and anchor together,
// retaining the existing pause/room-resume policy.

// Reuse existing setup only; never execute another file's test registrations.
// Only imports/import.meta.url are rebound. Product function bodies stay exact.
const setupUrl = new URL("./unit/rop1/rop1-checkpoint-playtime-resume.test.js", __TESTS_URL);
const setupText = fs.readFileSync(setupUrl, 'utf8');
const setupAst = parse(setupText, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const firstTest = setupAst.body.find(n => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression' && n.expression.callee.name === 'test');
assert.ok(firstTest);
let setup = setupText.slice(0, firstTest.range[0]);
const edits = setupAst.body.filter(n => n.type === 'ImportDeclaration')
  .map(n => ({ start: n.range[0], end: n.range[1], text: '' }));
function visit(node, callback) {
  if (!node || typeof node !== 'object') return;
  callback(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(n => visit(n, callback));
    else if (value?.type) visit(value, callback);
  }
}
visit(setupAst, node => {
  if (node.type === 'MemberExpression' && node.object?.type === 'MetaProperty'
    && node.object.meta.name === 'import' && node.object.property.name === 'meta'
    && node.property.name === 'url' && node.range[1] < firstTest.range[0]) {
    edits.push({ start: node.range[0], end: node.range[1], text: JSON.stringify(setupUrl.href) });
  }
});
for (const edit of edits.sort((a, b) => b.start - a.start)) {
  setup = setup.slice(0, edit.start) + edit.text + setup.slice(edit.end);
}
// LoadFrame_Process 0x4d79c -> PlaytimeStart is still exercised by the real
// nested fixture; forward its session decorator along with GameSession.
const { loadedFixture, app } = new Function('assert', 'fs', 'vm', 'parse', 'GameSession', 'trackNativeNotebookColor', 'isRoomIdle',
  'saveGame', 'loadGame', 'fingerprintOf', 'slotKey', 'createNativeTitleMenu', 'mountNativeTitleMenu',
  'decideCheckpointContinue', 'decideNoCheckpointContinue', 'extractHostFunctions', 'installHostInputState', 'URL',
  `${setup}\nreturn {loadedFixture, app};`)(assert, fs, vm, parse, GameSession, trackNativeNotebookColor, isRoomIdle,
  saveGame, loadGame, fingerprintOf, slotKey, createNativeTitleMenu, mountNativeTitleMenu,
  decideCheckpointContinue, decideNoCheckpointContinue, extractHostFunctions, installHostInputState, URL);
const PERIOD = 55, RESTORE = 100050, LOADER = 116665;
const ast = parse(app, { ecmaVersion: 'latest', sourceType: 'module', range: true });
function initializer(name) {
  const found = [];
  visit(ast, n => { if (n.type === 'VariableDeclarator' && n.id.name === name) found.push(n.init); });
  assert.equal(found.length, 1, `unique product initializer ${name}`);
  return app.slice(...found[0].range);
}
function installClockFunctions(c) {
  for (const name of ['isNewCycleGameoverResolve', 'handleGameoverResolveClock']) {
    const source = extractHostFunctions(app, [name]).source;
    vm.runInContext(source, c);
    assert.equal(c[name].toString(), source.trim());
  }
}

test('native segment anchor starts at the actual process BSS zero', () => {
  assert.equal(vm.runInNewContext(initializer('retainedNativePlaytimeAnchor')), 0);
});

for (const paused of [false, true]) {
  test(`ROP1-B63 real loader6 and following C0 RAFs start a fresh pause${Number(paused)} segment`, async () => {
    const f = await loadedFixture(paused), c = f.c;
    installClockFunctions(c);
    // Explicit component fixture: reserve GO1 via the real VM's public method;
    // its controller's first three paints have separate unchanged regressions.
    c.session.fireYieldAction({ op: 18, id: 1 });
    c.session.drainEffects();
    c.session.resolveGameOver();
    c.session.drainEffects();
    assert.equal(c.session.snapshot().pendingLoader.kind, 6);
    assert.equal(c.session.snapshot().pendingLoader.reason, 'gameover-nextcycle');
    const sameSession = c.session, previousClear = c.session.game.clearCount;
    c.lastSnap = c.session.snapshot();
    c.lastTick = c.lastPlaytimeTick = LOADER - PERIOD;
    c.gameFrame = 302;
    c.playtimeMs = paused ? 5000 : 21610;
    c.retainedNativePlaytimeAnchor = paused ? 90000 : 100000;
    c.retainedNativePlaytimePaused = paused;
    c.pendingCheckpointPlaytimeResume = null;
    for (let n = 0; n <= 3; n += 1) {
      const now = LOADER + n * PERIOD;
      await f.frame(now);
      assert.equal(c.session, sameSession);
      assert.equal(c.session.game.clearCount, previousClear + 1);
      assert.equal(c.session.snapshot().mapId, 105);
      assert.equal(c.session.snapshot().wait, 'delay', 'real C0, not a forced idle destination');
      assert.equal(c.gameFrame, n);
      assert.equal(c.playtimeMs, paused ? 0 : n * PERIOD);
      assert.equal(c.lastPlaytimeTick, now, 'loader does not drop the first following slice');
      assert.equal(c.retainedNativePlaytimeAnchor, LOADER);
      assert.equal(c.retainedNativePlaytimePaused, paused);
      if (paused) {
        assert.equal(c.pendingCheckpointPlaytimeResume.session, sameSession);
        assert.equal(c.pendingCheckpointPlaytimeResume.request, c.request);
      } else assert.equal(c.pendingCheckpointPlaytimeResume, null);
    }
    assert.deepEqual(f.storage(), f.rawBefore);
  });

  test(`actual checkpoint PlaytimeStart replaces anchor and unpauses pause${Number(paused)} (ROP1-B124)`, async () => {
    const f = await loadedFixture(paused), c = f.c;
    assert.equal(c.retainedNativePlaytimeAnchor, RESTORE);
    assert.equal(c.retainedNativePlaytimePaused, false, 'Approved ROP1-B124 clears pause on Continue');
    await f.frame(RESTORE + PERIOD);
    assert.equal(c.retainedNativePlaytimeAnchor, RESTORE, 'C0 does not restart the native segment');
    assert.equal(c.playtimeMs, 7890 + PERIOD, 'Approved ROP1-B124 accrues opening C0 playtime');
    assert.deepEqual(f.storage(), f.rawBefore);
  });

  test(`real room Process preserves the already-running anchor after C0 (pause${Number(paused)}, ROP1-B124)`, async () => {
    const f = await loadedFixture(paused), c = f.c;
    let now = RESTORE, steps = 0;
    while (!isRoomIdle(c.session.snapshot()) && steps++ < 100) await f.frame(now += PERIOD);
    assert.ok(isRoomIdle(c.session.snapshot()), 'bounded real fade/title C0 retires');
    assert.equal(c.retainedNativePlaytimeAnchor, RESTORE, 'owner-installing Render is not room Process');
    assert.equal(c.retainedNativePlaytimePaused, false);
    const before = c.playtimeMs;
    await f.frame(now += PERIOD);
    assert.equal(c.retainedNativePlaytimePaused, false);
    assert.equal(c.retainedNativePlaytimeAnchor, RESTORE);
    assert.equal(c.playtimeMs, before + PERIOD);
    assert.equal(c.pendingCheckpointPlaytimeResume, null);
    await f.frame(now += PERIOD);
    assert.equal(c.retainedNativePlaytimeAnchor, RESTORE,
      'repeated PlaytimePause(0) must not restart an already-running segment');
    assert.equal(c.playtimeMs, before + 2 * PERIOD);
    assert.deepEqual(f.storage(), f.rawBefore);
  });
}

for (const paused of [false, true]) {
  test(`actual deferred new-game loader starts a new anchor and unpauses pause${Number(paused)} through C0 (ROP1-B120)`, async () => {
    const f = await loadedFixture(paused), c = f.c;
    c.retainedNativePlaytimeAnchor = 90000;
    c.session.startNewGame({ route: 0, deferLoader: true });
    assert.equal(c.session.snapshot().pendingLoader.reason, 'new-game');
    c.lastSnap = c.session.snapshot();
    c.lastTick = c.lastPlaytimeTick = 120000 - PERIOD;
    for (let n = 0; n <= 3; n += 1) {
      await f.frame(120000 + n * PERIOD);
      assert.equal(c.session.snapshot().mapId, 105);
      assert.equal(c.session.snapshot().wait, 'delay');
      assert.equal(c.gameFrame, n);
      // Approved ROP1-B120 (S19-01, round 10): loader6 clears inherited pause so every new game counts its opening.
      assert.equal(c.playtimeMs, n * PERIOD);
      assert.equal(c.lastPlaytimeTick, 120000 + n * PERIOD);
      assert.equal(c.retainedNativePlaytimeAnchor, 120000);
      assert.equal(c.retainedNativePlaytimePaused, false);
      assert.equal(c.pendingCheckpointPlaytimeResume, null);
    }
  });

  test(`new-game initialized host boundary clears pause${Number(paused)} and preserves running anchor across first room Process (ROP1-B120)`, async () => {
    const f = await loadedFixture(paused), c = f.c;
    // This companion host test uses the existing real map19 C0 fixture for its
    // bounded fade/title -> room transition, not a claim that new game loads19.
    // The actual deferred-new-game test above independently verifies map105.
    c.retainedNativePlaytimeAnchor = 90000;
    c.lastTick = 120000;
    f.set(120000);
    c.processEffects([{ type: 'frameBoundary', owner: 'loader', phase: 'initialized', kind: 6, reason: 'new-game' }], c.request);
    let now = 120000, steps = 0;
    assert.equal(c.playtimeMs, 0);
    assert.equal(c.retainedNativePlaytimePaused, false);
    assert.equal(c.pendingCheckpointPlaytimeResume, null);
    while (!isRoomIdle(c.session.snapshot()) && steps++ < 100) {
      await f.frame(now += PERIOD);
      assert.equal(c.retainedNativePlaytimePaused, false);
      assert.equal(c.retainedNativePlaytimeAnchor, 120000);
      assert.equal(c.playtimeMs, now - 120000);
    }
    assert.ok(isRoomIdle(c.session.snapshot()));
    const before = c.playtimeMs;
    await f.frame(now += PERIOD);
    assert.equal(c.retainedNativePlaytimePaused, false);
    assert.equal(c.retainedNativePlaytimeAnchor, 120000);
    assert.equal(c.pendingCheckpointPlaytimeResume, null);
    assert.equal(c.playtimeMs, before + PERIOD);
    await f.frame(now += PERIOD);
    assert.equal(c.retainedNativePlaytimeAnchor, 120000);
    assert.equal(c.playtimeMs, before + 2 * PERIOD);
  });
}

test('unrelated resolve kinds and unrelated effects cannot reset or reanchor playtime', async () => {
  const f = await loadedFixture(false), c = f.c;
  installClockFunctions(c);
  const before = [c.playtimeMs, c.lastPlaytimeTick, c.retainedNativePlaytimeAnchor];
  for (const effect of [{ type: 'gameoverResolve', kind: 0 }, { type: 'gameoverResolve', kind: 2 },
    { type: 'gameoverResolve', kind: 3 }, { type: 'mapEnter', kind: 1 }]) {
    assert.equal(c.handleGameoverResolveClock(effect), false);
    assert.deepEqual([c.playtimeMs, c.lastPlaytimeTick, c.retainedNativePlaytimeAnchor], before);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-opening-event-point.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-opening-event-point", async () => {
// Execute src/app.js routeCanvasPointer and gameStep with the shipped opening.
const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL)));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL)));
function openingHost(pack = 1) {
  const h = makeS05TouchHost({ pack });
  const session = new GameSession({ mapsJson, spritesJson });
  session.startNewGame({ route: 0 });
  session.gamePack = { ...session.gamePack, id: pack };
  Object.assign(h.c, { session, lastSnap: session.snapshot(), lastGeometry: null, lastMapId: 105 });
  loadExpressions(h.c, ['LEFT_SOFTKEY_ZONE']);
  loadFunctions(h.c, ['isLeftSoftkeyPoint', 'eventZoneTapDecision']);
  return { ...h, session };
}

// MainFrame_setTouchPoint 0x4df20/0x4df24 keeps the first positive X.
// EventMgr_Render 0x39744 calls checkTouchPoint before tickEvent 0x396a8;
// checkTouchPoint 0x357b4..0x357b8 resets the one serviced point.
test('S19-02: two admitted opening presses service only the first at the event frame', () => {
  const h = openingHost();
  h.tap(120, 200); h.tap(220, 390);
  assert.equal(h.session.delayTicks, 5, 'PointPressed only stores coordinates');
  assert.equal(h.session.skipping, false, 'the second point cannot enter SKIP');
  h.step();
  assert.equal(h.session.skipping, false);
  assert.equal(h.session.effectSprite.id, 1, 'OK cuts the initial delay before the same frame ticks it');
  assert.equal(h.session.delayTicks, 5, 'the next authored delay retains its full duration');
  assert.equal(h.session.nativeEventPoint, null);
});

// MainFrame_checkPointSoftKey1 0x4dbcc and EventMgr_KeyPressed
// 0x37994..0x379b0 reject '*' (0x2a). Approved ROP1-B92 (S05-16): the port
// lets that tap fall through to the ordinary OK instead of consuming it.
test('S19-02: a first left-softkey point still excludes the second SKIP point', () => {
  const h = openingHost();
  h.tap(20, 390); h.tap(220, 390); h.step();
  assert.equal(h.session.skipping, false);
  assert.equal(h.session.effectSprite.id, 1, 'the left-zone tap is the ordinary OK');
  assert.equal(h.session.delayTicks, 5);
});

// Approved ROP1-B20 (S06-07): X == 0 is queued and not replaceable by subsequent taps.
test('Approved ROP1-B20 (S06-07): X zero is queued and not replaceable by subsequent SKIP point', () => {
  const h = openingHost();
  h.tap(0, 200); h.tap(220, 390);
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.session.skipping, false, 'the second point cannot enter SKIP');
  assert.equal(h.session.effectSprite.id, 1, 'first point at X=0 is serviced');
  assert.equal(h.session.nativeEventPoint, null);
});

test('S19-02: the serviced slot accepts a point on the following event frame', () => {
  const h = openingHost();
  h.tap(20, 390); h.step();
  assert.equal(h.session.effectSprite.id, 1, 'the left-zone tap advances');
  h.tap(120, 200);
  assert.equal(h.session.delayTicks, 5);
  h.step();
  assert.equal(h.session.skipping, false);
  assert.equal(h.session.effectSprite.id, 1);
});

test('S19-02: a superseded host request cannot service an opening point', () => {
  const h = openingHost();
  h.tap(120, 200); h.c.request += 1; h.step();
  assert.equal(h.session.delayTicks, 4);
  assert.equal(h.session.effectSprite, null);
  assert.equal(h.session.nativeEventPoint, null);
});

test('S19-02: other packs retain immediate event touch routing', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = openingHost(pack);
    h.tap(120, 200);
    assert.equal(h.session.delayTicks, 0, `pack ${pack}`);
    h.tap(220, 390);
    assert.equal(h.session.skipping, true, `pack ${pack}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-quicksave-camera-glide.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-quicksave-camera-glide", async () => {
      const parse = __imp_1_parse;
const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const keydown = ast.body.find(node => node.type === 'ExpressionStatement'
  && node.expression.type === 'CallExpression'
  && node.expression.callee.type === 'MemberExpression'
  && node.expression.callee.object.name === 'document'
  && node.expression.callee.property.name === 'addEventListener'
  && node.expression.arguments[0]?.value === 'keydown');
assert.ok(keydown, 'the actual top-level gameplay keydown listener exists');
const keydownCallback = keydown.expression.arguments[1];

function fixture(cursorCameraTarget = null) {
  const now = Date.now();
  const snap = { mapId: 7, error: null, wait: null, select: null, cursorCameraTarget };
  const session = { gamePack: { id: 1 }, snapshot: () => snap };
  const timerRun = { running: true, endsAt: now + 600_000, remainingMs: 600_000, minutes: 10 };
  const writes = [];
  const cursorInput = { key: null, queueKey() { return true; } };
  const nativeMenu = { isOpen: () => false };
  const minimapController = { isOpen: () => false };
  const c = vm.createContext({
    ...quick,
    screen: 'game', splash: null, titleMenu: null, session, lastSnap: snap,
    halt: false, paused: false, mg: null, request: 1, timerRun,
    quickSaveGen: 0, quickSaveState: null, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    playtimeMs: 0, lastPlaytimeTick: now, retainedNativePlaytimePaused: false,
    // Approved ROP1-B70 (S18-08): processQuickSaveOpen samples the pack-1 playtime clock.
    gameTouchClock: () => Date.now(),
    nativeMenu, minimapController, menuAcquireQueue: [], transferDraft: null,
    nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    isEditableKeyTarget: () => false, isNativeActivatableTarget: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isRoomIdle: () => true, keyContextAllows: () => true,
    canSaveAt: () => ({ ok: true }), frameErrorOwnsGameplay: () => false,
    currentNativeCursorOwner: () => ({ input: cursorInput }),
    gate: { isCurrent: token => token === 1 }, QUICK_SLOT: 'quick',
    hideFrameError() {}, syncChrome() {}, stampQuickSavePaint() {},
    notify() {}, reportError(error) { throw error; },
    canvas: { setAttribute() {} },
    saveGame() { writes.push(true); },
  });
  const hostFunctions = extractHostFunctions(source, [
    'keyActionFor', 'requestQuickSave', 'saveToSlot', 'pendingQuickSaveIsCurrent',
    'processQuickSaveOpen', 'quickSaveOwnsInput', 'pauseTimer', 'timerRemainingMs',
  ]);
  installHostInputState(c);
  vm.runInContext(hostFunctions.source, c);
  c.auditKeydown = vm.runInContext(`(${source.slice(keydownCallback.start, keydownCallback.end)})`, c);
  return {
    c,
    writes,
    key() {
      const event = { key: '0', code: 'Digit0', target: { tagName: 'BODY' }, repeat: false,
        cancelable: true, preventDefault() { this.defaultPrevented = true; } };
      c.auditKeydown(event);
      return event;
    },
  };
}

test('actual Digit0 keydown cannot open Pack1 quicksave during a camera glide', () => {
  const gliding = fixture({ x: 120, y: 80 });
  gliding.key();
  assert.equal(gliding.c.pendingNativeQuickSave.keyboard, true);
  assert.equal(gliding.c.processQuickSaveOpen(gliding.c.request), false);
  assert.equal(gliding.c.quickSaveState, null);
  assert.equal(gliding.c.timerRun.running, true);
  assert.deepEqual(gliding.writes, []);

  const idle = fixture();
  idle.key();
  assert.equal(idle.c.processQuickSaveOpen(idle.c.request), true);
  assert.ok(idle.c.quickSaveState);
  assert.equal(idle.c.timerRun.running, false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-quicksave-process-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-quicksave-process-render", async () => {
      const parse = __imp_1_parse;
// Controlled host regression, not APK execution, physical storage, or pixel parity.
// Execute actual app functions, including the whole renderGame and pointer route.
// The renderer/storage boundaries are explicit spies; no production algorithm is copied.

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const keyup = ast.body.filter(n => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression' && n.expression.callee.type === 'MemberExpression'
  && n.expression.callee.object.name === 'document' && n.expression.callee.property.name === 'addEventListener'
  && n.expression.arguments[0]?.value === 'keyup');
assert.equal(keyup.length, 1, 'exactly one actual top-level gameplay keyup listener');
const keyupCallback = keyup[0].expression.arguments[1];
const keydown = ast.body.filter(n => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression' && n.expression.callee.type === 'MemberExpression'
  && n.expression.callee.object.name === 'document' && n.expression.callee.property.name === 'addEventListener'
  && n.expression.arguments[0]?.value === 'keydown');
assert.equal(keydown.length, 1, 'exactly one actual top-level gameplay keydown listener');
const keydownCallback = keydown[0].expression.arguments[1];
const noop = () => {};

function room() {
  const map = id => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } });
  const session = new GameSession({ mapsJson: { maps: [map(105), map(106)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } } });
  session.loadMap(105); session.drainEffects(); return session;
}

function fixture() {
  const { ctx: c } = makeRoomHost(extractRoomHost(source), modules, 240, 206);
  const session = room(), logs = { paints: [], roomPaints: [], writes: [], notices: [], errors: [],
    renders: [], ticks: [], didRenders: [], worldPoints: [], portraits: [], placed: [], cursors: [] };
  let now = 1000, frameCallback, busy = false, paintTask = Promise.resolve();
  const control = { failPrepare: false, failPaint: false, failWrite: false, beforePrepareReturn: null };
  const target = { private: true };
  const statusEl = { textContent: '' };
  Object.assign(c, quick, { session, maps: session.mapsById, GAME_PACK: { id: 1 }, request: 1,
    NativeCursorInput, isRoomIdle, resolveSceneLayout, describeCursor, viewportGeometry,
    screen: 'game', paused: false, halt: false, appHidden: false, mg: null, secondary: null,
    lastSnap: session.snapshot(), lastMapId: 105, miniLoaderOwner: null, pendingActions: [],
    pendingRoomTimerResume: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null, pendingNativeTitleReturn: null,
    menuRepaintWanted: null, menuTickCount: 0, MENU_CADENCE_MS: 50, nativeCursorOwner: null,
    quickSaveGen: 0, quickSaveState: null, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_RETRY_MS: 120, lastQuickRetry: 0,
    gameTickMs: 55, gameFrame: 7, lastTick: 1000, lastPlaytimeTick: 1000, lastMenuTick: 0, playtimeMs: 300,
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000 }, timerExpired: false,
    Date: { now: () => now }, fingerprint: 'fixture', QUICK_SLOT: 'quick', localStorage: {},
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    isUnconfirmedChoiceSnapshot, shortMenuLeafFor,
    // The real keydown listener acks a focused item-menu notice before
    // keyActionFor. This harness never opens the native menu (isOpen is
    // stubbed false in every test), so both production helpers short-circuit
    // to false here; the stubs assert that precondition and match it.
    ackFocusedItemNoticeEnter: () => {
      assert.equal(c.nativeMenu.isOpen(), false, 'quicksave harness never opens the item menu');
      return false;
    },
    ackFocusedCombineInstructionEnter: () => {
      assert.equal(c.nativeMenu.isOpen(), false, 'quicksave harness never opens the item menu');
      return false;
    },
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    frameErrorOwnsGameplay: () => false, canSaveAt: () => ({ ok: true }), isOrdinaryPopupAckEvent, isNativeActivatableTarget,
    isPhoneKeyEvent,
    gate: { isCurrent: token => token === c.request },
    paintOwner: { busy: () => busy, begin: () => { if (busy) return false; busy = true; return true; },
      isOwner: token => busy && token === c.request, finish: token => { if (token === c.request) busy = false; } },
    requestAnimationFrame: callback => { frameCallback = callback; return 1; },
    canvas: { setAttribute: noop, focus: noop }, syncChrome: noop, hideFrameError: noop,
    statusEl,
    notify: text => { logs.notices.push(text); statusEl.textContent = text; }, showFrameError: text => logs.errors.push(text),
    reportError: error => { throw error; }, pauseWithBoundary: error => { throw error; },
    nativeCursorPaintReceipt: () => null,
    finishNativeCursorPaint: receipt => logs.cursors.push(receipt),
    portraits: { step: () => logs.portraits.push(now) },
    placedSprites: { commit: (resourceId, rendered) => logs.placed.push({ resourceId, rendered }) },
    buildSceneState: () => ({ face: null, placedAdvances: [] }),
    syncChoiceOwner: () => null, paintSessionAcquisitionOverlay: async () => {}, INSPECT: false,
    noteGameTouchForGhostClick: noop, backGestureInstalled: false, unlockAudio: noop,
    pack1Gesture: { pointerDown: () => ({ admitted: true, flushed: [] }) },
    describeCommonNoticeDraw: plan => plan, menuUiText: (_id, fallback) => fallback,
    paintCommonNotice: (paintTarget, notice) => {
      assert.equal(paintTarget, target);
      if (control.failPaint) throw new Error('controlled notice paint failure');
      logs.paints.push({ clock: now, text: notice.text, phase: c.quickSaveState?.phase, frame: c.gameFrame });
    },
    saveGame: (_storage, slot, savingSession, options) => {
      logs.writes.push({ clock: now, slot, savingSession, options, frame: c.gameFrame });
      if (control.failWrite) throw new Error('controlled storage failure');
      return { saved: true };
    },
    renderer: { font: {}, invalidate: noop, present: noop,
      async render() { logs.roomPaints.push({ clock: now, frame: c.gameFrame }); return { status: 'painted' }; },
      async prepareScene() {
        if (control.failPrepare) throw new Error('controlled preparation failure');
        if (control.beforePrepareReturn) control.beforePrepareReturn();
        return { status: 'ready' };
      },
      commitPreparedScene(_prepared, { choice }) { choice(target); return { status: 'painted' }; },
    },
  });
  const names = ['requestQuickSave', 'processQuickSaveOpen', 'processQuickSaveRender',
    'quickSaveIsCurrent', 'pendingQuickSaveIsCurrent', 'failQuickSave', 'quickSaveOwnsInput', 'quickSavePhase',
    'requestQuickSavePaint', 'ackQuickSave', 'stampQuickSavePaint',
    'pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'timerRemainingMs', 'tickTimer',
    'nextTickAnchor', 'frameLoop', 'gameTouchClock', 'quickSaveRetryDue', 'currentNativeCursorOwner', 'syncNativeCursorMovementMode', 'releaseNativeRoomKey', 'saveToSlot', 'keyContextAllows',
    'openReferenceShortcut', 'openNativeMenu',
    'nativeTitleReturnOwnsInput', 'processNativeTitleReturn', 'consumeNativeWorldPoint', 'renderGame', 'routeCanvasPointer'];
  installHostInputState(c);
  vm.runInContext(extractHostFunctions(source, names).source, c);
  const actualConsumeNativeWorldPoint = c.consumeNativeWorldPoint;
  c.consumeNativeWorldPoint = () => {
    logs.worldPoints.push(now);
    return actualConsumeNativeWorldPoint();
  };
  const actualRenderGame = c.renderGame;
  c.auditKeyup = vm.runInContext(`(${source.slice(keyupCallback.start, keyupCallback.end)})`, c);
  c.auditKeydown = vm.runInContext(`(${source.slice(keydownCallback.start, keydownCallback.end)})`, c);
  c.renderGame = (token, receipt, scheduled) => {
    logs.renders.push({ clock: now, scheduled, frame: c.gameFrame });
    paintTask = actualRenderGame(token, receipt, scheduled); return paintTask;
  };
  const originalTick = session.tick.bind(session);
  session.tick = () => { logs.ticks.push(now); return originalTick(); };
  const originalDidRender = session.didRender.bind(session);
  session.didRender = () => { logs.didRenders.push(now); return originalDidRender(); };
  c.requestAnimationFrame(c.frameLoop);
  return { c, session, logs, control, statusEl,
    setTime: value => { now = value; },
    async frame(value) { now = value; assert.equal(typeof frameCallback, 'function'); const callback = frameCallback; frameCallback = null; callback(value); await paintTask; },
    async paint(scheduled = false) { await c.renderGame(c.request, null, scheduled); },
    async request(options) { await c.requestQuickSave(options); },
    touch(point = { x: 120, y: 200 }) {
      const event = { type: 'pointerdown', pointerType: 'touch', cancelable: true, preventDefault: noop };
      c.routeCanvasPointer(point, event); return event;
    },
    key(value = '0', code = 'Digit0') {
      const event = { key: value, code, target: { tagName: 'BODY' }, repeat: false, cancelable: true,
        defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      c.auditKeydown(event); return event;
    },
  };
}

test('Pack1 request reserves input; next Process pauses and first Render only presents SAVING', async () => {
  const h = fixture(), timer = h.c.timerRun;
  await h.request();
  assert.ok(h.c.pendingNativeQuickSave);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.timerRun, timer);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.logs.renders.length, 0);
  assert.equal(h.logs.writes.length, 0);
  await h.frame(1045);
  assert.equal(h.c.quickSaveState, null);
  await h.frame(1055);
  assert.equal(h.c.pendingNativeQuickSave, null);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 599945);
  assert.equal(h.c.quickSaveState.playtimeMs, 355);
  assert.equal(h.logs.writes.length, 0, 'first scheduled Render cannot write');
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.logs.paints.map(x => x.text), ['저장 중']);
  assert.equal(h.c.quickSavePaint.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
});

test('next scheduled Render writes once; DONE dwell advances MainFrame but holds clocks', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  const firstFrame = h.c.gameFrame, playtime = h.c.playtimeMs;
  await h.paint();
  assert.equal(h.logs.writes.length, 0, 'incidental render must not run ProcessSave');
  await h.frame(1100); assert.equal(h.logs.writes.length, 0);
  await h.frame(1110);
  assert.equal(h.logs.writes.length, 1);
  assert.equal(h.logs.writes[0].savingSession, h.session);
  assert.equal(h.logs.writes[0].options.timerRemainingMs, 599945);
  assert.equal(h.logs.writes[0].options.playtimeMs, 355);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.equal(h.c.gameFrame, firstFrame + 1);
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.logs.paints.map(x => x.text), ['저장 중', '저장 완료']);
  await h.frame(1165); await h.frame(1220);
  assert.equal(h.c.gameFrame, firstFrame + 3);
  assert.equal(h.c.timerRemainingMs(), 599945);
  assert.equal(h.c.playtimeMs, playtime);
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 DONE acknowledgement consumes once, preserving the surface and stopped clock until next Process', async () => {
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  const paints = h.logs.paints.length, renders = h.logs.renders.length;
  h.setTime(1120);
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.c.ackQuickSave(), false);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.logs.paints.length, paints);
  assert.equal(h.logs.renders.length, renders, 'ack cannot request an immediate room Render');
  await h.frame(1155); assert.equal(h.c.timerRun.running, false);
  await h.frame(1165);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 1165 + 599945);
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 DONE acknowledgement reinstalls the selected game period', async () => {
  // QuikSave_KeyPressed 0x5b73c..0x5b748 (state1) -> GameFrame_SetElementFunc
  // 0x3dbbc..0x3dbcc -> MyTimer_setFrameRateDefault 0x56740 loads the
  // selected fps from _mTimer+0x10; MyTimer_setFrameRate 0x566e8 stores the
  // interval. A hide/show left the 20fps surface rate (50ms) active, so the
  // acknowledged popup must restore the ordinary game period like the other
  // GameFrame_SetElementFunc installers.
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  assert.equal(h.c.frameLoop.nativeTimer.period, 55, 'the room runs the default 55ms');
  h.c.frameLoop.nativeTimer.period = 50;
  const deadline = h.c.frameLoop.nativeTimer.deadline;
  h.setTime(1120);
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.c.frameLoop.nativeTimer.period, 55);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, deadline,
    'the reserved callback is not rescheduled by installing GameFrame');
});

test('Pack1 actual DONE touch reserves until QuikSave Render; clocks resume only on the following Process', async () => {
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  const owner = h.c.quickSaveState, timer = h.c.timerRun, frame = h.c.gameFrame;
  const renders = h.logs.renders.length, paints = h.logs.paints.length;
  assert.deepEqual(h.logs.ticks, [1055], 'the save-opening Process completed one ordinary VM tick');
  h.setTime(1120); h.touch(); h.touch({ x: 1, y: 1 });
  assert.equal(h.c.quickSaveState, owner, 'pointer callback cannot transfer the owner');
  assert.equal(owner.pendingTouch, true, 'repeated touches reserve one acknowledgement');
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun, timer);
  assert.equal(timer.running, false);
  assert.equal(h.logs.renders.length, renders, 'raw touch cannot launch a room render');
  assert.equal(h.logs.roomPaints.length, 0);
  assert.equal(h.logs.paints.length, paints);
  await h.paint();
  assert.equal(h.c.quickSaveState, owner, 'incidental render cannot consume the reservation');
  await h.frame(1155);
  assert.equal(h.c.quickSaveState, owner);
  assert.equal(h.c.gameFrame, frame);

  // QuikSave_Render calls GameFrame_Render, not EventMgr_Render: the old
  // raw point is consumed, placed/cursor paint commits survive, while VM
  // didRender and portrait stepping must not run on the touch-closing frame.
  h.session.nativeCursorInput = new NativeCursorInput();
  h.session.nativeCursorInput.queuePoint({ x: 40, y: 80 });
  h.c.buildSceneState = () => ({ map: {}, face: { id: 1 }, placedAdvances: [{ resourceId: 17, rendered: 4 }] });
  const cursorReceipt = { marker: 'controlled successful cursor paint' };
  h.c.nativeCursorPaintReceipt = () => h.logs.cursors.length === 0 ? cursorReceipt : null;
  // The renderer spy now consumes the one-shot cursor at the real synchronous
  // map boundary, before returning its successful whole-frame receipt.
  const renderRoom = h.c.renderer.render;
  h.c.renderer.render = async scene => {
    scene.map?.nativeCursorPaint?.();
    return renderRoom(scene);
  };
  const renderOwners = [], actualProcessRender = h.c.processQuickSaveRender;
  h.c.processQuickSaveRender = token => {
    renderOwners.push({ owner: h.c.quickSaveState, running: h.c.timerRun.running,
      ticks: h.logs.ticks.length, frame: h.c.gameFrame });
    return actualProcessRender(token);
  };
  await h.frame(1165);
  assert.equal(renderOwners.length, 1);
  assert.equal(renderOwners[0].owner, owner, 'the next Process still belongs to QuikSave');
  assert.deepEqual({ ...renderOwners[0], owner: null }, { owner: null, running: false, ticks: 1, frame: frame + 1 });
  assert.equal(owner.pendingTouch, false);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 599945);
  assert.equal(h.c.playtimeMs, 355);
  assert.equal(h.c.pendingRoomTimerResume.session, h.session);
  assert.equal(h.c.pendingRoomTimerResume.timer, timer);
  assert.equal(h.c.pendingRoomTimerResume.playtime, true);
  assert.equal(h.c.menuRepaintWanted, null, 'that successful room paint consumes the return receipt');
  assert.deepEqual(h.logs.roomPaints, [{ clock: 1165, frame: frame + 1 }]);
  assert.equal(h.c.paintOwner.busy(), false);
  assert.equal(h.session.nativeCursorInput.point, null);
  assert.deepEqual(h.logs.worldPoints, []);
  assert.deepEqual(h.logs.ticks, [1055], 'touch-closing Process/Render adds no VM tick');
  assert.deepEqual(h.logs.didRenders, []);
  assert.equal(h.c.gameFrame % 3, 1, 'exercise a portrait-step eligible counter');
  assert.deepEqual(h.logs.portraits, []);
  assert.deepEqual(h.logs.placed, [{ resourceId: 17, rendered: 4 }]);
  assert.deepEqual(h.logs.cursors, [cursorReceipt]);
  assert.equal(h.logs.paints.length, paints, 'the closing render paints no DONE notice');
  assert.equal(h.logs.writes.length, 1);
  await h.frame(1219);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.playtimeMs, 355);
  await h.frame(1220);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 1220 + 599945);
  assert.equal(h.c.timerRemainingMs(), 599945);
  assert.equal(h.c.playtimeMs, 355, 'resume Process establishes the anchor without dwell accrual');
  assert.deepEqual(h.logs.ticks, [1055, 1220]);
  assert.deepEqual(h.logs.didRenders, [1220]);
  await h.frame(1275);
  assert.equal(h.c.timerRemainingMs(), 599890);
  assert.equal(h.c.playtimeMs, 410);
  assert.equal(h.logs.writes.length, 1, 'touch acknowledgement cannot repeat storage');
});

test('Pack1 SAVING and unprojectable touches never become a later DONE acknowledgement', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  h.touch();
  assert.notEqual(h.c.quickSaveState.pendingTouch, true);
  await h.frame(1110);
  h.touch(null); h.touch({ x: NaN, y: 200 });
  assert.notEqual(h.c.quickSaveState.pendingTouch, true);
  await h.frame(1165);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.logs.roomPaints.length, 0);
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 failed DONE presentation rejects touch and cannot replay it after recovery', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  h.control.failPaint = true; await h.frame(1110);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.notEqual(h.c.quickSavePaint.phase, quick.QUICKSAVE_PHASE_DONE);
  h.touch();
  assert.notEqual(h.c.quickSaveState.pendingTouch, true);
  h.control.failPaint = false; await h.frame(1165); await h.frame(1220);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.logs.roomPaints.length, 0);
  h.touch(); await h.frame(1275);
  assert.equal(h.c.quickSaveState, null, 'a new post-presentation touch is required');
  assert.equal(h.logs.roomPaints.length, 1);
  assert.equal(h.logs.writes.length, 1);
});

for (const [name, replace] of [
  ['request', h => { h.c.request += 1; }],
  ['session', h => { h.c.session = room(); }],
  ['generation', h => { h.c.quickSaveGen += 1; }],
  ['timer', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['map', h => { h.session.loadMap(106); h.session.drainEffects(); }],
]) test(`Pack1 queued touch cannot acknowledge after ${name} replacement`, async () => {
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  h.touch(); const owner = h.c.quickSaveState;
  assert.equal(owner.pendingTouch, true);
  replace(h); await h.paint(true);
  assert.equal(h.c.quickSaveState, owner);
  assert.equal(owner.pendingTouch, true, 'stale Render cannot consume a different owner');
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.menuRepaintWanted, null);
  assert.equal(h.logs.roomPaints.length, 0);
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 busy compositor retains the touch reservation for a real owned Render', async () => {
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  h.touch(); const owner = h.c.quickSaveState;
  assert.equal(h.c.paintOwner.begin(h.c.request), true);
  await h.paint(true);
  assert.equal(h.c.quickSaveState, owner);
  assert.equal(owner.pendingTouch, true);
  assert.equal(h.c.pendingRoomTimerResume, null);
  h.c.paintOwner.finish(h.c.request); await h.frame(1165);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.logs.roomPaints.length, 1);
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 keyboard ACK supersedes a queued touch without postponing the next Process resume', async () => {
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  h.setTime(1120); h.touch();
  h.key('Enter', 'Enter');
  assert.equal(h.c.quickSaveState, null, 'keyboard callback retains its immediate owner transition');
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.logs.roomPaints.length, 0);
  await h.frame(1165);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 1165 + 599945);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.deepEqual(h.logs.didRenders, [1165], 'this is a GameFrame Render, not the obsolete QuikSave owner');
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 zero-gas ACK holds playtime through the next Process and accrues only afterward', async () => {
  const h = fixture();
  h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  await h.request(); await h.frame(1055); await h.frame(1110);
  assert.equal(h.logs.writes.length, 1);
  assert.equal(h.logs.writes[0].options.timerRemainingMs, 0);
  assert.equal(h.c.playtimeMs, 355);
  h.setTime(1120); h.key('Enter', 'Enter');
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.pendingRoomTimerResume.playtime, true);
  await h.frame(1155);
  assert.equal(h.c.playtimeMs, 355, 'ACK-to-Process dwell is not playtime without a gas timer');
  await h.frame(1165);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 0);
  assert.equal(h.c.lastPlaytimeTick, 1165);
  assert.equal(h.c.playtimeMs, 355, 'the resume Process only establishes the playtime anchor');
  await h.frame(1220);
  assert.equal(h.c.playtimeMs, 410, 'the following tick accrues its normal 55 ms');
  assert.equal(h.logs.writes.length, 1);
});

test('Pack1 DONE key ACK then a new 0 before Process resumes clocks before the next save pause', async () => {
  const h = fixture(); h.key(); await h.frame(1055); await h.frame(1110);
  const firstWrite = h.logs.writes[0], stoppedTimer = h.c.timerRun;
  assert.equal(h.logs.writes.length, 1);
  h.key('Enter', 'Enter');
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.pendingRoomTimerResume.timer, stoppedTimer);
  h.setTime(1120); h.key();
  assert.equal(h.c.pendingNativeQuickSave.timer, stoppedTimer);
  assert.equal(h.c.pendingNativeQuickSave.keyboard, true);
  const order = [], resume = h.c.resumeTimer, pause = h.c.pauseTimer;
  h.c.resumeTimer = () => {
    order.push(['resume-before', h.c.timerRun.running]);
    resume();
    order.push(['resume-after', h.c.timerRun.running]);
  };
  h.c.pauseTimer = () => {
    order.push(['pause-before', h.c.timerRun.running, h.c.lastPlaytimeTick, h.c.playtimeMs]);
    pause();
  };
  await h.frame(1165);
  assert.deepEqual(order, [['resume-before', false], ['resume-after', true], ['pause-before', true, 1165, 355]]);
  assert.equal(h.c.pendingNativeQuickSave, null);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  assert.equal(h.c.quickSaveState.timer, h.c.timerRun);
  assert.notEqual(h.c.timerRun, stoppedTimer, 'same-Process admission follows the replacement timer');
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), firstWrite.options.timerRemainingMs);
  assert.equal(h.c.quickSaveState.playtimeMs, firstWrite.options.playtimeMs);
  assert.equal(h.c.playtimeMs, 355, 'the 55 ms after DONE ACK must not be added');
  assert.equal(h.logs.writes.length, 1, 'the second SAVING presentation cannot write yet');
  await h.frame(1220); await h.frame(1275);
  assert.equal(h.logs.writes.length, 2, 'exactly one new write, without a DONE-dwell retry');
  assert.equal(h.logs.writes[1].options.timerRemainingMs, firstWrite.options.timerRemainingMs);
  assert.equal(h.logs.writes[1].options.playtimeMs, firstWrite.options.playtimeMs);
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.logs.paints.map(x => x.text), ['저장 중', '저장 완료', '저장 중', '저장 완료', '저장 완료']);
});

test('duplicate reserved input never replaces the owner or adds a save', async () => {
  const h = fixture(); await h.request(); const owner = h.c.pendingNativeQuickSave;
  await h.request(); assert.equal(h.c.pendingNativeQuickSave, owner);
  await h.frame(1055); await h.request(); await h.frame(1110);
  assert.equal(h.logs.writes.length, 1);
});

test('actual keydown reserves without pause; a later phone key replaces it before Process', async () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70 keeps raw 48; Digit7 replaces it, and Digit0 keyup does not clear raw 55.
  const h = fixture(); h.key();
  assert.equal(h.c.pendingNativeQuickSave.keyboard, true);
  h.key('7', 'Digit7');
  assert.equal(h.c.pendingNativeQuickSave, null);
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 55);
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.logs.renders.length, 0);
  h.c.auditKeyup({ key: '0', code: 'Digit0' });
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 55);
  h.c.auditKeyup({ key: '7', code: 'Digit7' });
  // Approved ROP1-B90 (S05-12): the key-up lands before any Process saw the
  // press, so the notebook key and its reservation stay for the next Process.
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 55);
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.logs.writes.length, 0);
});

test('Pack1 actual Digit0 drops during cursor-camera glide; idle camera still opens', async () => {
  const gliding = fixture();
  const snapshot = gliding.session.snapshot.bind(gliding.session);
  gliding.session.snapshot = () => ({ ...snapshot(), cursorCameraTarget: { x: 120, y: 80 } });
  gliding.key('0', 'Digit0');
  assert.equal(gliding.c.pendingNativeQuickSave.keyboard, true);
  await gliding.frame(1055);
  await gliding.frame(1110);
  assert.equal(gliding.c.quickSaveState, null);
  assert.equal(gliding.c.timerRun.running, true);
  assert.equal(gliding.logs.writes.length, 0);

  const idle = fixture();
  idle.key('0', 'Digit0');
  await idle.frame(1055);
  assert.equal(idle.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  assert.equal(idle.c.timerRun.running, false);
  await idle.frame(1110);
  assert.equal(idle.logs.writes.length, 1);
});

// GameFrame_KeyReleased 0x3d038..0x3d048 clears the stored raw48 even
// when GameFrame_Render synthesized it from a touch rather than a key-down.
test('actual keyup keeps a stored semantic click save key the Process has not seen', async () => {
  // Approved ROP1-B90 (S05-12): GameFrame_KeyReleased 0x3d048 used to drop the
  // press here; the port latches it and the next Process still opens the save.
  const h = fixture(); await h.request(); const owner = h.c.pendingNativeQuickSave;
  assert.equal(owner.keyboard, false);
  h.c.auditKeyup({ key: '0', code: 'Digit0' });
  assert.equal(h.c.pendingNativeQuickSave, owner);
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 48);
  await h.frame(1055);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  assert.equal(h.c.pendingNativeQuickSave, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.logs.writes.length, 0);
});

// QuikSave_KeyPressed 0x5b724 only tests _saveStep == 1 and then calls
// GameFrame_SetElementFunc 0x3dbbc + keyPressPopupMsg(-5) at 0x5b748:
// the delivered key value is ignored, so completed state1 acknowledges on
// ANY key. MainActivity.toWipiKey (dex 0x3d634) forwards KEYCODE_ENTER as
// -5 and the Android host has no DOM focus concept, so a focused web
// chrome button (the 퀵세이브 button just clicked) must not swallow it.
function focusedButtonKey(h, key, code) {
  const button = { tagName: 'BUTTON', isConnected: true, disabled: false };
  if (h.c.document && typeof h.c.document === 'object') h.c.document.activeElement = button;
  const event = { key, code, target: button, activeElement: button, repeat: false,
    cancelable: true, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; } };
  h.c.auditKeydown(event);
  return event;
}

test('S08-V02 completed QuikSave acknowledges Enter/Space on a focused chrome button', async () => {
  for (const [key, code] of [['Enter', 'Enter'], [' ', 'Space']]) {
    const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
    assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
    const event = focusedButtonKey(h, key, code);
    assert.equal(event.defaultPrevented, true, `${key} is consumed by the owner, not the button`);
    assert.equal(h.c.quickSaveState, null, `${key} acknowledges the DONE popup`);
    await h.frame(1165);
    assert.equal(h.c.timerRun.running, true, 'the ordinary owner resumes after Process');
  }
});

test('S08-V02 saving QuikSave consumes Enter/Space on a focused chrome button', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  const event = focusedButtonKey(h, 'Enter', 'Enter');
  assert.equal(event.defaultPrevented, true, 'saving state still consumes the key');
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE,
    'saving frame stays up; the key cannot activate the chrome button');
  assert.equal(h.logs.writes.length, 0);
});

for (const [name, replace] of [
  ['request', h => { h.c.request = 2; }],
  ['session', h => { h.c.session = room(); h.c.maps = h.c.session.mapsById; h.c.lastSnap = h.c.session.snapshot(); }],
  ['timer', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['map', h => { h.session.loadMap(106); h.session.drainEffects(); h.c.lastSnap = h.session.snapshot(); }],
]) test(`a pending save cannot pause or store a replacement ${name}`, async () => {
  const h = fixture(); await h.request(); replace(h);
  await h.frame(1055);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.pendingNativeQuickSave, null);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.logs.writes.length, 0);
});

test('failed SAVING private paint cannot produce a receipt, write, or acknowledgement', async () => {
  const h = fixture(); h.control.failPaint = true;
  await h.request(); await h.frame(1055); await h.frame(1110);
  assert.equal(h.logs.writes.length, 0);
  assert.equal(h.c.quickSavePaint.seq, 0);
  assert.equal(h.c.ackQuickSave(), false);
  h.control.failPaint = false; await h.frame(1165);
  assert.equal(h.logs.writes.length, 0, 'recovered SAVING frame precedes storage');
  await h.frame(1220); assert.equal(h.logs.writes.length, 1);
});

test('failed DONE paint retains its single write and cannot acknowledge until actual recovery paint', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  h.control.failPaint = true; await h.frame(1110);
  assert.equal(h.logs.writes.length, 1);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.equal(h.c.ackQuickSave(), false);
  await h.frame(1165); assert.equal(h.logs.writes.length, 1);
  h.control.failPaint = false; await h.frame(1220);
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.logs.writes.length, 1);
});

test('session replacement during SAVING preflight never emits a receipt or permits a write', async () => {
  const h = fixture(); await h.request();
  h.control.beforePrepareReturn = () => { h.c.session = room(); };
  await h.frame(1055);
  assert.equal(h.logs.paints.length, 0);
  assert.equal(h.c.quickSavePaint.seq, 0);
  h.control.beforePrepareReturn = null;
  await h.frame(1110);
  assert.equal(h.logs.writes.length, 0);
});

test('storage failure retires only the failed save and never synthesizes DONE', async () => {
  const h = fixture(); await h.request(); await h.frame(1055);
  h.control.failWrite = true; await h.frame(1110);
  assert.equal(h.logs.writes.length, 1);
  assert.equal(h.c.quickSaveState, null);
  assert.equal(h.c.ackQuickSave(), false);
  // S24-04: the panel shows the fixed Korean sentence (exception to console only).
  assert.ok(h.logs.errors.some(x => x.includes('저장을 실패했습니다.')));
  assert.ok(!h.logs.errors.some(x => /controlled storage failure/.test(x)));
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  // Negative oracle (S08-02 review): the whole paint sequence is only the
  // SAVING notice, so a stale completion popup after a failed write fails.
  assert.deepEqual(h.logs.paints.map(x => x.text), ['저장 중']);
});

test('other-pack legacy acknowledgement still resumes and requests its immediate repaint', () => {
  const h = fixture(); h.c.session.gamePack = { id: 2 }; h.c.GAME_PACK = { id: 2 };
  h.c.timerRun = { ...h.c.timerRun, running: false };
  // Deliberately seeded post-write receipt: this test covers only legacy ACK,
  // not the storage/presentation chain (the Pack1 tests above execute that chain).
  h.c.quickSaveGen = 4;
  h.c.quickSaveState = { gen: 4, phase: quick.QUICKSAVE_PHASE_DONE, session: h.session, token: 1 };
  h.c.quickSavePaint = { gen: 4, seq: 2, phase: quick.QUICKSAVE_PHASE_DONE };
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.logs.renders.length, 1);
});

test('S06-01 pack1 acknowledge clears #status with the quick-save frame (QuikSave_Render 0x5b934 -> QuitMenu_ProcessSave 0x5b8d4)', async () => {
  // Native rule: QuikSave_Render 0x5b934 calls QuitMenu_ProcessSave 0x5b8d4,
  // which at 0x5b910..0x5b91c installs setPopupMsg(0, 0x1e, 0x50) (RTGM30
  // '저장완료') and at 0x5b924 sets state 1; QuikSave_KeyPressed 0x5b724
  // retires that popup. The pack-1 #status mirror carries exactly that
  // popup text while it is up, so on acknowledge it clears with the frame.
  // This drives the real request/process/ack production path.
  const h = fixture(); await h.request(); await h.frame(1055); await h.frame(1110);
  // Approved ROP1-B381 (S08-02) retarget: the status mirror publishes exactly the spaced popup text.
  assert.equal(h.statusEl.textContent, '저장 완료', 'DONE popup mirrors to #status');
  h.setTime(1120);
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.statusEl.textContent, '', 'acknowledge retires the popup, #status clears with the frame');
});

test('S06-01 pack1 #status follows the presented popup (saving, held DONE, recovered DONE)', async () => {
  // Native rule: QuikSave_OnMsgOpen 0x5b774 installs RTGM29 '저장중' at 0x5b794..0x5b7a0
  // and QuitMenu_ProcessSave 0x5b8d4 switches to RTGM30 '저장완료' at 0x5b90c..0x5b924
  // before drawPopupMsg 0x5b954. #status must equal the last successfully presented
  // popup, not a pre-composition announcement.
  const h = fixture(); await h.request(); await h.frame(1055);
  // Approved ROP1-B381 (S08-02) retarget: the status mirror publishes exactly the spaced popup text.
  assert.equal(h.logs.paints.at(-1)?.text, '저장 중');
  assert.equal(h.statusEl.textContent, '저장 중', 'SAVING presented mirrors to #status');
  assert.equal(h.logs.writes.length, 0);
  h.control.failPaint = true; await h.frame(1110);
  assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
  assert.equal(h.logs.paints.at(-1)?.text, '저장 중', 'failed DONE retains the SAVING frame');
  assert.equal(h.statusEl.textContent, '저장 중', 'held DONE cannot announce 저장 완료');
  assert.equal(h.c.ackQuickSave(), false);
  assert.equal(h.statusEl.textContent, '저장 중');
  h.control.failPaint = false; await h.frame(1165);
  assert.equal(h.logs.paints.at(-1)?.text, '저장 완료');
  assert.equal(h.statusEl.textContent, '저장 완료', 'recovered DONE mirrors to #status');
  assert.equal(h.logs.writes.length, 1);
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.statusEl.textContent, '', 'acknowledge clears with the frame');
});

test('S06-01 packs 2-6 keep #status text on quick-save acknowledge', () => {
  // Same acknowledge production path with a legacy (non-nativePack1) owner:
  // the port's '저장완료 (slot)' text stays in #status.
  const h = fixture(); h.c.session.gamePack = { id: 2 }; h.c.GAME_PACK = { id: 2 };
  h.c.timerRun = { ...h.c.timerRun, running: false };
  h.c.quickSaveGen = 4;
  h.c.quickSaveState = { gen: 4, phase: quick.QUICKSAVE_PHASE_DONE, session: h.session, token: 1 };
  h.c.quickSavePaint = { gen: 4, seq: 2, phase: quick.QUICKSAVE_PHASE_DONE };
  h.statusEl.textContent = '저장완료 (quick)';
  assert.equal(h.c.ackQuickSave(), true);
  assert.equal(h.statusEl.textContent, '저장완료 (quick)', 'packs 2-6 keep their texts');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
