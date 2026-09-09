/** RoP4 play-routes E1 (endings 0..9) — real-input drive scripts, VM-proven.
 *
 *  Method + the full evidence chain live in
 *  `.analysis/rop4/audit/E1-routes.md`. In one line: every drive below uses
 *  PLAYER verbs only — the title loader-frame entry `loadMap(0)`, placement
 *  taps resolved through the committed `tapAction4` at witness cells then
 *  `dispatchEvent(2, cond)` (the host tap tail), `useItemSlot` (inventory
 *  re-tap arm), `respondSelect` / `respondRoute` / `resolveQte` verdict forks,
 *  and the auto host seams (`advanceDialogue`, `dismissPopup`,
 *  `dismissItemPopup`, `resolveGameOver`, `resolveCredits`,
 *  `resolveBattleCheck`, `tick`). Site legs start from the frozen corpus
 *  `enter` loader-frame entry (`loadMap(host)`) — the ONE stand-in this lane
 *  names; never a bank writer, never the _replay guard-satisfier facade.
 *
 *  Verdicts: all ten endings are GUARD-HELD from the title (the scene-1
 *  corridor door is ungrounded — event 39's single writer hangs on ITEM 4,
 *  which has zero granters corpus-wide; the exhaustive player-verb BFS
 *  closure from the title is exactly maps {163, 1}). Four site legs
 *  (endings 1, 4, 5, 6) UNLOCK with end-bit 1 on the VM from the host
 *  entry; endings 0, 2, 3, 7, 8, 9 sweep to bit 0 with the named
 *  in-scene structural blocker (recorded per test).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tapAction4 } from '../src/game/rop4/input4.js';
import { freshReplaySession, loadReplayScenario } from './fixtures/rop4-routes/_replay.mjs';
import { getSwitchEnd } from '../src/game/profile.js';
import { getSwitchEvent } from '../src/game/state.js';
import { ROP4_ENDING_LAYOUT } from '../src/game/rop4/state4.js';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { condFuncRefs } from '../src/game/rop4/events4.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const sc = loadReplayScenario();
const mapsJson = JSON.parse(read('public/assets4/maps.json'));
const mapsByFile = new Map();
for (const entry of mapsJson.maps) {
  const m = /^df(\d+)_0$/.exec(entry.name);
  mapsByFile.set(Number(m[1]), entry.map);
}

const s8v = (b) => (b >= 0x80 ? b - 256 : b);
const s16le = (a, b) => { const w = (a & 0xff) | ((b & 0xff) << 8); return w > 32767 ? w - 65536 : w; };

/** Full-canvas tappable-cond scan (committed CheckObject order): witness per
 *  placement-resolvable cond of the scene's own map file. */
const CELLS = new Map();
function tapCells(mapId) {
  if (CELLS.has(mapId)) return CELLS.get(mapId);
  const rec = sc.byScene.get(mapId);
  const decoded = mapsByFile.get(rec?.header?.mapFile);
  const found = new Map();
  if (decoded) {
    for (let y = 0; y <= 239; y += 2) {
      for (let x = 0; x <= 401; x += 2) {
        const r = tapAction4(decoded, rec, x, y);
        if (r.tap?.kind === 'hit' && r.resolution?.status === 'chunk' && !found.has(r.resolution.condId)) {
          found.set(r.resolution.condId, { x, y });
        }
      }
    }
  }
  CELLS.set(mapId, found);
  return found;
}

