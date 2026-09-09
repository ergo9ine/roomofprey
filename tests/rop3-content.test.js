/** RoP3 content-catalog proofs (WAVE-2, node only — no browser, no images).
 *
 * Oracles: the staged pack public/assets3/{catalogs,content,manifest,maps}.json
 * (row bodies verbatim from records 0004..0014, sha256 = manifest), the
 * independent re-parse framing table (.analysis/rop3/spec-port/content-systems.md
 * §Independent catalog re-parse) and the native accessors (CSV_getOffset
 * @0x6a47c / CSV_getByte @0x6a6b8 / CSV_getText @0x6a4dc, getters @0x6a53c
 * ..0x6a888, cascade @0x4f458/@0x4eda4, timeline @0x522d8, goals @0x86514).
 *
 * Proves: 11/11 exact row counts + byte-exact [u16 size][body] framing (sha256
 * against the manifest), every getter returns its proven column on REAL rows
 * (full parity against the extractor's content.json, incl. keyword getChar
 * col3 and endings section col2), the DI_08 45-vs-50 verdict from the bytes,
 * the new banks' round-trips, the ending->section->mission->clear cascade for
 * ALL 30 ending ids, and that a malformed group THROWS (never silent '').
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import * as c3 from '../src/resources/rop3/catalogs3.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const A3 = path.join(ROOT, 'public', 'assets3');
const CORPUS = path.join(ROOT, '.analysis', 'rop3', 'assets');
const staged = fs.existsSync(path.join(A3, 'manifest.json'));
// Honest skip ONLY for a dev checkout without the pack (mirrors rop3-boot.test.js).
const DEV_SKIP = !staged && !fs.existsSync(CORPUS);
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const catalogsJson = staged ? readJson(path.join(A3, 'catalogs.json')) : null;
const contentJson = staged ? readJson(path.join(A3, 'content.json')) : null;
const manifestJson = staged ? readJson(path.join(A3, 'manifest.json')) : null;
const mapsJson = staged ? readJson(path.join(A3, 'maps.json')) : null;
const GROUPS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const cat = staged ? c3.loadRoP3Catalogs(catalogsJson) : null;
const content = staged ? c3.loadRoP3Content(contentJson) : null;
const bodyBytes = (g, row) => Buffer.from(catalogsJson.groups[String(g).padStart(2, '0')].rows[row].hex, 'hex');
const sgn = (v) => (v > 127 ? v - 256 : v);
const u8id = (v) => (v === 0xff ? -1 : v);

/* ------------------------------- loader ---------------------------------- */

test('rop3 catalogs: 11 zero-padded groups with the exact expected row counts', { skip: DEV_SKIP }, () => {
  assert.equal(catalogsJson.format, 'roomofprey3-catalogs-v1');
  for (const g of GROUPS) {
    const key = String(g).padStart(2, '0'); // %02d, NOT RoP2's %d
    const group = catalogsJson.groups[key];
    assert.equal(group.name, `d/DI_${key}`, 'zero-padded record name');
    assert.equal(c3.roP3RowCount(cat, g), c3.ROP3_EXPECTED_ROWS[g], `group ${key} rows`);
  }
  assert.deepEqual(
    GROUPS.map((g) => c3.roP3RowCount(cat, g)),
    [12, 100, 174, 77, 142, 30, 210, 93, 45, 20, 118],
    'the measured row-count vector',
  );
  assert.equal(c3.ROP3_EAGER_GROUPS.length, 9);
  assert.deepEqual(Object.keys(c3.ROP3_LAZY_GROUPS).map(Number), [7, 10], 'lazy goals+timeline');
});

test('rop3 catalogs: byte-exact [u16LE size][body] framing — blobs re-hash to the manifest', { skip: DEV_SKIP }, () => {
  for (const g of GROUPS) {
    const group = cat.groups[g];
    const parts = [];
    let walk = 0;
    for (const body of group.rows) {
      const header = Buffer.alloc(2);
      header.writeUInt16LE(body.length);
      parts.push(header, Buffer.from(body));
      walk += body.length + 2; // CSV_getOffset: acc += size + 2
    }
    const blob = Buffer.concat(parts);
    const rec = manifestJson.records.find((r) => r.name === group.name);
    assert.equal(walk, group.byteLength, `${group.name} exact-EOF walk`);
    assert.equal(blob.length, rec.size, `${group.name} size vs manifest`);
    assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), rec.sha256,
      `${group.name} sha256 — framing cannot drift one byte`);
  }
});

