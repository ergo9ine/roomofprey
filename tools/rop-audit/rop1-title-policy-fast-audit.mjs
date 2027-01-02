#!/usr/bin/env node

// Native caller contracts + real title/splash/overlay controllers and host paths.
// Controlled paints, clock, DOM and audio I/O; no browser, service or native CPU.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROP2_PACK, getActiveGamePack, setActiveGamePack } from '../../src/game/registry.js';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { createRop1AuditContext, extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { checkpointMemory } from './rop1-checkpoint-fast-audit.mjs';
import { HOST_NAMES as MENU_HOST_NAMES, loadMenuModules } from './rop1-menu-return-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = b => createHash('sha256').update(b).digest('hex');
const plain = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const CANDIDATE_IDS = Object.freeze(['exit-row-does-not-exit', 'ranking-row-offline-substitute',
  'title-bgm-waits-for-gesture', 'title-menu-keypad-2-8-inverted', 'title-dismiss-fullscreen-ad-absent',
  'splash-handoff-gated-on-paint-and-title-art', 'netmenu-open-state-ignores-must-rank-read', 'netmenu-geometry-hardcoded-center']);
export const HOST_NAMES = Object.freeze([...MENU_HOST_NAMES, 'enterStartupSplash', 'splashLive', 'commitSplashPaint',
  'splashOwnerTick', 'handoffSplashToTitle', 'drawTitle', 'buildTitleMenu', 'closeTitleMenuSilent', 'chooseTitleCheckpoint',
  'childItems', 'dispatchTitleKey', 'dispatchTitleTouch', 'handleTitleIntent', 'openRankingOverlay', 'closeRankingOverlay',
  'openExitOverlay', 'closeExitOverlay', 'installFirstGestureHooks',
  // handleTitleIntent now reserves loader4/continue through these (native TitleFrame_KeyPressed
  // reserves, a later Process installs). Real functions, extracted; they return before touching
  // any owner while the pack-neutral GAME_PACK below is not Pack1.
  'reserveNativeTitleDismiss', 'reserveNativeTitleContinue']);

