// Consolidated unit suite (16 source files): tests/unit/rop2/rop2-slices-s13-24-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent, setSwitchEvent } from '../../../src/game/state.js';
import { createRoP2Boot, rop2DialoguePageView } from '../../../src/packs/rop2/core/boot.js';
import { applyRoP2FrameRateIntent, getRoP2DefaultFrameSliceMs, getRoP2FrameSliceMs, installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs, stageRoP2FrameRateIntent } from '../../../src/packs/rop2/core/cadence.js';
import { applyPointer, createMiniGame, disposeMiniGame, FAIL_SWITCH as ROP2_MG_FAIL_SWITCH, KEY, miniKeyProcClearsLatch, POPUP, SLOT_ART as ROP2_MG_SLOT_ART, stepMiniGame, SUC_SWITCH as ROP2_MG_SUC_SWITCH } from '../../../src/packs/rop2/core/minigames/index.js';
import { TIMING_OFF } from '../../../src/packs/rop2/core/minigames/timing.js';
import { decodeRunSave, encodeRunSave } from '../../../src/packs/rop2/core/saves.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { decodeRoP2Function, loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame, validateRoP2MinigameArt } from '../../../src/packs/rop2/render/minigame.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { rop2TextBoxWrapWidth } from '../../../src/packs/rop2/render/text.js';
import { createRoP2AudioAdapter } from '../../../src/packs/rop2/ui/host/audio.js';
import { resolveRoP2InstalledElementOwner } from '../../../src/packs/rop2/ui/host/index.js';
import { createRoP2KeyLatch, rop2GameFrameKeyReleased, rop2MiniGameKeyPressed, rop2MiniGameKeyReleased, rop2MiniGameProcessFrame, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { ROP2_KEY, ROP2_NOKEY, rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/ui/keys.js';
import { isPointInRoP2Zone, ROP2_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { createRealRoP2HostContext } from '../../helpers/rop2-mini-host.js';
import { appSrc as __imp_0_appSrc, drive, flush, listenerSource, makeHost, pumpAt } from '../../helpers/rop2-s13-r2-host.js';
import { timedHost } from '../../helpers/rop2-s13-r4-host.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs, { existsSync, readFileSync } from 'node:fs';
import fsp from 'node:fs/promises';
import path, { dirname, resolve } from 'node:path';
import test from 'node:test';
import { setImmediate } from 'node:timers';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(() => setActiveRoP2PatchPolicy(null));
    }
    setActiveRoP2PatchPolicy(null);
    return res;
  } catch (err) {
    setActiveRoP2PatchPolicy(null);
    throw err;
  }
}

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

// --- tests/rop2-s13-r2-01-hide-tail.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r2-01-hide-tail", async () => {
/** S13-R2-01: Backgrounding keeps the visible interval the frame owner has not
 *  sampled yet. GameFrame_HideNotify @0x43158 runs SM_StopSound,
 *  GameFrame_PlaytimePause(1) @0x42f98 (banks now-start @0x42fd4..0x42ff8) and
 *  GameFrame_TimerPause(1) @0x430c0; MiniGame_SetElementFunc @0x67d40 installs
 *  that pair and MiniGame_TimerPause @0x64ccc is never called from it, so the
 *  timed ctx clock that MiniGame_Timing_drawTimer @0x65d2c samples live
 *  (@0x660b0..0x660dc) counts every ms from the intro dismissal. */

test('S13-R2-01: a background hide banks the visible interval since the last admitted frame (GameFrame_HideNotify @0x43158, PlaytimePause @0x42fd4..0x42ff8, Timing_drawTimer @0x660b0)', async () => {
  const h = await makeHost(4);
  h.setNow(1000);
  await h.mount();
  // Arm (1000), first admitted frame (1050), key latched before the intro
  // dismissal frame (1100), then one PLAY frame (1150) = the last visible sample.
  await drive(h, [[1000], [1050], [1060, KEY.OK], [1100], [1150]]);
  const mini = h.getMini();
  assert.equal(mini.state.popup, POPUP.PLAY, 'the intro was dismissed: the countdown runs');
  const duration = mini.state.timer.durationMs;
  const clockAtLastFrame = mini.clockMs;
  const playAtLastFrame = h.session.game.playTimeMs;

  h.setNow(1175); // hide 25 ms after the last frame sample
  h.onHide();
  const showAt = 1175 + 5000;
  h.setNow(showAt);
  h.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  await pumpAt(h, showAt);
  await pumpAt(h, showAt + 50); // first resumed frame, 50 ms after the show
  const frameAt = showAt + 50;

  // The live clock is continuous except for nothing: now - start everywhere.
  assert.equal(h.getMini().clockMs - clockAtLastFrame, frameAt - 1150,
    'ctx clock = every ms from the last frame sample to the first resumed frame (tail + hidden gap + frame)');
  // Playtime is paused by the hide: only the visible tail (25) and the
  // post-show interval (50) are banked, never the 5000 ms hidden gap.
  assert.equal(h.session.game.playTimeMs - playAtLastFrame, 25 + 50,
    'PlaytimePause(1) banks now-start at the hide, including the 25 ms after the last frame');
  assert.ok(duration > 0);
});

