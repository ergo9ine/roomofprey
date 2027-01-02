// Consolidated unit suite (21 source files): tests/unit/rop1/rop1-host-input-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { minimapAddress } from '../../../src/platform/classic/minimap.js';
import { CHOICE_SOFTKEY_ZONE, choiceRequestFor, createChoicePaintTracker, isChoiceSoftkeyPoint, isSameChoiceReceipt, isSameOwnerSession, isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../../../src/packs/rop1/domain/native-choice-state.js';
import { armCombineSlot, checkNativeCursorContact, combineItems, inspectItem, isRoomIdle, listInventory, NativeCursorInput as __imp_2_NativeCursorInput, openTransferSlot, transferItemTo, unlockedCharacters, useItemOn } from '../../../src/packs/rop1/application/player-actions.js';
import * as playerActions from '../../../src/packs/rop1/application/player-actions.js';
import { createProfile, importProfile } from '../../../src/platform/classic/profile.js';
import * as registry from '../../../src/game/registry.js';
import { getSwitchEvent, insertItem, setSwitchChar, setSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { buildNativeChoicePlan, validateNativeChoiceAssets } from '../../../src/packs/rop1/presentation/render/native-choice.js';
import { describeCommonNoticeDraw, paintCommonNotice } from '../../../src/packs/rop1/presentation/render/native-common-notice.js';
import { resolveCursorMode } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import * as cursorModule from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { hitTestHudBottom, HUD_ANCHOR_RIGHT_BOTTOM, HUD_CHILD_DIMS, HUD_RIGHT_LABEL, HUD_SKIP_LABEL, paintTimerReadout, timerDigitDraws } from '../../../src/platform/classic/native-hud.js';
import { buildCharacterOverviewOps, buildKeywordOverviewOps, buildOptionsOverviewOps, captureCharLeafForOverview, captureKeywordLeafForOverview, initOverviewPresentation, overviewFullInitialize } from '../../../src/packs/rop1/presentation/render/native-menu-overview.js';
import { describeNativeMenuDraw, validateNativeMenuAssets } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { characterDetailPlan, characterListPlan, createRecordingAdapter, paintPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import * as rendererModule from '../../helpers/legacy-canvas2d-renderer.js';
import { dialogueLayout } from '../../../src/platform/classic/scene.js';
import { drawLaidOutPage, layoutText } from '../../../src/platform/classic/text.js';
import { bgmAudio, groupChildren, loadManifest, singleImage } from '../../../src/resources/assets.js';
import { getKeywordCategory, getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import * as catalogModule from '../../../src/resources/catalogs.js';
import { loadLinkedText } from '../../../src/resources/linked-text.js';
import { resolveInitialBg } from '../../../src/resources/maps.js';
import { canSaveAt, fingerprintOf, loadGame, peekSave, QUICK_SLOT, saveGame } from '../../../src/packs/rop1/application/saves.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { isOrdinaryPopupAckEvent } from '../../../src/packs/rop1/presentation/ui/native-acquisition.js';
import { createNativeChoice, pointInRowInclusive } from '../../../src/packs/rop1/presentation/ui/native-choice.js';
import { createNativeCredits } from '../../../src/packs/rop1/presentation/ui/native-credits.js';
import { choiceTabAvailable, createNativeMenu, inCancel, inOverviewContent, menuQueueEntryValid, mountNativeMenuLayer, NATIVE_MENU, overviewTabAt, popupAt, resolveMenuAction, slotAt, slotPos } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { keyForEvent } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { isPhoneKeyEvent } from '../../../src/packs/rop1/presentation/ui/native-phone-keys.js';
import * as quick from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import { advanceOwner, buildCharacterRows, buildKeywordEnabledIds, characterDetailKey, characterDetailTouch, characterListKey, characterListTouch, createCharacterDetail, createCharacterList, createHelpMenu, createKeywordDetail, createKeywordMenu, createMenuOwner, createOptionsMenu, createQuitMenu, isLiveFor, keywordCategoryZone, keywordTouch, mountCharacterDetail, mountCharacterList, mountHelpMenu, mountKeywordDetail, mountKeywordMenu, mountOptionsMenu, mountQuitMenu, restampState, scrollBarHalfRects } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { shouldInterceptGameAction } from '../../../src/packs/rop1/presentation/ui/native-terminal-controller.js';
import { isNativeActivatableTarget } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { loadDialogueChoiceModules } from '../../../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { catalogCharacterData, makeRecordingRenderer, makeRoomHost } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { itemNoticeKeyDecision } from '../../../src/packs/rop1/adapters/input-router.js';
import { createAudioOwner } from '../../../src/packs/rop1/adapters/audio.js';
import { installRop1RoomPaintLane } from '../../../src/packs/rop1/adapters/room-paint.js';
import { LEFT_SOFTKEY_ZONE, isLeftSoftkeyPoint, NATIVE_EFFECT_HANDLES, SFX_GATED_BY_SFX_OPTION } from '../../../src/packs/rop1/adapters/state.js';
import { createRop1HostContext, disposeRop1HostContext, makeStubCtx, makeStubRenderer, pointer, readRop1HostFile } from '../../helpers/rop1-host-test-harness.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { makeS05TouchHost } from '../../helpers/s05-touch-host.js';
import { inventoryHost } from '../../helpers/s11-inventory-host.js';
import { menuDocument } from '../../helpers/s11-menu-dom.js';import { parse as __imp_1_parse } from 'acorn';
import { parse as __imp_0_parse } from 'espree';
import assert from 'node:assert/strict';
import fs, { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop1-s07-panels-landmark.test.js ---
await __suiteDescribe("rop1-s07-panels-landmark", async () => {
/** S07-V01: the empty #panels shell is no named landmark in pack-1 normal play.
 * No native frame shows "게임 메뉴" (the bytes occur in neither
 * libroomofprey1.arm32 nor data.vfs.mp3); HandsOnFrame_Render 0x490cc draws
 * two logos only, TitleFrame_Render 0x5de7c draws "1.0.0" and the touch
 * prompt only. ?inspect=1 diagnostics and packs 2-6 keep the name.
 */

function runChrome({ packId, inspect, bare = false, documentMode = 'undefined' }) {
  const button = () => ({
    hidden: false,
    disabled: false,
    tabIndex: 0,
    setAttribute() {},
    removeAttribute() {},
  });
  const panelsEl = {
    attrs: { 'aria-label': '게임 메뉴' },
    hidden: false,
    removeAttribute(key) { delete this.attrs[key]; },
    setAttribute(key, value) { this.attrs[key] = value; },
    querySelectorAll() { return []; },
  };
  const liveEl = { textContent: 'old', dataset: {} };
  const stats = { lookups: 0, panelSyncs: 0 };
  const buttons = {
    titleBtn: button(),
    startBtn: button(),
    newcycleBtn: button(),
    pauseBtn: button(),
    bagBtn: button(),
    charsBtn: button(),
    keywordsBtn: button(),
    quicksaveBtn: button(),
    minimapBtn: button(),
    nextBtn: button(),
    soundBtn: button(),
    fullBtn: button(),
  };
  let doc = null;
  const buttonById = {
    'btn-title': buttons.titleBtn,
    'btn-start': buttons.startBtn,
    'btn-newcycle': buttons.newcycleBtn,
    'btn-pause': buttons.pauseBtn,
    'btn-bag': buttons.bagBtn,
    'btn-chars': buttons.charsBtn,
    'btn-keywords': buttons.keywordsBtn,
    'btn-quicksave': buttons.quicksaveBtn,
    'btn-minimap': buttons.minimapBtn,
    'btn-next': buttons.nextBtn,
    'btn-sound': buttons.soundBtn,
    'btn-full': buttons.fullBtn,
  };
  if (documentMode === 'good') {
    doc = {
      activeElement: null,
      addEventListener() {},
      removeEventListener() {},
      getElementById(name) {
        if (name !== 'panels') return buttonById[name] ?? null;
        stats.lookups++;
        return panelsEl;
      },
    };
  } else if (documentMode === 'strict') {
    doc = {
      activeElement: null,
      addEventListener() {},
      removeEventListener() {},
      getElementById(name) {
        if (name !== 'panels') return buttonById[name] ?? null;
        stats.lookups++;
        throw Error(`Unsupported document lookup: ${name}`);
      },
    };
  }
  const dom = { ...buttons, live: liveEl };
  if (!bare) dom.panels = panelsEl;
  if (doc) dom.canvas = { ownerDocument: doc };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId },
    INSPECT: inspect,
    search: inspect ? '?inspect=1' : '',
    screen: 'splash',
    catalogs: {},
    request: 1,
    lastSnap: null,
    dom,
    doc,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ open: false, notice: null }) },
    syncTitleLayer: () => { stats.panelSyncs++; },
  });
  try {
    if (bare && c.state?.dom) c.state.dom.panels = null;
    stats.lookups = 0;
    c.syncChrome();
  } finally {
    disposeRop1HostContext(c);
  }
  panelsEl.__stats = stats;
  return panelsEl;
}

describe('S07-V01 empty game-menu landmark', () => {
  it('pack-1 normal play: no "게임 메뉴" landmark while the shell holds no panel', () => {
    const panelsEl = runChrome({ packId: 1, inspect: false });
    assert.equal(panelsEl.attrs['aria-label'], undefined, 'no named landmark');
    assert.equal(panelsEl.hidden, true, 'empty shell out of the tree');
  });

  it('?inspect=1 keeps the diagnostic name', () => {
    const panelsEl = runChrome({ packId: 1, inspect: true });
    assert.equal(panelsEl.attrs['aria-label'], '게임 메뉴', 'diagnostics keep the name');
  });

  it('packs 2-6 keep the name', () => {
    const panelsEl = runChrome({ packId: 2, inspect: false });
    assert.equal(panelsEl.attrs['aria-label'], '게임 메뉴', 'packs 2-6 keep the name');
  });

  // Review 4: the S07-V01 block must be self-contained so an extracted
  // syncChrome (test harnesses without the module scope) never throws.
  it('extracted syncChrome without panelsEl or document never throws', () => {
    assert.doesNotThrow(() => runChrome({ packId: 1, inspect: false, bare: true }));
    assert.doesNotThrow(() => runChrome({ packId: 2, inspect: false, bare: true }));
  });

  // Review 5: resolution stays inside GAME_PACK.id === 1, null-safe and
  // best-effort, so packs 2-6 do zero #panels lookups and an extracted
  // pack 2-6 call still reaches syncPanels().
  it('packs 2-6 do zero fallback #panels lookups and still reach syncPanels', () => {
    let panelsEl = runChrome({ packId: 2, inspect: false, bare: true, documentMode: 'good' });
    assert.equal(panelsEl.__stats.lookups, 0, 'pack 2 must not query #panels');
    assert.equal(panelsEl.__stats.panelSyncs, 1, 'pack 2 still syncs panels');
    assert.equal(panelsEl.attrs['aria-label'], '게임 메뉴', 'packs 2-6 keep the name');

    panelsEl = runChrome({ packId: 2, inspect: false, bare: true, documentMode: 'strict' });
    assert.equal(panelsEl.__stats.lookups, 0, 'strict document never queried for pack 2');
    assert.equal(panelsEl.__stats.panelSyncs, 1, 'pack 2 still syncs panels');

    panelsEl = runChrome({ packId: 2, inspect: false, bare: true, documentMode: 'null' });
    assert.equal(panelsEl.__stats.lookups, 0, 'null document never dereferenced for pack 2');
    assert.equal(panelsEl.__stats.panelSyncs, 1, 'pack 2 still syncs panels');
  });

  it('pack 1 with null or strict document never throws and still reaches syncPanels', () => {
    let panelsEl = runChrome({ packId: 1, inspect: false, bare: true, documentMode: 'null' });
    assert.equal(panelsEl.__stats.panelSyncs, 1, 'null document is safe');

    panelsEl = runChrome({ packId: 1, inspect: false, bare: true, documentMode: 'strict' });
    assert.equal(panelsEl.__stats.panelSyncs, 1, 'throwing lookup is best-effort');

    panelsEl = runChrome({ packId: 1, inspect: false, bare: true, documentMode: 'good' });
    assert.equal(panelsEl.__stats.lookups, 1, 'pack 1 fallback resolves #panels');
    assert.equal(panelsEl.attrs['aria-label'], undefined, 'fallback target loses the name');
  });
});
});

// --- tests/rop1-s08-01-minigame-inherited-bgm-unmute.test.js ---
await __suiteDescribe("rop1-s08-01-minigame-inherited-bgm-unmute", async () => {
// S08-01 regression fix: for minigames 0 and 2, which INHERIT the room BGM,
// unmute after a muted entry must restore the inherited selection.
//
// Native APK:
// - MiniGame_LoadRes 0x561d0 calls releaseMap 0x50b70 at 0x561d8 (releasing
//   the room BGM handle via SM_ReleaseBgSnd 0x50bdc -> res_freeBGMSound 0x5c62c).
// - ID0 (wall) and ID2 (picture) select no new music; both join MiniGame_Initialize
//   at 0x56270 and SM_PlayBg(1) at 0x56274..0x56278.
// - SM_PlayBg 0x5c76c tail-calls PlayBgmSound 0x5c6c4 with the retained _iBgIdx.
//   With no live clip, 0x5c724..0x5c748 records pending playback for _iBgIdx.
// - Every minigame frame, MiniGame_Render 0x55728 calls SM_checkAndPlayBgm 0x5cab8
//   -> CheckAndPlayBGM 0x5c9f0.
// - CheckAndPlayBGM 0x5ca8c..0x5ca9c reloads the pending clip on the first check
//   via res_loadBGMSound 0x5ca88; the next check at 0x5ca3c..0x5ca54 calls
//   PlayBgmSound -> MC_mdaPlay 0x5c718, starting looping playback in 2 checks.
// - For room transitions while muted, LoadBGMSound 0x5c8f4 stores the new selection in _iBgIdx
//   at 0x5c9a4/0x5c9ac even when playback is not initiated; entering an inherited minigame
//   retains that room's selected BGM index.
// - Approved ROP1-B110 preserves an already-live inherited clip across unmuted entry.
// - S16-V01 continues to ensure minigames that select their own track (e.g. ID4 BG02)
//   play that track.

const manifest = loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')), { base: '/' });
const map = (id, musicId, entry, func = '') => ({
  id, musicId, imageId: 0, doors: [],
  conditions: { chunks: [{ id: 0, hex: entry }] },
  functions: { chunks: [{ id: 0, hex: func }] },
  strings: { entries: [] },
});
const maps = [map(0, 2, 'fd0201'), map(1, 3, 'fd0301'), map(105, 7, 'fd0701')];
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

function fixture(pack = 1) {
  let now = 100000, noticeSeq = 0;
  const calls = [], players = [], notices = [];
  const session = new GameSession({
    gamePack: registry[`ROP${pack}_PACK`],
    mapsJson: { maps },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  const noop = () => {};
  const { doc } = menuDocument();
  const panelMinigame = doc.createElement('div');
  panelMinigame.nodeType = 1;
  panelMinigame.id = 'panel-minigame';
  const host = { current: null };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack, audio: null },
    session,
    manifest,
    request: 1,
    gate: {
      generation: 1,
      issue() { return host.current?.request ?? 1; },
      current() { return host.current?.request ?? 1; },
      isCurrent: token => token === host.current?.request,
    },
    screen: 'game',
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: false,
    pendingScriptBgm: null,
    notify: message => { noticeSeq++; notices.push({ clock: now, message }); },
    soundBtn: { textContent: '', setAttribute: noop },
    timerRun: { running: false, remainingMs: 0, minutes: 0 }, mg: null, paused: false, halt: false, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, pendingQuickSaveIsCurrent: () => false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null,
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    consumeNativeChoicePoint: noop,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false, timerExpired: false,
    placedSprites: { reset: noop }, portraits: { reset: noop }, lastPlacedMapId: null, lastSnap: null, lastMapId: null,
    lastDialogueKey: null, gameFrame: 0, pageIndex: 0, revealShown: 0, lastPanelSig: null, pagesCache: { key: null, pages: [] },
    Date: { now: () => now }, performance: { now: () => now }, resumeTimer: noop, syncChrome: noop, syncPlacedBank: noop,
    dialogueKeyOf: () => null, tickDialogueReveal: () => false, mapTitleText: () => null,
    renderGame() { session.didRender(); },
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; }, wrapHalt: error => error,
    renderer: { invalidate() {}, present() {} },
    dom: {
      panelMinigame,
      canvas: {
        width: 240, height: 400, getContext: () => null,
        addEventListener() {}, removeEventListener() {}, setAttribute() {},
      },
    },
  });
  host.current = c;
  const audioOwner = c.createAudioOwner({
    notify: c.notify,
    noticeSeqOf: () => noticeSeq,
    createPlayer(src) {
      let resolve, reject;
      const promise = new Promise((ok, bad) => { resolve = ok; reject = bad; });
      const player = {
        src, originalSrc: src, currentTime: 37, paused: true, loop: false, resolve, reject,
        play() {
          this.paused = false;
          calls.push({ clock: now, op: 'play', src });
          return Promise.resolve();
        },
        pause() {
          this.paused = true;
          calls.push({ clock: now, op: 'stop', src });
        },
        removeAttribute(name) {
          assert.equal(name, 'src');
          this.src = '';
          calls.push({ clock: now, op: 'free', src });
        },
        load() {},
      };
      players.push(player);
      calls.push({ clock: now, op: 'load', src });
      return player;
    },
  });
  c.audioOwner = audioOwner;
  if (c.runtime) c.runtime.audioOwner = audioOwner;
  if (c.ports) c.ports.audioOwner = audioOwner;
  // The minigame view resolves its element factory from the host document;
  // expose the fixture document only for the duration of the real mount.
  const realMountMinigame = c.mountMinigame;
  c.mountMinigame = (id) => {
    const previous = globalThis.document;
    globalThis.document = doc;
    try {
      return realMountMinigame(id);
    } finally {
      if (previous === undefined) delete globalThis.document;
      else globalThis.document = previous;
    }
  };
  return {
    c, session, calls, players, notices,
    set: time => { now = time; },
    enter(id, time) {
      now = time;
      session.enterMap(id);
      c.afterCoreResume();
      assert.equal(session.error, null);
    },
    step(time) {
      now = time;
      c.gameStep(c.request);
      c.serviceNativeMapBgm(c.request);
      assert.equal(session.error, null);
    },
    at(time) {
      return calls.filter(row => row.clock === time).map(({ op, src }) => ({ op, src }));
    },
  };
}

const src = id => bgmAudio(manifest, id).src;
const events = (id, ...ops) => ops.map(op => ({ op, src: src(id) }));

test('S08-01 ID0 wall minigame: muted entry, unmute restores inherited BGM across 2 checks (Order 1)', async () => {
  const f = fixture();
  f.enter(0, 100000);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Mute before entering minigame
  f.set(100020);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);
  assert.equal(f.c.audioOwner.snapshot().muted, true);

  // Enter minigame 0 (wall minigame: inherits room BGM2)
  f.session.fireYieldAction({ op: 19, id: 0 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100055);
  f.c.mountMinigame(0);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'released', 'muted entry releases room clip');

  // Unmute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested', 'unmute restores phase to requested');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'stop');

  // Check 1 (SM_checkAndPlayBgm 0x5cab8): reloads missing clip
  f.set(100165);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  assert.deepEqual(f.at(100165), events(2, 'load'));

  // Check 2 (SM_checkAndPlayBgm 0x5cab8): plays reloaded clip
  f.set(100220);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.at(100220), events(2, 'play'));
});

test('S08-01 ID0 wall minigame: unmuted entry preserves live clip (ROP1-B110), mute then unmute replays (Order 2)', async () => {
  const f = fixture();
  f.enter(0, 100000);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Enter minigame 0 unmuted
  f.session.fireYieldAction({ op: 19, id: 0 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100055);
  f.c.mountMinigame(0);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing', 'ROP1-B110 preserves live playing clip');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Mute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);
  assert.equal(f.c.audioOwner.snapshot().bgmKey, null);

  // Unmute inside minigame
  f.set(100165);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
});

test('S08-01 ID2 picture minigame: muted entry, unmute restores inherited BGM across 2 checks (Order 1)', async () => {
  const f = fixture();
  f.enter(0, 100000);
  await flush();

  // Mute before entering minigame
  f.set(100020);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);

  // Enter minigame 2 (picture minigame: inherits room BGM2)
  f.session.fireYieldAction({ op: 19, id: 2 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100055);
  f.c.mountMinigame(2);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'released');

  // Unmute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested');

  // Check 1: reloads missing clip
  f.set(100165);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  assert.deepEqual(f.at(100165), events(2, 'load'));

  // Check 2: plays reloaded clip
  f.set(100220);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.at(100220), events(2, 'play'));
});

test('S08-01 ID2 picture minigame: unmuted entry preserves live clip (ROP1-B110), mute then unmute replays (Order 2)', async () => {
  const f = fixture();
  f.enter(0, 100000);
  await flush();

  // Enter minigame 2 unmuted
  f.session.fireYieldAction({ op: 19, id: 2 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100055);
  f.c.mountMinigame(2);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');

  // Mute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);

  // Unmute inside minigame
  f.set(100165);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
});

test('S08-01 ID4 lock minigame: selects own track BG02 and unmute replays it (S16-V01)', async () => {
  const f = fixture();
  f.enter(105, 100000);
  await flush();

  // Enter minigame 4 (lock minigame: selects BG02)
  f.session.fireYieldAction({ op: 19, id: 4 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100055);
  f.c.mountMinigame(4);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Mute inside mini4
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);

  // Unmute inside mini4: S16-V01 restores explicit selection BG02
  f.set(100165);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
});

test('S08-01 ID0 wall minigame: muted room transition (BG02 -> BG03), unmute in mini0 restores destination room BG03 across 2 checks', async () => {
  const f = fixture();
  // Start in room 0 playing BG02
  f.enter(0, 100000);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Mute while in room 0
  f.set(100020);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);
  assert.equal(f.c.audioOwner.snapshot().muted, true);

  // Enter room 1 (BG03) while muted
  f.enter(1, 100055);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'selected');

  // Enter minigame 0 (wall minigame: inherits current room BGM, BG03)
  f.session.fireYieldAction({ op: 19, id: 0 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100090);
  f.c.mountMinigame(0);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'released', 'muted entry releases room clip');

  // Unmute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested', 'unmute restores phase to requested');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'stop');

  // Check 1 (SM_checkAndPlayBgm 0x5cab8): reloads missing clip
  f.set(100165);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  assert.deepEqual(f.at(100165), events(3, 'load'));

  // Check 2 (SM_checkAndPlayBgm 0x5cab8): plays reloaded clip
  f.set(100220);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:3');
  assert.deepEqual(f.at(100220), events(3, 'play'));
});

test('S08-01 ID2 picture minigame: muted room transition (BG02 -> BG03), unmute in mini2 restores destination room BG03 across 2 checks', async () => {
  const f = fixture();
  // Start in room 0 playing BG02
  f.enter(0, 100000);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Mute while in room 0
  f.set(100020);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);
  assert.equal(f.c.audioOwner.snapshot().muted, true);

  // Enter room 1 (BG03) while muted
  f.enter(1, 100055);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'selected');

  // Enter minigame 2 (picture minigame: inherits current room BGM, BG03)
  f.session.fireYieldAction({ op: 19, id: 2 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100090);
  f.c.mountMinigame(2);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'released', 'muted entry releases room clip');

  // Unmute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested', 'unmute restores phase to requested');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'stop');

  // Check 1: reloads missing clip
  f.set(100165);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  assert.deepEqual(f.at(100165), events(3, 'load'));

  // Check 2: plays reloaded clip
  f.set(100220);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:3');
  assert.deepEqual(f.at(100220), events(3, 'play'));
});
});

// --- tests/rop1-s08-busy-frame-release-fifo.test.js ---
await __suiteDescribe("rop1-s08-busy-frame-release-fifo", async () => {
  const NativeCursorInput = __imp_2_NativeCursorInput;
/** S08-R7-01: a physical key-up keeps its FIFO place in the pack-1 busy frame.
 *
 * Native MainActivity.dispatchKeyEvent (DEX 0x3d574 pc0x11..0x19 and
 * 0x3d5c4..0x3d5e2) maps the key with toWipiKey alone, selects event2 for
 * ACTION_DOWN and event3 for ACTION_UP, and queues both through queueKey
 * 0x3d1d4. The GL runnable then enters nativeKeyHandleEvent 0x653f8, takes
 * midas_mutex and calls onHandleEvent -> MainFrame_KeyPressed/KeyReleased.
 * GameFrame_KeyPressed 0x3dc8c stores the first key; GameFrame_KeyReleased
 * 0x3d038..0x3d048 overwrites the same slot with -9999 even when its Process
 * has not run; GameFrame_KeyProcess 0x3d7a0..0x3d7a8 returns for -9999.
 * Therefore DOWN then UP - in that order - must not leave a notebook key.
 *
 * This test drives the installed busy-frame admission (`isPack1GuestKey` in
 * the modular frame loop), the actual createBusyFrame FIFO, the actual keyup
 * document listener (release:true) and releaseNativeRoomKey, the actual
 * openNativeMenu/escapeArming pack-1 route, and the real NativeCursorInput key
 * slot. A Ctrl/Alt/Meta/composing UP is the browser-grown case: native has no
 * such guard, so it must stay queued.
 */

class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) {
        Object.defineProperty(this, key, { value });
      }
    }
  }
}

/** Production host context. The session is a real idle shape (real
 * isRoomIdle, real NativeCursorInput key slot); only the gameplay banks
 * behind it are irrelevant to this input path. */
function hostRealm() {
  const input = new NativeCursorInput();
  const session = {
    gamePack: { id: 1 },
    nativeDirectionKeys: input.directionKeys,
    nativeCursorInput: input,
    snapshot: () => ({ error: null, wait: null, queue: [], mapId: 1 }),
  };
  const nativeMenu = { opened: false, isOpen() { return this.opened; } };
  const doc = new EventTarget();
  doc.defaultView = { KeyboardEvent: InputEvent };
  doc.activeElement = null;
  const host = { current: null };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    doc,
    dom: {
      canvas: {
        ownerDocument: doc,
        width: 240,
        height: 400,
        dataset: {},
        addEventListener() {},
        removeEventListener() {},
        getContext: () => null,
        setAttribute() {},
      },
      frameWrap: { ownerDocument: doc, append() {}, setAttribute() {} },
    },
    halt: null,
    mg: null,
    paused: false,
    secondary: null,
    transferDraft: null,
    request: 7,
    timerRun: { running: true },
    lastSnap: session.snapshot(),
    nativeCursorOwner: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    gate: {
      generation: 7,
      issue() { return host.current?.request ?? 7; },
      current() { return host.current?.request ?? 7; },
      isCurrent: () => true,
    },
    nativeMenu,
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    notify: () => {},
    unlockAudio: () => {},
    commitNativeMenuOpen: () => true,
    isUnconfirmedChoiceSnapshot: () => false,
    syncChoiceOwner: () => null,
    escapeCancelDecision: () => null,
    pack1InputLive: () => true,
  });
  host.current = c;
  return { c, input, doc };
}

function dispatchBusyRound(upInit) {
  const h = hostRealm();
  const delivered = [];
  const reserved = [];
  const frame = h.c.runtime?.pack1FrameDelivery;
  assert.ok(frame, 'the installed host owns the pack-1 frame delivery');
  h.doc.addEventListener('keydown', () => {
    delivered.push('keydown');
    // GameFrame_KeyPressed 0x3dc8c stored the CLR key -16 for the next Process.
    reserved.push(h.input.key?.nativeKey ?? null);
  });
  h.doc.addEventListener('keyup', () => {
    delivered.push('keyup');
  });
  const token = frame.begin();
  h.doc.dispatchEvent(new InputEvent('keydown', { key: 'Escape', code: 'Escape' }));
  assert.deepEqual(delivered, [], 'the busy DOWN waits for the frame');
  h.doc.dispatchEvent(new InputEvent('keyup', { key: 'Escape', code: 'Escape', ...upInit }));
  // Native queueKey 0x3d1d4 queues the UP behind the DOWN; neither may run
  // before the callback that owns the frame ends.
  assert.deepEqual(delivered, [], 'the busy UP keeps its FIFO place');
  frame.finish(token);
  return { ...h, delivered, reserved };
}

for (const [label, upInit] of [
  ['plain', {}],
  ['Ctrl', { ctrlKey: true }],
  ['Alt', { altKey: true }],
  ['Meta', { metaKey: true }],
  ['composing', { isComposing: true }],
]) {
  test(`S08-R7-01: a ${label} key-up is queued after its DOWN and leaves the notebook key for the next Process`, () => {
    const h = dispatchBusyRound(upInit);
    assert.deepEqual(h.delivered, ['keydown', 'keyup'], 'DOWN then UP, never UP first');
    assert.deepEqual(h.reserved, [-16], 'the queued DOWN stored CLR(-16) before the UP');
    // Approved ROP1-B90 (S05-12): GameFrame_KeyReleased 0x3d048 overwrites the
    // CLR slot with -9999 before GameFrame_KeyProcess 0x3d784 ran, so the APK
    // loses the press; the port keeps it latched for the next Process.
    assert.equal(h.input.key.nativeKey, -16, 'the unprocessed CLR stays latched');
    assert.equal(h.input.directionKeys.currentRawKey, -16);
    // pendingNativeMenuOpen mirrors GameFrame's stored CLR; the next Process
    // still calls GMenuFrame_OnMsgGameMenu because the press was never seen.
    assert.equal(h.c.pendingNativeMenuOpen?.tab, 0, 'the reservation survives the UP');
    assert.equal(h.c.nativeMenu.opened, false, 'nothing opens before the Process');
  });
}

