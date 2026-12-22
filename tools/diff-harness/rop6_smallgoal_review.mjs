#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 small goal banner traces.
 * Importing this module runs nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6Tables, getRoP6Text, getRoP6Cell } from '../../src/packs/rop6/core/tables.js';
import { createRop6SmallGoals } from '../../src/packs/rop6/ui/small-goals.js';
import { paintRop6SmallGoals } from '../../src/packs/rop6/render/small-goals.js';
import { parseRoP6SpriteSet } from '../../src/packs/rop6/render/sprite.js';
import { roP6CutParts } from '../../src/packs/rop6/render/spritestate.js';
import { planRoP6Frame } from '../../src/packs/rop6/render/frame.js';
import { createRop6AssetLoader } from '../../src/packs/rop6/resources/assets.js';

/** @typedef {Readonly<[number, number, number]>} SmallGoalEvent */
/** @typedef {{events: SmallGoalEvent[], width: number, ticks: number, ops: number}} SmallGoalSchedule */
/** @typedef {{events: Array<[number, number, number]>, width: number, frames: any[][]}} SmallGoalRun */

const ICON_SET = 307;
const TEXT_SET = 16;
const IDENTITY = Object.freeze([1, 0, 0, 1, 0, 0]);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS6 = path.join(path.resolve(HERE, '..', '..'), 'public', 'assets6');

/**
 * @param {Array<[number, number, number]>} events
 * @param {number} width
 * @param {number} ticks
 * @param {number} ops
 * @returns {SmallGoalSchedule}
 */
function schedule(events, width, ticks, ops) {
  check(Number.isInteger(width) && width > 0, 'smallgoal schedule width mismatch');
  check(Number.isInteger(ticks) && ticks > 0, 'smallgoal schedule ticks mismatch');
  check(Number.isInteger(ops) && ops >= 0, 'smallgoal schedule ops mismatch');
  check(Array.isArray(events) && events.length > 0, 'smallgoal schedule events mismatch');
  for (const event of events) {
    check(Array.isArray(event) && event.length === 3
      && Number.isInteger(event[0]) && event[0] >= 0 && event[0] < ticks
      && Number.isInteger(event[1]) && event[1] >= 0
      && (event[2] === 0 || event[2] === 1), 'smallgoal schedule event mismatch');
  }
  const frozenEvents = events.map((event) =>
    Object.freeze(/** @type {[number, number, number]} */ ([event[0], event[1], event[2]])));
  return Object.freeze({ events: frozenEvents, width, ticks, ops });
}

const SCHEDULES = Object.freeze([
  schedule([[0, 72, 0]], 367, 96, 285),
  schedule([[0, 72, 1]], 367, 76, 276),
  schedule([[0, 72, 0], [0, 75, 0], [0, 25, 0]], 355, 194, 870),
  schedule([[0, 72, 1], [0, 75, 0], [0, 25, 0]], 367, 174, 801),
  schedule([[0, 72, 0], [10, 72, 1]], 355, 172, 564),
  schedule([[0, 72, 1], [36, 75, 0], [54, 25, 1]], 355, 154, 795),
  schedule([[0, 72, 1], [0, 75, 1], [50, 25, 1]], 355, 154, 843),
]);

/** @param {boolean} ok @param {string} message @returns {void} */
function check(ok, message) {
  if (!ok) throw new Error(message);
}
/** @param {...string} parts @returns {Uint8Array} */
function readAsset(...parts) {
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...parts)));
}
/**
 * @param {number} alpha
 * @returns {number}
 */
function alphaBytePercent(alpha) {
  check(Number.isInteger(alpha) && alpha >= 0 && alpha <= 100, 'smallgoal text alpha mismatch');
  return Math.floor((alpha * 255 + 50) / 100);
}
/**
 * @param {number} fraction
 * @returns {number}
 */
function alphaByteFraction(fraction) {
  check(Number.isFinite(fraction) && fraction >= 0 && fraction <= 1, 'smallgoal alpha mismatch');
  const value = Math.floor(fraction * 255 + 0.5 + 0.000000001);
  check(value >= 0 && value <= 255, 'smallgoal alpha byte mismatch');
  return value;
}
/**
 * @param {number} fill
 * @returns {string}
 */
