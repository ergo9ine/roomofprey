// S07-02: the splash -> title handoff must not wait for the title music file.
// Native: HandsOnFrame_Render 0x490cc (cmp r3,#0x32 at 0x4918c, bgt -> tail
// HandsOnFrame_Finalize 0x49098 at 0x491a4); TitleFrame_SetElementFunc
// 0x5dd44 (mov r0,#8 at 0x5dd90, bl SM_loadBgSoundClip 0x5c9d0 at 0x5dd94 ->
// LoadBGMSound 0x5c8f4 registering the local VFS clip snd/_S_BG_08.ogg);
// timerCB 0x56874 (bl CheckPlayBGM 0x5cabc at 0x568c8, bl
// MyTimer_setTimerAfterPaint 0x56778 at 0x568d0) renders TitleFrame on the
// next tick after the last splash frame, with no fetch wait. The port's
// handoff ensureTrack('bgm:8') used to hold the first title frame until the
// 801 KB .ogg had been fetched and play()-prepared: now the clip starts
// buffering during the splash (fire-and-forget preloadBgm) and the banner
// paints at the native cadence even when it is still fetching; the music
// starts when its in-flight preparation settles. Warm-cache behaviour is
// unchanged and blocked autoplay keeps its current handling.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { bgmAudio, loadManifest } from '../src/resources/assets.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createBusyFrame } from '../src/ui/busy-frame.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });
const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

// --- Part A: the banner paints at the native cadence while bgm:8 prepares ---
const world = extractHostFunctions(source, [
  'queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad',
  'awaitNativeFrameLoad', 'dropStaleNativeFrameLoad',
  'nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
  'nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue', 'processNativeTitleContinue',
  'dispatchTitleKey', 'dispatchTitleTouch', 'handleTitleIntent', 'requestTitlePaint',
  'paintTitleMenuOverlay', 'desiredTrackKey', 'titleTrackKeyForView',
  'syncTitleDestinationMusic', 'frameLoop', 'nextTickAnchor',
]).source;
const settle = async (n = 30) => { for (let i = 0; i < n; i++) await Promise.resolve(); };

function titleFixture(view) {
  const now = { value: 200000 };
  const log = [], errors = [];
  const titleOwner = Object.freeze({ title: true });
  const c = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 9, nativeTitleFrameLoadOwner: titleOwner,
    session: null, lastSnap: null, halt: false, paused: false,
    paintOwner: { busy: () => false }, applicationMenuOpen: false,
    titleMenu: { state: { view, anim: 0 }, paintIdentity: () => ({}), isCurrentPlan: () => true,
      commitPaint: () => null, consumePaintIntent: () => null, endConfirmRender: () => [] },
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    gameFrame: 10, titleFrame: 20, titleMount: null, TITLE_FRAME_COUNT: 41,
    TITLE_CADENCE_MS: 50, lastTick: 200000, lastPlaytimeTick: 200000, appHidden: false,
    rankingOverlay: null, exitOverlay: null, secondary: null,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    playingBgmKey: 'bgm:8', bgmPlayOk: false,
    gate: { isCurrent: (t) => t === 9 },
    gameTouchClock: () => now.value,
    renderer: { generation: 0, invalidate() { this.generation += 1; }, present() {}, font: { drawGlyph() {} } },
    audioOwner: { stopBgm() {}, snapshot: () => ({ bgmKey: 'bgm:8', ok: false, pending: true }) },
    ensureTrack: () => {}, syncChrome() {}, refreshTitleMount() {},
    requestAnimationFrame() {}, notify() {}, reportError: (e) => errors.push(e),
    buildTitleMenuPlan: (state) => ({ owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [] }),
    resolveTitleArt: () => ({}),
    prepareAndPaintMenu: async () => { log.push(['main-paint', now.value]); return 'painted'; },
    drawTitle: async () => { log.push(['title-paint', now.value]); return 'painted'; },
  });
  installHostInputState(c);
  vm.runInContext(world, c);
  c.nativeFrameLoad = null;
  return { c, log, errors, titleOwner, tick: (v) => { now.value = v; c.frameLoop(v); } };
}

test('S07-02: first title frame paints while the handoff bgm:8 preparation is still fetching', async () => {
  const f = titleFixture('title');
  let releaseBgm;
  const bgmGate = new Promise((resolve) => { releaseBgm = resolve; });
  const task = f.c.queueNativeFrameLoad(f.titleOwner, 9, bgmGate, { media: true });
  assert.ok(task, 'handoff bgm:8 preparation must be queued on the title barrier');
  f.tick(200060);
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'title-paint').length, 1,
    'banner must paint at the due tick without waiting for the bgm fetch');
  releaseBgm('ok');
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'title-paint').length, 1, 'settled preparation paints no extra frame');
  assert.deepEqual(f.errors, []);
});

