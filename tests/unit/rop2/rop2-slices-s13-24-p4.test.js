// Consolidated unit suite (20 source files): tests/unit/rop2/rop2-slices-s13-24-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { createRoP2Boot } from '../../../src/packs/rop2/core/boot.js';
import * as cadence from '../../../src/packs/rop2/core/cadence.js';
import { cursorInitRoP2, cursorStepRoP2, ROP2_DIR, ROP2_EDGE_NONE, rop2MapViewRect } from '../../../src/packs/rop2/core/cursor.js';
import { createMiniGame, KEY as ROP2_MG_KEY, POPUP as ROP2_MG_POPUP, stepMiniGame } from '../../../src/packs/rop2/core/minigames/index.js';
import { valueToKey } from '../../../src/packs/rop2/core/minigames/timing.js';
import { applyLoad, decodeRunSave, encodeRunSave } from '../../../src/packs/rop2/core/saves.js';
import { loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { rop2SkyIgnoresHash } from '../../../src/packs/rop2/core/sky.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { describeRoP2MenuDraw } from '../../../src/packs/rop2/render/menu.js';
import { isRoP2IdleRoomOwner } from '../../../src/packs/rop2/render/room.js';
import { describeRoP2NetManageDraw } from '../../../src/packs/rop2/render/secondary.js';
import { ROP2_SELECT, rop2SelectTimerValue } from '../../../src/packs/rop2/render/select.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { rop2GlyphInk } from '../../../src/packs/rop2/render/text.js';
import { ROP2_MAIN_MENU_ROWS, ROP2_NET_POPUP } from '../../../src/packs/rop2/render/title.js';
import { loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2SavesAdapter, importRoP2RunRecord, projectRoP2RunRecord } from '../../../src/packs/rop2/ui/host/saves.js';
import { createRoP2SelectAdapter } from '../../../src/packs/rop2/ui/host/select.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { createRoP2KeyLatch, rop2CursorMoveStep, rop2GameFrameKeyPressed, rop2MiniGameKeyReleased, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/ui/keys.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/ui/menu.js';
import * as netman from '../../../src/packs/rop2/ui/net-manage.js';
import { ROP2_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { APP_SRC as __imp_0_APP_SRC, buildHostHarness, extractFunction, extractRoP2KeydownListener, extractSeamMethods } from '../../helpers/rop2-host-test-harness.js';
import { createRealRoP2HostContext } from '../../helpers/rop2-mini-host.js';
import { bootS08Host } from '../../helpers/rop2-s08-boot.js';
import { flush as __imp_2_flush, makeHost as __imp_1_makeHost } from '../../helpers/rop2-s13-r2-host.js';
import { timedHost } from '../../helpers/rop2-s13-r4-host.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getActiveRoP2PatchPolicy, setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { fileURLToPath } from 'node:url';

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

// --- tests/rop2-s17-room-mainframe.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-room-mainframe", async () => {
/** S17-20 — room overlay/FGI advancement uses the process MainFrame parity.
 *
 *  Native (libroomofprey2.arm32):
 *   - MainFrame_Process @0x5bf9c steps the ONE process word every frame,
 *     whatever element owns the screen (0x5bfac-0x5bfc8).
 *   - Objects_drawObject kind 1 @0x6d97c-@0x6d9a8 reads that word after the
 *     sprite draw (SP_drawSprite @0x6da60/0x6d96c) and advances object+0x1a
 *     only on an even frame.
 *   - Map_drawFgi @0x5d45c tests the same parity at 0x5d738-0x5d744 and walks
 *     the type-4 offset down only on an even frame (@0x5d75c-@0x5d774).
 *  Menus, QuickMenu, QuikSave and covered/map-delete frames all step the
 *  word, so the parity at the next visible room frame is NOT a per-room
 *  render count. The boot's old private roomTick made the first frame-parity
 *  test always odd: the type-4 offset stayed 293 for both phases and the
 *  overlay cell walk ran every second *room* frame.
 *
 *  The test drives the real boot (createRoP2Boot → enterScene → advanceRoomTick
 *  → roomFgiState) — the production room-frame path.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const MANIFEST = readJson(path.join(ASSETS, 'manifest.json'));
const DIMS = new Map(MANIFEST.images.map((i) => [i.src, { width: i.width, height: i.height }]));

async function bootPack2() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {}, putImageData() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = DIMS.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
}

function settle(session) {
  for (let n = 0; n < 6000 && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

async function roomBoot() {
  const boot = await bootPack2();
  boot.enterScene(0); // sprite + kind-1 overlay room with the type-4 fgi/IMG_FGI_00 foreground
  settle(boot.session);
  boot.session.rop2Options[4] = 1; // 맵효과 on (Map_drawFgi gate @0x5f6c0)
  return boot;
}

test('S17-20 the first room frame reads MainFrame parity (Objects_drawObject @0x6d97c / Map_drawFgi @0x5d738)', async () => {
  const even = await roomBoot();
  const evenStart = even.roomFgiState().offset;
  assert.equal(evenStart, 293, 'IMG_FGI_00 width seeds the wrap offset (@0x5d75c)');
  even.session.gameFrameCount = 100; // even: the foreground walks one pixel (@0x5d75c-@0x5d774)
  const evenMoved = even.advanceRoomTick();
  assert.equal(even.roomFgiState().offset, 292,
    'move back means 293 (the private first roomTick was 1, odd, so the even-frame walk never ran)');
  assert.equal(evenMoved, true, 'the first observed overlay cell is drawn');

  const odd = await roomBoot();
  odd.session.gameFrameCount = 101; // odd: the foreground does NOT walk
  odd.advanceRoomTick();
  assert.equal(odd.roomFgiState().offset, 293,
    'move back means 292 (a per-room counter is blind to the live MainFrame parity)');
});

test('S17-20 overlay cells advance after the draw only on even MainFrame frames (draw-then-increment @0x6d9a4)', async () => {
  const boot = await roomBoot();
  // Consume the initial observation, then hold the SAME odd global frame
  // twice: the cell is drawn but not advanced, so the second frame changes
  // no drawn cell. The old private counter advanced on its second call.
  boot.session.gameFrameCount = 100;
  assert.equal(boot.advanceRoomTick(), true, 'first observed cell (global 100)');
  boot.session.gameFrameCount = 101;
  assert.equal(boot.advanceRoomTick(), true, 'global 101 draws the advanced cell');
  boot.session.gameFrameCount = 101;
  assert.equal(boot.advanceRoomTick(), false,
    'move back means true (private roomTick 2 was even and advanced the overlay)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-frame-pump.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-frame-pump", async () => {
/** Pack-2 S18 frame pump: one admitted frame per timer callback.
 *
 *  Native owner: timerCB @0x68c60 (frame start stamp, Process @0x68c80,
 *  Render @0x68c84, flush, MyTimer_setTimerAfterPaint @0x68b64) and
 *  MIDASKernelManager::timerLoop @0x80a48 (one dispatch per eligible timer;
 *  strict unsigned now+10 > deadline at 0x80a98-0x80aa4/0x80b7c-0x80b80).
 *  These tests execute the real src/app.js rop2Pump (and its one-shot owner)
 *  with the frame sinks stubbed, exactly the seam the finding names.
 */

const appSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');

function sliceFunctionBody(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of ast.body) walk(item);
  if (!found) return null;
  return src.slice(found.start, found.end);
}

const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };

function harness() {
  const calls = [];
  let clock = 0;
  const owner = sliceFunctionBody(appSrc, 'rop2FrameOwnerOnce');
  const pumpBody = sliceFunctionBody(appSrc, 'rop2Pump');
  assert.ok(pumpBody, 'rop2Pump parses');
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2AppHidden: false,
    Date: { now: () => clock },
    Math, Number, Promise,
    requestAnimationFrame: () => {},
    getRoP2FrameSliceMs: () => 52,
    rop2GameSlice: (ms) => calls.push(['slice', ms]),
    rop2PaintFrame: (opts) => calls.push(['paint', opts?.scheduled === true]),
    rop2RepaintChain: Promise.resolve(),
    canvas: { dataset: {} },
    // Base-host bindings (the old carry pump): harmless no-ops at HEAD.
    rop2PumpLastTs: 0,
    rop2PumpCarry: 0,
    rop2ChargeStallSpillover: () => {},
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
  };
  const fn = new Function('scope', `with (scope) {\n${owner ? `${owner}\n` : ''}${pumpBody}\nreturn rop2Pump;\n}`);
  const pump = fn(scope);
  return {
    calls,
    setClock: (v) => { clock = v; },
    get due() { return scope.rop2FrameDue; },
    get sample() { return scope.rop2FrameLastSample; },
    setRepaint: (p) => { scope.rop2RepaintChain = p; },
    pump: (ts) => pump(ts),
  };
}

test('S18-02: a 250 ms visible stall runs ONE Process/Render, not four backlogged frames', async () => {
  const h = harness();
  h.setClock(1);
  h.pump(1);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 0, 'the first callback only arms the timer');

  h.setClock(251);
  h.pump(251);
  await flush();
  const slices = h.calls.filter((c) => c[0] === 'slice');
  assert.equal(slices.length, 1, 'timerCB runs exactly one frame for the expired timer');
  assert.equal(h.calls.filter((c) => c[0] === 'paint').length, 1);
  assert.equal(slices[0][1], 250, 'the frame clock sees the REAL 250 ms interval (no animation-frame debt)');
  assert.ok(h.due > 251, 'the next one-shot timer is armed from the completed frame cost');
});

test('P2L3-R02: the scheduled frame owner paints with scheduled:true', async () => {
  // HelpMenu_Render @0x485d8 consumes its parked Cancel point at the render
  // tail (0x4876c-0x48788) and Title_Render advances its Options selection;
  // both belong to the timer-owned frame, never to an input-triggered repaint.
  const h = harness();
  h.setClock(1);
  h.pump(1);
  await flush();
  h.setClock(53);
  h.pump(53);
  await flush();
  const paint = h.calls.find((c) => c[0] === 'paint');
  assert.deepEqual(paint, ['paint', true], 'rop2FrameOwnerOnce passes { scheduled: true }');
});

test('S18-02: an rAF during an in-flight paint never re-samples the frame start', async () => {
  // timerCB @0x68c60 stamps frameStart once (0x68c7c), runs Process/Render,
  // flushes and only then re-arms MyTimer_setTimerAfterPaint @0x68b64. The
  // next admitted frame's wall interval is frameStart - previous frameStart
  // (MC_knlCurrentTime @0x79b6c), so a pump callback that lands while the
  // paint promise is still pending must not touch rop2FrameLastSample.
  const h = harness();
  let resolvePaint;
  h.setRepaint(new Promise((resolve) => { resolvePaint = resolve; }));
  h.setClock(1);
  h.pump(1);
  await flush();
  assert.equal(h.calls.length, 0, 'the first callback only arms the timer');

  h.setClock(1050);
  h.pump(1050);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 1, 'the frame is admitted');
  assert.equal(h.sample, 1050, 'frameStart is stamped once');

  // The paint is still in flight when the next rAF fires.
  h.setClock(1066);
  h.pump(1066);
  await flush();
  assert.equal(h.sample, 1050, 'a busy paint must not move the frame sample');
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 1, 'no second frame while busy');

  resolvePaint(Promise.resolve());
  await flush();
  assert.ok(h.due > 1066, 'the completed frame re-arms its own deadline');

  h.setClock(1200);
  h.pump(1200);
  await flush();
  const slices = h.calls.filter((c) => c[0] === 'slice');
  assert.equal(slices.length, 2, 'one frame per admitted timer');
  assert.equal(slices[1][1], 150, 'the next frame charges 1200-1050, not 1200-1066');
});

test('S18-18: backward wall-clock corrections stall the native frame deadline', async () => {
  // timerLoop admits with unsigned now+10 > due; due is an absolute wall
  // deadline (MC_knlSetTimer @0x79bb4 stores now+duration, currentTime
  // @0x80a14 is ftime/system_clock). rAF timestamps are monotonic and must
  // not advance the schedule.
  const h = harness();
  h.setClock(100000);
  h.pump(1000); // MyTimer_setTimer @0x68c04 arms initial +10 ms deadline (100010)
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 0);

  // Admit the initial frame at 100001 so MyTimer_setTimerAfterPaint @0x68b64
  // arms the 52 ms gameplay deadline (100053).
  h.setClock(100001);
  h.pump(1001);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 1);

  h.setClock(99052); // system clock corrected 949 ms backwards, rAF keeps going
  h.pump(1052);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 1, 'no frame is processed while the wall clock is behind the deadline');

  h.setClock(100043);
  h.pump(100043);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 1, 'now+10 == due does not fire (strict >)');

  h.setClock(100044);
  h.pump(100044);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 2, 'the frame fires once time catches up');
  assert.equal(h.calls.filter((c) => c[0] === 'slice')[1][1], 43, 'the frame samples the real catch-up interval');
});

test('S18-05: the admitted frame interval is the one wall-clock charge for every owner', async () => {
  const { RoP2GameSession } = await import("../../../src/packs/rop2/core/vm.js");
  const { ROP2_PACK } = await import("../../../src/game/registry.js");
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [10], offset: 0 }); // chapter timer
  session.tick(1000); // room-idle frame after a 1 s stall
  assert.equal(session.game.playTimeMs, 1000, 'playtime banks the whole real interval');
  assert.equal(session.game.timer2.elapsedMs, 1000, 'chapter clock banks the same interval once');

  const sliceBody = sliceFunctionBody(appSrc, 'rop2GameSlice');
  assert.ok(sliceBody.includes("rop2VmFn('tick').call(rop2.session, sliceMs,"),
    'the VM tick receives the admitted frame interval');
  assert.match(sliceBody, /rop2VmFn\('accruePlayTime'\)\.call\(rop2\.session, sliceMs\)/,
    'QuickMenu/inherited-menu mini dwell bank the same interval');
  assert.match(sliceBody, /rop2Session\.minigameAdvanceClock\(sliceMs, null, \{ prePollMs: 0, deferPoll: true \}\)/,
    'the minigame PLAY clock banks the same interval exactly once');
  assert.match(sliceBody, /rop2Host\.gameover\.stepFrame\(sliceMs,/,
    'gameover frames bank the same interval');
});

test('S18-06: the room input/element handoff runs before the deadline poll', async () => {
  // GameFrame_Process @0x458b4 calls GameFrame_KeyProc @0x458e4 before
  // MainFrame_Render @0x5b80c reaches GameFrame_Render @0x45850 and its
  // drawTimer @0x45880. At exactly the deadline a latched CLR opens the
  // notebook and pauses a zero-remaining timer: no expiry may fire first.
  const { RoP2GameSession } = await import("../../../src/packs/rop2/core/vm.js");
  const { ROP2_PACK } = await import("../../../src/game/registry.js");
  const { getSwitchEvent } = await import("../../../src/game/state.js");
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  s.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [3], offset: 0 }); // 180 s
  s.game.timer2.elapsedMs = 180000;
  s.tick(0, null, { deferPoll: true });
  assert.equal(getSwitchEvent(s.game, 44), 0, 'the deferred frame has not polled the deadline yet');
  assert.equal(s.game.timer2.limitMs, 180000, 'the timer is still armed for the input decision');

  const body = sliceFunctionBody(appSrc, 'rop2PollRoomTimerAfterInput');
  assert.ok(body, 'the post-input drawTimer seam exists');
  const run = (menuOpen) => {
    const scope = {
      rop2Menu: { isOpen: () => menuOpen, snapshot: () => ({ selectPopup: true }) },
      rop2Qm: { open: false }, rop2WorldSaveStep: 0, rop2Mini: null,
      rop2: { session: s }, Date, Math,
    };
    return new Function('scope', `with (scope) {\n${body}\nreturn rop2PollRoomTimerAfterInput;\n}`)(scope);
  };
  // The CLR key opened the notebook and TimerPause(1)'d the zero timer: the
  // installed GameMenu Render has no drawTimer, so no expiry.
  s.pauseGameTimer(true);
  assert.equal(run(true)(s.snapshot()), false);
  assert.equal(getSwitchEvent(s.game, 44), 0, 'a menu-owned frame never expires the chapter');
  s.pauseGameTimer(false);
  // A plain idle frame polls the same deadline only after input processing.
  assert.equal(run(false)(s.snapshot()), true);
  assert.equal(getSwitchEvent(s.game, 44), 1, 'the idle frame then expires the chapter');

  const sliceBody = sliceFunctionBody(appSrc, 'rop2GameSlice');
  assert.ok(sliceBody.indexOf('rop2GameFrameKeyProcFrame(animSnap)') < sliceBody.indexOf('rop2PollRoomTimerAfterInput('),
    'the host runs KeyProc before the drawTimer poll');
  assert.match(sliceBody, /rop2VmFn\('tick'\)\.call\(rop2\.session, sliceMs, \(\) => Date\.now\(\) - wallAt, \{ deferPoll: true, selectRenderMs \}\)/,
    'tick defers its idle poll to the post-input seam (and carries the S18-R3-02 Render-time select sample)');
});

test('S18-01: resume edge after GameFrame-origin GameMenu or world QuikSave(0) charges 0 ms to _lPlayTime', async () => {
  // Native ground (libroomofprey2.arm32):
  // - GameFrame_PlaytimePause @0x42f98: compares G[0x38] vs r0 (@0x42fb0-0x42fb8);
  //   r0 == 0 -> bl MC_knlCurrentTime @0x42fc8, strd now -> G+0x30 (@0x42fcc, 0 fold);
  //   r0 != 0 -> _lPlayTime += now - G[0x30] (@0x42fd4-0x42ffc).
  // - GameFrame_KeyProc @0x44ed0 (CLR/'7'/'9' menu) & @0x44f74 / QuikSave_OnMsgOpen
  //   @0x45b48 (world '0' QuikSave) call PlaytimePause(1).
  // - GameFrame_Process @0x458b4 (@0x458cc-0x458d4 -> @0x4593c/@0x45940): ldrb G[0x38];
  //   bne -> PlaytimePause(0), so the interval between the last owner timerCB and
  //   the first resumed GameFrame timerCB adds 0 ms to _lPlayTime.
  // - Choice-origin GameMenu (EventMgr_KeyPressed @0x3d33c/@0x3d458) and QuickMenu
  //   ('3' @0x44fc0) call TimerPause(1) only and never pause _lPlayTime.
  const binUrl = new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL);
  if (fs.existsSync(binUrl)) {
    const bin = fs.readFileSync(binUrl);
    const u32 = (va) => bin.readUInt32LE(va);
    assert.equal(u32(0x42fb0), 0xe1530006, 'cmp G[0x38], arg @0x42fb0');
    assert.equal(u32(0x42fcc), 0xe1c503f0, 'strd r0, [r5, #0x30] @0x42fcc (PlaytimePause(0) stamps start, 0 fold)');
    assert.equal(u32(0x44ed0), 0xebfff830, 'bl GameFrame_PlaytimePause @0x44ed0 (GameMenu open)');
    assert.equal(u32(0x44f74), 0xebfff807, 'bl GameFrame_PlaytimePause @0x44f74 (world QuikSave key)');
    assert.equal(u32(0x45b48), 0xebfff512, 'bl GameFrame_PlaytimePause @0x45b48 (QuikSave_OnMsgOpen)');
    assert.equal(u32(0x458cc), 0xe5d03038, 'ldrb r3, [r0, #0x38] @0x458cc (GameFrame_Process checks G[0x38])');
    assert.equal(u32(0x45940), 0xebfff594, 'bl GameFrame_PlaytimePause @0x45940 (GameFrame_Process unpauses with 0)');
  }

  const { RoP2GameSession } = await import("../../../src/packs/rop2/core/vm.js");
  const { ROP2_PACK } = await import("../../../src/game/registry.js");
  const { createRoP2NativeMenu } = await import("../../../src/packs/rop2/ui/menu.js");
  const { createRoP2KeyLatch, rop2TakeTouchPoint } = await import("../../../src/packs/rop2/ui/key-latch.js");
  const { saveFlowSelect, saveFlowTick, saveFlowGate } = await import("../../../src/packs/rop2/ui/secondary.js");
  const { ROP2_SAVE_POPUP } = await import("../../../src/packs/rop2/render/secondary.js");

  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0,
  });
  const menu = createRoP2NativeMenu();
  const latch = createRoP2KeyLatch();
  let clock = 0;

  const fnNames = [
    'rop2FrameOwnerOnce',
    'rop2Pump',
    'rop2MenuInheritsPlaytime',
    'rop2AccrueInheritedMenuPlaytime',
    'openRoP2NativeMenu',
    'openRoP2SelectMenuOverSelect',
    'publishRoP2SavePopup',
    'rop2WorldQuikSave',
    'rop2WorldSaveAdvance',
    'rop2WorldSaveModalInput',
    'rop2GameSlice',
  ];
  const extracted = fnNames.map((n) => {
    const body = sliceFunctionBody(appSrc, n);
    assert.ok(body, `${n} exists in src/app.js`);
    return body;
  }).join('\n');

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2AppHidden: false,
    Date: { now: () => clock },
    Math, Number, Promise, JSON, String,
    requestAnimationFrame: () => {},
    getRoP2FrameSliceMs: () => 52,
    installRoP2DefaultFrameRate: () => 52,
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2RepaintScheduled: () => Promise.resolve(),
    rop2RepaintAfterTap: () => Promise.resolve(),
    renderRoP2MenuFrame: async () => {},
    ensureRoP2MenuArt: async () => ({}),
    rop2QuickMenuArtBlocked: () => false,
    rop2KeywordAccessBytes: () => [],
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    ROP2_DRAW_BACK: {},
    rop2MenuScheduledStep: () => {},
    rop2MenuAnimPending: false,
    rop2MenuLastResolvedCell: null,
    rop2MenuTouchBusy: false,
    rop2MenuTouchFrame: async () => {},
    rop2MenuRenderTailTouch: async () => {},
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    drainRoP2Audio: () => {},
    rop2QmTick: () => {},
    rop2TakeTouchPoint,
    rop2KeyLatch: latch,
    saveFlowSelect,
    saveFlowTick,
    saveFlowGate,
    ROP2_SAVE_POPUP,
    runDigest: () => ({ mapId: 0 }),
    canvas: { dataset: {} },
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2SessionTickedThisSlice: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2Menu: menu,
    rop2Qm: { open: false },
    rop2CollectionHub: { tick: () => {} },
    rop2Host: {
      title: { tick: () => {} },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {} },
      credits: { stepFrame: () => {} },
      audio: { handle: () => {} },
      saves: { saveRun: () => true },
    },
    rop2: {
      session,
      content: { textBanks: { 't/T_SYS': { entries: Array.from({ length: 20 }, (_, i) => `sys-${i}`) } } },
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      tickGameFrameSitu: () => false,
      advanceRoomTick: () => false,
      primeFrameArt: () => {},
      noteDialogueArt: () => {},
      takeRoomCursorOkDone: () => false,
      roomCursorOkBusy: () => false,
    },
    rop2VmFn: (name) => {
      const fn = session[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2PumpLastTs: 0,
    rop2PumpCarry: 0,
    rop2ChargeStallSpillover: () => {},
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
  };

  const api = new Function('scope', `with (scope) {\n${extracted}\nreturn { rop2Pump, openRoP2NativeMenu, openRoP2SelectMenuOverSelect, rop2WorldQuikSave, rop2WorldSaveModalInput };\n}`)(scope);

  const stepAt = async (ms) => {
    clock = ms;
    api.rop2Pump(ms);
    await flush();
    assert.equal(scope.canvas.dataset.rop2HostError, undefined, 'no host error inside rop2FrameOwnerOnce');
  };

  // Arm the frame timer at t=1000 and run one idle room frame at t=1052 (+52 ms).
  await stepAt(1000);
  assert.equal(session.game.playTimeMs, 0);
  await stepAt(1052);
  assert.equal(session.game.playTimeMs, 52, 'ordinary idle frame charges 52 ms');

  // 1) GameFrame-origin GameMenu open -> menu dwell frames -> close (incl. item-use close):
  assert.equal(await api.openRoP2NativeMenu(), true);
  assert.equal(menu.isOpen(), true);
  await stepAt(1104);
  await stepAt(1184);
  assert.equal(session.game.playTimeMs, 52, 'GameFrame-origin menu dwell charges 0 ms');
  menu.close(); // GameMenu_Close / ItemPop_setUseItemMode -> GameFrame_SetElementFunc
  await stepAt(1249); // 65 ms after last menu frame
  assert.equal(session.game.playTimeMs, 52,
    'first resumed GameFrame_Process (@0x45940 PlaytimePause(0)) charges 0 ms across the menu-close gap');
  await stepAt(1301); // next idle frame (+52 ms)
  assert.equal(session.game.playTimeMs, 104, 'subsequent GameFrame frames resume charging wall intervals');

  // 2) World QuikSave(0) open -> two ProcessSave frames -> ack -> resumed GameFrame:
  assert.equal(api.rop2WorldQuikSave(), 'quicksave:saving');
  assert.equal(scope.rop2WorldSaveStep, 3);
  await stepAt(1353); // step 3 -> 2
  await stepAt(1405); // step 2 -> 1 (saved)
  assert.equal(scope.rop2WorldSaveStep, 1);
  assert.equal(session.game.playTimeMs, 104, 'world QuikSave(0) dwell charges 0 ms');
  assert.equal(api.rop2WorldSaveModalInput(), true, 'done popup ack closes QuikSave(0)');
  assert.equal(scope.rop2WorldSaveStep, 0);
  await stepAt(1475); // 70 ms after last QuikSave frame
  assert.equal(session.game.playTimeMs, 104,
    'first resumed GameFrame_Process after QuikSave(0) close charges 0 ms');
  await stepAt(1527);
  assert.equal(session.game.playTimeMs, 156, 'next idle frame charges 52 ms');

  // 3) QuickMenu ('3' @0x44fc0) never pauses playtime: both dwell and resume charge normally.
  scope.rop2Qm.open = true;
  await stepAt(1579); // +52 ms QuickMenu dwell
  assert.equal(session.game.playTimeMs, 208, 'QuickMenu frame charges playtime');
  scope.rop2Qm.open = false;
  await stepAt(1639); // +60 ms resume frame
  assert.equal(session.game.playTimeMs, 268, 'QuickMenu close has G[0x38]==0, so the resume frame charges its full interval');

  // 4) Choice-origin GameMenu (EventMgr_KeyPressed @0x3d33c/@0x3d458) never pauses playtime.
  session.execute({ id: 0, pc: 0 }, { opcode: 65, operands: [0, 3, 4, 5, 14, 15], offset: 0 });
  assert.equal(session.wait, 'select');
  await api.openRoP2SelectMenuOverSelect(1, { quick: true });
  assert.equal(menu.isOpen(), true);
  await stepAt(1691); // +52 ms inherited choice-menu dwell
  assert.equal(session.game.playTimeMs, 320, 'choice-origin menu dwell charges inherited playtime');
  menu.close();
  await stepAt(1751); // +60 ms resumed EventMgr_Render frame
  assert.equal(session.game.playTimeMs, 380, 'choice-origin menu close has G[0x38]==0, so EventMgr_Render charges the resume interval');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-network.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-network", async () => {
/** Pack-2 S18-17: NetMenu connection cadence, wall timeout and hide cancel.
 *
 *  Native: Network_Connect @0x69fcc selects MyTimer_setFrameRateNet @0x68b58
 *  (5 FPS = 200 ms) and stamps the attempt start @0x6a090/@0x6a0d4; the
 *  bridge reports no radio, and _midas_funcLibConnectTimerCB @0x2cf60 only
 *  handles -10, so the attempt stays pending. Network_CheckConnTime @0x6978c
 *  errors only when elapsed > 60000 ms (0x69808-0x69814, strict BLS). The
 *  timeout invocation still paints the connecting branch; the next paints
 *  the retry. NetMenu_HideNotify @0x6aae8 errors an outstanding attempt
 *  immediately. Network_SMS_Con_Agree @0x6a18c enters state 24 (200 ms)
 *  before the SMS failure lands on 23.
 */


const content = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
const payloadRec = (name) => {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), e.name);
};
const bankStubs = (name) => {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
};
const connRec = payloadRec('s/SPR_CONN');
const connBank = (() => {
  const rec = manifest.records.find((r) => r.name === 'i/IMG_CONN');
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
})();
const fakeContent = {
  textBanks: {
    't/T_MAINM': { entries: Array.from({ length: 40 }, (_, i) => (i === 23 ? '랭킹에 접속하시겠습니까?;계속하시겠습니까?' : i === 26 ? '네트워크 접속에 실패했습니다.;다시 접속하시겠습니까?' : `m${i}`)) },
    't/T_SYS': { entries: ['예', '아니오', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'OK'] },
  },
};
const assets = {
  banks: { CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'), GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I') },
  sprites: { CONN: connRec, TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), M_SUB: payloadRec('s/SPR_M_SUB') },
  spriteImages: { CONN: connBank, TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), M_SUB: bankStubs('i/IMG_M_SUB') },
  font: null,
};
const ctx = {
  canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '',
  save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {},
  fillRect() {}, fillText() {}, drawImage() {},
  getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
  putImageData() {},
};
const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });
const ZONE_CENTER = (z) => ({ x: z.x + (z.w >> 1), y: z.y + (z.h >> 1) });

