/** Pack-4 native parity — the COMMON (global collection) record, the mission / minimap / ending switch
 *  writers, the K record, New Game / Continue / delete-data semantics (audit 2026-10-01,
 *  `[rop4-parity-saves]`).
 *
 *  Every behaviour is pinned to the ARM words of `.analysis/rop4/native/libroomofprey4.arm32` (symbol +
 *  address) and, where the routine can run, to the Unicorn vectors of `tools/rop-audit/rop4-common-cpu.py`
 *  (`tests/fixtures/rop4-parity-saves/common-vectors.json`): the real FS_SaveCommonDGameData /
 *  FS_LoadCommonDGameData / FS_InitCommonDGameData, GameData::SetMissionSwitch / SetSwitchEnd /
 *  SetMiniMapSwitch and the three counter routines (Cursor::PressOkKey, GameFrame::SelectMenu,
 *  QuickSave::Init) execute under Unicorn.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as K from '../src/game/rop4/common4.js';
import {
  saveRoP4Profile, loadRoP4Profile, wipeRoP4Data, wipeRoP4Common, saveRoP4Slot, saveRoP4KGame, loadRoP4KGame,
  rop4KGameKey, hasRoP4FirstSave, markRoP4FirstSave, rop4SlotKey, rop4SlotEventKey, ROP4_OPTION_DEFAULTS,
} from '../src/game/rop4/save4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { createRoP4Boot } from '../src/game/rop4/boot.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va); // .text: file offset == VA
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'common-vectors.json'), 'utf8'));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));

const memStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: (k) => { m.delete(k); },
    keys: () => [...m.keys()],
  };
};
const synthMap = (id, funcHex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
  conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
  strings: { count: 0, entries: [] },
});
const freshSession = (maps = [synthMap(950, '11')]) => new RoP4GameSession({
  maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
});

/* ============================ 1. the record: words + vectors ============================ */

test('native: the Common record is 0x6a bytes with the pinned lane offsets (FS_SaveCommonDGameData @0x8e26c)', () => {
  // `mov r2,#0x6a @0x8d4d0` (read size) / `mov r2,#0x6a @0x8e378` (write size) / `mov r1,#0x6a @0x8e35c` (DES length).
  assert.equal(u32(0x8d4d0), 0xe3a0206a);
  assert.equal(u32(0x8e378), 0xe3a0206a);
  assert.equal(u32(0x8e35c), 0xe3a0106a);
  // the endings lane: `mov r2,#0xb @0x8e2ac`, source gd+0x100 (`add r1,r1,#0x100 @0x8e2b8`), dest rec+1.
  assert.equal(u32(0x8e2ac), 0xe3a0200b);
  assert.equal(u32(0x8e2b8), 0xe2811c01);
  assert.equal(u32(0x8e2c0), 0xe2840001, 'add r0,r4,#1');
  // profile 0x17 B @ rec+0x13 from gd+0x2ce; keyword 0x33 B @ rec+0x2a from gd+0x10b; minimap 0xa B @ rec+0x5d from gd+0x16ae.
  assert.equal(u32(0x8e2dc), 0xe2840013);
  assert.equal(u32(0x8e2e8), 0xe3a02017);
  assert.equal(u32(0x8e310), 0xe3a02033);
  assert.equal(u32(0x8e314), 0xe284002a);
  assert.equal(u32(0x8e328), 0xe3a0200a);
  assert.equal(u32(0x8e32c), 0xe284005d);
  // the three counters + the completion percent: strb [sp,#0x67/0x68/0x69] from gd+0x192b/c/d (0x1900+0x2b..0x2d).
  assert.equal(u32(0x8e354), 0xe5cd1067);
  assert.equal(u32(0x8e360), 0xe5cd2068);
  assert.equal(u32(0x8e368), 0xe5cd3069);
  for (const [name, spec] of Object.entries(K.ROP4_COMMON_LAYOUT)) {
    assert.ok(spec.off + spec.width <= K.ROP4_COMMON_RECORD_BYTES, name);
  }
  assert.equal(K.ROP4_COMMON_RECORD_BYTES, 0x6a);
});

