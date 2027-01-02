// Consolidated unit suite (10 source files): tests/unit/rop4/rop4-host-stub.test.js
import { describe as __suiteDescribe } from 'node:test';
import { setBuyItem4 } from '../../../src/packs/rop4/domain/bonus.js';
import { createRoP4Boot } from '../../../src/packs/rop4/adapters/boot.js';
import { decodeCommon4, encodeCommon4, ROP4_COMMON_LAYOUT, ROP4_COUNTER_SAVE, set2Bit4 } from '../../../src/packs/rop4/domain/common-record.js';
import { NO_RECORD } from '../../../src/packs/rop4/domain/minigames/synchro.js';
import { setActiveRoP4PatchPolicy, STRICT_ORIGINAL_ROP4_POLICY } from '../../../src/packs/rop4/domain/patches/policy.js';
import { loadRoP4Cash, loadRoP4CashHave, ROP4_KGAME_FORMAT, ROP4_PROFILE_FORMAT, saveRoP4Cash, saveRoP4KGame, saveRoP4Profile, saveRoP4Slot } from '../../../src/packs/rop4/application/save.js';
import { remainingMs, startTimer4 } from '../../../src/packs/rop4/domain/timer.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { resolveRoP4SelectSlot } from '../../../src/packs/rop4/presentation/render/dialogue.js';
import { ROP4_GAMEOVER_PUMPS } from '../../../src/packs/rop4/presentation/render/game-over.js';
import { createCollectServices } from '../../../src/packs/rop4/presentation/ui/collection-facade.js';
import { createRoP4Device } from '../../../src/packs/rop4/presentation/ui/device-facade.js';
import { EpisodeBuy4 } from '../../../src/packs/rop4/presentation/ui/episode-buy.js';
import { FRAME } from '../../../src/packs/rop4/presentation/ui/frame-controller.js';
import { OPT_SCENE, Option } from '../../../src/packs/rop4/presentation/ui/frames/option.js';
import { createFrontEnd } from '../../../src/packs/rop4/presentation/ui/frontend.js';
import { FRONT_PHASE, frontLabel, mirrorEntries, touchPoint } from '../../../src/packs/rop4/presentation/ui/front-mount.js';
import { createRoP4Network } from '../../../src/packs/rop4/presentation/ui/network.js';
import { answerRoP4Request, createRoP4OfflineService, ROP4_NETWORK_NATIVE, ROP4_OFFLINE_ANSWERS, ROP4_OFFLINE_POLICY } from '../../../src/packs/rop4/presentation/ui/offline-service.js';
import { createPageHooks, ROP4_CONTACT_LINKS, ROP4_MINI_RECORD_KEY } from '../../../src/packs/rop4/presentation/ui/page-hooks.js';
import { bootHost, ROOT as __imp_0_ROOT, settle, waitFor } from '../../helpers/rop4-host-stub.js';
import { idleSlotSeed } from '../../helpers/rop4-idle-seed.js';
import { ROOT as __imp_1_ROOT } from '../../helpers/rop4-ui-assets.js';
import { applyStart, makeHost } from '../../helpers/rop4-ui-host.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after } from 'node:test';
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

