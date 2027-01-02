// Consolidated unit suite (22 source files): tests/unit/rop4/rop4-parity.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP4Boot } from '../../../src/packs/rop4/adapters/boot.js';
import { camera4FromBlock, initCameraVar4 } from '../../../src/packs/rop4/domain/camera.js';
import * as cam4 from '../../../src/packs/rop4/domain/camera.js';
import { checkObject4 } from '../../../src/packs/rop4/domain/check-object.js';
import { createCollectGame } from '../../../src/packs/rop4/application/collection.js';
import { emptyCommonLanes4, encodeCommon4, get2Bit4, getBit4, ROP4_MINIMAP_GATING, set2Bit4, setBit4 } from '../../../src/packs/rop4/domain/common-record.js';
import { createCostumeRows, ROP4_COSTUME_ROWS } from '../../../src/packs/rop4/domain/costume-rows.js';
import { createCsvRows, createCsvRowsA } from '../../../src/packs/rop4/domain/csv-rows.js';
import { cursor4FromHex, cursor4ToHex, cw16 } from '../../../src/packs/rop4/domain/cursor-move.js';
import { doingOkKey4, dragCursor4, makeCursor4, pressCursor4, pressOkKey4, procCursorFrame4, releaseCursor4, resetCursorForOp4, resetCursorForSceneLoad4 } from '../../../src/packs/rop4/domain/cursor.js';
import { cursorTapAction4 } from '../../../src/packs/rop4/domain/events.js';
import { applyDoorBit4, applyObjMotion4, applyObjShow4, buildObjectTables4, createObjects4, objectBit4, objectBitsFor4 } from '../../../src/packs/rop4/domain/object-state.js';
import { loadRoP4Cash, loadRoP4Costume, loadRoP4Profile, ROP4_CASH_FORMAT, saveRoP4Profile } from '../../../src/packs/rop4/application/save.js';
import { setActiveRoP4PatchPolicy, STRICT_ORIGINAL_ROP4_POLICY } from '../../../src/packs/rop4/domain/patches/policy.js';
import { decodeRoP4Function } from '../../../src/packs/rop4/domain/scenario.js';
import { createRoP4CameraFx, extendRoP4State, ROP4_OBJ_LANE_DEFAULT_ON, setObjMotion4, setObjSwitch4 } from '../../../src/packs/rop4/domain/state.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { expandStagedChild } from '../../../src/packs/rop4/presentation/render/images.js';
import { createMapSetBack, mapSetBackShown } from '../../../src/packs/rop4/presentation/render/map-edge-sliver.js';
import { drawBgi4, drawMapImg4 } from '../../../src/packs/rop4/presentation/render/map-draw.js';
import { createOpPainter } from '../../../src/packs/rop4/presentation/render/op-painter.js';
import { createSurface4, fillRectAlpha4, maskShape4, pack565v4, procPixelBlending4 } from '../../../src/packs/rop4/presentation/render/prim565.js';
import { parseRoP4SpriteDef } from '../../../src/packs/rop4/presentation/render/sprite-def.js';
import { Fb565, prepareImage } from '../../../src/packs/rop4/presentation/render/ui565.js';
import { decodeRoP4Catalog, ROP4_CSV_ASSET_BASE } from '../../../src/packs/rop4/domain/data/catalogs.js';
import { createCollectServices, liveLanes } from '../../../src/packs/rop4/presentation/ui/collection-facade.js';
import { createRoP4Device } from '../../../src/packs/rop4/presentation/ui/device-facade.js';
import { createEventPresenter } from '../../../src/packs/rop4/presentation/ui/event-presenter.js';
import { FRAME } from '../../../src/packs/rop4/presentation/ui/frame-controller.js';
import { CD_PICTURE_BASE } from '../../../src/packs/rop4/presentation/ui/frames/collection-detail.js';
import { CE_PRESSED_ACTION, CE_TAB_OF_COMP, CE_TAB_TEXT } from '../../../src/packs/rop4/presentation/ui/frames/ending-collection.js';
import { KW_GAUGE_IMG, KW_SND_BACK, KW_SND_CELL, KW_SND_TAP } from '../../../src/packs/rop4/presentation/ui/frames/keyword.js';
import { MM_IMG_BASE, MM_SND_CLOSE } from '../../../src/packs/rop4/presentation/ui/frames/minimap.js';
import { MS_PRESSED_ACTION, MS_SND_CELL, MS_TEXT_GROUP, MS_TEXT_PAGE, MS_TEXT_TAB } from '../../../src/packs/rop4/presentation/ui/frames/mission.js';
import { PF_PORTRAIT_A, PF_PORTRAIT_B } from '../../../src/packs/rop4/presentation/ui/frames/profile-base.js';
import { TL_CHAR_OF_TAB, TL_SND_CLOSE, TL_SND_PAGE, TL_TAB_X } from '../../../src/packs/rop4/presentation/ui/frames/timeline.js';
import { createFrontEnd, ONLINE_FACTORIES } from '../../../src/packs/rop4/presentation/ui/frontend.js';
import { mirrorEntries } from '../../../src/packs/rop4/presentation/ui/front-mount.js';
import { Menu } from '../../../src/packs/rop4/presentation/ui/menu.js';
import { encodeCp949 } from '../../../src/platform/primitives/cp949.js';
import { contentBundle as __imp_2_contentBundle } from '../../helpers/rop4-notebook-a-host.js';
import { contentBundle as __imp_3_contentBundle } from '../../helpers/rop4-notebook-b-host.js';
import { contentBundle as __imp_1_contentBundle } from '../../helpers/rop4-notebook-c-host.js';
import { nodeAssets, ROOT as __imp_0_ROOT } from '../../helpers/rop4-ui-assets.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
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

// --- tests/rop4-parity-collection-pins.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-collection-pins", async () => {
/** Pack-4 native pins of the collection wiring (tests/rop4-parity-collection-wiring.test.js rests on these words): the instruction words of
 *  libroomofprey4.arm32 (text file offset == address) for the current-room cells [_cGVar+4] / [_cGVar+6], the ending replay's context byte
 *  [_cGVar+0xf] and the replay's end (op 27's [evmgr+0xb9] -> ChangeFrame(3, 6)). A re-derivation from a different binary fails loudly. */

const ELF = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const bin = fs.readFileSync(ELF);
const word = (a) => bin.readUInt32LE(a);

const WORDS = [
  // the current room: Map::LoadSceneInfo @0xab44c stores the s8 header byte [5] into [_cGVar+4] (strh) - the MiniMap / Keyword frames read it
  [0xab488, 0xe1d120d5, 'Map::LoadSceneInfo ldrsb r2,[r1,#5]: the scene header entry byte, SIGNED'],
  [0xab48c, 0xe1c320b4, 'Map::LoadSceneInfo strh r2,[r3,#4]: [_cGVar+4] = the current room'],
  // [_cGVar+4] / [_cGVar+6] come back from a save (FS_LoadDGameData) and clear on a new game (FS_InitDGameData); [+6] has ONE in-game writer
  [0x8d9b4, 0xe1c500b4, 'FS_LoadDGameData strh r0,[r5,#4]'],
  [0x8d9c4, 0xe5c53006, 'FS_LoadDGameData strb r3,[r5,#6]'],
  [0x8f91c, 0xe5c64006, 'FS_InitDGameData strb r4,[r6,#6]'],
  [0x8f934, 0xe1c640b4, 'FS_InitDGameData strh r4,[r6,#4]'],
  [0x88f3c, 0xe5c42006, 'EventMgr::RunEpBuyEvent strb r2,[r4,#6]: [_cGVar+6] := [evmgr+0x7b4], the retired purchase popup only'],
  // the ending replay: CollectDetail::onReleasedComponent comp 13 (caller 8, not in a game) @0x54308-0x5431c
  [0x54314, 0xe1c320b2, 'CollectDetail comp 13: strh r2,[r3,#2] -> [_cGVar+2] = the ending scene'],
  [0x54318, 0xe5c3400f, 'CollectDetail comp 13: strb r4(1),[r3,#0xf] -> [_cGVar+0xf] = 1'],
  [0x5431c, 0xeb010e29, 'CollectDetail comp 13: bl GameImpl::ChangeFrame(2, 2) = the GameFrame'],
  // the readers of the context byte
  [0xa7bb4, 0xe5d4300f, 'Scene::ObjectAutoSet ldrb r3,[r4,#0xf]'],
  [0xa7bbc, 0x0a000000, 'Scene::ObjectAutoSet beq: the object / situ loaders run only with the byte 0'],
  [0x8bc80, 0xe5d3000f, 'EventMgr::onCondition case 4: ldrb r0,[r3,#0xf]'],
  [0x8043c, 0xe5d4300f, 'EventMgr::GotoCharacterMenu ldrb r3,[r4,#0xf]'],
  [0x9730c, 0xe5d6700f, 'GameFrame::SelectMenu ldrb r7,[r6,#0xf]: the side bar arms lock while the byte is set'],
  // the end of the replay: EventMgr::CurScrCheck @0x88e20 / TickEvent @0x8948c: [evmgr+0xb9] (op 27) -> ChangeFrame(3, 6), [_cGVar+0xf] := 0
  [0x88e70, 0xe5d530b9, 'EventMgr::CurScrCheck ldrb r3,[r5,#0xb9]'],
  [0x88e88, 0xe3a01006, 'EventMgr::CurScrCheck mov r1,#6 (ChangeFrame idx)'],
  [0x88e8c, 0xe5c3200f, 'EventMgr::CurScrCheck strb r2(0),[r3,#0xf]: the context byte clears'],
  [0x88e94, 0xea003b4b, 'EventMgr::CurScrCheck b GameImpl::ChangeFrame(3, 6)'],
  [0x8948c, 0xe5d420b9, 'EventMgr::TickEvent ldrb r2,[r4,#0xb9]'],
];

test('collection wiring: the native instruction words the page-side seams rest on', () => {
  for (const [addr, expected, what] of WORDS) assert.equal(word(addr), expected, `${what} @0x${addr.toString(16)}`);
});