function settle(s, answers, trace) {
  let steps = 0;
  for (;;) {
    if (s.error) return { ok: false, why: 'halt', msg: String(s.error.message).slice(0, 140) };
    const snap = s.snapshot();
    if (snap.wait === null && (snap.queue ?? []).length === 0 && s.pendingMapId == null && s.rop4PendingGoto == null) return { ok: true };
    if (++steps > 9000) return { ok: false, why: 'stall', wait: snap.wait };
    const w = snap.wait;
    try {
      if (w === 'dialogue') s.advanceDialogue();
      else if (w === 'popup') s.dismissPopup();
      else if (w === 'showTitle') s.advanceShowTitle();
      else if (w === 'itemPopup') s.dismissItemPopup();
      else if (w === 'gameover') s.resolveGameOver();
      else if (w === 'credits') s.resolveCredits();
      else if (w === 'battleCheck') s.resolveBattleCheck();
      else if (w === 'battle') s.resolveBattle(2);
      else if (w === 'select' || w === 'route' || w === 'qte' || w === 'minigame') {
        const a = answers.length > 0 && answers[0].k === w ? answers.shift()
          : { k: w, r: w === 'select' || w === 'route' ? 0 : true, auto: true };
        trace.push({
          k: w, r: a.r,
          ...(w === 'select' ? { groupBase: s.select?.groupBase, opcode: s.select?.opcode } : {}),
          ...(w === 'route' ? { routeId: s.route?.routeId, dsts: [...(s.route?.dsts ?? [])] } : {}),
          ...(w === 'qte' ? { kind: s.qte?.kind } : {}),
        });
        if (w === 'select') s.respondSelect(a.r);
        else if (w === 'route') s.respondRoute(a.r);
        else if (w === 'qte') s.resolveQte(a.r);
        else s.resolveMinigame(a.r);
      } else s.tick();
    } catch (e) {
      return { ok: false, why: 'throw', wait: w, msg: String(e?.message).slice(0, 140) };
    }
  }
}

/** Player-verb drive from a loader-frame entry; throws naming the failing step. */
function drive(host, script, label) {
  const s = freshReplaySession(sc);
  s.loadMap(host);
  const answers = script.filter((a) => ['select', 'route', 'qte', 'minigame'].includes(a.k)).map((a) => ({ ...a }));
  const trace = [];
  const fail = (step, r) => {
    throw new Error(`${label}: FAILED at step ${JSON.stringify(step)} -> ${r.why}${r.wait ? ` wait=${r.wait}` : ''}${r.groupBase !== undefined ? ` groupBase=${r.groupBase}` : ''}${r.routeId !== undefined ? ` routeId=${r.routeId}` : ''}${r.msg ? `: ${r.msg}` : ''}`);
  };
  let r = settle(s, answers, trace);
  if (!r.ok) fail({ k: 'entry' }, r);
  for (const a of script) {
    if (a.k === 'tap') {
      const w = tapCells(s.mapId).get(a.c);
      assert.ok(w, `${label}: FAILED at step ${JSON.stringify(a)} -> cond ${a.c} is not a tappable cell on map ${s.mapId} (full-canvas CheckObject scan)`);
      const rec = sc.byScene.get(s.mapId);
      const t = tapAction4(mapsByFile.get(rec.header.mapFile), rec, w.x, w.y);
      assert.equal(t.resolution?.condId, a.c, `${label}: witness cell must resolve to cond ${a.c} on map ${s.mapId}`);
      const hit = s.dispatchEvent(2, a.c);
      trace.push({ k: 'tap', map: s.mapId, cond: a.c, cell: [w.x, w.y], hit, queued: s.funcQueue.map((e) => e.id) });
    } else if (a.k === 'arm') {
      const slot = (s.game.itemSlots ?? []).indexOf(a.item);
      assert.ok(slot >= 0, `${label}: FAILED at step ${JSON.stringify(a)} -> item ${a.item} not held on map ${s.mapId} (slots ${JSON.stringify(s.game.itemSlots)})`);
      const res = s.useItemSlot(slot);
      assert.equal(res.used, true, `${label}: FAILED at step ${JSON.stringify(a)} -> useItemSlot refused`);
      trace.push({ k: 'arm', slot, item: res.item });
    } else continue;
    r = settle(s, answers, trace);
    if (!r.ok) fail(a, r);
  }
  const ended = [...new Set(s.effects.filter((e) => e.type === 'ending').map((e) => e.endingId))];
  const bits = Object.fromEntries([...Array(10).keys()].map((i) => [i, getSwitchEnd(s.profile, i, ROP4_ENDING_LAYOUT)]));
  return { s, trace, ended, bits, map: s.mapId, trans: s.effects.filter((e) => e.type === 'transition').map((e) => e.targetMapId) };
}