function titleBusyFixture(view) {
  const now = { value: 200000 };
  const log = [], errors = [];
  const titleOwner = Object.freeze({ title: true });
  const frame = createBusyFrame({ ready: () => true });
  const c = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 9, nativeTitleFrameLoadOwner: titleOwner,
    session: null, lastSnap: null, halt: false, paused: false,
    paintOwner: { busy: () => false }, applicationMenuOpen: false,
    titleMenu: { state: { view, anim: 0 }, paintIdentity: () => ({}), isCurrentPlan: () => true,
      commitPaint: () => null, consumePaintIntent: () => null, endConfirmRender: () => [] },
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    gameFrame: 10, titleFrame: 20, titleMount: null, TITLE_FRAME_COUNT: 41,
    TITLE_CADENCE_MS: 50, lastTick: 200000, lastPlaytimeTick: 200000, appHidden: false, flashlightPhase: 0,
    rankingOverlay: null, exitOverlay: null, secondary: null,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    playingBgmKey: 'bgm:8', bgmPlayOk: false,
    gate: { isCurrent: (t) => t === 9 },
    gameTouchClock: () => now.value,
    renderer: { generation: 0, invalidate() { this.generation += 1; }, present() {}, font: { drawGlyph() {} } },
    audioOwner: { stopBgm() {}, snapshot: () => ({ bgmKey: 'bgm:8', ok: false, pending: true }) },
    ensureTrack: () => {}, syncChrome() {}, refreshTitleMount() {},
    requestAnimationFrame() {}, notify() {}, reportError: (e) => errors.push(e),
    buildTitleMenuPlan: (state) => ({ owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [] }),
    resolveTitleArt: () => ({}),
    prepareAndPaintMenu: async () => { log.push(['main-paint', now.value]); return 'painted'; },
    drawTitle: async () => { log.push(['title-paint', now.value]); return 'painted'; },
    pack1FrameDelivery: frame,
  });
  installHostInputState(c);
  vm.runInContext(world, c);
  c.nativeFrameLoad = null;
  c.frameLoop.nativeTimer = { period: 50, deadline: null, busy: false, epoch: 0 };
  return { c, log, errors, titleOwner, frame, tick: (v) => { now.value = v; c.frameLoop(v); } };
}

test('S07-02: splash counter-51 handoff paints the title banner at the native cadence with bgm:8 still pending (busy frame)', async () => {
  // HandsOnFrame_Render 0x490cc (counter > 50) -> HandsOnFrame_Finalize
  // 0x49098 -> TitleFrame_SetElementFunc 0x5dd44 loads clip 8 locally and
  // timerCB 0x56874 renders TitleFrame_Render 0x5de7c 50 ms later with no
  // network wait. The port buffers snd/_S_BG_08.ogg during the splash but
  // the handoff's ensureTrack('bgm:8') on the counter-51 frameLoop tick
  // queues its prepare onto nativeFrameLoad; the banner must not wait for
  // it. On the busy frame (nativeTimer started) the afterPaint barrier must
  // be skipped for view 'title' and the barrier preserved for later views.
  const f = titleBusyFixture('title');
  let releaseBgm;
  const bgmGate = new Promise((resolve) => { releaseBgm = resolve; });
  f.c.queueNativeFrameLoad(f.titleOwner, 9, bgmGate, { media: true });
  f.tick(200060);
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'title-paint').length, 1,
    'banner must paint on the due 50 ms tick without waiting for bgm:8');
  assert.equal(f.frame.busy, false, 'busyFrame must be released without waiting');
  assert.equal(f.c.frameLoop.nativeTimer.busy, false, 'timer.busy must be released at the cadence');
  // The preserved barrier still settles and would be awaited by a later main view.
  releaseBgm('ok');
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'title-paint').length, 1, 'settled preparation paints no extra frame');
  assert.deepEqual(f.errors, []);
});

