import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createProfile, createRankData, loadProfile, loadRank, recordHappyEndClear,
  storeProfile, storeRank, PROFILE_KEY, RANK_KEY, PACK1_NATIVE_MAX_RANK_SECONDS,
  MAX_RANK_SECONDS,
} from '../src/storage/profile.js';
import { sortRank } from '../src/game/profile.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { decideCheckpointContinue, decideNoCheckpointContinue } from '../src/ui/native-title-transaction.js';
import { RUN_SLOT, QUICK_SLOT, slotKey, loadGame, migrateLegacyRunSlots, peekSave, saveGame } from '../src/storage/saves.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { createStartupSplash, splashReceiptCurrent, SPLASH_COUNTER_LIMIT } from '../src/ui/native-startup-splash.js';
import { createNativeNetworkMenu, describeControls } from '../src/ui/native-network-menu.js';
import { networkMenuPlan, paintNetworkPlan, prepareAndPaintNetwork } from '../src/render/native-network-menu.js';
import { confirmationPlan } from '../src/render/native-title-menu.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import * as quick from '../src/ui/native-quicksave.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { getNetworkText } from '../src/resources/native-network-text.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import { GameSession } from '../src/game/vm.js';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';
import { getGamePack } from '../src/game/registry.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function hostFunctions(names, state) {
  if (names.includes('chooseTitleCheckpoint')) names = [...names, 'formatPlaytime'];
  state.trackNativeNotebookColor = trackNativeNotebookColor;
  const source = names.map((name) => {
    const start = appSource.search(new RegExp(`^(?:export )?(?:async )?function ${name}\\(`, 'm'));
    assert.notEqual(start, -1, `host function ${name} exists`);
    const end = appSource.indexOf('\n}', start);
    assert.notEqual(end, -1, `host function ${name} ends`);
    return appSource.slice(start, end + 2).replace(/^export /, '');
  }).join('\n');
  return new Function('state', `with (state) { ${source}; return { ${names.join(',')} }; }`)(state);
}

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

const pack1Rank = { maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS, nativeRankSlots: true };

const networkSprites = { rcno: { parsed: { sequences: Array.from({ length: 3 }, () => ({
  frameCount: 1, frames: [{ directions: Array.from({ length: 4 }, () => ({ parts: [{ image: 0, x: 0, y: 0, flags: 0 }] })) }],
})) } } };
const networkTexts = { networkText: getNetworkText, rtcm: getRtcm, gamePackId: 1 };

function rankingHost(localStorage, packId = 1) {
  const plans = [];
  const notices = [];
  const layer = { hidden: true, querySelector: () => null };
  const state = {
    screen: 'title', titleMenu: {}, rankingOverlay: null, request: 1,
    closeExitOverlay() {}, loadRank, localStorage, createNativeNetworkMenu,
    GAME_PACK: { id: packId }, ensureRankingLayer: () => layer,
    audioOwner: { stopBgm() {} }, playingBgmKey: null, bgmPlayOk: false,
    document: {}, mountNativeNetworkMenu: () => ({ unmount() {} }),
    lastPanelSig: null, syncChrome() {},
    paintRankingOverlay() {
      const owner = state.rankingOverlay.controller;
      plans.push(networkMenuPlan(owner.state, networkSprites, { ...networkTexts, gamePackId: packId }));
    },
    notify: message => notices.push(message), nativeRankReadPending: true,
  };
  return { state, plans, notices, ...hostFunctions(['openRankingOverlay'], state) };
}

function paintedRankingRecord(plan, expectedRows) {
  const record = plan.ops.find(op => op.textId === 'net:best-record');
  const rows = [];
  paintNetworkPlan({
    font: {}, clear: () => assert.fail('ranking retains the title background'),
    drawSpriteParts() {}, drawAnchored() {},
    drawRunText(text, x, y, color, align) {
      if (color === record.color) rows.push([text, x, y, align]);
    },
  }, { rcno: [{}], rmmt: Array(10).fill({}), rmgm: [] }, plan);
  // NetMenu_Render 0x58900..0x58930 supplies center 120, base+10 and width 124.
  // HF_DrawTextAnchorH2 0x48954..0x4896c subtracts HF_GetWidth2(raw)>>1;
  // 0x48d5c..0x48e24 adds 15 and centers again when an ASCII row wraps.
  assert.deepEqual([record.x, record.y], [120, 159]);
  assert.deepEqual(rows, expectedRows);
  return rows.map(([text]) => text).join('');
}

function rankingPaintHost({ failAttempts = [], holdAttempts = [] } = {}) {
  let clock = 50;
  const host = rankingHost(memoryStorage());
  const state = host.state;
  const pending = [], plans = [], draws = [], receipts = [];
  const releases = new Map();
  let refreshes = 0;
  Object.assign(state, {
    Date: { now: () => clock }, titleMenu: { state: { view: 'main' } },
    // ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock.
    gameTouchClock: () => clock,
    gate: { isCurrent: token => token === state.request },
    mountNativeNetworkMenu: () => ({ unmount() {}, refresh() { refreshes++; } }),
    networkMenuPlan, getNetworkText, getRtcm,
    sprites: new Map([['s/RCNO', networkSprites.rcno]]), MENU_IMAGE_LOAD_CONCURRENCY: 4,
    childItems: name => Array.from({ length: name === 'p/RMMT' ? 10 : 1 },
      (_, index) => ({ url: `${name}:${index}`, format: 'png' })),
    renderer: {
      font: { drawGlyph() {} }, clear() { assert.fail('no full clear'); },
      ctx: { save() {}, restore() {}, fillRect: (...args) => draws.push(['rect', ...args]) },
      drawSpriteParts: () => draws.push(['sprite']), drawAnchored: () => draws.push(['icon']),
      drawRunText: text => draws.push(['text', text]),
      async loadImage(url) {
        const attempt = plans.length;
        if (url === 's/RMNO:0') {
          if (failAttempts.includes(attempt)) throw new Error('transient image failure');
          if (holdAttempts.includes(attempt)) await new Promise(resolve => releases.set(attempt, resolve));
        }
        return {};
      },
    },
    prepareAndPaintNetwork(...args) { plans.push(args[2]); return prepareAndPaintNetwork(...args); },
    createTerminalReceipt: value => value, pushTerminalReceipt: value => receipts.push(value),
    requestAnimationFrame() {}, appHidden: false, processNativeTitleContinue: () => false,
    lastTick: 50, TITLE_CADENCE_MS: 50, nextTickAnchor: (_before, now) => now,
    gameFrame: 10, titleMount: null, processNativeTitleDismiss() {},
    paintTitleMenuOverlay: async () => 'suspended', reportError: error => assert.fail(error.message),
  });
  const painter = hostFunctions(['paintRankingOverlay', 'loadMenuImagesBounded'], state).paintRankingOverlay;
  state.paintRankingOverlay = token => {
    const result = painter(token);
    pending.push(result);
    return result;
  };
  const functions = hostFunctions(['frameLoop', 'closeRankingOverlay'], state);
  return { ...host, pending, plans, draws, receipts, releases, refreshes: () => refreshes,
    ...functions, frameLoop(now) { clock = now; return functions.frameLoop(now); } };
}

function gameStartHost(storage = memoryStorage()) {
  const assetJson = name => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
  const manifest = assetJson('manifest');
  const imageDimensions = {};
  for (const record of manifest.records) {
    if (!record.name?.startsWith('mt/_IMG_M_')) continue;
    const image = manifest.images.find(image => image.id === record.imageIds[0]);
    if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  const noop = () => {};
  const state = {
    GAME_PACK: getGamePack(1), manifest, sprites: new Map(), maps: new Map(), bitmapFont: {},
    mapsJsonRaw: assetJson('maps'), spritesJsonRaw: assetJson('sprites'), imageDimensions,
    catalogs: {}, characterData: null, localStorage: storage, fingerprint: undefined,
    GameSession, loadGame, currentProfile: () => createProfile(), canStartNewCycle: () => false,
    gate: { issue: () => 1, isCurrent: () => true },
    terminalBlocksSessionReplacement: () => false, detachChoiceOwner: noop, hideFrameError: noop,
    portraits: { reset: noop }, placedSprites: { reset: noop },
    stopTimer: noop, destroyMinigame: noop, closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    destroyTerminalPresentations: noop, closeRankingOverlay: noop, closeExitOverlay: noop,
    minimapController: { forceClose: noop }, titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    syncChrome: noop, notify: noop, nativeUseDataForSession: () => [0, 0, 0],
    dialogueKeyOf: () => null, ensureTrack: noop, gameTouchClock: () => 123456,
    pauseWithBoundary: error => assert.fail(error.stack), INSPECT: false,
    nativeTitleContinueOwnsInput: () => false, titleCheckpoint: null, decideNoCheckpointContinue,
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    swapSession: session => { state.session = session; },
  };
  for (const field of ['request', 'quickSaveGen', 'quickSaveState', 'halt', 'lastSnap', 'lastMapId',
    'pageIndex', 'pagesCache', 'lastGeometry', 'pendingActions', 'menuRepaintWanted', 'gameFrame',
    'lastDialogueKey', 'lastPlacedMapId', 'revealShown', 'paused', 'terminalOccurrence',
    'playtimeMs', 'lastPlaytimeTick', 'armedUseSlot', 'armedCombineSlot', 'transferDraft',
    'useCursorArmed', 'lastPanelSig', 'session', 'lastTick', 'retainedNativePlaytimeAnchor',
    'timerRun', 'timerExpired']) state[field] = null;
  state.screen = 'title';
  state.playtimeMs = 98765;
  return { state, ...hostFunctions(['titleContinueFlow', 'enterGame', 'loadFromSlot'], state) };
}

test('S15-02: slower clears fill empty second and third ranks', () => {
  // Network_SortMyRank 0x5716c: only +0x1c tests -1 (0x57190);
  // +0x34/+0x4c use signed <= without empty-slot exceptions (0x571a0..0x571c8).
  const storage = memoryStorage();
  recordHappyEndClear(storage, 100000, pack1Rank);
  assert.deepEqual(recordHappyEndClear(storage, 120000, pack1Rank).records, [120, 100, 120, -1]);
  assert.deepEqual(recordHappyEndClear(storage, 100000, pack1Rank).records, [100, 100, 100, 120]);
  assert.deepEqual(recordHappyEndClear(storage, 130000, pack1Rank).records, [130, 100, 100, 120]);
  // The opt-in leaves other packs' existing insertion policy intact.
  assert.deepEqual(sortRank(sortRank(createRankData(), 100), 120).records, [120, 100, 120, -1]);
});

test('ROP1-B49: the clear recorder persists three progressively slower finishes', () => {
  // Network_SortMyRank 0x571a0..0x571c8 omits the -1 checks for lower slots.
  // The approved correction fills them through the production persistence path.
  const storage = memoryStorage();
  for (const seconds of [100, 120, 140]) recordHappyEndClear(storage, seconds * 1000, pack1Rank);
  assert.deepEqual(loadRank(storage).records, [140, 100, 120, 140]);
});

test('S15-04: a failed rank write still starts happy-end art and does not retry on reentry', async () => {
  // Network_WriteMyRank 0x57298..0x572b4 returns on -1; GameOver_load
  // 0x3e694..0x3e6e8 then loads both sprites and enters state 10 unconditionally.
  const localStorage = memoryStorage();
  let writes = 0;
  localStorage.setItem = () => { writes++; throw new Error('quota exhausted'); };
  const snap = { wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 }, mapId: 105 };
  const notices = [];
  let loads = 0;
  const state = {
    screen: 'game', session: { snapshot: () => snap }, halt: null, lastSnap: snap,
    terminalGo: null, terminalCredits: null, terminalOccurrence: 0, terminalSessionToken: {},
    request: {}, gate: { isCurrent: () => true }, GAME_PACK: { id: 1 },
    terminalNoteSessionRef() {}, destroyTerminalCredits() {},
    destroyTerminalGo() { state.terminalGo = null; },
    createNativeGameOver, sprites: new Map([['s/REC1', { parsed: { sequences: [null, { frameCount: 20 }] } }]]),
    retainedNativePlaytimePaused: false, recordHappyEndClear, localStorage,
    playtimeMs: 120000, PACK1_NATIVE_MAX_RANK_SECONDS,
    // ROP1-B66 (S18-02): ensureGameOverOwner samples the pack-1 playtime clock.
    gameTouchClock: () => 123456,
    notify: message => notices.push(message),
    resolveGameOverAssets: async () => { loads++; return { rec1: 'loaded' }; },
  };
  const { ensureGameOverOwner } = hostFunctions(['ensureGameOverOwner'], state);
  const owner = ensureGameOverOwner();
  assert.ok(owner.preflight instanceof Promise);
  assert.equal(await owner.preflight, 'ready');
  assert.equal(owner.ready, true);
  assert.equal(owner.happyEndClearRecorded, true);
  assert.equal(state.retainedNativePlaytimePaused, true);
  assert.equal(ensureGameOverOwner(), owner);
  assert.equal(writes, 1);
  assert.equal(loads, 1);
});

