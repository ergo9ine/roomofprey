/** S04-05 — a held dialogue frame advances ParticleOnIdle by the presented
 *  wall milliseconds.
 *
 *  Native: ParticleOnIdle @0x85a78 calls MC_knlCurrentTime @0x85f40 and
 *  subtracts the set's stored 64-bit stamp (ldrd @0x85f50, subs/sbc
 *  @0x85f54-@0x85f58, strd @0x85f5c). The GameFrame element's period is
 *  MyTimer_setFrameRate @0x7e8bc: 1000/fps (@0x7e8d4-@0x7e8e4), fps from
 *  _iOptionSpeed_Set1 @0xa80f8 = [7,10,13,16,19]; OptMainMenu_setFirst
 *  @0x53db4 selects index 4 -> 19 fps -> 52 ms (slowest 142 ms).
 *  A dialogue frame is a normal EventMgr_Render frame: Map_drawMap(0)
 *  @0x4c294 still runs the kind-5 par pass @0x758b0 -> Objects_drawObject
 *  @0x83e8c -> ParticleOnIdle, with no 50 ms substitution.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT, STAGED, SKIP_NATIVE, word, bootPack3, scene1TitleDone, inspectHotspot10, partAge } from './helpers/rop3-s04-boot.js';
import { ROP3_OPTION_SPEED } from '../src/render/rop3/optmenu.js';

test('S04-05 native words: particle wall clock + MyTimer period', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x85f40), 0xeb003667, 'ParticleOnIdle @0x85f40 bl MC_knlCurrentTime');
  assert.equal(word(0x85f50), 0xe1c423d8, 'ParticleOnIdle @0x85f50 ldrd r2,r3,[r4,#0x38] (stored stamp)');
  assert.equal(word(0x85f5c), 0xe1cda2f0, 'ParticleOnIdle @0x85f5c strd sl,fp,[sp,#0x20] (elapsed)');
  assert.equal(word(0x7e8e0), 0xeb0078f8, 'MyTimer_setFrameRate @0x7e8e0 bl the 64-bit divide');
  assert.equal(word(0x7e8e4), 0xe1c400f8, 'MyTimer_setFrameRate @0x7e8e4 strd r0,r1,[r4,#8] (1000/fps)');
  assert.equal(word(0x758b0), 0xeb003881, 'Map_drawMap @0x758b0 bl Objects_drawObject (kind-5 par pass)');
  assert.equal(word(0x83e8c), 0xeb0006f9, 'Objects_drawObject @0x83e8c bl ParticleOnIdle');
  assert.deepEqual([...ROP3_OPTION_SPEED], [7, 10, 13, 16, 19], '_iOptionSpeed_Set1 @0xa80f8');
  assert.equal(Math.trunc(1000 / ROP3_OPTION_SPEED[4]), 52, 'default selector 4 @0x53db4 -> 19 fps -> 52 ms');
});

test('S04-05 held dialogue advances ParticleOnIdle by the presented wall ms, not a fixed 50', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  // the first animated paint after the dispatch is not a held walk (the
  // dispatch frame ran its own tick); the next paints are held frames.
  await boot.renderRoom({ animate: true, elapsedMs: 52 });
  const c0 = S._particleClockMs;
  const age0 = partAge(S);
  await boot.renderRoom({ animate: true, elapsedMs: 52 });
  assert.equal(S._particleClockMs - c0, 52, 'MC_knlCurrentTime delta at the default 19 fps');
  // ParticleOnIdle internal_Update @0x85e80: age += dt. The integer PIXEL can
  // stay put for one 52 ms frame (the interpolation is < 1 px at this age),
  // so the age counter is the direct observable of the wall-clock rule.
  assert.ok(partAge(S) > age0, 'the ambient PAR_PO_00 particle stepped on the held frame');
  const age1 = partAge(S); // the held frame above also caught up the one stale
                           // slice (the dispatch frame's ParticleOnIdle ran on the
                           // clock start), so only this next delta is one slice.
  await boot.renderRoom({ animate: true, elapsedMs: 142 });
  assert.equal(S._particleClockMs - c0, 52 + 142, 'the slowest option (7 fps, 142 ms) is not clamped to 50');
  assert.equal(partAge(S) - age1, 142, 'ParticleOnIdle consumed the whole 142 ms slice');
});

test('S04-05 host counted box and held box feed the slice wall ms into the VM frame', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const start = app.indexOf("} else if (Number.isInteger(snap.dialogue?.dwell)) {");
  assert.ok(start > 0, 'the counted dialogue arm exists');
  const arm = app.slice(start, app.indexOf('} else {', start));
  assert.match(arm, /rop3\.session\.tick\(sliceWallMs\)/, 'EventMgr_Render counts the real frame (MC_knlCurrentTime)');
  assert.doesNotMatch(arm, /rop3\.session\.tick\(50\)/, 'no 50 ms frame-length substitute');
  const heldAt = app.indexOf("if (text) {\n              // [p3-G3] Paint the CURRENT held page");
  assert.ok(heldAt > 0, 'the held dialogue arm exists');
  assert.match(app.slice(heldAt, heldAt + 2200), /elapsedMs: sliceWallMs/, 'the held EventMgr_Render frame passes the wall ms');
});

test('S04-UNREL _tickRoP3Core feeds the host pump slice to game timers, not the particle wall-clock seam', async () => {
  // Native: GameFrame_TimerPause @0x500dc (0x5011c-0x50138) accumulates the host
  // frame timing for game timers independently of particle simulation. ParticleOnIdle
  // @0x85f40 reads MC_knlCurrentTime for particle animation only.
  const { boot } = await bootPack3();
  const session = boot.session;
  session.game.timer2.limitMs = 60000;
  session.game.timer2.paused = false;

  let wallClock = 1000.0;
  session.setParticleWallClock(() => wallClock);
  session.tick(0); // anchor

  // The particle clock delta differs from deltaMs (e.g. wallClock advanced only 10 ms, but pump slice was 50 ms)
  wallClock = 1010.0;
  session.tick(50);
  assert.equal(session.game.timer2.elapsedMs, 50, 'timer2 banks the host pump slice (50 ms), not the particle clock delta (10 ms)');
  assert.equal(session._particleClockMs, 10, 'MC_knlCurrentTime (_particleClockMs) tracks the particle wall clock (10 ms)');
});

test('S04-05 a wired fractional-ms clock carries sub-millisecond remainders; timer2.elapsedMs and particleClockMs track wall time', async () => {
  // Native: ParticleOnIdle @0x85a78 reads MC_knlCurrentTime @0x85f40 and subtracts
  // the set's stored stamp (ldrd @0x85f50 / strd @0x85f5c); GameFrame_TimerPause
  // @0x500dc (0x5011c-0x50138) accumulates integer milliseconds. Sub-millisecond
  // fractions are carried so no clock drift occurs under fractional performance.now.
  const { boot } = await bootPack3();
  const session = boot.session;
  session.game.timer2.limitMs = 60000;
  session.game.timer2.paused = false;

  let wallClock = 1000.0;
  session.setParticleWallClock(() => wallClock);
  session.tick(0); // anchor
  const c0 = session._particleClockMs;

  // Simulate 60 frames of 16.666... ms (1000 ms total wall time) with the host pump's fraction carry
  let frac = 0;
  let lastPump = wallClock;
  for (let i = 0; i < 60; i++) {
    wallClock += 1000 / 60;
    const pending = (wallClock - lastPump) + frac;
    const sliceMs = Math.floor(pending);
    frac = pending - sliceMs;
    lastPump = wallClock;
    session.tick(sliceMs);
  }

  assert.equal(session.game.timer2.elapsedMs, 1000, 'chapter timer2.elapsedMs tracks the 1000 ms wall time without drift');
  assert.equal(session._particleClockMs - c0, 1000, 'MC_knlCurrentTime (_particleClockMs) tracks the 1000 ms wall time without drift');
});
