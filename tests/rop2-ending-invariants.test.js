/** RoP2 ending invariants — VM-INDEPENDENT path audit (no browser, no VM).
 *
 * Every oracle the 30-ending gate trusts was produced BY replaying the VM, so
 * a VM-semantics bug is baked identically into both sides of the comparison
 * (oracle circularity — commit 381b5fb shipped a wrong cond-6 model, rooms
 * satisfied actor gates, 34 ending cases stayed green). This test closes that
 * hole from the OTHER direction: for every ending it derives, from the native
 * scenario bytes alone (parsers in src/game/rop2/{scenario,cond,opcode}.js —
 * never the VM), what the terminal site, its profile-bank bit, its
 * dominating gate predicates and EVERY crossed navigation gate must be, then
 * checks the frozen route's recorded banks against them. A route that reaches
 * the right bit by a wrong path fails here even with a fully green replay.
 *
 * cond-6 incident: the unlock bits behind `useCharEq(actor)` gates flip under
 * a door click; `eventWrites` attributes every fresh event bit to its static
 * op71 writer refs and requires the step's banks to satisfy the recorded
 * guards — useDataChar == operand. The wrong model set those bits with the
 * ROOM matching and the ACTOR not: this assertion would have gone red on the
 * very first frozen route.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDoc } from './fixtures/rop2-routes/extract-invariants.mjs';
import { guardHolds } from './fixtures/rop2-routes/guards.mjs';
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { parseRoP2ConditionChunk } from '../src/game/rop2/cond.js';
import { ROP2_GEOMETRY, CONDITION_NAMES_ROP2 } from '../src/game/rop2/opcode.js';
import { GUARD_SEMANTICS } from './fixtures/rop2-routes/guards.mjs';
import { MAPS_FILE } from './fixtures/rop2-routes/chain-paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');
const read = (p) => fs.readFileSync(p, 'utf8');
const INV = JSON.parse(read(path.join(FIX, 'invariants.json'))).endings;
const IDS = [...Array(30).keys()];

const routeOf = (id) => JSON.parse(read(path.join(FIX, `ending-${id}.json`)));
// derived.json is a gitignored derivation working record: load it only when a
// NOT_DERIVED entry actually needs to be checked against it, so the audit runs
// in a checkout that has no derivation scratch file (all 30 routes derive).
const readDerived = () => JSON.parse(read(path.join(FIX, 'derived.json')));
/**
 * Endings with NO honest fresh route YET, recorded explicitly so they can never
 * pass the audit by accident (a stale pre-fix fixture satisfies the static
 * gates without replaying on the corrected VM). This is a SEARCH-status
 * record, not a game-unreachability claim: a static pass chased every
 * terminal-gate value of all three to a scenario producer with zero dead
 * ends, so the file says "we cannot find the route", never "the game has no
 * route". Each entry names the static chain evidence and the search
 * parameters tried; the record test below asserts derived.json still carries
 * the derivation failure, so a later successful derivation FAILS LOUDLY here
 * and forces this record (plus the restored audit) to be revisited.
 */
const NOT_DERIVED = {
  // EMPTY: ending 9 derived under the legal verb model (within-site rung
  // niche in derive.mjs seedTailSearch; C0 W128/D32, enters=2,
  // transitions=12, 41/F36 gameover-9 verified cold on the VM). All 30 RoP2
  // endings now carry honest fresh routes, so every id runs the two audit
  // tests below. Keep this map (and RECORDED_NOT_DERIVED in freeze.mjs) in
  // step if an ending ever loses its route again.
};

/**
 * VM-FREE static walk-hop index for the per-enter gate (parsers only, never
 * the VM — same sources extract-invariants.mjs uses). staticWalkHopsOut(S, T)
 * lists every scripted DOOR/SPRITE/EDGE hop S -> T (op46 @0x3f084 attributed
 * to a door-container / placed-sprite / cond-13 edge dispatch — the
 * player-walkable verbs; raw `event`-via cond chunks are console verbs no
 * cursor can click) with the dominating gate pred variants, OR-ed across the
 * cond chunks that reference each op46 func. Mirrors the via classification
 * of tests/fixtures/rop2-routes/lib.mjs navGraph (room doors/sprites +
 * cond-13 edge table); admissibility is decided per bank by the caller via
 * guardHolds, exactly like the nav-gate audit.
 */
