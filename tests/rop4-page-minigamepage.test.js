/** MiniGamePage frame26/scene23, derived from guest routines 0xb2c2c..0xb3ffc.
 * Real frame, assets, Synchro engine, network facade and local offline service.
 * Terminal Mem fixtures exercise native result/save arms; they are not full player runs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createFrontEnd } from '../src/ui/rop4/frontend.js';
import { createRoP4Device } from '../src/ui/rop4/device.js';
import { createCollectServices } from '../src/ui/rop4/collect-device.js';
import { createRoP4OfflineService } from '../src/ui/rop4/offline-service.js';
import { MiniGamePage } from '../src/ui/rop4/frames/minigamepage.js';
import { FRAME } from '../src/ui/rop4/framehost.js';
import { ROP4_MINI_RECORD_KEY, ROP4_MINI_RECORD_FORMAT } from '../src/ui/rop4/page-hooks.js';
import { NO_RECORD } from '../src/game/rop4/minigame4/synchro.js';

const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', import.meta.url), 'utf8'));
const fetchJson = async path => JSON.parse(fs.readFileSync(new URL(`../public/${path}`, import.meta.url), 'utf8'));
const storageOf = () => {
  const entries = new Map();
  return {
    entries,
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: key => entries.delete(key),
  };
};

async function runtime(t, { storage = storageOf(), deferred = false } = {}) {
  const replies = [];
  const offline = createRoP4OfflineService({ storage, ...(deferred ? { defer: fn => replies.push(fn) } : {}) });
  const device = createRoP4Device({ storage, content, encode: text => Uint8Array.from(Buffer.from(text, 'utf8')) });
  const services = createCollectServices({ device, content, storage: () => storage });
  Object.assign(services, { storage, offlineService: offline });
  const time = { value: 1000 };
  const fe = await createFrontEnd({ fetchJson, services, now: () => time.value });
  t.after(() => fe.start(FRAME.MENU));
  return { fe, storage, offline, device, services, time, replies };
}

function tick(env, count = 1) {
  let ops;
  // one native frame per applied FPS period (fresh trunc(1000/30) = 33 ms): frame counts stay native, the fake wall clock follows the period
  for (let i = 0; i < count; i += 1) { env.time.value += env.fe.periodMs; ops = env.fe.tick(); }
  return ops;
}

function settleFrame(env, id, max = 120) {
  for (let i = 0; i < max && (env.fe.frame?.id !== id || env.fe.host.cVar.op !== 0); i += 1) tick(env);
  assert.equal(env.fe.frame?.id, id, `native frame ${id} owns the surface`);
}

function tapAt(env, x, y) {
  env.fe.pointer('press', x, y); tick(env);
  env.fe.pointer('release', x, y); tick(env);
}

function tap(env, comp) {
  const p = env.fe.rectCenter(comp);
  tapAt(env, p.x, p.y);
}

async function openPage(env, { slide = 0, waitSession = true } = {}) {
  env.fe.host.options[10] = slide;
  env.fe.start(FRAME.GAME_START);
  env.fe.host.changeFrame(2, FRAME.MINIGAME_PAGE);
  settleFrame(env, FRAME.MINIGAME_PAGE);
  const page = env.fe.frame;
  assert.ok(page instanceof MiniGamePage);
  if (waitSession) {
    await page.sessionReady;
    assert.equal(page.launchError, undefined);
    assert.ok(page.session, 'the real shared hook prepared family5');
  }
  return page;
}

function bodyOps(env) {
  env.fe.host.gfx.reset();
  env.fe.frame.postRender(env.fe.host.gfx);
  return env.fe.host.gfx.ops;
}

const ascii = op => Buffer.from(op.hex, 'hex').toString('ascii').replace(/\0+$/, '');
const texts = ops => ops.filter(op => op.op === 'text');
const nativeRequests = env => [...env.fe.takeRequests(), ...env.fe.host.takeRequests()]
  .filter(r => r[0].startsWith('Network_') || r[0] === 'ChangeFrame');

function finishLoss(env, page, round = 0) {
  // SynchroProcess loss arm @0xb0270..0xb038c: frame20 -> 21, round+1, sentinel time.
  const m = page.session.mg.m;
  m.w8(0x48, 4); m.w8(0x49, round); m.w8(0x4b, 20);
  tick(env);
  assert.equal(m.u8(0x350), 1);
  assert.equal(page.session.mg.popup.msg.id, 0x57);
}

function acknowledgeEngine(env, page) {
  // BigPopup mode1 inclusive hit region (cx-18,cy+30,48,32), @0x4aae4.
  tapAt(env, 206, 166);
  assert.equal(page.state, 0, 'MiniGame_SelectPop @0xb096c calls page SetMiniGameState(0)');
  assert.equal(page.session.mg.m.u8(0x350), 0);
}

function confirmRanking(env, page) {
  tap(env, 8);
  assert.equal(page.popupStateValue, 0);
  assert.equal(page.popup.msg.id, 0xf1);
  // Native yes region (cx-51,cy+33,48,32); the page keeps BigPopup's touch path.
  tapAt(env, 173, 163);
  assert.equal(page.connectFlag, true);
  return page.rankRequest;
}

test('native Init scene23, control IDs, action12 and fresh SDKString positions/encoding', async t => {
  const env = await runtime(t);
  const page = await openPage(env);
  assert.equal(page.UI_GetSceneIndex(), 23);
  assert.equal(env.fe.host.cGVar.minigamePage, page);
  assert.equal(page.state, 0);
  assert.equal(page.UI_GetComponentAction(1), 12);
  assert.deepEqual([1, 2, 3, 4, 5, 7, 8, 9].map(i => [i, page.UI_GetComponentActivated(i)]),
    [1, 2, 3, 4, 5, 7, 8, 9].map(i => [i, 1]));
  assert.equal(page.UI_GetComponentSingle(6), 1, 'stamp is a manually drawn single component');
  assert.equal(page.UI_GetComponentActivated(6), 0);
  assert.equal(page.UI_GetComponentSingle(10), 0);
  const ops = bodyOps(env);
  assert.deepEqual(texts(ops).map(op => [op.id, op.x, op.y, op.w]),
    [[0x51, 130, 70, 160], [0x52, 130, 85, 160], [0x53, 201, 70, 160], [0x53, 201, 85, 160]]);
  for (const op of texts(ops)) {
    const str = env.fe.host.strings.get(op.id);
    assert.equal(op.enc, str.enc);
    assert.equal(op.hex, str.hex, 'retain original SDKString bytes');
    assert.deepEqual(op.args, [0, 0, str.n, 1, 0x260b00, 0x645a4e, 1, 0, 0]);
  }
  assert.deepEqual(env.fe.host.pages.readMiniGameRecord(),
    { played: false, lastRound: 1, bestRound: 1, lastTimeMs: null, bestTimeMs: null });
  assert.equal(env.storage.getItem(ROP4_MINI_RECORD_KEY), null, 'opening a fresh page does not save or create a record');
  assert.deepEqual(env.offline.records.read('mini'), []);
  const drawn = tick(env);
  assert.equal(drawn[0].op, 'fill');
  assert.deepEqual([drawn[0].x, drawn[0].y, drawn[0].w, drawn[0].h, drawn[0].rgb], [0, 0, 400, 240, 0]);
  assert.ok(drawn.findIndex(op => op.id === 0x51) > drawn.findIndex(op => op.op === 'region'), 'page text follows native UICore artwork');
});

test('panel13 gates body and activates native controls on its real sprite-end callback', async t => {
  const env = await runtime(t);
  const page = await openPage(env, { slide: 1 });
  assert.equal(page.UI_GetComponentAction(1), 13);
  assert.deepEqual(bodyOps(env), []);
  for (const i of [3, 4, 5, 7, 8, 9]) assert.equal(page.UI_GetComponentActivated(i), 0);
  const backActions = [];
  const setAction = page.UI_SetComponentAction.bind(page);
  page.UI_SetComponentAction = (...args) => {
    if (args[0] === 3) backActions.push(args[1]);
    return setAction(...args);
  };
  let openingTicks = 0;
  while (page.UI_GetComponentAction(1) === 13 && openingTicks < 80) { tick(env); openingTicks += 1; }
  assert.ok(openingTicks > 0 && openingTicks < 80);
  assert.equal(page.UI_GetComponentAction(1), 12);
  for (const i of [3, 4, 5, 7, 8, 9]) assert.equal(page.UI_GetComponentActivated(i), 1);
  assert.deepEqual(backActions, [1, 0], 'panel13 gives back action1, then the same draw completes that one-frame action');
  assert.equal(page.UI_GetComponentAction(3), 0, 'back action1 returns to idle through sprite-end');
});

test('round14 fails, round15 formats time, and stamp precedes numbers by native last-record comparison', async t => {
  const env = await runtime(t);
  const page = await openPage(env);
  tap(env, 7);
  finishLoss(env, page, 13);
  acknowledgeEngine(env, page);
  let ops = bodyOps(env);
  assert.deepEqual(texts(ops).map(op => op.id === null ? ascii(op) : op.id), [0x51, 0x52, '14 STAGE', '14 STAGE', 0x54, 0x54]);
  assert.deepEqual(texts(ops).slice(2).map(op => [op.x, op.y]), [[201, 70], [201, 85], [266, 70], [266, 85]]);
  const stamp = ops.findIndex(op => op.op === 'region' && ['df1898_0', 'df1941_0'].includes(op.rec));
  assert.ok(stamp > 1 && stamp < ops.findIndex(op => op.id === null), '0xb3bd0 stamp follows labels and precedes numerical rows');
  tap(env, 7);
  const m = page.session.mg.m;
  m.w8(0x48, 3); m.w8(0x49, 15); m.w8(0x4b, 20); m.w64(0xd8, 3723456);
  tick(env);
  assert.equal(page.session.mg.popup.msg.id, 0x55);
  acknowledgeEngine(env, page);
  ops = bodyOps(env);
  assert.deepEqual(texts(ops).map(op => op.id === null ? ascii(op) : op.id),
    [0x51, 0x52, '15 STAGE', '15 STAGE', '01:02:03', '01:02:03']);
  assert.equal(page.getTimeBuf(360000000), '100:00:00', 'UM_ITOA width2 is a minimum, not truncation');
  assert.equal(page.getTimeBuf(999), '00:00:00', 'native milliseconds are truncated');
});

test('family5 page-mode input/process/render and native terminal save persist without mission/story effects', async t => {
  const env = await runtime(t);
  const page = await openPage(env);
  const missionBefore = env.fe.host.game.getMissionSwitch(11);
  const session = page.session;
  assert.equal(session.mg.idx, 5);
  assert.equal(session.mg.env.inGame, 0);
  assert.equal(session.mg.env.touch, env.fe.host.cVar);
  assert.equal(session.mg.env.gameData, env.fe.host.pages.miniGameData());
  const m = session.mg.m;
  const menuCounter = m.u8(0x4b);
  tick(env, 4);
  assert.equal(m.u8(0x4b), menuCounter, 'menu does not advance gameplay');
  tap(env, 7);
  assert.equal(page.state, 2);
  assert.equal(m.u8(0x6b), 3);
  assert.equal(m.u8(0x49), 0);
  assert.equal(m.u8(0xb8), 5);
  assert.equal(m.s64(0xd8), 0n);
  const counter = m.u8(0x4b);
  tick(env);
  assert.equal(m.u8(0x4b), counter + 1, 'one native process per outer update');
  const gameplayOps = tick(env);
  const secondClear = gameplayOps.findIndex((op, i) => i > 0 && op.op === 'fill' && op.w === 400 && op.h === 240);
  assert.ok(secondClear > gameplayOps.findIndex(op => op.op === 'region'), 'native postRender clears UICore art before the engine');
  assert.ok(gameplayOps.slice(secondClear + 1).some(op => op.rec === 'df2165_0'), 'actual family5 images render through outer assets');
  assert.doesNotThrow(() => env.fe.paint(new Uint8ClampedArray(400 * 240 * 4)));
  // Native input state: digit1 press is inside (cx-50,cx-3] x (cy-32,cy+13].
  m.w8(0x48, 2); m.w8(0xd, 0); m.w8(0x6a, 1);
  const wanted = m.u8(0x4c);
  m.w8(0x4c, 1);
  tapAt(env, 174, 115);
  assert.equal(m.u8(0x6c), 1);
  assert.equal(m.u8(0x6d), 1);
  assert.equal(m.s32(0x8c), 1);
  m.w8(0x4c, wanted);
  finishLoss(env, page, 6);
  assert.deepEqual(env.fe.host.pages.readMiniGameRecord(),
    { played: true, lastRound: 7, bestRound: 7, lastTimeMs: null, bestTimeMs: null });
  assert.deepEqual(env.offline.records.read('mini'), [{ round: 7 }]);
  const saved = JSON.parse(env.storage.getItem(ROP4_MINI_RECORD_KEY));
  assert.equal(saved.format, ROP4_MINI_RECORD_FORMAT);
  assert.equal(saved.record.length, 31);
  assert.deepEqual(saved.record.slice(13, 15), [7, 7]);
  assert.equal(env.storage.getItem('roomofprey4.save.cash'), null);
  acknowledgeEngine(env, page);
  tap(env, 7);
  assert.equal(m.u8(0x49), 0, 'repeat Start invokes full SynchroInitialize, not only NewGame');
  assert.equal(m.u8(0x6b), 3);
  assert.equal(m.s64(0xd8), 0n);
  assert.equal(session.takeVerdict(), null, 'page mode never dispatches a story verdict');
  assert.equal(env.fe.host.game.getMissionSwitch(11), missionBefore, 'mission11 remains owned by GameStart');
  assert.ok(!env.fe.takeRequests().some(r => /FinishMiniGame|SetMissionSwitch/.test(r[0])));
  const reloaded = await runtime(t, { storage: env.storage });
  const reloadPage = await openPage(reloaded);
  assert.deepEqual(reloaded.fe.host.pages.readMiniGameRecord(), page.readRecord());
  assert.equal(reloadPage.previousRound, 7, 'Init reloads last record as its stamp baseline');
  assert.deepEqual(reloaded.offline.records.read('mini'), [{ round: 7 }]);
});

test('full15 result and slower retry retain native best time and real local scores', async t => {
  const env = await runtime(t);
  const page = await openPage(env);
  tap(env, 7); finishLoss(env, page); acknowledgeEngine(env, page);
  for (const [elapsed, popup] of [[123456, 0x55], [234567, 0x56], [120000, 0x55]]) {
    tap(env, 7);
    const m = page.session.mg.m;
    m.w8(0x48, 3); m.w8(0x49, 15); m.w8(0x4b, 20); m.w64(0xd8, elapsed);
    tick(env);
    assert.equal(page.session.mg.popup.msg.id, popup);
    assert.equal(page.readRecord().lastTimeMs, elapsed);
    assert.equal(page.readRecord().bestTimeMs, Math.min(123456, elapsed));
    acknowledgeEngine(env, page);
  }
  assert.deepEqual(env.offline.records.read('mini'),
    [{ round: 1 }, { round: 15, timeMs: 123456 }, { round: 15, timeMs: 234567 }, { round: 15, timeMs: 120000 }]);
  const reloaded = await runtime(t, { storage: env.storage });
  await openPage(reloaded);
  assert.deepEqual(reloaded.fe.host.pages.readMiniGameRecord(), page.readRecord());
});

test('native ranking popup real yes/no/drag paths, dim/text/loading order and no grants on cancellation', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  tap(env, 8);
  assert.equal(page.popupFlag, true);
  assert.equal(page.popup.mode, 0);
  let ops = bodyOps(env);
  const dim = ops.findIndex(op => op.op === 'fillA');
  assert.deepEqual([ops[dim].x, ops[dim].y, ops[dim].w, ops[dim].h, ops[dim].argb], [0, 0, 400, 240, 0x96000000]);
  assert.ok(dim > ops.findIndex(op => op.id === 0x53));
  assert.deepEqual(texts(ops).filter(op => [0xf1, 0x1f, 0x20].includes(op.id)).map(op => [op.id, op.x, op.y, op.w]),
    [[0xf1, 200, 90, 200], [0x1f, 173, 163, 48], [0x20, 236, 163, 48]]);
  env.fe.pointer('press', 173, 163); tick(env);
  assert.equal(page.popup.motion, 2);
  env.fe.pointer('drag', 0, 0); env.fe.pointer('drag', 0, 0); tick(env);
  assert.equal(page.popup.motion, 1);
  env.fe.pointer('release', 173, 163); tick(env);
  assert.equal(page.connectFlag, false, 'drag off cancels an armed yes');
  tapAt(env, 236, 163);
  assert.equal(page.popupFlag, false);
  assert.equal(page.popup.res, null);
  assert.equal(env.replies.length, 0);
  assert.deepEqual(env.offline.records.read('mini'), []);
  assert.equal(env.storage.getItem(ROP4_MINI_RECORD_KEY), null);
  const pending = confirmRanking(env, page);
  assert.ok(pending instanceof Promise);
  assert.equal(page.popup.mode, 2);
  assert.equal(page.popup.msg, null);
  assert.equal(page.UI_GetComponentSingle(10), 1);
  assert.equal(page.UI_GetComponentAction(10), 0);
  ops = bodyOps(env);
  assert.ok(ops.at(-1).rec === 'df1942_0' || ops.at(-1).rec === 'df1898_0', 'native loading is drawn after the connecting popup');
  env.replies.shift()(); await pending;
});

test('fresh ranking keeps empty local board and deferred native feed pushes Community23 then returns26', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  const hostNetwork = env.fe.host.network;
  env.fe.takeRequests();
  const pending = confirmRanking(env, page);
  assert.equal(page.network, hostNetwork, 'all ranking consumers use the shared facade and native record normalization');
  assert.deepEqual(nativeRequests(env), [['Network_setMiniData', 1, NO_RECORD], ['Network_Connect', 1]]);
  assert.equal(env.fe.frame, page);
  assert.equal(env.fe.host.cVar.c8, 26);
  assert.deepEqual(env.offline.records.read('mini'), [], 'native defaults never become fabricated scores');
  await Promise.resolve();
  assert.equal(page.connectFlag, true, 'request does not answer synchronously or in a microtask');
  env.replies.shift()(); await pending;
  assert.equal(page.connectFlag, false);
  assert.equal(page.popupFlag, false);
  assert.deepEqual(env.fe.host.localRanks.mini, []);
  assert.deepEqual(nativeRequests(env), [['Network_MiniRank_onReceiveData', 0x53, []], ['ChangeFrame', 2, 23]]);
  settleFrame(env, FRAME.COMMUNITY);
  assert.equal(env.fe.frame.state, 2);
  assert.equal(env.fe.frame.prev, page);
  tap(env, 3);
  assert.deepEqual(nativeRequests(env).filter(r => r[0] === 'ChangeFrame'), [['ChangeFrame', 3, 26]]);
  settleFrame(env, FRAME.MINIGAME_PAGE);
  assert.equal(env.fe.frame, page);
  assert.equal(env.fe.host.cVar.c8, -1);
  assert.equal(page.prev.id, FRAME.GAME_START);
});

test('played loss upload logs native sentinel but local board retains only the actual round', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  tap(env, 7); finishLoss(env, page, 8); acknowledgeEngine(env, page);
  env.fe.takeRequests();
  const pending = confirmRanking(env, page);
  assert.deepEqual(nativeRequests(env), [['Network_setMiniData', 9, NO_RECORD], ['Network_Connect', 1]]);
  assert.deepEqual(env.offline.records.read('mini'), [{ round: 9 }]);
  env.replies.shift()(); await pending;
  assert.deepEqual(env.fe.host.localRanks.mini, [{ round: 9 }]);
  assert.deepEqual(env.offline.records.read('mini'), [{ round: 9 }], 'submitting the same result invents no second competitor');
});

test('completed time upload retains native signed low32 setter and the actual64-bit local record', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  tap(env, 7); finishLoss(env, page); acknowledgeEngine(env, page);
  tap(env, 7);
  const elapsed = 2147484658;
  const m = page.session.mg.m;
  m.w8(0x48, 3); m.w8(0x49, 15); m.w8(0x4b, 20); m.w64(0xd8, elapsed);
  tick(env); acknowledgeEngine(env, page);
  env.fe.takeRequests();
  const pending = confirmRanking(env, page);
  // Native @0xb32d0 loads LOW32, Network_setMiniData @0xb4ab4 stores that word.
  assert.deepEqual(nativeRequests(env), [['Network_setMiniData', 15, -2147482638], ['Network_Connect', 1]]);
  assert.deepEqual(env.offline.records.read('mini'), [{ round: 1 }, { round: 15, timeMs: elapsed }]);
  env.replies.shift()(); await pending;
  assert.deepEqual(env.fe.host.localRanks.mini, [{ round: 1 }, { round: 15, timeMs: elapsed }]);
});

test('deferred reply after destruction cannot resurrect Community or change the returned parent', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  const pending = confirmRanking(env, page);
  env.fe.start(FRAME.MENU);
  env.fe.takeRequests();
  assert.equal(page.destroyed, true);
  env.replies.shift()(); await pending;
  assert.equal(env.fe.host.cVar.op, 0);
  assert.equal(env.fe.frame.id, FRAME.MENU);
  assert.equal(env.fe.host.localRanks, undefined);
  assert.deepEqual(nativeRequests(env), []);
});

test('timeout is strictly greater than30000ms; failure ack/retry and superseded reply stay on native paths', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  const pending = confirmRanking(env, page);
  const started = page.network.pending.started;
  env.time.value = started + 30000; env.fe.tick();
  assert.equal(page.connectFlag, true);
  env.time.value = started + 30001; env.fe.tick();
  assert.equal(page.connectFlag, false);
  assert.equal(page.popupFlag, true);
  assert.equal(page.popupStateValue, 1);
  assert.equal(page.popup.msg.id, 0xf0);
  assert.equal(page.popup.mode, 1);
  assert.equal(page.network.pending, null);
  assert.ok(nativeRequests(env).some(r => r[0] === 'Network_Error' && r[1] === 1));
  // The real service resolves the old promise, but generation/pending guard suppresses its feed.
  env.replies.shift()(); await pending;
  assert.equal(env.fe.host.cVar.op, 0);
  assert.equal(env.fe.host.localRanks, undefined);
  tapAt(env, 206, 166);
  assert.equal(page.popupFlag, false);
  assert.equal(env.fe.host.cVar.c8, -1);
  const retry = confirmRanking(env, page);
  assert.equal(env.replies.length, 1);
  env.replies.shift()(); await retry;
  assert.equal(page.popupFlag, false);
  settleFrame(env, FRAME.COMMUNITY);
});

test('pause enters native rank failure; wrong feed header never enters Community', async t => {
  const env = await runtime(t, { deferred: true });
  const page = await openPage(env);
  const pending = confirmRanking(env, page);
  page.pause();
  assert.equal(page.connectFlag, false);
  assert.equal(page.popup.msg.id, 0xf0);
  env.replies.shift()(); await pending;
  assert.equal(env.fe.host.cVar.op, 0);
  tapAt(env, 206, 166);
  page.network.rankFeed('mini', [{ round: 3 }], page, 0x52);
  assert.equal(page.popupStateValue, 1);
  assert.equal(page.popupFlag, true);
  assert.equal(env.fe.host.cVar.op, 0);
  assert.equal(env.fe.host.localRanks, undefined);
});

for (const slide of [0, 1]) for (const [control, target, op] of [[3, FRAME.GAME_START, 3], [9, FRAME.MENU, 1]]) {
  test(`native ${slide ? 'animated' : 'direct'} ${control === 3 ? 'back3' : 'home9'} route and session destruction`, async t => {
    const env = await runtime(t);
    const page = await openPage(env, { slide });
    if (slide) tick(env, 80);
    const session = page.session;
    let frees = 0; let closes = 0;
    const free = session.free; const close = session.close;
    session.free = (...args) => { frees += 1; return free(...args); };
    session.close = (...args) => { closes += 1; return close(...args); };
    env.fe.takeRequests();
    tap(env, control);
    if (slide) {
      assert.equal(env.fe.frame, page);
      assert.equal(page.UI_GetComponentAction(1), 14);
      for (const i of [3, 4, 5, 7, 8, 9]) assert.equal(page.UI_GetComponentActivated(i), 0);
    }
    settleFrame(env, target);
    assert.ok(nativeRequests(env).some(r => r[0] === 'ChangeFrame' && r[1] === op && r[2] === target));
    assert.equal(env.fe.frame.prev, null);
    assert.equal(frees, 1);
    assert.equal(closes, 1);
    assert.equal(session.mg, null);
    assert.equal(page.destroyed, true);
    assert.equal(page.session, null);
    assert.equal(env.fe.host.cGVar.minigamePage, null);
    assert.equal(env.fe.host.cVar.c8, -1);
    assert.equal(env.storage.getItem(ROP4_MINI_RECORD_KEY), null);
  });
}

test('back remains immediate during pending shared loader and late real session frees without attachment', async t => {
  const env = await runtime(t);
  const pages = env.fe.host.pages;
  const launch = pages.launchMiniGame;
  let release;
  const held = new Promise(resolve => { release = resolve; });
  let frees = 0; let closes = 0; let attachments = 0;
  pages.launchMiniGame = async options => {
    await held;
    const session = await launch(options);
    const free = session.free; const close = session.close; const attach = session.attach;
    session.free = (...args) => { frees += 1; return free(...args); };
    session.close = (...args) => { closes += 1; return close(...args); };
    session.attach = (...args) => { attachments += 1; return attach(...args); };
    return session;
  };
  const page = await openPage(env, { waitSession: false });
  assert.equal(page.session, null);
  tap(env, 7);
  assert.equal(page.state, 2);
  assert.equal(page.startRequested, true);
  assert.equal(page.session, null, 'Start can be requested while the native game assets are pending');
  tap(env, 3); settleFrame(env, FRAME.GAME_START);
  assert.equal(page.destroyed, true);
  assert.equal(page.startRequested, false, 'closing cancels the pending Start');
  release();
  assert.equal(await page.sessionReady, null);
  assert.deepEqual([frees, closes, attachments], [1, 1, 0]);
  assert.equal(env.fe.frame.id, FRAME.GAME_START);
  assert.equal(env.fe.host.cGVar.minigamePage, null);
  assert.equal(env.storage.getItem(ROP4_MINI_RECORD_KEY), null);
});
