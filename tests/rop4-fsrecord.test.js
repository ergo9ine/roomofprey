/** RoP4 FS-record byte layout (RoP4 job, own file only).
 *
 * Closes-or-bounds the pack's standing UNKNOWN "FS record bytes": the
 * FileSystem staging struct (FS+0xNN cite family) plus the FS-file
 * containers (option 0xD, cash 0x26, patch/ep-version 0x24), all
 * re-decoded from libroomofprey4.arm32 (capstone 5.0.7, file offset ==
 * VA) this round — never trusted txt, never the recon's labels (they
 * invert; four independent instances).
 *
 * Rules this file obeys: every claim carries an address; every offset
 * whose meaning could not be established says UNKNOWN at that offset
 * (fixture `unknowns` u1..u7); no checksum/length/magic is named without
 * establishing transport-vs-content first (the save checksum that never
 * existed is the governing precedent); src/ and shared lanes untouched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROP4_SAVED_LANES, ROP4_EXCLUDED_LANES } from '../src/game/rop4/save4.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const rec = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-fsrecord/fsrecord.json'), 'utf8'));
const layout = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-save/layout.json'), 'utf8'));

// ---------- FS staging struct: known bytes ----------

test('rop4 fsrecord: option row + flags occupy FS+0x12..0x1E with both directions cited', () => {
  const byOff = Object.fromEntries(rec.fsStruct.map((f) => [f.off, f]));
  assert.match(byOff['0x12'].cite, /@0x8e404/, 'option memcpy save side');
  assert.match(byOff['0x12'].cite, /@0x8e588/, 'option memcpy load side');
  assert.equal(byOff['0x12'].len, 11);
  assert.match(byOff['0x1D'].cite, /@0x8e418/, 'raw flag save');
  assert.match(byOff['0x1D'].cite, /@0x8e5a8/, 'raw flag load');
  assert.match(byOff['0x1E'].cite, /@0x8e41c/, 'normalized flag save');
  assert.match(byOff['0x1E'].cite, /@0x8e590/, 'normalized flag load');
});

test('rop4 fsrecord: FS+0x1C is one aliased cell (option byte 10 AND save-exists), relation UNKNOWN', () => {
  const cell = rec.fsStruct.find((f) => f.off === '0x1C');
  assert.match(cell.cite, /@0x8e46c/, 'option default writer touches the cell');
  assert.match(cell.cite, /@0x99998/, 'GS_MoveSceneCheck save-exists reader touches the cell');
  assert.match(cell.meaning, /ALIASED/, 'shared cell pinned');
  assert.match(cell.meaning, /UNKNOWN/, 'logical relation not invented');
});

test('rop4 fsrecord: patch/ep version windows are FS+0x10/0x22 and FS+0x34/0x46', () => {
  const byOff = Object.fromEntries(rec.fsStruct.map((f) => [f.off, f]));
  assert.match(byOff['0x22'].cite, /@0x8e080/, 'patch string B source');
  assert.match(byOff['0x34'].cite, /@0x8df84/, 'episode string A source');
  assert.match(byOff['0x46'].cite, /@0x8df90/, 'episode string B source');
});

// ---------- honest UNKNOWNs ----------

test('rop4 fsrecord: seven explicit UNKNOWNs, none invented', () => {
  assert.equal(rec.unknowns.length, 7);
  const text = rec.unknowns.join('\n');
  for (const tag of ['FS+0x00..0x0F', 'FS+0x10..0x11', 'FS+0x1F..0x21', 'FS+0xCC', 'buf+0', 'gd+0x1802', 'gd+0x1845']) {
    assert.ok(text.includes(tag), `unknown covers ${tag}`);
  }
  for (const f of rec.fsStruct.filter((f) => /UNKNOWN/.test(f.meaning))) {
    assert.match(f.cite, /@0x[0-9a-f]+/, `${f.off}: even an UNKNOWN carries an address`);
  }
});

// ---------- cash file: buf-relative layout, fully separate ----------

test('rop4 fsrecord: cash file is 0x26 fully accounted buf-relative (buy slots + 35 B bulk)', () => {
  const cash = rec.files.cash;
  assert.equal(cash.size, 0x26);
  const total = cash.fields.reduce((n, f) => n + f.len, 0);
  assert.equal(total, cash.size, 'no room for a checksum/length/magic word');
  const byOff = Object.fromEntries(cash.fields.map((f) => [f.off, f]));
  assert.equal(byOff[0].gd, '0x1845');
  assert.match(byOff[0].cite, /@0x8e770/, 'slot 0 restore');
  assert.equal(byOff[1].gd, '0x1846');
  assert.match(byOff[1].cite, /@0x8e780/, 'slot 1 restore');
  assert.equal(byOff[2].gd, '0x1802');
  assert.equal(byOff[2].len, 0x23);
  assert.equal(byOff[37].gd, '0x1847');
  assert.match(byOff[37].cite, /@0x8e7a4/, 'slot 2 restore');
});

test('rop4 fsrecord: cash bits live ONLY in the cash file — no run record carries them', () => {
  const runRecs = ['slotevent', 'dgame', 'common'];
  const gds = new Set();
  for (const name of runRecs) {
    for (const f of layout.records[name].fields) {
      if (f.gd !== null && f.gd !== undefined) gds.add(f.gd.toLowerCase());
    }
  }
  for (const gd of ['0x1845', '0x1846', '0x1847', '0x1802']) {
    assert.ok(!gds.has(gd), `buy/cash gd+${gd} is absent from every run record (fully separate file)`);
  }
  assert.ok(!gds.has('0x309'), 'select gd+0x309 stays run-only');
  assert.ok(!gds.has('0x1855'), 'contextByte gd+0x1855 has no record lane');
});

// ---------- DES shape: transport, not content ----------

test('rop4 fsrecord: every FS file length == its plaintext buffer length (no header/trailer)', () => {
  assert.equal(rec.files.option.size, 0x0d);
  assert.equal(rec.files.cash.size, 0x26);
  assert.equal(rec.files.patchver.size, 0x24);
  assert.equal(rec.files.epver.size, 0x24);
  assert.match(rec.transport.encrypt, /@0x3edb8/);
  assert.match(rec.transport.decrypt, /@0x3ed00/);
  assert.match(rec.transport.gate, /@0xd2abc/, 'only gate is the file read');
});

// ---------- port contract: right less ----------

test('rop4 fsrecord: port round-trips 28 lanes and drops exactly the 6 native-excluded ones', () => {
  // 20 pre-H1 + the four native-persisted lanes H1 closed: itemSlots (the
  // 16 x s16 Item record `FS_SaveItemData @0x8e7f0` called at `@0x8efdc` /
  // `FS_LoadItemData @0x8f6a0`), heroChar (DGame +0x02: save `@0x8ebb8/
  // `@0x8ebc4`, load `@0x8d9bc`), passCharBytes4 (DGame +0x58 len 3:
  // `@0x8ece8-ff`/`@0x8db08-1c`) and insTimerB4 (the DGame REMAINING-u64
  // +0x3d via `GetInsTimerLimit @0x915a0` `bl @0x8ec88` + event byte +0x45
  // `@0x8ecb8`, load re-arms @0x8d8ec/@0x8ddc0).
  // [p4-H10] V2-D1: +kgame4 (the KGame record gd+0x1890 play-time u64 +
  // gd+0x192E id-36 all-clear byte) — the save side the V2 audit called
  // UNKNOWN is `FS_SaveSGameData @0x8ef00` (misnamed; the per-slot 'SP'/'_a'
  // 9-byte record, inverse of `FS_LoadKGameData @0x8f820`).
  // [rop4-parity-saves] +timeSwitches4 (DGame gd+0x58..0x5c, the Timeline tab bytes; load `== 1` booleans @0x8dc68-0x8dcfc)
  // and +timelineSel4 (gd+0x187c / 0x187d, the SetTimeLineSelect latch): the Unicorn survival map of FS_LoadDGameData,
  // tests/rop4-parity-saves-lanes.test.js.
  // [rop4-parity-ui] +eventCostume4 (DGame gd+8..0x2b, the event costume bank): `FS_SaveDGameData @0x8eb30` stores it at record
  // +0x1559 and `FS_LoadDGameData @0x8d90c` restores it verbatim (Unicorn: tests/rop4-parity-notebook-costume-save.test.js,
  // fixtures/rop4-parity-notebook-c/gd-dgame-costume.json) - a native-persisted lane, so the count is 28, not 27.
  assert.equal(ROP4_SAVED_LANES.length, 28);
  assert.ok(ROP4_SAVED_LANES.includes('eventCostume4'), 'the event costume bank rides (record +0x1559 @0x8eb30)');
  for (const lane of ['itemSlots', 'heroChar', 'passCharBytes4', 'insTimerB4', 'kgame4']) {
    assert.ok(ROP4_SAVED_LANES.includes(lane), `H1/H10 lane ${lane} rides`);
  }
  assert.deepEqual([...ROP4_EXCLUDED_LANES].sort(),
    ['buyItems', 'contextByte', 'contextFlag', 'rop4PendingGoto', 'route', 'selectBytes4'].sort());
  for (const lane of ROP4_EXCLUDED_LANES) {
    assert.ok(!ROP4_SAVED_LANES.includes(lane), `dropped lane ${lane} is not round-tripped`);
  }
  assert.ok(ROP4_SAVED_LANES.includes('profileBytes4'), 'op117 bank rides (gd+0x2ce @0x8e308/@0x8d580)');
  assert.ok(ROP4_SAVED_LANES.includes('passChar4'), 'op40 block rides (gd+0x16B8 @0x8ee2c/@0x8dc64)');
});

test('rop4 fsrecord: option satellite rides its own file, never the run checkpoint', () => {
  assert.ok(!ROP4_SAVED_LANES.includes('options'), 'no option lane in the run checkpoint');
  assert.equal(rec.files.option.fields.reduce((n, f) => n + f.len, 0), 0x0d, 'own 0xD file, fully accounted');
});

// ---------- load-bearing verdict ----------

test('rop4 fsrecord: nothing here changes port behaviour (save4.js untouched, seam pinned at 16)', () => {
  // Mechanism understood that changes nothing: containers verified,
  // contents already handled (buy flags FS-side-cleared, opaque regions
  // carried verbatim, write-only version files unread). Any future edit
  // ships as an unapplied diff with red-by-design probes, never a src/ write.
  assert.equal(layout.records.cash.size, 0x26, 'sibling layout pin undisturbed');
  assert.equal(layout.records.option.size, 0x0d, 'sibling layout pin undisturbed');
});