/* ---------------------- getter -> column, real rows ----------------------- */

test('rop3 getters read their proven columns on real rows (full parity vs content.json)', { skip: DEV_SKIP }, () => {
  // g0 chars: cols 2/3/4 + col5 skip 0/1/2 (talent = dead text, still correct)
  contentJson.chars.forEach((row, i) => {
    assert.equal(c3.getCharAge(cat, i), row.age);
    assert.equal(c3.getCharSex(cat, i), row.sex);
    // CSV_getByte mirrors ldrsb: heights >=128 come back SIGNED (-82 == 174);
    // the extractor stores the unsigned byte, mask to compare.
    assert.equal(c3.getCharHeight(cat, i) & 0xff, row.height, `char ${i} height col4`);
    assert.equal(c3.getCharName(cat, i), row.name, `char ${i} name col5 skip0`);
    assert.equal(c3.getCharJob(cat, i), row.job);
    assert.equal(c3.getCharTalent(cat, i), row.talent);
    assert.equal(bodyBytes(0, i)[0], row.age, 'col2 == body[0]');
  });
  // g1 profiles: 100 = chars 0..9 x stride 10
  contentJson.profiles.forEach((row, i) => {
    assert.equal(c3.getProfileSubect(cat, i), row.subject, `profile ${i} subject col2 skip0`);
    assert.equal(c3.getProfileDsc(cat, i), row.dsc);
    assert.equal(row.char, Math.floor(i / 10), 'stride 10');
  });
  // g2 items: FOUR mix slots (col=slot+2), disAsm col6, name/dsc col7
  contentJson.items.forEach((row, i) => {
    assert.equal(row.mix.length, 4, 'RoP3 widened mix to 4 slots');
    row.mix.forEach((m, slot) => assert.equal(c3.getMixIdx(cat, i, slot), m, `item ${i} mix[${slot}]`));
    assert.equal(c3.getDisAsmIdx(cat, i), row.disAsm);
    assert.equal(c3.getRoP3ItemName(cat, i), row.name);
    assert.equal(c3.getRoP3ItemDsc(cat, i), row.dsc);
  });
  assert.throws(() => c3.getMixIdx(cat, 0, 4), RangeError, 'slot 4 does not exist');
  // g3 recipes col2..5 (native callers u8-mask; accessors stay signed like ldrsb)
  contentJson.recipes.forEach((row, i) => {
    const u = (col) => u8id(bodyBytes(3, i)[col - 2]);
    assert.equal(u(2), row.in0); assert.equal(u(3), row.in1);
    assert.equal(u(4), row.result0);
    assert.equal(row.result1 === null ? -1 : u(5), row.result1 === null ? -1 : row.result1);
    assert.equal(c3.getRecipeInput(cat, i, 0), sgn(bodyBytes(3, i)[0]), 'getter == signed body[col-2]');
    assert.equal(c3.getRecipeResult(cat, i, 1), sgn(bodyBytes(3, i)[3]));
  });
  // g4 disAsm: outputs derived from the three raw slot bytes @0x6a830 rule
  contentJson.disassembly.forEach((row, i) => {
    const b = [c3.getItemIdxDisAsm(cat, i, 0), c3.getItemIdxDisAsm(cat, i, 1), c3.getItemIdxDisAsm(cat, i, 2)];
    const outs = [];
    if (sgn2u8(b[0]) !== 0xff) {
      outs.push(sgn2u8(b[0]));
      if (b[1] >= 0) {
        outs.push(sgn2u8(b[1]));
        if (b[2] >= 0) outs.push(sgn2u8(b[2]));
      }
    }
    assert.deepEqual(row.outputs, b[0] === 0 && b[1] === 0 && b[2] === 0 ? [] : outs, `disasm row ${i}`);
  });
  function sgn2u8(v) { return v & 0xff; }
  // g5 endings: section col2 (NEW) + 4 strings col3 skip 0..3
  contentJson.endings.forEach((row, i) => {
    assert.equal(c3.getEndSection(cat, i), row.section, `ending ${i} section col2`);
    assert.equal(c3.getEndTitle(cat, i), row.title);
    assert.equal(c3.getEndSummary(cat, i), row.summary);
    assert.equal(c3.getEndDsc(cat, i), row.dsc);
    assert.equal(c3.getEndHint(cat, i), row.hint);
  });
  assert.equal(c3.getEndSection(cat, 26), 2, 'the ONLY clear-arming ending');
  assert.equal(c3.getEndSection(cat, 27), 4);
  // g6 keywords incl. the NEW getChar col3
  contentJson.keywords.forEach((row, i) => {
    assert.equal(c3.getKeywordCategory(cat, i), row.category, `kw ${i} category col2`);
    assert.equal(c3.getKeywordGetChar(cat, i), row.getChar, `kw ${i} getChar col3 NEW`);
    assert.equal(c3.getKeywordRoomIdx(cat, i), row.roomIdx, `kw ${i} roomIdx col4`);
    const imgRaw = c3.getKeywordImgIdx(cat, i);
    assert.equal(row.imgIdx, imgRaw < 0 ? null : imgRaw, `kw ${i} imgIdx col5 (null when negative)`);
    assert.equal(c3.getKeywordSubect(cat, i), row.subject);
    assert.equal(c3.getKeywordDsc(cat, i), row.dsc);
  });
  // the three NEW banks + the mini-map room titles
  contentJson.goals.forEach((row, i) => {
    assert.equal(c3.getGoalTitle(cat, i), row.title, `goal ${i} col2 skip0`);
    assert.equal(c3.getGoalDsc(cat, i), row.dsc);
  });
  contentJson.roomTitles.forEach((row, i) => {
    assert.equal(c3.getRoomTitle(cat, i), row.name, `room ${i} col2 skip0`);
  });
  contentJson.missions.forEach((row, i) => {
    assert.equal(c3.getMissionTitle(cat, i), row.title);
    assert.equal(c3.getMissionDsc(cat, i), row.dsc);
  });
  contentJson.timeline.forEach((row, i) => {
    assert.equal(c3.getTimeLineDsc(cat, i), row.dsc, `timeline ${i} col2`);
  });
  assert.equal(c3.getMissionTitle(cat, 8), '스케쥴러');
});

