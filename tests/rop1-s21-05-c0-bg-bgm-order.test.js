// S21-05: Native LoadFrame_Finalize 0x4d5fc (0x4d690 -> onMsgMapLoaded 0x3c004)
// invokes EventMgr_onMsgMapEvent 0x397c4, which executes EventMgr_checkAndDoEvent
// at 0x397d0 synchronously BEFORE 0x397f4 SM_CheckReloadBg, 0x3980c
// SM_loadBgSoundClip, and 0x39814 SM_PlayBg. Inside C0, EventMgr_onConditions
// 0x38cc8 condition 4 (0x38e3c getSwitchEvent -> 0x38fd0..0x38fd4
// Map_changeMapImg 0x4eff0 -> 0x4f014 DM_DestroyImage, 0x4f058 DM_LoadImage)
// and C0's initial EventMgr_onFunctions 0x388a0 tick (opcode 26 at 0x38ae4 ->
// Map_changeMapImg 0x4eff0; opcodes 17/36 -> EventMgr_loadImage 0x369e4 ->
// 0x36a2c DM_LoadImage; opcode 15 -> EventMgr_setEffectImage 0x36b60 ->
// EventMgr_loadSprite 0x3676c -> SS_LoadSprite 0x5dacc: id 0 at 0x5db50..0x5db74
// Gbm_CreateGbmData 0x3f4dc for s/RMES0, nonzero id at 0x5db64 -> 0x5db30..0x5db38
// -> SS_LoadSpriteImage 0x5d5fc -> MI_LoadImageAll 0x52400 for s/RMES<id>;
// opcode 35 -> EventMgr_loadFace 0x36800 -> 0x36880
// SS_LoadSprite) complete all synchronous image loads before destination BGM
// is loaded and started.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import * as registry from '../src/game/registry.js';
import { inspectAt, isRoomIdle } from '../src/game/player-actions.js';
import { loadManifest, bgmAudio, singleImage, groupChildren } from '../src/resources/assets.js';
import { INITIAL_BG_RESOLUTION, resolveInitialBg } from '../src/resources/maps.js';
import { loadSprites, directionParts } from '../src/resources/sprites.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { overlayForSnapshot } from '../src/render/scene.js';
import { planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import { minimapAddress } from '../src/game/minimap.js';
import { QUICK_SLOT, fingerprintOf, saveGame, slotKey } from '../src/storage/saves.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { fnSource, installHostInputState } from './helpers/host-input-source.js';
import { appBrowser } from './helpers/s21-app-browser.js';

const manifestJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
);
const mapsJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'),
);
const spritesJson = JSON.parse(
  fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'),
);
const manifest = loadManifest(manifestJson, { base: '/' });

function buildImageDimensions() {
  const dims = {};
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get(record.imageIds[0]);
    if (first) dims[id] = { w: first.width, h: first.height };
  }
  for (const [initialId, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (dims[initialId] === undefined && dims[rule.raw] !== undefined) {
      dims[initialId] = { ...dims[rule.raw] };
    }
  }
  return dims;
}

function advanceSessionToIdle(session, maxSteps = 200) {
  for (let i = 0; i < maxSteps; i++) {
    const snap = session.snapshot();
    assert.equal(snap.error, null);
    if (isRoomIdle(snap)) return snap;
    if (snap.wait === 'dialogue') {
      session.advanceDialogue();
    } else if (snap.wait === 'popup') {
      session.dismissPopup(snap.popup?.type ?? 0);
    } else {
      session.didRender();
      session.tick();
    }
    session.drainEffects();
  }
  throw new Error(`session did not reach idle: wait=${session.wait}`);
}

function buildShippedCorridorCheckpoint() {
  const imageDimensions = buildImageDimensions();
  const session = new GameSession({
    gamePack: registry.ROP1_PACK,
    mapsJson,
    spritesJson,
    imageDimensions,
  });
  session.enterMap(2);
  session.drainEffects();
  advanceSessionToIdle(session);
  // Shipped map 2 C0 installs zone 4 at (160, 126, 12, 18) -> event 4;
  // C4 selects F13 when event 14 and event 13 are clear, setting bgImage 6,
  // event 14 = 1 (F13 opcode 55), and event 13 = 1 before retiring to idle.
  const hit = inspectAt(session, { x: 166, y: 135 }, session.snapshot(), session.mapsById.get(2));
  assert.equal(hit.dispatched, true);
  assert.equal(hit.hit?.eventId, 4);
  session.drainEffects();
  const snap = advanceSessionToIdle(session);
  assert.equal(snap.mapId, 2);
  assert.equal(snap.bgImageId, 6, 'shipped C4 -> F13 swaps map 2 background to 6');
  const storage = new Map();
  const fakeStorage = {
    getItem: key => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, val) => storage.set(key, String(val)),
    removeItem: key => storage.delete(key),
  };
  saveGame(fakeStorage, QUICK_SLOT, session, {
    fingerprint: fingerprintOf(manifestJson),
    timerRemainingMs: 0,
    playtimeMs: 12000,
    mapTitle: '5층 복도',
  });
  const key = slotKey(QUICK_SLOT);
  const raw = fakeStorage.getItem(key);
  assert.ok(raw, 'checkpoint stored');
  return { key, raw };
}

