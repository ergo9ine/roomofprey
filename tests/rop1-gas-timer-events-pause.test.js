// Pack-1 gas clock: native GameFrame_Process parity (HL-01, HL-002).
//
// Native ground truth (libroomofprey1.arm32): Cursor_doingOkKey @0x30a38
// pauses once (mov r0,#1; b TimerPause @0x30a44), then EVERY
// GameFrame_Process unconditionally unpauses (ldrb [G+0x20] @0x3dd68;
// bne -> mov r0,#0 + bl TimerPause(0) @0x3dde4-0x3dde8) with no event or
// idle gate. There is no pause button natively; the web pause freezes the
// VM (no Process runs), so its native analogy is hide (HideNotify @0x3d768
// pauses playtime AND gas; ShowNotify @0x3d748 resumes both): freeze both.
//
// What is real here: the actual shipped gameStep/toggle/pause/resume
// bodies extracted from src/app.js (never re-typed) running in a node:vm
// sandbox over a real GameSession. Clock, paint, and chrome seams are
// explicit doubles. Fails closed on shape change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const noop = () => {};

function room() {
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] }, functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  session.loadMap(105); session.drainEffects(); return session;
}

function make(appSource = source) {
  const h = makeRoomHost(extractRoomHost(appSource), modules, 275, 206), c = h.ctx, session = room();
  let now = 1000;
  const menu = createNativeMenu();
  Object.assign(c, { session, request: 1, lastSnap: session.snapshot(), nativeMenu: menu, screen: 'game',
    paused: false, halt: false, appHidden: false, mg: null, secondary: null, miniLoaderOwner: null,
    pendingActions: [], menuRepaintWanted: null, lastGeometry: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    gameTickMs: 55, lastTick: 1000, lastPlaytimeTick: 1000, lastMenuTick: 1000, lastQuickRetry: 0, playtimeMs: 0,
    menuTickCount: 0, MENU_CADENCE_MS: 50, Date: { now: () => now }, requestAnimationFrame: noop,
    timerRun: { running: false, minutes: 5, endsAt: 0, remainingMs: 12345 }, timerExpired: false,
    gate: { isCurrent: t => t === c.request }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, quickSaveRetryDue: () => false,
    closeSecondary: () => { c.secondary = null; }, clearMenuDrafts: noop, syncChrome: noop, focusCanvas: noop,
    resetOverviewPresentation: noop, armedCombineSlot: null, transferDraft: null,
    ensureNativeMenuLayer: () => null, minimapController: { isOpen: () => false },
    renderer: { invalidate: noop }, revalidateMenuOwnership: noop,
    renderGame: async () => {}, pauseWithBoundary: e => { throw e; }, reportError: e => { throw e; },
  });
  vm.runInContext(extractHostFunctions(appSource, [
    'closeNativeMenu', 'closeNativeMenuSilent', 'commitNativeMenuOpen', 'pauseTimer', 'timerRemainingMs',
    'shouldResumeTimer', 'resumeTimer', 'tickTimer', 'nextTickAnchor', 'frameLoop',
    'gameTouchClock', 'pendingQuickSaveIsCurrent', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
    'createPlacedSpriteTracker', 'syncPlacedBank',
  ]).source, c);
  c.placedSprites = c.createPlacedSpriteTracker();
  return { c, session, menu, setTime: t => { now = t; }, clock: () => now };
}

function runMidEventStep(h, { time = 1055 } = {}) {
  // A live dialogue event with a confirm-paused gas clock and no modal
  // owner. The VM boundary is recorded, never driven.
  h.session.wait = 'dialogue';
  h.session.dialogue = { id: 1 };
  h.session.tick = noop;
  h.c.syncChoiceOwner = () => null; h.c.tickDialogueReveal = noop;
  let atTick = null;
  const tick = h.session.tick.bind(h.session);
  h.session.tick = () => { atTick = { running: h.c.timerRun.running, remaining: h.c.timerRemainingMs() }; return tick(); };
  h.setTime(time);
  h.c.gameStep(1);
  return atTick;
}

