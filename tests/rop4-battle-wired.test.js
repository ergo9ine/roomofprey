/** RoP4 battle draw WIRED over the existing battle model — per-state proof.
 *
 *  Covers the reader (cells exposed vs vm-rop4.js DIFF), the per-state op
 *  plan at 400x240 and 800x480 (+200/+120), the variable action indices
 *  (19/9, {18,19}/{8,9}), the fade alpha per [0x31b], the letterbox bar, the
 *  gauge pixels equal to the gauges helper's plan, the teardown offset per
 *  iteration, blank-canvas 0, the PostRender arm/evt-spr gate, the input
 *  routing, and the headless scene-86 battle park -> resolveBattle release.
 *
 *  Ground: .analysis/rop4/spec-content/battle-draw.md (native decode);
 *  tests/rop4-battle-draw-faithful.test.js (words). No image viewed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_BATTLE_POSTRENDER_STATES,
  buildRoP4BattlePlan,
  compositeBattlePostRender,
  deriveRoP4BattleCells,
  describeRoP4BattlePlan,
  paintRoP4Battle,
  planRoP4BattleGauge,
  readRoP4BattleModel,
  rop4BattleFadeAlpha,
  rop4BattleLetterboxBarH,
  rop4BattlePostRenderArm,
  selectRoP4BattleActions,
  stepRoP4BattleTeardownOffset,
} from '../src/render/rop4/battle.js';
import { evtSprPostRenderGate } from '../src/render/rop4/effect-sprites.js';
import { parseRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { expandStagedChild } from '../src/render/rop4/images.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SCENE86 = [8, 6, 0, 8, 5]; // op60 corpus site (rop4-battle.test.js)

/* ---------------- assets (parsed defs + staged pixels) ---------------- */

function parseDef(name) {
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'defs', `${name}.json`), 'utf8'));
  const def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(doc.payloadB64, 'base64')));
  assert.equal(def.exactEof, true, `${name} exact-EOF`);
  return def;
}

function readImage(name) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'images', `${name}.json`), 'utf8'));
}

function loadAssets() {
  const defs = new Map([['df1558_0', parseDef('df1558_0')], ['df1562_0', parseDef('df1562_0')]]);
  const pixels = new Map([
    ['df1522_0', readImage('df1522_0')],
    ['df1526_0', readImage('df1526_0')],
    ['df2186_0', readImage('df2186_0')],
    ['df2187_0', readImage('df2187_0')],
  ]);
  const gauge = {
    fillRgba: expandStagedChild(pixels.get('df2186_0').children[0]),
    tailRgba: expandStagedChild(pixels.get('df2187_0').children[0]),
  };
  return { defs, pixels, gauge };
}

function blankTarget(w, h) {
  return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
}

// mock 2d ctx over a plain Uint8ClampedArray: this static test never touches
// a real canvas/DisplayList, so the getImageData below is fixture data only.
function makeCtx(w, h) {
  const target = blankTarget(w, h);
  return {
    target,
    getImageData: (x, y, ww, hh) => ({ data: target.data.slice(), width: ww, height: hh }),
    putImageData: (img) => target.data.set(img.data),
  };
}

/** Synthetic cell bag (all four native cells sourced; scene-86 derivations). */
function synBattle(over = {}) {
  const cells = deriveRoP4BattleCells(SCENE86);
  return {
    state: 1,
    timer31b: 10,
    actor31d: 0,
    mode3a0: 2,
    facing31f: -1,
    offset3BE: 0,
    offset3A8: 0,
    ...cells,
    playerDef: 1562,
    opponentDef: 1558,
    gaugePlayer: 3,
    gaugeEnemy: 1,
    ...over,
  };
}

function kindsAt(state, w = 400, h = 240, over = {}) {
  const plan = buildRoP4BattlePlan({ w, h, battle: synBattle({ state, ...over }), frame: 0 });
  return plan.ops.map((o) => o.kind);
}

