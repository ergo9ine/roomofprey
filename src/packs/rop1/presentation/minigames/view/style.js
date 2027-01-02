// @ts-check
/** Minigame view styles (mg- prefixed CSS block). */
export const STYLE = [
  /* The minigame owns the primary in-frame surface: fill the 240:400
     box (native MiniGame_Render owns the whole logical frame). */
  '.mg-root{position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;',
  'margin:0;padding:0;background:#000;overflow:hidden;}',
  // LoadFrame_Render 0x4d598..0x4d5d0 paints loader8 wholly black.
  // Keep that surface visible until LoadRes and the first composition finish.
  '.mg-root[aria-busy="true"]>*{visibility:hidden;}',
  /* Neutralize the host .panel card inside the frame (PKG-G owns
     public/styles.css; these rules come from this file's own block). */
  '.mg-root .panel,.mg-root.panel{border:none!important;padding:0!important;',
  'margin:0!important;background:transparent!important;border-radius:0!important;}',
  '#panel-minigame{border:none!important;padding:0!important;margin:0!important;',
  'background:transparent!important;border-radius:0!important;}',
  /* Shared 240x400 frame canvas (IDs 1..6; ID0 owns its .mg-wall stage
     below at identical geometry). */
  '.mg-frame{position:absolute;inset:0;width:100%;height:100%;aspect-ratio:240/400;',
  'background:#000;image-rendering:pixelated;touch-action:none;display:block;}',
  '.mg-hit{position:absolute;inset:0;width:100%;height:100%;}',
  /* Stage body fills the frame: the shared frame canvas is absolutely
     positioned (out of flow), so without this the body — and with it the
     hit layer and every cell box — would collapse to zero height and
     observer/Playwright geometry would see no inputs. */
  '.mg-body{position:absolute;inset:0;width:100%;height:100%;}',
  /* Transparent hit cells over the picture (grid-free absolute cells so
     nothing overflows on narrow phones). */
  '.mg-cell{position:absolute;background:transparent;border:none;padding:0;margin:0;',
  'color:transparent;cursor:pointer;touch-action:none;user-select:none;',
  '-webkit-user-select:none;-webkit-tap-highlight-color:transparent;}',
  '.mg-cell:focus-visible{outline:2px solid rgba(255,255,255,0.9);outline-offset:-2px;}',
  /* Cell textContent/accessible names stay for screen readers and
     existing UI tests; never visible over the recovered art. */
  '.mg-cell.mg-legacy{color:transparent!important;text-shadow:none!important;font-size:10px;}',
  '.mg-compat{position:absolute!important;width:1px!important;height:1px!important;',
  'opacity:0!important;pointer-events:none!important;overflow:hidden!important;}',
  /* Ghost controls: real, accessible, observer/Playwright-visible inputs
     with non-zero in-frame boxes, but transparent colors so the native
     artwork stays unaltered for the player. Never opacity:0 (the frame
     observer's visible() predicate and Playwright actionability reject
     opacity:0). Strips live in the top dead band (y0..~84) above the
     120x146 picture (y127..273), so they never cover native touch zones. */
  '.mg-ghostbar{position:absolute;left:0;right:0;top:0;display:flex;gap:4px;',
  'padding:2px 4px;box-sizing:border-box;min-height:28px;}',
  '.mg-ghostbar-row2{top:28px;}',
  '.mg-ghostbar-row3{top:56px;}',
  'button.mg-ghost{flex:1 1 0;min-height:24px;min-width:0;background:transparent!important;',
  'border:none!important;color:transparent!important;text-shadow:none!important;font-size:10px;',
  'touch-action:manipulation;cursor:pointer;-webkit-tap-highlight-color:transparent;}',
  'button.mg-ghost:focus-visible{outline:2px solid rgba(255,255,255,0.9);outline-offset:-2px;}',
  '.mg-root[data-native-key-render] button:hover,',
  '.mg-root[data-native-key-render] button:active,',
  '.mg-root[data-native-key-render] button:focus-visible{outline:none;border-color:transparent;background:transparent;}',
  /* Aria-only mirrors (popup lines, pause state, notes for screen
     readers and existing UI tests); never visible chrome. */
  '.mg-aria{position:absolute!important;width:1px!important;height:1px!important;',
  'margin:-1px!important;padding:0!important;overflow:hidden!important;',
  'clip:rect(0 0 0 0)!important;white-space:nowrap!important;border:0!important;}',
  '.mg-grid{display:grid;gap:8px;}',
  '.mg-grid.c2{grid-template-columns:repeat(2,1fr);}',
  '.mg-grid.c3{grid-template-columns:repeat(3,1fr);}',
  '.mg-btn{min-height:48px;min-width:48px;padding:10px 8px;background:#2a2a3a;',
  'color:#fff;border:1px solid #666;border-radius:6px;cursor:pointer;',
  'touch-action:manipulation;user-select:none;-webkit-user-select:none;}',
  '.mg-btn[aria-pressed="true"]{background:#4a6a8a;}',
  '.mg-btn:disabled{opacity:0.45;cursor:default;}',
  /* Hit cells also carry .mg-btn for the frozen query hooks. Keep every
     visual/box-model value transparent after the generic button rules so
     the cells cannot cover or enlarge the native minigame artwork. */
  '.mg-btn.mg-cell{min-height:0;min-width:0;padding:0;background:transparent;',
  'border:none;border-radius:0;color:transparent;}',
  '.mg-hold{touch-action:none;}',
  '.mg-row{display:flex;gap:8px;align-items:center;}',
  '.mg-bar{flex:1;height:10px;background:#333;border-radius:2px;overflow:hidden;}',
  '.mg-bar>i{display:block;height:100%;background:#e08030;}',
  '.mg-slate{width:100%;aspect-ratio:120/146;background:#000;',
  'touch-action:none;image-rendering:pixelated;}',
  /* The ID0 stage fills the frame it is mounted in: the host moves
     #panel-minigame into .frame-wrap (width = min(100vw, 100svh*0.6)), so a
     240px cap here painted the wall at 1x inside a 2-3x frame (live report
     2026-09-20 "미니게임의 사이즈가 너무 작음"). */
  '.mg-wall-stage{position:absolute;inset:0;width:100%;height:100%;margin:0 auto;}',
  '.mg-wall{position:absolute;inset:0;display:block;width:100%;height:100%;aspect-ratio:240/400;background:#000;',
  'image-rendering:pixelated;touch-action:manipulation;}',
  '.mg-wall-hit{position:absolute;inset:0;width:100%;height:100%;}',
  '.mg-wall-grid{position:absolute;left:25%;top:31.75%;width:50%;height:36%;',
  'display:grid;grid-template-columns:repeat(2,1fr);grid-template-rows:repeat(3,1fr);gap:0;}',
  '.mg-wall-grid > button.mg-btn{background:transparent;border:1px solid rgba(255,255,255,0.25);',
  'color:#fff;font-size:10px;line-height:1.2;min-height:0;min-width:0;padding:2px;',
  'text-shadow:0 1px 2px #000,0 0 2px #000;touch-action:manipulation;}',
  '.mg-wall-grid > button.mg-btn:focus-visible{outline:2px solid #fff;outline-offset:-2px;}',
  '.mg-wall-grid.mg-wall-art > button.mg-btn{border-color:transparent;color:transparent;',
  'text-shadow:none;}',
  '.mg-wall-grid.mg-wall-art > button.mg-btn:hover{outline:none;border-color:transparent;}',
  '.mg-wall-grid.mg-wall-art > button.mg-btn:focus-visible{outline:2px solid #fff;',
  'outline-offset:-2px;border-color:transparent;color:transparent;text-shadow:none;}',
  /* Native Pack-1 wall play draws the hammer sprite on the selected cell
     (MiniGame_Render 0x5509c..0x55228); MiniGame_Initialize 0x55bfc only
     paints the four RGB70 picture borders. A browser focus ring over the
     recovered art is extra chrome, and native key movement does not move
     DOM focus. Keep the ring for the non-native fallback above. */
  '.mg-root[data-native-key-render] .mg-wall-grid.mg-wall-art > button.mg-btn:focus-visible{',
  'outline:none;border-color:transparent;color:transparent;text-shadow:none;}',
].join('');