const c0Probe = `
globalThis.s21C0Events = [];
{
  const origPlay = globalThis.HTMLMediaElement.prototype.play;
  globalThis.HTMLMediaElement.prototype.play = function playPatched(...args) {
    const src = this.currentSrc || this.src || '';
    globalThis.s21C0Events.push({ kind: 'bgm-play', src });
    return origPlay.apply(this, args);
  };
}
globalThis.s21C0State = () => ({
  ...globalThis.s21App.snapshot(),
  titleView: titleMenu?.state?.view ?? null,
  processFrame: gameFrame,
  mapId: session?.snapshot?.()?.mapId ?? null,
  bgImageId: session?.snapshot?.()?.bgImageId ?? null,
  playingBgmKey,
  events: globalThis.s21C0Events.slice(),
});
`;

test('S21-05: cold Continue into shipped map 2 (복도) waits for C0 condition-4 background 6 before starting BGM 2', async t => {
  const checkpoint = buildShippedCorridorCheckpoint();
  const bg2Path = new URL(singleImage(manifest, 'mt/_IMG_M_02').src, 'http://s21-app.test').pathname;
  const bg6Path = new URL(singleImage(manifest, 'mt/_IMG_M_06').src, 'http://s21-app.test').pathname;
  const bgm2File = bgmAudio(manifest, 2).src.split('/').pop();

  const h = await appBrowser(t, { holdBoot: true, extraProbe: c0Probe });
  const page = h.page;
  await page.evaluate(([k, v]) => globalThis.localStorage.setItem(k, v), [checkpoint.key, checkpoint.raw]);

  let releaseBg6;
  const bg6Gate = new Promise(resolve => { releaseBg6 = resolve; });
  t.after(() => releaseBg6());
  let bg6Held = false;
  await page.route('http://s21-app.test/assets/images/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    await page.evaluate(p => globalThis.s21C0Events.push({ kind: 'img-req', path: p }), pathname);
    if (pathname === bg6Path) {
      bg6Held = true;
      await bg6Gate;
    }
    await route.fallback();
  });

  h.releaseBoot();
  // Advance through splash and the first 11 title frames so TitleFrame_KeyPressed opens.
  let st;
  do {
    await h.pump(1);
    st = await page.evaluate(() => globalThis.s21C0State());
    assert.equal(st.halt, false);
  } while (st.screen === 'splash' || st.processFrame <= 10);
  assert.equal(st.screen, 'title');
  assert.equal(st.titleView, 'title');

  // Genuine Enter keys through title -> main -> new (이어하기) -> confirm -> Continue.
  await page.keyboard.press('Enter');
  await h.pump(2);
  st = await page.evaluate(() => globalThis.s21C0State());
  assert.equal(st.titleView, 'main');

  await page.keyboard.press('Enter');
  await h.pump(1);
  st = await page.evaluate(() => globalThis.s21C0State());
  assert.equal(st.titleView, 'new');

  await page.keyboard.press('Enter');
  await h.pump(1);
  st = await page.evaluate(() => globalThis.s21C0State());
  assert.equal(st.titleView, 'confirm');

  await page.evaluate(() => { globalThis.s21C0Events.length = 0; });
  await page.keyboard.press('Enter');
  // Pump one due frame to run processNativeTitleContinue -> loadFromSlot -> gameStep,
  // without waiting for busy to clear yet because mt/_IMG_M_06 is held in flight.
  await page.evaluate(() => globalThis.s21App.pump());
  await page.waitForFunction(() => {
    const evs = globalThis.s21C0Events ?? [];
    return evs.some(e => e.kind === 'img-req') || evs.some(e => e.kind === 'bgm-play');
  }, undefined, { polling: 10 });
  // Give async header-image decode and microtasks time to settle while bg6 remains held.
  await page.waitForTimeout(120);

  const duringHold = await page.evaluate(() => globalThis.s21C0State());
  const bgmPlaysDuringHold = duringHold.events.filter(
    e => e.kind === 'bgm-play' && e.src.includes(bgm2File),
  );
  const reqPathsDuringHold = duringHold.events
    .filter(e => e.kind === 'img-req')
    .map(e => e.path);

  assert.equal(bg6Held, true, 'C0 condition 4 must request mt/_IMG_M_06 during the Continue loader barrier');
  assert.ok(reqPathsDuringHold.includes(bg2Path), 'header mt/_IMG_M_02 requested first');
  assert.ok(reqPathsDuringHold.includes(bg6Path), 'C0 condition-4 mt/_IMG_M_06 requested before BGM 2');
  assert.deepEqual(bgmPlaysDuringHold, [],
    'BGM 2 cannot start while C0 condition-4 mt/_IMG_M_06 is still loading');
  assert.equal(duringHold.busy, true, 'loader frame stays busy until C0 background load finishes');

  releaseBg6();
  await page.waitForFunction(() => !globalThis.s21C0State().busy, undefined, { polling: 10 });
  await h.pump(2);
  const after = await page.evaluate(() => globalThis.s21C0State());
  assert.equal(after.halt, false);
  assert.equal(after.mapId, 2);
  assert.equal(after.bgImageId, 6);
  const bg6ReqIdx = after.events.findIndex(e => e.kind === 'img-req' && e.path === bg6Path);
  const bgm2PlayIdx = after.events.findIndex(e => e.kind === 'bgm-play' && e.src.includes(bgm2File));
  assert.ok(bg6ReqIdx >= 0 && bgm2PlayIdx > bg6ReqIdx,
    'BGM 2 play occurs strictly after C0 condition-4 mt/_IMG_M_06 load');
  assert.deepEqual(h.errors, []);
});