/* ---------------- 1. the reader: exposed vs VM DIFF ---------------- */

test('battle reader: exposes the op60 bank live and names every unexposed cell as a VM DIFF', () => {
  const session = {
    game: { battleBusy4: 0, battleId4: 8, paramBytes4: [5] },
    effects: [{ type: 'battleStart', operands: SCENE86 }],
  };
  const model = readRoP4BattleModel(session);
  assert.equal(model.state, 0);
  assert.equal(model.playerChar, 8);
  assert.equal(model.opponentChar, 0, '[0x39a] from op60 b2');
  assert.deepEqual(
    [model.actionBase, model.actionAlt, model.oppActionBase, model.oppActionAlt],
    [7, 6, 9, 8],
    'BattleStart @0x83320 derivations of [0x3b2]/[0x3b4]/[0x39c]/[0x39e]',
  );
  assert.equal(model.param0, 5, 'op60 b4');
  for (const [key, cell] of [
    ['timer31b', 's8[evm+0x31b]'],
    ['actor31d', 's8[evm+0x31d]'],
    ['offset3BE', 's16[evm+0x3be]'],
    ['gaugePlayer', 's32[evm+0x34c]'],
    ['gaugeEnemy', 's32[evm+0x350]'],
  ]) {
    assert.equal(model[key], null, `${key} unexposed`);
    assert.ok(model.missing.some((m) => m.includes(cell)), `missing names ${cell}`);
  }
  assert.ok(model.missing.every((m) => /@0x/.test(m) || m.includes('op60 bank')), 'every DIFF names its native site');
  // A plan that needs an unexposed cell fails closed BY NAME, never guesses.
  assert.throws(
    () => buildRoP4BattlePlan({ w: 400, h: 240, battle: model, frame: 0 }),
    /s8\[evm\+0x31b\].*unexposed/,
    'state 0 needs the timer -> names s8[evm+0x31b]',
  );
});

/* ---------------- 2. PostRender arm + evt-spr gate ---------------- */

test('battle: PostRender @0x8a690 routes {0,1,4,5} to DrawBattle, {2,3} elsewhere', () => {
  assert.deepEqual([...ROP4_BATTLE_POSTRENDER_STATES], [0, 1, 4, 5]);
  for (const s of [0, 1, 4, 5]) assert.equal(rop4BattlePostRenderArm(s), true, `state ${s} -> DrawBattle @0x89604`);
  for (const s of [2, 3, 6, 7]) assert.equal(rop4BattlePostRenderArm(s), false, `state ${s} -> face/text fall-through`);
  assert.equal(rop4BattlePostRenderArm(0xff), false, 'released state draws nothing');
  // The evt-spr gate keeps refusing {0,1,4,5} (DrawBattle owns those frames).
  for (const s of [0, 1, 4, 5]) assert.equal(evtSprPostRenderGate(s), false, `evt-spr gate refuses ${s}`);
  for (const s of [2, 3]) assert.equal(evtSprPostRenderGate(s), true, `evt-spr gate permits ${s}`);
  // The hook is routed through the gate: state 2 is not a battle arm.
  const ctx = makeCtx(400, 240);
  const hook = compositeBattlePostRender(ctx, { w: 400, h: 240, battle: synBattle({ state: 2 }), frame: 0 });
  assert.equal(hook.visible, false, 'state 2 falls through to the face/text/gauge path');
  assert.equal(hook.receipt.painted, 0);
});

/* ---------------- 3. per-state op lists at 400x240 / 800x480 ---------------- */

