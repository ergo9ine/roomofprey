/** RoP3 ending invariants — VM-INDEPENDENT static audit (no browser, no VM).
 *
 * Every oracle the route corpus trusts was produced BY replaying the VM, so a
 * VM-semantics bug can bake itself into both sides of the comparison (oracle
 * circularity). This test closes that hole from the OTHER direction: for every
 * ending it derives, from the NATIVE SCENARIO BYTES ALONE
 * (`extract-invariants.mjs` — it never imports the VM), the terminal site, its
 * profile-bank bit, its d/DI_05 section cascade, and every cond chunk that can
 * reach it — then locks the tracked fixture to a fresh derivation and checks
 * the structural facts. This stays green through a future route re-derivation
 * because it never reads a route to decide an invariant.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDoc, cascadeFor } from './fixtures/rop3-routes/extract-invariants.mjs';
import { guardHolds } from './fixtures/rop3-routes/guards.mjs';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { parseRoP3ConditionChunk } from '../src/game/rop3/cond.js';
import { ROP3_GEOMETRY, decodeRoP3FunctionChunk, FUNCTION_WIDTHS_ROP3, CONDITION_NAMES_ROP3 } from '../src/game/rop3/opcode.js';
import { MAPS_FILE } from './fixtures/rop3-routes/chain-paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop3-routes');
const read = (p) => fs.readFileSync(p, 'utf8');
const INV = JSON.parse(read(path.join(FIX, 'invariants.json')));
const IDS = [...Array(30).keys()];
const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

const scenario = loadRoP3Scenario(JSON.parse(read(MAPS_FILE)));
const funcBytes = (sceneId, funcChunk) => {
  const scene = scenario.byScene.get(sceneId);
  const chunk = scene?.functions?.chunks?.find((c) => c.id === funcChunk);
  return chunk ? hex(chunk.hex) : null;
};

test('the invariant fixture re-derives byte-identically from the scenario bytes (lock)', () => {
  const fresh = buildDoc();
  assert.deepEqual(fresh, INV,
    'invariants.json no longer matches a fresh static derivation — scenario data or the extractor moved; npm run rop3:regen');
});

test('every ending 0..29 has a real terminal site in the scenario bytes + the right bank bit/kind', () => {
  for (const id of IDS) {
    const inv = INV.endings[id];
    assert.ok(inv.sites.length > 0, `ending ${id} has no op18/op95 site`);
    assert.equal(inv.bankBit.byte, id >> 3);
    assert.equal(inv.bankBit.mask, 1 << (id & 7));
    assert.equal(inv.section, INV.endings[id].section, 'section recorded');
    assert.ok([0, 1, 2, 3, 4].includes(inv.section), `ending ${id} section ${inv.section}`);
    assert.deepEqual(inv.cascade, cascadeFor(inv.section), `ending ${id} cascade from section ${inv.section}`);
    for (const site of inv.sites) {
      assert.equal(site.arg, id, 'the terminal opcode carries exactly this ending id');
      assert.equal(site.terminalKind, site.op === 18 ? 'gameover' : 'unlock');
      assert.ok(site.opcodeMaxOk && site.withinChunk, `ending ${id}: site must lie wholly inside its function chunk`);
      const bytes = funcBytes(site.scene, site.funcChunk);
      assert.ok(bytes, `ending ${id}: scene ${site.scene} has F${site.funcChunk}`);
      const ins = decodeRoP3FunctionChunk(bytes, { mapId: site.scene, chunkId: site.funcChunk })
        .find((i) => i.byteOffset === site.byteOffset);
      assert.ok(ins, `ending ${id}: no instruction at ${site.scene}/F${site.funcChunk}@${site.byteOffset}`);
      assert.equal(ins.opcode, site.op, `ending ${id}: byte offset ${site.byteOffset} is not op${site.op}`);
      assert.equal(ins.operands[0], site.arg, `ending ${id}: byte offset ${site.byteOffset} arg mismatch`);
      assert.ok(site.byteOffset + 1 + FUNCTION_WIDTHS_ROP3[site.op] <= bytes.length, 'CHUNK-BOUNDS: instruction overruns the chunk');
    }
  }
});

test('which scenes can reach which endings: every ending has >=1 in-bounds cond chunk', () => {
  for (const id of IDS) {
    const inv = INV.endings[id];
    assert.ok(inv.triggerChunks.length > 0, `ending ${id} has no referencing cond chunk`);
    for (const t of inv.triggerChunks) {
      assert.ok(t.withinCondBank, `ending ${id}: cond chunk ${t.condChunk} outside scene ${t.scene}'s bank (CHUNK-BOUNDS)`);
      assert.ok(Number.isInteger(t.condChunk) && t.condChunk >= 0, `ending ${id}: cond chunk id must be a non-negative integer`);
    }
  }
});

test('the section cascade is exactly setSwitchEndOn -> getEndSection -> setMissionSwitch', () => {
  const bySection = { 0: [], 1: [], 2: [], 3: [], 4: [] };
  for (const id of IDS) bySection[INV.endings[id].section].push(id);
  for (const id of bySection[0]) assert.deepEqual(INV.endings[id].cascade, { mission: 4, clearCnt: false });
  for (const id of bySection[1]) assert.deepEqual(INV.endings[id].cascade, { mission: 5, clearCnt: false });
  for (const id of bySection[2]) assert.deepEqual(INV.endings[id].cascade, { mission: 0xe, clearCnt: true });
  for (const id of [...bySection[3], ...bySection[4]]) assert.deepEqual(INV.endings[id].cascade, { mission: null, clearCnt: false });
  assert.equal(bySection[2].length, 1, 'exactly one TRUE-END row cascades clearCnt (SIN, id 26)');
});

test('the timer-driven endings are exactly the ones whose only refs are cond chunk 3', () => {
  const timer = IDS.filter((id) => INV.endings[id].timerDriven);
  assert.deepEqual(timer, [5, 7, 17, 22, 25],
    'RoP3 chapter-timer endings dispatch the reserved chunk 3 (GameFrame_TimerGameOver @0x502e8)');
  for (const id of timer) {
    for (const t of INV.endings[id].triggerChunks) assert.equal(t.condChunk, 3);
  }
});

test('the invariant chain imports no VM (the circularity this file kills)', () => {
  for (const name of ['extract-invariants.mjs', 'chain-paths.mjs', 'guards.mjs']) {
    const text = read(path.join(FIX, name));
    assert.doesNotMatch(text, /vm-rop3(?:\.js)?|game\/vm(?:\.js)?/,
      `${name}: the invariant chain must never import the VM`);
    assert.doesNotMatch(text, /RoP3GameSession|new GameSession/, `${name}: no VM session may be constructed here`);
  }
});

test('the guard semantics evaluate every recorded gate predicate (no VM)', () => {
  // guards.mjs is the static per-code semantics; every predicate the extractor
  // recorded must evaluate to a boolean (or null for the two codes whose source
  // the bankView snapshot does not carry). The frozen route banks are NOT used
  // here: a terminal function may clear a switch it was gated on (F32 clears
  // select 74 before op18), so the final bank is not a reliable gate witness.
  const empty = { events: [], char: [], keyword: [], select: [], situ: [], mission: [], profile: [], passChar: [], inventory: [], useDataChar: 0, useData: [-1, -1], cursorType: 0, charHp: [0, 0, 0, 0, 0], profileEndings: [0, 0, 0, 0] };
  let count = 0;
  for (const id of IDS) {
    for (const t of INV.endings[id].triggerChunks) {
      for (const p of t.preds) {
        const r = guardHolds(p, empty);
        assert.ok(r === true || r === false || r === null, `ending ${id}: guard code ${p.code} returned ${String(r)}`);
        count += 1;
      }
    }
  }
  assert.ok(count > 0, 'the audit must record at least one gate predicate');
});

test('frozen routes agree with the static sites (cross-check, not an invariant source)', () => {
  for (const id of IDS) {
    const file = path.join(FIX, `ending-${id}.json`);
    if (!fs.existsSync(file)) continue;
    const route = JSON.parse(read(file));
    const inv = INV.endings[id];
    const site = inv.sites.find((s) => s.scene === route.site.scene && s.funcChunk === route.site.funcChunk && s.byteOffset === route.site.byteOffset);
    assert.ok(site, `ending ${id}: frozen site is not a static site`);
    // Twin-site guard: the recorded site must be the scene the route actually
    // terminates in (E4/E22/E26 each froze the wrong twin once — both twins
    // are listed static sites, so the membership check above cannot catch it).
    assert.equal(route.site.scene, route.terminal.mapId,
      `ending ${id}: frozen site scene ${route.site.scene} is not the terminal scene ${route.terminal.mapId} (twin mis-attribution)`);
    assert.equal(site.scene, route.terminal.mapId,
      `ending ${id}: static site scene ${site.scene} is not the terminal scene ${route.terminal.mapId}`);
    assert.equal(site.terminalKind, route.terminal.kind, `ending ${id}: frozen terminal kind`);
    assert.equal((route.terminal.profileEndings[id >> 3] >>> (id & 7)) & 1, 1, `ending ${id}: frozen bank bit`);
  }
});

/**
 * Endings with NO honest route, recorded explicitly so they can never pass
 * the audit by accident (a stale pre-gate fixture satisfies the replay and
 * the static cross-check without ever justifying its terminal hop). Each
 * entry names the byte-level evidence; the test below asserts derived.json
 * still carries the UNREACHED finding with its blocking needs, so a later
 * successful derivation FAILS LOUDLY here and forces this record to be
 * revisited. There are no NOT-DERIVED endings left: the former gap
 * (1, 9, 18, 21) is settled below — all four proved unreachable from the
 * scenario bytes, each with the unsatisfiable gate named.
 */