function titleHarness() {
  let now = 100000;
  const cadenceCalls = [];
  const cadenceState = { set: (on) => cadence.setRoP2NetworkCadence?.(on) };
  let lastError = '';
  const adapter = createRoP2TitleAdapter({
    ctx, publish: (k, v) => { if (k === 'rop2TitleError') lastError = v; }, gameTickMs: 50, now: () => now,
    networkCadence: (on) => { cadenceCalls.push(on); cadenceState.set(on); },
    content: () => fakeContent, assets: () => assets, mapper: null,
    session: { titleActivate() {}, titleHasSave: () => false, titleOnPhase() {} },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) {
    adapter.handlePointer(120, 200);
    adapter.tick(50);
  }
  assert.equal(adapter.status().phase, 'menu');
  const openRow = (i) => {
    const { x, y } = ROW(i);
    let verdict = null;
    for (let k = 0; k < 3; k += 1) {
      verdict = adapter.handlePointer(x, y);
      if (adapter.status().phase !== 'menu') break;
      adapter.tick(50);
    }
    return verdict;
  };
  const advance = (ms) => { now += ms; return adapter.tick(ms); };
  return { adapter, openRow, advance, cadence: cadenceCalls, now: () => now, error: () => lastError };
}

test('S18-17: ranking attempt runs 200 ms frames, strict wall 60 s, connecting draw then retry', () => {
  const h = titleHarness();
  h.openRow(3);
  const yes = ZONE_CENTER(ROP2_NET_POPUP.zones.yes);
  // S23-19: the NetMenu press only parks the point; the Render tail consumes
  // it (the harness paints explicitly).
  assert.equal(h.adapter.handlePointer(yes.x, yes.y), 'latched');
  h.adapter.paint();
  assert.equal(h.adapter.handlePointer(yes.x, yes.y), 'latched');
  h.adapter.paint();
  assert.deepEqual([h.adapter.status().phase, h.adapter.status().net.netState], ['net', 2]);
  assert.equal(h.cadence.at(-1), true, 'Network_Connect selects the 5 FPS net cadence');
  assert.equal(cadence.getRoP2FrameSliceMs(), cadence.ROP2_NET_PERIOD_MS ?? 200);

  // Draw-then-increment: this render uses cell 0, the next uses cell 1.
  assert.equal(h.adapter.plan().draws.find((d) => d.kind === 'sprite').cell, 0);
  h.advance(200);
  assert.equal(h.adapter.plan().draws.find((d) => d.kind === 'sprite').cell, 0, 'paintConn keeps the pre-increment cell');
  const painted = h.adapter.paint(); // consume the Render
  assert.ok(painted, `the connecting plan paints (${h.error()})`);
  assert.equal(h.adapter.plan().draws.find((d) => d.kind === 'sprite').cell, 1);
  // 300 x 200 ms = exactly 60000: still connecting (strict >), next frame errors.
  let guard = 0;
  while (h.now() - 100000 < 60000 && guard++ < 400) h.advance(200);
  const cellAtDeadline = h.adapter.status().net.connCell;
  assert.equal(h.adapter.status().net.netState, 2, 'elapsed == 60000 is still connecting');
  h.advance(200);
  assert.equal(h.adapter.status().net.netState, 1, 'the first frame past 60 s errors');
  assert.equal(h.adapter.plan().kind, 'rop2-net-connecting', 'the timeout invocation still paints the strip');
  h.adapter.paint();
  assert.equal(h.adapter.plan().kind, 'rop2-net-popup', 'the next render paints the retry popup');
  assert.equal(h.cadence.at(-1), false, 'Network_Error restores the menu cadence');

  // Retry keeps the previous sprite phase (ChangeNetState never resets +0x40).
  // S23-19: the tap parks and the Render tail performs the retry.
  assert.equal(h.adapter.handlePointer(yes.x, yes.y), 'latched');
  h.adapter.paint();
  assert.equal(h.adapter.status().net.netState, 2);
  assert.equal(h.adapter.status().net.connCell, cellAtDeadline + 1, 'the cell is retained across the retry');

  // NetMenu_HideNotify @0x6aae8 errors an outstanding attempt immediately.
  assert.equal(h.adapter.networkHide(), true);
  assert.equal(h.adapter.status().net.netState, 1);
  assert.equal(h.cadence.at(-1), false);
});

test('S18-17: SMS consent enters connecting state 24 and only errors to 23 after >60 s', () => {
  assert.equal(typeof netman.netManageConnectingTick, 'function', 'the state-24 connecting tick exists');
  let s = netman.createRoP2NetManage();
  s = netman.netManageKey(s, 'OK').state; // 4 -> 6
  s = netman.netManageKey(s, 'OK').state; // 6 -> 20
  assert.equal(s.netState, 20);
  assert.equal(s.cursor, 0, 'S23-01: consent opens on No');
  s = netman.netManageKey(s, 'OK', 1000).state;
  assert.equal(s.netState, 24, 'agree enters the connecting state');
  assert.equal(s.connStartedMs, 1000);
  assert.equal(s.connCell, 0);
  // Connecting has no cancel/key arm; the timeout frame still paints 24.
  let r = netman.netManageConnectingTick(s, 61000);
  assert.equal(r.state.netState, 24, 'elapsed == 60000 is still connecting');
  assert.deepEqual(r.state.paintConn, { cell: r.state.connCell - 1 });
  r = netman.netManageConnectingTick(s, 61001);
  assert.equal(r.state.netState, 23, 'the first render past 60 s errors');
  assert.equal(r.effect, 'net-timeout');
  const timeoutPlan = describeRoP2NetManageDraw({ netState: 24, connCell: r.state.paintConn.cell });
  assert.ok(timeoutPlan.draws.some((d) => d.kind === 'sprite' && d.sprite === 'CONN'), 'timeout frame paints the strip');
  const nextPlan = describeRoP2NetManageDraw({ netState: r.state.netState, connCell: r.state.connCell });
  assert.equal(nextPlan.netState, 23, 'the following render paints the failure');
  // NetMenu_KeyPressed 0x6ce1c-0x6ce2c passes the selected cursor byte to
  // Network_SMS_Con_Agree; both arguments 0/1 reach Connect(0,0) and
  // ChangeNetState(24) (0x6a1f8/0x6a240 -> 0x6a230), so 아니오 also connects.
  const no = netman.netManageKey({ netState: 20, cursor: 0 }, 'OK', 1000).state;
  assert.equal(no.netState, 24, 'both consent choices enter the connecting state');
  assert.equal(no.connStartedMs, 1000);
  cadence.setRoP2NetworkCadence?.(false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r3-02-render-clock-samples.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r3-02-render-clock-samples", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** Pack-2 S18 round 3 — the Render-driven countdowns sample the native clock
 *  at the DRAW, not at the frame-head stamp.
 *
 *  Native ground truth (libroomofprey2.arm32; the committed test locates the
 *  binary through .analysis/rop2/native like the other pack-2 tests):
 *   - EventMgr_drawSTimer @0x3d484 running arm: 0x3d798 bl MC_knlCurrentTime
 *     (digits: remaining = limit + anchor - accum - now, @0x3d7a8-@0x3d7c4)
 *     and a second read at 0x3d7c8 for the expiry compare; the choice commits
 *     when the DISPLAYED seconds are 0 (@0x3d728-@0x3d770). EventMgr_Render
 *     reaches drawSelect/drawSTimer @0x3fc04 AFTER its Process work.
 *   - MiniGame_Balance_drawTimer @0x66944 running arm: 0x66f30 reads the
 *     clock for the remaining/digits, 0x66f58 independently for the elapsed
 *     verdict; the seconds==0 round verdict @0x66cb4/0x66e58 uses the Render
 *     read. Timing_drawTimer does the same at 0x660b8/0x660dc.
 *
 *  The production host (src/app.js rop2GameSlice) stamps the frame head, so a
 *  countdown that started at 1000 and is drawn at 15001 must see 14001 ms
 *  elapsed (999 ms left -> display "00" -> commit), not the 14000 of the
 *  frame-head stamp.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in any PT_LOAD segment`);
}

const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));
const hx = (n) => `0x${n.toString(16).padStart(8, '0')}`;

test('S18-R3-02 native words: drawSTimer/Balance_drawTimer sample the clock inside the Render', () => {
  // EventMgr_drawSTimer @0x3d484: running arm first read @0x3d798, second @0x3d7c8
  assert.equal(hx(u32(0x3d798)), '0xeb00f0f3', 'bl MC_knlCurrentTime @0x3d798 (digits sample)');
  assert.equal(hx(u32(0x3d7c8)), '0xeb00f0e7', 'bl MC_knlCurrentTime @0x3d7c8 (expiry sample)');
  // MiniGame_Balance_drawTimer @0x66944: running arm reads @0x66f30 and @0x66f58
  assert.equal(hx(u32(0x66f30)), '0xeb004b0d', 'bl MC_knlCurrentTime @0x66f30 (remaining sample)');
  assert.equal(hx(u32(0x66f58)), '0xeb004b03', 'bl MC_knlCurrentTime @0x66f58 (elapsed/verdict sample)');
});

/* ------------------------------------------------------------- choice ---- */

function bareTimedSelect(timerSec) {
  const s = new RoP2GameSession({
    maps: [{ id: 0, strings: { entries: [{ id: 0, text: 'Q' }, { id: 1, text: 'Choice 1' }, { id: 2, text: 'Choice 2' }] } }],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.mapId = 0;
  s.funcQueue = [{
    id: 0,
    pc: 0,
    instructions: [{ opcode: 65, operands: Uint8Array.from([timerSec, 0, 1, 2, 40, 41]), offset: 0 }],
  }];
  s.pump();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, timerSec);
  return s;
}

/** The production select seam + pause fold, extracted from app.js as text. */
function makeSeams(rop2, canvas, clock) {
  const start = APP_SRC.indexOf('// ---- select (op64/65) seam ----');
  const end = APP_SRC.indexOf('// ---- acquisition popup seam ----', start);
  assert.ok(start >= 0 && end > start, 'select seam text found in app.js');
  const opened = [];
  const body = `
    const rop2VmFn = (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error('missing ' + name);
      return fn;
    };
    const Date = { now: () => clock.now };
    let rop2FrameLastSample = 0;
    const openRoP2SelectMenuOverSelect = async (...args) => { opened.push(args); };
    const openRoP2NativeMenu = async () => false;
    ${extractFunction(APP_SRC, 'rop2FoldSelectTimerWall')}
    ${extractFunction(APP_SRC, 'openRoP2ShortMenu')}
    const seam = {
      ${APP_SRC.slice(start, end)}
    };
    return { seam, openRoP2ShortMenu, setSample(v) { rop2FrameLastSample = v; } };`;
  const made = new Function('rop2', 'canvas', 'clock', 'opened', body)(rop2, canvas, clock, opened);
  return { ...made, opened };
}

function makeHost(session, clock, rop2) {
  const canvas = { dataset: {}, width: 240, height: 400 };
  const rop2Host = {
    title: { tick() {} },
    acquisition: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
  };
  const rop2Hud = { eventZones: {
    left: { x0: 0, x1: 40, y0: 383, y1: 398 },
    right: { x0: 198, x1: 238, y0: 383, y1: 398 },
  } };
  const host = buildHostHarness()(
    rop2, canvas, createRoP2KeyLatch(), rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent,
  );
  const seams = makeSeams(rop2, canvas, clock);
  const adapter = createRoP2SelectAdapter({ canvas, publish: () => {}, session: seams.seam });
  adapter.mount();
  rop2Host.select = adapter;
  return { host, adapter, rop2, ...seams };
}

/** One production host frame: frame head at `at`, the Render work at `at + work`. */
function frame(h, clock, at, ms, work = 0) {
  const previousNow = Date.now;
  try {
    clock.now = at + work;
    h.rop2.frameSampleAt = at;
    h.host.rop2GameSlice(ms);
  } finally {
    Date.now = previousNow;
  }
}

test('S18-R3-02 choice: a 15 s choice drawn at 15001 has 999 ms left and commits (drawSTimer @0x3d798)', () => {
  const clock = { now: 1000 };
  const s = bareTimedSelect(15);
  const rop2 = { session: s, advanceRoomTick: () => false, frameSampleAt: 0, selectClockSampleAt: 0 };
  const h = makeHost(s, clock, rop2);
  const previousNow = Date.now;
  Date.now = () => clock.now;
  try {
    // Frame head 1000 is the arm frame (elapsed 0): 280 later 50 ms frames
    // reach frame head 15000 with one millisecond of Process work.
    for (let i = 1; i <= 279; i += 1) frame(h, clock, 1000 + i * 50, 50, 1);
    assert.equal(s.select.closePhase, 0, 'still open at frame head 14950 / render 14951 (display 1)');
    assert.equal(rop2SelectTimerValue(15, s.select.timerElapsedMs).displaySeconds, 1);
    // 280th frame: frame head 15000, draw at 15001 -> elapsed 14001, display 0.
    frame(h, clock, 1000 + 280 * 50, 50, 1);
    assert.equal(s.select.timerElapsedMs, 14001, 'drawSTimer samples the Render clock (@0x3d798), not the frame head');
    assert.ok(s.select.closePhase >= 1, 'displayed seconds 0 commits the choice (@0x3d728-@0x3d770)');
    assert.equal(s.select.confirmedIndex, 0);
  } finally {
    Date.now = previousNow;
  }
});

test('S18-R3-02 choice: clock advance after entering tick is observed by drawSTimer inside EventMgr_Render', () => {
  const clock = { now: 1000 };
  const s = bareTimedSelect(15);
  const rop2 = { session: s, advanceRoomTick: () => false, frameSampleAt: 0, selectClockSampleAt: 0 };
  const h = makeHost(s, clock, rop2);
  const previousNow = Date.now;
  const chapterWork = s.accrueChapterTime;
  Date.now = () => clock.now;
  try {
    for (let i = 1; i <= 279; i += 1) frame(h, clock, 1000 + i * 50, 50, 0);
    assert.equal(s.select.closePhase, 0);

    // Frame head 15000: clock is 15000 when entering tick, but advances 1 ms
    // during Process / chapter accrual before EventMgr_Render reaches drawSTimer.
    s.accrueChapterTime = function (...args) {
      clock.now += 1;
      return chapterWork.apply(this, args);
    };

    frame(h, clock, 15000, 50, 0);
    assert.equal(s.select.timerElapsedMs, 14001, 'drawSTimer observed the 1 ms advance inside tick');
    assert.ok(s.select.closePhase >= 1, 'choice commits at 14001 ms');
    assert.equal(rop2.selectClockSampleAt, 15001, 'host ledger records the live draw sample');
  } finally {
    Date.now = previousNow;
    s.accrueChapterTime = chapterWork;
  }
});

test('P2L6e-REV-01 choice: independent clock reads at 15000/15001 stay open with display 1; 15001/15001 commits (EventMgr_drawSTimer @0x3d798/@0x3d7c8)', () => {
  // EventMgr_drawSTimer @0x3d484:
  // First read at @0x3d798 computes remaining in r6:r7 = limit - elapsed1.
  // Second read at @0x3d7c8 computes elapsed in r2:r3 = elapsed2.
  // Only elapsed2 >= limitMs forces display seconds to zero (0x3d500..0x3d520 / 0x3d7ec).
  // Otherwise 0x3d800..0x3d884 derives seconds from first-read remaining;
  // 0x3d728..0x3d760 commits only when those seconds <= 0.
  const runChoice = (reads) => {
    const s = bareTimedSelect(15);
    for (let i = 1; i <= 279; i += 1) {
      s.tick(50, null, { deferPoll: true, frameHeadAt: 1000 + i * 50, now: () => 1000 + i * 50 });
    }
    let n = 0;
    s.tick(50, null, { deferPoll: true, frameHeadAt: 15000, now: () => reads[Math.min(n++, reads.length - 1)] });

    const canvas = { width: 240, height: 400, dataset: {} };
    const seams = makeSeams({ session: s }, canvas, { now: 15000 });
    const adapter = createRoP2SelectAdapter({ canvas, session: seams.seam });
    adapter.mount();
    const plan = adapter.plan();
    const digitSrc = plan.draws.filter((d) => d.bank === 'STIMER').map((d) => d.srcX);
    const tens = digitSrc[0] / ROP2_SELECT.timer.frameWidth;
    const ones = digitSrc[1] / ROP2_SELECT.timer.frameWidth;
    const renderedSeconds = tens * 10 + ones;
    const barFill = plan.draws.find((d) => d.kind === 'rect' && d.color === ROP2_SELECT.timer.bar.fill);
    const publishedTimer = JSON.parse(canvas.dataset.rop2SelectTimer);

    return {
      consumed: n,
      elapsed: s.select.timerElapsedMs,
      displaySeconds: s.select.displaySeconds,
      closePhase: s.select.closePhase,
      confirmed: s.select.confirmed,
      renderAnchor: s.lastClockAnchors().selectRenderAt,
      renderedSeconds,
      barFillW: barFill?.w ?? 0,
      publishedTimer,
      publishedExpired: canvas.dataset.rop2SelectExpired,
    };
  };

  // Case 1: reads 15000/15001 -> displaySeconds 1, elapsed 14001 (< 15000 limit) -> stays OPEN
  const crossing = runChoice([15000, 15001]);
  assert.equal(crossing.consumed, 2);
  assert.equal(crossing.elapsed, 14001);
  assert.equal(crossing.displaySeconds, 1, 'first read at 15000 yields displayed seconds 1');
  assert.equal(crossing.closePhase, 0, 'second read 14001 < 15000 limit does not force zero, choice remains open');
  assert.equal(crossing.confirmed, false);
  assert.equal(crossing.renderAnchor, 15001);
  assert.equal(crossing.renderedSeconds, 1, 'EventMgr_drawSTimer @0x3d798/@0x3d800..0x3d884 paints 01 digits from first read');
  assert.equal(crossing.barFillW, 4, 'EventMgr_drawSTimer @0x3d6f8/@0x3d8c4 paints nonzero bar fill (fillW = 1*65/15 = 4)');
  assert.equal(crossing.publishedTimer.displaySeconds, 1);
  assert.equal(crossing.publishedTimer.expired, false);
  assert.equal(crossing.publishedExpired, '0');

  // Case 2: reads 15001/15001 -> displaySeconds 0 -> COMMITS
  const expired = runChoice([15001, 15001]);
  assert.equal(expired.consumed, 2);
  assert.equal(expired.elapsed, 14001);
  assert.equal(expired.displaySeconds, 0, 'first read at 15001 yields displayed seconds 0');
  assert.ok(expired.closePhase >= 1, 'displayed seconds <= 0 commits timeout');
  assert.equal(expired.confirmed, true);
  assert.equal(expired.renderAnchor, 15001);
  assert.equal(expired.renderedSeconds, 0, 'EventMgr_drawSTimer @0x3d520 paints 00 digits on expiry');
  assert.equal(expired.barFillW, 0, 'bar fill is empty on expiry');
  assert.equal(expired.publishedTimer.displaySeconds, 0);
  assert.equal(expired.publishedTimer.expired, true);
  assert.equal(expired.publishedExpired, '1');
});

test('P2L6e-REV-01 choice resume: unpause samples anchor before draw samples, including resume-to-draw time (EventMgr_drawSelect @0x3dc54 -> STimerPause @0x3a298 -> drawSTimer @0x3db2c)', () => {
  // Resume calls STimerPause(0) at @0x3dc58, which samples anchor at @0x3a298;
  // draw then runs at @0x3db2c and independently samples twice (@0x3d798, @0x3d7c8).
  // With bank 13999, resume 100000, and draw reads 100002/100002, 2 ms elapse from resume to draw:
  // total elapsed 14001 ms -> displayed seconds 0, closePhase >= 1, timeout commits.
  const planFor = (s, now) => {
    const canvas = { width: 240, height: 400, dataset: {} };
    const seams = makeSeams({ session: s }, canvas, { now });
    const adapter = createRoP2SelectAdapter({ canvas, session: seams.seam });
    adapter.mount();
    const plan = adapter.plan();
    const digitSrc = plan.draws.filter((d) => d.bank === 'STIMER').map((d) => d.srcX);
    const tens = digitSrc[0] / ROP2_SELECT.timer.frameWidth;
    const ones = digitSrc[1] / ROP2_SELECT.timer.frameWidth;
    const barFill = plan.draws.find((d) => d.kind === 'rect' && d.color === ROP2_SELECT.timer.bar.fill);
    return {
      renderedSeconds: tens * 10 + ones,
      barFillW: barFill?.w ?? 0,
      publishedTimer: JSON.parse(canvas.dataset.rop2SelectTimer),
      publishedExpired: canvas.dataset.rop2SelectExpired,
    };
  };

  const s = bareTimedSelect(15);
  s.tick(13999, null, { deferPoll: true, frameHeadAt: 14999, now: () => 14999 });
  assert.equal(s.select.timerElapsedMs, 13999);
  s.setSelectTimerPaused(true);

  let n = 0;
  const reads = [100000, 100002, 100002];
  s.tick(50, null, { deferPoll: true, frameHeadAt: 99950, now: () => reads[Math.min(n++, reads.length - 1)] });

  assert.equal(n, 3, 'consumed resume anchor sample + 2 drawSTimer samples');
  assert.equal(s.select.timerElapsedMs, 14001, 'banked 13999 + 2 ms elapsed from resume to draw');
  assert.equal(s.select.displaySeconds, 0, '14001 ms elapsed reaches 0 displayed seconds');
  assert.ok(s.select.closePhase >= 1, 'choice commits at 0 displayed seconds');
  assert.equal(s.select.confirmed, true);
  const anchors = s.lastClockAnchors();
  assert.equal(anchors.selectAt, 100000, 'selectAt recorded resume anchor sample');
  assert.equal(anchors.selectRenderAt, 100002, 'selectRenderAt recorded draw sample');
  const committedPlan = planFor(s, 100002);
  assert.equal(committedPlan.renderedSeconds, 0);
  assert.equal(committedPlan.barFillW, 0);
  assert.equal(committedPlan.publishedTimer.expired, true);
  assert.equal(committedPlan.publishedExpired, '1');

  // Resume path that remains open: 1 ms at first read (14000 ms elapsed -> display 1), 2 ms at second read (14001 ms elapsed < limit)
  const sOpen = bareTimedSelect(15);
  sOpen.tick(13999, null, { deferPoll: true, frameHeadAt: 14999, now: () => 14999 });
  sOpen.setSelectTimerPaused(true);
  let nOpen = 0;
  const readsOpen = [100000, 100001, 100002];
  sOpen.tick(50, null, { deferPoll: true, frameHeadAt: 99950, now: () => readsOpen[Math.min(nOpen++, readsOpen.length - 1)] });
  assert.equal(sOpen.select.timerElapsedMs, 14001);
  assert.equal(sOpen.select.displaySeconds, 1);
  assert.equal(sOpen.select.closePhase, 0);
  assert.equal(sOpen.select.confirmed, false);
  const openPlan = planFor(sOpen, 100002);
  assert.equal(openPlan.renderedSeconds, 1, 'EventMgr_drawSTimer @0x3d798/@0x3d800..0x3d884 paints 01 digits from first read after resume');
  assert.equal(openPlan.barFillW, 4, 'EventMgr_drawSTimer paints nonzero bar fill after resume');
  assert.equal(openPlan.publishedTimer.expired, false);
  assert.equal(openPlan.publishedExpired, '0');
});

/* ------------------------------------------------------------ balance ---- */

test('S18-R3-02 balance: the slot-6 round is judged on the Render sample at 10001 (Balance_drawTimer @0x66f30)', async () => {
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.pendingRequest = { type: 'minigame', slot: 6, backImgIdx: 0, mapBackImgIdx: 0 };
  s.wait = 'minigame';
  const h = createRealRoP2HostContext({ src: APP_SRC, session: s });
  await h.mount();
  assert.equal(h.getMini().state.popup, ROP2_MG_POPUP.INTRO);
  // Intro gate key on the first minigame frame; no Process work, so TimerPause(0)
  // (@0x68130) resumes the ctx timer at the frame-head clock 50.
  h.key(ROP2_MG_KEY.OK);
  h.setNow(1050);
  h.context.rop2.frameSampleAt = 1050;
  h.context.rop2GameSlice(50);
  h.paint(); // Balance_Render samples its clock during actual canvas painting.
  h.context.rop2.frameSampleAt = 0;
  assert.equal(h.getMini().state.popup, ROP2_MG_POPUP.PLAY);
  const timer = h.getMini().state.timer;
  assert.equal(timer.startMs, 50, 'the intro-gate TimerPause(0) stamps the KeyProc clock');
  assert.equal(h.getMini().clockMs, 50, 'rop2Mini.clockMs is the frame-head stamp');

  // Frame heads 100..9050 (clockMs 50..9050). Every frame's Render is at
  // frameHead + 1 ms; on clockMs 9050 the head elapsed is exactly 9000 ms
  // (remaining 1000 -> display 1) but the drawSTimer-equivalent Render sample
  // is 9001 ms (remaining 999 -> display 0 -> verdict).
  let head = 100;
  let judgedAt = null;
  for (let i = 0; i < 220; i += 1) {
    head += 50;
    h.setNow(head + 1);
    h.context.rop2.frameSampleAt = head;
    h.context.rop2GameSlice(50);
    h.paint();
    h.context.rop2.frameSampleAt = 0;
    if (h.getMini().state.popup !== ROP2_MG_POPUP.PLAY) { judgedAt = h.getMini().clockMs; break; }
  }
  assert.equal(judgedAt, 9050, 'judged on the frame whose Render sample reaches 9001 ms of the 10 s countdown');
  assert.ok([ROP2_MG_POPUP.SUCCESS, ROP2_MG_POPUP.FAILURE].includes(h.getMini().state.popup));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r3-07-after-paint-rearm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r3-07-after-paint-rearm", async () => {
/** Pack-2 S18 round 3 — MyTimer_setTimerAfterPaint / MC_knlSetTimer re-arm.
 *
 *  Native ground truth (libroomofprey2.arm32; the committed test locates the
 *  binary through .analysis/rop2/native like the other pack-2 tests):
 *   - MyTimer_setTimerAfterPaint @0x68b64:
 *       0x68b6c  bl MC_knlCurrentTime   (after-paint cost sample)
 *       0x68b84  subs r0,r0,r6 / 0x68b88 sbc r1,r1,r7  (SIGNED 64-bit
 *                `now - frameStart`; no clamp on the elapsed value)
 *       0x68b8c-0x68b94  delay = period - elapsed
 *       0x68bc8/0x68bd0  only the DELAY is floored at 10 ms
 *       0x68bbc  bl CUSTOM_extSetTimer(timer@+0x18, delay)
 *   - CUSTOM_extSetTimer @0x23744 non-LG arm (0x23774-0x2377c) tail-calls
 *     MC_knlSetTimer @0x79b7c, which samples MIDASKernelManager::currentTime
 *     a SECOND time at 0x79bb4 and stores `sample + delay` at 0x79bd8.
 *
 *  The test executes the real src/app.js rop2FrameOwnerOnce (the production
 *  re-arm site) with a scripted Date.now sequence, so each native read is a
 *  distinct sample.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in any PT_LOAD segment`);
}
const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));
const hx = (n) => `0x${n.toString(16).padStart(8, '0')}`;