// HL-01: the GameFrame_Process analogue resumes the gas clock on every
// Process with no modal owner, including mid-event ticks.
test('HL-01: EventMgr Null Process retains a confirm-paused gas clock', () => {
  const h = make();
  assert.equal(h.c.isRoomIdle(h.session.snapshot()), true, 'precondition: idle room before the event');
  const atTick = runMidEventStep(h);
  assert.deepEqual(atTick, { running: false, remaining: 12345 },
    'EventMgr_OnMsgEvent0x37810 installs Null Process; GameFrame_Process0x3dde4 is not called');
  assert.equal(h.c.timerRun.endsAt, 0, 'EventMgr never re-anchors the paused clock');
  assert.equal(h.c.timerRemainingMs(), 12345);
});

test('HL-01: hotspot-paused gas stays paused on the following EventMgr tick', () => {
  const h = make();
  runMidEventStep(h, { time: 1055 });
  h.setTime(1110);
  h.c.tickTimer(1);
  assert.equal(h.c.timerRemainingMs(), 12345, 'Cursor_doingOkKey0x30a44 pause survives dialogue');
});

test('HL-01: an open notebook still holds the mid-event gas clock frozen', () => {
  const h = make();
  h.menu.open(0, { timerRunning: false });
  const atTick = runMidEventStep(h);
  assert.deepEqual(atTick, { running: false, remaining: 12345 },
    'real modal owners keep the room timer frozen: no Process runs under them natively');
  assert.equal(h.c.timerRun.running, false);
});

for (const pack of [2, 3, 4, 5, 6]) test(`HL-01: pack ${pack} keeps idle-only resume (no mid-event resume)`, () => {
  const h = make();
  h.session.gamePack = { ...h.session.gamePack, id: pack };
  const atTick = runMidEventStep(h);
  assert.deepEqual(atTick, { running: false, remaining: 12345 },
    'packs 2..6 keep byte-for-byte behavior: resume only on the idle path');
});

// HL-01 loader ownership: while a loader owns the frame (LoadFrame_Process
// installed via LoadFrame_setLoadWhat @0x4d548, which never resumes), ticks
// are not GameFrame ticks. Natively op-25 installs LoadFrame synchronously
// (EventMgr_tickEvent @0x39634); the port splits that into an armed yield
// tick (pendingMapId set, loader installed by this tick) plus loader ticks
// (wait 'loader'). None of them may resume; the first GameFrame_Process
// after handover does.
function loaderRoom() {
  const mk = (id, code) => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: code }] },
    strings: { entries: [] } });
  const session = new GameSession({ mapsJson: { maps: [mk(105, '1902'), mk(2, '')] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() });
  session.loadMap(105); session.drainEffects(); return session;
}

test('HL-01 loader: loader ticks hold the pause; first post-load Process resumes', () => {
  const h = make();
  const session = loaderRoom();
  h.c.session = session; h.c.maps = session.mapsById; h.c.lastSnap = session.snapshot();
  assert.equal(session.snapshot().pendingMapId, 2, 'precondition: op-25 armed the map transition');
  assert.equal(session.snapshot().wait, 'yield', 'precondition: loader not yet installed');
  h.setTime(1055); h.c.gameStep(1); // yield-service tick installs the loader (LoadFrame-owned)
  assert.equal(session.snapshot().wait, 'loader');
  assert.equal(h.c.timerRun.running, false, 'loader-install tick never resumes (LoadFrame_Process has no TimerPause(0))');
  h.setTime(1110); h.c.gameStep(1); // loader tick retires + initializes the destination
  assert.equal(h.c.timerRun.running, false, 'destination-init tick never resumes while the loader owns the frame');
  assert.equal(h.c.timerRemainingMs(), 12345, 'pause holds the exact remainder through the load');
  h.setTime(1165); h.c.gameStep(1); // first GameFrame_Process after handover
  assert.equal(h.c.timerRun.running, true, 'first post-load GameFrame Process resumes');
  assert.equal(h.c.timerRun.endsAt, 1165 + 12345, 'resume re-anchors without charging the load');
});

