/** RoP3 save codec + host-adapter tests (WAVE-4D).
 *
 * Pins src/game/rop3/saves3.js (byte-exact three-record layout from
 * .analysis/rop3/spec-port/vm-runtime.md steps 35-40, re-verified against
 * guest3.arm32 saveKGameData @0x4e714 / saveDGameData @0x4e39c /
 * saveItemData @0x4e34c / loadDataType @0x4e920), src/ui/rop3/saves.js
 * (the pack-3 storage adapter, RoP2-adapter shape) and the imported ending
 * cascade from src/resources/rop3/catalogs3.js (NEVER edited here — imported).
 *
 * The regression this file exists for: RoP2 shipped a defect where the
 * decoded ITEM record was thrown away on load (room + flags restored,
 * inventory silently empty — commit e3c53e8). `loadRun applies EVERY
 * decoded record` fails if ANY field of ANY record is dropped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  RECORD_NAMES,
  PROFILE_SAVE_BYTES, RUN_SAVE_BYTES, ITEM_SAVE_BYTES,
  PROFILE_SAVE_FIELDS, RUN_SAVE_FIELDS, ITEM_SAVE_FIELDS,
  RESTART_CARRYOVER_FIELDS, ENDING_BANK_BYTES, ENDING_COUNT,
  ITEM_RECORD_MAX_TYPE, COLL_ITEM_MIN, COLL_ITEM_MAX, isCollItemRop3,
  encodeProfileSave, decodeProfileSave,
  encodeRunSave, decodeRunSave, applyLoad, incSaveCntRoP3, incInvenCntRoP3, incTimeLCntRoP3,
  encodeItemSave, decodeItemSave, applyItemLoad,
  RUN_SAVE_NOT_PERSISTED, setMissionSwitchRoP3,
} from '../src/game/rop3/saves3.js';
import { createRoP3SavesAdapter, projectProfileSave, applyProfileSave } from '../src/ui/rop3/saves.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import * as c3 from '../src/resources/rop3/catalogs3.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const A3 = path.join(here, '..', 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const staged = fs.existsSync(path.join(A3, 'catalogs.json'));
const cat = staged ? c3.loadRoP3Catalogs(readJson(path.join(A3, 'catalogs.json'))) : null;
const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (h) => Number.parseInt(h, 16));
const BIN = fs.readFileSync(path.join(here, '..', '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va); // the RX PT_LOAD maps VA == file offset
const bt = (va) => (va + 8 + ((u32(va) << 8) >> 6)) >>> 0; // B/BL target: PC + 8 + sext(imm24) * 4

test('C14: inventory/timeline/save count accepted opens, award only on 29->30, and stop at 30', () => {
  const native = fs.readFileSync(path.join(here, '../.analysis/rop3/native/guest3.arm32'));
  for (const [inc, field, mission, addr] of [
    [incInvenCntRoP3, 'invenCnt', 7, 0x4f0b4], [incTimeLCntRoP3, 'timeLCnt', 8, 0x4f06c],
    [incSaveCntRoP3, 'saveCnt', 6, 0x4f0fc],
  ]) {
    assert.equal(native.readUInt32LE(addr + 0x18), 0xe351041d, 'signed cmp shifted byte against 29');
    assert.equal(native.readUInt32LE(addr + 0x1c), 0xc12fff1e, 'bxgt cap');
    assert.equal(native.readUInt32LE(addr + 0x28), 0xe353001e, 'award at exactly 30');
    assert.equal(native.readUInt32LE(addr + 0x34), 0xe3a00000 + mission, 'mission ID');
    const state = { [field]: 0, swMissionBytes: [0, 0, 0], missionPushLog: [] };
    for (let n = 1; n <= 31; n += 1) {
      const out = inc(state);
      assert.equal(state[field], Math.min(n, 30));
      assert.equal(out.incremented, n <= 30);
      assert.equal(out[`unlockedMission${mission}`], n === 30);
      assert.equal((state.swMissionBytes[mission >> 3] >> (mission & 7)) & 1, n < 30 ? 0 : 1);
      assert.deepEqual(state.missionPushLog, n < 30 ? [] : [mission], 'one native mission push');
    }
    assert.throws(() => inc(null), /state object required/);
  }
});

test('C14: every counter byte follows the native signed cap, including high-bit increment and wrap', () => {
  // Executed against GameData_incInvenCnt / incTimeLCnt / incSaveCnt for all 768 inputs.
  for (const [inc, field, mission] of [
    [incInvenCntRoP3, 'invenCnt', 7], [incTimeLCntRoP3, 'timeLCnt', 8], [incSaveCntRoP3, 'saveCnt', 6],
  ]) {
    for (let value = 0; value <= 255; value += 1) {
      const s = { [field]: value, swMissionBytes: [0, 0, 0], missionPushLog: [] };
      const expected = value >= 30 && value < 128 ? value : (value + 1) & 255;
      inc(s);
      assert.equal(s[field], expected, `${field}=${value}`);
      assert.deepEqual(s.missionPushLog, value === 29 ? [mission] : []);
    }
  }
});

test('C14: both visit counters and mission 7/8 survive the existing profile save/load path', () => {
  const g = { invenCnt: 29, timeLCnt: 29, swMissionBytes: [0, 0, 0] };
  incInvenCntRoP3(g);
  incTimeLCntRoP3(g);
  const bytes = encodeProfileSave(projectProfileSave(g, {}));
  assert.equal(bytes[2], 30, 'kg_h+2 inventory counter');
  assert.equal(bytes[3], 30, 'kg_h+3 timeline counter');
  for (const full of [true, false]) {
    const restored = {};
    applyProfileSave(restored, {}, decodeProfileSave(bytes), { full });
    assert.equal(restored.invenCnt, 30);
    assert.equal(restored.timeLCnt, 30);
    assert.equal(restored.swMissionBytes[0] & 0x80, 0x80);
    assert.equal(restored.swMissionBytes[1] & 1, 1);
    incInvenCntRoP3(restored);
    incTimeLCntRoP3(restored);
    assert.equal(restored.missionPushLog?.length ?? 0, 0, 'restored counters cannot push again');
  }
});

/* --------------------------------------------------------- layout pins -- */

