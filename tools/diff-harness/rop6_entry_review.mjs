#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 first entry tutorial traces for the six Form 36 entry lanes.
 * Importing this module runs nothing.
 * Direct Node use writes the JSON payload only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6Tables } from '../../src/packs/rop6/core/tables.js';
import { roP6TutorialRow } from '../../src/packs/rop6/core/timer.js';
import { parseRoP6SpriteSet } from '../../src/packs/rop6/render/sprite.js';
import { createRoP6Net } from '../../src/packs/rop6/core/net.js';
import { createRoP6GameSwitch } from '../../src/packs/rop6/core/save.js';
import { createRop6EntryGuide } from '../../src/packs/rop6/host/entry-guide.js';
import { createTutorialPainter } from './rop6_tutorial_paint.mjs';

/**
 * @typedef {[number, number, number, number, number, number, string]} EntryPaint
 * @typedef {{
 *   lane: string,
 *   rowId: number,
 *   switchId: number,
 *   steps: number[],
 *   pages: number[],
 *   startTick: number,
 *   goneTick: number,
 *   draws: number,
 *   releases: number[],
 * }} EntryLaneSpec
 * @typedef {{
 *   lane: string,
 *   state: number,
 *   paints: EntryPaint[][][],
 *   requests: number[][],
 *   saveCases: number[],
 *   after: number,
 * }} EntryRun
 */

const TAG_SET = 478;
const TICK_COUNT = 140;
const STATES = Object.freeze([0, 1, 2, 3]);
const AFTER_BY_STATE = Object.freeze([2, 2, 2, 3]);
/** @type {Record<number, number>} */
const EXPECTED_IMAGE_SETS = {
  478: 612, 479: 613, 481: 615, 483: 617,
  504: 638, 506: 640, 507: 641, 508: 642, 509: 643, 608: 781,
};
const BODY_RECT = Object.freeze([-2, -2, 1284, 772]);
/** @type {Record<number, readonly number[]>} */
const TAG_RECTS = Object.freeze({
  1: Object.freeze([1036, 0, 244, 47]),
  3: Object.freeze([1036, 721, 244, 47]),
});
/** @type {EntryLaneSpec[]} */
const LANES = [
  {
    lane: 'mainmenu', rowId: 40, switchId: 0, steps: [479, 1, 608, 1],
    pages: [479, 608], startTick: 8, goneTick: 132, draws: 181, releases: [27, 63, 123],
  },
  {
    lane: 'ingame', rowId: 1, switchId: 1, steps: [481, 1, 483, 1],
    pages: [481, 483], startTick: 8, goneTick: 127, draws: 176, releases: [27, 63, 123],
  },
  {
    lane: 'collection', rowId: 27, switchId: 25, steps: [508, 1],
    pages: [508], startTick: 9, goneTick: 67, draws: 86, releases: [27, 63],
  },
  {
    lane: 'episode', rowId: 24, switchId: 23, steps: [504, 1],
    pages: [504], startTick: 8, goneTick: 67, draws: 88, releases: [27, 63],
  },
  {
    lane: 'mission', rowId: 26, switchId: 24, steps: [506, 1, 507, 3],
    pages: [506, 507], startTick: 9, goneTick: 127, draws: 174, releases: [27, 63, 123],
  },
  {
    lane: 'costume', rowId: 28, switchId: 26, steps: [509, 1],
    pages: [509], startTick: 9, goneTick: 67, draws: 86, releases: [27, 63],
  },
];
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS6 = path.join(path.resolve(HERE, '..', '..'), 'public', 'assets6');

/** @param {boolean} ok @param {string} message @returns {void} */
function check(ok, message) {
  if (!ok) throw new Error(message);
}
/** @param {...string} parts @returns {Uint8Array} */
function readAsset(...parts) {
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...parts)));
}
/**
 * Load one shipped sprite set through the production sprite parser.
 * The parsed image set must match the distinct prepared mapping for that set.
 * @param {Map<number, ReturnType<typeof parseRoP6SpriteSet>>} cache
 * @param {number} setNo
 * @returns {ReturnType<typeof parseRoP6SpriteSet>}
 */