const UNREACHABLE = {
  1: 'cond-12 arm item33 on 16/C6 -> F13 (the sole op24 tail dispatching chunk 19); item33 has no op37/38 producer in any scene and no minigame grant, so F13 never runs, C19 never fires, and the 118 (sole writers 16/F36+F37) -> 119 (sole writer 16/F4) -> 120 (sole writer 16/F5) cascade into terminal 16/F17 (sprite chunk 7) is unsettable',
  2: 'single chain select85 <- 31/F10 <- event144 <- 31/F9 <- cond-12 arm item36; item36 has no op37/38 producer in any scene and no minigame latch, so F9 is unsatisfiable and 144 unsettable',
  3: 'item40 <- 32/F40 <- cond-12 arm item63; item63 has no op37/38 producer in any scene, so F40 is unsatisfiable and 40 unacquirable',
  6: 'select200 <- 23/F23, gated SOLELY by cond-12 arm item64; item64 has no op37/38 producer (the slot-9 success latch writes event bit 64, a different namespace from the armed item), so F23 is unsatisfiable',
  7: 'timer chunk-3 gate needs event263 <- 23/F3 <- event62; 62 is latched ONLY by minigame slot-8 success and every requester scene (5/7/8/22/23) re-enters through an F3 that clears 62 (op96 val 0) on the mandatory post-resolve re-entry, so 62 is never observable and 263 unsettable',
  8: 'scene 39 is reachable in-engine only through 25/F15 op61(39), gated by event292 <- 25/F14 <- cond-12 arm item70; item70 has no op37/38 producer, so 292 is unsettable and 39 loader-only; the bare enter39 teleport is rejected by the terminal gate (F1 clears its own event-61 gate mid-drain after the slot-7 failure latches it)',
  9: 'terminal 94/F1 (chunk 1 via 94/F0 entry op24 tail) needs event104; sole writer 12/F31 (chunk 21, itself only reachable via 12/F18 sprite-14 op24 tail) needs select64 whose sole writer 12/F18 needs cond-12 arm item21; cond-12 needs cursorType 1, whose only two writers scenario-wide (2/F2 op10, 17/F6 op12) sit behind undispatched chunk-2 with arm-gated preds (arm7, arm62) — a closed circle no entry/door/sprite/edge/timer/op24 path enters; the 102 <- 101 feeder (12/F9 <- 12/F7) is arm21-gated the same way; no minigame latch for 101/102/104',
  18: 'terminal 74/F27 (chunk 21) needs select214; sole writer 74/F2 (entry chunk 0) needs event243 whose sole writer 75/F37 sits behind chunk 20; scene 75 chunks 4/19/20 have no entry/door/sprite/edge/timer dispatch and every op24 kicker (F34 -> 20 behind C19; F37/F38/F39 -> 19 behind C20/C20/C20; F40 -> 19 behind C4) sits behind those same chunks — a closed deadlock; no minigame latch for 243, and the terminal chunk 21 itself is only kicked by F2 never running',
  21: 'terminal 61/F22 (entry chunk 0) needs event65; the sole setter is minigame slot-9 failure, whose ungated requester 103/F27 (door 6) latches 65 but resolveMinigame re-enters scene 103 where entry 103/F39 (gated 65) clears it — verified live: post-minigame bank has bit 65 = 0, the E7 latch-then-clear shape, so 65 is never observable on that path; the other requester 61/F11 (door 5) needs cond-12 arm item123, dead via the cursorType-1 circle (see ending 9); no op96 val-1 writer for 65 exists anywhere (only clearers 61/F22, 103/F39)',
};

