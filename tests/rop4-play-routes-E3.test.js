/** RoP4 play-routes E3 (endings 20..29) — player-facing drive proofs for the
 *  real-input corridor scripts in tests/fixtures/rop4-routes/play/ending-<id>.json.
 *
 *  Bar (pack rule): nothing is ever claimed PLAYABLE unless every step is a real
 *  player verb (loadMap for the loader-frame entry, then dispatchEvent trigger 2
 *  for a tap, respondSelect/respondRoute, advanceDialogue, dismissItemPopup,
 *  resolveQte, the inventory verbs, the door walk) AND the drive lands the
 *  op111[N] ending effect with the profile end-bit set. NO bank writer and NO
 *  guard-satisfier facade is ever used to make a route walk — a route that needs
 *  one is reported GUARD-HELD, exactly as the corridor consumes it.
 *
 *  Node-only, by name (`node --test tests/rop4-play-routes-E3.test.js`). No
 *  browser, no image is ever opened.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { doorsOf, zonesOf, colAniOf } from '../src/game/rop4/mapfile4.js';
import { resolveEvtIdx } from '../src/game/rop4/events4.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { getSwitchEnd } from '../src/game/profile.js';
import { ROP4_ENDING_LAYOUT } from '../src/game/rop4/state4.js';
import { getSwitchEvent } from '../src/game/state.js';
import {
  loadReplayScenario,
  freshReplaySession,
  drainSession,
  replayEnding,
} from './fixtures/rop4-routes/_replay.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(p, 'utf8');
const PLAY = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes', 'play');
const FROZEN = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes');
const play = (id) => JSON.parse(read(path.join(PLAY, `ending-${id}.json`)));
const frozen = (id) => JSON.parse(read(path.join(FROZEN, `ending-${id}.json`)));

// ---- committed-parser measurement (pure, byte-derived) --------------------

const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const manifest = JSON.parse(read(R4MAN));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const readRec = (name) => new Uint8Array(fs.readFileSync(
  path.join(R4REC, `${String(byName.get(name).index).padStart(4, '0')}-${byName.get(name).hash}.bin`),
));
const maps = new Map();
for (let aid = 0; aid <= 171; aid += 1) {
  try { maps.set(aid, decodeRoP4MapFile(readRec(`df${aid}_0`), { name: `df${aid}_0` })); } catch { /* unused map */ }
}
const scenario = loadRoP4Scenario(JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const reach2 = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json')));
const draining = new Set([...(reach2.endingAndDraining?.scenes ?? []), 23, 60, 154]);

const hexBytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const s16le = (lo, hi) => { const w = (lo & 0xff) | ((hi & 0xff) << 8); return w > 32767 ? w - 65536 : w; };

function funcIns(record, funcId) {
  const ch = record.functions.chunks.find((c) => c.id === funcId);
  if (!ch || !ch.hex) return [];
  return decodeRoP4Function(ch.hex, { mapId: record.id, chunkId: funcId });
}

/** Every op of `opcode` in the scene, as {func, offset, operands}. */
function opSites(record, opcode) {
  const out = [];
  for (const ch of record.functions.chunks) {
    let ins;
    try { ins = decodeRoP4Function(ch.hex, { mapId: record.id, chunkId: ch.id }); } catch { continue; }
    for (const i of ins) if (i.opcode === opcode) out.push({ func: ch.id, offset: i.offset, operands: Array.from(i.operands) });
  }
  return out;
}

/** Conds a real finger tap can dispatch in a scene: {cond -> [placement...]}. */
function tapConds(record) {
  const map = maps.get(record.header.mapFile);
  const out = new Map();
  if (!map) return out;
  for (const [kind, list] of [['door', doorsOf(map)], ['zone', zonesOf(map)], ['colAni', colAniOf(map)]]) {
    list.forEach((p, i) => {
      if (p.evtIdx == null) return;
      const r = resolveEvtIdx(record, p.evtIdx);
      if (r.status !== 'chunk') return;
      if (!out.has(r.condId)) out.set(r.condId, []);
      out.get(r.condId).push({ kind, index: i, evtIdx: p.evtIdx, x: p.x, y: p.y });
    });
  }
  return out;
}

/** Dynamic re-dispatch producers of a cond inside a scene: op35[event]. */
function op35Producers(record, cond) {
  return opSites(record, 35).filter((x) => x.operands[0] === cond);
}

/** Which event-switch ids a scene's op112 writers set (non-zero value). */
function op112Written(record) {
  const out = new Map();
  for (const x of opSites(record, 112)) {
    if (x.operands.length >= 3 && x.operands[2] !== 0) {
      const id = s16le(x.operands[0], x.operands[1]);
      if (!out.has(id)) out.set(id, []);
      out.get(id).push(`F${x.func}@${x.offset}`);
    }
  }
  return out;
}

function condRefs(record, cond) {
  const ch = record.conditions.chunks.find((c) => c.id === cond);
  if (!ch || !ch.hex) return null;
  try {
    const nodes = parseRoP4ConditionChunk(hexBytes(ch.hex), record.functions.chunks.length,
      { mapId: record.id, chunkId: cond }, ROP4_GEOMETRY);
    const f = [];
    const walk = (l) => { for (const n of l) { if (n.kind === 'func') f.push(n.id); else if (n.kind === 'branch') n.branches.forEach(walk); } };
    walk(nodes);
    return f;
  } catch { return null; }
}

/** Prove the recorded op111[N] site decodes bytes-in-chunk at the offset. */
function assertSite(id) {
  const s = frozen(id).site;
  const record = s.bank === 'scene' ? scenario.byScene.get(s.scene) : scenario.bySystem.get(s.asset);
  assert.ok(record, `E${id}: site bank present`);
  const chunk = record.functions.chunks.find((c) => c.id === s.funcChunk);
  assert.ok(chunk, `E${id}: F${s.funcChunk} present`);
  assert.equal(chunk.hex.slice(s.byteOffset * 2, s.byteOffset * 2 + 4), s.rawHex, `E${id}: raw bytes at the site`);
  const hit = funcIns(record, s.funcChunk).find((i) => i.offset === s.byteOffset);
  assert.ok(hit && hit.opcode === 111 && hit.operands[0] === id, `E${id}: op111[${id}] decoded at the site`);
}

function freshLog() {
  return { ticks: 0, dialogues: 0, popups: 0, selects: [], routes: [], showTitles: 0, itemPopups: 0, minigames: [], qtes: [], battles: [], gameovers: 0, credits: 0, battleChecks: 0 };
}

// ---- format + honesty lock ------------------------------------------------

test('E3 play scripts: valid format, statuses in range, no PLAYABLE claimed', () => {
  for (let id = 20; id <= 29; id += 1) {
    const p = play(id);
    assert.equal(p.ending, id, `E${id}: ending field`);
    assert.equal(p.source, `ending-${id}.json`, `E${id}: source points at the frozen corpus`);
    assert.ok(['PLAYABLE', 'GUARD-HELD', 'NOT-DERIVED'].includes(p.status), `E${id}: status is one of the three`);
    assert.notEqual(p.status, 'PLAYABLE', `E${id}: none of the 20..29 routes is a clean real-input walk; do not overclaim`);
    const f = frozen(id);
    assert.equal(p.corpusStatus, f.status === 'VERIFIED-STATIC' ? 'VERIFIED-STATIC' : 'NOT-DERIVED', `E${id}: corpusStatus tracks the frozen fixture`);
    if (f.status === 'NOT-DERIVED') {
      assert.equal(p.status, 'NOT-DERIVED', `E${id}: a NOT-DERIVED site stays NOT-DERIVED in the play script`);
      assert.deepEqual(p.steps, [], `E${id}: NOT-DERIVED carries no steps`);
      assert.equal(p.terminal, null, `E${id}: NOT-DERIVED carries no terminal`);
      continue;
    }
    assert.equal(p.status, 'GUARD-HELD', `E${id}: derived site but not real-input playable -> GUARD-HELD`);
    for (const step of p.steps) {
      assert.ok(step.at && step.act && step.target && step.evidence, `E${id}: every step carries at/act/target/evidence`);
    }
    for (const g of p.guards) {
      assert.ok(['item', 'keyword', 'switch', 'situ', 'timer'].includes(g.kind), `E${id}: guard kind`);
      assert.ok(g.id && g.satisfiedBy && g.evidence, `E${id}: guard carries id/satisfiedBy/evidence`);
    }
    assert.ok(p.terminal && ['quicksave', 'gameover', 'credits'].includes(p.terminal.presentation), `E${id}: terminal presentation`);
    assert.ok(Array.isArray(p.unresolved) && p.unresolved.length > 0, `E${id}: GUARD-HELD names what blocks it`);
  }
});

// ---- 22..25 NOT-DERIVED ---------------------------------------------------

test('E22/E23/E24/E25: NOT-DERIVED sites stand in dark scenes (161/88)', () => {
  assert.equal(play(22).status, 'NOT-DERIVED');
  for (const [id, scene] of [[22, 161], [23, 88], [24, 88], [25, 88]]) {
    assert.deepEqual(frozen(id).scenes, [scene], `E${id}: frozen marker names dark scene ${scene}`);
    assert.ok(!draining.has(scene), `E${id}: scene ${scene} stays dark (never reaches+drains)`);
    assert.match(play(id).unresolved.join(' '), /dark scene/, `E${id}: play script states the dark-scene blocker`);
  }
});

// ---- 20 / 21: scene 86, unconditional gate, NO producing dispatch ---------

for (const [id, cond, chunk, offset, raw] of [[20, 20, 2, 112, '6f14'], [21, 5, 1, 281, '6f15']]) {
  test(`E${id}: arrival cond ${cond} in scene 86 has no player producer (missing dispatch)`, () => {
    assertSite(id);
    assert.equal(frozen(id).gate.condChunk, cond, `E${id}: frozen gate is cond ${cond}`);
    assert.equal(frozen(id).site.funcChunk, chunk);
    assert.equal(frozen(id).site.byteOffset, offset);
    assert.equal(frozen(id).site.rawHex, raw);
    const rec = scenario.byScene.get(86);
    assert.equal(rec.header.mapFile, 68, `E${id}: scene 86 rides map 68`);
    assert.equal(tapConds(rec).size, 0, `E${id}: map 68 has zero tap surface (no door/zone/colAni resolves a cond)`);
    assert.ok(!tapConds(rec).has(cond), `E${id}: no placement tap dispatches cond ${cond}`);
    assert.deepEqual(op35Producers(rec, cond), [], `E${id}: no op35[${cond}] re-dispatch in scene 86`);
    const r = replayEnding(id, { satisfy: false, scenario });
    assert.deepEqual(r.titleReturn, { type: 'titleReturn', mapId: 86, due: true }, `E${id}: scene 86 entry terminates at op39 titleReturn`);
    if (id === 20) {
      assert.equal(r.status, 'ARRIVED', `E20: entry battle bar-0 chain arrives at F2@112 (${r.detail})`);
    } else {
      // On bar-0 entry drain, F0 -> F5 -> F7 -> BattleEnd(20) -> C20 -> F2 terminates
      // the GameFrame at ending 20's op39 ChangeFrame(1, 0) before C5 can run; prove
      // the C5 -> F1@281 terminal chain on a fresh boundary session instead of
      // erasing pendingRequest on the terminated session.
      assert.equal(r.status, 'ENTRY-TITLE-RETURN', `E21: bar-0 entry terminates at ending 20's op39 (${r.detail})`);
      const session = freshReplaySession(scenario);
      const log = freshLog();
      session.loadMap(86);
      session.funcQueue.length = 0;
      session.wait = null;
      assert.equal(session.dispatchEvent(2, 5), true, 'E21 boundary: C5 dispatches on live scene-86 session');
      assert.equal(drainSession(session, log).stopped, 'idle', 'E21 boundary: C5 -> F1 drains to idle');
      assert.equal(getSwitchEnd(session.profile, 21, ROP4_ENDING_LAYOUT), 1, 'E21 boundary: C5 -> F1 unlocks end-bit 21');
      assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 86, due: true }, 'E21 boundary: F1 ends at op39 titleReturn');
    }
  });
}

