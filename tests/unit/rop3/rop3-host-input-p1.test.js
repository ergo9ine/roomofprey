// Consolidated unit suite (12 source files): tests/unit/rop3/rop3-host-input-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3Boot } from '../../../src/packs/rop3/core/boot.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/core/scenario.js';
import { RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import * as W3 from '../../../src/packs/rop3/core/world.js';
import { createPaperMachine, describeRoP3SysLeaf } from '../../../src/packs/rop3/render/menu.js';
import * as GM from '../../../src/packs/rop3/render/menu.js';
import * as NB from '../../../src/packs/rop3/render/notebook.js';
import { ROP3_QM_TD_PAGES, rop3QmCount, rop3QmKey, rop3QmOpen, rop3QmSetState, rop3QmTap } from '../../../src/packs/rop3/render/quickmenu.js';
import { loadTouchLayouts } from '../../../src/packs/rop3/resources/touch-layout.js';
import { createRoP3HudAdapter } from '../../../src/packs/rop3/ui/index.js';
import { createRoP3SelectAdapter } from '../../../src/packs/rop3/ui/select.js';
import { exprSource, fnSource, hostContext, invoke, listenerSource, loadFunctions } from '../../helpers/host-input-source.js';
import { bootPack3 } from '../../helpers/rop3-boot-fixture.js';
import { createLivePump, installBootGameMenuPainter } from '../../helpers/rop3-s06-live-pump.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop3-s05-input-parity.test.js ---
await __suiteDescribe("rop3-s05-input-parity", async () => {
/** S05 round-1 fixes: world cursor and input (native ground truth only).
 *
 *  Every case drives the production owner named by the finding:
 *   - the real pack-3 VM (setters, frame process, map load, dialogue box),
 *   - the real host keydown listener / room-key leg / HUD seam extracted from
 *     src/app.js by tests/helpers/host-input-source.js (no logic copies).
 *
 *  Native addresses are re-derived from scratch/apk during the audit; the
 *  committed test cites the routines only.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const APP = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const LAYOUTS = loadTouchLayouts(readJson(path.join(A3, 'shell-records.json')));

/* ------------------------------- fixtures -------------------------------- */

function loadScenario() {
  return loadRoP3Scenario(readJson(path.join(A3, 'maps.json')));
}
function imageDims() {
  const manifest = readJson(path.join(A3, 'manifest.json'));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  const dims = new Map();
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  return dims;
}
function realMaps(scenario) {
  return [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
}
function newSession(maps, options = {}) {
  return new RoP3GameSession({ maps, sprites: [], imageDimensions: imageDims(), gamePack: ROP3_PACK, clearCount: 0, ...options });
}
function settle(s, limit = 6000) {
  for (let n = 0; n <= limit; n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') { if ((s.dialogue?.dwell ?? 0) > 0) s.tick(); else s.advanceDialogue(); continue; }
    if (s.wait === 'popup') {
      // A notice OK clears the descriptor; the EventMgr frame retires it.
      if (s.popup !== null) s.dismissPopup(); else s.tick();
      continue;
    }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'gameover' || s.wait === 'minigame') return;
    if (s.wait === null && s.funcQueue.length === 0) return;
    s.tick();
  }
  throw new Error(`settle stall (wait=${s.wait})`);
}
function idleScene(id) {
  const scenario = loadScenario();
  const s = newSession(realMaps(scenario));
  s.enterMap(id);
  settle(s);
  return s;
}

/* --------------------------- host source helpers -------------------------- */

/** Extract one method of the rop3Session object literal by brace matching. */
function rop3MethodSource(name) {
  const marker = `      ${name}(`;
  const start = APP.indexOf(marker);
  assert.ok(start >= 0, `app.js rop3Session.${name} found`);
  let depth = 0;
  let i = APP.indexOf('{', start);
  for (; i < APP.length; i += 1) {
    if (APP[i] === '{') depth += 1;
    else if (APP[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(depth === 0, `app.js rop3Session.${name} braces close`);
  return APP.slice(start, i + 1);
}

function optionalRop3MethodSource(name) {
  try { return rop3MethodSource(name); } catch { return null; }
}

function installRop3SessionMethods(context, methods) {
  context.rop3Session = {};
  for (const [name, source] of Object.entries(methods)) {
    vm.runInContext(`rop3Session.${name} = (${`({ ${source} }).${name}`});`, context);
  }
  return context.rop3Session;
}

/** A raw-key listener harness with the real app keydown closure. */
function keyHarness(snap, extra = {}) {
  const calls = [];
  const state = { acked: extra.popupAcked === true };
  const session = {
    wait: snap.wait ?? null,
    funcQueue: snap.queue ?? [],
    snapshot: () => ({ error: null, ...snap }),
    releaseCloseUp() { calls.push('releaseCloseUp'); },
    dismissPopup() { calls.push('dismissPopup'); return { error: null, ...snap }; },
    setSkipEvent(v) { calls.push(['setSkipEvent', v]); },
    world3KeyDown(key, now) { calls.push(['world3KeyDown', key, now]); return true; },
    _world3KeyProc() { calls.push('keyProc'); return true; },
    popupAckedThisFrame: () => state.acked,
    select: extra.select ?? null,
  };
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3: { session },
    rop3Shell: { menu: extra.menu ?? null, leaf: extra.leaf ?? null },
    rop3Mini: null,
    rop3Host: {
      audio: { noteGesture() {} },
      menu: { status: () => ({ popup: false }), handleKey: (k) => { calls.push(['menuKey', k]); return 'menu'; } },
      saves: { quickSavePopup: false, handleKey: () => null },
      gameover: { handleKey: (k) => { calls.push(['gameoverKey', k]); return 'gameover'; } },
      credits: { handleKey: (k) => { calls.push(['creditsKey', k]); return 'credits'; } },
      front: {}, title: {},
    },
    rop3Session: { hudKey: (k) => { calls.push(['hudKey', k]); }, hudKeyArm: (k) => { calls.push(['hudKeyArm', k]); } },
    rop3RoomKeyGateOpen: () => extra.gateOpen !== false,
    rop3RoomIdleKeySync: () => { calls.push('roomIdleKey'); return 'room'; },
    rop3RepaintAfterTap: async () => {},
    publishRoP3VmState() { calls.push('publish'); },
    rop3SkipTaps: 0,
    rop3DialoguePaging: {},
    ensureRoP3GameOverMount() {}, ensureRoP3CreditsMount() {},
    requestRoP3QuickSave: (effect) => { calls.push(['quickSave', effect]); },
    rop3QuickSaveAliasRefusal: () => null,
    isEditableKeyTarget: () => false,
    performance: { now: () => 1000 },
    canvas: { dataset: {} },
  });
  loadFunctions(context, ['rop3SkipEntryAllows']);
  loadFunctions(context, ['rop3WaitKeySync']);
  const source = listenerSource('keydown', 'rop3Host.audio.noteGesture');
  const key = (k) => {
    const event = { key: k, target: {}, preventDefault() {}, stopPropagation() {} };
    vm.runInContext(`(${source})`, context)(event);
    return event;
  };
  return { calls, key, session, context, isAcked: () => state.acked, setAcked: (v) => { state.acked = v; } };
}

function roomKeyContext({ gateOpen = true, latchAccepted = true, keyProc = true } = {}) {
  const calls = [];
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3WorldNav: { mapId: 0, cursor: { edgeDir: 100, eventId: -999, mot: 0 } },
    rop3: {
      session: {
        mapId: 0,
        wait: null,
        funcQueue: [],
        game: { titleBannerStep: -1 },
        world3KeyDown: (key, now) => { calls.push(['keyDown', key, now]); return latchAccepted; },
        ...(keyProc ? { _world3KeyProc: () => { calls.push('keyProc'); return true; } } : {}),
        world3: {},
      },
    },
    rop3Session: { hudKey: (k) => { calls.push(['hudKey', k]); }, hudKeyArm: (k) => { calls.push(['hudKeyArm', k]); } },
    rop3RoomKeyGateOpen: () => gateOpen,
    rop3WorldCameraState: () => 0,
    rop3PublishIdleNav: () => {},
    rop3ResetWorldNav: () => {},
    rop3PublishWorldGate: () => {},
    ROP3W: { rop3WorldView: () => ({ cursor: { edgeDir: 100, eventId: -999 } }) },
    ROP3_EDGE_NONE: 100,
    performance: { now: () => 1000 },
    canvas: { dataset: {} },
  });
  loadFunctions(context, ['rop3RoomIdleKeySync']);
  return { calls, run: (mapped) => vm.runInContext('rop3RoomIdleKeySync', context)(mapped), context };
}

function hudHarness({ gateOpen = true, latchAccepted = true } = {}) {
  const calls = [];
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    rop3: {
      session: {
        wait: null,
        funcQueue: [],
        world3KeyDown: (key, now) => { calls.push(['keyDown', key, now]); return latchAccepted; },
        _world3KeyProc: () => { calls.push('keyProc'); return true; },
      },
    },
    rop3RoomKeyGateOpen: () => gateOpen,
    rop3OpenLeaf: (...a) => { calls.push(['openLeaf', ...a]); return 'leaf'; },
    rop3CloseLeaf: (...a) => { calls.push(['closeLeaf', ...a]); },
    rop3NotebookKeyNative: (...a) => { calls.push(['notebook', ...a]); },
    rop3SituationKey: () => 'off',
    rop3IdleCursorReset: () => { calls.push('cursorReset'); return 'reset'; },
    rop3OpenGameMenu: () => { calls.push('openMenu'); },
    rop3FadeCloseGameMenu: () => { calls.push('closeMenu'); },
    rop3CloseGameMenu: () => { calls.push('closeGameMenu'); },
    rop3QmKeyNative: (...a) => { calls.push(['qmKey', ...a]); },
    rop3MenuEntryAllows: () => true,
    rop3Host: { menu: { status: () => null }, saves: {} },
    performance: { now: () => 1000 },
    canvas: { dataset: {} },
  });
  const methods = { hudKey: rop3MethodSource('hudKey') };
  const arm = optionalRop3MethodSource('hudKeyArm');
  if (arm) methods.hudKeyArm = arm;
  installRop3SessionMethods(context, methods);
  return { calls, context, hudKey: (k) => vm.runInContext('rop3Session.hudKey', context)(k) };
}

/** The real app `hudKey` method over the real pack-3 VM: the production HUD
 *  setter (keyboard latch or band coordinate) without the adapter shell. */
function realHudHarness(s) {
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    rop3: { session: s },
    rop3Session: { hudKeyArm: () => null },
    rop3RoomKeyGateOpen: () => true,
    rop3WorldNav: { mapId: s.mapId },
    rop3ResetWorldNav: () => {},
    rop3PublishIdleNav: () => {},
    performance: { now: () => 1000 },
    canvas: { dataset: {} },
  });
  installRop3SessionMethods(context, { hudKey: rop3MethodSource('hudKey') });
  return {
    context,
    hudKey: (k, point) => vm.runInContext('rop3Session.hudKey', context)(k, point),
  };
}

/** The live decoded td/T_D_IG bank through the VM's GameFrame_checkTouchPoint
 *  seam (the app installs the same hook in rop3ResetWorldNav). */
function installHudTouch(s) {
  s.world3Hooks = { ...(s.world3Hooks ?? {}), hudTouch: () => LAYOUTS['td/T_D_IG'] };
  return s;
}

/** Absolute centre of one td/T_D_IG page-0 act rectangle. */
function hudZonePoint(act) {
  const page = LAYOUTS['td/T_D_IG']?.pages?.[0];
  const z = page?.zones?.find((zn) => zn.act === act);
  assert.ok(z, `td/T_D_IG page 0 carries act ${act}`);
  return { x: Math.round((z.absX1 + z.absX2) / 2), y: Math.round((z.absY1 + z.absY2) / 2) };
}

/* ================================ items ================================== */

test('S05-01: OK releases a manual op53 close-up from the keyboard', () => {
  const h = keyHarness({ wait: 'closeUp', mapId: 1, skipping: false });
  h.key('Enter');
  assert.deepEqual(h.calls, ['releaseCloseUp'], 'EventMgr_KeyPressed @0x497dc clears [em+0x7c]');
});

test('S05-02: a room keydown only latches; exactly one KeyProc pass runs on the frame', () => {
  const host = roomKeyContext();
  host.run('right');
  assert.deepEqual(host.calls, [['keyDown', -4, 1000]], 'GameFrame_KeyPressed @0x50554 does not run KeyProc');
  // Real VM: the latch alone moves nothing; the next Process moves 6 px.
  const s = idleScene(1);
  const x0 = W3.rop3WorldView(s.world3).cursor.x;
  s.world3KeyDown(-4, 1000);
  assert.equal(W3.rop3WorldView(s.world3).cursor.x, x0, 'no movement outside GameFrame_Process');
  s.tick();
  assert.equal(W3.rop3WorldView(s.world3).cursor.x, x0 + 6, 'Cursor_moveAndCheck @0x36c3c on the frame');
});

test('S05-03: a direction held during the OK animation is latched, then moves when the gate opens', () => {
  const host = roomKeyContext({ gateOpen: false });
  host.run('right');
  assert.deepEqual(host.calls, [['keyDown', -4, 1000]], 'the host gate no longer discards the key before GameFrame_KeyPressed');
  const s = idleScene(1);
  W3.cursorPressOkKey(s.world3);
  assert.equal(s.world3.cur[W3.CUR.MOT], 1);
  const x0 = W3.rop3WorldView(s.world3).cursor.x;
  assert.equal(s.world3KeyDown(-4, 1000), true, 'the latch is free: KeyPressed stores it');
  s.tick();
  assert.equal(W3.rop3WorldView(s.world3).cursor.x, x0, 'KeyProc gate @0x50f24 keeps it while motion==1');
  let n = 0;
  while (s.world3.cur[W3.CUR.MOT] === 1 && n < 12) { s.tick(); n += 1; }
  s.tick();
  assert.equal(W3.rop3WorldView(s.world3).cursor.x, x0 + 6, 'the buffered direction runs after the press animation');
});

test('S05-04: # and the skip softkey arm fast-forward on skippable non-dialogue waits, including op62 title', () => {
  const h = keyHarness({ wait: 'title', mapId: 1, skipping: false });
  h.key('#');
  assert.deepEqual(h.calls, [['setSkipEvent', true], 'publish'], 'EventMgr_KeyPressed @0x49740-@0x49778 stores the skip byte');
  const titleAllowed = vm.runInNewContext('rop3SkipEntryAllows', loadSkipPredicateContext());
  assert.equal(titleAllowed({ wait: 'title', skipping: false, error: null }), true,
    'EventMgr_checkTouchPoint @0x498f4 asks the skip softkey for every non-select event');
  assert.equal(titleAllowed({ wait: 'popup', skipping: false, error: null }), false);
  assert.equal(titleAllowed({ wait: 'select', skipping: false, error: null }), false);
});

function loadSkipPredicateContext() {
  const context = vm.createContext({});
  loadFunctions(context, ['rop3SkipEntryAllows']);
  return context;
}

test('S05-05: Cursor_initValue reads cash slot 0 and draws the alert cursor', () => {
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const s = newSession([map], { world3Hooks: { cashSwitch: () => 1 } });
  s.enterMap(0);
  assert.equal(s.world3.isCursorAllert, 1, 'Cursor_initValue @0x372d8/@0x372e8 sets _isCursorAllert for value 1');
  s.world3Hooks.objects = () => ({ doors: [{ col: [47, 96, 27, 50], exist: 1, img: -1, state: 0, event: 6 }], nors: [], zones: [] });
  W3.cursorMoveDirectX(s.world3, 60);
  W3.cursorMoveDirectY(s.world3, 120);
  assert.equal(s.world3.bCursorCheckPoint, 1);
  const draws = [];
  W3.cursorDrawCursor(s.world3, (p) => draws.push(p));
  assert.ok(draws.some((p) => p.kind === 'sprite' && p.bank === 0 && p.action === 4),
    'Cursor_drawCursor @0x35efc adds 4 to the hand motion when the alert is on and a point is held');
});

test('S05-06: room HUD/OK/CLR keys only latch; KeyProc runs on the scheduled Process', () => {
  const hud = hudHarness();
  hud.hudKey(0x37);
  assert.deepEqual(hud.calls, [['keyDown', 55, 1000]],
    'GameFrame_KeyPressed @0x50554 stores the first key; the arm is GameFrame_Process @0x51eac/@0x51ed4');
  const room = roomKeyContext();
  room.run('CLR');
  assert.deepEqual(room.calls, [['keyDown', -16, 1000]],
    'the -16 arm @0x511b8 runs in KeyProc, not on the keydown');
  const ok = roomKeyContext();
  ok.run('OK');
  assert.deepEqual(ok.calls, [['keyDown', -5, 1000]],
    'Cursor_pressOkKey @0x35afc is a KeyProc arm');
  const occupied = hudHarness({ latchAccepted: false });
  occupied.hudKey(0x37);
  assert.ok(!occupied.calls.some((c) => Array.isArray(c) && (c[0] === 'openLeaf' || c[0] === 'hudKeyArm' || c[0] === 'keyProc')),
    'GameFrame_KeyPressed @0x50584 refuses a second key while _iKeyCode != -9999');
  const roomBusy = roomKeyContext({ latchAccepted: false });
  roomBusy.run('CLR');
  assert.deepEqual(roomBusy.calls, [['keyDown', -16, 1000]], 'CLR waits behind the held direction instead of opening the menu');
  assert.ok(!roomBusy.calls.some((c) => Array.isArray(c) && c[0] === 'hudKey'));
});