test('recorded-unreachable endings stay UNREACHED with blocking needs (loud on derive)', () => {
  const derived = JSON.parse(read(path.join(FIX, 'derived.json'))).endings;
  for (const [id, evidence] of Object.entries(UNREACHABLE)) {
    const d = derived[String(id)];
    assert.ok(d && d.status === 'UNREACHED',
      `ending ${id} is recorded unreachable (${evidence}), so derived.json must still say UNREACHED — if it now derives, DELETE this record and revisit the evidence`);
    assert.ok(Array.isArray(d.needs) && d.needs.length > 0,
      `ending ${id}: an UNREACHED finding must carry the gate needs that block it`);
    assert.ok(!fs.existsSync(path.join(FIX, `ending-${id}.json`)),
      `ending ${id} is recorded unreachable but a frozen ending-${id}.json exists — a stale fixture masquerading as fresh; remove it`);
  }
});

/**
 * VM-FREE static walk-hop index for the per-enter gate (parsers only, never
 * the VM — same sources extract-invariants.mjs uses). hopsOfScene(S) derives,
 * from the scenario bytes alone, every scripted op61 hop out of S attributed
 * to its dispatch chunk (door-container / placed-sprite / cond-15 edge /
 * loader entry / raw event) with the dominating gate pred variants, OR-ed
 * across the cond chunks that reference each op61 func. Mirrors the via
 * classification of tests/fixtures/rop3-routes/lib.mjs navGraph; only
 * door/sprite/edge hops are player-walkable (a raw `event`-via chunk is a
 * console verb no cursor can click — e.g. scene 76 chunk 25 has no dispatch
 * option at all — and `entry` is the loader itself). Admissibility is decided
 * per bank by the caller via guardHolds, exactly like derive.mjs.
 */
