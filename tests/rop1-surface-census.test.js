/** Pack-1 surface census: the native dispatch is pinned, and no surface can drop off silently.
 *
 * READ-ONLY census job (no src/, no headless, no browser). Pack 1's top-level
 * state dispatch is LoadFrame_setLoadWhat @0x4d330 in
 * .analysis/rop4/native/libroomofprey1.arm32 (VA == file offset):
 *   sub r2,r2,#1 @0x4d3e0, cmp r2,#9 @0x4d3e4,
 *   addls pc,pc,r2,lsl#2 @0x4d3e8 -> table base 0x4d3f0 == PC+8.
 * The addls+4 fall-through slot @0x4d3ec is the DEFAULT (out-of-range -> @0x4d428,
 * bx lr, nextFrame unwritten) -- it is NOT case 0. Ten cases: loadWhat 1..10 ->
 * nextFrame {1,1,UNCHANGED,2,2,3,3,4,5,6}. Evidenced handoffs: lw2 (onStartApp
 * @0x569e4) -> NF1 title; lw5 (GameOver_StepRelease @0x3def4) -> NF2 main menu;
 * lw6 arm @0x4d774 calls initSwitch @0x3bbd8 (save/init path).
 *
 * The companion step driver @0x4d5fc (addls @0x4d630, base 0x4d638 = PC+8, 6
 * steps, step2 -> Finalize @0x4d674) and Finalize @0x4d674 (addls @0x4d6fc, base
 * 0x4d704 = PC+8, 9 arms) are pinned the same way. Every surface row lives in
 * tests/fixtures/rop1-surface-census/surfaces.json with status
 * COMPARED / NAMED / UNCOMPARED; this file pins the dispatch words and asserts
 * each row names at least one test file that exists on disk.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P1BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const u32 = (va) => P1BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('census dispatch: LoadFrame_setLoadWhat @0x4d330 table (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(u32(0x4d3e0), 0xe2422001, 'sub r2,r2,#1 @0x4d3e0 (index = loadWhat-1)');
  assert.equal(u32(0x4d3e4), 0xe3520009, 'cmp r2,#9 @0x4d3e4 (loadWhat 1..10)');
  assert.equal(u32(0x4d3e8), 0x908ff102, 'addls pc,pc,r2,lsl#2 @0x4d3e8 (table base 0x4d3f0 = PC+8)');
  assert.equal(u32(0x4d3ec), 0xea00000d, 'fall-through @0x4d3ec (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x4d3ec), 0x4d428, 'DEFAULT -> @0x4d428 (bx lr, nextFrame unwritten)');
  assert.equal(u32(0x4d428), 0xe12fff1e, 'bx lr @0x4d428');
});

test('census dispatch: loadWhat -> nextFrame arms (10 cases)', () => {
  assert.equal(branchTarget(0x4d3f0), 0x4d42c, 'lw1 -> @0x4d42c');
  assert.equal(branchTarget(0x4d3f8), 0x4d428, 'lw3 -> @0x4d428 (UNCHANGED, same as default)');
  assert.equal(branchTarget(0x4d3fc), 0x4d440, 'lw4 -> @0x4d440');
  assert.equal(branchTarget(0x4d400), 0x4d440, 'lw5 -> @0x4d440 (menu path)');
  assert.equal(branchTarget(0x4d404), 0x4d454, 'lw6 -> @0x4d454');
  assert.equal(branchTarget(0x4d40c), 0x4d468, 'lw8 -> @0x4d468');
  assert.equal(branchTarget(0x4d410), 0x4d47c, 'lw9 -> @0x4d47c');
  assert.equal(u32(0x4d434), 0xe3a02001, 'mov r2,#1 @0x4d434 (lw1/2 -> NF1 title)');
  assert.equal(u32(0x4d448), 0xe3a02002, 'mov r2,#2 @0x4d448 (lw4/5 -> NF2 menu)');
  assert.equal(u32(0x4d45c), 0xe3a02003, 'mov r2,#3 @0x4d45c (lw6/7 -> NF3)');
  assert.equal(u32(0x4d470), 0xe3a02004, 'mov r2,#4 @0x4d470 (lw8 -> NF4)');
  assert.equal(u32(0x4d484), 0xe3a02005, 'mov r2,#5 @0x4d484 (lw9 -> NF5)');
  assert.equal(u32(0x4d420), 0xe3a02006, 'mov r2,#6 @0x4d420 (lw10 -> NF6)');
});

test('census dispatch: step driver @0x4d5fc + Finalize @0x4d674 (PC+8 both)', () => {
  assert.equal(u32(0x4d628), 0xe2433001, 'sub r3,r3,#1 @0x4d628');
  assert.equal(u32(0x4d62c), 0xe3530005, 'cmp r3,#5 @0x4d62c (6 steps)');
  assert.equal(u32(0x4d630), 0x908ff103, 'addls @0x4d630 (base 0x4d638 = PC+8)');
  assert.equal(branchTarget(0x4d634), 0x4d654, 'DEFAULT @0x4d634 -> @0x4d654 (sentinel store)');
  assert.equal(branchTarget(0x4d63c), 0x4d674, 'step2 -> Finalize @0x4d674');
  assert.equal(u32(0x4d6f4), 0xe2433002, 'sub r3,r3,#2 @0x4d6f4');
  assert.equal(u32(0x4d6f8), 0xe3530008, 'cmp r3,#8 @0x4d6f8 (9 arms)');
  assert.equal(u32(0x4d6fc), 0x908ff103, 'addls @0x4d6fc (base 0x4d704 = PC+8)');
  assert.equal(branchTarget(0x4d700), 0x4d740, 'DEFAULT @0x4d700 -> @0x4d740');
});

test('census dispatch: EventMgr + KeyProc + movieSkip tables (PC+8, sibling of the census)', () => {
  assert.equal(u32(0x388bc), 0x908ff100, 'addls @0x388bc (base @0x388c4 = PC+8)');
  assert.equal(branchTarget(0x388c0), 0x389b8, '+4 slot @0x388c0 is DEFAULT -> @0x389b8');
  assert.equal(u32(0x38cd8), 0x908ff100, 'addls @0x38cd8 (base @0x38ce0 = PC+8)');
  assert.equal(branchTarget(0x38cdc), 0x38d40, '+4 slot @0x38cdc is DEFAULT -> @0x38d40');
  assert.equal(u32(0x3d7c4), 0x908ff103, 'addls @0x3d7c4 (base @0x3d7cc = PC+8)');
  assert.equal(branchTarget(0x3d7cc), 0x3d8f4, 'case0 (key -16) -> @0x3d8f4 pause pair + menu open');
  assert.equal(u32(0x37a78), 0x908ff102, 'addls @0x37a78 (movieSkip per-op table)');
  assert.equal(u32(0x3898c), 0xea00001d, 'op50 slot @0x3898c');
  assert.equal(branchTarget(0x3898c), 0x38a08, 'op50 -> @0x38a08');
  assert.equal(branchTarget(0x38990), 0x38a08, 'op51 -> @0x38a08');
  assert.equal(branchTarget(0x38a08), 0x36c74, 'bl @0x38a08 -> EventMgr_setSelect @0x36c74');
});

test('census: every surface row names at least one test file that exists', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop1-surface-census', 'surfaces.json'), 'utf8'));
  assert.ok(Array.isArray(fixture.surfaces) && fixture.surfaces.length >= 20,
    `census lists a full surface set (got ${fixture.surfaces?.length})`);
  const seen = new Set();
  for (const row of fixture.surfaces) {
    assert.ok(row.id && row.entry && row.status, `row has id/entry/status (${row.id})`);
    assert.ok(['COMPARED', 'NAMED', 'UNCOMPARED'].includes(row.status), `${row.id}: known status`);
    assert.ok(Array.isArray(row.tests), `${row.id}: tests is a list`);
    if (row.status === 'UNCOMPARED') {
      assert.equal(row.tests.length, 0, `${row.id}: UNCOMPARED rows name no test (loud, not silent)`);
    } else {
      assert.ok(row.tests.length > 0, `${row.id}: ${row.status} rows name >=1 test`);
    }
    for (const t of row.tests) {
      assert.ok(fs.existsSync(path.join(ROOT, t)), `${row.id}: test file exists (${t})`);
    }
    assert.ok(!seen.has(row.id), `surface id unique (${row.id})`);
    seen.add(row.id);
  }
  const uncompared = fixture.surfaces.filter((r) => r.status === 'UNCOMPARED').map((r) => r.id);
  assert.ok(uncompared.length > 0, 'census keeps its UNCOMPARED rows loud');
});

test('census: dispatch tables fixture matches the words pinned above', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop1-surface-census', 'surfaces.json'), 'utf8'));
  const byName = Object.fromEntries(fixture.dispatch.tables.map((t) => [t.name, t]));
  assert.equal(byName['LoadFrame_setLoadWhat @0x4d330'].addls, '0x4d3e8');
  assert.equal(byName['LoadFrame_setLoadWhat @0x4d330'].base, '0x4d3f0');
  assert.deepEqual(byName['LoadFrame_setLoadWhat @0x4d330'].mapping,
    { 1: 1, 2: 1, 3: 'UNCHANGED (arm @0x4d428, same as default)', 4: 2, 5: 2, 6: 3, 7: 3, 8: 4, 9: 5, 10: 6 });
  assert.ok(fixture.dispatch.appliedPcPlus8.includes('addls address + 8'), 'PC+8 application stated');
});