function spriteSetOf(cache, setNo) {
  if (!cache.has(setNo)) {
    const parsed = parseRoP6SpriteSet(readAsset('blobs', 'sprite.png', `1_${setNo}.bin`), setNo);
    check(parsed.header.imageSetNo === EXPECTED_IMAGE_SETS[setNo],
      'entry sprite image set mismatch');
    cache.set(setNo, parsed);
  }
  return cache.get(setNo);
}
/**
 * Read and strictly pin the shipped SET_08 row behind one entry lane.
 * @param {ReturnType<typeof parseRoP6Tables>} tables
 * @param {EntryLaneSpec} spec
 * @returns {ReturnType<typeof roP6TutorialRow>}
 */
function laneRow(tables, spec) {
  const row = roP6TutorialRow(tables, spec.rowId);
  check(Boolean(row), 'entry tutorial row is missing');
  check(row.id === spec.rowId && row.formId === 36 && row.switchId === spec.switchId,
    'entry tutorial row mismatch');
  check(Array.isArray(row.steps) && row.steps.length === spec.steps.length
    && row.steps.every((step, index) => step === spec.steps[index]), 'entry tutorial row steps mismatch');
  return row;
}
/**
 * Count every positive draw across all ticks of one run.
 * @param {EntryPaint[][]} paints
 * @returns {number}
 */
function drawCount(paints) {
  return paints.reduce((sum, draws) => sum + draws.length, 0);
}
/**
 * Validate one entry run against the verified native counts and timing.
 * Shown runs draw only their lane pages plus tag set 478.
 * Body and tag draw rects must match the verified native geometry.
 * @param {EntryLaneSpec} spec
 * @param {number} state
 * @param {EntryPaint[][]} paints
 * @param {number[][]} requests
 * @param {number[]} saveCases
 * @param {number} after
 * @returns {void}
 */
function checkEntryRun(spec, state, paints, requests, saveCases, after) {
  check(Number.isInteger(state) && state >= 0 && state <= 3, 'entry state is invalid');
  check(paints.length === TICK_COUNT, 'entry paint tick count mismatch');
  const shown = state !== 2;
  const allowed = new Set([...spec.pages, TAG_SET]);
  for (let tick = 0; tick < paints.length; tick += 1) {
    const draws = paints[tick];
    check(Array.isArray(draws), 'entry paint tick is invalid');
    const pageIndex = spec.pages.length === 2 && tick >= 68 ? 1 : 0;
    const tagRect = TAG_RECTS[spec.steps[pageIndex * 2 + 1]];
    for (const draw of draws) {
      check(Array.isArray(draw) && draw.length === 7, 'entry paint draw is invalid');
      check(allowed.has(draw[0]), 'entry paint sprite set mismatch');
      check(Number.isInteger(draw[1]) && Number.isInteger(draw[2])
        && Number.isInteger(draw[3]) && draw[3] > 0
        && Number.isInteger(draw[4]) && draw[4] > 0
        && Number.isInteger(draw[5]) && draw[5] >= 1 && draw[5] <= 255
        && draw[6] === 'source-over', 'entry paint draw shape mismatch');
      const expectedRect = draw[0] === TAG_SET ? tagRect : BODY_RECT;
      check(Boolean(expectedRect)
        && draw.slice(1, 5).every((value, index) => value === expectedRect[index]),
      'entry paint rect mismatch');
    }
  }
  check(drawCount(paints) === (shown ? spec.draws : 0), 'entry paint draw count mismatch');
  if (shown) {
    for (let tick = 0; tick < spec.startTick; tick += 1) {
      check(paints[tick].length === 0, 'entry pre-start tick mismatch');
    }
    check(paints[spec.startTick].length === 1
      && paints[spec.startTick][0][0] === spec.pages[0], 'entry start tick mismatch');
    if (spec.pages.length === 2) {
      check(paints[67].length === 0, 'entry middle empty tick mismatch');
      check(paints[68].length === 1 && paints[68][0][0] === spec.pages[1], 'entry second page tick mismatch');
    }
    for (let tick = spec.goneTick; tick < TICK_COUNT; tick += 1) {
      check(paints[tick].length === 0, 'entry final empty tick mismatch');
    }
  }
  const expectedRequests = shown ? [[spec.goneTick, spec.switchId]] : [];
  check(JSON.stringify(requests) === JSON.stringify(expectedRequests), 'entry request mismatch');
  const expectedSaves = shown ? [7] : [];
  check(JSON.stringify(saveCases) === JSON.stringify(expectedSaves), 'entry save case mismatch');
  check(after === AFTER_BY_STATE[state], 'entry after state mismatch');
}

