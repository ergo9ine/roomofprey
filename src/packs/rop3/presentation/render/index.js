// @ts-check
/** Pack-3 render barrel: explicit named re-exports of the fb565
 *  framebuffer, the renderer, the draw helpers, and the platform
 *  render565 primitives Pack 3 builds on (no wildcard re-exports). */

export {
  ROP3_FB_WIDTH,
  ROP3_FB_HEIGHT,
  Rop3Fb565,
  createRop3Fb565ContextShim,
  createRop3FbPresenter,
} from './rop3-fb565.js';

export {
  Rop3Renderer,
  getRop3RendererForCanvas,
} from './rop3-renderer.js';

export {
  hasFbBlit,
  blitRop3Image,
  blitRop3SpritePart,
  fillRop3Rect,
  hsbTransformImage565,
  mirrorDoubleImage565,
  cropImage565,
} from './rop3-draw.js';

export {
  ROP3_DRAW_LIST_SCHEMA,
  spriteFrameToDrawList,
  titlePlanToDrawList,
  mainMenuPlanToDrawList,
  hudBandToDrawList,
  timerHudToDrawList,
  missionPopToDrawList,
} from './rop3-draw-list.js';

export {
  AssetStore565,
  decodePngToImage565,
  executeDrawList,
  diffDrawLists,
  presentFbToCanvas,
} from '../../../../platform/render565/index.js';