test('S08-R7-01: Tab stays a browser key, not a queued guest release', () => {
  const h = hostRealm();
  const delivered = [];
  const frame = h.c.runtime?.pack1FrameDelivery;
  assert.ok(frame, 'the installed host owns the pack-1 frame delivery');
  h.doc.addEventListener('keyup', () => delivered.push('keyup'));
  h.doc.addEventListener('keydown', () => delivered.push('keydown'));
  const token = frame.begin();
  // A browser-owned key is not admitted to the guest FIFO: it reaches the
  // document immediately instead of waiting behind the busy frame, and it
  // stores no notebook release.
  h.doc.dispatchEvent(new InputEvent('keyup', { key: 'Tab', code: 'Tab' }));
  h.doc.dispatchEvent(new InputEvent('keydown', { key: 'Tab', code: 'Tab' }));
  assert.deepEqual(delivered, ['keyup', 'keydown'], 'Tab stays on the browser path');
  assert.equal(h.input.key, null, 'no guest CLR slot was stored');
  assert.equal(h.c.pendingNativeMenuOpen, null, 'no notebook reservation was made');
  frame.finish(token);
});
});

// --- tests/rop1-s08-choice-overview-tab-reset.test.js ---
await __suiteDescribe("rop1-s08-choice-overview-tab-reset", async () => {
const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

function pack2(states) {
  const bank = new Array(Math.ceil(states.length / 4)).fill(0);
  states.forEach((state, id) => { bank[id >> 2] |= state << ((3 - (id & 3)) * 2); });
  return bank;
}
const charStates = Array(25).fill(1);
const keywordStates = Array(80).fill(0);
for (const id of [0, 1, 4, 5]) keywordStates[id] = 2;
const keywordContext = { keywordStates, catalogs, packId: 1 };

/**
 * Harness: the real canvas router (handleNativeMenuPointer), the real host
 * effect handler (handleMenuEffect) and the real overview preview builder
 * (currentOverviewPreview) run on the installed host stack with the
 * production menu owner.
 */
function makeHost({ choiceRef, tab }) {
  const snap = { inventory: [], switches: {
    char: pack2(charStates), keywords: pack2(keywordStates),
  } };
  const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => snap });
  menu.open(tab, { choiceRef });
  const session = { gamePack: { id: 1 }, snapshot: () => snap };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    session,
    catalogs,
    request: 1,
    secondary: null,
    nativeMenu: menu,
    screen: 'game',
    lastSnap: snap,
    armedCombineSlot: null,
    transferDraft: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    admittedCharSelRender: null,
    menuAcquireQueue: [],
    gate: {
      generation: 1,
      issue() { return 1; },
      current() { return 1; },
      isCurrent: () => true,
    },
    requestMenuPaint() {},
    syncChrome() {},
    notify() {},
  });
  return { c, menu, snap };
}

function retainBoth(c, menu) {
  const rows = buildCharacterRows(charStates, catalogs);
  const charLeaf = createCharacterList({ rows, selectedIndex: 5 });
  const kwLeaf = createKeywordMenu({ ...keywordContext, category: 1, focus: 'grid', selectedIndex: 7 });
  c.overviewPresentation = captureKeywordLeafForOverview(
    captureCharLeafForOverview(initOverviewPresentation(), charLeaf), kwLeaf);
  menu.keywordEnabledSlots = kwLeaf.enabledSlots;
  menu.keywordCategory = 1;
}

// GMenuFrame_checkTouchPoint 0x3b434..0x3b450 compares the icon hit with
// _gameMenu.sel and calls GMenuFrame_OnMsgGameMenu 0x3b2b8 whenever it
// differs; 0x3b2bc calls GMenuFrame_Initialize 0x3b208, which runs
// CharMenu_init(1,0) 0x3b21c (closeMenu 0x51568 clears the selected index)
// and KeywordMenu_init(0)/KeywordMenu_initTemp 0x3b228..0x3b230 (category
// byte 0). The ordinary branch 0x3b3ec..0x3b400 only moves the menu
// selection through Menu_ProcessTouchMenuList 0x51c64.
test('S08-01 choice-reference pointer tab change reinitializes character pages and keyword categories', () => {
  const h = makeHost({ choiceRef: true, tab: 1 }), { c, menu, snap } = h;
  retainBoth(c, menu);
  assert.equal(c.overviewPresentation.char.selectedIndex, 5);
  assert.equal(c.overviewPresentation.char.page, 1);
  assert.equal(c.overviewPresentation.keyword.category, 1);

  // Leave the character leaf on selection5/page2, touch keyword (20,146),
  // then character (20,124).
  c.handleNativeMenuPointer({ x: 20, y: 146 });
  c.handleNativeMenuPointer({ x: 20, y: 124 });
  assert.equal(menu.snapshot().tab, 1);
  assert.equal(c.overviewPresentation.char.selectedIndex, 0);
  assert.equal(c.overviewPresentation.char.page, 0);
  assert.equal(c.overviewPresentation.keyword.category, 0);
  assert.equal(menu.keywordCategory, 0);

  const rows = buildCharacterRows(charStates, catalogs);
  const charPreview = c.currentOverviewPreview(1, snap);
  assert.equal(charPreview.page, 0);
  assert.equal(charPreview.selectedIndex, 0);
  assert.equal(charPreview.ops[0].text, rows[0].name);
  assert.notEqual(charPreview.ops[0].text, rows[5].name);

  const kwPreview = c.currentOverviewPreview(2, snap);
  assert.equal(kwPreview.category, 0);
  assert.equal(kwPreview.selectedIndex, 0);
  assert.deepEqual(kwPreview.ops.slice(0, 3).map(op => op.child), [6, 4, 5]);
});

test('S08-01 choice-reference keyword round trip resets the retained category and rebuilds first-category art', () => {
  const h = makeHost({ choiceRef: true, tab: 2 }), { c, menu, snap } = h;
  retainBoth(c, menu);

  // Leave the keyword leaf on category1, touch character (20,124), then
  // keyword (20,146).
  c.handleNativeMenuPointer({ x: 20, y: 124 });
  c.handleNativeMenuPointer({ x: 20, y: 146 });
  assert.equal(menu.snapshot().tab, 2);
  assert.equal(c.overviewPresentation.keyword.category, 0);
  assert.equal(c.overviewPresentation.keyword.selectedIndex, 0);
  assert.equal(menu.keywordCategory, 0);

  const kwPreview = c.currentOverviewPreview(2, snap);
  assert.equal(kwPreview.category, 0);
  assert.equal(kwPreview.selectedIndex, 0);
  assert.deepEqual(kwPreview.ops.slice(0, 3).map(op => op.child), [6, 4, 5]);
  assert.deepEqual(kwPreview.enabledIds, buildKeywordEnabledIds(keywordStates, 0, catalogs));
  assert.equal(c.overviewPresentation.char.selectedIndex, 0, 'full Initialize also resets character pages');
  assert.equal(c.overviewPresentation.char.page, 0);
});

test('S08-01 ordinary notebook pointer tabs keep their retained character page and keyword category', () => {
  const h = makeHost({ choiceRef: false, tab: 1 }), { c, menu, snap } = h;
  retainBoth(c, menu);

  c.handleNativeMenuPointer({ x: 20, y: 146 });
  c.handleNativeMenuPointer({ x: 20, y: 124 });
  assert.equal(menu.snapshot().tab, 1);
  assert.equal(c.overviewPresentation.char.selectedIndex, 5);
  assert.equal(c.overviewPresentation.char.page, 1);
  assert.equal(c.overviewPresentation.keyword.category, 1);
  assert.equal(menu.keywordCategory, 1);
  assert.equal(c.currentOverviewPreview(1, snap).page, 1);
  assert.deepEqual(c.currentOverviewPreview(2, snap).ops.slice(0, 3).map(op => op.child), [3, 7, 5]);
});
});

// --- tests/rop1-s08-r23-notebook-ok-race.test.js ---
await __suiteDescribe("rop1-s08-r23-notebook-ok-race", async () => {
  const parse = __imp_1_parse;
// Round 23 S08 notebook/OK race (Approved ROP1-B253 / S08-Y02 and S08-Y05).
//
// Native ground truth (libroomofprey1.arm32):
// - GameFrame_KeyProcess 0x3d784 tests only _iKeyCode != -9999 and
//   getCameraState() == 0 (0x3d7a4..0x3d7b4). CLR/MENU/7/9 reach 0x3d8f4:
//   GameFrame_TimerPause(1) 0x3d0cc, GameFrame_PlaytimePause(1) 0x3d6d8,
//   GMenuFrame_OnMsgGameMenu 0x3b2b8, with no running-cursor-OK check.
// - GMenuFrame_Initialize 0x3b208 tail-calls MyTimer_setFrameRateMenu
//   0x56760 (20 fps). Every notebook Render draws the room
//   (GMenuFrame_drawMap 0x3b030 -> drawMap 0x4fb38 -> Cursor_drawCursor
//   0x30a98); when the motion-1 counter reaches SS_getMaxFrame
//   (0x30be4..0x30c08) it tails into Cursor_doingOkKey 0x309e4 ->
//   EventMgr_OnEventMsgOkKey 0x394e8; EventMgr_OnMsgEvent 0x377f0 installs
//   the event owner without restoring the frame rate or resuming play time.
// - GameFrame_SetElementFunc 0x3dbbc -> MyTimer_setFrameRateDefault 0x56740
//   restores the selected room cadence; the next GameFrame_Process 0x3ddd8
//   resumes play time. The APK therefore runs the event at the notebook's
//   20 fps with play time frozen until it returns to GameFrame.
//
// Approved ROP1-B253 (S08-Y02) keeps the APK flow (the OK still completes
// under the notebook at the same paint) and corrects only what is lost:
// from that paint the event runs exactly like the same OK started from the
// room without a notebook (selected room cadence, play time running).
// S08-Y05: an event that ends at once must close the notebook like the APK
// (EventMgr_tickEvent 0x39654 -> GameFrame_SetElementFunc in the same tick),
// with the clocks resuming on the next room Process.
//
// This drives the production host: the real openNativeMenu /
// commitNativeMenuOpen / renderGame menu paint / sceneState.map.nativeCursorPaint
// / finishNativeCursorPaint / closeNativeMenuSilent / frameLoop / gameStep
// extracted from the former monolith host, a real GameSession on the shipped maps, and a
// real RAF admission clock. The notebook's own pixel composition is doubled
// (preflight/commit), because this finding is about owner/cadence, not art.


async function loadTrackedRoomModules(repoRoot) {
  const m = await loadDialogueChoiceModules(repoRoot);
  m.renderer = rendererModule;
  m.cursor = cursorModule;
  m.catalog = catalogModule;
  m.spritesJson = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/sprites.json'), 'utf8'));
  m.catalogs = m.catalog.loadCatalogs(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/catalogs.json'), 'utf8')));
  m.bitmapFont = createBitmapFont(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/font.json'), 'utf8')));
  const rawManifest = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/manifest.json'), 'utf8'));
  const imageDimensions = {};
  for (const r of rawManifest.records.filter((rec) => rec.name?.startsWith('mt/_IMG_M_'))) {
    const im = rawManifest.images.find((i) => i.id === r.imageIds[0]);
    imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  m.fingerprint = fingerprintOf(rawManifest);
  m.originalContext = {
    mapsJson: m.mapsJson,
    spritesJson: m.spritesJson,
    imageDimensions,
    characterData: catalogCharacterData(m),
  };
  return m;
}

const root = resolve(__TESTS_DIR, '..');
const modules = await loadTrackedRoomModules(root);

const noop = () => {};

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function drainOpeningToIdle(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 400) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  assert.equal(session.wait, null, 'map reached room idle');
}

/** Real Pack1 notebook owner state: only open/epoch/rev/tab, no paint. */
function makeMenuDouble() {
  let state = { open: false, epoch: 0, rev: 0, tab: 0, leaf: false, notice: null, choiceRef: false };
  return {
    isOpen: () => state.open,
    snapshot: () => ({ ...state }),
    open(tab = 0) {
      state = { ...state, open: true, tab, leaf: false, epoch: state.epoch + 1, rev: state.rev + 1 };
    },
    close() {
      state = { ...state, open: false, leaf: false, epoch: state.epoch + 1, rev: state.rev + 1 };
    },
    syncExternal() {},
    setBagSel() {},
  };
}

function makeHost({ mapId = 0 } = {}) {
  const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === mapId);
  const dims = modules.originalContext.imageDimensions[mapEntry.imageId];
  const session = new GameSession({ ...modules.originalContext });
  session.loadMap(mapId);
  drainOpeningToIdle(session);
  session.drainEffects();

  let now = 1000;
  let queuedFrame = null;
  const localStorage = memoryStorage();
  const pending = [];
  const notices = [];

  const menu = makeMenuDouble();

  const c = createRop1HostContext({
    GAME_PACK: session.gamePack,
    token: 1,
    storage: localStorage,
    session,
    maps: session.mapsById,
    sprites: modules.sprites,
    catalogs: modules.catalogs,
    getUiText: catalogModule.getUiText,
    imageDimensions: modules.originalContext.imageDimensions,
    fingerprint: modules.fingerprint,
    manifest: modules.manifest,
    QUICK_SLOT,
    saveGame,
    canSaveAt,
    describeCommonNoticeDraw,
    paintCommonNotice,
    hitTestHudBottom,
    isUnconfirmedChoiceSnapshot,
    shortMenuLeafFor,
    isOrdinaryPopupAckEvent,
    isNativeActivatableTarget,
    isPhoneKeyEvent,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isEditableKeyTarget: () => false,
    lastSnap: session.snapshot(),
    lastMapId: mapId,
    request: 1,
    screen: 'game',
    splash: null,
    titleMenu: null,
    appHidden: false,
    paused: false,
    halt: false,
    mg: null,
    secondary: null,
    terminalGo: null,
    nativeCursorOwner: null,
    pendingActions: [],
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuitSave: null,
    pendingRoomTimerResume: null,
    menuAcquireQueue: [],
    transferDraft: null,
    quickSaveGen: 0,
    quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_RETRY_MS: 120,
    lastQuickRetry: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    menuRepaintWanted: null,
    miniLoaderOwner: null,
    gameTickMs: 55,
    gameFrame: 7,
    lastTick: 1000,
    lastPlaytimeTick: 1000,
    lastMenuTick: 0,
    playtimeMs: 2500,
    menuTickCount: 0,
    MENU_CADENCE_MS: 50,
    lastGeometry: null,
    armedUseSlot: null,
    useCursorArmed: false,
    profile: createProfile(),
    mergeProfile: (_prev, exported) => importProfile(exported),
    loadProfile: () => createProfile(),
    storeProfile: noop,
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000, runningRemainingMs: 600000, bankedElapsedMs: 0 },
    timerExpired: false,
    Date: { now: () => now },
    performance: { now: () => now },
    requestAnimationFrame: (callback) => { queuedFrame = callback; return 1; },
    gate: { issue: () => c.request, current: () => c.request, isCurrent: (token) => token === c.request },
    frameErrorOwnsGameplay: () => false,
    isFrameErrorVisible: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    ensureGameOverOwner: () => null,
    nativeMenu: menu,
    minimapController: { isOpen: () => false, getPlan: () => null },
    canvas: { setAttribute: noop, focus: noop, dataset: {} },
    pack1Gesture: { pointerDown: () => ({ admitted: true, flushed: [] }) },
    noteGameTouchForGhostClick: noop,
    backGestureInstalled: false,
    unlockAudio: noop,
    hideFrameError: noop,
    showFrameError: (msg) => notices.push(msg),
    playEffectSound: noop,
    ensureTrack: noop,
    trackKeyFor: () => null,
    syncChrome: noop,
    notify: (msg) => notices.push(msg),
    focusCanvas: noop,
    paintSessionAcquisitionOverlay: async () => {},
    INSPECT: false,
    runAction: (_name, action) => action(c.request),
    takeOwnedAction: (action) => action,
    pauseWithBoundary: (error) => { throw error; },
    reportError: (error) => { throw error; },
    // Notebook composition doubles: this finding owns ownership/cadence,
    // not the menu art. The room paint below is the real renderer.
    preflightMenuComposition: async () => ({
      status: 'ready',
      prepared: { epoch: menu.snapshot().epoch, rev: menu.snapshot().rev, tab: menu.snapshot().tab },
    }),
    beginOverviewMenuRender: () => true,
    commitMenuComposition: () => 'painted',
    processNativeQuitSaveRender: () => true,
    resetOverviewPresentation: noop,
    closeSecondary: () => { c.secondary = null; },
    clearMenuDrafts: noop,
    ensureNativeMenuLayer: () => null,
    mountNativeMenuLayer: noop,
    syncNativeMenuLayer: Object.assign(() => {}, { coveredInert: new Set() }),
  });

  const snap0 = session.snapshot();
  c.lastGeometry = modules.viewport.viewportGeometry(dims.w, dims.h, snap0.camera.x, snap0.camera.y);
  c.paintOwner = c.createPaintOwner();
  c.runtime.paintOwner = c.paintOwner;
  c.placedSprites = c.createPlacedSpriteTracker();
  c.runtime.placedSprites = c.placedSprites;
  c.runtime.pack1Gesture = { pointerDown: () => ({ admitted: true, flushed: [] }) };
  const rec = makeRecordingRenderer(modules);
  const composeRec = makeRecordingRenderer(modules);
  rec.renderer.setFont(modules.bitmapFont);
  rec.renderer.composeCanvas = composeRec.renderer.canvas;
  rec.renderer.compositionFrame = () => rec.renderer.composeCanvas;
  c.renderer = rec.renderer;

  const origRenderGame = c.renderGame;
  c.renderGame = (...args) => {
    const task = origRenderGame(...args);
    pending.push(task);
    return task;
  };

  c.requestAnimationFrame(c.frameLoop);

  const flush = async () => {
    while (pending.length) await Promise.all(pending.splice(0));
  };
  const frame = async (time) => {
    now = time;
    assert.equal(typeof queuedFrame, 'function', `expected queued RAF at ${time}`);
    const callback = queuedFrame;
    queuedFrame = null;
    callback(time);
    await flush();
  };
  const tapCanvas = (point) => {
    const event = { type: 'pointerdown', pointerType: 'touch', cancelable: true, preventDefault: noop };
    c.routeCanvasPointer(point, event);
    return event;
  };

  return { c, session, menu, notices, frame, flush, tapCanvas, setTime: (time) => { now = time; } };
}

function doorTap(c, session) {
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[0].w,
    modules.originalContext.imageDimensions[0].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  return modules.viewport.worldToScreen(80, 105, geom);
}

async function runDoorConfirmation(h) {
  h.tapCanvas(doorTap(h.c, h.session));
  await h.frame(1055); // consumes the point and queues OK
  assert.equal(h.session.snapshot().cursor.x, 80);
  assert.equal(h.session.snapshot().cursor.y, 105);
  await h.frame(1110); // Process presses OK; paint receipt 1
  await h.frame(1165); // paint receipt 2
  await h.frame(1220); // paint receipt 3
  assert.equal(h.session.nativeCursorInput.confirmation?.mode, 'examine');
  assert.equal(h.session.wait, null);
}

test('control: the same Map 0 door OK without a notebook starts the event at the selected room cadence with play time running', async () => {
  const h = makeHost({ mapId: 0 });
  await runDoorConfirmation(h);
  await h.frame(1275); // paint receipt 3
  await h.frame(1330); // paint receipt 4 dispatches the door event
  assert.notEqual(h.session.wait, null, 'door event 2 replaced the room');
  assert.equal(h.c.frameLoop.nativeTimer.period, h.c.gameTickMs);
  assert.equal(h.c.retainedNativePlaytimePaused, false);
  assert.equal(h.c.timerRun.running, false, 'Cursor_doingOkKey 0x30a44 TimerPause(1)');
  const before = h.c.playtimeMs;
  await h.frame(1385);
  await h.frame(1440);
  assert.ok(h.c.playtimeMs > before, 'play time advances during the event in the room control');
});

test('Approved ROP1-B253 (S08-Y02): a door OK completed under the notebook starts the event at the room cadence with the control timer/play-time state', async () => {
  const h = makeHost({ mapId: 0 });
  await runDoorConfirmation(h);

  // The player opens the notebook (CLR/MENU/7/9) while the OK motion runs.
  // GameFrame_KeyProcess 0x3d8f4..0x3d924 checks no cursor state.
  h.setTime(1240);
  assert.equal(h.c.openNativeMenu(0, { keyboard: true }), true);
  assert.ok(h.c.pendingNativeMenuOpen, 'the menu key is admitted behind the running OK');

  await h.frame(1275); // Process commits the notebook; its Render is receipt 3
  await h.frame(1330); // receipt 4 completes the OK under the notebook
  assert.equal(h.menu.isOpen(), false, 'the event replaced the notebook');
  assert.notEqual(h.session.wait, null, 'door event 2 started under the notebook paint');
  assert.equal(h.c.frameLoop.nativeTimer.period, h.c.gameTickMs,
    'the event runs at the selected room cadence, not the notebook 50 ms');
  assert.equal(h.c.retainedNativePlaytimePaused, false,
    'play time runs during the event exactly as in the no-notebook control');
  assert.equal(h.c.timerRun.running, false, 'the gas timer stays paused during the event');

  const before = h.c.playtimeMs;
  await h.frame(1385);
  await h.frame(1440);
  assert.ok(h.c.playtimeMs > before, 'play time advances during the event');
});

test('S08-Y05: a notebook paint whose OK starts an instantly ending event closes the notebook and resumes the room clocks', async () => {
  const h = makeHost({ mapId: 5 });
  // Map 5 event 3 (zone 6,18,15,14) is selected only after its bit 37 is set
  // by the shipped event 10; function 8 has length 0 (EventMgr_tick empties
  // the queue and EventMgr_tickEvent 0x39654 installs GameFrame at once).
  setSwitchEvent(h.session.game, 37, 1);
  h.session.drainEffects();
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[modules.originalContext.mapsJson.maps.find((m) => m.id === 5).imageId].w,
    modules.originalContext.imageDimensions[modules.originalContext.mapsJson.maps.find((m) => m.id === 5).imageId].h,
    h.session.snapshot().camera.x,
    h.session.snapshot().camera.y,
  );
  h.tapCanvas(modules.viewport.worldToScreen(13, 25, geom));
  await h.frame(1055);
  await h.frame(1110);
  await h.frame(1165);
  await h.frame(1220);
  assert.equal(h.session.nativeCursorInput.confirmation?.mode, 'examine');
  assert.equal(h.session.snapshot().wait, null);

  h.setTime(1240);
  assert.equal(h.c.openNativeMenu(0, { keyboard: true }), true);
  await h.frame(1275); // Process commits the notebook; its Render is receipt 3
  await h.frame(1330); // receipt 4 dispatches the empty function under the notebook

  assert.equal(h.menu.isOpen(), false, 'the instant event replaced the notebook (GameFrame_SetElementFunc)');
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'the empty function ended inside the same dispatch');
  assert.equal(h.c.frameLoop.nativeTimer.period, h.c.gameTickMs, 'GameFrame cadence restored in that tick');

  await h.frame(1385); // next room Process resumes the clocks
  assert.equal(h.c.timerRun.running, true, 'GameFrame_Process 0x3dd68 resumes the gas timer');
  assert.equal(h.c.retainedNativePlaytimePaused, false, 'GameFrame_Process 0x3ddd8 resumes play time');
  const before = h.c.playtimeMs;
  await h.frame(1440);
  assert.ok(h.c.playtimeMs > before, 'play time advances again on the room cadence');
});

test('S08-Y05 control: a notebook opened with no running OK motion stays open at 20 fps and paused', async () => {
  const h = makeHost({ mapId: 0 });
  h.setTime(1050);
  assert.equal(h.c.openNativeMenu(0, { keyboard: true }), true);
  await h.frame(1105); // Process commits the notebook
  assert.equal(h.menu.isOpen(), true);
  await h.frame(1155); // first notebook Render, no cursor completion
  assert.equal(h.menu.isOpen(), true, 'no OK dispatch -> the notebook stays open');
  assert.equal(h.c.frameLoop.nativeTimer.period, 50);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
});
});

// --- tests/rop1-s08-secondary-a11y.test.js ---
await __suiteDescribe("rop1-s08-secondary-a11y", async () => {
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

function stubDoc() {
  const listeners = new Map();
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(type, fn) {
        if (!listeners.has(el)) listeners.set(el, {});
        listeners.get(el)[type] = fn;
      },
      removeEventListener(type) {
        if (listeners.has(el)) delete listeners.get(el)[type];
      },
      click() { listeners.get(el)?.click?.(); },
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i >= 0) this.children.splice(i, 1);
      },
    };
    return el;
  };
  const root = makeEl('div');
  return {
    doc: { createElement: makeEl },
    root,
    collect() {
      const out = { buttons: [], statuses: [] };
      const walk = (el) => {
        if (!el || typeof el !== 'object') return;
        if (el.tag === 'button') out.buttons.push(el);
        if (el.tag === 'p' && (el.attrs?.role === 'status' || el.attrs?.['role'] === 'status')) out.statuses.push(el);
        for (const c of el.children ?? []) walk(c);
      };
      walk(root);
      return out;
    },
  };
}

const hasHangul = (s) => /[\uAC00-\uD7A3]/.test(String(s));
const isEnglishDeveloper = (s) => /option row|options back|previous help|next help|close help|quit menu row|character list|keyword category|character row|previous keyword|next keyword|previous keyword page|next keyword page|close character|close keyword|cancel(?!.*[\uAC00-\uD7A3])/.test(String(s));