test('record identities and native sizes: kg_h 0xCA / dg_u 0x44B / it_e 0x20', () => {
  assert.deepEqual({ ...RECORD_NAMES }, { kg: 'kg_h', dg: 'dg_u', it: 'it_e' });
  assert.equal(PROFILE_SAVE_BYTES, 0xca);   // memset #0xca @0x4e724, save #0xca @0x4e8b8
  assert.equal(RUN_SAVE_BYTES, 0x44b);      // 0x440+0xb @0x4e3a8
  assert.equal(ITEM_SAVE_BYTES, 0x20);      // mov r1,#0x20 @0x4e368; getSaveData tail r5+0x20 @0x6a19c
  assert.equal(ENDING_BANK_BYTES, 4);
  assert.equal(ENDING_COUNT, 30);           // registry ROP3_PACK.endings.count
  assert.equal(ROP3_PACK.endings.count, 30);
  assert.equal(ROP3_PACK.endings.bankBytes, 4);
  assert.equal(ROP3_PACK.endings.maxId, 29);
});

test('kg_h table: gap-free 202 B, ending bank at 0x0E..0x11, keyword at 0x7A', () => {
  let off = 0;
  for (const f of PROFILE_SAVE_FIELDS) {
    assert.equal(f.offset, off, `kg_h drift at ${f.name}`);
    off += f.width;
  }
  assert.equal(off, PROFILE_SAVE_BYTES);
  const by = Object.fromEntries(PROFILE_SAVE_FIELDS.map((f) => [f.name, f]));
  assert.equal(by.endSwitchBytes.offset, 0x0e);
  assert.equal(by.endSwitchBytes.width, 4);
  assert.equal(by.swEventBytes, undefined); // event bank is NOT in kg_h
  assert.equal(by.keywordSwitchBytes.offset, 0x7a);
  assert.equal(by.keywordSwitchBytes.width, 0x35);
  assert.equal(by.selectSwitchBytes.width, 0x47); // @0x4e80c `mov r2,#0x47; add r0,r5,#0x33`
});

test('dg_u table: gap-free 1099 B, _switchEvent at 0x2E..0x8B, timeline tail', () => {
  let off = 0;
  for (const f of RUN_SAVE_FIELDS) {
    assert.equal(f.offset, off, `dg_u drift at ${f.name}`);
    off += f.width;
  }
  assert.equal(off, RUN_SAVE_BYTES);
  const by = Object.fromEntries(RUN_SAVE_FIELDS.map((f) => [f.name, f]));
  assert.equal(by.swEventBytes.offset, 0x2e);
  assert.equal(by.swEventBytes.width, 0x5e); // @0x4e51c/0x4e544 GOT->0xb2f2c, mov r2,#0x5e
  assert.equal(by.norObjBytes.width, 0x114); // @0x4e560/0x4e57c
  assert.equal(by.timelineBytes.offset, 0x3c3);
  assert.equal(by.timelineBytes.width, 0x84);
  assert.equal(by.timelineCharBytes.offset + by.timelineCharBytes.width, RUN_SAVE_BYTES);
  assert.equal(by.analogKey0.width, 4);
  assert.equal(by.digitKey0, undefined); // RoP3 has NO digit-key range (not-in-format below)
});

test('it_e table: exactly 16 s16 slots, NO RoP2-style collSwitch tail byte', () => {
  assert.equal(ITEM_SAVE_FIELDS.length, 1);
  assert.equal(ITEM_SAVE_FIELDS[0].slots, 16);
  assert.equal(ITEM_SAVE_FIELDS[0].width, 32);
  assert.equal(COLL_ITEM_MIN, 0xa6);
  assert.equal(COLL_ITEM_MAX, 0xa9);
  const notPersisted = Object.freeze(RUN_SAVE_NOT_PERSISTED.map((e) => e.field));
  assert.ok(notPersisted.includes('collSwitch') && notPersisted.includes('digitKey0'));
});

/* ------------------------------------------------------ byte round-trips -- */