test('S13-R2-01: the unsampled tail moves the countdown failure boundary (secs==0 -> SetPop(2) @0x65fb4..0x660a0)', async () => {
  const h = await makeHost(4);
  h.setNow(1000);
  await h.mount();
  await drive(h, [[1000], [1050], [1060, KEY.OK], [1100], [1150]]);
  const mini = h.getMini();
  const duration = mini.state.timer.durationMs;
  // The intro was dismissed by the frame at 1100: native elapsed = now - 1100.
  const showAt = 1100 + duration + 1 - 50; // the first resumed frame lands 1 ms past the deadline
  h.setNow(1175);
  h.onHide();
  h.setNow(showAt);
  h.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  await pumpAt(h, showAt);
  await pumpAt(h, showAt + 50);
  assert.equal(h.getMini().state.popup, POPUP.FAILURE,
    'elapsed (duration+1) reaches secs==0 on the first frame after the show, like the live-clock draw');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-r2-02-first-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r2-02-first-timer", async () => {
/** S13-R2-02: MainFrame_ShowNotify @0x5c048 runs the element show callback and
 *  then MyTimer_setTimer @0x68c04, which arms the FIRST resumed callback with a
 *  10 ms delay (CUSTOM_extSetTimer r2=10 @0x68c34..0x68c44) before @0x68c50
 *  selects the 50 ms period for the following re-arms; timerLoop @0x80a48
 *  admits a timer when now+10 > deadline (@0x80a98..0x80aa8). */

test('S13-R2-02: the first frame after ShowNotify is armed with the 10 ms MyTimer_setTimer delay (@0x68c34..0x68c44), then 50 ms', async () => {
  const h = await makeHost(4);
  h.setNow(1000);
  await h.mount();
  await drive(h, [[1000], [1050], [1100]]);
  h.setNow(1120);
  h.onHide();
  h.setNow(2000);
  h.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  const admitted = await h.sandbox.rop2FrameOwnerOnce(2000);
  assert.equal(admitted, false, 'resumed host frame at arm ms is not admitted');
  assert.equal(h.sandbox.rop2FrameDue, 2010, 'first callback deadline = show + 10 ms');
  assert.equal(h.sandbox.getRoP2FrameSliceMs(), 50, 'the following cadence is the forced 50 ms period');
  const slicesBefore = h.getMini().slices;
  const clockBefore = h.getMini().clockMs;
  await pumpAt(h, 2001); // now+10 > 2010: timerLoop @0x80a98 admits it
  assert.equal(h.getMini().slices, slicesBefore + 1, 'the first resumed frame is eligible 1 ms after the show');
  assert.equal(h.getMini().clockMs - clockBefore, 1, 'its interval is sampled from the show instant');
  assert.ok(h.sandbox.rop2FrameDue >= 2001 + 10, 'the next timer is the ordinary re-arm');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-r2-03-loader-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r2-03-loader-input", async () => {
      const appSrc = __imp_0_appSrc;
/** S13-R2-03: LoadFrame_SetElementFunc @0x5b53c installs MainFrame_NullKey for
 *  both key callbacks; LoadFrame_Process @0x5b6f8 runs MiniGame_LoadRes @0x5b760
 *  and LoadFrame_Finalize @0x5b6b8 (MiniGame_SetElementFunc) and the first
 *  MiniGame_Render in ONE timerCB (@0x68c80/@0x68c84), so that first render
 *  always sees NOKEY / no touch. */

test('S13-R2-03: a key before the loader handoff frame is discarded (LoadFrame_SetElementFunc @0x5b53c NullKey; first MiniGame_Render sees NOKEY)', async () => {
  const h = await makeHost(2);
  await pumpAt(h, 1000); // arms the first timer; LoadFrame still owns the callbacks until 1050
  assert.equal(h.getMini(), null, 'the loadWhat-6 callback has not run yet');
  const keydown = vm.runInContext(`(${listenerSource(appSrc)})`, h.context);
  const press = (key) => keydown({ key, target: null, preventDefault() {}, stopPropagation() {} });

  press('Enter');
  assert.match(h.canvas.dataset.rop2SoftkeyTap, /minigame-load:null-key$/, 'the loader owns the keypad');
  assert.equal(h.rop2KeyLatch.code, ROP2_NOKEY, 'nothing was latched');
  await pumpAt(h, 1050); // loadWhat-6 callback: MiniGame_LoadRes + Finalize + first MiniGame_Render
  assert.ok(h.getMini(), 'the loadWhat-6 callback mounted the minigame');
  assert.equal(h.getMini().state.popup, POPUP.INTRO, 'the first frame saw NOKEY: the intro card is still up');

  press('Enter'); // after the loadWhat-6 callback the minigame element owns the keypad
  assert.match(h.canvas.dataset.rop2SoftkeyTap, /:minigame$/, 'now latched by MiniGame_KeyPressed');
  await pumpAt(h, 1100);
  assert.equal(h.getMini().state.popup, POPUP.PLAY, 'the next frame dismisses the intro');
});

test('S13-R2-03: a tap before the loader handoff frame is dropped (MainFrame_NullPoint), the key release too', async () => {
  const h = await makeHost(2);
  await pumpAt(h, 1000); // arms the first timer; LoadFrame still owns the callbacks until 1050
  assert.equal(h.getMini(), null);
  await h.sandbox.routeRoP2LogicalTap(5, 5);
  assert.match(h.canvas.dataset.rop2SoftkeyTap, /minigame-load:null-touch$/);
  assert.equal(rop2TakeTouchPoint(h.rop2KeyLatch), null, 'no point was stored');
  // LoadFrame installs MainFrame_NullKey for the release as well: a key that
  // was already latched stays latched across a release in the loader window.
  rop2MiniGameKeyPressed(h.rop2KeyLatch, 0x39);
  assert.equal(h.sandbox.rop2KeyReleaseRoute(), 'minigame-load');
  assert.equal(h.rop2KeyLatch.code, 0x39, 'the release was a no-op');
  await pumpAt(h, 1050); // loadWhat-6 callback mounts the minigame and draws its first INTRO frame
  assert.equal(h.getMini().state.popup, POPUP.INTRO, 'the first frame saw no touch');
  await h.sandbox.routeRoP2LogicalTap(5, 5);
  assert.match(h.canvas.dataset.rop2SoftkeyTap, /minigame:touch-pending$/, 'the minigame owns touch after the loadWhat-6 callback');
  assert.equal(h.sandbox.rop2KeyReleaseRoute(), 'minigame', 'and the release reaches MiniGame_KeyReleased');
  assert.equal(h.rop2KeyLatch.code, ROP2_NOKEY);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-r2-06-result-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r2-06-result-playtime", async () => {
/** S13-R2-06: MiniGame_ExitMiniGame @0x67ee8 pauses only the chapter clock
 *  (TimerPause(1) @0x67f24); GameFrame_PlaytimePause @0x42f98 has no MiniGame or
 *  LoadFrame caller (callers: EventMgr_Render, Show/HideNotify, GameFrame_KeyProc,
 *  GameFrame_Process, QuikSave_OnMsgOpen), so _lPlayTime (saved by
 *  GameData_SaveGame @0x41994) includes the result-dismissal frame. */

test('S13-R2-06: the result-dismissal frame is banked into play time (ExitMiniGame @0x67ee8 pauses only the chapter; PlaytimePause @0x42f98 has no minigame caller)', async () => {
  const h = await makeHost(7);
  h.setNow(1000);
  await h.mount();
  const before = h.session.game.playTimeMs;
  // Frame 1: OK dismisses the intro (PLAY). Frame 2: CLR is a real
  // ExitMiniGame(0) (KeyProc @0x68124..0x6812c) and ends the element.
  h.key(KEY.OK);
  h.sandbox.rop2GameSlice(50);
  assert.equal(h.getMini().state.popup, POPUP.PLAY);
  h.key(KEY.CLR);
  h.sandbox.rop2GameSlice(50);
  await flush();
  assert.equal(h.getMini(), null, 'the element ended on that frame');
  assert.equal(h.session.game.playTimeMs - before, 100,
    'both frames, the dismissal frame included, are continuous play time');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-r2-v01-loader-hide.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r2-v01-loader-hide", async () => {
/** S13-V01 (reproduce-original, marker P2-S13-R2-V01): LoadFrame_SetElementFunc
 *  @0x5b53c passes MainFrame_Null for BOTH lifecycle callbacks and
 *  MiniGame_LoadMiniGame @0x67ce0 pauses only the chapter timer, so a hide during
 *  the op20 loader never calls GameFrame_PlaytimePause(1): the hidden interval is
 *  later banked into _lPlayTime (@0x42fd4..0x42ff8). */

test('S13-V01 (original bug P2-S13-R2-V01): hiding during the op20 loader banks the hidden interval into play time (LoadFrame Null lifecycle @0x5b53c)', async () => {
  // (a) genuine pre-loading LoadFrame interval (before loadWhat-6 mountRoP2Minigame runs)
  const a = await makeHost(2, { artDelivery: 'deferred' });
  a.setNow(1000);
  assert.equal(a.getMini(), null, 'the loader still owns the frame');
  assert.equal(a.sandbox.rop2MiniMounting, false, 'the loadWhat-6 callback has not started');
  const playA = a.session.game.playTimeMs;
  a.setNow(1100);
  a.onHide();
  a.setNow(11100);
  a.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  await a.sandbox.rop2FrameOwnerOnce(11100);
  assert.equal(a.session.game.playTimeMs - playA, 10000,
    'MainFrame_Null hide/show leave the inherited play clock running: the 10 s hidden interval is banked');

  // (b) S14-02: once the loadWhat-6 resource-loading callback starts, a hide
  // queued during loading executes after MiniGame_SetElementFunc installs
  // GameFrame_HideNotify, sampling callback execution time (1350) and excluding
  // the 10 s hidden interval [1350, 11350].
  const b = await makeHost(2, { artDelivery: 'deferred' });
  b.setNow(1000);
  b.mount();
  await flush();
  const playB = b.session.game.playTimeMs;
  b.setNow(1100);
  b.onHide();
  assert.equal(Boolean(b.sandbox.rop2.playtimePaused), false, 'hide is deferred until resource loading finishes');
  b.setNow(1350);
  await b.deliverArt({ bg: null });
  await flush();
  assert.ok(b.getMini(), 'art completed in the background');
  assert.equal(b.sandbox.rop2.playtimePaused, true, 'GameFrame_HideNotify ran at art completion');
  b.setNow(11350);
  b.onShow();
  await b.sandbox.rop2FrameOwnerOnce(11350);
  assert.equal(b.session.game.playTimeMs - playB, 350,
    'GameFrame_HideNotify samples completion time (350 ms) and pauses playtime across the 10 s hidden interval');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-r3-01-exit-cadence.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r3-01-exit-cadence", async () => {
      const ROP2_MG_POPUP = POPUP;
/** S13-R3-01 — dismissing a minigame result keeps the inherited live frame
 *  period across LoadFrame(4) and any origin-room entry event until
 *  GameFrame_SetElementFunc restores the saved game-speed default.
 *
 *  Native libroomofprey2.arm32:
 *   - MainFrame_Initialize @0x5c108 copies _iOptionSpeed_Set1 @0x8d488
 *     ([7, 10, 13, 16, 19] FPS) into _iOptionSpeed; OptMenu_setValue
 *     @0x467f8..0x46808 calls MyTimer_changeDefaultFps @0x68b0c, storing the
 *     chosen FPS into [_mTimer+0x10] without touching the live period [_mTimer+8].
 *   - MainFrame_ShowNotify @0x5c048 calls MyTimer_setTimer @0x68c04 (@0x5c078),
 *     which arms 10 ms and tail-branches at @0x68c50 to MyTimer_setFrameRateMenu
 *     @0x68b4c (20 FPS -> 50 ms in [_mTimer+8]).
 *   - MiniGame_ExitMiniGame @0x67ee8 sets the SUC/FAIL switch (@0x41c14), pauses
 *     the chapter clock (@0x67f28 -> GameFrame_TimerPause @0x430c0), copies
 *     _curMapNum to _mapToLoad (@0x67f40..0x67f44), calls LoadFrame_setLoadWhat(4)
 *     @0x5b598 (@0x67f48), and tail-branches to MiniGame_Finalize @0x67db4
 *     (@0x67f50). Neither MiniGame_ExitMiniGame, LoadFrame_setLoadWhat,
 *     LoadFrame_Process (@0x5b6f8 arm 4 @0x5b7dc), nor MiniGame_Finalize touches
 *     _mTimer.
 *   - MyTimer_setFrameRateDefault @0x68b2c has a single caller in the entire ELF:
 *     GameFrame_SetElementFunc+0x10 @0x43304. EventMgr_onMsgMapLoaded @0x3fe50
 *     calls EventMgr_onMsgMapEvent @0x3fe14 (@0x3fe54); when an origin-room entry
 *     event starts (r0 != 0), @0x3fe60 returns without calling
 *     GameFrame_SetElementFunc, so both the kind-4 loader callback and the entire
 *     entry event run at the inherited 50 ms until EventMgr_tickEvent finishes
 *     and calls GameFrame_SetElementFunc @0x432f4. When no entry event starts
 *     (r0 == 0), @0x3fe68 tail-branches to GameFrame_SetElementFunc @0x432f4 on
 *     that loader callback.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const assetsDir = path.join(ROOT, 'public', 'assets2');
const manifestJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));
const manifest = loadManifest(manifestJson, 'http://127.0.0.1/');
const imageMetaBySrc = new Map();
for (const img of manifest.imageById.values()) {
  imageMetaBySrc.set(img.src, img);
  const relIdx = String(img.src).indexOf('assets2/');
  if (relIdx >= 0) imageMetaBySrc.set(String(img.src).slice(relIdx), img);
}

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

function extractPack2KeydownHandler(src) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      handlers.push(src.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  const handler = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  if (!handler) throw new Error('missing pack-2 keydown handler in src/app.js');
  return handler;
}

function makeFakeContext(canvas) {
  return {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: false,
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    arc() {},
    fill() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    fillText() {},
    putImageData() {},
    getImageData(_x, _y, w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    createImageData(w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

const flushAsync = async () => {
  for (let i = 0; i < 24; i += 1) await Promise.resolve();
};

function resetCadence() {
  applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 20, periodMs: 50 });
  setRoP2FrameSliceMs(50);
  restoreRoP2DefaultFrameSliceMs();
}

function vaToOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue; // PT_LOAD
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in any PT_LOAD segment`);
}

async function createHostHarness({ startClock = 10000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = makeFakeContext(canvas);
  const cache = new Map();

  const resolveDims = (src) => {
    const key = String(src);
    const direct = imageMetaBySrc.get(key);
    if (direct) return { width: direct.width, height: direct.height };
    const idx = key.indexOf('assets2/');
    if (idx >= 0) {
      const hit = imageMetaBySrc.get(key.slice(idx));
      if (hit) return { width: hit.width, height: hit.height };
    }
    return { width: 16, height: 16 };
  };

  const renderer = {
    ctx,
    cache,
    present() {},
    loadImage: (src) => {
      const key = String(src);
      if (cache.has(key)) return cache.get(key);
      const { width, height } = resolveDims(key);
      const img = { width, height, px: new Uint8ClampedArray(width * height * 4) };
      const p = Promise.resolve(img);
      cache.set(key, p);
      return p;
    },
  };

  const rop2 = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();

  const fnNames = [
    'rop2InstalledElementOwner',
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
    'rop2GameFrameOwnsKeys',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrame',
    'rop2EventTouchFrameHead',
    'rop2PollRoomTimerAfterInput',
    'rop2MiniKeyForEvent',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'ensureRoP2MiniArt',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'abortRoP2Minigame',
    'paintRoP2MiniFrame',
    'rop2RepaintAfterTap',
    'rop2RepaintScheduled',
    'rop2RepaintNow',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2ResumeInputFrameDone',
    'rop2FrameOwnerOnce',
    'rop2Pump',
    'rop2OnAppHide',
    'rop2OnAppShow',
  ];
  const decls = extractDeclarations(appSrc, fnNames);
  const keydownCode = extractPack2KeydownHandler(appSrc);

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    JSON,
    Promise,
    Set,
    Uint8Array,
    gate: { isCurrent: () => true },
    token: 1,
    hostCtx: { gameTickMs: 50 },
    canvas,
    renderer,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    resolveRoP2InstalledElementOwner,
    ROP2_NOKEY,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    ROP2_MG_SLOT_ART,
    ROP2_DRAW_BACK: {},
    parseSpriteRecord,
    getSwitchEvent,
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    describeRoP2MinigameDraw,
    validateRoP2MinigameArt,
    paintRoP2Minigame,
    rop2KeyLatch: keyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2MiniGameKeyPressed,
    rop2MiniGameProcessFrame,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    requestAnimationFrame: () => {},
    rop2Session: {
      minigameCreateCtx: (slot) => rop2.session.minigameCreateCtx(slot),
      minigameResolve: (pack) => rop2.session.resolveMinigame(pack),
      minigameAdvanceClock: (deltaMs, tailClock) => rop2.session.advanceGameClock(deltaMs, 1, tailClock),
    },
    rop2VmFn: (name) => rop2.session[name],
    rop2HostArt: { font: null },
    ensureRoP2HostArt: async () => ({ font: null }),
    rop2TimerArt: null,
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2ResumeInputFrameDone: () => {},
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2EventReturnFrame: false,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2MenuKeyConsumed: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: { mapId: 5, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '5:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2MenuLoading: null,
    rop2OptOverlay: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2InputLive: () => !sandbox.rop2AppHidden,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2QuickMenuArtBlocked: () => false,
    rop2Menu: { isOpen: () => false, networkHide: () => {} },
    rop2Qm: { open: false },
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {} },
    rop2Host: {
      audio: { handle: () => {}, suspend: () => {}, noteGesture: () => {} },
      title: { tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false, hideNotify: () => {}, networkHide: () => {} },
      select: { tick: () => {}, paint: () => {}, invalidate: () => {}, handlePointer: () => 'none' },
      acquisition: {
        tick: () => {},
        paint: () => {},
        handlePointer: () => {
          rop2.session.dismissPopup();
          return 'dismiss';
        },
      },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    document: { getElementById: () => null },
    paintRoP2Overlays: () => {},
    publishRoP2BandAudit: () => {},
    rop2MovieSkipArm: async () => 'start-skip',
    rop2PublishWorldGate: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (c) => ({ cursor: c, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle';
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext([...decls.values()].join('\n\n'), sandbox);
  const keydown = vm.runInContext(`(${keydownCode})`, sandbox);

  const pressKey = (key) => {
    keydown({
      key,
      target: null,
      preventDefault() {},
      stopPropagation() {},
    });
  };

  const stepFrame = async (dtMs) => {
    clock += dtMs;
    const admitted = await sandbox.rop2FrameOwnerOnce(clock);
    await flushAsync();
    return admitted;
  };

  return {
    rop2,
    session: rop2.session,
    canvas,
    sandbox,
    pressKey,
    stepFrame,
    getClock: () => clock,
    setClock: (v) => { clock = v; },
  };
}

test('S13-R3-01 ELF words: MiniGame_ExitMiniGame and LoadFrame_setLoadWhat never touch _mTimer; MyTimer_setFrameRateDefault has sole caller GameFrame_SetElementFunc+0x10', () => {
  const u32 = (va) => BIN.readUInt32LE(vaToOff(BIN, va));
  const blTarget = (va, word) => ((va + 8) + (((word & 0x00ffffff) << 8) >> 6)) >>> 0;

  // _iOptionSpeed_Set1 @0x8d488: [7, 10, 13, 16, 19] FPS -> [142, 100, 76, 62, 52] ms
  const speedOff = vaToOff(BIN, 0x8d488);
  assert.deepEqual([...BIN.subarray(speedOff, speedOff + 5)], [7, 10, 13, 16, 19]);
  // OptMenu_setValue @0x46808 -> bl MyTimer_changeDefaultFps @0x68b0c
  assert.equal(blTarget(0x46808, u32(0x46808)), 0x68b0c);

  // MainFrame_ShowNotify @0x5c078 -> bl MyTimer_setTimer @0x68c04; @0x68c50 -> b MyTimer_setFrameRateMenu @0x68b4c (20 FPS)
  assert.equal(blTarget(0x5c078, u32(0x5c078)), 0x68c04);
  assert.equal(u32(0x68c50) >>> 24, 0xea, '0x68c50 is unconditional branch');
  assert.equal(blTarget(0x68c50, u32(0x68c50)), 0x68b4c);
  assert.equal(u32(0x68b4c), 0xe3a00014, '0x68b4c: mov r0, #20 (50 ms menu rate)');
  assert.equal(u32(0x68b50), 0xe3a01000, '0x68b50: mov r1, #0');

  // MiniGame_ExitMiniGame @0x67ee8..0x67f50: TimerPause(1), LoadFrame_setLoadWhat(4), b MiniGame_Finalize
  assert.equal(blTarget(0x67f28, u32(0x67f28)), 0x430c0, '0x67f28: bl GameFrame_TimerPause');
  assert.equal(u32(0x67f34), 0xe3a00004, '0x67f34: mov r0, #4');
  assert.equal(blTarget(0x67f48, u32(0x67f48)), 0x5b598, '0x67f48: bl LoadFrame_setLoadWhat');
  assert.equal(u32(0x67f50) >>> 24, 0xea, '0x67f50: tail b MiniGame_Finalize');
  assert.equal(blTarget(0x67f50, u32(0x67f50)), 0x67db4);
  for (let va = 0x67ee8; va <= 0x67f78; va += 4) {
    const w = u32(va);
    if ((w & 0x0e000000) === 0x0a000000 && (w >>> 28) !== 0xf) {
      const tgt = blTarget(va, w);
      assert.equal(tgt >= 0x68ad4 && tgt < 0x68c60, false, `MiniGame_ExitMiniGame @0x${va.toString(16)} must not call MyTimer`);
    }
  }

  // LoadFrame_setLoadWhat @0x5b598..0x5b5b8: LoadFrame_Initialize + tail LoadFrame_SetElementFunc
  assert.equal(blTarget(0x5b5b0, u32(0x5b5b0)), 0x5b45c);
  assert.equal(blTarget(0x5b5b8, u32(0x5b5b8)), 0x5b53c);

  // EventMgr_onMsgMapLoaded @0x3fe50..0x3fe68: returns at 0x3fe60 if entry event started, else b GameFrame_SetElementFunc
  assert.equal(blTarget(0x3fe54, u32(0x3fe54)), 0x3fe14, '0x3fe54: bl EventMgr_onMsgMapEvent');
  assert.equal(u32(0x3fe58), 0xe3500000, '0x3fe58: cmp r0, #0');
  assert.equal(u32(0x3fe5c), 0x0a000000, '0x3fe5c: beq #0x3fe64');
  assert.equal(u32(0x3fe60), 0xe8bd8010, '0x3fe60: pop {r4, pc} (keeps inherited period across entry event)');
  assert.equal(blTarget(0x3fe68, u32(0x3fe68)), 0x432f4, '0x3fe68: b GameFrame_SetElementFunc');

  // Scan the entire code range for BL/B to MyTimer_setFrameRateDefault @0x68b2c: sole caller is @0x43304
  const callers = [];
  for (let va = 0x2e000; va < 0x84000; va += 4) {
    const w = u32(va);
    if ((w & 0x0e000000) === 0x0a000000 && (w >>> 28) !== 0xf) {
      if (blTarget(va, w) === 0x68b2c) callers.push(va);
    }
  }
  assert.deepEqual(callers, [0x43304], 'GameFrame_SetElementFunc+0x10 @0x43304 is the sole caller of MyTimer_setFrameRateDefault @0x68b2c');
});

test('S13-R3-01 shipped Scene 5 slot-2 exit: inherited 50 ms persists across resolveRoP2Minigame, LoadFrame(4), and every entry-event slice until GameFrame idle restores 142 ms', async () => {
  try {
    const h = await createHostHarness({ startClock: 10000 });
    const { rop2, session, sandbox, pressKey, stepFrame, getClock } = h;

    // Player selected speed option 0 (7 FPS = 142 ms) and entered Scene 5 idle.
    stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 });
    assert.equal(getRoP2DefaultFrameSliceMs(), 142);

    rop2.enterScene(5);
    await rop2.renderRoom({ gameFrame: true, ptone: false });
    let guard = 0;
    while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 200) {
      guard += 1;
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(0);
      else session.tick(50);
    }
    assert.equal(session.wait, null);
    installRoP2DefaultFrameRate();
    assert.equal(getRoP2FrameSliceMs(), 142, 'GameFrame idle installed saved 142 ms period');

    // A hide/show before or during the minigame forces live 50 ms while saved default stays 142 ms
    // (MainFrame_ShowNotify @0x5c078 -> MyTimer_setTimer @0x68c04 -> MyTimer_setFrameRateMenu @0x68b4c).
    sandbox.rop2OnAppHide();
    h.setClock(10200);
    sandbox.rop2OnAppShow();
    // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
    await sandbox.rop2FrameOwnerOnce(10200);
    assert.equal(getRoP2FrameSliceMs(), 50, 'ShowNotify forced live 50 ms');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'saved default remains 142 ms');

    // Inspect hotspot 8 in Scene 5 to reach op20 (slot 2 lock) and park on wait='minigame'.
    assert.equal(session.inspect(8), true, 'Scene 5 lock hotspot event 8 dispatches');
    guard = 0;
    while (session.wait !== 'minigame' && guard < 60) {
      guard += 1;
      if (session.wait === 'dialogue') session.advanceDialogue();
      else assert.equal(await stepFrame(50), true);
    }
    assert.equal(session.wait, 'minigame');

    // LoadFrame(6) callback mounts and paints the slot-2 intro popup.
    assert.equal(await stepFrame(50), true);
    assert.ok(sandbox.rop2Mini, 'slot-2 minigame mounted');
    assert.equal(sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO);

    // Advance one minigame frame, dismiss intro, and enter 1-1-1 + OK -> failure result popup
    // (which re-enters Scene 5's entry event and drains back to GameFrame idle).
    assert.equal(await stepFrame(50), true);
    pressKey('Enter');
    assert.equal(await stepFrame(50), true);
    assert.equal(sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY);

    for (const key of ['1', '1', '1', 'Enter']) {
      pressKey(key);
      assert.equal(await stepFrame(50), true);
    }
    assert.equal(sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.FAILURE, '1-1-1 + OK reached slot-2 failure result popup');
    assert.equal(getRoP2FrameSliceMs(), 50);

    // Dismiss the result popup through the real keydown + rop2FrameOwnerOnce callback.
    pressKey('Enter');
    const dismissClock = getClock() + 50;
    h.setClock(dismissClock);
    assert.equal(await sandbox.rop2FrameOwnerOnce(dismissClock), true, 'result-dismissal callback ran');
    await flushAsync();

    // MiniGame_ExitMiniGame @0x67ee8 staged LoadFrame(4) WITHOUT touching _mTimer:
    // live period MUST stay 50 ms and rop2FrameDue MUST be armed 50 ms out (not 142 ms).
    assert.equal(sandbox.rop2Mini, null);
    assert.equal(session.wait, 'loader');
    assert.deepEqual(session.pendingLoader, {
      kind: 4,
      targetMapId: 5,
      originMapId: 5,
      reason: 'minigame-exit',
    });
    assert.equal(getRoP2FrameSliceMs(), 50, 'resolveRoP2Minigame must keep inherited 50 ms live period');
    assert.equal(sandbox.rop2FrameDue - dismissClock, 50, 'LoadFrame(4) callback scheduled at 50 ms, not saved 142 ms');

    // Next 50 ms callback runs LoadFrame_Process(4) -> EventMgr_onMsgMapLoaded @0x3fe50.
    // Scene 5 starts an origin-room entry event (r0 != 0 -> @0x3fe60 returns before GameFrame_SetElementFunc),
    // so live period MUST stay 50 ms across the loader callback AND every frame of the entry event.
    assert.equal(await stepFrame(50), true, 'LoadFrame(4) callback admitted 50 ms after result dismissal');
    const postLoaderSnap = session.snapshot();
    assert.equal(postLoaderSnap.wait !== null || (postLoaderSnap.queue?.length ?? 0) > 0, true,
      'Scene 5 entry event started on LoadFrame(4) completion');
    assert.equal(getRoP2FrameSliceMs(), 50, 'LoadFrame(4) into entry event must keep inherited 50 ms');
    assert.equal(sandbox.rop2FrameDue - getClock(), 50, 'first entry-event callback scheduled at 50 ms');

    let entryEventFrames = 0;
    while (session.wait !== null || (session.funcQueue?.length ?? 0) > 0) {
      entryEventFrames += 1;
      assert.ok(entryEventFrames < 800, `Scene 5 entry event must terminate (wait=${session.wait}, q=${session.funcQueue?.length}, paintPending=${rop2.isScenePaintPending?.()}, err=${h.canvas.dataset.rop2HostError ?? 'none'})`);
      assert.equal(getRoP2FrameSliceMs(), 50, `entry-event frame ${entryEventFrames}: live period remains 50 ms`);
      if (session.wait === 'dialogue' || session.wait === 'popup') {
        rop2SetTouchPoint(sandbox.rop2KeyLatch, 120, 200);
      } else if (session.wait === 'select') {
        session.respondSelect(0);
      }
      assert.equal(await stepFrame(50), true, `entry-event frame ${entryEventFrames}: callback admitted at 50 ms`);
      const snapNow = session.snapshot();
      if (snapNow.wait !== null || (snapNow.queue?.length ?? 0) > 0) {
        assert.equal(getRoP2FrameSliceMs(), 50, `entry-event frame ${entryEventFrames}: still 50 ms while EventMgr owns`);
        assert.equal(sandbox.rop2FrameDue - getClock(), 50, `entry-event frame ${entryEventFrames}: next slice armed at 50 ms`);
      }
    }

    assert.ok(entryEventFrames >= 2, 'Scene 5 entry event spanned multiple scheduled frames');
    // GameFrame_SetElementFunc @0x43304 ran on the slice that drained the entry event to idle:
    assert.equal(getRoP2FrameSliceMs(), 142, 'GameFrame_SetElementFunc @0x43304 restores saved 142 ms on idle return');
    assert.equal(sandbox.rop2FrameDue - getClock(), 142, 'first GameFrame idle callback is armed at saved 142 ms');
  } finally {
    resetCadence();
  }
});

test('S13-R3-01 no-entry-event room & abort: LoadFrame(4) still waits 50 ms before EventMgr_onMsgMapLoaded @0x3fe68 restores 142 ms, and abortRoP2Minigame never restores cadence', async () => {
  try {
    // Shipped Scene 10 has no entry event on load: EventMgr_onMsgMapEvent @0x3fe14 returns 0,
    // so EventMgr_onMsgMapLoaded @0x3fe68 tail-calls GameFrame_SetElementFunc on the
    // LoadFrame(4) callback itself — AFTER that callback waited 50 ms (not 142 ms).
    const h = await createHostHarness({ startClock: 20000 });
    const { rop2, session, sandbox, pressKey, stepFrame, getClock } = h;
    rop2.enterScene(10);
    await rop2.renderRoom({ gameFrame: true, ptone: false });
    assert.equal(session.wait, null);
    assert.equal(session.funcQueue?.length ?? 0, 0);

    stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 });
    setRoP2FrameSliceMs(50);

    // 1. abortRoP2Minigame preserves inherited 50 ms for any via reason.
    session.pendingRequest = { type: 'minigame', slot: 2 };
    session.wait = 'minigame';
    assert.equal(await stepFrame(50), true);
    assert.ok(sandbox.rop2Mini);
    assert.equal(sandbox.abortRoP2Minigame('error'), true);
    assert.equal(getRoP2FrameSliceMs(), 50, 'abortRoP2Minigame never calls MyTimer_setFrameRateDefault');

    // 2. Normal success exit (9-6-1 + OK) into Scene 10 (no entry event):
    session.pendingRequest = { type: 'minigame', slot: 2 };
    session.wait = 'minigame';
    assert.equal(await stepFrame(50), true);
    assert.equal(await stepFrame(50), true);
    pressKey('Enter');
    assert.equal(await stepFrame(50), true);
    for (const key of ['9', '6', '1', 'Enter']) {
      pressKey(key);
      assert.equal(await stepFrame(50), true);
    }
    assert.equal(sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.SUCCESS);

    pressKey('Enter');
    assert.equal(await stepFrame(50), true, 'result dismissal staged LoadFrame(4)');
    assert.equal(getSwitchEvent(session.game, ROP2_MG_SUC_SWITCH[2]), 1, 'slot-2 success switch 53 set');
    assert.equal(session.wait, 'loader');
    assert.equal(getRoP2FrameSliceMs(), 50, 'still 50 ms while LoadFrame(4) is pending');
    assert.equal(sandbox.rop2FrameDue - getClock(), 50, 'LoadFrame(4) callback armed 50 ms out, not 142 ms');

    // LoadFrame(4) callback reloads Scene 10, sees no entry event, and calls GameFrame_SetElementFunc (@0x3fe68).
    assert.equal(await stepFrame(50), true, 'LoadFrame(4) callback runs at +50 ms');
    assert.equal(session.wait, null);
    assert.equal(getRoP2FrameSliceMs(), 142, 'EventMgr_onMsgMapLoaded @0x3fe68 -> GameFrame_SetElementFunc restores 142 ms');
    assert.equal(sandbox.rop2FrameDue - getClock(), 142, 'next GameFrame idle callback armed at 142 ms');
  } finally {
    resetCadence();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-r3-02-first-intro-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r3-02-first-intro-input", async () => {
      const ROP2_MG_POPUP = POPUP;
/** S13-R3-02 — once the loadWhat-6 callback finishes painting the first
 *  visible minigame intro frame, external keys, key releases, and touches
 *  belong to the minigame element immediately (even while slices === 0) and
 *  dismiss the intro on the very next minigame process frame.
 *
 *  Native libroomofprey2.arm32:
 *   - timerCB @0x68c60 calls MainFrame_Process @0x5bf9c (@0x68c80) and
 *     MainFrame_Render @0x5b80c (@0x68c84) in the SAME callback.
 *   - LoadFrame_Process @0x5b6f8 arm 6 (@0x5b760) calls MiniGame_LoadRes
 *     @0x68810 and tail-branches to LoadFrame_Finalize @0x5b628, whose key-5
 *     arm (@0x5b6b8) calls MiniGame_SetElementFunc @0x67d40 before
 *     MainFrame_Render @0x5b80c runs.
 *   - MiniGame_SetElementFunc @0x67d40 installs MiniGame_Render @0x68620,
 *     MiniGame_KeyPressed @0x640d4, and MiniGame_KeyReleased @0x64104 via
 *     MainFrame_ElementAt @0x5b980 (@0x67d88) and MainFrame_setTouchPoint
 *     @0x5be18 via MainFrame_ElementPointXY @0x5bec8 (@0x67d94).
 *   - MiniGame_KeyPressed @0x640d4 (@0x640ec..0x640f4) latches a key whenever
 *     _iKeyCode == -9999 with no frame-count guard; MainFrame_setTouchPoint
 *     @0x5be18 stores (x, y) for the next MiniGame_Process @0x68604.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const assetsDir = path.join(ROOT, 'public', 'assets2');
const manifestJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));
const manifest = loadManifest(manifestJson, 'http://127.0.0.1/');
const imageMetaBySrc = new Map();
for (const img of manifest.imageById.values()) {
  imageMetaBySrc.set(img.src, img);
  const relIdx = String(img.src).indexOf('assets2/');
  if (relIdx >= 0) imageMetaBySrc.set(String(img.src).slice(relIdx), img);
}

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

function extractPack2KeydownHandler(src) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      handlers.push(src.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  const handler = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  if (!handler) throw new Error('missing pack-2 keydown handler in src/app.js');
  return handler;
}

function makeFakeContext(canvas) {
  return {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: false,
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    arc() {},
    fill() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    fillText() {},
    putImageData() {},
    getImageData(_x, _y, w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    createImageData(w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

async function createFirstIntroHarness({ startClock = 30000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = makeFakeContext(canvas);
  const cache = new Map();
  let artGate = null;

  const resolveDims = (src) => {
    const key = String(src);
    const direct = imageMetaBySrc.get(key);
    if (direct) return { width: direct.width, height: direct.height };
    const idx = key.indexOf('assets2/');
    if (idx >= 0) {
      const hit = imageMetaBySrc.get(key.slice(idx));
      if (hit) return { width: hit.width, height: hit.height };
    }
    return { width: 16, height: 16 };
  };

  const renderer = {
    ctx,
    cache,
    present() {},
    loadImage: (src) => {
      const key = String(src);
      if (cache.has(key)) return cache.get(key);
      const { width, height } = resolveDims(key);
      const img = { width, height, px: new Uint8ClampedArray(width * height * 4) };
      const p = artGate ? artGate.then(() => img) : Promise.resolve(img);
      cache.set(key, p);
      return p;
    },
  };

  const rop2 = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();

  const fnNames = [
    'rop2InstalledElementOwner',
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
    'rop2GameFrameOwnsKeys',
    'rop2KeyReleaseRoute',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrame',
    'rop2EventTouchFrameHead',
    'rop2PollRoomTimerAfterInput',
    'rop2MiniKeyForEvent',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'ensureRoP2MiniArt',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'abortRoP2Minigame',
    'paintRoP2MiniFrame',
    'rop2RepaintAfterTap',
    'rop2RepaintScheduled',
    'rop2RepaintNow',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2FrameOwnerOnce',
    'rop2Pump',
    'routeRoP2LogicalTap',
  ];
  const decls = extractDeclarations(appSrc, fnNames);
  const keydownCode = extractPack2KeydownHandler(appSrc);

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    JSON,
    Promise,
    Set,
    Uint8Array,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    resolveRoP2InstalledElementOwner,
    ROP2_NOKEY,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    ROP2_MG_SLOT_ART,
    ROP2_DRAW_BACK: {},
    parseSpriteRecord,
    getSwitchEvent,
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    describeRoP2MinigameDraw,
    validateRoP2MinigameArt,
    paintRoP2Minigame,
    rop2KeyLatch: keyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2MiniGameKeyPressed,
    rop2MiniGameKeyReleased,
    rop2MiniGameProcessFrame,
    rop2GameFrameKeyReleased,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    requestAnimationFrame: () => {},
    rop2Session: {
      minigameCreateCtx: (slot) => rop2.session.minigameCreateCtx(slot),
      minigameResolve: (pack) => rop2.session.resolveMinigame(pack),
      minigameAdvanceClock: (deltaMs, tailClock) => rop2.session.advanceGameClock(deltaMs, 1, tailClock),
    },
    rop2VmFn: (name) => rop2.session[name],
    rop2HostArt: { font: null },
    ensureRoP2HostArt: async () => ({ font: null }),
    rop2TimerArt: null,
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2EventReturnFrame: false,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2MenuKeyConsumed: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: { mapId: 5, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '5:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2MenuLoading: null,
    rop2OptOverlay: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2RepaintChain: Promise.resolve(),
    rop2InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2QuickMenuArtBlocked: () => false,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {} },
    rop2Host: {
      audio: { handle: () => {}, noteGesture: () => {} },
      title: { tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false },
      select: { tick: () => {}, paint: () => {}, invalidate: () => {}, handlePointer: () => 'none' },
      acquisition: {
        tick: () => {},
        paint: () => {},
        handlePointer: () => {
          rop2.session.dismissPopup();
          return 'dismiss';
        },
      },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    document: { getElementById: () => null },
    paintRoP2Overlays: () => {},
    publishRoP2BandAudit: () => {},
    rop2MovieSkipArm: async () => 'start-skip',
    rop2PublishWorldGate: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (c) => ({ cursor: c, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle';
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext([...decls.values()].join('\n\n'), sandbox);
  const keydown = vm.runInContext(`(${keydownCode})`, sandbox);

  const pressKey = (key) => {
    keydown({
      key,
      target: null,
      preventDefault() {},
      stopPropagation() {},
    });
  };

  const pumpAt = async (ms) => {
    clock = ms;
    sandbox.rop2Pump();
    await flushAsync();
  };

  const reachScene5Slot2Park = async () => {
    rop2.enterScene(5);
    await rop2.renderRoom({ gameFrame: true, ptone: false });
    sandbox.rop2PrevWait = rop2.session.wait;
    await pumpAt(clock);
    let guard = 0;
    while ((rop2.session.wait !== null || (rop2.session.funcQueue?.length ?? 0) > 0) && guard < 300) {
      guard += 1;
      if (rop2.session.wait === 'dialogue' || rop2.session.wait === 'popup') {
        rop2SetTouchPoint(keyLatch, 120, 200);
      }
      await pumpAt(clock + 50);
    }
    assert.equal(rop2.session.wait, null);
    assert.equal(rop2.session.inspect(8), true);
    guard = 0;
    while (rop2.session.wait !== 'minigame' && guard < 200) {
      guard += 1;
      if (rop2.session.wait === 'dialogue' || rop2.session.wait === 'popup') {
        rop2SetTouchPoint(keyLatch, 120, 200);
      }
      await pumpAt(clock + 50);
    }
    assert.equal(rop2.session.wait, 'minigame');
    assert.equal(rop2.session.pendingRequest?.slot, 2);
  };

  return {
    rop2,
    session: rop2.session,
    canvas,
    sandbox,
    keyLatch,
    cache,
    setArtGate: (p) => { artGate = p; },
    pressKey,
    pumpAt,
    reachScene5Slot2Park,
    getClock: () => clock,
  };
}

test('S13-R3-02 ELF words: timerCB runs LoadFrame_Process (-> MiniGame_SetElementFunc) and first MiniGame_Render in one callback; MiniGame_KeyPressed has no first-frame guard', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va, word) => ((va + 8) + (((word & 0x00ffffff) << 8) >> 6)) >>> 0;

  // timerCB @0x68c60: 0x68c80 bl MainFrame_Process (0x5bf9c), 0x68c84 bl MainFrame_Render (0x5b80c)
  assert.equal(blTarget(0x68c80, u32(0x68c80)), 0x5bf9c);
  assert.equal(blTarget(0x68c84, u32(0x68c84)), 0x5b80c);

  // LoadFrame_Process @0x5b760 -> bl MiniGame_LoadRes (0x68810); LoadFrame_Finalize @0x5b6b8 -> bl MiniGame_SetElementFunc (0x67d40)
  assert.equal(blTarget(0x5b760, u32(0x5b760)), 0x68810);
  assert.equal(blTarget(0x5b6b8, u32(0x5b6b8)), 0x67d40);

  // MiniGame_SetElementFunc @0x67d40: 0x67d88 bl MainFrame_ElementAt (0x5b980), 0x67d94 b MainFrame_ElementPointXY (0x5bec8)
  assert.equal(blTarget(0x67d88, u32(0x67d88)), 0x5b980);
  assert.equal(blTarget(0x67d94, u32(0x67d94)), 0x5bec8);

  // MiniGame_KeyPressed @0x640d4: 0x640ec ldr r3,[r1]; 0x640f0 cmp r3,r2 (-9999); 0x640f4 streq r0,[r1]
  assert.equal(u32(0x640ec), 0xe5913000);
  assert.equal(u32(0x640f0), 0xe1530002);
  assert.equal(u32(0x640f4), 0x05810000);
});

test('S13-R3-02 shipped Scene 5 slot-2 keyboard & release: Enter and keyup on the visible first intro frame (slices===0) are admitted by MiniGame_KeyPressed/KeyReleased and dismiss intro on the next callback', async () => {
  try {
    setRoP2FrameSliceMs(50);
    const h = await createFirstIntroHarness({ startClock: 30000 });
    await h.reachScene5Slot2Park();

    // Hold minigame art behind a deferred promise to verify the loading-frame FIFO:
    h.cache.clear();
    let releaseArt = null;
    h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

    // Start the loadWhat-6 callback: resources are still loading (rop2Mini === null).
    await h.pumpAt(h.getClock() + 50);
    assert.equal(h.sandbox.rop2Mini, null);
    assert.equal(h.sandbox.rop2FrameBusy, true);

    // S14-01: GameSurface.queueKey (classes.dex @0x3d1d4 -> queueEvent @0x3d1ee)
    // waits behind synchronous NativeBridge.frame (@0x3cfb2), so the key is
    // queued behind the loading frame, not dropped by LoadFrame NullKey.
    h.pressKey('Enter');
    assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:defer-minigame-loading',
      'key during the in-flight loading frame is queued until MiniGame_SetElementFunc');
    assert.equal(h.keyLatch.code, ROP2_NOKEY, 'queued key does not latch before the loading frame returns');

    // Resolve resources: the in-flight loadWhat-6 callback finishes painting the visible intro frame.
    h.setArtGate(null);
    releaseArt();
    await flushAsync();

    assert.equal(h.sandbox.rop2FrameBusy, false, 'loadWhat-6 callback returned after first intro render');
    assert.ok(h.sandbox.rop2Mini, 'slot-2 minigame mounted');
    assert.equal(h.canvas.dataset.rop2MiniArt, 'painted', 'first intro frame is visibly painted');
    assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO);
    assert.equal(h.sandbox.rop2Mini.slices, 0, 'no post-intro gameplay slice has run yet');
    assert.equal(h.keyLatch.code, -5, 'the queued Enter latches only after the loading frame');
    assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame');
    assert.equal(h.sandbox.rop2KeyReleaseRoute(), 'minigame');
    assert.equal(h.keyLatch.code, ROP2_NOKEY, 'keyup on the visible first intro frame clears the queued latch');

    // Non-gate key '1' + keyup on the visible first intro frame reach MiniGame_KeyPressed & MiniGame_KeyReleased:
    h.pressKey('1');
    assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:1:minigame',
      'key on visible first intro frame is latched by MiniGame_KeyPressed');
    assert.equal(h.keyLatch.code, 0x31);
    assert.equal(h.sandbox.rop2KeyReleaseRoute(), 'minigame',
      'keyup on visible first intro frame reaches MiniGame_KeyReleased @0x64104');
    assert.equal(h.keyLatch.code, ROP2_NOKEY);

    // Enter (OK = -5) on the visible first intro frame latches -5 and dismisses intro on the next callback:
    h.pressKey('Enter');
    assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame',
      'Enter on visible first intro frame is admitted by MiniGame_KeyPressed @0x640d4');
    assert.equal(h.keyLatch.code, -5);

    await h.pumpAt(h.getClock() + 50);
    assert.equal(h.sandbox.rop2Mini.slices, 1);
    assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY,
      'next scheduled callback consumes latched OK and transitions popup INTRO -> PLAY');

    // Warm re-launch at 7 FPS (142 ms) with cached art: the ~142 ms window after first intro paint admits Enter.
    setRoP2FrameSliceMs(142);
    h.sandbox.abortRoP2Minigame('reset');
    h.session.pendingRequest = { type: 'minigame', slot: 2 };
    h.session.wait = 'minigame';

    await h.pumpAt(h.getClock() + 142);
    assert.ok(h.sandbox.rop2Mini);
    assert.equal(h.sandbox.rop2Mini.slices, 0);
    assert.equal(h.canvas.dataset.rop2MiniArt, 'painted');
    assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO);

    h.pressKey('Enter');
    assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame',
      'warm cached-art launch admits Enter immediately after first intro paint');
    await h.pumpAt(h.getClock() + 142);
    assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY);
  } finally {
    setRoP2FrameSliceMs(50);
    restoreRoP2DefaultFrameSliceMs();
  }
});

test('S13-R3-02 shipped Scene 5 slot-2 touch: canvas tap (120,200) on the visible first intro frame (slices===0) parks in MainFrame_setTouchPoint and dismisses intro on the next callback', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createFirstIntroHarness({ startClock: 60000 });
  await h.reachScene5Slot2Park();

  // Hold art to verify the loading-frame touch FIFO:
  h.cache.clear();
  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  await h.pumpAt(h.getClock() + 50);
  assert.equal(h.sandbox.rop2Mini, null);

  // S14-01: GameSurface.queueTouch (classes.dex @0x3d1f8 -> queueEvent @0x3d21c)
  // waits behind synchronous NativeBridge.frame (@0x3cfb2) and runs after the
  // loading frame installs MiniGame_SetElementFunc (@0x67d40).
  await h.sandbox.routeRoP2LogicalTap(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:defer-minigame-loading',
    'touch during the in-flight loading frame is queued until MiniGame_SetElementFunc');
  assert.equal(rop2TakeTouchPoint(h.keyLatch), null);

  // Finish the loadWhat-6 callback and its first intro render:
  h.setArtGate(null);
  releaseArt();
  await flushAsync();

  assert.ok(h.sandbox.rop2Mini);
  assert.equal(h.canvas.dataset.rop2MiniArt, 'painted');
  assert.equal(h.sandbox.rop2Mini.slices, 0);
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO);
  assert.deepEqual(h.keyLatch.touch, { x: 120, y: 200 },
    'the queued tap is stored only after the loading frame');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:minigame:touch-pending');
  assert.deepEqual(rop2TakeTouchPoint(h.keyLatch), { x: 120, y: 200 });

  // Tap (120, 200) on the visible first intro frame:
  await h.sandbox.routeRoP2LogicalTap(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:minigame:touch-pending',
    'tap on visible first intro frame is stored by MainFrame_setTouchPoint @0x5be18');

  // Next scheduled callback walks the stored point and dismisses intro -> play:
  await h.pumpAt(h.getClock() + 50);
  assert.equal(h.sandbox.rop2Mini.slices, 1);
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY,
    'next scheduled callback walks stored touch and transitions popup INTRO -> PLAY');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-r4-01-chapter-expiry-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r4-01-chapter-expiry-frame", async () => {
/**
 * S13-R4-01 — Chapter expiry replaces the minigame picture one frame too early.
 *
 * Native libroomofprey2.arm32:
 *  - MiniGame_Render @0x68620:
 *    0x68690-0x68734 paints black/backdrop/wash/HUD/optional imb. The dispatcher
 *    at 0x68748 calls the selected family (Balance-6 at 0x687c0, returning through
 *    0x687c4 to 0x6877c); only after the family draw does 0x6879c-0x687a8 tail-call
 *    GameFrame_drawTimer(1) for popup -1. The complete current minigame frame has
 *    already been painted before the chapter-expiry test.
 *  - GameFrame_drawTimer @0x45108:
 *    The eight timer clips are issued through 0x4573c before 0x457c0 tests expiry.
 *    0x457d4-0x457f4 sets event bit 44, stops the chapter timer and tail-dispatches
 *    condition chunk 13. This call returns out of the minigame renderer; it does
 *    not run a second room/EventMgr Render.
 */


test('S13-R4-01: chapter expiry presents the complete minigame frame before retiring context', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 599950,
    paused: false,
  };

  let roomRepaintQueued = false;
  let minigamePaints = [];

  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
    extraFunctions: ['abortRoP2Minigame', 'syncRoP2SurfaceTransitions'],
    extraScope: {
      rop2PrevWait: null,
      rop2RepaintAfterTap: async () => { roomRepaintQueued = true; },
      validateRoP2MinigameArt: () => {},
    },
  });
  const actualPaint = h.sandbox.paintRoP2Minigame;
  h.sandbox.paintRoP2Minigame = (...args) => {
    const audit = actualPaint(...args);
    minigamePaints.push({ plan: args[1], audit });
    return audit;
  };

  const mgState = stepMiniGame(createMiniGame(6, { rng: () => 0, nowMs: 10000 }), KEY.OK).state;
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'balance',
    state: mgState,
    art: { images: { 'i/IMG_TIMER': [{ width: 99, height: 13 }] }, sprites: {}, texts: {} },
    clockMs: 10000,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Run the slice where the chapter timer expires
  h.sandbox.rop2GameSlice(50);

  // Process accrues the interval. The Render-owned expiry has not run yet.
  assert.equal(s.game.timer2.loaded, true, 'timer2 remains loaded until its eight clips finish');
  assert.equal(s.wait, 'minigame');

  // Native rule (MiniGame_Render @0x68620 + GameFrame_drawTimer @0x45108):
  // The minigame context must NOT be cleared before the expiry frame paint,
  // and no room repaint should be queued yet.
  assert.ok(h.sandbox.rop2Mini, 'rop2Mini must be retained right after expiry slice to paint frame');
  assert.equal(h.sandbox.rop2Mini.pendingAbort, undefined);
  assert.equal(roomRepaintQueued, false, 'room repaint must not precede the expiring minigame frame paint');
  assert.equal(h.sandbox.canvas.dataset.rop2MiniOutcome, undefined, 'outcome not finalized before paint');

  // Now paint the scheduled frame
  h.sandbox.rop2PaintFrame({ scheduled: true });

  // Minigame frame was painted with expiry timer overlay (remainMs = 0)
  assert.equal(minigamePaints.length, 1, 'minigame frame must be painted');
  assert.equal(minigamePaints[0].audit.text.find(t => t.kind === 'roomTimer').cells, 8,
    'the actual painter emits all eight chapter cells');
  assert.equal(s.game.timer2.loaded, false, 'timer2 stopped by the post-digit expiry dispatch');
  assert.notEqual(s.wait, 'minigame');
  assert.equal(s.takeTimerExpiryPaint(), null,
    'the completed minigame paint consumes its expiry overlay; the next owner must not draw it again');

  // Context is torn down only AFTER painting
  assert.equal(h.sandbox.rop2Mini, null, 'rop2Mini disposed after expiry frame paint');
  assert.equal(h.sandbox.canvas.dataset.rop2MiniOutcome, 'aborted');
  assert.equal(h.sandbox.canvas.dataset.rop2MiniAbort, 'timerExpiry');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-r4-02-result-pause-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r4-02-result-pause-clock", async () => {
/**
 * S13-R4-02 — A minigame result pauses the chapter timer at the pause instant
 * rather than only the frame-head interval.
 *
 * Native libroomofprey2.arm32:
 *  - MiniGame_SetPop @0x65bbc:
 *    Every changed non-PLAY popup calls GameFrame_TimerPause(1) at 0x65bf4-0x65bf8
 *    before pausing the family timer at 0x65c00.
 *  - GameFrame_TimerPause @0x430c0:
 *    The pause arm reads MC_knlCurrentTime at 0x43104 and writes
 *    accumulated + (fresh now - start) at 0x43108-0x4311c. This includes the
 *    current callback's work before the pause. Concrete ARM run: banked 100000,
 *    running start 10000, pause at 10070 -> 100070 ms.
 */


test('S13-R4-02: minigame result popup banks elapsed chapter time through the pause sample', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  // Banked 100000 ms, limit 600000 ms, clock running
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 100000,
    paused: false,
  };

  let simulatedNow = 10050;
  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
  });
  h.sandbox.Date.now = () => simulatedNow;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 1000 });
  const mgState = stepMiniGame(mg, KEY.OK).state; // dismissed intro -> PLAY
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'Balance',
    state: mgState,
    art: { images: {}, sprites: {}, texts: {} },
    clockMs: 10000,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Advance wall clock inside stepMiniGame (consuming 20 ms callback cost) rather than preloading input.nowMs
  const actualStep = h.sandbox.stepMiniGame;
  h.sandbox.stepMiniGame = (...args) => {
    simulatedNow += 20;
    return actualStep(...args);
  };

  h.sandbox.rop2GameSlice(50);
  h.paint();

  assert.equal(h.sandbox.rop2Mini.state.popup, 'success');
  assert.equal(s.game.timer2.paused, true, 'chapter timer paused on result popup');

  // Native MiniGame_SetPop @0x65bbc -> GameFrame_TimerPause @0x430c0:
  // Banks 50 ms frame interval + 20 ms intra-frame work = 70 ms total -> 100070 ms.
  assert.equal(s.game.timer2.elapsedMs, 100070, 'elapsedMs must bank 70 ms (100070 ms total)');
});

test('S13-R4-02: renderer-produced minigame result includes background painting before pausing chapter timer', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 100000,
    paused: false,
  };

  let simulatedNow = 10050;
  let paintCostPaid = false;
  const customRenderer = {
    ctx: {
      save: () => {},
      restore: () => {},
      drawImage: () => {
        if (!paintCostPaid) {
          simulatedNow += 20;
          paintCostPaid = true;
        }
      },
      fillRect: () => {
        if (!paintCostPaid) {
          simulatedNow += 20;
          paintCostPaid = true;
        }
      },
      getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: () => {},
      measureText: () => ({ width: 10 }),
      clearRect: () => {},
      setTransform: () => {},
      translate: () => {},
      scale: () => {},
      rotate: () => {},
      globalAlpha: 1,
    },
  };

  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
    customRenderer,
  });
  h.sandbox.Date.now = () => simulatedNow;

  // slot 6 (balance), start 1000ms. At wall 10050, 10000ms duration runs out -> success!
  const mg = createMiniGame(6, { rng: () => 0, nowMs: 1000 });
  const mgState = stepMiniGame(mg, KEY.OK).state; // dismissed intro -> PLAY
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'Balance',
    state: mgState,
    art: { images: {}, sprites: {}, texts: {} },
    clockMs: 10000,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Process does not run Balance_Render. The live family runs during paint.
  h.sandbox.rop2GameSlice(50);
  assert.equal(h.sandbox.rop2Mini.state.popup, 'play');
  assert.equal(s.game.timer2.paused, false, 'chapter runs until the family SetPop call');

  // Background painting takes 20 ms, bringing wall clock to 10070.
  // In native ARM MiniGame_Render @0x686c4 -> Balance_Render @0x687c0 -> SetPop pause @0x43104,
  // the chapter pause sample is taken after background and family drawing.
  h.sandbox.rop2PaintFrame({ scheduled: true });

  assert.equal(s.game.timer2.elapsedMs, 100070, 'chapter elapsedMs must bank 70 ms total (50 ms slice + 20 ms background)');
});