test('Unicorn: encodeCommon4 / decodeCommon4 reproduce FS_SaveCommonDGameData / FS_LoadCommonDGameData byte for byte', () => {
  for (const c of fx.save) {
    const lanes = {
      compPercent: c.lanes.comp[0], endings: c.lanes.endings, mission: c.lanes.mission, charMirror: c.lanes.charMirror,
      profile: c.lanes.profile, keyword: c.lanes.keyword, miniMap: c.lanes.miniMap, counters: c.lanes.counters,
    };
    assert.deepEqual(K.encodeCommon4(lanes), c.record);
  }
  for (const c of fx.load) {
    if (c.record === null) {
      assert.deepEqual(c.post, c.pre, 'a missing file is the early return (beq @0x8d4f8): every lane untouched');
      continue;
    }
    const d = K.decodeCommon4(c.record);
    assert.deepEqual(d.endings, c.post.endings);
    assert.deepEqual(d.keyword, c.post.keyword);
    assert.deepEqual(d.profile, c.post.profile);
    assert.deepEqual(d.charMirror, c.post.charMirror);
    assert.deepEqual(d.mission, c.post.mission);
    assert.deepEqual(d.miniMap, c.post.miniMap);
    assert.deepEqual(d.counters, c.post.counters);
    assert.equal(d.compPercent, c.post.comp[0]);
    assert.deepEqual(c.post.allClear, c.pre.allClear, 'gd+0x192e is the KGame byte, not a Common lane');
  }
  for (const c of fx.init) {
    const z = K.emptyCommonLanes4();
    assert.deepEqual(c.post.endings, z.endings);
    assert.deepEqual(c.post.keyword, z.keyword);
    assert.deepEqual(c.post.profile, z.profile);
    assert.deepEqual(c.post.charMirror, z.charMirror);
    assert.deepEqual(c.post.mission, z.mission);
    assert.deepEqual(c.post.miniMap, z.miniMap);
    assert.deepEqual(c.post.counters, z.counters);
    assert.deepEqual(c.post.comp, [0]);
    assert.deepEqual(c.post.allClear, c.pre.allClear, 'FS_InitCommonDGameData leaves the KGame byte alone');
  }
});

test('Unicorn: SetMissionSwitch / SetSwitchEnd / SetMiniMapSwitch (bank, popups, the three all-set chains)', () => {
  for (const c of fx.mission) {
    const bank = [0, 0, 0, 0];
    for (const st of c.steps) {
      const popups = K.setMissionSwitch4(bank, st.op[0], st.op[1], { inGame: c.inGame === 1 });
      assert.deepEqual(bank, st.mission, JSON.stringify(st.op));
      assert.deepEqual(popups, st.popups, `popups ${JSON.stringify(st.op)}`);
    }
  }
  for (const c of fx.ending) {
    const endings = new Array(11).fill(0);
    const mission = [0, 0, 0, 0];
    let allClear = 0;
    for (const st of c.steps) {
      const out = K.setSwitchEnd4(endings, mission, st.op[0], st.op[1], { inGame: true });
      if (out.allClear) allClear = 1;
      assert.deepEqual(endings, st.endings, JSON.stringify(st.op));
      assert.deepEqual(mission, st.mission);
      assert.equal(allClear, st.allClear);
      assert.deepEqual(out.popups, st.popups);
    }
  }
  for (const c of fx.miniMap) {
    const miniMap = new Array(10).fill(0);
    const mission = [0, 0, 0, 0];
    for (const st of c.steps) {
      const out = K.setMiniMapSwitch4(miniMap, mission, st.op[0], st.op[1], { inGame: true });
      assert.deepEqual(miniMap, st.miniMap, JSON.stringify(st.op));
      assert.deepEqual(mission, st.mission);
      assert.deepEqual(out.popups, st.popups);
    }
  }
  // the vectors exercise every chain: all-0..22 -> 23, all-40 endings -> 22, the 33 gating rooms -> 19.
  assert.ok(fx.mission.some((c) => c.steps.some((s) => s.popups.some(([, id]) => id === 23))));
  assert.ok(fx.ending.some((c) => c.steps.some((s) => s.popups.some(([, id]) => id === 22))));
  assert.ok(fx.miniMap.some((c) => c.steps.some((s) => s.popups.some(([, id]) => id === 19))));
});

