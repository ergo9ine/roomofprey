// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-continue-loader-boundary.test.js
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK } from '../../../src/game/registry.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { fingerprintOf, saveGame, slotKey } from '../../../src/packs/rop1/application/saves.js';
import { createNativeTitleMenu, describeControls } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { nativeS18 } from '../../helpers/s18-native.js';
import { createRop1HostContext, settle } from '../../helpers/rop1-host-test-harness.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// Actual title callback/Process/load/swap seam over the real modular Pack-1
// host stack; isolated storage and painter IO. Not another native execution,
// browser proof, or rendered pixel comparison.

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const fingerprint = fingerprintOf(manifest);
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((item) => item.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
const profile = { version: 1, options: [0, 1, 1, 4, 1], endings: [2, 128, 192] };
const characterData = { profileOfRow: () => 1, profileName: () => 'fixture profile' };
const deps = { mapsJson, spritesJson, imageDimensions, profile, characterData };

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`fixture halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('fixture: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`fixture: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

/** Browser-faithful minimal DOM for the real native title mount. */
function fakeDocument() {
  const makeElement = (tag) => {
    const el = {
      tag, tagName: String(tag).toUpperCase(), children: [], parent: null, attrs: {}, listeners: {},
      textContent: '', style: {},
      append(...nodes) {
        for (const node of nodes) {
          if (node === null || node === undefined) continue;
          node.parent = el;
          el.children.push(node);
        }
      },
      appendChild(node) { el.append(node); return node; },
      removeChild(child) {
        const at = el.children.indexOf(child);
        if (at === -1) throw new Error('NotFoundError');
        el.children.splice(at, 1);
        child.parent = null;
        return child;
      },
      replaceChildren(...nodes) { el.children = []; el.append(...nodes); },
      setAttribute(key, value) { el.attrs[key] = value; },
      getAttribute(key) { return el.attrs[key] ?? null; },
      removeAttribute(key) { delete el.attrs[key]; },
      addEventListener(kind, fn) { el.listeners[kind] = fn; },
      removeEventListener(kind, fn) { if (el.listeners[kind] === fn) delete el.listeners[kind]; },
      click() {
        const fn = el.listeners.click;
        if (typeof fn === 'function') fn({ type: 'click', target: el, preventDefault() {} });
      },
      dispatchKey(event) {
        let node = el;
        while (node) {
          const fn = node.listeners?.keydown;
          if (typeof fn === 'function') fn(event);
          if (event.cancelBubble === true) break;
          node = node.parent;
        }
      },
      get firstChild() { return el.children[0] ?? null; },
    };
    return el;
  };
  const doc = {
    created: [], activeElement: null,
    createElement: (tag) => { const el = makeElement(tag); doc.created.push(el); return el; },
    createTextNode: (text) => ({ text, children: [] }),
  };
  const originalCreate = doc.createElement;
  doc.createElement = (tag) => {
    const el = originalCreate(tag);
    el.focus = () => { doc.activeElement = el; };
    el.blur = () => { if (doc.activeElement === el) doc.activeElement = null; };
    return el;
  };
  return { doc, listenersOf: (el) => el.listeners };
}

async function fixture(pack = 1, mapId = 0) {
  // Real save/checkpoint through the product GameSession and saveGame.
  const original = new GameSession({
    ...deps,
    gamePack: { id: pack, opcodes: ROP1_PACK.opcodes },
  });
  original.startNewGame();
  driveIdle(original);
  if (mapId !== 0) {
    original.enterMap(mapId);
    driveIdle(original);
    assert.equal(original.snapshot().mapId, mapId);
  }
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
  saveGame(storage, 'manual:0', original, {
    fingerprint, timerRemainingMs: 123456, playtimeMs: 7890, mapTitle: 'fixture title',
  });
  const rawBefore = [...data.entries()];

  let now = 100000;
  const paints = [];
  const events = [];
  const errors = [];
  const effects = [];
  const messages = [];
  let busy = false;
  let request = 7;
  const gate = {
    issue: () => { events.push('generation'); request += 1; return request; },
    isCurrent: (token) => token === request,
  };
  const audioOwner = {
    snapshot: () => ({ bgmKey: null, ok: true, pending: false }),
    pauseBgm: () => 'paused',
    resumeAudio: () => true,
    stopBgm: () => events.push('stop-title-music'),
    resetSession: () => events.push('audio-reset'),
    markRoomTransition: () => {},
    serviceNativeBgm: () => {},
    suspendNativeBgmPrepare: () => {},
    finishBgmRender: () => false,
    nativeBgmPrepareSuspended: () => false,
    setVolume: () => {},
    playSfx: () => 'pending',
  };
  const noop = () => {};
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen: 'title', request, gate, storage,
    mapsJsonRaw: mapsJson, spritesJsonRaw: spritesJson, imageDimensions, fingerprint,
    profile, characterData,
    lastSnap: original.snapshot(), lastMapId: 0, lastTick: 100000, gameTickMs: 55,
    playtimeMs: 4500, lastPlaytimeTick: 42, retainedNativePlaytimePaused: false,
    timerRun: { running: true, endsAt: 1230000, remainingMs: 654321, minutes: 10 },
    lastDialogueKey: 'old', pageIndex: 5, pagesCache: { key: 'old', pages: [] }, revealShown: 8,
    gameFrame: 2, lastPlacedMapId: 0, armedUseSlot: 3, armedCombineSlot: 4,
    transferDraft: { slot: 3 }, useCursorArmed: true, lastGeometry: { old: true },
    lastPanelSig: 'old', pendingActions: ['old'], playingBgmKey: 'old', bgmPlayOk: true,
    menuRepaintWanted: null, titleMount: null, titleMenu: null,
    titleBtn: { hidden: true }, startBtn: { hidden: false }, newcycleBtn: { hidden: false },
    pauseBtn: { hidden: true },
    Date: { now: () => now }, performance: { now: () => now },
    gameTouchClock: () => now, requestAnimationFrame: noop,
    notify: (message) => messages.push(String(message)),
    reportError: (error) => errors.push(error),
    pauseWithBoundary: (error) => { throw error; },
    ensureTrack: (key, token) => events.push({ audioToken: token, key }),
    desiredTrackKey: () => null,
    getAudioOwner: () => audioOwner,
    quickSaveOwnsInput: () => false,
    isRoomIdle,
    renderer: { invalidate: () => events.push('invalidate-title'), present: noop },
    syncChrome: () => events.push('sync'),
    buildInspector: () => events.push('inspect'),
    refreshTitleMount: noop,
    requestTitlePaint: noop,
    paintTitleMenuOverlay: async () => { paints.push({ owner: 'title', frame: c.gameFrame }); },
    drawTitle: async () => { paints.push({ owner: 'title', frame: c.gameFrame }); },
    processNativeTitleReturn: () => false,
    frameErrorOwnsGameplay: () => false,
    syncTitleDestinationMusic: noop,
    tickTimer: noop,
    syncPlacedBank: noop,
    mapTitleText: () => null,
    tickDialogueReveal: () => false,
    buildTitleMenu: () => events.push('refresh-title'),
    enterGame: () => events.push('fresh-fallback'),
    createTerminalReceipt: (value) => value,
    pushTerminalReceipt: () => {},
  });
  // One live storage cell visible both as `c.localStorage` (tests) and the
  // page-global `localStorage` the title lane reads.
  Object.defineProperty(c, 'localStorage', {
    configurable: true, enumerable: true, writable: true, value: storage,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      const desc = Object.getOwnPropertyDescriptor(c, 'localStorage');
      if (!desc) return null;
      return desc.get ? desc.get.call(c) : desc.value;
    },
    set(value) {
      Object.defineProperty(c, 'localStorage', {
        configurable: true, enumerable: true, writable: true, value,
      });
    },
  });
  c.session = original;
  c.lastSnap = original.snapshot();
  c.runtime.paintOwner = {
    busy: () => busy,
    begin: () => { busy = true; return true; },
    isOwner: (token) => busy && token === c.request,
    finish: () => { busy = false; },
    reset: () => { events.push('paint-reset'); busy = false; },
    markOwnerDirty: noop,
  };
  c.api.paintOwner = c.runtime.paintOwner;
  c.runtime.portraits = { reset: () => events.push('portraits-reset') };
  c.runtime.placedSprites = { reset: () => events.push('placed-reset') };
  c.api.minimapController.forceClose = () => events.push('minimap-close');

  c.renderGame = async (token) => {
    const snap = c.session.snapshot();
    paints.push({ owner: 'game', token, frame: c.gameFrame, map: snap.mapId,
      wait: snap.wait, alpha: snap.alpha, fade: snap.fade && { ...snap.fade }, playtimeMs: c.playtimeMs });
  };
  const actualEffects = c.processEffects;
  c.processEffects = (fx, token) => { effects.push(...fx.map((e) => ({ ...e }))); return actualEffects(fx, token); };
  c.closeTitleMenuSilent = () => { events.push('close-title'); c.titleMenu = null; };
  const actualLoadFromSlot = c.loadFromSlot;
  c.loadFromSlot = (slot, options) => { events.push('validate-load'); return actualLoadFromSlot(slot, options); };

  const menu = createNativeTitleMenu({
    hasCheckpoint: true, checkpointPreview: { mapTitle: 'fixture title', playtime: '', route: 0 },
    endings: [], createdAt: 99000, now: () => now, getProcessFrame: () => c.gameFrame,
  });
  menu.skipTitleGate(); menu.pressKey('ok'); menu.pressKey('ok'); menu.pressKey('ok');
  assert.equal(menu.state.view, 'confirm');
  c.titleMenu = menu;
  c.titleCheckpoint = { slot: 'manual:0', raw: storage.getItem(slotKey('manual:0')) };
  // Observable title-list rebuild: the lane replaces the live menu owner.
  let lastMenu = c.titleMenu;
  const observeRefresh = () => {
    if (c.titleMenu !== lastMenu) events.push('refresh-title');
    lastMenu = c.titleMenu;
  };
  const titleContinueFlow = c.titleContinueFlow;
  c.titleContinueFlow = async (...args) => {
    const result = await titleContinueFlow(...args);
    observeRefresh();
    return result;
  };
  return { c, original, rawBefore, menu, paints, events, messages, effects, errors,
    set: (value) => { now = value; }, busy: (value) => { busy = value; },
    async frame(value) {
      now = value; c.frameLoop(value); await settle(); observeRefresh();
      assert.deepEqual(errors, []);
    },
    storage: () => [...rawBefore].map(([key]) => [key, c.localStorage.getItem(key)]),
  };
}
const count = (f, name) => f.events.filter((x) => x === name).length;
const held = (f) => ({ session: f.c.session, request: f.c.request, gameFrame: f.c.gameFrame,
  lastTick: f.c.lastTick, screen: f.c.screen, storage: f.storage(),
  paintCount: f.paints.length, menu: f.menu.state });