// MiniGame_Render 0x686c4 -> Balance_drawTimer 0x67444 -> SetPop 0x66f20:
// chapter read 0x43104, ctx read 0x64d18, THEN button blits 0x674dc/0x6755c.
test('S13-R4-02: Balance pauses both clocks before its late buttons', () => {
  const e = timedHost({ backgroundMs: 20, buttonMs: 20 });
  e.frame();
  assert.equal(e.now, 10090);
  assert.equal(e.state.popup, 'success');
  assert.equal(e.session.game.timer2.elapsedMs, 100070);
  assert.equal(e.state.timer.accumMs, 9070);
  assert.ok(e.trace.filter(d => d.record === 'i/IMG_MINI_06_T').every(d => d.paused));
});

test('S13-R4-02: Balance seconds-zero crossing during background is judged in this frame', () => {
  const e = timedHost({ head: 9990, backgroundMs: 20 });
  e.frame();
  assert.equal(e.state.popup, 'success');
  assert.equal(e.state.timer.accumMs, 9010);
});

test('S13-R4-02: ctx pause independently samples after the chapter pause', () => {
  const e = timedHost({ backgroundMs: 20, buttonMs: 20 });
  const pause = e.session.pauseGameTimer;
  e.session.pauseGameTimer = function (...args) {
    const result = pause.apply(this, args);
    e.now += 3;
    return result;
  };
  e.frame();
  assert.equal(e.session.game.timer2.elapsedMs, 100070);
  assert.equal(e.state.timer.accumMs, 9073);
});

