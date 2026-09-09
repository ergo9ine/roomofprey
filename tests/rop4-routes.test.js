/** RoP4 route corpus locks — static derivation discipline (no browser, no VM).
 *
 * Guards the thing RoP2 paid for three times: a recorded fixture is not a
 * proof, an oracle that imports the VM proves the VM against itself, and a
 * test that swallows its own failure is invisible coverage. Every assertion
 * below re-derives from the scenario bytes or fails loudly.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveAll } from './fixtures/rop4-routes/derive.mjs';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes');
const read = (p) => fs.readFileSync(p, 'utf8');

/** Measured op111 site census (124 sites, locked by rop4-endings.test.js). */
const EXPECTED_COUNTS = {
  0: 1, 1: 3, 2: 1, 3: 2, 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 2,
  10: 1, 11: 1, 12: 1, 13: 1, 14: 1, 15: 1, 16: 1, 17: 1, 18: 1, 19: 20,
  20: 4, 21: 2, 22: 1, 23: 1, 24: 1, 25: 1, 26: 1, 27: 1, 28: 8, 29: 3,
  30: 1, 31: 1, 32: 1, 33: 3, 34: 1, 35: 1, 36: 1, 37: 1, 38: 1, 39: 45,
};

/** Endings with no honest route: every site stands in a dark scene. */
const EXPECTED_MARKERS = { 22: [161], 23: [88], 24: [88], 25: [88] };