function colorHex(fill) {
  check(Number.isInteger(fill) && fill >= 0 && fill <= 0xffffffff
    && (fill >>> 24) === 0xff, 'smallgoal text fill mismatch');
  return `#${(fill & 0xffffff).toString(16).padStart(6, '0')}`;
}
/**
 * Read one goal text from sheet 16 col 0 through the production table reader.
 * @param {ReturnType<typeof parseRoP6Tables>} tables
 * @param {Map<number, string>} cache
 * @param {number} idx
 * @returns {string}
 */
function goalText(tables, cache, idx) {
  if (!cache.has(idx)) {
    const text = getRoP6Text(tables, getRoP6Cell(tables, TEXT_SET, idx, 0));
    check(typeof text === 'string' && text.length > 0, 'smallgoal text mismatch');
    cache.set(idx, text);
  }
  const cached = cache.get(idx);
  check(typeof cached === 'string' && cached.length > 0, 'smallgoal text mismatch');
  return cached;
}
/**
 * Validate one flat tick row before it reaches the painter.
 * @param {any} row
 * @param {string} label
 * @returns {void}
 */
function checkRow(row, label) {
  check(Boolean(row) && typeof row === 'object', `${label} row mismatch`);
  check(Number.isInteger(row.idx) && row.idx >= 0, `${label} row idx mismatch`);
  check(typeof row.text === 'string' && row.text.length > 0, `${label} row text mismatch`);
  check(typeof row.complete === 'boolean', `${label} row complete mismatch`);
  check(Number.isInteger(row.left) && Number.isInteger(row.top)
    && Number.isInteger(row.width) && row.width > 0, `${label} row rect mismatch`);
  check(Number.isInteger(row.alpha) && row.alpha >= 0 && row.alpha <= 100, `${label} row alpha mismatch`);
  check(Number.isInteger(row.strike) && row.strike >= 0, `${label} row strike mismatch`);
}
/** @returns {Promise<any>} Shared tables and sprite assets for all runs. */
async function loadSharedState() {
  const tables = parseRoP6Tables(readAsset('blobs', 'xlsx.png', 'container.bin'));
  const parsed = parseRoP6SpriteSet(readAsset('blobs', 'sprite.png', `1_${ICON_SET}.bin`), ICON_SET);
  check(parsed.header.setNo === ICON_SET, 'smallgoal sprite set mismatch');
  const imageSetNo = parsed.header.imageSetNo;
  check(Number.isInteger(imageSetNo) && imageSetNo >= 0, 'smallgoal sprite image set mismatch');
  /** @type {Map<string, number>} */
  const needed = new Map();
  for (const dataIdx of [0, 1]) {
    const data = parsed.spriteDatas[dataIdx];
    check(Boolean(data) && Array.isArray(data.cuts) && data.cuts.length > 0, 'smallgoal sprite data mismatch');
    for (const cut of data.cuts) {
      const frame = parsed.frames[cut.frame];
      check(Boolean(frame) && Array.isArray(frame.parts), 'smallgoal sprite frame mismatch');
      for (const part of frame.parts) {
        check(Number.isInteger(part.image) && part.image >= 0, 'smallgoal sprite part mismatch');
        needed.set(`${imageSetNo}/${part.image}`, part.image);
      }
    }
  }
  const partCounts = [0, 1].map((dataIdx) => {
    const info = roP6CutParts(parsed, dataIdx, 0);
    check(Array.isArray(info.parts) && info.parts.length > 0, 'smallgoal sprite parts mismatch');
    return info.parts.length;
  });
  const loader = createRop6AssetLoader({
    fetchBytes: async (rel) => readAsset(rel),
    manifest: JSON.parse(new TextDecoder().decode(readAsset('manifest.json'))),
    bypassHot: true,
  });
  /** @type {Map<string, {w: number, h: number}>} */
  const images = new Map();
  for (const img of needed.values()) {
    const loaded = await loader.loadImage(imageSetNo, img);
    check(Number.isInteger(loaded.w) && loaded.w > 0 && Number.isInteger(loaded.h)
      && loaded.h > 0 && Boolean(loaded.rgba) && loaded.rgba.length === loaded.w * loaded.h * 4,
    'smallgoal sprite image mismatch');
    images.set(`${imageSetNo}/${img}`, { w: loaded.w, h: loaded.h });
  }
  return { tables, parsed, imageSetNo, images, partCounts,
    sets: new Map([[ICON_SET, parsed]]) };
}
/**
 * Create one recording host over the shared caches.
 * @param {any} shared
 * @returns {{rec: any, host: any}}
 */