test('S13-R4-02: Timing result first reached during painting pauses chapter immediately', () => {
  const e = timedHost({ slot: 4, start: 10000, head: 33990, backgroundMs: 20 });
  e.frame();
  assert.equal(e.state.popup, 'failure');
  assert.equal(e.session.game.timer2.paused, true);
  assert.equal(e.session.game.timer2.elapsedMs, 100070);
  assert.equal(e.state.timer.accumMs, 24010);
});

// MiniGame_SetPop @0x65bbc tails into SM_PlayEff(0,0) @0x7156c (@0x65c28 `b`,
// after the chapter pause @0x65bf8, the ctx pause @0x65c00 and the popup store
// @0x65c14) BEFORE returning to Balance_Render, which then blits its buttons
// (@0x674dc/@0x6755c). The hosted cue must fire at the SetPop boundary —
// deferring the family renderer must not delay it past the late button draws.
test('S13-R4-02: Balance result cue fires at SetPop, before the late button draws', () => {
  const e = timedHost({ backgroundMs: 20, buttonMs: 20 });
  const cues = [];
  e.h.sandbox.rop2Host.audio.handle = (event) => {
    if (event.type === 'minigame' && event.phase === 'pop') cues.push({ time: e.now });
  };
  e.frame();
  assert.equal(e.state.popup, 'success');
  assert.deepEqual(cues, [{ time: 10070 }], 'SM_PlayEff is requested at the 10070 SetPop, not after the 20 ms button work');
  assert.equal(e.state.sfxCount | 0, 0, 'the boundary cue consumes the banked request (no post-frame replay)');
  assert.equal(e.session.game.timer2.elapsedMs, 100070);
  assert.equal(e.state.timer.accumMs, 9070);
});

// Timing_drawTimer's SetPop(2) @0x660a0 likewise precedes the keypad frame and
// the twelve i/IMG_MINI_04_T blits (@0x66390..0x663e8): one cue at the SetPop
// sample, none replayed by the post-frame drain.
test('S13-R4-02: Timing result cue fires at SetPop, before the late keypad draws', () => {
  const e = timedHost({ slot: 4, start: 10000, head: 33990, backgroundMs: 20 });
  let keypad = true;
  const ctx = e.h.sandbox.renderer.ctx;
  const draw = ctx.drawImage;
  ctx.drawImage = (image, ...args) => {
    if (image.src === 'i/IMG_MINI_04_T' && keypad) { keypad = false; e.now += 15; }
    draw(image, ...args);
  };
  const cues = [];
  e.h.sandbox.rop2Host.audio.handle = (event) => {
    if (event.type === 'minigame' && event.phase === 'pop') cues.push({ time: e.now });
  };
  e.frame();
  assert.equal(e.state.popup, 'failure');
  assert.deepEqual(cues, [{ time: 34010 }], 'SM_PlayEff is requested at the 34010 SetPop, not after the 15 ms keypad work');
  assert.equal(e.state.sfxCount | 0, 0, 'the boundary cue consumes the banked request (no post-frame replay)');
});

// P2-TC-01 through the real host: the settle frame runs TWO changed SetPops
// (createNum SetPop(1) @0x65d18, then secs==0 drawTimer SetPop(2) @0x660a0 —
// both pass the ldrsb/cmp/beq guard @0x65be0 and reach the SM_PlayEff(0,0) arm
// @0x65c10..0x65c18). Both cues fire at their own SetPop boundary, before the
// late keypad work; the post-frame drains replay neither.
test('S13-R4-02: Timing settle frame keeps BOTH result cues at their SetPop boundaries', () => {
  let st = stepMiniGame(createMiniGame(4, { nowMs: 0, rng: () => 1 }), KEY.OK).state;
  st = { ...st, mem: st.mem.slice() };
  st.mem[TIMING_OFF.rounds] = 0; // last command on screen
  for (let i = 0; i < 3; i += 1) st = stepMiniGame(st, 0x31).state;
  st = stepMiniGame(st, { type: 'tick', nowMs: 50 }).state;
  st = stepMiniGame(st, { type: 'tick', nowMs: 100 }).state;
  assert.equal(st.popup, 'play');
  const e = timedHost({ slot: 4, start: 0, head: 24001 });
  e.h.sandbox.rop2Mini.state = st;
  let keypad = true;
  const ctx = e.h.sandbox.renderer.ctx;
  const draw = ctx.drawImage;
  ctx.drawImage = (image, ...args) => {
    if (image.src === 'i/IMG_MINI_04_T' && keypad) { keypad = false; e.now += 15; }
    draw(image, ...args);
  };
  const cues = [];
  e.h.sandbox.rop2Host.audio.handle = (event) => {
    if (event.type === 'minigame' && event.phase === 'pop') cues.push({ time: e.now });
  };
  e.frame(); // hosted frame samples 24001: 999 ms remain, secs == 0
  assert.equal(e.state.popup, 'failure');
  assert.deepEqual(cues, [{ time: 24001 }, { time: 24001 }], 'one cue per changed SetPop, both before the keypad work');
  assert.equal(e.state.sfxCount | 0, 0, 'both boundary cues consumed their banked requests');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-r4-03-lifecycle-clock-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r4-03-lifecycle-clock-order", async () => {
/**
 * S13-R4-03 — Minigame lifecycle clocks and the resume deadline are sampled
 * with the native sound-callback ordering.
 *
 * Native libroomofprey2.arm32:
 *  - GameFrame_HideNotify @0x43158:
 *    0x4315c first calls SM_StopSound; only afterwards 0x43164 calls PlaytimePause(1)
 *    and 0x43170 tail-calls TimerPause(1). Those pause functions take fresh wall
 *    samples at 0x42fd4 and 0x43104. MiniGame_SetElementFunc installs this callback
 *    at 0x67d6c-0x67d88.
 *  - GameFrame_ShowNotify @0x43138:
 *    0x43140 calls SM_PlayBg(1) before PlaytimePause(0) at 0x43148 and TimerPause(0)
 *    at 0x43154. Their fresh start samples are 0x42fc8 and 0x430f4.
 *  - MainFrame_ShowNotify @0x5c048:
 *    The installed element's ShowNotify runs at 0x5c070-0x5c074; only after it returns
 *    does 0x5c078 call MyTimer_setTimer. MyTimer_setTimer 0x68c34-0x68c44 arms a
 *    delay of 10 ms from the later arm-time sample. MC_knlSetTimer @0x79b7c takes a
 *    fresh sample at 0x79bb4 and stores armNow + 10 at 0x79bd8.
 */


for (const armGapMs of [0, 5]) test(`S13-R4-03: independent resume clocks survive ${armGapMs} ms before timer arming`, async () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 100000,
    paused: false,
  };
  s.game.playTimeMs = 100000;

  let simulatedNow = 10050;
  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
  });
  h.sandbox.Date.now = () => simulatedNow;

  h.sandbox.rop2GameStarted = true;
  h.sandbox.rop2.gameplayResumeAt = 10000;
  h.sandbox.rop2.chapterClockSampleAt = 10000;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state;
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'balance',
    state: mgState,
    art: { images: {}, sprites: {}, texts: {} },
    clockMs: 10050,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Simulate synchronous audio driver callbacks taking 20 ms for suspend, 30 ms for resume.
  // In native GameFrame_HideNotify @0x43158 and ShowNotify @0x43138, playtime and chapter
  // clocks take independent samples at 0x42fd4/0x43104 and 0x42fc8/0x430f4.
  // Simulate 3 ms elapsed callback work between playtime and chapter clock operations.
  h.sandbox.rop2Host.audio.suspend = () => { simulatedNow += 20; };
  h.sandbox.rop2Host.audio.resume = () => { simulatedNow += 30; };

  const origAccruePlay = s.accruePlayTime;
  s.accruePlayTime = function (...args) {
    const r = origAccruePlay.apply(this, args);
    simulatedNow += 3;
    return r;
  };
  const origPausePlay = s.pausePlayTime;
  s.pausePlayTime = function (...args) {
    const r = origPausePlay.apply(this, args);
    simulatedNow += 3;
    return r;
  };

  // Hide starts at 10050. audio.suspend takes 20 ms, finishing at 10070.
  // GameFrame_HideNotify @0x43158 stops sound first, then pauses playtime at 10070 (banks 70 ms).
  // 3 ms callback work elapses, then chapter timer pauses at 10073 (banks 73 ms).
  h.sandbox.rop2OnAppHide();

  assert.equal(s.game.playTimeMs, 100070, 'playTimeMs must bank 70 ms (100070 ms total)');
  assert.equal(s.game.timer2.elapsedMs, 100073, 'timer2 elapsed must bank 73 ms (100073 ms total)');
  assert.equal(s.game.timer2.paused, true, 'timer2 paused on hide');

  // Resume happens at 20000. audio.resume takes 30 ms, finishing at 20030.
  // GameFrame_ShowNotify @0x43138 restarts sound, resumes playtime at 20030,
  // 3 ms elapses, resumes chapter timer at 20033.
  // MainFrame_ShowNotify @0x5c048 then arms +10 ms deadline at 20033 -> 20043.
  simulatedNow = 20000;
  let armWorkDone = false;
  h.sandbox.Date.now = () => {
    if (h.sandbox.rop2.chapterClockSampleAt > 0 && !armWorkDone) {
      simulatedNow += armGapMs;
      armWorkDone = true;
    }
    return simulatedNow;
  };
  h.sandbox.rop2OnAppShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  const admitted = await h.sandbox.rop2FrameOwnerOnce(simulatedNow);
  assert.equal(admitted, false, 'resumed host frame at arm ms is not admitted');

  assert.equal(h.sandbox.rop2.gameplayResumeAt, 20030, 'gameplay resume stamp must be 20030');
  assert.equal(h.sandbox.rop2.chapterClockSampleAt, 20033, 'chapter resume stamp must be 20033');
  assert.equal(h.sandbox.rop2FrameDue, 20043 + armGapMs, 'timer arms after the chapter resume and callback work');
  assert.equal(h.sandbox.rop2FrameLastSample, 20033 + armGapMs);

  // First resumed frame arrives at 20043 (10 ms after timer arm at 20033).
  // Restore normal accruePlayTime callback so ordinary in-frame accrual does not inject hide-work.
  s.accruePlayTime = origAccruePlay;
  simulatedNow = 20043 + armGapMs;
  h.sandbox.Date.now = () => simulatedNow;
  h.sandbox.rop2GameSlice(simulatedNow - h.sandbox.rop2FrameLastSample);
  h.paint();

  // Playtime accrued from independent gameplayResumeAt (20030): 13 ms -> 100083 ms.
  // Chapter timer accrued from chapterClockSampleAt (20033): 10 ms -> 100083 ms.
  assert.equal(s.game.playTimeMs, 100083 + armGapMs, 'playtime retains its independent resume anchor');
  assert.equal(s.game.timer2.elapsedMs, 100083 + armGapMs, 'chapter includes all time between resume and timer arming');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-r4-03-resume-dismiss-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-r4-03-resume-dismiss-clock", async () => {
// GameFrame_ShowNotify 0x430f4 retains the chapter start before timer arm
// 0x5c078. On the first resumed frame, KeyProc 0x680e8 -> ExitMiniGame
// 0x67f28 pauses chapter at 0x43104 BEFORE any family renderer can run.
test('S13-R4-03: first resumed result-dismissal key includes the chapter-to-arm gap', async () => {
  const h = await makeHost(6);
  await h.mount();
  let now = 10000;
  h.sandbox.Date.now = () => now;
  h.key(KEY.OK);
  h.sandbox.rop2GameSlice(50);
  h.paint();
  now = 10050;
  h.sandbox.rop2GameSlice(10000);
  h.paint();
  assert.equal(h.getMini().state.popup, 'success', 'real Balance timeout produces the result');

  const s = h.session;
  // A chapter already banked by SetPop stays paused behind its result card.
  s.game.timer2 = { loaded: true, limitMs: 600000, elapsedMs: 100000, paused: true };
  s.game.playTimeMs = 100000;
  h.sandbox.rop2.gameplayResumeAt = 10000;
  h.sandbox.rop2.chapterClockSampleAt = 0;
  h.sandbox.rop2Host.audio.suspend = () => { now += 20; };
  h.sandbox.rop2Host.audio.resume = () => { now += 30; };
  const accrue = s.accruePlayTime, pause = s.pausePlayTime;
  s.accruePlayTime = function (...args) { const result = accrue.apply(this, args); now += 3; return result; };
  s.pausePlayTime = function (...args) { const result = pause.apply(this, args); now += 3; return result; };
  h.onHide();
  assert.equal(s.game.timer2.elapsedMs, 100000);
  now = 20000;
  let armWorkDone = false;
  h.sandbox.Date.now = () => {
    if (h.sandbox.rop2.chapterClockSampleAt > 0 && !armWorkDone) { now += 5; armWorkDone = true; }
    return now;
  };
  h.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  const admitted = await h.sandbox.rop2FrameOwnerOnce(now);
  assert.equal(admitted, false, 'resumed host frame at arm ms is not admitted');
  assert.equal(h.sandbox.rop2.chapterClockSampleAt, 20033);
  assert.equal(h.sandbox.rop2FrameLastSample, 20038);
  s.accruePlayTime = accrue;
  s.pausePlayTime = pause;
  now = 20048;
  h.sandbox.Date.now = () => now;
  h.key(KEY.OK);
  h.sandbox.rop2GameSlice(10);
  assert.equal(s.game.timer2.elapsedMs, 100015, 'ExitMiniGame banks all 15 ms since the chapter resume');
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.playTimeMs, 100088);
  assert.equal(h.getMini(), null, 'the production exit clears the minigame');
  assert.equal(h.canvas.dataset.rop2MiniOutcome, 'success');
  assert.equal(h.canvas.dataset.rop2MiniError, undefined);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-v01-live-poll-elapsed.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-v01-live-poll-elapsed", async () => {
/**
 * S13-V01 — PLAY chapter countdown includes work done before minigame drawTimer poll.
 *
 * Native libroomofprey2.arm32:
 *  - MiniGame_Render @0x68748:
 *    The ten-case dispatcher at 0x68748 selects the family. Balance-6 calls
 *    Balance_Render at 0x687c0, then 0x687c4 branches to 0x6877c. The shared PLAY tail
 *    0x68790-0x687a8 resumes/polls GameFrame_drawTimer(1) only after that work.
 *  - GameFrame_getCurRemainTime @0x43058:
 *    Running path 0x4308c-0x430b8 samples MC_knlCurrentTime at 0x43094 and
 *    computes limit + start - banked - freshNow. drawTimer also samples current time
 *    at 0x457fc/0x45800 for its expiry compare.
 *  - GameFrame_HideNotify @0x43158 -> GameFrame_TimerPause @0x43170:
 *    Pause banks now-start exactly once; live precharge is consumed/deducted so hide
 *    does not duplicate accrual.
 */


test('S13-V01: running minigame charges background render work to chapter clock and fires expiry', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  // Banked 599935 ms, limit 600000 ms -> 65 ms remaining before this frame
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 599935,
    paused: false,
  };

  let simulatedNow = 10050;
  const customRenderer = {
    ctx: {
      save: () => {},
      restore: () => {},
      drawImage: () => {
        // Background drawing takes 20 ms, advancing wall clock to 10070
        simulatedNow = 10070;
      },
      getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
      fillRect: () => {
        // Background / HUD drawing takes 20 ms, advancing wall clock to 10070
        simulatedNow = 10070;
      },
      strokeRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: () => {},
      measureText: () => ({ width: 10 }),
      clearRect: () => {},
      setTransform: () => {},
      translate: () => {},
      scale: () => {},
      rotate: () => {},
      globalAlpha: 1,
    },
  };

  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
    customRenderer,
  });
  h.sandbox.Date.now = () => simulatedNow;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state; // dismissed intro -> PLAY
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'Balance',
    state: mgState,
    art: { images: {}, sprites: {}, texts: {} },
    clockMs: 10000,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Frame head is at 10050 (50 ms slice). 599935 + 50 = 599985 ms (15 ms remaining).
  h.sandbox.rop2GameSlice(50);
  assert.equal(s.game.timer2.loaded, true, 'timer still loaded before canvas paint');

  // Paint runs: background draw advances wall clock to 10070 (20 ms work).
  // Total elapsed since last sample = 50 + 20 = 70 ms.
  // 599935 + 70 = 600005 ms >= 600000 ms -> post-family drawTimer poll expires!
  h.sandbox.rop2PaintFrame({ scheduled: true });

  assert.equal(s.game.timer2.loaded, false, 'chapter timer stopped on expiry dispatch');
  assert.notEqual(s.wait, 'minigame', 'session transitioned wait on chapter expiry');
});

test('S13-V01: hide after live poll precharge banks each millisecond only once without duplicate accrual', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 100000,
    paused: false,
  };

  let simulatedNow = 10050;
  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
  });
  h.sandbox.Date.now = () => simulatedNow;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state;
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'Balance',
    state: mgState,
    art: { images: {}, sprites: {}, texts: {} },
    clockMs: 10000,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  const actualStep = h.sandbox.stepMiniGame;
  h.sandbox.stepMiniGame = (...args) => {
    simulatedNow += 20;
    return actualStep(...args);
  };

  // Frame 1: head 10050, step work 20 ms -> poll precharges 20 ms to 100070
  h.sandbox.rop2GameSlice(50);
  h.paint(); // The family renderer and its following chapter poll run in paint.
  assert.equal(s.game.timer2.elapsedMs, 100070, 'Frame 1 includes 50 ms slice + 20 ms work');

  // Hide at 10080 (10 ms after 10070):
  // Outstanding precharge (20 ms) must be deducted from 10080 - 10050 = 30 ms net delta = 10 ms.
  // 100070 + 10 = 100080 ms (never 100100 ms).
  simulatedNow = 10080;
  h.sandbox.rop2OnAppHide();
  assert.equal(s.game.timer2.elapsedMs, 100080, 'Hide at 10080 banks exactly 100080 ms without duplicate accrual');
});

