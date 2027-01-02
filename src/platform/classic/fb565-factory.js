// @ts-check
/**
 * Classic (Packs 1-4) RGB565 factory: the pack-agnostic platform
 * framebuffer/presenter/PNG-decoder surface pinned to Classic behaviour.
 *
 * Promoted from the Pack 1 render wrappers (fb565/presenter/png565)
 * onto `src/platform/render565/*` with no pack-module imports: the
 * canonical active PatchPolicy store lives in
 * `../contracts/patch-policy.js` and is re-exported here unchanged, the display attach and
 * nearest presenter are injected from `../../render/rop1-display.js`
 * and `../adapters/nearest-presenter.js`, and background inversion
 * delegates to `../../render/background.js`. Wire strings are preserved
 * verbatim (`rop1-fb565` framebuffer kind, `rop1-image565` image kind,
 * `ROP1-B142`/`ROP1-B143` telemetry ids) so promoted frames stay
 * identical to the Pack 1 originals.
 */

import {
  FB565_HEIGHT,
  FB565_WIDTH,
  Fb565,
  createFb565ContextShim as createPlatformFb565ContextShim,
} from '../render565/fb565.js';
import { createFb565Presenter } from '../render565/presenter.js';
import {
  decodePngToImage565WithMeta,
  image565FromRgba as platformImage565FromRgba,
  isImage565 as platformIsImage565,
} from '../render565/png565.js';
import { attachRop1Display } from './rop1-display.js';
import { rop1NearestPresenterFor } from '../adapters/nearest-presenter.js';
import { applyInvertCount, validateInvertCount } from './background.js';
import { getActivePatchPolicy } from '../contracts/patch-policy.js';
import { PackError } from '../primitives/errors.js';

export {
  getActivePatchPolicy,
  setActivePatchPolicy,
  DEFAULT_PATCH_POLICY as DEFAULT_CLASSIC_PATCH_POLICY,
} from '../contracts/patch-policy.js';
export { rop1NearestPresenterFor, rop2NearestPresenterFor } from '../adapters/nearest-presenter.js';

export {
  FB565_WIDTH,
  FB565_HEIGHT,
  pack565,
  R5_DISPLAY,
  G6_DISPLAY,
  RGB565_DISPLAY_LUT,
  DISPLAY_RGBA_LUT,
  parseCssColor,
} from '../render565/fb565.js';
export { presentFbToCanvas } from '../render565/presenter.js';
export { decodePngBytes, packRgb565 } from '../render565/png565.js';
export { executeDrawList } from '../render565/draw-list.js';

/**
 * @typedef {object} ClassicImage565
 * @property {string} kind
 * @property {number} width
 * @property {number} height
 * @property {Uint16Array} words
 * @property {Uint8Array} alpha
 * @property {string} id
 */

/**
 * Classic framebuffer: platform `Fb565` pinned to `kind: 'rop1-fb565'`
 * with truncate working expansion and the active Classic PatchPolicy
 * injected into `maskShape`.
 */
export class ClassicFb565 extends Fb565 {
  /** Clip stack mirrored from the base framebuffer (see constructor). @type {any} */
  #clipStack = [];

  /**
   * @param {number} [width]
   * @param {number} [height]
   * @param {{ kind?: string, workingExpansion?: string, onMutate?: (() => void) | null }} [options]
   */
  constructor(width = FB565_WIDTH, height = FB565_HEIGHT, { kind = 'rop1-fb565', workingExpansion = 'truncate', onMutate = null } = {}) {
    super(width, height, { kind, workingExpansion, onMutate });
    // The base constructor assigns `this._clipStack` before this class's
    // #private fields are installed, so capture that array here and keep
    // `_clipStack` as an enumerable own accessor over #clipStack. Pack
    // subclasses (`clone()` in rop2/rop3/rop4-fb565.js) read and assign
    // `_clipStack` on copies, which the accessor preserves.
    this.#clipStack = this._clipStack;
    Object.defineProperty(this, '_clipStack', {
      enumerable: true,
      configurable: true,
      get: () => this.#clipStack,
      set: (/** @type {any} */ value) => { this.#clipStack = value; },
    });
  }

  /**
   * Mapped copy of the clip-stack entries for `clone()`.
   *
   * @returns {any}
   */
  #mappedClipStack() {
    return this._clipStack.map((/** @type {any} */ entry) => ({ ...entry }));
  }

  /**
   * Independent copy of this framebuffer's words, clip, and clip stack,
   * constructed through `this.constructor` so subclasses clone as their
   * own type (a 2-arg subclass constructor safely ignores the options
   * object passed here).
   *
   * @returns {any}
   */
  clone() {
    const Ctor = /** @type {any} */ (this.constructor);
    const copy = new Ctor(this.width, this.height, {
      kind: this.kind,
      workingExpansion: this.workingExpansion,
    });
    copy.words.set(this.words);
    copy.clip = { ...this.clip };
    copy._clipStack = this.#mappedClipStack();
    return copy;
  }