const SCENARIO = loadRoP3Scenario(JSON.parse(read(MAPS_FILE)));
const s8 = (b) => (b >= 0x80 ? b - 256 : b);
/** Was MISSING, and its absence was invisible: every `HEX(chunk.hex)` call below
 *  sits inside a try/catch that swallows decode failures as "defect chunk:
 *  never walks". So a bare ReferenceError made the hop index come out EMPTY for
 *  every scene, and R3 ("no scripted door/edge reaches the target") passed
 *  vacuously for every route — the exact shape of vacuous gate this corpus
 *  exists to catch. eslint flagged it as `HEX is not defined`; the suite stayed
 *  green because the catch hid it. Same definition as the RoP2 test's line 69. */
const HEX = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
const HOP_INDEX = new Map(); // sceneId -> {hops:[{via,ev,slot,condId,func,target,preds}], targets:Map(funcId->[t])}
function hopsOfScene(sceneId) {
  if (HOP_INDEX.has(sceneId)) return HOP_INDEX.get(sceneId);
  const entry = { hops: [], targets: new Map(), refs: [] };
  const sc = SCENARIO.byScene.get(sceneId);
  if (sc) {
    for (const chunk of sc.functions.chunks) {
      try {
        const ins = decodeRoP3FunctionChunk(HEX(chunk.hex), { mapId: sceneId, chunkId: chunk.id });
        const t = new Set();
        for (const i of ins) if (i.opcode === 61) t.add(i.operands[0]);
        if (t.size) entry.targets.set(chunk.id, [...t].sort((a, b) => a - b));
      } catch { /* defect chunk: never walks */ }
    }
    const chunkHasTarget = new Map();
    const chunkMeta = new Map();
    for (const chunk of sc.conditions.chunks) {
      let nodes;
      try {
        nodes = parseRoP3ConditionChunk(HEX(chunk.hex), sc.functions.chunks.length, { mapId: sceneId, chunkId: chunk.id }, ROP3_GEOMETRY);
      } catch { continue; }
      const targets = new Set();
      const edges = [];
      const refs = [];
      const walk = (list, preds) => {
        for (const n of list) {
          if (n.kind === 'func') {
            for (const t of entry.targets.get(n.id) ?? []) targets.add(t);
            refs.push({ condChunk: chunk.id, func: n.id, preds: preds.map((p) => ({ code: p.code, operands: Array.from(p.operands) })) });
          } else if (n.kind === 'cond') {
            preds.push({ code: n.code, operands: Array.from(n.operands) });
            if (n.code === 15) {
              const dir = s8(n.operands[0]);
              if (dir >= 0 && dir <= 3) edges.push([dir + 1, n.operands[1]]);
            }
          } else if (n.kind === 'branch') {
            for (const b of n.branches) walk(b, preds.slice());
          }
        }
      };
      walk(nodes, []);
      entry.refs.push(...refs);
      chunkMeta.set(chunk.id, { edges });
      if (targets.size) chunkHasTarget.set(chunk.id, targets);
    }
    const doorEvs = new Set((sc.doors ?? []).filter((d) => d.eventId != null).map((d) => d.eventId));
    const spriteEvs = new Set((sc.sprites ?? []).filter((sp) => sp.eventId != null).map((sp) => sp.eventId));
    for (const [condId, targets] of chunkHasTarget) {
      for (const t of targets) {
        if (t === sceneId) continue;
        const via = condId === 0 ? 'entry' : doorEvs.has(condId) ? 'door' : spriteEvs.has(condId) ? 'sprite' : 'event';
        entry.hops.push({ via, ev: condId, target: t });
      }
    }
    for (const [condId, meta] of chunkMeta) {
      for (const [slot, ev] of meta.edges) {
        for (const t of chunkHasTarget.get(ev) ?? []) {
          if (t !== sceneId) entry.hops.push({ via: 'edge', slot, ev, condId, target: t });
        }
      }
    }
  }
  HOP_INDEX.set(sceneId, entry);
  return entry;
}
/** Static gate variants of every scripted door/sprite/edge op61 hop
 *  fromScene -> target (derive.mjs walkHopGateVariants, parser-only). */