test('S13-V01: pre-poll precharge is deducted on the next frame to prevent double accrual across consecutive slices', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 100000,
    paused: false,
  };

  let simulatedNow = 10050;
  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
  });
  h.sandbox.Date.now = () => simulatedNow;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state;
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'Balance',
    state: mgState,
    art: { images: {}, sprites: {}, texts: {} },
    clockMs: 10000,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  const origStep = h.sandbox.stepMiniGame;
  h.sandbox.stepMiniGame = (...args) => {
    simulatedNow += 20;
    return origStep(...args);
  };

  // Frame 1: head 10050, poll 10070 -> 50 ms + 20 ms precharge = 100070 ms
  h.sandbox.rop2GameSlice(50);
  h.paint();
  assert.equal(s.game.timer2.elapsedMs, 100070, 'Frame 1 includes 50 ms slice + 20 ms pre-poll work');

  // Frame 2: head 10100, poll 10120 -> net 30 ms + 20 ms new precharge = 100120 ms
  simulatedNow = 10100;
  h.sandbox.rop2GameSlice(50);
  h.paint();
  assert.equal(s.game.timer2.elapsedMs, 100120, 'Frame 2 nets 50 ms without duplicate accrual');
});

test('S13-V01: slice then paint then hide banks each millisecond exactly once without double deduction', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 100000,
    paused: false,
  };

  let simulatedNow = 10050;
  let paintCostPaid = false;
  const customRenderer = {
    ctx: {
      save: () => {},
      restore: () => {},
      drawImage: () => {
        if (!paintCostPaid) {
          simulatedNow += 20;
          paintCostPaid = true;
        }
      },
      fillRect: () => {
        if (!paintCostPaid) {
          simulatedNow += 20;
          paintCostPaid = true;
        }
      },
      getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: () => {},
      measureText: () => ({ width: 10 }),
      clearRect: () => {},
      setTransform: () => {},
      translate: () => {},
      scale: () => {},
      rotate: () => {},
      globalAlpha: 1,
    },
  };

  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
    customRenderer,
  });
  h.sandbox.Date.now = () => simulatedNow;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state;
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'Balance',
    state: mgState,
    art: { images: {}, sprites: {}, texts: {} },
    clockMs: 10000,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Slice runs at 10050: banks 50 ms -> 100050 ms.
  h.sandbox.rop2GameSlice(50);

  // Paint runs: 20 ms drawing cost before pre-digit chapter timer poll -> 100070 ms, precharge 20 ms.
  h.sandbox.rop2PaintFrame({ scheduled: true });
  assert.equal(s.game.timer2.elapsedMs, 100070);

  // App hides at 10080 (10 ms after 10070).
  // Total time since frame head (10050) is 30 ms. Precharge is 20 ms.
  // Net uncharged time is 10 ms. Total elapsed banked must be 100080 ms.
  simulatedNow = 10080;
  h.sandbox.rop2OnAppHide();

  assert.equal(s.game.timer2.elapsedMs, 100080, 'Hide at 10080 after paint at 10070 must bank 100080 ms');
});

test('S13-V01: crossing chapter deadline during chapter digit painting waits for next callback', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  // Banked 599935 ms, limit 600000 ms -> 65 ms remaining before this frame
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 599935,
    paused: false,
  };

  let simulatedNow = 10050;
  let digitCostPaid = false;
  const customRenderer = {
    ctx: {
      save: () => {},
      restore: () => {},
      drawImage: (image) => {
        // In native GameFrame_drawTimer @0x4511c:
        // getCurRemainTime samples at 0x43094, and expiry sample is taken at 0x45800.
        // BOTH happen BEFORE the digit clips at 0x4533c..0x4573c.
        // If drawing the chapter digits takes 20 ms, bringing wall clock past the deadline,
        // the saved pre-digit expiry sample is used, keeping timer2.loaded = true.
        if (!digitCostPaid && image?.src === 'i/IMG_TIMER') {
          simulatedNow += 20;
          digitCostPaid = true;
        }
      },
      fillRect: () => {},
      getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: () => {},
      measureText: () => ({ width: 10 }),
      clearRect: () => {},
      setTransform: () => {},
      translate: () => {},
      scale: () => {},
      rotate: () => {},
      globalAlpha: 1,
    },
  };

  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
    customRenderer,
  });
  h.sandbox.Date.now = () => simulatedNow;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state;
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'Balance',
    state: mgState,
    art: {
      images: {
        'i/IMG_TIMER': [{ width: 100, height: 20, src: 'i/IMG_TIMER' }],
      },
      sprites: {},
      texts: {},
    },
    clockMs: 10000,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Slice at 10050 advances 50 ms -> 599985 ms (15 ms remaining).
  h.sandbox.rop2GameSlice(50);
  assert.equal(s.game.timer2.loaded, true);

  // Paint runs:
  // Before digit painting, elapsed is 599985 ms (15 ms remaining < limit 600000).
  // During digit painting, 20 ms elapses (wall reaches 10070).
  // Because expiry was sampled before the digit clips, timer2.loaded remains true!
  h.sandbox.rop2PaintFrame({ scheduled: true });

  assert.equal(s.game.timer2.loaded, true, 'timer2 remains loaded during the digit-painting frame');
});

// GameFrame_drawTimer @0x45108: first read 0x43094, independent expiry
// read 0x45800, eight clips, THEN the saved comparison 0x457c0/0x45824.
test('S13-V01: a zero-extra render still takes two chapter reads and expires after eight cells', () => {
  const e = timedHost({ start: 10000, bank: 599935 });
  let buttons = 0, chapterReads = 0, digits = 0;
  const ctx = e.h.sandbox.renderer.ctx;
  const draw = ctx.drawImage;
  ctx.drawImage = (image, ...args) => {
    if (image.src === 'i/IMG_MINI_06_T') buttons += 1;
    if (image.src === 'i/IMG_TIMER') {
      assert.equal(e.session.game.timer2.loaded, true, 'TimerOff follows digit drawing');
      digits += 1;
    }
    draw(image, ...args);
  };
  e.h.sandbox.Date.now = () => {
    if (buttons === 2) return chapterReads++ === 0 ? 10050 : 10070;
    return e.now;
  };
  const polls = [];
  const poll = e.session.pollTimer;
  e.session.pollTimer = function (...args) {
    polls.push({ digits, reads: chapterReads });
    return poll.apply(this, args);
  };
  e.frame();
  assert.equal(e.session.game.timer2.loaded, false, 'independent second sample reaches chapter expiry');
  assert.equal(chapterReads, 2, 'exactly the two pre-digit chapter clock reads');
  assert.equal(digits, 8);
  assert.deepEqual(polls, [{ digits: 8, reads: 2 }], 'one post-family expiry comparison per render');
});

// GameFrame_drawTimer @0x45108: the entry readout (getCurRemainTime @0x43094)
// and the expiry compare (@0x45800 vs @0x457c0) are INDEPENDENT wall samples.
// A backward CLOCK_REALTIME step between them (the guest reads ftime @0x80a14)
// keeps a chapter the entry readout already crossed:
// 599955 + 10030 - 10000 = 599985 < 600000 → eight clips, no expiry.
test('S13-V01: a backward second chapter sample preserves the chapter', () => withStrictOriginalRoP2(() => {
  const e = timedHost({ start: 10000, bank: 599955 });
  const advance = e.session.advanceGameClock;
  e.session.advanceGameClock = function (...args) {
    const value = advance.apply(this, args);
    if (args[0] === 0 && args[3]?.deferPoll) e.now += -20;
    return value;
  };
  e.frame();
  assert.equal(e.session.game.timer2.loaded, true, 'expiry elapsed 599985 keeps the chapter loaded');
  assert.equal(e.session.game.timer2.limitMs, 600000);
  assert.equal(e.trace.filter((d) => d.record === 'i/IMG_TIMER').length, 8, 'all eight entry-sampled cells draw');
}));

// The expiry arm's second read is an ABSOLUTE wall sample (@0x45800), so the
// minigame render path passes its saved delta signed; every other pollTimer
// caller keeps the historical positive-only extra.
test('S13-V01: pollTimer applies a signed second-sample delta only for the minigame render path', () => withStrictOriginalRoP2(() => {
  const fresh = () => new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK,
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]), clearCount: 0 });
  const arm = (s) => {
    s.wait = 'minigame';
    s.game.timer2 = { loaded: true, limitMs: 600000, elapsedMs: 600005, paused: false };
  };
  const other = fresh();
  arm(other);
  assert.equal(other.pollTimer(1, -20), 'expiry', 'other callers keep the positive-only extra');
  assert.equal(other.game.timer2.loaded, false);
  const render = fresh();
  arm(render);
  assert.equal(render.pollTimer(1, -20, { allowSignedExtra: true }), null, '599985 < 600000: the render path keeps the chapter');
  assert.equal(render.game.timer2.loaded, true);
  assert.equal(render.game.timer2.limitMs, 600000);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s13-v02-timing-paint-deadline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s13-v02-timing-paint-deadline", async () => {
/**
 * S13-V02 — Timing minigame samples its deadline during timer draw instead
 * of before background paint, preserves sampled digits across clips, and
 * evaluates failure only after painting all three clips.
 *
 * Native libroomofprey2.arm32:
 *  - MiniGame_Timing_drawTimer @0x65d2c:
 *    0x65da0 paints the timer box before the two clock reads at 0x660b8/0x660dc.
 *    The derived seconds select all three clips at 0x65ec4, 0x65f3c, 0x65fac.
 *    Only afterwards 0x65fb8 tests those seconds and tails through 0x660a0 to SetPop(2).
 *    Independent ARM execution:
 *      - at 34010 the three clipX values are [0, 0, 70] before failure
 *      - at 33010 they are [0, 7, 70]
 *      - crossing during digits retains PLAY for this callback.
 */


function createTimingHost({ src, headNow, onDrawImage = null }) {
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.wait = 'minigame';

  let currentNow = headNow;
  const customRenderer = {
    ctx: {
      save: () => {},
      restore: () => {},
      drawImage: (img, ...args) => {
        if (onDrawImage) onDrawImage(img, ...args);
      },
      fillRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: () => {},
      measureText: () => ({ width: 10 }),
      clearRect: () => {},
      setTransform: () => {},
      globalAlpha: 1,
      fillStyle: '#000',
      strokeStyle: '#000',
      font: '',
    },
  };

  const h = createRealRoP2HostContext({
    src,
    session: s,
    customRenderer,
  });
  h.sandbox.Date.now = () => currentNow;

  const mg = createMiniGame(4, { rng: () => 0, nowMs: 10000 });
  const playState = stepMiniGame(mg, KEY.OK).state; // dismiss intro -> PLAY
  assert.equal(playState.popup, 'play');

  const dummyImg = { width: 100, height: 100 };
  const stimerImages = Array.from({ length: 12 }, () => ({ width: 100, height: 100, src: 'i/IMG_STIMER', record: 'i/IMG_STIMER' }));
  const childArray = Array.from({ length: 12 }, () => dummyImg);

  h.sandbox.rop2Mini = {
    slot: 4,
    family: 'Timing',
    state: playState,
    art: {
      images: {
        'i/IMG_MINI_04': childArray,
        'i/IMG_MINI_04_T': childArray,
        'i/IMG_STIMER': stimerImages,
        'i/IMG_GAME_FRAME_02': childArray,
        0: childArray,
      },
      sprites: {},
      texts: { entries: {} },
    },
    clockMs: headNow - 50,
    lastSliceMs: 50,
    sliceCount: 1,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  return {
    h,
    s,
    get now() { return currentNow; },
    set now(v) { currentNow = v; },
  };
}

test('S13-V02: failure frame still paints the sampled zero digits [0, 0, 70]', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  // Head at 33990. During background draw, time advances 20 ms to 34010.
  // Remaining duration at draw: 25000 - (34010 - 10000) = 990 ms (< 1000 ms -> secs = 0).
  const env = createTimingHost({
    src: appSrc,
    headNow: 33990,
    onDrawImage: () => {
      env.now = 34010;
    },
  });

  env.h.sandbox.rop2MiniStep({ type: 'tick', nowMs: 33990, frames: 1 });
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play', 'frame-head slice keeps play state');

  env.h.paint();

  const audit = JSON.parse(env.h.canvas.dataset.rop2MiniPaint);
  const stimerClips = audit.images.filter((i) => i.src === 'i/IMG_STIMER').map((i) => i.clipX);

  // Native: at 34010 the three clipX values are [0, 0, 70]
  assert.deepEqual(stimerClips, [0, 0, 70], 'expiry frame paints sampled 00 timer clips');
  assert.equal(audit.popup, 'failure', 'paint audit must reflect failure popup');
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'failure', 'rop2Mini state must transition to failure');
  assert.equal(env.h.sandbox.rop2Mini.state.timer.accumMs, 24010, 'timer must bank 24010 ms on failure pause');

  const popupText = audit.text.find((t) => t.kind === 'popup');
  assert.ok(popupText, 'failure popup card must be painted');
  assert.equal(popupText.popup, 'failure');
});

test('S13-V02: an ordinary live second change updates the digits to [0, 7, 70]', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  // Head at 32990. During background draw, time advances 20 ms to 33010.
  // Frame-head had remaining: 25000 - (32990 - 10000) = 2010 ms (secs = 2 -> [0, 14, 70]).
  // Post-box timer sample at 33010 has remaining: 25000 - (33010 - 10000) = 1990 ms (secs = 1 -> [0, 7, 70]).
  const env = createTimingHost({
    src: appSrc,
    headNow: 32990,
    onDrawImage: () => {
      env.now = 33010;
    },
  });

  env.h.sandbox.rop2MiniStep({ type: 'tick', nowMs: 32990, frames: 1 });
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');

  env.h.paint();

  const audit = JSON.parse(env.h.canvas.dataset.rop2MiniPaint);
  const stimerClips = audit.images.filter((i) => i.src === 'i/IMG_STIMER').map((i) => i.clipX);

  assert.deepEqual(stimerClips, [0, 7, 70], 'live second tick updates digits from frozen [0, 14, 70] to [0, 7, 70]');
  assert.equal(audit.popup, 'play', 'popup remains play');
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');
});

test('S13-V02: crossing the deadline during clips cannot change the sampled verdict', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  // Head at 33990. Box is drawn at 33990 (secs = 1 -> clips [0, 7, 70]).
  // First STIMER clip draw takes 20 ms, pushing time to 34010 (remaining < 1000 ms).
  // Native does not recheck seconds between clips; it emits all three clips and keeps PLAY.
  let clipCostConsumed = false;
  const env = createTimingHost({
    src: appSrc,
    headNow: 33990,
    onDrawImage: (img) => {
      if (img?.src === 'i/IMG_STIMER' && !clipCostConsumed) {
        env.now = 34010;
        clipCostConsumed = true;
      }
    },
  });

  env.h.sandbox.rop2MiniStep({ type: 'tick', nowMs: 33990, frames: 1 });
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');

  env.h.paint();

  const audit = JSON.parse(env.h.canvas.dataset.rop2MiniPaint);
  const stimerClips = audit.images.filter((i) => i.src === 'i/IMG_STIMER').map((i) => i.clipX);

  assert.deepEqual(stimerClips, [0, 7, 70], 'all three clips are drawn with post-box sampled seconds');
  assert.equal(audit.popup, 'play', 'crossing during clips does not fail this frame');
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');
});

test('S13-V02: independent second Timing read detects full-duration exhaustion (MC_knlCurrentTime @0x660b8/0x660dc)', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  // Native MiniGame_Timing_drawTimer @0x65d2c:
  // First read @0x660b8 calculates remaining in r6:r7.
  // Independent second read @0x660dc calculates elapsed in r2:r3.
  // 0x65e00..0x65e18 and 0x65fc4..0x65fcc test duration against second elapsed.
  // If elapsed2 >= duration, seconds forced to 0 -> clips [0, 0, 70] and SetPop(2) @0x660a0.
  let reads = 0;
  let wall = 33990;
  const env = createTimingHost({
    src: appSrc,
    headNow: 33990,
  });
  env.h.sandbox.Date.now = () => {
    reads += 1;
    const r = wall;
    wall += 1020; // 1020 ms delay makes read 2 >= 35000 duration
    return r;
  };

  env.h.sandbox.rop2MiniStep({ type: 'tick', nowMs: 33990, frames: 1 });
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');

  env.h.paint();

  const audit = JSON.parse(env.h.canvas.dataset.rop2MiniPaint);
  const stimerClips = audit.images.filter((i) => i.src === 'i/IMG_STIMER').map((i) => i.clipX);

  assert.deepEqual(stimerClips, [0, 0, 70], 'second-read exhaustion forces [0, 0, 70] clips');
  assert.equal(audit.popup, 'failure', 'must enter failure on full-duration exhaustion');
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'failure');
});