  /**
   * @param {number} cx
   * @param {number} cy
   * @param {number} radius
   * @param {any} [clip]
   * @param {any} [opts]
   * @returns {void}
   */
  maskShape(cx, cy, radius, clip = null, opts = {}) {
    const baseOpts = opts === true ? { closedDisc: true } : (opts ?? {});
    super.maskShape(cx, cy, radius, clip, {
      ...baseOpts,
      policy: baseOpts.policy ?? getActivePatchPolicy(),
    });
  }
}

/**
 * Classic context shim: platform shim pinned to truncate working
 * expansion (any caller-supplied expansion is overridden, as in Pack 1).
 *
 * @param {any} fb
 * @param {any} [options]
 * @returns {any}
 */
export function createClassicFb565ContextShim(fb, options = {}) {
  return createPlatformFb565ContextShim(fb, { ...(options ?? {}), workingExpansion: 'truncate' });
}

/**
 * Classic context shim pinned to the caller-selected working expansion
 * (for example Pack 2 truncate-vs-replicate parity), overriding any
 * expansion supplied inside `options`.
 *
 * @param {any} fb
 * @param {string} [workingExpansion]
 * @param {any} [options]
 * @returns {any}
 */
export function createClassicFb565ContextShimFor(fb, workingExpansion = 'truncate', options = {}) {
  return createPlatformFb565ContextShim(fb, { ...(options ?? {}), workingExpansion });
}

/**
 * Classic presenter: injects the Pack 1 display attach + nearest
 * presenter into the platform `createFb565Presenter`. `ownsNearest`
 * defaults to `true`, exactly as in the Pack 1 wrapper.
 *
 * @param {any} canvas
 * @param {{ policy?: any, doc?: any, attachDisplay?: Function, createNearest?: Function, ownsNearest?: boolean }} [options]
 * @returns {any}
 */
export function createClassicFbPresenter(
  canvas,
  { policy = null, doc = null, attachDisplay = attachRop1Display, createNearest = rop1NearestPresenterFor, ownsNearest = true } = {},
) {
  return createFb565Presenter(canvas, { policy, doc, attachDisplay, createNearest, ownsNearest });
}

/**
 * Latched Classic presenter: the platform single-buffer fb presenter
 * remembering the last framebuffer successfully presented through
 * `presentFb(fb)`, so `present()` with no argument re-presents it.
 * Returns `null` when the base presenter cannot be created.
 * `useWorkingRgba` uploads the bit-replicated working RGBA expansion
 * instead of the display-truncated one (Pack 3/4 raster parity).
 *
 * @param {any} canvas
 * @param {{ layout?: any, createNearest?: Function, policy?: any, doc?: any, attachDisplay?: Function, ownsNearest?: boolean, useWorkingRgba?: boolean }} [options]
 * @returns {any}
 */
export function createClassicLatchedFbPresenter(
  canvas,
  { layout = null, createNearest = undefined, policy = null, doc = null, attachDisplay = undefined, ownsNearest = false, useWorkingRgba = false } = {},
) {
  const base = createFb565Presenter(canvas, { layout, createNearest, policy, doc, attachDisplay, ownsNearest, useWorkingRgba });
  if (!base) return null;
  /** @type {any} */ let lastFb = null;
  /**
   * @param {any} fb
   * @returns {any}
   */
  function presentFb(fb) {
    const presented = base.presentFb(fb);
    if (presented) lastFb = fb;
    return presented;
  }
  /**
   * @param {any} [fb]
   * @returns {any}
   */
  function present(fb = null) {
    return presentFb(fb ?? lastFb);
  }
  return {
    canvas: base.canvas,
    displayCtx: base.displayCtx,
    get layout() { return base.layout; },
    get nearest() { return base.nearest; },
    presentFb,
    present,
    invalidate() { return base.invalidate(); },
    dispose() {
      base.dispose();
      lastFb = null;
    },
  };
}

/**
 * Nearest-presenter factory generalised from the Pack 3/4 inline
 * presenters: builds a nearest presenter for a display layout whose
 * `present(src)` delegates to `lay.present()` unless the source
 * canvas context is already flagged with `hookProp` (the pack's
 * present-hooked marker, e.g. `__rop3PresentHooked`). Layouts without
 * a `present` function yield `null`.
 *
 * @param {string} hookProp
 * @returns {(lay: any) => any}
 */
export function createClassicPresentHookedNearest(hookProp) {
  return (/** @type {any} */ lay) => (typeof lay?.present === 'function'
    ? {
      present: (/** @type {any} */ src) => {
        if (!src?.getContext?.('2d')?.[hookProp]) lay.present();
      },
      dispose: () => lay?.presenter?.dispose?.(),
    }
    : null);
}

/**
 * Throw the canonical png565 error.
 *
 * @param {string} message
 * @returns {never}
 */
function fail(message) {
  throw new PackError('PNG565_ERROR', `png565: ${message}`);
}

/**
 * True iff `value` is an Image565 branded for Classic
 * (`kind === 'rop1-image565'`, preserved verbatim; the generic
 * `'image565'` brand accepted by the platform decoder is not a
 * Classic image).
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isClassicImage565(value) {
  const candidate = /** @type {any} */ (value);
  return candidate?.kind === 'rop1-image565' && platformIsImage565(candidate);
}