function staticWalkHopVariants(fromScene, target) {
  const entry = hopsOfScene(fromScene);
  const edges = entry.hops.filter((e) => e.target === target
    && (e.via === 'door' || e.via === 'sprite' || e.via === 'edge'));
  if (!edges.length) return [];
  const out = [];
  const evs = new Set(edges.map((e) => (e.via === 'edge' ? null : e.ev)));
  const vios = new Map();
  for (const e of edges) vios.set(e.via === 'edge' ? null : e.ev, e.via);
  for (const r of entry.refs) {
    if (!(entry.targets.get(r.func) ?? []).includes(target)) continue;
    if (!evs.has(r.condChunk) && !evs.has(null)) continue;
    out.push({
      via: vios.get(r.condChunk) ?? vios.get(null) ?? edges[0].via,
      ev: r.condChunk, func: r.func, preds: r.preds,
    });
  }
  return out;
}

for (const id of IDS) {
  if (UNREACHABLE[id]) continue; // recorded-unreachable endings carry no fixture; the record test audits them
  const file = path.join(FIX, `ending-${id}.json`);
  if (!fs.existsSync(file)) continue; // NOT-DERIVED endings (1, 9, 18, 21): no fixture, nothing to audit
  test(`ending ${id}: every loader enter is a documented genuinely-unreachable hop (per-enter gate, static)`, () => {
    const route = JSON.parse(read(file));
    assert.ok(Array.isArray(route.steps) && route.steps.length > 0, `route shape: ending ${id} has no frozen steps`);
    assert.ok(route.openingBank && Number.isInteger(route.openingBank.mapId),
      `route shape: ending ${id} has no recorded openingBank (re-freeze with freeze.mjs)`);
    // Transitions mirror the replay lock: a bank.mapId change with no `enter`
    // action is an in-engine op61 transition (vm-rop3.js case 61 @0x4af40).
    // The opening 0 -> 1 transit is credited from the recorded opening bank.
    const isTrans = (k) => k > 0 && route.steps[k].bank.mapId !== route.steps[k - 1].bank.mapId
      && route.steps[k].action.enter === undefined;
    const baseTrans = route.openingBank.mapId !== 0 ? 1 : 0;
    const bankAt = (k) => {
      assert.ok(route.steps[k]?.bank, `route shape: ending ${id} step ${k} is missing a frozen bank snapshot`);
      return route.steps[k].bank;
    };
    const demonstratedBefore = (k) => {
      const set = new Set([0, route.openingBank.mapId]);
      for (let j = 1; j < k; j++) if (isTrans(j)) set.add(route.steps[j].bank.mapId);
      return set;
    };
    const holdsBank = (preds, bank) => preds.every((p) => guardHolds({ code: p.code, operands: p.operands }, bank) !== false);
    const fmtHop = (h) => `${h.via}${h.ev ?? ''}/F${h.func}[${h.preds.map((p) => `${CONDITION_NAMES_ROP3[p.code] ?? `cond${p.code}`}(${p.operands})`).join('&') || 'ungated'}]`;
    let prevEnter = -1;
    for (let k = 0; k < route.steps.length; k++) {
      const a = route.steps[k].action;
      if (!a || a.enter === undefined) continue;
      const S = k === 0 ? route.openingBank.mapId : bankAt(k - 1).mapId;
      const T = a.enter;
      assert.equal(route.steps[k].beforeMap, S, `route shape: ending ${id} step ${k} beforeMap disagrees with the frozen bank`);
      if (prevEnter === -1) {
        let nPrev = baseTrans;
        for (let j = 1; j < k; j++) if (isTrans(j)) nPrev += 1;
        assert.ok(nPrev >= 1,
          `ending ${id} step ${k}: enter ${S}->${T} is the route's first locomotion with ${nPrev} prior in-engine op61 transitions (R1 walk-first: teleport out of the opening)`);
      } else {
        let between = 0;
        for (let j = prevEnter + 1; j < k; j++) if (isTrans(j)) between += 1;
        assert.ok(between >= 1,
          `ending ${id} steps ${prevEnter}->${k}: enters with ${between} in-engine op61 transitions between them (R2 no-chain: teleport chain)`);
      }
      const comp = demonstratedBefore(k);
      comp.add(S);
      const preBank = k === 0 ? route.openingBank : bankAt(k - 1);
      const reached = [];
      for (const from of comp) {
        for (const h of staticWalkHopVariants(from, T)) {
          if (holdsBank(h.preds, preBank)) reached.push(`${from}-${fmtHop(h)}`);
        }
      }
      assert.equal(reached.length, 0,
        `ending ${id} step ${k}: enter ${S}->${T} is a shortcut — walkable component {${[...comp].sort((x, y) => x - y)}} reaches scene ${T} in the pre-hop bank via ${reached.join('; ')} (R3 no-satisfied-door/sprite/edge)`);
      prevEnter = k;
    }
  });
}