test('S05-06: a HUD key pressed and released before the frame opens nothing', () => {
  const s = idleScene(1);
  const arms = [];
  s.world3Hooks = { ...(s.world3Hooks ?? {}), keyArm: (k) => arms.push(k), now: () => 1000 };
  const host = realHudHarness(s);
  host.hudKey(0x37);
  assert.deepEqual(arms, [], 'the input event never runs KeyProc (no menu on keydown)');
  s.world3KeyUp(); // GameFrame_KeyReleased @0x51250-@0x51264
  s.tick();
  assert.deepEqual(arms, [], 'the release cleared the latch before GameFrame_Process');
  assert.equal(s._world3Key, null);
  // Control: a key still held at the frame runs its arm exactly there.
  host.hudKey(0x37);
  assert.deepEqual(arms, [], 'still no arm outside the frame');
  s.tick();
  assert.deepEqual(arms, [0x37], 'GameFrame_Process @0x51eac executes the latched arm');
});

test('S05-07: HUD notebook/inventory keys wait during the cursor OK animation', () => {
  const hud = hudHarness({ gateOpen: false, latchAccepted: true });
  hud.hudKey(0x37);
  assert.deepEqual(hud.calls, [['keyDown', 55, 1000]], 'KeyProc gate @0x50f24 retains the key while motion==1');
  assert.ok(!hud.calls.some((c) => Array.isArray(c) && (c[0] === 'openLeaf' || c[0] === 'hudKeyArm')));
});

test('S05-07: the SetElementFunc handoff clears a key latched through a room event', () => {
  // Shipped scene 1: the closed door at (60,120) dispatches event 6.
  const s = idleScene(1);
  const arms = [];
  s.world3Hooks = { ...(s.world3Hooks ?? {}), keyArm: (k) => arms.push(k), now: () => 1000 };
  W3.cursorMoveDirectX(s.world3, 60);
  W3.cursorMoveDirectY(s.world3, 120);
  assert.equal(s.world3.cur[W3.CUR.EVENT], 6, 'the closed door latches event 6');
  s.world3KeyDown(-5, 1000);
  s._world3KeyProc(); // the OK arm (Cursor_pressOkKey @0x35afc) before the frame draw
  assert.equal(s.world3.cur[W3.CUR.MOT], 1, 'the press animation owns the KeyProc gate');
  assert.equal(s.world3KeyDown(0x37, 1010), true, 'HUD 55 joins the free latch during the press motion');
  s.tick(); // the draw dispatches event 6; the HUD key stays latched
  assert.equal(s.wait, 'dialogue', 'dispatchEvent(2,6) owns the frame');
  assert.equal(s._world3Key, 55, 'the event did not consume the HUD latch');
  for (let n = 0; n < 400 && (s.wait !== null || s.funcQueue.length > 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(); }
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick();
  }
  assert.equal(s.wait, null, 'the room returned');
  assert.equal(s._world3Key, null, 'GameFrame_SetElementFunc @0x503e8 wrote -9999 to the latch');
  s.tick();
  assert.deepEqual(arms, [], 'the next Process must not open the MissionMenu with the stale 55');
});

test('S05-08: world touches and inert keys write the previous-key history (no stale double-click)', () => {
  const h = keyHarness({ wait: null, mapId: 1, skipping: false, queue: [] });
  h.key('0');
  assert.deepEqual(h.calls, [['world3KeyDown', 0x30, 1000]], 'GameFrame_KeyPressed @0x505cc-@0x505e8 records even an inert keypad key');
  const s = idleScene(1);
  s.world3Hooks = { ...(s.world3Hooks ?? {}), now: () => 1000 };
  const x0 = W3.rop3WorldView(s.world3).cursor.x;
  s.world3KeyDown(-4, 800);
  s.tick();
  s.world3KeyUp();
  s.world3Hooks.now = () => 900;
  s.world3Touch(120, 160);
  s.tick();
  s.world3Hooks.now = () => 950;
  s.world3KeyDown(-4, 950);
  s.tick();
  assert.equal(W3.rop3WorldView(s.world3).cursor.x, x0 + 6,
    'the intervening touch replaced the previous direction; only the ordinary 6 px step runs');
});

test('S05-09: select keyboard cancel is refused once the choice is committed', () => {
  const answered = [];
  const sel = { options: [{ labelText: 'a' }, { labelText: 'b' }], selected: 0, closePhase: 1, id: 's1', opcode: 90, timerTotalSec: -1 };
  const select = createRoP3SelectAdapter({
    publish: () => {}, session: {
      selectState: () => sel,
      selectShift: () => answered.push('shift'),
      selectConfirm: () => answered.push('confirm'),
      selectBack: () => answered.push('back'),
    },
    deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }),
  });
  select.mount();
  assert.equal(select.handleKey('CLR'), 'answered');
  assert.equal(select.handleKey('up'), 'answered');
  assert.deepEqual(answered, [], 'EventMgr_KeyPressed @0x4980c-@0x49814 returns during the close phase');
});

test('S05-10: MainFrame pending touch keeps X>0 but lets X==0 be replaced', () => {
  const s = idleScene(1);
  const first = s.world3Touch(0, 160);
  assert.equal(first.queued, true);
  const second = s.world3Touch(120, 160);
  assert.equal(second.queued, true, 'MainFrame_setTouchPoint @0x6e118 rejects only pending X > 0');
  const v = W3.rop3WorldView(s.world3);
  const target120 = 120 + v.camX - v.showX;
  s.tick();
  assert.equal(W3.rop3WorldView(s.world3).cursor.x, target120, 'only the second point is processed');
  const s2 = idleScene(1);
  s2.world3Touch(100, 160);
  assert.equal(s2.world3Touch(120, 160).queued, false, 'a pending X > 0 is not replaceable');
  const v2 = W3.rop3WorldView(s2.world3);
  s2.tick();
  assert.equal(W3.rop3WorldView(s2.world3).cursor.x, 100 + v2.camX - v2.showX);
});

test('S05-10: a HUD band tap and world touch desync through separate act and coordinate latches', () => {
  const zone7 = hudZonePoint(15002); // MissionMenu 0x37
  const zone9 = hudZonePoint(15003); // MiniMap 0x39
  const soft0 = { x: 0, y: 385 }; // Left softkey act 15006 at x=0

  // 1) world(100,160) then HUD7: act latch is overwritten with 15002 while coordinate stays (100,160).
  //    GameFrame_checkTouchPoint @0x4f82c sees act != -1 -> KeyPressed(0x37), world tap dropped.
  const s1 = installHudTouch(idleScene(1));
  const arms1 = [];
  s1.world3Hooks.keyArm = (k) => arms1.push(k);
  const host1 = realHudHarness(s1);
  s1.world3Touch(100, 160);
  host1.hudKey(0x37, zone7);
  s1.tick();
  assert.deepEqual(arms1, [0x37],
    'stuOnEvent @0x6e498 overwrites act=15002; MainFrame_setTouchPoint @0x6e118 keeps pending X>0; checkTouchPoint sees act != -1 -> KeyPressed(0x37)');

  // 2) HUD7 then world(100,160): act latch overwritten with -1 while coordinate stays (142,385).
  //    checkTouchPoint sees act == -1 -> cursor path on HUD coordinate, never HUD key.
  const s2 = installHudTouch(idleScene(1));
  const arms2 = [];
  s2.world3Hooks.keyArm = (k) => arms2.push(k);
  const host2 = realHudHarness(s2);
  host2.hudKey(0x37, zone7);
  s2.world3Touch(100, 160);
  s2.tick();
  assert.deepEqual(arms2, [],
    'world tap overwrites act=-1; coordinate stays (142,385); checkTouchPoint @0x4f83c sees act==-1 -> cursor path, no HUD key');

  // 3) HUD7 then HUD9: act latch overwritten with 15003 -> KeyPressed(0x39).
  const s3 = installHudTouch(idleScene(1));
  const arms3 = [];
  s3.world3Hooks.keyArm = (k) => arms3.push(k);
  const host3 = realHudHarness(s3);
  host3.hudKey(0x37, zone7);
  host3.hudKey(0x39, zone9);
  s3.tick();
  assert.deepEqual(arms3, [0x39],
    'second HUD tap overwrites act=15003 -> KeyPressed(0x39) opens MiniMap');

  // 4) world(X==0) then HUD7: pending X==0 is replaced by HUD coordinate and act=15002 -> KeyPressed(0x37).
  const s4 = installHudTouch(idleScene(1));
  const arms4 = [];
  s4.world3Hooks.keyArm = (k) => arms4.push(k);
  const host4 = realHudHarness(s4);
  s4.world3Touch(0, 160); // pending X == 0 IS replaceable
  host4.hudKey(0x37, zone7);
  s4.tick();
  assert.deepEqual(arms4, [0x37],
    'pending X==0 is replaced by HUD coordinate and act=15002 -> KeyPressed(0x37)');

  // 5) HUD softkey(X==0) then world: pending X==0 replaced by world coordinate, act=-1 -> cursor moves to world point.
  const s5 = installHudTouch(idleScene(1));
  const arms5 = [];
  s5.world3Hooks.keyArm = (k) => arms5.push(k);
  const host5 = realHudHarness(s5);
  host5.hudKey(0x2a, soft0);
  s5.world3Touch(100, 160);
  const v5 = W3.rop3WorldView(s5.world3);
  const target100 = 100 + v5.camX - v5.showX;
  s5.tick();
  assert.deepEqual(arms5, [],
    'world tap overwrites act=-1 and replaces pending X==0 -> cursor moves to world point');
  assert.equal(W3.rop3WorldView(s5.world3).cursor.x, target100);
});

test('S05-11: # acknowledges an acquisition notice popup', () => {
  const h = keyHarness({ wait: 'popup', mapId: 1, skipping: false, popup: { type: 2 } });
  h.key('#');
  assert.deepEqual(h.calls, ['dismissPopup', 'publish'], 'EventMgr_KeyPressed @0x49740-@0x49750 -> closeEvtPopup @0x419d8');
});

test('S05-12: raw keypad keys reach the credits/staff and gameover owners', () => {
  const credits = keyHarness({ wait: 'credits', mapId: 1, skipping: false });
  credits.key('1');
  assert.deepEqual(credits.calls, [['creditsKey', '1']], 'EventMgr_keyStaff @0x41858 ignores the key code');
  const gameover = keyHarness({ wait: 'gameover', mapId: 1, skipping: false });
  gameover.key('1');
  assert.deepEqual(gameover.calls, [['gameoverKey', '1']], 'QuickSave_KeyPressed @0x53020 ignores the key code');
});

test('S05-13: returning to the room rescans the hover/cursor on the first frame', () => {
  const s = idleScene(1);
  const door = s.game.doors.find((d) => d.w > 0 && d.h > 0);
  assert.ok(door, 'scene 1 carries the configured door');
  W3.cursorInitValue(s.world3, 0xff, 0);
  W3.cursorMoveDirectX(s.world3, 60);
  W3.cursorMoveDirectY(s.world3, 120);
  assert.equal(s.world3.cur[W3.CUR.TYPE], 0, 'the closed door leaves the hand cursor');
  door.state = 1; // Objects_setDoorState via op40
  s.situReenter(); // GameFrame_SetElementFunc -> SetFirstDraw
  s.tick();
  assert.equal(s.world3.cur[W3.CUR.TYPE], 2, 'GameFrame_Process @0x51efc runs Cursor_checkObject before clearing [gf+4]');
  assert.equal(s.world3.cur[W3.CUR.EVENT], 6);
});

test('S05-15: op87/88 (and an unclosed op89/90 prompt) never reset the MainFrame clock', () => {
  const scenario = loadScenario();
  const real = scenario.byScene.get(0);
  for (const [opcode, hex] of [[87, '570065666700'], [90, '5a000065666700']]) {
    const map = {
      ...real, id: 0,
      conditions: { count: 0, chunks: [] },
      functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    };
    const s = newSession([map]);
    s.enterMap(0);
    s.funcQueue.push({ id: 0, pc: 0, instructions: s.decodeFunction(map, 0) });
    s.pump();
    assert.equal(s.wait, 'select');
    for (let i = 0; i < 101; i += 1) s.tick();
    assert.equal(s._mainFrameCount, 101, `op${opcode}: the select frames advanced the real counter`);
    s.beginSelectConfirm(0, s.select.id);
    assert.equal(s._mainFrameCount, 101,
      `EventMgr_setSelectOkKey @0x48d4c returns for op${opcode === 87 ? '87/88' : '89/90 without a closed prompt'}: no reset`);
    s.tick();
    assert.equal(s.select.closePhase, 2,
      `count 101 -> 102 (even) advances the fade on the first post-confirm frame (drawSelect @0x49424)`);
  }
});

test('S05-15: only a real op89/90 prompt textbox close resets MainFrame[0]', async () => {
  // The live boot owns the prompt box (setTextBox @0x43368 -> tickMovie's
  // select arm @0x4a0a8). EventMgr_setSelectOkKey @0x48d50 calls
  // keyPressedInTextBox @0x48c0c, which reaches initTextBox @0x48b8c only when
  // the prompt's OK is its close arm.
  const boot = await bootFixture();
  const openWide = (b) => {
    b.loadMap(0);
    b.execute({ id: 0, pc: 0 }, { opcode: 90, operands: [0, 0, 102, 103, 104, 0], offset: 0 });
    assert.equal(b.wait, 'select');
    assert.equal(b.select.opcode, 90);
    assert.equal(b.dialogue?.rawText, '본다', 'shipped scene 0 string 102 is the prompt');
    while ((b._mainFrameCount & 1) === 0) b.tick(); // ordinary select frames; odd count
  };
  // Fully revealed prompt: the confirm's keyPressedInTextBox closes the box.
  const revealed = await bootFixture();
  openWide(revealed.session);
  for (let i = 0; i < 8; i += 1) revealed.paintDialogue(revealed.session.dialogue.rawText, { mode: 0, opcode: 90, frameNo: i });
  assert.equal(revealed.dialogueRevealState().complete, true, 'the prompt is fully typed');
  revealed.session.beginSelectConfirm(0, revealed.session.select.id);
  assert.equal(revealed.session._mainFrameCount, 0, 'initTextBox @0x48bdc zeroes MainFrame[0]');
  revealed.session.tick();
  assert.equal(revealed.session.select.closePhase, 1, 'count 0 -> 1 (odd) keeps the first post-confirm frame in phase 1');
  // Typing prompt: the OK is keyPressedInTextBox's ignored/reveal arm, no close.
  const typing = await bootFixture();
  openWide(typing.session);
  assert.equal(typing.dialogueRevealState().armed, false, 'no Render has created the prompt box yet');
  const beforeTyping = typing.session._mainFrameCount;
  typing.session.beginSelectConfirm(0, typing.session.select.id);
  assert.equal(typing.session._mainFrameCount, beforeTyping, 'the un-revealed prompt leaves the counter untouched');
  typing.session.tick();
  assert.equal(typing.session.select.closePhase, 2, 'the retained odd count advances the fade on the next frame');
  // op87/88 have no textbox call at all.
  const narrow = await bootFixture();
  narrow.session.loadMap(0);
  narrow.session.execute({ id: 0, pc: 0 }, { opcode: 87, operands: [0, 101, 102, 103, 0], offset: 0 });
  assert.equal(narrow.session.wait, 'select');
  assert.equal(narrow.session.select.opcode, 87);
  while ((narrow.session._mainFrameCount & 1) === 0) narrow.session.tick();
  const beforeNarrow = narrow.session._mainFrameCount;
  narrow.session.beginSelectConfirm(0, narrow.session.select.id);
  assert.equal(narrow.session._mainFrameCount, beforeNarrow, 'op87 returns at 0x48d4c without touching MainFrame[0]');
});

test('S05-16: notebook shortcuts cannot replace the inventory input owner', () => {
  const h = keyHarness({ wait: null, mapId: 1, skipping: false, queue: [] }, { leaf: { kind: 'item', qm: {} } });
  h.key('7');
  assert.deepEqual(h.calls, [['menuKey', '7']], 'QuickMenu_KeyPressed @0x89a4c owns the raw key');
  assert.ok(!h.calls.some((c) => Array.isArray(c) && c[0] === 'hudKey'));
});

test('S05-17: a notice OK cannot acknowledge the next notice before the next frame', () => {
  const h = keyHarness({ wait: 'popup', mapId: 1, skipping: false, popup: { type: 2 } });
  h.key('Enter');
  assert.deepEqual(h.calls, ['dismissPopup'], 'the first OK closes the descriptor');
  h.setAcked(true);
  h.key('Enter');
  assert.deepEqual(h.calls, ['dismissPopup'], 'the second OK in the same logical frame is refused');
  const s = idleScene(1);
  s.roP3ItemNotices = [];
  s._openRoP3Popup(0, { itemId: 2 }, { arg: 0 });
  s.clearPopupAckFrame();
  s.dismissPopup();
  assert.equal(s.popupAckedThisFrame(), true);
  s.clearPopupAckFrame();
  assert.equal(s.popupAckedThisFrame(), false, 'the next host slice releases the one-frame lock');
});

test('S05-17: the shipped consecutive notices resume only on the frame after the OK', () => {
  // Shipped scene 1 / function 26 offsets 82/84 are op37 item 2 then op37
  // item 4. EventMgr_KeyPressed @0x497c4-@0x497fc only closes the descriptor
  // (@0x419ec-@0x419f4); tickMovie @0x49ff8-@0x4a000 ends the event on the
  // NEXT frame, where the interpreter runs the next op.
  const scenario = loadScenario();
  const maps = realMaps(scenario);
  const map = maps.find((m) => m.id === 1);
  const s = newSession(maps);
  s.enterMap(1);
  settle(s);
  const instructions = s.decodeFunction(map, 26);
  const start = instructions.findIndex((i) => i.offset === 82);
  assert.equal(instructions[start].opcode, 37);
  assert.equal(instructions[start + 1].offset, 84);
  assert.equal(instructions[start + 1].opcode, 37);
  s.funcQueue.push({ id: 26, pc: start, instructions });
  s.pump();
  assert.equal(s.wait, 'popup');
  assert.equal(s.popup.itemId, 2);
  assert.deepEqual(s.game.itemSlots, [2]);
  const pc = s.funcQueue[0].pc;
  s.dismissPopup();
  assert.equal(s.popup, null, 'closeEvtPopup clears the descriptor at the key');
  assert.equal(s.wait, null, 'isNtPopup @0x41a14 is already false after the descriptor clears');
  assert.equal(s.funcQueue[0].pc, pc, 'the script token is retained: the interpreter did NOT advance inside the OK');
  assert.deepEqual(s.game.itemSlots, [2], 'the next op37 has not run');
  s.tick();
  assert.equal(s.wait, 'popup', 'the next EventMgr frame ran op37[4] and opened its notice');
  assert.equal(s.popup.itemId, 4);
  assert.deepEqual(s.game.itemSlots, [2, 4]);
  assert.equal(s.funcQueue[0].pc, pc + 1);
  s.tick();
  assert.equal(s.popup.itemId, 4, 'an unacknowledged notice holds its frame');
  s.dismissPopup();
  s.tick();
  assert.equal(s.wait, null, 'the second acknowledgement resumes the rest of the script on the next frame');
});

