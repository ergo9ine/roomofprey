/** [p6-ID] MAP IDS >= 313 LOADED THE WRONG FIELD RECORD — the resolver proofs.
 *
 *  `slm.png/0.bin` = u32 count, u32 ids[count], u32 namesOff. The staged FILE
 *  `1_<i>.bin` is container child INDEX i; the map ID it carries is ids[i]
 *  (THEATER `cSLM_DataManager::LoadFieldData @0x2057b0` keys the blob of
 *  index i by ids[i] @0x2057d6; `cSlm::CreateField @0x2048a8` finds a map by
 *  id and returns NULL on a miss @0x20494a). ids[i] = i below 312 and i + 1
 *  from 312, so map id 312 has NO record and every id >= 313 lives one file
 *  lower. The port fetched `1_<id>.bin` — one band off for every id >= 313.
 *
 *  Everything below drives the SHIPPED bytes (public/assets6) through the repo's
 *  own modules; the only synthetic input is the 0.bin of the duplicate/malformed
 *  contract test (the device rule it mirrors is cited there). Ticks, never ms.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP6SlmResolver, parseRoP6SlmIndex, parseRoP6Field, RoP6FieldError, ROP6_SLM_DIR,
} from '../src/render/rop6/field.js';
import {
  createRoP6Boot, createRoP6PlayLoop, rop6FieldRecord, ROP6_FIELD_HOLD_FRAMES,
} from '../src/game/rop6/boot.js';
import { rop6MissionLocationForField } from '../src/ui/rop6/mission.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const rd = (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const INDEX = rd(`${ROP6_SLM_DIR}/0.bin`);
const RES = createRoP6SlmResolver(INDEX);
const SURFACE = { width: 1280, height: 768 };
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => rd(rel);
const uidOf = (bytes) => bytes[0x0e] | (bytes[0x0f] << 8);

/** A record reader keyed by MAP ID: 'id' = through the resolver (the fix),
 *  'old' = the pre-ID `1_<id>.bin` read (the bug). null = no such file. */
function reader(mode) {
  return (id) => {
    const rel = mode === 'id' ? (RES.fileOf(id).path ?? null) : `${ROP6_SLM_DIR}/1_${id}.bin`;
    return rel && fs.existsSync(path.join(ASSETS6, rel)) ? rd(rel) : null;
  };
}

test('ID: 0.bin is NOT the identity — 312 identity rows, 230 rows shifted +1, id 312 absent, max id 542, namesOff 2176 @2172', () => {
  const idx = parseRoP6SlmIndex(INDEX);
  assert.equal(idx.count, 542, 'u32@0 count (LoadResourceData @0x205620 -> mgr+8 @0x205624)');
  let identity = 0;
  let plusOne = 0;
  const other = [];
  idx.ids.forEach((id, i) => { if (id === i) identity += 1; else if (id === i + 1) plusOne += 1; else other.push([i, id]); });
  assert.deepEqual({ identity, plusOne, other }, { identity: 312, plusOne: 230, other: [] });
  assert.equal(idx.ids.findIndex((id, i) => id !== i), 312, 'the first shifted index is 312 (it carries id 313)');
  assert.equal(Math.max(...idx.ids), 542);
  assert.equal([...idx.ids].includes(312), false, 'no index carries map id 312');
  assert.equal(new DataView(INDEX.buffer, INDEX.byteOffset).getUint32(4 + 542 * 4, true), 2176, 'namesOff is the word at 4 + 4*count = 2172 (@0x20566e)');
  assert.equal(idx.namesOff, 2176);
  assert.equal(RES.count, 542);
  const files = fs.readdirSync(path.join(ASSETS6, ROP6_SLM_DIR)).filter((f) => /^1_\d+\.bin$/.test(f)).length;
  assert.equal(files, 542, 'one staged file per index 0..541');
});