const SCENARIO = loadRoP2Scenario(JSON.parse(read(MAPS_FILE)));
const HEX = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
const HOP_INDEX = new Map(); // sceneId -> [{via, ev, func, target, preds:[{code, operands}]}]
function hopsOfScene(sceneId) {
  if (HOP_INDEX.has(sceneId)) return HOP_INDEX.get(sceneId);
  const out = [];
  const sc = SCENARIO.byScene.get(sceneId);
  if (sc) {
    const targets = new Map(); // funcId -> sorted op46 target list
    for (const chunk of sc.functions.chunks) {
      try {
        const ins = decodeRoP2Function(chunk.hex, { mapId: sceneId, chunkId: chunk.id });
        const t = new Set();
        for (const i of ins) if (i.opcode === 46) t.add(i.operands[0]);
        if (t.size) targets.set(chunk.id, [...t].sort((a, b) => a - b));
      } catch { /* defect chunk: never walks */ }
    }
    const room = SCENARIO.byRoom.get(sc.roomId);
    const doorEvs = new Set((room?.doors ?? []).filter((d) => d.eventId != null).map((d) => d.eventId));
    const spriteEvs = new Set((room?.sprites ?? []).filter((sp) => sp.eventId != null).map((sp) => sp.eventId));
    const edgeEvs = new Map(); // slot -> [ev...] (cond-13 writes)
    const refs = []; // {condChunk, func, preds}
    for (const chunk of sc.conditions.chunks) {
      let nodes;
      try {
        nodes = parseRoP2ConditionChunk(HEX(chunk.hex), sc.functions.chunks.length, { mapId: sceneId, chunkId: chunk.id }, ROP2_GEOMETRY);
      } catch { continue; }
      const walk = (list, preds) => {
        for (const n of list) {
          if (n.kind === 'func') {
            refs.push({ condChunk: chunk.id, func: n.id, preds: preds.map((p) => ({ code: p.code, operands: Array.from(p.operands) })) });
          } else if (n.kind === 'cond') {
            if (n.code <= 11) preds.push(n);
            if (n.code === 13) {
              const slot = n.operands[0] >= 0x80 ? n.operands[0] - 256 : n.operands[0];
              if (slot >= 0 && slot <= 3) {
                if (!edgeEvs.has(slot)) edgeEvs.set(slot, []);
                if (!edgeEvs.get(slot).includes(n.operands[1])) edgeEvs.get(slot).push(n.operands[1]);
              }
            }
          } else if (n.kind === 'branch') {
            for (const b of n.branches) walk(b, preds.slice());
          }
        }
      };
      walk(nodes, []);
    }
    for (const r of refs) {
      for (const t of targets.get(r.func) ?? []) {
        if (t === sceneId) continue;
        const via = doorEvs.has(r.condChunk) ? 'door' : spriteEvs.has(r.condChunk) ? 'sprite' : 'event';
        out.push({ via, ev: r.condChunk, func: r.func, target: t, preds: r.preds });
      }
    }
    for (const [, evs] of edgeEvs) {
      for (const ev of evs) {
        for (const r of refs.filter((x) => x.condChunk === ev)) {
          for (const t of targets.get(r.func) ?? []) {
            if (t === sceneId) continue;
            out.push({ via: 'edge', ev, func: r.func, target: t, preds: r.preds });
          }
        }
      }
    }
  }
  HOP_INDEX.set(sceneId, out);
  return out;
}
function staticWalkHopsOut(sceneId, target) {
  return hopsOfScene(sceneId).filter((h) => h.target === target && h.via !== 'event');
}

test('the invariant fixture re-derives byte-identically from the scenario bytes (lock)', () => {
  const fresh = buildDoc();
  const tracked = JSON.parse(read(path.join(FIX, 'invariants.json')));
  delete fresh.parserHash;
  delete tracked.parserHash;
  assert.deepEqual(fresh, tracked,
    'invariants.json no longer matches a fresh static derivation — scenario data or the parsers moved; npm run rop2:regen');
  const e6 = Object.values(INV).flatMap((e) => e.eventWrites.flatMap((w) => w.writers.flatMap((wr) => wr.preds.filter((p) => p.code === 6))));
  assert.ok(e6.length > 0, 'the audit must still cover useCharEq(cond-6) actor gates — the incident class');
});

