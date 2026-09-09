/** User-approved Pack-4 local replies; native no-reply fixtures remain separate. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  ROP4_OFFLINE_POLICY, ROP4_NETWORK_NATIVE, ROP4_OFFLINE_ANSWERS,
  answerRoP4Request, createRoP4OfflineService,
} from '../src/ui/rop4/offline-service.js';
import { createFrontEnd } from '../src/ui/rop4/frontend.js';
import { createRoP4Device } from '../src/ui/rop4/device.js';
import { createCollectServices } from '../src/ui/rop4/collect-device.js';
import { loadRoP4Cash, loadRoP4CashHave, saveRoP4Cash } from '../src/game/rop4/save4.js';
import { set2Bit4 } from '../src/game/rop4/common4.js';
import { FRAME } from '../src/ui/rop4/framehost.js';
import { createRoP4Network } from '../src/ui/rop4/network.js';
import { createPageHooks, ROP4_CONTACT_LINKS, ROP4_MINI_RECORD_KEY } from '../src/ui/rop4/page-hooks.js';
import { bootHost } from './helpers/rop4-host-stub.js';
import { NO_RECORD } from '../src/game/rop4/minigame4/synchro.js';

const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', import.meta.url), 'utf8'));
const memoryStorage = () => {
  const entries = new Map();
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: key => entries.delete(key),
    entries,
  };
};
const fetchJson = async path => JSON.parse(fs.readFileSync(new URL(`../public/${path}`, import.meta.url), 'utf8'));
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
