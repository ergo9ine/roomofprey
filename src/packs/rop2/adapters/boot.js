// @ts-check
/** GAME-PACK 2 (RoP2) in-game controller — pack-scoped, VM-driven render.
 *
 * Boots game 2 through RoP2's own data path and drives it with the pack VM
 * (`src/game/rop2/vm-rop2.js`): it paints each room WITH real sprites (the
 * `SP_loadSprite` frame/motion model in `src/render/rop2/sprite.js` fed the
 * `mf` room's sprite instances + overlay tables), renders the VM-published
 * dialogue as readable glyphs (the `HF_*` drawer in `src/render/rop2/text.js`
 * over the RoP2 HNF glyph payloads), runs the op20 minigame handoff through the
 * `src/game/rop2/minigames/` family modules, and exposes the `content.json`
 * catalogs to the notebook/item menu.
 *
 * Everything is pack-scoped: game 1's render/text/menu path (`src/platform/classic/scene.js`,
 * `text.js`, `font.js` data) and Pack 1's VM are untouched and byte-identical;
 * this module only REUSES the generic `createBitmapFont`/`Renderer` primitives with
 * RoP2's own data. Nothing is fabricated: sprite frames come from parsed wire bytes,
 * glyphs from HFK-composed bitmaps, text from the native string banks.
 */

export { rop2SceneBackdropId, ROP2_TERMINAL_WAITS, rop2TerminalWaitSpec, assertRoP2PlanStep } from './boot/shared.js';
export { ROP2_DIALOGUE_LINES_PER_PAGE, ROP2_DIALOGUE_LINES_PER_OP, ROP2_OP45_HEIGHT_SUB, ROP2_OP45_STRIDE_ADD, rop2DialogueLinesPerPage, rop2DialoguePageView, rop2DialoguePaintGeometry, rop2DialogueAdvance, drainSkipDrive } from './boot/dialogue-page.js';
export { createRoP2Boot } from './boot/create.js';