export function readTitlePolicyContract(bytes) {
  const native = readReviewedNative(bytes), word = at => native.read(at, 4).readUInt32LE();
  const literal = at => { const w = word(at); assert.equal((w >>> 16) & 15, 15); assert.ok(w & 0x800000); return word(at + 8 + (w & 4095)); };
  const globals = {};
  for (const [name, add, base, slotAt, slot, address] of [
    ['mustRankRead', 0x58710, 0x586fc, 0x5872c, 0x9f4, 0x77ef0],
    ['mustRead', 0x58710, 0x586fc, 0x58718, 0xa3c, 0x77ef1],
    ['lcd', 0x587f8, 0x587ec, 0x587f4, 0x7c0, 0x8b948],
    ['titleLatchInit', 0x5e250, 0x5e240, 0x5e278, 0xa78, 0x82a0d],
    ['titleLatchRender', 0x5de8c, 0x5de80, 0x5de84, 0xa78, 0x82a0d],
    ['netStateWrite', 0x58260, 0x58254, 0x58258, 0x8dc, 0x8f962],
    ['netStateRead', 0x587f8, 0x587ec, 0x58828, 0x8dc, 0x8f962],
  ]) {
    assert.equal(add + 8 + literal(base), 0x766b0); assert.equal(literal(slotAt), slot);
    assert.equal(word(0x766b0 + slot), address); globals[name] = address;
  }
  for (const [at, value] of [[0x51f60, 0xe3500004], [0x51f64, 0x908ff100], [0x51f80, 0xe3a0001b],
    [0x5dd90, 0xe3a00008], [0x5dea8, 0xe3520000], [0x5e12c, 0xe3a03001], [0x5e130, 0xe5c63000],
    [0x5e27c, 0xe3a02000], [0x5e284, 0xe5c32000], [0x5e1f8, 0xe3530009],
    [0x49064, 0xe3a03000], [0x49068, 0xe5803000], [0x4918c, 0xe3530032],
    [0x4e40c, 0xe2833001], [0x4e410, 0xe5803000], [0x5873c, 0x13a05005], [0x5826c, 0xe5c40000],
    [0x58818, 0x02435033], [0x58918, 0xe285200a], [0x58958, 0xe2852028], [0x589a0, 0xe2852070],
    [0x58afc, 0xe285904d], [0x58b00, 0xe24bb01e], [0x58b4c, 0xe28bb01e], [0x58b98, 0xe3a0103c], [0x58ba4, 0xe285305a]]) {
    assert.equal(word(at), value, `Reviewed instruction @${at.toString(16)}`);
  }
  const branch = (at, target) => { const w = word(at); assert.equal((w >>> 25) & 7, 5);
    assert.equal((at + 8 + ((w & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const p of [[0x51f6c, 0x51f8c], [0x51f70, 0x51f98], [0x51f74, 0x51fa8], [0x51f78, 0x51fb0], [0x51f7c, 0x51f80],
    [0x51f88, 0x651b8], [0x651c4, 0x6626c], [0x6629c, 0x66238], [0x6978c, 0x65954],
    [0x51fbc, 0x696ac], [0x51fc0, 0x69740], [0x51fcc, 0x586f8],
    [0x5e218, 0x696ac], [0x5e21c, 0x69740], [0x5a354, 0x696ac], [0x5a358, 0x69740],
    [0x5a3b0, 0x696ac], [0x5a3b4, 0x69740], [0x5a398, 0x5a350],
    [0x5201c, 0x515f0], [0x5a2dc, 0x515f0], [0x51610, 0x51570], [0x51618, 0x51570],
    [0x5dd94, 0x5c9d0], [0x5deb8, 0x5e124], [0x5e128, 0x5c76c],
    [0x4909c, 0x5dd44], [0x491a4, 0x49098], [0x58708, 0x5c62c], [0x58748, 0x58254],
    [0x58860, 0x58898], [0x58864, 0x58a74], [0x58868, 0x58a74]]) branch(...p);
  const spans = [[0x51f54, 136], [0x51fdc, 128], [0x5a29c, 340], [0x515f0, 56], [0x51570, 72],
    [0x651b8, 16], [0x6626c, 56], [0x696ac, 72], [0x69740, 92], [0x5dd44, 124], [0x5de7c, 832],
    [0x5e23c, 108], [0x5e1e8, 84], [0x49038, 96], [0x49098, 52], [0x490cc, 232], [0x4e3f8, 76],
    [0x586f8, 200], [0x58254, 76], [0x587e8, 0x589cc - 0x587e8], [0x58a74, 0x58bb8 - 0x58a74],
    ...[0x9f4, 0xa3c, 0x7c0, 0xa78, 0x8dc].map(s => [0x766b0 + s, 4])];
  return { native, globals, reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}

export function nativeTitleMove(selection, count, key) {
  assert.ok([3, 5].includes(count)); assert.ok(Number.isInteger(selection) && selection >= 0 && selection < count);
  assert.ok([-1, -2, 50, 56].includes(key));
  return (selection + (key === -1 || key === 50 ? count - 1 : 1)) % count;
}
export function nativeRankEntryState(mustRankRead) {
  assert.ok(Number.isInteger(mustRankRead) && mustRankRead >= 0 && mustRankRead <= 255);
  // NetMenu_OnMsgOpen(0), sampled flag AFTER optional NewGameSub_LoadFile.
  return mustRankRead === 0 ? 0 : 5;
}
export function nativeSplashStep(counter) {
  assert.ok(Number.isInteger(counter) && counter >= 0 && counter <= 1001);
  return counter > 1000 ? 0 : counter + 1;
}
export function nativeNetworkAnchors(cx, cy, netState, sel) {
  assert.ok(Number.isInteger(cx) && Number.isInteger(cy) && cx > 0 && cy > 0);
  assert.ok([0, 1, 2].includes(netState)); assert.ok([0, 1].includes(sel));
  const y = cy - 51; // Only no-game, no-popup states0/1/2.
  return netState === 0 ? [['net:best-record', cx, y + 10], ['net:0', cx, y + 40], ['rtcm:13', cx, y + 112]]
    : [[`net:${netState}`, cx, y + 10], ['rtcm:11', cx - 30, y + 77], ['rtcm:12', cx + 30, y + 77], ['underline', cx - 30 + 60 * sel, y + 90]];
}

export async function loadTitlePolicyModules(root) {
  const modules = await loadMenuModules(root);
  for (const [key, file] of Object.entries({ title: 'src/packs/rop1/presentation/ui/native-title-menu.js', startup: 'src/packs/rop1/presentation/ui/native-startup-splash.js',
    network: 'src/packs/rop1/presentation/ui/native-network-menu.js', networkRender: 'src/packs/rop1/presentation/render/native-network-menu.js',
    networkText: 'src/resources/native-network-text.js', menuText: 'src/resources/native-menu-text.js',
    renderer: 'tests/helpers/legacy-canvas2d-renderer.js', titleRender: 'src/packs/rop1/presentation/render/title.js', overlayScale: 'src/packs/rop1/presentation/ui/native-overlay-scale.js',
    spriteModule: 'src/resources/sprites.js', fontModule: 'src/platform/classic/font.js' })) {
    modules[key] = await import(pathToFileURL(resolve(root, file)).href);
  }
  const json = (name) => JSON.parse(readFileSync(resolve(root, `public/assets/${name}.json`), 'utf8'));
  modules.sprites = modules.spriteModule.loadSprites(json('sprites'));
  modules.bitmapFont = modules.fontModule.createBitmapFont(json('font'));
  modules.dom = extractHostFunctions(readFileSync(resolve(root, 'tests/native-network-menu.test.js'), 'utf8'), ['stubDoc']);
  return modules;
}
function planSprites() {
  const dir = () => ({ parts: [{ flags: 0, image: 0, x: 0, y: 0 }] });
  const seq = () => ({ frameCount: 1, frames: [{ directions: [dir(), dir(), dir(), dir()] }] });
  return { rcno: { name: 's/RCNO', parsed: { sequences: [seq(), seq(), seq()] } } };
}
function planFor(modules, state) {
  return modules.networkRender.networkMenuPlan(state, planSprites(), {
    networkText: modules.networkText.getNetworkText, rtcm: modules.menuText.getRtcm,
  });
}
/** Minimal 2D surface for title/splash composition and menu paint adapters. */
function titleSurface() {
  const noop = () => {};
  return {
    canvas: null, save: noop, restore: noop, drawImage: noop, fillRect: noop, strokeRect: noop,
    beginPath: noop, closePath: noop, rect: noop, clip: noop, arc: noop, fill: noop, stroke: noop,
    translate: noop, scale: noop, rotate: noop, setTransform: noop, clearRect: noop,
    fillText: noop, measureText: () => ({ width: 10 }), putImageData: noop,
    globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', font: '',
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
}

/**
 * Reuse the network-test DOM helper without a vm sandbox and add the two
 * lookup seams the modular title/overlay lanes use (`getElementById`, canvas
 * contexts). Rejected controlled paints fail before touching the document.
 * @param {any} modules
 * @param {{ paintAccepted: boolean }} controls
 * @returns {any}
 */
function titleDom(modules, controls) {
  const create = new Function(`return (${modules.dom.source});`)();
  const dom = create(), doc = dom.doc;
  const baseCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    if (tag === 'canvas' && !controls.paintAccepted) throw new Error('controlled rejected paint');
    const element = baseCreate(tag);
    if (tag === 'canvas') element.getContext = () => titleSurface();
    return element;
  };
  doc.getElementById = (id) => {
    const walk = (element) => {
      if (!element) return null;
      if ((element.id ?? element.attrs?.id) === id) return element;
      for (const child of element.children ?? []) {
        const hit = walk(child);
        if (hit) return hit;
      }
      return null;
    };
    return walk(dom.root);
  };
  return dom;
}

/** Run one synchronous title operation with the browser globals the lanes expect. */
function withTitleGlobals(h, fn) {
  const previous = {
    document: globalThis.document,
    window: globalThis.window,
    localStorage: globalThis.localStorage,
  };
  globalThis.document = h.dom.doc;
  globalThis.window = h.window;
  globalThis.localStorage = h.storage;
  try {
    return fn();
  } finally {
    restoreTitleGlobals(previous);
  }
}

/** Async variant for owner ticks that settle title/ranking paint promises. */
async function withTitleGlobalsAsync(h, fn) {
  const previous = {
    document: globalThis.document,
    window: globalThis.window,
    localStorage: globalThis.localStorage,
  };
  globalThis.document = h.dom.doc;
  globalThis.window = h.window;
  globalThis.localStorage = h.storage;
  try {
    return await fn();
  } finally {
    restoreTitleGlobals(previous);
  }
}

/** @param {{ document: any, window: any, localStorage: any }} previous */
function restoreTitleGlobals(previous) {
  for (const key of ['document', 'window', 'localStorage']) {
    if (previous[key] === undefined) delete globalThis[key];
    else globalThis[key] = previous[key];
  }
}

/** Network overlays consult the registry's active pack for their owner id. */
function withNeutralActivePack(fn) {
  const previous = getActiveGamePack();
  setActiveGamePack(ROP2_PACK);
  try {
    return fn();
  } finally {
    setActiveGamePack(previous);
  }
}

export function titlePolicyHost(host, modules, { muted = false } = {}) {
  void host; // Hash/extraction identity only; execution uses the installed modular lanes.
  const players = [], events = [], storage = checkpointMemory();
  const profile = modules.profile.storeProfile(storage, { format: 'roomofprey-profile-v1', version: 1,
    options: [5, 0, 0, 0, 0], endings: [0, 0, 0] });
  storage.writes.length = 0;
  const controls = { paintAccepted: true }, time = { now: 0 };
  const dom = titleDom(modules, controls), doc = dom.doc;
  const listeners = new Map(), titleRenders = [], rendererRequests = [], plans = [], intents = [], pending = [];
  doc.addEventListener = (type, fn) => {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(fn);
  };
  const canvas = { width: 999, height: 777, getContext: () => titleSurface() };
  const renderer = new modules.renderer.Renderer(canvas);
  renderer.setEffectsHost({ playBg: id => rendererRequests.push(id) });
  renderer.renderTitle = async state => { titleRenders.push({ bgm: state.bgm, ops: state.ops.length }); return 'painted'; };
  renderer.present = () => false; // Display presentation is an explicit double.
  renderer.font = modules.bitmapFont;
  renderer.loadImage = async (url, format) => ({ url, format, width: 8, height: 8,
    getContext: () => ({ getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) }) });
  const win = { matchMedia: () => ({ matches: false }) };
  // The retired menu-return host ran a Pack-neutral title shell. Keep the
  // dispatcher pack neutral (id 0, not 1) so the Pack-1 deferred loader4/
  // continue reservation flow stays outside this audit exactly as before.
  const options = {
    screen: 'title', session: null, request: 1, gate: { issue: () => 1, isCurrent: (n) => n === 1 }, muted,
    profile, localStorage: storage, catalogs: {}, linkedText: {}, manifest: modules.manifest,
    bgmAudio: modules.assets.bgmAudio, GAME_PACK: { id: 0, audio: null }, fingerprint: 'controlled-empty-checkpoint',
    nativeMenu: modules.nativeMenu.createNativeMenu(), timerRun: { running: true, endsAt: 1060000, remainingMs: 60000, minutes: 1 },
    Date: { now: () => 1000000 }, gameFrame: 0, lastMapId: null, lastDialogueKey: null,
    pageIndex: 0, revealShown: 0, pagesCache: { key: null, pages: [] }, INSPECT: false,
    startBtn: { disabled: true }, document: doc, window: win, sprites: modules.sprites,
    bitmapFont: modules.bitmapFont, iconItems: [], iconAdvances: null,
    dom: { frameWrap: dom.root, canvas }, doc, win, renderer,
    notify: text => events.push({ type: 'notice', text }),
    reportError: e => { throw e; },
    pauseWithBoundary: error => { throw error; },
    renderGame: () => events.push({ type: 'supplied-render', frame: c.gameFrame, menu: c.nativeMenu.isOpen() }),
    ports: { createPlayer(src) {
      const p = { originalSrc: src, src, currentTime: 37, playCalls: 0, playTimes: [], pauseCalls: 0,
        play() { this.playCalls += 1; this.playTimes.push(this.currentTime); }, pause() { this.pauseCalls += 1; },
        removeAttribute(name) { if (name === 'src') this.src = ''; }, load() {} };
      players.push(p);
      return p;
    } },
  };
  let c;
  withTitleGlobals({ dom, window: win, storage }, () => {
    c = createRop1AuditContext(options);
    // The boot lane installs its inert effects host; keep this audit's BGM
    // request recorder instead, exactly as the retired host did.
    renderer.setEffectsHost({ playBg: id => rendererRequests.push(id) });
    c.pack = { id: 0, audio: null };
    c.dom = c.state.dom;
    c.dom.frameWrap = dom.root;
    c.dom.canvas = canvas;
    Object.assign(c, modules.startup, {
      GAME_PACK: { id: 0, audio: null }, pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
      ...modules.network, document: doc, window: win, renderer,
      linkedText: {}, RUN_SLOT: modules.saves.RUN_SLOT, fingerprint: 'controlled-empty-checkpoint',
      createNativeTitleMenu: create => modules.title.createNativeTitleMenu({ ...create, createdAt: time.now, now: () => time.now }),
      titleMenu: null, titleMount: null, titleMountSig: null, titleCheckpoint: null, titlePaintWanted: false,
      pendingFreshCommit: null, deletedCheckpointPreview: null,
      ensureTitleLayer: () => null, syncTitleLayer: () => {}, refreshTitleMount: () => {},
      rankingOverlay: null, exitOverlay: null,
      paintRankingOverlay: () => {
        if (c.rankingOverlay) plans.push(plain(planFor(modules, c.rankingOverlay.controller.state)));
      },
      splash: null, splashArt: null, splashTitleReady: false, splashShownThisBoot: false, lastSplashTick: 0,
      titleFrame: 0, startBtn: { disabled: true }, INSPECT: false, titleLayout: modules.titleRender.titleLayout,
      singleImage: modules.assets.singleImage, groupChildren: modules.assets.groupChildren,
    });
    // The audio lane registered this host's gesture hooks from
    // createAudioOwner; each host context owns its state, so only the
    // duplicate explicit install is refused.
    assert.equal(c.installFirstGestureHooks(c.audioOwner), false, 'Duplicate hook registration refused');
  });
  const actualDraw = c.drawTitle;
  c.drawTitle = (...args) => { const p = actualDraw(...args); pending.push(p); return p; };
  const actualIntent = c.handleTitleIntent;
  c.handleTitleIntent = intent => { intents.push(plain(intent)); return actualIntent(intent); };
  return { ctx: c, dom, window: win, time, controls, titleRenders, rendererRequests, plans, intents, canvas,
    players, events, storage, audio: () => plain(c.audioOwner.snapshot()),
    playerRows: () => players.map(p => ({ src: p.src, originalSrc: p.originalSrc, time: p.currentTime,
      plays: p.playCalls, playTimes: [...p.playTimes], pauses: p.pauseCalls })),
    activate: (type = 'click', isTrusted = true) => { for (const fn of listeners.get(type) ?? []) fn({ type, isTrusted }); },
    settle: async () => { await Promise.all(pending); await Promise.resolve(); } };
}

export async function replayTitleEntry(host, modules, { artTick = 0, titleTick = 0, paintTick = 0, earlyActivation = false,
  action = 'none', muted = false } = {}) {
  for (const n of [artTick, titleTick, paintTick]) assert.ok(Number.isInteger(n) && n >= 0 && n <= 160);
  assert.ok(['none', 'activation', 'dismiss'].includes(action));
  const h = titlePolicyHost(host, modules, { muted }), c = h.ctx, trace = [];
  return withTitleGlobalsAsync(h, async () => {
    c.enterStartupSplash(1);
    h.controls.paintAccepted = paintTick === 0;
    if (artTick === 0) c.splashArt = { ea: { width: 1, height: 1 }, mobile: { width: 1, height: 1 } };
    c.splashTitleReady = titleTick === 0;
    if (earlyActivation) h.activate();
    const firstStatus = c.commitSplashPaint(1), owner = c.splash;
    let nativeCounter = 0, nativeFinishTick = 0, webFinishTick = null;
    do { nativeCounter = nativeSplashStep(nativeCounter); nativeFinishTick++; } while (nativeCounter <= 50);
    for (let tick = 1; tick <= 160; tick++) {
      h.time.now = tick * 50;
      if (tick >= artTick) c.splashArt = { ea: { width: 1, height: 1 }, mobile: { width: 1, height: 1 } };
      c.splashTitleReady = tick >= titleTick; h.controls.paintAccepted = tick >= paintTick;
      const status = c.splashOwnerTick(1);
      trace.push({ tick, counter: owner.counter, titleReady: c.splashTitleReady, status, screen: c.screen });
      if (c.screen === 'title') { webFinishTick = tick; break; }
    }
    await h.settle();
    const atTitle = { screen: c.screen, view: c.titleMenu?.state.view ?? null, players: h.players.length,
      rendererRequests: [...h.rendererRequests], titleRenders: [...h.titleRenders], counter: owner.counter, retired: owner.retired };
    if (action === 'activation') h.activate();
    else if (action === 'dismiss') {
      h.time.now += 500;
      // The retired title shell had no live frame gate; the modular title
      // gate is a separate input-latency owner. This action audits the
      // immediate dismiss handoff, so open the reviewed gate explicitly.
      c.titleMenu?.skipTitleGate?.();
      c.dispatchTitleKey('ok');
    }
    else assert.equal(action, 'none');
    await h.settle();
    assert.equal(h.storage.writes.length, 0, 'Title-entry probe never writes a checkpoint');
    return { input: { artTick, titleTick, paintTick, earlyActivation, action, muted }, firstStatus,
      native_rule_finish_tick: nativeFinishTick, web_finish_tick: webFinishTick,
      web_stop_reason: webFinishTick === null ? 'tick-limit' : 'handoff',
      same_rule_handoff_tick: nativeFinishTick === webFinishTick, atTitle,
      native_first_render_play_call: 1, first_title_request_observed: atTitle.players > 0 || atTitle.rendererRequests.length > 0,
      afterAction: { screen: c.screen, view: c.titleMenu?.state.view ?? null, players: h.playerRows(), intents: h.intents }, trace };
  });
}

export function replayTitleKeyMatrix(modules) {
  const rows = [];
  for (const view of ['main', 'new']) {
    const count = view === 'main' ? 5 : 3;
    for (let selection = 0; selection < count; selection++) for (const raw of ['2', '8', 2, 8, 'ArrowUp', 'ArrowDown']) {
      const controller = modules.title.createNativeTitleMenu({ createdAt: 0, now: () => 500 }); controller.pressKey('ok');
      if (view === 'new') controller.pressKey('ok');
      for (let i = 0; i < selection; i++) controller.pressKey('down');
      const key = raw === 'ArrowUp' ? -1 : raw === 'ArrowDown' ? -2 : String(raw) === '2' ? 50 : 56;
      const action = modules.title.keyForEvent({ key: raw }), result = controller.pressKey(action);
      const actual = result.next[view === 'main' ? 'mainSelected' : 'newSelected'], expected = nativeTitleMove(selection, count, key);
      rows.push({ view, selection, raw, original_key: key, web_action: action, expected, actual, equal: actual === expected });
    }
  }
  return rows;
}
export function replayTitleOverlays(host, modules) {
  const rows = [];
  for (const row of [3, 4]) {
    const h = titlePolicyHost(host, modules), c = h.ctx;
    withTitleGlobals(h, () => withNeutralActivePack(() => {
      assert.equal(c.buildTitleMenu(), true); c.titleMenu.skipTitleGate(); c.dispatchTitleKey('ok');
      for (let i = 0; i < row; i++) c.dispatchTitleKey('down');
      c.dispatchTitleKey('ok');
      const opened = { ranking: !!c.rankingOverlay, exit: !!c.exitOverlay, view: c.titleMenu.state.view,
        selection: c.titleMenu.state.mainSelected, bgmKey: h.audio().bgmKey };
      const states = [], offlineIntents = [];
      if (row === 3) {
        const overlay = c.rankingOverlay, controller = overlay.controller;
        // Real mounted activateControl routes through touch; observe returned intents there.
        const touch = controller.touch; controller.touch = (...args) => { const r = touch(...args); if (r.intent) offlineIntents.push(plain(r.intent)); return r; };
        states.push(controller.state.netState);
        overlay.mount.activateControl('network-ok'); states.push(controller.state.netState);
        overlay.mount.activateControl('network-opt-0'); states.push(controller.state.netState);
        overlay.mount.activateControl('network-opt-0'); states.push(controller.state.netState);
        overlay.mount.activateControl('network-opt-1'); overlay.mount.activateControl('network-opt-1');
      } else {
        const button = h.dom.buttons().find(b => b.getAttribute('data-control') === 'exit-return'); assert.ok(button); button.click();
      }
      assert.equal(h.storage.writes.length, 0);
      rows.push({ row, native_request: row === 3 ? 'FSAD-request-and-NetMenu_OnMsgOpen(0)' : 'MC_knlExit-to-AndroidService-exitApp',
        opened, states, offline_intents: offlineIntents, exit_panel: row === 4 ? plain(modules.network.describeExitPanel()) : null,
        after_return: { ranking: !!c.rankingOverlay, exit: !!c.exitOverlay, view: c.titleMenu.state.view,
          selection: c.titleMenu.state.mainSelected, bgmKey: h.audio().bgmKey }, intents: h.intents, notices: h.events,
        canvas_logical_size: [h.canvas.width, h.canvas.height], plans: h.plans });
    }));
  }
  return rows;
}
export function replayAdSites(host, modules) {
  const rows = [];
  for (const hasCheckpoint of [false, true]) for (const row of [0, 1, 2]) {
    const h = titlePolicyHost(host, modules), c = h.ctx;
    withTitleGlobals(h, () => {
      c.titleMenu = modules.title.createNativeTitleMenu({ hasCheckpoint,
        checkpointPreview: hasCheckpoint ? { mapTitle: 'controlled', playtime: '', route: 0 } : null, createdAt: 0, now: () => 500 });
      c.dispatchTitleKey('ok'); c.dispatchTitleKey('ok');
      for (let i = 0; i < 3 && c.titleMenu.state.newSelected !== row; i++) c.dispatchTitleKey('down');
      assert.equal(c.titleMenu.state.newSelected, row, 'NewGame row must be reachable within one navigation cycle');
      c.dispatchTitleKey('ok');
      rows.push({ scope: 'new-row-before-confirm', row, hasCheckpoint, native_ad_api_pair: true,
        actual_view: c.titleMenu.state.view, actual_intents: h.intents, storage_writes: h.storage.writes.length });
    });
  }
  return rows;
}
export function replayNetworkGeometry(modules) {
  const rows = [];
  for (const cx of [120, 160, 200]) for (const cy of [160, 200, 240]) for (const netState of [0, 1, 2]) {
    for (const sel of netState === 0 ? [0] : [0, 1]) {
      const controller = modules.network.createNativeNetworkMenu();
      for (let i = 0; i < netState; i++) controller.pressKey('ok');
      if (sel === 1) controller.pressKey('right');
      const plan = planFor(modules, controller.state);
      const actual = plan.ops.filter(o => o.op === 'text' || (o.op === 'icon' && o.group === 'rmgm'))
        .map(o => [o.op === 'text' ? o.textId : 'underline', o.x, o.y]);
      const expected = nativeNetworkAnchors(cx, cy, netState, sel);
      rows.push({ cx, cy, netState, sel, current_logical_center: cx === 120 && cy === 200, expected, actual, equal: same(expected, actual) });
    }
  }
  return rows;
}
function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runTitlePolicyAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop1-menu-return-fast-audit.mjs', 'rop1-checkpoint-fast-audit.mjs',
    'rop1-audio-fast-audit.mjs', 'rop1-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map(f => resolve(HERE, f))], hashes = files.map(f => sha(readFileSync(f)));
  const proof = readTitlePolicyContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const modules = await loadTitlePolicyModules(root), host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
  const entry = [];
  for (const input of [{}, { action: 'activation' }, { action: 'dismiss' }, { earlyActivation: true, action: 'activation' },
    { muted: true, action: 'activation' }, { titleTick: 80 }, { artTick: 20 }, { paintTick: 20 }, { artTick: 20, titleTick: 90 }]) {
    entry.push(await replayTitleEntry(host, modules, input));
  }
  const keys = replayTitleKeyMatrix(modules), overlays = replayTitleOverlays(host, modules), adSites = replayAdSites(host, modules);
  const geometry = replayNetworkGeometry(modules), rankEntry = [];
  for (let flag = 0; flag < 256; flag++) {
    const actual = modules.network.createNativeNetworkMenu().state.netState, expected = nativeRankEntryState(flag);
    rankEntry.push({ original_flag_after_optional_load: flag, expected, actual, equal: expected === actual });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((f, i) => sha(readFileSync(f)) === hashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  const summary = { title_entry_cases: entry.length, unmuted_entry_without_first_play_request: entry.filter(r => !r.input.muted && !r.first_title_request_observed).length,
    controlled_handoff_tick_differences: entry.filter(r => !r.same_rule_handoff_tick).length,
    keypad_cases: keys.length, keypad_differences: keys.filter(r => !r.equal).length, mounted_overlays: overlays.length,
    new_menu_ad_entry_contexts: adSites.length, rank_entry_flag_cases: rankEntry.length, rank_entry_state_differences: rankEntry.filter(r => !r.equal).length,
    geometry_cases: geometry.length, geometry_differences: geometry.filter(r => !r.equal).length,
    current_logical_center_geometry_differences: geometry.filter(r => r.current_logical_center && !r.equal).length };
  return { schema_version: 1, pack: 1, audit_kind: 'title-startup-host-adaptations-and-network-geometry',
    status: !sealed || entry.some(r => r.web_stop_reason === 'tick-limit') ? 'INCOMPLETE'
      : Object.entries(summary).some(([k, v]) => /differences|without_first_play/.test(k) && v > 0) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, tools_unchanged: unchanged,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])), native_sha256: proof.native.sha256, reviewed_native: proof.reviewed,
    native_globals: proof.globals, host_function_lf_sha256: host.hashes_lf, dom_helper_lf_sha256: modules.dom.hashes_lf,
    candidate_ids: CANDIDATE_IDS, summary, title_entry: entry, title_keys: keys, mounted_overlays: overlays, new_menu_ad_sites: adSites,
    rank_entry_flags: rankEntry, network_geometry: geometry, duration_ms: Math.round(performance.now() - started), not_checked: [
      'Original CPU/JNI execution, native service result, ad display or successful process termination are not proven by caller branches',
      'Native ad pair calls are compared at title dismissal, main rank entry and NewGame row selection; no ad API is implemented or contacted',
      'Rank flag vectors are conditional original state after optional load; no normal-play flag reachability or server/SMS result is certified',
      'Actual title/splash/overlay host functions, controllers, mounts, profiles and Renderer.render execute; network test stubDoc is the DOM boundary',
      'Sprite payload in network plans and title drawing content are doubles; source text helpers execute but native text/pixel/font parity is not checked',
      'Splash/art readiness and accepted composition are supplied at controlled owner ticks, not measured APK decode/loading/presentation time',
      'Native splash rule has no title-ready input; different synthetic finish ticks do not prove a longer visible logo on a real device',
      'Title first-play observation is fresh initialization with sound enabled, allowed fake playback; mute/trusted flags and clock are test controls, not browser autoplay proof',
      'Only no-game non-popup network states0/1/2 text/underline anchors are compared; extra centers are counterfactual, not CSS viewport sizes',
      'Title NewGame confirmation execution, checkpoint adoption, ending details, fullscreen/orientation, full story and whole-pack parity remain outside this pass'] };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; if (!['--root', '--output'].includes(flag) || seen.has(flag) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop1-title-policy-fast-audit.mjs [--root path] [--output new-file.json]');
    seen.add(flag); const value = resolve(args[++i]); if (flag === '--root') root = value; else output = value;
  }
  if (output && existsSync(output)) throw new Error(`EEXIST: evidence is not overwritten: ${output}`);
  const r = await runTitlePolicyAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
