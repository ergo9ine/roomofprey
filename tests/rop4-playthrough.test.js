/** RoP4 honest-playthrough lane: corpus rationale + drive-discipline locks.
 *
 *  No browser here (fast, pack-4 only): this file pins WHY ending 12 via
 *  scene 51 is the single shortest real route and locks the case module to
 *  real input only (taps + keys; no VM placement, no session drive verbs).
 *  The browser proof itself lives in tests/headless/rop4-playthrough.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(p, 'utf8');
const stripComments = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:])\/\/.*$/gm, '$1');

test('rop4 playthrough: ending 12 is DERIVED, unconditional, tap-verb, 3 steps at scene 51', () => {
  const doc = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-routes', 'derived.json')));
  const r = doc.endings['12'].route;
  assert.equal(doc.endings['12'].status, 'DERIVED');
  assert.equal(r.guardClass, 'unconditional');
  assert.deepEqual(r.satisfiedBy, []);
  assert.equal(r.arrival.verb, 'tap');
  assert.equal(r.steps.length, 3);
  assert.equal(r.site.bank, 'scene');
  assert.equal(r.site.scene, 51);
  assert.equal(r.site.funcChunk, 6);
});

test('rop4 playthrough: scene-51 F6 re-decodes to op26 immediately before op111[12]', async () => {
  const op = await import(pathToFileURL(path.join(ROOT, 'src', 'game', 'rop4', 'opcode.js')).href);
  const W = op.FUNCTION_WIDTHS_ROP4;
  const s = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json')));
  const sc = s.scenes.find((x) => x.id === 51);
  const chunk = sc.functions.chunks.find((c) => c.id === 6);
  const buf = Buffer.from(chunk.hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < buf.length) {
    const o = buf[i++];
    const args = [...buf.subarray(i, i + W[o])];
    i += W[o];
    ops.push({ op: o, args });
  }
  const idx111 = ops.findIndex((o) => o.op === 111);
  assert.ok(idx111 > 0, 'F6 carries op111');
  assert.deepEqual(ops[idx111].args, [12]);
  assert.equal(ops[idx111 - 1].op, 26, 'death shape: op26 immediately precedes op111[12]');
});

test('rop4 playthrough: boot scene 163 holds exactly one op80 (F25 tail -> 176) and zero op111', async () => {
  const op = await import(pathToFileURL(path.join(ROOT, 'src', 'game', 'rop4', 'opcode.js')).href);
  const W = op.FUNCTION_WIDTHS_ROP4;
  const s = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json')));
  const sc = s.scenes.find((x) => x.id === 163);
  assert.equal(sc.functions.count, 29);
  const exits = [];
  const endings = [];
  for (const c of sc.functions.chunks) {
    const buf = Buffer.from(c.hex, 'hex');
    let k = 0;
    let idx = 0;
    while (k < buf.length) {
      const off = k;
      const o = buf[k++];
      const args = [...buf.subarray(k, k + W[o])];
      k += W[o];
      if (o === 80) exits.push({ chunk: c.id, idx, off, args });
      if (o === 111) endings.push(`F${c.id}`);
      idx += 1;
    }
  }
  // B1, corrected: the boot room is NOT fully exit-free — one transition op
  // exists (chunk-final in F25). Whether any real tap dispatches a chunk
  // that runs F25 to completion is what the browser run decides.
  assert.deepEqual(exits, [{ chunk: 25, idx: 64, off: 190, args: [176, 0] }]);
  assert.deepEqual(endings, [], 'no ending op anywhere in the boot room');
});

test('rop4 playthrough: static graph has zero outgoing edges from scene 163', () => {
  const g = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json')));
  assert.equal(g.edges.filter((e) => e.from === 163).length, 0, 'boot room is a sink in the 416-edge placement graph');
  assert.ok(g.edges.length >= 400, 'graph fixture is the full corpus graph');
});

test('rop4 playthrough: route-park extension answers by real tap only (respondRoute stays product-side)', async () => {
  const modPath = path.join(ROOT, 'tests', 'headless', 'rop4-playthrough.mjs');
  const code = stripComments(read(modPath));
  assert.ok(/rop4Route/.test(code), 'walk reads the published route bar table (observation only)');
  assert.ok(/playthrough-route-bar/.test(code), 'walk taps the bar through the real mouse path');
  assert.ok(
    !new RegExp(`\\.respondRoute\\s*\\(`).test(code),
    'the walk never calls the harness verb .respondRoute() (real input only)',
  );
  assert.ok(/routeNull/.test(code), 'walk observes the one-shot null after the answer');
  assert.ok(!/endingEvidence/.test(code), 'extended walk still claims no endingEvidence');
});

test('rop4 playthrough: item-popup extension answers by real tap only (dismissItemPopup stays product-side)', async () => {
  const modPath = path.join(ROOT, 'tests', 'headless', 'rop4-playthrough.mjs');
  const code = stripComments(read(modPath));
  assert.ok(/rop4ItemPopup/.test(code), 'walk reads the published item-popup bar table (observation only)');
  assert.ok(/playthrough-item-popup-dismiss/.test(code), 'walk taps the dismiss bar through the real mouse path');
  assert.ok(/playthrough-item-popup-miss/.test(code), 'walk probes an off-bar miss and requires the park to hold (no auto-dismiss)');
  assert.ok(
    !new RegExp(`\\.dismissItemPopup\\s*\\(`).test(code),
    'the walk never calls the harness verb .dismissItemPopup() (real input only)',
  );
  assert.ok(
    /parked\|drop\):itemPopup|parked:itemPopup/.test(code),
    'walk records the honest miss-while-parked dispatch (the [p4-H3] press/drop lane publishes the off-bar no-op as drop:itemPopup)',
  );
  assert.ok(!/endingEvidence/.test(code), 'extended walk still claims no endingEvidence');
});

test('rop4 playthrough: QTE-door extension answers by real tap only (resolveQte stays product-side)', async () => {
  const modPath = path.join(ROOT, 'tests', 'headless', 'rop4-playthrough.mjs');
  const code = stripComments(read(modPath));
  assert.ok(/playthrough-qte-door-cond-7/.test(code), 'walk reaches for F44 through the cond-7 tap');
  assert.ok(/playthrough-qte-prompt-tap/.test(code), 'walk taps the prompt through the real mouse path');
  assert.ok(
    !new RegExp(`\\.resolveQte\\s*\\(`).test(code),
    'the walk never calls the harness verb .resolveQte() (real input only)',
  );
  assert.ok(/verdictBody\?\.win, true/.test(code), 'walk asserts the sampled qteVerdict is a WIN live');
  assert.ok(/verdictBody\?\.event, 27/.test(code), 'walk asserts the audited WIN-to-27 polarity live');
  assert.ok(/rop4Scene22/.test(code), 'walk describes the scene-22 arrival, not just the transition');
  assert.ok(!/endingEvidence/.test(code), 'extended walk still claims no endingEvidence');
});

test('rop4 playthrough: product QTE branch releases through the region/timeout resolveQte with the shared tail', async () => {
  const code = stripComments(read(path.join(ROOT, 'src', 'app.js')));
  assert.ok(/rop4Boot\.session\.wait === 'qte'/.test(code), 'product tap handler owns a qte-wait branch');
  // H4 `qte-tap-anywhere-always-wins-no-timeout`: the release now rides the
  // driver commit `(bool) => session.resolveQte(bool)` (an IN-REGION tap
  // latches true, an UNTAPPED window times out to false) — the old forced
  // `resolveQte(true)` on any tap was the bug this fix removes.
  // [rop4-parity-qte] The shipped QTE object (src/game/rop4/qte4.js on the event frame) decides: EventMgr::Process @0x8acd8 polls QTE::proc
  // @0xc5560, a finished prompt hands { win, event } to the host, which resolves the park with exactly that verdict.
  assert.ok(/session\.resolveQte\(v\.win\)/.test(code), 'the QTE object\'s own verdict releases the park (a player action or the object\'s timeout, never a forced bool)');
  assert.ok(/qteVerdict/.test(code), 'the branch samples the verdict transition synchronously');
});

test('rop4 playthrough: case module drives real input only (no session verbs, no placement)', async () => {
  const modPath = path.join(ROOT, 'tests', 'headless', 'rop4-playthrough.mjs');
  const mod = await import(pathToFileURL(modPath).href);
  assert.ok(Array.isArray(mod.cases), 'lane module exports a cases array');
  assert.equal(mod.cases.length, 1);
  assert.equal(mod.cases[0].id, 'rop4-playthrough-ending-12');
  assert.equal(typeof mod.cases[0].run, 'function');
  const code = stripComments(read(modPath));
  for (const verb of [
    'enterScene', 'dispatchEvent', 'runToIdle', 'respondSelect', 'respondRoute',
    'resolveQte', 'resolveGameOver', 'dismissEndingQuicksave', 'loadRun',
    'advanceDialogue', 'dismissPopup', 'dismissItemPopup',
  ]) {
    assert.ok(
      !new RegExp(`\\.${verb}\\s*\\(`).test(code),
      `case module must never call the harness verb .${verb}() (real input only)`,
    );
  }
  assert.ok(!/endingEvidence/.test(code), 'blocked-walk module claims no endingEvidence');
  assert.ok(/page\.mouse\.click/.test(code), 'gameplay drive goes through the real mouse path');
  assert.ok(/page\.keyboard\.press/.test(code), 'key events are probed as real input');
});
