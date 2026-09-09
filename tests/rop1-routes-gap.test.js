/** Pack-1 route-corpus gap assessment (STATIC ONLY — never launches a browser,
 * never runs a pack-1 lane, chain or sweep, never touches src/ or headless/).
 *
 * Pack 1's content audit reports reachability UNKNOWN because no frozen
 * step-route corpus exists. This test pins the tree-read facts behind that
 * UNKNOWN and machine-checks the deriver-shape fixture
 * (tests/fixtures/rop1-routes-gap/deriver-shape.json) against the live
 * engine constants, so the assessment cannot silently rot.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK } from '../src/game/registry.js';
import {
  CONDITION_CODE_MAX,
  FUNCTION_OPCODE_MAX,
} from '../src/game/script.js';
import {
  GameSession,
  MINIGAME_OUTCOMES,
  MINIGAME_SUCCESS_FLAGS,
  NEW_GAME_MAP_ID,
  TIMER_EVENT_BIT,
  TIMER_EVENT_CHUNK,
  TRIGGER_ENTRY,
  TRIGGER_INSPECT,
} from '../src/game/vm.js';
import { cases } from './headless/cases.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHAPE = JSON.parse(
  fs.readFileSync(join(ROOT, 'tests', 'fixtures', 'rop1-routes-gap', 'deriver-shape.json'), 'utf8'),
);

test('pack 1 HAS route-derivation machinery now — two routes, not a corpus', () => {
  // This test used to assert the machinery did not exist, and that was true for
  // as long as pack 1 proved its endings with browser chains alone. It is no
  // longer true: a static reachability deriver landed, then a freeze/replay pair
  // on top of it. The gap this file documents has NARROWED, not closed, and the
  // honest pin is the size of what exists rather than its absence.
  const fixtures = fs.readdirSync(join(ROOT, 'tests', 'fixtures'));
  assert.ok(fixtures.includes('rop1-routes'), 'tests/fixtures/rop1-routes exists');
  const files = fs.readdirSync(join(ROOT, 'tests', 'fixtures', 'rop1-routes')).sort();
  for (const name of ['chain-paths.mjs', 'derive.mjs', 'freeze.mjs', 'guards.mjs', 'lib.mjs', '_replay.mjs']) {
    assert.ok(files.includes(name), `rop1-routes keeps its ${name}`);
  }
  // The CORPUS is what pack 1 still lacks: packs 2 and 3 freeze every ending.
  // Pack 1 has exactly two, endings 2 and 3 — deliberately already
  // certifiable endings, so a mismatch means the replay is wrong rather than
  // the ending unreachable.
  assert.deepEqual(
    files.filter((n) => n.endsWith('.json')).sort(),
    ['ending-2.json', 'ending-3.json'],
    'exactly two rop1 frozen routes (endings 2, 3); the corpus is still the gap',
  );
  // A move here means another ending was frozen — the gap narrowing further,
  // not a regression. A move back toward zero would mean frozen routes were lost.
  for (const dir of ['rop2-routes', 'rop3-routes']) {
    const files = fs.readdirSync(join(ROOT, 'tests', 'fixtures', dir));
    for (const name of ['derive.mjs', 'freeze.mjs', '_replay.mjs', 'lib.mjs']) {
      assert.ok(files.includes(name), `${dir} keeps its ${name} (sibling machinery intact, untouched)`);
    }
  }
  const pkg = JSON.parse(fs.readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.scripts['rop2:regen'], 'rop2 regen script exists');
  assert.ok(pkg.scripts['rop3:regen'], 'rop3 regen script exists');
  // Still unwired, and deliberately so: adding it touches package.json, which
  // is inside the browser chains' drift watch set, so it is held as a recorded
  // one-line diff until no chain is running.
  assert.equal(pkg.scripts['rop1:regen'], undefined, 'no rop1 regen script yet: the one-line addition is held as a diff');
});

test('pack-1 engine identity pins (what a deriver would build on)', () => {
  assert.equal(ROP1_PACK.endings.count, 18, 'pack 1 has 18 endings');
  assert.equal(FUNCTION_OPCODE_MAX, 59, 'pack-1 function opcodes 0..59');
  assert.equal(CONDITION_CODE_MAX, 15, 'pack-1 condition codes 0..15');
  assert.equal(NEW_GAME_MAP_ID, 105, 'new game enters at map 105, not scene 0');
  assert.equal(TRIGGER_INSPECT, 1, 'pack-1 OK/inspect trigger is 1 (packs 2-3 use 2)');
  assert.equal(TRIGGER_ENTRY, 255, 'entry trigger 255');
  assert.equal(TIMER_EVENT_CHUNK, 11, 'pack-1 timer chunk 11 (packs differ)');
  assert.equal(TIMER_EVENT_BIT, 110, 'pack-1 timer bit 110 (packs 2-3 use 44)');
  assert.deepEqual([...MINIGAME_OUTCOMES], ['success', 'failure', 'return', 'timeout']);
  assert.equal(ROP1_PACK.minigames.maxId, 6, '7 pack-1 minigames 0..6');
  assert.deepEqual([...MINIGAME_SUCCESS_FLAGS], [104, 105, 106, 107, 108, 109, 109]);
});

test('facade verb inventory: callable verbs vs verbs a deriver must NOT assume', () => {
  const proto = GameSession.prototype;
  for (const verb of SHAPE.verbsAvailable) {
    assert.equal(typeof proto[verb], 'function', `GameSession.${verb} exists`);
  }
  assert.equal(typeof GameSession.deserialize, 'function', 'static deserialize exists (beam forking path)');
  for (const verb of SHAPE.verbsAbsent) {
    assert.equal(proto[verb], undefined, `GameSession.${verb} does NOT exist (no merge/disasm/charMenu verbs on pack 1)`);
  }
});

test('sibling transition/timer constants differ per pack (no blind port)', () => {
  assert.equal(ROP2_PACK.timer.expiryChunk, 13);
  assert.equal(ROP2_PACK.timer.expiryEventBit, 44);
  assert.equal(SHAPE.siblingContrast.rop2.transitionOpcode, 46);
  assert.equal(SHAPE.siblingContrast.rop3.transitionOpcode, 61);
  assert.equal(SHAPE.siblingContrast.rop3.timerChunk, 3);
  assert.equal(SHAPE.siblingContrast.rop1.transitionOpcode, 25);
});

test('browser-live lanes are pack 1\'s only route evidence: 18 lanes, 12 certifiable (measured)', () => {
  const laneEnding = (id) => {
    const m = /^fresh(?:-chain)?-ending(\d+)/.exec(id);
    return m ? Number(m[1]) : null;
  };
  const lanes = cases.filter((c) => laneEnding(c.id) !== null);
  assert.equal(lanes.length, 18, 'exactly 18 pack-1 ending lanes');
  assert.deepEqual(
    [...new Set(lanes.map((c) => laneEnding(c.id)))].sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
  );
  const frozen = JSON.parse(
    fs.readFileSync(join(ROOT, 'tests', 'fixtures', 'certifications', 'certified.json'), 'utf8'),
  );
  // e9ca16f61 deliberately removed pack 1's historical validation evidence:
  // certifiedEndings is gone and the fixture now holds source lane definitions
  // only. Pin that current shape rather than resurrecting the old claim.
  assert.deepEqual(Object.keys(frozen.pack1).sort(), ['laneByEnding', 'totalEndingLanes'],
    'pack1 keeps lane definitions only; historical validation claims are removed');
  assert.equal(frozen.pack1.totalEndingLanes, SHAPE.certifiableEndings.length,
    'totalEndingLanes counts the 18 certifiable lane definitions');
  assert.equal(Object.hasOwn(frozen.pack1, 'certifiedEndings'), false,
    'the removed certifiedEndings claim does not come back');
  assert.deepEqual(
    Object.keys(frozen.pack1.laneByEnding).map(Number).sort((a, b) => a - b),
    SHAPE.certifiableEndings,
  );
});

test('deriver-shape fixture matches the live engine constants', () => {
  assert.equal(SHAPE.engine.functionOpcodeMax, FUNCTION_OPCODE_MAX);
  assert.equal(SHAPE.engine.conditionCodeMax, CONDITION_CODE_MAX);
  assert.equal(SHAPE.engine.newGameMapId, NEW_GAME_MAP_ID);
  assert.equal(SHAPE.engine.triggers.inspect, TRIGGER_INSPECT);
  assert.equal(SHAPE.engine.triggers.entry, TRIGGER_ENTRY);
  assert.equal(SHAPE.engine.timer.expiryChunk, TIMER_EVENT_CHUNK);
  assert.equal(SHAPE.engine.timer.expiryBit, TIMER_EVENT_BIT);
  // This pair used to read 0 and false, and kept passing after two routes were
  // frozen — because it compared the fixture against a LITERAL, never against
  // the tree. A round-trip that compares a thing to itself proves nothing. So
  // the frozen count is now measured from disk and the fixture must agree.
  const frozenOnDisk = fs
    .readdirSync(join(ROOT, 'tests', 'fixtures', 'rop1-routes'))
    .filter((n) => /^ending-\d+\.json$/.test(n));
  assert.equal(SHAPE.routesFrozen, frozenOnDisk.length, 'fixture frozen count matches the routes actually on disk');
  assert.equal(SHAPE.routesFrozen, 2, 'honest frozen count is 2 (endings 2 and 3)');
  assert.equal(SHAPE.endingLanes, 18);
  assert.equal(SHAPE.probeAttempted, true, 'single-route probes have been attempted (endings 2 and 3 froze; E0 did not)');
});
