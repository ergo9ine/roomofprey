// @ts-check
/* Pack-4 render barrel: explicit named re-exports of the RGB565
 *  framebuffer, the direct draw leaves, the draw-list IR/executor, and
 *  the renderer (no wildcard re-exports). */

export {
  ROP4_FB_WIDTH,
  ROP4_FB_HEIGHT,
  ROP4_TRANSPARENT_KEY,
  Rop4Fb565,
  createRop4Fb565ContextShim,
  createRop4FbPresenter,
} from './rop4-fb565.js';

export {
  paintRop4GfxOps565,
  blitRgbaKeyedTo565,
  blitImage565Keyed,
  paintRop4DialogueStep565,
  paintRop4Plate565,
  paintRop4NativeText565,
  paintRop4NativeMetricsRun565,
  paintRop4NativeMetricsLines565,
  paintRop4TimerHud565,
  paintRop4GameOverFrame565,
  paintRop4QuickSave565,
  paintRop4EndingQuicksave565,
  paintRop4DebugGeometry565,
  applyRgbaOverlay565,
} from './rop4-draw.js';

export {
  ROP4_DRAW_LIST_FORMAT,
  ROP4_DRAW_OP_KINDS,
  createRop4DrawList,
  isRop4DrawList,
  summarizeRop4DrawList,
  executeRop4DrawList,
} from './rop4-draw-list.js';

export {
  getRop4RendererForCanvas,
  Rop4Renderer,
} from './rop4-renderer.js';