test('S05-17: a notice followed by a different wait resumes on the next frame only', () => {
  const scenario = loadScenario();
  const real = scenario.byScene.get(0);
  const hex = '250138000d'; // op37 item 1; op56 [0, 13] (scene 0 string 13)
  const map = {
    ...real, id: 0,
    conditions: { count: 0, chunks: [] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
  };
  const s = newSession([map]);
  s.enterMap(0);
  settle(s);
  s.funcQueue.push({ id: 0, pc: 0, instructions: s.decodeFunction(map, 0) });
  s.pump();
  assert.equal(s.wait, 'popup');
  s.dismissPopup();
  assert.equal(s.popup, null);
  assert.equal(s.dialogue, null, 'no text wait may open inside the acknowledgement');
  s.tick();
  assert.equal(s.wait, 'dialogue', 'the next frame resumes into the op56 text wait');
  assert.equal(s.dialogue.textId, 13);
  s.tick();
  assert.equal(s.wait, 'dialogue', 'the held text wait is not advanced by the pump');
});

test('S05-18: a fresh textbox keeps the stale page length for its first-frame OK', async () => {
  const boot = await bootFixture();
  boot.session.loadMap(1);
  boot.session.execute({ id: 0, pc: 0 }, { opcode: 56, operands: [0, 4, 0], offset: 0 });
  assert.equal(boot.session.wait, 'dialogue');
  for (let i = 0; i < 6; i += 1) boot.paintDialogue(boot.session.dialogue.rawText, { mode: 0, opcode: 56, frameNo: i });
  assert.equal(boot.completeDialogueReveal(), 'reveal');
  assert.equal(boot.completeDialogueReveal(), 'close', 'string 4 closes after its reveal');
  boot.session.advanceDialogue();
  boot.session.execute({ id: 0, pc: 0 }, { opcode: 56, operands: [0, 5, 0], offset: 0 });
  const text5 = boot.session.dialogue.rawText;
  boot.paintDialogue(text5, { mode: 0, opcode: 56, frameNo: 0 }); // first Render, no tickMovie yet
  const first = boot.completeDialogueReveal();
  assert.equal(first, 'reveal');
  const st = boot.dialogueRevealState();
  assert.equal(st.cursor, 28, 'EventMgr_initTextBox @0x48bb8-@0x48bd0 leaves the previous +0x9c (28 bytes)');
  assert.equal(st.glyphs, 28);
  assert.equal(boot.session.wait, 'dialogue', 'the longer fresh page stays open');
  assert.equal(boot.completeDialogueReveal(), 'reveal', 'keyPressedInTextBox @0x48c94 ignores a second OK while measured==0');
  assert.equal(boot.dialogueRevealState().cursor, 28);
});

test('S05-V01: F5 does not open a manual save during the pending confirm animation', () => {
  const h = keyHarness({ wait: null, mapId: 1, skipping: false, queue: [] });
  const event = h.key('F5');
  assert.ok(!h.calls.some((c) => Array.isArray(c) && c[0] === 'quickSave'), 'GameFrame_KeyProc @0x50ed8 has no save arm');
  assert.notEqual(event.defaultPrevented, true);
});

/* ------------------------------ boot fixture ----------------------------- */

function fakeBootRenderer() {
  const manifest = readJson(path.join(A3, 'manifest.json'));
  const dims = new Map(manifest.images.map((im) => [im.src, { width: im.width, height: im.height }]));
  const ctx = new Proxy({ canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '#000000', font: '' }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => ({ width: 0 });
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  return {
    ctx,
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 240, height: 320 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
}
async function bootFixture() {
  return createRoP3Boot({
    renderer: fakeBootRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
}
});

// --- tests/rop3-s05-r2-input-parity.test.js ---
await __suiteDescribe("rop3-s05-r2-input-parity", async () => {
/** S05 round-2 parity tests: world cursor and input (native ground truth only).
 *
 *  Drives the production owners named by each finding:
 *   - S05-01: createRoP3HudAdapter -> hudKey -> world3Touch -> GameFrame_checkTouchPoint
 *   - S05-03: keydown -> rop3RoomIdleKeySync -> world3KeyDown -> GameFrame_KeyPressed
 *   - S05-04: cursorMoveCenter -> checkObject without checkMapEdge
 *   - S05-06: QuickMenu notice dismissal with all keypad keys
 *   - S05-07: first-draw rescan cancelling armed open-door confirm
 *   - S05-08: deferred touch routing for QuickMenu, MissionMenu, MiniMap, moving sheets, manual save
 *   - S05-V01: resume guest input gate
 *   - S05-V02: refused inventory key 3 pausing timers
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const APP = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const LAYOUTS = loadTouchLayouts(readJson(path.join(A3, 'shell-records.json')));

function loadScenario() {
  return loadRoP3Scenario(readJson(path.join(A3, 'maps.json')));
}
function imageDims() {
  const manifest = readJson(path.join(A3, 'manifest.json'));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  const dims = new Map();
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  return dims;
}
function realMaps(scenario) {
  return [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
}
function newSession(maps, options = {}) {
  return new RoP3GameSession({ maps, sprites: [], imageDimensions: imageDims(), gamePack: ROP3_PACK, clearCount: 0, ...options });
}
function settle(s, limit = 6000) {
  for (let n = 0; n <= limit; n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') { if ((s.dialogue?.dwell ?? 0) > 0) s.tick(); else s.advanceDialogue(); continue; }
    if (s.wait === 'popup') {
      if (s.popup !== null) s.dismissPopup(); else s.tick();
      continue;
    }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'gameover' || s.wait === 'minigame') return;
    if (s.wait === null && s.funcQueue.length === 0) return;
    s.tick();
  }
  throw new Error(`settle stall (wait=${s.wait})`);
}
function idleScene(id) {
  const scenario = loadScenario();
  const s = newSession(realMaps(scenario));
  s.enterMap(id);
  settle(s);
  return s;
}

function rop3MethodSource(name) {
  const marker = `      ${name}(`;
  const start = APP.indexOf(marker);
  assert.ok(start >= 0, `app.js rop3Session.${name} found`);
  let depth = 0;
  let i = APP.indexOf('{', start);
  for (; i < APP.length; i += 1) {
    if (APP[i] === '{') depth += 1;
    else if (APP[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(depth === 0, `app.js rop3Session.${name} braces close`);
  return APP.slice(start, i + 1);
}

function installRop3SessionMethods(context, methods) {
  const code = `Object.assign(rop3Session, {
    ${Object.entries(methods).map(([name, src]) => `${src}`).join(',\n')}
  });`;
  vm.runInContext(code, context);
}

function realHudHarness(s) {
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    rop3: { session: s },
    rop3Session: { hudKeyArm: () => null },
    rop3RoomKeyGateOpen: () => true,
    rop3WorldNav: { mapId: s.mapId },
    rop3ResetWorldNav: () => {},
    rop3PublishIdleNav: () => {},
    performance: { now: () => 1000 },
    canvas: { dataset: {} },
  });
  installRop3SessionMethods(context, { hudKey: rop3MethodSource('hudKey') });
  return {
    context,
    hudKey: (k, point) => vm.runInContext('rop3Session.hudKey', context)(k, point),
  };
}

function installHudTouch(s) {
  s.world3Hooks = { ...(s.world3Hooks ?? {}), hudTouch: () => LAYOUTS['td/T_D_IG'] };
  return s;
}

/* ---------------------------------- S05-01 --------------------------------- */

test('S05-01: createRoP3HudAdapter delivers coordinates so two HUD taps desync act and coordinate latches', () => {
  // Native rule: MainFrame_PointPress @0x6e464 calls stuOnEvent(19,x,y) on EVERY press,
  // then MainFrame_setTouchPoint @0x6e0f4 (which rejects new coordinate only when pending X > 0).
  // GameFrame_checkTouchPoint @0x4f808 consumes the LAST stu act at Process time.
  // Tap inventory (90,380) then minimap (170,380) before next frame:
  // Native keeps (90,380) coordinate, but act becomes 15003 (minimap 0x39).
  const s = installHudTouch(idleScene(1));
  const arms = [];
  s.world3Hooks.keyArm = (k) => arms.push(k);
  const host = realHudHarness(s);
  const adapter = createRoP3HudAdapter({
    session: { hudKey: (k, pt) => host.hudKey(k, pt) },
    hudTouch: () => LAYOUTS['td/T_D_IG'],
  });
  adapter.mount();

  adapter.handlePointer(90, 380); // inventory (act 15001, key 0x33)
  adapter.handlePointer(170, 380); // minimap (act 15003, key 0x39)
  s.tick();

  assert.deepEqual(arms, [0x39], 'second HUD tap overwrites act=15003 -> KeyPressed(0x39) opens MiniMap');
});

test('S05-01: world touch followed by HUD tap does not move cursor in that Process pass', () => {
  // Native rule: MainFrame_PointPress @0x6e464 calls stuOnEvent(19,x,y) on the HUD tap,
  // setting act=15001. MainFrame_setTouchPoint keeps pending X > 0.
  // GameFrame_checkTouchPoint @0x4f82c sees act != -1 -> branches to KeyPressed(0x33)
  // and skips the world Y/X movement branch at 0x4f8bc.
  const s = installHudTouch(idleScene(1));
  const arms = [];
  s.world3Hooks.keyArm = (k) => arms.push(k);
  const host = realHudHarness(s);
  const adapter = createRoP3HudAdapter({
    session: { hudKey: (k, pt) => host.hudKey(k, pt) },
    hudTouch: () => LAYOUTS['td/T_D_IG'],
  });
  adapter.mount();

  const initialCursor = { ...W3.rop3WorldView(s.world3).cursor };
  s.world3Touch(120, 200); // world touch
  adapter.handlePointer(90, 380); // HUD tap (inventory)
  s.tick();

  assert.deepEqual(arms, [0x33], 'HUD key 0x33 is executed');
  const afterCursor = W3.rop3WorldView(s.world3).cursor;
  assert.equal(afterCursor.y, initialCursor.y, 'world cursor Y does not move when HUD act is latched');
  assert.equal(afterCursor.x, initialCursor.x, 'world cursor X does not move when HUD act is latched');
});

/* ---------------------------------- S05-03 --------------------------------- */

test('S05-03: alternating digit 4 and ArrowLeft within 199 ms preserves distinct codes (no double-click jump)', () => {
  // Native rule: GameFrame_KeyPressed @0x50554 stores the raw key code; 0x50618 compares
  // previous raw key with current raw key. Arrow LEFT is -3 and digit '4' is 0x34.
  // Alternating '4' (0x34) then ArrowLeft (-3) 100 ms later: raw codes differ,
  // so each accepted frame takes moveX(-6) @0x36f98 without double-click motion.
  const s = idleScene(1);
  let wallTime = 1000;
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    rop3: { session: s },
    rop3WorldNav: { mapId: s.mapId },
    rop3ResetWorldNav: () => {},
    rop3PublishIdleNav: () => {},
    ROP3W: W3,
    ROP3_EDGE_NONE: 100,
    canvas: { dataset: {} },
    rop3WallNow: () => wallTime,
    performance: { now: () => wallTime },
  });
  loadFunctions(context, ['rop3RoomIdleKeySync']);
  const roomKeySync = (mapped, rawKey) => vm.runInContext('rop3RoomIdleKeySync', context)(mapped, rawKey);

  const initialX = W3.rop3WorldView(s.world3).cursor.x;
  // 1) Press digit '4' at t = 1000
  roomKeySync('left', '4');
  s.tick();
  assert.equal(W3.rop3WorldView(s.world3).cursor.x, initialX - 6, 'first step moves 6 pixels');
  assert.equal(s.world3.cur[W3.CUR.MOT], 0, 'first step is normal motion');
  s.world3KeyUp(); // KeyReleased clears the latch

  // 2) Press ArrowLeft at t = 1100 (100 ms later <= 199 ms)
  wallTime = 1100;
  roomKeySync('left', 'ArrowLeft');
  assert.equal(s.world3.isDoubleClick, 0, 'mixed key pair does NOT arm isDoubleClick');
  s.tick();
  assert.equal(W3.rop3WorldView(s.world3).cursor.x, initialX - 12, 'mixed key pair does NOT double-click: moves 6 pixels (x - 12)');
});

test('S05-03: repeating the same direction key within 199 ms triggers double-click (40 px jump)', () => {
  // Control: equal codes within <= 199 ms trigger double click (moveX(-40) @0x36dd0).
  const s = idleScene(1);
  let wallTime = 1000;
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    rop3: { session: s },
    rop3WorldNav: { mapId: s.mapId },
    rop3ResetWorldNav: () => {},
    rop3PublishIdleNav: () => {},
    ROP3W: W3,
    ROP3_EDGE_NONE: 100,
    canvas: { dataset: {} },
    rop3WallNow: () => wallTime,
    performance: { now: () => wallTime },
  });
  loadFunctions(context, ['rop3RoomIdleKeySync']);
  const roomKeySync = (mapped, rawKey) => vm.runInContext('rop3RoomIdleKeySync', context)(mapped, rawKey);

  const initialX = W3.rop3WorldView(s.world3).cursor.x;
  roomKeySync('left', 'ArrowLeft');
  s.tick();
  s.world3KeyUp();

  wallTime = 1100;
  roomKeySync('left', 'ArrowLeft');
  assert.equal(s.world3.isDoubleClick, 1, 'same key triggers isDoubleClick');
  s.tick();
  assert.equal(W3.rop3WorldView(s.world3).cursor.x, initialX - 46, 'same key triggers double-click: 6 + 40 = 46 px');
});

/* ---------------------------------- S05-04 --------------------------------- */

test('S05-04: cursorMoveCenter retains stale room edge and foot cursor when recentering to interior', () => {
  // Native rule: Cursor_moveCenter @0x361ec writes new X/Y and invokes Cursor_checkObject @0x354c8
  // without calling Cursor_checkMapEdge. Cursor_checkObject returns early if CUR.EDGE != 100,
  // retaining the stale edge and foot cursor (type 2). Subsequent Cursor_doingOkKey @0x35d5c
  // dispatches moveEdge instead of examining objects at the center.
  const s = idleScene(1);
  const w = s.world3;
  const edgesDispatched = [];
  w.env.moveEdge = (dir) => edgesDispatched.push(dir);

  // Put cursor in foot state at bottom edge
  w.cur[W3.CUR.EDGE] = 1;
  w.cur[W3.CUR.TYPE] = 2;
  w.cur[W3.CUR.SAVED_TYPE] = 0;

  // Recentering cursor into interior
  W3.cursorMoveCenter(w, 0);

  // Assert stale edge and foot cursor are retained
  assert.equal(w.cur[W3.CUR.EDGE], 1, 'Cursor_moveCenter retains CUR.EDGE = 1');
  assert.equal(w.cur[W3.CUR.TYPE], 2, 'Cursor_moveCenter retains CUR.TYPE = 2 (foot)');

  // Confirming triggers moveEdge(1) from the interior position
  W3.cursorDoingOkKey(w);
  assert.deepEqual(edgesDispatched, [1], 'Cursor_doingOkKey executes retained edge action');
});

/* ---------------------------------- S05-06 --------------------------------- */

test('S05-06: QuickMenu failure notice dismisses on 0, 7, 9, *, #', () => {
  // Native rule: QuickMenu_KeyPressed @0x89a4c state switch @0x89a74 for notice
  // states 4..7 dismisses on ANY keypad key (state 4 -> 2, states 5..7 -> 0).
  // Native keypad codes include 0 (0x30), 7 (0x37), 9 (0x39), * (0x2a), # (0x23).
  // ROP3_QM_NATIVE_KEY and keydown listener now forward all keypad keys to QuickMenu.
  const expectedCodes = { 0: 0x30, 7: 0x37, 9: 0x39, '*': 0x2a, '#': 0x23 };

  for (const [keyStr, nativeCode] of Object.entries(expectedCodes)) {
    const qm = { state: 6, menuCur: 2, sel: 0, items: [0], count: 1 };
    const qmKeyCalls = [];
    const context = hostContext(3, {
      rop3GameStarted: true,
      rop3Shell: { menu: null, leaf: { kind: 'item', qm } },
      canvas: { dataset: {} },
      rop3QmKeyNative: (code, via) => {
        qmKeyCalls.push([code, via]);
        // QuickMenu_KeyPressed @0x89a4c: state 6 dismisses to state 0 on any key
        qm.state = 0;
        return 'notice:dismiss';
      },
      rop3Session: {},
    });
    vm.runInContext(`const ROP3_QM_NATIVE_KEY = (${exprSource('ROP3_QM_NATIVE_KEY')});`, context);
    installRop3SessionMethods(context, { menuKey: rop3MethodSource('menuKey') });

    const verdict = vm.runInContext(`rop3Session.menuKey('${keyStr}')`, context);
    assert.notEqual(verdict, 'none', `menuKey('${keyStr}') must not return 'none'`);
    assert.deepEqual(qmKeyCalls, [[nativeCode, `key:${keyStr}`]], `menuKey('${keyStr}') maps to native code 0x${nativeCode.toString(16)}`);
    assert.equal(qm.state, 0, `key '${keyStr}' dismisses QuickMenu notice state 6 to state 0`);
  }
});

test('S05-06: keydown listener forwards 0, 7, 9, *, # to rop3Host.menu when bag is open', () => {
  const handledKeys = [];
  const session = {
    snapshot: () => ({ wait: null, mapId: 1, skipping: false, error: null }),
    setSkipEvent: () => {},
  };
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3: { session },
    rop3Shell: { menu: null, leaf: { kind: 'item', qm: { state: 6 } } },
    rop3Mini: null,
    rop3QmKeyNative: (code) => { if (code === 0x30) handledKeys.push('0'); },
    rop3Host: {
      audio: { noteGesture() {} },
      menu: { status: () => ({ popup: false }), handleKey: (k) => { handledKeys.push(k); return 'menu'; } },
      saves: { quickSavePopup: false, handleKey: () => null },
      gameover: { handleKey: () => 'gameover' },
      credits: { handleKey: () => 'credits' },
    },
    rop3Session: { hudKey: () => {} },
    isEditableKeyTarget: () => false,
    canvas: { dataset: {} },
    performance: { now: () => 1000 },
  });
  loadFunctions(context, ['rop3SkipEntryAllows']);
  const source = listenerSource('keydown', 'rop3Host.audio.noteGesture');
  const fireKey = (k) => {
    const event = { key: k, target: {}, preventDefault() {}, stopPropagation() {} };
    vm.runInContext(`(${source})`, context)(event);
  };

  for (const k of ['0', '7', '9', '*', '#']) {
    fireKey(k);
  }
  assert.deepEqual(handledKeys, ['0', '7', '9', '*', '#'], 'all keypad notice keys reach rop3Host.menu.handleKey');
});

