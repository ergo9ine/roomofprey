// Consolidated unit suite (split p1 of 4): tests/unit/rop6/rop6-solve-p1.test.js
// Split verbatim from tests/unit/rop6/rop6-solve.test.js (CI-01); see that partition list in the git history.
import { genCandidates, RecipeBook } from '../../../scripts/lib/rop6-solve/candidates.mjs';
import { planTap } from '../../../scripts/lib/rop6-solve/env.mjs';
import { explainStuck } from '../../../scripts/lib/rop6-solve/explain.mjs';
import { playMinigameWin, rubScratch, scratchDabs, scratchStroke } from '../../../scripts/lib/rop6-solve/hands.mjs';
import { ScriptIndex } from '../../../scripts/lib/rop6-solve/script-index.mjs';
import { freshStartSim, makeRoot } from '../../../scripts/lib/rop6-solve/search.mjs';
import { Sim } from '../../../scripts/lib/rop6-solve/sim.mjs';
import { buildPlan, compactSteps, DSL_VERSION, executePlan, getSolveEnv, mapsOfBand, solveMap, startFromBlock, startFromMap, startFromRow } from '../../../scripts/rop6-solve.mjs';
import { roP6MinigameSpec } from '../../../src/packs/rop6/core/minigames/minigame.js';
import { roP6QteSpec } from '../../../src/packs/rop6/core/minigames/qte.js';
import { createRoP6SlmResolver, ROP6_SLM_DIR } from '../../../src/packs/rop6/render/field.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const TRUTH = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop6-solve', 'truth.json'), 'utf8'));
const KINDS_V1 = new Set(['tap', 'pan', 'use', 'merge', 'advance', 'choice', 'minigame', 'qte', 'wait', 'menu']);
const KINDS_V11 = new Set(['disarm', 'talent', 'talent-swipe', 'talent-skip', 'pass']); // pass: the inventory PASS to a shown slot (SV2; SV3: every slot < CheckCntExistPassChar(), + uid = the pass-armed tap)
const env = await getSolveEnv();

/** The exact hand-walk replay: a fresh root (prelude replayed), the macro path, no search. */
function replayMacro(start, macro) {
  const sim = makeRoot(env, start, { exact: true })();
  const r = sim.applyPath(macro);
  assert.equal(r.ok, true, `macro replays (${r.why ?? ''})`);
  return sim;
}
const bitsOf = (sim, ids) => ids.map((b) => sim.gs.getSwitchEvent(b));
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

test('solve: start states come from the shipped tables (ladder row, map hub, block band), never invented', () => {
  const row1 = startFromRow(env, 1);
  assert.deepEqual(row1.setup, [{ startEpisode: { epiNum: 0, goalIdx: 1 } }, { loadField: 0 }, { mapFirst: true }], 'row 1 = StartGame(1,1,epi 0,row 1): map 0 then RunMapFirstScript');
  assert.throws(() => startFromRow(env, 6), /type-1/, 'row 6 is a small-goal row (type 1): refused, only the 94 type-0 rows fire a block');
  assert.throws(() => startFromRow(env, 9999), /outside SET_16/);
  assert.deepEqual(startFromMap(env, 4).setup, [{ loadField: 4 }, { mapFirst: true }]);
  assert.deepEqual(mapsOfBand(env, 4000), [4], 'only record 4 arms band 4000');
  assert.deepEqual(startFromBlock(env, 4000).setup, [{ loadField: 4 }, { startBlock: 4000 }]);
  assert.equal(env.recordBand(312), null, 'logical map 312 ships no record (N-field §1)');
  // SV3: records come from master's ONE resolver (track ID: createRoP6SlmResolver over the shipped 0.bin)
  const own = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(env.assets6, ROP6_SLM_DIR, '0.bin'))));
  for (const id of [-1, 0, 311, 312, 313, 400, 542, 543]) assert.equal(env.slmBytes(id) === null, !!own.fileOf(id).refusal, `map ${id}: a record iff the resolver names one`);
  assert.equal(own.fileOf(313).index, 312, 'map 313 is child 312 (ids[i] = i + 1 from index 312)');
  for (const id of [313, 400, 542]) assert.notEqual(env.recordBand(id), null, `map ${id}: its own record (the uid @+0x0e gate passes)`);
});

test('solve: tappability is the production hit test — map 7 needs a pan for the door, and the pan sign/clamp match fieldPan', () => {
  const info = env.fieldInfo(7);
  assert.equal(info.maxCamX, 256, 'map 7 is 1536 wide on the 1280 window (MoveField clamp @0x2017e8-00)');
  assert.equal(planTap(info, 18, { x: 0, y: 0 }), null, 'uid18 (sprite set 127, cut 0 area-less until op122/124) is untappable at initial cut 0');
  assert.equal(info.tap.get(18)?.points.length ?? 0, 0, 'uid18 carries zero static tap points');
  assert.ok(!env.fieldInfo(8).tap.has(3), 'permanently area-less sprite 8:3 is absent from fieldInfo.tap');
  const door = planTap(info, 15, { x: 0, y: 0 });
  assert.ok(door && door.pan && door.pan.dx > 0 && door.pan.dy === 0, 'the door (x 1387..1530) is off-screen at cam 0: the plan pans right');
  const sim = new Sim(env);
  sim.setup([{ loadField: 7 }]);
  const moved = sim.loop.fieldPan(door.pan.dx, door.pan.dy);
  assert.deepEqual(moved.cam, door.cam, 'fieldPan lands exactly the camera the plan computed');
  const t = sim.loop.fieldScreenTap(door.at.x, door.at.y);
  assert.equal(t.objectId, 15, 'the planned screen point resolves the door through the real hit test');
  assert.equal(t.fired, 7150, 'and fires its dispatch (AO round 13: cam 256 door = 7150)');
  const shell = planTap(info, 19, { x: 0, y: 0 });
  assert.ok(shell.pan, 'the cutter shell sprite is off-screen at cam 0 too');
  const window6 = planTap(info, 6, { x: 0, y: 0 });
  assert.equal(window6.pan, null, 'the window trigger is visible at cam 0: no pan');
});

test('solve: a runtime-retargeted uid is plannable live — map 6 uid14 (record-silent, 6054 op122 area) takes the plain 6050 tap', () => {
  // [p6-INT6] fa MF4: 6054 retargets uid5 area-less and uid14 to data 2 with an area; the record scan
  // never lists uid14 (no record points), so tapPlan falls back to the LIVE view + LIVE hit test —
  // the exact leg fieldScreenTap resolves (boot.js roP6FieldTapResolve with liveOf). Without the
  // live leg the sim replays the browser's stale-uid5 failure (tap:5:hit-9, field-tap:9:6090).
  const sim = makeRoot(env, startFromMap(env, 6), { exact: true })();
  for (const a of [{ k: 'tap', uid: 2 }, { k: 'tap', uid: 5 }, { k: 'tap', uid: 7 }, { k: 'use', item: 4, uid: 5 }]) {
    const r = sim.act(a);
    assert.equal(r.ok, true, `${JSON.stringify(a)} plays (${r.why ?? r.end})`);
  }
  assert.equal(env.fieldInfo(6).tap.get(14)?.points.length ?? 0, 0, 'uid14 has no record points');
  const live14 = sim.loop.fieldLiveObject(sim.loop.fieldView().objects.find((o) => o.uid === 14));
  assert.deepEqual([live14.visible, live14.motion], [true, 2], '6054 shows uid14 at data 2 (live)');
  const p14 = sim.tapPlan(14);
  assert.ok(p14 && Number.isFinite(p14.at.x), 'the live fallback plans uid14');
  const r = sim.act({ k: 'tap', uid: 14 });
  assert.equal(r.ok, true, `the plain tap lands through the real live hit test (${r.why ?? r.end})`);
  assert.deepEqual(sim.slots(), [5], 'item 5 granted (field-tap:14:6050)');
});

test('solve: a runtime-MOVED uid is plannable live — map 70 uid8 (record-stale after a dial press) takes the live point and the else leg grants item 95', () => {
  // [K-REG] fa MF4: the tap3 press (70031 op122s) retargets uid8's areas, so
  // the record point (world x≈1339) misses the live hit test while uid8 stays
  // tappable at its live area — tapPlan verifies the static plan through the
  // live leg and falls back to the live scan (without it: tap:8:rop6-field-tap-miss
  // and the H1 map-70 solve exhausts). tap3 also rewrites g20 2 -> 0 (70031
  // op22), so the live-planned tap8 runs 70081's ELSE#10 leg and inserts 95.
  const sim = makeRoot(env, startFromMap(env, 70), { exact: true })();
  const r3 = sim.act({ k: 'tap', uid: 3 });
  assert.equal(r3.ok, true, `tap3 plays (${r3.why ?? r3.end})`);
  assert.equal(sim.loop.readVar('global', 20), 0, 'tap3 (70031 op22) rewrites g20 2 -> 0');
  const p8 = sim.tapPlan(8);
  assert.ok(p8 && Number.isFinite(p8.at.x), 'the live fallback plans uid8 after its areas moved');
  assert.deepEqual([p8.at.x, p8.at.y], [504, 224], 'the live point (world 504,224 at cam 0 after 70011 op80(4,10,0)), not the stale record point');
  const r8 = sim.act({ k: 'tap', uid: 8 });
  assert.equal(r8.ok, true, `the live-planned tap lands (${r8.why ?? r8.end})`);
  assert.deepEqual(sim.slots(), [95], '70081 ELSE#10 (g20=0) inserts item 95');
});

