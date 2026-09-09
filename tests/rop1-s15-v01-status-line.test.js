/**
 * S15-V01 (round 28): pack-1 saves announce exactly the popup text the frame
 * shows, and a successful Continue / failed profile / rank write emit no
 * status-line sentence.
 *
 * Native (GameData_SaveGame 0x3be64 single file 'xk'; QuitMenu_ProcessSave
 * 0x5b8d4 -> setPopupMsg(0, 0x1e, 0x50) at 0x5b910..0x5b91c; LoadFrame_Process
 * 0x4d774 loader 6 -> GameData_LoadGame -> onMsgLoadMap; setSwitchEndOn
 * 0x3c020 -> OptionMenu_SaveFile 0x5b0bc; Network_WriteMyRank 0x57238): the
 * only player-visible output of a save is the RTGM30 '저장완료' popup, a
 * successful load shows and emits nothing, and failed profile/rank writes are
 * ignored silently. The port's notify() writes the 1-px clipped #status
 * aria-live line, so it must carry exactly '저장완료' after a save and nothing
 * new after a Continue or a failed profile/rank write. Packs 2-6 keep their
 * previous status sentences (controls below).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { saveGame, loadGame, fingerprintOf } from '../src/storage/saves.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { hostContext, hostFunctions, settle } from './helpers/s07-host.js';

function extracted(names) {
  return hostFunctions(names);
}
function noop() {}

// ---------------------------------------------------------------- quick save
function quickSaveFixture() {
  const notices = [];
  const writes = [];
  const session = { gamePack: { id: 1 }, snapshot: () => ({ mapId: 105 }), nativeCursorInput: null };
  const timerRun = { running: false, minutes: 0, remainingMs: 0 };
  const state = {
    Date,
    session,
    GAME_PACK: { id: 1 },
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    request: 1,
    gate: { isCurrent: (token) => token === 1 },
    timerRun,
    quickSaveGen: 1,
    quickSaveState: null,
    quickSavePaint: { gen: 1, seq: 1, phase: 2 },
    QUICK_SLOT: 'quick:0',
    QUICKSAVE_DONE_TEXT_ID: 30,
    QUICKSAVE_PHASE_SAVING_OPEN: 3,
    QUICKSAVE_PHASE_SAVING_WRITE: 2,
    QUICKSAVE_PHASE_DONE: 1,
    localStorage: { setItem() {} },
    fingerprint: 's15-v01',
    playtimeMs: 1000,
    lastPanelSig: null,
    titlePreviewCacheDirty: false,
    titlePreviewCache: null,
    canvas: { setAttribute: noop },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    saveGame: (_storage, slot, owner, options) => { writes.push({ slot, options }); return {}; },
    mapTitleText: () => '5층 시작의 관',
    menuUiText: (_id, fallback) => fallback,
    notify: (message) => notices.push(String(message)),
    showFrameError: noop,
    syncChrome: noop,
  };
  const c = hostContext(['processQuickSaveRender', 'quickSaveIsCurrent', 'failQuickSave'], state);
  c.quickSaveState = {
    nativePack1: true,
    gen: 1,
    session,
    token: 1,
    timer: timerRun,
    mapId: 105,
    remainingMs: 60000,
    playtimeMs: 1000,
    openedAt: Date.now(),
    startSeq: 0,
    phase: 2,
  };
  return { c, notices, writes };
}

test('S15-V01: a pack-1 quick save writes once with no slot key and announces only on presentation', () => {
  // S06-01 (r35 S07 round 3) retarget: QuikSave_Render 0x5b934 publishes
  // RTGM30 only when the DONE frame is successfully presented (after
  // renderer.present()), so processQuickSaveRender (the write) announces
  // nothing. The exact '저장완료' mirror (no slot) is pinned on the
  // presentation path in rop1-quicksave-process-render.test.js.
  const { c, notices, writes } = quickSaveFixture();
  assert.equal(c.processQuickSaveRender(1), true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].slot, 'quick:0');
  assert.equal(c.quickSaveState.phase, 1);
  assert.deepEqual(notices, []);
});

// ------------------------------------------------------------- Quit-tab save
function quitSaveFixture() {
  const menu = createNativeMenu();
  menu.open(4);
  const notices = [];
  const writes = [];
  const owner = { id: 'quit-owner' };
  const session = { gamePack: { id: 1 }, snapshot: () => ({ mapId: 0 }) };
  const state = {
    Date,
    GAME_PACK: { id: 1 },
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    request: 1,
    session,
    secondary: { kind: 'quit', owner, leaf: null },
    nativeMenu: menu,
    gate: { isCurrent: (token) => token === 1 },
    QUICK_SLOT: 'quick:0',
    localStorage: { setItem() {} },
    fingerprint: 's15-v01',
    playtimeMs: 1000,
    timerRun: { minutes: 0, running: false, remainingMs: 0 },
    timerRemainingMs: () => 0,
    pauseTimer: noop,
    canSaveAt: () => ({ ok: true }),
    mapTitleText: () => '5층 시작의 관',
    menuUiText: (_id, fallback) => fallback,
    saveGame: (_storage, slot, _session, options) => { writes.push({ slot, options }); },
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    frameErrorRetryMode: 'reload',
    quitSaveGen: 0,
    pendingNativeQuitSave: null,
    lastPanelSig: null,
    titlePreviewCacheDirty: false,
    titlePreviewCache: null,
    syncChrome: noop,
    requestMenuPaint: noop,
    notify: (message) => notices.push(String(message)),
    requestQuickSave: noop,
    renderGame: noop,
    paintOwner: { busy: () => false },
  };
  const c = hostContext(['quitMenuSave', 'processNativeQuitSaveRender'], state);
  return { c, menu, notices, writes };
}

async function driveQuitSave(c) {
  await c.quitMenuSave();
  const owner = c.pendingNativeQuitSave;
  assert.ok(owner, 'a quitting save owner is staged');
  c.menuPaintIdentity = { epoch: owner.epoch, rev: owner.rev, seq: owner.startSeq + 1 };
  assert.equal(c.processNativeQuitSaveRender(1), true);
  c.menuPaintIdentity = { epoch: owner.epoch, rev: owner.rev, seq: c.menuPaintIdentity.seq + 1 };
  assert.equal(c.processNativeQuitSaveRender(1), true);
}

test('S15-V01: a pack-1 Quit-tab save announces exactly 저장 완료 in #status (no slot key)', async () => {
  const { c, menu, notices, writes } = quitSaveFixture();
  await driveQuitSave(c);
  assert.equal(writes.length, 1);
  // Approved ROP1-B381 (S08-02) retarget: the fixture's menuUiText echoes the
  // (now spaced) production fallback, so the mirror publishes 저장 완료.
  assert.equal(menu.snapshot().notice, '저장 완료');
  assert.deepEqual(notices, ['저장 완료']);
});

// --------------------------------------------------------------- Continue load
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const fingerprint = fingerprintOf(manifest);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((item) => item.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

const profile = { version: 1, options: [0, 1, 1, 4, 1], endings: [2, 128, 192] };
const characterData = { profileOfRow: () => 1, profileName: () => 'fixture profile' };
const deps = { mapsJson, spritesJson, imageDimensions, profile, characterData };

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`fixture halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return;
    if (steps++ > maxSteps) throw new Error('fixture: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`fixture: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

async function continueFixture() {
  const original = new GameSession(deps);
  original.startNewGame();
  driveIdle(original);
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
  saveGame(storage, 'manual:0', original, {
    fingerprint, timerRemainingMs: 123456, playtimeMs: 7890, mapTitle: 'fixture title',
  });
  const events = [];
  const messages = [];
  const ctx = {
    Date: { now: () => 100000 },
    GameSession,
    trackNativeNotebookColor,
    screen: 'title',
    session: original,
    GAME_PACK: { id: 1 },
    retainedNativeUseData: [-1, -1, -1],
    request: 7,
    generation: 7,
    halt: null,
    paused: false,
    mg: null,
    INSPECT: true,
    localStorage: storage,
    mapsJsonRaw: mapsJson,
    spritesJsonRaw: spritesJson,
    imageDimensions,
    characterData,
    fingerprint,
    playtimeMs: 4500,
    lastPlaytimeTick: 42,
    lastTick: 31,
    timerRun: { running: true, endsAt: 1230000, remainingMs: 654321, minutes: 10 },
    timerExpired: false,
    titleBtn: { hidden: true },
    startBtn: { hidden: false },
    newcycleBtn: { hidden: false },
    pauseBtn: { hidden: true },
    lastSnap: original.snapshot(),
    lastMapId: 0,
    lastDialogueKey: 'old',
    pageIndex: 5,
    pagesCache: { key: 'old', pages: [] },
    revealShown: 8,
    gameFrame: 2,
    lastPlacedMapId: 0,
    armedUseSlot: 3,
    armedCombineSlot: 4,
    transferDraft: { slot: 3 },
    useCursorArmed: true,
    lastGeometry: { old: true },
    lastPanelSig: 'old',
    pendingActions: ['old'],
    playingBgmKey: 'old',
    bgmPlayOk: true,
    portraits: { reset: () => events.push('portraits-reset') },
    placedSprites: { reset: () => events.push('placed-reset') },
    paintOwner: { reset: () => events.push('paint-reset') },
    audioOwner: { resetSession: () => events.push('audio-reset') },
    minimapController: { forceClose: () => events.push('minimap-close') },
    quickSaveOwnsInput: () => false,
    quickSaveGen: 0,
    quickSaveState: null,
    destroyTerminalPresentations: () => {},
    closeRankingOverlay: () => {},
    closeExitOverlay: () => {},
    terminalOccurrence: 0,
    nativeMenu: { isOpen: () => false },
    menuRepaintWanted: null,
    dialogueKeyOf: () => 'restored',
    trackKeyFor: () => 'fixture-bgm',
    ensureTrack: (_, token) => events.push({ audioToken: token }),
    syncChrome: () => events.push('sync'),
    buildInspector: () => events.push('inspect'),
    notify: (message) => messages.push(String(message)),
    currentProfile: () => profile,
    terminalBlocksSessionReplacement: () => false,
    stopTimer: () => {},
    renderGame: noop,
    gameStep: () => undefined,
    hideFrameError: noop,
    frameErrorRetryMode: 'reload',
  };
  ctx.gate = { issue: () => { events.push('generation'); ctx.generation += 1; return ctx.generation; },
    isCurrent: (token) => token === ctx.generation };
  ctx.destroyMinigame = () => { events.push('destroy-mini'); ctx.mg = null; };
  ctx.closeNativeMenuSilent = () => { events.push('close-menu'); };
  ctx.closeTitleMenuSilent = () => { events.push('close-title'); };
  ctx.loadGame = (...args) => { events.push('validate-load'); return loadGame(...args); };
  const functions = extracted(['loadFromSlot', 'swapSession', 'enterGameChrome', 'nativeUseDataForSession', 'gameTouchClock']);
  vm.createContext(ctx);
  vm.runInContext(functions, ctx);
  vm.runInContext("loadFromSlot('manual:0')", ctx);
  await settle();
  return { ctx, messages, original };
}

test('S15-V01: a successful pack-1 Continue leaves #status unchanged (no narration)', async () => {
  const { ctx, messages, original } = await continueFixture();
  assert.notEqual(ctx.session, original, 'session must commit');
  assert.ok(!messages.some((item) => item.startsWith('불러오기 완료')), 'no success narration on Continue');
  assert.ok(!messages.some((item) => item.startsWith('체크포인트를 불러옵니다')), 'no checkpoint narration on Continue');
});

// ------------------------------------------------- profileSave / checkpointLoad
function effectsFixture(packId) {
  const notices = [];
  const session = { gamePack: { id: packId }, exportProfile: () => ({ endings: [] }) };
  const ctx = {
    gate: { isCurrent: () => true },
    session,
    request: 1,
    notify: (message) => notices.push(String(message)),
    ensureTrack: noop,
    playEffectSound: noop,
    startTimer: noop,
    stopTimer: noop,
    profile: null,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    mergeProfile: (value) => value,
    loadProfile: () => ({ version: 1, options: [], endings: [] }),
    storeProfile: () => { throw new Error('storage denied (fixture)'); },
    mapTitleText: () => null,
    lastPanelSig: null,
    lastSnap: null,
    terminalNoteSessionRef: noop,
  };
  vm.createContext(ctx);
  vm.runInContext(extracted(['processEffects']), ctx);
  return { ctx, notices };
}

test('S15-V01: a checkpointLoad effect leaves #status unchanged for pack 1; other packs keep the narration', () => {
  const pack1 = effectsFixture(1);
  pack1.ctx.processEffects([{ type: 'checkpointLoad' }], 1);
  assert.deepEqual(pack1.notices, []);
  const pack2 = effectsFixture(2);
  pack2.ctx.processEffects([{ type: 'checkpointLoad' }], 1);
  assert.deepEqual(pack2.notices, ['체크포인트를 불러옵니다…']);
});

test('S15-V01: a failed pack-1 profile write leaves #status unchanged; other packs keep the notice', () => {
  const warnings = [];
  const pack1 = effectsFixture(1);
  pack1.ctx.console = { warn: (message) => warnings.push(String(message)) };
  pack1.ctx.processEffects([{ type: 'profileSave' }], 1);
  assert.deepEqual(pack1.notices, []);
  const pack2 = effectsFixture(2);
  pack2.ctx.processEffects([{ type: 'profileSave' }], 1);
  assert.deepEqual(pack2.notices, ['프로필 저장 실패: storage denied (fixture)']);
});

// ----------------------------------------------------------------- rank write
test('S15-V01: a failed happy-end rank write leaves #status unchanged', () => {
  const notices = [];
  const warnings = [];
  const session = { gamePack: { id: 1 } };
  const owner = {
    sessionRef: session, kind: 2, mapId: 105, occurrenceBound: 0,
    loaderInitialized: false, happyEndClearRecorded: false,
  };
  const ctx = {
    Date: { now: () => 100000 },
    console: { warn: (message) => warnings.push(String(message)) },
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    halt: null,
    lastSnap: { wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 }, mapId: 105 },
    terminalGo: owner,
    terminalCredits: null,
    terminalOccurrence: 0,
    terminalNoteSessionRef: noop,
    destroyTerminalCredits: noop,
    destroyTerminalGo: noop,
    localStorage: {},
    recordHappyEndClear: () => { throw new Error('storage denied (fixture)'); },
    PACK1_NATIVE_MAX_RANK_SECONDS: 359999,
    playtimeMs: 1234,
    lastPlaytimeTick: 100000,
    retainedNativePlaytimePaused: true,
    gameTouchClock: () => 100000,
    notify: (message) => notices.push(String(message)),
  };
  vm.createContext(ctx);
  vm.runInContext(extracted(['ensureGameOverOwner']), ctx);
  const result = vm.runInContext('ensureGameOverOwner()', ctx);
  assert.equal(result, owner);
  assert.deepEqual(notices, []);
  assert.equal(warnings.length, 1, 'the error goes to the developer console only');
});