/* ---------------------------------- S05-07 --------------------------------- */

test('S05-07: first-draw rescan after menu close cancels active confirm motion while leaving ARMED set', () => {
  // Native rule: GameFrame_Process @0x51eac executes KeyProc before _parFirstDrawReset
  // (Cursor_checkObject @0x51efc). An armed OK press on an open door sets motion 1 and armed 1.
  // The first-draw collision rescan immediately restores foot standby motion 0, cancelling
  // the confirm animation while leaving cur[CUR.ARMED] = 1.
  const s = idleScene(1);
  const w = s.world3;
  const events = [];
  w.env.okKey = (id) => events.push(id);

  // Set up an earlier non-matching door and a second open door under cursor (100, 100)
  w.env.objects = () => ({
    doors: [
      { col: [10, 10, 20, 20], exist: 1, img: -1, state: 1, event: 5 }, // door 0 (miss)
      { col: [90, 90, 30, 30], exist: 1, img: -1, state: 1, event: 7 }, // door 1 (hit: open, event 7)
    ],
    nors: [],
    zones: [],
  });

  // Position cursor over door 1 and verify initial foot cursor hover
  w.cur[W3.CUR.X] = 100;
  w.cur[W3.CUR.Y] = 100;
  W3.cursorCheckObject(w);
  assert.equal(w.cur[W3.CUR.TYPE], 2, 'cursor enters foot type');
  assert.equal(w.cur[W3.CUR.EVENT], 7, 'hover resolves door 1 event 7');

  // Arm first-draw flag (as set by GameFrame_SetElementFunc / situReenter upon menu close)
  s._parFirstDraw = true;

  // Press OK key before first room tick
  s.world3KeyDown(-5, 1000);

  // One VM tick: KeyProc arms confirm (motion 1, armed 1), then _parFirstDrawReset
  // rescans objects and cancels motion to 0 while leaving ARMED = 1.
  s.tick();

  assert.equal(w.cur[W3.CUR.MOT], 0, 'first-draw rescan cancels confirm motion to standby 0');
  assert.equal(w.cur[W3.CUR.ARMED], 1, 'ARMED remains 1 (reproduced original bug)');
  assert.deepEqual(events, [], 'no event is dispatched');

  // Further OK presses are rejected because ARMED is 1
  s.world3KeyUp();
  s.world3KeyDown(-5, 1100);
  assert.equal(w.cur[W3.CUR.MOT], 0, 'subsequent OK is rejected while ARMED is stuck');
});

/* ---------------------------------- S05-08 --------------------------------- */

test('S05-08: QuickMenu collapses two DOWN taps before render into one state transition', async () => {
  // Native rule: QuickMenu_OnMsgOpen @0x89dbc tail-calls MainFrame_ElementPointXY.
  // Each press updates stu and pendingPoint; QuickMenu_checkTouchPoint @0x87af8 runs
  // only at the tail of QuickMenu_Render @0x89b6c.
  // In state 1 (inventory), two DOWN taps (act 15002) before render must collapse to one,
  // transitioning state 1 -> state 0 (Main command row), NOT confirming into state 2.
  const qm = { state: 1, menuCur: 1, sel: 0, items: [54, 0], count: 2, loop: 0 };
  const leaf = { kind: 'item', qm, qmSnapshot: { ...qm } };
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf },
    canvas: { dataset: {} },
    rop3QmBusy: false,
    rop3QmPendingTap: null,
    rop3QuickMenuPendingTap: null,
    rop3Content: { textBanks: {} },
    rop3: {
      session: { mainFrameProcess: () => 1, wait: null },
      paintQuickMenu: async () => ({ calls: [] }),
    },
    rop3Session: {},
    rop3LeafTap: () => {
      // State 1 -> DOWN selects command row (state 0). State 0 -> second DOWN enters merge (state 2).
      if (qm.state === 1) qm.state = 0;
      else if (qm.state === 0) qm.state = 2;
    },
  });
  loadFunctions(context, ['rop3DeferQmTap', 'rop3QuickMenuSlice']);
  installRop3SessionMethods(context, { menuTap: rop3MethodSource('menuTap') });
  const menuTap = (x, y) => vm.runInContext('rop3Session.menuTap', context)(x, y);
  const qmSlice = () => vm.runInContext('rop3QuickMenuSlice()', context);

  // Two DOWN taps at (120, 60) before render
  menuTap(120, 60);
  menuTap(120, 60);

  // Before render: state is still 1 (taps were deferred)
  assert.equal(qm.state, 1, 'QuickMenu state is still 1 before Render');

  // Execute one QuickMenu_Render pass
  qmSlice();
  await new Promise((r) => setImmediate(r));

  // After render: state moved 1 -> 0 (single DOWN consumed), NOT into state 2
  assert.equal(qm.state, 0, 'two taps before render collapse into a single transition to state 0');
});

test('S05-08: manual save DONE notice stays open until Render consumes pending touch', async () => {
  // Native rule: SysMenu_checkTouchPoint @0x55cf8 consumes pending touch only at Render tail.
  // When saveStep === SAVE_STEP.DONE, a tap at DOWN sets pendingTouch = true and does NOT
  // close the popup immediately; the popup closes on the subsequent Render pass.
  const { createRoP3QuickSaveMachine, SAVE_STEP, SAVE_STATE } = await import("../../../src/packs/rop3/ui/quicksave.js");
  const m = createRoP3QuickSaveMachine();
  m.quickSaveState = SAVE_STATE.MANUAL;
  m.popup = { open: true };
  m.saveStep = SAVE_STEP.DONE;

  const tapRes = m.tap();
  assert.equal(tapRes.closed, false, 'tap at DONE does not close immediately');
  assert.equal(tapRes.deferred, true, 'tap at DONE is deferred');
  assert.equal(m.pendingTouch, true, 'pendingTouch is set');
  assert.equal(m.saveStep, SAVE_STEP.DONE, 'saveStep remains DONE at tap time');

  // Render tail consumes pending touch
  const renderRes = m.consumePendingTouch();
  assert.equal(renderRes.closed, true, 'Render tail consumes pending touch and closes');
  assert.equal(m.saveStep, SAVE_STEP.IDLE, 'saveStep transitions to IDLE');
});

test('S05-08: tap during moving GameMenu sheet is retained until paper settles', async () => {
  // Native rule: GameMenu_*_Render gates return before checkTouchPoint while paper is moving,
  // retaining the queued touch in stu slot. The port must queue taps even when rop3ShellMenuSettled() is false.
  let leafTapCount = 0;
  const menu = { paper: { paperMot: 9 }, snapshot: {}, ui: { changeGmUiFrm: () => [] } }; // paperMot 9 is moving
  const leaf = { kind: 'sys', touchGen: 0 };
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3Shell: { menu, leaf },
    canvas: { dataset: {} },
    rop3LeafBankAct: () => ({ act: 15000 }),
    rop3LeafTap: () => {
      leafTapCount += 1;
      return menu.paper.paperMot === 0x0d ? 'acted' : 'paper-moving';
    },
    rop3GameMenuTap: () => 'acted',
    isMovingPaperMot: (m) => m !== 0x0d,
    rop3GameMenuBusy: false,
    rop3Host: { saves: { quickSavePopup: null } },
    rop3ShellText: () => '',
    rop3Session: { menuTap: null },
    rop3: {
      paintGameMenuFrame: async () => ({ events: [], state: 3, paperMot: menu.paper.paperMot }),
    },
  });
  loadFunctions(context, ['rop3DeferShellTap', 'rop3GameMenuSlice']);
  installRop3SessionMethods(context, { menuTap: rop3MethodSource('menuTap') });
  const menuTap = (x, y) => vm.runInContext('rop3Session.menuTap', context)(x, y);
  const gmSlice = () => vm.runInContext('rop3GameMenuSlice()', context);

  // Tap while paper is moving (paperMot = 9)
  const verdict = menuTap(100, 200);
  assert.equal(verdict, 'queued', 'tap during moving paper is queued');

  // First render: paper is still moving (paperMot = 9).
  gmSlice();
  await new Promise((r) => setImmediate(r));
  assert.equal(leafTapCount, 1);
  assert.ok(context.rop3ShellPendingTap !== null, 'tap is retained while paper is moving');

  // Paper settles to 0x0d
  menu.paper.paperMot = 0x0d;
  gmSlice();
  await new Promise((r) => setImmediate(r));
  assert.equal(leafTapCount, 2);
  assert.equal(context.rop3ShellPendingTap, null, 'tap is consumed once paper settles');
});

test('S05-V01: resume drops room keys until the first resumed frame runs (DEX guestPaused gate)', () => {
  // Native rule: classes.dex resumeGuestForActivity @0x3d224 sets guestResumeRequested while leaving
  // guestPaused true until resumeGuestOnGlThreadIfNeeded @0x3d254 clears it on the first onDrawFrame.
  // During that window lambda$queueKey$2 @0x3cea8 rejects every room key.
  const context = hostContext(3, {
    rop3GameStarted: true,
    rop3AppHidden: false,
    rop3ResumePending: false,
    rop3PumpWallLastMs: 0,
    rop3PumpPerfLastMs: 0,
    rop3PumpLastTs: 0,
    rop3FramePeriodMs: 50,
    rop3WallNow: () => 1000,
    rop3MonotonicNow: () => 1000,
    rop3PlaytimeSlice: () => {},
    isEditableKeyTarget: () => false,
    keyActionFor: () => null,
    rop3Shell: { menu: null, leaf: null },
    rop3: { session: { snapshot: () => ({ wait: null }), _hostPumpDeadline: 0 } },
    canvas: { dataset: {} },
    requestAnimationFrame: () => {},
  });
  loadFunctions(context, ['rop3OnAppHide', 'rop3OnAppShow', 'rop3Pump']);

  const isLive = () => vm.runInContext('rop3InputLive()', context);
  const onHide = () => vm.runInContext('rop3OnAppHide()', context);
  const onShow = () => vm.runInContext('rop3OnAppShow()', context);
  const pump = (ts) => vm.runInContext('rop3Pump', context)(ts);

  // 1) Running normally: input is live
  assert.equal(isLive(), true, 'input is live initially');

  // 2) Activity pauses: rop3OnAppHide()
  onHide();
  assert.equal(context.rop3AppHidden, true);
  assert.equal(isLive(), false, 'input is blocked while hidden');

  // 3) Activity resumes: rop3OnAppShow()
  onShow();
  assert.equal(context.rop3AppHidden, false, 'hidden flag cleared by show');
  // Native gate: guestPaused remains true until first onDrawFrame!
  assert.equal(isLive(), false, 'input MUST remain blocked after onShow until first resumed frame');

  // 4) First resumed GL frame runs: rop3Pump()
  pump(1050);
  assert.equal(isLive(), true, 'input is live once the first resumed frame has run');
});

test('S05-V02: refused inventory key 3 on room edge pauses timers until next Process pass', () => {
  // Native rule: GameFrame_KeyProc @0x51104 calls TimerPause(1) and RTimerPause(1) @0x51108
  // before QuickMenu_OnMsgOpen(1,1) @0x5111c.
  // When cursor is type 2 (room edge), QuickMenu_OnMsgOpen returns with no timer undo.
  // The countdown remains paused until GameFrame_Process @0x51f3c on the next frame.
  const s = idleScene(1);
  s.game.timer2.limitMs = 30000;
  s.game.timer2.elapsedMs = 0;
  s.game.timer2.paused = false;

  // Set cursor to room edge (type 2 foot)
  s.world3.cur[W3.CUR.TYPE] = 2;

  // Refused open via _world3KeyProc
  s.world3KeyDown(0x33, 1000);
  const accepted = s._world3KeyProc();
  assert.equal(accepted, true, 'key 0x33 was processed');
  assert.equal(s.game.timer2.paused, true, 'ORIGINAL BUG P3-S05-R2-V02: timers paused on key 3 even when refused');

  // Next room Process pass resumes the timer
  s.tick();
  assert.equal(s.game.timer2.paused, false, 'GameFrame_Process resumes the countdown');
});
});

// --- tests/rop3-s06-sys-save-ok.test.js ---
await __suiteDescribe("rop3-s06-sys-save-ok", async () => {
/** S06-09: OK on a manual-save notice routes through live SysMenu row, not saves.handleKey when cursor != 1.
 *
 *  Native:
 *  - SysMenu_KeyPressed @0x59600: settled-paper switch has no _iSaveStep check;
 *    UP/DOWN call MenuFrame_keyUpDown @0x5977c, and OK reads _sysMenu.cur @0x59770
 *    and tails SysMenu_select(cur) @0x59778.
 *  - SysMenu_select @0x5674c: Row 1 handles save step at 0x56774..0x56838; row 2
 *    calls HelpMenu_OnMsgOpen(1) and sets UI7 at 0x567b8..0x567c8.
 *  - The port previously intercepted all mapped 'OK' keys on a completed manual save notice,
 *    preventing DOWN -> OK from opening Help.
 */

test('S06-09: manual save completed notice allows DOWN then OK to activate Help row', () => {
  let menuKeyCall = null;
  let savesKeyCall = null;
  const leaf = { kind: 'sys', cursor: 1, subLeaf: null };
  const context = hostContext(3, {
    rop3GameStarted: true,
    gate: { isCurrent: () => true },
    token: 7,
    isEditableKeyTarget: () => false,
    rop3InputLive: () => true,
    rop3Shell: { menu: {}, leaf },
    rop3: {
      session: {
        snapshot: () => ({}),
      },
    },
    rop3Host: {
      audio: { noteGesture() {}, handle() {} },
      saves: {
        quickSavePopup: { deferred: false },
        status: () => ({ quickSaveState: 0 }),
        handleKey: (k) => { savesKeyCall = k; return { step: 0 }; },
      },
      menu: {
        status: () => ({ popup: false }),
        handleKey: (k) => {
          menuKeyCall = k;
          if (k === 'down') {
            leaf.cursor = 2;
            return 'cursor:2';
          }
          if (k === 'OK') {
            return 'sys:help';
          }
          return 'none';
        },
      },
    },
  });

  const listener = listenerSource('keydown', 'manualSys');

  // Send DOWN: moves cursor from 1 to 2
  invoke(context, listener, { key: 'ArrowDown', preventDefault() {}, stopPropagation() {} });
  assert.equal(menuKeyCall, 'down');
  assert.equal(leaf.cursor, 2, 'cursor moved to Help row (2)');
  assert.equal(savesKeyCall, null, 'saves.handleKey not called for DOWN');

  // Send OK: should activate Help (row 2), not be intercepted by saves.handleKey
  menuKeyCall = null;
  savesKeyCall = null;
  invoke(context, listener, { key: 'Enter', preventDefault() {}, stopPropagation() {} });

  assert.equal(savesKeyCall, null, 'SysMenu_KeyPressed @0x59600 tails SysMenu_select without _iSaveStep interception for row 2');
  assert.equal(menuKeyCall, 'OK', 'menu.handleKey receives OK for current row');
  assert.equal(context.canvas.dataset.rop3SoftkeyTap, 'key:OK:menu:sys:help');
});

test('S06-09: manual save completed notice with cursor on row 1 closes the save notice', () => {
  let menuKeyCall = null;
  let savesKeyCall = null;
  const leaf = { kind: 'sys', cursor: 1, subLeaf: null };
  const context = hostContext(3, {
    rop3GameStarted: true,
    gate: { isCurrent: () => true },
    token: 7,
    isEditableKeyTarget: () => false,
    rop3InputLive: () => true,
    rop3Shell: { menu: {}, leaf },
    rop3: {
      session: {
        snapshot: () => ({}),
      },
    },
    rop3Host: {
      audio: { noteGesture() {}, handle() {} },
      saves: {
        quickSavePopup: { deferred: false },
        status: () => ({ quickSaveState: 0 }),
        handleKey: (k) => { savesKeyCall = k; return { step: 0 }; },
      },
      menu: {
        status: () => ({ popup: false }),
        handleKey: (k) => {
          menuKeyCall = k;
          // SysMenu_select @0x5674c row 1 closes the standing notice.
          if (k === 'OK' && (leaf.cursor ?? 0) === 1) {
            savesKeyCall = 'OK';
            return 'sys:save:close';
          }
          return 'none';
        },
      },
    },
  });

  const listener = listenerSource('keydown', 'manualSys');

  // Direct OK on row 1 reaches SysMenu_select through the live menu handler
  invoke(context, listener, { key: 'Enter', preventDefault() {}, stopPropagation() {} });
  assert.equal(menuKeyCall, 'OK', 'SysMenu_KeyPressed @0x59768 dispatches OK to SysMenu_select(curSel)');
  assert.equal(savesKeyCall, 'OK', 'SysMenu_select row 1 closes the save notice');
  assert.equal(context.canvas.dataset.rop3SoftkeyTap, 'key:OK:menu:sys:save:close');
});
});