// HL-02 below uses the ACTUAL production pause-toggle body extracted from
// src/app.js (never re-typed, never imported) in a node:vm sandbox.
function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, fn));
    else if (value && typeof value === 'object') walk(value, fn);
  }
}
const appFns = (() => {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const map = new Map();
  const unwrap = (node) => (node?.type === 'ExportNamedDeclaration' ? node.declaration : node);
  for (const item of ast.body) {
    const node = unwrap(item);
    if (node?.type === 'FunctionDeclaration' && node.id?.name) {
      if (map.has(node.id.name)) throw new Error(`ambiguous source function ${node.id.name}`);
      map.set(node.id.name, node);
    }
  }
  return { ast, map };
})();
const toggleArrows = [];
walk(appFns.ast, (node) => {
  if (node.type !== 'IfStatement' || node.test?.type !== 'Identifier' || node.test.name !== 'pauseBtn') return;
  walk(node.consequent, (child) => {
    if (child.type === 'CallExpression' && child.callee?.type === 'MemberExpression'
      && child.callee.property?.name === 'addEventListener'
      && child.arguments?.[0]?.type === 'Literal' && child.arguments[0].value === 'click'
      && child.arguments?.[1]?.type === 'ArrowFunctionExpression') {
      toggleArrows.push(child.arguments[1]);
    }
  });
});
assert.equal(toggleArrows.length, 1, 'exactly one actual pause-button callback (no fallback)');
const toggleArrow = toggleArrows[0];
const toggleBody = source.slice(toggleArrow.body.start + 1, toggleArrow.body.end - 1);

