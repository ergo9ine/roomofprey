// Consolidated unit suite (1 source file): tests/unit/rop4/rop4-ending-invariants.test.js
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/domain/cond.js';
import { CONDITION_NAMES_ROP4, FUNCTION_WIDTHS_ROP4, ROP4_GEOMETRY } from '../../../src/packs/rop4/domain/opcode.js';
import { decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/domain/scenario.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** RoP4 ending invariants — VM-INDEPENDENT static audit (no browser, no VM).
 *
 * Pack 4's route corpus (derived.json + ending-N.json) asserts that a static
 * derivation reproduces itself — which catches decoder drift, and nothing
 * else. Every route there was picked BY the derivation, so a wrong gate model
 * is baked identically into both sides (oracle circularity — RoP2's cond-6
 * incident, where 34 replay cases stayed green under a wrong model).
 *
 * This test closes that hole from the OTHER direction, in the shape of
 * RoP2's 91/91 and RoP3's 30/30 (but with pack-4 contracts, which differ by
 * revision — nothing here is ported): from the NATIVE SCENARIO BYTES ALONE,
 * through the committed pure parsers only, it re-finds every op111 site,
 * every gate variant dominating each terminal func with its guard class and
 * concrete satisfiers — then checks the corpus's CHOICE against that
 * byte-derived candidate set:
 *
 *   1. the chosen site decodes bytes-in-chunk to op111[ending] (operand byte
 *      IS the ending id — own namespace, not event/item);
 *   2. the chosen gate is a real cond-chunk -> func reference with the exact
 *      recorded preds (branch-local, no leakage across branches);
 *   3. the guard class is honest (unconditional iff no state pred) and every
 *      "satisfiable" route names a concrete satisfier;
 *   4. the route lands where it claims (scene sites in draining scenes, never
 *      in a dark scene; markers name only dark scenes);
 *   5. the walk shape pairs with a domain check (dispatch == gate chunk,
 *      run == site func, terminal operand == ending).
 *
 * Anti-vacuity discipline (RoP3 paid for this: a missing HEX helper eaten by
 * a try/catch left an entire guard vacuous while the suite passed): HEX is
 * module-scope and every invariant asserts explicit tallies — 124 sites,
 * 25 unconditional / 11 satisfiable chosen, 36 derived / 4 markers. An empty
 * candidate set fails loudly, never passes silently.
 *
 * Mutation harness: ROP4_INVARIANTS_FILE / ROP4_DERIVED_FILE point the audit
 * at alternate docs (the lock test is skipped under override). Used to prove
 * each invariant can fail — see .analysis/rop4/spec-endings/invariants.md.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes');
const read = (p) => fs.readFileSync(p, 'utf8');
const HEX = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

/** Alternate docs for mutation proofs (lock test skipped under override). */
const INV_FILE = process.env.ROP4_INVARIANTS_FILE ?? path.join(FIX, 'invariants.json');
const DERIVED_FILE = process.env.ROP4_DERIVED_FILE ?? path.join(FIX, 'derived.json');
const OVERRIDDEN = process.env.ROP4_INVARIANTS_FILE !== undefined || process.env.ROP4_DERIVED_FILE !== undefined;
const INV = JSON.parse(read(INV_FILE)).endings;
const DERIVED = JSON.parse(read(DERIVED_FILE)).endings;

/** Measured op111 site census (124 sites, locked by rop4-endings.test.js). */
const EXPECTED_COUNTS = {
  0: 1, 1: 3, 2: 1, 3: 2, 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 2,
  10: 1, 11: 1, 12: 1, 13: 1, 14: 1, 15: 1, 16: 1, 17: 1, 18: 1, 19: 20,
  20: 4, 21: 2, 22: 1, 23: 1, 24: 1, 25: 1, 26: 1, 27: 1, 28: 8, 29: 3,
  30: 1, 31: 1, 32: 1, 33: 3, 34: 1, 35: 1, 36: 1, 37: 1, 38: 1, 39: 45,
};
/** Endings with no honest route: every site stands in a dark scene. */
const EXPECTED_MARKERS = { 22: [161], 23: [88], 24: [88], 25: [88] };
const DARK_SCENES = Object.freeze([88, 157, 161]);
/** Verdict-cascade scenes: reachable+draining via lastmile, not the reach2 fixpoint. */
const CASCADE_SCENES = Object.freeze([23, 60, 154]);

/** Static guard semantics per RoP4 cond code (native case bodies — never the VM).
 *  `state: false` means the pred is not a run-state gate (vacuous 255-triple,
 *  hardFalse, edge-map context). Codes 12/13/16/17 have zero corpus sites and
 *  throw rather than classify — a terminal gated by one fails loudly. */
function predClass(code, operands) {
  const ops = Array.from(operands);
  switch (code) {
    case 0: return { state: true, mechanism: `shop purchase (buy item ${ops[0]})` };
    case 1: return { state: true, mechanism: `character switch (actor ${ops[0]})` };
    case 2: return { state: true, mechanism: `cursor mode ${ops[0]}` };
    case 3: {
      const ids = [];
      for (let k = 0; k + 1 < ops.length; k += 2) {
        if (ops[k] !== 255 && ops[k + 1] !== 255) ids.push(`${ops[k]}:${ops[k + 1]}`);
      }
      return ids.length
        ? { state: true, mechanism: `event-switch progression (switches ${ids.join(', ')})` }
        : { state: false, mechanism: null };
    }
    case 4: return { state: true, mechanism: 'context flag (dynamic run state)' };
    case 5: return { state: true, mechanism: `prior ending unlock bit ${ops[0]}` };
    case 6: return { state: true, mechanism: `item pickup (item ${ops[0]})` };
    case 7: return { state: true, mechanism: `keyword ${ops[0]}` };
    case 8: return { state: true, save: true, mechanism: 'SAVE FILE (param bank)' };
    case 9: return { state: true, mechanism: 'context byte (dynamic run state)' };
    case 10: return { state: true, mechanism: `select answer (switch ${ops[0]} row ${ops[1]})` };
    case 11: return { state: true, mechanism: `situ-switch progression (situ ${ops[0]})` };
    case 12:
    case 13:
    case 16:
    case 17:
      throw new Error(`cond ${code} has zero corpus sites yet gates a terminal — refusing to classify`);
    case 14: return { state: true, mechanism: `item use (arm + use item ${ops[0]})` };
    case 15: return { state: false, dead: true, mechanism: null };
    case 18: return { state: false, mechanism: null };
    default: throw new Error(`cond code ${code} outside the RoP4 19-code space`);
  }
}

function classifyVariant(preds) {
  const items = preds.map((p) => ({ ...p, ...predClass(p.code, p.operands) }));
  if (items.some((i) => i.dead)) return { kind: 'dead', items };
  if (items.some((i) => i.save)) return { kind: 'save-dependent', items };
  if (!items.some((i) => i.state)) return { kind: 'unconditional', items };
  return { kind: 'satisfiable', items };
}

/** Byte-derived invariant doc: every op111 site + every gate variant per ending.
 *  Parsers only, never the VM. (HEX failures must throw here — never inside a
 *  try/catch that could swallow them into an empty, vacuously-passing doc.) */
function buildInvariants() {
  if (FUNCTION_WIDTHS_ROP4[111] !== 1) throw new Error('op111 width drifted — ending namespace census invalid');
  const scenario = loadRoP4Scenario(JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
  const endings = {};
  for (let id = 0; id < 40; id += 1) {
    const sites = [];
    const records = [...scenario.byScene.entries()].map(([s, r]) => ({ r, bank: 'scene', scene: s, asset: r.assetId }))
      .concat([...scenario.bySystem.entries()].map(([a, r]) => ({ r, bank: 'system', scene: null, asset: a })));
    for (const { r, bank, scene, asset } of records) {
      for (const chunk of r.functions.chunks) {
        let ins;
        try {
          ins = decodeRoP4Function(chunk.hex, { mapId: r.id, chunkId: chunk.id });
        } catch { continue; }
        for (const i of ins) {
          if (i.opcode !== 111 || i.operands[0] !== id) continue;
          const rawHex = chunk.hex.slice(i.offset * 2, (i.offset + FUNCTION_WIDTHS_ROP4[111] + 1) * 2);
          if (rawHex.slice(0, 2) !== '6f') throw new Error(`op111 site ${bank}:${asset}/F${chunk.id}@${i.offset}: raw byte != 6f`);
          sites.push({ bank, scene, asset, funcChunk: chunk.id, byteOffset: i.offset, ending: id, rawHex });
        }
      }
    }
    sites.sort((a, b) => a.asset - b.asset || a.funcChunk - b.funcChunk || a.byteOffset - b.byteOffset);
    const variants = [];
    const banks = new Map();
    for (const s of sites) {
      const key = `${s.bank}:${s.asset}`;
      if (!banks.has(key)) {
        banks.set(key, {
          rec: s.bank === 'scene' ? scenario.byScene.get(s.scene) : scenario.bySystem.get(s.asset),
          funcs: new Set(),
        });
      }
      banks.get(key).funcs.add(s.funcChunk);
    }
    for (const [key, { rec, funcs }] of banks) {
      const first = sites.find((s) => `${s.bank}:${s.asset}` === key);
      const fc = rec.functions.chunks.length;
      for (const chunk of rec.conditions.chunks) {
        let nodes;
        try {
          nodes = parseRoP4ConditionChunk(HEX(chunk.hex), fc, { mapId: rec.id, chunkId: chunk.id }, ROP4_GEOMETRY);
        } catch { continue; }
        const walk = (list, preds) => {
          for (const n of list) {
            if (n.kind === 'func') {
              if (funcs.has(n.id)) {
                const ps = preds.map((p) => ({ code: p.code, name: CONDITION_NAMES_ROP4[p.code], operands: Array.from(p.operands) }));
                const v = classifyVariant(ps);
                variants.push({
                  bank: first.bank, asset: first.asset, scene: first.scene,
                  funcChunk: n.id, condChunk: chunk.id, refOffset: n.offset,
                  preds: ps, guardClass: v.kind,
                  satisfiers: v.items.filter((i) => i.state).map((i) => i.mechanism),
                });
              }
            } else if (n.kind === 'cond') {
              preds.push(n);
            } else if (n.kind === 'branch') {
              for (const b of n.branches) walk(b, preds.slice());
            }
          }
        };
        walk(nodes, []);
      }
    }
    variants.sort((a, b) => a.asset - b.asset || a.condChunk - b.condChunk || a.refOffset - b.refOffset);
    endings[id] = { ending: id, siteCount: sites.length, sites, variants };
  }
  return {
    note: 'VM-INDEPENDENT static invariant doc (native scenario bytes + parsers only, NEVER a VM replay). Locked by tests/rop4-ending-invariants.test.js',
    op: 111,
    opHex: '6f',
    endings,
  };
}

const DERIVED_IDS = Object.entries(DERIVED).filter(([, e]) => e.status === 'DERIVED').map(([id]) => Number(id));
const routeOf = (id) => {
  const res = DERIVED[String(id)];
  assert.ok(res && res.status === 'DERIVED', `ending ${id}: corpus carries no derived route`);
  return res.route;
};

test('the invariant chain imports no VM and constructs no session (the circularity this file kills)', () => {
  // Self-scan: the checker's own banned-list literals (lines mentioning
  // `banned`) are excluded so the lock cannot trip on itself — anything else
  // referencing a VM/session fails here.
  const src = read(fileURLToPath(import.meta.url)).split('\n').filter((l) => !l.includes('banned')).join('\n');
  for (const banned of ['vm-', 'vm.js', 'GameSession', 'state4', 'registry', 'new Session', 'createSession', 'save4', 'boot.js', 'scene4']) {
    assert.ok(!src.includes(banned), `invariant chain must never reference a VM/session (${banned})`);
  }
  assert.ok(!/^\s*import.*session/im.test(src), 'invariant chain must never import a session');
  // Session-verb *calls* (dot-form facades), not documentation mentions:
  // evidence strings cite native addresses (@0x88eb8), which must not trip.
  assert.ok(!/\.(loadMap|dispatchEvent|inspect|moveEdge|selectUseSlot|tick|advanceDialogue)\s*\(/.test(src),
    'invariant chain constructs no session verbs');
  assert.ok(!/\b(newSession|cloneSession|new\s+Session)\s*\(/.test(src), 'invariant chain constructs no session');
  for (const mod of ['scenario.js', 'cond.js', 'opcode.js']) {
    assert.ok(src.includes(mod), `invariant chain is built from the committed parser ${mod}`);
  }
});

test('the invariant fixture re-derives byte-identically from the scenario bytes (lock)', { skip: OVERRIDDEN }, () => {
  const fresh = buildInvariants();
  const tracked = JSON.parse(read(path.join(FIX, 'invariants.json')));
  assert.deepEqual(fresh, tracked,
    'invariants.json no longer matches a fresh static derivation — scenario data or the parsers moved');
});

test('site integrity: 124 op111 sites, operand byte IS the ending id, corpus choice is one of them', () => {
  let total = 0;
  let variantTotal = 0;
  const scenario = loadRoP4Scenario(JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
  assert.deepEqual(DERIVED_IDS.sort((a, b) => a - b),
    [...Array(40).keys()].filter((id) => ![22, 23, 24, 25].includes(id)),
    'corpus derives exactly the 36 reachable endings (22-25 are loud markers)');
  for (let id = 0; id < 40; id += 1) {
    const inv = INV[id];
    assert.ok(inv, `invariants.json covers ending ${id}`);
    // Census: same byte-derived table the endings corpus locks (124 total).
    assert.equal(inv.siteCount, EXPECTED_COUNTS[id], `ending ${id} op111 site census`);
    assert.equal(inv.sites.length, inv.siteCount, `ending ${id}: recorded sites match the count`);
    total += inv.siteCount;
    // Anti-vacuity: every ending's terminal funcs have ≥1 static gate variant.
    assert.ok(inv.variants.length > 0, `ending ${id}: no gate variant references a terminal func — the gate audit would pass vacuously`);
    variantTotal += inv.variants.length;
    for (const s of inv.sites) {
      // Domain check, not just a walk: the operand byte is the ending id in
      // its own namespace (not an event/item id that happens to decode).
      assert.equal(s.rawHex, `6f${id.toString(16).padStart(2, '0')}`, `ending ${id}: site raw bytes carry op 0x6f + operand id`);
      const record = s.bank === 'scene' ? scenario.byScene.get(s.scene) : scenario.bySystem.get(s.asset);
      assert.ok(record, `ending ${id}: site bank asset ${s.asset} present in the scenario`);
      const chunk = record.functions.chunks.find((c) => c.id === s.funcChunk);
      assert.ok(chunk, `ending ${id}: F${s.funcChunk} present in asset ${s.asset}`);
      assert.equal(chunk.hex.slice(s.byteOffset * 2, s.byteOffset * 2 + 4), s.rawHex, `ending ${id}: raw bytes re-found at the site`);
      const hit = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id }).find((i) => i.offset === s.byteOffset);
      assert.ok(hit && hit.opcode === 111 && hit.operands[0] === id, `ending ${id}: op111[${id}] decoded at the site offset`);
    }
    if (DERIVED[String(id)]?.status !== 'DERIVED') continue;
    const site = routeOf(id).site;
    const hit = inv.sites.find((s) => s.bank === site.bank && s.asset === site.asset
      && s.funcChunk === site.funcChunk && s.byteOffset === site.byteOffset);
    assert.ok(hit, `ending ${id}: corpus site ${site.bank}:${site.asset}/F${site.funcChunk}@${site.byteOffset} is not a byte-derived site (twin mis-attribution)`);
    assert.equal(hit.rawHex, site.rawHex, `ending ${id}: corpus site raw bytes match the bytes in the chunk`);
  }
  assert.equal(total, 124, 'corpus op111 site census');
  assert.ok(variantTotal > 100, `gate-variant pool must be non-trivial (got ${variantTotal})`);
});

test('gate connectivity + guard honesty: the corpus gate is a real cond dispatch, class matches the preds', () => {
  const tally = { unconditional: 0, satisfiable: 0, 'save-dependent': 0, dead: 0 };
  let predTotal = 0;
  for (const id of DERIVED_IDS) {
    const route = routeOf(id);
    const inv = INV[id];
    const dispatchGate = (route.steps.find((s) => s.dispatch !== undefined)?.gate ?? []);
    const match = inv.variants.find((v) => v.bank === route.site.bank && v.asset === route.site.asset
      && v.funcChunk === route.site.funcChunk && v.condChunk === route.gate.condChunk
      && v.refOffset === route.gate.refOffset && JSON.stringify(v.preds) === JSON.stringify(dispatchGate));
    assert.ok(match, `ending ${id}: corpus gate C${route.gate.condChunk}@${route.gate.refOffset} with preds ${JSON.stringify(dispatchGate)} is not a byte-derived dispatch into F${route.site.funcChunk}`);
    // Guard honesty: the class is recomputed from the preds, never trusted.
    const statePreds = match.preds.filter((p) => {
      if (p.code === 15 || p.code === 18) return false;
      if (p.code === 3 && p.operands.every((o) => o === 255)) return false;
      return true;
    });
    if (route.guardClass === 'unconditional') {
      assert.equal(statePreds.length, 0, `ending ${id}: unconditional route carries a state gate ${JSON.stringify(statePreds)}`);
    } else {
      assert.ok(statePreds.length > 0, `ending ${id}: ${route.guardClass} route names no state gate`);
    }
    assert.equal(route.guardClass, match.guardClass, `ending ${id}: corpus guard class disagrees with the byte-derived class`);
    assert.ok(!match.preds.some((p) => p.code === 15), `ending ${id}: hardFalse-guarded route can never fire`);
    // Namespace check: every pred code is in the RoP4 19-code space and the
    // recorded name is the committed name for that code.
    for (const p of match.preds) {
      assert.ok(Number.isInteger(p.code) && p.code >= 0 && p.code <= 18, `ending ${id}: pred code ${p.code} outside the RoP4 space`);
      assert.equal(p.name, CONDITION_NAMES_ROP4[p.code], `ending ${id}: pred name/code skew (${p.name} vs code ${p.code})`);
    }
    predTotal += match.preds.length;
    tally[route.guardClass] += 1;
  }
  assert.deepEqual(tally, { unconditional: 25, satisfiable: 11, 'save-dependent': 0, dead: 0 },
    'guard-class tally across the 36 derived routes (a drift here is a reclassification, fail loudly)');
  assert.ok(predTotal > 0, 'the gate audit must evaluate at least one recorded predicate');
});

test('satisfier concreteness: every satisfiable guard names its mechanism, unconditional names none', () => {
  const satIds = [];
  for (const id of DERIVED_IDS) {
    const route = routeOf(id);
    const inv = INV[id];
    const match = inv.variants.find((v) => v.bank === route.site.bank && v.asset === route.site.asset
      && v.funcChunk === route.site.funcChunk && v.condChunk === route.gate.condChunk && v.refOffset === route.gate.refOffset);
    assert.ok(match, `ending ${id}: no byte variant for the corpus gate`);
    if (route.guardClass === 'unconditional') {
      assert.deepEqual(match.satisfiers, [], `ending ${id}: unconditional gate lists satisfiers`);
      assert.deepEqual(route.satisfiedBy, [], `ending ${id}: unconditional route claims a satisfier`);
    } else {
      satIds.push(id);
      assert.ok(match.satisfiers.length > 0, `ending ${id}: satisfiable gate has no byte-derived satisfier`);
      for (const m of match.satisfiers) {
        assert.ok(typeof m === 'string' && m.length > 0, `ending ${id}: empty satisfier mechanism`);
        assert.match(m, /item|switch|select|save|keyword|character|cursor|progression|pickup|purchase|answer|context|unlock/i,
          `ending ${id}: satisfier names no concrete mechanism (${m})`);
      }
      assert.ok(route.satisfiedBy.length > 0, `ending ${id}: satisfiable route names no concrete satisfier in the corpus`);
    }
  }
  assert.equal(satIds.length, 11, 'exactly the 11 satisfiable routes carry satisfiers');
});

test('landing + darkness: scene routes stand in draining scenes, markers name only dark ones', () => {
  const reach2 = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json')));
  const draining = new Set([...(reach2.endingAndDraining?.scenes ?? []), ...CASCADE_SCENES]);
  assert.equal(draining.size, 32, '32 ending scenes reach and drain (29 fixpoint + 3 verdict cascades)');
  // Dark-triple cross-check against the committed darkthree re-derivation.
  const darkthree = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-darkthree', 'darkthree.json')));
  for (const id of [22, 23, 24, 25]) {
    const chunks = darkthree.endings[String(id)] ?? [];
    assert.ok(chunks.length > 0, `ending ${id}: darkthree records no terminal chunks`);
    for (const c of chunks) {
      const scene = Number(String(c).slice(1).split('/')[0]);
      assert.ok(DARK_SCENES.includes(scene), `ending ${id}: darkthree chunk ${c} is not in a dark scene`);
    }
  }
  const drain = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json')));
  const drainScenes = new Map(drain.perEnding.map((e) => [e.scene, e.endingIds]));
  assert.equal(drainScenes.size, 29, 'drain per-ending cover is the 29 fixpoint scenes');
  for (const id of DERIVED_IDS) {
    const site = routeOf(id).site;
    if (site.bank === 'scene') {
      assert.ok(draining.has(site.scene), `ending ${id}: site scene ${site.scene} reaches but does not drain`);
      assert.ok(!DARK_SCENES.includes(site.scene), `ending ${id}: route visits dark scene ${site.scene}`);
      if (!CASCADE_SCENES.includes(site.scene)) {
        assert.ok((drainScenes.get(site.scene) ?? []).includes(id),
          `ending ${id}: drain cover for scene ${site.scene} does not list this ending`);
      }
    }
  }
  // Markers: loud NOT-DERIVED records naming only dark scenes.
  assert.deepEqual(DERIVED_IDS.length, 36, '36 derived routes');
  for (const [id, scenes] of Object.entries(EXPECTED_MARKERS)) {
    const res = DERIVED[String(id)];
    assert.ok(res && res.status === 'NOT-DERIVED', `ending ${id} must stay a loud marker, never a route`);
    assert.deepEqual(res.scenes, scenes, `ending ${id} marker must name the dark scene(s)`);
    for (const s of scenes) assert.ok(DARK_SCENES.includes(s), `ending ${id}: marker scene ${s} is not dark`);
    assert.ok(!Array.isArray(res.route?.steps) && !res.route?.site, `ending ${id} marker must carry no route material`);
  }
});

test('walk pairing: each route walks enter -> dispatch -> op111 with the gate dispatch + site func', () => {
  for (const id of DERIVED_IDS) {
    const route = routeOf(id);
    const inv = INV[id];
    const steps = route.steps;
    const terms = steps.filter((s) => s.op === 111);
    assert.equal(terms.length, 1, `ending ${id}: exactly one terminal step`);
    assert.equal(terms[0].ending, id, `ending ${id}: terminal unlocks this ending`);
    assert.equal(terms[0].run, route.site.funcChunk, `ending ${id}: terminal runs the site func chunk`);
    assert.equal(terms[0].byteOffset, route.site.byteOffset, `ending ${id}: terminal stops at the site byte offset`);
    const dispatch = steps.find((s) => s.dispatch !== undefined);
    assert.ok(dispatch, `ending ${id}: no dispatch step`);
    // An exact walk is not proof — pair it with the domain check: the walk's
    // dispatch chunk and func are the byte-derived gate and site.
    assert.equal(dispatch.dispatch, route.gate.condChunk, `ending ${id}: walk dispatches the gate cond chunk`);
    assert.ok(inv.variants.some((v) => v.condChunk === dispatch.dispatch && v.funcChunk === terms[0].run),
      `ending ${id}: walk dispatch C${dispatch.dispatch} -> F${terms[0].run} is not a byte-derived gate`);
    if (route.site.bank === 'scene') {
      assert.equal(steps[0].enter, route.site.scene, `ending ${id}: walk enters the site scene`);
      assert.ok(['entry', 'tap'].includes(dispatch.via), `ending ${id}: scene arrival verb ${dispatch.via}`);
      assert.equal(route.arrival.verb, dispatch.via, `ending ${id}: recorded arrival matches the walk`);
    } else {
      assert.ok(!steps.some((s) => s.enter !== undefined), `ending ${id}: system route must not loader-enter a scene`);
      assert.ok(['system-chain', 'system-entry'].includes(dispatch.via), `ending ${id}: system arrival verb ${dispatch.via}`);
      assert.equal(dispatch.bank, `system:${route.site.asset}`, `ending ${id}: dispatch bank is the site bank`);
    }
  }
});
