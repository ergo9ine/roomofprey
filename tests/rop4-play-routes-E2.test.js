/** RoP4 play-routes E2 (endings 10..19) — player-facing drive proofs for the
 *  real-input corridor scripts in tests/fixtures/rop4-routes/play/ending-<id>.json.
 *
 *  Bar (pack rule): nothing is claimed PLAYABLE unless EVERY step is a real
 *  player verb (loadMap for the loader-frame entry, then dispatchEvent trigger 2
 *  for a tap, respondRoute/respondSelect, advanceDialogue, dismissItemPopup,
 *  resolveQte through the product verdict, resolveGameOver through the product
 *  gameover lane, the inventory verbs, the door walk) AND the drive lands the
 *  op111[N] ending effect with the profile end-bit set. NO bank writer and NO
 *  guard-satisfier facade is used to make a route walk — the whole range is
 *  GUARD-HELD because every site scene sits behind the scene-1 corridor door,
 *  whose grounding guard (useItemEq of item 4 — zero granters corpus-wide) is
 *  measured dead. The six UNLOCKING site legs (12, 13, 15, 16, 17, 18) prove
 *  that once the corridor job stands the player at the named scene, the script's
 *  remaining steps are real input, end to end, with zero facades.
 *
 *  Node-only, by name (`node --test tests/rop4-play-routes-E2.test.js`). No
 *  browser, no image is ever opened.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeRoP4Function } from '../src/game/rop4/scenario.js';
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
  replayEnding,
} from './fixtures/rop4-routes/_replay.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(p, 'utf8');
const PLAY = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes', 'play');
const FROZEN = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes');
const play = (id) => JSON.parse(read(path.join(PLAY, `ending-${id}.json`)));
const frozen = (id) => JSON.parse(read(path.join(FROZEN, `ending-${id}.json`)));
const IDS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

// ---- committed-parser measurement (pure, byte-derived) ---------------------

const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const manifest = JSON.parse(read(R4MAN));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const readRec = (name) => new Uint8Array(fs.readFileSync(
  path.join(R4REC, `${String(byName.get(name).index).padStart(4, '0')}-${byName.get(name).hash}.bin`),
));
const mapFiles = new Map();
for (let aid = 0; aid <= 171; aid += 1) {
  try { mapFiles.set(aid, decodeRoP4MapFile(readRec(`df${aid}_0`), { name: `df${aid}_0` })); } catch { /* unused map */ }
}
const scenario = loadReplayScenario();
const hexBytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const s16le = (lo, hi) => { const w = (lo & 0xff) | ((hi & 0xff) << 8); return w > 32767 ? w - 65536 : w; };

function funcIns(record, funcId) {
  const ch = record.functions.chunks.find((c) => c.id === funcId);
  if (!ch || !ch.hex) return [];
  return decodeRoP4Function(ch.hex, { mapId: record.id, chunkId: funcId });
}
function opSites(record, opcode) {
  const out = [];
  for (const ch of record.functions.chunks) {
    let ins;
    try { ins = decodeRoP4Function(ch.hex, { mapId: record.id, chunkId: ch.id }); } catch { continue; }
    for (const i of ins) if (i.opcode === opcode) out.push({ func: ch.id, offset: i.offset, operands: Array.from(i.operands) });
  }
  return out;
}
/** Conds a real finger tap can dispatch in a scene (placement evtIdx -> cond). */
function tapConds(record) {
  const map = mapFiles.get(record.header?.mapFile);
  const out = new Map();
  if (!map) return out;
  for (const [kind, list] of [['door', doorsOf(map)], ['zone', zonesOf(map)], ['colAni', colAniOf(map)]]) {
    list.forEach((p, index) => {
      if (p.evtIdx == null) return;
      const r = resolveEvtIdx(record, p.evtIdx);
      if (r.status !== 'chunk') return;
      if (!out.has(r.condId)) out.set(r.condId, []);
      out.get(r.condId).push({ kind, index, evtIdx: p.evtIdx, x: p.x, y: p.y });
    });
  }
  return out;
}
/** Arms of a cond chunk: ordered {guards, func} with branch-local preds. */
function condArms(record, condChunk) {
  const ch = record.conditions.chunks.find((c) => c.id === condChunk);
  if (!ch || !ch.hex) return null;
  let nodes;
  try {
    nodes = parseRoP4ConditionChunk(hexBytes(ch.hex), record.functions.chunks.length,
      { mapId: record.id, chunkId: condChunk }, ROP4_GEOMETRY);
  } catch { return null; }
  const arms = [];
  const walk = (list, preds) => {
    for (const n of list) {
      if (n.kind === 'func') arms.push({ guards: preds.map((p) => ({ code: p.code, operands: Array.from(p.operands) })), func: n.id });
      else if (n.kind === 'cond') preds.push(n);
      else if (n.kind === 'branch') for (const b of n.branches) walk(b, preds.slice());
    }
  };
  walk(nodes, []);
  return arms;
}
/** Corpus-wide op112 writers of an event id (non-zero value), 'scene N'/'system N' tags. */
function eventWriters(id) {
  const out = [];
  const scan = (record, tag) => {
    for (const ch of record.functions.chunks) {
      for (const i of opSites(record, 112)) {
        if (i.func !== ch.id) continue;
        if (s16le(i.operands[0], i.operands[1]) === id && i.operands[2] !== 0) out.push(`${tag}F${ch.id}@${i.offset}`);
      }
    }
  };
  for (const [sid, rec] of scenario.byScene) scan(rec, `s${sid}`);
  for (const [bid, rec] of scenario.bySystem) scan(rec, `b${bid}`);
  return out;
}
function itemGranters(item) {
  const out = [];
  const scan = (record, tag) => {
    for (const ch of record.functions.chunks) {
      for (const op of [48, 49]) {
        for (const i of opSites(record, op)) {
          if (i.func !== ch.id) continue;
          if (i.operands[0] === item) out.push(`${tag}F${ch.id}@${i.offset}`);
        }
      }
    }
  };
  for (const [sid, rec] of scenario.byScene) scan(rec, `s${sid}`);
  for (const [bid, rec] of scenario.bySystem) scan(rec, `b${bid}`);
  return out;
}
function funcReferrers(record, funcId) {
  const out = [];
  for (const ch of record.conditions.chunks) {
    const arms = condArms(record, ch.id) || [];
    for (const a of arms) if (a.func === funcId) {
      out.push({ cond: ch.id, guards: a.guards.map((g) => ({ code: g.code, operands: g.operands })) });
    }
  }
  return out;
}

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