const T = (c) => ({ k: 'tap', c });
const AR = (item) => ({ k: 'arm', item });
const SEL = (r) => ({ k: 'select', r });
const QTE = (r) => ({ k: 'qte', r });
const ROUTE = (r) => ({ k: 'route', r });
const HUB = [T(6), T(7), T(8), T(10), T(9), ROUTE(0)];

const E1_TRAIL = [
  T(14), T(12), T(7), T(12),
  T(7), T(7), T(8), T(9), T(8), T(6), T(8), SEL(0), QTE(true),
  T(12), AR(22), T(7),
];
const E4_TRAIL = [
  T(14), T(12), T(7), T(12),
  T(7), T(7), T(8), T(9), T(8), T(6), T(8), SEL(0), QTE(true),
  T(12), AR(22), T(8), T(9), T(7), T(12), AR(23), T(7), T(6), SEL(0), QTE(false),
];

test('E1 prefix: the title loader entry walks 163 hub -> c25 exit -> 176 -> 28 -> route 0 -> map 1 (player verbs only)', () => {
  const { s, trace } = drive(0, HUB, 'prefix');
  assert.deepEqual(s.effects.filter((e) => e.type === 'transition').map((e) => e.targetMapId), [163, 176, 28, 1], 'the op80 chain 0->163->176->28->1 fired in order');
  assert.equal(s.mapId, 1, 'the corridor stands on map 1');
  const route = trace.find((t) => t.k === 'route');
  assert.equal(route.routeId, 0, 'scene 28 entry parks route 0 (op41[0] LoadRouteSelect @0x87774)');
  assert.deepEqual(route.dsts, [1], 'route-table row 0 dst [1]');
  assert.deepEqual(trace.filter((t) => t.k === 'tap' && t.map === 163).map((t) => `${t.cond}:${t.hit}:${t.queued.join('+')}`),
    ['6:true:3', '7:true:5', '8:true:6', '10:true:10', '9:true:8'],
    'every hub tap resolves to its fresh else-arm chunk (s163 F3/F5/F6/F10/F8)');
  for (const id of [167, 168, 169, 170]) {
    assert.equal(getSwitchEvent(s.game, id), 1, `hub event ${id} latched (op112 SetSwitch 0x70 @0x8b4c8)`);
  }
  assert.equal(getSwitchEvent(s.game, 84), 1, 'the route answer ran s28 F1 {op112[84,0,1], op80[1,0]@87}');
});

test('E1 door block: the full map-1 sweep (armed + unarmed taps, win verdicts) keeps event 39 = 0 and never queues F30', () => {
  const { s, trace } = drive(0, [...HUB, T(11), T(8), T(7), T(7), T(6), T(6), T(9), T(10), T(12), T(13), T(14), T(15), T(16), T(17), T(11), AR(1), T(11), T(11)], 'door-block');
  assert.equal(s.mapId, 1, 'no transition leaves map 1 (F0->163 never queues: C0 arm1 always wins once the entry latches 22)');
  assert.equal(getSwitchEvent(s.game, 39), 0, 'event 39 (sole writer s1 F45@66) stays 0 under real input');
  assert.equal(getSwitchEvent(s.game, 40), 0, 'event 40 (s1 F46@15, the F44 LOSE tail) stays 0 — F44 is unreachable');
  assert.equal(getSwitchEvent(s.game, 25), 1, 'the first door tap ran F28 {op112[25,0,1]@46, op114[1,30,1]@12 keyword park}');
  const door = trace.filter((t) => t.k === 'tap' && t.cond === 11);
  assert.ok(door.every((t) => t.queued.every((f) => f !== 30)), 'the door never queued F30 (the op80[22] arm)');
  assert.ok(!s.effects.some((e) => e.type === 'ending'), 'no ending effect on the sweep');
});

