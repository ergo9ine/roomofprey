// @ts-check
/** Platform RGB565 render barrel: explicit named re-exports of every
 *  render565 module (no wildcard re-exports, no duplicate names). */

export {
  packRgb565,
  isImage565,
  decodePngBytes,
  image565FromRgba,
  decodePngToImage565WithMeta,
  decodePngToImage565,
} from './png565.js';

export {
  MAX_IMAGE_CACHE_ENTRIES,
  MAX_IMAGE_CACHE_BYTES,
  MAX_DERIVED_BACKGROUNDS,
  image565ByteWeight,
  buildAssetCacheKey,
  AssetStore565,
} from './asset-store.js';

export {
  FB565_WIDTH,
  FB565_HEIGHT,
  pack565,
  R5_DISPLAY,
  G6_DISPLAY,
  UP5_REPLICATE,
  UP6_REPLICATE,
  RGB565_DISPLAY_LUT,
  DISPLAY_RGBA_LUT,
  parseCssColor,
  Fb565,
  createFb565ContextShim,
} from './fb565.js';

export {
  createFb565Presenter,
  presentFbToCanvas,
} from './presenter.js';

export {
  ROP1_DRAW_LIST_SCHEMA,
  opClear,
  opFillRect565,
  opFillRect,
  opFillAlphaRect,
  opStrokeRect,
  opDrawLine,
  opBlit,
  opBlitScreenClip,
  opMaskShape,
  opGlyphs,
  opTextLine,
  opTextPage,
  opClipPush,
  opClipPop,
  createDrawRecorder,
  executeDrawList,
  diffDrawLists,
  createStructuredDrawList,
  isStructuredDrawList,
  summarizeStructuredDrawList,
  executeStructuredDrawList,
} from './draw-list.js';
