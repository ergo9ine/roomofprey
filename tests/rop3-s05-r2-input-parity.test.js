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
import { createRoP3HudAdapter } from '../src/ui/rop3/index.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { hostContext, loadFunctions, exprSource, listenerSource } from './helpers/host-input-source.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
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
  const { createRoP3QuickSaveMachine, SAVE_STEP, SAVE_STATE } = await import('../src/ui/rop3/quicksave3.js');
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