// ---- 27: scene 112, op35[27] host conds 26/29 are themselves unproduced ---

test('E27: cond 27 is op35-only (nested chain), never a tap cell, and no player tap sweep reaches it', () => {
  assertSite(27);
  assert.equal(frozen(27).gate.condChunk, 27);
  assert.equal(frozen(27).guardClass, 'unconditional', 'E27: the blocker is dispatch reach, not a state guard');
  const rec = scenario.byScene.get(112);
  const t = tapConds(rec);
  assert.ok(!t.has(27), 'E27: cond 27 is not a tap cell (no direct finger producer)');
  const hosts = op35Producers(rec, 27);
  assert.ok(hosts.length > 0, 'E27: cond 27 is produced only via op35[27] re-dispatch');
  // Each op35[27] host func is reached through a cond that is itself not a tap
  // cell and not directly op35-reachable from the entry/tap surface -> the whole
  // chain is a nested op35 cascade (e.g. F10 op35[26] -> cond 26 -> F31 op35[27]),
  // never grounded in a plain tap. A full sweep of every real tap cell must
  // therefore unlock nothing.
  const session = freshReplaySession(scenario);
  const log = freshLog();
  session.loadMap(112);
  assert.equal(drainSession(session, log).stopped, 'idle', 'E27: scene 112 loader-frame entry drains to idle');
  for (const evt of new Set([...t.values()].flat().map((c) => c.evtIdx))) {
    try { if (session.dispatchEvent(2, evt) === true) drainSession(session, log); } catch { /* busy park */ }
  }
  assert.equal(getSwitchEnd(session.profile, 27, ROP4_ENDING_LAYOUT), 0, 'E27: a full player-tap sweep of scene 112 unlocks no end-bit');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 27), 'E27: no op111[27] ending effect under player taps');
  const r = replayEnding(27, { satisfy: false, scenario });
  assert.equal(r.status, 'ARRIVED', `E27: the terminal chain does arrive on a facade cond-27 dispatch (${r.detail}) -> the blocker is the ungrounded op35 producer chain, not the run`);
});