test('continue callback reserves only: live session, request, phase, anchor, storage, display and music remain held', async () => {
  const f = await fixture(), before = held(f);
  await f.c.titleContinueFlow();
  assert.equal(f.c.nativeTitleContinueOwnsInput(), true); assert.deepEqual(held(f), before);
  assert.equal(count(f, 'validate-load'), 0); assert.equal(count(f, 'generation'), 0); assert.equal(count(f, 'stop-title-music'), 0);
  const pending = f.c.pendingNativeTitleContinue;
  await f.c.titleContinueFlow(); f.c.dispatchTitleKey('ok'); f.c.dispatchTitleKey('down'); f.c.dispatchTitleTouch(120, 255);
  assert.equal(f.c.pendingNativeTitleContinue, pending); assert.deepEqual(held(f), before);
});

test('continue uses the existing title 50ms due anchor, then actual load/swap paints game0 once and ordinary game Process paints1/2', async () => {
  // Approved ROP1-B133 (S21-V01): title period 50ms deadline is 100050; waits through 100049 and admits at 100050.
  // Subsequent 55ms gameplay periods wait through 100104 and admit at 100105/100160.
  const f = await fixture(); await f.c.titleContinueFlow(); await f.frame(100049);
  assert.equal(f.c.session, f.original); assert.equal(count(f, 'validate-load'), 0); assert.equal(f.paints.length, 0); assert.equal(f.c.lastTick, 100000);
  await f.frame(100050);
  assert.notEqual(f.c.session, f.original); assert.equal(f.c.screen, 'game'); assert.equal(f.c.pendingNativeTitleContinue, null);
  assert.equal(count(f, 'validate-load'), 1); assert.equal(count(f, 'generation'), 1); assert.deepEqual(f.paints.map((p) => p.frame), [0]);
  // Map0 first waits on opcode6 (direct cursor). The single destination
  // EventMgr service consumes that wait and creates fade1; it cannot also
  // service the newly created fade during the same Process.
  assert.equal(f.paints[0].wait, 'fade'); assert.equal(f.paints[0].alpha, 1);
  assert.equal(f.paints[0].playtimeMs, 7890, 'checkpoint loader6 cannot reset saved playtime like fresh loader6');
  const boundaries = f.effects.filter((e) => e.type === 'frameBoundary'); assert.equal(boundaries.length, 1);
  assert.equal(boundaries[0].kind, 6); assert.equal(boundaries[0].phase, 'initialized'); assert.equal(boundaries[0].reason, 'checkpoint-load');
  assert.equal(boundaries[0].destinationRenderOwner, 'event'); assert.equal(f.effects.some((e) => e.type === 'newGame'), false);
  assert.equal(f.effects.filter((e) => e.type === 'checkpointLoad').length, 1);
  assert.deepEqual(f.storage(), f.rawBefore);
  await f.frame(100104); assert.deepEqual(f.paints.map((p) => p.frame), [0]);
  await f.frame(100105); await f.frame(100160); assert.deepEqual(f.paints.map((p) => p.frame), [0, 1, 2]);
  assert.deepEqual(f.paints.map((p) => p.alpha), [1, 13, 31]);
  assert.equal(count(f, 'validate-load'), 1); assert.equal(count(f, 'generation'), 1);
});