/**
 * Build first entry traces for every lane and switch state in lane order.
 * Each run holds 140 ticks numbered 0 to 139 and uses a real GameSwitch.
 * The real offline net leg records each task 14 request and its Save case.
 * @returns {Promise<{format: string, runs: EntryRun[]}>}
 */
export async function buildEntryReview() {
  const tables = parseRoP6Tables(readAsset('blobs', 'xlsx.png', 'container.bin'));
  for (const spec of LANES) laneRow(tables, spec);
  const imageSets = Object.values(EXPECTED_IMAGE_SETS);
  check(new Set(imageSets).size === imageSets.length, 'entry sprite image sets are not distinct');
  const spriteSets = new Map();
  for (const setNo of Object.keys(EXPECTED_IMAGE_SETS).map(Number)) {
    spriteSetOf(spriteSets, setNo);
  }
  const painter = await createTutorialPainter(readAsset, spriteSets);
  /** @type {EntryRun[]} */
  const runs = [];
  let drawTotal = 0;
  let requestTotal = 0;
  for (const spec of LANES) {
    for (const page of spec.pages) await painter.prepare(page);
    for (const state of STATES) {
      const gs = createRoP6GameSwitch();
      check(typeof gs.getSwitchTutorial === 'function'
        && typeof gs.setSwitchTutorial === 'function', 'entry switch access is missing');
      check(gs.setSwitchTutorial(spec.switchId, state)
        && gs.getSwitchTutorial(spec.switchId) === state, 'entry seed mismatch');
      /** @type {number[][]} */
      const requests = [];
      /** @type {number[]} */
      const saveCases = [];
      let now = -1;
      const net = createRoP6Net({ gs, persist: (save) => { saveCases.push(save); } });
      check(typeof net.tutorialDone === 'function', 'entry tutorial net leg is missing');
      const tutorialDone = net.tutorialDone;
      /**
       * Record one task 14 request at the tick currently being painted.
       * @param {number} id
       * @returns {any}
       */
      const recordTutorialDone = (id) => {
        requests.push([now, id]);
        return tutorialDone(id);
      };
      net.tutorialDone = recordTutorialDone;
      const play = { gameSwitch: () => gs, net };
      const controller = createRop6EntryGuide(tables, play, spec.lane);
      check((controller === null) === (state === 2), 'entry controller availability mismatch');
      const releases = controller === null ? [] : spec.releases;
      const paints = painter.recordControllerSprites(
        controller, releases, TICK_COUNT, (tick) => { now = tick; });
      const after = gs.getSwitchTutorial(spec.switchId);
      checkEntryRun(spec, state, paints, requests, saveCases, after);
      drawTotal += drawCount(paints);
      requestTotal += requests.length;
      runs.push({ lane: spec.lane, state, paints, requests, saveCases, after });
    }
  }
  check(runs.length === 24, 'entry run count mismatch');
  check(drawTotal === 2373, 'entry total draw count mismatch');
  check(requestTotal === 18, 'entry total request count mismatch');
  return { format: 'rop6-entry-traces-v1', runs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  check(process.argv.slice(2).length === 0, 'entry review arguments are invalid');
  process.stdout.write(`${JSON.stringify(await buildEntryReview())}\n`);
}
