// @ts-check
/**
 * The ported pack-4 frames by frame id (GameImpl::CreateFrame jump table 0x97fb0, ids as in framehost.js `FRAME`). Frames that are
 * not ported are absent: the frame host throws when one is requested (a retired online screen, or a frame another module owns).
 */
import { createMenuFrame } from './menu.js';
import { createTitleFrame } from './title.js';
import { createGameStart } from './game-start.js';
import { createNewLoad } from './new-load.js';
import { createHelp } from './help.js';
import { createOption } from './option.js';
import { createSelSaveSlot } from './save-slot-select.js';
import { createInventory } from './inventory.js';

export const ROP4_FRAME_FACTORIES = Object.freeze({
  0: createMenuFrame, 1: createTitleFrame, 3: createInventory, 10: createGameStart, 11: createNewLoad, 12: createNewLoad,
  25: createHelp, 27: createOption, 28: createSelSaveSlot,
});
