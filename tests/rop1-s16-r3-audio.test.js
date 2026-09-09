import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createOptionsMenu, optionsKey } from '../src/ui/native-secondary-menu.js';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { createNativeCredits } from '../src/ui/native-credits.js';
import { creditsPlan } from '../src/render/native-credits.js';
import { loadLinkedText, getLinkedText } from '../src/resources/linked-text.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { describeExitPanel, mountNativeExitAdapter } from '../src/ui/native-network-menu.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node);
function actual(name) {
  const node = nodes.find(node => node?.id?.name === name
    || node?.declarations?.some(decl => decl.id?.name === name));
  assert.ok(node, `production declaration ${name}`);
  return source.slice(node.start, node.end);
}
const settle = async () => { for (let n = 0; n < 16; n++) await Promise.resolve(); };

function fixture(pack = 1, readyState = 4) {
  const players = [], trace = [], listeners = new Map();
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', request: 1, session: { wait: null },
    gate: { isCurrent: token => token === c.request },
    muted: false, bgmEnabled: true, sfxEnabled: true, playingBgmKey: null, bgmPlayOk: true,
    manifest: {}, mg: null, rankingOverlay: null, titleMenu: null, secondary: null,
    lastSnap: { bgm: { id: 2, enabled: 1 } },
    bgmAudio: (_manifest, id) => ({ src: `bg-${id}.ogg` }),
    sfxEntry: id => ({ src: `eff-${id}.ogg` }),
    commitOptionsTransaction: () => ({ ok: true }),
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    notify(message) { throw new Error(message); }, toggleFullscreen: noop,
    document: { addEventListener: (name, fn) => listeners.set(name, fn) },
    window: { matchMedia: () => ({ matches: false }), addEventListener: noop },
  });
  vm.runInContext([
    'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard',
    'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
    'installFirstGestureHooks', 'ensureTrack', 'desiredTrackKey', 'trackKeyFor',
    'titleTrackKeyForView', 'pack1MinigameTrackKey', 'volumeLevelFromPercent',
    'runOptionIntents', 'runSecondaryEffect', 'previewMenuSound',
  ].map(actual).join('\n'), c);
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: pack === 1, createPlayer(src) {
    const player = { src, originalSrc: src, readyState, paused: true, removed: false, currentTime: 0,
      play() { this.paused = false; trace.push(['play', src]); return Promise.resolve(); },
      pause() { this.paused = true; trace.push(['pause', src]); },
      removeAttribute() { this.src = ''; this.removed = true; trace.push(['free', src]); },
      load: noop,
    };
    players.push(player); return player;
  } });
  return { c, players, trace, listeners, run: code => vm.runInContext(code, c) };
}

// OptionMenu_keyLR 0x5b008..0x5b024 toggles row0; KeyPressed 0x5b34c
// then plays EFF04. DEX AudioBridge.playSound code_item0x3c480 units14..18
// overwrites SoundClip.streamId; applySoundVolume0x3c1d4 units21..29
// updates only that ID, leaving the older overlapping copy audible.
test('ROP1-B60 three LEFT options inputs update every overlapping stream', async () => {
  const h = fixture();
  let state = createOptionsMenu({ phase: 'nogame', options: [5, 0, 0, 3, 0], endings: [0, 0, 0] });
  h.c.secondary = { kind: 'options', phase: 'nogame', leaf: state };
  const gains = [], volumes = [];
  // EFF04 lasts 0.441s: all three ordinary presses within 200ms overlap.
  for (const time of [0, 0.1, 0.2]) {
    for (const player of h.players) if (!player.paused) player.currentTime = time;
    const out = optionsKey(state, -3);
    state = out.state; h.c.secondary.leaf = state;
    h.c.runSecondaryEffect(out.effect);
    await settle();
    volumes.push(state.values[0]);
    gains.push(h.players.filter(player => !player.paused).map(player => player.volume));
  }
  assert.deepEqual(volumes, [0, 5, 0]);
  assert.deepEqual(gains, [[0], [1, 1], [0, 0, 0]]);
  assert.equal(h.c.audioOwner.snapshot().volume, 0);
  assert.equal(h.c.audioOwner.snapshot().liveSfx, 3);
});