test('S07-02: main view on a busy frame still waits for the in-flight bgm:8', async () => {
  const f = titleBusyFixture('main');
  let releaseBgm;
  const bgmGate = new Promise((resolve) => { releaseBgm = resolve; });
  f.c.queueNativeFrameLoad(f.titleOwner, 9, bgmGate, { media: true });
  f.tick(200060);
  await settle();
  assert.equal(f.log.some((x) => x[0] === 'main-paint'), false, 'main paint must wait for the bgm preparation');
  assert.equal(f.frame.busy, true, 'busyFrame stays held while main waits');
  releaseBgm('ok');
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'main-paint').length, 1, 'main paint proceeds once settled');
  assert.equal(f.frame.busy, false, 'busyFrame released after main settles');
  assert.deepEqual(f.errors, []);
});

test('S07-02: main and later title views still wait for the barrier', async () => {
  const f = titleFixture('main');
  let releaseBgm;
  const bgmGate = new Promise((resolve) => { releaseBgm = resolve; });
  f.c.queueNativeFrameLoad(f.titleOwner, 9, bgmGate, { media: true });
  f.tick(200060);
  await settle();
  assert.equal(f.log.some((x) => x[0] === 'main-paint'), false, 'main paint must wait for the bgm preparation');
  releaseBgm('ok');
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'main-paint').length, 1, 'main paint proceeds once settled');
  assert.deepEqual(f.errors, []);
});

// --- Part B: the 801 KB clip buffers during the splash and is reused ---
// Extracted lazily so this file still loads (and Part A still fails by
// assertion) against a tree without the prefetch seam.
let audioDefs = null;
function loadAudioDefs() {
  if (!audioDefs) audioDefs = extractHostFunctions(source, [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'installFirstGestureHooks', 'createAudioOwner', 'preloadNativeTitleBgm',
  ]).source;
  return audioDefs;
}

function audioFixture({ pack = 1, failPlayer = false } = {}) {
  const players = [], plays = [];
  function Audio(src) {
    if (failPlayer) throw new Error('player unavailable');
    const el = {
      src, readyState: 4, currentTime: 0, volume: 1, loop: false, paused: true, loads: 0,
      onended: null, onerror: null, oncanplaythrough: null,
      play() { plays.push(el); return Promise.resolve(); },
      pause() { el.paused = true; },
      load() { el.loads += 1; },
    };
    players.push(el);
    return el;
  }
  const c = vm.createContext({
    GAME_PACK: { id: pack }, manifest, bgmAudio, Audio,
    notify() {}, noticeSeq: 0, muted: false, sfxEnabled: true,
  });
  vm.runInContext(loadAudioDefs(), c);
  const owner = vm.runInContext('createAudioOwner({ createPlayer: (src) => new Audio(src), notify: () => {}, noticeSeqOf: () => 0 })', c);
  c.audioOwner = owner;
  return { c, owner, players, plays };
}

test('S07-02: the title music buffers during the splash and the handoff reuses it', async () => {
  const { c, owner, players, plays } = audioFixture();
  const entry = bgmAudio(manifest, 8, null);
  assert.ok(entry?.src, 'manifest must carry the title music entry');
  assert.equal(manifest.audioByName.has('snd/_S_BG_08.ogg'), true, 'title music entry must be snd/_S_BG_08.ogg');
  c.preloadNativeTitleBgm();
  assert.equal(players.length, 1, 'exactly one loader element must buffer the title music');
  assert.equal(players[0].src, entry.src);
  assert.equal(players[0].preload, 'auto');
  assert.equal(players[0].loads, 1, 'loader element must start loading without playing');
  assert.equal(plays.length, 0, 'prefetch must never play');
  assert.equal(owner.preloadBgm('bgm:8', entry.src), true, 'duplicate preload coalesces');
  assert.equal(players.length, 1, 'duplicate preload creates no second element');
  // Handoff (production startBgm path via ensureTrack) reuses the element.
  const started = owner.startBgm('bgm:8', entry.src);
  assert.equal(started, 'pending', 'handoff starts the title clip from the buffered element');
  assert.equal(players.length, 1, 'handoff must not create a new player for the buffered clip');
  assert.equal(plays[0], players[0], 'handoff plays the buffered element');
  await settle(10);
  assert.equal(owner.snapshot().ok, true, 'buffered clip settles playing');
});