test('S15-05: options transactions retain the SMS byte in storage and the live profile', () => {
  // OptionMenu_SaveFile 0x5b0f8 reads the existing consent byte; 0x5b13c
  // writes it to ot+8 alongside the five options and three ending bytes.
  for (const consent of [1, 4, 255]) {
    const localStorage = memoryStorage();
    const saved = storeProfile(localStorage, createProfile({ didAgreeSmsCnt: consent }));
    const live = createProfile({ didAgreeSmsCnt: 0 });
    const state = {
      GAME_PACK: { id: 1 }, localStorage, storeProfile, profile: saved,
      session: { getProfile: () => live },
      currentProfileSafe: () => state.profile, liveVmEndingBytes: () => live.endings,
      unionEndingBytes: (...banks) => [0, 1, 2].map(i => banks.reduce((v, bank) => v | (bank?.[i] ?? 0), 0)),
      sanitizeOptionValues: values => [...values], applyOptionsLive() {}, notify() {},
    };
    const { commitOptionsTransaction } = hostFunctions(['commitOptionsTransaction'], state);
    for (const options of [[0, 1, 1, 4, 1], [5, 0, 0, 3, 0]]) {
      assert.deepEqual(commitOptionsTransaction(options, [1, 2, 4]), { ok: true });
      assert.equal(loadProfile(localStorage).didAgreeSmsCnt, consent);
      assert.equal(live.didAgreeSmsCnt, consent);
      assert.deepEqual(live.options, options);
    }
  }
});

test('Approved ROP1-B50 / ROP1-B78 (S15-06): checkpoint preview formats nonzero saved milliseconds', () => {
  // NewGameMenu_extern_init 0x5a584..0x5a5a8 zeros _chTime;
  // NewGameSub_LoadFile 0x59dcc..0x59de4 restores _lPlayTime without formatting it.
  // NewGameSub_Render 0x59b48..0x59b88 draws the still-empty buffer; the port formats saved milliseconds short enough to clear the route star.
  const storage = memoryStorage();
  storage.setItem('checkpoint', 'saved bytes');
  const envelope = { checkpoint: { route: 1, mapId: 105 }, playtimeMs: 123456789, mapTitle: '저장된 방' };
  const state = {
    RUN_SLOT: 'quick:0', slotKey: () => 'checkpoint', migrateLegacyRunSlots() {},
    peekSave: () => ({ ok: true, envelope }), mapTitleText: () => '시작의 방',
    GAME_PACK: { id: 1 },
  };
  const { chooseTitleCheckpoint, formatPlaytime } = hostFunctions(['formatPlaytime', 'chooseTitleCheckpoint'], state);
  const choice = chooseTitleCheckpoint(storage);
  assert.equal(formatPlaytime(123456789), '34:17');
  assert.deepEqual(choice.preview, { mapTitle: '저장된 방', playtime: '34:17', route: 1 });
  assert.equal(envelope.playtimeMs, 123456789);
  // Packs 2-6 keep their existing blank preview; this is a Pack1 title rule.
  const other = hostFunctions(['formatPlaytime', 'chooseTitleCheckpoint'], { ...state, GAME_PACK: { id: 2 } });
  assert.deepEqual(other.chooseTitleCheckpoint(storage).preview,
    { mapTitle: '저장된 방', playtime: '', route: 1 });
});

test('ROP1-B50: checkpoint selection and both confirmation renderers show saved time', () => {
  // NewGameSub_LoadFile 0x59dcc..0x59de4 reads time but NewGameSub_Render
  // 0x59b48..0x59b88 draws an empty buffer; the approved preview formats it.
  const storage = memoryStorage();
  storage.setItem('checkpoint', 'saved bytes');
  const state = {
    GAME_PACK: { id: 1 }, RUN_SLOT, slotKey: () => 'checkpoint', migrateLegacyRunSlots() {},
    peekSave: () => ({ envelope: { checkpoint: { route: 0, mapId: 105 }, playtimeMs: 3723456, mapTitle: '저장된 방' } }),
  };
  const { chooseTitleCheckpoint } = hostFunctions(['chooseTitleCheckpoint'], state);
  const checkpoint = chooseTitleCheckpoint(storage);
  assert.equal(checkpoint.preview.playtime, '1:02:03');
  for (const kind of ['fresh', 'continue']) {
    const menu = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: checkpoint.preview, createdAt: 0, now: () => 60000 });
    menu.pressKey('ok'); menu.pressKey('ok');
    if (kind === 'fresh') menu.pressKey('up');
    menu.pressKey('ok');
    assert.equal(menu.state.confirm.kind, kind);
    const plan = confirmationPlan(menu.state, networkSprites, { loadText: () => '', preview: menu.checkpointPreview });
    const op = plan.ops.find(op => op.textId === 'preview:time');
    assert.deepEqual([op.text, op.x, op.y, op.align, op.color], ['1:02:03', 174, 167, 'right', '#000000']);
  }
});

test('S15-08: explicit no-data Continue falls back on malformed or denied checkpoint reads', async () => {
  // NewGameSub_LoadFile 0x59d98..0x59da0 reports no preview on failed read;
  // GameData_LoadGame 0x3bd04..0x3bd08 -> 0x3be20..0x3be30 selects map 105.
  for (const denied of [false, true]) {
    const localStorage = memoryStorage();
    localStorage.setItem(slotKey(RUN_SLOT), '{broken');
    if (denied) localStorage.getItem = () => { throw new Error('read denied'); };
    const decision = decideNoCheckpointContinue(localStorage);
    assert.equal(decision.type, 'fallback-fresh');
    assert.ok(decision.reason);
    assert.equal(decideNoCheckpointContinue(localStorage, { nativeReadFailure: false }).type, 'reject');
    const routes = [];
    const state = {
      GAME_PACK: { id: 1 }, nativeTitleContinueOwnsInput: () => false,
      titleCheckpoint: null, localStorage, fingerprint: undefined, decideNoCheckpointContinue,
      enterGame: async route => routes.push(route), notify() {},
      buildTitleMenu: () => assert.fail('unreadable data must not loop back to the title'),
    };
    await hostFunctions(['titleContinueFlow'], state).titleContinueFlow();
    assert.deepEqual(routes, [0]);
  }
});

test('S15-09: profile read and default-write failures return the native RAM defaults', () => {
  // OptionMenu_ReadFile 0x5b418..0x5b41c -> 0x5b490 invokes
  // FirstSetting 0x5b370, whose tail SaveFile 0x5b3e0 does not gate startup.
  for (const raw of [undefined, '{broken']) {
    let writes = 0;
    const storage = memoryStorage();
    storage.getItem = () => { if (raw === undefined) throw new Error('read denied'); return raw; };
    storage.setItem = () => { writes++; throw new Error('write denied'); };
    assert.deepEqual(loadProfile(storage), createProfile());
    assert.equal(writes, 1, 'FirstSetting attempts to save defaults even when the write fails');
  }
});

