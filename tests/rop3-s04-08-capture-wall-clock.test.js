/** S04-08 (round 2) — the GameMenu capture draw is anchored to the ACTUAL
 *  particle clock, not to a whole frame period.
 *
 *  Native: GameMenu_OnMsgOpen @0x59108 draws the room with Map_drawMap(0)
 *  @0x5915c/@0x59160 and then blurs it (@0x59174). That draw's kind-5 par walk
 *  (@0x758b0 -> Objects_drawObject @0x83e8c -> ParticleOnIdle @0x85a78)
 *  samples MC_knlCurrentTime @0x85f40 and subtracts the set's stored stamp
 *  (@0x85f50-@0x85f5c): the step is the real time since the previous draw —
 *  0 when no time passed, the pump's unconsumed interval otherwise. The next
 *  real frame measures from that sample, so the capture's time is never
 *  charged twice.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT, STAGED, SKIP_NATIVE, word, bootPack3, scene1TitleDone, inspectHotspot10 } from './helpers/rop3-s04-boot.js';

const app = () => fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

test('S04-08 native words: the capture draw samples MC_knlCurrentTime at every capture', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x59160), 0xeb007023, 'GameMenu_OnMsgOpen @0x59160 bl Map_drawMap(0)');
  assert.equal(word(0x59174), 0xebff8ce7, 'GameMenu_OnMsgOpen @0x59174 bl DM_BoxBlurLCD(...,2)');
  assert.equal(word(0x85f40), 0xeb003667, 'ParticleOnIdle @0x85f40 bl MC_knlCurrentTime');
  assert.equal(word(0x85f5c), 0xe1cda2f0, 'ParticleOnIdle @0x85f5c strd the elapsed sample (the next draw measures from it)');
  assert.equal(word(0x7e8e4), 0xe1c400f8, 'MyTimer_setFrameRate @0x7e8e4 stores the 1000/fps period (not the particle clock)');
});

test('S04-08 a same-clock capture open charges 0; a between-pump capture charges the real 17 ms and is not charged again', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  let now = 1000;
  S.setParticleWallClock(() => now); // the seam the pack-3 host wires (startRoP3)
  S.tick(52); // a real frame anchors the sample at 1000
  const c0 = S._particleClockMs;

  // (1) The ordinary state right after a pump slice: no wall time pending.
  // The capture is a real draw but no time passed since the last draw.
  await boot.captureGameMenuSnapshot(); // production capture with no interval
  assert.equal(S._particleClockMs - c0, 0, 'ParticleOnIdle @0x85f40 reads the actual clock: +0 at the same instant (base: +50/52 invented)');

  // (2) A capture between pumps: 17 real ms since the last draw.
  now = 1017;
  await boot.captureGameMenuSnapshot({ elapsedMs: 17 });
  assert.equal(S._particleClockMs - c0, 17, 'the between-pump capture charges its actual 17 ms');

  // (3) The next real frame at 1034 must charge only its own 17 ms, measured
  // from the capture's stamp (base: the pending interval is charged again).
  now = 1034;
  S.tick(52);
  assert.equal(S._particleClockMs - c0, 34, 'the capture interval is not charged a second time');
});

test('S04-08 a full-period elapsedMs cannot override the actual particle clock', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  let now = 2000;
  S.setParticleWallClock(() => now);
  S.tick(52); // anchor 2000
  const c0 = S._particleClockMs;
  now = 2003;
  await boot.captureGameMenuSnapshot({ elapsedMs: 52 }); // the old fallback value
  assert.equal(S._particleClockMs - c0, 3, 'MC_knlCurrentTime decides (3 ms), not the substituted frame period');
});

test('S04-08 host wiring: the opener passes the real pending interval (0 when none) and startRoP3 wires the wall clock', () => {
  const source = app();
  const at = source.indexOf('async function startRoP3(');
  const opener = source.indexOf('function rop3OpenGameMenu(', at);
  assert.ok(at > 0 && opener > at, 'the pack-3 host and the GameMenu opener are present');
  const block = source.slice(opener, source.indexOf('function rop3FadeCloseGameMenu(', opener));
  assert.match(block, /const menuPend = typeof rop3RoomWallPendingMs === 'number' && Number\.isFinite\(rop3RoomWallPendingMs\) \? Math\.floor\(rop3RoomWallPendingMs\) : 0;/,
    'no rop3FramePeriodMs substitute when the pump consumed the interval');
  assert.doesNotMatch(block, /menuPend[^\n]*rop3FramePeriodMs/, 'the capture interval is never defaulted to the frame period');
  assert.match(source, /rop3\.session\.setParticleWallClock\(\(\) => rop3WallNow\(\)\)/, 'startRoP3 wires MC_knlCurrentTime (wall clock) to the host clock (S18-07)');
  assert.match(source, /advanceParticleClock\(hiddenGap\)/, 'ShowNotify advances particles through the hidden interval (S18-V01)');
});
