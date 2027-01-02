// @ts-check
/** Pack-2 render barrel: explicit named re-exports of the fb565
 *  framebuffer, the renderer, the draw helpers, and the platform
 *  render565 primitives Pack 2 builds on (no wildcard re-exports). */

export {
  ROP2_FB_WIDTH,
  ROP2_FB_HEIGHT,
  Rop2Fb565,
  createRop2Fb565ContextShim,
  createRop2FbPresenter,
} from './rop2-fb565.js';

export {
  Rop2Renderer,
  getRop2RendererForCanvas,
} from './rop2-renderer.js';

export {
  hasFbBlit,
  blitRop2Image,
  blitRop2SpritePart,
  fillRop2Rect,
} from './rop2-draw.js';

export {
  ROP2_DRAW_LIST_SCHEMA,
  spriteFrameToDrawList,
  timerHudToDrawList,
  titlePlanToDrawList,
  acquisitionPlanToDrawList,
  selectPlanToDrawList,
  quickMenuPlanToDrawList,
} from './rop2-draw-list.js';

export {
  AssetStore565,
  decodePngToImage565,
  executeDrawList,
  diffDrawLists,
  presentFbToCanvas,
} from '../../../../platform/render565/index.js';