test('battle plan: per-state op kinds and the +200/+120 live-display shift', () => {
  assert.deepEqual(kindsAt(0), ['back'], 'state 0: DrawBattleBack @0x802c4 letterbox');
  assert.deepEqual(kindsAt(1), ['face', 'face', 'gauge'], 'state 1: face + gauge');
  assert.deepEqual(kindsAt(2), ['face', 'face', 'textBack', 'nameTag', 'gauge'], 'state 2: interactive');
  assert.deepEqual(kindsAt(3), ['face', 'face', 'textBack', 'nameTag', 'gauge'], 'state 3: BattleTwo dialogue');
  assert.deepEqual(kindsAt(4), ['face', 'face', 'gauge'], 'state 4: teardown slide');
  assert.deepEqual(kindsAt(5), ['fade', 'gauge'], 'state 5: fade + gauge');
  assert.deepEqual(kindsAt(255), [], 'released: no ops');
  for (const state of [0, 1, 2, 3, 4, 5]) {
    const a = buildRoP4BattlePlan({ w: 400, h: 240, battle: synBattle({ state }), frame: 0 });
    const b = buildRoP4BattlePlan({ w: 800, h: 480, battle: synBattle({ state }), frame: 0 });
    assert.equal(a.anchor.x + 200, b.anchor.x, `state ${state} anchor +200`);
    assert.equal(a.anchor.y + 120, b.anchor.y, `state ${state} anchor +120`);
    for (const [i, op] of a.ops.entries()) {
      if (op.kind === 'face' || op.kind === 'face') {
        assert.equal(op.x + 200, b.ops[i].x, `state ${state} face ${i} x +200`);
        assert.equal(op.y + 120, b.ops[i].y, `state ${state} face ${i} y +120`);
      }
      if (op.kind === 'gauge') {
        assert.equal(op.plan.anchor.x + 200, b.ops[i].plan.anchor.x, `state ${state} gauge x +200`);
        assert.equal(op.plan.anchor.y + 120, b.ops[i].plan.anchor.y, `state ${state} gauge y +120`);
      }
    }
  }
  const d = describeRoP4BattlePlan(buildRoP4BattlePlan({ w: 400, h: 240, battle: synBattle({ state: 1 }), frame: 0 }));
  assert.equal(d.via, 'BattleStart_FaceIn');
  assert.match(d.native[0], /@0x811ac/, 'faces cite DrawBattleFace');
  assert.match(d.native[2], /@0x7f318/, 'gauge cites DrawBattleGauge');
});

/* ---------------- 4. variable action indices ---------------- */

test('battle actions: actor/gauge select 19/9, {18,19}/{8,9} (scene 86)', () => {
  const base = synBattle({ state: 2, gaugePlayer: 3, gaugeEnemy: 1 });
  assert.deepEqual({ ...selectRoP4BattleActions({ ...base, actor31d: 0 }) }, { actor: 0, player: 19, opponent: 9 }, 'actor 0 gP>=gE -> 19/9');
  assert.deepEqual({ ...selectRoP4BattleActions({ ...base, actor31d: 0, gaugePlayer: 0, gaugeEnemy: 4 }) }, { actor: 0, player: 18, opponent: 9 }, 'actor 0 gP<gE -> 18/9');
  assert.deepEqual({ ...selectRoP4BattleActions({ ...base, actor31d: 1, gaugePlayer: 0, gaugeEnemy: 4 }) }, { actor: 1, player: 19, opponent: 8 }, 'actor 1 gP<gE -> 19/8');
  assert.deepEqual({ ...selectRoP4BattleActions({ ...base, actor31d: 1 }) }, { actor: 1, player: 19, opponent: 9 }, 'actor 1 gP>=gE -> 19/9');
  const plan = buildRoP4BattlePlan({ w: 400, h: 240, battle: base, frame: 0 });
  const faces = plan.ops.filter((o) => o.kind === 'face');
  assert.equal(faces[0].action, 19, 'player action 19 = [0x3b2]+12');
  assert.equal(faces[1].action, 9, 'opponent action 9 = [0x39c]');
  assert.deepEqual([faces[0].def, faces[1].def], [1562, 1558], 'staged battle defs 1558..1562');
  assert.throws(() => selectRoP4BattleActions({ ...base, actor31d: 2 }), /not a battle focus/, '[0x31d]==2 is select/teardown');
});

/* ---------------- 5. fade alpha + letterbox per [0x31b] ---------------- */