// ---- player-verb drive (no facades): a pump that STOPS at decision parks ---

const PARKS = new Set(['select', 'route', 'qte', 'minigame', 'gameover', 'credits']);
/** Pump to the next decision park (or idle). Dialogue/popup/showTitle/itemPopup
 *  release through their host seams (the product tap lane's releases); yields/
 *  delays/tone/cutin tick. Returns the park name, or null at idle. Throws are
 *  returned as 'halt:<message>' evidence, never swallowed. */
export function pumpToPark(session, rec = {}, limit = 9000) {
  let steps = 0;
  for (;;) {
    if (session.error) return `halt:${session.error.message}`;
    const snap = session.snapshot();
    const queueEmpty = (snap.queue ?? []).length === 0;
    if (snap.wait === null && queueEmpty && session.pendingMapId == null && session.rop4PendingGoto == null) return null;
    if (--steps >= limit) return 'stall';
    const w = snap.wait;
    try {
      if (w === 'dialogue') { session.advanceDialogue(); rec.dialogues = (rec.dialogues ?? 0) + 1; }
      else if (w === 'popup') { session.dismissPopup(); rec.popups = (rec.popups ?? 0) + 1; }
      else if (w === 'itemPopup') { session.dismissItemPopup(); rec.itemPopups = (rec.itemPopups ?? 0) + 1; }
      else if (w === 'showTitle') { session.advanceShowTitle(); rec.showTitles = (rec.showTitles ?? 0) + 1; }
      else if (PARKS.has(w)) return w;
      else session.tick();
    } catch (e) {
      return `halt:${e?.message ?? String(e)}`;
    }
  }
}

/** Resolve every decision park with a deterministic REAL choice (bar 0 /
 *  verdict / gameover tap) so sweeps never leave the VM busy; records parks. */
function settle(session, seen) {
  for (let guard = 0; guard < 64; guard += 1) {
    const park = pumpToPark(session, {});
    if (park === null) return;
    if (typeof park === 'string' && park.startsWith('halt')) assert.fail(`sweep: VM halted (${park})`);
    seen.push(park);
    if (park === 'select') session.respondSelect(0);
    else if (park === 'route') session.respondRoute(0);
    else if (park === 'qte') session.resolveQte(true);
    else if (park === 'minigame') session.resolveMinigame(true);
    else if (park === 'gameover') session.resolveGameOver();
    else if (park === 'credits') session.resolveCredits();
    else assert.fail(`sweep: unknown park ${park}`);
  }
  assert.fail('sweep: park loop exceeded 64 releases');
}

function step(session, action, at) {
  try {
    if (action.tap !== undefined) {
      const ok = session.dispatchEvent(2, action.tap);
      if (ok !== true) return 'no-dispatch';
    } else if (action.select !== undefined) session.respondSelect(action.select);
    else if (action.route !== undefined) session.respondRoute(action.route);
    else if (action.qte !== undefined) session.resolveQte(action.qte === 'win');
    else if (action.gameover !== undefined) session.resolveGameOver();
    else if (action.use !== undefined) session.useItemSlot(action.use);
    else throw new Error(`unknown action ${JSON.stringify(action)}`);
  } catch (e) {
    assert.fail(`${at}: verb threw ${e?.message ?? e}`);
  }
  return pumpToPark(session, {});
}