// --- tests/rop4-episode-buy-hook.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-episode-buy-hook", async () => {
function session4({ enabled = true, cash = [0, 0, 1] } = {}) {
  const session = new RoP4GameSession({
    maps: [{
      id: 900, imageId: 0, doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: '16020506' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
  session.hostEpisodeBuy4 = enabled;
  session.installCash4(cash);
  session.loadMap(900);
  return session;
}

function presenter(session) {
  const deferred = [];
  const requests = [];
  const replies = [];
  const service = createRoP4OfflineService({ defer: fn => deferred.push(fn) });
  const host = {
    screen: { w: 400, h: 240 },
    services: {}, now: () => 0,
    request(...args) { requests.push(args); },
    images: { def: () => ({ actions: [], relImages: [] }) }, strings: { get: id => id },
    cVar: { press: { x: -1, y: -1 }, release: { x: -1, y: -1 }, drag: { x: -1, y: -1 } },
    playSound() {},
    touchInitPressed() { host.cVar.press = { x: -1, y: -1 }; },
    touchInitAll() {
      for (const name of ['press', 'release', 'drag']) host.cVar[name] = { x: -1, y: -1 };
    },
    game: {
      setBuyItem(type, bit, value) {
        const cash = session.cashBytes4();
        setBuyItem4(cash, type, bit, value);
        session.installCash4(cash);
      },
    },
    fs: { saveDataType(type) { requests.push(['FS_SaveDataType', type]); } },
  };
  host.network = createRoP4Network(host, service);
  const connect = host.network.connect;
  host.network.connect = (...args) => {
    const promise = connect(...args);
    replies.push(promise);
    return promise;
  };
  const modal = new EpisodeBuy4(host, session);
  assert.equal(modal.open(), true);
  return { modal, host, requests, deferred, replies };
}

test('native op22 purchase and cancel routes use separate saved event shorts', () => {
  const bin = fs.readFileSync(new URL('../.analysis/rop4/native/libroomofprey4.arm32', __TESTS_URL));
  const target = va => {
    let off = bin.readUInt32LE(va) & 0xffffff;
    if (off & 0x800000) off -= 0x1000000;
    return va + 8 + off * 4;
  };
  assert.equal(target(0x89320), 0x7fb24, 'unbought opens native state 1');
  assert.equal(bin.readUInt32LE(0x88f58), 0x12833006, 'success selects +0x7b6');
  assert.equal(bin.readUInt32LE(0x88f5c), 0x02833008, 'cancel selects +0x7b8');
  assert.equal(target(0x89018), 0x88f1c, 'no -> RunEpBuyEvent(false)');
  assert.equal(target(0x7fabc), 0xb8448, 'purchase -> Connect(2)');
  assert.equal(target(0x7fb18), 0xb8448, 'episode check -> Connect(5)');
  assert.equal(target(0xb5ea0), 0xb5dc4, 'already latest -> native success popup');
});

test('browser opt-in parks unbought op22 until the native modal resolves', () => {
  const session = session4();
  assert.equal(session.wait, 'episodebuy');
  assert.equal(session.game.cam22Busy4, 1);
  assert.equal(session.epBuy4.cancelEvent, 6);
  session.tick();
  assert.equal(session.wait, 'episodebuy');
  assert.equal(session.game.cam22Busy4, 1);
  assert.equal(session.effects.some(fx => fx.via === 'RunEpBuyEvent'), false);
  session.skipping = true;
  session.tick();
  assert.equal(session.wait, 'episodebuy', 'skip does not bypass an unanswered purchase');
});

test('VM-only fixtures and bought-part dispatch preserve their existing contract', () => {
  const bare = session4({ enabled: false });
  assert.equal(bare.wait, 'yield');
  assert.equal(bare.epBuy4, null);
  assert.equal(bare.game.cam22Busy4, 0);
  const bought = session4({ cash: [0, 0, 3] });
  assert.equal(bought.wait, 'yield');
  assert.equal(bought.epBuy4, null);
  assert.equal(bought.rop4PendingGoto, 5);
});

test('ChangeEpBuyPopState centres on the Camera viewport, not the LCD', () => {
  const session = session4();
  session.game.cameraFx4 = { viewX: 0, viewY: 0, viewW: 360, viewH: 240 };
  const { modal } = presenter(session);
  assert.equal(modal.popup.x, 180);
  assert.equal(modal.popup.y, 120);
  const fallback = session4();
  delete fallback.game.cameraFx4;
  const plain = presenter(fallback).modal;
  assert.equal(plain.popup.x, 200);
  assert.equal(plain.popup.y, 120);
});

test('state9 arms GameFrame single0 at x=-30 and draws it between popup and autoClose', () => {
  const session = session4();
  const { modal, host } = presenter(session);
  let single0 = false, posX = -107;
  const order = [];
  host.frame = {
    UI_SetComponentSingle(i, v) { if (i === 0) single0 = !!v; },
    UI_GetComponentSingle(i) { return i === 0 ? single0 : false; },
    UI_SetComponentPositionX(i, v) { if (i === 0) posX = v; },
    UI_GetComponentPositionX(i, abs) { return i === 0 && !abs ? posX : 0; },
    UI_SetComponentAction() {},
    UI_DrawSingleComponent(g, i) { if (i === 0) order.push('single'); },
  };
  const origDraw = modal.popup.drawPopup.bind(modal.popup);
  const origAuto = modal.popup.autoClosePopup.bind(modal.popup);
  modal.changeState(9);
  assert.equal(single0, true, 'ChangeEpBuyPopState @0x7ff0c enables GameFrame single0');
  assert.equal(posX, -30, 'ChangeEpBuyPopState @0x7ff1c parks x at -30');
  assert.equal(modal.loading, true);
  modal.popup.drawPopup = g => { order.push('popup'); return origDraw(g); };
  modal.popup.autoClosePopup = () => { order.push('autoClose'); return origAuto(); };
  modal.draw({});
  assert.deepEqual(order, ['popup', 'single', 'autoClose'], 'DrawEpBuyPop @0x890b4 order');
  modal.changeState(1);
  assert.equal(single0, false);
  assert.equal(posX, -107);
  modal.finish(false);
  assert.equal(modal.loading, false);
});

test('held purchase reply keeps state9 loading visible until the result lands', async () => {
  const session = session4();
  const { modal, host, deferred, replies } = presenter(session);
  let single0 = false;
  host.frame = {
    UI_SetComponentSingle(i, v) { if (i === 0) single0 = !!v; },
    UI_GetComponentSingle(i) { return i === 0 ? single0 : false; },
    UI_SetComponentPositionX() {},
    UI_GetComponentPositionX() { return -107; },
    UI_SetComponentAction() {},
    UI_DrawSingleComponent() {},
  };
  modal.selectPop(0);
  assert.equal(modal.state, 8);
  modal.selectPop(0);
  assert.equal(modal.state, 9, 'purchase enters the native loading state');
  assert.equal(modal.loading, true);
  assert.equal(single0, true);
  modal.draw({});
  assert.equal(modal.pending.state, 9);
  assert.equal(deferred.length, 1, 'purchase reply is held');
  deferred.shift()();
  await replies[0];
  assert.equal(modal.state, 9, 'patch check waits on its own later tick');
  assert.equal(single0, true, 'loading stays armed across the MTX boundary');
  deferred.shift()();
  await replies[1];
  assert.equal(modal.state, 3, 'held replies land on the native success popup');
  assert.equal(single0, false, 'leaving state9 disables GameFrame single0');
});

test('C24 cancel dispatches t2 and never grants Cash', () => {
  for (const choice of ['price', 'question']) {
    const session = session4();
    const { modal, requests } = presenter(session);
    if (choice === 'price') modal.selectPop(0);
    assert.equal(modal.back(), true);
    assert.equal(session.rop4PendingGoto, 6);
    assert.equal(session.game.cam22Busy4, 0);
    assert.equal(session.wait, 'yield');
    assert.deepEqual(session.cashBytes4(), [0, 0, 1]);
    assert.deepEqual(requests, []);
    assert.equal(modal.active, false);
  }
});

test('C24 purchase success uses two asynchronous native result boundaries, then t1 on OK', async () => {
  const session = session4();
  const { modal, host, requests, deferred, replies } = presenter(session);
  assert.equal(modal.popup.msg, 0x112, 'part 2 purchase question');
  host.cVar.press = { x: 160, y: 160 };
  modal.touchProc();
  host.cVar.release = { x: 160, y: 160 };
  modal.touchProc();
  assert.equal(modal.state, 8, 'native yes opens price confirm');
  assert.equal(modal.popup.msg, 0x10c);
  modal.selectPop(0);
  assert.equal(modal.state, 9);
  assert.equal(session.wait, 'episodebuy');
  assert.deepEqual(session.cashBytes4(), [0, 0, 1], 'request stack cannot grant');
  assert.deepEqual(requests, [['Network_setCashItem', 43], ['Network_Connect', 2]]);
  assert.equal(deferred.length, 1);
  deferred.shift()();
  await replies[0];
  assert.deepEqual(session.cashBytes4(), [0, 0, 3], 'only the purchased episode bit was granted');
  assert.equal(modal.state, 9, 'patch check waits on its own later tick');
  assert.equal(deferred.length, 1);
  assert.deepEqual(requests.slice(2), [
    ['MTX_Result_CB', 0, 0], ['FS_SaveDataType', 1], ['Network_RequestEPDownload', 2], ['Network_Connect', 5],
  ]);
  deferred.shift()();
  await replies[1];
  assert.equal(modal.state, 3);
  assert.equal(session.wait, 'episodebuy', 'success waits for original acknowledgement');
  assert.equal(modal.selectPop(0), true);
  assert.equal(session.rop4PendingGoto, 5);
  assert.equal(session.game.cam22Busy4, 0);
  assert.equal(session.wait, 'yield');
  assert.equal(modal.nativeResultMTX(0, 0), false, 'duplicate callbacks cannot restart purchase');
});

test('C24 errors retain the native retry/cancel paths and stale scene replies are ignored', () => {
  const session = session4();
  const { modal, requests } = presenter(session);
  modal.selectPop(0);
  modal.selectPop(0);
  assert.equal(modal.nativeResultMTX(1, 0), true);
  assert.equal(modal.state, 4);
  assert.deepEqual(session.cashBytes4(), [0, 0, 1]);
  modal.selectPop(0);
  assert.equal(requests.filter(r => r[0] === 'Network_Connect').length, 2);
  modal.nativeResultMTX(0, 0);
  assert.equal(modal.episodePatchResult(2, 51), true);
  assert.equal(modal.state, 7, 'native storage-space error');
  assert.equal(modal.selectPop(0), true);
  assert.equal(session.rop4PendingGoto, 6);
  const reloaded = session4();
  const old = presenter(reloaded).modal;
  old.selectPop(0);
  old.selectPop(0);
  reloaded.resetTransient();
  reloaded.loadMap(900);
  assert.equal(old.nativeResultMTX(0, 0), false, 'pending identity changed on scene load');
  assert.equal(reloaded.wait, 'episodebuy');
});

test('browser mount owns only the episode modal, freezes its frame, and returns without ExternalFrame', async () => {
  const env = await bootHost();
  const shell = env.doc.getElementById('rop4-shell');
  await waitFor(() => shell._rop4Front?.fe, 'front mount assets');
  const mount = shell._rop4Front;
  mount.suspend();
  const frame = mount.fe.frame;
  const procCount = mount.fe.host.cVar.procCount;
  const session = session4();
  try {
    assert.equal(await mount.presentEpisodeBuy(session), true);
    assert.equal(mount.frameName, 'EpisodeBuy4');
    assert.equal(env.canvas.dataset.rop4Phase, 'episodebuy');
    assert.ok(env.buttonByLabel('예'));
    assert.ok(env.buttonByLabel('아니오'));
    assert.equal(env.buttonByLabel('터치하여 시작'), null, 'underlying title zone is not exposed');
    env.buttonByLabel('아니오').click();
    await waitFor(() => !mount.active, 'episode cancel return');
    assert.equal(session.rop4PendingGoto, 6);
    assert.equal(session.game.cam22Busy4, 0);
    assert.equal(mount.fe.frame, frame, 'modal never pushes an ExternalFrame');
    assert.equal(mount.fe.host.cVar.procCount, procCount, 'underlying frame did not tick');
    assert.equal(env.canvas.dataset.rop4Front, undefined);
  } finally { mount.suspend(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-offline-service.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-offline-service", async () => {
/** User-approved Pack-4 local replies; native no-reply fixtures remain separate. */


const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', __TESTS_URL), 'utf8'));
const memoryStorage = () => {
  const entries = new Map();
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: key => entries.delete(key),
    entries,
  };
};
const fetchJson = async path => JSON.parse(fs.readFileSync(new URL(`../public/${path}`, __TESTS_URL), 'utf8'));
const pause = () => new Promise(resolve => setTimeout(resolve, 10));
const expectations = {
  0: { entry: 'Network_Rank_onReceiveData', board: 'total', header: 0x53, result: 0, rows: [] },
  1: { entry: 'Network_MiniRank_onReceiveData', board: 'mini', header: 0x53, result: 0, rows: [] },
  2: { entry: 'MTX_Result_CB', item: 41, result: 0, error: 0 },
  4: { entry: 'Network_Common_onReceiveData', header: 2, result: 0 },
  5: { entry: 'Patch_Result', episode: 2, status: 50, message: null, alreadyLatest: true },
  6: { entry: 'Network_Common_onReceiveData', status: -37, reward: null },
  20: { entry: 'Network_Common_onReceiveData', result: 0 },
  21: { entry: 'Network_Common_onReceiveData', header: 0, result: 0, text: '' },
};

test('policy enumerates raw guest kinds and separates native facts from port answers', () => {
  assert.deepEqual(Object.keys(ROP4_OFFLINE_POLICY).map(Number), [0, 1, 2, 4, 5, 6, 20, 21]);
  assert.deepEqual(Object.keys(ROP4_OFFLINE_ANSWERS), Object.keys(ROP4_OFFLINE_POLICY));
  assert.equal(ROP4_NETWORK_NATIVE.mtxGate, 'pending && (error === -9 || result === 0)');
  assert.ok(Object.isFrozen(ROP4_OFFLINE_POLICY));
  for (const row of Object.values(ROP4_OFFLINE_POLICY)) {
    assert.ok(Object.isFrozen(row.native));
    assert.equal(typeof row.native.entry, 'string');
    assert.equal(typeof row.policy, 'string');
    assert.equal(row.native.policy, undefined, 'the host decision is outside native facts');
  }
});

for (const [kindText, expected] of Object.entries(expectations)) {
  const kind = Number(kindText);
  test(`Network_Connect(${kind}) has its explicit local answer and native entry`, () => {
    assert.deepEqual(answerRoP4Request(kind, { cashItem: 41, episode: 2, redeemCode: 'ANY' }), { kind, ...expected });
  });
}

test('unknown kinds throw by name at both answer and request boundaries', () => {
  const svc = createRoP4OfflineService();
  for (const kind of [-1, 3, 7, 22, '2', undefined]) {
    const reason = new RegExp(`unknown Network_Connect kind ${String(kind)}`);
    assert.throws(() => answerRoP4Request(kind), reason);
    assert.throws(() => svc.request(kind), reason);
  }
});

test('a reply arrives on a later task, captures setters at request time, and calls deliver once', async () => {
  const svc = createRoP4OfflineService();
  const payload = { cashItem: 6 };
  const delivered = [];
  let insideRequest = true;
  const pending = svc.request(2, payload, result => {
    assert.equal(insideRequest, false, 'never answer inside the request call');
    delivered.push(result);
  });
  payload.cashItem = 99;
  insideRequest = false;
  assert.deepEqual(delivered, []);
  await Promise.resolve();
  assert.deepEqual(delivered, [], 'a microtask is still before the response task');
  const reply = await pending;
  assert.equal(reply.item, 6);
  assert.deepEqual(delivered, [reply]);
});

test('rank boards contain only records explicitly kept in this browser and survive a new service', () => {
  const storage = memoryStorage();
  const svc = createRoP4OfflineService({ storage });
  assert.deepEqual(svc.answer(0).rows, []);
  assert.deepEqual(svc.answer(1).rows, []);
  const total = { name: '나', completion: 37, playTimeMs: 12345, endings: 3 };
  const mini = { name: '나', round: 4, timeMs: 2010 };
  svc.records.record('total', total);
  svc.records.record('mini', mini);
  svc.records.record('mini', mini);
  const reloaded = createRoP4OfflineService({ storage });
  assert.deepEqual(reloaded.answer(0).rows, [total]);
  assert.deepEqual(reloaded.answer(1).rows, [mini], 'recording one result twice creates no invented competitor');
  const read = reloaded.records.read('mini');
  read[0].round = 999;
  assert.equal(reloaded.answer(1).rows[0].round, 4, 'readers cannot alter the stored record');
  assert.throws(() => svc.records.record('mini', { round: -1 }), /invalid mini record/);
  assert.throws(() => svc.records.record('total', { name: 'invented' }), /invalid total record/);
  assert.throws(() => svc.records.read('other'), /unknown board other/);
});

test('every coupon string takes only the original invalid-code result and grants nothing', async () => {
  const storage = memoryStorage();
  saveRoP4Cash(storage, [6, 1, 1], { have: new Array(35).fill(0) });
  const before = Object.fromEntries(storage.entries);
  const svc = createRoP4OfflineService({ storage });
  for (const redeemCode of ['', 'BLACKROOM4', '1234567890', '한글']) {
    const result = await svc.request(6, { redeemCode });
    assert.equal(result.status, -37);
    assert.equal(result.reward, null);
  }
  assert.deepEqual(Object.fromEntries(storage.entries), before);
});

function networkFixture({ offline = true, target = {} } = {}) {
  const storage = memoryStorage();
  saveRoP4Cash(storage, [0, 0, 0]); // explicit unpurchased fixture for observing each native grant independently
  const device = createRoP4Device({ storage, content, encode: text => Uint8Array.from(Buffer.from(text, 'utf8')) });
  const requests = [];
  const svc = createRoP4OfflineService({ storage });
  let clock = 0;
  const host = { frame: target, game: device.game, fs: device.fs, services: {}, cVar: { c8: 0 },
    now: () => clock, request: (...args) => requests.push(args),
    changeFrame: (op, id) => requests.push(['ChangeFrame', op, id]) };
  const net = createRoP4Network(host, offline ? svc : null);
  return { net, host, svc, storage, requests, advance: ms => { clock += ms; } };
}

test('each cash product grants exactly the native buy bits after MTX_Result_CB and survives reload', async () => {
  const products = [[0, [1, 0, 0]], [1, [2, 0, 0]], [2, [3, 0, 0]],
    [3, [0, 1, 0]], [4, [0, 2, 0]], [5, [0, 3, 0]],
    [42, [0, 0, 1]], [43, [0, 0, 2]], [44, [0, 0, 3]]];
  for (const [item, expected] of products) {
    const callbacks = [];
    const target = { connectAt: 123, setBuyComp: (...args) => callbacks.push(args) };
    const { net, storage, requests } = networkFixture({ target });
    net.setCashItem(item);
    const pending = net.connect(2);
    assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], `item ${item} is not granted inside Network_Connect`);
    assert.deepEqual(callbacks, []);
    await pending;
    assert.deepEqual(loadRoP4Cash(storage), expected, `item ${item} native result grants only its bit mask`);
    assert.deepEqual(callbacks, [[item, true, -1]]);
    assert.equal(target.connectAt, null);
    assert.ok(requests.some(r => r[0] === 'MTX_Result_CB' && r[1] === 0 && r[2] === 0));
    const reloaded = createRoP4Device({ storage, content, encode: () => new Uint8Array() });
    for (let type = 0; type < 3; type += 1) for (let n = 0; n < 2; n += 1) {
      assert.equal(reloaded.game.getBuyItem(type, n), (expected[type] >> n) & 1);
    }
  }
});

test('MTX result gate requires a pending request and preserves the native error -9 exception', () => {
  const callbacks = [];
  const errors = [];
  const { net, storage } = networkFixture({ offline: false, target: {
    nativeResultMTX: (...args) => callbacks.push(args), networkError: () => errors.push('error'),
  } });
  assert.equal(net.mtxResult(0, 0), false, 'unsolicited success never grants anything');
  net.setCashItem(0);
  net.connect(2);
  assert.equal(net.mtxResult(1, 0), false);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
  assert.deepEqual(errors, ['error']);
  net.connect(2);
  assert.equal(net.mtxResult(1, -9), true, 'the original explicitly accepts error -9');
  assert.deepEqual(loadRoP4Cash(storage), [1, 0, 0]);
  assert.deepEqual(callbacks, [[1, -9]]);
  assert.equal(net.mtxResult(0, 0), false, 'a result is consumed once');
});

test('costume cash ids reach the page success callback without a network-side blanket grant', async () => {
  for (const item of [6, 7, 41]) {
    const callbacks = [];
    const { net, storage } = networkFixture({ target: { setBuyPopupState: state => callbacks.push(state) } });
    net.setCashItem(item);
    await net.connect(2);
    assert.deepEqual(callbacks, [2]);
    assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
    assert.deepEqual(loadRoP4CashHave(storage), new Array(35).fill(0), 'only CostumePageBuy may grant the selected costume');
  }
});

test('the network facade dispatches coupon/title common replies through their native gates', async () => {
  const received = [];
  const { net, requests } = networkFixture({ target: {
    setPopupState: (...args) => received.push(['coupon', ...args]),
    setSMSResult: result => received.push(['sms', result]),
    setUserLogResult: (...args) => received.push(['user', ...args]),
  } });
  net.setRedeemCode('UNLISTED');
  await net.connect(6);
  assert.deepEqual(received, [['coupon', 3, -1]]);
  net.setSmsAccept(true);
  await net.connect(4);
  net.setSmsAccept(false);
  await net.connect(4);
  assert.deepEqual(received.slice(1), [['sms', 0], ['sms', 1]]);
  await net.connect(20);
  await pause();
  assert.deepEqual(received.at(-1), ['user', 1, '']);
  assert.ok(requests.some(r => r[0] === 'Network_Connect' && r[1] === 21), 'kind 20 enters the original follow-up kind 21');
  assert.throws(() => net.successRedeem(0), /no verified local reward/);
});

test('rank request setters keep real local records and MiniGamePage opens Community on its result', async () => {
  const received = [];
  const target = { id: 26, rankFeed: (...args) => received.push(args), setConnectState() {}, setConnectFlag() {}, setPopupFlag() {} };
  const { net, svc, host, requests } = networkFixture({ target });
  net.setMyData(7654, 37, 1); // native argument order: play time, completion percent, clear-count byte
  await net.connect(0);
  assert.deepEqual(svc.answer(0).rows, [{ playTimeMs: 7654, completion: 37, allClear: 1 }]);
  net.setMiniData(4, 2010);
  await net.connect(1);
  assert.deepEqual(svc.answer(1).rows, [{ round: 4, timeMs: 2010 }]);
  assert.deepEqual(received.at(-1), ['mini', [{ round: 4, timeMs: 2010 }]]);
  assert.equal(host.cVar.c8, 26);
  assert.ok(requests.some(r => r[0] === 'ChangeFrame' && r[1] === 2 && r[2] === 23));
});

test('shared mini submission skips fresh defaults, keeps played losses and preserves measured LOW32 overflow results', async () => {
  const { net, svc, requests } = networkFixture();
  net.setMiniData(1, NO_RECORD);
  await net.connect(1);
  net.setMiniData(8, 3210, { played: false, lastTimeMs: 3210 });
  await net.connect(1);
  assert.deepEqual(svc.records.read('mini'), []);
  net.setMiniData(1, NO_RECORD, { played: true, lastTimeMs: null });
  await net.connect(1);
  net.setMiniData(9, NO_RECORD, { played: true, lastTimeMs: null });
  await net.connect(1);
  const actual = 2147484658;
  net.setMiniData(15, actual | 0, { played: true, lastTimeMs: actual });
  await net.connect(1);
  assert.deepEqual(svc.records.read('mini'), [{ round: 1 }, { round: 9 }, { round: 15, timeMs: actual }]);
  assert.deepEqual(net.rankingSubmission('mini'), { round: 15, timeMs: actual });
  assert.deepEqual(requests.filter(r => r[0] === 'Network_setMiniData'), [
    ['Network_setMiniData', 1, NO_RECORD], ['Network_setMiniData', 8, 3210],
    ['Network_setMiniData', 1, NO_RECORD], ['Network_setMiniData', 9, NO_RECORD],
    ['Network_setMiniData', 15, -2147482638],
  ]);
});

test('shared clear-ranking hook and removed storage never resurrect submitted records', async () => {
  const { net, svc, storage } = networkFixture();
  net.setMyData(12345, 37, 0); await net.connect(0);
  net.setMiniData(9, NO_RECORD, { played: true }); await net.connect(1);
  storage.removeItem('rop4:offline:rankings:v1');
  net.clearRankingSubmission('total'); net.clearRankingSubmission('mini');
  await net.connect(0); await net.connect(1);
  assert.deepEqual(svc.records.read('total'), []);
  assert.deepEqual(svc.records.read('mini'), []);
  assert.equal(storage.getItem('rop4:offline:rankings:v1'), null);
  assert.equal(net.rankingSubmission('total'), null);
  assert.equal(net.rankingSubmission('mini'), null);
  assert.throws(() => net.clearRankingSubmission('unknown'), /unknown board/);
  // A service without persistent storage still retains actual records in memory.
  const memory = createRoP4OfflineService();
  memory.records.record('mini', { round: 3 });
  assert.deepEqual(memory.records.read('mini'), [{ round: 3 }]);
});

test('shared Network_Error applies native catalogue patch and costume billing arms', () => {
  const answers = [];
  const catalogue = { id: 22, connectAt: 0, episodePatchResult: (...args) => answers.push(['patch', ...args]) };
  const { net } = networkFixture({ offline: false, target: catalogue });
  net.patchInit(2); net.connect(5); net.error();
  assert.equal(net.pending, null); assert.equal(catalogue.connectAt, null);
  assert.deepEqual(answers, [['patch', 2, 0, null]]);
  const costume = { id: 19, setBuyPopupState: state => answers.push(['costume', state]) };
  net.setCashItem(6); net.connect(2, costume); net.error();
  assert.deepEqual(answers.at(-1), ['costume', 3]);
});

test('latest patch replies use Patch_Result(50) and leave the 36-byte version satellite unchanged', async () => {
  const received = [];
  const { net, svc, storage } = networkFixture({ target: { patchResult: (...args) => received.push(args) } });
  const version = Array.from({ length: 36 }, (_, n) => n);
  assert.equal(svc.versions.read(1), null);
  assert.equal(svc.versions.save(1, version), true);
  const before = Object.fromEntries(storage.entries);
  net.patchInit(1);
  await net.connect(5);
  assert.deepEqual(received, [[50, null, 1]]);
  assert.deepEqual(Object.fromEntries(storage.entries), before, 'already latest does not invent a downloaded version');
  assert.deepEqual(createRoP4OfflineService({ storage }).versions.read(1), version);
  assert.throws(() => svc.versions.save(1, [1]), /expected 36 u8/);
  assert.throws(() => svc.versions.read(3), /unknown episode 3/);
});

async function runtime({ storage = memoryStorage(), offlineService = undefined } = {}) {
  const device = createRoP4Device({ storage, content, encode: text => Uint8Array.from(Buffer.from(text, 'utf8')) });
  const services = createCollectServices({ device, content, storage: () => storage });
  services.storage = storage;
  if (offlineService !== undefined) services.offlineService = offlineService;
  const fe = await createFrontEnd({ fetchJson, services });
  return { fe, storage, device, services };
}

function settleFrame(fe, id, max = 120) {
  for (let tick = 0; tick < max && (fe.frame?.id !== id || fe.host.cVar.op !== 0); tick += 1) fe.tick();
  assert.equal(fe.frame?.id, id, `frame ${id} owns the surface`);
}

function tap(fe, comp, j = 0) {
  const p = fe.rectCenter(comp, j);
  fe.pointer('press', p.x, p.y);
  fe.tick();
  fe.pointer('release', p.x, p.y);
  fe.tick();
}

test('browser front end installs local replies by default and preserves the native no-reply opt-out', async () => {
  const live = await runtime();
  assert.ok(live.fe.host.network.offline);
  const replay = await runtime({ offlineService: false });
  assert.equal(replay.fe.host.network.offline, null);
  const failures = [];
  const target = { connectAt: 0, networkError: () => failures.push('timeout') };
  replay.fe.host.network.setCashItem(0);
  replay.fe.host.network.connect(2, target);
  await pause();
  assert.deepEqual(failures, []);
  assert.equal(replay.fe.host.network.pending.kind, 2, 'a native fixture still receives no automatic result');
  for (let i = 0; i < 1201; i += 1) replay.fe.host.step();
  replay.fe.host.network.checkConnTime();
  assert.deepEqual(failures, ['timeout'], 'the original no-reply timeout remains available to native fixtures');
});

test('the existing Option update page reaches its original already-latest popup', async () => {
  const { fe } = await runtime();
  fe.host.options[10] = 0;
  fe.start(FRAME.OPTION);
  fe.host.network.patchInit(0);
  const pending = fe.host.network.connect(5);
  assert.notEqual(fe.frame.kind, 4, 'the latest popup is not delivered synchronously');
  await pending;
  assert.equal(fe.frame.kind, 4, 'Patch_Result(50) maps to Option update state 4');
  assert.equal(fe.frame.popupOn, 1);
});

test('costume purchase uses the service and native success path, persists only its original unlocks', async () => {
  const { fe, storage, services, device } = await runtime();
  fe.host.options[10] = 0;
  set2Bit4(device.lanes.charMirror, 0, 2); // returning-player fixture: character 0 is available in the collection
  fe.start(FRAME.CHARMENU);
  for (let i = 0; i < 80; i += 1) fe.tick();
  tap(fe, 8);
  settleFrame(fe, FRAME.COSTUME_LIST);
  tap(fe, 7);
  settleFrame(fe, FRAME.COSTUME_BUY);
  const page = fe.frame;
  tap(fe, 12);
  assert.equal(page.getPopupFlag(), 1);
  page.selectPop(0);
  assert.equal(page.state, 1, 'the real confirmation waits for its asynchronous result');
  assert.equal(services.game.getHaveCostume(0, 1, 1), 0);
  await pause();
  assert.equal(page.state, 2, 'MTX_Result_CB reaches the purchaseDone state');
  assert.equal(page.connectAt, null, 'the delivered result disarms the connection timeout');
  for (let part = 0; part < 5; part += 1) assert.equal(services.game.getHaveCostume(0, 1, part), 1, `successful original set grants part ${part}`);
  assert.equal(services.game.getHaveCostume(0, 1, 5), 0, 'the unused sixth bit is not granted');
  assert.equal(services.game.getHaveCostume(0, 2, 1), 0, 'the next set is untouched');
  assert.ok(loadRoP4Cash(storage));
  assert.deepEqual(loadRoP4CashHave(storage), services.game.gd.have);
  const reloaded = await runtime({ storage });
  assert.equal(reloaded.services.game.getHaveCostume(0, 1, 4), 1);
  assert.equal(reloaded.services.game.getHaveCostume(0, 2, 4), 0);
  page.selectPop(0);
  settleFrame(fe, FRAME.COSTUME_LIST);
});

const PAGE_CASES = [
  [20, 'BuyCollection', 22, 0], [21, 'BuyCollection', 22, 0], [22, 'BuyCollection', 22, 0],
  [23, 'Community', 10, 0], [24, 'Contact', 14, 0], [26, 'MiniGamePage', 3, 10], [29, 'Redeem', 9, 0],
];

test('all new frame ids mount, draw a page, and return over their native parent without ExternalFrame', async () => {
  const { fe } = await runtime();
  for (const [id, name, back, parent] of PAGE_CASES) {
    fe.host.options[10] = 0;
    fe.start(parent);
    fe.host.cVar.c8 = 0;
    fe.host.changeFrame(2, id);
    settleFrame(fe, id);
    assert.equal(fe.frameName, name);
    assert.equal(fe.frame.prev?.id, parent);
    assert.ok(fe.tick().length > 0, `frame ${id} paints its background`);
    tap(fe, back);
    settleFrame(fe, parent);
    assert.equal(fe.frame.prev, null, `frame ${id} leaves no stranded page`);
    assert.ok(!fe.takeRequests().some(r => r[0] === 'ExternalFrame'), `frame ${id} never flashes an external surface`);
  }
});

test('animated page exits complete the native slide callback and restore the parent', async () => {
  const { fe } = await runtime();
  for (const [id, , back, parent] of PAGE_CASES) {
    fe.host.options[10] = 1;
    fe.start(parent);
    fe.host.cVar.c8 = 0;
    fe.host.changeFrame(2, id);
    settleFrame(fe, id);
    for (let i = 0; i < 80; i += 1) fe.tick();
    tap(fe, back);
    settleFrame(fe, parent);
    assert.ok(!fe.takeRequests().some(r => r[0] === 'ExternalFrame'), `animated frame ${id} keeps the native host`);
  }
});

test('shop/coupon slot-parent routes and minigame ranking return preserve their native stack', async () => {
  const { fe } = await runtime();
  fe.host.options[10] = 0;
  for (const parent of [FRAME.NEW_LOAD, FRAME.NEW_LOAD2]) {
    for (const [id, back] of [[20, 22], [29, 9]]) {
      fe.start(parent);
      fe.host.cVar.c8 = parent;
      fe.host.changeFrame(2, id);
      settleFrame(fe, id);
      fe.takeRequests();
      tap(fe, back);
      assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === parent), `frame ${id} requests native slot parent ${parent}`);
      settleFrame(fe, parent);
    }
  }
  fe.start(FRAME.GAME_START);
  fe.host.changeFrame(2, FRAME.MINIGAME_PAGE);
  settleFrame(fe, FRAME.MINIGAME_PAGE);
  fe.host.cVar.c8 = FRAME.MINIGAME_PAGE;
  fe.host.changeFrame(2, FRAME.COMMUNITY);
  settleFrame(fe, FRAME.COMMUNITY);
  tap(fe, 3); // mini entry returns via component 3; 10 stays inactive per Init @0x57470
  settleFrame(fe, FRAME.MINIGAME_PAGE);
  assert.equal(fe.frame.prev.id, FRAME.GAME_START, 'the game-start parent survives the ranking round-trip');
  tap(fe, 9);
  settleFrame(fe, FRAME.MENU);
  assert.equal(fe.frame.prev, null, 'the minigame close route changes to a fresh menu');
  assert.ok(!fe.takeRequests().some(r => r[0] === 'ExternalFrame'));
});

test('shared page hooks load native catalogues/text and hand Contact URLs to the browser hook', async () => {
  const urls = [];
  const pages = createPageHooks({ fetchJson, openUrl: (url, kind) => urls.push([url, kind]) });
  await pages.ready();
  assert.equal((await pages.loadCsv(12)).length, 54, 'CSV 12 contains the original 9 x 6 costume catalogue');
  assert.equal((await pages.loadTextChunk(6)).length, 54, 'the original costume text chunk is available');
  assert.ok(pages.text(386).hex.length > 0, 'the original invalid-coupon text is accessible');
  pages.openTerms();
  pages.openPrivacy();
  assert.deepEqual(urls, [[ROP4_CONTACT_LINKS.terms, 'terms'], [ROP4_CONTACT_LINKS.privacy, 'privacy']]);
  await assert.rejects(pages.loadTextChunk(99), /unknown text chunk 99/);
});

test('standalone Synchro uses family 5 page mode and saves the engine result as a local record', async () => {
  const storage = memoryStorage();
  const svc = createRoP4OfflineService({ storage });
  const resident = {};
  const states = [];
  const records = [];
  const pages = createPageHooks({ fetchJson, storage, now: () => 1000, getGameData: () => resident,
    recordMiniGame: record => svc.records.record('mini', record) });
  assert.equal(pages.readMiniGameRecord().played, false);
  assert.equal(pages.readMiniGameRecord().lastTimeMs, null);
  const { fe } = await runtime({ storage });
  fe.start(FRAME.MINIGAME_PAGE);
  pages.attach(fe.host);
  const presenter = await pages.launchMiniGame({ onState: state => states.push(state), onRecord: record => records.push(record) });
  assert.equal(presenter.mg.idx, 5);
  assert.equal(presenter.mg.env.inGame, 0, 'standalone page mode does not run the story minigame completion path');
  presenter.attach(fe.frame);
  const paintPageGame = () => {
    fe.host.gfx.reset();
    presenter.render(fe.host.gfx);
    fe.paintOver(new Uint8ClampedArray(400 * 240 * 4), fe.host.gfx.ops);
  };
  presenter.process();
  assert.doesNotThrow(paintPageGame, 'the page-mode intro paints through the outer frontend asset bank');
  // Native terminal state fixture: family 5 Process consumes state 4 / frame counter 20.
  // This exercises the real result writer; it is not a browser gameplay claim.
  presenter.mg.m.w8(0x48, 4);
  presenter.mg.m.w8(0x4b, 20);
  presenter.process();
  assert.doesNotThrow(paintPageGame, 'the native result popup paints on the page surface');
  assert.equal(records.length, 1);
  assert.equal(records[0].played, true);
  assert.deepEqual(svc.answer(1).rows, [{ round: 1 }]);
  const saved = JSON.parse(storage.getItem(ROP4_MINI_RECORD_KEY));
  assert.equal(saved.record.length, 31, 'FS_SaveMiniGame uses its own 31-byte satellite');
  assert.deepEqual(resident.miniGameRecord4, saved.record);
  assert.equal(storage.getItem('roomofprey4.save.cash'), null, 'a minigame result grants no Cash items');
  presenter.mg.selectPop(0);
  assert.deepEqual(states, [0], 'the result acknowledgement returns the native page to state 0');
  assert.doesNotThrow(paintPageGame, 'the resumed page paints after popup acknowledgement');
  const reloaded = createPageHooks({ fetchJson, storage });
  assert.deepEqual(reloaded.readMiniGameRecord(), pages.readMiniGameRecord());
  presenter.free();
  presenter.close();
});

test('C22: the app cold title reads restored paid-slot bits from its resident GameData', async () => {
  const storage = memoryStorage();
  saveRoP4Cash(storage, [3, 0, 1]);
  const env = await bootHost({ seed: Object.fromEntries(storage.entries) });
  let mount;
  for (let i = 0; i < 80 && !mount?.fe; i += 1) {
    await pause();
    mount = env.doc.getElementById('rop4-shell')._rop4Front;
  }
  assert.ok(mount?.fe, 'the real app title mounted');
  try {
    assert.equal(env.boot(), undefined, 'the playing boot has not been created at the title');
    assert.equal(mount.fe.host.game.getBuyItem(0, 0), 1, 'slot 2 is restored at the cold title');
    assert.equal(mount.fe.host.game.getBuyItem(0, 1), 1, 'slot 3 is restored at the cold title');
    await mount.show(FRAME.NEW_LOAD);
    assert.equal(mount.fe.frame.id, FRAME.NEW_LOAD);
    for (let i = 0; i < 80; i += 1) mount.fe.tick();
    const textOps = mount.fe.ops.filter(op => op.op === 'text');
    assert.equal(textOps.filter(op => op.hex === mount.fe.host.strings.get(0x23).hex).length, 3,
      'all three slot rows draw the original open-slot label');
    assert.ok(textOps.every(op => op.hex !== mount.fe.host.strings.get(0x4f).hex),
      'the two restored paid slots draw their native open label rather than the shop label');
  } finally { mount.suspend(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-saves-host-continue.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-saves-host-continue", async () => {
      const ROOT = __imp_0_ROOT;
/** Pack-4 native parity (host level, `[rop4-parity-saves]`): CONTINUE.
 *
 *  `FS_LoadDataType(1) @0x8fcf4`: InitializeUseGD, `FS_LoadDGameData(slot)` (the per-slot record), then
 *  `FS_LoadKGameData(slot) @0x8fdac`, Item, and `FS_LoadCommonDGameData @0x8fdc0` — the GLOBAL Common
 *  record is applied AFTER the per-slot record, so it wins for every Common lane (endings, keyword /
 *  profile / char-mirror banks, missions, minimap, counters) — then `StartPlayTime @0x8fddc`.
 *  The real `startRoP4` host runs in-process (tests/helpers/rop4-host-stub.js).
 */


// ---- seed: a real slot-0 checkpoint whose per-slot copies of the banks DISAGREE with the Common file
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const seedStore = new Map();
const seedStorage = {
  getItem: (k) => (seedStore.has(k) ? seedStore.get(k) : null),
  setItem: (k, v) => { seedStore.set(k, String(v)); },
  removeItem: (k) => { seedStore.delete(k); },
};
const seedBoot = await createRoP4Boot({ fetchJson, canvas: null, storage: seedStorage });
await seedBoot.drainOpening({});
const sess = seedBoot.session;
sess.game.keywordBytes4 = new Array(0x33).fill(0xaa); // the slot's stale copy
sess.game.charMirrorBytes4 = [9, 9, 9];
sess.game.kgame4 = { playTimeMs: 1000, allClear192E: 0 };
sess.profile.endings[0] = 0x01;
saveRoP4Slot(seedStorage, sess, { slot: 0 });
saveRoP4KGame(seedStorage, { playTimeMs: 9000000, allClear192E: 1 }, { slot: 0 }); // the K FILE is newer
const endings = new Array(11).fill(0);
endings[2] = 0x55;
const common = encodeCommon4({
  endings, mission: [0x21, 0, 0, 0], keyword: Array.from({ length: 0x33 }, (_, i) => (i * 3) & 0xff), profile: [0xf0],
  charMirror: [1, 2, 3], miniMap: new Array(10).fill(0xff), compPercent: 50, counters: [7, 8, 9],
});
seedStore.set('roomofprey4.profile', JSON.stringify({
  format: ROP4_PROFILE_FORMAT, version: 1, options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], endings: common.slice(1, 12), common,
}));

const env = await bootHost({ seed: Object.fromEntries(seedStore) });

test('Continue: DGame, then K, then the global Common record on top (it wins every Common lane)', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  const s = env.boot().session;
  assert.deepEqual(s.game.keywordBytes4, Array.from({ length: 0x33 }, (_, i) => (i * 3) & 0xff), 'keyword bank = Common, not the slot copy');
  assert.deepEqual(s.game.charMirrorBytes4, [1, 2, 3]);
  assert.deepEqual(s.profile.endings, endings, 'the ending bank is the Common record (no merge with the slot copy)');
  assert.deepEqual(s.game.missionBytes4, [0x21, 0, 0, 0]);
  assert.deepEqual(s.game.miniMapBytes4, new Array(10).fill(0xff));
  assert.deepEqual(s.game.counterBytes4, [7, 8, 9]);
  // gd+0x192a is NOT the seeded 50: GameStart::Init (@0x9aa24) loads the stored Common record and runs SetCompPercent @0x99fb0, which
  // recomputes the completion percent from the seeded lanes (keyword / mission / character / ending counts = 52) and rewrites the
  // Common record (@0x9a138); Continue then loads that record, so the stored byte and the live cell agree.
  assert.equal(s.game.compPercent4, 52);
  assert.equal(JSON.parse(env.store.get('roomofprey4.profile')).common[0], 52, 'the Common file carries the recomputed percent');
  // K: the slot's own file (newer than the checkpoint-embedded lane)
  assert.ok(s.game.kgame4.playTimeMs >= 9000000, 'K file play time');
  assert.equal(s.game.kgame4.allClear192E, 1);
  assert.equal(env.canvas.dataset.rop4SaveLoadedSlot, '0');
  await settle(10);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-saves-host-flow.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-saves-host-flow", async () => {
/** Pack-4 native parity (host level, `[rop4-parity-saves]`): the in-game FLOWS the save/lifecycle audit rewrote.
 *
 *  1. The DEATH ROLL (op26): `LoadGameOver @0x80f6c` .. `DrawGameOver @0x81864` .. `FreeGameOver @0x809a0`
 *     is a NON-INTERACTIVE 68-pump cutscene (a tap is swallowed; the hold releases itself when the column
 *     counter passes 3, `@0x8196c`), then the chunk continues into op111 -> QuickSave mode 2.
 *  2. op23 / op111 -> QuickSave mode 2 (`FS_SaveDataType(3) @0xc5f1c`): the Common + K records are written.
 *  3. Lifecycle: `pauseClet @0x3caa0` -> the CURRENT frame's Pause (`GameFrame::Pause @0x976dc`): idle map
 *     (state 3) opens the system menu, a running script (state 2) only pauses the clips, the system menu
 *     (state 4) does nothing; the in-game sub-frames stop the BGM and restart it on resume.
 *  4. The option write keeps the stored Common (only the option row changes).
 *
 *  One app instance per file (module state); the scenarios run in order on the same live game.
 */


const env = await bootHost({});
const { canvas, store } = env;
const boot = () => env.boot();
const host = () => env.host();

function inertFuncChunks(count, special) {
  const chunks = [];
  for (let id = 0; id < count; id += 1) chunks.push({ id, hex: special.get(id) ?? '11' });
  return chunks;
}
function craftMap(id, chunks, strings = { count: 0, entries: [] }) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: chunks.length, chunks },
    conditions: { count: chunks.length, chunks: chunks.map((_, i) => ({ id: i, hex: i.toString(16).padStart(2, '0') })) },
    strings,
  };
}
function park(map) {
  const s = boot().session;
  s.funcQueue.length = 0;
  s.wait = null;
  s.pendingRequest = null;
  s.pendingMapId = null;
  s.game.menuByte4 = 2;
  s.mapsById.set(map.id, map);
  s.loadMap(map.id);
}

// The QuickSave frame answers the dismiss tap with its own close animation (QuickSave::Process, one step per frame): the pump runs the
// frames and the chunk resumes (op36 tail) once the machine quits.
async function dismissQuickSave(s) {
  for (let i = 0; i < 400 && s.game.menuByte4 !== 1; i += 1) {
    host().surfaceTick(1);
    await settle(2);
  }
}

test('boot into a live game', async () => {
  await env.enterGame({ mode: 'new', slot: 1 });
  assert.equal(canvas.dataset.rop4Phase, 'game');
});

test('the death roll is a 68-pump non-interactive cutscene that frees itself, then op111 runs QuickSave mode 2', async () => {
  const s = boot().session;
  // op26 (1a) -> op111 ending 1 (6f01) -> op36(1) tail (2401)
  park(craftMap(160, inertFuncChunks(4, new Map([[0, '1a6f012401']]))));
  assert.equal(s.wait, 'gameover', 'loadMap parks on the op26 hold');
  // Record every distinct roll counter the pump publishes (column:frame:pumps).
  // The final counter and completion marker change in the same pump. The
  // completion waiter can stop polling before it samples the terminal counter,
  // aborting this shared game's later save/lifecycle scenarios.
  // Observe real dataset writes synchronously without changing the host pump.
  const seen = [];
  const dataset = canvas.dataset;
  canvas.dataset = new Proxy(dataset, {
    set(target, key, value) {
      if (key === 'rop4GameoverRoll' && seen.at(-1) !== value) seen.push(value);
      return Reflect.set(target, key, value);
    },
  });
  let swallowed = false;
  try {
    host().syncSurfaces({});
    await waitFor(() => canvas.dataset.rop4Gameover !== undefined, 'the roll mounted');
    // A tap mid-roll is swallowed (key releases swallow, MovieSkip refuses op26, no touch arm).
    await waitFor(() => canvas.dataset.rop4GameoverRoll !== undefined, 'the first pump');
    canvas.firePointer('pointerdown', 200, 120);
    canvas.firePointer('pointerup', 200, 120);
    await settle(5);
    swallowed = s.wait === 'gameover' && canvas.dataset.rop4Gameover !== undefined;
    assert.equal(swallowed, true, 'the tap did not release the death roll');
    await waitFor(() => s.wait === 'quicksave' || canvas.dataset.rop4Gameover === undefined, 'the roll freed itself', 30000);
  } finally { canvas.dataset = dataset; }
  const pumps = seen.map((v) => Number(v.split(':')[2]));
  assert.equal(pumps[pumps.length - 1], ROP4_GAMEOVER_PUMPS, 'exactly 68 pumps (7+16+40+5 sequences)');
  assert.equal(pumps.every((p, i) => i === 0 || p === pumps[i - 1] + 1), true, 'one pump per host frame, no skips or repeats');
  const columns = new Set(seen.map((v) => Number(v.split(':')[0])));
  assert.deepEqual([...columns].sort(), [0, 1, 2, 3, 4].filter((c) => columns.has(c)), 'columns roll in order');
  // FreeGameOver released the op26 hold: the chunk resumed into op111 (QuickSave mode 2)
  await waitFor(() => s.wait === 'quicksave', 'op111 handed the frame to QuickSave');
  await waitFor(() => host().quickSaveOpen(), 'the QuickSave frame mounted');
  assert.equal(host().quickSaveOpen().mode, 2);
  await host().quickSavePump(2);
  const profile = JSON.parse(store.get('roomofprey4.profile'));
  assert.equal(profile.common.length, 106);
  // ending 1 = byte 0, shift 2*(3-(1&3)) = 4 (the 2-bit MSB field); op111 stores 1 (newly unlocked)
  assert.equal((decodeCommon4(profile.common).endings[0] >> 4) & 3, 1, 'ending 1 latched in the Common record');
  // dismiss: release continues the chunk (op36 tail)
  canvas.firePointer('pointerdown', 200, 120);
  canvas.firePointer('pointerup', 200, 120);
  await settle(30);
  await dismissQuickSave(s);
  assert.equal(s.game.menuByte4, 1, 'the op36 tail ran after QuickSave quit');
});

test('the staff roll (op43) runs on the pump, a tap is only KeyStaff (never a release), and it frees itself at the threshold', async () => {
  const s = boot().session;
  // op43 (2b) -> op111 ending 35 (6f23) -> op36(1) tail (2401): the shipped bank-455 shape
  park(craftMap(162, inertFuncChunks(4, new Map([[0, '2b6f232401']]))));
  assert.equal(s.wait, 'credits', 'loadMap parks on the op43 roll');
  assert.equal(s.game.staffBusy4, 1, 'LoadStaff armed the staff-busy hold');
  host().syncSurfaces({});
  await waitFor(() => canvas.dataset.rop4Credits !== undefined, 'the roll mounted');
  const meta = JSON.parse(canvas.dataset.rop4Credits);
  assert.equal(meta.lineCount, 192, 'the real EFont::GetLineCount of string 235');
  assert.equal(meta.threshold, 1102, 'sdiv(16*192 + 240 - 5, 3) on the 360x240 camera frame');
  const rollAt = () => canvas.dataset.rop4CreditsRoll?.split(':').map(Number) ?? null;
  await waitFor(() => rollAt() !== null, 'the first DrawStaff frame');
  // a tap: KeyReleased -> KeyStaff, the NEXT frame is a 15 px / +5 counter step; the wait never releases
  const before = rollAt();
  canvas.firePointer('pointerdown', 200, 120);
  canvas.firePointer('pointerup', 200, 120);
  await settle(5);
  assert.equal(canvas.dataset.rop4TapDispatch, 'keystaff:43');
  assert.equal(s.wait, 'credits', 'a tap does not release the roll (the instant skip was non-native)');
  await waitFor(() => rollAt()[0] > before[0] + 1, 'frames after the tap');
  assert.equal(s.wait, 'credits');
  // run the rest of the roll synchronously through the pump seam: it frees itself at counter >= threshold
  host().surfaceTick(1300);
  await waitFor(() => s.wait === 'quicksave', 'FreeStaff resumed the chunk into op111 (QuickSave mode 2)');
  assert.equal(s.game.staffBusy4, 0, 'FreeStaff cleared the hold');
  assert.ok(s.effects.some((e) => e?.type === 'creditsFree'));
  assert.equal(canvas.dataset.rop4Credits, undefined, 'the roll unmounted');
  await waitFor(() => host().quickSaveOpen(), 'the QuickSave frame mounted');
  await host().quickSavePump(2);
  canvas.firePointer('pointerdown', 200, 120);
  canvas.firePointer('pointerup', 200, 120);
  await dismissQuickSave(s);
  assert.equal(s.game.menuByte4, 1, 'the op36 tail ran after QuickSave quit');
});

test('lifecycle: a running script (GameFrame state 2) pauses the clips only; the system menu is not opened', async () => {
  const s = boot().session;
  // op61 dialogue (3d 07 00) parks the script
  park(craftMap(161, inertFuncChunks(2, new Map([[0, '3d0700']])), { count: 1, entries: [{ id: 7, text: 'HELLO', hex: null }] }));
  assert.equal(s.wait, 'dialogue');
  host().onHide();
  assert.equal(canvas.dataset.rop4SystemMenu, undefined, 'state 2 does not open the system menu (@0x976dc)');
  assert.equal(canvas.dataset.rop4Hidden, '1');
  host().onShow();
  assert.equal(canvas.dataset.rop4Hidden, '0');
  assert.equal(canvas.dataset.rop4SystemMenu, undefined);
});

test('lifecycle: an idle map (state 3) opens the system menu on pause (SelectMenu(6,0) @0x97718); state 4 then does nothing', async () => {
  const s = boot().session;
  s.wait = null;
  s.funcQueue.length = 0;
  s.pendingRequest = null;
  s.pendingMapId = null;
  assert.equal(canvas.dataset.rop4SystemMenu, undefined);
  host().onHide();
  assert.equal(canvas.dataset.rop4SystemMenu, 'open', 'the pause opened the system menu');
  assert.equal(canvas.dataset.rop4AudioBgm, 'stop', 'SelectMenu(6,..) StopSound');
  host().onShow();
  // paused idle room is state 4 by then: no resume, the BGM stays stopped until the menu back button
  assert.equal(canvas.dataset.rop4SystemMenu, 'open', 'resume does not close it');
  // a second pause with the menu up changes nothing
  host().onHide();
  assert.equal(canvas.dataset.rop4SystemMenu, 'open');
  host().onShow();
  assert.equal(canvas.dataset.rop4AudioBgm, 'stop', 'state 4 resume has no SM_Resume / PlayGameBgMusic');
});

test('lifecycle: Inventory stops the BGM on pause and restarts the last request on resume (Inventory::Pause @0xa1ed0 / Resume @0xa1e9c)', async () => {
  // close the system menu the previous test left up
  delete canvas.dataset.rop4SystemMenu;
  const phaseBefore = canvas.dataset.rop4Phase;
  // the last op108 request the PlayGameBgMusic replay reads (`[EventMgr+7]`)
  boot().audioHost.consumeEffects([{ type: 'bgm', bgmId: 2 }]);
  canvas.dataset.rop4Phase = 'inventory'; // the phase the mounted native Inventory frame (frames/inventory.js, the top frame) publishes
  canvas.dataset.rop4AudioBgm = 'play:2';
  host().onHide();
  assert.equal(canvas.dataset.rop4AudioBgm, 'stop', 'Inventory::Pause = StopSound @0xa1ee8');
  host().onShow();
  assert.equal(canvas.dataset.rop4AudioBgm, 'play:2', 'Resume = PlayGameBgMusic @0xa1eb4 (@0x945ec): the last requested track restarts');
  canvas.dataset.rop4Phase = phaseBefore;
});

test('lifecycle: the char menu pause is GameFrame::PlayTimePause only — the BGM keeps playing (CharMenu::Pause @0x50a6c / Resume @0x50a3c)', async () => {
  canvas.dataset.rop4Menu = 'open'; // the latch the char menu's open writes (CharMenu is a sub-frame)
  canvas.dataset.rop4AudioBgm = 'play:2';
  host().onHide();
  assert.equal(canvas.dataset.rop4Hidden, '1');
  assert.equal(canvas.dataset.rop4AudioBgm, 'play:2', 'no StopSound / SM_Pause call in CharMenu::Pause (only PlayTimePause(1) @0x50a90)');
  host().onShow();
  assert.equal(canvas.dataset.rop4Hidden, '0');
  assert.equal(canvas.dataset.rop4AudioBgm, 'play:2', 'no PlayGameBgMusic / SM_Resume in CharMenu::Resume (only PlayTimePause(0) @0x50a60)');
  delete canvas.dataset.rop4Menu;
});

test('an option write keeps the stored Common (only the option row changes)', async () => {
  const before = JSON.parse(store.get('roomofprey4.profile'));
  assert.equal(before.common.length, 106);
  const row = boot().getOptions();
  const next = [...row];
  next[0] = next[0] === 0 ? 2 : 0;
  boot().setOptions(next);
  boot().saveOptionsProfile();
  const after = JSON.parse(store.get('roomofprey4.profile'));
  assert.deepEqual(after.common, before.common, 'FS_SaveOptionData writes only the option file (o_c)');
  assert.equal(after.options[0], next[0]);
  assert.equal(after.format, ROP4_PROFILE_FORMAT);
  void encodeCommon4;
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-saves-host-new.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-saves-host-new", async () => {
/** Pack-4 native parity (host level, `[rop4-parity-saves]`): NEW GAME on a device whose slots are all empty.
 *
 *  `NewLoad::onReleasedComponent @0xb9f7c-@0xb9fb0` probes `FS_isExistDGData` for the three slots; when NONE
 *  exists the K record and the Common record are re-initialised IN MEMORY (`FS_InitKGameData @0xb9fa8`,
 *  `FS_InitCommonDGameData @0xb9fb0`) — the files stay until the next Common write — then
 *  `FS_LoadDataType(0) @0x8fcf4` runs: `FS_InitDGameData` (which latches one of the event switches
 *  0x320 / 0x321 / 0x322 through `UM_Rand(0,2) @0x8fbac`), then `FS_LoadKGameData(slot) @0x8fd3c` (the
 *  slot's play time + all-clear byte CARRY over a new game), `StartPlayTime`.
 *  The real `startRoP4` host runs in-process (tests/helpers/rop4-host-stub.js).
 */


const endings = new Array(11).fill(0);
endings[0] = 0x41; // endings 0 and 3 unlocked
const common = encodeCommon4({
  endings, mission: [3, 0, 0, 0], keyword: Array.from({ length: 0x33 }, (_, i) => (i + 1) & 0xff), profile: [], charMirror: [],
  miniMap: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], compPercent: 12, counters: [4, 5, 6],
});
const profile = {
  format: ROP4_PROFILE_FORMAT, version: 1, options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1],
  endings: common.slice(1, 12), common,
};
const kgame = { format: ROP4_KGAME_FORMAT, savedAtMs: 1, record: { playTimeMs: 7323000, allClear192E: 1 } };

const env = await bootHost({
  seed: {
    'roomofprey4.profile': JSON.stringify(profile),
    'roomofprey4.save.kgame0': JSON.stringify(kgame), // slot 1 of the picker = native slot 0
  },
});

test('New Game with no slot file: Common is re-initialised in memory only, K + the new-game random latch run', async () => {
  const before = env.store.get('roomofprey4.profile');
  await env.enterGame({ mode: 'new', slot: 1 });
  const s = env.boot().session;
  // the resident record was loaded at boot, then NewLoad's no-slot rule zeroed it in MEMORY
  assert.deepEqual(s.profile.endings, new Array(11).fill(0), 'FS_InitCommonDGameData: the ending bank reads zero');
  assert.deepEqual(s.game.missionBytes4, [0, 0, 0, 0]);
  assert.deepEqual(s.game.miniMapBytes4, new Array(10).fill(0));
  assert.deepEqual(s.game.counterBytes4, [0, 0, 0]);
  // The Common FILE keeps every lane: NewLoad's no-slot rule re-initialises the MEMORY only. The one byte that differs is the completion
  // percent GameStart::Init already rewrote on the way in (SetCompPercent @0x99fb0 -> FS_SaveCommonDGameData @0x9a138, before NewLoad
  // ran): recomputed from the seeded lanes (41), not the seeded 12.
  const afterDoc = JSON.parse(env.store.get('roomofprey4.profile'));
  const beforeDoc = JSON.parse(before);
  assert.equal(afterDoc.common[0], 41, 'GameStart::SetCompPercent rewrote the completion percent');
  assert.deepEqual({ ...afterDoc, common: afterDoc.common.slice(1) }, { ...beforeDoc, common: beforeDoc.common.slice(1) },
    'every other byte of the Common FILE is untouched (it is only overwritten by the next save)');
  // FS_LoadKGameData(slot 0): play time + all-clear byte carry over the new game
  assert.equal(s.game.kgame4.allClear192E, 1);
  assert.ok(s.game.kgame4.playTimeMs >= 7323000, 'the carried play time keeps counting (StartPlayTime follows the load)');
  // FS_InitDGameData's UM_Rand(0,2): exactly one of event switches 800 / 801 / 802
  const bits = [0x320, 0x321, 0x322].map((id) => ((s.game.eventBytes[id >> 3] ?? 0) >> (id & 7)) & 1);
  assert.equal(bits.reduce((a, b) => a + b, 0), 1, `one random variant latched (${bits.join('')})`);
  assert.equal(s.hostQuickSave4, true);
  await settle(10);
});

test('the collection screens still read the stored Common file (MenuFrame::SelectMenu reloads it, @0xac130)', async () => {
  // rop4EndingBank is storage-backed: the zeroed MEMORY lanes above do not hide the file's endings.
  const doc = JSON.parse(env.store.get('roomofprey4.profile'));
  assert.equal(doc.common.length, 106);
  assert.equal(doc.endings[0], 0x41);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-ui-frontmount.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-ui-frontmount", async () => {
      const ROOT = __imp_1_ROOT;
/** Pack-4 front end MOUNT (src/ui/rop4/frontmount.js + the startRoP4 wiring of src/app.js): the title / menu / game-start / slot frames
 *  run as the shipped frame manager and are PAINTED on the canvas; nothing of the old DOM button flow (non-native) survives.
 *
 *  The frames themselves are replayed against the ARM code frame by frame by tests/rop4-parity-ui-frames.test.js and the siblings
 *  (title_flow, menu_row0..6, gs_*, help_*, opt_*, ss_*). This file pins what the page adds around them:
 *   - the transparent mirror zones are exactly the live native collision rectangles (and no hidden zone: popup components of a closed
 *     popup, NewLoad / GameStart / SelSaveSlot, are excluded because their handlers return - NL_UseSlot @0xb9ad4 / @0x99bb8 / @0xc8538);
 *   - the v4 touch conversion is MainActivity$GameSurface.onTouchEvent (classes4.dex @0x3c4b8; v6 projection pending W3/W5): (int)((raw - margin) / touchScale),
 *     clamped to [0, W-1] x [0, H-1];
 *   - platform requests reach the page: FS_SaveOptionData persists the 11-byte record in the profile lane, GameFrame (ChangeFrame(1,2))
 *     starts the game on the NewLoad slot (FS_LoadDataType(mode, slot) @0x8fd5c/@0x8fd7c); server-linked pages use local replies;
 *   - end to end through the real app host: title -> menu -> GameStart -> NewLoad -> slot -> scene 163. */


const APP = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');

const toMenu = (host) => {
  host.step(); host.step();
  host.changeFrame(1, 0);
  for (let i = 0; i < 80; i += 1) host.step();
  host.takeRequests();
};

test('MenuFrame mirror: the seven rows are the comp-0 collision rectangles in native order, plus the two episode buttons', () => {
  const host = makeHost();
  toMenu(host);
  const rows = mirrorEntries(host.frame);
  const labels = rows.map((r) => r.label);
  assert.deepEqual(labels.slice(0, 7), ['시작', '컬렉션', '옵션', '상점', '도움말', '게임문의', '커뮤니티']);
  for (let j = 0; j < 7; j += 1) {
    const r = host.frame.ui.collisionRect(0, j);
    assert.deepEqual(rows[j].rect, { x: r.x, y: r.y, w: r.w, h: r.h }, `row ${j} is UICore's own rectangle`);
  }
  assert.ok(labels.includes('EP.2') && labels.includes('EP.3'), 'comps 3 / 4 are the episode buttons (MenuFrame::goEpisode @0xabfd8)');
});

test('a tap at a mirror zone centre reaches the frame handlers (press + release at the centre -> SelectMenu)', () => {
  const host = makeHost();
  toMenu(host);
  const row = mirrorEntries(host.frame).find((r) => r.label === '시작');
  const x = row.rect.x + (row.rect.w >> 1);
  const y = row.rect.y + (row.rect.h >> 1);
  host.pointer('press', x, y); host.step(); host.pointer('release', x, y);
  const reqs = host.takeRequests();
  assert.ok(reqs.some((r) => r[0] === 'ChangeFrame' && r[1] === 1 && r[2] === 10), `row 0 -> ChangeFrame(1, 10) GameStart (${JSON.stringify(reqs)})`);
});

test('TitleFrame mirror: the whole surface is the zone (TitleFrame::TouchProc @0xcdb34 reacts to any release)', () => {
  const host = makeHost();
  host.step(); host.step();
  const e = mirrorEntries(host.frame, { w: 400, h: 240 });
  assert.deepEqual(e.map((z) => [z.label, z.rect]), [['터치하여 시작', { x: 0, y: 0, w: 400, h: 240 }]]);
});

test('hidden popup components are NOT zones: GameStart state 0 / state 1', () => {
  // the constructed native device of the gs_idle scenario (tools/rop-audit/rop4-ui-frames-cpu.py): slide-in, panel shown, fresh device
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'frames-gs_idle.json'), 'utf8'));
  const host = makeHost({ meta: doc.meta });
  applyStart(host, doc.meta);
  for (let i = 0; i < 120; i += 1) host.step();
  assert.equal(host.frame.constructor.name, 'GameStart');
  const rows = mirrorEntries(host.frame).map((z) => z.label);
  assert.ok(['새 게임', '이어하기', '선물', '데이터 삭제'].every((l) => rows.includes(l)), `rows: ${rows}`);
  assert.ok(!rows.includes('확인') && !rows.includes('취소'), 'the delete-all popup components are inert while it is closed (@0x99bb8 state 0)');
  host.frame.state = 1; // GS state 1 = the popup is up: only its comps 6 / 7 / 8 take the release
  const popup = mirrorEntries(host.frame).map((z) => z.label);
  assert.deepEqual(popup.sort(), ['닫기', '취소', '확인'].sort());
});

test('touchPoint = (int)((raw - margin) / touchScale) clamped to the surface (v4 classes4.dex @0x3c4b8; v6 host pending W3/W5)', () => {
  const rect = { left: 100, top: 50, width: 800, height: 480 }; // a 2x scaled 400x240 surface
  assert.deepEqual(touchPoint(100, 50, rect, 400, 240), { x: 0, y: 0 });
  assert.deepEqual(touchPoint(101, 51, rect, 400, 240), { x: 0, y: 0 }, 'truncation toward zero (1px / 2 = 0.5 -> 0)');
  assert.deepEqual(touchPoint(103, 52, rect, 400, 240), { x: 1, y: 1 });
  assert.deepEqual(touchPoint(899, 529, rect, 400, 240), { x: 399, y: 239 });
  assert.deepEqual(touchPoint(2000, 2000, rect, 400, 240), { x: 399, y: 239 }, 'a tap on a letterbox bar lands on the frame edge');
  assert.deepEqual(touchPoint(0, 0, rect, 400, 240), { x: 0, y: 0 }, 'left / top bars clamp to 0');
});

test('labels / phases: every ported frame class has a published phase name', () => {
  for (const name of ['TitleFrame', 'MenuFrame', 'GameStart', 'NewLoad', 'Option', 'Help', 'SelSaveSlotFrame']) assert.ok(FRONT_PHASE[name], name);
  assert.equal(frontLabel('NewLoad', 4, 0), '슬롯 1');
  assert.equal(frontLabel('NewLoad', 9, 0), '확인');
  assert.equal(frontLabel('Whatever', 2, 3), 'Whatever 2.3');
});

test('app wiring: no DOM menu router, no canvas-API painters for the front-end screens (source pins)', () => {
  for (const dead of ['showGameStart', 'showNewLoad', 'showOptionsScreen', 'showTitlePlaceholder', 'showTitlePopup', 'rop4SaveMenuPaint', 'rop4HelpPaint',
    'ROP4_OPTIONS_BUTTONS']) {
    assert.ok(!APP.includes(dead), `${dead} is gone`);
  }
  const SESSION = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'adapters', 'session.js'), 'utf8');
  const FRONT = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'adapters', 'frontend-bridge.js'), 'utf8');
  const INPUT = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'adapters', 'input-bridge.js'), 'utf8');
  assert.match(SESSION, /void host\.frontMount\.show\(ROP4_FRAME\.TITLE\);/, 'the title is the native TitleFrame (GameImpl dynamic_ctor @0x98b50: ChangeFrame(1, 1))');
  assert.match(FRONT, /else void host\.frontMount\.show\(ROP4_FRAME\.MENU\);/, 'quit to title = ChangeFrame(1, 0) (MenuFrame) @0x97244');
  assert.match(INPUT, /host\.hudInput\('press', x, y\)/, 'the in-game Save / Option / Help rows are the GameFrame HUD frame (CallFrame(2, x) of SelectSystemMenu @0x97128)');
  assert.match(FRONT, /ROP4_FRAME\.QUICK_SAVE && host\.rop4Boot/, 'SelSaveSlotFrame::DoSaveSlot -> ChangeFrame(2, 13) runs the QuickSave popup');
});