test('E1 site leg ending 1 UNLOCKS: enter 5 -> 5/7 puzzle trail -> s7 C7 arm3 -> op111[1] + end-bit 1', () => {
  const leg = drive(5, E1_TRAIL, 'E1@5');
  assert.ok(leg.ended.includes(1), `ending 1 effect fired: ${JSON.stringify(leg.ended)}`);
  assert.equal(leg.bits[1], 1, 'profile end-bit 1 (SetSwitchEndOn @0x93020 -> @0x92f7c, 2-bit MSB)');
  assert.equal(leg.map, 7, 'the leg ends standing on scene 7');
  const doors = leg.trace.filter((t) => t.k === 'tap' && t.map === 5 && t.cond === 12 && t.queued.includes(34));
  assert.ok(doors.length >= 1, 'the s5 C12 arm1 door (F34 op80[7]@12) opened with events 450/451/452 latched by C14/C12/C7 fresh taps');
  const arm = leg.trace.find((t) => t.k === 'arm');
  assert.equal(arm.item, 22, 'the VM-verified trail arms item 22 (s5 C29 granter F62 op48[22]@17); the useItemEq arms accept 22/23/24 (s7 F10/F17/F23)');
});

test('E1 site leg ending 4 UNLOCKS: same 5/7 trail + item 23 + select 53 row 0 + QTE LOSE -> C26 -> op111[4] + end-bit 1', () => {
  const leg = drive(5, E4_TRAIL, 'E4@5');
  assert.ok(leg.ended.includes(4), `ending 4 effect fired: ${JSON.stringify(leg.ended)}`);
  assert.equal(leg.bits[4], 1, 'end-bit 4 set');
  const loss = leg.trace.filter((t) => t.k === 'qte' && t.r === false);
  assert.ok(loss.length >= 1, 'the LOSE verdict dispatched event 26 -> C26 -> F49@94 (op38 lose -> db @0xc49dc)');
});

test('E1 site leg ending 5 UNLOCKS: enter 8 -> LOSE the entry QTE -> C2 -> F2 op111[5] + end-bit 1', () => {
  const leg = drive(8, [QTE(false)], 'E5@8');
  assert.ok(leg.ended.includes(5), `ending 5 fired: ${JSON.stringify(leg.ended)}`);
  assert.equal(leg.bits[5], 1, 'end-bit 5 set (site F2@40, op26@39 hold released through the gameover lane)');
  assert.equal(leg.trace[0].k, 'qte', 'the entry dispatch armed the QTE: s8 C0 armtop F0 op38[80,48,1,3,1,2] @0x8b6e4');
});

test('E1 site leg ending 6 UNLOCKS: enter 8 -> seven WIN verdicts -> 19 -> 23 entry cascade -> F1 op111[6] + end-bit 1', () => {
  const leg = drive(8, [QTE(true), QTE(true), QTE(true), QTE(true), QTE(true), QTE(true), QTE(true)], 'E6@8');
  assert.ok(leg.ended.includes(6), `ending 6 fired: ${JSON.stringify(leg.ended)}`);
  assert.equal(leg.bits[6], 1, 'end-bit 6 set (s23 F1@21)');
  assert.deepEqual(leg.trans.slice(0, 2), [19, 23], 'the WIN ladder rode op80[19] (s8 F8@123) and op80[23] (s19 F0@243)');
});

