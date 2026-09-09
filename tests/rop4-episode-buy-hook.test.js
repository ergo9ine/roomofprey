import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { EpisodeBuy4 } from '../src/ui/rop4/episode-buy.js';
import { createRoP4OfflineService } from '../src/ui/rop4/offline-service.js';
import { createRoP4Network } from '../src/ui/rop4/network.js';
import { setBuyItem4 } from '../src/game/rop4/bonus4.js';
import { bootHost, waitFor } from './helpers/rop4-host-stub.js';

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
  const bin = fs.readFileSync(new URL('../.analysis/rop4/native/libroomofprey4.arm32', import.meta.url));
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