test('Unicorn: the three counter routines (menu 30 -> mission 7, saves 50 -> mission 8, OK presses 100 -> mission 9)', () => {
  const sess = freshSession();
  const spec = { menu: K.ROP4_COUNTER_MENU, save: K.ROP4_COUNTER_SAVE, ok: K.ROP4_COUNTER_OK };
  for (const c of fx.counters) {
    sess.game.counterBytes4 = [0, 0, 0];
    sess.game.missionBytes4 = [0, 0, 0, 0];
    sess.collectPopups4 = [];
    const sp = spec[c.kind];
    sess.game.counterBytes4[sp.index] = c.start;
    sess.bumpCounter4(sp);
    assert.equal(sess.game.counterBytes4[sp.index], c.counter, `${c.kind} from ${c.start}`);
    assert.deepEqual(sess.game.missionBytes4, c.mission, `${c.kind} from ${c.start}: mission bits`);
    assert.deepEqual(sess.collectPopups4.map((p) => [p.kind, p.id]), c.popups);
  }
  // native words: caps + mission ids (`cmp r1,#0x1d000000 @0x97430` / `#0x31000000 @0xc61b4` / `#0x63000000 @0x5f1b8`).
  assert.equal(u32(0x97430), 0xe350041d);
  assert.equal(u32(0xc61b4), 0xe3510431);
  assert.equal(u32(0x5f1b8), 0xe3510463);
  assert.equal(u32(0x974b0), 0xe3a01007, 'mov r1,#7 (mission 7)');
  assert.equal(u32(0xc61c8), 0xe3a01008, 'mov r1,#8 (mission 8)');
  assert.equal(u32(0x5f23c), 0xe3a01009, 'mov r1,#9 (mission 9)');
});

/* ============================ 2. who writes / reads the record ============================ */

test('native: Common writers and readers (SaveGameData, SaveDataType 3 / 6, FS_LoadDataType mode 1 only)', () => {
  const SAVE_COMMON = 0x8e26c;
  const LOAD_COMMON = 0x8d4a4;
  const INIT_COMMON = 0x8ced0;
  // FS_SaveGameData @0x8efc0: DGame, Item, K, Common, Costume.
  assert.equal(branchTarget(0x8efd0), 0x8eb30);
  assert.equal(branchTarget(0x8efe8), 0x8ef00);
  assert.equal(branchTarget(0x8eff0), SAVE_COMMON);
  // FS_SaveDataType @0x8f028: case 3 -> Common then K (`bl @0x8f090`, `b FS_SaveSGameData @0x8f0a0`).
  assert.equal(branchTarget(0x8f050), 0x8f090);
  assert.equal(branchTarget(0x8f090), SAVE_COMMON);
  assert.equal(branchTarget(0x8f0a0), 0x8ef00);
  // QuickSave::ProcessSave mode 2 = FS_SaveDataType(3): `mov r1,#3 @0xc5f1c` (jump slot @0xc5df8).
  assert.equal(branchTarget(0xc5df8), 0xc5f1c);
  assert.equal(u32(0xc5f1c), 0xe3a01003);
  // FS_LoadDataType @0x8fcf4: mode 1 loads Common (`bl @0x8fdc0`); mode 0 never does.
  assert.equal(branchTarget(0x8fdc0), LOAD_COMMON);
  for (let va = 0x8fd10; va < 0x8fd64; va += 4) {
    const w = u32(va);
    if ((w & 0x0f000000) === 0x0b000000) assert.notEqual(branchTarget(va), LOAD_COMMON, `mode 0 @${va.toString(16)}`);
  }
  // GameStart::Init loads it up front (`bl @0x9ab84`), MenuFrame::SelectMenu before the collection frames (`@0xac130`).
  assert.equal(branchTarget(0x9ab84), LOAD_COMMON);
  assert.equal(branchTarget(0xac130), LOAD_COMMON);
  // NewLoad::onReleasedComponent: the three-slot FS_isExistDGData probe then K + Common re-init.
  assert.equal(branchTarget(0xb9f84), 0x8d294, 'FS_isExistDGData');
  assert.equal(u32(0xb9f9c), 0xe3510403, 'cmp r1,#3<<24 (three slots)');
  assert.equal(branchTarget(0xb9fa8), 0x8f748, 'FS_InitKGameData');
  assert.equal(branchTarget(0xb9fb0), INIT_COMMON, 'FS_InitCommonDGameData');
  // the delete-data popup (GameStart comp 7): RemoveAllDFile, RemoveAllKFile, RemoveCommonDGameData — and NOTHING for the option file.
  assert.equal(branchTarget(0x99e80), 0x8fc58);
  assert.equal(branchTarget(0x99e88), 0x8f784);
  assert.equal(branchTarget(0x99e90), 0x8d044);
  assert.equal(branchTarget(0x8d094), INIT_COMMON, 'FS_RemoveCommonDGameData ends with FS_InitCommonDGameData');
  assert.equal(branchTarget(0x8d08c), 0xd2ad0, 'UM_FileDelete(cdg_h)');
});