const MINIGAMES = [
  // kind, entry block, key material the model exposes, MG1's win script (MG1-minigame-touch.md §3)
  ['roll', 8021, [3, 1, 9, 5], 23],
  ['keypad', 9400, '1189', 25],
  ['type2', 359026, '82871061101', 27],
  ['morse', 2351, '1358', 351],
  ['passDecode', 357037, '962', 35],
  ['dial', 222075, [6, 33, 35], 76],
  ['lockpick', 36025, null, 22],
  ['scratch', 178301, { rub: 'serpentine', strokes: 15, dabs: 540 }, 302], // 15 strokes x 36 native dabs; tile-avg 82.6 % crosses 80 ([p6-C24], see below)
];

for (const [kind, block, input, scp] of MINIGAMES) {
  test(`solve hands: minigame ${kind} (block ${block}) is won by the player's input -> script ${scp}, never a resolve verb`, () => {
    const s = new Sim(env);
    s.setup([{ startBlock: block }]);
    const root = s.settle({});
    assert.equal(root.end, 'minigame', `block ${block} parks on its minigame after the texts`);
    const before = s.loop.crossState().path.length;
    // the park holds until a hand earns it (400 idle frames win nothing)
    for (let i = 0; i < 400; i += 1) s.tickOnce();
    assert.notEqual(s.loop.verdictState().minigame, null, 'no input, no verdict (trap 4)');
    const r = s.act({ k: 'minigame', outcome: 'win' });
    assert.equal(r.ok, true, r.why);
    const step = s.steps.filter((x) => x.a === 'minigame').at(-1);
    assert.equal(step.kind, kind, 'DSL kind');
    assert.deepEqual(step.input, input, 'the key material the model compares against');
    assert.equal(s.loop.crossState().path.at(-1), `verdict:minigame:${scp}`, 'the MODEL judged the input and its win script fired');
    assert.equal(s.loop.crossState().path.length, before + 1);
  });
}

const QTES = [
  // kind, entry block, win script fired (band-relative at defOffset 0), lose script (the idle TIMEOUT verdict:
  // tab family QT1 §3; rush/release/slide THEATER timers QX1 §3, lose scripts read off the idle runs below —
  // 4037->38, 5131->14, 5134->122; timing has NO timeout so its lose stays null)
  ['tab', 2103, 7, 8],
  ['release', 4037, 39, 38],
  ['rush', 5131, 13, 14],
  ['timing', 5133, 19, null],
  ['slide', 5134, 121, 122],
  ['tabrush', 361007, 17, 4],
];
for (const [kind, block, scp, lose] of QTES) {
  test(`solve hands: quick-time ${kind} (block ${block}) is won by the gesture -> script ${scp}`, () => {
    const s = new Sim(env);
    s.setup([{ startBlock: block }]);
    const root = s.settle({});
    assert.equal(root.end, 'qte');
    if (kind === 'timing') {
      // the timing element has no time limit (budget +8 = 0, @0x1fc1c8): idleness never judges it
      for (let i = 0; i < 300; i += 1) s.tickOnce();
      assert.notEqual(s.loop.verdictState().qte, null, 'no gesture, no verdict');
    } else {
      // [p6-INT5] QX: every other kind times out (tab/tabRush QT1 §3; rush/release/slide THEATER timers,
      // QX1 §3) — idle 300 ticks, the LOSE script fires, then a fresh park for the win leg below.
      // (Pre-QX only the tab family timed out; the "no gesture, no verdict" premise for the timer kinds
      // died with the replay model.)
      for (let i = 0; i < 300; i += 1) s.tickOnce();
      assert.equal(s.loop.verdictState().qte, null, `the ${kind} timed out by itself`);
      s.tickOnce(); // the verdict-fire chases through the band lane on the next tick
      assert.equal(s.loop.crossState().path.at(-1), `verdict:qte:${lose}`, 'the timeout FAIL fired the LOSE script');
      s.setup([{ startBlock: block }]); // fresh park for the win leg below
      assert.equal(s.settle({}).end, 'qte');
    }
    const r = s.act({ k: 'qte', outcome: 'win' });
    assert.equal(r.ok, true, r.why);
    const step = s.steps.filter((x) => x.a === 'qte').at(-1);
    assert.equal(step.kind, kind);
    assert.equal(s.loop.crossState().path.at(-1), `verdict:qte:${scp}`);
  });
}

test('solve hands: CENSUS — every shipped quick-time / minigame block (122) parks on its verdict and is won by a hand: the model-judged WIN script fires', () => {
  const idx = new ScriptIndex(env.chunks);
  const QTE = new Set([135, 136, 137, 138, 139, 141]);
  const MG = new Set([225, 227, 228, 229, 230, 231, 232, 233]);
  const tally = {};
  let total = 0;
  for (const b of idx.blocks()) {
    const c = b.cmds.find((x) => QTE.has(x.op) || MG.has(x.op));
    if (!c) continue;
    total += 1;
    const isQte = QTE.has(c.op);
    const bytes = b.stream.subarray(c.at + 8, c.at + 8 + c.fwd);
    const spec = isQte ? roP6QteSpec(c.op, bytes, {}) : roP6MinigameSpec(c.op, bytes, {});
    const s = new Sim(env);
    s.setup([{ startBlock: b.id }]);
    const root = s.settle({});
    assert.equal(root.end, isQte ? 'qte' : 'minigame', `block ${b.id} parks on its ${isQte ? 'quick-time' : 'minigame'}`);
    const off = s.loop.defOffsetState().defOffset; // a verdict script fires band-relative (@0x177990)
    const r = s.act({ k: isQte ? 'qte' : 'minigame', outcome: 'win' });
    assert.equal(r.ok, true, `block ${b.id}: ${r.why}`);
    const fired = s.loop.crossState().path.filter((p) => p.startsWith('verdict:')).at(-1);
    assert.equal(Number(fired.split(':')[2]), spec.win + off, `block ${b.id} (${isQte ? spec.kind : spec.game}): the WIN script fired`);
    const k = `${isQte ? 'qte' : 'minigame'}:${isQte ? spec.kind : spec.game}`;
    tally[k] = (tally[k] ?? 0) + 1;
  }
  assert.equal(total, 122, '82 quick-time + 40 minigame blocks ship');
  assert.deepEqual(tally, {
    'minigame:dialLock': 1, 'minigame:keypad': 15, 'minigame:lockpick': 15, 'minigame:passDecode': 5, 'minigame:rollNumber': 3, 'minigame:scratch': 1,
    'qte:release': 16, 'qte:rush': 14, 'qte:slide': 18, 'qte:tab': 4, 'qte:tabRush': 7, 'qte:timing': 23,
  }, 'every kind of the census is covered');
});

test('solve hands: the lose legs fire the LOSE script (a tab ring left alone times out — QT1 section 3, no miss counter ever existed), and a keypad cancel loses — a wrong outcome is never promoted to a win', () => {
  const s = new Sim(env);
  s.setup([{ startBlock: 2103 }]);
  assert.equal(s.settle({}).end, 'qte');
  assert.equal(s.act({ k: 'qte', outcome: 'lose' }).ok, true);
  assert.equal(s.loop.crossState().path.at(-1), 'verdict:qte:8', 'the ring timed out (FAIL), the lose script 2008 fires');
  const k = new Sim(env);
  k.setup([{ startBlock: 9400 }]);
  assert.equal(k.settle({}).end, 'minigame');
  assert.equal(k.act({ k: 'minigame', outcome: 'cancel' }).ok, true);
  assert.equal(k.loop.crossState().path.at(-1), 'verdict:minigame:26', 'cancel = the lose leg (9400: win 25 / lose 26)');
  assert.equal(k.steps.filter((x) => x.a === 'minigame').at(-1).outcome, 'cancel');
});