function sampleGame() {
  const bank = (n, seed) => Array.from({ length: n }, (_, i) => (i * 7 + seed) % 256);
  return {
    timerVisible: 1, rTimerVisible: 0, chapterTimerOn: 1,
    timerLimitMs: 3_600_000, rTimerLimitMs: -1000,
    analogKey0: [0, 4, 9, 2],
    isMiniMapOn: 1, mapId: 23, miniMapIdx: 5, heroChar: 2,
    tickTime: -1, tickEvtNum: 40,
    timeCharCurIdx: 1, timeTimeCurIdx: 7, goalIdx: -1,
    charHp: [50, 3, 7, 12, 0],
    switchCharBytes: bank(4, 1), passCharBytes: bank(4, 2),
    swEventBytes: bank(0x5e, 3), swSituBytes: bank(8, 4), eachMapSituBytes: bank(7, 5),
    norObjBytes: bank(0x114, 6), doorBytes: bank(0x45, 7), doorExistBytes: bank(0x45, 8),
    topObjBytes: bank(0x45, 9), topObjMotBytes: bank(0x8a, 10), parObjBytes: bank(0x23, 11),
    zoneObjBytes: bank(0x98, 12),
    timelineBytes: new Array(0x84).fill(0xff).map((v, i) => (i % 11 === 0 ? 3 : v)),
    timelineCharBytes: bank(4, 14),
    itemSlots: [1, 5, -126, -90, 0], // mixed port-space ids incl. native-166 as s8 -90
  };
}

function sampleProfile() {
  const bank = (n, seed) => Array.from({ length: n }, (_, i) => (i * 5 + seed) % 256);
  return {
    clearCnt: 1, saveCnt: 9, invenCnt: 12, timeLCnt: 3, compPercent: 44,
    rankFlag: 1, rankFrameTimeMs: 1234567890123,
    endSwitchBytes: [0b10101010, 0xff, 0x01, 0x2a],
    missionSwitchBytes: bank(3, 1), listUpCharBytes: bank(4, 2),
    profileSwitchBytes: bank(0x1a, 3),
    playTimeMs: 54321, rankTimeMs: 999999999,
    // the RUN-local kg banks ride on game for the codec test; applyLoad keys
    // by field name, so the adapter keeps them on profile:
    selectSwitchBytes: bank(0x47, 4),
    keywordSwitchBytes: bank(0x35, 5),
    showCharBytes: bank(4, 6), miniMapBytes: bank(6, 7),
    padC9: 0,
  };
}

test('kg_h: byte-exact encode/decode round-trip + explicit 0x0E..0x11 ending-bank placement', () => {
  const p = sampleProfile();
  const bytes = encodeProfileSave(p);
  assert.equal(bytes.length, PROFILE_SAVE_BYTES);
  // ending bank bytes sit at 0x0E..0x11 (spec step 36 pin)
  assert.deepEqual([...bytes.subarray(0x0e, 0x12)], p.endSwitchBytes);
  const back = decodeProfileSave(bytes);
  for (const f of PROFILE_SAVE_FIELDS) {
    if (f.name === 'rankTimeMs' && p.clearCnt === 1) {
      // [rop3-parity-lifecycle] native @0x4e8cc `ldrd r0,r1,[r6]` — r6 is
      // &_lPlayTime (@0x4e860), not GameFrame+0x50: the CLAMPED PLAYTIME is
      // the clearCnt==1 rank slot (the old FRAME-slot pin was non-native).
      assert.equal(back.rankTimeMs, p.playTimeMs, 'clearCnt==1 stores the (clamped) playtime');
      continue;
    }
    assert.deepEqual(back[f.name], p[f.name], `kg_h ${f.name} round-trip`);
  }
  assert.deepEqual([...encodeProfileSave(back)], [...bytes], 're-encode byte-identical');
});

test('dg_u: byte-exact encode/decode round-trip for EVERY field (incl. -1 goalIdx, s16 tickTime, i64 timers)', () => {
  const g = sampleGame();
  const bytes = encodeRunSave(g);
  assert.equal(bytes.length, RUN_SAVE_BYTES);
  const back = decodeRunSave(bytes);
  for (const f of RUN_SAVE_FIELDS) {
    assert.deepEqual(back[f.name], g[f.name], `dg_u ${f.name} round-trip`);
  }
  // the -1 goal sentinel stores as 0xFF (native byte) and decodes back to -1
  assert.equal(bytes[0x20], 0xff);
  assert.equal(back.goalIdx, -1);
  assert.deepEqual([...encodeRunSave(back)], [...bytes], 're-encode byte-identical');
});

test('it_e: 16-slot bag, u8 record convention, -1 empty tail, dense round-trip', () => {
  const bytes = encodeItemSave({ itemSlots: [1, 5, -126, -90, 0] });
  assert.equal(bytes.length, ITEM_SAVE_BYTES);
  // -90 (port s8) stores as native 0x00A6 (166) — and r4,r4,#0xff @0x6953c
  assert.deepEqual([...bytes.subarray(6, 8)], [0xa6, 0x00]);
  // empty tail is 0xFFFF from slot 5 on
  assert.deepEqual([...bytes.subarray(10)], new Array(22).fill(0xff));
  const back = decodeItemSave(bytes);
  assert.deepEqual(back.itemSlots, [1, 5, 130, 166, 0]); // 166 decodes as 166, the VM bag's u8
  assert.deepEqual([...encodeItemSave(back)], [...bytes]);
  assert.deepEqual([...encodeItemSave({ itemSlots: [1, 5, 130, 166, 0] })], [...bytes], 'legacy s8 and u8 encode alike');
  // FULL 16-slot bag survives dense
  const full = { itemSlots: Array.from({ length: 16 }, (_, i) => i) };
  assert.deepEqual(decodeItemSave(encodeItemSave(full)).itemSlots, full.itemSlots);
});

