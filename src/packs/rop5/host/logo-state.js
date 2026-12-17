// @ts-check
/** RoP5 native logo splash (`cGameLogoState 0x156f10`, Draw `0x156ff0..0x157130`).
 *
 * State 1 at boot: substate 0 paints the Kakao splash (yellow `#fff209`
 * field, centre + footer raw images), substate 1 paints the 4:33 Creative
 * Lab splash (`SPRITE_1260:0` / `1261:0`, `IMAGE_1808:0 + 1808:3`, with
 * its blinking-colon cursor) on black, substate 2 repeats it under a black
 * fade-out, then the state is done. Frame thresholds are the table at
 * `0x27d6a4` (`[40, 75, 20]`), each inclusive (`threshold + 1` rendered
 * frames). Art slots are SET_40 row-0 s16 fields with the shipped values
 * as fallbacks when no sheet is supplied.
 */

import { describeRoP5Cut, describeRoP5Frame, paintRoP5Frame } from '../render/sprite.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';

/** Per-substate inclusive frame thresholds (`0x27d6a4`): Kakao, 4:33 splash, fade-out. */
export const ROP5_LOGO_DURATIONS = Object.freeze([40, 75, 20]);

/** Bounded cold-boot readiness wait (ticks): ~6 s at 30 fps. */
export const ROP5_LOGO_ASSET_WAIT_CAP = 180;

/** Shipped SET_40 row-0 logo art slots (`s16` offsets; fallback values). */
export const ROP5_LOGO_ART_DEFAULTS = Object.freeze({
  bigImgSet: 1808, // +0x10c
  smallImgSet: 1809, // +0x110
  imgNoBar: 1, // +0x11a (footer bar)
  imgNoMain: 2, // +0x11e (centre logo)
  bigSprSet: 1260, // +0x82c (4:33 Creative Lab splash sprite set, big UI)
  smallSprSet: 1261, // +0x830 (4:33 Creative Lab splash sprite set, small UI)
});

/** @param {any} rows @returns {DataView | null} */
function rowsView(rows) {
  if (!rows) return null;
  if (rows instanceof DataView) return rows;
  if (ArrayBuffer.isView(rows)) return new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  if (rows instanceof ArrayBuffer) return new DataView(rows);
  if (Array.isArray(rows)) return new DataView(new Uint8Array(rows).buffer);
  return null;
}

/**
 * Read one little-endian s16 from SET_40 row 0, falling back when the sheet
 * is absent or too short for the slot.
 * @param {any} rows raw sheet rows (byte view)
 * @param {number} offset row-0 byte offset
 * @param {number} fallback shipped default
 * @returns {number}
 */