function toggleFixture({ packId = 1, runningMs = 60000, mg = null, startNow = 1700000000000 } = {}) {
  let now = startNow;
  const counts = { notify: [], syncChrome: 0, setActive: [] };
  const minis = mg === null ? null : {
    miniPaused: mg.miniPaused,
    controller: {
      nativeAppTimer: mg.nativeAppTimer === true,
      active: mg.active !== false,
      destroyed: false,
      finished: false,
      setActive: (active) => { counts.setActive.push(active); },
    },
  };
  const mocks = {
    Date: { now: () => now },
    GAME_PACK: { id: packId },
    appHidden: false, request: 1, pendingAppTimerResume: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    session: { gamePack: { id: packId }, snapshot: () => ({ wait: null }) },
    lastSnap: { wait: null },
    gameTouchClock: () => now, gameTickMs: 55, lastPlaytimeTick: 0,
    screen: 'game',
    quickSaveState: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    paused: false,
    mg: minis,
    lastTick: 777001,
    lastPanelSig: null,
    secondary: null,
    timerRun: runningMs > 0
      ? { running: true, endsAt: startNow + runningMs, remainingMs: runningMs, minutes: 1 }
      : { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    notify(text) { counts.notify.push(String(text)); },
    syncChrome() { counts.syncChrome += 1; },
  };
  const definitions = new Map();
  const collect = (node) => {
    walk(node, (child) => {
      if (child.type !== 'CallExpression' || child.callee?.type !== 'Identifier') return;
      const name = child.callee.name;
      if (Object.hasOwn(mocks, name) || definitions.has(name) || !appFns.map.has(name)) return;
      const fn = appFns.map.get(name);
      definitions.set(name, fn);
      collect(fn);
    });
  };
  const seed = parse(`function __togglePause(){${toggleBody}}`, { ecmaVersion: 'latest' });
  definitions.set('__togglePause', seed.body[0]);
  collect(seed.body[0]);
  for (const name of ['pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'quickSaveOwnsInput']) {
    if (!definitions.has(name)) {
      const fn = appFns.map.get(name);
      assert.ok(fn, `missing actual source ${name}`);
      definitions.set(name, fn);
      collect(fn);
    }
  }
  const context = vm.createContext(mocks);
  const defs = [...definitions.entries()]
    .map(([name, fn]) => (name === '__togglePause'
      ? `function __togglePause(){${toggleBody}}`
      : source.slice(fn.start, fn.end)))
    .join('\n');
  vm.runInContext(defs, context);
  return { counts, context, advance: (ms) => { now += ms; } };
}

test('HL-002: pack 1 does not install a host pause button', () => {
  let pauseIf = null;
  walk(appFns.ast, (node) => {
    if (pauseIf) return;
    if (node.type !== 'IfStatement' || node.test?.type !== 'Identifier' || node.test.name !== 'pauseBtn') return;
    const text = source.slice(node.start, node.end);
    if (text.includes('pauseBtn.remove') || text.includes("addEventListener('click'")) pauseIf = node;
  });
  assert.ok(pauseIf, 'production pauseBtn gate');
  const block = source.slice(pauseIf.start, pauseIf.end);
  const btn = {
    hidden: false,
    removed: false,
    listeners: [],
    remove() { this.removed = true; },
    addEventListener(type, fn) { this.listeners.push([type, fn]); },
  };
  const ctx = vm.createContext({ pauseBtn: btn, GAME_PACK: { id: 1 }, paused: false });
  vm.runInContext(block, ctx);
  assert.equal(btn.removed, true, 'pack 1 detaches btn-pause');
  assert.equal(btn.hidden, true, 'pack 1 keeps the control hidden');
  assert.equal(btn.listeners.length, 0, 'pack 1 does not listen for a host pause click');
  assert.equal(ctx.paused, false, 'detaching the button does not pause the room');
});

test('HL-002: minigame hide/show preserves inherited running gas even under a popup', () => {
  const fix = toggleFixture({ packId: 1, mg: { miniPaused: true } });
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('timerRun.running', fix.context), true, 'MiniGame_HideNotify0x53b50 never pauses gas');
  fix.advance(2500);
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('paused', fix.context), false);
  assert.deepEqual(fix.counts.setActive, [false, true], 'mini controller reactivated');
  assert.equal(vm.runInContext('timerRun.running', fix.context), true,
    'MiniGame_ShowNotify0x53b08 preserves the inherited running flag');
  assert.equal(vm.runInContext('timerRun.remainingMs', fix.context), 60000);
  assert.equal(vm.runInContext('lastTick', fix.context), 0, 'tick re-anchor kept');
});

test('HL-002: pack-1 pause leaves an active native-clock mini owning its absolute clock', () => {
  const fix = toggleFixture({ packId: 1, mg: { miniPaused: false, nativeAppTimer: true, active: true } });
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('timerRun.running', fix.context), true,
    'hide-path parity: MiniGame_HideNotify owns ID0/1/2 clocks, the host takes no pause');
  fix.advance(2500);
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('timerRun.running', fix.context), true, 'absolute clock untouched');
  assert.equal(vm.runInContext('timerRun.endsAt', fix.context), 1700000000000 + 60000);
});

for (const pack of [2, 3, 4, 5, 6]) test(`HL-002: pack ${pack} pause keeps the running clock (legacy behavior)`, () => {
  const fix = toggleFixture({ packId: pack });
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('paused', fix.context), true);
  assert.equal(vm.runInContext('timerRun.running', fix.context), true,
    'packs 2..6 keep byte-for-byte behavior: pause never touches the gas clock');
  fix.advance(2500);
  vm.runInContext('__togglePause()', fix.context);
  assert.equal(vm.runInContext('timerRun.running', fix.context), true);
  assert.equal(vm.runInContext('timerRun.endsAt', fix.context), 1700000000000 + 60000);
  assert.equal(vm.runInContext('lastTick', fix.context), 0, 'tick re-anchor kept for all packs');
});