for (const id of IDS) {
  if (NOT_DERIVED[id]) {
    test(`ending ${id}: recorded not-derived (no honest fresh route yet)`, () => {
      const d = readDerived()[String(id)];
      assert.ok(d && !d.ok && typeof d.fail === 'string',
        `ending ${id} is recorded not-derived (${NOT_DERIVED[id]}), so derived.json must still carry its derivation failure — if it now derives, DELETE this record and restore the two audit tests`);
    });
    continue;
  }
  test(`ending ${id}: frozen terminal site + bank bit match the static scenario`, () => {
    const route = routeOf(id);
    const inv = INV[id];
    assert.ok(inv, `invariants.json covers ending ${id}`);
    assert.deepEqual(route.site, inv.site, 'site matches the static re-find (scene/room/func/offset/op/arg exist BYTES IN THE CHUNK)');
    assert.equal(inv.site.arg, id, 'the terminal opcode carries exactly this ending id');
    assert.equal(inv.terminalKind, route.terminal.kind, 'terminal kind follows the opcode (15 gameover / 70 unlock)');
    assert.equal(inv.bankBit.byte, id >> 3);
    assert.equal(inv.bankBit.mask, 1 << (id & 7));
    const specHit = inv.specSites.some((s) => s.scene === route.site.scene && s.funcChunk === route.site.funcChunk && s.byteOffset === route.site.byteOffset);
    assert.ok(specHit, `site is one of the independently-derived native spec sites ${JSON.stringify(inv.specSites)}`);
    if (route.terminal.kind === 'gameover') {
      assert.equal(route.terminal.funcChunk, route.site.funcChunk, 'terminal executed the site func chunk');
      assert.equal(route.terminal.opOffset, route.site.byteOffset, 'terminal stopped at the site byte offset');
      assert.equal(route.terminal.gameoverId, route.site.arg, 'gameover id == site arg');
    }
    const last = route.steps.at(-1).bank;
    assert.equal(last.mapId, route.terminal.mapId, 'the last frozen bank stands at the terminal scene');
    assert.deepEqual(last.profileEndings, route.terminal.profileEndings, 'the last frozen bank carries the terminal bank');
    assert.equal((last.profileEndings[inv.bankBit.byte] & inv.bankBit.mask), inv.bankBit.mask,
      `ending ${id} bit (${inv.bankBit.byte}>>${inv.bankBit.bit}) set in the frozen profile bank`);
  });

  test(`ending ${id}: terminal + navigation + event-writer guards satisfied by the frozen banks (static)`, () => {
    const route = routeOf(id);
    const inv = INV[id];
    assert.ok(inv.guards.length > 0, `scene ${route.site.scene} dispatches F${route.site.funcChunk} from at least one cond chunk`);
    // Shape-hardened bank access: a route whose step list does not fit an
    // audit assumption must fail with a MESSAGE naming the shape, never a
    // TypeError (a crash says nothing about whether the route is right).
    assert.ok(Array.isArray(route.steps) && route.steps.length > 0, `route shape: ending ${id} has no frozen steps`);
    const banksOf = (i) => {
      assert.ok(Number.isInteger(i) && i >= 1,
        `route shape: ending ${id} step index ${i} has no before-bank (the audit assumes step >= 1)`);
      assert.ok(i < route.steps.length,
        `route shape: ending ${id} step index ${i} out of range (${route.steps.length} frozen steps)`);
      const a = route.steps[i - 1]?.bank, b = route.steps[i]?.bank;
      assert.ok(a && b, `route shape: ending ${id} step ${i} is missing a frozen bank snapshot`);
      return [a, b];
    };
    const satisfied = (cands, banks) => cands.some((c) => c.preds.every((p) => guardHolds(p, banks[0]) !== false)
      || c.preds.every((p) => guardHolds(p, banks[1]) !== false));

    // terminal dispatch: some static ref into the site func is fully met by
    // one of the final step's banks; when the named final action's own cond
    // chunk (door/dispatch ev) carries refs into the site func, THAT chunk
    // must be the met one (a bit-setting click earlier in the drain only
    // arms the site; then the idle scan dispatches it — no binding there).
    const lastStep = route.steps.length - 1;
    const lastAction = route.steps[lastStep].action;
    const allRefs = inv.guards.flatMap((g) => g.refs.map((r) => ({ condChunk: g.condChunk, preds: r.preds, chain: r.chain })));
    const fmtChain = (headChunk, c) => `C${headChunk}->${c.hops.map((h) => `F${h.func}-op21[${h.op21}]->C${h.chunk}`).join('->')}`;
    const fmtRef = (r) => (r.chain
      ? `chain ${fmtChain(r.condChunk, r.chain)} (supplied sel ${JSON.stringify(r.chain.supplied)}): ${r.preds.map((p) => `${p.name}(${p.operands})`)}`
      : `direct C${r.condChunk}: ${r.preds.map((p) => `${p.name}(${p.operands})`)}`);
    assert.ok(satisfied(allRefs, banksOf(lastStep)),
      `terminal gate: no static cond ref into F${route.site.funcChunk} is satisfied by the final banks ${JSON.stringify({
        useChar: route.steps[lastStep].bank.useDataChar, hero: route.steps[lastStep].bank.heroChar, cursor: route.steps[lastStep].bank.cursorType,
        preds: allRefs.map(fmtRef) })}`);
    const bindingEv = lastAction.door ?? lastAction.dispatch;
    if (bindingEv !== undefined) {
      const bound = allRefs.filter((r) => r.condChunk === bindingEv);
      if (bound.length) {
        assert.ok(satisfied(bound, banksOf(lastStep)), `cond chunk ${bindingEv} dominating F${route.site.funcChunk}: guards unmet by the final banks`);
      }
    }

    // navigation: every in-engine scene change is justified by a static gate
    // the recorded banks satisfy (direct op46 ref or audited first hop of a
    // documented entry-transit bridge); loader enters are counted.
    let enters = 0;
    for (const g of inv.navGates) {
      if (g.via === 'enter') { enters += 1; continue; }
      const ok = g.candidates.length
        ? satisfied(g.candidates, banksOf(g.step))
        : (g.bridges ?? []).some((b) => satisfied([b.firstHop], banksOf(g.step)));
      assert.ok(ok, `ending ${id} step ${g.step} (${g.via}${g.ev !== undefined ? ' ev' + g.ev : ''}) ${g.from}->${g.to}: no static gate the frozen banks satisfy`);
    }
    assert.equal(enters, route.steps.filter((s) => s.action.enter !== undefined).length, 'loader-enter steps match the route');

    // event-writer attribution (the cond-6 audit): every fresh event bit has
    // a static writer in a touched scene whose dominating guards the banks
    // satisfy — actor/cursor/item/select/situ channels included.
    for (const w of inv.eventWrites) {
      assert.ok(satisfied(w.writers, banksOf(w.step)),
        `ending ${id} step ${w.step}: event bit ${w.ev} flipped without a satisfying static writer gate (writers ${JSON.stringify(w.writers.map((x) => ({ s: x.scene, c: x.condChunk, f: x.func, p: x.preds.map((q) => [q.name, q.operands]), ...(x.chain ? { via: fmtChain(x.condChunk, x.chain), supplied: x.chain.supplied } : {}) })))})`);
    }
  });

  test(`ending ${id}: every loader enter is a documented genuinely-unreachable hop (per-enter gate)`, () => {
    const route = routeOf(id);
    assert.ok(Array.isArray(route.steps) && route.steps.length > 0, `route shape: ending ${id} has no frozen steps`);
    const isTrans = (k) => k > 0 && route.steps[k].bank.mapId !== route.steps[k - 1].bank.mapId
      && route.steps[k].action.enter === undefined;
    const bankAt = (k) => {
      assert.ok(route.steps[k]?.bank, `route shape: ending ${id} step ${k} is missing a frozen bank snapshot`);
      return route.steps[k].bank;
    };
    const demonstratedBefore = (k) => {
      const set = new Set([0]);
      for (let j = 1; j < k; j++) if (isTrans(j)) set.add(route.steps[j].bank.mapId);
      return set;
    };
    const holdsBank = (preds, bank) => preds.every((p) => guardHolds(
      { check: GUARD_SEMANTICS[p.code]?.check ?? null, operands: p.operands }, bank) !== false);
    const fmtHop = (h) => `${h.from}-${h.via}${h.ev ?? ''}/F${h.func}[${h.preds.map((p) => `${CONDITION_NAMES_ROP2[p.code]}(${p.operands})`).join('&') || 'ungated'}]`;
    let prevEnter = -1;
    for (let k = 1; k < route.steps.length; k++) {
      const a = route.steps[k].action;
      if (!a || a.enter === undefined) continue;
      const S = bankAt(k - 1).mapId;
      const T = a.enter;
      assert.equal(route.steps[k].beforeMap, S, `route shape: ending ${id} step ${k} beforeMap disagrees with the frozen bank`);
      if (prevEnter === -1) {
        let nPrev = 0;
        for (let j = 1; j < k; j++) if (isTrans(j)) nPrev += 1;
        assert.ok(nPrev >= 1,
          `ending ${id} step ${k}: enter ${S}->${T} is the route's first locomotion with ${nPrev} prior in-engine transitions (R1 walk-first: teleport out of the opening)`);
      } else {
        let between = 0;
        for (let j = prevEnter + 1; j < k; j++) if (isTrans(j)) between += 1;
        assert.ok(between >= 1,
          `ending ${id} steps ${prevEnter}->${k}: enters with ${between} in-engine transitions between them (R2 no-chain: teleport chain)`);
      }
      const comp = demonstratedBefore(k);
      comp.add(S);
      const preBank = bankAt(k - 1);
      const reached = [];
      for (const from of comp) {
        for (const h of staticWalkHopsOut(from, T)) {
          if (holdsBank(h.preds, preBank)) reached.push(fmtHop(h));
        }
      }
      assert.equal(reached.length, 0,
        `ending ${id} step ${k}: enter ${S}->${T} is a shortcut — walkable component {${[...comp].sort((x, y) => x - y)}} reaches scene ${T} in the pre-hop bank via ${reached.join('; ')} (R3 no-satisfied-door/edge)`);
      prevEnter = k;
    }
  });
}