test('the op 27 effect of the VM names the same flag byte the replay end reads', async () => {
  const { RoP4GameSession } = await import("../../../src/packs/rop4/application/vm.js");
  assert.equal(typeof RoP4GameSession, 'function');
  const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..', 'src', 'packs', 'rop4', 'application', 'vm.js'), 'utf8');
  assert.match(src, /flagByte: 0xb9, via: 'StopSound'/, 'op 27 -> [evmgr+0xb9]');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-collection-wiring.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-collection-wiring", async () => {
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


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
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
  const { saveRoP4Costume } = await import("../../../src/packs/rop4/application/save.js");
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-a-pins.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-a-pins", async () => {
/** Pack-4 native pins of the Keyword / ProfileBase / CollectDetail frames: the instruction words, byte tables and strings of
 *  libroomofprey4.arm32 (text file offset == address) the port's constants and branches are derived from. The frames themselves are
 *  replayed frame by frame against the ARM code (tests/rop4-parity-notebook-{keyword,profile,detail}.test.js); this file pins WHICH words
 *  those replays and the module constants rest on, so a re-derivation from a different binary fails loudly. */


const ELF = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const bin = fs.readFileSync(ELF);
const word = (a) => bin.readUInt32LE(a);
const cstr = (a) => { let e = a; while (bin[e] !== 0) e += 1; return bin.toString('latin1', a, e); };

const WORDS = [
  // Keyword
  [0xa5b3c, 0xe3530019, 'Keyword::onReleasedComponent cmp r3,#0x19: components 4..29 take the jump table'],
  [0xa5314, 0xe2860001, 'Keyword::KW_SetKeyInfo (found arm) add r0,r6,#1: the number of the selected keyword is idx + 1'],
  [0xa5164, 0xe3a03001, 'Keyword::KW_SetKeyInfo (not-found arm) mov r3,#1: the keyword counts as known'],
  [0xa5168, 0xe5c430c2, 'Keyword::KW_SetKeyInfo strb r3,[r4,#0xc2]'],
  [0xa5170, 0xe1a00006, 'Keyword::KW_SetKeyInfo (not-found arm) mov r0,r6: the number is idx, NOT idx + 1'],
  [0xa5a3c, 0xe3a02006, 'Keyword::KW_TabInit mov r2,#6: six cells per row (Menu::SetMenu(2, 6, n))'],
  [0xa63c4, 0xe3a03064, 'Keyword::KW_DrawAchievement mov r3,#0x64: percent of the gauge'],
  [0xa63d4, 0xe3a030d8, 'Keyword::KW_DrawAchievement mov r3,#0xd8: the bar is 216 columns wide'],
  [0xa6a74, 0xe2411056, 'Keyword::KW_DrawSelectKeyInfo sub r1,r1,#0x56: the number at W/2 - 0x56'],
  [0xa6a78, 0xe282205b, 'Keyword::KW_DrawSelectKeyInfo add r2,r2,#0x5b: ... at H/2 + 0x5b'],
  [0xa6a9c, 0xe2411045, 'Keyword::KW_DrawSelectKeyInfo sub r1,r1,#0x45: the subject at W/2 - 0x45'],
  [0xa6ae0, 0xe2866072, 'Keyword::KW_DrawSelectKeyInfo add r6,r6,#0x72: the room line right-aligned at W/2 + 0x72'],
  // CollectDetail
  [0x5415c, 0xe2466004, 'CollectDetail::onReleasedComponent sub r6,r6,#4: components 4..15'],
  [0x54160, 0xe356000b, 'CollectDetail::onReleasedComponent cmp r6,#0xb'],
  [0x543ec, 0xe28bb018, 'CollectDetail::PostRender add fp,fp,#0x18: the title line at W/2 + 0x18'],
  [0x543f0, 0xe249903e, 'CollectDetail::PostRender sub sb,sb,#0x3e: ... at H/2 - 0x3e'],
  [0x5446c, 0xe241104c, 'CollectDetail::PostRender sub r1,r1,#0x4c: the room line at W/2 - 0x4c'],
  [0x54470, 0xe242201b, 'CollectDetail::PostRender sub r2,r2,#0x1b: ... at H/2 - 0x1b'],
  [0x54508, 0xe3a000be, 'CollectDetail::PostRender mov r0,#0xbe: UM_changeHexColorAlpha(0xbe, 0), the dim of a zoomed picture'],
  [0x54548, 0xe2822019, 'CollectDetail::PostRender add r2,r2,#0x19: the zoomed picture at W/2 + 0x19'],
  [0x540cc, 0xe2850e21, 'CollectDetail::PD_LoadPicture add r0,r5,#0x210'],
  [0x540d0, 0xe2800003, 'CollectDetail::PD_LoadPicture add r0,r0,#3: GrpMgr::LoadGbm(idx + 0x213)'],
  // ProfileBase
  [0xc3bbc, 0xe3530012, 'ProfileBase::onReleasedComponent cmp r3,#0x12: components 5..23'],
  [0xc4740, 0xe3a02005, 'ProfileBase::Init mov r2,#5: five cells per row (Menu::SetMenu(2, 5, n))'],
  [0xc43a0, 0xe2811037, 'ProfileBase::PostRender add r1,r1,#0x37: the lines at W/2 + 0x37'],
  [0xc4364, 0xe2822014, 'ProfileBase::PostRender add r2,r2,#0x14: the title at H/2 + 0x14'],
  [0xc43a4, 0xe2822028, 'ProfileBase::PostRender add r2,r2,#0x28: the room at H/2 + 0x28'],
];

test('the instruction words the frames derive from', () => {
  for (const [addr, want, what] of WORDS) assert.equal(word(addr), want, `0x${addr.toString(16)}: ${what}`);
});

test('the cell highlight table of KW_PageComponentSet @0xe6c54 (action -> pressed / selected action)', () => {
  assert.deepEqual([...bin.subarray(0xe6c54, 0xe6c54 + 9)], [2, 3, 0, 0, 6, 7, 0, 0, 9]);
});

test('the format strings of the number lines', () => {
  assert.equal(cstr(0xe4a98), '%02d.');
  assert.equal(cstr(0xe4aa0), '%03d.');
  assert.equal(cstr(0xe7390), '%d');
  assert.equal(cstr(0xe6c60), '  %d');
});

test('the sound / image ids the modules carry', () => {
  // PlaySound(short 0x652 / 0x656 / 0x66a): `mov r1,#0x650 ; add r1,r1,#2 / #6 / #0x660 add #0xa`
  assert.equal(word(0xa5bf8), 0xe3a01e65); // mov r1,#0x650 @0xa5bf8
  assert.equal(word(0xa5c00), 0xe2811002); // add r1,r1,#2 -> 0x652 (close)
  assert.equal(word(0xa5c38), 0xe2811006); // add r1,r1,#6 -> 0x656 (tap)
  assert.equal(word(0xa60f8), 0xe281100a); // add r1,r1,#0xa after mov r1,#0x660 -> 0x66a (cell)
  assert.deepEqual([KW_SND_BACK, KW_SND_TAP, KW_SND_CELL], [0x652, 0x656, 0x66a]);
  // KW_LoadGageImg: GrpMgr::LoadGbm(0x880 + 9 / 0xa / 0xb)
  assert.equal(word(0xa6998), 0xe2850009);
  assert.equal(word(0xa69a4), 0xe285000a);
  assert.equal(word(0xa69b0), 0xe285000b);
  assert.deepEqual(KW_GAUGE_IMG, [0x889, 0x88a, 0x88b]);
  // PF_LoadCharProfileImg: LoadGbm(c + 0x850 + 0xa) and LoadGbm(c + 0x860 + 3)
  assert.equal(word(0xc40d0), 0xe2800e85); // add r0,r0,#0x850
  assert.equal(word(0xc40d4), 0xe280000a);
  assert.equal(word(0xc40f0), 0xe2800e86); // add r0,r0,#0x860
  assert.equal(word(0xc40f4), 0xe2800003);
  assert.equal(PF_PORTRAIT_A, 0x85a);
  assert.equal(PF_PORTRAIT_B, 0x863);
  assert.equal(CD_PICTURE_BASE, 0x213);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-b-game.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-b-game", async () => {
/** Pack-4 native-parity pins - the GameData readers behind host.game the Timeline / MiniMap / ColEnd / Mission frames call
 *  (src/game/rop4/collect4.js): the in-game DGame cells come from the running VM state, the bit banks follow SetBitSwitch / Set2BitSwitch,
 *  and the two all-complete chains (GameData::SetMiniMapSwitch @0x92dfc -> mission 19, SetSwitchEnd @0x92f7c -> mission 22) arm
 *  SetMissionSwitch exactly once the last field is set. The frames themselves are replayed against the shipped ARM code by
 *  tests/rop4-parity-notebook-{minimap,timeline,colend,mission}.test.js. */


test('the Timeline cells come from the VM state when one is bound (passChar4 words, timeSwitches4, timelineSel4 = raw [gd+0x187c column, gd+0x187d row])', () => {
  const g = { passChar4: new Array(165).fill(-1), timeSwitches4: [1, 0, 1, 0, 1], timelineSel4: [7, 3], saveByte4: 0xfe };
  g.passChar4[12] = 34;
  const game = createCollectGame({ vm: () => g });
  assert.equal(game.getTimeLineWord(12), 34);
  assert.equal(game.getTimeLineWord(13), -1);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 255].map((t) => game.getSwitchTimeCharOn(t)), [1, 0, 1, 0, 1, 0, 0]); // GetSwitchTimeCharOn @0x901fc: tab > 4 reads locked
  assert.deepEqual(game.getTimeLineSelect(), { row: 3, col: 7 }); // [1] = gd+0x187d = row (@0xcb478), [0] = gd+0x187c = column (@0xcb47c)
  assert.equal(game.getSaveByte4(), -2); // ldrsb [gd, #0x187e]
});

// P4-C23 (NBMM-001 / F-T1): op120 stores SetTimeLineData @0x90fa4 at cell 5*token1+token0 and SetTimeLineSelect @0x90f8c
// latches [gd+0x187c] := token0, [gd+0x187d] := token1. Timeline::UI_OnSpriteEndFrame reads [gd+0x187d] as ROW @0xcb478 and
// [gd+0x187c] as COLUMN @0xcb47c (cursor = 5*row + column @0xcb484-0xcb48c). The live reader must agree with that cell.
const DIMS = new Map([[0, { w: 275, h: 206 }]]);
function op120Session() {
  const map = { id: 920, imageId: 0, doors: [], functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] }, strings: { count: 0, entries: [] } };
  const s = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
  s.loadMap(920);
  s.dispatchEvent(255, 1);
  return s;
}
function runOp120(s, b) {
  const ins = decodeRoP4Function(`78${b.map((x) => (x & 0xff).toString(16).padStart(2, '0')).join('')}`, { mapId: 920, chunkId: 0 });
  const e = { id: 0, pc: 0, instructions: ins };
  s.funcQueue.push(e);
  s.execute(e, ins[0]);
}

test('op120 -> live reader: the latch names the cell SetTimeLineData wrote', () => {
  const s = op120Session();
  runOp120(s, [0x01, 0x0b, 0x15, 0x00]); // shipped scene 4 fn0 +665: token0 1, token1 11, value 21
  assert.deepEqual(s.game.timelineSel4, [1, 11]); // raw [gd+0x187c, gd+0x187d]
  assert.equal(s.game.passChar4[56], 21); // 5*11 + 1
  const live = createCollectGame({ vm: () => s.game });
  assert.deepEqual(live.getTimeLineSelect(), { row: 11, col: 1 });
  const { row, col } = live.getTimeLineSelect();
  assert.equal(5 * row + col, 56);
  assert.equal(live.getTimeLineWord(56), 21);
  for (const [token0, token1, cursor] of [[1, 20, 101], [1, 23, 116], [0, 4, 20], [4, 32, 164], [3, 3, 18]]) {
    const t = op120Session();
    runOp120(t, [token0, token1, 7, 0]);
    const g = createCollectGame({ vm: () => t.game });
    const sel = g.getTimeLineSelect();
    assert.equal(5 * sel.row + sel.col, cursor, `token0 ${token0} token1 ${token1}`);
    assert.equal(g.getTimeLineWord(cursor), 7);
  }
});

test('without a VM the standalone cells answer (the oracle seeds gd directly)', () => {
  const game = createCollectGame({});
  assert.equal(game.getTimeLineWord(0), -1);
  assert.deepEqual(game.getTimeLineSelect(), { row: 0, col: 0 });
  game.gd.timeLine[5] = 9;
  assert.equal(game.getTimeLineWord(5), 9);
  assert.equal(game.getTimeLineWord(500), 0);
});

test('SetMiniMapSwitch: ids above 0x4a drop, the 33 gating rooms arm mission 19 once', () => {
  const lanes = emptyCommonLanes4();
  const log = [];
  const game = createCollectGame({ lanes, log: (...e) => log.push(e) });
  game.setMiniMapSwitch(0x4b, 1);
  assert.equal(getBit4(lanes.miniMap, 0x4b), 0);
  assert.equal(ROP4_MINIMAP_GATING.length, 33);
  for (const r of ROP4_MINIMAP_GATING.slice(0, -1)) game.setMiniMapSwitch(r, 1);
  assert.equal(log.some((e) => e[0] === 'SetMissionSwitch'), false);
  game.setMiniMapSwitch(ROP4_MINIMAP_GATING.at(-1), 1);
  assert.deepEqual(log.filter((e) => e[0] === 'SetMissionSwitch'), [['SetMissionSwitch', 0x13, 1]]);
  assert.equal(game.getMissionSwitch(0x13), 1);
});

test('SetSwitchEnd: the 2-bit field takes the value, all 40 non-zero arm mission 22', () => {
  const lanes = emptyCommonLanes4();
  const log = [];
  const game = createCollectGame({ lanes, log: (...e) => log.push(e) });
  game.setSwitchEnd(40, 1); // above 39: dropped
  assert.equal(game.getSwitchEnd(0), 0);
  for (let i = 0; i < 39; i += 1) game.setSwitchEnd(i, 1);
  assert.equal(game.getSwitchEnd(5), 1);
  assert.equal(log.some((e) => e[0] === 'SetMissionSwitch'), false);
  game.setSwitchEnd(39, 1);
  assert.deepEqual(log.filter((e) => e[0] === 'SetMissionSwitch'), [['SetMissionSwitch', 22, 1]]);
  game.setSwitchEnd(3, 2); // seen: stays non-zero
  assert.equal(get2Bit4(lanes.endings, 3), 2);
});

