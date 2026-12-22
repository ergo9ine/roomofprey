#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 typed narration review for op69 win 0.
 * Importing this module runs nothing.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP6MonoFade, stepRoP6MonoFade } from '../../src/packs/rop6/core/mono-fade.js';
import { createRoP6TypingFont } from '../../src/packs/rop6/core/text-print.js';
import { createSolveEnv } from '../../scripts/lib/rop6-solve/env.mjs';
import { ScriptIndex } from '../../scripts/lib/rop6-solve/script-index.mjs';

const EXPECTED_SITES = 1251;
const EXPECTED_BLOCKS = 374;
const EXPECTED_PAIRS = 60;
const EXPECTED_RUNS = 76;
const MAX_TICKS = 600;
const AUTO_WIDTH = 153;
const PAIR_SHA256 = '97bd7b1def61c8b0afc8702265f292b3481776dde88538d5309643b9e14cfa04';
const EXTRA_PARAMS = Object.freeze([[40, 10, 153], [60, 10, 320], [130, 15, 999], [66, 8, 17]]);
const EXTRA_TAPS = Object.freeze([[1, 2, 3, 4, 5, 6], [7, 11, 25], [15], [17, 18, 57, 60]]);

/** @param {boolean} ok @param {string} message @returns {void} */
function check(ok, message) {
  if (!ok) throw new Error(message);
}
/** @param {unknown} value @returns {boolean} */
function isTickCount(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 32767;
}
/** @param {unknown} taps @returns {void} */
function checkTaps(taps) {
  if (!Array.isArray(taps)) throw new Error('typing taps must be an array');
  let previous = 0;
  for (const tap of taps) {
    check(Number.isInteger(tap) && tap > previous && tap <= MAX_TICKS, 'typing taps must be strictly increasing ticks in range');
    previous = tap;
  }
}
/**
 * @param {{tracks: Array<{phase: number, alpha: number}>}|null} fade
 * @returns {{phase: number, alpha: number}}
 */
function trackOf(fade) {
  check(Boolean(fade) && Array.isArray(fade.tracks) && Boolean(fade.tracks[0]), 'typing fade state is missing');
  const track = fade.tracks[0];
  check(Number.isInteger(track.phase) && Number.isInteger(track.alpha), 'typing fade track is malformed');
  return track;
}
/**
 * @param {{tracks: Array<{phase: number, alpha: number}>}} fade
 * @param {ReturnType<typeof createRoP6TypingFont>} font
 * @returns {number[]}
 */
function visibleFrame(fade, font) {
  const track = trackOf(fade);
  check(track.phase === 0 || track.phase === 2 || track.phase === 1, 'typing fade phase is not visible');
  check(track.alpha >= 0 && track.alpha <= 100, 'typing fade alpha is outside percent range');
  const snapshot = font.snapshot();
  check(Boolean(snapshot) && Number.isInteger(snapshot.curLine) && Number.isInteger(snapshot.revealed), 'typing font state is missing');
  return [track.phase, track.alpha, snapshot.curLine, snapshot.revealed, Number(font.isTypingEnd())];
}

/**
 * Simulate one controlled single line typed narration run.
 * Frame 0 draws once with no tap and no proc.
 * Later ticks apply a scheduled tap only in phase 0 then run proc then draw when visible.
 * The hidden frame reuses the font fields from the previous draw.
 * @param {number} hold - hold ticks after typing ends
 * @param {number} out - outro ticks after hold
 * @param {number} width - single line width in supplied metrics
 * @param {number[]} taps - strictly increasing tap ticks starting at 1
 * @returns {{hold: number, out: number, width: number, taps: number[], frames: number[][]}}
 */
export function simulateTypingRun(hold, out, width, taps) {
  check(isTickCount(hold), 'typing hold must be a positive tick count');
  check(isTickCount(out), 'typing out must be a positive tick count');
  check(Number.isInteger(width) && width >= 1, 'typing width must be a positive integer');
  checkTaps(taps);
  const font = createRoP6TypingFont();
  const opts = { width: 1280, widths: [width], linesPerPage: 8, pixel: 10 };
  font.setTyping(opts);
  let fade = createRoP6MonoFade(0, [hold, out]);
  check(Boolean(fade), 'typing fade creation failed');
  const tapSet = new Set(taps);
  const frames = [];
  font.draw();
  frames.push(visibleFrame(fade, font));
  for (let tick = 1; tick <= MAX_TICKS; tick += 1) {
    if (tapSet.has(tick) && trackOf(fade).phase === 0) font.nextPageTyping(true);
    fade = stepRoP6MonoFade(fade, font.isTypingEnd());
    check(Boolean(fade), 'typing fade step failed');
    if (trackOf(fade).phase === -1) {
      const previous = frames[frames.length - 1];
      check(Boolean(previous), 'typing hidden frame has no previous draw');
      frames.push([-1, -1, previous[2], previous[3], previous[4]]);
      return { hold, out, width, taps: [...taps], frames };
    }
    font.draw();
    frames.push(visibleFrame(fade, font));
  }
  throw new Error('typing run exceeded 600 ticks');
}

/**
 * Collect every shipped op69 hold and out pair and simulate the contracted automatic and tapped runs.
 * Hold and out are signed little-endian int16 values at command bytes 12 and 14.
 * @returns {Promise<{format: string, sites: number, blocks: number, runs: Array<{hold: number, out: number, width: number, taps: number[], frames: number[][]}>}>}
 */
export async function buildTypingReview() {
  const env = await createSolveEnv();
  let sites = 0;
  let blocks = 0;
  const seen = new Map();
  for (const { stream, cmds } of new ScriptIndex(env.chunks).blocks()) {
    const view = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
    let blockHasSite = false;
    for (const { op, at } of cmds) {
      if (op !== 69) continue;
      sites += 1;
      blockHasSite = true;
      const hold = view.getInt16(at + 12, true);
      const out = view.getInt16(at + 14, true);
      seen.set(`${hold},${out}`, [hold, out]);
    }
    if (blockHasSite) blocks += 1;
  }
  check(sites === EXPECTED_SITES, 'typing site count mismatch');
  check(blocks === EXPECTED_BLOCKS, 'typing block count mismatch');
  const pairs = [...seen.values()].sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  check(pairs.length === EXPECTED_PAIRS, 'typing pair count mismatch');
  const digest = createHash('sha256').update(JSON.stringify(pairs)).digest('hex');
  check(digest === PAIR_SHA256, 'typing pair digest mismatch');
  const runs = pairs.map(([hold, out]) => simulateTypingRun(hold, out, AUTO_WIDTH, []));
  for (const [hold, out, width] of EXTRA_PARAMS) {
    for (const taps of EXTRA_TAPS) runs.push(simulateTypingRun(hold, out, width, taps));
  }
  check(runs.length === EXPECTED_RUNS, 'typing run count mismatch');
  return { format: 'rop6-typing-frames-v1', sites, blocks, runs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.stdout.write(`${JSON.stringify(await buildTypingReview())}\n`);