test('S15-09: denied storage survives actual boot, splash handoff, title creation and no-data Continue', async () => {
  // OptionMenu_ReadFile 0x5b41c -> FirstSetting 0x5b370 returns despite
  // failed I/O; MainFrame_Initialize continues at 0x4e468. A failed
  // NewGameSub_LoadFile 0x59da0 leaves no preview, and GameData_LoadGame
  // 0x3be20..0x3be30 selects map 105 on explicit no-data Continue.
  const failures = [];
  const routes = [];
  const localStorage = memoryStorage();
  localStorage.getItem = () => { throw new Error('profile storage denied'); };
  localStorage.setItem = () => { throw new Error('profile storage denied'); };
  const state = {
    request: null, gate: { issue: () => 1, isCurrent: () => true },
    fetchJson: async () => ({ records: [], maps: [] }), isFontData: () => true,
    loadManifest: () => ({ imageById: new Map() }), location: { href: 'http://localhost/' },
    siteBaseFromUrl: () => '', preloadNativeEffectSounds() {},
    loadSprites: () => new Map(), loadMaps: () => new Map(), loadCatalogs: () => ({}),
    loadLinkedText: () => ({}), createBitmapFont: () => ({}), renderer: { setFont() {}, invalidate() {} },
    INITIAL_BG_RESOLUTION: {}, fingerprintOf: () => 'fingerprint', GAME_PACK: { id: 1 },
    localStorage, PROFILE_KEY, storeProfile, loadProfile, createStoredProfile: createProfile,
    migrateLegacyEndings() {},
    applyOptionsLive: options => assert.deepEqual(options, [5, 0, 0, 3, 0]),
    groupChildren: () => [], exactIconAdvances: () => [],
    requestAnimationFrame() {}, frameLoop() {},
    preflightStartupSplashArt: async () => ({}), preflightStartupTitleArt: async () => ({}),
    commitSplashPaint: () => 'painted', paintStartupLoader() {},
    createStartupSplash, splashReceiptCurrent, SPLASH_COUNTER_LIMIT,
    createNativeTitleMenu, migrateLegacyRunSlots, peekSave, RUN_SLOT, slotKey,
    gameTouchClock: () => 5000, syncChrome() {}, notify() {},
    closeTitleMenuSilent() { state.titleMenu = null; }, syncTitleLayer() {}, requestTitlePaint() {},
    nativeTitleContinueOwnsInput: () => false, decideNoCheckpointContinue,
    enterGame: async (...args) => routes.push(args),
    INSPECT: false, startBtn: { disabled: false },
    reportError: error => failures.push(error.message),
  };
  for (const field of ['manifest', 'sprites', 'maps', 'mapsJsonRaw', 'spritesJsonRaw', 'catalogs',
    'linkedText', 'catalogNames', 'characterData', 'bitmapFont', 'imageDimensions', 'fingerprint',
    'iconAdvances', 'iconItems', 'profile', 'splash', 'splashArt', 'splashTitleReady',
    'splashShownThisBoot', 'lastSplashTick', 'screen', 'titleFrame', 'gameFrame', 'lastTick',
    'lastPanelSig', 'titleCheckpoint', 'titleMenu', 'titleMountSig']) state[field] = null;
  const host = hostFunctions(['boot', 'currentProfile', 'currentProfileSafe', 'enterStartupSplash',
    'splashLive', 'handoffSplashToTitle', 'buildTitleMenu', 'formatPlaytime', 'chooseTitleCheckpoint', 'titleContinueFlow'], state);
  for (const denied of ['methods', 'getter']) {
    state.profile = null;
    if (denied === 'getter') {
      Object.defineProperty(state, 'localStorage', { get() { throw new Error('storage getter denied'); } });
    }
    await host.boot();
    assert.deepEqual(failures, [], denied);
    assert.equal(state.screen, 'splash');
    assert.deepEqual(state.profile, createProfile());
    assert.equal(state.startBtn.disabled, true, 'the real splash owns input until handoff');
    const splash = state.splash;
    assert.equal(splash.notePaintSuccess(0), true);
    for (let i = 0; i <= SPLASH_COUNTER_LIMIT; i++) splash.advance();
    assert.equal(splash.notePaintSuccess(SPLASH_COUNTER_LIMIT + 1), true);
    assert.equal(host.handoffSplashToTitle(1), true, denied);
    assert.equal(state.screen, 'title');
    assert.equal(state.splash, null);
    assert.equal(splash.retired, true);
    assert.ok(state.titleMenu, denied);
    assert.equal(state.titleCheckpoint, null);
    assert.equal(state.startBtn.disabled, false);
    await host.titleContinueFlow();
    assert.deepEqual(routes.at(-1), [0]);
  }
  assert.equal(routes.length, 2);
  for (const packId of [2, 3, 4, 5, 6]) {
    state.GAME_PACK = { id: packId };
    assert.throws(() => host.buildTitleMenu(), /storage getter denied/);
    await assert.rejects(host.titleContinueFlow(), /storage getter denied/);
  }
});

test('S15-10: effect-off gates menu and game effects', () => {
  // SM_SetPlayEff 0x5c280 only writes the byte (0x5c290).
  // PlayEffSound 0x5c6b0 -> PlayLoadedEffect 0x5c64c reaches MC_mdaPlay
  // at 0x5c69c without reading that byte.
  const calls = [];
  const declaration = appSource.match(/^export const SFX_GATED_BY_SFX_OPTION = ([^;]+);/m);
  assert.ok(declaration);
  const state = {
    SFX_GATED_BY_SFX_OPTION: new Function(`return ${declaration[1]}`)(),
    sfxEnabled: false, muted: false, gate: { isCurrent: () => true },
    sfxEntry: id => ({ src: `effect-${id}` }),
    audioOwner: { playSfx: src => calls.push(src) }, notify() {},
  };
  const host = hostFunctions(['previewMenuSound', 'playEffectSound'], state);
  host.previewMenuSound();
  host.playEffectSound(7, 1);
  assert.deepEqual(calls, []);
  assert.equal(state.sfxEnabled, false);
  state.muted = true;
  host.previewMenuSound();
  host.playEffectSound(7, 1);
  assert.equal(calls.length, 0);
});

test('ROP1-B51: applying the saved effect option gates real Pack1 playback only', () => {
  // SM_SetPlayEff 0x5c290 stores the option, but PlayLoadedEffect 0x5c64c
  // never reads it before MC_mdaPlay at 0x5c69c. The approved host honors it.
  const declaration = appSource.match(/^export const SFX_GATED_BY_SFX_OPTION = ([^;]+);/m);
  for (const packId of [1, 2, 3, 4, 5, 6]) {
    const storage = memoryStorage(), calls = [];
    storeProfile(storage, createProfile({ options: [5, 0, 1, 3, 0] }));
    const state = {
      GAME_PACK: { id: packId }, SFX_GATED_BY_SFX_OPTION: new Function(`return ${declaration[1]}`)(),
      muted: false, bgmEnabled: true, sfxEnabled: true, textRevealMode: 'basic', gameTickMs: 55,
      OPTION_FPS_PERIODS: [166, 100, 71, 55, 45], GAME_TICK_MS: 55,
      gate: { isCurrent: token => token === 1 }, sfxEntry: id => ({ src: `effect-${id}` }),
      audioOwner: { setVolume() {}, playSfx: src => calls.push(src) }, notify: assert.fail,
    };
    const host = hostFunctions(['applyOptionsLive', 'sanitizeOptionValues', 'setBgmEnabled', 'previewMenuSound', 'playEffectSound'], state);
    host.applyOptionsLive(loadProfile(storage).options);
    host.previewMenuSound(); host.playEffectSound(7, 1);
    assert.deepEqual(calls, packId === 1 ? [] : ['effect-4', 'effect-7'], `Pack${packId} effect-off`);
    calls.length = 0;
    host.applyOptionsLive([5, 0, 0, 3, 0]);
    host.previewMenuSound(); host.playEffectSound(7, 1); host.playEffectSound(8, 0);
    assert.deepEqual(calls, ['effect-4', 'effect-7'], 'enabling effects retains the request guard');
  }
});

test('S15-11: Pack1 keeps nonnegative elapsed time beyond the signed low word', () => {
  // Network_AfterHappyEnd 0x57400..0x57414: signed low32(ms) / 1000.
  // GameFrame_PlaytimeForRank 0x3c4c0 preserves negative seconds;
  // Network_WriteMyRank 0x57260..0x57274 sign-extends each record to s64.
  // Approved ROP1-B239 (S15-06): every value above the 359999 s record
  // ceiling saturates, so the large signed-word cases land on the cap.
  for (const [ms, seconds] of [
    [359998000, 359998], [359999000, 359999],
    [2147483647, PACK1_NATIVE_MAX_RANK_SECONDS], [2147483648, PACK1_NATIVE_MAX_RANK_SECONDS],
    [2147484000, PACK1_NATIVE_MAX_RANK_SECONDS],
    [4294967295, PACK1_NATIVE_MAX_RANK_SECONDS], [4294967296, PACK1_NATIVE_MAX_RANK_SECONDS],
    [4294968296, PACK1_NATIVE_MAX_RANK_SECONDS], [359999001000, PACK1_NATIVE_MAX_RANK_SECONDS],
    [-1000, 0], [Number.MAX_SAFE_INTEGER, PACK1_NATIVE_MAX_RANK_SECONDS],
  ]) {
    const storage = memoryStorage();
    const rank = recordHappyEndClear(storage, ms, pack1Rank);
    assert.deepEqual(rank.records, [seconds, seconds, -1, -1], `ms=${ms}`);
    assert.deepEqual(loadRank(storage).records, rank.records);
  }
  const mixed = memoryStorage();
  recordHappyEndClear(mixed, 100000, pack1Rank);
  assert.deepEqual(recordHappyEndClear(mixed, 2147484000, pack1Rank).records,
    [PACK1_NATIVE_MAX_RANK_SECONDS, 100, PACK1_NATIVE_MAX_RANK_SECONDS, -1]);
  assert.equal(recordHappyEndClear(memoryStorage(), 2147484000).records[0], MAX_RANK_SECONDS);
});

test('S15-11: large elapsed time survives storage, the real ranking host and text painting', () => {
  // Network_TimeToC 0x56c98..0x56db0 narrows components to signed 16-bit
  // and prints six signed decimal arguments using %d%d:%d%d:%d%d.
  // NetMenu_Render 0x59328..0x59354 sign-extends the latest s32 record.
  // Approved ROP1-B239 (S15-06): any record above 359999 s paints 99:59:59.
  const capRows = [['최고기록:99:59:59', 66, 159, 'left']];
  for (const [milliseconds, expected, expectedRows] of [
    [0, '00:00:00', [['최고기록:00:00:00', 66, 159, 'left']]],
    [59000, '00:00:59', [['최고기록:00:00:59', 66, 159, 'left']]],
    [60000, '00:01:00', [['최고기록:00:01:00', 66, 159, 'left']]],
    [2147483647, '99:59:59', capRows],
    [2147483648, '99:59:59', capRows],
    [2147484000, '99:59:59', capRows],
    [4294967295, '99:59:59', capRows],
    [4294967296, '99:59:59', capRows],
  ]) {
    const storage = memoryStorage();
    recordHappyEndClear(storage, milliseconds, pack1Rank);
    const host = rankingHost(storage);
    assert.equal(host.openRankingOverlay(), true);
    host.state.paintRankingOverlay(host.state.request);
    const controller = host.state.rankingOverlay.controller;
    controller.commitPaint(host.plans[0]);
    const plan = networkMenuPlan(controller.state, networkSprites, networkTexts);
    assert.equal(paintedRankingRecord(plan, expectedRows), `최고기록:${expected}`, `ms=${milliseconds}`);
  }
  const wideHours = createNativeNetworkMenu({ packId: 1, clearTime: 359999000 });
  assert.equal(paintedRankingRecord(networkMenuPlan(wideHours.state, networkSprites, networkTexts),
    capRows), '최고기록:99:59:59', 'Approved ROP1-B239 caps the record in its seconds unit');
  for (const packId of [2, 3, 4, 5, 6]) {
    const controller = createNativeNetworkMenu({ packId, clearTime: -2147483 });
    const plan = networkMenuPlan(controller.state, networkSprites, { ...networkTexts, gamePackId: packId });
    assert.equal(paintedRankingRecord(plan, [['최고기록:00:00:00', 120, 159, 'center']]), '최고기록:00:00:00');
  }
});

