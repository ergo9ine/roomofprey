// Consolidated unit suite (split p4 of 4): tests/unit/rop6/rop6-solve-p4.test.js
// Split verbatim from tests/unit/rop6/rop6-solve.test.js (CI-01); see that partition list in the git history.
import { makeRoot } from '../../../scripts/lib/rop6-solve/search.mjs';
import { ScriptIndex } from '../../../scripts/lib/rop6-solve/script-index.mjs';
import { Sim } from '../../../scripts/lib/rop6-solve/sim.mjs';
import { carryStore, encodeStore, forwardGoal, guardAtoms, nameWall, passChecksFrom, provenanceNeeds, rowStartOnStore } from '../../../scripts/lib/rop6-solve/story.mjs';
import { censusFacts, executePlan, extractStoryFacts, getSolveEnv, loadStoryFacts, planSegment, solveMap, startFromRow, startFromRowOnStore, STORY_FACTS_FIXTURE } from '../../../scripts/rop6-solve.mjs';
import { rop6InvenCheckPass } from '../../../src/packs/rop6/ui/inventory-screen.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const SEG12EP1 = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop6-solve', 'segment-serial12-ep1.json'), 'utf8'));
const env = await getSolveEnv();

const PLAYER_KINDS = new Set(['tap', 'pan', 'use', 'merge', 'advance', 'choice', 'minigame', 'qte', 'menu', 'disarm', 'talent', 'talent-swipe', 'talent-skip', 'pass']);
const STORY_FACTS = loadStoryFacts(env);
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