function readS16(rows, offset, fallback) {
  const dv = rowsView(rows);
  if (!dv || offset + 2 > dv.byteLength) return fallback;
  try {
    const value = dv.getInt16(offset, true);
    return Number.isFinite(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Resolve the logo art numbers from `tables.sheets.SET_40` when provided.
 * @param {any} tables parsed xlsx tables (or null)
 * @returns {{bigImgSet:number, smallImgSet:number, imgNoBar:number, imgNoMain:number, bigSprSet:number, smallSprSet:number}}
 */
export function rop5LogoArt(tables) {
  const sheet = tables?.sheets?.SET_40;
  const rows = sheet && typeof sheet === 'object' && 'rows' in sheet ? sheet.rows : (sheet ?? null);
  const d = ROP5_LOGO_ART_DEFAULTS;
  return Object.freeze({
    bigImgSet: readS16(rows, 0x10c, d.bigImgSet),
    smallImgSet: readS16(rows, 0x110, d.smallImgSet),
    imgNoBar: readS16(rows, 0x11a, d.imgNoBar),
    imgNoMain: readS16(rows, 0x11e, d.imgNoMain),
    bigSprSet: readS16(rows, 0x82c, d.bigSprSet),
    smallSprSet: readS16(rows, 0x830, d.smallSprSet),
  });
}

// ---------------------------------------------------------------------------
// logo asset readiness (no blank yellow/black frames on cold network boot)
// ---------------------------------------------------------------------------

/** @param {any} value @returns {boolean} */
function hasOwn(value, key) {
  return Boolean(value) && Object.prototype.hasOwnProperty.call(value, key);
}

/**
 * @param {any} deps
 * @returns {any[]}
 */
function candidateDeps(deps) {
  if (!deps) return [];
  if (typeof deps !== 'object') return [];
  const out = [deps];
  const keys = ['assets', 'artMount', 'mount', 'art', 'assetDeps', 'deps', 'logoAssets'];
  for (const key of keys) {
    const value = deps[key];
    if (value && typeof value === 'object' && value !== deps && !out.includes(value)) out.push(value);
  }
  return out;
}

/**
 * @param {any} target
 * @param {string[]} names
 * @param {any[]} args
 * @returns {{ found: boolean, value: any }}
 */
function firstMethodResult(target, names, args) {
  if (!target || typeof target !== 'object') return { found: false, value: undefined };
  for (const name of names) {
    const fn = target[name];
    if (typeof fn !== 'function') continue;
    try {
      return { found: true, value: fn.apply(target, args) };
    } catch {
      /* expected: readiness probes are fail-soft */
      return { found: true, value: undefined };
    }
  }
  return { found: false, value: undefined };
}

/** @param {any} value @returns {boolean} */
function imageValueReady(value) {
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined) return false;
  if (typeof value === 'object' && 'drawable' in value) {
    if (value.drawable) return true;
    return Number(value.w) > 0 && Number(value.h) > 0;
  }
  return true;
}

/** @param {any} value @returns {boolean} */
function imageSizeReady(value) {
  if (!value || typeof value !== 'object') return false;
  return Number(value.w) > 0 && Number(value.h) > 0;
}

/** @param {number} setNo @param {number} imgNo @returns {string[]} */
function imageKeysOf(setNo, imgNo) {
  return [`${setNo}/${imgNo}`, `${setNo}:${imgNo}`, `${setNo}_${imgNo}`, `${setNo},${imgNo}`];
}

/**
 * @param {any} col
 * @param {string[]} keys
 * @returns {boolean}
 */
function collectionHasKey(col, keys) {
  if (!col) return false;
  if (typeof col.has === 'function') {
    for (const key of keys) {
      try {
        if (col.has(key)) return true;
      } catch {
        /* expected: wrong key shape collection is a miss */
      }
    }
    return false;
  }
  if (typeof col === 'object') {
    for (const key of keys) {
      if (hasOwn(col, key) && col[key]) return true;
    }
  }
  return false;
}

/**
 * @param {any} col
 * @param {number} setNo
 * @param {number} imgNo
 * @returns {boolean | null}
 */
function imageCollectionHas(col, setNo, imgNo) {
  if (!col) return null;
  if (collectionHasKey(col, imageKeysOf(setNo, imgNo))) return true;
  let entry = null;
  if (typeof col.get === 'function') entry = col.get(setNo) ?? col.get(String(setNo)) ?? null;
  else if (typeof col === 'object') entry = col[setNo] ?? col[String(setNo)] ?? null;
  if (entry === null || entry === undefined) return false;
  if (entry === true) return true;
  if (entry === false) return false;
  if (typeof entry.has === 'function') {
    try {
      return entry.has(imgNo) || entry.has(String(imgNo));
    } catch {
      /* expected: nested collection key shape miss */
      return false;
    }
  }
  if (typeof entry === 'object') return Boolean(entry[imgNo] ?? entry[String(imgNo)]);
  return Boolean(entry);
}

/**
 * @param {any} source
 * @param {number} setNo
 * @param {number} imgNo
 * @returns {boolean | null}
 */
function probeImageSource(source, setNo, imgNo) {
  if (!source || typeof source !== 'object') return null;
  const boolRes = firstMethodResult(
    source,
    ['hasImage', 'imageReady', 'isImageReady', 'hasLoadedImage', 'imageLoaded', 'hasAssetImage'],
    [setNo, imgNo],
  );
  if (boolRes.found) return Boolean(boolRes.value);
  const valueRes = firstMethodResult(
    source,
    ['imageAt', 'image', 'getImage', 'loadedImage', 'imageAsset'],
    [setNo, imgNo],
  );
  if (valueRes.found) {
    if (imageValueReady(valueRes.value)) return true;
    return false;
  }
  const spriteRes = firstMethodResult(source, ['spriteImage'], [setNo, imgNo]);
  if (spriteRes.found && imageValueReady(spriteRes.value)) return true;
  const sizeRes = firstMethodResult(source, ['imageSize'], [setNo, imgNo]);
  if (sizeRes.found && imageSizeReady(sizeRes.value)) return true;
  for (const key of ['images', 'loadedImages', 'imageCache', 'imageEntries']) {
    if (!hasOwn(source, key)) continue;
    const result = imageCollectionHas(source[key], setNo, imgNo);
    if (result !== null) return result;
  }
  return null;
}

/**
 * @param {any} deps
 * @param {number} setNo
 * @param {number} imgNo
 * @returns {boolean | null}
 */
function probeImageReady(deps, setNo, imgNo) {
  for (const source of candidateDeps(deps)) {
    const result = probeImageSource(source, setNo, imgNo);
    if (result !== null) return result;
  }
  return null;
}

/** @param {any} parsed @returns {boolean} */
function spriteSetUsable(parsed) {
  if (!parsed || typeof parsed !== 'object') return false;
  const frames = parsed.frames;
  if (!Array.isArray(frames) || frames.length === 0) return false;
  const datas = parsed.spriteDatas ?? parsed.datas;
  if (Array.isArray(datas)) return datas.length > 0;
  return true;
}

/**
 * @param {any} col
 * @param {number} setNo
 * @returns {boolean | null}
 */
function collectionHasSet(col, setNo) {
  if (!col) return null;
  if (typeof col.has === 'function') {
    try {
      return col.has(setNo) || col.has(String(setNo));
    } catch {
      /* expected: set collection key shape miss */
      return false;
    }
  }
  if (typeof col === 'object') return Boolean(col[setNo] ?? col[String(setNo)]);
  return null;
}

/**
 * @param {any} col
 * @param {number} setNo
 * @returns {{ found: boolean, ready: boolean, parsed: any } | null}
 */
function collectionSetProbe(col, setNo) {
  if (!col || typeof col !== 'object') return null;
  if (typeof col.get === 'function') {
    const value = col.get(setNo) ?? col.get(String(setNo));
    if (value && typeof value === 'object' && spriteSetUsable(value)) {
      return { found: true, ready: true, parsed: value };
    }
    if (value === true) return { found: true, ready: true, parsed: null };
    return { found: true, ready: false, parsed: null };
  }
  const has = collectionHasSet(col, setNo);
  if (has === null) return null;
  return { found: true, ready: Boolean(has), parsed: null };
}

/**
 * @param {any} source
 * @param {number} setNo
 * @returns {{ found: boolean, ready: boolean, parsed: any }}
 */
function probeSetSource(source, setNo) {
  const missing = { found: false, ready: false, parsed: null };
  if (!source || typeof source !== 'object') return missing;
  if (typeof source.parsed === 'function') {
    try {
      const parsed = source.parsed(setNo);
      if (parsed && typeof parsed === 'object') {
        return { found: true, ready: spriteSetUsable(parsed), parsed };
      }
      return { found: true, ready: false, parsed: null };
    } catch {
      /* expected: failed set probe reports not-ready */
      return { found: true, ready: false, parsed: null };
    }
  }
  const boolRes = firstMethodResult(
    source,
    ['hasSet', 'setReady', 'isSetReady', 'hasSpriteSet', 'spriteSetReady', 'hasSprite'],
    [setNo],
  );
  if (boolRes.found) return { found: true, ready: Boolean(boolRes.value), parsed: null };
  const valueRes = firstMethodResult(source, ['spriteSet', 'getSet', 'spriteSetAt', 'set'], [setNo]);
  if (valueRes.found) {
    if (typeof valueRes.value === 'boolean') return { found: true, ready: valueRes.value, parsed: null };
    if (spriteSetUsable(valueRes.value)) return { found: true, ready: true, parsed: valueRes.value };
    return { found: true, ready: false, parsed: null };
  }
  for (const key of ['sets', 'loadedSets', 'spriteSets']) {
    if (!hasOwn(source, key)) continue;
    const result = collectionSetProbe(source[key], setNo);
    if (result !== null) return result;
  }
  const cutRes = firstMethodResult(source, ['cutData'], [setNo, 0]);
  if (cutRes.found) {
    const cuts = cutRes.value?.cuts;
    return { found: true, ready: Array.isArray(cuts) && cuts.length > 0, parsed: null };
  }
  return missing;
}

/**
 * @param {any} deps
 * @param {number} setNo
 * @returns {{ found: boolean, ready: boolean, parsed: any }}
 */
function probeSetReady(deps, setNo) {
  for (const source of candidateDeps(deps)) {
    const result = probeSetSource(source, setNo);
    if (result.found) return result;
  }
  return { found: false, ready: false, parsed: null };
}

/**
 * @param {any} parsed
 * @returns {Set<number>}
 */
function collectFrameImageIndices(parsed) {
  const frames = Array.isArray(parsed?.frames) ? parsed.frames : [];
  const datas = Array.isArray(parsed?.spriteDatas)
    ? parsed.spriteDatas
    : (Array.isArray(parsed?.datas) ? parsed.datas : []);
  const needed = new Set();
  let sawRef = false;
  for (const data of datas) {
    const cuts = Array.isArray(data?.cuts) ? data.cuts : [];
    for (const cut of cuts) {
      const frame = frames[cut?.frame];
      if (!frame) continue;
      sawRef = true;
      for (const part of frame.parts ?? []) {
        if (Number.isInteger(part?.image)) needed.add(part.image);
      }
    }
  }
  if (sawRef) return needed;
  for (const frame of frames) {
    for (const part of frame?.parts ?? []) {
      if (Number.isInteger(part?.image)) needed.add(part.image);
    }
  }
  return needed;
}

/**
 * @param {any} deps
 * @param {number} setNo
 * @param {any} parsed
 * @returns {boolean}
 */
function logoSetFramesReady(deps, setNo, parsed) {
  const needed = collectFrameImageIndices(parsed);
  if (needed.size === 0) return true;
  const imgSetNo = Number.isInteger(parsed?.header?.imageSetNo) && parsed.header.imageSetNo >= 0
    ? parsed.header.imageSetNo
    : setNo;
  for (const imgNo of needed) {
    const probe = probeImageReady(deps, imgSetNo, imgNo);
    if (probe === true || probe === null) continue;
    if (imgSetNo !== setNo && probeImageReady(deps, setNo, imgNo) === true) continue;
    return false;
  }
  return true;
}

/**
 * @param {any} deps
 * @param {number} setNo
 * @returns {boolean}
 */
function isLogoSetReady(deps, setNo) {
  const probe = probeSetReady(deps, setNo);
  if (!probe.found || !probe.ready) return false;
  if (probe.parsed) return logoSetFramesReady(deps, setNo, probe.parsed);
  return true;
}

/**
 * @param {any} deps
 * @param {number} setNo
 * @param {number} imgNo
 * @returns {boolean}
 */
function isLogoImageReady(deps, setNo, imgNo) {
  return probeImageReady(deps, setNo, imgNo) === true;
}

/** @param {any} opts @returns {0 | 1 | null} */
function normalizeReadyPhase(opts) {
  if (opts === 0 || opts === '0' || opts === 'kakao' || opts === 'images' || opts === 'phase0') return 0;
  if (opts === 1 || opts === '1' || opts === 'headphone' || opts === 'sprite' || opts === 'phase1') return 1;
  if (!opts || typeof opts !== 'object') return null;
  if (opts.phase === 0 || opts.phase === '0' || opts.phase === 'kakao' || opts.phase === 'phase0') return 0;
  if (opts.phase === 1 || opts.phase === '1' || opts.phase === 'headphone' || opts.phase === 'phase1') return 1;
  return null;
}

/**
 * @param {any} deps
 * @param {any} opts
 * @returns {{ imgSet: number, sprSet: number }}
 */
function logoSetNumbersOf(deps, opts) {
  let smallUi = opts && typeof opts === 'object' && typeof opts.smallUi === 'boolean'
    ? opts.smallUi
    : null;
  if (smallUi === null) {
    for (const source of candidateDeps(deps)) {
      if (typeof source?.smallUi === 'boolean') {
        smallUi = source.smallUi;
        break;
      }
      if (source?.imgSetNo === ROP5_LOGO_ART_DEFAULTS.smallImgSet
        || source?.sprSetNo === ROP5_LOGO_ART_DEFAULTS.smallSprSet) {
        smallUi = true;
        break;
      }
    }
  }
  const small = smallUi === true;
  return {
    imgSet: small ? ROP5_LOGO_ART_DEFAULTS.smallImgSet : ROP5_LOGO_ART_DEFAULTS.bigImgSet,
    sprSet: small ? ROP5_LOGO_ART_DEFAULTS.smallSprSet : ROP5_LOGO_ART_DEFAULTS.bigSprSet,
  };
}

/**
 * Check whether the logo assets required for a phase are loaded.
 * Phase 0 checks raw images `imgSet:2` + `imgSet:1`; phase 1 checks the
 * 4:33 splash sprite set (`1260` / `1261`) plus every frame image its cuts
 * reference; omitting the phase checks both. `deps` may be an art mount, an assets adapter, or a
 * plain probe object (`hasImage`/`hasSet`/`images`/`sets`, ...).
 * @param {any} deps
 * @param {{ phase?: number | string, smallUi?: boolean } | number | string} [opts]
 * @returns {boolean}
 */
export function isLogoAssetsReady(deps, opts = {}) {
  if (!deps) return false;
  if (typeof deps === 'function') {
    try {
      return Boolean(deps(normalizeReadyPhase(opts)));
    } catch {
      /* expected: readiness callback refusal is not-ready */
      return false;
    }
  }
  if (typeof deps.ready === 'boolean') return deps.ready;
  const phase = normalizeReadyPhase(opts);
  const custom = firstMethodResult(deps, ['isReady', 'ready'], [phase]);
  if (custom.found) return Boolean(custom.value);
  const sets = logoSetNumbersOf(deps, opts);
  if (phase !== 1) {
    if (!isLogoImageReady(deps, sets.imgSet, 2)) return false;
    if (!isLogoImageReady(deps, sets.imgSet, 1)) return false;
  }
  if (phase !== 0) {
    if (!isLogoSetReady(deps, sets.sprSet)) return false;
  }
  return true;
}

/** @param {any} value @returns {boolean} */
function pendingFlagValue(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value > 0;
  if (!value || typeof value !== 'object') return false;
  if (typeof value.size === 'number') return value.size > 0;
  return Object.keys(value).length > 0;
}

/**
 * @param {any} source
 * @param {string} name
 * @returns {boolean}
 */
function pendingFieldOf(source, name) {
  if (!source || !(name in source)) return false;
  let value = source[name];
  if (typeof value === 'function') {
    try {
      value = value.call(source);
    } catch {
      /* expected: fail-soft pending probe */
      return false;
    }
  }
  return pendingFlagValue(value);
}

/**
 * @param {{ imgSet: number, sprSet: number }} sets
 * @param {0 | 1 | null} phase
 * @returns {{ imgPairs: Array<[number, number]>, setNos: number[] }}
 */
function pendingTargetsForPhase(sets, phase) {
  /** @type {Array<[number, number]>} */
  const imgPairs = [];
  const setNos = [];
  if (phase !== 1) imgPairs.push([sets.imgSet, 2], [sets.imgSet, 1]);
  if (phase !== 0) setNos.push(sets.sprSet);
  return { imgPairs, setNos };
}

/**
 * @param {any} source
 * @param {{ imgPairs: Array<[number, number]>, setNos: number[] }} targets
 * @returns {boolean}
 */
function pendingFromSource(source, targets) {
  if (!source || typeof source !== 'object') return false;
  const flags = ['pendingCount', 'pending', 'hasPending', 'hasPendingRequests', 'isPending',
    'pendingRequests', 'inflight', 'inflightCount'];
  for (const name of flags) {
    if (pendingFieldOf(source, name)) return true;
  }
  for (const [setNo, imgNo] of targets.imgPairs) {
    const stateRes = firstMethodResult(source, ['imageState', 'imageStatus', 'parsedImage'], [setNo, imgNo]);
    if (stateRes.found && stateRes.value === undefined) return true;
    const pendingRes = firstMethodResult(source, ['imagePending', 'isImagePending'], [setNo, imgNo]);
    if (pendingRes.found && pendingRes.value === true) return true;
    if (source.pendingImages && imageCollectionHas(source.pendingImages, setNo, imgNo) === true) return true;
  }
  for (const setNo of targets.setNos) {
    const stateRes = firstMethodResult(source, ['parsed', 'setState', 'spriteSetState'], [setNo]);
    if (stateRes.found && stateRes.value === undefined) return true;
    const pendingRes = firstMethodResult(source, ['setPending', 'isSetPending'], [setNo]);
    if (pendingRes.found && pendingRes.value === true) return true;
    if (source.pendingSets && collectionHasSet(source.pendingSets, setNo) === true) return true;
  }
  return false;
}

/**
 * @param {any} deps
 * @param {0 | 1 | null} [phase]
 * @returns {boolean}
 */
function logoAssetsPending(deps, phase = null) {
  if (!deps || typeof deps !== 'object') return false;
  if (deps.ready === true) return false;
  const sets = logoSetNumbersOf(deps, {});
  const targets = pendingTargetsForPhase(sets, normalizeReadyPhase(phase));
  for (const source of candidateDeps(deps)) {
    if (pendingFromSource(source, targets)) return true;
  }
  return false;
}

/**
 * Create the boot logo state machine.
 * @param {{smallUi?: boolean, tables?: any, assets?: any, assetDeps?: any, mount?: any, artMount?: any, deps?: any, waitCap?: number}} [opts]
 * @returns {{step: (deps?: any) => object, skip: (arg?: any) => object, snapshot: () => object, requiredAssets: () => object, setAssets: (assets: any) => void, substate: number, frame: number, done: boolean}}
 */
export function createRoP5LogoState(opts = {}) {
  const o = opts ?? {};
  const smallUi = !!o.smallUi;
  const art = rop5LogoArt(o.tables ?? null);
  const imgSetNo = smallUi ? art.smallImgSet : art.bigImgSet;
  const sprSetNo = smallUi ? art.smallSprSet : art.bigSprSet;
  let assetDeps = o.assetDeps ?? o.assets ?? o.mount ?? o.artMount ?? o.deps ?? null;
  const waitCap = Number.isFinite(o.waitCap)
    ? Math.max(0, Math.trunc(o.waitCap))
    : ROP5_LOGO_ASSET_WAIT_CAP;
  let substate = 0;
  let frame = 0;
  let done = false;
  let waitTicks = 0;
  let waitPhase = -1;
  let spriteFrame = 0;

  /** @returns {object} frozen state snapshot */
  function snapshot() {
    return Object.freeze({
      substate,
      frame,
      spriteFrame,
      done,
      smallUi,
      imgSetNo,
      imgNoMain: art.imgNoMain,
      imgNoBar: art.imgNoBar,
      sprSetNo,
      fadeAlphaPct: substate === 2 ? Math.min(100, frame * 5) : 0,
    });
  }

  /** @param {number} state @returns {0 | 1 | null} */
  function phaseOfState(state) {
    if (state === 0) return 0;
    if (state === 1 || state === 2) return 1;
    return null;
  }

  /**
   * Hold on frame 0 while the current phase's assets are loading (bounded).
   * @param {any} deps
   * @returns {boolean}
   */
  function holdForAssets(deps) {
    if (!deps || frame !== 0) return false;
    const phase = phaseOfState(substate);
    if (phase === null) return false;
    if (waitPhase !== phase) {
      waitPhase = phase;
      waitTicks = 0;
    }
    if (isLogoAssetsReady(deps, { phase, smallUi })) {
      waitTicks = 0;
      return false;
    }
    if (!logoAssetsPending(deps, phase)) return false;
    if (waitTicks + 1 >= waitCap) return false;
    waitTicks += 1;
    return true;
  }

  /** Advance one frame: 0 (frames 0..40) -> 1 (0..75) -> 2 (0..20) -> 3 (done). */
  function step(deps) {
    if (done) return snapshot();
    const effectiveDeps = deps === undefined ? assetDeps : deps;
    if (holdForAssets(effectiveDeps)) return snapshot();
    frame += 1;
    if (substate === 1 || substate === 2) spriteFrame += 1;
    if (frame > (ROP5_LOGO_DURATIONS[substate] ?? 0)) {
      frame = 0;
      substate += 1;
      waitTicks = 0;
      waitPhase = -1;
      if (substate >= 3) {
        substate = 3;
        done = true;
        spriteFrame = 0;
      } else if (substate === 1) {
        spriteFrame = 0;
      }
    }
    return snapshot();
  }

  /**
   * Skip ahead: `skip()` goes 0 -> 1, or >= 1 -> done; `skip(true)` (or
   * `skip({all:true})` / `skip({toEnd:true})`) jumps straight to done.
   * @param {any} [arg]
   * @returns {object} snapshot after skipping
   */
  function skip(arg) {
    const toEnd = arg === true
      || (!!arg && typeof arg === 'object' && (arg.all === true || arg.toEnd === true));
    waitTicks = 0;
    waitPhase = -1;
    if (toEnd || substate >= 1) {
      substate = 3; frame = 0; done = true; spriteFrame = 0;
    } else {
      substate = 1; frame = 0; spriteFrame = 0;
    }
    return snapshot();
  }

  /** Assets the painter needs for this splash variant. */
  function requiredAssets() {
    return {
      images: [[imgSetNo, art.imgNoMain], [imgSetNo, art.imgNoBar]],
      spriteSets: [sprSetNo],
    };
  }

  return {
    step,
    skip,
    snapshot,
    requiredAssets,
    setAssets(value) { assetDeps = value ?? null; },
    get substate() { return substate; },
    get frame() { return frame; },
    get done() { return done; },
  };
}

/** @param {any} value @param {number} fallback @returns {number} */
function intOr(value, fallback) {
  return Number.isFinite(value) ? Math.trunc(value) : fallback;
}

/** Accept a logo state (with `snapshot()`) or a plain snapshot object. */
function resolveSnap(input) {
  let snap = null;
  if (input && typeof input.snapshot === 'function') {
    try { snap = input.snapshot(); } catch { snap = null; }
  }
  if (!snap || typeof snap !== 'object') snap = input && typeof input === 'object' ? input : {};
  const smallUi = !!snap.smallUi;
  return {
    substate: Math.max(0, intOr(snap.substate, 0)),
    frame: Math.max(0, intOr(snap.frame, 0)),
    spriteFrame: Math.max(0, intOr(snap.spriteFrame, intOr(snap.frame, 0))),
    done: !!snap.done,
    smallUi,
    imgSetNo: intOr(snap.imgSetNo, smallUi ? 1809 : 1808),
    imgNoMain: intOr(snap.imgNoMain, 2),
    imgNoBar: intOr(snap.imgNoBar, 1),
    sprSetNo: intOr(snap.sprSetNo, smallUi ? 1261 : 1260),
    fadeAlphaPct: Number.isFinite(snap.fadeAlphaPct) ? snap.fadeAlphaPct : null,
  };
}

/**
 * Request every logo asset through an assets adapter / mount.
 * @param {any} assets
 * @param {any} logoStateOrSnap
 * @returns {{ images: number[][], spriteSets: number[] }}
 */
export function rop5PrefetchLogoAssets(assets, logoStateOrSnap) {
  const snap = resolveSnap(logoStateOrSnap);
  const images = [[snap.imgSetNo, snap.imgNoMain], [snap.imgSetNo, snap.imgNoBar]];
  for (const pair of images) assets?.requestImage?.(pair[0], pair[1]);
  assets?.requestSet?.(snap.sprSetNo);
  return { images, spriteSets: [snap.sprSetNo] };
}

/** @param {any} ctx2d @param {any} surface @returns {{width:number, height:number}} */
function viewSize(ctx2d, surface) {
  const w = surface?.width ?? surface?.w ?? ctx2d?.canvas?.width ?? ctx2d?.canvas?.w ?? 0;
  const h = surface?.height ?? surface?.h ?? ctx2d?.canvas?.height ?? ctx2d?.canvas?.h ?? 0;
  return {
    width: Number.isFinite(w) && w > 0 ? Math.trunc(w) : 0,
    height: Number.isFinite(h) && h > 0 ? Math.trunc(h) : 0,
  };
}

/** Unwrap a mount `imageAt` entry (`{drawable,w,h}`) or a bare drawable. */
function drawableOf(entry) {
  if (!entry) return null;
  if (typeof entry === 'object' && 'drawable' in entry) return entry.drawable ?? null;
  return entry;
}

/** @returns {number} 1 when the fill ran, else 0 */
function fillScreen(ctx2d, color, viewW, viewH) {
  if (typeof ctx2d?.fillRect !== 'function' || viewW <= 0 || viewH <= 0) return 0;
  ctx2d.fillStyle = color;
  ctx2d.fillRect(0, 0, viewW, viewH);
  return 1;
}

/** Paint one raw image-set image at its top-left (`align 0x09`). */
function paintRawImage(ctx2d, assets, imgSetNo, imgNo, x, y) {
  const drawable = drawableOf(assets?.imageAt?.(imgSetNo, imgNo));
  if (!drawable || typeof ctx2d?.drawImage !== 'function') return 0;
  ctx2d.drawImage(drawable, x, y);
  return 1;
}

/** Substate 0: yellow field + centre logo + footer bar (`Draw 0x156ff0`).
 * @param {{ctx2d:any, snap:any, assets:any, viewW:number, viewH:number, cx:number, cy:number}} opts */
function paintKakaoSplash({ ctx2d, snap, assets, viewW, viewH, cx, cy }) {
  let ops = fillScreen(ctx2d, '#fff209', viewW, viewH);
  const main = snap.smallUi ? { dx: -43, dy: -47 } : { dx: -89, dy: -96 };
  const bar = snap.smallUi ? { dx: -31, dy: 109 } : { dx: -65, dy: 221 };
  ops += paintRawImage(ctx2d, assets, snap.imgSetNo, snap.imgNoMain, cx + main.dx, cy + main.dy);
  ops += paintRawImage(ctx2d, assets, snap.imgSetNo, snap.imgNoBar, cx + bar.dx, cy + bar.dy);
  return ops;
}

/** Resolve one sprite-part drawable (mount `spriteImage`, else `imageAt`). */
function spriteDrawable(assets, sprSetNo, parsed, imageIdx) {
  const viaSprite = drawableOf(assets?.spriteImage?.(sprSetNo, imageIdx));
  if (viaSprite) return viaSprite;
  const imgSet = parsed?.header?.imageSetNo;
  if (Number.isFinite(imgSet)) return drawableOf(assets?.imageAt?.(imgSet, imageIdx));
  return null;
}

/**
 * Determine the SET_1260:0 cut shown after `frame` NextCut ticks: each cut
 * spans `duration + 1` ticks (duration 0 = advance every draw).
 * @param {any} data
 * @param {number} frame
 * @returns {number}
 */
function cutIndexForFrame(data, frame) {
  const cuts = Array.isArray(data?.cuts) ? data.cuts : [];
  if (cuts.length === 0) return 0;
  const normalizedCuts = cuts.map((cut) => ({
    duration: Number.isFinite(cut?.duration) ? Math.max(0, Math.trunc(cut.duration)) : 0,
  }));
  let cycle = 0;
  for (const cut of normalizedCuts) cycle += cut.duration + 1;
  if (cycle <= 0) return 0;
  const requested = Number.isFinite(frame) ? Math.max(0, Math.trunc(frame)) : 0;
  let steps = requested % cycle;
  let anim = freshRoP5Anim(0);
  const normalized = { cuts: normalizedCuts, cutCount: normalizedCuts.length };
  while (steps > 0) {
    anim = describeRoP5NextCut(normalized, anim).state;
    steps -= 1;
  }
  const idx = Number.isInteger(anim.cutIdx) ? anim.cutIdx : 0;
  return idx >= 0 && idx < cuts.length ? idx : 0;
}

/** 4:33 Creative Lab sprite (substates 1/2): data 0, cut timed by the persistent NextCut cursor. */
function paintHeadphoneSprite(ctx2d, snap, assets, cx, cy) {
  const parsed = assets?.spriteSet?.(snap.sprSetNo) ?? null;
  const data = parsed?.spriteDatas?.[0];
  if (!parsed || !data?.cuts?.length || !parsed.frames?.length) return 0;
  const cut = data.cuts[cutIndexForFrame(data, snap.spriteFrame)];
  const planned = /** @type {any} */ (describeRoP5Cut(parsed, { x: cx, y: cy }, cut, { set: snap.sprSetNo, flipArg: 0 }));
  if (!planned) return 0;
  const cache = new Map();
  const drawableFor = (/** @type {number} */ i) => {
    if (!cache.has(i)) cache.set(i, spriteDrawable(assets, snap.sprSetNo, parsed, i));
    return cache.get(i);
  };
  const dims = {
    get: (/** @type {number} */ i) => {
      const size = assets?.imageSize?.(snap.sprSetNo, i);
      if (size && Number.isFinite(size.w) && Number.isFinite(size.h)) return { w: size.w, h: size.h };
      const drawable = drawableFor(i);
      if (drawable) return { w: drawable.w ?? drawable.width ?? 0, h: drawable.h ?? drawable.height ?? 0 };
      return { w: 0, h: 0 };
    },
  };
  const framed = describeRoP5Frame(parsed, planned.frameIdx, {
    mode: 'fx', set: snap.sprSetNo, fx: planned.fx, flipXbit: planned.flipXbit,
    pt: { x: cx, y: cy }, extra: planned.cutExtra, images: dims,
  });
  if (!framed?.parts?.length) return 0;
  return paintRoP5Frame(ctx2d, { parts: framed.parts }, { image: drawableFor });
}

/** Substate 2 black fade overlay: `alpha = min(1, frame*5/100)`. */
function paintFadeOverlay(ctx2d, snap, viewW, viewH) {
  const pct = snap.fadeAlphaPct !== null ? snap.fadeAlphaPct : Math.min(100, snap.frame * 5);
  const alpha = Math.min(1, Math.max(0, pct / 100));
  if (alpha <= 0 || typeof ctx2d?.fillRect !== 'function' || viewW <= 0 || viewH <= 0) return 0;
  ctx2d.save?.();
  try {
    ctx2d.globalAlpha = alpha;
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, viewW, viewH);
  } finally {
    ctx2d.globalAlpha = 1;
    ctx2d.restore?.();
  }
  return 1;
}

/**
 * Paint one logo frame.
 * @param {any} ctx2d canvas 2d context (or recording mock)
 * @param {any} logoStateOrSnap logo state object or its `snapshot()`
 * @param {any} assets mount assets (`imageAt` / `spriteSet` / `spriteImage` / `imageSize`)
 * @param {any} surface `{width,height}` (or `{w,h}`); falls back to the canvas size
 * @returns {number} draw operations executed (fills + image blits + sprite parts)
 */
export function paintRoP5LogoState(ctx2d, logoStateOrSnap, assets, surface) {
  if (!ctx2d) return 0;
  const snap = resolveSnap(logoStateOrSnap);
  if (snap.done || snap.substate >= 3) return 0;
  const { width: viewW, height: viewH } = viewSize(ctx2d, surface);
  const cx = viewW >> 1;
  const cy = viewH >> 1;
  if (snap.substate === 0) return paintKakaoSplash({ ctx2d, snap, assets, viewW, viewH, cx, cy });
  let ops = fillScreen(ctx2d, '#000000', viewW, viewH);
  ops += paintHeadphoneSprite(ctx2d, snap, assets, cx, cy);
  if (snap.substate === 2) ops += paintFadeOverlay(ctx2d, snap, viewW, viewH);
  return ops;
}