/* ------------------------- DI_08 45-vs-50 verdict ------------------------- */

test('d/DI_08 is 45 well-formed rows, not 5 dropped ones: framing is byte-exact', { skip: DEV_SKIP }, () => {
  assert.equal(mapsJson.mapCount, 50, '50 mf map-files exist');
  assert.equal(c3.roP3RowCount(cat, 8), 45);
  const g8 = catalogsJson.groups['08'];
  let total = 0;
  for (const row of g8.rows) {
    const b = Buffer.from(row.hex, 'hex');
    total += row.size + 2;
    assert.equal(b[b.length - 1], 0x00, `row ${row.index}: exactly one reserved 0x00 tail`);
    assert.equal(1 + b[0] + 1, b.length, `row ${row.index}: [len][text][00] consumes the whole body`);
    assert.match(c3.getRoomTitle(cat, row.index), /\S/, 'decodes to a real caption');
  }
  assert.equal(total, g8.byteLength, 'EOF walk lands exactly on the record end');
  const rec = manifestJson.records.find((r) => r.name === 'd/DI_08');
  assert.equal(g8.byteLength, rec.size);
  // A framing error cannot produce this: a one-byte drift breaks the u16 size
  // chain (the 500-byte walk + sha256 above would fail) or misaligns the
  // [len][text][00] shape — every one of the 45 rows is structurally perfect.
  // The space is the MINIMAP space, not the map-file space:
  const roomIdxMax = Math.max(...contentJson.keywords.map((k) => k.roomIdx));
  assert.ok(roomIdxMax <= 44, `keyword.roomIdx lives in 0..44 (max seen ${roomIdxMax})`);
  assert.equal(c3.getRoomTitle(cat, 43), '???', 'row 43 is a literal placeholder caption');
  assert.notEqual(contentJson.roomTitles[43].name, mapsJson.maps[43].name,
    'group-8 row ids do NOT track map-file ids — own 0..44 mini-map space');
  assert.throws(() => c3.getRoomTitle(cat, 45), RangeError, 'no row 45: map files 45..49 never draw a title');
});

/* -------------------------- fail-closed parsing --------------------------- */

