// @ts-check
/**
 * Production Form 36 tutorial painter for the tutorial review.
 * Importing this module runs nothing.
 */
import { ROP6_TUTORIAL_RELEASE_AGE } from '../../src/packs/rop6/core/tutorial-clock.js';
import { createRop6TutorialPresenter } from '../../src/packs/rop6/host/tutorial.js';
import { paintRop6TutorialOverlay } from '../../src/packs/rop6/render/play-overlay.js';
import { createRop6AssetLoader } from '../../src/packs/rop6/resources/assets.js';
import { parseRoP6Form } from '../../src/packs/rop6/ui/forms.js';
/** @typedef {[number, number, number, number, number, string]} TutorialPaint */
/** @typedef {[number, number, number, number, number, number, string]} TutorialSpritePaint */
/** @typedef {{ink: number, status: string}} CashHelpPaintResult */
/** @typedef {{release: (tick: number) => boolean, paint: (host: any, tick: number) => CashHelpPaintResult}} CashHelpController */
const TAG_SET = 478, FORM_INDEX = 35;
const TICK_OFFSET = 333;
const IDENTITY = Object.freeze([1, 0, 0, 1, 0, 0]);
/** @param {boolean} ok @param {string} message @returns {void} */
function check(ok, message) {
  if (!ok) throw new Error(message);
}
/**
 * Create a painter over ready sprite sets and production-decoded images.
 * @param {(...parts: string[]) => Uint8Array} readAsset
 * @param {Map<number, any>} spriteSets
 * @returns {Promise<{
 *   prepare: (bodySet: number) => Promise<void>,
 *   record: (row: any, release: number | null, ticks: number) => TutorialPaint[][],
 *   recordController: (
 *     controller: CashHelpController | null,
 *     release: number | null,
 *     ticks: number,
 *     onTick?: ((tick: number) => void) | null,
 *   ) => TutorialPaint[][],
 *   recordControllerSprites: (
 *     controller: CashHelpController | null,
 *     releases: number[],
 *     ticks: number,
 *     onTick?: ((tick: number) => void) | null,
 *   ) => TutorialSpritePaint[][],
 * }>}
 */