/** The proven title->scene-1 corridor (player verbs only), fresh session. */
function corridorToScene1() {
  const session = freshReplaySession(scenario);
  session.loadMap(0);
  let park = pumpToPark(session, {});
  assert.equal(park, null, 'corridor: the boot chain (0 -> 163) settles to idle without decisions');
  assert.equal(session.mapId, 163, 'corridor: fresh newgame lands the boot room 163');
  for (const c of [6, 8, 9]) {
    assert.equal(step(session, { tap: c }, `ladder tap cond ${c}`), null, `corridor: ladder tap cond ${c} drains to idle on 163`);
  }
  park = step(session, { tap: 10 }, 'exit tap cond 10');
  assert.equal(park, 'route', 'corridor: the exit tap chains 163 -> 176 -> 28 and parks the op41 route menu');
  const route = session.route;
  assert.equal(route.routeId, 0, 'corridor: scene 28 parks route row 0');
  assert.deepEqual([...route.dsts], [1], 'corridor: route row 0 dst is [1]');
  park = step(session, { route: 0 }, 'route bar 0');
  assert.equal(park, null, 'corridor: the route answer -> c1 -> F1 -> op80[1] settles to idle');
  assert.equal(session.mapId, 1, 'corridor: the walk holds on scene 1');
  const trans = session.effects.filter((e) => e.type === 'transition').map((e) => `${e.mapId}->${e.targetMapId}`);
  assert.deepEqual(trans, ['0->163', '163->176', '176->28', '28->1'], 'corridor: exact transition chain');
  return session;
}

// ---- format + honesty lock -------------------------------------------------

test('E2 play scripts: valid format, all GUARD-HELD, terminals mirror the frozen sites', () => {
  for (const id of IDS) {
    const p = play(id);
    const f = frozen(id);
    assert.equal(p.ending, id, `E${id}: ending field`);
    assert.equal(p.source, `ending-${id}.json`, `E${id}: source points at the frozen fixture`);
    assert.ok(['PLAYABLE', 'GUARD-HELD', 'NOT-DERIVED'].includes(p.status), `E${id}: status`);
    assert.notEqual(p.status, 'PLAYABLE', `E${id}: the scene-1 door is sealed (item 4 has no granter) - no clean real-input walk exists, do not overclaim`);
    assert.equal(p.corpusStatus, f.status, `E${id}: corpusStatus tracks the frozen fixture`);
    assert.equal(p.status, 'GUARD-HELD', `E${id}: derived site behind the sealed door -> GUARD-HELD`);
    for (const s of p.steps) {
      assert.ok(s.at && s.act && s.target && s.expect && s.evidence, `E${id}: every step carries at/act/target/expect/evidence`);
      assert.ok(/^(title|scene:.+|wait:.+)$/.test(s.at), `E${id}: step at-form (${s.at})`);
      assert.ok(['newgame', 'continue', 'tap', 'key', 'route', 'select', 'advance', 'dismiss', 'qte', 'minigame', 'item-use', 'notebook', 'walk'].includes(s.act), `E${id}: step act (${s.act})`);
    }
    for (const g of p.guards) {
      assert.ok(['item', 'keyword', 'switch', 'situ', 'timer'].includes(g.kind), `E${id}: guard kind (${g.kind})`);
      assert.ok(g.id && g.satisfiedBy && g.evidence, `E${id}: guard carries id/satisfiedBy/evidence`);
    }
    assert.deepEqual(p.terminal.site, f.site, `E${id}: terminal.site equals the frozen site`);
    assert.ok(['quicksave', 'gameover', 'credits'].includes(p.terminal.presentation), `E${id}: terminal presentation`);
    assert.equal(p.terminal.returnBy, 'state', `E${id}: returnBy`);
    assert.ok(Array.isArray(p.unresolved) && p.unresolved.length > 0, `E${id}: GUARD-HELD names what blocks it`);
    const door = p.steps.find((s) => s.act === 'tap' && s.target?.cond === 11 && s.target?.site === 'scene:1');
    assert.ok(door, `E${id}: script carries the scene-1 door step (the blocking guard)`);
    assert.ok(p.steps[0].act === 'newgame' && p.steps[0].at === 'title', `E${id}: script starts at the title`);
  }
});

// ---- the corridor + the sealed door ----------------------------------------

test('E2 corridor: title -> boot-room four-tap ladder -> 176/28 -> route bar -> scene 1 (player verbs only)', () => {
  const session = corridorToScene1();
  assert.equal(getSwitchEvent(session.game, 167), 1, 'corridor: ladder armed event 167');
  assert.equal(getSwitchEvent(session.game, 168), 1, 'corridor: ladder armed event 168');
  assert.equal(getSwitchEvent(session.game, 169), 1, 'corridor: ladder armed event 169');
  assert.equal(getSwitchEvent(session.game, 170), 1, 'corridor: ladder armed event 170');
  const t = tapConds(scenario.byScene.get(1));
  assert.ok(t.has(11), 'corridor: the scene-1 door cond 11 IS a real tap cell (the corridor stops exactly here)');
});