test('ROP1-B52: the production clear recorder and ranking renderer survive long runs', () => {
  // Network_AfterHappyEnd 0x57400..0x57414 loses the high word;
  // Network_TimeToC 0x56cc0..0x56d1c narrows components to signed16.
  // Approved ROP1-B239 (S15-06): the record is capped at 359999 s.
  const storage = memoryStorage();
  recordHappyEndClear(storage, 2147484000, pack1Rank);
  assert.equal(loadRank(storage).records[0], PACK1_NATIVE_MAX_RANK_SECONDS);
  const host = rankingHost(storage);
  host.openRankingOverlay();
  const controller = host.state.rankingOverlay.controller;
  controller.commitPaint(controller.paintIdentity());
  const plan = networkMenuPlan(controller.state, networkSprites, networkTexts);
  assert.equal(plan.ops.find(op => op.textId === 'net:best-record').text, '최고기록:99:59:59');
});

test('S15-14: ranking summary separates the actual best from the latest clear', () => {
  // NetMenu_Render 0x59320..0x59330 reads _cRankData+4 (latest),
  // then 0x59334..0x59354 prepends _T_N[9], the best-record label.
  const storage = memoryStorage();
  storeRank(storage, createRankData([120, 100, -1, -1], true));
  const host = rankingHost(storage);
  assert.equal(host.openRankingOverlay(), true);
  host.state.paintRankingOverlay(host.state.request);
  const controller = host.state.rankingOverlay.controller;
  controller.commitPaint(host.plans[0]);
  const plan = networkMenuPlan(controller.state, networkSprites, networkTexts);
  assert.equal(controller.state.clearTime, 100);
  assert.equal(plan.ops.find(op => op.textId === 'net:best-record').text, '최고기록:00:01:40');
  assert.equal(plan.ops.find(op => op.textId === 'net:recent-record').text, '최근기록:00:02:00');
  assert.deepEqual(loadRank(storage).records, [120, 100, -1, -1]);
  const other = rankingHost(storage, 2);
  assert.equal(other.openRankingOverlay(), true);
  assert.equal(other.state.rankingOverlay.controller.state.clearTime, 100);
});

test('S15-14: an existing invalid record stays empty on first entry and reentry', () => {
  // NetMenu_Render 0x588a8 calls Netwrok_IsRankFileExist 0x56b30,
  // then 0x59328 reads latest without a -1 sentinel check.
  // Network_TimeToC 0x56c98 renders -1 seconds as 00:00:0-1.
  const storage = memoryStorage();
  // A legacy file can still contain the old overflow sentinel after the correction.
  const rank = createRankData([-1, -1, -1, -1], true);
  storeRank(storage, rank);
  assert.equal(rank.isRankFileExist, true);
  assert.deepEqual(rank.records, [-1, -1, -1, -1]);
  const host = rankingHost(storage);
  for (let entry = 0; entry < 2; entry++) {
    assert.equal(host.openRankingOverlay(), true);
    host.state.paintRankingOverlay(host.state.request);
    const controller = host.state.rankingOverlay.controller;
    controller.commitPaint(host.plans.at(-1));
    assert.equal(controller.state.clearTime, null);
    assert.equal(paintedRankingRecord(networkMenuPlan(controller.state, networkSprites, networkTexts),
      [['최고기록:NOT CLEAR', 63, 159, 'left']]),
      '최고기록:NOT CLEAR');
    host.state.rankingOverlay = null;
  }
  const absent = rankingHost(memoryStorage());
  absent.openRankingOverlay();
  absent.state.paintRankingOverlay(absent.state.request);
  absent.state.rankingOverlay.controller.commitPaint(absent.plans[0]);
  assert.equal(paintedRankingRecord(networkMenuPlan(absent.state.rankingOverlay.controller.state,
    networkSprites, networkTexts), [['최고기록:NOT CLEAR', 63, 159, 'left']]), '최고기록:NOT CLEAR');
  for (const packId of [2, 3, 4, 5, 6]) {
    const other = rankingHost(storage, packId);
    other.openRankingOverlay();
    assert.equal(other.state.rankingOverlay.controller.state.clearTime, null);
    assert.equal(paintedRankingRecord(other.plans[0], [['최고기록:NOT CLEAR', 120, 159, 'center']]), '최고기록:NOT CLEAR');
  }
});

test('ROP1-B53: real ranking entry chooses the fastest valid time and renders recent separately', () => {
  // NetMenu_Render 0x59328 loads _cRankData+4 (latest), not best1 at +0x1c.
  // The approved host reads all valid saved candidates and labels recent separately.
  const storage = memoryStorage();
  storeRank(storage, createRankData([200, -2147483, 100, -1], true));
  const host = rankingHost(storage);
  for (let entry = 0; entry < 2; entry++) {
    host.openRankingOverlay();
    const controller = host.state.rankingOverlay.controller;
    controller.commitPaint(controller.paintIdentity());
    const plan = networkMenuPlan(controller.state, networkSprites, networkTexts);
    assert.equal(controller.state.clearTime, 100);
    assert.equal(plan.ops.find(op => op.textId === 'net:best-record').text, '최고기록:00:01:40');
    const recent = plan.ops.find(op => op.textId === 'net:recent-record');
    assert.deepEqual([recent.text, recent.x, recent.y, recent.width], ['최근기록:00:03:20', 120, 241, 224]);
    host.state.rankingOverlay = null;
  }
  const other = rankingHost(storage, 2);
  other.openRankingOverlay();
  assert.equal(other.state.rankingOverlay.controller.state.clearTime, -2147483);
  assert.equal(other.plans[0].ops.some(op => op.textId === 'net:recent-record'), false);
});

test('S15-V01: failed rank reads and failed corrupt-record repair still open an empty ranking', () => {
  // Network_ReadMyRank 0x572ec..0x57390 returns false and clears best slots
  // on read failure; RankMenuEnter 0x573a8..0x573cc still selects page 0.
  for (const denial of ['read', 'repair', 'getter']) {
    const storage = memoryStorage();
    storage.setItem(RANK_KEY, '{broken');
    let writes = 0;
    if (denial === 'read') storage.getItem = () => { throw new Error('rank read denied'); };
    storage.setItem = () => { writes++; throw new Error('rank write denied'); };
    const host = rankingHost(storage);
    if (denial === 'getter') {
      Object.defineProperty(host.state, 'localStorage', { get() { throw new Error('storage denied'); } });
    }
    assert.equal(host.openRankingOverlay(), true, denial);
    host.state.paintRankingOverlay(host.state.request);
    const controller = host.state.rankingOverlay.controller;
    controller.commitPaint(host.plans[0]);
    const plan = networkMenuPlan(controller.state, networkSprites, networkTexts);
    assert.equal(plan.ops.find(op => op.textId === 'net:best-record').text, '최고기록:NOT CLEAR');
    assert.ok(describeControls(controller.state).length > 0);
    if (denial === 'read') assert.equal(writes, 0, 'a denied read must not erase the unread record');
  }
});

test('S15-16: first ranking entry paints one local-read frame with the shipped local-read label', () => {
  // NetMenu_OnMsgOpen 0x5872c..0x58748 selects page 5 once. NetMenu_Render
  // 0x5935c reads rf, then 0x58bf4..0x58e18 draws loading text + eight
  // rectangles. Approved ROP1-B236 (S23-01): that one local-read frame draws
  // the shipped t/_T_N[8] "데이터 읽는 중" at (120,180) and no bar; page 0 is
  // drawn by the next Render. OnMsgOpen does not draw.
  const storage = memoryStorage();
  storeRank(storage, createRankData([120, 100, -1, -1], true));
  const host = rankingHost(storage);
  assert.equal(host.openRankingOverlay(), true);
  const controller = host.state.rankingOverlay.controller;
  assert.equal(controller.state.netState, 5);
  assert.deepEqual(describeControls(controller.state), []);
  assert.equal(controller.pressKey('ok').changed, false);
  assert.equal(controller.touch(120, 200).changed, false);
  assert.equal(host.plans.length, 0, 'NetMenu_OnMsgOpen0x586f8..0x58790 performs no Render');
  host.state.paintRankingOverlay(host.state.request);
  const first = host.plans[0];
  assert.equal(first.ops.find(op => op.textId === 'net:8').text, getNetworkText(8));
  assert.equal(first.ops.some(op => op.textId === 'net:5'), false);
  assert.deepEqual(first.ops.filter(op => op.op === 'fill-rect'), []);
  const fills = [];
  const runs = [];
  const ctx = { save() {}, restore() {}, fillRect: (...args) => fills.push(args) };
  paintNetworkPlan({ ctx, font: {}, clear: () => assert.fail('no full clear'),
    drawSpriteParts() {}, drawAnchored() {},
    drawRunText: (text, x, y, color, align) => runs.push([text, x, y, color, align]) },
  { rcno: [{}], rmmt: Array(10).fill({}), rmgm: [] }, first);
  assert.equal(fills.length, 0, 'the local read never draws the connection bar');
  assert.deepEqual(runs, [['데이터 읽는 중', 80, 180, '#4a4c47', 'left']]);
  controller.commitPaint({ ...first, revision: first.revision - 1 });
  assert.equal(controller.state.netState, 5, 'stale/failed paint cannot consume the only loading frame');
  controller.commitPaint(first);
  assert.equal(controller.state.netState, 0);
  assert.equal(host.state.nativeRankReadPending, false);
  assert.equal(networkMenuPlan(controller.state, networkSprites, networkTexts).ops
    .find(op => op.textId === 'net:best-record').text, '최고기록:00:01:40');
  controller.invalidate();
  host.state.rankingOverlay = null;
  assert.equal(host.openRankingOverlay(), true);
  assert.equal(host.state.rankingOverlay.controller.state.netState, 0, 'later entries skip the one-time local read page');
  const other = createNativeNetworkMenu({ packId: 2, readLocalRank: () => assert.fail('Pack2 must not use this phase') });
  assert.equal(other.state.netState, 0);
});