/* ------------------------------------------------------- apply semantics -- */

test('applyLoad(full=true) restores EVERY field of BOTH records', () => {
  const game = sampleGame();
  const live = { ...game, swEventBytes: game.swEventBytes.map(() => 0), mapId: 99, timerLimitMs: 0 };
  const profile = { ...sampleProfile(), endSwitchBytes: [0, 0, 0, 0] };
  const kg = encodeProfileSave(profile);
  const dg = encodeRunSave(game);
  applyLoad(live, profile, { profile: kg, run: dg }, { full: true });
  for (const f of RUN_SAVE_FIELDS) assert.deepEqual(live[f.name], game[f.name], `continue restores ${f.name}`);
  const decoded = decodeProfileSave(kg);
  for (const f of PROFILE_SAVE_FIELDS) assert.deepEqual(profile[f.name], decoded[f.name], `continue restores kg ${f.name}`);
  assert.deepEqual(profile.endSwitchBytes, decoded.endSwitchBytes, 'ending bank lands');
});

test('RESTART_CARRYOVER_FIELDS is EXACTLY the kg_h field set — and restart mutates NOTHING on game', () => {
  assert.deepEqual(
    [...RESTART_CARRYOVER_FIELDS],
    [...PROFILE_SAVE_FIELDS.map((f) => f.name)],
    'RoP3 restart carries the WHOLE persistent record (mode 2 @0x4e950 reloads kg_h, re-inits dg_u) — not a hand-picked subset like RoP2 six',
  );
  const game = { ...sampleGame(), mapId: 99, swEventBytes: [1, 2, 3] };
  const before = JSON.stringify(game);
  const profile = { ...sampleProfile(), endSwitchBytes: [0, 0, 0, 0], clearCnt: 0 };
  const kg = encodeProfileSave(sampleProfile());
  const dg = encodeRunSave(sampleGame());
  applyLoad(game, profile, { profile: kg, run: dg }, { full: false });
  assert.equal(JSON.stringify(game), before, 'restart must not apply ANY dg_u field (no map, no timer, no event bank)');
  assert.equal(profile.clearCnt, 1);
  assert.deepEqual(profile.endSwitchBytes, [0b10101010, 0xff, 0x01, 0x2a]);
});

test('applyItemLoad(full=true) = Item_setSaveData wholesale; (full=false) = restart filter keeps EXACTLY 166..169', () => {
  const bytes = encodeItemSave({ itemSlots: [5, 100, 166, 167, 168, 169, 1] });
  // 166..169 (collection rewards); 5/100/1 are consumables
  const live = { itemSlots: [7, 8, 9] };
  applyItemLoad(live, bytes, { full: true });
  assert.deepEqual(live.itemSlots, [5, 100, 166, 167, 168, 169, 1]);
  const live2 = { itemSlots: [7, 8, 9] };
  applyItemLoad(live2, bytes, { full: false });
  // The saved bag is restored THEN filtered (@0x4dc50 then @0x4d5a4/@0x69680)
  assert.deepEqual(live2.itemSlots, [166, 167, 168, 169]);
  for (const t of [166, 167, 168, 169]) assert.ok(isCollItemRop3(t), `native ${t} kept`);
  assert.ok(isCollItemRop3(-87)); // legacy s8 169
  assert.ok(!isCollItemRop3(5) && !isCollItemRop3(165) && !isCollItemRop3(170));
});

/* ------------------------------------------------ fail-closed coverage --- */

test('decoders FAIL CLOSED: wrong size, oversized bag, out-of-domain slot values, >16 slots', () => {
  assert.throws(() => decodeRunSave(new Uint8Array(RUN_SAVE_BYTES - 1)), /exactly 1099 bytes/);
  assert.throws(() => decodeProfileSave(new Uint8Array(10)), /exactly 202 bytes/);
  assert.throws(() => decodeItemSave(new Uint8Array(ITEM_SAVE_BYTES + 1)), /exactly 32 bytes/);
  // a signed s16 (0x8000..0xFFFE) can never come from native (and #0xff)
  const bad = new Uint8Array(ITEM_SAVE_BYTES);
  bad[0] = 0x00; bad[1] = 0x80; // 0x8000
  assert.throws(() => decodeItemSave(bad), /corrupt record/);
  const big = new Uint8Array(ITEM_SAVE_BYTES);
  big[0] = 0xfe; big[1] = 0x00; // 254 > ITEM_RECORD_MAX_TYPE
  assert.throws(() => decodeItemSave(big), new RegExp(`0..${ITEM_RECORD_MAX_TYPE}`));
  // 255 is outside the 174-row catalog domain; live -1 would decode onto the
  // port's own empty marker — both fail closed on encode.
  assert.throws(() => encodeItemSave({ itemSlots: [255] }), /catalog domain/);
  assert.throws(() => encodeItemSave({ itemSlots: [-1] }), /empty marker/);
  assert.throws(() => encodeItemSave({ itemSlots: new Array(17).fill(1) }), /16 slots/);
  assert.throws(() => encodeRunSave({ tickTime: 40000 }), /s16/);
  assert.throws(() => decodeItemSave('not bytes'), /expected Uint8Array/);
});