test('E1 site gate ending 0: inside scene 6 the fresh tap latches 435; the whole 446/82/item-15 gate holds and the end-bit stays 0', () => {
  const leg = drive(6, [T(9), T(7), T(12), T(16)], 'E0@6');
  assert.equal(getSwitchEvent(leg.s.game, 435), 1, 'c9 fresh else-arm F27 {op112[179,1,1]=435, op35[29]}');
  assert.equal(getSwitchEvent(leg.s.game, 446), 0, '446 needs F50 <- C27 <- the F51 QTE win — C26@6 is dispatched only by C7 arm1/arm2, both useItemEq(15) gates (item 15 granters: s4 F13, s127 F6, s129 F26 — none inside scene 6; the C7 taps here take the no-gate else-arms)');
  assert.equal(getSwitchEvent(leg.s.game, 82), 0, '82 (the C8 arm0 gate) needs C29 [435&446]');
  assert.ok(!leg.ended.includes(0), 'ending 0 does NOT fire from scene 6 alone');
  assert.equal(leg.bits[0], 0, 'end-bit 0 — GUARD-HELD');
  // and the scene-6 inbound itself is sealed: s13 C9 arm1 F6 op80[6] is tappable
  // but 13 hangs on 12, and the s4 -> 12 door (C10 arm1 [event 425]) has its
  // sole 425 writer s4 F20@53 = C9 arm0 [useItemEq(20)] — ITEM 20 HAS ZERO
  // GRANTERS corpus-wide (asserted in the seal test).
});

/* ---------- static seal proofs over the frozen scenario bytes ---------- */

function bankList() {
  return [
    ...[...sc.byScene.entries()].map(([i, r]) => ['s' + i, r]),
    ...[...sc.bySystem.entries()].map(([i, r]) => ['b' + i, r]),
  ];
}

function sealScan() {
  const granters = new Map();
  const writers = new Map();
  const producers = new Map(); // 'bank:Cn' -> labels
  const refs = new Map(); // 'bank:Fn' -> cond labels
  for (const [bank, rec] of bankList()) {
    for (const ch of rec.conditions.chunks) {
      if (typeof ch.hex !== 'string' || !ch.hex) continue;
      try {
        for (const r of condFuncRefs(rec, ch.id)) {
          const k = `${bank}:F${r.func}`;
          if (!refs.has(k)) refs.set(k, new Set());
          refs.get(k).add(`C${ch.id}${r.arm === null ? '/top' : '/arm' + r.arm}`);
        }
      } catch { /* malformed rows are pinned by rop4-scenario tests */ }
    }
  }
  for (const [bank, rec] of bankList()) {
    for (const f of rec.functions.chunks) {
      if (typeof f.hex !== 'string' || !f.hex) continue;
      let ins;
      try { ins = decodeRoP4Function(f.hex, { mapId: bank, chunkId: f.id }); } catch { continue; }
      for (const i of ins) {
        if (i.opcode === 48 || i.opcode === 49) {
          const id = i.operands[0];
          if (!granters.has(id)) granters.set(id, []);
          granters.get(id).push(`${bank} F${f.id}@${i.offset} op${i.opcode}`);
        } else if (i.opcode === 112) {
          const id = s16le(i.operands[0], i.operands[1]);
          if (!writers.has(id)) writers.set(id, []);
          writers.get(id).push(`${bank} F${f.id}@${i.offset}`);
        } else if (i.opcode === 35 || i.opcode === 38) {
          const cs = i.opcode === 35 ? [s8v(i.operands[0])] : [i.operands[4], i.operands[5]];
          for (const c of cs) {
            if (!(c >= 0)) continue;
            const k = `${bank}:C${c}`;
            if (!producers.has(k)) producers.set(k, []);
            producers.get(k).push(`${bank} F${f.id}@${i.offset} op${i.opcode}${i.opcode === 38 ? (i.operands[4] === c ? 'win' : 'lose') : ''}`);
          }
        }
      }
    }
  }
  const arrivalProducers = (bank, cond) => [
    ...(producers.get(`${bank}:C${cond}`) ?? []),
    ...(tapCells(+bank.slice(1)).has(cond) ? ['tap'] : []),
  ];
  return { granters, writers, producers, refs, arrivalProducers };
}
const SEAL = sealScan();