// S08-02: OptionMenu_Render 0x5af0c draws only the note art, five Korean rows (t/RTCM 0..3,5 plus ON/OFF/기본/단어) and the cancel icon;
// HelpMenu_Render 0x49d1c draws only topic title/body (t/RTH_TOUCH) plus version literal;
// QuitMenu_drawBg 0x5bae8 draws t/RTGM 0..3 (게임복귀, 저장하기, 도움말, 게임종료) plus the cancel icon.
// No English developer sentence exists in the ELF.
// S08-02 review: OptionMenu_drawBg 0x5abec loads _optionMenu.sel[3] at 0x5ae98 (ldrb ip,[r3,#3]),
// computes step=value+1 at 0x5aea0 (add ip,ip,#1) and calls OptionMenu_drawStep 0x5ab28 to paint
// 1..5 filled step bars out of 5 (optionsPlan bars: filled i < value+1). The internal OPTION_FPS
// table [6,10,14,18,22] at 0x77f08 passed to MyTimer_setDefaultFPS 0x56720 (OptionMenu_SetValue
// 0x5af8c..0x5af94) is never drawn; the accessible name must be the drawn step value+1.
test('S08-02: Options 1 puts no status and names rows with the drawn Korean text (pack 1)', () => {
  const { doc, root, collect } = stubDoc();
  const state = createOptionsMenu({ options: [5, 0, 1, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 1 });
  mountOptionsMenu(doc, root, state, { packId: 1 });
  // Move selection: remount with a different row (the production host rebuilds the mount per transition).
  const { root: root2, doc: doc2 } = stubDoc();
  const state2 = createOptionsMenu({ options: [5, 0, 1, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 2 });
  mountOptionsMenu(doc2, root2, state2, { packId: 1 });
  const c1 = collect();
  assert.deepEqual(c1.statuses, [], 'no role=status on first mount');
  const labels = c1.buttons.map((b) => b.attrs['aria-label']);
  assert.deepEqual(labels.slice(0, 5), ['사운드 ON', '배경음 ON', '효과음 OFF', '속도 4', '텍스트 기본'], `row labels: ${JSON.stringify(labels)}`);
  assert.equal(labels[5], '취소');
  assert.ok(!labels.some(isEnglishDeveloper), `no English developer label: ${JSON.stringify(labels)}`);
  const c2 = (() => {
    const out = { buttons: [], statuses: [] };
    const walk = (el) => {
      if (!el || typeof el !== 'object') return;
      if (el.tag === 'button') out.buttons.push(el);
      if (el.tag === 'p' && el.attrs?.role === 'status') out.statuses.push(el);
      for (const c of el.children ?? []) walk(c);
    };
    walk(root2);
    return out;
  })();
  assert.deepEqual(c2.statuses, [], 'no role=status after selection change');
});

test('S08-02: Help 1 puts no status, help arrows/close are Korean, body not exposed (pack 1)', () => {
  const { doc, root, collect } = stubDoc();
  const state = createHelpMenu({ topic: 0, page: 1, phase: 'ingame' });
  mountHelpMenu(doc, root, state, { packId: 1 });
  const c = collect();
  assert.deepEqual(c.statuses, [], 'no role=status');
  const labels = c.buttons.map((b) => b.attrs['aria-label']);
  // Topic arrows, page halves (pageCount 2) and close.
  assert.deepEqual(labels.slice(0, 5), ['이전 항목', '다음 항목', '이전 쪽', '다음 쪽', '닫기'], `help labels: ${JSON.stringify(labels)}`);
  assert.ok(!labels.some(isEnglishDeveloper));
  assert.ok(!labels.some((l) => String(l).includes('page') && /[a-z]/i.test(String(l))), 'no page sentence');
  // Body text is not exposed as a button label.
  assert.ok(!labels.some((l) => String(l).includes('밀실을 조사')), 'help body not exposed');
});

test('S08-02: Quit 1 puts no status and names rows with the drawn RTGM text (pack 1)', () => {
  const { doc, root, collect } = stubDoc();
  const state = createQuitMenu({ selectedIndex: 0 });
  // Approved ROP1-B381 (S08-02) retarget: the host passes the spaced labels
  // getUiText now serves ('게임 복귀' / '게임 종료'), and the pack-1 fallback
  // matches them.
  const rtcm = ['게임 복귀', '저장하기', '도움말', '게임 종료'];
  mountQuitMenu(doc, root, state, { packId: 1 }, null, rtcm);
  const c = collect();
  assert.deepEqual(c.statuses, [], 'no role=status');
  const labels = c.buttons.map((b) => b.attrs['aria-label']);
  assert.deepEqual(labels.slice(0, 4), rtcm);
  assert.equal(labels[4], '취소');
  assert.ok(!labels.some(isEnglishDeveloper));
  // Fallback without labels is also Korean when packId is 1.
  const { doc: doc2, root: root2 } = stubDoc();
  mountQuitMenu(doc2, root2, createQuitMenu({ selectedIndex: 3 }), { packId: 1 }, null, null);
  const labels2 = [];
  const walk = (el) => {
    if (el?.tag === 'button') labels2.push(el.attrs['aria-label']);
    for (const ch of el?.children ?? []) walk(ch);
  };
  walk(root2);
  assert.deepEqual(labels2.slice(0, 4), rtcm);
});

test('S08-02: Character and keyword lists put no status and use Korean names (pack 1, S12 surface)', async () => {
  const charStates = new Array(25).fill(0);
  charStates[0] = 1; charStates[2] = 1; charStates[3] = 2; charStates[5] = 2; charStates[8] = 1; charStates[9] = 1; charStates[10] = 1;
  const rows = buildCharacterRows(charStates, catalogs);
  const list = createCharacterList({ rows });
  const { doc, root, collect } = stubDoc();
  mountCharacterList(doc, root, list, { packId: 1 });
  const c = collect();
  assert.deepEqual(c.statuses, [], 'character list puts no status');
  const labels = c.buttons.map((b) => b.attrs['aria-label']);
  assert.ok(labels.length >= 2);
  assert.ok(labels.slice(0, 5).every(hasHangul), `character rows Korean: ${JSON.stringify(labels)}`);
  assert.ok(!labels.some(isEnglishDeveloper), `no English: ${JSON.stringify(labels)}`);
  assert.ok(labels.some((l) => l === '취소'));

  // Build a keyword menu with 30 enabled ids (2 pages) to include page bars.
  const ids = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) ids.push(id);
  const kwStates = new Array(80).fill(0);
  for (const id of ids.slice(0, 30)) kwStates[id] = 2;
  const kw = createKeywordMenu({ keywordStates: kwStates, catalogs, category: 1, focus: 'grid' });
  const kdoc = stubDoc();
  mountKeywordMenu(kdoc.doc, kdoc.root, kw, { packId: 1, keywordStates: kwStates });
  const kc = kdoc.collect();
  assert.deepEqual(kc.statuses, [], 'keyword list puts no status');
  const klabels = kc.buttons.map((b) => b.attrs['aria-label']);
  assert.ok(klabels.some((l) => l === '탈출을 위한 힌트' || l === '범인 추리의 단서' || l === '기능 및 시스템 정보'), `category hints: ${JSON.stringify(klabels)}`);
  assert.ok(klabels.some((l) => l === '이전 항목'));
  assert.ok(klabels.some((l) => l === '다음 항목'));
  assert.ok(klabels.some((l) => l === '이전 쪽'));
  assert.ok(klabels.some((l) => l === '취소'));
  assert.ok(!klabels.some(isEnglishDeveloper), `no English keyword label: ${JSON.stringify(klabels)}`);
});

// S08-02 review: OptionMenu_drawBg 0x5abec: value 0..4 at 0x5ae98, step=value+1 at 0x5aea0,
// OptionMenu_drawStep 0x5ab28 paints 1..5 filled bars. OPTION_FPS [6,10,14,18,22] at 0x77f08
// (MyTimer_setDefaultFPS 0x56720 via OptionMenu_SetValue 0x5af8c..0x5af94) is internal only.
test('S08-02 review: Option row 3 names the drawn speed step 1..5 (not the internal FPS table)', () => {
  for (let value = 0; value < 5; value++) {
    const { doc, root, collect } = stubDoc();
    const state = createOptionsMenu({ options: [5, 0, 1, value, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 3 });
    mountOptionsMenu(doc, root, state, { packId: 1 });
    const labels = collect().buttons.map((b) => b.attrs['aria-label']);
    assert.equal(labels[3], `속도 ${value + 1}`, `value ${value} -> step ${value + 1}: ${JSON.stringify(labels)}`);
    assert.equal(labels[3].includes('undefined'), false, 'no undefined for valid values');
  }
  // Out-of-range row 3 values are rejected instead of emitting '속도 undefined'.
  const bad = stubDoc();
  const badState = createOptionsMenu({ options: [5, 0, 1, 5, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 3 });
  assert.throws(() => mountOptionsMenu(bad.doc, bad.root, badState, { packId: 1 }),
    /speed index 0\.\.4/, 'row 3 value 5 is outside the drawn step range 0..4');
  const bad2 = stubDoc();
  const badState2 = createOptionsMenu({ options: [5, 0, 1, -1, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 3 });
  assert.throws(() => mountOptionsMenu(bad2.doc, bad2.root, badState2, { packId: 1 }),
    /speed index 0\.\.4/, 'row 3 value -1 is outside the drawn step range 0..4');
});

// S08-02 review: CharInfoMenu_OnMsgOpen 0x2f5a4 (AnyPointOK dismiss) and KeywordDscMenu_OnMsgOpen
// 0x4bdac draw only the detail art/name; the pack-1 dismiss surface is named '닫기' with no status.
test('S08-02 review: Character and keyword details use packId gate (pack 1 Korean vs pack 2 English)', () => {
  const charDetail = createCharacterDetail({ row: 0, catalogs });
  const k1 = stubDoc();
  mountCharacterDetail(k1.doc, k1.root, charDetail, { packId: 1 });
  const k1c = k1.collect();
  assert.deepEqual(k1c.statuses, [], 'char detail pack 1 has no status');
  assert.equal(k1c.buttons[0].attrs['aria-label'], '닫기', `char detail pack1 label: ${JSON.stringify(k1c.buttons.map((b) => b.attrs['aria-label']))}`);
  const k2 = stubDoc();
  mountCharacterDetail(k2.doc, k2.root, charDetail, { packId: 2 });
  const k2c = k2.collect();
  assert.equal(k2c.statuses.length, 1, 'char detail pack 2 keeps developer status');
  assert.ok(String(k2c.buttons[0].attrs['aria-label']).startsWith('close character detail'), 'char detail pack2 English label');
  assert.notEqual(k2c.buttons[0].attrs['aria-label'], '닫기');

  const kwDetail = createKeywordDetail({ id: 0, keywordState: 2, catalogs, packId: 1 });
  const w1 = stubDoc();
  mountKeywordDetail(w1.doc, w1.root, kwDetail, { packId: 1 });
  const w1c = w1.collect();
  assert.deepEqual(w1c.statuses, [], 'keyword detail pack 1 has no status');
  assert.equal(w1c.buttons[0].attrs['aria-label'], '닫기');
  const w2 = stubDoc();
  mountKeywordDetail(w2.doc, w2.root, kwDetail, { packId: 2 });
  const w2c = w2.collect();
  assert.equal(w2c.statuses.length, 1, 'keyword detail pack 2 keeps developer status');
  assert.ok(String(w2c.buttons[0].attrs['aria-label']).startsWith('close keyword detail'), 'keyword detail pack2 English label');
});

// S08-02 review: production host syncSecondaryLayer must pass GAME_PACK.id as
// packId into every secondary mount — observed through the real mounts'
// pack-specific accessible names (Korean pack 1 vs English packs 2-6).
test('S08-02 review: syncSecondaryLayer passes GAME_PACK.id as packId into detail and quit mounts', () => {
  const charStates = new Array(25).fill(0);
  charStates[0] = 1;
  const rows = buildCharacterRows(charStates, catalogs);
  const charDetail = createCharacterDetail({ row: 0, catalogs });
  const kwDetail = createKeywordDetail({ id: 0, keywordState: 2, catalogs, packId: 1 });
  const quitState = createQuitMenu({ selectedIndex: 0 });
  const charList = createCharacterList({ rows });
  const owner = createMenuOwner('s08-review-host');
  const cases = [
    { kind: 'char', leaf: charList, detail: charDetail, closeLabel: 'close character detail' },
    { kind: 'keyword', leaf: createKeywordMenu({ keywordStates: new Array(80).fill(0), catalogs, category: 1 }), detail: kwDetail, closeLabel: 'close keyword detail' },
    { kind: 'quit', leaf: quitState, detail: null, closeLabel: null },
  ];
  const buttonLabels = (root) => {
    const labels = [];
    const walk = (el) => {
      if (el?.tagName === 'BUTTON') labels.push(el.attrs['aria-label']);
      for (const ch of el?.children ?? []) walk(ch);
    };
    walk(root);
    return labels;
  };
  for (const packId of [1, 2]) {
    for (const c of cases) {
      const { doc, layer } = menuDocument();
      const ctx = createRop1HostContext({
        GAME_PACK: { id: packId },
        doc, catalogs,
        dom: { frameWrap: layer },
        secondary: { kind: c.kind, leaf: c.leaf, detail: c.detail, owner },
        notify: () => {},
      });
      ctx.syncSecondaryLayer();
      assert.ok(ctx.state.secondary.secondaryMount, `${c.kind} mount was created (packId=${packId})`);
      const labels = buttonLabels(layer);
      assert.ok(labels.length > 0, `${c.kind} mount produced controls (packId=${packId})`);
      if (c.kind === 'quit') {
        assert.equal(labels[0], '게임 복귀', 'quit row label is the drawn Korean text in both packs');
        const statuses = [];
        const walkStatus = (el) => {
          if (el?.tagName === 'P' && el.attrs?.role === 'status') statuses.push(el);
          for (const ch of el?.children ?? []) walkStatus(ch);
        };
        walkStatus(layer);
        assert.equal(statuses.length, packId === 1 ? 0 : 1, 'quit pack-1 mount drops the developer status, pack 2 keeps it');
      } else if (packId === 1) {
        assert.equal(labels[0], '닫기', `${c.kind} detail pack 1 close label is Korean`);
      } else {
        assert.ok(String(labels[0]).startsWith(c.closeLabel), `${c.kind} detail pack 2 close label is English: ${labels[0]}`);
      }
    }
  }
});

// S08-02 round 3: pack 1 mounts write no role=status (CharMenu_OnMsgOpen 0x2f9b4,
// KeywordMenu_OnMsgOpen 0x4cf4c draw art only); headless oracles need the live
// selection from non-announced data-* hooks instead of the removed status text.
test('S08-02 round 3: pack-1 char/keyword mounts expose non-announced selection data-* and write no status', () => {
  const charStates = new Array(25).fill(0);
  charStates[0] = 1; charStates[2] = 1; charStates[3] = 2; charStates[5] = 2; charStates[8] = 1; charStates[9] = 1; charStates[10] = 1;
  const rows = buildCharacterRows(charStates, catalogs);
  const list = createCharacterList({ rows });
  const first = stubDoc();
  mountCharacterList(first.doc, first.root, list, { packId: 1 });
  const wrapAttrs = (root) => (root.children[0]?.attrs ?? {});
  assert.deepEqual(first.collect().statuses, [], 'char list pack 1 writes no status');
  assert.equal(wrapAttrs(first.root)['data-selected-index'], String(list.selectedIndex), 'char hook carries selectedIndex');
  assert.equal(wrapAttrs(first.root)['data-selected-row'], String(rows[list.selectedIndex].row), 'char hook carries selected row');
  assert.equal(wrapAttrs(first.root)['data-total'], String(rows.length), 'char hook carries total');
  assert.equal(wrapAttrs(first.root)['data-page'], String(list.page), 'char hook carries page');
  assert.equal(wrapAttrs(first.root)['data-page-count'], String(list.pageCount), 'char hook carries pageCount');
  const confirm = first.collect().buttons.find((b) => b.attrs['data-action'] === 'char-confirm');
  assert.ok(confirm, 'char-confirm button mounted');
  assert.equal(confirm.attrs['data-list-index'], String(list.selectedIndex), 'char-confirm marks the hooked selection');
  // Production key path: ArrowDown (-2) advances the selection; the hook must follow.
  const stepped = characterListKey(list, -2).state;
  const second = stubDoc();
  mountCharacterList(second.doc, second.root, stepped, { packId: 1 });
  assert.equal(wrapAttrs(second.root)['data-selected-index'], String(stepped.selectedIndex), 'char hook follows key selection');
  assert.equal(wrapAttrs(second.root)['data-selected-row'], String(rows[stepped.selectedIndex].row), 'char hook row follows key selection');
  // Pack 2 keeps the developer status and exposes no hook.
  const third = stubDoc();
  mountCharacterList(third.doc, third.root, list, { packId: 2 });
  assert.equal(third.collect().statuses.length, 1, 'char list pack 2 keeps developer status');
  assert.equal(wrapAttrs(third.root)['data-selected-index'], undefined, 'char hook is pack-1 only');

  const ids1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) ids1.push(id);
  const kwStates = new Array(80).fill(0);
  for (const id of ids1.slice(0, 30)) kwStates[id] = 2;
  const kw = createKeywordMenu({ keywordStates: kwStates, catalogs, category: 1, focus: 'grid' });
  const kwDoc = stubDoc();
  mountKeywordMenu(kwDoc.doc, kwDoc.root, kw, { packId: 1, keywordStates: kwStates });
  assert.deepEqual(kwDoc.collect().statuses, [], 'keyword menu pack 1 writes no status');
  assert.equal(wrapAttrs(kwDoc.root)['data-category'], String(kw.category), 'keyword hook carries category');
  assert.equal(wrapAttrs(kwDoc.root)['data-selected-index'], String(kw.selectedIndex), 'keyword hook carries selectedIndex');
  assert.equal(wrapAttrs(kwDoc.root)['data-count'], String(kw.enabledIds.length), 'keyword hook carries count');
  const kwConfirm = kwDoc.collect().buttons.find((b) => b.attrs['data-action'] === 'keyword-confirm');
  assert.ok(kwConfirm, 'keyword-confirm button mounted');
  assert.equal(kwConfirm.attrs['data-list-index'], String(kw.selectedIndex), 'keyword-confirm marks the hooked selection');
  // Production touch path: tapping category zone 2 selects it; the hook must follow.
  const zone = keywordCategoryZone(2);
  const tapped = keywordTouch(kw, zone.x + 1, zone.y + 1, { packId: 1, keywordStates: kwStates, catalogs }).state;
  assert.equal(tapped.category, 2, 'category touch selects category 2');
  const kwDoc2 = stubDoc();
  mountKeywordMenu(kwDoc2.doc, kwDoc2.root, tapped, { packId: 1, keywordStates: kwStates });
  assert.equal(wrapAttrs(kwDoc2.root)['data-category'], '2', 'keyword hook follows category touch');
  const kwDoc3 = stubDoc();
  mountKeywordMenu(kwDoc3.doc, kwDoc3.root, kw, { packId: 2, keywordStates: kwStates });
  assert.equal(kwDoc3.collect().statuses.length, 1, 'keyword menu pack 2 keeps developer status');
  assert.equal(wrapAttrs(kwDoc3.root)['data-category'], undefined, 'keyword hook is pack-1 only');
});

// S08-02 round 4: GMenuFrame_OpenShortMenu 0x3b26c (cmp r0,#0x37 -> 0x3b2a0)
// opens the short menu with no count guard, and CharMenu_OnMsgOpen 0x2f940..0x2f9b4
// has no count check either. The former monolith host builds the pack-1 empty character leaf
// {kind:'char-list', rows:[], selectedIndex:-1, page:0, pageCount:1} for that
// arm; mountCharacterList must mount it (cancel control only) without throwing.
test('S08-02 round 4: pack-1 empty character leaf mounts with only the cancel button', () => {
  const leaf = Object.freeze({ kind: 'char-list', rows: Object.freeze([]), selectedIndex: -1, page: 0, pageCount: 1 });
  const { doc, root, collect } = stubDoc();
  assert.doesNotThrow(() => mountCharacterList(doc, root, leaf, { packId: 1 }), 'empty leaf mount must not throw');
  const c = collect();
  assert.deepEqual(c.statuses, [], 'no role=status on empty leaf');
  assert.equal(c.buttons.length, 1, `exactly one button: ${JSON.stringify(c.buttons.map((b) => b.attrs))}`);
  assert.equal(c.buttons[0].attrs['data-action'], 'cancel');
  assert.equal(c.buttons[0].attrs['aria-label'], '취소');
  const wrapAttrs = root.children[0]?.attrs ?? {};
  assert.equal(wrapAttrs['data-selected-index'], '-1', 'selection hook still records the empty index');
  assert.equal(wrapAttrs['data-selected-row'], undefined, 'no selected-row hook without a selected entry');
  assert.equal(wrapAttrs['data-total'], '0', 'total hook records zero rows');
});
});

// --- tests/rop1-s09-confirm-repeat.test.js ---
await __suiteDescribe("rop1-s09-confirm-repeat", async () => {
const linked = loadLinkedText(JSON.parse(fs.readFileSync(new URL('../public/assets/linked-text.json', __TESTS_URL), 'utf8')));

function fixture({ pack = 1, credits = false, ...state } = {}) {
  const advances = [];
  const session = { gamePack: { id: pack }, snapshot: () => ({ wait: credits ? 'credits' : 'dialogue', dialogue: { rawText: '대사' } }) };
  const controller = createNativeCredits({ linked });
  const context = createRop1HostContext({
    GAME_PACK: { id: pack }, doc: { activeElement: null },
    screen: 'game', session, lastSnap: session.snapshot(), halt: null, paused: false, mg: null, request: 7, token: 7,
    gate: { issue: () => 7, current: () => 7, isCurrent: token => token === 7 },
    nativeTitleReturnOwnsInput: () => false,
    terminalCredits: credits ? { controller, ready: true, sessionRef: session, failed: false, retainedPlan: null } : null,
    shouldInterceptGameAction, nativeMenu: { isOpen: () => false }, menuAcquireQueue: [],
    minimapController: { isOpen: () => false },
    transferDraft: null, unlockAudio() {}, advanceInput: key => advances.push(key),
    ...state,
  });
  if (state.document) context.doc = { addEventListener() {}, removeEventListener() {}, ...state.document };
  const keydown = event => context.handleDocumentKeyDown(event);
  const send = (key, code, repeat = false, extras = {}) => {
    const event = { key, code, repeat, target: null, cancelable: true,
      activeElement: state.document?.activeElement ?? null,
      preventDefault() { this.defaultPrevented = true; }, ...extras };
    keydown(event);
    return event;
  };
  return { context, controller, advances, send };
}

// onHandleEvent 0x56974..0x56990 forwards every type2 event; the repeat
// count in r2 is never tested. MainFrame_KeyPressed 0x4d924 dispatches to
// EventMgr_KeyPressed 0x378fc -> proceed latch 0x35450 for OK(-5)/53.
for (const [key, code, nativeKey] of [['Enter', 'Enter', -5], [' ', 'Space', -5], ['5', 'Digit5', 53], ['5', 'Numpad5', 53]]) {
  test(`${code} repeats continue to reach dialogue`, () => {
    const h = fixture();
    for (const repeat of [false, true, true]) assert.equal(h.send(key, code, repeat).defaultPrevented, true);
    assert.deepEqual(h.advances, [nativeKey, nativeKey, nativeKey]);
  });

  // GameOver_StepLoad 0x3e200 sets fast step15; StepKeyPress 0x3de80..
  // 0x3de88 copies it into the per-frame impulse for every delivered key.
  test(`${code} repeats replenish the credits fast impulse`, () => {
    const h = fixture({ credits: true });
    for (const repeat of [false, true, true]) {
      h.send(key, code, repeat);
      assert.equal(h.controller.state.step, 15);
      h.controller.step();
      assert.equal(h.controller.state.step, 3);
    }
    assert.deepEqual(h.advances, []);
  });
}

test('other keys retain their repeat routing', () => {
  const dialogue = fixture();
  dialogue.send('ArrowDown', 'ArrowDown', true);
  assert.equal(dialogue.advances.length, 1);
  const credits = fixture({ credits: true });
  // GameOver_StepKeyPress 0x3de80..0x3de88 arms step15 for every forwarded
  // phone key; GameOver_StepDraw 0x3dfd8..0x3e004 restores step3 after
  // each fast draw.
  for (const [key, code] of [['ArrowDown', 'ArrowDown'], ['Escape', 'Escape']]) {
    credits.send(key, code, true);
    assert.equal(credits.controller.state.step, 15);
    credits.controller.step();
    assert.equal(credits.controller.state.step, 3);
  }
  // MainActivity.toWipiKey 0x3d634 returns 0 for KEYCODE_X, so
  // dispatchKeyEvent 0x3d574 never queues it: no credits impulse.
  credits.send('x', 'KeyX', true);
  assert.equal(credits.controller.state.step, 3);
});

test('repeat does not bypass editor, modifier, pause, failed-frame or button guards', () => {
  for (const extras of [{ target: { tagName: 'INPUT' } }, { ctrlKey: true }, { altKey: true }, { isComposing: true }]) {
    const h = fixture();
    h.send('Enter', 'Enter', true, extras);
    assert.deepEqual(h.advances, []);
  }
  const button = fixture({ document: { activeElement: { tagName: 'BUTTON' } } });
  button.send('Enter', 'Enter', true);
  assert.deepEqual(button.advances, []);
  const paused = fixture({ pack1InputLive: () => false });
  paused.send('Enter', 'Enter', true);
  assert.deepEqual(paused.advances, []);
  for (const flag of ['failed', 'retainedPlan']) {
    const h = fixture({ credits: true });
    h.context.terminalCredits[flag] = true;
    h.send('Enter', 'Enter', true);
    assert.equal(h.controller.state.step, 3);
  }
});

test('packs 2 through 6 retain one-shot confirm delivery', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture({ pack });
    h.send('Enter', 'Enter');
    h.send('Enter', 'Enter', true);
    assert.deepEqual(h.advances, [-5]);
    const credits = fixture({ pack, credits: true });
    credits.send('Enter', 'Enter', true);
    assert.equal(credits.controller.state.step, 3);
    // S22-06 is a Pack-1 rule: the shared listener keeps the pre-existing
    // browser any-key impulse for Packs 2-6 (their own hosts own the
    // phone-key mapping and are outside this surface).
    const legacy = fixture({ pack, credits: true });
    legacy.send('x', 'KeyX');
    assert.equal(legacy.controller.state.step, 15);
  }
});

// S22-06: ENTER/SPACE on a focused BUTTON/A make keyActionFor return null
// (the host preserves native activation), but MainActivity.toWipiKey 0x3d634
// still maps KEYCODE_ENTER 66 -> -5 and dispatchKeyEvent 0x3d574 queues it;
// GameOver_StepKeyPress 0x3de60 accepts every delivered key. The unmapped
// credits branch must therefore deliver those forwarded phone keys, repeats
// included, or the original any-key impulse is lost.
test('S22-06 focused button Enter/Space still reaches the credits owner', () => {
  for (const [key, code] of [['Enter', 'Enter'], [' ', 'Space']]) {
    const h = fixture({ credits: true, document: { activeElement: { tagName: 'BUTTON' } } });
    for (const repeat of [false, true, true]) {
      h.send(key, code, repeat);
      assert.equal(h.controller.state.step, 15, `${code} repeat=${repeat} arms step15`);
      h.controller.step();
      assert.equal(h.controller.state.step, 3, `${code} draw restores step3`);
    }
    assert.deepEqual(h.advances, [], 'credits own the focused Enter/Space');
  }
  const guards = fixture({ credits: true, document: { activeElement: { tagName: 'BUTTON' } } });
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace'], ['x', 'KeyX']]) {
    guards.send(key, code);
    assert.equal(guards.controller.state.step, 3, `${key} has no phone key`);
  }
  for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }]) {
    guards.send('Enter', 'Enter', false, extra);
    assert.equal(guards.controller.state.step, 3, `${Object.keys(extra)[0]} chord stays host-owned`);
  }
  guards.send('Enter', 'Enter', false, { target: { tagName: 'INPUT' } });
  assert.equal(guards.controller.state.step, 3, 'editing target stays browser-owned');
});

test('notebook, minigame and quicksave keep their separate repeat guards', () => {
  // ItemMenu_KeyPressed 0x4b228 dispatches each delivered OK immediately.
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory: [0] }) });
  menu.open(0); menu.confirm();
  const notebook = fixture({ nativeMenu: menu, secondary: null, handleMenuEffect() {} });
  notebook.send('5', 'Digit5', true);
  assert.equal(menu.snapshot().popupOpen, true);
  assert.deepEqual(notebook.advances, []);
  for (const state of [
    { mg: {} },
    { quickSaveOwnsInput: () => true, quickSavePhase: () => 'tips' },
  ]) {
    const h = fixture(state);
    h.send('Enter', 'Enter', true);
    assert.deepEqual(h.advances, []);
  }
});
});

// --- tests/rop1-s09-keyword-icons.test.js ---
await __suiteDescribe("rop1-s09-keyword-icons", async () => {
const asset = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
const font = createBitmapFont(asset('font'));
const manifest = asset('manifest');
const images = new Map(manifest.images.map((image) => [image.id, image]));
const rpt1 = manifest.records.find((record) => record.name === 'c/RPT1').imageIds.map((id, index) => ({
  ...images.get(id), index,
}));
const descriptions = asset('catalogs').groups['6'].rows;

async function renderDescription(id, pack = 1) {
  const draws = [];
  const ctx = {
    fillStyle: '#ffffff',
    fillRect() {},
    save() {}, restore() {}, fillText() {}, strokeRect() {}, beginPath() {}, rect() {}, clip() {},
    moveTo() {}, lineTo() {}, stroke() {}, fill() {}, arc() {}, clearRect() {}, setTransform() {}, translate() {}, scale() {},
    measureText: () => ({ width: 10 }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
    drawImage(art, x, y) { draws.push({ icon: art.index, x, y }); },
  };
  ctx.canvas = { width: 240, height: 400 };
  const tracedFont = {
    ...font,
    drawGlyph(context, char, x, y, color) {
      draws.push({ char, x, y });
      return font.drawGlyph(context, char, x, y, color);
    },
  };
  const rptBySrc = new Map(rpt1.map((im) => [im.src, im]));
  const renderer = {
    ctx, font: tracedFont,
    invalidate() {}, present() {}, drawAnchored() {}, drawSpriteParts() {}, drawRunText() {},
    loadImage: async (url) => {
      const im = [...images.values()].find((i) => i.src === url);
      const rpt = rptBySrc.get(url);
      return { width: im?.width ?? 8, height: im?.height ?? 8, index: rpt?.index ?? -1, getContext: () => ctx };
    },
  };
  const kwCatalogs = loadCatalogs(asset('catalogs'));
  const kwOwner = createMenuOwner('kw-icons');
  const c = createRop1HostContext({
    GAME_PACK: { id: pack },
    request: 1, token: 1,
    gate: { issue: () => 1, current: () => 1, isCurrent: token => token === 1 },
    renderer,
    catalogs: kwCatalogs,
    manifest: loadManifest(manifest),
    session: { gamePack: { id: pack }, snapshot: () => ({ wait: null, error: null, queue: [], mapId: 0 }) },
    secondary: {
      kind: 'keyword',
      leaf: createKeywordMenu({ keywordStates: new Array(80).fill(0), catalogs: kwCatalogs, category: 1 }),
      detail: restampState(createKeywordDetail({ id, keywordState: 2, catalogs: kwCatalogs, packId: 1 }), kwOwner),
      owner: kwOwner,
    },
  });
  await c.paintSecondaryOverlay();
  return draws;
}

// KeywrodDscMenu_drawText 0x4be78..0x4bebc: (29,29), width=240-63.
// ItemData_DrawText3 0x4a700 -> HF_DrawTextAnchorH3 0x47b1c:
// 0x48480..0x484ec draws each RPT1 icon at pen-3 and advances by
// Gbm_getWidth 0x3f178. These coordinates were re-derived by executing
// those APK functions with i/RDI6_touch and c/RPT1 from the original VFS.
const expectedIcons = {
  2: [[1, 26, 74], [6, 88, 104]],
  3: [[1, 26, 74], [5, 88, 119]],
  6: [[1, 135, 59], [3, 190, 104], [4, 186, 134]],
  8: [[0, 106, 59]],
  49: [[1, 182, 74], [5, 106, 89], [6, 120, 89]],
  79: [[7, 168, 59]],
};
const expectedFollowers = {
  2: [['로', 56, 74], ['.', 96, 104]],
  3: [['로', 56, 74]],
  6: [['로', 165, 59], ['.', 29, 119], ['.', 196, 134]],
  8: [['를', 129, 59]],
  49: [['나', 29, 89], ['를', 128, 89]],
  79: [['을', 178, 59]],
};

for (const [id, expected] of Object.entries(expectedIcons)) {
  test(`keyword ${id} reserves the actual inline image widths`, async () => {
    const draws = await renderDescription(Number(id));
    assert.deepEqual(draws.filter((draw) => 'icon' in draw).map(({ icon, x, y }) => [icon, x, y]), expected);
    for (const [char, x, y] of expectedFollowers[id]) {
      assert.ok(draws.some((draw) => draw.char === char && draw.x === x && draw.y === y), `${char} at (${x},${y})`);
    }
  });
}

test('other packs retain the existing secondary-adapter icon metrics', async () => {
  const draws = await renderDescription(2, 2);
  assert.ok(draws.some((draw) => draw.char === '로' && draw.x === 37 && draw.y === 74));
});
});

// --- tests/rop1-s09-overdue-timer.test.js ---
await __suiteDescribe("rop1-s09-overdue-timer", async () => {
// GameFrame_drawTimer 0x3d2dc/0x3d310/0x3d340 divides signed remaining
// time BEFORE clamping only the fraction at 0x3d374. At -1000ms its
// seconds-units source X is -9. DM_DrawImageClip 0x340fc passes that to
// internalGrpCopyFrameBuffer 0x5f144..0x5f15c, shrinking width9 to zero;
// 0x5f1e8 skips it. Expiry is after all eight clip requests, at 0x3d620.
// Under Approved ROP1-B26 (S09-V01), overdue remaining time is clamped to 0
// so all digits display 00:00.00.
const cases = [
  [-1, [0, 0, 99, 0, 0, 90, 0, 0]],
  [-999, [0, 0, 99, 0, 0, 90, 0, 0]],
  [-1000, [0, 0, 99, 0, 0, 90, 0, 0]],
  [-1500, [0, 0, 99, 0, 0, 90, 0, 0]],
  [-10000, [0, 0, 99, 0, 0, 90, 0, 0]],
  [-60000, [0, 0, 99, 0, 0, 90, 0, 0]],
];
for (const [remaining, expected] of cases) {
  test(`Approved ROP1-B26 (S09-V01): signed countdown decomposition clamps at ${remaining}ms to 00:00.00`, () => {
    assert.deepEqual(timerDigitDraws(remaining).map(draw => draw.srcX), expected);
  });
}

function clock(pack = 1) {
  let now = 1000;
  const c = createRop1HostContext({ GAME_PACK: { id: pack }, Date: { now: () => now },
    performance: { now: () => now }, timerRun: {}, timerExpired: false,
    session: { gamePack: { id: pack } } });
  c.startTimer(5, 1);
  return { c, time: value => { now = value; } };
}

test('valid five-minute timer preserves signed paint time while save durations stay clamped', () => {
  const h = clock();
  assert.equal(h.c.timerRemainingMs(true), 300000);
  h.time(302000); // starts at1000, elapsed301000: remaining -1000
  assert.equal(h.c.timerRemainingMs(), 0);
  assert.equal(h.c.timerRemainingMs(true), -1000);
  h.c.pauseTimer();
  h.time(999999);
  assert.equal(h.c.timerRemainingMs(true), -1000, 'paused GameFrame_drawTimer uses frozen elapsed');
  assert.equal(h.c.timerRemainingMs(), 0);
  assert.equal(h.c.timerRun.minutes, 5);
});

test('other packs retain the previous clamped timer values', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = clock(pack);
    h.time(302000);
    assert.equal(h.c.timerRemainingMs(true), 0);
    h.c.pauseTimer();
    assert.equal(h.c.timerRemainingMs(true), 0);
  }
});

// Decode only this original indexed PNG: palette[0]=magenta transparency,
// palette[1]=digit ink. This verifies actual strip pixels, not fake glyphs.
function stripPixels() {
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
  const id = manifest.records.find(record => record.name === 'i/_IMG_TN').imageIds[0];
  const source = manifest.images.find(image => image.id === id);
  const bytes = fs.readFileSync(new URL(`../public${source.src}`, __TESTS_URL));
  assert.equal(bytes[24], 8);
  assert.equal(bytes[25], 3);
  const compressed = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    if (bytes.toString('ascii', offset + 4, offset + 8) === 'IDAT') compressed.push(bytes.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
  }
  const raw = inflateSync(Buffer.concat(compressed));
  const data = new Uint8Array(107 * 11);
  for (let y = 0; y < 11; y++) {
    const filter = raw[y * 108];
    for (let x = 0; x < 107; x++) {
      const left = x ? data[y * 107 + x - 1] : 0;
      const up = y ? data[(y - 1) * 107 + x] : 0;
      const corner = x && y ? data[(y - 1) * 107 + x - 1] : 0;
      const p = left + up - corner;
      const distances = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = distances[0] <= distances[1] && distances[0] <= distances[2] ? left : distances[1] <= distances[2] ? up : corner;
      const predictor = [0, left, up, Math.floor((left + up) / 2), paeth][filter];
      assert.notEqual(predictor, undefined);
      data[y * 107 + x] = (raw[y * 108 + x + 1] + predictor) & 255;
    }
  }
  return { width: 107, height: 11, data };
}

test('Approved ROP1-B26 (S09-V01): overdue seconds cell is clamped so all overdue countdowns paint 00:00.00', () => {
  const strip = stripPixels();
  const raster = remaining => {
    const pixels = new Uint8Array(240 * 20);
    paintTimerReadout({ drawImage(image, sx, sy, w, h, dx, dy) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (sx + x >= 0 && sx + x < image.width && image.data[(sy + y) * image.width + sx + x]) pixels[(dy + y) * 240 + dx + x] = 1;
      }
    } }, strip, remaining);
    return pixels;
  };
  const zero = raster(0);
  for (const remaining of [-1, -999, -1000, -1500, -10000, -60000]) {
    assert.deepEqual(raster(remaining), zero);
  }
});
});