export async function createTutorialPainter(readAsset, spriteSets) {
  check(typeof readAsset === 'function' && spriteSets instanceof Map, 'tutorial painter inputs are invalid');
  const loader = createRop6AssetLoader({
    fetchBytes: async (rel) => readAsset(rel),
    manifest: JSON.parse(new TextDecoder().decode(readAsset('manifest.json'))),
    bypassHot: true,
  });
  const formBytes = readAsset('blobs', 'gameui.png', '1_35.bin'), infoBytes = readAsset('blobs', 'gameui.png', '0.bin');
  const formRec = { st: 'ready', form: parseRoP6Form(formBytes, { formIndex: FORM_INDEX }), bytes: formBytes };
  const images = new Map();
  const paintState = { alpha: 1, blend: 'source-over', stack: [], current: [], spriteCurrent: [] };
  const spriteByImageSet = new Map();
  const imageSetByRgba = new Map();
  const ctx = {
    get globalAlpha() { return paintState.alpha; },
    set globalAlpha(value) { paintState.alpha = value; },
    get globalCompositeOperation() { return paintState.blend; },
    set globalCompositeOperation(value) { paintState.blend = value; },
    setTransform(...args) { check(args.length === IDENTITY.length && args.every((value, index) => value === IDENTITY[index]), 'unknown tutorial transform'); },
    translate() { check(false, 'unknown tutorial transform'); },
    scale() { check(false, 'unknown tutorial transform'); },
    save() { paintState.stack.push([paintState.alpha, paintState.blend]); },
    restore() {
      const prev = paintState.stack.pop();
      check(Boolean(prev), 'tutorial paint restore without save');
      paintState.alpha = prev[0];
      paintState.blend = prev[1];
    },
    drawImage(...args) {
      const [image, x, y, w, h] = args;
      check(args.length === 5 && Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && w > 0 && Number.isInteger(h) && h > 0, 'tutorial draw shape mismatch');
      check(Boolean(image) && typeof image === 'object' && image.width === w && image.height === h && image.rgba && image.rgba.length === w * h * 4, 'tutorial draw image mismatch');
      const alpha = Math.round(paintState.alpha * 255 + 0.00001);
      check(Number.isInteger(alpha) && alpha >= 1 && alpha <= 255 && paintState.blend === 'source-over', 'tutorial draw alpha or blend mismatch');
      paintState.current.push([x, y, w, h, alpha, paintState.blend]);
      const imageSetNo = imageSetByRgba.get(image.rgba);
      const spriteSetNo = imageSetNo === undefined ? null : spriteByImageSet.get(imageSetNo) ?? null;
      paintState.spriteCurrent.push([spriteSetNo, x, y, w, h, alpha, paintState.blend]);
    },
  };
  const parsedOf = (set) => { const parsed = spriteSets.get(set); check(Boolean(parsed), 'tutorial sprite set is missing'); return parsed; };
  const host = {
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    fetchForm: (index) => { check(index === FORM_INDEX, 'tutorial form index mismatch'); return formRec; },
    infoBytes: () => infoBytes,
    paintCtx: () => ctx,
    images,
    spriteSetsToParsed: () => spriteSets,
    imageSetOfSprite: (set) => parsedOf(set).header.imageSetNo,
    ensureSprite: (set) => ({ st: 'ready', parsed: parsedOf(set) }),
    ensureImage: (set, img) => { const rec = images.get(`${set}/${img}`); check(Boolean(rec), 'tutorial image is not prepared'); return rec; },
  };
  /** @param {number} bodySet @returns {Promise<void>} */
  async function prepare(bodySet) {
    check(Number.isInteger(bodySet) && bodySet >= 0, 'tutorial body set is invalid');
    const needed = new Map();
    for (const setNo of [...new Set([bodySet, TAG_SET])]) {
      const parsed = parsedOf(setNo);
      const imageSetNo = parsed.header.imageSetNo;
      check(Number.isInteger(imageSetNo) && imageSetNo >= 0, 'tutorial image set is invalid');
      const priorSprite = spriteByImageSet.get(imageSetNo);
      if (priorSprite === undefined) spriteByImageSet.set(imageSetNo, setNo);
      else if (priorSprite !== setNo) spriteByImageSet.set(imageSetNo, null);
      for (const data of parsed.spriteDatas) {
        check(Boolean(data) && Array.isArray(data.cuts), 'tutorial sprite data mismatch');
        for (const cut of data.cuts) {
          const frame = parsed.frames[cut.frame];
          check(Boolean(frame) && Array.isArray(frame.parts), 'tutorial sprite frame mismatch');
          for (const part of frame.parts) {
            check(Number.isInteger(part.image) && part.image >= 0, 'tutorial sprite part image is invalid');
            needed.set(`${imageSetNo}/${part.image}`, [imageSetNo, part.image]);
          }
        }
      }
    }
    const tagImageSetNo = parsedOf(TAG_SET).header.imageSetNo;
    needed.set(`${tagImageSetNo}/0`, [tagImageSetNo, 0]);
    for (const [imageSetNo, img] of needed.values()) {
      const key = `${imageSetNo}/${img}`;
      if (images.has(key)) continue;
      const loaded = await loader.loadImage(imageSetNo, img);
      check(Number.isInteger(loaded.w) && loaded.w > 0 && Number.isInteger(loaded.h) && loaded.h > 0 && Boolean(loaded.rgba) && loaded.rgba.length === loaded.w * loaded.h * 4, 'tutorial image mismatch');
      images.set(key, { st: 'ready', im: { w: loaded.w, h: loaded.h, rgba: loaded.rgba } });
      imageSetByRgba.set(loaded.rgba, imageSetNo);
    }
  }
  /** @param {any} row @param {number | null} release @param {number} ticks @returns {TutorialPaint[][]} */
  function record(row, release, ticks) {
    check(Boolean(row) && Number.isInteger(row.id) && Array.isArray(row.steps), 'tutorial row is invalid');
    check(release === null || (Number.isInteger(release) && release >= 0), 'tutorial release is invalid');
    check(Number.isInteger(ticks) && ticks > 0, 'tutorial tick count is invalid');
    const tut = { ...row, shown: true, step: 0, source: row.id === 22 ? 'timer' : row.id < 20 ? 'talent' : 'op240' };
    const presenter = createRop6TutorialPresenter();
    const play = {};
    const paints = [];
    let dismissed = false;
    for (let age = 0; age < ticks; age += 1) {
      const tick = age + TICK_OFFSET;
      paintState.current = [];
      paintState.spriteCurrent = [];
      if (age === release) check(presenter.release(play, { ...tut }, tick), 'tutorial release was refused');
      const ready = presenter.present(play, { ...tut }, tick, (frame) => {
        check(Boolean(frame), 'tutorial frame is missing');
        const drawn = paintRop6TutorialOverlay(host, tut, tick, frame);
        check(drawn === paintState.current.length, 'tutorial paint count mismatch');
        return drawn;
      });
      check(paintState.stack.length === 0, 'tutorial paint stack is unbalanced');
      if (ready) { check(!dismissed, 'tutorial dismissal repeated'); dismissed = true; }
      paints.push(paintState.current);
    }
    const expectedDismissed = release !== null && release >= ROP6_TUTORIAL_RELEASE_AGE;
    check(dismissed === expectedDismissed, 'tutorial dismissal mismatch');
    return paints;
  }
  /**
   * Record paints from a real tutorial controller.
   * A null controller yields blank ticks and receives no release.
   * Each named release runs immediately before painting that tick.
   * Controller ticks start at zero so the caller index matches the paint tick.
   * Sprite mode prefixes each draw with the prepared sprite set of its image.
   * @param {CashHelpController | null} controller
   * @param {Set<number>} releases
   * @param {number} ticks
   * @param {((tick: number) => void) | null} onTick
   * @param {boolean} sprites
   * @returns {Array<Array<unknown>>}
   */
  function recordControllerRun(controller, releases, ticks, onTick, sprites) {
    const shaped = controller === null || (Boolean(controller)
      && typeof controller.release === 'function' && typeof controller.paint === 'function');
    check(shaped, 'tutorial controller is invalid');
    check([...releases].every((release) => Number.isInteger(release) && release >= 0), 'tutorial release is invalid');
    check(controller !== null || releases.size === 0, 'tutorial release needs a controller');
    check(Number.isInteger(ticks) && ticks > 0
      && [...releases].every((release) => release < ticks), 'tutorial tick count is invalid');
    check(onTick === null || typeof onTick === 'function', 'tutorial tick hook is invalid');
    const paints = [];
    for (let tick = 0; tick < ticks; tick += 1) {
      if (onTick) onTick(tick);
      paintState.current = [];
      paintState.spriteCurrent = [];
      if (controller !== null) {
        if (releases.has(tick)) check(controller.release(tick), 'tutorial release was refused');
        const result = controller.paint(host, tick);
        check(Boolean(result) && Number.isInteger(result.ink) && result.ink >= 0
          && typeof result.status === 'string' && result.status.length > 0, 'tutorial paint result is invalid');
        check(result.ink === paintState.current.length, 'tutorial paint ink mismatch');
      }
      check(paintState.stack.length === 0, 'tutorial paint stack is unbalanced');
      if (sprites) {
        check(paintState.spriteCurrent.length === paintState.current.length,
          'tutorial sprite paint count mismatch');
        for (const draw of paintState.spriteCurrent) {
          check(Number.isInteger(draw[0]), 'tutorial sprite paint set is unmapped');
        }
        paints.push(paintState.spriteCurrent);
      } else {
        paints.push(paintState.current);
      }
    }
    return paints;
  }
  /**
   * Record paints from a real tutorial controller with one optional release.
   * @param {CashHelpController | null} controller
   * @param {number | null} release
   * @param {number} ticks
   * @param {((tick: number) => void) | null} [onTick]
   * @returns {TutorialPaint[][]}
   */
  function recordController(controller, release, ticks, onTick = null) {
    const releases = release === null ? new Set() : new Set([release]);
    return /** @type {TutorialPaint[][]} */ (
      recordControllerRun(controller, releases, ticks, onTick, false));
  }
  /**
   * Record paints from a real tutorial controller at several release ticks.
   * Each draw carries the sprite set number resolved through its prepared image set.
   * @param {CashHelpController | null} controller
   * @param {number[]} releases
   * @param {number} ticks
   * @param {((tick: number) => void) | null} [onTick]
   * @returns {TutorialSpritePaint[][]}
   */
  function recordControllerSprites(controller, releases, ticks, onTick = null) {
    check(Array.isArray(releases), 'tutorial releases are invalid');
    return /** @type {TutorialSpritePaint[][]} */ (
      recordControllerRun(controller, new Set(releases), ticks, onTick, true));
  }
  return { prepare, record, recordController, recordControllerSprites };
}