// --- tests/rop3-s06-timeline-deferred-key.test.js ---
await __suiteDescribe("rop3-s06-timeline-deferred-key", async () => {
/** S06-10: Timeline deferred keys (left/right, CLR, 1, 3) cancel if released before Process.
 *
 *  Native:
 *  - TimeLine_KeyPressed @0x54180 only executes UP/DOWN immediately (@0x541e8);
 *    LEFT/RIGHT, CLR, and tab 1/3 only store _iKeyCode and _lMouseCTime.
 *  - TimeLine_KeyReleased @0x53f2c unconditionally resets _iKeyCode = -9999.
 *  - TimeLine_KeyProc @0x59f6c (Process phase) executes the deferred action if
 *    _iKeyCode != -9999; if released before Process, _iKeyCode == -9999 and the key is discarded.
 *  - ORIGINAL-BUG P3-S06-R2-10: native TimeLine_KeyPressed latches left/right/tab/CLR and executes them only in KeyProc; KeyReleased clears the latch to -9999, discarding short physical presses
 */


function setup(quick = false) {
  const s = new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP3_PACK, clearCount: 0,
  });
  s.mapId = 0;
  const tl = NB.nbTimeLineOpen({ quick, charCurIdx: 0, timeCurIdx: 3 });
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl } };
  let closed = false;
  let tabSwitched = false;
  const context = hostContext(3, {
    performance,
    canvas: { dataset: {} },
    rop3Shell: { leaf },
    rop3: { session: s },
    rop3NbHold: null,
    isMovingPaperMot: () => false,
    nbTimeLineKey: NB.nbTimeLineKey,
    nbTimeLineLatchAfterPress: NB.nbTimeLineLatchAfterPress,
    nbTimeLineHoldFrame: NB.nbTimeLineHoldFrame,
    rop3NbPublish: () => {},
    rop3CloseLeaf: () => { closed = true; },
    rop3LeafLeftRight: () => { tabSwitched = true; },
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);

  return { s, tl, leaf, context, getClosed: () => closed, getTabSwitched: () => tabSwitched };
}

test('S06-10: short physical RIGHT press and release before Process is cancelled', () => {
  const { tl, context } = setup();

  // Short press: keydown then keyup before Process runs
  context.rop3NbKey(-4, 'key'); // RIGHT
  context.rop3NbKeyRelease();

  // Run Process (next frame)
  context.rop3NbHoldStep(1000);

  assert.equal(tl.charMenu.cur, 0, 'ORIGINAL-BUG P3-S06-R2-10: short press released before Process cancels horizontal move');
});

test('S06-10: sustained RIGHT press executes during Process', () => {
  const { tl, context } = setup();

  // Sustained press: keydown without keyup before Process
  context.rop3NbKey(-4, 'key'); // RIGHT
  assert.equal(tl.charMenu.cur, 0, 'not moved immediately on keydown');

  // Process runs
  context.rop3NbHoldStep(1000);
  assert.equal(tl.charMenu.cur, 1, 'executed in Process');

  // Key released afterwards
  context.rop3NbKeyRelease();
  assert.equal(tl.charMenu.cur, 1, 'stays moved after release');
});

test('S06-10: short physical CLR press before Process is cancelled', () => {
  const { context, getClosed } = setup();

  context.rop3NbKey(-16, 'key'); // CLR
  context.rop3NbKeyRelease();
  context.rop3NbHoldStep(1000);

  assert.equal(getClosed(), false, 'ORIGINAL-BUG P3-S06-R2-10: short CLR released before Process cancels sheet close');
});

test('S06-10: short physical tab press (1) before Process is cancelled', () => {
  const { context, getTabSwitched } = setup();

  context.rop3NbKey(0x31, 'key'); // '1' tab
  context.rop3NbKeyRelease();
  context.rop3NbHoldStep(1000);

  assert.equal(getTabSwitched(), false, 'ORIGINAL-BUG P3-S06-R2-10: short tab key released before Process cancels tab switch');
});

test('S06-10: UP/DOWN executes immediately on keydown and survives short release', () => {
  const { tl, context } = setup();

  // UP (-1)
  const res = context.rop3NbKey(-1, 'key');
  assert.equal(res, 'move');
  assert.equal(tl.timeMenu.cur, 2, 'UP moves immediately on keydown');

  // Release before Process
  context.rop3NbKeyRelease();
  context.rop3NbHoldStep(1000);

  assert.equal(tl.timeMenu.cur, 2, 'UP move is retained even if released before Process');
});

test('S06-10: rop3GameMenuSlice re-reads liveLeaf after rop3NbHoldStep to avoid painting stale sheet on deferred close', async () => {
  let paintedArgs = null;
  const menu = { snapshot: {}, outOfGame: false, firstPaint: false, ui: { changeGmUiFrm: () => [] }, paper: { paperMot: 0 } };
  const leaf = { kind: 'timeline', nb: { view: 'timeline' } };
  const ctx = {
    rop3Shell: { menu, leaf },
    rop3GameMenuBusy: false,
    rop3WallNow: () => 1000,
    rop3NbHoldStep: () => {
      // Deferred CLR inside KeyProc closes the timeline
      ctx.rop3Shell.leaf = null;
    },
    rop3NbLeafPlan: (l) => ({ kind: 'nb', leaf: l }),
    rop3: {
      session: { mainFrameProcess: () => 1 },
      paintGameMenuFrame: async (args) => {
        paintedArgs = args;
        return { paperMot: 0, events: [] };
      },
    },
    canvas: { dataset: {} },
    rop3SelectPopupLive: () => null,
  };
  vm.runInContext(`${fnSource('rop3GameMenuSlice')}\nglobalThis.slice = rop3GameMenuSlice;`, vm.createContext(ctx));
  ctx.slice();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(paintedArgs.leaf, null, 'GameMenu render must not paint stale leaf after deferred close');
  assert.equal(paintedArgs.isMain, true, 'GameMenu render must paint main menu after deferred close');
});

test('S06-10: held timeline 3 with skipped menu animation paints the options sheet in the same frame', async () => {
  // Native: TimeLine_Proc @0x5a1b4 tail-branches to TimeLine_KeyProc @0x59f6c,
  // which consumes the latched 0x33 during Process (GameMenu_LeftRight
  // @0x56318 maps it to RIGHT, GameMenu_select @0x55ce0-0x55ce8 installs
  // OptMainMenu_Render @0x58b94), and MainFrame_Render @0x6e654 dispatches
  // the NEW owner through nBASE_Render @0x6e66c the same frame: with menu
  // animation skipped (option index 8) paper is already settled at 13 and
  // all four option rows draw. Production path: rop3NbKey latch ->
  // rop3GameMenuSlice (holdStep + full leaf plan) -> production boot
  // paintGameMenuFrame with draw recording.
  const live = createLivePump();
  const { ctx, session } = live;
  const { draws, argsSeen } = installBootGameMenuPainter(live);
  session._mainFrameCount = 100;
  ctx.rop3Shell.menu = {
    tab: 2,
    box: { tab: 2 },
    snapshot: {},
    firstPaint: false,
    ui: GM.createGmUiMachine({ tab: () => ctx.rop3Shell.menu.tab, skipAnim: () => true }),
    paper: GM.createPaperMachine({ skipAnim: () => true }),
  };
  ctx.rop3OpenTabLeaf(2);
  assert.equal(ctx.rop3Shell.leaf.kind, 'timeline');
  assert.equal(ctx.rop3Shell.menu.paper.paperMot, 13, 'skipped menu animation settles the timeline paper at 13');
  const latchResult = ctx.rop3NbKey(0x33, 'key');
  assert.equal(latchResult, 'queued');
  ctx.rop3GameMenuSlice();
  await live.flush();
  const first = {
    leaf: ctx.rop3Shell.leaf.kind,
    plan: argsSeen().leaf?.kind ?? null,
    textRows: draws.filter((d) => d.kind === 'hftext').length,
    paper: ctx.rop3Shell.menu.paper.paperMot,
  };
  assert.equal(first.leaf, 'opt', 'held 3 switches the timeline tab to options');
  assert.equal(first.plan, 'opt', 'the same frame paints the options plan, not a blank sheet');
  assert.equal(first.textRows, 4, 'the same frame draws all four option rows (native HF text draws)');
  assert.equal(first.paper, 13, 'paper stays settled at 13');
});

test('S06-10: rop3PreGameTimeLineSlice re-reads liveLeaf after rop3NbHoldStep to avoid painting stale timeline on deferred close', async () => {
  let painted = false;
  const leaf = { kind: 'timeline', paper: { paperMot: 0 } };
  const ctx = {
    rop3Shell: { leaf },
    rop3PreGameTimeLineBusy: false,
    rop3WallNow: () => 1000,
    rop3NbHoldStep: () => {
      ctx.rop3Shell.leaf = null;
    },
    rop3NbLeafPlan: () => ({ kind: 'nb', describe: () => [] }),
    rop3: {
      paintCollectionFrame: async () => {
        painted = true;
        return { paperMot: 0 };
      },
    },
    canvas: { dataset: {} },
    rop3NotebookTextOf: () => '',
    rop3Catalogs: null,
  };
  vm.runInContext(`${fnSource('rop3PreGameTimeLineSlice')}\nglobalThis.slice = rop3PreGameTimeLineSlice;`, vm.createContext(ctx));
  const res = ctx.slice();
  assert.equal(res, undefined, 'slice returns undefined when timeline closed in holdStep');
  assert.equal(painted, false, 'paintCollectionFrame must not be called after timeline closed in holdStep');
});
});

// --- tests/rop3-s06-timeline.test.js ---
await __suiteDescribe("rop3-s06-timeline", async () => {
/** S06 — timeline script position (op106) and its original viewport bug. */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const {
  nbTimeLineOpen, nbTimeTimeSetCurPage, nbTimeLineKey, nbTimeLineLatchAfterPress, nbTimeLineHoldFrame,
  nbTimeLineTap, describeRoP3TimeLineNative,
} = NB;

function session() {
  const s = new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP3_PACK, clearCount: 0,
  });
  s.mapId = 0;
  return s;
}

test('S06-20: op106 writes the native opening position (_iTimeCharCurIdx/_iTimeTimeCurIdx)', () => {
  const s = session();
  s._executeSwitch(106, [0, 3, 0], { chunkId: 1, offset: 579 });
  assert.equal(s.game.timeCharCurIdx, 0, 'TimeLine_setTimeLine writes r0 @0x522bc');
  assert.equal(s.game.timeTimeCurIdx, 3, 'and r1 @0x522c4');
  const open = nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  assert.equal(open.timeMenu.cur, 3, 'TimeLine_Init @0x54e00 opens at the scripted row');
  s._executeSwitch(106, [1, 30, 116], { chunkId: 8, offset: 31 });
  assert.equal(s.game.timeCharCurIdx, 1);
  assert.equal(s.game.timeTimeCurIdx, 30, 'every later script entry resets the opening position');
});

test('S06-21: the original viewport test uses the character index against 27 (original bug, reproduced)', () => {
  const st = {
    quick: false, timeCurIdx: 30, charCurIdx: 0, timeStart: 0,
    timeMenu: { cur: 30, count: 33, perPage: 6 }, charMenu: { cur: 0 },
    cm: [[7, 0], [5, 0]],
  };
  nbTimeTimeSetCurPage(st, 1, 0, 0);
  assert.equal(st.timeStart, 28, 'TimeLine_timeSetCurPage @0x53f9c compares charCurIdx <= 27, so time 30 starts at 28');
  st.timeCurIdx = 31;
  nbTimeTimeSetCurPage(st, 1, 0, 0);
  assert.equal(st.timeStart, 29, 'time 31 starts at 29 (beyond the last legal row)');
});

test('S06-08: timeline keyboard navigation preserves script position (_iTimeCharCurIdx/_iTimeTimeCurIdx)', () => {
  // Native TimeLine_setTimeLineData @0x522d8 writes script position via TimeLine_setTimeLine @0x522bc/0x522c4.
  // TimeLine_Init @0x54e00 reads _iTimeCharCurIdx and _iTimeTimeCurIdx.
  // TimeLine_charSetCurPage @0x52a0c and TimeLine_timeSetCurPage @0x53f74 only update MenuFrame cursors.
  const s = session();
  s._executeSwitch(106, [0, 3, 0], { chunkId: 1, offset: 579 });
  assert.equal(s.game.timeCharCurIdx, 0);
  assert.equal(s.game.timeTimeCurIdx, 3);

  const tl = nbTimeLineOpen({ quick: false, charCurIdx: s.game.timeCharCurIdx, timeCurIdx: s.game.timeTimeCurIdx });
  assert.equal(tl.charMenu.cur, 0);
  assert.equal(tl.timeMenu.cur, 3);

  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl } };
  const context = hostContext(3, {
    performance,
    canvas: { dataset: {} },
    rop3Shell: { leaf },
    rop3: { session: s },
    rop3NbHold: null,
    isMovingPaperMot: () => false,
    nbTimeLineKey: NB.nbTimeLineKey,
    nbTimeLineLatchAfterPress: NB.nbTimeLineLatchAfterPress,
    nbTimeLineHoldFrame: NB.nbTimeLineHoldFrame,
    rop3NbPublish: () => {},
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);

  // Navigate RIGHT (-4 / 0x36): latches deferred move, executed during Process (rop3NbHoldStep)
  const res = context.rop3NbKey(-4, 'key');
  assert.equal(res, 'queued');
  context.rop3NbHoldStep(1000);
  assert.equal(tl.charMenu.cur, 1, 'menu cursor moves to character 1');
  assert.equal(s.game.timeCharCurIdx, 0, 'script char position remains 0 (not overwritten by UI navigation)');
  assert.equal(s.game.timeTimeCurIdx, 3, 'script time position remains 3');

  // Reopening timeline restores the last scripted position, not the navigated cursor
  const reopened = nbTimeLineOpen({ quick: false, charCurIdx: s.game.timeCharCurIdx, timeCurIdx: s.game.timeTimeCurIdx });
  assert.equal(reopened.charMenu.cur, 0, 'reopens at script column 0');
  assert.equal(reopened.timeMenu.cur, 3, 'reopens at script row 3');
});

test('S12-01: timeline keyboard navigation in rop3NbKey does not overwrite script-owned opening position (TimeLine_setTimeLine @0x522a8, TimeLine_Init @0x54e00)', () => {
  const s = session();
  s._executeSwitch(106, [0, 3, 0], { chunkId: 1, offset: 579 });
  assert.equal(s.game.timeCharCurIdx, 0);
  assert.equal(s.game.timeTimeCurIdx, 3);

  const tl = nbTimeLineOpen({ quick: false, charCurIdx: s.game.timeCharCurIdx, timeCurIdx: s.game.timeTimeCurIdx });
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl } };
  const context = hostContext(3, {
    rop3: { session: s },
    rop3Shell: { leaf, menu: null },
    rop3NbHold: null,
    isMovingPaperMot: () => false,
    nbTimeLineKey,
    nbTimeLineLatchAfterPress,
    nbTimeLineHoldFrame,
    rop3NbPublish: () => {},
    rop3WallNow: () => 1000,
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);

  // Navigate right (queued for KeyProc per S12-06) and down in the timeline
  context.rop3NbKey(-4, 'key'); // ArrowRight
  context.rop3NbHoldStep(1000); // KeyProc consumes horizontal move
  context.rop3NbKey(-2, 'key'); // ArrowDown (vertical moves immediately)

  assert.equal(tl.charMenu.cur, 1, 'browsing moved to character column 1');
  assert.equal(tl.timeMenu.cur, 4, 'browsing moved to time row 4');

  // Script-owned saved position bytes must remain untouched (TimeLine_setTimeLine @0x522a8 / 0x522bc / 0x522c4)
  assert.equal(s.game.timeCharCurIdx, 0, 'script-owned charCurIdx preserved across keyboard navigation');
  assert.equal(s.game.timeTimeCurIdx, 3, 'script-owned timeCurIdx preserved across keyboard navigation');

  // Reopening timeline initializes from script-owned bytes (TimeLine_Init @0x54e20, 0x54e60)
  const reopened = nbTimeLineOpen({ quick: false, charCurIdx: s.game.timeCharCurIdx, timeCurIdx: s.game.timeTimeCurIdx });
  assert.equal(reopened.charMenu.cur, 0, 'reopens at script-owned character column 0');
  assert.equal(reopened.timeMenu.cur, 3, 'reopens at script-owned time row 3');
});

test('S12-02: overscrolled timeline cell shows description 13 from aliased _iGmPaperSprMot (TimeLine_drawTimeLine @0x54cbc, original bug)', () => {
  const st = {
    quick: false, charStart: 1, timeStart: 29,
    charMenu: { cur: 0 }, timeMenu: { cur: 0 },
    cm: [[0, 0], [0, 0]],
  };
  // Tap the bottom cell of the 3rd visible column (act 15026: TimeLine_checkTouchPoint @0x55fa4)
  const tapRes = nbTimeLineTap(st, 15026);
  assert.deepEqual(tapRes, { kind: 'cursor', col: 3, row: 34 });
  assert.equal(st.charMenu.cur, 3);
  assert.equal(st.timeMenu.cur, 34);

  // TimeLine_drawTimeLine @0x54cbc reads _iTimeLData[3*33 + 34 = 133], which aliases _iGmPaperSprMot @0xbcd4d.
  // With settled menu paper motion 13 (0xd), it draws TimeLineDsc:13.
  const calls = describeRoP3TimeLineNative({
    st, paperMot: 13, data: new Array(132).fill(0xff), charOn: () => 1, textLen: () => 0, maxFrame: () => 1, lcd: () => 0,
  });
  const dscCall = calls.find(c => c[0] === 'ItemData_DrawTextAnchor');
  assert.ok(dscCall, 'description text drawn');
  assert.equal(dscCall[5], 'TimeLineDsc:13', 'reproduces native reading byte 133 as paper motion 13');
});