function createRun(shared) {
  const canvas = { width: 1280, height: 768 };
  const rec = { ops: [], stack: [], alpha: 1, fillStyle: '' };
  const ctx = {
    canvas,
    get globalAlpha() { return rec.alpha; },
    set globalAlpha(value) {
      check(Number.isFinite(value) && value >= 0 && value <= 1, 'smallgoal alpha mismatch');
      rec.alpha = value;
    },
    get fillStyle() { return rec.fillStyle; },
    set fillStyle(value) {
      check(typeof value === 'string', 'smallgoal fill style mismatch');
      rec.fillStyle = value;
    },
    save() { rec.stack.push({ alpha: rec.alpha, fillStyle: rec.fillStyle }); },
    restore() {
      const prev = rec.stack.pop();
      check(Boolean(prev), 'smallgoal ctx restore without save');
      rec.alpha = prev.alpha;
      rec.fillStyle = prev.fillStyle;
    },
    setTransform(...args) {
      check(args.length === 6 && args.every((value, index) => value === IDENTITY[index]),
        'smallgoal transform mismatch');
    },
    fillRect(x, y, w, h) {
      check(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && w > 0
        && Number.isInteger(h) && h > 0, 'smallgoal fill rect mismatch');
      check(/^#[0-9a-f]{6}$/.test(rec.fillStyle), 'smallgoal fill color mismatch');
      rec.ops.push(['rect', x, y, w, h, rec.fillStyle, alphaByteFraction(rec.alpha)]);
    },
  };
  /**
   * Record one text draw in normalized trace form.
   * @param {any} spec
   * @returns {null}
   */
  const drawText = (spec) => {
    check(Boolean(spec) && typeof spec === 'object', 'smallgoal text spec mismatch');
    const { slot, text, x, y, w, h, align, fill, alpha } = spec;
    check(Number.isInteger(slot) && slot >= 0 && typeof text === 'string' && text.length > 0,
      'smallgoal text content mismatch');
    check(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && w > 0
      && Number.isInteger(h) && h > 0 && Number.isInteger(align), 'smallgoal text rect mismatch');
    rec.ops.push(['text', x, y, w, h, text, slot, align, colorHex(fill), alphaBytePercent(alpha)]);
    return null;
  };
  /**
   * Expand one steady sprite blit into its frame parts.
   * @param {any[]} slots
   * @param {number} state
   * @param {any} origin
   * @param {number} tick
   * @returns {string}
   */
  const blitSteady = (slots, state, origin, tick) => {
    check(Array.isArray(slots) && slots.length > 0 && Number.isInteger(state)
      && state >= 0 && state < slots.length, 'smallgoal sprite slot mismatch');
    check(Boolean(origin) && Number.isInteger(origin.x) && Number.isInteger(origin.y)
      && Number.isInteger(origin.w) && origin.w > 0 && Number.isInteger(origin.h) && origin.h > 0,
    'smallgoal sprite origin mismatch');
    check(Number.isInteger(tick) && tick >= 0, 'smallgoal sprite tick mismatch');
    const slot = slots[state];
    check(Boolean(slot) && slot.set === ICON_SET && Number.isInteger(slot.data) && slot.data >= 0,
      'smallgoal sprite slot mismatch');
    const cutInfo = roP6CutParts(shared.parsed, slot.data, tick);
    const plan = planRoP6Frame({
      slots, state, cutIdx: cutInfo.cut, sets: shared.sets,
      dims: (setNo, img) => {
        check(setNo === ICON_SET, 'smallgoal sprite dims set mismatch');
        const dim = shared.images.get(`${shared.imageSetNo}/${img}`);
        return dim ? { w: dim.w, h: dim.h } : null;
      },
      x: origin.x, y: origin.y,
    });
    check(Boolean(plan) && plan.set === slot.set && plan.data === slot.data
      && plan.cutIdx === cutInfo.cut && Boolean(plan.frame)
      && Array.isArray(plan.frame.parts) && plan.frame.parts.length > 0,
    'smallgoal sprite plan mismatch');
    for (const part of plan.frame.parts) {
      check(Number.isInteger(part.x) && Number.isInteger(part.y)
        && Number.isInteger(part.imgW) && part.imgW > 0
        && Number.isInteger(part.imgH) && part.imgH > 0, 'smallgoal sprite part mismatch');
      const fxAlpha = part.fx ? part.fx.alpha : 100;
      check(Number.isInteger(fxAlpha) && fxAlpha >= 0 && fxAlpha <= 100, 'smallgoal sprite alpha mismatch');
      const alpha = alphaByteFraction(rec.alpha * (fxAlpha / 100));
      rec.ops.push(['sprite', slot.set, slot.data, cutInfo.cut,
        part.x, part.y, part.imgW, part.imgH, alpha]);
    }
    return 'ready';
  };
  const host = { ctx2d: ctx, canvas, drawText, blitSteady };
  return { rec, host };
}
/**
 * Build the seven ordered small goal traces on fresh models and hosts.
 * @returns {Promise<{format: string, runs: SmallGoalRun[]}>}
 */
export async function buildSmallGoalReview() {
  const shared = await loadSharedState();
  /** @type {Map<number, string>} */
  const textCache = new Map();
  /** @type {SmallGoalRun[]} */
  const runs = [];
  for (let runIndex = 0; runIndex < SCHEDULES.length; runIndex += 1) {
    const schedule = SCHEDULES[runIndex];
    check(Boolean(schedule), 'smallgoal schedule mismatch');
    const label = `smallgoal run ${runIndex + 1}`;
    const model = createRop6SmallGoals();
    check(Boolean(model) && typeof model.enqueue === 'function' && typeof model.tick === 'function',
      `${label} model mismatch`);
    const { rec, host } = createRun(shared);
    /** @type {any[][]} */
    const frames = [];
    let opsTotal = 0;
    for (let age = 0; age < schedule.ticks; age += 1) {
      rec.ops = [];
      for (const event of schedule.events) {
        if (event[0] !== age) continue;
        model.enqueue({ idx: event[1], text: goalText(shared.tables, textCache, event[1]),
          width: schedule.width, complete: event[2] === 1 });
      }
      const rows = model.tick();
      check(Array.isArray(rows), `${label} age ${age} rows mismatch`);
      for (const row of rows) checkRow(row, `${label} age ${age}`);
      paintRop6SmallGoals(host, rows);
      check(rec.stack.length === 0 && rec.alpha === 1, `${label} age ${age} ctx state mismatch`);
      const expected = rows.reduce((sum, row) => sum + 2
        + (row.strike > 0 ? 1 : 0) + shared.partCounts[row.complete ? 0 : 1], 0);
      check(rec.ops.length === expected, `${label} age ${age} ops missing`);
      frames.push(rec.ops);
      opsTotal += rec.ops.length;
    }
    check(frames.length === schedule.ticks, `${label} frame count mismatch`);
    check(frames[frames.length - 1].length === 0, `${label} terminal frame mismatch`);
    check(opsTotal === schedule.ops, `${label} ops total mismatch`);
    runs.push({
      events: schedule.events.map((event) =>
        /** @type {[number, number, number]} */ ([event[0], event[1], event[2]])),
      width: schedule.width, frames,
    });
  }
  check(runs.length === 7, 'smallgoal run count mismatch');
  check(runs.reduce((sum, run) => sum + run.frames.length, 0) === 1020, 'smallgoal frame total mismatch');
  const opsGrand = runs.reduce((sum, run) => sum
    + run.frames.reduce((inner, frame) => inner + frame.length, 0), 0);
  check(opsGrand === 4434, 'smallgoal ops grand total mismatch');
  return { format: 'rop6-smallgoal-traces-v1', runs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.stdout.write(`${JSON.stringify(await buildSmallGoalReview())}\n`);
}
