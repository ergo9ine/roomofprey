/** Community23 expectations from the v6 guest @0x55030..0x57750.
 * Real frontend, original assets, network facade, local service and save readers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createFrontEnd } from '../src/ui/rop4/frontend.js';
import { Community } from '../src/ui/rop4/frames/community.js';
import { createRoP4Device } from '../src/ui/rop4/device.js';
import { createCollectServices } from '../src/ui/rop4/collect-device.js';
import { createRoP4OfflineService } from '../src/ui/rop4/offline-service.js';
import { saveRoP4KGame, saveRoP4Slot, saveRoP4Profile } from '../src/game/rop4/save4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { emptyCommonLanes4, encodeCommon4, set2Bit4 } from '../src/game/rop4/common4.js';

const fetchJson = async p => JSON.parse(fs.readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8'));
const content = await fetchJson('assets4/content.json');
function memoryStorage() {
  const entries = new Map();
  return { entries, getItem: k => entries.get(k) ?? null,
    setItem: (k, v) => entries.set(k, String(v)), removeItem: k => entries.delete(k) };
}
async function runtime({ storage = memoryStorage(), offline = true, slide = 0, parent = 0, from = 0 } = {}) {
  const device = createRoP4Device({ storage, content, encode: () => new Uint8Array() });
  const services = createCollectServices({ device, content, storage: () => storage });
  services.storage = storage;
  if (!offline) services.offlineService = false;
  const fe = await createFrontEnd({ fetchJson, services });
  fe.host.options[10] = slide;
  fe.start(parent);
  fe.host.cVar.c8 = from;
  fe.host.changeFrame(2, 23);
  fe.tick();
  assert.ok(fe.frame instanceof Community);
  return { fe, page: fe.frame, storage, device, service: fe.host.network.offline };
}
function tap(fe, comp, j = 0) {
  const { x, y } = fe.rectCenter(comp, j);
  fe.pointer('press', x, y); fe.tick();
  fe.pointer('release', x, y); fe.tick();
}
function choose(fe, j) { tap(fe, 5, j); tap(fe, 5, j); }
function popTap(fe, button = 0) {
  const p = fe.frame.pop;
  const x = p.mode === 1 ? p.x + 6 : p.x + (button === 0 ? -27 : 36);
  const y = p.y + 43;
  fe.pointer('press', x, y); fe.tick();
  fe.pointer('release', x, y); fe.tick();
}
const textOps = fe => fe.ops.filter(o => o.op === 'text');
const decode = op => Buffer.from(op.hex, 'hex').toString(op.enc === 0 ? 'utf16le' : 'ascii');
function seedSlot(storage, slot, ms, clear) {
  const map = { id: 0, imageId: 0, doors: [], functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: { count: 0, entries: [] } };
  const session = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0 });
  session.enterMap(0);
  saveRoP4Slot(storage, session, { slot });
  saveRoP4KGame(storage, { playTimeMs: ms, allClear192E: clear }, { slot });
}

test('Init scene22 components, two-item selection and native description positions', async () => {
  const { fe, page } = await runtime();
  assert.equal(page.UI_GetSceneIndex(), 22);
  assert.equal(page.menu.count, 2); assert.equal(page.menu.getMaxPage(), 1);
  assert.equal(page.UI_GetComponentAction(1), 11);
  assert.equal(page.UI_GetComponentAction(5), 9);
  for (const i of [1, 2, 4, 5, 10]) assert.equal(page.UI_GetComponentActivated(i), 1);
  for (const i of [3, 6, 7, 8, 9]) assert.equal(page.UI_GetComponentActivated(i), 0);
  for (const i of [11, 12, 13, 14, 15]) assert.equal(page.UI_GetComponentSingle(i), 1);
  assert.deepEqual([page.UI_GetComponentPositionX(5), page.UI_GetComponentPositionY(5)], [116, 77]);
  assert.deepEqual(textOps(fe).map(o => [o.id, o.x, o.y, o.w, o.enc]), [[88, 95, 174, 225, 0]]);
  tap(fe, 5, 1);
  assert.equal(page.menu.cur, 1); assert.equal(page.selected, true); assert.equal(page.popupFlag, false);
  assert.equal(page.UI_GetComponentAction(5), 11);
  assert.deepEqual(textOps(fe).map(o => [o.id, o.x, o.y]), [[90, 95, 178]]);
  page.onPressedComponent(5, 1);
  assert.equal(page.UI_GetComponentAction(5), 13);
  page.onReleasedComponent(5, 1);
  assert.equal(page.popupFlag, true); assert.equal(page.popupState, 1); assert.equal(page.pop.mode, 0);
  assert.equal(page.pop.msg.id, 241, 'Community keeps native text241 @0x55894 verbatim');
  assert.match(decode(page.pop.msg), /네트워크 접속시 통화료가/);
  page.selectPop(1);
  assert.equal(page.popupFlag, false);
  assert.equal(fe.host.network.pending, null, 'cancel issues no request');
});

test('both boards request deferred real local feeds; fresh boards and own marker remain empty', async () => {
  for (const board of [0, 1]) {
    const { fe, page, storage, service } = await runtime();
    choose(fe, board);
    if (board === 0) {
      assert.equal(page.popupState, 0); assert.equal(page.pop.msg.id, 98);
      assert.deepEqual([page.pop.x, page.pop.y, page.pop.d, page.pop.mode], [200, 120, -30, 1]);
      popTap(fe);
      assert.equal(page.popupState, 1);
    }
    popTap(fe);
    assert.equal(page.state, board + 1); assert.equal(page.popupFlag, true); assert.equal(page.connecting, true);
    assert.equal(page.pop.mode, 2); assert.equal(page.pop.msg, null);
    const pending = page.pendingReply;
    assert.ok(pending instanceof Promise);
    assert.equal(fe.host.network.pending.kind, board);
    assert.equal(page.UI_GetComponentActivated(9), 0);
    assert.ok(fe.ops.some(o => o.op === 'fillA' && o.argb === 0x96000000));
    const loading = [];
    const draw = page.UI_DrawSingleComponent.bind(page);
    page.UI_DrawSingleComponent = (g, i) => { loading.push(i); return draw(g, i); };
    fe.tick(); assert.equal(loading.at(-1), 14);
    await Promise.resolve(); assert.equal(page.popupFlag, true, 'a microtask is before the answer task');
    await pending;
    fe.tick();
    assert.equal(page.popupFlag, false); assert.equal(page.connectState, 0); assert.equal(page.connectAt, null);
    assert.deepEqual(page.ranks, { mini: [], total: [] });
    assert.deepEqual(service.records.read(board === 0 ? 'total' : 'mini'), []);
    assert.equal(storage.entries.has('rop4:offline:rankings:v1'), false);
    assert.deepEqual(textOps(fe), [], 'no fixed-row placeholders, zero scores or invented own labels');
    const req = fe.takeRequests();
    assert.ok(req.some(r => r[0] === 'Network_Connect' && r[1] === board));
    assert.ok(req.some(r => r[0] === (board ? 'Network_MiniRank_onReceiveData' : 'Network_Rank_onReceiveData') && r[1] === 0x53));
    assert.equal(req.some(r => r[0] === 'Network_setMiniData' || r[0] === 'Network_setMyData'), false);
  }
});

test('mini board keeps actual insertion order, SDK names, native 19px time pitch and clear sprites', async () => {
  const { fe, page, service } = await runtime();
  const rows = [{ round: 4, timeMs: 3661999, name: '나' }, { round: 15, timeMs: 123456 },
    { round: 14 }, { round: 7, timeMs: 9999, name: 'fourth actual record' }];
  for (const row of rows) service.records.record('mini', row);
  const gd = fe.host.pages.miniGameData();
  gd.w8(0x1858, 1); gd.w8(0x1865, 15); gd.w8(0x1866, 15);
  gd.w64(0x1868, 123456n); gd.w64(0x1870, 123456n);
  fe.host.pages.saveMiniGameRecord();
  choose(fe, 1); page.selectPop(0); await page.pendingReply;
  const singles = []; const draw = page.UI_DrawSingleComponent.bind(page);
  page.UI_DrawSingleComponent = (g, i) => { singles.push(i); return draw(g, i); };
  fe.tick();
  assert.deepEqual(page.ranks.mini, rows);
  assert.equal(page.UI_GetComponentActivated(9), 1);
  assert.deepEqual(singles, [12, 15]);
  assert.deepEqual(textOps(fe).map(o => [o.id, decode(o), o.x, o.y]), [
    [93, '1st', 129, 93], [null, '나', 172, 93], [null, '4 Stage', 218, 93], [null, '01:01:01', 268, 93],
    [94, '2nd', 129, 113], [null, '00:02:03', 268, 112],
    [95, '3rd', 129, 133], [null, '14 Stage', 218, 133], [99, '게임오버', 268, 131],
    [null, '2', 135, 185], [96, '위', 145, 184], [null, '00:02:03', 268, 184],
  ]);
  assert.deepEqual(textOps(fe)[0].args, [0, 0, 3, 1, 0x222222, 0xcbc4ba, 1, 0, 0]);
  assert.equal(textOps(fe)[0].w, 160);
  assert.equal(textOps(fe)[1].enc, 0, 'Korean name remains UTF-16 SDKString');
  assert.equal(textOps(fe)[2].enc, 0x41, 'native Stage and numeric fields remain ASCII C strings');
  assert.deepEqual(textOps(fe).find(o => o.x === 135).args.slice(3), [2, 0x222222, 0xcbc4ba, 1, 0, 0]);
  assert.deepEqual(fe.takeRequests().filter(r => r[0] === 'Network_setMiniData' || r[0] === 'Network_Connect'),
    [['Network_setMiniData', 15, 123456], ['Network_Connect', 1]]);
  const reloaded = createRoP4OfflineService({ storage: fe.host.services.storage });
  assert.deepEqual(reloaded.records.read('mini'), rows);
  const copy = page.ranks.mini; copy[0].round = 900;
  assert.equal(service.records.read('mini')[0].round, 4);
});

test('total board has independent percentage and allClear===1 time gate, including own row', async () => {
  const { fe, page, service } = await runtime();
  const rows = [{ playTimeMs: 3661999, allClear: 0, endings: 7, completion: 37, name: '실제 이름' },
    { playTimeMs: 3661999, allClear: 1, endings: 2 }, { playTimeMs: 9000, allClear: 2, completion: 80 }];
  for (const row of rows) service.records.record('total', row);
  page.setCommunityState(1); page.requestBoard(); await page.pendingReply;
  page.submitted.total = rows[0]; page.rankFeed('total', rows);
  fe.tick();
  assert.deepEqual(textOps(fe).map(o => [o.id, decode(o), o.x, o.y]), [
    [93, '1st', 129, 93], [null, '실제 이름', 172, 93], [null, '37%', 216, 93], [97, '미해결', 268, 93],
    [94, '2nd', 129, 113], [null, '01:01:01', 268, 113],
    [95, '3rd', 129, 133], [null, '80%', 216, 133], [97, '미해결', 268, 133],
    [null, '1', 145, 184], [96, '위', 150, 183], [null, '37%', 210, 184], [97, '미해결', 266, 184],
  ]);
  assert.equal(textOps(fe).find(o => o.id === 96).args[3], 0);
  assert.equal(textOps(fe).some(o => decode(o) === '7%' || decode(o) === '2%'), false);
  page.submitted.total = { playTimeMs: 777, endings: 7, allClear: 1 };
  page.rankFeed('total', rows); fe.tick();
  assert.equal(page.UI_GetComponentActivated(9), 0);
  assert.equal(textOps(fe).some(o => o.id === 96), false);
});

test('total submission selects native best K record, passes actual completion and persists via facade', async () => {
  const storage = memoryStorage();
  seedSlot(storage, 0, 500, 0); seedSlot(storage, 1, 5000, 1); seedSlot(storage, 2, 4000, 1);
  const lanes = emptyCommonLanes4();
  set2Bit4(lanes.endings, 0, 1); set2Bit4(lanes.endings, 6, 2); lanes.compPercent = 37;
  const common = encodeCommon4(lanes);
  saveRoP4Profile(storage, { options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 0], endings: common.slice(1, 12), common });
  const { fe, page, service } = await runtime({ storage });
  choose(fe, 0); page.selectPop(0); page.selectPop(0);
  assert.equal(page.popupFlag, true);
  const expected = { playTimeMs: 4000, completion: 37, allClear: 1 };
  assert.deepEqual(service.records.read('total'), [expected]);
  assert.deepEqual(page.ranks.total, [], 'feed is still deferred despite request persistence');
  await page.pendingReply; fe.tick();
  assert.deepEqual(page.ranks.total, [expected]);
  assert.deepEqual(fe.takeRequests().filter(r => ['Network_setMyData', 'Network_Connect'].includes(r[0])),
    [['Network_setMyData', 4000, 37, 1], ['Network_Connect', 0]]);
  assert.equal(textOps(fe).some(o => decode(o) === '00:00:04'), true);
  assert.equal(textOps(fe).some(o => decode(o) === '37%'), true, 'native gd+0x192a completion is distinct from two unlocked endings');
  const reloaded = await runtime({ storage });
  assert.deepEqual(reloaded.service.records.read('total'), [expected]);
  reloaded.page.setCommunityState(1); reloaded.page.requestBoard(); await reloaded.page.pendingReply;
  assert.deepEqual(reloaded.page.ranks.total, [expected], 'reload and repeat create no invented competitor');
});

test('read-only Community request after save and board removal does not resubmit stale total data', async () => {
  const storage = memoryStorage();
  seedSlot(storage, 0, 12345, 0);
  const { fe, page, service } = await runtime({ storage });
  page.setCommunityState(1); page.requestBoard(); await page.pendingReply;
  assert.deepEqual(service.records.read('total'), [{ playTimeMs: 12345, completion: 0, allClear: 0 }]);
  fe.tick();
  assert.equal(textOps(fe).some(o => o.id === 97), true, 'native clear-count zero omits elapsed time');
  fe.host.fs.removeAllDFile(); fe.host.fs.removeAllKFile();
  storage.removeItem('rop4:offline:rankings:v1');
  page.requestBoard(); await page.pendingReply; fe.tick();
  assert.deepEqual(service.records.read('total'), []);
  assert.deepEqual(page.ranks.total, []);
  assert.equal(page.UI_GetComponentActivated(9), 0);
  assert.equal(storage.getItem('rop4:offline:rankings:v1'), null);
});

test('bad feed header uses native failure gate; timeout is strictly greater than30000ms', async () => {
  const { fe, page } = await runtime({ offline: false });
  fe.host.network.rankFeed('mini', [], page, 0x46);
  assert.equal(page.popupState, 2); assert.equal(page.popupFlag, false, 'failure routine alone cannot open the native gate');
  fe.tick(); assert.equal(textOps(fe).some(o => o.id === 240), false);
  choose(fe, 1); page.selectPop(0);
  assert.equal(page.popupFlag, true); assert.equal(page.pendingReply, null);
  fe.host.network.rankFeed('mini', [{ round: 99 }], page, 0x46);
  assert.equal(page.popupState, 2); assert.equal(page.connecting, false); assert.equal(page.pop.msg.id, 240);
  assert.deepEqual(page.ranks.mini, []);
  fe.tick(); assert.ok(textOps(fe).some(o => o.id === 240));
  popTap(fe); assert.equal(page.popupFlag, false); assert.equal(page.state, 0);
  choose(fe, 0); page.selectPop(0); page.selectPop(0);
  const elapsed = fe.host.now() - fe.host.network.pending.started;
  const now = fe.host.now();
  fe.host.now = () => now - elapsed + 30000; page.process();
  assert.equal(page.connecting, true);
  fe.host.now = () => now - elapsed + 30001; page.process();
  assert.equal(page.connecting, false); assert.equal(page.popupState, 2);
  popTap(fe); assert.equal(page.state, 0);
});

test('board back keeps stack; close uses direct and native animated returns', async () => {
  for (const slide of [0, 1]) {
    const { fe, page } = await runtime({ slide });
    if (slide) {
      assert.equal(page.UI_GetComponentAction(1), 13);
      assert.deepEqual(textOps(fe), []);
      for (let i = 0; i < 80; i += 1) fe.tick();
    }
    for (const state of [1, 2]) {
      page.setCommunityState(state);
      assert.equal(page.UI_GetComponentAction(6), state - 1);
      assert.equal(page.UI_GetComponentAction(7), state - 1);
      tap(fe, 3);
      assert.equal(fe.frame, page); assert.equal(page.state, 0); assert.equal(page.prev.id, 0);
    }
    page.setBackScreenFlag(true); assert.equal(page.backScreenFlag, true);
    tap(fe, 10);
    if (slide) {
      assert.equal(page.UI_GetComponentAction(1), 14);
      assert.equal(page.UI_GetComponentActivated(10), 0);
    }
    for (let i = 0; i < 100 && fe.frame.id !== 0; i += 1) fe.tick();
    assert.equal(fe.frame.id, 0); assert.equal(fe.host.cGVar.community, null);
    assert.equal(fe.takeRequests().some(r => r[0] === 'ExternalFrame'), false);
  }
});

test('kind1 callback from MiniGamePage pushes actual board immediately and back returns26', async () => {
  const { fe } = await runtime({ parent: 26 });
  fe.host.changeFrame(3, 26); fe.tick();
  const mini = fe.frame;
  fe.host.options[10] = 1;
  fe.host.network.setMiniData(9, 45000);
  await fe.host.network.connect(1, mini);
  fe.tick();
  const page = fe.frame;
  assert.ok(page instanceof Community); assert.equal(page.state, 2); assert.equal(page.prev, mini);
  assert.equal(page.UI_GetComponentAction(1), 11, 'caller26 bypasses slide-in');
  assert.equal(page.UI_GetComponentActivated(10), 0, 'Community Init @0x57470 leaves 10 inactive for mini entry');
  assert.equal(page.UI_GetComponentActivated(3), 1, 'mini entry returns via component 3');
  assert.deepEqual(page.ranks.mini, [{ round: 9, timeMs: 45000 }]);
  assert.equal(page.ownRecord('mini'), 0);
  tap(fe, 3);
  assert.equal(fe.frame, mini); assert.equal(fe.host.cVar.c8, -1);
  assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === 26));
});

test('states3/4 keep panel motion independent, block description, and Resume returns menu', async () => {
  const { fe, page } = await runtime();
  for (const state of [3, 4]) {
    page.selected = true; page.setCommunityState(state); page.setPopupState(true);
    assert.equal(page.selected, false); assert.equal(page.UI_GetComponentAction(1), 11);
    page.setPopupState(false); fe.tick(); assert.deepEqual(textOps(fe), []);
    page.resume(); assert.equal(page.state, 0); assert.equal(page.popupFlag, false);
  }
  page.openPopup(3, 241, 0, -40); page.setPopupState(true); page.selectPop(1);
  assert.equal(page.state, 0); assert.equal(page.popupFlag, false);
  page.onPressedComponent(10); assert.equal(page.UI_GetComponentAction(10), 1);
  page.onDraggedComponent(); assert.equal(page.UI_GetComponentAction(10), 0);
});