test('battle: fade alpha 255-min(255,30*t) and letterbox 40-min(40,t<<3) per timer', () => {
  assert.equal(rop4BattleFadeAlpha(10), 0);
  assert.equal(rop4BattleFadeAlpha(5), 105);
  assert.equal(rop4BattleFadeAlpha(3), 165);
  assert.equal(rop4BattleFadeAlpha(0), 255);
  assert.equal(rop4BattleFadeAlpha(-1), 255, 'floor at 0');
  assert.equal(rop4BattleLetterboxBarH(10), 0);
  assert.equal(rop4BattleLetterboxBarH(4), 8);
  assert.equal(rop4BattleLetterboxBarH(0), 40);
  assert.equal(rop4BattleLetterboxBarH(-1), 40);
  const s5 = buildRoP4BattlePlan({ w: 400, h: 240, battle: synBattle({ state: 5, timer31b: 5 }), frame: 0 });
  const fade = s5.ops.find((o) => o.kind === 'fade');
  assert.equal(fade.alpha, 105);
  assert.match(fade.native, /@0x9dc1c/);
  assert.match(fade.call, /@0x89720/);
});

/* ---------------- 6. teardown offset per iteration ---------------- */

test('battle teardown (state 4): 0x3BE decrements per iteration (@0x81514)', () => {
  assert.equal(stepRoP4BattleTeardownOffset(0, 1), -1);
  assert.equal(stepRoP4BattleTeardownOffset(0, 3), -3);
  assert.equal(stepRoP4BattleTeardownOffset(2, 1), 1);
  const f0 = buildRoP4BattlePlan({ w: 400, h: 240, battle: synBattle({ state: 4, offset3BE: 0 }), frame: 0 });
  const f3 = buildRoP4BattlePlan({ w: 400, h: 240, battle: synBattle({ state: 4, offset3BE: 0 }), frame: 3 });
  const x0 = f0.ops.find((o) => o.kind === 'face' && o.combatant === 'player').x;
  const x3 = f3.ops.find((o) => o.kind === 'face' && o.combatant === 'player').x;
  assert.equal(x0, 200, 'frame 0 slide 0');
  assert.equal(x3, 200 + 4 * -3, 'frame 3 slide -3 (4*s16[0x3be])');
});

/* ---------------- 7. gauge pixels equal the gauges helper plan ---------------- */

test('battle gauge: comp 3 state param0+1, painted pixels == the gauges helper plan', async () => {
  const assets = loadAssets();
  const battle = synBattle({ state: 1, gaugePlayer: 3, gaugeEnemy: 1, param0: 5 });
  const plan = buildRoP4BattlePlan({ w: 400, h: 240, battle, frame: 0 });
  const gaugeOp = plan.ops.find((o) => o.kind === 'gauge');
  assert.equal(gaugeOp.plan.comp, 3, 'DrawBattleGauge @0x7f318 comp 3');
  assert.equal(gaugeOp.plan.state, 6, 'SetBattleGaugeMot @0x7ec98 state = param0+1');
  assert.equal(gaugeOp.plan.scalar, 75, 'reader scalar = gP/(gP+gE)*100');
  assert.equal(gaugeOp.plan.bar.budget, 162, '75% -> 162 px (the gauge-strip budget)');
  // The plan's gauge is literally the gauges helper's plan.
  const helper = planRoP4BattleGauge(battle, { w: 400, h: 240 });
  assert.equal(gaugeOp.plan.bar.budget, helper.bar.budget, 'plan gauge budget == gauges helper plan');
  assert.deepEqual({ ...gaugeOp.plan.anchor }, { ...helper.anchor });
  assert.equal(helper.bar.segments.length, helper.bar.budget, 'one 1-px segment per budget px');
  assert.equal(helper.bar.fillCount, Math.max(0, helper.bar.budget - 1));
  assert.equal(helper.bar.tailCount, 1, 'tail cap at budget-1');
  // Paint the helper's plan on a clean buffer and count the painted columns
  // (no faces in the band): the pixels equal the plan.
  const { renderAchievementBar } = await import('../src/render/rop4/achievement.js');
  const clean = blankTarget(400, 240);
  const receipt = renderAchievementBar({
    scalar: helper.scalar, total: 100, anchorX: helper.anchor.x, anchorY: helper.anchor.y,
    target: clean, fillRgba: assets.gauge.fillRgba, tailRgba: assets.gauge.tailRgba,
  });
  assert.equal(receipt.budget, helper.bar.budget);
  assert.equal(receipt.paintedPixels, helper.bar.budget * 12, 'budget * 12 disciplined gauge pixels');
  const painted = [];
  for (let x = 0; x < 400; x += 1) {
    for (let y = helper.bar.startY; y < helper.bar.startY + 12; y += 1) {
      if (clean.data[(y * 400 + x) * 4 + 3] > 127) { painted.push(x); break; }
    }
  }
  assert.equal(painted.length, helper.bar.budget, 'exactly budget columns painted by the helper');
  assert.equal(painted[0], helper.bar.startX, 'first column at the helper startX');
  assert.equal(painted[painted.length - 1], helper.bar.startX + helper.bar.budget - 1, 'tail cap at budget-1');
  // paintRoP4Battle reports the same budget for the gauge op.
  const full = blankTarget(400, 240);
  const fullReceipt = paintRoP4Battle(full, plan, assets).gauge;
  assert.equal(fullReceipt.budget, helper.bar.budget);
});