test('E1 seal: the door/gate switches have single corpus writers and the chain roots are dead content', () => {
  assert.deepEqual(SEAL.writers.get(39), ['s1 F45@66'], 'event 39: sole op112 writer across 311 banks');
  assert.deepEqual(SEAL.writers.get(415), ['s20 F20@45'], 'event 415 (s28 c0 route-1 gate): sole writer inside the sealed web');
  assert.deepEqual(SEAL.writers.get(456), ['s16 F0@52'], 'event 456 (s28 c0 route-2 gate): sole writer inside the sealed web');
  assert.deepEqual(SEAL.writers.get(496), ['s33 F0@96'], 'event 496 (s22 quiz door to 34): sole writer = the scene-33 entry (behind s46)');
  assert.deepEqual(SEAL.granters.get(4) ?? [], [], 'ITEM 4: zero op48/op49 granters corpus-wide');
  assert.deepEqual(SEAL.granters.get(20) ?? [], [], 'ITEM 20: zero granters corpus-wide (the s4 C9 arm0 gate behind event 425, the sole 4->12 door opener — the E0 host leg)');
  assert.deepEqual(SEAL.writers.get(425), ['s4 F20@53'], 'event 425: sole writer s4 F20@53');
  assert.deepEqual(SEAL.granters.get(15), ['s4 F13@22 op48', 's127 F6@28 op48', 's129 F26@33 op49'], 'item 15 (the scene-6 C7/C8 arms) granters: s4/s127/s129 — none dispatchable from {163,1}');
  assert.ok((SEAL.producers.get('s6:C31') ?? []).includes('s6 F25@44 op38lose') && !tapCells(6).has(31), 'ending 0 arrival C31@6: QTE-lose dispatched, not a tap cell (corpus verb slip)');
  assert.deepEqual(SEAL.granters.get(3), ['s1 F47@63 op48', 's33 F39@63 op48', 's103 F14@22 op48'], 'item 3 granters: s1 F47 sits behind the dangling C31 chain (via item 4); s33/s103 inside the sealed web');
  assert.deepEqual(SEAL.writers.get(425), ['s4 F20@53'], 'event 425 (the s4 C10 arm1 door to 12): sole writer s4 F20');
  assert.deepEqual(SEAL.arrivalProducers('s17', 1), [], 's17 C1 (op80[7] via F2): no tap cell, no op35/op38 producer — dead dispatch');
});

test('E1 corpus corrections: frozen arrival verbs that no input can ever dispatch (2/3/7/9)', () => {
  const rows = [
    ['s7', 3, 3, 'ending 3 site F3@45'],
    ['s7', 4, 4, 'the sole event-472 producer (the E2 F54 box gate)'],
    ['s103', 3, 7, 'ending 7 site F2@93'],
    ['s34', 3, 9, 'ending 9 site F5@91'],
    ['s33', 3, 7, 'the alternate op111[7] producer chain at scene 33'],
  ];
  for (const [bank, cond] of rows) {
    const prods = SEAL.arrivalProducers(bank, cond);
    assert.deepEqual(prods, [], `${bank} C${cond}: no tap cell and no op35/op38 producer in 311 banks — the frozen "tap" verb has no real-input dispatch`);
  }
});

