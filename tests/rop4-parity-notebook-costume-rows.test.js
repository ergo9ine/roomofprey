/** Pack-4 native-parity pins - CSV 12 (the costume table, `CSVData::Set_Costume @0x4e554`, pitch 0x14: two id bytes at +0 / +1 and the
 *  C strings +4 / +8 / +0xc / +0x10) behind `host.services.costumeRows` (src/game/rop4/costume-rows4.js): every one of the 54 rows is rebuilt
 *  from the served content bundle and compared with the raw VFS record df1594_0 it was decoded from (the gitignored analysis extract: the test
 *  names the missing file instead of passing silently). The rows are 9 characters x 6 slots: slot 0 = the default set. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { contentBundle } from './helpers/rop4-notebook-c-host.js';
import { createCostumeRows, ROP4_COSTUME_ROWS } from '../src/game/rop4/costume-rows4.js';
import { decodeRoP4Catalog, ROP4_CSV_ASSET_BASE } from '../src/resources/rop4/catalogs4.js';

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