test('malformed groups throw — never silent empty strings', { skip: DEV_SKIP }, () => {
  const clone = () => structuredClone(catalogsJson);
  // 1) string length byte points past the body
  {
    const j = clone();
    const r = j.groups['07'].rows[3];
    const b = Buffer.from(r.hex, 'hex');
    b[0] = b.length + 5; // claim a longer title than the row holds
    r.hex = b.toString('hex');
    assert.throws(() => c3.loadRoP3Catalogs(j), /row 3 (framing|missing string)/, 'shape walk catches overrun');
  }
  // 2) odd hex
  {
    const j = clone();
    j.groups['02'].rows[9].hex = '0f';
    assert.throws(() => c3.loadRoP3Catalogs(j), /size .*!=|malformed/, 'size vs body mismatch');
  }
  // 3) wrong declared count
  {
    const j = clone();
    j.groups['09'].count = 21;
    assert.throws(() => c3.loadRoP3Catalogs(j), /count/, 'mission bank count guard');
  }
  // 4) byteLength vs EOF walk
  {
    const j = clone();
    j.groups['10'].byteLength += 2;
    assert.throws(() => c3.loadRoP3Catalogs(j), /EOF/, 'EOF walk vs byteLength');
  }
  // 5) missing group (e.g. d/DI_07 renamed to %d style)
  {
    const j = clone();
    j.groups['7'] = j.groups['07']; j.groups['7'].name = 'd/DI_7';
    delete j.groups['07'];
    assert.throws(() => c3.loadRoP3Catalogs(j), /missing or mislabelled/);
  }
  // accessors throw out-of-range instead of returning ''
  assert.throws(() => c3.getTimeLineDsc(cat, 118), RangeError);
  assert.throws(() => c3.getRoomTitle(cat, -1), RangeError);
  assert.throws(() => c3.csvText(cat, 5, 0, 3, 9), RangeError, 'skip past the last string');
  const kw0BodyLen = bodyBytes(6, 0).length;
  assert.throws(() => c3.csvByte(cat, 6, 0, kw0BodyLen + 2), RangeError, `col past the ${kw0BodyLen}-byte body`);
});

/* --------------------------- bit-pack references -------------------------- */

test('switch-bank packings: 1-bit LSB-first and 2-bit MSB-first, hand-computed bytes', { skip: DEV_SKIP }, () => {
  const m = new Array(3).fill(0);
  for (let id = 0; id < 20; id += 1) c3.bits1Set(m, id, 1);
  assert.deepEqual([...m], [0xff, 0xff, 0x0f], '_switchMission: 20 ids LSB-first');
  const e = new Array(4).fill(0);
  for (let id = 0; id < 30; id += 1) c3.bits1Set(e, id, 1);
  assert.deepEqual([...e], [0xff, 0xff, 0xff, 0x3f], '_switchEnd: 30 ids');
  const k = [];
  for (let id = 0; id < 210; id += 1) c3.bits2Set(k, id, 3);
  assert.equal(k.length, 53, '_switchKeyword 53B');
  assert.ok(k.slice(0, 52).every((b) => b === 0xff), '2-bit MSB-first all-3 == 0xFF');
  assert.equal(k[52], 0xf0, 'ids 210/211 are the two unused slots of the 53rd byte');
  const one = [];
  c3.bits2Set(one, 0, 1); assert.equal(one[0], 0x40, 'id0 occupies bits 7..6');
  c3.bits2Set(one, 1, 1); assert.equal(one[0], 0x50, 'id1 bits 5..4');
  c3.bits2Set(one, 2, 1); c3.bits2Set(one, 3, 1); assert.equal(one[0], 0x55, 'ids 0..3 fill byte0 with 01s (MSB-first)');
  c3.bits2Set(one, 4, 1); assert.equal(one[1], 0x40, 'id4 starts a new MSB-first byte');
  // round-trip
  for (let id = 0; id < 210; id += 1) {
    c3.bits2Set(k, id, id % 4);
    assert.equal(c3.bits2Get(k, id), id % 4, `keyword ${id} round-trip`);
  }
  // profile-acquire guard (ops 102/103): cur>1 bails; write value is constant 2
  const p = [];
  assert.equal(c3.acquireProfileSwitch(p, 7), true);
  assert.equal(c3.bits2Get(p, 7), 2);
  c3.bits2Set(p, 7, 3);
  assert.equal(c3.acquireProfileSwitch(p, 7), false, 'read profiles are never rewound');
  // keyword-acquire guard (ops 99/100): only cur<=1 and differing
  const kb = [];
  assert.equal(c3.acquireKeywordSwitch(kb, 5, 2), true);
  assert.equal(c3.acquireKeywordSwitch(kb, 5, 3), false, 'cur 2 > 1 blocks');
  c3.bits2Set(kb, 6, 0);
  assert.equal(c3.acquireKeywordSwitch(kb, 6, 0), false, 'same value is a no-op');
});