test('story facts: the pinned census extract matches MC1; New Game is serial 0 = row 111 (map 21); spine, exits, kit and walls read from the bytes', () => {
  const facts = STORY_FACTS;
  const censusPath = path.join(ROOT, '.analysis', 'rop6', 'audit', 'MC1-map-census.json');
  if (fs.existsSync(censusPath)) {
    const census = JSON.parse(fs.readFileSync(censusPath, 'utf8'));
    assert.deepEqual(censusFacts(env, census), JSON.parse(fs.readFileSync(STORY_FACTS_FIXTURE, 'utf8')), 'story-facts.json = the census extract, op208 read from the bytes (regen-facts.mjs --check)');
    // the census itself still records op208's pass char as a flag (handed to the MC1 census owner): read verbatim,
    // map 25's exit would want "bit 1"
    assert.deepEqual(extractStoryFacts(census).exits['25'][0].how, [['b1', 'i30']], 'the census reading (MC1): op208 char 1 as a flag');
  }
  // verify:SV2 MF3: op208's s16@+10 is CheckPassChar's argument — a `p<char>` atom, never `b<char>`; op207's words are flags
  assert.deepEqual(facts.x.exits['25'], [{ block: 25004, target: 26, talk: false, how: [['p1', 'i30']] }], 'map 25: item 30 passed to char 1');
  assert.ok(!facts.subgoalsFor(25).includes('b1'), 'no bogus bit-1 subgoal for map 25');
  const pc = passChecksFrom(new ScriptIndex(env.chunks));
  assert.deepEqual(guardAtoms([{ at: 25028, when: { cursor: 30, andFlags: [1], positive: true, cmp: '==', b: 1 } }], pc), ['p1', 'i30']);
  assert.deepEqual(guardAtoms([{ at: 55100, when: { cursor: 54, andFlags: [573], positive: true, cmp: '==', b: 1 } }], pc), ['b573', 'i54'], '55100 is an op207: its word is a real flag');
  assert.ok(facts.passCharAdds.get(1).has(25002) && facts.passCharAdds.get(17).has(25002), 'the map-25 hub adds chars 1 and 17 (op194 mode 1)');
  // a talent wall is named by the band of the BLOCK it stopped at, not of the map shown (serial 70: map 243 shows
  // while 267014 runs the op142 267351 belt)
  const w243 = nameWall(facts, { stuck: { walls: [{ why: 'refused:talent-fresh-hold', map: 243, block: 267014, path: [{ k: 'tap', uid: 1 }] }] } });
  assert.deepEqual(w243.talent, { band: 267, op142: 267351 });
  // a PASS the store cannot make is a wall only when no other player route shows: SV2 named map 198 a PASS wall while
  // its exit was the HUD Talk close (198013); an exit behind an armed Talk / Back script is a route, not a wall
  const needs198 = (viaHud) => ({ stuck: { reason: 'exhausted', map: 198, block: 198000, needs: { band: 198000, exits: [], viaHud, pass: { count: 0, chars: [-1, -1] }, viaPass: [{ item: 117, block: 198013, exits: ['198013:73>231'], held: true, producible: true, needChars: [], charStored: false }] } } });
  assert.equal(nameWall(facts, needs198([{ kind: 'talk', script: 13, block: 198013, exits: ['198013:73>231'] }])), null);
  assert.equal(nameWall(facts, needs198([])).why, 'pass-closed:no-pass-char');
  assert.deepEqual(facts.rowOfSerial(0), { serial: 0, row: 111, block: 1049, epi: 0, map: 21 }, 'New Game: the row a fresh save lists (MC1 6.2; PP B2 plays 21000)');
  assert.deepEqual(facts.rowOfSerial(1), { serial: 1, row: 0, block: 1010, epi: 0, map: 1 });
  assert.equal(facts.x.ladder.length, 94);
  assert.deepEqual(facts.x.spine[0], [8, -1], 'the census spine starts at map 8 (MC1 6.3)');
  assert.deepEqual([...facts.spineAt(8, -1).prefer], [131, 21, 153], 'from map 8 the spine plays 131 (the 8035 excursion), 21, 153');
  assert.equal(facts.spineAt(16, -1).pos, -1, 'before the story reaches the spine, an early map is never steered by it');
  // map 23: one exit, 23016 -> 24, behind the Talk button and bits 126+129+131 (+ item 31 / bit 122 / item 33)
  assert.deepEqual(facts.x.exits['23'].map((e) => [e.block, e.target, e.talk]), [[23016, 24, true]]);
  for (const a of ['talk', 'b126', 'b129', 'b131']) assert.ok(facts.subgoalsFor(23).includes(a), `map 23 subgoal ${a}`);
  // the kit the census names: item 2 (map 4) is tested in band 5, item 5 (map 6) in bands 7 and 8
  assert.deepEqual(facts.x.items[2], { grant: [4], need: [4, 5], removed: [5] });
  assert.deepEqual(facts.x.items[5], { grant: [6], need: [6, 7, 8], removed: [8] });
  // the walls the bytes name: the nine op142 talent sessions (AR-routes2) and the op194 pass-character sites
  assert.deepEqual([...facts.talentBlocks.values()].sort((a, b) => a - b), [8351, 26351, 68351, 98351, 189351, 218351, 221351, 267351, 312351]);
  assert.deepEqual(facts.passCharSites.get(25), ['25002:1.1.1.1', '25002:1.17.1.1']);
  // guards -> subgoal atoms (positive ==1 flags, cursor / held items, the Talk code); a negative guard is no subgoal
  assert.deepEqual(guardAtoms([{ edge: 'mission-code' }, { when: { positive: true, cmp: '==', b: 1, flag: [126], cursor: 31 } }, { when: { positive: false, cmp: '==', b: 1, flag: [9] } }]), ['talk', 'b126', 'i31']);
  assert.match(forwardGoal({ prefer: new Set([24]), kit: [31] }).describe, /^to 24 holding 31$/);
  // a carried store is always a COPY (each start builds a fresh gameSwitch)
  const st = rowStartOnStore(env, startFromRow(env, 20), carryStore(new Sim(env)));
  assert.notEqual(st.gs(), st.gs());
  assert.equal(st.carried, true);
  assert.match(st.label, /on the carried store of map/);
});