const readAsset = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
const linkedText = loadLinkedText(readAsset('linked-text'));
function installLifecycle(h) {
  const start = source.indexOf('  let bgmHiddenLive = false;');
  const end = source.indexOf("  document.addEventListener('visibilitychange'", start);
  assert.ok(start > 0 && end > start);
  h.run('{' + source.slice(start, end)
    + '\nglobalThis.hideAudio = onAppHidden; globalThis.showAudio = onAppVisible; }');
}

async function gameFixture(kind = 'credits', pack = 1) {
  const h = fixture(pack), { c, trace } = h, noop = () => {};
  let clock = 1000, finishPaint;
  const model = new GameSession({ mapsJson: readAsset('maps'), spritesJson: readAsset('sprites') });
  if (kind === 'credits') {
    // The ending has already selected BG07 when it reserves credits.
    model.game.bgmId = 7; model.game.selectedBgm = 7; model.game.bgmEnabled = 1;
    model.fireYieldAction({ op: 18, id: 2 }); model.resolveGameOver(); model.tick();
    assert.equal(model.wait, 'credits');
  } else {
    model.loadMap(105);
    for (let n = 0; model.wait !== 'loader'; n++) {
      assert.ok(n < 1000, 'shipped opening reserves loader7');
      if (model.wait === 'dialogue') model.advanceDialogue();
      else if (model.wait === 'popup') model.dismissPopup();
      else { model.tick(); model.didRender(); }
      model.drainEffects();
    }
    assert.equal(model.pendingLoader.kind, 7);
    assert.equal(model.pendingLoader.targetMapId, 106);
  }
  model.drainEffects();
  if (pack !== 1) model.gamePack = { ...model.gamePack, id: pack };
  Object.assign(c, {
    session: model, lastSnap: model.snapshot(), appHidden: false, paused: false, halt: false,
    Date: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame: noop,
    gameFrame: 20, gameTickMs: 55, MENU_CADENCE_MS: 50, lastTick: 1000, lastMenuTick: 1000,
    lastPlaytimeTick: 1000, playtimeMs: 0, retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
    pack1HostBoundary: null, pauseTimerForAppHide: noop, resumeTimerAfterAppShow: noop,
    processNativeTitleReturn: () => false, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, quickSaveState: null,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    pendingNativeQuickSave: null, pendingQuickSaveIsCurrent: () => false,
    pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    timerRun: { running: false, remainingMs: 0, minutes: 0 },
    consumeNativeChoicePoint: noop, tickTimer: noop, isRoomIdle,
    lastMapId: 106, lastPlacedMapId: 105, lastDialogueKey: null, dialogueKeyOf: () => null,
    portraits: { reset: noop }, placedSprites: { reset: noop }, syncPlacedBank: noop,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    pendingScriptBgm: null, timerExpired: false, pageIndex: 0, revealShown: 0,
    terminalGo: null, terminalCredits: null, terminalOccurrence: 0, terminalSessionToken: 0,
    terminalSessionRef: null, terminalInternalCompleting: false,
    renderer: { font: { drawGlyph: noop } }, linkedText, getLinkedText, createNativeCredits, creditsPlan,
    paintCreditsPlan: noop, createTerminalReceipt: value => value, pushTerminalReceipt: noop,
    stageAndCommitTerminalPlan(_renderer, _assets, _plan, _paint, current) {
      assert.equal(current(), true);
      trace.push(['render', 'credits']);
      if (c.paintStatus === 'painted') trace.push(['flush', 'credits']);
      return c.paintStatus;
    }, paintStatus: 'painted',
    renderGame() {
      trace.push(['render', model.mapId]);
      return new Promise(resolve => { finishPaint = status => {
        if (status === 'painted') trace.push(['flush', model.mapId]);
        resolve(status);
      }; });
    },
    syncChrome: noop, notify: noop, INSPECT: false,
    pauseWithBoundary(error) { throw error; }, reportError(error) { throw error; },
  });
  h.run(['createPaintOwner', 'frameLoop', 'onAppHidden', 'onAppVisible', 'serviceNativeMapBgm',
    'gameStep', 'processEffects', 'nativeMapBgmKey', 'terminalNoteSessionRef',
    'destroyTerminalGo', 'destroyTerminalCredits', 'ensureCreditsOwner', 'stepCreditsOwner',
    'retryCreditsOwner', 'drainCreditsCompletion', 'nextTickAnchor'].map(actual).join('\n'));
  c.paintOwner = c.createPaintOwner();
  installLifecycle(h);
  const key = kind === 'credits' ? 'bgm:7' : `bgm:${model.snapshot().bgm.id}`;
  if (kind !== 'credits' && pack === 1) c.audioOwner.markRoomTransition({ nativePack1: true, key });
  c.ensureTrack(key, 1, { nativeMapLoad: kind !== 'credits' });
  await settle();
  if (kind === 'credits') assert.ok(c.ensureCreditsOwner().ready);
  trace.length = 0;
  const tick = model.tick.bind(model);
  model.tick = (...args) => { trace.push(['process', model.mapId]); return tick(...args); };
  return { ...h, model,
    hide() { c.hideAudio(); c.onAppHidden(); },
    show(time = 2000) { clock = time; c.showAudio(); c.onAppVisible(); },
    async frame(time) { clock = time; c.frameLoop(time); await settle(); },
    async finish(status = 'painted') { assert.ok(finishPaint); finishPaint(status); await settle(); },
  };
}
const plays = h => h.trace.filter(row => row[0] === 'play');
function flushedBeforePlay(h) {
  const flush = h.trace.findIndex(row => row[0] === 'flush');
  assert.ok(flush >= 0 && h.trace.findIndex(row => row[0] === 'play') > flush, JSON.stringify(h.trace));
}