test('battle paint: faces resolve staged defs (player def 1562 action 19, opponent 1558 action 9)', () => {
  const assets = loadAssets();
  const plan = buildRoP4BattlePlan({ w: 400, h: 240, battle: synBattle({ state: 1 }), frame: 0 });
  const target = blankTarget(400, 240);
  const receipt = paintRoP4Battle(target, plan, assets);
  assert.equal(receipt.faces.length, 2, 'both faces painted');
  assert.deepEqual(
    receipt.faces.map((f) => [f.combatant, f.def, f.action, f.asset]),
    [['player', 1562, 19, 'df1526_0'], ['opponent', 1558, 9, 'df1522_0']],
  );
  assert.ok(receipt.faces.every((f) => f.paintedPixels > 0), 'staged face pixels painted');
  assert.equal(receipt.gauge.budget, plan.ops.find((o) => o.kind === 'gauge').plan.bar.budget);
  // Unstaged art fails closed by name (no def map / no pixels).
  const missing = paintRoP4Battle(blankTarget(400, 240), plan, { gauge: assets.gauge });
  assert.equal(missing.faces.length, 0);
  assert.equal(missing.gauge.budget, plan.ops.find((o) => o.kind === 'gauge').plan.bar.budget, 'gauge still paints');
  assert.ok(missing.skips.some((s) => /df1562_0|def map|not staged/.test(s.why)), 'face skip names the unstaged def');
});

test('battle paint: blank canvas scores 0 and the released state paints nothing', () => {
  const assets = loadAssets();
  const released = buildRoP4BattlePlan({ w: 400, h: 240, battle: synBattle({ state: 255 }), frame: 0 });
  const blank = blankTarget(400, 240);
  const receipt = paintRoP4Battle(blank, released, assets);
  assert.equal(receipt.painted, 0, 'released state paints 0');
  assert.equal(receipt.totalPainted, 0, 'blank canvas stays 0');
  assert.equal(receipt.ops, 0);
  const emptyPlan = buildRoP4BattlePlan({ w: 400, h: 240, battle: synBattle({ state: 255 }), frame: 0 });
  assert.equal(paintRoP4Battle(blankTarget(400, 240), emptyPlan, {}).painted, 0);
});

/* ---------------- 8. input routing (no second verdict) ---------------- */