test('story planner: backtracking by provenance names the EARLIER map that grants what a stuck map misses (stuck.needs + the census guards)', () => {
  const facts = STORY_FACTS;
  const stuckOn = (map, missingItems, unproducedBits = []) => ({ map, res: { stuck: { items: [], needs: { missingItems, unproducedBits } } } });
  assert.deepEqual(provenanceNeeds(facts, stuckOn(5, [2]), [4]), { items: [2], bits: [] }, 'map 5 misses item 2: band 4 grants it (4121)');
  assert.deepEqual(provenanceNeeds(facts, stuckOn(5, [2]), []), { items: [], bits: [] }, 'no earlier map of the segment grants it: no backtrack');
  assert.deepEqual(provenanceNeeds(facts, stuckOn(8, [5]), [4, 5, 6, 7]), { items: [5], bits: [] }, 'map 8 misses the hammer: band 6 grants it');
  assert.deepEqual(provenanceNeeds(facts, { map: 8, res: { stuck: { needs: { error: 'x' } } } }, [6]), { items: [], bits: [] }, 'no explanation, no guess');
  // a census guard bit the stuck map's start already HAS is not missing (run D, serial 84: map 358's guard bit 866, set by
  // map 360, was re-requested after the backtrack had set it — the same re-solve twice)
  assert.deepEqual(provenanceNeeds(facts, stuckOn(358, []), [360]), { items: [], bits: [866] });
  assert.deepEqual(provenanceNeeds(facts, stuckOn(358, []), [360], (b) => b === 866), { items: [], bits: [] });
});

test('story planner: a positional segment\'s carried store round-trips through the output file (encodeStore / decodeStore) — the plan replays from the file alone', () => {
  const s = new Sim(env);
  s.setup(startFromRow(env, 0).setup);
  s.settle({});
  assert.equal(s.applyPath([{ k: 'qte', outcome: 'win' }, { k: 'tap', uid: 2 }]).ok, true);
  const store = carryStore(s);
  const file = JSON.parse(JSON.stringify(encodeStore(store)));
  const a = makeRoot(env, rowStartOnStore(env, startFromRow(env, 20), store))();
  const b = makeRoot(env, startFromRowOnStore(env, 20, file))();
  assert.equal(b.key(), a.key(), 'the same state identity from the file as from the live store');
  assert.deepEqual([Array.from(b.gs.events), b.gs.headSeq, Array.from(b.gs.flags68)], [Array.from(a.gs.events), a.gs.headSeq, Array.from(a.gs.flags68)]);
  assert.deepEqual(makeRoot(env, startFromRowOnStore(env, 20, null))().key(), makeRoot(env, startFromRow(env, 20))().key(), 'no store = the plain row start');
});

