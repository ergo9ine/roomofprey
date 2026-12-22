#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 paired banner and item popup overlay traces.
 * Importing this module runs nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6Tables } from '../../src/packs/rop6/core/tables.js';
import { parseRoP6Form } from '../../src/packs/rop6/ui/forms.js';
import { rop6MissionLocationForField } from '../../src/packs/rop6/ui/mission.js';
import { createRop6AssetLoader } from '../../src/packs/rop6/resources/assets.js';
import { parseRoP6SpriteSet } from '../../src/packs/rop6/render/sprite.js';
import { roP6CutParts } from '../../src/packs/rop6/render/spritestate.js';
import { createRop6HostState } from '../../src/packs/rop6/host/state.js';
import { createRop6OverlaysHost } from '../../src/packs/rop6/host/overlays.js';

/** @typedef {{form: number, flag: number, taps: Array<[number, number]>, frames: number}} OverlaySchedule */

/**
 * @param {number} form
 * @param {number} flag
 * @param {Array<[number, number]>} taps
 * @param {number} frames
 * @returns {OverlaySchedule}
 */
function schedule(form, flag, taps, frames) {
  return Object.freeze({ form, flag, taps, frames });
}

const TICK_OFFSET = 780;
const GOAL_IDX = 7;
const ITEM_IDX = 1;
const ICON_SET = 51;
const ICON_IMG = 0;
const IDENTITY = Object.freeze([1, 0, 0, 1, 0, 0]);
const SCHEDULES = Object.freeze([
  schedule(6, 0, [], 66),
  schedule(6, 1, [], 66),
  schedule(15, 0, [[35, 37]], 62),
  schedule(15, 1, [[35, 37]], 62),
  schedule(15, 0, [[5, 7], [19, 25], [35, 37]], 62),
  schedule(15, 1, [[5, 7], [19, 25], [35, 37]], 62),
]);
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
/** @param {number} alpha @returns {number} Percent alpha as a byte value with half values rounded up. */
function alphaBytePercent(alpha) {
  check(Number.isInteger(alpha) && alpha >= 0 && alpha <= 100, 'overlay text alpha mismatch');
  return Math.floor((alpha * 255 + 50) / 100);
}
/** @param {number} fraction @returns {number} Fractional alpha as a byte value with half values rounded up. */
function alphaByteFraction(fraction) {
  check(fraction >= 0 && fraction <= 1, 'overlay alpha mismatch');
  const value = Math.floor(fraction * 255 + 0.5 + 0.000000001);
  check(value >= 0 && value <= 255, 'overlay alpha byte mismatch');
  return value;
}
/** @param {any} shared @returns {any} One fresh recording host over the shared caches. */
function createRun(shared) {
  const hostState = createRop6HostState();
  const canvas = { dataset: {}, width: 1280, height: 768 };
  const rec = { layers: [], stack: [], clip: [0, 0, 1280, 768], pending: null,
    alpha: 1, fillStyle: '', closeCount: 0 };
  const ctx = {
    canvas,
    get globalAlpha() { return rec.alpha; },
    set globalAlpha(value) { check(value >= 0 && value <= 1, 'overlay alpha mismatch'); rec.alpha = value; },
    get globalCompositeOperation() { return 'source-over'; },
    set globalCompositeOperation(value) { check(value === 'source-over', 'overlay blend mismatch'); },
    get fillStyle() { return rec.fillStyle; },
    set fillStyle(value) { check(typeof value === 'string', 'overlay fill style mismatch'); rec.fillStyle = value; },
    save() { rec.stack.push({ clip: [...rec.clip], alpha: rec.alpha, fillStyle: rec.fillStyle }); },
    restore() {
      const prev = rec.stack.pop();
      check(Boolean(prev), 'overlay ctx restore without save');
      rec.clip = prev.clip;
      rec.alpha = prev.alpha;
      rec.fillStyle = prev.fillStyle;
    },
    beginPath() { rec.pending = null; },
    rect(x, y, w, h) {
      check(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && w > 0
        && Number.isInteger(h) && h > 0, 'overlay clip rect mismatch');
      rec.pending = [x, y, w, h];
    },
    clip() {
      check(Array.isArray(rec.pending), 'overlay clip without rect');
      const [x, y, w, h] = rec.pending;
      rec.pending = null;
      const x0 = Math.max(rec.clip[0], x); const y0 = Math.max(rec.clip[1], y);
      const x1 = Math.min(rec.clip[0] + rec.clip[2], x + w); const y1 = Math.min(rec.clip[1] + rec.clip[3], y + h);
      check(x1 > x0 && y1 > y0, 'overlay clip is empty');
      rec.clip = [x0, y0, x1 - x0, y1 - y0];
    },
    setTransform(...args) {
      check(args.length === 6 && args.every((value, index) => value === IDENTITY[index]),
        'overlay transform mismatch');
    },
    fillRect(x, y, w, h) {
      check(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && w > 0
        && Number.isInteger(h) && h > 0, 'overlay fill rect mismatch');
      const match = /^rgba\(0,0,0,([0-9]*\.?[0-9]+)\)$/.exec(rec.fillStyle);
      check(Boolean(match), 'overlay fill is not a black dim');
      rec.layers.push(['d', x, y, w, h, alphaByteFraction(Number(match[1]))]);
    },
    drawImage(...args) {
      check(args.length === 5, 'overlay image draw shape mismatch');
      const [image, x, y, w, h] = args;
      check(Boolean(image) && image.rgba === shared.icon.rgba && (image.width ?? image.w) === shared.icon.w
        && (image.height ?? image.h) === shared.icon.h, 'overlay image draw is not the loaded icon');
      check(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && w > 0
        && Number.isInteger(h) && h > 0, 'overlay image rect mismatch');
      rec.layers.push(['i', ICON_SET, ICON_IMG, x, y, w, h, alphaByteFraction(rec.alpha), [...rec.clip]]);
    },
  };
  const ui = {
    canvas,
    ctx2d: ctx,
    paintCtx: () => ctx,
    fetchForm: shared.fetchForm,
    infoBytes: () => shared.infoBytes,
    ensureSprite: shared.ensureSprite,
    ensureImage: (set, img) => {
      check(set === ICON_SET && img === ICON_IMG, 'overlay image request mismatch');
      return shared.iconRec;
    },
    images: shared.images,
    spriteSetsToParsed: () => new Map([...shared.sprites]
      .filter(([, spriteRec]) => spriteRec.st === 'ready').map(([setNo, spriteRec]) => [setNo, spriteRec.parsed])),
    imageSetOfSprite: (setNo) => shared.ensureSprite(setNo).parsed.header.imageSetNo,
    tables: () => shared.tables,
    drawText(spec) {
      check(Boolean(spec) && typeof spec === 'object', 'overlay text spec mismatch');
      const { slot, text, x, y, w, align, alpha } = spec;
      check(Number.isInteger(slot) && slot >= 0 && typeof text === 'string' && text.length > 0,
        'overlay text content mismatch');
      check(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && w > 0
        && Number.isInteger(align), 'overlay text rect mismatch');
      rec.layers.push(['t', slot, text, x, y, w, align, alphaBytePercent(alpha)]);
      return null;
    },
    blitSteady(slots, state, origin, tick) {
      check(Array.isArray(slots) && slots.length > 0 && Number.isInteger(state) && state >= 0
        && state < slots.length, 'overlay sprite slot mismatch');
      check(Boolean(origin) && Number.isInteger(origin.x) && Number.isInteger(origin.y)
        && Number.isInteger(tick) && tick >= 0, 'overlay sprite draw mismatch');
      const slot = slots[state];
      check(Boolean(slot) && Number.isInteger(slot.set) && slot.set >= 0 && slot.set !== 0xffff
        && Number.isInteger(slot.data) && slot.data >= 0 && slot.data !== 0xffff, 'overlay sprite slot mismatch');
      const cutInfo = roP6CutParts(shared.ensureSprite(slot.set).parsed, slot.data, tick);
      const images = cutInfo.parts.map((part) => part.image);
      check(images.every((img) => Number.isInteger(img) && img >= 0), 'overlay sprite part mismatch');
      if (images.length === 0) return 'ready';
      const clip = [...rec.clip];
      const last = rec.layers[rec.layers.length - 1];
      if (last && last[0] === 's' && last[1] === slot.set && last[2] === slot.data
        && last[3] === cutInfo.cut && last[4].every((value, index) => value === clip[index])) {
        last[5].push(...images);
      } else {
        rec.layers.push(['s', slot.set, slot.data, cutInfo.cut, clip, images]);
      }
      return 'ready';
    },
  };
  const h = {
    hostState,
    canvas,
    surface: canvas,
    boot: { tables: shared.tables },
    tkRun: TICK_OFFSET,
    design: { w: 1280, h: 768 },
    rop6DpCss: { w: 1280, h: 768 },
    assetsHost: { infoBytes: shared.infoBytes },
    rop6FetchForm: shared.fetchForm,
    rop6DsSet: (key, value) => { canvas.dataset[key] = value; },
    rop6UiArtHost: () => ui,
    rop6CeMissionLocationText: () => shared.locationText,
    toolsHost: () => ({}),
    mode: 'play',
    play: { events: () => [], waits: () => [], closePopup: () => { rec.closeCount += 1; } },
  };
  return { canvas, rec, h, ov: hostState.overlays, oh: createRop6OverlaysHost(h) };
}
/** @returns {Promise<any>} Shared local assets and caches for all six fresh host runs. */
async function loadSharedState() {
  const tables = parseRoP6Tables(readAsset('blobs', 'xlsx.png', 'container.bin'));
  const infoBytes = readAsset('blobs', 'gameui.png', '0.bin');
  const locationText = rop6MissionLocationForField(
    readAsset('blobs', 'slm.png', '1_1.bin'), readAsset('blobs', 'slm.png', '0.bin'));
  check(typeof locationText === 'string' && locationText.length > 0, 'overlay location text mismatch');
  const forms = new Map();
  const fetchForm = (index) => {
    check(Number.isInteger(index) && index >= 0, 'overlay form index mismatch');
    if (!forms.has(index)) {
      const bytes = readAsset('blobs', 'gameui.png', `1_${index}.bin`);
      forms.set(index, { st: 'ready', bytes, form: parseRoP6Form(bytes, { formIndex: index }) });
    }
    return forms.get(index);
  };
  const sprites = new Map();
  const ensureSprite = (setNo) => {
    check(Number.isInteger(setNo) && setNo >= 0 && setNo !== 0xffff, 'overlay sprite set mismatch');
    if (!sprites.has(setNo)) {
      const parsed = parseRoP6SpriteSet(readAsset('blobs', 'sprite.png', `1_${setNo}.bin`), setNo);
      sprites.set(setNo, { st: 'ready', parsed });
    }
    return sprites.get(setNo);
  };
  const loader = createRop6AssetLoader({
    fetchBytes: async (rel) => readAsset(rel),
    manifest: JSON.parse(new TextDecoder().decode(readAsset('manifest.json'))),
    bypassHot: true,
  });
  const loaded = await loader.loadImage(ICON_SET, ICON_IMG);
  check(Boolean(loaded) && Number.isInteger(loaded.w) && loaded.w > 0 && Number.isInteger(loaded.h)
    && loaded.h > 0 && Boolean(loaded.rgba) && loaded.rgba.length === loaded.w * loaded.h * 4,
    'overlay icon image mismatch');
  const iconRec = { st: 'ready', im: { w: loaded.w, h: loaded.h, rgba: loaded.rgba } };
  const icon = { set: ICON_SET, img: ICON_IMG, w: loaded.w, h: loaded.h, rgba: loaded.rgba };
  return { tables, infoBytes, locationText, fetchForm, ensureSprite, iconRec, icon, sprites,
    images: new Map([[`${ICON_SET}/${ICON_IMG}`, iconRec]]) };
}
/** @param {any} shared @param {OverlaySchedule} schedule @returns {any} One fresh host run for a single schedule. */
function buildRun(shared, schedule) {
  const label = `overlay run form ${schedule.form} flag ${schedule.flag} taps ${JSON.stringify(schedule.taps)}`;
  const { canvas, rec, h, ov, oh } = createRun(shared);
  const ensured = schedule.form === 6
    ? oh.bannerEnsure(GOAL_IDX, schedule.flag)
    : oh.itemPopEnsure(ITEM_IDX, schedule.flag);
  check(ensured === true, `${label} ensure was refused`);
  const modelOf = () => (schedule.form === 6 ? ov.banner?.banner : ov.itempop?.pop) ?? null;
  check(Boolean(modelOf()), `${label} model is missing`);
  const tapsAt = new Map();
  schedule.taps.forEach(([press, release], index) => {
    tapsAt.set(press, ['press', 'itempop-press']);
    tapsAt.set(release, ['release', index === schedule.taps.length - 1 ? 'itempop-close' : 'itempop-wait']);
  });
  const frames = [];
  for (let age = 0; age < schedule.frames; age += 1) {
    rec.layers = [];
    if (age > 0) {
      const tap = tapsAt.get(age);
      if (tap) {
        const out = oh.itemPopTap(640, 400, tap[0]);
        check(Boolean(out) && out.k === tap[1], `${label} age ${age} tap mismatch`);
      }
      h.tkRun += 1;
      oh.surfacesFrame();
    }
    oh.txtOverlays();
    check(rec.stack.length === 0 && rec.pending === null && rec.alpha === 1
      && rec.clip.every((value, index) => value === [0, 0, 1280, 768][index]),
    `${label} age ${age} ctx state mismatch`);
    const key = schedule.form === 6 ? 'rop6TxtBanner' : 'rop6TxtItemPop';
    check(canvas.dataset[key] !== 'refused', `${label} age ${age} paint was refused`);
    const layers = rec.layers;
    const model = modelOf();
    if (age === 0 || !model) {
      check(age === 0 || age === schedule.frames - 1, `${label} age ${age} removal mismatch`);
      check(layers.length === 0, `${label} age ${age} empty frame drew layers`);
      frames.push([null, null, null, layers]);
    } else {
      const counter = schedule.form === 6 ? model.ticks : null;
      check(Number.isInteger(model.state) && model.state >= 0 && model.state <= 2
        && Number.isInteger(model.alpha) && model.alpha >= 0 && model.alpha <= 100
        && (schedule.form !== 6 || Number.isInteger(counter)), `${label} age ${age} model mismatch`);
      check(layers.length > 0, `${label} age ${age} live frame drew nothing`);
      frames.push([model.state, model.alpha, counter, layers]);
    }
  }
  check(!modelOf(), `${label} owner survived the terminal frame`);
  check(rec.closeCount === (schedule.form === 6 ? 0 : 1), `${label} close count mismatch`);
  return { form: schedule.form, flag: schedule.flag, taps: schedule.taps.map((pair) => [...pair]), frames };
}
/**
 * Build the six ordered paired overlay traces on independent fresh hosts.
 * @returns {Promise<{format: string, runs: any[]}>}
 */
export async function buildOverlayReview() {
  const shared = await loadSharedState();
  const runs = SCHEDULES.map((schedule) => buildRun(shared, schedule));
  check(runs.length === 6, 'overlay run count mismatch');
  check(runs.reduce((sum, run) => sum + run.frames.length, 0) === 380, 'overlay frame total mismatch');
  return { format: 'rop6-overlay-traces-v1', runs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.stdout.write(`${JSON.stringify(await buildOverlayReview())}\n`);
}