test('S15-16: accepted loading paint refreshes controls and schedules summary for the next title tick', async () => {
  // NetMenu_Render 0x5935c -> 0x58be8 completes the loading Render;
  // the page changed to 0 is only presented by the next Render.
  const host = rankingHost(memoryStorage());
  assert.equal(host.openRankingOverlay(), true);
  const state = host.state;
  let refreshes = 0;
  state.rankingOverlay.mount.refresh = () => refreshes++;
  const receipts = [];
  Object.assign(state, {
    gate: { isCurrent: () => true }, networkMenuPlan, getNetworkText, getRtcm,
    sprites: new Map([['s/RCNO', networkSprites.rcno]]), renderer: { font: { drawGlyph() {} } },
    prepareAndPaintNetwork: async () => 'painted',
    createTerminalReceipt: value => value, pushTerminalReceipt: value => receipts.push(value),
    requestAnimationFrame() {}, appHidden: false, processNativeTitleContinue: () => false,
    lastTick: 50, TITLE_CADENCE_MS: 50, nextTickAnchor: (_before, now) => now,
    // ROP1-B66 (S18-02): frameLoop's pack-1 pump samples gameTouchClock (100 here).
    gameTouchClock: () => 100,
    gameFrame: 10, titleMount: null, processNativeTitleDismiss() {},
    paintTitleMenuOverlay: () => assert.fail('ranking transition owns this title tick'),
    reportError: error => assert.fail(error.message),
  });
  const painter = hostFunctions(['paintRankingOverlay'], state).paintRankingOverlay;
  await painter(1);
  assert.equal(state.rankingOverlay.needsSummaryPaint, true);
  assert.equal(refreshes, 1);
  assert.equal(receipts[0].pending.netState, 5, 'receipt describes the visible loading frame');
  const pending = [];
  state.paintRankingOverlay = token => { const result = painter(token); pending.push(result); return result; };
  hostFunctions(['frameLoop'], state).frameLoop(100);
  assert.equal(pending.length, 1);
  await pending[0];
  assert.equal(state.rankingOverlay.needsSummaryPaint, false);
  assert.equal(receipts[1].pending.netState, 0);
});

test('S15-16: failed initial asset preflight retries on due ticks and paints loading before summary', async () => {
  // NetMenu_Render 0x5935c..0x59364 sets page 0 but branches to the
  // loading draw at 0x58be8; only the next Render paints the summary.
  // Async image failure must leave that initial Render pending.
  const host = rankingPaintHost({ failAttempts: [1], holdAttempts: [2] });
  host.openRankingOverlay();
  assert.equal(host.pending.length, 0, 'entry does not start image preflight or Render');
  // Approved ROP1-B133 (S21-V01): inherited menu deadline is 100; waits through 99 and admits at 100.
  host.frameLoop(99);
  assert.equal(host.plans.length, 0, 'now < deadline still waits');
  host.frameLoop(100);
  assert.equal(await host.pending[0], 'failed');
  const overlay = host.state.rankingOverlay;
  assert.equal(overlay.controller.state.netState, 5);
  assert.equal(host.state.nativeRankReadPending, true);
  assert.equal(host.draws.length, 0);
  assert.deepEqual(describeControls(overlay.controller.state), []);
  host.frameLoop(149);
  assert.equal(host.plans.length, 1, 'an early RAF does not retry');
  host.frameLoop(150);
  assert.equal(host.plans.length, 2, 'the next due tick retries the unpainted page 5');
  host.frameLoop(170);
  assert.equal(host.plans.length, 2, 'a pending image load is not started twice');
  host.releases.get(2)();
  assert.equal(await host.pending[1], 'painted');
  assert.equal(overlay.controller.state.netState, 0);
  assert.equal(host.state.nativeRankReadPending, false);
  assert.equal(overlay.needsSummaryPaint, true);
  assert.equal(host.refreshes(), 1);
  assert.equal(host.draws.filter(draw => draw[0] === 'rect').length, 0, 'Approved ROP1-B236 (S23-01): the local read draws no connection bar');
  assert.deepEqual(host.receipts.map(receipt => receipt.pending.netState), [5]);
  assert.ok(describeControls(overlay.controller.state).length > 0);
  host.frameLoop(199);
  assert.equal(overlay.needsSummaryPaint, true, 'summary paint waits for next deadline 200');
  host.frameLoop(200);
  assert.equal(await host.pending.at(-1), 'painted');
  assert.equal(overlay.needsSummaryPaint, false);
  assert.deepEqual(host.plans.map(plan => plan.netState), [5, 5, 0]);
  assert.deepEqual(host.receipts.map(receipt => receipt.pending.netState), [5, 0]);
  host.frameLoop(249);
  assert.equal(host.plans.length, 3, 'early RAF waits for next deadline 250');
  host.frameLoop(250);
  // NetMenu_Render0x5881c/0x589d8 continues consuming points every menu
  // callback after loading; the installed ranking owner keeps rendering.
  assert.equal(host.plans.length, 4, 'the next due tick renders the live ranking page');
  assert.equal(await host.pending.at(-1), 'painted');
  assert.deepEqual(host.plans.map(plan => plan.netState), [5, 5, 0, 0]);
  assert.equal(host.state.nativeRankReadPending, false, 'summary paints never repeat the initial rank read');
  assert.equal(host.draws.filter(draw => draw[0] === 'rect').length, 0, 'Approved ROP1-B236 (S23-01): only real connecting paints progress rectangles');
});

test('S15-16: late initial preflight cannot paint over a replacement, departed screen or new request', async () => {
  // NetMenu_Render 0x587e8 belongs to the currently installed menu;
  // delayed browser decoding must not revive a retired render owner.
  for (const change of ['replacement', 'screen', 'request']) {
    const host = rankingPaintHost({ holdAttempts: [1] });
    host.openRankingOverlay();
    assert.equal(host.pending.length, 0);
    // Approved ROP1-B133 (S21-V01): deadline is 100; waits through 99 and admits at 100.
    host.frameLoop(99);
    assert.equal(host.pending.length, 0);
    host.frameLoop(100);
    const oldOverlay = host.state.rankingOverlay;
    if (change === 'replacement') {
      host.closeRankingOverlay('test-reopen');
      host.openRankingOverlay();
      assert.equal(host.pending.length, 1, 'replacement also waits for its scheduled Render');
    } else if (change === 'screen') host.state.screen = 'game';
    else host.state.request = 2;
    const currentOverlay = host.state.rankingOverlay;
    const drawsBeforeRelease = host.draws.length;
    host.releases.get(1)();
    assert.equal(await host.pending[0], 'stale', change);
    assert.equal(host.draws.length, drawsBeforeRelease, `${change}: stale work paints nothing`);
    assert.equal(host.state.rankingOverlay, currentOverlay);
    assert.equal(oldOverlay.paintPending, false);
    assert.equal(oldOverlay.controller.state.netState, 5);
    if (change === 'replacement') {
      host.frameLoop(150);
      assert.equal(await host.pending[1], 'painted');
      assert.equal(host.state.rankingOverlay, currentOverlay);
      assert.equal(currentOverlay.controller.state.netState, 0);
    }
  }
});

test('S15-V02: no-checkpoint Continue resets both the run and prior process playtime', async () => {
  // NewGame_KeyPressed 0x5a394 chooses -2. LoadFrame_Process 0x4d79c
  // starts the anchor, 0x4d7b4 clears route, 0x4d85c attempts the load;
  // GameData_LoadGame 0x3be20..0x3be30 changes only the destination to 105.
  for (const corrupt of [false, true]) {
    const storage = memoryStorage();
    if (corrupt) storage.setItem(slotKey(RUN_SLOT), '{broken');
    const host = gameStartHost(storage);
    await host.titleContinueFlow();
    assert.equal(host.state.playtimeMs, 0);
    assert.equal(host.state.session.snapshot().wait, 'loader');
    host.state.session.tick();
    assert.equal(host.state.session.snapshot().mapId, 105);
    assert.equal(host.state.session.snapshot().clearCount, 0);
    assert.deepEqual(host.state.session.snapshot().inventory, []);
    await host.enterGame(0);
    assert.equal(host.state.playtimeMs, 0, 'a deliberate new game still resets time');
  }
});

test('S15-V02: the direct failed load keeps the previous progress and clock', () => {
  // GameData_LoadGame 0x3bd08 -> 0x3be20 leaves _lPlayTime untouched.
  const host = gameStartHost();
  host.loadFromSlot(RUN_SLOT);
  assert.equal(host.state.playtimeMs, 98765);
  assert.equal(host.state.session, null);
  assert.equal(host.state.screen, 'title');
});