// ---- 28: scene 113, cond 3 unproduced + door-into-113 guard has no writer --

test('E28: arrival cond 3 unproduced and the 112->113 door guard switch 876 has no op112 writer', () => {
  assertSite(28);
  assert.equal(frozen(28).gate.condChunk, 3);
  const rec = scenario.byScene.get(113);
  const t = tapConds(rec);
  assert.ok(!t.has(3), 'E28: cond 3 is not a tap cell');
  assert.deepEqual(op35Producers(rec, 3), [], 'E28: no op35[3] re-dispatch');
  assert.deepEqual(condRefs(rec, 3), [5, 6, 5], 'E28: cond 3 references the site func F5 (plus F6)');
  // the door into 113 is guarded by defaultSwTriple(108:3)=876; no op112 writes 876 anywhere.
  let writerFound = false;
  for (const [, scene] of scenario.byScene) if (op112Written(scene).has(876)) writerFound = true;
  assert.ok(!writerFound, 'E28: event switch 876 has no op112 producer corpus-wide');
  const r = replayEnding(28, { satisfy: false, scenario });
  assert.equal(r.status, 'ARRIVED', `E28: chain arrives on a facade dispatch (${r.detail}) -> blockers are the unproduced cond 3 and the 876 door guard`);
});

// ---- 26: scene 91, op35[30] arrival dispatchable but guard switches hold ---

