/** P6-AT digit-era route-verifier suite — keeps scripts/rop6-route-verify.mjs honest.
 *
 *  Same discipline as tests/rop5-route-verify.test.js: the fast in-process walk
 *  must AGREE with the anchored live facts, the head table is the
 *  statically-enumerated ending census (Y §2, confirmed by Z-gate3) — never a
 *  sample — and the counts are a FLOOR: raise it as story lanes land, never
 *  lower it.
 *
 *  Digit-era facts (AR-routes2.md): the d6ace74/AJ prefix plays taps-only to
 *  the map-1 hub cycle and is pinned EXACTLY (12 cross-blocks / 78 lines /
 *  78 taps / 378 frames — AJ's "31 blocks" counts op3-chained executed
 *  blocks, invisible to the cross log); the in-game menu close then fires
 *  headSeq 14 (op196(1,14)@2012, the only such site corpus-wide) into the
 *  menu-gated epi-0 chapter 2014, whose release (op136@3103) the walk now
 *  WINS by the BA recipe (hold inside the r=144 circle) into 3018 -> row 1
 *  -> the full listing climb (11 rows + 6 hubs, exhausted at 331000). Rush /
 *  release / timing are JUDGED (P6-BA H-BA2); talent answers are modeless
 *  presses (H-BB3, credit = observed releases); fresh/stale talent holds
 *  stop BY NAME. Round-10 T band: tabRush chains are JUDGED node by node
 *  (the op139+Nxop140 group executes as a unit; N presses release it),
 *  keypad (T228/229/230) + passDecode (T233) are JUDGED through self-tick
 *  drives (AW §9.9; wrong ENTER loses @0x1ff216), cancels pump 11-tick
 *  outros. The PLAYER climb from New Game reaches ZERO endings
 *  (pinned explicitly with per-ending first missing links in the record);
 *  the ladder pin below holds the 94 type-0 rows from the shipped bytes.
 *  The POSITIONAL drive (H-BB1 fresh VM per row, GameSwitch carried) is
 *  EVIDENCE, never floors: the test pins only its main/sharded agreement.
 *
 *  BY NAME ONLY: node --test tests/rop6-route-verify.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_ROUTE, ROP6_ENDINGS, ROP6_CLEAR_ENDINGS, ROP6_ARMS,
  buildDeps, walkRoute, enumeratePolicies, classifyRefusal, summarize, runSweep,
  rop6MenuLadder, runClimb, runClimbSharded, runPositional, runPositionalSharded,
} from '../scripts/rop6-route-verify.mjs';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { parseRoP6ScriptFile, parseRoP6Script } from '../src/game/rop6/script.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');

let deps = null;
const depsOnce = async () => { if (!deps) deps = await buildDeps(); return deps; };

test('the route table is the New Game head + 5 arm heads + 9 ending heads', () => {
  assert.equal(ROP6_ROUTE.length, 15);
  assert.equal(ROP6_ROUTE[0].kind, 'newgame');
  assert.equal(ROP6_ROUTE[0].head, 1010); // the d6ace74 earned playthrough's entry (op195 + op72 @0x14a40c)
  assert.deepEqual(ROP6_ARMS.map((a) => `${a.arm}>${a.map}>${a.ending}`), [
    '30005>30>30006', '68011>157>68012', '112013>164>112150', '393009>401>393010', '394003>393>394004',
  ]); // Y §2: op73 SetScriptOffset(off,1) @0x176462 + ChangeMap @0x15f2f8, cited per pair
  assert.deepEqual(ROP6_ENDINGS.slice(), [30006, 68012, 112150, 224003, 311003, 393010, 390002, 394004, 395002]);
  assert.deepEqual(ROP6_CLEAR_ENDINGS.slice(), [30006, 68012, 112150, 224003, 311003, 393010]); // the six op79/op197 SetSwitchClear callers @0x14a312/@0x14b34e
  assert.equal(new Set(ROP6_ROUTE.map((r) => r.head)).size, ROP6_ROUTE.length, 'heads are unique');
});

test('every head is a REAL shipped block — static enumeration of all 367 chunks (trap #6: never sample)', async () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'script000.png', 'container.bin')));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const ids = new Set();
  let markers = 0;
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
    for (const b of blocks) if (b.id != null) { markers += 1; ids.add(b.id); }
  }
  // The census fixture's numbers: 39,618 MARKERS, 257 shadowed -> 39,361 unique
  // ids. Floors only ever rise (new content ships markers, never loses them).
  assert.ok(markers >= 39618, `corpus markers: ${markers} (fixture 39,618)`);
  assert.ok(ids.size >= 39361, `unique ids: ${ids.size} (fixture 39,361)`);
  for (const step of ROP6_ROUTE) assert.ok(ids.has(step.head), `head ${step.head} ships`);
});

test('classifyRefusal speaks the loop/vm taxonomy and never swallows a name', () => {
  assert.equal(classifyRefusal({ kind: 'verdict', name: 'seam:wait:qte' }), 'verdict:qte');
  assert.equal(classifyRefusal({ name: 'rop6-play-cross-budget' }), 'cross-budget');
  assert.equal(classifyRefusal('rop6-entry-block-unnamed:999'), 'entry-refused');
  assert.equal(classifyRefusal({ name: 'opcode:47:CheckEvent' }), 'opcode:47');
  assert.equal(classifyRefusal({ name: 'query:isHaveItemIdx' }), 'query:isHaveItemIdx');
  assert.equal(classifyRefusal(null), null);
  assert.equal(classifyRefusal('brand-new-name'), 'brand-new-name', 'unknown names pass through NAMED, never as a silent null');
});

test('enumeratePolicies: width^depth routes, every one distinct — the stated bound', () => {
  assert.deepEqual(enumeratePolicies(0), [[]]);
  assert.equal(enumeratePolicies(3, 3).length, 27);
  assert.equal(enumeratePolicies(4, 3).length, 81);
  const seen = new Set(enumeratePolicies(3, 3).map((p) => p.join(',')));
  assert.equal(seen.size, 27);
});

test('LADDER: SET_16 carries the typed 94-row ladder 1010..1103 from the shipped bytes', async () => {
  const d = await depsOnce();
  const s16 = d.boot.tables.sheets.SET_16;
  assert.equal(s16.count, 278, 'SET_16 rows');
  assert.equal(s16.stride, 20, 'SET_16 stride');
  const ladder = rop6MenuLadder(d);
  assert.equal(ladder.length, 94, 'type-0 rows');
  // The +8 fire words are the contiguous ladder 1010..1103 (measured, never sampled).
  const firsts = ladder.map((r) => r.firstScript).sort((a, b) => a - b);
  assert.deepEqual(firsts, Array.from({ length: 94 }, (_, i) => 1010 + i));
  // The positional rotation: 1092 sorts behind 1093..1099 in row-index order.
  const byRow = [...ladder].sort((a, b) => a.goalIdx - b.goalIdx).map((r) => r.firstScript);
  assert.ok(byRow.indexOf(1092) > byRow.indexOf(1099), `1092 (row ${ladder.find((r) => r.firstScript === 1092).goalIdx}) sits behind 1099 (row ${ladder.find((r) => r.firstScript === 1099).goalIdx})`);
  // Every ladder row re-reads type 0 from byte+4 (the GetGoalType @0x152bd0 lane).
  for (const r of ladder) {
    const t = new DataView(s16.rows.buffer, s16.rows.byteOffset + r.goalIdx * s16.stride, s16.stride).getInt8(4);
    assert.equal(t, 0, `row ${r.goalIdx} is type 0`);
  }
  // Episodes ride the rows (s32@+0xc, EpisodeMenu::__Init @0x18bd98): mains 0..5 all present.
  const epis = new Set(ladder.map((r) => r.epi));
  for (const e of [0, 1, 2, 3, 4, 5]) assert.ok(epis.has(e), `episode ${e} has type-0 rows`);
});

test('ANCHOR: the digit-era New Game walk — d6ace74 prefix EXACT, then the release win into the full listing climb', async () => {
  const r = walkRoute(await depsOnce(), { head: 1010 });
  // THE PREFIX, frozen at the first hub cycle: 12 cross-blocks / 78 Hangul
  // lines / 78 taps / 378 frames. The HEAD (pre-digit) walker on this same
  // loop measures 12/78/78/378 to the digit (loop drift +1 frame vs AL's 377;
  // AJ's "31 blocks" counts op3-chained EXECUTED blocks — autoBranch @0x200a59
  // jumps intra-scene with no cross event — invisible to the cross log).
  // Zero pre-cycle drift from the digit, the closes, the QTE recipes, the
  // talent poll, or the listing gate.
  // [p6-VD] frames 378 -> 625 (blocks/lines/taps unchanged): the prefix crosses
  // 7 op121 waits of 1 s and 1 of 2 s (operand = SECONDS, SetDelayT @0x1b061c
  // x1000: 31 / 61 polls of the 33 ms clock instead of 1 -> +7 x 30 + 60 =
  // +270) and 23 op120 waits (ProcDelayFrm @0x1b0774: N polls, not N+1 ->
  // -23): 378 + 270 - 23 = 625.
  // P6-QT RE-PIN, +38 (blocks/lines/taps UNCHANGED): the ONE quick-time on this
  // prefix (the op141 tab at 2103) now runs the THEATER frame rule instead of resolving on the
  // press frame: 11 APPEAR frames before the ring is CURRENT (set 29 motion 0 = 11 cuts,
  // __UpdateProc_Appear @0x1f7cd0 -> ChangeState(0) @0x1f7ce6) + 27 frames from the judged press to
  // the verdict (the press is read by the NEXT frame tick, BeenTouchDown @0x27b844; the 25-cut
  // SUCCESS phase is noticed one frame later, @0x1f7cf4). Routing is untouched.
  // [p6-INT5] VD x QT compose additively: 378 + 247 + 38 = 663.
  // [p6-FAN] gap 5: +24 (blocks/lines/taps UNCHANGED): the 4 cover parks
  // (blocks 2007 x2, 2100 x2, op167/168 wait leg @0x19881a — the device poll
  // sees the pre-Update state, so the park holds until the pre-step poll
  // releases instead of releasing same-tick) cost 28 cover-wait ticks over
  // the prefix instead of 4 same-tick releases: 28 - 4 = +24.
  // [p6-INT6] merge: composed 663 + 24 = 687 (VD/QT ticks + FAN cover holds;
  // measured on this tree: 4 cover parks / 28 cover ticks in the prefix).
  assert.deepEqual(r.prefix, { blocks: 12, lines: 78, taps: 78, frames: 687 });
  assert.deepEqual(r.pathHead, [
    'map-first:2000', 'verdict:qte:2007', 'map-first:2100', 'map-first:2101', 'field-tap:2:2020', 'field-tap:3:2030',
  ], 'the hub arm, the earned QTE win, both chapter crosses, then the field taps — the d6ace74 playthrough');
  const visited = new Set(r.blockSet);
  for (const b of [1010, 2000, 2007, 2100, 2101, 2020, 2014, 1011, 3018]) assert.ok(visited.has(b), `anchor visits ${b}, got ${[...visited].sort((a, b) => a - b)}`);
  // THE CONTINUATION: at the map-1 hub cycle the in-game menu close fires
  // headSeq 14 (armed by op196(1,14)@2012 — the ONLY such site in all 367
  // chunks, executed op3-invisibly during the prefix) through the band lane
  // (14+2000=2014, IngameClose @0x15e1a0) into the menu-gated epi-0 chapter;
  // the release (op136@3103, win 18 + band 3000 -> 3018, which carries
  // op72(4) to row 1's arm) is WON by the BA hold-inside recipe, row 1 arms,
  // and the walk climbs the full listing (11 rows + 6 hubs + 11 closes).
  // [P6-C02 U1] every row/hub Start now runs Load case 0 (StartGame(new=1)
  // -> Load(0) @0x1c8ed4 -> InitDData @0x1f0d94): InitSaveDGameData memsets
  // the event bits (GS+0x32070, 0x4e3 @0x1a4376), so each hub drain after a
  // TRUE arm replays its first-time branches — the epi-1 bands re-arm
  // headSeq 4 (five extra 34004/35004 closes), the epi-0 hub replays judge
  // verdict 2007 twice more and arm row 111 (below). The K clear latch is
  // NOT cleared (Load case 0 has no LoadAData), so the listing only grows.
  assert.equal(r.menuCloses, 11, 'eleven menu-close fires (14 once, 4 seven times, 11 thrice; U1: events @0x1a4376 cleared per row Start, epi-1 bands re-arm headSeq 4)');
  assert.ok(r.verbTrace.some((v) => v.kind === 'menu-close' && v.mode === 2 && v.fired === 14), `the first close fired 14, got ${JSON.stringify(r.verbTrace)}`);
  assert.equal(r.menuSteps, 11, 'eleven listed rows fire (head 0 + row 1 + row 111 + the epi-1..5 chain; U1: the epi-0 hub prologue runs on cleared events @0x1a4376 and arms row 111)');
  assert.equal(r.hubSteps, 6, 'all six main hubs entered');
  assert.deepEqual(r.verdictsEarned, { qte: 6, talent: 0, minigame: 3 }, 'three earned tab QTEs + the earned release win + two replayed 2007 tab wins (U1: epi-0 hub replays on cleared events) + three lockpick wins');
  assert.deepEqual(r.menuListed, [0, 1, 41, 101, 102, 111, 120, 127, 167, 185, 186, 233], 'every listed row is fired; nothing more lists (U1: +111, armed by the epi-0 hub first-time prologue; the K clear latch survives Load case 0)');
  assert.deepEqual(r.carriedLocks, [], 'no arm under a carried lock — chapters self-clear via op74 on the player path (AO step 4 holds)');
  // THE STOP, NAMED: the listing is exhausted at row 233's drained chapter.
  assert.equal(r.stop, 'menu-listed-exhausted');
  assert.equal(r.detail, 'block:331000');
  assert.equal(r.silentMisses, 0, 'the map-1 record is applied at the door, so no FireScript silent-miss (block 0) is counted');
  // FLOORS, raised to what is now reached (never lowered): 193 / 2598 / 2669.
  // [P6-C02 U1] was 189 / 2031 / 2091: +4 blocks (1049 + the map-21 chain
  // 21000/21020/21025 the epi-0 hub prologue visits on cleared events) and
  // +567 replayed lines (hub/close chapters re-run their first-time text).
  assert.ok(r.blocks >= 193, `FLOOR: ${r.blocks} blocks from New Game (only ever rise)`);
  assert.ok(r.lines >= 2598, `${r.lines} real Hangul lines (floor: raise-only)`);
  assert.ok(r.taps >= 2669, `${r.taps} player taps — the loop advanced nothing alone (floor: raise-only)`);
});

test('FLOOR: every one of the nine endings walks to its own done at its proven head', async () => {
  const d = await depsOnce();
  const rows = ROP6_ROUTE.filter((s) => s.kind !== 'newgame').map((s) => walkRoute(d, { head: s.head }));
  const reached = new Set(rows.filter((r) => r.ending != null).map((r) => r.ending));
  for (const e of ROP6_ENDINGS) assert.ok(reached.has(e), `ending ${e} reached — floor 9`);
  assert.ok(reached.size >= 9, `FLOOR: ${reached.size} endings reached (cannot exceed the nine; cannot fall below)`);
  for (const r of rows) {
    assert.equal(r.stop, `ending:${r.ending}`, `head ${r.head} ends at its ending, got ${r.stop} ${r.detail}`);
    assert.ok(r.lines >= 2 && r.frames >= 20, `head ${r.head} played real dialogue (${r.lines} lines)`);
    const clearsOk = ROP6_CLEAR_ENDINGS.includes(r.ending) ? r.clears >= 1 : r.clears === 0;
    assert.ok(clearsOk, `SetSwitchClear discipline at ${r.ending}: clears=${r.clears}`);
  }
  // The five arm heads fire their endings through the ChangeMap+arm lane — the
  // locked offset survives ShowField @0x177ac4 and fires absolute through the
  // RunMapFirstScript slot -1 leg @0x177a70 (the label is map-first/show-field
  // depending on when the walker applied the map record; the TARGET is the claim).
  for (const arm of ROP6_ARMS) {
    const row = rows.find((r) => r.head === arm.arm);
    assert.ok(row.pathTail.some((e) => e.endsWith(`:${arm.ending}`)), `arm ${arm.arm} fired ${arm.ending} through the arm lane, got ${JSON.stringify(row.pathTail)}`);
  }
});

test('CLIMB: the PLAYER count from New Game is ZERO endings — one walk, main-thread and sharded', async () => {
  const d = await depsOnce();
  const climb = runClimb(d, { head: 1010 });
  // THE HEADLINE (player-gated: TRUE arms fire only listed rows, hubs arm
  // first-rows): no ending is reached. The release is judged now, so the
  // first walk takes close@2000 into 2014, wins the release, arms row 1,
  // and climbs the full listing in ONE segment — no escalation applies.
  // Per-ending first missing links are in AR-routes2.md §3.
  assert.deepEqual(climb.endings.map((e) => e.id), [], 'PLAYER endings from New Game');
  assert.deepEqual(climb.closeSkips, [], 'no close is ever declined — no unjudged park rides the menu');
  assert.deepEqual(climb.fieldSkips, [], 'no field tap is ever skipped — every park rides a close or nothing skippable');
  assert.equal(climb.results.length, 1);
  const [seg] = climb.results;
  assert.equal(seg.stop, 'menu-listed-exhausted');
  assert.equal(seg.detail, 'block:331000');
  // [P6-C02 U1] +111>1049 second: the epi-0 hub prologue arms row 111 on
  // Load-case-0-cleared events (@0x1a4376) before any epi-1 row lists.
  assert.deepEqual(seg.menuFires, ['1>1011', '111>1049', '41>1024', '101>1040', '102>1041', '120>1052', '127>1053', '167>1065', '185>1069', '186>1070', '233>1091']);
  assert.deepEqual(seg.hubFires, ['epi0>hub1', 'epi1>hub31', 'epi2>hub69', 'epi3>hub170', 'epi4>hub245', 'epi5>hub322']);
  // AV28 §1, pinned round 10: the retap-ON climb prefix is 12/85/85/392
  // (+7/+7/+14 retap taps before the first cycle over the 12/78/78/378
  // taps-only ANCHOR prefix) — reproduced EXACT on the round-10 tree.
  // [p6-VD] frames 392 -> 639: the same 7 x 1 s + 1 x 2 s op121 and 23 op120
  // waits as the ANCHOR prefix (+270 - 23 = +247).
  // P6-QT: +38, the same 2103 tab as the anchor prefix (blocks/lines/taps unchanged).
  // [p6-INT5] VD x QT compose additively: 392 + 247 + 38 = 677.
  // [p6-FAN] gap 5: +24 (blocks/lines/taps UNCHANGED): the same 4 cover
  // parks as the anchor prefix (blocks 2007 x2, 2100 x2, op167/168 wait leg
  // @0x19881a pre-step poll) cost 28 cover-wait ticks instead of 4
  // same-tick releases: 28 - 4 = +24.
  // [p6-INT6] merge: composed 677 + 24 = 701 (VD/QT ticks + FAN cover holds;
  // measured on this tree: 4 cover parks / 28 cover ticks in the prefix).
  assert.deepEqual(seg.prefix, { blocks: 12, lines: 85, taps: 85, frames: 701 }, 'the climb prefix (retap-ON)');
  assert.equal(seg.menuSteps, 11, 'FLOOR: eleven listed rows incl. U1 row 111 (only ever rise)');
  assert.equal(seg.hubSteps, 6, 'FLOOR: all six main hubs entered (only ever rise)');
  assert.equal(seg.menuCloses, 11, 'FLOOR: eleven menu-close fires (U1: retap re-arms 14 once, epi-1 4 seven times, 176000 11 twice; events @0x1a4376 cleared per Start)');
  assert.deepEqual(seg.menuListed, [0, 1, 41, 101, 102, 111, 120, 127, 167, 185, 186, 233], 'every listed row is fired; nothing more lists (U1: +111; the K clear latch survives Load case 0)');
  assert.deepEqual(seg.verdictsEarned, { qte: 9, talent: 0, minigame: 10 }, 'tab/release wins + their retap replays + lockpick wins re-judged per re-entry, all model-judged (U1: events cleared per Start, retap re-enters each park)');
  assert.deepEqual(seg.carriedLocks, [], 'no arm under a carried lock on the player path');
  // [P6-C02 U1] floors were 199 / 2383 / 2448: +3 net blocks (1049 + the
  // map-21 chain, minus 170011 — retap play on cleared events drains at
  // band 176000 twice and never at 170000) and +1450 replayed lines.
  assert.ok(seg.blocks >= 202, `FLOOR: ${seg.blocks} climb blocks (only ever rise)`);
  assert.ok(seg.lines >= 3833, `FLOOR: ${seg.lines} climb lines (only ever rise)`);
  assert.ok(seg.taps >= 3929, `FLOOR: ${seg.taps} climb taps (only ever rise)`);
  // The sharded second count agrees EXACTLY per segment (stop/blocks/blockSet).
  const c2 = await runClimbSharded(climb, { workers: 2 });
  assert.deepEqual(c2.endings.map((e) => e.id), []);
  assert.equal(c2.results.length, climb.results.length);
  for (let i = 0; i < climb.results.length; i += 1) {
    assert.equal(c2.results[i].stop, climb.results[i].stop, `segment ${i} stop agrees sharded`);
    assert.equal(c2.results[i].blocks, climb.results[i].blocks, `segment ${i} blocks agree sharded`);
    assert.deepEqual(c2.results[i].blockSet, climb.results[i].blockSet, `segment ${i} blockSet agrees sharded`);
  }
});

test('STEER: block-routed overrides — the 3010 row-1 converges, the sprite tap fires first, the lockpick loss detours', async () => {
  const d = await depsOnce();
  // Both 3010 select rows converge through 3013 to the 3103 release: row 1
  // runs its own (shorter) text (2594 vs 2598 lines; [P6-C02 U1] was 2027
  // vs 2031 — both walks gain the same +567 Load-case-0 replay lines, the
  // branch still runs 4 lines shorter), wins the same release,
  // and exhausts the same listing — no select bypass exists.
  const s1 = walkRoute(d, { head: 1010, steer: new Map([[3010, 1]]) });
  assert.deepEqual(s1.steerHits, { 3010: 1 }, 'the steer fired at 3010\u2019s select');
  assert.equal(s1.stop, 'menu-listed-exhausted');
  assert.equal(s1.detail, 'block:331000');
  assert.equal(s1.lines, 2594, 'row 1\u2019s own text, then the same exhaustion (U1: +567 replay lines, events @0x1a4376 cleared per Start)');
  assert.equal(s1.blocks, 193, 'the same ground as the unsteered anchor (U1: +1049 and the map-21 chain 21000/21020/21025)');
  // AV28 §4, pinned round 10: taps 2087 EXACT (reproduced); frames 11126
  // (was 11105 — +21 from the T246/247/248 park timing on the player path,
  // the same renumber drift as the [2,2,7] delta below; routing identical).
  assert.equal(s1.taps, 2665, 'STEER 3010:1 taps (U1: +578 — the +567 replay text taps, five extra close taps, the row-111 arm tap, replay field/choice taps)');
  // [p6-VD] 11126 -> 14042: the walk crosses 103 op121 waits of 1 s, 3 of 2 s
  // and 4 of 3 s (31 / 61 / 91 polls of the 33 ms clock instead of 1: +103 x 30
  // + 3 x 60 + 4 x 90 = +3630) and 714 op120 waits (-714): 11126 + 2916 = 14042.
  // P6-QT: +76 = 2 x 38: this walk wins TWO tabs (2103 and the row-1 branch's 3102),
  // each +38 frames under the THEATER rule (11 appear + 27 to the verdict); taps/blocks/lines identical.
  // P6-QX: +153, measured per quick-time on both trees (scratch attrib.mjs): the 3012 slide (block
  // 3101, key 456, 80 frames) 1 -> 115 frames — the device's slide is won when its timer loop starts (CURRENT on
  // frame 36, after the 9-frame banner, the 18-frame guide and the 9-cut timer appear) and noticed 80 frames later
  // (result appear 40 calls + 30 loop frames + the 10-cut banner end); +1 because that verdict now resolves inside a
  // guest tick and is chased on the next one; the 3103 release 10 -> 48 frames (the 18-frame APPEAR, 11 held
  // frames, the result check, the 17-cut SUCCESS phase). Taps/blocks/lines identical.
  // [p6-INT5] VD x QT x QX compose additively: 11126 + 2916 + 76 + 153 = 14271.
  // [p6-FAN] gap 5: +758 (blocks/lines/taps UNCHANGED: 189 / 2027 / 2087):
  // the whole listing climb crosses 134 cover parks (op167/168 wait leg
  // @0x19881a pre-step poll): 892 cover-wait ticks instead of 134 same-tick
  // releases: 892 - 134 = +758.
  // [p6-INT6] merge: composed 14271 + 758 = 15029 (VD/QT/QX ticks + FAN cover
  // holds; measured on this tree: 134 cover parks / 892 cover ticks).
  // [P6-C02 U1] 15029 -> 19751 (+4722): the same Load-case-0 replays carry
  // their wait/QTE/cover frames again (epi-0 hub replays, five epi-1 close
  // chapters, each row head on cleared events @0x1a4376; routing identical).
  assert.equal(s1.frames, 19751, 'STEER 3010:1 frames');
  // T(69:uid2) is a type-3 sprite the loop lists since H-BC1 (frame-drawn
  // live, BC-sprite-taps §2): the tap steer fires it FIRST on map 69
  // (69020 -> 69028 -> 69029 -> op72(70)) over the SAME 179 blocks the
  // unsteered walk covers ([P6-C02 U1] was 176: +1049 and the map-21 chain,
  // minus 170011 — retap play on cleared events never drains at band
  // 170000) — tap order moves only lines/taps/frames.
  const s2opts = { head: 1010, policy: [], retapOnCycle: true, listingGate: true, closeSkips: new Set([2000]) };
  const s2 = walkRoute(d, { ...s2opts, steer: new Map([['tap:69', 2]]) });
  const s2u = walkRoute(d, { ...s2opts });
  assert.deepEqual(s2.steerHits, { 'tap:69': 2 }, 'the sprite tap fired (H-BC1 re-pin)');
  assert.equal(s2.blocks, 179, 'the close@2000-declined walk covers 179 blocks (was 158 pre-sprites; U1: events @0x1a4376 cleared per Start)');
  assert.deepEqual(s2.blockSet, s2u.blockSet, 'steered and unsteered cover the same ground');
  assert.deepEqual([s2.lines - s2u.lines, s2.taps - s2u.taps, s2.frames - s2u.frames], [2, 2, 7], 'tap order moves only the text/frame counts (round 10: 6 -> 7 — T246/247/248 park timing on the steered map-69 path, same 179 blocks under U1; P6-AO handoff 6)');
  // [P6-C02 U1] under Load case 0 the retap re-entries re-judge every park
  // (events @0x1a4376 cleared per Start): minigame 15 = the 36023/36022
  // pair five times + 177095 three times + 331045 twice (was 4, below).
  // The lockpick loss at 36020 detours through 36023 and rejoins: lose legs
  // re-arm (36023→36025) and carry no routing; the loss is a judged release
  // (minigame 4 = three wins + the loss).
  const s3 = walkRoute(d, { ...s2opts, steer: new Map([[36020, 1]]) });
  assert.equal(s3.steerHits[36020], 1, 'the lose hand fired at the lockpick park');
  assert.equal(s3.blocks, 180, 'the loss costs exactly its 36023 detour block (179 + 1; U1 ground as s2)');
  assert.deepEqual(s3.verdictsEarned, { qte: 3, talent: 0, minigame: 15 }, 'the loss is earned too (model-judged; U1: retap re-entries re-judge each park on cleared events)');
  assert.equal(s3.stop, 'menu-listed-exhausted');
});

test('a small sharded sweep agrees with single-thread walking and funnels every near-policy to the listing exhaustion', async () => {
  const rep = await runSweep({ workers: 2, depth: 2, width: 3, heads: [1010] });
  assert.equal(rep.routes, 9);
  const single = walkRoute(await depsOnce(), { head: 1010, policy: [1, 0], rngSeed: 0x2f6e2b1 + 1010 }); // same per-head seed the worker uses
  const match = rep.results.find((r) => r.policy.join(',') === '1,0');
  assert.deepEqual(match.blockSet, single.blockSet, 'the worker and the main thread walk the SAME bytes the SAME way');
  const sum = summarize(rep.results);
  assert.deepEqual(Object.keys(sum.stopsByClass), ['menu-listed-exhausted [block:331000]'],
    'all nine near-policies win the release, climb the listing, and exhaust it at 331000');
  assert.equal(sum.menuSteps, 99, 'every near-policy takes all 11 episode steps incl. U1 row 111 (9 × 11; events @0x1a4376 cleared per Start)');
  assert.equal(sum.verdictsEarned.minigame, 27, 'every near-policy earns the three lockpick wins (9 × 3)');
  for (const r of rep.results) assert.ok(r.blocks >= 193 && r.blocks <= 194, `near-policy ground is 193/194 blocks (U1: +1049 and the map-21 chain), got ${r.blocks} for [${r.policy.join('')}]`);
  for (const key of Object.keys(sum.stopsByClass)) {
    assert.ok(!/\bnull\b|\bundefined\b/.test(key), `stop class is named: ${key}`);
  }
});

test('NAMED STOPS: every stop class is explicit in the grammar — never a catch-all', async () => {
  const d = await depsOnce();
  // Every stop class walkRoute can emit, each with its producer named:
  // entry/cycle/menu/hub/field/drain/choice/cross/frame (the walker), verdict
  // parks (the models), talent motion holds (H-BB3), the hub-after-lock
  // backstop (H-BB1), endings, and the classifyRefusal taxonomy.
  // Round 10: qte-unjudged:tabRush-partial is RETIRED (chains drive now);
  // qte-unjudged:tabRush-node:N names a chain whose nodes did not all
  // pre-add (backstop — unobserved: every shipped chain pre-adds).
  const GRAMMAR = /^(?:entry-refused|cycle|cycle-menu-exhausted|menu-listed-exhausted|menu-row-oob|menu-type1-refused|menu-arm-refused|menu-field-refused|menu-fire-refused|menu-hub-refused|menu-hub-fire-refused|hub-refused|hub-after-lock:-?\d+|field-refused:[A-Za-z0-9:_-]+|drained-no-field|choice-no-rows|cross-budget|frame-cap|refused|qte-no-model|talent-no-model|talent-fresh-hold|talent-stale-hold|minigame-no-model|qte-unjudged:(?:timing|rush|release|tabRush-node:\d+)|minigame-unjudged:[a-zA-Z]+|minigame-refused:(?:lockpick|dialLock)|verdict-inert|ending:\d+|verdict:[a-z]+|opcode:\d+|query:[a-zA-Z]+|vm:[a-z-]+)$/;
  const seen = [];
  seen.push(walkRoute(d, { head: 1010 })); // the anchor: menu-listed-exhausted
  seen.push(walkRoute(d, { head: 1010, policy: [], retapOnCycle: true, listingGate: true, closeSkips: new Set([2000]) })); // the close-declined walk: menu-listed-exhausted
  seen.push(walkRoute(d, { head: 1062, startRow: 136, singleRow: true, listingGate: false, retapOnCycle: true })); // row 136: talent-fresh-hold at the 98-belt entry
  seen.push(walkRoute(d, { head: 1010, startRow: 0, singleRow: true, listingGate: false, retapOnCycle: true })); // row 0: cycle (row-terminal, no menu digit)
  seen.push(walkRoute(d, { head: 1097, startRow: 249, singleRow: true, listingGate: false, retapOnCycle: true })); // row 249: both tabRush chains driven, then cycle (row-terminal)
  for (const s of ROP6_ROUTE.filter((r) => r.kind !== 'newgame')) seen.push(walkRoute(d, { head: s.head })); // ending:* ×14
  for (const r of seen) {
    assert.match(r.stop, GRAMMAR, `stop class is explicit: ${r.stop} (head ${r.head})`);
    if (r.detail != null && /^(qte-unjudged|minigame-|verdict-inert|talent-(fresh|stale)-hold|cycle$|cross-budget|choice-no-rows)/.test(r.stop)) {
      assert.match(String(r.detail), /^block:-?\d+$/, `detail names its block: ${r.stop} ${r.detail}`);
    }
  }
  const classes = new Set(seen.map((r) => r.stop));
  assert.ok(classes.has('menu-listed-exhausted') && classes.has('talent-fresh-hold') && classes.has('cycle'), `observed: ${[...classes].sort().join(', ')}`);
});

test('TABRUSH: row 249 drives both chains node by node to observed releases, then cycles row-terminally', async () => {
  const d = await depsOnce();
  // The corpus "24" is the 7-chain TOTAL (counts 2+5+2+5+4+2+4 over chunks
  // 203/206/221/231/302/332/332); row 249 parks at the 361007 chain (op139
  // count 2, win 17) executed op3-invisibly behind loop.block 361016, then
  // at the 361009 chain (count 4, win 19). The op139+Nxop140 group executes
  // as a unit — all N nodes are added when the seam surfaces — so N presses
  // release each chain; credit counts the observed releases only.
  const r = walkRoute(d, { head: 1097, startRow: 249, singleRow: true, listingGate: false, retapOnCycle: true });
  assert.equal(r.stop, 'cycle');
  assert.equal(r.detail, 'block:364000');
  assert.equal(r.blocks, 32, 'was 5 behind the tabRush-partial stop');
  assert.deepEqual(r.verdictsEarned, { qte: 10, talent: 0, minigame: 0 }, 'both chains + slides + release + timing, all model-judged');
  assert.ok(!/tabRush/.test(r.stop), 'no tabRush stop class survives on this row');
});

test('TABRUSH (P6-QT): digit 0 plays each node at its ring inside its window and WINS both chains; digit 1 never touches a ring, every ring times out, and the chain LOSES at its end', async () => {
  const d = await depsOnce();
  const row = { head: 1097, startRow: 249, singleRow: true, listingGate: false, retapOnCycle: true };
  // THEATER rule (QT1-tabrush.md): a ring takes a touch only while CURRENT, inside 75 design px of its
  // x%,y% centre; an idle ring times out (budget frames) and the chain verdicts only once every ring is
  // gone (success >= N ? WIN : LOSE). The walker's verdict hands supply INPUTS only — the model judges.
  const win = walkRoute(d, row);
  assert.ok(win.verdictTrail.includes('verdict:qte:361017'), `chain 361007 WIN script (op139 win operand 17) fired: ${win.verdictTrail.join(' ')}`);
  assert.ok(win.verdictTrail.includes('verdict:qte:361019'), 'chain 361009 WIN script (operand 19) fired');
  assert.ok(!win.verdictTrail.includes('verdict:qte:361004'), 'and no chain lost on the greedy drive');
  // the LOSE leg: steer the QTE digit at the first chain's park (block 361016 is the last crossed block behind it)
  const lose = walkRoute(d, { ...row, steer: new Map([[361016, 1]]) });
  assert.deepEqual(lose.steerHits, { 361016: 1 }, 'the steer fired at the chain park');
  assert.ok(lose.verdictTrail.includes('verdict:qte:361004'), `chain 361007 LOSE script (op139 lose operand 4) fired: ${lose.verdictTrail.join(' ')}`);
  assert.ok(!lose.verdictTrail.includes('verdict:qte:361017'), 'the losing chain never ran its WIN branch');
  assert.equal(lose.stop, 'cycle', 'the lose branch rejoins and the row still ends row-terminally');
  assert.equal(lose.verdictsEarned.qte, win.verdictsEarned.qte - 3, 'the lose branch skips the win path’s three further quick-times (credit counts observed releases only)');
});

test('T-BAND: the six re-keyed verdict rows release win and cancel through the real loop', async () => {
  const d = await depsOnce();
  // AW §9.7, pinned through the walker's tick drives (win = the model's own
  // key + ENTER + outro ticks; cancel = the cancel leg + 11-tick outro):
  // morse "1358"/"4157"/"4157", type2 "82871061101", dial (6,33,35),
  // passDecode "481". Every leg below is an OBSERVED release (verdict scp
  // in the cross tail), never a model receipt.
  const legs = [
    [2351, 'keypad', 351, 352],
    [236016, 'keypad', 351, 352],
    [261016, 'keypad', 17, 18],
    [359026, 'keypad', 27, 28],
    [222075, 'dialLock', 76, 77],
    [239403, 'passDecode', 27, 28],
  ];
  for (const [head, game, win, lose] of legs) {
    const w = walkRoute(d, { head });
    assert.deepEqual(w.verdictsEarned, { qte: 0, talent: 0, minigame: 1 }, `head ${head} (${game}) wins by release`);
    assert.ok(w.pathTail.some((e) => e === `verdict:minigame:${win}`), `head ${head} win fires ${win}, got ${JSON.stringify(w.pathTail)}`);
    const c = walkRoute(d, { head, steer: new Map([[head, 1]]) });
    assert.deepEqual(c.verdictsEarned, { qte: 0, talent: 0, minigame: 1 }, `head ${head} (${game}) cancel escapes by release`);
    assert.deepEqual(c.steerHits, { [head]: 1 }, `the cancel steer fired at ${head}`);
    assert.ok(c.pathTail.some((e) => e === `verdict:minigame:${lose}`), `head ${head} cancel fires ${lose}, got ${JSON.stringify(c.pathTail)}`);
  }
});

test('POSITIONAL: the H-BB1 fresh-VM-per-row drive agrees main-thread vs sharded — EVIDENCE, never floors', async () => {
  const d = await depsOnce();
  // 94 rows, each from a fresh VM carrying only the GameSwitch store. The
  // test pins NOTHING absolute about the outcomes (no ending set, no counts
  // — positional numbers are EVIDENCE, AR-routes2.md §3): only that both
  // counts walked all 94 rows and agree per row exactly.
  const pos = runPositional(d, {});
  assert.equal(pos.rows, 94, 'all 94 type-0 rows walked');
  assert.equal(pos.rowOutcomes.length, 94);
  assert.equal(pos.jobs.length, 94);
  const c2 = await runPositionalSharded(pos, { workers: 4 });
  assert.equal(c2.rows, 94);
  assert.equal(c2.rowOutcomes.length, 94);
  assert.deepEqual(c2.endings.map((e) => e.id), pos.endings.map((e) => e.id), 'ending SET agrees sharded (agreement, not a floor)');
  for (let i = 0; i < pos.rowOutcomes.length; i += 1) {
    assert.equal(c2.rowOutcomes[i].stop, pos.rowOutcomes[i].stop, `row ${pos.rowOutcomes[i].goalIdx} stop agrees sharded`);
    assert.equal(c2.rowOutcomes[i].blocks, pos.rowOutcomes[i].blocks, `row ${pos.rowOutcomes[i].goalIdx} blocks agree sharded`);
    assert.deepEqual(c2.rowOutcomes[i].blockSet, pos.rowOutcomes[i].blockSet, `row ${pos.rowOutcomes[i].goalIdx} blockSet agrees sharded`);
    assert.deepEqual(c2.rowOutcomes[i].verdictsEarned, pos.rowOutcomes[i].verdictsEarned, `row ${pos.rowOutcomes[i].goalIdx} verdicts agree sharded`);
  }
});