// GameOver_SetElementFunc(1) 0x3e5e8..0x3e614 installs MainFrame_Null
// for Show/Hide. MainFrame_ShowNotify 0x4e234..0x4e280 tail-calls ResumeSound 0x5c3c8.
// Under Approved ROP1-B95, the retained BG07 player resumes inside Show, before Render/flush.
test('S16-R3-02 credits Show and gesture wait for the first resumed credits flush', async () => {
  const h = await gameFixture();
  h.hide(); h.show(); await settle();
  assert.equal(plays(h).length, 1, 'MainFrame_ShowNotify resumes BG07 in Show');
  h.listeners.get('pointerup')({ isTrusted: true }); await settle();
  assert.equal(plays(h).length, 1, 'gesture coalesces with already resumed player');
  await h.frame(2020); assert.equal(plays(h).length, 1);
  await h.frame(2030);
  const flush = h.trace.findIndex(row => row[0] === 'flush');
  const play = h.trace.findIndex(row => row[0] === 'play');
  assert.ok(flush >= 0 && play >= 0 && play < flush, 'resumed play in Show precedes credits flush');
  assert.equal(plays(h).length, 1);
  await h.frame(2080); assert.equal(plays(h).length, 1);
});

test('S16-R3-02 failed credits paint retains the hold until its successful retry', async () => {
  const h = await gameFixture();
  h.hide(); h.show(); h.c.paintStatus = 'failed';
  await settle();
  assert.equal(plays(h).length, 1, 'MainFrame_ShowNotify resumes BG07 in Show');
  await h.frame(2030);
  assert.equal(plays(h).length, 1);
  // Approved ROP1-B111 (S18-02): second frame on 55 ms period waits until deadline (2030 + 55 = 2085).
  h.c.paintStatus = 'painted'; await h.frame(2085);
  assert.equal(plays(h).length, 1);
});

test('S16-R3-02 credits Null Show/checker cannot reserve an already freed clip', async () => {
  // res_freeBGMSound0x5c62c frees _pBgmClip and leaves currentIndex255;
  // CheckAndPlayBGM0x5ca68..0x5ca78 returns without a new reservation.
  const h = await gameFixture();
  h.c.audioOwner.stopBgm(); h.trace.length = 0;
  h.hide(); h.show(); await h.frame(2030); await h.frame(2080);
  assert.equal(plays(h).length, 0);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
});