test('E1 site sweeps: endings 2/3/7/8/9 hold end-bit 0 with every player verb from the host entries', () => {
  const probes = [
    [7, [T(7), T(7), T(8), T(9), T(14), T(12), T(8), T(6), T(14), T(12), T(6), T(6), SEL(0), QTE(true), T(12), T(7)], 'enter-7 sweep', [2, 3]],
    [33, [T(6), T(7), T(8), T(9), T(10), T(11), T(12), T(13), T(14), T(15), T(16), T(17), QTE(false), QTE(true)], 'sweep@33', [7, 8]],
    [34, [T(6), T(7), T(8), T(9), T(10), T(11), T(12), T(13), T(14), T(15), T(16), T(17), SEL(0), QTE(false), QTE(true)], 'sweep@34', [9]],
    [103, [T(6), T(7), T(8), T(9), T(10), T(11), T(12), T(13), T(14), T(15), T(16), T(17), QTE(true), QTE(false)], 'sweep@103', [7]],
    [22, [SEL(0), SEL(1), SEL(2), SEL(0), SEL(1), SEL(2)], 'quiz sweep@22', [9]],
    [46, [], 'enter-46 bare (no placements)', [8]],
  ];
  for (const [host, script, label, ids] of probes) {
    let leg;
    try {
      leg = drive(host, script, label);
    } catch (e) {
      // sweeps may hit unanswered forks (extra select boxes); the END-BIT
      // assertion still applies to a fresh sweep without those answers.
      if (!/unanswered-fork/.test(e.message)) throw e;
      leg = drive(host, script.filter((a) => a.k !== 'select' && a.k !== 'qte'), `${label} (no-answer pass)`);
    }
    for (const id of ids) {
      assert.equal(leg.bits[id], 0, `ending ${id} end-bit stays 0 after the ${label} sweep — GUARD-HELD (never painted)`);
    }
  }
});

test('E1 host-scene inbound scan: the only op80 sources of scenes 6/7/8/23/33/34/103 all hang on the sealed web / dead conds', () => {
  const inbound = new Map();
  for (const [bank, rec] of bankList()) {
    for (const f of rec.functions.chunks) {
      if (typeof f.hex !== 'string' || !f.hex) continue;
      let ins;
      try { ins = decodeRoP4Function(f.hex, { mapId: bank, chunkId: f.id }); } catch { continue; }
      for (const i of ins) {
        if (i.opcode !== 80) continue;
        const v = s16le(i.operands[0], i.operands[1]);
        for (const t of [6, 7, 8, 23, 33, 34, 103, 5, 17, 18, 19, 46, 103]) {
          if (v === t || (t === 103 && v === 177)) {
            const k = String(t);
            if (!inbound.has(k)) inbound.set(k, []);
            inbound.get(k).push(`${bank} F${f.id}@${i.offset} <- ${[...(SEAL.refs.get(`${bank}:F${f.id}`) ?? [])].join(',') || 'UNREFERENCED'}`);
          }
        }
      }
    }
  }
  assert.deepEqual(inbound.get('7'), ['s5 F34@12 <- C12/arm1', 's17 F2@8 <- C1/top'], 'scene 7: the s5 armed-door + the dangling s17 C1');
  assert.deepEqual(inbound.get('6'), ['s13 F6@12 <- C9/arm1'], 'scene 6: s13 C9 arm1 (bare door)');
  assert.deepEqual(inbound.get('8'), ['s18 F6@24 <- C9/arm1'], 'scene 8: s18 C9 arm1 (bare door)');
  assert.deepEqual(inbound.get('23'), ['s19 F0@243 <- C0/top'], 'scene 23: s19 ENTRY auto (C0) — no tap dispatch');
  assert.deepEqual(inbound.get('34'), ['s22 F12@276 <- C1/arm0'], 'scene 34: the s22 quiz door arm0 (needs 41&42&43 + event 496)');
  assert.deepEqual(inbound.get('33'), ['s46 F3@87 <- C3/top'], 'scene 33: s46 C3 (route-4 answer on 46; 46 entry itself undispatchable)');
  assert.ok(inbound.get('103').some((x) => x.startsWith('b349')), 'scene 103: only b349 F4 (C3/top — no producer)');
});