test('applyItemLoad / applyLoad validate BEFORE mutating: corrupt record leaves live state untouched', () => {
  const live = { itemSlots: [5] };
  const corrupt = new Uint8Array(ITEM_SAVE_BYTES);
  corrupt[0] = 0x00; corrupt[1] = 0x80;
  assert.throws(() => applyItemLoad(live, corrupt, { full: true }), /corrupt record/);
  assert.deepEqual(live.itemSlots, [5], 'nothing was written before the throw');
  const g = { mapId: 7 };
  assert.throws(() => applyLoad(g, {}, { profile: new Uint8Array(3), run: undefined }, { full: true }), /exactly 202/);
  assert.equal(g.mapId, 7);
});

/* ------------------------------------------------------- host adapter ---- */

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

function makeSession() {
  const game = { mapId: 3, goalIdx: -1, timerLimitMs: 0, itemSlots: [], ...sampleGame() };
  delete game.itemSlots; game.itemSlots = [];
  const profile = { clearCnt: 0, endSwitchBytes: [0, 0, 0, 0] };
  return {
    game, profile,
    installed: [],
    saveGameState() { return { game: this.game, profile: this.profile, item: { itemSlots: this.game.itemSlots } }; },
    installRunSave(decoded, opts) { this.installed.push({ decoded, opts }); },
    // [p3-G3] no-incsavecnt-on-save: the saveType(0) arm @0x4f180 runs
    // GameData_incSaveCnt @0x4f0fc BEFORE the trio and the adapter now
    // requires the seam (fail-closed). The stub runs the REAL counter
    // (cap 0x1D, mission 6 at exactly 30) so saveCnt rides the envelope.
    incSaveCnt() { return incSaveCntRoP3(this.game); },
  };
}

test('adapter storage namespace: pack-3 keys ONLY (registry), never games 1/2', () => {
  const a = createRoP3SavesAdapter({ storage: fakeStorage() });
  assert.equal(a.envelopeKeys.runKey, 'roomofprey3.save.run');
  assert.equal(a.envelopeKeys.profileKey, 'roomofprey3.profile');
  assert.ok(!a.envelopeKeys.runKey.startsWith('roomofprey.save'));
  assert.ok(!a.envelopeKeys.runKey.startsWith('roomofprey2.save'));
});

test('saveRun + loadRun round-trip: the LIVE state comes back identical — including the bag (the RoP2 empty-bag defect regression)', () => {
  const session = makeSession();
  session.game.mapId = 23;
  session.game.itemSlots = [1, 130, 166, 7]; // native {1, 130, 166, 7}: the VM's u8 live bag
  session.profile.endSwitchBytes = [0x2a, 0, 0, 0];
  const storage = fakeStorage();
  const adapter = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  adapter.mount();
  assert.equal(adapter.hasRunSave(), false, 'fresh device has no run');
  assert.equal(adapter.saveRun(), true);
  assert.equal(adapter.hasRunSave(), true);

  // Wipe the live state (simulate a cold continue), then load.
  const game = session.game;
  const profile = session.profile;
  const saved = {
    game: { ...game },
    itemSlots: [...game.itemSlots],
  };
  game.mapId = 0; game.itemSlots = []; game.swEventBytes = []; game.timerLimitMs = 0;
  profile.endSwitchBytes = [0, 0, 0, 0];

  const decoded = adapter.loadRun({ full: true });
  assert.ok(decoded, 'load succeeded');
  // ---- the drop-a-field assertion: EVERY decoded field must be LIVE ----
  for (const f of RUN_SAVE_FIELDS) {
    assert.deepEqual(game[f.name], saved.game[f.name], `load DROPPED dg_u field ${f.name} (the empty-bag-class defect)`);
  }
  assert.deepEqual(game.itemSlots, saved.itemSlots, 'load dropped the decoded it_e bag — the exact RoP2 defect');
  for (const f of PROFILE_SAVE_FIELDS) {
    assert.deepEqual(profile[f.name], decoded.profile[f.name], `load DROPPED kg_h field ${f.name}`);
  }
  assert.equal(session.installed.length, 1);
  assert.equal(session.installed[0].opts.full, true);
});

test('restart load: kg_h restores, dg_u does NOT, bag filters to collection keys', () => {
  const session = makeSession();
  session.game.itemSlots = [1, 166, 100]; // native {1, 166, 100}
  session.profile.clearCnt = 1;           // kg_h carry-over to assert below
  const storage = fakeStorage();
  const adapter = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  adapter.saveRun();
  const game = session.game;
  const profile = session.profile;
  game.mapId = 0; game.itemSlots = [77]; // live pre-restart bag must NOT survive
  profile.clearCnt = 0;
  const decoded = adapter.loadRun({ full: false });
  assert.ok(decoded);
  assert.equal(game.mapId, 0, 'restart must not restore the saved map');
  assert.deepEqual(game.itemSlots, [166], 'restart keeps EXACTLY the coll types 166..169 from the saved bag');
  assert.equal(profile.clearCnt, 1, 'kg_h carry-over landed');
  assert.equal(session.installed.at(-1).opts.full, false);
});