/* ---------------------------- new-game defaults --------------------------- */

test('content state defaults match initD/initKGameData', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  assert.equal(st.goalIdx, -1, '_iGoalIdx inits to -1 (mvn r7,#0 @0x4d8bc/strb @0x4d984), NOT 0 — errata §7');
  assert.equal(st.miniMapIdx, 0);
  assert.equal(st.clearCnt, 0);
  assert.equal(st.timelineBank.length, 132, '_iTimeLData st_size 132 = 4x33 (not 12x33)');
  assert.ok(st.timelineBank.every((b) => b === 0xff), 'memset 0xFF');
  assert.deepEqual([...st.timelineSwitchBytes], [0, 0, 0, 0], 'all four tabs locked');
  assert.deepEqual([...st.endSwitchBytes], [0, 0, 0, 0]);
  assert.deepEqual([...st.missionSwitchBytes], [0, 0, 0]);
});

/* ------------------------- ending cascade, all 30 ids --------------------- */

test('setSwitchEndOn cascade: per-ending mission bits and clearCnt', { skip: DEV_SKIP }, () => {
  const MEASURED = { 24: 1, 26: 2, 27: 4, 28: 3, 29: 3 }; // ids not listed = section 0
  for (let id = 0; id < 30; id += 1) {
    const st = c3.createRoP3ContentState();
    const res = c3.setSwitchEndOn(st, cat, id);
    const section = MEASURED[id] ?? 0;
    assert.equal(res.applied, true);
    assert.equal(res.section, section, `ending ${id} section from d/DI_05 col2`);
    assert.equal(c3.getEndSwitch(st, id), 1, 'end bit set');
    assert.equal(c3.getOpenEndCnt(st), 1);
    const armed = res.missions.map((m) => m.mission);
    const expected = section === 0 ? [4] : section === 1 ? [5] : section === 2 ? [14] : [];
    assert.deepEqual(armed, expected, `ending ${id} arms missions ${JSON.stringify(expected)}`);
    for (const mid of expected) assert.equal(c3.getMissionSwitch(st, mid), 1);
    assert.equal(st.clearCnt, section === 2 ? 1 : 0, `ending ${id} clearCnt`);
    // no collateral: only the mapped mission + (for 26) nothing else
    const otherMissions = [4, 5, 14].filter((m) => !expected.includes(m))
      .filter((m) => c3.getMissionSwitch(st, m) === 1);
    assert.deepEqual(otherMissions, []);
    assert.equal(c3.getOpenMissionCnt(st), expected.length, `only the cascaded missions are set`);
  }
  // native id<=0x1D guard — 30 and -1 are silently rejected, nothing mutates
  for (const bad of [30, 31, -1, 1.5, 'x']) {
    const st = c3.createRoP3ContentState();
    const res = c3.setSwitchEndOn(st, cat, bad);
    assert.equal(res.applied, false, `id ${String(bad)} rejected`);
    assert.equal(c3.getOpenEndCnt(st), 0);
    assert.equal(c3.getOpenMissionCnt(st), 0);
    assert.equal(st.clearCnt, 0);
  }
});

/* ------------------- mission auto-award, idempotence, toasts ---------------- */

test('setMissionSwitch: id 19 auto-awards in the same call as the 19th; toast FIFO', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  const order = Array.from({ length: 19 }, (_, i) => (i * 7 + 3) % 19); // fixed shuffle of 0..18
  assert.equal(new Set(order).size, 19);
  order.forEach((id, i) => {
    const r = c3.setMissionSwitch(st, id, 1);
    assert.equal(r.applied, true);
    assert.equal(c3.getMissionSwitch(st, 19), i === 18 ? 1 : 0, `meta award only on the ${i + 1}th set`);
    assert.equal(r.awarded, i === 18 ? 19 : 0);
  });
  assert.equal(c3.getOpenMissionCnt(st), 20);
  assert.equal(st.missionToasts.pending, 20, '19 awards + 1 auto = 20 pushes');
  const popped = [];
  while (c3.isMissionToastPending(st)) popped.push(c3.popMissionToast(st));
  assert.deepEqual(popped, [...order, 19], 'FIFO push order, auto award last');
  assert.equal(c3.popMissionToast(st), -1, 'drained queue returns -1');
  assert.ok(st.missionToasts.data.every((v) => v === 0xff), 'drained slots stamped 0xFF');
  assert.deepEqual([st.missionToasts.push, st.missionToasts.pop], [0, 0], 'indices reset on meet');
});