test('map17 checkpoint first fade is serviced once at loader6 frame0, retaining saved playtime7890', async () => {
  const f = await fixture(1, 17); await f.c.titleContinueFlow();
  await f.frame(100050); await f.frame(100105); await f.frame(100160);
  assert.deepEqual(f.paints.map((p) => p.map), [17, 17, 17]);
  assert.deepEqual(f.paints.map((p) => p.frame), [0, 1, 2]);
  assert.deepEqual(f.paints.map((p) => p.alpha), [13, 31, 58]);
  assert.equal(f.paints[0].playtimeMs, 7890);
  assert.equal(f.effects.filter((e) => e.type === 'frameBoundary' && e.reason === 'checkpoint-load').length, 1);
  assert.equal(f.effects.some((e) => e.type === 'newGame'), false);
  assert.equal(count(f, 'validate-load'), 1); assert.equal(count(f, 'generation'), 1);
  assert.deepEqual(f.storage(), f.rawBefore);
});

for (const changed of ['valid-replacement', 'corrupt', 'deleted']) test(`continue rechecks frozen checkpoint after ${changed} during callback/Process gap`, async () => {
  const f = await fixture(); await f.c.titleContinueFlow(); const before = held(f);
  if (changed === 'valid-replacement') saveGame(f.c.localStorage, 'manual:0', f.original, { fingerprint: f.c.fingerprint, timerRemainingMs: 123456, playtimeMs: 7891, mapTitle: 'replacement title' });
  else if (changed === 'corrupt') f.c.localStorage.setItem(slotKey('manual:0'), '{broken');
  else f.c.localStorage.removeItem(slotKey('manual:0'));
  const changedStorage = f.storage(); assert.notDeepEqual(changedStorage, before.storage);
  await f.frame(100050);
  assert.equal(f.c.pendingNativeTitleContinue, null); assert.equal(f.c.session, before.session); assert.equal(f.c.request, before.request);
  assert.equal(f.c.gameFrame, before.gameFrame); assert.equal(f.c.screen, 'title');
  assert.equal(count(f, 'validate-load'), 0); assert.equal(count(f, 'generation'), 0); assert.equal(count(f, 'refresh-title'), 1);
  assert.equal(count(f, 'stop-title-music'), 0); assert.equal(f.paints.length, 0);
  assert.deepEqual(f.storage(), changedStorage, 'reconfirmation cannot rewrite the external storage change');
  // S06-sweep extra: the title-list refresh notice is not frame text, so
  // pack 1 leaves #status unchanged; the rebuild itself is counted above.
  assert.equal(f.messages.filter((message) => message.includes('저장 데이터가 변경')).length, 0);
});