test('native: op111 body = SetMissionSwitch(5,1), StopSkip, SetSwitchEndOn, then QuickSave mode 2 (SetSwitch @0x87e9c)', () => {
  assert.equal(u32(0x87ea4), 0xe3a01005, 'mov r1,#5');
  assert.equal(branchTarget(0x87eb0), 0x92a48, 'SetMissionSwitch');
  assert.equal(branchTarget(0x87eb8), 0x7e72c, 'StopSkip');
  assert.equal(branchTarget(0x87ec4), 0x93020, 'SetSwitchEndOn');
  assert.equal(branchTarget(0x93024), 0x92f7c, 'SetSwitchEndOn tail-calls SetSwitchEnd(id, 1)');
  assert.equal(u32(0x93020), 0xe3a02001, 'mov r2,#1');
  assert.equal(u32(0x87ecc), 0xe3a03002, 'mov r3,#2 -> [_cVar+0x10] (mode 2)');
  assert.equal(u32(0x87edc), 0xe5c23010);
  assert.equal(branchTarget(0x87ee4), 0x97bc8, 'ChangeFrame(2, 0xd)');
  // SetSwitchEnd writes the 2-bit field UNCONDITIONALLY (Set2BitSwitch @0x92fa8, no "already unlocked" early return).
  assert.equal(branchTarget(0x92fa8), 0x8fea8);
  // op23 hands the frame to the same mode.
  assert.equal(u32(0x8b19c), 0xe5c23010);
});

/* ============================ 3. the VM ============================ */

test('VM: op111 = mission 5, then the native overwrite (2 -> 1), id 36 all-clear, all-40 -> mission 22', () => {
  const s = freshSession([synthMap(951, '6f05' + '11')]);
  s.loadMap(951);
  assert.equal((s.game.missionBytes4[0] >> 5) & 1, 1, 'SetMissionSwitch(5,1) @0x87eb0');
  // a "seen" (2) ending re-latches to 1 on re-reach (Set2BitSwitch(value 1) unconditional)
  K.set2Bit4(s.profile.endings, 5, 2);
  const again = freshSession([synthMap(952, '6f05' + '11')]);
  K.set2Bit4(again.profile.endings, 5, 2);
  again.loadMap(952);
  assert.equal(K.get2Bit4(again.profile.endings, 5), 1);
  // id 36 stamps gd+0x192e; all forty -> mission 22 + a popup
  const last = freshSession([synthMap(953, '6f24' + '11')]);
  for (let i = 0; i < 40; i += 1) if (i !== 36) K.set2Bit4(last.profile.endings, i, 1);
  last.loadMap(953);
  assert.equal(last.game.kgame4.allClear192E, 1);
  assert.equal((last.game.missionBytes4[2] >> 6) & 1, 1, 'mission 22');
  assert.ok(last.collectPopups4.some((p) => p.kind === 4 && p.id === 22));
});

test('VM: op111 / op23 park on the QuickSave frame (mode 2) when the host owns it, and resume the chunk', () => {
  const s = freshSession([synthMap(954, '6f03' + '2401')]);
  s.hostQuickSave4 = true;
  s.loadMap(954);
  assert.equal(s.wait, 'quicksave');
  assert.deepEqual({ mode: s.quickSave4.mode, via: s.quickSave4.via, endingId: s.quickSave4.endingId }, { mode: 2, via: 'op111', endingId: 3 });
  assert.ok(s.funcQueue.length > 0, 'the tail of the chunk waits for QuickQuit');
  s.resolveQuickSave4();
  assert.equal(s.wait, null);
  const t = freshSession([synthMap(955, '17' + '11')]);
  t.hostQuickSave4 = true;
  t.loadMap(955);
  assert.equal(t.wait, 'quicksave');
  assert.equal(t.quickSave4.mode, 2);
  assert.equal(t.quickSave4.via, 'op23');
  // without a host frame the old one-frame yield stays (scripted harnesses)
  const u = freshSession([synthMap(956, '6f03' + '11')]);
  u.loadMap(956);
  assert.equal(u.wait, 'yield');
});