test('ID: for EVERY id in 0.bin the resolver names the file whose uid u16@+0x0e == id (542/542), and the session reducer accepts it as that map', () => {
  let checked = 0;
  for (let i = 0; i < RES.count; i += 1) {
    const id = RES.ids[i];
    const f = RES.fileOf(id);
    assert.equal(f.refusal, undefined, `id ${id} resolves`);
    assert.deepEqual({ index: f.index, file: f.file, path: f.path }, { index: i, file: `1_${i}.bin`, path: `blobs/slm.png/1_${i}.bin` }, `id ${id} -> child index ${i}`);
    assert.equal(RES.indexOf(id), i);
    assert.equal(RES.idOf(i), id);
    const bytes = rd(f.path);
    assert.equal(uidOf(bytes), id, `${f.file} carries uid ${id}`);
    assert.equal(parseRoP6Field(bytes, id).header.uid, id);
    assert.equal(rop6FieldRecord(bytes, id).fieldNo, id, `rop6FieldRecord takes ${f.file} as map ${id}`);
    checked += 1;
  }
  assert.equal(checked, 542);
  // the ids >= 313 the story needs: spot the cited ones (census s6.2 / hub 322 / MC1 s10)
  assert.deepEqual([313, 322, 331, 393, 542].map((id) => RES.fileOf(id).file), ['1_312.bin', '1_321.bin', '1_330.bin', '1_392.bin', '1_541.bin']);
});

test('ID: an id with no record refuses BY NAME — 312 inside 0..542, 543, -1; a non-integer is invalid; lookups never throw', () => {
  const r312 = RES.fileOf(312);
  assert.equal(r312.refusal, 'rop6-slm-id-absent:312');
  assert.equal(r312.index, undefined, 'no file is guessed');
  assert.match(r312.cite, /CreateField @0x2048a8.*NULL \(@0x20494a\)/);
  assert.equal(RES.fileOf(543).refusal, 'rop6-slm-id-absent:543');
  assert.equal(RES.fileOf(-1).refusal, 'rop6-slm-id-absent:-1');
  for (const bad of [1.5, '331', null, undefined, NaN]) {
    assert.equal(RES.fileOf(bad).refusal, `rop6-slm-id-invalid:${String(bad)}`);
    assert.equal(RES.indexOf(bad), -1);
  }
  assert.equal(RES.indexOf(312), -1);
  for (const i of [-1, 542, 1.5]) assert.equal(RES.idOf(i), -1, `index ${i} is outside the table (freed @0x2057b8/@0x2057c4)`);
  // exactly ONE id inside 0..max has no record
  const absent = [];
  for (let id = 0; id <= 542; id += 1) if (RES.fileOf(id).refusal) absent.push(id);
  assert.deepEqual(absent, [312]);
});

test('ID: the device rules the resolver mirrors — a repeated id keeps its FIRST index (LoadFieldData frees the later blob @0x205800); a malformed 0.bin fails closed', () => {
  // synthetic 0.bin: count 4, ids [7, 9, 7, 10], namesOff 24 (+ a NUL name pool)
  const b = new Uint8Array(4 + 4 * 4 + 4 + 4);
  const dv = new DataView(b.buffer);
  dv.setUint32(0, 4, true);
  [7, 9, 7, 10].forEach((v, i) => dv.setUint32(4 + 4 * i, v, true));
  dv.setUint32(20, 24, true);
  const r = createRoP6SlmResolver(b);
  assert.equal(r.fileOf(7).index, 0, 'the first index of a repeated id wins');
  assert.equal(r.idOf(2), -1, 'the losing duplicate never enters the tree');
  assert.equal(r.fileOf(10).file, '1_3.bin');
  assert.equal(r.fileOf(8).refusal, 'rop6-slm-id-absent:8');
  assert.throws(() => createRoP6SlmResolver(new Uint8Array(3)), RoP6FieldError);
  assert.throws(() => createRoP6SlmResolver('0.bin'), RoP6FieldError);
  const over = new Uint8Array(8);
  new DataView(over.buffer).setUint32(0, 1000, true);
  assert.throws(() => createRoP6SlmResolver(over), RoP6FieldError, 'a count that overruns the blob fails closed');
});