test('E2 sealed door: item 4 has zero granters, event 39 one writer, and no scene-1 sweep crosses to 22', () => {
  assert.deepEqual(itemGranters(4), [], 'door: op48/op49 granters of item 4 corpus-wide = ZERO (E7-shape dead content)');
  const w39 = eventWriters(39);
  assert.deepEqual(w39, ['s1F45@66'], 'door: event 39 has exactly one op112 writer corpus-wide');
  // F45's only referrer is s1 cond 27; c27's only producer is the F44 QTE pair.
  const s1 = scenario.byScene.get(1);
  const f44Refs = funcReferrers(s1, 44);
  assert.ok(f44Refs.every((r) => [24, 26].includes(r.cond)), 'door: F44 (the 27/28 QTE launcher) is referenced only by cond 24/26');
  assert.deepEqual(opSites(s1, 35).filter((x) => x.operands[0] === 31).map((x) => `F${x.func}@${x.offset}`), ['F26@13'], 'door: cond 31 is produced only by op35[31]@F26');
  const c10arms = condArms(s1, 10);
  const f26arms = c10arms.filter((a) => a.func === 26);
  assert.equal(f26arms.length, 1, 'door: F26 has a single referrer arm (cond 10)');
  assert.ok(f26arms[0].guards.some((g) => g.code === 14 && g.operands[0] === 4), 'door: that arm gates on useItemEq(4) - unsatisfiable (zero granters)');
  // live: swept from the walked state, no tap of any placement cell crosses the door.
  const session = corridorToScene1();
  const t = tapConds(s1);
  const parks = [];
  for (let round = 0; round < 3; round += 1) {
    for (const c of [...t.keys()].sort((a, b) => a - b)) {
      const before = session.effects.length;
      settle(session, parks);
      try { session.dispatchEvent(2, c); } catch (e) { assert.fail(`door sweep: cond ${c} dispatch threw ${e.message}`); }
      settle(session, parks);
      const crossed = session.effects.slice(before).some((e) => e.type === 'transition' && e.targetMapId === 22);
      assert.ok(!crossed, `door sweep round ${round} cond ${c}: no transition to 22`);
      for (const slot of (session.game.itemSlots ?? []).keys()) session.useItemSlot(slot);
      settle(session, parks);
    }
  }
  assert.equal(session.mapId, 1, 'door: the swept walk never leaves map 1');
  assert.equal(getSwitchEvent(session.game, 39), 0, 'door: event 39 (the c11->F30->22 key) stays 0 under all real taps');
  for (const id of IDS) {
    assert.equal(getSwitchEnd(session.profile, id, ROP4_ENDING_LAYOUT), 0, `door: no end-bit ${id} on the swept walk`);
  }
});

// ---- six UNLOCKING site legs (player verbs after the loader-frame entry) ---

test('E2 site leg ending 12: enter 51, FAIL both entry QTEs (lose -> evt 5 -> F5 -> lose -> evt 6 -> c6 gate) -> gameover tap -> op111[12]', () => {
  assertSite(12);
  const session = freshReplaySession(scenario);
  session.loadMap(51); // the loader-frame entry the frozen `enter` step names
  let park = pumpToPark(session, {});
  assert.equal(park, 'qte', 'E12 step enter(51): the entry cascade parks the kind-7 QTE (op38@F0@71 pair 1/5)');
  assert.equal(step(session, { qte: 'lose' }, 'E12 entry QTE 1 (lose)'), 'qte', 'E12 step QTE1 lose -> evt 5 -> c5 -> F5 parks the kind-5 QTE (op38@F5@57 pair 3/6)');
  park = step(session, { qte: 'lose' }, 'E12 entry QTE 2 (lose)');
  assert.equal(park, 'gameover', 'E12 step QTE2 lose -> evt 6 -> c6 (the unconditional gate, F6) -> op26@102 parks the gameover screen');
  assert.equal(session.mapId, 51, 'E12: the scene was never left (the win-cascade leaves for 41 - the player answer is to fail)');
  step(session, { gameover: 1 }, 'E12 step gameover tap');
  settle(session, []);
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 12), 'E12: op111[12] ending effect at F6@103 (re-found bytes-in-chunk)');
  assert.equal(getSwitchEnd(session.profile, 12, ROP4_ENDING_LAYOUT), 1, 'E12: profile end-bit 12 = 1 -> the SITE LEG is fully player-executable');
});