for (const barrier of ['hidden', 'paint-busy', 'title-paint-busy']) test(`continue reservation survives ${barrier} without early load or paint`, async () => {
  const f = await fixture(); await f.c.titleContinueFlow(); const reservation = f.c.pendingNativeTitleContinue;
  if (barrier === 'hidden') f.c.appHidden = true; else if (barrier === 'title-paint-busy') f.c.titlePaintBusy = true; else f.busy(true);
  await f.frame(100050); assert.equal(f.c.session, f.original); assert.equal(count(f, 'validate-load'), 0); assert.equal(f.paints.length, 0);
  assert.equal(f.c.pendingNativeTitleContinue, reservation);
  if (barrier === 'hidden') f.c.appHidden = false; else if (barrier === 'title-paint-busy') f.c.titlePaintBusy = false; else f.busy(false);
  await f.frame(100100); assert.notEqual(f.c.session, f.original); assert.equal(count(f, 'validate-load'), 1); assert.deepEqual(f.paints.map((p) => p.frame), [0]);
});

for (const stale of ['menu', 'request', 'screen', 'gate']) test(`continue cancels stale ${stale} ownership without loading storage or swapping`, async () => {
  const f = await fixture(); await f.c.titleContinueFlow();
  if (stale === 'menu') f.c.titleMenu = createNativeTitleMenu({ hasCheckpoint: false, endings: [] });
  if (stale === 'request') f.c.request += 1;
  if (stale === 'screen') f.c.screen = 'game';
  if (stale === 'gate') f.c.gate.isCurrent = () => false;
  f.set(100050); f.c.processNativeTitleContinue(100050);
  assert.equal(f.c.pendingNativeTitleContinue, null); assert.equal(f.c.session, f.original);
  assert.equal(count(f, 'validate-load'), 0); assert.equal(count(f, 'generation'), 0); assert.deepEqual(f.storage(), f.rawBefore); assert.equal(f.paints.length, 0);
});

