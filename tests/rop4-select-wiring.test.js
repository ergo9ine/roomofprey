/** Pack-4 select wiring: parametric origins + tap resolver that rejects.
 *
 *  Pins the NEW build (ROP4_SELECT_GEOMETRY + rop4SelectOrigin +
 *  resolveRoP4SelectSlot in src/render/rop4/dialogue.js, answered through
 *  the existing commitSelect4/releaseSelect4 verbs) against the committed
 *  decode (tests/rop4-selectrects.test.js + tests/rop4-graphics-metrics.test.js
 *  + tests/fixtures/rop4-select-wiring/select-wiring.json). No image is ever
 *  opened: addresses, immediates, ids and counts only.
 *  Run individually: `node --test tests/rop4-select-wiring.test.js`.
 *
 *  The load-bearing proof is the REJECTION half: the resolver returns -1
 *  for taps left of every origin, above the first band, below the last band
 *  and on band boundaries owned by the next slot — and THROWS (fail-closed,
 *  no verb) for missing W/H, unsupported ops and out-of-range slots. A gate
 *  nobody has seen reject anything is not known to be a gate.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_DIALOGUE_UNKNOWN,
  ROP4_SELECT_BARS,
  ROP4_SELECT_GEOMETRY,
  rop4SelectOrigin,
  resolveRoP4SelectSlot,
} from '../src/render/rop4/dialogue.js';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'fixtures', 'rop4-select-wiring', 'select-wiring.json'), 'utf8'));

/* ---------------- sentinel replaced by a parametric model ---------------- */
test('barRects sentinel is parametric, not a frozen rect', () => {
  assert.match(ROP4_DIALOGUE_UNKNOWN.barRects, /PARAMETRIC/, 'sentinel names the parametric model');
  assert.match(ROP4_DIALOGUE_UNKNOWN.barRects, /resolveRoP4SelectSlot/, 'sentinel points at the resolver');
  assert.doesNotMatch(ROP4_DIALOGUE_UNKNOWN.barRects, /not decoded/, 'old "immediates not decoded" claim is gone');
  const blob = JSON.stringify(ROP4_SELECT_GEOMETRY);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in the model');
  assert.ok(!/"y"\s*:\s*\d+/.test(blob), 'no absolute y pixel in the model');
  assert.ok(!/"w"\s*:/.test(blob) && !/"h"\s*:/.test(blob), 'no width/height in the model');
  assert.ok(Object.isFrozen(ROP4_SELECT_GEOMETRY) && Object.isFrozen(ROP4_SELECT_GEOMETRY.ops)
    && Object.isFrozen(ROP4_SELECT_GEOMETRY.xCentre106), 'model is frozen');
});

/* ---------------- immediates pinned against the fixture ---------------- */
test('geometry immediates match the committed decode', () => {
  assert.equal(ROP4_SELECT_GEOMETRY.pitch, FIX.immediates.pitch); // add r8,#0x1f @0x860ec
  assert.equal(ROP4_SELECT_GEOMETRY.xCentre104, FIX.immediates.xCentre104); // sub #0x3f @0x86098
  assert.deepEqual([...ROP4_SELECT_GEOMETRY.xCentre106], FIX.immediates.xCentre106); // @0x86154/@0x861d0/@0x861ac
  assert.equal(ROP4_SELECT_GEOMETRY.yBase106, FIX.immediates.yBase106); // add #0x3d @0x86118
  assert.equal(ROP4_SELECT_GEOMETRY.yBias104, FIX.immediates.yBias104); // -88 @0x85fe4/@0x85ff4
  assert.equal(ROP4_SELECT_GEOMETRY.yBiasOther, FIX.immediates.yBiasOther); // -57 @0x85fe8/@0x85ffc
  assert.deepEqual([...ROP4_SELECT_GEOMETRY.ops], [104, 105, 106, 107]);
  assert.equal(ROP4_SELECT_GEOMETRY.s6WidthSub, 40); // sub #0x28 @0xa7a60
});

/* ---------------- reduced origins at the port canvas ---------------- */
test('origins at 400x240 match the decoded formulas (evaluated vectors)', () => {
  const { W, H } = FIX.canvas;
  for (const [op, bars] of Object.entries(FIX.expected)) {
    for (const b of bars) {
      assert.deepEqual(
        { x: rop4SelectOrigin(Number(op), b.slot, W, H).x, y: rop4SelectOrigin(Number(op), b.slot, W, H).y },
        { x: b.x, y: b.y },
        `op${op} slot ${b.slot}`,
      );
    }
  }
  assert.deepEqual(
    { x: rop4SelectOrigin(104, 0, 400, 240).x, y: rop4SelectOrigin(104, 0, 400, 240).y },
    { x: 117, y: 152 }, 'handover spot: op104 slot 0',
  );
  assert.deepEqual(
    { x: rop4SelectOrigin(106, 2, 400, 240).x, y: rop4SelectOrigin(106, 2, 400, 240).y },
    { x: 123, y: 123 }, 'handover spot: op106 slot 2',
  );
});

test('every origin lands on the 400x240 canvas', () => {
  for (const op of ROP4_SELECT_GEOMETRY.ops) {
    for (let slot = 0; slot < ROP4_SELECT_BARS[op]; slot += 1) {
      const o = rop4SelectOrigin(op, slot, 400, 240);
      assert.ok(o.x >= 0 && o.x < 400 && o.y >= 0 && o.y < 240,
        `op${op} slot ${slot} origin (${o.x},${o.y}) on 400x240`);
      assert.ok(Object.isFrozen(o), 'origin is frozen');
    }
  }
});