test('E2 site leg ending 13: enter 60 -> entry select (group 8) answered BAR 1 -> op35[12] -> c12 -> gameover tap -> op111[13]', () => {
  assertSite(13);
  const session = freshReplaySession(scenario);
  session.loadMap(60);
  const park = pumpToPark(session, {});
  assert.equal(park, 'select', 'E13 step enter(60): the entry queues F0 which opens the op107 group-8 select (@F0@105)');
  assert.equal(session.select.groupBase, 8, 'E13: select groupBase 8 (the frozen gate switch)');
  assert.equal(session.select.options.length, 2, 'E13: two bars');
  assert.equal(step(session, { select: 1 }, 'E13 step answer BAR 1'), 'gameover', 'E13: row 1 latches idx 33 and F0 op35[12]@112 chains c12 -> F12 -> op26@105 parks');
  const sel13 = session.effects.find((e) => e.type === 'selectResult' && e.groupBase === 8 && e.index === 1 && e.latched === true);
  assert.ok(sel13, 'E13: SetSelectOkKey @0x85990 latched idx (8<<2)+1 = 33 (the site F12 head op118[8,1,0]@0 drains the latch by design)');
  step(session, { gameover: 1 }, 'E13 step gameover tap');
  settle(session, []);
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 13), 'E13: op111[13] ending effect at F12@106');
  assert.equal(getSwitchEnd(session.profile, 13, ROP4_ENDING_LAYOUT), 1, 'E13: profile end-bit 13 = 1');
});

test('E2 site leg ending 15: enter 75 -> entry kind-5 QTE FAILED (lose -> evt 26 -> c26 -> F44) -> gameover tap -> op111[15]', () => {
  assertSite(15);
  const session = freshReplaySession(scenario);
  session.loadMap(75);
  const park = pumpToPark(session, {});
  assert.equal(park, 'qte', 'E15 step enter(75): entry F0 parks the kind-5 QTE (op38@F0@150 pair 25/26)');
  assert.equal(step(session, { qte: 'lose' }, 'E15 step QTE lose'), 'gameover', 'E15: lose -> dispatch(255,26) -> c26 else -> F44 -> op26@125 parks');
  assert.equal(session.mapId, 75, 'E15: map stays 75');
  step(session, { gameover: 1 }, 'E15 step gameover tap');
  settle(session, []);
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 15), 'E15: op111[15] ending effect at F44@126');
  assert.equal(getSwitchEnd(session.profile, 15, ROP4_ENDING_LAYOUT), 1, 'E15: profile end-bit 15 = 1');
});

test('E2 site leg ending 16: enter 56 -> F0 arms event 132 -> op80[71] -> entry [132] -> F3 -> op80[77] -> gate F2 -> gameover tap -> op111[16]', () => {
  assertSite(16);
  const session = freshReplaySession(scenario);
  session.loadMap(56);
  const park = pumpToPark(session, {});
  assert.equal(park, 'gameover', 'E16 step enter(56): the entry cascade runs 56 -> 71 -> 77 and parks the op26@167 screen');
  const trans = session.effects.filter((e) => e.type === 'transition').map((e) => `${e.mapId}->${e.targetMapId}`);
  assert.deepEqual(trans, ['56->71', '71->77'], 'E16: the two-op80 cascade through scenes 71/77');
  assert.equal(park, 'gameover', 'E16: the cascade parks 77/F2 op26@167');
  step(session, { gameover: 1 }, 'E16 step gameover tap');
  settle(session, []);
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 16), 'E16: op111[16] ending effect at F2@168');
  assert.equal(getSwitchEnd(session.profile, 16, ROP4_ENDING_LAYOUT), 1, 'E16: profile end-bit 16 = 1');
});

test('E2 site leg ending 17: enter 79 -> hop 78 -> tap c10[142] -> 76 -> tap c16[142] -> 57 -> auto 79 -> select group 11 BAR 0 -> c24 -> gameover tap -> op111[17]', () => {
  assertSite(17);
  const session = freshReplaySession(scenario);
  session.loadMap(79);
  pumpToPark(session, {});
  assert.equal(session.mapId, 78, 'E17 step enter(79): the fresh entry queues F0 (arms 734+142) and hops to 78 (the frozen entryHop, real input)');
  assert.equal(getSwitchEvent(session.game, 142), 1, 'E17: the hop armed event 142');
  assert.equal(getSwitchEvent(session.game, 734), 1, 'E17: the hop armed event 734');
  step(session, { tap: 10 }, 'E17 step tap 78 c10 (doors#4@(298,110))');
  assert.equal(session.mapId, 76, 'E17: c10 arm [142] -> F17 -> op80[76]');
  const park = step(session, { tap: 16 }, 'E17 step tap 76 c16 (doors#0@(24,74))');
  assert.equal(session.mapId, 79, 'E17: c16 arm [142] -> F37 -> 57 -> the 57 entry [142] arm -> op80[79] -> re-entry [734] arm queues F1');
  assert.equal(park, 'select', 'E17: F1 opens the group-11 select');
  assert.equal(session.select.groupBase, 11, 'E17: groupBase 11 (the frozen gate switch)');
  step(session, { select: 0 }, 'E17 step answer BAR 0');
  const sel17 = session.effects.find((e) => e.type === 'selectResult' && e.groupBase === 11 && e.index === 0 && e.latched === true);
  assert.ok(sel17, 'E17: idx (11<<2)+0 = 44 latched (the site F5 head op118[11,0,0]@0 drains it by design)');
  const park2 = pumpToPark(session, {});
  assert.ok(park2 === 'gameover' || park2 === null, `E17: op35[24] -> c24 arm [11:0] -> F5 -> op26@152 parks (got ${park2})`);
  if (park2 === 'gameover') {
    step(session, { gameover: 1 }, 'E17 step gameover tap');
  } else {
    settle(session, []);
  }
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 17), 'E17: op111[17] ending effect at F5@153');
  assert.equal(getSwitchEnd(session.profile, 17, ROP4_ENDING_LAYOUT), 1, 'E17: profile end-bit 17 = 1');
});