test('GetCountEnableMissionLevel lists the ids of a group (0..2) or all 24 ids (level > 2)', () => {
  const game = createCollectGame({});
  const groupOf = (i) => i % 3;
  assert.equal(game.getCountEnableMissionLevel(3, groupOf), 24);
  assert.deepEqual([0, 1, 23].map((k) => game.missionListAt(k)), [0, 1, 23]);
  assert.equal(game.getCountEnableMissionLevel(1, groupOf), 8);
  assert.deepEqual([0, 1, 7].map((k) => game.missionListAt(k)), [1, 4, 22]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-b-words.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-b-words", async () => {
      const ROOT = __imp_0_ROOT;
/** Pack-4 native-parity pins - instruction words of the Timeline / MiniMap / ColEnd / Mission frames: the constants the ports carry
 *  (component indices, coordinates, sound ids, text ids, masks, buffer sizes) are pinned to the ARM words of the shipped binary
 *  (.analysis/rop4/native/libroomofprey4.arm32, symbol + address). The scripted-session fixtures (frames-*.json) prove the behaviour; these
 *  words document WHERE each literal comes from and fail if the binary under analysis changes. */


const ELF = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
assert.ok(fs.existsSync(ELF), `the native binary ${ELF} is missing`);
const elf = fs.readFileSync(ELF);

/** VA -> file offset through the PT_LOAD program headers (ELF32 LE). */
function segments() {
  const phoff = elf.readUInt32LE(0x1c);
  const phentsize = elf.readUInt16LE(0x2a);
  const phnum = elf.readUInt16LE(0x2c);
  const out = [];
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phentsize;
    if (elf.readUInt32LE(o) === 1) out.push({ off: elf.readUInt32LE(o + 4), va: elf.readUInt32LE(o + 8), size: elf.readUInt32LE(o + 16) });
  }
  return out;
}
const SEGS = segments();
function bytesAt(va, n) {
  const s = SEGS.find((g) => va >= g.va && va + n <= g.va + g.size);
  assert.ok(s, `VA 0x${va.toString(16)} is outside the loaded segments`);
  return elf.subarray(s.off + va - s.va, s.off + va - s.va + n);
}
const word = (va) => Buffer.from(bytesAt(va, 4)).readUInt32LE(0);

/** [address, ARM word, symbol, what the word pins] */
const PINS = [
  [0xb4298, 0xe351000c, 'MiniMap::onReleasedComponent', 'cmp r1,#0xc: only the close button answers'],
  [0xb42e4, 0xe3a0200e, 'MiniMap::onReleasedComponent', 'mov r2,#0xe: close motion of the sheet'],
  [0xb42f4, 0xe3a01e65, 'MiniMap::onReleasedComponent', 'mov r1,#0x650 (+2 = sound 0x652)'],
  [0xb423c, 0xe3a00003, 'MiniMap::UI_OnSpriteEndFrame', 'mov r0,#3 (ReturnFrame)'],
  [0xb4240, 0xe3a01002, 'MiniMap::UI_OnSpriteEndFrame', 'mov r1,#2'],
  [0xb48b0, 0xe3a0200d, 'MiniMap::Init', 'mov r2,#0xd: open motion of the sheet'],
  [0xb4658, 0xe3a014ff, 'MiniMap::PreRender', 'mov r1,#0xff000000'],
  [0xb4708, 0xe3a0c0f0, 'MiniMap::PreRender', 'mov ip,#0xf0'],
  [0xb4728, 0xe3a03d05, 'MiniMap::PreRender', 'mov r3,#0x140'],
  [0xb43fc, 0xe2833005, 'MiniMap::PostRender', 'add r3,r3,#5: room name x = w/2 + 5'],
  [0xb441c, 0xe24bb050, 'MiniMap::PostRender', 'sub fp,fp,#0x50: room name y'],
  [0xb4480, 0xe2433062, 'MiniMap::PostRender', 'sub r3,r3,#0x62: goal title x'],
  [0xb44a0, 0xe28bb048, 'MiniMap::PostRender', 'add fp,fp,#0x48: goal title y'],
  [0xb451c, 0xe2899059, 'MiniMap::PostRender', 'add sb,sb,#0x59: goal text y'],
  [0xb45c8, 0xe3730001, 'MiniMap::PostRender', 'cmn r3,#1: marker (-1, -1) is not drawn'],
  [0xb45f0, 0xe3a04004, 'MiniMap::PostRender', 'mov r4,#4: marker blend mode'],
  [0xcc914, 0xe3a00005, 'Timeline::Init', 'mov r0,#5: five tab bytes'],
  [0xcc9b4, 0xe3a01021, 'Timeline::Init', 'mov r1,#0x21: Menu rows'],
  [0xcc9ac, 0xe3a02005, 'Timeline::Init', 'mov r2,#5: Menu columns'],
  [0xcc9a8, 0xe3a030a5, 'Timeline::Init', 'mov r3,#0xa5: Menu entries'],
  [0xcc9c0, 0xe3a0101e, 'Timeline::Init', 'mov r1,#0x1e: Menu page'],
  [0xccab8, 0xe240200d, 'Timeline::Init', 'sub r2,r0,#0xd: page-down arrow moves up 13'],
  [0xcb824, 0xe2433006, 'Timeline::onReleasedComponent', 'sub r3,r3,#6: page up'],
  [0xcb968, 0xe2833006, 'Timeline::onReleasedComponent', 'add r3,r3,#6: page down'],
  [0xcb97c, 0xc3a0301b, 'Timeline::onReleasedComponent', 'movgt r3,#0x1b: last first-row'],
  [0xcb624, 0xe3560090, 'Timeline::UI_OnSpriteEndFrame', 'cmp r6,#0x90'],
  [0xcb49c, 0xe356000e, 'Timeline::UI_OnSpriteEndFrame', 'cmp r6,#0xe'],
  [0xcb4c0, 0xe3a0704a, 'Timeline::UI_OnSpriteEndFrame', 'mov r7,#0x4a: empty-cell component base'],
  [0xcc660, 0xe282204d, 'Timeline::PostRender', 'add r2,r2,#0x4d: room name y'],
  [0xcc66c, 0xe2411064, 'Timeline::PostRender', 'sub r1,r1,#0x64: room name x'],
  [0xcc6b4, 0xe282205d, 'Timeline::PostRender', 'add r2,r2,#0x5d: description y'],
  [0x512cc, 0xe2866cbe, 'Mission::onPressedComponent', 'add r6,r6,#0xbe00 (mask 0x9000be00: tabs, arrows, detail, back)'],
  [0x520b4, 0xe3530017, 'Mission::onReleasedComponent', 'cmp r3,#0x17: next page wraps past two pages'],
  [0x52b40, 0xe3500403, 'Mission::PostRender', 'cmp r0,#0x3000000: paper action 3'],
  [0x52bb4, 0xe2488056, 'Mission::PostRender', 'sub r8,r8,#0x56: tab label x'],
  [0x52bc0, 0xe286605a, 'Mission::PostRender', 'add r6,r6,#0x5a: tab label y'],
  [0x52688, 0xe3a030d8, 'Mission::CM_DrawAchievement', 'mov r3,#0xd8: gauge width 216'],
  [0x52664, 0xe3a02064, 'Mission::CM_DrawAchievement', 'mov r2,#0x64'],
  [0x52b80, 0xe28000cb, 'Mission::PostRender', 'add r0,r0,#0xcb: tab label text base'],
  [0x515ac, 0xe28000cc, 'Mission::CM_SetMissionInfo', 'add r0,r0,#0xcc: group label text base'],
  [0x52950, 0xe3a000c0, 'Mission::CM_DrawAchievement', 'mov r0,#0xc0: "Page" label'],
  [0x52350, 0xe3a01e66, 'Mission::onReleasedComponent', 'mov r1,#0x660 (+0xa = sound 0x66a)'],
  [0xd3bcc, 0xe3500402, 'ColEnd::PostRender', 'cmp r0,#0x2000000: paper action 2'],
  [0xd4250, 0xe3a01002, 'ColEnd::CE_TabInit', 'mov r1,#2: tab index of button 0xc'],
  [0xd4258, 0xe3a000c9, 'ColEnd::CE_TabInit', 'mov r0,#0xc9'],
  [0xd42fc, 0xe3a01000, 'ColEnd::CE_TabInit', 'mov r1,#0: tab index of button 0xa'],
  [0xd4308, 0xe3a000c7, 'ColEnd::CE_TabInit', 'mov r0,#0xc7'],
  [0xd42e4, 0xe3a01001, 'ColEnd::CE_TabInit', 'mov r1,#1: tab index of button 0xb'],
  [0xd42f0, 0xe3a000c8, 'ColEnd::CE_TabInit', 'mov r0,#0xc8'],
  [0xd4314, 0xe3a01003, 'ColEnd::CE_TabInit', 'mov r1,#3: tab index of button 9'],
  [0xd4320, 0xe3a000c6, 'ColEnd::CE_TabInit', 'mov r0,#0xc6'],
  [0xd3d00, 0xe3a0201e, 'ColEnd::CE_SetMissionInfo', 'mov r2,#0x1e: title buffer'],
  [0xd4768, 0xe3a0e008, 'ColEnd::onReleasedComponent', 'mov lr,#8: detail page id'],
];

test('instruction words of the four frames match the shipped binary', () => {
  for (const [va, w, sym, note] of PINS) assert.equal(word(va), w, `${sym} @0x${va.toString(16)} (${note})`);
});

test('the ports carry the constants those words encode', () => {
  assert.equal(MM_SND_CLOSE, 0x650 + 2); // MiniMap::onReleasedComponent @0xb42f4 / @0xb42f8
  assert.equal(MM_IMG_BASE, 0x88c); // MiniMap::LoadMiniMapImg @0xb41d8 (add r0,r1,#0x880 / add r0,r0,#0xc)
  assert.equal(TL_SND_CLOSE, 0x650 + 2); // Timeline::onReleasedComponent @0xcb928
  assert.equal(TL_SND_PAGE, 0x650 + 6); // @0xcb9b0
  assert.equal(MS_SND_CELL, 0x660 + 0xa); // Mission::onReleasedComponent @0x52350
  assert.equal(MS_TEXT_TAB, 0xcb); assert.equal(MS_TEXT_GROUP, 0xcc); assert.equal(MS_TEXT_PAGE, 0xc0);
  assert.deepEqual(CE_TAB_OF_COMP, { 9: 3, 0xa: 0, 0xb: 1, 0xc: 2 });
  assert.deepEqual(CE_TAB_TEXT, { 9: 0xc6, 0xa: 0xc7, 0xb: 0xc8, 0xc: 0xc9 });
});

test('the byte tables behind GOT-relative literals are the ports\' tables', () => {
  // Timeline: the five tab x offsets (GOT+0x4c0 -> 0xf2f44, s8) and the tab -> character bytes written by Init @0xcc91c-0xcc968
  assert.deepEqual([...bytesAt(0xf2f44, 5)].map((b) => (b > 127 ? b - 256 : b)), [...TL_TAB_X]);
  assert.deepEqual([1, 2, 0, 4, 6], [...TL_CHAR_OF_TAB]);
  // Mission / ColEnd: the action tables of the selected cell (@0xe4a90 / @0xe7d5c, indexed by the cell's action 0..5)
  assert.deepEqual([...bytesAt(0xe4a90, 6)], [...MS_PRESSED_ACTION]);
  assert.deepEqual([...bytesAt(0xe7d5c, 6)], [...CE_PRESSED_ACTION]);
});

/** Every B / BL target of the ARM code and every 32-bit data word that equals a function address (vtables, jump tables, function pointers). */
function referencedAddresses() {
  const targets = new Set();
  const text = SEGS[0];
  const code = elf.subarray(text.off, text.off + text.size);
  for (let i = 0; i + 4 <= code.length; i += 4) {
    const w = code.readUInt32LE(i);
    if (((w >>> 25) & 7) === 5) { // B / BL, any condition
      let imm = w & 0xffffff;
      if (imm & 0x800000) imm -= 0x1000000;
      targets.add(text.va + i + 8 + imm * 4);
    }
  }
  // the writable segment (.data.rel.ro vtables, .init_array, function pointers); the first segment holds .dynsym / exception tables, which list every function
  const words = new Set();
  const data = SEGS[1];
  for (let i = 0; i + 4 <= data.size; i += 4) words.add(elf.readUInt32LE(data.off + i) & ~1);
  return { targets, words };
}

test('the routines the ports do not carry have no caller in the binary (no B / BL, not in a vtable or data word)', () => {
  const { targets, words } = referencedAddresses();
  const DEAD = [
    [0xcba50, 'Timeline::TL_ReplaceComponent'], [0x519f4, 'Mission::CM_MoveCompotnent'], [0x52618, 'Mission::CM_MoveTab'],
    [0xd2dc8, 'ColEnd::CE_MovePage'], [0xd3ecc, 'ColEnd::CE_MoveCur'], [0xd2b88, 'ColEnd::CE_GetEnableEnding'],
  ];
  for (const [va, name] of DEAD) {
    assert.equal(targets.has(va), false, `${name} @0x${va.toString(16)} is a branch target`);
    assert.equal(words.has(va), false, `${name} @0x${va.toString(16)} is stored as a data word (vtable / table)`);
  }
  // control: routines that ARE called must show up (the scan finds BL targets and vtable slots)
  assert.equal(targets.has(0xcb2bc), true); // Timeline::TL_TimeSetPage
  assert.equal(words.has(0xcb658), true); // Timeline::onReleasedComponent (vtable slot +0x14)
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-costume-rows.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-costume-rows", async () => {
      const ROOT = __imp_0_ROOT;
      const contentBundle = __imp_1_contentBundle;
/** Pack-4 native-parity pins - CSV 12 (the costume table, `CSVData::Set_Costume @0x4e554`, pitch 0x14: two id bytes at +0 / +1 and the
 *  C strings +4 / +8 / +0xc / +0x10) behind `host.services.costumeRows` (src/game/rop4/costume-rows4.js): every one of the 54 rows is rebuilt
 *  from the served content bundle and compared with the raw VFS record df1594_0 it was decoded from (the gitignored analysis extract: the test
 *  names the missing file instead of passing silently). The rows are 9 characters x 6 slots: slot 0 = the default set. */


const RECORDS = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const MANIFEST = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const hex = (u8) => Buffer.from(u8).toString('hex');
const texts = (row) => row.filter((f) => f[0] === 't').map((f) => f[3]);
const bytesOfRow = (row) => row.filter((f) => f[0] === 'b').map((f) => (f[1] > 127 ? f[1] - 256 : f[1]));

function rawGroup(group) {
  const name = `df${ROP4_CSV_ASSET_BASE + group}_0`;
  assert.ok(fs.existsSync(MANIFEST), `the VFS manifest ${MANIFEST} is missing`);
  const entry = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).records.find((r) => r.name === name);
  assert.ok(entry, `${name} is not in the VFS manifest`);
  const prefix = String(entry.index).padStart(4, '0');
  const file = fs.existsSync(RECORDS) ? fs.readdirSync(RECORDS).find((f) => f.startsWith(`${prefix}-`)) : null;
  assert.ok(file, `raw CSV record ${name} (VFS index ${entry.index}) is missing under ${RECORDS}`);
  return decodeRoP4Catalog(new Uint8Array(fs.readFileSync(path.join(RECORDS, file))), group);
}

test('Set_Costume rows (group 12): all 54 rows x 4 strings equal the raw record bytes; the id bytes are (character, slot)', () => {
  const raw = rawGroup(12);
  assert.equal(raw.rows.length, ROP4_COSTUME_ROWS);
  const rows = createCostumeRows(contentBundle());
  assert.equal(rows.count, ROP4_COSTUME_ROWS);
  raw.rows.forEach((r, i) => {
    const t = texts(r);
    assert.equal(t.length, 4, `row ${i}: four strings`);
    for (let f = 1; f <= 4; f += 1) assert.equal(hex(rows.text(i, f)), t[f - 1], `row ${i} string ${f}`);
    assert.deepEqual(bytesOfRow(r), [Math.floor(i / 6), i % 6], `row ${i}: (character, slot)`);
  });
  assert.throws(() => rows.text(54, 1), RangeError);
  assert.throws(() => rows.text(0, 5), RangeError);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-csv-a.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-csv-a", async () => {
      const ROOT = __imp_0_ROOT;
      const contentBundle = __imp_2_contentBundle;
/** Pack-4 native-parity pins - the CSV rows of the Keyword / ProfileBase / CollectDetail frames: the rows src/game/rop4/csvrows4-a.js builds from the
 *  served content bundle (public/assets4/content.json) equal, byte for byte, the rows the SHIPPED CSVData loaders leave in guest memory
 *  (tools/rop-audit/rop4-notebook-a-csv.py -> tests/fixtures/rop4-parity-notebook-a/csv-rows.json), and the shipped text buffers never overflow. */


const native = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-a', 'csv-rows.json'), 'utf8'));
const hex = (b) => Buffer.from(b).toString('hex');
const rowsA = createCsvRowsA(contentBundle());
const rows = createCsvRows(contentBundle());

test('keyword rows equal the Set_Keyword rows (CSVData+0x34)', () => {
  assert.equal(rowsA.keywordCount, native.keyword.length);
  for (let i = 0; i < native.keyword.length; i += 1) {
    const r = rowsA.keyword(i);
    const n = native.keyword[i];
    assert.deepEqual([r.b0, r.b1, r.b2, r.b3, r.b4], n.b, `keyword ${i} bytes`);
    assert.equal(hex(r.subject), n.subject, `keyword ${i} subject`);
    assert.equal(hex(r.desc), n.desc, `keyword ${i} description`);
  }
});

test('profile rows equal the Set_CharListData rows (CSVData+0x20)', () => {
  assert.equal(rowsA.profileCount, native.profile.length);
  for (let i = 0; i < native.profile.length; i += 1) {
    const r = rowsA.profile(i);
    const n = native.profile[i];
    assert.deepEqual([r.b0, r.b1, r.pic], [n.b0, n.b1, n.pic], `profile ${i} bytes`);
    assert.equal(hex(r.subject), n.subject, `profile ${i} subject`);
    assert.equal(hex(r.desc), n.desc, `profile ${i} description`);
  }
});

test('character names, ending, mission and room rows equal the shipped rows', () => {
  assert.equal(rowsA.charCount, native.char.length);
  for (let i = 0; i < native.char.length; i += 1) assert.equal(hex(rowsA.charName(i)), native.char[i].name, `char ${i}`);
  assert.equal(rowsA.endingCount, native.ending.length);
  for (let i = 0; i < native.ending.length; i += 1) {
    const r = rowsA.ending(i);
    const n = native.ending[i];
    assert.deepEqual([r.b0, r.b1, r.scene], [n.b0, n.b1, n.scene], `ending ${i} bytes`);
    for (const k of ['title', 'label', 'desc', 'hint']) assert.equal(hex(r[k]), n[k], `ending ${i} ${k}`);
  }
  assert.equal(rowsA.missionCount, native.mission.length);
  for (let i = 0; i < native.mission.length; i += 1) {
    const r = rowsA.mission(i);
    const n = native.mission[i];
    assert.equal(r.group, n.group, `mission ${i} group`);
    assert.equal(hex(r.title), n.title, `mission ${i} title`);
    assert.equal(hex(r.desc), n.desc, `mission ${i} description`);
  }
  for (let i = 0; i < native.room.length; i += 1) assert.equal(hex(rows.room(i).name), native.room[i].name, `room ${i}`);
});

/** The Keyword frame's text buffers are 10 / 20 / 20 bytes (newArrFunc @0xa58c4-0xa58e0) filled with strcat; the ProfileBase line is 20 bytes
 *  (memset 0x14 @0xc4660) and the CollectDetail title 50 bytes (memset 0x32 @0x53580). No shipped row overflows one of them. */
test('the shipped text buffers never overflow with the shipped catalog', () => {
  let maxSubject = 0;
  let maxRoomLine = 0;
  for (const k of native.keyword) {
    maxSubject = Math.max(maxSubject, k.subject.length / 2);
  }
  for (let i = 0; i < native.keyword.length; i += 1) {
    const r = rowsA.keyword(i);
    maxRoomLine = Math.max(maxRoomLine, rows.room(r.b2).name.length + 1 + rowsA.charName(r.b0).length); // "room/character"
  }
  assert.ok(maxSubject < 20, `keyword subject ${maxSubject} bytes (+ NUL) must fit the 20-byte buffer [0x90]`);
  assert.ok(maxRoomLine < 20, `keyword room line ${maxRoomLine} bytes must fit the 20-byte buffer [0x94]`);
  for (let i = 0; i < native.profile.length; i += 1) {
    const p = rowsA.profile(i);
    assert.ok(3 + p.subject.length < 20, `profile ${i}: "NN." + subject must fit the 20-byte line buffer`);
  }
  for (let i = 0; i < native.keyword.length; i += 1) assert.ok(4 + rowsA.keyword(i).subject.length < 50, `keyword ${i} title must fit the 50-byte CollectDetail buffer`);
  for (let i = 0; i < native.mission.length; i += 1) assert.ok(3 + rowsA.mission(i).title.length < 50, `mission ${i} title must fit the 50-byte buffer`);
  for (let i = 0; i < native.ending.length; i += 1) assert.ok(3 + rowsA.ending(i).title.length < 50, `ending ${i} title must fit the 50-byte buffer`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-csv.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-csv", async () => {
      const ROOT = __imp_0_ROOT;
      const contentBundle = __imp_3_contentBundle;
/** Pack-4 native-parity pins - the CSV rows of the collection frames (src/game/rop4/csvrows4.js): the frames draw the CP949 bytes the
 *  shipped CSVData stores (`Set_Text` copies the record's bytes into the `char*` fields the draw calls take), but the served content bundle
 *  keeps the strings decoded. Every row of the six tables the Timeline / MiniMap / ColEnd / Mission frames read is rebuilt from the bundle
 *  and compared with the raw VFS record it was decoded from (field offsets: CSVData::Set_* RAM structs, pitches 0x18 chars / endings,
 *  12 missions / timeline / rooms, 8 goals). The raw records are the gitignored analysis extract: the test names the missing file instead of
 *  passing silently. */


const RECORDS = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const MANIFEST = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');

/** The raw record df<1582 + group>_0: the VFS manifest gives its record index (the indices are not contiguous: df1590_0 is 656), the file name its prefix. */
function rawGroup(group) {
  const name = `df${ROP4_CSV_ASSET_BASE + group}_0`;
  assert.ok(fs.existsSync(MANIFEST), `the VFS manifest ${MANIFEST} is missing`);
  const entry = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).records.find((r) => r.name === name);
  assert.ok(entry, `${name} is not in the VFS manifest`);
  const prefix = String(entry.index).padStart(4, '0');
  const file = fs.existsSync(RECORDS) ? fs.readdirSync(RECORDS).find((f) => f.startsWith(`${prefix}-`)) : null;
  assert.ok(file, `raw CSV record ${name} (VFS index ${entry.index}) is missing under ${RECORDS}`);
  return decodeRoP4Catalog(new Uint8Array(fs.readFileSync(path.join(RECORDS, file))), group);
}

const hex = (u8) => Buffer.from(u8).toString('hex');
const texts = (row) => row.filter((f) => f[0] === 't').map((f) => f[3]);
const bytesOfRow = (row) => row.filter((f) => f[0] === 'b').map((f) => (f[1] > 127 ? f[1] - 256 : f[1]));
const shorts = (row) => row.filter((f) => f[0] === 's').map((f) => f[1]);

const rows = createCsvRows(contentBundle());

test('Set_Room rows (group 9): map id byte, name bytes, marker s16 pair', () => {
  const raw = rawGroup(9);
  assert.equal(raw.rows.length, 75);
  raw.rows.forEach((r, i) => {
    const row = rows.room(i);
    assert.equal(row.mapId, r[0][1] & 0xff, `room ${i} map id`);
    assert.equal(hex(row.name), texts(r)[0], `room ${i} name`);
    assert.deepEqual([row.markerX, row.markerY], shorts(r), `room ${i} marker`);
  });
});

test('Set_Goal rows (group 10): title and description bytes', () => {
  const raw = rawGroup(10);
  assert.equal(raw.rows.length, 94);
  raw.rows.forEach((r, i) => {
    assert.deepEqual([hex(rows.goal(i).title), hex(rows.goal(i).dsc)], texts(r), `goal ${i}`);
  });
});

test('Set_TimeLine rows (group 8): room index, description bytes, link s16', () => {
  const raw = rawGroup(8);
  assert.equal(raw.rows.length, 262);
  raw.rows.forEach((r, i) => {
    const row = rows.timeline(i);
    assert.equal(row.roomIdx, bytesOfRow(r)[0], `timeline ${i} room`);
    assert.equal(hex(row.dsc), texts(r)[0], `timeline ${i} dsc`);
    assert.equal(row.link, shorts(r)[0], `timeline ${i} link`);
  });
});

test('Set_Mission rows (group 7): title bytes and group byte', () => {
  const raw = rawGroup(7);
  assert.equal(raw.rows.length, 24);
  raw.rows.forEach((r, i) => {
    const row = rows.mission(i);
    assert.equal(hex(row.title), texts(r)[0], `mission ${i} title`);
    assert.equal(hex(row.dsc), texts(r)[1], `mission ${i} dsc`);
    assert.equal(row.group, bytesOfRow(r)[0], `mission ${i} group`);
  });
});

test('Set_Ending rows (group 6): type, category and title bytes', () => {
  const raw = rawGroup(6);
  assert.equal(raw.rows.length, 40);
  raw.rows.forEach((r, i) => {
    const row = rows.ending(i);
    assert.deepEqual([row.type, row.category], bytesOfRow(r), `ending ${i} type / category`);
    assert.equal(hex(row.title), texts(r)[0], `ending ${i} title`);
  });
});

test('Set_CharData rows (group 3): the name bytes', () => {
  const raw = rawGroup(3);
  assert.equal(raw.rows.length, 9);
  raw.rows.forEach((r, i) => assert.equal(hex(rows.char(i).name), texts(r)[1], `char ${i} name (the fifth field: blood, name, job, talent)`));
});

test('encodeCp949 is the inverse of the CP949 decoder over the whole table range', () => {
  assert.equal(hex(encodeCp949('소각로')), 'bcd2b0a2b7ce');
  assert.equal(hex(encodeCp949('A;1.')), '413b312e');
  assert.throws(() => encodeCp949('\u{1f600}'), RangeError);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-oppaint-a.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-oppaint-a", async () => {
/** The draw-list painter (src/ui/rop4/oppaint.js) draws a SINGLE image (GrpMgr::LoadGbm: SDKImage::initFromGlobalResource, recorded by the oracle
 *  and the frames as `child: null`) from child 0 of its container - the same pixels as an explicit child 0 - instead of failing on the missing
 *  child (the CharMenu portrait, the Keyword gauge, the ProfileBase portraits, the CollectDetail pictures are all single images). */


const op = (child) => ({ op: 'region', rec: 'df2185_0', child, sx: 0, sy: 0, w: 4, h: 4, t: 0, x: 10, y: 10, anchor: 9, alpha: 0xff, mode: 0 });

test('child: null paints child 0 of the container', () => {
  const assets = nodeAssets();
  const a = createOpPainter({ assets });
  const b = createOpPainter({ assets });
  a.paintOps([op(null)]);
  b.paintOps([op(0)]);
  assert.deepEqual(Array.from(a.fb.data), Array.from(b.fb.data));
  assert.ok(a.fb.data.some((v) => v !== 0), 'the gauge head image has visible pixels');
});

test('an undefined child is a single image as well; a real child index is untouched', () => {
  const assets = nodeAssets();
  const a = createOpPainter({ assets });
  const b = createOpPainter({ assets });
  a.paintOps([op(undefined)]);
  b.paintOps([op(0)]);
  assert.deepEqual(Array.from(a.fb.data), Array.from(b.fb.data));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-notebook-wiring-a.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-notebook-wiring-a", async () => {
      const ROOT = __imp_0_ROOT;
/** The collection / notebook frames in the LIVE front-end runtime (src/ui/rop4/frontend.js + collect-device.js): the shipped frame objects are
 *  created instead of ExternalFrame placeholders, every art / image they draw is preloaded, the device seams read and write the front-end
 *  device's Common lanes, and a session hub -> keyword -> detail -> profile -> back is driven through the mirror zones (the page's own input
 *  path) and painted through the 565 draw-list painter (child: null single images included). */


const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', p), 'utf8'));

async function session() {
  const content = await fetchJson('assets4/content.json');
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } };
  const lanes = emptyCommonLanes4();
  lanes.charMirror[0] = 0b01_01_00_00; // characters 0 and 1 collected
  lanes.keyword[0] = 0b01_10_01_10; // keywords 0..3: new, read, new, read
  lanes.profile[0] = 0b01_10_01_00; // profiles 0..2: new, read, new
  saveRoP4Profile(storage, { options: loadRoP4Profile(storage).options, endings: new Array(11).fill(0), common: encodeCommon4(lanes) });
  const device = createRoP4Device({ storage, content, encode: (s) => encodeCp949(s) });
  device.fs.loadCommonDGameData();
  const services = createCollectServices({ device, content });
  const fe = await createFrontEnd({ fetchJson, root: 'assets4', services });
  return { fe, device, storage, content };
}

const tick = (fe, n = 1) => { for (let i = 0; i < n; i += 1) fe.tick(); };
function tapLabel(fe, label, n = 1) {
  const e = mirrorEntries(fe.frame).filter((z) => z.label === label)[0];
  assert.ok(e, `a ${label} zone on ${fe.frameName} (${mirrorEntries(fe.frame).map((z) => z.label).join(', ')})`);
  const x = e.rect.x + (e.rect.w >> 1);
  const y = e.rect.y + (e.rect.h >> 1);
  fe.pointer('press', x, y); tick(fe, 2); fe.pointer('release', x, y);
  tick(fe, n);
}

test('the collection frames are the shipped frame objects (no ExternalFrame), every art of them preloaded', async () => {
  const { fe } = await session();
  assert.deepEqual(fe.missing, [], 'nothing the frames draw is missing from the preload');
  fe.start(0);
  tick(fe, 6);
  assert.equal(fe.frameName, 'MenuFrame');
  for (const [id, name] of [[4, 'CharMenu'], [5, 'ProfileBase'], [6, 'CollectDetail'], [7, 'Keyword'], [8, 'ColEnd'], [9, 'Mission']]) {
    fe.host.cGVar.fc = 7; // CollectDetail reads its caller from cGVar[0xc]
    const f = fe.host.factories[id](fe.host, id);
    assert.equal(f.constructor.name, name, `frame ${id}`);
  }
});

test('hub -> keyword -> cell -> detail -> next entry -> back -> close, driven through the mirror zones and painted', async () => {
  const { fe, device } = await session();
  const rgba = new Uint8ClampedArray(400 * 240 * 4);
  fe.start(0);
  tick(fe, 6);
  fe.host.changeFrame(2, 4);
  tick(fe, 60);
  assert.equal(fe.frameName, 'CharMenu');
  fe.paint(rgba);
  tapLabel(fe, '키워드', 30);
  assert.equal(fe.frameName, 'Keyword', 'comp 5 of the hub is ChangeFrame(5, 7)');
  fe.paint(rgba);
  tapLabel(fe, '항목 2', 4);
  tapLabel(fe, '항목 2', 30);
  assert.equal(fe.frameName, 'CollectDetail', 'the selected cell tapped again opens the detail (ChangeFrame(2, 6))');
  fe.paint(rgba);
  assert.equal(device.lanes.keyword[0], 0b01_10_01_10, 'keyword 1 was already read: the bank is unchanged');
  tapLabel(fe, '다음 항목', 4);
  assert.equal(fe.frame.caller(), 7);
  fe.paint(rgba);
  tapLabel(fe, '돌아가기', 30);
  assert.equal(fe.frameName, 'Keyword', 'the back zone is ReturnFrame onto the keyword list');
  tapLabel(fe, '프로필', 60);
  assert.equal(fe.frameName, 'CharMenu', 'comp 4 of the keyword frame is ChangeFrame(5, 4): SetSecondState onto the hub (frame 4)');
  tapLabel(fe, '프로필', 80);
  assert.equal(fe.frameName, 'ProfileBase', 'the hub profile button (comp 9) slides the paper out, then ChangeFrame(2, 5)');
  fe.paint(rgba);
  tapLabel(fe, '프로필 1', 4);
  tapLabel(fe, '프로필 1', 30);
  assert.equal(fe.frameName, 'CollectDetail', 'a profile cell tapped twice opens its detail (caller 5)');
  assert.equal(fe.host.cGVar.fc, 5);
  assert.equal(device.lanes.profile[0], 0b10_10_01_00, 'profile 0 is read now: the cell wrote 1 (@0xc3f74), the detail page marks it 2 (SetSwitchProfile(id, 2) @0x53f50)');
  tapLabel(fe, '닫기', 30);
  assert.equal(fe.frameName, 'MenuFrame', 'close is TopState (4, 2): back on the bottom frame');
});

test('FS_SaveCommonDGameData persists the lanes the frames wrote; a seen mark alone never touches the file', async () => {
  const { fe, device, storage } = await session();
  const before = JSON.stringify(loadRoP4Profile(storage).common);
  fe.start(0);
  tick(fe, 6);
  fe.host.game.setSwitchKeyword(4, 2); // keyword 4: locked -> read (GameData::SetSwitchKeyword @0x90494)
  assert.equal(JSON.stringify(loadRoP4Profile(storage).common), before, 'a seen mark alone is an in-memory write');
  fe.host.fs.saveCommonDGameData();
  assert.notEqual(JSON.stringify(loadRoP4Profile(storage).common), before, 'the Common record was rewritten from the lanes');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-checkobject.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-room-checkobject", async () => {
/** Cursor::CheckObject @0x5ea0c against the ARM code (tools/rop-audit/rop4-room-cpu.py
 *  checkobj): random colAni / zone / door object bits, cursor points around the object rects;
 *  the cursor block (event cell, style byte, SetBeforeCursor / ChangeFootCursor cells) after the
 *  call must match src/game/rop4/checkobject4.js byte for byte.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'checkobject-vectors.json'), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
const mapByFile = new Map(mapsJson.maps.map((e) => [Number(/^df(\d+)_0$/.exec(e.name)[1]), e.map]));

const defCache = new Map();
function loadDef(id) {
  if (defCache.has(id)) return defCache.get(id);
  let def = null;
  for (const dir of ['defs', path.join('rest', 'defs')]) {
    const f = path.join(A4, dir, `df${id}_0.json`);
    if (fs.existsSync(f)) {
      def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(JSON.parse(fs.readFileSync(f, 'utf8')).payloadB64, 'base64')));
      break;
    }
  }
  defCache.set(id, def);
  return def;
}

test('rop4 parity room checkobject: the cursor hit scan matches the ARM code', () => {
  let steps = 0; const kinds = {};
  for (const c of V.cases) {
    if (c.error) continue;
    const tables = buildObjectTables4(mapByFile.get(c.mapFile));
    const game = {};
    extendRoP4State(game);
    c.bits.showCol.forEach((v, i) => setObjSwitch4(game, 0x38d, objectBit4(c.mapFile, 20, i), v));
    c.bits.motCol.forEach((v, i) => setObjMotion4(game, 0x550, objectBit4(c.mapFile, 20, i), v));
    c.bits.zone.forEach((v, i) => setObjSwitch4(game, 0x1131, objectBit4(c.mapFile, 40, i), v));
    c.bits.doorExist.forEach((v, i) => setObjSwitch4(game, 0x1598, objectBit4(c.mapFile, 10, i), v));
    c.bits.doorState.forEach((v, i) => setObjSwitch4(game, 0x14b6, objectBit4(c.mapFile, 10, i), v));
    const rt = createObjects4({ colAni: tables.colAni, ncolAni: tables.ncolAni, counts: tables.counts, bits: objectBitsFor4(game, c.mapFile) });
    const ctx = { tables, game, mapFile: c.mapFile, rt, defOf: (kind, imgIdx) => loadDef((kind === 1 ? 938 : 1361) + imgIdx) };
    for (const [si, s] of c.steps.entries()) {
      const blk = cursor4FromHex(s.before);
      const r = checkObject4(blk, ctx);
      assert.equal(cursor4ToHex(blk, 0x110), s.after, `scene ${c.scene} step ${si} (${s.x},${s.y})`);
      kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
      steps += 1;
    }
  }
  void cw16;
  assert.ok(steps > 800, `${steps} steps`);
  for (const k of ['gate', 'door', 'colAni', 'zone', 'none']) assert.ok(kinds[k] > 10, `${k} hit ${kinds[k]}x`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-mapimg.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-room-mapimg", async () => {
/** RoP4 Map::DrawBgi @0xa97b8 and Map::DrawMapImg @0xa92f0 parity: the room-photo
 *  clip rectangle (view offset, scroll position, shake clipped against the scroll
 *  range, negative-reverse effect) replayed against the ORIGINAL ARM routines with
 *  GrpMgr::DrawEffectClip / setColor / DrawFillRect recorded
 *  (tools/rop-audit/rop4-room-cpu.py mapimg).
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'mapimg-vectors.json'), 'utf8'));

test('rop4 parity room mapimg: DrawBgi fill and DrawMapImg clip rect for every sampled camera', () => {
  for (const [ci, c] of V.cases.entries()) {
    const fx = camera4FromBlock(createRoP4CameraFx(), Buffer.from(c.before, 'hex'));
    const map = { imgW: c.imgW, imgH: c.imgH, bgColor: c.bgColor };
    assert.deepEqual(drawBgi4(fx, map), c.bgi, `case ${ci} bgi`);
    assert.deepEqual(drawMapImg4(fx, map), c.mapImg, `case ${ci} mapImg img=${c.imgW}x${c.imgH}`);
    const mapAfter = Buffer.from(c.mapAfter, 'hex');
    assert.equal(map.lastCamX & 0xffff, mapAfter.readUInt16LE(0x7c), `case ${ci} map+0x7c`);
    assert.equal(map.lastCamY & 0xffff, mapAfter.readUInt16LE(0x7e), `case ${ci} map+0x7e`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-objset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-room-objset", async () => {
/** The object script writers against the ARM code (tools/rop-audit/rop4-room-cpu.py objset):
 *  Objects::SetEvtObjectSetShow @0xbc82c / SetEvtObjectSetMotion @0xbca88 / SetEvtDoorState
 *  @0xbc078 / SetEvtDoorExist @0xbbf8c. After every call the GameData lane bytes that changed and
 *  the live colAni / ncolAni records must match `applyObjShow4` / `applyObjMotion4` /
 *  `applyDoorBit4` (src/game/rop4/objstate4.js) over the decoded map tables.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'objset-vectors.json'), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
const mapByFile = new Map(mapsJson.maps.map((e) => [Number(/^df(\d+)_0$/.exec(e.name)[1]), e.map]));

const LANE_LEN = { 0x38d: 450, 0xc59: 225, 0x10c0: 113, 0x1131: 900, 0x14b6: 225, 0x1598: 225, 0x550: 1800, 0xd3b: 900 };

function lanes(game) {
  const img = {};
  for (const [base, n] of Object.entries(LANE_LEN)) {
    // InitGameData @0x93810: the ncol / par / zone show and door exist lanes start 0xff
    img[base] = new Uint8Array(n).fill(ROP4_OBJ_LANE_DEFAULT_ON.has(Number(base)) ? 0xff : 0);
  }
  for (const [key, v] of game.objSwitch4) {
    const [b, bit] = key.split(':');
    const m = 1 << (bit & 7);
    img[Number(b)][bit >> 3] = v ? img[Number(b)][bit >> 3] | m : img[Number(b)][bit >> 3] & ~m;
  }
  for (const [key, v] of game.objMotion4) {
    const [b, idx] = key.split(':');
    const i = Number(idx);
    const old = img[Number(b)][i >> 1];
    img[Number(b)][i >> 1] = (i & 1) === 0 ? (old & 0x0f) | ((v & 0xf) << 4) : (old & 0xf0) | (v & 0xf);
  }
  return img;
}

const recFields = (hex, i) => {
  const b = Buffer.from(hex.slice(i * 56, i * 56 + 56), 'hex');
  return { show: b[0xa], action: b[0x16], dir: b[0x17], stop: b[0x18], frame: b[0x19] };
};

test('rop4 parity room objset: SetEvt* writers touch the same GameData bits and live records', () => {
  let ops = 0; let writes = 0;
  for (const c of V.cases) {
    if (c.error) continue;
    const decoded = mapByFile.get(c.mapFile);
    const tables = buildObjectTables4(decoded);
    assert.deepEqual([...tables.counts], c.counts);
    assert.deepEqual([...tables.colAni.map((r) => r.evtIdx)], c.evts.col, `scene ${c.scene} colAni evt ids`);
    assert.deepEqual([...tables.zoneEvts], c.evts.zone, `scene ${c.scene} zone evt ids`);
    assert.deepEqual([...tables.doorEvts], c.evts.door, `scene ${c.scene} door evt ids`);
    const game = {};
    extendRoP4State(game);
    const rt = createObjects4({ colAni: tables.colAni, ncolAni: tables.ncolAni, counts: tables.counts, bits: objectBitsFor4(game, c.mapFile) });
    let prev = lanes(game);
    c.ops.forEach((o, oi) => {
      const [name, ...a] = o.op;
      const where = `scene ${c.scene} op ${oi} ${JSON.stringify(o.op)}`;
      if (name === 'show' && a[0] === 4) applyDoorBit4(game, tables, c.mapFile, 0x14b6, a[1], a[2] === 1 ? 1 : 0); // door path @0xbc990
      else if (name === 'show') applyObjShow4(game, tables, rt, c.mapFile, a[0], a[1], a[2] === 1 ? 1 : 0);
      else if (name === 'motion') applyObjMotion4(game, tables, rt, c.mapFile, a[0], a[1], a[2], a[3]);
      else if (name === 'doorState') applyDoorBit4(game, tables, c.mapFile, 0x14b6, a[0], a[1]);
      else applyDoorBit4(game, tables, c.mapFile, 0x1598, a[0], a[1]);
      const cur = lanes(game);
      const diff = [];
      for (const base of Object.keys(cur)) {
        for (let i = 0; i < cur[base].length; i += 1) if (cur[base][i] !== prev[base][i]) diff.push([Number(base), i, cur[base][i]]);
      }
      prev = cur;
      assert.deepEqual(diff, o.diff, `${where}: GameData lane diff`);
      rt.col.forEach((r, i) => {
        const n = recFields(o.col, i);
        assert.deepEqual({ show: r.show, action: r.action & 0xff, dir: r.dir & 0xff, stop: r.stop & 0xff, frame: r.frame & 0xff }, n, `${where} col[${i}]`);
      });
      rt.ncol.forEach((r, i) => {
        const n = recFields(o.ncol, i);
        assert.deepEqual({ show: r.show, action: r.action & 0xff, dir: r.dir & 0xff, stop: r.stop & 0xff, frame: r.frame & 0xff }, n, `${where} ncol[${i}]`);
      });
      ops += 1;
      if (diff.length) writes += 1;
    });
  }
  assert.ok(ops > 500 && writes > 100, `${ops} ops, ${writes} with lane writes`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-prims.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-room-prims", async () => {
/** RoP4 room primitives parity: GrpMgr::MaskShape @0x9ddf0 (the zoom / flash-light
 *  spotlight) and GrpMgr::ProcPixelBlending @0x9bd18 replayed against the ORIGINAL
 *  ARM code on a real 400x240 RGB565 surface (tools/rop-audit/rop4-room-cpu.py
 *  prims). The fill primitives themselves (SDKGraphics::fillRect @0x68080 / @0x68224,
 *  DrawFillRectBlendingAlphaRGB @0x9c970) are pinned by
 *  tests/rop4-parity-primitives.test.js against the same module.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'prims-vectors.json'), 'utf8'));

function noise(seed, fb) {
  let s = (seed >>> 0) || 1;
  for (let i = 0; i < fb.px.length; i += 1) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    fb.px[i] = s >>> 16;
  }
}

test('rop4 parity room prims: ProcPixelBlending over the 18-mode table', () => {
  for (const [s, d, mode, alpha, want] of V.blend) {
    assert.equal(procPixelBlending4(s, d, mode, alpha), want, `blend src=${s.toString(16)} dst=${d.toString(16)} mode=${mode} alpha=${alpha}`);
  }
});

test('rop4 parity room prims: MaskShape spotlight reproduces the native framebuffer byte for byte', () => {
  for (const c of V.mask) {
    const fb = createSurface4(400, 240);
    noise(c.seed, fb);
    const ret = maskShape4(fb, c.cx, c.cy, 0, c.radius);
    assert.equal(ret ? 1 : 0, c.ret, `ret cx=${c.cx} cy=${c.cy} r=${c.radius}`);
    const sha = crypto.createHash('sha256').update(Buffer.from(fb.px.buffer, fb.px.byteOffset, fb.px.byteLength)).digest('hex');
    assert.equal(sha, c.sha256, `MaskShape cx=${c.cx} cy=${c.cy} r=${c.radius}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-room-wired.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-room-wired", async () => {
/** The live boot paint runs `Map::DrawMap @0xa9dfc` (roompaint.js): the room
 *  photo sits inside the 360x240 GameFrame at (viewX - curX, viewY - curY),
 *  the 40 px right strip and the DrawTape pillars stay black, and the camera
 *  latches (covered / mapDelete) clear the room exactly as the native early
 *  returns do. The raster itself is pinned byte-for-byte against the ARM code
 *  by rop4-parity-room-frames / -drawmap / -mapimg / -prims.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));

async function paint(mutate) {
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const frames = [];
    const ctx = {
      set strokeStyle(_v) {}, set fillStyle(_v) {}, set globalAlpha(_v) {},
      save() {}, restore() {}, strokeRect() {}, fillRect() {}, fillText() {},
      measureText: (ch) => ({ width: ch.codePointAt(0) > 0xff ? 10 : 7 }),
      putImageData(img) { frames.push(Uint8ClampedArray.from(img.data)); },
      // a canvas reads back what was last put (the tone / mosaic pass is a read-modify-write)
      getImageData: (x, y, w, h) => ({
        width: w, height: h, data: frames.length ? Uint8ClampedArray.from(frames[frames.length - 1]) : new Uint8ClampedArray(w * h * 4),
      }),
    };
    const canvas = { width: 0, height: 0, getContext: () => null };
    await createRoP4Boot({ fetchJson, canvas });
    canvas.getContext = () => ctx;
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    if (mutate) mutate(boot.session.game.cameraFx4, boot);
    const report = await boot.paintSceneFrame({});
    return { report, px: frames[0], last: frames[frames.length - 1], boot };
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
}

const at = (px, x, y) => [px[(y * 400 + x) * 4], px[(y * 400 + x) * 4 + 1], px[(y * 400 + x) * 4 + 2]];

test('rop4 room wired: a 324-wide photo is centred in the 360x240 frame (InitVar @0xa7a04), bars stay black', async () => {
  const { report, px } = await paint();
  assert.deepEqual(report.bg.placedAt, { x: 18, y: 0 });
  assert.equal(report.camera.view.w, 324);
  assert.equal(report.camera.view.x, 18);
  const black = (x, y) => at(px, x, y).every((v) => v === 0);
  for (const y of [0, 60, 119, 239]) {
    for (const x of [0, 9, 17, 342, 359, 360, 380, 399]) assert.ok(black(x, y), `bar pixel ${x},${y}`);
  }
  const scene = await fetchJson(`images/${report.bg.asset}.json`);
  const photo = expandStagedChild(scene.children[0]);
  let same = 0; let total = 0;
  for (let y = 0; y < 240; y += 7) {
    for (let x = 0; x < 324; x += 5) {
      const o = (y * 324 + x) * 4;
      if (photo[o + 3] === 0) continue;
      total += 1;
      const got = at(px, 18 + x, y);
      if (got[0] === photo[o] && got[1] === photo[o + 1] && got[2] === photo[o + 2]) same += 1;
    }
  }
  assert.ok(total > 300 && same / total > 0.9, `photo pixels land at +18: ${same}/${total} (the rest are object sprites)`);
});

test('rop4 room wired: covered / mapDelete latches draw the black clear and no room (DrawMap @0xa9e90)', async () => {
  for (const cell of ['covered', 'fadeDark']) {
    const { report, px } = await paint((fx) => { fx[cell] = 1; });
    assert.equal(report.camera.hidesRoom, true);
    assert.equal(report.spritesPainted, 0);
    let lit = 0;
    for (let i = 0; i < 400 * 240; i += 1) if (px[i * 4] | px[i * 4 + 1] | px[i * 4 + 2]) lit += 1;
    assert.equal(lit, 0, `${cell}: whole surface black`);
  }
});

test('rop4 room wired: the fade arm (state 13) blends the fade colour over the GameFrame only', async () => {
  const base = await paint();
  const faded = await paint((fx) => { fx.state = 13; fx.fadePct = 0; fx.fadeColor = 0xff0000; });
  // @0xaa25c: fill alpha = 100 - pct (a raw 8-bit alpha, 100/255) through DrawFillRectAlphaRGB
  const [r, g, b] = at(base.px, 100, 100);
  const fb = createSurface4(1, 1);
  fb.px[0] = pack565v4(r, g, b);
  fillRectAlpha4(fb, 0, 0, 1, 1, ((100 << 24) | 0xff0000) >>> 0);
  const v = fb.px[0];
  const want = [((v >> 11) << 3) | ((v >> 11) >> 2), (((v >> 5) & 63) << 2) | (((v >> 5) & 63) >> 4), ((v & 31) << 3) | ((v & 31) >> 2)];
  assert.deepEqual(at(faded.px, 100, 100), want);
  assert.notDeepEqual(at(faded.px, 100, 100), at(base.px, 100, 100));
  assert.deepEqual(at(faded.px, 380, 100), at(base.px, 380, 100), 'the strip outside the frame is untouched');
});

test('rop4 room wired: the pTone / mosaic layer of EventMgr::PostRender (@0x8a55c / @0x8a5e4) lands over the frame', async () => {
  const base = await paint();
  assert.deepEqual(base.last, base.px, 'no tone, no mosaic: the frame is untouched');
  // pTone: black at 50 % over the GameFrame only (the 40 px strip outside it stays as it was)
  const toned = await paint((fx, boot) => {
    const lane = boot.session.game.evtFx4;
    lane.w8(0x75c, 1); lane.w16(0x75e, 50); lane.w32(0x760, 0x000000);
  });
  const [r, g, b] = at(base.px, 100, 100);
  const fb = createSurface4(1, 1);
  fb.px[0] = pack565v4(r, g, b);
  fillRectAlpha4(fb, 0, 0, 1, 1, ((Math.floor(50 * 255 / 100) << 24) | 0) >>> 0); // UM_change255Alpha(50) = 127
  const v = fb.px[0];
  const want = [((v >> 11) << 3) | ((v >> 11) >> 2), (((v >> 5) & 63) << 2) | (((v >> 5) & 63) >> 4), ((v & 31) << 3) | ((v & 31) >> 2)];
  assert.deepEqual(at(toned.last, 100, 100), want);
  assert.deepEqual(at(toned.last, 380, 100), at(base.px, 380, 100), 'the strip outside the 360 px GameFrame is untouched');
  // mosaic: block 100 -> every 100x100 cell of the frame is ONE colour
  const mosaic = await paint((fx, boot) => { boot.session.game.evtFx4.w8(0x774, 100); });
  const colours = new Set();
  for (let x = 0; x < 100; x += 1) colours.add(at(mosaic.last, x, 0).join(','));
  assert.equal(colours.size, 1, 'a mosaic cell is a single sampled colour');
  assert.ok(new Set([at(mosaic.last, 5, 5).join(','), at(mosaic.last, 150, 5).join(','), at(mosaic.last, 250, 150).join(',')]).size > 1);
});

// [P4-C28] op89's wipe on the live boot paint: the slot's art is fetched, the fill stops at the sprite width and Map::DrawMap's cover
// arm (@0xaa43c-@0xaa5d0) draws the edge sprite; GameFrame::PreRender @0x96664 clears the 40 px strip after the room. Pixel identity
// with the original is pinned by tests/rop4-parity-room-drawmap.test.js; this file proves the boot wiring.
const COVER_RECEIPT = { slot: 0x28, def: 'df1528_0', image: 'df1492_0', width: 58 };
const black = (px, x, y) => at(px, x, y).every((v) => v === 0);
const same = (a, b, x, y) => at(a, x, y).join() === at(b, x, y).join();

test('rop4 room wired [P4-C28]: a left wipe (op89 out, kind 2) fills to the sprite width 58 and draws the edge sprite', async () => {
  const base = await paint();
  assert.equal(base.report.cover, null, 'no wipe: no slot sprite');
  const wipe = await paint((fx, boot) => {
    cam4.setEffCover4(fx, boot.session.cameraEnv4(), true, 2, 5); // SetEffCoverOut(count 5, kind 2) @0xa7e14
    assert.deepEqual([fx.state, fx.coverLoaded, fx.coverFrame, fx.step], [5, 1, 0, 64], 'state 5, the slot loaded (frame byte 0), step 324 / 5');
    fx.zoomPhase = 2; // the third frame of the ramp: c = 2, prod = 128
    fx.coverFrame = 1; // the slot's second sequence (the glow line)
  });
  assert.deepEqual(wipe.report.cover, { ...COVER_RECEIPT, action: 2, frame: 1, x: 70, y: 120, parts: 6, painted: true });
  let fillLit = 0; let right = 0; let edge = 0; let strip = 0;
  for (let y = 0; y < 240; y += 1) {
    for (let x = 0; x < 400; x += 1) {
      if (x >= 18 && x <= 66 && !black(wipe.px, x, y)) fillLit += 1;
      if (x >= 128 && x < 342 && !same(wipe.px, base.px, x, y)) right += 1;
      if (x >= 88 && x < 128 && !same(wipe.px, base.px, x, y)) edge += 1;
      if (x >= 360 && !black(wipe.px, x, y)) strip += 1;
    }
  }
  assert.equal(fillLit, 0, 'DrawFillRectAlphaRGB(18, 0, 128 - 58 = 70, 240) (with width 0 it reached x = 145)');
  assert.equal(right, 0, 'right of the sprite (x 67 .. 127) the room is untouched');
  assert.ok(edge > 5000, `the edge sprite changes the room right of the fill (${edge} px)`);
  assert.equal(strip, 0);
});

test('rop4 room wired [P4-C28]: a top wipe (kind 0) edge sprite reaches x = 381; GameFrame::PreRender @0x96664 clears the 40 px strip after it', async () => {
  const base = await paint();
  const wipe = await paint((fx, boot) => {
    cam4.setEffCover4(fx, boot.session.cameraEnv4(), true, 0, 5); // step = viewH / 5 = 48
    assert.equal(fx.step, 48);
    fx.zoomPhase = 2; // prod = 96: the fill (18, 0, 324, 96 - 58 = 38), the sprite at (180, 38)
    fx.coverFrame = 1;
  });
  assert.deepEqual(wipe.report.cover, { ...COVER_RECEIPT, action: 0, frame: 1, x: 180, y: 38, parts: 8, painted: true });
  let fillLit = 0; let below = 0; let strip = 0;
  for (let y = 0; y < 240; y += 1) {
    for (let x = 0; x < 400; x += 1) {
      if (y < 38 && x >= 18 && x < 342 && !black(wipe.px, x, y)) fillLit += 1;
      if (y >= 38 && x >= 18 && x < 342 && !same(wipe.px, base.px, x, y)) below += 1;
      if (x >= 360 && !black(wipe.px, x, y)) strip += 1;
    }
  }
  assert.equal(fillLit, 0);
  assert.ok(below > 10000, `the edge sprite darkens the band under the fill (${below} px)`);
  assert.equal(strip, 0, 'df1528_0 action 0 sequence 1 lights x 362 .. 381 of rows 85 .. 93; the out-of-frame fill clears them (@0x966a4)');
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-saves-bonus-boot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-saves-bonus-boot", async () => {
/** Pack-4 native parity (boot level, `[rop4-parity-saves]`): what the Cash default and the collection bonus do to a run.
 *
 *  Scene 0's gate reads cond-0 operand 1 = bit 0 of gd+0x1847, which `FS_LoadCashData @0x8e7d0` sets on every fresh
 *  device (tests/rop4-parity-bonus.test.js). Scene 48's own arms then decide between the default hop to 163 and the
 *  part-select box ("어디서부터 시작합니까?" 1부 / 2부 / 3부): ending 6 (a cleared run) reaches the box.
 *  `NewLoad::NL_UseSlot` follows with `GameData::InsertBonusItemInInventory @0x91618` (items 174..177); each
 *  granted flag is stamped (and the Cash record saved, `FS_SaveDataType(1)`) the first time the item goes in.
 *  The device-level counterpart (storage, the real startRoP4) is tests/rop4-parity-saves-host-bonus.test.js.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });
const memStore = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const chain = (s) => s.effects.filter((e) => e.type === 'mapEnter').map((e) => e.mapId);

test('boot installs the Cash default (written back) and the funnel visits scene 48 before 163', async () => {
  const store = memStore();
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: store });
  assert.deepEqual(boot.session.cashBytes4(), [0, 0, 1]);
  assert.deepEqual(loadRoP4Cash(store), [0, 0, 1], 'FS_SaveCashData @0x8e7d8 wrote it back');
  assert.equal(JSON.parse(store.m.get('roomofprey4.save.cash')).format, ROP4_CASH_FORMAT);
  const run = await boot.drainOpening();
  assert.deepEqual(chain(boot.session).slice(0, 3), [0, 48, 163]);
  assert.equal(run.mapId, 163);
});

test('a stored Cash record wins over the default (FS_LoadCashData reads the file)', async () => {
  const store = memStore();
  store.setItem('roomofprey4.save.cash', JSON.stringify({ format: ROP4_CASH_FORMAT, savedAtMs: 1, record: [3, 1, 0] }));
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: store });
  assert.deepEqual(boot.session.cashBytes4(), [3, 1, 0]);
  await boot.drainOpening();
  assert.deepEqual(chain(boot.session).slice(0, 2), [0, 163], 'no cond-0 bit: scene 0 default arm straight to 163');
});

test('a cleared profile (ending 6) parks on the part-select box at scene 48', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: memStore() });
  set2Bit4(boot.session.profile.endings, 6, 1); // GetSwitchEnd(6) > 0 = cond 5 operand 6
  const run = await boot.drainOpening({ holdDialogue: true, holdSelect: true });
  assert.deepEqual(chain(boot.session).slice(0, 2), [0, 48]);
  assert.equal(run.mapId, 48);
  assert.equal(run.wait, 'select', '"어디서부터 시작합니까?" 1부 / 2부 / 3부');
});

test('insertBonusItemInInventory: item 174 for mission 20, once, and the granted flag is saved with the Cash record', async () => {
  const store = memStore();
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: store });
  boot.session.game.missionBytes4[2] |= 0x10; // mission 20
  const saves = boot.insertBonusItemInInventory(store);
  assert.equal(saves, 1);
  assert.deepEqual(boot.session.game.itemSlots, [0xae]);
  assert.deepEqual(loadRoP4Cash(store), [0, 1, 1], 'granted flag 0 + the default');
  assert.equal(boot.insertBonusItemInInventory(store), 0, 'the bag holds it: nothing more to do');
  assert.deepEqual(boot.session.game.itemSlots, [0xae]);
});

test('checkCollectBonus (title char menu): a complete ending collection awards mission 22', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: memStore() });
  boot.session.inGame4 = false;
  for (let id = 0; id < 40; id += 1) set2Bit4(boot.session.profile.endings, id, 1);
  const out = boot.checkCollectBonus();
  assert.equal(out.bits & 0x20, 0x20);
  assert.equal((boot.session.game.missionBytes4[2] >> 6) & 1, 1, 'mission 22 bit');
  assert.deepEqual(out.popups, [], 'title side: no in-game collect popup');
  assert.equal(boot.checkCollectBonus().bits, 0, 'awarded once');
});

test('part select (scene 48): op22 is EventMgr::SetEpBuyPop — a free / bought part runs its event (RunEpBuyEvent @0x88f1c), an unbought one only opens the retired purchase popup', async () => {
  const run = async (pick, cash) => {
    const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: null });
    set2Bit4(boot.session.profile.endings, 6, 1);
    await boot.drainOpening({ holdDialogue: true, holdSelect: true });
    const s = boot.session;
    assert.equal(s.wait, 'select');
    if (cash) s.installCash4(cash); // a Cash file saying "not bought", read after the funnel
    s.respondSelect(pick);
    let t = 0;
    for (let i = 0; i < 40; i += 1) {
      t += 25;
      boot.tick(t);
      boot.runToIdle({ holdDialogue: true, holdSelect: true });
      if (s.mapId !== 48) break;
    }
    boot.syncSceneFromVm();
    return { map: s.mapId, ep: s.effects.find((e) => e.via === 'CameraWork22')?.epBuy };
  };
  // part 1 (SetEpBuyPop(0, 3, 6)): event 3 = the F3 start chunk -> op80 163
  const p0 = await run(0);
  assert.deepEqual(p0.ep, { part: 0, event: 3, bought: true });
  assert.equal(p0.map, 163);
  // part 2 (SetEpBuyPop(1, 4, 6)): bought through the Cash default bit 0 -> event 4 -> F4 -> op80 46
  const p1 = await run(1);
  assert.deepEqual(p1.ep, { part: 1, event: 4, bought: true });
  assert.equal(p1.map, 46);
  // the same part with the bit cleared (a device whose Cash file says "not bought"): the purchase popup, no dispatch
  const p1b = await run(1, [0, 0, 0]);
  assert.deepEqual(p1b.ep, { part: 1, event: 4, bought: false });
  assert.equal(p1b.map, 48, 'the retired store popup never dispatches the part event');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-text-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-parity-text-alpha", async () => {
// The alpha-line text of ops 55..57 and the counted wait of op 65 on the frame host, replayed frame by frame against the guest
// (tools/rop-audit/rop4-alpha-cpu.py -> tests/fixtures/rop4-parity-text/alpha-vectors.json): SetPrintAlphaLine @0x807c8,
// SetNextAlphaLine @0x85234, InitPrintAlphaLine @0x851b0, DrawAlphaLine @0x852d4, TickMovie @0x86e88 / @0x87104, MovieSkip @0x86a40 / @0x869d4.

const here = path.dirname(fileURLToPath(__TESTS_URL));
const root = path.join(here, '..', 'public');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(root, String(p).replace(/^\//, '')), 'utf8'));
const vec = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop4-parity-text', 'alpha-vectors.json'), 'utf8'));
const strings = vec.strings.map((h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16)));
const s8 = (v) => ((v & 0xff) << 24) >> 24;

async function mount() {
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => 0, font: null });
  pres.begin({ view: pres.viewFor(vec.view[0], vec.view[1]), getString: (id) => strings[id] ?? null, sinks: {} });
  return pres;
}

const cellsOf = (em) => [
  em.op, s8(em.al.n), s8(em.al.cur), em.al.y, em.al.st.map(s8), em.al.cnt.slice(), em.tb.id, em.tb.cur, em.tb.start, em.skipping ? 1 : 0, s8(em.al.hold),
  em.al.ids.slice(),
];

test('alpha lines (ops 55..57): every cell and draw call of 270 guest runs, keys and skip included', async () => {
  const pres = await mount();
  const em = pres.em;
  let frames = 0;
  for (const run of vec.runs) {
    const tag = `op ${run.op} flag ${run.flag} hold ${run.hold} ids ${run.ids} sched ${JSON.stringify(run.sched)}`;
    em.initTextBoxUi();
    em.initPrintAlphaLine();
    em.skipping = false;
    em.al.cur = 0;
    em.op = run.op;
    const tok = [run.flag, run.hold, ...run.ids];
    em.tok = [...tok, 0, 0, 0, 0, 0].slice(0, 5);
    em.setPrintAlphaLine();
    assert.deepEqual(cellsOf(em), run.trace[0][1], `${tag}: after SetPrintAlphaLine`);
    const keys = new Map(run.sched.map(([f, a]) => [f, a]));
    for (const [f, act, ret, cells, draws] of run.trace.slice(1)) {
      if (act === 'key') em.setNextAlphaLine();
      if (act === 'skip') em.skipping = true;
      const busy = em.tickMovie();
      assert.equal(busy ? 1 : 0, ret, `${tag}: TickMovie return @${f}`);
      if (em.op === -1) { assert.equal(cells[0], -1, `${tag}: released @${f}`); break; }
      const g = [];
      em.drawAlphaLine(g);
      const got = g.map((o) => [o.x, o.y, o.w, o.args[0], o.args[1], o.args[2], o.args[3], o.args[4], o.alpha, o.hex.length / 2]);
      assert.deepEqual(got, draws, `${tag}: DrawAlphaLine @${f}`);
      assert.deepEqual(cellsOf(em), cells, `${tag}: cells @${f}`);
      frames += 1;
    }
    void keys;
  }
  assert.ok(frames > 5000);
});

test('op 65 counted wait: TickMovie decrements once per frame, MovieSkip zeroes the counter and releases', async () => {
  const pres = await mount();
  const em = pres.em;
  for (const run of vec.counted) {
    em.op = 0x41;
    em.counter = run.count;
    em.skipping = false;
    for (const [f, ret, op, counter, skip] of run.trace) {
      if (run.skipAt === f) em.skipping = true;
      const busy = em.tickMovie();
      assert.equal(busy ? 1 : 0, ret, `count ${run.count} skipAt ${run.skipAt} @${f}`);
      assert.equal(em.op, op);
      assert.equal(em.counter, counter);
      assert.equal(em.skipping ? 1 : 0, skip);
    }
  }
});

test('EFont::SetAlpha text blend (blendTextPixel) equals the MX engine over 600 random backgrounds', async () => {
  const { blendTextPixel } = await import("../../../src/packs/rop4/presentation/render/mx-text.js");
  const blend = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop4-parity-text', 'alpha-blend-vectors.json'), 'utf8'));
  for (const [bg, a, px, n] of blend.rows) {
    const got = blendTextPixel(bg, 0xffff, a);
    // opacity 0 draws nothing; a pixel equal to the background is not counted by the oracle
    if (n === 0) assert.ok(a === 0 || got === bg, `bg ${bg} a ${a}`);
    else assert.equal(got, px, `bg ${bg} a ${a}`);
  }
});

test('op 74 popup (SetTextPopup + DrawText mode 4): cells and the outlined title / subtitle stream of 72 guest runs', async () => {
  const pop = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop4-parity-text', 'popup-vectors.json'), 'utf8'));
  const popStrings = pop.strings.map((h) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16)));
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => 0, font: null });
  for (const run of pop.runs) {
    pres.begin({ view: pres.viewFor(run.view[0], run.view[1]), getString: (id) => (popStrings[id] ?? null), sinks: {} });
    const em = pres.em;
    em.frame.UI_GetComponentPositionX = () => run.posx;
    em.frame.UI_GetComponentAction = () => run.act;
    em.initTextBoxUi();
    em.op = 0x4a;
    em.setTextPopup(run.ids[0], run.ids[1]);
    const tb = em.tb;
    assert.deepEqual([tb.id, tb.mode, tb.id2, tb.size, tb.wrap, tb.lock, tb.start, tb.full, tb.page], run.cells, JSON.stringify(run));
    const seq = [];
    const orig = em.setOutColorType.bind(em);
    em.setOutColorType = (n) => { seq.push(['color', n]); orig(n); };
    const g = [];
    const push = g.push.bind(g);
    g.push = (o) => { if (o.op === 'text') seq.push(['out', o.x, o.y, o.hex.length / 2, o.args[0], o.args[1], o.args[2], o.args[3]]); return push(o); };
    em.drawText(g);
    assert.deepEqual(seq, run.draw, JSON.stringify(run));
  }
});

test('through the presenter: op 55 (onFunction -> SetTextScript) draws faded text and OK keys walk it to the release; op 74 mounts the popup bar', async () => {
  const pres = await createEventPresenter({ fetchJson, root: 'assets4', clock: () => 0, font: null });
  pres.begin({ view: pres.viewFor(275, 206), getString: (id) => strings[id] ?? null, sinks: {} });
  const em = pres.em;
  pres.text(55, [1, 5, 0]); // alpha line, fade-in mode, hold 5, string 0
  assert.equal(em.op, 55);
  assert.equal(em.frame.UI_GetSceneIndex(), 1, 'SetDefSkip raised the TALK scene');
  let sawAlpha = false;
  for (let i = 0; i < 80 && em.op === 55; i += 1) {
    const ops = pres.step();
    if (ops.some((o) => o.op === 'text' && o.alpha !== undefined)) sawAlpha = true;
  }
  assert.equal(sawAlpha, true);
  assert.equal(em.op, -1, 'the line faded out and TickMovie released the op');

  pres.text(74, [0, 1]); // popup: title string 0, subtitle string 1
  assert.equal(em.op, 74);
  assert.equal(em.tb.mode, 4);
  assert.ok(em.frame.UI_GetComponentActivated(0x18), 'the popup bar component is up');
  for (let i = 0; i < 6; i += 1) pres.step();
  assert.equal(em.op, 74, 'the popup holds until a key');
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-text-counted.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-text-counted", async () => {
/** Counted self-closing dialogue boxes (op 79 flag, native SetTextScript @0x8a078): the VM -> UI release glue.
 *  The frame behaviour (countdown @0x87030, KeyPressedInTextBox @0x87068, key swallow @0x8623c) is replayed against the guest in
 *  tests/rop4-parity-dialogue.test.js (scenes op79-counted, op79-counted-face, op79-counted-keys, op79-flag0-keys). */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const read = (r) => fs.readFileSync(path.join(ROOT, r), 'utf8');
const V = JSON.parse(read('tests/fixtures/rop4-parity-dialogue/dialogue-vectors.json'));

test('CB1: the guest vectors hold counted boxes that release with no key, and keys swallowed while the flag is set', () => {
  for (const n of ['op79-counted', 'op79-counted-face']) {
    const s = V.scenes[n];
    assert.ok(s.frames.every((f) => f.pre.length === 0), `${n}: no input`);
    assert.ok(s.frames.filter((f) => f.next).length >= 2, `${n}: the chain advances by itself`);
  }
  const keyed = (n) => V.scenes[n].frames.flatMap((f) => f.pre.flatMap((p) => p.log.map((l) => l[0]))).filter((x) => x === 'qkey').length;
  assert.equal(keyed('op79-counted-keys'), 0, 'KeyReleased @0x8623c swallows OK / skip keys and the tap while +0x368 is set (no KeyPressedInTextBox)');
  assert.ok(keyed('op79-flag0-keys') >= 3, 'with the flag clear the same keys turn pages');
  assert.deepEqual(V.scenes['op79-counted-keys'].frames.filter((f) => f.next).map((f) => f.f), [1, 102], 'the box closes by itself');
});

test('CB2: op 79 reaches the event frame and the frame release resumes the VM (host glue)', () => {
  const VM = read('src/packs/rop4/application/vm.js');
  assert.match(VM, /type: 'textParams', mapId: this\.mapId, opcode: op, operands/);
  const APP = read('src/packs/rop4/adapters/surfaces.js');
  assert.match(APP, /e\?\.type === 'textParams'\) presenter\.em\.textParams\(/, 'effects replay into the EventMgr cells +0x368 / +0x36a / +0x36c');
  assert.match(APP, /em\.op === -1\)[\s\S]{0,120}endDialogue\(host, ev\)/, 'TickMovie release (also the counted auto-advance) resumes the script');
  assert.match(APP, /function endDialogue\(host, ev\)[\s\S]{0,260}advanceDialogue\(\)/, 'the release helper advances the parked line');
  const EM = read('src/packs/rop4/presentation/ui/event-manager.js');
  assert.match(EM, /this\.f368 = \(tok\[0\] & 0xff\) !== 0 \? 1 : 0;/);
  assert.match(EM, /op === 0x49 \|\| op === 0x42 \|\| op === 0x43\) && this\.f368\) return true;/, 'KeyReleased swallow @0x8623c');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-text-mapsetback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-text-mapsetback", async () => {
/** Pack-4 GameFrame::DrawMapSetBack @0x94a64 (df2123_0 map sliver): the port's ops equal the shipped game's drawRegion calls
 *  frame by frame (tools/rop-audit/rop4-mapsetback-cpu.py -> tests/fixtures/rop4-parity-text/mapsetback-vectors.json), the gate
 *  matches the camera / background cells, and the native instruction words are pinned. */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-text', 'mapsetback-vectors.json'), 'utf8'));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('MS1: DrawMapSetBack native words (gate, call arguments, counter increment, flag writer)', { skip: BIN === null }, () => {
  const w = (a) => BIN.readUInt32LE(a);
  for (const [a, v, why] of [
    [0x94a88, 0xe1d321f8, 'ldrsh r2,[r3,#0x18]: camera curY'],
    [0x94a8c, 0xe1dc50f8, 'ldrsh r5,[ip,#8]: background height'],
    [0x94a90, 0xe1d3c1f0, 'ldrsh ip,[r3,#0x10]: camera viewH'],
    [0x94a94, 0xe245300f, 'sub r3,r5,#0xf'],
    [0x94a9c, 0xe1520003, 'cmp r2,r3'],
    [0x94aa0, 0xba000015, 'blt @0x94afc: gate closed'],
    [0x94aec, 0xeb00d644, 'bl SP_DrawSprite_Res @0xca404'],
    [0x94af0, 0xe5d43178, 'ldrb r3,[r4,#0x178]'],
    [0x94af4, 0xe2833001, 'add r3,r3,#1'],
    [0x94af8, 0xe5c43178, 'strb r3,[r4,#0x178]'],
    [0x94b44, 0xe3a02e85, 'mov r2,#0x850'],
    [0x94b50, 0xe2822007, 'add r2,r2,#7: def 0x857'],
    [0x94b54, 0xe283300b, 'add r3,r3,#0xb: image 0x84b = 2123'],
  ]) {
    assert.equal(w(a), v >>> 0, `@0x${a.toString(16)} ${why}`);
  }
});

test('MS2: the port steps equal the guest frame by frame (flag on / gate edges / event state)', () => {
  let compared = 0;
  for (const c of V.cases) {
    if (c.flag === 0) continue;
    const gate = c.curY === null ? null : { curY: c.curY, viewH: c.viewH, imgH: c.imgH };
    const m = createMapSetBack({ assets: nodeAssets() });
    for (const [i, f] of c.frames.entries()) {
      if (c.state === 2 && i === 0) continue; // the SetGFState frame itself draws nothing
      assert.equal(m.counter, f.ctr, `${c.name} f${i} counter before`);
      const ops = m.step(gate ?? { curY: 0, viewH: 240, imgH: 240 });
      assert.deepEqual(ops ?? [], f.ops, `${c.name} f${i} ops`);
      assert.equal(m.counter, f.ctrAfter, `${c.name} f${i} counter after`);
      compared += 1;
    }
  }
  assert.ok(compared >= 30, `${compared} frames`);
});

test('MS3: the gate (curY + viewH >= imgH - 15) equals the guest cases; flag off draws nothing', () => {
  for (const c of V.cases) {
    if (c.curY === null) continue;
    assert.equal(mapSetBackShown({ curY: c.curY, viewH: c.viewH, imgH: c.imgH }), c.frames[0].ops.length === 1, c.name);
  }
  assert.ok(V.cases.find((c) => c.name === 'flag-off').frames.every((f) => f.ops.length === 0));
});

test('MS4: the host paints the sliver from the cond-18 flag under the event layer and the cursor', () => {
  const APP = read('src/packs/rop4/adapters/surfaces.js');
  assert.match(APP, /mapSetBack4/, 'the host reads game.mapSetBack4');
  assert.match(APP, /host\.paintMapSetBackTail\(ctx\);[\s\S]{0,300}host\.eventPaint\(ctx\);/, 'tail wired into the overlay pass');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-ui-blit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-ui-blit", async () => {
/** Pack-4 native-parity pins - SDKGraphics::drawRegion @0x682a4, the blit under
 *  every UI sprite. Golden vectors: tests/fixtures/rop4-parity-ui/blit-vectors.json
 *  (tools/rop-audit/rop4-ui-blit-cpu.py: real UI image children loaded natively,
 *  drawn with every transform / anchor / sub-rect / clip / translate onto a seeded
 *  400x240 565 framebuffer). src/render/rop4/ui565.js must reproduce each
 *  framebuffer byte for byte from the STAGED image data (so the decode of the
 *  served containers is pinned as well). */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'blit-vectors.json'), 'utf8'));
const W = 400; const H = 240;

function stagedContainer(name) {
  for (const dir of ['images', 'ui/images']) {
    const f = path.join(ROOT, 'public', 'assets4', dir, `${name}.json`);
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  }
  throw new Error(`container ${name} is not staged (run scripts/rop4-stage-ui.mjs)`);
}

function seedWords(seed) {
  let s = (seed >>> 0) || 1;
  const out = new Uint16Array(W * H);
  for (let i = 0; i < W * H; i += 1) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    out[i] = s >>> 16;
  }
  return out;
}
const sha = (words) => crypto.createHash('sha256').update(Buffer.from(words.buffer, words.byteOffset, words.byteLength)).digest('hex');

const containers = new Map();
const images = V.children.map((c) => {
  if (!containers.has(c.container)) containers.set(c.container, stagedContainer(c.container));
  const child = containers.get(c.container).children[c.child];
  assert.equal(child.w, c.w, `${c.container}[${c.child}] width`);
  assert.equal(child.h, c.h, `${c.container}[${c.child}] height`);
  return prepareImage(child);
});

test('every drawRegion vector reproduces the native framebuffer', () => {
  const bad = [];
  for (const c of V.cases) {
    const fb = new Fb565(W, H, seedWords(c.seed));
    fb.alpha = c.alpha;
    if (c.clip) fb.setClip(...c.clip);
    if (c.translate) fb.translate(...c.translate);
    const [sx, sy, w, h, t, x, y, a] = c.args;
    fb.drawRegion(images[c.i], sx, sy, w, h, t, x, y, a);
    if (sha(fb.data) !== c.sha) bad.push({ i: c.i, child: V.children[c.i], args: c.args, alpha: c.alpha, clip: c.clip, translate: c.translate });
  }
  assert.deepEqual(bad.slice(0, 4), [], `${bad.length}/${V.cases.length} drawRegion cases differ`);
});

test('every scaled drawRegion vector (the DrawEffect stretch leaf @0x64150) reproduces the native framebuffer', () => {
  // GrpMgr::DrawEffect @0x9e6d4 -> DrawEffectClip @0x9e63c: scale bytes (100,100) take
  // DrawImageRotateClip -> drawRegion @0x682a4; anything else DrawImageRotateExClip
  // @0x9e2f0 -> drawRegion @0x64150 (percent scale, nearest neighbour).
  const bad = [];
  let n = 0;
  for (const c of V.leafCases) {
    if (c.kind !== 'scaled') continue;
    n += 1;
    const fb = new Fb565(W, H, seedWords(c.seed));
    fb.alpha = c.alpha;
    fb.drawRegionScaled(images[c.i], ...c.args);
    if (sha(fb.data) !== c.sha) bad.push({ child: V.children[c.i], args: c.args, alpha: c.alpha });
  }
  assert.ok(n >= 200);
  assert.deepEqual(bad.slice(0, 4), [], `${bad.length}/${n} scaled cases differ`);
});

test('every drawRegionRoatate vector (the 90 / 270 degree leaf of DrawEffect @0x64b74: a transposed blit) reproduces the native framebuffer', () => {
  // the transform picks the walks: t 0 -> source rows run against the destination columns, 1 -> as is, 2 -> both reversed, 3 -> columns reversed
  const bad = [];
  let n = 0;
  for (const c of V.leafCases) {
    if (c.kind !== 'rot') continue;
    n += 1;
    const fb = new Fb565(W, H, seedWords(c.seed));
    fb.alpha = c.alpha;
    fb.drawRegionRotate(images[c.i], ...c.args);
    if (sha(fb.data) !== c.sha) bad.push({ child: V.children[c.i], args: c.args, alpha: c.alpha });
  }
  assert.ok(n >= 200);
  assert.deepEqual(bad.slice(0, 4), [], `${bad.length}/${n} rotate cases differ`);
});

test('every scaled drawRegionRoatate vector (the 11-int leaf @0x6368c, A-01) reproduces the native framebuffer', () => {
  // the transposed stretch: dest is trunc(h * pctH / 100) wide and trunc(w * pctW / 100) high; 4bpp samples from the even column
  const bad = [];
  let n = 0;
  for (const c of V.leafCases) {
    if (c.kind !== 'rotscaled') continue;
    n += 1;
    const fb = new Fb565(W, H, seedWords(c.seed));
    fb.alpha = c.alpha;
    fb.drawRegionRotateScaled(images[c.i], ...c.args);
    if (sha(fb.data) !== c.sha) bad.push({ child: V.children[c.i], args: c.args, alpha: c.alpha });
  }
  assert.ok(n >= 200);
  assert.deepEqual(bad.slice(0, 4), [], `${bad.length}/${n} scaled-rotate cases differ`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-ui-menu.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-ui-menu", async () => {
      const ROOT = __imp_0_ROOT;
/** Pack-4 native-parity pins - `Menu`, the cursor / paging helper under every list frame
 *  (Menu::* @0xab5ec-0xabcdc). Golden vectors: tests/fixtures/rop4-parity-ui/menu-vectors.json
 *  (tools/rop-audit/rop4-ui-menu-cpu.py: 700 random configurations x random method sequences
 *  on the shipped methods, every return value + the 22 struct bytes recorded). */


const ELF = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => ELF.readUInt32LE(va);
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'menu-vectors.json'), 'utf8'));

test('native instruction words behind Menu (symbol + address)', () => {
  assert.equal(u32(0xab6d8), 0xe3a0c000, 'Menu::SetMenu @0xab6d4: mov ip,#0 -> SetSelMenu(.., 0)');
  assert.equal(u32(0xab6e4), 0xebffffdc, 'bl Menu::SetSelMenu @0xab6e4');
  assert.equal(u32(0xab6f4), 0xe1c030b0, 'Menu::CloseMenu: strh r3,[r0] (cur = 0)');
  assert.equal(u32(0xab6fc), 0xe1d030f2, 'Menu::SetCurSel: ldrsh r3,[r0,#2] (count)');
  assert.equal(u32(0xab6e8), 0xe28dd00c, 'add sp @0xab6e8');
  assert.equal(u32(0xab8e0), 0xe3530b02, 'Menu::ShiftCurSel3: cmp r3,#0x800');
  assert.equal(u32(0xab8ec), 0xe3530a02, 'cmp r3,#0x2000 @0xab8ec');
  assert.equal(u32(0xab980), 0xe3510008, 'Menu::KeyLeftRight: cmp r1,#8');
  assert.equal(u32(0xabcb8), 0xe3510a01, 'Menu::IsOkKey: cmp r1,#0x1000');
  assert.equal(u32(0xabccc), 0xe3510702, 'Menu::IsCancelKey: cmp r1,#0x80000');
});

const M = { // methods the vectors drive -> JS
  SetCurSel: (m, a) => m.setCurSel(a[0]), SetPage: (m, a) => m.setPage(a[0]), CloseMenu: (m) => m.closeMenu(),
  GetCurSel: (m) => m.getCurSel(), GetMaxSel: (m) => m.getMaxSel(), GetCurPage: (m) => m.getCurPage(), GetMaxPage: (m) => m.getMaxPage(),
  GetLinePerPage: (m, a) => m.getLinePerPage(a[0]), GetMaxLine: (m) => m.getMaxLine(), GetLinePerRow: (m, a) => m.getLinePerRow(a[0]),
  GetStartIdxPage: (m, a) => m.getStartIdxPage(a[0]), GetCountItemPerCurPage: (m) => m.getCountItemPerCurPage(),
  ShiftCurSel2: (m, a) => m.shiftCurSel2(a[0], a[1]), ShiftCurSel: (m, a) => m.shiftCurSel(a[0]),
  KeyLeftRight: (m, a) => m.keyLeftRight(a[0]), ShiftRow: (m, a) => m.shiftRow(a[0]), KeyUpDownRow: (m, a) => m.keyUpDownRow(a[0]),
  KeyUpDown: (m, a) => m.keyUpDown(a[0]), ShiftRowNoLoop: (m, a) => m.shiftRowNoLoop(a[0]), KeyUpDownRowNoLoop: (m, a) => m.keyUpDownRowNoLoop(a[0]),
  IsOkKey: (m, a) => Menu.isOkKey(a[0]), IsCancelKey: (m, a) => Menu.isCancelKey(a[0]),
};
const bytesOf = (m) => Array.from(new Uint8Array(m.c.buffer));

test('every Menu method sequence reproduces the native return values and struct bytes', () => {
  const bad = [];
  for (const [i, c] of V.cases.entries()) {
    const m = new Menu();
    if (c.init[0] === 'SetMenu') m.setMenu(c.init[1], c.init[2], c.init[3]);
    else m.setSelMenu(c.init[1], c.init[2], c.init[3], c.init[4]);
    for (const [name, args, ret, bytes] of c.seq) {
      let got;
      try { got = M[name](m, args); } catch (e) { bad.push(`${i} ${JSON.stringify(c.init)} ${name}${JSON.stringify(args)}: ${e.message}`); break; }
      const want = ret;
      const gotRet = got === undefined ? null : got;
      const wantRet = want;
      const ok = (wantRet === null || gotRet === wantRet || (typeof gotRet === 'number' && (gotRet & 0xff) === wantRet)) && JSON.stringify(bytesOf(m).slice(0, 22)) === JSON.stringify(bytes);
      if (!ok) { bad.push(`${i} ${JSON.stringify(c.init)} ${name}${JSON.stringify(args)}: ret ${got} want ${ret}; bytes ${bytesOf(m).slice(0, 22)} want ${bytes}`); break; }
    }
  }
  assert.deepEqual(bad.slice(0, 5), []);
  assert.ok(V.cases.length >= 700);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-parity-world-session.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-parity-world-session", async () => {
/** The world cursor session (cursor4.js `makeCursor4({ world })`) over the live
 *  boot camera: the shipped Touch_Proc arms through the parity-tested
 *  cursormove4.js routines (tests/rop4-parity-world.test.js).
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));

async function world(imgW, imgH, { edgeMap = [0, 0, 0, 0] } = {}) {
  const canvas = { width: 0, height: 0, getContext: () => null };
  const boot = await createRoP4Boot({ fetchJson, canvas });
  const fx = boot.session.game.cameraFx4;
  initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW, imgH });
  const map = { imgW, imgH };
  const cur = makeCursor4({
    frame: { x0: 0, y0: 0, w: 400, h: 240 },
    bg: { w: imgW, h: imgH },
    world: { camera: () => fx, map: () => map, canMoveMap: (d) => edgeMap[d] > 0, screen: { w: 400, h: 240 } },
  });
  return { fx, cur, map };
}

test('rop4 world session: the cursor starts at the MoveCenter point of the room view (map space)', async () => {
  const w = await world(324, 240); // view 324 wide at viewX 18, no scroll
  assert.deepEqual({ ...w.cur.cursor }, { x: 162, y: 120 }, 'frameX + curX + (viewW >> 1)');
  const wide = await world(421, 240); // scrolls: curX = (421>>1) - 180 = 30
  assert.equal(wide.fx.curX, 30);
  assert.deepEqual({ ...wide.cur.cursor }, { x: 30 + 180, y: 120 });
});

test('rop4 world session: a press WARPS the cursor to the finger through viewX/curX (MoveTouchX @0x6040c)', async () => {
  const w = await world(324, 240);
  const press = pressCursor4(w.cur, { x: 18 + 100, y: 60 });
  assert.equal(press.kind, 'tracked');
  assert.deepEqual({ ...w.cur.cursor }, { x: 100, y: 60 }, 'world = screen - viewX + curX');
  // outside the room view (the pillar bar): the press is dropped, the cursor stays
  const out = pressCursor4(w.cur, { x: 5, y: 60 });
  assert.equal(out.kind, 'dropped');
  assert.deepEqual({ ...w.cur.cursor }, { x: 100, y: 60 });
});

test('rop4 world session: release within 4px confirms at the RELEASE point (MoveTouchXY @0x6030c + PressOkKey)', async () => {
  const w = await world(324, 240);
  pressCursor4(w.cur, { x: 18 + 10, y: 10 });
  const rel = releaseCursor4(w.cur, { x: 18 + 10, y: 10 });
  assert.equal(rel.kind, 'moved');
  assert.deepEqual({ ...w.cur.cursor }, { x: 10, y: 12 }, 'Y floor 12');
  const miss = releaseCursor4(w.cur, { x: 18 + 5, y: 5 });
  assert.equal(miss.kind, 'dropped', 'no press gesture left');
  assert.equal(miss.why, 'no-press-gesture');
  // the full-frame gate still fires when the tap is small but the release
  // leaves the view (press/release 3px apart, release past the edge)
  pressCursor4(w.cur, { x: 18 + 323, y: 100 });
  const out = releaseCursor4(w.cur, { x: 18 + 326, y: 100 });
  assert.equal(out.kind, 'dropped');
  assert.equal(out.why, 'outside-frame', 'selectable @0x94d78 passes (|dx|=3), frame gate @0x95068 drops');
  // ... and the selectable gate fires BEFORE the frame gate (native order)
  pressCursor4(w.cur, { x: 18 + 10, y: 10 });
  const far = releaseCursor4(w.cur, { x: 390, y: 100 });
  assert.equal(far.kind, 'dropped');
  assert.equal(far.why, 'release-too-far', 'selectable @0x94d78 runs before the frame gate @0x95068');
});

test('rop4 world session: release >4px from the press is a drag — silent cancel (Touch_IsInGameSelectable @0x97e78)', async () => {
  const w = await world(324, 240);
  pressCursor4(w.cur, { x: 18 + 10, y: 10 });
  assert.deepEqual({ ...w.cur.cursor }, { x: 10, y: 12 }, 'the press warps the cursor (MoveTouchX/Y @0x94fcc/@0x94fd8; Y floor 12)');
  const rel = releaseCursor4(w.cur, { x: 18 + 200, y: 150 });
  assert.equal(rel.kind, 'dropped', '|dx|=190 > 4: no MoveTouchXY/PressOkKey @0x94d84');
  assert.equal(rel.why, 'release-too-far');
  assert.deepEqual({ ...w.cur.cursor }, { x: 10, y: 12 }, 'the cancel moves nothing: the cursor keeps the press warp');
  assert.deepEqual({ ...w.cur.touch }, {
    pressX: -1, pressY: -1, releaseX: -1, releaseY: -1,
    dragX: -1, dragY: -1, dragPrevX: -1, dragPrevY: -1,
  }, 'InitTouchAll @0x97d98 clears every touch cell');
  // end-to-end: the tap seam reports the drop, never a confirm (no ripple,
  // no OK-counter bump — the caller only bumps on confirm/edge/pending)
  pressCursor4(w.cur, { x: 18 + 10, y: 10 });
  const tap = cursorTapAction4(w.cur, { doors: [], zones: [], colAni: [], ncolAni: [], par: [] }, { header: {} }, { x: 18 + 200, y: 150 });
  assert.equal(tap.kind, 'dropped');
  assert.equal(tap.tap, null);
  assert.equal(w.cur.latched, false, 'PressOkKey @0x5f178 never ran: the +0x25 latch stays clear');
});

test('rop4 world session: the 4px tap gate is inclusive per axis (|d|<=4 on both axes @0x97e9c/@0x97ebc)', async () => {
  const w = await world(324, 240);
  const PX = 18 + 100; const PY = 100; // press point; the cursor lands on (100,100)
  const cases = [
    // [dx, dy, confirms]
    [0, 0, true], [4, 0, true], [-4, 0, true], [0, 4, true], [0, -4, true],
    [4, 4, true], [-4, -4, true], [4, -4, true],
    [5, 0, false], [-5, 0, false], [0, 5, false], [0, -5, false],
    [4, 5, false], [5, 4, false], [5, 5, false],
  ];
  for (const [dx, dy, confirms] of cases) {
    pressCursor4(w.cur, { x: PX, y: PY });
    const rel = releaseCursor4(w.cur, { x: PX + dx, y: PY + dy });
    assert.equal(rel.kind, confirms ? 'moved' : 'dropped', `dx=${dx} dy=${dy}`);
    if (!confirms) assert.equal(rel.why, 'release-too-far', `dx=${dx} dy=${dy}`);
  }
  // a confirming edge release still lands MoveTouchXY at the release point
  pressCursor4(w.cur, { x: PX, y: PY });
  releaseCursor4(w.cur, { x: PX + 4, y: PY - 4 });
  assert.deepEqual({ ...w.cur.cursor }, { x: 104, y: 96 });
});

test('rop4 world session: drag-then-release cancels the tap but keeps the drag-side camera pan (Touch_Proc @0x94fe0 vs @0x94d78)', async () => {
  const w = await world(421, 240);
  const x0 = 100;
  pressCursor4(w.cur, { x: x0, y: 100 });
  const curBefore = w.fx.curX;
  dragCursor4(w.cur, { x: x0 + 20, y: 100 });
  assert.equal(w.fx.curX, curBefore + 20, 'the drag pans the camera (MoveCameraX @0x950bc)');
  const atDrag = { ...w.cur.cursor };
  const rel = releaseCursor4(w.cur, { x: x0 + 20, y: 100 });
  assert.equal(rel.kind, 'dropped', '|dx|=20: the release cancels');
  assert.equal(rel.why, 'release-too-far');
  assert.equal(w.fx.curX, curBefore + 20, 'the cancel keeps the drag-side pan');
  assert.deepEqual({ ...w.cur.cursor }, atDrag, 'the cancel runs no MoveTouchXY: the cursor keeps the drag warp');
});

test('rop4 world session: a drag pans the camera by (drag - previous) after warping (Touch_Proc @0x94fe0)', async () => {
  const w = await world(421, 240);
  const x0 = 100;
  pressCursor4(w.cur, { x: x0, y: 100 });
  const curBefore = w.fx.curX;
  dragCursor4(w.cur, { x: x0 + 12, y: 100 });
  assert.equal(w.fx.curX, curBefore + 12, 'MoveCameraX(drag.x - prev.x) @0x950bc');
  dragCursor4(w.cur, { x: x0 + 5, y: 100 });
  assert.equal(w.fx.curX, curBefore + 12 - 7);
  dragCursor4(w.cur, { x: x0 + 400, y: 100 }); // past the press band
  assert.equal(w.fx.curX, curBefore + 12 - 7, 'outside the band: the flag clears, the camera stays');
});

test('rop4 world session: an armed map edge (CanMoveMap) turns the confirm into the edge event', async () => {
  const w = await world(324, 240, { edgeMap: [0, 0, 5, 0] }); // left edge armed
  pressCursor4(w.cur, { x: 18 + 4, y: 100 });
  assert.equal(w.cur.edgeHeld, true, 'CheckMapEdge @0x5f254 -> [+0x22] = 2');
  assert.equal(w.cur.scanGate, 2);
  const out = cursorTapAction4(w.cur, { doors: [], zones: [], colAni: [], ncolAni: [], par: [] }, { header: {} }, { x: 18 + 4, y: 100 });
  // [rop4-parity-room] the armed edge puts the FOOT cursor up (type 2, ChangeFootCursor @0x5e2e8): `ProcCursor @0x5f418` takes its
  // type-2 arm and DoingOkKey (-> OnMsgMoveEdge) waits until the press animation (sprite slot 1) reached its last frame
  // (`cmp r3,r0,asr #24; bge @0x5f4b8`; the pre-audit pin expected the edge on the release itself - non-native, see
  // tests/rop4-parity-room-cursor.test.js for the ARM replay of ProcCursor).
  assert.equal(out.kind, 'pending');
  assert.equal(w.cur.latched, true, 'PressOkKey latched @0x5f1e8, DoingOkKey has not run');
  assert.equal(procCursorFrame4(w.cur, () => 6), null, 'frame 0 of the press animation: still waiting');
  w.cur.blk[0xb4] = 6; // DrawCursor's per-draw frame counter reached SP_GetMaxFrame
  const edge = procCursorFrame4(w.cur, () => 6);
  assert.equal(edge.edge, true);
  assert.equal(edge.dir, 2);
  assert.equal(w.cur.latched, false, 'DoingOkKey unlatches @0x5f408');
  // off the edge the gate re-opens
  pressCursor4(w.cur, { x: 18 + 150, y: 100 });
  assert.equal(w.cur.edgeHeld, false);
  assert.equal(w.cur.scanGate, 0x64);
});

test('rop4 world session: scene-load InitValue and op14 MoveCenter(flag)', async () => {
  const w = await world(324, 240);
  pressCursor4(w.cur, { x: 18 + 40, y: 30 });
  resetCursorForOp4(w.cur, 14, 1); // flag 1: the cursor is inside the inner box -> kept
  assert.deepEqual({ ...w.cur.cursor }, { x: 40, y: 30 }, 'CheckCursorInsideMap @0x5e4d0 keeps an inside cursor');
  resetCursorForOp4(w.cur, 14, 0);
  assert.deepEqual({ ...w.cur.cursor }, { x: 162, y: 120 });
  pressOkKey4(w.cur, null, null);
  assert.equal(w.cur.latched, true);
  resetCursorForSceneLoad4(w.cur); // Cursor::InitValue @0x5f02c clears the latch
  assert.equal(w.cur.latched, false);
  assert.equal(doingOkKey4(w.cur).kind, 'idle');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