test('setMissionSwitch idempotence + native guards', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  c3.setMissionSwitch(st, 3, 1);
  const second = c3.setMissionSwitch(st, 3, 1);
  assert.equal(second.applied, false, 'already-set returns early');
  assert.equal(second.awarded, 0);
  assert.equal(st.missionToasts.pending, 1, 'exactly ONE toast for two calls');
  assert.equal(c3.setMissionSwitch(st, 20, 1).applied, false, 'id>0x13 guard');
  assert.equal(c3.getMissionSwitch(st, 20), 0);
  c3.setMissionSwitch(st, 3, 0); // clear path (no toast, no push)
  assert.equal(c3.getMissionSwitch(st, 3), 0);
  assert.equal(st.missionToasts.pending, 1);
});

/* ------------------------------ timeline bank ----------------------------- */

test('timeline: 4x33 bank, op106 projection, port-bounds rejects OOB writes', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  assert.deepEqual([...c3.ROP3_TIMELINE_TAB_CHARS], [0, 2, 4, 9]);
  assert.deepEqual([10, 11, 5, -1].map((c) => c3.timelineCharToTab(c)), [-1, -1, -1, -1]);
  assert.deepEqual([0, 2, 4, 9].map((c) => c3.timelineCharToTab(c)), [0, 1, 2, 3]);
  assert.equal(c3.setTimelineEntry(st, cat, 3, 32, 117), 3 * 33 + 32, 'col3/slot32 lands at byte 131');
  assert.equal(st.timelineBank[131], 117);
  assert.equal(st.timelineCursorCol, 3, 'TimeLine_setTimeLine latches the cursor (col)');
  assert.equal(st.timelineCursorSlot, 32, '...and (slot)');
  assert.equal(c3.getTimeLineDsc(cat, 117), c3.timelineColumnEntries(st, cat, 3)[32].dsc);
  assert.throws(() => c3.setTimelineEntry(st, cat, 4, 0, 5), RangeError, 'col 4 would walk past the bank');
  assert.throws(() => c3.setTimelineEntry(st, cat, 0, 33, 5), RangeError, 'slot 33 out of the 33-stride');
  assert.throws(() => c3.setTimelineEntry(st, cat, 0, 0, 118), RangeError, 'dscId past d/DI_10 EOF');
  assert.throws(() => c3.setTimelineEntry(st, cat, -1, 0, 5), RangeError);
  // 0xFF empty renders nothing; 0xFF as a dscId clears the slot
  assert.equal(c3.timelineColumnEntries(st, cat, 0)[0], null);
  c3.setTimelineEntry(st, cat, 0, 0, 7);
  assert.equal(c3.timelineColumnEntries(st, cat, 0)[0].rowId, 7);
  c3.setTimelineEntry(st, cat, 0, 0, 0xff);
  assert.equal(c3.timelineColumnEntries(st, cat, 0)[0], null, 'write 0xFF to clear');
  // tabs unlock exactly when the char becomes the hero
  assert.equal(c3.setHeroCharOnTimeline(st, 2), 1);
  assert.equal(c3.isTimelineTabUnlocked(st, 1), true);
  assert.deepEqual([0, 2, 3].map((t) => c3.isTimelineTabUnlocked(st, t)), [false, false, false],
    'hero char 2 unlocks ONLY tab 1');
  assert.equal(c3.setHeroCharOnTimeline(st, 5), -1, 'char 5 has no timeline column');
  assert.equal(c3.isTimelineTabUnlocked(st, 0), false, 'still locked until char 0 is hero');
});

/* -------------------------------- goals ----------------------------------- */