test('solve hands: SCRATCH is EARNED — serpentine strokes are fed as production area-local press/moves into the native raster ([p6-C24]); 14 strokes (77.6 % tile-avg) hold, 15 (82.6 %) win, no invented area', () => {
  const g = env.scratchGeometry();
  assert.deepEqual(g.area, { x: 362, y: 235, w: 548, h: 300 }, 'form 10 m_pnlScratchArea, anchored from raw unity-zoom coordinates (native Construct/Anchor2)');
  const indexSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'index.js'), 'utf8');
  const minigamesSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'minigames.js'), 'utf8');
  assert.match(minigamesSrc, /deps\.feed\('scratchPress'/, 'production feeds the press leg (area-local)');
  assert.match(minigamesSrc, /deps\.feed\('scratchMove'/, 'production feeds the move leg (area-local)');
  assert.match(minigamesSrc, /feed:\s*\(action,\s*\.\.\.args\)\s*=>\s*c\.rop6MgFeed\(action,\s*\.\.\.args\)/, 'controller feeds rop6MgFeed');
  assert.doesNotMatch(indexSrc, /ROP6_MG_SCRATCH_TOTAL/, 'no area total is handed to the model any more');
  assert.doesNotMatch(minigamesSrc, /ROP6_MG_SCRATCH_TOTAL/, 'no area total is handed to the model any more');
  const park = () => { const s = new Sim(env); s.setup([{ startBlock: 178301 }]); assert.equal(s.settle({}).end, 'minigame'); return s; };
  // the model's own threshold (native raster: tile-average >= 80.0 @T 0x1f98fa): the point-count
  // shortcut is gone — only pixels the rub actually raises count, and overlap earns nothing.
  // The serpentine boundary, measured on the model: 14 strokes = 77.62 % hold, the 15th = 82.60 %.
  const a = park();
  assert.deepEqual(rubScratch(a.loop, g), { strokes: 15, dabs: 540 }, 'the 15th stroke crosses 80 % and the rub stops there');
  assert.equal(a.loop.verdictState().minigame, null);
  a.settle({});
  assert.ok(a.loop.crossState().path.includes('verdict:minigame:302'), 'the WIN script (302) fires');
  // the hand: one serpentine stroke (the touch executor's rub) lays 36 native dabs, all inside the area
  const stroke0 = scratchStroke(g.area, 0);
  assert.ok(stroke0.every((p) => p.x >= g.area.x && p.x < g.area.x + g.area.w && p.y >= g.area.y && p.y < g.area.y + g.area.h), 'a stroke a finger can make inside the rect');
  assert.equal(scratchDabs(g.area, stroke0), 36);
  const b = park();
  assert.deepEqual(rubScratch(b.loop, g, { maxStrokes: 14 }), { strokes: 14, dabs: 504 });
  assert.notEqual(b.loop.verdictState().minigame, null, '14 strokes do not win');
  const c = park();
  assert.deepEqual(rubScratch(c.loop, g), { strokes: 15, dabs: 540 });
  assert.equal(c.loop.verdictState().minigame, null);
  // the reference executor replays EXACTLY the recorded stroke count: a plan claiming 14 strokes is refused, never won
  const d = park();
  d.act({ k: 'minigame', outcome: 'win' });
  const step = d.steps.find((x) => x.a === 'minigame');
  assert.deepEqual(step.input, { rub: 'serpentine', strokes: 15, dabs: 540 });
  const plan = { steps: d.steps };
  assert.equal(executePlan(env, { setup: [{ startBlock: 178301 }] }, plan).ok, true, 'the recorded rub replays and wins');
  const short = { steps: d.steps.map((x) => (x.a === 'minigame' ? { ...x, input: { rub: 'serpentine', strokes: 14 } } : x)) };
  const ex = executePlan(env, { setup: [{ startBlock: 178301 }] }, short);
  assert.equal(ex.ok, false);
  assert.match(ex.failures[0].why, /minigame-inert:scratch/, '14 strokes leave the park live: named, not won');
  // without the production geometry the hand refuses BY NAME (it never invents an area)
  const e = park();
  const r = playMinigameWin(e.loop, {});
  assert.equal(r.ok, false);
  assert.match(r.why, /minigame-scratch-no-geometry/);
  assert.notEqual(e.loop.verdictState().minigame, null);
});

