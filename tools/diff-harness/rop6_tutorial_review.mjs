#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 tutorial frame review for the shipped SET_08 tutorial rows.
 * Importing this module runs nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decompressLzmaAlone } from '../../src/platform/primitives/lzma.js';
import { parseRoP6Script, parseRoP6ScriptFile } from '../../src/packs/rop6/core/script.js';
import { parseRoP6Tables } from '../../src/packs/rop6/core/tables.js';
import { roP6TutorialRow } from '../../src/packs/rop6/core/timer.js';
import { ROP6_TUTORIAL_RELEASE_AGE, rop6TutorialFrame } from '../../src/packs/rop6/core/tutorial-clock.js';
import { parseRoP6Form } from '../../src/packs/rop6/ui/forms.js';
import { rop6CachedFormArt } from '../../src/packs/rop6/render/ui-art-host.js';
import { parseRoP6SpriteSet } from '../../src/packs/rop6/render/sprite.js';
import { createTutorialPainter } from './rop6_tutorial_paint.mjs';

const EXPECTED_SITES = 131;
const TICK_COUNT = 80;
const TAG_SET = 478;
const IDS = Object.freeze([15, 16, 22, 23, 45]);
const PAIRS = Object.freeze([[null, null], [1, 4], [24, 27], [26, 29], [28, 31], [45, 48], [54, 63]]);
const TAG_NAMES = Object.freeze(['m_sgTouchTag0', 'm_sgTouchTag1', 'm_sgTouchTag2', 'm_sgTouchTag3']);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS6 = path.join(path.resolve(HERE, '..', '..'), 'public', 'assets6');

/** @param {boolean} ok @param {string} message @returns {void} */
function check(ok, message) {
  if (!ok) throw new Error(message);
}
/**
 * Resolve the requested release age for one drawn tick age.
 * A null release stays null and a future release stays null until its age.
 * A requested release before the eligible age stays null.
 * @param {number} age
 * @param {number|null} release
 * @returns {number|null}
 */
export function rop6TutorialReleasedAt(age, release) {
  const eligible = release !== null && release >= ROP6_TUTORIAL_RELEASE_AGE;
  return eligible && age >= release ? release : null;
}
/** @param {...string} parts @returns {Uint8Array} */
function readAsset(...parts) {
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...parts)));
}
/**
 * Count op198 sites in the shipped script corpus.
 * The vm run-extra handler emits Tutorial Run 23 for op198 and op240 ships no sites.
 * @returns {number}
 */
function countTutorialSites() {
  const decoded = parseRoP6ScriptFile(readAsset('blobs', 'script000.png', 'container.bin'), {
    decompress: (payload) => decompressLzmaAlone(payload),
  });
  let sites = 0;
  for (const chunk of decoded.chunks) {
    if (chunk.index === 0 || !chunk.stream) continue;
    const scriptOptions = { bank: chunk.hdrA - 8, count: chunk.hdrB, chunkIndex: chunk.index };
    const { blocks } = parseRoP6Script(chunk.stream, scriptOptions);
    for (const block of blocks) {
      for (const cmd of block.commands) if (cmd.op === 198) sites += 1;
    }
  }
  return sites;
}
/**
 * Read the single body set of one SET_08 tutorial row.
 * The shipped row is one page pair holding one set word and one tag word in range 0 to 3.
 * @param {ReturnType<typeof parseRoP6Tables>} tables
 * @param {number} id
 * @returns {number}
 */