test('S21-05: C0 condition 4 and initial-tick image/sprite opcodes hold entry BGM in Pack 1 while leaving Pack 2 unchanged', async () => {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const names = [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'trackKeyFor', 'ensureTrack', 'processEffects', 'nativeMapBgmKey',
    'bgRecordName', 'roomFloorForMap',
  ];
  const functions = extractHostFunctions(source, names).source;

  // Map 2 (same floor 5 as map 0): condition 4 swaps bg to 6 when event 14 == 1;
  // C0 function 1 also runs opcode 26 (1a 07 -> mt/_IMG_M_07) and opcode 36 closeup 0 (24 00 00 -> u/RPU0).
  const testMaps = [
    {
      id: 0, musicId: 0, imageId: 0, floor: '5층', name: 'start',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      // 37 0e 01 = opcode 55 setting event 14 = 1
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '370e01' }] },
      strings: { entries: [] },
    },
    {
      id: 2, musicId: 2, imageId: 2, floor: '5층', name: 'corridor-c0',
      sprites: [], doors: [], spriteResources: [],
      // fa 0e 06 = condition 4 (event 14 -> bg 6), then select function 1 (01)
      conditions: { chunks: [{ id: 0, hex: 'fa0e0601' }] },
      // 1a 07 = opcode 26 mapImage 7; 24 00 00 = opcode 36 closeup 0 text 0
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '1a07240000' }] },
      strings: { entries: [{ id: 0, text: '복도 단서' }] },
    },
  ];
  const maps = new Map(testMaps.map(m => [m.id, m]));
  const imageDimensions = { 0: { w: 240, h: 206 }, 2: { w: 240, h: 206 }, 6: { w: 240, h: 206 }, 7: { w: 240, h: 206 } };
  const session = new GameSession({
    gamePack: registry.ROP1_PACK,
    mapsJson: { maps: testMaps },
    spritesJson,
    imageDimensions,
  });
  let now = 100000;
  const calls = [];
  const pending = [];
  const noop = () => {};
  const c = {
    session, GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio, singleImage, groupChildren,
    resolveInitialBg, maps, isRoomIdle, minimapAddress, nativeMinimapFloor: 5,
    request: 1, gate: { isCurrent: token => token === 1 }, screen: 'game', muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, installFirstGestureHooks: noop,
    notify: noop,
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
    renderer: {
      loadImage(url, format, options) {
        calls.push({ op: 'image', url, format, options });
        return new Promise(resolve => pending.push({ url, resolve }));
      },
    },
    nativeFrameLoad: null,
    renderGame: noop, pauseWithBoundary: error => { throw error; }, wrapHalt: error => error,
  };
  vm.createContext(c);
  installHostInputState(c);
  vm.runInContext(functions, c);
  for (const name of ['preflightNativeMapLoad', 'queueNativeFrameLoad', 'nativeFrameLoadBarrier',
    'clearNativeFrameLoad', 'dropStaleNativeFrameLoad']) {
    vm.runInContext(fnSource(name), c);
  }
  c.audioOwner = c.createAudioOwner({
    notify: noop,
    noticeSeqOf: () => 0,
    createPlayer(src) {
      return {
        src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() { this.paused = false; calls.push({ op: 'play', src }); return Promise.resolve(); },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; },
        load() {},
      };
    },
  });
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  const releaseMatching = async predicate => {
    for (let i = pending.length - 1; i >= 0; i--) {
      if (predicate(pending[i].url)) {
        const [{ resolve }] = pending.splice(i, 1);
        resolve({ width: 1, height: 1 });
      }
    }
    await flush();
  };

  session.enterMap(0);
  c.processEffects(session.drainEffects(), 1);
  await releaseMatching(() => true);
  calls.length = 0;

  session.enterMap(2);
  c.processEffects(session.drainEffects(), 1);
  assert.equal(session.error, null);

  const bg2 = singleImage(manifest, 'mt/_IMG_M_02').src;
  const bg6 = singleImage(manifest, 'mt/_IMG_M_06').src;
  const bg7 = singleImage(manifest, 'mt/_IMG_M_07').src;
  const rpu0 = singleImage(manifest, 'u/RPU0').src;
  assert.deepEqual(
    calls.filter(x => x.op === 'image').map(x => x.url),
    [bg2, bg6, bg7, rpu0],
    'header bg2, condition-4 bg6, opcode-26 bg7, and C0 closeup u/RPU0 all join the pre-BGM barrier',
  );

  // Release header bg2 only: BGM 2 must still NOT start while C0 loads remain pending!
  await releaseMatching(url => url === bg2);
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'header-only completion cannot release entry BGM before C0 loads finish');

  // Release C0 condition-4 bg6 and opcode-26 bg7, keeping closeup pending: still held.
  await releaseMatching(url => url === bg6 || url === bg7);
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'BGM waits for C0 initial-tick image load as well');

  // Release final C0 load: BGM 2 now starts.
  await releaseMatching(() => true);
  assert.deepEqual(calls.filter(x => x.op === 'play').map(x => x.src), [bgmAudio(manifest, 2).src]);

  // Pack 2 non-interference: processEffects queues no Pack-1 frame load.
  calls.length = 0;
  c.session = { gamePack: { id: 2 } };
  c.GAME_PACK = { id: 2, audio: null };
  c.pendingScriptBgm = 'bgm:2';
  c.processEffects([{ type: 'mapEnter', mapId: 2 }, { type: 'bgImage', mapId: 2, imageId: 6, resource: 'mt/_IMG_M_06' }], 1);
  await flush();
  assert.deepEqual(calls.filter(x => x.op === 'image'), [], 'Pack 2 does not preflight Pack-1 C0 records');
  assert.equal(calls.filter(x => x.op === 'play').length, 1, 'Pack 2 plays script BGM immediately');
});