test('S13-V02: timer pause sample follows all three digits (MC_knlCurrentTime @0x64d18)', () => {
  const appSrc = fs.readFileSync('src/packs/rop2/index.js', 'utf8');

  // Box drawn at 34010. First clip takes 20 ms -> wall advances to 34030.
  // Fresh SetPop TimerPause sample at 0x64d18 samples 34030 and banks 24030 (not 24010).
  let clipCostPaid = false;
  const env = createTimingHost({
    src: appSrc,
    headNow: 34010,
    onDrawImage: (img) => {
      if (img?.src === 'i/IMG_STIMER' && !clipCostPaid) {
        env.now = 34030;
        clipCostPaid = true;
      }
    },
  });

  env.h.sandbox.rop2MiniStep({ type: 'tick', nowMs: 33990, frames: 1 });
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');

  env.h.paint();

  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'failure');
  assert.equal(env.h.sandbox.rop2Mini.state.timer.accumMs, 24030, 'post-digits pause sample banks 24030 ms');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s14-minigame-loader.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s14-minigame-loader", async () => {
// S14-02 / S14-03: the minigame op20 handoff + loader frame (loadWhat 6).
//
// Native: EventMgr_tickEvent @0x3fa04 op-0x14 arm calls MiniGame_LoadMiniGame
// @0x67ce0 (@0x3fa74) and immediately EventMgr_initTemp @0x3bcbc (@0x3fa78) ->
// EventMgr_initTextBox @0x3a3b8 (@0x3bcc8), which stores 0 into MainFrame[0]
// (`mov r5,#0` @0x3a3d8; `bl MainFrame_Get` @0x3a408; `str r5,[r0]` @0x3a410).
// MiniGame_LoadMiniGame pauses only the chapter clock (GameFrame_TimerPause
// @0x67cf4) and installs LoadFrame; it never calls GameFrame_PlaytimePause
// @0x42f98, so _lPlayTime keeps running and folds the whole real now-start
// interval later. On the next timerCB @0x68c60 (the loader callback),
// MainFrame_Process @0x5bf9c counts ONE frame (0 -> 1 at @0x5bfa4-0x5bfb4) and
// calls LoadFrame_Process @0x5b6f8, whose case 6 (@0x5b760) runs
// MiniGame_LoadRes @0x68810 synchronously and tail-calls LoadFrame_Finalize
// @0x5b628 (key-5 arm @0x5b674 -> @0x5b6b8 MiniGame_SetElementFunc @0x67d40 ->
// MainFrame_ElementAt @0x5b980 slot 0x968 = nBASE_Render). That same timerCB's
// MainFrame_Render @0x5b80c therefore runs the first MiniGame_Render @0x68620
// with MainFrame[0] == 1, and EventMgr_drawDnArrow @0x39ec4 (via
// MiniGame_DrawPopUp @0x659f4) draws the intro down-arrow iff count % 10 <= 4
// (@0x39efc): counts 1..4 visible, 5..9 hidden, 10..14 visible.
//
// The tests drive the real RoP2GameSession over shipped maps.json to the real
// op20 handoff and then run the real mountRoP2Minigame / rop2GameSlice /
// paintRoP2MiniFrame of src/app.js (via tests/helpers/rop2-mini-host.js).


const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const appSrc = readFileSync(resolve(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const mapsPath = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((rel) => resolve(ROOT, rel))
  .find((abs) => existsSync(abs));
const scenario = mapsPath
  ? loadRoP2Scenario(JSON.parse(readFileSync(mapsPath, 'utf8')))
  : null;
const vmMaps = scenario
  ? [...scenario.byScene.values()].map((s) => ({
    ...s,
    id: s.sceneId,
    conditions: s.conditions,
    functions: s.functions,
    strings: s.strings,
  }))
  : null;
const imgDim = new Map();
for (let i = 0; i < 47; i += 1) imgDim.set(i, { w: 300, h: 400 });

function driveSessionToOp20(sceneId, okEventId = null) {
  assert.ok(vmMaps, 'RoP2 maps.json must be present in the checkout');
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDim,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  const drainUntilMinigameOrIdle = () => {
    let guard = 0;
    let beforeOp20 = -1;
    while (guard < 600 && session.busy && session.wait !== 'minigame') {
      guard += 1;
      if (session.wait === 'dialogue') {
        beforeOp20 = session.gameFrameCount;
        session.advanceDialogue();
      } else if (session.wait === 'select') {
        session.respondSelect(0);
      } else if (session.wait === 'popup') {
        session.dismissPopup();
      } else {
        beforeOp20 = session.gameFrameCount;
        session.tick();
      }
    }
    return beforeOp20;
  };
  session.loadMap(sceneId);
  let beforeOp20 = drainUntilMinigameOrIdle();
  if (okEventId !== null && session.wait !== 'minigame') {
    for (let i = 0; i < 3; i += 1) session.tick();
    session.dispatchEvent(ROP2_PACK.triggers.ok, okEventId);
    beforeOp20 = drainUntilMinigameOrIdle();
  }
  assert.equal(session.wait, 'minigame', `scene ${sceneId} reached the real op20 minigame wait`);
  const host = createRealRoP2HostContext({
    src: appSrc,
    session,
    artDelivery: 'deferred',
    initialPumpTs: 1000,
  });
  return { host, session, beforeOp20 };
}

// The production paint path (paintRoP2MiniFrame) publishes the audited draw
// plan on the canvas dataset; the intro popup entry carries the arrow gate
// EventMgr_drawDnArrow @0x39ec4 applies (@0x39efc: count % 10 <= 4).
function popupArrow(host) {
  const raw = host.canvas.dataset.rop2MiniPaint;
  assert.ok(raw, 'the production paint ran (paintRoP2MiniFrame)');
  const popup = (JSON.parse(raw).text ?? []).find((entry) => entry.kind === 'popup');
  assert.ok(popup, 'the intro popup card was planned');
  return popup.arrow;
}

test('S14-02: loader-wait slices charge the measured interval to playtime (PlaytimePause @0x42f98 folds now-start)', () => {
  const { host, session } = driveSessionToOp20(92);
  const before = session.game.playTimeMs ?? 0;
  host.mount();
  assert.equal(host.sandbox.rop2MiniMounting, true, 'the art fetch is in flight');
  // Admitted frames whose real wall intervals differ from the nominal 50 ms.
  for (const dt of [200, 700, 150]) host.sandbox.rop2GameSlice(dt);
  assert.equal(host.getMini(), null, 'art still pending: no minigame element yet');
  assert.equal((session.game.playTimeMs ?? 0) - before, 1050,
    'playtime runs through the loader wait for the full real interval, not 3 x 50 ms');
});

test('S14-03: real op20 handoff zeroes MainFrame[0] (initTemp @0x3fa78 -> initTextBox @0x3a410), loader counts 0->1 once, and first minigame frame reuses 1', async () => {
  // Scene 92 entry runs dialogue + focus/camera effects before op20(8,-1), so
  // session.gameFrameCount is non-zero (31) entering the op20 tick.
  const { host, session, beforeOp20 } = driveSessionToOp20(92);
  assert.ok(beforeOp20 > 0, `scene 92 accumulated non-zero MainFrame count (${beforeOp20}) before op20`);
  assert.equal(session.gameFrameCount, 0,
    'EventMgr_tickEvent @0x3fa78 -> EventMgr_initTemp @0x3bcbc -> EventMgr_initTextBox @0x3a410 zeroes MainFrame[0] on op20');

  // The handoff slice itself is the one counted loadWhat-6 loader frame (0 -> 1);
  // extra slices while art is still mounting do not step MainFrame[0] again.
  for (let i = 0; i < 5; i += 1) host.sandbox.rop2GameSlice(50);
  assert.equal(host.sandbox.rop2MiniMounting, true);
  assert.equal(session.gameFrameCount, 1,
    'five slices waiting for the same art request advance MainFrame[0] once (0 -> 1)');

  await host.deliverArt({ bg: null });
  await new Promise((done) => setImmediate(done)); // let the slice-started mount settle
  assert.ok(host.getMini(), 'art settled: the minigame element is installed');

  // timerCB @0x68c60 runs MainFrame_Process @0x5bf9c (0 -> 1) and MainFrame_Render
  // @0x5b80c in one callback; LoadFrame_Process case 6 @0x5b760 installs
  // MiniGame_Render @0x68620 into slot 0x968 (@0x5b980), so the first
  // MiniGame_Render reuses count 1 (loaderCounted) and subsequent callbacks
  // step 2, 3, ..., producing 1..4 visible, 5..9 hidden, 10..14 visible.
  for (let expected = 1; expected <= 14; expected += 1) {
    host.sandbox.rop2GameSlice(50);
    assert.equal(session.gameFrameCount, expected,
      `minigame frame ${expected}: MainFrame[0] === ${expected}`);
    host.paint();
    const wantArrow = (expected % 10) <= 4;
    assert.equal(popupArrow(host), wantArrow,
      `minigame frame ${expected} (count ${expected}): intro arrow visible=${wantArrow} (@0x39efc count%10<=4)`);
  }
});

test('S14-03: dialogue-to-op20 (scene 27) and fade-to-op20 (scene 89) launches both enter intro arrow phase 1..4 visible, 5..9 hidden, 10 visible', async () => {
  for (const [sceneId, okEventId, slot] of [[27, 2, 6], [89, 3, 9]]) {
    const { host, session, beforeOp20 } = driveSessionToOp20(sceneId, okEventId);
    assert.equal(session.pendingRequest?.slot, slot, `scene ${sceneId}: launched slot ${slot}`);
    assert.ok(beforeOp20 > 0, `scene ${sceneId}: non-zero MainFrame[0] (${beforeOp20}) before op20`);
    assert.equal(session.gameFrameCount, 0,
      `scene ${sceneId}: op20 handoff zeroed MainFrame[0] (@0x3fa78 -> @0x3a410)`);

    host.sandbox.rop2GameSlice(50); // loadWhat-6 loader callback: 0 -> 1
    assert.equal(session.gameFrameCount, 1, `scene ${sceneId}: loader slice count is 1`);
    await host.deliverArt({ bg: null });
    await new Promise((done) => setImmediate(done));

    const phases = [];
    for (let expected = 1; expected <= 10; expected += 1) {
      host.sandbox.rop2GameSlice(50);
      assert.equal(session.gameFrameCount, expected, `scene ${sceneId}: frame ${expected} count`);
      host.paint();
      phases.push(popupArrow(host));
    }
    assert.deepEqual(
      phases,
      [true, true, true, true, false, false, false, false, false, true],
      `scene ${sceneId}: intro arrow visible at counts 1..4, hidden at 5..9, visible at 10`,
    );
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s14-r3-01-loading-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s14-r3-01-loading-input", async () => {
      const ROP2_MG_POPUP = POPUP;
      const realPaintRoP2Minigame = paintRoP2Minigame;
/** S14-01 (round 3): inputs arriving while minigame resources load wait in the
 *  GL-thread event queue and reach the newly installed minigame callbacks after
 *  the synchronous loading frame completes.
 *
 *  Native classes.dex & libroomofprey2.arm32:
 *   - GameSurface.queueKey (DEX @0x3d1d4 -> queueEvent @0x3d1ee ->
 *     lambda$queueKey$2 @0x3cea8 -> NativeBridge.key @0x3ceda) and
 *     GameSurface.queueTouch (DEX @0x3d1f8 -> queueEvent @0x3d21c ->
 *     lambda$queueTouch$3 @0x3cef8 -> NativeBridge.touch @0x3cf22) wait behind
 *     synchronous GameSurface.onDrawFrame -> NativeBridge.frame (DEX @0x3cfb2).
 *   - timerCB @0x68c60 runs MainFrame_Process @0x68c80 (-> LoadFrame_Process
 *     @0x5b760 -> MiniGame_LoadRes @0x68810 -> LoadFrame_Finalize @0x5b6b8 ->
 *     MiniGame_SetElementFunc @0x67d40) and MainFrame_Render @0x68c84 (first
 *     MiniGame_Render @0x68620, seeing NOKEY) in one callback before returning.
 *   - MiniGame_SetElementFunc @0x67d40 installs MiniGame_KeyPressed @0x640d4,
 *     MiniGame_KeyReleased @0x64104, and MainFrame_ElementPointXY @0x5bec8
 *     (@0x67d94); on the next minigame frame MiniGame_KeyProc @0x67f98 accepts
 *     -5 on INTRO (@0x68098..0x680a0) and calls MiniGame_SetPop(-1) (@0x680d0).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const assetsDir = path.join(ROOT, 'public', 'assets2');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const mapsJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return null;
}

const elfPath = locatePack2Elf(ROOT);
const BIN = elfPath && fs.existsSync(elfPath) ? fs.readFileSync(elfPath) : null;

function extractFunctionsAndListeners(src, fnNames) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(fnNames);
  const found = new Map();
  let keydownSrc = null;
  let keyupSrc = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    if (node.type === 'CallExpression' && node.callee?.property?.name === 'addEventListener') {
      const evt = node.arguments?.[0]?.value;
      const handler = node.arguments?.[1];
      if (evt === 'keydown' && handler) {
        const text = src.slice(handler.start, handler.end);
        if (text.includes('minigame-load:null-key')) keydownSrc = text;
      } else if (evt === 'keyup' && handler) {
        const text = src.slice(handler.start, handler.end);
        if (text.includes('rop2KeyReleaseRoute')) keyupSrc = text;
      }
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of fnNames) {
    assert.ok(found.has(name), `expected ${name} in src/app.js`);
  }
  assert.ok(keydownSrc, 'expected pack-2 keydown listener in src/app.js');
  assert.ok(keyupSrc, 'expected pack-2 keyup listener in src/app.js');
  return { found, keydownSrc, keyupSrc };
}

function makeFakeContext(canvas) {
  return {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: false,
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    rect() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    arc() {},
    fill() {},
    stroke() {},
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    setTransform() {},
    drawImage() {},
    fillText() {},
    measureText() { return { width: 10 }; },
    putImageData() {},
    getImageData(_x, _y, w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    createImageData(w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

const flushAsync = async () => {
  for (let i = 0; i < 24; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

async function createLoadingInputHarness({ startClock = 50000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = makeFakeContext(canvas);
  const loadedPngPaths = [];
  let artGate = null;

  const renderer = {
    ctx,
    loadImage: async (src) => {
      const s = String(src);
      const idx = s.indexOf('assets2/');
      const rel = idx >= 0 ? s.slice(idx + 'assets2/'.length) : s;
      const diskPath = path.join(assetsDir, rel);
      const bytes = await fsp.readFile(diskPath);
      loadedPngPaths.push(rel);
      assert.equal(bytes.readUInt32BE(0), 0x89504e47, `shipped PNG signature for ${rel}`);
      const width = bytes.readUInt32BE(16);
      const height = bytes.readUInt32BE(20);
      if (artGate) await artGate;
      return { width, height, px: new Uint8ClampedArray(width * height * 4) };
    },
  };

  const rop2 = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();
  const miniPaints = [];

  const fnNames = [
    'ensureRoP2MiniArt',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'rop2MiniKeyForEvent',
    'rop2KeyReleaseRoute',
    'routeRoP2LogicalTap',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'paintRoP2MiniFrame',
    'rop2GameSlice',
    'rop2PaintFrame',
    'rop2FrameOwnerOnce',
    'rop2Pump',
  ];
  const { found, keydownSrc, keyupSrc } = extractFunctionsAndListeners(appSrc, fnNames);

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Set,
    Uint8Array,
    JSON,
    Promise,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    ROP2_MG_SLOT_ART,
    ROP2_DRAW_BACK: {},
    ROP2_KEY,
    ROP2_NOKEY,
    parseSpriteRecord,
    getSwitchEvent,
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2MiniGameKeyPressed,
    rop2MiniGameKeyReleased,
    rop2GameFrameKeyReleased,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2MiniGameProcessFrame,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    describeRoP2MinigameDraw,
    validateRoP2MinigameArt,
    paintRoP2Minigame: (paintCtx, plan, art) => {
      miniPaints.push({ popup: plan.popup, gameFrameCount: rop2.session.gameFrameCount });
      return realPaintRoP2Minigame(paintCtx, plan, art);
    },
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    requestAnimationFrame: () => {},
    rop2KeyLatch: keyLatch,
    rop2Session: {
      minigameCreateCtx: (slot) => rop2.session.minigameCreateCtx(slot),
      minigameResolve: (pack) => rop2.session.resolveMinigame(pack),
      minigameAdvanceClock: (deltaMs, tailClock) => rop2.session.advanceGameClock(deltaMs, 1, tailClock),
    },
    rop2VmFn: (name) => rop2.session[name],
    rop2HostArt: { font: null },
    ensureRoP2HostArt: async () => ({ font: null }),
    rop2TimerArt: null,
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2InputLive: () => !sandbox.rop2AppHidden,
    rop2MenuKeyConsumed: false,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2GameFrameOwnsKeys: (snap) => Boolean(snap && !snap.error && snap.wait === null),
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2EventReturnFrame: false,
    rop2WorldOkDue: false,
    rop2WorldNav: { mapId: 50, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '50:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2OptOverlay: null,
    rop2RepaintChain: Promise.resolve(),
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {} },
    rop2Host: {
      audio: { handle: () => {}, noteGesture: () => {} },
      title: { tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false },
      select: { tick: () => {}, paint: () => {}, handlePointer: () => 'none' },
      acquisition: { tick: () => {}, paint: () => {}, handlePointer: () => 'none' },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    rop2DeferInput: () => {},
    rop2EventOwnsTouch: () => false,
    rop2QmClosedTapFrameHead: () => {},
    rop2EventTouchFrameHead: () => {},
    rop2RepaintAfterTap: async () => {},
    rop2RepaintScheduled: async () => {},
    paintRoP2Overlays: () => {},
    publishRoP2BandAudit: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (c) => ({ cursor: c, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    abortRoP2Minigame: () => false,
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle';
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    document: { getElementById: () => null },
  };

  const context = vm.createContext(sandbox);
  vm.runInContext(fnNames.map((n) => found.get(n)).join('\n\n'), context);
  const keydown = vm.runInContext(`(${keydownSrc})`, context);
  const keyup = vm.runInContext(`(${keyupSrc})`, context);

  return {
    rop2,
    session: rop2.session,
    sandbox,
    canvas,
    keyLatch,
    loadedPngPaths,
    miniPaints,
    setClock: (ms) => { clock = ms; },
    setArtGate: (p) => { artGate = p; },
    keydown: (key) => keydown({ key, target: null, preventDefault() {}, stopPropagation() {} }),
    keyup: (key) => keyup({ key, target: null, preventDefault() {}, stopPropagation() {} }),
    tap: (x, y) => sandbox.routeRoP2LogicalTap(x, y),
    waitMountSettled: async () => {
      for (let i = 0; i < 200 && (sandbox.rop2MiniMounting || sandbox.rop2FrameBusy); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
      await flushAsync();
    },
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await flushAsync();
    },
  };
}

async function driveScene50ToClockOp20(rop2) {
  const chunk10 = scenario.byScene.get(50).functions.chunks.find((c) => c.id === 10);
  const ins = decodeRoP2Function(chunk10.hex, { mapId: 50, chunkId: 10 });
  const op20 = ins.find((i) => i.offset === 23);
  assert.equal(op20?.opcode, 20);
  assert.deepEqual(Array.from(op20?.operands ?? []), [5, 3]);

  rop2.enterScene(50);
  await rop2.renderRoom({ gameFrame: true, ptone: false });
  while (rop2.session.busy) {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else rop2.session.tick();
  }
  setSwitchEvent(rop2.session.game, 0xec, 1);
  setSwitchEvent(rop2.session.game, 0xed, 1);
  assert.equal(rop2.session.inspect(3), true, 'scene 50 zone 3 dispatches function 10');
  while (rop2.session.busy && rop2.session.wait !== 'minigame') {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else if (rop2.session.wait === 'popup') rop2.session.dismissPopup();
    else rop2.session.tick();
  }
  assert.equal(rop2.session.wait, 'minigame');
  assert.equal(rop2.session.pendingRequest?.slot, 5);
  assert.equal(rop2.session.pendingRequest?.backImgIdx, 3);
}

async function driveScene27ToBalanceOp20(rop2) {
  rop2.enterScene(27);
  await rop2.renderRoom({ gameFrame: true, ptone: false });
  while (rop2.session.busy) {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else rop2.session.tick();
  }
  assert.equal(rop2.session.inspect(2), true, 'scene 27 zone 2 dispatches function 12');
  while (rop2.session.busy && rop2.session.wait !== 'minigame') {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else if (rop2.session.wait === 'popup') rop2.session.dismissPopup();
    else rop2.session.tick();
  }
  assert.equal(rop2.session.wait, 'minigame');
  assert.equal(rop2.session.pendingRequest?.slot, 6);
}

test('S14-01 ELF words: LoadFrame_Process @0x5b760 -> LoadFrame_Finalize @0x5b6b8 -> MiniGame_SetElementFunc @0x67d40; KeyProc @0x68098..-5 -> SetPop(-1)', (t) => {
  if (!BIN) {
    t.diagnostic('pack-2 ELF not present; word pins skipped');
    return;
  }
  const u32 = (va) => BIN.readUInt32LE(va);
  assert.equal(u32(0x5b760), 0xeb00342a, 'LoadFrame_Process: bl MiniGame_LoadRes (@0x68810)');
  assert.equal(u32(0x5b6b8), 0xeb0031a0, 'LoadFrame_Finalize: bl MiniGame_SetElementFunc (@0x67d40)');
  assert.equal(u32(0x67d88), 0xebffcefc, 'MiniGame_SetElementFunc: bl MainFrame_ElementAt (@0x5b980)');
  assert.equal(u32(0x67d94), 0xeaffd04b, 'MiniGame_SetElementFunc: b MainFrame_ElementPointXY (@0x5bec8)');
  assert.equal(u32(0x68098), 0xe3700005, 'MiniGame_KeyProc: cmn r0, #5 (-5 OK)');
  assert.equal(u32(0x6809c), 0x13500035, 'MiniGame_KeyProc: cmpne r0, #0x35');
  assert.equal(u32(0x680cc), 0xe3e00000, 'MiniGame_KeyProc: mvn r0, #0 (-1 PLAY)');
  assert.equal(u32(0x680d0), 0xebfff6b9, 'MiniGame_KeyProc: bl MiniGame_SetPop (@0x65bbc)');
});

test('S14-01 keyboard: Enter pressed and held during cold shipped ID5 resource load is delivered after loading and dismisses INTRO on the next frame', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingInputHarness({ startClock: 50000 });
  await driveScene50ToClockOp20(h.rop2);

  await h.pumpAt(50000); // arms timer deadline at 50050; pre-loading LoadFrame interval

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  // Start the loadWhat-6 callback at 50050: ensureRoP2MiniArt reads real shipped PNGs and awaits artGate.
  await h.pumpAt(50050);
  for (let i = 0; i < 50 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(h.sandbox.rop2Mini, null, 'rop2Mini is not published while resource load is pending');
  assert.equal(h.sandbox.rop2MiniMounting, true, 'loadWhat-6 resource load is in flight');
  assert.ok(h.loadedPngPaths.length >= 1, 'real shipped PNG read began through ensureRoP2MiniArt');

  // Press and hold Enter while resource loading is in flight (GameSurface.queueKey @0x3d1d4).
  h.keydown('Enter');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:defer-minigame-loading');
  assert.equal(h.keyLatch.code, ROP2_NOKEY, 'queued key waits until MiniGame_SetElementFunc');

  // Finish loading: Frame 1 paints INTRO (saw NOKEY), then queued Enter latches on MiniGame_KeyPressed.
  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();

  assert.equal(h.canvas.dataset.rop2MiniError, undefined);
  assert.ok(h.sandbox.rop2Mini, 'Clock ID5 mounted from shipped assets');
  assert.equal(h.miniPaints.length, 1, 'loading frame painted the initial minigame frame');
  assert.equal(h.miniPaints[0].popup, ROP2_MG_POPUP.INTRO, 'loading frame painted INTRO');
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO);
  assert.equal(h.keyLatch.code, ROP2_KEY.OK, 'queued Enter latched after loading frame completed');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame');

  // Next scheduled minigame frame consumes the latched -5 and transitions INTRO -> PLAY.
  await h.pumpAt(50100);
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY, 'next minigame frame dismissed INTRO to PLAY');
  assert.equal(h.keyLatch.code, ROP2_NOKEY);
});

test('S14-01 keyup & pre-loader distinction: Enter released during resource load clears latch; inputs before the loading callback stay dropped', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingInputHarness({ startClock: 60000 });
  await driveScene50ToClockOp20(h.rop2);

  await h.pumpAt(60000); // pre-loading LoadFrame interval [60000, 60050)
  assert.equal(h.sandbox.rop2MiniMounting, false);

  // Genuine pre-loading LoadFrame interval: MainFrame_NullKey / MainFrame_NullPoint drop inputs.
  h.keydown('Enter');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame-load:null-key');
  await h.tap(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:minigame-load:null-touch');

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  // Start the loadWhat-6 callback at 60050: press AND release Enter before art finishes.
  await h.pumpAt(60050);
  assert.equal(h.sandbox.rop2MiniMounting, true);
  h.keydown('Enter');
  h.keyup('Enter');
  assert.equal(h.canvas.dataset.rop2KeyRelease, 'defer-minigame-loading');

  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();

  assert.ok(h.sandbox.rop2Mini);
  assert.equal(h.keyLatch.code, ROP2_NOKEY, 'queued keyup cleared the queued keydown via MiniGame_KeyReleased');
  assert.equal(h.canvas.dataset.rop2KeyRelease, 'minigame');

  await h.pumpAt(60100);
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO, 'released Enter did not dismiss INTRO');
});

test('S14-01 touch: in-frame tap arriving during shipped ID6 resource load is stored after loading and dismisses INTRO on the next frame', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingInputHarness({ startClock: 70000 });
  await driveScene27ToBalanceOp20(h.rop2);

  await h.pumpAt(70000);

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  await h.pumpAt(70050);
  assert.equal(h.sandbox.rop2Mini, null);
  assert.equal(h.sandbox.rop2MiniMounting, true);

  // Tap (120, 200) while Balance ID6 PNGs are loading (GameSurface.queueTouch @0x3d1f8).
  await h.tap(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:defer-minigame-loading');
  assert.equal(h.keyLatch.touch, null, 'queued touch is not stored before MiniGame_SetElementFunc');

  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();

  assert.ok(h.sandbox.rop2Mini, 'Balance ID6 mounted from shipped assets');
  assert.equal(h.miniPaints.length, 1);
  assert.equal(h.miniPaints[0].popup, ROP2_MG_POPUP.INTRO, 'loading frame painted INTRO before touch');
  assert.deepEqual(h.keyLatch.touch, { x: 120, y: 200 }, 'queued tap stored via MainFrame_setTouchPoint');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:minigame:touch-pending');

  await h.pumpAt(70100);
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY, 'next minigame frame walked tap and dismissed INTRO');
  assert.equal(h.keyLatch.touch, null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s14-r3-02-loading-hide.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s14-r3-02-loading-hide", async () => {
      const ROP2_MG_POPUP = POPUP;
/** S14-02 (round 3): hiding during minigame resource loading executes after the
 *  synchronous loading frame installs MiniGame_SetElementFunc, sampling live
 *  wall time when the deferred pause callback executes (including any interval
 *  swallowed by that frame) and preserving GL-thread queue order with queued
 *  inputs; the resume runs on the next draw, after the queue is drained.
 *
 *  Native classes.dex & libroomofprey2.arm32:
 *   - GameSurface.pauseGuestForActivity (DEX @0x3d1a4 -> queueEvent @0x3d1ca ->
 *     lambda$pauseGuestForActivity$0 @0x3ce54 -> NativeBridge.pause @0x3ce7e)
 *     cannot interleave synchronous GameSurface.onDrawFrame -> NativeBridge.frame
 *     (DEX @0x3cfb2); a pause arriving during resource loading runs after the
 *     loading frame completes.
 *   - GameSurface.queueKey (DEX @0x3d1d4 -> @0x3d1ee -> lambda$queueKey$2
 *     @0x3cea8) checks !guestPaused && !activityPauseRequested (@0x3cec8..0x3ced4)
 *     at callback execution time; GameSurface.queueTouch (DEX @0x3d1f8 ->
 *     @0x3d21c -> lambda$queueTouch$3 @0x3cef8) checks !guestPaused (@0x3cf18).
 *   - LoadFrame_Process @0x5b760 -> LoadFrame_Finalize @0x5b6b8 ->
 *     MiniGame_SetElementFunc @0x67d40 (@0x67d58..0x67d88) installs
 *     GameFrame_ShowNotify @0x43138 and GameFrame_HideNotify @0x43158.
 *   - GameFrame_HideNotify @0x43158 calls GameFrame_PlaytimePause(1) @0x42f98
 *     (@0x43164), sampling MC_knlCurrentTime (@0x42fd4 -> @0x79b6c) when the
 *     callback executes, banking now - start (@0x42fd4..0x42ff8), and setting
 *     _bPlaytimePause (+0x38) to 1; GameFrame_ShowNotify @0x43138 calls
 *     GameFrame_PlaytimePause(0) (@0x43148), stamping a new start (@0x42fc8..
 *     0x42fcc) without adding the hidden gap.
 *   - The deferred resume is a GL-thread draw, gated by the LIVE
 *     activityPauseRequested: resumeGuestOnGlThreadIfNeeded (classes.dex
 *     @0x3d274..0x3d278) returns while it is set and onDrawFrame
 *     (@0x3cfa2..0x3cfaa) skips the helper on the same flag. A hide after a
 *     queued show therefore keeps guestResumeRequested pending/guestPaused
 *     true: no ShowNotify, so playtime, chapter time and BGM stay stopped.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const assetsDir = path.join(ROOT, 'public', 'assets2');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const mapsJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return null;
}

const elfPath = locatePack2Elf(ROOT);
const BIN = elfPath && fs.existsSync(elfPath) ? fs.readFileSync(elfPath) : null;

function extractFunctionsAndListeners(src, fnNames) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(fnNames);
  const found = new Map();
  let keydownSrc = null;
  let keyupSrc = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    if (node.type === 'CallExpression' && node.callee?.property?.name === 'addEventListener') {
      const evt = node.arguments?.[0]?.value;
      const handler = node.arguments?.[1];
      if (evt === 'keydown' && handler) {
        const text = src.slice(handler.start, handler.end);
        if (text.includes('minigame-load:null-key')) keydownSrc = text;
      } else if (evt === 'keyup' && handler) {
        const text = src.slice(handler.start, handler.end);
        if (text.includes('rop2KeyReleaseRoute')) keyupSrc = text;
      }
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of fnNames) {
    assert.ok(found.has(name), `expected ${name} in src/app.js`);
  }
  assert.ok(keydownSrc, 'expected pack-2 keydown listener in src/app.js');
  assert.ok(keyupSrc, 'expected pack-2 keyup listener in src/app.js');
  return { found, keydownSrc, keyupSrc };
}

function makeFakeContext(canvas) {
  return {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: false,
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    rect() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    arc() {},
    fill() {},
    stroke() {},
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    setTransform() {},
    drawImage() {},
    fillText() {},
    measureText() { return { width: 10 }; },
    putImageData() {},
    getImageData(_x, _y, w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    createImageData(w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

const flushAsync = async () => {
  for (let i = 0; i < 24; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

async function createLoadingLifecycleHarness({ startClock = 100000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = makeFakeContext(canvas);
  const loadedPngPaths = [];
  const audioLog = [];
  let artGate = null;

  const renderer = {
    ctx,
    loadImage: async (src) => {
      const s = String(src);
      const idx = s.indexOf('assets2/');
      const rel = idx >= 0 ? s.slice(idx + 'assets2/'.length) : s;
      const diskPath = path.join(assetsDir, rel);
      const bytes = await fsp.readFile(diskPath);
      loadedPngPaths.push(rel);
      assert.equal(bytes.readUInt32BE(0), 0x89504e47, `shipped PNG signature for ${rel}`);
      const width = bytes.readUInt32BE(16);
      const height = bytes.readUInt32BE(20);
      if (artGate) await artGate;
      return { width, height, px: new Uint8ClampedArray(width * height * 4) };
    },
  };

  const rop2 = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();

  const fnNames = [
    'ensureRoP2MiniArt',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'rop2MiniKeyForEvent',
    'rop2KeyReleaseRoute',
    'routeRoP2LogicalTap',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'paintRoP2MiniFrame',
    'rop2GameSlice',
    'rop2PaintFrame',
    'rop2FrameOwnerOnce',
    'rop2ResumeInputFrameDone',
    'rop2Pump',
    'rop2OnAppHide',
    'rop2OnAppShow',
  ];
  const { found, keydownSrc, keyupSrc } = extractFunctionsAndListeners(appSrc, fnNames);

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Set,
    Uint8Array,
    JSON,
    Promise,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    ROP2_MG_SLOT_ART,
    ROP2_DRAW_BACK: {},
    ROP2_KEY,
    ROP2_NOKEY,
    parseSpriteRecord,
    getSwitchEvent,
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2MiniGameKeyPressed,
    rop2MiniGameKeyReleased,
    rop2GameFrameKeyReleased,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2MiniGameProcessFrame,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    describeRoP2MinigameDraw,
    validateRoP2MinigameArt,
    paintRoP2Minigame,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    requestAnimationFrame: () => {},
    rop2KeyLatch: keyLatch,
    rop2Session: {
      minigameCreateCtx: (slot) => rop2.session.minigameCreateCtx(slot),
      minigameResolve: (pack) => rop2.session.resolveMinigame(pack),
      minigameAdvanceClock: (deltaMs, tailClock) => rop2.session.advanceGameClock(deltaMs, 1, tailClock),
    },
    rop2VmFn: (name) => rop2.session[name],
    rop2HostArt: { font: null },
    ensureRoP2HostArt: async () => ({ font: null }),
    rop2TimerArt: null,
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2ResumeInputFrameDone: () => {},
    rop2InputLive: () => !sandbox.rop2AppHidden,
    rop2MenuKeyConsumed: false,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2GameFrameOwnsKeys: (snap) => Boolean(snap && !snap.error && snap.wait === null),
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2EventReturnFrame: false,
    rop2WorldOkDue: false,
    rop2WorldNav: { mapId: 50, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '50:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2OptOverlay: null,
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2Menu: { isOpen: () => false, networkHide: () => {} },
    rop2Qm: { open: false },
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {} },
    rop2Host: {
      audio: {
        handle: (ev) => { audioLog.push(`handle:${ev?.type}:${ev?.phase ?? ''}`); },
        suspend: () => { audioLog.push('suspend'); },
        resume: () => { audioLog.push('resume'); },
        noteGesture: () => {},
      },
      title: { tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false, hideNotify: () => {}, showNotify: () => {}, networkHide: () => {} },
      select: { tick: () => {}, paint: () => {}, handlePointer: () => 'none' },
      acquisition: { tick: () => {}, paint: () => {}, handlePointer: () => 'none' },
      gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    rop2DeferInput: () => {},
    rop2EventOwnsTouch: () => false,
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2QmClosedTapFrameHead: () => {},
    rop2EventTouchFrameHead: () => {},
    rop2RepaintAfterTap: async () => {},
    rop2RepaintScheduled: async () => {},
    paintRoP2Overlays: () => {},
    publishRoP2BandAudit: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (c) => ({ cursor: c, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    abortRoP2Minigame: () => false,
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle';
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    document: { getElementById: () => null },
  };

  const context = vm.createContext(sandbox);
  vm.runInContext(fnNames.map((n) => found.get(n)).join('\n\n'), context);
  const keydown = vm.runInContext(`(${keydownSrc})`, context);
  const keyup = vm.runInContext(`(${keyupSrc})`, context);

  return {
    rop2,
    session: rop2.session,
    sandbox,
    canvas,
    keyLatch,
    loadedPngPaths,
    audioLog,
    setClock: (ms) => { clock = ms; },
    setArtGate: (p) => { artGate = p; },
    mount: () => sandbox.mountRoP2Minigame(),
    hideAt: (ms) => { clock = ms; sandbox.rop2OnAppHide(); },
    showAt: (ms) => { clock = ms; sandbox.rop2OnAppShow(); },
    keydownAt: (ms, key) => {
      clock = ms;
      keydown({ key, target: null, preventDefault() {}, stopPropagation() {} });
    },
    keyupAt: (ms, key) => {
      clock = ms;
      keyup({ key, target: null, preventDefault() {}, stopPropagation() {} });
    },
    tapAt: async (ms, x, y) => {
      clock = ms;
      await sandbox.routeRoP2LogicalTap(x, y);
    },
    waitMountSettled: async () => {
      for (let i = 0; i < 200 && (sandbox.rop2MiniMounting || sandbox.rop2FrameBusy); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
      await flushAsync();
    },
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await flushAsync();
    },
  };
}

async function driveScene50ToClockOp20(rop2) {
  const chunk10 = scenario.byScene.get(50).functions.chunks.find((c) => c.id === 10);
  const ins = decodeRoP2Function(chunk10.hex, { mapId: 50, chunkId: 10 });
  const op20 = ins.find((i) => i.offset === 23);
  assert.equal(op20?.opcode, 20);
  assert.deepEqual(Array.from(op20?.operands ?? []), [5, 3]);

  rop2.enterScene(50);
  await rop2.renderRoom({ gameFrame: true, ptone: false });
  while (rop2.session.busy) {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else rop2.session.tick();
  }
  setSwitchEvent(rop2.session.game, 0xec, 1);
  setSwitchEvent(rop2.session.game, 0xed, 1);
  assert.equal(rop2.session.inspect(3), true);
  while (rop2.session.busy && rop2.session.wait !== 'minigame') {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else if (rop2.session.wait === 'popup') rop2.session.dismissPopup();
    else rop2.session.tick();
  }
  assert.equal(rop2.session.wait, 'minigame');
  assert.equal(rop2.session.pendingRequest?.slot, 5);
}

/** Scene 109's central door (eventId 3, progress bit 0x170) runs the shipped
 *  op20 operands [7,5] and launches minigame slot 7 with the scene BGM 8. */
async function driveScene109ToCentralDoor(rop2) {
  assert.equal(scenario.byScene.get(109).header.music, 8, 'shipped scene-109 music is BGM 8');
  setSwitchEvent(rop2.session.game, 0x170, 1);
  rop2.enterScene(109);
  await rop2.renderRoom({ gameFrame: true, ptone: false });
  const drain = () => {
    for (let n = 0; n < 1000 && rop2.session.busy && rop2.session.wait !== 'minigame'; n += 1) {
      if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
      else if (rop2.session.wait === 'popup') rop2.session.dismissPopup();
      else rop2.session.tick();
    }
  };
  drain();
  assert.equal(rop2.session.inspect(3), true);
  drain();
  assert.equal(rop2.session.wait, 'minigame');
  assert.equal(rop2.session.pendingRequest?.slot, 7);
}

/** Wrap the harness's reducer log with the REAL RoP2 audio adapter so
 *  GameFrame_HideNotify's SM_StopSound leg and ShowNotify's SM_PlayBg(1) leg
 *  are observed on the production executor, including the retained looping
 *  BGM restart from offset 0. */
function attachRealAudio(h, music) {
  const media = [];
  const audio = createRoP2AudioAdapter({
    canvas: h.canvas,
    elementOwner: () => 'MiniGame',
    inGame: () => true,
    createPlayer: (src) => ({
      src,
      loop: false,
      play() {
        media.push({ action: 'play', hidden: h.sandbox.rop2AppHidden, src: this.src });
        return Promise.resolve();
      },
      pause() {
        media.push({ action: 'pause', hidden: h.sandbox.rop2AppHidden, src: this.src });
      },
    }),
  });
  audio.mount();
  audio.handle({ type: 'map', music });
  audio.handle({ type: 'bgmCheck' });
  const previous = h.sandbox.rop2Host.audio;
  h.sandbox.rop2Host.audio = {
    handle: (ev) => { previous.handle(ev); return audio.handle(ev); },
    suspend: () => { previous.suspend(); return audio.suspend(); },
    resume: () => { previous.resume(); return audio.resume(); },
    noteGesture: () => {},
  };
  return { audio, media };
}

async function waitForFirstPng(h) {
  for (let i = 0; i < 50 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.ok(h.loadedPngPaths.length >= 1, 'shipped PNG read started');
}

test('S14-02 ELF words: MiniGame_SetElementFunc @0x67d40 installs GameFrame_HideNotify @0x43158 / ShowNotify @0x43138 -> PlaytimePause @0x42f98', (t) => {
  if (!BIN) {
    t.diagnostic('pack-2 ELF not present; word pins skipped');
    return;
  }
  const u32 = (va) => BIN.readUInt32LE(va);
  assert.equal(u32(0x67d88), 0xebffcefc, 'MiniGame_SetElementFunc: bl MainFrame_ElementAt (@0x5b980)');
  assert.equal(u32(0x43164), 0xebffff8b, 'GameFrame_HideNotify: bl GameFrame_PlaytimePause (@0x42f98)');
  assert.equal(u32(0x43148), 0xebffff92, 'GameFrame_ShowNotify: bl GameFrame_PlaytimePause (@0x42f98)');
  assert.equal(u32(0x42fa4), 0xe5d03038, 'GameFrame_PlaytimePause: ldrb r3, [r0, #0x38] (_bPlaytimePause)');
  assert.equal(u32(0x42fd4), 0xeb00dae4, 'GameFrame_PlaytimePause: bl MC_knlCurrentTime (@0x79b6c)');
});

test('S14-02 production pump replay: start 100000, enter loading 100050, request hide 100075, complete art 100550, show 102075 saves 550 ms', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(h.rop2);

  h.session.game.playTimeMs = 0;
  h.rop2.playtimePaused = false;
  h.rop2.gameplayResumeAt = 0;
  h.rop2.lastClockSampleAt = 0;

  // Start at 100000: arm the first 50 ms frame deadline at 100050.
  await h.pumpAt(100000);
  assert.equal(h.sandbox.rop2MiniMounting, false);
  assert.equal(h.session.game.playTimeMs, 0);

  // Enter loading at 100050 with shipped ID5 PNGs gated behind artGate.
  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));
  await h.pumpAt(100050);
  for (let i = 0; i < 50 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(h.sandbox.rop2Mini, null);
  assert.equal(h.sandbox.rop2MiniMounting, true);
  assert.ok(h.loadedPngPaths.length >= 1, 'shipped ID5 PNG read started');
  assert.equal(h.session.game.playTimeMs, 50, 'loadWhat-6 handoff slice banked 50 ms at 100050');

  // Request hide at 100075: GameSurface.pauseGuestForActivity (DEX @0x3d1a4 ->
  // queueEvent @0x3d1ca) queues NativeBridge.pause behind synchronous frame (@0x3cfb2).
  h.hideAt(100075);
  assert.equal(h.rop2.playtimePaused, false, 'playtime is NOT paused until the loading frame finishes');
  assert.equal(h.session.game.playTimeMs, 50, 'DOM hide request does not sample playtime early at 100075');

  // Complete successful art at 100550: deferred GameFrame_HideNotify @0x43158 ->
  // PlaytimePause(1) @0x42fd4 executes and samples live clock 100550.
  h.setClock(100550);
  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();
  assert.ok(h.sandbox.rop2Mini, 'ID5 mounted at 100550');
  assert.equal(h.rop2.playtimePaused, true, 'deferred GameFrame_HideNotify paused playtime after load');
  assert.equal(h.session.game.playTimeMs, 550, '50 ms + (100550 - 100050) = 550 ms banked at callback execution');
  assert.equal(h.sandbox.rop2FrameDue, 0, 'MainFrame_HideNotify @0x5c0d8 leaves frame timer disarmed while hidden');

  // Show at 102075: hidden 1525 ms interval [100550, 102075] is excluded; saved playtime is 550 ms.
  h.showAt(102075);
  // P2L9-NAT-01 (classes.dex @0x3cfac -> GameFrame_ShowNotify @0x43138): ShowNotify runs in first resumed host frame:
  await h.pumpAt(102075);
  assert.equal(h.rop2.playtimePaused, false);
  assert.equal(h.rop2.gameplayResumeAt, 102075);
  assert.equal(h.session.game.playTimeMs, 550);
  assert.equal(decodeRunSave(encodeRunSave(h.session.game)).playTimeMs, 550);
});

test('S14-02 pending across return with nonzero post-hide load: hide 100025, show 102025, complete art 102300 banks the full 2300 ms at callback execution', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(h.rop2);

  h.session.game.playTimeMs = 0;
  h.rop2.playtimePaused = false;
  h.rop2.gameplayResumeAt = 0;
  h.rop2.lastClockSampleAt = 0;

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  h.setClock(100000);
  const mountP = h.mount();
  for (let i = 0; i < 50 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(h.sandbox.rop2Mini, null, 'resource load still pending');
  assert.equal(h.sandbox.rop2MiniMounting, true);
  assert.ok(h.loadedPngPaths.length >= 1, 'shipped PNG read started');

  // Hide 25 ms after loading started: deferred behind ensureRoP2MiniArt.
  h.hideAt(100025);
  assert.equal(h.rop2.playtimePaused, false, 'lifecycle delivery deferred until resource load completes');
  assert.equal(h.session.game.playTimeMs, 0);

  // Return 2000 ms later while PNGs are still loading. resumeGuestForActivity
  // (classes.dex @0x3d224) only sets guestResumeRequested/activityPauseRequested
  // and requests a render; nothing re-anchors the playtime start yet.
  h.showAt(102025);
  assert.equal(h.session.game.playTimeMs, 0, 'no playtime sampled while the loading frame is still running');

  // Complete loading at 102300. The queued pause runnable now runs
  // GameFrame_HideNotify -> PlaytimePause(1) @0x42fd4 and samples 102300:
  // now - start = 2300 ms (the hidden 2000 ms included, exactly as the APK's
  // deferred callback does). The resume runs last, on the next draw, and only
  // then stamps the new start.
  h.setClock(102300);
  h.setArtGate(null);
  releaseArt();
  await mountP;
  await h.waitMountSettled();
  assert.ok(h.sandbox.rop2Mini, 'ID5 mounted cleanly after return');
  // resumeGuestForActivity @0x3d224 only requestRender. The loading-frame tail
  // runs HideNotify; ShowNotify waits for the next onDrawFrame @0x3cfac.
  assert.equal(h.rop2.playtimePaused, true, 'loading-frame tail runs HideNotify only');
  assert.equal(h.session.game.playTimeMs, 2300, 'PlaytimePause(1) banks 102300 - 100000 when the queued callback executes');
  assert.equal(h.rop2.resumeShowPending, true, 'queued show is parked for the next host frame');
  await h.pumpAt(102300);
  assert.equal(h.rop2.playtimePaused, false, 'next host frame runs GameFrame_ShowNotify');
  assert.equal(h.rop2.gameplayResumeAt, 102300, 'playtime resume anchored at the resumed draw');
  assert.equal(h.session.game.playTimeMs, 2300, 'hidden gap is not charged on resume');
  assert.equal(decodeRunSave(encodeRunSave(h.session.game)).playTimeMs, 2300);
});

test('S14-02 resolving while hidden & pre-loader distinction: art completing while hidden samples completion time; pre-loader interval preserves P2-S13-R2-V01', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(h.rop2);

  h.session.game.playTimeMs = 0;
  h.rop2.playtimePaused = false;
  await h.pumpAt(100000); // pre-loading LoadFrame interval [100000, 100050)
  assert.equal(h.sandbox.rop2MiniMounting, false);

  // Genuine pre-loading LoadFrame interval before the loadWhat-6 callback:
  // MainFrame_Null lifecycle callbacks leave playtimePaused=false and charge the gap.
  h.hideAt(100010);
  assert.equal(h.rop2.playtimePaused, false);
  h.showAt(102010);
  // P2L9-NAT-01: ShowNotify executes in first resumed host frame:
  await h.pumpAt(102010);
  assert.equal(h.session.game.playTimeMs, 2000, 'pre-loading LoadFrame interval still banks hidden gap (P2-S13-R2-V01)');

  // Now start the loadWhat-6 callback (showAt re-armed due = 102020):
  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));
  await h.pumpAt(102020);
  assert.equal(h.sandbox.rop2MiniMounting, true);
  const playAfterLoadSlice = h.session.game.playTimeMs;

  // Hide 25 ms into the loading callback, let shipped PNGs resolve at 102500 (480 ms load), then return at 104045.
  h.hideAt(102045);
  assert.equal(h.rop2.playtimePaused, false, 'deferred until art resolves');
  assert.equal(h.session.game.playTimeMs, playAfterLoadSlice);

  h.setClock(102500);
  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();
  assert.ok(h.sandbox.rop2Mini, 'ID5 finished loading while hidden');
  assert.equal(h.rop2.playtimePaused, true);
  assert.equal(h.session.game.playTimeMs, playAfterLoadSlice + 480, '480 ms load frame banked when HideNotify executes at 102500');

  h.showAt(104045);
  // P2L9-NAT-01: ShowNotify executes in first resumed host frame:
  await h.pumpAt(104045);
  assert.equal(h.rop2.playtimePaused, false);
  assert.equal(h.rop2.gameplayResumeAt, 104045);
  assert.equal(h.session.game.playTimeMs, playAfterLoadSlice + 480, 'hidden 1545 ms [102500, 104045] excluded');
});

test('S14-02 FIFO ordering with queued inputs: pre-hide touch survives before pause, hidden key drops via activityPauseRequested, post-resume key latches', async () => {
  setRoP2FrameSliceMs(50);

  // (a) Input + hide while remaining hidden through load completion:
  // lambda$queueTouch$3 (@0x3cf18) checks !guestPaused so a tap before hide is stored,
  // while lambda$queueKey$2 (@0x3cec8..0x3ced4) checks !guestPaused && !activityPauseRequested
  // so a key before hide is dropped when still hidden, and inputs during hide are ignored.
  const a = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(a.rop2);
  await a.pumpAt(100000);

  let releaseArtA = null;
  a.setArtGate(new Promise((resolve) => { releaseArtA = resolve; }));
  await a.pumpAt(100050);
  for (let i = 0; i < 50 && a.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }

  await a.tapAt(100060, 120, 200);
  a.keydownAt(100065, 'Enter');
  a.hideAt(100075);
  await a.tapAt(100100, 30, 40); // ignored while hidden (onTouchEvent @0x3c8ae / guestPaused)
  a.keydownAt(100110, 'Enter');

  a.setClock(100550);
  a.setArtGate(null);
  releaseArtA();
  await a.waitMountSettled();

  assert.deepEqual(a.keyLatch.touch, { x: 120, y: 200 }, 'pre-hide tap ran before pause runnable and stored touch');
  assert.equal(a.keyLatch.code, ROP2_NOKEY, 'pre-hide key dropped because activityPauseRequested is true at execution');
  assert.deepEqual(a.audioLog.slice(-2), ['handle:minigame:enter', 'suspend'], 'enter audio precedes deferred pause suspend');

  // After ShowNotify, the first resumed minigame frame consumes the stored touch and dismisses INTRO.
  a.showAt(102075);
  // P2L9-NAT-01 (classes.dex @0x3cfac): first resumed host frame runs ShowNotify and clears resume input hold:
  await a.pumpAt(102075);
  await a.pumpAt(102085);
  assert.equal(a.sandbox.rop2Mini.state.popup, 'play', 'stored pre-hide tap dismissed INTRO on first resumed frame');

  // (b) Hide -> Show -> Keydown while art is still pending. The pause runnable
  // is already in the GL queue, so it executes before the key runnable and
  // guestPaused is true when the key is examined (lambda$queueKey$2 @0x3cec8);
  // ShowNotify only runs on the next draw and cannot rescue that key.
  const b = await createLoadingLifecycleHarness({ startClock: 200000 });
  await driveScene50ToClockOp20(b.rop2);
  await b.pumpAt(200000);

  let releaseArtB = null;
  b.setArtGate(new Promise((resolve) => { releaseArtB = resolve; }));
  await b.pumpAt(200050);
  for (let i = 0; i < 50 && b.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }

  b.hideAt(200075);
  b.showAt(202075);
  b.keydownAt(202100, 'Enter');

  b.setClock(202300);
  b.setArtGate(null);
  releaseArtB();
  await b.waitMountSettled();

  assert.equal(b.keyLatch.code, ROP2_NOKEY, 'key queued after show but before the pause runnable is dropped (guestPaused at execution)');
  b.keydownAt(202310, 'Enter');
  assert.equal(b.keyLatch.code, ROP2_KEY.OK, 'Enter after activityPauseRequested clears latches for the resumed draw');
  // P2L9-NAT-01: resumeGuestOnGlThreadIfNeeded @0x3cfac then NativeBridge.frame
  // @0x3cfb2. ShowNotify arms MC_knlSetTimer @0x79bb4 and timerLoop @0x80a6c
  // samples the same millisecond, so now+10 <= deadline and MiniGame_Process
  // does not run. The next host sample past that deadline consumes the latch.
  await b.pumpAt(202320);
  assert.equal(b.sandbox.rop2Mini.state.popup, 'intro', 'arm-millisecond timerLoop @0x80aa4 leaves INTRO');
  assert.equal(b.rop2.playtimePaused, false, 'ShowNotify unpaused playtime on the resumed draw');
  assert.equal(b.sandbox.rop2FrameDue, 202330, 'MC_knlSetTimer @0x79bd8 stores arm+10');
  await b.pumpAt(202331);
  assert.equal(b.sandbox.rop2Mini.state.popup, 'play', 'first admitted frame after the resume deadline consumes the latched Enter');
});

test('S14-02 R3 DEX 0x3d274/0x3cfa2: hide 100075 -> show 100175 -> hide 100275 during scene-109 slot-7 load keeps playtime, chapter time and BGM 8 paused', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene109ToCentralDoor(h.rop2);
  const { audio, media } = attachRealAudio(h, scenario.byScene.get(109).header.music);
  assert.equal(audio.status().bgmId, 8, 'shipped BGM 8 retained through the minigame entry');
  audio.handle({ type: 'minigame', phase: 'enter' });

  h.session.game.playTimeMs = 0;
  h.rop2.playtimePaused = false;
  h.rop2.gameplayResumeAt = 0;
  h.rop2.lastClockSampleAt = 0;

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  h.setClock(100000);
  const mountP = h.mount();
  await waitForFirstPng(h);
  assert.equal(h.sandbox.rop2Mini, null, 'resource load still pending');

  // hide -> show -> hide in one synchronous NativeBridge.frame window.
  h.hideAt(100075);
  h.showAt(100175);
  h.hideAt(100275);
  assert.deepEqual(Array.from(h.rop2.miniLoadInputs, (i) => i.kind), ['hide', 'show', 'hide']);

  // Complete the deferred load at 100550: the pause runnable banks 550 ms,
  // the queued show is NOT a GL-thread draw and the latest activity state is
  // hidden, so resumeGuestOnGlThreadIfNeeded @0x3d274 returns and no
  // ShowNotify (PlaytimePause(0) @0x43148, SM_PlayBg(1) @0x43140) executes.
  h.setClock(100550);
  h.setArtGate(null);
  releaseArt();
  await mountP;
  await h.waitMountSettled();
  assert.ok(h.sandbox.rop2Mini, 'slot 7 mounted while hidden');
  assert.equal(h.sandbox.rop2AppHidden, true);
  assert.equal(h.rop2.playtimePaused, true, 'latest hide leaves _bPlaytimePause set');
  assert.equal(h.session.game.playTimeMs, 550, 'deferred HideNotify @0x43164 banks 100550 - 100000');
  assert.equal(h.rop2.gameplayResumeAt, 0, 'no PlaytimePause(0) @0x42fc8 re-anchor while hidden');
  assert.equal(h.session.game.timer2?.paused, true, 'no GameFrame_TimerPause(0) @0x43154 while hidden');
  assert.equal(h.session.game.timer2?.limitMs, 180000, 'scene-109 chapter countdown');
  assert.equal(audio.status().suspended, true, 'SM_StopSound @0x714f4 leg stays in effect');
  assert.deepEqual(media.filter((m) => m.action === 'play' && m.hidden), [], 'no BGM restart while the final hide is active');
  assert.equal(decodeRunSave(encodeRunSave(h.session.game)).playTimeMs, 550);

  // A real later show clears activityPauseRequested and the next draw resumes:
  // P2L9-NAT-01: the whole show step (ShowNotify: PlaytimePause(0), TimerPause(0), SM_PlayBg(1))
  // runs on the first resumed host frame (pumpAt), not inside show.
  h.showAt(102075);
  assert.equal(h.rop2.playtimePaused, true, 'playtime remains paused until the resumed draw');
  assert.equal(audio.status().suspended, true, 'audio remains suspended until the resumed draw');
  await h.pumpAt(102075);
  assert.equal(h.rop2.playtimePaused, false);
  assert.equal(h.rop2.gameplayResumeAt, 102075);
  assert.equal(h.session.game.playTimeMs, 550, 'hidden 1525 ms [100550, 102075] is not charged');
  assert.equal(h.session.game.timer2?.paused, false);
  assert.equal(audio.status().suspended, false);
  const bgmPlays = media.filter((m) => m.action === 'play' && /b5d88fc6/.test(m.src));
  assert.equal(bgmPlays.length, 2, 'initial map play + ShowNotify SM_PlayBg(1) restart');
  assert.equal(bgmPlays[1].hidden, false);
  assert.equal(decodeRunSave(encodeRunSave(h.session.game)).playTimeMs, 550);
});

test('S14-02 R3 DEX 0x3d224/0x3cfac: hide->show->hide->show during the load resumes on the next host frame (100550) and starts BGM 8 once', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene109ToCentralDoor(h.rop2);
  const { audio, media } = attachRealAudio(h, scenario.byScene.get(109).header.music);
  audio.handle({ type: 'minigame', phase: 'enter' });

  h.session.game.playTimeMs = 0;
  h.rop2.playtimePaused = false;
  h.rop2.gameplayResumeAt = 0;
  h.rop2.lastClockSampleAt = 0;

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  h.setClock(100000);
  const mountP = h.mount();
  await waitForFirstPng(h);
  h.hideAt(100075);
  h.showAt(100175);
  h.hideAt(100275);
  h.showAt(100375);
  assert.deepEqual(Array.from(h.rop2.miniLoadInputs, (i) => i.kind), ['hide', 'show', 'hide', 'show']);

  h.setClock(100550);
  h.setArtGate(null);
  releaseArt();
  await mountP;
  await h.waitMountSettled();
  assert.ok(h.sandbox.rop2Mini, 'slot 7 mounted after the last show');
  assert.equal(h.sandbox.rop2AppHidden, false, 'latest activity state is visible');
  assert.equal(h.rop2.playtimePaused, true, 'loading-frame tail does not run ShowNotify');
  assert.equal(audio.status().suspended, true, 'SM_PlayBg waits for the next onDrawFrame');
  assert.equal(h.session.game.playTimeMs, 550, 'pause runnable still banks 100550 - 100000 before resume');
  // Next onDrawFrame @0x3cfac runs ShowNotify. The same-ms timerLoop gate rejects timerCB.
  await h.pumpAt(100550);
  assert.equal(h.rop2.playtimePaused, false, 'the resumed draw delivers the retained resume request');
  assert.equal(h.rop2.gameplayResumeAt, 100550, 'PlaytimePause(0) stamps the draw time, not the show request time');
  assert.equal(h.session.game.playTimeMs, 550, 'hidden interval stays out of playtime');
  assert.equal(h.session.game.timer2?.paused, false);
  assert.equal(audio.status().suspended, false);
  const bgmPlays = media.filter((m) => m.action === 'play' && /b5d88fc6/.test(m.src));
  assert.equal(bgmPlays.length, 2, 'initial map play + one ShowNotify restart');
  assert.deepEqual(media.filter((m) => m.action === 'play' && m.hidden), [], 'the resume draw runs while visible');
  assert.equal(decodeRunSave(encodeRunSave(h.session.game)).playTimeMs, 550);
});