test('ROP1-B56: saved Continue read failures preserve title and progress and allow retry', async () => {
  // NewGameSub_KeyPressed 0x5a268 reserves loader6 without reading again;
  // LoadFrame_Process 0x4d85c -> GameData_LoadGame 0x3bd08/0x3be20 starts map105.
  // Drive both host callbacks, including the deferred loader's actual storage read.
  for (const phase of ['confirm-read', 'deferred-read', 'loader-read']) {
    const storage = memoryStorage(), notices = [];
    storage.setItem(slotKey(RUN_SLOT), 'previewed-save-bytes');
    const state = gameStartHost(storage).state;
    const checkpoint = Object.freeze({ slot: RUN_SLOT, raw: 'previewed-save-bytes', preview: Object.freeze({ route: 1 }) });
    const previousMenu = {}, previousRun = { snapshot: () => ({ mapId: 19, clearCount: 1 }) };
    const previousTimer = { running: false, remainingMs: 4567 };
    Object.assign(state, {
      titleCheckpoint: checkpoint, titleMenu: previousMenu, session: previousRun, timerRun: previousTimer,
      pendingNativeTitleContinue: null, titlePaintBusy: false, paintOwner: { busy: () => false },
      renderer: { invalidate() {} }, refreshTitleMount() {}, notify: text => notices.push(text),
      lastTick: 50, TITLE_CADENCE_MS: 50, nextTickAnchor: (_last, now) => now,
      lastPlaytimeTick: 12345, decideCheckpointContinue,
      buildTitleMenu: () => assert.fail('read failure must retain the frozen confirmation'),
    });
    const host = hostFunctions(['titleContinueFlow', 'nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue',
      'processNativeTitleContinue', 'loadFromSlot'], state);
    const read = storage.getItem;
    const deny = () => { throw Error('read denied'); };
    if (phase === 'confirm-read') storage.getItem = deny;
    await host.titleContinueFlow();
    if (phase !== 'confirm-read') {
      assert.ok(state.pendingNativeTitleContinue);
      let allowedReads = phase === 'loader-read' ? 1 : 0;
      storage.getItem = key => allowedReads-- > 0 ? read(key) : deny();
      assert.equal(host.processNativeTitleContinue(100), true);
    }
    assert.equal(state.pendingNativeTitleContinue, null, phase);
    assert.equal(state.screen, 'title', phase);
    assert.equal(state.titleMenu, previousMenu);
    assert.equal(state.titleCheckpoint, checkpoint);
    assert.equal(state.session, previousRun);
    assert.equal(state.timerRun, previousTimer);
    assert.equal(state.playtimeMs, 98765);
    assert.equal(state.lastPlaytimeTick, 12345);
    assert.ok(notices.some(text => text.startsWith('불러오기 실패:')));
    storage.getItem = read;
    await host.titleContinueFlow();
    assert.ok(state.pendingNativeTitleContinue, 'retry can reserve the same frozen checkpoint again');
  }
});

test('ROP1-B55: confirmed no-data Continue discards abandoned playtime through the real host', async () => {
  // NewGame_KeyPressed 0x5a394 selects -2; GameData_LoadGame 0x3be20
  // sends it to map105 without the playtime store at 0x3be14.
  for (const mode of ['missing', 'corrupt', 'denied']) {
    const storage = memoryStorage();
    if (mode === 'corrupt') storage.setItem(slotKey(RUN_SLOT), '{broken');
    if (mode === 'denied') storage.getItem = () => { throw Error('storage denied'); };
    const host = gameStartHost(storage);
    await host.titleContinueFlow();
    assert.equal(host.state.playtimeMs, 0, mode);
    assert.equal(host.state.screen, 'game');
    host.state.session.tick();
    assert.equal(host.state.session.snapshot().mapId, 105);
    assert.equal(host.state.session.snapshot().clearCount, 0);
  }
});

test('S15-R4-01: returning from an unsaved second-cycle run retains the saved preview route', async () => {
  // Approved ROP1-B54 (S15-R4-01): keep the saved preview route independent.
  // NewGameSub_LoadInit 0x59e1c (0x59e3c-0x59e48): checks _isMustRead (0x77ef1). If 0, skips NewGameSub_LoadFile.
  // NewGameSub_LoadFile 0x59d64 (0x59d94): clears _isMustRead = 0; 0x59dc8 loads _cntClear (0x829c4).
  // NewGameSub_KeyPressed 0x59fac (0x5a238-0x5a248): selects _mapToLoad = -4 without setting _isMustRead.
  // LoadFrame_Process 0x4d6d4 (0x4d7c4-0x4d7dc): sets live _cntClear = 1 for map -4. Loader 5 calls NewGameSub_LoadInit.
  // NewGameSub_Render 0x598d0 (0x59b9c-0x59bac): tests live _cntClear == 1 to draw '*' at (115,167), RGB(247,180,119).
  const elfPath = new URL('../.analysis/rop4/native/libroomofprey1.arm32', import.meta.url);
  if (fs.existsSync(elfPath)) {
    const buf = fs.readFileSync(elfPath);
    assert.equal(buf.readUInt32LE(0x3bfb4), 0xeb008987); // bl UM_FileWrite
    assert.equal(buf.readUInt32LE(0x3bfc4), 0xe5c32000); // strb r2, [r3] (_isMustRead = 1, unconditionally set on save attempt)
    assert.equal(buf.readUInt32LE(0x59e3c), 0xe5d33000); // ldrb r3, [r3]
    assert.equal(buf.readUInt32LE(0x59e44), 0xe1530001); // cmp r3, r1 (cmp _isMustRead, 0)
    assert.equal(buf.readUInt32LE(0x59e48), 0x0a000003); // beq #0x59e5c (skip load)
    assert.equal(buf.readUInt32LE(0x59e4c), 0xebffffc4); // bl NewGameSub_LoadFile
    assert.equal(buf.readUInt32LE(0x59d94), 0xe5c34000); // strb r4, [r3] (_isMustRead = 0)
    assert.equal(buf.readUInt32LE(0x59dc8), 0xe5c32000); // strb r2, [r3] (_cntClear = saved route)
    assert.equal(buf.readUInt32LE(0x4d76c), 0xeb0031aa); // bl NewGameSub_LoadInit
    assert.equal(buf.readUInt32LE(0x4d7dc), 0xe5c21000); // strb r1, [r2] (_cntClear = 1)
    assert.equal(buf.readUInt32LE(0x59ba8), 0xe15c0007); // cmp ip, r7 (_cntClear == 1)
    assert.equal(buf.readUInt32LE(0x59bac), 0x0a000053); // beq draw_star
  }

  const storage = memoryStorage();
  storage.setItem(slotKey(RUN_SLOT), 'first-cycle-raw-bytes');
  let currentEnvelope = {
    checkpoint: { route: 0, mapId: 105 }, playtimeMs: 5000, mapTitle: '1층 복도', savedAt: '2026-10-25T00:00:00.000Z',
  };

  const noop = () => {};
  const fakeSession = (route) => {
    let clearCount = route;
    return {
      snapshot: () => ({ mapId: 105, clearCount, wait: null, inventory: [] }),
      startNewGame: ({ route: r } = {}) => { if (r !== undefined) clearCount = r; },
      gamePack: { id: 1 },
    };
  };

  const state = {
    GAME_PACK: getGamePack(1), manifest: { records: [], images: [] }, sprites: new Map(), maps: new Map(), bitmapFont: {},
    mapsJsonRaw: { records: [] }, spritesJsonRaw: { records: [] }, imageDimensions: {},
    catalogs: {}, linkedText: {}, characterData: null, localStorage: storage, fingerprint: undefined,
    GameSession: function MockGameSession() {
      let clearCount = 0;
      let pendingLoader = null;
      return {
        snapshot: () => ({ mapId: 105, clearCount, pendingLoader, wait: 'loader', inventory: [] }),
        startNewGame: ({ route: r, deferLoader } = {}) => {
          if (deferLoader) {
            pendingLoader = { route: r ?? 0, mapId: 105 };
          } else if (r !== undefined) {
            clearCount = r;
          }
        },
        gamePack: { id: 1 },
      };
    },
    loadGame: () => ({ session: fakeSession(0), timerRemainingMs: 0, playtimeMs: 5000, fallback: false }),
    currentProfile: () => createProfile(), currentProfileSafe: () => createProfile(),
    canStartNewCycle: () => true,
    gate: { issue: () => 1, isCurrent: () => true },
    terminalBlocksSessionReplacement: () => false, detachChoiceOwner: noop, hideFrameError: noop,
    portraits: { reset: noop }, placedSprites: { reset: noop }, paintOwner: { reset: noop },
    stopTimer: noop, destroyMinigame: noop, closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    destroyTerminalPresentations: noop, closeRankingOverlay: noop, closeExitOverlay: noop,
    minimapController: { forceClose: noop, isOpen: () => false }, titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {}, nextBtn: {},
    syncChrome: noop, notify: noop, nativeUseDataForSession: () => [0, 0, 0],
    dialogueKeyOf: () => null, ensureTrack: noop, gameTouchClock: () => 123456,
    pauseWithBoundary: error => assert.fail(error.stack), INSPECT: false,
    nativeTitleContinueOwnsInput: () => false, decideCheckpointContinue, decideNoCheckpointContinue,
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    canSaveAt: () => ({ ok: true }), pauseTimer: noop, resumeTimer: noop, timerRemainingMs: () => 60000,
    saveGame: noop,
    swapSession: session => { state.session = session; },
    createNativeTitleMenu,
    refreshTitleMount: noop, syncTitleLayer: noop, requestTitlePaint: noop,
    drawTitle: async () => {}, reportError: noop, syncTitleDestinationMusic: noop,
    renderer: { invalidate: noop },
    retainedNativePlaytimeAnchor: null, retainedNativePlaytimePaused: false,
    titlePreviewCacheDirty: true, titlePreviewCache: null, retainedLiveRoute: 0,
    titleCheckpoint: null, titleMenu: null, titleMountSig: null, lastPanelSig: null,
    liveEl: { textContent: '' }, mg: null,
    RUN_SLOT, QUICK_SLOT, slotKey, migrateLegacyRunSlots() {},
    peekSave: () => ({ ok: true, envelope: currentEnvelope }),
    mapTitleText: () => currentEnvelope.mapTitle,
  };
  for (const field of ['request', 'quickSaveGen', 'quickSaveState', 'halt', 'lastSnap', 'lastMapId',
    'pageIndex', 'pagesCache', 'lastGeometry', 'pendingActions', 'menuRepaintWanted', 'gameFrame',
    'lastDialogueKey', 'lastPlacedMapId', 'revealShown', 'paused', 'terminalOccurrence',
    'playtimeMs', 'lastPlaytimeTick', 'armedUseSlot', 'armedCombineSlot', 'transferDraft',
    'useCursorArmed', 'session', 'lastTick', 'timerRun', 'timerExpired',
    'pendingNativeTitleDismiss', 'pendingNativeTitleContinue', 'pendingFreshCommit', 'deletedCheckpointPreview',
    'titleMount']) state[field] = null;
  state.screen = 'title';

  const host = hostFunctions([
    'buildTitleMenu', 'formatPlaytime', 'chooseTitleCheckpoint', 'enterGame', 'backToTitle',
    'titleContinueFlow', 'loadFromSlot', 'reserveNativeTitleContinue', 'saveToSlot',
  ], state);

  // 1. Initial build: reads 1st-cycle checkpoint, route is 0, cache is clean
  host.buildTitleMenu();
  assert.equal(state.titlePreviewCacheDirty, false);
  assert.ok(state.titlePreviewCache);
  assert.equal(state.titleCheckpoint.preview.route, 0, '1st cycle checkpoint has no star');
  assert.equal(state.retainedLiveRoute, 0);

  // 2. Start 2nd-cycle run: route 1
  await host.enterGame(1);
  assert.equal(state.retainedLiveRoute, 1);
  assert.equal(state.titlePreviewCacheDirty, false, 'cache remains clean without a save');

  // 3. Return to title without saving: the saved preview stays on route 0.
  host.backToTitle({ mainMenu: true });
  assert.equal(state.screen, 'title');
  assert.equal(state.titlePreviewCacheDirty, false, 'cache is still clean');
  assert.equal(state.titleCheckpoint.preview.route, 0, 'preview route comes from the saved first-cycle checkpoint');
  assert.equal(state.titleCheckpoint.preview.mapTitle, '1층 복도', 'preserves the 1st cycle mapTitle');

  // 4. Continue from title: loads 1st-cycle checkpoint from storage
  await host.loadFromSlot(state.titleCheckpoint.slot);
  assert.equal(state.session.snapshot().clearCount, 0, 'checkpoint route used for loading is route 0');
  assert.equal(state.retainedLiveRoute, 0);

  // 5. Return to title after 1st cycle run without saving: star is cleared
  host.backToTitle({ mainMenu: true });
  assert.equal(state.titleCheckpoint.preview.route, 0, 'star cleared after 1st cycle run');

  // 6. In-game save dirties the cache:
  await host.enterGame(1);
  assert.equal(state.retainedLiveRoute, 1);
  currentEnvelope = {
    checkpoint: { route: 1, mapId: 105 }, playtimeMs: 7000, mapTitle: '2층 복도', savedAt: '2026-10-25T01:00:00.000Z',
  };
  storage.setItem(slotKey(RUN_SLOT), 'second-cycle-saved-bytes');
  host.saveToSlot('slot:0');
  assert.equal(state.titlePreviewCacheDirty, true, 'saving dirties the preview cache');

  host.backToTitle({ mainMenu: true });
  assert.equal(state.titleCheckpoint.preview.route, 1, 're-read checkpoint reflects persisted route 1');
  assert.equal(state.titleCheckpoint.preview.mapTitle, '2층 복도', 're-read checkpoint reflects updated mapTitle');
  assert.equal(state.titleCheckpoint.raw, 'second-cycle-saved-bytes');
  assert.equal(state.titlePreviewCacheDirty, false, 'cache is clean after re-reading');
});