test('E2 site leg ending 18: enter 58 -> entry F0 op35[1]@672 -> c1 -> F1 -> op111[18] (auto-chain, no tap producer)', () => {
  assertSite(18);
  const rec = scenario.byScene.get(58);
  assert.equal(rec.conditions.count, 2, 'E18: scene 58 has a 2-cond bank (c0/c1)');
  assert.ok(!tapConds(rec).has(1), 'E18: cond 1 is not a tap cell (every mapfile-61 evtIdx dangles on the 2-cond bank)');
  assert.deepEqual(opSites(rec, 35).filter((x) => x.operands[0] === 1).map((x) => `F${x.func}@${x.offset}`), ['F0@672'], 'E18: cond 1 is produced by the entry F0 re-dispatch only');
  const session = freshReplaySession(scenario);
  session.loadMap(58);
  settle(session, []);
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 18), 'E18: op111[18] ending effect at F1@7 (after op115@5, no gameover park)');
  assert.equal(getSwitchEnd(session.profile, 18, ROP4_ENDING_LAYOUT), 1, 'E18: profile end-bit 18 = 1');
});

// ---- four held site legs (measured blocks) ---------------------------------

test('E2 held ending 10: scene 67 - cond 27 has no tap cell and its only producer chain is the circular item-47 leg', () => {
  assertSite(10);
  const rec = scenario.byScene.get(67);
  const t = tapConds(rec);
  assert.ok(!t.has(27), 'E10: arrival cond 27 is not a tap cell (mapfile-50 cells resolve evt 6..25)');
  assert.deepEqual(opSites(rec, 35).filter((x) => x.operands[0] === 27), [], 'E10: no op35[27] re-dispatch in the s67 bank');
  assert.deepEqual(opSites(rec, 38).map((x) => ({ f: x.func, win: x.operands[4], lose: x.operands[5] })), [{ f: 14, win: 26, lose: 27 }], 'E10: the ONLY c27 producer is the F14 QTE pair (win 26 / LOSE 27)');
  assert.deepEqual(funcReferrers(rec, 14).map((r) => r.cond), [8], 'E10: F14 is referenced only by cond 8');
  const c8 = condArms(rec, 8);
  assert.deepEqual(c8[0].guards.map((g) => `${g.code}:${g.operands[0]}`), ['14:47'], 'E10: c8 arm0 gates on useItemEq(47)');
  assert.deepEqual(itemGranters(47), ['s67F18@22'], 'E10: item 47 is granted ONLY by s67 F18');
  assert.deepEqual(funcReferrers(rec, 18).map((r) => `${r.cond}:${JSON.stringify(r.guards)}`), ['10:[{"code":3,"operands":[131,2,127,2,255,255]}]'], 'E10: F18 = c10 arm [event s16le(131,2)=643 + event s16le(127,2)=639]');
  assert.deepEqual(eventWriters(643).filter((x) => !x.startsWith('s70')), [], 'E10: event 643 writers live ONLY in scene 70 (downstream of 67)');
  assert.deepEqual(eventWriters(639), ['s67F12@34'], 'E10: event 639 is written only by s67 F12 - itself gated on 643 (c8 arm [131,2]) -> the whole item-47 chain roots at scene 70');
  assert.deepEqual(funcReferrers(rec, 12).map((r) => r.cond), [8], 'E10: F12 referrer is c8 arm [643]');
  for (const s of [68, 69]) {
    const back = scenario.byScene.get(s);
    assert.ok(!tapConds(back).has(1), `E10: s${s} c1 (the op80[67] arm) is not a tap cell`);
    assert.deepEqual(opSites(back, 35).filter((x) => x.operands[0] === 1), [], `E10: s${s} has no op35[1] producer for the return`);
  }
  const session = freshReplaySession(scenario);
  session.loadMap(67);
  pumpToPark(session, {});
  const parks10 = [];
  for (let round = 0; round < 4; round += 1) {
    const cur = scenario.byScene.get(session.mapId) ?? rec;
    for (const c of [...tapConds(cur).keys()].sort((a, b) => a - b)) {
      settle(session, parks10);
      session.dispatchEvent(2, c);
      settle(session, parks10);
    }
  }
  assert.equal(getSwitchEnd(session.profile, 10, ROP4_ENDING_LAYOUT), 0, 'E10: the in-scene sweep unlocks nothing (bit 10 = 0)');
});