function sliceFunctionBody(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of ast.body) walk(item);
  if (!found) throw new Error(`missing function ${name} in src/app.js`);
  return src.slice(found.start, found.end);
}

const OWNER = sliceFunctionBody(APP_SRC, 'rop2FrameOwnerOnce');
const flush = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };

/** Run one production re-arm. `samples` are the Date.now() reads the frame
 *  performs: callback-start (timerCB @0x68c68, if 2 samples passed defaults
 *  to frameStart), after-paint cost, timer-arm. */
async function rearm({ frameStart, period, samples }) {
  let read = 0;
  const allSamples = samples.length === 2 ? [frameStart, ...samples] : samples;
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    Math, Number, Promise,
    Date: {
      now: () => {
        const value = allSamples[Math.min(read, allSamples.length - 1)];
        read += 1;
        return value;
      },
    },
    getRoP2FrameSliceMs: () => period,
    rop2GameSlice: () => true,
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    renderer: { present: () => {} },
    canvas: { dataset: {} },
    rop2Host: { audio: { handle: () => {} }, title: { flushHostFrameTail: () => {} } },
    rop2: { session: null, frameSampleAt: 0 },
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: frameStart,
    rop2GameSlice,
  };
  function rop2GameSlice() { return true; }
  const fn = new Function('scope', `with (scope) {\n${OWNER}\nreturn rop2FrameOwnerOnce;\n}`);
  const ok = await fn(scope)(frameStart);
  await flush();
  return { ok, reads: read, due: scope.rop2FrameDue };
}

test('S18-R3-07 native words: signed 64-bit elapsed, only the delay floored at 10 ms', () => {
  // MyTimer_setTimerAfterPaint @0x68b64
  assert.equal(hx(u32(0x68b6c)), '0xeb0043fe', 'bl MC_knlCurrentTime @0x68b6c (cost sample)');
  assert.equal(hx(u32(0x68b84)), '0xe0500006', 'subs r0,r0,r6 @0x68b84 (signed elapsed low)');
  assert.equal(hx(u32(0x68b88)), '0xe0c11007', 'sbc r1,r1,r7 @0x68b88 (signed elapsed high)');
  assert.equal(hx(u32(0x68b90)), '0xe0566000', 'subs r6,r6,r0 @0x68b90 (period - elapsed)');
  assert.equal(hx(u32(0x68bc8)), '0xe356000a', 'cmp r6,#0xa @0x68bc8 (10 ms delay floor)');
  // MC_knlSetTimer @0x79b7c independently samples the clock before its store
  assert.equal(hx(u32(0x79bb4)), '0xeb001b96', 'bl MIDASKernelManager::currentTime @0x79bb4');
  assert.equal(hx(u32(0x79bd8)), '0xe1c480f0', 'strd r8,sb,[r4] @0x79bd8 (deadline = arm sample + delay)');
});

test('S18-R3-07: a clock rollback inside the frame keeps the old wall deadline (signed elapsed, no inner clamp)', async () => {
  // frameStart 100000, period 50, after-paint cost read 90000 (clock corrected
  // 10 s backwards during Process/Render), timer-arm read 90000:
  //   elapsed = 90000 - 100000 = -10000
  //   delay   = 50 - (-10000) = 10050 (only floored at 10)
  //   deadline = 90000 + 10050 = 100050 = frameStart + period
  const frame = await rearm({ frameStart: 100000, period: 50, samples: [90000, 90000] });
  assert.equal(frame.ok, true);
  assert.equal(frame.due, 100050,
    'the retained negative elapsed keeps the native deadline (a clamp would arm 90050)');
});

test('S18-R3-08: the re-armed deadline is anchored on a SECOND clock read (MC_knlSetTimer @0x79bb4)', async () => {
  // frameStart 1000, period 50, after-paint cost read 1040 (delay 10),
  // timer-arm read 1041: MC_knlSetTimer stores armRead + delay = 1051.
  // A single-sample port stores 1050 and only performs one read.
  const frame = await rearm({ frameStart: 1000, period: 50, samples: [1040, 1041] });
  assert.equal(frame.ok, true);
  assert.equal(frame.reads, 3, 'timerCB start sample + MyTimer cost sample + MC_knlSetTimer arm sample');
  assert.equal(frame.due, 1051,
    'the 1 ms between the cost read and the arm call stays in the new one-shot timer');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r4-01-pause-tail.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r4-01-pause-tail", async () => {
      const KEY = ROP2_MG_KEY;
      const APP_SRC = __imp_0_APP_SRC;
      const makeHost = __imp_1_makeHost;
      const flush = __imp_2_flush;
/**
 * S18-R4-01: Running-to-paused room, interaction, save and minigame chapter
 * transitions drop the unsampled clock tail.
 *
 * Native references:
 * - GameFrame_TimerPause @0x430c0 (GameFrame.c):
 *   0x43100 loads saved elapsed, 0x43104 calls MC_knlCurrentTime,
 *   0x4310c..0x4311c banks elapsed + now - runningAnchor.
 * - GameFrame_PlaytimePause @0x42f98:
 *   0x42fd4 samples MC_knlCurrentTime, 0x42fe8..0x42ff8 banks _lPlayTime + now - anchor.
 * - GameFrame_KeyProc @0x44d3c:
 *   CLR/7/9 calls TimerPause(1) @0x44ec8, PlaytimePause(1) @0x44ed0;
 *   0 key (quick save) calls TimerPause(1) @0x44f6c, PlaytimePause(1) @0x44f74.
 */




const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    const type = buf.readUInt32LE(off);
    if (type !== 1) continue;
    const pVaddr = buf.readUInt32LE(off + 0x08);
    const pMemsz = buf.readUInt32LE(off + 0x14);
    const pOffset = buf.readUInt32LE(off + 0x04);
    if (va >= pVaddr && va < pVaddr + pMemsz) {
      return pOffset + (va - pVaddr);
    }
  }
  return null;
}

test('S18-R4-01 native words: GameFrame_TimerPause @0x430c0 and PlaytimePause @0x42f98 sample now - anchor', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);

  // GameFrame_TimerPause @0x430c0:
  // 0x43100: ldrd r6, r7, [r4, #0x20] (load elapsed)
  // 0x43104: bl MC_knlCurrentTime @0x79b6c
  // 0x43108: ldrd r2, r3, [r4, #0x18] (load anchor)
  // 0x4310c: subs r2, r6, r2
  // 0x43114: adds r2, r2, r0
  // 0x4311c: strd r2, r3, [r4, #0x20] (store elapsed)
  const tpOff = vaOff(buf, 0x43100);
  assert.notEqual(tpOff, null);
  const timerPauseBytes = buf.subarray(tpOff, tpOff + 0x20);
  assert.equal(timerPauseBytes.readUInt32LE(0x0c), 0xe0562002, 'subs r2, r6, r2');
  assert.equal(timerPauseBytes.readUInt32LE(0x14), 0xe0922000, 'adds r2, r2, r0');

  // GameFrame_PlaytimePause @0x42f98:
  // 0x42fd4: bl MC_knlCurrentTime
  // 0x42fe8: subs r2, r2, r6
  // 0x42ff0: adds r2, r2, r0
  const ppOff = vaOff(buf, 0x42fe8);
  assert.notEqual(ppOff, null);
  const playtimePauseBytes = buf.subarray(ppOff, ppOff + 0x10);
  assert.equal(playtimePauseBytes.readUInt32LE(0x00), 0xe0522006, 'subs r2, r2, r6');
  assert.equal(playtimePauseBytes.readUInt32LE(0x08), 0xe0922000, 'adds r2, r2, r0');
});

test('S18-R4-01 VM clocks: pauseGameTimer(true) and pausePlayTime(true) bank the intra-frame wall tail', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  let currentWall = 10000;
  session.setWallClockNow(() => currentWall);

  // Arm a 1-minute chapter timer at wall time 9000
  currentWall = 9000;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 60000;
  session.game.timer2.elapsedMs = 1000;
  session.game.timer2.paused = true;
  session.pauseGameTimer(false); // unpauses and anchors chapterAt at 9000

  // Playtime starts running at 8000
  currentWall = 8000;
  session.game.playTimeMs = 3000;
  session.playTimePaused = true;
  session.pausePlayTime(false); // unpauses and anchors playtimeAt at 8000

  // Frame head 10000 establishes elapsed 1100 and playtime 4000, anchored at 10000
  session._frameHeadAt = 10000;
  session._lastCallClockAnchors.chapterAt = 10000;
  session._lastCallClockAnchors.playtimeAt = 10000;
  session.game.timer2.elapsedMs = 1100;
  session.game.playTimeMs = 4000;
  assert.equal(session.game.timer2.elapsedMs, 1100);
  assert.equal(session.game.playTimeMs, 4000);

  // Intra-frame pause at wall time 10020 for chapter timer:
  currentWall = 10020;
  session.pauseGameTimer(true);
  assert.equal(
    session.game.timer2.elapsedMs,
    1120,
    'pauseGameTimer(true) banks the 20ms tail (1100 + 10020 - 10000 = 1120)',
  );

  // Intra-frame pause at wall time 10021 for playtime:
  currentWall = 10021;
  session.pausePlayTime(true);
  assert.equal(
    session.game.playTimeMs,
    4021,
    'pausePlayTime(true) banks the 21ms tail (4000 + 10021 - 10000 = 4021)',
  );
});

function compileKeyArmScope(session, samples) {
  let sampleIndex = 0;
  const scope = {
    rop2: {
      session, gameplayResumeAt: 0, chapterClockSampleAt: 10000,
      lastClockSampleAt: 10000, playtimePaused: false,
    },
    canvas: { dataset: {} },
    Date: { now: () => samples[sampleIndex++] ?? samples.at(-1) },
    rop2VmFn: (name) => session[name],
    rop2WorldSaveStep: 0,
    rop2KeyLatch: null,
    rop2WorldSavePopupFrame: false,
    saveFlowSelect: () => ({ step: 1, popup: {} }),
    publishRoP2SavePopup: () => {},
    rop2OpenQuickMenu: () => 'quickmenu-refused',
    rop2Qm: { open: false },
    get rop2PatchPolicy() { return getActiveRoP2PatchPolicy(); },
  };
  const quickSaveSrc = extractFunction(APP_SRC, 'rop2WorldQuikSave');
  scope.rop2WorldQuikSave = new Function('scope', `with (scope) { ${quickSaveSrc}; return rop2WorldQuikSave; }`)(scope);
  const keyArmSrc = extractFunction(APP_SRC, 'rop2GameFrameKeyArm');
  const keyArm = new Function('scope', `with (scope) { ${keyArmSrc}; return rop2GameFrameKeyArm; }`)(scope);
  return { keyArm, scope, reads: () => sampleIndex };
}

function keyArmSession() {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.playTimeMs = 4000;
  session.game.timer2 = { limitMs: 60000, elapsedMs: 1100, paused: false, loaded: true };
  return session;
}

function memStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const hexBytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));

test('S18-R4-01 host production route: KeyProc 0 folds chapter then playtime before QuikSave_OnMsgOpen, once each', () => {
  // Native GameFrame_KeyProc '0': TimerPause(1) @0x44f6c samples 10020,
  // PlaytimePause(1) @0x44f74 samples 10021 independently, then
  // QuikSave_OnMsgOpen @0x44f7c. The delegated opener must not bank again:
  // TimerPause @0x430c0 is a no-op on an already-paused timer
  // (@0x430dc-@0x430e4).
  const session = keyArmSession();
  const { keyArm, scope, reads } = compileKeyArmScope(session, [10020, 10021]);
  assert.equal(keyArm(0x30), 'quicksave:saving');
  assert.equal(session.game.timer2.elapsedMs, 1120, 'chapter banks 1100 + (10020 - 10000) exactly once');
  assert.equal(session.game.playTimeMs, 4021, 'playtime banks 4000 + (10021 - 10000) at its own sample');
  assert.equal(reads(), 2, 'the delegated QuikSave opener performs no second clock read');
  assert.equal(session.game.timer2.paused, true, 'chapter timer is paused');
  assert.equal(scope.rop2.playtimePaused, true, 'playtime is paused');
});

test('S18-R4-01 host production route: KeyProc 3 banks the signed tail on a backward wall sample', () => withStrictOriginalRoP2(() => {
  // GameFrame_TimerPause @0x4310c-@0x4311c banks elapsed + now - anchor with
  // signed subs/adds and no clamp; currentTime @0x80a14 is ftime-based, so a
  // backward correction (anchor 10000, now 9990) reduces elapsed 1100 -> 1090
  // before QuickMenu_OnMsgOpen @0x44fc8 runs.
  const session = keyArmSession();
  const { scope, reads } = compileKeyArmScope(session, [9990]);
  let pausedAtModal = null;
  scope.rop2OpenQuickMenu = () => { pausedAtModal = session.game.timer2.paused; return 'quickmenu-refused'; };
  const keyArmSrc = extractFunction(APP_SRC, 'rop2GameFrameKeyArm');
  const arm = new Function('scope', `with (scope) { ${keyArmSrc}; return rop2GameFrameKeyArm; }`)(scope);
  assert.equal(arm(0x33), 'quickmenu-refused');
  assert.equal(session.game.timer2.elapsedMs, 1090, 'signed rollback delta is banked, not clamped to zero');
  assert.equal(reads(), 1, 'one clock read for the single TimerPause fold');
  assert.equal(pausedAtModal, true, 'TimerPause(1) ran before QuickMenu_OnMsgOpen');
}));

test('S18-R4-01 host production route: KeyProc 0 banks independent signed rollback tails for chapter and playtime (original bug)', () => withStrictOriginalRoP2(() => {
  // ORIGINAL-BUG P2-S18-R4-01: GameFrame_KeyProc '0' calls TimerPause(1)
  // @0x44f6c then PlaytimePause(1) @0x44f74 before QuikSave_OnMsgOpen
  // @0x44f7c; each pause samples MC_knlCurrentTime independently and banks a
  // signed delta (TimerPause @0x4310c-@0x4311c, PlaytimePause
  // @0x42fe8-@0x42ff8, no clamp), so backward samples 9990/9989 against
  // anchor 10000 store 1100 - 10 = 1090 chapter and 4000 - 11 = 3989
  // playtime.
  const session = keyArmSession();
  const { keyArm, scope, reads } = compileKeyArmScope(session, [9990, 9989]);
  assert.equal(keyArm(0x30), 'quicksave:saving');
  assert.equal(session.game.timer2.elapsedMs, 1090, 'chapter banks 1100 + (9990 - 10000)');
  assert.equal(session.game.playTimeMs, 3989, 'playtime banks 4000 + (9989 - 10000) at its own sample, not clamped');
  assert.equal(reads(), 2, 'one independent clock read per pause, none by the delegated opener');
  assert.equal(session.game.timer2.paused, true, 'chapter timer is paused');
  assert.equal(scope.rop2.playtimePaused, true, 'playtime is paused');
}));

