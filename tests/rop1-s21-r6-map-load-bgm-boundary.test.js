// Real host effects + AudioOwner + GameSession transition regression.
// A fake renderer is a controlled successful decode transport; the
// assertions are about the native load/BGM order, not decode latency.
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

// Native: LoadFrame_Process 0x4d6d4 calls onMsgLoadMap 0x50c08/0x50c20
// (releaseMap, then Map_LoadResource -> loadMapImage 0x50494 /
// loadObject 0x512a8) and only then LoadFrame_Finalize 0x4d750 ->
// EventMgr_onMsgMapEvent, whose 0x3980c/0x39814 load and play the changed
// BGM. The destination track therefore cannot start before the destination
// map art finished loading.
test('S21-R6-02: destination map art loads before the room music starts', async () => {
  const map = (id, musicId, imageId, spriteResources = []) => ({ id, musicId, imageId,
    sprites: [], doors: [], spriteResources,
    conditions: { chunks: [{ id: 0, hex: '00' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } });
  const mapsArr = [map(0, 0, 0), map(1, 2, 1, [2, 3, 4, 5])];
  const maps = new Map(mapsArr.map(entry => [entry.id, entry]));
  const session = new GameSession({ gamePack: registry.ROP1_PACK, mapsJson: { maps: mapsArr },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 }, 1: { w: 249, h: 206 } } });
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
  vm.createContext(c); installHostInputState(c);
  vm.runInContext(functions, c);
  // The synchronous-load owners exist only after the fix; at the base commit
  // the unchanged processEffects/ensureTrack run without them and the
  // ordering assertion fails on the real host behaviour.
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
  const releaseImages = async (match = () => true) => {
    for (const entry of pending.splice(0)) if (match(entry.url)) entry.resolve({ width: 1, height: 1 });
    await flush();
  };
  const enter = async (id, time) => {
    now = time;
    session.enterMap(id);
    c.processEffects(session.drainEffects(), c.request);
    assert.equal(session.error, null);
  };

  // Map 0 (music 0) is the departing room. Its own load resolves first.
  await enter(0, 100000);
  await releaseImages();
  assert.equal(session.mapId, 0);
  const before = calls.length;

  // The real map transition releases the old clip at native releaseMap time
  // and requests only the destination's map records before any BGM call.
  await enter(1, 136000);
  const bgSrc = singleImage(manifest, 'mt/_IMG_M_01').src;
  const spriteSrcs = [2, 3, 4, 5].flatMap(id =>
    groupChildren(manifest, `o/_IMG_ANI_${String(id).padStart(2, '0')}`).map(image => image.src));
  assert.deepEqual(calls.slice(before).filter(call => call.op === 'image').map(call => call.url),
    [bgSrc, ...spriteSrcs], 'Map_LoadResource loads the destination background and object banks');
  assert.deepEqual(calls.slice(before).filter(call => call.op === 'play'), [],
    'the destination track waits for the successful map load');
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'selected');

  // A successful load then dispatches C0's BGM selection (0x3980c/0x39814).
  await releaseImages();
  const after = calls.slice(before).filter(call => call.op === 'play');
  assert.equal(after.length, 1);
  assert.equal(after[0].clock, 136000);
  assert.equal(after[0].src, bgmAudio(manifest, 2).src);
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'playing');
});
