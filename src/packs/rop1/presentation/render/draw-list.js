// @ts-check
// Thin Pack-1 barrel: the draw-list IR implementation lives in
// `src/platform/render565/draw-list.js`; every export name is preserved.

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
} from '../../../../platform/render565/draw-list.js';