test('end to end through the real app host: title -> MenuFrame -> GameStart -> NewLoad -> slot 1 -> scene 163, options persist, BGM plays', async () => {
  const env = await bootHost();
  // wait for the title zone (logo + 3 s splash, real clock), then the whole flow through the mirror zones
  await env.enterGame({ mode: 'new', slot: 1 });
  assert.equal(env.canvas.dataset.rop4FrontExternal, '2', 'GameFrame (frame 2) was requested by NewLoad: ChangeFrame(1, 2)');
  assert.equal(env.canvas.dataset.rop4Scene, '163', 'new game: the default F0 arm lands scene 163');
  assert.equal(env.canvas.dataset.rop4Front, undefined, 'the front end is suspended while the game runs');
  // FS_SaveOptionData: the Option frame's request persists the 11-byte record through the profile lane
  const shell = globalThis.document.getElementById('rop4-shell');
  const mount = shell._rop4Front;
  assert.ok(mount, 'the mount is published on the shell handle');
  await mount.show(0); // MenuFrame again (a fresh ChangeFrame(1, 0))
  mount.fe.host.options[2] = 0; // SFX off, as the Option frame's toggle writes it
  mount.fe.host.request('FS_SaveOptionData');
  await new Promise((r) => setTimeout(r, 120));
  const profile = JSON.parse(env.store.get('roomofprey4.profile'));
  assert.equal(profile.options[2], 0, 'the option byte reached the stored profile record');
  mount.suspend();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-ui-hudmount.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-ui-hudmount", async () => {
/** The in-game HUD (frames/gamehud.js) mounted by the real app host (startRoP4 on the DOM stub): the GameFrame HUD frame is the frame the
 *  title's NewLoad created, runs under the room, and owns its components' pointer events before the world gesture. The frames
 *  themselves are replayed against the ARM code by tests/rop4-parity-ui-hud.test.js; this file pins the page wiring around them:
 *  the side bar paints over the room once the room is idle, a tap on the menu comp opens the system menu (state 4: timers held, the
 *  world gesture suppressed), rows need two taps, Save / Option / Help push their frames over the GameFrame and the back button returns. */


const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const hudFrame = () => globalThis.document.getElementById('rop4-shell')._rop4Front.hud.frame;
const tap = async (x, y, hold = 60) => {
  canvas.firePointer('pointerdown', x, y);
  await settle(hold);
  canvas.firePointer('pointerup', x, y);
  await settle(hold);
};

test('the HUD frame is created by ChangeFrame(1, 2) and enters state 3 once the room is idle', async () => {
  await env.enterGame({ mode: 'load', slot: 1 }); // Continue: the stored run is at room idle (tests/helpers/rop4-idle-seed.js)
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && env.boot()?.session, 'room idle', 20000);
  await waitFor(() => hudFrame()?.state === 3, 'HUD state 3', 5000);
  assert.equal(hudFrame().constructor.name, 'GameHud');
  assert.equal(canvas.dataset.rop4SystemMenu, undefined);
});

test('state 3: pressing a side bar button shows its held art and swallows the world gesture; release runs SelectMenu', async () => {
  const hud = hudFrame();
  // comp 9 (the character menu, SelectMenu(2)): the gates of the first room are closed (gd+0x1878 != 0) -> the lock popup
  const r = hud.ui.collisionRect(9, 0);
  const cx = r.x + (r.w >> 1);
  const cy = r.y + (r.h >> 1);
  canvas.firePointer('pointerdown', cx, cy);
  await settle(80);
  assert.equal(hud.pressed, 9, 'onPressedComponent @0x94628 recorded the pressed comp');
  assert.equal(hud.ui.comp(9).action, 1, 'held art');
  assert.equal(canvas.dataset.rop4Press, undefined, 'the world gesture never started (Touch_InitTouchAll)');
  canvas.firePointer('pointerup', cx, cy);
  await settle(80);
  assert.equal(hud.pressed, -1);
  assert.equal(hud.ui.comp(9).action, 0);
  assert.equal(hud.lock, 1, 'the closed gate shows the lock popup (SetMenuLockPop @0x95228)');
  assert.equal(canvas.dataset.rop4MenuLock, 'menu:@0x95228');
  await tap(200, 120); // any release dismisses it (GameFrame::Touch_Proc @0x94ca8)
  await settle(100);
  assert.equal(hud.lock, 0);
});

test('state 3 -> 4: the menu comp opens the system menu (StopSound + AllTimerPause + SetGFState(4)), the room timers hold', async () => {
  const hud = hudFrame();
  const r = hud.ui.collisionRect(12, 0);
  await tap(r.x + (r.w >> 1), r.y + (r.h >> 1));
  await waitFor(() => hud.state === 4, 'state 4', 3000);
  assert.equal(canvas.dataset.rop4SystemMenu, 'open');
  assert.ok(canvas.dataset.rop4MenuPause !== undefined, 'the AllTimerPause(1) latch');
  await settle(500); // the slide-in (action 1) ends: the panel idles (UI_OnSpriteEndFrame(13, 1) @0x970d4)
  assert.equal(hud.ui.comp(13).action, 0);
});

test('state 4: a row needs two taps (the Menu cursor, then the row), Option pushes the native Option frame over the GameFrame', async () => {
  const hud = hudFrame();
  const front = globalThis.document.getElementById('rop4-shell')._rop4Front;
  const row1 = hud.ui.collisionRect(13, 1);
  const x = row1.x + (row1.w >> 1);
  const y = row1.y + (row1.h >> 1);
  await tap(x, y);
  assert.equal(front.frameName, 'GameHud', 'the first tap only moves the cursor (art 3 + row)');
  assert.equal(hud.ui.comp(13).action, 4);
  await tap(x, y);
  await waitFor(() => front.frameName === 'Option', 'the Option frame', 3000);
  assert.equal(canvas.dataset.rop4Phase, 'options');
  assert.equal(front.fe.host.cGVar.f0a, 1, 'a GameFrame is alive below (cGVar[0xa])');
});

test('ReturnFrame lands back on the system menu; the back button returns to the room', async () => {
  const hud = hudFrame();
  const front = globalThis.document.getElementById('rop4-shell')._rop4Front;
  const opt = front.fe.frame;
  // Option::onReleasedComponent comp 8 on page 0: close -> ReturnFrame (ChangeFrame(3, 2) + PlayGameBgMusic @0xbf2f0 in game)
  const back = opt.ui.collisionRect(8, 0);
  for (let i = 0; i < 40 && front.frameName === 'Option'; i += 1) {
    await tap(back.x + (back.w >> 1), back.y + (back.h >> 1), 40);
    await settle(150);
  }
  await waitFor(() => canvas.dataset.rop4Phase === 'game', 'the room phase again', 6000);
  assert.equal(hud.state, 4, 'ReturnFrame keeps the state-4 panel');
  await settle(300);
  const b = hud.ui.collisionRect(17, 0);
  await tap(b.x + (b.w >> 1), b.y + (b.h >> 1));
  await waitFor(() => hud.state === 3, 'back to state 3', 3000);
  await settle(120); // the pump publishes the state
  assert.equal(canvas.dataset.rop4SystemMenu, undefined);
  assert.equal(canvas.dataset.rop4MenuPause, undefined, 'SetGFState(3): the timers run again (GameFrame::Process @0x96850)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-pump-period.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-pump-period", async () => {
/** Pack-4 SDKMIDlet::run @0x741c0: both game and HUD use trunc(1000 / getMaxFPS()).
 * The real app boots against local assets. Only setInterval scheduling is controlled;
 * callbacks still execute the shipped session, HUD and Option save paths.
 */

function controlIntervals() {
  const nativeSet = globalThis.setInterval;
  const nativeClear = globalThis.clearInterval;
  const intervals = new Map();
  let manual = false;
  let now = 1000;
  const kindOf = (fn) => {
    if (fn.name === 'rop4HudTick') return 'hud';
    if (String(fn).includes('rop4SurfaceTick')) return 'game';
    return 'other';
  };
  globalThis.setInterval = (fn, period, ...args) => {
    const handle = manual ? { unref() {} } : nativeSet(fn, period, ...args);
    intervals.set(handle, { handle, fn, args, period, next: now + period, kind: kindOf(fn), real: !manual });
    return handle;
  };
  globalThis.clearInterval = (handle) => {
    const interval = intervals.get(handle);
    intervals.delete(handle);
    if (!interval || interval.real) nativeClear(handle);
  };
  return {
    get now() { return now; },
    pumps: () => [...intervals.values()].filter((i) => i.kind !== 'other'),
    takeOver() {
      manual = true;
      for (const interval of intervals.values()) {
        nativeClear(interval.handle);
        interval.real = false;
        // Start the deterministic observation window at one shared clock instant.
        interval.next = now + interval.period;
      }
    },
    async advance(ms) {
      const target = now + ms;
      for (;;) {
        const next = Math.min(...[...intervals.values()].map((i) => i.next));
        if (next > target) break;
        now = next;
        const due = [...intervals.values()].filter((i) => i.next === next);
        for (const interval of due) {
          // A callback can replace both pumps; a cleared callback must never run.
          if (!intervals.has(interval.handle)) continue;
          interval.next += interval.period;
          interval.fn(...interval.args);
        }
        await settle();
      }
      now = target;
      await settle();
    },
    restore() {
      for (const interval of intervals.values()) if (interval.real) nativeClear(interval.handle);
      intervals.clear();
      globalThis.setInterval = nativeSet;
      globalThis.clearInterval = nativeClear;
    },
  };
}

const scheduler = controlIntervals();
after(() => scheduler.restore());
const seed = await idleSlotSeed();
assert.deepEqual(Object.keys(seed), ['roomofprey4.save.slot0'], 'idle room seed carries no profile or speed setting');
const env = await bootHost({ seed });
await env.enterGame({ mode: 'load', slot: 1 });
await waitFor(() => env.boot()?.session?.wait === null, 'stored room idle');
const front = document.getElementById('rop4-shell')._rop4Front;
await waitFor(() => front.hud.frame?.state === 3, 'HUD idle');
scheduler.takeOver();
env.host().setClockSource(() => scheduler.now);
const session = env.boot().session;
const frames = { game: [], hud: [] };
const nativeTick = session.tick.bind(session);
session.tick = (...args) => { frames.game.push(scheduler.now); return nativeTick(...args); };
const nativeHudTick = front.hud.tick.bind(front.hud);
front.hud.tick = (...args) => { frames.hud.push(scheduler.now); return nativeHudTick(...args); };
const resetFrames = () => { frames.game.length = 0; frames.hud.length = 0; };
const armClock = () => {
  startTimer4(session.game.insTimer4, 60000, env.host().clock());
  env.host().syncSurfaces();
};
const periods = () => Object.fromEntries(scheduler.pumps().map((i) => [i.kind, i.period]));
const assertPumps = (period) => {
  assert.equal(scheduler.pumps().length, 2, 'exactly one game interval and one HUD interval');
  assert.deepEqual(periods(), { hud: period, game: period }, 'game and HUD share the native period');
};
const assertNoBeat = (count) => {
  assert.equal(frames.game.length, count, 'one GameFrame process per native frame');
  assert.equal(frames.hud.length, count, 'one HUD update per native frame');
  assert.deepEqual(frames.game, frames.hud, 'game and HUD callbacks share every frame instant, without a beat');
};
function optionFrame() {
  const option = new Option(front.fe.host, 27);
  option.UI_CreateUIScene(OPT_SCENE);
  option.optionDataLoad();
  option.page = 5;
  return option;
}
function saveOption(option) {
  option.optionDataSave(); // @0xbe70c -> optSetValue(true, 8, ...) -> SetMaxFPS
  front.hud.tick(); // consume SetMaxFPS + FS_SaveOptionData through the actual mount
  resetFrames();
}
armClock();

test('fresh profile uses 33 ms for game and HUD, with the first frame at 33 ms and no beat', async () => {
  assert.equal(front.fe.host.options[8], 2);
  assert.equal(front.fe.fps, 30);
  assert.equal(front.fe.periodMs, 33, 'SDKMIDlet integer division truncates 1000/30');
  assertPumps(33);
  resetFrames();
  await scheduler.advance(32);
  assertNoBeat(0);
  await scheduler.advance(1);
  assertNoBeat(1);
  await scheduler.advance(9 * 33);
  assertNoBeat(10);
});

test('speed slider stores only; native Option save re-times BOTH pumps to 20 fps and 50 fps together', async () => {
  const slower = optionFrame();
  slower.onReleasedComponent(11, 2); // native speed-page slower arm: byte 2 -> 1
  assert.equal(slower.opt[8], 1);
  assert.equal(front.fe.host.options[8], 2, 'slider changes only its working copy');
  assert.equal(front.fe.periodMs, 33, 'no SetMaxFPS until OptionDataSave');
  assertPumps(33);
  resetFrames();
  await scheduler.advance(33 * 3);
  assertNoBeat(3);

  saveOption(slower);
  assert.equal(front.fe.host.options[8], 1);
  assert.equal(front.fe.fps, 20);
  assertPumps(50);
  await scheduler.advance(49);
  assertNoBeat(0);
  await scheduler.advance(1);
  assertNoBeat(1);
  await scheduler.advance(9 * 50);
  assertNoBeat(10);

  const faster = optionFrame();
  for (let i = 0; i < 3; i += 1) faster.onReleasedComponent(11, 3); // byte 1 -> 4, still stored only
  assert.equal(faster.opt[8], 4);
  assert.equal(front.fe.host.options[8], 1);
  assertPumps(50);
  saveOption(faster);
  assert.equal(front.fe.fps, 50);
  assertPumps(20);
  await scheduler.advance(19);
  assertNoBeat(0);
  await scheduler.advance(1);
  assertNoBeat(1);
  await scheduler.advance(9 * 20);
  assertNoBeat(10);
});

test('seconds remain wall-clock seconds at 20 fps and 50 fps while frame counts change', async () => {
  for (const [byte, period, count] of [[1, 50, 20], [4, 20, 50]]) {
    const option = optionFrame();
    option.opt[8] = byte;
    saveOption(option);
    armClock();
    resetFrames();
    assertPumps(period);
    const before = remainingMs(session.game.insTimer4, env.host().clock());
    await scheduler.advance(1000);
    assertNoBeat(count);
    assert.equal(remainingMs(session.game.insTimer4, env.host().clock()), before - 1000,
      'one second is charged from the clock, independent of game-frame count');
  }
});

test('hide stops both pumps; resume uses the latest applied period and excludes the hidden wall gap', async () => {
  session.wait = 'delay'; // busy GameFrame state 2: pause avoids the idle-room system-menu transition
  session.delayTicks = 10000;
  const clockBefore = env.host().clock();
  const remainingBefore = remainingMs(session.game.insTimer4, clockBefore);
  env.host().onHide();
  assert.equal(env.canvas.dataset.rop4Hidden, '1');
  assert.deepEqual(scheduler.pumps(), [], 'no game or HUD timer survives the pause');
  resetFrames();
  await scheduler.advance(60000);
  assertNoBeat(0);
  assert.equal(env.host().clock(), clockBefore, 'effective wall clock freezes while hidden');

  // All_Setting on a returning/stored profile changes the shared source while paused.
  front.fe.host.options[8] = 1;
  front.fe.host.optionAllSetting();
  assert.equal(front.fe.periodMs, 50);
  env.host().onShow();
  session.wait = null;
  session.delayTicks = 0;
  assert.equal(env.canvas.dataset.rop4Hidden, '0');
  assertPumps(50);
  assert.equal(env.host().clock(), clockBefore);
  assert.equal(remainingMs(session.game.insTimer4, env.host().clock()), remainingBefore,
    'the 60-second hidden gap is not charged to the countdown');
  await scheduler.advance(49);
  assertNoBeat(0);
  await scheduler.advance(1);
  assertNoBeat(1);
  await scheduler.advance(9 * 50);
  assertNoBeat(10);
  assert.equal(remainingMs(session.game.insTimer4, env.host().clock()), remainingBefore - 500);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-quicksave-mode0-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-quicksave-mode0-host", async () => {
/** Pack-4 QuickSave mode 0 on the live app host (startRoP4 on the DOM stub; P4-C03, P4-C02).
 *
 *  The page opens the native QuickSave frame (2,13) in mode 0, the NOW-PLAY slot save, from the side-bar quick-save ring
 *  (GameFrame comp 16): held in GameFrame state 3, its fill animation ends in UI_OnSpriteEndFrame(16, 2) @0x97088-@0x970b8
 *  ([_cVar+0x10] := 0, ChangeFrame(2, 0xd)), with no save-lock test of its own. QuickSave::Init @0xc6058 counts the save
 *  (gd+0x192c: `bls @0xc6190` @0xc6078, back to @0xc6080) and THEN, in mode 0, refuses while op36's save lock gd+0x187b is set
 *  (@0xc60c4-@0xc60f4: [+0x80] stays 0, getString(0x15) @0xc61e8); Process @0xc5fc0-@0xc5fe4 never reaches ProcessSave, so
 *  nothing is written.
 *
 *  The shell 저장 control is the page's stand-in for that ring (the original has no such widget): in GameFrame state 3 only
 *  (Touch_Proc @0x94cc8-@0x94cd0) it opens the same mode 0. Unlocked, ProcessSave @0xc5ed8 -> FS_SaveDataType(0) @0x8f0ac writes
 *  the first-save marker when missing, then FS_SaveGameData(nowPlay, 0) @0x8efc0: DGame + Item, K, Common, Costume, and no
 *  checkpoint copy (flag 0, @0x8effc); the done string is 0x12 / 0x13 / 0x14 by FS_GetNowPlaySlot (@0xc5f7c-@0xc5f90).
 *
 *  The ring's touch lifecycle (U-B05-1): GameFrame::Touch_Proc @0x94ca8 closes the GameImpl latches at every lift (a full hold,
 *  [+0x96] == 0x19, is cancelled with no room release, @0x94dac); the QuickSave frame takes every lift while it is up
 *  (QuickSave::Touch_Proc @0xc5aa8: the ring's own finger, [GF+0x95] == 2, only steps it to 3) and NormalSave_Free @0xc5964
 *  switches the ring off when it quits.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */


const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas, store } = env;
const boot = () => env.boot();
const host = () => env.host();
const hud = () => globalThis.document.getElementById('rop4-shell')._rop4Front.hud.frame;
const saveCount = () => boot().session.game.counterBytes4[ROP4_COUNTER_SAVE.index];
const changedKeys = (before) => [...new Set([...before.keys(), ...store.keys()])].filter((k) => before.get(k) !== store.get(k)).sort();

// Every value the page publishes on canvas.dataset.rop4QuickSave: `${mode}:open`, then `${mode}:state…:msg…` once per frame.
const trail = [];
{
  const dataset = canvas.dataset;
  canvas.dataset = new Proxy(dataset, {
    set(target, key, value) {
      if (key === 'rop4QuickSave' && trail.at(-1) !== value) trail.push(value);
      return Reflect.set(target, key, value);
    },
  });
}

test('Continue lands at room idle with the side bar up (GameFrame state 3) on play slot 0', async () => {
  await env.enterGame({ mode: 'load', slot: 1 }); // the stored run is at room idle (tests/helpers/rop4-idle-seed.js)
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && boot()?.session, 'room idle', 20000);
  await waitFor(() => hud()?.state === 3, 'HUD state 3', 5000);
  assert.equal(boot().session.game.menuByte4, 0, 'the first room holds no op36 save lock');
  assert.equal(host().quickSaveOpen(), null);
});

const stored = (key) => (store.has(key) ? JSON.parse(store.get(key)) : null);
const popupGone = () => waitFor(() => host().quickSaveOpen() === null && hud()?.state === 3, 'the popup closed, room idle again', 10000);
const tapAt = async (x, y) => {
  canvas.firePointer('pointerdown', x, y);
  await settle(60);
  canvas.firePointer('pointerup', x, y);
  await settle(60);
};

test('shell 저장 at room idle: QuickSave mode 0 writes the FS_SaveDataType(0) cascade into the play slot, counts the save, 0x16 then 0x12', async () => {
  const s = boot().session;
  // B-S01 invariant: FS_SaveCommonDGameData copies gd+0x100 (11 bytes) verbatim (`mov r2,#0xb` @0x8e2ac, `add r1,r1,#0x100`
  // @0x8e2b8, memcpy @0x8e2c4): a stored field value 2 (0x80) never survives under a live value 1 (0x40), the save is no OR merge.
  const prior = new Array(0x6a).fill(0);
  prior[ROP4_COMMON_LAYOUT.endings.off] = 0x80;
  assert.equal(saveRoP4Profile(globalThis.localStorage, { endings: [0x80, ...new Array(10).fill(0)], options: [], common: prior }), true);
  s.profile.endings[0] = 0x40;
  const count0 = saveCount();
  const before = new Map(store);
  assert.equal(store.has('roomofprey4.save.first'), false, 'the seed holds no first-save marker');
  trail.length = 0;
  await env.click('저장');
  await waitFor(() => store.has('roomofprey4.save.kgame0'), 'the K record', 5000);
  assert.deepEqual(changedKeys(before), [
    'roomofprey4.profile', 'roomofprey4.save.costume', 'roomofprey4.save.first', 'roomofprey4.save.kgame0', 'roomofprey4.save.slot0',
  ], 'marker + DGame/Item + K + Common + Costume; no checkpoint copy (flag 0, @0x8effc), no Cash');
  assert.equal(saveCount(), count0 + 1, 'QuickSave::Init @0xc6198: gd+0x192c + 1');
  assert.equal(store.get('roomofprey4.save.first'), '0', 'FS_SaveFirstSave @0x8f0bc');
  assert.equal(stored('roomofprey4.save.slot0').checkpoint.mapId, s.mapId, 'the play slot (FS_GetNowPlaySlot = 0) holds the live room');
  assert.equal(stored('roomofprey4.save.kgame0').record.allClear192E, s.kgame4Record().allClear192E);
  const profile = stored('roomofprey4.profile');
  assert.equal(profile.common[ROP4_COMMON_LAYOUT.endings.off], 0x40, 'the ending lane verbatim (not 0xc0)');
  assert.equal(profile.endings[0], 0x40);
  assert.equal(profile.common[ROP4_COMMON_LAYOUT.counters.off + ROP4_COUNTER_SAVE.index], count0 + 1, 'Common +0x68 <- gd+0x192c');
  assert.equal(canvas.dataset.rop4SaveStored, 'checkpoint@roomofprey4.save.slot0');
  assert.equal(canvas.dataset.rop4SaveHasRun, '1');
  assert.equal(canvas.dataset.rop4SaveError, undefined);
  assert.equal(trail[0], '0:open');
  assert.match(trail[1] ?? '', /^0:state2:mot\d:f\d+:t\d+:msg22$/, 'ProcessSave state 1 -> 2 under the 0x16 string (@0xc610c)');
  assert.ok(trail.some((v) => /^0:state3:.*:msg18$/.test(v)), `the write lands with 0x12 for slot 0 (@0xc5f70): ${JSON.stringify(trail.slice(0, 4))}`);
  await popupGone();
});

test('a second shell 저장 while the popup is up is ignored (the QuickSave frame owns the screen): one count, no error', async () => {
  const count0 = saveCount();
  await env.click('저장');
  await waitFor(() => host().quickSaveOpen() !== null, 'QuickSave open', 5000);
  await env.click('저장');
  await env.click('저장');
  assert.equal(saveCount(), count0 + 1);
  assert.equal(canvas.dataset.rop4SaveError, undefined);
  await popupGone();
});

test('shell 저장 outside GameFrame state 3 (the system menu, state 4) is refused: no popup, no count, no write', async () => {
  // SelectMenu(6, 1) refuses while [+0x94] > 0 (@0x972c4-@0x972cc); the page's holdState() set it to 8 while the popup covered the
  // room, and GameFrame::Process counts it down in state 3 (@0x96854)
  await waitFor(() => hud()?.state === 3 && hud().hold === 0, 'the non-key frames ran out', 5000);
  const m = hud().ui.collisionRect(12, 0); // SelectMenu(6, 1): the system menu
  await tapAt(m.x + (m.w >> 1), m.y + (m.h >> 1));
  await waitFor(() => hud().state === 4, 'state 4', 3000);
  const count0 = saveCount();
  const before = new Map(store);
  await env.click('저장');
  assert.equal(host().quickSaveOpen(), null, 'the ring is unreachable in state 4 (GameFrame::Touch_Proc @0x94cc8-@0x94cd0)');
  assert.equal(saveCount(), count0);
  assert.deepEqual(changedKeys(before), []);
  assert.match(canvas.dataset.rop4SaveError ?? '', /not in state 3/);
  await settle(500); // the panel's slide-in ends before its back button answers
  const b = hud().ui.collisionRect(17, 0);
  await tapAt(b.x + (b.w >> 1), b.y + (b.h >> 1));
  await waitFor(() => hud().state === 3, 'back to state 3', 5000);
});

const fe = () => globalThis.document.getElementById('rop4-shell')._rop4Front.fe;
const ringCentre = () => {
  const r = hud().ui.collisionRect(0x10, 0); // comp 16, the quick-save ring
  return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
};
const opens = () => trail.filter((v) => v.endsWith(':open')).length;

test('a 40 ms tap at the ring centre closes the latches at its lift: the ring never charges by itself afterwards', async () => {
  const s = boot().session;
  await waitFor(() => hud()?.state === 3 && host().quickSaveOpen() === null, 'room idle', 5000);
  const count0 = saveCount();
  trail.length = 0;
  const { x, y } = ringCentre();
  canvas.firePointer('pointerdown', x, y);
  await settle(40);
  canvas.firePointer('pointerup', x, y);
  await settle(60);
  assert.deepEqual([fe().host.cVar.press.x, fe().host.cVar.release.x], [-1, -1], 'the lift ran Touch_InitTouchAll (the room arm @0x94d84)');
  assert.ok(hud().qhold < 0x19, 'a short press stays under the full count: an ordinary room tap');
  // the room tap dispatched what lies under the ring area (room 163: a dialogue); answer it back to room idle
  for (let i = 0; i < 60 && s.wait !== null; i += 1) {
    canvas.firePointer('pointerdown', 200, 200);
    await settle(60);
    canvas.firePointer('pointerup', 200, 200);
    await settle(250);
  }
  await waitFor(() => s.wait === null && hud()?.state === 3, 'room idle again', 10000);
  const count1 = hud().qhold;
  await settle(2500); // ~75 HUD frames with no finger: Touch_IsPressState @0x94d14 is false
  assert.equal(opens(), 0, 'no QuickSave opened');
  assert.equal(saveCount(), count0);
  assert.equal(hud().qhold, count1, 'no charge (and no reset: the room release arm runs no InitSaveFrame)');
});

test('a real ring hold saves once: QuickSave takes its lift ([GF+0x95] 2 -> 3, no room dispatch), NormalSave_Free switches it off, nothing re-fires', async () => {
  const s = boot().session;
  await waitFor(() => hud()?.state === 3 && host().quickSaveOpen() === null && hud().quit === 0, 'room idle', 5000);
  const count0 = saveCount();
  const dispatch0 = canvas.dataset.rop4TapDispatch;
  trail.length = 0;
  const { x, y } = ringCentre();
  canvas.firePointer('pointerdown', x, y);
  await waitFor(() => host().quickSaveOpen()?.state === 3, 'the ring opened QuickSave mode 0 and wrote', 10000);
  assert.equal(hud().quit, 2, 'UI_OnSpriteEndFrame(16, 2) @0x97094');
  canvas.firePointer('pointerup', x, y);
  await settle(60);
  assert.equal(canvas.dataset.rop4Tap, `${x},${y}:quicksave-swallow`);
  assert.equal(hud().quit, 3, 'QuickSave::Touch_Proc @0xc5b0c-@0xc5b10');
  assert.notEqual(host().quickSaveOpen(), null, 'the swallowed lift does not quit');
  assert.equal(s.wait, null, 'no room dispatch');
  assert.equal(canvas.dataset.rop4TapDispatch, dispatch0);
  assert.deepEqual([fe().host.cVar.press.x, fe().host.cVar.release.x], [-1, -1], 'Touch_InitTouchAll @0xc5b18');
  await waitFor(() => host().quickSaveOpen() === null, 'the popup runs out', 10000);
  assert.equal(hud().quit, 0, 'NormalSave_Free @0xc5980');
  assert.equal(hud().UI_GetComponentActivated(0x10), 0, 'comp 16 off (@0xc5998-@0xc599c)');
  await settle(2500);
  assert.equal(opens(), 1, 'exactly one QuickSave');
  assert.equal(saveCount(), count0 + 1);
});

test('shell 저장 under the op36 save lock: mode 0 counts the save, shows 0x15 and writes nothing; one touch closes it', async () => {
  const s = boot().session;
  s.game.menuByte4 = 1; // op36(1): `movne r1,#1` @0x8b7e4, `strb` gd+0x187b @0x8b7f4 (e.g. scene 156 F0)
  await waitFor(() => hud()?.state === 3 && host().quickSaveOpen() === null, 'room idle', 5000);
  const count0 = saveCount();
  const before = new Map(store);
  trail.length = 0;
  await env.click('저장');
  await waitFor(() => host().quickSaveOpen() !== null, 'QuickSave open', 5000);
  const open = host().quickSaveOpen();
  assert.deepEqual([open.mode, open.state, open.msgId], [0, 0, 21], 'Init @0xc60f4 -> @0xc61e8');
  assert.equal(saveCount(), count0 + 1, 'the counter arm runs before the lock gate');
  await settle(300);
  assert.equal(host().quickSaveOpen()?.wrote ?? false, false);
  assert.deepEqual(changedKeys(before), [], 'no record written');
  assert.ok(trail.length > 1 && trail.slice(1).every((v) => /^0:state0:.*:msg21$/.test(v)), JSON.stringify(trail.slice(0, 4)));
  // QuickQuit's cannot-save arm (@0xc59cc-@0xc5a34) has no state gate: one touch release closes the popup
  await tapAt(200, 120);
  assert.equal(host().quickSaveOpen(), null);
  await waitFor(() => hud()?.state === 3, 'room idle again', 5000);
});

test('a locked room: every real ring hold opens exactly one refused QuickSave (0x15, counted, nothing written); its lift is swallowed', async () => {
  const s = boot().session;
  s.game.menuByte4 = 1; // op36(1): `movne r1,#1` @0x8b7e4, `strb` gd+0x187b @0x8b7f4 (e.g. scene 156 F0)
  for (let hold = 1; hold <= 2; hold += 1) {
    await waitFor(() => hud()?.state === 3 && host().quickSaveOpen() === null && hud().quit === 0, `room idle (hold ${hold})`, 5000);
    const count0 = saveCount();
    const before = new Map(store);
    trail.length = 0;
    const { x, y } = ringCentre();
    canvas.firePointer('pointerdown', x, y); // GameFrame::Touch_Proc @0x94dcc: the held finger charges [+0x96] past 0x18, the ring fills
    await waitFor(() => host().quickSaveOpen() !== null, 'the ring opens the QuickSave frame', 10000);
    const open = host().quickSaveOpen();
    assert.deepEqual([open.mode, open.state, open.msgId], [0, 0, 21], 'Init: [+0x80] stays 0, getString(0x15) (@0xc60f4 -> @0xc61e8)');
    assert.equal(saveCount(), count0 + 1, 'the counter arm (@0xc6190-@0xc61d0) runs before the lock gate');
    canvas.firePointer('pointerup', x, y);
    await settle(60);
    assert.equal(canvas.dataset.rop4Tap, `${x},${y}:quicksave-swallow`, 'swallowed before the cannot-save arm could quit');
    assert.equal(host().quickSaveOpen()?.state, 0);
    assert.equal(s.wait, null, 'no room dispatch');
    await waitFor(() => host().quickSaveOpen() === null, 'the refused popup runs out', 10000);
    await settle(2500);
    assert.equal(opens(), 1, `exactly one refused popup for hold ${hold}`);
    assert.equal(saveCount(), count0 + 1);
    assert.deepEqual(changedKeys(before), [], 'no record written');
    assert.ok(trail.slice(1).every((v) => /^0:state0:.*:msg21$/.test(v)), JSON.stringify(trail.slice(0, 4)));
  }
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-select-fallback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-select-fallback", async () => {
/** Pack-4 choice box input on the live app host (startRoP4 on the DOM stub; P4-C12, P4-C13).
 *
 *  The original builds the box inside the script op (EventMgr::SetSelect @0x874e4): state 0, the opening animation (`str sl(0),[r3,#0x1c]`
 *  @0x87710 for ops 0x6a / 0x6b), and the cursor at -1 (`mvn r1,#0; bl Menu::SetCurSel` @0x87748-@0x8774c). A touch release answers only
 *  in state 1 and only the highlighted bar (EventMgr::onReleasedComponent: `cmp r7,#1` @0x865a4, `cmp r5,r0,asr #16; beq @0x8670c`
 *  @0x865b4-@0x865b8); a release on another bar highlights it (SE 0x66a, SetCurSel, @0x865bc-@0x865f8) and the box stays. Keys:
 *  EventMgr::KeyPressed @0x847c8 feeds only the QTE; the KeyReleased select arm (@0x862e0-@0x863b0) takes an OK key (GameFrame::IsOkKey
 *  @0x93dcc: 0x10 / 0x1000) in state 1 with a bar highlighted and tail-calls SetSelectOkKey @0x85990 (state 2 `str r1(2),[r2,#0x1c]`
 *  @0x859bc; switch (base << 2) + cursor := 1, @0x859e8-@0x85a0c); no key moves the cursor. The page runs that box on its event frame;
 *  before the frame is up nothing may answer the choice.
 *
 *  The choice is a crafted op107 [timer 0 (untimed), stimMode 0, question 1, options 2 / 3, group base 8] (the SetSelect operand order of
 *  GetFuncByteToken @0x874a4): answering bar k latches switch (8 << 2) + k.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */


const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const boot = () => env.boot();
const host = () => env.host();

const SELECT = '6b000001020308';
const GROUP = 8;
const STRINGS = {
  count: 4,
  entries: [{ id: 1, text: 'Q', hex: '51' }, { id: 2, text: 'A', hex: '41' }, { id: 3, text: 'B', hex: '42' }, { id: 4, text: 'L', hex: '4c' }],
};
const craft = (id, hex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 1, chunks: [{ id: 0, hex }] }, conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: STRINGS,
});
/** A crafted room whose entry chunk runs at once, from the frame a fresh room entry has (nothing queued, no park). No publish edge:
 *  the event frame is not asked for. */
function park(id, hex) {
  const s = boot().session;
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  s.mapsById.set(id, craft(id, hex));
  s.loadMap(id);
}
/** The frame-clock waits between two ops belong to the pump: tick them until the player wait `wait`. */
function runTo(wait) {
  const s = boot().session;
  for (let i = 0; i < 200 && s.wait !== wait; i += 1) {
    if (s.wait !== null && s.wait !== 'yield' && s.wait !== 'delay') break;
    s.tick();
  }
  boot().syncSceneFromVm();
  assert.equal(s.wait, wait);
}
const results = (mark) => boot().session.effects.slice(mark).filter((e) => e?.type === 'selectResult').map((e) => [e.index, e.switchIndex]);
const box = () => host().surfaces().select;
const centre = (r) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
/** One finger: press, one native frame (GameImpl::update reads the latch), release, one frame. */
async function tap(x, y) {
  canvas.firePointer('pointerdown', x, y);
  host().surfaceTick(1);
  await settle(20);
  canvas.firePointer('pointerup', x, y);
  host().surfaceTick(1);
  await settle(20);
}
/** A key event through the document listeners in registration order (the pack-4 capture lane first, as the browser's capture phase);
 *  stopPropagation ends the walk. */
function key(type, k, code = k) {
  const ev = {
    type, key: k, code, repeat: false, target: null, stopped: false, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
  for (const fn of [...(env.docListeners.get(type) ?? [])]) {
    if (ev.stopped) break;
    fn(ev);
  }
  return ev;
}
async function opened() {
  await waitFor(() => { host().surfaceTick(1); return box()?.state === 1; }, 'the box opened (state 0 -> 1 by its own animation)', 5000);
  return box();
}
/** The script ran out: the event frame closed and the resume tail published the crafted room (rop4EventResume closes the frame before
 *  its paint; its publish edge comes later and must not land on the next scenario's park). */
async function ended(scene) {
  await waitFor(() => canvas.dataset.rop4Event === undefined && canvas.dataset.rop4Scene === String(scene), 'the script ended and its tail published', 5000);
}
async function released(mark) {
  await waitFor(() => { host().surfaceTick(1); return boot().session.wait !== 'select'; }, 'the closing animation released the script', 5000);
  return results(mark);
}
/** A point inside row 0 of the old page-side band model (resolveRoP4SelectSlot, DrawSelect @0x85f54 pitch 31): the place the removed
 *  blind tap used to answer. */
function bandPoint(row) {
  for (let y = 8; y < 240; y += 2) if (resolveRoP4SelectSlot(0x6b, 200, y, 400, 240) === row) return { x: 200, y };
  return null;
}

test('Continue lands at room idle with no event frame up', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && boot()?.session, 'room idle', 20000);
  assert.equal(canvas.dataset.rop4Event, undefined);
  assert.equal(host().surfaces().select, null);
});

test('a choice published while the line before it is still mounting gets its box once that mount settles (the dropped sync is replayed)', async () => {
  park(146, `49ff04${SELECT}`); // op73 (255, 4): SetTextBox(4) parks the line; op107 follows in the same chunk
  assert.equal(boot().session.wait, 'dialogue');
  host().syncSurfaces(); // the line's publish edge: rop4EventSync starts its mount and awaits the preparation
  // the line is answered while that mount is in flight (the legacy lane's tap): the script runs on into the choice
  boot().session.advanceDialogue();
  runTo('select');
  host().syncSurfaces(); // the choice's publish edge, while rop4EventSync is still busy with the line
  await waitFor(() => canvas.dataset.rop4Event === 'select:107', 'the choice box mounted after the stale line mount settled', 5000);
  const b = box();
  assert.equal(b.op, 0x6b);
  assert.equal(b.max, 2, 'op107 has two bars');
  assert.equal(b.cur, -1, 'SetSelect leaves the cursor at -1 (@0x87748-@0x8774c)');
});

test('on the open box a tap only highlights its bar; a second tap on the same bar answers it (onReleasedComponent @0x865b4-@0x865b8)', async () => {
  const mark = boot().session.effects.length;
  const b = await opened();
  assert.equal(b.cur, -1, 'nothing highlighted when the box opens');
  const p = centre(b.bars[0]);
  await tap(p.x, p.y);
  assert.deepEqual([box().state, box().cur], [1, 0], 'the first release highlights bar 0 (SetCurSel @0x865dc); the box stays open');
  assert.equal(boot().session.wait, 'select');
  assert.deepEqual(results(mark), [], 'nothing answered yet');
  await tap(p.x, p.y);
  assert.deepEqual(await released(mark), [[0, GROUP << 2]], 'the second release answers bar 0: switch (8 << 2) + 0 (SetSelectOkKey @0x859f0-@0x85a0c)');
  await ended(146);
});

test('a tap on a bar before the box is up never answers: the choice stays parked and the tap mounts the box (the ignored state-0 release)', async () => {
  park(147, SELECT);
  assert.equal(boot().session.wait, 'select');
  assert.equal(canvas.dataset.rop4Event, undefined, 'no publish edge: no event frame');
  const id = boot().session.select.id;
  const mark = boot().session.effects.length;
  const p = bandPoint(0);
  assert.ok(p, 'a point inside row 0 of the band model');
  await tap(p.x, p.y);
  assert.equal(boot().session.wait, 'select', 'the choice still waits');
  assert.equal(boot().session.select.id, id, 'the same box');
  assert.deepEqual(results(mark), [], 'no switch was written');
  assert.equal(canvas.dataset.rop4Tap, `${p.x},${p.y}:select-unmounted`);
  assert.equal(canvas.dataset.rop4TapDispatch, 'parked:select');
  await waitFor(() => canvas.dataset.rop4Event === 'select:107', 'the refused tap mounted the box', 5000);
  assert.equal(box().cur, -1, 'the box comes up with nothing highlighted');
});

test('on the open box the OK key answers on its RELEASE, and only a highlighted bar; the arrows move nothing (KeyReleased @0x86374-@0x863b0)', async () => {
  const mark = boot().session.effects.length;
  const b = await opened(); // the box the refused tap mounted
  key('keydown', 'Enter');
  key('keyup', 'Enter');
  host().surfaceTick(1);
  assert.deepEqual([box().state, box().cur], [1, -1], 'an OK release with nothing highlighted is ignored (GetCurSel == -1, @0x86398-@0x863a4)');
  key('keydown', 'ArrowDown');
  key('keyup', 'ArrowDown');
  host().surfaceTick(1);
  assert.equal(box().cur, -1, 'no key moves the cursor');
  assert.equal(canvas.dataset.rop4SelectCursor, undefined, 'no page-side cursor');
  const p = centre(b.bars[1]);
  await tap(p.x, p.y);
  assert.deepEqual([box().state, box().cur], [1, 1], 'a touch highlights bar 1');
  key('keydown', 'Enter');
  host().surfaceTick(1);
  assert.deepEqual([box().state, box().cur], [1, 1], 'the press does nothing (KeyPressed @0x847c8 feeds only the QTE)');
  assert.deepEqual(results(mark), []);
  key('keyup', 'Enter');
  assert.equal(box().state, 2, 'the release runs SetSelectOkKey: state 2 (`str r1(2),[r2,#0x1c]` @0x859bc)');
  assert.deepEqual(await released(mark), [[1, (GROUP << 2) + 1]], 'bar 1: switch (8 << 2) + 1');
  await ended(147);
});

test('keys before the box is up never answer: the arrows do nothing, the OK press is ignored, the OK release mounts the box', async () => {
  park(148, SELECT);
  assert.equal(boot().session.wait, 'select');
  assert.equal(canvas.dataset.rop4Event, undefined, 'no publish edge: no event frame');
  const id = boot().session.select.id;
  const mark = boot().session.effects.length;
  key('keydown', 'ArrowDown');
  key('keyup', 'ArrowDown');
  assert.equal(canvas.dataset.rop4SelectCursor, undefined, 'no page-side cursor (the old arrow navigation is gone)');
  const down = key('keydown', 'Enter');
  await settle(30);
  assert.equal(down.defaultPrevented, true, 'the page keeps the key');
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'key:Enter:mask0x10:select:press-ignored');
  assert.equal(boot().session.wait, 'select');
  assert.equal(boot().session.select.id, id);
  assert.deepEqual(results(mark), [], 'the press answers nothing (KeyPressed @0x847c8 has no select arm)');
  const up = key('keyup', 'Enter');
  assert.equal(up.defaultPrevented, true);
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:Enter:mask0x10:select:ok-ignored');
  assert.deepEqual(results(mark), [], 'the release finds no open box with a highlighted bar');
  await waitFor(() => canvas.dataset.rop4Event === 'select:107', 'the OK release mounted the box', 5000);
  assert.equal(box().cur, -1);
  // the room goes back to idle: highlight, then answer, by touch
  const b = await opened();
  const p = centre(b.bars[0]);
  await tap(p.x, p.y);
  await tap(p.x, p.y);
  assert.deepEqual(await released(mark), [[0, GROUP << 2]]);
  await ended(148);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
