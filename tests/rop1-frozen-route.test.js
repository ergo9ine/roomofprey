/** Pack-1 frozen routes: TWO cold-replayable endings (ANALYSIS ONLY, no browser).
 *
 * Ending 3 ('엔딩3 [남겨진 자]') was chosen first because it is ALREADY
 * CERTIFIABLE:
 * the browser chain pins the terminal (map 107, pending gameover kind 3,
 * exact ending text), so a mismatch means the replay is wrong, not the
 * ending. Its terminal func M107/F0 hangs off the entry chunk with an EMPTY
 * pred list (see tests/rop1-static-reach.test.js method: no ladder, no
 * producer-list satisfiability claims — writer-present is NOT
 * gate-satisfiable and this route never says it is). The advisory E6-first
 * ranking was NOT followed for exactly this reason: freezing a route for an
 * ending whose terminal state is already known and pinned makes the first
 * replay self-checking.
 *
 * Ending 2 ('엔딩2 [시작되는 악몽]') was frozen second for the same reason:
 * already certifiable (chain `fresh-chain-ending2-native` pins map 110 /
 * gameover kind 3 / exact text), EMPTY first-gate pred list (M110/F1 refs
 * from entry chunk 0 with zero dominating gate preds), same 1-enter shape.
 * Its replay profile is [4,0,0] (bit 2 only) where the chain pins [6,0,0]
 * (ending-1's bit from the longer chained path) — reported, not smoothed,
 * exactly like ending 3's [8,0,0]-vs-[10,0,0] gap.
 *
 * What these prove: a fresh GameSession, driven through the legal facade
 * only, reaches each pinned terminal (gameover id 3 at map 107/110,
 * profile bit set, every other bit preserved) with per-step bank oracles.
 * What they do NOT prove: reachability of any other ending (a fact about
 * one case is not a rule about all of them).
 *
 * Headless engine code only. No browser sweep, lane or chain. No src/ edits.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeFunctionChunk } from '../src/game/script.js';
import { getSwitchEnd } from '../src/game/profile.js';
import {
  newSession, drain, bankView, loadInputs, liveHotspotIds,
  applyRouteAction, replayRoute, replayRouteDoc,
} from './fixtures/rop1-routes/_replay.mjs';
import { loadWorld, endingSites } from './fixtures/rop1-routes/lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const DOC = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop1-routes', 'ending-3.json'), 'utf8'));
const DOC2 = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop1-routes', 'ending-2.json'), 'utf8'));
const MAPS = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'public', 'assets', 'maps.json'), 'utf8'));

test('frozen doc shape: ending 3, single op54 site M107/F0@140, [opening, enter 107]', () => {
  assert.equal(DOC.ending, 3);
  assert.equal(DOC.status, 'VERIFIED-MODEL');
  assert.deepEqual([DOC.site.scene, DOC.site.funcChunk, DOC.site.byteOffset], [107, 0, 140]);
  // Independent static anchor (lib.mjs path, not the freeze path): exactly
  // one op54[3] site in the whole corpus, at the recorded address.
  const sites = loadWorld() && endingSites(loadWorld()).get(3);
  assert.equal(sites.length, 1, 'exactly one op54[3] terminal in the corpus');
  assert.deepEqual([sites[0].scene, sites[0].funcChunk, sites[0].byteOffset], [107, 0, 140]);
  // And the raw bytes agree (decoder path, third angle): op54 operand 3.
  const scene = MAPS.maps.find((m) => m.id === 107);
  const ins = decodeFunctionChunk(
    Buffer.from(scene.functions.chunks.find((c) => c.id === 0).hex, 'hex'), { mapId: 107, chunkId: 0 },
  ).find((i) => i.offset === 140);
  assert.equal(ins.opcode, 54, 'byte 140 really is op54');
  assert.equal(ins.operands[0], 3, 'op54 unlocks ending 3');
  assert.deepEqual(DOC.picks, [], 'no selects or minigames on this path');
  assert.equal(DOC.steps.length, 2, 'opening + one enter');
  assert.deepEqual(DOC.steps[1].action, { enter: 107 });
  assert.deepEqual(DOC.terminal, {
    kind: 'gameover', mapId: 107, funcChunk: 0, opOffset: 144, gameoverId: 3, profileEndings: [8, 0, 0],
  });
});

test('cold replay VERIFIES through the real gates from a fresh state', () => {
  const summary = replayRoute(3, { quiet: true });
  assert.equal(summary.status, 'VERIFIED-MODEL');
  assert.equal(summary.ending, 3);
  assert.equal(summary.finalMap, 107);
  assert.equal(summary.terminal, 'gameover id=3');
  assert.deepEqual(summary.profileBank, [8, 0, 0]);
  assert.equal(summary.inEngineTransitions, 0, 'no in-engine walk on this route');
  assert.equal(summary.facadeEnters, 1, 'the single loader enter is counted, not hidden');
});

test('replayed terminal matches the browser chain pins (map, gameover kind, exact text)', () => {
  // Chain pins (tests/rop1-chain-asserts.test.js): inspector mapId 107,
  // wait gameover, pending gameover id 3, exact text '엔딩3 [남겨진 자]'.
  const summary = replayRoute(3, { quiet: true });
  assert.equal(summary.finalMap, 107, 'terminal map == chain inspector map pin');
  assert.equal(summary.terminal, 'gameover id=3', 'pending gameover kind == chain pin');
  const strings = MAPS.maps.find((m) => m.id === 107).strings.entries;
  const sighting = strings.find((e) => e.text.includes('엔딩3 [남겨진 자]'));
  assert.ok(sighting, 'the exact chain-pinned ending text is served content of scene 107');
  // Profile honesty: bit 3 set, every other bit preserved from the empty
  // opening bank. The chain's '[10,0,0]' carries ending-1's bit from the
  // longer browser path; this route never visits ending 1, so bit 1 stays 0.
  assert.equal(getSwitchEnd({ endings: DOC.terminal.profileEndings }, 3), 1, 'ending-3 bit set');
  DOC.terminal.profileEndings.forEach((byte, i) => {
    const want = i === 0 ? 8 : 0;
    assert.equal(byte, want, `profile byte ${i}: bit 3 only, all others preserved`);
  });
});

test('forgery gate BITES (1): a fabricated door is refused, not silently ignored', () => {
  const inputs = loadInputs();
  const session = newSession(inputs);
  session.startNewGame();
  drain(session);
  assert.equal(session.mapId, 0, 'at the opening idle scene');
  assert.ok(!liveHotspotIds(session, inputs).has(99), 'door 99 is no hotspot of scene 0 (setup)');
  const before = bankView(session);
  assert.throws(
    () => applyRouteAction(session, { door: 99 }, inputs, 99, []),
    /not a live hotspot/,
    'the gate REFUSES the fabricated door',
  );
  assert.deepEqual(bankView(session), before, 'refused attempt leaves zero state change');
  // Without the gate this would be silent: the native inspect hit-tests
  // nothing and returns false with no state change — a replay that called
  // inspect directly would ACCEPT the step.
  assert.equal(session.inspect(99), false, 'raw inspect(99) silently no-ops (the facade the gate guards)');
});

test('forgery gate BITES (2): a tampered teleport step fails its bank oracle', () => {
  const tampered = JSON.parse(JSON.stringify(DOC));
  tampered.steps[1].action = { enter: 5 }; // hand-built [opening, {enter:5}] teleport
  assert.throws(
    () => replayRouteDoc(tampered, { quiet: true }),
    /bank drift/,
    'the teleported step cannot reproduce scene-107 banks',
  );
});

test('forgery gate BITES (3): an attacker with honest banks still fails the terminal', () => {
  // The strong forgery: record REAL banks for [opening, enter 5] from the
  // engine, so every step oracle passes — the terminal assertions must still
  // reject it, because scene 5 parks at idle, never at ending 3's gameover.
  const inputs = loadInputs();
  const session = newSession(inputs);
  const picks = [];
  session.startNewGame();
  drain(session, picks);
  const openingBank = bankView(session);
  session.loadMap(5);
  const boundary = drain(session, picks);
  assert.equal(boundary, 'idle', 'scene 5 parks at idle (setup: no terminal there)');
  const forged = {
    ending: 3,
    picks: [],
    openingBank,
    steps: [
      { n: 0, beforeMap: openingBank.mapId, action: { opening: true }, bank: openingBank },
      { n: 1, beforeMap: openingBank.mapId, action: { enter: 5 }, bank: bankView(session) },
    ],
    site: DOC.site,
    navigation: { navigated: false },
    terminal: DOC.terminal,
  };
  assert.throws(
    () => replayRouteDoc(forged, { quiet: true }),
    /terminal wait is null, expected gameover/,
    'honest banks cannot fake the terminal: the gameover gate bites',
  );
});

test('frozen corpus census: exactly two pack-1 frozen routes exist', () => {
  const dir = path.join(HERE, 'fixtures', 'rop1-routes');
  const frozen = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(frozen, ['ending-2.json', 'ending-3.json'], 'two frozen routes, nothing else');
  // A move here means another ending was frozen (gap narrowing) or a route
  // was lost (move back). Two routes out of 18 is still not a denominator.
});

test('frozen doc shape: ending 2, single op54 site M110/F1@81, [opening, enter 110]', () => {
  assert.equal(DOC2.ending, 2);
  assert.equal(DOC2.status, 'VERIFIED-MODEL');
  assert.deepEqual([DOC2.site.scene, DOC2.site.funcChunk, DOC2.site.byteOffset], [110, 1, 81]);
  // Independent static anchor (lib.mjs path, not the freeze path): exactly
  // one op54[2] site in the whole corpus, at the recorded address.
  const sites = loadWorld() && endingSites(loadWorld()).get(2);
  assert.equal(sites.length, 1, 'exactly one op54[2] terminal in the corpus');
  assert.deepEqual([sites[0].scene, sites[0].funcChunk, sites[0].byteOffset], [110, 1, 81]);
  // And the raw bytes agree (decoder path, third angle): op54 operand 2.
  const scene = MAPS.maps.find((m) => m.id === 110);
  const ins = decodeFunctionChunk(
    Buffer.from(scene.functions.chunks.find((c) => c.id === 1).hex, 'hex'), { mapId: 110, chunkId: 1 },
  ).find((i) => i.offset === 81);
  assert.equal(ins.opcode, 54, 'byte 81 really is op54');
  assert.equal(ins.operands[0], 2, 'op54 unlocks ending 2');
  assert.deepEqual(DOC2.picks, [], 'no selects or minigames on this path');
  assert.equal(DOC2.steps.length, 2, 'opening + one enter');
  assert.deepEqual(DOC2.steps[1].action, { enter: 110 });
  assert.deepEqual(DOC2.terminal, {
    kind: 'gameover', mapId: 110, funcChunk: 1, opOffset: 85, gameoverId: 3, profileEndings: [4, 0, 0],
  });
});

test('ending 2 cold replay VERIFIES through the real gates from a fresh state', () => {
  const summary = replayRoute(2, { quiet: true });
  assert.equal(summary.status, 'VERIFIED-MODEL');
  assert.equal(summary.ending, 2);
  assert.equal(summary.finalMap, 110);
  assert.equal(summary.terminal, 'gameover id=3');
  assert.deepEqual(summary.profileBank, [4, 0, 0]);
  assert.equal(summary.inEngineTransitions, 0, 'no in-engine walk on this route');
  assert.equal(summary.facadeEnters, 1, 'the single loader enter is counted, not hidden');
});

test('ending 2 replayed terminal matches the browser chain pins (map, gameover kind, exact text)', () => {
  // Chain pins (tests/headless/fresh-ending2-route.mjs): inspector mapId 110,
  // wait gameover, pending gameover id 3, exact text '엔딩2 [시작되는 악몽]'.
  const summary = replayRoute(2, { quiet: true });
  assert.equal(summary.finalMap, 110, 'terminal map == chain inspector map pin');
  assert.equal(summary.terminal, 'gameover id=3', 'pending gameover kind == chain pin');
  const strings = MAPS.maps.find((m) => m.id === 110).strings.entries;
  const sighting = strings.find((e) => e.text.includes('엔딩2 [시작되는 악몽]'));
  assert.ok(sighting, 'the exact chain-pinned ending text is served content of scene 110');
  // Profile honesty: bit 2 set, every other bit preserved from the empty
  // opening bank. The chain's '[6,0,0]' carries ending-1's bit from the
  // chained browser path (intermediate [2,0,0] gated BEFORE the new cycle);
  // this route starts fresh, so bit 1 stays 0. Stated, not adjusted.
  assert.equal(getSwitchEnd({ endings: DOC2.terminal.profileEndings }, 2), 1, 'ending-2 bit set');
  DOC2.terminal.profileEndings.forEach((byte, i) => {
    const want = i === 0 ? 4 : 0;
    assert.equal(byte, want, `profile byte ${i}: bit 2 only, all others preserved`);
  });
  // Path-artifact gaps, stated not smoothed: the chain's longer walk leaves
  // quest1 set, quest2 clear and the cutter retained; the 1-enter replay
  // reaches the same terminal (same map/gameover/text/bit) with quest banks
  // empty and no inventory — the entry gate is EMPTY, so none of those are
  // gate requirements.
  const stepBank = DOC2.steps[1].bank;
  assert.deepEqual(stepBank.quest, [], 'replay quest bank empty (chain pins quest1 set on its longer path)');
  assert.deepEqual(stepBank.inventory, [], 'replay inventory empty (chain retains the cutter on its longer path)');
});

test('ending 2 forgery gate BITES (1): a fabricated door is refused, not silently ignored', () => {
  const inputs = loadInputs();
  const session = newSession(inputs);
  session.startNewGame();
  drain(session);
  assert.equal(session.mapId, 0, 'at the opening idle scene');
  assert.ok(!liveHotspotIds(session, inputs).has(99), 'door 99 is no hotspot of scene 0 (setup)');
  const before = bankView(session);
  assert.throws(
    () => applyRouteAction(session, { door: 99 }, inputs, 99, []),
    /not a live hotspot/,
    'the gate REFUSES the fabricated door',
  );
  assert.deepEqual(bankView(session), before, 'refused attempt leaves zero state change');
  assert.equal(session.inspect(99), false, 'raw inspect(99) silently no-ops (the facade the gate guards)');
});

test('ending 2 forgery gate BITES (2): a tampered teleport step fails its bank oracle', () => {
  const tampered = JSON.parse(JSON.stringify(DOC2));
  tampered.steps[1].action = { enter: 5 }; // hand-built [opening, {enter:5}] teleport
  assert.throws(
    () => replayRouteDoc(tampered, { quiet: true }),
    /bank drift/,
    'the teleported step cannot reproduce scene-110 banks',
  );
});

test('ending 2 forgery gate BITES (3): an attacker with honest banks still fails the terminal', () => {
  // The strong forgery: record REAL banks for [opening, enter 5] from the
  // engine, so every step oracle passes — the terminal assertions must still
  // reject it, because scene 5 parks at idle, never at ending 2's gameover.
  const inputs = loadInputs();
  const session = newSession(inputs);
  const picks = [];
  session.startNewGame();
  drain(session, picks);
  const openingBank = bankView(session);
  session.loadMap(5);
  const boundary = drain(session, picks);
  assert.equal(boundary, 'idle', 'scene 5 parks at idle (setup: no terminal there)');
  const forged = {
    ending: 2,
    picks: [],
    openingBank,
    steps: [
      { n: 0, beforeMap: openingBank.mapId, action: { opening: true }, bank: openingBank },
      { n: 1, beforeMap: openingBank.mapId, action: { enter: 5 }, bank: bankView(session) },
    ],
    site: DOC2.site,
    navigation: { navigated: false },
    terminal: DOC2.terminal,
  };
  assert.throws(
    () => replayRouteDoc(forged, { quiet: true }),
    /terminal wait is null, expected gameover/,
    'honest banks cannot fake the terminal: the gameover gate bites',
  );
});
