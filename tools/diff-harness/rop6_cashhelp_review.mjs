#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 CashShop help traces for shipped SET_08 row 38.
 * Importing this module runs nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6Tables } from '../../src/packs/rop6/core/tables.js';
import { roP6TutorialRow } from '../../src/packs/rop6/core/timer.js';
import { rop6TutorialFrame } from '../../src/packs/rop6/core/tutorial-clock.js';
import { parseRoP6SpriteSet } from '../../src/packs/rop6/render/sprite.js';
import { createRoP6Net } from '../../src/packs/rop6/core/net.js';
import { createRoP6GameSwitch } from '../../src/packs/rop6/core/save.js';
import { createRop6CashHelp, createRop6FirstCashHelp } from '../../src/packs/rop6/host/cash-help.js';
import { createTutorialPainter } from './rop6_tutorial_paint.mjs';
import { rop6TutorialReleasedAt } from './rop6_tutorial_review.mjs';

const ROW_ID = 38;
const FORM_ID = 36;
const SWITCH_ID = 33;
const BODY_SET = 562;
const TAG_SET = 478;
const EXPECTED_TAG = 3;
const TICK_COUNT = 80;
const FIRST_STATES = Object.freeze([0, 1, 2, 3]);
const FIRST_RELEASE_TICK = 63;
const PAIRS = Object.freeze([[null, null], [5, 8], [51, 54]]);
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
 * @param {Map<number, ReturnType<typeof parseRoP6SpriteSet>>} cache
 * @param {number} setNo
 * @returns {ReturnType<typeof parseRoP6SpriteSet>}
 */
function spriteSetOf(cache, setNo) {
  if (!cache.has(setNo)) cache.set(setNo, parseRoP6SpriteSet(readAsset('blobs', 'sprite.png', `1_${setNo}.bin`), setNo));
  return cache.get(setNo);
}
/**
 * Read and strictly pin the shipped SET_08 row 38 behind the CashShop help button.
 * The production CashShop help controller must accept the same row.
 * @param {ReturnType<typeof parseRoP6Tables>} tables
 * @returns {ReturnType<typeof roP6TutorialRow>}
 */
function cashHelpRow(tables) {
  const row = roP6TutorialRow(tables, ROW_ID);
  check(Boolean(row), 'cash help row is missing');
  check(row.id === ROW_ID && row.formId === FORM_ID && row.switchId === SWITCH_ID, 'cash help row mismatch');
  check(Array.isArray(row.steps) && row.steps.length === 2, 'cash help row must be a single page pair');
  check(row.steps[0] === BODY_SET && row.steps[1] === EXPECTED_TAG, 'cash help row steps mismatch');
  check(createRop6CashHelp(tables) !== null, 'cash help controller refused row 38');
  return row;
}
/**
 * Check one draw part against the parsed sprite data cuts of its set.
 * @param {ReturnType<typeof parseRoP6SpriteSet>} parsed
 * @param {number} data
 * @param {number} cut
 * @param {string} message
 * @returns {void}
 */
function checkPart(parsed, data, cut, message) {
  check(Number.isInteger(data) && data >= 0 && Number.isInteger(cut) && cut >= 0, message);
  const rec = parsed.spriteDatas[data];
  check(Boolean(rec) && Array.isArray(rec.cuts) && cut < rec.cuts.length, message);
}
/**
 * Map one row 38 clock frame to its draw triplets.
 * A done frame draws nothing and an ordinary frame draws the body part first.
 * @param {ReturnType<typeof rop6TutorialFrame>} frame
 * @param {ReturnType<typeof parseRoP6SpriteSet>} bodyParsed
 * @param {ReturnType<typeof parseRoP6SpriteSet>} tagParsed
 * @returns {number[][]}
 */
function tripletsOf(frame, bodyParsed, tagParsed) {
  check(Boolean(frame), 'cash help frame is unsupported');
  check(typeof frame.done === 'boolean' && Number.isInteger(frame.data) && Number.isInteger(frame.cut)
    && Number.isInteger(frame.tagData) && Number.isInteger(frame.tagCut), 'cash help frame shape mismatch');
  if (frame.done) return [];
  checkPart(bodyParsed, frame.data, frame.cut, 'cash help body part is missing');
  const draw = [[BODY_SET, frame.data, frame.cut]];
  if (frame.tagData !== -1) {
    check(frame.tagData >= 0 && frame.tagCut >= 0, 'cash help tag part is invalid');
    checkPart(tagParsed, frame.tagData, frame.tagCut, 'cash help tag part is missing');
    draw.push([TAG_SET, frame.tagData, frame.tagCut]);
  }
  return draw;
}