test('story planner: the library drives only player verbs — no item, bit, verdict or pass-character seeding, no resolve or block-start verb', () => {
  const code = stripComments(fs.readFileSync(path.join(ROOT, 'scripts', 'lib', 'rop6-solve', 'story.mjs'), 'utf8'));
  assert.doesNotMatch(code, /\.loop\.|startBlock|restoreInventory|useSpecificItem|insertItem|setSwitch\w*\(|flags68|headSeq\s*=|resolve(Qte|Minigame|Talent|Net)|talentRetry|minigameInput|qteTouch|invenUse|fieldScreenTap/, 'story.mjs plans; only sim.mjs (through solveMap) touches the facade');
  assert.match(code, /solveMap\(/, 'every map is solved by the same verified solver');
  assert.match(code, /executePlan\(/, 'and every segment plan is executed on one exact session');
});

test('story planner: the census subgoals solve map 23 (bits 126+129+131, then the Talk button and a choice) where plain IW runs out of the same budget; map 25 is left by the DEVICE route — items 27 and 30 passed to slot 0 (char 1) — map 26 by the PLAYED talent belt, then 28/29/30, and the episode-menu abandon past the map-30 cutscene terminus (the FALSE-arm hub entry lists row 120)', async () => {
  const facts = STORY_FACTS;
  const start = startFromRow(env, 26); // serial 12 (map 23) on a fresh store
  const budget = { ms: 1800000, evals: 10000 }; // ladder parity (SV4: map 23 needs 6,127 since H1 splits var-states)
  const seg = await planSegment({ env, facts, startState: start, startCursor: facts.spineCursorOfRow(26, 23), budget, maxMaps: 8 });
  assert.deepEqual(seg.chain.map((c) => [c.map, c.res.toMap, c.attempt, c.res.verified, c.res.joinedVerified]), [[23, 24, 'spine+subgoals', true, true], [24, 25, 'spine', true, true], [25, 26, 'spine+subgoals', true, true], [26, 28, 'spine+subgoals', true, true], [28, 29, 'spine', true, true], [29, 30, 'spine+subgoals', true, true], [30, 32, 'spine+rows', true, true], [32, 33, 'spine', true, true]]);
  const m23 = seg.chain[0].res;
  assert.ok(m23.plan.steps.some((s) => s.a === 'menu' && s.mode === 2) && m23.plan.steps.some((s) => s.a === 'choice'), 'the exit rides the Talk button and a choice');
  const ex = executePlan(env, start, seg.plan);
  assert.equal(ex.ok, true, JSON.stringify(ex.failures.slice(0, 2)));
  assert.equal(ex.sim.fieldNo(), 33, 'the joined plan executes on ONE session from the row-26 start past map 30 to map 33');
  // [P6-C02 U1] the conjunction is read at map-24 entry (the next segment's start, the
  // makeRoot probe story.mjs itself uses): past map 30 the joined plan abandons epi 0
  // through the FALSE-arm epi-1 hub entry = StartGame(new=1) -> Load case 0 @0x1c8ed4 ->
  // InitDData, whose InitSaveDGameData memsets the live event bits (@0x1a4376) — so at
  // map 33 the device-true live read is cleared, not carried.
  assert.deepEqual([126, 129, 131].map((b) => makeRoot(env, seg.chain[1].start)().gs.getSwitchEvent(b)), [1, 1, 1], 'the conjunction the census names was met by taps (at map-24 entry)');
  assert.deepEqual([126, 129, 131].map((b) => ex.sim.gs.getSwitchEvent(b)), [0, 0, 0], 'then the epi-1 hub Load case 0 cleared the live bits (U1: InitDData events @0x1a4376)');
  const plain = await solveMap({ env, startState: start, budget });
  assert.deepEqual([plain.solved, plain.stuck.reason], [false, 'evals'], 'without the subgoals the same budget finds no exit');
  // map 25 (verify:SV2 MF2/MF4, on master): the hub 25002 stores pass chars [1, 17] (op194 x2, HT fa9b3aa9); the
  // inventory shows BOTH pass buttons for any selected item; 25025 and 25028 test pass CHAR 1 (op208 CheckPassChar
  // @0x198b50 — no event bit), held by slot 0. A FRESH store reaches map 26: nothing the story set earlier is needed.
  const m25 = seg.chain[2].res;
  assert.deepEqual(m25.macro, [
    { k: 'use', item: 22 }, { k: 'use', item: 25 }, { k: 'merge', x: 22, y: 23 }, { k: 'choice', row: 0 }, { k: 'pass', item: 27, char: 0 },
    { k: 'merge', x: 25, y: 26 }, { k: 'choice', row: 1 }, { k: 'merge', x: 27, y: 24 }, { k: 'choice', row: 0 }, { k: 'merge', x: 28, y: 29 },
    { k: 'choice', row: 0 }, { k: 'pass', item: 30, char: 0 },
  ], 'the HT route (tests/rop6-play.test.js [p6-HT] row 27): USE 22/25, the result-less merges + deduction rows, PASS 27 and PASS 30 to slot 0');
  assert.deepEqual(m25.plan.steps.filter((s) => s.a === 'pass').map((s) => [s.item, s.char]), [[27, 0], [30, 0]], 'DSL pass steps: slot 0');
  const cross = ex.sim.loop.crossState().path;
  for (const re of [/^inven-pass:\d+:25025$/, /^inven-pass:\d+:25028$/, /^map-first:26000$/]) assert.ok(cross.some((p) => re.test(p)), `${re} on the joined route`);
  // the char is TESTED: item 30 passed to slot 1 (char 17) takes 25028's lose leg and the map stays 25
  const wrong = makeRoot(env, seg.chain[2].start)();
  wrong.applyPath(m25.macro.map((a) => (a.k === 'pass' && a.item === 30 ? { ...a, char: 1 } : a)));
  assert.equal(wrong.fieldNo(), 25, 'PASS 30 to char 17 is not a device route');
  // SV2's offer rule (CheckNShowPassTxt, the pass TEXT) named only the char-17 slot for item 30 — the refuted gate
  assert.equal(rop6InvenCheckPass(env.tables, 30, 2, [1, 17]), 1, 'SET_11[30]+0x16 = 17: the text rule picks slot 1, the exit is slot 0');
  // map 26 (SV4): the belt PLAYS — the Talk-button close, seven searched LIEs and two STOP swipes win the
  // interrogation (TL1 S4b's key shape, derived by the search), then a choice leaves for 28
  const m26 = seg.chain[3].res;
  assert.deepEqual(m26.macro, [
    { k: 'menu', mode: 2 }, { k: 'talent', answer: 1 }, { k: 'talent', answer: 1 }, { k: 'talent', answer: 1 },
    { k: 'talent-swipe' }, { k: 'talent', answer: 1 }, { k: 'talent', answer: 1 }, { k: 'talent', answer: 1 },
    { k: 'talent-swipe' }, { k: 'talent', answer: 1 }, { k: 'choice', row: 1 },
  ]);
  assert.deepEqual(m26.plan.end, { map: 28, block: 28004 });
  assert.equal(m26.verified, true);
  // map 30 is a CUTSCENE map, not a wall (J3: the terminus the solver used to stop at) — the gate 30000
  // (op203 bit-0 test + op10 compare) auto-tours the 138/153 backdrops (30 > 138 @30003 > 30 @30004 > 153
  // @30005 > 30 @30006, no decision anywhere on the tour) and ends quiet with no field objects and no exits.
  // No epi-0 play ever lists a row onward (goal 120 is set only by band-32 blocks 32002:220/32008:223), so the
  // only way forward is the episode menu (a story boundary): the FALSE-arm epi-1 hub entry abandons the map,
  // its prologue (31 -> 31002 ChangeMap(32) -> 32002 op220) lists row 120, and map 32 opens on the spine
  const m30 = seg.chain[6].res;
  assert.deepEqual(m30.macro, [{ k: 'episode', epi: 1 }], 'the terminus is left by the epi-1 hub entry (StartGame(epi,-1) -> hub 31 -> prologue)');
  assert.deepEqual(m30.plan.end, { map: 32, block: 32000 });
  assert.equal(m30.verified, true);
  assert.ok(m30.plan.steps.some((s) => s.a === 'menu' && s.episode === 1), 'DSL v1.1 {a:menu, episode:1}');
  for (const re of [/^map-first-band:31000$/, /^map-first:32000$/]) assert.ok(cross.some((p) => re.test(p)), `${re} on the joined route (the hub prologue tour)`);
  const m32 = seg.chain[7].res;
  assert.deepEqual([m32.map, m32.toMap, seg.chain[7].attempt], [32, 33, 'spine']);
  assert.equal(seg.stopped, 'maxMaps');
  assert.equal(seg.wall, null);
});

test('story planner: FROZEN serial-12 epi-1 plan (row 26 -> map 33) replays end to end on one session — no search, the reference executor asserts every expect', () => {
  assert.deepEqual(SEG12EP1.maps.map((m) => [m.map, m.toMap, m.attempt, m.verified, m.joinedVerified]),
    [[23, 24, 'spine+subgoals', true, true], [24, 25, 'spine', true, true], [25, 26, 'spine+subgoals', true, true], [26, 28, 'spine+subgoals', true, true], [28, 29, 'spine', true, true], [29, 30, 'spine+subgoals', true, true], [30, 32, 'spine+rows', true, true], [32, 33, 'spine', true, true]]);
  assert.deepEqual(SEG12EP1.plan.end, { map: 33, block: 33000 });
  assert.deepEqual(SEG12EP1.plan.start, { episodeRow: 26, setup: [{ startEpisode: { epiNum: 0, goalIdx: 26 } }, { loadField: 0 }, { mapFirst: true }] });
  const m30 = SEG12EP1.maps[6];
  assert.deepEqual(m30.macro, [{ k: 'episode', epi: 1 }], 'the frozen terminus crossing is the FALSE-arm hub entry');
  const ex = executePlan(env, startFromRow(env, SEG12EP1.startRow), SEG12EP1.plan);
  assert.equal(ex.ok, true, JSON.stringify(ex.failures.slice(0, 2)));
  assert.equal(ex.sim.fieldNo(), 33, 'the frozen plan executes from the row-26 start to map 33');
  const cross = ex.sim.loop.crossState().path;
  for (const re of [/^map-first-band:31000$/, /^map-first:32000$/, /^inven-pass:\d+:25025$/, /^map-first:26000$/]) assert.ok(cross.some((p) => re.test(p)), `${re} on the replayed route`);
  for (const s of SEG12EP1.plan.steps) assert.ok(PLAYER_KINDS.has(s.a), `player step kind ${s.a}`);
});