test('VM: ops 115 / battle gauge / param tail write the mission bank (guard id <= 23 @0x92b00)', () => {
  const s = freshSession([synthMap(957, '730a' + '7317' + '7318' + '11')]);
  s.loadMap(957);
  for (let i = 0; i < 6; i += 1) s.tick(); // each op115 yields one frame (`ldrb r5,[ev+#0x7c5]` skip-flag yield)
  assert.equal((s.game.missionBytes4[1] >> 2) & 1, 1, 'mission 10');
  assert.equal((s.game.missionBytes4[2] >> 7) & 1, 1, 'mission 23');
  assert.deepEqual(s.game.missionBytes4.slice(3), [0], 'id 24 is the pop-return drop');
  assert.equal(s.setMissionSwitch4(12, 1).length, 1);
  assert.equal(s.setMissionSwitch4(12, 1).length, 0, 'value 1 on a set bit returns before the popup');
});

test('VM: New Game latches exactly one of the event switches 0x320 / 0x321 / 0x322 (FS_InitDGameData tail @0x8fbac)', () => {
  // native words: UM_Rand(0, 2) then SetSwitchEvent(0x320 / 0x321 / 0x322, 1).
  assert.equal(u32(0x8fb70), 0xe1a00004, 'mov r0,r4 (0)');
  assert.equal(u32(0x8fb74), 0xe3a01002, 'mov r1,#2');
  assert.equal(branchTarget(0x8fbac), 0xd286c, 'UM_Rand');
  assert.equal(u32(0x8fc14), 0xe3a01e32, 'mov r1,#0x320');
  assert.equal(branchTarget(0x8fc1c), 0x90434, 'SetSwitchEvent');
  assert.equal(u32(0x8fc2c), 0xe2811002, 'add r1,r1,#2 -> 0x322');
  assert.equal(u32(0x8fc44), 0xe2811001, 'add r1,r1,#1 -> 0x321');
  for (const [roll, want] of [[0.0, 0x320], [0.34, 0x321], [0.67, 0x322], [0.9999, 0x322]]) {
    const s = freshSession();
    assert.equal(s.initNewGame4(() => roll), want - 0x320);
    const bits = [0x320, 0x321, 0x322].map((id) => ((s.game.eventBytes[id >> 3] ?? 0) >> (id & 7)) & 1);
    assert.deepEqual(bits, [0, 1, 2].map((i) => (i === want - 0x320 ? 1 : 0)));
  }
  // scene 43's cond 6 reads all three (the corpus consumer)
  const scenario = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const scene43 = scenario.scenes.find((r) => r.id === 43);
  assert.ok(scene43.conditions.chunks.some((c) => c.id === 6));
});

test('session: exportRoP4Common / installRoP4Common round-trip every Common lane; the profile envelope carries it', () => {
  const s = freshSession();
  s.profile.endings[3] = 0x41;
  s.game.keywordBytes4 = Array.from({ length: 0x33 }, (_, i) => (i * 7) & 0xff);
  s.game.profileBytes4 = Array.from({ length: 0x17 }, (_, i) => (i * 11) & 0xff);
  s.game.charMirrorBytes4 = [1, 2, 3];
  s.game.missionBytes4 = [9, 8, 7, 6];
  s.game.miniMapBytes4 = Array.from({ length: 10 }, (_, i) => i + 1);
  s.game.compPercent4 = 77;
  s.game.counterBytes4 = [4, 5, 6];
  const rec = s.exportRoP4Common();
  assert.equal(rec.length, 106);
  const t = freshSession();
  t.installRoP4Common(rec);
  assert.deepEqual(t.exportRoP4Common(), rec);
  assert.deepEqual(t.profile.endings, s.profile.endings);
  assert.deepEqual(t.game.missionBytes4, [9, 8, 7, 6]);
  assert.equal(t.game.compPercent4, 77);
  const st = memStorage();
  assert.equal(saveRoP4Profile(st, s), true);
  const back = loadRoP4Profile(st);
  assert.deepEqual(back.common, rec);
  assert.deepEqual(back.endings, rec.slice(1, 12));
  // FS_InitCommonDGameData: every lane zero, the ending bank included
  t.initRoP4Common();
  assert.deepEqual(t.exportRoP4Common(), new Array(106).fill(0));
  assert.deepEqual(t.profile.endings, new Array(11).fill(0));
});