test('S12-V01: out-of-game timeline uses td/T_D_MM touch bank and dispatches tab taps without throwing (MainMenu_loadRes @0x711dc, TimeLine_OnMsgOpen @0x54ef4)', () => {
  // Out-of-game timeline reached from cold-options route retains td/T_D_MM touch bank.
  // MainMenu_loadRes @0x711dc loads td/T_D_MM; TimeLine_OnMsgOpen @0x54ef4 attaches pages 12 & 13.
  // Shipped MM-bank behavior:
  // - (35, 20), (10, 65), (200, 316), (221, 389) hit page 12 act 15000 -> open characters
  // - (120, 200) hits page 13 act 15006 -> leaves cursor [0, 0]
  // - (120, 230) hits page 13 act 15013 -> selects cursor [0, 4]
  // In the port, rop3NbTap must use td/T_D_MM when rop3Shell.menu is null, and must not throw.
  const root = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
  const shellRecords = JSON.parse(fs.readFileSync(path.join(root, 'public', 'assets3', 'shell-records.json'), 'utf8'));
  const touchLayouts = loadTouchLayouts(shellRecords);

  const tl = nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 0 });
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl }, paper: { paperMot: 0xd } };
  let preGameTabSelected = null;

  const context = hostContext(3, {
    canvas: { dataset: {} },
    rop3Shell: { leaf, menu: null },
    rop3GameStarted: false,
    rop3TouchLayouts: touchLayouts,
    rop3BankAct: (bank, page, lx, ly) => {
      const pg = touchLayouts?.[bank]?.pages?.[page];
      if (!pg || !Array.isArray(pg.zones)) return -1;
      const ox = pg.originX ?? 0;
      const oy = pg.originY ?? 0;
      const z = pg.zones.find((zn) => lx - ox >= zn.x1 && lx - ox < zn.x2 && ly - oy >= zn.y1 && ly - oy < zn.y2);
      return z ? z.act : -1;
    },
    rop3NbPublish: () => {},
    rop3PreGameSelectTab: (tab, via) => { preGameTabSelected = { tab, via }; return `pregame:tab:${tab}`; },
    rop3OpenTabLeaf: () => { throw new Error('rop3OpenTabLeaf should not be called when rop3Shell.menu is null'); },
    isMovableSelect: () => true,
    rop3SelectPopupLive: () => false,
    nbTimeLineTap,
  });
  vm.runInContext(fnSource('rop3NbTap'), context);

  // Taps at (35, 20), (10, 65), (200, 316), (221, 389) open characters via act 15000 -> tab 0
  const charPoints = [[35, 20], [10, 65], [200, 316], [221, 389]];
  for (const [x, y] of charPoints) {
    preGameTabSelected = null;
    const res = context.rop3NbTap(x, y);
    assert.equal(res, 'pregame:tab:0', `(${x}, ${y}) must open characters tab (0)`);
    assert.deepEqual(preGameTabSelected, { tab: 0, via: 'tap:15000' });
  }

  // Tap at (120, 200) hits act 15006, leaves cursor [0, 0]
  tl.charMenu.cur = 0;
  tl.timeMenu.cur = 0;
  tl.charStart = 0;
  context.rop3NbTap(120, 200);
  assert.equal(tl.charMenu.cur, 0, '(120, 200) leaves char column at 0');
  assert.equal(tl.timeMenu.cur, 0, '(120, 200) leaves time row at 0');

  // Tap at (120, 230) hits act 15013, selects cursor [0, 4]
  tl.charMenu.cur = 0;
  tl.timeMenu.cur = 0;
  tl.charStart = 0;
  context.rop3NbTap(120, 230);
  assert.equal(tl.charMenu.cur, 0, '(120, 230) selects char column 0');
  assert.equal(tl.timeMenu.cur, 4, '(120, 230) selects time row 4');
});

test('S12-V02: out-of-game timeline content appears on frame 1 when paper settles to 13 (TimeLine_Render @0x58fa0, GameMenu_drawDefaultBg @0x56a3c)', async () => {
  // TimeLine_Render @0x58fa0 calls GameMenu_drawDefaultBg @0x58fc4 before
  // reading paper motion at 0x58fd0.
  // GameMenu_drawDefaultBg @0x56a3c advances GameMenu_drawPaper(1):
  // With shipped SPR_GM_P_T action 9, max-frame is 1.
  // Frame 0 ends at 9 without content (calls = [GameMenu_drawDefaultBg]).
  // Frame 1 advances motion 9 to 13, and in the SAME frame TimeLine_drawTimeLine @0x59038 draws content.
  const { boot } = await bootPack3();
  const paper = createPaperMachine({ inGame: () => false, skipAnim: () => false });
  paper.changePaperState(9);
  const tl = nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 0 });
  const describe = ({ paperMot, maxFrame, lcd }) => describeRoP3TimeLineNative({
    st: tl, paperMot: paperMot(), data: new Array(132).fill(0xff), charOn: () => 1, textLen: () => 0, maxFrame, lcd,
  });

  // Frame 0: paper motion remains 9, no content
  const f0 = await boot.paintCollectionFrame({ paper, describe, advanceDefaultBg: true, mainSel: 2, text: () => '' });
  assert.equal(f0.paperMot, 9);
  assert.equal(f0.calls.some((c) => c[0] === 'DM_FillRect'), false, 'frame 0 has no timeline content');

  // Frame 1: paper motion settles 9 -> 13, content is drawn immediately on frame 1
  const f1 = await boot.paintCollectionFrame({ paper, describe, advanceDefaultBg: true, mainSel: 2, text: () => '' });
  assert.equal(f1.paperMot, 13, 'frame 1 paper motion settles to 13');
  assert.equal(f1.calls.some((c) => c[0] === 'DM_FillRect'), true, 'S12-V02: frame 1 must draw timeline content');
});

test('S12-V02: mainSel alone does not advance the default background (SysMenu_Render @0x57018, 0x5702c)', async () => {
  // The implicit `|| mainSel === 2` fallback also selected rop3PreGameSysSlice,
  // changing the unrelated System-menu row timing. Only the explicit timeline
  // flag may advance the default background before describe.
  const { boot } = await bootPack3();
  const paper = createPaperMachine({ inGame: () => false, skipAnim: () => false });
  paper.changePaperState(9);
  let cm = { action: 1, cell: 0 };
  const describe = ({ paperMot, maxFrame, lcd }) => {
    const sys = describeRoP3SysLeaf({ paperMot: paperMot(), curSel: 0, labels: ['a', 'b', 'c', 'd'], cm, maxFrame, lcd });
    cm = sys.cm;
    return [['GameMenu_drawDefaultBg'], ...sys.draws];
  };
  const rows = (frame) => frame.calls.filter((c) => c.kind === 'hftext').length;

  const f0 = await boot.paintCollectionFrame({ paper, describe, mainSel: 2, text: () => '' });
  assert.equal(f0.paperMot, 9);
  assert.equal(rows(f0), 0, 'frame 0 (motion 9) draws no rows');
  const f1 = await boot.paintCollectionFrame({ paper, describe, mainSel: 2, text: () => '' });
  assert.equal(f1.paperMot, 13, 'frame 1 settles the paper to 13');
  assert.equal(rows(f1), 0, 'mainSel 2 must not advance the background before describe');
  const f2 = await boot.paintCollectionFrame({ paper, describe, mainSel: 2, text: () => '' });
  assert.equal(rows(f2), 4, 'rows appear on the frame after the paper settled');
});
});

// --- tests/rop3-s07-r2-07-keyword-latch-boundary.test.js ---
await __suiteDescribe("rop3-s07-r2-07-keyword-latch-boundary", async () => {
/**
 * S07-R2-07: Collection keyword OK and cancel bypass the native pending-key/Process boundary.
 *
 * Native reference:
 * - KeywordMenu_KeyPressed @0x6b958:
 *   Accepts a press only when _iKeyCode == -9999. Stores key and timestamp.
 *   -5 (OK) and -16 (CLR) perform no immediate screen transition.
 * - KeywordMenu_KeyReleased @0x6b7ec:
 *   Writes -9999 to _iKeyCode and clears timestamp to 0.
 * - KeywordMenu_Proc @0x6d0a0 -> KeywordMenu_KeyProc @0x6cdfc:
 *   Runs during Process before Render.
 *   -16 -> KeywordMenu_KeyClear (returns to CollMain);
 *   -5 / ASCII '5' -> if count > 0, KeywordDscMenu_OnMsgOpen;
 *   empty -9999 returns immediately.
 */


function setupKeywordCollectionContext() {
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const coll = NB.nbCollCreate();
  NB.nbCollOpen(coll, true, { char: 0, ending: 0, keyword: 0 });
  const cs = {
    view: 'KeywordMenu',
    kw,
    coll,
    bag: [],
    cashRec: { cash: [0, 0, 0, 0, 0], collItem: [] },
  };

  const viewsVisited = [];
  const context = hostContext(3, {
    performance,
    rop3Shell: { collection: cs },
    rop3CollHold: null,
    rop3NbHold: null,
    rop3Mini: null,
    rop3: { startPaperMot: () => 0x11, session: { game: {} } },
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    nbCollKey: NB.nbCollKey,
    nbCollOpen: NB.nbCollOpen,
    rop3CollSetView: (v) => {
      viewsVisited.push(v);
      cs.view = v;
    },
    rop3CollPublish: () => {},
    rop3CloseCollection: () => 'closed',
    rop3WallNow: () => 1000,
  });

  vm.runInContext(fnSource('rop3CollKey'), context);
  vm.runInContext(fnSource('rop3CollHoldStep'), context);
  vm.runInContext(fnSource('rop3CollKeyRelease'), context);

  return { context, cs, viewsVisited };
}

test('S07-R2-07: Quick OK followed by release before Process does NOT open keyword detail', () => {
  const { context, cs, viewsVisited } = setupKeywordCollectionContext();

  // Press OK (-5)
  const res = context.rop3CollKey(-5, 'key:OK');
  assert.equal(res, 'queued', 'Pressing OK must latch queued key without opening screen');
  assert.equal(cs.view, 'KeywordMenu', 'View must remain KeywordMenu immediately after key press');
  assert.equal(viewsVisited.length, 0, 'rop3CollSetView must not be called on key press');

  // Release OK before Process
  context.rop3CollKeyRelease();
  assert.equal(context.rop3CollHold, null, 'rop3CollKeyRelease must clear hold');

  // Process runs (rop3CollHoldStep)
  context.rop3CollHoldStep(1050);
  assert.equal(cs.view, 'KeywordMenu', 'View must remain KeywordMenu when released before Process');
  assert.equal(viewsVisited.length, 0, 'No screen change must occur');
});

test('S07-R2-07: Held OK across Process opens keyword detail (keyworddsc)', () => {
  const { context, cs, viewsVisited } = setupKeywordCollectionContext();

  // Press OK (-5)
  const res = context.rop3CollKey(-5, 'key:OK');
  assert.equal(res, 'queued');
  assert.equal(cs.view, 'KeywordMenu');

  // Process runs while key is still held
  context.rop3CollHoldStep(1050);
  assert.equal(cs.view, 'keyworddsc', 'Held OK must open keyworddsc at Process');
  assert.deepEqual(viewsVisited, ['keyworddsc']);
});

test('S07-R2-07: Quick CLR followed by release before Process does NOT exit to collection main', () => {
  const { context, cs, viewsVisited } = setupKeywordCollectionContext();

  // Press CLR (-16)
  const res = context.rop3CollKey(-16, 'key:CLR');
  assert.equal(res, 'queued', 'Pressing CLR must latch queued key without opening screen');
  assert.equal(cs.view, 'KeywordMenu');
  assert.equal(viewsVisited.length, 0);

  // Release CLR before Process
  context.rop3CollKeyRelease();
  assert.equal(context.rop3CollHold, null);

  // Process runs
  context.rop3CollHoldStep(1050);
  assert.equal(cs.view, 'KeywordMenu', 'View must remain KeywordMenu when released before Process');
  assert.equal(viewsVisited.length, 0);
});

test('S07-R2-07: Held CLR across Process returns to collection main', () => {
  const { context, cs, viewsVisited } = setupKeywordCollectionContext();

  // Press CLR (-16)
  const res = context.rop3CollKey(-16, 'key:CLR');
  assert.equal(res, 'queued');
  assert.equal(cs.view, 'KeywordMenu');

  // Process runs while key is still held
  context.rop3CollHoldStep(1050);
  assert.equal(cs.view, 'main', 'Held CLR must return to main at Process');
  assert.deepEqual(viewsVisited, ['main']);
});

test('S07-R2-07: Second key is rejected while a key is latched', () => {
  const { context, cs } = setupKeywordCollectionContext();

  // Press OK (-5)
  context.rop3CollKey(-5, 'key:OK');
  assert.notEqual(context.rop3CollHold, null);

  // Second key press (e.g. DOWN -2) while OK is latched
  const res2 = context.rop3CollKey(-2, 'key:down');
  assert.equal(res2, 'latched', 'Second key must be rejected while key is latched');
  assert.equal(cs.kw.mm.cur, 0, 'Cursor must not move on rejected key');
});
});

// --- tests/rop3-s08-leaf-digit-tabs.test.js ---
await __suiteDescribe("rop3-s08-leaf-digit-tabs", async () => {
/** S08-11: 1/3 stay live while the Options/System main sheet is mounted.
 *
 *  Native OptMainMenu_KeyPressed 0x59da0: the 0x31/0x33 table entries reach
 *  0x59ef4 (save changed settings) then GameMenu_LeftRight @0x59f00.
 *  SysMenu_KeyPressed 0x59600: the same digits reach GameMenu_LeftRight after
 *  the moving-paper gate. GameMenu_LeftRight 0x56318 remaps 1/3 to LEFT/RIGHT,
 *  wraps the five-tab cursor (0x56348) and opens the resulting leaf (0x56390).
 *
 *  The port's DOM keydown only forwarded unmapped digits when NO leaf was
 *  open (`rop3Shell.menu && !rop3Shell.leaf`), so a mounted Options/System
 *  sheet never saw them even though menuKey already implements the arm.
 *
 *  This test executes the REAL keydown callback extracted from app.js with the
 *  shell snapshots and reads which key the menu seam received.
 */


const callback = listenerSource('keydown', 'rop3SkipEntryAllows');

function press(key, shell) {
  const calls = [];
  const context = vm.createContext({
    gate: { isCurrent: () => true },
    token: 7,
    rop3InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop3Host: {
      audio: { noteGesture() {} },
      saves: { quickSavePopup: null },
      menu: { handleKey: (k) => { calls.push(k); return `key:${k}`; } },
    },
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: shell,
    rop3: { session: { snapshot: () => ({ error: false, wait: null }) } },
    rop3RoomKeyGateOpen: () => true,
    canvas: { dataset: {} },
    rop3Session: { hudKey() {} },
    rop3IdleCursorReset: () => 'idle',
  });
  const event = { key, preventDefault() {}, stopPropagation() {}, target: null };
  vm.runInContext(`(${callback})`, context)(event);
  return { calls, dataset: context.canvas.dataset };
}

test('a mounted System main sheet receives the 1/3 tab keys', () => {
  const sys = press('3', { menu: { tab: 4 }, leaf: { kind: 'sys', cursor: 0 } });
  assert.deepEqual(sys.calls, ['3']);
  assert.equal(sys.dataset.rop3SoftkeyTap, 'key:3:key:3');
});

test('a mounted Options main sheet receives the 1/3 tab keys', () => {
  const opt = press('1', { menu: { tab: 3 }, leaf: { kind: 'opt', st: { page: 'main' }, cursor: 0 } });
  assert.deepEqual(opt.calls, ['1']);
});

test('the parent strip still receives the digits; sub-leaves stay outside the arm', () => {
  const strip = press('1', { menu: { tab: 0 }, leaf: null });
  assert.deepEqual(strip.calls, ['1']);
  const help = press('1', { menu: { tab: 4 }, leaf: { kind: 'sys', subLeaf: 'help' } });
  assert.deepEqual(help.calls, []);
});
});

