/** Pack-2 surface census: the native dispatch is pinned, and no surface can drop off silently.
 *
 * READ-ONLY census job (no src/, no headless, no browser). Pack 2's top-level
 * state dispatch is LoadFrame_Initialize @0x5b45c in
 * .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (VA == file offset):
 *   sub r2,r2,#1 @0x5b480, cmp r2,#5 @0x5b484,
 *   addls pc,pc,r2,lsl#2 @0x5b488 -> table base 0x5b490 == PC+8.
 * The addls+4 fall-through slot @0x5b48c is the DEFAULT (out-of-range ->
 * @0x5b4b8, bx lr, nextFrame unwritten) -- it is NOT case 0. Six cases:
 * loadWhat 1..6 -> nextFrame {1,2,4,4,3,5} (lw5 = MAIN MENU). This is pack 2's
 * OWN dispatch (pack 1 has 10 cases @0x4d330 in libroomofprey1) -- the census
 * mirrors pack 1's SHAPE, never its list.
 *
 * Companions pinned the same way: step driver LoadFrame_Process @0x5b6f8
 * (sub @0x5b718, cmp #5 @0x5b71c, addls @0x5b720, base 0x5b728 = PC+8, default
 * -> @0x5b748) and Finalize LoadFrame_Finalize @0x5b628 (sub @0x5b654,
 * cmp #4 @0x5b658, addls @0x5b65c, base 0x5b664 = PC+8, default -> @0x5b6a4).
 * Every surface row lives in tests/fixtures/rop2-surface-census/surfaces.json
 * with status COMPARED / NAMED / UNCOMPARED; this file pins the dispatch words
 * and asserts each row names at least one test file that exists on disk.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('census dispatch: LoadFrame_Initialize @0x5b45c table (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(u32(0x5b480), 0xe2422001, 'sub r2,r2,#1 @0x5b480 (index = loadWhat-1)');
  assert.equal(u32(0x5b484), 0xe3520005, 'cmp r2,#5 @0x5b484 (loadWhat 1..6)');
  assert.equal(u32(0x5b488), 0x908ff102, 'addls pc,pc,r2,lsl#2 @0x5b488 (table base 0x5b490 = PC+8)');
  assert.equal(u32(0x5b48c), 0xea000009, 'fall-through @0x5b48c (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x5b48c), 0x5b4b8, 'DEFAULT -> @0x5b4b8 (bx lr, nextFrame unwritten)');
  assert.equal(u32(0x5b4b8), 0xe12fff1e, 'bx lr @0x5b4b8');
});

test('census dispatch: loadWhat -> nextFrame arms (6 cases)', () => {
  assert.equal(branchTarget(0x5b490), 0x5b4bc, 'lw1 -> @0x5b4bc');
  assert.equal(branchTarget(0x5b494), 0x5b4d0, 'lw2 -> @0x5b4d0');
  assert.equal(branchTarget(0x5b498), 0x5b4e4, 'lw3 -> @0x5b4e4');
  assert.equal(branchTarget(0x5b49c), 0x5b4e4, 'lw4 -> @0x5b4e4 (shared with lw3)');
  assert.equal(branchTarget(0x5b4a0), 0x5b4f8, 'lw5 -> @0x5b4f8 (MAIN MENU path)');
  assert.equal(branchTarget(0x5b4a4), 0x5b4a8, 'lw6 -> @0x5b4a8');
  assert.equal(u32(0x5b4c4), 0xe3a02001, 'mov r2,#1 @0x5b4c4 (lw1 -> NF1)');
  assert.equal(u32(0x5b4d8), 0xe3a02002, 'mov r2,#2 @0x5b4d8 (lw2 -> NF2)');
  assert.equal(u32(0x5b4ec), 0xe3a02004, 'mov r2,#4 @0x5b4ec (lw3/4 -> NF4)');
  assert.equal(u32(0x5b500), 0xe3a02003, 'mov r2,#3 @0x5b500 (lw5 -> NF3 menu)');
  assert.equal(u32(0x5b4b0), 0xe3a02005, 'mov r2,#5 @0x5b4b0 (lw6 -> NF5)');
});

test('census dispatch: step driver @0x5b6f8 + Finalize @0x5b628 (PC+8 both)', () => {
  assert.equal(u32(0x5b718), 0xe2433001, 'sub r3,r3,#1 @0x5b718');
  assert.equal(u32(0x5b71c), 0xe3530005, 'cmp r3,#5 @0x5b71c (6 steps)');
  assert.equal(u32(0x5b720), 0x908ff103, 'addls @0x5b720 (base 0x5b728 = PC+8)');
  assert.equal(branchTarget(0x5b724), 0x5b748, 'DEFAULT @0x5b724 -> @0x5b748');
  assert.equal(u32(0x5b654), 0xe2433001, 'sub r3,r3,#1 @0x5b654');
  assert.equal(u32(0x5b658), 0xe3530004, 'cmp r3,#4 @0x5b658 (5 arms)');
  assert.equal(u32(0x5b65c), 0x908ff103, 'addls @0x5b65c (base 0x5b664 = PC+8)');
  assert.equal(branchTarget(0x5b660), 0x5b6a4, 'DEFAULT @0x5b660 -> @0x5b6a4');
});

test('census dispatch: hub child select words (S=9/7/8 on record)', () => {
  assert.equal(u32(0x74460), 0xe3a02009, 'mov r2,#9 @0x74460 (cursor0 -> EndMenu, S=9)');
  assert.equal(u32(0x744a0), 0xe3a02007, 'mov r2,#7 @0x744a0 (cursor1 -> CharMenu, S=7)');
  assert.equal(u32(0x74484), 0xe3a02008, 'mov r2,#8 @0x74484 (cursor2 -> KeywordMenu, S=8)');
  assert.equal(u32(0x56e44), 0xe350000b, 'cmp r0,#0xb @0x56e44 (findBlank => 12 slots)');
});

test('census: every surface row names at least one test file that exists', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop2-surface-census', 'surfaces.json'), 'utf8'));
  assert.ok(Array.isArray(fixture.surfaces) && fixture.surfaces.length >= 25,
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
  // moving this back means rop2-timer-faithful no longer pins initTimeGameOver @0x435ec / STimerInit @0x396dc
  assert.deepEqual(uncompared.sort(), [],
    'UNCOMPARED set is empty (moving this back means rop2-timer-faithful no longer pins initTimeGameOver @0x435ec / STimerInit @0x396dc)');
});

test('census: dispatch tables fixture matches the words pinned above', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop2-surface-census', 'surfaces.json'), 'utf8'));
  const byName = Object.fromEntries(fixture.dispatch.tables.map((t) => [t.name, t]));
  assert.equal(byName['LoadFrame_Initialize @0x5b45c'].addls, '0x5b488');
  assert.equal(byName['LoadFrame_Initialize @0x5b45c'].base, '0x5b490');
  assert.deepEqual(byName['LoadFrame_Initialize @0x5b45c'].mapping,
    { 1: 1, 2: 2, 3: 4, 4: 4, 5: 3, 6: 5 });
  assert.ok(fixture.dispatch.appliedPcPlus8.includes('addls address + 8'), 'PC+8 application stated');
});