test('adapter fails CLOSED on corrupt envelopes and leaves live state untouched', () => {
  const session = makeSession();
  const good = fakeStorage();
  createRoP3SavesAdapter({ storage: good, session, publish: () => {} }).saveRun();
  const env = JSON.parse(good.data['roomofprey3.save.run']);

  const cases = {
    'garbage JSON': 'this is not json {{{',
    'foreign format': JSON.stringify({ ...env, format: 'roomofprey2-native-save-v1' }),
    'missing it_e half': JSON.stringify((( { it_e, ...rest }) => rest)(env)),
    'short it_e half': JSON.stringify({ ...env, it_e: 'ff'.repeat(ITEM_SAVE_BYTES - 1) }),
    'corrupt it_e body': JSON.stringify({ ...env, it_e: 'ff'.repeat(30) + '0080' }),
    'truncated kg_h half': JSON.stringify({ ...env, kg_h: env.kg_h.slice(0, 8) }),
  };
  const errors = [];
  const publish = (k, v) => { if (k === 'rop3SaveError') errors.push(v); };
  for (const [label, rawValue] of Object.entries(cases)) {
    const storage = fakeStorage({ 'roomofprey3.save.run': rawValue });
    const s = makeSession();
    s.game.mapId = 42; s.game.itemSlots = [9];
    const adapter = createRoP3SavesAdapter({ storage, session: s, publish });
    assert.equal(adapter.loadRun({ full: true }), null, `${label} must load nothing`);
    assert.equal(s.game.mapId, 42, `${label}: live map untouched`);
    assert.deepEqual(s.game.itemSlots, [9], `${label}: live bag untouched`);
    assert.equal(s.installed.length, 0, `${label}: no handoff fired`);
  }
  assert.ok(errors.length >= Object.keys(cases).length - 1, 'every corrupt path published rop3SaveError');
  // hasRunSave also refuses a partial trio
  assert.equal(
    createRoP3SavesAdapter({ storage: fakeStorage({ 'roomofprey3.save.run': JSON.stringify((( { it_e, ...rest }) => rest)(env)) }) }).hasRunSave(),
    false,
  );
});

test('saveProfile/loadProfile envelope under roomofprey3.profile; default never throws on a fresh device', () => {
  const storage = fakeStorage();
  const adapter = createRoP3SavesAdapter({ storage, publish: () => {} });
  assert.equal(adapter.loadProfile().via, 'default');
  assert.ok(adapter.saveProfile({ options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 2, 3, 4] }));
  const p = adapter.loadProfile();
  assert.deepEqual(p.endings, [1, 2, 3, 4]);
  assert.equal(p.via, 'profile');
  assert.equal(adapter.clearAll(), true);
  assert.equal(adapter.loadProfile().via, 'default');
});

/* ------------------------------- ending bank + imported section cascade -- */

test('ENDING ids 0..29 set bit id in the 4-byte kg_h bank via the IMPORTED cascade; id 30 rejected; section cascade per catalog', { skip: !staged }, () => {
  // import-ONLY: setSwitchEndOn/setMissionSwitch come from catalogs3.js
  // (a sibling job owns that file — this test never edits or re-implements it).
  const state = c3.createRoP3ContentState();
  for (let id = 0; id < 30; id += 1) {
    const res = c3.setSwitchEndOn(state, cat, id);
    assert.equal(res.applied, true, `id ${id} applied`);
    assert.equal(c3.getEndSwitch(state, id), 1);
    const section = c3.endSectionOf(cat, id);
    assert.ok([0, 1, 2, 3, 4].includes(section), `id ${id} section ${section}`);
    if (section === 0) assert.equal(c3.getMissionSwitch(state, 4), 1, `id ${id} -> mission 4`);
    if (section === 1) assert.equal(c3.getMissionSwitch(state, 5), 1, `id ${id} -> mission 5`);
    if (section === 2) {
      assert.equal(c3.getMissionSwitch(state, 0xe), 1, `id ${id} -> mission 0xE`);
      assert.equal(state.clearCnt, 1, `id ${id} section 2 also sets setClearCnt(1)`);
    }
  }
  assert.equal(c3.setSwitchEndOn(state, cat, 30).applied, false, 'id 30 rejected by the <=0x1D guard @0x4f45c');
  assert.equal(c3.getOpenEndCnt(state), 30);
  // The bank round-trips through kg_h bytes 0x0E..0x11 (LSB-first 1-bit, 30 ids)
  const bytes = encodeProfileSave({ endSwitchBytes: [...state.endSwitchBytes] });
  assert.deepEqual([...bytes.subarray(0x0e, 0x12)], state.endSwitchBytes);
  assert.equal(decodeProfileSave(bytes).endSwitchBytes.join(','), state.endSwitchBytes.join(','));
});

test('[P3-C31] dg_u+0x19 is the RAW _iMiniMapIdx byte: 1 and 255 round-trip, the signed -1 is refused', () => {
  assert.equal(RUN_SAVE_FIELDS.find((f) => f.name === 'miniMapIdx').offset, 0x19);
  for (const v of [1, 255]) {
    const bytes = encodeRunSave({ ...sampleGame(), miniMapIdx: v });
    assert.equal(bytes[0x19], v);
    assert.equal(decodeRunSave(bytes).miniMapIdx, v);
  }
  assert.throws(() => encodeRunSave({ ...sampleGame(), miniMapIdx: -1 }), RangeError);
});