test('S18-R4-01 host production route: KeyProc 3 keeps a negative elapsed when rollback crosses zero (original bug)', () => withStrictOriginalRoP2(() => {
  // ORIGINAL-BUG P2-S17-R4-03: TimerPause @0x4310c-@0x4311c stores the
  // signed accumulator with no lower bound, so a 1200 ms backward sample
  // (anchor 10000, now 8800) against elapsed 1100 stores -100 before
  // QuickMenu_OnMsgOpen @0x44fc8 runs. Playtime is untouched by KeyProc 3.
  const session = keyArmSession();
  const { scope, reads } = compileKeyArmScope(session, [8800]);
  let pausedAtModal = null;
  scope.rop2OpenQuickMenu = () => { pausedAtModal = session.game.timer2.paused; return 'quickmenu-refused'; };
  const keyArmSrc = extractFunction(APP_SRC, 'rop2GameFrameKeyArm');
  const arm = new Function('scope', `with (scope) { ${keyArmSrc}; return rop2GameFrameKeyArm; }`)(scope);
  assert.equal(arm(0x33), 'quickmenu-refused');
  assert.equal(session.game.timer2.elapsedMs, -100, 'signed rollback across zero is stored (1100 + 8800 - 10000 = -100)');
  assert.equal(session.game.playTimeMs, 4000, 'playtime is untouched by KeyProc 3');
  assert.equal(reads(), 1, 'one clock read for the single TimerPause fold');
  assert.equal(pausedAtModal, true, 'TimerPause(1) ran before QuickMenu_OnMsgOpen');
}));

test('S18-R4-01 host production route: puzzle CLR exit after hide/show banks the exit frame once through the production minigameResolve adapter', async () => {
  // Native: MiniGame_KeyProc CLR @0x683c8 -> MiniGame_ExitMiniGame @0x67ee8
  // -> TimerPause(1) @0x67f28 is the sole chapter fold on exit;
  // GameFrame_ShowNotify @0x43154 resumed the chapter behind the intro.
  // Timeline: elapsed 450 paused, show at 100100, intro close slice to
  // 100150 (500), CLR exit slice to 100200 => 550, never 600.
  const ast = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });
  let miniResolveSrc = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Property' && node.method && node.key?.name === 'minigameResolve'
      && APP_SRC.slice(node.start, node.end).includes('chapterClockSampleAt')) {
      miniResolveSrc = APP_SRC.slice(node.start, node.end);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);
  assert.ok(miniResolveSrc, 'production minigameResolve adapter is extractable');

  const h = await makeHost(7);
  h.sandbox.rop2Session.minigameResolve = new Function('scope', `with (scope) { return ({${miniResolveSrc}}).minigameResolve; }`)(h.sandbox);
  h.setNow(100000);
  await h.mount();
  h.session.game.timer2 = { limitMs: 180000, elapsedMs: 450, paused: true, loaded: true };
  h.setNow(100010);
  h.sandbox.rop2OnAppHide();
  h.setNow(100100);
  h.sandbox.rop2OnAppShow();
  // Native parity P2L9-NAT-01: ShowNotify (and the chapter TimerPause(0)
  // resume anchor) runs in the first resumed host frame.
  await h.sandbox.rop2FrameOwnerOnce(100100);
  h.setNow(100150);
  h.key(KEY.OK);
  h.sandbox.rop2GameSlice(50);
  assert.equal(h.session.game.timer2.elapsedMs, 500, 'intro-close slice banks 50 ms after the show resume');
  h.setNow(100200);
  h.key(KEY.CLR);
  h.sandbox.rop2GameSlice(50);
  await flush();
  assert.equal(h.session.game.timer2.elapsedMs, 550, 'CLR exit frame is banked once by the step owner, not again by the resolve adapter');
  assert.equal(h.getMini(), null, 'the puzzle minigame exited');
});

test('S18-R4-01 native words: PlaytimePause banks with no lower clamp, ForRank keeps negatives, SaveGame folds back and writes record+0x1ea (original bug)', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);
  const u32 = (va) => {
    const off = vaOff(buf, va);
    assert.notEqual(off, null, `VA 0x${va.toString(16)} must map`);
    return buf.readUInt32LE(off);
  };
  // GameFrame_PlaytimePause @0x42f98: @0x42ff8 strd banks the signed
  // _lPlayTime + now - anchor and @0x42ffc returns at once — no lower clamp.
  assert.equal(u32(0x42ff8), 0xe1cc20f0, 'strd r2, r3, [ip] @0x42ff8');
  assert.equal(u32(0x42ffc), 0xe8bd81f0, 'pop (return, no clamp) @0x42ffc');
  // GameFrame_PlaytimeForRank @0x42ad0: the negative-high-word arm @0x42af4
  // returns the input unchanged; only words above 0x15752618 are clamped.
  assert.equal(u32(0x42af4), 0x1afffffb, 'bne (negative hi -> return input) @0x42af4');
  // GameData_SaveGame @0x41994-0x419b8: @0x419b0 strd folds ForRank back into
  // live _lPlayTime, then @0x419b4 UM_Int64ToByte writes record+0x1ea
  // (@0x419a4 mov r3, #0x1e8, @0x419ac add r3, r3, #2).
  assert.equal(u32(0x419b0), 0xe1c600f0, 'strd r0, r1, [r6] @0x419b0');
  assert.equal(u32(0x419a4), 0xe3a03f7a, 'mov r3, #0x1e8 @0x419a4');
  assert.equal(u32(0x419ac), 0xe2833002, 'add r3, r3, #2 @0x419ac');
  assert.equal(u32(0x419b4), 0xeb00d0e8, 'bl UM_Int64ToByte @0x75d5c @0x419b4');
});

test('S18-R4-01 host production route: KeyProc 0 keeps a negative playtime when rollback crosses zero (original bug)', () => withStrictOriginalRoP2(() => {
  // ORIGINAL-BUG P2-S18-R4-01: PlaytimePause @0x42fe8-@0x42ff8 banks the
  // signed total with no lower bound. Executing the actual ARM KeyProc '0'
  // tail (TimerPause(1) @0x44f6c, PlaytimePause(1) @0x44f74) with chapter
  // 1100 / play 4000 / anchor 10000 and independent samples 5950/5949 stores
  // chapter 1100 + 5950 - 10000 = -2950 and play 4000 + 5949 - 10000 = -51.
  const session = keyArmSession();
  const { keyArm, scope, reads } = compileKeyArmScope(session, [5950, 5949]);
  assert.equal(keyArm(0x30), 'quicksave:saving');
  assert.equal(session.game.timer2.elapsedMs, -2950, 'chapter banks 1100 + (5950 - 10000)');
  assert.equal(session.game.playTimeMs, -51, 'playtime banks 4000 + (5949 - 10000) at its own sample, not floored at zero');
  assert.equal(reads(), 2, 'one independent clock read per pause, none by the delegated opener');
  assert.equal(session.game.timer2.paused, true, 'chapter timer is paused');
  assert.equal(scope.rop2.playtimePaused, true, 'playtime is paused');
}));

test('S18-R4-01 save lane: a banked negative playtime survives projection, codec, live fold-back and reload (original bug)', () => withStrictOriginalRoP2(() => {
  // ORIGINAL-BUG P2-S18-R4-01: GameData_SaveGame @0x41994-0x419b8 keeps the
  // signed word end to end — ForRank @0x42ad0 returns -51 unchanged (the
  // @0x42af4 arm), @0x419b0 strd stores it back into live _lPlayTime, and
  // @0x419b4 UM_Int64ToByte writes cdffffffffffffff at record+0x1ea.
  const session = keyArmSession();
  const { keyArm } = compileKeyArmScope(session, [5950, 5949]);
  assert.equal(keyArm(0x30), 'quicksave:saving');
  assert.equal(session.game.playTimeMs, -51, 'production KeyProc 0 banks the negative total first');
  const record = projectRoP2RunRecord(session);
  assert.equal(record.playTimeMs, -51, 'the save projection carries the signed word');
  const bytes = encodeRunSave(record);
  assert.equal(Buffer.from(bytes.subarray(0x1ea, 0x1f2)).toString('hex'), 'cdffffffffffffff', 'record+0x1ea carries -51');
  assert.equal(decodeRunSave(bytes).playTimeMs, -51, 'the codec decodes the signed word');
  const storage = memStorage();
  const adapter = createRoP2SavesAdapter({
    storage,
    publish() {},
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({ itemSlots: [], collSwitch: 0 }),
    },
  });
  adapter.mount();
  assert.equal(adapter.saveRun(), true, 'the production save lane writes');
  assert.equal(session.game.playTimeMs, -51, 'live _lPlayTime keeps -51 after the @0x419b0 strd-back');
  const stored = JSON.parse(storage.map.get(adapter.envelopeKeys.runKey));
  assert.equal(stored.at.slice(0x1ea * 2, 0x1f2 * 2), 'cdffffffffffffff', 'the stored record carries -51 at +0x1ea');
  const reland = applyLoad({}, hexBytes(stored.at), { full: true });
  assert.equal(reland.playTimeMs, -51, 'a full reload installs the signed word verbatim');
}));

test('S18-R4-01 codec: clearCount==1 copies the signed playtime into the rank slot; the upper clamp still holds', () => withStrictOriginalRoP2(() => {
  // Native GameData_SaveGame @0x41a50 ldrd+strd copies _lPlayTime into
  // _lRankTime when clearCount == 1 — a negative playtime stays negative in
  // the rank slot — while ForRank @0x42ad0 still clamps words above
  // 0x15752618 (359999000).
  const copied = encodeRunSave({ clearCount: 1, playTimeMs: -51 });
  assert.equal(Buffer.from(copied.subarray(0x1f2, 0x1fa)).toString('hex'), 'cdffffffffffffff', 'rank slot carries the copied -51');
  assert.equal(decodeRunSave(copied).rankTimeMs, -51, 'the rank word decodes signed');
  const clamped = encodeRunSave({ clearCount: 0, playTimeMs: 359999001 });
  assert.equal(Buffer.from(clamped.subarray(0x1ea, 0x1f2)).toString('hex'), '1826751500000000', 'record+0x1ea carries the clamped 359999000');
  assert.equal(decodeRunSave(clamped).playTimeMs, 359999000, 'words above the ForRank bound still clamp');
}));

test('S18-R4-01 VM clocks: resumed frames accrue onto a banked negative playtime instead of resetting it (original bug)', () => withStrictOriginalRoP2(() => {
  // ORIGINAL-BUG P2-S18-R4-01: a native resume only re-stamps the anchor
  // (PlaytimePause(0) @0x42fc8 strd), so forward time accrues onto the banked
  // signed total: -51 + 50 = -1.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.playTimeMs = -51;
  assert.equal(session.accruePlayTime(50), -1, 'a positive fold resumes from the negative bank');
  assert.equal(session.game.playTimeMs, -1);
  session.game.playTimeMs = -51;
  session.playTimePaused = false;
  session.tick(50);
  assert.equal(session.game.playTimeMs, -1, 'a resumed game frame accrues onto the negative bank');
}));

let cachedS18R401Maps = null;

function s18r401ScenarioSession({ clearCount = 0 } = {}) {
  if (!cachedS18R401Maps) {
    const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
    const scenario = loadRoP2Scenario(mapsJson);
    cachedS18R401Maps = [...scenario.byScene.values()].map((s) => ({
      ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
    }));
  }
  const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));
  return new RoP2GameSession({
    maps: cachedS18R401Maps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount,
  });
}

function settleShippedScene24(session) {
  session.loadMap(24);
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 9000) {
    if (session.error) throw new Error(JSON.stringify(session.error));
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'minigame' || session.wait === 'gameover') throw new Error(`unexpected ${session.wait}`);
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'the shipped SCR_M_24 entry settles at room idle');
  assert.equal(session.funcQueue.length, 0);
  assert.equal(session.error, null);
}

function bankNegativePlaytimeViaKeyProc0(session) {
  session.game.playTimeMs = 4000;
  session.game.timer2 = { limitMs: 60000, elapsedMs: 1100, paused: false, loaded: true };
  const { keyArm, scope, reads } = compileKeyArmScope(session, [5950, 5949]);
  assert.equal(keyArm(0x30), 'quicksave:saving');
  assert.equal(session.game.playTimeMs, -51, 'production KeyProc 0 banks the negative total first (4000 + 5949 - 10000)');
  assert.equal(reads(), 2, 'one independent clock read per pause');
  assert.equal(scope.rop2.playtimePaused, true, 'playtime is paused');
}

/** Production Continue wiring: adapter.loadRun -> installRunSave -> the real
 *  applyRoP2RunLanding from src/app.js -> session.loadMap (the loader-facade
 *  map handoff, GameData_LoadGame -> enter). */
function continueHarness(session, storage) {
  const canvas = { dataset: {} };
  const rop2 = { session, enterScene: (mapId) => session.loadMap(mapId) };
  let landingPromise = null;
  const landingScope = {
    canvas, rop2, Date: { now: () => 200000 },
    importRoP2RunRecord,
    ensureRoP2TimerArt: async () => ({}),
    rop2FrameLastSample: 0, rop2GameStarted: false, rop2PrevWait: null,
    rop2Status() {},
    rop2VmFn: (name) => session[name],
    rop2RepaintAfterTap: async () => session.snapshot(),
  };
  const landingSrc = extractFunction(APP_SRC, 'applyRoP2RunLanding');
  const landing = new Function('scope', `with (scope) { ${landingSrc}; return applyRoP2RunLanding; }`)(landingScope);
  const adapter = createRoP2SavesAdapter({
    storage,
    publish() {},
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({ itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 }),
      installRunSave: (decoded, options) => { landingPromise = landing(decoded, options); return landingPromise; },
    },
  });
  adapter.mount();
  return { adapter, canvas, landingDone: () => landingPromise };
}

test('S18-R4-01 Continue: production loadRun -> applyRoP2RunLanding -> enterScene keeps the banked negative playtime and re-saves it (original bug)', () => withStrictOriginalRoP2(async () => {
  // ORIGINAL-BUG P2-S18-R4-01: GameData_LoadGame @0x42834 installs the signed
  // words verbatim (UM_ByteToInt64 @0x42844/@0x4286c, strd @0x42858/@0x4287c,
  // no sign test or floor) and GameFrame_PlaytimeStart @0x43008 only re-stamps
  // the anchor (@0x43018), so the banked -51 survives Continue's map handoff
  // and the next save.
  const session = s18r401ScenarioSession();
  settleShippedScene24(session);
  bankNegativePlaytimeViaKeyProc0(session);
  const storage = memStorage();
  const { adapter, canvas, landingDone } = continueHarness(session, storage);
  assert.equal(adapter.saveRun(), true, 'the production save lane writes');
  const first = JSON.parse(storage.map.get(adapter.envelopeKeys.runKey));
  assert.equal(first.at.slice(0x1ea * 2, 0x1f2 * 2), 'cdffffffffffffff', 'the saved record carries -51 at +0x1ea');
  const decoded = adapter.loadRun({ full: true });
  assert.equal(decoded.run.playTimeMs, -51, 'Continue decodes the signed word');
  await landingDone();
  assert.equal(session.game.playTimeMs, -51, 'live _lPlayTime keeps -51 through the production Continue handoff (LoadGame strd @0x42858 + PlaytimeStart @0x43008)');
  assert.equal(session.game.rankTimeMs, 0, 'the rank word is untouched at clearCount 0');
  assert.equal(canvas.dataset.rop2SaveError, undefined, 'landing completes without rop2SaveError');
  assert.equal(session.error, null, 'no VM error');
  assert.equal(adapter.saveRun(), true, 'the re-save writes');
  assert.equal(session.game.playTimeMs, -51, 'live _lPlayTime keeps -51 after the re-save strd-back (@0x419b0)');
  const second = JSON.parse(storage.map.get(adapter.envelopeKeys.runKey));
  assert.equal(second.at.slice(0x1ea * 2, 0x1f2 * 2), 'cdffffffffffffff', 'the re-saved record still carries -51 at +0x1ea');
}));

test('S18-R4-01 Continue at clearCount 1: the copied negative rank word survives the production handoff and re-save (original bug)', () => withStrictOriginalRoP2(async () => {
  // ORIGINAL-BUG P2-S18-R4-01: GameData_SaveGame @0x41a50 copies the signed
  // _lPlayTime into _lRankTime when clearCount == 1, and LoadGame @0x4286c +
  // strd @0x4287c restores the rank word verbatim, so -51/-51 survive Continue.
  const session = s18r401ScenarioSession({ clearCount: 1 });
  assert.equal(session.game.clearCount, 1);
  settleShippedScene24(session);
  bankNegativePlaytimeViaKeyProc0(session);
  const storage = memStorage();
  const { adapter, canvas, landingDone } = continueHarness(session, storage);
  assert.equal(adapter.saveRun(), true, 'the production save lane writes');
  assert.equal(session.game.rankTimeMs, -51, 'clearCount==1 copies the signed playtime into live _lRankTime (@0x41a50)');
  const first = JSON.parse(storage.map.get(adapter.envelopeKeys.runKey));
  assert.equal(first.at.slice(0x1f2 * 2, 0x1fa * 2), 'cdffffffffffffff', 'the saved rank slot carries the copied -51');
  const decoded = adapter.loadRun({ full: true });
  assert.equal(decoded.run.rankTimeMs, -51, 'Continue decodes the signed rank word');
  await landingDone();
  assert.equal(session.game.playTimeMs, -51, 'live _lPlayTime keeps -51 through the Continue handoff');
  assert.equal(session.game.rankTimeMs, -51, 'live _lRankTime keeps -51 through the Continue handoff (strd @0x4287c)');
  assert.equal(canvas.dataset.rop2SaveError, undefined, 'landing completes without rop2SaveError');
  assert.equal(session.error, null, 'no VM error');
  assert.equal(adapter.saveRun(), true, 'the re-save writes');
  const second = JSON.parse(storage.map.get(adapter.envelopeKeys.runKey));
  assert.equal(second.at.slice(0x1ea * 2, 0x1f2 * 2), 'cdffffffffffffff', 'the re-saved record still carries -51 at +0x1ea');
  assert.equal(second.at.slice(0x1f2 * 2, 0x1fa * 2), 'cdffffffffffffff', 'the re-saved rank slot still carries -51 at +0x1f2');
}));

test('S18-R4-01 room entry: an ordinary enterMap keeps banked negative playtime and rank totals (original bug)', () => withStrictOriginalRoP2(() => {
  // ORIGINAL-BUG P2-S18-R4-01: no map-load path floors the signed totals
  // (LoadGame strd @0x42858/@0x4287c, PlaytimeStart @0x43008), so an ordinary
  // room change keeps -51/-51 too.
  const session = s18r401ScenarioSession({ clearCount: 1 });
  settleShippedScene24(session);
  bankNegativePlaytimeViaKeyProc0(session);
  const storage = memStorage();
  const { adapter } = continueHarness(session, storage);
  assert.equal(adapter.saveRun(), true, 'the production save lane writes');
  assert.equal(session.game.playTimeMs, -51);
  assert.equal(session.game.rankTimeMs, -51, 'clearCount==1 copies the signed playtime into live _lRankTime');
  session.loadMap(24);
  assert.equal(session.game.playTimeMs, -51, 'an ordinary room entry keeps the banked negative playtime');
  assert.equal(session.game.rankTimeMs, -51, 'an ordinary room entry keeps the banked negative rank word');
  assert.equal(session.error, null, 'no VM error');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r4-02-mini-chapter-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r4-02-mini-chapter-render", async () => {
// MiniGame_Render 0x687c0 calls Balance before the popup gate 0x6877c.
// GameFrame_drawTimer 0x687a8 is reached only if that renderer leaves PLAY.
test('S18-R4-02: chapter expiry waits for the real family Render popup gate', () => {
  const e = timedHost({ head: 9990, bank: 599960, backgroundMs: 20 });
  e.frame();
  assert.equal(e.state.popup, 'success', 'background work reaches the Balance verdict first');
  assert.equal(e.session.game.timer2.loaded, true, 'the result suppresses this frame\'s chapter poll');
  assert.equal(e.session.game.timer2.paused, true);
  assert.equal(e.session.game.timer2.elapsedMs, 600030);
});

test('S18-R4-02: PLAY chapter read includes the whole twenty-ms background span', () => {
  const e = timedHost({ start: 10000, head: 10000, bank: 599930, backgroundMs: 20 });
  e.frame();
  assert.equal(e.session.game.timer2.loaded, false);
  assert.equal(e.trace.filter(d => d.record === 'i/IMG_TIMER').length, 8);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r4-04-clock-rollback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r4-04-clock-rollback", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** S18-R4-04: Backward wall-clock correction during a hidden event decreases elapsed time
 *
 *  Native libroomofprey2.arm32:
 *   - MIDASKernelManager::currentTime @0x80a14:
 *       0x80a20 bl ftime
 *       0x80a24..0x80a3c returns seconds*1000 + millitm (wall time, not monotonic)
 *   - EventMgr_drawSTimer @0x3d484:
 *       0x3d798 / 0x3d7c8 bl MC_knlCurrentTime
 *       0x3d7b4 subs r6, r6, r2 / 0x3d7b8 sbc r7, r7, r3 (signed subtract now - anchor)
 *   - GameFrame_getCurRemainTime @0x43058:
 *       0x43094 bl MC_knlCurrentTime
 *       0x430a4 subs r2, r2, r4 / 0x430a8 sbc r3, r3, r5 / 0x430ac subs r2, r2, r0 (signed subtract)
 *   - GameFrame_PlaytimePause @0x42f98:
 *       0x42fd4 bl MC_knlCurrentTime
 *       0x42fe8..0x42ff8 signed delta now - anchor folded into _lPlayTime
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.readFileSync(BIN_PATH);

test('S18-R4-04 native words: guest currentTime uses ftime; drawSTimer, getCurRemainTime, PlaytimePause use signed subtraction', () => {
  // EventMgr_drawSTimer @0x3d484
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x3d7b4)), 0xe0566002, 'subs r6, r6, r2 @0x3d7b4');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x3d7b8)), 0xe0c77003, 'sbc r7, r7, r3 @0x3d7b8');

  // GameFrame_getCurRemainTime @0x43058
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430a4)), 0xe0522004, 'subs r2, r2, r4 @0x430a4');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430a8)), 0xe0c33005, 'sbc r3, r3, r5 @0x430a8');

  // GameFrame_PlaytimePause @0x42f98
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x42fe8)), 0xe0522006, 'subs r2, r2, r6 @0x42fe8');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x42fec)), 0xe0c33007, 'sbc r3, r3, r7 @0x42fec');
});

test('S18-R4-04 VM clocks: negative deltaMs decreases choice, chapter, and playtime elapsed counters', () => withStrictOriginalRoP2(() => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  // Playtime accepts negative delta
  session.game.playTimeMs = 5000;
  session.accruePlayTime(-1000);
  assert.equal(session.game.playTimeMs, 4000, 'playtime decreased by 1000 ms');

  // Chapter timer accepts negative delta
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 5000,
    paused: false,
    loaded: true,
  };
  session.accrueChapterTime(-1000);
  assert.equal(session.game.timer2.elapsedMs, 4000, 'chapter elapsed decreased by 1000 ms');

  // Timed choice accepts negative delta
  session.wait = 'select';
  session.select = {
    timerTotalSec: 15,
    timerElapsedMs: 5000,
    timerPaused: false,
    displaySeconds: 10,
    closePhase: 0,
    options: [],
  };
  session.advanceSelectClock(-1000, { commit: false });
  assert.equal(session.select.timerElapsedMs, 4000, 'choice elapsed decreased by 1000 ms');
  assert.equal(session.select.displaySeconds, 11, 'displaySeconds increased to 11 seconds (15 - 4)');
}));

