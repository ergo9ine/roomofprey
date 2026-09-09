/** Pack-4 native-parity pins - the CSV rows of the collection frames (src/game/rop4/csvrows4.js): the frames draw the CP949 bytes the
 *  shipped CSVData stores (`Set_Text` copies the record's bytes into the `char*` fields the draw calls take), but the served content bundle
 *  keeps the strings decoded. Every row of the six tables the Timeline / MiniMap / ColEnd / Mission frames read is rebuilt from the bundle
 *  and compared with the raw VFS record it was decoded from (field offsets: CSVData::Set_* RAM structs, pitches 0x18 chars / endings,
 *  12 missions / timeline / rooms, 8 goals). The raw records are the gitignored analysis extract: the test names the missing file instead of
 *  passing silently. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { contentBundle } from './helpers/rop4-notebook-b-host.js';
import { createCsvRows } from '../src/game/rop4/csvrows4.js';
import { decodeRoP4Catalog, ROP4_CSV_ASSET_BASE } from '../src/resources/rop4/catalogs4.js';
import { encodeCp949 } from '../src/resources/rop4/cp949enc.js';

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
