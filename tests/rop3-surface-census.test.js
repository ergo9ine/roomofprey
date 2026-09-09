/** Pack-3 surface census: the native dispatch is pinned, and no surface can drop off silently.
 *
 * READ-ONLY census job (no src/, no headless, no browser). Pack 3's top-level
 * loadWhat->nextFrame map lives in a helper @0x6d54c in
 * .analysis/rop4/native/libroomofprey3.arm32 (VA == file offset; byte-identical
 * to .analysis/rop3/native/guest3.arm32, 1135454 B):
 *   sub r2,r2,#1 @0x6d570, cmp r2,#5 @0x6d574,
 *   addls pc,pc,r2,lsl#2 @0x6d578 -> table base 0x6d580 == PC+8.
 * The addls+4 fall-through slot @0x6d57c is the DEFAULT (out-of-range ->
 * @0x6d5a8, bx lr, nextFrame unwritten) -- it is NOT case 0. Six cases:
 * loadWhat 1..6 -> nextFrame {1,2,4,4,3,5} (lw5 -> NF3; lw3/4 share the NF4
 * arm; lw6 is a BACKWARD branch 0xeaffffff -> @0x6d598). The numbers match
 * pack 2's, but every word below is re-read from the pack-3 image -- nothing
 * is ported from pack 1 (10 cases @0x4d330) or pack 2 (6 cases @0x5b45c).
 * The mapper's SOLE caller image-wide is LoadFrame_setLoadWhat @0x6d750
 * (bl @0x6d768); live handoffs: EventMgr_tickEvent setLoadWhat(4) @0x4bfa0
 * then setLoadWhat(5) @0x4bfb8 when [r3,#0x502] != 0.
 *
 * Every surface row lives in tests/fixtures/rop3-surface-census/surfaces.json
 * with status COMPARED / NAMED / UNCOMPARED; this file pins the dispatch words
 * and asserts each row names at least one test file that exists on disk.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('census dispatch: lw->NF mapper @0x6d54c table (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(u32(0x6d570), 0xe2422001, 'sub r2,r2,#1 @0x6d570 (index = loadWhat-1)');
  assert.equal(u32(0x6d574), 0xe3520005, 'cmp r2,#5 @0x6d574 (loadWhat 1..6)');
  assert.equal(u32(0x6d578), 0x908ff102, 'addls pc,pc,r2,lsl#2 @0x6d578 (table base 0x6d580 = PC+8)');
  assert.equal(u32(0x6d57c), 0xea000009, 'fall-through @0x6d57c (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x6d57c), 0x6d5a8, 'DEFAULT -> @0x6d5a8 (bx lr, nextFrame unwritten)');
  assert.equal(u32(0x6d5a8), 0xe12fff1e, 'bx lr @0x6d5a8');
});

test('census dispatch: loadWhat -> nextFrame arms (6 cases, lw6 is a backward b)', () => {
  assert.equal(branchTarget(0x6d580), 0x6d5ac, 'lw1 -> @0x6d5ac');
  assert.equal(branchTarget(0x6d584), 0x6d5c0, 'lw2 -> @0x6d5c0');
  assert.equal(branchTarget(0x6d588), 0x6d5d4, 'lw3 -> @0x6d5d4');
  assert.equal(branchTarget(0x6d58c), 0x6d5d4, 'lw4 -> @0x6d5d4 (shared with lw3)');
  assert.equal(branchTarget(0x6d590), 0x6d5e8, 'lw5 -> @0x6d5e8');
  assert.equal(u32(0x6d594), 0xeaffffff, 'lw6 slot @0x6d594 is a backward b');
  assert.equal(branchTarget(0x6d594), 0x6d598, 'lw6 -> @0x6d598');
  assert.equal(u32(0x6d5b4), 0xe3a02001, 'mov r2,#1 @0x6d5b4 (lw1 -> NF1)');
  assert.equal(u32(0x6d5c8), 0xe3a02002, 'mov r2,#2 @0x6d5c8 (lw2 -> NF2)');
  assert.equal(u32(0x6d5dc), 0xe3a02004, 'mov r2,#4 @0x6d5dc (lw3/4 -> NF4)');
  assert.equal(u32(0x6d5f0), 0xe3a02003, 'mov r2,#3 @0x6d5f0 (lw5 -> NF3)');
  assert.equal(u32(0x6d5a0), 0xe3a02005, 'mov r2,#5 @0x6d5a0 (lw6 -> NF5)');
});

test('census dispatch: LoadFrame_setLoadWhat @0x6d750 calls the mapper once', () => {
  assert.equal(u32(0x6d750), 0xe59f301c, 'setter entry @0x6d750');
  assert.equal(u32(0x6d768), 0xebffff77, 'bl @0x6d768');
  assert.equal(branchTarget(0x6d768), 0x6d54c, 'setter tail-calls the mapper @0x6d54c');
  assert.equal(branchTarget(0x4bfa0), 0x6d750, 'tickEvent setLoadWhat(4) @0x4bfa0 -> setter');
  assert.equal(branchTarget(0x4bfb8), 0x6d750, 'tickEvent setLoadWhat(5) @0x4bfb8 -> setter');
  assert.equal(u32(0x4bf9c), 0xe3a00004, 'mov r0,#4 @0x4bf9c (lw4 handoff)');
  assert.equal(u32(0x4bfb4), 0xe3a00005, 'mov r0,#5 @0x4bfb4 (lw5 handoff)');
});

test('census: every surface row names at least one test file that exists', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop3-surface-census', 'surfaces.json'), 'utf8'));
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
  // item-detail-combine-drivers left this set when the four item drivers were
  // built and compared (c5a9cc6, 7bf7acc): tests/rop3-itemuse-gameover-faithful.test.js
  // pins changeUseItem @0x4f6d4, setUseItemMode @0x69ca8, merge @0x69e7c,
  // disasm @0x69dd4, transfer @0x89364.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-itemuse-gameover-faithful.test.js
  // no longer pins the use/merge/disasm/transfer driver words.
  // map-change-transition left this set when the deferred-map driver was
  // compared (aa16f67): tests/rop3-timer-map-faithful.test.js pins op61 @0x4af40,
  // tickEvent map branch @0x4bf88..0x4bfb8, and LoadFrame_setLoadWhat @0x6d750.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-timer-map-faithful.test.js
  // no longer pins the op61 deferred map body and tickEvent map branch words.
  // save-ui-flow left this set when the save modal step machine was compared
  // and built (7bfe74d, d6725e6): tests/rop3-volume-saveui-faithful.test.js +
  // tests/rop3-quicksave-faithful.test.js pin QuickSave_OnMsgOpen @0x530cc (msgs 0x10/0x12/0x14),
  // SysMenu_ProcessSave @0x531e8 (steps 3->2->1), and QuickSave_KeyPressed @0x53020.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-volume-saveui-faithful.test.js
  // and tests/rop3-quicksave-faithful.test.js no longer pin the QuickSave modal steps and notice words.
  // select-paint-colours left this set when the select paint words were read
  // and proved (bdfbcdd, c4cac85): tests/rop3-select-paint-words2.test.js,
  // tests/rop3-select-paint.test.js, tests/rop3-select-paint-exec.test.js pin
  // the 0x4B4A4A alpha-3 backdrop @0x47658, divider line @0x47750, text colours, and clock.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-select-paint-words2.test.js
  // and tests/rop3-select-paint-exec.test.js no longer pin the select backdrop, divider, text colours and clock words.
  // timer-display left this set when the drawTimer routine was audited
  // (aa16f67): tests/rop3-timer-map-faithful.test.js pins drawTimer entry @0x5129c,
  // room caller @0x51e30, paint tail @0x511fc, and pins the port defect absent by name.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-timer-map-faithful.test.js
  // no longer pins the drawTimer entry (@0x5129c), caller (@0x51e30), paint tail (@0x511fc), and port: absent defect.
  // volume-path left this set when the volume path was compared and built
  // (7bfe74d, d6725e6): tests/rop3-volume-saveui-faithful.test.js +
  // tests/rop3-volume-path-built.test.js pin the per-play level*20 applier @0x8a2e0,
  // live-apply twin @0x8a2a4, and options dispatch @0x53ccc..0x53d18.
  // Move back means: the row returns to UNCOMPARED with tests [] — tests/rop3-volume-saveui-faithful.test.js
  // and tests/rop3-volume-path-built.test.js no longer pin the per-play level*20 applier and options dispatch words.
  assert.deepEqual(uncompared.sort(), [],
    'UNCOMPARED set is empty (all six gaps compared)');
});

test('census: dispatch tables fixture matches the words pinned above', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop3-surface-census', 'surfaces.json'), 'utf8'));
  const byName = Object.fromEntries(fixture.dispatch.tables.map((t) => [t.name, t]));
  assert.equal(byName['loadWhat->nextFrame mapper @0x6d54c'].addls, '0x6d578');
  assert.equal(byName['loadWhat->nextFrame mapper @0x6d54c'].base, '0x6d580');
  assert.deepEqual(byName['loadWhat->nextFrame mapper @0x6d54c'].mapping,
    { 1: 1, 2: 2, 3: 4, 4: 4, 5: 3, 6: 5 });
  assert.ok(fixture.dispatch.appliedPcPlus8.includes('addls address + 8'), 'PC+8 application stated');
});