// --- tests/rop1-s10-01-b139-choice-softkey-zone.test.js ---
await __suiteDescribe("rop1-s10-01-b139-choice-softkey-zone", async () => {
/**
 * Approved ROP1-B139 (S10-01, round 16): Pending-choice MENU CLR soft-key touch zone.
 *
 * Native APK reference (libroomofprey1.arm32):
 * - MainFrame_isPointInZone 0x4db3c..0x4db74: inclusive on all four edges
 *   (zx <= px <= zx + w && zy <= py <= zy + h).
 * - MainFrame_checkPointSoftKey2 0x4db78..0x4dbc0: calls MainFrame_isPointInZone
 *   with (x = lcdG[0x44] - 0x2a, y = lcdG[0x48] - 0x11, w = 0x28, h = 0xf) =
 *   (198, 383, 40, 15) on 240x400 -> x 198..238, y 383..398.
 * - EventMgr_checkTouchPoint 0x35788:
 *   - When EventMgr_isSelectPopup (0x35534) != 0 and phase (+0x1e) == 9
 *     (0x357a8..0x357b0 -> 0x357f8): tests MainFrame_checkPointSoftKey2 (0x35810);
 *     on hit calls GMenuFrame_OnMsgGameMenu(1) (0x3b2b8 at 0x35820), otherwise
 *     falls through to EventMgr_checkTouchSelect (0x35670 at 0x35828).
 *   - When EventMgr_isSelectPopup == 0 (0x3579c -> 0x357bc, including choice
 *     phase 0 and non-select EventMgr waits): calls MainFrame_checkPointSoftKey
 *     (0x4dc1c) -> '#' (0x23 at 0x4dc74) -> EventMgr_KeyPressed (0x379ac..0x379c0)
 *     for SKIP, else sends OK (-5 at 0x357e4).
 * - EventMgr_drawTextFrame 0x36f14..0x36f2c / 0x36f7c:
 *   - When isSelectPopup != 0: calls GameFrame_drawGameRBack (0x3cac4), which
 *     draws the 57px alpha-150 backing (x 183..239) and MI_DrawImage(W-2, H-2,
 *     _imgGameUi, child 2, anchor 0x24) at 0x3cbbc. DM_CalcAnchor 0x31df8
 *     places the 48x9 MENU CLR raster at x 190..237, y 389..397.
 *   - When isSelectPopup == 0: calls GameFrame_drawGameSkip (0x3c9b4), drawing
 *     the 39x10 '# SKIP' child 5 raster at x 199..237, y 388..397.
 * - GameFrame_checkTouchPoint 0x3c700 (0x3c760 sub r7, r7, #0x32): the ordinary
 *   room MENU CLR zone also starts at x = W - 50 = 190.
 *
 * Approved ROP1-B139 (S10-01): widen ONLY the Pack-1 phase-9 choice soft-key
 * zone so x0 = 190 (x 190..238, y 383..398), matching the drawn MENU CLR left
 * edge; keep y383..398, right edge x238, SKIP phases (x 198..238), checkTouchSelect
 * fallthrough at x <= 189, Approved ROP1-B92 left strip, B136 menu zones, and
 * Packs 2-6 unchanged.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const ELF_PATH = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const MAPS_PATH = resolve(ROOT, 'public/assets/maps.json');
const SPRITES_PATH = resolve(ROOT, 'public/assets/sprites.json');
const HAVE_ELF = existsSync(ELF_PATH);
const HAVE_ASSETS = existsSync(MAPS_PATH) && existsSync(SPRITES_PATH);

const mapsJson = HAVE_ASSETS ? JSON.parse(readFileSync(MAPS_PATH, 'utf8')) : null;
const spritesJson = HAVE_ASSETS ? JSON.parse(readFileSync(SPRITES_PATH, 'utf8')) : null;
const shippedImageDimensions = HAVE_ASSETS
  ? Object.fromEntries(mapsJson.maps.map(m => [m.imageId, { w: 275, h: 206 }]))
  : null;

function makeShippedM0F21Host() {
  const h = makeS05TouchHost({ choice: false, pack: 1 });
  const session = new GameSession({
    mapsJson,
    spritesJson,
    imageDimensions: shippedImageDimensions,
    clearCount: 1,
    profile: {
      format: 'roomofprey-profile-v1',
      version: 1,
      options: [5, 0, 0, 3, 0],
      endings: [2, 0, 0],
    },
  });
  session.startNewGame({ route: 1 });
  const drainToIdle = () => {
    for (let guard = 0; guard < 2000 && (session.wait !== null || session.funcQueue.length > 0); guard += 1) {
      if (session.wait === 'dialogue') {
        session.advanceDialogue();
      } else if (session.wait === 'popup') {
        session.dismissPopup();
      } else {
        session.didRender();
        session.tick();
      }
    }
    assert.equal(session.wait, null);
    assert.equal(session.funcQueue.length, 0);
  };
  drainToIdle();
  // Shipped map-0 route to M0F21: door event 2 -> box event 13 (cutter 13) -> use cutter on box event 13.
  assert.equal(session.inspect(2), true);
  drainToIdle();
  assert.equal(session.inspect(13), true);
  drainToIdle();
  assert.equal(useItemOn(session, 0, 13).dispatched, true);
  for (let guard = 0; guard < 500 && session.wait !== 'select'; guard += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.didRender();
      session.tick();
    }
  }
  assert.equal(session.wait, 'select');
  assert.deepEqual(session.snapshot().select.options.map(o => o.labelText), ['이건 꿈이다', '아니, 현실이다']);
  session.drainEffects();

  h.session = session;
  h.c.session = session;
  h.c.lastSnap = session.snapshot();
  h.c.choiceOwner = {
    session,
    id: session.select.id,
    controller: createNativeChoice(choiceRequestFor(session.snapshot())),
    pendingPoint: null,
  };
  let finger = 0;
  return {
    ...h,
    session,
    tap(x, y) {
      const event = pointer(++finger, x, y);
      h.c.routeCanvasPointer({ x, y }, event);
      h.c.pack1Gesture?.pointerUp(event);
    },
    renderChoicePoint() {
      h.c.consumeNativeChoicePoint();
    },
  };
}

function makeEventHost({ pack = 1, script = '25ff070e02', strings = [{ id: 7, text: 'Line' }] } = {}) {
  const h = makeS05Host({ pack, script, strings });
  const tickSkip = [];
  const acks = [];
  const origTick = h.session.tick.bind(h.session);
  h.session.tick = (...args) => {
    tickSkip.push(h.session.skipping);
    return origTick(...args);
  };
  Object.assign(h.c, {
    nativeTitleReturnOwnsInput: () => false,
    noteGameTouchForGhostClick() {},
    backGestureInstalled: false,
    isFrameErrorVisible: () => false,
    isChoiceSoftkeyPoint,
    choiceOwnerLive: () => false,
    INSPECT: false,
    lastGeometry: null,
    dismissPopupOfType: type => acks.push(type),
    runAction: (_label, run) => run(h.c.request),
    audioOwner: { markNativeRoomReturn() {} },
    tickDialogueReveal() {},
    dialogueLayout: () => null,
  });
  let finger = 0;
  return {
    ...h,
    tickSkip,
    acks,
    tap(x, y = 390) {
      const event = pointer(++finger, x, y, true);
      h.c.routeCanvasPointer({ x, y }, event);
      h.c.pack1Gesture?.pointerUp(event);
    },
  };
}

test('ROP1-B139 ELF + HUD art: MENU CLR covers x190..237 while APK softkey2 tested x198..238', { skip: !HAVE_ELF && 'guest binary not staged' }, () => {
  const bin = readFileSync(ELF_PATH);
  const u32 = va => bin.readUInt32LE(va);
  const blTarget = va => {
    const w = u32(va);
    assert.equal((w >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    return va + 8 + ((w << 8) >> 8) * 4;
  };
  // MainFrame_checkPointSoftKey2 0x4db78 -> MainFrame_isPointInZone(W-0x2a, H-0x11, 0x28, 0xf)
  assert.equal(u32(0x4db90), 0xe3a0c028, 'w = 0x28 (40) @0x4db90');
  assert.equal(u32(0x4dba0), 0xe2433011, 'y = H - 0x11 (383) @0x4dba0');
  assert.equal(u32(0x4dba4), 0xe3a0c00f, 'h = 0x0f (15) @0x4dba4');
  assert.equal(u32(0x4dba8), 0xe242202a, 'x = W - 0x2a (198) @0x4dba8');
  assert.equal(blTarget(0x4dbb0), 0x4db3c, 'bl MainFrame_isPointInZone @0x4dbb0');
  // EventMgr_checkTouchPoint 0x35788 phase-9 branch 0x357f8..0x35828
  assert.equal(blTarget(0x35810), 0x4db78, 'bl MainFrame_checkPointSoftKey2 @0x35810');
  assert.equal(blTarget(0x35820), 0x3b2b8, 'bl GMenuFrame_OnMsgGameMenu(1) @0x35820');
  assert.equal(blTarget(0x35828), 0x35670, 'bl EventMgr_checkTouchSelect @0x35828');
  // GameFrame_drawGameRBack 0x3cac4 draws child 2 at (W-2, H-2) anchor 0x24 -> x190..237, y389..397
  assert.equal(u32(0x3cbb0), 0xe3a0c024, 'anchor 0x24 @0x3cbb0');
  assert.equal(u32(0x3cbb4), 0xe3a03002, 'child 2 (MENU CLR) @0x3cbb4');
  // GameFrame_checkTouchPoint 0x3c700 ordinary room MENU CLR left edge = W - 0x32 = 190
  assert.equal(u32(0x3c760), 0xe2477032, 'ordinary room MENU CLR x0 = W - 0x32 (190) @0x3c760');

  const menuDims = HUD_CHILD_DIMS[HUD_RIGHT_LABEL.child];
  const [mx, my] = applyAnchor(HUD_RIGHT_LABEL.x, HUD_RIGHT_LABEL.y, menuDims.w, menuDims.h, HUD_ANCHOR_RIGHT_BOTTOM);
  assert.deepEqual({ x0: mx, x1: mx + menuDims.w - 1, y0: my, y1: my + menuDims.h - 1 }, {
    x0: 190, x1: 237, y0: 389, y1: 397,
  });
  const skipDims = HUD_CHILD_DIMS[HUD_SKIP_LABEL.child];
  const [sx, sy] = applyAnchor(HUD_SKIP_LABEL.x, HUD_SKIP_LABEL.y, skipDims.w, skipDims.h, HUD_ANCHOR_RIGHT_BOTTOM);
  assert.deepEqual({ x0: sx, x1: sx + skipDims.w - 1, y0: sy, y1: sy + skipDims.h - 1 }, {
    x0: 199, x1: 237, y0: 388, y1: 397,
  });
});

test('Approved ROP1-B259 (S06-01): taps on every pixel of the drawn 57x15 MENU button (x183..239, y383..399) during shipped M0F21 choice install the reference notebook', { skip: !HAVE_ASSETS && 'pack-1 assets not staged' }, () => {
  // Fresh shipped M0F21 hosts for the drawn button corners (183,385) and (239,399)
  // through routeCanvasPointer -> consumeNativeChoicePoint before checking constants.
  for (const [x, y] of [[183, 385], [239, 399]]) {
    const fresh = makeShippedM0F21Host();
    fresh.tap(x, y);
    assert.equal(fresh.menu.isOpen(), false, `(${x},${y}) waits for Render`);
    fresh.renderChoicePoint();
    // S10-01: the Render-owned install commits after this tick's choice
    // paint; the notebook itself composes from the next 50 ms tick.
    assert.equal(fresh.menu.isOpen(), false, `(${x},${y}) installs the notebook after the Render paint`);
    assert.deepEqual(fresh.c.choiceOwner.pendingMenuOpen && {
      tab: fresh.c.choiceOwner.pendingMenuOpen.tab,
      refMode: fresh.c.choiceOwner.pendingMenuOpen.refMode,
    }, { tab: 1, refMode: true }, `(${x},${y}) installs GMenuFrame_OnMsgGameMenu(1)`);
  }
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });

  // Sweep the drawn button's left columns x183..198 across top (383), middle (390),
  // bottom (399) and the old native corners, driving routeCanvasPointer -> consumeNativeChoicePoint.
  const probePoints = [];
  for (let x = 183; x <= 198; x += 1) {
    for (const y of [383, 390, 399]) probePoints.push([x, y]);
  }
  probePoints.push([218, 390], [237, 383], [237, 397], [238, 398], [239, 385], [239, 399]);

  const h = makeShippedM0F21Host();
  for (const [x, y] of probePoints) {
    h.c.choiceOwner.pendingMenuOpen = null;
    h.tap(x, y);
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) waits for Render`);
    h.renderChoicePoint();
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) installs the notebook after the Render paint`);
    assert.equal(h.c.choiceOwner.pendingMenuOpen?.tab, 1, `(${x},${y}) installs tab 1 (GMenuFrame_OnMsgGameMenu(1))`);
    assert.equal(h.c.choiceOwner.pendingMenuOpen?.refMode, true, `(${x},${y}) enters restricted choiceRef mode`);
    assert.equal(h.session.select.selected, 0, `(${x},${y}) does not move choice selection`);
    assert.equal(h.session.select.confirmed, false, `(${x},${y}) does not confirm the choice`);
  }

  // Outside the drawn button: x<183, y<383, y>399, and the Approved
  // ROP1-B92 left strip do NOT install the notebook.
  for (const [x, y] of [
    [182, 383], [182, 390], [182, 397], [182, 399],
    [218, 382], [190, 382], [197, 382],
    [20, 390], [5, 395],
  ]) {
    h.c.choiceOwner.pendingMenuOpen = null;
    h.tap(x, y);
    h.renderChoicePoint();
    assert.equal(h.c.choiceOwner.pendingMenuOpen, null, `(${x},${y}) outside x183..239/y383..399 must not install the notebook`);
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) outside x183..239/y383..399 must not open the notebook`);
    assert.equal(h.session.select.selected, 0);
    assert.equal(h.session.select.confirmed, false);
  }
});

test('Approved ROP1-B259 (S06-01): the drawn MENU button x183..239 wins before checkTouchSelect while x182 falls through to checkTouchSelect', () => {
  // Construct a tall 3-way op50 choice whose bottom row (x32..207) extends across y=383..398,
  // directly proving that x183..197 routes to GMenuFrame_OnMsgGameMenu(1) BEFORE row hit testing
  // while x182 falls through to EventMgr_checkTouchSelect (choiceTapRow).
  const multi = Array.from({ length: 10 }, (_, i) => `L${i}`).join(';');
  const hFor = () => {
    const base = makeS05Host({
      w: 275,
      h: 206,
      pack: 1,
      script: '320708090a030405',
      strings: [
        { id: 7, text: 'Choose' },
        { id: 8, text: multi },
        { id: 9, text: multi },
        { id: 10, text: multi },
      ],
    });
    const { c, session } = base;
    Object.assign(c, {
      nativeTitleReturnOwnsInput: () => false,
      noteGameTouchForGhostClick() {},
      backGestureInstalled: false,
      backGestureScreen: null,
      isFrameErrorVisible: () => false,
      eventZoneTapDecision: () => null,
      hitTestHudBottom,
      isChoiceSoftkeyPoint,
      pointInRowInclusive: (px, py, row) => (
        px >= row.x && px <= row.x + row.w - 1 && py >= row.y && py <= row.y + row.h - 1
      ),
      INSPECT: false,
      runAction: (_label, run) => run(c.request),
      choiceOwner: {
        session,
        id: session.select.id,
        controller: createNativeChoice(choiceRequestFor(session.snapshot())),
        pendingPoint: null,
      },
    });
    // Production lane seams already live on c (routeCanvasPointer,
    // queueNativeChoicePoint, consumeNativeChoicePoint, choiceOwnerLive,
    // choiceTapRow, choiceConfirmRow).
    let finger = 0;
    return {
      ...base,
      tap(x, y) {
        c.routeCanvasPointer({ x, y }, pointer(++finger, x, y));
      },
      renderPoint() {
        c.consumeNativeChoicePoint();
      },
    };
  };

  const probe = hFor();
  const row2 = probe.c.choiceOwner.controller.snapshot().rows[2];
  assert.ok(row2.x <= 182 && row2.x + row2.w - 1 >= 197, 'row 2 spans x182..197');
  assert.ok(row2.y <= 390 && row2.y + row2.h - 1 >= 390, 'row 2 covers y=390');

  // x=183..197 at y=390 hits the drawn MENU button BEFORE checkTouchSelect.
  for (const x of [183, 190, 194, 197]) {
    const h = hFor();
    h.tap(x, 390);
    h.renderPoint();
    // S10-01: the Render-owned install paints after this tick's choice frame.
    assert.equal(h.c.choiceOwner.pendingMenuOpen?.refMode, true, `(${x},390) installs the reference notebook instead of hitting row 2`);
    assert.equal(h.menu.isOpen(), false, `(${x},390) composes the notebook from the next tick`);
    assert.equal(h.session.select.selected, 0);
    assert.equal(h.session.select.confirmed, false);
  }

  // x=182 at y=390 misses the drawn button and falls through to checkTouchSelect, selecting row 2.
  const fallthrough = hFor();
  fallthrough.tap(182, 390);
  fallthrough.renderPoint();
  assert.equal(fallthrough.c.choiceOwner.pendingMenuOpen ?? null, null, '(182,390) does not install the reference notebook');
  assert.equal(fallthrough.menu.isOpen(), false, '(182,390) does not open reference notebook');
  assert.equal(fallthrough.session.select.selected, 2, '(182,390) falls through to checkTouchSelect and selects row 2');
  assert.equal(fallthrough.session.select.confirmed, false);
});

test('Approved ROP1-B259 (S06-01): SKIP phases cover the drawn button x183..239/y383..399 in Pack 1 and Packs 2-6 keep x198..238/y383..398 unchanged', () => {
  // 1) Non-select dialogue + delay EventMgr waits: x<183, y<383 and the B92
  // left strip must NOT start skip; every drawn-button pixel x183..239/y383..399 starts skip.
  for (const [x, y] of [[182, 390], [190, 382], [182, 399], [20, 390]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.tickSkip[0], false, `dialogue tap at (${x},${y}) must not arm SKIP`);
    assert.equal(h.session.skipping, false);
  }
  for (const [x, y] of [[183, 385], [190, 390], [193, 390], [197, 390], [198, 383], [198, 390], [237, 397], [238, 398], [238, 397], [237, 398], [239, 399]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.tickSkip[0], true, `dialogue tap at (${x},${y}) still arms SKIP`);
  }

  // Pure eventZoneTapDecision check on popup + dialogue + Approved ROP1-B92 left strip:
  // S06-01 (round 25): the grown zone needs the painted button, so these
  // synthetic snaps carry the framed (mode 0) dialogue the host runs.
  const probeHost = makeEventHost({ pack: 1 });
  const dialogueSnap = { error: null, wait: 'dialogue', dialogue: { mode: 0, face: null }, skipping: false, queue: [{ id: 1 }] };
  const popupSnap = { error: null, wait: 'popup', popup: { type: 2, id: 1 }, dialogue: { mode: 0, face: null }, skipping: false, queue: [{ id: 1 }] };
  for (const x of [182]) {
    assert.equal(probeHost.c.eventZoneTapDecision({ x, y: 390 }, dialogueSnap), null);
    assert.equal(probeHost.c.eventZoneTapDecision({ x, y: 390 }, popupSnap), null);
  }
  for (const [x, y] of [[183, 385], [190, 390], [197, 390], [198, 390], [239, 399], [238, 398]]) {
    assert.equal(probeHost.c.eventZoneTapDecision({ x, y }, dialogueSnap), 'start-skip');
    assert.equal(probeHost.c.eventZoneTapDecision({ x, y }, popupSnap), 'dismiss-popup');
  }
  // S06-01 (round 25): with no framed textbox the pre-B259 B145 zone decides.
  const bareDialogueSnap = { error: null, wait: 'dialogue', dialogue: null, skipping: false, queue: [{ id: 1 }] };
  assert.equal(probeHost.c.eventZoneTapDecision({ x: 183, y: 385 }, bareDialogueSnap), null, 'no button (183,385) is ordinary OK');
  assert.equal(probeHost.c.eventZoneTapDecision({ x: 238, y: 398 }, bareDialogueSnap), null, 'no button (238,398) is outside B145');
  assert.equal(probeHost.c.eventZoneTapDecision({ x: 200, y: 390 }, bareDialogueSnap), 'start-skip', 'no button (200,390) still skips inside B145');
  assert.equal(probeHost.c.eventZoneTapDecision({ x: 198, y: 382 }, dialogueSnap), null);
  assert.equal(probeHost.c.eventZoneTapDecision({ x: 20, y: 390 }, dialogueSnap), null, 'Approved ROP1-B92 left strip unchanged');

  // 2) Choice phase 0 (after 8 confirmation paints, isSelectPopup == 0 -> SKIP):
  // every drawn-button pixel arms skip; phases 8..1 consume without menu/skip.
  for (const x of [183, 190, 197]) {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > 0) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(x, 390);
    h.renderPoint();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.session.skipping, true, `phase 0 tap at (${x},390) arms SKIP`);
  }
  {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > 0) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(182, 390);
    h.renderPoint();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.session.skipping, false, 'phase 0 tap at (182,390) stays outside SKIP');
  }
  {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > 0) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(198, 390);
    h.renderPoint();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.session.skipping, true, 'phase 0 tap at (198,390) still arms SKIP');
  }
  for (const phase of [8, 1]) {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > phase) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(190, 390);
    h.renderPoint();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.session.skipping, false);
  }

  // 3) Packs 2-6 shared-host paths remain identical at x198..238.
  for (const pack of [2, 3, 4]) {
    const choiceMiss = makeS05TouchHost({ choice: true, pack });
    choiceMiss.tap(197, 390);
    assert.equal(choiceMiss.menu.isOpen(), false, `pack ${pack} choice (197,390) stays outside softkey`);
    const choiceHit = makeS05TouchHost({ choice: true, pack });
    choiceHit.tap(198, 390);
    assert.equal(choiceHit.menu.isOpen(), true, `pack ${pack} choice (198,390) still opens softkey`);

    const evtMiss = makeEventHost({ pack });
    evtMiss.tap(197, 390);
    assert.equal(evtMiss.session.skipping, false, `pack ${pack} event (197,390) stays outside skip`);
    const evtHit = makeEventHost({ pack });
    evtHit.tap(198, 390);
    assert.equal(evtHit.session.skipping, true, `pack ${pack} event (198,390) still starts skip`);
  }
});
});

// --- tests/rop1-s10-01-choice-menu-render-tick.test.js ---
await __suiteDescribe("rop1-s10-01-choice-menu-render-tick", async () => {
/**
 * S10-01 (round 21): a MENU CLR tap during an unconfirmed choice is
 * Render-owned and must not paint the notebook one tick early.
 *
 * Native APK reference (libroomofprey1.arm32):
 * - EventMgr_Render 0x39688 starts with MainFrame_isTouchState 0x4e014
 *   (0x39694). When a point is latched it calls EventMgr_checkTouchPoint
 *   0x35788 (0x39744) and then BRANCHES BACK to 0x396a8: the same invocation
 *   still runs EventMgr_tickEvent 0x39510, EventMgr_drawMap 0x3786c,
 *   EventMgr_drawScreenEffect 0x370e8, EventMgr_drawText and
 *   EventMgr_drawSelect 0x35b30, so the retiring choice frame is painted.
 * - EventMgr_checkTouchPoint 0x35788: EventMgr_isSelectPopup 0x35534 and
 *   phase == 9 (0x357a8..0x357b0) -> MainFrame_checkPointSoftKey2 0x4db78
 *   (0x35810). On a hit it calls GMenuFrame_OnMsgGameMenu(1) 0x3b2b8
 *   (0x35820).
 * - GMenuFrame_OnMsgGameMenu 0x3b2b8 -> GMenuFrame_Initialize 0x3b208
 *   (Char/KW/Option init, setSelMenu) then tail-calls
 *   GMenuFrame_SetElementFunc 0x3af28 (0x3b2c4): MainFrame_ElementAt 0x4da70
 *   installs GMenuFrame_Render 0x3b484 and MainFrame_ElementPointXY 0x4df7c
 *   clears the touch point. GMenuFrame_Initialize 0x3b260 tail-calls
 *   MyTimer_setFrameRateMenu 0x56760, which stores the 50 ms menu period.
 *   Nothing paints GMenuFrame during the tap tick; the next 50 ms tick
 *   dispatches the installed 0x3b484.
 *
 * The port used to open the notebook inside consumeNativeChoicePoint before
 * session.tick/renderGame, so renderGame composed the menu on the tap tick and
 * skipped the retiring EventMgr frame (paintNativeChoice/didRender). The fix
 * keeps the native state install on the tap tick and commits it after that
 * tick's paint; the menu composes on the next tick. This test drives the real
 * gameStep/renderGame/consumeNativeChoicePoint/commitNativeMenuOpen with the
 * real GameSession, choice controller and native menu; only render leaves are
 * spies, so it asserts ordering and the paint owner, not pixels.
 */

function build({ pack = 1 } = {}) {
  const h = makeS05Host({ w: 275, h: 206, pack, script: '330708090304', strings: [
    { id: 7, text: 'Choose' }, { id: 8, text: 'First' }, { id: 9, text: 'Second' },
  ] });
  const { c, session } = h;
  const log = [];
  const didRender = [];
  c.dialogueLayout = dialogueLayout;
  c.layoutText = (rawText) => {
    const chars = Array.from(rawText);
    return { pages: [{ rawStart: 0, rawEnd: chars.length,
      lines: [{ items: chars.map((ch, i) => ({ kind: 'glyph', char: ch, rawIndex: i, advance: 8 })) }] }] };
  };
  c.bitmapFont = {};
  c.iconAdvances = [];
  c.textRevealMode = 'basic';
  c.pagesCache = { key: null, textbox: null, pages: [], nativePagePending: false,
    nativeRevealPage: 0, nativeRawOffset: 0 };
  c.pageIndex = 0;
  c.revealShown = 0;
  c.isChoiceSoftkeyPoint = isChoiceSoftkeyPoint;
  c.notify = (msg) => log.push(['notify', String(msg)]);
  Object.assign(c, {
    menuReturnPaint: null, menuRepaintWanted: null, quickSaveState: null, INSPECT: false,
    buildInspector() {}, syncChrome() {}, lastGeometry: null, lastPanelSig: null,
    syncNativeCursorMovementMode() {}, nativeMenuArtAvailable: () => true,
    nativeTitleReturnOwnsInput: () => false,
    portraits: { ...(c.portraits || {}), step() {} },
    placedSprites: { commit() {} },
    manifest: loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'))),
    catalogs: loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8'))),
    beginOverviewMenuRender: () => { log.push(['beginOverviewMenuRender']); return true; },
    renderer: {
      ctx: makeStubCtx({ canvas: { width: 240, height: 400 } }),
      font: { drawGlyph() {}, drawLine() {} },
      loadImage: async () => ({ width: 8, height: 8, getContext: () => makeStubCtx() }),
      drawAnchored() {}, drawSpriteParts() {}, drawRunText() {},
      render: async () => { log.push(['renderer.render']); return { status: 'painted' }; },
      prepareScene: async (scene) => { log.push(['buildSceneState', { sceneWait: scene?.wait ?? null }]); return { status: 'ready', scene }; },
      commitPreparedScene: (_prep, opts) => {
        if (opts?.choice) {
          log.push(['commitPreparedScene.choice']);
          opts.choice({ ctx: makeStubCtx({ createPattern: () => ({}), canvas: { width: 240, height: 400 } }), font: { drawGlyph() {}, drawLine() {} } });
        } else log.push(['commitPreparedScene.room']);
        return { status: 'painted' };
      },
      present() { log.push(['renderer.present']); },
      invalidate() {},
    },
    syncChoiceOwner: () => c.choiceOwner,
    buildNativeChoicePlan: () => ({ close: false }),
    validateNativeChoiceAssets: () => {},
    probeChoiceDrawable: () => {},
    choiceReceiptCurrent: () => true,
    paintNativeChoice: () => { log.push(['paintNativeChoice']); },
    paintSessionAcquisitionOverlay: async () => {},
    choicePaintTracker: { shouldAdvance: () => false },
    sessionAcquireModel: () => null,
    resolveAcquisitionArt: async () => ({}),
    validateAcquisitionAssets: () => {},
    acquisitionIdentityOf: () => null,
    popupAckStillValid: () => false,
    sessionPopupSeq: 0,
    GAME_PACK: { id: pack },
    GameHaltError: class GameHaltError extends Error {},
    OpeningHaltError: class OpeningHaltError extends Error {},
    QUICKSAVE_DONE_TEXT_ID: 0, QUICKSAVE_NOTICE_WIDTH: 0,
    QUICKSAVE_PHASE_DONE: 0, QUICKSAVE_SAVING_TEXT_ID: 0,
    processNativeQuitSaveRender: () => true, processQuickSaveRender: () => true,
    stampQuickSavePaint() {}, quickSavePaint: null, quickSaveGen: 0,
    consumeNativeWorldPoint() {}, lastTick: 0,
    menuUiText: () => '', paintAcquisition() {}, paintCommonNotice() {},
    describeCommonNoticeDraw: () => null, finishNativeCursorPaint: () => true,
    finishNativeRoomTimerPaint: () => true, timerRemainingMs: () => 0,
    takeOwnedAction() {}, terminalGo() {}, ensureGameOverOwner() {},
    closeNativeMenuSilent() {}, choiceResumeDue: () => false,
    pack1InputLive: () => false, canvas: { dataset: {} },
    nativeCursorPaintReceipt: () => null,
  });
  // makeS05Host's fixture overrides replace renderGame with a paint
  // recorder; reinstall the room-paint lane so the real renderGame (and its
  // choice commit) runs against the stub renderer above.
  installRop1RoomPaintLane(c);
  // Production lane seams already live on c; only the choice owner below is
  // fixture state the lanes do not create on their own.
  c.choiceOwner = { session, id: session.select.id,
    controller: createNativeChoice(choiceRequestFor(session.snapshot())), pendingPoint: null };
  const origDid = session.didRender.bind(session);
  session.didRender = () => { didRender.push(log.length); return origDid(); };
  return { ...h, c, session, log, didRender };
}

async function warm(h) {
  const pending = h.c.gameStep(h.c.request);
  if (pending && typeof pending.then === 'function') await pending;
  h.log.length = 0;
  h.didRender.length = 0;
}

test('S10-01: the MENU CLR tap tick paints the retiring choice frame; the notebook composes on the next tick', async () => {
  const h = build();
  const { c, session, log } = h;
  await warm(h);
  c.queueNativeChoicePoint(200, 390);
  assert.deepEqual({ ...c.choiceOwner.pendingPoint }, { x: 200, y: 390 });
  const step = c.gameStep(c.request);
  assert.equal(c.nativeMenu.isOpen(), false, 'the tap tick must not compose the notebook');

  await step;
  // Tap tick = one EventMgr_Render invocation: touch service, tickEvent,
  // drawMap/drawText/drawSelect (the port's choice commit + didRender).
  assert.ok(log.some(([kind]) => kind === 'commitPreparedScene.choice'), 'the retiring choice frame is painted as the frame owner');
  assert.equal(c.menuPaintIdentity.seq, 0, 'GMenuFrame does not paint on the tap tick');
  assert.ok(log.some(([kind]) => kind === 'buildSceneState'), 'the room scene is prepared on the tap tick');
  assert.equal(h.didRender.length, 1, 'EventMgr_Render advanced the room render once (didRender)');
  assert.equal(session.select.selected, 0);
  assert.equal(session.select.confirmed, false);
  // The GMenuFrame install itself belongs to the tap tick (menu init,
  // 50 ms period, cleared touch point), exactly as GMenuFrame_SetElementFunc
  // 0x3af28/MainFrame_ElementPointXY 0x4df7c; only the paint moves.
  assert.equal(c.nativeMenu.isOpen(), true, 'the notebook state installs at the end of the tap tick');
  assert.equal(c.nativeMenu.snapshot().choiceRef, true);
  assert.equal(c.nativeMenu.snapshot().tab, 1);
  assert.equal(c.choiceOwner.pendingPoint, null, 'ElementPointXY clears the raw touch slot');

  // Next frame = the installed GMenuFrame_Render: the menu cadence branch
  // calls renderGame directly (no VM tick) and composes the notebook.
  log.length = 0;
  await c.renderGame(c.request, null, true);
  assert.ok(c.menuPaintIdentity.seq > 0, 'the notebook composes on the next tick');
  assert.equal(log.some(([kind]) => kind === 'commitPreparedScene.choice'), false, 'no second choice paint');
  assert.equal(session.select.selected, 0);
  assert.equal(session.select.confirmed, false);
});

test('S10-01 control: no MENU CLR tap keeps the ordinary choice tick unchanged', async () => {
  const h = build();
  await warm(h);
  await h.c.gameStep(h.c.request);
  assert.ok(h.log.some(([kind]) => kind === 'commitPreparedScene.choice'));
  assert.equal(h.c.menuPaintIdentity.seq, 0);
  assert.equal(h.didRender.length, 1);
  assert.equal(h.c.nativeMenu.isOpen(), false);
});

test('S10-01 control: the keyboard entry (CLR/Escape path) still opens immediately', async () => {
  const h = build();
  await warm(h);
  // App key routing for the choice 'cancel' action calls openNativeMenu(1,
  // { choiceRef: true }) directly; that path is KeyPressed-owned in the APK
  // and keeps its immediate commit/paint schedule.
  assert.equal(h.c.openNativeMenu(1, { choiceRef: true }), true);
  assert.equal(h.c.nativeMenu.isOpen(), true);
  assert.equal(h.c.nativeMenu.snapshot().choiceRef, true);
  assert.equal(h.c.nativeMenu.snapshot().tab, 1);
  h.log.length = 0;
  await h.c.renderGame(h.c.request, null, true);
  assert.ok(h.c.menuPaintIdentity.seq > 0, 'the keyboard-entered notebook composes on render');
  assert.equal(h.log.some(([kind]) => kind === 'commitPreparedScene.choice'), false);
});

test('S10-01: packs 2-6 never take the Render-owned Pack-1 deferral', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = build({ pack });
    await warm(h);
    // consumeNativeChoicePoint itself is Pack-1 gated; a stored Phase-9 point
    // must not install any notebook state in the shared host.
    h.c.choiceOwner.pendingPoint = { x: 200, y: 390 };
    await h.c.gameStep(h.c.request);
    assert.equal(h.c.nativeMenu.isOpen(), false, `pack ${pack}`);
    assert.equal(h.c.choiceOwner.pendingMenuOpen ?? null, null, `pack ${pack}`);
  }
});
});