test('origins are parametric in live W/H — never a baked coordinate', () => {
  // Same logical model at a different live size moves every origin.
  assert.equal(rop4SelectOrigin(104, 0, 320, 240).x, 77, 'cx=(320-40)>>1=140, 140-0x3f=77');
  assert.equal(rop4SelectOrigin(106, 0, 320, 240).x, 81, '140-0x3b=81');
  assert.equal(rop4SelectOrigin(104, 0, 400, 200).y, 112, 'H=200: 200-88=112');
  assert.equal(rop4SelectOrigin(105, 1, 400, 200).y, 174, 'H=200: 200-57+31=174');
});

/* ---------------- resolver HITS: origin, mid-band, right-unbounded ---------------- */
test('resolver hits the tapped band (op104, 400x240)', () => {
  // Bands: [152,183) [183,214) [214,245), x-gate 117.
  assert.equal(resolveRoP4SelectSlot(104, 117, 152, 400, 240), 0, 'origin hits');
  assert.equal(resolveRoP4SelectSlot(104, 200, 160, 400, 240), 0, 'mid-band, right of origin hits');
  assert.equal(resolveRoP4SelectSlot(104, 399, 182, 400, 240), 0, 'far right still hits (no width exists)');
  assert.equal(resolveRoP4SelectSlot(104, 150, 200, 400, 240), 1);
  assert.equal(resolveRoP4SelectSlot(104, 117, 239, 400, 240), 2, 'last band runs to canvas bottom');
  assert.equal(resolveRoP4SelectSlot(106, 121, 61, 400, 240), 0);
  assert.equal(resolveRoP4SelectSlot(106, 126, 100, 400, 240), 1);
  assert.equal(resolveRoP4SelectSlot(106, 123, 123, 400, 240), 2);
  assert.equal(resolveRoP4SelectSlot(107, 121, 70, 400, 240), 0);
  assert.equal(resolveRoP4SelectSlot(105, 117, 190, 400, 240), 0);
});

/* ---------------- resolver REJECTS: the gate proof ---------------- */
test('resolver rejects left-of-origin / above / below / boundary taps', () => {
  assert.equal(resolveRoP4SelectSlot(104, 116, 160, 400, 240), -1, 'one px left of origin rejects');
  assert.equal(resolveRoP4SelectSlot(104, 0, 160, 400, 240), -1, 'far left rejects');
  assert.equal(resolveRoP4SelectSlot(104, 200, 151, 400, 240), -1, 'one px above first band rejects');
  assert.equal(resolveRoP4SelectSlot(104, 200, 0, 400, 240), -1, 'far above rejects');
  assert.equal(resolveRoP4SelectSlot(106, 200, 60, 400, 240), -1, 'one px above op106 first band rejects');
  assert.equal(resolveRoP4SelectSlot(106, 200, 154, 400, 240), -1, 'below op106 last band ([123,154)) rejects');
  assert.equal(resolveRoP4SelectSlot(104, 150, 183, 400, 240), 1, 'shared boundary belongs to the next band');
  assert.equal(resolveRoP4SelectSlot(104, 150, 214, 400, 240), 2, 'shared boundary belongs to the next band');
  assert.equal(resolveRoP4SelectSlot(104, 200, 245, 400, 240), -1, 'past last band end rejects');
  assert.equal(resolveRoP4SelectSlot(104, NaN, 160, 400, 240), -1, 'non-finite tap rejects without throwing');
});

test('resolver fails closed on missing W/H (never bakes)', () => {
  for (const [W, H] of [[null, 240], [400, null], [0, 240], [400, 0], [NaN, 240], [-1, 240]]) {
    assert.throws(() => resolveRoP4SelectSlot(104, 150, 160, W, H), /no-live-size/, `W=${String(W)} H=${String(H)}`);
    assert.throws(() => rop4SelectOrigin(104, 0, W, H), /no-live-size/, `W=${String(W)} H=${String(H)}`);
  }
});

test('resolver fails closed on unsupported ops (exactly {104,105,106,107})', () => {
  for (const op of [0, 64, 87, 103, 108, 200]) {
    assert.throws(() => resolveRoP4SelectSlot(op, 150, 160, 400, 240), /unsupported op/, `op ${op}`);
    assert.throws(() => rop4SelectOrigin(op, 0, 400, 240), /unsupported op/, `op ${op}`);
  }
  // The old misread ("ops <= 106") would admit 103 here — it must not.
  assert.throws(() => resolveRoP4SelectSlot(103, 150, 160, 400, 240), /unsupported op/);
});

test('origins fail closed on out-of-range slots (SetCurSel @0xab6fc rejects)', () => {
  assert.throws(() => rop4SelectOrigin(104, 3, 400, 240), /out of range/);
  assert.throws(() => rop4SelectOrigin(105, 2, 400, 240), /out of range/);
  assert.throws(() => rop4SelectOrigin(106, 3, 400, 240), /out of range/);
  assert.throws(() => rop4SelectOrigin(107, 2, 400, 240), /out of range/);
  assert.throws(() => rop4SelectOrigin(104, -1, 400, 240), /out of range/);
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('wiring fixture records its refused unknowns and labels vectors as evaluated', () => {
  assert.ok(FIX.refused.length >= 4, 'refused list present');
  assert.match(FIX.note, /evaluated|live/i, 'vectors labeled as evaluated-at-live-inputs');
});