// LoadFrame_SetElementFunc0x4d518..0x4d528 installs Null notifications.
// MainFrame_ShowNotify 0x4e280 tail-calls ResumeSound 0x5c3c8 synchronously.
// Next timerCB 0x56894 runs LoadFrame_Process to load/select destination audio.
test('S16-R3-02 a resumed shipped map105 loader runs Process before any music play', async () => {
  const h = await gameFixture('loader');
  const outgoing = h.players.at(-1);
  h.hide(); h.show(); await settle();
  assert.equal(plays(h).length, 1, 'resumes outgoing clip in Show');
  h.c.ensureTrack(h.c.desiredTrackKey(), 1, { retry: true });
  assert.equal(plays(h).length, 1, 'retry must not replay the outgoing clip');
  await h.frame(2030);
  assert.equal(h.model.mapId, 106);
  assert.equal(outgoing.removed, false, 'same-index map105->106 keeps the live BG07 clip (ROP1-B245)');
  assert.equal(h.players.at(-1), outgoing);
  const process = h.trace.findIndex(row => row[0] === 'process');
  assert.ok(process >= 0);
  assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, undefined);
  if (h.trace.some(row => row[0] === 'render')) await h.finish();
});

test('S16-R3-02 an older in-flight credits frame cannot consume a newer foreground hold', async () => {
  const h = await gameFixture(), owner = h.c.terminalCredits;
  let ready;
  owner.ready = false;
  owner.preflight = new Promise(resolve => { ready = resolve; });
  h.hide(); h.show(); await settle();
  assert.equal(plays(h).length, 1);
  await h.frame(2030);
  h.hide(); h.show(2040); await settle();
  assert.equal(plays(h).length, 2);
  owner.ready = true; ready('ready'); await settle();
  await h.frame(2070);
  assert.equal(plays(h).length, 2);
});

test('S16-R3-02 a stopped clip or replaced request/session cannot replay on credits completion', async () => {
  for (const retire of [h => h.c.audioOwner.stopBgm(), h => { h.c.request++; },
    h => { h.c.session = { gamePack: { id: 1 }, wait: 'credits' }; }]) {
    const h = await gameFixture(), owner = h.c.terminalCredits;
    let ready;
    owner.ready = false;
    owner.preflight = new Promise(resolve => { ready = resolve; });
    h.hide(); h.show(); await settle();
    assert.equal(plays(h).length, 1, 'MainFrame_ShowNotify resumes BG07 in Show');
    await h.frame(2030);
    retire(h); owner.ready = true; ready('ready'); await settle();
    assert.equal(plays(h).length, 1, 'retire prevents any replay on credits completion');
  }
});

test('S16-R3-02 credits foreground in packs2-6 keeps immediate recovery', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = await gameFixture('credits', pack);
    h.hide(); h.show(); await settle();
    assert.equal(plays(h).length, 1);
  }
});

async function titleFixture(readyState = 4) {
  const h = fixture(1, readyState), { c, trace } = h, noop = () => {};
  let clock = 1000;
  Object.assign(c, {
    screen: 'title', appHidden: false, paused: false, halt: false,
    gameFrame: 11, titleFrame: 11, lastTick: 1000, lastPlaytimeTick: 1000,
    TITLE_CADENCE_MS: 50, TITLE_FRAME_COUNT: 41, titleMount: null,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null, exitOverlay: null,
    Date: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame: noop,
    pack1InputLive: () => !c.appHidden, nativeTitleContinueOwnsInput: () => false,
    pack1HostBoundary: null, pauseTimerForAppHide: noop, resumeTimerAfterAppShow: noop,
    refreshTitleMount: noop, syncChrome: noop, requestTitlePaint: noop,
    processNativeTitleContinue: () => false,
    renderer: { invalidate: noop }, paintStatus: 'painted',
    async paintTitleMenuOverlay() { trace.push(['render', 'main']); return c.paintStatus; },
    reportError(error) { throw error; },
  });
  c.titleMenu = createNativeTitleMenu({ createdAt: 0, now: () => clock,
    hasCheckpoint: false, endings: [0, 0, 0], deferTitleDismiss: true,
    getProcessFrame: () => c.gameFrame });
  h.run(['nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
    'dispatchTitleKey', 'handleTitleIntent', 'syncTitleDestinationMusic',
    'frameLoop', 'onAppHidden', 'onAppVisible'].map(actual).join('\n'));
  installLifecycle(h);
  c.ensureTrack('bgm:8', 1); await settle(); trace.length = 0;
  return { ...h,
    hide() { c.hideAudio(); c.onAppHidden(); },
    show() { clock = 2000; c.showAudio(); c.onAppVisible(); },
    async frame(time) { clock = time; c.frameLoop(time); await settle(); },
  };
}