for (const pack of [2, 3, 4, 5, 6]) test(`Pack${pack} continue retains immediate validated load/swap, without a Pack1 pending reservation`, async () => {
  const f = await fixture(pack); await f.c.titleContinueFlow();
  assert.equal(f.c.pendingNativeTitleContinue, null); assert.notEqual(f.c.session, f.original); assert.equal(count(f, 'validate-load'), 1);
  assert.equal(count(f, 'generation'), 1); assert.deepEqual(f.paints.map((p) => p.frame), [0]); assert.deepEqual(f.storage(), f.rawBefore);
});

for (const failureAt of ['confirm', 'process', 'loader']) test(`ROP1-B56: a checkpoint read failure at ${failureAt} after preview keeps the title and prior progress for retry`, async () => {
  // NewGameSub_KeyPressed 0x5a254..0x5a270 reserves loader6 without rereading;
  // GameData_LoadGame 0x3bd08 -> 0x3be20..0x3be30 selects map105 on read failure.
  // Approved ROP1-B56 rejects that silent opening and keeps the frozen preview.
  const f = await fixture(), c = f.c, read = c.localStorage.getItem.bind(c.localStorage);
  const before = held(f), bytes = f.storage(), playtime = c.playtimeMs; let reads = 0;
  c.localStorage.getItem = (key) => {
    reads++;
    if (failureAt === 'confirm' || (failureAt === 'process' && reads >= 2) || (failureAt === 'loader' && reads >= 3)) throw Error('late checkpoint read failure');
    return read(key);
  };
  await c.titleContinueFlow();
  if (failureAt === 'confirm') {
    assert.equal(c.pendingNativeTitleContinue, null, 'a failed confirmation read reserves nothing');
  } else {
    assert.ok(c.pendingNativeTitleContinue, 'Continue still reserves the native loader');
    await f.frame(100050);
    assert.equal(c.pendingNativeTitleContinue, null, 'the failed loader releases its reservation');
  }
  assert.equal(c.screen, 'title'); assert.equal(c.session, before.session); assert.equal(c.request, before.request);
  assert.equal(c.playtimeMs, playtime); assert.equal(count(f, 'generation'), 0); assert.equal(count(f, 'refresh-title'), 0);
  assert.equal(count(f, 'validate-load'), failureAt === 'loader' ? 1 : 0); assert.deepEqual(f.paints, []);
  c.localStorage.getItem = read;
  assert.equal(c.gameFrame, before.gameFrame, 'no frame advance');
  assert.deepEqual(c.titleMenu.state, before.menu, 'the frozen confirmation is unchanged');
  assert.deepEqual(f.storage(), bytes, 'read failure never deletes or rewrites the checkpoint');
  assert.ok(f.messages.some((m) => m.startsWith('불러오기 실패:')), 'the failed read is reported');
  await c.titleContinueFlow();
  assert.ok(c.pendingNativeTitleContinue, 'a retry can reserve the same frozen checkpoint');
  await f.frame(100100);
  assert.equal(c.screen, 'game'); assert.equal(c.session.snapshot().mapId, 0); assert.equal(c.playtimeMs, 7890);
});