test('solve hands: NO AUTO-WIN — the solver library never names a resolve verb, and a parked verdict survives idle frames', () => {
  const dir = path.join(ROOT, 'scripts', 'lib', 'rop6-solve');
  const files = [...fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => path.join(dir, f)), path.join(ROOT, 'scripts', 'rop6-solve.mjs')];
  for (const f of files) {
    const code = stripComments(fs.readFileSync(f, 'utf8'));
    assert.doesNotMatch(code, /resolveQte|resolveMinigame|resolveTalent|resolveNet|releaseSeamPark|talentRetry|\.verdict\s*=|state\.done\s*=/, `${path.basename(f)} resolves no verdict by itself`);
    // SV2: the scratch area is never invented — no literal dab count / area is handed to the model
    assert.doesNotMatch(code, /\.scratch\(\s*\d|'scratch'\s*,\s*\d/, `${path.basename(f)} hands the scratch model no literal area`);
    // SV2: nothing is seeded — no hand-built item slot or event bit in the planner / solver library
    assert.doesNotMatch(code, /restoreInventory\(\s*\[|setSwitchEvent\(|flags68\s*\.set/, `${path.basename(f)} seeds no item, bit or pass character`);
  }
  const s = new Sim(env);
  s.setup([{ startBlock: 4037 }]);
  assert.equal(s.settle({}).end, 'qte');
  // [p6-INT5] QX: an idle release LOSES by its THEATER timer (the eternal seam is gone) — the harness still
  // wins nothing: the LOSE script fires and the WIN script never does.
  for (let i = 0; i < 1200; i += 1) s.tickOnce();
  const trail = s.loop.crossState().path;
  assert.ok(trail.includes('verdict:qte:38'), 'the idle release timed out into its LOSE script (4037: lose 38)');
  assert.ok(!trail.includes('verdict:qte:39'), '... and never its WIN script (no auto-win)');
});

// The talent decision shape is pinned on REAL op bytes (8351's op142 StartTalent, 8360's op145 SetSelect)
// in a synthetic one-block chunk map, in the SHIPPED order (op142 then op145): the title card opens the form,
// the question opens, the solver presses. (Shipped belts play end to end in the story tests below.)
const synthCmd = (op, fwd, args) => {
  const h = new Uint8Array(8 + fwd);
  h[0] = op & 0xff; h[1] = (op >> 8) & 0xff; h[2] = fwd;
  for (let i = 0; i < args.length; i += 1) h[8 + i] = args[i] & 0xff;
  return h;
};
function syntheticChunks(cmds) {
  const parts = [];
  let prevFwd = 0;
  const push = (h) => { h[3] = prevFwd; prevFwd = h[2]; parts.push(h); };
  push(synthCmd(1, 4, [1000 & 0xff, (1000 >> 8) & 0xff, 0, 0]));
  for (const c of cmds) push(c);
  const len = parts.reduce((a, p) => a + p.length, 0);
  const stream = new Uint8Array(len);
  let at = 0;
  for (const p of parts) { stream.set(p, at); at += p.length; }
  const ranges = new Uint8Array(8 + 12 * 2);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, ranges.length, true); dv.setUint16(4, 12, true); dv.setUint16(6, 2, true);
  dv.setUint32(8, 0, true); dv.setInt32(12, 0, true); dv.setInt32(16, 999, true);
  dv.setUint32(20, 1, true); dv.setInt32(24, 1000, true); dv.setInt32(28, 1999, true);
  return new Map([[1, { stream: ranges, bank: 0 }], [2, { stream, bank: len }]]);
}

test('solve hands: an open talent question is a decision — the solver presses TRUE/LIE through the form clock, and the countdown answers 2 by itself (shipped order, real op bytes)', () => {
  const cmds = [
    synthCmd(142, 16, [0xC0, 0x42, 0, 0, 1, 0, 1, 0, 0x62, 0x01, 0, 0, 0x68, 0x01, 0, 0]), // 8351's StartTalent
    synthCmd(145, 16, [1, 0, 9, 0, 0x69, 0x01, 0, 0, 0x6a, 0x01, 0, 0, 0x6b, 0x01, 0, 0]), // 8360's SetSelect: true 361 / lie 362 / third 363
    synthCmd(2, 0, []),
  ];
  const synth = { ...env, chunks: syntheticChunks(cmds) };
  const s = new Sim(synth);
  s.setup([{ startBlock: 1000 }]);
  const root = s.settle({});
  assert.equal(root.end, 'talent', 'the title card opened the form and the question is a decision');
  for (let i = 0; i < 100; i += 1) s.tickOnce();
  assert.equal(s.loop.verdictState().talent.resolved, false, 'no press, no answer (trap 4)');
  const r = s.act({ k: 'talent', answer: 1 });
  assert.equal(r.ok, true, r.why);
  assert.equal(s.loop.crossState().path.at(-1), 'verdict:talent:362', 'LIE fires the op145 lie script (362) through the band lane');
  assert.deepEqual(s.steps.filter((x) => x.a === 'talent').map((x) => x.answer), [1]);
  assert.equal(s.act({ k: 'talent', answer: 0 }).ok, false, 'the once-guard: this question already fired');
  // the countdown leg on a fresh sim: no press — the X script fires by itself after 9 ring cycles
  const x = new Sim(synth);
  x.setup([{ startBlock: 1000 }]);
  assert.equal(x.settle({}).end, 'talent');
  const rx = x.act({ k: 'talent', answer: 2 });
  assert.equal(rx.ok, true, rx.why);
  assert.equal(x.loop.crossState().path.at(-1), 'verdict:talent:363', 'the silent question answers 2 by itself (the third leg)');
  assert.deepEqual(x.steps.filter((t) => t.a === 'talent').map((t) => t.answer), [2]);
});

test('solve H1: the loop exposes the VM variables — writeVar/readVar round-trip, varsSig names the split in the state identity, and a checkpoint carries the store', () => {
  const synth = { ...env, chunks: syntheticChunks([synthCmd(2, 0, [])]) };
  const s = new Sim(synth);
  s.setup([{ startBlock: 1000 }]);
  assert.equal(s.settle({}).end, 'quiet');
  assert.equal(typeof s.loop.readVar, 'function');
  assert.equal(typeof s.loop.writeVar, 'function');
  assert.equal(s.loop.readVar('global', 30), 0);
  s.loop.writeVar('global', 30, 7);
  assert.equal(s.loop.readVar('global', 30), 7);
  assert.equal(s.varsSig(), '30=7');
  assert.ok(s.key().split('|').includes('30=7'), 'the split is a segment of the state identity');
  assert.ok(s.atoms().includes('v30=7'), '... and a novelty atom');
  const cp = s.checkpoint();
  assert.equal(cp.vars[30], 7, 'the checkpoint carries the variable');
  const r = Sim.fromCheckpoint(env, cp);
  assert.equal(r.loop.readVar('global', 30), 7, 'the carried store restores the variable');
  assert.equal(r.varsSig(), '30=7', '... and the split with it');
});

test('solve: the hand-decoded 4000-wall chain replays to the hand walk\'s exact cross log (the macro engine IS the hand walk)', () => {
  const t = TRUTH.map4;
  const sim = replayMacro(t.start, t.truthMacro);
  assert.deepEqual(sim.loop.crossState().path.slice(0, t.crossPathPrefix.length), t.crossPathPrefix);
  assert.equal(sim.fieldNo(), t.endMap);
  assert.deepEqual(sim.slots(), t.endItems, 'item 2 kept, item 1 consumed by 4035');
  assert.deepEqual(bitsOf(sim, t.necessaryBits), t.necessaryBits.map(() => 1));
  assert.deepEqual(sim.loop.executedBlocks().slice(-8, -2), t.executedTail);
});

test('solve: map 4 — the solver finds the 4000-wall exit, the plan is verified by the reference executor, and it carries every necessary hand milestone', async () => {
  const t = TRUTH.map4;
  const r = await solveMap({ env, startState: t.start, budget: { ms: 60000 } });
  assert.equal(r.solved, true);
  assert.equal(r.verified, true, JSON.stringify(r.verifyFailures ?? null));
  assert.equal(r.toMap, 5);
  assert.equal(r.macro.length, 7, 'BFS-shortest: the hand walk minus its optional second plain tap (4031 sets only bit 4)');
  // the plan, played by the DSL executor alone (no search, no auto-advance)
  const ex = executePlan(env, t.start, r.plan);
  assert.equal(ex.ok, true, JSON.stringify(ex.failures));
  const loop = ex.sim.loop;
  assert.equal(ex.sim.fieldNo(), 5);
  const path = loop.crossState().path;
  const pos = (e, from = 0) => path.indexOf(e, from);
  const a = pos('field-tap:4:4040');
  const b = pos('field-tap:12:4120');
  assert.ok(a >= 0 && b >= 0, 'both items picked up (sole writers: item1<-4041, item2<-4121)');
  const use1 = pos('field-tap:3:4030', a + 1); // item 1 armed on uid3 -> 4035 (the solver may fetch item 2 after spending item 1)
  const use2 = pos('field-tap:3:4030', Math.max(b, use1) + 1); // item 2 armed on uid3 -> 4036 -> 4037
  const win = pos('verdict:qte:4039', use2 + 1);
  const exit = pos('field-tap:3:4030', win + 1);
  assert.ok(use1 > 0 && use2 > use1 && win > use2 && exit > win, `4035, 4036/4037(qte win)->4039, 4034 in order: ${path.join(' > ')}`);
  assert.deepEqual(bitsOf(ex.sim, t.necessaryBits), t.necessaryBits.map(() => 1), 'bits 2,3 (plain legs), 507 (4035), 508 (4039), 509 (4041)');
  assert.deepEqual(ex.sim.slots(), t.endItems);
  assert.deepEqual(loop.executedBlocks().slice(-8, -2).filter((x) => [4036, 4037, 4039, 4034].includes(x)), [4036, 4037, 4039, 4034], 'the sole-link chain 4036 > 4037 > 4039 > 4034 ends the map');
  // the item chain: hands [] -> [1] -> [1,2]... -> [2]
  const items = r.plan.steps.map((s) => s.expect.item.join(','));
  assert.ok(items.includes('1') && items.includes('2') && items.at(-1) === '2');
  assert.ok(r.stats.expanded > 0 && r.stats.evals > 0 && r.stats.seconds >= 0);
});

test('solve: the hand-decoded map-7 rope chain replays to the hand walk\'s exact 11 crosses and ChangeMap(8)', () => {
  const t = TRUTH.map7;
  const sim = replayMacro(t.start, t.truthMacro);
  assert.deepEqual(sim.loop.crossState().path.slice(0, t.crossPathPrefix.length), t.crossPathPrefix);
  assert.equal(sim.fieldNo(), t.endMap);
  assert.equal(sim.loop.fieldState().band, t.endBand);
  assert.deepEqual(sim.slots(), t.endItems);
  assert.deepEqual(bitsOf(sim, t.necessaryBits), t.necessaryBits.map(() => 1));
  assert.deepEqual(sim.mapEvents, [8], 'the ONLY ChangeMap of the chain is 7064[20] -> map 8');
});

test('solve: map 7 — the solver finds an equally short rope chain (it discovers the 6+6 and same-wire exploits), verified end to end', async () => {
  const t = TRUTH.map7;
  const r = await solveMap({ env, startState: t.start, budget: { ms: 120000 } });
  assert.equal(r.solved, true);
  assert.equal(r.verified, true, JSON.stringify(r.verifyFailures ?? null));
  assert.equal(r.toMap, 8);
  assert.equal(r.macro.length, t.truthMacro.length, 'same length as the hand chain (11): BFS-shortest');
  const ex = executePlan(env, t.start, r.plan);
  assert.equal(ex.ok, true, JSON.stringify(ex.failures));
  const loop = ex.sim.loop;
  assert.equal(ex.sim.fieldNo(), 8);
  assert.equal(loop.fieldState().band, 8000);
  assert.deepEqual(ex.sim.slots(), t.endItems, 'hammer kept, rope 10 consumed by 7154[23]');
  assert.deepEqual(bitsOf(ex.sim, t.necessaryBits), t.necessaryBits.map(() => 1), 'blade 37, shell 38, window 31, rope tied 41');
  const path = loop.crossState().path;
  for (const need of ['field-tap:10:7100', 'field-tap:19:7050', 'inven-merge-pop:7015', 'inven-merge-pop:7012', 'inven-merge-pop:7013', 'field-tap:6:7060', 'field-tap:15:7150']) {
    assert.ok(path.includes(need), `milestone ${need} (path ${path.join(' > ')})`);
  }
  assert.equal(path.filter((p) => /^field-tap:[23478]:70[234678]0$/.test(p)).length, 3, 'the cutter is used exactly 3 times (var20 reaches 3 -> 7014 breaks it)');
  assert.ok(path.lastIndexOf('field-tap:6:7060') > path.indexOf('field-tap:15:7150'), 'the exit tap (7060 -> 7064) comes after the rope is tied');
  // the item chain: every item of the hand chain the solver's own chain needs
  const held = new Set(r.plan.steps.flatMap((s) => s.expect.item));
  for (const it of [13, 12, 11, 6, 9, 10]) assert.ok(held.has(it), `item ${it} was held`);
});

test('solve: map 7 — with the two exploits excluded the solver reproduces the hand chain EXACTLY (same objects, merges and cross log)', async () => {
  const t = TRUTH.map7;
  const filter = (c, p) => {
    if (c.k === 'merge' && c.x === 6 && c.y === 6) return false; // the alternate recipe row that joins two wires
    if (c.k === 'use' && c.item === 11 && p.some((q) => q.k === 'use' && q.item === 11 && q.uid === c.uid)) return false; // one wire object, three grants
    return true;
  };
  const r = await solveMap({ env, startState: t.start, budget: { ms: 120000 }, filter });
  assert.equal(r.solved, true);
  assert.equal(r.verified, true);
  // the two first taps commute (uid10 blade / uid19 shell): accept either order, everything else is the hand chain
  const canon = (x) => (x.k === 'merge' ? { k: 'merge', x: Math.min(x.x, x.y), y: Math.max(x.x, x.y) } : x); // a merge is unordered
  const norm = (m) => JSON.stringify([[m[0], m[1]].map((x) => JSON.stringify(canon(x))).sort(), ...m.slice(2).map(canon)]);
  assert.equal(norm(r.macro), norm(t.truthMacro), 'the hand-decoded rope chain, action for action');
  const ex = executePlan(env, t.start, r.plan);
  assert.equal(ex.ok, true, JSON.stringify(ex.failures));
  const path = ex.sim.loop.crossState().path.slice(0, t.crossPathPrefix.length);
  assert.deepEqual([...path].sort(), [...t.crossPathPrefix].sort(), 'the same 11 crosses');
  assert.deepEqual(path.slice(2), t.crossPathPrefix.slice(2), 'in the hand walk\'s order after the two commuting pickups');
  const chain = new Set(r.plan.steps.flatMap((s) => s.expect.item));
  for (const it of t.itemChain) assert.ok(chain.has(it), `item chain link ${it}`);
});

test('solve DSL: every step is a v1 kind (or a documented v1.1 addition) with the settled expect; JSON round-trips; compact form folds only plain advances', async () => {
  const r = await solveMap({ env, startState: TRUTH.map4.start, budget: { ms: 60000 } });
  const plan = r.plan;
  assert.equal(plan.dsl, DSL_VERSION);
  assert.equal(plan.end.map, 5);
  assert.equal(plan.start.block, 4000);
  assert.equal(plan.start.map, 4);
  assert.deepEqual(JSON.parse(JSON.stringify(plan)), plan, 'a plan is plain JSON');
  const kinds = new Set();
  for (const s of [...plan.steps, ...plan.arrival]) {
    kinds.add(s.a);
    assert.ok(KINDS_V1.has(s.a) || KINDS_V11.has(s.a), `kind ${s.a}`);
    assert.equal(typeof s.expect, 'object', `step ${s.a} carries an expect`);
    assert.equal(typeof s.expect.waits, 'string');
    assert.ok(Array.isArray(s.expect.item));
    assert.ok(Number.isInteger(s.expect.map));
    if (s.a === 'tap') assert.ok(Number.isInteger(s.uid) && Number.isInteger(s.at.x), 'tap names its sprite + a resolving screen point');
    if (s.a === 'use') assert.ok(Number.isInteger(s.item));
    if (s.a === 'qte') assert.ok(['rush', 'release', 'timing', 'slide', 'tabrush', 'tab'].includes(s.kind));
  }
  assert.ok(kinds.has('advance') && kinds.has('tap') && kinds.has('use') && kinds.has('qte'));
  // the last step of the plan is the one whose settled state shows the new map
  assert.equal(plan.steps.at(-1).expect.map, 5);
  assert.ok(plan.steps.slice(0, -1).every((s) => s.expect.map === 4), 'no earlier step shows the new map');
  const folded = compactSteps(plan.steps);
  assert.ok(folded.length < plan.steps.length, 'runs of advance fold into {a:advance, n}');
  assert.equal(folded.reduce((n, s) => n + (s.a === 'advance' && !s.wait ? (s.n ?? 1) : 1), 0) >= plan.steps.length - 4, true);
  assert.ok(plan.arrival.every((s) => s.a === 'advance'), 'arrival steps are the new hub\'s text taps only');
});

test('solve DSL: the reference executor asserts every expect — a corrupted expect, a missing item and a wrong tap are caught', async () => {
  const start = TRUTH.map4.start;
  const r = await solveMap({ env, startState: start, budget: { ms: 60000 } });
  const plan = JSON.parse(JSON.stringify(r.plan));
  assert.equal(executePlan(env, start, plan).ok, true);
  const bad = JSON.parse(JSON.stringify(plan));
  bad.steps[5].expect.block += 1;
  const f1 = executePlan(env, start, bad);
  assert.equal(f1.ok, false);
  assert.match(f1.failures[0].why, /expect: block/);
  const noUse = JSON.parse(JSON.stringify(plan));
  noUse.steps = noUse.steps.filter((s) => !(s.a === 'tap' && s.uid === 4)); // never pick item 1 up
  const f2 = executePlan(env, start, noUse);
  assert.equal(f2.ok, false, 'the later USE of item 1 cannot run without it');
  const wrong = JSON.parse(JSON.stringify(plan));
  wrong.steps.find((s) => s.a === 'tap').uid = 5;
  assert.equal(executePlan(env, start, wrong).ok, false, 'tapping another sprite diverges from the expected trajectory');
  // advance is explicit: a plan that skips its text taps parks on the text and the next tap step fails
  const lazy = JSON.parse(JSON.stringify(plan));
  lazy.steps = lazy.steps.filter((s) => s.a !== 'advance');
  assert.equal(executePlan(env, start, lazy).ok, false, 'no auto-advance in the executor: a text wait is answered only by an advance step');
});

test('solve: determinism — the same start gives the same macro path and the same plan bytes (LCG rng, monotonic clock — trap 5)', async () => {
  const a = await solveMap({ env, startState: TRUTH.map4.start, budget: { ms: 60000 } });
  const b = await solveMap({ env, startState: TRUTH.map4.start, budget: { ms: 60000 } });
  assert.deepEqual(a.macro, b.macro);
  assert.equal(JSON.stringify(a.plan), JSON.stringify(b.plan));
});

test('solve: checkpoint = the store a player\'s save carries — fork a mid-plan state and the rest of the plan still wins', async () => {
  const t = TRUTH.map4;
  const sim = replayMacro(t.start, t.truthMacro.slice(0, 5)); // tap3 tap3 tap4 tap12 use1@3 : item 1 spent, item 2 held
  assert.deepEqual(sim.slots(), [2]);
  const cp = sim.checkpoint();
  const twin = Sim.fromCheckpoint(env, cp);
  assert.equal(twin.key(), sim.key(), 'the carried store reproduces the state identity');
  assert.deepEqual(twin.atoms(), sim.atoms());
  const rest = t.truthMacro.slice(5);
  assert.equal(sim.applyPath(rest).ok, true);
  assert.equal(twin.applyPath(rest).ok, true);
  assert.equal(twin.fieldNo(), 5);
  assert.equal(twin.key(), sim.key(), 'and the two sessions end in the same state');
});

test('solve: every solve starts from a CLEAN store — the boot\'s shared gameSwitch is refused; event bits and the op196 Talk code never leak between solves (MC1 §9.1 harness caution)', async () => {
  // the hazard the census found: two play loops built on ONE store share its event bits and the Talk code (headSeq)
  const shared = env.freshGameSwitch();
  const a = new Sim(env, { gs: shared });
  a.setup(startFromRow(env, 0).setup);
  a.settle({});
  assert.equal(a.applyPath([{ k: 'qte', outcome: 'win' }, { k: 'tap', uid: 2 }]).ok, true);
  assert.notEqual(shared.headSeq, -1, 'map 1: the earned tab QTE + tap uid2 arm the op196 Talk code');
  assert.equal(Sim.storeIsClean(new Sim(env, { gs: shared }).gs), false, 'a second loop on the same store starts dirty: the leak');
  // the guard: the env boot's store is refused outright; a setup start gets a FRESH store and refuses a dirty one
  assert.throws(() => new Sim(env, { gs: env.boot.gameSwitch }), /refusing the boot's shared gameSwitch/);
  const dirtyEnv = { ...env, freshGameSwitch: () => { const g = env.freshGameSwitch(); g.headSeq = 14; return g; } };
  assert.throws(() => freshStartSim(dirtyEnv, startFromRow(env, 0)), /fresh store is not clean/);
  assert.equal(Sim.storeIsClean(freshStartSim(env, startFromRow(env, 0)).gs), true);
  // solves in sequence: the first arms the Talk code on its own stores; the next root starts clean, the results match
  const r1 = await solveMap({ env, startState: startFromRow(env, 0), budget: { ms: 600000, evals: 2000 } });
  assert.equal(r1.solved, true);
  assert.ok(r1.plan.steps.some((s) => s.a === 'menu' && s.mode === 2), 'the plan closes the Talk-armed menu');
  const root = makeRoot(env, startFromRow(env, 0))();
  assert.equal(root.gs.headSeq, -1, 'the next root (after its own hub texts) is not armed by the previous solve');
  const r2 = await solveMap({ env, startState: startFromRow(env, 0), budget: { ms: 600000, evals: 2000 } });
  assert.deepEqual([r2.macro, r2.stats.evals, r2.plan.steps.length], [r1.macro, r1.stats.evals, r1.plan.steps.length], 'the same solve twice: nothing carried over');
  assert.equal(Sim.storeIsClean(env.boot.gameSwitch), true, 'the env boot store is never written by a solve');
  // a carried store is a COPY: playing on the restored sim never writes the checkpoint (or the sim) it came from
  const cp = a.checkpoint();
  const snap = (gs) => `${Array.from(gs.events).join(',')}|${gs.headSeq}`;
  const before = [snap(cp.gs), snap(shared)];
  const twin = Sim.fromCheckpoint(env, cp);
  assert.equal(twin.act({ k: 'menu', mode: 2 }).ok, true, 'the twin closes the menu: the Talk script runs on ITS store');
  assert.notEqual(snap(twin.gs), before[1], 'the twin moved on');
  assert.deepEqual([snap(cp.gs), snap(shared)], before, 'the checkpoint and the source store are untouched');
});

test('solve index: the static script view finds exits and cursor items from the raw bytes (used only to prune, never to decide)', () => {
  const idx = new ScriptIndex(env.chunks);
  const b4030 = idx.info(4030);
  assert.deepEqual([...b4030.cursorItems].sort(), [1, 2], '4030 tests cursor items 1 and 2 (op211 + op206 x2)');
  assert.deepEqual(idx.info(4034).maps, [{ op: 72, map: 5 }], '4034 is the map-5 exit (op72)');
  assert.deepEqual(idx.info(4039).setBits, [{ id: 508, val: 1 }]);
  assert.ok(idx.exits(4030, 4).some((m) => m.map === 5), 'the 4030 dispatch reaches the exit through its op3 legs');
  assert.deepEqual(idx.info(8035).maps, [{ op: 73, map: 131, offset: 8481 }]);
  assert.ok(idx.info(8045).removes.includes(5) && idx.info(8045).setBits.some((b) => b.id === 48));
  const recipes = new RecipeBook(env.tables);
  assert.equal(recipes.find(13, 12).row, 0, 'SET_12 row 0: blade + shell = cutter (script 15)');
  assert.equal(recipes.find(12, 13).script, 15);
  assert.equal(recipes.find(6, 7).row, 4);
  assert.equal(recipes.find(6, 9).row, 5);
  assert.ok(recipes.find(6, 6), 'the alternate rows let two wires join (the exploit the solver finds)');
  assert.equal(recipes.find(5, 6), null, 'the hammer never merges (SET_11 +0x10 == 0)');
});

test('solve index: every event id the static view reads or sets over ALL shipped blocks is a valid id; op208 = cursor + PASS CHAR + 4 flag words (its dest byte is not an id, and neither is its pass char)', () => {
  const idx = new ScriptIndex(env.chunks);
  const bad = [];
  let blocks = 0;
  let op208 = 0;
  const chars = new Set();
  for (const b of idx.blocks()) {
    const i = idx.info(b.id); // null = an id the file map does not route (the census skips it too)
    if (!i) continue;
    blocks += 1;
    for (const id of i.readBits) if (!(Number.isInteger(id) && id >= 0 && id < 10008)) bad.push(['read', b.id, id]);
    for (const x of i.setBits) if (!(Number.isInteger(x.id) && x.id >= 0 && x.id < 10008)) bad.push(['set', b.id, x.id]);
    for (const p of i.passChecks) { op208 += 1; chars.add(p.char); }
  }
  assert.ok(blocks > 5000, `the census walks every shipped block (${blocks})`);
  assert.deepEqual(bad, [], 'no out-of-range id (the old 7-word read of op208 produced -247..-241 and made explainStuck throw on maps 17/19/25/36/..)');
  // verify:SV2 MF3 — THEATER op208 (case @0x19b22e): CheckCursor(s16@+8) @0x198ab0, then CheckPassChar(s16@+10) @0x198b50
  // (`ldrsh [sp,#0x6a]` @0x19bfd4), then CheckEvent(&s16@+12, 4) @0x198b14 (@0x19bfe4-ea): +10 is a pass char
  assert.equal(op208, 313, 'every shipped op208 carries a pass check');
  assert.deepEqual([...chars].sort((a, b) => a - b), [1, 3, 8, 9, 12, 14, 16, 17], 'and every pass char is one op194 stores');
  assert.deepEqual(idx.info(25028).passChecks, [{ item: 30, char: 1 }], '25028: item 30 passed to char 1');
  assert.deepEqual(idx.info(25028).readBits, [], '... and no event bit: SV1/SV2 read the char as bit 1');
  assert.ok(idx.info(25028).cursorItems.has(30));
  assert.deepEqual([idx.info(25025).passChecks, idx.info(25025).readBits], [[{ item: 27, char: 1 }, { item: 27, char: 1 }], [145]], '25025: the second op208 ANDs the real flag 145');
  assert.deepEqual(idx.info(95040).passChecks, [{ item: 113, char: 12 }, { item: 106, char: 12 }], 'a field-tap dispatch (map 95 uid4) tests a PASS-ARMED cursor');
  assert.deepEqual(idx.passChecks(95040).map((p) => [p.block, p.item, p.char]), [[95040, 113, 12], [95040, 106, 12], [95402, 111, 12], [95401, 110, 12]], 'and its op3/4/5 closure two more');
  // the map-36 band contains op208 blocks: the stuck explanation must not throw there
  const s = new Sim(env);
  s.setup([{ loadField: 36 }, { mapFirst: true }, { drain: true }]);
  const need = explainStuck(env, s, idx, new RecipeBook(env.tables));
  assert.equal(need.band, 36000);
  assert.ok(Array.isArray(need.unproducedBits));
});

test('solve explain: a stuck map says what it WANTS — missing items, the exits and what guards them (static, from the script bytes)', async () => {
  const r5 = await solveMap({ env, startState: startFromMap(env, 5), strategy: 'iw1', budget: { ms: 20000 } });
  assert.equal(r5.solved, false);
  assert.ok(r5.stuck.needs.missingItems.includes(2), 'map 5 from a cold hub needs item 2 (granted by map 4: 4121)');
  assert.deepEqual(r5.stuck.needs.exits.map((e) => `${e.block}:${e.op}>${e.map}`), ['5052:73>135'], 'the only op3-reachable ChangeMap is the map-135 excursion (it returns to 5)');
  const r8 = await solveMap({ env, startState: startFromMap(env, 8), strategy: 'iw1', budget: { ms: 20000 } });
  assert.equal(r8.solved, false);
  assert.ok(r8.stuck.needs.missingItems.includes(5), 'map 8 from a cold hub needs the hammer (item 5, map 6)');
  assert.deepEqual(r8.stuck.needs.exits.map((e) => `${e.block}:${e.op}>${e.map}`), ['8035:73>131']);
  assert.ok(r8.stuck.objectsStatic.some((o) => o.uid === 8 && o.exits.some((e) => e.map === 131)), 'the object whose dispatch reaches the exit is named');
  assert.ok(r5.stuck.unreachableObjects.length === 0 && Array.isArray(r5.stuck.objectsStatic));
});

test('solve explain: an exit behind a quick-time / minigame verdict is named (hub 260: 260180 armed with item 180 -> 260183 -> 260184 op139 TabRush, win 185 -> 260185 op72 -> map 261)', async () => {
  const idx = new ScriptIndex(env.chunks);
  assert.deepEqual(idx.verdictEdges(260184).map(({ op, kind, leg, script, to }) => [op, kind, leg, script, to]), [[139, 'tabRush', 'win', 185, 260185], [139, 'tabRush', 'lose', 186, 260186]], 'the TabRush operands (05 00 00 00 b9 00 ba 00): 5 nodes, win 185, lose 186');
  assert.deepEqual(idx.info(260185).maps, [{ op: 72, map: 261 }]);
  assert.equal(idx.exits(260180, 8).length, 0, 'the op3/4/5 closure alone shows no exit (the SV1 "no ChangeMap in band 260" reading)');
  // [p6-INT6] map 260 now SOLVES (the live-eventable offering prunes the stale record uids, so the
  // search reaches item 180's producers in 382 evals; the record list timed out at 400): the verdict
  // exit pins as a verified solution, and the explain names the same edge statically on the fresh start.
  const r = await solveMap({ env, startState: startFromMap(env, 260), strategy: 'iw1', budget: { ms: 600000, evals: 400 } });
  assert.equal(r.solved, true);
  assert.equal(r.verified, true, 'the reference executor replays the win');
  assert.deepEqual(r.plan.end, { map: 261, block: 261000 });
  assert.ok(r.macro.some((a) => a.k === 'use' && a.item === 180 && a.uid === 18) && r.macro.some((a) => a.k === 'qte'), 'use 180@uid18, then the won TabRush out');
  const fresh260 = makeRoot(env, startFromMap(env, 260), { exact: true })();
  const need260 = explainStuck(env, fresh260, idx, new RecipeBook(env.tables));
  assert.deepEqual(need260.exitsViaVerdicts.map((e) => [e.uid, e.via.block, e.via.op, e.via.kind, e.via.leg, e.block, e.op, e.map]), [[18, 260184, 139, 'tabRush', 'win', 260185, 72, 261]]);
  assert.ok(need260.objects.find((o) => o.uid === 18).items.includes(180), 'uid18 tests the cursor item 180 (op211/op206 @260180)');
  const r8 = await solveMap({ env, startState: startFromMap(env, 8), strategy: 'iw1', budget: { ms: 600000, evals: 400 } });
  assert.deepEqual(r8.stuck.needs.exitsViaVerdicts, [], 'map 8: the 8021 roll and the 8047 rush lead to no map change');
});

test('solve: the PASS goes to EVERY shown slot (verify:SV2 MF2) — the map-25 hub shows chars [1, 17], so each held item with a PASS script is offered to both slots; a pass-armed tap is offered only where an op208 tests that (item, char)', () => {
  const ctx = { recipes: new RecipeBook(env.tables), index: new ScriptIndex(env.chunks), useAll: false, rows: false, losses: true, menu: true, closureDepth: 4 };
  const hub = new Sim(env);
  hub.setup([{ loadField: 25 }, { mapFirst: true }]);
  assert.equal(hub.settle({}).end, 'quiet');
  assert.deepEqual([hub.slots(), hub.loop.itemState().pass], [[22, 25], { count: 2, chars: [1, 17] }]);
  assert.deepEqual(genCandidates(hub, ctx).filter((c) => c.k === 'pass'), [{ k: 'pass', item: 22, char: 0 }, { k: 'pass', item: 22, char: 1 }, { k: 'pass', item: 25, char: 0 }, { k: 'pass', item: 25, char: 1 }]);
  assert.ok(hub.atoms().includes('p1') && hub.atoms().includes('p17'), 'stored pass chars are novelty atoms');
  // map 95 (row 134): slot 0 holds char 12, item 106 is held; uid4's dispatch 95040 tests (113, 12) and (106, 12)
  const s = makeRoot(env, startFromRow(env, 134))();
  assert.deepEqual([s.fieldNo(), s.slots(), s.loop.itemState().pass], [95, [106], { count: 1, chars: [12, -1] }]);
  const armedTaps = genCandidates(s, ctx).filter((c) => c.k === 'pass' && c.uid !== undefined);
  assert.ok(armedTaps.some((c) => c.item === 106 && c.char === 0 && c.uid === 4), JSON.stringify(armedTaps));
  const before = s.loop.crossState().path.length;
  const r = s.act({ k: 'pass', item: 106, char: 0, uid: 4 });
  assert.equal(r.ok, true, r.why);
  assert.deepEqual(s.loop.crossState().path.slice(before), ['inven-pass:0:95014', 'field-tap:4:95040'], 'the PASS script runs, then the armed tap');
  assert.deepEqual(s.steps.filter((x) => x.a === 'pass' || x.a === 'tap').map((x) => [x.a, x.item ?? x.uid, x.char ?? null]), [['pass', 106, 0], ['tap', 4, null]]);
  // a pass beyond the shown slots is refused by name
  assert.match(makeRoot(env, startFromRow(env, 134))().act({ k: 'pass', item: 106, char: 1 }).why, /pass:no-slot:1/);
});

test('solve: the HUD Back (master HT) is a player verb — offered iff [Event+0x10] != -1; 178035 -> map 169 is left by the Back close (IngameClose mode 1 fires op127 script 5 -> 169005 -> map 178)', async () => {
  const start = startFromBlock(env, 178035, 178);
  const root = makeRoot(env, start)();
  assert.deepEqual([root.fieldNo(), root.loop.hudInputs().backFlag], [169, 5], '169000 op127(1,5) armed the Back button');
  const ctx = { recipes: new RecipeBook(env.tables), index: new ScriptIndex(env.chunks), useAll: false, rows: false, losses: true, menu: true, closureDepth: 4 };
  assert.ok(genCandidates(root, ctx).some((c) => c.k === 'menu' && c.mode === 1));
  assert.ok(root.atoms().includes('k5'), 'an armed Back word is a novelty atom');
  // [Event+0x10] lives in the Event singleton (op127), not the flag store, and no verb restores it: never carried
  assert.equal(root.checkpointable(), false, 'a Back-armed state forks / chains by exact replay, never as a checkpoint');
  const x = explainStuck(env, root, ctx.index, ctx.recipes);
  assert.deepEqual(x.viaHud.filter((h) => h.kind === 'back').map((h) => [h.script, h.block, h.exits.some((e) => e.endsWith('>178'))]), [[5, 169005, true]], 'the explanation names the exit behind the Back script');
  const r = await solveMap({ env, startState: start, budget: { ms: 600000, evals: 400 } });
  assert.deepEqual([r.solved, r.map, r.toMap, r.verified], [true, 169, 178, true]);
  assert.deepEqual(r.macro, [{ k: 'menu', mode: 1 }]);
  assert.ok(r.plan.steps.some((s) => s.a === 'menu' && s.mode === 1), 'DSL {a:menu, mode:1} = the Back tap');
  const f = await solveMap({ env, startState: start, fast: true, budget: { ms: 600000, evals: 400 } });
  assert.deepEqual([f.solved, f.toMap, f.macro], [true, 178, [{ k: 'menu', mode: 1 }]], '--fast finds it too (the Back-armed root is not carried)');
  // a map with no armed Back offers none (map 7's hub)
  const m7 = makeRoot(env, TRUTH.map7.start, { exact: true })();
  assert.equal(m7.loop.hudInputs().backFlag, -1);
  assert.ok(!genCandidates(m7, ctx).some((c) => c.k === 'menu' && c.mode === 1));
});

// SV3 fix (reverify:SV3 MF1): the inventory an op251 re-opens
// THEATER: op251 = SetIngameState(u16@8 != 0 ? 3 : 2) (case @0x19ad0e-1e) -> LoadIngameState tbh @0x1c8cd4 cases 2/3 ->
// ShowForm<InvenGame>(0xe) @0x1c8d72 + SetInvenType(state == 2) @0x1c8d76-88; the field takes input only in state 0
// (IngameGame::_cusAfter__OnProcess @0x1aef2a-30 gates cSlm::InputProc @0x1aef3a); GoGame = InvenGame::SetState(7)
// leg 0 drops the arm ([Item+0x29] = 0, [Item+0x2a] = 0xff @0x1aa268-72) and is shown for type 1 only (@0x1a9594-98).
const op251Of = (ix, id) => {
  const b = ix.block(id);
  return b ? b.cmds.filter((c) => c.op === 251).map((c) => (b.stream[c.at + 8] | (b.stream[c.at + 9] << 8)) === 0 ? 2 : 3) : null;
};

test('solve: a USE / PASS whose fired script RE-OPENS the inventory (op251) leaves no armed tap (reverify:SV3 MF1) — map 17: USE 19 -> 17015 and USE 75 -> 17016; cold map 36: PASS 38 -> 36012 before the armed tap on uid 3; the arm-only USE is followed by GoGame (disarm), never by an armed tap', () => {
  const ix = new ScriptIndex(env.chunks);
  // the bytes: each script ends its arms in op251 with u16@8 == 0 -> state 2, the USE type (GoGame shown)
  assert.deepEqual([op251Of(ix, 17015), op251Of(ix, 17016), op251Of(ix, 36012)], [[2, 2], [2, 2], [2, 2]]);
  const at17 = () => makeRoot(env, startFromMap(env, 17), { exact: true })();
  const s = at17();
  assert.deepEqual([s.fieldNo(), s.slots()], [17, [19, 20, 75]]);
  for (const [item, uid, block] of [[19, 3, 17015], [19, 2, 17015], [75, 5, 17016]]) {
    const t = at17();
    const pre = t.loop.crossState().path.length;
    const slot = t.slots().lastIndexOf(item);
    const r = t.act({ k: 'use', item, uid });
    assert.deepEqual([r.ok, r.why], [false, `use-tap:${uid}:inven-reopened`], `USE ${item} then the armed tap on uid ${uid}`);
    assert.deepEqual(t.loop.crossState().path.slice(pre), [`inven-use:${slot}:${block}`], 'the USE script ran; no tap was made');
    assert.deepEqual([t.inven, t.reopens, t.cursor().armedItem], [1, 1, item], 'the inventory is up (USE type) and the arm survives inside it');
  }
  // the arm-only USE still runs its script; the next plain tap leaves through GoGame first (the recorded disarm)
  const a = at17();
  assert.deepEqual([a.act({ k: 'use', item: 19 }).end, a.inven], ['quiet', 1]);
  const pre = a.loop.crossState().path.length;
  const n0 = a.steps.length;
  assert.equal(a.act({ k: 'tap', uid: 3 }).ok, true);
  assert.deepEqual(a.steps.slice(n0, n0 + 2).map((x) => x.a), ['disarm', 'tap'], 'GoGame (leg 0) drops the arm before the field tap');
  assert.deepEqual([a.inven, a.cursor().armed, /^field-tap:3:\d+$/.test(a.loop.crossState().path[pre])], [null, false, true]);
  // cold map 36: SV3's pass-armed route (PASS 37 to slot 0 + tap uid 7 holds: 36013 takes an arm with no op251)
  const s36 = makeRoot(env, startFromMap(env, 36), { exact: true })();
  for (const x of [{ k: 'tap', uid: 2 }, { k: 'minigame', outcome: 'win' }, { k: 'tap', uid: 5 }, { k: 'tap', uid: 6 }, { k: 'merge', x: 35, y: 36 }, { k: 'pass', item: 37, char: 0, uid: 7 }]) {
    const r = s36.act(x);
    assert.equal(r.ok, true, `${JSON.stringify(x)}: ${r.why ?? ''}`);
  }
  const p36 = s36.loop.crossState().path.length;
  const r36 = s36.act({ k: 'pass', item: 38, char: 0, uid: 3 });
  assert.deepEqual([r36.ok, r36.why], [false, 'pass-tap:3:inven-reopened']);
  assert.deepEqual([s36.loop.crossState().path.slice(p36), s36.inven, s36.cursor().armedItem], [['inven-pass:0:36012'], 1, 38]);
});

test('solve DSL: the reference executor FAILS an armed tap after an op251 re-open (MF1: the SV1..SV3 map-17 plan shape — USE 19, its text, the armed tap on uid 3) and every field / HUD step while an OK-type inventory is up (no GoGame: map 48 USE 81 -> 48212, map 25 PASS 22 -> 25020)', () => {
  const ix = new ScriptIndex(env.chunks);
  const start17 = startFromMap(env, 17);
  const b = buildPlan(env, start17, [{ k: 'use', item: 19 }]);
  assert.equal(b.ok, true);
  const tp = b.sim.tapPlan(3);
  assert.equal(tp.pan, null, 'uid 3 is on screen: no pan in between');
  const armedTap = { a: 'tap', uid: 3, at: { ...tp.at } };
  const ex = executePlan(env, start17, { ...b.plan, steps: [...b.plan.steps, armedTap] });
  assert.equal(ex.ok, false);
  assert.deepEqual([ex.failures[0].n, ex.failures[0].step.a, ex.failures[0].why], [b.plan.steps.length + 1, 'tap', 'tap:3:inven-reopened']);
  // the same intent through GoGame first (what the solver records now) executes
  const ok = executePlan(env, start17, { ...b.plan, steps: [...b.plan.steps, { a: 'disarm' }, armedTap] });
  assert.equal(ok.ok, true, JSON.stringify(ok.failures[0] ?? null));
  // the OK type: op251 u16@8 != 0 -> state 3 -> SetInvenType(0) hides GoGame (member +0x2a8, @0x1a95e6-e8)
  assert.ok(op251Of(ix, 48212).includes(3) && op251Of(ix, 25020).includes(3) && op251Of(ix, 48002).includes(3));
  const ctx = { recipes: new RecipeBook(env.tables), index: ix, useAll: false, rows: false, losses: true, menu: true, closureDepth: 4 };
  const start48 = startFromMap(env, 48);
  const s48 = makeRoot(env, start48, { exact: true })();
  assert.deepEqual([s48.inven, s48.key().endsWith('|inv0')], [0, true], "48002 (map 48's first script) leaves the OK-type inventory up");
  const c48 = genCandidates(s48, ctx);
  assert.ok(c48.length > 0 && c48.every((c) => c.k !== 'tap' && c.k !== 'menu'), 'no field tap / HUD close is offered, only presses');
  for (const [x, why] of [[{ k: 'tap', uid: 17 }, 'tap:17:inven-open-ok-type'], [{ k: 'disarm' }, 'disarm:inven-open-ok-type']]) {
    assert.equal(makeRoot(env, start48, { exact: true })().act(x).why, why);
  }
  const u = buildPlan(env, start48, [{ k: 'use', item: 81 }]);
  assert.equal(u.ok, true);
  assert.equal(u.sim.inven, 0, 'USE 81 -> 48212 re-opens the OK type');
  for (const [step, why] of [[{ a: 'tap', uid: 17, at: { ...u.sim.tapPlan(17).at } }, 'tap:17:inven-open-ok-type'], [{ a: 'disarm' }, 'disarm:inven-open-ok-type'], [{ a: 'pan', dx: 40, dy: 0 }, 'pan:inven-open-ok-type'], [{ a: 'menu', mode: 2 }, 'menu:inven-open-ok-type']]) {
    const e = executePlan(env, start48, { ...u.plan, steps: [...u.plan.steps, step] });
    assert.deepEqual([e.ok, e.failures[0]?.why], [false, why], step.a);
  }
  // a press in it is the way out: USE 82 from the open OK-type inventory runs
  const e82 = executePlan(env, start48, { ...u.plan, steps: [...u.plan.steps, { a: 'use', item: 82 }] });
  assert.equal(e82.failures.find((f) => /inven-open/.test(f.why)), undefined);
  const s25 = makeRoot(env, startFromMap(env, 25), { exact: true })();
  assert.equal(s25.act({ k: 'pass', item: 22, char: 0 }).ok, true);
  assert.deepEqual([s25.inven, s25.act({ k: 'disarm' }).why], [0, 'disarm:inven-open-ok-type'], 'PASS 22 -> 25020: the report re-opens the OK type');
});

test('solve: with MF1 map 17 is left by the DEVICE route — the PASS-armed tap: PASS 19 to slot 1 (char 17) takes 17015\'s op251-free leg and 17030\'s CheckCursor(19) passes; PASS 75 to slot 0 (char 8) likewise for 17050; offered because the USE script can re-open', async () => {
  const ix = new ScriptIndex(env.chunks);
  // 17015 / 17016: op208 (item, char 8) -> var 9, (item, char 17) -> var 10 (dest s8@+0x14); the USE leg ends in op251
  assert.deepEqual(['17015', '17016'].map((id) => ix.info(Number(id)).passChecks.map((p) => [p.item, p.char])), [[[19, 8], [19, 17]], [[75, 8], [75, 17]]]);
  const at17 = () => makeRoot(env, startFromMap(env, 17), { exact: true })();
  const root = at17();
  assert.deepEqual(root.loop.itemState().pass, { count: 2, chars: [8, 17] });
  const ctx = { recipes: new RecipeBook(env.tables), index: ix, useAll: false, rows: false, losses: true, menu: true, closureDepth: 4 };
  const offered = genCandidates(root, ctx).filter((c) => c.k === 'pass' && c.uid !== undefined).map((c) => `${c.item}/${c.char}@${c.uid}`);
  for (const k of ['19/0@3', '19/1@3', '19/1@2', '75/0@5']) assert.ok(offered.includes(k), `${k} offered (${offered.join(' ')})`);
  assert.deepEqual([ix.reopens(17015), ix.reopens(17016)], [true, true], 'the widening is keyed on the USE script carrying op251');
  for (const [a, fired, ok] of [
    [{ k: 'pass', item: 19, char: 1, uid: 3 }, ['inven-pass:0:17015', 'field-tap:3:17030'], true],
    [{ k: 'pass', item: 75, char: 0, uid: 5 }, ['inven-pass:2:17016', 'field-tap:5:17050'], true],
    [{ k: 'pass', item: 19, char: 0, uid: 3 }, ['inven-pass:0:17015'], false], // char 8: the leg with op199 + op251
  ]) {
    const s = at17();
    const pre = s.loop.crossState().path.length;
    const r = s.act(a);
    assert.equal(r.ok, ok, `${JSON.stringify(a)}: ${r.why ?? ''}`);
    assert.deepEqual(s.loop.crossState().path.slice(pre), fired);
  }
  const r = await solveMap({ env, startState: startFromMap(env, 17), budget: { ms: 600000, evals: 10000 }, fast: true });
  assert.deepEqual([r.solved, r.toMap, r.verified], [true, 18, true]);
  assert.ok(r.macro.some((a) => a.k === 'pass' && a.uid !== undefined) && !r.macro.some((a) => a.k === 'use' && a.uid !== undefined), JSON.stringify(r.macro));
});
