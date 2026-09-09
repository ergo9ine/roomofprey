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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import * as W3 from '../src/game/rop3/world3.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { fnSource, listenerSource, hostContext, loadFunctions } from './helpers/host-input-source.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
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