test('S07-02: packs 2-6 stay inert and failures never raise a boot error', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const { c, players } = audioFixture({ pack });
    c.preloadNativeTitleBgm();
    assert.equal(players.length, 0, `pack ${pack} must not buffer title music`);
  }
  const noEntry = audioFixture();
  noEntry.c.manifest = { audioByName: new Map() };
  noEntry.c.preloadNativeTitleBgm();
  assert.equal(noEntry.players.length, 0, 'missing bgm:8 entry buffers nothing');
  const failing = audioFixture({ failPlayer: true });
  failing.c.preloadNativeTitleBgm();
  assert.equal(failing.players.length, 0, 'a throwing player still buffers nothing');
  // The boot call site is best-effort (try/catch around the prefetch).
  assert.ok(source.includes('try { preloadNativeTitleBgm(); } catch'), 'boot prefetch must be best-effort');
});

test('S07-02: boot wires the bgm:8 prefetch after applyOptionsLive, guarded on bgmEnabled', () => {
  assert.ok(source.indexOf('function preloadNativeTitleBgm') >= 0, 'title bgm prefetch must be defined');
  const calls = source.split('preloadNativeTitleBgm()').length - 1;
  assert.equal(calls, 2, 'preloadNativeTitleBgm must be defined once and called once (in boot)');
  const applyIdx = source.indexOf('applyOptionsLive(profile?.options)');
  assert.ok(applyIdx >= 0, 'boot must apply stored options');
  const preloadIdx = source.indexOf('preloadNativeTitleBgm();', applyIdx);
  assert.ok(preloadIdx > applyIdx, 'title bgm prefetch must run after applyOptionsLive');
  // LoadBGMSound early-out when _bBgmSound == 0: stored BGM OFF must not start the download.
  const fnIdx = source.indexOf('function preloadNativeTitleBgm');
  const fnBody = source.slice(fnIdx, fnIdx + 800);
  assert.ok(fnBody.includes('bgmEnabled') && fnBody.includes('!== true'), 'preload must bail when bgmEnabled is off');
  const guardSlice = source.slice(preloadIdx - 300, preloadIdx + 100);
  assert.ok(guardSlice.includes('bgmEnabled'), 'boot call site must guard on bgmEnabled');
});

test('S07-02: APK pins the handoff rule (0x490cc/0x49098/0x5dd44/0x5dd90/0x5c9d0/0x56874/0x5cabc/0x56778)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) { t.skip('roomofprey1_64bit_v6.apk absent'); return; }
  const apkBytes = fs.readFileSync(apkPath);
  let eocd = apkBytes.length - 22;
  while (eocd >= 0 && apkBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  let elf = null;
  const total = apkBytes.readUInt16LE(eocd + 10);
  let pos = apkBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < total; i += 1) {
    assert.equal(apkBytes.readUInt32LE(pos), 0x02014b50);
    const compSize = apkBytes.readUInt32LE(pos + 20);
    const nameLen = apkBytes.readUInt16LE(pos + 28);
    const extraLen = apkBytes.readUInt16LE(pos + 30);
    const commentLen = apkBytes.readUInt16LE(pos + 32);
    const localOff = apkBytes.readUInt32LE(pos + 42);
    const name = apkBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === 'assets/guest/libroomofprey1.arm32') {
      const localNameLen = apkBytes.readUInt16LE(localOff + 26);
      const localExtraLen = apkBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      elf = apkBytes.subarray(start, start + compSize);
      break;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  assert.ok(elf, 'guest ELF must exist');
  const word = (at) => elf.readUInt32LE(at);
  const bTo = (at, opcode = 0xeb) => {
    const w = word(at);
    assert.equal(w >>> 24, opcode, `branch at ${at.toString(16)}`);
    return at + 8 + ((w << 8) >> 8) * 4;
  };
  // HandsOnFrame_Render 0x490cc: cmp r3,#0x32 (50) then bgt -> Finalize.
  assert.equal(word(0x4918c), 0xe3530032, 'HandsOnFrame_Render cmp counter,#50');
  assert.equal(bTo(0x491a4, 0xea), 0x49098, 'counter>50 must tail-call HandsOnFrame_Finalize');
  // TitleFrame_SetElementFunc 0x5dd44: mov r0,#8, bl SM_loadBgSoundClip.
  assert.equal(word(0x5dd90), 0xe3a00008, 'TitleFrame_SetElementFunc mov r0,#8');
  assert.equal(bTo(0x5dd94), 0x5c9d0, 'clip 8 must load via SM_loadBgSoundClip');
  // timerCB 0x56874: CheckPlayBGM then MyTimer_setTimerAfterPaint (next tick).
  assert.equal(bTo(0x568c8), 0x5cabc, 'timerCB must run CheckPlayBGM');
  assert.equal(bTo(0x568d0), 0x56778, 'timerCB must rearm via MyTimer_setTimerAfterPaint');
});