test('E2 held ending 11: scene 70 - the c6 gate needs item 48 whose granter has no producing referrer (missing dispatch)', () => {
  assertSite(11);
  const rec = scenario.byScene.get(70);
  assert.ok(tapConds(rec).has(6), 'E11: arrival cond 6 IS a real tap cell');
  const arms = condArms(rec, 6);
  const siteArm = arms.find((a) => a.func === 14);
  assert.deepEqual(siteArm.guards.map((g) => g.code), [14, 3], 'E11: site arm = useItemEq + defaultSwTriple');
  assert.deepEqual(eventWriters(651), ['s70F11@118'], 'E11: event 651 has a single writer (s70 F11)');
  const s67 = scenario.byScene.get(67);
  assert.deepEqual(itemGranters(48), ['s53F11@29', 's67F37@21'], 'E11: item 48 has exactly two granters - s67 F37 (dead referrer, below) and s53 F11 which runs AFTER scene 70 on the trunk');
  assert.deepEqual(funcReferrers(s67, 37).map((r) => r.cond), [26], 'E11: the s67 F37 referrer is s67 cond 26');
  assert.ok(!tapConds(s67).has(26), 'E11: s67 cond 26 is not a tap cell (cells cover 6..25)');
  assert.deepEqual(opSites(s67, 35).filter((x) => x.operands[0] === 26), [], 'E11: no op35[26] producer in the s67 bank (its op35 set is {28}) -> that granter is missing-dispatch');
  // no edge back into scene 70 from the downstream cluster (the 53-granter can never be collected before arrival)
  for (const id of [53, 71, 72, 73, 74, 75, 76, 77, 78, 79, 56, 57, 58]) {
    const recN = scenario.byScene.get(id);
    const back = [];
    for (const ch of recN.functions.chunks) {
      for (const i of funcIns(recN, ch.id)) if (i.opcode === 80 && i.operands[0] === 70) back.push(`F${ch.id}@${i.offset}`);
    }
    assert.deepEqual(back, [], `E11: scene ${id} carries no op80[70] return edge`);
  }
  const session = freshReplaySession(scenario);
  session.loadMap(70);
  pumpToPark(session, {});
  const t = tapConds(rec);
  const parks11 = [];
  for (let round = 0; round < 4; round += 1) {
    for (const c of [...t.keys()].sort((a, b) => a - b)) {
      settle(session, parks11);
      session.dispatchEvent(2, c);
      settle(session, parks11);
      for (const slot of (session.game.itemSlots ?? []).keys()) session.useItemSlot(slot);
    }
  }
  assert.equal(getSwitchEnd(session.profile, 11, ROP4_ENDING_LAYOUT), 0, 'E11: sweep end-bit 11 = 0 (651/656 never both arm)');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 11), 'E11: no op111[11] ending effect under player taps');
});

test('E2 held ending 14: scene 71 - the gate switch 687 has NO producing path (its writer F17 needs 686 <- F71 <- cond 25: no tap cell, no op35[25])', () => {
  assertSite(14);
  const s71 = scenario.byScene.get(71);
  assert.ok(tapConds(s71).has(6), 'E14: arrival cond 6 IS a real tap cell');
  const arms = condArms(s71, 6);
  assert.ok(arms.some((a) => a.func === 20 && a.guards.some((g) => g.code === 14 && g.operands[0] === 68) && a.guards.some((g) => g.code === 3 && g.operands[0] === 175)), 'E14: site arm useItemEq(68) + [175,2]=687');
  assert.deepEqual(eventWriters(687), ['s71F17@58'], 'E14: event 687 has exactly ONE op112 writer corpus-wide (s71 F17)');
  assert.deepEqual(funcReferrers(s71, 17).map((r) => r.cond), [6], 'E14: F17 is referenced only by cond 6 (arm gated on event 686)');
  assert.deepEqual(eventWriters(686), ['s71F71@57'], 'E14: event 686 has exactly ONE op112 writer (s71 F71)');
  assert.deepEqual(funcReferrers(s71, 71).map((r) => r.cond), [25], 'E14: F71 is referenced only by cond 25');
  assert.ok(!tapConds(s71).has(25), 'E14: cond 25 is NOT a tap cell (cells cover 6..24, 28)');
  assert.deepEqual(opSites(s71, 35).filter((x) => x.operands[0] === 25), [], 'E14: no op35[25] producer in the s71 bank -> 686/687 are missing dispatch -> the gate arm never opens');
  assert.deepEqual(eventWriters(707), ['s75F0@146'], 'E14: event 707 (the item-68 granter key, s71 c7 F27) has exactly ONE writer: the s75 entry F0 - and reaching 75 from 71 needs cond 12 gated on event 694 (writer s71 F33, referrer cond 7 arm [179,2=707] - the same 707 that lives in scene 75) - circular');
  const session = freshReplaySession(scenario);
  session.loadMap(71);
  pumpToPark(session, {});
  step(session, { tap: 10 }, 'E14 step c10 (colAni#4@(184,185)) -> F47 arms event 702');
  assert.equal(getSwitchEvent(session.game, 702), 1, 'E14: 702 armed in-scene');
  for (let k = 0; k < 6; k += 1) step(session, { tap: 6 }, `E14 step c6 tap ${k} (in-scene ladder probe)`);
  settle(session, []);
  assert.equal(getSwitchEvent(session.game, 683), 1, 'E14: the c6 else-arm F9 armed event 683');
  assert.equal(getSwitchEvent(session.game, 687), 0, 'E14: six c6 taps never arm 687 (the F17 arm stays dead)');
  assert.equal(session.mapId, 71, 'E14: no tap of the real cells leaves scene 71');
  assert.equal(getSwitchEnd(session.profile, 14, ROP4_ENDING_LAYOUT), 0, 'E14: end-bit 14 = 0 under player taps');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 14), 'E14: no op111[14] ending effect under player verbs');
});