function tutorialSet(tables, id) {
  const row = roP6TutorialRow(tables, id);
  check(Boolean(row), 'tutorial row is missing');
  check(row.id === id && row.formId === 36, 'tutorial row mismatch');
  check(Array.isArray(row.steps) && row.steps.length === 2, 'tutorial row must be a single page pair');
  const [set, tag] = row.steps;
  check(Number.isInteger(set) && set >= 0, 'tutorial row set is invalid');
  check(Number.isInteger(tag) && tag >= 0 && tag <= 3, 'tutorial row tag is invalid');
  return set;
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
 * Collect the touch hint data indexes carried by the Form36 corner tags.
 * Real tag slots live in set 478 and sentinel slots carry no data.
 * @returns {Set<number>}
 */
function touchTagDatas() {
  const infoBytes = readAsset('blobs', 'gameui.png', '0.bin');
  const formBytes = readAsset('blobs', 'gameui.png', '1_35.bin');
  const form = parseRoP6Form(formBytes, { formIndex: 35 });
  const art = rop6CachedFormArt({ st: 'ready', form, bytes: formBytes }, infoBytes);
  check(Boolean(art) && art.slotsByName instanceof Map, 'Form36 tutorial art is missing');
  const tagDatas = new Set();
  for (const name of TAG_NAMES) {
    const slots = art.slotsByName.get(name);
    check(Array.isArray(slots) && slots.length > 0, 'Form36 touch tag slots are missing');
    let found = 0;
    for (const slot of slots) {
      if (slot.set === 0xffff) continue;
      check(slot.set === TAG_SET && Number.isInteger(slot.data) && slot.data >= 0, 'Form36 touch tag slot mismatch');
      tagDatas.add(slot.data);
      found += 1;
    }
    check(found > 0, 'Form36 touch tag slots are missing');
  }
  check(tagDatas.size > 0, 'Form36 touch tag slots are missing');
  return tagDatas;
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
 * Map one production tutorial frame to its draw triplets.
 * A done frame draws nothing and an ordinary frame draws the body part first.
 * A touch hint follows the body part only when its data index is present.
 * @param {ReturnType<typeof rop6TutorialFrame>} frame
 * @param {number} bodySet
 * @param {ReturnType<typeof parseRoP6SpriteSet>} bodyParsed
 * @param {ReturnType<typeof parseRoP6SpriteSet>} tagParsed
 * @param {Set<number>} tagDatas
 * @returns {number[][]}
 */
function drawOf(frame, bodySet, bodyParsed, tagParsed, tagDatas) {
  check(Boolean(frame), 'tutorial frame is unsupported');
  check(typeof frame.done === 'boolean' && Number.isInteger(frame.data) && Number.isInteger(frame.cut)
    && Number.isInteger(frame.tagData) && Number.isInteger(frame.tagCut), 'tutorial frame shape mismatch');
  if (frame.done) return [];
  checkPart(bodyParsed, frame.data, frame.cut, 'tutorial body part is missing');
  const draw = [[bodySet, frame.data, frame.cut]];
  if (frame.tagData !== -1) {
    check(frame.tagData >= 0 && frame.tagCut >= 0 && tagDatas.has(frame.tagData), 'tutorial tag data is not a Form36 touch tag slot');
    checkPart(tagParsed, frame.tagData, frame.tagCut, 'tutorial tag part is missing');
    draw.push([TAG_SET, frame.tagData, frame.tagCut]);
  }
  return draw;
}

/**
 * Build the tutorial traces for the contracted ids and press pairs.
 * Each run holds 80 ticks numbered 0 to 79 and paints from the production overlay.
 * @returns {Promise<{format: string, sites: number, runs: Array<{id: number, down: number|null, release: number|null, frames: number[][][], paints: Array<Array<[number, number, number, number, number, string]>>}>}>}
 */
export async function buildTutorialReview() {
  const sites = countTutorialSites();
  check(sites === EXPECTED_SITES, 'tutorial site count mismatch');
  const tables = parseRoP6Tables(readAsset('blobs', 'xlsx.png', 'container.bin'));
  const spriteSets = new Map();
  const tagParsed = spriteSetOf(spriteSets, TAG_SET);
  const tagDatas = touchTagDatas();
  const painter = await createTutorialPainter(readAsset, spriteSets);
  const runs = [];
  for (const id of IDS) {
    const bodySet = tutorialSet(tables, id);
    const bodyParsed = spriteSetOf(spriteSets, bodySet);
    await painter.prepare(bodySet);
    for (const [down, release] of PAIRS) {
      const frames = [];
      for (let age = 0; age < TICK_COUNT; age += 1) {
        frames.push(drawOf(rop6TutorialFrame(id, age, rop6TutorialReleasedAt(age, release)), bodySet, bodyParsed, tagParsed, tagDatas));
      }
      const row = roP6TutorialRow(tables, id);
      check(Boolean(row), 'tutorial row is missing');
      const paints = painter.record(row, release, TICK_COUNT);
      check(paints.length === TICK_COUNT, 'tutorial paint tick count mismatch');
      for (let age = 0; age < TICK_COUNT; age += 1) check(paints[age].length === frames[age].length, 'tutorial paint count mismatch');
      runs.push({ id, down, release, frames, paints });
    }
  }
  check(runs.length === 35, 'tutorial run count mismatch');
  return { format: 'rop6-tutorial-traces-v1', sites, runs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.stdout.write(`${JSON.stringify(await buildTutorialReview())}\n`);