test('S21-05: C0 opcode 15 loadSprite queues all 13 s/RMES1 images and s/RMES0 before entry BGM while selecting each effect sprite bank (ROP1-B12 / ROP1-B74)', async () => {
  // EventMgr_setEffectImage 0x36b60 -> EventMgr_loadSprite 0x3676c ->
  // SS_LoadSprite 0x5dacc: spriteId 0 calls Gbm_CreateGbmData(_imgEffect, "s/RMES0")
  // at 0x5db50..0x5db74 (0x3f4dc); nonzero spriteId takes 0x5db64 bne #0x5db30 ->
  // 0x5db38 SS_LoadSpriteImage 0x5d5fc -> MI_LoadImageAll 0x52400, synchronously
  // loading all 13 images of s/RMES1 before returning to EventMgr_onMsgMapEvent
  // 0x3980c/0x39814. Approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01) selects each
  // effect sprite's own image bank (spriteId) for GBM rendering.
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const names = [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'trackKeyFor', 'ensureTrack', 'processEffects', 'nativeMapBgmKey',
    'bgRecordName', 'roomFloorForMap',
  ];
  const functions = extractHostFunctions(source, names).source;
  const sprites = loadSprites(spritesJson);

  const testMaps = [
    {
      id: 0, musicId: 0, imageId: 0, floor: '5층', name: 'boot',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '00' }] },
      functions: { chunks: [{ id: 0, hex: '' }] },
      strings: { entries: [] },
    },
    {
      id: 2, musicId: 2, imageId: 2, floor: '5층', name: 'c0-sprite1',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      // 0f 01 00 = opcode 15 loadSprite(spriteId=1, mode=0)
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0f0100' }] },
      strings: { entries: [] },
    },
    {
      id: 3, musicId: 3, imageId: 3, floor: '5층', name: 'c0-sprite0',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      // 0f 00 00 = opcode 15 loadSprite(spriteId=0, mode=0)
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0f0000' }] },
      strings: { entries: [] },
    },
    {
      id: 4, musicId: 4, imageId: 4, floor: '5층', name: 'c0-sprite0-then-1',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      // 0f 00 01 = loadSprite(0, mode=1 concurrent), then 0f 01 00 = loadSprite(1, mode=0)
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0f00010f0100' }] },
      strings: { entries: [] },
    },
  ];
  const maps = new Map(testMaps.map(m => [m.id, m]));
  const imageDimensions = {
    0: { w: 240, h: 206 }, 2: { w: 240, h: 206 }, 3: { w: 240, h: 206 }, 4: { w: 240, h: 206 },
  };
  const session = new GameSession({
    gamePack: registry.ROP1_PACK,
    mapsJson: { maps: testMaps },
    spritesJson,
    imageDimensions,
  });
  let now = 200000;
  const calls = [];
  const pending = [];
  const noop = () => {};
  const c = {
    session, GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio, singleImage, groupChildren,
    resolveInitialBg, maps, imageDimensions, isRoomIdle, minimapAddress, nativeMinimapFloor: 5,
    sprites, directionParts, viewportGeometry, overlayForSnapshot, planHudForSnapshot, ROP1_HUD_DESCRIPTOR,
    resolveSceneLayout: () => ({ zones: [], doors: [], sprites: [] }),
    placedDrawsForScene: () => ({ draws: [], placedAdvances: [] }),
    dialogueLayout: () => null, cursorForSnapshot: () => null, invertCountForSnapshot: () => 0,
    choiceOwner: null, INSPECT: false, iconItems: null,
    request: 1, gate: { isCurrent: token => token === 1 }, screen: 'game', muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, installFirstGestureHooks: noop,
    notify: noop,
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
    renderer: {
      loadImage(url, format, options) {
        calls.push({ op: 'image', url, format, options });
        return new Promise(resolve => pending.push({ url, resolve }));
      },
    },
    nativeFrameLoad: null,
    renderGame: noop, pauseWithBoundary: error => { throw error; }, wrapHalt: error => error,
  };
  vm.createContext(c);
  installHostInputState(c);
  vm.runInContext(functions, c);
  for (const name of ['childItems', 'buildSceneState', 'preflightNativeMapLoad', 'queueNativeFrameLoad',
    'nativeFrameLoadBarrier', 'clearNativeFrameLoad', 'dropStaleNativeFrameLoad']) {
    vm.runInContext(fnSource(name), c);
  }
  c.audioOwner = c.createAudioOwner({
    notify: noop,
    noticeSeqOf: () => 0,
    createPlayer(src) {
      return {
        src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() { this.paused = false; calls.push({ op: 'play', src }); return Promise.resolve(); },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; },
        load() {},
      };
    },
  });
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  const releaseMatching = async predicate => {
    for (let i = pending.length - 1; i >= 0; i--) {
      if (predicate(pending[i].url)) {
        const [{ resolve }] = pending.splice(i, 1);
        resolve({ width: 1, height: 1 });
      }
    }
    await flush();
  };

  const bg2 = singleImage(manifest, 'mt/_IMG_M_02').src;
  const bg3 = singleImage(manifest, 'mt/_IMG_M_03').src;
  const bg4 = singleImage(manifest, 'mt/_IMG_M_04').src;
  const rmes0Urls = groupChildren(manifest, 's/RMES0').map(img => img.src);
  const rmes1Urls = groupChildren(manifest, 's/RMES1').map(img => img.src);
  assert.equal(rmes0Urls.length, 3);
  assert.equal(rmes1Urls.length, 13);

  session.enterMap(0);
  c.processEffects(session.drainEffects(), 1);
  await releaseMatching(() => true);
  c.clearNativeFrameLoad(session, 1);
  calls.length = 0;

  // 1. Fresh C0 loadSprite(1): header bg2 + all 13 s/RMES1 images join the barrier before bgm:2,
  // and Approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01) selects sprite 1's own s/RMES1 bank.
  session.enterMap(2);
  c.processEffects(session.drainEffects(), 1);
  assert.equal(session.error, null);
  assert.deepEqual(
    calls.filter(x => x.op === 'image').map(x => x.url),
    [bg2, ...rmes1Urls],
    'header bg2 and all 13 s/RMES1 images join the pre-BGM barrier on C0 loadSprite(1)',
  );
  const freshSnap = session.snapshot();
  assert.equal(freshSnap.effectSprite?.id, 1);
  assert.equal(freshSnap.effectSprite?.imageBankId, 1);
  const freshScene = c.buildSceneState({ ...freshSnap, titleCounter: null });
  assert.equal(freshScene.effectSprite?.nativeGbm, true);
  assert.deepEqual(Array.from(freshScene.effectSprite?.images ?? [], i => i.url), rmes1Urls,
    'Approved ROP1-B12 / ROP1-B74 selects s/RMES1 for sprite 1 rendering');

  await releaseMatching(url => url === bg2);
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'BGM 2 must not start after header bg2 while s/RMES1 images remain pending');

  const lastRmes1 = rmes1Urls[rmes1Urls.length - 1];
  await releaseMatching(url => url !== lastRmes1);
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'BGM 2 stays held while the 13th s/RMES1 image is still loading');

  await releaseMatching(() => true);
  assert.deepEqual(calls.filter(x => x.op === 'play').map(x => x.src), [bgmAudio(manifest, 2).src]);
  c.clearNativeFrameLoad(session, 1);
  calls.length = 0;

  // 2. C0 loadSprite(0): header bg3 + all 3 s/RMES0 images join the barrier and populate GBM bank 0.
  session.enterMap(3);
  c.processEffects(session.drainEffects(), 1);
  assert.deepEqual(
    calls.filter(x => x.op === 'image').map(x => x.url),
    [bg3, ...rmes0Urls],
    'header bg3 and all 3 s/RMES0 images join the pre-BGM barrier on C0 loadSprite(0)',
  );
  await releaseMatching(url => url === bg3);
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'BGM 3 waits for s/RMES0 images as well');
  await releaseMatching(() => true);
  assert.deepEqual(calls.filter(x => x.op === 'play').map(x => x.src), [bgmAudio(manifest, 3).src]);
  const bank0Scene = c.buildSceneState({ ...session.snapshot(), titleCounter: null });
  assert.deepEqual(Array.from(bank0Scene.effectSprite?.images ?? [], i => i.url), rmes0Urls);
  c.clearNativeFrameLoad(session, 1);
  calls.length = 0;

  // 3. C0 loadSprite(0, mode=1) followed by loadSprite(1, mode=0): queues both s/RMES0 (3)
  // and s/RMES1 (13) into the loader barrier, and Approved ROP1-B12 / ROP1-B74 selects s/RMES1 for sprite 1.
  session.enterMap(4);
  c.processEffects(session.drainEffects(), 1);
  assert.deepEqual(
    calls.filter(x => x.op === 'image').map(x => x.url),
    [bg4, ...rmes0Urls, ...rmes1Urls],
    'C0 loadSprite(0,1) -> loadSprite(1,0) queues header bg4, s/RMES0, and all 13 s/RMES1 images before BGM 4',
  );
  const retainedSnap = session.snapshot();
  assert.equal(retainedSnap.effectSprite?.id, 1);
  assert.equal(retainedSnap.effectSprite?.imageBankId, 1);
  const retainedScene = c.buildSceneState({ ...retainedSnap, titleCounter: null });
  assert.equal(retainedScene.effectSprite?.nativeGbm, true);
  assert.deepEqual(Array.from(retainedScene.effectSprite?.images ?? [], i => i.url), rmes1Urls,
    'Approved ROP1-B12 / ROP1-B74 selects s/RMES1 after loadSprite(0,1) -> loadSprite(1,0)');
  await releaseMatching(url => url === bg4 || rmes0Urls.includes(url));
  assert.deepEqual(calls.filter(x => x.op === 'play'), [],
    'BGM 4 stays held after bg4 and s/RMES0 finish while s/RMES1 images remain pending');
  await releaseMatching(() => true);
  assert.deepEqual(calls.filter(x => x.op === 'play').map(x => x.src), [bgmAudio(manifest, 4).src]);
});
