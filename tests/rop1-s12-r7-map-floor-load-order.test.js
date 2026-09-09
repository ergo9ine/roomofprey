// S12-R7-02: onMsgLoadMap 0x50c38 tail-calls loadMiniMap 0x5bd34, whose
// synchronous s/RMF<floor> bank + p/RMFL<floor> badge loads run before the
// loader finalizes and EventMgr_onMsgMapEvent 0x3980c/0x39814 loads/plays the
// destination BGM. The browser represents that same frame barrier as a
// promise; this drives the real host preflight/processEffects/ensureTrack path
// with a successful fake decode transport.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { GameSession } from '../src/game/vm.js';
import * as registry from '../src/game/registry.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { loadManifest, bgmAudio, singleImage, groupChildren } from '../src/resources/assets.js';
import { resolveInitialBg } from '../src/resources/maps.js';
import { minimapAddress } from '../src/game/minimap.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { fnSource } from './helpers/host-input-source.js';

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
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
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const names = ['createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'trackKeyFor', 'ensureTrack', 'processEffects', 'nativeMapBgmKey', 'bgRecordName',
    'roomFloorForMap'];
  const functions = extractHostFunctions(source, names).source;
  const c = {
    session, GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio, singleImage, groupChildren,
    resolveInitialBg, maps, isRoomIdle, minimapAddress, nativeMinimapFloor: 0,
    request: 1, gate: { isCurrent: token => token === 1 }, screen: 'game', muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, installFirstGestureHooks: noop,
    notify: message => { notices.push({ clock: now, message }); },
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
        calls.push({ clock: now, op: 'image', url, format, options });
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
    try { vm.runInContext(fnSource(name), c); } catch { /* absent before the fix */ }
  }
  c.audioOwner = c.createAudioOwner({ notify: c.notify, noticeSeqOf: () => 0,
    createPlayer(src) {
      let resolve, reject;
      const promise = new Promise((ok, bad) => { resolve = ok; reject = bad; });
      return { src, originalSrc: src, currentTime: 0, paused: true, loop: false, resolve, reject,
        play() { this.paused = false; calls.push({ clock: now, op: 'play', src }); return Promise.resolve(); },
        pause() { this.paused = true; calls.push({ clock: now, op: 'stop', src }); },
        removeAttribute(name) { assert.equal(name, 'src'); this.src = ''; calls.push({ clock: now, op: 'free', src }); },
        load() {} };
    } });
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
  assert.deepEqual(map0Images, [bg0, ...sprites0, ...rmf5, rmfl5],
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
  assert.deepEqual(imageCallsSince(before), [bg1, ...sprites1],
    'an unchanged floor reuses the resident bank and badge');
  await releaseImages();
  assert.equal(playCallsSince(before)[0].src, bgmAudio(manifest, 2).src);

  // Map 34..99 (getFloor -1): loadMiniMap 0x5bd88..0x5bd8c still calls
  // loadRoomFloor(0), so only p/RMFL0 is added, never s/RMF0.
  before = calls.length;
  await enter(34, 200000);
  const bg34 = singleImage(manifest, 'mt/_IMG_M_34').src;
  const rmfl0 = singleImage(manifest, 'p/RMFL0').src;
  assert.deepEqual(imageCallsSince(before), [bg34, rmfl0]);
  await releaseImages();
});
