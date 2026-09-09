/** The live boot paint draws the room's native particle layer (DrawObjects kind 5):
 *  the option byte, the persisted show bit (`objSwitch4` lane 0x10c0 at mapFile * 5 + index),
 *  one Process per native frame (33 ms at the fresh-profile 30 fps) and the SP_DrawSprite_Res raster of every paint
 *  callback. The particle model + raster are pinned byte-for-byte against the ARM code by
 *  tests/rop4-parity-resources.test.js (tools/rop-audit/rop4-particle-cpu.py).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4Boot } from '../src/game/rop4/boot.js';
import { setObjSwitch4 } from '../src/game/rop4/state4.js';
import { objectBit4 } from '../src/game/rop4/objstate4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const FRAME_MS = Math.trunc(1000 / 30);
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));

async function bootScene(sceneId) {
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  const frames = [];
  const ctx = {
    set strokeStyle(_v) {}, set fillStyle(_v) {}, set globalAlpha(_v) {},
    save() {}, restore() {}, strokeRect() {}, fillRect() {}, fillText() {},
    measureText: (ch) => ({ width: ch.codePointAt(0) > 0xff ? 10 : 7 }),
    putImageData(img) { frames.push(Uint8ClampedArray.from(img.data)); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const canvas = { width: 0, height: 0, getContext: () => null };
  await createRoP4Boot({ fetchJson, canvas });
  canvas.getContext = () => ctx;
  const boot = await createRoP4Boot({ fetchJson, canvas });
  await boot.drainOpening();
  boot.enterScene(sceneId);
  // the entry fade (map-delete latch) hides the room until the VM's camera script finishes
  const fx = boot.session.game.cameraFx4;
  fx.fadeDark = 0;
  fx.covered = 0;
  fx.state = 0;
  return {
    boot,
    async paint(args = {}) {
      const before = frames.length;
      const report = await boot.paintSceneFrame(args);
      assert.equal(frames.length, before + 1, 'one composite per paint');
      return { report, px: frames[frames.length - 1] };
    },
  };
}

const sameBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const callsOf = (r) => (r.particles ? r.particles.calls : []);

// The room's object layer (colAni / ncolAni sprites) steps once per DrawObjects call, so a whole
// frame is not comparable across paints: the particle layer is observed through the paint report
// (`particles`: native frames stepped, records that ran, the paint-callback list) and its pixels
// are pinned byte-for-byte against SP_DrawSprite_Res by tests/rop4-parity-resources.test.js.

test('rop4 particle boot: scene 1 (map 0, par id 1) paints particles only with the show bit and the option byte set', async () => {
  const realImageData = globalThis.ImageData;
  try {
    const { boot, paint } = await bootScene(1);
    const mapFile = 0;
    // the VM's opening/scene scripts may already have shown the particle (objSwitch4 bit): clear it
    setObjSwitch4(boot.session.game, 0x10c0, objectBit4(mapFile, 5, 0), 0);
    const hidden = await paint({ frameClockMs: 1000 });
    // roomAnimated() = particle layer OR a shown multi-frame colAni / ncolAni object (Objects::DrawObject @0xbbb34 advances an object's
    // frame counter on every draw), so a room can need the repaint pump with no particle at all: the particle layer is the DIFFERENCE
    // against this object-only baseline (show bit 0 here, and the option byte off below)
    const objectsOnly = boot.roomAnimated();
    assert.equal(callsOf(hidden.report).length, 0, 'show bit 0 -> no paint callback');
    setObjSwitch4(boot.session.game, 0x10c0, objectBit4(mapFile, 5, 0), 1);
    assert.equal(boot.roomAnimated(), true, 'a shown particle needs the repaint pump');
    // the particles ramp in (start delays + opacity): run native frames until the first one draws
    let shown = null;
    let t = 1000 + FRAME_MS;
    for (let k = 0; k < 120 && !shown; k += 1, t += FRAME_MS) {
      const f = await paint({ frameClockMs: t });
      if (callsOf(f.report).length > 0 && f.report.spritesPainted > hidden.report.spritesPainted) shown = f;
    }
    assert.ok(shown, 'particle parts were rastered within 120 native frames');
    assert.ok(!sameBytes(hidden.px, shown.px), 'the particle parts change the picture');
    assert.ok(callsOf(shown.report).every((c) => c.id === 1 && c.a255 >= 0 && c.a255 <= 255), 'every callback is par id 1');
    // option byte 5 = _cVar[0x17] (DrawObject @0xbbb98): off draws nothing
    const opts = boot.getOptions();
    opts[5] = 0;
    boot.setOptions(opts);
    assert.equal(boot.roomAnimated(), objectsOnly, 'option off -> the particle layer adds nothing to the repaint pump');
    const off = await paint({ frameClockMs: t + FRAME_MS });
    assert.equal(callsOf(off.report).length, 0, 'option off -> no paint callback');
    assert.equal(off.report.spritesPainted, hidden.report.spritesPainted, 'option off == the particle-free sprite count');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('rop4 particle boot: one Process per 33 ms native frame (a repaint inside the frame repeats the picture), reproducible', async () => {
  const realImageData = globalThis.ImageData;
  try {
    const run = async () => {
      const { boot, paint } = await bootScene(1);
      setObjSwitch4(boot.session.game, 0x10c0, objectBit4(0, 5, 0), 1);
      const out = [];
      const ts = [1000, 1000, 1010, 1000 + FRAME_MS, 1000 + 2 * FRAME_MS - 1, 1000 + 2 * FRAME_MS];
      for (let k = 0; k < 90; k += 1) ts.push(1000 + (3 + k) * FRAME_MS, 1000 + (3 + k) * FRAME_MS + 7);
      for (const t of ts) out.push((await paint({ frameClockMs: t })).report.particles);
      return out;
    };
    const a = await run();
    const b = await run();
    assert.deepEqual(a, b, 'run-to-run identical (steps, records, every paint callback)');
    // Native frames due: the first paint is frame 0, then one per 33 ms of the clock.
    assert.deepEqual(a.slice(0, 6).map((r) => r.steps), [1, 0, 0, 1, 0, 1], 'steps per paint at t = 1000, 1000, 1010, 1033, 1065, 1066');
    assert.deepEqual(a[1].calls, a[0].calls, 'same clock -> same callbacks');
    assert.deepEqual(a[2].calls, a[1].calls, '10 ms later is still the same native frame');
    assert.deepEqual(a[4].calls, a[3].calls, '32 ms later still the same frame');
    // within a frame a repaint repeats the callbacks; across frames the particles move
    let moved = 0;
    for (let k = 6; k + 1 < a.length; k += 2) {
      assert.equal(a[k].steps, 1, `paint ${k} is a new native frame`);
      assert.equal(a[k + 1].steps, 0, `7 ms repaint ${k + 1} is inside the frame`);
      assert.deepEqual(a[k + 1].calls, a[k].calls, `7 ms repaint ${k} repeats the frame`);
      if (k + 2 < a.length && JSON.stringify(a[k].calls) !== JSON.stringify(a[k + 2].calls)) moved += 1;
    }
    assert.ok(moved > 5, `${moved} frame-to-frame changes`);
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('rop4 particle boot: 20/50 fps re-time keeps native frame counts and particle state', async () => {
  const realImageData = globalThis.ImageData;
  try {
    const run = async (retime) => {
      const { boot, paint } = await bootScene(1);
      setObjSwitch4(boot.session.game, 0x10c0, objectBit4(0, 5, 0), 1);
      let time = 1000;
      const first = (await paint({ frameClockMs: time })).report.particles;
      const frames = [first];
      const advance = async (count, period) => {
        for (let k = 0; k < count; k += 1) {
          time += period;
          const frame = (await paint({ frameClockMs: time, framePeriodMs: period })).report.particles;
          assert.equal(frame.steps, 1, `${period} ms advances exactly one native frame`);
          frames.push(frame);
        }
      };
      await advance(29, FRAME_MS);
      for (const fps of [20, 50]) {
        const period = retime ? Math.trunc(1000 / fps) : FRAME_MS;
        if (retime) {
          // Changing the scheduler discards the old deadline; repainting cannot charge its gap as extra native frames.
          time += 400;
          const changed = (await paint({ frameClockMs: time, framePeriodMs: period })).report.particles;
          assert.equal(changed.steps, 0, `${fps} fps re-time does not add a native frame`);
          assert.deepEqual(changed.calls, frames.at(-1).calls, 're-time preserves the current particle picture');
          const inside = (await paint({ frameClockMs: time + period - 1, framePeriodMs: period })).report.particles;
          assert.equal(inside.steps, 0, 'one millisecond before the new deadline stays in the same frame');
          assert.deepEqual(inside.calls, changed.calls, 'the inside-frame repaint preserves particle state');
        }
        await advance(30, period);
      }
      return frames;
    };
    assert.deepEqual(await run(true), await run(false), '90 native frames produce identical particles at 33, 50, and 20 ms');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

// the entry camera script parks the VM on a timed wait that the paint-only harness never ticks: release it so a load frame can run
function settle(boot) {
  boot.session.wait = null;
  boot.session.funcQueue.length = 0;
}

test('rop4 particle boot: a reload of the scene already on screen rebuilds the particles (Particle::CreateFrom @0xc1768 + ResetTarget @0xc15f0)', async () => {
  const realImageData = globalThis.ImageData;
  try {
    const { boot, paint } = await bootScene(1);
    setObjSwitch4(boot.session.game, 0x10c0, objectBit4(0, 5, 0), 1);
    const frames = async (t0, n) => {
      const out = [];
      for (let k = 0; k < n; k += 1) out.push((await paint({ frameClockMs: t0 + FRAME_MS * k })).report.particles);
      return out;
    };
    const first = await frames(1000, 40);
    await frames(1000 + 40 * FRAME_MS, 40); // the particles run on, mid-animation
    settle(boot); // the entry script settles: the load frame needs an idle VM
    boot.enterScene(1); // the same scene again: Scene::LoadScene builds fresh Objects
    settle(boot);
    const fx = boot.session.game.cameraFx4;
    fx.fadeDark = 0; fx.covered = 0; fx.state = 0;
    setObjSwitch4(boot.session.game, 0x10c0, objectBit4(0, 5, 0), 1);
    const again = await frames(5000, 40);
    assert.deepEqual(again, first, 'the reloaded room restarts the particle phase from frame 0');
    // a checkpoint restored into the same scene is a load as well
    const cp = boot.checkpoint();
    await frames(7000, 40);
    boot.restoreCheckpoint(cp);
    fx.fadeDark = 0; fx.covered = 0; fx.state = 0;
    setObjSwitch4(boot.session.game, 0x10c0, objectBit4(0, 5, 0), 1);
    const restored = await frames(9000, 40);
    assert.deepEqual(restored, first, 'restoreCheckpoint into the shown scene restarts the particles');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});