test('saveCollectionReward = GameData_saveType(2) @0x4f168: cash + it_e + kg_h, NO incSaveCnt, stored dg_u kept (P3-C34)', () => {
  assert.equal(u32(0x8dae8), 0xe3a00002, 'CollMain_Proc state 5: mov r0,#2');
  assert.equal(bt(0x8daec), 0x4f144, 'bl GameData_saveType');
  assert.equal(bt(0x4f15c), 0x4f168, 'table[2]');
  assert.equal(bt(0x4f168), 0x4e2b0, 'saveCashData');
  assert.equal(bt(0x4f16c), 0x4e34c, 'saveItemData');
  assert.equal(u32(0x4f170), 0xe8bd4010, 'falls through: pop {r4,lr}');
  assert.equal(bt(0x4f174), 0x4e714, 'b saveKGameData');
  assert.equal(bt(0x4f158), 0x4f194, 'table[1]');
  assert.equal(bt(0x4f19c), 0x4e34c, 'case 1 tails into saveItemData (no K)');
  const zero = (n) => new Array(n).fill(0);
  const game = {
    clearCount: 0, saveCnt: 3, invenCnt: 0, timeLCnt: 0, compPercent: 0, rankFlag: 0,
    rankFrameTimeMs: 0, playTimeMs: 5000, rankTimeMs: 0,
    listUpCharBytes: zero(4), showCharBytes: zero(4), miniMapBytes: zero(6),
    swMissionBytes: zero(3), swProfileBytes: zero(26), swKeywordBytes: zero(53), swSelectBytes: zero(0x47),
    itemSlots: [1],
  };
  const profile = { endings: [0, 0, 0, 0], options: [3, 1, 1, 4, 0, 1, 0] };
  let inc = 0; let folds = 0;
  const session = {
    saveGameState: () => ({ game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)), mapId: 9 }, profile: projectProfileSave(game, profile), item: { itemSlots: game.itemSlots } }),
    foldPlaytimeForSave: () => { folds += 1; },
    incSaveCnt: () => { inc += 1; return incSaveCntRoP3(game); },
  };
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  assert.equal(saves.saveRun(), true); // the stored trio (dg_u mapId 9)
  const before = JSON.parse(storage.data['roomofprey3.save.run']);
  inc = 0; folds = 0;
  setMissionSwitchRoP3(game, 0x10, 1); // the char reward's mission (CollMain_Proc @0x8db1c)
  assert.equal(saves.saveCollectionReward({ itemSlots: [1, 0xa6], cash: [0, 2, 0, 2, 2], collItem: [1, 0, 0, 0] }), true);
  const env = JSON.parse(storage.data['roomofprey3.save.run']);
  assert.equal(env.dg_u, before.dg_u, 'saveType(2) writes no dg_u');
  const kg = decodeProfileSave(fromHex(env.kg_h));
  assert.equal((kg.missionSwitchBytes[0x10 >> 3] >> (0x10 & 7)) & 1, 1, 'mission 16 rode the K leg');
  assert.equal(kg.saveCnt, game.saveCnt, 'the K leg carries the live counter — no incSaveCnt');
  assert.equal(inc, 0);
  assert.equal(folds, 1, 'saveKGameData clamp-fold ran once');
  assert.equal(env.it_e.slice(0, 8), '0100a600', 'it_e = [1, 166] (0x00A6)');
  assert.deepEqual(JSON.parse(storage.data['roomofprey3.save.c_d']).collItem, [1, 0, 0, 0]);
  assert.equal(saves.hasRunSave(), true);
});

test('saveCollectionReward without a run save: kg_h + it_e only (isLoadGDExist still false); no seam -> nothing written (P3-C34)', () => {
  const zero = (n) => new Array(n).fill(0);
  const game = {
    clearCount: 0, saveCnt: 3, invenCnt: 0, timeLCnt: 0, compPercent: 0, rankFlag: 0,
    rankFrameTimeMs: 0, playTimeMs: 5000, rankTimeMs: 0,
    listUpCharBytes: zero(4), showCharBytes: zero(4), miniMapBytes: zero(6),
    swMissionBytes: zero(3), swProfileBytes: zero(26), swKeywordBytes: zero(53), swSelectBytes: zero(0x47),
    itemSlots: [],
  };
  const profile = { endings: [0, 0, 0, 0], options: [3, 1, 1, 4, 0, 1, 0] };
  let folds = 0;
  const session = {
    saveGameState: () => ({ game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)) }, profile: projectProfileSave(game, profile), item: { itemSlots: game.itemSlots } }),
    foldPlaytimeForSave: () => { folds += 1; },
    incSaveCnt: () => { throw new Error('saveType(2) never runs GameData_incSaveCnt (case 0 @0x4f180 only)'); },
  };
  const storage = fakeStorage(); // a fresh device: no run envelope at all
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  setMissionSwitchRoP3(game, 0x11, 1); // the keyword reward's mission (CollMain_Proc @0x8dbb0)
  assert.equal(saves.saveCollectionReward({ itemSlots: [0xa7], cash: [0, 0, 0, 0, 0], collItem: [0, 1, 0, 0] }), true);
  const env = JSON.parse(storage.data['roomofprey3.save.run']);
  // The writer inserts format, savedAtMs, it_e, kg_h in that order: compare the SORTED key list.
  assert.deepEqual(Object.keys(env).sort(), ['format', 'it_e', 'kg_h', 'savedAtMs'], 'no dg_u is fabricated');
  assert.equal(env.format, 'roomofprey3-native-save-v1');
  assert.equal(env.it_e, 'a700' + 'ffff'.repeat(15), 'it_e = [167] (0x00A7) + 15 empty slots');
  const kg = decodeProfileSave(fromHex(env.kg_h));
  assert.equal((kg.missionSwitchBytes[0x11 >> 3] >> (0x11 & 7)) & 1, 1, 'mission 17 rode the K leg');
  assert.equal(kg.saveCnt, 3, 'no incSaveCnt');
  assert.equal(folds, 1, 'saveKGameData clamp-fold ran once');
  assert.equal(saves.hasRunSave(), false, 'isLoadGDExist @0x4d53c needs kg_h + dg_u + it_e');
  assert.deepEqual(JSON.parse(storage.data['roomofprey3.save.c_d']).collItem, [0, 1, 0, 0]);
  // No saveGameState seam: the K leg cannot be built, so the whole save is refused.
  const errs = [];
  const bare = fakeStorage();
  const noSeam = createRoP3SavesAdapter({ storage: bare, session: {}, publish: (k, v) => { if (k === 'rop3SaveError') errs.push(v); } });
  assert.equal(noSeam.saveCollectionReward({ itemSlots: [0xa6], cash: [0, 2, 0, 0, 0], collItem: [1, 0, 0, 0] }), false);
  assert.deepEqual(Object.keys(bare.data), [], 'neither the run key nor the c_d key is written');
  assert.equal(errs.length, 1);
  assert.match(errs[0], /saveGameState seam missing/);
});

