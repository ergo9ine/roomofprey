// Play-loop click/scroll invariants against REAL staged assets6 records:
//   1. Field 21 scrolled + unscrolled: the uid-0 field op always paints at
//      exactly (-cam.x, -cam.y) — checked with `===` per tick (assert.equal
//      is Object.is and would reject the +0/-0 pair at cam 0), before and
//      after fieldPan(256, 0) and after panning back to cam (0,0), under
//      both holdMotionParks modes. An empty-space tap while scrolled arms
//      the kind-1 Miss ring (fieldScreenTap — the play facade has NO
//      loop.tap / loop.jump / loop.startGoal; those names were checked
//      against boot-facade.js and do not exist), moves the camera zero
//      pixels, and round-trips screen<->field exactly at the scrolled cam.
//   2. Episode 0 opening (goal 0 -> block 1010, the rop6-play.test.js
//      startEpisode lane): every tick with a loaded field at zoom 100, no
//      field shake and no cover wipe asserts uid0 === (-cam.x, -cam.y) —
//      zero double-pan drift. In the shipped opening the camera never
//      leaves (0,0) before the first verdict seam (no op-80 field-move
//      event fires); the per-axis direction-reversal check still runs on
//      every tick, and is conditional only in its op-80-seen arm.
// Helpers (createRoP6Boot / fieldBytes / memStorage / SURFACE) mirror
// rop6-wave1-fixes.test.js exactly; sprites are parsed per field child
// (the native-p1/rop6-core-p2 pattern) because roP6FieldSceneOps silently
// skips sprite children whose set is not resident in opts.sprites.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6SlmResolver, parseRoP6Field, roP6FieldSetTouchEffect, roP6FieldTouchScreenPos } from '../../../src/packs/rop6/render/field.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const SURFACE = { width: 1280, height: 768 };
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SLM = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'))));
function fieldBytes(m) {
  const f = SLM.fileOf(m);
  if (f.refusal) throw new Error(`map ${m}: ${f.refusal}`);
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...f.path.split('/'))));
}
function memStorage() {
  const store = new Map();
  return { setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}
function spritesForMap(map, sprites) {
  const rec = parseRoP6Field(fieldBytes(map), map);
  for (const c of rec.children) {
    if (c.type === 3 && Number.isInteger(c.setNo) && !sprites.has(c.setNo)) {
      sprites.set(c.setNo, parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', `1_${c.setNo}.bin`))), c.setNo));
    }
  }
  return rec;
}

// One real boot shared read-only across the file's loops (each test builds
// its own loop/storage/sprites, like rop6-play.test.js reuses one boot).
const BOOT = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
function makeLoop({ sprites, holdMotionParks, ...opts }) {
  return createRoP6PlayLoop({
    boot: BOOT, tables: BOOT.tables, surface: SURFACE, storage: memStorage(),
    sprites, artReady: () => true, holdMotionParks, ...opts,
  });
}
const camOf = (loop) => ({ ...loop.fieldView().cam });
function assertCamInBounds(loop) {
  const fv = loop.fieldView();
  const maxX = fv.real.w - fv.viewW;
  const maxY = fv.real.h - fv.viewH;
  assert.ok(fv.cam.x >= 0 && fv.cam.x <= maxX, `cam.x ${fv.cam.x} within [0, ${maxX}]`);
  assert.ok(fv.cam.y >= 0 && fv.cam.y <= maxY, `cam.y ${fv.cam.y} within [0, ${maxY}]`);
}
// The uid-0 invariant on one sceneView() paint. Returns that paint so the
// caller can also pin ringOp etc. from the SAME paint (sceneView steps the
// touch ring, so a second call would be a different frame).
function assertUid0AtMinusCam(loop, label) {
  const cam = camOf(loop);
  const sv = loop.sceneView();
  const op0 = sv.fieldOps[0];
  const uid0 = sv.fieldOps.find((o) => o.uid === 0);
  assert.ok(uid0, `${label}: uid 0 paints (fieldOps ${JSON.stringify(sv.fieldOps.map((o) => o.uid))})`);
  assert.equal(op0.uid, 0, `${label}: fieldOps[0] is uid 0 on field 21`);
  assert.ok(op0.x === -cam.x && op0.y === -cam.y, `${label}: fieldOps[0] at (-cam.x,-cam.y)=(${op0.x},${op0.y}) cam=(${cam.x},${cam.y})`);
  assert.ok(uid0.x === -cam.x && uid0.y === -cam.y, `${label}: uid0 at (-cam.x,-cam.y)=(${uid0.x},${uid0.y}) cam=(${cam.x},${cam.y})`);
  assert.equal(uid0.zoom, 100, `${label}: uid0 zoom 100`);
  assert.equal(sv.shake.on, false, `${label}: no shake on this paint`);
  return sv;
}

// ---------------------------------------------------------------------------
// 1. Field 21, scrolled and unscrolled, under both motion-park modes.
//    Real sign convention (boot-field.js rop6LoopFieldPan): fieldPan(dx,dy)
//    focuses cam centre + (dx,dy), i.e. cam += (dx,dy) clamped to
//    [0, real-view] per axis — fieldPan(256,0) lands cam.x exactly on 256
//    (field 21 real is 1536x768, view 1280x768: max cam is (256,0)).
// ---------------------------------------------------------------------------
for (const holdMotionParks of [true, false]) {
  test(`field 21 click/scroll invariants (holdMotionParks:${holdMotionParks})`, () => {
    const sprites = new Map();
    spritesForMap(21, sprites);
    const loop = makeLoop({ sprites, holdMotionParks });
    // Only real facade methods are used (verified in boot-facade.js):
    for (const m of ['loadFieldBytes', 'fieldView', 'sceneView', 'fieldPan', 'fieldScreenTap', 'tick']) {
      assert.equal(typeof loop[m], 'function', `loop.${m} is a real method`);
    }

    const lf = loop.loadFieldBytes(fieldBytes(21), 21);
    assert.ok(!lf.refusal && lf.loaded === true && lf.fieldNo === 21, `field 21 loads (${JSON.stringify(lf)})`);
    const fv0 = loop.fieldView();
    assert.deepEqual({ w: fv0.header.w, h: fv0.header.h }, { w: 1536, h: 768 }, 'field 21 header is the staged 1536x768');
    assert.deepEqual(camOf(loop), { x: 0, y: 0 }, 'initial cam is (0,0)');
    assert.equal(fv0.zoom, 100);
    const svInit = assertUid0AtMinusCam(loop, 'initial');
    assert.ok(svInit.fieldOps[0].x === 0 && svInit.fieldOps[0].y === 0, 'initial fieldOps[0] at (0,0)');

    // Scrolled: pan +256 in x, then every tick must keep ops at -cam.
    assert.deepEqual(loop.fieldPan(256, 0), { cam: { x: 256, y: 0 } }, 'fieldPan(256,0) moves cam.x toward 256');
    assert.deepEqual(camOf(loop), { x: 256, y: 0 });
    assertCamInBounds(loop);
    for (let i = 0; i < 8; i += 1) {
      loop.tick();
      assert.deepEqual(camOf(loop), { x: 256, y: 0 }, `scrolled tick ${i}: idle tick does not drift the cam`);
      assertCamInBounds(loop);
      assertUid0AtMinusCam(loop, `scrolled tick ${i}`);
    }

    // Empty-space tap while scrolled. Screen (944,700) at cam (256,0) is the
    // field point (1200,700) that misses at cam 0 — same world point, so the
    // miss is proven, not sampled. fieldScreenTap arms the kind-1 Miss ring
    // and fires nothing; the camera must not move a pixel.
    const tap = loop.fieldScreenTap(944, 700);
    assert.equal(tap.fired, null, 'empty tap fires nothing');
    assert.equal(tap.objectId, null, 'empty tap resolves no object');
    assert.equal(tap.refusal, 'rop6-field-tap-miss', `empty tap misses by name (got ${tap.refusal})`);
    assert.equal(tap.ring.kind, 1, 'empty tap arms the kind-1 Miss ring');
    assert.deepEqual(camOf(loop), { x: 256, y: 0 }, 'empty tap: zero camera movement');
    const fvScrolled = loop.fieldView();
    assert.deepEqual(
      { kind: fvScrolled.touchEffect.kind, px: fvScrolled.touchEffect.px, py: fvScrolled.touchEffect.py },
      { kind: 1, px: 1200, py: 700 },
      'scrolled tap stores the FIELD point (screen + cam)',
    );
    assert.deepEqual(roP6FieldTouchScreenPos(fvScrolled), { x: 944, y: 700 }, 'scrolled touch-effect round-trips screen->field->screen exactly');
    const svTap = assertUid0AtMinusCam(loop, 'after scrolled empty tap');
    assert.deepEqual(
      { x: svTap.ringOp.x, y: svTap.ringOp.y, motion: svTap.ringOp.motion },
      { x: 944, y: 700, motion: 1 },
      'the painted ring sits at the tapped screen point (screen-anchored, not cam-shifted)',
    );

    // Direct field.js round-trip at the scrolled cam (the same pair the tap
    // lane uses internally): screen (123,45) <-> field (379,45) at cam 256.
    const eff = roP6FieldSetTouchEffect(loop.fieldView(), 123, 45, 1);
    assert.deepEqual({ kind: eff.kind, px: eff.px, py: eff.py }, { kind: 1, px: 379, py: 45 }, 'SetTouchEffect stores field coords at cam 256');
    assert.deepEqual(roP6FieldTouchScreenPos(loop.fieldView()), { x: 123, y: 45 }, 'TouchScreenPos round-trips at cam 256');
    assert.deepEqual(camOf(loop), { x: 256, y: 0 }, 'arming the touch effect does not move the cam');

    // Pan back to exactly (0,0): the stored field point now screens at
    // itself, and every unscrolled tick paints uid0 at -cam === (0,0).
    assert.deepEqual(loop.fieldPan(-256, 0), { cam: { x: 0, y: 0 } }, 'fieldPan(-256,0) returns cam to (0,0)');
    assert.deepEqual(roP6FieldTouchScreenPos(loop.fieldView()), { x: 379, y: 45 }, 'stored field point screens at (379,45) once cam is (0,0)');
    for (let i = 0; i < 8; i += 1) {
      loop.tick();
      assert.deepEqual(camOf(loop), { x: 0, y: 0 }, `unscrolled tick ${i}: cam stays (0,0)`);
      assertCamInBounds(loop);
      assertUid0AtMinusCam(loop, `unscrolled tick ${i}`);
    }

    // Bounds clamp at both ends (deterministic staged geometry: max (256,0)).
    assert.deepEqual(loop.fieldPan(99999, 99999), { cam: { x: 256, y: 0 } }, 'pan clamps to the field window');
    loop.tick();
    assertCamInBounds(loop);
    assertUid0AtMinusCam(loop, 'clamped-high tick');
    assert.deepEqual(loop.fieldPan(-99999, -99999), { cam: { x: 0, y: 0 } }, 'pan clamps back to (0,0)');
    loop.tick();
    assertCamInBounds(loop);
    assertUid0AtMinusCam(loop, 'clamped-low tick');
  });
}

// ---------------------------------------------------------------------------
// 2. Episode 0 opening, temporal invariant. Start lane is rop6-play.test.js
//    verbatim: epiGoalRow(0).firstScript === 1010, startEpisode({epiNum:0,
//    goalIdx:0}) arms it, preload map 0 / load map 1, mapFirstScript() fires
//    1010 raw. The driver answers tap waits with the real player verbs
//    (text -> advanceText, choice -> answerChoice(0), mono -> resolveMono,
//    itempop/printpopup -> closePopup/resolvePrintPopup); delay is
//    clock-driven and a goal wait would be released by the tick itself
//    because goalBannerActive: () => false retires the banner gate
//    (boot-tick.js rop6ReleaseRetiredGoalPark) — no invented verb is used.
//    Bounded at 200 ticks; the shipped opening reaches the first verdict
//    seam (block 2000's op141 QTE) at frame 178 (hold) / 154 (instant).
// ---------------------------------------------------------------------------
function runEpisode0Opening(holdMotionParks) {
  const sprites = new Map();
  spritesForMap(0, sprites);
  spritesForMap(1, sprites);
  const loop = makeLoop({ sprites, holdMotionParks, goalBannerActive: () => false });

  assert.equal(loop.epiGoalRow(0).firstScript, 1010, 'goal 0 arms block 1010 (SET_16 row 0)');
  const se = loop.startEpisode({ epiNum: 0, goalIdx: 0 });
  assert.ok(!se.refusal, `startEpisode goal 0 accepted (${JSON.stringify(se.refusal)})`);
  assert.equal(se.epiNum, 0);
  assert.equal(se.goal.firstScript, 1010);
  assert.equal(loop.preloadFieldBytes(fieldBytes(0), 0).resident, true, 'map 0 resident (the ShowField arm lane)');
  assert.equal(loop.loadFieldBytes(fieldBytes(1), 1).loaded, true, 'map 1 loaded (block 1010 ChangeMap(1,-1) target)');
  const mf = loop.mapFirstScript();
  assert.equal(mf.fired, 1010, 'mapFirstScript fires the armed 1010 raw');

  let eligible = 0;
  let zoomSkipped = 0;
  let shakeSkipped = 0;
  let coverSkipped = 0;
  let loadedTicks = 0;
  let sawOp80 = false;
  let camMoved = false;
  let prevCam = null;
  let prevField = null;
  let signX = 0;
  let signY = 0;
  const waitsSeen = new Set();
  let r = null;
  let ticks = 0;
  for (let i = 0; i < 200; i += 1) {
    ticks += 1;
    r = loop.tick();
    const hf = loop.holdField();
    if (hf && Number.isInteger(hf.map)) {
      assert.equal(loop.preloadFieldBytes(fieldBytes(hf.map), hf.map).resident, true, `held map ${hf.map} becomes resident`);
      spritesForMap(hf.map, sprites);
    }
    for (const e of loop.events()) if (e.op === 80) sawOp80 = true;

    const fv = loop.fieldView();
    const fs = loop.fieldState();
    if (fv && fs.loaded) {
      loadedTicks += 1;
      const sv = loop.sceneView();
      const cover = loop.coverView();
      const coverActive = Array.isArray(cover?.ops) && cover.ops.length > 0;
      const shakeOn = sv.shake?.on === true;
      if (fv.zoom !== 100) zoomSkipped += 1;
      else if (shakeOn) shakeSkipped += 1;
      else if (coverActive) coverSkipped += 1;
      else {
        eligible += 1;
        const uid0 = sv.fieldOps.find((o) => o.uid === 0);
        assert.ok(uid0, `tick ${i} (frame ${loop.frame}, field ${fs.fieldNo}): uid 0 paints`);
        assert.ok(
          uid0.x === -fv.cam.x && uid0.y === -fv.cam.y,
          `tick ${i} (frame ${loop.frame}, field ${fs.fieldNo}): uid0 (${uid0.x},${uid0.y}) === -cam (${-fv.cam.x},${-fv.cam.y}) — zero double-pan drift`,
        );
        assert.equal(uid0.zoom, 100, `tick ${i}: uid0 zoom 100`);
      }
      // Camera-direction invariant across consecutive ticks of the same
      // field (the op-80 field-move lane): per axis, the sign of a nonzero
      // cam delta never flips — motion never reverses unexpectedly.
      if (prevField === fs.fieldNo && prevCam) {
        const dx = fv.cam.x - prevCam.x;
        const dy = fv.cam.y - prevCam.y;
        if (dx !== 0 || dy !== 0) camMoved = true;
        if (dx !== 0) {
          const s = Math.sign(dx);
          assert.ok(signX === 0 || s === signX, `tick ${i}: cam.x direction reverses (${prevCam.x} -> ${fv.cam.x})`);
          signX = s;
        }
        if (dy !== 0) {
          const s = Math.sign(dy);
          assert.ok(signY === 0 || s === signY, `tick ${i}: cam.y direction reverses (${prevCam.y} -> ${fv.cam.y})`);
          signY = s;
        }
      }
      prevCam = { ...fv.cam };
      prevField = fs.fieldNo;
    }

    const waits = r.waits || [];
    for (const w of waits) waitsSeen.add(w);
    if (waits.includes('text')) loop.advanceText();
    else if (waits.includes('choice')) loop.answerChoice(0);
    else if (waits.includes('itempop')) loop.closePopup();
    else if (waits.includes('printpopup')) loop.resolvePrintPopup();
    else if (waits.includes('mono')) loop.resolveMono();
    // delay: clock-driven inside tick. goal: released by the tick behind
    // goalBannerActive: () => false (above). network/fadestate: motion/net
    // parks the tick itself pumps and releases. None needs (or has) a verb.
    if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
  }

  assert.ok(ticks <= 200, `opening bounded at 200 ticks (ran ${ticks})`);
  assert.equal(r.status, 'seam', 'the opening reaches its first verdict park inside the bound');
  assert.equal(r.refusal.name, 'seam:wait:qte', 'the park is block 2000 op141 Play_Tab, by name');
  assert.equal(loadedTicks, eligible + zoomSkipped + shakeSkipped + coverSkipped, 'every loaded tick is accounted exactly once');
  assert.ok(eligible >= 100, `uid0 invariant actually exercised on ${eligible} eligible ticks (loaded ${loadedTicks}, ticks ${ticks})`);
  assert.ok(waitsSeen.has('delay') && waitsSeen.has('mono') && waitsSeen.has('text'), `opening waits exercised: ${[...waitsSeen].join(',')}`);
  assert.deepEqual(loop.crossState().path, ['map-first-slot:1010', 'map-first:2000'], '1010 -> ShowField(map 1) -> hub 2000 really ran');
  assert.deepEqual(camOf(loop), { x: 0, y: 0 }, 'cam never leaves (0,0) before the seam in the shipped opening');
  if (sawOp80) assert.ok(camMoved, 'op 80 fired during the opening but the cam never moved');
}

for (const holdMotionParks of [true, false]) {
  test(`episode 0 opening uid0 temporal invariant (holdMotionParks:${holdMotionParks})`, () => {
    runEpisode0Opening(holdMotionParks);
  });
}