/**
 * Convert RGBA bytes to a frozen Classic Image565 (`kind` is always
 * `'rop1-image565'`). `preserveAlpha` keeps source alpha (0xf81f
 * magenta still transparent); `restoreOpaqueBlack` restores genuine
 * [0,0,0,0] pixels to opaque black; otherwise alpha is 255 except
 * 0xf81f -> 0. `policy`/`url` are accepted for API symmetry with
 * `decodeClassicPngToImage565` (conversion flags are explicit) and
 * ignored.
 *
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array | ArrayLike<number>} rgba
 * @param {{ id?: string, preserveAlpha?: boolean, restoreOpaqueBlack?: boolean, policy?: unknown, url?: string }} [opts]
 * @returns {ClassicImage565} frozen Image565
 */
export function classicImage565FromRgba(width, height, rgba, opts = {}) {
  const { id = '', preserveAlpha = false, restoreOpaqueBlack = false } = opts;
  return /** @type {ClassicImage565} */ (platformImage565FromRgba(width, height, rgba, {
    id, preserveAlpha, restoreOpaqueBlack, kind: 'rop1-image565',
  }));
}

/**
 * Decode PNG bytes to a frozen Classic Image565, gating alpha behaviour
 * by format and the effective PatchPolicy (`policy` option, else the
 * active Classic policy): `png` preserves tRNS alpha only under
 * ROP1-B143 (firing that telemetry once per decode), `rgb565-indexed`
 * always preserves alpha and restores opaque black only under
 * ROP1-B142 (firing that telemetry with the restored count when
 * nonzero). Unknown formats throw `png565: unknown format <format>`.
 * The legacy `pack1` option is accepted as an alias for `classic`.
 *
 * @param {Uint8Array | ArrayLike<number>} bytes
 * @param {{ format?: string, url?: string, policy?: any, classic?: boolean, pack1?: boolean }} [opts]
 * @returns {ClassicImage565} frozen Image565
 */
export function decodeClassicPngToImage565(bytes, opts = {}) {
  const { format = 'png', url = '', policy = null, classic = true, pack1 = undefined } = opts;
  const gateClassic = pack1 === undefined ? Boolean(classic) : Boolean(pack1);
  const effectivePolicy = policy ?? getActivePatchPolicy();
  const keepTrns = format === 'png' && gateClassic && Boolean(effectivePolicy.isEnabled('ROP1-B143'));
  const restoreBlack = format === 'rgb565-indexed' && gateClassic && Boolean(effectivePolicy.isEnabled('ROP1-B142'));
  const preserveAlpha = format === 'rgb565-indexed' ? true : keepTrns;
  const { image, restored } = decodePngToImage565WithMeta(bytes, {
    format, url, preserveAlpha, restoreOpaqueBlack: restoreBlack, kind: 'rop1-image565',
  });
  // Approved ROP1-B143 (S20-02): the APK's _knlGrpCreateImagePNG 0x633b8 discards tRNS (0x63600-0x63628) and internalGrpCopyFrameBuffer 0x5f10c skips only 0xF81F; for Classic (preserveAlpha: true) the port preserves decoded tRNS alpha while still keying 0xF81F magenta transparent.
  if (keepTrns) {
    effectivePolicy.patchFired({ id: 'ROP1-B143', site: 'png565.decodePngToImage565', detail: { url } });
  }
  // Approved ROP1-B142 (S20-01): the APK's GM_LoadImageResID 0x40d18 + GM_DrawImageMirrorClip565 0x467dc treat every 0x0000 palette word as transparent; the port keeps only the first 0xF81F magenta key transparent and draws genuine 0x0000 entries opaque black.
  if (restoreBlack && restored > 0) {
    effectivePolicy.patchFired({
      id: 'ROP1-B142',
      site: 'png565.decodePngToImage565',
      detail: { restored, width: /** @type {ClassicImage565} */ (image).width, height: /** @type {ClassicImage565} */ (image).height },
    });
  }
  return /** @type {ClassicImage565} */ (image);
}

/**
 * Derive a native-inverted copy of an Image565 (alpha copied unchanged).
 * `count === 0` returns the input unchanged.
 *
 * @param {ClassicImage565} img565
 * @param {number} count
 * @returns {ClassicImage565} frozen Image565
 */
export function deriveClassicInvertedImage565(img565, count) {
  validateInvertCount(count);
  if (!isClassicImage565(img565)) fail('deriveClassicInvertedImage565 expects an Image565');
  if (count === 0) return img565;
  const words = new Uint16Array(img565.words.length);
  for (let i = 0; i < words.length; i += 1) {
    words[i] = applyInvertCount(img565.words[i], count);
  }
  return Object.freeze({
    kind: 'rop1-image565',
    width: img565.width,
    height: img565.height,
    words,
    alpha: new Uint8Array(img565.alpha),
    id: `${img565.id}::inv${count}`,
  });
}
