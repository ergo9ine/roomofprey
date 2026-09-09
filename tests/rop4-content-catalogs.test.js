/** GAME-PACK 4 (RoP4) content-catalog proofs (node only — no browser, no images).
 *
 * Oracles: the RAW catalog records `df<1582+i>_0` under
 * `.analysis/rop4/analysis/records/` (sha256 = `.analysis/rop4/assets/manifest.json`),
 * the independent re-parse (`.analysis/rop4/spec-content/csv_scan.py` +
 * `records-verify.json` + `csv_scan.out`) and the native setters
 * (CSVData::LoadCsvData @0x4f8bc, Set_* @0x4e220..0x4f110, Set_Text @0x4e4f0).
 *
 * Proves: 13/13 declared catalogs present (a missing record is a FAILURE,
 * never a silent skip), every catalog exact-EOF across its whole record at
 * the physical row count, the ItemMergedata header-133-vs-38-rows quirk from
 * both sides, measured counts vs the PORT_PLAN §7 expectations, four
 * byte-exact spot checks spanning catalogs (raw hex vs decoded fields, incl.
 * a Korean string), and that the served `public/assets4/content.json` bundle
 * is identical to a fresh decode while exposing the assets2/assets3 loader
 * shape (itemById/keywordById/charById + title/categoryLabel/dsc/hint endings).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  ROP4_CATALOG_FORMAT,
  ROP4_SETTERS,
  ROP4_EXPECTED_HEADER,
  ROP4_EXPECTED_ROWS,
  ROP4_MERGE_PHYSICAL_ROWS,
  decodeRoP4Catalog,
  buildRoP4Content,
  wrapRoP4Bundle,
  loadRoP4Content,
  getRoP4Item,
  mixCandidates,
  disassemblyOutputs,
  enabledKeywordIds,
  enabledProfileIds,
  keywordsByTab,
} from '../src/resources/rop4/catalogs4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const BUNDLE = path.join(ROOT, 'public', 'assets4', 'content.json');
const FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-content', 'spot-checks.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byname = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));

/** Declared catalog without its record is a FAILURE — no skip path exists. */
function readRecord(name) {
  const rec = byname.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although pack 4 declares it`);
  const prefix = String(rec.index).padStart(4, '0');
  const file = fs.readdirSync(R4REC).find((f) => f.startsWith(`${prefix}-`));
  assert.ok(file, `${name} (index ${rec.index}) has no record file although the RoP4 corpus declares it`);
  const raw = new Uint8Array(fs.readFileSync(path.join(R4REC, file)));
  assert.equal(
    crypto.createHash('sha256').update(raw).digest('hex'),
    rec.sha256,
    `${name} sha256 matches the manifest`,
  );
  return raw;
}

const hexOf = (u8) => Buffer.from(u8).toString('hex');
const GROUPS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const recordName = (g) => `df${1582 + g}_0`;
const physicalRows = (g) => (g === 1 ? ROP4_MERGE_PHYSICAL_ROWS : ROP4_EXPECTED_HEADER[g]);

function decodeAll() {
  return GROUPS.map((g) => decodeRoP4Catalog(readRecord(recordName(g)), g, {
    ...(g === 1 ? { rowCount: ROP4_MERGE_PHYSICAL_ROWS } : {}),
  }));
}

/* ------------------------- presence + exact-EOF -------------------------- */

test('RoP4 catalogs: all 13 declared records present, sha256 = manifest', () => {
  assert.equal(ROP4_SETTERS.length, 13);
  for (const g of GROUPS) {
    const raw = readRecord(recordName(g)); // throws = FAILURE, never a skip
    assert.ok(raw.length > 2, `${recordName(g)} non-empty`);
  }
});

test('RoP4 catalogs: every group exact-EOF across its whole record', () => {
  const expectBytes = {
    0: 7483, 1: 306, 2: 104, 3: 237, 4: 6712, 5: 20731, 6: 4573,
    7: 1176, 8: 6040, 9: 956, 10: 3545, 11: 398, 12: 1934,
  };
  for (const g of GROUPS) {
    const d = decodeRoP4Catalog(readRecord(recordName(g)), g, { rowCount: physicalRows(g) });
    assert.equal(d.headerCount, ROP4_EXPECTED_HEADER[g], `csv${g} header count`);
    assert.equal(d.rowsParsed, ROP4_EXPECTED_ROWS[g], `csv${g} physical rows`);
    assert.equal(d.byteLength, expectBytes[g], `csv${g} record size`);
    assert.equal(d.exactEof, true, `csv${g} exact EOF`);
  }
});

test('RoP4 merge quirk: header 133 is capacity, 38 rows are physical (both sides)', () => {
  const raw = readRecord('df1583_0');
  assert.equal(raw[0] | (raw[1] << 8), 133, 'header declares 133');
  // Walking all 133 header rows overruns the 306 B file — the shipped parser's
  // heap read is real; the port must NOT reproduce it.
  assert.throws(() => decodeRoP4Catalog(raw, 1), /past EOF/, '133-row walk overruns');
  // The 38 physical rows reach exact EOF.
  const d = decodeRoP4Catalog(raw, 1, { rowCount: 38 });
  assert.equal(d.rowsParsed, 38);
  assert.equal(d.byteLength, 306);
  assert.equal(d.exactEof, true);
  // Row 0 is the direct-index proof: mix code bytes address merge rows as ids.
  assert.deepEqual(
    [raw[2] | (raw[3] << 8), raw[4] | (raw[5] << 8), raw[6] | (raw[7] << 8), raw[8] | (raw[9] << 8) << 16 >> 16],
    [1, 2, 4, -1],
    'merge row 0 = [in0 1][in1 2][result0 4][result1 -1]',
  );
});

/* ---------------------- measured counts vs the plan ---------------------- */

test('RoP4 catalogs: measured counts vs PORT_PLAN §7 (measurement wins)', () => {
  const built = buildRoP4Content(decodeAll());
  const c = built.counts;
  // Plan: "182/133/17 items, 200 keywords, 9 chars, 75 rooms, 24 missions,
  // 54 costumes, 22 route-selects, 262 timeline rows, 94 goals" (+40 endings,
  // 80 profiles per §0/§3).
  assert.equal(c.items, 182, 'ItemUseData 182 agrees');
  assert.equal(c.recipesCapacity, 133, 'merge header capacity 133 agrees');
  assert.equal(c.recipes, 38, 'DISAGREEMENT (plan wrong as a file census): only 38 merge rows physically present');
  assert.equal(c.disassembly, 17, 'ItemDisassemble 17 agrees (11 real + 6 all--1 padding)');
  assert.equal(c.keywords, 200, 'Keyword 200 agrees');
  assert.equal(c.chars, 9, 'CharData 9 agrees');
  assert.equal(c.profiles, 80, 'CharListData 80 agrees');
  assert.equal(c.endings, 40, 'Ending 40 agrees');
  assert.equal(c.rooms, 75, 'Room 75 agrees');
  assert.equal(c.missions, 24, 'Mission 24 agrees');
  assert.equal(c.costumes, 54, 'Costume 54 agrees (9 chars x 6)');
  assert.equal(c.routeSelect, 22, 'RouteSel 22 agrees');
  assert.equal(c.timeline, 262, 'TimeLine 262 agrees');
  assert.equal(c.goals, 94, 'Goal 94 agrees');
  // Semantic cross-checks from the disassembly (spec.md §2/§5).
  assert.ok(built.recipes.every((r) => r.reachable), 'no RoP2 recipe-27 class dead row: all 38 merge rows reachable');
  assert.ok(itemsMixBounded(built), 'every ItemUseData mix code <= 37');
  assert.ok(built.disassembly.filter((d) => !d.padding).every((d) => d.parentItem !== null), '11 real disasm rows 1:1 with parents');
  assert.equal(built.costumes.length, built.chars.length * 6, 'costumes = chars x 6');
});

function itemsMixBounded(built) {
  return built.items.every((it) => it.mix.every((m) => m < 0 || m <= 37));
}

/* ------------------------- byte-exact spot checks ------------------------ */

test('RoP4 catalogs: four byte-exact spot checks incl. a Korean string', () => {
  const spots = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).spotChecks;
  assert.equal(spots.length, 4);

  // S1 csv0 row 0: the id-0 ERROR placeholder (Korean dsc = UTF-16BE-bank era
  // note: catalog text itself is CP949 len-prefixed, NOT UTF-16BE — only the
  // t_en/t_ko font banks are UTF-16).
  const raw0 = readRecord('df1582_0');
  const s1 = spots[0];
  assert.equal(hexOf(raw0.slice(s1.offset, s1.offset + 43)), s1.hex, 'S1 raw row hex');
  const d0 = decodeRoP4Catalog(raw0, 0, { rowCount: 182 });
  const r0 = d0.rows[0];
  assert.deepEqual(r0.filter((f) => f[0] === 'b').map((f) => (f[1] > 127 ? f[1] - 256 : f[1])), [-1, -1, -1, -1, -1]);
  const t0 = r0.filter((f) => f[0] === 't');
  assert.equal(t0[0][1], s1.expect.name);
  assert.equal(t0[1][1], s1.expect.dsc, 'S1 Korean dsc decodes from CP949 bytes');
  assert.equal(t0[1][3], 'b3cab4c220bdbac5a9b8b3c6aeb8a620c0dfb8f820bde8c0bbb0cdc0ccbfa9');

  // S2 csv1 row 0: s16 recipe [1,2,4,-1].
  const raw1 = readRecord('df1583_0');
  const s2 = spots[1];
  assert.equal(hexOf(raw1.slice(s2.offset, s2.offset + 8)), s2.hex, 'S2 raw row hex');
  const built = buildRoP4Content(decodeAll());
  assert.deepEqual(
    [built.recipes[0].in0, built.recipes[0].in1, built.recipes[0].result0, built.recipes[0].result1],
    [s2.expect.in0, s2.expect.in1, s2.expect.result0, s2.expect.result1],
  );

  // S3 csv5 row 0: keyword header bytes + Korean subject head.
  const raw5 = readRecord('df1587_0');
  const s3 = spots[2];
  assert.equal(hexOf(raw5.slice(s3.offset, s3.offset + 6)), s3.prefixHex, 'S3 raw header bytes [tab flagA roomIdx flagB imgIdx subjLen]');
  const kw0 = built.keywords[0];
  assert.equal(kw0.tab, s3.expect.tab);
  assert.equal(kw0.flagA, s3.expect.flagA);
  assert.equal(kw0.roomIdx, s3.expect.roomIdx);
  assert.equal(kw0.flagB, s3.expect.flagB);
  assert.equal(kw0.imgIdx, s3.expect.imgIdx);
  assert.ok(kw0.subject.startsWith(s3.expect.subject), 'S3 Korean subject head');

  // S4 csv6 row 36: the type-2 true end — ASCII title, 없엉 hint -> null, scene 203.
  const raw6 = readRecord('df1588_0');
  const s4 = spots[3];
  assert.equal(hexOf(raw6.slice(s4.offset, s4.offset + 107)), s4.hex, 'S4 raw row hex');
  const e36 = built.endings[36];
  assert.equal(e36.type, s4.expect.type, 'type 2 = the SetSwitchEnd special case');
  assert.equal(e36.category, s4.expect.category);
  assert.equal(e36.title, s4.expect.title);
  assert.equal(e36.hint, s4.expect.hint, '없엉 literal normalizes to null');
  assert.equal(e36.scene, s4.expect.scene);
});

/* ------------------- served bundle shape (assets2/assets3) --------------- */

test('RoP4 bundle: public/assets4/content.json is a fresh decode, assets2/3 shape', () => {
  assert.ok(fs.existsSync(BUNDLE), 'served bundle exists inside owned public/assets4');
  const served = JSON.parse(fs.readFileSync(BUNDLE, 'utf8'));
  assert.equal(served.format, ROP4_CATALOG_FORMAT, 'format mirrors roomofprey{2,3}-content-v1');
  assert.equal(served.schemaVersion, 1);
  const fresh = wrapRoP4Bundle(buildRoP4Content(decodeAll()));
  for (const k of ['items', 'recipes', 'disassembly', 'keywords', 'chars', 'profiles', 'endings', 'timeline', 'rooms', 'goals', 'missions', 'routeSelect', 'costumes']) {
    assert.deepEqual(served[k], fresh[k], `served ${k} == fresh decode`);
  }
  assert.deepEqual(served.counts, fresh.counts);
  // Loader exposes the itemById/keywordById/charById maps every browser case expects.
  const content = loadRoP4Content(served);
  assert.equal(content.itemById.size, 182);
  assert.equal(content.keywordById.size, 200);
  assert.equal(content.charById.size, 9);
  assert.equal(content.endingById.size, 40);
  assert.equal(content.roomById.size, 75);
  assert.equal(getRoP4Item(content, 0).name, 'ERROR');
  // Endings carry title/categoryLabel/dsc/hint (RoP2's title/outline/dsc role).
  const e0 = content.endingById.get(0);
  assert.ok(typeof e0.title === 'string' && typeof e0.dsc === 'string');
  assert.ok(typeof e0.categoryLabel === 'string' && ('hint' in e0) && Number.isInteger(e0.scene));
  // Combine/disassemble paths mirror the rop2 loader semantics.
  const cand = mixCandidates(content, 6); // item 6 (파이프) lists mix [1,2,-1,-1]
  assert.ok(cand.length >= 1 && Number.isInteger(cand[0].partner));
  assert.ok(enabledKeywordIds(content, 1).length > 0, 'tab-1 keywords exist');
  assert.ok(keywordsByTab(content).has(0), 'tab 0 present');
  assert.ok(enabledProfileIds(content, 0).length === 43, 'char-0 profile count is data-exact (43)');
  const dis = builtDis(content);
  assert.ok(dis, 'item 5 (너트 파이프, disAsm 0) disassembles');
});

function builtDis(content) {
  return disassemblyOutputs(content, 5);
}

test('RoP4 catalogs fail closed: truncation, residue and bad shapes throw', () => {
  const raw = readRecord('df1582_0');
  assert.throws(() => decodeRoP4Catalog(raw.slice(0, raw.length - 100), 0, { rowCount: 182 }), /past EOF/);
  const padded = new Uint8Array(raw.length + 1);
  padded.set(raw, 0);
  assert.throws(() => decodeRoP4Catalog(padded, 0, { rowCount: 182 }), /residue 1/);
  assert.throws(() => decodeRoP4Catalog(new Uint8Array(0), 0), /too short/);
  assert.throws(() => decodeRoP4Catalog(raw, 13), RangeError, 'unknown group');
  assert.throws(() => loadRoP4Content({}), /unexpected content\.json/);
  assert.throws(() => buildRoP4Content({}), /csv0.*missing|missing/, 'missing group is a FAILURE');
});