test('goal bank: one signed byte; fresh run is -1 and the panel is chrome-always with two dashes (errata §7)', { skip: DEV_SKIP }, () => {
  const st = c3.createRoP3ContentState();
  assert.equal(st.goalIdx, -1, 'initDGameData seeds -1');
  const empty = c3.getGoalPanel(cat, st.goalIdx);
  assert.equal(empty.placeholder, true, '-1 is NOT a hidden panel any more');
  assert.equal(empty.chrome, true);
  assert.equal(empty.title, null);
  assert.deepEqual(empty.dashes.map((d) => [d.x, d.y, d.w, d.h]), [[116, 301, 8, 2], [116, 321, 8, 2]]);
  c3.setGoalIdx(st, cat, 0); // op97 sets a real goal -> title/desc replace the dashes
  const panel = c3.getGoalPanel(cat, st.goalIdx);
  assert.equal(panel.placeholder, false);
  assert.equal(panel.dashes, null);
  assert.equal(panel.title, c3.getGoalTitle(cat, 0));
  assert.equal(panel.title, contentJson.goals[0].title);
  c3.setGoalIdx(st, cat, 92);
  assert.equal(c3.getGoalDsc(cat, st.goalIdx), contentJson.goals[92].dsc);
  assert.throws(() => c3.setGoalIdx(st, cat, 93), RangeError);
  assert.throws(() => c3.setGoalIdx(st, cat, -2), RangeError);
});

/* --------------------------- content index layer --------------------------- */

test('loadRoP3Content: RoP2 indexing reused, new banks + mini-map title key added', { skip: DEV_SKIP }, () => {
  assert.equal(content.goalById.size, 93);
  assert.equal(content.missionById.size, 20);
  assert.equal(content.timelineById.size, 118);
  assert.equal(content.roomTitleByMiniMapIdx.size, 45);
  assert.equal(c3.getRoP3Mission(content, 0).title, contentJson.missions[0].title);
  assert.equal(c3.getRoP3TimelineDsc(content, 117), contentJson.timeline[117].dsc);
  assert.equal(c3.getRoP3RoomTitleByMiniMapIdx(content, 44), 'EA 스튜디오');
  assert.equal(c3.getRoP3RoomTitleByMiniMapIdx(content, 45), null, 'map 45..49 have no title');
  // RoP2 helpers, reused verbatim, on RoP3 data:
  const item = contentJson.items.find((it) => it.mix.some((m) => m >= 0));
  const cands = c3.roP3MixCandidates(content, item.id);
  assert.ok(cands.length >= 1 && cands.length <= 4);
  const dis = c3.roP3DisassemblyOutputs(content, contentJson.items.find((it) => it.disAsm >= 0).id);
  assert.ok(dis && dis.outputs.length >= 1);
  assert.equal(c3.roP3KeywordsByCategory(content).size, 3, 'three keyword tabs (RoP2 had 4)');
  assert.equal(c3.roP3EnabledProfileIds(content, 0).length, 10, 'profile stride 10 (RoP2: 9)');
  assert.deepEqual(c3.roP3EnabledProfileIds(content, 0), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual([...c3.roP3KeywordsByCategory(content).keys()].sort(), [0, 1, 2]);
  // keyword enumeration: id-order within a tier, tiers 1 then 2 then 3
  const bank = [];
  const cat0 = contentJson.keywords.filter((k) => k.category === 0).map((k) => k.id);
  const [a, b] = cat0;
  const c = cat0[cat0.length - 1];
  c3.bits2Set(bank, a, 2);
  c3.bits2Set(bank, b, 3);
  c3.bits2Set(bank, c, 1);
  const listed = c3.keywordIdsByStateTier(content, 0, (id) => c3.bits2Get(bank, id));
  assert.deepEqual(listed, [c, a, b], 'tier1 (c), tier2 (a), tier3 (b); state-0 rows never listed');
  assert.throws(() => c3.loadRoP3Content({ items: [], keywords: [], goals: [] }), /missions/, 'fail-closed new banks');
});

test('[P3-C31] getRoP3RoomTitleNative = ItemData_getRoomTitle over the SIGNED index (CSV_getOffset @0x6a484: row <= 0 -> row 0)', { skip: DEV_SKIP }, () => {
  for (const r of [-128, -2, -1]) assert.equal(c3.getRoP3RoomTitleNative(cat, r), contentJson.roomTitles[0].name);
  contentJson.roomTitles.forEach((row, i) => assert.equal(c3.getRoP3RoomTitleNative(cat, i), row.name, `row ${i}`));
  assert.equal(c3.getRoP3RoomTitleNative(cat, 0), '감옥');
  assert.throws(() => c3.getRoP3RoomTitleNative(cat, 45), RangeError);
  assert.equal(c3.getRoP3RoomTitleByMiniMapIdx(cat, 0), null, 'the content-shaped getter is null on the catalogs object');
});