test('E26: arrival is player-dispatchable via op35[30] but the 789/790/791 guard never latches on a fresh bank', () => {
  assertSite(26);
  assert.equal(frozen(26).gate.condChunk, 30);
  const rec = scenario.byScene.get(91);
  const t = tapConds(rec);
  assert.ok(!t.has(30), 'E26: cond 30 is not itself a tap cell');
  const hosts = op35Producers(rec, 30);
  assert.ok(hosts.length > 0, 'E26: cond 30 is produced via op35[30]');
  const hostFuncs = new Set(hosts.map((h) => h.func));
  const hostConds = rec.conditions.chunks.map((c) => c.id)
    .filter((cid) => { const refs = condRefs(rec, cid); return refs && refs.some((r) => hostFuncs.has(r)) && t.has(cid); });
  assert.ok(hostConds.length > 0, 'E26: an op35[30] host cond is a real tap cell (arrival is dispatchable by a finger tap)');
  // the guard: op112 writers of 789/790/791 exist in-scene but their arms do not
  // fire on a fresh bank -> the switches stay 0 and cond 30 routes the wrong func.
  const writers = op112Written(rec);
  for (const id of [789, 790, 791]) assert.ok(writers.has(id), `E26: op112 writes event switch ${id} somewhere in scene 91`);
  const unsatisfied = replayEnding(26, { satisfy: false, scenario });
  assert.equal(unsatisfied.status, 'WRONG-CHUNK', `E26: with no guard satisfaction the arrival routes the wrong func (${unsatisfied.detail})`);
  // and drive the whole thing with player verbs only (no bank writer): tap the
  // three writer conds then the arrival host; switches must stay 0, no ending.
  const session = freshReplaySession(scenario);
  const log = freshLog();
  session.loadMap(91);
  assert.equal(drainSession(session, log).stopped, 'idle', 'E26: scene 91 loader-frame entry drains to idle');
  for (const evt of [12, 13, 14, 11]) {
    assert.equal(session.dispatchEvent(2, evt), true, `E26: tap verb dispatchEvent(2,${evt}) fires`);
    assert.equal(drainSession(session, log).stopped, 'idle', `E26: after tap evt ${evt} the drain settles`);
  }
  for (const id of [789, 790, 791]) assert.equal(getSwitchEvent(session.game, id), 0, `E26: tap sweep left event switch ${id} at 0 (writer arms do not fire on a fresh bank)`);
  assert.equal(getSwitchEnd(session.profile, 26, ROP4_ENDING_LAYOUT), 0, 'E26: no profile end-bit -> route is GUARD-HELD, not player-walkable');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 26), 'E26: no op111[26] ending effect under player verbs');
});