test('rop4 routes: the chain imports no VM and constructs no session', () => {
  for (const file of ['derive.mjs', 'freeze.mjs']) {
    const src = read(path.join(FIX, file));
    for (const banned of ['vm-', 'vm.js', 'GameSession', 'state4', 'registry', 'new Session', 'createSession', 'scene4', 'boot.js', 'save4']) {
      assert.ok(!src.includes(banned), `${file} must never reference a VM/session (${banned})`);
    }
    assert.ok(!/import[^;]*\bsession\b/i.test(src), `${file} must never import a session`);
    // Session-verb *calls* (dot-form facades), not documentation mentions of
    // native addresses: derive.mjs cites e.g. CheckAndDoEvent @0x88eb8 in
    // evidence strings, which must not trip this lock.
    assert.ok(!/\.(loadMap|dispatchEvent|inspect|moveEdge|selectUseSlot|tick|advanceDialogue)\s*\(/.test(src), `${file} constructs no session verbs`);
    assert.ok(!/\b(newSession|cloneSession|new\s+Session)\s*\(/.test(src), `${file} constructs no session`);
  }
  const deriveSrc = read(path.join(FIX, 'derive.mjs'));
  for (const mod of ['opcode.js', 'scenario.js', 'cond.js', 'events4.js', 'mapfile4.js']) {
    assert.ok(deriveSrc.includes(mod), `derive.mjs must read the committed data module ${mod}`);
  }
});

test('rop4 routes: fresh derivation reproduces every frozen fixture byte-identically (40/40)', () => {
  const fresh = deriveAll();
  const tracked = JSON.parse(read(path.join(FIX, 'derived.json')));
  assert.deepEqual(fresh, tracked, 'derived.json no longer matches a fresh static derivation — node tests/fixtures/rop4-routes/freeze.mjs');
  let match = 0;
  for (let id = 0; id < 40; id += 1) {
    const res = fresh.endings[id];
    const got = JSON.parse(read(path.join(FIX, `ending-${id}.json`)));
    assert.equal(got.ending, id);
    assert.equal(got.status, res.status === 'DERIVED' ? 'VERIFIED-STATIC' : 'NOT-DERIVED', `ending ${id}: fixture status disagrees with derivation`);
    match += 1;
  }
  assert.equal(match, 40, 're-derivation tally');
});

test('rop4 routes: 36 derived, 4 loud markers on the dark scenes', () => {
  const doc = JSON.parse(read(path.join(FIX, 'derived.json')));
  assert.equal(doc.derived, 36);
  assert.equal(doc.total, 40);
  assert.deepEqual(
    Object.entries(doc.endings).filter(([, e]) => e.status !== 'DERIVED').map(([id]) => Number(id)).sort((a, b) => a - b),
    [22, 23, 24, 25],
  );
  for (const [id, scenes] of Object.entries(EXPECTED_MARKERS)) {
    const fix = JSON.parse(read(path.join(FIX, `ending-${id}.json`)));
    assert.equal(fix.status, 'NOT-DERIVED', `ending ${id} must be a loud marker, never a route`);
    assert.deepEqual(fix.scenes, scenes, `ending ${id} marker must name the dark scene(s)`);
    assert.ok(/dark in the original/.test(fix.fail), `ending ${id} marker must say why`);
    assert.ok(!Array.isArray(fix.steps) && !fix.site, `ending ${id} marker must carry no route material`);
  }
});

test('rop4 routes: every derived site re-founds bytes-in-chunk, census 124', () => {
  const scenario = loadRoP4Scenario(JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
  assert.equal(FUNCTION_WIDTHS_ROP4[111], 1);
  const doc = JSON.parse(read(path.join(FIX, 'derived.json')));
  let total = 0;
  for (let id = 0; id < 40; id += 1) {
    // Full per-ending site census straight from the bytes.
    let count = 0;
    const records = [...scenario.byScene.values()].map((r) => [r, 'scene'])
      .concat([...scenario.bySystem.values()].map((r) => [r, 'system']));
    for (const [record] of records) {
      for (const chunk of record.functions.chunks) {
        let ins;
        try { ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id }); } catch { continue; }
        for (const i of ins) if (i.opcode === 111 && i.operands[0] === id) count += 1;
      }
    }
    assert.equal(count, EXPECTED_COUNTS[id], `ending ${id} op111 site census`);
    total += count;
    // The frozen route's chosen site is one of them, byte-exact.
    const res = doc.endings[id];
    if (res.status !== 'DERIVED') continue;
    const s = res.route.site;
    const record = s.bank === 'scene' ? scenario.byScene.get(s.scene) : scenario.bySystem.get(s.asset);
    assert.ok(record, `ending ${id}: site bank present`);
    const chunk = record.functions.chunks.find((c) => c.id === s.funcChunk);
    assert.ok(chunk, `ending ${id}: F${s.funcChunk} present`);
    assert.equal(chunk.hex.slice(s.byteOffset * 2, s.byteOffset * 2 + 4), s.rawHex, `ending ${id}: raw bytes at the site`);
    const ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
    const hit = ins.find((i) => i.offset === s.byteOffset);
    assert.ok(hit && hit.opcode === 111 && hit.operands[0] === id, `ending ${id}: op111[${id}] decoded at the site`);
  }
  assert.equal(total, 124, 'corpus op111 site census');
});

test('rop4 routes: no route quietly ignores a guard', () => {
  const doc = JSON.parse(read(path.join(FIX, 'derived.json')));
  for (let id = 0; id < 40; id += 1) {
    const res = doc.endings[id];
    if (res.status !== 'DERIVED') continue;
    const { gate, guardClass, satisfiedBy, steps, arrival } = res.route;
    assert.ok(gate && Number.isInteger(gate.condChunk), `ending ${id}: route names its gate cond chunk`);
    assert.ok(['unconditional', 'satisfiable', 'save-dependent'].includes(guardClass), `ending ${id}: honest guard class`);
    const statePreds = (steps.find((s) => s.dispatch !== undefined)?.gate ?? [])
      .filter((p) => p.code !== 15 && p.code !== 18 && !(p.code === 3 && p.operands.every((o) => o === 255)));
    if (guardClass === 'unconditional') {
      assert.equal(statePreds.length, 0, `ending ${id}: unconditional route must have no state gate`);
      assert.deepEqual(satisfiedBy, [], `ending ${id}: unconditional route satisfies nothing`);
    } else {
      assert.ok(statePreds.length > 0, `ending ${id}: ${guardClass} route must name its gate`);
      assert.ok(satisfiedBy.length > 0, `ending ${id}: ${guardClass} route must say by what`);
      if (guardClass === 'save-dependent') {
        assert.ok(statePreds.some((p) => p.code === 8), `ending ${id}: save-dependent route must hinge on cond 8`);
      } else {
        assert.ok(!statePreds.some((p) => p.code === 8), `ending ${id}: cond-8 gate without the save-dependent class is the failure mode`);
      }
      assert.ok(!statePreds.some((p) => p.code === 15), `ending ${id}: hardFalse-guarded route can never fire`);
    }
    // Step shape: scene routes walk enter -> dispatch -> op111; system routes dispatch -> op111.
    const terms = steps.filter((s) => s.op === 111);
    assert.equal(terms.length, 1, `ending ${id}: exactly one terminal step`);
    assert.equal(terms[0].ending, id, `ending ${id}: terminal unlocks this ending`);
    assert.ok(['entry', 'tap', 'system-chain', 'system-entry'].includes(arrival.verb), `ending ${id}: named arrival verb`);
  }
});

test('rop4 routes: entry-hop audit — only ending 17 needs a scripted return', () => {
  const doc = JSON.parse(read(path.join(FIX, 'derived.json')));
  const approachIds = [];
  for (let id = 0; id < 40; id += 1) {
    const res = doc.endings[id];
    if (res.status !== 'DERIVED') continue;
    const { route } = res;
    const legs = route.steps.filter((s) => s.returnTo !== undefined || s.reenter !== undefined);
    if (route.site.bank !== 'scene') {
      assert.equal(legs.length, 0, `ending ${id}: system route must not carry approach legs`);
      continue;
    }
    if (legs.length > 0) approachIds.push(id);
  }
  // General rule (derive.mjs scriptedApproach: fresh-bank entry func ends
  // chunk-final op80 away AND a scripted hop-target -> site edge exists).
  // Only scene 79 qualifies: F0 ends op80(78) with 78 -> 79 inventoried.
  // Scenes 51/150 also hop away on entry (replay pins 12/30 ENTRY-NAVIGATED)
  // but via op38-placement chains, and neither hop target edges back
  // (41 -> 51, 151 -> 150 absent from graph.json) — no return is derivable,
  // so their bare enters stand and this list must stay exactly [17].
  assert.deepEqual(approachIds, [17], 'approach routes');
  const r17 = doc.endings[17].route;
  assert.equal(r17.steps[0].enter, 79);
  assert.equal(r17.steps[0].entryHop.target, 78);
  const ret = r17.steps.find((s) => s.returnTo !== undefined);
  assert.equal(ret.from, 78);
  assert.equal(ret.returnTo, 79);
  assert.equal(ret.returnRun, 10);
  assert.deepEqual(ret.gate, [{ code: 3, name: 'defaultSwTriple', operands: [221, 2, 255, 255, 255, 255] }]);
  const re = r17.steps.find((s) => s.reenter !== undefined);
  assert.equal(re.reenter, 79);
  assert.equal(re.runFunc, 1);
  assert.equal(re.chain35, r17.gate.condChunk);
});

test('rop4 routes: chosen sites stand in draining scenes, markers in dark ones', () => {
  const reach2 = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json')));
  const draining = new Set([...(reach2.endingAndDraining?.scenes ?? []), 23, 60, 154]);
  assert.equal(draining.size, 32, '32 ending scenes reach and drain');
  const doc = JSON.parse(read(path.join(FIX, 'derived.json')));
  for (let id = 0; id < 40; id += 1) {
    const res = doc.endings[id];
    if (res.status !== 'DERIVED') continue;
    const s = res.route.site;
    if (s.bank === 'scene') assert.ok(draining.has(s.scene), `ending ${id}: site scene ${s.scene} must reach and drain`);
  }
});