// Approved ROP1-B109 (S16-03, round 9): TitleFrame_KeyPressed 0x5e208 and
// TitleFrame_Finalize 0x5e1dc no longer stop/free a live BG08 across loader4;
// MainFrame_ShowNotify 0x4e280 -> ResumeSound 0x5c3c8 resumes a B95-held clip
// inside Show, while an unloaded/stopped title dismissal still starts BG08 in
// MenuFrame_SetElementFunc 0x51f24..0x51f30 during Process before Render.
test('S16-V01 / ROP1-B109 resumed pending title dismissal preserves held BG08 in Show and starts an unloaded BG08 during Process before Render', async () => {
  // 1. Live BG08 kept across title dismissal (ROP1-B109) + Hide/Show (ROP1-B95 + S07-02).
  const live = await titleFixture();
  live.players[0].currentTime = 14.5;
  live.c.dispatchTitleKey('ok');
  assert.equal(live.c.nativeTitleDismissOwnsInput(), true);
  assert.equal(live.c.titleMenu.state.view, 'title');
  assert.equal(live.players[0].removed, false);
  assert.equal(live.players[0].paused, false);
  live.hide(); live.show(); await settle();
  assert.equal(plays(live).length, 1, 'held BG08 resumes inside MainFrame_ShowNotify tail');
  assert.equal(live.players.length, 1);
  assert.equal(live.players[0].currentTime, 14.5);
  live.c.paintStatus = 'busy';
  await live.frame(2030);
  assert.equal(live.c.titleMenu.state.view, 'main');
  assert.equal(live.players.length, 1, 'MenuFrame keeps the already-live BG08 without reloading');
  assert.equal(plays(live).length, 1);
  assert.equal(live.players[0].currentTime, 14.5);

  // 2. Unloaded/stopped clip before dismissal: LoadFrame Null Show stays silent
  // and MenuFrame starts BG08 in Process before its first Render.
  const h = await titleFixture();
  h.c.audioOwner.stopBgm();
  h.trace.length = 0;
  h.c.dispatchTitleKey('ok');
  assert.equal(h.c.nativeTitleDismissOwnsInput(), true);
  assert.equal(h.c.titleMenu.state.view, 'title');
  h.hide(); h.show(); await settle();
  assert.equal(plays(h).length, 0, 'the loader Null Show is silent when no clip is held');
  h.c.paintStatus = 'busy';
  await h.frame(2030);
  assert.equal(h.c.titleMenu.state.view, 'main');
  assert.equal(plays(h).length, 1, 'the new owner starts its own clip even before a paint receipt');
  assert.ok(h.trace.findIndex(row => row[0] === 'play') < h.trace.findIndex(row => row[0] === 'render'));
  assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, undefined);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
});

test('S16-V01 stale title dismissal cannot consume a replacement render intent', async () => {
  const h = await titleFixture();
  h.c.dispatchTitleKey('ok'); h.hide(); h.show(); await settle();
  h.trace.length = 0;
  h.c.request++;
  const replacement = h.c.audioOwner.deferBgmToRender();
  assert.equal(h.c.processNativeTitleDismiss(), false);
  assert.equal(h.c.audioOwner.snapshot().nativeRenderIntent, replacement);
  assert.equal(plays(h).length, 0);
});

