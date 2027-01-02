/** Shared replay for tests/rop3-parity-room-particles.test.js (the
 *  tools/rop-audit/rop3-particle-cpu.py vectors) through
 *  src/packs/rop3/domain/particles.js with the generator's callee models. */
import * as P from '../../src/packs/rop3/domain/particles.js';

const hex = (b) => Buffer.from(b).toString('hex');

export function replayParticleCase(c) {
  let rng = c.seed >>> 0;
  let clock = BigInt(c.clock);
  const log = [];
  const env = {
    rand: (lo, hi) => {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      const v = rng >>> 16;
      const m = (hi - lo + 1) >>> 0;
      return (lo + (m === 0 ? v : v % m)) | 0;
    },
    now: () => clock,
    draw: (e, x, y, a, arg) => log.push([e, x, y, a, arg]),
  };
  const set = P.particleOpen(Uint8Array.from(Buffer.from(c.res, 'hex')));
  const state = () => {
    if (!set) return ['null'];
    return [hex(set.hdr), [0, 1, 2].map((e) => (set.em[e] ? hex(set.em[e]) : null)), set.parts.length ? hex(set.parts) : ''];
  };
  const trace = [['open', state(), []]];
  for (const o of c.ops) {
    log.length = 0;
    if (!set) break;
    if (o[0] === 'gen') P.particleGenerate(env, set, o[1], o[2], o[3]);
    else if (o[0] === 'clock') clock += BigInt(o[1]);
    else { clock += BigInt(o[1]); P.particleOnIdle(env, set); }
    trace.push([o[0], state(), log.map((e) => [...e])]);
  }
  return trace;
}