// --- tests/rop1-s10-choice-continuation.test.js ---
await __suiteDescribe("rop1-s10-choice-continuation", async () => {
function frames(opcode = 51, pack = 1, suffix = [20, 2]) {
  const command = opcode === 50 ? [50, 7, 8, 9, 10, 3, 4, 5] : [51, 7, 8, 9, 3, 4];
  const strings = [
    { id: 7, text: 'Choose' }, { id: 8, text: 'First' }, { id: 9, text: 'Second' }, { id: 10, text: 'Third' },
  ];
  const h = makeS05Host({ pack, script: pack === 2 ? '' : Buffer.from([...command, ...suffix]).toString('hex'), strings });
  if (pack === 2) {
    // Phase 2B decoupling: Pack 2 owns canonical RoP2GameSession (where
    // finishSelectResume defers pump via shouldDeferPumpOnSelectResume).
    const rop2Room = {
      id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }, { id: 2, hex: '02' }] },
      functions: { chunks: [
        { id: 0, hex: '' },
        { id: 1, hex: Buffer.from([65, 0, 7, 8, 9, 3, 4, 21, 2]).toString('hex') },
        { id: 2, hex: Buffer.from([37, 7, 0]).toString('hex') },
      ] },
      strings: { entries: strings },
    };
    const rop2Session = new RoP2GameSession({
      mapsJson: { maps: [rop2Room] }, spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 350, h: 206 } }, gamePack: registry.ROP2_PACK,
    });
    rop2Session.enterMap(900);
    rop2Session.drainEffects();
    h.session = rop2Session;
    h.c.session = rop2Session;
    h.c.maps = rop2Session.mapsById;
    h.c.lastSnap = rop2Session.snapshot();
  }
  const { c, session } = h;
  session.nativeCursorInput = null; // The controlled event owns the frame, without a room cursor.
  if (pack !== 2) {
    const map = session.mapsById.get(900);
    map.conditions.chunks.push({ id: 2, hex: '02' });
    map.functions.chunks.push({ id: 2, hex: '25ff07' });
  }
  const choiceReq = choiceRequestFor(session.snapshot());
  const owner = { session, id: session.select.id, controller: createNativeChoice(pack === 2 ? { ...choiceReq, opcode: 51 } : choiceReq) };
  const paints = [], effects = [], tasks = [];
  const noop = () => {};
  let busy = false;
  Object.assign(c, {
    choiceOwner: owner, choicePaintTracker: createChoicePaintTracker(),
    buildNativeChoicePlan, validateNativeChoiceAssets, isSameChoiceReceipt, isSameOwnerSession,
    isChoiceSoftkeyPoint, pointInRowInclusive,
    quickSaveState: null, menuRepaintWanted: null, pagesCache: {}, INSPECT: false,
    manifest: loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'))),
    tickDialogueReveal: () => false, nativeTitleReturnOwnsInput: () => false,
    syncChoiceOwner: () => session.wait === 'select' ? owner : null,
    probeChoiceDrawable: noop, paintSessionAcquisitionOverlay: noop,
    resolveChoiceArt: async () => ({ rmgm: [null, { width: 1, height: 1 }], font: { drawLine: noop } }),
    // Art/raster are separate seams: execute the COMPLETE production
    // Process/render/receipt path with deterministic successful frames.
    renderer: {
      prepareScene: async scene => ({ status: 'ready', scene: { ...scene, wait: session.snapshot().wait, dialogue: scene.dialogue ?? session.snapshot().dialogue } }),
      commitPreparedScene: (prepared, overlays) => {
        paints.push({ ...prepared.scene });
        overlays.choice?.({ ctx: makeStubCtx({ createPattern: () => ({}), canvas: { width: 240, height: 400 } }), font: { drawGlyph() {}, drawLine() {} } });
        return { status: 'painted' };
      },
      render: async scene => { paints.push({ ...scene, wait: session.snapshot().wait, dialogue: scene.dialogue ?? session.snapshot().dialogue }); return { status: 'painted' }; },
      present: noop,
    },
    afterResume: () => { c.lastSnap = session.snapshot(); effects.push(...session.drainEffects()); },
  });
  const realProcessEffects = c.processEffects;
  c.processEffects = (rows, token) => { effects.push(...rows); return realProcessEffects(rows, token); };
  // makeS05Host replaces renderGame with a recorder; restore the real
  // room-paint lane so frames paint through the stub renderer above.
  installRop1RoomPaintLane(c);
  const wrappedProcessEffects = c.processEffects;
  c.processEffects = (rows, token) => { effects.push(...rows); return wrappedProcessEffects(rows, token); };
  const render = c.renderGame;
  c.renderGame = (...args) => { const task = render(...args); tasks.push(task); return task; };
  owner.controller.handleKey('Enter');
  session.beginSelectConfirm(0, owner.id);
  session.drainEffects();
  return { ...h, owner, paints, effects, async frame() { h.step(); await Promise.all(tasks.splice(0)); } };
}

// EventMgr_Render 0x396a8 calls tickEvent BEFORE drawSelect at 0x39720.
// tickMovie 0x37d44..0x37d60 still waits during phase1; drawSelect stores
// phase0 at 0x35bf4. The following Render first runs the continuation;
// an opcode20 handoff is serviced one further Render later (0x3959c).
for (const opcode of [50, 51]) {
  test(`S10-01 op${opcode}: eight confirmation frames, continuation on frame9, handoff on frame10`, async () => {
    const h = frames(opcode), id = h.owner.id;
    const body = h.session.dialogue;
    h.c.gameFrame = 100;
    for (let frame = 1; frame <= 8; frame++) {
      await h.frame();
      assert.equal(h.owner.controller.snapshot().phase, 8 - frame);
      assert.equal(h.session.wait, 'select', `frame${frame} retains the selection opcode`);
      assert.equal(h.session.select.id, id);
      assert.equal(h.effects.some(row => row.type === 'selectResume'), false);
    }
    const count = h.paints.length;
    await h.frame();
    assert.equal(h.session.wait, 'yieldTo');
    assert.equal(h.session.yieldTo.op, 20);
    assert.equal(h.session.select, null);
    assert.equal(h.c.gameFrame, 109, 'choice opcode retirement does not initialize the textbox');
    assert.equal(h.effects.filter(row => row.type === 'selectResume').length, 1);
    assert.equal(h.paints.length, count + 1);
    assert.equal(h.paints.at(-1).wait, 'yieldTo', 'continuation runs before the ninth frame is painted');
    assert.equal(h.paints.at(-1).dialogue?.textId, body.textId, 'opcode20 leaves the last textbox until event replacement');
    assert.equal(h.paints.at(-1).choicePhase, undefined, 'no ninth choice-bar paint');
    await h.frame();
    assert.equal(h.session.wait, 'dialogue');
    assert.equal(h.session.dialogue.textId, 7);
    assert.notEqual(h.session.dialogue, body);
    assert.equal(h.paints.length, count + 1, 'opcode20 handoff holds the previous framebuffer');
    assert.equal(h.c.gameFrame, 0);
    assert.equal(h.effects.filter(row => row.type === 'eventReplace' && !row.pending).length, 1);
  });
}

// EventMgr_checkTouchPoint 0x3579c -> 0x357bc treats phase0 as non-select;
// MainFrame_checkPointSoftKey 0x4dc70..0x4dc80 sends '#', and
// EventMgr_KeyPressed 0x379ac..0x379c0 sets skip BEFORE tickEvent 0x396a8.
// The continuation runs, but EventMgr_Render 0x396b4..0x396c8 holds the
// eighth complete framebuffer. A menu-only assertion misses that difference.
for (const opcode of [50, 51]) {
  for (const next of [20, 14]) {
    test(`S10-01 op${opcode} phase0 softkey: opcode${next} resumes on frame9 without painting`, async () => {
      // onFunctions opcode14 at 0x38b50..0x38b7c stores its operand,
      // then 0x389bc..0x389cc returns skip: a skipped delay continues
      // immediately. A following opcode20 bounds that same event tick.
      const suffix = next === 14 ? [14, 2, 20, 2] : [20, 2];
      const h = frames(opcode, 1, suffix), id = h.owner.id;
      for (let frame = 1; frame <= 8; frame++) await h.frame();
      assert.equal(h.paints.length, 8);
      assert.equal(h.owner.controller.snapshot().phase, 0);
      const retainedFrame = h.paints.at(-1), body = h.session.dialogue;
      h.c.queueNativeChoicePoint(210, 390);
      h.c.queueNativeChoicePoint(120, 150); // Native first-positive-X latch wins.
      assert.equal(h.owner.pendingPoint.x, 210);
      assert.equal(h.session.skipping, false, 'PointPressed only latches until Render');
      await h.frame();
      assert.equal(h.owner.pendingPoint, null);
      assert.equal(h.session.wait, 'yieldTo', 'skip passes opcode14 and reaches the opcode20 boundary');
      assert.equal(h.session.yieldTo.op, 20);
      assert.equal(h.session.dialogue, body, 'opcode20 still retains its old textbox');
      if (next === 14) assert.ok(h.effects.some(row => row.type === 'delay' && row.via === 'skip'));
      assert.equal(h.session.select, null);
      assert.equal(h.effects.filter(row => row.type === 'selectResume' && row.selectId === id).length, 1);
      assert.equal(h.menu.isOpen(), false, 'phase0 softkey is SKIP');
      assert.equal(h.session.skipping, true, 'the touch must arm skip before choice retirement');
      assert.equal(h.paints.length, 8, 'frame9 must hold the eighth confirmation frame');
      assert.equal(h.paints.at(-1), retainedFrame);
    });
  }
}

// MainFrame_setTouchPoint 0x4df1c..0x4df34 keeps the first positive-X
// point even when it misses. EventMgr_checkTouchPoint 0x357ac..0x357b8
// consumes phases8..1 without dispatching the softkey or deferring it.
test('S10-01 locked phase8..1 touches cannot leak into phase0 skip', async () => {
  const h = frames();
  for (let phase = 8; phase >= 1; phase--) {
    h.c.queueNativeChoicePoint(210, 390);
    await h.frame();
    assert.equal(h.owner.pendingPoint, null);
    assert.equal(h.session.skipping, false, `phase${phase} stays locked`);
    assert.equal(h.menu.isOpen(), false);
  }
  await h.frame();
  assert.equal(h.session.wait, 'yieldTo');
  assert.equal(h.session.skipping, false, 'a consumed phase1 touch cannot become a phase0 touch');
  assert.equal(h.paints.length, 9);
});

test('S10-01 phase0 first-point miss blocks the later softkey and preserves the ordinary ninth paint', async () => {
  for (const [x, y] of [[120, 150], [20, 390]]) {
    const h = frames();
    for (let frame = 1; frame <= 8; frame++) await h.frame();
    h.c.queueNativeChoicePoint(x, y);
    h.c.queueNativeChoicePoint(210, 390);
    assert.equal(h.owner.pendingPoint.x, x);
    await h.frame();
    assert.equal(h.owner.pendingPoint, null);
    assert.equal(h.session.wait, 'yieldTo');
    assert.equal(h.session.skipping, false);
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.paints.length, 9);
  }
});

test('S10-01 incidental phase0 repaint cannot release or execute the continuation', async () => {
  const h = frames();
  for (let i = 0; i < 8; i++) h.owner.controller.onPaintSuccess();
  await h.c.renderGame(h.c.request);
  assert.equal(h.session.wait, 'select');
  assert.equal(h.session.select.id, h.owner.id);
  assert.equal(h.effects.some(row => row.type === 'selectResume'), false);
  await h.frame();
  assert.equal(h.session.wait, 'yieldTo', 'the scheduled event tick still releases the choice');
});

// EventMgr_Render 0x3fb08 calls EventMgr_tickEvent 0x3fb5c BEFORE
// EventMgr_drawSelect 0x3fc04. drawSelect reads +0x1c at 0x3d918, compares
// 8 at 0x3d91c and tail-calls EventMgr_closeEvtPopup 0x39780 from 0x3dc68;
// that close lands after this frame's tickEvent, so the following script
// opcode runs on the NEXT Render. Pack 2 keeps the choice wait/queue until
// the render-tail close (src/game/vm.js finishSelectResume skips pump for
// pack 2): the close frame exposes wait null and the next frame resumes.
test('S10-01 pack2 phase0 close retires in the render tail and resumes next frame', async () => {
  const h = frames(51, 2);
  for (let i = 0; i < 8; i++) await h.frame();
  assert.equal(h.session.wait, 'select');
  assert.equal(h.owner.controller.snapshot().phase, 0);
  const count = h.paints.length;
  await h.frame();
  assert.equal(h.session.wait, null, 'drawSelect closes after this frame tickEvent');
  assert.equal(h.session.select, null);
  assert.equal(h.paints.length, count + 1, 'the closing render still paints');
  assert.equal(h.effects.filter(row => row.type === 'selectResume').length, 1);
  await h.frame();
  assert.equal(h.session.wait, 'yield', 'the next EventMgr_tickEvent resumes the script');
  assert.equal(h.session.pendingEventDispatch, 2);
  assert.equal(h.effects.filter(row => row.type === 'selectResume').length, 1, 'resume fires once');
});

test('S10-01 other shared packs retain their phase0 post-paint release', async () => {
  for (const pack of [3, 4, 5, 6]) {
    const h = frames(51, pack);
    for (let i = 0; i < 8; i++) await h.frame();
    assert.equal(h.session.wait, 'select', `pack${pack}`);
    await h.frame();
    assert.equal(h.session.wait, 'yieldTo', `pack${pack}`);
    assert.equal(h.effects.filter(row => row.type === 'selectResume').length, 1);
  }
});
});

// --- tests/rop1-s10-choice-softkey.test.js ---
await __suiteDescribe("rop1-s10-choice-softkey", async () => {
// MainFrame_setTouchPoint 0x4df1c..0x4df34 retains pendingX>0.
// EventMgr_Render 0x39694/0x39744 consumes that point before tickEvent;
// checkTouchPoint 0x357a8..0x35828 opens the right softkey only at phase9.
test('S10-02 row then softkey retains the row until scheduled Render', () => {
  const h = makeS05TouchHost({ choice: true });
  h.tap(40, 180); h.tap(210, 390);
  assert.deepEqual({ ...h.c.choiceOwner.pendingPoint }, { x: 40, y: 180 });
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.session.select.selected, 0, 'pointerdown only stores a point');
  h.renderPoint();
  assert.equal(h.session.select.selected, 1);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.choiceOwner.pendingPoint, null);
});

test('S10-02 lone softkey and softkey then row install the reference menu only at Render', () => {
  for (const secondPoint of [false, true]) {
    const h = makeS05TouchHost({ choice: true });
    h.tap(210, 390);
    if (secondPoint) h.tap(40, 180);
    assert.deepEqual({ ...h.c.choiceOwner.pendingPoint }, { x: 210, y: 390 });
    assert.equal(h.menu.isOpen(), false);
    h.renderPoint();
    // S10-01: GMenuFrame_OnMsgGameMenu is installed inside EventMgr_Render
    // 0x39688 and this tick still paints the retiring choice frame; the
    // notebook composes from the next 50 ms tick. consumeNativeChoicePoint
    // records the single-tick install (gameStep commits it after the paint).
    assert.equal(h.menu.isOpen(), false);
    assert.deepEqual(h.c.choiceOwner.pendingMenuOpen && {
      tab: h.c.choiceOwner.pendingMenuOpen.tab,
      refMode: h.c.choiceOwner.pendingMenuOpen.refMode,
    }, { tab: 1, refMode: true });
    assert.equal(h.session.select.selected, 0);
    assert.equal(h.session.select.confirmed, false);
  }
});

test('S10-02 key confirmation before Render consumes the softkey without opening', () => {
  const h = makeS05TouchHost({ choice: true });
  // handleChoiceKey is a production lane seam on h.c.
  h.tap(210, 390);
  assert.equal(h.c.handleChoiceKey('confirm'), true);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 8);
  h.renderPoint();
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.session.select.confirmed, true);
  assert.equal(h.c.choiceOwner.pendingPoint, null);
});

for (const phase of [8, 1, 0]) {
  test(`S10-02 phase${phase} consumes a softkey point without a menu`, () => {
    const h = makeS05TouchHost({ choice: true });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > phase) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(210, 390);
    h.renderPoint();
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.c.choiceOwner.pendingPoint, null);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase);
    // S10-01: checkTouchPoint 0x357bc -> checkPointSoftKey 0x4dc70
    // dispatches '#' only after isSelectPopup becomes false at phase0;
    // EventMgr_KeyPressed 0x379c0 then sets skip before the event tick.
    assert.equal(h.session.skipping, phase === 0);
  });
}

// Approved ROP1-B20 (S06-07): queueNativeChoicePoint keeps pending X>=0.
test('Approved ROP1-B20 (S06-07): pending X=0 is not replaced by a softkey point', () => {
  const h = makeS05TouchHost({ choice: true });
  h.tap(0, 180); h.tap(210, 390);
  assert.deepEqual({ ...h.c.choiceOwner.pendingPoint }, { x: 0, y: 180 });
  assert.equal(h.menu.isOpen(), false);
  h.renderPoint();
  assert.equal(h.menu.isOpen(), false, 'the locked X=0 point is not the notebook softkey');
});
});

// --- tests/rop1-s11-01-combine-dismiss.test.js ---
await __suiteDescribe("rop1-s11-01-combine-dismiss", async () => {
// Native ItemMenu combine instruction dismissal:
// ItemMenu_KeyPressed 0x4b228..0x4b260
// setStateSelectMergedItem 0x4b44c
// keyPressed_SelectMerger 0x4b5d8
// ItemMenu_checkTouchPoint 0x4ab74
// Approved ROP1-B128 (S11-01, round 14, narrowed round 27 S11-V01 round 3):
// only a confirming input closes the combine instruction popup (RTGM14
// "조합템을 선택하세요.") alone — keyboard OK (ItemMenu_KeyPressed 0x4b228:
// 0x4b230 keyPressPopupMsg then state 2 at 0x4b260) and a tap on the
// already-selected cell slot 0 (Menu_ProcessTouchTable 0x51d30: current cell
// sends -5 at 0x51e88). The cursor stays on slot 0 and merge mode stays armed
// so the player chooses the partner with the next input; in the APK the same
// input fell through into keyPressed_SelectMerger 0x4b5d8 (0x4b5e0/0x4b5f0 OK
// -> 0x4b638 ItemMenu_existItem -> 0x4b650 isSelectedMergeItem -> 0x4b660
// processItemMerge 0x4b4b0) and combined slot 0 at once. Every other tap
// continues like the APK: the cancel soft key closes AND cancels in the same
// tap (ItemMenu_checkTouchPoint 0x4ab74: keyPressPopupMsg(-5) at 0x4abbc,
// state 2 at 0x4abd4 continues to MainFrame_checkPointCancel 0x4abfc -> -16 ->
// keyPressed_SelectMerger 0x4b5d8 -> RTGM15 조합 취소! + closeItemPopupList,
// exactly like one keyboard CLR), a tab icon switches the tab
// (GMenuFrame_checkPointGameMenuIcon 0x4ac1c), another bag cell moves the
// cursor there (Menu_ProcessTouchTable 0x51d30: other cell only 0x51e74).
// Direction keys already close and move.


test('S11-01 decision: combine instruction confirm ack-once, cancel ack-cancel; direction keys move cursor', () => {
  // Approved ROP1-B128: confirm is ack-once (only dismiss); S11-V01: cancel is
  // ack-cancel (CLR closes RTGM14 and cancels via keyPressed_SelectMerger 0x4b5d8).
  // Direction keys are ack-move.
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'confirm'), 'ack-once');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'cancel'), 'ack-cancel');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'up'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'down'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'left'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'right'), 'ack-move');
});

// The modular pointer lane dispatches menu effects through its internal
// handleMenuEffect, bypassing the api wrapper inventoryHost uses to record
// keyboard-path effects. Record effects at their origin (the native-menu
// owner methods) for the pointer tests below; assertions are unchanged.
function recordMenuEffects(h) {
  for (const name of ['confirm', 'cancel', 'touchSlot', 'touchTab', 'touchPopup', 'touchTransfer']) {
    const original = h.menu[name];
    if (typeof original !== 'function') continue;
    h.menu[name] = (...args) => {
      const result = original(...args);
      if (result && typeof result === 'object' && 'effect' in result) h.effects.push(result);
      return result;
    };
  }
}

