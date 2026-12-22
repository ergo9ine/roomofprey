#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 EventTalkMono timed narrative review.
 * Importing this module runs nothing.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP6MonoFade, stepRoP6MonoFade, tapRoP6MonoFade } from '../../src/packs/rop6/core/mono-fade.js';
import { ROP6_OPCODES } from '../../src/packs/rop6/core/opcodes.js';
import { createSolveEnv } from '../../scripts/lib/rop6-solve/env.mjs';
import { ScriptIndex } from '../../scripts/lib/rop6-solve/script-index.mjs';

const TAPPED_PARS = Object.freeze([[1, 10, 60, 20], [2, 10, 170, 20, 70, 100, 20], [2, 20, 80, 20, 20, 60, 20]]);
const TAPPED_TAPS = Object.freeze([[1], [5, 10], [15], [22, 38], [24, 28, 30, 32], [32, 33, 34, 35], [86], [103], [196], [6, 8, 9]]);

/** @param {boolean} ok @param {string} message @returns {void} */
function check(ok, message) {
  if (!ok) throw new Error(message);
}
/** @param {DataView} view @param {number} at @param {[string, number]} entry @returns {number} */
function readArg(view, at, entry) {
  const pos = at + entry[1];
  if (entry[0] === 'u32') return view.getUint32(pos, true);
  if (entry[0] === 'u16') return view.getUint16(pos, true);
  if (entry[0] === 'i16') return view.getInt16(pos, true);
  throw new Error(`unsupported mono arg ${entry[0]}`);
}
/** @param {{tracks: Array<{phase: number, alpha: number}>, done: boolean}} fade @returns {number[]} */
function frameOf(fade) {
  const pair = (track) => (!track || track.phase === -1 ? [-1, -1] : [track.phase, track.alpha]);
  const [a, b] = fade.tracks;
  return [pair(a)[0], pair(b)[0], pair(a)[1], pair(b)[1]];
}
/** @param {number[]} a @param {number[]} b @returns {number} */
function comparePar(a, b) {
  for (let i = 0; i < a.length && i < b.length; i += 1) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}
/** @param {number[]} par @param {number[]} taps @returns {{par: number[], taps: number[], frames: number[][]}} */
function simulate(par, taps) {
  const win = par[0];
  const params = win === 2 ? [...par.slice(1, 4), 0, ...par.slice(4)] : par.slice(1);
  let fade = createRoP6MonoFade(win, params);
  check(Boolean(fade), 'mono fade creation failed');
  const tapSet = new Set(taps);
  const frames = [];
  for (let tick = 1; tick <= 450; tick += 1) {
    if (tapSet.has(tick)) fade = tapRoP6MonoFade(fade);
    fade = stepRoP6MonoFade(fade);
    check(Boolean(fade), 'mono fade step failed');
    frames.push(frameOf(fade));
    if (fade.done) return { par: [...par], taps: [...taps], frames };
  }
  throw new Error('mono fade exceeded 450 ticks');
}

/**
 * Collect timed op70 and op71 tuples from the shipped corpus and simulate automatic and tapped runs.
 * @returns {Promise<{counts: number[], automatic: Array<{par: number[], taps: number[], frames: number[][]}>, tapped: Array<{par: number[], taps: number[], frames: number[][]}>}>}
 */
export async function buildMonoReview() {
  const env = await createSolveEnv();
  const counts = [0, 0];
  const seen = new Map();
  for (const { stream, cmds } of new ScriptIndex(env.chunks).blocks()) {
    const view = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
    for (const { op, at } of cmds) {
      if (op !== 70 && op !== 71) continue;
      counts[op - 70] += 1;
      const layout = ROP6_OPCODES[op]?.av;
      check(Boolean(layout), `missing opcode layout ${op}`);
      const params = layout.map((entry) => readArg(view, at, entry)).slice(1);
      check(params.length === (op === 70 ? 3 : 7), `mono params length for op ${op}`);
      const par = op === 70 ? [1, ...params] : [2, ...params.slice(0, 3), ...params.slice(4)];
      seen.set(par.join(','), par);
    }
  }
  check(counts[0] === 533 && counts[1] === 54, 'mono site counts mismatch');
  const automaticPars = [...seen.values()].sort(comparePar);
  check(automaticPars.length === 112, 'mono automatic count mismatch');
  const automatic = automaticPars.map((par) => simulate(par, []));
  const tapped = TAPPED_PARS.flatMap((par) => TAPPED_TAPS.map((taps) => simulate(par, taps)));
  return { counts, automatic, tapped };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.stdout.write(`${JSON.stringify(await buildMonoReview())}\n`);