test('S18-R4-04 host production hide/show route: backward wall-clock rollback during hidden event reduces elapsed time', () => withStrictOriginalRoP2(async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  session.wait = 'select';
  session.select = {
    timerTotalSec: 15,
    timerElapsedMs: 5000,
    timerPaused: false,
    displaySeconds: 10,
    closePhase: 0,
    options: [],
  };
  session.game.playTimeMs = 5000;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 5000,
    paused: false,
    loaded: true,
  };

  const h = createRealRoP2HostContext({ src: APP_SRC, session });
  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 5000,
    selectClockSampleAt: 5000,
    chapterClockSampleAt: 5000,
  });
  h.sandbox.rop2EventHiddenAt = 10000;
  h.sandbox.rop2AppHidden = true;
  h.sandbox.Date = { now: () => 9000 };

  // System time rollback occurs: show at wall clock 9000 (after hide at 10000).
  // Native parity P2L9-NAT-01: the ShowNotify body runs in the first resumed
  // host frame, not in the visibility handler.
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(9000);

  // Choice timer accrued negative gap -1000 ms: elapsed is 4000 ms, displaySeconds is 11
  assert.equal(session.select.timerElapsedMs, 4000, 'choice elapsed rolled back to 4000 ms');
  assert.equal(session.select.displaySeconds, 11, 'choice displays 11 seconds remaining');

  // Chapter timer accrued negative gap -1000 ms: elapsed is 4000 ms
  assert.equal(session.game.timer2.elapsedMs, 4000, 'chapter elapsed rolled back to 4000 ms');

  // Playtime accrued negative gap -1000 ms: playtime is 4000 ms
  assert.equal(session.game.playTimeMs, 4000, 'playtime rolled back to 4000 ms');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r4-05-inherited-playtime-pause.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r4-05-inherited-playtime-pause", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** S18-R4-05: Process-lifetime playtime pause byte preserved through New Game loader.
 *
 *  Native:
 *  - GameFrame_KeyProc @0x44d3c:
 *      0x44ed0 bl GameFrame_PlaytimePause(1) @0x42f98 (menu sets G+0x38 = 1)
 *  - LoadFrame_Process @0x5b6f8:
 *      0x5b798 bl GameData_LoadGame(1) @0x42298 (does not clear G+0x38)
 *      0x5b79c bl MenuFrame_ReleaseRes @0x63a94 (does not clear G+0x38)
 *      0x5b7a0 bl GameFrame_PlaytimeStart @0x43008 (stamps G+0x30 anchor only; keeps G+0x38 = 1)
 *  - EventMgr_Render @0x3fb08 / GameFrame_Process @0x458c8:
 *      0x3fb30 ldrb r3, [r0, #0x38]
 *      0x3fb38 bne @0x3fccc -> 0x3fcd0 bl GameFrame_PlaytimePause(0)
 *    Resumes at its own sample after the room has loaded.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const base = phoff + i * phentsize;
    if (buf.readUInt32LE(base) !== 1) continue;
    const pOffset = buf.readUInt32LE(base + 4);
    const pVaddr = buf.readUInt32LE(base + 8);
    const pFilesz = buf.readUInt32LE(base + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) {
      return pOffset + (va - pVaddr);
    }
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

test('S18-R4-05 native words: GameFrame_KeyProc pauses playtime, EventMgr_Render unpauses when G+0x38 is set', () => {
  const elfPath = locatePack2Elf(ROOT);
  assert.ok(fs.existsSync(elfPath), `pack-2 ELF must exist at ${elfPath}`);
  const buf = fs.readFileSync(elfPath);

  // GameFrame_KeyProc @0x44d3c:
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x44ecc)), 0xe3a00001, 'mov r0, #1 @0x44ecc');
  assert.equal(branchTarget(buf, 0x44ed0), 0x42f98, 'bl GameFrame_PlaytimePause(1) @0x44ed0');

  // EventMgr_Render @0x3fb08:
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3fb30)), 0xe5d03038, 'ldrb r3, [r0, #0x38] @0x3fb30');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3fb34)), 0xe3530000, 'cmp r3, #0 @0x3fb34');
  assert.equal(branchTarget(buf, 0x3fb38), 0x3fccc, 'bne @0x3fccc when paused');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3fccc)), 0xe3a00000, 'mov r0, #0 @0x3fccc');
  assert.equal(branchTarget(buf, 0x3fcd0), 0x42f98, 'bl GameFrame_PlaytimePause(0) @0x3fcd0');
});

test('S18-R4-05 host production route: inherited pause byte is preserved across release/new/load', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  let currentClock = 10000;
  const mockDate = { now: () => currentClock };
  session.setWallClockNow(() => currentClock);

  // Inherited pause from previous in-process game menu
  session.playTimePaused = true;
  session.game.playTimeMs = 0;

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2GameStarted: false,
    rop2StartInFlight: false,
    rop2Host: {
      audio: { handle() {} },
      title: { unmount() {}, mount() {} },
      saves: {
        beginNewGame: () => {},
      },
    },
    rop2ResetMenuResourcePhases: () => {},
    rop2Menu: {},
    preloadRoP2MenuArt: () => {},
    rop2FrameLastSample: 0,
    rop2VmFn: (name) => session[name],
    rop2: {
      session,
      pack2: { scenario: { firstSceneId: 0 } },
      playtimePaused: true,
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      enterScene: () => {
        // enterScene runs enterMap which calls resetTransient
        session.resetTransient();
      },
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
  };

  const releaseSrc = extractFunction(APP_SRC, 'rop2ReleaseRunInterpreter');
  const startSrc = extractFunction(APP_SRC, 'startRoP2Run');

  const runner = new Function('scope', `with (scope) {
    ${releaseSrc};
    ${startSrc};
    return { release: rop2ReleaseRunInterpreter, start: startRoP2Run };
  }`)(scope);

  // 1. Release run interpreter (title return)
  runner.release();
  assert.equal(session.playTimePaused, true, 'rop2ReleaseRunInterpreter preserves session.playTimePaused');

  // 2. PlaytimeStart at 10000
  currentClock = 10000;
  // 20 ms of loadRes/asset loading occurs before first room frame:
  scope.beginRoP2Opening = async () => {
    scope.rop2.enterScene();
    assert.equal(session.playTimePaused, true, 'resetTransient preserves session.playTimePaused');
    currentClock = 10020; // 20 ms after PlaytimeStart
    // First EventMgr_Render / tick(0) runs at 10020:
    session.tick(0, () => 0, { deferPoll: true });
    if (scope.rop2.playtimePaused && !session.playTimePaused) {
      scope.rop2.playtimePaused = false;
      scope.rop2.gameplayResumeAt = session._lastCallClockAnchors.playtimeAt || currentClock;
    }
  };

  await runner.start('new');

  assert.equal(session.playTimePaused, false, 'session.playTimePaused resumed on first room frame');
  assert.equal(session._lastCallClockAnchors.playtimeAt, 10020, 'playtime anchor set to 10020 at first room frame');

  // 3. Later frame at 10100 (80 ms after room frame resume at 10020):
  currentClock = 10100;
  session.tick(80, () => 0, { deferPoll: true });

  // Must bank 80 ms, NOT 100 ms (excluding 20 ms loadRes time):
  assert.equal(session.game.playTimeMs, 80, 'new run banks 80 ms, excluding 20 ms loadRes time');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r4-06-frame-start-sample.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r4-06-frame-start-sample", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** S18-R4-06: The frame callback independently samples its start timestamp.
 *
 *  Native:
 *  - MIDASKernelManager::timerLoop @0x80a48:
 *      0x80a6c bl MIDASKernelManager::currentTime @0x80a14 (admission timestamp)
 *      0x80ab0 unsets timer, 0x80ac4 queues, 0x80b48 dispatches callback.
 *  - timerCB @0x68c60:
 *      0x68c68 bl MC_knlCurrentTime @0x79b6c (independent callback-start sample)
 *      0x68c7c strd r0, r1, [r3] (stores into _mTimer[0])
 *  - MyTimer_setTimerAfterPaint @0x68b64:
 *      0x68b6c bl MC_knlCurrentTime @0x79b6c (after-paint sample)
 *      0x68b80 ldrd r6, r7, [r3] (loads _mTimer[0] callback-start sample)
 *      0x68b84 subs r0, r0, r6 / 0x68b88 sbc r1, r1, r7 (cost = afterPaint - callbackStart)
 *      0x68b90 subs r6, r6, r0 (delay = period - cost)
 *      0x68bc8 cmp r6, #10 (delay floored at 10 ms)
 *  - MC_knlSetTimer @0x79b7c:
 *      0x79bb4 bl MIDASKernelManager::currentTime @0x80a14 (arm sample)
 *      0x79bd8 strd r8, sb, [r4] (deadline = armSample + delay)
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const base = phoff + i * phentsize;
    const pType = buf.readUInt32LE(base);
    if (pType !== 1) continue;
    const pVaddr = buf.readUInt32LE(base + 8);
    const pFilesz = buf.readUInt32LE(base + 16);
    const pOffset = buf.readUInt32LE(base + 4);
    if (va >= pVaddr && va < pVaddr + pFilesz) {
      return pOffset + (va - pVaddr);
    }
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

test('S18-R4-06 native instructions: timerCB samples currentTime independently of timerLoop admission', () => {
  const elfPath = locatePack2Elf(ROOT);
  assert.ok(fs.existsSync(elfPath), `pack-2 ELF must exist at ${elfPath}`);
  const buf = fs.readFileSync(elfPath);

  // timerLoop @0x80a6c: bl MIDASKernelManager::currentTime @0x80a14
  const loopBl = buf.readUInt32LE(vaOff(buf, 0x80a6c));
  assert.equal('0x' + loopBl.toString(16), '0xebffffe8', 'bl currentTime @0x80a6c in timerLoop');

  // timerCB @0x68c68: bl MC_knlCurrentTime @0x79b6c
  const cbBl = buf.readUInt32LE(vaOff(buf, 0x68c68));
  assert.equal('0x' + cbBl.toString(16), '0xeb0043bf', 'bl MC_knlCurrentTime @0x68c68 in timerCB');

  // timerCB @0x68c7c: strd r0, r1, [r3] (store into _mTimer[0])
  const cbStrd = buf.readUInt32LE(vaOff(buf, 0x68c7c));
  assert.equal('0x' + cbStrd.toString(16), '0xe1c300f0', 'strd r0, r1, [r3] @0x68c7c in timerCB');

  // MyTimer_setTimerAfterPaint:
  // 0x68b6c bl MC_knlCurrentTime
  const costBl = buf.readUInt32LE(vaOff(buf, 0x68b6c));
  assert.equal('0x' + costBl.toString(16), '0xeb0043fe', 'bl MC_knlCurrentTime @0x68b6c in MyTimer_setTimerAfterPaint');

  // 0x68b80 ldrd r6, r7, [r3] (loads _mTimer[0] callback-start sample)
  const costLdrd = buf.readUInt32LE(vaOff(buf, 0x68b80));
  assert.equal('0x' + costLdrd.toString(16), '0xe1c360d0', 'ldrd r6, r7, [r3] @0x68b80');

  // 0x68b84 subs r0, r0, r6 (cost = afterPaint - callbackStart)
  const costSubs = buf.readUInt32LE(vaOff(buf, 0x68b84));
  assert.equal('0x' + costSubs.toString(16), '0xe0500006', 'subs r0, r0, r6 @0x68b84');
});

test('S18-R4-06: rop2FrameOwnerOnce samples Date.now() at callback entry for frameStart', async () => {
  const ownerSrc = extractFunction(APP_SRC, 'rop2FrameOwnerOnce');
  assert.ok(ownerSrc, 'rop2FrameOwnerOnce must be extracted from src/app.js');

  const nowReads = [];
  const samples = [10001, 10020, 10021];
  let sampleIndex = 0;

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    Math,
    Number,
    Promise,
    Date: {
      now: () => {
        const val = samples[sampleIndex++];
        nowReads.push(val);
        return val;
      },
    },
    getRoP2FrameSliceMs: () => 50,
    rop2GameSlice: () => true,
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    renderer: { present: () => {} },
    canvas: { dataset: {} },
    rop2Host: { audio: { handle: () => {} }, title: { flushHostFrameTail: () => {} } },
    rop2: { session: null, frameSampleAt: 0 },
    rop2FrameBusy: false,
    rop2FrameDue: 10000,
    rop2FrameLastSample: 9950,
    rop2AppHidden: false,
  };

  const fn = new Function('scope', `with (scope) {\n${ownerSrc}\nreturn rop2FrameOwnerOnce;\n}`);
  const admissionTime = 10000;
  const admitted = await fn(scope)(admissionTime);

  assert.equal(admitted, true, 'frame must be admitted at nowMs=10000 for due=10000');
  assert.equal(nowReads.length, 3, 'Date.now() must be read 3 times: frameStart, afterPaint, armAt');
  assert.equal(nowReads[0], 10001, 'first Date.now() read must be callback frameStart');
  assert.equal(nowReads[1], 10020, 'second Date.now() read must be afterPaint cost sample');
  assert.equal(nowReads[2], 10021, 'third Date.now() read must be timer-arm sample');

  // Delay calculation: Math.max(10, period - (after - frameStart))
  // = Math.max(10, 50 - (10020 - 10001)) = 50 - 19 = 31 ms.
  // rop2FrameDue = armAt + delayMs = 10021 + 31 = 10052 ms.
  // (At base, frameStart reused admissionTime 10000, yielding delay 30 and due 10051).
  assert.equal(scope.rop2FrameDue, 10052, 'next deadline must be 10052 ms reflecting independent frameStart');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r4-07-mini-clock-reads.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r4-07-mini-clock-reads", async () => {
      const KEY = ROP2_MG_KEY;
// MiniGame_Balance_drawTimer @0x66944 reads remaining at 0x66f30,
// expiry at 0x66f58. Timing_drawTimer @0x65d2c uses 0x660b8/0x660dc.
// The second elapsed sample can force zero despite a positive first second.
for (const [slot, first, second, popup] of [[6, 10000, 11000, 'success'], [4, 25000, 26000, 'failure']]) {
  test(`S18-R4-07: slot ${slot} uses independent remaining and expiry reads`, () => {
    const intro = createMiniGame(slot, { nowMs: 1000, rng: () => 0 });
    const play = stepMiniGame(intro, { type: 'key', key: KEY.OK, nowMs: 1000 }).state;
    const samples = [first, second];
    const calls = [];
    const result = stepMiniGame(play, { type: 'tick', nowMs: first }, {
      sampleNow: () => { const now = samples.shift() ?? second; calls.push(now); return now; },
    }).state;
    assert.equal(result.frameOps.find(op => 'secs' in op).secs, 0);
    assert.equal(result.popup, popup);
    assert.deepEqual(calls.slice(0, 2), [first, second]);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r4-08-lifecycle-samples.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r4-08-lifecycle-samples", async () => {
      const KEY = ROP2_MG_KEY;
      const APP_SRC = __imp_0_APP_SRC;
      const makeHost = __imp_1_makeHost;
      const flush = __imp_2_flush;
/** S18-R4-08: App hide/show lifecycle clock transition samples and frame deadline.
 *
 *  Native:
 *  - GameFrame_HideNotify @0x43158:
 *      0x4315c bl SM_StopSound @0x714f4 (audio suspend runs FIRST)
 *      0x43164 bl GameFrame_PlaytimePause(1) @0x42f98 (samples time, banks playtime)
 *      0x43170 b  GameFrame_TimerPause(1) @0x430c0 (samples time, banks chapter timer)
 *  - GameFrame_ShowNotify @0x43138:
 *      0x43140 bl SM_PlayBg(1) @0x71618 (audio resume runs FIRST)
 *      0x43148 bl GameFrame_PlaytimePause(0) @0x42f98 (samples time, anchors playtime)
 *      0x43154 b  GameFrame_TimerPause(0) @0x430c0 (samples time, anchors chapter timer)
 *  - MainFrame_ShowNotify @0x5c048:
 *      0x5c074 ldr pc, [r3] (element ShowNotify)
 *      0x5c078 bl MyTimer_setTimer(10) @0x68c04 (samples MC_knlSetTimer currentTime @0x79bb4)
 *      Deadline is armSample + 10 ms, not the early entry show sample.
 */



const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const base = phoff + i * phentsize;
    if (buf.readUInt32LE(base) !== 1) continue;
    const pOffset = buf.readUInt32LE(base + 4);
    const pVaddr = buf.readUInt32LE(base + 8);
    const pFilesz = buf.readUInt32LE(base + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) {
      return pOffset + (va - pVaddr);
    }
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

test('S18-R4-08 native instructions: HideNotify/ShowNotify call order and MyTimer_setTimer arming', () => {
  const elfPath = locatePack2Elf(ROOT);
  assert.ok(fs.existsSync(elfPath), `pack-2 ELF must exist at ${elfPath}`);
  const buf = fs.readFileSync(elfPath);

  // GameFrame_HideNotify @0x43158
  assert.equal(branchTarget(buf, 0x4315c), 0x714f4, 'bl SM_StopSound @0x4315c is first');
  assert.equal(branchTarget(buf, 0x43164), 0x42f98, 'bl GameFrame_PlaytimePause(1) @0x43164 is second');
  assert.equal(branchTarget(buf, 0x43170), 0x430c0, 'b GameFrame_TimerPause(1) @0x43170 is third');

  // GameFrame_ShowNotify @0x43138
  assert.equal(branchTarget(buf, 0x43140), 0x71618, 'bl SM_PlayBg(1) @0x43140 is first');
  assert.equal(branchTarget(buf, 0x43148), 0x42f98, 'bl GameFrame_PlaytimePause(0) @0x43148 is second');
  assert.equal(branchTarget(buf, 0x43154), 0x430c0, 'b GameFrame_TimerPause(0) @0x43154 is third');

  // MainFrame_ShowNotify @0x5c048
  assert.equal(branchTarget(buf, 0x5c078), 0x68c04, 'bl MyTimer_setTimer @0x5c078 after element ShowNotify');
});

test('S18-R4-08 host production route: audio suspend/resume precedence and independent deadline arm', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = null;
  session.game.playTimeMs = 0;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 0,
    paused: false,
    loaded: true,
    tickAlarmMinutes: 8,
    tickAlarmEventId: 17,
  };

  const events = [];
  const hideSamples = [10020, 10021];
  let hideIdx = 0;
  const showSamples = [20020, 20021, 20022, 20022];
  let showIdx = 0;

  let phase = 'hide';
  const mockDate = {
    now: () => {
      if (phase === 'show') {
        const val = showSamples[showIdx++] ?? 20022;
        events.push(`now:show:${val}`);
        return val;
      }
      const val = hideSamples[hideIdx++] ?? 10021;
      events.push(`now:hide:${val}`);
      return val;
    },
  };

  const h = createRealRoP2HostContext({ src: APP_SRC, session });
  Object.assign(h.sandbox.rop2, {
    gameplayResumeAt: 6000,
    lastClockSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 8900,
    playtimePaused: false,
    appHidden: false,
    collSaveBusy: false,
  });
  h.sandbox.rop2EventHiddenAt = null;
  h.sandbox.rop2AppHidden = false;
  h.sandbox.rop2Host.audio = {
    handle: () => {},
    suspend: () => { events.push('audio:suspend'); },
    resume: () => { events.push('audio:resume'); },
  };
  h.sandbox.Date = mockDate;

  // 1. Perform App Hide
  h.sandbox.rop2OnAppHide();

  // Audio suspend must run before the pause clock samples
  assert.equal(events[0], 'audio:suspend', 'audio suspend must precede pause clock sampling');
  // Playtime folded at sample 10020 (10020 - 6000 = 4020 ms)
  assert.equal(session.game.playTimeMs, 4020, 'playtime folded at first post-audio pause sample (4020 ms)');
  // Chapter timer folded at sample 10021 (10021 - 8900 = 1121 ms)
  assert.equal(session.game.timer2.elapsedMs, 1121, 'chapter timer folded at second pause sample (1121 ms)');
  assert.equal(session.game.timer2.paused, true, 'chapter timer is paused');

  // 2. Perform App Show. Native parity P2L9-NAT-01: ShowNotify runs in the
  // first resumed host frame, so the park must be drained there.
  phase = 'show';
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(20020);

  // Audio resume must run before the resume clock samples
  const showResumeIndex = events.indexOf('audio:resume');
  assert.ok(showResumeIndex >= 0, 'audio resume must be recorded');
  const showNow20020Index = events.indexOf('now:show:20020');
  assert.ok(showResumeIndex < showNow20020Index, 'audio resume must precede playtime resume sample');

  // Resumed anchors:
  assert.equal(h.sandbox.rop2.gameplayResumeAt, 20020, 'playtime resumed at independent sample 20020');
  assert.equal(h.sandbox.rop2.chapterClockSampleAt, 20021, 'chapter timer resumed at independent sample 20021');

  // Deadline armed by MyTimer_setTimer at armNow (20022): 20022 + 10 = 20032
  // (At base, rop2FrameDue was anchored to the early entry showAt 20000 + 10 = 20010).
  assert.equal(h.sandbox.rop2FrameDue, 20032, 'frame deadline armed by MyTimer_setTimer arm sample (20022 + 10 = 20032)');
});

test('S18-R4-08 host production route: installed-minigame show excludes synchronous audio restart cost from playtime', async () => {
  // Native: MiniGame_SetElementFunc @0x67d40 installs GameFrame_ShowNotify
  // @0x43138, where SM_PlayBg(1) @0x43140 returns before PlaytimePause(0)
  // @0x43148 samples its resume anchor (@0x42fc8-@0x42fcc). Show begins at
  // 200000, the audio restart consumes 20 ms, the first callback lands at
  // 200050: native playtime accrues 30 ms from anchor 200020, not 50 ms.
  const ast = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });
  let miniAdvanceSrc = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Property' && node.method && node.key?.name === 'minigameAdvanceClock'
      && APP_SRC.slice(node.start, node.end).includes('rop2VmFn')) {
      miniAdvanceSrc = APP_SRC.slice(node.start, node.end);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);
  assert.ok(miniAdvanceSrc, 'production minigameAdvanceClock adapter is extractable');

  const h = await makeHost(7);
  h.sandbox.rop2Session.minigameAdvanceClock = new Function('scope', `with (scope) { return ({${miniAdvanceSrc}}).minigameAdvanceClock; }`)(h.sandbox);
  h.setNow(100000);
  await h.mount();
  h.key(KEY.OK);
  h.sandbox.rop2GameSlice(50);
  h.setNow(100050);
  h.sandbox.rop2OnAppHide();
  const before = h.session.game.playTimeMs;
  h.setNow(200000);
  h.sandbox.rop2Host.audio.resume = () => h.advanceNow(20);
  h.sandbox.rop2OnAppShow();
  // Native parity P2L9-NAT-01: SM_PlayBg(1) -> PlaytimePause(0) run in the
  // first resumed host frame, not in the visibility handler.
  await h.sandbox.rop2FrameOwnerOnce(200000);
  assert.equal(h.sandbox.rop2.gameplayResumeAt, 200020, 'resume anchor is sampled after the audio restart returns');
  h.setNow(200050);
  h.sandbox.rop2Pump();
  await flush();
  assert.equal(h.session.game.playTimeMs - before, 30, 'first resumed callback charges 200050 - 200020, excluding the audio restart cost');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r4-10-timing-settle-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r4-10-timing-settle-host", async () => {
// Timing_Render 0x665a4/0x665d0 -> SetPop -> fresh ctx pause 0x64d18.
// Paused drawTimer 0x65db4..0x65dcc then overwrites success at 0x660a0.
test('S18-R4-10: real host retains both result cues when final settle work crosses a second', () => {
  const e = timedHost({ slot: 4, start: 1000, head: 1050 });
  // The shipped Timing4 launch is preceded by op28[0].
  e.session.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [0] });
  const actualStep = e.h.sandbox.stepMiniGame;
  e.h.sandbox.stepMiniGame = (...args) => {
    if (args[1]?.type === 'tick' && e.now === 25000) e.now += 1;
    return actualStep(...args);
  };
  let cues = 0, keys = 0;
  e.h.sandbox.rop2Host.audio.handle = event => { if (event.phase === 'pop') cues += 1; };
  for (let now = 1050; now <= 25000; now += 50) {
    e.now = now;
    if (e.state.pos < e.state.seqLen && (keys < 14 || now === 24900)) {
      e.h.key(valueToKey(e.state.command[e.state.pos]));
      keys += 1;
    }
    e.frame();
  }
  assert.equal(keys, 15);
  assert.equal(e.state.timer.accumMs, 24001);
  assert.equal(e.state.frameOps.find(op => 'secs' in op).secs, 0);
  assert.equal(e.state.popup, 'failure');
  assert.equal(cues, 2);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-r4-11-new-run-loader-offset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-r4-11-new-run-loader-offset", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** S18-R4-11: First new-run clock charge excludes loader work before PlaytimeStart.
 *
 *  Native:
 *  - LoadFrame_Process @0x5b6f8:
 *      0x5b798 bl GameData_LoadGame @0x42298
 *      0x5b79c bl MenuFrame_ReleaseRes @0x63a94
 *      0x5b7a0 bl GameFrame_PlaytimeStart @0x43008
 *  - GameFrame_PlaytimeStart @0x43008:
 *      0x43014 bl MC_knlCurrentTime @0x79b6c
 *      0x43018 strd r0, r1, [r4, #0x30] (G+0x30 playtime running anchor)
 *    Preceding LoadGame and ReleaseRes work occurs before G+0x30 is stamped.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const base = phoff + i * phentsize;
    if (buf.readUInt32LE(base) !== 1) continue;
    const pOffset = buf.readUInt32LE(base + 4);
    const pVaddr = buf.readUInt32LE(base + 8);
    const pFilesz = buf.readUInt32LE(base + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) {
      return pOffset + (va - pVaddr);
    }
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

test('S18-R4-11 native words: LoadFrame_Process calls GameData_LoadGame before PlaytimeStart', () => {
  const elfPath = locatePack2Elf(ROOT);
  assert.ok(fs.existsSync(elfPath), `pack-2 ELF must exist at ${elfPath}`);
  const buf = fs.readFileSync(elfPath);

  // LoadFrame_Process @0x5b6f8:
  assert.equal(branchTarget(buf, 0x5b798), 0x42298, 'bl GameData_LoadGame @0x5b798');
  assert.equal(branchTarget(buf, 0x5b79c), 0x63a94, 'bl MenuFrame_ReleaseRes @0x5b79c');
  assert.equal(branchTarget(buf, 0x5b7a0), 0x43008, 'bl GameFrame_PlaytimeStart @0x5b7a0');

  // GameFrame_PlaytimeStart @0x43008:
  assert.equal(branchTarget(buf, 0x43014), 0x79b6c, 'bl MC_knlCurrentTime @0x43014 in PlaytimeStart');
  // strd r0, r1, [r4, #0x30] @0x43018 (stores into G+0x30)
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x43018)), 0xe1c403f0, 'strd r0, r1, [r4, #0x30] @0x43018');
});