for (const pack of [2, 3, 4, 5, 6]) test(`S15-V02: Pack${pack} still refreshes a represented checkpoint when its read fails`, async () => {
  const f = await fixture(pack), before = held(f);
  f.c.localStorage.getItem = () => { throw Error('late checkpoint read failure'); };
  await f.c.titleContinueFlow();
  assert.equal(f.c.screen, 'title'); assert.equal(f.c.session, before.session); assert.equal(f.c.request, before.request);
  assert.equal(count(f, 'refresh-title'), 1); assert.equal(count(f, 'validate-load'), 0); assert.equal(f.c.pendingNativeTitleContinue, null);
});

for (const failureAt of ['confirm', 'process']) test(`ROP1-B56: denied Storage property at ${failureAt} after preview keeps the title`, async () => {
  const f = await fixture(), c = f.c, storage = c.localStorage, bytes = f.storage(), playtime = c.playtimeMs, before = held(f); let denied = false;
  Object.defineProperty(c, 'localStorage', { configurable: true, get() { if (denied) throw Error('Storage property denied'); return storage; } });
  if (failureAt === 'confirm') {
    denied = true; await c.titleContinueFlow(); assert.equal(c.pendingNativeTitleContinue, null);
  } else {
    await c.titleContinueFlow(); assert.ok(c.pendingNativeTitleContinue);
    denied = true; await f.frame(100050); assert.equal(c.pendingNativeTitleContinue, null);
  }
  assert.equal(c.screen, 'title'); assert.equal(c.session, f.original); assert.equal(c.playtimeMs, playtime);
  assert.equal(count(f, 'generation'), 0); assert.deepEqual(f.paints, []);
  denied = false;
  assert.equal(c.gameFrame, before.gameFrame, 'no frame advance');
  assert.deepEqual(c.titleMenu.state, before.menu, 'the frozen confirmation is unchanged');
  assert.deepEqual(f.storage(), bytes, 'the denied read never rewrites the checkpoint');
  assert.ok(f.messages.some((m) => m.startsWith('불러오기 실패:')));
});

for (const failureAt of [1, 2]) test(`ROP1-B56: transient failure on identity read ${failureAt} keeps the title and allows a retry`, async () => {
  const f = await fixture(), c = f.c, read = c.localStorage.getItem.bind(c.localStorage); let reads = 0;
  c.localStorage.getItem = (key) => { if (++reads === failureAt) throw Error('transient read failure'); return read(key); };
  await c.titleContinueFlow();
  if (failureAt === 1) {
    assert.equal(c.pendingNativeTitleContinue, null);
  } else {
    assert.ok(c.pendingNativeTitleContinue); await f.frame(100050); assert.equal(c.pendingNativeTitleContinue, null);
  }
  assert.equal(c.screen, 'title'); assert.equal(c.session, f.original); assert.equal(c.playtimeMs, 4500);
  assert.equal(count(f, 'generation'), 0); assert.equal(count(f, 'validate-load'), 0); assert.deepEqual(f.paints, []);
  assert.ok(f.messages.some((m) => m.startsWith('불러오기 실패:')));
  c.localStorage.getItem = read; await c.titleContinueFlow(); assert.ok(c.pendingNativeTitleContinue);
  await f.frame(100100); assert.equal(c.screen, 'game'); assert.equal(c.session.snapshot().mapId, 0); assert.equal(c.playtimeMs, 7890);
});