test('ROP1-B54: the real title builder preserves the cached checkpoint route during an unsaved cycle', () => {
  // NewGameSub_LoadInit 0x59e3c..0x59e48 skips rereading a clean cache,
  // while NewGameSub_Render 0x59b9c..0x59bac consults live _cntClear.
  const saved = Object.freeze({ slot: RUN_SLOT, raw: 'first-cycle-save', preview: Object.freeze({
    mapTitle: '1층 복도', playtime: '00:00:05', route: 0,
  }) });
  const state = {
    GAME_PACK: { id: 1 }, catalogs: {}, linkedText: {}, retainedLiveRoute: 1,
    titlePreviewCacheDirty: false, titlePreviewCache: saved, titleCheckpoint: null,
    titleMenu: null, titleMountSig: null, lastPanelSig: null, request: 1,
    closeTitleMenuSilent() {}, currentProfileSafe: () => createProfile(), createNativeTitleMenu,
    syncChrome() {}, syncTitleLayer() {}, requestTitlePaint() {}, notify: assert.fail,
  };
  const host = hostFunctions(['buildTitleMenu'], state);
  assert.equal(host.buildTitleMenu(), true);
  assert.equal(state.titleCheckpoint.preview.route, 0);
  assert.equal(state.titleMenu.checkpointPreview.route, 0);
  assert.equal(state.retainedLiveRoute, 1, 'the ongoing cycle is independent of the saved preview');
  assert.equal(state.titleCheckpoint.raw, 'first-cycle-save');
});