/* ============================ 4. storage: options vs Common, K, delete ============================ */

test('save4: an option-row write keeps the stored Common record (o_c and cdg_h are separate files)', () => {
  const st = memStorage();
  const s = freshSession();
  s.profile.endings[2] = 0x55;
  s.game.missionBytes4 = [1, 2, 3, 0];
  saveRoP4Profile(st, { ...s.exportRoP4Profile(), options: [...ROP4_OPTION_DEFAULTS] });
  const before = loadRoP4Profile(st);
  const row = [...ROP4_OPTION_DEFAULTS];
  row[1] = 0; // BGM off
  assert.equal(saveRoP4Profile(st, { endings: before.endings, options: row }), true);
  const after = loadRoP4Profile(st);
  assert.deepEqual(after.options, row);
  assert.deepEqual(after.common, before.common, 'the option write never touches the collection');
  // a profile-less raw write patches only the stored record's ending bytes
  const e2 = [...before.endings];
  e2[0] = 0x99;
  saveRoP4Profile(st, { endings: e2, options: row });
  const patched = loadRoP4Profile(st);
  assert.equal(patched.common[1], 0x99);
  assert.deepEqual(patched.common.slice(2), before.common.slice(2));
});

test('save4: the ending save writes the live 11-byte option row, never the VM\'s RoP1-shaped vestige', async () => {
  const st = memStorage();
  const boot = await createRoP4Boot({ fetchJson, canvas: null, storage: st });
  boot.setOptions([...ROP4_OPTION_DEFAULTS].map((v, i) => (i === 2 ? 0 : v)));
  assert.equal(boot.saveProfile(st), true);
  const back = loadRoP4Profile(st);
  assert.equal(back.options.length, 11, 'the stored row keeps the native width (boot would drop a 5-value row)');
  assert.equal(back.options[2], 0);
  assert.deepEqual(back.options, boot.getOptions());
});

test('boot: the stored Common record is resident at boot (GameStart::Init @0x9ab84) and Continue re-applies it last', async () => {
  const st = memStorage();
  const src = freshSession();
  src.profile.endings[1] = 0x21;
  src.game.keywordBytes4 = Array.from({ length: 0x33 }, (_, i) => i);
  src.game.missionBytes4 = [3, 0, 0, 0];
  saveRoP4Profile(st, src);
  const boot = await createRoP4Boot({ fetchJson, canvas: null, storage: st });
  assert.equal(boot.session.profile.endings[1], 0x21, 'boot installed the endings lane');
  assert.deepEqual(boot.session.game.missionBytes4, [3, 0, 0, 0]);
  assert.equal(boot.session.game.keywordBytes4[5], 5);
  // a slot copy of the banks is overlaid by the global record (DGame first, Common last)
  boot.session.game.keywordBytes4 = new Array(0x33).fill(0xaa);
  assert.equal(boot.applyStoredCommon(st), true);
  assert.equal(boot.session.game.keywordBytes4[5], 5);
  // a profile written before the record existed (endings only) merges in
  const legacy = memStorage();
  legacy.setItem('roomofprey4.profile', JSON.stringify({ format: JSON.parse(st.getItem('roomofprey4.profile')).format, version: 1, options: [...ROP4_OPTION_DEFAULTS], endings: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0] }));
  const b2 = await createRoP4Boot({ fetchJson, canvas: null, storage: legacy });
  assert.equal(b2.session.profile.endings[9], 1);
});

