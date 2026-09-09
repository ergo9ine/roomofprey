/** Pack-4 collection frames wired to the live game (src/ui/rop4/collect-device.js, boot.drainScene, the pack-4 tickNormal).
 *
 *  The frames themselves are replayed against the ARM code by tests/rop4-parity-notebook-*.test.js; this file pins the page-side seams
 *  that make them work on the running game:
 *   - one resident GameData: the Common lanes / in-game banks / equip + unlock bytes the frames read are the VM session's own cells;
 *   - FS_LoadCommonDGameData / FS_SaveCommonDGameData / FS_SaveDataType(1, 2, 6) / FS_LoadCostumeData route to the boot's storage lanes;
 *   - [cGVar+4] is the s8 entry byte of the running scene's header (Map::LoadSceneInfo @0xab48c), [cGVar+6] stays 0;
 *   - the ending replay (CollectDetail comp 13 @0x54308-0x5431c: [cGVar+2] = scene, [cGVar+0xf] = 1, ChangeFrame(2, 2)) loads the scene with
 *     the context byte raised and ends with op 27's flag byte [evmgr+0xb9] (TickEvent @0x8948c: ChangeFrame(3, 6), clear [cGVar+0xf]);
 *   - a pack-4 camera / cursor wait reached through the shared tickNormal runs TickMovie @0x87194 / @0x87120, not the RoP1-3 models.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { createRoP4Boot } from '../src/game/rop4/boot.js';
import { createRoP4Device } from '../src/ui/rop4/device.js';
import { createCollectServices, liveLanes } from '../src/ui/rop4/collect-device.js';
import { set2Bit4, get2Bit4, setBit4, emptyCommonLanes4, encodeCommon4 } from '../src/game/rop4/common4.js';
import { saveRoP4Profile, loadRoP4Costume, loadRoP4Cash } from '../src/game/rop4/save4.js';
import { ONLINE_FACTORIES } from '../src/ui/rop4/frontend.js';
import { FRAME } from '../src/ui/rop4/framehost.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const content = JSON.parse(fs.readFileSync(path.join(A4, 'content.json'), 'utf8'));
const memStorage = () => {
  const mem = new Map();
  return { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i], get length() { return mem.size; } };
};
const fakeHost = (over = {}) => ({ cGVar: { f0a: 0, ...over }, request() {} });

async function services({ withBoot = true } = {}) {
  const storage = memStorage();
  const device = createRoP4Device({ storage, content, encode: (s) => Uint8Array.from(Buffer.from(s, 'latin1')) });
  const boot = withBoot ? await createRoP4Boot({ fetchJson, storage }) : null;
  let room = null;
  const svc = createCollectServices({ device, content, resident: () => boot, storage: () => storage, room: () => room });
  const host = fakeHost();
  svc.attach(host);
  return { storage, device, boot, svc, host, setRoom: (r) => { room = r; } };
}

test('server-linked page factories coexist with the native costume purchase page', () => {
  assert.equal(ONLINE_FACTORIES[FRAME.COSTUME_BUY], undefined, 'the collection factory remains the owner of frame 19');
  for (const id of [FRAME.BUY_COLLECTION, 21, 22, FRAME.COMMUNITY, FRAME.CONTACT, FRAME.MINIGAME_PAGE, FRAME.REDEEM]) assert.equal(typeof ONLINE_FACTORIES[id], 'function', `frame ${id}`);
});

test('the costume rows are a service of the collection device', async () => {
  const { svc } = await services({ withBoot: false });
  assert.equal(typeof svc.costumeRows.text, 'function');
  assert.equal(svc.costumeRows.count, content.costumes.length);
});

test('the collection reads the running game: Common lanes, in-game banks, costume banks are the session cells', async () => {
  const { svc, boot } = await services();
  const g = boot.session.game;
  set2Bit4(g.keywordBytes4, 5, 1);
  assert.equal(svc.game.getSwitchKeyword(5), 1, 'gd+0x10b keyword bank = keywordBytes4');
  set2Bit4(boot.session.profile.endings, 3, 2);
  assert.equal(svc.game.getSwitchEnd(3), 2, 'gd+0x100 ending bank = profile.endings');
  setBit4(g.miniMapBytes4, 9, 1);
  assert.equal(svc.game.getMiniMapSwitch(9), 1, 'gd+0x16ae minimap bank');
  // the VM replaces whole arrays (installRoP4Common): the seam must follow
  boot.session.installRoP4Common(encodeCommon4({ ...emptyCommonLanes4(), keyword: (() => { const k = emptyCommonLanes4().keyword; set2Bit4(k, 7, 2); return k; })() }));
  assert.equal(svc.game.getSwitchKeyword(7), 2);
  assert.equal(svc.game.getSwitchKeyword(5), 0);
  // writers land in the session
  svc.game.setSwitchEnd(11, 1);
  assert.equal(get2Bit4(boot.session.profile.endings, 11), 1);
  // the in-game character banks gd+2 (op110) / gd+5 (op37) and the costume banks
  g.charBytes4[0] = 0x40; // character 0 = switch 1
  g.passCharBytes4[0] = 0x80; // character 0 = switch 2
  assert.equal(svc.game.getSwitchChar(0), 1);
  assert.equal(svc.game.getSwitchPassChar(0), 2);
  svc.game.setUserCostume(2, 1, 4);
  assert.equal(g.costumeEquip4[2 * 4 + 1], 4, 'gd+0x2c equip bank = costumeEquip4');
  g.heroChar = 3;
  assert.equal(svc.game.gd.hero, 3, 'gd[0] = heroChar');
});

test('liveLanes follows the session', async () => {
  const { boot } = await services();
  const lanes = liveLanes(boot.session);
  assert.deepEqual(Object.keys(lanes).sort(), Object.keys(emptyCommonLanes4()).sort());
  lanes.compPercent = 41;
  assert.equal(boot.session.game.compPercent4, 41);
});

test('FS_* seams: Common save / load, cash + costume save, costume load', async () => {
  const { svc, boot, storage } = await services();
  const g = boot.session.game;
  // FS_SaveCommonDGameData @0x8e26c: the resident lanes are persisted
  set2Bit4(g.keywordBytes4, 12, 1);
  svc.fs.saveCommonDGameData();
  const rec = JSON.parse(storage.getItem('roomofprey4.profile'));
  assert.equal(get2Bit4(rec.common.slice(0x2a, 0x2a + 0x33), 12), 1);
  // FS_SaveDataType(6) @0x8f068 / (1, 2) @0x8f028: the equip bank / the Cash record
  g.costumeEquip4[3] = 2;
  svc.fs.saveDataType(6);
  assert.equal(loadRoP4Costume(storage)[3], 2);
  g.costumeHave4[1] = 0x21;
  svc.fs.saveDataType(2);
  assert.ok(loadRoP4Cash(storage));
  // FS_LoadCostumeData @0x8d3e0 overwrites the live bank with the stored one
  g.costumeEquip4[3] = 0;
  svc.fs.loadCostumeData();
  assert.equal(g.costumeEquip4[3], 2);
  // FS_LoadCommonDGameData @0x8d4a4 (GameStart::Init) overwrites the resident lanes with the stored record
  set2Bit4(g.keywordBytes4, 12, 0);
  svc.fs.loadCommonDGameData();
  assert.equal(get2Bit4(g.keywordBytes4, 12), 1);
  // FS_InitCommonDGameData @0x8ced0 zeroes them
  svc.fs.initCommonDGameData();
  assert.equal(get2Bit4(g.keywordBytes4, 12), 0);
});

test('the costume bank loads from the store before any boot exists (cold title)', async () => {
  const { svc, storage } = await services({ withBoot: false });
  const eq = new Array(36).fill(0);
  eq[5] = 3;
  const { saveRoP4Costume } = await import('../src/game/rop4/save4.js');
  saveRoP4Costume(storage, eq);
  svc.fs.loadCostumeData();
  assert.equal(svc.game.getUserCostume(1, 1), 3);
});

test('storeCompletion (GameStart::SetCompPercent @0x9a138) persists the resident Common record', async () => {
  const { svc, boot, storage } = await services();
  svc.game.storeCompletion(37);
  assert.equal(boot.session.game.compPercent4, 37);
  assert.equal(JSON.parse(storage.getItem('roomofprey4.profile')).common[0], 37);
});

test('[cGVar+4] / [cGVar+6]: the running scene header entry (s8), flag byte 0', async () => {
  const { host, setRoom } = await services({ withBoot: false });
  assert.equal(host.cGVar.f4, 0);
  setRoom({ room: 2, flagB: 0 });
  assert.equal(host.cGVar.f4, 2);
  setRoom({ room: -1, flagB: 0 });
  assert.equal(host.cGVar.f4, -1);
  assert.equal(host.cGVar.f6, 0);
});

test('ending replay: drainScene raises the context byte before the scene loads and the script ends with op 27', async () => {
  const boot = await createRoP4Boot({ fetchJson });
  const s = boot.session;
  assert.equal(s.game.contextFlag, 0);
  const run = boot.drainScene(23, { holdDialogue: false, holdSelect: false });
  assert.equal(s.game.contextFlag, 1, 'strb 1,[_cGVar+0xf] @0x5431c');
  assert.equal(run.sceneId, 23);
  // the replay scene is the ending's script; with the context byte raised cond 4 picks the F2 return (op 27) over the F1 ending record
  const stop = s.effects.find((e) => e.type === 'soundStop' && e.flagByte === 0xb9);
  assert.ok(stop, 'op 27 raised [evmgr+0xb9] (TickEvent @0x8948c turns it into the ReturnFrame)');
  assert.equal(s.wait, null);
  // nothing of the replay was recorded as a new ending: the ending bank is untouched (F1 / op 111 never ran)
  assert.equal(s.profile.endings.every((b) => b === 0), true);
});

test('ending replay of a system-bank scene (ending 38 @ scene 288) loads through the op80 arrival', async () => {
  const boot = await createRoP4Boot({ fetchJson });
  boot.drainScene(288, {});
  assert.ok(boot.session.effects.some((e) => e.type === 'mapEnter' && e.mapId === 288), 'the bank 288 was entered');
  assert.equal(boot.session.game.contextFlag, 1);
});

test('pack-4 camera / cursor waits reached through tickNormal run TickMovie, not the RoP1-3 progressCamera (which halts)', async () => {
  const boot = await createRoP4Boot({ fetchJson });
  const s = boot.session;
  const calls = [];
  s.tickCamera = () => { calls.push('camera'); s.wait = null; return s.snapshot(); };
  s.tickCursor4 = () => { calls.push('cursor'); s.wait = null; return s.snapshot(); };
  s.wait = 'camera';
  s.tickNormal();
  s.wait = 'cursor';
  s.tickNormal();
  assert.deepEqual(calls, ['camera', 'cursor']);
});