test('battle input: comps 0x14/0x15/0x16 route to the model path, never resolveBattle', async () => {
  const U = await import('../src/ui/rop4/battle.js');
  assert.deepEqual(
    Object.values(U.ROP4_BATTLE_COMPONENT_ROUTES).map((r) => [r.comp, r.action, r.key ?? null]),
    [[0x14, 'select', null], [0x15, 'select', null], [0x16, 'key', 0x10]],
  );
  assert.equal(U.classifyRoP4BattleComponent(0x14).via, '@0x82d60');
  assert.equal(U.classifyRoP4BattleComponent(0x16).via, '@0x861f0');
  assert.equal(U.classifyRoP4BattleComponent(0x13), null, '0x13 is not a battle comp');
  const seen = [];
  const routed = U.releaseRoP4BattleComponent(0x14, { releaseComponent: (r) => { seen.push(r); return 'ok'; } });
  assert.equal(routed.handled, true);
  assert.deepEqual(seen, [{ comp: 0x14, action: 'select', via: '@0x82d60', native: 'onReleasedComponent @0x86480' }]);
  const keyOut = U.releaseRoP4BattleComponent(0x16, { key: (r) => r.key });
  assert.equal(keyOut.out, 0x10);
  // No host -> fail closed by name, and resolveBattle is never consulted.
  let resolveCalls = 0;
  assert.throws(
    () => U.releaseRoP4BattleComponent(0x15, { resolveBattle: () => { resolveCalls += 1; } }),
    /releaseComponent host required.*resolveBattle/s,
  );
  assert.equal(resolveCalls, 0, 'never a second verdict');
  assert.deepEqual({ ...U.releaseRoP4BattleComponent(0x13, {}) }, { handled: false, reason: 'unmapped-component', comp: 0x13 });
});

/* ---------------- 9. headless: scene-86 battle park -> resolveBattle ---------------- */

test('battle headless: scene-86 F0 parks at battle and resolveBattle(2) releases to the op105 select', () => {
  const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const record = scenario.byScene.get(86);
  const session = new RoP4GameSession({
    maps: [{
      id: record.id, imageId: 0, doors: [],
      functions: record.functions, conditions: record.conditions, strings: record.strings,
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.loadMap(86);
  let steps = 0;
  while (steps < 5000) {
    steps += 1;
    const wait = session.wait;
    if (wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (wait === 'showTitle') { session.advanceShowTitle(); continue; }
    if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') { session.tick(); continue; }
    break;
  }
  assert.equal(session.wait, 'battle', 'parks at the battle wait');
  // The reader sees the live battle cell (state 0) and the op60 bank.
  const model = readRoP4BattleModel(session);
  assert.equal(model.state, 0);
  assert.equal(model.playerChar, 8);
  assert.equal(model.opponentChar, 0);
  assert.equal(rop4BattlePostRenderArm(model.state), true, 'state 0 routes to DrawBattle (letterbox)');
  // The verdict is still the model's: resolveBattle(2) releases headlessly.
  session.resolveBattle(2);
  while (steps < 9000) {
    steps += 1;
    const wait = session.wait;
    if (wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (wait === 'showTitle') { session.advanceShowTitle(); continue; }
    if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') { session.tick(); continue; }
    break;
  }
  assert.equal(session.wait, 'select', 'released into the op105 entry select');
  assert.equal(session.select.opcode, 105);
  assert.equal(session.select.options.length, 2);
});

test('battle hook: compositeBattlePostRender builds + paints in one call (state 1)', () => {
  const assets = loadAssets();
  const ctx = makeCtx(400, 240);
  const hook = compositeBattlePostRender(ctx, { w: 400, h: 240, battle: synBattle({ state: 1 }), frame: 0, assets });
  assert.equal(hook.visible, true);
  assert.equal(hook.plan.via, 'BattleStart_FaceIn');
  assert.equal(hook.receipt.faces.length, 2);
  assert.ok(hook.receipt.gauge.paintedPixels > 0);
  assert.equal(hook.receipt.skips.length, 0, 'no skips with full assets');
});