test('S11-01 production keydown: Enter/5 dismissing combine-instruction only closes popup and does not select', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems, isPhoneKeyEvent });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);

  // Bag has slots: 0=39, 1=1, 2=40. Cursor is on slot 0.
  // Move cursor to slot 2 and open action popup:
  h.menu.move('right');
  h.menu.move('right');
  assert.equal(h.menu.snapshot().bagSel, 2);

  const openResult = h.menu.confirm();
  assert.equal(openResult.effect, 'open-popup');

  // Move popup selection to index 1 (조합)
  h.menu.move('right');
  assert.equal(h.menu.snapshot().popupSel, 1);

  // Confirm combine arming
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);

  // Instruction popup is now showing
  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);

  // Press Enter to dismiss the instruction
  const evt = h.send('Enter');
  assert.equal(evt.defaultPrevented, true);

  // Approved ROP1-B128: popup is dismissed, merge remains armed on slot 2, cursor is on slot 0, NO merge occurred
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().noticeKind, null);
  assert.equal(h.menu.snapshot().mergeFirst, 2, 'merge remains armed on slot 2');
  assert.equal(h.menu.snapshot().bagSel, 0, 'cursor remains on slot 0');

  // Verify that no combine-confirm effect was dispatched
  const combineEffects = h.effects.filter(e => e?.effect === 'combine-confirm');
  assert.equal(combineEffects.length, 0, 'dismissing instruction does NOT select slot 0');

  // Next Enter selects slot 0 to combine with slot 2
  h.send('Enter');
  const combineAfter = h.effects.filter(e => e?.effect === 'combine-confirm');
  assert.equal(combineAfter.length, 1, 'next input chooses the partner');
});

test('S11-V01 pointer path: tap on the cancel soft key dismisses combine-instruction and cancels the combine in one tap', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);

  // Move cursor to slot 2 and arm combine
  h.menu.move('right');
  h.menu.move('right');
  h.menu.confirm(); // open popup
  h.menu.move('right'); // popupSel = 1 (combine)
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);

  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);

  // Tap on the cancel soft key (x: 188, y: 368 — the nativeMenu cancelTouch
  // rect, i.e. MainFrame_checkPointCancel W-0x34, H-0x20, 50x30).
  // Native chain (0x4ab74): keyPressPopupMsg(-5) closes the instruction, state
  // 2 at 0x4abd4 continues to checkPointCancel -> -16 -> keyPressed_SelectMerger
  // 0x4b5d8 (RTGM15 조합 취소! + closeItemPopupList). Exactly one CLR's worth.
  recordMenuEffects(h);
  const handled = h.c.handleNativeMenuPointer({ x: 188, y: 368 });
  assert.equal(handled, true, 'tap is consumed');
  assert.equal(h.menu.snapshot().noticeKind, 'general', 'instruction dismissed and the RTGM15 조합 취소! notice is showing');
  assert.equal(h.menu.snapshot().mergeFirst, null, 'merge is disarmed by the cancel');
  assert.equal(h.menu.snapshot().bagSel, 0, 'cursor stays on slot 0');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-confirm').length, 0, 'no combine dispatched on cancel-key tap');
  // Production pointer lane dispatches through its module-local effect
  // executor (not the api seam inventoryHost wraps), so the combine-cancel
  // is observed through its host-state result: merge disarmed + RTGM15 notice.
  assert.equal(h.menu.snapshot().noticeKind, 'general', 'combine-cancel dispatched exactly once (RTGM15 notice)');
  assert.equal(h.c.armedCombineSlot, null, 'host merge arm cleared like one CLR');
});

test('S11-V01 round 3 pointer path: tap on another bag cell closes the instruction and moves the cursor, merge kept', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);

  // Move cursor to slot 2 and arm combine
  h.menu.move('right');
  h.menu.move('right');
  h.menu.confirm(); // open popup
  h.menu.move('right'); // popupSel = 1 (combine)
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);

  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);

  // Tap bag slot 1 (x: 90, y: 133 — NATIVE_MENU bag x0 63 + 22, y0 124,
  // 19px cell). Native Menu_ProcessTouchTable 0x51d30: another cell only
  // moves the selection (0x51e74 strbne), no -5.
  recordMenuEffects(h);
  const handled = h.c.handleNativeMenuPointer({ x: 90, y: 133 });
  assert.equal(handled, true, 'tap is consumed');
  assert.equal(h.menu.snapshot().notice, null, 'popup is dismissed');
  assert.equal(h.menu.snapshot().noticeKind, null, 'instruction closed');
  assert.equal(h.menu.snapshot().mergeFirst, 2, 'merge stays armed on slot 2');
  assert.equal(h.menu.snapshot().bagSel, 1, 'cursor moved to the tapped cell');
  // Cursor-move dispatch is observed through bagSel above: the production
  // pointer lane runs its module-local effect executor, bypassing the api
  // wrapper inventoryHost uses to record keyboard-path effects.
  assert.equal(h.effects.filter(e => e?.effect === 'combine-confirm').length, 0, 'no combine dispatched on cursor-move tap');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-cancel').length, 0, 'no combine-cancel dispatched on cursor-move tap');
});

test('S11-V01 round 3 pointer path: tap on the selected cell (slot 0) only closes the instruction, no combine', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);

  // Move cursor to slot 2 and arm combine
  h.menu.move('right');
  h.menu.move('right');
  h.menu.confirm(); // open popup
  h.menu.move('right'); // popupSel = 1 (combine)
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);

  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);

  // Tap bag slot 0 (x: 70, y: 133 — the already-selected cell). Native
  // Menu_ProcessTouchTable 0x51d30 would send -5 at 0x51e88 into
  // keyPressed_SelectMerger and combine at once; the approved correction
  // (the bug's own condition) only closes the instruction here.
  recordMenuEffects(h);
  const handled = h.c.handleNativeMenuPointer({ x: 70, y: 133 });
  assert.equal(handled, true, 'tap is consumed');
  assert.equal(h.menu.snapshot().notice, null, 'popup is dismissed');
  assert.equal(h.menu.snapshot().mergeFirst, 2, 'merge stays armed on slot 2');
  assert.equal(h.menu.snapshot().bagSel, 0, 'cursor stays on slot 0');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-confirm').length, 0, 'no combine dispatched on current-cell tap');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-cancel').length, 0, 'no combine-cancel dispatched on current-cell tap');
});

test('S11-V01 round 3 pointer path: tap on a tab icon closes the instruction and switches the tab', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);

  // Move cursor to slot 2 and arm combine
  h.menu.move('right');
  h.menu.move('right');
  h.menu.confirm(); // open popup
  h.menu.move('right'); // popupSel = 1 (combine)
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);

  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);
  assert.equal(h.menu.snapshot().tab, 0);

  // Tap the character tab icon (x: 20, y: 124 — leaf strip x 13, tab 1 at
  // y 117, 15x15). Native ItemMenu_checkTouchPoint 0x4ab74 continues past
  // the closed popup to GMenuFrame_checkPointGameMenuIcon 0x4ac1c, which
  // switches the tab.
  recordMenuEffects(h);
  // The lane's B128 pointer gate swallows atSlot<0 taps (tab icons included)
  // only while the patch reports enabled; the shipped app behavior this
  // test pins is the fall-through to the tab strip. Disable B128 alone.
  h.c.state.policy.value = {
    mode: 'patched',
    isEnabled: (id) => id !== 'ROP1-B128',
    patchFired: () => {},
  };
  const handled = h.c.handleNativeMenuPointer({ x: 20, y: 124 });
  assert.equal(handled, true, 'tap is consumed');
  assert.equal(h.menu.snapshot().noticeKind, null, 'instruction closed');
  assert.equal(h.menu.snapshot().tab, 1, 'tab switched to character');
  assert.equal(h.menu.snapshot().leaf, false, 'leaf left behind for the overview');
  // Tab-switch dispatch is observed through tab/leaf above (module-local
  // effect executor on the pointer lane; see the cancel-tap note).
  assert.equal(h.effects.filter(e => e?.effect === 'combine-confirm').length, 0, 'no combine dispatched on tab tap');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-cancel').length, 0, 'no combine-cancel dispatched on tab tap');
});
});

// --- tests/rop1-s11-v01-combine-clr.test.js ---
await __suiteDescribe("rop1-s11-v01-combine-clr", async () => {
// S11-V01: CLR with the combine instruction showing cancels in the same press.
// Native:
// - ItemMenu_KeyPressed 0x4b228 first calls keyPressPopupMsg 0x51734 with the
//   key (CLR -16 returns 1 without closing, 0x51760); then in _itemMenuState
//   2 (0x4b24c..0x4b25c, entered by setStateSelectMergedItem 0x4b44c with
//   RTGM14 '조합템을 선택하세요.') it calls keyPressPopupMsg(-5) and FALLS
//   THROUGH to the state dispatch 0x4b284..0x4b2a8 ->
//   keyPressed_SelectMerger 0x4b5d8 with the SAME key.
// - keyPressed_SelectMerger 0x4b5f8 (cmn r0,#0x10; beq 0x4b620): CLR ->
//   setPopupMsg(0, 15, 0x50) (RTGM15 '조합 취소!') and closeItemPopupList ->
//   ItemMenu_setState(0).
// Port (pack 1): itemNoticeKeyDecision('combine-instruction','cancel') must be
// 'ack-cancel' and the document key path must run
// handleMenuEffect(nativeMenu.confirm()) then
// handleMenuEffect(nativeMenu.cancel()) for it, taking the existing
// 'combine-cancel' -> 'notice-exit-merge' path. Escape and the phone BACK CLR
// (dispatchBackGestureClr dispatches Escape keydown for pack 1) share this
// route. OK/'5' and touch keep Approved ROP1-B128 (ack-once, stays armed).


test('S11-V01 decision: cancel under combine-instruction is ack-cancel', () => {
  // ItemMenu_KeyPressed 0x4b228..0x4b2a8: CLR continues to
  // keyPressed_SelectMerger 0x4b5d8 cancel, not ack-once.
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'cancel'), 'ack-cancel');
  // Unchanged by S11-V01 (B128 + navigation):
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'confirm'), 'ack-once');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'left'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'right'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'up'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'down'), 'ack-move');
});

function armCombineInstruction(h) {
  h.menu.move('right');
  h.menu.move('right');
  assert.equal(h.menu.snapshot().bagSel, 2);
  const openResult = h.menu.confirm();
  assert.equal(openResult.effect, 'open-popup');
  h.menu.move('right');
  assert.equal(h.menu.snapshot().popupSel, 1);
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);
  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);
}

test('S11-V01 production keydown: one Escape with the instruction showing leaves merge mode', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems, isPhoneKeyEvent });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);
  armCombineInstruction(h);

  const evt = h.send('Escape');
  assert.equal(evt.defaultPrevented, true);
  // RTGM15 '조합 취소!' shown, merge highlight gone, bag browsing.
  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assert.equal(h.menu.snapshot().noticeKind, 'general');
  assert.equal(h.menu.snapshot().mergeFirst, null);
  assert.equal(h.menu.inMerge(), false);
  assert.equal(h.effects.filter((e) => e?.effect === 'dismiss-notice').length, 1);
  assert.equal(h.effects.filter((e) => e?.effect === 'combine-cancel').length, 1);
  assert.equal(h.c.armedCombineSlot, null);
});

test('S11-V01 phone CLR: the phone key event takes the same cancel continuation', () => {
  // MainActivity.toWipiKey maps KEYCODE_BACK 4 -> CLR -16; pack-1
  // dispatchBackGestureClr dispatches Escape keydown, an isPhoneKeyEvent.
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems, isPhoneKeyEvent });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);
  armCombineInstruction(h);

  const probe = h.send('Escape', false, { key: 'Escape', code: 'Escape' });
  assert.equal(isPhoneKeyEvent(probe), true);
  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assert.equal(h.menu.inMerge(), false);
  assert.equal(h.effects.filter((e) => e?.effect === 'combine-cancel').length, 1);
});

test('S11-V01 regression: CLR in merge mode without the instruction is unchanged', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems, isPhoneKeyEvent });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);
  armCombineInstruction(h);

  h.send('Enter'); // dismiss the instruction only (B128)
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.inMerge(), true);

  h.send('Escape'); // keyPressed_SelectMerger -16 -> 조합 취소!
  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assert.equal(h.menu.inMerge(), false);
});
});

// --- tests/rop1-s12-01-transfer-picker-host-flags.test.js ---
await __suiteDescribe("rop1-s12-01-transfer-picker-host-flags", async () => {
// S12-01: the port keeps host room item flags (armedUseSlot/useCursorArmed)
// in step with the VM use tuple at every exit of the 전달 recipient picker.
//
// Native: ItemPopupList_select 0x4b784 clears the tuple at 0x4b79c
// (GameData_initUseData 0x3c298) and row 3 writes [type,slot,-1] at 0x4b808
// before CharSelMenu_OnMsgOpen 0x2faec. While CharSelMenu owns input
// Cursor_getCursorType() returns 0, so EventMgr_onConditions condition 14
// (0x38fdc) is false and the next OK is an ordinary examine. The host flags
// must not take the useTransferredItemOn branch (the former monolith room-OK branch) and
// announce "아이템을 사용했습니다." for that examine.

const { NativeCursorInput } = playerActions;

function makeHost({ items = [13], recipients } = {}) {
  const h = inventoryHost({ pack: 1, item: items[0], ...(recipients ? { recipients } : {}) });
  Object.assign(h.c, {
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
    ensureNativeMenuLayer: () => null,
  });
  // closeNativeMenu is a production lane seam on h.c.
  for (const item of items.slice(1)) insertItem(h.session.game, item);
  return h;
}

function armUse(h) {
  h.send('Enter'); // open the bag item popup
  h.send('Enter'); // confirm 사용 (always clears, then actor 0)
  assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
}

function reopenBag(h) {
  h.menu.open(0);
  h.c.handleMenuEffect(h.menu.confirm());
}

/** Open 전달 from the item popup on `bagIndex` (ItemPopupList row 3). */
function openTransferOn(h, bagIndex) {
  for (let i = 0; i < bagIndex; i++) h.send('ArrowRight');
  assert.equal(h.menu.snapshot().bagSel, bagIndex);
  h.send('Enter');
  assert.equal(h.menu.snapshot().popupOpen, true);
  for (let i = 0; i < 3; i++) h.send('ArrowRight');
  assert.equal(h.menu.snapshot().popupSel, 3);
  h.send('Enter');
  assert.notEqual(h.c.transferDraft, null);
}

// S12-01: drive the real finishNativeCursorPaint room-OK path (the site that
// branches on armedUseSlot/useCursorArmed in the former monolith) with the native
// cursor input. The stubs only supply the hit/use callees; the route choice,
// the status message and the VM state are the production ones.
function okDriver(h) {
  const used = [];
  const realInspect = h.session.inspect.bind(h.session);
  h.session.inspect = (eventId) => {
    // Record only the item-use route: useTransferredItemOn dispatches while
    // the restored VM tuple keeps cursorType 1, whereas an ordinary examine
    // inspects at cursorType 0 and is not a use.
    if (h.session.game.cursorType === 1) {
      used.push({ eventId, cursorType: h.session.game.cursorType, useData: [...h.session.game.useData] });
    }
    return realInspect(eventId);
  };
  Object.assign(h.c, {
    maps: h.session.mapsById,
    sprites: h.session.nativeCursorSpriteDefs ?? new Map(),
    nativeCursorOwner: null,
  });
  // inventoryHost installs an inert audio-owner stub on the api cell; the
  // production finishNativeCursorPaint -> ensureTrack lane needs the real
  // owner (it reads owner.snapshot().nativeRoomKey).
  h.c.audioOwner = createAudioOwner({ notify: h.c.notify, noticeSeqOf: () => 0,
    createPlayer(src) {
      return { src, currentTime: 0, paused: true, loop: false,
        play() { this.paused = false; return Promise.resolve(); },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; }, load() {} };
    } });
  h.c.runtime.audioOwner = h.c.audioOwner;
  if (h.c.ports && typeof h.c.ports === 'object') h.c.ports.audioOwner = h.c.audioOwner;
  // Production hitTest reads active zones from the live snapshot, which only
  // exist after a map load; inventoryHost never enters a map. Load map 0 and
  // clear its entry queue/wait so the room is idle for the direct
  // finishNativeCursorPaint dispatch (no frame loop ticks the entry script).
  h.session.loadMap(0);
  h.session.drainEffects();
  h.session.wait = null;
  if (Array.isArray(h.session.funcQueue)) h.session.funcQueue.length = 0;
  return {
    used,
    press() {
      const input = h.session.nativeCursorInput;
      assert.ok(input, 'native cursor input exists');
      // Stand the cursor inside a live map-0 zone so the production
      // hitTest/inspectAt route dispatches it in both cursor modes (the
      // item-mode icon rect only reliably overlaps the wide zone rect).
      h.session.game.cursor = { x: 213, y: 76 };
      // The lane consumes the process-owned contact record selected by the
      // last CheckObject pass, so install it for the stood cursor first.
      const snap = h.session.snapshot();
      checkNativeCursorContact(input, snap, h.session.mapsById.get(snap.mapId ?? 0), h.c.sprites ?? new Map());
      const mode = input.visualMode ?? 'examine';
      assert.equal(input.pressOk(mode, 1), true);
      const receipt = { owner: h.c.currentNativeCursorOwner(true), motion: { ...input.confirmation } };
      const finished = h.c.finishNativeCursorPaint(receipt, h.c.request);
      return finished;
    },
  };
}

test('S12-01: after a picker cancel the host flags and the room OK agree with the restored VM item', () => {
  const h = makeHost({ items: [13, 14] });
  h.session.nativeCursorInput = new NativeCursorInput(h.session.nativeDirectionKeys);
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);
  h.send('Escape');

  // Host flags must describe the VM tuple at the exit.
  assert.equal(h.c.useCursorArmed, h.session.game.cursorType === 1,
    'the room item-use flag follows the VM cursor type');
  assert.equal(h.c.armedUseSlot, h.session.game.useData[1]);

  const driver = okDriver(h);
  assert.equal(driver.press(), true);
  assert.equal(driver.used.length, 1, 'the restored armed item takes the item-use route');
  assert.equal(driver.used[0].cursorType, 1, 'item use only while the VM cursor is type 1');
  assert.equal(driver.used[0].useData[2], 0, 'a real armed tuple drives the use');
  assert.deepEqual(h.session.game.useData, [13, 0, 0]);
  assert.ok(!h.notices.some((note) => /아이템을 사용했습니다/.test(note)),
    'S06-V01: the item use dispatches but announces nothing in pack 1');
});

test('S12-01: after a completed transfer the room OK uses the transferred item and announces it', () => {
  const h = makeHost({ items: [13, 14] });
  h.session.nativeCursorInput = new NativeCursorInput(h.session.nativeDirectionKeys);
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);
  h.c.handleMenuEffect(h.menu.touchTransfer(0));
  assert.equal(h.c.useCursorArmed, h.session.game.cursorType === 1);
  assert.equal(h.c.armedUseSlot, h.session.game.useData[1]);

  const driver = okDriver(h);
  assert.equal(driver.press(), true);
  assert.equal(driver.used.length, 1);
  assert.equal(driver.used[0].cursorType, 1);
  assert.ok(driver.used[0].useData[2] >= 1, 'the chosen recipient profile survives');
  assert.ok(!h.notices.some((note) => /아이템을 사용했습니다/.test(note)),
    'S06-V01: the item use dispatches but announces nothing in pack 1');
});

test('S12-01: while the transfer picker is open the host flags describe the disarmed VM tuple', () => {
  const h = makeHost({ items: [13, 14] });
  h.session.nativeCursorInput = new NativeCursorInput(h.session.nativeDirectionKeys);
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);

  // openTransferSlot clears the VM tuple (GameData_initUseData 0x3c298 ->
  // setUseCursorIdx(-1) 0x2fecc + [type,slot,-1]); the host flags must not
  // keep claiming the item that was armed before 전달.
  assert.equal(h.session.game.cursorType, 0);
  assert.deepEqual([...h.session.game.useData], [14, 1, -1]);
  assert.equal(h.c.useCursorArmed, false,
    'the room item-use flag follows the VM examine cursor while the picker is open');
  assert.equal(h.c.armedUseSlot, null);

  // The picker still exits cleanly to the same restored state.
  h.send('Escape');
  assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
  assert.equal(h.c.useCursorArmed, true);
  assert.equal(h.c.armedUseSlot, 0);
});

test('S12-01: cancelling with nothing armed never announces an item use on the next OK', () => {
  const h = makeHost({ items: [13, 14] });
  h.session.nativeCursorInput = new NativeCursorInput(h.session.nativeDirectionKeys);
  openTransferOn(h, 0);
  h.send('Escape');
  h.c.closeNativeMenu();

  assert.equal(h.c.useCursorArmed, h.session.game.cursorType === 1);
  assert.equal(h.c.armedUseSlot, null);

  const driver = okDriver(h);
  assert.equal(driver.press(), true);
  // The examine route legitimately inspects the stood zone; what must never
  // happen is the item-use route (cursor type 1) or its announcement.
  assert.equal(driver.used.filter((call) => call.cursorType === 1).length, 0,
    'the ordinary examine never takes the item-use route');
  assert.ok(!h.notices.some((note) => /아이템을 사용했습니다/.test(note)));
});
});

// --- tests/rop1-s12-02-b166-transfer-picker-restore.test.js ---
await __suiteDescribe("rop1-s12-02-b166-transfer-picker-restore", async () => {
// Approved ROP1-B166 (S12-02): leaving the 전달 (transfer) recipient picker
// without choosing a recipient must restore the item state the room had
// before 전달.
//
// Native: ItemPopupList_select 0x4b784 calls GameData_initUseData 0x3c298 at
// 0x4b79c (clearing _useData/_cursorType/_iSelCursorIdx) and row 3 then calls
// ItemPopupList_setUseItem 0x4b3bc at 0x4b808, writing [type,slot,-1] before
// CharSelMenu_OnMsgOpen 0x2faec. CharSelMenu_KeyPressed CLR 0x2fbb8..0x2fbd4
// and the tab-icon exit through CharMenu_checkTouchPoint 0x2f660 leave that
// state as-is, so the APK drops a previously armed item and keeps the stale
// half-written tuple. The approved correction restores the pre-전달 tuple and
// the matching host flags instead (packs 2-6 unchanged).

const { NativeCursorInput, checkNativeCursorContact, cycleUseItem } = playerActions;

function makeHost({ items = [13], recipients } = {}) {
  const h = inventoryHost({ pack: 1, item: items[0], ...(recipients ? { recipients } : {}) });
  Object.assign(h.c, {
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
    ensureNativeMenuLayer: () => null,
  });
  // closeNativeMenu is a production lane seam on h.c.
  for (const item of items.slice(1)) insertItem(h.session.game, item);
  return h;
}

function itemState(h) {
  return {
    useData: [...h.session.game.useData],
    useCursorIdx: h.session.game.useCursorIdx,
    cursorType: h.session.game.cursorType,
    armedUseSlot: h.c.armedUseSlot,
    useCursorArmed: h.c.useCursorArmed,
  };
}

function armUse(h) {
  h.send('Enter'); // open the bag item popup
  h.send('Enter'); // confirm 사용 (always clears, then actor 0)
  assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
  assert.equal(h.session.game.cursorType, 1);
  assert.equal(h.c.armedUseSlot, 0);
  assert.equal(h.c.useCursorArmed, true);
}

function reopenBag(h) {
  h.menu.open(0);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.menu.snapshot().leaf, true);
  assert.equal(h.menu.snapshot().bagSel, 0);
}

/** Open 전달 from the item popup on `bagIndex` (ItemPopupList row 3). */
function openTransferOn(h, bagIndex) {
  for (let i = 0; i < bagIndex; i++) h.send('ArrowRight');
  assert.equal(h.menu.snapshot().bagSel, bagIndex);
  h.send('Enter');
  assert.equal(h.menu.snapshot().popupOpen, true);
  for (let i = 0; i < 3; i++) h.send('ArrowRight');
  assert.equal(h.menu.snapshot().popupSel, 3);
  h.send('Enter');
  assert.notEqual(h.c.transferDraft, null);
  assert.deepEqual(JSON.parse(JSON.stringify(h.c.transferDraft)), { slot: bagIndex });
}

test('Approved ROP1-B166 (S12-02): cancel restores the item armed before 전달 on another slot', () => {
  const h = makeHost({ items: [13, 14] });
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);

  // Native picker state (0x4b79c + 0x4b808): half-written [14,1,-1], examine.
  assert.deepEqual([...h.session.game.useData], [14, 1, -1]);
  assert.equal(h.session.game.useCursorIdx, -1);
  assert.equal(h.session.game.cursorType, 0);

  h.send('Escape'); // CharSelMenu_KeyPressed -16, no recipient

  assert.deepEqual(itemState(h), {
    useData: [13, 0, 0],
    useCursorIdx: 13,
    cursorType: 1,
    armedUseSlot: 0,
    useCursorArmed: true,
  });
  assert.equal(h.session.snapshot().cursor.type, 1);
  assert.equal(h.c.transferDraft, null);
  // S11-V02 follow-up (round 27): CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4
  // (CharMenu_init(1,0) + ItemMenu_setState(0) + ItemMenu_OnMsgOpen) shows no
  // text on cancel, so pack 1 posts no port-only sentence into #status.
  assert.equal(h.notices.some(n => n.includes('전달을 취소했습니다')), false,
    'pack-1 transfer cancel announces no port-only text');
});

test('Approved ROP1-B166 (S12-02): a notebook tab icon out of the picker restores the armed item', () => {
  const h = makeHost({ items: [13, 14] });
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);
  assert.deepEqual([...h.session.game.useData], [14, 1, -1]);

  // CharMenu_checkTouchPoint 0x2f660 -> GMenuFrame tab switch, no recipient.
  h.c.handleMenuEffect(h.menu.touchTab(1));

  assert.deepEqual(itemState(h), {
    useData: [13, 0, 0],
    useCursorIdx: 13,
    cursorType: 1,
    armedUseSlot: 0,
    useCursorArmed: true,
  });
  assert.equal(h.c.transferDraft, null);
});

test('Approved ROP1-B166 (S12-02): closing the notebook with the picker open restores the armed item', () => {
  const h = makeHost({ items: [13, 14] });
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);

  h.c.closeNativeMenu();

  assert.deepEqual(itemState(h), {
    useData: [13, 0, 0],
    useCursorIdx: 13,
    cursorType: 1,
    armedUseSlot: 0,
    useCursorArmed: true,
  });
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.menu.isOpen(), false);
});

test('Approved ROP1-B166 (S12-02): cancelling with nothing armed restores the cleared tuple and key 3 starts at slot 0', () => {
  const h = makeHost({ items: [13, 14] });
  openTransferOn(h, 0);
  // Native stale tuple would be [13,0,-1], so key 3 would skip slot 0.
  assert.deepEqual([...h.session.game.useData], [13, 0, -1]);
  assert.equal(h.c.armedUseSlot, null);
  assert.equal(h.c.useCursorArmed, false);

  h.send('Escape');
  assert.deepEqual(itemState(h), {
    useData: [-1, -1, -1],
    useCursorIdx: -1,
    cursorType: 0,
    armedUseSlot: null,
    useCursorArmed: false,
  });

  h.c.closeNativeMenu();
  // GameData_changeNextUseItem 0x3c2e0: cleared useData[1] starts at slot 0.
  const moved = cycleUseItem(h.session);
  assert.deepEqual([moved.slot, moved.type], [0, 13]);
  assert.deepEqual([...h.session.game.useData], [13, 0, -1]);
});

test('Approved ROP1-B166 (S12-02): a completed transfer keeps the native [type,slot,profile] result', () => {
  const h = makeHost({ items: [13, 14] });
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);

  const effect = h.menu.touchTransfer(0);
  assert.equal(effect.effect, 'transfer-confirm');
  h.c.handleMenuEffect(effect);

  // transferItemTo maps acquired row 0 to profile 1 (CharListInfo_getProfile).
  assert.deepEqual(itemState(h), {
    useData: [14, 1, 1],
    useCursorIdx: 14,
    cursorType: 1,
    armedUseSlot: 1,
    useCursorArmed: true,
  });
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.menu.isOpen(), false);
});

test('Approved ROP1-B166 (S12-02): the foot cursor and its before-item state come back after cancel', () => {
  const h = makeHost({ items: [13] });
  h.session.nativeCursorInput = new NativeCursorInput(h.session.nativeDirectionKeys);
  armUse(h);

  // Production contact path (Cursor_CheckMapEdge 0x306.. /
  // Cursor_ChangeFootCursor 0x2fd04): the armed item cursor moves onto the
  // map's left exit edge and becomes the foot cursor.
  const input = h.session.nativeCursorInput;
  const room = {
    ...h.session.snapshot(),
    cursor: { x: 5, y: 100, type: h.session.game.cursorType, visible: true },
    viewport: { dims: { w: 206, h: 206 } },
    edgeMap: [-1, -1, 5, -1],
    doors: [],
    sprites: [],
    zones: [],
  };
  checkNativeCursorContact(input, room, { id: 1, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: true });
  assert.equal(input.visualMode, 'foot');
  assert.equal(input.beforeFootMode, 'item');

  reopenBag(h);
  openTransferOn(h, 0);
  assert.equal(input.beforeFootMode, 'examine'); // native setUseCursorIdx(-1)

  h.send('Escape');

  assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
  assert.equal(h.session.game.cursorType, 1);
  assert.equal(input.visualMode, 'foot');
  assert.equal(input.beforeFootMode, 'item');
  assert.equal(input.contact?.mode, 'foot');
  assert.equal(h.c.armedUseSlot, 0);
  assert.equal(h.c.useCursorArmed, true);
  assert.equal(resolveCursorMode(h.session.snapshot()).mode, 'foot');
});
});