test('S14-02 R3 / P2L6e-REV-03: queued HideNotify and ShowNotify run after loading frame flush with nonzero render cost (classes.dex @0x3d1ca / @0x3cfb2 -> timerCB @0x68cb0)', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(h.rop2);
  await h.pumpAt(100000);

  const trace = [];
  const audio = h.sandbox.rop2Host.audio;
  const suspend = audio.suspend;
  const resume = audio.resume;
  audio.suspend = () => {
    trace.push({ event: 'HideNotify', at: h.sandbox.Date.now(), playTimeMs: h.session.game.playTimeMs });
    suspend();
  };
  audio.resume = () => {
    trace.push({ event: 'ShowNotify', at: h.sandbox.Date.now(), playTimeMs: h.session.game.playTimeMs });
    resume();
  };
  // Nonzero render/flush cost: loading owner finishes Render & flush at 100065
  h.sandbox.renderer.present = () => {
    h.setClock(100065);
    trace.push({ event: 'flush-complete', at: h.sandbox.Date.now(), playTimeMs: h.session.game.playTimeMs });
  };

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));
  await h.pumpAt(100050);
  for (let i = 0; i < 100 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(h.sandbox.rop2MiniMounting, true, 'loadWhat-6 frame in flight');

  h.hideAt(100055);
  h.showAt(100058);
  h.setClock(100060);
  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();

  // queueEvent (@0x3d1ca) runs HideNotify after the loading frame. resumeGuestForActivity
  // @0x3d224 only requestRender, so ShowNotify waits for the next onDrawFrame @0x3cfac.
  // The 5 ms of render/flush work still accrues to playtime (9465) inside HideNotify.
  assert.deepEqual(trace.map((e) => e.event), ['flush-complete', 'HideNotify'],
    'HideNotify runs after flush; ShowNotify is not part of the loading frame');
  assert.equal(trace[0].at, 100065);
  assert.equal(trace[1].at, 100065);
  assert.equal(trace[1].playTimeMs, 9465, 'HideNotify executes after flush, banking playtime 9465');
  assert.equal(h.sandbox.rop2FrameDue, 0, 'HideNotify leaves the timer unset');
  assert.equal(h.rop2.resumeShowPending, true);
  assert.equal(h.sandbox.rop2Mini?.slices, 0);
  assert.equal(h.session.game.playTimeMs, 9465, 'final playtime includes the 5 ms loading frame flush');

  // Next host frame runs ShowNotify and arms +10 ms (@0x79bb4). timerLoop's same-ms
  // sample is not strictly greater than the deadline (@0x80a98), so no guest slice.
  await h.pumpAt(100066);
  assert.deepEqual(trace.map((e) => e.event), ['flush-complete', 'HideNotify', 'ShowNotify']);
  assert.equal(trace[2].at, 100066);
  assert.equal(trace[2].playTimeMs, 9465);
  assert.equal(h.sandbox.rop2FrameDue, 100076, 'deadline is the show-frame arm plus 10 ms');
  assert.equal(h.sandbox.rop2FrameLastSample, 100066);
  assert.equal(h.sandbox.rop2Mini?.slices, 0, 'gate == arm rejects timerCB');

  await h.pumpAt(100067);
  assert.equal(h.sandbox.rop2Mini?.slices, 1, 'first minigame slice admitted at arm+1');
});