// ---- 29: scene 132, real tap cell but item-use + switch 987 hold the gate --

test('E29: arrival cond 11 is a real tap cell but useItemEq[97] + switch 987 hold the gate (routes F17)', () => {
  assertSite(29);
  assert.equal(frozen(29).gate.condChunk, 11);
  const rec = scenario.byScene.get(132);
  const t = tapConds(rec);
  assert.ok(t.has(11), 'E29: cond 11 has a genuine tap cell (the arrival is player-dispatchable)');
  assert.ok(t.get(11).some((c) => c.kind === 'zone' && c.x === 79 && c.y === 91), 'E29: zone cell @(79,91) resolves to evt 11');
  assert.ok(t.get(11).some((c) => c.kind === 'colAni' && c.x === 98 && c.y === 100), 'E29: colAni cell @(98,100) resolves to evt 11');
  // the gate preds
  const gate = frozen(29).steps.find((s) => s.dispatch !== undefined).gate.map((g) => g.name);
  assert.deepEqual(gate, ['useItemEq', 'defaultSwTriple'], 'E29: gate is item-use + event switch');
  // item 97 is granted in-scene (op48) and switch 987 has op112 writers (behind un-fired arms)
  const op48 = opSites(rec, 48).filter((x) => x.operands[0] === 97);
  assert.ok(op48.length > 0, 'E29: item 97 granted by op48 SetItemScript in scene 132');
  assert.ok(op112Written(rec).has(987), 'E29: op112 writes event switch 987 in scene 132');
  const unsatisfied = replayEnding(29, { satisfy: false, scenario });
  assert.equal(unsatisfied.status, 'WRONG-CHUNK', `E29: fresh-bank tap of the real cell routes the wrong func (${unsatisfied.detail})`);
  // drive the arrival with player verbs only: tapping evt 11 on a fresh bank must
  // queue F17, not the site F22, and unlock nothing.
  const session = freshReplaySession(scenario);
  const log = freshLog();
  session.loadMap(132);
  assert.equal(drainSession(session, log).stopped, 'idle', 'E29: scene 132 loader-frame entry drains to idle');
  assert.equal(session.dispatchEvent(2, 11), true, 'E29: tap verb dispatchEvent(2,11) fires (real producing cell)');
  assert.ok(session.funcQueue.map((e) => e.id).includes(17), 'E29: unsatisfied arrival queues F17 (gate arm), not the site F22');
  assert.ok(!session.funcQueue.map((e) => e.id).includes(22), 'E29: the site F22 is not reachable while the gate holds');
  drainSession(session, log);
  assert.equal(getSwitchEnd(session.profile, 29, ROP4_ENDING_LAYOUT), 0, 'E29: no profile end-bit under player verbs -> GUARD-HELD');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 29), 'E29: no op111[29] ending effect under player verbs');
});

// ---- cross-check: E20/21/27/28 sit in a scene whose entry rides a guarded door
test('E3 entry legs: the scene-86/112/113/132 in-doors are cursorTypeEq[1]-guarded (item cursor)', () => {
  const graph = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json')));
  const doorGuard = (target) => graph.edges.filter((e) => e.target === target && e.guarded);
  // scene 86 entered from 85 (door1/colAni2 evt 9) guarded cursorTypeEq(1)
  assert.ok(doorGuard(86).every((e) => e.guards.some((g) => g.name === 'cursorTypeEq')), 'E20/E21: in-door into 86 guarded by item-use cursor');
  assert.ok(doorGuard(112).every((e) => e.guards.some((g) => g.name === 'cursorTypeEq')), 'E27: in-door into 112 guarded by item-use cursor');
  assert.ok(doorGuard(132).every((e) => e.guards.some((g) => g.name === 'cursorTypeEq')), 'E29: in-door into 132 guarded by item-use cursor');
  // scene 113 in-door (from 112) additionally guarded by defaultSwTriple(108:3)
  assert.ok(doorGuard(113).some((e) => e.guards.some((g) => g.name === 'defaultSwTriple')), 'E28: in-door into 113 carries a switch guard');
});