test('S18-R4-11 host production route: startRoP2Run new carries pre-PlaytimeStart loader offset into first frame', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.playTimePaused = false;
  session.game.playTimeMs = 0;

  let currentClock = 10020;
  const mockDate = { now: () => currentClock };

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2GameStarted: false,
    rop2StartInFlight: false,
    rop2Host: {
      audio: { handle() {} },
      title: { unmount() {}, mount() {} },
      saves: {
        beginNewGame: () => {
          // Simulates 20 ms of loader work (LoadGame, saving map-0 auto-save)
          currentClock = 10020;
        },
      },
    },
    rop2ReleaseRunInterpreter: () => {},
    rop2ResetMenuResourcePhases: () => {},
    rop2Menu: {},
    preloadRoP2MenuArt: () => {},
    beginRoP2Opening: async () => {},
    rop2: {
      session,
      pack2: { scenario: { firstSceneId: 0 } },
      playtimePaused: false,
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      // Admission timestamp of the title frame, as published on the
      // initialized rop2 host state by rop2FrameOwnerOnce (S21-UNREL-6: no
      // typeof guard around a free rop2FrameLastSample binding).
      frameSampleAt: 10000,
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
  };

  const startSrc = extractFunction(APP_SRC, 'startRoP2Run');
  const runner = new Function('scope', `with (scope) {\n${startSrc}\nreturn startRoP2Run;\n}`)(scope);

  await runner('new');

  // Verify that notePlaytimeMidFrameOffset recorded the 20 ms loader offset (10020 - 10000)
  assert.equal(session._playtimeMidFrameOffsetMs, 20, 'session recorded 20 ms loader offset before PlaytimeStart');

  // Simulate enterMap / resetTransient occurring during scene entry:
  session.resetTransient();
  assert.equal(session._playtimeMidFrameOffsetMs, 20, 'resetTransient preserves _playtimeMidFrameOffsetMs');

  // Now the first gameplay frame arrives at now = 10100 (elapsed = 10100 - 10000 = 100 ms):
  session.tick(100, () => 0, { deferPoll: true });

  // Playtime must accrue 100 - 20 = 80 ms, matching native execution:
  assert.equal(session.game.playTimeMs, 80, 'first gameplay frame accrues 80 ms (excluding 20 ms loader work)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-sampling.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-sampling", async () => {
/** Pack-2 S18 clock-sampling seams.
 *
 *  The guest samples MC_knlCurrentTime independently at several sites in one
 *  frame; the port used to thread one timestamp through them. These tests
 *  drive the real production helpers with two independent samples.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);

function freshRoP2() {
  return new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
}

test('S18-13: Cursor_moveAndCheck re-samples and drops the move when the second read crosses 500 ms', () => withStrictOriginalRoP2(() => {
  // UP arm: first sample 0x31e94, slow path second sample 0x32068; a
  // second elapsed > 0x1f4 branches to 0x31ed0 (no Cursor_moveY) while the
  // first sample <= 0x1f4 selected the slow path.
  const held = () => {
    const latch = createRoP2KeyLatch();
    latch.ctime = 1000;
    return latch;
  };

  const inBoundary = held();
  assert.deepEqual(rop2CursorMoveStep(inBoundary, 0, 1500, { secondNowMs: 1500 }), { delta: -6, motion: null, blocked: false },
    'both reads at 1500: the 6 px slow step');
  const crossed = held();
  assert.deepEqual(rop2CursorMoveStep(crossed, 0, 1500, { secondNowMs: 1501 }), { delta: 0, motion: null, blocked: false },
    'reads 1500/1501: the native drops this frame\'s displacement');
  assert.equal(crossed.fastMotion, false, 'the no-move arm leaves _isFastMotionSet unchanged (false -> false)');

  const fast = held();
  assert.deepEqual(rop2CursorMoveStep(fast, 0, 1501, { secondNowMs: 1501 }), { delta: -9, motion: { act: 2, dir: 0 }, blocked: false },
    'the NEXT frame uses the accelerated 9 px path');

  for (const [dir, sign] of [[0, -1], [1, 1], [2, -1], [3, 1]]) {
    const l = held();
    assert.equal(rop2CursorMoveStep(l, dir, 1499, { secondNowMs: 1501 }).delta, 0, `dir ${dir} drops the crossing frame`);
    assert.equal(rop2CursorMoveStep(l, dir, 1501, { secondNowMs: 1501 }).delta, sign * 9, `dir ${dir} accelerates next frame`);
  }
}));

test('S18-04: Cursor_moveAndCheck 500 ms straddle stamps cursor+0x1b without clearing _isFastMotionSet', () => withStrictOriginalRoP2(() => {
  // Native ground (libroomofprey2.arm32, Cursor_moveAndCheck @0x31c94):
  // - Slow-path second MC_knlCurrentTime sample on DOWN (@0x32018), UP (@0x32068),
  //   LEFT (@0x31fc8), RIGHT (@0x320b8): when elapsed > 0x1f4 (@0x32038/0x3203c),
  //   the arm skips Cursor_moveX/Y and lands at 0x31d24/0x31dac/0x31df0/0x31d68,
  //   writing `strb dir, [cursor, #0x1b]` (@0x31d30/0x31db8/0x31dfc/0x31d74).
  // - `_isFastMotionSet` (@0x9c460) is only written by the fast arms (@0x32104/
  //   @0x32120/@0x3213c/@0x32158) and cleared by GameFrame_KeyReleased @0x4509c /
  //   Cursor_changeFootCursor @0x30180; the straddle branch never writes it.
  assert.equal(u32(P2BIN, 0x32018), 0xeb011ed3, 'bl MC_knlCurrentTime @0x32018 (DOWN second sample)');
  assert.equal(u32(P2BIN, 0x32038), 0xe3500f7d, 'cmp r0, #0x1f4 @0x32038');
  assert.equal(u32(P2BIN, 0x3203c), 0x8affffd9, 'bhi 0x31fa8 @0x3203c');
  assert.equal(u32(P2BIN, 0x31db0), 0xe3a02000, 'mov r2, #0 @0x31db0 (UP dir=0)');
  assert.equal(u32(P2BIN, 0x31db8), 0xe5c3201b, 'strb r2, [r3, #0x1b] @0x31db8 (cursor+0x1b := 0)');
  assert.equal(u32(P2BIN, 0x31d28), 0xe3a02001, 'mov r2, #1 @0x31d28 (DOWN dir=1)');
  assert.equal(u32(P2BIN, 0x31d30), 0xe5c3201b, 'strb r2, [r3, #0x1b] @0x31d30 (cursor+0x1b := 1)');
  assert.equal(u32(P2BIN, 0x32158), 0xe5c73000, 'strb r3, [r7] @0x32158 (_isFastMotionSet := 1 on fast arm)');

  const view = rop2MapViewRect(240, 300);
  const keyForDir = [-1, -2, -3, -4]; // UP, DOWN, LEFT, RIGHT
  for (const [dir, sign] of [[0, -1], [1, 1], [2, -1], [3, 1]]) {
    const latch = createRoP2KeyLatch();
    // 1. Prior hold in GameFrame reaches fast motion (>500 ms -> _isFastMotionSet = 1).
    assert.equal(rop2GameFrameKeyPressed(latch, keyForDir[dir], 100, 100), true);
    assert.deepEqual(rop2CursorMoveStep(latch, dir, 601, { secondNowMs: 601 }), {
      delta: sign * 9,
      motion: { act: 2, dir },
      blocked: false,
    });
    assert.equal(latch.fastMotion, true);

    // 2. Handoff through MiniGame: MiniGame_KeyReleased @0x64104 clears _iKeyCode
    //    only, leaving _isFastMotionSet stale-true upon return to GameFrame.
    rop2MiniGameKeyReleased(latch);
    assert.equal(latch.fastMotion, true, 'MiniGame_KeyReleased leaves _isFastMotionSet untouched');

    // 3. New press at t=1000 followed by a 500 ms straddle frame (1500 / 1501):
    //    0 px displacement, cursor+0x1b stamped with dir, _isFastMotionSet stays true.
    assert.equal(rop2GameFrameKeyPressed(latch, keyForDir[dir], 1000, 1000), true);
    const straddle = rop2CursorMoveStep(latch, dir, 1500, { secondNowMs: 1501 });
    assert.deepEqual(straddle, { delta: 0, motion: null, blocked: false });
    assert.equal(latch.fastMotion, true, `dir ${dir}: straddle preserves stale _isFastMotionSet`);

    const cur0 = cursorInitRoP2(view);
    const stepped = cursorStepRoP2(dir, { ...cur0, step: Math.abs(straddle.delta) }, { x: view.camX, y: view.camY }, view);
    assert.equal(stepped.cursor.x, cur0.x);
    assert.equal(stepped.cursor.y, cur0.y);
    assert.equal(stepped.cursor.lastDir, dir, `dir ${dir}: cursor+0x1b (lastDir) stamped on 0 px straddle`);

    // 4. Subsequent >500 ms frame keeps moving 9 px WITHOUT re-issuing setCursorMot(100,2,dir).
    assert.deepEqual(rop2CursorMoveStep(latch, dir, 1552, { secondNowMs: 1552 }), {
      delta: sign * 9,
      motion: null,
      blocked: false,
    }, `dir ${dir}: preserved _isFastMotionSet suppresses duplicate setCursorMot(100,2,${dir})`);
  }
}));

test('S18-12: GameFrame_KeyPressed keeps the first press stamp but compares against a second read', () => {
  // 0x43470 samples and stores _lMouseCTime; 0x43488 samples again into [sp]
  // and 0x434d4 subtracts _lBeforClickTime from THAT value; 0x434c4 copies
  // the first sample into beforeTime. Threshold 0xc7 (199) at 0x43524.
  const latch = createRoP2KeyLatch();
  latch.code = -9999;
  latch.bKey = -1;
  latch.beforeTime = 1000;
  assert.equal(rop2GameFrameKeyPressed(latch, -1, 1199, 1200), true);
  assert.equal(latch.ctime, 1199, 'ctime keeps the first read');
  assert.equal(latch.beforeTime, 1199, 'beforeTime copies the first read');
  assert.equal(latch.doubleClick, false, 'first=1199 second=1200 is 200 ms: not a double click');

  const same = createRoP2KeyLatch();
  same.bKey = -1;
  same.beforeTime = 1000;
  assert.equal(rop2GameFrameKeyPressed(same, -1, 1199, 1199), true);
  assert.equal(same.doubleClick, true, 'both reads at 1199 is 199 ms: double click');
});

test('S18-12: MiniGame_TimerSet banks the TimerPause re-sample, not zero', () => {
  // MiniGame_TimerSet @0x64d54: clear +0x58 (0x64d78), start = first sample
  // (0x64d70), tail TimerPause(1) re-samples (0x64d18) and banks the delta.
  const crossed = createMiniGame(4, { nowMs: 1000, pauseNowMs: 1001, rng: () => 0 });
  assert.equal(crossed.timer.startMs, 1000);
  assert.equal(crossed.timer.accumMs, 1, '1001 - 1000 is banked before the intro pause');
  assert.equal(crossed.timer.paused, true);
  const aligned = createMiniGame(4, { nowMs: 1000, pauseNowMs: 1000, rng: () => 0 });
  assert.equal(aligned.timer.accumMs, 0, 'reads in the same millisecond bank zero');
  assert.equal(createMiniGame(4, { nowMs: 1000, rng: () => 0 }).timer.accumMs, 0,
    'a caller without a second read keeps the old single-sample path');
});

test('S18-12: drawTimer expiry uses its second clock sample, digits keep the first', () => {
  // GameFrame_drawTimer @0x45108: getCurRemainTime @0x4511c gives the digits
  // (1 ms left), the running arm re-reads currentTime at 0x45800 for the
  // 0x457c0 expiry compare.
  const s = freshRoP2();
  s.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [1], offset: 0 }); // 60 s chapter
  s.game.timer2.elapsedMs = 59999;
  s.tick(0);
  assert.equal(s.game.timer2.limitMs, 60000, 'no expiry when both reads are the entry sample');
  const before = s.game.timer2.limitMs;
  s.tick(0, () => 1); // second read reaches the deadline
  assert.equal(before, 60000);
  assert.equal(s.game.timer2.limitMs, 0, 'the second sample expires the chapter on this draw');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-v01-load-timer-bank.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-v01-load-timer-bank", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/** Pack-2 S18 round 3 — restoring a timed save reproduces GameFrame_loadTimer's
 *  TimerOn -> GM_LoadImage -> TimerPause(1) interval.
 *
 *  Native ground truth (libroomofprey2.arm32; located through .analysis/rop2
 *  like the other committed pack-2 tests):
 *   - GameData_LoadGame @0x42298 decodes the saved remaining ms and calls
 *     GameFrame_loadTimer @0x425f8. LoadFrame_Process runs TimerInit before
 *     this full load (@0x5b77c/@0x5b798) and GameFrame_loadRes after it
 *     (@0x5b7d4), which never rebases the timer again.
 *   - GameFrame_loadTimer @0x431cc: positive remaining -> GameFrame_TimerOn
 *     @0x431d8; then mov r0,#1 + b GameFrame_TimerPause @0x431dc/0x431e4.
 *   - GameFrame_TimerOn @0x43174 stores the saved limit @0x43184, samples
 *     MIDASKernelManager::currentTime @0x4318c (start anchor @0x43198),
 *     clears accum @0x4319c and TAIL-CALLS GM_LoadImage (i/IMG_TIMER)
 *     @0x431c0 — the load runs INSIDE the running timer.
 *   - GameFrame_TimerPause(1) @0x430c0 samples AGAIN @0x43104 and banks
 *     `now - anchor` into +0x20 @0x43108-0x4311c. The paused restored clock
 *     therefore already misses the timer-image install interval.
 *
 *  The production host (src/app.js applyRoP2RunLanding + importRoP2RunRecord,
 *  and RoP2GameSession.importCheckpoint) must bank that interval.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in any PT_LOAD segment`);
}
const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));
const hx = (n) => `0x${n.toString(16).padStart(8, '0')}`;

function freshSession(maps = []) {
  return new RoP2GameSession({
    maps, sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
}

/** Run the production applyRoP2RunLanding with the host seams stubbed. */
async function landRun(decoded, { full = true, loadMs = 5 } = {}) {
  const session = freshSession();
  let clock = 1000;
  let imageLoads = 0;
  const status = [];
  const scope = {
    Date: { now: () => clock },
    Math, Number, JSON, String, Promise,
    canvas: { dataset: {} },
    begin: null,
    INSPECT: false,
    mountRoP2InspectHarness: () => {},
    beginRoP2Opening: async () => {},
    gate: { isCurrent: () => true },
    token: 1,
    reportError: () => {},
    rop2PrevWait: null,
    rop2SoftkeyStarted: false,
    installRoP2DefaultFrameRate: () => {},
    ensureRoP2TimerArt: async () => { imageLoads += 1; clock += loadMs; return {}; },
    importRoP2RunRecord,
    rop2RepaintAfterTap: async () => session.snapshot(),
    rop2ResetWorldNav: () => {},
    rop2PublishWaitState: () => {},
    rop2Status: (text) => { status.push(text); },
    runDigest: () => ({ mapId: session.mapId }),
    rop2: {
      session,
      enterScene: (mapId) => { session.mapId = mapId; },
      repaintAfterTap: async () => session.snapshot(),
    },
  };
  const body = `${extractFunction(APP_SRC, 'applyRoP2RunLanding')}\nreturn applyRoP2RunLanding;`;
  const fn = new Function('scope', `with (scope) {\n${body}\n}`);
  await fn(scope)(decoded, { full });
  assert.equal(scope.canvas.dataset.rop2SaveError, undefined, 'landing completed without rop2SaveError');
  return { session, status, imageLoads, clock };
}

test('S18-V01 native words: LoadGame -> loadTimer -> TimerOn/GM_LoadImage/TimerPause', () => {
  assert.equal(hx(u32(0x425f8)), '0xeb0002f3', 'bl GameFrame_loadTimer @0x425f8 in GameData_LoadGame');
  assert.equal(hx(u32(0x431d8)), '0xebffffe5', 'bl GameFrame_TimerOn @0x431d8 (positive remaining)');
  assert.equal(hx(u32(0x431dc)), '0xe3a00001', 'mov r0,#1 @0x431dc');
  assert.equal(hx(u32(0x431e4)), '0xeaffffb5', 'b GameFrame_TimerPause @0x431e4');
  assert.equal(hx(u32(0x4318c)), '0xeb00da76', 'TimerOn bl MIDASKernelManager::currentTime @0x4318c');
  assert.equal(hx(u32(0x431c0)), '0xea0023f1', 'TimerOn b GM_LoadImage (i/IMG_TIMER) @0x431c0');
  assert.equal(hx(u32(0x43104)), '0xeb00da98', 'TimerPause(1) bl currentTime @0x43104');
  assert.equal(hx(u32(0x43108)), '0xe1c421d8', 'ldrd r2,r3,[r4,#0x18] @0x43108 (anchor)');
  assert.equal(hx(u32(0x4311c)), '0xe1c422f0', 'strd r2,r3,[r4,#0x20] @0x4311c (accum bank)');
});

test('S18-V01 full load: the timer-image install interval is consumed before the restored clock pauses', async () => {
  const decoded = {
    run: { mapId: 24, timerRemainingMs: 599948, timerTickTime: -1, timerTickEvtNum: -1 },
  };
  const five = await landRun(decoded, { loadMs: 5 });
  assert.equal(five.imageLoads, 1, 'a positive saved remaining runs the TimerOn image load');
  assert.deepEqual(
    {
      limitMs: five.session.game.timer2.limitMs,
      elapsedMs: five.session.game.timer2.elapsedMs,
      paused: five.session.game.timer2.paused,
      loaded: five.session.game.timer2.loaded,
      remainingMs: five.session.game.timer2.limitMs - five.session.game.timer2.elapsedMs,
    },
    { limitMs: 599948, elapsedMs: 5, paused: true, loaded: true, remainingMs: 599943 },
    'TimerOn(599948) -> 5 ms image load -> TimerPause(1): remaining 599943 (@0x43108-0x4311c)',
  );

  const one = await landRun(decoded, { loadMs: 1 });
  assert.equal(one.session.game.timer2.elapsedMs, 1, 'a 1 ms clock boundary restores 599947 ms');
  assert.equal(one.session.game.timer2.limitMs - one.session.game.timer2.elapsedMs, 599947);

  const negOne = await landRun(decoded, { loadMs: -1 });
  assert.equal(negOne.session.game.timer2.elapsedMs, -1, 'negative load delta banks -1 (GameFrame_TimerPause @0x43108-0x4311c)');
  assert.equal(negOne.session.game.timer2.limitMs - negOne.session.game.timer2.elapsedMs, 599949);

  const negFive = await landRun(decoded, { loadMs: -5 });
  assert.equal(negFive.session.game.timer2.elapsedMs, -5, 'negative load delta banks -5');
  assert.equal(negFive.session.game.timer2.limitMs - negFive.session.game.timer2.elapsedMs, 599953);

  const off = await landRun({ run: { mapId: 24, timerRemainingMs: 0 } }, { loadMs: 5 });
  assert.equal(off.imageLoads, 0, 'remaining <= 0 never reaches TimerOn (@0x431cc cmp/ble)');
  assert.equal(off.session.game.timer2.loaded, false);
  assert.equal(off.session.game.timer2.elapsedMs, 0);
});

test('S18-V01 checkpoint: the saved TimerOn->TimerPause bank is carried through importCheckpoint', () => withStrictOriginalRoP2(async () => {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const maps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));
  const make = () => new RoP2GameSession({
    maps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount: 0,
  });
  const source = make();
  source.loadMap(24);
  let guard = 0;
  while ((source.wait !== null || source.funcQueue.length > 0) && guard++ < 600) {
    if (source.wait === 'dialogue') { source.advanceDialogue(); continue; }
    if (source.wait === 'popup') { source.dismissPopup(); continue; }
    if (source.wait === 'select') { source.respondSelect(0); continue; }
    source.tick(50);
  }
  assert.equal(source.wait, null, 'the shipped SCR_M_24 entry settles at room idle');
  source.game.timer2.limitMs = 600000;
  source.game.timer2.elapsedMs = 52;
  source.game.timer2.paused = false;
  source.game.timer2.loaded = true;
  const cp = source.exportCheckpoint();
  assert.equal(cp.rop2.timer.remainingMs, 599948);

  const target = make();
  target.importCheckpoint(cp, { timerLoadMs: 5 });
  assert.equal(target.game.timer2.limitMs, 599948);
  assert.equal(target.game.timer2.elapsedMs, 5, 'the restore banks the load interval (no elapsed 0)');
  assert.equal(target.game.timer2.paused, true);
  assert.equal(target.game.timer2.limitMs - target.game.timer2.elapsedMs, 599943);

  const negTarget = make();
  negTarget.importCheckpoint(cp, { timerLoadMs: -5 });
  assert.equal(negTarget.game.timer2.limitMs, 599948);
  assert.equal(negTarget.game.timer2.elapsedMs, -5, 'the restore carries a negative load delta (rollback)');
  assert.equal(negTarget.game.timer2.paused, true);
  assert.equal(negTarget.game.timer2.limitMs - negTarget.game.timer2.elapsedMs, 599953);
}));

