/** Pack-4 surface census: the native dispatch is pinned, and no surface can drop off silently.
 *
 * READ-ONLY census job (no src/, no headless, no browser). Pack 4 is a C++
 * rebuild on integer asset ids (df<id>_<sub>), renders 400x240, treats black
 * 0x0000 as OPAQUE, and answers select by component id -- nothing from packs
 * 1-3 transfers (pack 1: LoadFrame_setLoadWhat @0x4d330 in libroomofprey1;
 * pack 2: LoadFrame_Initialize @0x5b45c in libroomofprey2; pack 4 has no
 * LoadFrame/nextFrame machine).
 *
 * Pack 4's top-level state dispatch is TitleFrame::SetState @0xcce84 in
 * .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset):
 *   sub r3,r6,#1 @0xcceb4, cmp r3,#0x16 @0xcceb8,
 *   addls pc,pc,r3,lsl#2 @0xccebc -> table base 0xccec4 == PC+8.
 * The addls+4 fall-through slot @0xccec0 is the DEFAULT (out-of-range ->
 * @0xccf84) -- it is NOT case 0. 23 states (1..23); the state-20 arm
 * @0xccf10 -> @0xcd224 owns df2128 (drawarms2).
 *
 * Companions pinned the same way: EventMgr::onFunction @0x8add8
 * (cmp r6,#0x78 @0x8ae08, addls @0x8ae0c, base 0x8ae14 = PC+8, default ->
 * @0x8b000, 121 ops; ops 104-107 slots -> @0x8b420, op29 slot @0x8ae88) and
 * MiniGame::Initialize @0xb26d0 (cmp #0xa @0xb2708, addls @0xb270c, base
 * 0xb2714 = PC+8, default -> @0xb2768, 11 idx -> 6 bodies), plus the
 * SelectMenu gate (cmp r1,#6 @0x97294, idx0 pauses timers, idx6 closes).
 * Every surface row lives in tests/fixtures/rop4-surface-census/surfaces.json
 * with status COMPARED / NAMED / UNCOMPARED; this file pins the dispatch
 * words and asserts each row names at least one test file that exists on
 * disk (UNCOMPARED rows must name none -- loud, not silent).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => P4BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('census dispatch: TitleFrame::SetState @0xcce84 table (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(u32(0xcceb4), 0xe2463001, 'sub r3,r6,#1 @0xcceb4 (index = state-1)');
  assert.equal(u32(0xcceb8), 0xe3530016, 'cmp r3,#0x16 @0xcceb8 (states 1..23)');
  assert.equal(u32(0xccebc), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0xccebc (table base 0xccec4 = PC+8)');
  assert.equal(u32(0xccec0), 0xea00002f, 'fall-through @0xccec0 (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0xccec0), 0xccf84, 'DEFAULT -> @0xccf84 (out-of-range, never case 0)');
});

test('census dispatch: state arms (state1 / state20 / state23)', () => {
  assert.equal(branchTarget(0xccec4), 0xcd028, 'state1 slot @0xccec4 -> @0xcd028');
  assert.equal(branchTarget(0xccf10), 0xcd224, 'state20 slot @0xccf10 -> @0xcd224 (df2128 arm)');
  assert.equal(branchTarget(0xccf18), 0xcd2b4, 'state23 slot @0xccf18 -> @0xcd2b4');
});

test('census dispatch: EventMgr::onFunction @0x8add8 table (PC+8, 121 ops)', () => {
  assert.equal(u32(0x8ae08), 0xe3560078, 'cmp r6,#0x78 @0x8ae08 (ops 0..0x78)');
  assert.equal(u32(0x8ae0c), 0x908ff106, 'addls @0x8ae0c (base 0x8ae14 = PC+8)');
  assert.equal(u32(0x8ae10), 0xea00007a, 'fall-through @0x8ae10 (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x8ae10), 0x8b000, 'DEFAULT -> @0x8b000 (never case 0)');
  assert.equal(branchTarget(0x8afb4), 0x8b420, 'op104 slot @0x8afb4 -> @0x8b420 (select family)');
  assert.equal(branchTarget(0x8afb8), 0x8b420, 'op105 slot @0x8afb8 -> @0x8b420');
  assert.equal(branchTarget(0x8afbc), 0x8b420, 'op106 slot @0x8afbc -> @0x8b420');
  assert.equal(branchTarget(0x8afc0), 0x8b420, 'op107 slot @0x8afc0 -> @0x8b420');
});

test('census dispatch: MiniGame::Initialize @0xb26d0 table (PC+8, 11 idx)', () => {
  assert.equal(u32(0xb2708), 0xe350000a, 'cmp r0,#0xa @0xb2708 (gameIdx 0..10)');
  assert.equal(u32(0xb270c), 0x908ff100, 'addls @0xb270c (base 0xb2714 = PC+8)');
  assert.equal(u32(0xb2710), 0xea000014, 'fall-through @0xb2710 (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0xb2710), 0xb2768, 'DEFAULT -> @0xb2768 (never case 0)');
  assert.equal(branchTarget(0xb2714), 0xb27cc, 'idx0 slot @0xb2714 -> @0xb27cc');
  assert.equal(branchTarget(0xb273c), 0xb2794, 'idx10 slot @0xb273c -> @0xb2794');
});

test('census dispatch: SelectMenu gate word (not a jump table)', () => {
  assert.equal(u32(0x97294), 0xe3510006, 'cmp r1,#6 @0x97294 (menu index 0..6, idx6 closes)');
});

test('census: every surface row names at least one test file that exists', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-surface-census', 'surfaces.json'), 'utf8'));
  assert.ok(Array.isArray(fixture.surfaces) && fixture.surfaces.length >= 30,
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
  // The set may be empty now that every loud gap has been compared (the last one,
  // timer-display-hud, on tests/rop4-timer-hud-faithful.test.js); the exact-set pin
  // below still fails first on any NEW gap. Move back means: a row lost its comparing suite.
  // gauge-strips-df2186-87 left this set when the strips were staged and the
  // keyword/ColEnd frames were wired (rop4-gauges-wired); it is NAMED now.
  // Move back means: the row returns to UNCOMPARED with tests [] — the
  // renderer orphaned again and the achievement bars empty.
  // charmenu-hub-paint left this set when the CharMenu hub (2,4) was built
  // (2026-09-19, charhub-build.md): src/render/rop4/charhub.js + 
  // src/ui/rop4/charhub.js name the @0x507cc dispatch and the gd+0x1848
  // reader and are pinned COMPARED by the two rop4-charhub units.
  // Move back means: the row returns to UNCOMPARED with tests [] — deleting
  // the hub modules puts row 1 back on the named placeholder, and this list
  // regrows charmenu-hub-paint.
  // collection-gallery-unlock left this set when the ColEnd gallery was
  // painted + touched (2026-09-19, gallery-mount.md): src/render/rop4/gallery.js
  // + src/ui/rop4/gallery.js answer GetSwitchEnd @0x90458 on screen and are
  // pinned by the rop4-gallery-wired unit + the rop4-hub-faithful gallery block.
  // Move back means: the row returns to UNCOMPARED with tests [] — deleting
  // the two gallery modules (or the model's seen-write) re-silences the reader.
  // options-sound-screen left this set when the Option (2,27) 15_OPTION
  // screen was BUILT (options job): src/render/rop4/options.js +
  // src/ui/rop4/options.js name the @0xbff30 frame, the @0xbee4c toggles and
  // the @0x8cc94 selector arms and are pinned by rop4-options-screen-built +
  // the moved-forward options block of rop4-options-gauges-hud-faithful.
  // Move back means: the row returns to UNCOMPARED with tests [] — the
  // screen orphaned again and title row 2 back on the named placeholder.
  // timeline-frame left this set when the Timeline frame (2,14) was compared
  // against the native dispatch (CreateFrame @0x97f88 case 14, ctor @0xccba4,
  // gd+0x58..0x5c unlock reader, gd+0x16b8 165-word bank, live-halves layout
  // W/2-92 / pitch 23px / detail W/2-100, H/2+77, paging +/-6 comps 11/105;
  // tests/rop4-timeline-qte-faithful.test.js); it is COMPARED now (port: absent).
  // Move back means: the row returns to UNCOMPARED with tests [] — timeline
  // frame unlocated again and charmenu comp 10 fail-closed unlinked from native evidence.
  // qte-presentation left this set when QTE presentation was compared against
  // native op38/QTE::draw/keyPressed (ctor @0xc5788, live display anchor,
  // 4 sprite layers df2180/df2174, jump table @0xc5088, verdict selection @0xc49d0;
  // tests/rop4-timeline-qte-faithful.test.js); it is COMPARED now (port: absent-paint).
  // Move back means: the row returns to UNCOMPARED with tests [] — QTE presenter
  // unlocated again, headless resolveQte unpinned from native words.
  // item-use-combine left this set when native item use (re-tap mod 8 @0xa3704
  // -> @0xa370c -> ChangeItem @0x5f4d8 -> [gd+0x1852] + cursor 1 + close @0xa3758),
  // count-gated SetCurSel @0xab6fc, one-sided merge ProcessItemMerge @0xa4208
  // (partner keys from first pick, max-then-min slot removal), and 3-verb
  // buttons @0xa30f8 were decoded and compared (tests/rop4-itemuse-faithful.test.js);
  // it is COMPARED now.
  // Move back means: the row returns to UNCOMPARED with tests [] — native
  // use/equip/merge routine unlocated again and bag re-tap unpinned.
  // timer-display-hud left this set when GameData::DrawTimer @0x92214 was compared
  // (PostRender callers @0x8a748/@0x8a898/@0x9653c, show byte [gd+0x18b9], sprite 2133 +
  // img 2119, 8-glyph MM:SS.CC strip df2120_0, wall clock @0x97f68, zero handoff @0x921d8;
  // tests/rop4-timer-hud-faithful.test.js); it is COMPARED now (port: absent paint).
  // Move back means: the row returns to UNCOMPARED with tests [] - the HUD draw unlocated again.
  assert.deepEqual(uncompared.sort(), [],
    'UNCOMPARED set is exactly the one loud gap left (any new gap fails here first)');
});

test('census: dispatch tables fixture matches the words pinned above', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-surface-census', 'surfaces.json'), 'utf8'));
  const byName = Object.fromEntries(fixture.dispatch.tables.map((t) => [t.name, t]));
  assert.equal(byName['TitleFrame::SetState @0xcce84'].addls, '0xccebc');
  assert.equal(byName['TitleFrame::SetState @0xcce84'].base, '0xccec4');
  assert.equal(byName['TitleFrame::SetState @0xcce84'].cases, 23);
  assert.equal(byName['EventMgr::onFunction @0x8add8'].addls, '0x8ae0c');
  assert.equal(byName['EventMgr::onFunction @0x8add8'].base, '0x8ae14');
  assert.equal(byName['EventMgr::onFunction @0x8add8'].cases, 121);
  assert.equal(byName['MiniGame::Initialize @0xb26d0'].addls, '0xb270c');
  assert.equal(byName['MiniGame::Initialize @0xb26d0'].base, '0xb2714');
  assert.ok(fixture.dispatch.appliedPcPlus8.includes('addls address + 8'), 'PC+8 application stated');
});