test('it_e decodes the native u8 type: a restored item >= 128 arms (changeUseItem @0x4f6d4) and matches cond 5 / cond 12', () => {
  const rec = encodeItemSave({ itemSlots: [161, 5] });
  assert.deepEqual(decodeItemSave(rec).itemSlots, [161, 5]);
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.game.itemSlots = decodeItemSave(rec).itemSlots; // what the Continue landing installs (app.js importRoP3RunRecord)
  s.confirmItemUseSlot(0);
  assert.deepEqual(s.game.useData, [161, -1], 'armed (an s8 -95 was treated as "no item" and cleared)');
  assert.equal(s.game.cursorType, 1);
  const condNode = (code, operands) => ({ kind: 'cond', code, operands: Uint8Array.from(operands), offset: 0 });
  assert.equal(s.evaluateCondition(condNode(12, [161]), 0), true, 'useItemIdEq(161)');
  assert.equal(s.evaluateCondition(condNode(5, [161]), 0), true, 'haveItem(161)');
});

test('Item_removeAllExceptCollItem @0x69680: keeps 166..169 (u16)(type - 0xA6) <= 3 (P3-C35)', () => {
  assert.equal(u32(0x696c0), 0xe24330a6, 'sub r3,r3,#0xa6');
  assert.equal(u32(0x696c4), 0xe1a03803, 'lsl r3,r3,#0x10');
  assert.equal(u32(0x696c8), 0xe3530803, 'cmp r3,#0x30000');
  assert.equal(bt(0x696cc), 0x696a4, 'bls keep');
  assert.equal(bt(0x4d5c8), 0x69680, 'initItemData: Item_removeAllExceptCollItem');
  assert.equal(bt(0x4d5d0), 0x6943c, 'initItemData: Item_createItem');
  const keep = (b) => b.filter(isCollItemRop3);
  assert.deepEqual(keep([0xa5, 0xa6, 0xa9, 0xaa, 5, 0xa7, 0xa8]), [0xa6, 0xa9, 0xa7, 0xa8]);
  assert.deepEqual(keep(Array.from({ length: 16 }, (_, i) => 0xa0 + i)), [0xa6, 0xa7, 0xa8, 0xa9]);
  assert.deepEqual(keep([0xa8, 0xa7, 0xa6, 0xa9, 0xa9, 1]), [0xa8, 0xa7, 0xa6, 0xa9, 0xa9]);
  assert.deepEqual(keep([5, 7, 9]), []);
});

test('saves.freshRunBag: modes 0/3 open with stored 166..169 (P3-C35)', () => {
  const hex = (b) => Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
  const storage = fakeStorage();
  const errs = [];
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: (k, v) => { errs.push(`${k}:${v}`); } });
  // Stored envelope with coll and consumables -> returns filtered coll items
  storage.setItem('roomofprey3.save.run', JSON.stringify({
    format: 'roomofprey3-native-save-v1',
    savedAtMs: 1,
    it_e: hex(encodeItemSave({ itemSlots: [0xa6, 5, 0xa9, 0x20, 0xa7] })),
  }));
  assert.deepEqual(saves.freshRunBag(), [166, 169, 167]);
  // No envelope -> []
  storage.removeItem('roomofprey3.save.run');
  assert.deepEqual(saves.freshRunBag(), []);
  // Envelope without it_e -> []
  storage.setItem('roomofprey3.save.run', JSON.stringify({ format: 'roomofprey3-native-save-v1', savedAtMs: 1 }));
  assert.deepEqual(saves.freshRunBag(), []);
  // Corrupt it_e -> [] and rop3SaveError matching /decodeItemSave/
  storage.setItem('roomofprey3.save.run', JSON.stringify({
    format: 'roomofprey3-native-save-v1',
    savedAtMs: 1,
    it_e: 'fe00' + 'ffff'.repeat(15),
  }));
  errs.length = 0;
  assert.deepEqual(saves.freshRunBag(), []);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /rop3SaveError:.*decodeItemSave/);
  // Nothing is written
  assert.deepEqual(Object.keys(storage.data), ['roomofprey3.save.run']);
});