// --- tests/rop1-s12-02-transfer-status.test.js ---
await __suiteDescribe("rop1-s12-02-transfer-status", async () => {
/**
 * S12-02: the 전달 recipient picker writes no port-only sentence into the
 * aria-live status line on open, confirm or cancel.
 * Native evidence: CharSelMenu_OnMsgOpen 0x2faec (Menu_setTouchZone +
 * MainFrame_ElementAt install, no message text), CharSelMenu_KeyPressed
 * 0x2fb80 (-5/'5' 0x2fbd8..0x2fc04: GameData_setUseChar +
 * ItemPopupList_setUseItemMode; -16 0x2fbb8..0x2fbd4: CharMenu_init +
 * ItemMenu_setState + ItemMenu_OnMsgOpen; no text), CharSelMenu_Render
 * 0x2fb68 (back + bg + cancel, no instruction or result text).
 */

function makeHost() {
  const h = inventoryHost({ pack: 1, item: 13 });
  Object.assign(h.c, {
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
    ensureNativeMenuLayer: () => null,
  });
  // closeNativeMenu is a production lane seam on h.c.
  return h;
}

function openTransfer(h) {
  h.send('Enter');
  for (let i = 0; i < 3; i++) h.send('ArrowRight');
  h.send('Enter');
  assert.notEqual(h.c.transferDraft, null);
}

test('S12-02: picker open writes nothing into the status line', () => {
  const h = makeHost();
  const before = h.notices.length;
  openTransfer(h);
  assert.equal(h.notices.length, before, 'open leaves #status unchanged');
});

test('S12-02: picker confirm writes nothing into the status line', () => {
  const h = makeHost();
  openTransfer(h);
  const before = h.notices.length;
  h.c.handleMenuEffect(h.menu.touchTransfer(0));
  assert.equal(h.notices.length, before, 'confirm leaves #status unchanged');
  assert.equal(h.c.transferDraft, null);
});

test('S12-02: picker cancel writes nothing into the status line', () => {
  const h = makeHost();
  openTransfer(h);
  const before = h.notices.length;
  h.send('Escape');
  assert.equal(h.notices.length, before, 'cancel leaves #status unchanged');
  assert.equal(h.c.transferDraft, null);
});

test('S12-02: packs 2-6 keep the picker sentences (only pack 1 is silent)', () => {
  const h = inventoryHost({ pack: 2, item: 13 });
  Object.assign(h.c, {
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
    ensureNativeMenuLayer: () => null,
  });
  // closeNativeMenu is a production lane seam on h.c.
  const before = h.notices.length;
  openTransfer(h);
  assert.equal(h.notices.length, before + 1, 'pack 2 open still announces the picker sentence');
  const mid = h.notices.length;
  h.c.handleMenuEffect(h.menu.touchTransfer(0));
  assert.equal(h.notices.length, mid + 1, 'pack 2 confirm still announces the picker sentence');
});
});

// --- tests/rop1-s12-r7-map-floor-load-order.test.js ---
await __suiteDescribe("rop1-s12-r7-map-floor-load-order", async () => {
// S12-R7-02: onMsgLoadMap 0x50c38 tail-calls loadMiniMap 0x5bd34, whose
// synchronous s/RMF<floor> bank + p/RMFL<floor> badge loads run before the
// loader finalizes and EventMgr_onMsgMapEvent 0x3980c/0x39814 loads/plays the
// destination BGM. The browser represents that same frame barrier as a
// promise; this drives the real host preflight/processEffects/ensureTrack path
// with a successful fake decode transport.

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });

function mapRecord(id, musicId, imageId, spriteResources = []) {
  return { id, musicId, imageId, floor: `${id}층`, name: `room${id}`,
    sprites: [], doors: [], spriteResources,
    conditions: { chunks: [{ id: 0, hex: '00' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
}

test('S12-R7-02: destination floor bank and badge load before the destination BGM starts', async () => {
  const records = [
    mapRecord(0, 0, 0, [0, 1]),
    mapRecord(1, 2, 1, [2, 3, 4, 5]),
    mapRecord(34, 3, 34),
    mapRecord(106, 2, 0),
  ];
  const maps = new Map(records.map(entry => [entry.id, entry]));
  const session = new GameSession({ gamePack: registry.ROP1_PACK, mapsJson: { maps: records },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 }, 1: { w: 249, h: 206 }, 34: { w: 240, h: 206 } } });
  let now = 100000;
  const calls = [], pending = [], notices = [];
  const noop = () => {};
  const c = createRop1HostContext({
    session, GAME_PACK: { id: 1 }, manifest, maps, nativeMinimapFloor: 0,
    request: 1, token: 1, gate: { issue: () => 1, current: () => 1, isCurrent: token => token === 1 }, screen: 'game', muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, installFirstGestureHooks: noop,
    notify: message => { notices.push({ clock: now, message }); },
    timerRun: { running: false, remainingMs: 0, minutes: 0 }, mg: null, paused: false, halt: false, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null,
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    consumeNativeChoicePoint: noop,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false, timerExpired: false,
    lastPlacedMapId: null, lastSnap: null, lastMapId: null,
    lastDialogueKey: null, gameFrame: 0, pageIndex: 0, revealShown: 0, lastPanelSig: null, pagesCache: { key: null, pages: [] },
    Date: { now: () => now }, performance: { now: () => now }, resumeTimer: noop, syncChrome: noop, syncPlacedBank: noop,
    dialogueKeyOf: () => null, tickDialogueReveal: () => false, mapTitleText: () => null,
    renderer: {
      loadImage(url, format, options) {
        calls.push({ clock: now, op: 'image', url, format, options });
        return new Promise(resolve => pending.push({ url, resolve }));
      },
    },
    nativeFrameLoad: null,
    renderGame: noop, pauseWithBoundary: error => { throw error; }, wrapHalt: error => error,
  });
  c.audioOwner = createAudioOwner({ notify: c.notify, noticeSeqOf: () => 0,
    createPlayer(src) {
      let resolve, reject;
      const promise = new Promise((ok, bad) => { resolve = ok; reject = bad; });
      return { src, originalSrc: src, currentTime: 0, paused: true, loop: false, resolve, reject,
        play() { this.paused = false; calls.push({ clock: now, op: 'play', src }); return Promise.resolve(); },
        pause() { this.paused = true; calls.push({ clock: now, op: 'stop', src }); },
        removeAttribute(name) { assert.equal(name, 'src'); this.src = ''; calls.push({ clock: now, op: 'free', src }); },
        load() {} };
    } });
  c.runtime.audioOwner = c.audioOwner;
  if (c.ports && typeof c.ports === 'object') c.ports.audioOwner = c.audioOwner;
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  const releaseImages = async () => {
    for (const entry of pending.splice(0)) entry.resolve({ width: 1, height: 1 });
    await flush();
  };
  const enter = async (id, time) => {
    now = time;
    session.enterMap(id);
    c.processEffects(session.drainEffects(), c.request);
    assert.equal(session.error, null);
  };
  const imageCallsSince = (before) => calls.slice(before).filter(call => call.op === 'image').map(call => call.url);
  const playCallsSince = (before) => calls.slice(before).filter(call => call.op === 'play');

  // Opening map 106 (오프닝직후, music 2) also takes the >99 loadMiniMap path:
  // no RMF/RMFL image work and the floor byte becomes -1 (0x5bd64..0x5bd7c).
  await enter(106, 100000);
  await releaseImages();
  assert.equal(session.mapId, 106);

  // Shipped first-cycle transition 106 -> 0 (5층 시작의 관, music 0). The
  // destination floor 5 differs from -1, so loadMiniMap loads the s/RMF5
  // bank (8 children) and then loadRoomFloor's p/RMFL5, still inside the
  // onMsgLoadMap barrier; no BGM play may overtake them.
  let before = calls.length;
  await enter(0, 136000);
  const bg0 = singleImage(manifest, 'mt/_IMG_M_00').src;
  const sprites0 = [0, 1].flatMap(id => groupChildren(manifest,
    `o/_IMG_ANI_${String(id).padStart(2, '0')}`).map(image => image.src));
  const rmf5 = groupChildren(manifest, 's/RMF5').map(image => image.src);
  const rmfl5 = singleImage(manifest, 'p/RMFL5').src;
  const map0Images = imageCallsSince(before);
  // Production processEffects also queues one-time UI-group preflights
  // (touch/cursor/notebook art) inside the same barrier after the floor
  // badge; the load-order contract under test is the prefix sequence.
  assert.deepEqual(map0Images.slice(0, 1 + sprites0.length + rmf5.length + 1), [bg0, ...sprites0, ...rmf5, rmfl5],
    'onMsgLoadMap loads Map_LoadResource, then loadMiniMap RMF5, then loadRoomFloor RMFL5');
  assert.equal(rmf5.length, 8);
  assert.deepEqual(playCallsSince(before), [],
    'EventMgr_onMsgMapEvent 0x3980c/0x39814 cannot play before the floor loads settle');
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'selected');
  await releaseImages();
  const plays = playCallsSince(before);
  assert.equal(plays.length, 1);
  assert.equal(plays[0].src, bgmAudio(manifest, 0).src);
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'playing');

  // Same-floor 0 -> 1 (both 5층): loadMiniMap 0x5bdd0 returns before the
  // RCF/RMF/RMFL reload, so the barrier carries only the map resources.
  before = calls.length;
  await enter(1, 170000);
  const bg1 = singleImage(manifest, 'mt/_IMG_M_01').src;
  const sprites1 = [2, 3, 4, 5].flatMap(id => groupChildren(manifest,
    `o/_IMG_ANI_${String(id).padStart(2, '0')}`).map(image => image.src));
  const map1Images = imageCallsSince(before);
  assert.deepEqual(map1Images.slice(0, 1 + sprites1.length), [bg1, ...sprites1],
    'an unchanged floor reuses the resident bank and badge');
  assert.equal(map1Images.some((url) => [...rmf5, rmfl5].includes(url)), false,
    'an unchanged floor does not reload the RMF5 bank or RMFL5 badge');
  await releaseImages();
  assert.equal(playCallsSince(before)[0].src, bgmAudio(manifest, 2).src);

  // Map 34..99 (getFloor -1): loadMiniMap 0x5bd88..0x5bd8c still calls
  // loadRoomFloor(0), so only p/RMFL0 is added, never s/RMF0.
  before = calls.length;
  await enter(34, 200000);
  const bg34 = singleImage(manifest, 'mt/_IMG_M_34').src;
  const rmfl0 = singleImage(manifest, 'p/RMFL0').src;
  const map34Images = imageCallsSince(before);
  assert.deepEqual(map34Images.slice(0, 2), [bg34, rmfl0]);
  const rmfSrcs = new Set([...manifest.recordByName.entries()]
    .filter(([name]) => name.startsWith('s/RMF'))
    .flatMap(([, record]) => (record.imageIds ?? []).map((id) => manifest.imageById.get(id)?.src).filter(Boolean)));
  assert.equal(map34Images.some((url) => rmfSrcs.has(url)), false,
    'map 34 loads RMFL0 without any s/RMF bank images');
  await releaseImages();
});
});

// --- tests/rop1-s12-v01-one-page-char-scrollbar.test.js ---
await __suiteDescribe("rop1-s12-v01-one-page-char-scrollbar", async () => {
// Approved ROP1-B105 (S12-V01, round 9):
// Native CharMenu_drawBg (0x2f738) loads _charMenu.pageCount at 0x2f8e0 and skips
// drawScrollBar(175, 117, pageCount, curPage, 88) (0x3aab8) when pageCount <= 1
// (cmp r3, #1 at 0x2f8e4; ble 0x2f910 at 0x2f8e8). CharSelMenu_Render (0x2fb68)
// shares CharMenu_drawBg(1) (0x2fb74). However, CharMenu_checkTouchPoint (0x2f604)
// unconditionally calls CharMenu_getScrollBarY (0x2f5e0) and
// MainFrame_checkScrollBar(175, 117, 88) (0x4de3c) at 0x2f66c..0x2f67c, dispatching
// -1 (UP) for inclusive (165, 107, 35, 54) and -2 (DOWN) for (165, 161, 35, 54)
// (0x4de48..0x4def0) to CharSelMenu_KeyPressed (0x2fb80) / CharMenu_KeyPressed (0x2fa00).
// Approved ROP1-B105 guards the scrollbar touch halves and DOM controls with
// pageCount > 1 (setPage(&_charMenu, 5) at 0x51788: > 5 entries), matching visibility
// while keeping keyboard UP/DOWN wrapping and multi-page scrollbar touch native.

const root = resolve(__TESTS_DIR, '..');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const noop = () => {};

function domWithRemoveListener() {
  const dom = menuDocument();
  const queryAllFrom = (root, selector) => {
    const attributes = [...selector.matchAll(/\[([^=]+)="([^"]+)"\]/g)];
    const results = [];
    const walk = (node) => {
      for (const child of node.children ?? []) {
        if (child.tagName === 'BUTTON' && attributes.every(([, key, value]) => child.attrs[key] === value)) {
          results.push(child);
        }
        walk(child);
      }
    };
    walk(root);
    return results;
  };
  const installQueries = (el) => {
    el.removeEventListener = (type, fn) => {
      el.listeners[type] = (el.listeners[type] ?? []).filter((cb) => cb !== fn);
    };
    el.querySelectorAll = (selector) => queryAllFrom(el, selector);
    el.querySelector = (selector) => queryAllFrom(el, selector)[0] ?? null;
    return el;
  };
  const rawCreate = dom.doc.createElement;
  dom.doc.createElement = (tag) => installQueries(rawCreate(tag));
  installQueries(dom.layer);
  return dom;
}

function makeCharSelHost(configureState) {
  const base = makeS05TouchHost({ pack: 1 });
  const { c, session } = base;
  configureState(session.game);
  const dom = domWithRemoveListener();
  const painted = [];
  const notices = [];
  Object.assign(c, {
    document: dom.doc,
    nativeMenuLayer: dom.layer,
    ensureNativeMenuLayer: () => dom.layer,
    catalogs,
    lastSnap: session.snapshot(),
    lastPanelSig: null,
    secondary: null,
    transferDraft: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    menuRepaintWanted: null,
    admittedCharSelRender: null,
    admittedItemMenuRender: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    MENU_CADENCE_MS: 50,
    gameTickMs: 55,
    lastMenuTick: 1000,
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    OpeningHaltError: class extends Error {},
    GameHaltError: class extends Error {},
    createNativeMenu,
    mountNativeMenuLayer,
    resolveMenuAction,
    menuQueueEntryValid,
    NATIVE_MENU,
    slotPos,
    slotAt,
    popupAt,
    inCancel,
    overviewTabAt,
    inOverviewContent,
    scrollBarHalfRects,
    describeNativeMenuDraw,
    validateNativeMenuAssets,
    unlockedCharacters,
    openTransferSlot,
    transferItemTo,
    inspectItem,
    listInventory,
    getProfileName,
    menuUiText: (_id, fallback) => fallback,
    commonNoticeFrame: () => ({ x: 80, y: 186, w: 80, h: 27 }),
    syncFrameErrorOwnership: noop,
    syncChrome: () => { c.lastSnap = session.snapshot(); c.syncNativeMenuLayer(); },
    notify: (msg) => { notices.push(msg); },
    pauseWithBoundary: (err) => { throw err; },
    closeSecondary: () => { c.secondary = null; },
    retireAcquireMount: noop,
    focusCanvas: noop,
    isRoomIdle: () => true,
    hasTypedTerminalPending: () => false,
    audioOwner: { markNativeRoomReturn: noop },
    paintNativeMenu: (_renderer, ops, _assets, _texts, opts) => {
      painted.push({ part: opts?.part ?? 'all', ops });
    },
    commitSecondaryRenderPoint: noop,
    itemMenuAcquireAfterPoint: () => null,
    renderer: {
      invalidate: noop, present: noop,
      ctx: makeStubCtx({ canvas: { width: 240, height: 400 } }), font: { drawGlyph() {}, drawLine() {} },
      drawAnchored() {}, drawSpriteParts() {}, drawRunText() {},
      loadImage: async () => ({ width: 8, height: 8, getContext: () => makeStubCtx() }),
    },
    canvas: { getBoundingClientRect: () => dom.layer.getBoundingClientRect() },
    console: { error: (err) => { throw err; } },
  });
  c.paintOwner = c.createPaintOwner();
  c.runtime.paintOwner = c.paintOwner;
  c.listRecipients = () => unlockedCharacters(session.snapshot(), catalogs);
  // The s05 fixture menu has no snapshot/recipient host wiring, so its
  // occupied-slot and transfer-confirm paths never open the popup. Bind
  // the production-shaped menu (same host callbacks the boot lane uses)
  // into the shared nativeMenu cell instead.
  c.nativeMenu = createNativeMenu({
    isPack1: () => true,
    getSnapshot: () => session.snapshot(),
    getTransferRecipients: () => c.listRecipients(),
    transferDraft: () => c.transferDraft,
    allowIngredientReselect: () => true,
  });

  // Open notebook -> enter bag -> open slot 0 popup -> select & confirm transfer (popup index 3).
  c.nativeMenu.open(0);
  c.nativeMenu.confirm();
  c.handleMenuEffect(c.nativeMenu.touchSlot(0));
  c.handleMenuEffect(c.nativeMenu.touchPopup(3));
  c.handleMenuEffect(c.nativeMenu.touchPopup(3));
  c.syncChrome();

  const renderCharSel = (scheduled = true) => {
    const snap = c.nativeMenu.snapshot();
    const recips = c.listRecipients();
    const ops = describeNativeMenuDraw(snap, session.snapshot(), catalogs, {
      transferOpen: c.transferDraft !== null,
      transferList: recips,
      transferDisabled: recips.length === 0,
      mergeFirst: c.armedCombineSlot,
    });
    const art = (size) => Array.from({ length: size }, () => ({ width: 8, height: 8 }));
    const rmgc = art(8);
    const transferEntries = recips.map((entry) => {
      const sex = catalogModule.getProfileSex?.(catalogs, entry.profile) ?? 0;
      return { ...entry, sexArt: rmgc[entry.state === 2 ? sex + 6 : sex] ?? null };
    });
    const prepared = {
      epoch: snap.epoch,
      rev: snap.rev,
      tab: snap.tab,
      acquireGen: c.menuAcquireGen,
      acquireHead: null,
      acquire: null,
      secondary: null,
      notice: null,
      ops,
      assets: {
        noteImages: art(1),
        noteParts: Array.from({ length: 81 }, () => ({ image: 0, x: 0, y: 0 })),
        rmni: art(10), rmgm: art(10), rmnt: art(10),
        rpt1: art(10), rmi: art(71), rmgc,
        transferEntries, charSelCancelEntries: transferEntries,
      },
      texts: {
        itemName: (type) => `item${type}`, itemDsc: () => '설명', uiText: (id) => `ui${id}`,
        bagName: '가방', emptySlot: '빈 슬롯', profileName: (profile) => `profile${profile}`,
      },
    };
    assert.equal(c.paintOwner.begin(c.request), true);
    try {
      return { outcome: c.commitMenuComposition(prepared, c.request, scheduled), initialOps: ops };
    } finally {
      c.paintOwner.finish(c.request);
      c.syncChrome();
    }
  };

  return { c, session, dom, painted, renderCharSel };
}

function makeCharMenuHost(charStates) {
  const dom = domWithRemoveListener();
  const packed = Array(7).fill(0);
  for (let row = 0; row < 25; row++) {
    packed[row >> 2] |= (charStates[row] & 3) << (6 - 2 * (row & 3));
  }
  const session = {
    gamePack: { id: 1 },
    snapshot: () => ({ switches: { char: packed, keywords: Array(20).fill(0) } }),
  };
  const menu = createNativeMenu({ isPack1: () => true });
  menu.open(1);
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'game',
    halt: false,
    session,
    lastSnap: session.snapshot(),
    catalogs,
    manifest: loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'))),
    sprites: JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')),
    nativeMenu: menu,
    secondary: null,
    lastPanelSig: null,
    request: 1, token: 1,
    gate: { issue: () => c.request, current: () => c.request, isCurrent: (token) => token === c.request },
    menuRepaintWanted: null,
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    pendingCharSelPoint: null,
    pendingOverviewMenuPoint: null,
    doc: dom.doc,
    dom: { canvas: { getBoundingClientRect: () => dom.layer.getBoundingClientRect() } },
    nativeTitleReturnOwnsInput: () => false,
    unlockAudio: noop,
    notify: (msg) => { throw new Error(`unexpected notify: ${msg}`); },
    syncChrome: () => { c.syncSecondaryLayer(); },
    renderer: {
      present: noop, ctx: makeStubCtx(), font: { drawGlyph() {}, drawLine() {} },
      drawAnchored() {}, drawSpriteParts() {}, drawRunText() {},
      loadImage: async () => ({ width: 8, height: 8, getContext: () => makeStubCtx() }),
    },
  });
  c.state.secondary.secondaryLayer = dom.layer;
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = menu;
  const renderLeaf = async () => {
    const painted = await c.paintSecondaryOverlay();
    if (painted.status === 'painted' && painted.point) c.commitSecondaryRenderPoint(painted.point);
    return painted.status;
  };
  return { c, dom, renderLeaf };
}

test('ROP1-B105 (S12-V01): shipped map17 four-recipient CharSel omits scrollbar and ignores blank scrollbar-column touches', () => {
  // Replay shipped progression: _FILE_M_00 fn9 registers 8 living profiles;
  // map3 fn11 marks row0 dead; map12 fn20 marks row15 dead; map16 fn3 updates
  // profile4 from row9 to row10; map17 fn21 acquires hammer (item29); map17 fn14
  // marks rows 10 and 19 dead, leaving 4 living state-1 recipients.
  const h = makeCharSelHost((game) => {
    for (const row of [0, 2, 6, 9, 13, 15, 19, 23]) setSwitchChar(game, row, 1);
    setSwitchChar(game, 0, 2);
    setSwitchChar(game, 15, 2);
    setSwitchChar(game, 9, 0);
    setSwitchChar(game, 10, 1);
    setSwitchChar(game, 10, 2);
    setSwitchChar(game, 19, 2);
    insertItem(game, 29);
  });

  const recips = h.c.listRecipients();
  assert.equal(recips.length, 4);
  assert.notEqual(h.c.transferDraft, null);
  assert.deepEqual(h.session.game.useData, [29, 0, -1]);

  // Touching every edge/center of native MainFrame_checkScrollBar(175, 117, 88) (0x4de3c)
  // upper rect (165,107,35,54) and lower rect (165,161,35,54) leaves selection at 0.
  for (const point of [
    { x: 175, y: 117 },
    { x: 165, y: 107 },
    { x: 200, y: 161 },
    { x: 175, y: 162 },
    { x: 200, y: 215 },
  ]) {
    assert.equal(h.c.queueCharSelPoint(point), true);
    const { outcome, initialOps } = h.renderCharSel(true);
    assert.equal(outcome, 'painted');
    assert.equal(initialOps.draws.some((d) => d.op === 'scrollbar'), false);
    assert.equal(h.c.nativeMenu.snapshot().transferPage, 0);
    assert.equal(h.c.nativeMenu.snapshot().transferSel, 0, `blank point (${point.x},${point.y}) must stay inert`);
    assert.notEqual(h.c.transferDraft, null);
    assert.deepEqual(h.session.game.useData, [29, 0, -1]);
  }

  // No scrollbar is drawn (CharMenu_drawBg 0x2f8e0..0x2f8e8) and no DOM scroll buttons mount.
  assert.equal(h.dom.layer.querySelectorAll('button[data-menu-action="transfer-row"]').length, 4);
  assert.equal(h.dom.layer.querySelector('button[data-menu-action="transfer-scroll-up"]'), null);
  assert.equal(h.dom.layer.querySelector('button[data-menu-action="transfer-scroll-down"]'), null);

  // Surrounding behaviour stays native: keyboard UP still wraps 0 -> 3 (CharSelMenu_KeyPressed 0x2fb80),
  // and touching recipient row 3 confirms the actor transfer.
  h.c.nativeMenu.move('up');
  assert.equal(h.c.nativeMenu.snapshot().transferSel, 3);
  assert.equal(h.c.queueCharSelPoint({ x: 110, y: 120 + 21 * 3 + 5 }), true);
  h.renderCharSel(true);
  assert.equal(h.c.nativeMenu.isOpen(), false);
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.session.game.useData[0], 29);
  assert.equal(h.session.game.useData[2], recips[3].profile);
});

test('ROP1-B105 (S12-V01): CharSel scrollbar touch and DOM mount activate strictly at >5 recipients (pageCount > 1)', () => {
  // Boundary 5 recipients -> pageCount === 1: inert.
  const five = makeCharSelHost((game) => {
    for (const row of [0, 2, 6, 9, 13]) setSwitchChar(game, row, 1);
    insertItem(game, 29);
  });
  assert.equal(five.c.listRecipients().length, 5);
  assert.equal(five.c.queueCharSelPoint({ x: 175, y: 117 }), true);
  assert.equal(five.renderCharSel(true).initialOps.draws.some((d) => d.op === 'scrollbar'), false);
  assert.equal(five.c.nativeMenu.snapshot().transferSel, 0);
  assert.equal(five.c.queueCharSelPoint({ x: 175, y: 200 }), true);
  five.renderCharSel(true);
  assert.equal(five.c.nativeMenu.snapshot().transferSel, 0);
  assert.equal(five.dom.layer.querySelector('button[data-menu-action="transfer-scroll-up"]'), null);
  assert.equal(five.dom.layer.querySelector('button[data-menu-action="transfer-scroll-down"]'), null);

  // Boundary 6 recipients -> pageCount === 2: scrollbar draws, mounts, and steps 1 entry per half.
  const six = makeCharSelHost((game) => {
    for (const row of [0, 2, 6, 9, 13, 15]) setSwitchChar(game, row, 1);
    insertItem(game, 29);
  });
  assert.equal(six.c.listRecipients().length, 6);
  assert.notEqual(six.dom.layer.querySelector('button[data-menu-action="transfer-scroll-up"]'), null);
  assert.notEqual(six.dom.layer.querySelector('button[data-menu-action="transfer-scroll-down"]'), null);
  // Approved ROP1-B136 (S08-01): strict upper bounds give the shared y=161
  // edge to the lower half, stepping 0 -> 1 (page 0, sel 1).
  assert.equal(six.c.queueCharSelPoint({ x: 175, y: 161 }), true);
  assert.equal(six.renderCharSel(true).initialOps.draws.some((d) => d.op === 'scrollbar'), true);
  assert.deepEqual([six.c.nativeMenu.snapshot().transferPage, six.c.nativeMenu.snapshot().transferSel], [0, 1]);
  // Lower half y=162 steps down 1 -> 2 (page 0, sel 2).
  assert.equal(six.c.queueCharSelPoint({ x: 175, y: 162 }), true);
  six.renderCharSel(true);
  assert.deepEqual([six.c.nativeMenu.snapshot().transferPage, six.c.nativeMenu.snapshot().transferSel], [0, 2]);
});

test('ROP1-B105 (S12-V01): notebook CharMenu leaf suppresses one-page scrollbar touch/mount and preserves two-page stepping', async () => {
  for (const activeRows of [[0, 2, 6, 9], [0, 2, 6, 9, 13]]) {
    const states = Array(25).fill(0);
    activeRows.forEach((row, idx) => { states[row] = idx === 0 ? 2 : 1; });
    const h = makeCharMenuHost(states);
    assert.equal(h.c.openSecondary('char'), true);
    assert.equal(h.c.secondary.leaf.pageCount, 1);
    assert.equal(characterListPlan(h.c.secondary.leaf).ops.some((op) => op.op === 'scrollbar'), false);
    assert.equal(h.dom.layer.querySelector('[data-action="char-scroll-up"]'), null);
    assert.equal(h.dom.layer.querySelector('[data-action="char-scroll-down"]'), null);

    h.c.secondaryTouchAt(175, 117);
    assert.equal(await h.renderLeaf(), 'painted');
    assert.equal(h.c.secondary.leaf.selectedIndex, 0);
    assert.equal(h.c.secondary.leaf.page, 0);

    h.c.secondaryTouchAt(175, 200);
    assert.equal(await h.renderLeaf(), 'painted');
    assert.equal(h.c.secondary.leaf.selectedIndex, 0);
    assert.equal(h.c.secondary.leaf.page, 0);

    // Keyboard UP still wraps on 1-page lists with >1 entry (CharMenu_KeyPressed 0x2fa00..0x2fa3c).
    h.c.secondaryKey('up');
    assert.equal(h.c.secondary.leaf.selectedIndex, activeRows.length - 1);
  }

  // Two-page CharMenu (6 rows -> pageCount === 2) retains scrollbar draw, mount, and 1-step touch halves.
  const states6 = Array(25).fill(0);
  for (const row of [0, 2, 6, 9, 13, 15]) states6[row] = 1;
  const twoPage = makeCharMenuHost(states6);
  assert.equal(twoPage.c.openSecondary('char'), true);
  assert.equal(twoPage.c.secondary.leaf.pageCount, 2);
  assert.equal(characterListPlan(twoPage.c.secondary.leaf).ops.some((op) => op.op === 'scrollbar'), true);
  assert.notEqual(twoPage.dom.layer.querySelector('[data-action="char-scroll-up"]'), null);
  assert.notEqual(twoPage.dom.layer.querySelector('[data-action="char-scroll-down"]'), null);

  // Approved ROP1-B136 (S08-01): strict upper bounds give the shared y=161
  // edge to the lower half, stepping 0 -> 1 (page 0).
  twoPage.c.secondaryTouchAt(175, 161);
  assert.equal(await twoPage.renderLeaf(), 'painted');
  assert.equal(twoPage.c.secondary.leaf.selectedIndex, 1);
  assert.equal(twoPage.c.secondary.leaf.page, 0);

  twoPage.c.secondaryTouchAt(175, 162);
  assert.equal(await twoPage.renderLeaf(), 'painted');
  assert.equal(twoPage.c.secondary.leaf.selectedIndex, 2);
  assert.equal(twoPage.c.secondary.leaf.page, 0);
});
});