const control = (node, id) => node.getAttribute?.('data-control') === id ? node : (node.children ?? []).map((child) => control(child, id)).find(Boolean);
async function mounted() {
  const f = await fixture();
  const { doc } = fakeDocument();
  const frameWrap = doc.createElement('div');
  Object.assign(f.c, { doc, console: { error: (e) => f.errors.push(e) } });
  f.c.dom.frameWrap = frameWrap;
  f.c.syncTitleLayer(); assert.deepEqual(f.errors, []);
  return { ...f, doc, layer: f.c.titleLayer };
}

test('actual mounted continue button reserves once and a repeated retained click cannot load before Process', async () => {
  const f = await mounted(), button = control(f.c.titleMount.element, 'continue-0'); assert.ok(button); button.click(); await settle();
  assert.equal(f.c.nativeTitleContinueOwnsInput(), true); const reservation = f.c.pendingNativeTitleContinue;
  button.click(); await settle(); assert.equal(f.c.pendingNativeTitleContinue, reservation); assert.equal(count(f, 'validate-load'), 0);
  await f.frame(100050); assert.equal(count(f, 'validate-load'), 1); assert.equal(count(f, 'generation'), 1);
});

for (const replaced of ['menu', 'screen']) test(`detached old mounted continue button cannot load after ${replaced} replacement`, async () => {
  const f = await mounted(), button = control(f.c.titleMount.element, 'continue-0'); assert.ok(button); f.c.titleMount.unmount(); f.c.titleMount = null;
  if (replaced === 'menu') f.c.titleMenu = createNativeTitleMenu({ hasCheckpoint: false, endings: [] }); else f.c.screen = 'game';
  f.c.syncTitleLayer(); button.click(); await settle(); assert.equal(f.c.pendingNativeTitleContinue, null); assert.equal(count(f, 'validate-load'), 0); assert.equal(f.c.session, f.original);
});

// LoadFrame_setLoadWhat(6) 0x4d548 -> LoadFrame_SetElementFunc 0x4d4ec:
// MainFrame_NullKey 0x4d978 owns both keys until loading finishes. The
// point dispatchers 0x4d980/0x4d9a8 use checkPointCancel 0x4dc94 and
// NullPoint 0x4d97c; a cancel-zone press sends -16 to NullKey. The
// asynchronous browser image decode must keep that same input boundary.
test('INT-09: APK loader6 routes cancel touch through NullKey and discards all input', () => {
  assert.deepEqual(nativeS18('loader_input'), {
    keys: ['0x4d978', '0x4d978'], pointPress: '0x4dc94', pointRelease: '0x4d97c',
    cancelKeys: [-16], releasedPoints: [[200, 300]], unchanged: true,
  });
});

async function decodingTitle() {
  const f = await mounted(), c = f.c; let resolve, reject;
  c.minigameTimerStrip = () => null; c.mgTimerStripTask = new Promise((yes, no) => { resolve = yes; reject = no; });
  const button = control(c.titleMount.element, 'continue-0'), cancel = control(c.titleMount.element, 'cancel');
  const [x, y, w, h] = describeControls(f.menu.state).find((item) => item.id === 'cancel').rect;
  button.click(); await settle(); const owner = c.pendingNativeTitleContinue;
  await f.frame(100050);
  return { ...f, button, cancel, point: [x + w / 2, y + h / 2], owner,
    async finish(failed = false) { f.set(100065); if (failed) reject(Error('decode failed')); else resolve({}); await settle(); },
  };
}