test('S14-02 / S22-05 / P2L6g-REV-01: deferred pause deletes texture and deferred resume recreates blank texture after completed loading frame present (classes.dex @0x3d1ca / @0x3cfb2, 0x7cf84, 0x7cfc8)', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(h.rop2);
  await h.pumpAt(100000);

  const trace = [];
  let visible = 'prior-frame';
  h.sandbox.renderer.presentation = {
    invalidate() {
      visible = 'blank';
      trace.push({ event: 'invalidate', at: h.sandbox.Date.now() });
    },
  };
  h.sandbox.renderer.present = () => {
    visible = 'loading-intro';
    trace.push({ event: 'present', at: h.sandbox.Date.now() });
  };

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));
  await h.pumpAt(100050);
  for (let i = 0; i < 100 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(h.sandbox.rop2MiniMounting, true, 'minigame mounting in flight');

  h.hideAt(100055);
  h.showAt(100058);
  h.setClock(100060);
  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();

  const presentIdx = trace.findIndex((e) => e.event === 'present');
  assert.ok(presentIdx >= 0, 'loading owner presented its frame');
  const postPresentInvalidates = trace.slice(presentIdx + 1).filter((e) => e.event === 'invalidate');
  assert.ok(postPresentInvalidates.length > 0, 'deferred HideNotify invalidated presentation after loading present');
  assert.equal(visible, 'blank', 'display remains blank after the loading frame');
  assert.equal(h.sandbox.rop2FrameDue, 0, 'ShowNotify has not armed MyTimer on the loading frame');
  assert.equal(h.sandbox.rop2ResumeInputHeld, true, 'resume input held preserved');
  assert.equal(h.rop2.resumeShowPending, true);

  // Next onDrawFrame runs ShowNotify. Same-ms timerLoop (@0x80a6c/@0x80a98) rejects.
  await h.pumpAt(100061);
  assert.equal(h.sandbox.rop2FrameDue, 100071, 'deadline is the resumed-frame arm plus 10 ms');
  assert.equal(h.sandbox.rop2Mini?.slices, 0, 'gate == arm rejects timerCB');
  assert.equal(visible, 'blank', 'rejected resume frame does not present');

  await h.pumpAt(100062);
  assert.equal(h.sandbox.rop2Mini?.slices, 1, 'first minigame slice admitted at arm+1');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