// --- tests/rop1-s15-01-b137-quicksave-first-frame-confirm.test.js ---
await __suiteDescribe("rop1-s15-01-b137-quicksave-first-frame-confirm", async () => {
  const parse = __imp_1_parse;
// Approved ROP1-B137 (S15-01, round 15): when a cursor OK-confirmation finishes
// during the FIRST quick-save frame, the checkpoint must still be written
// (QuitMenu_ProcessSave step 3 -> 2 -> GameData_SaveGame) and the normal saved
// notice presented before the event owner takes over.
//
// Native ground truth (libroomofprey1.arm32):
// - QuikSave_OnMsgOpen (0x5b774): sets _saveStep = 3 (0x5b780/0x5b794), calls
//   setPopupMsg(0, 0x1d, 0x50) (0x5b7a0), and installs QuikSave_Render via
//   MainFrame_ElementAt (0x5b7dc).
// - QuitMenu_ProcessSave (0x5b8d4): step 3 -> 2 (0x5b900..0x5b908) performs no
//   I/O; step 2 (0x5b90c..0x5b928) calls GameData_SaveGame (0x3be64), calls
//   setPopupMsg(0, 0x1e, 0x50), and sets _saveStep = 1.
// - QuikSave_Render (0x5b934): calls QuitMenu_ProcessSave (0x5b948), then
//   GameFrame_Render (0x5b94c -> drawMap 0x4f71c -> Cursor_drawCursor 0x30a98),
//   and tail-calls drawPopupMsg (0x51ab0 at 0x5b954) without reinstalling QuikSave.
// - Cursor_drawCursor (0x30a98): when confirmation state (+0x2c == 1) reaches
//   SS_getMaxFrame (0x30be4..0x30bfc), 0x30c08 tail-calls Cursor_doingOkKey
//   (0x309e4), which dispatches edge move (0x309b8) or EventMgr_OnEventMsgOkKey
//   (0x394e8 at 0x30a20), replacing QuikSave_Render in MainFrame_ElementAt.
// - In the APK, a confirmation finishing on the first QuikSave_Render (step 3 -> 2)
//   replaces QuikSave before step 2's GameData_SaveGame ever runs.
// - Approved ROP1-B137 holds the completing confirmation frame on the first
//   QuikSave_Render so step 2 writes the pre-event checkpoint and presents the
//   normal saved notice, while preserving S05-03 (retireQuickSaveOnCursorEvent)
//   for every subsequent frame.


async function loadTrackedRoomModules(repoRoot) {
  const m = await loadDialogueChoiceModules(repoRoot);
  m.renderer = rendererModule;
  m.cursor = cursorModule;
  m.catalog = catalogModule;
  m.spritesJson = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/sprites.json'), 'utf8'));
  m.catalogs = m.catalog.loadCatalogs(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/catalogs.json'), 'utf8')));
  m.bitmapFont = createBitmapFont(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/font.json'), 'utf8')));
  const rawManifest = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/manifest.json'), 'utf8'));
  const imageDimensions = {};
  for (const r of rawManifest.records.filter((rec) => rec.name?.startsWith('mt/_IMG_M_'))) {
    const im = rawManifest.images.find((i) => i.id === r.imageIds[0]);
    imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  m.fingerprint = fingerprintOf(rawManifest);
  m.originalContext = {
    mapsJson: m.mapsJson,
    spritesJson: m.spritesJson,
    imageDimensions,
    characterData: catalogCharacterData(m),
  };
  return m;
}

const root = resolve(__TESTS_DIR, '..');
const modules = await loadTrackedRoomModules(root);

const noop = () => {};

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function drainOpeningToIdle(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 400) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  assert.equal(session.wait, null, 'opening reached room idle');
}

function makeHost({ mapId = 0, customMapsJson = null } = {}) {
  const mapEntry = (customMapsJson ?? modules.originalContext.mapsJson).maps.find((m) => m.id === mapId);
  const dims = modules.originalContext.imageDimensions[mapEntry.imageId];
  const session = new GameSession({
    ...modules.originalContext,
    ...(customMapsJson ? { mapsJson: customMapsJson } : {}),
  });
  session.loadMap(mapId);
  drainOpeningToIdle(session);
  session.drainEffects();

  let now = 1000;
  let queuedFrame = null;
  const localStorage = memoryStorage();
  const pending = [];
  const notices = [];
  const noticePaints = [];
  const frameErrors = [];
  const presents = [];

  const c = createRop1HostContext({
    GAME_PACK: session.gamePack,
    token: 1,
    storage: localStorage,
    session,
    maps: session.mapsById,
    sprites: modules.sprites,
    catalogs: modules.catalogs,
    getUiText: catalogModule.getUiText,
    imageDimensions: modules.originalContext.imageDimensions,
    fingerprint: modules.fingerprint,
    manifest: modules.manifest,
    QUICK_SLOT,
    saveGame,
    canSaveAt,
    describeCommonNoticeDraw,
    // Notice paints are recorded at the bitmap-font drawLine seam below.
    hitTestHudBottom,
    isUnconfirmedChoiceSnapshot,
    shortMenuLeafFor,
    isOrdinaryPopupAckEvent,
    isNativeActivatableTarget,
    isPhoneKeyEvent,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isEditableKeyTarget: () => false,
    lastSnap: session.snapshot(),
    lastMapId: mapId,
    request: 1,
    screen: 'game',
    splash: null,
    titleMenu: null,
    appHidden: false,
    paused: false,
    halt: false,
    mg: null,
    secondary: null,
    terminalGo: null,
    nativeCursorOwner: null,
    pendingActions: [],
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuitSave: null,
    pendingRoomTimerResume: null,
    menuAcquireQueue: [],
    transferDraft: null,
    quickSaveGen: 0,
    quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_RETRY_MS: 120,
    lastQuickRetry: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    menuRepaintWanted: null,
    miniLoaderOwner: null,
    gameTickMs: 55,
    gameFrame: 7,
    lastTick: 1000,
    lastPlaytimeTick: 1000,
    lastMenuTick: 0,
    playtimeMs: 2500,
    menuTickCount: 0,
    MENU_CADENCE_MS: 50,
    lastGeometry: null,
    armedUseSlot: null,
    useCursorArmed: false,
    profile: createProfile(),
    mergeProfile: (_prev, exported) => importProfile(exported),
    loadProfile: () => createProfile(),
    storeProfile: noop,
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000, runningRemainingMs: 600000, bankedElapsedMs: 0 },
    timerExpired: false,
    Date: { now: () => now },
    performance: { now: () => now },
    requestAnimationFrame: (callback) => { queuedFrame = callback; return 1; },
    gate: { issue: () => c.request, current: () => c.request, isCurrent: (token) => token === c.request },
    frameErrorOwnsGameplay: () => false,
    isFrameErrorVisible: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    ensureGameOverOwner: () => null,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ open: false }) },
    minimapController: { isOpen: () => false, getPlan: () => null },
    canvas: { setAttribute: noop, focus: noop, dataset: {} },
    pack1Gesture: { pointerDown: () => ({ admitted: true, flushed: [] }) },
    noteGameTouchForGhostClick: noop,
    backGestureInstalled: false,
    unlockAudio: noop,
    hideFrameError: noop,
    showFrameError: (msg) => frameErrors.push(msg),
    playEffectSound: noop,
    ensureTrack: noop,
    trackKeyFor: () => null,
    syncChrome: noop,
    notify: (msg) => notices.push(msg),
    focusCanvas: noop,
    paintSessionAcquisitionOverlay: async () => {},
    INSPECT: false,
    runAction: (_name, action) => action(c.request),
    takeOwnedAction: (action) => action,
    pauseWithBoundary: (error) => { throw error; },
    reportError: (error) => { throw error; },
  });

  c.auditKeydown = event => c.handleDocumentKeyDown(event);
  const snap0 = session.snapshot();
  c.lastGeometry = modules.viewport.viewportGeometry(dims.w, dims.h, snap0.camera.x, snap0.camera.y);
  c.paintOwner = c.createPaintOwner();
  c.runtime.paintOwner = c.paintOwner;
  c.placedSprites = c.createPlacedSpriteTracker();
  c.runtime.placedSprites = c.placedSprites;
  c.runtime.pack1Gesture = { pointerDown: () => ({ admitted: true, flushed: [] }) };
  const rec = makeRecordingRenderer(modules);
  const composeRec = makeRecordingRenderer(modules);
  rec.renderer.setFont({
    ...modules.bitmapFont,
    drawLine(ctx, text, x, y, opts) {
      noticePaints.push({ clock: now, text, phase: c.quickSaveState?.phase ?? null });
      return modules.bitmapFont.drawLine(ctx, text, x, y, opts);
    },
  });
  rec.renderer.composeCanvas = composeRec.renderer.canvas;
  rec.renderer.compositionFrame = () => rec.renderer.composeCanvas;
  c.renderer = rec.renderer;
  const origPresent = c.renderer.present.bind(c.renderer);
  c.renderer.present = () => {
    origPresent();
    presents.push(now);
  };

  const origRenderGame = c.renderGame;
  c.renderGame = (...args) => {
    const task = origRenderGame(...args);
    pending.push(task);
    return task;
  };

  c.requestAnimationFrame(c.frameLoop);

  const flush = async () => {
    while (pending.length) await Promise.all(pending.splice(0));
  };
  const frame = async (time) => {
    now = time;
    assert.equal(typeof queuedFrame, 'function', `expected queued RAF at ${time}`);
    const callback = queuedFrame;
    queuedFrame = null;
    callback(time);
    await flush();
  };
  const key = (value, code) => {
    const event = {
      key: value,
      code,
      target: { tagName: 'BODY' },
      repeat: false,
      cancelable: true,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
    };
    c.auditKeydown(event);
    return event;
  };
  const tapCanvas = (point) => {
    const event = { type: 'pointerdown', pointerType: 'touch', cancelable: true, preventDefault: noop };
    c.routeCanvasPointer(point, event);
    return event;
  };

  return {
    c,
    session,
    localStorage,
    notices,
    noticePaints,
    frameErrors,
    presents,
    frame,
    flush,
    key,
    tapCanvas,
    setTime: (time) => { now = time; },
  };
}

test('Approved ROP1-B137 (S15-01): shipped Map 0 door OK-confirmation finishing on the first quick-save frame writes the pre-event checkpoint, presents the saved notice, and then runs the door event', async () => {
  const h = makeHost({ mapId: 0 });
  const { c, session, localStorage } = h;

  // Aim at shipped Map 0's door hotspot (x=69..98, y=84..132 -> eventId 2) via real world-point touch.
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[0].w,
    modules.originalContext.imageDimensions[0].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  const doorTap = modules.viewport.worldToScreen(80, 105, geom);
  h.tapCanvas(doorTap);

  await h.frame(1055); // consumes point -> moves cursor onto door (80, 105) and queues OK
  assert.equal(session.snapshot().cursor.x, 80);
  assert.equal(session.snapshot().cursor.y, 105);
  assert.equal(session.wait, null);

  await h.frame(1110); // Process starts 4-frame examine confirmation; Render paints frame 1/4 -> advances to 1
  await h.frame(1165); // Render paints frame 2/4 -> advances to 2
  await h.frame(1220); // Render paints frame 3/4 -> advances to 3 (next paint completes confirmation!)
  assert.equal(session.nativeCursorInput.confirmation?.mode, 'examine');
  assert.equal(session.nativeCursorInput.confirmation?.frame, 3);
  assert.equal(session.wait, null);

  // Press '0' right before the Process that opens QuikSave so the confirmation's 4th frame
  // lands inside the FIRST QuikSave_Render (QuitMenu_ProcessSave 0x5b8d4 step 3 -> 2).
  h.setTime(1240);
  h.key('0', 'Digit0');
  assert.ok(c.pendingNativeQuickSave, 'Digit0 reserves pendingNativeQuickSave for next Process');
  assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);

  // First QuikSave frame: step 3 -> 2 presents '저장중' and holds the completing confirmation frame.
  await h.frame(1275);
  assert.ok(c.quickSaveState, 'Approved ROP1-B137 keeps quickSaveState alive across the first QuikSave frame');
  assert.equal(c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.noticePaints.map((p) => p.text), ['저장 중']);
  assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null,
    'first QuikSave_Render (step 3 -> 2) still performs no I/O');
  assert.equal(session.wait, null, 'door event has not replaced the room before GameData_SaveGame');

  // Second QuikSave frame: step 2 -> GameData_SaveGame (0x3be64) writes pre-event Map 0 checkpoint,
  // presents '저장완료', finishes Cursor_doingOkKey (0x309e4) to start door event 2, and retires QuikSave (S05-03).
  await h.frame(1330);
  assert.deepEqual(h.frameErrors, []);
  const saved = peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
  assert.ok(saved?.ok, 'checkpoint file must be written to QUICK_SLOT');
  assert.equal(saved.envelope.checkpoint.mapId, 0, 'saved checkpoint is Map 0 before the event');
  assert.equal(saved.envelope.playtimeMs, 2500 + (1275 - 1000), 'saved playtime matches paused QuikSave open');
  assert.equal(saved.envelope.checkpoint.timerRemainingMs, 601000 - 1275, 'saved gas remainder matches paused QuikSave open');
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.noticePaints.map((p) => p.text), ['저장 중', '저장 완료'], 'player sees normal saving -> saved notice');
  assert.ok(h.notices.some((msg) => msg.includes('저장 완료')), 'host emits normal saved notification');
  assert.equal(c.quickSaveState, null, 'S05-03 retires quickSaveState once the second frame dispatches the event');
  assert.equal(c.quickSaveOwnsInput(), false);
  assert.notEqual(session.wait, null, 'door event 2 dispatched after checkpoint write');

  // Restoring the written checkpoint resumes idle Map 0 cleanly.
  const restored = loadGame(localStorage, QUICK_SLOT, modules.originalContext, { fingerprint: modules.fingerprint });
  drainOpeningToIdle(restored.session);
  assert.equal(restored.mapId, 0);

  // Subsequent frames service EventMgr normally (camera glide -> door dialogue) without save acknowledgement.
  let t = 1330;
  let guard = 0;
  while (session.wait !== 'dialogue' && guard++ < 25) {
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.wait, 'dialogue', 'Map 0 door event runs normally after QuikSave retires');
  assert.ok(session.dialogue, 'door dialogue textbox is active');
});

test('Approved ROP1-B137 (S15-01): shipped Map 1 foot edge confirmation finishing on the first HUD-0 quick-save frame writes Map 1 before transitioning maps', async () => {
  const h = makeHost({ mapId: 1 });
  const { c, session, localStorage } = h;

  // Shipped Map 1 enables bottom edge (edgeMap[1] = event 2 -> loadMap(0)). Tap inside the bottom edge band so foot cursor confirms.
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[1].w,
    modules.originalContext.imageDimensions[1].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  const edgeTap = modules.viewport.worldToScreen(120, 202, geom);
  h.tapCanvas(edgeTap);

  await h.frame(1055); // consumes point -> moves cursor to bottom edge and queues OK
  for (let i = 1; i <= 6; i += 1) {
    await h.frame(1055 + i * 55); // advances 8-frame foot confirmation through frames 1..6
  }
  assert.equal(session.nativeCursorInput.confirmation?.mode, 'foot');
  assert.equal(session.nativeCursorInput.confirmation?.frame, 6);
  assert.equal(session.mapId, 1);
  assert.equal(session.wait, null);

  // Tap the Pack-1 HUD '0' quicksave zone ([152,172] x [380,400]).
  // MainFrame_setTouchPoint 0x4df20 queues the HUD tap; the next Render (frame 7/8)
  // runs GameFrame_checkTouchPoint 0x3c700 to reserve pendingNativeQuickSave while
  // advancing confirmation 6 -> 7, so the following Process opens QuikSave on frame 8/8.
  h.setTime(1400);
  h.tapCanvas({ x: 160, y: 390 });
  await h.frame(1440);
  assert.equal(session.nativeCursorInput.confirmation?.frame, 7);
  assert.ok(c.pendingNativeQuickSave, 'HUD 0 zone reserves pendingNativeQuickSave on Render');

  await h.frame(1495); // First QuikSave frame: step 3 -> 2, holds foot confirmation 7/8
  assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);
  assert.equal(session.wait, null);

  await h.frame(1550); // Second QuikSave frame: writes Map 1 checkpoint, shows '저장완료', dispatches moveEdge(2)
  const saved = peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
  assert.ok(saved?.ok, 'Map 1 checkpoint written before edge transition');
  assert.equal(saved.envelope.checkpoint.mapId, 1);
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.noticePaints.map((p) => p.text), ['저장 중', '저장 완료']);
  assert.equal(c.quickSaveState, null, 'S05-03 retires QuikSave after edge dispatch');
  assert.equal(session.wait, 'mapEffect', 'edge transition event started after checkpoint write');

  // Edge fade-out + loader transitions out of Map 1 back into Map 0 on subsequent frames.
  let t = 1550;
  let guard = 0;
  while (session.mapId === 1 && guard++ < 25) {
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.mapId, 0);
});

test('Approved ROP1-B137 (S15-01) & S05-03 guards: 1-frame item confirmation, non-first-frame retirements, and non-dispatching floor confirmations', async () => {
  // 1. Item cursor (1-frame icon confirmation) pending on the first QuikSave frame writes pre-use inventory first.
  {
    const orig0 = modules.originalContext.mapsJson.maps.find((m) => m.id === 0);
    const customMapsJson = {
      ...modules.originalContext.mapsJson,
      maps: modules.originalContext.mapsJson.maps.map((m) => (m.id === 0 ? orig0 : m)),
    };
    const h = makeHost({ mapId: 0, customMapsJson });
    const { c, session, localStorage } = h;
    session.game.itemSlots[0] = 1;
    c.cycleItemAction(true);
    c.currentNativeCursorOwner(true);
    session.nativeCursorInput.visualMode = 'item';
    session.nativeCursorInput.contact = { mode: 'item', hit: { kind: 'door', eventId: 2, index: 0 }, edge: 0 };
    session.nativeCursorInput.pressOk('item', 1);
    c.lastSnap = session.snapshot();

    h.key('0', 'Digit0');
    await h.frame(1055); // First QuikSave frame holds 1-frame item confirmation
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
    assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);

    await h.frame(1110); // Second QuikSave frame writes checkpoint (with item 1 intact), paints '저장완료', then dispatches
    const saved = peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
    assert.ok(saved?.ok);
    assert.equal(saved.envelope.checkpoint.inventory[0], 1);
    // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
    assert.deepEqual(h.noticePaints.map((p) => p.text), ['저장 중', '저장 완료']);
    assert.equal(c.quickSaveState, null);
  }

  // 2. S05-03 preserved on non-first frames: foot confirmation started earlier finishes during DONE dwell (frame 4 of QuikSave)
  //    without extra holds and without writing twice.
  {
    const h = makeHost({ mapId: 1 });
    const { c, session, localStorage } = h;
    const geom = modules.viewport.viewportGeometry(
      modules.originalContext.imageDimensions[1].w,
      modules.originalContext.imageDimensions[1].h,
      session.snapshot().camera.x,
      session.snapshot().camera.y,
    );
    h.tapCanvas(modules.viewport.worldToScreen(120, 202, geom));
    await h.frame(1055); // consumes point
    for (let i = 1; i <= 4; i += 1) {
      await h.frame(1055 + i * 55); // confirmation reaches 4/8
    }
    assert.equal(session.nativeCursorInput.confirmation?.frame, 4);

    h.key('0', 'Digit0');
    await h.frame(1330); // QuikSave frame 1 (step 3->2): non-final 4->5 advances naturally
    assert.equal(session.nativeCursorInput.confirmation?.frame, 5);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);

    await h.frame(1385); // QuikSave frame 2 (step 2->1): writes once, non-final 5->6 advances, stays in DONE
    assert.equal(session.nativeCursorInput.confirmation?.frame, 6);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_DONE);
    // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
    assert.equal(h.notices.filter((m) => m.includes('저장 완료')).length, 1);

    await h.frame(1440); // QuikSave frame 3 (DONE dwell): 6->7 advances, stays in DONE
    assert.equal(session.nativeCursorInput.confirmation?.frame, 7);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_DONE);

    await h.frame(1495); // QuikSave frame 4 (DONE dwell): 7->8 finishes, dispatches edge, S05-03 retires QuikSave
    assert.equal(c.quickSaveState, null);
    assert.equal(session.wait, 'mapEffect');
    // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
    assert.equal(h.notices.filter((m) => m.includes('저장 완료')).length, 1, 'still only one checkpoint write');
    assert.ok(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint })?.ok);
  }

  // 3. Empty-floor confirmation finishing on the first QuikSave frame completes natively on Frame 1
  //    (Cursor_doingOkKey 0x30a18 -> 0x30a48..0x30a60 calls setGCurMotion(-1, 0, 1) 0x2fc88 and clears latch
  //    without calling EventMgr or replacing QuikSave_Render 0x5b934 in MainFrame_ElementAt), then writes
  //    once on Frame 2 without repeating confirmation frame 3 and stays in DONE waiting for acknowledgement.
  {
    const h = makeHost({ mapId: 0 });
    const { c, session, localStorage } = h;
    const geom = modules.viewport.viewportGeometry(
      modules.originalContext.imageDimensions[0].w,
      modules.originalContext.imageDimensions[0].h,
      session.snapshot().camera.x,
      session.snapshot().camera.y,
    );
    // (160, 160) on Map 0 is empty floor (outside every door and zone).
    h.tapCanvas(modules.viewport.worldToScreen(160, 160, geom));
    await h.frame(1055);
    await h.frame(1110);
    await h.frame(1165);
    await h.frame(1220);
    assert.equal(session.nativeCursorInput.contact.hit, null);
    assert.equal(session.nativeCursorInput.contact.edge, 0);
    assert.equal(session.nativeCursorInput.confirmation?.frame, 3);

    h.key('0', 'Digit0');
    await h.frame(1275); // Frame 1 completes 4/4 natively on empty floor, paints '저장중'
    assert.equal(session.nativeCursorInput.confirmation, null,
      'native no-event completion (Cursor_doingOkKey 0x30a18 -> 0x30a48..0x30a60) must not be held by ROP1-B137');
    assert.equal(session.nativeCursorInput.bankFrames.examine, 0,
      'setGCurMotion(-1, 0, 1) (0x2fc88) resets examine bank frame to 0 on Frame 1');
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
    assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);

    await h.frame(1330); // Frame 2 writes once, paints '저장완료', draws ordinary idle examine frame -> stays DONE!
    assert.ok(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint })?.ok);
    assert.equal(session.nativeCursorInput.confirmation, null);
    assert.equal(session.nativeCursorInput.bankFrames.examine, 2,
      'Frame 2 draws ordinary idle examine cursor rather than repeating confirmation frame 3');
    assert.equal(session.wait, null);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_DONE, 'no event dispatched -> QuikSave stays in DONE');
    assert.equal(c.ackQuickSave(), true, 'normal user acknowledgement closes DONE popup');
    assert.equal(c.quickSaveState, null);
  }

  // 4. Rejected-event hotspot confirmation finishing on the first QuikSave frame also completes natively on Frame 1
  //    (EventMgr_checkAndDoEvent 0x3943c -> EventMgr_checkEvent 0x392a8 returns 0 at 0x39468..0x39474 without calling
  //    EventMgr_tickEvent 0x39510 or EventMgr_OnMsgEvent 0x377f0, so QuikSave_Render remains installed).
  //    Approved ROP1-B270 (S02-04): Map 3 sprite 1 (event 18) no longer rejects
  //    ordinary examine after the wall-numbers fallback, so this case uses
  //    Map 19 zone event 8 (bare-hand queues nothing, item gets F7).
  {
    const h = makeHost({ mapId: 19 });
    const { c, session, localStorage } = h;
    const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === 19);
    const geom = modules.viewport.viewportGeometry(
      modules.originalContext.imageDimensions[mapEntry.imageId].w,
      modules.originalContext.imageDimensions[mapEntry.imageId].h,
      session.snapshot().camera.x,
      session.snapshot().camera.y,
    );
    h.tapCanvas(modules.viewport.worldToScreen(45, 35, geom));
    await h.frame(1055);
    await h.frame(1110);
    await h.frame(1165);
    await h.frame(1220);
    assert.deepEqual(session.nativeCursorInput.contact.hit, { kind: 'zone', index: 6, eventId: 8 });
    assert.equal(session.nativeCursorInput.confirmation?.frame, 3);

    h.key('0', 'Digit0');
    await h.frame(1275); // Frame 1 completes 4/4 natively because EventMgr_checkEvent returns 0
    assert.equal(session.nativeCursorInput.confirmation, null,
      'rejected-event hotspot completion must complete on the first QuikSave frame');
    assert.equal(session.nativeCursorInput.bankFrames.examine, 0);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
    assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);

    await h.frame(1330); // Frame 2 writes checkpoint and enters DONE
    assert.ok(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint })?.ok);
    assert.equal(session.nativeCursorInput.confirmation, null);
    assert.equal(session.nativeCursorInput.bankFrames.examine, 2);
    assert.equal(session.wait, null);
    // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
    assert.deepEqual(h.noticePaints.map((p) => p.text), ['저장 중', '저장 완료']);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_DONE);
  }
});

test('Approved ROP1-B137 (S15-01) + ROP1-B116, S15-V01 B73 extension: shipped Map 17 confirmation finishing on the first quick-save frame at the gas deadline refuses the expired quick save (no checkpoint, frame dismiss) while still running F23 first and delivering pending timeout event 11', async () => {
  // Native ground truth + approved interactions:
  // - GameFrame_KeyProcess (0x3da18) calls GameFrame_TimerPause(1) (0x3d0cc) before QuikSave_OnMsgOpen (0x5b774).
  //   At the exact gas deadline, TimerPause banks elapsed == limit (expiredWhilePaused = true, remainingMs = 0).
  // - Approved ROP1-B137 holds the owner-replacing confirmation (Map 17 zone event 6 -> F23) AND its same-frame
  //   post-cursor GameFrame_drawTimer expiry tail (0x3d620) across Frame 1 (step 3 -> 2) so QuitMenu_ProcessSave
  //   (0x5b8d4 -> GameData_SaveGame 0x3be64) writes the pre-event checkpoint on Frame 2 and presents '저장완료'
  //   before F23 starts and Approved ROP1-B116 queues timeout event 11 behind F23.
  // - S15-V01 Approved ROP1-B73 extension: an armed timer at 0 ms (GameFrame_getTimerLimit 0x3d094 ≤0, GameFrame_loadTimer 0x3d190 disables on Continue) refuses the quick save at open and before SAVING_WRITE with the same in-frame dismiss as Quit-tab, writing no checkpoint; the timer then expires as usual.
  const h = makeHost({ mapId: 17 });
  const { c, session, localStorage } = h;

  for (const eventId of [5, 5, 2]) {
    assert.equal(session.inspect(eventId), true);
    drainOpeningToIdle(session);
    for (const ef of session.drainEffects()) {
      if (ef.type === 'timer') c.startTimer(ef.minutes);
    }
  }
  assert.deepEqual(session.game.timer, { minutes: 10, running: true });
  assert.equal(c.timerRun.endsAt, 601000);

  // Advance host clocks just before the 10-minute deadline so examine confirmation 4/4 lands at t = 601000.
  c.lastTick = 600725;
  c.lastPlaytimeTick = 600725;
  c.lastSnap = session.snapshot();
  h.setTime(600725);

  const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === 17);
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[mapEntry.imageId].w,
    modules.originalContext.imageDimensions[mapEntry.imageId].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  h.tapCanvas(modules.viewport.worldToScreen(65, 185, geom));
  for (let i = 1; i <= 4; i += 1) {
    await h.frame(600725 + i * 55);
  }
  assert.equal(session.nativeCursorInput.contact.hit?.eventId, 6);
  assert.equal(session.nativeCursorInput.confirmation?.frame, 3);

  let writes = 0;
  const origSetItem = localStorage.setItem;
  localStorage.setItem = (...args) => {
    writes += 1;
    return origSetItem(...args);
  };

  h.key('0', 'Digit0');

  // Frame 1 at exact gas deadline (t = 601000): S15-V01 B73 refuses the expired quick save at open
  // (GameFrame_getTimerLimit 0x3d094 ≤ 0) with the in-frame dismiss, creating no SAVING state and writing nothing.
  await h.frame(601000);
  assert.equal(c.quickSaveState, null, 'S15-V01: expired quick save must not create quickSaveState');
  assert.equal(writes, 0, 'S15-V01: no checkpoint at exact deadline');
  assert.ok(h.frameErrors.some((m) => String(m).includes('만료')), `in-frame refusal must be shown, got ${JSON.stringify(h.frameErrors)}`);
  assert.deepEqual(h.noticePaints.map((p) => p.text), [], 'no SAVING notice on refusal');
  assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint })?.ok ?? false, false, 'no saved checkpoint');

  // Frame 2 (t = 601055): still refused before SAVING_WRITE (no timerRemainingMs:0 write), F23 still runs first and pending timeout is queued under ROP1-B116.
  await h.frame(601055);
  assert.equal(writes, 0, 'S15-V01: still no write at SAVING_WRITE with banked 0');
  assert.equal(c.quickSaveState, null, 'still no quickSaveState after refusal');
  assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint })?.ok ?? false, false, 'still no checkpoint after second frame');
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.noticePaints.map((p) => p.text), [], 'no 저장 완료 on refusal');
  assert.equal(session.snapshot().funcId, 23, 'confirmed zone event 6 (F23) runs before timeout event 11 even without checkpoint');
  assert.equal(session.pendingTimerExpiry, true, 'ROP1-B116 holds timeout event 11 pending while F23 runs');
  assert.equal(getSwitchEvent(session.game, 110), 1, 'drawTimer expiry tail set event bit 110 without checkpoint write');

  // Drain F23 through real host frames and dialogue advances; when F23 ends, pending timeout event 11 fires.
  let t = 601055;
  let guard = 0;
  while (session.pendingTimerExpiry && guard++ < 60) {
    if (session.wait === 'dialogue') {
      c.advanceInput();
    } else if (session.wait === 'popup') {
      session.dismissPopup();
    }
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.pendingTimerExpiry, false, 'pending timeout event 11 delivered once F23 completes');
  assert.notEqual(session.wait, null, 'timeout event 11 is now running');
});
});