/**
 * Build the CashShop help traces for row 38 and the three press schedules.
 * Each run holds 80 ticks numbered 0 to 79.
 * Paints come from the production tutorial presenter and Form 36 overlay painter.
 * @returns {Promise<{format: string, row: {id: number, formId: number, switchId: number, steps: number[]}, runs: Array<{id: number, down: number|null, release: number|null, frames: number[][][], paints: Array<Array<[number, number, number, number, number, string]>>}>}>}
 */
export async function buildCashHelpReview() {
  const tables = parseRoP6Tables(readAsset('blobs', 'xlsx.png', 'container.bin'));
  const row = cashHelpRow(tables);
  const spriteSets = new Map();
  const bodyParsed = spriteSetOf(spriteSets, BODY_SET);
  const tagParsed = spriteSetOf(spriteSets, TAG_SET);
  const painter = await createTutorialPainter(readAsset, spriteSets);
  await painter.prepare(BODY_SET);
  const runs = [];
  for (const [down, release] of PAIRS) {
    const frames = [];
    for (let age = 0; age < TICK_COUNT; age += 1) {
      frames.push(tripletsOf(rop6TutorialFrame(ROW_ID, age, rop6TutorialReleasedAt(age, release)), bodyParsed, tagParsed));
    }
    const paints = painter.record(row, release, TICK_COUNT);
    check(paints.length === TICK_COUNT, 'cash help paint tick count mismatch');
    for (let age = 0; age < TICK_COUNT; age += 1) check(paints[age].length === frames[age].length, 'cash help paint count mismatch');
    runs.push({ id: ROW_ID, down, release, frames, paints });
  }
  check(runs.length === PAIRS.length, 'cash help run count mismatch');
  return {
    format: 'rop6-cashhelp-traces-v1',
    row: { id: row.id, formId: row.formId, switchId: row.switchId, steps: [...row.steps] },
    runs,
  };
}

/**
 * Build first-open CashShop help traces for switch states 0 and 1 and 2 and 3.
 * Each run uses a real GameSwitch and the real offline net handle.
 * The controller is null for the seen state and paints blank ticks then.
 * @returns {Promise<{
 *   format: string,
 *   runs: Array<{
 *     state: number,
 *     paints: Array<Array<[number, number, number, number, number, string]>>,
 *     requests: number[][],
 *     saveCases: any[],
 *     after: number,
 *   }>,
 * }>}
 */
export async function buildCashFirstVisitReview() {
  const tables = parseRoP6Tables(readAsset('blobs', 'xlsx.png', 'container.bin'));
  cashHelpRow(tables);
  const spriteSets = new Map();
  spriteSetOf(spriteSets, BODY_SET);
  spriteSetOf(spriteSets, TAG_SET);
  const painter = await createTutorialPainter(readAsset, spriteSets);
  await painter.prepare(BODY_SET);
  const runs = [];
  for (const state of FIRST_STATES) {
    const gs = createRoP6GameSwitch();
    check(typeof gs.getSwitchTutorial === 'function' && typeof gs.setSwitchTutorial === 'function', 'cash first switch access is missing');
    check(gs.setSwitchTutorial(SWITCH_ID, state) && gs.getSwitchTutorial(SWITCH_ID) === state, 'cash first seed mismatch');
    const requests = [];
    const saveCases = [];
    let now = -1;
    const net = createRoP6Net({ gs, persist: (save) => { saveCases.push(save); } });
    check(typeof net.tutorialDone === 'function', 'cash first tutorial net leg is missing');
    const tutorialDone = net.tutorialDone;
    /** @param {number} id @returns {any} */
    const recordTutorialDone = (id) => {
      requests.push([now, id]);
      return tutorialDone(id);
    };
    net.tutorialDone = recordTutorialDone;
    const play = { gameSwitch: () => gs, net };
    const controller = createRop6FirstCashHelp(tables, play);
    const release = controller === null ? null : FIRST_RELEASE_TICK;
    const paints = painter.recordController(controller, release, TICK_COUNT, (tick) => { now = tick; });
    check(paints.length === TICK_COUNT, 'cash first paint tick count mismatch');
    const after = gs.getSwitchTutorial(SWITCH_ID);
    check(Number.isInteger(after) && after >= 0 && after <= 3, 'cash first final state mismatch');
    runs.push({ state, paints, requests, saveCases, after });
  }
  check(runs.length === FIRST_STATES.length, 'cash first run count mismatch');
  return { format: 'rop6-cash-first-v1', runs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  check(args.length === 0 || (args.length === 1 && args[0] === '--first-visit'), 'cash help review arguments are invalid');
  const payload = args[0] === '--first-visit' ? await buildCashFirstVisitReview() : await buildCashHelpReview();
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}