test('E2 held ending 19: scene 83 - cond 3 has NO player producer and the 19 alternatives stand in system banks', () => {
  assertSite(19);
  const rec = scenario.byScene.get(83);
  const t = tapConds(rec);
  assert.ok(!t.has(3), 'E19: arrival cond 3 is not a tap cell (cells resolve evt 6..27)');
  assert.deepEqual(opSites(rec, 35).filter((x) => x.operands[0] === 3), [], 'E19: no op35[3] re-dispatch in the s83 bank');
  assert.deepEqual(opSites(rec, 38), [], 'E19: no op38 QTE producer');
  assert.deepEqual(opSites(rec, 41), [], 'E19: no op41 route producer');
  const mg = opSites(rec, 34);
  assert.ok(mg.length > 0, 'E19: the s83 bank DOES carry op34 minigame sites');
  assert.deepEqual([...new Set(mg.flatMap((x) => [x.operands[2], x.operands[3]]))].sort((a, b) => a - b), [28, 29], 'E19: ... but their {t2,t3} verdict events are 28/29 - cond 3 is produced by NOTHING (missing dispatch)');
  // every other op111[19] site stands in a system bank
  let sceneSites = 0;
  let sysSites = 0;
  for (const r of scenario.byScene.values()) for (const ch of r.functions.chunks) for (const i of funcIns(r, ch.id)) if (i.opcode === 111 && i.operands[0] === 19) sceneSites += 1;
  for (const r of scenario.bySystem.values()) for (const ch of r.functions.chunks) for (const i of funcIns(r, ch.id)) if (i.opcode === 111 && i.operands[0] === 19) sysSites += 1;
  assert.equal(sceneSites, 1, 'E19: exactly one scene site (83) - the other 19 are system banks (no canvas/shell dispatch, route-choice.md)');
  assert.equal(sysSites, 19, 'E19: 19 system-bank sites');
  const session = freshReplaySession(scenario);
  session.loadMap(83);
  pumpToPark(session, {});
  for (let round = 0; round < 3; round += 1) {
    for (const c of [...t.keys()].sort((a, b) => a - b)) {
      settle(session, []);
      session.dispatchEvent(2, c);
      settle(session, []);
    }
  }
  assert.equal(session.mapId, 83, 'E19: no tap in scene 83 leaves the scene (all lower arms are in-scoped)');
  assert.equal(getSwitchEnd(session.profile, 19, ROP4_ENDING_LAYOUT), 0, 'E19: the full tappable sweep unlocks nothing');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 19), 'E19: no ending effect under player taps');
});

// ---- frozen-chain facade proofs (analysis-only; names the site chains fine) --

test('E2 facade chain statuses (replayer): every site CHAIN arrives once its arrival cond is dispatched (the walk is the blocker, not the route)', () => {
  const EXPECT_FALSE = {
    10: 'ARRIVED', 11: 'WRONG-CHUNK', 12: 'ENTRY-NAVIGATED', 13: 'GATE-HELD', 14: 'WRONG-CHUNK',
    15: 'ARRIVED', 16: 'WRONG-CHUNK', 17: 'ARRIVED', 18: 'ARRIVED', 19: 'ARRIVED',
  };
  const EXPECT_TRUE = {
    10: 'ARRIVED', 11: 'ARRIVED', 12: 'ENTRY-NAVIGATED', 13: 'ARRIVED', 14: 'ARRIVED',
    15: 'ARRIVED', 16: 'ARRIVED', 17: 'ARRIVED', 18: 'ARRIVED', 19: 'ARRIVED',
  };
  for (const id of IDS) {
    assertSite(id);
    const a = replayEnding(id, { satisfy: false, scenario });
    assert.equal(a.status, EXPECT_FALSE[id], `E${id} facade satisfy=false pins ${EXPECT_FALSE[id]} (got ${a.status}: ${a.detail})`);
    const b = replayEnding(id, { satisfy: true, scenario });
    assert.equal(b.status, EXPECT_TRUE[id], `E${id} facade satisfy=true pins ${EXPECT_TRUE[id]} (got ${b.status}: ${b.detail})`);
    if (id === 12) assert.match(b.detail, /entry transitioned 51 -> 41/, 'E12: the committed bare-enter loss is 51 -> 41');
  }
});