test('S18-V01 cold continue: frames are held while timer image load is in flight', async () => {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const fresh = () => new RoP2GameSession({
    maps, sprites: [], imageDimensions: new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }])),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  let session = fresh();
  session.loadMap(24);
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 600) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.ok(session.game.timer2.limitMs > 0);

  const storage = new Map();
  const canvas = { dataset: {}, width: 240, height: 400 };
  let now = 1000;
  let resolveImage;
  let landingPromise;
  let imagePending = false;
  const rop2 = { session, frameSampleAt: 0, advanceRoomTick: () => false, enterScene: (mapId) => session.loadMap(mapId) };
  const host = {
    title: { unmount() {}, mount() {}, tick() {} },
    audio: { handle() {}, noteGesture() {} },
    acquisition: { tick() {}, paint() {} },
    select: { tick() {}, paint() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
  };
  const scope = {
    get rop2PatchPolicy() { return getActiveRoP2PatchPolicy(); },
    Math, Number, JSON, String, Promise,
    Date: { now: () => now },
    canvas, rop2, rop2Host: host,
    rop2StartInFlight: false, rop2GameStarted: false, rop2SoftkeyStarted: false, rop2PrevWait: null,
    rop2Menu: { resetAnim() {}, isOpen: () => false },
    rop2Fx: null, rop2MenuLastResolvedCell: null, rop2Status() {},
    ensureRoP2TimerArt: () => {
      imagePending = true;
      return new Promise((resolve) => { resolveImage = () => { imagePending = false; resolve({}); }; });
    },
    importRoP2RunRecord,
    rop2RepaintAfterTap: async () => session.snapshot(),
    rop2ResetWorldNav() {},
    rop2PublishWaitState() {},
    installRoP2DefaultFrameRate() {},
    runDigest: () => ({ mapId: session.mapId }),
    begin: null, INSPECT: false,
    mountRoP2InspectHarness() {},
    gate: { isCurrent: () => true },
    token: 1, reportError() {},
    beginRoP2Opening: async () => {},
    rop2Mini: null, rop2OptOverlay: false, rop2Qm: { open: false }, rop2TimerArt: null, rop2WorldNav: null,
    rop2FrameBusy: false, rop2FrameDue: 0, rop2FrameLastSample: 1000,
    rop2RepaintChain: Promise.resolve(), rop2MenuTailPending: Promise.resolve(),
    renderer: { present() {} },
    getRoP2FrameSliceMs: () => 50,
    isRoP2IdleRoomOwner,
    paintRoP2WorldSavePopupHud() {},
    paintRoP2QuickMenuPanel() {},
  };
  const methods = new Function('scope', `with(scope) {
    ${extractFunction(APP_SRC, 'rop2ReleaseRunInterpreter')}
    ${extractFunction(APP_SRC, 'applyRoP2RunLanding')}
    ${extractFunction(APP_SRC, 'startRoP2Run')}
    ${extractFunction(APP_SRC, 'rop2FrameOwnerOnce')}
    ${extractFunction(APP_SRC, 'rop2PaintFrame')}
    ${extractFunction(APP_SRC, 'paintRoP2Overlays')}
    ${extractFunction(APP_SRC, 'paintRoP2RoomTimerHud')}
    return { startRoP2Run, applyRoP2RunLanding, rop2FrameOwnerOnce };
  }`)(scope);
  host.saves = createRoP2SavesAdapter({
    storage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
    canvas,
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({ itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 }),
      saveProfileState: () => session.exportProfile(),
      installRunSave: (decoded, options) => {
        landingPromise = methods.applyRoP2RunLanding(decoded, options);
        return landingPromise;
      },
    },
  });
  assert.equal(host.saves.saveRun(), true, 'shipped timer saved');
  session = fresh();
  rop2.session = session;
  rop2.isScenePaintPending = () => session.mapId !== null;
  const saved = host.saves.loadRun({ full: true, handoff: false }).run;
  const originalNow = Date.now;
  try {
    Date.now = () => now;
    await methods.startRoP2Run('continue');
    assert.ok(imagePending);
    assert.equal(scope.rop2GameStarted, true);
    const h = buildHostHarness()(
      rop2, canvas, createRoP2KeyLatch(), host, { eventZones: {} },
      { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    );
    scope.rop2GameSlice = h.rop2GameSlice;
    const admitted = [];
    for (const at of [1050, 1100, 1150]) {
      now = at;
      admitted.push(await methods.rop2FrameOwnerOnce(at));
    }
    assert.deepEqual(admitted, [false, false, false], 'frames are not admitted while landing in flight');
    assert.equal(session.game.playTimeMs, saved.playTimeMs, 'playtime is preserved while pending');
    resolveImage();
    await landingPromise;
    assert.equal(canvas.dataset.rop2SaveError, undefined, 'landing succeeds without rop2SaveError');
    assert.equal(session.game.playTimeMs, saved.playTimeMs, 'final restored playtime matches saved playtime');

    // P2L6e-REV-02: GameData_LoadGame completes synchronously at
    // LoadFrame_Process @0x5b798; only afterwards does @0x5b7a0 call
    // GameFrame_PlaytimeStart. That function samples currentTime at
    // @0x43014 and stores the new playtime anchor at @0x43018.
    // Clocks are re-anchored when landing finishes (now = 1150).
    assert.equal(scope.rop2FrameLastSample, 1150, 'landing re-anchors rop2FrameLastSample');
    assert.equal(rop2.lastClockSampleAt, 1150, 'landing re-anchors lastClockSampleAt');
    rop2.isScenePaintPending = () => false;
    now = 1200;
    const firstAdmitted = await methods.rop2FrameOwnerOnce(now);
    assert.equal(firstAdmitted, true, 'first frame admitted at 1200');
    assert.equal(session.game.playTimeMs, saved.playTimeMs + 50,
      'first admitted frame charges 50 ms (1200 - 1150 anchor), not 200 ms');

    now = 1250;
    const secondAdmitted = await methods.rop2FrameOwnerOnce(now);
    assert.equal(secondAdmitted, true, 'second frame admitted at 1250');
    assert.equal(session.game.playTimeMs, saved.playTimeMs + 100, 'second frame advances another 50 ms');
  } finally {
    Date.now = originalNow;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s18-v01-mini-clock-rollback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s18-v01-mini-clock-rollback", async () => {
// MiniGame_SetElementFunc 0x67d40 installs GameFrame_HideNotify/ShowNotify
// 0x43158/0x43138, neither of which touches the ctx timer anchor or flag.
// Balance_drawTimer 0x66f30/0x66f58 subtracts its start from signed realtime.
test('S18-V01: active ctx countdown retains a backward hide/show correction', async () => {
  const e = timedHost({ start: 5000, head: 10000 });
  e.frame();
  assert.equal(e.state.timer.startMs, 5000);
  e.h.onHide();
  e.now = 9000;
  e.h.onShow();
  // Native P2L9-NAT-01 (classes.dex @0x3cfac -> GameFrame_ShowNotify @0x43138): runs in first resumed host frame:
  await e.h.sandbox.rop2FrameOwnerOnce(9000);
  assert.equal(e.h.getMini().clockMs, 9000, 'signed hidden wall interval reaches the ctx clock');
  const arm = e.h.sandbox.rop2FrameLastSample;
  e.now = e.h.sandbox.rop2FrameDue;
  assert.equal(e.now, 9010);
  e.frame(e.now - arm);
  assert.equal(e.state.frameOps.find(op => 'secs' in op).secs, 5, '5990 ms remain at the first admitted callback');
  assert.equal(e.state.timer.startMs, 5000);
  assert.equal(e.state.timer.paused, false);
  assert.equal(e.state.popup, 'play');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s19-03-netmanage-pen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s19-03-netmanage-pen", async () => {
/** Pack 2 S19-03 (round 3, reproduce-original):
 *  Unpainted Options re-entry loses the previously rendered gray HF pen.
 *
 *  Native libroomofprey2.arm32:
 *   - OptMenu_Render @0x49110: unselected row path loads literal 0x004c4c4c
 *     at @0x495a4 and calls HF_SetColor @0x49250 (0x52c50); row 7 is unselected
 *     when row 0 is selected, leaving _fontColor @0xa18ac = RGB565 0x4a69 (19049).
 *   - GameMenu_LeftRight @0x47784: '1' and '3' switch Options -> MiniMap -> Options
 *     without an intervening render or HF_SetColor call.
 *   - OptMenu_OnMsgOpen @0x46d60: reinitializes selection to 0 but retains _fontColor.
 *   - NetMenu_drawBox @0x6abb8: calls HF_DrawTextAnchorH2 @0x6ac4c (0x55188)
 *     without calling HF_SetColor, inheriting whatever _fontColor was in effect.
 *   - MC_grpGetPixelFromRGB @0x77eb8..0x77ec8: converts RGB to 16-bit 565 pixel.
 *
 *  Three key reachable cases:
 *   (1) Audit case: cold Options entry from overview, UP (row 0 -> row 7) and OK
 *       before any Options render: data-management body retains WHITE pen (0xffff).
 *   (2) Reviewer case 1: Options row 0 renders (leaving gray 0x4a69), then '1' -> '3'
 *       -> UP -> OK without a scheduled render in between: NetMenu state 4 draws
 *       with that GRAY pen (0x4a69).
 *   (3) Reviewer case 2: Options row 7 renders, '1' (MiniMap renders on floor 1, leaving
 *       #374430, 0x3226), then '3' -> UP -> OK without a scheduled render: NetMenu state 4
 *       draws with that MiniMap floor-label pen (#374430, 0x3226).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

function rgbTo565(hexColor) {
  const rgb = Number.parseInt(hexColor.replace(/^#/, ''), 16);
  return (((rgb >>> 16) >>> 3) << 11) | ((((rgb >>> 8) & 255) >>> 2) << 5) | ((rgb & 255) >>> 3);
}

test('S19-03 native words: OptMenu_Render unselected literal 0x4c4c4c, MiniMap_Render floor label 0x374430, HF_SetColor calls, and NetMenu_drawBox uncoloured draw', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // OptMenu_Render unselected row literal 0x004c4c4c @0x495a4
  assert.equal(bin.readUInt32LE(0x495a4), 0x004c4c4c, 'OptMenu unselected colour literal @0x495a4 == 0x004c4c4c');
  // OptMenu_Render calls HF_SetColor @0x49250
  assert.equal(branchTarget(bin, 0x49250), 0x52c50, 'bl HF_SetColor @0x49250');
  // MiniMap_Render builds floor-label RGB 0x374430 @0x496d0..0x496d4
  assert.equal(bin.readUInt32LE(0x496d0), 0xe3a039dd, 'mov r3, #0x374000 @0x496d0');
  assert.equal(bin.readUInt32LE(0x496d4), 0xe2833e43, 'add r3, r3, #0x430 @0x496d4');
  // MiniMap_Render calls HF_SetColor @0x49788
  assert.equal(branchTarget(bin, 0x49788), 0x52c50, 'bl HF_SetColor @0x49788');
  // NetMenu_drawBox calls HF_DrawTextAnchorH2 @0x6ac4c without HF_SetColor
  assert.equal(branchTarget(bin, 0x6ac4c), 0x55188, 'bl HF_DrawTextAnchorH2 @0x6ac4c');
  // OptMenu row 7 OK calls NetMenu_OnStateMsgOpen(1, 4) @0x47a4c
  assert.equal(branchTarget(bin, 0x47a4c), 0x6c934, 'bl NetMenu_OnStateMsgOpen @0x47a4c');
  // GameFrame_drawUIBack kind 3 checks GameData_getCurUserIsHero @0x444d0 and calls HF_SetColor only on non-hero badge @0x44500
  assert.equal(branchTarget(bin, 0x444d0), 0x40054, 'bl GameData_getCurUserIsHero @0x444d0');
  assert.equal(branchTarget(bin, 0x44500), 0x52c50, 'bl HF_SetColor @0x44500 (non-hero badge only)');
});

test('S19-03 audit case: cold in-game Options entry UP+OK before first render preserves inherited white pen', () => {
  // Cold entry from overview: previous owner left white pen (0xffff / #ffffff)
  const sharedPen = { color: '#ffffff' };
  const menu = createRoP2NativeMenu({
    getContent: () => content,
    hfPen: sharedPen,
    getActivePen: () => sharedPen.color,
  });
  menu.syncExternal({ inGame: true });
  menu.open(4); // Options tab
  // Immediate UP and OK before any scheduled render runs
  menu.key('up');
  menu.key('OK');

  const snap = menu.snapshot();
  assert.ok(snap.netmanage, 'NetMenu data-management opened');
  assert.equal(snap.netmanage.fontColor ?? '#ffffff', '#ffffff', 'NetMenu state 4 inherits white pen on cold unpainted entry');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#ffffff', 'data management body label emitted in white (#ffffff)');
  assert.equal(rgbTo565(label.color), 0xffff, 'emitted pixel is RGB565 0xffff');
});

test('S19-03 reviewer case: Options row 0 render leaves gray pen, unpainted 1 -> 3 -> UP -> OK preserves gray', () => withStrictOriginalRoP2(() => {
  // Options row 0 paints, leaving _fontColor = RGB565 0x4a69 (#4c4c4c)
  const sharedPen = { color: '#ffffff' };
  const menu = createRoP2NativeMenu({
    getContent: () => content,
    hfPen: sharedPen,
    getActivePen: () => sharedPen.color,
  });
  menu.syncExternal({ inGame: true });
  menu.open(4);

  // Scheduled render at row 0: leaves gray pen from unselected row 7
  menu.beginRender({ scheduled: true });
  const draw0 = describeRoP2MenuDraw(menu.snapshot(), { inventory: [] }, content);
  assert.ok(draw0.draws.length > 0);
  assert.equal(sharedPen.color, '#4c4c4c', 'Options render at row 0 updates global pen to #4c4c4c');

  // Key dispatch: '1' (MiniMap) -> '3' (Options) -> 'up' (row 7) -> 'OK' without an intervening render
  for (const k of ['1', '3', 'up', 'OK']) menu.key(k);

  const snap = menu.snapshot();
  assert.ok(snap.netmanage, 'NetMenu data-management opened');
  assert.equal(snap.netmanage.fontColor, '#4c4c4c', 'NetMenu state 4 inherits gray pen after unpainted 1->3 re-entry');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#4c4c4c', 'data management body label emitted in gray (#4c4c4c)');
  assert.equal(rgbTo565(label.color), 0x4a69, 'emitted pixel is RGB565 0x4a69 (19049)');
}));

test('S19-03 reviewer case 2: Options row 7 render, MiniMap floor 1 render leaves #374430, unpainted 3 -> UP -> OK preserves #374430', () => withStrictOriginalRoP2(() => {
  // MiniMap_Render @0x496d0..0x497c8 calls HF_SetColor @0x49788 for floor labels.
  // On floor 1 the last label leaves _fontColor = RGB565 0x3226 (#374430).
  const sharedPen = { color: '#ffffff' };
  const menu = createRoP2NativeMenu({
    getContent: () => content,
    hfPen: sharedPen,
    getActivePen: () => sharedPen.color,
  });
  menu.syncExternal({ inGame: true });
  menu.open(4);
  menu.key('up'); // row 7
  menu.beginRender({ scheduled: true });
  assert.equal(sharedPen.color, '#ffffff', 'Options row 7 render updates global pen to white');

  // Switch to MiniMap tab ('1') and let MiniMap render floor 1
  menu.key('1');
  const mapOps = describeRoP2MenuDraw(menu.snapshot(), { inventory: [], mapId: 0 }, content);
  const lastMapText = mapOps.draws.filter((op) => op.kind === 'text').at(-1);
  assert.ok(lastMapText, 'found MiniMap text draw');
  assert.equal(lastMapText.color, '#374430', 'MiniMap floor 1 last label color is #374430');
  sharedPen.color = lastMapText.color;

  // Unpainted 3 -> up -> OK
  for (const k of ['3', 'up', 'OK']) menu.key(k);

  const snap = menu.snapshot();
  assert.ok(snap.netmanage, 'NetMenu data-management opened');
  assert.equal(snap.netmanage.fontColor, '#374430', 'NetMenu state 4 inherits MiniMap floor 1 pen (#374430)');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#374430', 'data management body label emitted in #374430');
  assert.equal(rgbTo565(label.color), 0x3226, 'emitted pixel is RGB565 0x3226 (12838)');
}));

test('S19-03 control cases: row 7 scheduled render leaves white pen; cold gray inherits gray', () => withStrictOriginalRoP2(() => {
  // Case A: Options row 7 rendered with selection -> pen is white
  {
    const sharedPen = { color: '#4c4c4c' };
    const menu = createRoP2NativeMenu({
      getContent: () => content,
      hfPen: sharedPen,
      getActivePen: () => sharedPen.color,
    });
    menu.syncExternal({ inGame: true });
    menu.open(4);
    menu.key('up'); // row 7
    menu.beginRender({ scheduled: true }); // row 7 paints selected in white
    assert.equal(sharedPen.color, '#ffffff', 'Options render at row 7 updates global pen to white');
    // Tab out and back without paint: retains white
    for (const k of ['1', '3', 'up', 'OK']) menu.key(k);
    const snap = menu.snapshot();
    assert.equal(snap.netmanage.fontColor ?? '#ffffff', '#ffffff', 'NetMenu state 4 inherits white after row 7 paint');
  }

  // Case B: Previous owner left gray pen (#4c4c4c), cold unpainted entry retains gray
  {
    const sharedPen = { color: '#4c4c4c' };
    const menu = createRoP2NativeMenu({
      getContent: () => content,
      hfPen: sharedPen,
      getActivePen: () => sharedPen.color,
    });
    menu.syncExternal({ inGame: true });
    menu.open(4);
    menu.key('up');
    menu.key('OK');
    const snap = menu.snapshot();
    assert.equal(snap.netmanage.fontColor, '#4c4c4c', 'cold entry inherits previous owner gray pen');
  }
}));

test('S19-03 production host route: cold Options UP+OK draws white, row 0 render then 1->3->UP->OK draws grey, row 7 render + MiniMap paint then 3->UP->OK draws #374430', { timeout: 120000 }, () => withStrictOriginalRoP2(async () => {
  const host = await bootS08Host({ stepMs: 50 });
  const { dataset: d, key, pump } = host;

  // Boot to title -> New Game -> skip prologue to idle room
  await host.toTitleMenu();
  await host.openStartMenu();
  await pump(2);
  key('Enter');
  await pump(2);
  key('#');
  for (let i = 0; i < 1600 && d().rop2State !== 'idle'; i += 1) {
    if (['wait:dialogue', 'wait:select', 'wait:popup'].includes(d().rop2State)) key('Enter');
    await pump(2);
  }
  assert.equal(d().rop2State, 'idle');

  // Case 1 (audit cold-white): open notebook, fast Left->Left->Enter->Up->Enter before Options renders
  key('Escape');
  await pump(1);
  key('ArrowLeft');
  await pump(1);
  key('ArrowLeft');
  await pump(1);
  // Enter Options, move up to row 7, and press OK before the next scheduled frame renders Options
  key('Enter');
  key('ArrowUp');
  key('Enter');

  const ctx = host.canvas.getContext('2d');
  let fills = new Set();
  const orig = ctx.fillRect;
  ctx.fillRect = function recordFills(x, y, w, h) {
    if (w === 1 && h === 1 && y >= 190 && y <= 210) fills.add(String(this.fillStyle));
    return orig.apply(this, arguments);
  };

  try {
    await pump(1);
  } finally {
    ctx.fillRect = orig;
  }

  const p1 = JSON.parse(d().rop2MenuPaint);
  assert.equal(p1.tabKey, 'opt');
  assert.equal(p1.pen, '#ffffff', 'production host cold entry NetMenu state 4 renders in white (#ffffff)');
  assert.ok(fills.has('#ffffff'), 'cold entry glyph pixels are rendered in white (#ffffff)');

  // Case 2 (reviewer reenter-after-gray): CLR back to Options, let row 0 render (gray), then 1->3->up->enter
  key('Escape'); // NetMenu state 4 cancel back to Options row 7
  await pump(1);
  for (let i = 0; i < 7; i += 1) key('ArrowUp'); // move cursor to row 0
  await pump(1); // row 0 renders and updates global pen to #4c4c4c
  assert.equal(JSON.parse(d().rop2MenuPaint).pen, '#4c4c4c', 'Options row 0 render leaves gray pen');

  // Fast key sequence without scheduled render: 1 (MiniMap) -> 3 (Options) -> Up (row 7) -> Enter (NetMenu)
  key('1');
  key('3');
  key('ArrowUp');
  key('Enter');

  fills = new Set();
  ctx.fillRect = function recordFills2(x, y, w, h) {
    if (w === 1 && h === 1 && y >= 190 && y <= 210) fills.add(String(this.fillStyle));
    return orig.apply(this, arguments);
  };

  try {
    await pump(1);
  } finally {
    ctx.fillRect = orig;
  }

  const p2 = JSON.parse(d().rop2MenuPaint);
  assert.equal(p2.tabKey, 'opt');
  assert.equal(p2.pen, '#4c4c4c', 'production host unpainted 1->3 re-entry NetMenu state 4 retains gray pen (#4c4c4c)');
  assert.ok(fills.has(rop2GlyphInk('#4c4c4c')), 're-entry glyph pixels are rendered in quantized #4c4c4c');

  // Case 3 (reviewer reenter-after-minimap): cancel back to Options row 7, let row 7 render, switch to MiniMap, let MiniMap paint floor 1 (#374430), then 3->up->enter without scheduled render
  key('Escape'); // NetMenu state 4 cancel back to Options row 7
  await pump(1); // row 7 renders white
  assert.equal(JSON.parse(d().rop2MenuPaint).pen, '#ffffff', 'Options row 7 render leaves white pen');

  key('1');
  await pump(1); // MiniMap paints floor 1, leaves #374430
  assert.equal(JSON.parse(d().rop2MenuPaint).pen, '#374430', 'MiniMap floor 1 render leaves #374430');

  // Fast key sequence without scheduled render: 3 (Options) -> Up (row 7) -> Enter (NetMenu)
  key('3');
  key('ArrowUp');
  key('Enter');

  fills = new Set();
  ctx.fillRect = function recordFills3(x, y, w, h) {
    if (w === 1 && h === 1 && y >= 190 && y <= 210) fills.add(String(this.fillStyle));
    return orig.apply(this, arguments);
  };

  try {
    await pump(1);
  } finally {
    ctx.fillRect = orig;
  }

  const p3 = JSON.parse(d().rop2MenuPaint);
  assert.equal(p3.tabKey, 'opt');
  assert.equal(p3.pen, '#374430', 'production host row 7 -> painted MiniMap -> unpainted Options re-entry NetMenu state 4 retains MiniMap pen (#374430)');
  assert.equal(rgbTo565(p3.pen), 0x3226, 'NetMenu state 4 draws with RGB565 0x3226');
  assert.ok(fills.has(rop2GlyphInk('#374430')), 're-entry glyph pixels are rendered in quantized #374430');

  // Case 4 (P2L6g-REV-03): Options row 0 render (leaves gray), close notebook to idle room (hero actor, no title), reopen Options and take unrendered 1->3->up->enter: NetMenu retains gray pen
  key('Escape');
  await pump(1);
  for (let i = 0; i < 7; i += 1) key('ArrowUp');
  await pump(1);
  assert.equal(JSON.parse(d().rop2MenuPaint).pen, '#4c4c4c', 'Options row 0 render leaves gray pen');

  // Close notebook back to idle room
  key('Escape');
  await pump(1);
  key('Escape');
  await pump(3);
  assert.equal(d().rop2Menu, 'closed');

  // Idle room frame without non-hero badge or room title preserves the global HF pen
  key('Escape');
  await pump(1);
  key('ArrowLeft');
  await pump(1);
  key('ArrowLeft');
  await pump(1);

  // Fast unrendered tab switch 1->3, UP to row 7, OK to NetMenu
  key('Enter');
  key('1');
  key('3');
  key('ArrowUp');
  key('Enter');
  await pump(1);

  const p4 = JSON.parse(d().rop2MenuPaint);
  assert.equal(p4.tabKey, 'opt');
  assert.equal(p4.pen, '#4c4c4c', 'idle room without text draw preserves inherited grey pen (#4c4c4c)');
  assert.equal(rgbTo565(p4.pen), 0x4a69, 'NetMenu state 4 draws with RGB565 0x4a69');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s19-dsc-fade.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s19-dsc-fade", async () => {
      const APP_SRC = __imp_0_APP_SRC;
/**
 * S19-01 regression: dialogue DSC-sheet / name-tag fade-in (+0xbe) decays once
 * per native EventMgr_Render frame, never on extra transition or input repaints.
 *
 * Native rules (libroomofprey2.arm32):
 * - EventMgr_setTextBoxWithFace @0x3e0a8 (empty slot A arm @0x3e1e0):
 *     0x3e1f0 mov r3, #2
 *     0x3e1f8 strb r3, [r5, #0xbe]   ; only writer setting _eventManager+0xbe = 2
 * - EventMgr_drawTextFrame @0x3c830 (called only from EventMgr_drawText @0x3cc6c,
 *   which EventMgr_Render @0x3fb08 invokes once per 50 ms frame at @0x3fdf4/@0x3fe00):
 *     0x3c858 ldrb r3, [sl, #0xbe]
 *     0x3c9d4..0x3c9e4 arg = (int8_t)(20 * r3) -> EventMgr_drawDscBox @0x39c18
 *       (0x39c48..0x39c64: sheet alpha = 60 - min(arg, 60) -> 20% -> 40% -> 60%)
 *     0x3ca28 -> EventMgr_drawNameBox @0x3b674
 *       (0x3b688..0x3b6cc: tag alpha = 80 - min(arg, 80) -> 40% -> 60% -> 80%)
 *     0x3c9ac..0x3c9c0 epilogue: ldrb/lsl/cmp/subgt/strbgt decrements +0xbe by 1
 *       once at the end of EventMgr_drawTextFrame.
 * - EventMgr_keyPressedInTextBox @0x3d1f8 / EventMgr_KeyPressed @0x3d29c:
 *     mutates cursor/page/pause/initTextBox state only; never renders and never
 *     touches _eventManager+0xbe.
 */



const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'sprites.json'));

function lerpWhite565(rgb24, pct) {
  const a = Math.trunc((pct * 255) / 100);
  const inv = 255 - a;
  const sr = (rgb24 >>> 16) & 0xff;
  const sg = (rgb24 >>> 8) & 0xff;
  const sb = rgb24 & 0xff;
  const r5 = (inv * 0xf8 + a * sr) >> 11;
  const g6 = (inv * 0xfc + a * sg) >> 10;
  const b5 = (inv * 0xf8 + a * sb) >> 11;
  return [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (b5 << 3) | (b5 >> 2)];
}

function makeRenderer() {
  const base = new URL('../public/assets2/', __TESTS_URL);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((img) => [img.src, { width: img.width, height: img.height }]));
  const puts = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillRect() {},
    drawImage() {},
    fillText() {},
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) };
    },
    putImageData(d, x, y) {
      puts.push({ x, y, w: d.width, h: d.height, rgb: [d.data[0], d.data[1], d.data[2]], data: d.data });
    },
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson, puts };
}