test('S15-R4-01: failed quick or notebook save unconditionally invalidates preview cache (GameData_SaveGame 0x3bfc4)', async () => {
  // GameData_SaveGame 0x3be64:
  // 0x3bfb4: bl UM_FileWrite
  // 0x3bfbc: mov r2, #1
  // 0x3bfc4: strb r2, [r3] (_isMustRead = 1, unconditionally set even on -1106/-2/-1 I/O errors)
  // NewGameSub_LoadInit 0x59e3c-0x59e4c: tests _isMustRead; if dirty (1), calls NewGameSub_LoadFile 0x59d64.
  // When save fails, storage retains route 0; returning to title rereads route 0 and shows 0 stars.
  const elfPath = new URL('../.analysis/rop4/native/libroomofprey1.arm32', import.meta.url);
  if (fs.existsSync(elfPath)) {
    const buf = fs.readFileSync(elfPath);
    assert.equal(buf.readUInt32LE(0x3bfb4), 0xeb008987); // bl UM_FileWrite
    assert.equal(buf.readUInt32LE(0x3bfc4), 0xe5c32000); // strb r2, [r3] (_isMustRead = 1)
    assert.equal(buf.readUInt32LE(0x59e3c), 0xe5d33000); // ldrb r3, [r3]
    assert.equal(buf.readUInt32LE(0x59e44), 0xe1530001); // cmp r3, r1
    assert.equal(buf.readUInt32LE(0x59e48), 0x0a000003); // beq #0x59e5c
    assert.equal(buf.readUInt32LE(0x59e4c), 0xebffffc4); // bl NewGameSub_LoadFile
    assert.equal(buf.readUInt32LE(0x59d94), 0xe5c34000); // strb r4, [r3] (_isMustRead = 0)
  }

  const assetJson = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
  const manifest = assetJson('manifest');
  const imageDimensions = {};
  for (const record of manifest.records) {
    if (!record.name?.startsWith('mt/_IMG_M_')) continue;
    const image = manifest.images.find((img) => img.id === record.imageIds[0]);
    if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  const mapsJsonRaw = assetJson('maps');
  const spritesJsonRaw = assetJson('sprites');

  function driveToIdle(session, maxSteps = 1000) {
    for (let i = 0; i < maxSteps; i += 1) {
      const snap = session.snapshot();
      if (isRoomIdle(snap)) return session;
      if (snap.wait === 'dialogue') session.advanceDialogue();
      else if (snap.wait === 'popup') session.dismissPopup();
      else if (snap.wait === 'animation' || snap.wait === 'title' || snap.wait === 'image') { session.didRender(); session.tick(); }
      else session.tick();
    }
    return session;
  }

  const rcnoSprites = { rcno: { parsed: { sequences: Array.from({ length: 3 }, () => ({
    frameCount: 1, frames: [{ directions: Array.from({ length: 4 }, () => ({ parts: [{ image: 0, x: 0, y: 0, flags: 0 }] })) }],
  })) } } };

  function countStars(menu) {
    assert.ok(menu);
    menu.completeTitleDismiss();
    menu.pressKey('ok');
    menu.pressKey('up');
    menu.pressKey('ok');
    assert.equal(menu.state.view, 'confirm');
    const plan = confirmationPlan(menu.state, rcnoSprites, { loadText: () => '', preview: menu.checkpointPreview });
    return plan.ops.filter((op) => op.textId === 'preview:route-star').length;
  }

  const noop = () => {};
  const storage = memoryStorage();

  const state = {
    ...quick,
    GAME_PACK: getGamePack(1), manifest, sprites: new Map(), maps: new Map(), bitmapFont: {},
    mapsJsonRaw, spritesJsonRaw, imageDimensions,
    catalogs: {}, linkedText: {}, characterData: null, localStorage: storage, fingerprint: undefined,
    GameSession, loadGame, saveGame, peekSave,
    currentProfile: () => createProfile(), currentProfileSafe: () => createProfile(),
    canStartNewCycle: () => true,
    gate: { issue: () => 1, isCurrent: () => true },
    terminalBlocksSessionReplacement: () => false, detachChoiceOwner: noop, hideFrameError: noop,
    portraits: { reset: noop }, placedSprites: { reset: noop }, paintOwner: { reset: noop, busy: () => false },
    stopTimer: noop, destroyMinigame: noop, closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    destroyTerminalPresentations: noop, closeRankingOverlay: noop, closeExitOverlay: noop,
    minimapController: { forceClose: noop, isOpen: () => false },
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {}, nextBtn: {},
    syncChrome: noop, notify: noop, nativeUseDataForSession: () => [0, 0, 0],
    dialogueKeyOf: () => null, ensureTrack: noop, gameTouchClock: () => 123456,
    pauseWithBoundary: (error) => assert.fail(error.stack), INSPECT: false,
    nativeTitleContinueOwnsInput: () => false, decideCheckpointContinue, decideNoCheckpointContinue,
    quickSaveOwnsInput: () => false, nativeMenu: createNativeMenu(),
    canSaveAt: () => ({ ok: true }), pauseTimer: noop, resumeTimer: noop, timerRemainingMs: () => 60000,
    swapSession: (session) => { state.session = session; },
    createNativeTitleMenu,
    refreshTitleMount: noop, syncTitleLayer: noop, requestTitlePaint: noop,
    drawTitle: async () => {}, reportError: noop, syncTitleDestinationMusic: noop,
    renderer: { invalidate: noop },
    retainedNativePlaytimeAnchor: null, retainedNativePlaytimePaused: false,
    titlePreviewCacheDirty: true, titlePreviewCache: null, retainedLiveRoute: 0,
    titleCheckpoint: null, titleMenu: null, titleMountSig: null, lastPanelSig: null,
    liveEl: { textContent: '' }, mg: null,
    RUN_SLOT, QUICK_SLOT, slotKey, migrateLegacyRunSlots() {},
    mapTitleText: () => '1층 복도',
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    menuUiText: (_id, fallback) => fallback,
    requestMenuPaint: noop,
    showFrameError: noop,
    canvas: { setAttribute: noop },
    pendingNativeMenuOpen: false,
    ensureQuickSaveCommit: async () => true,
    requestQuickSavePaint: noop,
    stampQuickSavePaint: noop,
    currentNativeCursorOwner: () => ({ input: { key: null, queueKey: (k) => { state.queuedNativeKey = k; return true; } } }),
    renderGame: noop,
  };

  for (const field of ['request', 'quickSaveGen', 'quickSaveState', 'halt', 'lastSnap', 'lastMapId',
    'pageIndex', 'pagesCache', 'lastGeometry', 'pendingActions', 'menuRepaintWanted', 'gameFrame',
    'lastDialogueKey', 'lastPlacedMapId', 'revealShown', 'paused', 'terminalOccurrence',
    'playtimeMs', 'lastPlaytimeTick', 'armedUseSlot', 'armedCombineSlot', 'transferDraft',
    'useCursorArmed', 'session', 'lastTick', 'timerRun', 'timerExpired',
    'pendingNativeTitleDismiss', 'pendingNativeTitleContinue', 'pendingFreshCommit', 'deletedCheckpointPreview',
    'titleMount', 'secondary', 'pendingNativeQuitSave', 'quitSaveGen', 'quickSavePaint']) state[field] = null;

  state.screen = 'title';
  state.request = 1;
  // Production always owns a live timerRun record (`stopTimer` installs a
  // zeroed one); the pack-1 Quit save reads its `minutes` limit.
  state.timerRun = { running: false, minutes: 0, remainingMs: 0 };
  state.quickSaveGen = 1;
  state.quickSavePaint = { gen: 1, seq: 0, phase: 0 };

  const host = hostFunctions([
    'buildTitleMenu', 'formatPlaytime', 'chooseTitleCheckpoint', 'enterGame', 'backToTitle',
    'titleContinueFlow', 'loadFromSlot', 'reserveNativeTitleContinue', 'saveToSlot',
    'quitMenuSave', 'processNativeQuitSaveRender', 'processQuickSaveRender', 'failQuickSave', 'quickSaveIsCurrent',
    'requestQuickSave',
  ], state);

  // Seed initial route 0 checkpoint using real GameSession and real saveGame:
  const initSession = new GameSession({ mapsJson: mapsJsonRaw, spritesJson: spritesJsonRaw, imageDimensions, clearCount: 0 });
  initSession.startNewGame({ route: 0 });
  driveToIdle(initSession);
  saveGame(storage, QUICK_SLOT, initSession, {
    timerRemainingMs: 60000,
    playtimeMs: 5000,
    mapTitle: '1층 복도',
  });

  // 1. Initial title build: cache route 0 checkpoint, 0 stars in confirmationPlan
  host.buildTitleMenu();
  assert.equal(state.titlePreviewCacheDirty, false);
  assert.equal(state.titleCheckpoint.preview.route, 0);
  assert.equal(countStars(state.titleMenu), 0, 'route 0 has 0 stars');

  // Configure storage writes to fail (simulating disk/quota error):
  let failStorage = true;
  const origSetItem = storage.setItem;
  storage.setItem = (k, v) => {
    if (failStorage) throw new Error('storage write failed');
    return origSetItem.call(storage, k, v);
  };

  // 2. Failed QuickSave:
  await host.enterGame(1);
  driveToIdle(state.session);
  assert.equal(state.retainedLiveRoute, 1);
  assert.equal(state.titlePreviewCacheDirty, false);

  state.quickSaveState = {
    nativePack1: true,
    gen: state.quickSaveGen,
    session: state.session,
    token: state.request,
    timer: state.timerRun,
    mapId: state.session.snapshot().mapId,
    remainingMs: 60000,
    playtimeMs: 1000,
    openedAt: Date.now(),
    startSeq: 0,
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };
  state.quickSavePaint = {
    gen: state.quickSaveGen,
    seq: 1,
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };

  const qsOk = host.processQuickSaveRender(state.request);
  assert.equal(qsOk, false, 'quicksave fails on storage error');
  assert.equal(state.titlePreviewCacheDirty, true, 'failed quicksave dirties preview cache (GameData_SaveGame 0x3bfc4)');

  // Return to title after failed quicksave: re-reads persisted route 0 checkpoint
  host.backToTitle({ mainMenu: true });
  assert.equal(state.screen, 'title');
  assert.equal(state.titlePreviewCacheDirty, false, 'cache re-read from storage is clean');
  assert.equal(state.titleCheckpoint.preview.route, 0, 'persisted route 0 re-read');
  assert.equal(countStars(state.titleMenu), 0, 'starCount is 0 after failed quicksave');

  // 3. Failed Notebook (QuitMenu) save:
  await host.enterGame(1);
  driveToIdle(state.session);
  assert.equal(state.retainedLiveRoute, 1);
  assert.equal(state.titlePreviewCacheDirty, false);

  state.nativeMenu.open(4);
  state.secondary = { kind: 'quit', owner: {} };
  state.quitSaveGen = 1;
  const quitSavePromise = host.quitMenuSave();
  assert.equal(state.pendingNativeQuitSave.phase, 3);
  host.processNativeQuitSaveRender(state.request); // phase 3 -> 2
  assert.equal(state.pendingNativeQuitSave.phase, 2);
  const live = state.nativeMenu.snapshot();
  state.menuPaintIdentity = { epoch: live.epoch, rev: live.rev, seq: state.menuPaintIdentity.seq + 1 };
  await quitSavePromise;
  host.processNativeQuitSaveRender(state.request); // phase 2 -> 1, calls commit() which throws in saveGame
  state.nativeMenu.close();

  assert.equal(state.titlePreviewCacheDirty, true, 'failed notebook save dirties preview cache (GameData_SaveGame 0x3bfc4)');

  // Return to title after failed notebook save:
  host.backToTitle({ mainMenu: true });
  assert.equal(state.titlePreviewCacheDirty, false, 'cache re-read from storage is clean');
  assert.equal(state.titleCheckpoint.preview.route, 0, 'persisted route 0 re-read');
  assert.equal(countStars(state.titleMenu), 0, 'starCount is 0 after failed notebook save');

  // 4. Failed manual saveToSlot:
  await host.enterGame(1);
  driveToIdle(state.session);
  assert.equal(state.retainedLiveRoute, 1);
  assert.equal(state.titlePreviewCacheDirty, false);

  host.saveToSlot('manual:0');
  assert.equal(state.titlePreviewCacheDirty, true, 'failed saveToSlot dirties preview cache (GameData_SaveGame 0x3bfc4)');

  host.backToTitle({ mainMenu: true });
  assert.equal(state.titlePreviewCacheDirty, false);
  assert.equal(state.titleCheckpoint.preview.route, 0);
  assert.equal(countStars(state.titleMenu), 0, 'starCount is 0 after failed saveToSlot');

  // 5. Pre-write guard rejection does NOT dirty the preview cache:
  await host.enterGame(1);
  driveToIdle(state.session);
  assert.equal(state.retainedLiveRoute, 1);
  assert.equal(state.titlePreviewCacheDirty, false);

  state.quickSaveState = {
    nativePack1: true,
    gen: state.quickSaveGen,
    session: state.session,
    token: state.request,
    timer: state.timerRun,
    mapId: state.session.snapshot().mapId,
    remainingMs: 60000,
    playtimeMs: 1000,
    openedAt: Date.now() - 3000,
    startSeq: 1,
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };
  state.quickSavePaint = {
    gen: state.quickSaveGen,
    seq: 0, // composition failed/not ready
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };

  const prewriteOk = host.processQuickSaveRender(state.request);
  assert.equal(prewriteOk, false, 'composition timeout rejects before write');
  assert.equal(state.titlePreviewCacheDirty, false, 'pre-write guard does not dirty the cache');

  host.backToTitle({ mainMenu: true });
  assert.equal(state.titlePreviewCacheDirty, false);
  assert.equal(countStars(state.titleMenu), 0, 'the saved first-cycle preview has no star even when no save was attempted');

  // 6. Pack 1 requestQuickSave returns early at line 5789 and delegates to processQuickSaveRender:
  await host.enterGame(1);
  driveToIdle(state.session);
  state.titlePreviewCacheDirty = false;
  state.quickSaveState = null;
  state.pendingNativeQuickSave = null;
  state.queuedNativeKey = null;

  await host.requestQuickSave();
  assert.equal(state.quickSaveState, null, 'Pack 1 returns early before non-Pack1 quickSaveState');
  assert.equal(state.queuedNativeKey?.nativeKey, 48, 'Pack 1 queues native key 48 (0)');
  assert.notEqual(state.pendingNativeQuickSave, null, 'Pack 1 sets pendingNativeQuickSave');

  // And processQuickSaveRender unconditionally invalidates preview cache on storage write failure (GameData_SaveGame 0x3bfc4):
  failStorage = true;
  state.quickSaveState = {
    nativePack1: true,
    gen: state.quickSaveGen,
    session: state.session,
    token: state.request,
    timer: state.timerRun,
    mapId: state.session.snapshot().mapId,
    remainingMs: 60000,
    playtimeMs: 1000,
    openedAt: Date.now(),
    startSeq: 0,
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };
  state.quickSavePaint = {
    gen: state.quickSaveGen,
    seq: 1,
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };
  const qsFail = host.processQuickSaveRender(state.request);
  assert.equal(qsFail, false);
  assert.equal(state.titlePreviewCacheDirty, true, 'processQuickSaveRender invalidates preview cache on failure');

  // 7. Non-Pack1 fallback in requestQuickSave retains success-only cache invalidation (S15-UNREL):
  const p2Session = new GameSession({ mapsJson: mapsJsonRaw, spritesJson: spritesJsonRaw, imageDimensions, clearCount: 0 });
  p2Session.startNewGame({ route: 0 });
  driveToIdle(p2Session);
  p2Session.gamePack = { id: 2 };

  state.session = p2Session;
  state.titlePreviewCacheDirty = false;
  state.titlePreviewCache = { preview: { route: 0 } };
  state.quickSaveState = null;
  state.quickSavePaint = { gen: state.quickSaveGen, seq: 0, phase: 0 };
  state.halt = false;
  state.paused = false;
  state.screen = 'game';
  state.gate = { isCurrent: () => true };
  state.ensureQuickSaveCommit = async () => true;

  // On failed saveGame, non-Pack1 fallback does NOT invalidate preview cache:
  failStorage = true;
  await host.requestQuickSave();
  assert.equal(state.titlePreviewCacheDirty, false, 'non-Pack1 fallback does not invalidate preview cache on failed saveGame');
  assert.notEqual(state.titlePreviewCache, null, 'titlePreviewCache is retained on failed write');

  // On successful saveGame, non-Pack1 fallback DOES invalidate preview cache:
  failStorage = false;
  state.quickSaveState = null;
  state.quickSavePaint = { gen: state.quickSaveGen, seq: 0, phase: 0 };
  await host.requestQuickSave();
  assert.equal(state.titlePreviewCacheDirty, true, 'non-Pack1 fallback invalidates preview cache on successful saveGame');
  assert.equal(state.titlePreviewCache, null, 'titlePreviewCache is cleared on successful write');
});
