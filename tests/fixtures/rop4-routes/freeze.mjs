/** Freeze the derived RoP4 static routes into ending-N.json (ANALYSIS ONLY).
 *
 * For every DERIVED ending this writes the frozen route record; for every
 * ending the derivator cannot derive it writes a NOT-DERIVED loud marker —
 * NEVER a route. A stale route fixture masquerading as proof (the RoP2
 * ending-9 incident) is impossible by construction: every fixture is
 * rewritten from the fresh derivation on each run, and the run then
 * re-derives and byte-compares the pin (N/N tally below). Any disagreement
 * fails loudly with a nonzero exit instead of resolving silently.
 *
 * Run: node tests/fixtures/rop4-routes/freeze.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveAll } from './derive.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));

function markerDoc(id, res) {
  return {
    ending: id,
    status: 'NOT-DERIVED',
    fail: String(res.fail ?? 'derivation failed (no reason recorded)'),
    scenes: res.scenes ?? undefined,
    note: 'NOT a route: no honest static route derives from the scenario bytes (see fail). This record says "we cannot derive the route", never "the game has no route". tests/rop4-routes.test.js FAILS LOUDLY if a future derivation derives this ending without updating the marker set.',
  };
}

function routeDoc(res) {
  const r = res.route;
  return {
    ending: r.ending,
    status: 'VERIFIED-STATIC',
    site: r.site,
    gate: r.gate,
    guardClass: r.guardClass,
    satisfiedBy: r.satisfiedBy,
    arrival: r.arrival,
    steps: r.steps,
    alternatives: r.alternatives,
    provenance: 'static derivation from scenario bytes only (derive.mjs); no VM, no session',
  };
}

const fresh = deriveAll();
fs.writeFileSync(path.join(HERE, 'derived.json'), `${JSON.stringify(fresh, null, 1)}\n`);

let frozen = 0;
let marked = 0;
const markedIds = [];
for (let id = 0; id < 40; id += 1) {
  const res = fresh.endings[id];
  if (res.status === 'DERIVED') {
    fs.writeFileSync(path.join(HERE, `ending-${id}.json`), `${JSON.stringify(routeDoc(res), null, 1)}\n`);
    frozen += 1;
  } else {
    fs.writeFileSync(path.join(HERE, `ending-${id}.json`), `${JSON.stringify(markerDoc(id, res), null, 1)}\n`);
    marked += 1;
    markedIds.push(id);
  }
}

// Re-derivation pin: a second fresh run must reproduce every frozen fixture
// byte-identically (this is what catches a decoder drifting underneath).
const again = deriveAll();
let match = 0;
let mismatch = 0;
for (let id = 0; id < 40; id += 1) {
  const res = again.endings[id];
  const want = res.status === 'DERIVED' ? routeDoc(res) : markerDoc(id, res);
  const got = JSON.parse(fs.readFileSync(path.join(HERE, `ending-${id}.json`), 'utf8'));
  if (JSON.stringify(got) === JSON.stringify(want)) {
    match += 1;
  } else {
    mismatch += 1;
    process.stdout.write(`ending ${id}: RE-DERIVATION MISMATCH — frozen fixture differs from a fresh derivation\n`);
  }
}

// Marker-shape audit: a NOT-DERIVED fixture must never carry steps/site.
let shapeViolations = 0;
for (let id = 0; id < 40; id += 1) {
  const doc = JSON.parse(fs.readFileSync(path.join(HERE, `ending-${id}.json`), 'utf8'));
  if (doc.status === 'NOT-DERIVED' && (Array.isArray(doc.steps) || doc.site)) {
    shapeViolations += 1;
    process.stdout.write(`ending ${id}: MARKER SHAPE VIOLATION — NOT-DERIVED fixture carries route material\n`);
  }
  if (doc.status === 'VERIFIED-STATIC' && (!Array.isArray(doc.steps) || !doc.site || !doc.gate)) {
    shapeViolations += 1;
    process.stdout.write(`ending ${id}: ROUTE SHAPE VIOLATION — VERIFIED-STATIC fixture missing steps/site/gate\n`);
  }
}

console.log(`froze ${frozen} route(s); marked ${marked} NOT-DERIVED [${markedIds.join(',')}]; re-derivation ${match}/40; mismatches ${mismatch}; shape violations ${shapeViolations}`);
if (mismatch > 0 || shapeViolations > 0) process.exitCode = 1;