function createDialogueHost(boot, canvas, latch) {
  const code = `
let rop2SessionTickedThisSlice = false;
let rop2GameStarted = true;
let rop2SoftkeyStarted = true;
let rop2OptOverlay = false;
let rop2MenuKeyConsumed = false;
let rop2Mini = null;
let currentSliceMs = 50;
let rop2RouteBusy = false;
let rop2ScenePaintInFlight = false;
let rop2FirstDrawPending = false;
let rop2WorldOkDue = false;
let rop2CollSaveStep = 0;
let rop2WorldNav = null;
let rop2PrevWait = null;
let rop2RepaintChain = Promise.resolve();
let rop2DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
let rop2CollectionHub = { status: () => ({ mounted: false }), tick: () => {} };
const document = { getElementById: () => null };

function getRoP2FrameSliceMs() { return currentSliceMs; }
function installRoP2DefaultFrameRate() { return currentSliceMs; }
function rop2InputLive() { return true; }
function isEditableKeyTarget() { return false; }
function rop2WorldSaveModalInput() { return false; }
function rop2QmClosedTapFrameHead() {}
function drainRoP2Audio() {}
function rop2PublishWaitState(snap) { canvas.dataset.rop2State = String(snap?.wait ?? 'idle'); }
function rop2PollRoomTimerAfterInput() { return false; }
function rop2SaveTouchFrameHead() {}
function rop2PreGameTouchFrameHead() {}
let rop2MenuTouchBusy = false;
async function rop2MenuTouchFrame() {}
function rop2AccrueInheritedMenuPlaytime() {}
function rop2StepMainFrameWord() { try { rop2VmFn('stepMainFrame').call(rop2.session); } catch {} }
function rop2ResetWorldNav() {}
function rop2RunWorldOkDone() {}
function rop2QuickMenuTap() { return false; }
function rop2QmPublish() {}
function hitTestRoP2IdleBottom() { return null; }
function worldInputEnabledRoP2() { return false; }
function rop2WorldCameraState() { return null; }
function rop2PublishWorldGate() {}
function rop2WorldNavStale() { return false; }
function rop2GameFrameKeyProcFrame() {}
function rop2ReplayLatchedWorldOk() {}
function rop2DrawBackStep() {}
function rop2FinishWorldDispatchJournal() {}
function rop2WorldSaveAdvance() {}
function rop2CollectionSaveAdvance() {}
function rop2ConsumeMenuHandoff() {}
function publishRoP2BandAudit() {}
function paintRoP2Overlays() {}
function rop2Status() {}
function syncRoP2DialoguePaging(snap) {
  const key = snap?.dialogue?.rawText ?? null;
  if (rop2DialoguePaging.key !== key) rop2DialoguePaging = { key, pageIndex: 0, pageCount: 1, hasMore: false };
  return rop2DialoguePaging;
}
function isPointInRoP2Zone(zone, x, y) {
  if (!zone) return false;
  return x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
}
function clampTouchToFrame(x, y) {
  return { x: Math.max(0, Math.min(239, Math.round(x))), y: Math.max(0, Math.min(399, Math.round(y))) };
}
function rop2NativeActionForEvent(event) {
  if (event.key === '#') return '#';
  if (event.key === 'Enter') return 'OK';
  return null;
}
function rop2VmFn(name) {
  const fn = rop2.session?.[name];
  if (typeof fn !== 'function') throw new Error('missing ' + name);
  return fn;
}

const rop2Session = {
  ${extractSeamMethods(APP_SRC)}
  gameoverId() { return null; },
  gameoverPlayFrame() {},
  gameoverChapterFrame() {},
  creditsPlayFrame() {},
  creditsChapterFrame() {},
};

${extractFunction(APP_SRC, 'rop2RepaintAfterTap')}
${extractFunction(APP_SRC, 'rop2AdvanceDialogueTap')}
${extractFunction(APP_SRC, 'rop2RepaintNow')}
${extractFunction(APP_SRC, 'syncRoP2SurfaceTransitions')}
${extractFunction(APP_SRC, 'ensureRoP2GameOverMount')}
${extractFunction(APP_SRC, 'ensureRoP2CreditsMount')}
${extractFunction(APP_SRC, 'rop2GameFrameOwnsKeys')}
${extractFunction(APP_SRC, 'rop2EventOwnsTouch')}
${extractFunction(APP_SRC, 'rop2EventTouchFrame')}
${extractFunction(APP_SRC, 'rop2EventTouchFrameHead')}
${extractFunction(APP_SRC, 'routeRoP2LogicalTap')}
${extractFunction(APP_SRC, 'rop2MovieSkipArm')}
${extractFunction(APP_SRC, 'rop2GameSlice')}
const onKeydown = ${extractRoP2KeydownListener(APP_SRC)};

return {
  rop2GameSlice,
  routeRoP2LogicalTap,
  onKeydown,
  flushRepaints: () => rop2RepaintChain,
};
`;

  const rop2Host = {
    audio: { handle() {}, noteGesture() {} },
    title: { tick() {}, status: () => ({ mounted: false }), handleKey: () => null },
    select: { tick() {}, invalidate() {}, handleKey: () => null },
    acquisition: { tick() {}, handleKey: () => null },
    gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, handleKey: () => null },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, handleKey: () => null },
  };

  return new Function(
    'rop2', 'canvas', 'rop2KeyLatch', 'rop2Host', 'rop2Hud',
    'rop2Menu', 'rop2Qm', 'rop2WorldSaveStep', 'rop2SkyIgnoresHash', 'gate', 'token',
    'rop2NativeKeyForBrowserKey', 'rop2KeyIntent',
    'rop2SetTouchPoint', 'rop2TakeTouchPoint',
    code,
  )(
    boot, canvas, latch, rop2Host, ROP2_HUD_DESCRIPTOR,
    { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent,
    rop2SetTouchPoint, rop2TakeTouchPoint,
  );
}

async function driveToFirstFaceDialogue(mode) {
  const { renderer, fetchJson, puts } = makeRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const paints = [];
  let phase = 'opening';
  const origPaint = boot.paintDialogue.bind(boot);
  boot.paintDialogue = (rawText, opts) => {
    puts.length = 0;
    const res = origPaint(rawText, opts);
    if (boot.session.dialogue?.profileId === 102) {
      const samplePutRgb = (p, dx, dy) => {
        if (!p?.data) return null;
        const i = (dy * p.w + dx) * 4;
        return [p.data[i], p.data[i + 1], p.data[i + 2]];
      };
      const sheetPut = puts.find((p) => p.x === 0 && p.y === 326 && p.w === 240 && p.h === 74);
      const namePut = puts.find((p) => p.x === 183 && p.y === 310 && p.w === 57 && p.h === 16);
      paints.push({
        phase,
        dsc: res.dsc,
        sheetAlpha: 60 - Math.min(20 * Math.max(0, res.dsc), 60),
        nameAlpha: res.nameBox?.alphaPct ?? null,
        sheetRgb: samplePutRgb(sheetPut, 1, 3),
        nameRgb: samplePutRgb(namePut, 0, 5),
        revealed: res.revealed,
      });
    }
    return res;
  };

  const canvas = { width: 240, height: 400, dataset: {} };
  const latch = createRoP2KeyLatch();
  const host = createDialogueHost(boot, canvas, latch);

  boot.enterScene(0);
  for (let guard = 0; guard < 2000 && boot.session.dialogue?.profileId !== 102; guard += 1) {
    phase = 'slice-0';
    host.rop2GameSlice(50);
    await host.flushRepaints();
    for (let w = 0; w < 5 && boot.dialogueInputBlocked?.(); w += 1) {
      await new Promise((r) => setTimeout(r, 0));
    }
    if (boot.session.wait === 'dialogue' && boot.session.dialogue && boot.session.dialogue.profileId !== 102) {
      phase = 'opening-ok';
      for (let k = 0; k < 4 && boot.session.wait === 'dialogue' && boot.session.dialogue && boot.session.dialogue.profileId !== 102; k += 1) {
        host.onKeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
        await host.flushRepaints();
      }
    }
  }

  assert.equal(boot.session.dialogue?.opcode, 39);
  assert.equal(boot.session.dialogue?.profileId, 102);
  assert.ok(boot.session.dialogue?.rawText.startsWith('전화도 지갑도 없어졌어..'));

  if (mode === 'key') {
    phase = 'after-slice-0-key';
    host.onKeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
    await host.flushRepaints();
  } else if (mode === 'tap') {
    await host.routeRoP2LogicalTap(120, 350);
  }

  for (let s = 1; s <= 3; s += 1) {
    phase = `slice-${s}`;
    host.rop2GameSlice(50);
    await host.flushRepaints();
    await new Promise((r) => setTimeout(r, 0));
    await host.flushRepaints();
  }

  return paints;
}

test('S19-01 native instruction pins: +0xbe := 2 in setTextBoxWithFace and per-frame decay in drawTextFrame', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const word = (addr) => BIN.readUInt32LE(addr);
  assert.equal(word(0x3e1f0), 0xe3a03002, 'EventMgr_setTextBoxWithFace @0x3e1f0: mov r3, #2');
  assert.equal(word(0x3e1f8), 0xe5c530be, 'EventMgr_setTextBoxWithFace @0x3e1f8: strb r3, [r5, #0xbe]');
  assert.equal(word(0x3c9cc), 0xe3a06014, 'EventMgr_drawTextFrame @0x3c9cc: mov r6, #0x14');
  assert.equal(word(0x3c9d0), 0xe0060693, 'EventMgr_drawTextFrame @0x3c9d0: mul r6, r3, r6 (20 * +0xbe)');
  assert.equal(word(0x3c9d8), 0xe1a06c06, 'EventMgr_drawTextFrame @0x3c9d8: lsl r6, r6, #0x18');
  assert.equal(word(0x3c9dc), 0xe1a06c46, 'EventMgr_drawTextFrame @0x3c9dc: asr r6, r6, #0x18 (int8_t)');
  assert.equal(word(0x3c9e4), 0xebfff48b, 'EventMgr_drawTextFrame @0x3c9e4: bl EventMgr_drawDscBox');
  assert.equal(word(0x3ca28), 0xebfffb11, 'EventMgr_drawTextFrame @0x3ca28: bl EventMgr_drawNameBox');
  assert.equal(word(0x3c9bc), 0xc2422001, 'EventMgr_drawTextFrame @0x3c9bc: subgt r2, r2, #1');
  assert.equal(word(0x3c9c0), 0xc5c320be, 'EventMgr_drawTextFrame @0x3c9c0: strbgt r2, [r3, #0xbe]');
  assert.equal(word(0x3fdf4), 0xebfff363, 'EventMgr_Render @0x3fdf4: bl EventMgr_drawText');
  assert.equal(word(0x3fe00), 0xebfff360, 'EventMgr_Render @0x3fe00: bl EventMgr_drawText (op38 arm)');
});

test('S19-01: SCR_M_00 first face dialogue fades DSC sheet 20%->40%->60% and name tag 40%->60%->80% over 3 frames without input', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const paints = await driveToFirstFaceDialogue('nokey');
  const slice0 = paints.filter((p) => p.phase === 'slice-0');
  // S03-01 (ea17f51b6): rop2.sliceRepainted suppresses the follow-up
  // syncRoP2SurfaceTransitions repaint when advanceRoomTick already queued
  // rop2RepaintAfterTap, matching native EventMgr_Render's single draw per slice.
  assert.equal(slice0.length, 1, 'creation slice repaints once (rop2.sliceRepainted skips duplicate transition repaint)');
  assert.deepEqual(
    [slice0[0].dsc, slice0[0].sheetAlpha, slice0[0].nameAlpha, slice0[0].sheetRgb, slice0[0].nameRgb],
    [2, 20, 40, lerpWhite565(0x080808, 20), lerpWhite565(0x5e5f5c, 40)],
    'creation slice 0 draws pre-decrement +0xbe = 2 (20% sheet, 40% name tag)',
  );
  const slice1 = paints.filter((p) => p.phase === 'slice-1');
  assert.equal(slice1.length, 1);
  assert.deepEqual(
    [slice1[0].dsc, slice1[0].sheetAlpha, slice1[0].nameAlpha, slice1[0].sheetRgb, slice1[0].nameRgb],
    [1, 40, 60, lerpWhite565(0x080808, 40), lerpWhite565(0x5e5f5c, 60)],
    'slice 1 draws +0xbe = 1 (40% sheet, 60% name tag)',
  );
  const slice2 = paints.filter((p) => p.phase === 'slice-2');
  assert.equal(slice2.length, 1);
  assert.deepEqual(
    [slice2[0].dsc, slice2[0].sheetAlpha, slice2[0].nameAlpha, slice2[0].sheetRgb, slice2[0].nameRgb],
    [0, 60, 80, lerpWhite565(0x080808, 60), lerpWhite565(0x5e5f5c, 80)],
    'slice 2 draws +0xbe = 0 (60% sheet, 80% name tag)',
  );
  const slice3 = paints.filter((p) => p.phase === 'slice-3');
  assert.equal(slice3[0].dsc, 0);
});

test('S19-01: keyboard OK and canvas tap repaints do not consume +0xbe between EventMgr_Render frames', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const keyPaints = await driveToFirstFaceDialogue('key');
  const keyRepaint = keyPaints.find((p) => p.phase === 'after-slice-0-key');
  assert.ok(keyRepaint, 'keyboard OK dispatches rop2RepaintAfterTap');
  assert.equal(keyRepaint.revealed, 14, 'OK reveals glyphs up to the pause marker');
  assert.deepEqual(
    [keyRepaint.dsc, keyRepaint.sheetAlpha, keyRepaint.nameAlpha],
    [2, 20, 40],
    'keyboard OK repaint between frames 0 and 1 keeps frame 0 +0xbe = 2',
  );
  assert.deepEqual(
    keyPaints.filter((p) => p.phase === 'slice-1').map((p) => [p.dsc, p.sheetAlpha, p.nameAlpha]),
    [[1, 40, 60]],
    'frame 1 after OK still draws +0xbe = 1',
  );
  assert.deepEqual(
    keyPaints.filter((p) => p.phase === 'slice-2').map((p) => [p.dsc, p.sheetAlpha, p.nameAlpha]),
    [[0, 60, 80]],
    'frame 2 after OK reaches +0xbe = 0',
  );

  const tapPaints = await driveToFirstFaceDialogue('tap');
  const tapSlice1 = tapPaints.filter((p) => p.phase === 'slice-1');
  assert.equal(tapSlice1.length, 2, 'frame-head touch repaint and frame 1 repaint both run on slice 1');
  for (const p of tapSlice1) {
    assert.deepEqual(
      [p.dsc, p.sheetAlpha, p.nameAlpha, p.revealed],
      [1, 40, 60, 14],
      'both repaints on slice 1 draw +0xbe = 1 without double-consuming the fade',
    );
  }
  assert.deepEqual(
    tapPaints.filter((p) => p.phase === 'slice-2').map((p) => [p.dsc, p.sheetAlpha, p.nameAlpha]),
    [[0, 60, 80]],
    'frame 2 after tap reaches +0xbe = 0',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s19-foot-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s19-foot-latch", async () => {
/** S19-13 — entering the foot cursor also clears the held-movement key latch.
 *
 *  Native Cursor_changeFootCursor @0x30108: after the saved-free/non-foot
 *  guard (@0x30124/@0x30134) and Cursor_setCursorMot(2,0,0) @0x3015c, it
 *  stores 0 into two GOT bytes: _iPlayMotCnt @0x9c462 (0x30178) and, only if
 *  it was nonzero, _isFastMotionSet @0x9c460 (0x3017c/0x30180). The latter is
 *  the latch Cursor_moveAndCheck @0x31c94 tests before it starts the held
 *  action 2 (@0x320f4 arms): a direction still held at the foot change must
 *  restart action 2 on the next frame, so the port clears the same latch when
 *  the REAL boot cursor setter performs the transition.
 *
 *  The visual and the latch are separate host objects, so the rule rides the
 *  production `setRoomCursor` refresh path (src/game/rop2/boot.js) and the
 *  app publisher passes the live latch. This test drives that setter with a
 *  real pack-2 boot over the shipped assets.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

test('S19-13: a refresh that enters the foot cursor clears rop2KeyLatch.fastMotion', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(1);
  settle(session);
  const sceneId = session.mapId;
  assert.equal(sceneId, 1, 'scene 1 is the room under test');
  const latch = createRoP2KeyLatch();

  boot.setRoomCursor({ sceneId, x: 125, y: 20, verb: 'init' });

  // Enter the down edge while the held-movement latch is armed (the state a
  // >500 ms hold leaves behind: Cursor_moveAndCheck set action 2/latch).
  latch.fastMotion = true;
  const foot = boot.setRoomCursor({
    sceneId, x: 125, y: 212, verb: 'refresh',
    refreshed: { edgeDir: ROP2_DIR.DOWN, hover: {} }, doors: [],
    keyLatch: latch,
  });
  assert.equal(foot.visual.type, 2, 'the down edge switches to the foot cursor');
  assert.equal(foot.visual.halfToggle, 0, '@0x30178 half-rate draw counter cleared');
  assert.equal(latch.fastMotion, false, '@0x3017c/@0x30180 fast-motion latch cleared');

  // Native no-op guard: already a foot cursor (type 2) returns at 0x30134
  // before either store, so an armed latch stays armed.
  latch.fastMotion = true;
  boot.setRoomCursor({
    sceneId, x: 125, y: 212, verb: 'refresh',
    refreshed: { edgeDir: ROP2_DIR.DOWN, hover: {} }, doors: [],
    keyLatch: latch,
  });
  assert.equal(latch.fastMotion, true, 'changeFootCursor is a no-op when already a foot cursor');

  // A refresh with no foot transition never touches the latch either.
  boot.setRoomCursor({ sceneId, x: 125, y: 200, verb: 'init' });
  latch.fastMotion = true;
  const plain = boot.setRoomCursor({
    sceneId, x: 125, y: 200, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: null } }, doors: [],
    keyLatch: latch,
  });
  assert.equal(plain.visual.type, 0, 'no edge keeps the examine cursor');
  assert.equal(latch.fastMotion, true, 'no transition, no clear');

  // checkObject's door-state foot change (@0x30bfc-0x30c08) calls the same
  // Cursor_changeFootCursor, so it clears the latch as well.
  boot.setRoomCursor({ sceneId, x: 125, y: 200, verb: 'init' });
  latch.fastMotion = true;
  const door = boot.setRoomCursor({
    sceneId, x: 125, y: 200, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0 } },
    doors: [{ state: 1 }],
    keyLatch: latch,
  });
  assert.equal(door.visual.type, 2, 'an open door switches to the foot cursor');
  assert.equal(latch.fastMotion, false, 'the door-state changeFootCursor clears the latch too');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