test('save4: the K record is its own per-slot file (FS_SaveSGameData / FS_LoadKGameData @0x8ef00 / @0x8f820)', async () => {
  // native: 9 bytes (`mov r1,#9 @0x8ef88`), play time u64 + all-clear byte gd+0x192e.
  assert.equal(u32(0x8ef88), 0xe3a01009);
  assert.equal(u32(0x8f864), 0xe3a02009);
  assert.equal(rop4KGameKey(2), 'roomofprey4.save.kgame2');
  assert.throws(() => rop4KGameKey(3), /native trio/);
  const st = memStorage();
  assert.equal(loadRoP4KGame(st, { slot: 1 }), null, 'missing file = FS_InitKGameData zero install');
  assert.equal(saveRoP4KGame(st, { playTimeMs: 123456, allClear192E: 1 }, { slot: 1 }), true);
  assert.deepEqual(loadRoP4KGame(st, { slot: 1 }), { playTimeMs: 123456, allClear192E: 1 });
  assert.equal(loadRoP4KGame(st, { slot: 0 }), null);
  // New Game carries the slot's K record (FS_LoadDataType mode 0 calls FS_LoadKGameData @0x8fd3c)
  assert.equal(branchTarget(0x8fd3c), 0x8f820);
  const boot = await createRoP4Boot({ fetchJson, canvas: null, storage: st });
  assert.equal(boot.applyStoredKGame(st, 1), true);
  assert.equal(boot.session.game.kgame4.playTimeMs, 123456);
  assert.equal(boot.session.game.kgame4.allClear192E, 1);
  assert.equal(boot.applyStoredKGame(st, 2), false, 'no file: zero install');
  assert.equal(boot.session.game.kgame4.playTimeMs, 0);
  // Continue with a slot that predates the K file keeps the embedded lane
  boot.session.game.kgame4.playTimeMs = 777;
  assert.equal(boot.applyStoredKGame(st, 2, { keepEmbedded: true }), false);
  assert.equal(boot.session.game.kgame4.playTimeMs, 777);
});

test('save4: delete-data removes the slots, their K files and the Common record — never the option row or the checkpoints', () => {
  const st = memStorage();
  const s = freshSession();
  s.profile.endings[0] = 0x40;
  const row = [...ROP4_OPTION_DEFAULTS];
  row[1] = 0;
  saveRoP4Profile(st, { ...s.exportRoP4Profile(), options: row });
  saveRoP4Slot(st, s, { slot: 0 });
  saveRoP4KGame(st, { playTimeMs: 5, allClear192E: 0 }, { slot: 0 });
  st.setItem(rop4SlotEventKey(0), '{"format":"x"}');
  const out = wipeRoP4Data(st);
  assert.ok(out.wiped);
  assert.equal(st.getItem(rop4SlotKey(0)), null);
  assert.equal(st.getItem(rop4KGameKey(0)), null);
  const prof = loadRoP4Profile(st);
  assert.equal(prof.via, 'profile');
  assert.deepEqual(prof.options, row, 'o_c is not in the delete set (FS_RemoveCommonDGameData only deletes cdg_h)');
  assert.deepEqual(prof.endings, new Array(11).fill(0));
  assert.equal(prof.common, null);
  assert.equal(st.getItem(rop4SlotEventKey(0)), '{"format":"x"}', 'se_h files survive (FS_RemoveAllDFile deletes dg_o only)');
  // wipeRoP4Common alone
  saveRoP4Profile(st, s);
  assert.equal(wipeRoP4Common(st), true);
  assert.equal(loadRoP4Profile(st).common, null);
});

test('save4: the first-save marker (FS_SaveFirstSave @0x8ddd8) is created once and survives delete-data', () => {
  assert.equal(branchTarget(0xc5f98), 0x8ddd8, 'QuickSave::ProcessSave mode 1 creates it');
  assert.equal(branchTarget(0x8f0bc), 0x8ddd8, 'FS_SaveDataType(0) too');
  assert.equal(u32(0x8de10), 0xe3a02001, 'one byte');
  const st = memStorage();
  assert.equal(hasRoP4FirstSave(st), false);
  assert.equal(markRoP4FirstSave(st), true);
  assert.equal(markRoP4FirstSave(st), false, 'never rewritten');
  assert.equal(hasRoP4FirstSave(st), true);
  wipeRoP4Data(st);
  assert.equal(hasRoP4FirstSave(st), true, 'FS_RemoveAll* does not delete the marker');
});