// --- tests/rop3-s10-r2-08-keyword-action-dispatch.test.js ---
await __suiteDescribe("rop3-s10-r2-08-keyword-action-dispatch", async () => {
/** S10-08: Keyword-reference close, confirm and tab keys run before the native frame dispatcher.
 *
 * Native ELF libroomofprey3.arm32:
 *  - KeywordMenu_KeyPressed @0x6b958:
 *    0x6b978-0x6b988 compares _iKeyCode with -9999 and rejects if already occupied.
 *    0x6b9a0 stores _iKeyCode and 0x6b9a8 stores MC_knlCurrentTime.
 *    0x6b9ac-0x6b9b0: jump table branches to pressUDLRKey @0x6baac only for direction keys (-4..-1).
 *    CLR (-16), OK (-5), and tab keys ('1'/'3') return with the action still pending.
 *  - KeywordMenu_KeyReleased @0x6b7ec:
 *    0x6b818-0x6b81c zeroes the time and clears _iKeyCode to -9999.
 *    A key release before KeyProc cancels the pending action.
 *  - KeywordMenu_KeyProc @0x6cdfc:
 *    Frame dispatcher handles CLR at 0x6cff0, OK at 0x6cf6c, and tab keys at 0x6d028,
 *    clearing _iKeyCode back to -9999.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: KeywordMenu_KeyPressed latches non-direction keys; KeyReleased cancels; KeyProc executes', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x6b978, 0xe3e03c27, 'KeyPressed: mvn r3, #0x2700'],
    [0x6b97c, 0xe243300e, 'KeyPressed: sub r3, r3, #0xe (-9999)'],
    [0x6b988, 0xe1520003, 'KeyPressed: cmp r2, r3 (check if _iKeyCode occupied)'],
    [0x6b9a0, 0xe5865000, 'KeyPressed: str r5, [r6] (latch key into _iKeyCode)'],
    [0x6b9b0, 0x908ff103, 'KeyPressed: addls pc, pc, r3, lsl #2 (direction jump table)'],
    [0x6b818, 0xe1c040f0, 'KeyReleased: strd r4, r5, [r0] (zero time)'],
    [0x6b81c, 0xe5812000, 'KeyReleased: str r2, [r1] (reset _iKeyCode to -9999)'],
    [0x6b824, 0xea00917b, 'KeyReleased: b 0x8fe18 <stuInitActCode>'],
    [0x6ce40, 0x908ff103, 'KeyProc: addls pc, pc, r3, lsl #2 (KeyProc dispatcher)'],
    [0x6cff0, 0xe59f30a0, 'KeyProc: CLR arm entry'],
    [0x6cf6c, 0xe59f311c, 'KeyProc: OK arm entry'],
    [0x6d028, 0xe59f306c, 'KeyProc: tab arm entry'],
  ];
  for (const [addr, w, why] of pins) {
    assert.equal(BIN.readUInt32LE(addr) >>> 0, w >>> 0, `@0x${addr.toString(16)}: ${why}`);
  }
});

function createKeywordHostContext() {
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw } };
  const actions = {
    closed: null,
    viewSet: null,
    tabSwitched: null,
  };
  const context = hostContext(3, {
    performance,
    rop3Shell: { leaf },
    rop3NbHold: null,
    rop3CollHold: null,
    rop3Mini: null,
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    rop3NbPublish: () => {},
    rop3CloseLeaf: (why) => { actions.closed = why; },
    rop3NbSetView: (_l, v) => { actions.viewSet = v; },
    rop3LeafLeftRight: (left) => { actions.tabSwitched = left; },
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);
  return { context, kw, leaf, actions };
}

test('S10-08: CLR key down latches pending close; release before KeyProc cancels close', () => {
  const { context, actions } = createKeywordHostContext();

  // CLR keydown (-16) returns 'queued' and sets rop3NbHold
  const r = context.rop3NbKey(-16, 'key:Escape');
  assert.equal(r, 'queued', 'CLR keydown returns queued without executing');
  assert.equal(actions.closed, null, 'CLR keydown does not close leaf synchronously');
  assert.notEqual(context.rop3NbHold, null, 'CLR keydown creates hold latch');
  assert.equal(context.rop3NbHold.key, -16);
  assert.equal(context.rop3NbHold.action, 'close');

  // A second key while pending is rejected
  const r2 = context.rop3NbKey(-1, 'key:ArrowUp');
  assert.equal(r2, 'latched', 'second key is rejected while action is pending');

  // Key release before KeyProc clears the latch and cancels the close
  context.rop3NbKeyRelease();
  assert.equal(context.rop3NbHold, null, 'rop3NbKeyRelease clears hold latch');

  // Frame dispatcher (KeyProc) runs: leaf remains open because latch was cleared
  context.rop3NbHoldStep(100);
  assert.equal(actions.closed, null, 'KeyProc does not close leaf after release-before-frame cancellation');
});

test('S10-08: uncancelled CLR, OK, and tab keys execute on KeyProc frame', () => {
  // Test CLR execution on KeyProc frame
  {
    const { context, actions } = createKeywordHostContext();
    context.rop3NbKey(-16, 'key:Escape');
    assert.equal(actions.closed, null);
    context.rop3NbHoldStep(100);
    assert.equal(actions.closed, 'key:-16', 'KeyProc frame executes close when uncancelled');
    assert.equal(context.rop3NbHold, null, 'KeyProc clears hold latch');
  }

  // Test OK execution on KeyProc frame
  {
    const { context, actions } = createKeywordHostContext();
    context.rop3NbKey(-5, 'key:Enter');
    assert.equal(actions.viewSet, null);
    context.rop3NbHoldStep(100);
    assert.equal(actions.viewSet, 'keyworddsc', 'KeyProc frame executes dsc view change when uncancelled');
    assert.equal(context.rop3NbHold, null, 'KeyProc clears hold latch');
  }

  // Test Tab key ('1' = 0x31) execution on KeyProc frame
  {
    const { context, actions } = createKeywordHostContext();
    context.rop3NbKey(0x31, 'key:1');
    assert.equal(actions.tabSwitched, null);
    context.rop3NbHoldStep(100);
    assert.equal(actions.tabSwitched, true, 'KeyProc frame executes tab switch when uncancelled');
    assert.equal(context.rop3NbHold, null, 'KeyProc clears hold latch');
  }
});

test('S10-08: collection tab key 1/3 consumes non-repeat latch on KeyProc frame (native KeyProc 0x6d028 -> -9999)', () => {
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 0, categoryOf: () => 0 });
  let collPublished = 0;
  const context = hostContext(3, {
    rop3: { startPaperMot: () => 0x11 },
    rop3Shell: { collection: { view: 'KeywordMenu', kw } },
    rop3CollHold: null,
    rop3CollPublish: () => { collPublished += 1; },
    rop3CollSetView: () => {},
    rop3CloseCollection: () => 'close',
    rop3WallNow: () => 1000,
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
  });
  vm.runInContext(fnSource('rop3CollHoldStep'), context);
  vm.runInContext(fnSource('rop3CollKey'), context);

  // Press digit '1' in collection: returns 'none' and latches hold
  const latch = NB.nbKeywordLatchAfterPress(kw, 0x31, 1000);
  assert.equal(latch.action, 'none');
  context.rop3CollHold = { ...latch, view: 'KeywordMenu' };

  // While held before KeyProc, another key is refused as latched
  assert.equal(context.rop3CollKey(-16, 'key:Escape'), 'latched');

  // KeyProc frame runs: non-repeat action is consumed and latch cleared (ARM replay -9999)
  context.rop3CollHoldStep(1050);
  assert.equal(context.rop3CollHold, null, 'KeyProc clears non-repeat action latch');

  // Second key can now act even while first key is held
  assert.equal(context.rop3CollKey(-16, 'key:Escape'), 'queued', 'the CLR is accepted after the KeyProc frame (unified S12-06 / S07-R2-07 queued latch)');
});
});

// --- tests/rop3-s11-01-notice-tap-render-dispatch.test.js ---
await __suiteDescribe("rop3-s11-01-notice-tap-render-dispatch", async () => {
/** S11-01 (round-2 review) — a notice tap latched with act -1 still reaches
 *  QuickMenu_checkTouchPoint at the render tail.
 *
 *  Native re-derivation (guest3.arm32):
 *   - MainFrame_PointPress @0x6e464 calls stuOnEvent @0x6e498, which writes the
 *     matched act to stu_info+0x10 (@0x8fda4) or -1 on a miss (@0x8fd74), and
 *     latches the point via MainFrame_setTouchPoint @0x6e0f4 while signed X <= 0.
 *   - QuickMenu_Render @0x89c84 calls stuExistActCode @0x8fdd8 (`adds
 *     r0,r0,#1` -> nonzero when the act is not -1). When it is zero, @0x89d08
 *     calls MainFrame_isTouchState @0x6e198, which is touchmode && stored signed
 *     X >= 0 (@0x6e1bc-@0x6e1c4). BOTH arms tail-branch to
 *     QuickMenu_checkTouchPoint @0x89c94 (pop {r4,r5,r6,lr}; b @0x87af8).
 *   - QuickMenu_checkTouchPoint @0x87af8 tests EventMgr_isNtPopup @0x41a04
 *     before the act switch (state 0 @0x87c04-@0x87c0c, states 1/2
 *     @0x87b48-@0x87b50) and dispatches MainFrame_KeyPressed(-5) @0x87ba0 for a
 *     result notice regardless of the latched act.
 *   - StuGetActCode @0x8fdb8 returns the act stuOnEvent stored; a latched -1 is
 *     a miss, so the switch must not re-derive an act from the older latched
 *     coordinates.
 *
 *  The port's src/app.js rop3QuickMenuSlice used to clear the latches and then
 *  require `act !== -1`, dropping every notice touch and every latched miss.
 *  This test drives the real host path: session menuTap -> rop3DeferQmTap ->
 *  rop3QuickMenuSlice -> rop3LeafTap -> rop3QmExec/rop3QmKeyNative with the real
 *  rop3QmTap/rop3QmKey and the real T_D_IG layouts.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const layouts = loadTouchLayouts(readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json')));

function harness({ notice }) {
  const q = {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], sel: 0, cur0: 0, held6: 0,
    init8: 0, state: 1, anim: 0, frame: 0, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0,
    mergeItem: -1, partner: -1, cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const leaf = { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 };
  const shell = { leaf };
  const keys = [];
  const used = [];
  const closed = [];
  const session = {
    wait: notice ? 'popup' : null,
    popup: notice ? { type: 0, itemId: 6 } : null,
    game: { itemSlots: [...q.bag] },
    mainFrameProcess: () => 1,
    confirmItemUseSlot: (...args) => used.push(args),
    setItemCursor: () => {},
    initUseChar: () => {},
    setCursorMot: () => {},
    dismissPopup: () => { session.popup = null; session.wait = null; },
    confirmItemMerge: () => null,
    confirmItemDisassemble: () => null,
    confirmItemTransfer: () => ({ transferred: false, notice: 0 }),
    menuTap(lx, ly) { return context.rop3DeferQmTap(lx, ly); },
  };
  const dataset = {};
  const rop3 = {
    session,
    paintQuickMenu: async () => ({ calls: [] }),
  };
  const context = vm.createContext({
    canvas: { dataset }, rop3Shell: shell, rop3, rop3TouchLayouts: layouts,
    rop3QmBusy: false, rop3SelectFrameNo: 0,
    rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
    rop3ShellText: () => 'A',
    rop3ShellCatalog: (fn, id) => fn(id),
    getRoP3ItemName: (id) => `Item ${id}`, getRoP3ItemDsc: () => 'D', getCharName: () => 'C', getCharJob: () => 'J',
    getKeywordSubect: () => 'K', getProfileSubect: () => 'P',
    rop3QmTap, rop3QmKey, rop3QmCount, rop3QmSetState,
    rop3QmClose: (via) => { closed.push(via); shell.leaf = null; return 'closed'; },
    rop3QmMergeDisasmSuc: () => {},
    rop3ChangeHandCursor: () => {},
    rop3ItemData: { itemById: new Map(), recipeById: new Map(), disasmById: new Map() },
    rop3ItemEventOccur: false, rop3GameStarted: true,
    ROP3_QM_TD_PAGES,
  });
  for (const name of ['rop3QmCtx', 'rop3QmExec', 'rop3QmKeyNative', 'rop3BankAct', 'rop3LeafTap',
    'rop3DeferQmTap', 'rop3QuickMenuSlice']) {
    vm.runInContext(fnSource(name), context);
  }
  const nativeKey = context.rop3QmKeyNative;
  context.rop3QmKeyNative = (key, via) => { keys.push(key); return nativeKey(key, via); };
  rop3QmOpen(q, 1, 1, { disasmOf: () => -1 });
  // State 2 (merge/disasm page) holds the result notice on pages 4/6; on the
  // shipped T_D_IG layout (120,18) hits OK and (120,160) has no zone.
  rop3QmSetState(q, 2, 0, { disasmOf: () => -1 });
  return { q, leaf, shell, session, dataset, keys, used, closed, context };
}

const settle = () => new Promise((done) => setTimeout(done, 50));

test('S11-01 native words: the render tail dispatches on an act OR a pending point', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(BIN.readUInt32LE(0x89c8c), 0x0a00001d, 'no act code -> beq MainFrame_isTouchState @0x89d08');
  assert.equal(BIN.readUInt32LE(0x89d08), 0xebff9122, 'bl MainFrame_isTouchState @0x89d08');
  assert.equal(BIN.readUInt32LE(0x89d10), 0x1affffde, 'pending point -> b QuickMenu_checkTouchPoint @0x89c90');
  assert.equal(BIN.readUInt32LE(0x8fe00), 0xe2900001, 'stuExistActCode: adds r0,r0,#1 @0x8fe00');
  assert.equal(BIN.readUInt32LE(0x6e1bc), 0xe1d300f0, 'MainFrame_isTouchState reads signed X @0x6e1bc');
  assert.equal(BIN.readUInt32LE(0x6e1c4), 0xe1a00fa0, 'lsr r0,r0,#31 -> 1 when X >= 0 @0x6e1c4');
  assert.equal(BIN.readUInt32LE(0x89c94), 0xeafff797, 'b QuickMenu_checkTouchPoint @0x89c94');
});

test('S11-01: a notice touch queued with act -1 consumes OK at the inventory render tail', async () => {
  const h = harness({ notice: true });
  assert.equal(h.session.menuTap(120, 160), 'queued', 'pointer-down defers to the next render');
  assert.equal(h.leaf.touchAct, -1, 'the notice press latches no T_D_IG act');
  assert.deepEqual(h.keys, [], 'nothing dispatched before the render');
  h.context.rop3QuickMenuSlice();
  await settle();
  assert.deepEqual(h.keys, [-5], 'QuickMenu_checkTouchPoint dispatches OK for the notice');
  assert.equal(h.session.popup, null, 'the final result notice is dismissed');
  assert.equal(h.shell.leaf, null, 'GameFrame_SetElementFunc closes the bag');
  assert.equal(h.dataset.rop3MenuError, undefined);
});

test('S11-01: a latched -1 miss dispatches but is not re-derived from the older coordinates', async () => {
  const h = harness({ notice: false });
  // (120,18) hits OK (15006) and latches the point; (120,160) misses and
  // overwrites the act with -1 while MainFrame_setTouchPoint keeps the point.
  h.session.menuTap(120, 18);
  h.session.menuTap(120, 160);
  assert.equal(h.leaf.touchCoords?.x, 120, 'positive X coordinates stay latched');
  assert.equal(h.leaf.touchCoords?.y, 18, 'positive Y coordinates stay latched');
  assert.equal(h.leaf.touchAct, -1, 'the second press latched a miss');
  h.context.rop3QuickMenuSlice();
  await settle();
  assert.deepEqual(h.keys, [], 'a latched -1 is a miss, no key is injected');
  assert.deepEqual(h.used, [], 'the older coordinate hit is not replayed');
  assert.notEqual(h.shell.leaf, null, 'the bag stays open');
  assert.equal(h.dataset.rop3SoftkeyTap, '120,18:shell:miss', 'the pending touch still ran checkTouchPoint');
});
});

// --- tests/rop3-s11-01-touch-timing.test.js ---
await __suiteDescribe("rop3-s11-01-touch-timing", async () => {
/** S11-01 — Inventory touch actions run on pointer-down instead of after the next inventory render.
 *
 *  Native re-derivation (guest3.arm32):
 *   - MainFrame_PointPress @0x6e464 invokes stuOnEvent @0x6e498 to resolve the
 *     touch coordinate into an action ID and stores the touch point via
 *     MainFrame_setTouchPoint @0x6e0f4 (which latches the first positive touch).
 *   - QuickMenu_Render @0x89b6c:
 *     1. Draws carousel, bag, labels.
 *     2. Quick_checkLoop @0x867e0: if loop is nonzero, consumes a step and
 *        clears the pending touch via MainFrame_initTouchPoint @0x86824.
 *     3. At render tail (@0x89c84 and @0x89d08), QuickMenu_checkTouchPoint @0x87af8
 *        runs if loop == 0, executing the latched action.
 *
 *  The port previously ran touch actions synchronously at pointer-down
 *  (session.menuTap -> rop3LeafTap immediately), so items equipped/closed before
 *  the next inventory render.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const layouts = loadTouchLayouts(readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json')));

test('S11-01 native words: PointPress latches touch; QuickMenu_Render consumes at tail', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // MainFrame_PointPress @0x6e464 calls stuOnEvent @0x6e498
  assert.equal(BIN.readUInt32LE(0x6e498), 0xeb0085ef, 'bl stuOnEvent @0x6e498');
  // QuickMenu_Render @0x89b6c runs Quick_checkLoop @0x89bf8 and @0x89c78
  assert.equal(BIN.readUInt32LE(0x89bf8), 0xebfff2f8, 'bl Quick_checkLoop @0x89bf8');
  assert.equal(BIN.readUInt32LE(0x89c78), 0xebfff2d8, 'bl Quick_checkLoop @0x89c78');
  // QuickMenu_Render tail branches to QuickMenu_checkTouchPoint @0x87af8
  assert.equal(BIN.readUInt32LE(0x89c94), 0xeafff797, 'b QuickMenu_checkTouchPoint @0x89c94');
});

test('S11-01: menuTap defers action until QuickMenu_Render slice tail', async () => {
  const q = {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], sel: 0, cur0: 0, held6: 0,
    init8: 0, state: 1, anim: 0, frame: 0, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0,
    mergeItem: -1, partner: -1, cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 } };
  const used = [];
  const closed = [];
  let painted = 0;
  const session = {
    wait: null, popup: null,
    game: { itemSlots: [...q.bag] },
    mainFrameProcess: () => 1,
    confirmItemUseSlot: (...args) => used.push(args),
    setItemCursor: () => {},
    initUseChar: () => {},
    setCursorMot: () => {},
    dismissPopup: () => {},
    confirmItemMerge: () => null,
    confirmItemDisassemble: () => null,
    confirmItemTransfer: () => ({ transferred: false, notice: 0 }),
    menuTap(lx, ly) {
      if (context.rop3DeferQmTap) return context.rop3DeferQmTap(lx, ly);
      return context.rop3LeafTap(lx, ly);
    },
  };
  const dataset = {};
  const rop3 = {
    session,
    paintQuickMenu: async () => {
      painted += 1;
      return { calls: [] };
    },
  };
  const context = vm.createContext({
    canvas: { dataset }, rop3Shell: shell, rop3, rop3TouchLayouts: layouts,
    rop3QmBusy: false, rop3SelectFrameNo: 0,
    rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
    rop3ShellText: () => 'A',
    rop3ShellCatalog: (fn, id) => fn(id),
    getRoP3ItemName: (id) => `Item ${id}`, getRoP3ItemDsc: () => 'D', getCharName: () => 'C', getCharJob: () => 'J',
    getKeywordSubect: () => 'K', getProfileSubect: () => 'P',
    rop3QmTap, rop3QmKey, rop3QmCount, rop3QmSetState,
    rop3QmClose: (via) => { closed.push(via); shell.leaf = null; return 'closed'; },
    rop3QmMergeDisasmSuc: () => {},
    rop3ChangeHandCursor: () => {},
    rop3ItemData: { itemById: new Map(), recipeById: new Map(), disasmById: new Map() },
    rop3ItemEventOccur: false, rop3GameStarted: true,
    ROP3_QM_TD_PAGES,
  });
  for (const name of ['rop3QmCtx', 'rop3QmExec', 'rop3QmKeyNative', 'rop3BankAct', 'rop3LeafTap']) {
    vm.runInContext(fnSource(name), context);
  }
  try {
    vm.runInContext(fnSource('rop3DeferQmTap'), context);
  } catch {
    // at base rop3DeferQmTap does not exist
  }
  vm.runInContext(fnSource('rop3QuickMenuSlice'), context);

  // Open the bag
  rop3QmOpen(q, 1, 1, { disasmOf: () => -1 });

  // Center tap on item in Inven state (120, 18) - equipping the item
  const tapResult = session.menuTap(120, 18);
  assert.equal(tapResult, 'queued', 'touch action is deferred on pointer-down');
  assert.notEqual(shell.leaf, null, 'bag remains open before render');
  assert.deepEqual(used, [], 'item is not yet equipped before render');

  // Next render slice executes the queued touch at render tail
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));
  assert.equal(painted, 1, 'QuickMenu rendered');
  assert.equal(shell.leaf, null, 'bag closed at render tail');
  assert.deepEqual(used, [[2]], 'item slot 2 was equipped at render tail');
});

test('S11-01: multiple taps before render retain positive X coordinates but overwrite stu action; X=0 replaced', async () => {
  // Native rule (MainFrame_PointPress @0x6e464, stuOnEvent @0x8fc5c, MainFrame_setTouchPoint @0x6e0f4, QuickMenu_Render @0x89b6c):
  // 1. stuOnEvent overwrites stu_info+0x10 on every press.
  // 2. MainFrame_setTouchPoint latches only if signed X <= 0; positive X rejects subsequent coordinates.
  const q = {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], sel: 0, cur0: 0, held6: 0,
    init8: 0, state: 1, anim: 0, frame: 0, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0,
    mergeItem: -1, partner: -1, cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 } };
  const used = [];
  const closed = [];
  const session = {
    wait: null, popup: null,
    game: { itemSlots: [...q.bag] },
    mainFrameProcess: () => 1,
    confirmItemUseSlot: (...args) => used.push(args),
    setItemCursor: () => {},
    initUseChar: () => {},
    setCursorMot: () => {},
    dismissPopup: () => {},
    confirmItemMerge: () => null,
    confirmItemDisassemble: () => null,
    confirmItemTransfer: () => ({ transferred: false, notice: 0 }),
    menuTap(lx, ly) {
      if (context.rop3DeferQmTap) return context.rop3DeferQmTap(lx, ly);
      return context.rop3LeafTap(lx, ly);
    },
  };
  const dataset = {};
  const rop3 = {
    session,
    paintQuickMenu: async () => ({ calls: [] }),
  };
  const context = vm.createContext({
    canvas: { dataset }, rop3Shell: shell, rop3, rop3TouchLayouts: layouts,
    rop3QmBusy: false, rop3SelectFrameNo: 0,
    rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
    rop3ShellText: () => 'A',
    rop3ShellCatalog: (fn, id) => fn(id),
    getRoP3ItemName: (id) => `Item ${id}`, getRoP3ItemDsc: () => 'D', getCharName: () => 'C', getCharJob: () => 'J',
    getKeywordSubect: () => 'K', getProfileSubect: () => 'P',
    rop3QmTap, rop3QmKey, rop3QmCount, rop3QmSetState,
    rop3QmClose: (via) => { closed.push(via); shell.leaf = null; return 'closed'; },
    rop3QmMergeDisasmSuc: () => {},
    rop3ChangeHandCursor: () => {},
    rop3ItemData: { itemById: new Map(), recipeById: new Map(), disasmById: new Map() },
    rop3ItemEventOccur: false, rop3GameStarted: true,
    ROP3_QM_TD_PAGES,
  });
  for (const name of ['rop3QmCtx', 'rop3QmExec', 'rop3QmKeyNative', 'rop3BankAct', 'rop3LeafTap', 'rop3DeferQmTap', 'rop3QuickMenuSlice']) {
    vm.runInContext(fnSource(name), context);
  }

  rop3QmOpen(q, 1, 1, { disasmOf: () => -1 });

  // Case 1: Taps (10,18) [act 15000 / LEFT] then (120,18) [act 15006 / OK] before render.
  // Native: coordinates stay (10,18), action overwritten to 15006 (OK).
  session.menuTap(10, 18);
  session.menuTap(120, 18);
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual(used, [[2]], 'action 15006 (OK) executed, equipping item slot 2');
  assert.equal(dataset.rop3SoftkeyTap?.startsWith('10,18:shell:'), true, 'coordinates retained from first tap (10, 18)');

  // Reset for Case 2: Taps (120,18) [act 15006 / OK] then (120,300) [act 15010 / CLR].
  used.length = 0;
  closed.length = 0;
  shell.leaf = { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 };
  session.menuTap(120, 18);
  session.menuTap(120, 300);
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual(used, [], 'item is NOT equipped; action was overwritten with CLR');
  assert.deepEqual(closed, ['qm:tap:15010>key:-16'], 'bag was closed via CLR action 15010');
  assert.equal(dataset.rop3SoftkeyTap?.startsWith('120,18:shell:'), true, 'coordinates retained from first tap (120, 18)');

  // Reset for Case 3: Initial X=0 is replaced by subsequent tap (0,18) then (120,18).
  used.length = 0;
  closed.length = 0;
  shell.leaf = { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 };
  session.menuTap(0, 18);
  session.menuTap(120, 18);
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual(used, [[2]], 'action 15006 (OK) executed');
  assert.equal(dataset.rop3SoftkeyTap?.startsWith('120,18:shell:'), true, 'coordinates replaced with (120, 18) because initial X was 0');

  // Case 4: Interleaved key that changes state clears pending touch (stuSetPage @0x90154)
  used.length = 0;
  closed.length = 0;
  shell.leaf = { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 };
  session.menuTap(120, 18); // latches (120,18) and act 15006
  // Press key that triggers state change / close (e.g. CLR / -16)
  context.rop3QmKeyNative(-16, 'interleaved:key:-16');
  assert.deepEqual(closed, ['qm:interleaved:key:-16'], 'bag closed immediately by key');
  assert.equal(shell.leaf, null, 'leaf cleared by close');
});
});

// --- tests/rop3-s11-02-warning-keys.test.js ---
await __suiteDescribe("rop3-s11-02-warning-keys", async () => {
/** S11-02 — Inventory warning screens dismiss on phone keys 7, 9, * and #.
 *
 *  Native re-derivation (guest3.arm32):
 *   - QuickMenu_KeyPressed @0x89a4c table jump at @0x89a78:
 *     - state 4 (combine fail): branches to @0x89b08 (setState(2, 0))
 *     - states 5, 6, 7 (warning screens): branch to @0x89ac8 (setState(0, 0))
 *     Neither branch checks r4 (the key value); any key dismisses the warning.
 *
 *  The port's ROP3_QM_NATIVE_KEY omitted keys 0, 7, 9, * and #, so menuKey
 *  returned 'none' and the warning screen remained stuck on screen.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S11-02 native words: QuickMenu_KeyPressed dismisses states 4-7 on any key', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // QuickMenu_KeyPressed table jump at @0x89a78:
  // state 4 @0x89a90: b @0x89b08 -> QuickMenu_setState(2, 0)
  assert.equal(BIN.readUInt32LE(0x89a90), 0xea00001c, 'state 4: b @0x89b08');
  // states 5, 6, 7 @0x89a94, @0x89a98, @0x89a9c: b @0x89ac8 -> QuickMenu_setState(0, 0)
  assert.equal(BIN.readUInt32LE(0x89a94), 0xea00000b, 'state 5: b @0x89ac8');
  assert.equal(BIN.readUInt32LE(0x89a98), 0xea00000a, 'state 6: b @0x89ac8');
  assert.equal(BIN.readUInt32LE(0x89a9c), 0xea000009, 'state 7: b @0x89ac8');
});

test('S11-02: warning screens dismiss on phone keys 7, 9, * and #', () => {
  const q = {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], sel: 0, cur0: 0, held6: 0,
    init8: 0, state: 5, anim: 0, frame: 0, menuCur: 0, count4: 3, cm: [[0, 0], [0, 0]], chars: 0,
    mergeItem: -1, partner: -1, cursorItem: -1, disasm: -1, loop: 0, passCur: 0, pages: 1, roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, cursor: 0 } };
  const dataset = {};
  const context = vm.createContext({
    canvas: { dataset }, rop3Shell: shell,
    rop3: { session: { wait: null } },
    rop3ItemData: { itemById: new Map(), recipeById: new Map(), disasmById: new Map() },
    rop3QmTap, rop3QmKey, rop3QmCount, rop3QmSetState,
    rop3QmMergeDisasmSuc: () => {},
    ROP3_QM_TD_PAGES,
  });
  for (const name of ['rop3QmCtx', 'rop3QmExec', 'rop3QmKeyNative']) {
    vm.runInContext(fnSource(name), context);
  }
  context.ROP3_QM_NATIVE_KEY = vm.runInContext(exprSource('ROP3_QM_NATIVE_KEY'), context);

  // Helper simulating session.menuKey(key) for item QuickMenu leaf
  function menuKey(key) {
    const native = context.ROP3_QM_NATIVE_KEY[key];
    if (native === undefined) return 'none';
    return context.rop3QmKeyNative(native, `key:${key}`);
  }

  // Test keys 7, 9, *, # on warning state 5 (cannot combine)
  for (const testKey of ['7', '9', '*', '#']) {
    q.state = 5;
    const res = menuKey(testKey);
    assert.notEqual(res, 'none', `key '${testKey}' must be recognized by QuickMenu`);
    assert.equal(q.state, 0, `key '${testKey}' must dismiss warning state 5 back to state 0`);
  }

  // Test key 7 on state 4 (combine fail notice)
  q.state = 4;
  const res4 = menuKey('7');
  assert.notEqual(res4, 'none', "key '7' must be recognized on state 4");
  assert.equal(q.state, 2, "key '7' must dismiss combine fail state 4 back to merge state 2");
});
});

// --- tests/rop3-s11-04-result-popup-clock.test.js ---
await __suiteDescribe("rop3-s11-04-result-popup-clock", async () => {
/** S11-04 — Item-result popup blinking uses MainFrame clock instead of popup clock.
 *
 *  Native re-derivation (guest3.arm32):
 *   - EventMgr_drawDnArrow @0x42204:
 *     0x42214: bl #0x84df8 (MainFrame_Get)
 *     0x4221c: ldr r2, [r0] (reads signed frame count of MainFrame)
 *     0x42220-0x42238: computes remainder modulo 10
 *     0x4223c: cmp r2, #4
 *     0x42244: bgt #0x42350 (skips drawing arrows when frame % 10 > 4)
 *   - Neither Item_processItemDisAsm @0x69dd4 nor notice popup opening
 *     resets MainFrame; arrow blinking follows the global MainFrame count.
 *
 *  Port defect:
 *   - rop3QuickMenuSlice passed `popupFrameNo: ntPopup ? (rop3SelectFrameNo = (rop3SelectFrameNo + 1) % 10) : null`
 *     using an independent rop3SelectFrameNo that was disconnected from q.frame / MainFrame.
 *   - Waiting in the inventory before disassembly shifted the blink phase because
 *     rop3SelectFrameNo stayed at 0 and advanced to 1 on first popup frame, while
 *     native global frame reached e.g. 5 (where arrows are hidden).
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S11-04 native words: EventMgr_drawDnArrow calls MainFrame_Get and tests frame % 10 <= 4', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // EventMgr_drawDnArrow @0x42204:
  // 0x42214: bl #0x84df8 (MainFrame_Get) -> 0xeb010af7
  assert.equal(BIN.readUInt32LE(0x42214), 0xeb010af7, 'bl MainFrame_Get @0x42214');
  // 0x4221c: ldr r2, [r0] -> 0xe5902000
  assert.equal(BIN.readUInt32LE(0x4221c), 0xe5902000, 'ldr r2, [r0] @0x4221c');
  // 0x4223c: cmp r2, #4 -> 0xe3520004
  assert.equal(BIN.readUInt32LE(0x4223c), 0xe3520004, 'cmp r2, #4 @0x4223c');
  // 0x42244: bgt #0x42350 -> 0xca000041
  assert.equal(BIN.readUInt32LE(0x42244), 0xca000041, 'bgt 0x42350 @0x42244');
});

test('S11-04: rop3QuickMenuSlice passes MainFrame q.frame as popupFrameNo, not a separate counter', async () => {
  let mainFrameCount = 0;
  const q = {
    bag: [1, 2, 3], sel: 0, cur0: 0, state: 1, anim: 0, frame: 0,
    roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 } };
  let capturedOptions = null;

  const session = {
    wait: 'popup',
    popup: { kind: 'item', id: 5 },
    mainFrameProcess: () => {
      mainFrameCount += 1;
      return mainFrameCount;
    },
    menuTap: () => {},
  };

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3: {
      session,
      paintQuickMenu: async (opts) => {
        capturedOptions = opts;
        return { calls: [] };
      },
    },
    rop3TouchLayouts: { bagPages: { 1: {} } },
    rop3QmBusy: false,
    rop3SelectFrameNo: 0,
    rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
    rop3ShellText: () => '',
    rop3ShellCatalog: (fn, id) => fn(id),
    getRoP3ItemName: (id) => `Item ${id}`,
    getRoP3ItemDsc: () => '',
    getCharName: () => '',
    getCharJob: () => '',
    getKeywordSubect: () => '',
    getProfileSubect: () => '',
    rop3QmExec: () => {},
    rop3BankAct: () => null,
    rop3LeafTap: () => 'none',
  });

  vm.runInContext(fnSource('rop3QuickMenuSlice'), context);

  // Advance idle inventory frames: frame counter advances to 4
  for (let i = 0; i < 4; i += 1) {
    session.mainFrameProcess();
  }
  // mainFrameCount is now 4.
  // Next rop3QuickMenuSlice call advances mainFrameProcess to 5 and sets q.frame = 5.
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));

  assert.ok(capturedOptions, 'paintQuickMenu called');
  assert.equal(q.frame, 5, 'inventory frame is at MainFrame count 5');
  assert.equal(
    capturedOptions.popupFrameNo,
    5,
    `popupFrameNo must match global MainFrame count 5 (at base it was ${capturedOptions.popupFrameNo} from rop3SelectFrameNo)`,
  );
});

test('S11-04: room acquisition frames advance MainFrame once per frame (5,6,7 from counter 4, not 6,8,10)', async () => {
  // Native rule (MainFrame_Process @0x6e4d8, EventMgr_drawDnArrow @0x42204, EventMgr_drawEvtPopup @0x42368):
  // MainFrame_Process runs once per timer delivery (e.g. 4 -> 5 -> 6 -> 7).
  // Neither the acquisition popup nor EventMgr_drawEvtPopup steps the frame again.
  const recordedPopupFrames = [];
  let mainFrameCount = 4;
  const session = {
    _mainFrameCount: 4,
    wait: 'popup',
    popup: { kind: 'item', id: 5 },
    snapshot: () => ({ wait: 'popup', popup: session.popup }),
    mainFrameProcess: () => {
      mainFrameCount += 1;
      session._mainFrameCount = mainFrameCount;
      return mainFrameCount;
    },
    heldRenderFrame: () => {
      // vm-rop3.js:3947 heldRenderFrame calls mainFrameProcess
      return session.mainFrameProcess();
    },
  };
  const shell = { leaf: null, front: null, collection: null, menu: null };
  const context = vm.createContext({
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3PumpLastTs: 0,
    rop3Shell: shell,
    rop3Host: { saves: {}, audio: { poll() {} } },
    rop3Fx: {},
    rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
    canvas: { dataset: {} },
    rop3ShellCatalog: () => '',
    getRoP3ItemName: () => '',
    getCharName: () => '',
    getKeywordSubect: () => '',
    getProfileSubect: () => '',
    syncRoP3SelectMount: () => {},
    rop3PublishWorld3Dispatch: () => {},
    drainRoP3Audio: () => {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: () => {},
    publishRoP3VmState: () => {},
    rop3PaintWaitOverlays: () => {},
    rop3RenderRoomWithBand: async () => {
      session.heldRenderFrame();
    },
    rop3: {
      session,
      paintAcquisition: (p, catalog, { frameNo }) => {
        recordedPopupFrames.push(frameNo);
      },
    },
  });

  vm.runInContext(fnSource('rop3GameSlice'), context);

  // Execute 3 room acquisition frames starting at mainFrameCount = 4
  for (let i = 0; i < 3; i += 1) {
    await context.rop3GameSlice();
  }

  // Native MainFrame_Process / EventMgr_drawDnArrow:
  // Each held frame steps MainFrame once: 4 -> 5, 5 -> 6, 6 -> 7.
  // Both room and acquisition popup read the same counter (5, 6, 7).
  // At base: line 34249 called mainFrameProcess a second time, giving 6, 8, 10.
  assert.deepEqual(
    recordedPopupFrames,
    [5, 6, 7],
    `popup frames must be [5, 6, 7], received ${JSON.stringify(recordedPopupFrames)}`,
  );
  assert.equal(session._mainFrameCount, 7, 'global MainFrame count advanced exactly 3 times across 3 frames');
});
});
