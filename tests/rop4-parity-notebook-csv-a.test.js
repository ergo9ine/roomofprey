/** Pack-4 native-parity pins - the CSV rows of the Keyword / ProfileBase / CollectDetail frames: the rows src/game/rop4/csvrows4-a.js builds from the
 *  served content bundle (public/assets4/content.json) equal, byte for byte, the rows the SHIPPED CSVData loaders leave in guest memory
 *  (tools/rop-audit/rop4-notebook-a-csv.py -> tests/fixtures/rop4-parity-notebook-a/csv-rows.json), and the shipped text buffers never overflow. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { contentBundle } from './helpers/rop4-notebook-a-host.js';
import { createCsvRows } from '../src/game/rop4/csvrows4.js';
import { createCsvRowsA } from '../src/game/rop4/csvrows4-a.js';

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
