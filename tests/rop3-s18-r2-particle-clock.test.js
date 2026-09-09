/** S18 round 2: ParticleOnIdle reads the signed integer wall clock.
 *
 * Native: ParticleOnIdle @0x85a78 samples MC_knlCurrentTime at 0x85f40 and
 * subtracts the set's stored stamp (@0x85f50-@0x85f5c) as a SIGNED 64-bit
 * delta; a rollback is negative. A second sample @0x85ab8-@0x85ac4 stores the
 * next stamp. MC_knlCurrentTime @0x9a78c is ftime's integer
 * seconds*1000+milliseconds (the shipped bridge resolves CLOCK_REALTIME), so
 * no sub-millisecond fraction carries across draws.
 *
 * The tests drive the real VM tick adapter the host wires to the particle
 * clock, and pin the production wiring in src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const EPOCH = 1_800_000_000_000;

function quietSession() {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('S18-07: a forward wall step ages particles by the whole step, not the rAF delta', () => {
  const s = quietSession();
  let wall = EPOCH;
  s.setParticleWallClock(() => wall);
  s.tick(0); // first draw: stamp 0 -> the current sample, delta 0
  const c0 = s._particleClockMs;
  wall += 5050; // an OS time correction / a long capture draw
  s.tick(50); // the host's rAF delta is only 50 ms
  assert.equal(s._particleClockMs - c0, 5050,
    'ParticleOnIdle @0x85f40 charges now-stamp (5050 ms), never the 50 ms slice');
  assert.equal(s._particleWallAt, Math.trunc(wall), 'the second sample @0x85ab8 stores the integer wall stamp');
});

test('S18-07: a backward wall step produces the native signed delta', () => {
  const s = quietSession();
  let wall = EPOCH + 1000;
  s.setParticleWallClock(() => wall);
  s.tick(0);
  const c0 = s._particleClockMs;
  wall -= 5550; // rollback after an admitted frame, before the draw
  s.tick(50);
  assert.equal(s._particleClockMs - c0, -5550,
    'the signed delta reaches the emitter accumulator instead of being clamped to 0');
  assert.equal(s._particleWallAt, Math.trunc(wall), 'the next stamp follows the rolled-back wall clock');
});

test('S18-07: particle samples are integer milliseconds, with no fraction carried', () => {
  const s = quietSession();
  let wall = EPOCH + 1000.7;
  s.setParticleWallClock(() => wall);
  s.tick(0);
  assert.equal(s._particleWallAt, EPOCH + 1000, 'MC_knlCurrentTime truncates ftime milliseconds');
  const before = s._particleClockMs;
  wall = EPOCH + 1060.9;
  s.tick(50);
  assert.equal(s._particleClockMs - before, 60, 'integer 1000 -> 1060 = 60 ms');
  assert.equal(s._particleWallAt, EPOCH + 1060, 'the stamp stays an integer sample');
});

test('S18-07: the production host wires the wall clock, not performance.now', () => {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(source, /rop3\.session\.setParticleWallClock\(\(\) => rop3WallNow\(\)\)/,
    'startRoP3 feeds MC_knlCurrentTime (Date.now) to ParticleOnIdle');
  assert.doesNotMatch(source, /setParticleWallClock\(\(\) => performance\.now\(\)\)/,
    'the monotonic rAF clock is not the particle clock');
});