function installExitAdapter(h) {
  function element(tag) {
    return { tagName: tag.toUpperCase(), children: [], attrs: {}, textContent: '',
      setAttribute(name, value) { this.attrs[name] = value; },
      append(...nodes) { this.children.push(...nodes); },
      removeChild(node) { this.children.splice(this.children.indexOf(node), 1); },
      addEventListener() {}, focus() {},
      querySelector() { return null; },
    };
  }
  const layer = element('div');
  Object.assign(h.c.document, { createElement: element });
  Object.assign(h.c, { ensureExitLayer: () => layer, describeExitPanel, mountNativeExitAdapter,
    closeRankingOverlay() {}, focusTitleSelection() {}, exitOverlay: null,
    syncChrome() {}, lastPanelSig: null,
  });
  h.run(actual('openExitOverlay'));
  return layer;
}

async function optionsPreviewBeforeExit(readyState = 4) {
  const h = await titleFixture(readyState);
  installExitAdapter(h);
  h.c.dispatchTitleKey('ok'); await h.frame(1055);
  assert.equal(h.c.titleMenu.state.view, 'main');
  h.c.dispatchTitleKey('down');
  assert.equal(h.c.titleMenu.state.mainSelected, 1);
  // Approved ROP1-B51: the menu preview follows the SFX row, so keep effects on
  // to exercise a live preview; this fixture is about Exit teardown.
  const state = createOptionsMenu({ options: [5, 0, 1, 3, 0], endings: [0, 0, 0],
    phase: 'nogame', selectedRow: 2 });
  const preview = optionsKey(state, -4);
  h.c.secondary = { kind: 'options', phase: 'nogame', leaf: preview.state };
  h.c.runSecondaryEffect(preview.effect); await settle();
  h.c.secondary = null; // options cancel retains the main selection1
  h.trace.length = 0;
  return { ...h, exit() {
    for (const key of ['down', 'down', 'down', 'ok']) h.c.dispatchTitleKey(key);
    assert.ok(h.c.exitOverlay, 'real Exit intent mounts the real adapter');
  } };
}

// MenuFrame_select(4)0x51f80..0x51f88 calls MC_knlExit(27).
// Original DEX onDrawFrame0x3cf40 -> finish lambda0x3ce28 unit0xa ->
// onDestroy0x3da28 unit0xc -> AudioBridge.destroy0x3c240 units15..26:
// clearing samples and SoundPool.release terminates every live/pending effect.
test('S16-V02 title Exit stops a still-playing real options preview as well as BGM', async () => {
  const h = await optionsPreviewBeforeExit();
  const preview = h.players.find(player => player.originalSrc === 'eff-4.ogg' && !player.paused);
  assert.ok(preview); assert.equal(preview.volume, 1);
  assert.equal(h.c.audioOwner.snapshot().liveSfx, 1);
  h.exit(); await settle();
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(h.c.audioOwner.snapshot().liveSfx, 0);
  assert.equal(preview.paused, true);
  assert.equal(preview.removed, true);
});

test('S16-V02 title Exit cancels a pending options sample before its late load completion', async () => {
  const h = await optionsPreviewBeforeExit(0);
  const loader = h.players.find(player => player.originalSrc === 'eff-4.ogg');
  assert.ok(loader);
  const complete = loader.oncanplaythrough;
  assert.equal(h.c.audioOwner.snapshot().liveSfx, 0);
  h.exit(); loader.readyState = 4; complete(); await settle();
  assert.equal(h.trace.filter(row => row[0] === 'play' && row[1] === 'eff-4.ogg').length, 0);
  assert.equal(h.c.audioOwner.snapshot().liveSfx, 0);
});

test('S16-V02 the shared exit adapter preserves packs2-6 audio behavior', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack);
    h.c.screen = 'title'; installExitAdapter(h);
    h.c.ensureTrack('bgm:8', 1); h.c.audioOwner.playSfx('eff-4.ogg'); await settle();
    assert.equal(h.c.openExitOverlay(), true);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
    assert.equal(h.c.audioOwner.snapshot().liveSfx, 1);
  }
});