test('ID: the pre-ID read (1_<id>.bin taken as map id) is wrong for EVERY id >= 313 — 229 uid mismatches refused by name, 1_542.bin does not exist', () => {
  const old = reader('old');
  let mismatch = 0;
  const missing = [];
  for (let id = 313; id <= 542; id += 1) {
    const bytes = old(id);
    if (!bytes) { missing.push(id); continue; }
    assert.equal(uidOf(bytes), id + 1, `1_${id}.bin carries uid ${id + 1}`);
    assert.throws(() => rop6FieldRecord(bytes, id), /rop6-field-record-uid-mismatch \(read as map \d+, the record carries uid \d+/);
    mismatch += 1;
  }
  assert.deepEqual({ mismatch, missing }, { mismatch: 229, missing: [542] });
  // below 313 the old read happened to be right (identity), except 312 which has no record at all
  const r312 = old(312);
  assert.equal(uidOf(r312), 313, '1_312.bin is map 313, not 312');
});

test('ID: the H-CE10 location text (mission.js: 0.bin names base u32@(4+4*count) + the record desc s32@+0x2c) for a map >= 313 comes from ITS record — map 331 reads 1_330.bin, not map 332\'s 1_331.bin', () => {
  const hangul = (s) => [...s].some((ch) => ch.codePointAt(0) >= 0xac00 && ch.codePointAt(0) <= 0xd7a3);
  let own = 0;
  let differs = 0;
  for (let id = 313; id <= 541; id += 1) {
    const right = rop6MissionLocationForField(reader('id')(id), INDEX);
    const wrong = rop6MissionLocationForField(reader('old')(id), INDEX);
    assert.equal(right.includes(String.fromCharCode(0xfffd)), false, `map ${id} location decodes clean`);
    if (right !== '' && hangul(right)) own += 1;
    if (right !== wrong) differs += 1;
  }
  const loc331 = rop6MissionLocationForField(reader('id')(331), INDEX);
  assert.ok(loc331.length > 0 && hangul(loc331), `map 331 has its own Hangul location (${loc331})`);
  assert.notEqual(loc331, rop6MissionLocationForField(reader('old')(331), INDEX), 'the pre-ID read showed map 332\'s location on map 331');
  assert.ok(own > 0 && differs > 0, `ids 313..541: ${own} carry a Hangul location through the resolver, ${differs} differ from the pre-ID read`);
});

test('ID: the route verifier\'s retired hand formula (id < 312 ? id : id - 1; 312, < 0, > 542 none) names the same file as the resolver for every id -10..700 — its walks cannot move', () => {
  const retired = (mapNo) => (Number.isInteger(mapNo) && mapNo >= 0 && mapNo !== 312 && mapNo <= 542 ? (mapNo < 312 ? mapNo : mapNo - 1) : null);
  let same = 0;
  for (let id = -10; id <= 700; id += 1) {
    const f = RES.fileOf(id);
    assert.equal(f.refusal ? null : f.index, retired(id), `id ${id}`);
    same += 1;
  }
  assert.equal(same, 711);
});

/** Drive the loop like the browser host: every k:'map' event makes the record
 *  resident (preloadFieldBytes, the rop6PreloadRecord lane); verbs answer text/
 *  choice/popups only (never a verdict). Returns the block/field trail. */
function drive(loop, read, { maxTicks, stopWhen }) {
  const trail = [];
  const preloads = [];
  let last = null;
  let status = null;
  for (let t = 0; t < maxTicks; t += 1) {
    const r = loop.tick();
    status = r.status;
    for (const e of loop.events()) {
      if (e.k !== 'map') continue;
      const id = e.args?.[0];
      const bytes = read(id);
      const pr = bytes ? loop.preloadFieldBytes(bytes, id) : { refusal: `no-file:${id}` };
      preloads.push({ t, id, ok: !pr.refusal, refusal: pr.refusal ?? null });
    }
    const fs2 = loop.fieldState();
    if (loop.block !== last) { trail.push({ t, block: loop.block, field: fs2.fieldNo, band: fs2.band }); last = loop.block; }
    if (stopWhen && stopWhen(loop, t)) break;
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    else if (w.includes('itempop')) loop.closePopup();
    if (['done', 'refused', 'seam'].includes(r.status)) break;
  }
  return { trail, preloads, status };
}

async function freshLoop() {
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return createRoP6PlayLoop({ boot, tables: boot.tables, surface: SURFACE });
}

/** The mission-row tap (EpisodeMenu @0x188d10 -> StartGame TRUE arm @0x176424
 *  -> ShowField shows map 0 -> RunMapFirstScript fires the armed slot raw
 *  @0x177a42) — the same sequence the route verifier's startRow lane runs. */
function startRow(loop, read, epiNum, goalIdx) {
  const se = loop.startEpisode({ epiNum, goalIdx });
  assert.equal(se.refusal, null);
  const l0 = loop.loadFieldBytes(read(0), 0);
  assert.equal(l0.refusal, undefined, 'map 0 (index 0, band 1000) loads');
  return { se, mf: loop.mapFirstScript() };
}

test('ID regression: ladder row 233 (epi 5, block 1091 -> ChangeMap(331); census s6.2 serial 81, the spine hop into part 6) shows MAP 331 with band 331000 through the resolver', async () => {
  const loop = await freshLoop();
  const read = reader('id');
  const { se, mf } = startRow(loop, read, 5, 233);
  assert.equal(se.goal.firstScript, 1091);
  assert.equal(mf.fired, 1091, 'the armed slot fires raw');
  const d = drive(loop, read, { maxTicks: 400 });
  assert.deepEqual(d.preloads[0], { t: 0, id: 331, ok: true, refusal: null }, '1091 ChangeMap(331) -> the record for id 331 (1_330.bin) goes resident');
  assert.deepEqual(d.trail.slice(0, 2).map((x) => [x.block, x.field, x.band]), [[1091, 0, 1000], [331000, 331, 331000]],
    'the ShowField moment swaps to map 331 and arms ITS band (@0x177ad2): the band head 331000 fires');
  assert.equal(loop.crossState().staleFires, 0, 'no record-less ShowField fire');
  const fields = new Set(d.trail.map((x) => x.field));
  assert.ok(fields.has(328), 'the row plays on: 331004 shows under map 328 (op73, 1_327.bin)');
  assert.equal(d.status, 'done', `the row runs to its done (trail ${JSON.stringify(d.trail.map((x) => x.block))})`);
  assert.equal(loop.fieldState().fieldNo, 331);
  assert.equal(loop.fieldSwap().band, 331000);
  assert.equal(uidOf(read(331)), 331, 'the applied record carries uid 331');
});

test('ID regression control: the pre-ID host (1_<id>.bin) feeds 1_331.bin (uid 332) for map 331 —the loop records the refused bytes, the held moment reports rop6-field-load-failed:331:record and fires NOTHING (P6-C04: never map 0\'s band 1000); the ID host\'s bytes then fire band 331000', async () => {
  const loop = await freshLoop();
  const read = reader('old');
  startRow(loop, read, 5, 233);
  const d = drive(loop, read, { maxTicks: ROP6_FIELD_HOLD_FRAMES + 60 });
  assert.equal(d.preloads[0].id, 331);
  assert.match(String(d.preloads[0].refusal), /rop6-field-record-uid-mismatch \(read as map 331, the record carries uid 332/);
  assert.equal(d.status, 'seam', 'the drive stops on the load report, not on a fire');
  assert.equal(loop.refusal.name, 'rop6-field-load-failed:331:record');
  const cs = loop.crossState();
  assert.deepEqual(cs.path, ['map-first-slot:1091'], 'only the armed slot fired; no stale replay of map 0\'s band 1000');
  assert.equal(cs.staleFires, 0);
  assert.equal(loop.ingameArm(), 1, 'the moment stays owed');
  const st = loop.fieldLoadState(331);
  assert.equal(st.record, 'failed');
  assert.match(st.failure.why, /uid-mismatch \(read as map 331, the record carries uid 332/);
  assert.notEqual(loop.fieldState().fieldNo, 331, 'map 331 never shows on the wrong bytes');
  assert.equal(loop.preloadFieldBytes(reader('id')(331), 331).resident, true, 'the resolver\'s file lands');
  const r = loop.tick();
  assert.deepEqual({ status: r.status, block: r.block, via: r.via }, { status: 'cross', block: 331000, via: 'map-first' });
  assert.deepEqual({ fieldNo: loop.fieldState().fieldNo, band: loop.fieldState().band }, { fieldNo: 331, band: 331000 });
});

test('ID regression: the part-6 hub (SET_15 epi 5 hub = map 322, a frontier preload) shows 322 with band 322000 and its prologue walks maps 393, 323..330; the pre-ID read holds named-pending (P6-C04) instead', async () => {
  const hub = async (mode) => {
    const loop = await freshLoop();
    const read = reader(mode);
    assert.equal(loop.loadFieldBytes(read(1), 1).band, 2000, 'New Game shows map 1 (band 2000)');
    const se = loop.startEpisode({ epiNum: 5, goalIdx: -1 });
    assert.equal(se.hubMap, 322, 'the FALSE arm names hub 322 (SET_15 s16@+0x14 @0x17644e)');
    const pre = loop.preloadFieldBytes(read(322), 322);
    const mf = loop.mapFirstScript();
    return { loop, read, pre, mf };
  };
  const good = await hub('id');
  assert.deepEqual({ resident: good.pre.resident, band: good.pre.band }, { resident: true, band: 322000 });
  assert.equal(good.mf.fired, 322000, 'the hub band head fires (was 323000 in the AU steer file)');
  // [p6-VD] budget 1500 -> 1609 by the waits this walk crosses before map 330
  // shows (old: tick 1439 of 1500): 7 op121 waits of 1 s (SetDelayT @0x1b061c
  // x1000: 31 polls of the 33 ms clock instead of 1 -> +210) and 101 op120
  // waits (ProcDelayFrm @0x1b0774: N polls, not N+1 -> -101): 330 now shows at
  // tick 1439 + 109 = 1548, and the budget moves by the same +109 (61 ticks spare).
  // [p6-FAN] gap 5: the same pre-step cover poll (op167/168 wait leg @0x19881a)
  // holds this walk's 41 cover parks (299 cover-wait ticks instead of 41
  // same-tick releases: +258): map 330 shows at tick 1805 (was 1548, +257 —
  // 1-tick arrival-boundary residual of the t=0-indexed tick loop, recorded
  // not hidden), so the budget moves to 1805 + 61 = 1866 (same 61 spare).
  const d = drive(good.loop, good.read, { maxTicks: 1866, stopWhen: (lp) => lp.fieldState().fieldNo === 330 });
  const seen = d.trail.map((x) => x.field);
  for (const m of [322, 393, 323, 324, 325, 326, 327, 328, 329, 330]) assert.ok(seen.includes(m), `map ${m} shows (fields ${JSON.stringify([...new Set(seen)])})`);
  for (const x of d.trail) if (x.field >= 313) assert.equal(x.band, x.field * 1000, `map ${x.field} armed its own band`);
  assert.equal(good.loop.crossState().staleFires, 0);
  const bad = await hub('old');
  assert.match(String(bad.pre.refusal), /read as map 322, the record carries uid 323/);
  assert.deepEqual({ pending: bad.mf.pending, map: bad.mf.map, record: bad.mf.record, part: bad.mf.failed && bad.mf.failed.part }, { pending: true, map: 322, record: true, part: 'record' }, '[P6-C04] record-less: the verb holds (named-pending, the refused bytes reported); never map 1\'s band 2000');
  assert.match(bad.mf.failed.why, /read as map 322, the record carries uid 323/);
  assert.equal(bad.mf.fired, undefined, 'nothing fired');
  assert.equal(bad.loop.crossState().chases, 0);
  assert.equal(bad.loop.fieldState().fieldNo, 1, 'map 1 stays shown');
});