for (const failed of [false, true]) test(`INT-09: pending decode keeps loader input through ${failed ? 'failure' : 'success'}`, async () => {
  const f = await decodingTitle(), c = f.c, before = f.menu.state;
  try {
    assert.equal(c.frameLoop.nativeTimer.busy, true); assert.equal(c.nativeTitleContinueOwnsInput(), true);
    assert.equal(c.pendingNativeTitleContinue, f.owner); assert.equal(c.titleMount.element.getAttribute('inert'), '');
    c.dispatchTitleKey('cancel'); c.dispatchTitleKey('cancel'); c.dispatchTitleKey('ok');
    c.dispatchTitleTouch(...f.point); f.cancel.click(); f.button.click();
    f.cancel.dispatchKey({ key: 'Escape', target: f.cancel, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.cancelBubble = true; } });
    await c.titleContinueFlow();
    assert.equal(c.processNativeTitleContinue(100055), true);
    await f.frame(100055);
    assert.deepEqual(f.menu.state, before); assert.equal(c.session, f.original); assert.equal(c.screen, 'title');
    assert.equal(c.pendingNativeTitleContinue, f.owner); assert.equal(count(f, 'validate-load'), 1);
    assert.equal(count(f, 'generation'), 0); assert.equal(f.paints.length, 0);
  } finally { await f.finish(failed); }
  assert.equal(c.screen, 'game'); assert.equal(c.pendingNativeTitleContinue, null); assert.equal(c.nativeTitleContinueOwnsInput(), false);
  assert.equal(c.frameLoop.nativeTimer.busy, false); assert.equal(count(f, 'validate-load'), 1); assert.equal(count(f, 'generation'), 1);
  assert.deepEqual(f.paints.map((p) => ({ owner: p.owner, frame: p.frame })), [{ owner: 'game', frame: 0 }]);
  assert.equal(c.timerRun.remainingMs, 123441); assert.equal(c.timerRun.bankedElapsedMs, 15);
  assert.deepEqual(f.storage(), f.rawBefore); assert.deepEqual(f.errors, []);
});

for (const stale of ['request', 'session', 'menu', 'screen', 'gate', 'new-owner']) test(`INT-09: ${stale} invalidates the pending decoded load without replacing its successor`, async () => {
  const f = await decodingTitle(), c = f.c; let successor = null;
  if (stale === 'request') c.request++;
  if (stale === 'session') c.session = { replacement: true };
  if (stale === 'menu') c.titleMenu = createNativeTitleMenu({ hasCheckpoint: false, endings: [] });
  if (stale === 'screen') c.screen = 'game';
  if (stale === 'gate') c.gate.isCurrent = () => false;
  if (stale === 'new-owner') {
    c.pendingNativeTitleContinue = null; c.reserveNativeTitleContinue('manual:0'); successor = c.pendingNativeTitleContinue;
    assert.notEqual(successor, f.owner);
  }
  const session = c.session, menu = c.titleMenu, request = c.request, screen = c.screen;
  await f.finish();
  assert.equal(c.session, session); assert.equal(c.titleMenu, menu); assert.equal(c.request, request); assert.equal(c.screen, screen);
  assert.equal(c.pendingNativeTitleContinue, successor); assert.equal(count(f, 'validate-load'), 1);
  assert.equal(count(f, 'generation'), 0); assert.equal(f.paints.length, 0); assert.deepEqual(f.storage(), f.rawBefore);
  assert.equal(c.frameLoop.nativeTimer.busy, false); assert.deepEqual(f.errors, []);
});

test('INT-09: synchronous load preflight failure releases the title input owner', async () => {
  const f = await mounted(), c = f.c;
  control(c.titleMount.element, 'continue-0').click(); await settle();
  Object.defineProperty(c.state.session, 'profile', {
    configurable: true,
    get() { throw Error('profile unavailable'); },
  });
  await f.frame(100050);
  assert.equal(c.pendingNativeTitleContinue, null); assert.equal(c.nativeTitleContinueOwnsInput(), false);
  assert.equal(c.session, f.original); assert.equal(c.screen, 'title'); assert.equal(count(f, 'generation'), 0);
  c.dispatchTitleKey('cancel'); assert.equal(f.menu.state.view, 'new');
});

test.after(() => {
  delete globalThis.localStorage;
});
